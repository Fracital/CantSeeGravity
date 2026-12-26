# Interactive Wiring Inventory (Wave 38c)

Audit date: 2026-12-26
Scope: Every interactive button, switcher, dropdown, menu item, modal, sidebar row, header control, and keyboard shortcut across all 14 `web/ui/` surfaces (`shell`, `sidebar`, `composer`, `chat`, `chrome`, `menus`, `settings`, `accounts`, `automations`, `mcp`, `editor`, `terminal`, `dialogs`, `shortcuts`).

Status legend:
- `WIRED_REAL`: Control is mounted in the live shell (or loaded on demand by `web/ui/shell/index.html`, `web/csg_runtime.js`, or `web/ui/shell/shell_hydrate.js`) and executes real state mutation, API call, modal/view navigation, or IPC/event dispatch.
- `PARTIAL`: Control has a working handler in its standalone surface (`web/ui/<surface>/index.html` + JS) OR only updates local/fallback state, but is NOT mounted/loaded in the live shell (or lacks backend persistence / live shell event bridge).
- `NOOP_OR_BROKEN`: Control is rendered in the live DOM (or referenced by a live button) with NO attached listener, a dead global (`window.csgOpenQrSync` unloaded), or a no-op/stub handler.

## Summary Counts

| Surface | Total Controls | WIRED_REAL | PARTIAL | NOOP_OR_BROKEN | Live Shell Module Status |
|---|---:|---:|---:|---:|---|
| 1. shell | 24 | 18 | 0 | 6 | Loaded (`shell_hydrate.js`, `tabstrip_dnd.js`, `csg_runtime.js`) |
| 2. sidebar | 11 | 8 | 2 | 1 | Loaded (`sidebar.js`, `sidebar_projects.js`) |
| 3. composer | 14 | 9 | 2 | 3 | `composer.js` loaded; `composer_voice_ext.js` NOT loaded |
| 4. chat | 13 | 11 | 2 | 0 | Loaded (`chat_renderer.js`, `chat_store.js`) |
| 5. chrome | 8 | 1 | 6 | 1 | `chrome_controller.js` NOT loaded in live shell |
| 6. menus | 12 | 6 | 6 | 0 | `menus_runtime.js` loaded; `context_menus.js` NOT loaded |
| 7. settings | 12 | 10 | 1 | 1 | Lazy-loaded (`shell_hydrate.js` -> `settings_modal.js`) |
| 8. accounts | 11 | 4 | 6 | 1 | `profile_dropdown.js` loaded; `accounts.js` NOT loaded |
| 9. automations | 10 | 9 | 1 | 0 | Lazy-loaded (`shell_hydrate.js` -> `automations.js`) |
| 10. mcp | 8 | 0 | 8 | 0 | `mcp_surface.js` NOT loaded in live shell |
| 11. editor | 9 | 0 | 9 | 0 | `editor_renderer.js` NOT loaded in live shell |
| 12. terminal | 13 | 11 | 2 | 0 | Loaded via `/ui/terminal/index.html` iframe + `overview_panel.js` |
| 13. dialogs | 11 | 0 | 8 | 3 | `dialogs_registry.js` and `qr_sync_modal.js` NOT loaded in live shell |
| 14. shortcuts | 10 | 7 | 3 | 0 | `ports/shortcut-runtime/shortcut_runtime.js` loaded; `shortcuts_dispatcher.js` NOT loaded |
| **TOTAL** | **166** | **94** | **56** | **16** | **8 surface modules orphaned from live shell boot** |

## Top Broken / Unwired Controls (Fix Priority Order)

1. **`qr_sync_modal.js` never loaded in live shell (`NOOP_OR_BROKEN`, breaks 3 live triggers)**:
   - `account-menu-sync-button` (`web/ui/accounts/profile_dropdown.js:660`), Settings -> Sync (`web/ui/settings/settings_modal.js:226`), and `#csg-remote-hub-dialog` Pair Device (`web/ui/shell/shell_hydrate.js:4012,5792`) all call `window.csgOpenQrSync()` / `window.csgQrSyncModal.open()`, but `web/ui/dialogs/qr_sync_modal.js` is never imported or `<script>`-loaded in `web/ui/shell/index.html`, `web/csg_runtime.js`, or `web/ui/shell/shell_hydrate.js`.
   - Fix: lazy-import `/ui/dialogs/qr_sync_modal.js` in `shell_hydrate.js` (and/or `csg_runtime.js`) and wire `csg:open-qr-sync`.
2. **`#nav-back-button` (`header-nav-back`) and `#nav-forward-button` (`header-nav-forward`) (`web/ui/shell/index.html:218`, `NOOP_OR_BROKEN`)**:
   - Zero click listeners in `shell_hydrate.js` or `csg_runtime.js`.
   - Fix: maintain navigation history stack in `shell_hydrate.js` and bind both buttons to `history.back()` / `history.forward()` or conversation history stack.
3. **`#titlebar-open-editor` (`open-editor-single`, `web/ui/shell/index.html:359`, `NOOP_OR_BROKEN`)**:
   - Zero click listeners; `web/ui/editor/editor_renderer.js` is never loaded in live shell.
   - Fix: bind `#titlebar-open-editor` to open the Editor/Files aux pane and lazy-load `/ui/editor/editor_renderer.js`.
4. **`#csg-shell-mic` (`Voice input`, `web/ui/shell/index.html:471`, `NOOP_OR_BROKEN`)**:
   - Zero click listeners in live shell; `web/ui/composer/composer_voice_ext.js` is never loaded.
   - Fix: wire Web Speech API / media dictation toggle on `#csg-shell-mic` in `composer.js` or `shell_hydrate.js`.
5. **Sidebar `New conversation in section` button (`web/ui/shell/index.html:284`, `NOOP_OR_BROKEN`)**:
   - Zero click listeners in `shell_hydrate.js` or `sidebar.js`.
   - Fix: bind `button[aria-label="New conversation in section"]` to trigger `NewRun` and focus `#csg-shell-prompt`.
6. **Holiday hat card controls (`holiday-hat-button`, `holiday-hat-close-button`, `holiday-hat-celebrate-button`, `web/ui/shell/index.html:418-424`, `NOOP_OR_BROKEN`)**:
   - `holiday-hat-close-button` and `holiday-hat-celebrate-button` have 0 listeners; `csg-composer-seasonal-hat` is only wired inside standalone `#composer-root` (`composer.js:102`), not the live shell.
7. **Window controls (`window-control-minimize`, `window-control-maximize`, `window-control-close`, `web/ui/shell/index.html:199`, `NOOP_OR_BROKEN`)**:
   - Hidden in browser mode, zero listeners in live shell (`chrome_controller.js` is never loaded). Wire Electron/PWA IPC handlers in `shell_hydrate.js` or load `chrome_controller.js`.
8. **Orphaned full surfaces (`PARTIAL`, never mounted in live shell)**:
   - `web/ui/mcp/mcp_surface.js` (Plugins/MCP view uses minimal inline renderer in `shell_hydrate.js` instead of full MCP catalog/OAuth surface).
   - `web/ui/editor/editor_renderer.js` (diff/file viewer not mounted in live shell).
   - `web/ui/menus/context_menus.js` (right-click context menus on chat/sidebar/tabs not loaded in live shell; only `menus_runtime.js` is loaded).
   - `web/ui/accounts/accounts.js` (standalone account manager tab/provider/security UI not mounted in live shell).
   - `web/ui/dialogs/dialogs_registry.js` (global toast/tooltip/confirm dialog registry not loaded in live shell).
   - `web/ui/shortcuts/shortcuts_dispatcher.js` (command palette UI `Ctrl+K` / `Cmd+K` not loaded; only headless `shortcut_runtime.js` is loaded).

---

## Per-Surface Inventory

### 1. shell (`web/ui/shell/index.html`, `shell_hydrate.js`, `tabstrip_dnd.js`)

| Control (`id` / `data-testid` / label) | Current Handler (`file:line`) | Status | Missing Wiring Needed |
|---|---|---|---|
| `#tabstrip-new-tab` ("New tab") | `web/ui/shell/shell_hydrate.js:1106` | WIRED_REAL | None |
| `.agy-tab` + close `x` + drag reorder | `web/ui/shell/shell_hydrate.js`, `web/ui/shell/tabstrip_dnd.js` | WIRED_REAL | None |
| `#csg-pwa-install-btn` (`window-control-install`) | `web/ui/shell/shell_hydrate.js:1015`, `web/csg_runtime.js:609,679` | WIRED_REAL | None (opens Install modal + triggers `beforeinstallprompt`) |
| `window-control-minimize` | None | NOOP_OR_BROKEN | Wire `window:minimize` IPC / PWA fallback in `shell_hydrate.js` |
| `window-control-maximize` | None | NOOP_OR_BROKEN | Wire `window:maximize` IPC / fullscreen toggle in `shell_hydrate.js` |
| `window-control-close` | None | NOOP_OR_BROKEN | Wire `window:close` IPC in `shell_hydrate.js` |
| `#app-logo-menu-trigger` ("Antigravity menu") | `web/ui/shell/shell_hydrate.js:1635` | WIRED_REAL | None |
| `#sidebar-toggle` (`sidebar-toggle`) | `web/ui/shell/shell_hydrate.js:1040,5511` | WIRED_REAL | None |
| `#nav-back-button` (`header-nav-back`) | None | NOOP_OR_BROKEN | Wire conversation/view history back stack in `shell_hydrate.js` |
| `#nav-forward-button` (`header-nav-forward`) | None | NOOP_OR_BROKEN | Wire conversation/view history forward stack in `shell_hydrate.js` |
| `#sidebar-search-button` (`sidebar-search-button`) | `web/ui/shell/shell_hydrate.js:1129,2127` | WIRED_REAL | None |
| `#new-conversation-button` (`new-conversation-button`) | `web/ui/shell/shell_hydrate.js:1090,1110,1691` | WIRED_REAL | None |
| `#automations-button` (`automations-button`) | `web/ui/shell/shell_hydrate.js:1124,4031,4335` | WIRED_REAL | None (lazy-loads `/ui/automations/automations.js`) |
| `#plugins-button` (`plugins-button`) | `web/ui/shell/shell_hydrate.js:1125,1790,4030` | WIRED_REAL | None (opens Plugins & Skills view) |
| `#settings-button` (`settings-button`, hidden in footer) | `web/ui/shell/shell_hydrate.js:1128,1694,1904` | WIRED_REAL | None (reachable via `Ctrl+,` and account menu) |
| `#titlebar-more-actions` (`titlebar-more-actions`) | `web/ui/shell/shell_hydrate.js:1130,1716` | WIRED_REAL | None |
| `#titlebar-open-editor` (`open-editor-single`) | None | NOOP_OR_BROKEN | Bind click to open Editor/Files view and lazy-load `editor_renderer.js` |
| `#titlebar-edit-button` (`titlebar-extension-shortcut`) | `web/ui/shell/shell_hydrate.js:1807` | WIRED_REAL | None |
| `#titlebar-history-button` ("History") | `web/ui/shell/shell_hydrate.js:1835`, `web/ui/accounts/profile_dropdown.js:262` | WIRED_REAL | None |
| `#toggle-aux-sidebar` (`toggle-aux-sidebar`) | `web/ui/shell/shell_hydrate.js:1050,2492,4901` | WIRED_REAL | None |
| `#csg-workspace-picker` (`project-selector-trigger`) | `web/ui/shell/shell_hydrate.js:5545,5904` | WIRED_REAL | None |
| `#csg-branch-picker` (`branch-pill-trigger`) | `web/ui/shell/shell_hydrate.js:5906` | WIRED_REAL | None |
| `#csg-remote-switcher` (`remote-host-switcher`) | `web/ui/shell/shell_hydrate.js:5908,5988` | WIRED_REAL | None |
| `#ssh-machine-switcher-this-computer` | `web/ui/shell/shell_hydrate.js:1131` | WIRED_REAL | None |

### 2. sidebar (`web/ui/sidebar/sidebar.js`, `sidebar_projects.js`)

| Control (`id` / `data-testid` / label) | Current Handler (`file:line`) | Status | Missing Wiring Needed |
|---|---|---|---|
| `sidebar-add-project-button` ("Create New Project") | `web/ui/sidebar/sidebar_projects.js:110-136`, `shell_hydrate.js:1429` | WIRED_REAL | None |
| `project-folder-selection-next` (Create Project modal) | `web/ui/sidebar/sidebar_projects.js:134` | WIRED_REAL | None |
| `[data-action="close-project-modal"]` | `web/ui/sidebar/sidebar_projects.js:130` | WIRED_REAL | None |
| `#projects-section-header` collapse toggle | `web/ui/shell/shell_hydrate.js:1126` | WIRED_REAL | None |
| `#conversations-section-header` collapse toggle | `web/ui/shell/shell_hydrate.js:1127` | WIRED_REAL | None |
| Sidebar project rows (`#csg-projects-list a/button`) | `web/ui/sidebar/sidebar_projects.js:67`, `sidebar.js` | WIRED_REAL | None |
| Sidebar conversation rows (`#csg-conversations-list`) | `web/ui/sidebar/sidebar.js:1038-1155`, `shell_hydrate.js` | WIRED_REAL | None |
| Conversation row hover archive/kebab buttons | `web/ui/sidebar/sidebar.js:1090-1145` | WIRED_REAL | None |
| `button[aria-label="Pinned Actions"]` (`shell/index.html:263`) | `web/ui/menus/menus_runtime.js:16,40` | PARTIAL | Only opens generic menu overlay in `menus_runtime.js`; verify pinned-action persistence |
| `button[aria-label="Customize Sidebar"]` (`shell/index.html:264`) | `web/ui/sidebar/sidebar.js:414,1328` | PARTIAL | Wired in standalone `sidebar.js` container; verify click binding on live `#sidebar-pane` |
| `button[aria-label="New conversation in section"]` (`shell/index.html:284`) | None | NOOP_OR_BROKEN | Bind click in `shell_hydrate.js` / `sidebar.js` to start new conversation in section |

### 3. composer (`web/ui/composer/composer.js`, `composer_voice_ext.js`, `shell_hydrate.js`)

| Control (`id` / `data-testid` / label) | Current Handler (`file:line`) | Status | Missing Wiring Needed |
|---|---|---|---|
| `#csg-shell-prompt` (textarea input + Enter send) | `web/ui/shell/shell_hydrate.js:3787`, `web/ui/composer/composer.js:1031` | WIRED_REAL | None |
| `#csg-shell-send` (`send-button`) | `web/ui/shell/shell_hydrate.js:3787`, `web/ui/composer/composer.js:1031` | WIRED_REAL | None |
| `add-context-button` ("Add Context" `+` menu) | `web/ui/shell/shell_hydrate.js:1484-1485`, `composer.js:531` | WIRED_REAL | None |
| `model-selector-trigger` ("Select model") | `web/ui/shell/shell_hydrate.js:1515,1586,5542` | WIRED_REAL | None |
| `permissions-selector-trigger` ("Agent permissions") | `web/ui/shell/shell_hydrate.js:1602-1625`, `composer.js:1683` | WIRED_REAL | None |
| `/` Slash command autocomplete popover | `web/ui/composer/composer.js` (`window.csgComposerPalette`) | WIRED_REAL | None |
| `@` Mentions autocomplete popover | `web/ui/composer/composer.js` (`window.csgComposerPalette`) | WIRED_REAL | None |
| Queued messages stack (`Send all`, edit, move, remove) | `web/ui/composer/composer.js` (`csg_runtime.js:541` eager load) | WIRED_REAL | None |
| `holiday-frost-dismiss-button` ("Turn off snow") | `web/ui/shell/shell_hydrate.js:189`, `web/ui/motion/holiday_snow.js:778` | WIRED_REAL | None |
| `#csg-shell-mic` ("Voice input") | None | NOOP_OR_BROKEN | Wire voice dictation in live shell (`composer_voice_ext.js` not loaded) |
| `#csg-composer-seasonal-hat` (`holiday-hat-button`) | `web/ui/composer/composer.js:102` (standalone `#composer-root` only) | NOOP_OR_BROKEN | Bind on live shell DOM (`#csg-composer-seasonal-hat`) |
| `holiday-hat-close-button` (`shell/index.html:423`) | None | NOOP_OR_BROKEN | Bind click to dismiss holiday card in `shell_hydrate.js` |
| `holiday-hat-celebrate-button` (`shell/index.html:424`) | None | PARTIAL | Bind click to trigger celebration/snow puff in `shell_hydrate.js` |
| Attachment retry / zipping / dictation error controls | `web/ui/composer/composer_voice_ext.js:300-566` | PARTIAL | Load or merge voice/error handlers from `composer_voice_ext.js` into live shell |

### 4. chat (`web/ui/chat/chat_renderer.js`, `chat_store.js`)

| Control (`id` / `data-testid` / label) | Current Handler (`file:line`) | Status | Missing Wiring Needed |
|---|---|---|---|
| Copy response icon button | `web/ui/chat/chat_renderer.js:1519` | WIRED_REAL | None |
| Retry response icon button | `web/ui/chat/chat_renderer.js:1321` | WIRED_REAL | None |
| Error banner dismiss button | `web/ui/chat/chat_renderer.js:1328` | WIRED_REAL | None |
| `sidecar://` link pill (`Open the Swarm UI`) | `web/ui/chat/chat_renderer.js`, `shell_hydrate.js` (`csg:open-sidecar`) | WIRED_REAL | None |
| `conversation://` link chip | `web/ui/chat/chat_renderer.js`, `shell_hydrate.js` (`csg:open-conversation`) | WIRED_REAL | None |
| Collapsible tool group (`worked-for-collapsible`) | `web/ui/chat/chat_renderer.js` (`<details>` native + handler) | WIRED_REAL | None |
| Code block Copy button | `web/ui/chat/chat_renderer.js:1519` | WIRED_REAL | None |
| Image attachment thumbnail -> lightbox | `web/ui/chat/chat_renderer.js:237,259` | WIRED_REAL | None |
| Lightbox zoom in / zoom out / reset / wheel / Esc | `web/ui/chat/chat_renderer.js:222-262` | WIRED_REAL | None |
| Scroll-to-bottom pill (`scrollPill`) | `web/ui/chat/chat_renderer.js:1199,1716` | WIRED_REAL | None |
| Load older turns button (`loadOlderBtn`) | `web/ui/chat/chat_renderer.js:1198` | WIRED_REAL | None |
| Standalone view switcher (`Conversation`/`TurnDiff`/`Files`) | `web/ui/chat/chat_renderer.js:1671` | PARTIAL | Standalone harness only; wire TurnDiff/Files tabs in live chat header |
| Standalone chat selector (`selectChat`) | `web/ui/chat/chat_renderer.js:1648` | PARTIAL | Standalone harness only (live shell uses sidebar + tabstrip) |

### 5. chrome (`web/ui/chrome/chrome_controller.js`, `index.html`)

| Control (`id` / `data-testid` / label) | Current Handler (`file:line`) | Status | Missing Wiring Needed |
|---|---|---|---|
| `window-control-install` (PWA install) | `web/ui/shell/shell_hydrate.js:1015`, `chrome_controller.js:856` | WIRED_REAL | None (duplicated in `shell_hydrate.js`) |
| `window-control-minimize` / `maximize` / `close` | `web/ui/chrome/chrome_controller.js` (NOT loaded in live shell) | NOOP_OR_BROKEN | Load `chrome_controller.js` or wire Electron/WCO IPC in `shell_hydrate.js` |
| `#app-menu-zoom-in` / `out` / `reset` | `web/ui/chrome/chrome_controller.js:632-638` | PARTIAL | `chrome_controller.js` not loaded in live shell (zoom wired via keyboard in `csg_runtime.js:516-525`) |
| `#app-menu-devtools` / `#app-menu-relaunch` | `web/ui/chrome/chrome_controller.js:641-644` | PARTIAL | Standalone only; wire in `shell_hydrate.js` app-logo menu |
| `app-logo-menu-zoom-trigger` submenu | `web/ui/chrome/chrome_controller.js:703` | PARTIAL | Standalone only; not loaded in live shell |
| `title-bar-copy-link-menu-item` | `web/ui/chrome/chrome_controller.js:722` | PARTIAL | Standalone only; wire in `shell_hydrate.js` `#titlebar-more-actions` |
| `media-zoom-in` / `out` / `reset` (6 controls) | `web/ui/chrome/chrome_controller.js:795-802` | PARTIAL | Standalone only; not mounted in live shell |
| `#mm-toggle-btn` / `swap` / `resnap` / `rebalance` | `web/ui/chrome/chrome_controller.js:816-825` | PARTIAL | Standalone multi-monitor controls only; not mounted in live shell |

### 6. menus (`web/ui/menus/menus_runtime.js`, `context_menus.js`)

| Control (`id` / `data-testid` / label) | Current Handler (`file:line`) | Status | Missing Wiring Needed |
|---|---|---|---|
| Add Context popup (`menus_runtime.js`) | `web/ui/menus/menus_runtime.js:12,321` | WIRED_REAL | None (loaded via `csg_runtime.js:567`) |
| Pinned Actions popup | `web/ui/menus/menus_runtime.js:16,40,321` | WIRED_REAL | None |
| Model picker dropdown + submenu | `web/ui/shell/shell_hydrate.js:1515`, `menus_runtime.js:321` | WIRED_REAL | None |
| Permissions preset dropdown (`Turbo`/`Auto`/etc.) | `web/ui/shell/shell_hydrate.js:1602`, `menus_runtime.js:321` | WIRED_REAL | None |
| Header More Actions popover | `web/ui/shell/shell_hydrate.js:1716` | WIRED_REAL | None |
| Workspace / Branch / Remote pickers | `web/ui/shell/shell_hydrate.js:5904-5988` | WIRED_REAL | None |
| Right-click context menu on chat messages | `web/ui/menus/context_menus.js:1079` | PARTIAL | `context_menus.js` is NOT loaded in live shell (`csg_runtime.js` only loads `menus_runtime.js`) |
| Right-click context menu on sidebar conversation rows | `web/ui/menus/context_menus.js:1079` | PARTIAL | Load `context_menus.js` in `csg_runtime.js` and bind to `#csg-conversations-list` |
| Right-click context menu on sidebar project rows | `web/ui/menus/context_menus.js:1079` | PARTIAL | Load `context_menus.js` in `csg_runtime.js` and bind to `#csg-projects-list` |
| Right-click context menu on browser tabs | `web/ui/menus/context_menus.js:1079` | PARTIAL | Load `context_menus.js` and bind to `#agy-browser-tabstrip` |
| Context menu submenu pointerenter + keyboard nav | `web/ui/menus/context_menus.js:921-948` | PARTIAL | Not loaded in live shell |
| Context menu `ctx-app` / `ctx-chat` / `ctx-editor` / `ctx-files` ports | `web/ui/ports/ctx-*/` | PARTIAL | Standalone port harnesses only; not wired into live shell |

### 7. settings (`web/ui/settings/settings_modal.js`, `settings_data.js`)

| Control (`id` / `data-testid` / label) | Current Handler (`file:line`) | Status | Missing Wiring Needed |
|---|---|---|---|
| `#csg-settings-close` + backdrop + Escape | `web/ui/settings/settings_modal.js:1037,1086,1324` | WIRED_REAL | None |
| Settings search input | `web/ui/settings/settings_modal.js:1046` | WIRED_REAL | None |
| Keyboard shortcuts filter input | `web/ui/settings/settings_modal.js:1060` | WIRED_REAL | None |
| All Settings nav tabs (`General`, `Appearance`, `Voice`, `Shortcuts`, `Notifications`, `Accounts`, `Mods`, `Multi-Monitor`, `COS`, `Models`, `Usage`, `Permissions`, `Browser`, `Environments`, `Sync`) | `web/ui/settings/settings_modal.js:1073` | WIRED_REAL | None |
| Live Projects rows in Settings sidebar | `web/ui/settings/settings_modal.js:1073` | WIRED_REAL | None |
| Theme / preset picker (`theme_presets.js`) | `web/ui/settings/settings_modal.js:1108-1141` | WIRED_REAL | None |
| Toggle switches & selects across General/Appearance/Mods/Browser | `web/ui/settings/settings_modal.js:1131-1204` | WIRED_REAL | None |
| Usage refresh button | `web/ui/settings/settings_modal.js:1307` | WIRED_REAL | None |
| Environments create input + Create button (`POST /api/envs`) | `web/ui/settings/settings_modal.js:1266-1272` | WIRED_REAL | None |
| Settings sidebar account footer button (`#csg-btn-account`) | `web/ui/settings/settings_modal.js:1073` | WIRED_REAL | None |
| Sync pane `Pair a New Device` / `Start Sync Chain` / `Show QR` / `Scan QR` | `web/ui/settings/settings_modal.js:226-231` | NOOP_OR_BROKEN | Calls `window.csgOpenQrSync()`, which is undefined because `qr_sync_modal.js` is never loaded in live shell |
| Mods toggle -> backend config persistence | `web/ui/settings/settings_modal.js:1161-1177` | PARTIAL | Persists to `localStorage` only; does not POST to devbox `/api/preferences` |

### 8. accounts (`web/ui/accounts/profile_dropdown.js`, `accounts.js`)

| Control (`id` / `data-testid` / label) | Current Handler (`file:line`) | Status | Missing Wiring Needed |
|---|---|---|---|
| `#sidebar-account-footer-button` (opens `#agy-account-menu`) | `web/ui/accounts/profile_dropdown.js:61,706` | WIRED_REAL | None |
| Account menu `Settings` (`Ctrl+,`) | `web/ui/accounts/profile_dropdown.js:487,534` | WIRED_REAL | None |
| Account menu `View Usage` | `web/ui/accounts/profile_dropdown.js:534,597` | WIRED_REAL | None |
| Account menu `Sign out` | `web/ui/accounts/profile_dropdown.js:534` | WIRED_REAL | None |
| Account menu `Sync` (`account-menu-sync-button`) | `web/ui/accounts/profile_dropdown.js:660-663` | NOOP_OR_BROKEN | Calls `window.csgOpenQrSync()` / `window.csgQrSyncModal.open()` which are undefined (load `qr_sync_modal.js`) |
| Standalone `accounts.js` tab switchers (`Account`/`Usage`/`Providers`/`Security`) | `web/ui/accounts/accounts.js:641-647` | PARTIAL | `accounts.js` is NOT loaded in live shell |
| Standalone `Set Primary` / `Disable` / `Remove` / `Claim Banked Reset` | `web/ui/accounts/accounts.js:451-480` | PARTIAL | Not mounted in live shell (Settings -> Accounts should mount or delegate) |
| Standalone provider sign-in cards (`apiSignInProvider`) | `web/ui/accounts/accounts.js:554,595,675` | PARTIAL | Not mounted in live shell |
| Standalone `autoSwitch` / `overages` / `hideInfo` toggles | `web/ui/accounts/accounts.js:696-718` | PARTIAL | Not mounted in live shell |
| Standalone `Delete Data` / `PAC` / `QR` / `Sign Out` buttons | `web/ui/accounts/accounts.js:659,728,741,758` | PARTIAL | Not mounted in live shell |
| Standalone account search filter | `web/ui/accounts/accounts.js:768` | PARTIAL | Not mounted in live shell |

### 9. automations (`web/ui/automations/automations.js`)

| Control (`id` / `data-testid` / label) | Current Handler (`file:line`) | Status | Missing Wiring Needed |
|---|---|---|---|
| Goal Pause/Resume (`data-action="goal-toggle-pause"`) | `web/ui/automations/automations.js:411` | WIRED_REAL | None (lazy-loaded by `shell_hydrate.js` on Automations click) |
| Goal Cancel (`data-action="goal-cancel"`) | `web/ui/automations/automations.js:412` | WIRED_REAL | None |
| Goals Refresh (`data-action="goals-refresh"`) | `web/ui/automations/automations.js:432` | WIRED_REAL | None |
| Schedule repeat / time / every-hours / custom-unit / day-of-month selects | `web/ui/automations/automations.js:493-537` | WIRED_REAL | None |
| Schedule weekday pills (`data-action="sched-toggle-day"`) | `web/ui/automations/automations.js:533` | WIRED_REAL | None |
| Automation row select (`cloud-trigger-row` / `sidecar-row`) | `web/ui/automations/automations.js:615` | WIRED_REAL | None |
| Automation enable/disable switch (`role="switch"`) | `web/ui/automations/automations.js:628` | WIRED_REAL | None |
| Automation Run Now / Restart (`automation-run-now` / `automation-restart`) | `web/ui/automations/automations.js:604-606` | WIRED_REAL | None |
| Create Automation flow (`automation-kind-toggle`, trigger picker) | `web/ui/automations/automations.js` | WIRED_REAL | None |
| Schedule save persistence across reload | `web/ui/automations/automations.js` | PARTIAL | Verify POST `/api/schedules` round-trip when devbox daemon restarts |

### 10. mcp (`web/ui/mcp/mcp_surface.js`, `holywisp_mcp_client.js`)

| Control (`id` / `data-testid` / label) | Current Handler (`file:line`) | Status | Missing Wiring Needed |
|---|---|---|---|
| MCP/Plugins search input | `web/ui/mcp/mcp_surface.js:848` | PARTIAL | `mcp_surface.js` is NOT loaded in live shell (Plugins button renders simplified view in `shell_hydrate.js`) |
| Marketplace browse / Installed tabs | `web/ui/mcp/mcp_surface.js:860` | PARTIAL | Lazy-load `/ui/mcp/mcp_surface.js` when `#plugins-button` is clicked |
| Plugin card click -> detail view | `web/ui/mcp/mcp_surface.js:860` | PARTIAL | Not mounted in live shell |
| Plugin Install / Uninstall / Enable / Disable buttons | `web/ui/mcp/mcp_surface.js:860` | PARTIAL | Not mounted in live shell |
| MCP server OAuth Sign-In / Disconnect buttons | `web/ui/mcp/mcp_surface.js:860` | PARTIAL | Not mounted in live shell |
| MCP server Restart / Logs / Remove buttons | `web/ui/mcp/mcp_surface.js:860` | PARTIAL | Not mounted in live shell |
| Skill card Open / Toggle buttons | `web/ui/mcp/mcp_surface.js:860` | PARTIAL | Not mounted in live shell |
| `holywisp_mcp_client.js` tool invoke action | `web/ui/mcp/holywisp_mcp_client.js` | PARTIAL | Not wired into live shell Plugins view |

### 11. editor (`web/ui/editor/editor_renderer.js`, `diff_engine.js`)

| Control (`id` / `data-testid` / label) | Current Handler (`file:line`) | Status | Missing Wiring Needed |
|---|---|---|---|
| Diff toolbar: Ignore Whitespace toggle | `web/ui/editor/editor_renderer.js:568` | PARTIAL | `editor_renderer.js` is NOT loaded in live shell |
| Diff toolbar: Word Wrap toggle (`#csg-diff-btn-wrap`) | `web/ui/editor/editor_renderer.js:569` | PARTIAL | Lazy-load `editor_renderer.js` in aux Files/Review tab and `#titlebar-open-editor` |
| Diff toolbar: Find toggle (`#csg-diff-btn-find`) | `web/ui/editor/editor_renderer.js:570` | PARTIAL | Not mounted in live shell |
| Diff toolbar: Expand/Collapse All (`#csg-diff-btn-expand`) | `web/ui/editor/editor_renderer.js:571` | PARTIAL | Not mounted in live shell |
| Plugin source caution banner (`#review-plugin-source-caution`) | `web/ui/editor/editor_renderer.js:575` | PARTIAL | Not mounted in live shell |
| Artifact card split button (`#artifact-card-split-button`) | `web/ui/editor/editor_renderer.js:591` | PARTIAL | Not mounted in live shell |
| File tree row click -> open file | `web/ui/editor/editor_renderer.js` | PARTIAL | Not mounted in live shell |
| Inline diff hunk accept / reject / comment buttons | `web/ui/editor/editor_renderer.js` | PARTIAL | Not mounted in live shell |
| Editor tab bar switch / close buttons | `web/ui/editor/editor_renderer.js` | PARTIAL | Not mounted in live shell |

### 12. terminal (`web/ui/terminal/terminal.js`, `overview_panel.js`, `review_diff_view.js`)

| Control (`id` / `data-testid` / label) | Current Handler (`file:line`) | Status | Missing Wiring Needed |
|---|---|---|---|
| Terminal tab select / Split / Kill buttons | `web/ui/terminal/terminal.js:519,530,537,749-757` | WIRED_REAL | None (loaded via `/ui/terminal/index.html` iframe in aux Terminal tab) |
| Terminal New / Empty New / Clear / Maximize / Close | `web/ui/terminal/terminal.js:758-779` | WIRED_REAL | None |
| Terminal command input + Enter submit + history keys | `web/ui/terminal/terminal.js:622-637` | WIRED_REAL | None |
| Terminal active shell picker dropdown | `web/ui/terminal/terminal.js:741-744` | WIRED_REAL | None |
| Terminal card Copy output button | `web/ui/terminal/terminal.js:784` | WIRED_REAL | None |
| Password prompt alert Allow / Dismiss | `web/ui/terminal/terminal.js:674,691,703` | WIRED_REAL | None |
| Overview panel toggle (`toggleBtn`) | `web/ui/terminal/overview_panel.js:398` | WIRED_REAL | None (lazy-loaded by `shell_hydrate.js`) |
| Overview Subagents / Tasks / Goals / Artifacts section toggles | `web/ui/terminal/overview_panel.js:401-429` | WIRED_REAL | None |
| Overview See All / Artifact open buttons | `web/ui/terminal/overview_panel.js:408,435` | WIRED_REAL | None |
| Overview Subagent row click + Stop button | `web/ui/terminal/overview_panel.js:453-465` | WIRED_REAL | None |
| `csg:toggle-terminal-pane` event bridge | `web/ui/terminal/overview_panel.js:578` | WIRED_REAL | None |
| Live PTY WebSocket backend (`terminal_pty_server.mjs`) | `web/ui/terminal/terminal.js:187-189` | PARTIAL | Falls back to simulated local shell when PTY WebSocket server is not running |
| `review_diff_view.js` diff actions | `web/ui/terminal/review_diff_view.js` | PARTIAL | Not directly imported by `shell_hydrate.js` |

### 13. dialogs (`web/ui/dialogs/qr_sync_modal.js`, `dialogs_registry.js`)

| Control (`id` / `data-testid` / label) | Current Handler (`file:line`) | Status | Missing Wiring Needed |
|---|---|---|---|
| `#qr-sync-modal` open bridge (`window.csgOpenQrSync`) | `web/ui/dialogs/qr_sync_modal.js` (NOT loaded in live shell) | NOOP_OR_BROKEN | Lazy-import `/ui/dialogs/qr_sync_modal.js` in `shell_hydrate.js` / `csg_runtime.js` |
| `#qr-sync-close` + backdrop + Escape | `web/ui/dialogs/qr_sync_modal.js:211,213,629` | PARTIAL | Works once `qr_sync_modal.js` is loaded |
| `#qr-tab-present` ("Show QR & 25 Words") | `web/ui/dialogs/qr_sync_modal.js:630` | PARTIAL | Works once `qr_sync_modal.js` is loaded |
| `#qr-tab-scan` ("Scan QR / Join Chain") | `web/ui/dialogs/qr_sync_modal.js:631` | PARTIAL | Works once `qr_sync_modal.js` is loaded |
| `#qr-copy-all-words` + per-word copy buttons | `web/ui/dialogs/qr_sync_modal.js:340,632` | PARTIAL | Works once `qr_sync_modal.js` is loaded |
| `#qr-sync-regenerate` | `web/ui/dialogs/qr_sync_modal.js:633` | PARTIAL | Works once `qr_sync_modal.js` is loaded |
| `#qr-scan-manual-submit` | `web/ui/dialogs/qr_sync_modal.js:634` | PARTIAL | Works once `qr_sync_modal.js` is loaded |
| Global toast dismiss (`dismissToast`) | `web/ui/dialogs/dialogs_registry.js:550` | NOOP_OR_BROKEN | `dialogs_registry.js` is NOT loaded in live shell |
| Global hover tooltips (`pointerover`/`pointerout`/`scroll`) | `web/ui/dialogs/dialogs_registry.js:571-593` | NOOP_OR_BROKEN | `dialogs_registry.js` is NOT loaded in live shell |
| Confirm/Alert modal dialogs (`dialogs_registry.js`) | `web/ui/dialogs/dialogs_registry.js:87,360-361,644` | PARTIAL | Not loaded in live shell |
| Quick-pick dialog list rows | `web/ui/dialogs/dialogs_registry.js:87` | PARTIAL | Not loaded in live shell |

### 14. shortcuts (`web/ui/ports/shortcut-runtime/shortcut_runtime.js`, `web/ui/shortcuts/shortcuts_dispatcher.js`, `web/csg_runtime.js`)

| Control (`id` / `data-testid` / label) | Current Handler (`file:line`) | Status | Missing Wiring Needed |
|---|---|---|---|
| `Alt+1..Alt+9` / `Alt+0` tab switching | `web/ui/ports/shortcut-runtime/shortcut_runtime.js:514,575` | WIRED_REAL | None (loaded via `csg_runtime.js:568`) |
| `Ctrl+,` / `Cmd+,` Open Settings | `web/ui/shell/shell_hydrate.js` (capture phase) | WIRED_REAL | None |
| `Cmd/Ctrl+Shift+N` New Window (`menu:new-window`) | `web/csg_runtime.js:516-519` | WIRED_REAL | None |
| `Cmd/Ctrl+Shift+L` New Conversation | `web/csg_runtime.js:520-522` | WIRED_REAL | None |
| `Cmd/Ctrl+=` / `-` / `0` Zoom in / out / reset | `web/csg_runtime.js:523-531` | WIRED_REAL | None |
| Browser-reserved reload/DevTools passthrough (`Ctrl+R`, `F5`, `F12`, `Ctrl+Shift+I`) | `web/ui/ports/shortcut-runtime/shortcut_runtime.js:420-470` | WIRED_REAL | None (never calls `preventDefault()` in web mode) |
| 126 registry bindings (`shortcut_registry.json`) | `web/ui/ports/shortcut-runtime/shortcut_runtime.js:575-584` | WIRED_REAL | None (dispatches `csg:shortcut` / IPC events) |
| Command Palette UI (`Ctrl+K` / `Cmd+K`, prefix button, search, result rows) | `web/ui/shortcuts/shortcuts_dispatcher.js:1863-1928,2192-2211` | PARTIAL | `shortcuts_dispatcher.js` is NOT loaded in live shell (`shortcut_runtime.js` dispatches event with no palette UI mounted) |
| Shortcuts Cheat-Sheet overlay (`Ctrl+/` / `?`) | `web/ui/shortcuts/shortcuts_dispatcher.js:1923-1928` | PARTIAL | Not loaded in live shell |
| Hold-to-talk voice keybinding (`Ctrl+M` hold / `M` keyup) | `web/ui/shortcuts/shortcuts_dispatcher.js:1971-1980` | PARTIAL | Not wired to live shell voice input (`#csg-shell-mic`) |
