# Slice 09 Parity Inventory: Settings and Themes

Audit date: 2026-12-26
Auditor: inva-3 (Batch 2/4, 24-Agent Full Codebase & Mobile Parity Inventory)
Scope: `web/ui/settings/`, `src/uikit/settings/`, `src/ui/csg_settings.{h,c}`, `src/ui/csg_theme.{h,c}`
Reference baseline: Antigravity 2.43.1 (`parity/dom/live_rip/settings.{html,json}`, `parity/engine/snapshots/ref/settings_{general,appearance,usage}.json`, `web/ui/settings/captures/pane_*.json`, `parity/reverse/bundles/main.js`, `docs/parity/interactive-wiring-inventory.md`)

Severity counts: **P0 = 6**, **P1 = 10**, **P2 = 8** (24 total findings)

---

## 1. Files and Line Counts

### Authored Code and Header Files (12 files, 5,086 lines)

| File | Lines | Role |
|---|---:|---|
| `web/ui/settings/index.html` | 26 | Standalone Settings preview harness |
| `web/ui/settings/settings_append.css` | 519 | Hand-written theme variables, modal framing, and control styles |
| `web/ui/settings/settings_data.js` | 1,235 | Data-driven pane/section/control tables, event IDs, SVG paths, pref keys, anchors |
| `web/ui/settings/settings_modal.js` | 1,372 | Settings modal renderer, state store, live fetchers, DOM event wiring |
| `web/ui/settings/theme_presets.js` | 445 | 37 theme presets, 65 wallpapers, WCAG contrast derivation, CSS builder |
| `src/uikit/settings/csg_uikit_settings.h` | 285 | Static-const C11 UIKit Settings descriptor and event/usage API |
| `src/uikit/settings/csg_uikit_settings.c` | 707 | Static-const VDOM nodes (44), tokens (21), events (42), controls (41), 37 presets, handler |
| `src/uikit/settings/test_uikit_settings.c` | 161 | Unit tests for descriptor geometry, zero-alloc VDOM mount, and event wiring |
| `src/ui/csg_settings.h` | 76 | Core C11 Settings state struct, 4 sections, 11 tab enums, nav descriptors |
| `src/ui/csg_settings.c` | 108 | Default state initializer, tab/section label tables, 13 hardcoded nav rects |
| `src/ui/csg_theme.h` | 53 | Core C11 4-theme enum (`DARCY_PINK`, `STOCK_DARK`, `STOCK_LIGHT`, `SNOW`) and layout metrics |
| `src/ui/csg_theme.c` | 99 | Static 4-theme RGBA token table and 1829x983 layout metrics |
| **Authored Subtotal** | **5,086** | **12 files** |

### Verbatim Antigravity CSS and Capture Assets (25 files, 49,032 text lines + 11 binary PNGs)

| Path | Count | Lines | Verification |
|---|---:|---:|---|
| `web/ui/settings/css/compiled_tailwind.css` | 1 | 16,936 | Byte-identical to `parity/css/stylesheets/compiled_tailwind.css` |
| `web/ui/settings/css/jetbox.css` | 1 | 3,328 | Byte-identical to `parity/css/stylesheets/jetbox.css` |
| `web/ui/settings/css/live.css` | 1 | 9,992 | Byte-identical to `parity/css/stylesheets/live.css` |
| `web/ui/settings/captures/pane_*.json` + `summary.json` | 11 | 18,776 | Live Antigravity 2.43.1 captures of 10 panes (general..conversations) |
| `web/ui/settings/captures/*.png` | 11 | binary | 10 reference pane PNGs + `rebuilt_general.png` |
| **Total Slice Inventory** | **37** | **54,118** | **12 code + 3 verbatim CSS + 11 JSON + 11 PNG** |

---

## 2. Implemented and Verified 1:1

1. **Verbatim Antigravity stylesheets (`web/ui/settings/css/{compiled_tailwind,jetbox,live}.css`)**: Verified byte-for-byte identical via `cmp` against `parity/css/stylesheets/`.
2. **37 Theme Presets and WCAG contrast engine (`web/ui/settings/theme_presets.js:1-445`, `src/uikit/settings/csg_uikit_settings.c:497-536`)**: All 37 Antigravity theme presets (`abstract` through `custom`, including `christmas` with `#0c1f17` / `#e23a3a` / `#fbf3e4` and `pink` with `#d9468f` / `#ff2e93` / `#ffffff`) and all 65 shader/wallpaper entries (`SETTINGS_WALLPAPERS`) are ported verbatim from `themePresets.js` and `backgrounds.js`. WCAG contrast helpers (`relativeLuminance`, `contrastRatio`, `ensureContrast`, `ensureSurfaceContrast`, `derivePresetTokens`) match Antigravity's surface derivation algorithm.
3. **Canonical default appearance (`theme_presets.js:88-99`, `csg_uikit_settings.c:480-491`)**: Both JS and C11 UIKit agree on `theme: "christmas"`, `wallpaper: "threads"`, `accent: "#e23a3a"`, `bg: "#0c1f17"`, `fg: "#fbf3e4"`, `ribbon: "#e23a3a"`, `pointer: "subtle"`, `glass: true`, `browserTabs: "top"`, `sidebar: "left"`.
4. **Material Symbols SVG icon paths (`web/ui/settings/settings_data.js:190-209`)**: Exact `viewBox="0 -960 960 960"` paths for `close`, `search`, `general`, `appearance`, `voice`, `keyboard_shortcuts`, `notifications`, `models`, `usage`, `permissions`, `browser`, `folder`, `conversations`, `sync_chain`, `refresh`, `chevron_down`.
5. **Dialog dimensions and split structure (`settings_append.css:120-131`, `settings_data.js:31-38`, `csg_uikit_settings.h:27-40`)**: `1024x786` modal frame (`min(1024px, 94vw)` x `min(786px, 88dvh)`) with `224px` left sidebar and scrollable right content pane, plus `Escape` key and backdrop click dismissal (`settings_modal.js:1086-1094, 1324-1333`).
6. **Live shell lazy-load wiring (`web/ui/shell/shell_hydrate.js:1905-1960`)**: `Ctrl+,`, Account menu Settings/View Usage, and `csg:open-settings` custom events lazy-load `/ui/settings/settings_modal.js` and inject `settings_append.css`.
7. **Live API integrations in `settings_modal.js`**:
   - `fetchLiveProjects()` (`settings_modal.js:294-309`) fetches `GET /api/projects` to replace fallback projects.
   - `fetchLiveUsage()` (`settings_modal.js:206-224`) fetches live quota/reset payloads and updates the Usage pane rings/countdowns.
   - `refreshHolywispEnvs()` and `callHolywispMcp()` (`settings_modal.js:239-292, 1266-1305`) wire `hw_env_list`, `hw_env_create`, `hw_env_start_dev`, `hw_env_url`, and `hw_env_destroy` over same-origin `POST /api/mcp/holywisp/`.
   - `applyLayoutPrefsToDocument()` (`settings_modal.js:318-352`) updates `#agy-browser-tabstrip` visibility/position and dispatches `csg:appearance-layout-changed`.
8. **Zero-allocation C11 VDOM mount (`src/uikit/settings/csg_uikit_settings.c`, `test_uikit_settings.c:91-101`)**: `k_settings_nodes` (44 nodes < `CSG_VDOM_MAX_NODES` 128), `k_settings_tokens` (21 tokens), `k_settings_pref_keys` (22 keys), `k_settings_anchors` (31 testids), and `k_settings_checklist_tabs` (15 tabs) are all `static const` with `alloc_count == 0`.
9. **C11 Usage delegation (`csg_uikit_settings.c:691-707`)**: `csg_uikit_settings_render_usage_json()` and `csg_uikit_settings_render_usage_html()` delegate directly to `src/accounts/csg_usage_ui.c`.

---

## 3. Exact Visual, Layout, CSS, and DOM Discrepancies

| ID | Sev | File:Line | Selector / Control | Antigravity 2.43.1 Ref | CSG Live Implementation |
|---|---|---|---|---|---|
| D-01 | **P0** | `web/ui/settings/settings_modal.js:972-1007` | `[data-testid="telemetry-setting-row"]`, `[data-testid="theme-code-preview-toggle"]`, `[data-testid="seasonal-touches-setting-row"]`, `[data-testid="workspace-customizations-view"]`, `[data-testid="voice-settings-mic"]`, `[data-testid="shortcut-row-*"]`, `[data-testid="settings-nav-item-*"]` | Real interactive DOM elements rendered in their respective panes (`live_rip/settings.html`). | `applyLiveShellTestids()` appends a `display: none; aria-hidden="true"` `hiddenPanes` div stuffed with 17 empty stub nodes to fake testid existence checks. |
| D-02 | **P1** | `web/ui/settings/settings_append.css:118-133` | `#csg-settings-dialog` / `.csg-settings-dialog-frame` | `border-radius: 24px`, `backdrop-filter: blur(10px)`, `border: 1px solid rgba(255,255,255,0.14)` (glass) / `rgba(255,255,255,0.06)` (stock dark), `bg: color(srgb ... / 0.74)` (`ref/settings_general.json`, `pane_general.json`). | `border-radius: 12px`, `backdrop-filter: blur(20px) saturate(1.4)`, `border: 1px solid rgba(255,255,255,0.086)`, `background: color-mix(in srgb, var(--card) 84%, transparent)`. |
| D-03 | **P1** | `web/ui/settings/settings_append.css:111-116` | `#csg-settings-backdrop` / `.csg-settings-backdrop` | `bg-black/25` or `bg-black/30`, `z-index: 5000` (`main.js`, `OVERLAY_INVENTORY.md`). | `background: rgb(0 0 0 / 0.55)`, `z-index: 2147482000`. |
| D-04 | **P1** | `web/ui/settings/settings_append.css:135-149` | `#csg-settings-close` / `.csg-settings-close-btn` | `28x28` (`h-7 w-7`), `top: 16px; right: 16px` (`1382,115 28x28` in `pane_general.json` node 0). | `32x32`, `top: 14px; right: 14px`, `border-radius: 9999px`. |
| D-05 | **P1** | `web/ui/settings/settings_append.css:158-210, 482-488` | `#csg-settings-sidebar`, `button[data-tab]` | Sidebar `padding: 0` (`224x784.39`); nav buttons `208x28`, `padding: 4px 8px`, `font-size: 14px`, `font-weight: 350` (`ref/settings_general.json`). | Sidebar `padding: 12px 8px`; nav buttons forced `height: 32px; min-height: 32px; padding: 0 10px`, `font-size: 13px`. |
| D-06 | **P1** | `web/ui/settings/settings_append.css:222-229` | `#csg-settings-content` / `.csg-settings-content-col` | `#settings-main-scroller` has `padding: 0` with inner centered `624px` content column (`h2` at `x=714.5, y=123.3, w=624` in `ref/settings_general.json`). | `padding: 28px 48px 40px` directly on `#csg-settings-content` with no `624px` max-width wrapper; content stretches to `702px` wide. |
| D-07 | **P1** | `web/ui/settings/settings_data.js:441-471`, `settings_modal.js:630-656` | Appearance -> `Theme`, `Dark Theme`, `Code Preview` | `Theme` is 3 icon-only toggle buttons (`System`, `Light`, `Dark`, `32x26` each); `Dark Theme` color rows have `#` prefix + `16x16` clickable color picker button (`Background/Foreground/Accent color picker`) + `Code Preview` expandable toggle (`theme-code-preview-toggle`) + `Advanced Settings` (`pane_appearance.json`). | `Theme` is 5 text buttons (`Christmas`, `Dark`, `Light`, `Darcy Pink`, `Snow`); color rows have a non-interactive swatch `<span>` and raw `<input type="text">` without `#` prefix; `Code Preview` and `Advanced Settings` are missing. |
| D-08 | **P1** | `web/ui/settings/settings_data.js:583-605` | Keyboard Shortcuts pane | 92 `shortcut-row-*` rows across `Navigation`, `Conversation`, `Layout Controls`, and `Terminal` (`live_rip/settings.html`). | Only 8 hardcoded shortcut rows under a single `Navigation` group. |
| D-09 | **P1** | `web/ui/settings/settings_data.js:230-237, 899-984` | Sidebar sections and tabs | 4 sections (`Preferences` 5 tabs, `Agent` 4 tabs, `Projects`, `Not in Project` 1 tab). No `System` section; no `Accounts`/`Mods`/`Multi-Monitor`/`COS`/`Environments`/`Sync` tabs (`live_rip/settings.html`). | 5 sections (adds `System`) and 16 tabs total (`SETTINGS_PANES`), adding 6 extra tabs that overflow the sidebar height and alter nav spacing. |
| D-10 | **P1** | `web/ui/settings/settings_modal.js:420-480, 560-574` | Usage pane (`#models-quota-section`) | Two separate section headings (`Gemini Models` and `Claude and GPT models`, `ref/settings_usage.json`, `pane_usage.json:492,743`) with circular ring only (no linear bar under description). | Single `Model Quota` heading with all 4 rows combined, plus an invented linear progress bar under each row description. |
| D-11 | **P1** | `web/ui/settings/settings_data.js:856-897` | Conversations pane (`Not in Project`) | `Token Usage` breakdown + `Plugins`, `Skills` (19+ items with `Copy Path` buttons), `Rules` (65 interactive controls in `pane_conversations.json`). | Only 3 static hardcoded token-count buttons (`Rules`, `Skills`, `Mcp Tools`) under `Plugins`. |
| D-12 | **P2** | `web/ui/settings/settings_append.css:101-109` | `html, body` global rule | Scoped modal styles only; never overrides shell `body` background. | Global `html, body { background: #070708; }` leaks into the live shell when `settings_append.css` is dynamically loaded (`shell_hydrate.js:1905`), risking hiding the WebGL wallpaper. |
| D-13 | **P2** | `web/ui/settings/settings_append.css:8-100` vs `theme_presets.js:152-188` | `[data-csg-theme="christmas"]`, `[data-csg-theme="darcy-pink"]` | Single source of truth in `themePresets.js`. | `settings_append.css` duplicates 5 themes with mismatched hex values: `christmas` `--foreground: #F4FBF7` vs `#fbf3e4` in `theme_presets.js:187`; `darcy-pink` `--background: #C93678` vs `#d9468f` in `theme_presets.js:154`. |
| D-14 | **P2** | `web/ui/settings/settings_modal.js:619-628`, `settings_append.css:334-361` | `#csg-gen-layout-kw`, `#csg-gen-layout-swe` | `<span role="radio">` with top-aligned icon, `border-color: rgb(47,113,227)` + `oklab(... / 0.1)` active fill (`ref/settings_general.json`). | `<button role="radio">` with `justify-content: flex-end` and no icons. |
| D-15 | **P2** | `web/ui/settings/settings_modal.js:673-702` | All `kind: "select"` rows | Custom Base UI `<button role="combobox">` popovers (with model tier badges such as `Gemini Neon` + `Medium`, dark-themed popup menus). | Native HTML `<select class="csg-select-pill">`, which renders OS-native dropdown menus and cannot display rich badges. |
| D-16 | **P2** | `web/ui/settings/settings_modal.js:843-878` | `#csg-settings-search` | Populates `role="listbox"` `[data-testid="settings-search-results"]` with jump-to-control results (`live_rip/settings.html`). | Filters sidebar tab buttons inline; `settings-search-results` `<ul>` stays `hidden = true` forever (`settings_modal.js:963`). |

---

## 4. Broken, Unwired, and Partial Features and Missing Antigravity Systems

### Broken / No-op Controls (P0)

1. **Sync QR modal buttons (`P0`, `web/ui/settings/settings_modal.js:226-237, 1239-1241`)**: `Pair a New Device`, `Start Sync Chain`, `Show QR Code & 25 Words`, and `Scan QR / Join Chain` call `window.csgOpenQrSync()` / `window.csgQrSyncModal.open()`, which are `undefined` in the live shell because `web/ui/dialogs/qr_sync_modal.js` is never imported or loaded.
2. **Unwired sub-modals and action buttons (`P0`, `web/ui/settings/settings_modal.js:1236-1264`)**: Clicking any of the following only fires `emit(evId)` with zero UI response:
   - Permissions -> `Tool permissions` ("Open", `eventId: 601`)
   - Permissions -> `Network access rules` ("Open", `eventId: 602`)
   - Browser -> `Browser actuation rules` ("Edit", `eventId: 611`)
   - Conversations -> `Show 2 breakdowns` / `Show 19 breakdowns` / `Show 18 breakdowns` (`eventId: 615`)
   - Sidebar footer -> `Give Feedback` (`#csg-btn-feedback`, `eventId: 630`)
   - Sidebar Projects -> `Show All` (`#csg-proj-show-all`, zero listener attached)
   - Sidebar Projects -> clicking any project row (`cantseegravity`, `vibeos`, `holyWisp`) sets `state.selectedProject` (`settings_modal.js:1182-1187`) but never renders a project settings pane.
3. **Zero backend settings persistence (`P0`, `web/ui/settings/settings_modal.js:56-75, 1126-1197`)**: All settings persist only to `window.localStorage` (`csg.settings.state.v1`, `csg.tabstrip.*`). Nothing posts to `/api/preferences` or syncs with C11 `csg_settings_state_t` or `~/.cache/cantseegravity/`.

### Partial / Half-Wired Controls (P1 / P2)

4. **Appearance controls do not apply live (`P1`, `web/ui/settings/settings_modal.js:354-366, 1108-1174`, `theme_presets.js:425-445`)**:
   - Changing `wallpaper`, `pointer`, `glass`, `font`, `fontSize`, `contrast`, `language`, `colorBg`, `colorFg`, or `colorAccent` mutates `state` only.
   - Color hex inputs (`data-color-key`, `settings_modal.js:1096-1106`) validate hex and update `state` but NEVER call `applyThemeToDocument(state.theme, { bgOverride, accentOverride })` and never re-render the swatch preview!
   - `applyThemeToDocument()` (`theme_presets.js:435-439`) unconditionally adds `agy-bg-active` and `agy-bg-glass` and sets `--agy-panel-blur: 10px`, ignoring `state.glass === false` and `state.wallpaper === "none"`.
   - `theme_presets.js:359` has a bug/no-op ternary: `wallpaper: raw.name === "christmas" ? "threads" : "threads"`.
5. **Cross-origin Usage URL hardcode (`P1`, `web/ui/settings/settings_modal.js:158-166`)**: `resolveUsageApiUrl()` hardcodes `https://cantseegravity.env.int.eli.gift/api/usage` when `hostname === "cantseegravity.int.eli.gift"`, attempting a cross-origin credentialed fetch before falling back to `/api/usage`.
6. **Notification slider focus/drag destruction (`P2`, `web/ui/settings/settings_modal.js:1174-1180`)**: `input` event on `[data-slider-key]` calls full `render()`, replacing `rootEl.innerHTML` on every pixel of slider drag and dropping pointer capture/focus.
7. **Listener leak on remount (`P2`, `web/ui/settings/settings_modal.js:1324-1350`)**: `document.addEventListener("keydown", onKeyDown)` and `window.addEventListener("csg:open-settings", onOpenSettings)` are never removed; no `destroy()` API is returned.
8. **Duplicate / inconsistent theme & tab-bar enums (`P2`, `web/ui/settings/settings_data.js:463-467, 500-512, 933-945`)**:
   - Both `Christmas` and `Snow` buttons in Appearance emit `SETTINGS_EVENT_IDS.THEME_SNOW`.
   - `browser_tabs_pos` in Appearance has 4 options (`top`, `bottom`, `left`, `right`), while `BROWSER_TAB_POSITIONS` (`theme_presets.js:244`) and Multi-Monitor `mm_browser_tabs` (`settings_data.js:939`) only allow 2 (`top`, `left`).
   - `state.darkPreset` (`settings_modal.js:118`) and `state.telemetryEnabled` / `state.themeCodePreview` (`settings_modal.js:131-132`) are initialized in state but never rendered in any control.

### Missing Antigravity 2.43.1 Systems (Verified in `live_rip/settings.html` and `parity/reverse/bundles/main.js`)

- **Account Settings Pane (`Account` h2 in `live_rip/settings.html`)**: `Enable telemetry` switch (`telemetry-setting-row`, `main.js@7187316`), Account profile details, `Sign out`, `Delete Data`.
- **Developer / Diagnostics Pane (`Developer` h2 in `live_rip/settings.html`, `main.js`)**: `settings-app-version-card` (`main.js@7919038`), `settings-error-messages-card` (`main.js@7026774`), `settings-upload-debug-bundle-button` (`main.js@7947366`).
- **Import Pane (`main.js@7467183`)**: `settings-import-section`, `settings-import-submit`, `settings-import-cancel`, `settings-import-tools-expand`, `settings-import-skipped-sessions`, `settings-import-success`, `settings-import-retry` (only 1 unused event ID `IMPORT_SUBMIT = 625` exists in `settings_data.js`).
- **Memory Management (`main.js@7731221`)**: `settings-memory-toggle-row`, `settings-memory-manage-row`, `settings-memory-manage-button` (only 1 unused event ID `MEMORY_MANAGE = 627` exists).
- **Theme Code Preview (`main.js@14194165`, `pane_appearance.json`)**: Expandable syntax-highlighted preview card (`theme-code-preview-toggle`) under Dark Theme.
- **Per-Project Customizations (`workspace-customizations-view`)**: Clicking a project in Settings sidebar should open project-scoped Rules, Skills, Workflows, and MCP overrides.
- **Checklist tabs declared in `SETTINGS_CHECKLIST_TABS` (`settings_data.js:1218-1235`) but absent from `SETTINGS_PANES`**: `Agents`, `Developer`, `Import`, `MCP`, `Plugins`, `Terminal`.

---

## 5. C11, Mobile, and Native Desktop Parity Gaps

1. **C11 core theme system stuck on 4 legacy themes (`P0`, `src/ui/csg_theme.h:12-18`, `src/ui/csg_theme.c:3-77`, `src/ui/csg_settings.c:47`)**:
   - `csg_theme_id_t` only defines 4 themes (`CSG_THEME_DARCY_PINK`, `CSG_THEME_STOCK_DARK`, `CSG_THEME_STOCK_LIGHT`, `CSG_THEME_SNOW`) and does NOT include `christmas` or the other 33 Antigravity presets.
   - `csg_settings_init_defaults()` (`src/ui/csg_settings.c:47`) defaults to `CSG_THEME_DARCY_PINK`, contradicting the canonical `christmas` + `threads` default in `csg_uikit_settings.c:481` and `theme_presets.js:88`.
   - `src/ui/csg_theme.c` has no WCAG contrast derivation, no wallpaper/shader metadata, and no custom `bg`/`fg`/`accent`/`ribbon` override fields.
2. **C11 UIKit Settings descriptor incomplete and unmounted (`P0`, `src/uikit/settings/csg_uikit_settings.c:42-690`)**:
   - `k_settings_nodes[]` (44 nodes) only models the shell, sidebar, and `General` pane; zero VDOM nodes exist for `Appearance`, `Voice`, `Keyboard Shortcuts`, `Notifications`, `Models`, `Usage`, `Permissions`, `Browser`, `Conversations`, or `Sync Chain`.
   - `csg_uikit_settings_handle_event()` (`csg_uikit_settings.c:588-689`) only handles 12 event categories; ~30 defined `csg_settings_event_id_t` values (`LAYOUT_*`, `QUEUED_*`, `SEND_*`, `STEPS_*`, `LANG_*`, `CONTRAST_*`, `FONT_*`, `DARK_PRESET`, `COLOR_*`, `VOICE_*`, `NOTIF_*`, `MODEL_*`, `USAGE_OVERAGE`, `PERM_*`, `BROWSER_*`, `CONV_*`, `SYNC_JOIN/LEAVE`, `IMPORT_*`, `DEBUG_*`, `MEMORY_*`) fall through to `default: return false;`.
   - `csg_settings_state_t` (`src/ui/csg_settings.h:57-68`) lacks fields for nearly all pane settings (layout, queued mode, send key, steps, language, contrast, font, font size, 37-theme slug, wallpaper, pointer, glass, browser tabs position, sidebar side, mic, notifications/volume, orchestrator/executor models, permissions preset, browser JS policy).
   - `k_settings_controls[37]` (`csg_uikit_settings.c:295`) describes a `24-word BIP-39` sync phrase, conflicting with `settings_data.js:981` (`25-word` Brave-style phrase).
   - `src/ui/csg_settings.c:91` contains a non-ASCII middle dot in `"Darcy Reed \xb7 Ultra"`.
   - Neither `src/app/` (native desktop) nor `src/mobile/` (Android/iOS) compiles or mounts `csg_settings.c` or `csg_uikit_settings.c`; `csg_uikit_settings.c` is only compiled for `test_uikit_settings.c`.
3. **Mobile (Android / iOS / Mobile Web) Settings gaps (`P0`, `src/mobile/android/app/src/main/cpp/CMakeLists.txt:13`, `MobileMainActivity.java:26`, `settings_append.css:120-229`)**:
   - `MobileMainActivity.java:26` sets `settings.setDomStorageEnabled(false)`, completely breaking `localStorage` persistence of Settings (`csg.settings.state.v1`) in Android WebView.
   - `src/mobile/android/app/src/main/cpp/CMakeLists.txt` links only `src/ui/csg_theme.c` (4 themes) and omits `src/ui/csg_settings.c` and `src/uikit/settings/csg_uikit_settings.c`.
   - `settings_append.css` has zero `@media (max-width: ...)` responsive breakpoints: on a `390x844` mobile screen, `#csg-settings-sidebar` (`width: 224px; flex-shrink: 0`) consumes 61% of the `94vw` (`366px`) dialog width, leaving only `142px` for `#csg-settings-content` (which has `padding: 28px 48px 40px`, leaving `46px` of usable content width!).
   - C11 `k_settings_nodes[]` hardcodes `1829x983` desktop pixel coordinates (`x=402.5, y=98.5, w=1024, h=786`) with no responsive layout calculation for mobile or narrow desktop windows.
