#!/bin/sh
# Nawba en boite : installe et fait tourner Nawba sur un seul ordinateur,
# pour un reseau local. Guide : docs/SELF_HOSTING.md
set -eu

ROOT=$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd)
ENV_FILE="$ROOT/docker/.env.box"
BACKUP_DIR="$ROOT/backups"
IMAGES='nawba-box/postgres:16.16 nawba-box/tools:local nawba-box/api:local nawba-box/web:local nawba-box/media:1.22.1 nawba-box/caddy:2.11.9'

usage() {
  cat <<'EOF'
Usage : ./nawba.sh <commande>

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
  backup              sauvegarde vérifiée dans backups/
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
EOF
}

say() { printf '%s\n' "$*"; }
die() { printf 'Erreur : %s\n' "$*" >&2; exit 1; }

compose() {
  docker compose --env-file "$ENV_FILE" -f "$ROOT/compose.yaml" "$@"
}

# Standard input stays free for the questions asked by this script.
db() { compose exec -T postgres nawba-db "$@" </dev/null; }

upload_backup() {
  db clean
  # The name tells the container to require a valid seal.
  case "$1" in *.enc) copy=/tmp/nawba-restore.dump.enc ;; *) copy=/tmp/nawba-restore.dump ;; esac
  compose cp "$1" "postgres:$copy" >/dev/null 2>&1 || die 'copie impossible.'
  compose exec -T -u root postgres chown postgres "$copy" </dev/null
}

# One image at a time, to keep the load low on a small computer.
build_images() {
  for service in postgres caddy media setup api web; do
    compose build "$service" || die 'la construction a échoué. La version installée, si elle existe, continue de tourner.'
  done
}

# Reads one value of the env file without executing it. A Windows editor may
# have added carriage returns.
get_env() { sed -n "s/^$1=//p" "$ENV_FILE" | tail -n 1 | tr -d '\r'; }

set_env() {
  temporary="$ENV_FILE.tmp"
  (umask 077 && grep -v "^$1=" "$ENV_FILE" >"$temporary"; printf '%s=%s\n' "$1" "$2" >>"$temporary")
  mv "$temporary" "$ENV_FILE"
}

random_hex() { od -An -v -tx1 -N "$1" /dev/urandom | tr -d ' \n'; }

require_docker() {
  command -v docker >/dev/null 2>&1 || die 'Docker est introuvable. Installez Docker, puis recommencez.'
  docker info >/dev/null 2>&1 || die "Docker ne répond pas. Démarrez-le, ou vérifiez vos droits (groupe docker)."
  docker compose version >/dev/null 2>&1 || die 'Le module « docker compose » est absent.'
}

require_installed() {
  [ -f "$ENV_FILE" ] || die "Nawba n'est pas encore installé. Lancez d'abord : ./nawba.sh start"
}

require_database() {
  db count >/dev/null 2>&1 || die "La base ne tourne pas. Lancez d'abord : ./nawba.sh start"
}

detect_host() {
  address=''
  if command -v ip >/dev/null 2>&1; then
    # No packet is sent: the kernel only tells which address it would use.
    address=$(ip -4 route get 192.0.2.1 2>/dev/null | sed -n 's/.* src \([0-9.]*\).*/\1/p' | head -n 1)
    [ -n "$address" ] || address=$(ip -4 -o addr show scope global 2>/dev/null |
      grep -Ev ' (docker|br-|veth|virbr)' | sed -n 's/.* inet \([0-9.]*\).*/\1/p' | head -n 1)
  fi
  if [ -z "$address" ] && command -v ipconfig >/dev/null 2>&1; then
    address=$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || true)
  fi
  say "${address:-localhost}"
}

create_env_file() {
  # Without its secrets an existing database cannot be opened again.
  if docker volume inspect nawba-box_db-data >/dev/null 2>&1; then
    die "une base Nawba existe déjà, mais docker/.env.box a disparu. Remettez votre copie de ce fichier. Rien n'a été modifié."
  fi
  (
    umask 077
    cat >"$ENV_FILE" <<EOF
# Secrets de cette installation. Ne partagez jamais ce fichier.
# Gardez-en une copie en lieu sûr, séparée des sauvegardes.
NAWBA_DB_PASSWORD=$(random_hex 24)
NAWBA_JWT_SECRET=$(random_hex 32)
NAWBA_QR_TOKEN_SECRET=$(random_hex 32)
# Changer cette clé rend invérifiables les reçus de pointage déjà signés.
NAWBA_LEDGER_SIGNING_KEY=$(random_hex 32)
# Mot de passe initial : changez-le après la première connexion.
NAWBA_ADMIN_EMAIL=admin@nawba.local
NAWBA_ADMIN_PASSWORD=$(random_hex 10)
NAWBA_DEMO_PASSWORD=$(random_hex 10)
NAWBA_HTTPS_PORT=${port:-8443}
NAWBA_HTTP_PORT=${http_port:-8080}
NAWBA_HOST_MODE=auto
EOF
  )
  say 'Secrets créés dans docker/.env.box (lisible par vous seul).'
}

# Installations made before these features do not have the secrets yet.
add_new_secrets() {
  (umask 077 && mkdir -p "$BACKUP_DIR/auto")
  for name in NAWBA_CAMERA_SECRET_KEY NAWBA_MEDIA_SECRET NAWBA_BACKUP_KEY NAWBA_APP_DB_PASSWORD; do
    [ -n "$(get_env "$name")" ] || set_env "$name" "$(random_hex 32)"
  done
  [ -n "$(get_env NAWBA_MEDIA_PORT)" ] || set_env NAWBA_MEDIA_PORT 8189
}

# The address can change with the router, so it is checked at every start.
refresh_host() {
  if [ -n "$host" ]; then
    set_env NAWBA_HOST_MODE fixed
    set_env NAWBA_HOST "$host"
  elif [ "$(get_env NAWBA_HOST_MODE)" != fixed ]; then
    set_env NAWBA_HOST "$(detect_host)"
  fi
  [ -z "$port" ] || set_env NAWBA_HTTPS_PORT "$port"
  [ -z "$http_port" ] || set_env NAWBA_HTTP_PORT "$http_port"
  [ -z "$media_port" ] || set_env NAWBA_MEDIA_PORT "$media_port"
  current=$(get_env NAWBA_HOST)
  https=$(get_env NAWBA_HTTPS_PORT)
  sites="https://$current:8443"
  [ "$current" = localhost ] || sites="$sites, https://localhost:8443"
  name=$(hostname 2>/dev/null | cut -d. -f1 | tr 'A-Z' 'a-z' | tr -cd 'a-z0-9-')
  for extra in "$name" "$name.local"; do
    case "$extra" in ''|.local|localhost|"$current") ;; *) sites="$sites, https://$extra:8443" ;; esac
  done
  set_env NAWBA_SITES "$sites"
}

build_if_needed() {
  for image in $IMAGES; do
    if ! docker image inspect "$image" >/dev/null 2>&1; then
      say 'Première construction des images (Internet nécessaire, 5 à 20 minutes)...'
      build_images
      return
    fi
  done
}

# Can run again: it adds what is missing and never changes a recorded punch.
add_demo_data() {
  SEED_ADMIN_EMAIL=$(get_env NAWBA_ADMIN_EMAIL) SEED_ADMIN_PASSWORD=$(get_env NAWBA_ADMIN_PASSWORD) \
    SEED_EMPLOYEE_PASSWORD=$(get_env NAWBA_DEMO_PASSWORD) \
    compose run --rm --no-deps -T -e SEED_ADMIN_EMAIL -e SEED_ADMIN_PASSWORD \
    -e SEED_EMPLOYEE_PASSWORD setup demo </dev/null
}

create_first_data() {
  [ "$(db count)" = 0 ] || {
    [ "$demo" = 0 ] || say 'La base contient déjà des données : --demo est ignoré.'
    return 0
  }
  [ -z "$email" ] || set_env NAWBA_ADMIN_EMAIL "$email"
  admin=$(get_env NAWBA_ADMIN_EMAIL)
  if [ "$demo" = 1 ]; then
    add_demo_data
    set_env NAWBA_DEMO 1
    return
  fi
  if [ -z "$org" ] && [ -t 0 ]; then
    printf "Nom de l'entreprise [Mon entreprise] : "
    read -r org
  fi
  BOOTSTRAP_CONFIRM=YES BOOTSTRAP_ORGANIZATION_NAME=${org:-Mon entreprise} \
    BOOTSTRAP_BRANCH_NAME='Siège' BOOTSTRAP_ADMIN_FULL_NAME='Administrateur' \
    BOOTSTRAP_ADMIN_EMAIL=$admin BOOTSTRAP_ADMIN_PASSWORD=$(get_env NAWBA_ADMIN_PASSWORD) \
    compose run --rm --no-deps -T -e BOOTSTRAP_CONFIRM -e BOOTSTRAP_ORGANIZATION_NAME \
    -e BOOTSTRAP_BRANCH_NAME -e BOOTSTRAP_ADMIN_FULL_NAME -e BOOTSTRAP_ADMIN_EMAIL \
    -e BOOTSTRAP_ADMIN_PASSWORD setup bootstrap
}

print_address() {
  current=$(get_env NAWBA_HOST)
  say ''
  say "  Nawba        https://$current:$(get_env NAWBA_HTTPS_PORT)"
  say "  Certificat   http://$current:$(get_env NAWBA_HTTP_PORT)/certificat"
  say "  Empreinte    $(compose exec -T caddy ca-fingerprint 2>/dev/null </dev/null || say 'indisponible')"
}

start_services() {
  compose up -d --no-build --wait --wait-timeout 300 postgres api web media backup caddy ||
    die 'le démarrage a échoué. Regardez : ./nawba.sh logs (un port déjà pris se change avec --port, --http-port ou --media-port).'
}

cmd_start() {
  demo=0 org='' email='' host='' port='' http_port='' media_port=''
  while [ $# -gt 0 ]; do
    case "$1" in
      --demo) demo=1; shift; continue ;;
      --org|--email|--host|--port|--http-port|--media-port) [ $# -ge 2 ] || die "$1 attend une valeur." ;;
      *) die "option inconnue : $1" ;;
    esac
    case "$1" in
      --org) org=$2 ;;
      --email) email=$2 ;;
      --host) host=$2 ;;
      --port) port=$2 ;;
      --http-port) http_port=$2 ;;
      --media-port) media_port=$2 ;;
    esac
    shift 2
  done
  case "$host$email" in *[!A-Za-z0-9.@_+-]*) die 'adresse ou e-mail invalide.' ;; esac
  case "$email" in ''|?*@?*.?*) ;; *) die 'e-mail invalide.' ;; esac
  case "$port$http_port$media_port" in *[!0-9]*) die 'port invalide.' ;; esac
  [ -f "$ENV_FILE" ] || create_env_file
  add_new_secrets
  refresh_host
  build_if_needed
  start_services
  create_first_data
  print_address
  say "  Connexion    $(get_env NAWBA_ADMIN_EMAIL)"
  say '  Mot de passe initial : ligne NAWBA_ADMIN_PASSWORD de docker/.env.box'
  say ''
}

cmd_status() {
  compose ps
  print_address
  say "  Registre     $(db verify || say 'ANOMALIE')"
}

cmd_backup() {
  require_database
  (umask 077 && mkdir -p "$BACKUP_DIR")
  target="$BACKUP_DIR/${1:-nawba}-$(date +%Y%m%d-%H%M%S).dump"
  expected=$(db backup)
  (umask 077 && compose cp postgres:/tmp/nawba-backup.dump "$target" >/dev/null 2>&1) ||
    die 'la copie de la sauvegarde a échoué.'
  chmod 600 "$target"
  db clean
  actual=$( (sha256sum "$target" 2>/dev/null || shasum -a 256 "$target") | cut -d' ' -f1)
  [ "$expected" = "$actual" ] || die "la copie est différente de l'original : $target"
  say "Sauvegarde vérifiée : backups/$(basename "$target")"
  say 'Copiez-la sur un autre support, ainsi que docker/.env.box (séparément).'
}

cmd_restore() {
  file='' yes=0 force=''
  for argument in "$@"; do
    case "$argument" in --yes) yes=1 ;; --force) force=force ;; *) file=$argument ;; esac
  done
  [ -n "$file" ] || die 'indiquez le fichier : ./nawba.sh restore backups/nawba-....dump'
  [ -f "$file" ] || die "fichier introuvable : $file"
  require_database
  upload_backup "$file"
  db check || die "ce fichier n'est pas une sauvegarde Nawba lisible."
  if [ "$yes" = 0 ]; then
    say 'Toutes les données actuelles seront remplacées par celles de la sauvegarde.'
    printf 'Tapez RESTAURER pour continuer : '
    read -r answer || answer=''
    [ "$answer" = RESTAURER ] || { db clean; die 'restauration annulée, rien ne change.'; }
  fi
  say "D'abord, une sauvegarde de sécurité des données actuelles."
  cmd_backup avant-restauration
  upload_backup "$file"
  compose stop web api
  if db restore $force; then restored=1; else restored=0; fi
  start_services
  [ "$restored" = 1 ] || die "la sauvegarde n'a pas été restaurée. Les données d'avant sont intactes."
  say 'Restauration terminée. La base remplacée reste disponible sous le nom nawba_previous.'
}

cmd_update() {
  cmd_backup avant-mise-a-jour
  if [ "${1:-}" != --no-pull ] && [ -d "$ROOT/.git" ]; then
    git -C "$ROOT" pull --ff-only || die 'le code ne peut pas être mis à jour simplement. Rien ne change.'
  fi
  add_new_secrets
  build_images
  start_services
  say 'Nawba est à jour.'
}

# Classroom demonstration. Refused twice over on a real company: by the mark
# left at the first start, and by the content of the database.
require_demo() {
  require_database
  [ "$(get_env NAWBA_DEMO)" = 1 ] && db is-demo ||
    die "refusé : cette installation n'a pas été créée avec « start --demo »."
}

cmd_demo_jour() {
  require_demo
  add_demo_data
}

cmd_demo_fraude() {
  require_demo
  case "${1:-}" in
    '')
      compose run --rm --no-deps -T setup demo-tamper --employee SM-007 </dev/null
      say 'Un pointage a été modifié dans la base. Voyez la page « Preuves de pointage », ou : ./nawba.sh status'
      say 'Pour annuler : ./nawba.sh demo-fraude --restore'
      ;;
    --totale)
      compose run --rm --no-deps -T setup demo-tamper --rewrite --employee SM-007 </dev/null
      say 'Tout le registre a été recalculé : il paraît intact. Ouvrez Nawba sur un téléphone déjà témoin.'
      say 'Pour annuler : ./nawba.sh demo-fraude --restore'
      ;;
    --restore) compose run --rm --no-deps -T setup demo-tamper --restore </dev/null ;;
    *) die "option inconnue : $1" ;;
  esac
}

command=${1:-help}
[ $# -eq 0 ] || shift
case "$command" in
  help|-h|--help) usage; exit 0 ;;
  start|stop|status|backup|restore|logs|update|demo-jour|demo-fraude|mfa-off) require_docker ;;
  *) usage >&2; exit 2 ;;
esac
[ "$command" = start ] || require_installed
case "$command" in
  stop) compose stop; say 'Nawba est arrêté. Les données sont conservées.' ;;
  logs) compose logs --tail 200 "$@" ;;
  backup) cmd_backup ;;
  mfa-off)
    [ -n "${1:-}" ] || die 'indiquez l’adresse e-mail : ./nawba.sh mfa-off nom@exemple.dz'
    db mfa-off "$1" || die 'rien n’a changé.'
    say "Double vérification retirée pour $1."
    ;;
  demo-jour) cmd_demo_jour ;;
  demo-fraude) cmd_demo_fraude "$@" ;;
  *) "cmd_$command" "$@" ;;
esac
