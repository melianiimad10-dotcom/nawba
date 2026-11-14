$ErrorActionPreference = 'Stop'

# Local smoke-test server. Uses DATABASE_URL and seed credentials from .env.
$env:PORT = '3101'

node apps/api/dist/main.js
