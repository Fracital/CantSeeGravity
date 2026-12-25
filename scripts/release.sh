#!/usr/bin/env bash
set -euo pipefail

OUT_DIR="${1:-dist/release}"
mkdir -p "$OUT_DIR"

make release
make wasm

# Include verbatim UI clone surfaces and captured assets when present
if [ -d web/ui/assets ]; then
  mkdir -p dist/web/assets
  cp -r web/ui/assets/. dist/web/assets/
fi
if [ -d web/ui/shell ]; then
  cp -r web/ui/shell/. dist/web/
fi

# Include wire protocol spec in the release bundle
cp docs/protocol/wire-protocol.md "$OUT_DIR/wire-protocol.md"
tar -czf "$OUT_DIR/cantseegravity-web-wasm.tar.gz" -C dist/web .
(cd "$OUT_DIR" && sha256sum cantseegravity-web-wasm.tar.gz wire-protocol.md > SHA256SUMS)
echo "[release] packaged $OUT_DIR/cantseegravity-web-wasm.tar.gz + wire-protocol.md"
cat "$OUT_DIR/SHA256SUMS"
