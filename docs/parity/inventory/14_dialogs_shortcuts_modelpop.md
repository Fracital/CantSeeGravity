# Slice 14 Parity Inventory: Dialogs, Shortcuts, Shortcut Runtime, and Model Picker

Audit date: 2026-12-26
Auditor: invb-2
Scope:
- `web/ui/dialogs/`
- `web/ui/shortcuts/`
- `web/ui/ports/shortcut-runtime/`
- `web/ui/modelpop/`
- `src/uikit/dialogs/`
- `src/uikit/shortcuts/`
- `src/uikit/modelpop/`

Reference baseline: Antigravity 2.43.1 (`parity/dom/live_rip/dropdowns.html`, `parity/engine/snapshots/ref/search_palette.json`, `parity/reverse/bundles/main.js`, `parity/css/stylesheets/compiled_tailwind.css`, `docs/parity/interactive-wiring-inventory.md`).

Summary counts:
- Total files: 33
- Total lines: 18,501
- Discrepancies: P0=5, P1=9, P2=6

---

## 1. Files and Line Counts

| Directory | File | Lines | Live Shell / Build Status |
|---|---|---:|---|
| `web/ui/dialogs/` | `OVERLAY_INVENTORY.md` | 52 | Reference doc |
| `web/ui/dialogs/` | `dialogs.css` | 949 | Injected dynamically by `qr_sync_modal.js` |
| `web/ui/dialogs/` | `dialogs_registry.js` | 796 | Copied to `dist/web/ui/dialogs/`, NOT loaded in live shell |
| `web/ui/dialogs/` | `index.html` | 177 | Standalone harness only |
| `web/ui/dialogs/` | `qr_sync_modal.js` | 667 | Lazy-imported by `shell_hydrate.js:5803`, `profile_dropdown.js:756`, `remote_surface.js:435` |
| `web/ui/shortcuts/` | `PARITY_DIFF.md` | 128 | Reference doc |
| `web/ui/shortcuts/` | `SHORTCUT_INVENTORY.md` | 137 | Reference doc |
| `web/ui/shortcuts/` | `index.html` | 123 | Standalone harness only |
| `web/ui/shortcuts/` | `palette.css` | 593 | Copied to `dist/web/ui/shortcuts/`, NOT loaded in live shell |
| `web/ui/shortcuts/` | `shortcuts_dispatcher.js` | 2,352 | Copied to `dist/web/ui/shortcuts/`, NOT loaded in live shell |
| `web/ui/shortcuts/` | `shortcuts_inventory.json` | 2,114 | Copied to `dist/web/ui/shortcuts/`, NOT loaded in live shell |
| `web/ui/shortcuts/` | `test_shortcuts_dispatch.mjs` | 253 | Standalone Node unit test |
| `web/ui/ports/shortcut-runtime/` | `PARITY_DIFF.md` | 150 | Reference doc |
| `web/ui/ports/shortcut-runtime/` | `generate_registry.mjs` | 772 | Codegen script (reads `main.js` + `en.json`) |
| `web/ui/ports/shortcut-runtime/` | `index.html` | 12 | Standalone harness only |
| `web/ui/ports/shortcut-runtime/` | `shortcut_registry.json` | 3,064 | Fetched at runtime by `shortcut_runtime.js` `autoBoot()` |
| `web/ui/ports/shortcut-runtime/` | `shortcut_runtime.css` | 18 | Standalone harness only |
| `web/ui/ports/shortcut-runtime/` | `shortcut_runtime.js` | 610 | Loaded in live shell via `web/csg_runtime.js:576` |
| `web/ui/ports/shortcut-runtime/` | `test_shortcut_runtime.mjs` | 379 | Standalone Node unit test |
| `web/ui/modelpop/` | `brand_family_svgs.js` | 38 | Used by `web/ui/menus/menu_icons.js` and `verify_menu_glyphs.mjs` |
| `web/ui/modelpop/` | `index.html` | 271 | Standalone harness only |
| `web/ui/modelpop/` | `modelpop.css` | 559 | Copied to `dist/web/ui/modelpop/`, NOT loaded in live shell |
| `web/ui/modelpop/` | `modelpop.js` | 1,041 | Copied to `dist/web/ui/modelpop/`, NOT loaded in live shell |
| `web/ui/modelpop/` | `test_modelpop.mjs` | 159 | Standalone Node unit test |
| `src/uikit/dialogs/` | `csg_uikit_dialogs.c` | 541 | NOT compiled in `Makefile`, NOT registered in `csg_ports_registry.c` |
| `src/uikit/dialogs/` | `csg_uikit_dialogs.h` | 233 | Unused outside `src/uikit/dialogs/` |
| `src/uikit/dialogs/` | `test_uikit_dialogs.c` | 106 | Standalone C unit test |
| `src/uikit/shortcuts/` | `csg_uikit_shortcuts.c` | 414 | NOT compiled in `Makefile`, NOT registered in `csg_ports_registry.c` |
| `src/uikit/shortcuts/` | `csg_uikit_shortcuts.h` | 163 | Unused outside `src/uikit/shortcuts/` |
| `src/uikit/shortcuts/` | `test_uikit_shortcuts.c` | 226 | Standalone C unit test |
| `src/uikit/modelpop/` | `csg_uikit_modelpop.c` | 948 | NOT compiled in `Makefile`, NOT registered in `csg_ports_registry.c` |
| `src/uikit/modelpop/` | `csg_uikit_modelpop.h` | 256 | Unused outside `src/uikit/modelpop/` |
| `src/uikit/modelpop/` | `test_uikit_modelpop.c` | 200 | Standalone C unit test |
| **TOTAL** | **33 files** | **18,501** | **2 JS modules active in live shell; 0 of 3 C11 surfaces linked** |

Directory subtotals:
- `web/ui/dialogs/`: 5 files, 2,641 lines
- `web/ui/shortcuts/`: 7 files, 5,700 lines
- `web/ui/ports/shortcut-runtime/`: 7 files, 5,005 lines
- `web/ui/modelpop/`: 5 files, 2,068 lines
- `src/uikit/dialogs/`: 3 files, 880 lines
- `src/uikit/shortcuts/`: 3 files, 803 lines
- `src/uikit/modelpop/`: 3 files, 1,404 lines

---

## 2. Implemented and Verified 1:1

1. **Overlay Z-Index Layer Stack (`web/ui/dialogs/dialogs_registry.js:10-21`, `dialogs.css:37-46`, `src/uikit/dialogs/csg_uikit_dialogs.h:30-42`)**:
   - Exact Antigravity 2.43.1 stacking order matches `main.js`: sidebar backdrop `40`, sidebar drawer `50`, bottom sheet backdrop `4000`, bottom sheet viewport `4001`, modal shell `5000`, quick-input `5050`, popover/webview card `6000` (and live dropdown `2147482000` in `.agy-popover-positioner`), toast `7000`, compact tooltip `8000`.
2. **Verbatim Dropdown/Overlay Tailwind Classes (`web/ui/dialogs/dialogs_registry.js:36-43`, `web/ui/modelpop/modelpop.js:378-385`)**:
   - Matches `parity/dom/live_rip/dropdowns.html` (`agy-overlay surface-glass bg-card text-foreground rounded-[10px] border border-border shadow-md ...`, `agy-overlay-item group w-full ...`).
   - `.toast-root` stacking math (`--peek: 12px`, `--gap: 8px`, `--scale`, `--expanded-y`) and `.aux-drawer-*` swipe CSS variables in `dialogs.css:704-775, 813-911` match `compiled_tailwind.css`.
3. **QR Sync Enrollment Validation and 7-State Machine (`web/ui/dialogs/qr_sync_modal.js:18-137, 173-490`)**:
   - Enforces v2 JSON schema (`chain_seed` 64-char hex, `enroll_code` 32-char hex, TTL <= 3600s, expiry countdown), 25-word Brave-v2 sync chain parser, `getUserMedia` + `BarcodeDetector` camera scanner with graceful fallback, and all 7 states (`generating`, `ready`, `copied`, `expired`, `scanning`, `scanned`, `failed`).
   - Wired via `createEdgeQrHandlers` to `POST /v1/trust/qr-code` and `POST /v1/trust/qr-redeem`.
4. **Browser-Reserved Reload and DevTools Passthrough (`web/ui/ports/shortcut-runtime/shortcut_runtime.js:445-456`, `web/ui/shortcuts/shortcuts_dispatcher.js:1645-1654`)**:
   - Both modules explicitly exempt `Ctrl+R`, `Ctrl+Shift+R`, `Meta+R`, `F5`, `F12`, and `Ctrl+Shift+I` (and `Ctrl+Shift+J` in `shortcut_runtime.js`) from `preventDefault()` in web mode.
   - `Ctrl+Shift+O` / `Shift+Cmd+O` is cleanly unbound in both shortcut engines and verified by unit tests.
5. **126-Row Grounded Shortcut Registry Generator (`web/ui/ports/shortcut-runtime/generate_registry.mjs`, `shortcut_registry.json`)**:
   - Extracts all 96 `jra`/`sk`/`ygf` actions from `parity/reverse/bundles/main.js`, resolves labels via `parity/assets/fetched/i18n/en.json`, and merges Electron `menu.js`, `keybindings.js`, `computerTray.js`, `Jud` (`proceedPlanArtifact`), and FastPick bindings into both `shortcut_registry.json` and `src/uikit/ports/shortcut-runtime/csg_shortcut_runtime_data.inc` (which IS compiled in `Makefile:32` and registered in `csg_ports_registry.c:22`).
6. **Model Picker Captured Geometry, 14x14 Family SVGs, and 8 Verbatim Material Symbols Glyphs (`web/ui/modelpop/modelpop.js:37-48, 667-729`, `brand_family_svgs.js`)**:
   - `CAPTURED_RECTS` matches `05_model_picker.json` and `10_execution_mode_menu.json` (`354x222`, `176x124`, `406x173`, `640x480`).
   - All 8 UI glyphs (`refresh`, `chevronRight`, `keyboardArrowDown`, `check`, `speed`, `info`, `add`, `close`) use verbatim Material Symbols SVG paths verified by SHA-8 in `test_modelpop.mjs`.
   - `prefixSvgDefs()` prevents gradient ID collisions when multiple Gemini/GLM/MiniMax/Step icons render simultaneously.
7. **Zero-Alloc Static-Const C11 Descriptors (`src/uikit/{dialogs,shortcuts,modelpop}/`)**:
   - All three C11 modules mount cleanly into `csg_vdom_t` with `alloc_count == 0` and zero idle timers in their standalone unit tests (`test_uikit_dialogs.c`, `test_uikit_shortcuts.c`, `test_uikit_modelpop.c`).
   - `csg_modelpop_sync_from_adapter()` correctly integrates with `csg_custom_model_registry_t`, preserving per-model `enabled` flags across re-syncs and falling back to `orchestrator-gemini-neon-medium` when the active custom model is removed.

---

## 3. Exact Visual, Layout, CSS, and DOM Discrepancies (P0 / P1 / P2)

### P0 (Critical - 5)

1. **[P0-1] Hardcoded 1829x983 `position: fixed` coordinates on all 11 overlays including live QR Sync modal (`web/ui/dialogs/dialogs.css:97-285`)**:
   - `#qr-sync-modal`, `#qr-sync-backdrop`, `#qr-sync-frame` (`left: 634.5px; top: 161.5px; width: 560px; height: 660px;`), and every child `#qr-sync-*` / `#qr-tab-*` / `#qr-scan-*` element use hardcoded `position: fixed` pixel coordinates computed for an exact `1829x983` viewport.
   - Because `qr_sync_modal.js:65-75` dynamically injects `/ui/dialogs/dialogs.css` into the live shell, opening the QR Sync modal on any viewport other than 1829x983 renders it off-center, and on mobile viewports (e.g. 390x844) `left: 634.5px` pushes the entire modal completely off-screen.
   - The same hardcoded 1829x983 ID rules override the responsive flex rules on `#modal-dialog-frame`, `#quick-input-widget`, `#popover-dropdown-panel`, `#bottom-sheet-aux-drawer`, `#webview-prompt-card`, `#agent-input-banner`, `#toast-notification-stack`, and `#ssh-connect-dialog`.
2. **[P0-2] Live `shortcut_runtime.js` `autoBoot()` kills 50% of shortcuts (63/126), skips text-input guard, and mismatches live shell event name (`web/ui/ports/shortcut-runtime/shortcut_runtime.js:470-488, 500-520, 568-586`)**:
   - `autoBoot()` calls `createShortcutRuntime(reg, { bindWebDisabled: true })` without passing `getActiveScope`. `defaultScope` is `"global"`, and `scopeRank()` returns `0` for any scope other than `activeScope`, `"global"`, or `"window"`.
   - In `shortcut_registry.json`, 63 of 126 rows are scoped to `conversation` (28), `composer` (14), `editor` (13), `terminal` (5), or `palette` (3). All 63 (including `Ctrl+/` model selector, `Ctrl+;` project selector, `Ctrl+.` env selector, `Alt+ArrowDown/Up` conversation nav, `Ctrl+M` voice, `Ctrl+F` find, `Ctrl+D` split, `Alt+Enter` accept step) can NEVER match in the live shell.
   - `onKeyDown` never checks if focus is in `<input>`, `<textarea>`, or `contentEditable` before matching.
   - `shortcut_runtime.js:441` dispatches `window` event `csg:shortcut-dispatch`, whereas `web/ui/shell/shell_hydrate.js:5825` listens to `csg:shortcut` (which only the unloaded `shortcuts_dispatcher.js` emits).
3. **[P0-3] Three major UI modules (`dialogs_registry.js`, `shortcuts_dispatcher.js`, `modelpop.js`) are orphaned from live shell boot (`web/ui/shell/index.html`, `web/csg_runtime.js`, `web/astro/`)**:
   - Confirmed against `docs/parity/interactive-wiring-inventory.md` and repo-wide grep:
     - `web/ui/shortcuts/shortcuts_dispatcher.js` + `palette.css` are never loaded, so `Ctrl+K` / `Ctrl+Shift+P` FastPick Command Palette UI and `Ctrl+Shift+/` Shortcuts Overlay do not exist in the live shell.
     - `web/ui/dialogs/dialogs_registry.js` is never loaded, so `window.csgDialogs`, `window.csgToast`, `window.csgConfirm`, and global `[data-tooltip-text]` CompactTooltips are absent in the live shell.
     - `web/ui/modelpop/modelpop.js` + `modelpop.css` are never loaded, so `window.CSGModelPop` is `undefined` even though `web/ui/settings/settings_data.js:707,713` advertises it for Custom API model management.
4. **[P0-4] Broken global bridge in `shortcut_runtime.js` for palette and shortcuts overlay (`web/ui/ports/shortcut-runtime/shortcut_runtime.js:389, 408`)**:
   - `dispatchTarget()` invokes `window.AntigravityShortcuts.openPalette(prefix)` and `window.AntigravityShortcuts.openShortcutsOverlay()`.
   - `window.AntigravityShortcuts` does not exist anywhere in the codebase (`shortcuts_dispatcher.js` exports `window.CsgShortcutsController`).
   - Furthermore, the `overlay:shortcuts` branch (`shortcut_runtime.js:404-412`) does not even emit a `csg:open-shortcuts-overlay` CustomEvent fallback.
5. **[P0-5] C11 UIKit surfaces `dialogs`, `shortcuts`, and `modelpop` are uncompiled/unregistered and collide on VDOM node IDs `600..674` (`Makefile`, `src/web/csg_ports_registry.c`, `src/uikit/{dialogs,shortcuts,modelpop}/`)**:
   - None of `csg_uikit_dialogs.c`, `csg_uikit_shortcuts.c`, or `csg_uikit_modelpop.c` appear in `Makefile` or `src/web/csg_ports_registry.c` (only `src/uikit/ports/shortcut-runtime/csg_shortcut_runtime.c` is compiled and registered as `CSG_SURF_ID_SHORTCUT_RT = 16`).
   - All three define overlapping VDOM node IDs: `dialogs` uses `600..674`, `shortcuts` uses `601..616`, and `modelpop` uses `600..666`. Mounting any two into a shared `csg_vdom_t` corrupts the node table.

### P1 (High - 9)

1. **[P1-1] FastPick palette CSS uses fixed pixel top offset and fixed listbox height (`web/ui/shortcuts/palette.css:142, 294`)**:
   - `.agy-fastpick-backdrop` uses `padding-top: 246px` instead of Antigravity's `padding-top: 25vh` (ref `main.js@10070368`, `search_palette.json` at `1829x983` has `y: 245.75`). On a 720px-tall laptop or mobile screen, `246px` pushes the palette off the bottom.
   - `.agy-fastpick-listbox` hardcodes `height: 492px` in addition to `max-height: 50vh`, forcing an empty 492px box when only 1-2 results match.
2. **[P1-2] FastPick filter/sort UI, delete button, conversation icons, and Home/End/Ctrl+Enter keys are missing from rendered palette (`web/ui/shortcuts/shortcuts_dispatcher.js:1895-1940, 2115-2290`)**:
   - `#csg-fastpick-filter` in `web/ui/shortcuts/index.html:64` has no event listener in `mount()`.
   - `renderResults()` never renders the sort/filter popover (`palette-sort-last_updated`, `palette-sort-last_user_prompt`, `palette-filter-unread`, `palette-filter-archived`, `palette-filter-scheduled`), `palette-delete-button`, or `palette-conversation-icon` (even though `SHORTCUT_ANCHOR_SPECS` lists all 14 `data-testid`s and `setSortBy`/`toggleFilter`/`deleteConversation` exist on the controller).
   - `handlePaletteKeydown()` (`shortcuts_dispatcher.js:2266-2290`) omits `Home`, `End`, and `Ctrl+Enter`/`Cmd+Enter` (which `SHORTCUT_INVENTORY.md` row 104 claims are supported).
3. **[P1-3] Command Palette data sources are hardcoded mock arrays (`web/ui/shortcuts/shortcuts_dispatcher.js:30-58, 2088-2110`)**:
   - `Conversations` mode searches 14 static `CAPTURED_CONVERSATIONS` entries rather than live conversations.
   - `Files`, `Projects`, and `Code Search` modes all fall through to filtering the 10 static `CAPTURED_ROUTES` strings (`/auth`, `/files`, etc.) with no real file/project/code search provider.
4. **[P1-4] `Alt+1..9` / `Alt+0` tab switching in `shortcut_runtime.js` mutates DOM classes without switching active chat state (`web/ui/ports/shortcut-runtime/shortcut_runtime.js:67-134`)**:
   - `switchTabByDigit()` sets `aria-selected`, `data-active`, and `.is-active` directly on `.agy-tab` nodes and dispatches `csg:tab-switched`, which has zero listeners in `shell_hydrate.js` or `csg_runtime.js`. Clicking/activating the underlying conversation in `shell_hydrate.js` never occurs.
5. **[P1-5] Web-disabled shortcuts (`disableInWeb: true`) are intercepted in browser mode (`web/ui/ports/shortcut-runtime/shortcut_runtime.js:571,580`, `web/ui/shortcuts/shortcuts_dispatcher.js:1975`)**:
   - `shortcut_runtime.js` `autoBoot()` forces `bindWebDisabled: true`, calling `preventDefault()` on browser-native shortcuts (`Ctrl+W`, `Ctrl+T`, `Ctrl+Shift+T`, `Ctrl+N`, `Ctrl+Shift+N`, `Ctrl+Q`, `Ctrl+1..9`, `Ctrl+Tab`, `Ctrl+Shift+Tab`) in web hosts.
   - `shortcuts_dispatcher.js` `handleGlobalKeydown()` never inspects `entry.disableInWeb` at all.
6. **[P1-6] Model Picker (`web/ui/modelpop/`) lacks backend API calls, keyboard navigation, outside-click dismissal, and hover-triggered effort submenu (`web/ui/modelpop/modelpop.js`, `index.html`)**:
   - Zero `fetch()` calls: `#csg-api-keys-form` / `#csg-custom-model-detect` ("Auto-Detect"), `#csg-model-selector-refresh` ("Refresh plan and quota"), and `#csg-model-selector-view-usage` ("View Usage") have no click/submit handlers even in `web/ui/modelpop/index.html`.
   - No `ArrowUp`/`ArrowDown`/`ArrowRight`/`Escape` roving focus or outside `pointerdown` close.
   - `index.html:206-209` unconditionally renders `#csg-effort-submenu` whenever `pickerOpen` is true, instead of opening on model-row hover/ArrowRight.
   - `index.html:19-163` hardcodes 1829x983 `position: absolute` coordinates for every panel.
7. **[P1-7] QR Sync modal DOM/JS mismatch (`web/ui/dialogs/qr_sync_modal.js:46-61, 244-252` vs `web/ui/dialogs/index.html:142-160`)**:
   - `switchMode()` queries `#qr-present-pane` and `#qr-scan-pane` and sets `.hidden`, but neither element exists in `QR_MODAL_HTML` or `web/ui/dialogs/index.html` (visibility relies purely on CSS `[data-open][data-qr-mode=...]` rules in `dialogs.css:195-208`).
   - Submit button text is `"Link Device"` in `qr_sync_modal.js:59` vs `"Approve Device"` in `web/ui/dialogs/index.html:158` and `csg_uikit_dialogs.c:438`.
   - Header comment (`qr_sync_modal.js:14`) cites `/v1/trust/enroll` + `/v1/trust/approve` while `createEdgeQrHandlers` (`lines 560, 581`) calls `/v1/trust/qr-code` and `/v1/trust/qr-redeem`.
8. **[P1-8] Overlay registry drift and incomplete dialog implementations (`web/ui/dialogs/dialogs_registry.js` vs `src/uikit/dialogs/csg_uikit_dialogs.c`)**:
   - `csg_uikit_dialogs.c` registers 18 overlays (`settings-modal` and `qr-sync-modal` included), while `dialogs_registry.js` registers 16 (`qr-sync-modal` omitted from `OVERLAY_REGISTRY`).
   - `window.csgConfirm()` (`dialogs_registry.js:689-754`) has no `Tab` focus trap and does not restore focus to the opener element on close.
   - `OverlayController` defines registry entries for `confirm-alert-dialog`, `confirm-delete-conversation`, `confirm-archive-conversation`, `rename-conversation-dialog`, `permissions-form-dialog`, and `media-lightbox-modal`, but `web/ui/dialogs/index.html` has no DOM nodes for any of those IDs (`open()` returns `false`).
9. **[P1-9] Three-way shortcut registry drift across `shortcuts/`, `shortcut-runtime/`, and `src/uikit/shortcuts/`**:
   - `shortcuts_inventory.json` / `shortcuts_dispatcher.js` has 105 actions (omits `electron.newWindow`, `electron.quit`, `electron.reload`, `electron.forceReload`, and `mentionSelection` binding `Ctrl+L`); `shortcut_registry.json` has 109 actions / 126 rows.
   - `zoomIn`/`zoomOut`/`zoomReset` are unbound in `shortcuts_dispatcher.js`, bound to `ipc:window:zoom-in/out/reset` in `csg_uikit_shortcuts.c:214-217`, and bound to `ipc:menu:hub-zoom-in/out/reset` in `shortcut_registry.json`.
   - `settings.search` targets `palette:settings:` in `shortcuts_dispatcher.js` and `csg_uikit_shortcuts.c`, vs `route:/settings?search=1` in `shortcut_registry.json`.

### P2 (Medium / Low - 6)

1. **[P2-1] Model family icon inconsistencies (`web/ui/modelpop/brand_family_svgs.js:18, 26`)**:
   - `"kali"` embeds a raster `<image href="data:image/webp;base64,..."/>` inside `<svg>`, whereas all other families are pure SVG vector paths.
   - `"tokenmaxxing"` specifies `width="16" height="16"` instead of the shared `14x14` icon box contract (`ICON_METRICS.boxPx === 14`).
2. **[P2-2] Dead/unmounted code in `modelpop.js` (`web/ui/modelpop/modelpop.js:34, 991-1017`)**:
   - `SPRITE_URL = "../assets/sprite.svg"` is unused.
   - `renderQuotaAndContextHtml()` is never called outside `test_modelpop.mjs`, and `createStore()` initial state does not define `quotaRemainingPct`, `quotaRefreshing`, or `contextUsagePct`.
3. **[P2-3] Non-ASCII characters and stale counts in source/tests (`dialogs_registry.js:532`, `dialogs/index.html:41`, `test_uikit_modelpop.c:89`, `shortcuts_dispatcher.js`)**:
   - `dialogs_registry.js:532` uses Unicode multiplication sign (`\u00d7`) instead of ASCII `x` or SVG close glyph.
   - `web/ui/dialogs/index.html:41` comment says `39 nodes, IDs 600..638` (actual: 75 nodes, `600..674`); `test_uikit_modelpop.c:89` prints `33 nodes` when `CHECK(surf->node_count == 67u)` runs on line 43.
4. **[P2-4] Prototype method assigned inside `mount()` (`web/ui/shortcuts/shortcuts_dispatcher.js:1957`)**:
   - `CsgShortcutsController.prototype.handleGlobalKeydown` is assigned inside `mount()`, so invoking it before `mount()` throws `TypeError`, and repeated `mount()` calls overwrite the prototype method.
5. **[P2-5] Naive popover positioning (`web/ui/dialogs/dialogs_registry.js:405-410`)**:
   - `_positionPopover()` uses hardcoded `window.innerWidth - 300` and `window.innerHeight - 220` clamps instead of measuring rendered popover bounds and flipping `data-side="top"` / `"bottom"` like Antigravity Base UI Popover.
6. **[P2-6] Missing Toast and CompactTooltip micro-interactions (`web/ui/dialogs/dialogs_registry.js:474-593`)**:
   - Toast stack (`pushToast`) lacks pause-on-hover/focus, swipe-to-dismiss (`down`/`right`), hover-to-expand (`data-expanded`), and NUX toast `--nux-offset` calculation.
   - CompactTooltip (`bindTooltips`) only listens to `pointerover`/`pointerout`, omitting `:focus-visible` keyboard trigger, `dragstart` dismissal, and `clickable` interactive tooltip mode.

---

## 4. Broken, Unwired, Partial Features and Missing Antigravity Systems

### Broken / Unwired in Live Shell
- **FastPick Command Palette (`Ctrl+K`, `Ctrl+Shift+P`, `Ctrl+P`, `Ctrl+Shift+K`, `Ctrl+Shift+F`)**: `shortcut_runtime.js` dispatches `csg:open-command-palette` and tries to call nonexistent `window.AntigravityShortcuts.openPalette`, with no listener in `shell_hydrate.js` and `shortcuts_dispatcher.js` not loaded.
- **Keyboard Shortcuts Cheat-Sheet Overlay (`Ctrl+Shift+/`)**: `shortcut_runtime.js` calls nonexistent `window.AntigravityShortcuts.openShortcutsOverlay` and emits no fallback event.
- **Scoped Keyboard Shortcuts (63 of 126 rows)**: Dead in `shortcut_runtime.js` `autoBoot()` because `getActiveScope` is never provided (defaults to `"global"`).
- **Global Toast Stack, Confirm Dialogs, and Tooltips**: `dialogs_registry.js` is never loaded in the live shell.
- **Model Picker & Custom API Auto-Detect Popup (`@ui-modelpop`)**: `modelpop.js` is never loaded in the live shell; `window.CSGModelPop` is `undefined`.
- **SSH Connect Dialog (`#ssh-connect-dialog`)**: Exists only in standalone `web/ui/dialogs/index.html` and `csg_uikit_dialogs.c`; `ssh:connect` / `ssh:choose-config-file` only dispatch `csg:overlay-action` with no backend IPC/API handler.

### Missing Antigravity 2.43.1 Systems (present in `main.js` / `OVERLAY_INVENTORY.md`, absent here)
1. **Confirm Delete / Archive / Rename Conversation Modals** (`confirm-delete-conversation`, `confirm-archive-conversation`, `rename-conversation-dialog`): Registry entries exist in `dialogs_registry.js` and `csg_uikit_dialogs.c`, but zero DOM templates or action wiring exist.
2. **Permissions Form & Dynamic OAuth Ready Dialogs** (`declared-permissions-dialog`, `dynamic-oauth-ready-modal` in `main.js@9150658, @9238690`): No DOM or form implementation.
3. **Sidecar Logs & Sidecar Details Dialogs** (`main.js@9287715, @9293494`): Mentioned in `OVERLAY_INVENTORY.md`, completely absent from `dialogs_registry.js`, `index.html`, and `csg_uikit_dialogs.c`.
4. **Markdown Table Lightbox & Raw Text Lightbox** (`main.js@5534693, @9707879`): Mentioned in `OVERLAY_INVENTORY.md`, completely absent from `dialogs_registry.js`, `index.html`, and `csg_uikit_dialogs.c`.
5. **Media Lightbox Modal with ArrowLeft/ArrowRight Gallery & `i` Info Panel** (`main.js@4088225, @4095997`): Registry entry only; no DOM or keyboard gallery navigation in `web/ui/dialogs/`.
6. **Webview Device Chooser Bubble** (`webview-device-chooser-bubble`, `main.js@6873549`): Mentioned in `OVERLAY_INVENTORY.md`, absent from `dialogs_registry.js`, `index.html`, and `csg_uikit_dialogs.c`.
7. **NUX Status Toast (`B1d`, `main.js@10096300`)**: Absent from `dialogs_registry.js` and `csg_uikit_dialogs.c`.
8. **User-Customizable Keybindings Persistence**: Antigravity allows rebinding any of the 96 `ygf` actions in Settings > Shortcuts and persists overrides; neither `shortcuts_dispatcher.js` nor `shortcut_runtime.js` supports runtime rebinding or persistence.
9. **Hold-to-Talk Voice State Machine (`startVoiceRecording` / `stopVoiceRecording`)**: `shortcut_runtime.js` fires `isHold: true` on `keyup`, but has no hold-duration threshold or live `#csg-shell-mic` integration.

---

## 5. C11, Mobile, and Native Desktop Parity Gaps

### C11 / Native Desktop Gaps
1. **Unlinked C11 UIKit Surfaces**: `src/uikit/dialogs/csg_uikit_dialogs.c`, `src/uikit/shortcuts/csg_uikit_shortcuts.c`, and `src/uikit/modelpop/csg_uikit_modelpop.c` are not listed in `Makefile` and not registered in `src/web/csg_ports_registry.c`. Only `src/uikit/ports/shortcut-runtime/csg_shortcut_runtime.c` is built into the native binary.
2. **VDOM Node ID Collisions**: All three unlinked C11 surfaces allocate overlapping node IDs (`600..674`, `601..616`, `600..666`). Each surface needs a disjoint ID range (or surface-scoped VDOM addressing) before native desktop registration.
3. **Hardcoded 1829x983 C11 Node Geometry**: Every `csg_uikit_node_t` in `csg_uikit_dialogs.c`, `csg_uikit_shortcuts.c`, and `csg_uikit_modelpop.c` stores static pixel coordinates for a `1829x983` viewport with no dynamic layout/relayout pass when the native desktop window is resized.
4. **Native Desktop Global Shortcuts and Electron IPC**: `computerUse.stopAll` (OS-level global shortcut), `electron.quit`, `electron.reload`, `electron.forceReload`, `electron.toggleDevTools`, and `ssh:*` IPC channels have no native C11 desktop handler wired behind `csg_shortcut_runtime.c`.
5. **Model Picker Custom Model Sync on Native Desktop**: `csg_modelpop_sync_from_adapter()` exists and passes unit tests in `test_uikit_modelpop.c`, but is never called from the native desktop startup or provider refresh path.

### Mobile Parity Gaps (390px-430px Touch Viewports)
1. **QR Sync Modal Off-Screen on Mobile (P0)**: `dialogs.css:181-285` positions `#qr-sync-frame` at `left: 634.5px; top: 161.5px; width: 560px; height: 660px;` with `position: fixed` children, making QR pairing completely unusable on mobile phones and tablets.
2. **All Other Dialogs Fixed to 1829x983**: `#modal-dialog-frame`, `#quick-input-widget`, `#bottom-sheet-aux-drawer`, `#toast-notification-stack` (`left: 1433px`), and `#ssh-connect-dialog` are all fixed off-screen on mobile.
3. **Bottom Sheet Touch/Swipe Dismissal Missing**: `dialogs.css:704-775` implements `.aux-drawer-popup` swipe CSS variables (`--drawer-swipe-movement-y`, `--drawer-swipe-progress`, `[data-swiping]`), and `dialogs_registry.js` declares `swipeDown: true`, but zero `pointerdown`/`pointermove`/`pointerup` touch-drag JS handlers exist to drive swipe-to-dismiss.
4. **Model Picker Mobile Sheet Fallback Missing**: On narrow/coarse-pointer viewports, Antigravity converts popovers/model pickers into a bottom sheet (`JM`) with `pointer-coarse:min-h-11` (44px touch targets). `modelpop.css` has fixed `354px` / `406px` / `640px` widths and `24px` row heights with no `@media (pointer: coarse)` or mobile bottom-sheet adaptation.
5. **Command Palette Mobile Viewport Overflow**: `palette.css:142,294` hardcodes `padding-top: 246px` and `height: 492px` on `.agy-fastpick-listbox`, overflowing mobile screens (especially when the virtual keyboard is open).
6. **Safe-Area Insets**: Only `.aux-drawer-popup` uses `env(safe-area-inset-bottom)`; `#qr-sync-frame`, `.toast-viewport`, `.agy-sidebar-drawer`, and `.agy-fastpick-dialog` do not account for mobile safe-area insets.
