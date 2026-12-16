$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$dbContainer = 'workforce-demo-db'
$dbUser = 'workforce'
$dbName = 'workforce'
$dbPort = '55432'
$stateDir = Join-Path $env:TEMP 'workforce-demo'
$dbUrlFile = Join-Path $stateDir 'db-url.txt'

New-Item -ItemType Directory -Path $stateDir -Force | Out-Null

$dbUrl = $null
if (Test-Path $dbUrlFile) {
    $dbUrl = (Get-Content -Path $dbUrlFile -Raw).Trim()
}
if (-not $dbUrl) {
    $dbUrl = $env:DEMO_DATABASE_URL
}

$running = docker ps --filter "name=$dbContainer" --format '{{.Names}}'
if (-not $running) {
    $exists = docker ps -a --filter "name=$dbContainer" --format '{{.Names}}'
    if ($exists) {
        if (-not $dbUrl) {
            throw "Container $dbContainer already exists but its connection URL is unknown. Remove it with 'docker rm -f $dbContainer' and rerun this script."
        }
        docker start $dbContainer | Out-Null
    } else {
        $dbPassword = [guid]::NewGuid().ToString('N')
        docker run --name $dbContainer `
            -e POSTGRES_USER=$dbUser `
            -e POSTGRES_PASSWORD=$dbPassword `
            -e POSTGRES_DB=$dbName `
            -p ${dbPort}:5432 -d postgres:16 | Out-Null
        $dbUrl = 'postgresql' + '://' + $dbUser + ':' + $dbPassword + '@localhost:' + $dbPort + '/' + $dbName + '?schema=public'
        Set-Content -Path $dbUrlFile -Value $dbUrl
    }
    Start-Sleep -Seconds 4
}

if (-not $dbUrl) {
    throw 'Set DEMO_DATABASE_URL or remove the demo container so this script can recreate it.'
}

$logDir = Join-Path $env:TEMP 'workforce-demo'
New-Item -ItemType Directory -Path $logDir -Force | Out-Null

Push-Location $root
try {
    $env:DATABASE_URL = $dbUrl
    $env:DEMO_DATABASE_URL = $dbUrl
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
$env:DEMO_DATABASE_URL = $dbUrl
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
