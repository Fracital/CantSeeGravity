# Slice 15 Parity Inventory: Misc UI Surfaces (agents, onboarding, footer, kali, mods, motion, ipc, orchestrator, brand)

Audit date: 2026-12-26
Auditor: invb-3 (Batch 3/4, 24-Agent Full Codebase & Mobile Parity Inventory)
Reference baseline: Antigravity 2.43.1 (`parity/dom/live_rip/`, `parity/engine/snapshots/ref/`, `parity/reverse/bundles/main.js`, `docs/parity/interactive-wiring-inventory.md`)
Scope: `web/ui/agents/`, `web/ui/onboarding/`, `web/ui/footer/`, `web/ui/kali/`, `web/ui/mods/`, `web/ui/motion/`, `web/ui/ipc/`, `web/ui/orchestrator/`, `web/ui/brand/`

---

## Executive Summary

- **Total inventory**: 111 files, 86,163 lines total across 9 directories.
  - 60,512 lines (70.2%) are verbatim duplicated copies of `compiled_tailwind.css` (16,936), `jetbox.css` (3,328), and `live.css` (9,992) inside `web/ui/onboarding/css/` and `web/ui/footer/css/`.
  - 1,546 lines are `wc -l` newline counts across 12 binary PNG/ICO files in `web/ui/brand/icons/`.
  - 24,105 lines are authored HTML, CSS, JS/MJS, JSON, Python, SVG, and Markdown files.
- **Live shell integration status**:
  - **Mounted live**: Only `web/ui/motion/holiday_snow.js` (loaded via `<script defer src="holiday_snow.js">` in `web/ui/shell/index.html:530` and `web/ui/shell/build_shell.mjs:384`) and build-time SVG helpers from `web/ui/brand/delivery.mjs` (`getFamilyIconSvg`, `getJointIconSvg` imported in `web/ui/shell/build_shell.mjs:19` and `web/ui/header/header_ssr.mjs:14`).
  - **Port-only**: `web/ui/orchestrator/orchestrator_bridge.js` is imported only by `web/ui/ports/chat-runtime/chat_runtime.js:33`, not by the live shell.
  - **Orphaned standalone harnesses (6 of 9 surfaces)**: `agents`, `onboarding`, `footer`, `kali`, `mods`, and `ipc` are never imported or mounted by `web/ui/shell/index.html`, `web/csg_runtime.js`, or `web/astro/`.
- **Discrepancy totals**: **P0 = 7**, **P1 = 9**, **P2 = 6** (22 total findings).

---

## 1. Files & Line Counts

### Per-Directory Summary

| Directory | Files | Total Lines | Authored Lines | Notes |
|---|---:|---:|---:|---|
| `web/ui/agents/` | 4 | 2,489 | 2,489 | Standalone agent/subagent/orchestrator/overview harness |
| `web/ui/onboarding/` | 6 | 31,183 | 927 | Includes 30,256 lines of copied `css/{compiled_tailwind,jetbox,live}.css` |
| `web/ui/footer/` | 8 | 31,709 | 1,453 | Includes 30,256 lines of copied `css/{compiled_tailwind,jetbox,live}.css` |
| `web/ui/kali/` | 4 | 1,160 | 1,160 | DESIGN-only security audit routing/scope/sandbox surface |
| `web/ui/mods/` | 6 | 1,592 | 1,592 | 15 KNOWN_MODS manager (DESIGN UI over PARITY data) + seasonal + Kali tabs |
| `web/ui/motion/` | 6 | 8,656 | 8,656 | 1:1 holiday snow/frost canvas engine + 45 keyframes/330 transitions inventory |
| `web/ui/ipc/` | 5 | 3,375 | 3,375 | Browser preload IPC shim + toast/mic/storage harness + 2,319-line channel table |
| `web/ui/orchestrator/` | 6 | 1,278 | 1,278 | CSG1/ORCH binary wire encoder + `OrchestratorChatBridge` reducer |
| `web/ui/brand/` | 66 | 4,721 | 3,175 | 10 source/manifest files + 2 SVG sprites + 42 SVGs (41 single-line) + 12 binary icons |
| **TOTAL** | **111** | **86,163** | **24,105** | **60,512 duplicated CSS lines + 1,546 binary icon lines** |

### Complete File Breakdown

#### 1.1 `web/ui/agents/` (4 files, 2,489 lines)
- `web/ui/agents/PARITY_AUDIT.md` (43 lines): Geometry/state-machine audit referencing `1829x983` baseline.
- `web/ui/agents/agents.css` (1,079 lines): Hand-written CSS with captured `@keyframes agentStateDot*`, `.csg-family-icon`, `.agy-sidebar`, `.agy-aux-panel`, `.subagent-node-row`, `.agy-overlay`.
- `web/ui/agents/agents.js` (1,147 lines): `AGENTS_ACTIONS` (29 action IDs 7001-7029), `PROVIDER_TOOLS` (7 providers), `MODELS` (5 models), `FAMILY_SVGS` (9 inline SVGs), `PERMISSION_PRESETS` (3), `SUBAGENT_ORDER` (`kCa`), `ANTIGRAVITY_24_TOOLS`, live `fetch()` helpers for `/api/swarms`, `/api/skills`, `/api/subagents`, `/api/subagents/{invoke,message,kill}`, `/api/tools`, `/api/tools/call`, plus DOM renderers and context menus.
- `web/ui/agents/index.html` (220 lines): Standalone 3-column shell (sidebar, detail stream, overview aux panel).

#### 1.2 `web/ui/onboarding/` (6 files, 31,183 lines)
- `web/ui/onboarding/index.html` (23 lines): Mounts `#csg-onboarding-root` and imports `onboarding_flow.js`.
- `web/ui/onboarding/onboarding_flow.js` (505 lines): `ONBOARDING_STEPS` (7 steps), `ONBOARDING_PREF_KEYS` (8 keys), `UPDATER_IPC_CHANNELS` (5 channels), `ANALYTICS_RPC_PATHS` (2 paths), `DEFAULT_ACCOUNTS` (2 mock accounts), `createElectronUpdaterBridge()`, `createOnboardingController()`, `initOnboardingSurface()`.
- `web/ui/onboarding/onboarding_append.css` (399 lines): Stock dark/light token definitions, `.onboarding-shell`, `.csg-layout-radiogroup`, `.csg-holiday-banner`, `.csg-switch`, `.banked-vault-card`.
- `web/ui/onboarding/css/compiled_tailwind.css` (16,936 lines): Duplicated verbatim stylesheet.
- `web/ui/onboarding/css/jetbox.css` (3,328 lines): Duplicated verbatim stylesheet.
- `web/ui/onboarding/css/live.css` (9,992 lines): Duplicated verbatim stylesheet.

#### 1.3 `web/ui/footer/` (8 files, 31,709 lines)
- `web/ui/footer/FOOTER_INVENTORY.md` (48 lines): Inventory of 85/87 checklist rows and `1829x983` rects.
- `web/ui/footer/index.html` (175 lines): Standalone announcements, holiday reset card, connection/trust/banked banners, workspace context bar, composer footer, workbench status bar, toast viewport, bottom terminal panel, bottom sheet, and usage popover.
- `web/ui/footer/footer.js` (602 lines): `FOOTER_STATUS_ITEMS` (9 status bar slots), `FOOTER_CHECKLIST_ANCHORS` (85 rows), `formatRunningAgentsLabel()`, `formatTrayToolTip()`, `updateUsageFromJson()`, `updateUsageHtml()`, `updateModelAndMode()`, `setSyncState()`, `setConnectionState()`, `setRunningAgents()`, `pushToast()`, `dismissToast()`, `toggleUsagePopover()`, `toggleBottomTerminal()`, `toggleBottomSheet()`, `registerStatusItem()`, and `fetch("/api/usage")` on boot.
- `web/ui/footer/footer_append.css` (572 lines): 26 `position: fixed` layout rules for `1829x983`.
- `web/ui/footer/test_footer.mjs` (56 lines): Checklist anchor verification test.
- `web/ui/footer/css/{compiled_tailwind,jetbox,live}.css` (16,936 + 3,328 + 9,992 = 30,256 lines): Duplicated verbatim stylesheets.

#### 1.4 `web/ui/kali/` (4 files, 1,160 lines)
- `web/ui/kali/index.html` (194 lines): 4 DESIGN panels (`kali-security-0001..0004`): scope gate, command routing, sandbox metadata/policy, output panel, and remediation diff viewer.
- `web/ui/kali/kali.css` (472 lines): Responsive 2-column grid with `@media (max-width: 960px)`.
- `web/ui/kali/kali.js` (420 lines): `PROVIDERS` (7), `TOOL_BINDINGS` (7x6), `parseIpv4()`, `matchCidr()`, `normalizeTargetHost()`, `verifyTargetScope()`, `translateAuditToolCall()`, `initDom()`, `createKaliPaneController()`.
- `web/ui/kali/test_kali.mjs` (74 lines): Unit tests for scope verification, tool translation, and pane controller.

#### 1.5 `web/ui/mods/` (6 files, 1,592 lines)
- `web/ui/mods/KNOWN_MODS_TABLE.md` (49 lines): Authoritative 15 `KNOWN_MODS` + 4 Kali DESIGN rows table.
- `web/ui/mods/index.html` (18 lines): Mounts `mountModsSurface()`.
- `web/ui/mods/mods.css` (501 lines): Responsive layout with `@media (max-width: 1024px)`.
- `web/ui/mods/mods_data.js` (328 lines): `KNOWN_MODS` (15), `SEASONAL_ANCHORS` (14), `REAL_PROVIDERS` (7), `KALI_TOOL_ROUTES` (17), `KALI_DESIGN_SURFACES` (4).
- `web/ui/mods/mods_surface.js` (479 lines): `CSG_MODS_ACTION_MAP` (16 actions), `validateScope()`, `mountModsSurface()` with 3 tabs (`mods`, `seasonal`, `kali`), priority reorder, conflict detection, `localStorage` persistence, and `csg:mods:state-changed` event.
- `web/ui/mods/test_mods_surface.mjs` (217 lines): Automated tests for 15 mods, conflicts, reorder, reset, and 14 seasonal anchors.

#### 1.6 `web/ui/motion/` (6 files, 8,656 lines)
- `web/ui/motion/MOTION_TABLE.md` (327 lines): Complete audit of 45 `@keyframes`, 78 animations, 330 transitions, 18 unique `cubic-bezier` curves, 38 tokens, 19 inline motion styles, 166 cursor rules, 201 scrollbar rules, 67 `prefers-reduced-motion` rules.
- `web/ui/motion/holiday_snow.js` (1,154 lines): 1:1 port of Antigravity's `main.js:20740-20767` snow/frost canvas engine (`DARK_PALETTE`, `LIGHT_PALETTE`, `FROST_DARK_PALETTE`, `FROST_LIGHT_PALETTE`, Mulberry32 PRNG, LRU frost speck/fern caches, `createSnowSim`, `renderHolidayFrost`, `mountHolidaySnow`, `mountHolidayFrost`, dismiss persistence).
- `web/ui/motion/index.html` (94 lines): Standalone `1829x983` motion harness mounting snow, frost, and hat toggle.
- `web/ui/motion/motion.css` (1,342 lines): Verbatim keyframes, transitions, focus rings, scrollbars, and `prefers-reduced-motion` overrides.
- `web/ui/motion/motion_inventory.json` (5,623 lines): Machine-readable extraction of all motion declarations.
- `web/ui/motion/verify_motion_checklist.py` (116 lines): Verification script against `motion_inventory.json`.

#### 1.7 `web/ui/ipc/` (5 files, 3,375 lines)
- `web/ui/ipc/index.html` (164 lines): Standalone DESIGN mic/storage inspector + verbatim `.toast-viewport`, `toast-notification`, `toast-permission`, and `#nux-toast`.
- `web/ui/ipc/ipc_bridge.js` (343 lines): Browser shims for 9 `preload.js` globals (`nativeNotifications`, `nativeStorage`, `desktopMic`, `agent`, `extensions`, `electronNative`, `dialog`, `logs`, `deepLink`) + `window.CsgIpcBridge` side-pane state persistence.
- `web/ui/ipc/ipc_channel_table.json` (2,319 lines): Full Electron IPC channel audit table.
- `web/ui/ipc/ipc_surfaces.css` (442 lines): Glass toast stack, swipe/expand CSS variables, `@media (min-width: 640px)`.
- `web/ui/ipc/test_ipc_bridge.mjs` (107 lines): Verification of all 9 globals and channel table integrity.

#### 1.8 `web/ui/orchestrator/` (6 files, 1,278 lines)
- `web/ui/orchestrator/LIFECYCLE_AUDIT.md` (31 lines): 14-step turn lifecycle mapping from `main.js` to C11 `src/orchestrator/`.
- `web/ui/orchestrator/index.html` (113 lines): Standalone orchestrator chat + approval bar + subagent/diffs aside.
- `web/ui/orchestrator/orchestrator.css` (145 lines): 2-column grid (`1fr 320px`) with Stock Dark tokens.
- `web/ui/orchestrator/orchestrator_bridge.js` (551 lines): `csgCrc32()`, `encodeCsg1Packet()`, `decodeCsg1Packet()`, `encodeSendUserMessageFrame()`, `encodeInteractionFrame()`, `encodeCancelFrame()`, `OrchestratorChatBridge` (`Kda`/`Jda` reducer, `applyUpdate()`, `ingestNdjson()`, `callMcpTool()`, `selectSubagent()`, `stopSubagent()`).
- `web/ui/orchestrator/compare_devbox_dom.mjs` (317 lines): Devbox DOM comparison script.
- `web/ui/orchestrator/test_orchestrator_web.mjs` (121 lines): End-to-end headless tests for wire frames and state transitions.

#### 1.9 `web/ui/brand/` (66 files, 4,721 lines)
- `web/ui/brand/brand.css` (340 lines): Brand mark/watermark/splash styles + `1829x983` absolute layout for `surfaces.html`.
- `web/ui/brand/brand_surfaces.js` (26 lines): Click bindings for `#app-logo-menu-trigger` and `#brand-titlebar-color-mark`.
- `web/ui/brand/build_brand.mjs` (832 lines): Asset pipeline generating sprites, hashed filenames, and `manifest.json`.
- `web/ui/brand/delivery.mjs` (277 lines): Node HTTP delivery + `getBrandHeadTags()`, `getDownloadIconSvg()`, `getQrGlyphSvg()`, `getJointIconSvg()`, `getFamilyIconSvg()`, `getHeaderLogoTriggerMarkup()`, `serveBrandAsset()`.
- `web/ui/brand/pwa_install.js` (62 lines): `beforeinstallprompt` + `/sw.js` registration.
- `web/ui/brand/surfaces.html` (149 lines): 5 brand surfaces (header logo trigger, home greeting watermark, 18x18 color mark, loading splash, WSL provision splash).
- `web/ui/brand/manifest.json` (1,029 lines) & `web/ui/brand/manifest.webmanifest` (51 lines).
- `web/ui/brand/brand-sprite.svg` (74 lines) & `web/ui/brand/brand-sprite.0d6d80c9.svg` (74 lines).
- `web/ui/brand/test_brand.mjs` (151 lines) & `web/ui/brand/verify_glyph_hashes.mjs` (137 lines).
- `web/ui/brand/svg/*.svg` (42 files, 31 lines total: `john-book-joint.svg` has 31 lines; 41 single-line SVGs have 0 trailing newlines, 365 B to 7,553 B each).
- `web/ui/brand/icons/*` (12 binary PNG/ICO files, 1,546 `wc -l` lines).

---

## 2. Implemented & Verified 1:1

1. **Holiday Snow & Frost Canvas Engine (`web/ui/motion/holiday_snow.js`)**:
   - Ported verbatim from `parity/reverse/bundles/main.js:20740-20767` (`Sce`, `Tce`, `B3`, `fde`, `gde`, `hde`, `kde`, `Oce`, `Pce`, `Uce`/`Vce` LRU caches).
   - Mounted and active in the live shell (`web/ui/shell/index.html:530`), with `prefers-reduced-motion`, visibility pause, DPR scaling, `data-agy-theme` 5px offset, and `holiday-frost-dismiss-button` persistence.
2. **Brand SVG Delivery & Family Icon Metrics (`web/ui/brand/delivery.mjs`, `web/ui/brand/svg/*.svg`)**:
   - All 42 SVGs (Antigravity marks, 21 model family logos, 11 QR glyphs, download icon, joint icon, Chrome/Google icons) are extracted verbatim from `main.js` / `live.js` / `live_dom.json` with SHA-256 verification (`verify_glyph_hashes.mjs`).
   - `getFamilyIconSvg(familyId, { idPrefix })` and `getJointIconSvg()` are actively used by `web/ui/shell/build_shell.mjs:19` and `web/ui/header/header_ssr.mjs:14`.
3. **Motion Keyframes, Curves, & Tokens Catalog (`web/ui/motion/motion.css`, `MOTION_TABLE.md`, `motion_inventory.json`)**:
   - Exact 45 `@keyframes`, 18 unique `cubic-bezier` curves, 38 motion tokens, and 67 `prefers-reduced-motion` rules extracted from `compiled_tailwind.css`, `jetbox.css`, and `live.css`.
4. **Orchestrator Protocol & State Reducer (`web/ui/orchestrator/orchestrator_bridge.js`)**:
   - Exact `CSG1` 28-byte header + IEEE CRC32 (`csgCrc32`, `encodeCsg1Packet`, `decodeCsg1Packet`) matching `src/net/csg_proto.h`.
   - Exact `ORCH` wire framing (`START_CASCADE`, `SEND_USER_MESSAGE`, `AGENT_STATE_UPDATE`, `USER_INTERACTION`, `CANCEL_INVOCATION`, `REVERT_STEP`) and `CascadeRunStatus` / `CortexStepStatus` enums matching `main.js` L1013-L1206.
5. **15 `KNOWN_MODS` & 14 Seasonal Parity Anchors (`web/ui/mods/mods_data.js`, `KNOWN_MODS_TABLE.md`)**:
   - Exact 1:1 keys, line locators, patch targets, and stock-restoration contracts from `parity/reverse/asar/dist/customPatches.js:L58-L185`.
6. **Provider Native Tool Mapping (`web/ui/agents/agents.js`, `web/ui/kali/kali.js`, `web/ui/mods/mods_data.js`)**:
   - Exact 7 real providers (`antigravity`, `gemini-cli`, `ai-studio`, `claude-code`, `minimax-code`, `opencode`, `freebuff`) and native tool names matching `src/providers/csg_provider_table.c` and `src/adapter/csg_tool_adapter.c`, plus fail-closed IPv4/CIDR/wildcard scope validation in `kali.js:verifyTargetScope()`.
7. **Antigravity Subagent Sort Order & Status Primitives (`web/ui/agents/agents.js`, `agents.css`)**:
   - `SUBAGENT_ORDER` (`needsAttention`, `running`, `done`, `killed`) and 8-item collapse guard match `main.js @2470269` (`kCa`); 4-dot `status-loading-spinner` and `status-unread-dot` tone map (`Vld`) match `main.js @8599700, @8602041`.
8. **IPC Preload Contract & Toast Stack Markup (`web/ui/ipc/ipc_bridge.js`, `index.html`, `ipc_channel_table.json`)**:
   - All 9 `preload.js` globals (`nativeNotifications`, `nativeStorage`, `desktopMic`, `agent`, `extensions`, `electronNative`, `dialog`, `logs`, `deepLink`) and `.toast-viewport` / `toast-notification` / `toast-permission` anchors match `main.js:L19885-L19909`.

---

## 3. Exact Visual/Layout/CSS/DOM Discrepancies (P0/P1/P2)

### P0 Discrepancies (7)

| ID | Surface & File:Line | Discrepancy vs Antigravity 2.43.1 & Mobile |
|---|---|---|
| **P0-1** | `web/ui/{agents,onboarding,footer,kali,mods,ipc}/` | 6 of 9 surfaces are completely orphaned standalone harnesses never loaded by `web/ui/shell/index.html`, `web/csg_runtime.js`, or `web/astro/`. Live shell relies on partial inline renderers in `shell_hydrate.js` instead of these modules. |
| **P0-2** | `web/ui/onboarding/onboarding_flow.js:140,295-372` | Every element uses hardcoded `position:fixed;left:${x}px;top:${y}px;width:${w}px;height:${h}px` for a `1829x983` canvas (`left:1440px` for `banked-resets-section`, `manual-update-button`, `provision-splash-overlay`), completely clipped offscreen on viewports < 1829px and mobile. Furthermore, all 10+ surfaces render simultaneously on one canvas instead of stepping through `ONBOARDING_STEPS` (which is exported but never rendered). |
| **P0-3** | `web/ui/footer/footer_append.css` (26 `position:fixed` rules) & `footer.js:230-231` | Status bar items hardcode `btn.style.left = item.x + "px"` (`x: 265..1754px`) and fixed `1829x983` geometry. Completely broken on mobile and narrow desktop windows; violates repo rule against hardcoded `position: fixed` desktop coordinates. |
| **P0-4** | `web/ui/brand/brand.css:35-128` & `web/ui/motion/index.html:10-46` | Both lock root containers to fixed `width: 1829px; height: 983px; overflow: hidden;` with hardcoded absolute pixel coordinates (`left: 835.1px`, `left: 646px`, etc.) and zero responsive breakpoints. |
| **P0-5** | `web/ui/onboarding/onboarding_flow.js:107-179,394-441` | Zero real backend integration: `DEFAULT_ACCOUNTS` hardcodes mock `"Tickle Tipson"` (`tickletickets@outlook.com`), `createElectronUpdaterBridge()` fakes version `"2026.12.25.1052000001"` with no IPC/HTTP call, sign-in/SSO/auth-code actions only set `state.statusNote`, and `ANALYTICS_RPC_PATHS` only push to an in-memory array. |
| **P0-6** | `web/ui/ipc/ipc_bridge.js:27-196` | Browser shim stubs (`window.electronNative` no-ops for `minimize`/`maximize`/`close`/`zoom*`, `window.dialog` returns `null`/`[]`, `window.logs` returns 1 static line) are not wired to real Electron/WebView/native bridges and `ipc_bridge.js` is never loaded in the live shell. |
| **P0-7** | `web/ui/orchestrator/orchestrator_bridge.js` | Never mounted in the live shell (`web/ui/shell/shell_hydrate.js` uses REST polling instead of `CSG1`/`ORCH` binary frames or `OrchestratorChatBridge.applyUpdate()`), leaving live streaming `CortexStepStatus`, `handleCascadeUserInteraction` approvals, and `forceStopCascadeTree` unbridged in production web UI. |

### P1 Discrepancies (9)

| ID | Surface & File:Line | Discrepancy vs Antigravity 2.43.1 & Mobile |
|---|---|---|
| **P1-1** | `web/ui/onboarding/css/*`, `web/ui/footer/css/*` | Full 30,256-line copies of `compiled_tailwind.css`, `jetbox.css`, and `live.css` are duplicated twice (60,512 lines) instead of loading shared `/assets/` stylesheets, risking CSS drift from `parity/css/stylesheets/`. |
| **P1-2** | `web/ui/agents/agents.js:184-269` & `agents/index.html:92` | Hardcoded mock sessions (`powerMouse`, `kruger`, `holyWisp`, `cantseegravity`, `lil xan`, `vibeOS`, `fracital`), mock todos, mock tool calls, and mock approvals. The composer input in `agents/index.html:92` has no submit button or keydown/send handler. |
| **P1-3** | `web/ui/footer/footer.js:109,211` & `web/ui/kali/index.html:120` | Stale version strings (`v2.42.0` instead of Antigravity `2.43.1`). Also, `footer.js` renders a VS Code-style bottom status bar (`#csg-workbench-statusbar`) that does not exist in stock Antigravity 2.43.1 (stock puts `SSH: devbox` in `#sidebar-footer` per `parity/dom/live_rip/ssh_footer.html` and model/permissions in `.agy-composer-footer`). |
| **P1-4** | `web/ui/kali/kali.js:273-286` & `web/ui/mods/mods_surface.js:46-52` | `kali.js` audit execution is dry-run only (`[DESIGN-PREVIEW] CSG1 dispatch`, never calls `/api/tools/call` or `CSG1`). `mods_surface.js` duplicates a weaker `validateScope()` without CIDR or `*.domain` wildcard support (diverging from `kali.js:verifyTargetScope()`). |
| **P1-5** | `web/ui/mods/mods_surface.js:68-89` | Mod toggles and priority ordering persist only to `localStorage` (`csg.known_mods.state.v1`) and optional `window.agyAccountBridge.saveConfig` (absent in web mode); no `POST /api/preferences` or backend `config.json` sync. |
| **P1-6** | `web/ui/brand/pwa_install.js` vs `web/ui/pwa/pwa_install.js` & `manifest.webmanifest:9-10` | Duplicate PWA install controllers with mismatched selectors (`[data-action="chrome.pwa_install"], .csg-pwa-install-btn` vs `#csg-pwa-install-btn` in `shell_hydrate.js`). `manifest.webmanifest` and `delivery.mjs:115` hardcode Christmas `#0c1f17` theme color while `surfaces.html:7` uses stock `#070708`. |
| **P1-7** | `web/ui/motion/motion.css` | 1,342 lines of verbatim motion rules are not loaded by the live shell (`web/ui/shell/index.html` only loads `holiday_snow.js`, relying on `compiled_tailwind.css` + `shell_append.css` for keyframes/transitions). |
| **P1-8** | `web/ui/agents/index.html:95,127` & `agents.js:150-161` | Inline family SVGs repeat identical `<defs>` gradient IDs (`id="agy-gem-base"`, `id="agy-gem-r"`, `id="agy-gem-y"`, `id="agy-gem-g"`, `id="agy-gem-b"`) across multiple rows without `idPrefix` scoping (unlike `web/ui/brand/delivery.mjs:getFamilyIconSvg`), causing DOM ID collisions. |
| **P1-9** | `web/ui/orchestrator/orchestrator.css:26-35` & `index.html:75-97` | Uses `ui-sans-serif, system-ui` instead of `"Google Sans Flex"`, hardcodes `grid-template-columns: 1fr 320px` with zero `@media` mobile breakpoint, and renders flat `textContent` turns instead of markdown/tool-group components. |

### P2 Discrepancies (6)

| ID | Surface & File:Line | Discrepancy |
|---|---|---|
| **P2-1** | `onboarding_append.css`, `footer_append.css`, `kali.css`, `mods.css`, `ipc_surfaces.css`, `orchestrator.css`, `brand.css` | 7 of 9 stylesheets lack `@media (prefers-reduced-motion: reduce)` guards (only `agents.css` and `motion.css` include `prefers-reduced-motion`). |
| **P2-2** | `web/ui/onboarding/onboarding_append.css:154-160` | Unconditionally forces `animation: none !important; transform: none !important;` on `.onboarding-shell` entrance elements instead of gating on `prefers-reduced-motion` or `.no-animations`. |
| **P2-3** | `web/ui/brand/surfaces.html:11` & `delivery.mjs:116` | Hardcodes the seasonal gift-box emoji SVG favicon unconditionally, even when seasonal touches are disabled. |
| **P2-4** | `web/ui/agents/index.html:66,76,113,174` | Hardcodes `DESIGN layout` badges, mock `+2399 -40` review diff counts, and a static `Kali Workspace` placeholder card directly in markup. |
| **P2-5** | `web/ui/ipc/index.html:9` & `ipc_bridge.js:221-225` | Uses `data-agy-theme="dark"` instead of `stock-dark`; dismissing a toast only sets `data-ending-style=""` without removing/hiding the element from the DOM. |
| **P2-6** | `web/ui/brand/svg/*.svg` & `brand-sprite*.svg` | 41 of 42 SVG files omit a trailing newline (`wc -l` = 0); `brand-sprite.svg` and `brand-sprite.0d6d80c9.svg` duplicate identical 74-line files in the source tree. |

---

## 4. Broken / Unwired / Partial Features & Missing Antigravity Systems

### Per-Surface Wiring Matrix

| Surface | Live Shell Status | Real Backend / API Calls | Broken / Unwired / Stubbed Controls |
|---|---|---|---|
| `agents` | Orphaned (`agents.js` not loaded in shell) | `GET /api/swarms`, `/api/skills`, `/api/subagents`, `/api/tools`; `POST /api/subagents/{invoke,message,kill}`, `/api/tools/call` | Composer input has no send handler; sidebar sessions, plan checklist, tool call list, and approval cards are local mock state; `#agent-embed-open-button` and `#subagent-tab-open-full-view` only mutate button text (`"Opened"`, `"Full view"`). |
| `onboarding` | Orphaned (`onboarding_flow.js` not loaded in shell) | None (`localStorage` only) | All OAuth/Google/SSO/auth-code flows are stubs; `window.electronUpdater` is a fake in-memory mock; `ANALYTICS_RPC_PATHS` never hit ConnectRPC; `ONBOARDING_STEPS` wizard navigation is unimplemented. |
| `footer` | Orphaned (`footer.js` not loaded in shell; shell uses inline `#sidebar-footer` and `.agy-composer-footer`) | `GET /api/usage` on `DOMContentLoaded` | Project/environment/context/send/branch buttons only fire a single reused `#toast-notification`; bottom terminal panel and bottom sheet are empty placeholder shells; 85 checklist anchors are registered in a JS array but not mounted in DOM. |
| `kali` | Orphaned (`kali.js` not loaded in shell; DESIGN surface) | None | `Run Routed Audit` is dry-run text output only (`[DESIGN-PREVIEW]`); remediation diff viewer is hardcoded static `/etc/ssh/sshd_config`; sandbox checkboxes do not enforce container/namespace isolation. |
| `mods` | Orphaned (`mods_surface.js` not loaded in shell; Settings modal has separate inline Mods pane) | None (`localStorage` + optional `window.agyAccountBridge.saveConfig`) | Toggling mods in `mods_surface.js` does not persist to devbox `config.json` or live-toggle `live.css`/`backgrounds.js`/`tabStrip.js`; Kali tab duplicates a weaker scope checker and static diff. |
| `motion` | **Partially live**: `holiday_snow.js` loaded in `web/ui/shell/index.html:530`; `motion.css` and `index.html` standalone only | None (client canvas + `localStorage` dismiss key) | `holiday-hat-button`, `holiday-hat-close-button`, and `holiday-hat-celebrate-button` in live shell have 0 listeners (confirmed in `docs/parity/interactive-wiring-inventory.md`); `motion.css` reduced-motion overrides are not imported by shell. |
| `ipc` | Orphaned (`ipc_bridge.js` not loaded in shell) | None (`localStorage` + Browser Notification API + `getUserMedia`) | `window.electronNative` window controls/zoom are no-ops; `window.dialog` returns `null`/`[]`; `window.logs` returns static stub; `openSystemPreferences()` is a no-op; live shell window controls (`window-control-*`) remain unwired. |
| `orchestrator` | Port-only (`web/ui/ports/chat-runtime/chat_runtime.js`); not wired into live shell | None directly (`transportSend` callback is `null` in `orchestrator/index.html`) | Standalone `orchestrator/index.html` creates `OrchestratorChatBridge` with NO `transportSend` callback, so clicking Send/Approve/Cancel encodes packets and drops them on the floor. |
| `brand` | **Build-time partial**: `delivery.mjs` imported by `build_shell.mjs` and `header_ssr.mjs`; `brand_surfaces.js` and `pwa_install.js` not loaded by shell | Static asset HTTP server (`serveBrandAsset`) | `brand_surfaces.js` dispatches `brand.open_app_logo_menu` and `brand.new_conversation` events with no listeners in `shell_hydrate.js`; `brand/pwa_install.js` duplicates `web/ui/pwa/pwa_install.js`. |

### Missing Antigravity 2.43.1 Systems in Slice 15

1. **Real Multi-Step Onboarding Wizard**: Antigravity 2.43.1 runs a gated 7-step flow (`welcome-signin` -> `theme-picker` -> `interface-layout` -> `terms-telemetry` -> `starter-plugins` -> `persona` -> `complete`) with real Google OAuth / Workforce Identity Federation SSO callback handling; Slice 15 only dumps all anchors onto one flat `1829x983` canvas.
2. **Real Electron Auto-Updater & Update Confirm Modal**: No real `/api/updates` or desktop updater transport behind `updater:*` channels.
3. **Real System Tray Integration (`tray.js`)**: `footer.js` ports `formatRunningAgentsLabel()` and `formatTrayToolTip()`, but there is no live WebSocket/IPC feed updating running agent counts or native OS tray menus.
4. **Live Orchestrator Streaming in Web Shell**: `OrchestratorChatBridge` (`CSG1`/`ORCH` + `AgentStateUpdate` `Kda`/`Jda` reducer) is implemented and unit-tested, but not connected to a WebSocket/SSE/WebTransport endpoint in the live shell.
5. **Global Toast Viewport & Permission Toast Queue in Live Shell**: `ipc/index.html` and `footer/index.html` both define `#toast-viewport` (`toast-notification`, `toast-permission`), but neither is mounted in `web/ui/shell/index.html` (which also leaves `web/ui/dialogs/dialogs_registry.js` orphaned).

---

## 5. C11 / Mobile / Native Desktop Parity Gaps

### 5.1 C11 UIKit & Engine Counterparts

Every one of the 9 Slice 15 web surfaces has a corresponding C11 UIKit module under `src/uikit/` plus core engines under `src/snow/` and `src/orchestrator/`:

| Surface | C11 UIKit Files | C11 Lines | Core C11 Engine | Parity Status & Gaps |
|---|---|---:|---|---|
| `agents` | `src/uikit/agents/csg_uikit_agents.{c,h}`, `test_uikit_agents.c` | 1,282 | `src/adapter/csg_tool_adapter.c`, `src/accounts/csg_accounts.c` | 29 action IDs (7001-7029) mirrored in `agents.js`, but web surface uses mock sessions/approvals and is not mounted in live shell. |
| `onboarding` | `src/uikit/onboarding/csg_uikit_onboarding.{c,h}`, `test_uikit_onboarding.c` | 1,256 | None (local state) | C11 VDOM locks 57 nodes to fixed `1829x983` rects; web `onboarding_flow.js` copied those exact fixed pixel coordinates (`position:fixed`), breaking responsive web/mobile layout. |
| `footer` | `src/uikit/footer/csg_uikit_footer.{c,h}`, `test_uikit_footer.c` | 1,329 | `src/accounts/csg_usage_ui.h` | C11 delegates directly to `csg_usage_render_json()` / `csg_usage_render_html()`, whereas web `footer.js` is orphaned and uses hardcoded `1829px` left offsets. |
| `kali` | `src/uikit/kali/csg_uikit_kali.{c,h}`, `test_uikit_kali.c` | 1,080 | `src/providers/csg_harness.c`, `src/net/csg_transport.c` | Both C11 and web implement fail-closed scope validation, but neither executes real sandboxed scans in web mode. |
| `mods` | `src/uikit/mods/csg_uikit_mods.{c,h}`, `test_uikit_mods.c` | 1,116 | None (config table) | 16 actions mirrored in `CSG_MODS_ACTION_MAP`, but C11 and web `mods_surface.js` do not share a live `/api/preferences` persistence channel. |
| `motion` | `src/uikit/motion/csg_uikit_motion.{c,h}`, `_data.inc`, `test_uikit_motion.c` | 657 | `src/snow/csg_snow.{c,h}` (378 lines) | Best parity in slice: C11 `csg_snow_pack_vertices()` drives native desktop snow while `holiday_snow.js` drives web canvas 1:1; gap is `motion.css` not loaded in live web shell. |
| `ipc` | `src/uikit/ipc/csg_uikit_ipc.{c,h}`, `test_uikit_ipc.c` | 869 | None (shim table) | Native desktop lacks Electron `preload.js` runtime; web `ipc_bridge.js` stubs native window/dialog/log IPC as no-ops and is not loaded in live shell. |
| `orchestrator` | `src/uikit/orchestrator/csg_uikit_orchestrator.{c,h}`, `test_uikit_orchestrator.c` | 159 | `src/orchestrator/` (17 files: `csg_orchestrator.c`, `csg_orch_daemon.c`, `csg_orch_connectrpc.c`, `csg_orch_mcp.c`, etc.) | C11 orchestrator daemon + ConnectRPC + CSG1 UDP/MEM transport are implemented, but web `orchestrator_bridge.js` is not connected to the daemon over WebSocket/HTTP in the live shell. |
| `brand` | `src/uikit/brand/csg_uikit_brand.{c,h}`, `_data.inc`, `test_uikit_brand.c` | 461 | None | C11 encodes exact `1829x983` rects; web `brand.css` mirrors those fixed rects for `surfaces.html`, while live shell only imports SVG helper functions from `delivery.mjs`. |

### 5.2 Mobile (Android & iOS) Parity Gaps

Inspected `src/mobile/` (`csg_mobile.c` 461 lines, `csg_mobile.h` 222 lines, `MobileBridge.java` 31 lines, `MobileMainActivity.java` 69 lines, `CsgMobileApp.swift` 96 lines):

1. **Viewport Breakage on Mobile Web (P0)**:
   - `onboarding_flow.js`, `footer_append.css` + `footer.js`, `brand.css`, and `motion/index.html` all hardcode `1829x983` desktop coordinates (`position: fixed` / `position: absolute` with `left: 646..1754px`), rendering core controls offscreen on 375px-430px mobile viewports.
   - `agents.css` (`width: 256px` fixed sidebar + `340px` aux panel) and `orchestrator.css` (`grid-template-columns: 1fr 320px`) have zero mobile `@media` breakpoints to collapse sidebars into drawers/bottom sheets.
   - Only `kali.css` (`@media (max-width: 960px)`), `mods.css` (`@media (max-width: 1024px)`), and `ipc_surfaces.css` (`@media (min-width: 640px)`) include responsive layout rules.
2. **Native Mobile Shells (`Android` / `iOS`) Lack All 9 Slice 15 Surfaces**:
   - `MobileMainActivity.java` (69 lines) and `CsgMobileApp.swift` (96 lines) are minimal JNI/FFI bootstrap shells wrapping `csg_mobile.c` / `csg_mesh.c` / `csg_qr.c`. They do NOT render onboarding wizards, subagent trees, bottom sheets (`bottom-sheet` / `bottom-sheet-grabber` defined in `footer/index.html` are web-only stubs), toast notifications, mod managers, or orchestrator approval sheets.
3. **Touch & Safe-Area Gaps**:
   - Only `web/ui/brand/surfaces.html` sets `viewport-fit=cover`; none of the other 8 `index.html` files set `viewport-fit=cover` or `env(safe-area-inset-*)` padding for notched iOS/Android screens.
   - Touch targets in `agents.css` (`.subagent-mini-btn`, `.agy-icon-btn`), `footer_append.css` (`20x20` dismiss buttons), and `onboarding_flow.js` (`20x20` dismiss button, `24px` buttons) fall below the 44x44px mobile touch-target minimum.
4. **Desktop Native Boot Snapshot & Credential Isolation**:
   - `web/ui/ipc/ipc_bridge.js` and `web/ui/mods/mods_surface.js` store state in `localStorage` without `0600` native cache isolation, and `onboarding_flow.js` stores `lastLoginUsername` / `lastWifProvider` in `localStorage` (`csg_onboarding_state_v1`), which must never leak into SSR HTML or `boot_snapshot.json` when integrated.

---

## 6. Recommended Remediation Order

1. **Eliminate hardcoded `1829x983` `position:fixed` layouts (P0-2, P0-3, P0-4)**: Replace pixel-locked layouts in `onboarding_flow.js`, `footer_append.css`/`footer.js`, `brand.css`, and `motion/index.html` with responsive flex/grid layouts and mobile drawer/bottom-sheet breakpoints.
2. **Consolidate & mount live modules in `web/ui/shell/` (P0-1, P0-6, P0-7)**: Wire `orchestrator_bridge.js` to the live streaming endpoint, mount `#toast-viewport` and `ipc_bridge.js` in the shell, and deduplicate `brand/pwa_install.js` vs `pwa/pwa_install.js`.
3. **Remove 60,512 lines of duplicated CSS (P1-1)**: Point `onboarding/index.html` and `footer/index.html` at the shared `/assets/{compiled_tailwind,jetbox,live}.css` files.
4. **Replace mock data with live APIs (P0-5, P1-2, P1-3, P1-5)**: Remove `"Tickle Tipson"` and `v2.42.0` placeholders; wire onboarding, agents, and mods to `/api/accounts`, `/api/preferences`, and real orchestrator streams.
