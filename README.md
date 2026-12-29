# Darkmatter

A pure ISO C11 and WebAssembly 1:1 port of the Antigravity IDE, built with zero npm, zero idle heap allocations, and zero idle timers. It runs locally or connects to remote devbox hosts over strict TLS with E2EE Brave-style sync, QR device enrollment, a STOMP Web and devbox-owned streaming integrated browser, 24 Antigravity tools, and 120 live holyWisp MCP tools.

Live instance: **https://kali.best/** (private WireGuard/LAN secondary: `https://cantseegravity.int.eli.gift/`)

## Quickstart

**Install the native binary** (Linux and macOS; no Node.js or npm required). The installer fetches the archive from the latest GitHub release, verifies it against `SHA256SUMS`, installs `~/.cantseegravity/bin/cantseegravity`, and writes a POSIX `sh` shim at `~/.local/bin/cantseegravity`:

```sh
curl -fsSL https://raw.githubusercontent.com/Fracital/Darkmatter/main/install.sh | sh
```

**Manual install** (Linux x64 shown; `linux-arm64`, `macos-x64`, and `macos-arm64` follow the same pattern):

```sh
cd "$(mktemp -d)"
base=https://github.com/Fracital/Darkmatter/releases/latest/download
curl -fsSLO "$base/cantseegravity-linux-x64.tar.gz" -O "$base/SHA256SUMS"
grep ' cantseegravity-linux-x64.tar.gz$' SHA256SUMS | sha256sum -c -
tar xzf cantseegravity-linux-x64.tar.gz
install -Dm0755 cantseegravity-linux-x64/cantseegravity ~/.local/bin/cantseegravity
```

**Build from source** (CMake 3.20+, Ninja, GCC 12+ or Clang, Zig 0.16.0 for WASM):

```sh
make build      # Native C11 libraries and test binaries -> build/
make release    # Optimized -O3 -DNDEBUG build -> cmake-build-release/
make wasm       # Freestanding wasm32-wasi reactor -> dist/web/cantseegravity.wasm
make test       # CTest suites, WASM tests, glyph and glass token checks
make lint       # Strict C11 (-Wall -Wextra -Werror -Wpedantic) and prose hygiene check
```

## Architecture

| Subsystem | Path | Summary |
| --- | --- | --- |
| IDE core and arena | `src/ide/` | Lazy arena allocator, geometry registry, family icons, multi-monitor IPC (`agy-multimonitor:*`), zero idle allocs/timers |
| UIKit and VDOM | `src/web/`, `src/uikit/` | Arena-backed HTML-to-C virtual DOM, binary patch diff engine, 43 C-vs-JS parity surfaces, freestanding `wasm32-wasi` entry |
| Transport (`CSG1`) | `src/net/` | Unified `CSG_SOCK_MEM`, `CSG_SOCK_UDP` (SACK, retransmit, flow control), and `CSG_SOCK_WEB` (WebTransport/WebRTC/WebSocket) |
| Orchestrator and MCP | `src/orchestrator/` | Standalone C11 daemon (`csg_orch_daemon.c`), 24 Antigravity tools, native POSIX stdio bridge to 120 `holywisp-mcp` tools |
| E2EE Sync and QR Trust | `src/sync/`, `src/qr/`, `svc/sync/` | Brave-style 25-word BIP39 sync chain, ChaCha20-Poly1305 E2EE, C11 QR encoder, `libhw_agy_sync.so` edge module (`__Host-csg_device` HttpOnly cookie, zero query tokens) |
| Integrated Browser | `web/ui/browser/` | `stomp-web` mode over `wss://wisp.baby/` (`Controller` / `holywisp.mjs`) and `devbox-remote` streaming (`GET /api/browser/stream`, `POST /api/browser/input`, `POST /api/browser/lease`) |
| Shell and Assets | `web/ui/shell/`, `web/ui/assets/` | First-byte SSR shell, 1:1 frosted glass tokens, 7,577-key i18n bundle, WebGL threads wallpaper, holiday snow/frost engine, PWA manifest and service worker |

## CI targets

`.github/workflows/build.yml` and `.holywisp-ci.json` build, test, and checksum all six release targets with zero `npm`:

| Target | Toolchain / Runner | Artifact |
| --- | --- | --- |
| `linux-x64` | CMake + Ninja (`ubuntu-latest`) | `cantseegravity-linux-x64.tar.gz` |
| `linux-arm64` | Zig 0.16.0 (`aarch64-linux-gnu`) | `cantseegravity-linux-arm64.tar.gz` |
| `windows-x64` | Zig 0.16.0 (`x86_64-windows-gnu`) | `cantseegravity-windows-x64.zip` |
| `macos-x64` | CMake + Ninja (`macos-13`) | `cantseegravity-macos-x64.tar.gz` |
| `macos-arm64` | CMake + Ninja (`macos-14`) | `cantseegravity-macos-arm64.tar.gz` |
| `web-wasm` | Zig 0.16.0 (`wasm32-wasi`) | `cantseegravity-web-wasm.tar.gz` |

Every release publishes a `SHA256SUMS` file covering all target archives and `docs/protocol/wire-protocol.md`.
