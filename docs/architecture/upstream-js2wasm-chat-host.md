# Upstream JS2WASM and WebView chat host architecture

This document defines how the CantSeeGravity C11 desktop application can host Antigravity's real upstream `main.js` conversation bundle with bounded memory per chat, using either:

1. `powerMouse`'s Cranelift-JIT `js2wasm` backend (`libjs2wasm_runner.a` + `rw_js2wasm_backend.c`), or
2. `powerMouse`'s native OS WebView host (`stomp-webview`) loading `/ui/upstream_host/`.

Both paths route all chat RPC traffic to CantSeeGravity's local C11 ConnectRPC implementation (`src/orchestrator/csg_orch_connectrpc.c` and `src/orchestrator/csg_orch_daemon.c`) with zero V8, zero `libnode`, and zero `npm`/`npx`.

## Concrete source inventory

CantSeeGravity:

- `src/app/csg_main.c`: C11 native entry point with static `g_ide_arena` and synchronous `boot_snapshot.json` startup.
- `src/orchestrator/csg_orch_connectrpc.c`: 20 core `LanguageServerService` ConnectRPC handlers plus delegates for `SeatManagementService` and the extended `LanguageServerService` batch (307 routes total).
- `src/orchestrator/csg_orch_daemon.c`: local HTTP/SSE daemon handling `POST /exa.language_server_pb.LanguageServerService/<Method>` via `csg_orch_connectrpc_dispatch`.
- `web/ui/upstream_host/index.html` and `web/ui/upstream_host/upstream_chat_host.js`: opt-in browser conversation host mounting upstream `main.js` + `compiled_tailwind.css` + `live.css` + `jetbox.css` inside a cleanly-unmountable iframe realm wired to `/api/connectrpc`.
- `parity/reverse/bundles/main.js` and `parity/reverse/bundles/index.html`: captured upstream Antigravity `2.43.1` bundle and boot HTML.

`powerMouse` (`/home/dev/src/powermouse`):

- `/home/dev/src/powermouse/native/stomp-remote-worker/rw_session.h`: C session API (`rw_init`, `rw_shutdown`, `rw_session_create`, `rw_session_destroy`, `rw_eval_script`, `rw_dispatch_binary`).
- `/home/dev/src/powermouse/native/stomp-remote-worker/rw_js2wasm_backend.c`: C11 host runtime binding `Js2wasmHostBindings` (17 `__rw_*` globals and 8 `env::vdom_*` imports), per-session event loop, timer/rAF/rIC queues, fetch stream abort flags, `rw_session_abort`, `run_cache_prewarm`, and `malloc_trim(0)` reclamation.
- `/home/dev/src/powermouse/native/stomp-remote-worker/Makefile`: links `libjs2wasm_runner.a` with `-lcurl -lcrypto -lz -ldl -lm -lpthread` and enforces `check_no_v8` (fails the build if any `v8::` or `libnode` symbol is present).
- `/home/dev/src/powermouse/rust/js2wasm_runner/src/lib.rs`: compiles JS to MVP WebAssembly via `js2wasm` and lowers it to native code via `cranelift-jit`. Exposes `SharedCompiledModule` (process-wide immutable JIT code cache parameterized by `vmctx: *mut VmContext`) and the C ABI (`js2wasm_session_create`, `js2wasm_session_eval`, `js2wasm_session_call_global`, `js2wasm_session_memory_bytes`, `js2wasm_session_terminate`, `js2wasm_session_destroy`).
- `/home/dev/src/powermouse/rust/js2wasm_runner/src/wasm_engine.rs`: `WasmLimits` with `DEFAULT_WASM_MAX_MEMORY_BYTES` (`512 * 1024 * 1024`), fuel budgets, and epoch deadlines.
- `/home/dev/src/powermouse/native/stomp-webview/stomp_webview.c`, `stomp_native_pool.h`, `stomp_native_pool.c`: native OS WebView host (WebKitGTK 4.1 on Linux, WebView2 on Windows, WKWebView on macOS) with `--ephemeral` context, `--driver` JSON-RPC stdio control, and `window.__stompNative` pthread fetch pool.

## Path A: Embedded C desktop host via powerMouse JS2WASM

### Why one `rw_session` per mounted conversation

Upstream `main.js` (~15.8 MB) initializes global React roots, timers, and ConnectRPC subscriptions against `document.getElementById("root")` and `window.__APP_CONFIG__`. Running multiple conversations inside one shared JS heap accumulates uncollected closures and DOM nodes over time.

Instead, the C desktop shell maps one active conversation to one isolated `rw_session` (which owns one `Js2wasmSession` linear memory and one `rw_render_ctx` VDOM tree):

1. **Process startup (`rw_init`)**:
   - `run_cache_prewarm()` in `rw_js2wasm_backend.c` compiles the bootstrap shims once into `SharedCompiledModule` (`js2wasm_runner/src/lib.rs`).
   - Compiled Cranelift machine code is immutable and shared across sessions because every compiled function takes `vmctx: *mut VmContext`.
   - `main.js` is compiled into the shared module cache on first conversation mount; subsequent conversation mounts reuse the compiled code and allocate only a fresh per-session `VmContext` linear memory.
2. **Conversation mount**:
   - Call `rw_session_create(store, send_fn, log_fn, user_data)`.
   - Inject `window.__APP_CONFIG__`, `window.process`, and the ConnectRPC `fetch` binding via `rw_eval_script` so `rw_fetch_async` routes `/exa.language_server_pb.LanguageServerService/*` and `/exa.seat_management_pb.SeatManagementService/*` directly to `csg_orch_connectrpc_dispatch()` in-process (or over loopback to `csg_orch_daemon` on `127.0.0.1:23103`).
   - Evaluate `main.js` in that session; DOM mutations flow through the 8 `env::vdom_*` imports (`vdom_get_by_id`, `vdom_create_el`, `vdom_append_child`, `vdom_set_text`, `vdom_get_text`, `vdom_set_attr`, `vdom_get_attr`, `vdom_add_listener`) into `stomp-render` (`sr_dom`, `sr_style`, `sr_layout`, `sr_paint`).
3. **Memory ceiling and watchdog**:
   - Poll `js2wasm_session_memory_bytes(js)` on the watchdog tick and configure `WasmLimits::max_memory_bytes` to a bounded per-chat cap (recommended `128 MiB` soft alert, `256 MiB` hard ceiling; `wasm_engine.rs` default is `512 MiB`).
   - Keep at most 1 active `rw_session` per visible chat pane (no background sessions for unmounted sidebar conversations; sidebar state stays in CantSeeGravity's C11 `csg_ide_t` arena and `boot_snapshot.json`).
4. **Deterministic unload on conversation switch**:
   - Call `rw_session_abort(sess)`: sets atomic `stop`, sets `abort_flag = 1` on every `active_stream` under `fetch_mu`, calls `js2wasm_session_terminate(js)` to trap running JIT code, and broadcasts `cv`.
   - Call `rw_session_destroy(sess)`: clears callbacks, drains `pending_fetch` queue, joins the session worker thread, waits for `inflight_fetches == 0`, destroys `rw_gl_mgr`, `rw_ws_manager`, `rw_worker_manager`, `rw_webapi_state`, `rw_render_ctx`, and `Js2wasmSession`, then calls `malloc_trim(0)` (`rw_js2wasm_backend.c` line 5052) to return freed pages to the OS.

Note on QuickJS: `powerMouse`'s active native backend is Cranelift `js2wasm`, not QuickJS. If a build links QuickJS as an alternative C JS interpreter for lower JIT memory overhead on constrained devices, the same 1-session-per-chat boundary applies: allocate one `JSRuntime` + `JSContext` per mounted conversation, enforce `JS_SetMemoryLimit(rt, 128 * 1024 * 1024)` and `JS_SetInterruptHandler`, abort all pending `csg_orch_connectrpc_dispatch` requests on switch, and call `JS_FreeContext` followed by `JS_FreeRuntime` and `malloc_trim(0)`.

## Path B: Native OS WebView host (`stomp-webview`)

When full browser CSS/layout fidelity (Tailwind v4, custom properties, WebGL Threads wallpaper, and verbatim `compiled_tailwind.css` + `live.css`) is required without re-implementing CSS layout in `stomp-render`:

1. Launch `stomp-webview` (`native/stomp-webview/stomp-webview`) pointed at the local CantSeeGravity server `/ui/upstream_host/?c=<conversation_id>&rpcBase=/api/connectrpc&hostTheme=dark`.
2. Pass `--ephemeral` for zero persistent browser profile bloat, or a dedicated profile directory with `--enable-native-bridge` so `window.__stompNative` (`stomp_native_pool.c`) handles off-main-thread loopback fetches on bounded OS pthreads.
3. On conversation switch, drive `window.CSGUpstreamChatHost.switchConversation(nextId)` directly (either via host IPC or `--driver` JSON-RPC `eval`). `upstream_chat_host.js` aborts all pending ConnectRPC fetches, clears timers/observers/listeners, navigates the iframe to `about:blank`, and removes the iframe node before mounting the next conversation.
4. Read process RSS via `stomp_pool_stats()` (`rss_kb` in `stomp_native_pool.h`). If WebKitGTK/WebView2/WKWebView RSS stays above the configured high-water mark (for example `300 MiB`) after an iframe unmount, recycle the WebView instance cleanly while preserving active conversation metadata in C11 `csg_ide_t`.

## Bounded memory invariants

- Never mount more than 1 upstream `main.js` realm per visible chat viewport.
- Never cache unmounted conversation DOM trees or JS heaps in memory; reload from `csg_orch_daemon` SQLite/ConnectRPC state (`GetCascadeTrajectory`, `GetCascadeTrajectorySteps`) on re-open.
- Always abort in-flight ConnectRPC streams (`StreamAgentStateUpdates`, `StreamCascadeReactiveUpdates`) before releasing the JS realm.
- Always keep the default `/` CantSeeGravity C11/WASM UI independent of `/ui/upstream_host/`.
