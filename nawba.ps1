# Nawba en boîte : installe et fait tourner Nawba sur un seul ordinateur,
# pour un réseau local. Guide : docs/SELF_HOSTING.md
# Compatible avec Windows PowerShell 5.1. Mêmes commandes que nawba.sh.
$ErrorActionPreference = 'Stop'

$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$EnvFile = Join-Path $Root 'docker\.env.box'
$ComposeFile = Join-Path $Root 'compose.yaml'
$BackupDir = Join-Path $Root 'backups'
$Images = @('nawba-box/postgres:16.16', 'nawba-box/tools:local', 'nawba-box/api:local',
  'nawba-box/web:local', 'nawba-box/media:1.22.1', 'nawba-box/caddy:2.11.9')

$Usage = @'
Usage : .\nawba.ps1 <commande>

  start [options]     installe au premier lancement, puis démarre
    --demo            premier lancement avec des données de démonstration
    --org "Nom"       nom de l'entreprise (premier lancement)
    --email a@b.c     e-mail du premier administrateur (premier lancement)
    --host X          adresse IP ou nom à utiliser au lieu de la détection
    --port N          port HTTPS (8443 par défaut)
    --http-port N     port du certificat (8080 par défaut)
    --media-port N    port des images des caméras (8189 par défaut)
  stop                arrête sans rien effacer
  status              état, adresse, empreinte du certificat, registre
  backup              sauvegarde vérifiée dans backups\
  restore <fichier>   remplace les données par une sauvegarde 
    --yes             sans demander de confirmation
    --force           même si le registre de la sauvegarde est altéré
  logs [service]      derniers journaux (-f pour suivre)
  update [--no-pull]  sauvegarde, récupère le code, reconstruit, redémarre
  demo-jour           démonstration : ajoute les pointages fictifs d'aujourd'hui
  mfa-off <adresse>   retire la double vérification (téléphone et codes perdus)
  demo-fraude         démonstration : modifie un pointage en cachette dans la base
    --totale          recalcule aussi tout le registre : seuls les témoins le voient
    --restore         remet le pointage d'origine
'@

function Stop-Nawba([string]$Message) {
  [Console]::Error.WriteLine("Erreur : $Message")
  exit 1
}

# Windows PowerShell turns native error output into exceptions under "Stop".
function Invoke-Quiet([scriptblock]$Action) {
  $ErrorActionPreference = 'Continue'
  & $Action 2>$null
}

function Invoke-Compose {
  & docker compose --env-file $EnvFile -f $ComposeFile @args
}

function Invoke-Db {
  Invoke-Compose exec -T postgres nawba-db @args
}

function Get-EnvLines { [IO.File]::ReadAllLines($EnvFile) }

function Get-EnvValue([string]$Name) {
  $line = Get-EnvLines | Where-Object { $_.StartsWith("$Name=") } | Select-Object -Last 1
  if ($line) { $line.Substring($Name.Length + 1) } else { '' }
}

# UTF-8 without a byte order mark, and Unix line ends: Docker and nawba.sh read
# this file too.
function Write-EnvLines([string[]]$Lines) {
  $text = ($Lines -join "`n") + "`n"
  [IO.File]::WriteAllText($EnvFile, $text, (New-Object Text.UTF8Encoding $false))
}

function Set-EnvValue([string]$Name, [string]$Value) {
  $lines = @(Get-EnvLines | Where-Object { -not $_.StartsWith("$Name=") })
  Write-EnvLines ($lines + "$Name=$Value")
}

function New-RandomHex([int]$Length) {
  $bytes = New-Object byte[] $Length
  $generator = [Security.Cryptography.RandomNumberGenerator]::Create()
  try { $generator.GetBytes($bytes) } finally { $generator.Dispose() }
  -join ($bytes | ForEach-Object { $_.ToString('x2') })
}

# Only the current user, administrators and the system may read the file.
function Protect-Path([string]$Path, [string]$Rights) {
  $user = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
  $grants = @("*$user", '*S-1-5-32-544', '*S-1-5-18') | ForEach-Object { "$($_):$Rights" }
  & icacls $Path /inheritance:r /grant:r $grants | Out-Null
  if ($LASTEXITCODE -ne 0) { Stop-Nawba "impossible de protéger $Path." }
}

function Assert-Docker {
  if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    Stop-Nawba 'Docker est introuvable. Installez Docker Desktop, puis recommencez.'
  }
  Invoke-Quiet { docker info } | Out-Null
  if ($LASTEXITCODE -ne 0) { Stop-Nawba 'Docker ne répond pas. Ouvrez Docker Desktop et attendez qu''il soit prêt.' }
}

function Assert-Installed {
  if (-not (Test-Path $EnvFile)) {
    Stop-Nawba 'Nawba n''est pas encore installé. Lancez d''abord : .\nawba.ps1 start'
  }
}

function Assert-Database {
  Invoke-Quiet { Invoke-Db count } | Out-Null
  if ($LASTEXITCODE -ne 0) { Stop-Nawba 'La base ne tourne pas. Lancez d''abord : .\nawba.ps1 start' }
}

# Prefers the interface that holds the default route. A network without a
# router has none, so any private address of a physical card comes next.
function Get-LanAddress {
  $physical = @(Get-NetAdapter -Physical -ErrorAction SilentlyContinue |
      Where-Object { $_.Status -eq 'Up' } | ForEach-Object { $_.ifIndex })
  $routes = @(Get-NetRoute -DestinationPrefix '0.0.0.0/0' -ErrorAction SilentlyContinue |
      Where-Object { $physical -contains $_.ifIndex } | Sort-Object RouteMetric |
      ForEach-Object { $_.ifIndex })
  foreach ($index in ($routes + $physical)) {
    $address = Get-NetIPAddress -InterfaceIndex $index -AddressFamily IPv4 -ErrorAction SilentlyContinue |
      Where-Object { $_.IPAddress -notlike '169.254.*' } | Select-Object -First 1
    if ($address) { return $address.IPAddress }
  }
  'localhost'
}

function New-EnvFile {
  # Without its secrets an existing database cannot be opened again.
  Invoke-Quiet { docker volume inspect nawba-box_db-data } | Out-Null
  if ($LASTEXITCODE -eq 0) {
    Stop-Nawba 'une base Nawba existe déjà, mais docker\.env.box a disparu. Remettez votre copie de ce fichier. Rien n''a été modifié.'
  }
  New-Item -ItemType File -Path $EnvFile | Out-Null
  Protect-Path $EnvFile 'F'
  Write-EnvLines @(
    '# Secrets de cette installation. Ne partagez jamais ce fichier.'
    '# Gardez-en une copie en lieu sûr, séparée des sauvegardes.'
    "NAWBA_DB_PASSWORD=$(New-RandomHex 24)"
    "NAWBA_JWT_SECRET=$(New-RandomHex 32)"
    "NAWBA_QR_TOKEN_SECRET=$(New-RandomHex 32)"
    '# Changer cette clé rend invérifiables les reçus de pointage déjà signés.'
    "NAWBA_LEDGER_SIGNING_KEY=$(New-RandomHex 32)"
    '# Mot de passe initial : changez-le après la première connexion.'
    'NAWBA_ADMIN_EMAIL=admin@nawba.local'
    "NAWBA_ADMIN_PASSWORD=$(New-RandomHex 10)"
    "NAWBA_DEMO_PASSWORD=$(New-RandomHex 10)"
    'NAWBA_HTTPS_PORT=8443'
    'NAWBA_HTTP_PORT=8080'
    'NAWBA_HOST_MODE=auto'
  )
  Write-Host 'Secrets créés dans docker\.env.box (lisible par vous et les administrateurs).'
}

# Installations made before these features do not have the secrets yet.
function Add-NewSecrets {
  if (-not (Test-Path $BackupDir)) {
    New-Item -ItemType Directory -Path $BackupDir | Out-Null
    Protect-Path $BackupDir '(OI)(CI)F'
  }
  New-Item -ItemType Directory -Force -Path (Join-Path $BackupDir 'auto') | Out-Null
  foreach ($name in @('NAWBA_CAMERA_SECRET_KEY', 'NAWBA_MEDIA_SECRET', 'NAWBA_BACKUP_KEY', 'NAWBA_APP_DB_PASSWORD')) {
    if (-not (Get-EnvValue $name)) { Set-EnvValue $name (New-RandomHex 32) }
  }
  if (-not (Get-EnvValue 'NAWBA_MEDIA_PORT')) { Set-EnvValue 'NAWBA_MEDIA_PORT' '8189' }
}

# The address can change with the router, so it is checked at every start.
function Update-HostSettings($Options) {
  if ($Options.host) {
    Set-EnvValue 'NAWBA_HOST_MODE' 'fixed'
    Set-EnvValue 'NAWBA_HOST' $Options.host
  } elseif ((Get-EnvValue 'NAWBA_HOST_MODE') -ne 'fixed') {
    Set-EnvValue 'NAWBA_HOST' (Get-LanAddress)
  }
  if ($Options.port) { Set-EnvValue 'NAWBA_HTTPS_PORT' $Options.port }
  if ($Options.'http-port') { Set-EnvValue 'NAWBA_HTTP_PORT' $Options.'http-port' }
  if ($Options.'media-port') { Set-EnvValue 'NAWBA_MEDIA_PORT' $Options.'media-port' }
  $name = ($env:COMPUTERNAME.ToLowerInvariant() -replace '[^a-z0-9-]', '')
  $names = @((Get-EnvValue 'NAWBA_HOST'), 'localhost')
  if ($name) { $names += @($name, "$name.local") }
  $sites = $names | Select-Object -Unique | ForEach-Object { "https://$($_):8443" }
  Set-EnvValue 'NAWBA_SITES' ($sites -join ', ')
}

# One image at a time, to keep the load low on a small computer.
function Build-Images {
  foreach ($service in @('postgres', 'caddy', 'media', 'setup', 'api', 'web')) {
    Invoke-Compose build $service
    if ($LASTEXITCODE -ne 0) {
      Stop-Nawba 'la construction a échoué. La version installée, si elle existe, continue de tourner.'
    }
  }
}

function Build-IfNeeded {
  foreach ($image in $Images) {
    Invoke-Quiet { docker image inspect $image } | Out-Null
    if ($LASTEXITCODE -ne 0) {
      Write-Host 'Première construction des images (Internet nécessaire, 5 à 20 minutes)...'
      Build-Images
      return
    }
  }
}

function Start-Services {
  Invoke-Compose up -d --no-build --wait --wait-timeout 300 postgres api web media backup caddy
  if ($LASTEXITCODE -ne 0) {
    Stop-Nawba 'le démarrage a échoué. Regardez : .\nawba.ps1 logs (un port déjà pris se change avec --port, --http-port ou --media-port).'
  }
}

# Hands values over through the environment, never on a command line.
function Invoke-Setup([string]$Task, [hashtable]$Values) {
  $flags = @()
  foreach ($name in $Values.Keys) {
    [Environment]::SetEnvironmentVariable($name, $Values[$name], 'Process')
    $flags += @('-e', $name)
  }
  try {
    Invoke-Compose run --rm --no-deps -T @flags setup $Task
    if ($LASTEXITCODE -ne 0) { Stop-Nawba 'la création des premières données a échoué.' }
  } finally {
    foreach ($name in $Values.Keys) { [Environment]::SetEnvironmentVariable($name, $null, 'Process') }
  }
}

# Can run again: it adds what is missing and never changes a recorded punch.
function Add-DemoData {
  Invoke-Setup 'demo' @{
    SEED_ADMIN_EMAIL = (Get-EnvValue 'NAWBA_ADMIN_EMAIL')
    SEED_ADMIN_PASSWORD = (Get-EnvValue 'NAWBA_ADMIN_PASSWORD')
    SEED_EMPLOYEE_PASSWORD = (Get-EnvValue 'NAWBA_DEMO_PASSWORD')
  }
}

function New-FirstData($Options) {
  $count = Invoke-Db count
  if ($LASTEXITCODE -ne 0) { Stop-Nawba 'la base ne répond pas.' }
  if ("$count".Trim() -ne '0') {
    if ($Options.demo) { Write-Host 'La base contient déjà des données : --demo est ignoré.' }
    return
  }
  if ($Options.email) { Set-EnvValue 'NAWBA_ADMIN_EMAIL' $Options.email }
  $email = Get-EnvValue 'NAWBA_ADMIN_EMAIL'
  $secret = Get-EnvValue 'NAWBA_ADMIN_PASSWORD'
  if ($Options.demo) {
    Add-DemoData
    Set-EnvValue 'NAWBA_DEMO' '1'
    return
  }
  $organization = $Options.org
  if (-not $organization -and -not [Console]::IsInputRedirected) {
    $organization = Read-Host 'Nom de l''entreprise [Mon entreprise]'
  }
  if (-not $organization) { $organization = 'Mon entreprise' }
  Invoke-Setup 'bootstrap' @{
    BOOTSTRAP_CONFIRM = 'YES'; BOOTSTRAP_ORGANIZATION_NAME = $organization
    BOOTSTRAP_BRANCH_NAME = 'Siège'; BOOTSTRAP_ADMIN_FULL_NAME = 'Administrateur'
    BOOTSTRAP_ADMIN_EMAIL = $email; BOOTSTRAP_ADMIN_PASSWORD = $secret
  }
}

function Write-Address {
  $name = Get-EnvValue 'NAWBA_HOST'
  $fingerprint = Invoke-Quiet { Invoke-Compose exec -T caddy ca-fingerprint }
  if (-not $fingerprint) { $fingerprint = 'indisponible' }
  Write-Host ''
  Write-Host "  Nawba        https://$($name):$(Get-EnvValue 'NAWBA_HTTPS_PORT')"
  Write-Host "  Certificat   http://$($name):$(Get-EnvValue 'NAWBA_HTTP_PORT')/certificat"
  Write-Host "  Empreinte    $fingerprint"
}

function Read-StartOptions([string[]]$Arguments) {
  $options = @{ demo = $false; org = ''; email = ''; host = ''; port = ''; 'http-port' = ''; 'media-port' = '' }
  for ($i = 0; $i -lt $Arguments.Count; $i++) {
    $name = $Arguments[$i].TrimStart('-').ToLowerInvariant()
    if (-not $options.ContainsKey($name)) { Stop-Nawba "option inconnue : $($Arguments[$i])" }
    if ($name -eq 'demo') { $options.demo = $true; continue }
    $i++
    if ($i -ge $Arguments.Count) { Stop-Nawba "--$name attend une valeur." }
    $options[$name] = $Arguments[$i]
  }
  if ($options.host -notmatch '^[A-Za-z0-9.-]*$') { Stop-Nawba 'adresse invalide.' }
  if ($options.email -and $options.email -notmatch '^[A-Za-z0-9._+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$') {
    Stop-Nawba 'e-mail invalide.'
  }
  if ("$($options.port)$($options.'http-port')$($options.'media-port')" -notmatch '^[0-9]*$') { Stop-Nawba 'port invalide.' }
  $options
}

function Start-Nawba([string[]]$Arguments) {
  $options = Read-StartOptions $Arguments
  if (-not (Test-Path $EnvFile)) { New-EnvFile }
  Add-NewSecrets
  Update-HostSettings $options
  Build-IfNeeded
  Start-Services
  New-FirstData $options
  Write-Address
  Write-Host "  Connexion    $(Get-EnvValue 'NAWBA_ADMIN_EMAIL')"
  Write-Host '  Mot de passe initial : ligne NAWBA_ADMIN_PASSWORD de docker\.env.box'
  Write-Host ''
}

function Show-Status {
  Invoke-Compose ps
  Write-Address
  $ledger = Invoke-Quiet { Invoke-Db verify }
  if ($LASTEXITCODE -ne 0) { $ledger = "ANOMALIE $ledger" }
  Write-Host "  Registre     $ledger"
}

function Backup-Nawba([string]$Prefix) {
  Assert-Database
  if (-not (Test-Path $BackupDir)) {
    New-Item -ItemType Directory -Path $BackupDir | Out-Null
    Protect-Path $BackupDir '(OI)(CI)F'
  }
  $name = "$Prefix-$(Get-Date -Format 'yyyyMMdd-HHmmss').dump"
  $target = Join-Path $BackupDir $name
  $expected = "$(Invoke-Db backup)".Trim()
  if ($LASTEXITCODE -ne 0) { Stop-Nawba 'la sauvegarde a échoué.' }
  # "docker cp" copies the bytes; a PowerShell 5.1 redirection would alter them.
  Invoke-Quiet { Invoke-Compose cp postgres:/tmp/nawba-backup.dump $target } | Out-Null
  if ($LASTEXITCODE -ne 0) { Stop-Nawba 'la copie de la sauvegarde a échoué.' }
  Invoke-Db clean
  $actual = (Get-FileHash -Algorithm SHA256 -LiteralPath $target).Hash
  if ($actual -ne $expected) { Stop-Nawba "la copie est différente de l'original : $target" }
  Write-Host "Sauvegarde vérifiée : backups\$name"
  Write-Host 'Copiez-la sur un autre support, ainsi que docker\.env.box (séparément).'
}

function Send-Backup([string]$File) {
  Invoke-Db clean
  # The name tells the container to require a valid seal.
  $copy = '/tmp/nawba-restore.dump'
  if ($File -like '*.enc') { $copy = "$copy.enc" }
  Invoke-Quiet { Invoke-Compose cp $File "postgres:$copy" } | Out-Null
  if ($LASTEXITCODE -ne 0) { Stop-Nawba 'copie impossible.' }
  Invoke-Compose exec -T -u root postgres chown postgres $copy
}

function Confirm-Restore {
  Write-Host 'Toutes les données actuelles seront remplacées par celles de la sauvegarde.'
  if ((Read-Host 'Tapez RESTAURER pour continuer') -cne 'RESTAURER') {
    Invoke-Db clean
    Stop-Nawba 'restauration annulée, rien ne change.'
  }
}

function Restore-Nawba([string[]]$Arguments) {
  $file = $Arguments | Where-Object { $_ -notlike '--*' } | Select-Object -First 1
  if (-not $file) { Stop-Nawba 'indiquez le fichier : .\nawba.ps1 restore backups\nawba-....dump' }
  if (-not (Test-Path -LiteralPath $file)) { Stop-Nawba "fichier introuvable : $file" }
  $file = (Resolve-Path -LiteralPath $file).ProviderPath
  Assert-Database
  Send-Backup $file
  Invoke-Db check
  if ($LASTEXITCODE -ne 0) { Stop-Nawba 'ce fichier n''est pas une sauvegarde Nawba lisible.' }
  if ($Arguments -notcontains '--yes') { Confirm-Restore }
  Write-Host 'D''abord, une sauvegarde de sécurité des données actuelles.'
  Backup-Nawba 'avant-restauration'
  Send-Backup $file
  Invoke-Compose stop web api
  if ($Arguments -contains '--force') { Invoke-Db restore force } else { Invoke-Db restore }
  $restored = $LASTEXITCODE -eq 0
  Start-Services
  if (-not $restored) { Stop-Nawba 'la sauvegarde n''a pas été restaurée. Les données d''avant sont intactes.' }
  Write-Host 'Restauration terminée. La base remplacée reste disponible sous le nom nawba_previous.'
}

function Update-Nawba([string[]]$Arguments) {
  Backup-Nawba 'avant-mise-a-jour'
  if ($Arguments -notcontains '--no-pull' -and (Test-Path (Join-Path $Root '.git'))) {
    & git -C $Root pull --ff-only
    if ($LASTEXITCODE -ne 0) { Stop-Nawba 'le code ne peut pas être mis à jour simplement. Rien ne change.' }
  }
  Add-NewSecrets
  Build-Images
  Start-Services
  Write-Host 'Nawba est à jour.'
}

# Classroom demonstration. Refused twice over on a real company: by the mark
# left at the first start, and by the content of the database.
function Assert-Demo {
  Assert-Database
  $isDemo = (Get-EnvValue 'NAWBA_DEMO') -eq '1'
  if ($isDemo) {
    Invoke-Db is-demo
    $isDemo = $LASTEXITCODE -eq 0
  }
  if (-not $isDemo) { Stop-Nawba 'refusé : cette installation n''a pas été créée avec « start --demo ».' }
}

function Invoke-DemoFraud([string[]]$Arguments) {
  Assert-Demo
  $options = @('--employee', 'SM-007')
  if ($Arguments.Count -gt 0) {
    switch ($Arguments[0]) {
      '--restore' { $options = @('--restore') }
      '--totale' { $options = @('--rewrite') + $options }
      default { Stop-Nawba "option inconnue : $($Arguments[0])" }
    }
  }
  Invoke-Compose run --rm --no-deps -T setup demo-tamper @options
  if ($LASTEXITCODE -ne 0) { Stop-Nawba 'la démonstration a échoué.' }
  if ($options[0] -ne '--restore') {
    if ($options[0] -eq '--rewrite') {
      Write-Host 'Tout le registre a été recalculé : il paraît intact. Ouvrez Nawba sur un téléphone déjà témoin.'
      Write-Host 'Pour annuler : .\nawba.ps1 demo-fraude --restore'
      return
    }
    Write-Host 'Un pointage a été modifié dans la base. Voyez la page « Preuves de pointage », ou : .\nawba.ps1 status'
    Write-Host 'Pour annuler : .\nawba.ps1 demo-fraude --restore'
  }
}

$Command = if ($args.Count -gt 0) { "$($args[0])" } else { 'help' }
$Rest = @($args | Select-Object -Skip 1 | ForEach-Object { "$_" })

if (@('help', '-h', '--help') -contains $Command) { Write-Host $Usage; exit 0 }
if (@('start', 'stop', 'status', 'backup', 'restore', 'logs', 'update', 'demo-jour', 'demo-fraude', 'mfa-off') -notcontains $Command) {
  Write-Host $Usage
  exit 2
}
Assert-Docker
if ($Command -ne 'start') { Assert-Installed }

switch ($Command) {
  'start' { Start-Nawba $Rest }
  'stop' {
    Invoke-Compose stop
    if ($LASTEXITCODE -ne 0) { Stop-Nawba 'l''arrêt a échoué.' }
    Write-Host 'Nawba est arrêté. Les données sont conservées.'
  }
  'status' { Show-Status }
  'backup' { Backup-Nawba 'nawba' }
  'restore' { Restore-Nawba $Rest }
  'logs' { Invoke-Compose logs --tail 200 @Rest }
  'update' { Update-Nawba $Rest }
  'mfa-off' {
    if (-not $Rest) { Stop-Nawba 'indiquez l''adresse e-mail : .\nawba.ps1 mfa-off nom@exemple.dz' }
    Invoke-Db mfa-off $Rest[0]
    if ($LASTEXITCODE -ne 0) { Stop-Nawba 'rien n''a changé.' }
    Write-Host "Double vérification retirée pour $($Rest[0])."
  }
  'demo-jour' {
    Assert-Demo
    Add-DemoData
  }
  'demo-fraude' { Invoke-DemoFraud $Rest }
}
