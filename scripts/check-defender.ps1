# Read-only local diagnostic. Keep raw XML, paths, account names and command lines out of the output.
[CmdletBinding()]
param([ValidateRange(1, 90)][int]$Days = 14)
$ErrorActionPreference = 'Stop'

function Get-QuotaDetectionSummary($Record) {
    $xml = [xml]$Record.ToXml()
    $fields = @{}
    foreach ($field in $xml.Event.EventData.Data) {
        $fields[$field.GetAttribute('Name')] = $field.InnerText
    }

    $resource = [string]$fields['Path']
    $quotaProcess = $fields['Process Name'] -match '(?:^|[\\/])quota\.exe$'
    $programs = '(?i)(?:^|[\\/])(quota\.exe|quota(?:[_-](?:[0-9.]+[_-]x64|windows-x64))?[_-]setup\.exe)(?=$|[;,|\s])'
    $names = @([regex]::Matches($resource, $programs) | ForEach-Object { $_.Groups[1].Value })
    $inFolder = $resource -match '[\\/]Quota[\\/]'
    if (!$quotaProcess -and !$names.Count -and !$inFolder) { return }
    if ($resource -match '[\\/]Quota[\\/](WebView2Loader\.dll|uninstall\.exe)(?=$|[;,|\s])') {
        $names += $Matches[1]
    }

    [ordered]@{
        Time = $Record.TimeCreated.ToString('o')
        EventId = $Record.Id
        Threat = $fields['Threat Name']
        ThreatId = $fields['Threat ID']
        Action = $fields['Action Name']
        Source = $fields['Source Name']
        Files = @($names | Select-Object -Unique)
        InQuotaFolder = $inFolder
        QuotaProcess = $quotaProcess
        Intelligence = $fields['Security intelligence Version']
        Engine = $fields['Engine Version']
    }
}

$filter = @{
    LogName = 'Microsoft-Windows-Windows Defender/Operational'
    Id = 1116, 1117, 1118, 1119
    StartTime = (Get-Date).AddDays(-$Days)
}
try {
    $events = @(Get-WinEvent -FilterHashtable $filter -ErrorAction Stop)
} catch {
    if ($_.FullyQualifiedErrorId -notlike 'NoMatchingEventsFound*') {
        throw 'Defender event history unavailable. Check Windows Security > Protection history on the affected device.'
    }
    $events = @()
}
$rows = @(foreach ($event in $events) { Get-QuotaDetectionSummary $event })
[ordered]@{ Days = $Days; Matches = $rows.Count; Events = $rows } | ConvertTo-Json -Depth 4
