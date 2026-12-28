# Upstream Antigravity chat host (opt-in)

This directory provides an opt-in conversation host at `/ui/upstream_host/` that loads Antigravity's real upstream `main.js` bundle together with the verbatim stylesheets (`/assets/css/jetbox.css`, `/assets/css/compiled_tailwind.css`, `/assets/css/live.css`) inside an isolated, cleanly-unmountable same-origin iframe container.

The default CantSeeGravity route (`/`) is unchanged.

## Files

- `web/ui/upstream_host/index.html`: bare host shell with `#csg-upstream-host-root` and anti-flash `color-scheme` bootstrap. Zero invented chrome or custom widgets.
- `web/ui/upstream_host/upstream_chat_host.js`: ES module implementing `createUpstreamChatHost(containerEl, baseOptions)` and exposing `window.CSGUpstreamChatHost` when loaded via `index.html`.

## ConnectRPC wiring

Before `main.js` evaluates inside the conversation iframe, `upstream_chat_host.js` wraps `frameWin.fetch` (and `EventSource`) to rewrite ConnectRPC calls under:

- `/exa.language_server_pb.LanguageServerService/*`
- `/exa.seat_management_pb.SeatManagementService/*`

onto the configured `rpcBase` (default `/api/connectrpc`, which proxies to `csg_orch_daemon.c` and `src/orchestrator/csg_orch_connectrpc.c`), attaches `x-codeium-csrf-token` when provided, and binds every request to a per-conversation `AbortController`.

## Mount and unmount lifecycle

Each mounted conversation runs in its own iframe JS realm:

1. `mount(conversationId, options)` tears down any prior conversation first, creates a fresh `<iframe>`, populates `#root` and the verbatim stylesheets, installs the ConnectRPC/resource shim and `window.__APP_CONFIG__` + `window.process`, sets `/c/<conversationId>` in iframe history, and appends `prism_bundle.js` and `main.js`.
2. `switchConversation(nextConversationId, options)` invokes `mount(...)`, which deterministically runs `unmount()` on the previous chat before booting the next.
3. `unmount()` aborts the master `AbortController` (cancelling all pending ConnectRPC unary/streaming fetches), clears every tracked `setTimeout`, `setInterval`, and `requestAnimationFrame`, disconnects tracked `MutationObserver`/`ResizeObserver`/`IntersectionObserver` instances, closes tracked `EventSource`/`WebSocket` handles, removes tracked `window`/`document` listeners, empties `#root`, navigates the iframe to `about:blank` to release the realm, and removes the iframe node.

## js2wasm daemon API helpers

`createUpstreamChatHost` exposes four same-origin JSON helpers that talk to `csg_orch_daemon.c` under `/api/js2wasm/*` with `credentials: "include"` and `X-CSG-CSRF: "1"`:

- `getJs2WasmStatus()` (`GET /api/js2wasm/status`): reads `{ ok, enabled, warm_count, active_bytes, max_warm, runner }`.
- `switchJs2WasmChat(convId, script)` (`POST /api/js2wasm/switch`): sends `{ id, script? }` to switch or warm the active chat slot. Called non-blocking on `mount()` when enabled.
- `dispatchJs2WasmEvent(nodeId, eventMask, payload)` (`POST /api/js2wasm/dispatch`): sends `{ node_id, event_mask, payload }` to dispatch a VDOM event into the active slot.
- `evictJs2WasmIdle()` (`POST /api/js2wasm/evict`): evicts idle warm slots. Called with `keepalive: true` on `destroy()` and `pagehide` / `beforeunload` teardown.

If the daemon returns `404` or `enabled: false`, the helpers return a fallback object (`{ ok: false, enabled: false, fallback: true }`) and stop sending further `/api/js2wasm/*` requests so the opt-in host runs without errors when the runner is absent.

## URL parameters

- `c` or `conversation`: initial conversation UUID to mount.
- `rpcBase`: ConnectRPC base prefix (default `/api/connectrpc`; pass `/` to call `/exa.*` directly).
- `js2wasmBase`: js2wasm API base prefix (default `/api/js2wasm`).
- `js2wasm=0`: disable automatic `/api/js2wasm/*` lifecycle sync on mount and teardown.
- `bundleUrl`: path to upstream `main.js` (default `/parity/reverse/bundles/main.js`).
- `prismUrl`: path to upstream `prism_bundle.js` (default `/parity/reverse/bundles/prism_bundle.js`).
- `hostTheme`: `dark` or `light` (defaults to `prefers-color-scheme`).
- `automount=0`: skip automatic initial mount so a parent controller can call `window.CSGUpstreamChatHost.mount(id)` explicitly.
