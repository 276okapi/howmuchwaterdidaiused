#!/usr/bin/env bash
# howmuchwaterdidaiused: install or update on Ubuntu 22.04 / 24.04, from a clone of the "deploy" branch.
#
#   git clone -b deploy https://github.com/276okapi/howmuchwaterdidaiused.git && cd howmuchwaterdidaiused
#   sudo bash deploy/install.sh                          asks for the domain (Enter = no domain, port 3000)
#   sudo bash deploy/install.sh --domain example.com     HTTPS with Caddy (the domain's DNS must point here)
#   sudo bash deploy/install.sh --yes                    no questions (no domain unless --domain is given)
#
# Other options: --port 3000, --dir /opt/howmuchwaterdidaiused,
#                --db-url mysql://user:pass@host:3306/db   (an existing database instead of a local MariaDB)
#
# Update: git pull, then the same command again; .env and the database stay as they are.
# The clone is only the source: the app runs from a copy in --dir, as the system user "howmuchwaterdidaiused".
set -euo pipefail

APP=howmuchwaterdidaiused
SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"   # repository root (this file is in deploy/)
DIR="/opt/$APP"
PORT=3000
DOMAIN=""
DB_URL=""
ASSUME_YES=0

while [ $# -gt 0 ]; do
  case "$1" in
    --domain) DOMAIN="${2:-}"; shift 2 ;;
    --port) PORT="${2:-}"; shift 2 ;;
    --dir) DIR="${2:-}"; shift 2 ;;
    --db-url) DB_URL="${2:-}"; shift 2 ;;
    --yes|-y) ASSUME_YES=1; shift ;;
    -h|--help) sed -n '2,15p' "$0"; exit 0 ;;
    *) echo "Nieznana opcja: $1 (pomoc: --help)"; exit 1 ;;
  esac
done

c_ok=$'\e[32m'; c_warn=$'\e[33m'; c_err=$'\e[31m'; c_b=$'\e[1m'; c_0=$'\e[0m'
step() { echo; echo "${c_b}==> $*${c_0}"; }
ok()   { echo "${c_ok}OK${c_0} $*"; }
warn() { echo "${c_warn}Uwaga:${c_0} $*"; }
die()  { echo "${c_err}Błąd:${c_0} $*" >&2; exit 1; }

# ---------------------------------------------------------------------------------------------
[ "$(id -u)" -eq 0 ] || exec sudo -E bash "$0" "$@"
[ -f "$SRC/web/package.json" ] || die "uruchom skrypt z klonu repozytorium: sudo bash deploy/install.sh (brak web/package.json)"
. /etc/os-release 2>/dev/null || true
[ "${ID:-}" = "ubuntu" ] || warn "skrypt jest pisany dla Ubuntu, wykryto: ${PRETTY_NAME:-nieznany system}"
[[ "$PORT" =~ ^[0-9]+$ ]] || die "--port musi być liczbą"

ENV_FILE="$DIR/web/.env"
UPDATE=0; [ -f "$ENV_FILE" ] && UPDATE=1
HAS_SYSTEMD=0; [ -d /run/systemd/system ] && HAS_SYSTEMD=1

if [ -z "$DOMAIN" ] && [ $ASSUME_YES -eq 0 ] && [ -t 0 ]; then
  if [ $UPDATE -eq 1 ]; then
    CUR=$(grep -E '^BETTER_AUTH_URL=' "$ENV_FILE" | cut -d= -f2-)
    echo "Aktualizacja istniejącej instalacji ($CUR)."
  else
    echo "Pod jaką domeną ma działać strona? Np. howmuchwaterdidaiused.com"
    echo "Domena musi już wskazywać (rekord A) na ten serwer. Enter = bez domeny, strona na porcie $PORT."
    read -r -p "Domena: " DOMAIN
  fi
fi
DOMAIN="${DOMAIN#http://}"; DOMAIN="${DOMAIN#https://}"; DOMAIN="${DOMAIN%%/*}"

export DEBIAN_FRONTEND=noninteractive
APT_UPDATED=0
apt_install() {
  local missing=()
  for p in "$@"; do dpkg -s "$p" >/dev/null 2>&1 || missing+=("$p"); done
  [ ${#missing[@]} -eq 0 ] && return 0
  [ $APT_UPDATED -eq 1 ] || { apt-get update -qq; APT_UPDATED=1; }
  apt-get install -y -qq "${missing[@]}" >/dev/null
}

# ---------------------------------------------------------------------------------------------
step "Pakiety systemowe"
apt_install ca-certificates curl gnupg openssl rsync
ok "curl, openssl, rsync"

# small servers: building Next.js needs ~1.5 GB of memory, so add swap when there is little RAM
MEM_MB=$(awk '/MemTotal/ {print int($2/1024)}' /proc/meminfo)
SWAP_MB=$(awk '/SwapTotal/ {print int($2/1024)}' /proc/meminfo)
if [ "$MEM_MB" -lt 1800 ] && [ "$SWAP_MB" -lt 1000 ] && [ ! -f /swapfile ]; then
  step "Plik wymiany 2 GB (serwer ma ${MEM_MB} MB RAM)"
  if fallocate -l 2G /swapfile 2>/dev/null && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile 2>/dev/null; then
    grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
    ok "swap włączony"
  else
    rm -f /swapfile; warn "nie udało się włączyć swapu, budowanie może się nie zmieścić w pamięci"
  fi
fi

# ---------------------------------------------------------------------------------------------
step "Node.js"
node_ok() {
  command -v node >/dev/null 2>&1 || return 1
  local v; v=$(node -p 'process.versions.node')
  local major=${v%%.*} rest=${v#*.}; local minor=${rest%%.*}
  [ "$major" -gt 20 ] || { [ "$major" -eq 20 ] && [ "$minor" -ge 12 ]; }
}
if ! node_ok; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash - >/dev/null
  apt-get install -y -qq nodejs >/dev/null
  APT_UPDATED=1
fi
node_ok || die "nie udało się zainstalować Node.js 20.12+ (jest: $(node -v 2>/dev/null || echo brak))"
NODE_BIN=$(command -v node)
ok "Node.js $(node -v)"

# ---------------------------------------------------------------------------------------------
step "Baza danych"
db_root() { mariadb "$@" 2>/dev/null || mysql "$@"; }
if [ $UPDATE -eq 1 ] && [ -z "$DB_URL" ]; then
  ok "zostaje baza z $ENV_FILE"
elif [ -n "$DB_URL" ]; then
  ok "zewnętrzna baza z --db-url"
else
  if ! command -v mariadb >/dev/null 2>&1 && ! command -v mysql >/dev/null 2>&1; then
    apt_install mariadb-server
  fi
  if ! db_root -e 'SELECT 1' >/dev/null 2>&1; then
    if [ $HAS_SYSTEMD -eq 1 ]; then systemctl enable --now mariadb >/dev/null 2>&1 || systemctl enable --now mysql >/dev/null 2>&1 || true
    else service mariadb start >/dev/null 2>&1 || service mysql start >/dev/null 2>&1 || true; fi
    sleep 2
  fi
  db_root -e 'SELECT 1' >/dev/null 2>&1 || die "nie mogę połączyć się z MySQL/MariaDB jako root (spróbuj: sudo mariadb)"
  DB_NAME=howmuchwater; DB_USER=howmuchwater
  DB_PASS=$(openssl rand -hex 24)
  db_root <<SQL
CREATE DATABASE IF NOT EXISTS \`$DB_NAME\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS '$DB_USER'@'localhost' IDENTIFIED BY '$DB_PASS';
ALTER USER '$DB_USER'@'localhost' IDENTIFIED BY '$DB_PASS';
GRANT ALL PRIVILEGES ON \`$DB_NAME\`.* TO '$DB_USER'@'localhost';
FLUSH PRIVILEGES;
SQL
  DB_URL="mysql://$DB_USER:$DB_PASS@localhost:3306/$DB_NAME"
  ok "MariaDB: baza $DB_NAME, użytkownik $DB_USER (hasło trafi do .env)"
fi

# ---------------------------------------------------------------------------------------------
step "Pliki aplikacji -> $DIR"
id "$APP" >/dev/null 2>&1 || useradd --system --home-dir "$DIR" --shell /usr/sbin/nologin "$APP"
mkdir -p "$DIR"
rsync -a --delete \
  --exclude '.git' --exclude 'web/.env' --exclude 'web/.env.local' --exclude 'web/node_modules' --exclude 'web/.next' \
  --exclude 'web/templates' --exclude 'web/agent-dist' --exclude '.npm' --exclude '.cache' \
  --exclude '/raport.html' --exclude '/prompty.csv' --exclude '/cache' \
  "$SRC"/ "$DIR"/
REV=$(git -C "$SRC" log -1 --format='%h %s' 2>/dev/null || echo "?")
chown -R "$APP:$APP" "$DIR"
ok "skopiowane (wersja: $REV)"

# ---------------------------------------------------------------------------------------------
step "Konfiguracja (.env)"
PUBLIC_IP=$(curl -fsS --max-time 4 https://api.ipify.org 2>/dev/null || hostname -I | awk '{print $1}')
if [ -n "$DOMAIN" ]; then URL="https://$DOMAIN"; else URL="http://${PUBLIC_IP:-localhost}:$PORT"; fi
set_env() { # key value: replace or append
  if grep -qE "^$1=" "$ENV_FILE"; then sed -i "s|^$1=.*|$1=$2|" "$ENV_FILE"; else echo "$1=$2" >> "$ENV_FILE"; fi
}
if [ $UPDATE -eq 0 ]; then
  cp "$DIR/web/.env.example" "$ENV_FILE"
  set_env DATABASE_URL "$DB_URL"
  set_env BETTER_AUTH_URL "$URL"
  set_env BETTER_AUTH_SECRET "$(openssl rand -base64 32 | tr -d '\n')"
  ok "nowy .env: $URL"
else
  [ -n "$DB_URL" ] && set_env DATABASE_URL "$DB_URL"
  [ -n "$DOMAIN" ] && set_env BETTER_AUTH_URL "$URL"
  URL=$(grep -E '^BETTER_AUTH_URL=' "$ENV_FILE" | cut -d= -f2-)
  ok "zostaje istniejący .env ($URL)"
fi
chown "$APP:$APP" "$ENV_FILE"; chmod 600 "$ENV_FILE"
case "$URL" in https://*) BEHIND_PROXY=1 ;; *) BEHIND_PROXY=0 ;; esac
[ -z "$DOMAIN" ] && [ "$BEHIND_PROXY" -eq 1 ] && DOMAIN="${URL#https://}"

# ---------------------------------------------------------------------------------------------
step "Instalacja zależności i budowanie (kilka minut)"
as_app() { sudo -u "$APP" -H env HOME="$DIR" npm_config_cache="$DIR/.npm" bash -c "cd '$DIR/web' && $*"; }
rm -rf "$DIR/web/.next"
as_app "npm ci --no-audit --no-fund --loglevel=error"
as_app "npm run build --silent" | grep -E "Compiled|rror|->" || true
[ -f "$DIR/web/.next/BUILD_ID" ] || die "budowanie nie powiodło się (szczegóły: cd $DIR/web && sudo -u $APP npm run build)"
ok "zbudowane"

step "Tabele w bazie"
as_app "npm run migrate --silent"

# ---------------------------------------------------------------------------------------------
step "Usługa systemowa"
HOST_BIND=0.0.0.0; [ "$BEHIND_PROXY" -eq 1 ] && HOST_BIND=127.0.0.1
if [ $HAS_SYSTEMD -eq 1 ]; then
  cat > /etc/systemd/system/$APP.service <<UNIT
[Unit]
Description=howmuchwaterdidaiused (Next.js)
After=network.target mariadb.service mysql.service

[Service]
Type=simple
User=$APP
WorkingDirectory=$DIR/web
Environment=NODE_ENV=production
Environment=PORT=$PORT
Environment=HOST=$HOST_BIND
ExecStart=$NODE_BIN server.js
Restart=always
RestartSec=3
NoNewPrivileges=true
ProtectSystem=full
PrivateTmp=true

[Install]
WantedBy=multi-user.target
UNIT
  systemctl daemon-reload
  systemctl enable "$APP" >/dev/null 2>&1
  systemctl restart "$APP"
  ok "usługa $APP włączona (startuje też po restarcie serwera)"
else
  warn "brak systemd: uruchamiam w tle bez automatycznego startu po restarcie"
  pkill -u "$APP" -f "server.js" 2>/dev/null || true
  sudo -u "$APP" -H env NODE_ENV=production PORT="$PORT" HOST="$HOST_BIND" bash -c "cd '$DIR/web' && nohup '$NODE_BIN' server.js > '$DIR/app.log' 2>&1 &"
fi

for _ in $(seq 1 30); do
  curl -fsS -o /dev/null "http://127.0.0.1:$PORT/login" && break
  sleep 1
done
curl -fsS -o /dev/null "http://127.0.0.1:$PORT/login" || die "aplikacja nie odpowiada na porcie $PORT (logi: journalctl -u $APP -n 50)"
ok "aplikacja odpowiada na porcie $PORT"

# ---------------------------------------------------------------------------------------------
if [ "$BEHIND_PROXY" -eq 1 ]; then
  step "HTTPS (Caddy) dla $DOMAIN"
  if ! command -v caddy >/dev/null 2>&1; then
    apt_install debian-keyring debian-archive-keyring apt-transport-https
    curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
    curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
    apt-get update -qq && apt-get install -y -qq caddy >/dev/null
  fi
  mkdir -p /etc/caddy/sites
  cat > /etc/caddy/sites/$APP.caddy <<CADDY
$DOMAIN {
	encode gzip
	reverse_proxy 127.0.0.1:$PORT
}
CADDY
  # stock Caddyfile (a demo page on :80) -> replace; a Caddyfile with other sites -> only add the import
  if [ ! -f /etc/caddy/Caddyfile ] || grep -q "The Caddyfile is an easy way to configure your Caddy web server" /etc/caddy/Caddyfile; then
    echo "import /etc/caddy/sites/*.caddy" > /etc/caddy/Caddyfile
  elif ! grep -q "import /etc/caddy/sites/" /etc/caddy/Caddyfile; then
    echo "import /etc/caddy/sites/*.caddy" >> /etc/caddy/Caddyfile
  fi
  caddy validate --config /etc/caddy/Caddyfile >/dev/null 2>&1 || die "błąd w /etc/caddy/Caddyfile (caddy validate --config /etc/caddy/Caddyfile)"
  if [ $HAS_SYSTEMD -eq 1 ]; then systemctl enable caddy >/dev/null 2>&1; systemctl reload caddy 2>/dev/null || systemctl restart caddy; fi
  ok "Caddy: $URL (certyfikat Let's Encrypt pobierze się przy pierwszym wejściu)"
fi

if command -v ufw >/dev/null 2>&1 && ufw status | grep -q "Status: active"; then
  if [ "$BEHIND_PROXY" -eq 1 ]; then ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null
  else ufw allow "$PORT"/tcp >/dev/null; fi
  ok "zapora ufw: otwarte porty dla strony"
fi

# ---------------------------------------------------------------------------------------------
cat <<DONE

${c_ok}${c_b}Gotowe.${c_0} Strona: ${c_b}$URL${c_0}
Załóż konto na stronie (Rejestracja), potem zainstaluj agenta w zakładce Agent.

Przydatne polecenia:
  sudo systemctl status $APP          stan aplikacji
  sudo journalctl -u $APP -f          logi na żywo
  sudo systemctl restart $APP         restart (np. po zmianie .env)
  sudo nano $ENV_FILE    ustawienia (logowanie Google/GitHub itd.)

E-maile (reset hasła, potwierdzenie adresu) - ustaw serwer SMTP w bazie:
  sudo mariadb howmuchwater
  INSERT INTO cw_smtp (id, host, port, secure, username, password, from_address, from_name)
  VALUES (1, 'smtp.twojadomena.pl', 465, 1, 'no-reply@twojadomena.pl', 'HASLO',
          'no-reply@twojadomena.pl', 'howmuchwaterdidaiused');
  Bez tego linki z e-maili trafiają do logów (journalctl -u $APP).

Aktualizacja: w klonie repozytorium git pull, potem znowu sudo bash deploy/install.sh
DONE
