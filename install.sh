#!/bin/sh
# Pure POSIX installer for the native C11 Darkmatter binary (Linux / macOS / WSL).
# Requires no Node.js, no npm, and no JavaScript runtime.
# Usage:
#   curl -fsSL https://raw.githubusercontent.com/Fracital/Darkmatter/main/install.sh | sh
set -eu

PROG="darkmatter install"
REPO_SLUG="${DARKMATTER_REPO_SLUG:-${CANTSEEGRAVITY_REPO_SLUG:-Fracital/Darkmatter}}"
DEFAULT_RELEASE_URL="https://api.kali.best/v1/updates"
PINNED_PUBKEY_B64="MCowBQYDK2VwAyEAOlYogAcR2yeoosMY7pCvdhQpg205Eyps6lG9DGH1F58="
PINNED_PUBKEY_HEX="3a5628800711db27a8a2c318ee90af761429836d39132a6cea51bd0c61f5179f"
INSTALL_SCRIPT_URL="${DARKMATTER_INSTALL_SCRIPT_URL:-${CANTSEEGRAVITY_INSTALL_SCRIPT_URL:-https://raw.githubusercontent.com/Fracital/Darkmatter/main/install.sh}}"
RELEASE_URL_EXPLICIT="${DARKMATTER_RELEASE_URL:-${CANTSEEGRAVITY_RELEASE_URL:-}}"
RELEASE_BASE="${DARKMATTER_GITHUB_RELEASE_BASE:-${CANTSEEGRAVITY_GITHUB_RELEASE_BASE:-}}"
RELEASE_TAG="${DARKMATTER_RELEASE_TAG:-${CANTSEEGRAVITY_RELEASE_TAG:-latest}}"
PREFIX_DIR="${DARKMATTER_PREFIX:-${CANTSEEGRAVITY_PREFIX:-${PREFIX:-$HOME/.local}}}"
HOME_DIR="${DARKMATTER_HOME:-${CANTSEEGRAVITY_HOME:-$HOME/.cantseegravity}}"
BIN_DIR="${DARKMATTER_BIN_DIR:-${CANTSEEGRAVITY_BIN_DIR:-$PREFIX_DIR/bin}}"
BIN_DIR_EXPLICIT=0
if [ -n "${DARKMATTER_BIN_DIR:-${CANTSEEGRAVITY_BIN_DIR:-}}" ]; then
  BIN_DIR_EXPLICIT=1
fi
SOURCE_DIR=""

usage() {
  cat <<'EOF'
Darkmatter native C11 installer (Linux, macOS, WSL). No Node.js needed.

Usage:
  sh install.sh [--prefix DIR] [--home DIR] [--bin-dir DIR] [--release-url URL]
                [--repo OWNER/REPO] [--release-base URL] [--release-tag TAG]
                [--source DIR] [--help]

Environment variables (DARKMATTER_* preferred, CANTSEEGRAVITY_* supported):
  DARKMATTER_INSTALL_SCRIPT_URL, DARKMATTER_RELEASE_URL, DARKMATTER_REPO_SLUG,
  DARKMATTER_GITHUB_RELEASE_BASE, DARKMATTER_RELEASE_TAG, DARKMATTER_PREFIX,
  DARKMATTER_HOME, DARKMATTER_BIN_DIR, DARKMATTER_NO_AUTO_UPDATE

Installs the native nightly binary to HOME_DIR/bin/cantseegravity (default
~/.cantseegravity/bin/cantseegravity) and a POSIX sh launcher shim at
PREFIX/bin/cantseegravity (default ~/.local/bin/cantseegravity) with
`cantseegravity update` and background nightly auto-update checks.
Verifies every downloaded archive against SHA256SUMS before modifying disk.
EOF
}

die() {
  echo "$PROG: $*" >&2
  exit 1
}

while [ "$#" -gt 0 ]; do
  case "$1" in
    --prefix)
      [ "$#" -ge 2 ] || { echo "$PROG: --prefix requires a path" >&2; exit 2; }
      PREFIX_DIR="$2"
      if [ "$BIN_DIR_EXPLICIT" = "0" ]; then
        BIN_DIR="$PREFIX_DIR/bin"
      fi
      shift 2
      ;;
    --home)
      [ "$#" -ge 2 ] || { echo "$PROG: --home requires a path" >&2; exit 2; }
      HOME_DIR="$2"
      shift 2
      ;;
    --bin-dir)
      [ "$#" -ge 2 ] || { echo "$PROG: --bin-dir requires a path" >&2; exit 2; }
      BIN_DIR="$2"
      BIN_DIR_EXPLICIT=1
      shift 2
      ;;
    --repo)
      [ "$#" -ge 2 ] || { echo "$PROG: --repo requires OWNER/REPO" >&2; exit 2; }
      REPO_SLUG="$2"
      DEFAULT_RELEASE_URL="https://github.com/${REPO_SLUG}/releases/latest/download"
      shift 2
      ;;
    --release-url)
      [ "$#" -ge 2 ] || { echo "$PROG: --release-url requires a URL" >&2; exit 2; }
      RELEASE_URL_EXPLICIT="$2"
      shift 2
      ;;
    --release-base)
      [ "$#" -ge 2 ] || { echo "$PROG: --release-base requires a URL" >&2; exit 2; }
      RELEASE_BASE="$2"
      shift 2
      ;;
    --release-tag)
      [ "$#" -ge 2 ] || { echo "$PROG: --release-tag requires a tag" >&2; exit 2; }
      RELEASE_TAG="$2"
      shift 2
      ;;
    --source)
      [ "$#" -ge 2 ] || { echo "$PROG: --source requires a directory" >&2; exit 2; }
      SOURCE_DIR="$2"
      shift 2
      ;;
    --help|-h)
      usage
      exit 0
      ;;
    *)
      echo "$PROG: unknown option '$1'" >&2
      usage >&2
      exit 2
      ;;
  esac
done

detect_target() {
  os_raw="$(uname -s)"
  arch_raw="$(uname -m)"
  case "$os_raw" in
    Linux) os_name="linux" ;;
    Darwin) os_name="macos" ;;
    MINGW*|MSYS*|CYGWIN*)
      win_base="${RELEASE_BASE:-https://github.com}"
      die "on Windows download cantseegravity-windows-x64.zip from ${win_base%/}/$REPO_SLUG/releases/latest"
      ;;
    *) die "unsupported OS '$os_raw'" ;;
  esac
  case "$arch_raw" in
    x86_64|amd64) arch_name="x64" ;;
    aarch64|arm64) arch_name="arm64" ;;
    *) die "unsupported architecture '$arch_raw'" ;;
  esac
  printf '%s-%s\n' "$os_name" "$arch_name"
}

fetch_file() {
  url="$1"
  out="$2"
  case "$url" in
    file://*)
      src="${url#file://}"
      [ -f "$src" ] || return 1
      cp "$src" "$out"
      return $?
      ;;
  esac
  if command -v curl >/dev/null 2>&1; then
    curl -fsSL "$url" -o "$out"
  elif command -v wget >/dev/null 2>&1; then
    wget -qO "$out" "$url"
  else
    die "curl or wget is required to download $url"
  fi
}

find_archive_binary() {
  archive="$1"
  target="$2"
  tar -tzf "$archive" 2>/dev/null | awk -v target="$target" '
    {
      raw = $0
      sub(/\r$/, "", raw)
      if (raw == "" || raw ~ /\/$/) next
      norm = raw
      sub(/^\.\//, "", norm)
      if (norm ~ /^\// || norm ~ /(^|\/)\.\.(\/|$)/) next
      if (norm == "cantseegravity-" target "/cantseegravity") {
        best1 = raw
      } else if (norm == "cantseegravity") {
        if (best2 == "") best2 = raw
      } else if (norm ~ /(^|\/)cantseegravity$/) {
        if (best3 == "") best3 = raw
      }
    }
    END {
      if (best1 != "") print best1
      else if (best2 != "") print best2
      else if (best3 != "") print best3
    }
  '
}

sha256_file() {
  file="$1"
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$file" | awk '{print tolower($1)}'
  elif command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$file" | awk '{print tolower($1)}'
  elif command -v openssl >/dev/null 2>&1; then
    openssl dgst -sha256 "$file" | awk '{print tolower($NF)}'
  else
    die "sha256sum, shasum, or openssl is required to verify downloads"
  fi
}

sh_quote() {
  printf '%s' "$1" | sed "s/'/'\\\\''/g"
}

magic_kind() {
  [ -f "$1" ] || { echo other; return 0; }
  m="$(od -An -tx1 -N4 "$1" 2>/dev/null | tr -d ' \n')"
  case "$m" in
    7f454c46) echo elf ;;
    cffaedfe|cafebabe|feedfacf) echo macho ;;
    *) echo other ;;
  esac
}

TARGET="$(detect_target)"
TMP_DIR="$(mktemp -d "${TMPDIR:-/tmp}/cantseegravity-install.XXXXXX")"
cleanup() {
  rm -rf "$TMP_DIR"
}
trap cleanup EXIT
trap 'cleanup; exit 130' INT
trap 'cleanup; exit 143' TERM

NATIVE_DIR="$HOME_DIR/bin"
NATIVE_BIN="$NATIVE_DIR/cantseegravity"
STAGED_BIN="$TMP_DIR/cantseegravity"
ASSET_DESC=""

if [ -n "$SOURCE_DIR" ]; then
  FOUND=""
  for cand in \
    "$SOURCE_DIR/cantseegravity" \
    "$SOURCE_DIR/cmake-build-release/cantseegravity" \
    "$SOURCE_DIR/build/cantseegravity"
  do
    if [ -f "$cand" ]; then
      FOUND="$cand"
      break
    fi
  done
  [ -n "$FOUND" ] || die "no native binary found in '$SOURCE_DIR'"
  cp "$FOUND" "$STAGED_BIN"
  chmod 755 "$STAGED_BIN"
  ASSET_DESC="$FOUND"
else
  if [ -n "$RELEASE_URL_EXPLICIT" ]; then
    RELEASE_URL="${RELEASE_URL_EXPLICIT%/}"
  elif [ -n "$RELEASE_BASE" ]; then
    BASE_TRIMMED="${RELEASE_BASE%/}"
    if [ "$RELEASE_TAG" = "latest" ]; then
      RELEASE_URL="$BASE_TRIMMED/$REPO_SLUG/releases/latest/download"
    else
      RELEASE_URL="$BASE_TRIMMED/$REPO_SLUG/releases/download/$RELEASE_TAG"
    fi
  else
    RELEASE_URL="$DEFAULT_RELEASE_URL"
  fi
  VER_FILE="$TMP_DIR/VERSION"
  REMOTE_VERSION=""
  if fetch_file "$RELEASE_URL/VERSION" "$VER_FILE" 2>/dev/null; then
    REMOTE_VERSION="$(head -n 1 "$VER_FILE" | tr -d '\r\n')"
  fi
  SUMS_FILE="$TMP_DIR/SHA256SUMS"
  SIG_FILE="$TMP_DIR/SHA256SUMS.sig"
  MANIFEST_FILE="$TMP_DIR/manifest.json"
  echo "$PROG: fetching $RELEASE_URL/SHA256SUMS"
  fetch_file "$RELEASE_URL/SHA256SUMS" "$SUMS_FILE" ||
    die "could not download $RELEASE_URL/SHA256SUMS. Nothing was installed or changed."

  # Fail-closed Ed25519 signature verification against pinned release key (MITM-proof).
  if [ "${DARKMATTER_ALLOW_UNSIGNED:-0}" != "1" ]; then
    command -v openssl >/dev/null 2>&1 ||
      die "openssl is required to verify Ed25519 release signatures. Nothing was installed or changed."
    echo "$PROG: fetching $RELEASE_URL/SHA256SUMS.sig"
    fetch_file "$RELEASE_URL/SHA256SUMS.sig" "$SIG_FILE" ||
      die "could not download $RELEASE_URL/SHA256SUMS.sig (fail-closed). Nothing was installed or changed."
    PINNED_PUB_PEM="$TMP_DIR/release_ed25519.pub.pem"
    printf '%s\n%s\n%s\n' "-----BEGIN PUBLIC KEY-----" "$PINNED_PUBKEY_B64" "-----END PUBLIC KEY-----" > "$PINNED_PUB_PEM"
    openssl pkeyutl -verify -pubin -inkey "$PINNED_PUB_PEM" -rawin -in "$SUMS_FILE" -sigfile "$SIG_FILE" >/dev/null 2>&1 ||
      die "Ed25519 signature verification FAILED for SHA256SUMS (key $PINNED_PUBKEY_HEX). Possible MITM or tampered release. Nothing was installed or changed."
    echo "$PROG: verified Ed25519 signature ($PINNED_PUBKEY_HEX)"

    # Anti-downgrade sequence check when manifest.json is available.
    if fetch_file "$RELEASE_URL/manifest" "$MANIFEST_FILE" 2>/dev/null || fetch_file "$RELEASE_URL/manifest.json" "$MANIFEST_FILE" 2>/dev/null; then
      REMOTE_SEQ="$(sed -n 's/.*"seq":[[:space:]]*\([0-9][0-9]*\).*/\1/p' "$MANIFEST_FILE" | head -n 1)"
      LOCAL_SEQ=0
      [ -f "$HOME_DIR/.release_seq" ] && LOCAL_SEQ="$(head -n 1 "$HOME_DIR/.release_seq" | tr -cd '0-9')"
      LOCAL_SEQ="${LOCAL_SEQ:-0}"
      if [ -n "$REMOTE_SEQ" ] && [ "$REMOTE_SEQ" -lt "$LOCAL_SEQ" ]; then
        die "downgrade rejected (remote seq $REMOTE_SEQ < installed seq $LOCAL_SEQ). Nothing was installed or changed."
      fi
    fi
  fi

  ASSET_NAME="cantseegravity-$TARGET.tar.gz"
  ASSET_LINE="$(awk -v name="$ASSET_NAME" '
    {
      sub(/\r$/, "")
      if ($0 ~ /^[[:space:]]*$/ || $0 ~ /^[[:space:]]*#/) next
      f = $2
      sub(/^\*/, "", f)
      sub(/^\.\//, "", f)
      if (f == name) { print; exit }
    }
  ' "$SUMS_FILE")"
  [ -n "$ASSET_LINE" ] ||
    die "$RELEASE_URL/SHA256SUMS lists no $ASSET_NAME. Nothing was installed or changed."

  EXPECTED_SHA="$(printf '%s\n' "$ASSET_LINE" | awk '{print tolower($1)}')"
  if ! printf '%s\n' "$EXPECTED_SHA" | awk '/^[0-9a-f]{64}$/ { ok = 1 } END { exit(ok ? 0 : 1) }'; then
    die "invalid SHA-256 entry for $ASSET_NAME in SHA256SUMS. Nothing was installed or changed."
  fi

  ARCHIVE_FILE="$TMP_DIR/$ASSET_NAME"
  echo "$PROG: downloading $ASSET_NAME ($TARGET)"
  fetch_file "$RELEASE_URL/download/$ASSET_NAME" "$ARCHIVE_FILE" 2>/dev/null ||
    fetch_file "$RELEASE_URL/$ASSET_NAME" "$ARCHIVE_FILE" ||
    die "could not download $ASSET_NAME from $RELEASE_URL. Nothing was installed or changed."

  ACTUAL_SHA="$(sha256_file "$ARCHIVE_FILE")"
  [ "$ACTUAL_SHA" = "$EXPECTED_SHA" ] ||
    die "SHA-256 mismatch for $ASSET_NAME (expected $EXPECTED_SHA, got $ACTUAL_SHA). Nothing was installed or changed."
  echo "$PROG: verified sha256 $ACTUAL_SHA"

  EXTRACT_DIR="$TMP_DIR/extract"
  mkdir -p "$EXTRACT_DIR"
  ENTRY="$(find_archive_binary "$ARCHIVE_FILE" "$TARGET")"
  [ -n "$ENTRY" ] || die "archive $ASSET_NAME contains no cantseegravity binary. Nothing was installed or changed."

  tar -xzf "$ARCHIVE_FILE" -C "$EXTRACT_DIR" "$ENTRY" ||
    die "failed to extract '$ENTRY' from $ASSET_NAME. Nothing was installed or changed."
  EXTRACTED_BIN="$EXTRACT_DIR/${ENTRY#./}"
  [ -f "$EXTRACTED_BIN" ] || die "extracted member '$ENTRY' is not a regular file. Nothing was installed or changed."
  cp "$EXTRACTED_BIN" "$STAGED_BIN"
  chmod 755 "$STAGED_BIN"
  ASSET_DESC="$ASSET_NAME ($ENTRY)"
fi

[ "$(magic_kind "$STAGED_BIN")" != "other" ] ||
  die "$ASSET_DESC is not a native ELF or Mach-O executable. Nothing was installed or changed."

mkdir -p "$NATIVE_DIR" "$BIN_DIR"
chmod 700 "$HOME_DIR" 2>/dev/null || true

TMP_INSTALL="$NATIVE_DIR/.cantseegravity.tmp.$$"
cp "$STAGED_BIN" "$TMP_INSTALL"
chmod 755 "$TMP_INSTALL"
mv "$TMP_INSTALL" "$NATIVE_BIN"
if [ -n "${REMOTE_VERSION:-}" ]; then
  printf '%s\n' "$REMOTE_VERSION" > "$HOME_DIR/VERSION"
elif [ ! -f "$HOME_DIR/VERSION" ]; then
  printf 'local\n' > "$HOME_DIR/VERSION"
fi
if [ -n "${REMOTE_SEQ:-}" ]; then
  printf '%s\n' "$REMOTE_SEQ" > "$HOME_DIR/.release_seq"
fi

HOME_Q="$(sh_quote "$HOME_DIR")"
BIN_Q="$(sh_quote "$BIN_DIR")"
NATIVE_Q="$(sh_quote "$NATIVE_BIN")"
REL_Q="$(sh_quote "${RELEASE_URL:-$DEFAULT_RELEASE_URL}")"
SCRIPT_Q="$(sh_quote "$INSTALL_SCRIPT_URL")"

SHIM_PATH="$BIN_DIR/cantseegravity"
if [ -e "$SHIM_PATH" ] || [ -L "$SHIM_PATH" ]; then
  if ! ( [ -f "$SHIM_PATH" ] && [ ! -L "$SHIM_PATH" ] && grep -Fqs "exec '$NATIVE_Q'" "$SHIM_PATH" 2>/dev/null ); then
    BAK_PATH="${SHIM_PATH}.bak-$(date -u +%Y%m%d%H%M%S)"
    mv "$SHIM_PATH" "$BAK_PATH"
    echo "$PROG: backed up existing $SHIM_PATH to $BAK_PATH"
  fi
fi

TMP_SHIM="$SHIM_PATH.tmp.$$"
{
  printf '#!/bin/sh\n'
  printf "if [ -z \"\${DARKMATTER_HOME:-}\" ]; then DARKMATTER_HOME=\"\${CANTSEEGRAVITY_HOME:-%s}\"; fi\n" "$HOME_Q"
  printf "if [ -z \"\${DARKMATTER_BIN_DIR:-}\" ]; then DARKMATTER_BIN_DIR=\"\${CANTSEEGRAVITY_BIN_DIR:-%s}\"; fi\n" "$BIN_Q"
  printf "if [ -z \"\${DARKMATTER_RELEASE_URL:-}\" ]; then DARKMATTER_RELEASE_URL=\"\${CANTSEEGRAVITY_RELEASE_URL:-%s}\"; fi\n" "$REL_Q"
  printf "if [ -z \"\${DARKMATTER_INSTALL_SCRIPT_URL:-}\" ]; then DARKMATTER_INSTALL_SCRIPT_URL=\"\${CANTSEEGRAVITY_INSTALL_SCRIPT_URL:-%s}\"; fi\n" "$SCRIPT_Q"
  printf 'CANTSEEGRAVITY_HOME="$DARKMATTER_HOME"\n'
  printf 'CANTSEEGRAVITY_BIN_DIR="$DARKMATTER_BIN_DIR"\n'
  printf 'CANTSEEGRAVITY_RELEASE_URL="$DARKMATTER_RELEASE_URL"\n'
  printf 'CANTSEEGRAVITY_INSTALL_SCRIPT_URL="$DARKMATTER_INSTALL_SCRIPT_URL"\n'
  printf 'export DARKMATTER_HOME DARKMATTER_BIN_DIR DARKMATTER_RELEASE_URL DARKMATTER_INSTALL_SCRIPT_URL CANTSEEGRAVITY_HOME CANTSEEGRAVITY_BIN_DIR CANTSEEGRAVITY_RELEASE_URL CANTSEEGRAVITY_INSTALL_SCRIPT_URL\n'
  cat <<'SHIM_EOF'
dm_do_update() {
  force=0
  if [ "${1:-}" = "--force" ]; then force=1; fi
  local_ver=""
  [ -f "$DARKMATTER_HOME/VERSION" ] && local_ver="$(head -n 1 "$DARKMATTER_HOME/VERSION" | tr -d '\r\n')"
  remote_ver="$(curl -fsSL "$DARKMATTER_RELEASE_URL/VERSION" 2>/dev/null | head -n 1 | tr -d '\r\n')" || remote_ver=""
  if [ "$force" = "0" ] && [ -n "$remote_ver" ] && [ "$remote_ver" = "$local_ver" ]; then
    echo "darkmatter: already up to date ($local_ver)"
    return 0
  fi
  echo "darkmatter: updating ${local_ver:-unknown} -> ${remote_ver:-nightly}"
  curl -fsSL "$DARKMATTER_INSTALL_SCRIPT_URL" | \
    DARKMATTER_HOME="$DARKMATTER_HOME" \
    DARKMATTER_BIN_DIR="$DARKMATTER_BIN_DIR" \
    DARKMATTER_RELEASE_URL="$DARKMATTER_RELEASE_URL" \
    sh
}
case "${1:-}" in
  update|--update)
    shift || true
    dm_do_update "${1:-}"
    exit $?
    ;;
esac
case "${1:-}" in
  --version|-V|--health|--help|-h) ;;
  *)
    if [ "${DARKMATTER_NO_AUTO_UPDATE:-${CANTSEEGRAVITY_NO_AUTO_UPDATE:-0}}" != "1" ] && command -v curl >/dev/null 2>&1; then
      now="$(date +%s 2>/dev/null || echo 0)"
      last=0
      [ -f "$DARKMATTER_HOME/.last_update_check" ] && last="$(cat "$DARKMATTER_HOME/.last_update_check" 2>/dev/null || echo 0)"
      if [ "$((now - last))" -ge 3600 ]; then
        mkdir -p "$DARKMATTER_HOME" 2>/dev/null || true
        printf '%s\n' "$now" > "$DARKMATTER_HOME/.last_update_check" 2>/dev/null || true
        (
          local_ver=""
          [ -f "$DARKMATTER_HOME/VERSION" ] && local_ver="$(head -n 1 "$DARKMATTER_HOME/VERSION" | tr -d '\r\n')"
          remote_ver="$(curl -fsSL --max-time 3 "$DARKMATTER_RELEASE_URL/VERSION" 2>/dev/null | head -n 1 | tr -d '\r\n')" || exit 0
          if [ -n "$remote_ver" ] && [ "$remote_ver" != "$local_ver" ]; then
            dm_do_update >/dev/null 2>&1 || true
          fi
        ) &
      fi
    fi
    ;;
esac
SHIM_EOF
  printf "exec '%s' \"\$@\"\n" "$NATIVE_Q"
} > "$TMP_SHIM"
chmod 755 "$TMP_SHIM"
mv "$TMP_SHIM" "$SHIM_PATH"
ln -sf "$SHIM_PATH" "$BIN_DIR/darkmatter"

echo "$PROG: installed native binary to $NATIVE_BIN"
echo "$PROG: installed launcher shim to $SHIM_PATH"
echo "$PROG: linked $BIN_DIR/darkmatter -> $SHIM_PATH"
case ":${PATH:-}:" in
  *":$BIN_DIR:"*) ;;
  *)
    echo "$PROG: add $BIN_DIR to your PATH:"
    echo "  export PATH=\"$BIN_DIR:\$PATH\""
    ;;
esac
