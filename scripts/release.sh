#!/usr/bin/env bash
set -euo pipefail

OUT_DIR="${1:-dist/release}"
mkdir -p "$OUT_DIR"

make release
make wasm

tar -czf "$OUT_DIR/cantseegravity-web-wasm.tar.gz" -C dist/web .
(cd "$OUT_DIR" && sha256sum cantseegravity-web-wasm.tar.gz > SHA256SUMS)
echo "[release] packaged $OUT_DIR/cantseegravity-web-wasm.tar.gz"
