# Slice 13 Inventory: Terminal, Browser & Remote Surfaces

Audit date: 2026-12-26
Auditor: invb-1
Scope:
- `web/ui/terminal/`
- `web/ui/browser/`
- `web/ui/remote/`
- `src/uikit/terminal/`
- `src/uikit/browser/`
- `src/uikit/remote/`

Reference baseline: Antigravity 2.43.1 (`parity/dom/live_rip/`, `parity/engine/snapshots/ref/`, `parity/reverse/bundles/main.js`, `docs/parity/interactive-wiring-inventory.md`).

---

## 1. Files & Line Counts

Total: 31 files, 39,767 lines (28 source/test/doc files totaling 9,511 lines + 3 verbatim copied reference stylesheets in `web/ui/terminal/css/` totaling 30,256 lines).

| Directory | File | Lines | Role |
|---|---|---:|---|
| `web/ui/terminal/` | `css/compiled_tailwind.css` | 16,936 | Verbatim copy of `parity/css/stylesheets/compiled_tailwind.css` (SHA-256 `b631f49d...`) |
| `web/ui/terminal/` | `css/jetbox.css` | 3,328 | Verbatim copy of `parity/css/stylesheets/jetbox.css` (SHA-256 `4374f81b...`) |
| `web/ui/terminal/` | `css/live.css` | 9,992 | Verbatim copy of `parity/css/stylesheets/live.css` (SHA-256 `3c09bc48...`) |
| `web/ui/terminal/` | `index.html` | 172 | Standalone terminal panel + sample output card HTML |
| `web/ui/terminal/` | `overview_panel.js` | 584 | Floating Overview + Subagents + Background Tasks + Goals/Artifacts panel |
| `web/ui/terminal/` | `review_diff_view.js` | 321 | Modal Review Changes unified diff viewer |
| `web/ui/terminal/` | `terminal.js` | 863 | Terminal surface controller, ANSI SGR renderer, CSG1 binary wire client |
| `web/ui/terminal/` | `terminal_append.css` | 329 | `.xterm` rules, ANSI color classes, panel chrome overrides |
| `web/ui/terminal/` | `terminal_pty_server.mjs` | 233 | Node stdlib WebSocket CSG1 shell bridge (stateless `/bin/sh -c`) |
| `web/ui/terminal/` | `terminal_shell_env.js` | 171 | `loginShellPolicy`, `loginShellEnv`, `wsl`, `window.ide`/`window.wsl` JS parity |
| `web/ui/terminal/` | `test_terminal.mjs` | 173 | Node unit tests for HTML markers, CSS hashes, CSG1 wire, shell env, overview/review |
| **Subtotal** | **11 files** | **33,102** | **(8 non-vendored files: 2,846 lines)** |
| `web/ui/browser/` | `PARITY_MATRIX.md` | 305 | 283-row Browser/Webview/Computer Actuator traceability matrix |
| `web/ui/browser/` | `browser.css` | 560 | Hand-written browser panel, omnibox, overlays, and computer live pane CSS |
| `web/ui/browser/` | `browser_actuator.js` | 1,255 | `BrowserActuatorController`, `window.agyWcvBrowser`, `window.agyComputerPreview`, `mountIntegratedBrowserWidget` |
| `web/ui/browser/` | `index.html` | 243 | Standalone actuator test console + 72-node browser aux panel |
| `web/ui/browser/` | `test_browser_actuator.mjs` | 134 | Headless Chromium CDP E2E test for `web/ui/browser/` |
| **Subtotal** | **5 files** | **2,497** | |
| `web/ui/remote/` | `index.html` | 33 | Standalone remote hub host page (fixed 1829x983 viewport) |
| `web/ui/remote/` | `remote_surface.js` | 697 | `createRemoteHubController`, SSH host/env hydration, QR sync hook, HolyWisp MCP client |
| **Subtotal** | **2 files** | **730** | |
| `src/uikit/terminal/` | `csg_terminal_shell_env.c` | 330 | C11 zero-heap `loginShellPolicy`, `loginShellEnv`, and `wsl` parsers/builders |
| `src/uikit/terminal/` | `csg_terminal_shell_env.h` | 86 | C11 shell env / WSL header and bounded structs |
| `src/uikit/terminal/` | `csg_uikit_terminal.c` | 767 | Static-const 57-node terminal/overview/review descriptor + CSG1 TR wire codec |
| `src/uikit/terminal/` | `csg_uikit_terminal.h` | 197 | Terminal UIKit node/event enums and CSG1 wire API |
| `src/uikit/terminal/` | `test_uikit_terminal.c` | 226 | C11 test for 57-node descriptor, VDOM mount, CSG1 pipe round-trip, shell env/WSL |
| **Subtotal** | **5 files** | **1,606** | |
| `src/uikit/browser/` | `csg_browser_connectrpc.c` | 528 | C11 ConnectRPC + Protobuf3 handlers for 14 Browser/ComputerViewerService RPCs |
| `src/uikit/browser/` | `csg_browser_connectrpc.h` | 120 | ConnectRPC route/state definitions for browser & computer viewer |
| `src/uikit/browser/` | `csg_uikit_browser.c` | 550 | Static-const 72-node browser descriptor + 283-row parity catalogs |
| `src/uikit/browser/` | `csg_uikit_browser.h` | 238 | Browser UIKit node/event/catalog header |
| `src/uikit/browser/` | `test_browser_connectrpc.c` | 154 | C11 test covering all 14 Browser/ComputerViewerService ConnectRPC methods |
| `src/uikit/browser/` | `test_uikit_browser.c` | 154 | C11 test covering 72 nodes, 283 catalog rows, VDOM zero-alloc mount/events |
| **Subtotal** | **6 files** | **1,744** | |
| `src/uikit/remote/` | `csg_uikit_remote.c` | 57 | Minimal 5-node static-const remote hub descriptor |
| `src/uikit/remote/` | `csg_uikit_remote.h` | 31 | Remote UIKit node/event enum header |
| **Subtotal** | **2 files** | **88** | |
| **TOTAL** | **31 files** | **39,767** | **(28 non-vendored files: 9,511 lines)** |

---

## 2. Implemented & Verified 1:1

### Terminal (`web/ui/terminal/` + `src/uikit/terminal/`)
- **Verbatim reference stylesheets**: `web/ui/terminal/css/{compiled_tailwind,jetbox,live}.css` match `parity/css/stylesheets/` byte-for-byte (verified via SHA-256).
- **CSG1 + TR binary wire framing**: `encodeCsgPacket`, `decodeCsgPacket`, `crc32`, `encodeTermWire`, `decodeTermWire` in `terminal.js:65-146` match `src/uikit/terminal/csg_uikit_terminal.c:712-767` and `src/net/csg_proto.h` (magic `0x43534731`, 28-byte header, IEEE 802.3 CRC-32, magic `0x5452` 8-byte TR header).
- **Shell env & WSL parsers**: `terminal_shell_env.js` and `csg_terminal_shell_env.{h,c}` match Antigravity `loginShellPolicy.js` (4 injected vars, 11 dropped vars, `csh`/`tcsh` stdin list, 10s wait), `loginShellEnv.js` (`_AGY_SHELL_ENV_DELIMITER_`, ANSI OSC/CSI strip), and `wsl.js` (distro list parser, docker/rancher filter, Windows <-> `/mnt/<drive>` and `\\wsl.localhost\<distro>` path conversion, shell-escaped `export` builder, 12 extra WSL skipped vars).
- **Password prompt detection regex**: `PASSWORD_PROMPT_RE` (`terminal.js:60`) matches `main.js JCe @11776900`.
- **Panel vertical resize**: `terminal.js:791-810` implements pointer-capture vertical drag clamped to `[160px, 70vh]` matching `SCe`/`ZBe`.
- **Overview panel core markup & testids**: `overview_panel.js` preserves verbatim Tailwind classes, Material Symbols SVGs, and all 15 `data-testid` anchors (`toggle-overview-panel`, `overview-panel-host`, `overview-panel-host-gutter`, `overview-panel`, `overview-panel-settled-sentinel`, `overview-panel-customize-trigger`, `overview-panel-row-{review,review-detail,review-diff-stats,files,terminal,plugins}`, `subagent-node`, `status-loading-spinner`, `subagent-stop`). Supports `localStorage` open/close persistence, 5s visibility-gated polling of `/api/overview`, collapsible Subagents/Background Tasks/Goals/Artifacts, and "See all" / "Show less" expansion.

### Browser (`web/ui/browser/` + `src/uikit/browser/`)
- **Security & policy constants**: `AGENT_DENIED_PERMISSIONS`, `POPUP_TITLE_SECURITY_LABELS`, `SCRIPT_JAIL_LOCKDOWN_CSP`, `ACTUATOR_OUTCOMES`, `validateWebviewNavigationUrl()` (blocks `javascript:`, `data:`, `vbscript:`, `file:`), and synthetic Meta/Ctrl+V paste blocking (`browser_actuator.js:14-66,731-735`) match Antigravity `asar/dist/` policy modules.
- **Same-origin iframe actuator verbs**: `wcv:navigate`, `wcv:control`, `wcv:send-mouse` (click/move/wheel), `wcv:send-key`, `wcv:insert-text`, `wcv:capture-page` (SVG foreignObject + clean DOM-canvas fallback), and `script-jail:run`/`abort` (isolated Blob Web Worker with 2s timeout) work cleanly in `browser_actuator.js`.
- **Pane lifecycle persistence**: `setPaneOpen`, `resizePane` (clamped 360..1400px), `setTabStripScroll` persist to `localStorage` (`csg.browser.paneState`).
- **C11 static-const descriptor & ConnectRPC codec**: `csg_uikit_browser.c` catalogs all 283 checklist rows (61 preload, 26 wcv, 15 verbs, 5 outcomes, 154 testids, 14 RPCs, 8 security modules) and 72 nodes; `csg_browser_connectrpc.c` implements zero-heap Protobuf3 + ConnectRPC unary/server-streaming framing for all 14 `BrowserViewerService` / `ComputerViewerService` RPCs.

### Remote (`web/ui/remote/` + `src/uikit/remote/`)
- **Credential isolation**: Every `fetch` in `remote_surface.js` uses `credentials: "include"` with zero bearer tokens, cookies, or sync seeds stored in URLs, `localStorage`, or logs.
- **Devbox hydration fan-out**: `hydrateDevboxRemote()` fetches 9 endpoints (`/api/remote/info`, `/api/conversations`, `/api/pinned`, `/api/preferences`, `/api/models`, `/api/projects`, `/api/skills`, `/api/swarms`, `/api/envs`) in parallel via `Promise.allSettled` and dispatches typed `csg:*` CustomEvents.
- **QR sync bridge**: `mintQrEnrollment()` (`/v1/trust/qr-code`), `approveQrPayload()` (`/v1/trust/qr-redeem`), and lazy `openQrPairingModal()` integrate with `/ui/dialogs/qr_sync_modal.js` and C11 WASM QR encoder when loaded.

---

## 3. Exact Visual/Layout/CSS/DOM Discrepancies (P0/P1/P2)

Summary: `P0=6`, `P1=10`, `P2=7` (23 total discrepancies).

### P0 (Critical)
- **P0-1 (`web/ui/remote/index.html:14-16`)**: Hardcodes `width: 1829px; height: 983px; overflow: hidden; background: #0c1f17; color: #fbf3e4;` on `html, body`. Completely breaks responsive/mobile and non-1829px viewports and uses off-theme colors.
- **P0-2 (`web/ui/remote/remote_surface.js:465-597`)**: `openPanel()` builds an unescaped `dlg.innerHTML` template interpolating remote API strings (`state.activeHost`, `d.label`, `d.id`, `e.name`, `h.label`, `state.activeEnv`) directly into HTML (DOM XSS risk) and uses 100% inline `style="..."` with hardcoded `position:fixed; top:50%; left:50%; z-index:2147482100` instead of Antigravity's verbatim Tailwind/popover markup (`parity/dom/live_rip/ssh_footer.html`, `dropdowns.html`).
- **P0-3 (`web/ui/terminal/review_diff_view.js:173-185`)**: Opens Review Changes as a centered modal overlay (`fixed inset-0 z-50 bg-black/60`, `max-w-6xl h-[85vh]`) instead of docking inside Antigravity's auxiliary side panel (`aux-pane-split` / `side-panel-tab-strip-scroller`, `parity/engine/snapshots/ref/aux_panel_review.json`). Missing side-by-side diff view, file card collapse/expand, and untracked vs `agentEdits` section separation.
- **P0-4 (`web/ui/terminal/terminal.js:16,563-736`, `web/ui/terminal/index.html:124-126`)**: Renders terminal as a DOM `<form><input class="csg-term-input">` prompt + `<div class="csg-term-line">` list rather than a real xterm.js buffer/canvas emulator. No cursor addressing, no alternate screen buffer (breaks vim/less/top/htop), no 256-color or 24-bit truecolor SGR, no raw keystroke or Ctrl+C/SIGINT streaming, no clickable terminal URLs.
- **P0-5 (`web/ui/browser/index.html:60-64`)**: Invalid nested interactive HTML: `<button id="browser-history-delete-item">` is nested inside `<button id="browser-autocomplete-option">`. Browsers auto-close the outer `<button>` during HTML parsing, breaking layout and event delegation.
- **P0-6 (`web/ui/browser/browser.css:44,98-99,289-290`)**: Hardcodes fixed desktop pixel widths (`--browser-panel-width: 628.8px; --browser-body-height: 935px;`, `.browser-body-stage { width: 620.8px; }`) with zero responsive media queries, causing horizontal clipping/overflow on mobile and narrow viewports (<629px).

### P1 (High)
- **P1-1 (`web/ui/terminal/index.html:11`)**: Loads `Google Sans Code` and `Google Sans Flex` from external `https://fonts.googleapis.com/...` instead of self-hosted local font assets.
- **P1-2 (`web/ui/terminal/index.html:15-50`)**: Embeds a hardcoded sample `<main>` output card (`ctest --test-dir cmake-build-release`, `100% tests passed, 0 tests failed out of 7`) and `CSG1: local-loopback` status badge above `#bottom-terminal-panel`. When embedded via `<iframe>` in the live shell's aux Terminal tab (`shell_hydrate.js:5369`, `overview_panel.js:233`), this demo card occupies the top half of the terminal pane.
- **P1-3 (`web/ui/terminal/index.html:97-111`, `terminal.js:343,760-776`)**: Adds non-Antigravity `DESIGN` header controls (`#csg-terminal-clear-design`, `#csg-terminal-maximize-design`, `#csg-terminal-running-spinner-design`) that do not exist in Antigravity 2.43.1 `SCe` panel header markup.
- **P1-4 (`web/ui/terminal/overview_panel.js:250,320`)**: Uses inline `style="width: 320px; max-width: calc(100% - 16px);"` on `overview-panel-host-gutter` and injects a fabricated `"Swarm Worker (Active session)"` spinning subagent row whenever `subagents.length === 0`.
- **P1-5 (`overview_panel.js:351`, `review_diff_view.js:164,297`, `remote_surface.js:22`, `browser_actuator.js:132,1203`)**: Hardcodes `https://cantseegravity.env.int.eli.gift` as default API base in 5 locations across all three surfaces instead of relative same-origin `""` or runtime config.
- **P1-6 (`web/ui/browser/index.html:13-29,34-46`, `browser.css:531-559`)**: Ships a dev-only `.actuator-console` left sidebar ("283/283 parity rows", `wcv:send-mouse` buttons, raw log `<pre>`) directly in `index.html`, and hardcodes a placeholder `Sandbox Preview` `.agy-tab` in `#agy-browser-tabstrip`.
- **P1-7 (`web/ui/browser/browser_actuator.js:1149-1255`)**: `mountIntegratedBrowserWidget()` uses 100% inline `style="..."` with hardcoded `#0c1f17`/`#fbf3e4` theme colors, plain ASCII `<`, `>`, `R` nav buttons, and custom `data-ibw-*` attributes rather than Antigravity's verbatim `browser-url-bar` / `browser-omnibox-pill` classes.
- **P1-8 (`web/ui/browser/index.html:54-81`)**: Uses raw Unicode glyphs (`&#8592;`, `&#8594;`, `&#8635;`, `&#8595;`, `&#9635;`, `&#8599;`, `&#128247;` emoji) for nav and URL bar buttons instead of Antigravity Material Symbols SVGs.
- **P1-9 (`web/ui/terminal/terminal.js:717-727`)**: Appends hidden dummy placeholder elements (`#terminal-split-divider-0`, `#terminal-pane-1`) to `#terminal-split-container` when not split solely to satisfy C/JS static node-set identity checks.
- **P1-10 (`web/ui/terminal/terminal.js:560-568`)**: Split divider `#terminal-split-divider-0` renders `cursor-col-resize` CSS but has zero pointer drag handlers, so split panes cannot be resized horizontally.

### P2 (Medium / Low)
- **P2-1 (`web/ui/terminal/terminal_append.css:15-39`)**: Re-declares 25 `:root` CSS variables with static dark hex values after `compiled_tailwind.css` and `live.css`, overriding light-theme or seasonal theme variables.
- **P2-2 (`web/ui/browser/browser.css:18-45,53-63`)**: Duplicates `:root` tokens and uses system font stack (`-apple-system, BlinkMacSystemFont, "Inter", ...`) instead of verbatim `compiled_tailwind.css` / `live.css` and `Google Sans Flex` / `Google Sans Code`.
- **P2-3 (`web/ui/terminal/terminal.js:520-537`)**: Process sidebar rows use ASCII `+` and `x` text buttons for Split/Kill instead of SVG icons and lack hover-reveal classes (`can-hover:opacity-0 group-hover:opacity-100`).
- **P2-4 (`web/ui/terminal/terminal.js:777-779`)**: Close button (`#bottom-terminal-panel-close`) hides `#bottom-terminal-panel` locally with no reopen control and no `postMessage` to close the host shell aux pane.
- **P2-5 (`web/ui/terminal/terminal.js:607-611`)**: `pane.draft` is recorded on `input` but never restored to `input.value` when `render()` rebuilds the DOM, silently losing unsent user input on any incoming output or state update.
- **P2-6 (`web/ui/terminal/overview_panel.js:322-343`)**: `overview-panel-row-plugins` sets `aria-haspopup="menu"` and shows a chevron, but clicking it clicks `#plugins-button` (full-page navigation) instead of opening a quick plugins popover menu.
- **P2-7 (`web/ui/remote/remote_surface.js:543`)**: Uses plain text `x`, `v`, `>` instead of Material Symbols SVGs and lacks `Escape` key or backdrop click-outside dismissal on `#csg-remote-hub-dialog`.

---

## 4. Broken/Unwired/Partial Features & Missing Antigravity Systems

### Terminal (`web/ui/terminal/`)
- **Not a real PTY (`terminal_pty_server.mjs:155-184`)**: Spawns stateless `/bin/sh -c <cmd>` per submitted line. Working directory (`cd`), shell variables, background jobs, interactive TUI apps, `TERM_OP_CREATE`, `TERM_OP_CLOSE`, `TERM_OP_RESIZE`, `TERM_OP_SPLIT`, and `TERM_OP_CLEAR` are all ignored on the server (only `TERM_OP_INPUT` is handled).
- **Orphaned CustomEvents with zero listeners in `web/`**:
  - `csg:terminal-quote` (`terminal.js:829`) and `csg:terminal-side-question` (`terminal.js:835`) dispatch inside an iframe with zero listeners in `web/`.
  - `csg:subagent-stop` (`overview_panel.js:465`) has zero listeners anywhere in `web/` (Stop Subagent button is a functional no-op).
  - `csg:open-artifact` (`overview_panel.js:436`) has zero listeners anywhere in `web/` (Artifact rows are functional no-ops).
- **Unwired Overview controls**:
  - `overview-panel-customize-trigger` (`overview_panel.js:328`) renders `aria-haspopup="menu"` with zero click listener or customization popover.
  - `terminal-password-prompt-blocked` (`terminal.js:659-705`) is never triggered automatically by incoming output (`PASSWORD_PROMPT_RE` is exported and tested, but never invoked in `handleRemoteTermMsg` or `runCommand`).
  - `/terminal-standalone` (`terminal.js:840-860`) sets `data-conversation-id`/`data-step-index` on `#standalone-terminal-view` but never fetches or renders the conversation step's terminal output, leaving `#standalone-terminal-view` empty.
- **Missing Antigravity terminal features**: `Find` in terminal (`Ctrl+F`), link/file-path click-to-open, command-block decorations, shell integration OSC 633 markers, and live Language Server `TerminalService` RPCs (`createTerminal`/`listTerminals`/`closeTerminal`/`sendTerminalInput`/`streamTerminalOutput`).
- **Missing Review Changes features (`review_diff_view.js`)**: No stage/unstage, accept/reject hunk, revert file, inline review comments, word-level diff coloring, side-by-side split view, ignore-whitespace toggle, or file search.

### Browser (`web/ui/browser/`)
- **Entire surface orphaned from live shell**: Neither `web/ui/browser/index.html` nor `mountIntegratedBrowserWidget()` (`browser_actuator.js:1149`) is imported or mounted by `web/ui/shell/shell_hydrate.js` or `web/csg_runtime.js`.
- **Stub-only event handlers (`browser_actuator.js:970-1087`)**: 15+ of the 31 wired UI buttons only call `ctrl._log(...)` without performing real actions: `browser-history-delete-item`, `webview-url-bar-draft-reopen`, `webview-url-bar-draft-discard`, `webview-url-bar-open-external`, `browser-unembeddable-open-workspace`, `browser-error-open-external-button`, `browser-cert-proceed-button`, `webview-downloads-clear-all`, `webview-picked-element-add-to-chat`, `webview-picked-element-comment`, `webview-device-chooser-connect`, `webview-prompt-ok`, `browser-clear-data-button`, `browser-clear-data-confirm`.
- **Single-tab hardcoding**: `browser_actuator.js` hardcodes `'tab-1'` in all event listeners; no tab creation (`+`), tab close (`x`), tab switching, or multi-tab state management exists.
- **Unimplemented `wcv:*` channels**: Although `PARITY_MATRIX.md` marks all 26 `wcv:*` channels as `REAL`, `BrowserActuatorController` only implements 6 (`navigate`, `control`, `sendMouse`, `sendKey`, `insertText`, `capturePage`); the remaining 20 (`acquire`, `show`, `hide`, `dispose`, `demote`, `find`, `stop-find`, `focus-hub`, `push-cursor-state`, `reclaim-remote-control`, `remote-control-command*`, `set-agent-controlling`, `set-bounds-sync`, `set-drag-over`, `set-overlay-active`, `set-pinned`, `set-portal-overlay-open`, `set-theme-color`, `set-viewport-size`) are absent from `browser_actuator.js`.
- **Missing real implementations of 4 security modules**: `PARITY_MATRIX.md` marks `webviewDownloadRouting`, `webviewSecurityState`, `webviewUploadValidation`, and `scriptJailLockdown` as `REAL`, but `browser_actuator.js` has no download state machine, no TLS/cert pin store, no upload validation gate, and no CSP/intrinsic-allowlist enforcement inside the script-jail worker (only the CSP constant string is exported).
- **Computer Actuator & Viewer are DESIGN stubs**: All 11 `computer-permissions:*` channels, 21 `computer-preview:*` channels, 10 native AX verbs (`axPress`..`axSnapshot`), and `guestNetworkSanitizer` return `{ ok: false, impl: "DESIGN" }`.
- **STOMP Web proxy unverified in standalone**: `initStompWeb()` imports `/stomp/controller.mjs` and `/stomp/holywisp.mjs` and defaults to `wss://wisp.baby/`; no error UI is shown if STOMP assets are missing or relay fails.

### Remote (`web/ui/remote/`)
- **Deadlock on SSH host connect (`remote_surface.js:322-326`)**: `state.deviceTrust` initializes to `"pending"`. Clicking any SSH host (e.g., `devbox`) calls `connectHost(alias)`, which immediately rejects with `{ ok: false, requiresTrust: true }` and sets `connState = "revoked"` with zero user-facing explanation, and `openPanel()` provides no direct Trust/Enroll/Revoke button (`setDeviceTrust()` is never wired to UI).
- **HolyWisp MCP tools unrendered**: `state.tools` defines 8 `holywisp-mcp` tools (`hw_list`, `hw_stats`, `hw_edge_status`, `hw_verify`, `hw_deploy`, `hw_logs`, `hw_config_read`, `hw_ci`) and `invokeHolyWispTool()` exists, but `openPanel()` never renders any MCP tool list or invoke buttons (`#csg-holywisp-mcp-tools` only renders the `holyWisp Environment` submenu).
- **Unsolicited network probe on import (`remote_surface.js:694-696`)**: Module top-level immediately calls `window.csgRemoteHub.probeDevboxModels()`, firing cross-origin requests to `https://cantseegravity.env.int.eli.gift/api/models` and `/api/ssh/hosts` on load before authentication or user action.
- **Broken QR Sync chain in live shell**: Per `docs/parity/interactive-wiring-inventory.md`, `/ui/dialogs/qr_sync_modal.js` is not loaded in live shell boot; `openQrPairingModal()` relies on dynamic `import("/ui/dialogs/qr_sync_modal.js")` which fails if the asset is not deployed to `/ui/dialogs/`.
- **Missing Antigravity Remote/SSH features**: No SSH host add/edit/remove (`~/.ssh/config` editor), no SSH connection progress/log drawer, no WSL distro selector UI in Remote Hub (despite `terminal_shell_env.js` having WSL helpers), and no devcontainer/SSH-tunnel port forwarding UI.

---

## 5. C11 / Mobile / Native Desktop Parity Gaps

### Build & Linkage Gaps
- **`src/uikit/browser/` completely excluded from build**: None of the 6 files in `src/uikit/browser/` (`csg_uikit_browser.{h,c}`, `csg_browser_connectrpc.{h,c}`, `test_uikit_browser.c`, `test_browser_connectrpc.c`) appear in `CMakeLists.txt` or `Makefile`. `csg_browser_connectrpc.c` is not registered into `src/orchestrator/csg_orch_connectrpc.c`.
- **`src/uikit/terminal/` excluded from WASM/Makefile build**: `csg_uikit_terminal.c` and `csg_terminal_shell_env.c` are built as a standalone CMake static library (`csg_uikit_terminal`) + unit test, but are not linked into `CSG_IDE_SOURCES` in `CMakeLists.txt` or `Makefile`.
- **`src/uikit/remote/` has minimal descriptor and zero C tests**: `csg_uikit_remote.c` only defines 5 static nodes (hardcoded at `x=609.5, y=266.5, w=610, h=450`) and 3 events, omitting SSH hosts, holyWisp environments, QR pairing, and device list nodes, and has no `test_uikit_remote.c`.

### C11 Native Desktop Gaps
- **No native PTY (`openpty`/`forkpty`) or terminal emulator in C11**: `src/uikit/terminal/` provides only static VDOM descriptors, CSG1 TR wire encode/decode, and shell-env/WSL string parsers. There is no POSIX PTY process manager, VT100/xterm parser, or glyph grid renderer for native desktop.
- **ConnectRPC browser/computer viewer returns mock data**: `csg_browser_connectrpc.c` returns hardcoded `stun:127.0.0.1:3478`, a static 33-byte 1x1 PNG header (`k_min_png` without IDAT/IEND chunks, which is an invalid truncated PNG), dummy SDP strings (`v=0\r\no=- 0 2 IN IP4 127.0.0.1...`), and a single hardcoded `devbox-local-desktop` entry. No real Chromium/WebView2/WebKitGTK embedding, WebRTC peer connection, or OS screen capture (`ComputerSurfaceDriver`) is connected.
- **Hardcoded 1829x983 desktop geometry in C11 descriptors**: All three C11 UIKit descriptors (`csg_uikit_terminal.c`, `csg_uikit_browser.c`, `csg_uikit_remote.c`) hardcode pixel coordinates for a 1829x983 desktop window (`w=1829.0f`, `x=1200.20f`, `x=609.5f`) rather than computing responsive flex layout bounds.
- **Bounded C11 shell env truncation**: `csg_parse_shell_env_output()` (`csg_terminal_shell_env.c:133`) strips ANSI into a fixed `char stripped[4096]` stack buffer and caps at `CSG_SHELL_ENV_MAX_ENTRIES = 64` and `CSG_SHELL_ENV_VAL_MAX = 256`, which truncates real-world `PATH` and login shell environments (>4KB / >64 vars).

### Mobile & Touch Parity Gaps
- **Viewport overflow on mobile (<640px)**:
  - `web/ui/remote/index.html` locks `html, body` to `1829px x 983px`.
  - `web/ui/browser/browser.css` locks `.browser-aux-panel` to `628.8px` and `.browser-body-stage` to `620.8px`.
  - `web/ui/terminal/review_diff_view.js` uses a fixed `w-72` (288px) right sidebar next to the diff pane with no responsive stacking or drawer collapse on narrow screens.
- **Touch interaction gaps**:
  - Terminal selection popup (`terminal.js:813`) listens only to `mouseup` (not `selectionchange`/`touchend`), so Quote / Side Question never appears on touch devices.
  - Terminal resize handle uses `pointerdown`, which works for touch, but there is no mobile soft-keyboard toolbar (Ctrl, Tab, Esc, Up/Down arrows) for running shell commands on phones/tablets.
  - `overview_panel.js` hover-only Stop Subagent action (`can-hover:opacity-0 group-hover:opacity-100`) and hover chevrons work via `can-hover:` media query if defined in Tailwind, but `terminal.js` sidebar rows and `browser_actuator.js` stage pointer forwarding (`click`/`wheel` only, no touch/pinch-zoom) lack touch parity.
