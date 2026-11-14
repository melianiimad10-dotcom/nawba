$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$dbContainer = 'workforce-demo-db'
$dbUrl = 'postgresql://workforce:workforce@localhost:55432/workforce?schema=public'

$running = docker ps --filter "name=$dbContainer" --format '{{.Names}}'
if (-not $running) {
    $exists = docker ps -a --filter "name=$dbContainer" --format '{{.Names}}'
    if ($exists) {
        docker start $dbContainer | Out-Null
    } else {
        docker run --name $dbContainer `
            -e POSTGRES_USER=workforce `
            -e POSTGRES_PASSWORD=workforce `
            -e POSTGRES_DB=workforce `
            -p 55432:5432 -d postgres:16 | Out-Null
    }
    Start-Sleep -Seconds 4
}

$logDir = Join-Path $env:TEMP 'workforce-demo'
New-Item -ItemType Directory -Path $logDir -Force | Out-Null

Push-Location $root
try {
    $env:DATABASE_URL = $dbUrl
    $env:NODE_ENV = 'development'
    $env:ALLOW_DEMO_SEED = 'true'
    npx prisma migrate deploy
    if ($LASTEXITCODE -ne 0) { throw 'Prisma migrate failed.' }
    npx prisma db seed
    if ($LASTEXITCODE -ne 0) { throw 'Prisma seed failed.' }
} finally {
    Pop-Location
}

$env:DATABASE_URL = $dbUrl
$env:PORT = '3001'
$api = Start-Process -FilePath 'node' `
    -ArgumentList 'apps/api/dist/main.js' `
    -WorkingDirectory $root `
    -WindowStyle Hidden `
    -RedirectStandardOutput (Join-Path $logDir 'api.log') `
    -RedirectStandardError (Join-Path $logDir 'api.err.log') `
    -PassThru

$env:API_URL = 'http://localhost:3001'
$web = Start-Process -FilePath 'npx.cmd' `
    -ArgumentList 'next', 'dev', '-p', '3002' `
    -WorkingDirectory (Join-Path $root 'apps/web') `
    -WindowStyle Hidden `
    -RedirectStandardOutput (Join-Path $logDir 'web.log') `
    -RedirectStandardError (Join-Path $logDir 'web.err.log') `
    -PassThru

@{
    api = $api.Id
    web = $web.Id
} | ConvertTo-Json | Set-Content (Join-Path $env:TEMP 'workforce-demo-pids.json')

Start-Sleep -Seconds 6
Write-Output "API PID: $($api.Id)"
Write-Output "WEB PID: $($web.Id)"
Write-Output 'Open: http://localhost:3002'
Write-Output 'API health: http://localhost:3001/api/health'
Write-Output "Logs: $logDir"
