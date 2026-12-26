# Slice 18 Parity Inventory: Astro SSR & C11/WASM Web Entry

Audit date: 2026-12-26
Slice: Slice 18 (`astro-ssr-web-entry`)
Scope: `web/astro/`, `src/web/`, `dist/server/`
Reference baseline: Antigravity 2.43.1 (`parity/dom/live_rip/`, `parity/engine/snapshots/ref/`, `parity/reverse/bundles/main.js`, `docs/parity/interactive-wiring-inventory.md`)

---

## 1. Files & Line Counts

Total: 21 files, 3,768 lines.

| File | Lines | Role |
|---|---:|---|
| `web/astro/ssr_server.mjs` | 183 | Production Node `http` SSR server (port 23104), auth verification, session cookie minting, HTML injection, `/health` |
| `web/astro/src/lib/ssr_state.mjs` | 615 | SSR state fetcher, HMAC session cookie mint/verify, sanitizer, HTML fragment renderers, shell template injector |
| `web/astro/astro.config.mjs` | 19 | Astro 5 server config (`output: "server"`, `@astrojs/node` standalone, port 4321, `checkOrigin: false`) |
| `web/astro/package.json` | 10 | Astro 5 + `@astrojs/node` manifest (unused by `Makefile` build) |
| `web/astro/cantseegravity-ssr.service` | 20 | Systemd unit running `/usr/bin/node /srv/cantseegravity/server/entry.mjs` |
| `web/astro/src/pages/index.astro` | 25 | Astro SSR route for `/` and `/?c=<id>` |
| `web/astro/src/pages/c/[id].astro` | 22 | Astro SSR route for `/c/<id>` |
| `dist/server/entry.mjs` | 183 | Byte-for-byte copy of `web/astro/ssr_server.mjs` (copied by `Makefile:172`) |
| `dist/server/src/lib/ssr_state.mjs` | 615 | Byte-for-byte copy of `web/astro/src/lib/ssr_state.mjs` (copied by `Makefile:173`) |
| `dist/server/cantseegravity-ssr.service` | 20 | Byte-for-byte copy of `web/astro/cantseegravity-ssr.service` (copied by `Makefile:175`) |
| `dist/server/src/lib/shell.html` | 535 | Byte-for-byte copy of `dist/web/index.html` (copied by `Makefile:174`), SSR injection template |
| `src/web/csg_app_ui.h` | 78 | C11 web app + HMR snapshot struct (`csg_hmr_state_t`, `csg_web_app_t`, `csg_hmr_surface_id_t`) |
| `src/web/csg_app_ui.c` | 377 | C11 prototype VDOM UI renderer (29 nodes), event handler, tick loop, HMR snapshot/rehydrate/remount |
| `src/web/csg_wasm_entry.c` | 162 | WASM32-WASI reactor entry point exporting 24 `csg_wasm_*` symbols (VDOM, net, HMR, ports, QR) |
| `src/web/csg_vdom.h` | 116 | Zero-alloc double-buffered C11 VDOM types, binary patch opcodes, surface registry API |
| `src/web/csg_vdom.c` | 351 | Zero-alloc VDOM builder, binary patch diff/commit engine, idle tick, event dispatch, surface mount |
| `src/web/csg_uikit.h` | 85 | Shared static-const `csg_uikit_surface_t` descriptor contract and canonical 20-surface ID enum |
| `src/web/csg_ports_registry.h` | 24 | Header for `csg_web_register_all_ports()` |
| `src/web/csg_ports_registry.c` | 27 | Registers 10 ported UIKit surfaces (IDs 10..19) into static VDOM registry |
| `src/web/csg_remote_surface.h` | 103 | C11 Remote Devbox + Trusted Device + HolyWisp MCP + Sync surface structs and API |
| `src/web/csg_remote_surface.c` | 198 | C11 Remote Devbox state transitions and VDOM render helper (unwired in WASM entry) |

---

## 2. Implemented & Verified 1:1

1. **Zero-leak HTTP response headers (`web/astro/src/lib/ssr_state.mjs:15-25`, `ssr_server.mjs:136-152`)**:
   - `NO_STORE_HEADERS` emits all required anti-caching and security headers: `Cache-Control: private, no-store, no-cache, must-revalidate, max-age=0`, `Pragma: no-cache`, `Expires: 0`, `Vary: Cookie, Authorization`, `Surrogate-Control: no-store`, `CDN-Cache-Control: no-store`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff`.
   - Query-string `?token=` rejection returns HTTP 401 (`query_token_rejected`) in `ssr_server.mjs:39-47`.
2. **SSR sanitizer (`ssr_state.mjs:27-53`)**:
   - Recursively strips keys matching `SECRET_KEY_RE` (`token`, `secret`, `cookie`, `password`, `api_key`, `csrf`, `sync_words`, `oauth`, `credential`, `private_key`, `session_id`, `authorization`) plus `path`, `folder_uri`, `workspace`, `workspace_uris`.
   - Redacts inline `/home/`, `/Users/`, `/root/` filesystem paths to `[redacted-path]`.
   - Escapes `<` and `>` to `\u003c` / `\u003e` before injecting `<script id="__CSG_SSR_STATE__" type="application/json">`.
3. **HMAC-SHA256 session cookie verification (`ssr_state.mjs:55-122`)**:
   - Uses 32-byte key (`CSG_SSR_HMAC_KEY` or `0600` file `/tmp/csg_ssr_hmac.key`), 30-day TTL, timestamp skew check (`+300s`), and `crypto.timingSafeEqual`.
   - Sets `HttpOnly; SameSite=Strict; Max-Age=2592000` (and `Secure` outside plain loopback).
4. **Pinned-only browser tabstrip SSR (`ssr_state.mjs:411-443`)**:
   - Emits `.agy-tab` elements exclusively for pinned conversations, with `lil xan` (`cc2d7e88-3b3b-467b-84ff-d5587c44944c`) sorted first, relative age (`agy-tab-age`) or working spinner (`agy-tab-status--working`), `data-active`, `aria-selected`, and close button (`agy-tab-close`).
   - Zero placeholder `New Conversation` tabs in `dist/server/src/lib/shell.html:196-198`.
5. **Shell structural chrome parity (`dist/server/src/lib/shell.html`)**:
   - Preserves verbatim `#agy-browser-tabstrip`, `#agy-shell` (no `bg-background` hiding the WebGL Threads canvas), `#agy-inset-shell`, `#top-left-cluster`, `#sidebar-split`, `#sidebar-pane`, `#sidebar-sash` (left 252px), `#aux-pane-split`, `#main-sheet`, `#agy-home`, `#agent-input-box`, `#aux-side-panel-wrap`, and hover-only `Ctrl+N` shortcut keycap (`hidden group-hover/sidebar-button:inline-flex`).
6. **Zero-alloc C11 VDOM & WASM reactor (`src/web/csg_vdom.c`, `src/web/csg_wasm_entry.c`)**:
   - Strict zero-heap-allocation double-buffered VDOM (`trees[2]`), compact binary patch stream (`CREATE_ELEM`, `SET_TEXT`, `SET_ATTR`, `REMOVE_ATTR`, `SET_STYLE`, `REMOVE_NODE`, `CLEAR_ROOT`), no-alloc idle tick (`csg_vdom_idle_tick`), and 24 exported WASM functions including QR encoder (`csg_wasm_qr_*`) and HMR snapshot/rehydrate (`csg_wasm_hmr_*`).
7. **Systemd hardening (`web/astro/cantseegravity-ssr.service`)**:
   - Runs bound to `127.0.0.1:23104` with `NoNewPrivileges=true`, `ProtectSystem=strict`, `PrivateTmp=true`, `Restart=always`.

---

## 3. Exact Visual/Layout/CSS/DOM Discrepancies (P0/P1/P2)

### P0 (Critical Security / Parity / Rendering Defects)

1. **[P0] Unauthenticated session minting bypass in `POST /api/ssr/session` and `POST /_ssr/session` (`web/astro/ssr_server.mjs:50-124`)**:
   - The endpoint checks only `X-CSG-CSRF: 1`, `Sec-Fetch-Site !== cross-site`, `isOriginAllowedForSession(req)`, and `GET ${ORCH_URL}/api/remote/info === 200`. It does NOT verify any user credential, OAuth token, passkey, or trusted-device token before minting a valid 30-day `csg_session` HMAC cookie.
   - Any unauthenticated browser visiting the public origin can `fetch("/api/ssr/session", { method: "POST", headers: { "X-CSG-CSRF": "1" } })` and immediately obtain an authenticated SSR session, bypassing zero-leak anonymous SSR isolation.
2. **[P0] Personal account & host metadata leaked in anonymous SSR HTML (`web/astro/src/lib/ssr_state.mjs:593-605`, `dist/server/src/lib/shell.html:293-336,435`)**:
   - When `!safeState.authenticated`, `injectSsrIntoShellHtml()` strips `tickletickets@outlook.com` and `Darcy Reed`, but leaves:
     - `src="/assets/images/darcy-avatar.8e9769ba.png"` (`shell.html:332`)
     - `data-active-account="acct-primary"` (`shell.html:316`)
     - `SSH: devbox` and `aria-label="Remote host switcher: SSH: devbox"` (`shell.html:293-295`)
     - `cantseegravity` workspace label (`shell.html:435`)
     - `data-account-email=""` attribute shell (`shell.html:317`).
3. **[P0] SSR active chat HTML diverges completely from Antigravity 2.43.1 (`web/astro/src/lib/ssr_state.mjs:489-510`)**:
   - `renderActiveChatHtml()` emits synthetic `data-testid="user-message"`, `data-testid="user-message-bubble"`, and `data-testid="agent-response"` containers with raw escaped plain text (`whitespace-pre-wrap`).
   - Missing vs `parity/dom/live_rip/chat_thread.html`: markdown formatting, inline code chips (`display: inline`), fenced code blocks with copy bar, `worked-for-collapsible` tool groups, `sidecar://` (`Open the Swarm UI`) and `conversation://` links, `M`-badge file links, image/file attachments, and the 4-icon response action bar. Causes full layout flash when `chat_renderer.js` hydrates.
4. **[P0] C11 `csg_app_ui.c` renders a 29-node legacy prototype DOM instead of Antigravity 2.43.1 (`src/web/csg_app_ui.c:121-271`)**:
   - Emits `.csg-shell`, `.csg-header`, `.csg-brand` ("CantSeeGravity"), `.csg-btn` ("Hide Sidebar", "Light Theme"), 8 flat panel buttons, `<pre class="csg-message">`, `<input placeholder="Ask CantSeeGravity...">`, `<button>Send</button>`, and `<footer>msgs=... commits=... allocs=0</footer>`.
   - Zero parity with Antigravity `#agy-shell`, `#agy-browser-tabstrip`, `#sidebar-pane`, `#agent-input-box`, or Tailwind/Antigravity class hierarchy.

### P1 (High Structural / DOM / CSS Discrepancies)

5. **[P1] Missing SVG sprite symbol `#csg-icon-03` in `dist/server/src/lib/shell.html:269,281`**:
   - Both `#projects-section-header` and `#conversations-section-header` render `<svg><use href="#csg-icon-03" /></svg>` for their collapse chevrons, but the inline `<svg>` sprite (`shell.html:165-182`) defines 16 symbols (`72, 70, 33, 00, 01, 02, 04, 05, 76, 77, 78, 82, 84, 85, 86, 87`) and omits `csg-icon-03`. Section collapse chevrons render blank.
6. **[P1] SSR sidebar conversation/project rows miss Antigravity attributes & hover styling (`web/astro/src/lib/ssr_state.mjs:445-487` vs `parity/dom/live_rip/sidebar.html`)**:
   - Real Antigravity `conversation-row-sidebar` carries `data-cascade-id`, `data-pinned`, `data-subtext`, `data-selected`, `[-webkit-touch-callout:none]`, `hover:![--row-bg:var(--sidebar-muted)]`, and `style="--row-bg: var(--sidebar);"`.
   - `renderConversationsHtml()` omits all of those, uses `data-conv-id`, and filters out all project-scoped conversations (`!proj && !ws`), leaving project children empty until client hydration.
   - `renderProjectsHtml()` uses an inline Lucide folder SVG instead of Antigravity's Material Symbols `#csg-icon-76` folder icon and omits expand chevron + nested conversation rows.
7. **[P1] Dead SSR breadcrumb replacement (`web/astro/src/lib/ssr_state.mjs:580-589`)**:
   - `injectSsrIntoShellHtml()` searches for `id="csg-top-breadcrumb"></span>`, which does not exist anywhere in `dist/server/src/lib/shell.html`.
   - Line 581 also checks `p.id === activeId` without `p.conversation_id === activeId` (inconsistent with `fetchSsrState` line 369).
8. **[P1] Header toolbar DOM mismatch vs `parity/dom/live_rip/header.html` (`dist/server/src/lib/shell.html:353-399`)**:
   - Live Antigravity `pane-titlebar-toolbar` has `style="transition: padding-right 500ms var(--ease-expo-out), opacity 80ms ease-out; padding-right: max(8px, calc(var(--right-cluster-width, 44px) - 4px - var(--aux-pane-width) - var(--card-gap-right, 0px)));"` and uses Material Symbols puzzle SVG (`viewBox="0 -960 960 960"`) for `titlebar-extension-shortcut` (`Hotbox`).
   - `shell.html` omits the dynamic `padding-right` calc and replaces the Hotbox icon with a custom multi-gradient cone SVG (`#jb-cone`).
9. **[P1] C11 VDOM fixed buffer caps silently truncate Antigravity DOM (`src/web/csg_vdom.h:14-21`)**:
   - `CSG_VDOM_MAX_NODES = 128`, `CSG_VDOM_MAX_ATTRS = 8`, `CSG_VDOM_VAL_MAX = 96`, `CSG_VDOM_TEXT_MAX = 160`, `CSG_VDOM_PATCH_CAP = 16384`.
   - Antigravity Tailwind `class` strings routinely exceed 250-350 chars (`shell.html:243,453,465`), which `csg_vdom_attr()` silently truncates at 95 bytes, breaking styling when mounting real UIKit surfaces.

### P2 (Medium / Operational / Minor Discrepancies)

10. **[P2] SSR `loadShellTemplate()` caches `shell.html` indefinitely (`web/astro/src/lib/ssr_state.mjs:512-523`)**:
    - Once read, `cachedShellHtml` is never invalidated on file mtime change; deploying a new `shell.html` without restarting `cantseegravity-ssr.service` serves stale HTML.
11. **[P2] Inconsistent conversation ID validation regexes (`web/astro/src/lib/ssr_state.mjs:184,231,341`)**:
    - `parseLastConvCookie` and `fetchSsrState` enforce `/^[0-9a-f-]{8,64}$/i`, while `fetchActiveTurns` allows `/^[a-zA-Z0-9_-]+$/`.
12. **[P2] `shell.html` hardcodes dark Christmas theme & `NewRun` attributes before hydration (`dist/server/src/lib/shell.html:2,158`)**:
    - `data-csg-theme="christmas"`, `class="dark ..."`, and `style="color-scheme: dark;"` are static; users who selected `stock-light` or `stock-dark` experience a dark-mode flash before client JS applies preferences.
13. **[P2] `web/astro/astro.config.mjs` sets `security.checkOrigin: false` and `port: 4321`**:
    - Diverges from production `ssr_server.mjs` (port 23104, explicit Origin/CSRF checks).

---

## 4. Broken/Unwired/Partial Features & Missing Antigravity Systems

1. **Astro framework is bypassed in production (`Makefile:170-175`, `web/astro/src/pages/*.astro`)**:
   - `web/astro/package.json`, `astro.config.mjs`, `src/pages/index.astro`, and `src/pages/c/[id].astro` are never built or run by `Makefile`. Production `dist/server/entry.mjs` is a direct copy of the standalone Node `http` script `web/astro/ssr_server.mjs`.
   - Because `pages/*.astro` are unused, they have drifted from `ssr_server.mjs`: they do not reject `?token=`, do not emit `X-CSG-SSR*` headers, do not expose `/api/ssr/session` or `/health`, and `c/[id].astro` omits `lastConvCookie`.
2. **Dead/unwired `csg_remote_surface.c` in WASM build (`Makefile:24`, `src/web/csg_remote_surface.c`)**:
   - Compiled into `cantseegravity.wasm` but never called by `csg_app_ui.c` or `csg_wasm_entry.c`. Only exercised by `tests/test_web.c`.
   - Hardcodes `https://cantseegravity.int.eli.gift/api/remote/devbox` (`csg_remote_surface.c:56`), hardcoded node IDs `900..917`, and caps rendered MCP tools at 8 despite `CSG_REMOTE_MAX_TOOLS = 16`.
3. **Partial UIKit surface registry (`src/web/csg_ports_registry.c`, `src/web/csg_uikit.h`)**:
   - `csg_web_register_all_ports()` registers only the 10 port surfaces (`CSG_SURF_ID_TABSTRIP_PORT` 10 through `CSG_SURF_ID_HMR` 19). Core surfaces 1..9 (`SHELL`, `COMPOSER`, `CHAT`, `MENUS`, `SETTINGS`, `SIDEBAR`, `ACCOUNTS`, `AGENTS`, `HEADER`) are never registered in `src/web/`.
   - `csg_vdom_mount_surface()` (`src/web/csg_vdom.c:236-252`) ignores `surface->tokens`, `surface->events`, and node layout geometry (`x, y, w, h`).
4. **No-op per-surface HMR remount (`src/web/csg_app_ui.c:371-377`)**:
   - `csg_web_app_hmr_remount_surface(app, surface_id)` casts `(void)surface_id;` and re-renders the entire prototype shell instead of remounting the targeted surface.
5. **Dead `isRequestAuthenticated()` export (`web/astro/src/lib/ssr_state.mjs:153-171`)**:
   - Uncalled legacy regex check (`csg_session=[A-Za-z0-9._-]{16,}`) without HMAC verification; should be removed to prevent accidental use.
6. **Unwired controls in `dist/server/src/lib/shell.html` (cross-referenced with `docs/parity/interactive-wiring-inventory.md`)**:
   - `window-control-minimize`, `window-control-maximize`, `window-control-close` (`shell.html:199`) - no listeners in live shell.
   - `#nav-back-button` and `#nav-forward-button` (`shell.html:218`) - disabled with zero listeners.
   - `New conversation in section` button (`shell.html:284`) - zero listeners.
   - `#titlebar-open-editor` (`shell.html:359`) - zero listeners; `editor_renderer.js` not loaded.
   - `#csg-composer-seasonal-hat`, `holiday-hat-close-button`, `holiday-hat-celebrate-button` (`shell.html:418-424`) - zero listeners in live shell.
   - `#csg-shell-mic` (`shell.html:471`) - zero listeners; `composer_voice_ext.js` not loaded.
   - 8 orphaned UI modules not loaded by `shell.html` / `csg_runtime.js` / `shell_hydrate.js`: `qr_sync_modal.js`, `chrome_controller.js`, `context_menus.js`, `accounts.js`, `mcp_surface.js`, `editor_renderer.js`, `dialogs_registry.js`, `shortcuts_dispatcher.js`.
7. **Missing SSR routes for Antigravity views**:
   - `ssr_server.mjs` only handles `/`, `/index.html`, `/c/*`, `/api/ssr/session`, `/_ssr/session`, and `/health`. Direct navigations to `/customizations` (linked by `#plugins-button` in `shell.html:252`), `/automations`, `/settings`, or `/mobile` return HTTP 404 from the SSR server.

---

## 5. C11 / Mobile / Native Desktop Parity Gaps

1. **Mobile SSR & responsive shell gap**:
   - `ssr_server.mjs` does not detect mobile viewports/user-agents or serve `web/mobile/index.html`; `/mobile` returns 404 from SSR.
   - `dist/server/src/lib/shell.html` locks desktop chrome on first paint: fixed 36px `#agy-browser-tabstrip`, fixed `left: 252px` `#sidebar-sash`, desktop window controls, and `maximum-scale=1.0` viewport meta (disables pinch-zoom accessibility on mobile).
   - `csg_vdom.h` supports only 4 desktop DOM event types (`CLICK`, `INPUT`, `SUBMIT`, `KEYDOWN`) with a single `handler_id` per node; zero touch, pointer, swipe, focus/blur, contextmenu, or scroll event bindings.
2. **Native C11 desktop boot vs Web SSR divergence**:
   - Web SSR pre-populates pinned tabs, projects, conversations, models, and active turns via `ssr_state.mjs` into `shell.html` + `__CSG_SSR_STATE__`.
   - C11 `src/web/` (`csg_app_ui.c` + `csg_wasm_entry.c`) has no consumer for `__CSG_SSR_STATE__` or `~/.cache/cantseegravity/boot_snapshot.json`, and does not hydrate from SSR DOM nodes; it renders an unrelated 29-node scratch tree into `g_ide_arena[256KB]`.
3. **WASM 32-bit timestamp & scratch limits (`src/web/csg_wasm_entry.c:44,28`)**:
   - `csg_wasm_tick(uint32_t now_ms, float dt_sec)` takes a 32-bit unsigned millisecond timestamp (overflows if JS passes `Date.now()` instead of `performance.now()`, and wraps after 49.7 days).
   - `g_scratch` is fixed at 4,096 bytes, limiting any single event payload, network packet, or HMR snapshot exchanged across the WASM boundary.
   - `csg_wasm_init` hardcodes `CSG_WEB_BACKEND_WEBTRANSPORT` and peer ID `1u`, without runtime fallback negotiation for WebSocket-only mobile browsers (e.g. iOS Safari WebKit).
4. **C11-vs-JS UI identity gap**:
   - Because `src/web/csg_app_ui.c` does not mount the canonical `src/uikit/` surfaces (and `csg_vdom.h` truncates Tailwind classes at 95 bytes and node count at 128), the C11/WASM VDOM cannot drive the real Antigravity shell DOM; live rendering relies entirely on JS (`shell_hydrate.js` + `chat_renderer.js`), leaving WASM responsible only for background tick, transport glue, QR encoding, and stub HMR state.
