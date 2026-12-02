#requires -Version 5.1
# Source adapter: Antigravity (%USERPROFILE%\.gemini\antigravity\brain\<id>\.system_generated\logs\transcript.jsonl)
# Pure ASCII (PowerShell 5.1 compatibility). Reads project workspace_uris optionally via Windows built-in winsqlite3.dll.
param(
    [string]$CacheDir,
    [switch]$Full
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Web.Extensions
$json = New-Object System.Web.Script.Serialization.JavaScriptSerializer
$json.MaxJsonLength = [int]::MaxValue
$json.RecursionLimit = 1000
$inv = [Globalization.CultureInfo]::InvariantCulture
$utf8 = New-Object System.Text.UTF8Encoding($false)
$CacheVersion = 1

$AgyRoot = Join-Path $env:USERPROFILE '.gemini\antigravity'
$BrainDir = Join-Path $AgyRoot 'brain'

function Get-WorkspaceMap {
    $map = @{}
    $dbPath = Join-Path $AgyRoot 'conversation_summaries.db'
    if (-not (Test-Path $dbPath)) { return $map }
    if (-not (Test-Path (Join-Path $env:WINDIR 'System32\winsqlite3.dll'))) { return $map }
    try {
        if (-not ('WinSqliteAgy' -as [type])) {
            Add-Type -TypeDefinition @"
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;

public static class WinSqliteAgy {
    const int SQLITE_OPEN_READONLY = 1;
    const int SQLITE_ROW = 100;
    const int SQLITE_OK = 0;

    [DllImport("winsqlite3.dll", CallingConvention = CallingConvention.StdCall)]
    static extern int sqlite3_open_v2(byte[] filename, out IntPtr db, int flags, IntPtr zVfs);
    [DllImport("winsqlite3.dll", CallingConvention = CallingConvention.StdCall)]
    static extern int sqlite3_close(IntPtr db);
    [DllImport("winsqlite3.dll", CallingConvention = CallingConvention.StdCall)]
    static extern int sqlite3_prepare_v2(IntPtr db, byte[] zSql, int nByte, out IntPtr ppStmt, IntPtr pzTail);
    [DllImport("winsqlite3.dll", CallingConvention = CallingConvention.StdCall)]
    static extern int sqlite3_step(IntPtr stmt);
    [DllImport("winsqlite3.dll", CallingConvention = CallingConvention.StdCall)]
    static extern IntPtr sqlite3_column_text(IntPtr stmt, int iCol);
    [DllImport("winsqlite3.dll", CallingConvention = CallingConvention.StdCall)]
    static extern int sqlite3_column_bytes(IntPtr stmt, int iCol);
    [DllImport("winsqlite3.dll", CallingConvention = CallingConvention.StdCall)]
    static extern int sqlite3_finalize(IntPtr stmt);

    public static List<string[]> Query(string path, string sql) {
        var res = new List<string[]>();
        IntPtr db;
        if (sqlite3_open_v2(Encoding.UTF8.GetBytes(path + "\0"), out db, SQLITE_OPEN_READONLY, IntPtr.Zero) != SQLITE_OK) {
            if (db != IntPtr.Zero) sqlite3_close(db);
            return res;
        }
        try {
            IntPtr stmt;
            if (sqlite3_prepare_v2(db, Encoding.UTF8.GetBytes(sql + "\0"), -1, out stmt, IntPtr.Zero) != SQLITE_OK) return res;
            try {
                while (sqlite3_step(stmt) == SQLITE_ROW) {
                    IntPtr p0 = sqlite3_column_text(stmt, 0);
                    IntPtr p1 = sqlite3_column_text(stmt, 1);
                    string s0 = p0 == IntPtr.Zero ? "" : PtrToUtf8(p0, sqlite3_column_bytes(stmt, 0));
                    string s1 = p1 == IntPtr.Zero ? "" : PtrToUtf8(p1, sqlite3_column_bytes(stmt, 1));
                    res.Add(new[] { s0, s1 });
                }
            } finally { sqlite3_finalize(stmt); }
        } finally { sqlite3_close(db); }
        return res;
    }

    static string PtrToUtf8(IntPtr p, int len) {
        if (len <= 0) return "";
        byte[] b = new byte[len];
        Marshal.Copy(p, b, 0, len);
        return Encoding.UTF8.GetString(b);
    }
}
"@
        }
        $rows = [WinSqliteAgy]::Query($dbPath, "SELECT conversation_id, workspace_uris FROM conversation_summaries")
        foreach ($r in $rows) {
            $cid = [string]$r[0]; $raw = [string]$r[1]
            if (-not $cid -or -not $raw) { continue }
            try {
                $uris = $json.DeserializeObject($raw)
                if ($uris -and $uris.Count -gt 0) {
                    $u = [Uri]::UnescapeDataString([string]$uris[0])
                    $u = $u -replace '^file:///+', ''
                    $u = $u -replace '/', '\'
                    $map[$cid] = $u
                }
            } catch { }
        }
    } catch { }
    $map
}

function ConvertTo-AgyEvent([string]$line, [string]$sid, [string]$cwd, [string]$dirFallback) {
    try { $d = $json.DeserializeObject($line) } catch { return $null }
    if ($d -isnot [System.Collections.IDictionary]) { return $null }
    $typ = [string]$d['type']
    $ts = [string]$d['created_at']
    if (-not $ts) { return $null }
    try { $ticks = [long][DateTimeOffset]::Parse($ts, $inv).UtcTicks } catch { return $null }
    $stepIdx = [string]$d['step_index']
    if (-not $stepIdx) { return $null }

    if ($typ -eq 'USER_INPUT') {
        $ev = [System.Collections.Generic.Dictionary[string,object]]::new()
        $ev['Src'] = 'antigravity'
        $ev['U'] = "$sid`:$stepIdx"
        $ev['Sid'] = $sid
        $ev['T'] = $ticks
        $ev['Ts'] = $ts
        $ev['K'] = 'prompt'
        $ev['Text'] = [string]$d['content']
        $ev['Img'] = if ($d['media'] -is [System.Collections.ICollection]) { [int]$d['media'].Count } else { 0 }
        $ev['Cwd'] = $cwd
        $ev['Dir'] = $dirFallback
        return $ev
    }
    elseif ($typ -eq 'PLANNER_RESPONSE') {
        $ev = [System.Collections.Generic.Dictionary[string,object]]::new()
        $ev['Src'] = 'antigravity'
        $ev['U'] = "$sid`:$stepIdx"
        $ev['Sid'] = $sid
        $ev['T'] = $ticks
        $ev['Ts'] = $ts
        $ev['K'] = 'assistant'
        $ev['Mid'] = "$sid`:$stepIdx"
        $ev['In'] = [int]$d['input_tokens']
        $ev['CR'] = [int]$d['cache_read_tokens']
        $ev['CW5'] = 0
        $ev['CW1'] = 0
        $ev['Out'] = [int]$d['output_tokens']
        $ev['Model'] = [string]$d['model']
        if ([string]$d['status'] -eq 'ERROR') { $ev['Err'] = $true }
        $ev['Tools'] = if ($d['tool_calls'] -is [System.Collections.ICollection]) { [int]$d['tool_calls'].Count } else { 0 }
        return $ev
    }
    $null
}

if (-not $CacheDir) { $CacheDir = Join-Path $PSScriptRoot '..\cache' }
$cachePath = Join-Path $CacheDir 'antigravity.json'
$cacheFiles = $null
if (Test-Path $cachePath) {
    try {
        $cache = $json.DeserializeObject([IO.File]::ReadAllText($cachePath, [Text.Encoding]::UTF8))
        if (-not $Full -and $cache['v'] -eq $CacheVersion -and $cache['files'] -is [System.Collections.IDictionary]) {
            $cacheFiles = $cache['files']
        }
    } catch { }
}
if ($null -eq $cacheFiles) { $cacheFiles = [System.Collections.Generic.Dictionary[string,object]]::new() }

$wsMap = Get-WorkspaceMap
$files = @()
if (Test-Path $BrainDir) {
    foreach ($conv in (Get-ChildItem -Path $BrainDir -Directory -ErrorAction SilentlyContinue)) {
        $tp = Join-Path $conv.FullName '.system_generated\logs\transcript.jsonl'
        if (Test-Path $tp) { $files += (Get-Item $tp) }
    }
}

foreach ($f in $files) {
    $key = $f.FullName
    $len = [long]$f.Length
    $entry = if ($cacheFiles.ContainsKey($key)) { $cacheFiles[$key] } else { $null }
    if ($entry -and [long]$entry['len'] -eq $len) { continue }

    $sid = $f.Directory.Parent.Parent.Name
    $normSid = ($sid -replace '[^\w-]', '_')
    if ($normSid.Length -gt 64) { $normSid = $normSid.Substring(0, 64) }
    $cwd = if ($wsMap.ContainsKey($sid)) { [string]$wsMap[$sid] } else { '' }
    $dirFallback = if ($cwd) { Split-Path -Leaf $cwd.TrimEnd('\', '/') } else { 'antigravity-' + $normSid.Substring(0, [Math]::Min(8, $normSid.Length)) }

    $events = [System.Collections.Generic.List[object]]::new()
    $offset = [long]0
    if ($entry -and [long]$entry['off'] -le $len) {
        $offset = [long]$entry['off']
        foreach ($x in $entry['ev']) { $events.Add($x) }
    }

    $fs = [IO.File]::Open($key, [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]'ReadWrite, Delete')
    try {
        $count = [int]($fs.Length - $offset)
        $buf = [byte[]]::new([Math]::Max(0, $count))
        [void]$fs.Seek($offset, [IO.SeekOrigin]::Begin)
        $read = 0
        while ($read -lt $count) {
            $n = $fs.Read($buf, $read, $count - $read)
            if ($n -le 0) { break }
            $read += $n
        }
    }
    finally { $fs.Dispose() }

    if ($read -gt 0) {
        $lastNl = [Array]::LastIndexOf($buf, [byte]10, $read - 1)
        if ($lastNl -ge 0) {
            $text = [Text.Encoding]::UTF8.GetString($buf, 0, $lastNl + 1)
            foreach ($line in $text.Split("`n")) {
                if ($line.Length -lt 2) { continue }
                $ev = ConvertTo-AgyEvent $line.TrimEnd("`r") $normSid $cwd $dirFallback
                if ($null -ne $ev) { $events.Add($ev) }
            }
            $offset = $offset + $lastNl + 1
        }
    }

    $e2 = [System.Collections.Generic.Dictionary[string,object]]::new()
    $e2['off'] = $offset; $e2['len'] = $len; $e2['ev'] = $events.ToArray()
    $cacheFiles[$key] = $e2
}

if (-not (Test-Path $CacheDir)) { New-Item -ItemType Directory -Path $CacheDir -Force | Out-Null }
$cacheObj = [System.Collections.Generic.Dictionary[string,object]]::new()
$cacheObj['v'] = [int]$CacheVersion
$cacheObj['files'] = $cacheFiles
$tmp = "$cachePath.tmp"
[IO.File]::WriteAllText($tmp, $json.Serialize($cacheObj), $utf8)
Move-Item -LiteralPath $tmp -Destination $cachePath -Force

$allEvents = [System.Collections.Generic.List[object]]::new()
foreach ($key in ($cacheFiles.Keys | Sort-Object)) {
    foreach ($ev in $cacheFiles[$key]['ev']) { $allEvents.Add($ev) }
}

@{
    Source = 'antigravity'
    Files  = [int]$cacheFiles.Count
    Events = $allEvents
}
