#requires -Version 5.1
# Source adapter: OpenAI Codex CLI (%USERPROFILE%\.codex\sessions\**\*.jsonl and optional .jsonl.zst)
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
$CacheVersion = 1

$SessionsDir = Join-Path $env:USERPROFILE '.codex\sessions'

function Get-CodexText($content) {
    if ($null -eq $content) { return '' }
    if ($content -is [string]) { return $content }
    $parts = @()
    foreach ($b in $content) {
        if ($b -is [System.Collections.IDictionary] -and $b['text']) {
            $parts += [string]$b['text']
        }
    }
    $parts -join "`n"
}

function Clean-CodexUserText([string]$text) {
    if (-not $text) { return '' }
    $t = $text -replace '(?s)<(environment_context|permissions instructions|collaboration_mode|turn_aborted|user_instructions)>.*?</\1>', ''
    $t.Trim()
}

function Parse-CodexLines([string[]]$lines, $state, $events, [string]$fallbackSid, [int]$startIdx) {
    $sid = [string]$state['sid']
    if (-not $sid) { $sid = $fallbackSid }
    $cwd = [string]$state['cwd']
    $model = [string]$state['model']
    $lastTotalSig = [string]$state['tot']
    $hasExplicitPrompt = [bool]$state['exp']
    $idx = $startIdx

    foreach ($line in $lines) {
        $idx++
        if ($line.Length -lt 2) { continue }
        try { $d = $json.DeserializeObject($line) } catch { continue }
        if ($d -isnot [System.Collections.IDictionary]) { continue }
        $ts = [string]$d['timestamp']
        if (-not $ts) { continue }
        try { $ticks = [long][DateTimeOffset]::Parse($ts, $inv).UtcTicks } catch { continue }
        $typ = [string]$d['type']
        $p = $d['payload']
        if ($p -isnot [System.Collections.IDictionary]) { continue }

        if ($typ -eq 'session_meta') {
            if ($p['session_id']) { $sid = [string]$p['session_id'] }
            elseif ($p['id']) { $sid = [string]$p['id'] }
            if ($p['cwd']) { $cwd = [string]$p['cwd'] }
            continue
        }
        if ($typ -eq 'turn_context') {
            if ($p['model']) { $model = [string]$p['model'] }
            if ($p['cwd']) { $cwd = [string]$p['cwd'] }
            continue
        }
        if (-not $sid) { continue }
        $normSid = ($sid -replace '[^\w-]', '_')
        if ($normSid.Length -gt 64) { $normSid = $normSid.Substring(0, 64) }

        if ($typ -eq 'event_msg') {
            $pt = [string]$p['type']
            if ($pt -eq 'user_message') {
                $txt = Clean-CodexUserText ([string]$p['message'])
                if ($txt) {
                    $hasExplicitPrompt = $true
                    $ev = [System.Collections.Generic.Dictionary[string,object]]::new()
                    $ev['Src'] = 'codex'; $ev['U'] = "$normSid`:$idx"; $ev['Sid'] = $normSid
                    $ev['T'] = $ticks; $ev['Ts'] = $ts; $ev['K'] = 'prompt'
                    $ev['Text'] = $txt; $ev['Img'] = 0; $ev['Cwd'] = $cwd; $ev['Dir'] = 'codex'
                    $events.Add($ev)
                }
            }
            elseif ($pt -eq 'task_started') {
                $hasExplicitPrompt = $false
            }
            elseif ($pt -eq 'turn_aborted') {
                $ev = [System.Collections.Generic.Dictionary[string,object]]::new()
                $ev['Src'] = 'codex'; $ev['U'] = "$normSid`:$idx"; $ev['Sid'] = $normSid
                $ev['T'] = $ticks; $ev['Ts'] = $ts; $ev['K'] = 'interrupt'
                $events.Add($ev)
            }
            elseif ($pt -eq 'token_count') {
                $info = $p['info']
                if ($info -isnot [System.Collections.IDictionary]) { continue }
                $tot = $info['total_token_usage']
                $last = $info['last_token_usage']
                if ($last -isnot [System.Collections.IDictionary]) { continue }
                $sig = ''
                if ($tot -is [System.Collections.IDictionary]) {
                    $sig = "$($tot['input_tokens'])|$($tot['cached_input_tokens'])|$($tot['cache_write_input_tokens'])|$($tot['output_tokens'])"
                    if ($sig -eq $lastTotalSig) { continue }
                    $lastTotalSig = $sig
                }
                $cr = [int]$last['cached_input_tokens']
                $inRaw = [int]$last['input_tokens']
                $in = [Math]::Max(0, $inRaw - $cr)
                $cw5 = [int]$last['cache_write_input_tokens']
                $out = [int]$last['output_tokens']
                if (($in + $cr + $cw5 + $out) -le 0) { continue }

                $ev = [System.Collections.Generic.Dictionary[string,object]]::new()
                $ev['Src'] = 'codex'; $ev['U'] = "$normSid`:tok`:$idx"; $ev['Sid'] = $normSid
                $ev['T'] = $ticks; $ev['Ts'] = $ts; $ev['K'] = 'assistant'
                $ev['Mid'] = "$normSid`:tok`:$idx"
                $ev['In'] = $in; $ev['CR'] = $cr; $ev['CW5'] = $cw5; $ev['CW1'] = 0; $ev['Out'] = $out
                $ev['Model'] = if ($model) { $model } else { 'codex' }
                $ev['Tools'] = 0
                $events.Add($ev)
            }
        }
        elseif ($typ -eq 'response_item') {
            $pt = [string]$p['type']
            if ($pt -eq 'message') {
                $role = [string]$p['role']
                if ($role -eq 'user' -and -not $hasExplicitPrompt) {
                    $txt = Clean-CodexUserText (Get-CodexText $p['content'])
                    if (-not $txt -or $txt.StartsWith('# AGENTS.md')) { continue }
                    $hasExplicitPrompt = $true
                    $ev = [System.Collections.Generic.Dictionary[string,object]]::new()
                    $ev['Src'] = 'codex'; $ev['U'] = "$normSid`:$idx"; $ev['Sid'] = $normSid
                    $ev['T'] = $ticks; $ev['Ts'] = $ts; $ev['K'] = 'prompt'
                    $ev['Text'] = $txt; $ev['Img'] = 0; $ev['Cwd'] = $cwd; $ev['Dir'] = 'codex'
                    $events.Add($ev)
                }
            }
            elseif ($pt -eq 'function_call' -or $pt -eq 'custom_tool_call') {
                $ev = [System.Collections.Generic.Dictionary[string,object]]::new()
                $ev['Src'] = 'codex'; $ev['U'] = "$normSid`:tool`:$idx"; $ev['Sid'] = $normSid
                $ev['T'] = $ticks; $ev['Ts'] = $ts; $ev['K'] = 'assistant'
                $ev['Mid'] = ''; $ev['In'] = 0; $ev['CR'] = 0; $ev['CW5'] = 0; $ev['CW1'] = 0; $ev['Out'] = 0
                $ev['Model'] = if ($model) { $model } else { 'codex' }
                $ev['Tools'] = 1
                $events.Add($ev)
            }
        }
    }

    $state['sid'] = $sid; $state['cwd'] = $cwd; $state['model'] = $model
    $state['tot'] = $lastTotalSig; $state['exp'] = $hasExplicitPrompt; $state['idx'] = $idx
}

function Read-ZstLines([string]$path) {
    $zstdCmd = Get-Command zstd.exe -ErrorAction SilentlyContinue
    if ($zstdCmd) {
        $raw = & $zstdCmd.Source -dc $path 2>$null
        if ($LASTEXITCODE -eq 0 -and $raw) { return @($raw) }
    }
    $pyCmd = Get-Command python.exe -ErrorAction SilentlyContinue
    if ($pyCmd) {
        $raw = & $pyCmd.Source -c "import sys; from compression import zstd; sys.stdout.buffer.write(zstd.decompress(open(sys.argv[1],'rb').read()))" $path 2>$null
        if ($LASTEXITCODE -eq 0 -and $raw) { return @($raw) }
    }
    $null
}

if (-not $CacheDir) { $CacheDir = Join-Path $PSScriptRoot '..\cache' }
$cachePath = Join-Path $CacheDir 'codex.json'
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

$files = if (Test-Path $SessionsDir) {
    @(Get-ChildItem -Path $SessionsDir -Recurse -File | Where-Object { $_.Name.EndsWith('.jsonl') -or $_.Name.EndsWith('.jsonl.zst') })
} else { @() }

foreach ($f in $files) {
    $key = $f.FullName
    $len = [long]$f.Length
    $entry = if ($cacheFiles.ContainsKey($key)) { $cacheFiles[$key] } else { $null }
    if ($entry -and [long]$entry['len'] -eq $len) { continue }

    $fallbackSid = ($f.BaseName -replace '\.jsonl$', '' -replace '^rollout-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-', '')
    if (-not $fallbackSid) { $fallbackSid = 'codex-session' }

    if ($f.Name.EndsWith('.jsonl.zst')) {
        $lines = Read-ZstLines $key
        if ($null -eq $lines) { continue }
        $events = [System.Collections.Generic.List[object]]::new()
        $state = @{ sid = ''; cwd = ''; model = ''; tot = ''; exp = $false; idx = 0 }
        Parse-CodexLines $lines $state $events $fallbackSid 0
        $e2 = [System.Collections.Generic.Dictionary[string,object]]::new()
        $e2['off'] = $len; $e2['len'] = $len; $e2['st'] = $state; $e2['ev'] = $events.ToArray()
        $cacheFiles[$key] = $e2
    }
    else {
        $events = [System.Collections.Generic.List[object]]::new()
        $offset = [long]0
        $state = @{ sid = ''; cwd = ''; model = ''; tot = ''; exp = $false; idx = 0 }
        if ($entry -and [long]$entry['off'] -le $len) {
            $offset = [long]$entry['off']
            foreach ($x in $entry['ev']) { $events.Add($x) }
            if ($entry['st'] -is [System.Collections.IDictionary]) {
                foreach ($k in $entry['st'].Keys) { $state[$k] = $entry['st'][$k] }
            }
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
                $lines = @($text.Split("`n") | ForEach-Object { $_.TrimEnd("`r") })
                Parse-CodexLines $lines $state $events $fallbackSid ([int]$state['idx'])
                $offset = $offset + $lastNl + 1
            }
        }
        $e2 = [System.Collections.Generic.Dictionary[string,object]]::new()
        $e2['off'] = $offset; $e2['len'] = $len; $e2['st'] = $state; $e2['ev'] = $events.ToArray()
        $cacheFiles[$key] = $e2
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
    foreach ($ev in $cacheFiles[$key]['ev']) { $allEvents.Add($ev) }
}

@{
    Source = 'codex'
    Files  = [int]$cacheFiles.Count
    Events = $allEvents
}
