#include "uikit/orchestrator/csg_uikit_swarm_panel.h"

#include <string.h>

/* Patch opcodes matching src/web/csg_vdom.h and csg_vdom_applier.js */
enum {
	SWARM_OP_CREATE_ELEM = 0x01,
	SWARM_OP_SET_TEXT    = 0x02,
	SWARM_OP_SET_ATTR    = 0x03,
	SWARM_OP_SET_STYLE   = 0x05,
	SWARM_OP_CLEAR_ROOT  = 0x07,
	SWARM_OP_SET_SVG     = 0x08
};

static const char k_svg_chevron[] =
	"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"16\" height=\"16\" "
	"viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" "
	"class=\"shrink-0 text-muted-foreground\">"
	"<path d=\"M517.85-480L354.92-642.92q-8.31-8.31-8.5-20.88t8.5-21.27"
	"T376-693.77t21.08,8.69L576.85-505.31q5.62,5.62 7.92,11.85T587.08-480"
	"t-2.31,13.46t-7.92,11.85L397.08-274.92q-8.31,8.31-20.88,8.5"
	"t-21.27-8.5T346.23-296t8.69-21.08L517.85-480Z\"></path></svg>";

static const char k_cls_tab_on[] =
	"px-2.5 py-1.5 text-xs font-medium border-b-2 transition-colors "
	"cursor-pointer bg-transparent border-primary text-foreground";

static const char k_cls_tab_off[] =
	"px-2.5 py-1.5 text-xs font-medium border-b-2 transition-colors "
	"cursor-pointer bg-transparent border-transparent text-muted-foreground "
	"hover:text-foreground";

/* Real Gemini palette + Stock Dark tokens */
static const csg_uikit_token_t k_swarm_tokens[] = {
	{ "--background",       "#101010" },
	{ "--card",             "#191919" },
	{ "--border",           "#191919" },
	{ "--foreground",       "#cccccc" },
	{ "--muted-foreground", "#6e6e6e" },
	{ "--primary",          "#3884f4" },
	{ "--success",          "#4cbd9f" },
	{ "--error",            "#e23a3a" },
	{ "--accent-magenta",   "#b668a4" },
	{ "--accent-plum",      "#994b75" },
	{ "--accent-gold",      "#caaa6f" },
	{ "--secondary",        "#272727" },
	{ "--muted",            "#151515" }
};

static const csg_uikit_event_binding_t k_swarm_events[] = {
	{ CSG_SWARM_EV_TAB_OVERVIEW, "click",   "swarm_panel.tab_overview" },
	{ CSG_SWARM_EV_TAB_BOARD,    "click",   "swarm_panel.tab_board" },
	{ CSG_SWARM_EV_TAB_MEMBERS,  "click",   "swarm_panel.tab_members" },
	{ CSG_SWARM_EV_TAB_GRAPH,    "click",   "swarm_panel.tab_graph" },
	{ CSG_SWARM_EV_BOARD_FILTER, "input",   "swarm_panel.board_filter" },
	{ CSG_SWARM_EV_RUNNING_MORE, "click",   "swarm_panel.running_more" },
	{ CSG_SWARM_EV_COMPARE_NOW,  "click",   "swarm_panel.compare_now" },
	{ CSG_SWARM_EV_OPEN_MEMBER,  "click",   "swarm_panel.open_member" },
	{ CSG_SWARM_EV_REFRESH,      "click",   "swarm_panel.refresh" },
	{ CSG_SWARM_EV_TAB_KEYDOWN,  "keydown", "swarm_panel.tab_keydown" }
};

static const csg_uikit_node_t k_swarm_nodes[] = {
	{ CSG_SWARM_NODE_ROOT, 0, "div", NULL,
	  "flex flex-col h-full w-full min-h-0 bg-background text-foreground overflow-hidden", NULL,
	  0.0f, 0.0f, 360.0f, 640.0f, 0u, 0u },
	{ CSG_SWARM_NODE_HEADER, CSG_SWARM_NODE_ROOT, "div", NULL,
	  "flex items-center gap-2 px-3 py-2 border-b border-border shrink-0", NULL,
	  0.0f, 0.0f, 360.0f, 36.0f, 0u, 0u },
	{ CSG_SWARM_NODE_ICON_WRAP, CSG_SWARM_NODE_HEADER, "span", NULL,
	  "flex", NULL,
	  12.0f, 10.0f, 16.0f, 16.0f, 0u, 0u },
	{ CSG_SWARM_NODE_ICON_IMG, CSG_SWARM_NODE_ICON_WRAP, "img", NULL,
	  "w-full h-full rounded-sm object-contain", NULL,
	  12.0f, 10.0f, 16.0f, 16.0f, 0u, 0u },
	{ CSG_SWARM_NODE_TITLE, CSG_SWARM_NODE_HEADER, "span", NULL,
	  "text-sm font-medium text-foreground truncate flex-1", "Swarm",
	  36.0f, 8.0f, 312.0f, 20.0f, 0u, 0u },
	{ CSG_SWARM_NODE_TABLIST, CSG_SWARM_NODE_ROOT, "div", NULL,
	  "flex items-center gap-1 px-2 border-b border-border shrink-0 overflow-x-auto", NULL,
	  0.0f, 36.0f, 360.0f, 32.0f, 0u, 0u },
	{ CSG_SWARM_NODE_TAB_OVERVIEW, CSG_SWARM_NODE_TABLIST, "button", "swarm-tab-overview",
	  k_cls_tab_on, "Overview",
	  8.0f, 36.0f, 74.0f, 30.0f, CSG_SWARM_EV_TAB_OVERVIEW, (uint8_t)((1u << 1) | (1u << 4)) },
	{ CSG_SWARM_NODE_TAB_BOARD, CSG_SWARM_NODE_TABLIST, "button", "swarm-tab-board",
	  k_cls_tab_off, "Board 0",
	  86.0f, 36.0f, 66.0f, 30.0f, CSG_SWARM_EV_TAB_BOARD, (uint8_t)((1u << 1) | (1u << 4)) },
	{ CSG_SWARM_NODE_TAB_MEMBERS, CSG_SWARM_NODE_TABLIST, "button", "swarm-tab-members",
	  k_cls_tab_off, "Members 0",
	  156.0f, 36.0f, 82.0f, 30.0f, CSG_SWARM_EV_TAB_MEMBERS, (uint8_t)((1u << 1) | (1u << 4)) },
	{ CSG_SWARM_NODE_TAB_GRAPH, CSG_SWARM_NODE_TABLIST, "button", "swarm-tab-graph",
	  k_cls_tab_off, "Graph",
	  242.0f, 36.0f, 56.0f, 30.0f, CSG_SWARM_EV_TAB_GRAPH, (uint8_t)((1u << 1) | (1u << 4)) },
	{ CSG_SWARM_NODE_BODY, CSG_SWARM_NODE_ROOT, "div", NULL,
	  "flex flex-col flex-1 min-h-0 overflow-hidden", NULL,
	  0.0f, 68.0f, 360.0f, 572.0f, 0u, 0u },
	{ CSG_SWARM_NODE_OV_PANEL, CSG_SWARM_NODE_BODY, "div", "swarm-tabpanel-overview",
	  "flex flex-col gap-3 p-3 overflow-y-auto flex-1 min-h-0", NULL,
	  0.0f, 68.0f, 360.0f, 572.0f, 0u, 0u },
	{ CSG_SWARM_NODE_GOAL_CARD, CSG_SWARM_NODE_OV_PANEL, "div", NULL,
	  "rounded-lg border border-border bg-card/60 p-2.5 flex flex-col gap-1", NULL,
	  12.0f, 80.0f, 336.0f, 56.0f, 0u, 0u },
	{ CSG_SWARM_NODE_GOAL_LABEL, CSG_SWARM_NODE_GOAL_CARD, "span", NULL,
	  "text-[10px] font-semibold tracking-wider uppercase text-muted-foreground", "GOAL",
	  22.0f, 90.0f, 316.0f, 14.0f, 0u, 0u },
	{ CSG_SWARM_NODE_GOAL_TITLE, CSG_SWARM_NODE_GOAL_CARD, "div", NULL,
	  "text-sm font-medium text-foreground", "Active Swarm",
	  22.0f, 108.0f, 316.0f, 20.0f, 0u, 0u },
	{ CSG_SWARM_NODE_RUN_SECTION, CSG_SWARM_NODE_OV_PANEL, "div", NULL,
	  "flex flex-col gap-1.5", NULL,
	  12.0f, 148.0f, 336.0f, 60.0f, 0u, 0u },
	{ CSG_SWARM_NODE_RUN_HEAD, CSG_SWARM_NODE_RUN_SECTION, "div", NULL,
	  "flex items-center justify-between px-0.5", NULL,
	  12.0f, 148.0f, 336.0f, 18.0f, 0u, 0u },
	{ CSG_SWARM_NODE_RUN_COUNT, CSG_SWARM_NODE_RUN_HEAD, "span", NULL,
	  "text-xs font-medium text-secondary-foreground", "Running 0",
	  14.0f, 148.0f, 80.0f, 18.0f, 0u, 0u },
	{ CSG_SWARM_NODE_WAIT_COUNT, CSG_SWARM_NODE_RUN_HEAD, "span", NULL,
	  "text-[11px] text-muted-foreground", "0 waiting",
	  268.0f, 148.0f, 78.0f, 18.0f, 0u, 0u },
	{ CSG_SWARM_NODE_RUN_LIST, CSG_SWARM_NODE_RUN_SECTION, "div", NULL,
	  "flex flex-col gap-1.5", NULL,
	  12.0f, 172.0f, 336.0f, 36.0f, 0u, 0u },
	{ CSG_SWARM_NODE_RUN_EMPTY, CSG_SWARM_NODE_RUN_LIST, "div", NULL,
	  "px-2 py-2 text-xs text-muted-foreground", "Nothing is running right now",
	  12.0f, 172.0f, 336.0f, 32.0f, 0u, 0u },
	{ CSG_SWARM_NODE_SUMMARY_CARD, CSG_SWARM_NODE_OV_PANEL, "div", NULL,
	  "rounded-lg border border-border bg-card/40 px-2.5 py-2 flex items-center justify-between gap-2 text-xs text-muted-foreground", NULL,
	  12.0f, 220.0f, 336.0f, 34.0f, 0u, 0u },
	{ CSG_SWARM_NODE_SUMMARY_TEXT, CSG_SWARM_NODE_SUMMARY_CARD, "span", NULL,
	  "truncate", "0 of 0 tasks done - 0 in review - 0 threads open",
	  22.0f, 228.0f, 290.0f, 18.0f, 0u, 0u },
	{ CSG_SWARM_NODE_SUMMARY_ICON, CSG_SWARM_NODE_SUMMARY_CARD, "span", NULL,
	  "shrink-0 text-muted-foreground", NULL,
	  322.0f, 229.0f, 16.0f, 16.0f, 0u, 0u },
	{ CSG_SWARM_NODE_PROG_SECTION, CSG_SWARM_NODE_OV_PANEL, "div", NULL,
	  "flex flex-col gap-1.5 pt-1", NULL,
	  12.0f, 266.0f, 336.0f, 32.0f, 0u, 0u },
	{ CSG_SWARM_NODE_PROG_HEAD, CSG_SWARM_NODE_PROG_SECTION, "div", NULL,
	  "flex items-center justify-between text-[10px] uppercase tracking-wider text-muted-foreground", NULL,
	  12.0f, 270.0f, 336.0f, 16.0f, 0u, 0u },
	{ CSG_SWARM_NODE_PROG_LABEL, CSG_SWARM_NODE_PROG_HEAD, "span", NULL,
	  NULL, "PROGRESS (0%)",
	  12.0f, 270.0f, 120.0f, 16.0f, 0u, 0u },
	{ CSG_SWARM_NODE_COMPARE_BTN, CSG_SWARM_NODE_PROG_HEAD, "button", NULL,
	  "text-[11px] normal-case tracking-normal text-secondary-foreground hover:text-foreground cursor-pointer bg-transparent border-0 p-0",
	  "Compare with now",
	  240.0f, 270.0f, 108.0f, 16.0f, CSG_SWARM_EV_COMPARE_NOW, (uint8_t)(1u << 1) },
	{ CSG_SWARM_NODE_PROG_TRACK, CSG_SWARM_NODE_PROG_SECTION, "div", NULL,
	  "h-1.5 w-full rounded-full bg-border overflow-hidden", NULL,
	  12.0f, 292.0f, 336.0f, 6.0f, 0u, 0u },
	{ CSG_SWARM_NODE_PROG_FILL, CSG_SWARM_NODE_PROG_TRACK, "div", NULL,
	  "h-full bg-primary rounded-full transition-all", NULL,
	  12.0f, 292.0f, 0.0f, 6.0f, 0u, 0u }
};

static const csg_uikit_surface_t k_swarm_surface = {
	"swarm-panel",
	k_swarm_nodes,
	sizeof(k_swarm_nodes) / sizeof(k_swarm_nodes[0]),
	k_swarm_tokens,
	sizeof(k_swarm_tokens) / sizeof(k_swarm_tokens[0]),
	k_swarm_events,
	sizeof(k_swarm_events) / sizeof(k_swarm_events[0])
};

const csg_uikit_surface_t *csg_uikit_swarm_panel_surface(void) {
	return &k_swarm_surface;
}

/* --- Small zero-alloc string / math helpers (no libm, no stdio) --- */

static char ascii_lower(char c) {
	if (c >= 'A' && c <= 'Z') return (char)(c + ('a' - 'A'));
	return c;
}

static bool str_eq_ci(const char *a, const char *b) {
	if (!a || !b) return false;
	while (*a != '\0' && *b != '\0') {
		if (ascii_lower(*a) != ascii_lower(*b)) return false;
		a++;
		b++;
	}
	return *a == *b;
}

static bool str_contains_ci(const char *hay, const char *needle) {
	size_t nlen;
	if (!hay || !needle) return false;
	nlen = strlen(needle);
	if (nlen == 0u) return true;
	for (size_t i = 0u; hay[i] != '\0'; i++) {
		size_t j = 0u;
		while (j < nlen && hay[i + j] != '\0' &&
		       ascii_lower(hay[i + j]) == ascii_lower(needle[j])) {
			j++;
		}
		if (j == nlen) return true;
	}
	return false;
}

static bool is_ascii_ws(char c) {
	return c == ' ' || c == '\t' || c == '\r' || c == '\n' || c == '\v' || c == '\f';
}

static size_t trim_copy(const char *src, char *dst, size_t cap) {
	size_t start = 0u;
	size_t end;
	size_t out = 0u;
	if (!dst || cap == 0u) return 0u;
	dst[0] = '\0';
	if (!src) return 0u;
	while (src[start] != '\0' && is_ascii_ws(src[start])) start++;
	end = strlen(src);
	while (end > start && is_ascii_ws(src[end - 1u])) end--;
	while (start < end && out + 1u < cap) {
		dst[out++] = src[start++];
	}
	dst[out] = '\0';
	return out;
}

static bool buf_put_ch(char *dst, size_t cap, size_t *pos, char ch) {
	if (!dst || !pos || *pos + 1u >= cap) return false;
	dst[(*pos)++] = ch;
	dst[*pos] = '\0';
	return true;
}

static bool buf_put_str(char *dst, size_t cap, size_t *pos, const char *s) {
	if (!s) return true;
	while (*s != '\0') {
		if (!buf_put_ch(dst, cap, pos, *s++)) return false;
	}
	return true;
}

static bool buf_put_n(char *dst, size_t cap, size_t *pos, const char *s, size_t max_len) {
	size_t i = 0u;
	if (!s) return true;
	while (s[i] != '\0' && i < max_len) {
		if (!buf_put_ch(dst, cap, pos, s[i++])) return false;
	}
	return true;
}

static bool buf_put_u32(char *dst, size_t cap, size_t *pos, uint32_t v) {
	char tmp[16];
	size_t n = 0u;
	if (v == 0u) return buf_put_ch(dst, cap, pos, '0');
	while (v > 0u && n < sizeof(tmp)) {
		tmp[n++] = (char)('0' + (v % 10u));
		v /= 10u;
	}
	while (n > 0u) {
		if (!buf_put_ch(dst, cap, pos, tmp[--n])) return false;
	}
	return true;
}

static bool buf_put_i32(char *dst, size_t cap, size_t *pos, int32_t v) {
	if (v < 0) {
		if (!buf_put_ch(dst, cap, pos, '-')) return false;
		return buf_put_u32(dst, cap, pos, (uint32_t)(-(v + 1)) + 1u);
	}
	return buf_put_u32(dst, cap, pos, (uint32_t)v);
}

static bool buf_put_xml_escaped_n(char *dst, size_t cap, size_t *pos, const char *s, size_t max_len) {
	size_t i = 0u;
	if (!s) return true;
	while (s[i] != '\0' && i < max_len) {
		char c = s[i++];
		if (c == '&') {
			if (!buf_put_str(dst, cap, pos, "&amp;")) return false;
		} else if (c == '<') {
			if (!buf_put_str(dst, cap, pos, "&lt;")) return false;
		} else if (c == '>') {
			if (!buf_put_str(dst, cap, pos, "&gt;")) return false;
		} else if (c == '"') {
			if (!buf_put_str(dst, cap, pos, "&quot;")) return false;
		} else if (c == '\'') {
			if (!buf_put_str(dst, cap, pos, "&#39;")) return false;
		} else {
			if (!buf_put_ch(dst, cap, pos, c)) return false;
		}
	}
	return true;
}

static bool buf_put_collapsed_ws_n(char *dst, size_t cap, size_t *pos, const char *s, size_t max_len) {
	bool prev_ws = false;
	size_t emitted = 0u;
	if (!s) return true;
	for (size_t i = 0u; s[i] != '\0' && emitted < max_len; i++) {
		char c = s[i];
		if (is_ascii_ws(c)) {
			if (!prev_ws && emitted > 0u) {
				if (!buf_put_ch(dst, cap, pos, ' ')) return false;
				emitted++;
			}
			prev_ws = true;
		} else {
			if (!buf_put_ch(dst, cap, pos, c)) return false;
			emitted++;
			prev_ws = false;
		}
	}
	return true;
}

/* Pure C11 sin/cos on [-pi, pi] without libm */
static double swarm_wrap_pi(double x) {
	const double pi = 3.14159265358979323846;
	const double two_pi = 6.28318530717958647692;
	while (x > pi) x -= two_pi;
	while (x < -pi) x += two_pi;
	return x;
}

static double swarm_sin(double x) {
	double a = swarm_wrap_pi(x);
	double a2 = a * a;
	double term = a;
	double sum = a;
	for (int k = 1; k <= 6; k++) {
		term *= -a2 / (double)((2 * k) * (2 * k + 1));
		sum += term;
	}
	return sum;
}

static double swarm_cos(double x) {
	double a = swarm_wrap_pi(x);
	double a2 = a * a;
	double term = 1.0;
	double sum = 1.0;
	for (int k = 1; k <= 6; k++) {
		term *= -a2 / (double)((2 * k - 1) * (2 * k));
		sum += term;
	}
	return sum;
}

static int32_t swarm_round_i32(double v) {
	return (v >= 0.0) ? (int32_t)(v + 0.5) : (int32_t)(v - 0.5);
}

/* --- Public helpers --- */

csg_swarm_member_state_t csg_uikit_swarm_normalize_state(
	const char *wake_or_state,
	const char *phase,
	bool        running_flag
) {
	const char *w = wake_or_state ? wake_or_state : "";
	const char *p = phase ? phase : "";
	if (str_eq_ci(p, "killed") || str_eq_ci(w, "killed")) return CSG_SWARM_MEMBER_KILLED;
	if (str_eq_ci(p, "stopped") || str_eq_ci(w, "stopped")) return CSG_SWARM_MEMBER_STOPPED;
	if (str_eq_ci(w, "working") || str_eq_ci(w, "running") ||
	    str_eq_ci(p, "working") || running_flag) {
		return CSG_SWARM_MEMBER_WORKING;
	}
	if (str_eq_ci(w, "waiting") || str_eq_ci(w, "parked") || str_eq_ci(p, "running")) {
		return CSG_SWARM_MEMBER_WAITING;
	}
	return CSG_SWARM_MEMBER_WAITING;
}

const char *csg_uikit_swarm_tab_name(csg_swarm_tab_t tab) {
	switch (tab) {
	case CSG_SWARM_TAB_BOARD:    return "board";
	case CSG_SWARM_TAB_MEMBERS:  return "members";
	case CSG_SWARM_TAB_GRAPH:    return "graph";
	case CSG_SWARM_TAB_OVERVIEW:
	default:                     return "overview";
	}
}

const char *csg_uikit_swarm_member_state_label(csg_swarm_member_state_t state) {
	switch (state) {
	case CSG_SWARM_MEMBER_WORKING: return "Working";
	case CSG_SWARM_MEMBER_WAITING: return "Waiting";
	case CSG_SWARM_MEMBER_STOPPED: return "Stopped";
	case CSG_SWARM_MEMBER_KILLED:  return "Killed";
	default:                       return "Waiting";
	}
}

/* --- Binary patch writer matching csg_vdom_applier.js --- */

typedef struct swarm_writer {
	uint8_t *buf;
	uint32_t cap;
	uint32_t len;
	uint16_t next_id;
	bool     overflow;
} swarm_writer_t;

static void sw_init(swarm_writer_t *w, uint8_t *buf, uint32_t cap, uint16_t first_id) {
	w->buf      = buf;
	w->cap      = cap;
	w->len      = 0u;
	w->next_id  = first_id;
	w->overflow = false;
}

static uint16_t sw_alloc_id(swarm_writer_t *w) {
	if (w->next_id == 0xFFFFu) {
		w->overflow = true;
		return 0u;
	}
	return w->next_id++;
}

static bool sw_u8(swarm_writer_t *w, uint8_t b) {
	if (w->overflow || w->len + 1u > w->cap) {
		w->overflow = true;
		return false;
	}
	w->buf[w->len++] = b;
	return true;
}

static bool sw_u16(swarm_writer_t *w, uint16_t x) {
	if (w->overflow || w->len + 2u > w->cap) {
		w->overflow = true;
		return false;
	}
	w->buf[w->len++] = (uint8_t)((x >> 8) & 0xFFu);
	w->buf[w->len++] = (uint8_t)(x & 0xFFu);
	return true;
}

static bool sw_bytes(swarm_writer_t *w, const void *src, size_t n) {
	if (w->overflow || n > (size_t)(w->cap - w->len)) {
		w->overflow = true;
		return false;
	}
	if (n > 0u) memcpy(w->buf + w->len, src, n);
	w->len += (uint32_t)n;
	return true;
}

static void sw_clear(swarm_writer_t *w) {
	sw_u8(w, (uint8_t)SWARM_OP_CLEAR_ROOT);
}

static uint16_t sw_elem_id(swarm_writer_t *w, uint16_t id, uint16_t parent_id, const char *tag) {
	size_t tlen = strlen(tag);
	if (tlen > 255u) tlen = 255u;
	if (!sw_u8(w, (uint8_t)SWARM_OP_CREATE_ELEM)) return 0u;
	sw_u16(w, id);
	sw_u16(w, parent_id);
	sw_u8(w, (uint8_t)tlen);
	sw_bytes(w, tag, tlen);
	return id;
}

static uint16_t sw_elem(swarm_writer_t *w, uint16_t parent_id, const char *tag) {
	uint16_t id = sw_alloc_id(w);
	if (id == 0u) return 0u;
	return sw_elem_id(w, id, parent_id, tag);
}

static void sw_text(swarm_writer_t *w, uint16_t id, const char *text) {
	size_t len;
	if (!text) text = "";
	len = strlen(text);
	if (len > 65535u) len = 65535u;
	if (!sw_u8(w, (uint8_t)SWARM_OP_SET_TEXT)) return;
	sw_u16(w, id);
	sw_u16(w, (uint16_t)len);
	sw_bytes(w, text, len);
}

static void sw_attr(swarm_writer_t *w, uint16_t id, const char *key, const char *val) {
	size_t klen;
	size_t vlen;
	if (!key) return;
	if (!val) val = "";
	klen = strlen(key);
	vlen = strlen(val);
	if (klen > 255u) klen = 255u;
	if (vlen > 65535u) vlen = 65535u;
	if (!sw_u8(w, (uint8_t)SWARM_OP_SET_ATTR)) return;
	sw_u16(w, id);
	sw_u8(w, (uint8_t)klen);
	sw_bytes(w, key, klen);
	sw_u16(w, (uint16_t)vlen);
	sw_bytes(w, val, vlen);
}

static void sw_style(swarm_writer_t *w, uint16_t id, const char *prop, const char *val) {
	size_t plen;
	size_t vlen;
	if (!prop) return;
	if (!val) val = "";
	plen = strlen(prop);
	vlen = strlen(val);
	if (plen > 255u) plen = 255u;
	if (vlen > 255u) vlen = 255u;
	if (!sw_u8(w, (uint8_t)SWARM_OP_SET_STYLE)) return;
	sw_u16(w, id);
	sw_u8(w, (uint8_t)plen);
	sw_bytes(w, prop, plen);
	sw_u8(w, (uint8_t)vlen);
	sw_bytes(w, val, vlen);
}

static void sw_svg(swarm_writer_t *w, uint16_t id, const char *markup) {
	size_t len;
	if (!markup) return;
	len = strlen(markup);
	if (len > 65535u) len = 65535u;
	if (!sw_u8(w, (uint8_t)SWARM_OP_SET_SVG)) return;
	sw_u16(w, id);
	sw_u16(w, (uint16_t)len);
	sw_bytes(w, markup, len);
}

/* --- Section emitters --- */

static void emit_mini_spinner(swarm_writer_t *w, uint16_t parent_id) {
	static const char *const k_delays[4] = {
		"1.4s ease-in-out 0s infinite agentStateDot",
		"1.4s ease-in-out -1.05s infinite agentStateDot",
		"1.4s ease-in-out -0.35s infinite agentStateDot",
		"1.4s ease-in-out -0.7s infinite agentStateDot"
	};
	uint16_t sp = sw_elem(w, parent_id, "span");
	sw_attr(w, sp, "aria-hidden", "true");
	sw_attr(w, sp, "class", "grid place-content-center shrink-0 opacity-70");
	sw_attr(w, sp, "data-testid", "status-loading-spinner");
	sw_style(w, sp, "width", "16px");
	sw_style(w, sp, "height", "16px");
	sw_style(w, sp, "grid-template-columns", "repeat(2,4px)");
	sw_style(w, sp, "gap", "2px");
	for (size_t i = 0u; i < 4u; i++) {
		uint16_t dot = sw_elem(w, sp, "span");
		sw_attr(w, dot, "data-agent-state-dot", "");
		sw_attr(w, dot, "class", "rounded-full bg-current");
		sw_style(w, dot, "width", "4px");
		sw_style(w, dot, "height", "4px");
		sw_style(w, dot, "animation", k_delays[i]);
	}
}

static uint32_t count_state(const csg_swarm_panel_view_t *view, csg_swarm_member_state_t st) {
	uint32_t n = 0u;
	if (!view || !view->members) return 0u;
	for (size_t i = 0u; i < view->member_count; i++) {
		if (view->members[i].state == st) n++;
	}
	return n;
}

static uint32_t resolve_running_count(const csg_swarm_panel_view_t *view) {
	uint32_t actual = count_state(view, CSG_SWARM_MEMBER_WORKING);
	return (view->running_count > actual) ? view->running_count : actual;
}

static uint32_t resolve_waiting_count(const csg_swarm_panel_view_t *view) {
	uint32_t actual = count_state(view, CSG_SWARM_MEMBER_WAITING);
	return (view->waiting_count > actual) ? view->waiting_count : actual;
}

static uint32_t resolve_members_count(const csg_swarm_panel_view_t *view) {
	uint32_t actual = (uint32_t)view->member_count;
	return (view->members_count > actual) ? view->members_count : actual;
}

static void emit_board_rows(
	swarm_writer_t              *w,
	uint16_t                     list_id,
	const csg_swarm_board_msg_t *board,
	size_t                       board_count,
	const char                  *filter
) {
	char q[128];
	size_t qlen = trim_copy(filter, q, sizeof(q));
	size_t matched = 0u;

	if (board && board_count > 0u) {
		size_t i = board_count;
		while (i > 0u) {
			char seq_buf[24];
			size_t sp = 0u;
			const csg_swarm_board_msg_t *m = &board[--i];
			const char *agent = m->agent ? m->agent : "";
			const char *time_s = m->time ? m->time : "";
			const char *text = m->text ? m->text : "";

			seq_buf[0] = '\0';
			if (m->has_seq) {
				buf_put_u32(seq_buf, sizeof(seq_buf), &sp, m->seq);
			}

			if (qlen > 0u) {
				bool hit = str_contains_ci(agent, q) ||
				           str_contains_ci(text, q) ||
				           (m->has_seq && str_contains_ci(seq_buf, q));
				if (!hit) continue;
			}

			matched++;
			uint16_t row = sw_elem(w, list_id, "div");
			sw_attr(w, row, "class",
			        "rounded-lg border border-border/60 bg-card/40 p-2 flex flex-col gap-1");
			sw_attr(w, row, "data-swarm-board-seq", seq_buf);

			uint16_t head = sw_elem(w, row, "div");
			sw_attr(w, head, "class", "flex items-center gap-1.5 text-[11px]");

			char hash_seq[32];
			size_t hp = 0u;
			buf_put_ch(hash_seq, sizeof(hash_seq), &hp, '#');
			buf_put_str(hash_seq, sizeof(hash_seq), &hp, seq_buf);
			uint16_t seq_el = sw_elem(w, head, "span");
			sw_attr(w, seq_el, "class", "font-mono text-muted-foreground");
			sw_text(w, seq_el, hash_seq);

			char at_agent[160];
			size_t ap = 0u;
			buf_put_ch(at_agent, sizeof(at_agent), &ap, '@');
			buf_put_n(at_agent, sizeof(at_agent), &ap, agent, 140u);
			uint16_t ag_el = sw_elem(w, head, "span");
			sw_attr(w, ag_el, "class", "font-mono font-medium text-foreground");
			sw_text(w, ag_el, at_agent);

			uint16_t tm_el = sw_elem(w, head, "span");
			sw_attr(w, tm_el, "class", "ml-auto text-muted-foreground font-mono text-[10px]");
			sw_text(w, tm_el, time_s);

			char body_buf[604];
			size_t bp = 0u;
			buf_put_n(body_buf, sizeof(body_buf), &bp, text, 600u);
			uint16_t txt_el = sw_elem(w, row, "div");
			sw_attr(w, txt_el, "class",
			        "text-xs text-secondary-foreground whitespace-pre-wrap break-words");
			sw_text(w, txt_el, body_buf);
		}
	}

	if (matched == 0u) {
		uint16_t empty = sw_elem(w, list_id, "div");
		sw_attr(w, empty, "class", "px-2 py-4 text-xs text-muted-foreground text-center");
		sw_text(w, empty, "No matching board messages");
	}
}

static void emit_overview_tab(
	swarm_writer_t               *w,
	uint16_t                      body_id,
	const csg_swarm_panel_view_t *view
) {
	uint32_t running_total = count_state(view, CSG_SWARM_MEMBER_WORKING);
	uint32_t running_count = resolve_running_count(view);
	uint32_t waiting_count = resolve_waiting_count(view);
	uint32_t total_tasks = view->total_tasks;
	if (view->member_count > total_tasks) total_tasks = (uint32_t)view->member_count;
	if (running_count > total_tasks) total_tasks = running_count;
	uint32_t pct = (total_tasks > 0u) ? ((view->done_count * 100u + total_tasks / 2u) / total_tasks) : 0u;
	if (pct > 100u) pct = 100u;

	const char *goal_title = (view->goal_title && view->goal_title[0])
		? view->goal_title
		: ((view->title && view->title[0]) ? view->title : "Active Swarm");

	uint16_t panel = sw_elem(w, body_id, "div");
	sw_attr(w, panel, "id", "swarm-tabpanel-overview");
	sw_attr(w, panel, "class", "flex flex-col gap-3 p-3 overflow-y-auto flex-1 min-h-0");
	sw_attr(w, panel, "role", "tabpanel");
	sw_attr(w, panel, "aria-labelledby", "swarm-tab-overview");
	sw_attr(w, panel, "data-swarm-tab-panel", "overview");

	uint16_t goal_card = sw_elem(w, panel, "div");
	sw_attr(w, goal_card, "class", "rounded-lg border border-border bg-card/60 p-2.5 flex flex-col gap-1");
	sw_attr(w, goal_card, "data-swarm-goal", "true");

	uint16_t goal_lbl = sw_elem(w, goal_card, "span");
	sw_attr(w, goal_lbl, "class", "text-[10px] font-semibold tracking-wider uppercase text-muted-foreground");
	sw_text(w, goal_lbl, "GOAL");

	uint16_t goal_t = sw_elem(w, goal_card, "div");
	sw_attr(w, goal_t, "class", "text-sm font-medium text-foreground");
	sw_text(w, goal_t, goal_title);

	if (view->goal_line && view->goal_line[0]) {
		uint16_t goal_l = sw_elem(w, goal_card, "div");
		sw_attr(w, goal_l, "class", "text-xs text-muted-foreground");
		sw_text(w, goal_l, view->goal_line);
	}

	uint16_t run_sec = sw_elem(w, panel, "div");
	sw_attr(w, run_sec, "class", "flex flex-col gap-1.5");

	uint16_t run_head = sw_elem(w, run_sec, "div");
	sw_attr(w, run_head, "class", "flex items-center justify-between px-0.5");

	char buf[160];
	size_t bp = 0u;
	buf_put_str(buf, sizeof(buf), &bp, "Running ");
	buf_put_u32(buf, sizeof(buf), &bp, running_count);
	uint16_t run_cnt = sw_elem(w, run_head, "span");
	sw_attr(w, run_cnt, "class", "text-xs font-medium text-secondary-foreground");
	sw_text(w, run_cnt, buf);

	bp = 0u;
	buf_put_u32(buf, sizeof(buf), &bp, waiting_count);
	buf_put_str(buf, sizeof(buf), &bp, " waiting");
	uint16_t wait_cnt = sw_elem(w, run_head, "span");
	sw_attr(w, wait_cnt, "class", "text-[11px] text-muted-foreground");
	sw_text(w, wait_cnt, buf);

	uint16_t run_list = sw_elem(w, run_sec, "div");
	sw_attr(w, run_list, "class", "flex flex-col gap-1.5");

	uint32_t shown = 0u;
	uint32_t cap = view->show_all_running ? running_total : CSG_SWARM_OVERVIEW_DEFAULT_CAP;
	if (view->members && running_total > 0u) {
		for (size_t i = 0u; i < view->member_count && shown < cap; i++) {
			const csg_swarm_member_desc_t *m = &view->members[i];
			if (m->state != CSG_SWARM_MEMBER_WORKING) continue;
			shown++;

			const char *name = (m->name && m->name[0]) ? m->name : "worker";
			const char *role = (m->role && m->role[0]) ? m->role : "worker";
			const char *cid = m->conversation_id ? m->conversation_id : "";

			uint16_t btn = sw_elem(w, run_list, "button");
			sw_attr(w, btn, "type", "button");
			sw_attr(w, btn, "data-swarm-member-cid", cid);
			sw_attr(w, btn, "data-swarm-member-name", name);
			sw_attr(w, btn, "class",
			        "w-full text-left flex flex-col gap-1 rounded-lg border border-border "
			        "bg-card/60 hover:bg-secondary/60 px-2.5 py-2 cursor-pointer transition-colors");

			uint16_t top = sw_elem(w, btn, "div");
			sw_attr(w, top, "class", "flex items-center gap-1.5 min-w-0");

			uint16_t red_dot = sw_elem(w, top, "span");
			sw_attr(w, red_dot, "class", "w-1.5 h-1.5 rounded-full bg-red-500 shrink-0");

			emit_mini_spinner(w, top);

			char task_buf[192];
			size_t tp = 0u;
			if (m->task_title && m->task_title[0]) {
				buf_put_n(task_buf, sizeof(task_buf), &tp, m->task_title, 180u);
			} else {
				buf_put_n(task_buf, sizeof(task_buf), &tp, name, 100u);
				buf_put_str(task_buf, sizeof(task_buf), &tp, " (");
				buf_put_n(task_buf, sizeof(task_buf), &tp, role, 64u);
				buf_put_ch(task_buf, sizeof(task_buf), &tp, ')');
			}
			uint16_t title_el = sw_elem(w, top, "span");
			sw_attr(w, title_el, "class", "text-xs font-medium text-foreground truncate flex-1");
			sw_text(w, title_el, task_buf);

			uint16_t badge = sw_elem(w, top, "span");
			sw_attr(w, badge, "class",
			        "text-[10px] px-1.5 py-0.5 rounded-full bg-secondary "
			        "text-secondary-foreground shrink-0");
			sw_text(w, badge, m->is_review ? "In review" : "Running");

			uint16_t bot = sw_elem(w, btn, "div");
			sw_attr(w, bot, "class", "flex items-center gap-1.5 min-w-0");

			char at_buf[128];
			size_t ap = 0u;
			buf_put_ch(at_buf, sizeof(at_buf), &ap, '@');
			buf_put_n(at_buf, sizeof(at_buf), &ap, name, 120u);
			uint16_t at_el = sw_elem(w, bot, "span");
			sw_attr(w, at_el, "class",
			        "text-[10px] font-mono px-1.5 py-0.5 rounded bg-muted "
			        "text-muted-foreground shrink-0");
			sw_text(w, at_el, at_buf);

			char snip_buf[120];
			size_t snp = 0u;
			if (m->last_text && m->last_text[0]) {
				buf_put_collapsed_ws_n(snip_buf, sizeof(snip_buf), &snp, m->last_text, 110u);
			} else {
				buf_put_str(snip_buf, sizeof(snip_buf), &snp, "Working...");
			}
			uint16_t snip_el = sw_elem(w, bot, "span");
			sw_attr(w, snip_el, "class", "text-[11px] text-muted-foreground truncate flex-1");
			sw_text(w, snip_el, snip_buf);
		}
	} else {
		uint16_t empty_r = sw_elem(w, run_list, "div");
		sw_attr(w, empty_r, "class", "px-2 py-2 text-xs text-muted-foreground");
		sw_text(w, empty_r, "Nothing is running right now");
	}

	if (running_total > CSG_SWARM_OVERVIEW_DEFAULT_CAP) {
		uint16_t more = sw_elem(w, run_sec, "button");
		sw_attr(w, more, "type", "button");
		sw_attr(w, more, "data-swarm-running-more", "true");
		sw_attr(w, more, "class",
		        "text-xs text-muted-foreground hover:text-foreground cursor-pointer px-2 py-1 text-left");
		if (view->show_all_running) {
			sw_text(w, more, "Show less");
		} else {
			bp = 0u;
			buf_put_ch(buf, sizeof(buf), &bp, '+');
			buf_put_u32(buf, sizeof(buf), &bp, running_total - shown);
			buf_put_str(buf, sizeof(buf), &bp, " more");
			sw_text(w, more, buf);
		}
	}

	uint16_t sum_card = sw_elem(w, panel, "div");
	sw_attr(w, sum_card, "class",
	        "rounded-lg border border-border bg-card/40 px-2.5 py-2 flex items-center "
	        "justify-between gap-2 text-xs text-muted-foreground");
	bp = 0u;
	buf_put_u32(buf, sizeof(buf), &bp, view->done_count);
	buf_put_str(buf, sizeof(buf), &bp, " of ");
	buf_put_u32(buf, sizeof(buf), &bp, total_tasks);
	buf_put_str(buf, sizeof(buf), &bp, " tasks done - ");
	buf_put_u32(buf, sizeof(buf), &bp, view->in_review_count);
	buf_put_str(buf, sizeof(buf), &bp, " in review - ");
	buf_put_u32(buf, sizeof(buf), &bp, running_count + waiting_count);
	buf_put_str(buf, sizeof(buf), &bp, " threads open");
	uint16_t sum_txt = sw_elem(w, sum_card, "span");
	sw_attr(w, sum_txt, "class", "truncate");
	sw_text(w, sum_txt, buf);

	uint16_t chev = sw_elem(w, sum_card, "svg");
	sw_svg(w, chev, k_svg_chevron);

	uint16_t prog = sw_elem(w, panel, "div");
	sw_attr(w, prog, "class", "flex flex-col gap-1.5 pt-1");
	sw_attr(w, prog, "data-swarm-progress", "true");

	uint16_t prog_head = sw_elem(w, prog, "div");
	sw_attr(w, prog_head, "class",
	        "flex items-center justify-between text-[10px] uppercase tracking-wider text-muted-foreground");
	bp = 0u;
	buf_put_str(buf, sizeof(buf), &bp, "PROGRESS (");
	buf_put_u32(buf, sizeof(buf), &bp, pct);
	buf_put_str(buf, sizeof(buf), &bp, "%)");
	uint16_t prog_lbl = sw_elem(w, prog_head, "span");
	sw_text(w, prog_lbl, buf);

	uint16_t cmp = sw_elem(w, prog_head, "button");
	sw_attr(w, cmp, "type", "button");
	sw_attr(w, cmp, "data-swarm-compare", "true");
	sw_attr(w, cmp, "class",
	        "text-[11px] normal-case tracking-normal text-secondary-foreground "
	        "hover:text-foreground cursor-pointer bg-transparent border-0 p-0");
	sw_text(w, cmp, "Compare with now");

	uint16_t track = sw_elem(w, prog, "div");
	sw_attr(w, track, "class", "h-1.5 w-full rounded-full bg-border overflow-hidden");
	uint16_t fill = sw_elem(w, track, "div");
	sw_attr(w, fill, "class", "h-full bg-primary rounded-full transition-all");
	bp = 0u;
	buf_put_u32(buf, sizeof(buf), &bp, pct);
	buf_put_ch(buf, sizeof(buf), &bp, '%');
	sw_style(w, fill, "width", buf);
}

static void emit_board_tab(
	swarm_writer_t               *w,
	uint16_t                      body_id,
	const csg_swarm_panel_view_t *view
) {
	uint16_t panel = sw_elem(w, body_id, "div");
	sw_attr(w, panel, "id", "swarm-tabpanel-board");
	sw_attr(w, panel, "class", "flex flex-col gap-2 p-3 overflow-y-auto flex-1 min-h-0");
	sw_attr(w, panel, "role", "tabpanel");
	sw_attr(w, panel, "aria-labelledby", "swarm-tab-board");
	sw_attr(w, panel, "data-swarm-tab-panel", "board");

	uint16_t input = sw_elem(w, panel, "input");
	sw_attr(w, input, "type", "search");
	sw_attr(w, input, "aria-label", "Filter board messages");
	sw_attr(w, input, "data-swarm-board-filter", "true");
	sw_attr(w, input, "value", view->board_filter ? view->board_filter : "");
	sw_attr(w, input, "placeholder", "Filter board messages...");
	sw_attr(w, input, "class",
	        "w-full rounded-md border border-border bg-background px-2.5 py-1.5 "
	        "text-xs text-foreground placeholder:text-muted-foreground outline-none "
	        "focus:border-primary");

	uint16_t list = sw_elem(w, panel, "div");
	sw_attr(w, list, "class", "flex flex-col gap-1.5");
	sw_attr(w, list, "data-swarm-board-list", "true");
	emit_board_rows(w, list, view->board, view->board_count, view->board_filter);
}

static void emit_members_tab(
	swarm_writer_t               *w,
	uint16_t                      body_id,
	const csg_swarm_panel_view_t *view
) {
	static const csg_swarm_member_state_t k_groups[4] = {
		CSG_SWARM_MEMBER_WORKING,
		CSG_SWARM_MEMBER_WAITING,
		CSG_SWARM_MEMBER_STOPPED,
		CSG_SWARM_MEMBER_KILLED
	};
	static const char *const k_dots[4] = {
		"w-2 h-2 rounded-full shrink-0 bg-green-500",
		"w-2 h-2 rounded-full shrink-0 bg-primary",
		"w-2 h-2 rounded-full shrink-0 bg-muted-foreground",
		"w-2 h-2 rounded-full shrink-0 bg-red-500"
	};

	uint16_t panel = sw_elem(w, body_id, "div");
	sw_attr(w, panel, "id", "swarm-tabpanel-members");
	sw_attr(w, panel, "class", "flex flex-col gap-3 p-3 overflow-y-auto flex-1 min-h-0");
	sw_attr(w, panel, "role", "tabpanel");
	sw_attr(w, panel, "aria-labelledby", "swarm-tab-members");
	sw_attr(w, panel, "data-swarm-tab-panel", "members");

	uint32_t sections_emitted = 0u;
	for (size_t gi = 0u; gi < 4u; gi++) {
		csg_swarm_member_state_t st = k_groups[gi];
		uint32_t cnt = count_state(view, st);
		if (cnt == 0u || !view->members) continue;
		sections_emitted++;

		uint16_t sec = sw_elem(w, panel, "div");
		sw_attr(w, sec, "class", "flex flex-col gap-1");

		char hbuf[48];
		size_t hp = 0u;
		buf_put_str(hbuf, sizeof(hbuf), &hp, csg_uikit_swarm_member_state_label(st));
		buf_put_str(hbuf, sizeof(hbuf), &hp, " (");
		buf_put_u32(hbuf, sizeof(hbuf), &hp, cnt);
		buf_put_ch(hbuf, sizeof(hbuf), &hp, ')');
		uint16_t hdr = sw_elem(w, sec, "div");
		sw_attr(w, hdr, "class", "px-1 text-[11px] font-medium text-muted-foreground");
		sw_text(w, hdr, hbuf);

		uint16_t list = sw_elem(w, sec, "div");
		sw_attr(w, list, "class", "flex flex-col gap-0.5");

		for (size_t i = 0u; i < view->member_count; i++) {
			const csg_swarm_member_desc_t *m = &view->members[i];
			if (m->state != st) continue;
			const char *name = (m->name && m->name[0]) ? m->name : "worker";
			const char *cid = m->conversation_id ? m->conversation_id : "";

			uint16_t btn = sw_elem(w, list, "button");
			sw_attr(w, btn, "type", "button");
			sw_attr(w, btn, "data-swarm-member-cid", cid);
			sw_attr(w, btn, "data-swarm-member-name", name);
			sw_attr(w, btn, "class",
			        "w-full text-left flex items-center gap-2 rounded-md px-2 py-1.5 "
			        "hover:bg-secondary/70 cursor-pointer bg-transparent border-0 transition-colors");

			uint16_t dot = sw_elem(w, btn, "span");
			sw_attr(w, dot, "class", k_dots[gi]);

			char at_buf[128];
			size_t ap = 0u;
			buf_put_ch(at_buf, sizeof(at_buf), &ap, '@');
			buf_put_n(at_buf, sizeof(at_buf), &ap, name, 120u);
			uint16_t nm = sw_elem(w, btn, "span");
			sw_attr(w, nm, "class", "text-xs font-mono text-foreground truncate flex-1");
			sw_text(w, nm, at_buf);

			if (m->model && m->model[0]) {
				uint16_t md = sw_elem(w, btn, "span");
				sw_attr(w, md, "class", "text-[10px] text-muted-foreground truncate max-w-[110px]");
				sw_text(w, md, m->model);
			}
			if (m->has_last_post_seq) {
				char seq_buf[24];
				size_t sp = 0u;
				buf_put_ch(seq_buf, sizeof(seq_buf), &sp, '#');
				buf_put_u32(seq_buf, sizeof(seq_buf), &sp, m->last_post_seq);
				uint16_t sq = sw_elem(w, btn, "span");
				sw_attr(w, sq, "class", "text-[10px] font-mono text-muted-foreground shrink-0");
				sw_text(w, sq, seq_buf);
			}
		}
	}

	if (sections_emitted == 0u) {
		uint16_t empty = sw_elem(w, panel, "div");
		sw_attr(w, empty, "class", "px-2 py-4 text-xs text-muted-foreground text-center");
		sw_text(w, empty, "No swarm members");
	}
}

static void emit_graph_tab(
	swarm_writer_t               *w,
	uint16_t                      body_id,
	const csg_swarm_panel_view_t *view
) {
	const int32_t cx = 180;
	const int32_t cy = 130;
	const double rx = 128.0;
	const double ry = 92.0;
	const double pi = 3.14159265358979323846;
	uint32_t active_total = 0u;
	size_t active_idx[CSG_SWARM_GRAPH_MAX_NODES];
	size_t shown = 0u;

	if (view->members) {
		for (size_t i = 0u; i < view->member_count; i++) {
			csg_swarm_member_state_t st = view->members[i].state;
			if (st == CSG_SWARM_MEMBER_WORKING || st == CSG_SWARM_MEMBER_WAITING) {
				if (shown < CSG_SWARM_GRAPH_MAX_NODES) active_idx[shown++] = i;
				active_total++;
			}
		}
	}

	char svg[8192];
	size_t sp = 0u;
	svg[0] = '\0';
	buf_put_str(svg, sizeof(svg), &sp,
	            "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 360 260\" "
	            "class=\"w-full max-w-[360px] h-auto text-foreground\">");

	for (size_t i = 0u; i < shown; i++) {
		double denom = (shown > 0u) ? (double)shown : 1.0;
		double angle = (2.0 * pi * (double)i) / denom - pi * 0.5;
		int32_t x = cx + swarm_round_i32(rx * swarm_cos(angle));
		int32_t y = cy + swarm_round_i32(ry * swarm_sin(angle));
		buf_put_str(svg, sizeof(svg), &sp, "<line x1=\"180\" y1=\"130\" x2=\"");
		buf_put_i32(svg, sizeof(svg), &sp, x);
		buf_put_str(svg, sizeof(svg), &sp, "\" y2=\"");
		buf_put_i32(svg, sizeof(svg), &sp, y);
		buf_put_str(svg, sizeof(svg), &sp,
		            "\" stroke=\"currentColor\" stroke-opacity=\"0.22\" stroke-width=\"1.2\" />");
	}

	buf_put_str(svg, sizeof(svg), &sp,
	            "<circle cx=\"180\" cy=\"130\" r=\"11\" fill=\"var(--error, #e23a3a)\" />"
	            "<text x=\"180\" y=\"152\" text-anchor=\"middle\" fill=\"currentColor\" "
	            "font-size=\"10\" font-weight=\"600\">coordinator</text>");

	for (size_t i = 0u; i < shown; i++) {
		const csg_swarm_member_desc_t *m = &view->members[active_idx[i]];
		const char *name = (m->name && m->name[0]) ? m->name : "worker";
		const char *cid = m->conversation_id ? m->conversation_id : "";
		const char *fill = (m->state == CSG_SWARM_MEMBER_WORKING)
			? "var(--success, #4cbd9f)"
			: "var(--primary, #3884f4)";
		double denom = (shown > 0u) ? (double)shown : 1.0;
		double angle = (2.0 * pi * (double)i) / denom - pi * 0.5;
		int32_t x = cx + swarm_round_i32(rx * swarm_cos(angle));
		int32_t y = cy + swarm_round_i32(ry * swarm_sin(angle));

		buf_put_str(svg, sizeof(svg), &sp, "<g data-swarm-graph-node=\"");
		buf_put_xml_escaped_n(svg, sizeof(svg), &sp, name, 64u);
		buf_put_str(svg, sizeof(svg), &sp, "\" data-swarm-member-cid=\"");
		buf_put_xml_escaped_n(svg, sizeof(svg), &sp, cid, 96u);
		buf_put_str(svg, sizeof(svg), &sp, "\" data-swarm-member-name=\"");
		buf_put_xml_escaped_n(svg, sizeof(svg), &sp, name, 64u);
		if (cid[0] != '\0') {
			buf_put_str(svg, sizeof(svg), &sp,
			            "\" role=\"button\" tabindex=\"0\" class=\"cursor-pointer\">");
		} else {
			buf_put_str(svg, sizeof(svg), &sp, "\">");
		}
		buf_put_str(svg, sizeof(svg), &sp, "<title>");
		buf_put_xml_escaped_n(svg, sizeof(svg), &sp, name, 64u);
		buf_put_str(svg, sizeof(svg), &sp, " (");
		buf_put_str(svg, sizeof(svg), &sp,
		            (m->state == CSG_SWARM_MEMBER_WORKING) ? "working" : "waiting");
		if (m->model && m->model[0]) {
			buf_put_str(svg, sizeof(svg), &sp, ", ");
			buf_put_xml_escaped_n(svg, sizeof(svg), &sp, m->model, 64u);
		}
		buf_put_str(svg, sizeof(svg), &sp, ")</title><circle cx=\"");
		buf_put_i32(svg, sizeof(svg), &sp, x);
		buf_put_str(svg, sizeof(svg), &sp, "\" cy=\"");
		buf_put_i32(svg, sizeof(svg), &sp, y);
		buf_put_str(svg, sizeof(svg), &sp, "\" r=\"6\" fill=\"");
		buf_put_str(svg, sizeof(svg), &sp, fill);
		buf_put_str(svg, sizeof(svg), &sp, "\" /><text x=\"");
		buf_put_i32(svg, sizeof(svg), &sp, x);
		buf_put_str(svg, sizeof(svg), &sp, "\" y=\"");
		buf_put_i32(svg, sizeof(svg), &sp, y + 15);
		buf_put_str(svg, sizeof(svg), &sp,
		            "\" text-anchor=\"middle\" fill=\"currentColor\" "
		            "font-size=\"9\" opacity=\"0.85\">");
		buf_put_xml_escaped_n(svg, sizeof(svg), &sp, name, 12u);
		buf_put_str(svg, sizeof(svg), &sp, "</text></g>");
	}

	if (!buf_put_str(svg, sizeof(svg), &sp, "</svg>")) {
		w->overflow = true;
		return;
	}

	uint16_t panel = sw_elem(w, body_id, "div");
	sw_attr(w, panel, "id", "swarm-tabpanel-graph");
	sw_attr(w, panel, "class", "flex flex-col gap-2 p-3 overflow-y-auto flex-1 min-h-0 items-center");
	sw_attr(w, panel, "role", "tabpanel");
	sw_attr(w, panel, "aria-labelledby", "swarm-tab-graph");
	sw_attr(w, panel, "data-swarm-tab-panel", "graph");

	uint16_t svg_el = sw_elem(w, panel, "svg");
	sw_svg(w, svg_el, svg);

	char note[128];
	size_t np = 0u;
	buf_put_u32(note, sizeof(note), &np, active_total);
	buf_put_str(note, sizeof(note), &np, " active/waiting workers connected to coordinator");
	if (active_total > (uint32_t)shown) {
		buf_put_str(note, sizeof(note), &np, " (+");
		buf_put_u32(note, sizeof(note), &np, active_total - (uint32_t)shown);
		buf_put_str(note, sizeof(note), &np, " more not shown)");
	}
	uint16_t note_el = sw_elem(w, panel, "div");
	sw_attr(w, note_el, "class", "text-[11px] text-muted-foreground");
	sw_text(w, note_el, note);
}

static void emit_active_body(
	swarm_writer_t               *w,
	uint16_t                      body_id,
	const csg_swarm_panel_view_t *view
) {
	switch (view->active_tab) {
	case CSG_SWARM_TAB_BOARD:
		emit_board_tab(w, body_id, view);
		break;
	case CSG_SWARM_TAB_MEMBERS:
		emit_members_tab(w, body_id, view);
		break;
	case CSG_SWARM_TAB_GRAPH:
		emit_graph_tab(w, body_id, view);
		break;
	case CSG_SWARM_TAB_OVERVIEW:
	default:
		emit_overview_tab(w, body_id, view);
		break;
	}
}

/* --- Public patch emitters --- */

uint32_t csg_uikit_swarm_panel_emit_patch(
	const csg_swarm_panel_view_t *view,
	uint8_t                      *out_buf,
	uint32_t                      out_cap
) {
	swarm_writer_t w;
	if (!view || !out_buf || out_cap == 0u) return 0u;
	if (view->member_count > 0u && !view->members) return 0u;
	if (view->board_count > 0u && !view->board) return 0u;

	sw_init(&w, out_buf, out_cap, 100u);
	sw_clear(&w);

	if (view->mode == CSG_SWARM_MODE_LOADING) {
		uint16_t root = sw_elem_id(&w, CSG_SWARM_NODE_ROOT, 0u, "div");
		sw_attr(&w, root, "class",
		        "flex flex-col h-full w-full items-center justify-center p-4 text-xs text-muted-foreground");
		sw_attr(&w, root, "data-swarm-panel", "true");
		uint16_t sp = sw_elem(&w, root, "span");
		sw_text(&w, sp, "Loading swarm...");
		return w.overflow ? 0u : w.len;
	}

	if (view->mode == CSG_SWARM_MODE_EMPTY) {
		uint16_t root = sw_elem_id(&w, CSG_SWARM_NODE_ROOT, 0u, "div");
		sw_attr(&w, root, "class",
		        "flex flex-col h-full w-full items-center justify-center p-4 gap-1 text-center");
		sw_attr(&w, root, "data-swarm-panel", "true");
		uint16_t t = sw_elem(&w, root, "div");
		sw_attr(&w, t, "class", "text-sm font-medium text-foreground");
		sw_text(&w, t, "No active swarm");
		uint16_t d = sw_elem(&w, root, "div");
		sw_attr(&w, d, "class", "text-xs text-muted-foreground");
		sw_text(&w, d,
		        "Start a swarm in this conversation to view live workers and board activity.");
		return w.overflow ? 0u : w.len;
	}

	const char *title = (view->title && view->title[0])
		? view->title
		: ((view->goal_title && view->goal_title[0]) ? view->goal_title : "Swarm");
	uint32_t members_count = resolve_members_count(view);
	uint32_t board_total = (view->board_total >= (uint32_t)view->board_count)
		? view->board_total
		: (uint32_t)view->board_count;

	uint16_t root = sw_elem_id(&w, CSG_SWARM_NODE_ROOT, 0u, "div");
	sw_attr(&w, root, "class",
	        "flex flex-col h-full w-full min-h-0 bg-background text-foreground overflow-hidden");
	sw_attr(&w, root, "data-swarm-panel", "true");

	uint16_t hdr = sw_elem_id(&w, CSG_SWARM_NODE_HEADER, root, "div");
	sw_attr(&w, hdr, "class", "flex items-center gap-2 px-3 py-2 border-b border-border shrink-0");
	sw_attr(&w, hdr, "data-swarm-header", "true");

	uint16_t icon_wrap = sw_elem_id(&w, CSG_SWARM_NODE_ICON_WRAP, hdr, "span");
	sw_attr(&w, icon_wrap, "class", "flex");
	sw_style(&w, icon_wrap, "width", "16px");
	sw_style(&w, icon_wrap, "height", "16px");

	if (view->icon_uri && view->icon_uri[0]) {
		uint16_t img = sw_elem_id(&w, CSG_SWARM_NODE_ICON_IMG, icon_wrap, "img");
		sw_attr(&w, img, "src", view->icon_uri);
		sw_attr(&w, img, "alt", "");
		sw_attr(&w, img, "class", "w-full h-full rounded-sm object-contain");
	}

	uint16_t title_el = sw_elem_id(&w, CSG_SWARM_NODE_TITLE, hdr, "span");
	sw_attr(&w, title_el, "class", "text-sm font-medium text-foreground truncate flex-1");
	sw_attr(&w, title_el, "data-swarm-title", "true");
	sw_attr(&w, title_el, "title", title);
	sw_text(&w, title_el, title);

	uint16_t tablist = sw_elem_id(&w, CSG_SWARM_NODE_TABLIST, root, "div");
	sw_attr(&w, tablist, "class",
	        "flex items-center gap-1 px-2 border-b border-border shrink-0 overflow-x-auto");
	sw_attr(&w, tablist, "role", "tablist");
	sw_attr(&w, tablist, "data-swarm-tablist", "true");

	static const csg_swarm_tab_t k_tabs[4] = {
		CSG_SWARM_TAB_OVERVIEW,
		CSG_SWARM_TAB_BOARD,
		CSG_SWARM_TAB_MEMBERS,
		CSG_SWARM_TAB_GRAPH
	};
	static const uint16_t k_tab_node_ids[4] = {
		CSG_SWARM_NODE_TAB_OVERVIEW,
		CSG_SWARM_NODE_TAB_BOARD,
		CSG_SWARM_NODE_TAB_MEMBERS,
		CSG_SWARM_NODE_TAB_GRAPH
	};
	static const char *const k_tab_ids[4] = {
		"swarm-tab-overview",
		"swarm-tab-board",
		"swarm-tab-members",
		"swarm-tab-graph"
	};
	static const char *const k_panel_ids[4] = {
		"swarm-tabpanel-overview",
		"swarm-tabpanel-board",
		"swarm-tabpanel-members",
		"swarm-tabpanel-graph"
	};

	for (size_t i = 0u; i < 4u; i++) {
		bool on = (view->active_tab == k_tabs[i]);
		char lbl[48];
		size_t lp = 0u;
		if (k_tabs[i] == CSG_SWARM_TAB_BOARD) {
			buf_put_str(lbl, sizeof(lbl), &lp, "Board ");
			buf_put_u32(lbl, sizeof(lbl), &lp, board_total);
		} else if (k_tabs[i] == CSG_SWARM_TAB_MEMBERS) {
			buf_put_str(lbl, sizeof(lbl), &lp, "Members ");
			buf_put_u32(lbl, sizeof(lbl), &lp, members_count);
		} else if (k_tabs[i] == CSG_SWARM_TAB_GRAPH) {
			buf_put_str(lbl, sizeof(lbl), &lp, "Graph");
		} else {
			buf_put_str(lbl, sizeof(lbl), &lp, "Overview");
		}

		uint16_t tb = sw_elem_id(&w, k_tab_node_ids[i], tablist, "button");
		sw_attr(&w, tb, "id", k_tab_ids[i]);
		sw_attr(&w, tb, "type", "button");
		sw_attr(&w, tb, "role", "tab");
		sw_attr(&w, tb, "data-swarm-tab", csg_uikit_swarm_tab_name(k_tabs[i]));
		sw_attr(&w, tb, "aria-selected", on ? "true" : "false");
		sw_attr(&w, tb, "aria-controls", k_panel_ids[i]);
		sw_attr(&w, tb, "tabindex", on ? "0" : "-1");
		sw_attr(&w, tb, "class", on ? k_cls_tab_on : k_cls_tab_off);
		sw_text(&w, tb, lbl);
	}

	uint16_t body = sw_elem_id(&w, CSG_SWARM_NODE_BODY, root, "div");
	sw_attr(&w, body, "class", "flex flex-col flex-1 min-h-0 overflow-hidden");
	sw_attr(&w, body, "data-swarm-body", "true");
	emit_active_body(&w, body, view);

	return w.overflow ? 0u : w.len;
}

uint32_t csg_uikit_swarm_panel_emit_body_patch(
	const csg_swarm_panel_view_t *view,
	uint8_t                      *out_buf,
	uint32_t                      out_cap
) {
	swarm_writer_t w;
	if (!view || !out_buf || out_cap == 0u) return 0u;
	if (view->member_count > 0u && !view->members) return 0u;
	if (view->board_count > 0u && !view->board) return 0u;

	sw_init(&w, out_buf, out_cap, 100u);
	sw_clear(&w);
	emit_active_body(&w, 0u, view);
	return w.overflow ? 0u : w.len;
}

uint32_t csg_uikit_swarm_panel_emit_board_rows_patch(
	const csg_swarm_board_msg_t *board,
	size_t                       board_count,
	const char                  *filter,
	uint8_t                     *out_buf,
	uint32_t                     out_cap
) {
	swarm_writer_t w;
	if (!out_buf || out_cap == 0u) return 0u;
	if (board_count > 0u && !board) return 0u;

	sw_init(&w, out_buf, out_cap, 100u);
	sw_clear(&w);
	emit_board_rows(&w, 0u, board, board_count, filter);
	return w.overflow ? 0u : w.len;
}
