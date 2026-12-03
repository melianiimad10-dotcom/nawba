$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$dbContainer = 'workforce-demo-db'
# Credentials must be supplied by the caller, never shared defaults.
$dbUrl = $env:DEMO_DATABASE_URL
if (-not $dbUrl) { throw 'DEMO_DATABASE_URL is required.' }
$database = [Uri]$dbUrl
if ($database.Host -notin @('localhost', '127.0.0.1')) {
    throw 'The demo launcher only supports a local PostgreSQL database.'
}
if ($database.Port -ne 55432) { throw 'Use port 55432 for the local demo database.' }
$credentials = $database.UserInfo.Split(':', 2)
if ($credentials.Length -ne 2) { throw 'DEMO_DATABASE_URL requires database credentials.' }
$env:POSTGRES_USER = [Uri]::UnescapeDataString($credentials[0])
$env:POSTGRES_PASSWORD = [Uri]::UnescapeDataString($credentials[1])
$env:POSTGRES_DB = $database.AbsolutePath.TrimStart('/')
if (-not $env:POSTGRES_PASSWORD -or -not $env:POSTGRES_DB) {
    throw 'Database password and name are required.'
}

$running = docker ps --filter "name=$dbContainer" --format '{{.Names}}'
if (-not $running) {
    $exists = docker ps -a --filter "name=$dbContainer" --format '{{.Names}}'
    if ($exists) {
        docker start $dbContainer | Out-Null
    } else {
        docker run --name $dbContainer `
            -e POSTGRES_USER `
            -e POSTGRES_PASSWORD `
            -e POSTGRES_DB `
            -p 127.0.0.1:55432:5432 -d postgres:16 | Out-Null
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
