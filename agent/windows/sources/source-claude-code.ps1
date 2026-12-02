#requires -Version 5.1
# Source adapter: Claude Code (%USERPROFILE%\.claude\projects\**\*.jsonl)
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
$inv = [Globalization.CultureInfo]::InvariantCulture
$utf8 = New-Object System.Text.UTF8Encoding($false)
$CacheVersion = 3

$ProjectsDir = if ($env:CLAUDE_CONFIG_DIR) { Join-Path $env:CLAUDE_CONFIG_DIR 'projects' } else { Join-Path $env:USERPROFILE '.claude\projects' }

function Get-Blocks($content, [string]$type) {
    if ($null -eq $content -or $content -is [string]) { return @() }
    @($content | Where-Object { $_ -is [System.Collections.IDictionary] -and $_['type'] -eq $type })
}

function Get-Text($content) {
    if ($null -eq $content) { return '' }
    if ($content -is [string]) { return $content }
    ((Get-Blocks $content 'text') | ForEach-Object { [string]$_['text'] }) -join "`n"
}

function ConvertTo-ClaudeEvent([string]$line, [string]$dirName) {
    $isA = $line.Contains('"type":"assistant"')
    if (-not $isA) {
        if (-not $line.Contains('"type":"user"')) { return $null }
        if ($line.Contains('"type":"tool_result"')) { return $null }
    }
    try { $d = $json.DeserializeObject($line) } catch { return $null }
    if ($d -isnot [System.Collections.IDictionary]) { return $null }
    $type = $d['type']
    if ($type -ne 'user' -and $type -ne 'assistant') { return $null }
    $side = $d['isSidechain'] -eq $true
    if ($side -and $type -ne 'assistant') { return $null }

    $uuid = [string]$d['uuid']; $ts = [string]$d['timestamp']; $sid = [string]$d['sessionId']
    if (-not $uuid -or -not $ts -or -not $sid) { return $null }
    $msg = $d['message']
    if ($msg -isnot [System.Collections.IDictionary]) { return $null }

    $ev = [System.Collections.Generic.Dictionary[string,object]]::new()
    $ev['Src'] = 'claude-code'
    $ev['U'] = $uuid
    $ev['Sid'] = $sid
    try { $ev['T'] = [long][DateTimeOffset]::Parse($ts, $inv).UtcTicks } catch { return $null }
    $ev['Ts'] = $ts

    if ($type -eq 'user') {
        $content = $msg['content']
        if ((Get-Blocks $content 'tool_result').Count -gt 0) { return $null }
        $text = Get-Text $content
        $origin = $d['origin']
        if ($text.StartsWith('[Request interrupted')) { $kind = 'interrupt' }
        elseif ($origin -is [System.Collections.IDictionary]) {
            $kind = if ($origin['kind'] -eq 'human') { 'prompt' } else { 'other' }
        }
        elseif ($d['isMeta'] -or $d['isCompactSummary'] -or $text.StartsWith('<local-command') -or
                $text.StartsWith('<system-reminder') -or $text.StartsWith('Caveat:')) { $kind = 'other' }
        else { $kind = 'prompt' }
        if ($kind -eq 'other') { return $null }
        $ev['K'] = [string]$kind
        if ($kind -eq 'interrupt' -and $text.Contains('for tool use')) { $ev['IT'] = 'tool' }
        if ($kind -eq 'prompt') {
            $ev['Text'] = [string](($text -replace '(?s)<(ide_[a-z_]+|system-reminder)>.*?</\1>', '').Trim())
            $ev['Img'] = [int](Get-Blocks $content 'image').Count
            $ev['Cwd'] = [string]$d['cwd']
            $ev['Dir'] = [string]$dirName
        }
    }
    else {
        $ev['K'] = if ($side) { 'sub' } else { 'assistant' }
        $ev['Mid'] = [string]$msg['id']
        $u = $msg['usage']
        $in = 0; $cr = 0; $cw5 = 0; $cw1 = 0; $out = 0
        if ($u -is [System.Collections.IDictionary]) {
            $out = $u['output_tokens']; $in = $u['input_tokens']; $cr = $u['cache_read_input_tokens']
            $cc = $u['cache_creation']
            if ($cc -is [System.Collections.IDictionary]) { $cw5 = $cc['ephemeral_5m_input_tokens']; $cw1 = $cc['ephemeral_1h_input_tokens'] }
            else { $cw5 = $u['cache_creation_input_tokens'] }
        }
        $ev['Out'] = [int]$out
        $ev['In']  = [int]$in
        $ev['CR']  = [int]$cr
        $ev['CW5'] = [int]$cw5
        $ev['CW1'] = [int]$cw1
        $ev['Model'] = [string]$msg['model']
        if ($d['isApiErrorMessage'] -eq $true -or ($ev['Model'] -eq '<synthetic>' -and (Get-Text $msg['content']).StartsWith('API Error'))) { $ev['Err'] = $true }
        if (-not $side) {
            $tools = Get-Blocks $msg['content'] 'tool_use'
            $ev['Tools'] = [int]$tools.Count
            if ($tools.Count) { $ev['TN'] = [string](($tools | ForEach-Object { [string]$_['name'] }) -join ',') }
            $txt = @(Get-Blocks $msg['content'] 'text')
            if ($txt.Count) { $ev['Q'] = [bool]([string]$txt[-1]['text']).TrimEnd().EndsWith('?') }
        }
    }
    $ev
}

function Read-Transcript([string]$path, [long]$offset, [string]$dirName, $events) {
    $fs = [IO.File]::Open($path, [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]'ReadWrite, Delete')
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

    if ($read -le 0) { return $offset }
    $lastNl = [Array]::LastIndexOf($buf, [byte]10, $read - 1)
    if ($lastNl -lt 0) { return $offset }
    $text = [Text.Encoding]::UTF8.GetString($buf, 0, $lastNl + 1)
    foreach ($line in $text.Split("`n")) {
        if ($line.Length -lt 2) { continue }
        $ev = ConvertTo-ClaudeEvent $line.TrimEnd("`r") $dirName
        if ($null -ne $ev) { $events.Add($ev) }
    }
    $offset + $lastNl + 1
}

if (-not $CacheDir) { $CacheDir = Join-Path $PSScriptRoot '..\cache' }
$cachePath = Join-Path $CacheDir 'claude-code.json'
# migrate legacy events.json if claude-code.json does not exist yet
$legacyPath = Join-Path $CacheDir 'events.json'
$readCacheFrom = if (Test-Path $cachePath) { $cachePath } elseif (Test-Path $legacyPath) { $legacyPath } else { $null }

$cacheFiles = $null
$legacyFiles = $null
if ($readCacheFrom) {
    try {
        $cache = $json.DeserializeObject([IO.File]::ReadAllText($readCacheFrom, [Text.Encoding]::UTF8))
        if ($cache['files'] -is [System.Collections.IDictionary]) {
            if (-not $Full -and $cache['v'] -eq $CacheVersion) { $cacheFiles = $cache['files'] }
            else { $legacyFiles = $cache['files'] }
        }
    } catch { }
}
if ($null -eq $cacheFiles) { $cacheFiles = [System.Collections.Generic.Dictionary[string,object]]::new() }

$files = if (Test-Path $ProjectsDir) { @(Get-ChildItem -Path $ProjectsDir -Recurse -Filter *.jsonl -File) } else { @() }
foreach ($f in $files) {
    $key = $f.FullName
    $len = [long]$f.Length
    $entry = if ($cacheFiles.ContainsKey($key)) { $cacheFiles[$key] } else { $null }
    if ($entry -and [long]$entry['len'] -eq $len) { continue }

    $events = [System.Collections.Generic.List[object]]::new()
    $offset = [long]0
    if ($entry -and [long]$entry['off'] -le $len) {
        $offset = [long]$entry['off']
        foreach ($x in $entry['ev']) { $events.Add($x) }
    }
    $newOffset = Read-Transcript $key $offset $f.Directory.Name $events

    $e2 = [System.Collections.Generic.Dictionary[string,object]]::new()
    $e2['off'] = [long]$newOffset
    $e2['len'] = [long]$len
    $e2['ev'] = $events.ToArray()
    $cacheFiles[$key] = $e2
}
if ($legacyFiles) {
    $onDisk = [System.Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
    foreach ($f in $files) { [void]$onDisk.Add($f.FullName) }
    foreach ($key in @($legacyFiles.Keys)) {
        if (-not $onDisk.Contains($key) -and -not $cacheFiles.ContainsKey($key)) { $cacheFiles[$key] = $legacyFiles[$key] }
    }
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
    foreach ($ev in $cacheFiles[$key]['ev']) {
        if (-not $ev.ContainsKey('Src')) { $ev['Src'] = 'claude-code' }
        $allEvents.Add($ev)
    }
}

@{
    Source = 'claude-code'
    Files  = [int]$cacheFiles.Count
    Events = $allEvents
}
