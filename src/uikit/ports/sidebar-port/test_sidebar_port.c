#include "uikit/ports/sidebar-port/csg_sidebar_port.h"
#include "web/csg_vdom.h"

#include <math.h>
#include <stdio.h>
#include <string.h>

static int check_float(float got, float want) {
	return fabsf(got - want) <= 0.05f;
}

int main(void) {
	const csg_uikit_surface_t *surf = csg_sidebar_port_get_surface();
	size_t glyph_count = 0u;
	const csg_sidebar_port_glyph_t *glyphs = csg_sidebar_port_get_glyphs(&glyph_count);
	csg_sidebar_port_state_t st;
	csg_vdom_t vdom;
	size_t i;
	uint32_t patch_len;

	if (surf == NULL || strcmp(surf->name, "sidebar-port") != 0) {
		fprintf(stderr, "FAIL: invalid surface\n");
		return 1;
	}
	if (surf->node_count != 113u || surf->token_count != 20u || surf->event_count != 16u) {
		fprintf(stderr, "FAIL: unexpected counts nodes=%zu tokens=%zu events=%zu\n",
		        surf->node_count, surf->token_count, surf->event_count);
		return 1;
	}
	if (glyph_count != 13u || glyphs == NULL) {
		fprintf(stderr, "FAIL: unexpected glyph_count=%zu\n", glyph_count);
		return 1;
	}

	/* Verify every node has sequential ID 1..60 and valid parent. */
	for (i = 0u; i < surf->node_count; ++i) {
		const csg_uikit_node_t *n = &surf->nodes[i];
		if (n->id != (uint16_t)(i + 1u)) {
			fprintf(stderr, "FAIL: node[%zu] id=%u expected %zu\n", i, n->id, i + 1u);
			return 1;
		}
		if (i > 0u && (n->parent_id == 0u || n->parent_id >= n->id)) {
			fprintf(stderr, "FAIL: node[%zu] bad parent_id=%u\n", i, n->parent_id);
			return 1;
		}
		if (n->event_id != 0u && csg_sidebar_port_find_event(n->event_id) == NULL) {
			fprintf(stderr, "FAIL: node[%zu] event_id=%u unbound\n", i, n->event_id);
			return 1;
		}
	}

	/* Spot-check critical captured rects from geometry.json / live_dom.json. */
	{
		const csg_uikit_node_t *pane = csg_sidebar_port_find_node(CSG_SBP_NODE_PANE);
		const csg_uikit_node_t *spacer = csg_sidebar_port_find_node(CSG_SBP_NODE_TOP_SPACER);
		const csg_uikit_node_t *wordmark = csg_sidebar_port_find_node(CSG_SBP_NODE_WORDMARK);
		const csg_uikit_node_t *toggle = csg_sidebar_port_find_node(CSG_SBP_NODE_SIDEBAR_TOGGLE_BTN);
		const csg_uikit_node_t *search = csg_sidebar_port_find_node(CSG_SBP_NODE_SIDEBAR_SEARCH_BTN);
		const csg_uikit_node_t *aux = csg_sidebar_port_find_node(CSG_SBP_NODE_TOGGLE_AUX_SIDEBAR_BTN);
		const csg_uikit_node_t *settings = csg_sidebar_port_find_node(CSG_SBP_NODE_SETTINGS_BTN);

		if (!check_float(pane->w, 256.0f) || !check_float(pane->h, 983.0f) ||
		    !check_float(spacer->h, 40.0f) ||
		    !check_float(wordmark->x, 16.0f) || !check_float(wordmark->w, 73.6f) ||
		    !check_float(toggle->x, 99.6f) || !check_float(toggle->w, 28.0f) ||
		    !check_float(search->x, 131.6f) || !check_float(search->w, 28.0f) ||
		    !check_float(aux->x, 1793.0f) || !check_float(aux->y, 6.0f) ||
		    !check_float(settings->y, 943.0f) || !check_float(settings->h, 32.0f)) {
			fprintf(stderr, "FAIL: rect mismatch\n");
			return 1;
		}
	}

	/* Verify every verbatim SVG glyph path length matches main.js extraction. */
	for (i = 0u; i < glyph_count; ++i) {
		if (strlen(glyphs[i].path_d) != (size_t)glyphs[i].path_len ||
		    glyphs[i].main_js_offset == 0u) {
			fprintf(stderr, "FAIL: glyph[%zu] %s length mismatch\n", i, glyphs[i].name);
			return 1;
		}
	}

	/* Mount into static VDOM to verify zero-alloc VDOM patch emission. */
	csg_vdom_init(&vdom, NULL, NULL);
	csg_vdom_begin_frame(&vdom);
	csg_vdom_mount_surface(&vdom, surf);
	patch_len = csg_vdom_commit(&vdom);
	if (patch_len == 0u || csg_vdom_front(&vdom)->count != surf->node_count ||
	    vdom.alloc_count != 0u) {
		fprintf(stderr, "FAIL: vdom mount nodes=%u patch_len=%u allocs=%llu\n",
		        csg_vdom_front(&vdom)->count, patch_len,
		        (unsigned long long)vdom.alloc_count);
		return 1;
	}

	/* Exercise every single interactive event (all 16). */
	csg_sidebar_port_init(&st);
	for (i = 0u; i < surf->event_count; ++i) {
		uint16_t ev = surf->events[i].event_id;
		float num = (ev == CSG_SBP_EV_SASH_RESIZE) ? 312.0f : 0.0f;
		const char *arg = (ev == CSG_SBP_EV_CONVERSATION_OPEN ||
		                   ev == CSG_SBP_EV_CONVERSATION_ARCHIVE ||
		                   ev == CSG_SBP_EV_CONVERSATION_KEBAB)
		                  ? "01a8cacf-b620-46f7-81e6-911a9275fb20" : NULL;
		if (!csg_sidebar_port_dispatch(&st, ev, num, arg)) {
			fprintf(stderr, "FAIL: dispatch failed for event %u\n", ev);
			return 1;
		}
	}

	/* Verify width clamping and state transitions. */
	if (!check_float(st.sidebar_width, 312.0f) ||
	    !check_float(csg_sidebar_port_clamp_width(50.0f), 200.0f) ||
	    !check_float(csg_sidebar_port_clamp_width(900.0f), 480.0f) ||
	    st.sidebar_open != false ||
	    st.aux_sidebar_open != true ||
	    st.pinned_collapsed != true ||
	    st.unread_collapsed != true ||
	    st.dispatch_count != 16u ||
	    st.alloc_count != 0u ||
	    st.idle_timer_count != 0u) {
		fprintf(stderr, "FAIL: state verification failed\n");
		return 1;
	}

	printf("SIDEBAR_PORT_C11_PASS nodes=%zu tokens=%zu events=%zu glyphs=%zu "
	       "vdom_patch=%uB dispatched=%u allocs=%u idle_timers=%u\n",
	       surf->node_count, surf->token_count, surf->event_count, glyph_count,
	       patch_len, st.dispatch_count, st.alloc_count, st.idle_timer_count);
	return 0;
}
