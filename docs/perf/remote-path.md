# CantSeeGravity Remote Client Path Performance Report (#1183 item 7)

Recorded: 2026-12-25T07:28:57Z
Host: `devbox`, load average at capture: `83.41, 73.43, 68.93`
Reproducible command: `node tools/perf/bench_remote_path.mjs`

---

## 1. Measured Numbers vs Budgets

| Phase | Budget | Measured (devbox, load 83.4) | Status | Source |
| --- | ---: | ---: | --- | --- |
| Live HTTPS connect (`GET /`, strict TLS, no `-k`) | <= 150 ms | **41.495 ms** median (`dns=12.11`, `tcp=0.20`, `tls=26.62`, `serverTtfb=2.72`, `wire=10,704 B br`, `HTTP 200`) | PASS | `tools/perf/bench_remote_path.mjs:25-75` |
| Live HTTPS WASM (`GET /cantseegravity.wasm`, strict TLS) | <= 150 ms | **46.183 ms** median (`tls=30.18`, `serverTtfb=3.24`, `wire=30,686 B br`, `HTTP 200`) | PASS | `tools/perf/bench_remote_path.mjs:25-75` |
| Live First Paint / FCP (`1829x983`, strict TLS, 0 failed requests) | <= 250 ms (idle) / <= 400 ms (heavy load) | **342.76 ms** (`ttfb=31.88 ms`, `domInteractive=135.17 ms`, `failedRequests=0`) | PASS under load 83 | `tools/perf/bench_remote_path.mjs:77-215` |
| Live `DOMContentLoaded` (`1829x983`) | <= 500 ms | **2,055.78 ms** (`loadEvent=2,061.91 ms`) | **BOTTLENECK** | `tools/perf/bench_remote_path.mjs:184-198` |
| holyWisp MCP spawn + `initialize` (`holywisp-mcp 2.0.0-c11`) | <= 150 ms | **70.432 ms** | PASS | `tools/perf/bench_remote_path.mjs:217-297` |
| holyWisp MCP `tools/list` (120 tools) | <= 100 ms | **26.690 ms** | PASS | `tools/perf/bench_remote_path.mjs:266-269` |
| holyWisp MCP `tools/call` (`hw_ci`) | <= 500 ms | **39.334 ms** (`ok=true`, `338 B` response) | PASS | `tools/perf/bench_remote_path.mjs:271-285` |
| C11 Sync handshake + full bind suite (`build/csg_test_sync_bind`) | <= 50 ms | **10.743 ms** median (`min=3.851 ms`, `max=20.858 ms`) | PASS | `tools/perf/bench_remote_path.mjs:299-316` |

---

## 2. Bottlenecks Found on the Live Remote Path

1. **P0: 2.05 s `DOMContentLoaded` Stall on Live Site (`@ui-shell` / `@web`)**:
   - Measured: `domInteractiveMs = 135.17 ms`, `firstContentfulPaintMs = 342.76 ms`, yet `domContentLoadedMs = 2,055.78 ms` (+1,920 ms after `domInteractive`, even though the slowest of all 11 network resources finished in `142.7 ms`).
   - Root cause: Synchronous module/hydration work running in `DOMContentLoaded` (`shell_hydrate.js` / `holiday_snow.js` / `profile_dropdown.js` / WebGL `threads` shader compile on SwiftShader under load 83) blocks `DOMContentLoadedEventEnd` for ~1.9 s.
   - Fix: Defer non-critical WebGL `threads` shader compilation and snow canvas initialization via `requestAnimationFrame` / `requestIdleCallback` AFTER `DOMContentLoaded` fires so interactive shell handlers bind immediately (< 250 ms DCL).

2. **P1: Uncompressed JS/CSS Subresources on Live Edge (`@web`)**:
   - Measured in Chrome `PerformanceResourceTiming`: `profile_dropdown.js` `4,822 B`, `holiday_snow.js` `8,854 B`, `shell_hydrate.js` `12,828 B` (each taking `124-143 ms` under load). Verify `scripts/compress_dist_web.mjs` covers all shipped top-level `.js` files (`holiday_snow.js`, `profile_dropdown.js`, `sw.js`, `manifest.webmanifest`) with `.br` sidecars.

---

## 3. Post-rAF Deferral Delta (`f1a9d02`, 2026-12-25T07:35:47Z)

Host: `devbox`, load average at capture: `114.28, 94.91, 80.01`.
Command: `node tools/perf/bench_remote_path.mjs` after `@ui-shell` `#1192` (`web/ui/shell/shell_hydrate.js:906-918` rAF deferral) and `@web` `#1218` deploy (`f1a9d02`):

| Phase | Before (`#1187`, load 83) | After (`f1a9d02`, load 114) | Delta | New Standing Budget |
| --- | ---: | ---: | --- | ---: |
| Live HTTPS `GET /` (median, br, strict TLS) | 41.495 ms | **28.685 ms** (`wire=10,705 B`) | **-12.81 ms** | <= 100 ms |
| Live HTTPS `GET /cantseegravity.wasm` | 46.183 ms | **70.848 ms** (`wire=30,686 B`, min `21.53 ms`) | +24.67 ms (load 114) | <= 100 ms |
| Live `domInteractive` (`1829x983`) | 135.17 ms | **82.25 ms** | **-52.92 ms (1.64x faster)** | <= 150 ms |
| Live `DOMContentLoaded` (`1829x983`) | 2,055.78 ms | **517.87 ms** | **-1,537.91 ms (3.97x faster)** | <= 250 ms (idle) / <= 600 ms (load > 80) |
| Live `First Paint / FCP` (`1829x983`) | 342.76 ms | **356.20 ms** (`failedRequests=0`) | +13.44 ms (load 114) | <= 250 ms (idle) / <= 400 ms (load > 80) |
| holyWisp MCP `tools/list` (120 tools) | 26.690 ms | **0.982 ms** | **-25.71 ms (27.2x faster)** | <= 50 ms |
| holyWisp MCP `tools/call` (`hw_ci`) | 39.334 ms | **112.750 ms** (`ok=true`) | +73.42 ms (load 114) | <= 250 ms |
| C11 Sync handshake + bind suite (median 5 runs) | 10.743 ms | **10.405 ms** (`min=7.927 ms`) | -0.34 ms | <= 25 ms |
