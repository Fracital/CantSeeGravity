#include "uikit/chrome/csg_uikit_chrome.h"

#include <math.h>
#include <string.h>

/*
 * Static-const C11 workbench chrome descriptor.
 * 1:1 mechanical identity with web/ui/chrome/index.html + chrome.css +
 * chrome_controller.js at 1829x983, grounded in parity/dom/geometry.json,
 * parity/css/custom_properties.json, and parity/reverse/bundles/main.js.
 * Zero heap allocation, zero idle timers, static const data only.
 */

static const csg_uikit_node_t k_chrome_nodes[] = {
	{ CSG_CHROME_NODE_ROOT, 0, "div", "csg-chrome-root",
	  "", "", 0.0f, 0.0f, 1829.0f, 983.0f, 0, 0 },
	{ CSG_CHROME_NODE_AGY_SHELL, CSG_CHROME_NODE_ROOT, "div", "agy-shell",
	  "agy-shell", "", 0.0f, 0.0f, 1829.0f, 983.0f,
	  CSG_CHROME_EV_CONTEXT_MENU_OPEN, CSG_CHROME_EVMASK_CLICK },
	{ CSG_CHROME_NODE_AGY_INSET_SHELL, CSG_CHROME_NODE_AGY_SHELL, "div", "agy-inset-shell",
	  "agy-inset-shell", "", 0.0f, 0.0f, 1829.0f, 983.0f, 0, 0 },
	{ CSG_CHROME_NODE_TOP_LEFT_CLUSTER, CSG_CHROME_NODE_AGY_INSET_SHELL, "div", "top-left-cluster",
	  "chrome-top-left-cluster", "", 0.0f, 0.0f, 162.88f, 40.0f, 0, 0 },
	{ CSG_CHROME_NODE_WIN_CONTROLS_RESERVE, CSG_CHROME_NODE_TOP_LEFT_CLUSTER, "div",
	  "window-controls-reserve", "", "", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_CHROME_NODE_LEGACY_RESERVE, CSG_CHROME_NODE_TOP_LEFT_CLUSTER, "div",
	  "legacy-window-controls-reserve", "", "", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_CHROME_NODE_BRAND_TRIGGER, CSG_CHROME_NODE_TOP_LEFT_CLUSTER, "button",
	  "app-logo-menu-trigger", "chrome-brand-trigger", "Antigravity",
	  8.0f, 6.0f, 90.88f, 28.0f, CSG_CHROME_EV_APP_LOGO_MENU, CSG_CHROME_EVMASK_CLICK },
	{ CSG_CHROME_NODE_BTN_SIDEBAR_TOGGLE, CSG_CHROME_NODE_TOP_LEFT_CLUSTER, "button",
	  "sidebar-toggle", "agy-button agy-button-icon-lg", "",
	  102.88f, 6.0f, 28.0f, 28.0f, CSG_CHROME_EV_TOGGLE_SIDEBAR, CSG_CHROME_EVMASK_CLICK },
	{ CSG_CHROME_NODE_BTN_SEARCH, CSG_CHROME_NODE_TOP_LEFT_CLUSTER, "button",
	  "sidebar-search-button", "agy-button agy-button-icon-lg", "",
	  134.88f, 6.0f, 28.0f, 28.0f, CSG_CHROME_EV_OPEN_SEARCH, CSG_CHROME_EVMASK_CLICK },
	{ CSG_CHROME_NODE_SIDEBAR_SPLIT, CSG_CHROME_NODE_AGY_INSET_SHELL, "div", "sidebar-split",
	  "chrome-sidebar-split", "", 0.0f, 0.0f, 1829.0f, 983.0f, 0, 0 },
	{ CSG_CHROME_NODE_SIDEBAR_PANE, CSG_CHROME_NODE_SIDEBAR_SPLIT, "aside", "sidebar-pane",
	  "chrome-sidebar-pane", "", 0.0f, 0.0f, 256.0f, 983.0f, 0, 0 },
	{ CSG_CHROME_NODE_SIDEBAR_TOP_SPACER, CSG_CHROME_NODE_SIDEBAR_PANE, "div", "sidebar-top-spacer",
	  "chrome-sidebar-top-spacer", "", 0.0f, 0.0f, 255.0f, 40.0f, 0, 0 },
	{ CSG_CHROME_NODE_SSH_SWITCHER_STATUS, CSG_CHROME_NODE_SIDEBAR_PANE, "div",
	  "ssh-machine-switcher-status", "", "Local Machine",
	  12.0f, 48.0f, 231.0f, 24.8f, 0, 0 },
	{ CSG_CHROME_NODE_SSH_SWITCHER_LOCAL_BTN, CSG_CHROME_NODE_SIDEBAR_PANE, "button",
	  "ssh-machine-switcher-this-computer", "chrome-pill-btn", "This Computer",
	  12.0f, 80.8f, 231.0f, 26.0f, CSG_CHROME_EV_SSH_SWITCH_LOCAL, CSG_CHROME_EVMASK_CLICK },
	{ CSG_CHROME_NODE_MAIN_SHEET, CSG_CHROME_NODE_SIDEBAR_SPLIT, "div", "main-sheet",
	  "chrome-main-sheet", "", 256.0f, 0.0f, 1573.0f, 983.0f, 0, 0 },
	{ CSG_CHROME_NODE_TITLEBAR_WRAP, CSG_CHROME_NODE_MAIN_SHEET, "div", "titlebar-wrap",
	  "chrome-titlebar-wrap", "", 256.0f, 0.0f, 1573.0f, 40.0f, 0, 0 },
	{ CSG_CHROME_NODE_TITLEBAR_CONTAINER, CSG_CHROME_NODE_TITLEBAR_WRAP, "div", "pane-titlebar",
	  "chrome-titlebar", "", 256.0f, 0.0f, 1573.0f, 40.0f, 0, 0 },
	{ CSG_CHROME_NODE_TITLEBAR_LEFT, CSG_CHROME_NODE_TITLEBAR_CONTAINER, "div", "titlebar-left-slot",
	  "chrome-titlebar-left agy-layout-vars", "", 256.0f, 12.0f, 24.0f, 16.0f, 0, 0 },
	{ CSG_CHROME_NODE_CLOUD_ICON, CSG_CHROME_NODE_TITLEBAR_LEFT, "span", "titlebar-cloud-icon",
	  "", "", 264.0f, 12.0f, 16.0f, 16.0f, 0, 0 },
	{ CSG_CHROME_NODE_ANNOUNCEMENT_SLOT, CSG_CHROME_NODE_TITLEBAR_CONTAINER, "div",
	  "titlebar-service-announcement-slot", "", "", 280.0f, 18.0f, 1336.0f, 4.0f, 0, 0 },
	{ CSG_CHROME_NODE_PANE_TOOLBAR, CSG_CHROME_NODE_TITLEBAR_CONTAINER, "div",
	  "pane-titlebar-toolbar", "agy-layout-vars", "", 1616.0f, 6.0f, 213.0f, 28.0f, 0, 0 },
	{ CSG_CHROME_NODE_BTN_MORE_ACTIONS, CSG_CHROME_NODE_PANE_TOOLBAR, "button",
	  "titlebar-more-actions", "agy-button agy-button-icon-lg", "",
	  1616.0f, 6.0f, 28.0f, 28.0f, CSG_CHROME_EV_MORE_ACTIONS, CSG_CHROME_EVMASK_CLICK },
	{ CSG_CHROME_NODE_BTN_HOTBOX, CSG_CHROME_NODE_PANE_TOOLBAR, "button",
	  "titlebar-extension-shortcut", "agy-button agy-button-icon-lg", "",
	  1648.0f, 6.0f, 28.0f, 28.0f, 0, 0 },
	{ CSG_CHROME_NODE_CUSTOM_CONTROLS_DIVIDER, CSG_CHROME_NODE_PANE_TOOLBAR, "span",
	  "titlebar-custom-controls-divider", "", "", 1680.0f, 12.0f, 1.0f, 16.0f, 0, 0 },
	{ CSG_CHROME_NODE_MM_STATE_READOUT, CSG_CHROME_NODE_MAIN_SHEET, "div",
	  "mm-state-readout", "chrome-status-log", "", 682.25f, 146.78f, 335.25f, 64.17f, 0, 0 },
	{ CSG_CHROME_NODE_MM_TOGGLE_BTN, CSG_CHROME_NODE_MAIN_SHEET, "button",
	  "mm-toggle-btn", "chrome-pill-btn", "Toggle Multi-Monitor",
	  682.25f, 220.95f, 143.69f, 26.0f, CSG_CHROME_EV_MM_TOGGLE_ENABLED, CSG_CHROME_EVMASK_CLICK },
	{ CSG_CHROME_NODE_MM_SWAP_BTN, CSG_CHROME_NODE_MAIN_SHEET, "button",
	  "mm-swap-btn", "chrome-pill-btn", "Swap Monitors",
	  833.94f, 220.95f, 110.09f, 26.0f, CSG_CHROME_EV_MM_SWAP_MONITORS, CSG_CHROME_EVMASK_CLICK },
	{ CSG_CHROME_NODE_MM_RESNAP_BTN, CSG_CHROME_NODE_MAIN_SHEET, "button",
	  "mm-resnap-btn", "chrome-pill-btn", "Resnap Windows",
	  682.25f, 254.95f, 123.39f, 26.0f, CSG_CHROME_EV_MM_RESNAP, CSG_CHROME_EVMASK_CLICK },
	{ CSG_CHROME_NODE_MM_REBALANCE_BTN, CSG_CHROME_NODE_MAIN_SHEET, "button",
	  "mm-rebalance-btn", "chrome-pill-btn", "Rebalance Now",
	  813.64f, 254.95f, 114.38f, 26.0f, CSG_CHROME_EV_MM_REBALANCE, CSG_CHROME_EVMASK_CLICK },
	{ CSG_CHROME_NODE_MEDIA_ZOOM_CONTROLS, CSG_CHROME_NODE_MAIN_SHEET, "div",
	  "media-zoom-controls", "", "", 1067.5f, 129.98f, 120.09f, 38.0f, 0, 0 },
	{ CSG_CHROME_NODE_MEDIA_ZOOM_OUT, CSG_CHROME_NODE_MEDIA_ZOOM_CONTROLS, "button",
	  "media-zoom-out", "agy-button agy-button-icon-lg", "-",
	  1072.5f, 134.98f, 28.0f, 28.0f, 0, 0 },
	{ CSG_CHROME_NODE_MEDIA_ZOOM_RESET, CSG_CHROME_NODE_MEDIA_ZOOM_CONTROLS, "button",
	  "media-zoom-reset", "agy-button", "", 1102.5f, 134.98f, 50.09f, 28.0f, 0, 0 },
	{ CSG_CHROME_NODE_MEDIA_ZOOM_PERCENT, CSG_CHROME_NODE_MEDIA_ZOOM_RESET, "span",
	  "media-zoom-percent", "", "100%", 1110.5f, 141.48f, 34.09f, 15.0f, 0, 0 },
	{ CSG_CHROME_NODE_MEDIA_ZOOM_IN, CSG_CHROME_NODE_MEDIA_ZOOM_CONTROLS, "button",
	  "media-zoom-in", "agy-button agy-button-icon-lg", "+",
	  1154.59f, 134.98f, 28.0f, 28.0f, 0, 0 },
	{ CSG_CHROME_NODE_MODAL_ZOOM_CONTROLS, CSG_CHROME_NODE_MAIN_SHEET, "div",
	  "media-modal-zoom-controls", "", "", 1195.59f, 129.98f, 120.09f, 38.0f, 0, 0 },
	{ CSG_CHROME_NODE_MODAL_ZOOM_OUT, CSG_CHROME_NODE_MODAL_ZOOM_CONTROLS, "button",
	  "media-modal-zoom-out", "agy-button agy-button-icon-lg", "-",
	  1200.59f, 134.98f, 28.0f, 28.0f, 0, 0 },
	{ CSG_CHROME_NODE_MODAL_ZOOM_RESET, CSG_CHROME_NODE_MODAL_ZOOM_CONTROLS, "button",
	  "media-modal-zoom-reset", "agy-button", "100%",
	  1230.59f, 134.98f, 50.09f, 28.0f, 0, 0 },
	{ CSG_CHROME_NODE_MODAL_ZOOM_IN, CSG_CHROME_NODE_MODAL_ZOOM_CONTROLS, "button",
	  "media-modal-zoom-in", "agy-button agy-button-icon-lg", "+",
	  1282.69f, 134.98f, 28.0f, 28.0f, 0, 0 },
	{ CSG_CHROME_NODE_TOOLBAR_ZOOM_GROUP, CSG_CHROME_NODE_MAIN_SHEET, "div",
	  "toolbar-zoom-group", "zoom-controls-group", "", 1067.5f, 175.98f, 130.0f, 34.0f, 0, 0 },
	{ CSG_CHROME_NODE_TOOLBAR_ZOOM_OUT, CSG_CHROME_NODE_TOOLBAR_ZOOM_GROUP, "button",
	  "toolbar-zoom-out", "agy-button agy-button-icon-lg", "-",
	  1074.5f, 178.98f, 28.0f, 28.0f, 0, 0 },
	{ CSG_CHROME_NODE_TOOLBAR_ZOOM_LEVEL, CSG_CHROME_NODE_TOOLBAR_ZOOM_GROUP, "input",
	  "toolbar-zoom-level", "zoom-input-field", "", 1106.5f, 184.98f, 52.0f, 16.0f, 0, 0 },
	{ CSG_CHROME_NODE_TOOLBAR_ZOOM_IN, CSG_CHROME_NODE_TOOLBAR_ZOOM_GROUP, "button",
	  "toolbar-zoom-in", "agy-button agy-button-icon-lg", "+",
	  1162.5f, 178.98f, 28.0f, 28.0f, 0, 0 },
	{ CSG_CHROME_NODE_URL_CHROME_IMPORT, CSG_CHROME_NODE_MAIN_SHEET, "div",
	  "url-security-chrome-import", "", "", 1452.75f, 146.78f, 335.25f, 84.0f, 0, 0 },
	{ CSG_CHROME_NODE_URL_CHROME_PROFILE_SEL, CSG_CHROME_NODE_URL_CHROME_IMPORT, "select",
	  "url-security-chrome-profile-select", "chrome-pill-btn", "",
	  1465.75f, 157.78f, 309.25f, 28.0f, 0, 0 },
	{ CSG_CHROME_NODE_URL_CHROME_IMPORT_BTN, CSG_CHROME_NODE_URL_CHROME_IMPORT, "button",
	  "url-security-chrome-import-button", "chrome-pill-btn", "Import Chrome Cookies",
	  1465.75f, 193.78f, 309.25f, 26.0f, 0, 0 },
	{ CSG_CHROME_NODE_URL_CHROME_LOADING, CSG_CHROME_NODE_URL_CHROME_IMPORT, "span",
	  "url-security-chrome-import-loading", "", "Loading profiles...", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_CHROME_NODE_URL_CHROME_EXCLUDED, CSG_CHROME_NODE_URL_CHROME_IMPORT, "span",
	  "url-security-chrome-import-excluded", "", "Excluded domain", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_CHROME_NODE_URL_CHROME_SUCCESS, CSG_CHROME_NODE_URL_CHROME_IMPORT, "span",
	  "url-security-chrome-import-success", "", "Import succeeded", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_CHROME_NODE_URL_CHROME_REMOTE_DBG, CSG_CHROME_NODE_URL_CHROME_IMPORT, "span",
	  "url-security-chrome-import-remote-debugging", "", "Remote debugging active",
	  0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_CHROME_NODE_URL_CHROME_COPY_DBG, CSG_CHROME_NODE_URL_CHROME_IMPORT, "button",
	  "url-security-chrome-import-copy-debug-url", "chrome-pill-btn", "Copy debug URL",
	  0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_CHROME_NODE_URL_CHROME_INELIGIBLE, CSG_CHROME_NODE_URL_CHROME_IMPORT, "span",
	  "url-security-chrome-import-profile-ineligible", "", "Profile ineligible",
	  0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_CHROME_NODE_CHROME_LOG, CSG_CHROME_NODE_MAIN_SHEET, "div",
	  "chrome-log", "chrome-status-log", "Ready.", 297.0f, 373.33f, 335.25f, 33.39f, 0, 0 },
	{ CSG_CHROME_NODE_DETACHED_SPACER, CSG_CHROME_NODE_MAIN_SHEET, "div",
	  "detached-window-spacer", "", "", 665.25f, 311.95f, 369.25f, 109.77f, 0, 0 },
	{ CSG_CHROME_NODE_AUX_SIDE_PANEL, CSG_CHROME_NODE_SIDEBAR_SPLIT, "aside",
	  "aux-side-panel", "chrome-aux-panel", "", 1829.0f, 0.0f, 0.0f, 983.0f, 0, 0 },
	{ CSG_CHROME_NODE_TOP_RIGHT_CLUSTER, CSG_CHROME_NODE_AGY_INSET_SHELL, "div",
	  "top-right-cluster", "chrome-top-right-cluster", "", 1695.0f, 0.0f, 36.0f, 40.0f, 0, 0 },
	{ CSG_CHROME_NODE_BTN_AUX_TOGGLE, CSG_CHROME_NODE_TOP_RIGHT_CLUSTER, "button",
	  "toggle-aux-sidebar", "agy-button agy-button-icon-lg", "",
	  1695.0f, 6.0f, 28.0f, 28.0f, CSG_CHROME_EV_TOGGLE_AUX_PANEL, CSG_CHROME_EVMASK_CLICK },
	{ CSG_CHROME_NODE_APP_LOGO_MENU, CSG_CHROME_NODE_ROOT, "div",
	  "app-logo-menu", "agy-overlay", "", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_CHROME_NODE_APP_MENU_RELAUNCH, CSG_CHROME_NODE_APP_LOGO_MENU, "button",
	  "app-menu-relaunch", "agy-menu-item", "New Window",
	  0.0f, 0.0f, 0.0f, 0.0f, CSG_CHROME_EV_RELAUNCH_APP, CSG_CHROME_EVMASK_CLICK },
	{ CSG_CHROME_NODE_APP_LOGO_ZOOM_TRIGGER, CSG_CHROME_NODE_APP_LOGO_MENU, "button",
	  "app-logo-menu-zoom-trigger", "agy-menu-item", "Zoom", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_CHROME_NODE_APP_MENU_DEVTOOLS, CSG_CHROME_NODE_APP_LOGO_MENU, "button",
	  "app-menu-devtools", "agy-menu-item", "Toggle Developer Tools",
	  0.0f, 0.0f, 0.0f, 0.0f, CSG_CHROME_EV_TOGGLE_DEVTOOLS, CSG_CHROME_EVMASK_CLICK },
	{ CSG_CHROME_NODE_APP_LOGO_ZOOM_SUBMENU, CSG_CHROME_NODE_ROOT, "div",
	  "app-logo-menu-zoom-submenu", "agy-overlay", "", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_CHROME_NODE_APP_MENU_ZOOM_IN, CSG_CHROME_NODE_APP_LOGO_ZOOM_SUBMENU, "button",
	  "app-menu-zoom-in", "agy-menu-item", "Zoom In",
	  0.0f, 0.0f, 0.0f, 0.0f, CSG_CHROME_EV_ZOOM_IN, CSG_CHROME_EVMASK_CLICK },
	{ CSG_CHROME_NODE_APP_MENU_ZOOM_OUT, CSG_CHROME_NODE_APP_LOGO_ZOOM_SUBMENU, "button",
	  "app-menu-zoom-out", "agy-menu-item", "Zoom Out",
	  0.0f, 0.0f, 0.0f, 0.0f, CSG_CHROME_EV_ZOOM_OUT, CSG_CHROME_EVMASK_CLICK },
	{ CSG_CHROME_NODE_APP_MENU_ZOOM_RESET, CSG_CHROME_NODE_APP_LOGO_ZOOM_SUBMENU, "button",
	  "app-menu-zoom-reset", "agy-menu-item", "Actual Size",
	  0.0f, 0.0f, 0.0f, 0.0f, CSG_CHROME_EV_ZOOM_RESET, CSG_CHROME_EVMASK_CLICK },
	{ CSG_CHROME_NODE_TITLEBAR_MORE_MENU, CSG_CHROME_NODE_ROOT, "div",
	  "titlebar-more-menu", "agy-overlay", "", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_CHROME_NODE_COPY_LINK_ITEM, CSG_CHROME_NODE_TITLEBAR_MORE_MENU, "button",
	  "title-bar-copy-link-menu-item", "agy-menu-item", "Copy Link",
	  0.0f, 0.0f, 0.0f, 0.0f, CSG_CHROME_EV_COPY_TITLEBAR_LINK, CSG_CHROME_EVMASK_CLICK },
	{ CSG_CHROME_NODE_CONTEXT_MENU_POPUP, CSG_CHROME_NODE_ROOT, "div",
	  "context-menu-popup", "agy-overlay", "", 0.0f, 0.0f, 0.0f, 0.0f,
	  CSG_CHROME_EV_CONTEXT_MENU_CLOSE, CSG_CHROME_EVMASK_CLICK },
	{ CSG_CHROME_NODE_CONTEXT_SUBMENU_TRIGGER, CSG_CHROME_NODE_CONTEXT_MENU_POPUP, "button",
	  "context-menu-submenu-trigger", "agy-menu-item", "Window Actions",
	  0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_CHROME_NODE_LINK_DEFAULT_HINT, CSG_CHROME_NODE_CONTEXT_MENU_POPUP, "span",
	  "link-context-menu-default-hint", "", "Open link in default browser",
	  0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_CHROME_NODE_CONTEXT_MENU_SUBMENU, CSG_CHROME_NODE_ROOT, "div",
	  "context-menu-submenu-popup", "agy-overlay", "", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_CHROME_NODE_CUSTOM_WIN_CONTROLS, CSG_CHROME_NODE_ROOT, "div",
	  "custom-window-controls", "", "", 1733.0f, 0.0f, 96.0f, 40.0f, 0, 0 },
	{ CSG_CHROME_NODE_BTN_WIN_MINIMIZE, CSG_CHROME_NODE_CUSTOM_WIN_CONTROLS, "button",
	  "window-control-minimize", "window-control-btn", "",
	  1733.0f, 6.0f, 28.0f, 28.0f, CSG_CHROME_EV_WINDOW_MINIMIZE, CSG_CHROME_EVMASK_CLICK },
	{ CSG_CHROME_NODE_BTN_WIN_MAXIMIZE, CSG_CHROME_NODE_CUSTOM_WIN_CONTROLS, "button",
	  "window-control-maximize", "window-control-btn", "",
	  1763.0f, 6.0f, 28.0f, 28.0f, CSG_CHROME_EV_WINDOW_MAXIMIZE, CSG_CHROME_EVMASK_CLICK },
	{ CSG_CHROME_NODE_BTN_WIN_CLOSE, CSG_CHROME_NODE_CUSTOM_WIN_CONTROLS, "button",
	  "window-control-close", "", "",
	  1793.0f, 6.0f, 28.0f, 28.0f, CSG_CHROME_EV_WINDOW_CLOSE, CSG_CHROME_EVMASK_CLICK },
	/* Drop-in SSR helper nodes from tabstrip_wincontrols.mjs and threads_ribbon.mjs */
	{ CSG_CHROME_NODE_NAV_BACK_BTN, CSG_CHROME_NODE_TOP_LEFT_CLUSTER, "button",
	  "nav-back-button", "", "", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_CHROME_NODE_HEADER_NAV_BACK, CSG_CHROME_NODE_TOP_LEFT_CLUSTER, "button",
	  "header-nav-back", "", "", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_CHROME_NODE_NAV_FORWARD_BTN, CSG_CHROME_NODE_TOP_LEFT_CLUSTER, "button",
	  "nav-forward-button", "", "", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_CHROME_NODE_HEADER_NAV_FORWARD, CSG_CHROME_NODE_TOP_LEFT_CLUSTER, "button",
	  "header-nav-forward", "", "", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_CHROME_NODE_TAB_CLOSE_BTN, CSG_CHROME_NODE_ROOT, "button",
	  "close-tab", "agy-tab-close", "", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_CHROME_NODE_FX_BG_HOST, CSG_CHROME_NODE_ROOT, "div",
	  "agy-fx-bg-host", "", "", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_CHROME_NODE_FX_BG_CANVAS, CSG_CHROME_NODE_FX_BG_HOST, "canvas",
	  "agy-fx-bg-canvas", "agy-fx-bg-canvas", "", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_CHROME_NODE_FX_BG_DIM, CSG_CHROME_NODE_FX_BG_HOST, "div",
	  "agy-fx-bg-dim", "", "", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	/* Circular PWA install/download button left of window controls (1703,8,24,24; traffic lights unshifted at 1733) */
	{ CSG_CHROME_NODE_PWA_INSTALL_BTN, CSG_CHROME_NODE_ROOT, "button",
	  "window-control-install", "agy-tabstrip-action agy-tabstrip-install-btn", "",
	  1703.0f, 8.0f, 24.0f, 24.0f, CSG_CHROME_EV_PWA_INSTALL, CSG_CHROME_EVMASK_CLICK },
	{ CSG_CHROME_NODE_PWA_INSTALL_ID, CSG_CHROME_NODE_ROOT, "button",
	  "csg-pwa-install-btn", "agy-tabstrip-action agy-tabstrip-install-btn", "",
	  1703.0f, 8.0f, 24.0f, 24.0f, 0, 0 },
	/* 5th top-right utility icon: Open Editor (main.js open-editor-single, 28x28 rounded-full) */
	{ CSG_CHROME_NODE_OPEN_EDITOR_BTN, CSG_CHROME_NODE_PANE_TOOLBAR, "button",
	  "open-editor-single", "agy-button agy-button-icon-lg", "",
	  0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_CHROME_NODE_OPEN_EDITOR_ID, CSG_CHROME_NODE_PANE_TOOLBAR, "button",
	  "titlebar-open-editor", "agy-button agy-button-icon-lg", "",
	  0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	/* Verbatim parity/dom/live_rip/tabstrip.html side-panel-tab-strip-scroller */
	{ CSG_CHROME_NODE_SIDE_PANEL_SCROLLER, CSG_CHROME_NODE_AUX_SIDE_PANEL, "div",
	  "side-panel-tab-strip-scroller",
	  "flex items-center overflow-x-auto select-none scrollbar-none min-w-0 gap-px py-1", "",
	  0.0f, 0.0f, 0.0f, 0.0f, 0, 0 }
};

/*
 * CSS custom properties aligned 1:1 with parity/css/custom_properties.json,
 * compiled_tailwind.css, live.css, and web/ui/chrome/chrome.css.
 */
static const csg_uikit_token_t k_chrome_tokens[] = {
	{ "--background",                 "#070708" },
	{ "--color-background",           "#070708" },
	{ "--foreground",                 "#FFFFFF" },
	{ "--primary",                    "#2F71E3" },
	{ "--primary-foreground",         "#FFFFFF" },
	{ "--secondary",                  "rgb(255 255 255 / 0.075)" },
	{ "--secondary-foreground",       "#BCBDC6" },
	{ "--muted",                      "rgb(255 255 255 / 0.042)" },
	{ "--muted-foreground",           "#87888F" },
	{ "--border",                     "rgb(255 255 255 / 0.06)" },
	{ "--card",                       "#131317" },
	{ "--card-border",                "rgb(255 255 255 / 0.08)" },
	{ "--sidebar",                    "#111114" },
	{ "--shell",                      "#111114" },
	{ "--color-window-close",         "#c42b1c" },
	{ "--ease-expo-out",              "cubic-bezier(0.16, 1, 0.3, 1)" },
	{ "--ease-cubic-out",             "cubic-bezier(0.23, 1, 0.32, 1)" },
	{ "--titlebar-row-height",        "40px" },
	{ "--titlebar-row-top-padding",   "0px" },
	{ "--right-cluster-width",        "44px" },
	{ "--static-cluster-width",       "168px" },
	{ "--agy-tabstrip-h",             "36px" },
	{ "--agy-tabstrip-border",        "rgba(255, 255, 255, 0.16)" },
	{ "--agy-tabstrip-surface-hover", "rgba(255, 255, 255, 0.14)" },
	{ "--agy-tabstrip-fg",            "var(--agy-theme-fg, #f3f4f6)" }
};

static const csg_uikit_event_binding_t k_chrome_events[] = {
	{ CSG_CHROME_EV_WINDOW_MINIMIZE,    "click",       "chrome.window.minimize" },
	{ CSG_CHROME_EV_WINDOW_MAXIMIZE,    "click",       "chrome.window.maximize_toggle" },
	{ CSG_CHROME_EV_WINDOW_CLOSE,       "click",       "chrome.window.close" },
	{ CSG_CHROME_EV_APP_LOGO_MENU,      "click",       "chrome.app_logo_menu" },
	{ CSG_CHROME_EV_ZOOM_IN,            "click",       "chrome.zoom.in" },
	{ CSG_CHROME_EV_ZOOM_OUT,           "click",       "chrome.zoom.out" },
	{ CSG_CHROME_EV_ZOOM_RESET,         "click",       "chrome.zoom.reset" },
	{ CSG_CHROME_EV_TOGGLE_DEVTOOLS,    "click",       "chrome.window.toggle_devtools" },
	{ CSG_CHROME_EV_RELAUNCH_APP,       "click",       "chrome.app.relaunch" },
	{ CSG_CHROME_EV_CONTEXT_MENU_OPEN,  "contextmenu", "chrome.context_menu.open" },
	{ CSG_CHROME_EV_CONTEXT_MENU_CLOSE, "keydown",     "chrome.context_menu.close" },
	{ CSG_CHROME_EV_COPY_TITLEBAR_LINK, "click",       "chrome.titlebar.copy_link" },
	{ CSG_CHROME_EV_MM_TOGGLE_ENABLED,  "click",       "chrome.multimonitor.toggle" },
	{ CSG_CHROME_EV_MM_SWAP_MONITORS,   "click",       "chrome.multimonitor.swap" },
	{ CSG_CHROME_EV_MM_RESNAP,          "click",       "chrome.multimonitor.resnap" },
	{ CSG_CHROME_EV_MM_REBALANCE,       "click",       "chrome.multimonitor.rebalance" },
	{ CSG_CHROME_EV_SSH_SWITCH_LOCAL,   "click",       "chrome.ssh.switch_local" },
	{ CSG_CHROME_EV_PWA_INSTALL,        "click",       "chrome.pwa.install" },
	{ CSG_CHROME_EV_TOGGLE_SIDEBAR,     "click",       "shell.toggle_sidebar" },
	{ CSG_CHROME_EV_OPEN_SEARCH,        "click",       "shell.open_search" },
	{ CSG_CHROME_EV_TOGGLE_AUX_PANEL,   "click",       "shell.toggle_aux_panel" },
	{ CSG_CHROME_EV_MORE_ACTIONS,       "click",       "shell.more_actions" }
};

/*
 * Static-const IPC channel table covering all 13 shell-chrome IPC channels
 * (shell-chrome-0001..0026) and all 12 agy-multimonitor IPC channels
 * (shell-grid-0017..0028).
 */
static const csg_chrome_ipc_channel_t k_chrome_ipc_channels[] = {
	{ "app:relaunch",                    "invoke", "shell-chrome-0001", "preload.js:L181" },
	{ "window:close",                    "invoke", "shell-chrome-0002", "preload.js:L169" },
	{ "window:close-context-menu",       "invoke", "shell-chrome-0003", "preload.js:L204" },
	{ "window:is-maximized",             "invoke", "shell-chrome-0004", "preload.js:L159" },
	{ "window:maximize",                 "invoke", "shell-chrome-0005", "preload.js:L86"  },
	{ "window:minimize",                 "invoke", "shell-chrome-0006", "preload.js:L156" },
	{ "window:reset-zoom",               "invoke", "shell-chrome-0007", "preload.js:L178" },
	{ "window:set-title-bar-overlay",    "invoke", "shell-chrome-0008", "preload.js:L155" },
	{ "window:show-context-menu",        "invoke", "shell-chrome-0009", "preload.js:L203" },
	{ "window:toggle-devtools",          "invoke", "shell-chrome-0010", "preload.js:L170" },
	{ "window:unmaximize",               "invoke", "shell-chrome-0011", "preload.js:L158" },
	{ "window:zoom-in",                  "invoke", "shell-chrome-0012", "preload.js:L172" },
	{ "window:zoom-out",                 "invoke", "shell-chrome-0013", "preload.js:L175" },
	{ "agy-multimonitor:apply-panes",    "push",   "shell-grid-0017",   "preload.js:L2480" },
	{ "agy-multimonitor:get-state",      "invoke", "shell-grid-0018",   "preload.js:L2455" },
	{ "agy-multimonitor:move",           "invoke", "shell-grid-0019",   "preload.js:L2463" },
	{ "agy-multimonitor:pin",            "invoke", "shell-grid-0020",   "preload.js:L2462" },
	{ "agy-multimonitor:rebalance",      "invoke", "shell-grid-0021",   "preload.js:L2464" },
	{ "agy-multimonitor:report-activity","invoke", "shell-grid-0022",   "preload.js:L2460" },
	{ "agy-multimonitor:report-panes",   "invoke", "shell-grid-0023",   "preload.js:L2461" },
	{ "agy-multimonitor:resnap",         "invoke", "shell-grid-0024",   "preload.js:L2459" },
	{ "agy-multimonitor:set-enabled",    "invoke", "shell-grid-0025",   "preload.js:L2456" },
	{ "agy-multimonitor:state",          "push",   "shell-grid-0026",   "preload.js:L2470" },
	{ "agy-multimonitor:swap",           "invoke", "shell-grid-0027",   "preload.js:L2458" },
	{ "agy-multimonitor:update-config",  "invoke", "shell-grid-0028",   "preload.js:L2457" }
};

static const csg_uikit_surface_t k_chrome_surface = {
	"chrome",
	k_chrome_nodes,
	sizeof(k_chrome_nodes) / sizeof(k_chrome_nodes[0]),
	k_chrome_tokens,
	sizeof(k_chrome_tokens) / sizeof(k_chrome_tokens[0]),
	k_chrome_events,
	sizeof(k_chrome_events) / sizeof(k_chrome_events[0])
};

const csg_uikit_surface_t *csg_uikit_chrome_surface(void) {
	return &k_chrome_surface;
}

const csg_uikit_node_t *csg_uikit_chrome_find_node(uint16_t id) {
	for (size_t i = 0; i < k_chrome_surface.node_count; i++) {
		if (k_chrome_nodes[i].id == id) {
			return &k_chrome_nodes[i];
		}
	}
	return NULL;
}

const char *csg_uikit_chrome_find_token(const char *css_var) {
	if (!css_var) return NULL;
	for (size_t i = 0; i < k_chrome_surface.token_count; i++) {
		if (strcmp(k_chrome_tokens[i].css_var, css_var) == 0) {
			return k_chrome_tokens[i].value;
		}
	}
	return NULL;
}

const csg_chrome_ipc_channel_t *csg_uikit_chrome_ipc_table(size_t *out_count) {
	if (out_count) {
		*out_count = sizeof(k_chrome_ipc_channels) / sizeof(k_chrome_ipc_channels[0]);
	}
	return k_chrome_ipc_channels;
}

static int32_t clamp_i32(int32_t v, int32_t lo, int32_t hi) {
	if (v < lo) return lo;
	if (v > hi) return hi;
	return v;
}

static int32_t clamp_dim(int32_t val, int32_t min_v, int32_t max_avail) {
	int32_t out = val < min_v ? min_v : val;
	if (max_avail >= min_v && out > max_avail) {
		out = max_avail;
	}
	return out;
}

/* Matches parity/reverse/asar/dist/windowState.js:resolveWindowStateForDisplays */
csg_window_state_t csg_window_state_resolve(
	csg_window_state_t state,
	const csg_window_rect_t *displays,
	size_t display_count) {
	if (state.width < CSG_WIN_MIN_W) state.width = CSG_WIN_DEFAULT_W;
	if (state.height < CSG_WIN_MIN_H) state.height = CSG_WIN_DEFAULT_H;
	if (!displays || display_count == 0) {
		return state;
	}

	const csg_window_rect_t *fallback = &displays[0];
	if (!state.has_coords) {
		state.width = clamp_dim(state.width, CSG_WIN_MIN_W, fallback->width);
		state.height = clamp_dim(state.height, CSG_WIN_MIN_H, fallback->height);
		return state;
	}

	const csg_window_rect_t *best = NULL;
	int64_t best_area = 0;
	for (size_t i = 0; i < display_count; i++) {
		const csg_window_rect_t *a = &displays[i];
		if (a->width <= 0 || a->height <= 0) continue;
		int32_t x0 = state.x > a->x ? state.x : a->x;
		int32_t y0 = state.y > a->y ? state.y : a->y;
		int32_t x1 = (state.x + state.width) < (a->x + a->width)
			? (state.x + state.width) : (a->x + a->width);
		int32_t y1 = (state.y + state.height) < (a->y + a->height)
			? (state.y + state.height) : (a->y + a->height);
		int32_t ow = x1 - x0;
		int32_t oh = y1 - y0;
		if (ow >= CSG_WIN_MIN_VISIBLE_PX && oh >= CSG_WIN_MIN_VISIBLE_PX) {
			int64_t area = (int64_t)ow * (int64_t)oh;
			if (area > best_area) {
				best_area = area;
				best = a;
			}
		}
	}

	if (!best) {
		state.has_coords = false;
		state.x = 0;
		state.y = 0;
		state.width = clamp_dim(state.width, CSG_WIN_MIN_W, fallback->width);
		state.height = clamp_dim(state.height, CSG_WIN_MIN_H, fallback->height);
		return state;
	}

	state.width = clamp_dim(state.width, CSG_WIN_MIN_W, best->width);
	state.height = clamp_dim(state.height, CSG_WIN_MIN_H, best->height);
	int32_t min_x = best->x + CSG_WIN_MIN_VISIBLE_PX - state.width;
	int32_t max_x = best->x + best->width - CSG_WIN_MIN_VISIBLE_PX;
	state.x = clamp_i32(state.x, min_x, max_x);
	int32_t max_y = best->y + best->height - CSG_WIN_MIN_VISIBLE_PX;
	if (max_y < best->y) max_y = best->y;
	state.y = clamp_i32(state.y, best->y, max_y);
	return state;
}

/* Matches parity/reverse/asar/dist/windowState.js:cascadeWindowState */
csg_window_state_t csg_window_state_cascade(
	csg_window_state_t base,
	const csg_window_rect_t *display_area) {
	csg_window_state_t out = base;
	out.is_maximized = false;
	out.is_fullscreen = false;
	if (!out.has_coords) {
		return out;
	}
	int32_t nx = out.x + CSG_WIN_CASCADE_OFFSET_PX;
	int32_t ny = out.y + CSG_WIN_CASCADE_OFFSET_PX;
	if (display_area && display_area->width > 0 && display_area->height > 0) {
		if (nx + out.width > display_area->x + display_area->width ||
		    ny + out.height > display_area->y + display_area->height) {
			nx = display_area->x + CSG_WIN_CASCADE_OFFSET_PX;
			ny = display_area->y + CSG_WIN_CASCADE_OFFSET_PX;
		}
		int32_t max_x = display_area->x + display_area->width - out.width;
		int32_t max_y = display_area->y + display_area->height - out.height;
		if (max_x < display_area->x) max_x = display_area->x;
		if (max_y < display_area->y) max_y = display_area->y;
		nx = clamp_i32(nx, display_area->x, max_x);
		ny = clamp_i32(ny, display_area->y, max_y);
	}
	out.x = nx;
	out.y = ny;
	return out;
}

/* Matches parity/reverse/asar/dist/hubZoom.js and ipcHandlers.js:L620-629 */
float csg_hub_zoom_step(float current_level, csg_zoom_action_t action, bool clamp_remote) {
	float next = 0.0f;
	if (action == CSG_ZOOM_IN) {
		next = current_level + CSG_HUB_ZOOM_STEP;
	} else if (action == CSG_ZOOM_OUT) {
		next = current_level - CSG_HUB_ZOOM_STEP;
	} else {
		next = 0.0f;
	}
	if (clamp_remote) {
		const float min_lvl = -7.603568f;
		const float max_lvl = 8.827469f;
		if (next < min_lvl) next = min_lvl;
		if (next > max_lvl) next = max_lvl;
	}
	return next;
}

/* Matches agyMultiMonitorBridge rebalanceNow() */
csg_mm_rebalance_result_t csg_multimonitor_rebalance(
	const csg_mm_pin_t *pins,
	size_t pane_count,
	uint8_t *out_sides) {
	csg_mm_rebalance_result_t res = { 0u, 0u };
	if (!pins || pane_count == 0) {
		return res;
	}
	for (size_t i = 0; i < pane_count; i++) {
		if (pins[i] == CSG_MM_PIN_PRIMARY) {
			if (out_sides) out_sides[i] = 0u;
			res.primary_count++;
		} else if (pins[i] == CSG_MM_PIN_SECONDARY) {
			if (out_sides) out_sides[i] = 1u;
			res.secondary_count++;
		}
	}
	for (size_t i = 0; i < pane_count; i++) {
		if (pins[i] != CSG_MM_PIN_NONE) continue;
		if (res.primary_count <= res.secondary_count) {
			if (out_sides) out_sides[i] = 0u;
			res.primary_count++;
		} else {
			if (out_sides) out_sides[i] = 1u;
			res.secondary_count++;
		}
	}
	return res;
}
