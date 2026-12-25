#include "csg_uikit_tabstrip_port.h"

#include <stdio.h>
#include <string.h>

static void copy_str(char *dst, size_t cap, const char *src)
{
	size_t n;
	if (!dst || cap == 0u) {
		return;
	}
	if (!src) {
		dst[0] = '\0';
		return;
	}
	n = strlen(src);
	if (n >= cap) {
		n = cap - 1u;
	}
	memcpy(dst, src, n);
	dst[n] = '\0';
}

/*
 * Verbatim CSS tokens from parity/css/stylesheets/live.css:L4644-4655.
 */
static const csg_uikit_token_t g_tabstrip_tokens[] = {
	{ "--agy-tabstrip-h",             "36px" },
	{ "--agy-tabstrip-w",             "248px" },
	{ "--agy-tabstrip-bg",            "color-mix(in srgb, var(--agy-theme-bg, #131317) 86%, #0b0d14)" },
	{ "--agy-tabstrip-surface",       "rgba(255, 255, 255, 0.08)" },
	{ "--agy-tabstrip-surface-hover", "rgba(255, 255, 255, 0.14)" },
	{ "--agy-tabstrip-active-bg",     "color-mix(in srgb, var(--agy-theme-bg, #1a1a22) 64%, #0b0d14)" },
	{ "--agy-tabstrip-border",        "rgba(255, 255, 255, 0.16)" },
	{ "--agy-tabstrip-fg",            "var(--agy-theme-fg, #f3f4f6)" },
	{ "--agy-tabstrip-muted",         "color-mix(in srgb, var(--agy-theme-fg, #f3f4f6) 76%, transparent)" },
	{ "--agy-tabstrip-accent",        "var(--agy-theme-accent, #8ab4f8)" },
	{ "--agy-tabstrip-activity-dot",  "#ef4444" },
	{ "--agy-tabstrip-close-hover",   "#e81123" }
};

/*
 * Verbatim SVG glyphs from parity/reverse/bundles/main.js and
 * parity/reverse/asar/dist/customWindowControls.js.
 */
static const csg_tabstrip_glyph_t g_tabstrip_glyphs[] = {
	{
		"tab-new-plus",
		"0 0 14 14",
		"<path d=\"M7 2.5v9M2.5 7h9\"/>",
		14u,
		14u,
		1u,
		"live.js:7869-7875 (makePlusIcon)"
	},
	{
		"tab-close",
		"0 0 12 12",
		"<path d=\"M2.75 2.75l6.5 6.5M9.25 2.75l-6.5 6.5\"/>",
		10u,
		10u,
		1u,
		"live.js:7877-7883 (makeCloseIcon)"
	},
	{
		"scroll-left",
		"0 0 12 12",
		"<path d=\"M7.5 2.5L4 6l3.5 3.5\"/>",
		12u,
		12u,
		1u,
		"live.js:7885-7892 (makeChevronIcon left)"
	},
	{
		"scroll-right",
		"0 0 12 12",
		"<path d=\"M4.5 2.5L8 6l-3.5 3.5\"/>",
		12u,
		12u,
		1u,
		"live.js:7885-7892 (makeChevronIcon right)"
	},
	{
		"tab-working",
		"0 0 16 16",
		"<circle cx=\"8\" cy=\"8\" r=\"6\" opacity=\"0.25\" stroke-width=\"2\"/><path d=\"M14 8a6 6 0 0 0-6-6\" stroke-width=\"2\"/>",
		11u,
		11u,
		1u,
		"live.js:10343-10352 (createTabStatusElement working)"
	},
	{
		"tab-tasks",
		"0 0 16 16",
		"<path d=\"M3 5l3 3-3 3\"/><path d=\"M8.5 11H13\"/>",
		11u,
		11u,
		1u,
		"live.js:10353-10362 (createTabStatusElement tasks)"
	},
	{
		"win-minimize",
		"0 0 13 13",
		"<path d=\"M1.5 6.5h10\"/>",
		12u,
		12u,
		1u,
		"parity/reverse/asar/dist/customWindowControls.js:23 + main.js:19240"
	},
	{
		"win-maximize",
		"0 0 13 13",
		"<rect x=\"1.5\" y=\"1.5\" width=\"10\" height=\"10\" rx=\"1.6\"/>",
		12u,
		12u,
		1u,
		"parity/reverse/asar/dist/customWindowControls.js:24 + main.js:19240"
	},
	{
		"win-restore",
		"0 0 13 13",
		"<rect x=\"1.5\" y=\"3.5\" width=\"8\" height=\"8\" rx=\"1.3\"/><path d=\"M3.5 3.5V2.7A1.2 1.2 0 0 1 4.7 1.5H10.3A1.2 1.2 0 0 1 11.5 2.7V8.3A1.2 1.2 0 0 1 10.3 9.5H9.5\"/>",
		12u,
		12u,
		1u,
		"parity/reverse/bundles/main.js:19240-19241 (CRd restore)"
	},
	{
		"win-close",
		"0 0 13 13",
		"<path d=\"M2 2l9 9M11 2l-9 9\"/>",
		12u,
		12u,
		1u,
		"parity/reverse/asar/dist/customWindowControls.js:25 + main.js:19241"
	}
};

/*
 * Captured DOM geometry table anchored to parity/dom/geometry.json (1829x983)
 * and parity/css/stylesheets/live.css:L4642-5610.
 */
static const csg_tabstrip_rect_t g_tabstrip_rects[] = {
	{ "#agy-browser-tabstrip.agy-tabstrip--top", 0.0f,    0.0f,  1829.0f, 36.0f, "live.css:4669-4693 + geometry.json:viewport" },
	{ ".agy-tabstrip-viewport",                  10.0f,   5.0f,  1706.0f, 26.0f, "live.css:5028-5036" },
	{ ".agy-tabstrip-tabs",                      10.0f,   6.0f,  1326.0f, 24.0f, "live.css:5093-5112 (flex: 0 1 auto)" },
	{ ".agy-tab (pill)",                         10.0f,   6.0f,  100.0f,  24.0f, "live.css:5266-5288 (h=24, max-w=132)" },
	{ ".agy-tab-close",                          91.0f,   10.0f, 16.0f,   16.0f, "live.css:5504-5525 (right=3px, 16x16)" },
	{ ".agy-tab-activity-dot",                   16.0f,   15.0f, 6.0f,    6.0f,  "live.css:5469-5474 (6x6 red active dot)" },
	{ ".agy-tabstrip-new",                       1339.0f, 5.0f,  26.0f,   26.0f, "live.css:5545-5563 (26x26 border-radius:50%)" },
	{ ".agy-tabstrip-actions",                   1724.0f, 6.0f,  95.0f,   24.0f, "live.css:5593-5609 (hard right group)" },
	{ ".agy-tabstrip-wincontrols",               1724.0f, 6.0f,  95.0f,   24.0f, "live.css:4787-4794 (border-left sep)" },
	{ ".agy-tabstrip-winbtn--min",               1731.0f, 6.0f,  28.0f,   24.0f, "live.css:4796-4812 (28x24)" },
	{ ".agy-tabstrip-winbtn--max",               1761.0f, 6.0f,  28.0f,   24.0f, "live.css:4796-4812 (28x24, gap=2)" },
	{ ".agy-tabstrip-winbtn--close",             1791.0f, 6.0f,  28.0f,   24.0f, "live.css:4796-4828 (28x24, hover #e81123)" },
	{ "header-row-below (separate)",             0.0f,    36.0f, 1829.0f, 40.0f, "geometry.json:idx11,761,894,909 + live.css:4966" }
};

/*
 * Static-const UIKit node tree for the drop-in tabstrip surface.
 */
static const csg_uikit_node_t g_tabstrip_nodes[] = {
	{ CSG_TS_NODE_BAR,          0u,                      "div",    "agy-browser-tabstrip",        "agy-tabstrip agy-tabstrip--top", "", 0.0f,    0.0f,  1829.0f, 36.0f, 0u,                    0u },
	{ CSG_TS_NODE_VIEWPORT,     CSG_TS_NODE_BAR,         "div",    "agy-tabstrip-viewport",       "agy-tabstrip-viewport",          "", 10.0f,   4.5f,  1700.0f, 26.0f, 0u,                    0u },
	{ CSG_TS_NODE_SCROLL_LEFT,  CSG_TS_NODE_VIEWPORT,    "button", "agy-tabstrip-scroll-left",    "agy-tabstrip-scroll-btn agy-tabstrip-scroll-btn--left",  "", 10.0f, 6.5f, 22.0f, 22.0f, CSG_TS_EV_SCROLL_LEFT,  CSG_TS_EVMASK_CLICK },
	{ CSG_TS_NODE_TABS_TRACK,   CSG_TS_NODE_VIEWPORT,    "div",    "agy-tabstrip-tabs",           "agy-tabstrip-tabs",              "", 10.0f,   5.5f,  1425.97f, 24.0f, 0u,                   0u },
	{ CSG_TS_NODE_SCROLL_RIGHT, CSG_TS_NODE_VIEWPORT,    "button", "agy-tabstrip-scroll-right",   "agy-tabstrip-scroll-btn agy-tabstrip-scroll-btn--right", "", 1658.0f, 6.5f, 22.0f, 22.0f, CSG_TS_EV_SCROLL_RIGHT, CSG_TS_EVMASK_CLICK },
	{ CSG_TS_NODE_NEW_BTN,      CSG_TS_NODE_VIEWPORT,    "button", "agy-tabstrip-new-btn",        "agy-tabstrip-new",               "+", 1438.97f, 4.5f, 26.0f, 26.0f, CSG_TS_EV_NEW_TAB,      CSG_TS_EVMASK_CLICK },
	{ CSG_TS_NODE_ACTIONS,      CSG_TS_NODE_BAR,         "div",    "agy-tabstrip-actions",        "agy-tabstrip-actions",           "", 1718.0f, 5.5f,  101.0f,  24.0f, 0u,                    0u },
	{ CSG_TS_NODE_WINCONTROLS,  CSG_TS_NODE_ACTIONS,     "div",    "agy-tabstrip-wincontrols",    "agy-tabstrip-wincontrols",       "", 1724.0f, 5.5f,  95.0f,   24.0f, 0u,                    0u },
	{ CSG_TS_NODE_WIN_MINIMIZE, CSG_TS_NODE_WINCONTROLS, "button", "agy-tabstrip-winbtn-minimize","agy-tabstrip-winbtn agy-tabstrip-winbtn--minimize", "", 1731.0f, 5.5f, 28.0f, 24.0f, CSG_TS_EV_WIN_MINIMIZE, CSG_TS_EVMASK_CLICK },
	{ CSG_TS_NODE_WIN_MAXIMIZE, CSG_TS_NODE_WINCONTROLS, "button", "agy-tabstrip-winbtn-maximize","agy-tabstrip-winbtn agy-tabstrip-winbtn--maximize", "", 1761.0f, 5.5f, 28.0f, 24.0f, CSG_TS_EV_WIN_MAXIMIZE, CSG_TS_EVMASK_CLICK },
	{ CSG_TS_NODE_WIN_CLOSE,    CSG_TS_NODE_WINCONTROLS, "button", "agy-tabstrip-winbtn-close",   "agy-tabstrip-winbtn agy-tabstrip-winbtn--close",    "", 1791.0f, 5.5f, 28.0f, 24.0f, CSG_TS_EV_WIN_CLOSE,    CSG_TS_EVMASK_CLICK }
};

static const csg_uikit_event_binding_t g_tabstrip_events[] = {
	{ CSG_TS_EV_SELECT_TAB,   "click", "tabstrip:select" },
	{ CSG_TS_EV_CLOSE_TAB,    "click", "tabstrip:close" },
	{ CSG_TS_EV_NEW_TAB,      "click", "tabstrip:new" },
	{ CSG_TS_EV_SCROLL_LEFT,  "click", "tabstrip:scroll-left" },
	{ CSG_TS_EV_SCROLL_RIGHT, "click", "tabstrip:scroll-right" },
	{ CSG_TS_EV_WIN_MINIMIZE, "click", "window:minimize" },
	{ CSG_TS_EV_WIN_MAXIMIZE, "click", "window:toggle-maximize" },
	{ CSG_TS_EV_WIN_CLOSE,    "click", "window:close" }
};

static const csg_uikit_surface_t g_tabstrip_surface = {
	"tabstrip-port",
	g_tabstrip_nodes,
	sizeof(g_tabstrip_nodes) / sizeof(g_tabstrip_nodes[0]),
	g_tabstrip_tokens,
	sizeof(g_tabstrip_tokens) / sizeof(g_tabstrip_tokens[0]),
	g_tabstrip_events,
	sizeof(g_tabstrip_events) / sizeof(g_tabstrip_events[0])
};

typedef struct default_tab_seed {
	const char *id;
	const char *title;
	const char *age;
	uint8_t     active;
	uint8_t     has_activity_dot;
	uint8_t     working;
} default_tab_seed_t;

static const default_tab_seed_t g_default_tabs[] = {
	{ "tab-lil-xan",        "lil xan",         "6m",  1u, 1u, 0u },
	{ "tab-kruger",         "kruger",          "8h",  0u, 0u, 0u },
	{ "tab-wisp-baby",      "wisp.baby stuff", "2d",  0u, 0u, 0u },
	{ "tab-holt",           "holt",            "20h", 0u, 0u, 0u },
	{ "tab-vibeos",         "vibeOS",          "8h",  0u, 0u, 0u },
	{ "tab-trolling",       "trolling",        "2d",  0u, 0u, 0u },
	{ "tab-fracital",       "fracital",        "2d",  0u, 0u, 0u },
	{ "tab-holywisp",       "holyWisp",        "1m",  0u, 0u, 1u },
	{ "tab-kewl",           "kewl",            "2d",  0u, 0u, 0u },
	{ "tab-poppytroppy",    "poppytroppy",     "2d",  0u, 0u, 0u },
	{ "tab-flying-gorilla", "Flying Gorilla",  "2d",  0u, 0u, 0u },
	{ "tab-abstract-v2",    "abstract v2",     "2d",  0u, 0u, 0u },
	{ "tab-estrogen",       "estrogen",        "2d",  0u, 0u, 0u }
};

const csg_uikit_surface_t *csg_uikit_tabstrip_port_surface(void)
{
	return &g_tabstrip_surface;
}

bool csg_uikit_tabstrip_port_register(void)
{
	return csg_vdom_register_surface(CSG_SURF_ID_TABSTRIP_PORT, &g_tabstrip_surface);
}

const csg_uikit_node_t *csg_uikit_tabstrip_port_find_node(uint16_t id)
{
	size_t i;
	for (i = 0u; i < g_tabstrip_surface.node_count; ++i) {
		if (g_tabstrip_nodes[i].id == id) {
			return &g_tabstrip_nodes[i];
		}
	}
	return NULL;
}

const char *csg_uikit_tabstrip_port_find_token(const char *css_var)
{
	size_t i;
	if (!css_var) {
		return NULL;
	}
	for (i = 0u; i < g_tabstrip_surface.token_count; ++i) {
		if (strcmp(g_tabstrip_tokens[i].css_var, css_var) == 0) {
			return g_tabstrip_tokens[i].value;
		}
	}
	return NULL;
}

const csg_uikit_event_binding_t *csg_uikit_tabstrip_port_find_event(uint16_t event_id)
{
	size_t i;
	for (i = 0u; i < g_tabstrip_surface.event_count; ++i) {
		if (g_tabstrip_events[i].event_id == event_id) {
			return &g_tabstrip_events[i];
		}
	}
	return NULL;
}

const csg_tabstrip_glyph_t *csg_uikit_tabstrip_port_glyphs(size_t *out_count)
{
	if (out_count) {
		*out_count = sizeof(g_tabstrip_glyphs) / sizeof(g_tabstrip_glyphs[0]);
	}
	return g_tabstrip_glyphs;
}

const csg_tabstrip_glyph_t *csg_uikit_tabstrip_port_find_glyph(const char *id)
{
	size_t i;
	size_t n = sizeof(g_tabstrip_glyphs) / sizeof(g_tabstrip_glyphs[0]);
	if (!id) {
		return NULL;
	}
	for (i = 0u; i < n; ++i) {
		if (strcmp(g_tabstrip_glyphs[i].id, id) == 0) {
			return &g_tabstrip_glyphs[i];
		}
	}
	return NULL;
}

const csg_tabstrip_rect_t *csg_uikit_tabstrip_port_rects(size_t *out_count)
{
	if (out_count) {
		*out_count = sizeof(g_tabstrip_rects) / sizeof(g_tabstrip_rects[0]);
	}
	return g_tabstrip_rects;
}

void csg_tabstrip_port_layout_rects(csg_tabstrip_port_state_t *st)
{
	float cursor_x = CSG_TABSTRIP_PAD_X;
	uint8_t i;
	if (!st) {
		return;
	}
	for (i = 0u; i < st->tab_count; ++i) {
		size_t title_len = strlen(st->tabs[i].title);
		size_t age_len = strlen(st->tabs[i].age);
		float est_w = CSG_TABSTRIP_TAB_PAD_LEFT + CSG_TABSTRIP_TAB_PAD_RIGHT +
		              (float)(title_len * 7u) + (float)(age_len * 6u) + 12.0f;
		if (est_w < 68.0f) {
			est_w = 68.0f;
		}
		if (est_w > CSG_TABSTRIP_TAB_MAX_W) {
			est_w = CSG_TABSTRIP_TAB_MAX_W;
		}
		st->tabs[i].x = cursor_x;
		st->tabs[i].w = est_w;
		cursor_x += est_w + CSG_TABSTRIP_TAB_GAP;
	}
}

void csg_tabstrip_port_init(csg_tabstrip_port_state_t *st)
{
	size_t i;
	size_t seed_count = sizeof(g_default_tabs) / sizeof(g_default_tabs[0]);
	if (!st) {
		return;
	}
	memset(st, 0, sizeof(*st));
	if (seed_count > CSG_TABSTRIP_MAX_TABS) {
		seed_count = CSG_TABSTRIP_MAX_TABS;
	}
	for (i = 0u; i < seed_count; ++i) {
		copy_str(st->tabs[i].id, sizeof(st->tabs[i].id), g_default_tabs[i].id);
		copy_str(st->tabs[i].title, sizeof(st->tabs[i].title), g_default_tabs[i].title);
		copy_str(st->tabs[i].age, sizeof(st->tabs[i].age), g_default_tabs[i].age);
		st->tabs[i].active = g_default_tabs[i].active;
		st->tabs[i].has_activity_dot = g_default_tabs[i].has_activity_dot;
		st->tabs[i].working = g_default_tabs[i].working;
		if (g_default_tabs[i].active) {
			st->active_index = (uint8_t)i;
		}
	}
	st->tab_count = (uint8_t)seed_count;
	st->next_tab_seq = (uint16_t)(seed_count + 1u);
	csg_tabstrip_port_layout_rects(st);
}

bool csg_tabstrip_port_select(csg_tabstrip_port_state_t *st, uint8_t index)
{
	uint8_t i;
	if (!st || index >= st->tab_count) {
		return false;
	}
	for (i = 0u; i < st->tab_count; ++i) {
		uint8_t is_active = (i == index) ? 1u : 0u;
		st->tabs[i].active = is_active;
		st->tabs[i].has_activity_dot = is_active;
	}
	st->active_index = index;
	return true;
}

bool csg_tabstrip_port_close_tab(csg_tabstrip_port_state_t *st, uint8_t index)
{
	uint8_t i;
	if (!st || index >= st->tab_count || st->tab_count <= 1u) {
		return false;
	}
	for (i = index; (uint8_t)(i + 1u) < st->tab_count; ++i) {
		st->tabs[i] = st->tabs[i + 1u];
	}
	st->tab_count--;
	if (st->active_index >= st->tab_count) {
		st->active_index = (uint8_t)(st->tab_count - 1u);
	}
	csg_tabstrip_port_select(st, st->active_index);
	csg_tabstrip_port_layout_rects(st);
	return true;
}

int csg_tabstrip_port_new_tab(csg_tabstrip_port_state_t *st, const char *title, const char *age)
{
	uint8_t idx;
	if (!st || st->tab_count >= CSG_TABSTRIP_MAX_TABS) {
		return -1;
	}
	idx = st->tab_count;
	memset(&st->tabs[idx], 0, sizeof(st->tabs[idx]));
	(void)snprintf(st->tabs[idx].id, sizeof(st->tabs[idx].id), "tab-%u", (unsigned)st->next_tab_seq);
	st->next_tab_seq++;
	copy_str(st->tabs[idx].title, sizeof(st->tabs[idx].title), title ? title : "New Chat");
	copy_str(st->tabs[idx].age, sizeof(st->tabs[idx].age), age ? age : "now");
	st->tab_count++;
	csg_tabstrip_port_select(st, idx);
	csg_tabstrip_port_layout_rects(st);
	return (int)idx;
}

void csg_tabstrip_port_win_minimize(csg_tabstrip_port_state_t *st)
{
	if (st) {
		st->minimized = 1u;
	}
}

void csg_tabstrip_port_win_toggle_maximize(csg_tabstrip_port_state_t *st)
{
	if (st) {
		st->maximized = st->maximized ? 0u : 1u;
	}
}

void csg_tabstrip_port_win_close(csg_tabstrip_port_state_t *st)
{
	if (st) {
		st->close_requested = 1u;
	}
}

void csg_tabstrip_port_render_vdom(const csg_tabstrip_port_state_t *st, csg_vdom_t *v)
{
	uint8_t i;
	if (!st || !v) {
		return;
	}
	csg_vdom_begin_frame(v);
	csg_vdom_mount_surface(v, &g_tabstrip_surface);

	for (i = 0u; i < st->tab_count; ++i) {
		uint16_t tab_id = (uint16_t)(CSG_TS_NODE_TAB_BASE + i);
		uint16_t close_id = (uint16_t)(CSG_TS_NODE_TAB_CLOSE_BASE + i);
		const csg_tabstrip_tab_t *tab = &st->tabs[i];
		char label_buf[64];

		(void)snprintf(label_buf, sizeof(label_buf), "%s %s", tab->title, tab->age);
		csg_vdom_elem(v, tab_id, CSG_TS_NODE_TABS_TRACK, "div");
		csg_vdom_attr(v, tab_id, "class", "agy-tab");
		csg_vdom_attr(v, tab_id, "role", "tab");
		csg_vdom_attr(v, tab_id, "data-tab-id", tab->id);
		csg_vdom_attr(v, tab_id, "data-active", tab->active ? "1" : "0");
		csg_vdom_attr(v, tab_id, "data-activity-dot", tab->has_activity_dot ? "1" : "0");
		csg_vdom_text(v, tab_id, label_buf);
		csg_vdom_on(v, tab_id, CSG_EV_CLICK, CSG_TS_EV_SELECT_TAB);

		csg_vdom_elem(v, close_id, tab_id, "button");
		csg_vdom_attr(v, close_id, "class", "agy-tab-close");
		csg_vdom_attr(v, close_id, "aria-label", "Close tab");
		csg_vdom_on(v, close_id, CSG_EV_CLICK, CSG_TS_EV_CLOSE_TAB);
	}
}
