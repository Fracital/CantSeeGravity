#!/usr/bin/env bash
set -euo pipefail

OUT_DIR="${1:-dist/release}"
mkdir -p "$OUT_DIR"

make release
make wasm

# Guard: shipped production HTML must never contain the dev HMR client
if grep -qE '__hmr|data-csg-hmr-client|hmr_probe' dist/web/index.html; then
  echo "[release] FAIL: dev HMR client leaked into dist/web/index.html" >&2
  exit 1
fi

# Include wire protocol spec in the release bundle
cp docs/protocol/wire-protocol.md "$OUT_DIR/wire-protocol.md"
tar -czf "$OUT_DIR/cantseegravity-web-wasm.tar.gz" -C dist/web .
(cd "$OUT_DIR" && sha256sum cantseegravity-web-wasm.tar.gz wire-protocol.md > SHA256SUMS)
echo "[release] packaged $OUT_DIR/cantseegravity-web-wasm.tar.gz + wire-protocol.md"
cat "$OUT_DIR/SHA256SUMS"
