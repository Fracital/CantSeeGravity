#include "csg_uikit_tabstrip_port.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define CHECK(cond)                                                          \
	do {                                                                 \
		if (!(cond)) {                                               \
			fprintf(stderr, "FAIL %s:%d: %s\n", __FILE__,        \
			        __LINE__, #cond);                            \
			return 1;                                            \
		}                                                            \
	} while (0)

typedef struct test_ev_log {
	uint16_t last_node;
	uint16_t last_handler;
	uint32_t count;
} test_ev_log_t;

static void on_vdom_event(void *user, uint16_t node_id, uint16_t handler_id,
                          csg_dom_event_type_t type, const char *payload, size_t len)
{
	test_ev_log_t *log = (test_ev_log_t *)user;
	(void)type;
	(void)payload;
	(void)len;
	if (log) {
		log->last_node = node_id;
		log->last_handler = handler_id;
		log->count++;
	}
}

int main(void)
{
	const csg_uikit_surface_t *surf = csg_uikit_tabstrip_port_surface();
	size_t glyph_count = 0u;
	size_t rect_count = 0u;
	const csg_tabstrip_glyph_t *glyphs = csg_uikit_tabstrip_port_glyphs(&glyph_count);
	const csg_tabstrip_rect_t *rects = csg_uikit_tabstrip_port_rects(&rect_count);
	const csg_tabstrip_glyph_t *g_min;
	const csg_tabstrip_glyph_t *g_max;
	const csg_tabstrip_glyph_t *g_res;
	const csg_tabstrip_glyph_t *g_cls;
	const csg_tabstrip_glyph_t *g_add;
	const csg_tabstrip_glyph_t *g_tcls;
	const csg_uikit_node_t *bar;
	const csg_uikit_node_t *new_btn;
	const csg_uikit_node_t *winctrl;
	csg_tabstrip_port_state_t st;
	csg_vdom_t vdom;
	test_ev_log_t ev_log;
	uint32_t patch_bytes;
	uint32_t idle_bytes;
	int new_idx;

	CHECK(CSG_TABSTRIP_SURFACE_ID == 10);
	CHECK(CSG_TS_EV_SELECT_TAB == 2100 && CSG_TS_EV_WIN_CLOSE == 2107);
	CHECK(surf != NULL);
	CHECK(strcmp(surf->name, "tabstrip-port") == 0);
	CHECK(surf->node_count == 11u);
	CHECK(surf->token_count == 12u);
	CHECK(surf->event_count == 8u);
	CHECK(glyphs != NULL && glyph_count == 10u);
	CHECK(rects != NULL && rect_count == 13u);

	/* Verify captured CSS token values */
	CHECK(strcmp(csg_uikit_tabstrip_port_find_token("--agy-tabstrip-h"), "36px") == 0);
	CHECK(strcmp(csg_uikit_tabstrip_port_find_token("--agy-tabstrip-close-hover"), "#e81123") == 0);

	/* Verify verbatim SVG glyphs from live.js, main.js, and customWindowControls.js */
	g_min = csg_uikit_tabstrip_port_find_glyph("win-minimize");
	g_max = csg_uikit_tabstrip_port_find_glyph("win-maximize");
	g_res = csg_uikit_tabstrip_port_find_glyph("win-restore");
	g_cls = csg_uikit_tabstrip_port_find_glyph("win-close");
	g_add = csg_uikit_tabstrip_port_find_glyph("tab-new-plus");
	g_tcls = csg_uikit_tabstrip_port_find_glyph("tab-close");
	CHECK(g_min && strstr(g_min->svg_inner, "M1.5 6.5h10") != NULL);
	CHECK(g_max && strstr(g_max->svg_inner, "width=\"10\" height=\"10\" rx=\"1.6\"") != NULL);
	CHECK(g_res && strstr(g_res->svg_inner, "M3.5 3.5V2.7A1.2 1.2 0 0 1 4.7 1.5") != NULL);
	CHECK(g_cls && strstr(g_cls->svg_inner, "M2 2l9 9M11 2l-9 9") != NULL);
	CHECK(g_add && strstr(g_add->svg_inner, "M7 2.5v9M2.5 7h9") != NULL);
	CHECK(g_tcls && strstr(g_tcls->svg_inner, "M2.75 2.75l6.5 6.5M9.25 2.75l-6.5 6.5") != NULL);

	/* Verify geometry invariants: circular + button, hard-right wincontrols, separate from 40px header */
	bar = csg_uikit_tabstrip_port_find_node(CSG_TS_NODE_BAR);
	new_btn = csg_uikit_tabstrip_port_find_node(CSG_TS_NODE_NEW_BTN);
	winctrl = csg_uikit_tabstrip_port_find_node(CSG_TS_NODE_WINCONTROLS);
	CHECK(bar && bar->y == 0.0f && bar->h == 36.0f && bar->w == 1829.0f);
	CHECK(new_btn && new_btn->w == 26.0f && new_btn->h == 26.0f);
	CHECK(winctrl && winctrl->x >= 1700.0f && (winctrl->x + winctrl->w) <= bar->w);
	CHECK((bar->y + bar->h) <= CSG_TABSTRIP_HEADER_ROW_Y);

	/* Verify stateful controller: active tab red dot, title + age, select/close/new, win controls */
	csg_tabstrip_port_init(&st);
	CHECK(st.tab_count == 13u);
	CHECK(st.active_index == 0u);
	CHECK(st.tabs[0].active == 1u && st.tabs[0].has_activity_dot == 1u);
	CHECK(st.tabs[1].active == 0u && st.tabs[1].has_activity_dot == 0u);
	CHECK(strlen(st.tabs[1].age) > 0u);

	CHECK(csg_tabstrip_port_select(&st, 2u));
	CHECK(st.active_index == 2u);
	CHECK(st.tabs[2].active == 1u && st.tabs[2].has_activity_dot == 1u);
	CHECK(st.tabs[0].active == 0u && st.tabs[0].has_activity_dot == 0u);

	new_idx = csg_tabstrip_port_new_tab(&st, "cantseegravity", "now");
	CHECK(new_idx == 13);
	CHECK(st.tab_count == 14u);
	CHECK(st.tabs[13].active == 1u && st.tabs[13].has_activity_dot == 1u);

	CHECK(csg_tabstrip_port_close_tab(&st, 13u));
	CHECK(st.tab_count == 13u);

	csg_tabstrip_port_win_toggle_maximize(&st);
	CHECK(st.maximized == 1u);
	csg_tabstrip_port_win_toggle_maximize(&st);
	CHECK(st.maximized == 0u);
	csg_tabstrip_port_win_minimize(&st);
	CHECK(st.minimized == 1u);
	csg_tabstrip_port_win_close(&st);
	CHECK(st.close_requested == 1u);

	/* Verify static zero-alloc surface registry mount */
	CHECK(csg_uikit_tabstrip_port_register());
	CHECK(csg_vdom_get_surface(CSG_SURF_ID_TABSTRIP_PORT) == surf);
	memset(&ev_log, 0, sizeof(ev_log));
	csg_vdom_init(&vdom, on_vdom_event, &ev_log);
	csg_vdom_begin_frame(&vdom);
	CHECK(csg_vdom_mount_registered(&vdom, CSG_SURF_ID_TABSTRIP_PORT));
	CHECK(csg_vdom_commit(&vdom) > 0u);
	CHECK(vdom.alloc_count == 0u);

	/* Verify zero-alloc VDOM mount, commit, event dispatch, and idle tick */
	csg_tabstrip_port_render_vdom(&st, &vdom);
	patch_bytes = csg_vdom_commit(&vdom);
	CHECK(patch_bytes > 0u);
	CHECK(vdom.alloc_count == 0u);

	idle_bytes = csg_vdom_idle_tick(&vdom);
	CHECK(idle_bytes == 0u);
	CHECK(vdom.alloc_count == 0u);

	CHECK(csg_vdom_dispatch_event(&vdom, CSG_TS_NODE_WIN_MAXIMIZE, CSG_EV_CLICK, NULL, 0u));
	CHECK(ev_log.count == 1u && ev_log.last_handler == CSG_TS_EV_WIN_MAXIMIZE);
	CHECK(csg_vdom_dispatch_event(&vdom, CSG_TS_NODE_NEW_BTN, CSG_EV_CLICK, NULL, 0u));
	CHECK(ev_log.count == 2u && ev_log.last_handler == CSG_TS_EV_NEW_TAB);

	printf("PASS test_uikit_tabstrip_port nodes=%u tabs=%u glyphs=%zu rects=%zu patch_bytes=%u allocs=%llu\n",
	       (unsigned)vdom.trees[vdom.front_idx].count,
	       (unsigned)st.tab_count,
	       glyph_count,
	       rect_count,
	       (unsigned)patch_bytes,
	       (unsigned long long)vdom.alloc_count);
	return 0;
}
