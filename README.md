# CantSeeGravity

Native C11 IDE client and transport runtime modeled after the KrunkNative project family, with HTML-to-C virtual DOM bindings, WebAssembly output, and a unified UDP and web transport layer.

## Project layout

- `src/ide/`: C11 IDE core, lazy arena allocator, platform abstraction.
- `src/ui/`, `src/render/`, `src/snow/`: Theme tokens, zero-alloc render list, and snow shader/vertex packer.
- `src/net/`: Wire protocol (`CSG1`), socket abstraction (`CSG_SOCK_UDP`, `CSG_SOCK_MEM`, `CSG_SOCK_WEB`), and reliable UDP transport with SACK, retransmit, flow control, fragmentation, keepalive, and session resume.
- `src/web/`: Arena-backed HTML-to-C virtual DOM, binary patch diff engine, event router, zero-alloc idle path, and freestanding WASM entry point.
- `src/sync/`: Zero-alloc sync ring oplog and store interface.
- `web/`: Browser HTML, CSS, and WebAssembly DOM/transport runtime (`index.html`, `styles.css`, `csg_runtime.js`).
- `docs/protocol/`: Wire protocol specification ([wire-protocol.md](docs/protocol/wire-protocol.md)).
- `cmake/`: Pinned Zig 0.16.0 cross-compilation toolchain (`zig-toolchain.cmake`).
- `tests/`: Native C11 and Node.js WebAssembly test suites.

## Building

```sh
make build      # Configure and compile native libraries and C11 tests
make wasm       # Compile dist/web/cantseegravity.wasm via zig cc 0.16.0
make test       # Run CTest suites and Node.js WASM verification
make lint       # Strict C11 debug build plus prose hygiene check
```

## Transport modes

1. **Single-process mode**: `CSG_SOCK_MEM` wires the local UI and C core through bounded in-memory ring queues with zero syscalls.
2. **Split mode (native)**: `CSG_SOCK_UDP` runs the local UI process against a local or remote server process over non-blocking UDP.
3. **Split mode (web)**: `CSG_SOCK_WEB` carries identical `CSG1` wire frames over WebTransport datagrams/streams, WebRTC DataChannels, or RFC 6455 binary WebSocket frames.

## Cross-compilation and CI

`.holywisp-ci.json` configures holyWisp CI across Linux, Windows, macOS, WebAssembly, Android, and iOS targets using pinned Zig 0.16.0 and MinGW/Wine.
