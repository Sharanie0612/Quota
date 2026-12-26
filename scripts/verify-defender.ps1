# Synthetic Defender-shaped XML only. This test does not access the event log.
$ErrorActionPreference = 'Stop'
function New-FixtureEvent($Id, $Path, $ProcessName) {
    $entry = [pscustomobject]@{ Id = $Id; TimeCreated = Get-Date; Resource = $Path; ProcessName = $ProcessName }
    $entry | Add-Member -MemberType ScriptMethod -Name ToXml -Value {
        @"
<Event><EventData>
<Data Name="Threat Name">Test:Win32/Synthetic</Data>
<Data Name="Threat ID">42</Data>
<Data Name="Detection User">private-user</Data>
<Data Name="Path">$($this.Resource)</Data>
<Data Name="Process Name">$($this.ProcessName)</Data>
<Data Name="Action Name">Quarantine</Data>
<Data Name="Unused">private-field</Data>
</EventData></Event>
"@
    }
    $entry
}

function Get-WinEvent {
    [CmdletBinding()]
    param($FilterHashtable)
    if ($FilterHashtable.LogName -ne 'Microsoft-Windows-Windows Defender/Operational' -or
        ($FilterHashtable.Id -join ',') -ne '1116,1117,1118,1119') { throw 'Unexpected log filter' }
    New-FixtureEvent 1116 'file:_D:\private-user\Quota_1.0.4501_x64-setup.exe;file:_D:\private-user\Quota\quota.exe' 'unknown'
    New-FixtureEvent 1117 'file:_D:\Quota\WebView2Loader.dll' 'unknown'
    New-FixtureEvent 1118 'file:_D:\private-user\private-data' 'D:\private-user\quota.exe'
    New-FixtureEvent 1119 'file:_D:\private-user\myquota.exe' 'unknown'
}
$raw = & "$PSScriptRoot\check-defender.ps1"
$report = $raw | ConvertFrom-Json
if ($raw -match 'private-|D:\\' -or $report.Matches -ne 3 -or $report.Events[0].Files.Count -ne 2 -or
    $report.Events[0].Threat -ne 'Test:Win32/Synthetic' -or $report.Events[1].Action -ne 'Quarantine' -or
    $report.Events[1].Files[0] -ne 'WebView2Loader.dll' -or !$report.Events[2].QuotaProcess -or
    $report.Events[2].Files.Count -ne 0) { throw 'Attribution or redaction failed' }

function Get-WinEvent { [CmdletBinding()]param($FilterHashtable) }
$empty = & "$PSScriptRoot\check-defender.ps1" -Days 7 | ConvertFrom-Json
if ($empty.Matches -ne 0 -or $empty.Days -ne 7) { throw 'Incorrect empty result' }

function Get-WinEvent { [CmdletBinding()]param($FilterHashtable) throw 'private-error' }
try { & "$PSScriptRoot\check-defender.ps1"; throw 'Missing error' }
catch { if ($_.Exception.Message -notlike 'Defender event history unavailable*') { throw } }
'PASS Defender event filtering, redaction, empty result and unavailable log'
