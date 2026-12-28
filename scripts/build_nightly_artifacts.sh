#!/usr/bin/env bash
set -euo pipefail

# Build real 5-target C11 nightly artifacts for CantSeeGravity with zig cc
# and optionally publish them to edge:/var/www/cantseegravity/releases/nightly/.

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

ZIG_BIN="${ZIG_BIN:-/home/dev/.local/bin/zig}"
OUT_DIR="${OUT_DIR:-$ROOT_DIR/dist/nightly}"
STAGE_DIR="$ROOT_DIR/build/nightly-stage"
PUBLISH=0
EDGE_HOST="${EDGE_HOST:-edge}"
EDGE_WEB_ROOT="${EDGE_WEB_ROOT:-/var/www/cantseegravity}"

for arg in "$@"; do
  case "$arg" in
    --publish) PUBLISH=1 ;;
    --help|-h)
      echo "Usage: bash scripts/build_nightly_artifacts.sh [--publish]"
      exit 0
      ;;
    *)
      echo "build_nightly_artifacts: unknown option '$arg'" >&2
      exit 2
      ;;
  esac
done

[ -x "$ZIG_BIN" ] || { echo "build_nightly_artifacts: missing zig at $ZIG_BIN" >&2; exit 1; }

export ZIG_LOCAL_CACHE_DIR="$ROOT_DIR/build/zig-cache/local"
export ZIG_GLOBAL_CACHE_DIR="$ROOT_DIR/build/zig-cache/global"
mkdir -p "$ZIG_LOCAL_CACHE_DIR" "$ZIG_GLOBAL_CACHE_DIR" "$OUT_DIR"
rm -rf "$STAGE_DIR"
mkdir -p "$STAGE_DIR"
rm -f "$OUT_DIR"/cantseegravity-*.tar.gz "$OUT_DIR"/cantseegravity-*.zip "$OUT_DIR/SHA256SUMS" "$OUT_DIR/VERSION"

SHORT_SHA="$(git rev-parse --short HEAD 2>/dev/null || echo unknown)"
UTC_TS="$(date -u +%Y%m%dT%H%M%SZ)"
VERSION="nightly-${SHORT_SHA}-${UTC_TS}"

CSG_IDE_SOURCES=(
  src/ide/csg_arena.c
  src/ide/csg_family_icons.c
  src/ide/csg_geometry.c
  src/ide/csg_ide.c
  src/ide/csg_multimonitor.c
  src/ui/csg_theme.c
  src/ui/csg_settings.c
  src/render/csg_render.c
  src/render/csg_painter.c
  src/render/csg_krunk_frontend.c
  src/snow/csg_snow.c
  src/sync/csg_sync.c
)
if [ -f src/uikit/shell/csg_shell_desc.c ]; then
  CSG_IDE_SOURCES+=(src/uikit/shell/csg_shell_desc.c)
fi

COMMON_FLAGS=(-std=c11 -O2 -Wall -Wextra -Werror -Wpedantic -Isrc)

build_unix_target() {
  local name="$1"
  local zig_target="$2"
  shift 2
  local extra_flags=("$@")
  local tdir="$STAGE_DIR/cantseegravity-$name"
  mkdir -p "$tdir"
  local out_bin="$tdir/cantseegravity"
  echo "[nightly] building $name ($zig_target)"
  "$ZIG_BIN" cc -target "$zig_target" "${COMMON_FLAGS[@]}" "${extra_flags[@]}" \
    src/app/csg_main.c src/app/csg_boot_snapshot.c "${CSG_IDE_SOURCES[@]}" \
    -lm -lpthread -o "$out_bin"
  chmod 755 "$out_bin"
  file "$out_bin"
  tar -czf "$OUT_DIR/cantseegravity-$name.tar.gz" -C "$STAGE_DIR" "cantseegravity-$name"
}

build_windows_target() {
  local name="$1"
  local zig_target="$2"
  local tdir="$STAGE_DIR/cantseegravity-$name"
  mkdir -p "$tdir"
  local out_bin="$tdir/cantseegravity.exe"
  echo "[nightly] building $name ($zig_target)"
  "$ZIG_BIN" cc -target "$zig_target" "${COMMON_FLAGS[@]}" \
    src/app/csg_main.c "${CSG_IDE_SOURCES[@]}" \
    -o "$out_bin"
  file "$out_bin"
  if command -v zip >/dev/null 2>&1; then
    (cd "$STAGE_DIR" && zip -q -r "$OUT_DIR/cantseegravity-$name.zip" "cantseegravity-$name")
  else
    python3 - "$STAGE_DIR" "$OUT_DIR/cantseegravity-$name.zip" "cantseegravity-$name" <<'PY'
import os, sys, zipfile
stage_dir, zip_path, folder = sys.argv[1], sys.argv[2], sys.argv[3]
src_dir = os.path.join(stage_dir, folder)
with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as zf:
    for root, _, files in os.walk(src_dir):
        for fn in files:
            full = os.path.join(root, fn)
            rel = os.path.relpath(full, stage_dir)
            zf.write(full, rel)
PY
  fi
}

build_unix_target "linux-x64" "x86_64-linux-musl" -static
build_unix_target "linux-arm64" "aarch64-linux-musl" -static
build_unix_target "macos-x64" "x86_64-macos" -D_DARWIN_C_SOURCE
build_unix_target "macos-arm64" "aarch64-macos" -D_DARWIN_C_SOURCE
build_windows_target "windows-x64" "x86_64-windows-gnu"

printf '%s\n' "$VERSION" > "$OUT_DIR/VERSION"
(
  cd "$OUT_DIR"
  sha256sum cantseegravity-*.tar.gz cantseegravity-*.zip | sort -k2 > SHA256SUMS
)

echo "[nightly] version=$VERSION"
cat "$OUT_DIR/SHA256SUMS"

if [ "$PUBLISH" = "1" ]; then
  echo "[nightly] publishing to $EDGE_HOST:$EDGE_WEB_ROOT/releases/nightly/"
  ssh "$EDGE_HOST" "mkdir -p '$EDGE_WEB_ROOT/releases/nightly'"
  for f in "$OUT_DIR"/cantseegravity-*.tar.gz "$OUT_DIR"/cantseegravity-*.zip "$OUT_DIR/SHA256SUMS" "$OUT_DIR/VERSION"; do
    base="$(basename "$f")"
    scp -q "$f" "$EDGE_HOST:$EDGE_WEB_ROOT/releases/nightly/.${base}.tmp"
    ssh "$EDGE_HOST" "mv -f '$EDGE_WEB_ROOT/releases/nightly/.${base}.tmp' '$EDGE_WEB_ROOT/releases/nightly/${base}'"
  done
  scp -q "$ROOT_DIR/install.sh" "$EDGE_HOST:$EDGE_WEB_ROOT/.install.sh.tmp"
  ssh "$EDGE_HOST" "chmod 755 '$EDGE_WEB_ROOT/.install.sh.tmp' && mv -f '$EDGE_WEB_ROOT/.install.sh.tmp' '$EDGE_WEB_ROOT/install.sh'"
  echo "[nightly] published install.sh and nightly artifacts to $EDGE_HOST:$EDGE_WEB_ROOT/"
fi
