#!/usr/bin/env bash
# Builds of .github/workflows/desktop-app.yml are kept on the server instead of GitHub artifacts
# (no Actions storage quota). Every build of one commit goes to <BUILDS_DIR>/<branch or tag>-<sha7>/.
#
#   server.sh put FILE...   upload FILE... into this commit's build folder; keeps the newest KEEP_BUILDS folders
#   server.sh get DIR       download this commit's build folder into DIR (for the GitHub Release)
#   server.sh publish       copy this commit's build into the folder the site serves (INSTALLERS_DIR),
#                       the Windows installer under the name the site looks for
#
# Env: DEPLOY_HOST, DEPLOY_USER, DEPLOY_KEY, DEPLOY_PORT (the deploy secrets), GITHUB_SHA, GITHUB_REF_NAME;
# optional: BUILDS_DIR (~/installers-builds), INSTALLERS_DIR (~/installers), KEEP_BUILDS (5).
# Runs on Linux and macOS runners (bash 3.2): no empty arrays, no GNU-only options here.
set -euo pipefail

for req in DEPLOY_HOST DEPLOY_USER DEPLOY_KEY GITHUB_SHA GITHUB_REF_NAME; do
  if [ -z "${!req:-}" ]; then
    echo "::error::Missing $req (GitHub Secrets DEPLOY_HOST / DEPLOY_USER / DEPLOY_KEY)."
    exit 1
  fi
done
PORT="${DEPLOY_PORT:-22}"
BASE="${BUILDS_DIR:-~/installers-builds}"
DEST="${INSTALLERS_DIR:-~/installers}"
KEEP="${KEEP_BUILDS:-5}"
REF=$(printf '%s' "$GITHUB_REF_NAME" | tr -c 'A-Za-z0-9._-' '-')
BUILD="$REF-$(printf '%s' "$GITHUB_SHA" | cut -c1-7)"
# all of these end up in a command line on the server: plain names only
for v in "$BASE" "$DEST"; do
  [[ "$v" =~ ^[A-Za-z0-9._/~-]+$ ]] || { echo "::error::Invalid folder: $v"; exit 1; }
done
[[ "$KEEP" =~ ^[1-9][0-9]*$ ]] || { echo "::error::Invalid KEEP_BUILDS: $KEEP"; exit 1; }

TMP="${RUNNER_TEMP:-$(mktemp -d)}"
KEY="$TMP/vh_deploy_key"; KNOWN="$TMP/vh_known_hosts"
if [ ! -s "$KEY" ]; then
  if printf '%s' "$DEPLOY_KEY" | grep -q '^ssh-'; then
    echo "::error::DEPLOY_KEY holds a public key (ssh-...): it needs the PRIVATE key file."; exit 1
  fi
  if printf '%s' "$DEPLOY_KEY" | grep -q 'BEGIN '; then
    printf '%s\n' "$DEPLOY_KEY" | tr -d '\r' > "$KEY"
  else
    # a key stored as one line of base64; anything else fails the check below
    printf '%s' "$DEPLOY_KEY" | tr -d '[:space:]' | base64 --decode > "$KEY" 2>/dev/null || true
  fi
  chmod 600 "$KEY"
  if ! ssh-keygen -y -P "" -f "$KEY" >/dev/null 2>&1; then
    rm -f "$KEY"
    echo "::error::DEPLOY_KEY is not a private SSH key without a passphrase. Set it from the key file, e.g. gh secret set DEPLOY_KEY < ~/.ssh/gh_actions_deploy (or paste the whole file, BEGIN and END lines included)."
    exit 1
  fi
  ssh-keyscan -p "$PORT" -H "$DEPLOY_HOST" > "$KNOWN" 2>/dev/null || true
  if [ ! -s "$KNOWN" ]; then
    echo "::error::No SSH server answers at DEPLOY_HOST:DEPLOY_PORT (port $PORT): check those two secrets."
    exit 1
  fi
fi
SSH_OPTS=(-i "$KEY" -o BatchMode=yes -o IdentitiesOnly=yes -o UserKnownHostsFile="$KNOWN")
on_server() { ssh "${SSH_OPTS[@]}" -p "$PORT" "$DEPLOY_USER@$DEPLOY_HOST" bash -s -- "$@"; }
copy() { scp "${SSH_OPTS[@]}" -P "$PORT" "$@"; }
echo "Build folder on the server: $BASE/$BUILD"

case "${1:-}" in
  put)
    shift
    [ $# -gt 0 ] || { echo "::error::server.sh put: no files"; exit 1; }
    # a private .incoming-* per upload: the three build jobs of one commit upload at the same time
    IN=$(on_server "$BASE" "$BUILD" "$KEEP" <<'EOF' | tail -n1
set -euo pipefail
B="${1/#\~/$HOME}"; D="$B/$2"
mkdir -p "$D"; touch "$D"
IN=$(mktemp -d "$D/.incoming-XXXXXX")
# keep the newest builds (this one was just touched); disk on the hosting is limited
ls -1dt "$B"/*/ | tail -n +$(( $3 + 1 )) | while read -r old; do rm -rf "$old"; done
echo "$IN"
EOF
)
    copy "$@" "$DEPLOY_USER@$DEPLOY_HOST:$IN/"
    # moved into place (a rename), so a reader never sees a half-copied file
    on_server "$IN" <<'EOF'
set -euo pipefail
P=$(dirname "$1"); mv -f "$1"/* "$P/"; rmdir "$1"; ls -la "$P"
EOF
    ;;
  get)
    OUT="${2:?server.sh get DIR}"; mkdir -p "$OUT"
    D=$(on_server "$BASE" "$BUILD" <<'EOF' | tail -n1
set -euo pipefail
D="${1/#\~/$HOME}/$2"
[ -d "$D" ] || { echo "no build folder $D (built and uploaded in this run?)" >&2; exit 1; }
echo "$D"
EOF
)
    copy "$DEPLOY_USER@$DEPLOY_HOST:$D/*" "$OUT/"
    ls -la "$OUT"
    ;;
  publish)
    on_server "$BASE" "$BUILD" "$DEST" <<'EOF'
set -euo pipefail
D="${1/#\~/$HOME}/$2"; T="${3/#\~/$HOME}"
[ -d "$D" ] || { echo "no build folder $D" >&2; exit 1; }
mkdir -p "$T"; IN=$(mktemp -d "$T/.incoming-XXXXXX")
for f in "$D"/*; do
  n=$(basename "$f")
  case "$n" in *-windows-setup.exe) n=howmuchwaterdidaiused-setup.exe ;; esac
  cp "$f" "$IN/$n"
done
# a rename: the site never serves a half-copied file; files of older versions stay
mv -f "$IN"/* "$T/"; rmdir "$IN"; ls -la "$T"
EOF
    ;;
  *) echo "usage: server.sh put FILE... | get DIR | publish" >&2; exit 2 ;;
esac
