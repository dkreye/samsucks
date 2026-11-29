#!/usr/bin/env bash
# SamSUCKS für Tizen 5.5 (z. B. Samsung Q60T, 2020) bauen und installieren.
# Aufruf im Repo-Ordner: ./scripts/deploy55.sh
set -euo pipefail

cd "$(dirname "$0")/.."

TS="$HOME/tizen-studio"
T="$TS/tools/ide/bin/tizen"
SDB="$TS/tools/sdb"
ESBUILD="$HOME/esbuild"
PROFILES="$HOME/tizen-studio-data/profile/profiles.xml"
DIST_PW="tizenpkcs12passfordsigner"

get_env() { sed -n "s/^$1=//p" .env | tail -1; }

TV_IP=$(get_env TV_IP)
PORT=$(get_env TV_SDB_PORT); PORT=${PORT:-26101}
PW=$(get_env TIZEN_CERT_PASSWORD)
TARGET="$TV_IP:$PORT"
APP_ID=$(sed -n 's/.*tizen:application id="\([^"]*\)".*/\1/p' app/config.xml)

[ -n "$TV_IP" ] || { echo "TV_IP fehlt in .env"; exit 1; }
[ -n "$PW" ]    || { echo "TIZEN_CERT_PASSWORD fehlt in .env"; exit 1; }

if [ ! -x "$ESBUILD" ]; then
  echo "== esbuild herunterladen"
  (cd "$HOME" && curl -fsSL https://esbuild.github.io/dl/latest | sh)
fi

echo "== Build"
./scripts/deploy.sh --build-only

echo "== Anpassungen für Tizen 5.5"
sed -i 's/required_version="[^"]*"/required_version="5.5"/' build/app/config.xml
ICON=$(sed -n 's/.*<icon src="\([^"]*\)".*/\1/p' build/app/config.xml)
if [ -f my-icon.png ] && [ -n "$ICON" ]; then
  cp my-icon.png "build/app/$ICON"
  echo "   eigenes Icon eingesetzt (my-icon.png -> $ICON)"
fi
ENTRY=$(grep -o '<script type="module" src="[^"]*"' build/app/index.html | sed 's/.*src="//;s/"//')
[ -n "$ENTRY" ] || { echo "Kein Modul-Einstieg in index.html gefunden"; exit 1; }
"$ESBUILD" "build/app/$ENTRY" --bundle --format=iife --target=chrome69 \
  '--external:./dev/*' --outfile=build/app/js/bundle.js --log-level=warning
sed -i 's|<link rel="modulepreload" href="[^"]*"> ||g; s|<script type="module" src="[^"]*">|<script defer src="js/bundle.js">|' build/app/index.html

echo "== Paketieren"
sed -i "s|password=\"[^\"]*samsucks.pwd\"|password=\"$PW\"|; s|password=\"[^\"]*tizen-distributor-signer.pwd\"|password=\"$DIST_PW\"|" "$PROFILES"
find build -maxdepth 1 -name '*.wgt' -delete
echo "   Author password: $PW   –   'Save author password' mit N beantworten"
"$T" package -t wgt -s samsucks -o "$PWD/build" -- "$PWD/build/app" || true
WGT=$(find build -maxdepth 1 -name '*.wgt' | head -1)
[ -n "$WGT" ] || { echo "Paketieren fehlgeschlagen – siehe ~/tizen-studio-data/cli/logs/cli.log"; exit 1; }
cp "$WGT" "$HOME/samsucks.wgt"

echo "== Installieren auf $TARGET"
"$SDB" connect "$TARGET"
"$T" install -n samsucks.wgt -s "$TARGET" -- "$HOME"
"$T" run -p "$APP_ID" -s "$TARGET"
