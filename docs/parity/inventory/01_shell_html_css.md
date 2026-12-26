# Slice 01 Parity Inventory: Shell HTML, CSS, and C11 Shell UIKit

Audit date: 2026-12-26
Auditor: `inv-1`
Reference baseline: Antigravity `2.43.1` (`parity/dom/live_rip/`, `parity/engine/snapshots/ref/`, `parity/reverse/bundles/main.js`, `docs/parity/interactive-wiring-inventory.md`, `docs/parity/ui-parity-ledger.md`).

Summary counts:
- Scope: 14 files, 34,141 total lines (11 authored files / 3,885 lines + 3 vendored upstream CSS files / 30,256 lines)
- Discrepancies & gaps: `P0=5`, `P1=7`, `P2=5` (17 tracked items across DOM/CSS/HTML, plus 6 unwired shell controls, 8 orphaned surface modules, and 8 C11/mobile parity gaps)

---

## 1. Files & Line Counts

### Authored files (11 files, 3,885 lines)

| File | Lines | Role |
|---|---:|---|
| `web/ui/shell/index.html` | 535 | Generated first-byte SSR shell HTML (output of `build_shell.mjs`) |
| `web/ui/shell/build_shell.mjs` | 411 | Pure Node.js generator for `web/ui/shell/index.html` |
| `web/ui/shell/shell_append.css` | 1,147 | Shell append overrides, theme tokens, composer/sidebar/aux layout |
| `src/uikit/shell/csg_uikit_shell.c` | 1,063 | Static-const C11 shell surface descriptor (187 nodes, 41 tokens, 11 events) |
| `src/uikit/shell/csg_uikit_shell.h` | 110 | Public C11 shell surface header (node IDs 1..35, events 1001..1011, 8 destinations) |
| `src/uikit/shell/csg_shell_desc.c` | 216 | Legacy C11 shell descriptor (17 nodes, 4 legacy themes, still in `CMakeLists.txt:28`) |
| `src/uikit/shell/csg_shell_desc.h` | 59 | Legacy C11 shell descriptor header |
| `src/uikit/shell/test_uikit_shell.c` | 88 | CTest unit test verifying `csg_uikit_shell_surface()` VDOM mount (0 heap allocs) |
| `src/uikit/shell/static/index.html` | 107 | Legacy static fallback HTML (referenced by `Makefile:148-149`) |
| `src/uikit/shell/static/css/shell_append.css` | 117 | Legacy static fallback append CSS (copied by `Makefile:147`) |
| `src/uikit/shell/static/manifest.json` | 32 | SHA-256 manifest for vendored upstream stylesheets |

### Vendored verbatim upstream stylesheets in `src/uikit/shell/static/css/` (3 files, 30,256 lines)

| File | Lines | Role |
|---|---:|---|
| `src/uikit/shell/static/css/compiled_tailwind.css` | 16,936 | Verbatim upstream Tailwind bundle (SHA-256 verified in `manifest.json`) |
| `src/uikit/shell/static/css/live.css` | 9,992 | Verbatim upstream live runtime CSS (SHA-256 verified in `manifest.json`) |
| `src/uikit/shell/static/css/jetbox.css` | 3,328 | Upstream Jetbox CSS (18 em-dashes replaced with ASCII per `manifest.json`) |

---

## 2. Implemented & Verified 1:1

- Top browser tabstrip container (`#agy-browser-tabstrip.agy-tabstrip--top`) uses verbatim `live.css:4669-5525` `.agy-tab` rules, `36px` fixed height, `INITIAL_TABS = []` (pinned-only, zero placeholder tabs), and hides `.agy-tabstrip-wincontrols` in browser mode (`body[data-csg-browser-mode="1"]`).
- Top-left header cluster (`#top-left-cluster`, `40px` height) matches ref geometry for `#app-logo-menu-trigger`, `#sidebar-toggle`, `#nav-back-button`, `#nav-forward-button`, and `#sidebar-search-button`.
- Sidebar primary navigation (`#sidebar-navigation-items`) preserves exact `data-testid` attributes (`new-conversation-button`, `automations-button`, `plugins-button`), `32px` row height, and Christmas link color split (`#d8716c` on `<a>` items, `#fbf3e4` on `<button>`).
- Sidebar frosted glass surface (`html.agy-bg-active.agy-bg-glass #sidebar-pane`) uses `backdrop-filter: blur(18px) saturate(1.3)` over transparent `#agy-shell` / `#agy-inset-shell` / `#agy-home` so the WebGL Threads wallpaper remains visible.
- Sidebar footer (`#sidebar-footer`) aligns `SSH: devbox` (`#csg-ssh-footer-btn`) and Darcy Reed account footer (`#sidebar-account-footer-button`) cleanly with zero invented status dot and continuous transparent background.
- Aux pane split wrapper (`#aux-pane-split`, `data-split-root="true"`, `data-split-three-layer-slide="true"`) and `#side-panel-strip` / `#side-panel-tab-strip-scroller` match `parity/dom/live_rip/aux_panel.html` (`27/28` testids matched in ledger).
- Home greeting (`#home-greeting`, `112x112` watermark `#home-greeting-mark` using `#csg-icon-72`, `h1#home-greeting-title` `24px`/`32px` line-height) matches `parity/engine/snapshots/ref/home.json`.
- Composer bottom toolbar preserves `data-testid="input-box-bottom-toolbar"`, `add-context-button`, `model-selector-trigger`, `model-selector-trigger-label`, `permissions-selector-trigger`, and `send-button`.
- Zero duplicate `id` attributes across `web/ui/shell/index.html`, zero external CDN font calls, deferred `jetbox.css` preload, and inline SVG sprite deduplication via `buildDedupedSprite()`.
- `src/uikit/shell/test_uikit_shell.c` verifies `csg_uikit_shell_surface()` mounts all 187 nodes into `csg_vdom_t` with `0` heap allocations and `0` idle patch bytes.

---

## 3. Exact Visual / Layout / CSS / DOM Discrepancies

| # | Sev | Location (`file:line`) | Selector / Element | Ref (`2.43.1`) vs Live | Concrete Fix |
|---:|---|---|---|---|---|
| 1 | P0 | `web/ui/shell/build_shell.mjs:65-71,168,179` & `web/ui/shell/index.html:168-184,268,280` | `#projects-section-header svg use`, `#conversations-section-header svg use` | Ref `parity/dom/live_rip/sidebar.html` renders a 12x12 chevron-down SVG (`M466.54-375.23...`). Live emits `<use href="#csg-icon-03" />`, but `csg-icon-03` is missing from `SHELL_ICON_IDS` and undefined in the inline `<svg>` sprite, so both chevrons render blank. | Add `"csg-icon-03"` to `SHELL_ICON_IDS` (or alias directly to `"csg-icon-77"`, which has the identical chevron-down path) and rebuild `index.html`. |
| 2 | P0 | `web/ui/shell/build_shell.mjs:238-277` & `web/ui/shell/index.html:426-475` | `#antigravity.agentSidePanelInputBox`, `[data-testid="agent-input-box"]`, `.surface-composer-card`, `[data-testid="environment-selector-trigger"]` | Ref `parity/dom/live_rip/composer.html` nests `[data-testid="agent-input-box"]` -> `#antigravity.agentSidePanelInputBox.surface-composer` -> collapsible top bar (`project-selector-trigger` + `environment-selector-trigger` "Local Checkout") + `.surface-composer-card`. Live inverts `#antigravity.agentSidePanelInputBox` outside `#agent-input-box`, omits `.surface-composer-card`, places `#csg-composer-workspace-bar` outside the composer frame, and omits `environment-selector-trigger` completely (`composer` 19/20 in ledger). | Match ref nesting (`agent-input-box` outer -> `#antigravity.agentSidePanelInputBox.surface-composer` -> collapsible top bar with `project-selector-trigger` + `environment-selector-trigger` -> `.surface-composer-card`) and remove the `border: 0 !important` hack at `shell_append.css:451-458`. |
| 3 | P0 | `web/ui/shell/index.html:16-54` vs `web/ui/shell/shell_append.css:73-105` | `#agy-theme-style` vs `[data-csg-theme="christmas"]` | `#agy-theme-style` (generated from `theme_presets.js`) appears after `shell_append.css` and overrides Christmas tokens with opaque values (`--card: #1d2e25` vs `rgb(16 39 29 / 0.72)`, `--secondary: #26362e` vs `rgb(255 255 255 / 0.075)`, `--border: #303f36` vs `rgb(255 255 255 / 0.09)`, `--sidebar: #16271f` vs `#091711`, `--foreground: #fbf3e4` vs `#F4FBF7`, `--muted-foreground: #cbc9bb` vs `#8FB3A0`). | Reconcile `theme_presets.js` and `shell_append.css` to a single canonical Christmas token map so glass surfaces and muted borders match ref without `!important` overrides. |
| 4 | P0 | `web/ui/shell/shell_append.css:434-438` vs `:490` | `[data-testid="holiday-snow-ridge-hit"]` | Ref `parity/dom/live_rip/composer.html` sets `class="pointer-events-auto ..."` on `holiday-snow-ridge-hit` so hovering the snow ridge reveals `holiday-frost-dismiss-button`. Live `shell_append.css:435` forces `pointer-events: none !important` on `holiday-snow-ridge-hit`, permanently breaking the `:hover ~` rule on line 490. | Remove `[data-testid="holiday-snow-ridge-hit"]` from the `pointer-events: none !important` selector list on line 435. |
| 5 | P0 | `web/ui/shell/index.html:292,316-331,409,429` & `src/uikit/shell/static/index.html:14-62` | `#csg-ssh-footer-btn`, `#sidebar-account-footer-button`, `#home-greeting-title`, `#csg-workspace-label`, static fallback HTML | Zero-leak SSR rule requires unauthenticated static HTML to contain zero user names, emails, avatars, private project names, or tab titles. `web/ui/shell/index.html` hardcodes `Darcy Reed`, `tickletickets@outlook.com`, `/assets/images/darcy-avatar.8e9769ba.png`, `SSH: devbox`, `cantseegravity`, and `Welcome back, Darcy.`. `src/uikit/shell/static/index.html` hardcodes 13 tab titles, 12 private project names, and a 17KB inline base64 avatar. | Emit anonymous placeholders in static `build_shell.mjs` output (hydrated post-auth or injected only by authenticated Astro SSR) and delete or regenerate `src/uikit/shell/static/index.html`. |
| 6 | P1 | `web/ui/shell/build_shell.mjs:139` & `web/ui/shell/index.html:240` | `kbd#new-conversation-shortcut` | Ref `parity/dom/live_rip/sidebar.html` displays `Ctrl+Shift+O` (`csg_uikit_shell.c:695` also has `Ctrl+Shift+O`). Live HTML renders `Ctrl+N`. | Change text in `build_shell.mjs:139` from `Ctrl+N` to `Ctrl+Shift+O` and rebuild `index.html`. |
| 7 | P1 | `web/ui/shell/shell_append.css:629-632` vs `:646-652` | `#csg-shell-send[data-empty="1"]` | Ref dims/disables the send button when prompt input is empty. Live defines `background: color-mix(in srgb, var(--primary) 45%, transparent)` at line 631, but line 650 unconditionally forces `#csg-shell-send { background: var(--primary, #e23a3a) !important }`, erasing the empty state. | Scope line 646-652 to `#csg-shell-send:not([data-empty="1"])` so `[data-empty="1"]` renders dimmed. |
| 8 | P1 | `web/ui/shell/shell_append.css:541` | `.csg-composer-input` (`#csg-shell-prompt`) | Ref composer input grows vertically with multiline text up to a max-height. Live sets fixed `height: 40px;` alongside `min-height: 40px;`, preventing natural multiline expansion unless JS overrides inline style. | Replace `height: 40px;` with `height: auto; max-height: 220px;`. |
| 9 | P1 | `web/ui/shell/index.html:56-68` vs `web/ui/shell/shell_append.css:243-259,984-994` | `html`, `body`, `#root`, `#csg-viewport` | Inline `<style>` sets `body { height: 100vh !important; max-height: 100vh !important }` and `#root, #csg-viewport { height: calc(100dvh - 36px) !important }`, conflicting with `shell_append.css` (`html { height: calc(100dvh / var(--csg-zoom-factor, 1)) }` and `body, #root, #csg-viewport { height: 100% !important }`). Breaks zoom scaling and mobile `100dvh` keyboard resize. | Consolidate viewport sizing into a single rule using `100dvh` (never `100vh`) and remove conflicting `!important` overrides in `tabstrip_wincontrols.mjs` and `shell_append.css`. |
| 10 | P1 | `web/ui/shell/build_shell.mjs:103-104` & `web/ui/shell/index.html:163-164` | `.csg-threads-wallpaper`, `#agy-bg-canvas` | Ref `parity/engine/snapshots/ref/home.json` mounts `#agy-fx-bg-host` (`rgb(8, 8, 10)`) containing `<canvas>` and `#agy-fx-bg-dim`. Live uses custom `.csg-threads-wallpaper` and `#agy-bg-canvas`. | Adopt ref `#agy-fx-bg-host` + `#agy-fx-bg-dim` wrapper structure while keeping `#agy-bg-canvas` alias for WebGL threads shader compatibility. |
| 11 | P1 | `web/ui/shell/build_shell.mjs:206-217` & `web/ui/shell/index.html:355-394` | `#pane-titlebar-toolbar`, `#titlebar-more-actions`, `#titlebar-edit-button` | Ref `parity/dom/live_rip/header.html` gives `#pane-titlebar-toolbar` dynamic `padding-right: max(8px, calc(var(--right-cluster-width, 44px) - 4px - var(--aux-pane-width) - var(--card-gap-right, 0px)))` and `transition: padding-right 500ms var(--ease-expo-out)`, and wraps icons in `18x18` flex spans with `style="app-region: no-drag;"`. Live omits these attributes/transitions and sets `17px` icon on `#titlebar-more-actions`. | Port verbatim toolbar style, `app-region: no-drag`, and `18x18` icon wrappers from `parity/dom/live_rip/header.html`. |
| 12 | P1 | `web/ui/shell/build_shell.mjs:160-185` & `web/ui/shell/index.html:260-286` | `#conversation-list-sidebar` section headers | Ref `parity/dom/live_rip/sidebar.html` wraps sticky section headers in `[data-testid="section-header"][data-title][data-collapsed]` and includes visible `[data-testid="pinned-section-header"]` and `[data-testid="customize-sidebar-button"]`. Live hides `Pinned` / `Customize Sidebar` inside `.sr-only` and omits `data-testid="section-header"` on `Projects` and `Conversations`. | Add `data-testid="section-header"`, `data-title`, and `data-collapsed="false"` wrappers to match `parity/dom/live_rip/sidebar.html`. |
| 13 | P2 | `web/ui/shell/shell_append.css` (137 `!important` rules; duplicates at `:183/:849`, `:473/:524`, `:512/:559`) | Multiple selectors | Duplicate blocks for `#csg-slot-chat`, `#agent-input-box > [data-testid="holiday-frost-overlay"]`, and `.csg-composer-input:focus`, plus 137 `!important` flags that fight upstream Tailwind and theme switching. | Deduplicate repeated rule blocks and eliminate unnecessary `!important` overrides where verbatim `compiled_tailwind.css` / `live.css` rules suffice. |
| 14 | P2 | `web/ui/shell/shell_append.css:395,440-448,1108,1114-1147` | `#agy-sidebar`, `.csg-snow-ridge`, `.csg-snow-dismiss-btn`, `.csg-profile-bar`, `.csg-profile-avatar` | Dead CSS selectors that do not match any element in `web/ui/shell/index.html` (sidebar is `#sidebar-pane`, footer uses `.agy-sidebar-profile-*`, dismiss button uses `[data-testid="holiday-frost-dismiss-button"]`). | Remove dead selectors to reduce stylesheet size and maintenance drift. |
| 15 | P2 | `web/ui/shell/build_shell.mjs:65-71` & `web/ui/shell/index.html:171,176,179` | `#csg-icon-33`, `#csg-icon-05`, `#csg-icon-78` | Three `<symbol>` definitions are shipped in the first-byte inline SVG sprite but never referenced in `index.html`. | Remove unused IDs from `SHELL_ICON_IDS` unless required by hydrated shell controls. |
| 16 | P2 | `src/uikit/shell/csg_shell_desc.c:58` & `src/uikit/shell/static/index.html:62` | `"Darcy Reed \xC2\xB7 Ultra"` | Contains non-ASCII UTF-8 middle dot (`U+00B7`), violating the plain-ASCII repo rule (`AGENTS.md`). | Replace with HTML entity `&middot;` in HTML and ASCII `-` or `.` in C source. |
| 17 | P2 | `web/ui/shell/build_shell.mjs:92` & `web/ui/shell/index.html:4` | `<meta name="viewport">` | Includes `maximum-scale=1.0`, which disables mobile pinch-to-zoom accessibility. | Remove `maximum-scale=1.0` from the viewport meta tag. |

---

## 4. Broken / Unwired / Partial Features & Missing Antigravity Systems

Cross-referenced against `docs/parity/interactive-wiring-inventory.md` and `web/ui/shell/index.html`:

### Unwired controls rendered in `web/ui/shell/index.html`

1. **`#nav-back-button` (`header-nav-back`) and `#nav-forward-button` (`header-nav-forward`)** (`index.html:218`, `build_shell.mjs:121`):
   - Rendered `disabled aria-disabled="true"` with zero click listeners in `shell_hydrate.js` or `csg_runtime.js`.
   - Fix spec: maintain a destination/conversation history stack in `shell_hydrate.js`, toggle `disabled`/`aria-disabled`/`opacity-40` as stack depth changes, and bind click handlers to navigate back/forward.
2. **`#titlebar-open-editor` (`open-editor-single`)** (`index.html:359`, `build_shell.mjs:211`):
   - Rendered in the right titlebar toolbar with zero click listeners; `web/ui/editor/editor_renderer.js` is not loaded in live shell.
   - Fix spec: bind click to open the aux panel Files/Editor tab and lazy-import `/ui/editor/editor_renderer.js`.
3. **`#csg-shell-mic` ("Voice input")** (`index.html:471`, `build_shell.mjs:271`):
   - Rendered in composer footer with zero click listeners; `web/ui/composer/composer_voice_ext.js` is never loaded.
   - Fix spec: bind click (and `Ctrl+M` hold-to-talk) to lazy-load `/ui/composer/composer_voice_ext.js` and toggle Web Speech / MediaRecorder dictation.
4. **Sidebar `button[aria-label="New conversation in section"]`** (`index.html:284`, `build_shell.mjs:182`):
   - Rendered in Conversations section header with zero click listeners.
   - Fix spec: bind delegated click in `shell_hydrate.js` / `sidebar.js` to open `NewRun` and focus `#csg-shell-prompt`.
5. **Holiday hat & reset gift card (`#csg-composer-seasonal-hat`, `holiday-hat-card-wrapper`, `holiday-hat-close-button`, `holiday-hat-celebrate-button`)** (`index.html:417-425`, `build_shell.mjs:225-232`):
   - Empty `hidden` stubs in `index.html` with missing hat `<img>`, missing `"A holiday reset, on us"` / `"Your Gemini usage limits have been reset!"` / `"Got it"` content, and zero click handlers in live shell.
   - Fix spec: populate verbatim markup from `parity/dom/live_rip/composer.html` and wire toggle/dismiss/celebrate handlers in `holiday_snow.js` or `shell_hydrate.js`.
6. **Window controls (`window-control-minimize`, `window-control-maximize`, `window-control-close`)** (`index.html:199`, `build_shell.mjs:109`):
   - Hidden in browser mode (`body[data-csg-browser-mode="1"]`), zero listeners in live shell when running in Electron / WCO PWA because `web/ui/chrome/chrome_controller.js` is not loaded.
   - Fix spec: load `chrome_controller.js` or bind IPC/WCO window actions in `shell_hydrate.js`.

### Missing / unmounted Antigravity systems referenced by shell slots

- `web/ui/shell/index.html:530-533` boots only 4 scripts (`holiday_snow.js`, `/profile_dropdown.js`, `csg_runtime.js`, `shell_hydrate.js`).
- Per `docs/parity/interactive-wiring-inventory.md`, 8 full surface modules remain unmounted from live shell boot (`chrome_controller.js`, `context_menus.js`, `accounts.js`, `mcp_surface.js`, `editor_renderer.js`, `dialogs_registry.js`, `shortcuts_dispatcher.js`, `composer_voice_ext.js`), while `#csg-slot-menus` and `#csg-slot-settings` have no global toast/tooltip/confirm host (`dialogs_registry.js`) or Command Palette (`Ctrl+K`) mount.
- `[data-testid="environment-selector-trigger"]` ("Local Checkout" / HolyWisp environment selector) is absent from `build_shell.mjs` and `index.html`, though `csg_uikit_shell.c:882` already reserves node `190u` for it.

---

## 5. C11 / Mobile / Native Desktop Parity Gaps

### C11 `src/uikit/shell/` gaps

1. **Duplicate, divergent legacy descriptor still compiled (`src/uikit/shell/csg_shell_desc.{h,c}` + `CMakeLists.txt:27-28`)**:
   - `csg_shell_desc.c` defines 17 legacy nodes (`csg-sidebar`, `csg-btn-new-chat`, `csg-hero`, `csg-welcome-heading` with truncated `"Welcome back, Darcy."`, `csg-topbar` with `"Darcy Reed . Ultra"`) and 4 obsolete themes (`dark`, `darcy_pink`, `light`, `snow` -- missing `christmas`).
   - Fix spec: retire `csg_shell_desc.{h,c}` from `CMakeLists.txt` and route all native desktop consumers through `csg_uikit_shell.{h,c}`.
2. **`bg-background` on `CSG_SHELL_NODE_AGY_SHELL` (`src/uikit/shell/csg_uikit_shell.c:29`)**:
   - Sets class `"agy-shell self-start h-full w-full flex flex-col bg-background"`, directly violating `AGENTS.md` ("Do not add `bg-background` to `#agy-shell` (hides the WebGL Threads wallpaper behind the frosted sidebar)").
   - Fix spec: remove `bg-background` from node `CSG_SHELL_NODE_AGY_SHELL`.
3. **152 of 187 nodes in `csg_uikit_shell.c` are flattened identity stubs (`src/uikit/shell/csg_uikit_shell.c:154-895`)**:
   - Nodes `36u..192u` mostly use `parent_id = CSG_SHELL_NODE_ROOT`, empty `classes = ""`, `0.00f` rects, and `event_id = 0` to satisfy `verify_cjs_identity.mjs`, rather than reflecting the real parent-child tree and interactive bindings needed by a native C11 desktop renderer.
   - Notable drift inside those stubs:
     - `csg_uikit_shell.c:596`: `csg-shell-prompt` has tag `"input"` instead of `"div"` (`contenteditable="true"` in `index.html:453`).
     - `csg_uikit_shell.c:695`: `new-conversation-shortcut` has class `"sr-only"` instead of hover-reveal `hidden group-hover/sidebar-button:inline-flex`.
     - `csg_uikit_shell.c:21-25`: `CSG_SHELL_NODE_VIEWPORT` uses `w-screen h-[100dvh] overflow-hidden` while `index.html:188` uses `relative w-full h-full flex flex-col`.
4. **Missing Christmas theme tokens in `csg_uikit_shell.c:914-956`**:
   - `k_shell_tokens[]` contains only Stock Dark values (`#070708`, `#111114`, `#2F71E3`). Native C11 desktop cannot render the canonical Christmas + Threads default theme from `csg_uikit_shell_surface()` alone.
   - Fix spec: add a `csg_uikit_shell_tokens_for_theme(csg_theme_id_t)` lookup including `CSG_THEME_CHRISTMAS`.
5. **Incomplete C11 event bindings & destination enum (`src/uikit/shell/csg_uikit_shell.h:72-99`, `csg_uikit_shell.c:958-981`)**:
   - Only 11 click events are defined (`1001..1011`). Missing bindings for: tabstrip new/switch/close, nav back/forward, logo menu, workspace/branch/environment pickers, model/permissions pickers, mic, send, open editor, hotbox, history, account menu, and snow dismiss.
   - `csg_shell_destination_t` (8 values) omits `CSG_DEST_PLUGINS` and `CSG_DEST_AUTOMATIONS` used by `web/ui/shell/shell_append.css:192-193`.
6. **Stale `src/uikit/shell/static/` bundle still wired in `Makefile:147-149`**:
   - `src/uikit/shell/static/index.html` (107 lines) and `src/uikit/shell/static/css/shell_append.css` (117 lines) are severely outdated (34px tabstrip, `.csg-tab-pill`, `#csg-sidebar`, ASCII icon placeholders, hardcoded private tabs/projects/avatar), yet `Makefile:147` unconditionally copies `src/uikit/shell/static/css/` into `dist/web/css/`.
   - Fix spec: stop copying stale `src/uikit/shell/static/css/shell_append.css` over `web/ui/shell/shell_append.css` and remove or regenerate `src/uikit/shell/static/index.html` from `build_shell.mjs`.

### Mobile / narrow-viewport parity gaps (`web/ui/shell/index.html`, `web/ui/shell/shell_append.css`)

7. **Zero mobile responsive width breakpoints (`web/ui/shell/shell_append.css`)**:
   - Only 1 `@media` query exists in the entire 1,147-line stylesheet (`@media (max-height: 840px)` at line 295). There are zero `@media (max-width: ...)` rules.
   - At mobile widths (`375px`..`430px`):
     - `#sidebar-pane-wrap` uses `width: min(256px, max(0px, 100vw - 320px))` (`shell_append.css:384`), crushing the sidebar into an unusable `55px` sliver at `375px` width instead of collapsing into an off-canvas drawer (`position: fixed; z-index: 60`).
     - `#sidebar-sash` has hardcoded inline `style="left: 252px;"` (`index.html:342`), placing an 8px col-resize hit strip across the middle of mobile screens.
     - `#aux-side-panel-wrap` when open uses `width: min(420px, 34vw)` (`shell_append.css:416`), crushing the side panel to `127px` on a `375px` phone instead of a full-width overlay sheet.
8. **Zero `safe-area-inset-*` and zero touch-target (`pointer: coarse`) handling**:
   - `index.html:4` declares `viewport-fit=cover`, but `shell_append.css` has `0` references to `env(safe-area-inset-top|bottom|left|right)` (top tabstrip and bottom composer dock will collide with iOS notch/Dynamic Island and home indicator).
   - `shell_append.css` has `0` `@media (pointer: coarse)` rules; icon buttons (`28x28`px) and tab close buttons (`9x9`px SVG inside small hit box) fall well below the `44x44`px mobile touch target minimum.
   - Fix spec: add mobile `@media (max-width: 768px)` drawer/sheet layout for `#sidebar-pane-wrap` and `#aux-side-panel-wrap`, hide `#sidebar-sash` on touch/mobile, apply `env(safe-area-inset-*)` padding to `#agy-browser-tabstrip` and `#csg-slot-composer`, and add `@media (pointer: coarse)` hit-target sizing.
