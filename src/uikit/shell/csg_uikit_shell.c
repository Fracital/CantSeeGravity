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
	/* geom[0] root / viewport / theme / shell chrome */
	{
		CSG_SHELL_NODE_ROOT, 0, "div", "root", "", "",
		0.0f, 0.0f, 1829.0f, 983.0f, 0, 0
	},
	{
		CSG_SHELL_NODE_VIEWPORT, CSG_SHELL_NODE_ROOT, "div", "csg-viewport",
		"relative w-screen h-[100dvh] overflow-hidden", "",
		0.0f, 0.0f, 1829.0f, 983.0f, 0, 0
	},
	{
		CSG_SHELL_NODE_THEME_ROOT, CSG_SHELL_NODE_VIEWPORT, "div", "csg-theme-root",
		"h-full w-full dark", "",
		0.0f, 0.0f, 1829.0f, 983.0f, 0, 0
	},
	/* geom[5] agy-shell */
	{
		CSG_SHELL_NODE_AGY_SHELL, CSG_SHELL_NODE_THEME_ROOT, "div", "agy-shell",
		"agy-shell self-start h-full w-full flex flex-col bg-background", "",
		0.0f, 0.0f, 1829.0f, 983.0f, 0, 0
	},
	/* geom[6] agy-inset-shell */
	{
		CSG_SHELL_NODE_INSET_SHELL, CSG_SHELL_NODE_AGY_SHELL, "div", "agy-inset-shell",
		"flex-1 flex min-w-0 min-h-0 relative agy-inset-shell", "",
		0.0f, 0.0f, 1829.0f, 983.0f, 0, 0
	},
	/* geom[7] data-testid=sidebar-split */
	{
		CSG_SHELL_NODE_SIDEBAR_SPLIT, CSG_SHELL_NODE_INSET_SHELL, "div", "sidebar-split",
		"relative flex w-full h-full outline-none", "",
		0.0f, 0.0f, 1829.0f, 983.0f, 0, 0
	},
	/* geom[10] left sidebar pane (256x983) */
	{
		CSG_SHELL_NODE_SIDEBAR_PANE, CSG_SHELL_NODE_SIDEBAR_SPLIT, "aside", "sidebar-pane",
		"h-full w-full flex flex-col pb-2 bg-sidebar", "",
		0.0f, 0.0f, 256.0f, 983.0f, 0, 0
	},
	/* geom[11] sidebar top drag/titlebar spacer (256x40) */
	{
		CSG_SHELL_NODE_SIDEBAR_TOP_SPACER, CSG_SHELL_NODE_SIDEBAR_PANE, "div", "sidebar-top-spacer",
		"shrink-0 flex items-center pr-2", "",
		0.0f, 0.0f, 256.0f, 40.0f, 0, 0
	},
	/* geom[13] data-testid=sidebar-navigation-items */
	{
		CSG_SHELL_NODE_SIDEBAR_NAV, CSG_SHELL_NODE_SIDEBAR_PANE, "nav", "sidebar-navigation-items",
		"flex flex-col gap-1 px-2", "",
		8.0f, 40.0f, 240.0f, 104.0f, 0, 0
	},
	/* geom[14] data-testid=new-conversation-button */
	{
		CSG_SHELL_NODE_BTN_NEW_CONV, CSG_SHELL_NODE_SIDEBAR_NAV, "a", "new-conversation-button",
		"agy-button agy-button-custom agy-sidebar-raised bg-background text-foreground",
		"New Conversation",
		8.0f, 40.0f, 240.0f, 32.0f, CSG_SHELL_EV_NEW_CONVERSATION, CSG_SHELL_EVMASK_CLICK
	},
	/* geom[20] data-testid=automations-button */
	{
		CSG_SHELL_NODE_BTN_AUTOMATIONS, CSG_SHELL_NODE_SIDEBAR_NAV, "button", "automations-button",
		"agy-button agy-button-custom bg-transparent text-foreground",
		"Automations",
		8.0f, 76.0f, 240.0f, 32.0f, CSG_SHELL_EV_NAV_AUTOMATIONS, CSG_SHELL_EVMASK_CLICK
	},
	/* geom[27] data-testid=plugins-button */
	{
		CSG_SHELL_NODE_BTN_PLUGINS, CSG_SHELL_NODE_SIDEBAR_NAV, "a", "plugins-button",
		"agy-button agy-button-custom bg-transparent text-foreground",
		"Plugins",
		8.0f, 112.0f, 240.0f, 32.0f, CSG_SHELL_EV_NAV_PLUGINS, CSG_SHELL_EVMASK_CLICK
	},
	/* geom[33] sidebar divider */
	{
		CSG_SHELL_NODE_SIDEBAR_DIVIDER, CSG_SHELL_NODE_SIDEBAR_PANE, "div", "sidebar-divider",
		"mt-3 h-px shrink-0", "",
		0.0f, 156.0f, 256.0f, 1.0f, 0, 0
	},
	/* geom[37] data-testid=conversation-list-sidebar */
	{
		CSG_SHELL_NODE_SIDEBAR_LIST, CSG_SHELL_NODE_SIDEBAR_PANE, "div", "conversation-list-sidebar",
		"relative w-full h-full overflow-y-auto overscroll-none outline-none px-2", "",
		0.0f, 169.0f, 256.0f, 753.0f, 0, 0
	},
	/* Projects section header (parity/dom/geometry.json[45] slot) */
	{
		CSG_SHELL_NODE_SECTION_PROJECTS, CSG_SHELL_NODE_SIDEBAR_LIST, "h2", "projects-section-header",
		"text-xs select-none m-0 text-muted-foreground font-medium",
		"Projects",
		16.0f, 173.0f, 57.9f, 16.0f, CSG_SHELL_EV_TOGGLE_PROJECTS, CSG_SHELL_EVMASK_CLICK
	},
	/* Conversations section header (parity/dom/geometry.json[334] slot) */
	{
		CSG_SHELL_NODE_SECTION_CONVS, CSG_SHELL_NODE_SIDEBAR_LIST, "h2", "conversations-section-header",
		"text-xs select-none m-0 text-muted-foreground font-medium",
		"Conversations",
		16.0f, 640.0f, 60.0f, 16.0f, CSG_SHELL_EV_TOGGLE_CONVS, CSG_SHELL_EVMASK_CLICK
	},
	/* Sidebar Account footer container */
	{
		CSG_SHELL_NODE_SIDEBAR_FOOTER, CSG_SHELL_NODE_SIDEBAR_PANE, "div", "sidebar-footer",
		"flex flex-col gap-px pt-2 px-2", "",
		0.0f, 935.0f, 256.0f, 40.0f, 0, 0
	},
	/* Sidebar Darcy Reed Ultra profile footer (rect 8,943 240x32) */
	{
		CSG_SHELL_NODE_BTN_ACCOUNT_FOOTER, CSG_SHELL_NODE_SIDEBAR_FOOTER, "button", "sidebar-account-footer-button",
		"agy-button agy-button-custom bg-transparent text-foreground",
		"Darcy Reed",
		8.0f, 943.0f, 240.0f, 32.0f, CSG_SHELL_EV_OPEN_SETTINGS, CSG_SHELL_EVMASK_CLICK
	},
	/* geom[756] agy-sheet main stage */
	{
		CSG_SHELL_NODE_MAIN_SHEET, CSG_SHELL_NODE_SIDEBAR_SPLIT, "div", "main-sheet",
		"agy-sheet relative z-0 flex-1 flex min-w-0 min-h-0 overflow-x-clip h-full bg-transparent",
		"",
		257.0f, 0.0f, 1572.0f, 983.0f, 0, 0
	},
	/* live_dom data-testid=pane-titlebar-toolbar */
	{
		CSG_SHELL_NODE_TITLEBAR_TOOLBAR, CSG_SHELL_NODE_MAIN_SHEET, "div", "pane-titlebar-toolbar",
		"agy-layout-vars flex items-center justify-end shrink-0", "",
		1729.0f, 6.0f, 100.0f, 28.0f, 0, 0
	},
	/* live_dom data-testid=titlebar-more-actions */
	{
		CSG_SHELL_NODE_BTN_MORE_ACTIONS, CSG_SHELL_NODE_TITLEBAR_TOOLBAR, "button", "titlebar-more-actions",
		"agy-button agy-button-icon-lg h-7 w-7 shrink-0 rounded-lg", "",
		1729.0f, 6.0f, 28.0f, 28.0f, CSG_SHELL_EV_MORE_ACTIONS, CSG_SHELL_EVMASK_CLICK
	},
	/* geom[784] agy-home surface */
	{
		CSG_SHELL_NODE_HOME_SURFACE, CSG_SHELL_NODE_MAIN_SHEET, "main", "agy-home",
		"agy-home relative isolate w-full h-full flex", "",
		257.0f, 40.0f, 1564.0f, 935.0f, 0, 0
	},
	/* geom[786] home scroll stage */
	{
		CSG_SHELL_NODE_HOME_SCROLL, CSG_SHELL_NODE_HOME_SURFACE, "div", "home-scroll",
		"w-full flex-1 min-h-0 overflow-y-auto flex flex-col items-center px-4 gap-6 pt-6 pb-4", "",
		257.0f, 40.0f, 1564.0f, 793.0f, 0, 0
	},
	/* geom[788] data-testid=home-greeting */
	{
		CSG_SHELL_NODE_HOME_GREETING, CSG_SHELL_NODE_HOME_SCROLL, "div", "home-greeting",
		"flex flex-col items-center select-none", "",
		835.1f, 312.5f, 407.9f, 168.0f, 0, 0
	},
	/* geom[789] svg.home-greeting-mark (svg_icons.json[72]) */
	{
		CSG_SHELL_NODE_HOME_GREETING_MARK, CSG_SHELL_NODE_HOME_GREETING, "svg", "home-greeting-mark",
		"home-greeting-mark text-foreground transition-all", "",
		983.0f, 312.5f, 112.0f, 112.0f, 0, 0
	},
	/* geom[791] h1.home-greeting-title (i18n 2438941963566848969, Darcy) */
	{
		CSG_SHELL_NODE_HOME_GREETING_TITLE, CSG_SHELL_NODE_HOME_GREETING, "h1", "home-greeting-title",
		"home-greeting-title text-3xl font-normal tracking-tight text-center text-foreground",
		"Welcome back, Darcy. Where should we pick up?",
		835.1f, 448.5f, 407.9f, 32.0f, 0, 0
	},
	/* geom[795] NewRun composer dock mount slot */
	{
		CSG_SHELL_NODE_COMPOSER_DOCK, CSG_SHELL_NODE_HOME_SURFACE, "div", "csg-slot-composer",
		"z-[1] shrink-0 w-full flex flex-col items-center px-4 pb-6", "",
		257.0f, 833.0f, 1564.0f, 142.0f, 0, 0
	},
	/* geom[799] data-testid=agent-input-box */
	{
		CSG_SHELL_NODE_COMPOSER_BOX, CSG_SHELL_NODE_COMPOSER_DOCK, "div", "agent-input-box",
		"flex flex-col w-full shrink-0", "",
		655.0f, 833.0f, 768.0f, 118.0f, 0, 0
	},
	/* geom[888] collapsed aux right panel (0px wide when collapsed) */
	{
		CSG_SHELL_NODE_AUX_PANEL, CSG_SHELL_NODE_SIDEBAR_SPLIT, "aside", "aux-side-panel",
		"h-full w-full flex flex-col browser-hole-ancestor", "",
		1829.0f, 36.0f, 0.0f, 947.0f, 0, 0
	},
	/* geom[894] top-left chrome cluster (Row 2 below 36px tab strip) */
	{
		CSG_SHELL_NODE_TOP_LEFT_CLUSTER, CSG_SHELL_NODE_INSET_SHELL, "div", "top-left-cluster",
		"absolute left-0 top-0 flex items-center shrink-0 z-50", "",
		0.0f, 36.0f, 180.0f, 40.0f, 0, 0
	},
	/* Antigravity logo mark + dropdown trigger */
	{
		CSG_SHELL_NODE_APP_LOGO_TRIGGER, CSG_SHELL_NODE_TOP_LEFT_CLUSTER, "button", "app-logo-menu-trigger",
		"agy-button inline-flex items-center gap-0.5 px-1.5 h-7 rounded-lg", "",
		8.0f, 42.0f, 44.0f, 28.0f, 0, 0
	},
	/* geom[899] data-testid=sidebar-toggle */
	{
		CSG_SHELL_NODE_BTN_SIDEBAR_TOGGLE, CSG_SHELL_NODE_TOP_LEFT_CLUSTER, "button", "sidebar-toggle",
		"agy-button agy-button-icon-lg h-7 w-7 shrink-0 rounded-lg", "",
		56.0f, 42.0f, 28.0f, 28.0f, CSG_SHELL_EV_TOGGLE_SIDEBAR, CSG_SHELL_EVMASK_CLICK
	},
	/* geom[904] data-testid=sidebar-search-button */
	{
		CSG_SHELL_NODE_BTN_SEARCH, CSG_SHELL_NODE_TOP_LEFT_CLUSTER, "button", "sidebar-search-button",
		"agy-button agy-button-icon-lg h-7 w-7 shrink-0 rounded-lg", "",
		152.0f, 42.0f, 28.0f, 28.0f, CSG_SHELL_EV_OPEN_SEARCH, CSG_SHELL_EVMASK_CLICK
	},
	/* Top browser pill tab strip (Row 1, 1829x36) */
	{
		CSG_SHELL_NODE_TOP_TABSTRIP, CSG_SHELL_NODE_VIEWPORT, "div", "agy-browser-tabstrip",
		"csg-top-tabstrip", "",
		0.0f, 0.0f, 1829.0f, 36.0f, 0, 0
	},
	/* geom[911] data-testid=toggle-aux-sidebar */
	{
		CSG_SHELL_NODE_BTN_AUX_TOGGLE, CSG_SHELL_NODE_TITLEBAR_TOOLBAR, "button", "toggle-aux-sidebar",
		"agy-button agy-button-icon-lg h-7 w-7 shrink-0 rounded-lg", "",
		1793.0f, 42.0f, 28.0f, 28.0f, CSG_SHELL_EV_TOGGLE_AUX_PANEL, CSG_SHELL_EVMASK_CLICK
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
	{ "--font-sans",               "system-ui, -apple-system, BlinkMacSystemFont, \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif" },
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
	{ CSG_SHELL_EV_TOGGLE_AUX_PANEL, "click", "shell.toggle_aux_panel" }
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
