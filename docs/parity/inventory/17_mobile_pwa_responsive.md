# Slice 17 Inventory: Mobile, PWA, and Responsive Parity

- **Slice**: 17 (`mobile-pwa-responsive`)
- **Scope**: `web/ui/pwa/`, `web/ui/brand/manifest*` + `pwa_install.js`, `web/mobile/`, `web/index.html`, `web/styles.css`, responsive CSS media queries and touch/pointer-coarse rules across `web/ui/*`, install modal, offline/cache isolation (`sw.js`, `web/astro/`), and C11 PWA/mobile counterparts (`src/uikit/pwa/`, `src/mobile/`).
- **Reference Baseline**: Antigravity 2.43.1 (`parity/dom/live_rip/`, `parity/engine/snapshots/ref/`, `parity/reverse/bundles/main.js`, `parity/css/stylesheets/compiled_tailwind.css`, `parity/css/stylesheets/live.css`, `docs/parity/interactive-wiring-inventory.md`).
- **Severity Totals**: `P0=4`, `P1=6`, `P2=6`

---

## 1. Files & Line Counts

### 1.1 Core Slice Files (17 files, 2,095 lines)

| File | Lines | Role |
|---|---:|---|
| `web/ui/pwa/sw.js` | 135 | Production Service Worker (`csg-pwa-v4`, zero-leak SSR/API isolation, immutable cache-first) |
| `web/ui/pwa/manifest.webmanifest` | 38 | Primary Web App Manifest (shipped to `dist/web/manifest.webmanifest` by `Makefile:123`) |
| `web/ui/pwa/pwa_install.js` | 194 | Standalone PWA SW registration & `beforeinstallprompt` install controller (`window.CSGPwa`) |
| `web/ui/pwa/pwa_install.css` | 67 | Styles for 24x24 circular `#csg-pwa-install-btn` / `[data-testid="window-control-install"]` |
| `web/ui/pwa/head_snippet.mjs` | 39 | Shared `<head>` tag generator and `dist/web` copy list (not imported by `web/ui/shell/index.html`) |
| `web/ui/pwa/index.html` | 49 | Standalone 1829x983 fixed-coordinate PWA surface harness |
| `web/ui/pwa/build_pwa_icons.py` | 90 | Pillow script generating 8 icon binaries + `install-glyph.svg` in `web/ui/pwa/icons/` |
| `web/ui/pwa/test_pwa.mjs` | 452 | Headless Chrome CDP E2E PWA & offline boot proof script (stale against `sw.js` v4) |
| `web/ui/brand/manifest.webmanifest` | 51 | Legacy duplicate manifest referencing `/brand/icons/antigravity-*.png` |
| `web/ui/brand/pwa_install.js` | 62 | Legacy duplicate install controller copied to `dist/web/pwa_install.js` (`Makefile:119`) |
| `web/mobile/mobile.css` | 214 | Native Android/iOS WebView mobile shell stylesheet (GM3 dark tokens, safe-area vars) |
| `web/mobile/mobile.js` | 180 | Native JNI / WKWebView bridge (`window.CsgMobileBridge` / `webkit.messageHandlers.csgMobile`) |
| `web/index.html` | 17 | Minimal fallback WASM shell HTML (`theme-color: #070708`) |
| `web/styles.css` | 162 | Minimal fallback WASM shell CSS (zero `@media` rules) |
| `src/uikit/pwa/csg_uikit_pwa.h` | 91 | C11 PWA UIKit surface header, state machine, manifest/button geometry structs |
| `src/uikit/pwa/csg_uikit_pwa.c` | 175 | C11 PWA UIKit surface implementation (stale `csg-pwa-v3` and 21-URL precache list) |
| `src/uikit/pwa/test_uikit_pwa.c` | 79 | C11 unit test for `csg_uikit_pwa.c` (asserts stale precache list) |

Binary assets verified in `web/ui/pwa/icons/` (9 files, 166,819 bytes total):
- `apple-touch-icon.png` (13,150 B, 180x180 opaque RGB on `#0c1f17`)
- `favicon-32x32.png` (1,980 B), `favicon-48x48.png` (3,236 B), `favicon.ico` (6,137 B, 16/32/48 multi-res)
- `icon-192x192.png` (19,782 B), `icon-512x512.png` (53,271 B)
- `icon-maskable-192x192.png` (13,536 B, 76% safe zone), `icon-maskable-512x512.png` (54,920 B, 76% safe zone)
- `install-glyph.svg` (407 B, verbatim Material Symbols download glyph from `main.js`)

### 1.2 Cross-Surface Responsive, Install Modal, and SSR Isolation Files Audited

| File | Lines | Relevant Scope Audited |
|---|---:|---|
| `web/csg_runtime.js` | 848 | `initPwa()` (L591-691), zoom `100dvh` calc (L490-494) |
| `web/ui/shell/index.html` | 535 | `<head>` viewport/manifest/meta (L1-15), `100vh`/`100dvh` layout (L55-76), install button (L199), sidebar/composer responsive classes (L220-478), scripts (L529-534) |
| `web/ui/shell/shell_append.css` | 1,147 | `100dvh` zoom height (L252), single `@media (max-height: 840px)` (L327-335) |
| `web/ui/shell/shell_hydrate.js` | 6,476 | `setupPwaInstall()` + `#csg-install-modal` (L876-1023), `matchMedia` / `innerWidth` checks |
| `web/ui/assets/css/first-paint.css` | 28,668 | Upstream bundled `@media (pointer: coarse)` (L13921), `@media (max-width: 639px) and (pointer: coarse)` (L14048), `@media (hover: none)` (L15215, L16482), `prefers-reduced-motion` |
| `web/ui/mods/mods.css` | 501 | `@media (max-width: 1024px)` single-column grid collapse (L493-501) |
| `web/ui/kali/kali.css` | 472 | `@media (max-width: 960px)` single-column grid collapse (L467-472) |
| `web/ui/ipc/ipc_surfaces.css` | 442 | `--mobile-dock-offset` toast offset (L72), `@media (min-width: 640px)` toast/NUX width (L76, L355), `touch-action: none` (L116) |
| `web/ui/brand/brand.css` | 340 | `@media (prefers-reduced-transparency: reduce)` (L190), `@media (max-height: 560px)` (L200), `@media (max-height: 720px) and (min-height: 561px)` (L209) |
| `web/astro/src/lib/ssr_state.mjs` | 615 | `NO_STORE_HEADERS` (L15-25), `sanitizeSsrValue()` (L38-52), HMAC session cookie verification |
| `web/astro/ssr_server.mjs` | 183 | Production SSR HTTP server routes, `NO_STORE_HEADERS`, `HttpOnly; Secure; SameSite=Strict` cookie |
| `web/astro/src/pages/index.astro` | 25 | SSR `/` route emitting `NO_STORE_HEADERS` |
| `web/astro/src/pages/c/[id].astro` | 22 | SSR `/c/:id` route emitting `NO_STORE_HEADERS` |
| `src/mobile/*` (8 C/H files) | 2,607 | Native C11 mobile core (`csg_mobile.[ch]`, `csg_mesh.[ch]`, `csg_qr.[ch]`, `csg_mobile_jni.c`, `test_mobile.c`) |

---

## 2. Implemented & Verified 1:1

1. **Zero-Leak SSR & API Cache-Control Isolation (`web/astro/src/lib/ssr_state.mjs:15-25`, `web/astro/ssr_server.mjs:124-160`, `src/orchestrator/csg_orch_daemon.c:214-218,2070-2074`)**:
   - Every SSR HTML route (`/`, `/index.html`, `/c/*`, `/?c=*`) and `/api/*` response emits all required isolation headers:
     `Cache-Control: private, no-store, no-cache, must-revalidate, max-age=0`, `Pragma: no-cache`, `Expires: 0`, `Vary: Cookie, Authorization`, `Surrogate-Control: no-store`, `CDN-Cache-Control: no-store`.
   - `web/astro/ssr_server.mjs:35-42` rejects `?token=` query strings with HTTP 401 and sets `HttpOnly; Secure; SameSite=Strict` on `csg_session` cookies.
   - `sanitizeSsrValue()` strips secret keys (`token`, `secret`, `cookie`, `password`, `api_key`, `csrf`, `sync_words`, `oauth`, `credential`, `session_id`, `authorization`) and redacts `/home/*`, `/Users/*`, `/root/*` filesystem paths.

2. **Service Worker Zero-Leak Navigation & API Exclusion (`web/ui/pwa/sw.js:40-56,95-106`)**:
   - `isSensitiveOrDocumentRequest()` strictly bypasses SW caching for `req.mode === "navigate"`, `req.destination === "document"`, `/`, `/index.html`, `/c/*`, `*.html`, `/api/*`, `/v1/*`, `/sandbox/*`, and any `Accept: text/html` request.
   - `isResponseCacheable()` rejects non-2xx, non-`basic`, `Cache-Control: no-store`, `Cache-Control: private`, and `Content-Type: text/html` responses.
   - `activate` handler purges all cache buckets except `CSG_CACHE_NAME` (`csg-pwa-v4`) and calls `self.clients.claim()`.

3. **Authentic PWA Icon Pipeline & Manifest (`web/ui/pwa/build_pwa_icons.py`, `web/ui/pwa/manifest.webmanifest`)**:
   - Icons are derived from the real Antigravity 512x512 brand mark on `#0c1f17` background, including 192/512 `any`, 192/512 `maskable` (76% safe zone), 180x180 opaque RGB `apple-touch-icon.png`, multi-res `favicon.ico`, and verbatim Material Symbols download glyph (`install-glyph.svg`).
   - `web/ui/pwa/manifest.webmanifest` includes all required W3C/Chrome installability fields (`name`, `short_name`, `id`, `start_url`, `scope`, `display: "standalone"`, `orientation: "any"`, `theme_color`, `background_color`, 192/512 + maskable icons).

4. **Upstream Bundled Touch / Pointer-Coarse / Reduced-Motion CSS (`web/ui/assets/css/first-paint.css`)**:
   - `@media (pointer: coarse)` iOS auto-zoom prevention (`font-size: max(16px, 1em)` on `input`, `textarea`, `select`, `[contenteditable]`) at L13921.
   - `@media (max-width: 639px) and (pointer: coarse)` setting `--app-mobile-font-offset: 0.125rem` at L14048.
   - `@media (hover: none)` hover-action visibility masks on `.agy-aux-tab` and `.agy-hover-row` at L15215-15238.
   - `prefers-reduced-motion: reduce` respected in `first-paint.css`, `motion.css:1311`, `dialogs.css:746`, `tabstrip_port.css:549`, and `shell_hydrate.js:297,857`.
   - `prefers-reduced-transparency: reduce` respected in `brand.css:190` and `first-paint.css:15708`.

5. **Tabstrip Install Button Geometry (`web/ui/pwa/pwa_install.css:7-37`, `web/ui/shell/index.html:199`)**:
   - 24x24 circular button (`border-radius: 50%`) positioned immediately left of `.agy-tabstrip-wincontrols` with `-webkit-app-region: no-drag`, hover tint, active press scale (`0.95`), and `focus-visible` ring matching Antigravity's `.agy-tabstrip-action`.

---

## 3. Exact Visual / Layout / CSS / DOM Discrepancies (P0 / P1 / P2)

### P0 - Critical

- **P0-1: Zero mobile responsive layout in live desktop-first shell (`web/ui/shell/shell_append.css`, `web/ui/shell/index.html`, `web/ui/shell/shell_hydrate.js`)**
  - `web/ui/shell/shell_append.css` contains zero `@media (max-width: ...)` rules (its only media query is `@media (max-height: 840px)` at L327).
  - On phone viewports (e.g., 375px-430px wide), `#sidebar-pane-wrap` stays open in-flow at 256px width (`--sidebar-width: 256px`), squeezing `#main-conversation-area` to ~119-174px wide and clipping the composer toolbar, model picker, and workspace/branch/remote bar.
  - Antigravity 2.43.1 (`parity/reverse/bundles/main.js`) implements 53 `isMobile` conditional layout paths (overlay slide-over sidebar drawer with backdrop, bottom mobile dock setting `--mobile-dock-offset`, full-width aux sheet) and 24 `visualViewport` listeners for mobile on-screen keyboards. None of these exist in `shell_hydrate.js`.

- **P0-2: Service Worker mutable-asset offline fallback returns `undefined` (`web/ui/pwa/sw.js:119-128`)**
  - In `sw.js:119-128`, unhashed `.js`/`.mjs`/`.css` requests use `fetch(req, { cache: "no-store" }).catch(async () => { const cache = await caches.open(CSG_CACHE_NAME); return cache.match(req, { ignoreSearch: false }); })`.
  - Because mutable assets are never `cache.put()` into `CSG_CACHE_NAME` (nor precached in `csg-pwa-v4`), `cache.match(req)` resolves to `undefined` when offline. Passing `undefined` to `event.respondWith()` triggers an unhandled Service Worker `TypeError: Failed to convert value to 'Response'`. It must return a valid `new Response("", { status: 503 })` or `Response.error()`.

- **P0-3: C11 PWA core & E2E test suite violate zero-leak cache isolation and fail against `sw.js` v4 (`src/uikit/pwa/csg_uikit_pwa.c:71-93,151-152`, `web/ui/pwa/test_pwa.mjs:299-335`)**
  - `web/ui/pwa/sw.js:15` uses `CSG_CACHE_NAME = "csg-pwa-v4"` with 10 immutable-only precache URLs (zero HTML, zero mutable JS/CSS).
  - `src/uikit/pwa/csg_uikit_pwa.c:152` still returns `"csg-pwa-v3"` and `CSG_PWA_PRECACHE[]` (L71-93) still specifies 21 URLs including `"/"`, `"/index.html"`, `"/shell_append.css"`, `"/shell_hydrate.js"`, `"/styles.css"`, `"/csg_runtime.js"`, `"/holiday_snow.js"`, `"/assets/css/first-paint.css"`, and `"/assets/css/jetbox.css"` -- directly violating the zero-leak SSR/HTML no-cache rule.
  - `web/ui/pwa/test_pwa.mjs:299-335` asserts `csg-pwa-v3`, `hasSnowCached`, `hasCssCached`, and executes an offline `Page.reload()` of `/`, which fails under `sw.js` v4 because `/` is strictly network-only.

- **P0-4: Missing `@container/*` ancestors render Tailwind container-query responsive classes dead (`web/ui/shell/index.html:459,471`)**
  - `web/ui/shell/index.html:471` puts `@max-[400px]/input-footer:w-7 @max-[400px]/input-footer:pointer-coarse:w-9 @max-[400px]/input-footer:justify-center @max-[400px]/input-footer:!p-1.5` on `permissions-selector-trigger`, but its parent `data-testid="input-box-bottom-toolbar"` (L459) is missing `@container/input-footer`.
  - Similarly, Antigravity 2.43.1 uses `@container/session-chat` (37 `@max-[560px]/session-chat` rules in `main.js`), `@container/user-message` (6 rules), `@container/titlebar` (4 `@max-[880px]/titlebar` rules), and `@container/automation-list` (4 `@max-[640px]/automation-list` rules). None of these `@container/*` wrapper classes exist in `web/ui/shell/index.html` (only `@container/sidebar-button` is present).

### P1 - High

- **P1-1: Four competing PWA install / SW registration implementations with event race conditions (`web/ui/pwa/pwa_install.js`, `web/csg_runtime.js:591-691`, `web/ui/shell/shell_hydrate.js:876-1023`, `web/ui/brand/pwa_install.js`)**
  - Three separate modules call `navigator.serviceWorker.register("/sw.js")` and capture `beforeinstallprompt` independently (`csg_runtime.js:617`, `shell_hydrate.js:889`, `pwa_install.js:58`).
  - `web/ui/shell/index.html` does NOT include `/pwa/pwa_install.css` or `/pwa/pwa_install.js` despite `Makefile:125-126` copying them to `dist/web/pwa/` and `head_snippet.mjs` declaring them as the single source of truth.
  - `shell_hydrate.js:1015-1021` binds a direct `click` listener on `#csg-pwa-install-btn` with `ev.stopPropagation()` to open `#csg-install-modal`, bypassing `csg_runtime.js:678` document-level click delegation. Meanwhile `shell_hydrate.js:888` stores its own closure `deferredPrompt` rather than reading/updating `window.CSGPwa`, so `btn.dataset.pwaCanInstall` / `btn.dataset.pwaInstalled` state can diverge from the modal button.
  - `web/ui/brand/pwa_install.js` is copied to `dist/web/pwa_install.js` (`Makefile:119`) but targets dead selectors `[data-action="chrome.pwa_install"], .csg-pwa-install-btn`.

- **P1-2: `maximum-scale=1.0` in viewport meta blocks mobile pinch-to-zoom (`web/ui/shell/index.html:5`)**
  - `<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover, maximum-scale=1.0, interactive-widget=resizes-content" />` disables user zoom on Android/iOS (WCAG 1.4.4 accessibility failure). Since `first-paint.css:13921` already enforces `font-size: max(16px, 1em)` on coarse pointers to prevent iOS input focus zoom, `maximum-scale=1.0` should be removed.

- **P1-3: Missing `env(safe-area-inset-*)` padding in live shell despite `viewport-fit=cover` (`web/ui/shell/index.html:5,55-76`, `web/ui/shell/shell_append.css`)**
  - `web/ui/shell/index.html:5` enables `viewport-fit=cover`, but zero rules in `web/ui/shell/index.html` or `web/ui/shell/shell_append.css` apply `env(safe-area-inset-top)`, `env(safe-area-inset-bottom)`, `env(safe-area-inset-left)`, or `env(safe-area-inset-right)`.
  - On notched iOS/Android PWA standalone windows, `#agy-browser-tabstrip` (`top: 0; height: 36px`) collides with the status bar/Dynamic Island and `#csg-slot-composer` collides with the bottom home indicator. Antigravity 2.43.1 references `safe-area-inset-top` 8 times and `safe-area-inset-bottom` 2 times in `main.js`.

- **P1-4: Undersized touch targets on coarse pointers (`web/ui/pwa/pwa_install.css:13-16`, `web/ui/shell/index.html:199-216,461-478`)**
  - `#csg-pwa-install-btn` is locked to `24px x 24px` (`min-width: 24px; max-width: 24px`).
  - `#top-left-cluster` buttons (`sidebar-toggle`, `nav-back-button`, `nav-forward-button`, `sidebar-search-button`), `#csg-shell-mic`, and `#csg-shell-send` are `28px x 28px` (`h-7 w-7`) with zero `pointer-coarse:` overrides.
  - Antigravity 2.43.1 (`main.js`) uses `pointer-coarse:min-h-11` (44px), `pointer-coarse:min-h-10` (40px), `pointer-coarse:h-9` / `pointer-coarse:w-9` (36px), and `pointer-coarse:p-2` (16 usages) across interactive buttons and sidebar rows.

- **P1-5: Missing iOS standalone PWA `<head>` meta tags in live shell (`web/ui/shell/index.html:4-9`)**
  - `web/ui/pwa/head_snippet.mjs:8-12` defines `apple-mobile-web-app-capable`, `apple-mobile-web-app-status-bar-style="black-translucent"`, and `favicon-32x32.png`, but `web/ui/shell/index.html:4-9` omits all three (as well as `mobile-web-app-capable`). Adding to Home Screen on iOS Safari will not enter full standalone translucent status bar mode cleanly.

- **P1-6: `#csg-install-modal` is custom inline-styled UI with missing focus trap and mobile viewport overflow guard (`web/ui/shell/shell_hydrate.js:900-1010`)**
  - Built via `style.cssText` string concatenation with hardcoded fallback colors (`#e23a3a`, `#fbf3e4`, `#87888f`) rather than Antigravity's `.agy-dialog` classes.
  - Missing `max-height: calc(100dvh - 32px); overflow-y: auto` on the modal card, so wide-aspect phones (`height <= 420px`) clip the bottom section.
  - Missing keyboard focus trap (initial focus is not moved into the dialog and `Tab` escapes to background shell controls).

### P2 - Medium

- **P2-1: Duplicate conflicting `manifest.webmanifest` files & stale `theme-color` (`web/ui/pwa/manifest.webmanifest`, `web/ui/brand/manifest.webmanifest`, `web/index.html:6`, `src/uikit/brand/csg_uikit_brand_data.inc:60`)**
  - `web/ui/pwa/manifest.webmanifest` (4 icons under `/pwa/icons/`, `"orientation": "any"`) conflicts with `web/ui/brand/manifest.webmanifest` (7 icons under `/brand/icons/`, no `"orientation"`). `Makefile:121` deletes `dist/web/brand/manifest.webmanifest`, leaving `src/uikit/brand/csg_uikit_brand_data.inc:60` pointing to a deleted route.
  - `web/index.html:6` still declares `<meta name="theme-color" content="#070708" />` instead of `#0c1f17`.

- **P2-2: `100vh` vs `100dvh` mismatch on `body` (`web/ui/shell/index.html:56-57`)**
  - `html[data-agy-browser-tabs="top"] body` forces `height: 100vh !important; max-height: 100vh !important;` while `#root` / `#csg-viewport` uses `calc(100dvh - var(--agy-tabstrip-h, 36px))`. On mobile browsers with collapsing address bars, `100vh` exceeds `100dvh` and causes bottom clipping or scroll bounce.

- **P2-3: Unwired `.agy-touch-long-press-on-text` touch context menu system (`web/ui/assets/css/first-paint.css:16482`)**
  - Upstream CSS defines `@media (hover: none)` rules for `.agy-touch-long-press-on-text` to suppress native text selection during touch long-press context menus, but `shell_hydrate.js` has zero `touchstart`/`pointerdown` long-press handlers to open context menus on touch devices (sidebar rows, tabs, chat messages).

- **P2-4: Standalone `web/mobile/` shell lacks responsive media queries, `100dvh`, and live data binding (`web/mobile/mobile.css`, `web/mobile/mobile.js`)**
  - `web/mobile/mobile.css` has zero `@media` queries (no tablet split-view, no `prefers-reduced-motion`, no `pointer: coarse` sizing), uses `height: 100%` instead of `100dvh`, and uses GM3 blue (`#408cfc` on `#131314`) rather than the desktop Christmas/Threads theme.
  - `web/mobile/mobile.js:116-140` hardcodes a single stub conversation (`"conv-42"`) and a single stub permission card in browser preview mode.

- **P2-5: Fixed 1829x983 desktop geometry in `web/ui/pwa/index.html:19-34`**
  - Hardcodes `width: 1829px; height: 983px; left: 1689px; top: 6px;` for C-vs-JS identity snapshot harness; unusable on any smaller viewport.

- **P2-6: `web/astro/ssr_server.mjs` does not serve `/sw.js` or `/manifest.webmanifest` directly**
  - `ssr_server.mjs` returns 404 for `/sw.js`, `/manifest.webmanifest`, and `/pwa/*`, relying strictly on the reverse proxy / static edge layer to serve `/sw.js` with `Cache-Control: no-cache` and `Service-Worker-Allowed: /`. Any direct test against `ssr_server.mjs` lacks PWA assets.

---

## 4. Broken / Unwired / Partial Features & Missing Antigravity Systems

| Feature / System | Status | Evidence & Gap |
|---|---|---|
| Service Worker registration (`/sw.js`) | **PARTIAL / REDUNDANT** | Registered in 3 places (`shell_hydrate.js:879`, `csg_runtime.js:636`, `pwa_install.js:70`); offline catch for mutable `.js`/`.css` in `sw.js:122-125` can resolve to `undefined`. |
| Install button (`#csg-pwa-install-btn`) | **PARTIAL / SPLIT** | `shell_hydrate.js:1015` opens `#csg-install-modal` and calls `stopPropagation()`, starving `csg_runtime.js:678` and `pwa_install.js:176`. `pwa_install.js` and `pwa_install.css` are never loaded by `web/ui/shell/index.html`. |
| PWA E2E verification (`web/ui/pwa/test_pwa.mjs`) | **BROKEN** | Still asserts `csg-pwa-v3`, `/holiday_snow.js`, `/assets/css/first-paint`, and offline reload of `/` (all removed in `sw.js` v4 for zero-leak SSR isolation). |
| Mobile viewport `isMobile` layout & sidebar drawer | **MISSING** | Antigravity 2.43.1 `main.js` has 53 `isMobile` branches; CantSeeGravity has 0 in `shell_hydrate.js` and 0 `@media (max-width: ...)` rules in `shell_append.css`. |
| Virtual keyboard `visualViewport` adaptation | **MISSING** | Antigravity 2.43.1 `main.js` has 24 `visualViewport` usages to keep the composer visible above mobile keyboards; CantSeeGravity has 0. |
| Mobile bottom dock (`--mobile-dock-offset`) | **MISSING** | `ipc_surfaces.css:72` references `var(--mobile-dock-offset, 0px)` for toast positioning, but no mobile dock element or CSS variable writer exists anywhere in `web/ui/`. |
| Container-query responsive collapses (`@container/*`) | **BROKEN / MISSING** | `input-box-bottom-toolbar` lacks `@container/input-footer`, breaking `@max-[400px]/input-footer:*` on `permissions-selector-trigger`; `@container/session-chat`, `@container/titlebar`, `@container/user-message`, and `@container/automation-list` are absent. |
| Touch long-press context menus | **MISSING** | `.agy-touch-long-press-on-text` CSS exists in `first-paint.css:16482`, but no touch long-press gesture recognizer exists in JS. |
| PWA Window Controls Overlay (`display-mode: window-controls-overlay`) | **PARTIAL** | `shell_hydrate.js:883` checks `(display-mode: window-controls-overlay)` to toggle `data-csg-browser-mode="1"`, but `manifest.webmanifest` omits `"display_override": ["window-controls-overlay", "standalone"]` and CSS does not use `env(titlebar-area-x|y|width|height)`. |
| `web/ui/mods/mods.css` & `web/ui/kali/kali.css` responsive grids | **IMPLEMENTED (SUB-SURFACE ONLY)** | `mods.css:493` (`max-width: 1024px`) and `kali.css:467` (`max-width: 960px`) collapse multi-column grids to `1fr`, but neither is mounted in the main responsive shell layout. |

---

## 5. C11 / Mobile / Native Desktop Parity Gaps

1. **C11 UIKit PWA Spec Out of Sync with Shipped Web SW (`src/uikit/pwa/csg_uikit_pwa.c:71-93,151-152`)**:
   - `csg_pwa_cache_name()` returns `"csg-pwa-v3"` instead of `"csg-pwa-v4"`.
   - `CSG_PWA_PRECACHE[]` still lists 21 URLs including `"/"`, `"/index.html"`, `"/shell_hydrate.js"`, `"/shell_append.css"`, `"/csg_runtime.js"`, `"/holiday_snow.js"`, `"/assets/css/first-paint.css"`, and `"/assets/css/jetbox.css"`, directly contradicting `web/ui/pwa/sw.js` v4's 10 immutable-only URLs and zero-leak SSR policy.
   - `csg_pwa_install_button_geom()` hardcodes desktop 1829x983 absolute coordinates (`x=1689, y=6, w=24, h=24`) with no responsive layout calculation.
   - `csg_uikit_pwa.c` defines 4 nodes including a duplicate `CSG_PWA_NODE_INSTALL_TESTID` button at the same coordinates as `CSG_PWA_NODE_INSTALL_BTN` (L12-28).

2. **Native C11 Mobile Core vs Web Mobile Shell Disconnect (`src/mobile/`, `web/mobile/`)**:
   - `src/mobile/csg_mobile.c` (461 lines) implements the 8 Android `SavedDestination` screens (`Home`, `NewRun`, `Conversation`, `ConversationFiles`, `Subagent`, `TurnDiff`, `WorkspaceFile`, `SandboxPreview`), WebRTC mesh state (`csg_mesh.c`, 431 lines), QR pairing (`csg_qr.c`, 642 lines), and JNI bridge (`csg_mobile_jni.c`, 423 lines).
   - However, the web PWA (`web/ui/shell/`) and the mobile WebView UI (`web/mobile/mobile.{css,js}`) are completely separate UIs: mobile browser users visiting `https://cantseegravity.int.eli.gift/` receive the unadapted desktop `web/ui/shell/index.html` rather than a responsive mobile layout or the `web/mobile/` shell.
   - iOS (`src/mobile/ios/Package.swift`) has no SwiftUI/WKWebView app target wired to `web/mobile/` beyond the package manifest; Android APK bundles `web/mobile/mobile.{css,js}` as static assets.

3. **Native Desktop Instant Boot Snapshot vs Web SSR (`src/app/csg_boot_snapshot.c`, `web/astro/src/lib/ssr_state.mjs`)**:
   - Native C11 desktop boot uses `~/.cache/cantseegravity/boot_snapshot.json` (mode `0600`, zero credentials) for synchronous first-frame hydration, whereas Web PWA relies on Astro SSR (`NO_STORE_HEADERS`, zero SW HTML caching). There is no offline read-only shell fallback page for PWA standalone launches when the device has no network connectivity (launching an installed PWA offline hits the browser's built-in "No internet" dino page because `/` is strictly network-only).
