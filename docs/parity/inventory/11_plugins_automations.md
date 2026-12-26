# Slice 11 Parity Inventory: Plugins, MCP, Extensions, Skills & Automations

Audit date: 2026-12-26
Auditor: inva-5
Assigned directories:
- `web/ui/mcp/`
- `web/ui/automations/`
- `web/ui/assets/plugins/`
- `src/uikit/mcp/`
- `src/uikit/automations/`

Reference baselines audited against:
- `parity/dom/live_rip/plugins.html` & `parity/dom/live_rip/plugins.json`
- `parity/dom/live_rip/automations.html` & `parity/dom/live_rip/automations.json`
- `parity/engine/snapshots/ref/plugins_marketplace.json` (`/customizations`, 1829x983)
- `parity/engine/snapshots/ref/plugins_installed.json` (`/customizations/installed`, 1829x983)
- `parity/engine/snapshots/ref/automations.json` (`/sidecars`, 1829x983)
- `parity/reverse/bundles/main.js` (226 relevant `data-testid` anchors)
- `docs/parity/interactive-wiring-inventory.md`

Severity summary: **P0 = 6**, **P1 = 10**, **P2 = 8** (24 total findings).

---

## 1. Files & Line Counts

Total across all 5 assigned directories: **80 files, 40,823 lines** (`wc -l`).
Breakdown:
- Authored code, tests, JSON catalog, and docs: **18 files, 8,424 lines**
- Verbatim copied stylesheets (`web/ui/mcp/css/`): **3 files, 30,256 lines** (byte-identical SHA-256 to `parity/css/stylesheets/`)
- Self-hosted plugin icon assets (`web/ui/assets/plugins/*.{svg,png}`): **59 files, 2,143 lines, 463,410 bytes** (zero 0-byte files)

### 1.1 `web/ui/mcp/` (9 files, 33,085 lines)

| File | Lines | Bytes | Role |
|---|---:|---:|---|
| `web/ui/mcp/index.html` | 23 | 970 | Standalone mount harness for `mcp_surface.js` |
| `web/ui/mcp/holywisp_mcp_client.js` | 141 | 3,984 | Same-origin JSON-RPC 2.0 client for `/api/mcp/holywisp/` (`hw_env_*` tools) |
| `web/ui/mcp/mcp_append.css` | 561 | 11,715 | Hand-written layout/component CSS layered on verbatim Tailwind/Jetbox/Live CSS |
| `web/ui/mcp/mcp_data.js` | 546 | 17,603 | Hardcoded catalogue (10 plugins, 9 MCP servers, 5 skills, 6 permissions, RPC paths) |
| `web/ui/mcp/mcp_surface.js` | 1,181 | 53,180 | Standalone ES module renderer, event router, `agyMcpAppHost` guard, pane persistence |
| `web/ui/mcp/test_mcp_surface.mjs` | 377 | 16,307 | Headless Chromium CDP test + checklist/CSS hash/holywisp client assertions |
| `web/ui/mcp/css/compiled_tailwind.css` | 16,936 | 480,591 | Verbatim copy of `parity/css/stylesheets/compiled_tailwind.css` (SHA-256 `b631f49dbb32`) |
| `web/ui/mcp/css/jetbox.css` | 3,328 | 90,462 | Verbatim copy of `parity/css/stylesheets/jetbox.css` (SHA-256 `4374f81b0943`) |
| `web/ui/mcp/css/live.css` | 9,992 | 264,663 | Verbatim copy of `parity/css/stylesheets/live.css` (SHA-256 `3c09bc482c76`) |

### 1.2 `web/ui/automations/` (5 files, 2,764 lines)

| File | Lines | Bytes | Role |
|---|---:|---:|---|
| `web/ui/automations/index.html` | 55 | 3,430 | Standalone Automations harness with sidebar + preview mode chips |
| `web/ui/automations/automations.css` | 1,113 | 20,310 | Hand-written Automations + Goals/Schedules stylesheet |
| `web/ui/automations/automations.js` | 1,315 | 62,009 | Automations list/detail/create controller, schedule editor, live `/api/goals` & `/api/automations` fetch |
| `web/ui/automations/PARITY_AUDIT.md` | 61 | 7,698 | Surface geometry table and 37-row checklist mapping |
| `web/ui/automations/test_automations_parity.mjs` | 220 | 8,727 | Headless Chromium CDP test for `automations-0001..0037` |

### 1.3 `web/ui/assets/plugins/` (60 files, 2,646 lines)

| File(s) | Count | Lines | Bytes | Role |
|---|---:|---:|---:|---|
| `web/ui/assets/plugins/catalog.json` | 1 | 503 | 22,369 | Ripped Antigravity 2.43.1 marketplace catalog (1 featured, 10 sections, 60 cards) |
| `web/ui/assets/plugins/*.svg` | 47 | 786 | - | Self-hosted vector plugin icons (all non-empty, 100% referenced by `catalog.json`) |
| `web/ui/assets/plugins/*.png` | 12 | 1,357 | - | Self-hosted raster plugin icons (all non-empty, 100% referenced by `catalog.json`) |

### 1.4 `src/uikit/mcp/` (3 files, 1,315 lines)

| File | Lines | Bytes | Role |
|---|---:|---:|---|
| `src/uikit/mcp/csg_uikit_mcp.h` | 283 | 10,178 | Static-const descriptor types, 35 event IDs, state struct, 4 native security validators |
| `src/uikit/mcp/csg_uikit_mcp.c` | 885 | 57,355 | 123 VDOM nodes, 23 tokens, 35 events, 130 checklist anchors, pure state machine, security validators |
| `src/uikit/mcp/test_uikit_mcp.c` | 147 | 6,549 | Unit test for descriptor, VDOM zero-heap mount, state transitions, and security validators |

### 1.5 `src/uikit/automations/` (3 files, 1,013 lines)

| File | Lines | Bytes | Role |
|---|---:|---:|---|
| `src/uikit/automations/csg_uikit_automations.h` | 232 | 12,229 | Static-const descriptor types, 77 node IDs, 22 event IDs, enum helpers, cron formatter |
| `src/uikit/automations/csg_uikit_automations.c` | 665 | 28,649 | 77 VDOM nodes, 20 tokens, 22 events, zero-heap 5-field cron formatter |
| `src/uikit/automations/test_uikit_automations.c` | 116 | 5,047 | Unit test for geometry rects, tokens, DAG integrity, cron formatter, VDOM zero-heap mount |

---

## 2. Implemented & Verified 1:1

1. **Verbatim stylesheet parity (`web/ui/mcp/css/`)**: `compiled_tailwind.css`, `jetbox.css`, and `live.css` match `parity/css/stylesheets/` byte-for-byte (verified via SHA-256).
2. **Self-hosted plugin icon catalog (`web/ui/assets/plugins/`)**: `catalog.json` captures all 10 Antigravity 2.43.1 marketplace sections (`Google Workspace`, `Build with Google`, `Design, Creative & Media`, `Robotics & Hardware Engineering`, `Science`, `Productivity & Project Management`, `Cloud Hosting & Deployment`, `Developer Tools`, `Business`, `More Plugins`) and 60 cards with 59 downloaded, non-empty, 100%-referenced icon assets. Consumed live by `web/ui/shell/shell_hydrate.js:4277`.
3. **Same-origin holywisp MCP client (`web/ui/mcp/holywisp_mcp_client.js`)**: Strict same-origin `/api/mcp/holywisp/` guard rejecting cross-origin URLs, query strings, and fragments; `credentials: "same-origin"` (inherits `HttpOnly` cookie, zero tokens in URL/storage/DOM); typed wrappers for all 6 `hw_env_*` tools.
4. **Native MCP security boundary validators (`src/uikit/mcp/csg_uikit_mcp.c:752-885`)**:
   - `csg_webmcp_validate_url`: enforces `https://` or loopback `http://` (`localhost`, `*.localhost`, `127.x.x.x`, `[::1]`) and blocks all 23 payment domains from `guestWebMcpController.js`.
   - `csg_mcp_app_validate_view_request`: enforces `CSG_MCP_APP_MAX_DOC_BYTES` (16 MiB), `server_name` (512B), `server_origin` (2048B, `https://`, no path), `allow_len` (2048B) from `mcpAppViews.js`.
   - `csg_mcp_validate_bridge_origin`: enforces `agy-mcp-app://h-*` prefix from `mcpAppViewPreload.js`, matched in JS by `maybeInstallMcpAppHostBridge()` (`mcp_surface.js:48-75`).
   - `csg_ext_validate_authority_entry`: rejects invalid authority chars and `..` path traversal from `ipcHandlers.js`.
5. **Automations live shell lazy mount (`web/ui/automations/automations.js:1367-1409`)**: `window.CSGAutomations.mount(el)` is lazy-imported by `web/ui/shell/shell_hydrate.js:4361`, injects `automations.css`, clears demo rows when mounted in shell, and fetches `/api/goals` + `/api/automations`.
6. **Automations empty-state copy & SVG icons (`web/ui/automations/automations.js:9-31, 566-573`)**: All 18 Material icon SVG paths extracted unclipped from `main.js`; empty state matches `live_rip/automations.html` (`"No automations yet"` / `"Run a prompt on a schedule, like a morning summary of yesterday's changes. Runs show up here."`).
7. **Automations schedule recurrence & cron generator (`web/ui/automations/automations.js:146-175`, `src/uikit/automations/csg_uikit_automations.c:615-665`)**: Supports `hourly`, `hours` (2/3/4/6/8/12), `daily`, `weekdays` (`1-5`), `days`, `monthly` (`1..28`), and `CRON_TZ=<IANA>` prefix.
8. **Zero-heap C11 VDOM descriptors**: Both `csg_uikit_mcp_surface()` and `csg_uikit_automations_surface()` mount into `csg_vdom_t` with `alloc_count == 0` and `idle_tick == 0`.

---

## 3. Exact Visual / Layout / CSS / DOM Discrepancies

### P0 Discrepancies

| ID | File:Line | Selector / Anchor | Antigravity 2.43.1 Ref | Live / Slice Implementation |
|---|---|---|---|---|
| **P0-1** | `web/ui/mcp/mcp_surface.js:1143-1181` | `#plugins-button` -> Plugins surface | Single unified `/customizations` surface mounted in main content pane (`aux-pane-split`) | `mcp_surface.js` is completely orphaned from live shell (`shell_hydrate.js` never imports it; live shell renders a separate inline view) |
| **P0-2** | `web/ui/mcp/mcp_surface.js:249-330, 804-810`; `mcp_data.js:61-269` | `[data-testid="plugins-tabs"]`, `[data-testid="customization-card"]` | 2 tabs (`plugins-tab-browse` "Marketplace", `plugins-tab-installed` "Installed") inside `<nav>`; `Installed` contains collapsible `Plugins` + `MCP Servers` sections; Marketplace renders 60 `customization-card` items across 10 sections with 59 real SVG/PNG icons | 5 invented `<button role="tab">` tabs (`Marketplace`, `Installed`, `MCP Servers`, `Skills`, `Permissions`); missing `plugins-tab-browse`/`plugins-tab-installed`; only 10 hardcoded plugins across 2 categories using emoji/letter text (e.g. "D", fire/robot emoji literals); never loads `catalog.json` |
| **P0-3** | `web/ui/automations/automations.js:187` | `state.apiBase` | Same-origin API requests to active host | Hardcoded default `"https://cantseegravity.env.int.eli.gift"` causes cross-origin credentialed `fetch()` failures on `cantseegravity.int.eli.gift` and local devbox |
| **P0-4** | `web/ui/automations/automations.js:1171-1255, 1301-1304` | `toggle-row`, `run-now-row`, `restart-row`, `retry-item`, `delete-item`, `save-settings`, `save-instructions`, `edit-title`, `submit-create` | Backend RPC persistence for all sidecar/trigger mutations and live run navigation | All 8 detail/row mutations only edit in-memory JS `state.automations` (lost on reload); `createLiveSchedule` is fire-and-forget ignoring errors; `create-with-prompt` (`L1166`) and `open-run` (`L1264`) are toast-only stubs |
| **P0-5** | `web/ui/mcp/mcp_append.css:54-561`; `web/ui/automations/automations.css:55-1113` | `.csg-mcp-shell`, `.csg-featured-banner`, `.csg-plugin-grid`, `.agy-shell`, `.agy-row`, `.agy-group-header` | Responsive `@container/sidecars` (`px-4 @min-[640px]/sidecars:px-8`) and `px-4 sm:px-8` collapsing cleanly at narrow/mobile widths | Zero `@media` or `@container` rules in either stylesheet; fixed `256px` sidebars, fixed 2-col grids, and 4-col `minmax(0,1fr) 150px 150px 112px` automation rows overflow horizontally on mobile (`375px`/`390px`) |
| **P0-6** | `src/uikit/mcp/csg_uikit_mcp.c:197-320`; `src/uikit/automations/csg_uikit_automations.c`; `Makefile` | C11 UIKit descriptors | Native C11 desktop + WASM surface rendering | Zero non-test callers in `src/` and zero build rules in `Makefile`; 105 of 123 nodes in `k_mcp_nodes` have `0,0,0,0` placeholder rects; `csg_uikit_automations.c` lacks any state struct or `handle_event()` state machine |

### P1 Discrepancies

| ID | File:Line | Selector / Anchor | Antigravity 2.43.1 Ref | Live / Slice Implementation |
|---|---|---|---|---|
| **P1-1** | `web/ui/mcp/mcp_surface.js:264-289`; `mcp_append.css:218-295` | `[data-testid="featured-carousel"]` vs `[data-testid="marketplace-bundles-banner"]` | `<section class="agy-spotlight-host" data-testid="featured-carousel">` (`832x248`), `featured-carousel-stage` (`480x246`), 6 interactive `<button data-testid="featured-carousel-member-tile">` (`72x72`, `rounded-[18px]`), `featured-carousel-eyebrow`, `featured-carousel-headline` (`h3` 20px fw=550), `featured-carousel-description` (12px `line-clamp-3`), `featured-carousel-actions`, `featured-carousel-primary-action` | `data-testid="marketplace-bundles-banner"` (`792x238`), non-interactive `div.csg-floating-tile` (`62x62`, `rounded-16px`, letter badges), `h2` 22px fw=600, `p` 13px, hardcoded blue gradient |
| **P1-2** | `web/ui/mcp/mcp_surface.js:299-316`; `mcp_append.css:359-424` | `[data-testid="customization-card"]` vs `[data-testid="mcp-store-row"]` | `<div class="agy-card ... rounded-xl" data-testid="customization-card">` (`412x106`, `bg=color(srgb 0.0784 0.0784 0.0941 / 0.66)`, `br=12px`), real SVG/PNG icon, multi-line description, status badges (`Sign in required`, `Built In`) | `<div class="csg-plugin-row" data-testid="mcp-store-row">` (`378x60`, transparent bg, single-line truncated description, single-letter/emoji box) |
| **P1-3** | `web/ui/mcp/mcp_surface.js:750-828`; `mcp_append.css:113-216` | `[data-testid="customizations-search"]`, `[data-testid="marketplace-filter-button"]`, header | Sticky header (`sticky top-0 z-20 bg-background`), `max-w-4xl` (`896px` outer / `832px` inner), `input[data-testid="customizations-search"]` (`h=30px` in `32px` row, `bg-transparent`), filter button `32x32` (`bg-white/[0.043]`) | Non-sticky header, `max-width: 840px` (`792px` inner), missing `customizations-search` testid, `38px` `#0d0d10` search box, `38x38` filter button; extra `marketplace-switcher` and `plugin-updates-trigger` buttons in header |
| **P1-4** | `web/ui/mcp/mcp_surface.js:327-330` | `[data-testid="marketplace-footer"]`, `[data-testid="third-party-tools-disclaimer"]` | `<footer data-testid="marketplace-footer">` (`832x80`, `mt-4 border-t border-border/60 pt-5 px-3`) containing `<p data-testid="third-party-tools-disclaimer">` (`12px`, `text-muted-foreground`, "Google does not control...") | `<div data-testid="marketplace-footer">` with invented copy ("Plugins run with scoped permissions..."); omits `third-party-tools-disclaimer` |
| **P1-5** | `web/ui/mcp/mcp_surface.js:158-219, 1143-1160`; `mcp_append.css:54-103` | `.csg-mcp-sidebar`, `[data-csg-mcp-overlay]` | Mounted inside shell `aux-pane-split` right of real sidebar | Renders duplicate `256px` sidebar with dead `#new-conversation`/`#automations` links and `"MCP"` badge; `bootMcpSurface()` mounts full-viewport `position:fixed;inset:0;z-index:60` overlay that hides shell sidebar & tabstrip |
| **P1-6** | `web/ui/automations/automations.css:235-268`; `automations.js:650-656` | `[data-testid="sidecar-create-with-prompt"]`, `[data-testid="sidecar-new-button"]` | `font-size: 14px` (`text-base`), `color: rgb(188, 189, 198)` (`text-secondary-foreground`), `bg=color(srgb 0.102 0.102 0.122 / 0.64)`, `sidecar-new-button` has `aria-label="Add automation"` | `font-size: 13px`, `color: #FFFFFF` (`var(--foreground)`), missing `aria-label="Add automation"` on `sidecar-new-button` |
| **P1-7** | `web/ui/automations/automations.css:191-214`; `index.html:12-49` | `[data-testid="sidecars-view"]`, `[data-testid="automations-button"]` | `sidecars-view` rect `(257, 76, 1564, 899)` below 36px tabstrip + 40px titlebar; `automations-button` at `(8, 112, 240, 32)` | Hardcoded `.agy-main-frame { padding: 40px 8px 8px 1px }` placing view at `y=40` (`h=935`) with extra border/radius; `index.html` places `automations-button` at `y=76` and adds non-ref preview mode chips (`Populated`/`02_empty`/`+ New`) |
| **P1-8** | `web/ui/automations/automations.js:763` | `[data-testid="automation-instructions-markdown"]` | Rendered Markdown (inline code, lists, links, bold) | Raw escaped text via `esc(item.prompt)` with zero Markdown rendering |
| **P1-9** | `web/ui/mcp/mcp_surface.js:977`; `mcp_data.js:278, 290, 303, 444, 454, 484` | Hardcoded user/path data | Dynamic runtime account & workspace paths from backend | Hardcodes `darcy@cantseegravity.dev`, `/home/dev/src/cantseegravity`, and `~/.gemini/antigravity/...` directly in client JS bundle |
| **P1-10** | `web/ui/assets/plugins/catalog.json:172, 275, 476-481` | `deep-review` card icon; `cad-and-simulation` / `clickup` descriptions | All marketplace cards have valid icon or fallback component | `deep-review` has `"icon": null` (59 icons for 60 cards); 2 descriptions contain non-ASCII em-dash characters copied from live rip |

### P2 Discrepancies

| ID | File:Line | Selector / Anchor | Issue |
|---|---|---|---|
| **P2-1** | `web/ui/mcp/mcp_surface.js:695-747` | `[data-csg-parity-slots="true"]` | 25+ `data-testid` anchors exist only as empty permanently hidden `<div class="csg-hidden">` stubs with zero rendering or trigger logic |
| **P2-2** | `web/ui/mcp/mcp_surface.js:850-857`; `automations.js:1333-1337` | `[data-search-input]`, `[data-testid="sidecars-search-input"]` | Full `root.innerHTML` re-render on every keystroke with manual focus/caret restore; breaks IME composition and screen reader announcements |
| **P2-3** | `web/ui/mcp/mcp_surface.js:390, 421, 453, 667, 795-797, 860-1015` | `plugin-auto-updates-review-button`, `plugin-auto-updates-clear-button`, `plugin-theme-apply`, `plugin-themes-open-appearance`, `plugin-auth-scopes-toggle`, `mcp-app-context-group-item-remove`, `plugins-create-with-prompt`, `grant-preview`, `server-fix` | Rendered interactive buttons with `data-testid`/`data-action` that have zero handler branches in the click delegate; `toggle-auto-updates` mutates state without re-rendering or emitting RPC |
| **P2-4** | `web/ui/mcp/mcp_surface.js:24, 149-156, 1110-1116` | `emitRpc()`, `holywispEnvClient` | `MCP_RPC_ENDPOINTS` only dispatch synthetic `CustomEvent("csg:mcp-rpc")` with no listener or network call; `holywisp_mcp_client.js` is exported on `api.holywisp` but never invoked by any UI button |
| **P2-5** | `web/ui/mcp/mcp_data.js:491-546` vs `src/uikit/mcp/csg_uikit_mcp.c:180-188` | `PERMISSIONS_CATALOGUE` vs `k_mcp_permissions` | JS/C11 data drift: JS has 6 permission rows (`ui.clipboard-sanitized-write`, omits `firebase.deploy.preview`), C11 has 7 rows (`ui.clipboard-write`, includes `firebase.deploy.preview`) |
| **P2-6** | `web/ui/automations/automations.js:615, 1104-1355` | `.agy-row[role="button"]`, `document.addEventListener` | Keyboard Enter/Space on `.agy-row` does not open detail view; 4 global `document` listeners (`click`, `change`, `input`, `keydown`) are never cleaned up on `unmount()` |
| **P2-7** | `web/ui/automations/automations.js:206-248` | `fetchLiveSchedules()` | Live devbox schedules from `/api/automations` are coerced to hardcoded `daily 09:00 UTC` instead of parsing the actual `s.cron` expression |
| **P2-8** | `src/uikit/automations/csg_uikit_automations.c:615-665` | `csg_automation_format_cron()` | Accepts only a single `uint8_t day_of_week` (`0..6`), unable to express multi-day schedules (e.g. `1,3,5`) supported by `main.js` and `automations.js` |

---

## 4. Broken / Unwired / Partial Features & Missing Antigravity 2.43.1 Systems

### 4.1 Broken / Unwired Controls in Slice 11

- **`web/ui/mcp/mcp_surface.js`**: All 8 interactive control groups (`PARTIAL` per `docs/parity/interactive-wiring-inventory.md`): works only in standalone `web/ui/mcp/index.html`, never loaded in live shell; 9 visible buttons in `mcp_surface.js` (`P2-3`) are complete no-ops even in standalone mode.
- **`web/ui/mcp/holywisp_mcp_client.js`**: Tested in unit mock (`test_mcp_surface.mjs`), zero UI controls invoke it in either standalone or live shell.
- **`web/ui/automations/automations.js`**:
  - `sidecar-create-with-prompt`: toast-only stub (`L1166`), does not open composer or send `/automation`.
  - `automation-run` click (`open-run`): toast-only stub (`L1264`), does not navigate to run conversation.
  - Row/detail mutations (`toggle-row`, `run-now-row`, `restart-row`, `retry-item`, `delete-item`, `save-settings`, `save-instructions`, `edit-title`): local state only, zero `/api/automations` or `/api/schedules` persistence.
  - `/api/goals` & `/api/automations` live calls fail cross-origin unless `window.CSG_ORCH_API_BASE` is explicitly overridden (`P0-3`).

### 4.2 Missing Antigravity 2.43.1 Systems (53 `main.js` `data-testid`s Absent from Slice)

Diffing all 226 relevant `data-testid`s in `parity/reverse/bundles/main.js` against `web/ui/mcp/` + `web/ui/automations/` reveals **53 missing anchors** across 7 subsystems:

1. **Unified Customizations Shell & Add Menu (12 anchors)**:
   `customizations-marketplace`, `customizations-installed`, `customizations-empty-state`, `customizations-loading-state`, `customizations-action-error`, `customization-card`, `customization-section-count`, `customizations-add-button`, `customizations-add-menu`, `customizations-add-plugin-item`, `customizations-add-mcp-item`, `customizations-add-skill-item`.
2. **Customizations Environment Switcher & Offline Recovery (5 anchors)**:
   `customizations-environment-switcher`, `customizations-environment-menu`, `customizations-offline-state`, `customizations-offline-back-button`, `customizations-offline-switch-button`.
3. **Featured Spotlight Carousel & Disclaimer (5 anchors)**:
   `featured-carousel`, `featured-carousel-stage`, `featured-carousel-member-tile`, `featured-carousel-eyebrow`, `third-party-tools-disclaimer` (plus `featured-carousel-headline`, `featured-carousel-description`, `featured-carousel-actions`, `featured-carousel-primary-action`, `plugins-tab-browse`, `plugins-tab-installed`, `customizations-search` observed in `live_rip/plugins.html`).
4. **Customization Card Badges (3 anchors)**:
   `customization-hooks-badge`, `customization-needs-review-badge`, `customization-new-badge`.
5. **Cloud Triggers Full Lifecycle & Credential Renewal (13 anchors)**:
   `cloud-trigger-credential-warning`, `cloud-trigger-renew-all-credentials`, `cloud-trigger-delete`, `cloud-trigger-detail-delete`, `cloud-trigger-detail-edit-in-chat`, `cloud-trigger-detail-enable-toggle`, `cloud-trigger-detail-kebab`, `cloud-trigger-detail-run-now`, `cloud-trigger-editor-environment`, `cloud-trigger-editor-error`, `cloud-trigger-editor-panel`, `cloud-trigger-kebab`, `cloud-trigger-run-now`.
6. **Sidecar Logs Modal, Permissions, Iframe Slot & Row Kebab Menu (13 anchors)**:
   `sidecar-action-view-logs`, `sidecar-logs-modal`, `sidecar-logs-content`, `sidecar-action-manage-permissions`, `sidecar-action-delete`, `sidecar-action-restart`, `sidecar-action-run-now`, `sidecar-error-banner`, `sidecar-iframe-slot`, `sidecar-project-link`, `sidecar-side-panel-callout`, `sidecar-untrusted-doc-link`, `sidecar-workspace-overlay`.
7. **Schedule Editor Hints & Model Option (2 anchors)**:
   `schedule-editor-conversation-mode-hint`, `sidecar-model-option`.

---

## 5. C11 / Mobile / Native Desktop Parity Gaps

### 5.1 C11 & Native Desktop Gaps

1. **Orphaned from build and app runtime (`P0-6`)**: Neither `src/uikit/mcp/csg_uikit_mcp.c` nor `src/uikit/automations/csg_uikit_automations.c` is referenced in `Makefile` or called from `src/app/` or `src/web/`. Both compile only via standalone unit tests (`test_uikit_mcp.c`, `test_uikit_automations.c`).
2. **Placeholder geometry in `csg_uikit_mcp.c`**: 105 of 123 nodes in `k_mcp_nodes[]` (`L197-320`) have `{0.0f, 0.0f, 0.0f, 0.0f}` rects (flat children of root node `200`, not nested in real layout containers), so native C11 desktop layout cannot paint Marketplace cards, Plugin detail, MCP Servers, Skills, or Permissions from the descriptor alone.
3. **VDOM capacity pressure**: `k_mcp_nodes` uses 123 of `CSG_VDOM_MAX_NODES` (128) static nodes for a single flat anchor list; adding dynamic plugin cards (60 items) or MCP server rows requires either virtualized list rendering or raising/paging the VDOM node pool.
4. **No C11 Automations state machine**: `csg_uikit_automations.c` exports static nodes/tokens/events and `csg_automation_format_cron()`, but has no `csg_automations_state_t`, no `csg_uikit_automations_handle_event()`, and no bitset support for multi-day schedules (`P2-8`).
5. **No native MCP App WebView / Electron partition bridge**: `csg_mcp_app_validate_view_request()` and `csg_mcp_validate_bridge_origin()` validate inputs in C11, but there is no native WebView/partition host implementation (`persist:agy-mcp-app-*`) or `extensions:send-authorities` IPC handler wired to `src/uikit/mcp/`.
6. **Hardcoded desktop viewport assumptions**: Both C11 headers hardcode `1829.0f x 983.0f` (`CSG_MCP_VIEWPORT_W/H`, `CSG_AUTO_VIEWPORT_W/H`) and fixed pixel `x,y,w,h` coordinates with no flex/responsive layout solver for resized desktop windows or mobile screens.

### 5.2 Mobile Parity Gaps (375px - 430px Viewports)

1. **Zero responsive breakpoints in both CSS files (`P0-5`)**: Neither `web/ui/mcp/mcp_append.css` nor `web/ui/automations/automations.css` contains a single `@media` or `@container` rule.
2. **MCP surface mobile breakage**:
   - `.csg-mcp-sidebar` consumes `256px` fixed width out of `375px` viewport, leaving `119px` for `.csg-mcp-main`.
   - `.csg-featured-banner` forces 2 columns (`1.28fr 1fr`) instead of stacking art above copy.
   - `.csg-plugin-grid` forces `repeat(2, minmax(0, 1fr))` instead of 1 column (`grid-template-columns: 1fr`).
   - `.csg-mcp-column` uses `padding: 64px 24px 80px` instead of compact mobile padding (`px-4 pt-5`).
3. **Automations surface mobile breakage**:
   - `.agy-sidebar` consumes `256px` fixed width in standalone mode.
   - `.agy-group-header` and `.agy-row` force `grid-template-columns: minmax(0, 1fr) 150px 150px 112px` (`412px` minimum fixed tracks + `48px` gaps = `460px`), causing horizontal clipping/overflow on all mobile viewports; `Next run` and `Last` columns must collapse/stack below `640px`.
   - `.agy-pipeline` (`has-reads` = 5 tracks) and `.agy-run-row` (`16px 168px minmax(0,1fr) 16px`) do not stack on narrow screens.
   - Touch targets: `.agy-switch` (`32x18`), `.agy-btn-xs` (`h=24px`), `.agy-day-pill` (`28x28`), and `.csg-plugin-action-btn` (`28x28`) are below the 44x44px mobile touch target minimum.
