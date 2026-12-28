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

## URL parameters

- `c` or `conversation`: initial conversation UUID to mount.
- `rpcBase`: ConnectRPC base prefix (default `/api/connectrpc`; pass `/` to call `/exa.*` directly).
- `bundleUrl`: path to upstream `main.js` (default `/parity/reverse/bundles/main.js`).
- `prismUrl`: path to upstream `prism_bundle.js` (default `/parity/reverse/bundles/prism_bundle.js`).
- `hostTheme`: `dark` or `light` (defaults to `prefers-color-scheme`).
- `automount=0`: skip automatic initial mount so a parent controller can call `window.CSGUpstreamChatHost.mount(id)` explicitly.
