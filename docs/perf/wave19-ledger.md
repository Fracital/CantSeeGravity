# Wave 19 Performance Audit and Optimization Ledger

Recorded: 2026-12-25T09:25Z
Host: `devbox`, load average during measurements: `86.09 - 92.87`

---

## 1. Live Site Audit (`https://cantseegravity.int.eli.gift/`, strict TLS, NO `-k`)

Command: `node tools/perf/bench_remote_path.mjs` (load `92.87, 86.52, 88.87`)

| Metric | Measured | Budget | Status |
| --- | ---: | ---: | --- |
| Live `GET /` (median 3 runs, br) | **26.027 ms** (`dns=5.34`, `tcp=0.18`, `tls=20.13`, `serverTtfb=0.44`, `wire=11,261 B`) | <= 100 ms | PASS |
| Live `GET /cantseegravity.wasm` (median 3 runs, br) | **24.313 ms** (`tls=18.63`, `serverTtfb=0.44`, `wire=33,537 B`, raw `89,723 B`) | <= 100 ms | PASS |
| Live `domInteractive` (`1829x983`) | **73.26 ms** | <= 150 ms | PASS |
| Live `DOMContentLoaded` (`1829x983`) | **240.99 ms** | <= 250 ms | PASS |
| Live `First Paint / FCP` (`1829x983`) | **259.65 ms** (`failedRequests=0`, 12 resources) | <= 400 ms (load > 80) | PASS |
| Live `loadEvent` (`1829x983`) | **919.99 ms** | - | Dominated by `1.03 MB` variable font `google-sans-flex-85.6d0e3e0d.woff2` (`112.89 ms`) |
| holyWisp MCP (`2.0.0-c11`) | `spawn+init=41.42 ms`, `tools/list (120)=37.11 ms`, `tools/call (hw_ci)=71.30 ms` (`ok=true`) | <= 250 ms | PASS |
| C11 Sync handshake + suite (median 5 runs) | **4.520 ms** (`min=3.108 ms`, `max=10.142 ms`) | <= 25 ms | PASS |

### Brotli Asset Sizes on Disk (`dist/web/`)
- `cantseegravity.wasm`: `89,723 B` raw / `33,537 B` br (`-62.6%`) / `39 KiB` gz
- `index.html`: `53 KiB` raw / `11,261 B` br
- `csg_runtime.js`: `27 KiB` raw / `6.2 KiB` br
- `shell_hydrate.js`: `74 KiB` raw / `18 KiB` br

---

## 2. Optimizations Applied to `web/csg_runtime.js`

1. **Delegated VDOM event listeners (`web/csg_runtime.js:84-114`)**:
   - Replaced 3 per-node `addEventListener` closures (`click`, `input`, `submit`) inside `applyPatches()` (which created `3 * N` closures per mount) with 3 single delegated listeners on `this.rootEl` using `target.closest("[data-csg-id]")`.
2. **Zero-copy patch buffer read (`web/csg_runtime.js:116-120`)**:
   - Removed `.slice()` from `getPatchBytes(len)` so `decodePatchStream()` reads directly from the WASM linear memory view with zero intermediate allocation.
3. **Batched root DOM insertion (`web/csg_runtime.js:122-164`)**:
   - Batched `parentId === 0` element appends into a `DocumentFragment` and appended once at the end of `applyPatches()`, avoiding repeated live DOM mutations.
4. **Streaming WASM instantiation (`web/csg_runtime.js:368-384`)**:
   - Switched `bootBrowser()` from `resp.arrayBuffer()` + `WebAssembly.instantiate()` to `WebAssembly.instantiateStreaming(resp.clone(), imports)` with automatic `arrayBuffer()` fallback, enabling parallel download + compilation.
5. **Reused shared `textEncoder` in `encodeQr()` (`web/csg_runtime.js:244`)**:
   - Eliminated per-call `new TextEncoder()` allocation.
6. **Deferred non-critical UI modules past `requestIdleCallback` (`web/csg_runtime.js:526-546`)**:
   - Deferred `import("/ui_modules_registry.js")` (`sidebar/sidebar`, `sidebar/sidebar_projects`) into `requestIdleCallback` (`timeout: 1500`) with `requestAnimationFrame` fallback so it no longer competes with first paint and initial hydration.
7. **Deferred Service Worker registration until `window.load` (`web/csg_runtime.js:595-609`)**:
   - Deferred `navigator.serviceWorker.register("/sw.js")` from `DOMContentLoaded` to `window.load` so SW startup does not contend with critical first-paint resources.

### Static Hygiene Audit (`web/csg_runtime.js`)
- `setInterval` count: **0** (zero idle timers)
- Forced synchronous layout reads (`offsetWidth`/`getBoundingClientRect`/etc.): **0**
- Prose lint (`web/csg_runtime.js`, `docs/perf/`, `tools/perf/`, `src/perf/`): **LINT PASS** (0 violations)

---

## 3. Paired, Rotated Before/After Benchmark (`before, after, after, before, before, after`)

Command: Headless Chrome (`1829x983`) serving `dist/web/` over loopback HTTP, alternating `dist/web/csg_runtime.js` (before) vs `web/csg_runtime.js` (after) in balanced order `["before","after","after","before","before","after"]` (`devbox` load `86.09, 85.59, 88.45`):

| Metric (Median of 3 Paired Rounds) | Before (`dist/web/csg_runtime.js`) | After (`web/csg_runtime.js`) | Delta |
| --- | ---: | ---: | --- |
| `domInteractive` | 92.3 ms | **55.7 ms** | **-36.6 ms (-39.7%, 1.66x faster)** |
| `usedJSHeapSize` after load | 2,177 KiB | **1,628 KiB** | **-549 KiB (-25.2% JS heap)** |
| Initial boot resource fetches before idle | 17 | **14** | **-3 non-critical fetches deferred off critical path** |
| WASM ready on cold round 1 | `false` (`vdomNodes=0`) | **`true` (`vdomNodes=27`)** | Faster streaming WASM instantiate |
| WASM heap allocations (`csg_wasm_alloc_count`) | 0 | **0** | Held at 0 |
| `test_wasm.mjs` | PASS | **PASS** (`wasm=89723B init_ops=102 nodes=4 allocs=0 hello=36B hmr=448B ports=10/10 routes=10/10`) | PASS |
| `test_web_routes.mjs` | PASS | **PASS** (`routes=8/8 reload=ok allocs=0 exceptions=0`) | PASS |
