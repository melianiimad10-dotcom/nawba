$ErrorActionPreference = 'Stop'

$pidFile = Join-Path $env:TEMP 'workforce-demo-pids.json'
if (Test-Path $pidFile) {
    $pids = Get-Content $pidFile | ConvertFrom-Json
    foreach ($processId in @($pids.api, $pids.web)) {
        if ($processId) {
            taskkill /PID $processId /T /F 2>$null | Out-Null
        }
    }
    Remove-Item $pidFile -Force
}

docker stop workforce-demo-db 2>$null | Out-Null
Write-Output 'Demo stopped.'
