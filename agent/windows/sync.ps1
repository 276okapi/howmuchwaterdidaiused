#requires -Version 5.1
<#
.SYNOPSIS
  howmuchwaterdidaiused - agent: liczy statystyki z lokalnych transkryptów asystenta AI
  i wysyła je na Twoje konto. Nic nie wyświetla i nie zapisuje raportów na dysku.
  Uruchamiany cyklicznie przez Harmonogram zadań (zadanie "howmuchwaterdidaiused", tworzy je
  instalator howmuchwaterdidaiused-setup.exe albo register-task.ps1).

  Strona składa z tego pliku także agenta w jednym pliku (zakładka Webhook, "Ręcznie"): wpisuje
  wtedy ustawienia w $AgentConfig, a pliki liczące w $AgentFiles, zamiast config.json obok.

.DESCRIPTION
  1. Szybki pre-check sprawdza, czy zmieniły się lokalne pliki włączonych źródeł (Claude Code,
     Codex, Antigravity, Cursor); bez zmian nie uruchamia parserów ani nie wysyła żądania HTTP.
  2. build-report.ps1 czyta transkrypty przyrostowo i zapisuje dane tymczasowo w dane.json
     (usuwany po wysłaniu).
  3. Zgodnie z config.json usuwa treść promptów (shareText = false) i anonimizuje nazwy
     projektów deterministycznie ("projekt-<hash>") przed wysłaniem.
  4. Po reinstalacji lub z -All uzgadnia z /api/ingest/state, które dni są już na serwerze,
     a przed POST sprawdza hash ładunku, żeby nie wysyłać powtórzeń ani pustych zapytań.

  Pliki w tym folderze: config.json (ustawienia i klucz), stan.json (ostatnia synchronizacja),
  projekty.json (zapisane mapowania projektów), sync.log (dziennik),
  cache\ (pamięć podręczna liczenia, żeby kolejne uruchomienia czytały tylko nowe dane).

.EXAMPLE
  powershell -NoProfile -ExecutionPolicy Bypass -File .\sync.ps1          # wyślij nowe dane
  powershell -NoProfile -ExecutionPolicy Bypass -File .\sync.ps1 -All     # wyślij brakujące dane z historii
#>
param(
    # Sync missing/changed days across the whole history, not only prompts since the last sync.
    [switch]$All,
    # Re-read all transcripts from the beginning (passed to build-report.ps1).
    [switch]$Full,
    # No console output (scheduled task); everything still goes to sync.log.
    [switch]$Quiet
)
# --- end of parameters: the site builds the one-file agent from the code below ---

$ErrorActionPreference = 'Stop'
$AgentVersion = '1.1.1'
# one-file agent: settings and files are in the script, the working folder is fixed
$oneFile = Test-Path variable:AgentConfig
$here = if ($oneFile) { Join-Path $env:LOCALAPPDATA 'howmuchwaterdidaiused' } else { $PSScriptRoot }
New-Item -ItemType Directory -Force -Path $here | Out-Null
$cfgPath = Join-Path $here 'config.json'
$statePath = Join-Path $here 'stan.json'
$mapPath = Join-Path $here 'projekty.json'
$logPath = Join-Path $here 'sync.log'
$dataPath = Join-Path $here 'dane.json'
$utf8 = New-Object System.Text.UTF8Encoding($false)
$inv = [Globalization.CultureInfo]::InvariantCulture

Add-Type -AssemblyName System.Web.Extensions
$json = New-Object System.Web.Script.Serialization.JavaScriptSerializer
$json.MaxJsonLength = [int]::MaxValue
$json.RecursionLimit = 1000

# the log is kept short: last ~500 lines
if ((Test-Path $logPath) -and (Get-Item $logPath).Length -gt 256KB) {
    $tail = Get-Content -LiteralPath $logPath -Tail 500 -Encoding UTF8
    [IO.File]::WriteAllLines($logPath, $tail, $utf8)
}
function Log([string]$m, [string]$color = 'Gray') {
    [IO.File]::AppendAllText($logPath, ('{0:yyyy-MM-dd HH:mm:ss}  {1}' -f (Get-Date), $m) + "`r`n", $utf8)
    if (-not $Quiet) { Write-Host $m -ForegroundColor $color }
}
function Read-JsonFile([string]$path) {
    if (-not (Test-Path $path)) { return $null }
    $json.DeserializeObject([IO.File]::ReadAllText($path, [Text.Encoding]::UTF8))
}
function Write-JsonFile([string]$path, $obj) {
    [IO.File]::WriteAllText($path, $json.Serialize($obj), $utf8)
}
function Get-Sha256Hex([string]$text) {
    $sha = [System.Security.Cryptography.SHA256]::Create()
    try {
        $bytes = $sha.ComputeHash($utf8.GetBytes($text))
        ([BitConverter]::ToString($bytes) -replace '-', '').ToLowerInvariant()
    } finally {
        $sha.Dispose()
    }
}
function Add-DirSignature($list, [string]$srcName, [string]$dir, [string[]]$exts) {
    if (-not (Test-Path -LiteralPath $dir)) { $list.Add("$srcName`:0:0:0"); return }
    $files = @(Get-ChildItem -LiteralPath $dir -Recurse -File -ErrorAction SilentlyContinue | Where-Object {
        $n = $_.Name
        foreach ($ext in $exts) { if ($n.EndsWith($ext)) { return $true } }
        return $false
    })
    [long]$totalBytes = 0; [long]$maxTicks = 0
    foreach ($f in $files) {
        $totalBytes += $f.Length
        if ($f.LastWriteTimeUtc.Ticks -gt $maxTicks) { $maxTicks = $f.LastWriteTimeUtc.Ticks }
    }
    $list.Add("$srcName`:$($files.Count):$totalBytes`:$maxTicks")
}
function Get-SourceSignature([string[]]$sources) {
    $parts = New-Object 'System.Collections.Generic.List[string]'
    foreach ($src in $sources) {
        if ($src -eq 'claude-code') {
            Add-DirSignature $parts 'claude-code' (Join-Path $env:USERPROFILE '.claude\projects') @('.jsonl')
        } elseif ($src -eq 'codex') {
            Add-DirSignature $parts 'codex' (Join-Path $env:USERPROFILE '.codex\sessions') @('.jsonl', '.jsonl.zst')
        } elseif ($src -eq 'antigravity') {
            Add-DirSignature $parts 'antigravity' (Join-Path $env:USERPROFILE '.gemini\antigravity\brain') @('transcript.jsonl')
        } elseif ($src -eq 'cursor') {
            $dbBase = Join-Path $env:APPDATA 'Cursor\User\globalStorage'
            $cFiles = @()
            foreach ($suffix in @('state.vscdb', 'state.vscdb-wal', 'state.vscdb-shm')) {
                $p = Join-Path $dbBase $suffix
                if (Test-Path -LiteralPath $p) { $cFiles += (Get-Item -LiteralPath $p) }
            }
            [long]$b = 0; [long]$mt = 0
            foreach ($f in $cFiles) {
                $b += $f.Length
                if ($f.LastWriteTimeUtc.Ticks -gt $mt) { $mt = $f.LastWriteTimeUtc.Ticks }
            }
            $parts.Add("cursor:$($cFiles.Count):$b`:$mt")
        }
    }
    $parts.Sort([StringComparer]::Ordinal)
    ($parts -join ';')
}
function Get-AnonProjectName([string]$name, $map) {
    if ($map.ContainsKey($name)) { return [string]$map[$name] }
    $hex = (Get-Sha256Hex $name).Substring(0, 8)
    $anon = "projekt-$hex"
    $map[$name] = $anon
    return $anon
}
function Get-TurnEpochMs([string]$iso) {
    $dto = [DateTimeOffset]::Parse($iso, $inv)
    [long][Math]::Floor(($dto.UtcTicks - 621355968000000000L) / 10000)
}
function Get-DayDigests($turnList) {
    $byDay = @{}
    foreach ($t in $turnList) {
        $src = if ($t['src']) { [string]$t['src'] } else { 'claude-code' }
        $dto = [DateTimeOffset]::Parse([string]$t['s'], $inv).ToUniversalTime()
        $day = $dto.ToString('yyyy-MM-dd', $inv)
        $sMs = Get-TurnEpochMs ([string]$t['s'])
        $eMs = Get-TurnEpochMs ([string]$t['e'])
        $oVal = if ($null -ne $t['o']) { [long]$t['o'] } else { 0L }
        $inVal = if ($null -ne $t['in']) { [long]$t['in'] } else { 0L }
        $crVal = if ($null -ne $t['cr']) { [long]$t['cr'] } else { 0L }
        $cwVal = if ($null -ne $t['cw']) { [long]$t['cw'] } else { 0L }
        $aVal = if ($null -ne $t['a']) { [long]$t['a'] } else { 0L }
        $kVal = if ($null -ne $t['k']) { [long]$t['k'] } else { 0L }
        $pRaw = if ($null -ne $t['p']) { [string]$t['p'] } else { '' }
        $pVal = if ($pRaw.Length -gt 120) { $pRaw.Substring(0, 120) } else { $pRaw }
        $xVal = if ($t['x'] -is [string]) { [string]$t['x'] } else { '' }
        $twVal = if ($t['tw'] -is [string]) { [string]$t['tw'] } else { '' }
        $xLen = [Math]::Min($xVal.Length, 1000)
        $twLen = [Math]::Min($twVal.Length, 4000)
        $line = "$src|$($t['sid'])|$sMs|$eMs|$oVal|$inVal|$crVal|$cwVal|$aVal|$kVal|$pVal|$xLen|$twLen"
        if (-not $byDay.ContainsKey($day)) {
            $byDay[$day] = New-Object 'System.Collections.Generic.List[string]'
        }
        $byDay[$day].Add($line)
    }
    $out = @{}
    foreach ($day in $byDay.Keys) {
        $list = $byDay[$day]
        $list.Sort([StringComparer]::Ordinal)
        $out[$day] = (Get-Sha256Hex ($list -join "`n")).Substring(0, 16)
    }
    return $out
}
function Save-SyncState($state, $newEnds, [string]$sourcesSig, [string]$sourceSig, [string]$payloadHash) {
    $state['lastSync'] = [DateTimeOffset]::Now.ToString('o')
    $endMap = @{}
    $maxEnd = [DateTimeOffset]::MinValue
    foreach ($sk in $newEnds.Keys) {
        $endMap[$sk] = $newEnds[$sk].ToString('o')
        if ($newEnds[$sk] -gt $maxEnd) { $maxEnd = $newEnds[$sk] }
    }
    $state['lastEndBySource'] = $endMap
    if ($maxEnd -gt [DateTimeOffset]::MinValue) { $state['lastEnd'] = $maxEnd.ToString('o') }
    $state['agentVersion'] = $AgentVersion
    $state['sources'] = $sourcesSig
    $state['sourceSig'] = $sourceSig
    $state['shareText'] = $shareText
    $state['shareProjects'] = $shareProjects
    $state['lastPayloadHash'] = $payloadHash
    Write-JsonFile $statePath $state
    Remove-Item -LiteralPath $dataPath -ErrorAction SilentlyContinue
}

try {
    # --- settings -----------------------------------------------------------------
    if ($oneFile) {
        $cfg = $AgentConfig
        # the counting script and its rules travel inside the one-file agent
        foreach ($name in $AgentFiles.Keys) {
            $target = Join-Path $here $name
            if ($name -eq 'ceny.json' -and (Test-Path $target)) { continue }   # kept up to date by build-report.ps1
            $content = [string]$AgentFiles[$name]
            if (-not (Test-Path $target) -or [IO.File]::ReadAllText($target) -ne $content) {
                [IO.File]::WriteAllText($target, $content, $utf8)
            }
        }
    } else {
        $cfg = Read-JsonFile $cfgPath
    }
    if (-not $cfg -or -not $cfg['server'] -or -not $cfg['apiKey']) {
        throw "Brak adresu strony albo klucza API (config.json). Pobierz webhook ponownie ze strony."
    }
    $server = ([string]$cfg['server']).TrimEnd('/')
    if ($server -eq 'https://howmuchwaterdidaiused.sikorajakub.pl') { $server = 'https://howmuchwaterdidaiused.com' }   # the site moved
    $supported = @('claude-code', 'codex', 'antigravity', 'cursor')
    $activeList = [System.Collections.Generic.List[string]]::new()
    if ($cfg['sources']) {
        foreach ($s in $cfg['sources']) {
            $sv = [string]$s
            if ($sv -and ($supported -contains $sv) -and (-not $activeList.Contains($sv))) {
                $activeList.Add($sv)
            }
        }
    }
    [string[]]$activeSources = $activeList.ToArray()
    if ($activeSources.Count -eq 0) {
        Log 'Żadne obsługiwane źródło danych nie jest włączone (config.json: sources). Nic do wysłania.' 'Yellow'
        exit 0
    }
    $shareText = $cfg['shareText'] -eq $true
    $shareProjects = $cfg['shareProjects'] -eq $true

    $state = Read-JsonFile $statePath
    if (-not $state) { $state = @{} }
    $sortedActive = [string[]]$activeSources.Clone()
    [Array]::Sort($sortedActive)
    $sourcesSig = $sortedActive -join ','
    $sourcesChanged = $state.ContainsKey('sources') -and ([string]$state['sources'] -ne $sourcesSig)
    $sharingChanged = $state.ContainsKey('shareText') -and (($state['shareText'] -eq $true) -ne $shareText -or ($state['shareProjects'] -eq $true) -ne $shareProjects)
    $sourceSig = Get-SourceSignature $activeSources

    # --- 0. fast local pre-check --------------------------------------------------
    if (-not $All -and -not $Full -and -not $sharingChanged -and -not $sourcesChanged -and $state.ContainsKey('lastSync') -and ($state['agentVersion'] -eq $AgentVersion) -and ($state['sourceSig'] -eq $sourceSig)) {
        Log 'Brak zmian lokalnych — pomijam wysyłkę.' 'DarkGray'
        exit 0
    }

    # --- 1. compute (incremental; data only, no report) ---------------------------
    $brArgs = @{ OutDir = $here; JsonOut = $dataPath }
    if (-not $oneFile) { $brArgs['Sources'] = $activeSources }
    if ($Full) { $brArgs['Full'] = $true }
    $out = & (Join-Path $here 'build-report.ps1') @brArgs *>&1 | Out-String
    foreach ($line in ($out -split "`r?`n" | Where-Object { $_.Trim() })) { [IO.File]::AppendAllText($logPath, "    $line`r`n", $utf8) }
    $data = Read-JsonFile $dataPath
    $turns = if ($data -and $data['turns']) { @($data['turns']) } else { @() }

    # --- 2. select and anonymize --------------------------------------------------
    # Track watermark independently per source so an active tool never hides recent history of another tool.
    $prevEnds = @{}
    if ($state['lastEndBySource'] -is [System.Collections.IDictionary]) {
        foreach ($sk in $state['lastEndBySource'].Keys) {
            try { $prevEnds[[string]$sk] = [DateTimeOffset]::Parse([string]$state['lastEndBySource'][$sk], $inv) } catch { }
        }
    } elseif ($state['lastEnd']) {
        try {
            $legacyEnd = [DateTimeOffset]::Parse([string]$state['lastEnd'], $inv)
            foreach ($sk in $activeSources) { $prevEnds[$sk] = $legacyEnd }
        } catch { }
    }
    $hasAnyPrevEnd = $prevEnds.Count -gt 0

    $sinceBySource = @{}
    if (-not $All -and -not $sharingChanged -and -not $sourcesChanged) {
        foreach ($sk in $activeSources) {
            if ($prevEnds.ContainsKey($sk)) {
                # prompts can still grow after the last sync (a long agent run): resend the last 2 days for this source
                $sinceBySource[$sk] = $prevEnds[$sk].AddDays(-2)
            }
        }
    }

    $map = Read-JsonFile $mapPath
    $projects = New-Object 'System.Collections.Generic.Dictionary[string,object]'
    if ($map) { foreach ($k in $map.Keys) { $projects[$k] = $map[$k] } }

    $send = New-Object 'System.Collections.Generic.List[object]'
    $newEnds = @{}
    foreach ($sk in $prevEnds.Keys) { $newEnds[$sk] = $prevEnds[$sk] }
    foreach ($t in $turns) {
        if (-not $t.ContainsKey('src') -or -not $t['src']) { $t['src'] = 'claude-code' }
        $tSrc = [string]$t['src']
        $end = [DateTimeOffset]::Parse([string]$t['e'], $inv)
        if (-not $newEnds.ContainsKey($tSrc) -or $end -gt $newEnds[$tSrc]) { $newEnds[$tSrc] = $end }
        if ($sinceBySource.ContainsKey($tSrc) -and $end -lt $sinceBySource[$tSrc]) { continue }
        if (-not $shareText) { [void]$t.Remove('x'); [void]$t.Remove('tw') }
        if (-not $shareProjects) {
            $t['p'] = Get-AnonProjectName ([string]$t['p']) $projects
        }
        $send.Add($t)
    }
    if (-not $shareProjects) { Write-JsonFile $mapPath $projects }

    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

    # --- 2b. reconcile with server on reinstall / missing state / -All ------------
    $serverSkippedDays = 0
    if ($send.Count -gt 0 -and (-not $hasAnyPrevEnd -or $All)) {
        $serverDays = $null
        try {
            $stateRes = Invoke-RestMethod -Uri "$server/api/ingest/state" -Method Get -TimeoutSec 20 `
                -Headers @{ 'x-api-key' = [string]$cfg['apiKey'] }
            if ($stateRes -and $stateRes.days) {
                $serverDays = @{}
                foreach ($prop in $stateRes.days.PSObject.Properties) {
                    $serverDays[$prop.Name] = [string]$prop.Value
                }
            }
        } catch {
            $code = 0
            if ($_.Exception.Response) { $code = [int]$_.Exception.Response.StatusCode }
            if ($code -eq 401) { throw "Serwer nie przyjął klucza API (401). Na stronie wygenerowano nowy klucz: pobierz webhook ponownie (zakładka Webhook)." }
            # older server or transient error: fall back cleanly to normal upload
        }
        if ($serverDays -and $serverDays.Count -gt 0) {
            $localDays = Get-DayDigests $send
            $filtered = New-Object 'System.Collections.Generic.List[object]'
            $matchedDays = @{}
            foreach ($t in $send) {
                $day = [DateTimeOffset]::Parse([string]$t['s'], $inv).ToUniversalTime().ToString('yyyy-MM-dd', $inv)
                if ($serverDays.ContainsKey($day) -and $localDays[$day] -eq $serverDays[$day]) {
                    $matchedDays[$day] = $true
                    continue
                }
                $filtered.Add($t)
            }
            $serverSkippedDays = $matchedDays.Count
            $send = $filtered
        }
    }

    # --- 2c. local payload hash check ---------------------------------------------
    $payloadHash = Get-Sha256Hex ("$shareText|$shareProjects|$sourcesSig|" + $json.Serialize($send.ToArray()))
    if ($send.Count -eq 0 -or (-not $All -and -not $sharingChanged -and -not $sourcesChanged -and $state['lastPayloadHash'] -eq $payloadHash)) {
        Save-SyncState $state $newEnds $sourcesSig $sourceSig $payloadHash
        if ($serverSkippedDays -gt 0) {
            Log "Dane już są na serwerze (pominięto $serverSkippedDays niezmienionych dni) — pomijam wysyłkę." 'DarkGray'
        } else {
            Log 'Brak nowych lub zmienionych promptów — pomijam zapytanie HTTP.' 'DarkGray'
        }
        exit 0
    }

    # --- 3. send (chunked safely under reverse-proxy body limits, with retry) -----
    function Send-IngestBatch($batchTurns) {
        $agentMeta = @{ version = [string]$AgentVersion; os = 'windows'; source = [string]$activeSources[0]; sources = [string[]]$activeSources }
        $payload = $json.Serialize(@{ turns = $batchTurns.ToArray(); agent = $agentMeta })
        $bytes = $utf8.GetBytes($payload)
        for ($attempt = 1; $attempt -le 2; $attempt++) {
            try {
                return Invoke-RestMethod -Uri "$server/api/ingest" -Method Post -TimeoutSec 120 `
                    -Headers @{ 'x-api-key' = [string]$cfg['apiKey'] } `
                    -ContentType 'application/json; charset=utf-8' -Body $bytes
            } catch {
                $code = 0
                if ($_.Exception.Response) { $code = [int]$_.Exception.Response.StatusCode }
                if ($code -eq 401) { throw "Serwer nie przyjął klucza API (401). Na stronie wygenerowano nowy klucz: pobierz webhook ponownie (zakładka Webhook)." }
                if ($code -eq 413 -and $batchTurns.Count -gt 50) {
                    $mid = [int][Math]::Floor($batchTurns.Count / 2)
                    $r1 = Send-IngestBatch ($batchTurns.GetRange(0, $mid))
                    $r2 = Send-IngestBatch ($batchTurns.GetRange($mid, $batchTurns.Count - $mid))
                    return @{
                        accepted = [int]$r1.accepted + [int]$r2.accepted
                        skipped = [int]$r1.skipped + [int]$r2.skipped
                        rejectedCount = [int]$r1.rejectedCount + [int]$r2.rejectedCount
                        rejected = @($r1.rejected) + @($r2.rejected)
                    }
                }
                if ($attempt -ge 2) { throw "Nie udało się wysłać danych na $server ($($_.Exception.Message))." }
                Start-Sleep -Seconds 2
            }
        }
    }

    $accepted = 0; $rejected = 0; $skipped = 0; $rejSample = @()
    for ($i = 0; $i -lt $send.Count; $i += 250) {
        $chunk = $send.GetRange($i, [Math]::Min(250, $send.Count - $i))
        $res = Send-IngestBatch $chunk
        $accepted += [int]$res.accepted
        if ($null -ne $res.skipped) { $skipped += [int]$res.skipped }
        $rejected += [int]$res.rejectedCount
        if ($res.rejected -and $rejSample.Count -lt 5) {
            foreach ($rj in $res.rejected) {
                if ($rejSample.Count -lt 5) { $rejSample += "$($rj.index):$($rj.reason)" }
            }
        }
    }

    Save-SyncState $state $newEnds $sourcesSig $sourceSig $payloadHash

    $msg = "Wysłano $($send.Count) z $($turns.Count) promptów: przyjęte $accepted"
    if ($skipped) { $msg += " (bez zmian $skipped)" }
    if ($rejected) { $msg += ", odrzucone $rejected (" + ($rejSample -join '; ') + ")" }
    Log $msg 'Green'
    if (-not $Quiet) { Write-Host "Raport: $server/dashboard" }
    exit 0
} catch {
    Log "BŁĄD: $($_.Exception.Message)" 'Red'
    exit 1
}
