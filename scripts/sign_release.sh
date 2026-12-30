#!/bin/sh
# sign_release.sh - Build signed Darkmatter release metadata for /v1/updates.
#
# Usage:
#   scripts/sign_release.sh --dir DIST_DIR --version VER [--channel stable] [--key PEM] [--base-url URL]
#
# Produces in DIST_DIR:
#   VERSION         - single-line version string
#   SHA256SUMS      - sha256sum lines for each cantseegravity-*.tar.gz artifact
#   SHA256SUMS.sig  - raw 64-byte Ed25519 signature over SHA256SUMS
#   manifest.json   - JSON manifest with monotonic seq and Ed25519 signature

set -eu

DIR=""
VERSION=""
CHANNEL="stable"
KEY_PEM="${DARKMATTER_SIGNING_KEY:-$HOME/.config/darkmatter/release_ed25519.pem}"
BASE_URL="https://api.kali.best/v1/updates/download"
SEQ=""

while [ "$#" -gt 0 ]; do
  case "$1" in
    --dir) DIR="$2"; shift 2 ;;
    --version) VERSION="$2"; shift 2 ;;
    --channel) CHANNEL="$2"; shift 2 ;;
    --key) KEY_PEM="$2"; shift 2 ;;
    --base-url) BASE_URL="${2%/}"; shift 2 ;;
    --seq) SEQ="$2"; shift 2 ;;
    *) echo "sign_release.sh: unknown option: $1" >&2; exit 2 ;;
  esac
done

[ -n "$DIR" ] && [ -d "$DIR" ] || { echo "sign_release.sh: --dir must be an existing directory" >&2; exit 2; }
[ -n "$VERSION" ] || { echo "sign_release.sh: --version is required" >&2; exit 2; }
[ -f "$KEY_PEM" ] || { echo "sign_release.sh: signing key not found: $KEY_PEM" >&2; exit 2; }
command -v openssl >/dev/null 2>&1 || { echo "sign_release.sh: openssl is required" >&2; exit 2; }

if [ -z "$SEQ" ]; then
  if [ -f "$DIR/manifest.json" ]; then
    prev="$(sed -n 's/.*"seq":[[:space:]]*\([0-9][0-9]*\).*/\1/p' "$DIR/manifest.json" | head -n 1)"
    SEQ="$(( ${prev:-0} + 1 ))"
  else
    SEQ="$(date -u +%s)"
  fi
fi

PUB_PEM="$(mktemp)"
trap 'rm -f "$PUB_PEM"' EXIT INT TERM
openssl pkey -in "$KEY_PEM" -pubout -out "$PUB_PEM"
PUB_HEX="$(openssl pkey -pubin -in "$PUB_PEM" -outform DER | tail -c 32 | od -An -tx1 | tr -d ' \n')"

printf '%s\n' "$VERSION" > "$DIR/VERSION"

: > "$DIR/SHA256SUMS"
PLATFORMS_JSON=""
FIRST=1
for f in "$DIR"/cantseegravity-*.tar.gz "$DIR"/cantseegravity-*.zip "$DIR"/darkmatter-android-*.apk "$DIR"/darkmatter-android-*.tar.gz "$DIR"/darkmatter-ios-*.tar.gz; do
  [ -f "$f" ] || continue
  name="$(basename "$f")"
  sha="$(sha256sum "$f" | awk '{print tolower($1)}')"
  sz="$(wc -c < "$f" | tr -d ' ')"
  printf '%s  %s\n' "$sha" "$name" >> "$DIR/SHA256SUMS"
  case "$name" in
    darkmatter-android-arm64-v8a.apk) plat="android-arm64" ;;
    darkmatter-android-universal.apk) plat="android-universal" ;;
    darkmatter-android-ndk.tar.gz) plat="android-ndk" ;;
    darkmatter-ios-xcframework.tar.gz) plat="ios-xcframework" ;;
    *)
      plat="${name#cantseegravity-}"
      plat="${plat%.tar.gz}"
      plat="${plat%.zip}"
      ;;
  esac
  entry="\"$plat\":{\"asset\":\"$name\",\"sha256\":\"$sha\",\"size\":$sz,\"url\":\"$BASE_URL/$name\"}"
  if [ "$FIRST" = "1" ]; then
    PLATFORMS_JSON="$entry"
    FIRST=0
  else
    PLATFORMS_JSON="$PLATFORMS_JSON,$entry"
  fi
done

openssl pkeyutl -sign -inkey "$KEY_PEM" -rawin -in "$DIR/SHA256SUMS" -out "$DIR/SHA256SUMS.sig"
SIG_HEX="$(od -An -tx1 -v "$DIR/SHA256SUMS.sig" | tr -d ' \n')"
PUBLISHED_AT="$(date -u +%Y-%m-%dT%H:%M:%SZ)"

cat > "$DIR/manifest.json" <<EOF
{"ok":true,"version":"$VERSION","seq":$SEQ,"channel":"$CHANNEL","published_at":"$PUBLISHED_AT","ed25519_pubkey_hex":"$PUB_HEX","sha256sums_sig_hex":"$SIG_HEX","sha256sums_url":"${BASE_URL%/download}/SHA256SUMS","sig_url":"${BASE_URL%/download}/SHA256SUMS.sig","manifest_sig_url":"${BASE_URL%/download}/manifest.sig","platforms":{$PLATFORMS_JSON}}
EOF

openssl pkeyutl -sign -inkey "$KEY_PEM" -rawin -in "$DIR/manifest.json" -out "$DIR/manifest.json.sig"

# Verify both signatures immediately before reporting success.
openssl pkeyutl -verify -pubin -inkey "$PUB_PEM" -rawin -in "$DIR/SHA256SUMS" -sigfile "$DIR/SHA256SUMS.sig" >/dev/null
openssl pkeyutl -verify -pubin -inkey "$PUB_PEM" -rawin -in "$DIR/manifest.json" -sigfile "$DIR/manifest.json.sig" >/dev/null
echo "sign_release.sh: signed version=$VERSION seq=$SEQ channel=$CHANNEL pubkey=$PUB_HEX"
