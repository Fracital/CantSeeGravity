#include "uikit/chat/csg_uikit_status_expand.h"
#include "web/csg_vdom.h"

#include <stdio.h>
#include <string.h>

/* Bitmask helper matching csg_vdom_on(): (1u << CSG_EV_CLICK) == 0x02 */
#define SE_EV_CLICK_MASK ((uint8_t)(1u << CSG_EV_CLICK))

/*
 * Exact CSS class strings preserved from web/ui/chat/live_status_expand.js
 * for the zero-malloc binary patch emitters (OP_SET_ATTR supports > 96 bytes).
 */
static const char k_cls_rows_host[] = "flex flex-col gap-0.5";
static const char k_cls_outer[] = "flex flex-row";
static const char k_cls_grow[] = "min-w-0 grow";
static const char k_cls_step_trigger[] =
	"group flex w-full min-w-0 items-center min-h-8 py-1 px-2 select-none "
	"transition-[background-color] cursor-pointer rounded-lg hover:bg-muted";
static const char k_cls_step_line[] =
	"group flex w-full min-w-0 items-center min-h-8 py-1 px-2 select-none rounded-lg";
static const char k_cls_content_row[] = "flex min-w-0 items-center gap-x-1";
static const char k_cls_chev_wrap[] = "inline-flex shrink-0 items-center";
static const char k_cls_detail_rel[] = "relative hidden";
static const char k_cls_detail_rel_open[] = "relative";
static const char k_cls_detail_scroller[] =
	"overflow-y-auto outline-none focus-visible:ring-1 focus-visible:ring-ring rounded pl-3";
static const char k_cls_detail_pre[] =
	"font-mono text-xs text-muted-foreground whitespace-pre-wrap m-0 py-1";
static const char k_cls_pill_row[] = "flex flex-row items-center gap-1 min-w-0";
static const char k_cls_pill_verb[] = "shrink-0 text-muted-foreground";
static const char k_cls_pill_btn[] =
	"select-none inline-flex items-baseline align-baseline text-base font-medium "
	"inline-pill gap-1.5 rounded-md p-0.5 text-foreground cursor-pointer "
	"hover:bg-secondary data-[popup-open]:bg-secondary "
	"transition-[background-color,opacity] bg-transparent border-0 min-w-0";
static const char k_cls_ext_badge[] =
	"inline-flex shrink-0 self-center items-center justify-center font-mono "
	"text-[10px] font-bold tracking-tight leading-none";
static const char k_cls_ext_icon_wrap[] = "flex shrink-0 self-center items-center";
static const char k_cls_plain_label[] =
	"flex flex-row items-center gap-1 overflow-hidden whitespace-nowrap "
	"text-muted-foreground min-w-0";

static const char k_cls_card_divider[] = "divide-y divide-border";
static const char k_cls_card_section[] = "p-1";
static const char k_cls_card_hdr[] =
	"flex w-full items-center gap-1.5 rounded-lg border-none text-left outline-none "
	"focus-visible:ring-1 focus-visible:ring-ring bg-transparent py-1 pl-2 pr-1.5";
static const char k_cls_card_hdr_text[] = "text-sm opacity-50 font-medium select-none";
static const char k_cls_card_row[] =
	"flex w-full items-center gap-1.5 rounded-lg border-none text-left outline-none "
	"focus-visible:ring-1 focus-visible:ring-ring py-1.5 min-h-[calc(1lh+0.75rem)] "
	"group agy-hover-row relative px-2 select-none bg-transparent "
	"text-secondary-foreground hover:bg-secondary cursor-pointer";
static const char k_cls_spinner_wrap[] = "grid place-content-center shrink-0 opacity-70";
static const char k_cls_spinner_dot[] = "rounded-full bg-current";
static const char k_cls_row_label[] = "truncate flex-1 min-w-0 text-sm";
static const char k_cls_row_label_mono[] = "truncate flex-1 min-w-0 text-sm font-mono";
static const char k_cls_task_rem[] =
	"text-muted-foreground whitespace-nowrap tabular-nums text-xs shrink-0";
static const char k_cls_stop_btn[] =
	"opacity-0 group-hover:opacity-100 shrink-0 inline-flex items-center "
	"justify-center rounded-md text-muted-foreground hover:text-foreground "
	"bg-transparent border-0 p-0.5 cursor-pointer";

/* Verbatim SVG icons matching live_status_expand.js (zero A-mark branding). */
static const char *const k_status_icons[CSG_STATUS_ICON_COUNT] = {
	/* CSG_STATUS_ICON_DESCRIPTION_FILE */
	"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"16\" height=\"16\" "
	"viewBox=\"0 -960 960 960\" fill=\"none\" stroke=\"currentColor\" "
	"stroke-width=\"56\" aria-hidden=\"true\" class=\"shrink-0 stroke-1 opacity-75\">"
	"<path d=\"M320-240h320v-80H320v80Zm0-160h320v-80H320v80ZM240-80q-33 0-56.5-23.5"
	"T160-160v-640q0-33 23.5-56.5T240-880h320l240 240v480q0 33-23.5 56.5T720-80H240"
	"Zm280-520v-200H240v640h480v-440H520Z\"/></svg>",

	/* CSG_STATUS_ICON_CHEVRON_RIGHT */
	"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"14\" height=\"14\" "
	"viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" "
	"class=\"h-3.5 w-3.5 shrink-0 transition-all duration-200 "
	"text-muted-foreground group-hover:text-secondary-foreground\">"
	"<path d=\"M517.85-480L354.92-642.92q-8.31-8.31-8.5-20.88t8.5-21.27T376-693.77"
	"t21.08,8.69L576.85-505.31q5.62,5.62 7.92,11.85T587.08-480t-2.31,13.46t-7.92,11.85"
	"L397.08-274.92q-8.31,8.31-20.88,8.5t-21.27-8.5T346.23-296t8.69-21.08L517.85-480Z\"/></svg>",

	/* CSG_STATUS_ICON_STOP_CIRCLE */
	"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"16\" height=\"16\" "
	"viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"h-4 w-4\">"
	"<path d=\"M320-320h320v-320H320v320Zm160 240q-83 0-156-31.5T197-197q-54-54-85.5-127"
	"T80-480q0-83 31.5-156T197-763q54-54 127-85.5T480-880q83 0 156 31.5T763-763q54 54 "
	"85.5 127T880-480q0 83-31.5 156T763-197q-54 54-127 85.5T480-80Zm0-80q134 0 227-93"
	"t93-227q0-134-93-227t-227-93q-134 0-227 93t-93 227q0 134 93 227t227 93Zm0-320Z\"/></svg>",

	/* CSG_STATUS_ICON_TASK_RUNNING */
	"<svg aria-hidden=\"true\" viewBox=\"0 0 16 16\" width=\"16\" height=\"16\" "
	"fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.4\" stroke-linecap=\"round\" "
	"stroke-linejoin=\"round\" class=\"shrink-0 opacity-70\" data-testid=\"status-task-running\">"
	"<path d=\"M3.7 5.2L6.7 8L3.7 10.8\"/>"
	"<path data-agent-state-caret=\"\" d=\"M8.3 10.8H12.3\" "
	"style=\"animation:agentStateCaret 2.8s ease-in-out infinite\"/></svg>"
};

/* Extension badge table matching buildFileExtIconEl() verbatim. */
static const csg_status_ext_badge_t k_ext_badges[] = {
	{ "js",   "JS", "#e8b931" },
	{ "mjs",  "JS", "#e8b931" },
	{ "cjs",  "JS", "#e8b931" },
	{ "ts",   "TS", "#3178c6" },
	{ "tsx",  "TS", "#3178c6" },
	{ "c",    "C",  "#659ad2" },
	{ "h",    "C",  "#659ad2" },
	{ "css",  "#",  "#38bdf8" },
	{ "json", "{}", "#eab308" },
	{ "md",   "M",  "#60a5fa" },
	{ "html", "<>", "#f97316" },
	{ "sh",   "$",  "#22c55e" },
	{ "py",   "PY", "#3b82f6" },
	{ "rs",   "RS", "#fb923c" }
};

static const csg_uikit_token_t k_status_expand_tokens[] = {
	{ "--background",           "#070708" },
	{ "--foreground",           "#FFFFFF" },
	{ "--card",                 "#131317" },
	{ "--secondary",            "rgb(255 255 255 / 0.075)" },
	{ "--secondary-foreground", "#BCBDC6" },
	{ "--muted",                "rgb(255 255 255 / 0.042)" },
	{ "--muted-foreground",     "#87888F" },
	{ "--border",               "rgb(255 255 255 / 0.06)" },
	{ "--ring",                 "#2F71E3" }
};

static const csg_uikit_event_binding_t k_status_expand_events[] = {
	{ CSG_STATUS_EXPAND_EV_TOGGLE_PANEL,  "click",   "status_expand.panel.toggle" },
	{ CSG_STATUS_EXPAND_EV_TOGGLE_STEP,   "click",   "status_expand.step.toggle" },
	{ CSG_STATUS_EXPAND_EV_OPEN_FILE,     "click",   "status_expand.file.open" },
	{ CSG_STATUS_EXPAND_EV_OPEN_POPOVER,  "click",   "status_expand.popover.open" },
	{ CSG_STATUS_EXPAND_EV_CLOSE_POPOVER, "keydown", "status_expand.popover.close" },
	{ CSG_STATUS_EXPAND_EV_OPEN_SUBAGENT, "click",   "status_expand.subagent.open" },
	{ CSG_STATUS_EXPAND_EV_STOP_SUBAGENT, "click",   "status_expand.subagent.stop" },
	{ CSG_STATUS_EXPAND_EV_STOP_TASK,     "click",   "status_expand.task.stop" }
};

/*
 * Static const VDOM surface descriptors for csg_vdom_mount_surface().
 * All dom_id/classes stay < CSG_VDOM_VAL_MAX (96) and text < CSG_VDOM_TEXT_MAX (160).
 */
static const csg_uikit_node_t k_status_expand_nodes[] = {
	{ 1, 0, "div", "csg-live-status-panel-root",
	  "flex flex-col gap-0.5",
	  NULL, 0.0f, 0.0f, 740.0f, 32.0f, 0, 0 },
	{ 2, 1, "div", "csg-live-step-row-0",
	  "flex flex-row",
	  NULL, 0.0f, 0.0f, 740.0f, 32.0f, 0, 0 },
	{ 3, 2, "div", "csg-live-step-grow-0",
	  "min-w-0 grow",
	  NULL, 0.0f, 0.0f, 740.0f, 32.0f, 0, 0 },
	{ 4, 3, "div", "csg-live-step-line-0",
	  "group flex w-full min-w-0 items-center min-h-8 py-1 px-2 select-none rounded-lg",
	  NULL, 0.0f, 0.0f, 740.0f, 32.0f,
	  CSG_STATUS_EXPAND_EV_TOGGLE_STEP, SE_EV_CLICK_MASK },
	{ 5, 4, "div", "csg-live-step-content-0",
	  "flex min-w-0 items-center gap-x-1",
	  NULL, 8.0f, 4.0f, 724.0f, 24.0f, 0, 0 },
	{ 6, 5, "div", "csg-live-step-label-0",
	  "flex flex-row items-center gap-1 overflow-hidden whitespace-nowrap text-muted-foreground",
	  "Working", 8.0f, 4.0f, 200.0f, 24.0f, 0, 0 }
};

static const csg_uikit_node_t k_running_card_nodes[] = {
	{ 1, 0, "div", "csg-running-items-divider",
	  "divide-y divide-border",
	  NULL, 0.0f, 0.0f, 320.0f, 120.0f, 0, 0 },
	{ 2, 1, "div", "csg-running-items-subagents",
	  "p-1",
	  NULL, 0.0f, 0.0f, 320.0f, 60.0f, 0, 0 },
	{ 3, 2, "div", "csg-running-subagents-hdr",
	  "flex w-full items-center gap-1.5 rounded-lg bg-transparent py-1 pl-2 pr-1.5",
	  NULL, 4.0f, 4.0f, 312.0f, 24.0f, 0, 0 },
	{ 4, 3, "span", "csg-running-subagents-title",
	  "text-sm opacity-50 font-medium select-none",
	  "Subagents", 12.0f, 8.0f, 120.0f, 18.0f, 0, 0 },
	{ 5, 1, "div", "csg-running-items-tasks",
	  "p-1",
	  NULL, 0.0f, 60.0f, 320.0f, 60.0f, 0, 0 },
	{ 6, 5, "div", "csg-running-tasks-hdr",
	  "flex w-full items-center gap-1.5 rounded-lg bg-transparent py-1 pl-2 pr-1.5",
	  NULL, 4.0f, 64.0f, 312.0f, 24.0f, 0, 0 },
	{ 7, 6, "span", "csg-running-tasks-title",
	  "text-sm opacity-50 font-medium select-none",
	  "Background Tasks", 12.0f, 68.0f, 160.0f, 18.0f, 0, 0 }
};

static const csg_uikit_surface_t k_status_expand_surface = {
	"LiveStatusExpand",
	k_status_expand_nodes,
	sizeof(k_status_expand_nodes) / sizeof(k_status_expand_nodes[0]),
	k_status_expand_tokens,
	sizeof(k_status_expand_tokens) / sizeof(k_status_expand_tokens[0]),
	k_status_expand_events,
	sizeof(k_status_expand_events) / sizeof(k_status_expand_events[0])
};

static const csg_uikit_surface_t k_running_card_surface = {
	"RunningItemsCard",
	k_running_card_nodes,
	sizeof(k_running_card_nodes) / sizeof(k_running_card_nodes[0]),
	k_status_expand_tokens,
	sizeof(k_status_expand_tokens) / sizeof(k_status_expand_tokens[0]),
	k_status_expand_events,
	sizeof(k_status_expand_events) / sizeof(k_status_expand_events[0])
};

/* ---------- Pure ASCII helpers (zero heap allocation) ---------- */

static char ascii_lower(char c) {
	if (c >= 'A' && c <= 'Z') {
		return (char)(c + ('a' - 'A'));
	}
	return c;
}

static bool ascii_eq_ci(const char *a, const char *b) {
	if (!a || !b) return false;
	while (*a != '\0' && *b != '\0') {
		if (ascii_lower(*a) != ascii_lower(*b)) return false;
		a++;
		b++;
	}
	return (*a == '\0' && *b == '\0');
}

static bool ascii_is_alpha(char c) {
	return (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z');
}

static bool ascii_is_alnum(char c) {
	return ascii_is_alpha(c) || (c >= '0' && c <= '9');
}

static bool ascii_is_space(char c) {
	return c == ' ' || c == '\t' || c == '\n' || c == '\r' || c == '\f' || c == '\v';
}

static bool ascii_starts_with_ci_n(const char *s, const char *prefix, size_t n) {
	if (!s || !prefix) return false;
	for (size_t i = 0; i < n; i++) {
		if (s[i] == '\0' || ascii_lower(s[i]) != ascii_lower(prefix[i])) {
			return false;
		}
	}
	return true;
}

static bool state_is_active_subagent(const char *st) {
	if (!st || !st[0]) return false;
	return ascii_eq_ci(st, "running") ||
	       ascii_eq_ci(st, "working") ||
	       ascii_eq_ci(st, "waiting") ||
	       ascii_eq_ci(st, "active");
}

/* ---------- Binary patch writer (exact match to csg_vdom_applier.js) ---------- */

typedef struct se_writer {
	uint8_t *buf;
	uint32_t cap;
	uint32_t len;
	bool     overflow;
} se_writer_t;

static bool se_put_u8(se_writer_t *w, uint8_t x) {
	if (w->overflow || w->len >= w->cap) {
		w->overflow = true;
		return false;
	}
	w->buf[w->len++] = x;
	return true;
}

static bool se_put_u16(se_writer_t *w, uint16_t x) {
	if (w->overflow || (size_t)(w->cap - w->len) < 2u) {
		w->overflow = true;
		return false;
	}
	w->buf[w->len++] = (uint8_t)((x >> 8) & 0xFFu);
	w->buf[w->len++] = (uint8_t)(x & 0xFFu);
	return true;
}

static bool se_put_bytes(se_writer_t *w, const char *src, size_t n) {
	if (w->overflow || n > (size_t)(w->cap - w->len)) {
		w->overflow = true;
		return false;
	}
	if (n > 0u) memcpy(w->buf + w->len, src, n);
	w->len += (uint32_t)n;
	return true;
}

static void se_clear_root(se_writer_t *w) {
	(void)se_put_u8(w, (uint8_t)CSG_PATCH_CLEAR_ROOT);
}

static uint16_t se_create_elem(se_writer_t *w, uint16_t *next_id,
                               uint16_t parent_id, const char *tag) {
	uint16_t id = (*next_id)++;
	size_t tlen = strlen(tag);
	if (tlen > 255u) tlen = 255u;
	(void)se_put_u8(w, (uint8_t)CSG_PATCH_CREATE_ELEM);
	(void)se_put_u16(w, id);
	(void)se_put_u16(w, parent_id);
	(void)se_put_u8(w, (uint8_t)tlen);
	(void)se_put_bytes(w, tag, tlen);
	return id;
}

static void se_set_text_n(se_writer_t *w, uint16_t id, const char *text, size_t len) {
	if (len > 65535u) len = 65535u;
	(void)se_put_u8(w, (uint8_t)CSG_PATCH_SET_TEXT);
	(void)se_put_u16(w, id);
	(void)se_put_u16(w, (uint16_t)len);
	(void)se_put_bytes(w, text, len);
}

static void se_set_text(se_writer_t *w, uint16_t id, const char *text) {
	if (!text) return;
	se_set_text_n(w, id, text, strlen(text));
}

static void se_set_attr(se_writer_t *w, uint16_t id, const char *key, const char *val) {
	size_t klen = strlen(key);
	size_t vlen = val ? strlen(val) : 0u;
	if (klen > 255u) klen = 255u;
	if (vlen > 65535u) vlen = 65535u;
	(void)se_put_u8(w, (uint8_t)CSG_PATCH_SET_ATTR);
	(void)se_put_u16(w, id);
	(void)se_put_u8(w, (uint8_t)klen);
	(void)se_put_bytes(w, key, klen);
	(void)se_put_u16(w, (uint16_t)vlen);
	if (vlen > 0u) (void)se_put_bytes(w, val, vlen);
}

static void se_set_style(se_writer_t *w, uint16_t id, const char *prop, const char *val) {
	size_t plen = strlen(prop);
	size_t vlen = val ? strlen(val) : 0u;
	if (plen > 255u) plen = 255u;
	if (vlen > 255u) vlen = 255u;
	(void)se_put_u8(w, (uint8_t)CSG_PATCH_SET_STYLE);
	(void)se_put_u16(w, id);
	(void)se_put_u8(w, (uint8_t)plen);
	(void)se_put_bytes(w, prop, plen);
	(void)se_put_u8(w, (uint8_t)vlen);
	if (vlen > 0u) (void)se_put_bytes(w, val, vlen);
}

static void se_set_svg(se_writer_t *w, uint16_t id, const char *svg_markup) {
	size_t len = svg_markup ? strlen(svg_markup) : 0u;
	if (len > 65535u) len = 65535u;
	(void)se_put_u8(w, (uint8_t)CSG_PATCH_SET_SVG);
	(void)se_put_u16(w, id);
	(void)se_put_u16(w, (uint16_t)len);
	if (len > 0u) (void)se_put_bytes(w, svg_markup, len);
}

/* ---------- Public lookups & formatters ---------- */

const csg_uikit_surface_t *csg_uikit_status_expand_surface(void) {
	return &k_status_expand_surface;
}

const csg_uikit_surface_t *csg_uikit_status_expand_running_card_surface(void) {
	return &k_running_card_surface;
}

const char *csg_uikit_status_expand_icon_svg(csg_status_expand_icon_id_t id) {
	if (id < 0 || id >= CSG_STATUS_ICON_COUNT) return NULL;
	return k_status_icons[id];
}

const csg_status_ext_badge_t *csg_uikit_status_expand_ext_badge(const char *file_base) {
	if (!file_base || !file_base[0]) return NULL;
	const char *dot = strrchr(file_base, '.');
	if (!dot || dot[1] == '\0') return NULL;
	const char *ext = dot + 1;
	for (const char *p = ext; *p != '\0'; p++) {
		if (!ascii_is_alnum(*p)) return NULL;
	}
	size_t count = sizeof(k_ext_badges) / sizeof(k_ext_badges[0]);
	for (size_t i = 0; i < count; i++) {
		if (ascii_eq_ci(ext, k_ext_badges[i].ext)) {
			return &k_ext_badges[i];
		}
	}
	return NULL;
}

const char *csg_status_expand_allowed_icon(const char *raw_icon) {
	if (!raw_icon || !raw_icon[0]) return "";
	if (strcmp(raw_icon, "terminal") == 0) return "terminal";
	if (strcmp(raw_icon, "file") == 0) return "file";
	if (strcmp(raw_icon, "edit") == 0) return "edit";
	if (strcmp(raw_icon, "search") == 0) return "search";
	if (strcmp(raw_icon, "board") == 0) return "board";
	if (strcmp(raw_icon, "tool") == 0) return "tool";
	return "";
}

size_t csg_status_expand_format_elapsed(uint32_t sec, char *out, size_t out_cap) {
	if (!out || out_cap == 0u) return 0u;
	int n;
	if (sec < 60u) {
		n = snprintf(out, out_cap, "%us", (unsigned)sec);
	} else {
		uint32_t m = sec / 60u;
		uint32_t s = sec % 60u;
		n = snprintf(out, out_cap, "%um %us", (unsigned)m, (unsigned)s);
	}
	if (n < 0 || (size_t)n >= out_cap) {
		out[0] = '\0';
		return 0u;
	}
	return (size_t)n;
}

size_t csg_status_expand_format_remaining(uint32_t sec, char *out, size_t out_cap) {
	if (!out || out_cap == 0u) return 0u;
	int n;
	if (sec < 60u) {
		n = snprintf(out, out_cap, "%us left", (unsigned)sec);
	} else if (sec < 3600u) {
		n = snprintf(out, out_cap, "%um left", (unsigned)(sec / 60u));
	} else if (sec < 86400u) {
		uint32_t h = sec / 3600u;
		uint32_t rm = (sec % 3600u) / 60u;
		if (rm > 0u) {
			n = snprintf(out, out_cap, "%uh %um left", (unsigned)h, (unsigned)rm);
		} else {
			n = snprintf(out, out_cap, "%uh left", (unsigned)h);
		}
	} else {
		uint32_t d = sec / 86400u;
		uint32_t rh = (sec % 86400u) / 3600u;
		uint32_t rm = (sec % 3600u) / 60u;
		n = snprintf(out, out_cap, "%ud %uh %um left", (unsigned)d, (unsigned)rh, (unsigned)rm);
	}
	if (n < 0 || (size_t)n >= out_cap) {
		out[0] = '\0';
		return 0u;
	}
	return (size_t)n;
}

size_t csg_status_expand_safe_file_uri(const char *raw_path, char *out, size_t out_cap) {
	if (!out || out_cap == 0u) return 0u;
	out[0] = '\0';
	if (!raw_path) return 0u;

	while (*raw_path != '\0' && ascii_is_space(*raw_path)) {
		raw_path++;
	}
	size_t len = strlen(raw_path);
	while (len > 0u && ascii_is_space(raw_path[len - 1u])) {
		len--;
	}
	if (len == 0u) return 0u;

	if (len >= 7u && ascii_starts_with_ci_n(raw_path, "file://", 7u)) {
		if (len >= out_cap) return 0u;
		memcpy(out, raw_path, len);
		out[len] = '\0';
		return len;
	}

	/* Block any non-file URL scheme (javascript:, data:, vbscript:, etc.). */
	if (ascii_is_alpha(raw_path[0])) {
		size_t i = 1u;
		while (i < len) {
			char c = raw_path[i];
			if (c == ':') {
				return 0u;
			}
			if (!ascii_is_alnum(c) && c != '+' && c != '.' && c != '-') {
				break;
			}
			i++;
		}
	}

	if (len + 7u >= out_cap) return 0u;
	memcpy(out, "file://", 7u);
	memcpy(out + 7u, raw_path, len);
	out[len + 7u] = '\0';
	return len + 7u;
}

/* ---------- Zero-malloc live steps drawer emitter ---------- */

static void emit_step_row_content(se_writer_t *w, uint16_t *next_id,
                                  uint16_t parent_id,
                                  const csg_status_expand_step_t *step) {
	const char *label = step->label ? step->label : "";
	const char *file_base = step->file_base ? step->file_base : "";
	char safe_href[512];
	size_t href_len = csg_status_expand_safe_file_uri(step->file_path, safe_href, sizeof(safe_href));

	const char *hit = (href_len > 0u && file_base[0] != '\0') ? strstr(label, file_base) : NULL;
	if (hit) {
		size_t prefix_len = (size_t)(hit - label);
		while (prefix_len > 0u && ascii_is_space(label[prefix_len - 1u])) {
			prefix_len--;
		}
		size_t start = 0u;
		while (start < prefix_len && ascii_is_space(label[start])) {
			start++;
		}
		size_t verb_end = start;
		while (verb_end < prefix_len && !ascii_is_space(label[verb_end])) {
			verb_end++;
		}
		const char *verb_ptr = (verb_end > start) ? (label + start) : "Analyzed";
		size_t verb_len = (verb_end > start) ? (verb_end - start) : 8u;

		const char *suffix = hit + strlen(file_base);
		while (*suffix != '\0' && ascii_is_space(*suffix)) {
			suffix++;
		}
		size_t suffix_len = strlen(suffix);
		while (suffix_len > 0u && ascii_is_space(suffix[suffix_len - 1u])) {
			suffix_len--;
		}

		uint16_t row = se_create_elem(w, next_id, parent_id, "span");
		se_set_attr(w, row, "class", k_cls_pill_row);

		uint16_t verb_el = se_create_elem(w, next_id, row, "span");
		se_set_attr(w, verb_el, "class", k_cls_pill_verb);
		se_set_text_n(w, verb_el, verb_ptr, verb_len);

		uint16_t pill = se_create_elem(w, next_id, row, "button");
		se_set_attr(w, pill, "type", "button");
		se_set_attr(w, pill, "data-uri", safe_href);
		se_set_attr(w, pill, "data-file-uri", safe_href);
		se_set_attr(w, pill, "data-quotable-inline", "true");
		se_set_attr(w, pill, "title", step->file_path ? step->file_path : safe_href);
		se_set_attr(w, pill, "class", k_cls_pill_btn);

		const csg_status_ext_badge_t *badge = csg_uikit_status_expand_ext_badge(file_base);
		uint16_t icon_wrap = se_create_elem(w, next_id, pill, "span");
		if (badge) {
			se_set_attr(w, icon_wrap, "class", k_cls_ext_badge);
			se_set_style(w, icon_wrap, "color", badge->color_hex);
			se_set_style(w, icon_wrap, "min-width", "14px");
			se_set_text(w, icon_wrap, badge->badge);
		} else {
			se_set_attr(w, icon_wrap, "class", k_cls_ext_icon_wrap);
			se_set_svg(w, icon_wrap, k_status_icons[CSG_STATUS_ICON_DESCRIPTION_FILE]);
		}

		char bdi_buf[320];
		int bdi_len;
		if (suffix_len > 0u) {
			bdi_len = snprintf(bdi_buf, sizeof(bdi_buf), "%s %.*s",
			                   file_base, (int)suffix_len, suffix);
		} else {
			bdi_len = snprintf(bdi_buf, sizeof(bdi_buf), "%s", file_base);
		}
		if (bdi_len < 0) bdi_len = 0;
		if ((size_t)bdi_len >= sizeof(bdi_buf)) bdi_len = (int)(sizeof(bdi_buf) - 1u);

		uint16_t bdi = se_create_elem(w, next_id, pill, "bdi");
		se_set_attr(w, bdi, "class", "truncate");
		se_set_text_n(w, bdi, bdi_buf, (size_t)bdi_len);
		return;
	}

	uint16_t label_div = se_create_elem(w, next_id, parent_id, "div");
	se_set_attr(w, label_div, "class", k_cls_plain_label);
	se_set_text(w, label_div, label);
}

uint32_t csg_status_expand_emit_steps(
	const csg_status_expand_step_t *steps,
	size_t                          step_count,
	uint8_t                        *out_buf,
	uint32_t                        out_cap
) {
	if (!out_buf || out_cap == 0u) return 0u;
	if (step_count > 0u && !steps) return 0u;
	if (step_count > CSG_STATUS_EXPAND_MAX_STEPS) {
		step_count = CSG_STATUS_EXPAND_MAX_STEPS;
	}

	se_writer_t w = { out_buf, out_cap, 0u, false };
	uint16_t next_id = 1u;

	se_clear_root(&w);
	uint16_t rows_host = se_create_elem(&w, &next_id, 0u, "div");
	se_set_attr(&w, rows_host, "class", k_cls_rows_host);

	for (size_t i = 0; i < step_count; i++) {
		const csg_status_expand_step_t *st = &steps[i];
		uint16_t outer = se_create_elem(&w, &next_id, rows_host, "div");
		se_set_attr(&w, outer, "class", k_cls_outer);
		uint16_t grow = se_create_elem(&w, &next_id, outer, "div");
		se_set_attr(&w, grow, "class", k_cls_grow);

		const char *detail = st->detail ? st->detail : "";
		if (detail[0] != '\0') {
			uint16_t trigger = se_create_elem(&w, &next_id, grow, "div");
			se_set_attr(&w, trigger, "role", "button");
			se_set_attr(&w, trigger, "tabindex", "0");
			se_set_attr(&w, trigger, "aria-expanded", st->expanded ? "true" : "false");
			se_set_attr(&w, trigger, "data-csg-step-toggle", "1");
			se_set_attr(&w, trigger, "class", k_cls_step_trigger);

			uint16_t content_row = se_create_elem(&w, &next_id, trigger, "div");
			se_set_attr(&w, content_row, "class", k_cls_content_row);
			emit_step_row_content(&w, &next_id, content_row, st);

			uint16_t chev_wrap = se_create_elem(&w, &next_id, content_row, "span");
			se_set_attr(&w, chev_wrap, "class", k_cls_chev_wrap);
			se_set_svg(&w, chev_wrap, k_status_icons[CSG_STATUS_ICON_CHEVRON_RIGHT]);

			uint16_t rel = se_create_elem(&w, &next_id, grow, "div");
			se_set_attr(&w, rel, "class", st->expanded ? k_cls_detail_rel_open : k_cls_detail_rel);
			se_set_attr(&w, rel, "data-open", st->expanded ? "true" : "false");
			if (!st->expanded) {
				se_set_attr(&w, rel, "hidden", "");
			}

			uint16_t scroller = se_create_elem(&w, &next_id, rel, "div");
			se_set_attr(&w, scroller, "class", k_cls_detail_scroller);
			se_set_style(&w, scroller, "max-height", "300px");

			uint16_t pre = se_create_elem(&w, &next_id, scroller, "pre");
			se_set_attr(&w, pre, "class", k_cls_detail_pre);
			se_set_text(&w, pre, detail);
		} else {
			uint16_t line = se_create_elem(&w, &next_id, grow, "div");
			se_set_attr(&w, line, "class", k_cls_step_line);

			uint16_t content_row = se_create_elem(&w, &next_id, line, "div");
			se_set_attr(&w, content_row, "class", k_cls_content_row);
			emit_step_row_content(&w, &next_id, content_row, st);
		}
		if (w.overflow) return 0u;
	}

	return w.overflow ? 0u : w.len;
}

/* ---------- Zero-malloc running items card emitter ---------- */

static uint16_t emit_card_section_header(se_writer_t *w, uint16_t *next_id,
                                         uint16_t divider_id,
                                         const char *section_testid,
                                         const char *heading) {
	uint16_t sec = se_create_elem(w, next_id, divider_id, "div");
	se_set_attr(w, sec, "data-testid", section_testid);
	se_set_attr(w, sec, "class", k_cls_card_section);

	uint16_t hdr = se_create_elem(w, next_id, sec, "div");
	se_set_attr(w, hdr, "class", k_cls_card_hdr);

	uint16_t title = se_create_elem(w, next_id, hdr, "span");
	se_set_attr(w, title, "class", k_cls_card_hdr_text);
	se_set_text(w, title, heading);
	return sec;
}

uint32_t csg_status_expand_emit_running_card(
	const csg_status_subagent_t *subagents,
	size_t                       subagent_count,
	const csg_status_task_t     *tasks,
	size_t                       task_count,
	uint8_t                     *out_buf,
	uint32_t                     out_cap
) {
	if (!out_buf || out_cap == 0u) return 0u;
	if (subagent_count > 0u && !subagents) return 0u;
	if (task_count > 0u && !tasks) return 0u;
	if (subagent_count > CSG_STATUS_EXPAND_MAX_SUBAGENTS) {
		subagent_count = CSG_STATUS_EXPAND_MAX_SUBAGENTS;
	}
	if (task_count > CSG_STATUS_EXPAND_MAX_TASKS) {
		task_count = CSG_STATUS_EXPAND_MAX_TASKS;
	}

	size_t active_subagents = 0u;
	for (size_t i = 0; i < subagent_count; i++) {
		if (state_is_active_subagent(subagents[i].state)) active_subagents++;
	}
	size_t active_tasks = 0u;
	for (size_t i = 0; i < task_count; i++) {
		if (tasks[i].running) active_tasks++;
	}

	se_writer_t w = { out_buf, out_cap, 0u, false };
	uint16_t next_id = 1u;

	se_clear_root(&w);
	if (active_subagents == 0u && active_tasks == 0u) {
		return w.overflow ? 0u : w.len;
	}

	uint16_t divider = se_create_elem(&w, &next_id, 0u, "div");
	se_set_attr(&w, divider, "class", k_cls_card_divider);

	if (active_subagents > 0u) {
		uint16_t sec = emit_card_section_header(&w, &next_id, divider,
		                                        "running-items-subagents", "Subagents");
		for (size_t i = 0; i < subagent_count; i++) {
			const csg_status_subagent_t *sa = &subagents[i];
			if (!state_is_active_subagent(sa->state)) continue;
			const char *name = (sa->name && sa->name[0]) ? sa->name :
			                   ((sa->id && sa->id[0]) ? sa->id : "Subagent");

			uint16_t row = se_create_elem(&w, &next_id, sec, "div");
			se_set_attr(&w, row, "data-testid", "subagent-node");
			se_set_attr(&w, row, "data-csg-subagent-id", (sa->id && sa->id[0]) ? sa->id : name);
			se_set_attr(&w, row, "role", "button");
			se_set_attr(&w, row, "tabindex", "0");
			se_set_attr(&w, row, "class", k_cls_card_row);

			uint16_t spin = se_create_elem(&w, &next_id, row, "span");
			se_set_attr(&w, spin, "aria-hidden", "true");
			se_set_attr(&w, spin, "data-testid", "status-loading-spinner");
			se_set_attr(&w, spin, "class", k_cls_spinner_wrap);
			se_set_style(&w, spin, "width", "16px");
			se_set_style(&w, spin, "height", "16px");
			se_set_style(&w, spin, "grid-template-columns", "repeat(2,4px)");
			se_set_style(&w, spin, "gap", "2px");

			static const char *const k_dot_anims[4] = {
				"agentStateDot 1.4s ease-in-out 0s infinite",
				"agentStateDot 1.4s ease-in-out 0.2s infinite",
				"agentStateDot 1.4s ease-in-out 0.4s infinite",
				"agentStateDot 1.4s ease-in-out 0.6s infinite"
			};
			for (int d = 0; d < 4; d++) {
				uint16_t dot = se_create_elem(&w, &next_id, spin, "span");
				se_set_attr(&w, dot, "data-agent-state-dot", "");
				se_set_attr(&w, dot, "class", k_cls_spinner_dot);
				se_set_style(&w, dot, "width", "4px");
				se_set_style(&w, dot, "height", "4px");
				se_set_style(&w, dot, "animation", k_dot_anims[d]);
			}

			uint16_t lbl = se_create_elem(&w, &next_id, row, "span");
			se_set_attr(&w, lbl, "class", k_cls_row_label);
			se_set_text(&w, lbl, name);

			uint16_t stop = se_create_elem(&w, &next_id, row, "button");
			se_set_attr(&w, stop, "type", "button");
			se_set_attr(&w, stop, "data-testid", "subagent-stop");
			se_set_attr(&w, stop, "aria-label", "Stop subagent");
			se_set_attr(&w, stop, "class", k_cls_stop_btn);
			se_set_svg(&w, stop, k_status_icons[CSG_STATUS_ICON_STOP_CIRCLE]);
			if (w.overflow) return 0u;
		}
	}

	if (active_tasks > 0u) {
		uint16_t sec = emit_card_section_header(&w, &next_id, divider,
		                                        "running-items-tasks", "Background Tasks");
		for (size_t i = 0; i < task_count; i++) {
			const csg_status_task_t *tk = &tasks[i];
			if (!tk->running) continue;
			const char *label = (tk->label && tk->label[0]) ? tk->label : "Background task";

			uint16_t row = se_create_elem(&w, &next_id, sec, "div");
			se_set_attr(&w, row, "data-testid", "background-task-row");
			se_set_attr(&w, row, "role", "button");
			se_set_attr(&w, row, "tabindex", "0");
			se_set_attr(&w, row, "class", k_cls_card_row);

			uint16_t task_svg = se_create_elem(&w, &next_id, row, "svg");
			se_set_svg(&w, task_svg, k_status_icons[CSG_STATUS_ICON_TASK_RUNNING]);

			uint16_t lbl = se_create_elem(&w, &next_id, row, "span");
			se_set_attr(&w, lbl, "class", tk->has_summary ? k_cls_row_label : k_cls_row_label_mono);
			se_set_text(&w, lbl, label);

			if (tk->remaining_sec > 0u) {
				char rem_num[24];
				char rem_txt[64];
				(void)snprintf(rem_num, sizeof(rem_num), "%u", (unsigned)tk->remaining_sec);
				size_t rem_len = csg_status_expand_format_remaining(
					tk->remaining_sec, rem_txt, sizeof(rem_txt)
				);
				uint16_t rem = se_create_elem(&w, &next_id, row, "span");
				se_set_attr(&w, rem, "data-testid", "task-deadline-remaining");
				se_set_attr(&w, rem, "data-csg-pop-rem", rem_num);
				se_set_attr(&w, rem, "class", k_cls_task_rem);
				if (rem_len > 0u) se_set_text_n(&w, rem, rem_txt, rem_len);
			}

			uint16_t stop = se_create_elem(&w, &next_id, row, "button");
			se_set_attr(&w, stop, "type", "button");
			se_set_attr(&w, stop, "aria-label", "Stop task");
			se_set_attr(&w, stop, "class", k_cls_stop_btn);
			se_set_svg(&w, stop, k_status_icons[CSG_STATUS_ICON_STOP_CIRCLE]);
			if (w.overflow) return 0u;
		}
	}

	return w.overflow ? 0u : w.len;
}
