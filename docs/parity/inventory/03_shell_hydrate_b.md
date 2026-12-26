# Parity Inventory 03: Shell Hydrate Runtime (Part B) & Tabstrip DnD

Audit date: 2026-12-26
Slice: `shell-hydrate-runtime` (`web/ui/shell/shell_hydrate.js` lines 3001-6476 + `web/ui/shell/tabstrip_dnd.js`)
Reference baseline: Antigravity 2.43.1 (`parity/dom/live_rip/`, `parity/engine/snapshots/ref/`, `parity/reverse/bundles/main.js`, `docs/parity/interactive-wiring-inventory.md`)

---

## 1. Files & Line Counts

| File | Total Lines | Audited Line Range | Audited Lines |
|---|---:|---|---:|
| `web/ui/shell/shell_hydrate.js` | 6476 | 3001-6476 | 3476 |
| `web/ui/shell/tabstrip_dnd.js` | 535 | 1-535 | 535 |
| **Total (2 files)** | **7011** | -- | **4011** |

---

## 2. Implemented & Verified 1:1

- **Working glimmer shimmer markup (`shell_hydrate.js:3018-3086`)**: Uses Antigravity `animate-shimmer-text`, `shimmer-text-mask`, `shimmer-text-track`, `shimmer-text-content`, tabular elapsed timer (`1s` visibility-aware interval), and 2-poll hysteresis (`applyStatusWithHysteresis`, `L3154-3177`) to prevent idle flicker.
- **Conversation SSE hydration & LRU cache (`shell_hydrate.js:3179-3570`)**:
  - `openDevboxConversation` integrates `CSGChatStore` + 12-entry LRU fallback (`convTurnCache`), `AbortController` with 10s timeout + `[800ms, 2000ms]` retries, `DocumentFragment` batch mount, `mergeConsecutiveWorkedRows`, `load-older-messages-button` (`before_seq`), and `attachConversationScrollController`.
  - Verbatim Material `progress_activity` SVG loading spinner (`LOADING_SPINNER_HTML`, `L3332-3335`).
  - `pollConversationTail` (`L3179-3252`) pauses on `document.hidden` and resumes on `visibilitychange`.
- **Slash `/goal` command handling (`shell_hydrate.js:3583-3645`)**: Bare `/goal` calls `POST /api/goals/cancel`; `/goal <text>` calls `POST /api/goals`, refreshes overview card and automations, and dispatches `csg:goals-updated`.
- **Composer prompt ergonomics (`shell_hydrate.js:3792-3858`)**: Auto-grow multiline height (`40px..200px`), `data-empty` sync on `#csg-shell-send`, Enter-to-send (respecting `csgComposerPalette.isMenuOpen()`), Shift+Enter newline, and click-anywhere-in-composer focus.
- **Mutually-exclusive main view router (`shell_hydrate.js:4043-4073`)**: `setActiveMainView("home" | "chat" | "plugins" | "automations")` toggles `#home-scroll`, `#csg-slot-chat`, `#csg-slot-composer`, `#csg-plugins-view`, `#csg-automations-view`, updates `document.body.dataset.csgDestination`, and clears breadcrumbs/timeline/overview when leaving `chat`.
- **Automations lazy-mount (`shell_hydrate.js:4289-4347`)**: Dedicated `#csg-automations-view` host matching `parity/dom/live_rip/automations.html` (`data-testid="sidecars-view"`, `sidecar-create-with-prompt`, `sidecar-new-button`, `sidecar-list-empty`) with lazy import of `/ui/automations/automations.js`.
- **Pinned tabstrip reconciliation & relative ages (`shell_hydrate.js:4350-4684`)**:
  - Visibility-aware 15s relative age ticker (`refreshLiveRelativeAges`, `L4375-4410`).
  - Reconciles `#agy-browser-tabstrip` strictly to pinned conversations (`L4611-4616`), keeps `lil xan` (`cc2d7e88-3b3b-467b-84ff-d5587c44944c`) pinned first, preserves order via `agy.tabStrip.order.v1`, applies 2-poll hysteresis on `is_running` working spinner (`L4629-4643`), and prewarms pinned tabs via `CSGChatStore.prewarmPinned`.
- **SSR + one-shot snapshot hydration (`shell_hydrate.js:4787-4982`)**: Hydrates synchronously from `#__CSG_SSR_STATE__` without flashing unpinned tabs, bootstraps HMAC SSR session cookie once (`POST /api/ssr/session`), and reconciles via `GET /api/thread/snapshot`.
- **Chat link delegation (`shell_hydrate.js:5534-5569`)**: Delegated click handler on `#csg-slot-chat` wires `file://` (`#Lstart-Lend`) links into aux code viewer, external `http(s)://` links with `target="_blank" rel="noopener noreferrer"`, `button[data-sidecar-uri]` (`csg:open-sidecar`), and `button[data-conversation-id]`.
- **Browser-reserved shortcut passthrough (`shell_hydrate.js:5740-5745`)**: Never intercepts `F5`, `F12`, `Ctrl/Cmd+R`, `Ctrl/Cmd+Shift+R`, or `Ctrl+Shift+I`.
- **Wave 38d shell wiring (`shell_hydrate.js:5627-5733`)**: Wires `#nav-back-button`, `#nav-forward-button`, `#titlebar-open-editor`, `button[aria-label="New conversation in section"]`, and lazy `window.csgOpenQrSync` import of `/ui/dialogs/qr_sync_modal.js`.
- **Tabstrip pointer drag-to-reorder core (`tabstrip_dnd.js:1-125, 300-535`)**: 5px drag threshold, pointer capture, `agy-tab--dragging` / `agy-tabstrip--dragging` classes, `.agy-tab-drop-indicator` positioning, `lil xan` pin-first lock, click suppression after drag, and `csg:tabstrip-reordered` event dispatch.

---

## 3. Exact Visual / Layout / CSS / DOM Discrepancies

| # | Severity | File:Line | Selector / Surface | Ref (Antigravity 2.43.1) vs Live (CantSeeGravity) |
|---|---|---|---|---|
| 1 | **P0** | `web/ui/shell/shell_hydrate.js:6087-6109` | `#agy-account-menu` | Ref (`parity/dom/live_rip/profile_dropdown.html`) has 3 items in the bottom `.agy-menu-compact-list` (`Appearance`, `Settings`, `SSH / Remote`) and populates `Multi-Monitor` and `Tabs & Sidebar` `.agy-menu-submenu` menus. Live injects a 4th `Sync` button into the bottom list, leaves both `.agy-menu-submenu` containers completely empty, and hardcodes `position: fixed; left: 8px; bottom: 52px; z-index: 99992;` instead of anchoring to `#sidebar-account-footer-button`. |
| 2 | **P0** | `web/ui/shell/shell_hydrate.js:4091, 4144-4162, 4196-4210` | `#csg-plugins-view`, `[data-testid="plugins-tabs"]`, `[data-testid="featured-carousel"]` | Ref (`parity/dom/live_rip/plugins.html`) styles active `plugins-tab-browse` with `px-2 ... bg-secondary text-foreground active` (`aria-current="page"`, `data-status="active"`), and uses animated `.agy-spotlight-host` (`agy-spotlight-sway`, `agy-spotlight-progress`, `agy-spotlight-ring-in`). Live forces `text-link` + inline `style="color:var(--agy-theme-link,#d8716c);"` on tabs and plugin titles, and renders a static hardcoded 6-tile grid with no carousel animation or cycling. |
| 3 | **P1** | `web/ui/shell/shell_hydrate.js:3964-4012` | `#csg-remote-trust-dialog` | Uses extensive inline `style.cssText` (`position:fixed;top:50%;left:50%;...`) and raw `"x"` text close button instead of verbatim Tailwind dialog classes and Material close SVG from `compiled_tailwind.css`. |
| 4 | **P1** | `web/ui/shell/shell_hydrate.js:3114-3124, 3651-3665, 3757` | `.csg-msg`, `.csg-att-thumb`, `.csg-att-chip` | Fallback turn rendering, optimistic user/assistant bubbles, attachment strip, and stream error banners use hardcoded inline `style="..."` and `.csg-msg` classes instead of verbatim Antigravity chat turn markup from `CSGChatRenderer`. |
| 5 | **P1** | `web/ui/shell/shell_hydrate.js:5266` | `[data-testid="aux-pane-plugins"]` (Review tab) | `renderAuxReviewTab` stamps `data-testid="aux-pane-plugins"` on the Review Changes diff panel instead of an aux review testid, causing DOM diff/selector collisions. |
| 6 | **P2** | `web/ui/shell/shell_hydrate.js:5020-5023` | `#side-panel-strip` | Live sets `auxStrip.style.display = "none"` when `auxTabs.length === 0`. Ref (`parity/dom/live_rip/aux_panel.html`) keeps `[data-side-panel-strip="true"]` visible at `height: 40px` with `border-b` and empty `[data-testid="side-panel-tab-strip-scroller"]`. |
| 7 | **P2** | `web/ui/shell/shell_hydrate.js:5422, 5329, 5112, 5228` | `[data-testid="aux-pane-overview"]`, `[data-testid="aux-pane-files"]` | Reuses `data-testid="aux-pane-overview"` for both the Aux Launcher and Subagents/Tasks list views, and reuses `data-testid="aux-pane-files"` for both the single-file code viewer and the workspace file browser. |
| 8 | **P2** | `web/ui/shell/shell_hydrate.js:6006-6016` | `#csg-ssh-footer-btn` | Uses inline `style.cssText` (`min-height: 36px; height: 36px; padding: 6px 10px; ...`) and a custom 12x12 stroke chevron instead of Tailwind classes and Material Symbols chevron; popover items at `L6051-6066` reference legacy sprite classes (`csg-icon-76`, `csg-icon-00`, `csg-icon-02`) instead of Material SVGs. |
| 9 | **P2** | `web/ui/shell/shell_hydrate.js:4295-4296` | `#csg-automations-view` | Duplicates flex/height Tailwind utilities with redundant `host.style.cssText = "flex:1 1 0%;..."`. |
| 10 | **P2** | `web/ui/shell/tabstrip_dnd.js:128-145, 255-272` | `#agy-split-drop-overlay`, `#csg-split-pane` | `#agy-split-drop-overlay` is appended to `document.body` without constraining geometry to `main#agy-home`; `#csg-split-pane` omits a draggable resize sash between primary and split panes. |

---

## 4. Broken / Unwired / Partial Features & Missing Antigravity Systems

### P0 -- Critical Broken / Unwired Controls

1. **`setupVerbatimProfileDropdown()` shadows `web/ui/accounts/profile_dropdown.js` and breaks `Multi-Monitor` & `Tabs & Sidebar` (`web/ui/shell/shell_hydrate.js:6075-6217`)**
   - **What is broken**: Capture-phase listener on `document` (`L6201-6207`) calls `ev.stopImmediatePropagation()` on `#sidebar-account-footer-button`, completely preventing `profile_dropdown.js` (fixed in Wave 38e `#2269`) from running. In `shell_hydrate.js:6111-6123`, `data-menu-action="multimonitor"` and `data-menu-action="tabs"` are unhandled NO-OPs, and their `.agy-menu-submenu` containers are empty.
   - **Fix spec**: Remove the duplicate `setupVerbatimProfileDropdown()` capture-phase override in `shell_hydrate.js` and delegate exclusively to `web/ui/accounts/profile_dropdown.js` (or ensure `profile_dropdown.js` is the single owner of `#agy-account-menu`).

2. **Plugins Marketplace view has 5 unwired controls, search focus loss, and orphaned `mcp_surface.js` (`web/ui/shell/shell_hydrate.js:4075-4286`)**
   - **What is broken**:
     - `featured-carousel-primary-action` (`+ Add`, `L4160`), `Details` (`L4161`), `marketplace-filter-button` (`L4221`), plugin card `<a href="#plugins">` links (`L4091`), and plugin card `+`/kebab buttons (`L4093`) have ZERO click listeners.
     - Typing in `[data-testid="customizations-search"]` (`L4238-4243`) invokes `renderPluginsView()`, which replaces `host.innerHTML` on every keystroke, destroying the input and losing focus/caret.
     - `web/ui/mcp/mcp_surface.js` is never loaded or mounted.
   - **Fix spec**: Lazy-import and mount `/ui/mcp/mcp_surface.js` inside `#csg-plugins-view` on `openPluginsAndSkillsView()`, or wire all card/hero/filter actions and update only the results container (not the search input header) on input.

3. **Closing a pinned tab does not unpin on backend; tab reappears within 5s (`web/ui/shell/shell_hydrate.js:4504-4517, 4741-4773`)**
   - **What is broken**: Clicking `.agy-tab-close` only calls `tabEl.remove()`. It never calls the unpin API or removes the ID from `agy.tabStrip.order.v1`. The 5s `pollLiveSessionStatus()` loop (`GET /api/pinned`) immediately restores the closed tab.
   - **Fix spec**: On `.agy-tab-close` click, optimistically remove from DOM + `agy.tabStrip.order.v1` + track pending unpin ID, and `POST /api/pinned` (or `DELETE /api/pinned/:id` / unpin endpoint) so server state matches.

4. **Aux Panel `Side panel options`, `Side Question`, `Browser`, and `Review` are stubs/unwired (`web/ui/shell/shell_hydrate.js:5262-5382, 5432-5480`)**
   - **What is broken**:
     - `button[data-aux-more="1"]` (`L5432`) has zero click listener.
     - `data-aux-action="SideQuestion"` (`L5476`) only focuses `#csg-shell-prompt` instead of opening an ephemeral Side Question pane in `#csg-slot-aux`.
     - `tab.kind === "Browser"` (`L5371-5382`) renders an unwired `<input type="url">` and static `"Integrated Browser"` placeholder with no iframe/navigation.
     - `renderAuxReviewTab` (`L5262-5322`) does not mount `web/ui/editor/editor_renderer.js` or `web/ui/terminal/review_diff_view.js` (missing ignore-whitespace, word-wrap, find, expand/collapse, and hunk actions).
   - **Fix spec**: Wire `data-aux-more="1"` popover (Close All Tabs, Maximize/Restore, Close Panel), implement real Side Question panel + Browser iframe navigation on Enter, and lazy-load `editor_renderer.js` / `review_diff_view.js` in the Review and File tabs.

5. **Split-pane view (`tabstrip_dnd.js:openSplitPane`) is read-only plain text and leaks DOM wrapper on close (`web/ui/shell/tabstrip_dnd.js:149-298`)**
   - **What is broken**: `hydrateSplitStream` (`L172-231`) caps at 20 turns, renders raw `escapeHtml(t.text)` without `CSGChatRenderer`, has no live SSE tailing, no composer, and no resize sash. `closeSplitPane` (`L149-162`) removes `#csg-split-pane` but leaves `#csg-split-stage` and `#csg-split-primary` permanently wrapping `main#agy-home` children.
   - **Fix spec**: Render split turns via `window.CSGChatRenderer.renderStreamTurnToElement`, add live tailing + split composer + draggable sash, and unwrap `#csg-split-primary` children back into `main#agy-home` in `closeSplitPane()`.

### P1 -- Significant Missing / Partial Features

6. **Pinned tab activation and URL resume bypass `navHistoryStack` and `mountFloatingOverviewCard` (`web/ui/shell/shell_hydrate.js:3338-3360, 4476-4493, 5686-5689, 5994-5997`)**
   - **What is broken**: `pushNavHistory` and `mountFloatingOverviewCard` only listen for `csg:open-conversation`. Clicking a pinned tab calls `openDevboxConversation()` directly and dispatches `csg:tab-activated` (NOT `csg:open-conversation`), and `maybeResumeActiveConversation()` calls `openDevboxConversation()` directly. Result: Overview card is missing/stale and `#nav-back-button` stays disabled across tab switches.
   - **Fix spec**: Invoke `mountFloatingOverviewCard(cid)` and `pushNavHistory({ type: "conv", id: cid, title: tabTitle })` directly inside `openDevboxConversation()` (guarded by `!navHistoryApplying`).

7. **Hardcoded user identity, device trust, branches, and fallback projects (`web/ui/shell/shell_hydrate.js:3912-3922, 4695-4716, 6248, 6286-6305`)**
   - **What is broken**: `syncSignedInGreetingAndFooter` hardcodes `"Darcy Reed"` / `"Ultra"`; `remoteState` hardcodes `deviceId: "devbox-browser-01"`, `fingerprintHex: "a4f9c210e8b31d77"`, `trustState: "TRUSTED"`; `#csg-branch-picker` hardcodes `["main", "develop", "staging"]` with no backend fetch or checkout; `#csg-workspace-picker` hardcodes `["cantseegravity", "holyWisp", "vibeos"]`.
   - **Fix spec**: Hydrate user name/plan from `ssrState.user` / `/api/accounts`, device trust from `/api/sync/status`, and git branches from `/api/git/branches?project=...`.

8. **Remote Trust Dialog stale render & unwired cloud env actions (`web/ui/shell/shell_hydrate.js:3939-4041`)**
   - **What is broken**: `fetchLiveSshHostsAndEnvs()` is async and never re-renders `#csg-remote-trust-dialog` upon completion; clicking existing `[data-env-id]` rows (`L3980`) is a NO-OP; `+ Create New Environment...` (`L4019-4027`) generates an unnamed timestamp slug with no user input and no UI update.
   - **Fix spec**: Re-render dialog sections when `/api/ssh/hosts` and `/api/envs` resolve, wire `[data-env-id]` selection to switch active environment, and add an inline name input + loading state for environment creation.

9. **Composer `sendPrompt` optimistic bubble duplication, missing Stop button, and dead sidebar row (`web/ui/shell/shell_hydrate.js:3572-3770`)**
   - **What is broken**: Optimistic `"Sent to devbox..."` bubble (`L3730`) is never reconciled/removed when `pollConversationTail` streams the real assistant turn; `#csg-shell-send` never switches to a Stop/Cancel button while streaming; new-conversation sidebar row (`L3671-3688`) has no `data-conversation-id` and no open handler.
   - **Fix spec**: Tag optimistic bubbles with `data-csg-optimistic="1"` and remove them on first real SSE `turn` with matching role; wire Stop button to `POST /api/conversations/cancel`; delegate sidebar row creation to `sidebar.js` via `csg:sidebar-set-data`.

10. **Shortcut conflicts & missing Antigravity shortcuts (`web/ui/shell/shell_hydrate.js:4529-4539, 5571-5625, 5739-5789, 6396-6417`)**
    - **What is broken**:
      - `Ctrl+/` is bound to `openModelSelector` (`L5775`) instead of Shortcuts Cheat-Sheet; `Ctrl+K` (Command Palette), `Ctrl+Shift+O` (New Conversation / Quick Switch), `Alt+0` (last tab), and `Ctrl+M` (Hold-to-talk) are unwired because `shortcuts_dispatcher.js` and `composer_voice_ext.js` are not loaded.
      - Duplicate zoom (`Ctrl+=/-/0`) and `Alt+1..9` listeners exist across `shell_hydrate.js`, `csg_runtime.js`, and `shortcut_runtime.js`.
      - `maximizeAuxSidebar` (`L5593`) only sets `data-aux-maximized` without resizing the split pane.
    - **Fix spec**: Consolidate shortcut dispatch through `shortcut_runtime.js` + lazy-load `shortcuts_dispatcher.js` on `Ctrl+K`/`Ctrl+?`, remove duplicate keydown listeners, and wire `data-aux-maximized` width CSS.

11. **`tabstrip_dnd.js` storage format clobbering, focus suppression, and missing tab interactions (`web/ui/shell/tabstrip_dnd.js:55-70, 466-476`)**
    - **What is broken**: `writeSavedOrder` (`L65`) overwrites `agy.tabStrip.order.v1` with a flat array, discarding any object metadata preserved by `shell_hydrate.js:4570-4577`. `ev.preventDefault()` in `onStripPointerDown` (`L475`) blocks keyboard focus on pointer-clicked tabs. Missing middle-click close, inline double-click rename (`.agy-tab-rename-input`), and edge auto-scroll during horizontal drag.
    - **Fix spec**: Preserve object schema in `agy.tabStrip.order.v1`, only call `preventDefault()` once drag threshold (`5px`) is crossed (or explicitly focus tab on click), and implement middle-click close + inline rename.

### P2 -- Minor Bugs & Polish

12. **Type-anywhere auto-focus hijacks `Space` on buttons/tabs and ignores IME (`web/ui/shell/shell_hydrate.js:3860-3897`)**: Guard `if (ev.isComposing) return;` and exclude `button, a, [role="button"], [role="tab"], [role="menuitem"]` when `ev.key === " "`.
13. **Automations pre-mount buttons are dead during dynamic import (`web/ui/shell/shell_hydrate.js:4304-4313`)**: Queue clicks on `sidecar-create-with-prompt` and `sidecar-new-button` until `CSGAutomations.mount(host)` completes.
14. **Duplicate `/api/overview` polling (`web/ui/shell/shell_hydrate.js:3189-3204, 5974-5980`)**: Deduplicate overview fetches between `pollConversationTail` and `mountFloatingOverviewCard` so `#csg-inline-subagents-status` and `activeStatusEl` do not race.
15. **Triple concurrent status/hydration timers (`web/ui/shell/shell_hydrate.js:3137, 4390, 4769`)**: Coordinate `pollConversationTail` (1.5s), `pollLiveSessionStatus` (5s), and `hydrateFromThreadSnapshot` so they share a single visibility-aware scheduler and avoid redundant `/api/conversations` + `/api/pinned` requests.
16. **Unused `hidePluginsView` / `hideAutomationsView` dead helpers (`web/ui/shell/shell_hydrate.js:4246-4249, 4331-4337`)**: Superseded by `setActiveMainView()`; remove dead code.

---

## 5. C11 / Mobile / Native Desktop Parity Gaps

| Layer / File | Current Coverage | Exact Gaps vs Slice 03 Web Runtime |
|---|---|---|
| `src/uikit/shell/csg_uikit_shell.h` + `csg_uikit_shell.c` | Static-const descriptor (35 core nodes + extended aux/remote nodes, 11 click events `1001..1011`, 8 `csg_shell_destination_t` values). | Missing `CSG_DEST_PLUGINS` and `CSG_DEST_AUTOMATIONS` enum values; missing event IDs and state models for nav history back/forward, multi-tab Aux Panel (tab list, closed-tab reopen stack, file viewer, review diff, terminal, subagents/tasks), floating Overview card, working glimmer / subagent status pill, and workbench zoom (`CSGZoom`). |
| `src/uikit/ports/tabstrip-port/csg_uikit_tabstrip_port.h` | Zero-alloc controller for up to 24 tabs (`select`, `close`, `new`, `scroll`, window controls, VDOM render). | Missing pointer drag-to-reorder state machine, `agy.tabStrip.order.v1` order persistence, `lil xan` pin-first invariant, split-pane drop zone (`left`/`right`) + split conversation pane, and 2-poll `is_running` hysteresis. |
| `src/uikit/remote/csg_uikit_remote.h` | 5 descriptor nodes (`2900..2904`) and 3 events (`TRUST_DEVICE`, `SYNC_REFRESH`, `MCP_CALL`). | Missing SSH host list/switcher (`connectSshHost`), holyWisp cloud environment list/create (`/api/envs`), sidebar SSH footer row state, and QR pairing trigger (`csgOpenQrSync`). |
| `src/mobile/csg_mobile.h` | 8 `SavedDestination` screens, 16-entry `nav_stack`, WebRTC mesh DTLS binding, approval cards, artifact comments. | Missing Plugins & Automations destinations, `/goal` slash command flow, pinned tabstrip / quick-switch parity, multi-tab aux workspace (code viewer / review diff / terminal), and remote SSH/holyWisp host picker. |
