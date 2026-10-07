param(
    [string]$Serial = 'AYAV6R3609022175',
    [int]$Runs = 5,
    [string]$Output = 'startup-profile-measurements.csv'
)

$ErrorActionPreference = 'Stop'
$adbTool = Join-Path $env:LOCALAPPDATA 'Android\Sdk\platform-tools\adb.exe'
if (-not (Test-Path -LiteralPath $adbTool)) { throw 'Android adb was not found' }

$results = @()
for ($run = 1; $run -le $Runs; $run++) {
    & $adbTool -s $Serial logcat -c | Out-Null
    & $adbTool -s $Serial shell am force-stop com.teamsanad.driver | Out-Null
    $launch = & $adbTool -s $Serial shell am start -W -n com.teamsanad.driver/.MainActivity
    $totalTime = ($launch | Select-String '^TotalTime:\s*(\d+)' | Select-Object -First 1).Matches.Groups[1].Value

    $lines = @()
    for ($attempt = 0; $attempt -lt 40; $attempt++) {
        $lines = & $adbTool -s $Serial logcat -d -v brief -s 'DRIVER_LIFECYCLE:I' 'flutter:I' '*:S'
        if ($lines -match 'step=first_useful_frame_(home|login)') { break }
        Start-Sleep -Milliseconds 500
    }
    $row = [ordered]@{ run = $run; activityMs = [int]$totalTime; firstFrameMs = $null; requests = $null; constructMs = $null; accessMs = $null; refreshMs = $null; profileReadMs = $null; allKeysMs = $null; jsonDecodeMs = $null; sessionTotalMs = $null }
    foreach ($line in $lines) {
        if ($line -match 'DRIVER_STORAGE step=([a-z_]+) durationUs=(\d+)') {
            $duration = [math]::Round(([double]$Matches[2] / 1000), 2)
            switch ($Matches[1]) {
                'api_and_storage_object_construct' { $row.constructMs = $duration }
                'secure_access_token_read' { $row.accessMs = $duration }
                'secure_refresh_token_read' { $row.refreshMs = $duration }
                'secure_profile_read' { $row.profileReadMs = $duration }
                'secure_all_keys_read' { $row.allKeysMs = $duration }
                'profile_json_decode' { $row.jsonDecodeMs = $duration }
                'cached_session_total' { $row.sessionTotalMs = $duration }
            }
        }
        if ($line -match 'step=first_useful_frame_(?:home|login) elapsedMs=(\d+) requests=(\d+)') {
            $row.firstFrameMs = [int]$Matches[1]
            $row.requests = [int]$Matches[2]
        }
    }
    if ($null -eq $row.firstFrameMs) { throw "No first Flutter frame observed for run $run" }
    $results += [pscustomobject]$row
    Write-Output ([pscustomobject]$row)
}

$results | Export-Csv -LiteralPath $Output -NoTypeInformation -Encoding UTF8
$orderedFrames = @($results | ForEach-Object firstFrameMs | Sort-Object)
$orderedSessions = @($results | ForEach-Object sessionTotalMs | Sort-Object)
Write-Output "median_first_frame_ms=$($orderedFrames[[math]::Floor($orderedFrames.Count / 2)])"
Write-Output "median_session_ms=$($orderedSessions[[math]::Floor($orderedSessions.Count / 2)])"
Write-Output "csv=$Output"
