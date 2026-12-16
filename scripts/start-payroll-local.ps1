$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$logs = Join-Path $env:LOCALAPPDATA 'Nawba/payroll'
New-Item -ItemType Directory -Force -Path $logs | Out-Null
docker start nawba-demo-db | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Start Docker Desktop and try again.' }
for ($attempt = 0; $attempt -lt 30; $attempt++) {
    docker exec nawba-demo-db pg_isready -U nawba -d nawba_payroll *> $null
    if ($LASTEXITCODE -eq 0) { break }
    Start-Sleep -Seconds 1
}
$stateUrlFile = Join-Path (Join-Path $env:TEMP 'nawba-demo') 'db-url.txt'
if ($env:DEMO_DATABASE_URL) {
    $payrollUrl = $env:DEMO_DATABASE_URL
} elseif (Test-Path $stateUrlFile) {
    $payrollUrl = (Get-Content -Path $stateUrlFile -Raw).Trim()
} else {
    throw 'Start the demo stack first (scripts/start-demo.ps1) or set DEMO_DATABASE_URL.'
}
$env:DEMO_DATABASE_URL = $payrollUrl -replace '/nawba\?', '/nawba_payroll?'
$env:PORT = '3011'
if (-not (Get-NetTCPConnection -LocalPort 3011 -State Listen -ErrorAction SilentlyContinue)) {
    Start-Process node -ArgumentList 'scripts/start-demo-api.mjs' -WorkingDirectory $root -WindowStyle Hidden -RedirectStandardOutput (Join-Path $logs 'api.log') -RedirectStandardError (Join-Path $logs 'api-error.log')
}
$env:API_URL = 'http://127.0.0.1:3011'
if (-not (Get-NetTCPConnection -LocalPort 3012 -State Listen -ErrorAction SilentlyContinue)) {
    Start-Process node -ArgumentList 'node_modules/next/dist/bin/next','dev','apps/web','--hostname','127.0.0.1','--port','3012' -WorkingDirectory $root -WindowStyle Hidden -RedirectStandardOutput (Join-Path $logs 'web.log') -RedirectStandardError (Join-Path $logs 'web-error.log')
}
