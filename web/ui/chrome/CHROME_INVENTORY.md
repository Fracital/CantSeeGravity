# Workbench Window Chrome & Traffic Lights Inventory

Grounded enumeration of every window chrome element, measured geometry (`1829x983` viewport), CSS token, IPC channel, and checklist row for the `ui-chrome` track.

## 1. Captured Chrome Elements & Exact Geometry

| Element | Artifact & Locator | Measured Rect (`x, y, w, h`) | Notes |
| --- | --- | --- | --- |
| Sidebar top drag spacer | `parity/dom/geometry.json[11]` | `0, 0, 256, 40` | `-webkit-app-region: drag` |
| Main pane titlebar wrapper | `parity/dom/geometry.json[761]` | `257, 0, 1572, 40` | `shrink-0` |
| `@container/titlebar` | `parity/dom/geometry.json[762]`, `compiled_tailwind.css:L374` | `257, 0, 1572, 40` | `container-name: titlebar` |
| Titlebar left slot | `parity/dom/geometry.json[763]` | `257, 20, 8, 0` | `agy-layout-vars` |
| Center drag / announcement slot (`titlebar-service-announcement-slot`) | `parity/dom/geometry.json[764]`, `main.js:L22140` | `265, 18, 1464, 4` | Drag region |
| `pane-titlebar-toolbar` | `parity/dom/geometry.json[765]`, `main.js:L22127`, `live.css:L4928` | `1729, 6, 100, 28` | Right-aligned toolbar |
| `titlebar-more-actions` | `parity/dom/geometry.json[767]`, `live_dom.json` | `1729, 6, 28, 28` | Opens header more menu (`1577, 38, 180, 37`, `diffs/13_header_more_menu.json`); SVG unclipped from `main.js` |
| `Hotbox` button | `parity/dom/geometry.json[772]` | `1761, 6, 28, 28` | Icon button in toolbar |
| Top-left chrome cluster | `parity/dom/geometry.json[894]` | `0, 0, 159.6, 40` | `absolute left-0 top-0 z-50` |
| `Antigravity` brand label / logo menu | `parity/dom/geometry.json[897]`, `main.js:L23559` | `16, 10, 73.6, 20` | Opens App Logo Menu + Zoom Submenu |
| `sidebar-toggle` | `parity/dom/geometry.json[899]`, `controls.json[83]` | `99.6, 6, 28, 28` | Coordinated with `@ui-shell` (`event_id=1008`); SVG unclipped from `main.js` |
| `sidebar-search-button` | `parity/dom/geometry.json[904]`, `controls.json[84]` | `131.6, 6, 28, 28` | Coordinated with `@ui-shell` (`event_id=1009`); SVG unclipped from `main.js` |
| Top-right chrome cluster | `parity/dom/geometry.json[909]` | `1793, 0, 36, 40` | `absolute right-0 z-50` |
| `toggle-aux-sidebar` | `parity/dom/geometry.json[911]` | `1793, 6, 28, 28` | Coordinated with `@ui-shell` (`event_id=1010`); SVG unclipped from `main.js` |
| `custom-window-controls` portal | `main.js:L19240-19247`, `customWindowControls.js` | `1733, 0, 96, 40` (derived for `1829x983`) | `fixed top-0 right-0 z-index: 9000`, 3x `28x28` buttons, `gap: 2px`, `pr: 8px`, 13x13 SVG glyphs copied verbatim; hover close `#c42b1c` (`compiled_tailwind.css:L157`) |
| `window-controls-reserve` / `legacy-window-controls-reserve` | `main.js:L23591`, `live.css:L4915-4916` | `0, 0, 96, 40` | macOS traffic lights reserve (`width: 96`) |
| Overlays above chrome | `main.js:L6016`, `L6136`, `L19243` | `z-50` < `z-[8000]` < `z-index: 9000` | Chrome clusters `50`, context menus `8000`, `custom-window-controls` `9000` |

## 2. Checklist Status Summary

### Surface: Workbench Window Chrome & Traffic Lights (`shell-chrome-0001..shell-chrome-0072`)

- **Closed (`PARITY` implemented in `web/ui/chrome/` and `src/uikit/chrome/`) - 60 rows**:
  - `shell-chrome-0001..0013`: All 13 preload IPC channels (`app:relaunch`, `window:close`, `window:close-context-menu`, `window:is-maximized`, `window:maximize`, `window:minimize`, `window:reset-zoom`, `window:set-title-bar-overlay`, `window:show-context-menu`, `window:toggle-devtools`, `window:unmaximize`, `window:zoom-in`, `window:zoom-out`) implemented in `chrome_controller.js` (`createChromeIpcBridge`) and indexed in `csg_uikit_chrome.c` (`k_chrome_ipc_channels`).
  - `shell-chrome-0014..0026`: Main-side typed validation and handler contracts mirrored in `createChromeIpcBridge` (`chrome_controller.js`) matching `ipcHandlers.js:L487-631`.
  - `shell-chrome-0027..0031`: Application menu items (`Zoom In`, `New Window`, `Docs`, `Connect to WSL`, `Reopen Locally`) exposed in App Logo Menu matching `menu.js:L212-343`.
  - `shell-chrome-0032..0056`: All UI anchors (`app-logo-menu-zoom-submenu`, `app-logo-menu-zoom-trigger`, `context-menu-popup`, `context-menu-submenu-popup`, `custom-window-controls`, `detached-window-spacer`, `legacy-window-controls-reserve`, `link-context-menu-default-hint`, `media-modal-zoom-*`, `media-zoom-*`, `pane-titlebar-toolbar`, `title-bar-copy-link-menu-item`, `titlebar-cloud-icon`, `titlebar-custom-controls-divider`, `titlebar-service-announcement-slot`, `toolbar-zoom-*`).
  - `shell-chrome-0066..0072`: `window-control-close`, `window-control-maximize`, `window-control-minimize`, `window-controls-reserve`, `windowState.js` (`csg_window_state_resolve` + `csg_window_state_cascade`), `customWindowControls.js`, and `hubZoom.js` (`csg_hub_zoom_step`).

- **DOM anchors implemented, native OS host integration stays `DESIGN` - 9 rows**:
  - `shell-chrome-0057..0065` (`url-security-chrome-import*`): All 9 `data-testid` DOM anchors are present in `web/ui/chrome/index.html` and `src/uikit/chrome/csg_uikit_chrome.c`, while native OS Chrome SQLite/Keychain/DPAPI cookie decryption (`chromeCookie*.js`) requires host OS integration outside browser/WASM (`DESIGN`).
  - Also noted as `DESIGN` in pure browser/WASM mode: native OS frameless window resize edge hit-testing and native macOS AppKit traffic-light rendering (the 96px reserve box is `PARITY`).

### Multi-Monitor & Machine Switcher Rows (`shell-grid-0016..0028`, `ui-shell-0001..0002`)

- **Closed (`PARITY` bridge + state + rebalance logic)**:
  - `shell-grid-0016`: `window.agyMultiMonitorBridge` (`preload.js:L2454-2486`) implemented in `chrome_controller.js` (`createMultiMonitorBridge`).
  - `shell-grid-0017..0028`: All 12 `agy-multimonitor:*` channels (`apply-panes`, `get-state`, `move`, `pin`, `rebalance`, `report-activity`, `report-panes`, `resnap`, `set-enabled`, `state`, `swap`, `update-config`) implemented in JS and indexed in `csg_uikit_chrome.c`, with C11 zero-alloc `csg_multimonitor_rebalance()`.
  - `ui-shell-0001..0002`: `ssh-machine-switcher-status` and `ssh-machine-switcher-this-computer` DOM anchors (`main.js:L29956-29957`) implemented in `index.html`, `chrome_controller.js`, and `csg_uikit_chrome.c`.
- **Stays `DESIGN`**:
  - Physical OS multi-display `BrowserWindow.setBounds` snapping (`multiMonitor.js` was loaded from an external path outside `parity/reverse/asar/dist/`) and live SSH remote server process stop/restart.
