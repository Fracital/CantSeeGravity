# Slice 24 Inventory: Build, CI, Tests, Scripts, Tools, and Parity Engine

Read-only line-by-line audit of `Makefile`, `CMakeLists.txt`, `ide_core.mk`, `.holywisp-ci.json`, `.github/`, `install.sh`, `scripts/`, `tests/`, `tools/`, and `parity/engine/`.

Summary counts:
- Total files in slice: 81 (36 source/config/doc files, 45 generated JSON snapshot/report files)
- Total lines in slice: 4,865,294 (10,979 source/config/doc lines + 4,854,315 generated JSON lines)
- Findings: P0=7, P1=15, P2=12 (34 total)

---

## 1. Files and Line Counts

### 1.1 Root Build, CI, and Installer (6 files, 1,233 lines)

| File | Lines | Role |
| --- | ---: | --- |
| `.github/workflows/build.yml` | 199 | GitHub Actions native matrix + web-wasm + SHA256SUMS release workflow |
| `.holywisp-ci.json` | 37 | holyWisp CI pipeline configuration and target matrix |
| `CMakeLists.txt` | 407 | C11 library and CTest unit-test build definition |
| `Makefile` | 222 | Primary developer orchestration (`build`, `release`, `wasm`, `dev`, `test`, `lint`, `parity`, `clean`) |
| `ide_core.mk` | 53 | Isolated core C11 + WASM + Krunk GL build/lint makefile |
| `install.sh` | 315 | Pure POSIX native binary installer with SHA256SUMS + ELF/Mach-O verification |

### 1.2 Staging and Release Scripts (`scripts/`, 6 files, 540 lines)

| File | Lines | Role |
| --- | ---: | --- |
| `scripts/compress_dist_web.mjs` | 47 | Generates `.br` (quality 11) and `.gz` (level 9) sidecars for 12 top-level `dist/web/` files |
| `scripts/emit_dist_manifest.mjs` | 108 | Stamps `CSG_CACHE_NAME` in `dist/web/sw.js` and writes `dist/web/dist_manifest.json` |
| `scripts/emit_spa_routes.mjs` | 66 | Emits static SPA route `index.html` (+ `.br`/`.gz`) for 9 routes and rewrites 5 relative URLs |
| `scripts/release.sh` | 21 | Builds release + WASM, checks HMR leak guard, packages `cantseegravity-web-wasm.tar.gz` + `SHA256SUMS` |
| `scripts/sanitize_shipped_css.mjs` | 173 | Copies pristine CSS, replaces U+2014/U+2013 with `-`, blocks Google Fonts CDN, checks `index.html` asset links |
| `scripts/stage_ui_modules.mjs` | 125 | Stages `web/ui/` into `dist/web/ui/` and emits `dist/web/ui_modules_registry.js` |

### 1.3 Test Suite (`tests/`, 5 files, 1,226 lines)

| File | Lines | Role |
| --- | ---: | --- |
| `tests/test_ide_core.c` | 377 | C11 unit tests for arena, memory budget, idle zero-work, snow, safe-area, sync LWW, painter, shell desc, geometry, family icons, multimonitor IPC |
| `tests/test_net.c` | 419 | C11 unit tests for CSG1 reliable-ordered transport, 1-in-3 drop recovery, fragmentation, keepalive, session resume, UDP loopback, WS/WT framing, split-process UDP, protobuf Connect envelope |
| `tests/test_wasm.mjs` | 92 | Node WASM reactor test: exports, VDOM init, 0 allocs, event dispatch, CSG1 HELLO, 10 routes, HMR snapshot/rehydrate/remount, 10 ported surfaces |
| `tests/test_web.c` | 150 | C11 unit tests for VDOM diff, 100 idle ticks = 0 allocs, event routing, HMR round-trip, 10 ported surfaces, remote devbox trust/MCP/sync |
| `tests/test_web_routes.mjs` | 188 | Headless Chromium CDP test for 8 parity routes + reload persistence |

### 1.4 Developer, Parity, HMR, and Perf Tools (`tools/`, 14 files, 4,969 lines)

| File | Lines | Role |
| --- | ---: | --- |
| `tools/build_ssr_shell.mjs` | 347 | Legacy static SSR shell generator writing `src/uikit/shell/static/` |
| `tools/dump_menu_diffs.mjs` | 302 | Headless Brave CDP menu/submenu DOM diff and screenshot dumper |
| `tools/dump_parity.mjs` | 572 | Headless Brave CDP full DOM, computed styles, CSS vars, fonts, SVGs, controls, and asset manifest dumper |
| `tools/extract_ls_symbols.py` | 107 | Extracts gzipped `.proto` FileDescriptorProtos and Go 1.20+ `pclntab` symbols from `language_server` |
| `tools/generate_parity_checklist.mjs` | 1,372 | Deterministic generator and 5-gate validator for `docs/checklist/feature_parity.{json,md}` |
| `tools/hmr/dev_server.mjs` | 318 | Single-port Node HTTP + SSE HMR dev server (`127.0.0.1:4173`) |
| `tools/hmr/integration.patch` | 63 | Legacy integration patch (already applied to `Makefile`, `scripts/release.sh`, `CMakeLists.txt`) |
| `tools/hmr/test_hmr_headless.mjs` | 336 | Headless Chrome CDP E2E proof suite for JS, CSS, and C `.inc` -> WASM HMR |
| `tools/hmr/watcher.mjs` | 395 | Incremental `fs.watch` watcher and targeted `zig cc` WASM rebuilder |
| `tools/perf/bench_remote_path.mjs` | 369 | Live HTTPS curl, headless Chrome FCP, holyWisp MCP stdio, and C11 sync benchmark |
| `tools/perf/headless_harness.mjs` | 617 | Full-stack headless perf harness (C11 UDP daemon + WASM 5-turn conversation + asset compression + Chrome FCP) |
| `tools/perf/test_chat_store.mjs` | 125 | Unit tests for `web/ui/chat/chat_store.js` (LRU 24, 60-turn cap, 8 MiB cap, scroll state, prewarm concurrency 2, `since_seq` delta) |
| `tools/perf/verify_perf_budgets.mjs` | 122 | Hard budget gate (`perf-0001..perf-0005`) driving `csg_perf_bench` and `headless_harness.mjs` |
| `tools/proof_resolver.mjs` | 493 | Machine-computed proof resolver for `docs/checklist/feature_parity.json` |

### 1.5 Parity Engine (`parity/engine/`, 50 files, 4,857,326 lines)

| File | Lines | Role |
| --- | ---: | --- |
| `parity/engine/diff_engine.mjs` | 1,135 | Automated DOM + 48-property computed-style + geometry parity diff engine across 22 view states |
| `parity/engine/dom_probe.mjs` | 290 | Browser-side CDP DOM + computed CSS tree extractor with FNV-1a 64-bit `outerHTML` hash |
| `parity/engine/latest_summary.md` | 113 | Generated Markdown summary of latest parity diff run (22/22 states, 58,465 discrepancies) |
| `parity/engine/server.mjs` | 511 | Local HTTP + SSE interactive parity inspector server (`127.0.0.1:4319`) |
| `parity/engine/view_states.mjs` | 962 | 22-state headless Chromium driver capturing `ref` (with injected mods) and `live` snapshots |
| `parity/engine/latest_report.json` | 1,254,696 | Generated JSON report (43 MiB, untracked) |
| `parity/engine/snapshots/live/*.json` (22 files) | 1,507,932 | Generated live DOM snapshots across 22 states (untracked) |
| `parity/engine/snapshots/ref/*.json` (22 files) | 2,091,687 | Generated reference DOM snapshots across 22 states (untracked) |

---

## 2. Implemented and Verified Capabilities

1. **Strict C11 + WASM32-WASI Build (`Makefile`, `CMakeLists.txt`, `ide_core.mk`)**:
   - Compiles all C11 libraries with `-std=c11 -Wall -Wextra -Werror -Wpedantic`.
   - Builds `dist/web/cantseegravity.wasm` as a `wasm32-wasi` reactor via `zig cc` (`-Os -Wl,--strip-all`) with 31 C source files and 25 explicit exports (core VDOM, network bridge, HMR snapshot/rehydrate/remount, 10 ported surfaces, and QR encoder).
   - Stages Astro SSR server artifacts (`dist/server/entry.mjs`, `dist/server/src/lib/ssr_state.mjs`, `dist/server/src/lib/shell.html`, systemd unit) during `make wasm`.
   - Enforces C11 strict Debug compile and ASCII/prose hygiene via `make lint`.

2. **Deterministic Asset Pipeline (`scripts/`)**:
   - `scripts/sanitize_shipped_css.mjs` strips U+2014/U+2013 dashes to `-`, fails on any external Google Fonts CDN URL (`fonts.googleapis.com`, `fonts.gstatic.com`), validates local `href`/`src` links in `dist/web/index.html`, and writes `css_integrity.json`.
   - `scripts/emit_dist_manifest.mjs` computes deterministic SHA-256 hashes over all served files, derives a 12-hex content hash to stamp `CSG_CACHE_NAME` in `dist/web/sw.js`, and emits `dist_manifest.json` (`csg.dist_manifest.v1`).
   - `scripts/release.sh` guards against dev HMR client leakage (`__hmr`, `data-csg-hmr-client`, `hmr_probe`) in `dist/web/index.html` before packaging `cantseegravity-web-wasm.tar.gz` and `SHA256SUMS`.

3. **Pure-POSIX Native Installer (`install.sh`)**:
   - Zero Node.js or JS dependency; supports Linux/macOS/WSL (`x64`, `arm64`) and `--source` local installs.
   - Verifies SHA-256 against `SHA256SUMS` before touching disk, validates ELF (`7f454c46`) or Mach-O (`cffaedfe|cafebabe|feedfacf`) magic bytes, backs up conflicting binaries, and atomically installs binary + launcher shim.

4. **Unit and E2E Verification Suites (`tests/`, `tools/perf/`, `tools/hmr/`)**:
   - `tests/test_ide_core.c`: Verifies arena alignment/rewind, frozen-frame 0-alloc guard, idle zero-work, snow physics/puffs/drift, static-buffer WASM mode, mobile safe-area + background lifecycle, LWW sync oplog, theme tokens, software painter, shell descriptors, geometry anchors, family inline SVG icons, Krunk frontend, and 12/12 multimonitor IPC channels.
   - `tests/test_net.c`: Verifies protobuf Connect framing, reliable-ordered delivery under 1-in-3 packet loss, 5KB fragmentation/reassembly, keepalive PING/PONG, session resume with token rotation, real UDP loopback, WebSocket/WebTransport binary framing, and split-process `fork()` UDP echo.
   - `tests/test_web.c` & `tests/test_wasm.mjs`: Verify VDOM diffing, 100 idle ticks with 0 allocs, incremental event patches, CSG1 HELLO wire packet, HMR snapshot/rehydrate/remount, 10/10 ported surfaces, and remote devbox trust revocation.
   - `tools/perf/test_chat_store.mjs`: Verifies chat store LRU (24 conversations), 60-turn cap, 8 MiB payload cap, scroll state restore + 64-entry cap, and pre-warm concurrency 2 + `since_seq` delta merge.
   - `tools/hmr/test_hmr_headless.mjs`: Proves live JS, CSS, and C `.inc` -> WASM HMR with zero page reloads and preserved UI/WASM state via headless Chrome CDP.

5. **Automated Parity Engine and Checklist Pipeline (`parity/engine/`, `tools/`)**:
   - `parity/engine/dom_probe.mjs` captures 48 computed CSS properties, bounding/page/scroll rects, canonical selectors, and FNV-1a 64-bit `outerHTML` hashes.
   - `parity/engine/view_states.mjs` drives 22 UI states across `ref` and `live` targets in a single headless Chromium instance with automatic `/tmp/csg-eng-*` cleanup.
   - `parity/engine/diff_engine.mjs` performs multi-tier matching (`data-testid`, stable `id`, `role+ariaLabel`, `ariaLabel+tag`, `structural`), fail-closed incomplete-capture detection (`MIN_CAPTURE_ELEMENTS=20`), owner routing, and weighted scoring.
   - `tools/generate_parity_checklist.mjs` generates deterministic `feature_parity.{json,md}` with RPC Go string-table bleed quarantine and 5 automated validation gates.

---

## 3. Exact Bugs, Missing Features, Security, and Performance Gaps

### P0 (Critical)

1. **P0-1: No `cantseegravity` executable in CMake; GitHub Releases ship unit-test binary `csg_test_ide_core`**
   - Location: `CMakeLists.txt:1-407`, `.github/workflows/build.yml:113-114`
   - Detail: `CMakeLists.txt` defines only static libraries and `csg_test_*` test executables, with no main `cantseegravity` binary target. On native-host CI matrix jobs (`linux-x64`, `macos-x64`, `macos-arm64`), `native_test: true` skips `build-cross/`, so `.github/workflows/build.yml:113-114` falls back to copying `build-release/csg_test_ide_core` into the release archive as `cantseegravity`.

2. **P0-2: Cross-compile CI step swallows all failures with `|| true` and omits required sources/libs**
   - Location: `.github/workflows/build.yml:85-103`
   - Detail: Every command in `Cross-compile C11 core via Zig 0.16.0` ends with `|| true`. The `zig cc` invocation compiles `src/orchestrator/csg_orch_daemon.c` without `csg_orch_connectrpc.c`, `csg_orch_ls_batch1.c`, `csg_orchestrator.c`, `csg_orchestrator_proto.c`, `csg_orch_adapter_bridge.c`, `-lsqlite3`, or `-lws2_32` (for `windows-x64`). Failures are silently ignored and masked by the fallback copy.

3. **P0-3: Auth bootstrap token leaked into disk snapshots (`parity/engine/snapshots/ref/*.json`)**
   - Location: `parity/engine/view_states.mjs:857-866`, `parity/engine/dom_probe.mjs:235`
   - Detail: `view_states.mjs` navigates `ref` to `http://127.0.0.1:<port>/?hostTheme=dark#t=<minted_token>` and builds `snapshot = { ..., url: ctx.url, ...treePayload }`. Because `...treePayload` is spread after `url: ctx.url`, `dom_probe.mjs:235` (`url: location.href`) overwrites `snapshot.url` with the raw URL fragment containing `#t=<token>` whenever the app has not stripped it.

4. **P0-4: Hardcoded personal user data baked into static fallback SSR shell**
   - Location: `tools/build_ssr_shell.mjs:18,25-56,284,296`
   - Detail: Reads `/home/dev/.local/share/antigravity-patch/avatar.png` as a data URI and hardcodes 12 personal project names, 13 personal tab labels, `"Darcy Reed"` (with non-ASCII middot U+00B7 on line 284), and `"Welcome back, Darcy."` directly into `src/uikit/shell/static/index.html`. If staged as fallback by `Makefile:141`, unauthenticated requests leak user data, violating zero-leak SSR rules. It also uses invented `.csg-tab-pill` markup instead of verbatim Antigravity classes.

5. **P0-5: HMR `buildMainWasm()` is out of sync with `Makefile` and fails to link**
   - Location: `tools/hmr/watcher.mjs:27-62,383-393`
   - Detail: `MAIN_WASM_SOURCES` lists only 16 C files (vs 31 in `Makefile:6-37`), missing `src/ide/csg_multimonitor.c`, `src/web/csg_ports_registry.c`, `src/web/csg_remote_surface.c`, `src/uikit/remote/csg_uikit_remote.c`, all 10 `src/uikit/ports/*/*.c` files, and `src/qr/csg_qr_core.c`. `MAIN_WASM_EXPORTS` lists 17 exports (vs 25 in `Makefile:39-64`), missing `csg_wasm_registered_port_count`, `csg_wasm_mount_port`, and all 6 `csg_wasm_qr_*` exports. Any edit under `src/uikit/` or `src/web/` fails to link.

6. **P0-6: Unsanitized upstream CSS shipped inside `dist/web/pristine/`**
   - Location: `scripts/sanitize_shipped_css.mjs:21,67`
   - Detail: Writes byte-for-byte pristine upstream stylesheets (containing non-ASCII dashes) into `dist/web/pristine/`, which is included in `cantseegravity-web-wasm.tar.gz` and served publicly over HTTP alongside `dist/web/css/`.

7. **P0-7: Core C11 libraries gated behind `CSG_BUILD_TESTS`**
   - Location: `CMakeLists.txt:95-407`
   - Detail: `csg_providers`, `csg_sync_bind`, `csg_mobile`, `csg_uikit_*`, `csg_qr`, `csg_sync_store`, and `csg_boot_snapshot` are all declared inside `if(CSG_BUILD_TESTS AND NOT CSG_WASM AND NOT EMSCRIPTEN)`. Building with `-DCSG_BUILD_TESTS=OFF` omits these libraries completely.

### P1 (High)

1. **P1-1: Hardcoded `/home/dev/...` developer paths across build, CI, and tooling**
   - Location: `Makefile:153`, `.holywisp-ci.json:21`, `ide_core.mk:7`, `tools/build_ssr_shell.mjs:14,18`, `tools/dump_parity.mjs:16-18`, `tools/dump_menu_diffs.mjs:14,17`, `tools/extract_ls_symbols.py:9-10`, `tools/perf/bench_remote_path.mjs:28`, `parity/engine/view_states.mjs:22-24`
   - Detail: Absolute paths tied to `/home/dev` and a specific daemon hash (`ls_14b5b8b4e06bc747.json`) break on CI runners and other developer machines.

2. **P1-2: Duplicate compilation of `csg_uikit_hmr.c` in `csg_test_uikit_hmr`**
   - Location: `CMakeLists.txt:69,253-259`
   - Detail: `csg_uikit_hmr.c` is compiled into `csg_web` and also listed directly in `add_executable(csg_test_uikit_hmr ...)`, risking duplicate-symbol link errors depending on linker flags.

3. **P1-3: `verify_perf_budgets.mjs` omits `-lsqlite3` and never rebuilds stale binaries**
   - Location: `tools/perf/verify_perf_budgets.mjs:22-46`
   - Detail: `ensureBuilt()` links `build/libcsg_accounts.a` into `csg_perf_bench` without `-lsqlite3` (fails on fresh link) and skips compilation whenever `BENCH_BIN`/`DAEMON_BIN` already exist, even after source edits.

4. **P1-4: Uncaught `URIError` crashes HMR dev server and Parity Inspector server**
   - Location: `tools/hmr/dev_server.mjs:184`, `parity/engine/server.mjs:407`
   - Detail: `decodeURIComponent()` on `url.pathname` is not wrapped in `try/catch`; a malformed percent sequence (e.g. `/%E0%A4%A`) throws an uncaught exception and terminates the Node process.

5. **P1-5: 43 MiB synchronous JSON read/parse/stringify on every `/api/report` request**
   - Location: `parity/engine/server.mjs:70-79,399-402`
   - Detail: `loadReport()` calls `JSON.parse(fs.readFileSync(REPORT_PATH, "utf8"))` on a 43 MiB file and `sendJson()` re-stringifies it synchronously on every `GET /api/report`, blocking the event loop and spiking heap usage.

6. **P1-6: Concurrent `zig cc` race condition in HMR watcher**
   - Location: `tools/hmr/watcher.mjs:236-247,366-393`
   - Detail: Debouncing is keyed per file path (`this.timers.get(rel)`), so saving two C files within 35ms launches two concurrent `zig cc` builds writing to the exact same output `.wasm` path.

7. **P1-7: Failed lazy-module loads permanently poisoned in `ui_modules_registry.js`**
   - Location: `scripts/stage_ui_modules.mjs:96-113`
   - Detail: `loadUiModule()` stores the Promise in `loaded` Map without removing it on rejection. Any transient network failure permanently prevents loading that UI module until full page reload.

8. **P1-8: `stage_ui_modules.mjs` skips `.mjs` modules and duplicates top-level files**
   - Location: `scripts/stage_ui_modules.mjs:18,21-28,60-65`
   - Detail: `ALLOWED_EXTS` omits `.mjs`, silently skipping ESM `.mjs` files under `web/ui/`. `TOP_LEVEL_MAP` omits `sidebar/sidebar_projects.js`, and all top-level mapped files are still copied into `dist/web/ui/` (shipping duplicates).

9. **P1-9: `emit_spa_routes.mjs` omits routes and relative asset rewrites**
   - Location: `scripts/emit_spa_routes.mjs:16-40`
   - Detail: Emits only 9 routes (missing `files`, `terminal-standalone`, `automations`), and rewrites only 5 relative URLs, missing `profile_dropdown.js`, `sidebar_projects.js`, `pwa_install.js`, `manifest.webmanifest`, `favicon.ico`, and `apple-touch-icon.png`.

10. **P1-10: Unwired tests and missing WASM/route test coverage**
    - Location: `Makefile:183-187`, `tests/test_wasm.mjs:1-92`, `tests/test_web_routes.mjs:25-34`
    - Detail: `make test` does not run `tests/test_web_routes.mjs`, `tools/perf/test_chat_store.mjs`, or `tools/perf/verify_perf_budgets.mjs`. `tests/test_wasm.mjs` never exercises `csg_wasm_qr_*` (6 exports), `csg_wasm_net_rx`, `csg_wasm_tick`, or `csg_wasm_idle_ticks`. `tests/test_web_routes.mjs` omits `/files` and `/terminal-standalone`.

11. **P1-11: Predictable `/tmp` file path in `test_ide_core.c`**
    - Location: `tests/test_ide_core.c:200-202`
    - Detail: Uses hardcoded `/tmp/csg_render_preview.ppm`, which fails on Windows and races under parallel `ctest -j` execution.

12. **P1-12: Missing or incomplete path-traversal guards in local scripts**
    - Location: `tests/test_web_routes.mjs:40-44`, `tools/perf/headless_harness.mjs:57`, `tools/dump_parity.mjs:497`
    - Detail: `test_web_routes.mjs` joins `ROOT` and `rel` without checking containment; `headless_harness.mjs` checks `full.startsWith(DIST_WEB)` without `path.sep`; `dump_parity.mjs` does not strip `..` segments when writing fetched asset paths.

13. **P1-13: `install.sh` accepts symlinks extracted from tarballs**
    - Location: `install.sh:206-209`
    - Detail: `[ -f "$EXTRACTED_BIN" ]` follows symlinks; should require `[ -f "$EXTRACTED_BIN" ] && [ ! -L "$EXTRACTED_BIN" ]` to prevent symlink extraction tricks.

14. **P1-14: False-positive proof resolver and `offsetsByLen` collision in checklist generator**
    - Location: `tools/proof_resolver.mjs:70-79,113,276-410`, `tools/generate_parity_checklist.mjs:125-133,1091-1114`
    - Detail: `proof_resolver.mjs` uses raw `indexOf` across source files (marking rows `"verified"` if a symbol appears in comments or dead code) and passes `"test_"` as an extension to `walkFiles`. `generate_parity_checklist.mjs` keys `offsetsByLen` solely by `text.length` (wrong line numbers if two files have identical length) and drops real upstream parity symbols matching `TIME_RE` (e.g. `timestamp`, `scheduled`, `day`, `hour`).

15. **P1-15: Parity diff structural matcher causes 0% score across all 22 states**
    - Location: `parity/engine/diff_engine.mjs:465-530`, `parity/engine/latest_summary.md:5-60`
    - Detail: `structuralKey()` preserves rigid `:nth-of-type()` chains, causing 20,081 `P0_MISSING` and 14,125 `P0_INVENTED` across 22 states (0% score on every state), burying genuine visual regressions.

### P2 (Medium / Low)

1. **P2-1: Partial Brotli/Gzip pre-compression and inconsistent `sw.js.br` quality**
   - Location: `scripts/compress_dist_web.mjs:9-22`, `scripts/emit_dist_manifest.mjs:53`
   - Detail: Only 12 top-level files are pre-compressed; `ui_modules_registry.js`, `dist/web/css/*.css`, `dist/web/ui/**`, `dist/web/assets/**`, and `dist/web/stomp/**` are skipped. `emit_dist_manifest.mjs` re-compresses `sw.js.br` at quality 6 instead of 11.

2. **P2-2: Silent `sw.js` cache-name stamp skip**
   - Location: `scripts/emit_dist_manifest.mjs:46-50`
   - Detail: If `CSG_CACHE_NAME` format in `sw.js` changes, replacement silently no-ops instead of failing the build, risking stale service worker caches in production.

3. **P2-3: `ide_core.mk` source list drift and stale echo count**
   - Location: `ide_core.mk:10-21,36`
   - Detail: `CORE_SRCS` omits `src/ide/csg_multimonitor.c` and `src/render/csg_krunk_frontend.c` (present in `CMakeLists.txt`), and `wasm-core` prints `8/8 objects` despite compiling 11 files.

4. **P2-4: Deprecated `macos-13` runner in GitHub Actions**
   - Location: `.github/workflows/build.yml:57`
   - Detail: `macos-13` is deprecated by GitHub Actions; Intel macOS builds should migrate to supported runner or universal cross-compilation on `macos-14`.

5. **P2-5: Obsolete `tools/hmr/integration.patch` still committed**
   - Location: `tools/hmr/integration.patch:1-63`
   - Detail: Patch hunks are already applied (including the duplicate `csg_uikit_hmr.c` CMake hunk); file should be deleted to avoid confusion.

6. **P2-6: HMR URL mapping mismatch for top-level staged JS files**
   - Location: `tools/hmr/watcher.mjs:115-122`, `tools/hmr/dev_server.mjs:157-179`
   - Detail: `watcher.mjs` maps `web/ui/motion/holiday_snow.js`, `web/ui/accounts/profile_dropdown.js`, and `web/ui/sidebar/sidebar_projects.js` to `/ui/...` instead of top-level `/...`, and `dev_server.mjs` serves top-level paths from stale `dist/web/`.

7. **P2-7: `test_hmr_headless.mjs` hardcodes Chrome binary and mutates tracked files in-place**
   - Location: `tools/hmr/test_hmr_headless.mjs:30,200-255`
   - Detail: Fails without `CHROME_BIN` if only Brave/Chromium is installed; mutating tracked files in-place leaves the repo dirty on `SIGKILL`.

8. **P2-8: `bench_remote_path.mjs` defines budgets but never enforces them**
   - Location: `tools/perf/bench_remote_path.mjs:343-364`
   - Detail: Outputs `budgets_ms` in JSON without checking measured metrics or returning non-zero on regression.

9. **P2-9: `headless_harness.mjs` eager static import and missing-Chrome crash in `verify_perf_budgets.mjs`**
   - Location: `tools/perf/headless_harness.mjs:17,28,366`, `tools/perf/verify_perf_budgets.mjs:75`
   - Detail: Static import of `../../dist/web/assets/delivery.mjs` crashes before `make wasm`; `execFileSync` is unused; if Chrome is missing, `browser = { skipped: true }` causes `verify_perf_budgets.mjs:75` to throw `TypeError`.

10. **P2-10: `dump_parity.mjs` unbounded CDP event array and unused `LIVE_CSS_PATH`**
    - Location: `tools/dump_parity.mjs:18,90,104`
    - Detail: `LIVE_CSS_PATH` is unused; `this.events.push(msg)` accumulates all CDP events unboundedly.

11. **P2-11: `extract_ls_symbols.py` fixed 256KB gzip slice and missing bounds checks**
    - Location: `tools/extract_ls_symbols.py:25,51-65`
    - Detail: Decompresses only 256KB per gzip match and indexes `data[h + 7]` / `struct.unpack_from("<8Q", data, h + 8)` without checking remaining buffer length.

12. **P2-12: `parity/engine/server.mjs` incomplete HTML attribute escaping and unguarded `fs.watch`**
    - Location: `parity/engine/server.mjs:178-179,452`
    - Detail: `esc()` does not escape `'` despite single-quoted attributes in template strings, and `watcher` has no `.on("error", ...)` handler.

---

## 4. Concrete Fix and Integration Specs

### Spec 1: Real Native Executable Target and Clean Release Pipeline (Fixes P0-1, P0-2, P0-7, P1-2, P2-4)
1. In `CMakeLists.txt`:
   - Move all static library targets (`csg_providers`, `csg_sync_bind`, `csg_mobile`, `csg_uikit_*`, `csg_qr`, `csg_sync_store`, `csg_boot_snapshot`) OUTSIDE `if(CSG_BUILD_TESTS ...)`, keeping only `add_executable(csg_test_*)` and `add_test(...)` inside `if(CSG_BUILD_TESTS ...)`.
   - Add a real `add_executable(cantseegravity ...)` target compiling `src/orchestrator/csg_orch_daemon.c` with all required orchestrator, net, accounts, providers, adapter, sync, and IDE libraries (and `-lsqlite3`, `-lm`, or `ws2_32` on Windows).
   - Remove `src/uikit/ports/hmr/csg_uikit_hmr.c` from `csg_test_uikit_hmr` sources (it is already linked via `csg_web`).
2. In `.github/workflows/build.yml`:
   - Remove all `|| true` suffixes from cross-compilation commands so build failures fail the job immediately.
   - Build `cantseegravity` via CMake (`cmake --build build-release --target cantseegravity`) on both native and Zig cross-compile targets, and remove the `csg_test_ide_core` fallback copy.
   - Replace deprecated `macos-13` with `macos-14` (building `x86_64` via `-DCMAKE_OSX_ARCHITECTURES=x86_64` or Zig toolchain).

### Spec 2: Zero-Leak Parity Snapshots and Clean Fallback Shell (Fixes P0-3, P0-4, P0-6)
1. In `parity/engine/dom_probe.mjs:235` and `parity/engine/view_states.mjs:857-866`:
   - Strip URL hash fragments (`location.origin + location.pathname + location.search`) in `dom_probe.mjs`, and place `url: ctx.url` AFTER `...treePayload` in `view_states.mjs`.
2. In `scripts/sanitize_shipped_css.mjs:21`:
   - Write pristine upstream backups to `build/css-pristine/` (outside `dist/web/`) so unsanitized upstream CSS is never shipped or served over HTTP.
3. In `tools/build_ssr_shell.mjs`:
   - Remove all personal projects, tabs, avatar reads, and `"Darcy Reed"` strings; emit a clean anonymous shell matching verbatim Antigravity classes, or deprecate `tools/build_ssr_shell.mjs` in favor of `web/ui/shell/build_shell.mjs` + `web/astro/ssr_server.mjs`.

### Spec 3: Synchronize HMR WASM Build and Harden Dev/Parity Servers (Fixes P0-5, P1-4, P1-5, P1-6, P2-5, P2-6, P2-12)
1. Extract `WASM_SOURCES` and `WASM_EXPORTS` into a shared manifest (e.g. `cmake/wasm_manifest.json`) consumed by both `Makefile` and `tools/hmr/watcher.mjs` (or invoke `make wasm` / parse `Makefile` directly), eliminating drift.
2. Serialize `zig cc` builds in `tools/hmr/watcher.mjs` with a single promise queue (`buildQueue`) writing to a temp file and atomically renaming to `outPath`.
3. Wrap `decodeURIComponent()` in `try/catch` returning HTTP `400 Bad Request` in `tools/hmr/dev_server.mjs:184` and `parity/engine/server.mjs:407`.
4. In `parity/engine/server.mjs`:
   - Serve `GET /api/report` by streaming `latest_report.json` directly with `fs.createReadStream` (zero JSON parse/stringify overhead) and cache parsed report by `mtimeMs` for `/api/state/:name`.
   - Escape `'` as `&#39;` in `esc()` and attach `watcher.on("error", ...)`.
5. Delete obsolete `tools/hmr/integration.patch`.

### Spec 4: Fix Web Staging, Compression, and SPA Route Scripts (Fixes P1-7, P1-8, P1-9, P2-1, P2-2)
1. In `scripts/stage_ui_modules.mjs`:
   - Add `.mjs` to `ALLOWED_EXTS`, add `"sidebar/sidebar_projects.js": "/sidebar_projects.js"` to `TOP_LEVEL_MAP`, skip copying `TOP_LEVEL_MAP` files into `dist/web/ui/`, and evict rejected promises in `loadUiModule()` (`p.catch(() => loaded.delete(entry.url))`).
2. In `scripts/emit_spa_routes.mjs`:
   - Add `files`, `terminal-standalone`, and `automations` to `ROUTES`, and rewrite all relative `href=`/`src=` attributes (excluding `http:`, `https:`, `data:`, `#`, `/`) to root-relative `/...`.
3. In `scripts/compress_dist_web.mjs` and `scripts/emit_dist_manifest.mjs`:
   - Recursively compress all `.html`, `.js`, `.mjs`, `.css`, `.svg`, `.json`, `.wasm`, `.webmanifest` files >= 1024 bytes in `dist/web/` at Brotli quality 11 / Gzip level 9.
   - Fail `emit_dist_manifest.mjs` with non-zero exit if `CSG_CACHE_NAME` is not found in `dist/web/sw.js`, and use Brotli quality 11 for `sw.js.br`.

### Spec 5: Portability, Security Hardening, and Test Coverage (Fixes P1-1, P1-3, P1-10, P1-11, P1-12, P1-13, P1-14, P1-15)
1. Replace all hardcoded `/home/dev/...` paths with `path.resolve(__dirname, ...)` / `os.homedir()` / environment variables (`POWERMOUSE_DIST`, `ANDROID_NDK_BIN`, `KRUNKNATIVE_DIR`, `HOLYWISP_MCP_BIN`, `CHROME_BIN`).
2. In `tools/perf/verify_perf_budgets.mjs`: add `-lsqlite3` to `csg_perf_bench` link args, compare source mtimes before skipping rebuild, and fail cleanly if Chrome is unavailable.
3. Wire `tools/perf/test_chat_store.mjs` into `Makefile` `test`, add `test-routes` and `test-perf` targets, expand `tests/test_wasm.mjs` to test `csg_wasm_qr_*`, `csg_wasm_net_rx`, `csg_wasm_tick`, and `csg_wasm_idle_ticks`, and add `/files` + `/terminal-standalone` to `tests/test_web_routes.mjs`.
4. Fix `tests/test_ide_core.c:200` to use a PID-unique temp path (or in-memory buffer), add `path.resolve` + trailing `path.sep` containment checks in `tests/test_web_routes.mjs`, `tools/perf/headless_harness.mjs`, and `tools/dump_parity.mjs`, and add `[ ! -L "$EXTRACTED_BIN" ]` in `install.sh:209`.
5. In `tools/generate_parity_checklist.mjs`: key line-offset cache by file path (not `text.length`). In `tools/proof_resolver.mjs`: remove `"test_"` from extension list and require symbol definitions/registrations rather than raw substring matches. In `parity/engine/diff_engine.mjs`: improve Tier 5 matching using `(tag, role, normalized text, relative bounding-box IoU)` to eliminate false-positive `:nth-of-type()` churn.
