#include "uikit/header/csg_uikit_header.h"

#include <string.h>

/*
 * Static-const Workbench Top Tab Strip & Header Row descriptor.
 * Matches the Darkmatter top strip (runtime-driven conversation pill tabs,
 * circular "+" button, window controls) and 40px header row (Darkmatter
 * syringe logo mark /brand/svg/darkmatter-logo.svg / #csg-icon-72 + chevron
 * dropdown, sidebar toggle, dimmed back/forward, search | more, pencil/hotbox,
 * history clock, split side panel toggle).
 * Shared 41 CSS custom properties match src/uikit/shell/csg_uikit_shell.c.
 */

static const csg_uikit_node_t k_header_nodes[] = {
	/* Combined top chrome root (36px tab strip + 40px header row) */
	{
		CSG_HEADER_NODE_ROOT, 0, "div", "workbench-header-root",
		"csg-header-workbench agy-shell", "",
		0.0f, 0.0f, 1829.0f, 76.0f, 0, 0
	},
	/* Row 1: live.css #agy-browser-tabstrip.agy-tabstrip--top (0,0,1829x36) */
	{
		CSG_HEADER_NODE_TABSTRIP_BAR, CSG_HEADER_NODE_ROOT, "div", "agy-browser-tabstrip",
		"agy-tabstrip agy-tabstrip--top", "",
		0.0f, 0.0f, 1829.0f, 36.0f, 0, 0
	},
	{
		CSG_HEADER_NODE_TABSTRIP_VIEWPORT, CSG_HEADER_NODE_TABSTRIP_BAR, "div", "agy-tabstrip-viewport",
		"agy-tabstrip-viewport", "",
		10.0f, 4.5f, 1691.0f, 26.0f, 0, 0
	},
	{
		CSG_HEADER_NODE_TABSTRIP_TABS, CSG_HEADER_NODE_TABSTRIP_VIEWPORT, "div", "agy-tabstrip-tabs",
		"agy-tabstrip-tabs", "",
		10.0f, 17.5f, 0.0f, 0.0f, CSG_HEADER_EV_SELECT_TAB, CSG_HEADER_EVMASK_CLICK
	},
	{
		CSG_HEADER_NODE_TABSTRIP_NEW_BTN, CSG_HEADER_NODE_TABSTRIP_VIEWPORT, "button", "tabstrip-new-tab-button",
		"agy-tabstrip-new", "+",
		13.0f, 4.5f, 26.0f, 26.0f, CSG_HEADER_EV_NEW_TAB, CSG_HEADER_EVMASK_CLICK
	},
	{
		CSG_HEADER_NODE_TABSTRIP_WINCONTROLS, CSG_HEADER_NODE_TABSTRIP_BAR, "div", "custom-window-controls",
		"agy-tabstrip-wincontrols", "",
		1724.0f, 5.5f, 95.0f, 24.0f, 0, 0
	},
	{
		CSG_HEADER_NODE_WIN_MINIMIZE, CSG_HEADER_NODE_TABSTRIP_WINCONTROLS, "button", "window-control-minimize",
		"agy-tabstrip-winbtn", "",
		1731.0f, 5.5f, 28.0f, 24.0f, CSG_HEADER_EV_WIN_MINIMIZE, CSG_HEADER_EVMASK_CLICK
	},
	{
		CSG_HEADER_NODE_WIN_MAXIMIZE, CSG_HEADER_NODE_TABSTRIP_WINCONTROLS, "button", "window-control-maximize",
		"agy-tabstrip-winbtn", "",
		1761.0f, 5.5f, 28.0f, 24.0f, CSG_HEADER_EV_WIN_MAXIMIZE, CSG_HEADER_EVMASK_CLICK
	},
	{
		CSG_HEADER_NODE_WIN_CLOSE, CSG_HEADER_NODE_TABSTRIP_WINCONTROLS, "button", "window-control-close",
		"agy-tabstrip-winbtn agy-tabstrip-winbtn--close", "",
		1791.0f, 5.5f, 28.0f, 24.0f, CSG_HEADER_EV_WIN_CLOSE, CSG_HEADER_EVMASK_CLICK
	},
	/* Row 2: 40px header row */
	{
		CSG_HEADER_NODE_HEADER_ROW, CSG_HEADER_NODE_ROOT, "header", "workbench-header",
		"csg-header-bar-row csg-window-drag-region", "",
		0.0f, 36.0f, 1829.0f, 40.0f, 0, 0
	},
	/* Left group: mark+chevron dropdown, sidebar toggle, back/forward, search */
	{
		CSG_HEADER_NODE_TOP_LEFT_CLUSTER, CSG_HEADER_NODE_HEADER_ROW, "div", "top-left-cluster",
		"csg-top-left-cluster csg-no-drag", "",
		0.0f, 36.0f, 196.0f, 40.0f, 0, 0
	},
	{
		CSG_HEADER_NODE_BRAND_DROPDOWN, CSG_HEADER_NODE_TOP_LEFT_CLUSTER, "button", "app-logo-menu-trigger",
		"csg-brand-dropdown-btn", "",
		11.5f, 43.75f, 41.25f, 24.5f, CSG_HEADER_EV_BRAND_DROPDOWN, CSG_HEADER_EVMASK_CLICK
	},
	{
		CSG_HEADER_NODE_BRAND_LOGO, CSG_HEADER_NODE_BRAND_DROPDOWN, "span", "sidebar-header-logo",
		"shrink-0 flex items-center", "",
		15.0f, 45.0f, 22.0f, 22.0f, 0, 0
	},
	{
		CSG_HEADER_NODE_BRAND_CHEVRON, CSG_HEADER_NODE_BRAND_DROPDOWN, "span", "brand-dropdown-chevron",
		"csg-brand-dropdown-chevron", "",
		37.0f, 49.0f, 14.0f, 14.0f, 0, 0
	},
	{
		CSG_HEADER_NODE_BTN_SIDEBAR_TOGGLE, CSG_HEADER_NODE_TOP_LEFT_CLUSTER, "button", "sidebar-toggle",
		"agy-button agy-button-icon-lg h-7 w-7 shrink-0 rounded-lg", "",
		60.25f, 43.75f, 24.5f, 24.5f, CSG_HEADER_EV_TOGGLE_SIDEBAR, CSG_HEADER_EVMASK_CLICK
	},
	{
		CSG_HEADER_NODE_BTN_NAV_BACK, CSG_HEADER_NODE_TOP_LEFT_CLUSTER, "button", "header-nav-back",
		"agy-button agy-button-icon-lg h-7 w-7 shrink-0 rounded-lg", "",
		88.75f, 42.0f, 28.0f, 28.0f, CSG_HEADER_EV_NAV_BACK, CSG_HEADER_EVMASK_CLICK
	},
	{
		CSG_HEADER_NODE_BTN_NAV_FORWARD, CSG_HEADER_NODE_TOP_LEFT_CLUSTER, "button", "header-nav-forward",
		"agy-button agy-button-icon-lg h-7 w-7 shrink-0 rounded-lg", "",
		120.75f, 42.0f, 28.0f, 28.0f, CSG_HEADER_EV_NAV_FORWARD, CSG_HEADER_EVMASK_CLICK
	},
	{
		CSG_HEADER_NODE_BTN_SEARCH, CSG_HEADER_NODE_TOP_LEFT_CLUSTER, "button", "sidebar-search-button",
		"agy-button agy-button-icon-lg h-7 w-7 shrink-0 rounded-lg", "",
		152.75f, 43.75f, 24.5f, 24.5f, CSG_HEADER_EV_OPEN_SEARCH, CSG_HEADER_EVMASK_CLICK
	},
	/* Row 2 main content header & right toolbar (y=36..76, strictly below Row 1 tabstrip) */
	{
		CSG_HEADER_NODE_MAIN_CONTENT_HEADER, CSG_HEADER_NODE_HEADER_ROW, "div", "main-content-header",
		"shrink-0", "",
		196.0f, 36.0f, 1633.0f, 40.0f, 0, 0
	},
	{
		CSG_HEADER_NODE_TITLEBAR_CONTAINER, CSG_HEADER_NODE_MAIN_CONTENT_HEADER, "div", "titlebar-container",
		"flex w-full min-w-0 select-none items-center justify-between overflow-hidden @container/titlebar", "",
		196.0f, 36.0f, 1633.0f, 40.0f, 0, 0
	},
	{
		CSG_HEADER_NODE_TITLEBAR_LEADING, CSG_HEADER_NODE_TITLEBAR_CONTAINER, "div", "titlebar-leading",
		"agy-layout-vars flex items-center gap-1 min-w-0 pl-2 text-secondary-foreground", "",
		196.0f, 56.0f, 8.0f, 0.0f, 0, 0
	},
	{
		CSG_HEADER_NODE_ANNOUNCEMENT_SLOT, CSG_HEADER_NODE_TITLEBAR_CONTAINER, "div", "titlebar-service-announcement-slot",
		"flex-1 min-w-0 py-0.5", "",
		204.0f, 54.25f, 1487.0f, 3.5f, 0, 0
	},
	{
		CSG_HEADER_NODE_PANE_TOOLBAR, CSG_HEADER_NODE_TITLEBAR_CONTAINER, "div", "pane-titlebar-toolbar",
		"agy-layout-vars flex items-center justify-end shrink-0", "",
		1691.0f, 42.0f, 130.0f, 28.0f, 0, 0
	},
	{
		CSG_HEADER_NODE_PANE_TOOLBAR_GROUP, CSG_HEADER_NODE_PANE_TOOLBAR, "div", "pane-titlebar-toolbar-group",
		"flex items-center gap-1", "",
		1691.0f, 42.0f, 90.0f, 28.0f, 0, 0
	},
	/* Right group order in Row 2: 1) vertical 3-dots, 2) Hotbox joint, 3) history clock, 4) split panel */
	{
		CSG_HEADER_NODE_BTN_MORE_ACTIONS, CSG_HEADER_NODE_PANE_TOOLBAR_GROUP, "button", "titlebar-more-actions",
		"agy-button agy-button-icon-lg inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 h-7 w-7 shrink-0 flex items-center justify-center rounded-lg group bg-transparent text-secondary-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary", "",
		1691.0f, 42.0f, 28.0f, 28.0f, CSG_HEADER_EV_MORE_ACTIONS, CSG_HEADER_EVMASK_CLICK
	},
	{
		CSG_HEADER_NODE_BTN_HOTBOX, CSG_HEADER_NODE_PANE_TOOLBAR_GROUP, "button", "titlebar-extension-shortcut",
		"agy-button agy-button-icon-lg inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 h-7 w-7 shrink-0 flex items-center justify-center rounded-lg group bg-transparent text-secondary-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary", "",
		1753.0f, 42.0f, 28.0f, 28.0f, CSG_HEADER_EV_HOTBOX_SHORTCUT, CSG_HEADER_EVMASK_CLICK
	},
	{
		CSG_HEADER_NODE_BTN_USAGE_TOGGLE, CSG_HEADER_NODE_PANE_TOOLBAR_GROUP, "button", "agy-sidebar-usage-toggle-btn",
		"agy-button agy-button-icon-lg h-7 w-7 shrink-0 rounded-lg", "",
		1723.0f, 43.0f, 26.0f, 26.0f, 0, 0
	},
	{
		CSG_HEADER_NODE_TITLEBAR_USAGE_TOGGLE, CSG_HEADER_NODE_PANE_TOOLBAR_GROUP, "button", "titlebar-usage-toggle",
		"agy-button agy-button-icon-lg h-7 w-7 shrink-0 rounded-lg", "",
		1723.0f, 43.0f, 26.0f, 26.0f, 0, 0
	},
	{
		CSG_HEADER_NODE_BTN_OPEN_EDITOR, CSG_HEADER_NODE_PANE_TOOLBAR_GROUP, "button", "titlebar-open-editor",
		"agy-button agy-button-icon-lg h-7 w-7 shrink-0 rounded-lg", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	{
		CSG_HEADER_NODE_BTN_TOGGLE_OVERVIEW, CSG_HEADER_NODE_PANE_TOOLBAR_GROUP, "button", "toggle-overview-panel",
		"agy-button agy-button-icon-lg h-7 w-7 shrink-0 rounded-lg", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	{
		CSG_HEADER_NODE_TOP_RIGHT_CLUSTER, CSG_HEADER_NODE_HEADER_ROW, "div", "top-right-cluster",
		"absolute right-0 z-50 flex items-center shrink-0", "",
		1796.5f, 36.0f, 32.5f, 40.0f, 0, 0
	},
	{
		CSG_HEADER_NODE_BTN_AUX_TOGGLE, CSG_HEADER_NODE_TOP_RIGHT_CLUSTER, "button", "toggle-aux-sidebar",
		"agy-button agy-button-icon-lg h-7 w-7 shrink-0 rounded-lg", "",
		1796.5f, 43.75f, 24.5f, 24.5f, CSG_HEADER_EV_TOGGLE_AUX_PANEL, CSG_HEADER_EVMASK_CLICK
	},
	/* parity/dom/menus/diffs/13_header_more_menu.json added[0..3] (1577,38,180x37) */
	{
		CSG_HEADER_NODE_MORE_MENU_PRESENT, CSG_HEADER_NODE_ROOT, "div", "header-more-menu-presentation",
		"csg-header-more-menu", "",
		1575.0f, 38.0f, 182.0f, 37.0f, 0, 0
	},
	{
		CSG_HEADER_NODE_MORE_MENU_POPUP, CSG_HEADER_NODE_MORE_MENU_PRESENT, "div", "header-more-menu-popup",
		"csg-header-more-menu-list", "",
		1580.0f, 43.0f, 172.0f, 27.0f, 0, 0
	},
	{
		CSG_HEADER_NODE_MORE_MENU_GROUP, CSG_HEADER_NODE_MORE_MENU_POPUP, "div", "header-more-menu-group",
		"csg-header-more-menu-group", "",
		1580.0f, 43.0f, 172.0f, 27.0f, 0, 0
	},
	{
		CSG_HEADER_NODE_MORE_MENU_PLUGINS, CSG_HEADER_NODE_MORE_MENU_GROUP, "button", "header-more-menu-plugins",
		"csg-header-more-menuitem", "Plugins",
		1580.0f, 43.0f, 172.0f, 27.0f, CSG_HEADER_EV_MORE_MENU_PLUGINS, CSG_HEADER_EVMASK_CLICK
	},
	/* geom[889..890] aux side-panel strip */
	{
		CSG_HEADER_NODE_AUX_TAB_STRIP, CSG_HEADER_NODE_ROOT, "div", "side-panel-strip",
		"agy-layout-vars shrink-0 flex items-center gap-0.5 border-b pl-1.5", "",
		1829.0f, 0.0f, 628.8f, 40.0f, 0, 0
	},
	{
		CSG_HEADER_NODE_AUX_TAB_SCROLLER, CSG_HEADER_NODE_AUX_TAB_STRIP, "div", "side-panel-tab-strip-scroller",
		"flex items-center overflow-x-auto select-none scrollbar-none min-w-0 gap-px py-1", "",
		1834.25f, 15.5f, 0.0f, 8.0f, CSG_HEADER_EV_SELECT_TAB, CSG_HEADER_EVMASK_CLICK
	},
	{
		CSG_HEADER_NODE_AUX_TRAILING_TABS, CSG_HEADER_NODE_AUX_TAB_STRIP, "div", "side-panel-custom-trailing-tabs",
		"flex items-center gap-0.5 shrink-0 border-l border-border pl-1", "",
		1868.0f, 5.5f, 32.0f, 28.0f, 0, 0
	}
};

/*
 * Shared 41 CSS custom properties matching src/uikit/shell/csg_uikit_shell.c.
 */
static const csg_uikit_token_t k_header_tokens[] = {
	{ "--background",              "#070708" },
	{ "--color-background",        "#070708" },
	{ "--foreground",              "#FFFFFF" },
	{ "--primary",                 "#2F71E3" },
	{ "--primary-foreground",      "#FFFFFF" },
	{ "--secondary",               "rgb(255 255 255 / 0.075)" },
	{ "--secondary-foreground",    "#BCBDC6" },
	{ "--muted",                   "rgb(255 255 255 / 0.042)" },
	{ "--muted-foreground",        "#87888F" },
	{ "--placeholder",             "#636470" },
	{ "--border",                  "rgb(255 255 255 / 0.06)" },
	{ "--card",                    "#131317" },
	{ "--card-border",             "rgb(255 255 255 / 0.08)" },
	{ "--sidebar",                 "#111114" },
	{ "--color-sidebar",           "#111114" },
	{ "--sidebar-secondary",       "rgb(255 255 255 / 0.09)" },
	{ "--sidebar-muted",           "rgb(255 255 255 / 0.048)" },
	{ "--shell",                   "#111114" },
	{ "--glass",                   "#131317" },
	{ "--glass-border",            "rgb(255 255 255 / 0.085)" },
	{ "--glass-highlight",         "rgb(255 255 255 / 0.085)" },
	{ "--cta",                     "#007acc" },
	{ "--cta-foreground",          "#ffffff" },
	{ "--scrim",                   "rgb(0 0 0 / 0.64)" },
	{ "--error",                   "#de5555" },
	{ "--warning",                 "#f3c949" },
	{ "--link",                    "#6a9fcb" },
	{ "--success",                 "#7aae66" },
	{ "--ease-expo-out",           "cubic-bezier(0.16, 1, 0.3, 1)" },
	{ "--ease-cubic-out",          "cubic-bezier(0.23, 1, 0.32, 1)" },
	{ "--font-weight-light",       "300" },
	{ "--font-weight-normal",      "400" },
	{ "--font-weight-medium",      "500" },
	{ "--font-weight-semibold",    "600" },
	{ "--font-weight-bold",        "700" },
	{ "--font-weight-black",       "900" },
	{ "--sidebar-width",           "0px" },
	{ "--aux-pane-width",          "0px" },
	{ "--max-conversation-width",  "48rem" },
	{ "--max-artifact-width",      "56rem" }
};

static const csg_uikit_event_binding_t k_header_events[] = {
	{ CSG_HEADER_EV_TOGGLE_SIDEBAR,    "click", "shell.toggle_sidebar" },
	{ CSG_HEADER_EV_OPEN_SEARCH,       "click", "shell.open_search" },
	{ CSG_HEADER_EV_MORE_ACTIONS,      "click", "header.more_actions" },
	{ CSG_HEADER_EV_HOTBOX_SHORTCUT,   "click", "header.hotbox_shortcut" },
	{ CSG_HEADER_EV_TOGGLE_AUX_PANEL,  "click", "shell.toggle_aux_panel" },
	{ CSG_HEADER_EV_MORE_MENU_PLUGINS, "click", "header.open_plugins" },
	{ CSG_HEADER_EV_SELECT_TAB,        "click", "header.select_tab" },
	{ CSG_HEADER_EV_CLOSE_TAB,         "click", "header.close_tab" },
	{ CSG_HEADER_EV_NEW_TAB,           "click", "header.new_tab" },
	{ CSG_HEADER_EV_BRAND_DROPDOWN,    "click", "chrome.app_logo_menu" },
	{ CSG_HEADER_EV_NAV_BACK,          "click", "header.nav_back" },
	{ CSG_HEADER_EV_NAV_FORWARD,       "click", "header.nav_forward" },
	{ CSG_HEADER_EV_WIN_MINIMIZE,      "click", "chrome.window_minimize" },
	{ CSG_HEADER_EV_WIN_MAXIMIZE,      "click", "chrome.window_maximize" },
	{ CSG_HEADER_EV_WIN_CLOSE,         "click", "chrome.window_close" }
};

/* Runtime-driven tabs: zero hardcoded project or conversation entries. */
static const csg_header_tab_t k_default_tabs_empty[1] = {
	{ "", CSG_HEADER_TAB_NEW_TAB, "", "", "", "", 0u, 0u, 0u, 0u }
};

/* Complete 43-row checklist registry: shell-header-0001..shell-header-0043 */
static const csg_header_anchor_t k_header_anchors[] = {
	{ "shell-header-0001", "titlebar-more-actions",            "parity/dom/menus/diffs/13_header_more_menu.json", "id=13_header_more_menu", 1u },
	{ "shell-header-0002", "header-more-menu-visual",          "parity/screenshots/13_header_more_menu.png",       "full viewport PNG",      1u },
	{ "shell-header-0003", "ask-question-header-icon",         "parity/reverse/bundles/main.js",                   "L17747",                 0u },
	{ "shell-header-0004", "ask-question-header-text",         "parity/reverse/bundles/main.js",                   "L17748",                 0u },
	{ "shell-header-0005", "cascade-system-message-toolbar",   "parity/reverse/bundles/main.js",                   "L17825",                 0u },
	{ "shell-header-0006", "changed-files-card-header",        "parity/reverse/bundles/main.js",                   "L17833",                 0u },
	{ "shell-header-0007", "coordinator-chat-header",          "parity/reverse/bundles/main.js",                   "L21969",                 0u },
	{ "shell-header-0008", "custom-mcp-server-add-header",     "parity/reverse/bundles/main.js",                   "L21421",                 0u },
	{ "shell-header-0009", "customizations-offline-back-button","parity/reverse/bundles/main.js",                  "L21366",                 0u },
	{ "shell-header-0010", "inline-artifact-comment-header",   "parity/reverse/bundles/main.js",                   "L17592",                 0u },
	{ "shell-header-0011", "media-modal-header",               "parity/reverse/bundles/main.js",                   "L6322",                  0u },
	{ "shell-header-0012", "media-overflow-menu",              "parity/reverse/bundles/main.js",                   "L8495",                  0u },
	{ "shell-header-0013", "media-viewport-toolbar",           "parity/reverse/bundles/main.js",                   "L17131",                 0u },
	{ "shell-header-0014", "menu-section-header",              "parity/reverse/bundles/main.js",                   "L8173",                  0u },
	{ "shell-header-0015", "new-tab-card-extensions",          "parity/reverse/bundles/main.js",                   "L23344",                 0u },
	{ "shell-header-0016", "new-tab-search-input",             "parity/reverse/bundles/main.js",                   "L23339",                 0u },
	{ "shell-header-0017", "overflow-menu",                    "parity/reverse/bundles/main.js",                   "L8495",                  0u },
	{ "shell-header-0018", "overview-panel-host-header",       "parity/reverse/bundles/main.js",                   "L22015",                 0u },
	{ "shell-header-0019", "pdf-floating-toolbar",             "parity/reverse/bundles/main.js",                   "L30859",                 0u },
	{ "shell-header-0020", "permission-app-header",            "parity/reverse/bundles/main.js",                   "L17914",                 0u },
	{ "shell-header-0021", "permission-workflow-header",       "parity/reverse/bundles/main.js",                   "L17914",                 0u },
	{ "shell-header-0022", "preview-url-bar-open-new-tab",     "parity/reverse/bundles/main.js",                   "L13258",                 0u },
	{ "shell-header-0023", "project-header",                   "parity/reverse/bundles/main.js",                   "L22776",                 0u },
	{ "shell-header-0024", "project-header-actions",           "parity/reverse/bundles/main.js",                   "L22787",                 0u },
	{ "shell-header-0025", "project-header-badge",             "parity/reverse/bundles/main.js",                   "L22786",                 0u },
	{ "shell-header-0026", "project-header-container",         "parity/reverse/bundles/main.js",                   "L22781",                 0u },
	{ "shell-header-0027", "project-header-icon",              "parity/reverse/bundles/main.js",                   "L22784",                 0u },
	{ "shell-header-0028", "running-action-bar",               "parity/reverse/bundles/main.js",                   "L15058",                 0u },
	{ "shell-header-0029", "section-header",                   "parity/reverse/bundles/main.js",                   "L7815",                  0u },
	{ "shell-header-0030", "side-panel-custom-extra-header",   "parity/reverse/bundles/main.js",                   "L23399",                 0u },
	{ "shell-header-0031", "side-panel-custom-trailing-tabs",  "parity/reverse/bundles/main.js",                   "L23399",                 0u },
	{ "shell-header-0032", "side-panel-new-tab-view",          "parity/reverse/bundles/main.js",                   "L23337",                 0u },
	{ "shell-header-0033", "side-question-tab-header-name",    "parity/reverse/bundles/main.js",                   "L23133",                 0u },
	{ "shell-header-0034", "side-question-tab-header-prefix",  "parity/reverse/bundles/main.js",                   "L23133",                 0u },
	{ "shell-header-0035", "side-question-tab-header-title",   "parity/reverse/bundles/main.js",                   "L23133",                 0u },
	{ "shell-header-0036", "side-question-toolbar-button",     "parity/reverse/bundles/main.js",                   "L20383",                 0u },
	{ "shell-header-0037", "sidebar-header-logo",              "parity/reverse/bundles/main.js",                   "L23577",                 1u },
	{ "shell-header-0038", "sidebar-header-wordmark",          "parity/reverse/bundles/main.js",                   "L23597",                 0u },
	{ "shell-header-0039", "toolbar-download-button",          "parity/reverse/bundles/main.js",                   "L31190",                 0u },
	{ "shell-header-0040", "toolbar-fit-mode-button",          "parity/reverse/bundles/main.js",                   "L30845",                 0u },
	{ "shell-header-0041", "toolbar-overflow-trigger",         "parity/reverse/bundles/main.js",                   "L30848",                 0u },
	{ "shell-header-0042", "toolbar-text-selection-button",    "parity/reverse/bundles/main.js",                   "L30846",                 0u },
	{ "shell-header-0043", "toolbar-thumbnail-sidebar-button", "parity/reverse/bundles/main.js",                   "L30838",                 0u }
};

static const char *const k_tab_kind_names[] = {
	"workspace",
	"agent",
	"file",
	"side_question",
	"terminal",
	"browser",
	"new_tab"
};

static const csg_uikit_surface_t k_header_surface = {
	"header",
	k_header_nodes,
	sizeof(k_header_nodes) / sizeof(k_header_nodes[0]),
	k_header_tokens,
	sizeof(k_header_tokens) / sizeof(k_header_tokens[0]),
	k_header_events,
	sizeof(k_header_events) / sizeof(k_header_events[0])
};

const csg_uikit_surface_t *csg_uikit_header_surface(void) {
	return &k_header_surface;
}

const csg_uikit_node_t *csg_uikit_header_find_node(uint16_t id) {
	for (size_t i = 0; i < k_header_surface.node_count; i++) {
		if (k_header_nodes[i].id == id) {
			return &k_header_nodes[i];
		}
	}
	return NULL;
}

const char *csg_uikit_header_find_token(const char *css_var) {
	if (!css_var) return NULL;
	for (size_t i = 0; i < k_header_surface.token_count; i++) {
		if (strcmp(k_header_tokens[i].css_var, css_var) == 0) {
			return k_header_tokens[i].value;
		}
	}
	return NULL;
}

const csg_uikit_event_binding_t *csg_uikit_header_find_event(uint16_t event_id) {
	for (size_t i = 0; i < k_header_surface.event_count; i++) {
		if (k_header_events[i].event_id == event_id) {
			return &k_header_events[i];
		}
	}
	return NULL;
}

const csg_header_tab_t *csg_uikit_header_default_tabs(size_t *out_count) {
	if (out_count) {
		*out_count = 0u;
	}
	return k_default_tabs_empty;
}

const csg_header_anchor_t *csg_uikit_header_anchors(size_t *out_count) {
	if (out_count) {
		*out_count = sizeof(k_header_anchors) / sizeof(k_header_anchors[0]);
	}
	return k_header_anchors;
}

const char *csg_uikit_header_tab_kind_name(csg_header_tab_kind_t kind) {
	unsigned idx = (unsigned)kind;
	if (idx >= (sizeof(k_tab_kind_names) / sizeof(k_tab_kind_names[0]))) {
		return "file";
	}
	return k_tab_kind_names[idx];
}

const char *csg_uikit_header_brand_logo_path(void) {
	return CSG_HEADER_BRAND_LOGO_PATH;
}

const char *csg_uikit_header_brand_logo_symbol(void) {
	return CSG_HEADER_BRAND_LOGO_SYMBOL;
}
