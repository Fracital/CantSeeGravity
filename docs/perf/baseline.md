# CantSeeGravity Performance Baseline and Bottleneck Report

Recorded: 2026-12-25T04:51Z
Host: `devbox` (`Linux devbox 7.0.14-30-pve x86_64`), load average at capture: `15.36, 15.88, 17.00`
Reproducible commands:
1. C11 microbenchmark:
   `gcc -std=c11 -O2 -Wall -Wextra -Werror -Isrc src/perf/csg_perf_bench.c src/perf/csg_perf_providers.c build/libcsg_web.a build/libcsg_net.a build/libcsg_ide.a build/libcsg_providers.a build/libcsg_accounts.a -lm -o build/perf/csg_perf_bench && ./build/perf/csg_perf_bench`
2. Headless C11 UDP daemon + full-stack harness (WASM + OS UDP + HTTP + Headless Chrome CDP):
   `gcc -std=c11 -O2 -Wall -Wextra -Werror -Isrc src/perf/csg_perf_daemon.c build/libcsg_net.a build/libcsg_ide.a -lm -o build/perf/csg_perf_daemon && node tools/perf/headless_harness.mjs`
3. Core and UIKit regression checks:
   `./build/csg_test_ide_core && ./build/csg_test_mobile && ./build/csg_test_net && ./build/csg_test_web && ./build/csg_test_uikit_shell && ./build/csg_test_uikit_menus && node tests/test_wasm.mjs && node web/ui/assets/test_delivery.mjs`

---

## 1. Startup Time Breakdown

### C11 Core Initialization (native x86_64, `build/perf/csg_perf_bench`)

| Phase | Time (ms) | Notes |
| --- | ---: | --- |
| OS UDP socket open + bind (2 sockets) | 0.0316 | `csg_socket_open_udp` x 2 |
| Config, settings, and IDE core init | 0.0413 | `csg_settings_init_defaults` + `csg_ide_init_buffer` |
| Account store load (1 primary + 3 rotation) | 0.1661 | Dominated by `memset` of `sizeof(csg_account_store_t) = 427,040 B` |
| Provider table load (7 providers) + request headers | 0.0071 | `csg_provider_get` x 7 + `csg_build_request` (4 headers) |
| First VDOM mount + commit | 0.1677 | Dominated by `memset` of `sizeof(csg_vdom_t) = 556,088 B`; 97 ops, 1,742 B patch |
| **Total C11 Core Init** | **0.4138** | Zero heap allocations (`allocs=0`) |

### WASM Startup (`dist/web/cantseegravity.wasm`, `tools/perf/headless_harness.mjs`)

| Phase | Time (ms) | Notes |
| --- | ---: | --- |
| Read `cantseegravity.wasm` (1,041,302 B) | 0.393 | 95.5% of file (994,656 B) is unstripped DWARF debug info |
| `WebAssembly.compile` | 0.438 | Node.js V8 Liftoff |
| `WebAssembly.instantiate` | 0.135 | WASI reactor imports |
| `_initialize()` | 0.102 | Reactor startup |
| `csg_wasm_init(1829, 983)` | 0.902 | First VDOM mount (27 nodes, 1,752 B patch, 0 allocs) |
| `decodePatchStream` | 0.246 | 97 binary VDOM ops |
| **Total WASM Ready** | **2.216** | |

### End-to-End Startup Mapped to Antigravity Phases (`main.js:20696-20700`)

| Phase | Time (ms) | Source |
| --- | ---: | --- |
| `phaseElectronToLsMs` | 0.000 | Headless native daemon (no Electron shell) |
| `phaseLsProcessToInitMs` | 3.078 | Spawn `build/perf/csg_perf_daemon` to `READY` stdout line |
| `phaseLsInitMs` | 0.735 | CSG1 UDP `HELLO` -> `HELLO_ACK` over real loopback UDP |
| `phaseLsServingToIndexMs` | 6.702 | HTTP `GET /` TTFB (brotli) |
| `phaseIndexToHtmlMs` | 8.700 | Headless Chrome `responseEnd` |
| `phaseHtmlToDomReadyMs` | 802.500 | **BOTTLENECK**: blocked on `first-paint.3c7b780d.css` (`brTtfbMs=768.58 ms`) |
| `phaseDomReadyToInputMs` | 16.800 | DCL to First Contentful Paint |
| `iframeLocalTtirMs` (FCP) | 828.000 | Headless Chrome `1829x983` (`withJs`) |
| `endToEndTtirMs` | 831.078 | Daemon spawn + FCP |

---

## 2. First Byte to First Paint and Asset Pipeline

Measured from the running HTTP server (`dist/web/` + `dist/web/assets/delivery.mjs`) and headless `google-chrome-stable` (`1829x983`):

| Asset | Raw (B) | Brotli (B) | Brotli TTFB (ms) | Gzip (B) | Gzip TTFB (ms) |
| --- | ---: | ---: | ---: | ---: | ---: |
| `index.html` (`/`) | 71,990 | 8,490 | 6.702 | 9,123 | 1.327 |
| `shell_append.css` | 4,785 | 1,761 | 1.061 | 1,768 | 0.578 |
| `first-paint.3c7b780d.css` | 788,933 | 74,624 | **768.580** | 99,962 | 8.473 |
| `jetbox.98354ffc.css` (deferred) | 90,444 | 13,006 | **79.474** | 15,626 | 1.912 |
| `cantseegravity.wasm` | 1,041,302 | 333,605 (q4) / 270,386 (q11) | 14.511 | 344,682 | 16.514 |

- **First-paint critical brotli payload**: `8,490 + 1,761 + 74,624 = 84,875 B` (`82.89 KiB`).
- **Inline SVG sprite in `index.html`**: `48,095 B` raw (`4,061 B` brotli), `88` `<symbol>` elements, of which only **`19` are unique** and **`69` (78.4%) are verbatim duplicates**.
- **Byte-1 Greeting Check (Headless Chrome CDP)**:
  - With JS enabled: `hasGreetingText=true`, `hasSpinner=false`, `hasPromptInput=true`, `shellHydrated=true`, `domNodeCount=355`, `responseStart=8.0 ms`, `domInteractive=23.5 ms`, `FP=828 ms`, `FCP=828 ms`.
  - With JS disabled: `hasGreetingText=true`, `hasSpinner=false`, `hasPromptInput=true`, `shellHydrated=false`, `domNodeCount=356`, `responseStart=3.5 ms`, `domInteractive=16.0 ms`, `FP=852 ms`, `FCP=852 ms`.
  - Verdict: The greeting paints from static HTML with zero spinner and zero C/WASM round-trip, even with JS disabled. However, First Paint is stalled by **768.58 ms** because `web/ui/assets/delivery.mjs:158` compresses `first-paint.3c7b780d.css` synchronously at Brotli quality 11 on every HTTP request.

---

## 3. Steady-State Cost

### C11 Core Idle Cost
- `csg_ide_tick` (unfocused) + `csg_vdom_idle_tick`: **5.97 ns/tick** across 100,000 ticks (`work_emitted=1` on first tick to flush init dirty flag, then `0` work for 99,999 ticks).
- Idle timers: **0**.
- Heap allocations during 100,000 idle ticks: **0** (`VmRSS` unchanged at `4,096 KiB`).

### Snow Layer (`src/snow/csg_snow.c`)
- `sizeof(csg_snow_state_t)`: **4,632 B** (inline in `csg_ide_t`, zero heap allocs).
- Default (`context_fraction=0.25`): **23 active flakes**, vertex buffer **368 B** (`23 * 4 * 4 B`), **0.771 us/frame**.
- Max (`context_fraction=1.0` + 28 puffs): **44 active flakes + 28 puffs**, vertex buffer **1,152 B**, **1.579 us/frame**.

### VDOM Patch Sizes and Event Latency

| Surface / Event | Nodes | Patch Size (B) | Latency (us) | Allocs |
| --- | ---: | ---: | ---: | ---: |
| Core app initial mount (`csg_app_ui.c`) | 27 | 1,742 | 167.7 | 0 |
| Core app panel click (Review) | 27 | 94 | 13.56 | 0 |
| Core app sidebar toggle | 19 | 74 | 9.41 | 0 |
| Core app theme toggle | 19 | 86 | 6.01 | 0 |
| Core app prompt input (56 B) | 19 | 99 | 7.33 | 0 |
| Core app prompt submit | 19 | 104 | 5.03 | 0 |
| `uikit/shell` mount | 35 | 3,463 | - | 0 |
| `uikit/composer` mount | 38 | 4,248 | - | 0 |
| `uikit/terminal` mount | 30 | 4,090 | - | 0 |
| `uikit/motion` mount | - | 277 | - | 0 |
| `uikit/menus` mount (10 menus) | 92 | 12,745 | - | 0 |

### Transport Overhead (`src/net/csg_proto.h`, `src/net/csg_transport.c`)
- Wire header overhead: **28 B/packet** (`HELLO` = `36 B` = 28 B header + 8 B nonce).
- Bit-by-bit CRC32 (`src/net/csg_proto.h:119-130`): **142.40 MB/s** on 1,200 B MTU payloads.
- OS loopback UDP handshake: **38.02 us** (native C-to-C), **0.735 ms** (WASM-to-C daemon via Node `dgram`).
- OS loopback UDP 256 B reliable-ordered message: **14.10 us/msg** (`70,922 msgs/s`, 500/500 delivered, `142,036 B` TX across `501` packets = 28 B header overhead per packet).

---

## 4. Memory Baseline

| Target / Struct | Measured Size | Budget / Baseline | Status |
| --- | ---: | ---: | --- |
| `csg_test_mobile` idle `VmRSS` | 2,536 KiB | 2,352-2,412 KiB baseline / 8,192 KiB budget | +124 KiB vs prior baseline, well under 8 MiB budget |
| `csg_perf_daemon` `VmRSS` (start -> after 5 turns) | 2,528 -> 2,604 KiB | 8,192 KiB budget | Pass |
| `csg_perf_bench` `VmRSS` (after init -> after 100k idle ticks) | 4,096 -> 4,096 KiB | 0 KiB idle drift | Pass |
| WASM `allocs` (init + 5-turn conversation) | 0 | 0 | Pass |
| `sizeof(csg_vdom_t)` | 556,088 B (543 KiB) | - | High static footprint |
| `sizeof(csg_account_store_t)` | 427,040 B (417 KiB) | - | High static footprint |
| `sizeof(csg_mobile_app_t)` | 402,208 B (393 KiB) | - | Under budget |
| `sizeof(csg_transport_t)` | 307,976 B (301 KiB) | - | High static footprint |
| `sizeof(csg_ide_t)` | 25,736 B (25.1 KiB) | - | Compact |
| `sizeof(csg_snow_state_t)` | 4,632 B (4.5 KiB) | - | Compact |

---

## 5. Headless Driving Verification

`node tools/perf/headless_harness.mjs` drives the full stack without a browser or human:
- Spawns `build/perf/csg_perf_daemon` on an ephemeral loopback UDP port (`READY` in `3.078 ms`, `VmRSS=2,528 KiB`).
- Loads `dist/web/cantseegravity.wasm` in Node.js, connects via `csg_wasm_net_connect(1)`, bridges CSG1 UDP datagrams over `node:dgram` to the C daemon (`HELLO` -> `HELLO_ACK` in `0.735 ms`).
- Issues a 5-turn scripted conversation via real VDOM `EV_INPUT` (node 26) + `EV_CLICK` (node 27) -> `csg_transport_send(CSG_CHAN_RELIABLE_ORDERED)` -> real OS UDP -> C daemon -> real OS UDP -> `csg_wasm_net_rx` -> `csg_wasm_tick`:
  - Turn 1: `0.334 ms` (input patch 84 B, submit patch 89 B, reply 80 B)
  - Turn 2: `0.801 ms` (input patch 90 B, submit patch 95 B, reply 86 B)
  - Turn 3: `0.167 ms` (input patch 90 B, submit patch 95 B, reply 85 B)
  - Turn 4: `0.171 ms` (input patch 85 B, submit patch 90 B, reply 80 B)
  - Turn 5: `0.200 ms` (input patch 91 B, submit patch 96 B, reply 86 B)
  - Average turn RTT: **0.335 ms**, `allocs=0`, daemon clean exit `DONE turns=5 pkts_rx=12 pkts_tx=12 rss_kib=2604`.

---

## 6. Prioritized Bugs and Bottlenecks (with Owners and Measured Gains)

### P0-1: Synchronous Brotli Quality-11 Compression Per Request (`@ui-assets`)
- **File**: `web/ui/assets/delivery.mjs:142-163` (and copied `dist/web/assets/delivery.mjs`)
- **Measured**: `first-paint.3c7b780d.css` (788,933 B) takes **768.58 ms TTFB** on every `Accept-Encoding: br` request (`jetbox` takes **79.47 ms**), stalling First Contentful Paint to **828 ms** (92.8% of total FCP time).
- **Root cause**: `fs.readFileSync(route.filePath)` + `zlib.brotliCompressSync(raw)` (default quality 11) executes synchronously on the Node event loop on every single HTTP request with zero caching.
- **Fix**: Pre-compress `.br` and `.gz` at build time in `build_assets.mjs`, or cache `{ raw, br, gz }` in memory inside `ROUTE_TABLE` (keyed by file path) on first access or startup, and use quality 4-5 for any uncached dynamic responses.
- **Expected gain**: `first-paint.<sha8>.css` TTFB drops from **768.58 ms to < 1 ms**; Headless Chrome FCP drops from **828 ms to ~40-60 ms** (~15x faster First Paint).

### P0-2: Unstripped DWARF Debug Info in Shipped WASM (`@web`)
- **File**: `Makefile:44-46`
- **Measured**: `dist/web/cantseegravity.wasm` is **1,041,302 B raw** (`270,386 B` br q11 / `344,682 B` gz), of which **994,656 B (95.5%)** is DWARF custom sections (`.debug_info` 315 KB, `.debug_loc` 316 KB, `.debug_line` 224 KB, `.debug_str` 63 KB, etc.). Actual code + data is `43.8 KiB`.
- **Measured proof** (`zig cc ... -Os -Wl,--strip-all` to `/tmp/cantseegravity_stripped.wasm`):
  - Raw: **1,041,302 B -> 34,979 B** (**29.8x smaller**, -96.6%)
  - Brotli: **270,386 B -> 16,086 B** (**16.8x smaller**, -94.1%)
  - Gzip: **344,682 B -> 18,298 B** (**18.8x smaller**, -94.7%)
- **Fix**: Add `-Os -Wl,--strip-all` to the `wasm:` target in `Makefile:44`.

### P1-3: Duplicate SVG Symbols in Inline Sprite (`@ui-assets`, `@ui-shell`)
- **File**: `web/ui/assets/sprite.svg` and inlined into `web/ui/shell/index.html:14-102`
- **Measured**: Inline sprite is **48,095 B raw** (66.8% of the 71,990 B `index.html`). Out of `88` `<symbol>` tags, **`69` (78.4%) are verbatim path duplicates** (only `19` unique icon paths; `csg-icon-04` three-dots and `csg-icon-06` archive-box are each repeated ~30 times).
- **Fix**: Deduplicate `<symbol>` definitions in `sprite.svg` (alias or map duplicate icon indices to the 19 canonical symbol IDs when generating `index.html`).
- **Expected gain**: Cuts raw `index.html` by ~35 KiB (-49%) and reduces DOM `<symbol>` nodes parsed on byte 1 from 88 to 19.

### P1-4: Header Type Collision Between `net/csg_proto.h` and `providers/csg_provider.h` (`@oauth`, `@infra`)
- **Files**: `src/net/csg_proto.h:64` (`csg_header_t` for 28 B UDP header) vs `src/providers/csg_provider.h:98` (`csg_header_t` for HTTP header KV).
- **Bug**: Any C translation unit that includes both headers fails to compile with `error: conflicting types for 'csg_header_t'`.
- **Fix**: Rename one of them (e.g. `csg_http_header_t` in `src/providers/csg_provider.h:98` or `csg_pkt_header_t` in `src/net/csg_proto.h:64`).

### P1-5: VDOM Silent Patch Truncation Risk + O(N^2) Linear Scans + 543 KiB Footprint (`@web`)
- **Files**: `src/web/csg_vdom.h:14-21`, `src/web/csg_vdom.c:45-128`, `src/web/csg_vdom.c:236-306`
- **Measured**:
  - `uikit/menus` mount emits `12,745 B` against `CSG_VDOM_PATCH_CAP = 16,384 B` (77.8% full). In `emit_create_elem`/`emit_set_attr`/`emit_set_style`, if `patch_put_bytes` fails mid-op, `v->patch_len` is left with a truncated opcode that throws in JS `decodePatchStream()`.
  - Every `csg_vdom_attr`/`style`/`text` call does an O(N) `find_node()` scan, and `csg_vdom_commit()` is O(N^2) over `CSG_VDOM_MAX_NODES`.
  - `sizeof(csg_vdom_t)` is **556,088 B** (543 KiB), making `csg_vdom_init()` take `0.168 ms` just to zero-fill.
- **Fix**: Roll back `v->patch_len` on overflow (or mark overflow flag); cache last-inserted node pointer for O(1) builder calls; add direct ID-to-slot index array (`uint16_t slot[256]`) for O(1) `find_node`.

### P2-6: Per-Element Event Listener Allocation in `web/csg_runtime.js` (`@web`)
- **File**: `web/csg_runtime.js:103-112` and `web/csg_runtime.js:90-94`
- **Issue**: `applyPatches()` attaches 3 closures (`click`, `input`, `submit`) to every single created DOM element (e.g. 92 nodes in menus = 276 closures), and `getPatchBytes()` calls `.slice()` to copy the entire patch buffer on every commit.
- **Fix**: Use single delegated `click`/`input`/`submit` listeners on `this.rootEl` reading `target.closest("[data-csg-id]")`, and pass the `Uint8Array` subarray directly to `decodePatchStream` without `.slice()`.

### P2-7: Bit-by-Bit CRC32 Loop in `src/net/csg_proto.h` (`@infra` / `@sync`)
- **File**: `src/net/csg_proto.h:119-130`
- **Measured**: `142.40 MB/s` (8 loop iterations per byte on every packet TX and RX).
- **Fix**: Replace with a static 256-entry IEEE CRC32 lookup table (1 KiB `.rodata`).
- **Expected gain**: ~4x-5x higher CRC32 throughput (~600-800 MB/s), cutting packet encode/decode CPU cost by ~75% under high-throughput streaming.

### P2-8: Redundant `expf()` Calls in Snow Flake Landing (`src/snow/csg_snow.c`)
- **File**: `src/snow/csg_snow.c:201`
- **Issue**: `expf(-(float)(off * off) / 2.0f)` is recomputed 5 times per flake landing for `off in {-2, -1, 0, 1, 2}`, even though the 5 Gaussian weights are compile-time constants `{0.13533528f, 0.60653066f, 1.0f, 0.60653066f, 0.13533528f}`.
- **Expected gain**: Eliminates 5 `expf()` libm calls per landing and removes `expf` from WASM code size if unused elsewhere.

---

## 7. Post-Fix Verification Delta (Round 2, 2026-12-25T05:22Z)

Host: `devbox`, load average: `17.35, 17.72, 17.82`.
Re-measured after `@ui-assets` (#302 pre-compressed `.br`/`.gz` sidecars + `PAYLOAD_CACHE`), `@ui-shell` (#295 SVG deduplication + full Christmas/snow/avatar/12-project workbench), and `@oauth` (#296 `csg_http_header_t` rename):

| Metric | Baseline (Round 1) | Post-Fix (Round 2) | Delta |
| --- | ---: | ---: | ---: |
| `first-paint.<sha8>.css` brotli TTFB | 768.580 ms | **0.915 ms** | **-767.665 ms (840x faster)** |
| `jetbox.<sha8>.css` brotli TTFB | 79.474 ms | **0.478 ms** | **-78.996 ms (166x faster)** |
| Headless Chrome `DOMContentLoaded` (`1829x983`) | 811.20 ms | **73.60 ms** | **-737.60 ms (11.0x faster)** |
| Headless Chrome `loadEvent` (`1829x983`) | 833.40 ms | **99.60 ms** | **-733.80 ms (8.4x faster)** |
| Headless Chrome `First Paint / FCP` (`1829x983`) | 828.00 ms | **108.00 ms** | **-720.00 ms (7.67x faster)** |
| `index.html` raw bytes | 71,990 B | **49,558 B** | **-22,432 B (-31.2%)** |
| `net/csg_proto.h` + `providers/csg_provider.h` dual-include | Compile error | **Exit 0 (PASS)** | Fixed by `@oauth` #296 |
| Headless 5-turn UDP conversation avg RTT | 0.335 ms (`allocs=0`) | **0.335 ms (`allocs=0`)** | Held steady |
| `csg_test_mobile` idle `VmRSS` | 2,536 KiB | **2,688 KiB** | +152 KiB (under 8,192 KiB budget) |
| `dist/web/cantseegravity.wasm` raw bytes | 1,041,302 B | **1,338,556 B** | **REGRESSION +297 KiB** (still unstripped DWARF) |

### Remaining Open High-Impact Wins
1. **`@web` (`Makefile:44`)**: `dist/web/cantseegravity.wasm` grew to `1,338,556 B` (`1.31 MiB` raw / `448,521 B` br) because `-Os -Wl,--strip-all` has not been applied yet. Stripping cuts it by ~97% (~35 KiB raw / ~16 KiB br).
2. **`@site-live` / `@infra` (edge compression)**: Live `https://cantseegravity.int.eli.gift/` serves `index.html` (`49,558 B`, TTFB `9.55 ms`) and `cantseegravity.wasm` (`1,056,645 B`, TTFB `9.05 ms`) without `Content-Encoding: br` or `gzip` even when `Accept-Encoding: br` is sent. Enabling brotli/gzip (or serving pre-compressed `.br` sidecars) cuts live wire transfer by >80%.

---

## 8. Post-WASM-Strip and Sidecar Verification (Round 3, 2026-12-25T05:25Z)

Host: `devbox`, load average: `18.98, 19.40, 18.62`.
Command: `node tools/perf/headless_harness.mjs` after `@web` #658 (`Makefile:72` `-Os -Wl,--strip-all` + `scripts/compress_dist_web.mjs` `.br`/`.gz` sidecars):

| Metric | Round 1 Baseline | Round 2 Peak | Round 3 Final | Total Gain |
| --- | ---: | ---: | ---: | --- |
| `cantseegravity.wasm` raw bytes | 1,041,302 B | 1,338,556 B | **83,769 B** | **-93.7% vs R2 (16.0x smaller)** |
| `cantseegravity.wasm.br` sidecar | 270,386 B | 448,521 B | **30,661 B** | **-97.7% vs uncompressed** |
| WASM read + compile + ready | 2.216 ms | 3.622 ms | **1.594 ms** | **2.27x faster** (`read=0.030 ms`, `compile=0.293 ms`) |
| `cantseegravity.wasm` HTTP br TTFB | 14.511 ms | 23.339 ms | **1.919 ms** | **12.2x faster** |
| `first-paint.<sha8>.css` HTTP br TTFB | 768.580 ms | 0.915 ms | **1.031 ms** | **745x faster** |
| `jetbox.<sha8>.css` HTTP br TTFB | 79.474 ms | 0.478 ms | **0.432 ms** | **184x faster** |
| Headless Chrome `DOMContentLoaded` (`withJs`) | 811.2 ms | 73.6 ms | **65.3 ms** | **12.4x faster (-745.9 ms)** |
| Headless Chrome `FCP` (`noJs`, byte-1 greeting) | 852.0 ms | 72.0 ms | **64.0 ms** | **13.3x faster (-788.0 ms)** |
| `index.html.br` sidecar | 8,490 B | 11,047 B | **9,358 B** (on disk `8.9 KiB`) | Pre-compressed for edge |
| Headless 5-turn UDP conversation avg RTT | 0.335 ms | 0.335 ms | **0.239 ms** | `allocs=0`, daemon `VmRSS=2,552 -> 2,628 KiB` |
