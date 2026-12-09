#!/usr/bin/env bash
# howmuchwaterdidaiused: update a site installed by deploy/cpanel.sh without taking it down.
# Run by .github/workflows/deploy.yml; can be run by hand the same way:
#
#   git -C ~/howmuchwaterdidaiused-build checkout --detach <commit>
#   bash ~/howmuchwaterdidaiused-build/deploy/cpanel-release.sh --live ~/howmuchwaterdidaiused
#
# Two working copies of the repository: the LIVE one the site runs from (its web/ is the Node.js app,
# web/.env holds the settings) and a BUILD one, checked out at the version to release, that runs this script.
# The site keeps serving the old version while the new one is built:
#   1. build copy: dependencies and `next build`     -> on failure the site is untouched
#   2. database migrations (only add tables/columns, the running version works with them)
#   3. live copy: the same commit, the new build moved in as web/.next, the old one kept as web/.next-prev
#   4. restart and wait until /api/health answers with the new release id;
#      otherwise the previous commit and build come back, restart again, exit code 1
#
# Options: --live DIR (required), --url https://domain (default: BETTER_AUTH_URL from the live web/.env)
# Built elsewhere (deploy.yml builds in GitHub Actions: the hosting's memory limit kills `next build`):
#   HMW_PREBUILT=<web/.next as .tar.gz> HMW_PREBUILT_RELEASE=<release id compiled into it>
#   step 1 then unpacks it instead of building; the archive must be of this same commit.
# Without CloudLinux (tests, other hosting): HMW_RESTART_CMD="command" restarts the app instead.
set -euo pipefail

LIVE=""; URL=""
while [ $# -gt 0 ]; do
  case "$1" in
    --live) LIVE="${2:-}"; shift 2 ;;
    --url) URL="${2:-}"; shift 2 ;;
    -h|--help) sed -n '2,21p' "$0"; exit 0 ;;
    *) echo "Nieznana opcja: $1 (pomoc: --help)"; exit 1 ;;
  esac
done

c_ok=$'\e[32m'; c_warn=$'\e[33m'; c_err=$'\e[31m'; c_b=$'\e[1m'; c_0=$'\e[0m'
step() { echo; echo "${c_b}==> $*${c_0}"; }
ok()   { echo "${c_ok}OK${c_0} $*"; }
warn() { echo "${c_warn}Uwaga:${c_0} $*"; }
die()  { echo "${c_err}Błąd:${c_0} $*" >&2; exit 1; }

BUILD="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
[ -n "$LIVE" ] || die "podaj katalog strony: --live ~/howmuchwaterdidaiused"
LIVE="$(cd "$LIVE" && pwd)" || die "nie ma katalogu $LIVE"
[ "$LIVE" != "$BUILD" ] || die "uruchom skrypt z kopii do budowania, nie z kopii, z której działa strona"
BWEB="$BUILD/web"; LWEB="$LIVE/web"
[ -f "$LWEB/.env" ] || die "brak $LWEB/.env: najpierw zainstaluj stronę (bash deploy/cpanel.sh)"
if [ -z "$URL" ]; then
  URL=$(grep -E '^BETTER_AUTH_URL=' "$LWEB/.env" | cut -d= -f2- | tr -d '"'"'" | sed 's#/*$##')
fi
[ -n "$URL" ] || die "nie znam adresu strony: ustaw BETTER_AUTH_URL w $LWEB/.env albo podaj --url"

# one release at a time
if command -v flock >/dev/null; then
  exec 9>"$LIVE/.release.lock"
  flock -n 9 || die "trwa inne wdrożenie (blokada $LIVE/.release.lock)"
fi

SHA=$(git -C "$BUILD" rev-parse HEAD)
PREV=$(git -C "$LIVE" rev-parse HEAD)
RELEASE="${SHA:0:12}-$(date -u +%Y%m%d%H%M%S)"
if [ -n "${HMW_PREBUILT:-}" ]; then
  [ -f "$HMW_PREBUILT" ] || die "nie ma gotowego buildu $HMW_PREBUILT"
  [[ "${HMW_PREBUILT_RELEASE:-}" =~ ^[0-9a-f]{12}-[0-9]{14}$ ]] || die "HMW_PREBUILT_RELEASE: zły identyfikator wydania"
  [ "${HMW_PREBUILT_RELEASE:0:12}" = "${SHA:0:12}" ] || die "gotowy build jest z innego commita (${HMW_PREBUILT_RELEASE:0:12}, a wdrażam ${SHA:0:12})"
  RELEASE="$HMW_PREBUILT_RELEASE"
fi
echo "Wydanie ${c_b}$RELEASE${c_0}: $PREV -> $SHA, strona $URL"

# Node.js of the app (CloudLinux keeps it in ~/nodevenv/<app root>); elsewhere: node from PATH
APP_ROOT="${LWEB#"$HOME"/}"
ACTIVATE=$(ls -d "$HOME/nodevenv/$APP_ROOT"/*/bin/activate 2>/dev/null | sort -V | tail -1 || true)
if [ -n "$ACTIVATE" ]; then
  set +eu   # the activate script is not written for "set -eu"
  # shellcheck disable=SC1090
  source "$ACTIVATE"
  set -eu
else
  warn "nie ma ~/nodevenv/$APP_ROOT: używam node z PATH"
fi
command -v node >/dev/null || die "nie ma polecenia node"

# 9>&-: the app started by a restart must not inherit the release lock (it would hold it for good)
restart_app() {
  if [ -n "${HMW_RESTART_CMD:-}" ]; then
    bash -c "$HMW_RESTART_CMD" 9>&-
  elif command -v cloudlinux-selector >/dev/null; then
    cloudlinux-selector restart --json --interpreter nodejs --app-root "$APP_ROOT" >/dev/null 2>&1 9>&- \
      || { mkdir -p "$LWEB/tmp" && touch "$LWEB/tmp/restart.txt"; }
  else
    mkdir -p "$LWEB/tmp" && touch "$LWEB/tmp/restart.txt"   # Passenger
  fi
}

# 0 when /api/health answers 200 with the expected release id. About a minute at most: enough for a cold
# start on the hosting, and a broken release is rolled back after that, so the site is down at most this long.
wait_for_release() {
  local want="$1" body=""
  for _ in $(seq 1 20); do
    body=$(curl -s --max-time 15 -H 'cache-control: no-cache' "$URL/api/health" || true)
    if printf '%s' "$body" | grep -q "\"release\":\"$want\"" && printf '%s' "$body" | grep -q '"ok":true'; then
      return 0
    fi
    sleep 3
  done
  echo "Ostatnia odpowiedź /api/health: ${body:0:300}"
  return 1
}

# dependencies of the site itself, through the CloudLinux wrapper (it installs into the app's nodevenv).
# npm may rewrite package-lock.json (e.g. fields of package.json it lacks): put the committed one back,
# or the next release cannot switch the live copy ("zmienione pliki")
site_npm_install() {
  local rc=0
  (cd "$LWEB" && npm install --include=dev --no-audit --no-fund --loglevel=error) || rc=$?
  git -C "$LIVE" checkout -q -- web/package-lock.json web/package.json 2>/dev/null || true
  return $rc
}

# the previous commit back in the live copy (files copied from report/ and agent/, dependencies)
restore_previous_commit() {
  git -C "$LIVE" checkout -q --detach "$PREV" || warn "nie udało się przywrócić commita $PREV"
  (cd "$LWEB" && node scripts/copy-shared.mjs >/dev/null) || true
  if [ $DEPS_CHANGED -eq 1 ]; then
    site_npm_install || warn "npm install poprzedniej wersji nie powiódł się"
  fi
}

# any answer from the app itself (an older release may not have /api/health: then 401 from the agent API)
app_responds() {
  local code
  for _ in $(seq 1 20); do
    code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 15 "$URL/api/health" || true)
    [ "$code" = "200" ] && return 0
    code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 15 "$URL/api/ingest/state" || true)
    [ "$code" = "401" ] && return 0
    sleep 3
  done
  return 1
}

# ---------------------------------------------------------------------------------------------
step "Zależności (kopia do budowania)"
DEPS_CHANGED=0
cmp -s "$BWEB/package-lock.json" "$LWEB/package-lock.json" || DEPS_CHANGED=1
ln -sfn "$LWEB/.env" "$BWEB/.env"
if [ $DEPS_CHANGED -eq 0 ] && [ -e "$LWEB/node_modules" ]; then
  # same dependencies as the running site: use its node_modules (on CloudLinux a link into ~/nodevenv)
  [ -d "$BWEB/node_modules" ] && [ ! -L "$BWEB/node_modules" ] && rm -rf "$BWEB/node_modules"
  ln -sfn "$(readlink -f "$LWEB/node_modules")" "$BWEB/node_modules"
  ok "bez zmian, te same co na stronie"
else
  # new dependencies: installed only here, the running site keeps its own until the switch
  [ -L "$BWEB/node_modules" ] && rm "$BWEB/node_modules"
  # Not the CloudLinux npm wrapper (~/nodevenv/<app>/<ver>/bin/npm): wherever it runs, it installs into
  # the app's own node_modules (~/$CL_APP_ROOT/node_modules, the running site), which would change the
  # site's packages now and leave the build copy without them ("next: command not found").
  # The wrapper itself calls this npm of the same Node.js; elsewhere CL_NODEHOME is not set.
  BUILD_NPM=npm
  if [ -n "${CL_NODEHOME:-}" ] && [ -x "$CL_NODEHOME/usr/bin/npm" ]; then BUILD_NPM="$CL_NODEHOME/usr/bin/npm"; fi
  (cd "$BWEB" && "$BUILD_NPM" ci --include=dev --no-audit --no-fund --loglevel=error) \
    || die "instalacja zależności w kopii do budowania nie powiodła się, strona działa bez zmian na $PREV"
  [ -x "$BWEB/node_modules/.bin/next" ] \
    || die "po instalacji w kopii do budowania nie ma web/node_modules/.bin/next, strona działa bez zmian na $PREV"
  ok "nowe zależności zainstalowane w kopii do budowania"
fi

if [ -n "${HMW_PREBUILT:-}" ]; then
step "Gotowy build z GitHub Actions (strona działa dalej na starej wersji)"
rm -rf "$BWEB/.next"
tar -xzf "$HMW_PREBUILT" -C "$BWEB" || die "nie udało się rozpakować $HMW_PREBUILT, strona działa bez zmian na $PREV"
rm -f "$HMW_PREBUILT"
[ -f "$BWEB/.next/BUILD_ID" ] || die "w gotowym buildzie nie ma .next/BUILD_ID, strona działa bez zmian na $PREV"
ok "rozpakowany ($(du -sh "$BWEB/.next" | cut -f1))"
else
step "Budowanie (strona działa dalej na starej wersji)"
# keep Next's build cache in the build copy only (it is not needed on the site)
if [ -d "$BUILD/.next-cache" ]; then mkdir -p "$BWEB/.next" && rm -rf "$BWEB/.next/cache" && mv "$BUILD/.next-cache" "$BWEB/.next/cache"; fi
# HMW_SKIP_TYPECHECK: deploy.yml releases commits after CI has passed, and CI runs the type check;
# on the server it only costs memory (the hosting limit killed it)
export NEXT_TELEMETRY_DISABLED=1 NEXT_BUILD_CPUS=1 NODE_OPTIONS="--max-old-space-size=1536" HMW_RELEASE="$RELEASE" HMW_SKIP_TYPECHECK=1
(cd "$BWEB" && npm run build) || die "budowanie nie powiodło się, strona działa bez zmian na $PREV"
[ -d "$BWEB/.next/cache" ] && mv "$BWEB/.next/cache" "$BUILD/.next-cache"
unset HMW_RELEASE HMW_SKIP_TYPECHECK
ok "zbudowane"
fi

step "Tabele w bazie"
(cd "$BWEB" && npm run migrate --silent) || die "migracja nie powiodła się, strona działa bez zmian na $PREV"

# ---------------------------------------------------------------------------------------------
step "Podmiana wersji"
git -C "$LIVE" cat-file -e "$SHA^{commit}" 2>/dev/null || git -C "$LIVE" fetch -q origin
git -C "$LIVE" cat-file -e "$SHA^{commit}" 2>/dev/null || die "kopia strony nie zna commita $SHA (git fetch nie pomógł)"
git -C "$LIVE" checkout -q --detach "$SHA" || die "nie udało się przełączyć kopii strony na $SHA (zmienione pliki?), strona bez zmian"
(cd "$LWEB" && node scripts/copy-shared.mjs >/dev/null)
# installers folder, filled by GitHub Actions (desktop-app.yml, job publish-installers); set once, then kept
if ! grep -qE '^AGENT_INSTALLERS_DIR=' "$LWEB/.env"; then
  # shellcheck disable=SC2088  # the ~ is meant literally here: the site expands it
  echo 'AGENT_INSTALLERS_DIR=~/installers' >> "$LWEB/.env"
  ok "web/.env: AGENT_INSTALLERS_DIR=~/installers"
fi
INSTALLERS=$(grep -E '^AGENT_INSTALLERS_DIR=' "$LWEB/.env" | tail -1 | cut -d= -f2- | tr -d '"'"'")
mkdir -p "${INSTALLERS/#\~/$HOME}"
if [ $DEPS_CHANGED -eq 1 ] && ! site_npm_install; then
  restore_previous_commit
  die "npm install na stronie nie powiódł się; przywrócony commit $PREV, build bez zmian"
fi
rm -rf "$LWEB/.next-prev" "$LWEB/.next-new"
mv "$BWEB/.next" "$LWEB/.next-new"
[ -d "$LWEB/.next" ] && mv "$LWEB/.next" "$LWEB/.next-prev"
mv "$LWEB/.next-new" "$LWEB/.next"
[ $DEPS_CHANGED -eq 1 ] && rm -rf "$BWEB/node_modules"   # the next build links the site's again
ok "nowa wersja na miejscu, poprzednia w web/.next-prev"

step "Restart i sprawdzenie"
restart_app
if wait_for_release "$RELEASE"; then
  ok "strona działa na wydaniu $RELEASE ($URL/api/health)"
  exit 0
fi

# ---------------------------------------------------------------------------------------------
echo "${c_err}Nowa wersja nie odpowiada. Przywracam poprzednią ($PREV).${c_0}" >&2
rm -rf "$LWEB/.next-failed"
mv "$LWEB/.next" "$LWEB/.next-failed"
if [ -d "$LWEB/.next-prev" ]; then
  mv "$LWEB/.next-prev" "$LWEB/.next"
else
  warn "nie ma poprzedniego buildu (web/.next-prev): strona zostanie bez działającej wersji"
fi
restore_previous_commit
restart_app
if app_responds; then
  echo "Przywrócono poprzednią wersję ($PREV) i strona odpowiada. Nieudany build: web/.next-failed" >&2
else
  echo "${c_err}Po przywróceniu strona też nie odpowiada: sprawdź Setup Node.js App i ~/$APP_ROOT/stderr.log${c_0}" >&2
fi
exit 1
