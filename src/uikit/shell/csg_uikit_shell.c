#include "uikit/shell/csg_uikit_shell.h"

#include <string.h>

/*
 * Static-const shell surface descriptor.
 * Every rect is taken directly from parity/dom/geometry.json (viewport 1829x983).
 * Every CSS variable is taken directly from parity/css/custom_properties.json.
 * Greeting text uses i18n key 2438941963566848969 from parity/assets/fetched/i18n/en.json
 * ("Welcome back, $FIRST_NAME$. Where should we pick up?") with $FIRST_NAME$ = "Darcy".
 */

static const csg_uikit_node_t k_shell_nodes[] = {
{
		CSG_SHELL_NODE_ROOT, 0, "div", "root",
		"", "",
		0.0f, 36.0f, 1829.0f, 947.0f, 0, 0
	},
	{
		CSG_SHELL_NODE_VIEWPORT, CSG_SHELL_NODE_ROOT, "div", "csg-viewport",
		"relative w-screen h-[100dvh] overflow-hidden flex flex-col", "",
		0.0f, 36.0f, 1829.0f, 947.0f, 0, 0
	},
	{
		CSG_SHELL_NODE_THEME_ROOT, CSG_SHELL_NODE_VIEWPORT, "div", "csg-theme-root",
		"h-full w-full dark", "",
		0.0f, 36.0f, 1829.0f, 947.0f, 0, 0
	},
	{
		CSG_SHELL_NODE_AGY_SHELL, CSG_SHELL_NODE_THEME_ROOT, "div", "agy-shell",
		"agy-shell self-start h-full w-full flex flex-col", "",
		0.0f, 36.0f, 1829.0f, 947.0f, 0, 0
	},
	{
		CSG_SHELL_NODE_INSET_SHELL, CSG_SHELL_NODE_AGY_SHELL, "div", "agy-inset-shell",
		"flex-1 flex min-w-0 min-h-0 relative agy-inset-shell", "",
		0.0f, 36.0f, 1829.0f, 947.0f, 0, 0
	},
	{
		CSG_SHELL_NODE_SIDEBAR_SPLIT, CSG_SHELL_NODE_INSET_SHELL, "div", "sidebar-split",
		"relative flex w-full h-full outline-none", "",
		0.0f, 36.0f, 1829.0f, 947.0f, 0, 0
	},
	{
		CSG_SHELL_NODE_SIDEBAR_PANE, CSG_SHELL_NODE_SIDEBAR_SPLIT, "aside", "sidebar-pane",
		"h-full w-full flex flex-col pb-2 bg-sidebar", "",
		0.0f, 36.0f, 256.0f, 947.0f, 0, 0
	},
	{
		CSG_SHELL_NODE_SIDEBAR_TOP_SPACER, CSG_SHELL_NODE_SIDEBAR_PANE, "div", "sidebar-top-spacer",
		"shrink-0 flex items-center pr-2", "",
		0.0f, 36.0f, 256.0f, 40.0f, 0, 0
	},
	{
		CSG_SHELL_NODE_SIDEBAR_NAV, CSG_SHELL_NODE_SIDEBAR_PANE, "div", "sidebar-navigation-items",
		"flex flex-col gap-1", "",
		8.0f, 76.0f, 240.0f, 104.0f, 0, 0
	},
	{
		CSG_SHELL_NODE_BTN_NEW_CONV, CSG_SHELL_NODE_SIDEBAR_NAV, "a", "new-conversation-button",
		"agy-button agy-button-custom bg-transparent text-foreground", "New Conversation",
		8.0f, 76.0f, 240.0f, 32.0f, CSG_SHELL_EV_NEW_CONVERSATION, CSG_SHELL_EVMASK_CLICK
	},
	{
		CSG_SHELL_NODE_BTN_AUTOMATIONS, CSG_SHELL_NODE_SIDEBAR_NAV, "button", "automations-button",
		"agy-button agy-button-custom bg-transparent text-foreground", "Automations",
		8.0f, 112.0f, 240.0f, 32.0f, CSG_SHELL_EV_NAV_AUTOMATIONS, CSG_SHELL_EVMASK_CLICK
	},
	{
		CSG_SHELL_NODE_BTN_PLUGINS, CSG_SHELL_NODE_SIDEBAR_NAV, "a", "plugins-button",
		"agy-button agy-button-custom bg-transparent text-foreground", "Plugins",
		8.0f, 148.0f, 240.0f, 32.0f, CSG_SHELL_EV_NAV_PLUGINS, CSG_SHELL_EVMASK_CLICK
	},
	{
		CSG_SHELL_NODE_SIDEBAR_DIVIDER, CSG_SHELL_NODE_SIDEBAR_PANE, "div", "sidebar-divider",
		"mt-3 h-px shrink-0", "",
		0.0f, 192.0f, 256.0f, 0.0f, 0, 0
	},
	{
		CSG_SHELL_NODE_SIDEBAR_LIST, CSG_SHELL_NODE_SIDEBAR_PANE, "div", "conversation-list-sidebar",
		"relative w-full h-full overflow-y-auto overscroll-none outline-none px-2", "",
		0.0f, 204.0f, 256.0f, 715.0f, 0, 0
	},
	{
		CSG_SHELL_NODE_SECTION_PROJECTS, CSG_SHELL_NODE_SIDEBAR_LIST, "h2", "projects-section-header",
		"text-xs select-none m-0 text-muted-foreground font-medium", "Projects",
		16.0f, 208.0f, 68.81f, 18.0f, CSG_SHELL_EV_TOGGLE_PROJECTS, CSG_SHELL_EVMASK_CLICK
	},
	{
		CSG_SHELL_NODE_SECTION_CONVS, CSG_SHELL_NODE_SIDEBAR_LIST, "h2", "conversations-section-header",
		"text-xs select-none m-0 text-muted-foreground font-medium", "Conversations",
		16.0f, 250.0f, 107.34f, 18.0f, CSG_SHELL_EV_TOGGLE_CONVS, CSG_SHELL_EVMASK_CLICK
	},
	{
		CSG_SHELL_NODE_SIDEBAR_FOOTER, CSG_SHELL_NODE_SIDEBAR_PANE, "div", "sidebar-footer",
		"flex flex-col gap-px pt-2 px-2", "",
		0.0f, 931.0f, 256.0f, 44.0f, 0, 0
	},
	{
		CSG_SHELL_NODE_BTN_ACCOUNT_FOOTER, CSG_SHELL_NODE_SIDEBAR_FOOTER, "button", "sidebar-account-footer-button",
		"agy-button agy-button-custom bg-transparent text-foreground", "Darcy Reed",
		8.0f, 939.0f, 240.0f, 36.0f, 0, 0
	},
	{
		CSG_SHELL_NODE_MAIN_SHEET, CSG_SHELL_NODE_SIDEBAR_SPLIT, "div", "main-sheet",
		"agy-sheet relative z-0 flex-1 flex flex-col min-w-0 min-h-0 overflow-x-clip h-full bg-transparent", "",
		257.0f, 36.0f, 1564.0f, 947.0f, 0, 0
	},
	{
		CSG_SHELL_NODE_TITLEBAR_TOOLBAR, CSG_SHELL_NODE_MAIN_SHEET, "div", "pane-titlebar-toolbar",
		"agy-layout-vars flex items-center justify-end shrink-0", "",
		1721.0f, 42.0f, 60.0f, 28.0f, 0, 0
	},
	{
		CSG_SHELL_NODE_BTN_MORE_ACTIONS, CSG_SHELL_NODE_TITLEBAR_TOOLBAR, "button", "titlebar-more-actions",
		"agy-button agy-button-icon-lg h-7 w-7 shrink-0 rounded-lg", "",
		0.0f, 0.0f, 0.0f, 0.0f, CSG_SHELL_EV_MORE_ACTIONS, CSG_SHELL_EVMASK_CLICK
	},
	{
		CSG_SHELL_NODE_HOME_SURFACE, CSG_SHELL_NODE_MAIN_SHEET, "main", "agy-home",
		"agy-home relative isolate w-full flex-1 min-h-0 flex flex-col items-center overflow-hidden rounded-xl border border-border", "",
		257.0f, 76.0f, 1564.0f, 907.0f, 0, 0
	},
	{
		CSG_SHELL_NODE_HOME_SCROLL, CSG_SHELL_NODE_HOME_SURFACE, "div", "home-scroll",
		"relative z-[1] w-full flex-1 min-h-0 overflow-y-auto flex flex-col items-center justify-center px-4 gap-6 pt-6 pb-4", "",
		258.0f, 77.0f, 1563.0f, 379.0f, 0, 0
	},
	{
		CSG_SHELL_NODE_HOME_GREETING, CSG_SHELL_NODE_HOME_SCROLL, "div", "home-greeting",
		"flex flex-col items-center select-none", "",
		905.0f, 186.5f, 268.98f, 168.0f, 0, 0
	},
	{
		CSG_SHELL_NODE_HOME_GREETING_MARK, CSG_SHELL_NODE_HOME_GREETING, "svg", "home-greeting-mark",
		"home-greeting-mark text-foreground transition-all", "",
		983.48f, 186.5f, 112.0f, 112.0f, 0, 0
	},
	{
		CSG_SHELL_NODE_HOME_GREETING_TITLE, CSG_SHELL_NODE_HOME_GREETING, "h1", "home-greeting-title",
		"home-greeting-title text-3xl font-normal tracking-tight text-center text-foreground", "Welcome back, Darcy. Where should we pick up?",
		905.0f, 322.5f, 268.98f, 32.0f, 0, 0
	},
	{
		CSG_SHELL_NODE_COMPOSER_DOCK, CSG_SHELL_NODE_HOME_SURFACE, "div", "csg-slot-composer",
		"relative z-[1] shrink-0 w-full flex flex-col items-center px-4 pb-6", "",
		258.0f, 811.0f, 1563.0f, 172.0f, 0, 0
	},
	{
		CSG_SHELL_NODE_COMPOSER_BOX, CSG_SHELL_NODE_COMPOSER_DOCK, "div", "agent-input-box",
		"csg-composer-frame flex flex-col", "",
		655.5f, 873.0f, 768.0f, 86.0f, 0, 0
	},
	{
		CSG_SHELL_NODE_AUX_PANEL, CSG_SHELL_NODE_SIDEBAR_SPLIT, "aside", "aux-side-panel",
		"h-full w-full flex flex-col bg-sidebar browser-hole-ancestor", "",
		1829.0f, 36.0f, 0.0f, 947.0f, 0, 0
	},
	{
		CSG_SHELL_NODE_TOP_LEFT_CLUSTER, CSG_SHELL_NODE_INSET_SHELL, "div", "top-left-cluster",
		"absolute left-0 top-0 flex items-center shrink-0 z-50", "",
		0.0f, 36.0f, 202.0f, 40.0f, 0, 0
	},
	{
		CSG_SHELL_NODE_APP_LOGO_TRIGGER, CSG_SHELL_NODE_TOP_LEFT_CLUSTER, "button", "app-logo-menu-trigger",
		"agy-button inline-flex items-center gap-0.5 px-1.5 h-7 rounded-lg", "",
		16.0f, 42.0f, 42.0f, 28.0f, 0, 0
	},
	{
		CSG_SHELL_NODE_BTN_SIDEBAR_TOGGLE, CSG_SHELL_NODE_TOP_LEFT_CLUSTER, "button", "sidebar-toggle",
		"agy-button agy-button-icon-lg h-7 w-7 shrink-0 rounded-lg", "",
		70.0f, 42.0f, 28.0f, 28.0f, CSG_SHELL_EV_TOGGLE_SIDEBAR, CSG_SHELL_EVMASK_CLICK
	},
	{
		CSG_SHELL_NODE_BTN_SEARCH, CSG_SHELL_NODE_TOP_LEFT_CLUSTER, "button", "sidebar-search-button",
		"agy-button agy-button-icon-lg h-7 w-7 shrink-0 rounded-lg", "",
		174.0f, 42.0f, 28.0f, 28.0f, CSG_SHELL_EV_OPEN_SEARCH, CSG_SHELL_EVMASK_CLICK
	},
	{
		CSG_SHELL_NODE_TOP_TABSTRIP, CSG_SHELL_NODE_VIEWPORT, "div", "agy-browser-tabstrip",
		"csg-top-tabstrip", "",
		0.0f, 0.0f, 1829.0f, 36.0f, 0, 0
	},
	{
		CSG_SHELL_NODE_BTN_AUX_TOGGLE, CSG_SHELL_NODE_MAIN_SHEET, "button", "toggle-aux-sidebar",
		"agy-button agy-button-icon-lg h-7 w-7 shrink-0 rounded-lg", "",
		1785.0f, 42.0f, 28.0f, 28.0f, CSG_SHELL_EV_TOGGLE_AUX_PANEL, CSG_SHELL_EVMASK_CLICK
	},
	{
		36u, CSG_SHELL_NODE_ROOT, "style", "agy-theme-style",
		"", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	{
		37u, CSG_SHELL_NODE_ROOT, "canvas", "agy-bg-canvas",
		"", "",
		0.0f, 0.0f, 1829.0f, 983.0f, 0, 0
	},
	{
		38u, CSG_SHELL_NODE_ROOT, "symbol", "csg-icon-72",
		"", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	{
		39u, CSG_SHELL_NODE_ROOT, "symbol", "csg-icon-70",
		"", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	{
		40u, CSG_SHELL_NODE_ROOT, "symbol", "csg-icon-33",
		"", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	{
		41u, CSG_SHELL_NODE_ROOT, "symbol", "csg-icon-00",
		"", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	{
		42u, CSG_SHELL_NODE_ROOT, "symbol", "csg-icon-01",
		"", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	{
		43u, CSG_SHELL_NODE_ROOT, "symbol", "csg-icon-02",
		"", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	{
		44u, CSG_SHELL_NODE_ROOT, "symbol", "csg-icon-04",
		"", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	{
		45u, CSG_SHELL_NODE_ROOT, "symbol", "csg-icon-05",
		"", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	{
		46u, CSG_SHELL_NODE_ROOT, "symbol", "csg-icon-76",
		"", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	{
		47u, CSG_SHELL_NODE_ROOT, "symbol", "csg-icon-77",
		"", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	{
		48u, CSG_SHELL_NODE_ROOT, "symbol", "csg-icon-78",
		"", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	{
		49u, CSG_SHELL_NODE_ROOT, "symbol", "csg-icon-82",
		"", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	{
		50u, CSG_SHELL_NODE_ROOT, "symbol", "csg-icon-84",
		"", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	{
		51u, CSG_SHELL_NODE_ROOT, "symbol", "csg-icon-85",
		"", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	{
		52u, CSG_SHELL_NODE_ROOT, "symbol", "csg-icon-86",
		"", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	{
		53u, CSG_SHELL_NODE_ROOT, "symbol", "csg-icon-87",
		"", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	{
		54u, CSG_SHELL_NODE_ROOT, "button", "tabstrip-new-tab",
		"", "",
		14.0f, 4.5f, 26.0f, 26.0f, 0, 0
	},
	{
		56u, CSG_SHELL_NODE_ROOT, "button", "window-control-minimize",
		"", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	{
		57u, CSG_SHELL_NODE_ROOT, "button", "window-control-maximize",
		"", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	{
		58u, CSG_SHELL_NODE_ROOT, "button", "window-control-close",
		"", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	{
		61u, CSG_SHELL_NODE_ROOT, "div", "sidebar-pane-wrap",
		"", "",
		0.0f, 36.0f, 256.0f, 947.0f, 0, 0
	},
	{
		63u, CSG_SHELL_NODE_ROOT, "div", "csg-projects-list",
		"", "",
		8.0f, 234.0f, 230.0f, 0.0f, 0, 0
	},
	{
		64u, CSG_SHELL_NODE_ROOT, "div", "csg-conversations-list",
		"", "",
		8.0f, 272.0f, 230.0f, 0.0f, 0, 0
	},
	{
		65u, CSG_SHELL_NODE_ROOT, "span", "sidebar-account-avatar",
		"", "",
		18.0f, 945.0f, 24.0f, 24.0f, 0, 0
	},
	{
		66u, CSG_SHELL_NODE_ROOT, "span", "sidebar-account-name",
		"", "",
		50.0f, 948.88f, 39.97f, 16.25f, 0, 0
	},
	{
		67u, CSG_SHELL_NODE_ROOT, "span", "sidebar-account-tier",
		"", "",
		94.97f, 948.88f, 36.16f, 16.25f, 0, 0
	},
	{
		68u, CSG_SHELL_NODE_ROOT, "span", "sidebar-account-chevron",
		"", "",
		224.0f, 950.0f, 14.0f, 14.0f, 0, 0
	},
	{
		69u, CSG_SHELL_NODE_TITLEBAR_TOOLBAR, "button", "titlebar-edit-button",
		"agy-button agy-button-icon-lg h-7 w-7 shrink-0 rounded-lg", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	{
		70u, CSG_SHELL_NODE_ROOT, "lineargradient", "jb-cone",
		"", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	{
		71u, CSG_SHELL_NODE_ROOT, "lineargradient", "jb-filter",
		"", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	{
		72u, CSG_SHELL_NODE_ROOT, "radialgradient", "jb-ember",
		"", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	{
		74u, CSG_SHELL_NODE_ROOT, "div", "csg-slot-chat",
		"", "",
		258.0f, 456.0f, 1563.0f, 355.0f, 0, 0
	},
	{
		75u, CSG_SHELL_NODE_ROOT, "div", "holiday-snow-overlay",
		"", "",
		655.5f, 873.0f, 768.0f, 86.0f, 0, 0
	},
	{
		76u, CSG_SHELL_NODE_ROOT, "div", "csg-composer-workspace-bar",
		"", "",
		655.5f, 825.0f, 768.0f, 32.0f, 0, 0
	},
	{
		77u, CSG_SHELL_NODE_ROOT, "button", "csg-workspace-picker",
		"", "",
		812.13f, 825.0f, 144.16f, 28.0f, 0, 0
	},
	{
		78u, CSG_SHELL_NODE_ROOT, "span", "csg-workspace-label",
		"", "",
		840.13f, 829.91f, 88.16f, 18.19f, 0, 0
	},
	{
		79u, CSG_SHELL_NODE_ROOT, "button", "csg-branch-picker",
		"", "",
		960.28f, 825.0f, 85.41f, 28.0f, 0, 0
	},
	{
		80u, CSG_SHELL_NODE_ROOT, "span", "csg-branch-label",
		"", "",
		988.28f, 829.91f, 29.41f, 18.19f, 0, 0
	},
	{
		81u, CSG_SHELL_NODE_ROOT, "canvas", "csg-snow-canvas",
		"", "",
		639.5f, 772.0f, 800.0f, 124.0f, 0, 0
	},
	{
		82u, CSG_SHELL_NODE_ROOT, "div", "holiday-frost-overlay",
		"", "",
		656.5f, 874.0f, 766.0f, 84.0f, 0, 0
	},
	{
		83u, CSG_SHELL_NODE_ROOT, "canvas", "csg-frost-canvas",
		"", "",
		656.5f, 874.0f, 766.0f, 84.0f, 0, 0
	},
	{
		84u, CSG_SHELL_NODE_ROOT, "input", "csg-shell-prompt",
		"", "",
		660.5f, 878.0f, 758.0f, 40.0f, 0, 0
	},
	{
		85u, CSG_SHELL_NODE_ROOT, "radialgradient", "csg-gem-r",
		"", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	{
		86u, CSG_SHELL_NODE_ROOT, "lineargradient", "csg-gem-sparkle",
		"", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	{
		87u, CSG_SHELL_NODE_ROOT, "radialgradient", "csg-gem-y",
		"", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	{
		88u, CSG_SHELL_NODE_ROOT, "radialgradient", "csg-gem-g",
		"", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	{
		89u, CSG_SHELL_NODE_ROOT, "radialgradient", "csg-gem-b",
		"", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	{
		90u, CSG_SHELL_NODE_ROOT, "button", "csg-shell-mic",
		"", "",
		1352.5f, 922.0f, 28.0f, 28.0f, 0, 0
	},
	{
		91u, CSG_SHELL_NODE_ROOT, "button", "csg-shell-send",
		"", "",
		1382.5f, 922.0f, 28.0f, 28.0f, 0, 0
	},
	{
		92u, CSG_SHELL_NODE_ROOT, "div", "aux-side-panel-wrap",
		"", "",
		1829.0f, 36.0f, 0.0f, 947.0f, 0, 0
	},
	{
		93u, CSG_SHELL_NODE_ROOT, "div", "csg-slot-aux",
		"", "",
		1829.0f, 36.0f, 0.0f, 939.0f, 0, 0
	},
	{
		94u, CSG_SHELL_NODE_ROOT, "div", "csg-slot-menus",
		"", "",
		0.0f, 983.0f, 1829.0f, 0.0f, 0, 0
	},
	{
		95u, CSG_SHELL_NODE_ROOT, "div", "csg-slot-settings",
		"", "",
		0.0f, 983.0f, 1829.0f, 0.0f, 0, 0
	},
	{
		98u, CSG_SHELL_NODE_ROOT, "button", "titlebar-extension-shortcut",
		"", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	{
		100u, CSG_SHELL_NODE_ROOT, "button", "window-control-install",
		"", "",
		1795.00f, 5.50f, 24.00f, 24.00f, 0, 0
	},
	{
		101u, CSG_SHELL_NODE_ROOT, "button", "titlebar-open-editor",
		"", "",
		1753.0f, 42.0f, 28.0f, 28.0f, 0, 0
	},
	{
		103u, CSG_SHELL_NODE_ROOT, "button", "holiday-frost-dismiss-button",
		"", "",
		1415.5f, 776.0f, 20.0f, 20.0f, 0, 0
	},
	{
		104u, CSG_SHELL_NODE_ROOT, "div", "agy-account-menu",
		"", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	{
		105u, CSG_SHELL_NODE_ROOT, "button", "sidebar-add-project-button",
		"", "",
		214.0f, 207.0f, 20.0f, 20.0f, 0, 0
	},
	{
		106u, CSG_SHELL_NODE_ROOT, "div", "sidebar-sash",
		"", "",
		252.0f, 36.0f, 8.0f, 947.0f, 0, 0
	},
	{
		107u, CSG_SHELL_NODE_ROOT, "div", "aux-pane-split",
		"", "",
		257.0f, 36.0f, 1572.0f, 947.0f, 0, 0
	},
	{
		108u, CSG_SHELL_NODE_ROOT, "div", "titlebar-service-announcement-slot",
		"", "",
		257.0f, 54.0f, 1460.0f, 4.0f, 0, 0
	},
	{
		109u, CSG_SHELL_NODE_ROOT, "div", "antigravity.agentSidePanelInputBox",
		"", "",
		655.5f, 873.0f, 768.0f, 86.0f, 0, 0
	},
	{
		110u, CSG_SHELL_NODE_SIDEBAR_FOOTER, "button", "settings-button",
		"agy-button agy-button-custom bg-transparent text-foreground", "Settings",
		0.0f, 0.0f, 0.0f, 0.0f, CSG_SHELL_EV_OPEN_SETTINGS, CSG_SHELL_EVMASK_CLICK
	},
	{
		111u, CSG_SHELL_NODE_SIDEBAR_TOP_SPACER, "span", "sidebar-header-wordmark",
		"sr-only font-semibold truncate text-[15px]", "Antigravity",
		-1.0f, 50.0f, 14.0f, 12.0f, 0, 0
	},
	{
		112u, CSG_SHELL_NODE_COMPOSER_DOCK, "button", "csg-composer-seasonal-hat",
		"", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	{
		113u, CSG_SHELL_NODE_ROOT, "div", "ssh-machine-switcher-menu",
		"", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	{
		114u, CSG_SHELL_NODE_ROOT, "div", "ssh-machine-switcher-status",
		"flex items-center gap-1.5 px-2 py-1 text-sm text-muted-foreground contain-inline-size", "Connected",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	{
		115u, CSG_SHELL_NODE_ROOT, "button", "ssh-machine-switcher-this-computer",
		"flex items-center gap-1.5 w-full px-2 py-1 text-sm text-foreground rounded-md hover:bg-secondary cursor-pointer", "This Computer",
		0.0f, 0.0f, 0.0f, 0.0f, CSG_SHELL_EV_SSH_SWITCH_LOCAL, CSG_SHELL_EVMASK_CLICK
	},
	{
		116u, CSG_SHELL_NODE_SIDEBAR_LIST, "button", "project-row-sidebar",
		"csg-conv-row w-full text-left", "",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		117u, CSG_SHELL_NODE_SIDEBAR_LIST, "button", "conversation-row-sidebar",
		"csg-conv-row w-full text-left truncate", "",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		118u, CSG_SHELL_NODE_AUX_PANEL, "div", "side-panel-strip",
		"agy-layout-vars shrink-0 flex items-center gap-0.5 border-b pl-1.5", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	{
		119u, 118u, "div", "side-panel-tab-strip-scroller",
		"flex items-center overflow-x-auto select-none scrollbar-none min-w-0 gap-px py-1", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	{
		120u, CSG_SHELL_NODE_ROOT, "div", "csg-remote-trust-dialog",
		"agy-overlay csg-modal", "",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		121u, 120u, "div", "remote-trust-dialog",
		"agy-overlay csg-modal", "",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		122u, 120u, "section", "device-trust-prompt",
		"", "",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		123u, 122u, "span", "device-trust-badge",
		"", "",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		124u, 122u, "button", "pair-device-qr-btn",
		"csg-popover-item", "Pair Device (QR)",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		125u, 120u, "section", "remote-host-picker",
		"", "",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		126u, 125u, "span", "remote-connection-status",
		"", "",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		127u, 120u, "section", "holywisp-env-submenu",
		"", "",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		128u, 93u, "div", "aux-pane-overview",
		"", "Overview pane ready",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	{
		129u, 93u, "div", "aux-browser-pane",
		"", "",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		130u, CSG_SHELL_NODE_COMPOSER_DOCK, "button", "project-selector-trigger",
		"inline-flex items-center gap-1.5 px-2 py-1 rounded-full hover:bg-secondary text-secondary-foreground cursor-pointer", "cantseegravity",
		812.13f, 825.0f, 144.16f, 28.0f, 0, 0
	},
	{
		131u, CSG_SHELL_NODE_COMPOSER_DOCK, "button", "csg-remote-switcher",
		"inline-flex items-center gap-1.5 px-2 py-1 rounded-full hover:bg-secondary text-secondary-foreground cursor-pointer", "This Computer",
		663.5f, 825.0f, 144.63f, 28.0f, 0, 0
	},
	{
		132u, 131u, "button", "remote-host-switcher",
		"inline-flex items-center gap-1.5 px-2 py-1 rounded-full hover:bg-secondary text-secondary-foreground cursor-pointer", "This Computer",
		663.5f, 825.0f, 144.63f, 28.0f, 0, 0
	},
	{
		133u, 131u, "span", "csg-remote-label",
		"", "This Computer",
		691.5f, 829.91f, 88.63f, 18.19f, 0, 0
	},
	{
		134u, CSG_SHELL_NODE_BTN_NEW_CONV, "kbd", "new-conversation-shortcut",
		"sr-only", "Ctrl+Shift+O",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	{
		135u, CSG_SHELL_NODE_COMPOSER_DOCK, "button", "holiday-hat-button",
		"", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	{
		136u, CSG_SHELL_NODE_COMPOSER_DOCK, "div", "holiday-hat-card-wrapper",
		"", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	{
		137u, 136u, "div", "holiday-hat-card",
		"", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	{
		138u, 137u, "div", "holiday-hat-title",
		"", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	{
		139u, 137u, "div", "holiday-hat-subtitle",
		"", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	{
		140u, 137u, "button", "holiday-hat-close-button",
		"", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	{
		141u, 137u, "button", "holiday-hat-celebrate-button",
		"", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	{
		142u, CSG_SHELL_NODE_COMPOSER_DOCK, "div", "holiday-snow-ridge-hit",
		"", "",
		671.5f, 868.0f, 736.0f, 8.0f, 0, 0
	},
	{
		143u, CSG_SHELL_NODE_COMPOSER_DOCK, "div", "input-box-bottom-toolbar",
		"", "",
		660.5f, 918.0f, 758.0f, 36.0f, 0, 0
	},
	{
		144u, CSG_SHELL_NODE_COMPOSER_DOCK, "button", "branch-pill-trigger",
		"", "main",
		960.28f, 825.0f, 85.41f, 28.0f, 0, 0
	},
	{
		145u, 144u, "span", "branch-pill-label",
		"", "main",
		988.28f, 829.91f, 29.41f, 18.19f, 0, 0
	},
	{
		146u, 143u, "button", "add-context-button",
		"", "",
		664.5f, 922.0f, 28.0f, 28.0f, 0, 0
	},
	{
		147u, 143u, "button", "model-selector-trigger",
		"", "",
		696.5f, 922.0f, 226.73f, 28.0f, 0, 0
	},
	{
		148u, 147u, "span", "model-selector-trigger-label",
		"", "Orchestrator",
		720.5f, 931.7f, 72.66f, 8.59f, 0, 0
	},
	{
		149u, 143u, "button", "permissions-selector-trigger",
		"", "Turbo",
		1271.83f, 922.0f, 78.67f, 28.0f, 0, 0
	},
	{
		150u, 143u, "button", "send-button",
		"", "",
		1382.5f, 922.0f, 28.0f, 28.0f, 0, 0
	},
	{
		151u, 118u, "div", "newTab__empty",
		"", "",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		152u, 93u, "div", "aux-pane-terminal",
		"", "",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		153u, 93u, "div", "aux-pane-files",
		"", "",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		154u, 93u, "div", "aux-pane-plugins",
		"", "",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		155u, CSG_SHELL_NODE_SIDEBAR_FOOTER, "button", "csg-ssh-footer-btn",
		"", "SSH: devbox",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	{
		156u, CSG_SHELL_NODE_SIDEBAR_FOOTER, "button", "sidebar-ssh-host-button",
		"", "SSH: devbox",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	{
		157u, CSG_SHELL_NODE_TITLEBAR_TOOLBAR, "div", "titlebar-more-menu",
		"", "",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		158u, CSG_SHELL_NODE_TITLEBAR_TOOLBAR, "span", "breadcrumb-segment",
		"", "",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		159u, CSG_SHELL_NODE_HOME_SURFACE, "nav", "conversation-navigator",
		"", "",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		160u, 159u, "div", "conversation-navigator-group",
		"", "",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		161u, 160u, "button", "conversation-navigator-turn",
		"", "",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		162u, CSG_SHELL_NODE_HOME_SURFACE, "div", "csg-plugins-view",
		"", "",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		163u, 162u, "div", "customization-card",
		"", "",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		164u, 162u, "nav", "plugins-tabs",
		"", "",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		165u, 164u, "a", "plugins-tab-browse",
		"", "Marketplace",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		166u, 164u, "a", "plugins-tab-installed",
		"", "Installed",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		167u, 162u, "input", "customizations-search",
		"", "",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		168u, 162u, "button", "marketplace-filter-button",
		"", "",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		169u, 162u, "div", "customizations-marketplace",
		"", "",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		170u, CSG_SHELL_NODE_HOME_SURFACE, "div", "csg-floating-overview-host",
		"", "",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		172u, 169u, "section", "featured-carousel",
		"", "",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		173u, 172u, "div", "featured-carousel-eyebrow",
		"", "Featured",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		174u, 172u, "h2", "featured-carousel-headline",
		"", "Firebase",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		175u, 172u, "p", "featured-carousel-description",
		"", "",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		176u, 172u, "div", "featured-carousel-actions",
		"", "",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		177u, 176u, "button", "featured-carousel-primary-action",
		"", "Add",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		178u, CSG_SHELL_NODE_HOME_SURFACE, "div", "csg-automations-view",
		"", "",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		179u, 178u, "div", "sidecars-view",
		"", "",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		180u, 179u, "div", "sidecar-list-empty",
		"", "No automations yet",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		181u, CSG_SHELL_NODE_HOME_SURFACE, "button", "load-older-messages-button",
		"", "Load older messages",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		182u, CSG_SHELL_NODE_HOME_SURFACE, "div", "user-message",
		"", "",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		183u, CSG_SHELL_NODE_HOME_SURFACE, "div", "agent-response",
		"", "",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		184u, 179u, "button", "sidecar-create-with-prompt",
		"", "Create with Prompt",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		185u, 179u, "button", "sidecar-new-button",
		"", "New",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		186u, CSG_SHELL_NODE_HOME_SURFACE, "div", "agy-split-drop-overlay",
		"", "",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		187u, CSG_SHELL_NODE_HOME_SURFACE, "div", "csg-split-stage",
		"", "",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		188u, 187u, "div", "csg-split-primary",
		"", "",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		189u, 187u, "div", "csg-split-pane",
		"", "",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		190u, CSG_SHELL_NODE_COMPOSER_DOCK, "button", "environment-selector-trigger",
		"", "",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		191u, CSG_SHELL_NODE_ROOT, "div", "csg-search-dialog",
		"", "",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		192u, CSG_SHELL_NODE_HOME_SURFACE, "div", "user-input-step",
		"", "",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		193u, CSG_SHELL_NODE_HOME_SURFACE, "div", "cascade-system-message-toolbar",
		"", "",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		194u, CSG_SHELL_NODE_TOP_TABSTRIP, "button", "tabstrip-downloads-btn",
		"", "",
		1789.0f, 2.5f, 30.0f, 30.0f, 0, 0
	},
	{
		195u, CSG_SHELL_NODE_TOP_TABSTRIP, "button", "tabstrip-downloads-button",
		"", "",
		1789.0f, 2.5f, 30.0f, 30.0f, 0, 0
	},
	{
		196u, CSG_SHELL_NODE_TITLEBAR_TOOLBAR, "button", "agy-sidebar-usage-toggle-btn",
		"", "",
		1721.0f, 42.0f, 28.0f, 28.0f, 0, 0
	},
	{
		197u, CSG_SHELL_NODE_TITLEBAR_TOOLBAR, "button", "titlebar-usage-toggle",
		"", "",
		1721.0f, 42.0f, 28.0f, 28.0f, 0, 0
	},
	{
		198u, CSG_SHELL_NODE_TITLEBAR_TOOLBAR, "button", "toggle-overview-panel",
		"", "",
		1753.0f, 42.0f, 28.0f, 28.0f, 0, 0
	},
	{
		199u, 162u, "div", "marketplace-filter-menu",
		"", "",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		200u, 199u, "button", "all",
		"", "",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		201u, 199u, "button", "google-workspace",
		"", "",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		202u, 199u, "button", "build-with-google",
		"", "",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		203u, 199u, "button", "developer-tools",
		"", "",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		204u, CSG_SHELL_NODE_ROOT, "lineargradient", "tab-jb-cone",
		"", "",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		205u, CSG_SHELL_NODE_ROOT, "lineargradient", "tab-jb-filter",
		"", "",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		206u, CSG_SHELL_NODE_ROOT, "radialgradient", "tab-jb-ember",
		"", "",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		207u, 153u, "div", "aux-file-row",
		"", "",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	},
	{
		208u, CSG_SHELL_NODE_COMPOSER_DOCK, "span", "csg-composer-model-sublabel",
		"opacity-70", "Gemini Neon Medium",
		0.00f, 0.00f, 0.00f, 0.00f, 0, 0
	}
};

/*
 * Resolved CSS custom properties from parity/css/custom_properties.json (Stock Dark).
 * Values copied verbatim from the captured resolved map.
 */
static const csg_uikit_token_t k_shell_tokens[] = {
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
	{ "--font-sans",               "\"Google Sans Flex\", \"Google Sans\", system-ui, -apple-system, BlinkMacSystemFont, \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif" },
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

static const csg_uikit_event_binding_t k_shell_events[] = {
	{ CSG_SHELL_EV_NEW_CONVERSATION, "click", "shell.new_conversation" },
	{ CSG_SHELL_EV_NAV_AUTOMATIONS,  "click", "shell.nav_automations" },
	{ CSG_SHELL_EV_NAV_PLUGINS,      "click", "shell.nav_plugins" },
	{ CSG_SHELL_EV_TOGGLE_PROJECTS,  "click", "shell.toggle_projects" },
	{ CSG_SHELL_EV_TOGGLE_CONVS,     "click", "shell.toggle_conversations" },
	{ CSG_SHELL_EV_OPEN_SETTINGS,    "click", "shell.open_settings" },
	{ CSG_SHELL_EV_MORE_ACTIONS,     "click", "shell.more_actions" },
	{ CSG_SHELL_EV_TOGGLE_SIDEBAR,   "click", "shell.toggle_sidebar" },
	{ CSG_SHELL_EV_OPEN_SEARCH,      "click", "shell.open_search" },
	{ CSG_SHELL_EV_TOGGLE_AUX_PANEL, "click", "shell.toggle_aux_panel" },
	{ CSG_SHELL_EV_SSH_SWITCH_LOCAL, "click", "sshRemote.switchToThisComputer" }
};

static const char *const k_destination_names[8] = {
	"Home",
	"NewRun",
	"Conversation",
	"ConversationFiles",
	"Subagent",
	"TurnDiff",
	"WorkspaceFile",
	"SandboxPreview"
};

static const csg_uikit_surface_t k_shell_surface = {
	"shell",
	k_shell_nodes,
	sizeof(k_shell_nodes) / sizeof(k_shell_nodes[0]),
	k_shell_tokens,
	sizeof(k_shell_tokens) / sizeof(k_shell_tokens[0]),
	k_shell_events,
	sizeof(k_shell_events) / sizeof(k_shell_events[0])
};

const csg_uikit_surface_t *csg_uikit_shell_surface(void) {
	return &k_shell_surface;
}

const csg_uikit_node_t *csg_uikit_shell_find_node(uint16_t id) {
	for (size_t i = 0; i < k_shell_surface.node_count; i++) {
		if (k_shell_nodes[i].id == id) {
			return &k_shell_nodes[i];
		}
	}
	return NULL;
}

const char *csg_uikit_shell_find_token(const char *css_var) {
	if (!css_var) return NULL;
	for (size_t i = 0; i < k_shell_surface.token_count; i++) {
		if (strcmp(k_shell_tokens[i].css_var, css_var) == 0) {
			return k_shell_tokens[i].value;
		}
	}
	return NULL;
}

const char *csg_uikit_shell_destination_name(csg_shell_destination_t dest) {
	unsigned idx = (unsigned)dest;
	if (idx >= (sizeof(k_destination_names) / sizeof(k_destination_names[0]))) {
		return "Home";
	}
	return k_destination_names[idx];
}
