# Unkernel investigation for cantseegravity web environment

## Summary

`pithings/unkernel` compiles a real Linux 7.x kernel to WebAssembly (`arch/wasm` with a real software MMU and page tables) paired with `kwemu`, a Zig-based CPU emulator with a runtime WebAssembly JIT tier that runs unmodified Linux user-space binaries in the browser or Node.js. It is already referenced as a target in `/home/dev/src/vibeos/src/nt/ntoskrnl.ts` (`VENDORED_UNKERNEL_VERSION = '0.3.0-261208-e33fa0c'`) and actively used in `/home/dev/src/xnu-metal-unkernel` (pinned to `pithings/unkernel` commit `c4a2fb0fa97190beef4cc0d6d470744658f125ec`).

## Source and pinned revisions

- Upstream repository: `https://github.com/pithings/unkernel` (Pooya Parsa / `pi0`)
- Local checkout reference (`xnu-metal-unkernel/scripts/setup.sh:7`): `c4a2fb0fa97190beef4cc0d6d470744658f125ec` (2026-11-28)
- `vibeos` target version (`src/nt/ntoskrnl.ts:40-42`): `0.3.0-261208-e33fa0c`, expecting `/unkernel/unkernel.wasm` and `/unkernel/web.mjs` (not yet staged in `/home/dev/src/vibeos/public/unkernel/`).

## License and compliance boundary

`unkernel` uses a split license model (verified in `/home/dev/src/xnu-metal-unkernel/THIRD_PARTY_NOTICES.md:33-49`):

- **GPL-2.0-or-later**: the Linux kernel WASM binary (`unkernel.wasm`) and the `kwemu` CPU emulator (`src/emu`, `src/a64`, JIT tier, and any patches to them).
- **MIT**: the TypeScript/JavaScript host SDK (`web.mjs`), web UI, and network stack (`NetStack`).

To keep `cantseegravity` MIT/permissive without copyleft contamination, `unkernel.wasm` and `kwemu.wasm` must remain separate WebAssembly modules loaded at runtime over shared memory and JS/WASM host imports, with complete corresponding source (upstream revision + patches + build script) published alongside the served `.wasm` artifacts.

## What it replaces

Inside the browser sandbox (`cantseegravity.int.eli.gift`), adopting `unkernel` replaces:

1. **Full-machine x86 hardware emulation (`v86`)** for Linux developer workloads (sub-second boot instead of BIOS + bootloader + full x86 emulation).
2. **User-space syscall shims and TS compatibility layers** (`src/nt/ntoskrnl.ts` TS NT shim and partial JS/WASI userland stubs) with real Linux `fork()`, `execve()`, `mmap()`, copy-on-write, POSIX signals, overlayfs, cgroups, and a real TCP/IP stack.
3. **Custom WASM ports of every CLI tool**: unmodified Debian (`apt`) and Fedora (`dnf`) `aarch64` or `riscv64` user-space binaries (`gcc`, `g++`, `cc`, `make`, `cmake`, `git`, `bash`) can run directly under `kwemu` once a rootfs image is mounted.

## How it is driven

Based on `xnu-metal-unkernel/host/kernel.mjs` and `vibeos/src/nt/unkernelBridge.ts`:

1. **Browser isolation headers**: requires `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: credentialless` (already configured on `cantseegravity.int.eli.gift`) so `SharedArrayBuffer` and `Atomics.wait` work in Web Workers.
2. **Module instantiation**: a dedicated Web Worker loads `unkernel.wasm` (kernel) and `kwemu.wasm` (user-mode CPU) sharing a single `WebAssembly.Memory({ shared: true })` instance.
3. **Scheduling**: uses WebAssembly JSPI (JavaScript Promise Integration) or Asyncify fibers to yield kernel idle/blocking I/O back to the browser event loop.
4. **Host callbacks**:
   - Console I/O: serial `print(text)` sink and `input()` byte queue wired to the terminal UI.
   - Block storage: synchronous OPFS `FileSystemSyncAccessHandle` (`read(u8, pos)`, `write(u8, pos)`) or streamed chunked disk image over HTTP range requests.
   - Networking: `NetStack` Ethernet frame bridge (`send(frame)` / `receiveFrame(frame)`) tunneled over the holyWisp `/wisp/` WebTransport/WebSocket endpoint already mounted on `cantseegravity.int.eli.gift`.

## Concrete integration steps

1. Stage `unkernel.wasm`, `kwemu.wasm`, and `web.mjs` (plus `SOURCE` and GPL-2.0 license notice) into `/var/cache/holywisp/vibeos/current/unkernel/` via the `vibeOS` build pipeline.
2. Build a compact Debian 13 (`aarch64` or `riscv64`) developer rootfs containing `gcc`, `g++`, `make`, `cmake`, `apt`, and `dnf`, served as a chunked read-only image with an OPFS writable overlay.
3. Connect `vibeos/src/nt/unkernelBridge.ts` to the holyWisp `/wisp/` transport on `cantseegravity.int.eli.gift` for outbound `apt`/`dnf` package fetches.
