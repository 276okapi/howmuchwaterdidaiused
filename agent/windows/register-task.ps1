#requires -Version 5.1
<#
.SYNOPSIS
  Tworzy (albo usuwa) zadanie "howmuchwaterdidaiused" w Harmonogramie zadań, które uruchamia sync.ps1
  z tego folderu w tle. Nie wymaga uprawnień administratora: zadanie działa na Twoim koncie.
  Używa go instalator howmuchwaterdidaiused-setup.exe; przy instalacji ręcznej uruchom go sam.

.EXAMPLE
  powershell -NoProfile -ExecutionPolicy Bypass -File .\register-task.ps1 -Interval 1h
  powershell -NoProfile -ExecutionPolicy Bypass -File .\register-task.ps1 -Remove
#>
param(
    # 30m, 1h (recommended), 6h or 1d (once a day at 17:30)
    [ValidateSet('30m', '1h', '6h', '1d')][string]$Interval = '1h',
    [switch]$Remove,
    [string]$TaskName = 'howmuchwaterdidaiused'
)
$ErrorActionPreference = 'Stop'

$vbs = Join-Path $PSScriptRoot 'sync-hidden.vbs'

if ($Remove) {
    if (Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue) {
        Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
    }
    if (Test-Path $vbs) {
        Remove-Item -Path $vbs -Force -ErrorAction SilentlyContinue
    }
    exit 0
}

# Launch powershell.exe via wscript.exe (GUI subsystem) so Task Scheduler never flashes a console window.
$vbsLines = @(
    'Dim fso, dir, ps, cmd'
    'Set fso = CreateObject("Scripting.FileSystemObject")'
    'dir = fso.GetParentFolderName(WScript.ScriptFullName)'
    'ps = fso.BuildPath(dir, "sync.ps1")'
    'cmd = "powershell.exe -NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File """ & ps & """ -Quiet"'
    'CreateObject("WScript.Shell").Run cmd, 0, True'
)
[System.IO.File]::WriteAllLines($vbs, $vbsLines, [System.Text.Encoding]::ASCII)

$wscript = Join-Path $env:SystemRoot 'System32\wscript.exe'
$action = New-ScheduledTaskAction -Execute $wscript `
    -Argument "//B //NoLogo `"$vbs`"" `
    -WorkingDirectory $PSScriptRoot
if ($Interval -eq '1d') {
    $intervalTrigger = New-ScheduledTaskTrigger -Daily -At '17:30'
} else {
    $minutes = @{ '30m' = 30; '1h' = 60; '6h' = 360 }[$Interval]
    $intervalTrigger = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(5) -RepetitionInterval (New-TimeSpan -Minutes $minutes)
}
# Ensure synchronization also runs shortly after every reboot / Windows logon
$logonTrigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
$logonTrigger.Delay = 'PT1M'
$triggers = @($intervalTrigger, $logonTrigger)
# StartWhenAvailable: if the computer was off or asleep, run as soon as possible afterwards
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Minutes 30) `
    -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $triggers -Settings $settings `
    -Description 'Wysyła statystyki pracy z asystentem AI na Twoje konto (howmuchwaterdidaiused).' -Force | Out-Null
exit 0
