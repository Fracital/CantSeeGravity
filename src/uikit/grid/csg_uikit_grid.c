#include "uikit/grid/csg_uikit_grid.h"

#include <math.h>
#include <string.h>

/*
 * Static-const workbench grid and shell container descriptor.
 * Every rect is grounded in parity/dom/geometry.json (1829x983 capture).
 * Every CSS variable is recycled verbatim from parity/css/custom_properties.json
 * and parity/dom/live_dom.json (.agy-layout-vars).
 * Zero hardcoded projects or conversations. Zero heap allocations, zero idle timers.
 */

static const csg_uikit_node_t k_grid_nodes[] = {
	/* geom[0..2] root / viewport / theme */
	{
		CSG_GRID_NODE_ROOT, 0, "div", "root", "", "",
		0.0f, 0.0f, 1829.0f, 983.0f, 0, 0
	},
	{
		CSG_GRID_NODE_VIEWPORT, CSG_GRID_NODE_ROOT, "div", "grid-viewport",
		"relative w-screen h-[100dvh] overflow-hidden", "",
		0.0f, 0.0f, 1829.0f, 983.0f, 0, 0
	},
	{
		CSG_GRID_NODE_THEME_ROOT, CSG_GRID_NODE_VIEWPORT, "div", "grid-theme-root",
		"h-full w-full dark", "",
		0.0f, 0.0f, 1829.0f, 983.0f, 0, 0
	},
	/* geom[5] agy-shell */
	{
		CSG_GRID_NODE_AGY_SHELL, CSG_GRID_NODE_THEME_ROOT, "div", "agy-shell",
		"agy-shell self-start h-full w-full flex flex-col bg-background browser-hole-ancestor", "",
		0.0f, 0.0f, 1829.0f, 983.0f, 0, 0
	},
	/* geom[6] agy-inset-shell */
	{
		CSG_GRID_NODE_INSET_SHELL, CSG_GRID_NODE_AGY_SHELL, "div", "agy-inset-shell",
		"flex-1 flex min-w-0 min-h-0 relative agy-inset-shell browser-hole-ancestor", "",
		0.0f, 0.0f, 1829.0f, 983.0f, 0, 0
	},
	/* geom[7] sidebar-split */
	{
		CSG_GRID_NODE_SIDEBAR_SPLIT, CSG_GRID_NODE_INSET_SHELL, "div", "sidebar-split",
		"relative flex w-full h-full outline-none", "",
		0.0f, 0.0f, 1829.0f, 983.0f, 0, 0
	},
	/* geom[8] sidebar outer wrapper */
	{
		CSG_GRID_NODE_SIDEBAR_WRAP, CSG_GRID_NODE_SIDEBAR_SPLIT, "div", "sidebar-pane-wrap",
		"flex relative", "",
		0.0f, 0.0f, 256.0f, 983.0f, 0, 0
	},
	/* geom[10] sidebar pane role="navigation" */
	{
		CSG_GRID_NODE_SIDEBAR_PANE, CSG_GRID_NODE_SIDEBAR_WRAP, "aside", "sidebar-pane",
		"h-full w-full flex flex-col pb-2 bg-sidebar", "",
		0.0f, 0.0f, 256.0f, 983.0f, 0, 0
	},
	/* geom[11] sidebar top drag spacer */
	{
		CSG_GRID_NODE_SIDEBAR_TOP_SPACER, CSG_GRID_NODE_SIDEBAR_PANE, "div", "sidebar-top-spacer",
		"shrink-0 flex items-center pr-2", "",
		0.0f, 0.0f, 256.0f, 40.0f, 0, 0
	},
	/* geom[13] sidebar-navigation-items */
	{
		CSG_GRID_NODE_SIDEBAR_NAV, CSG_GRID_NODE_SIDEBAR_PANE, "nav", "sidebar-navigation-items",
		"flex flex-col gap-1 px-2", "",
		8.0f, 40.0f, 240.0f, 104.0f, 0, 0
	},
	/* geom[14] new-conversation-button */
	{
		CSG_GRID_NODE_NEW_CONVERSATION_BTN, CSG_GRID_NODE_SIDEBAR_NAV, "button", "new-conversation-button",
		"agy-sidebar-nav-btn agy-sidebar-raised", "New Conversation",
		8.0f, 40.0f, 240.0f, 32.0f, CSG_GRID_EV_NEW_CONVERSATION, CSG_GRID_EVMASK_CLICK
	},
	/* geom[33] divider */
	{
		CSG_GRID_NODE_SIDEBAR_DIVIDER, CSG_GRID_NODE_SIDEBAR_PANE, "div", "sidebar-divider",
		"mt-3 h-px shrink-0", "",
		0.0f, 156.0f, 256.0f, 1.0f, 0, 0
	},
	/* geom[34] scroll host */
	{
		CSG_GRID_NODE_SIDEBAR_SCROLL_HOST, CSG_GRID_NODE_SIDEBAR_PANE, "div", "sidebar-scroll-host",
		"relative flex-1 min-h-0 overflow-y-auto outline-none flex flex-col py-3", "",
		0.0f, 157.0f, 256.0f, 777.0f, 0, 0
	},
	/* geom[37] conversation-list-sidebar */
	{
		CSG_GRID_NODE_CONV_LIST_SIDEBAR, CSG_GRID_NODE_SIDEBAR_SCROLL_HOST, "div", "conversation-list-sidebar",
		"relative w-full h-full overflow-y-auto overscroll-none outline-none px-2", "",
		0.0f, 169.0f, 256.0f, 753.0f, CSG_GRID_EV_TREE_KEYDOWN, CSG_GRID_EVMASK_KEYDOWN
	},
	/* main.js L20257 real empty state rendered when no live conversations exist */
	{
		CSG_GRID_NODE_CONV_LIST_EMPTY, CSG_GRID_NODE_CONV_LIST_SIDEBAR, "div", "conversation-list-empty",
		"flex items-center justify-center p-8 text-muted-foreground select-none",
		"No conversations",
		8.0f, 169.0f, 240.0f, 84.0f, CSG_GRID_EV_OPEN_ROW, CSG_GRID_EVMASK_CLICK
	},
	/* main.js L20208 bottom-sticky-shelves */
	{
		CSG_GRID_NODE_BOTTOM_STICKY_SHELVES, CSG_GRID_NODE_SIDEBAR_SCROLL_HOST, "div", "bottom-sticky-shelves",
		"absolute bottom-0 left-0 right-0 flex flex-col border-t border-border/40 px-2 pt-1 bg-sidebar", "",
		0.0f, 922.0f, 256.0f, 0.0f, 0, 0
	},
	/* geom[743] Sidebar footer */
	{
		CSG_GRID_NODE_SIDEBAR_FOOTER, CSG_GRID_NODE_SIDEBAR_PANE, "div", "sidebar-footer",
		"flex flex-col gap-px pt-2 px-2", "",
		0.0f, 935.0f, 256.0f, 40.0f, 0, 0
	},
	/* geom[750] Sidebar sash container (1x983 at x=256) */
	{
		CSG_GRID_NODE_SASH_CONTAINER, CSG_GRID_NODE_SIDEBAR_SPLIT, "div", "sidebar-sash-container",
		"flex-shrink-0 relative z-30 bg-transparent w-[1px] h-full", "",
		256.0f, 0.0f, 1.0f, 983.0f, 0, 0
	},
	/* geom[752] sidebar-sash (8x983 hit target centered at 256) */
	{
		CSG_GRID_NODE_SIDEBAR_SASH, CSG_GRID_NODE_SASH_CONTAINER, "div", "sidebar-sash",
		"absolute z-10 bg-transparent flex items-center justify-center touch-none flex-row top-0 h-full cursor-col-resize", "",
		252.5f, 0.0f, 8.0f, 983.0f, CSG_GRID_EV_SASH_DRAG_START, CSG_GRID_EVMASK_CLICK
	},
	/* geom[754] Sash hairline visual indicator */
	{
		CSG_GRID_NODE_SASH_HAIRLINE, CSG_GRID_NODE_SASH_CONTAINER, "div", "sidebar-sash-hairline",
		"bg-border transition-all opacity-0 group-hover:opacity-50 w-[1px] h-full", "",
		256.0f, 0.0f, 1.0f, 983.0f, CSG_GRID_EV_SASH_RESET, CSG_GRID_EVMASK_CLICK
	},
	/* geom[755] Main sheet outer wrapper (1572x983 at x=257) */
	{
		CSG_GRID_NODE_MAIN_SHEET_WRAP, CSG_GRID_NODE_SIDEBAR_SPLIT, "div", "main-sheet-wrap",
		"flex-1 flex min-w-0 min-h-0", "",
		257.0f, 0.0f, 1572.0f, 983.0f, 0, 0
	},
	/* geom[757] aux-pane-split wrapping main sheet (1572x983 at x=257) */
	{
		CSG_GRID_NODE_AUX_PANE_SPLIT, CSG_GRID_NODE_MAIN_SHEET_WRAP, "div", "aux-pane-split",
		"relative flex w-full h-full outline-none", "",
		257.0f, 0.0f, 1572.0f, 983.0f, 0, 0
	},
	/* geom[756] agy-sheet */
	{
		CSG_GRID_NODE_MAIN_SHEET, CSG_GRID_NODE_AUX_PANE_SPLIT, "main", "agy-sheet",
		"agy-sheet browser-hole-ancestor relative z-0 flex-1 flex min-w-0 min-h-0 overflow-x-clip h-full bg-transparent", "",
		257.0f, 0.0f, 1572.0f, 983.0f, 0, 0
	},
	/* geom[757] Inner tiling split container (main.js L23634) */
	{
		CSG_GRID_NODE_TILING_SPLIT, CSG_GRID_NODE_MAIN_SHEET, "div", "tiling-grid",
		"relative flex w-full h-full outline-none", "",
		257.0f, 0.0f, 1572.0f, 983.0f, 0, 0
	},
	/* geom[759] Primary tiling pane */
	{
		CSG_GRID_NODE_TILING_PANE_PRIMARY, CSG_GRID_NODE_TILING_SPLIT, "div", "tiling-pane-primary",
		"flex-1 flex flex-col min-w-0 h-full browser-hole-opaque", "",
		257.0f, 0.0f, 1572.0f, 983.0f, 0, 0
	},
	/* main.js L23635 tiling-splitter (0w in single-pane mode) */
	{
		CSG_GRID_NODE_TILING_SPLITTER, CSG_GRID_NODE_TILING_SPLIT, "div", "tiling-splitter",
		"absolute z-10 cursor-col-resize", "",
		1043.0f, 0.0f, 0.0f, 983.0f, CSG_GRID_EV_TILING_SPLITTER_DRAG, CSG_GRID_EVMASK_CLICK
	},
	/* Secondary tiling pane (0w when unsplit) */
	{
		CSG_GRID_NODE_TILING_PANE_SECONDARY, CSG_GRID_NODE_TILING_SPLIT, "div", "tiling-pane-secondary",
		"flex flex-col min-w-0 h-full overflow-hidden", "",
		1829.0f, 0.0f, 0.0f, 983.0f, 0, 0
	},
	/* geom[761] Main pane top toolbar (1572x40) */
	{
		CSG_GRID_NODE_MAIN_TOOLBAR, CSG_GRID_NODE_TILING_PANE_PRIMARY, "div", "main-toolbar",
		"shrink-0 flex w-full min-w-0 select-none items-center justify-between overflow-hidden", "",
		257.0f, 0.0f, 1572.0f, 40.0f, 0, 0
	},
	/* geom[763] Left toolbar cluster (.agy-layout-vars) */
	{
		CSG_GRID_NODE_TOOLBAR_LEFT_CLUSTER, CSG_GRID_NODE_MAIN_TOOLBAR, "div", "toolbar-left-cluster",
		"agy-layout-vars flex items-center gap-1 min-w-0 pl-2 text-secondary-foreground", "",
		257.0f, 20.0f, 8.0f, 0.0f, 0, 0
	},
	/* geom[764] Center drag spacer */
	{
		CSG_GRID_NODE_TOOLBAR_DRAG_SPACER, CSG_GRID_NODE_MAIN_TOOLBAR, "div", "toolbar-drag-spacer",
		"flex-1 min-w-0 py-0.5", "",
		265.0f, 18.0f, 1464.0f, 4.0f, 0, 0
	},
	/* geom[765] Right toolbar cluster (.agy-layout-vars, 100x28 at 1729,6) */
	{
		CSG_GRID_NODE_TOOLBAR_RIGHT_CLUSTER, CSG_GRID_NODE_MAIN_TOOLBAR, "div", "toolbar-right-cluster",
		"agy-layout-vars flex items-center justify-end shrink-0 gap-1", "",
		1729.0f, 6.0f, 100.0f, 28.0f, 0, 0
	},
	/* controls.json[69] More actions (28x28 at 1729,6) */
	{
		CSG_GRID_NODE_BTN_MORE_ACTIONS, CSG_GRID_NODE_TOOLBAR_RIGHT_CLUSTER, "button", "more-actions-button",
		"agy-button agy-button-icon-lg", "More actions",
		1729.0f, 6.0f, 28.0f, 28.0f, CSG_GRID_EV_MORE_ACTIONS, CSG_GRID_EVMASK_CLICK
	},
	/* controls.json[70] Hotbox (28x28 at 1761,6) */
	{
		CSG_GRID_NODE_BTN_HOTBOX, CSG_GRID_NODE_TOOLBAR_RIGHT_CLUSTER, "button", "hotbox-button",
		"agy-button agy-button-icon-lg", "Hotbox",
		1761.0f, 6.0f, 28.0f, 28.0f, CSG_GRID_EV_OPEN_HOTBOX, CSG_GRID_EVMASK_CLICK
	},
	/* controls.json[85] Toggle Side Panel (28x28 at 1793,6) */
	{
		CSG_GRID_NODE_BTN_TOGGLE_SIDE_PANEL, CSG_GRID_NODE_TOOLBAR_RIGHT_CLUSTER, "button", "toggle-side-panel-button",
		"agy-button agy-button-icon-lg", "Toggle Side Panel",
		1793.0f, 6.0f, 28.0f, 28.0f, CSG_GRID_EV_TOGGLE_SIDE_PANEL, CSG_GRID_EVMASK_CLICK
	},
	/* main.js L17224 page-container */
	{
		CSG_GRID_NODE_PAGE_CONTAINER, CSG_GRID_NODE_TILING_PANE_PRIMARY, "div", "page-container",
		"flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden", "",
		257.0f, 40.0f, 1572.0f, 943.0f, 0, 0
	},
	/* Aux side panel resize sash (0w when aux panel closed) */
	{
		CSG_GRID_NODE_AUX_SASH, CSG_GRID_NODE_MAIN_SHEET, "div", "aux-panel-sash",
		"flex-shrink-0 relative z-30 bg-transparent cursor-col-resize", "",
		1829.0f, 0.0f, 0.0f, 983.0f, CSG_GRID_EV_AUX_SASH_DRAG, CSG_GRID_EVMASK_CLICK
	},
	/* Aux side panel container (--aux-pane-width: 0px default) */
	{
		CSG_GRID_NODE_AUX_PANEL, CSG_GRID_NODE_MAIN_SHEET, "aside", "aux-side-panel-wrap",
		"shrink-0 h-full overflow-hidden bg-background", "",
		1829.0f, 0.0f, 0.0f, 983.0f, 0, 0
	}
};

/* Recycled verbatim from parity/css/custom_properties.json and .agy-layout-vars */
static const csg_uikit_token_t k_grid_tokens[] = {
	{ "--sidebar-width",          "min(256px, max(0px, 100vw - 309px))" },
	{ "--aux-pane-width",         "0px" },
	{ "--settled-content-width",  "calc(100vw - var(--sidebar-width) - var(--aux-pane-width))" },
	{ "--background",             "#070708" },
	{ "--foreground",             "#FFFFFF" },
	{ "--sidebar",                "#111114" },
	{ "--sidebar-secondary",      "rgb(255 255 255 / 0.09)" },
	{ "--sidebar-muted",          "rgb(255 255 255 / 0.048)" },
	{ "--shell",                  "#111114" },
	{ "--shell-canvas",           "var(--sidebar)" },
	{ "--border",                 "rgb(255 255 255 / 0.06)" },
	{ "--primary",                "#2F71E3" },
	{ "--secondary-foreground",   "#BCBDC6" },
	{ "--muted-foreground",       "#87888F" },
	{ "--ease-expo-out",          "cubic-bezier(0.16, 1, 0.3, 1)" },
	{ "--ease-cubic-out",         "cubic-bezier(0.23, 1, 0.32, 1)" },
	{ "--max-conversation-width", "48rem" },
	{ "--max-artifact-width",     "56rem" },
	{ "--row-bg",                 "var(--onyx-selected, #1F1F24)" },
	{ "--static-cluster-width",   "168px" }
};

static const csg_uikit_event_binding_t k_grid_events[] = {
	{ CSG_GRID_EV_NEW_CONVERSATION,     "click",     "grid.new_conversation" },
	{ CSG_GRID_EV_SASH_DRAG_START,      "mousedown", "grid.sidebar_sash_drag" },
	{ CSG_GRID_EV_SASH_RESET,           "dblclick",  "grid.sidebar_sash_reset" },
	{ CSG_GRID_EV_TILING_SPLITTER_DRAG, "mousedown", "grid.tiling_splitter_drag" },
	{ CSG_GRID_EV_MORE_ACTIONS,         "click",     "grid.toolbar_more_actions" },
	{ CSG_GRID_EV_OPEN_HOTBOX,          "click",     "grid.toolbar_hotbox" },
	{ CSG_GRID_EV_TOGGLE_SIDE_PANEL,    "click",     "grid.toggle_side_panel" },
	{ CSG_GRID_EV_AUX_SASH_DRAG,        "mousedown", "grid.aux_sash_drag" },
	{ CSG_GRID_EV_TREE_KEYDOWN,         "keydown",   "grid.tree_keyboard_nav" },
	{ CSG_GRID_EV_OPEN_ROW,             "click",     "grid.open_row" }
};

/* All 12 agy-multimonitor:* IPC channels from parity/reverse/asar/dist/preload.js L2454..2485 */
static const csg_grid_ipc_channel_t k_multimonitor_channels[CSG_GRID_MULTIMONITOR_CHANS] = {
	{ "agy-multimonitor:get-state",       "getState",          0u },
	{ "agy-multimonitor:set-enabled",     "setEnabled",        0u },
	{ "agy-multimonitor:update-config",   "updateConfig",      0u },
	{ "agy-multimonitor:swap",            "swapMonitors",      0u },
	{ "agy-multimonitor:resnap",          "resnapWindows",     0u },
	{ "agy-multimonitor:report-activity", "reportActivity",    0u },
	{ "agy-multimonitor:report-panes",    "reportWindowPanes", 0u },
	{ "agy-multimonitor:pin",             "pinConversation",   0u },
	{ "agy-multimonitor:move",            "moveConversation",  0u },
	{ "agy-multimonitor:rebalance",       "rebalanceNow",      0u },
	{ "agy-multimonitor:state",           "onStateChange",     1u },
	{ "agy-multimonitor:apply-panes",     "onApplyPanes",      1u }
};

static const csg_uikit_surface_t k_grid_surface = {
	"grid",
	k_grid_nodes,
	sizeof(k_grid_nodes) / sizeof(k_grid_nodes[0]),
	k_grid_tokens,
	sizeof(k_grid_tokens) / sizeof(k_grid_tokens[0]),
	k_grid_events,
	sizeof(k_grid_events) / sizeof(k_grid_events[0])
};

static void copy_str(char *dst, size_t cap, const char *src) {
	if (!dst || cap == 0u) {
		return;
	}
	if (!src) {
		dst[0] = '\0';
		return;
	}
	size_t n = strlen(src);
	if (n >= cap) {
		n = cap - 1u;
	}
	memcpy(dst, src, n);
	dst[n] = '\0';
}

const csg_uikit_surface_t *csg_uikit_grid_surface(void) {
	return &k_grid_surface;
}

const csg_uikit_node_t *csg_uikit_grid_find_node(uint16_t id) {
	for (size_t i = 0; i < k_grid_surface.node_count; i++) {
		if (k_grid_nodes[i].id == id) {
			return &k_grid_nodes[i];
		}
	}
	return NULL;
}

const char *csg_uikit_grid_find_token(const char *css_var) {
	if (!css_var) {
		return NULL;
	}
	for (size_t i = 0; i < k_grid_surface.token_count; i++) {
		if (strcmp(k_grid_tokens[i].css_var, css_var) == 0) {
			return k_grid_tokens[i].value;
		}
	}
	return NULL;
}

const csg_grid_ipc_channel_t *csg_uikit_grid_multimonitor_channels(void) {
	return k_multimonitor_channels;
}

size_t csg_uikit_grid_multimonitor_channel_count(void) {
	return CSG_GRID_MULTIMONITOR_CHANS;
}

void csg_grid_tree_init(csg_grid_tree_state_t *state) {
	if (!state) {
		return;
	}
	memset(state, 0, sizeof(*state));
	state->selected_index = -1;
}

int csg_grid_tree_push_row(csg_grid_tree_state_t *state, const char *id,
                           const char *title, csg_grid_row_kind_t kind,
                           csg_grid_section_t section, csg_grid_row_status_t status) {
	if (!state || !id || !title || state->count >= CSG_GRID_MAX_TREE_ROWS) {
		return -1;
	}
	csg_grid_tree_row_t *row = &state->rows[state->count];
	copy_str(row->id, sizeof(row->id), id);
	copy_str(row->title, sizeof(row->title), title);
	row->kind    = kind;
	row->section = section;
	row->status  = status;
	state->count++;
	return 0;
}

int csg_grid_tree_select(csg_grid_tree_state_t *state, const char *id) {
	if (!state || !id) {
		return -1;
	}
	for (size_t i = 0; i < state->count; i++) {
		if (strcmp(state->rows[i].id, id) == 0) {
			state->selected_index = (int32_t)i;
			return (int)i;
		}
	}
	return -1;
}

float csg_grid_clamp_sidebar_w(float viewport_w, float requested_w, int collapsed) {
	if (collapsed) {
		return 0.0f;
	}
	float fill_limit = viewport_w - CSG_GRID_SIDEBAR_MIN_FILL_W;
	if (fill_limit < 0.0f) {
		fill_limit = 0.0f;
	}
	float max_w = CSG_GRID_SIDEBAR_MAX_W;
	if (fill_limit < max_w) {
		max_w = fill_limit;
	}
	float w = requested_w;
	if (w < CSG_GRID_SIDEBAR_MIN_W && max_w >= CSG_GRID_SIDEBAR_MIN_W) {
		w = CSG_GRID_SIDEBAR_MIN_W;
	}
	if (w > max_w) {
		w = max_w;
	}
	if (w < 0.0f) {
		w = 0.0f;
	}
	return w;
}

float csg_grid_clamp_tiling_pct(float container_px, int is_vertical, float requested_pct) {
	float min_pct = 5.0f;
	if (is_vertical && container_px > 0.0f) {
		float v_min = (80.0f / container_px) * 100.0f;
		if (v_min > 50.0f) {
			v_min = 50.0f;
		}
		if (v_min > min_pct) {
			min_pct = v_min;
		}
	}
	float max_pct = 100.0f - min_pct;
	if (requested_pct < min_pct) {
		return min_pct;
	}
	if (requested_pct > max_pct) {
		return max_pct;
	}
	return requested_pct;
}

void csg_grid_virtual_range(float scroll_top, float viewport_h, size_t item_count,
                            size_t *out_start, size_t *out_end) {
	if (!out_start || !out_end) {
		return;
	}
	if (item_count == 0u || viewport_h <= 0.0f) {
		*out_start = 0u;
		*out_end   = 0u;
		return;
	}
	if (scroll_top < 0.0f) {
		scroll_top = 0.0f;
	}
	size_t first = (size_t)(scroll_top / CSG_GRID_ROW_STRIDE_H);
	size_t vis   = (size_t)((viewport_h / CSG_GRID_ROW_STRIDE_H) + 1.0f);
	size_t start = (first > CSG_GRID_VIRTUAL_OVERSCAN) ? (first - CSG_GRID_VIRTUAL_OVERSCAN) : 0u;
	size_t end   = first + vis + CSG_GRID_VIRTUAL_OVERSCAN;
	if (end > item_count) {
		end = item_count;
	}
	if (start > end) {
		start = end;
	}
	*out_start = start;
	*out_end   = end;
}

csg_grid_layout_mode_t csg_grid_rotate_layout(csg_grid_layout_mode_t current) {
	return (csg_grid_layout_mode_t)(((unsigned)current + 1u) % (unsigned)CSG_GRID_LAYOUT_COUNT);
}

void csg_grid_compute_layout_rects(float viewport_w, float viewport_h, float sidebar_w,
                                   csg_grid_layout_mode_t mode, float split_pct,
                                   csg_grid_layout_rects_t *out) {
	if (!out) {
		return;
	}
	memset(out, 0, sizeof(*out));
	float sheet_x = sidebar_w > 0.0f ? (sidebar_w + CSG_GRID_SASH_LINE_W) : 0.0f;
	float sheet_w = viewport_w - sheet_x;
	if (sheet_w < 0.0f) {
		sheet_w = 0.0f;
	}

	if (mode == CSG_GRID_LAYOUT_SINGLE) {
		out->primary_x   = sheet_x;
		out->primary_y   = 0.0f;
		out->primary_w   = sheet_w;
		out->primary_h   = viewport_h;
		out->splitter_x  = sheet_x + sheet_w * 0.5f;
		out->splitter_h  = viewport_h;
		out->secondary_x = viewport_w;
		out->secondary_h = viewport_h;
		out->aux_x       = viewport_w;
		out->aux_h       = viewport_h;
	} else if (mode == CSG_GRID_LAYOUT_SPLIT_H) {
		float pct = csg_grid_clamp_tiling_pct(sheet_w, 0, split_pct);
		float sp_w = 4.0f;
		float w1 = (sheet_w - sp_w) * (pct / 100.0f);
		float w2 = (sheet_w - sp_w) - w1;
		out->primary_x   = sheet_x;
		out->primary_y   = 0.0f;
		out->primary_w   = w1;
		out->primary_h   = viewport_h;
		out->splitter_x  = sheet_x + w1;
		out->splitter_y  = 0.0f;
		out->splitter_w  = sp_w;
		out->splitter_h  = viewport_h;
		out->secondary_x = sheet_x + w1 + sp_w;
		out->secondary_y = 0.0f;
		out->secondary_w = w2;
		out->secondary_h = viewport_h;
		out->aux_x       = viewport_w;
		out->aux_h       = viewport_h;
	} else if (mode == CSG_GRID_LAYOUT_SPLIT_V) {
		float pct = csg_grid_clamp_tiling_pct(viewport_h, 1, split_pct);
		float sp_h = 4.0f;
		float h1 = (viewport_h - sp_h) * (pct / 100.0f);
		float h2 = (viewport_h - sp_h) - h1;
		out->primary_x   = sheet_x;
		out->primary_y   = 0.0f;
		out->primary_w   = sheet_w;
		out->primary_h   = h1;
		out->splitter_x  = sheet_x;
		out->splitter_y  = h1;
		out->splitter_w  = sheet_w;
		out->splitter_h  = sp_h;
		out->secondary_x = sheet_x;
		out->secondary_y = h1 + sp_h;
		out->secondary_w = sheet_w;
		out->secondary_h = h2;
		out->aux_x       = viewport_w;
		out->aux_h       = viewport_h;
	} else {
		/* CSG_GRID_LAYOUT_AUX_DOCKED: aux pane = min(420px, 34vw) */
		float aux_w = viewport_w * 0.34f;
		if (aux_w > 420.0f) {
			aux_w = 420.0f;
		}
		if (aux_w > sheet_w - 309.0f) {
			aux_w = sheet_w - 309.0f;
		}
		if (aux_w < 0.0f) {
			aux_w = 0.0f;
		}
		float main_w = sheet_w - aux_w;
		out->primary_x   = sheet_x;
		out->primary_y   = 0.0f;
		out->primary_w   = main_w;
		out->primary_h   = viewport_h;
		out->splitter_x  = sheet_x + main_w * 0.5f;
		out->splitter_h  = viewport_h;
		out->secondary_x = sheet_x + main_w;
		out->secondary_h = viewport_h;
		out->aux_x       = sheet_x + main_w;
		out->aux_y       = 0.0f;
		out->aux_w       = aux_w;
		out->aux_h       = viewport_h;
	}
}

/*
 * Verbatim port of parity/reverse/asar/dist/hubZoom.js:9-79 and
 * parity/reverse/asar/dist/ipcHandlers.js:622-625:
 *   ZOOM_STEP = 0.5, factor = 1.2^level, clamped to [log(0.25)/log(1.2), log(5)/log(1.2)].
 */
float csg_grid_zoom_step(float current_level, int action) {
	if (action == 0) {
		return CSG_GRID_ZOOM_DEFAULT_LEVEL;
	}
	float next = current_level + (action > 0 ? CSG_GRID_ZOOM_STEP : -CSG_GRID_ZOOM_STEP);
	float min_lvl = logf(CSG_GRID_ZOOM_MIN_FACTOR) / logf(CSG_GRID_ZOOM_BASE);
	float max_lvl = logf(CSG_GRID_ZOOM_MAX_FACTOR) / logf(CSG_GRID_ZOOM_BASE);
	if (next < min_lvl) {
		next = min_lvl;
	}
	if (next > max_lvl) {
		next = max_lvl;
	}
	return next;
}

float csg_grid_zoom_factor(float zoom_level) {
	float f = powf(CSG_GRID_ZOOM_BASE, zoom_level);
	if (f < CSG_GRID_ZOOM_MIN_FACTOR) {
		f = CSG_GRID_ZOOM_MIN_FACTOR;
	}
	if (f > CSG_GRID_ZOOM_MAX_FACTOR) {
		f = CSG_GRID_ZOOM_MAX_FACTOR;
	}
	return f;
}
