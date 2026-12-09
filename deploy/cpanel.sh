#!/usr/bin/env bash
# howmuchwaterdidaiused: install or update on cPanel hosting with CloudLinux (Node.js Selector).
# No root needed. Uses uapi (database) and cloudlinux-selector (Node.js app), both run as your user.
#
#   git clone -b deploy https://github.com/276okapi/howmuchwaterdidaiused.git ~/howmuchwaterdidaiused
#   cd ~/howmuchwaterdidaiused
#   bash deploy/cpanel.sh --domain howmuchwaterdidaiused.example.com
#
# Keep the clone OUTSIDE the domain's public folder (e.g. ~/howmuchwaterdidaiused, not ~/example.com/...):
# the app links to the domain through the Node.js app settings, and web/.env must not be downloadable.
#
# Update: git pull, then the same command again (the domain is remembered in web/.env).
# Options: --domain D, --node 22, --db-prefix hmw (database and user name: <cpanel user>_hmw)
set -euo pipefail

SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"     # repository root (this file is in deploy/)
WEB="$SRC/web"
DOMAIN=""; NODE_MAJOR=22; DB_SUFFIX=hmw
while [ $# -gt 0 ]; do
  case "$1" in
    --domain) DOMAIN="${2:-}"; shift 2 ;;
    --node) NODE_MAJOR="${2:-}"; shift 2 ;;
    --db-prefix) DB_SUFFIX="${2:-}"; shift 2 ;;
    -h|--help) sed -n '2,15p' "$0"; exit 0 ;;
    *) echo "Nieznana opcja: $1 (pomoc: --help)"; exit 1 ;;
  esac
done

c_ok=$'\e[32m'; c_warn=$'\e[33m'; c_err=$'\e[31m'; c_b=$'\e[1m'; c_0=$'\e[0m'
step() { echo; echo "${c_b}==> $*${c_0}"; }
ok()   { echo "${c_ok}OK${c_0} $*"; }
warn() { echo "${c_warn}Uwaga:${c_0} $*"; }
die()  { echo "${c_err}Błąd:${c_0} $*" >&2; exit 1; }

[ -f "$WEB/package.json" ] || die "uruchom z klonu repozytorium: bash deploy/cpanel.sh (brak web/package.json)"
command -v uapi >/dev/null || die "brak polecenia uapi: to nie wygląda na hosting z cPanelem"
command -v cloudlinux-selector >/dev/null || die "brak cloudlinux-selector: hosting nie ma Node.js Selector (CloudLinux)"
case "$SRC" in "$HOME"/*) ;; *) die "klon musi być w katalogu domowym ($HOME)" ;; esac

CP_USER=$(whoami)
APP_ROOT="${WEB#"$HOME"/}"               # relative to home, as cloudlinux-selector wants it
ENV_FILE="$WEB/.env"
UPDATE=0; [ -f "$ENV_FILE" ] && UPDATE=1

# the clone must not sit in a public folder of a domain
for d in "$HOME"/public_html "$HOME"/*.*; do
  [ -d "$d" ] || continue
  case "$SRC/" in "$d"/*) die "klon leży w katalogu publicznym ($d). Przenieś go np. do ~/howmuchwaterdidaiused" ;; esac
done

if [ -z "$DOMAIN" ] && [ $UPDATE -eq 1 ]; then
  DOMAIN=$(grep -E '^BETTER_AUTH_URL=' "$ENV_FILE" | cut -d= -f2- | sed -E 's#^https?://##; s#/.*##')
fi
if [ -z "$DOMAIN" ]; then
  [ -t 0 ] || die "podaj domenę: bash deploy/cpanel.sh --domain twoja.domena.pl"
  read -r -p "Domena strony (np. howmuchwaterdidaiused.sikorajakub.pl): " DOMAIN
fi
DOMAIN="${DOMAIN#http://}"; DOMAIN="${DOMAIN#https://}"; DOMAIN="${DOMAIN%%/*}"
[ -n "$DOMAIN" ] || die "nie podano domeny"
URL="https://$DOMAIN"

uapi_ok() { grep -q '"status":1' ; }

# ---------------------------------------------------------------------------------------------
step "Baza danych"
if [ $UPDATE -eq 1 ]; then
  ok "zostaje baza z web/.env"
else
  DB="${CP_USER}_${DB_SUFFIX}"
  DB_PASS="$(openssl rand -hex 16)Aa9"   # letters and digits only: safe in the URL in .env
  out=$(uapi --output=json Mysql create_database name="$DB" 2>&1 || true)
  if echo "$out" | uapi_ok; then ok "utworzona baza $DB"
  elif echo "$out" | grep -qiE 'exist|istnieje'; then ok "baza $DB już istnieje"
  else die "nie udało się utworzyć bazy $DB: $(echo "$out" | grep -o '"errors":[^]]*]' | head -c 300)"; fi

  out=$(uapi --output=json Mysql create_user name="$DB" password="$DB_PASS" 2>&1 || true)
  if echo "$out" | uapi_ok; then ok "utworzony użytkownik $DB"
  elif echo "$out" | grep -qiE 'exist|istnieje'; then
    out=$(uapi --output=json Mysql set_password user="$DB" password="$DB_PASS" 2>&1 || true)
    echo "$out" | uapi_ok || die "użytkownik $DB istnieje, a nie udało się ustawić hasła: $(echo "$out" | head -c 300)"
    ok "użytkownik $DB już istniał, ustawione nowe hasło"
  else die "nie udało się utworzyć użytkownika $DB: $(echo "$out" | grep -o '"errors":[^]]*]' | head -c 300)"; fi

  out=$(uapi --output=json Mysql set_privileges_on_database user="$DB" database="$DB" privileges=ALL%20PRIVILEGES 2>&1 || true)
  echo "$out" | uapi_ok || die "nie udało się nadać uprawnień: $(echo "$out" | head -c 300)"
  # utf8mb4 everywhere, so the foreign keys between Better Auth and app tables line up
  mariadb -u"$DB" -p"$DB_PASS" -h localhost "$DB" \
    -e "ALTER DATABASE \`$DB\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci" 2>/dev/null \
    || warn "nie udało się ustawić utf8mb4 dla bazy (zwykle i tak jest domyślne)"
  DB_URL="mysql://$DB:$DB_PASS@localhost:3306/$DB"
  ok "uprawnienia nadane"
fi

# ---------------------------------------------------------------------------------------------
step "Konfiguracja (web/.env)"
set_env() { if grep -qE "^$1=" "$ENV_FILE"; then sed -i "s|^$1=.*|$1=$2|" "$ENV_FILE"; else echo "$1=$2" >> "$ENV_FILE"; fi; }
if [ $UPDATE -eq 0 ]; then
  cp "$WEB/.env.example" "$ENV_FILE"
  set_env DATABASE_URL "$DB_URL"
  set_env DB_POOL_SIZE 3                       # shared hosting: few connections per user
  set_env BETTER_AUTH_URL "$URL"
  set_env BETTER_AUTH_SECRET "$(openssl rand -base64 32 | tr -d '\n')"
  ok "nowy .env dla $URL"
else
  set_env BETTER_AUTH_URL "$URL"
  ok "istniejący .env ($URL)"
fi
# installers folder, filled by GitHub Actions (.github/workflows/desktop-app.yml, job publish-installers)
# shellcheck disable=SC2088  # the ~ is meant literally here: the site expands it
grep -qE '^AGENT_INSTALLERS_DIR=' "$ENV_FILE" || set_env AGENT_INSTALLERS_DIR '~/installers'
INSTALLERS=$(grep -E '^AGENT_INSTALLERS_DIR=' "$ENV_FILE" | cut -d= -f2-)
INSTALLERS="${INSTALLERS/#\~/$HOME}"
mkdir -p "$INSTALLERS"
ok "instalki z folderu $INSTALLERS"
chmod 600 "$ENV_FILE"

# ---------------------------------------------------------------------------------------------
step "Aplikacja Node.js $NODE_MAJOR w panelu (Setup Node.js App)"
apps=$(cloudlinux-selector get --json --interpreter nodejs 2>/dev/null || true)
if echo "$apps" | grep -q "\"$APP_ROOT\""; then
  ok "aplikacja $APP_ROOT już istnieje"
else
  # CloudLinux keeps node_modules in its own virtual environment and links it into the app
  [ -d "$WEB/node_modules" ] && [ ! -L "$WEB/node_modules" ] && rm -rf "$WEB/node_modules"
  out=$(cloudlinux-selector create --json --interpreter nodejs --version "$NODE_MAJOR" \
        --app-root "$APP_ROOT" --domain "$DOMAIN" --app-uri / --app-mode production --startup-file server.js 2>&1 || true)
  echo "$out" | grep -q '"result": *"success"' || die "nie udało się utworzyć aplikacji Node.js: $(echo "$out" | head -c 400)"
  ok "aplikacja utworzona: $DOMAIN -> ~/$APP_ROOT (server.js)"
fi
ACTIVATE=$(ls -d "$HOME/nodevenv/$APP_ROOT"/*/bin/activate 2>/dev/null | sort -V | tail -1)
[ -n "$ACTIVATE" ] || die "nie znalazłem środowiska Node.js w ~/nodevenv/$APP_ROOT"
set +eu   # the activate script of the Node.js environment is not written for "set -eu"
# shellcheck disable=SC1090
source "$ACTIVATE"
set -eu
command -v node >/dev/null || die "po aktywacji środowiska ($ACTIVATE) nie ma polecenia node"
cd "$WEB"
ok "Node.js $(node -v), npm $(npm -v)"

# ---------------------------------------------------------------------------------------------
step "Zależności (npm install, kilka minut)"
npm install --include=dev --no-audit --no-fund --loglevel=error
ok "zainstalowane"

step "Budowanie"
rm -rf "$WEB/.next"
# one build worker: shared hosting (CloudLinux LVE) kills the build when it starts a worker per CPU
export NEXT_TELEMETRY_DISABLED=1 NEXT_BUILD_CPUS=1 NODE_OPTIONS="--max-old-space-size=1536"
if ! npm run build; then
  die "budowanie nie powiodło się (szczegóły wyżej). Jeśli to brak pamięci (Killed, heap out of memory), zbuduj u siebie (npm run build w web/) i wgraj katalog web/.next"
fi
ok "zbudowane"

step "Tabele w bazie"
npm run migrate --silent

step "Restart aplikacji"
cloudlinux-selector restart --json --interpreter nodejs --app-root "$APP_ROOT" >/dev/null 2>&1 || touch "$WEB/tmp/restart.txt" 2>/dev/null || true
code=000
for _ in $(seq 1 20); do
  # the API, not a page: the hosting's bot check answers 200 for pages even when the app is down
  code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 20 "$URL/api/health" || true)
  [ "$code" = "200" ] && break
  sleep 3
done
if [ "$code" = "200" ]; then ok "strona odpowiada: $URL"
else warn "strona jeszcze nie odpowiada (kod $code). Sprawdź w panelu Setup Node.js App, czy aplikacja działa, i log: ~/$APP_ROOT/stderr.log"; fi

cat <<DONE

${c_ok}${c_b}Gotowe.${c_0} Strona: ${c_b}$URL${c_0}
Załóż konto (Rejestracja), potem zainstaluj agenta w zakładce Agent.

- HTTPS: jeśli przeglądarka ostrzega o certyfikacie, w cPanelu: SSL/TLS Status -> Run AutoSSL.
- Logowanie Google / GitHub: klucze w ~/$APP_ROOT/.env, potem ponownie: bash deploy/cpanel.sh
- E-maile (reset hasła, potwierdzenie adresu): w phpMyAdmin, w bazie z web/.env, tabela cw_smtp:
    INSERT INTO cw_smtp (id, host, port, secure, username, password, from_address, from_name)
    VALUES (1, 'mail.twojadomena.pl', 465, 1, 'no-reply@twojadomena.pl', 'HASLO',
            'no-reply@twojadomena.pl', 'howmuchwaterdidaiused');
  (skrzynkę no-reply załóż w cPanelu: Email Accounts)
- Aktualizacje: automatycznie z gałęzi deploy (GitHub Actions, deploy/cpanel-release.sh, bez przerwy w działaniu).
  Ręcznie, z przerwą na czas budowania: cd $SRC && git pull && bash deploy/cpanel.sh
DONE
