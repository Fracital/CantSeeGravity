#include "csg_app_ui.h"
#include "../ide/csg_geometry.h"

#include <string.h>

enum {
	NODE_ROOT          = 1,
	NODE_HEADER        = 2,
	NODE_BRAND         = 3,
	NODE_WORKSPACE     = 4,
	NODE_NET_BADGE     = 5,
	NODE_BTN_SIDEBAR   = 6,
	NODE_BTN_THEME     = 7,
	NODE_BODY          = 8,
	NODE_SIDEBAR       = 9,
	NODE_NAV_BASE      = 10, /* 10..17 for 8 panels */
	NODE_MAIN          = 20,
	NODE_PANEL_TITLE   = 21,
	NODE_MODEL_BADGE   = 22,
	NODE_FEED          = 23,
	NODE_LAST_MSG      = 24,
	NODE_COMPOSER      = 25,
	NODE_INPUT_PROMPT  = 26,
	NODE_BTN_SEND      = 27,
	NODE_FOOTER        = 28,
	NODE_STATUS_TEXT   = 29
};

enum {
	HANDLER_TOGGLE_SIDEBAR = 100,
	HANDLER_TOGGLE_THEME   = 101,
	HANDLER_PANEL_BASE     = 200, /* 200..207 */
	HANDLER_PROMPT_INPUT   = 300,
	HANDLER_PROMPT_SUBMIT  = 301
};

static const char *const k_panel_names[8] = {
	"Chat", "Automations", "Plugins", "Review",
	"Files", "Terminal", "Browser", "Settings"
};

static void copy_bounded(char *dst, size_t cap, const char *src, size_t src_len) {
	if (!dst || cap == 0) return;
	size_t n = src_len < cap - 1u ? src_len : cap - 1u;
	if (n > 0 && src) memcpy(dst, src, n);
	dst[n] = '\0';
}

static size_t fmt_u32(char *dst, size_t cap, uint32_t v) {
	char tmp[16];
	size_t n = 0;
	if (v == 0) {
		tmp[n++] = '0';
	} else {
		while (v > 0 && n < sizeof(tmp)) {
			tmp[n++] = (char)('0' + (v % 10u));
			v /= 10u;
		}
	}
	size_t out = 0;
	while (n > 0 && out + 1u < cap) {
		dst[out++] = tmp[--n];
	}
	dst[out] = '\0';
	return out;
}

static void append_str(char *dst, size_t cap, const char *src) {
	size_t len = 0;
	while (len < cap && dst[len] != '\0') len++;
	size_t i = 0;
	while (src && src[i] != '\0' && len + 1u < cap) {
		dst[len++] = src[i++];
	}
	if (len < cap) dst[len] = '\0';
}

static void app_handle_event(void *user, uint16_t node_id, uint16_t handler_id,
                             csg_dom_event_type_t type, const char *payload, size_t len) {
	(void)node_id;
	csg_web_app_t *app = (csg_web_app_t *)user;
	if (!app || !app->ide) return;

	if (handler_id == HANDLER_TOGGLE_SIDEBAR && type == CSG_EV_CLICK) {
		app->ide->sidebar_open = !app->ide->sidebar_open;
		csg_vdom_mark_dirty(&app->vdom);
	} else if (handler_id == HANDLER_TOGGLE_THEME && type == CSG_EV_CLICK) {
		csg_theme_id_t next = (csg_theme_id_t)(((unsigned)app->ide->theme + 1u) % (unsigned)CSG_THEME_COUNT);
		csg_ide_set_theme(app->ide, next);
		csg_vdom_mark_dirty(&app->vdom);
	} else if (handler_id >= HANDLER_PANEL_BASE && handler_id < HANDLER_PANEL_BASE + 8 &&
	           type == CSG_EV_CLICK) {
		csg_ide_select_panel(app->ide, (csg_panel_id_t)(handler_id - HANDLER_PANEL_BASE));
		csg_vdom_mark_dirty(&app->vdom);
	} else if (handler_id == HANDLER_PROMPT_INPUT && type == CSG_EV_INPUT) {
		copy_bounded(app->draft_prompt, sizeof(app->draft_prompt), payload, len);
		csg_vdom_mark_dirty(&app->vdom);
	} else if (handler_id == HANDLER_PROMPT_SUBMIT &&
	           (type == CSG_EV_CLICK || type == CSG_EV_SUBMIT)) {
		if (payload && len > 0) {
			copy_bounded(app->draft_prompt, sizeof(app->draft_prompt), payload, len);
		}
		if (app->draft_prompt[0] != '\0') {
			size_t mlen = 0;
			while (app->draft_prompt[mlen] != '\0') mlen++;
			copy_bounded(app->last_message, sizeof(app->last_message), app->draft_prompt, mlen);
			app->messages_sent++;
			if (app->transport && app->transport->state == CSG_STATE_CONNECTED) {
				csg_transport_send(app->transport, CSG_CHAN_RELIABLE_ORDERED,
				                   (const uint8_t *)app->draft_prompt, mlen);
			}
			app->draft_prompt[0] = '\0';
			csg_vdom_mark_dirty(&app->vdom);
		}
	}
}

void csg_web_app_init(csg_web_app_t *app, csg_ide_t *ide, csg_transport_t *transport,
                      const char *transport_label) {
	memset(app, 0, sizeof(*app));
	app->ide             = ide;
	app->transport       = transport;
	app->transport_label = transport_label ? transport_label : "udp";
	copy_bounded(app->last_message, sizeof(app->last_message), "Ready (C11 HTML binding active)", 31);
	csg_vdom_init(&app->vdom, app_handle_event, app);
}

uint32_t csg_web_app_render(csg_web_app_t *app) {
	if (!app || !app->ide) return 0;
	csg_vdom_t *v = &app->vdom;
	csg_ide_t *ide = app->ide;
	bool dark = (ide->theme != CSG_THEME_STOCK_LIGHT);

	csg_vdom_begin_frame(v);

	/* Root shell: canonical christmas/threads appearance tokens */
	const char *theme_slug = (ide->theme == CSG_THEME_STOCK_LIGHT) ? "stock-light"
	                       : (ide->theme == CSG_THEME_SNOW) ? "snow"
	                       : (ide->theme == CSG_THEME_STOCK_DARK) ? "stock-dark" : "christmas";
	const csg_geo_icon_metrics_t *im = csg_geometry_icon_metrics();
	(void)im;
	csg_vdom_elem(v, NODE_ROOT, 0, "div");
	csg_vdom_attr(v, NODE_ROOT, "class", dark ? "csg-shell dark dark-theme theme-dark" : "csg-shell theme-light");
	csg_vdom_attr(v, NODE_ROOT, "data-theme", theme_slug);
	csg_vdom_attr(v, NODE_ROOT, "data-agy-theme", theme_slug);
	csg_vdom_attr(v, NODE_ROOT, "data-agy-wallpaper", "threads");
	csg_vdom_attr(v, NODE_ROOT, "data-agy-browser-tabs", "top");
	csg_vdom_attr(v, NODE_ROOT, "data-agy-sidebar", "left");
	csg_vdom_style(v, NODE_ROOT, "background", dark ? "#0c1f17" : "#f7f8fa");
	csg_vdom_style(v, NODE_ROOT, "color", dark ? "#fbf3e4" : "#1f2328");
	csg_vdom_style(v, NODE_ROOT, "--accent", "#e23a3a");
	csg_vdom_style(v, NODE_ROOT, "--ribbon", "#e23a3a");

	/* Header */
	csg_vdom_elem(v, NODE_HEADER, NODE_ROOT, "header");
	csg_vdom_attr(v, NODE_HEADER, "class", "csg-header");

	csg_vdom_elem(v, NODE_BRAND, NODE_HEADER, "span");
	csg_vdom_attr(v, NODE_BRAND, "class", "csg-brand");
	csg_vdom_text(v, NODE_BRAND, "CantSeeGravity");

	csg_vdom_elem(v, NODE_WORKSPACE, NODE_HEADER, "span");
	csg_vdom_attr(v, NODE_WORKSPACE, "class", "csg-workspace");
	csg_vdom_text(v, NODE_WORKSPACE, ide->active_workspace[0] ? ide->active_workspace : "workspace");

	char net_buf[64];
	net_buf[0] = '\0';
	append_str(net_buf, sizeof(net_buf), app->transport_label);
	append_str(net_buf, sizeof(net_buf), " | ");
	if (app->transport) {
		const char *st = (app->transport->state == CSG_STATE_CONNECTED) ? "connected" : "offline";
		append_str(net_buf, sizeof(net_buf), st);
		append_str(net_buf, sizeof(net_buf), " ");
		char rtt_s[16];
		fmt_u32(rtt_s, sizeof(rtt_s), app->transport->srtt_ms);
		append_str(net_buf, sizeof(net_buf), rtt_s);
		append_str(net_buf, sizeof(net_buf), "ms");
	} else {
		append_str(net_buf, sizeof(net_buf), "local");
	}
	csg_vdom_elem(v, NODE_NET_BADGE, NODE_HEADER, "span");
	csg_vdom_attr(v, NODE_NET_BADGE, "class", "csg-badge");
	csg_vdom_text(v, NODE_NET_BADGE, net_buf);

	csg_vdom_elem(v, NODE_BTN_SIDEBAR, NODE_HEADER, "button");
	csg_vdom_attr(v, NODE_BTN_SIDEBAR, "class", "csg-btn");
	csg_vdom_attr(v, NODE_BTN_SIDEBAR, "type", "button");
	csg_vdom_text(v, NODE_BTN_SIDEBAR, ide->sidebar_open ? "Hide Sidebar" : "Show Sidebar");
	csg_vdom_on(v, NODE_BTN_SIDEBAR, CSG_EV_CLICK, HANDLER_TOGGLE_SIDEBAR);

	csg_vdom_elem(v, NODE_BTN_THEME, NODE_HEADER, "button");
	csg_vdom_attr(v, NODE_BTN_THEME, "class", "csg-btn");
	csg_vdom_attr(v, NODE_BTN_THEME, "type", "button");
	csg_vdom_text(v, NODE_BTN_THEME, dark ? "Light Theme" : "Dark Theme");
	csg_vdom_on(v, NODE_BTN_THEME, CSG_EV_CLICK, HANDLER_TOGGLE_THEME);

	/* Body */
	csg_vdom_elem(v, NODE_BODY, NODE_ROOT, "div");
	csg_vdom_attr(v, NODE_BODY, "class", "csg-body");

	if (ide->sidebar_open) {
		csg_vdom_elem(v, NODE_SIDEBAR, NODE_BODY, "aside");
		csg_vdom_attr(v, NODE_SIDEBAR, "class", "csg-sidebar");
		for (uint16_t i = 0; i < 8; i++) {
			uint16_t nid = (uint16_t)(NODE_NAV_BASE + i);
			bool active = ((uint16_t)ide->active_panel == i);
			csg_vdom_elem(v, nid, NODE_SIDEBAR, "button");
			csg_vdom_attr(v, nid, "type", "button");
			csg_vdom_attr(v, nid, "class", active ? "csg-nav-item active" : "csg-nav-item");
			csg_vdom_attr(v, nid, "data-panel", k_panel_names[i]);
			csg_vdom_text(v, nid, k_panel_names[i]);
			csg_vdom_on(v, nid, CSG_EV_CLICK, (uint16_t)(HANDLER_PANEL_BASE + i));
		}
	}

	/* Main panel */
	csg_vdom_elem(v, NODE_MAIN, NODE_BODY, "main");
	csg_vdom_attr(v, NODE_MAIN, "class", "csg-main");

	csg_vdom_elem(v, NODE_PANEL_TITLE, NODE_MAIN, "h2");
	csg_vdom_attr(v, NODE_PANEL_TITLE, "class", "csg-panel-title");
	csg_vdom_text(v, NODE_PANEL_TITLE, k_panel_names[(unsigned)ide->active_panel & 7u]);

	csg_vdom_elem(v, NODE_MODEL_BADGE, NODE_MAIN, "div");
	csg_vdom_attr(v, NODE_MODEL_BADGE, "class", "csg-model-badge");
	csg_vdom_text(v, NODE_MODEL_BADGE, ide->active_model[0] ? ide->active_model : "native-c11");

	csg_vdom_elem(v, NODE_FEED, NODE_MAIN, "section");
	csg_vdom_attr(v, NODE_FEED, "class", "csg-feed");

	csg_vdom_elem(v, NODE_LAST_MSG, NODE_FEED, "pre");
	csg_vdom_attr(v, NODE_LAST_MSG, "class", "csg-message");
	csg_vdom_text(v, NODE_LAST_MSG, app->last_message);

	csg_vdom_elem(v, NODE_COMPOSER, NODE_MAIN, "div");
	csg_vdom_attr(v, NODE_COMPOSER, "class", "csg-composer");

	csg_vdom_elem(v, NODE_INPUT_PROMPT, NODE_COMPOSER, "input");
	csg_vdom_attr(v, NODE_INPUT_PROMPT, "type", "text");
	csg_vdom_attr(v, NODE_INPUT_PROMPT, "class", "csg-input");
	csg_vdom_attr(v, NODE_INPUT_PROMPT, "placeholder", "Ask CantSeeGravity...");
	csg_vdom_attr(v, NODE_INPUT_PROMPT, "value", app->draft_prompt);
	csg_vdom_on(v, NODE_INPUT_PROMPT, CSG_EV_INPUT, HANDLER_PROMPT_INPUT);

	csg_vdom_elem(v, NODE_BTN_SEND, NODE_COMPOSER, "button");
	csg_vdom_attr(v, NODE_BTN_SEND, "type", "button");
	csg_vdom_attr(v, NODE_BTN_SEND, "class", "csg-btn csg-btn-primary");
	csg_vdom_text(v, NODE_BTN_SEND, "Send");
	csg_vdom_on(v, NODE_BTN_SEND, CSG_EV_CLICK, HANDLER_PROMPT_SUBMIT);

	/* Footer */
	csg_vdom_elem(v, NODE_FOOTER, NODE_ROOT, "footer");
	csg_vdom_attr(v, NODE_FOOTER, "class", "csg-footer");

	char status[96];
	status[0] = '\0';
	append_str(status, sizeof(status), "msgs=");
	char num[16];
	fmt_u32(num, sizeof(num), app->messages_sent);
	append_str(status, sizeof(status), num);
	append_str(status, sizeof(status), " commits=");
	fmt_u32(num, sizeof(num), (uint32_t)v->commit_count);
	append_str(status, sizeof(status), num);
	append_str(status, sizeof(status), " allocs=0");

	csg_vdom_elem(v, NODE_STATUS_TEXT, NODE_FOOTER, "span");
	csg_vdom_text(v, NODE_STATUS_TEXT, status);

	return csg_vdom_commit(v);
}

uint32_t csg_web_app_tick(csg_web_app_t *app, uint64_t now_ms, float dt_sec) {
	if (!app || !app->ide) return 0;

	if (app->transport) {
		csg_set_mock_clock_ms(now_ms);
		int rx_pkts = csg_transport_poll(app->transport, now_ms);
		uint8_t msg[128];
		csg_channel_t ch;
		int n = csg_transport_recv(app->transport, msg, sizeof(msg) - 1u, &ch);
		if (n > 0) {
			copy_bounded(app->last_message, sizeof(app->last_message), (const char *)msg, (size_t)n);
			csg_vdom_mark_dirty(&app->vdom);
		}
		if (rx_pkts > 0) {
			csg_vdom_mark_dirty(&app->vdom);
		}
	}

	bool ide_changed = csg_ide_tick(app->ide, dt_sec);
	if (ide_changed) {
		csg_vdom_mark_dirty(&app->vdom);
	}

	/* No-alloc idle path: zero VDOM diffing or patch bytes when clean */
	if (!app->vdom.dirty) {
		return csg_vdom_idle_tick(&app->vdom);
	}

	return csg_web_app_render(app);
}

uint32_t csg_web_app_dispatch_event(csg_web_app_t *app, uint16_t node_id,
                                    csg_dom_event_type_t type, const char *payload, size_t len) {
	if (!app) return 0;
	if (!csg_vdom_dispatch_event(&app->vdom, node_id, type, payload, len)) {
		return 0;
	}
	if (!app->vdom.dirty) return 0;
	return csg_web_app_render(app);
}
