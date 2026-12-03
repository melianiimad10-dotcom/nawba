$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

Write-Host '[1/5] Stopping the demo stack...'
if (Test-Path (Join-Path $PSScriptRoot 'stop-demo.ps1')) {
    & (Join-Path $PSScriptRoot 'stop-demo.ps1')
}

# Ensure nothing still holds Prisma's engine DLL or the demo ports.
foreach ($port in 3001, 3002) {
    Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue |
        ForEach-Object {
            Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue
        }
}
Start-Sleep -Seconds 2

Write-Host '[2/5] Regenerating the Prisma client...'
npx prisma generate
if ($LASTEXITCODE -ne 0) { throw 'prisma generate failed.' }

Write-Host '[3/5] Compiling the API...'
npx tsc -p apps/api/tsconfig.build.json
if ($LASTEXITCODE -ne 0) { throw 'API compile failed.' }

Write-Host '[4/5] Starting the demo database, migrations, seed, API, and web app...'
& (Join-Path $PSScriptRoot 'start-demo.ps1')

Write-Host ''
Write-Host '[5/5] Ready.'
Write-Host 'Open:          http://localhost:3002'
Write-Host 'API health:    http://localhost:3001/api/health'
Write-Host 'Employee login: employee.demo@example.test (password from DEMO_EMPLOYEE_PASSWORD)'
Write-Host 'Admin login:    SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD from .env'
