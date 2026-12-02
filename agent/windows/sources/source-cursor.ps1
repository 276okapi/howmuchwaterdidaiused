#requires -Version 5.1
# Source adapter: Cursor (%APPDATA%\Cursor\User\globalStorage\state.vscdb via built-in winsqlite3.dll)
# Pure ASCII (PowerShell 5.1 compatibility). Returns @{ Source; Files; Events }.
param(
    [string]$CacheDir,
    [switch]$Full
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Web.Extensions
$json = New-Object System.Web.Script.Serialization.JavaScriptSerializer
$json.MaxJsonLength = [int]::MaxValue
$json.RecursionLimit = 1000
$utf8 = New-Object System.Text.UTF8Encoding($false)
$CacheVersion = 1

$DbPath = Join-Path $env:APPDATA 'Cursor\User\globalStorage\state.vscdb'

function Read-CursorRows([string]$path) {
    if (-not (Test-Path (Join-Path $env:WINDIR 'System32\winsqlite3.dll'))) {
        throw "Brak winsqlite3.dll w systemie Windows."
    }
    if (-not ('WinSqliteCursor' -as [type])) {
        Add-Type -TypeDefinition @"
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;

public static class WinSqliteCursor {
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
            throw new Exception("sqlite3_open_v2 failed");
        }
        try {
            IntPtr stmt;
            if (sqlite3_prepare_v2(db, Encoding.UTF8.GetBytes(sql + "\0"), -1, out stmt, IntPtr.Zero) != SQLITE_OK)
                throw new Exception("sqlite3_prepare_v2 failed");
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

    $sql = "SELECT key, value FROM cursorDiskKV WHERE (key LIKE 'composerData:%' OR key LIKE 'bubbleId:%') AND value IS NOT NULL"
    try {
        return [WinSqliteCursor]::Query($path, $sql)
    }
    catch {
        # Cursor may hold a lock; snapshot to temp and read the snapshot
        $tmpDir = Join-Path $env:TEMP ('hwai-cursor-' + [Guid]::NewGuid().ToString('N'))
        New-Item -ItemType Directory -Path $tmpDir -Force | Out-Null
        try {
            $tmpDb = Join-Path $tmpDir 'state.vscdb'
            Copy-Item -LiteralPath $path -Destination $tmpDb -Force
            foreach ($ext in '-wal', '-shm') {
                if (Test-Path ($path + $ext)) { Copy-Item -LiteralPath ($path + $ext) -Destination ($tmpDb + $ext) -Force }
            }
            return [WinSqliteCursor]::Query($tmpDb, $sql)
        }
        finally {
            Remove-Item -LiteralPath $tmpDir -Recurse -Force -ErrorAction SilentlyContinue
        }
    }
}

function ConvertFrom-EpochMs([double]$ms) {
    $dt = [DateTimeOffset]::FromUnixTimeMilliseconds([long]$ms)
    @{ Ticks = [long]$dt.UtcTicks; Iso = $dt.ToString('o') }
}

function Resolve-CursorTs($d, [double]$fallbackMs) {
    if ($d['timingInfo'] -is [System.Collections.IDictionary]) {
        $ti = $d['timingInfo']
        foreach ($k in 'clientEndTime', 'clientSettleTime', 'clientRpcSendTime') {
            if ($ti[$k] -and [double]$ti[$k] -gt 1000000000000) {
                return ConvertFrom-EpochMs ([double]$ti[$k])
            }
        }
    }
    $raw = $d['createdAt']
    if ($raw -is [ValueType] -and [double]$raw -gt 1000000000000) {
        return ConvertFrom-EpochMs ([double]$raw)
    }
    if ($raw -is [string] -and $raw) {
        try {
            $dto = [DateTimeOffset]::Parse($raw, [Globalization.CultureInfo]::InvariantCulture)
            return @{ Ticks = [long]$dto.UtcTicks; Iso = $dto.ToString('o') }
        } catch { }
    }
    if ($fallbackMs -gt 1000000000000) {
        return ConvertFrom-EpochMs $fallbackMs
    }
    $null
}

if (-not $CacheDir) { $CacheDir = Join-Path $PSScriptRoot '..\cache' }
$cachePath = Join-Path $CacheDir 'cursor.json'

if (-not (Test-Path $DbPath)) {
    return @{ Source = 'cursor'; Files = 0; Events = [System.Collections.Generic.List[object]]::new() }
}

$fi = Get-Item $DbPath
$walLen = if (Test-Path ($DbPath + '-wal')) { (Get-Item ($DbPath + '-wal')).Length } else { 0 }
$sig = "$($fi.Length)|$($fi.LastWriteTimeUtc.Ticks)|$walLen"

if (-not $Full -and (Test-Path $cachePath)) {
    try {
        $cache = $json.DeserializeObject([IO.File]::ReadAllText($cachePath, [Text.Encoding]::UTF8))
        if ($cache['v'] -eq $CacheVersion -and $cache['sig'] -eq $sig -and $cache['ev']) {
            $cached = [System.Collections.Generic.List[object]]::new()
            foreach ($x in $cache['ev']) { $cached.Add($x) }
            return @{ Source = 'cursor'; Files = 1; Events = $cached }
        }
    } catch { }
}

$rows = Read-CursorRows $DbPath
$composers = @{}
$bubbles = [System.Collections.Generic.List[object]]::new()

foreach ($r in $rows) {
    $k = [string]$r[0]; $v = [string]$r[1]
    if (-not $v) { continue }
    try { $d = $json.DeserializeObject($v) } catch { continue }
    if ($d -isnot [System.Collections.IDictionary]) { continue }
    if ($k.StartsWith('composerData:')) {
        $cid = $k.Substring(13)
        $composers[$cid] = @{
            CreatedAt = if ($d['createdAt']) { [double]$d['createdAt'] } else { 0 }
            Name      = [string]$d['name']
        }
    }
    elseif ($k.StartsWith('bubbleId:')) {
        $parts = $k.Split(':')
        if ($parts.Length -lt 3) { continue }
        $bubbles.Add(@{ Cid = $parts[1]; Bid = $parts[2]; Data = $d })
    }
}

$events = [System.Collections.Generic.List[object]]::new()
$seqByComposer = @{}
foreach ($b in $bubbles) {
    $cid = $b.Cid; $bid = $b.Bid; $d = $b.Data
    $bType = [int]$d['type']
    if ($bType -ne 1 -and $bType -ne 2) { continue }

    if (-not $seqByComposer.ContainsKey($cid)) { $seqByComposer[$cid] = 0 }
    $seqByComposer[$cid]++
    $comp = if ($composers.ContainsKey($cid)) { $composers[$cid] } else { $null }
    $fallbackMs = if ($comp -and $comp.CreatedAt) { $comp.CreatedAt + $seqByComposer[$cid] * 1000 } else { 0 }
    $tsInfo = Resolve-CursorTs $d $fallbackMs
    if ($null -eq $tsInfo) { continue }

    $normSid = ($cid -replace '[^\w-]', '_')
    if ($normSid.Length -gt 64) { $normSid = $normSid.Substring(0, 64) }

    if ($bType -eq 1) {
        $txt = [string]$d['text']
        if (-not $txt -and $d['richText']) { $txt = [string]$d['richText'] }
        $ev = [System.Collections.Generic.Dictionary[string,object]]::new()
        $ev['Src'] = 'cursor'; $ev['U'] = "$normSid`:$bid"; $ev['Sid'] = $normSid
        $ev['T'] = $tsInfo.Ticks; $ev['Ts'] = $tsInfo.Iso; $ev['K'] = 'prompt'
        $ev['Text'] = $txt; $ev['Img'] = 0
        $ev['Cwd'] = ''; $ev['Dir'] = if ($comp -and $comp.Name) { 'cursor' } else { 'cursor' }
        $events.Add($ev)
    }
    else {
        $tc = $d['tokenCount']
        $in = 0; $out = 0
        if ($tc -is [System.Collections.IDictionary]) {
            $in = [int]$tc['inputTokens']; $out = [int]$tc['outputTokens']
        }
        $model = ''
        if ($d['modelInfo'] -is [System.Collections.IDictionary]) {
            $model = [string]$d['modelInfo']['modelName']
        }
        if (-not $model) { $model = 'cursor' }
        $mid = if ($d['usageUuid']) { [string]$d['usageUuid'] } else { "$normSid`:$bid" }

        $ev = [System.Collections.Generic.Dictionary[string,object]]::new()
        $ev['Src'] = 'cursor'; $ev['U'] = "$normSid`:$bid"; $ev['Sid'] = $normSid
        $ev['T'] = $tsInfo.Ticks; $ev['Ts'] = $tsInfo.Iso; $ev['K'] = 'assistant'
        $ev['Mid'] = $mid; $ev['In'] = $in; $ev['CR'] = 0; $ev['CW5'] = 0; $ev['CW1'] = 0; $ev['Out'] = $out
        $ev['Model'] = $model; $ev['Tools'] = 0
        $events.Add($ev)
    }
}

if (-not (Test-Path $CacheDir)) { New-Item -ItemType Directory -Path $CacheDir -Force | Out-Null }
$cacheObj = [System.Collections.Generic.Dictionary[string,object]]::new()
$cacheObj['v'] = [int]$CacheVersion
$cacheObj['sig'] = $sig
$cacheObj['ev'] = $events.ToArray()
$tmp = "$cachePath.tmp"
[IO.File]::WriteAllText($tmp, $json.Serialize($cacheObj), $utf8)
Move-Item -LiteralPath $tmp -Destination $cachePath -Force

@{
    Source = 'cursor'
    Files  = 1
    Events = $events
}
