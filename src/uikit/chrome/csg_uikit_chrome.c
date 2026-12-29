#include "uikit/chrome/csg_uikit_chrome.h"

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
	  "", "", 0.00f, 0.00f, 1829.00f, 814.39f, 0, 0 },
	{ CSG_CHROME_NODE_AGY_SHELL, CSG_CHROME_NODE_ROOT, "div", "agy-shell",
	  "agy-shell", "", 0.00f, 0.00f, 1829.00f, 814.39f,
	  CSG_CHROME_EV_CONTEXT_MENU_OPEN, CSG_CHROME_EVMASK_CLICK },
	{ CSG_CHROME_NODE_AGY_INSET_SHELL, CSG_CHROME_NODE_AGY_SHELL, "div", "agy-inset-shell",
	  "agy-inset-shell", "", 0.00f, 0.00f, 1829.00f, 814.39f, 0, 0 },
	{ CSG_CHROME_NODE_TOP_LEFT_CLUSTER, CSG_CHROME_NODE_AGY_INSET_SHELL, "div", "top-left-cluster",
	  "chrome-top-left-cluster", "", 0.00f, 0.00f, 96.00f, 814.39f, 0, 0 },
	{ CSG_CHROME_NODE_WIN_CONTROLS_RESERVE, CSG_CHROME_NODE_TOP_LEFT_CLUSTER, "div",
	  "window-controls-reserve", "", "", 0.00f, 0.00f, 96.00f, 18.19f, 0, 0 },
	{ CSG_CHROME_NODE_LEGACY_RESERVE, CSG_CHROME_NODE_TOP_LEFT_CLUSTER, "div",
	  "legacy-window-controls-reserve", "", "", 0.00f, 18.19f, 96.00f, 814.39f, 0, 0 },
	{ CSG_CHROME_NODE_BRAND_TRIGGER, CSG_CHROME_NODE_TOP_LEFT_CLUSTER, "button",
	  "app-logo-menu-trigger", "chrome-brand-trigger", "Darkmatter",
	  0.00f, 832.58f, 78.23f, 21.00f, CSG_CHROME_EV_APP_LOGO_MENU, CSG_CHROME_EVMASK_CLICK },
	{ CSG_CHROME_NODE_BTN_SIDEBAR_TOGGLE, CSG_CHROME_NODE_TOP_LEFT_CLUSTER, "button",
	  "sidebar-toggle", "agy-button agy-button-icon-lg", "",
	  0.00f, 853.58f, 28.00f, 28.00f, CSG_CHROME_EV_TOGGLE_SIDEBAR, CSG_CHROME_EVMASK_CLICK },
	{ CSG_CHROME_NODE_BTN_SEARCH, CSG_CHROME_NODE_TOP_LEFT_CLUSTER, "button",
	  "sidebar-search-button", "agy-button agy-button-icon-lg", "",
	  32.14f, 853.58f, 28.00f, 28.00f, CSG_CHROME_EV_OPEN_SEARCH, CSG_CHROME_EVMASK_CLICK },
	{ CSG_CHROME_NODE_SIDEBAR_SPLIT, CSG_CHROME_NODE_AGY_INSET_SHELL, "div", "sidebar-split",
	  "chrome-sidebar-split", "", 96.00f, 0.00f, 821.09f, 814.39f, 0, 0 },
	{ CSG_CHROME_NODE_SIDEBAR_PANE, CSG_CHROME_NODE_SIDEBAR_SPLIT, "aside", "sidebar-pane",
	  "chrome-sidebar-pane", "", 96.00f, 0.00f, 821.09f, 69.25f, 0, 0 },
	{ CSG_CHROME_NODE_SIDEBAR_TOP_SPACER, CSG_CHROME_NODE_SIDEBAR_PANE, "div", "sidebar-top-spacer",
	  "chrome-sidebar-top-spacer", "", 96.00f, 0.00f, 821.09f, 0.00f, 0, 0 },
	{ CSG_CHROME_NODE_SSH_SWITCHER_STATUS, CSG_CHROME_NODE_SIDEBAR_PANE, "div",
	  "ssh-machine-switcher-status", "", "Local Machine",
	  108.00f, 8.00f, 797.09f, 24.25f, 0, 0 },
	{ CSG_CHROME_NODE_SSH_SWITCHER_LOCAL_BTN, CSG_CHROME_NODE_SIDEBAR_PANE, "button",
	  "ssh-machine-switcher-this-computer", "chrome-pill-btn", "This Computer",
	  108.00f, 40.25f, 797.09f, 21.00f, CSG_CHROME_EV_SSH_SWITCH_LOCAL, CSG_CHROME_EVMASK_CLICK },
	{ CSG_CHROME_NODE_MAIN_SHEET, CSG_CHROME_NODE_SIDEBAR_SPLIT, "div", "main-sheet",
	  "chrome-main-sheet", "", 96.00f, 69.25f, 821.09f, 705.14f, 0, 0 },
	{ CSG_CHROME_NODE_TITLEBAR_WRAP, CSG_CHROME_NODE_MAIN_SHEET, "div", "titlebar-wrap",
	  "chrome-titlebar-wrap", "", 96.00f, 69.25f, 821.09f, 48.00f, 0, 0 },
	{ CSG_CHROME_NODE_TITLEBAR_CONTAINER, CSG_CHROME_NODE_TITLEBAR_WRAP, "div", "pane-titlebar",
	  "chrome-titlebar", "", 96.00f, 69.25f, 821.09f, 48.00f, 0, 0 },
	{ CSG_CHROME_NODE_TITLEBAR_LEFT, CSG_CHROME_NODE_TITLEBAR_CONTAINER, "div", "titlebar-left-slot",
	  "chrome-titlebar-left agy-layout-vars", "", 96.00f, 69.25f, 821.09f, 16.00f, 0, 0 },
	{ CSG_CHROME_NODE_CLOUD_ICON, CSG_CHROME_NODE_TITLEBAR_LEFT, "span", "titlebar-cloud-icon",
	  "", "", 102.00f, 69.25f, 815.09f, 16.00f, 0, 0 },
	{ CSG_CHROME_NODE_ANNOUNCEMENT_SLOT, CSG_CHROME_NODE_TITLEBAR_CONTAINER, "div",
	  "titlebar-service-announcement-slot", "", "", 96.00f, 85.25f, 821.09f, 4.00f, 0, 0 },
	{ CSG_CHROME_NODE_PANE_TOOLBAR, CSG_CHROME_NODE_TITLEBAR_CONTAINER, "div",
	  "pane-titlebar-toolbar", "agy-layout-vars", "", 96.00f, 89.25f, 821.09f, 28.00f, 0, 0 },
	{ CSG_CHROME_NODE_BTN_MORE_ACTIONS, CSG_CHROME_NODE_PANE_TOOLBAR, "button",
	  "titlebar-more-actions", "agy-button agy-button-icon-lg", "",
	  808.95f, 89.25f, 28.00f, 28.00f, CSG_CHROME_EV_MORE_ACTIONS, CSG_CHROME_EVMASK_CLICK },
	{ CSG_CHROME_NODE_BTN_HOTBOX, CSG_CHROME_NODE_PANE_TOOLBAR, "button",
	  "titlebar-extension-shortcut", "agy-button agy-button-icon-lg", "",
	  841.09f, 89.25f, 28.00f, 28.00f, 0, 0 },
	{ CSG_CHROME_NODE_CUSTOM_CONTROLS_DIVIDER, CSG_CHROME_NODE_PANE_TOOLBAR, "span",
	  "titlebar-custom-controls-divider", "", "", 869.09f, 98.75f, 0.00f, 15.00f, 0, 0 },
	{ CSG_CHROME_NODE_MM_STATE_READOUT, CSG_CHROME_NODE_MAIN_SHEET, "div",
	  "mm-state-readout", "chrome-status-log", "", 96.00f, 319.91f, 821.09f, 0.00f, 0, 0 },
	{ CSG_CHROME_NODE_MM_TOGGLE_BTN, CSG_CHROME_NODE_MAIN_SHEET, "button",
	  "mm-toggle-btn", "chrome-pill-btn", "Toggle Multi-Monitor",
	  96.00f, 319.91f, 136.00f, 21.00f, CSG_CHROME_EV_MM_TOGGLE_ENABLED, CSG_CHROME_EVMASK_CLICK },
	{ CSG_CHROME_NODE_MM_SWAP_BTN, CSG_CHROME_NODE_MAIN_SHEET, "button",
	  "mm-swap-btn", "chrome-pill-btn", "Swap Monitors",
	  236.14f, 319.91f, 104.16f, 21.00f, CSG_CHROME_EV_MM_SWAP_MONITORS, CSG_CHROME_EVMASK_CLICK },
	{ CSG_CHROME_NODE_MM_RESNAP_BTN, CSG_CHROME_NODE_MAIN_SHEET, "button",
	  "mm-resnap-btn", "chrome-pill-btn", "Resnap Windows",
	  344.44f, 319.91f, 119.72f, 21.00f, CSG_CHROME_EV_MM_RESNAP, CSG_CHROME_EVMASK_CLICK },
	{ CSG_CHROME_NODE_MM_REBALANCE_BTN, CSG_CHROME_NODE_MAIN_SHEET, "button",
	  "mm-rebalance-btn", "chrome-pill-btn", "Rebalance Now",
	  468.30f, 319.91f, 110.09f, 21.00f, CSG_CHROME_EV_MM_REBALANCE, CSG_CHROME_EVMASK_CLICK },
	{ CSG_CHROME_NODE_MEDIA_ZOOM_CONTROLS, CSG_CHROME_NODE_MAIN_SHEET, "div",
	  "media-zoom-controls", "", "", 96.00f, 431.73f, 821.09f, 38.00f, 0, 0 },
	{ CSG_CHROME_NODE_MEDIA_ZOOM_OUT, CSG_CHROME_NODE_MEDIA_ZOOM_CONTROLS, "button",
	  "media-zoom-out", "agy-button agy-button-icon-lg", "-",
	  101.00f, 436.73f, 28.00f, 28.00f, 0, 0 },
	{ CSG_CHROME_NODE_MEDIA_ZOOM_RESET, CSG_CHROME_NODE_MEDIA_ZOOM_CONTROLS, "button",
	  "media-zoom-reset", "agy-button", "", 131.00f, 436.73f, 50.09f, 28.00f, 0, 0 },
	{ CSG_CHROME_NODE_MEDIA_ZOOM_PERCENT, CSG_CHROME_NODE_MEDIA_ZOOM_RESET, "span",
	  "media-zoom-percent", "", "100%", 139.00f, 443.23f, 34.09f, 15.00f, 0, 0 },
	{ CSG_CHROME_NODE_MEDIA_ZOOM_IN, CSG_CHROME_NODE_MEDIA_ZOOM_CONTROLS, "button",
	  "media-zoom-in", "agy-button agy-button-icon-lg", "+",
	  183.09f, 436.73f, 28.00f, 28.00f, 0, 0 },
	{ CSG_CHROME_NODE_MODAL_ZOOM_CONTROLS, CSG_CHROME_NODE_MAIN_SHEET, "div",
	  "media-modal-zoom-controls", "", "", 96.00f, 469.73f, 821.09f, 38.00f, 0, 0 },
	{ CSG_CHROME_NODE_MODAL_ZOOM_OUT, CSG_CHROME_NODE_MODAL_ZOOM_CONTROLS, "button",
	  "media-modal-zoom-out", "agy-button agy-button-icon-lg", "-",
	  101.00f, 474.73f, 28.00f, 28.00f, 0, 0 },
	{ CSG_CHROME_NODE_MODAL_ZOOM_RESET, CSG_CHROME_NODE_MODAL_ZOOM_CONTROLS, "button",
	  "media-modal-zoom-reset", "agy-button", "100%",
	  131.00f, 474.73f, 50.09f, 28.00f, 0, 0 },
	{ CSG_CHROME_NODE_MODAL_ZOOM_IN, CSG_CHROME_NODE_MODAL_ZOOM_CONTROLS, "button",
	  "media-modal-zoom-in", "agy-button agy-button-icon-lg", "+",
	  183.09f, 474.73f, 28.00f, 28.00f, 0, 0 },
	{ CSG_CHROME_NODE_TOOLBAR_ZOOM_GROUP, CSG_CHROME_NODE_MAIN_SHEET, "div",
	  "toolbar-zoom-group", "zoom-controls-group", "", 96.00f, 507.73f, 821.09f, 28.00f, 0, 0 },
	{ CSG_CHROME_NODE_TOOLBAR_ZOOM_OUT, CSG_CHROME_NODE_TOOLBAR_ZOOM_GROUP, "button",
	  "toolbar-zoom-out", "agy-button agy-button-icon-lg", "-",
	  96.00f, 507.73f, 28.00f, 28.00f, 0, 0 },
	{ CSG_CHROME_NODE_TOOLBAR_ZOOM_LEVEL, CSG_CHROME_NODE_TOOLBAR_ZOOM_GROUP, "input",
	  "toolbar-zoom-level", "zoom-input-field", "", 126.00f, 514.73f, 761.09f, 14.00f, 0, 0 },
	{ CSG_CHROME_NODE_TOOLBAR_ZOOM_IN, CSG_CHROME_NODE_TOOLBAR_ZOOM_GROUP, "button",
	  "toolbar-zoom-in", "agy-button agy-button-icon-lg", "+",
	  889.09f, 507.73f, 28.00f, 28.00f, 0, 0 },
	{ CSG_CHROME_NODE_URL_CHROME_IMPORT, CSG_CHROME_NODE_MAIN_SHEET, "div",
	  "url-security-chrome-import", "", "", 96.00f, 626.56f, 821.09f, 70.00f, 0, 0 },
	{ CSG_CHROME_NODE_URL_CHROME_PROFILE_SEL, CSG_CHROME_NODE_URL_CHROME_IMPORT, "select",
	  "url-security-chrome-profile-select", "chrome-pill-btn", "",
	  108.00f, 636.56f, 797.09f, 19.00f, 0, 0 },
	{ CSG_CHROME_NODE_URL_CHROME_IMPORT_BTN, CSG_CHROME_NODE_URL_CHROME_IMPORT, "button",
	  "url-security-chrome-import-button", "chrome-pill-btn", "Import Chrome Cookies",
	  108.00f, 665.56f, 797.09f, 21.00f, 0, 0 },
	{ CSG_CHROME_NODE_URL_CHROME_LOADING, CSG_CHROME_NODE_URL_CHROME_IMPORT, "span",
	  "url-security-chrome-import-loading", "", "Loading profiles...", 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ CSG_CHROME_NODE_URL_CHROME_EXCLUDED, CSG_CHROME_NODE_URL_CHROME_IMPORT, "span",
	  "url-security-chrome-import-excluded", "", "Excluded domain", 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ CSG_CHROME_NODE_URL_CHROME_SUCCESS, CSG_CHROME_NODE_URL_CHROME_IMPORT, "span",
	  "url-security-chrome-import-success", "", "Import succeeded", 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ CSG_CHROME_NODE_URL_CHROME_REMOTE_DBG, CSG_CHROME_NODE_URL_CHROME_IMPORT, "span",
	  "url-security-chrome-import-remote-debugging", "", "Remote debugging active",
	  0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ CSG_CHROME_NODE_URL_CHROME_COPY_DBG, CSG_CHROME_NODE_URL_CHROME_IMPORT, "button",
	  "url-security-chrome-import-copy-debug-url", "chrome-pill-btn", "Copy debug URL",
	  0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ CSG_CHROME_NODE_URL_CHROME_INELIGIBLE, CSG_CHROME_NODE_URL_CHROME_IMPORT, "span",
	  "url-security-chrome-import-profile-ineligible", "", "Profile ineligible",
	  0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ CSG_CHROME_NODE_CHROME_LOG, CSG_CHROME_NODE_MAIN_SHEET, "div",
	  "chrome-log", "chrome-status-log", "Ready.", 96.00f, 756.20f, 821.09f, 18.19f, 0, 0 },
	{ CSG_CHROME_NODE_DETACHED_SPACER, CSG_CHROME_NODE_MAIN_SHEET, "div",
	  "detached-window-spacer", "", "", 96.00f, 774.39f, 821.09f, 0.00f, 0, 0 },
	{ CSG_CHROME_NODE_AUX_SIDE_PANEL, CSG_CHROME_NODE_SIDEBAR_SPLIT, "aside",
	  "aux-side-panel", "chrome-aux-panel", "", 96.00f, 774.39f, 821.09f, 40.00f, 0, 0 },
	{ CSG_CHROME_NODE_TOP_RIGHT_CLUSTER, CSG_CHROME_NODE_AGY_INSET_SHELL, "div",
	  "top-right-cluster", "chrome-top-right-cluster", "", 917.09f, 0.00f, 28.00f, 814.39f, 0, 0 },
	{ CSG_CHROME_NODE_BTN_AUX_TOGGLE, CSG_CHROME_NODE_TOP_RIGHT_CLUSTER, "button",
	  "toggle-aux-sidebar", "agy-button agy-button-icon-lg", "",
	  917.09f, 0.00f, 28.00f, 28.00f, CSG_CHROME_EV_TOGGLE_AUX_PANEL, CSG_CHROME_EVMASK_CLICK },
	{ CSG_CHROME_NODE_APP_LOGO_MENU, CSG_CHROME_NODE_ROOT, "div",
	  "app-logo-menu", "agy-overlay", "", 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ CSG_CHROME_NODE_APP_MENU_RELAUNCH, CSG_CHROME_NODE_APP_LOGO_MENU, "button",
	  "app-menu-relaunch", "agy-menu-item", "New Window",
	  0.00f, 0.00f, 0.00f, 0.00f, CSG_CHROME_EV_RELAUNCH_APP, CSG_CHROME_EVMASK_CLICK },
	{ CSG_CHROME_NODE_APP_LOGO_ZOOM_TRIGGER, CSG_CHROME_NODE_APP_LOGO_MENU, "button",
	  "app-logo-menu-zoom-trigger", "agy-menu-item", "Zoom", 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ CSG_CHROME_NODE_APP_MENU_DEVTOOLS, CSG_CHROME_NODE_APP_LOGO_MENU, "button",
	  "app-menu-devtools", "agy-menu-item", "Toggle Developer Tools",
	  0.00f, 0.00f, 0.00f, 0.00f, CSG_CHROME_EV_TOGGLE_DEVTOOLS, CSG_CHROME_EVMASK_CLICK },
	{ CSG_CHROME_NODE_APP_LOGO_ZOOM_SUBMENU, CSG_CHROME_NODE_ROOT, "div",
	  "app-logo-menu-zoom-submenu", "agy-overlay", "", 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ CSG_CHROME_NODE_APP_MENU_ZOOM_IN, CSG_CHROME_NODE_APP_LOGO_ZOOM_SUBMENU, "button",
	  "app-menu-zoom-in", "agy-menu-item", "Zoom In",
	  0.00f, 0.00f, 0.00f, 0.00f, CSG_CHROME_EV_ZOOM_IN, CSG_CHROME_EVMASK_CLICK },
	{ CSG_CHROME_NODE_APP_MENU_ZOOM_OUT, CSG_CHROME_NODE_APP_LOGO_ZOOM_SUBMENU, "button",
	  "app-menu-zoom-out", "agy-menu-item", "Zoom Out",
	  0.00f, 0.00f, 0.00f, 0.00f, CSG_CHROME_EV_ZOOM_OUT, CSG_CHROME_EVMASK_CLICK },
	{ CSG_CHROME_NODE_APP_MENU_ZOOM_RESET, CSG_CHROME_NODE_APP_LOGO_ZOOM_SUBMENU, "button",
	  "app-menu-zoom-reset", "agy-menu-item", "Actual Size",
	  0.00f, 0.00f, 0.00f, 0.00f, CSG_CHROME_EV_ZOOM_RESET, CSG_CHROME_EVMASK_CLICK },
	{ CSG_CHROME_NODE_TITLEBAR_MORE_MENU, CSG_CHROME_NODE_ROOT, "div",
	  "titlebar-more-menu", "agy-overlay", "", 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ CSG_CHROME_NODE_COPY_LINK_ITEM, CSG_CHROME_NODE_TITLEBAR_MORE_MENU, "button",
	  "title-bar-copy-link-menu-item", "agy-menu-item", "Copy Link",
	  0.00f, 0.00f, 0.00f, 0.00f, CSG_CHROME_EV_COPY_TITLEBAR_LINK, CSG_CHROME_EVMASK_CLICK },
	{ CSG_CHROME_NODE_CONTEXT_MENU_POPUP, CSG_CHROME_NODE_ROOT, "div",
	  "context-menu-popup", "agy-overlay", "", 0.00f, 0.00f, 0.00f, 0.00f,
	  CSG_CHROME_EV_CONTEXT_MENU_CLOSE, CSG_CHROME_EVMASK_CLICK },
	{ CSG_CHROME_NODE_CONTEXT_SUBMENU_TRIGGER, CSG_CHROME_NODE_CONTEXT_MENU_POPUP, "button",
	  "context-menu-submenu-trigger", "agy-menu-item", "Window Actions",
	  0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ CSG_CHROME_NODE_LINK_DEFAULT_HINT, CSG_CHROME_NODE_CONTEXT_MENU_POPUP, "span",
	  "link-context-menu-default-hint", "", "Open link in default browser",
	  0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ CSG_CHROME_NODE_CONTEXT_MENU_SUBMENU, CSG_CHROME_NODE_ROOT, "div",
	  "context-menu-submenu-popup", "agy-overlay", "", 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ CSG_CHROME_NODE_CUSTOM_WIN_CONTROLS, CSG_CHROME_NODE_ROOT, "div",
	  "custom-window-controls", "", "", 1733.00f, 0.00f, 96.00f, 40.00f, 0, 0 },
	{ CSG_CHROME_NODE_BTN_WIN_MINIMIZE, CSG_CHROME_NODE_CUSTOM_WIN_CONTROLS, "button",
	  "window-control-minimize", "window-control-btn", "",
	  1733.00f, 6.00f, 28.00f, 28.00f, CSG_CHROME_EV_WINDOW_MINIMIZE, CSG_CHROME_EVMASK_CLICK },
	{ CSG_CHROME_NODE_BTN_WIN_MAXIMIZE, CSG_CHROME_NODE_CUSTOM_WIN_CONTROLS, "button",
	  "window-control-maximize", "window-control-btn", "",
	  1763.00f, 6.00f, 28.00f, 28.00f, CSG_CHROME_EV_WINDOW_MAXIMIZE, CSG_CHROME_EVMASK_CLICK },
	{ CSG_CHROME_NODE_BTN_WIN_CLOSE, CSG_CHROME_NODE_CUSTOM_WIN_CONTROLS, "button",
	  "window-control-close", "", "",
	  1793.00f, 6.00f, 28.00f, 28.00f, CSG_CHROME_EV_WINDOW_CLOSE, CSG_CHROME_EVMASK_CLICK },
	/* Drop-in SSR helper nodes from tabstrip_wincontrols.mjs and threads_ribbon.mjs */
	{ CSG_CHROME_NODE_TAB_CLOSE_BTN, CSG_CHROME_NODE_ROOT, "button",
	  "close-tab", "agy-tab-close", "", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_CHROME_NODE_FX_BG_HOST, CSG_CHROME_NODE_ROOT, "div",
	  "agy-fx-bg-host", "", "", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_CHROME_NODE_FX_BG_DIM, CSG_CHROME_NODE_FX_BG_HOST, "div",
	  "agy-fx-bg-dim", "", "", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	/* Circular PWA install/download button left of window controls */
	{ CSG_CHROME_NODE_PWA_INSTALL_BTN, CSG_CHROME_NODE_ROOT, "button",
	  "window-control-install", "agy-tabstrip-action agy-tabstrip-install-btn", "",
	  0.00f, 814.39f, 30.00f, 23.00f, CSG_CHROME_EV_PWA_INSTALL, CSG_CHROME_EVMASK_CLICK },
	{ CSG_CHROME_NODE_PWA_INSTALL_ID, CSG_CHROME_NODE_ROOT, "button",
	  "csg-pwa-install-btn", "agy-tabstrip-action agy-tabstrip-install-btn", "",
	  0.00f, 814.39f, 30.00f, 23.00f, 0, 0 },
	/* 5th top-right utility icon: Open Editor (main.js open-editor-single, 28x28 rounded-full) */
	{ CSG_CHROME_NODE_OPEN_EDITOR_BTN, CSG_CHROME_NODE_PANE_TOOLBAR, "button",
	  "open-editor-single", "agy-button agy-button-icon-lg", "",
	  0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	/* Verbatim parity/dom/live_rip/tabstrip.html side-panel-tab-strip-scroller */
	{ CSG_CHROME_NODE_SIDE_PANEL_SCROLLER, CSG_CHROME_NODE_AUX_SIDE_PANEL, "div",
	  "side-panel-tab-strip-scroller",
	  "flex items-center overflow-x-auto select-none scrollbar-none min-w-0 gap-px py-1", "",
	  0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	/* Tabstrip downloads button from tabstrip_wincontrols.mjs */
	{ CSG_CHROME_NODE_TABSTRIP_DOWNLOADS_BTN, CSG_CHROME_NODE_ROOT, "button",
	  "tabstrip-downloads-btn", "agy-tabstrip-action", "",
	  0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_CHROME_NODE_TABSTRIP_DOWNLOADS_TID, CSG_CHROME_NODE_ROOT, "button",
	  "tabstrip-downloads-button", "agy-tabstrip-action", "",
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
	{ CSG_CHROME_EV_ZOOM_IN,            "click",       "window:zoom-in" },
	{ CSG_CHROME_EV_ZOOM_OUT,           "click",       "window:zoom-out" },
	{ CSG_CHROME_EV_ZOOM_RESET,         "click",       "window:reset-zoom" },
	{ CSG_CHROME_EV_TOGGLE_DEVTOOLS,    "click",       "window:toggle-devtools" },
	{ CSG_CHROME_EV_RELAUNCH_APP,       "click",       "app:relaunch" },
	{ CSG_CHROME_EV_CONTEXT_MENU_OPEN,  "contextmenu", "chrome.context_menu.open" },
	{ CSG_CHROME_EV_CONTEXT_MENU_CLOSE, "keydown",     "chrome.context_menu.close" },
	{ CSG_CHROME_EV_COPY_TITLEBAR_LINK, "click",       "chrome.titlebar.copy_link" },
	{ CSG_CHROME_EV_MM_TOGGLE_ENABLED,  "click",       "agy-multimonitor:set-enabled" },
	{ CSG_CHROME_EV_MM_SWAP_MONITORS,   "click",       "agy-multimonitor:swap" },
	{ CSG_CHROME_EV_MM_RESNAP,          "click",       "agy-multimonitor:resnap" },
	{ CSG_CHROME_EV_MM_REBALANCE,       "click",       "agy-multimonitor:rebalance" },
	{ CSG_CHROME_EV_SSH_SWITCH_LOCAL,   "click",       "chrome.ssh.switch_local" },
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

/*
 * Pure zero-malloc binary VDOM patch emitter and UI state reducers.
 * Wire format matches src/web/csg_vdom.c and web/ui/vdom/csg_vdom_applier.js.
 */

#define CSG_CHROME_OP_CREATE_ELEM 0x01u
#define CSG_CHROME_OP_SET_TEXT    0x02u
#define CSG_CHROME_OP_SET_ATTR    0x03u
#define CSG_CHROME_OP_REMOVE_ATTR 0x04u
#define CSG_CHROME_OP_CLEAR_ROOT  0x07u
#define CSG_CHROME_OP_SET_SVG     0x08u

static const char *const k_glyph_minimize_svg =
	"<svg aria-hidden=\"true\" width=\"13\" height=\"13\" viewBox=\"0 0 13 13\" "
	"fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.2\" "
	"stroke-linecap=\"round\" stroke-linejoin=\"round\">"
	"<path d=\"M1.5 6.5h10\"/></svg>";

static const char *const k_glyph_maximize_svg =
	"<svg aria-hidden=\"true\" width=\"13\" height=\"13\" viewBox=\"0 0 13 13\" "
	"fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.2\" "
	"stroke-linecap=\"round\" stroke-linejoin=\"round\">"
	"<rect x=\"1.5\" y=\"1.5\" width=\"10\" height=\"10\" rx=\"1.6\"/></svg>";

static const char *const k_glyph_restore_svg =
	"<svg aria-hidden=\"true\" width=\"13\" height=\"13\" viewBox=\"0 0 13 13\" "
	"fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.2\" "
	"stroke-linecap=\"round\" stroke-linejoin=\"round\">"
	"<rect x=\"1.5\" y=\"3.5\" width=\"8\" height=\"8\" rx=\"1.3\"/>"
	"<path d=\"M3.5 3.5V2.7A1.2 1.2 0 0 1 4.7 1.5H10.3A1.2 1.2 0 0 1 11.5 2.7"
	"V8.3A1.2 1.2 0 0 1 10.3 9.5H9.5\"/></svg>";

static const char *const k_glyph_close_svg =
	"<svg aria-hidden=\"true\" width=\"13\" height=\"13\" viewBox=\"0 0 13 13\" "
	"fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.2\" "
	"stroke-linecap=\"round\" stroke-linejoin=\"round\">"
	"<path d=\"M2 2l9 9M11 2l-9 9\"/></svg>";

const char *csg_chrome_control_glyph_svg(uint8_t glyph_kind) {
	switch (glyph_kind) {
	case CSG_CHROME_GLYPH_MINIMIZE: return k_glyph_minimize_svg;
	case CSG_CHROME_GLYPH_MAXIMIZE: return k_glyph_maximize_svg;
	case CSG_CHROME_GLYPH_RESTORE:  return k_glyph_restore_svg;
	case CSG_CHROME_GLYPH_CLOSE:    return k_glyph_close_svg;
	default:                        return NULL;
	}
}

void csg_chrome_state_init(csg_chrome_ui_state_t *st) {
	if (!st) return;
	memset(st, 0, sizeof(*st));
	st->platform           = CSG_CHROME_PLATFORM_LINUX;
	st->media_viewport_pct = CSG_CHROME_ZOOM_PCT_DEFAULT;
	st->media_modal_pct    = CSG_CHROME_ZOOM_PCT_DEFAULT;
	st->toolbar_zoom_pct   = CSG_CHROME_ZOOM_PCT_DEFAULT;
}

int32_t csg_chrome_clamp_zoom_pct(int32_t pct) {
	if (pct < CSG_CHROME_ZOOM_PCT_MIN) return CSG_CHROME_ZOOM_PCT_MIN;
	if (pct > CSG_CHROME_ZOOM_PCT_MAX) return CSG_CHROME_ZOOM_PCT_MAX;
	return pct;
}

static void chrome_close_all_menus(csg_chrome_ui_state_t *st) {
	st->app_menu_open     = false;
	st->zoom_submenu_open = false;
	st->more_menu_open    = false;
	st->ctx_menu_open     = false;
	st->ctx_submenu_open  = false;
}

bool csg_chrome_state_apply_event(
	csg_chrome_ui_state_t *st,
	uint16_t event_id,
	int32_t value) {
	if (!st) return false;
	switch (event_id) {
	case CSG_CHROME_EV_WINDOW_MINIMIZE:
		st->is_minimized = true;
		return true;
	case CSG_CHROME_EV_WINDOW_MAXIMIZE:
		st->is_maximized = (value != 0) ? true : !st->is_maximized;
		if (st->is_maximized) st->is_minimized = false;
		return true;
	case CSG_CHROME_EV_WINDOW_CLOSE:
		st->is_closed = true;
		return true;
	case CSG_CHROME_EV_TOGGLE_SIDEBAR:
		st->sidebar_collapsed = !st->sidebar_collapsed;
		return true;
	case CSG_CHROME_EV_TOGGLE_AUX_PANEL:
		st->aux_open = !st->aux_open;
		return true;
	case CSG_CHROME_EV_APP_LOGO_MENU: {
		bool will_open = !st->app_menu_open;
		chrome_close_all_menus(st);
		st->app_menu_open = will_open;
		return true;
	}
	case CSG_CHROME_EV_MORE_ACTIONS: {
		bool will_open = !st->more_menu_open;
		chrome_close_all_menus(st);
		st->more_menu_open = will_open;
		return true;
	}
	case CSG_CHROME_EV_CONTEXT_MENU_OPEN:
		chrome_close_all_menus(st);
		st->ctx_menu_open = true;
		return true;
	case CSG_CHROME_EV_CONTEXT_MENU_CLOSE:
		chrome_close_all_menus(st);
		return true;
	case CSG_CHROME_EV_COPY_TITLEBAR_LINK:
		chrome_close_all_menus(st);
		return true;
	case CSG_CHROME_EV_ZOOM_IN:
		st->zoom_level = csg_hub_zoom_step(st->zoom_level, CSG_ZOOM_IN, true);
		return true;
	case CSG_CHROME_EV_ZOOM_OUT:
		st->zoom_level = csg_hub_zoom_step(st->zoom_level, CSG_ZOOM_OUT, true);
		return true;
	case CSG_CHROME_EV_ZOOM_RESET:
		st->zoom_level = csg_hub_zoom_step(st->zoom_level, CSG_ZOOM_RESET, true);
		return true;
	case CSG_CHROME_EV_TOGGLE_DEVTOOLS:
		st->devtools_open = !st->devtools_open;
		return true;
	case CSG_CHROME_EV_RELAUNCH_APP:
		st->relaunch_count++;
		return true;
	case CSG_CHROME_EV_MM_TOGGLE_ENABLED:
		st->mm_enabled = !st->mm_enabled;
		return true;
	case CSG_CHROME_EV_MM_RESNAP:
		st->resnap_count++;
		return true;
	case CSG_CHROME_EV_MM_REBALANCE:
		st->rebalance_count++;
		return true;
	case CSG_CHROME_EV_MEDIA_ZOOM_IN:
		st->media_viewport_pct = (int16_t)csg_chrome_clamp_zoom_pct((int32_t)st->media_viewport_pct + 25);
		return true;
	case CSG_CHROME_EV_MEDIA_ZOOM_OUT:
		st->media_viewport_pct = (int16_t)csg_chrome_clamp_zoom_pct((int32_t)st->media_viewport_pct - 25);
		return true;
	case CSG_CHROME_EV_MEDIA_ZOOM_RESET:
		st->media_viewport_pct = CSG_CHROME_ZOOM_PCT_DEFAULT;
		return true;
	case CSG_CHROME_EV_MODAL_ZOOM_IN:
		st->media_modal_pct = (int16_t)csg_chrome_clamp_zoom_pct((int32_t)st->media_modal_pct + 25);
		return true;
	case CSG_CHROME_EV_MODAL_ZOOM_OUT:
		st->media_modal_pct = (int16_t)csg_chrome_clamp_zoom_pct((int32_t)st->media_modal_pct - 25);
		return true;
	case CSG_CHROME_EV_MODAL_ZOOM_RESET:
		st->media_modal_pct = CSG_CHROME_ZOOM_PCT_DEFAULT;
		return true;
	case CSG_CHROME_EV_TOOLBAR_ZOOM_CHANGE:
		st->toolbar_zoom_pct = (int16_t)csg_chrome_clamp_zoom_pct(value);
		return true;
	default:
		return false;
	}
}

typedef struct csg_chrome_pw {
	uint8_t *buf;
	uint32_t cap;
	uint32_t len;
	bool     overflow;
} csg_chrome_pw_t;

static size_t chrome_cstr_len(const char *s) {
	if (!s) return 0u;
	size_t n = 0u;
	while (s[n] != '\0') n++;
	return n;
}

static bool chrome_pw_u8(csg_chrome_pw_t *w, uint8_t b) {
	if (w->overflow || w->len >= w->cap) {
		w->overflow = true;
		return false;
	}
	w->buf[w->len++] = b;
	return true;
}

static bool chrome_pw_u16(csg_chrome_pw_t *w, uint16_t x) {
	if (w->overflow || (w->cap - w->len) < 2u) {
		w->overflow = true;
		return false;
	}
	w->buf[w->len++] = (uint8_t)((x >> 8) & 0xFFu);
	w->buf[w->len++] = (uint8_t)(x & 0xFFu);
	return true;
}

static bool chrome_pw_bytes(csg_chrome_pw_t *w, const void *src, size_t n) {
	if (w->overflow || n > (size_t)(w->cap - w->len)) {
		w->overflow = true;
		return false;
	}
	if (n > 0u) memcpy(w->buf + w->len, src, n);
	w->len += (uint32_t)n;
	return true;
}

static void chrome_emit_create(csg_chrome_pw_t *w, uint16_t id, uint16_t pid, const char *tag) {
	size_t tlen = chrome_cstr_len(tag);
	if (tlen > 255u) tlen = 255u;
	if (!chrome_pw_u8(w, CSG_CHROME_OP_CREATE_ELEM)) return;
	chrome_pw_u16(w, id);
	chrome_pw_u16(w, pid);
	chrome_pw_u8(w, (uint8_t)tlen);
	chrome_pw_bytes(w, tag, tlen);
}

static void chrome_emit_text(csg_chrome_pw_t *w, uint16_t id, const char *text) {
	size_t len = chrome_cstr_len(text);
	if (len > 65535u) len = 65535u;
	if (!chrome_pw_u8(w, CSG_CHROME_OP_SET_TEXT)) return;
	chrome_pw_u16(w, id);
	chrome_pw_u16(w, (uint16_t)len);
	chrome_pw_bytes(w, text, len);
}

static void chrome_emit_attr(csg_chrome_pw_t *w, uint16_t id, const char *k, const char *v) {
	size_t klen = chrome_cstr_len(k);
	size_t vlen = chrome_cstr_len(v);
	if (klen > 255u) klen = 255u;
	if (vlen > 65535u) vlen = 65535u;
	if (!chrome_pw_u8(w, CSG_CHROME_OP_SET_ATTR)) return;
	chrome_pw_u16(w, id);
	chrome_pw_u8(w, (uint8_t)klen);
	chrome_pw_bytes(w, k, klen);
	chrome_pw_u16(w, (uint16_t)vlen);
	chrome_pw_bytes(w, v, vlen);
}

static void chrome_emit_rm_attr(csg_chrome_pw_t *w, uint16_t id, const char *k) {
	size_t klen = chrome_cstr_len(k);
	if (klen > 255u) klen = 255u;
	if (!chrome_pw_u8(w, CSG_CHROME_OP_REMOVE_ATTR)) return;
	chrome_pw_u16(w, id);
	chrome_pw_u8(w, (uint8_t)klen);
	chrome_pw_bytes(w, k, klen);
}

static void chrome_emit_svg(csg_chrome_pw_t *w, uint16_t id, const char *svg) {
	size_t len = chrome_cstr_len(svg);
	if (len > 65535u) len = 65535u;
	if (!chrome_pw_u8(w, CSG_CHROME_OP_SET_SVG)) return;
	chrome_pw_u16(w, id);
	chrome_pw_u16(w, (uint16_t)len);
	chrome_pw_bytes(w, svg, len);
}

static void chrome_emit_hidden(csg_chrome_pw_t *w, uint16_t id, bool open) {
	if (open) chrome_emit_rm_attr(w, id, "hidden");
	else chrome_emit_attr(w, id, "hidden", "");
}

static void chrome_fmt_pct(int32_t pct, char out[8]) {
	int32_t v = csg_chrome_clamp_zoom_pct(pct);
	uint32_t pos = 0u;
	if (v >= 100) {
		out[pos++] = (char)('0' + (v / 100));
		v %= 100;
		out[pos++] = (char)('0' + (v / 10));
		out[pos++] = (char)('0' + (v % 10));
	} else {
		out[pos++] = (char)('0' + (v / 10));
		out[pos++] = (char)('0' + (v % 10));
	}
	out[pos++] = '%';
	out[pos] = '\0';
}

uint32_t csg_uikit_chrome_emit_patch(uint8_t *out_buf, uint32_t out_cap) {
	if (!out_buf || out_cap == 0u) return 0u;
	csg_chrome_pw_t w = { out_buf, out_cap, 0u, false };
	if (!chrome_pw_u8(&w, CSG_CHROME_OP_CLEAR_ROOT)) return 0u;

	for (size_t i = 0; i < k_chrome_surface.node_count; i++) {
		const csg_uikit_node_t *sn = &k_chrome_nodes[i];
		const char *tag = (sn->tag && sn->tag[0]) ? sn->tag : "div";
		chrome_emit_create(&w, sn->id, sn->parent_id, tag);
		if (sn->dom_id && sn->dom_id[0]) {
			chrome_emit_attr(&w, sn->id, "id", sn->dom_id);
			chrome_emit_attr(&w, sn->id, "data-testid", sn->dom_id);
		}
		if (sn->classes && sn->classes[0]) {
			chrome_emit_attr(&w, sn->id, "class", sn->classes);
		}
		if (sn->text && sn->text[0]) {
			chrome_emit_text(&w, sn->id, sn->text);
		}
		if (sn->id == CSG_CHROME_NODE_BTN_WIN_MINIMIZE) {
			chrome_emit_attr(&w, sn->id, "aria-label", "Minimize");
			chrome_emit_attr(&w, sn->id, "title", "Minimize");
			chrome_emit_svg(&w, sn->id, k_glyph_minimize_svg);
		} else if (sn->id == CSG_CHROME_NODE_BTN_WIN_MAXIMIZE) {
			chrome_emit_attr(&w, sn->id, "aria-label", "Maximize");
			chrome_emit_attr(&w, sn->id, "title", "Maximize");
			chrome_emit_svg(&w, sn->id, k_glyph_maximize_svg);
		} else if (sn->id == CSG_CHROME_NODE_BTN_WIN_CLOSE) {
			chrome_emit_attr(&w, sn->id, "aria-label", "Close");
			chrome_emit_attr(&w, sn->id, "title", "Close");
			chrome_emit_svg(&w, sn->id, k_glyph_close_svg);
		}
		if (w.overflow) return 0u;
	}
	return w.overflow ? 0u : w.len;
}

uint32_t csg_uikit_chrome_emit_state_patch(
	const csg_chrome_ui_state_t *st,
	uint8_t *out_buf,
	uint32_t out_cap) {
	if (!st || !out_buf || out_cap == 0u) return 0u;
	csg_chrome_pw_t w = { out_buf, out_cap, 0u, false };

	const char *max_label = st->is_maximized ? "Restore" : "Maximize";
	chrome_emit_attr(&w, CSG_CHROME_NODE_BTN_WIN_MAXIMIZE, "aria-label", max_label);
	chrome_emit_attr(&w, CSG_CHROME_NODE_BTN_WIN_MAXIMIZE, "title", max_label);
	chrome_emit_svg(
		&w,
		CSG_CHROME_NODE_BTN_WIN_MAXIMIZE,
		st->is_maximized ? k_glyph_restore_svg : k_glyph_maximize_svg);

	chrome_emit_attr(
		&w,
		CSG_CHROME_NODE_BTN_SIDEBAR_TOGGLE,
		"aria-expanded",
		st->sidebar_collapsed ? "false" : "true");
	chrome_emit_attr(
		&w,
		CSG_CHROME_NODE_BTN_AUX_TOGGLE,
		"aria-expanded",
		st->aux_open ? "true" : "false");
	chrome_emit_attr(
		&w,
		CSG_CHROME_NODE_BRAND_TRIGGER,
		"aria-expanded",
		st->app_menu_open ? "true" : "false");
	chrome_emit_attr(
		&w,
		CSG_CHROME_NODE_BTN_MORE_ACTIONS,
		"aria-expanded",
		st->more_menu_open ? "true" : "false");

	chrome_emit_hidden(&w, CSG_CHROME_NODE_APP_LOGO_MENU, st->app_menu_open);
	chrome_emit_hidden(&w, CSG_CHROME_NODE_APP_LOGO_ZOOM_SUBMENU, st->zoom_submenu_open);
	chrome_emit_hidden(&w, CSG_CHROME_NODE_TITLEBAR_MORE_MENU, st->more_menu_open);
	chrome_emit_hidden(&w, CSG_CHROME_NODE_CONTEXT_MENU_POPUP, st->ctx_menu_open);
	chrome_emit_hidden(&w, CSG_CHROME_NODE_CONTEXT_MENU_SUBMENU, st->ctx_submenu_open);

	const char *plat = "linux";
	if (st->platform == CSG_CHROME_PLATFORM_WINDOWS) plat = "windows";
	else if (st->platform == CSG_CHROME_PLATFORM_MACOS) plat = "macos";
	chrome_emit_attr(&w, CSG_CHROME_NODE_ROOT, "data-chrome-platform", plat);

	char pct_buf[8];
	chrome_fmt_pct((int32_t)st->media_viewport_pct, pct_buf);
	chrome_emit_text(&w, CSG_CHROME_NODE_MEDIA_ZOOM_PERCENT, pct_buf);

	chrome_fmt_pct((int32_t)st->media_modal_pct, pct_buf);
	chrome_emit_text(&w, CSG_CHROME_NODE_MODAL_ZOOM_RESET, pct_buf);

	chrome_fmt_pct((int32_t)st->toolbar_zoom_pct, pct_buf);
	chrome_emit_attr(&w, CSG_CHROME_NODE_TOOLBAR_ZOOM_LEVEL, "value", pct_buf);

	if (w.overflow) return 0u;
	return w.len;
}
