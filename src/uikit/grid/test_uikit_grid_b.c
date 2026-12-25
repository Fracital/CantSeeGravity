#include "uikit/grid/csg_uikit_grid_b.h"
#include "web/csg_vdom.h"

#include <math.h>
#include <stdio.h>
#include <string.h>

static int assert_f(const char *name, float got, float want) {
	if (fabsf(got - want) > 0.05f) {
		fprintf(stderr, "FAIL %s: got %.2f want %.2f\n", name, (double)got, (double)want);
		return 1;
	}
	return 0;
}

typedef struct {
	int      count;
	uint16_t last_node;
	uint16_t last_handler;
} ev_capture_t;

static void on_test_event(void *user, uint16_t node_id, uint16_t handler_id,
                          csg_dom_event_type_t type, const char *payload, size_t len) {
	(void)type;
	(void)payload;
	(void)len;
	ev_capture_t *cap = (ev_capture_t *)user;
	cap->count++;
	cap->last_node = node_id;
	cap->last_handler = handler_id;
}

int main(void) {
	const csg_uikit_surface_t *s = csg_uikit_grid_b_surface();
	if (!s || strcmp(s->name, "grid-b") != 0) {
		fprintf(stderr, "FAIL surface name\n");
		return 1;
	}
	if (s->node_count != CSG_GRID_B_NODE_COUNT || s->node_count > CSG_VDOM_MAX_NODES) {
		fprintf(stderr, "FAIL node_count=%zu (max=%u)\n", s->node_count, CSG_VDOM_MAX_NODES);
		return 1;
	}
	if (s->token_count != CSG_GRID_B_TOKEN_COUNT || s->event_count != CSG_GRID_B_EVENT_COUNT) {
		fprintf(stderr, "FAIL counts: tokens=%zu events=%zu\n", s->token_count, s->event_count);
		return 1;
	}

	/* Verify exact captured geometry from parity/dom/geometry.json */
	const csg_uikit_node_t *sash   = csg_uikit_grid_b_find_node(CSG_GRID_B_NODE_SIDEBAR_SASH_HANDLE);
	const csg_uikit_node_t *sheet  = csg_uikit_grid_b_find_node(CSG_GRID_B_NODE_AGY_SHEET);
	const csg_uikit_node_t *body   = csg_uikit_grid_b_find_node(CSG_GRID_B_NODE_MAIN_CONTENT_BODY);
	const csg_uikit_node_t *aux    = csg_uikit_grid_b_find_node(CSG_GRID_B_NODE_AUX_PANE_SIZED);
	const csg_uikit_node_t *auxb   = csg_uikit_grid_b_find_node(CSG_GRID_B_NODE_SIDE_PANEL_BODY);
	const csg_uikit_node_t *turbo  = csg_uikit_grid_b_find_node(CSG_GRID_B_NODE_TURBO_PRESET_BTN);
	const csg_uikit_node_t *toggle = csg_uikit_grid_b_find_node(CSG_GRID_B_NODE_TOGGLE_SIDE_PANEL_BTN);
	if (!sash || !sheet || !body || !aux || !auxb || !turbo || !toggle) {
		fprintf(stderr, "FAIL missing required nodes\n");
		return 1;
	}
	if (assert_f("sash.x", sash->x, 252.5f) ||
	    assert_f("sash.w", sash->w, 8.0f) ||
	    assert_f("sheet.x", sheet->x, 257.0f) ||
	    assert_f("sheet.w", sheet->w, 1572.0f) ||
	    assert_f("body.w", body->w, 1564.0f) ||
	    assert_f("body.h", body->h, 935.0f) ||
	    assert_f("aux.w", aux->w, 628.8f) ||
	    assert_f("auxb.w", auxb->w, 620.8f) ||
	    assert_f("turbo.x", turbo->x, 1307.3f) ||
	    assert_f("turbo.w", turbo->w, 78.7f) ||
	    assert_f("toggle.x", toggle->x, 1793.0f) ||
	    assert_f("toggle.w", toggle->w, 28.0f)) {
		return 1;
	}

	/* Verify verbatim layout tokens */
	const char *sw = csg_uikit_grid_b_find_token("--sidebar-width");
	const char *bg = csg_uikit_grid_b_find_token("--background");
	const char *cg = csg_uikit_grid_b_find_token("--card-gap");
	if (!sw || strcmp(sw, "min(256px, max(0px, 100vw - 309px))") != 0 ||
	    !bg || strcmp(bg, "#070708") != 0 ||
	    !cg || strcmp(cg, "0.5rem") != 0) {
		fprintf(stderr, "FAIL token values\n");
		return 1;
	}

	/* Verify parent_id integrity */
	for (size_t i = 0; i < s->node_count; i++) {
		uint16_t pid = s->nodes[i].parent_id;
		if (pid != 0 && csg_uikit_grid_b_find_node(pid) == NULL) {
			fprintf(stderr, "FAIL dangling parent_id=%u on node=%u\n", pid, s->nodes[i].id);
			return 1;
		}
	}

	/* Verify all 333 checklist rows */
	size_t n_ctrl = 0, n_anch = 0, n_rules = 0;
	const csg_grid_b_control_t *ctrls = csg_uikit_grid_b_controls(&n_ctrl);
	const csg_grid_b_anchor_t *anchs = csg_uikit_grid_b_anchors(&n_anch);
	const csg_grid_b_panel_rule_t *rules = csg_uikit_grid_b_panel_rules(&n_rules);
	if (!ctrls || !anchs || !rules ||
	    n_ctrl != CSG_GRID_B_CONTROL_COUNT ||
	    n_anch != CSG_GRID_B_ANCHOR_COUNT ||
	    n_ctrl + n_anch != CSG_GRID_B_CHECKLIST_TOTAL ||
	    n_rules != CSG_GRID_B_PANEL_RULE_COUNT) {
		fprintf(stderr, "FAIL catalog counts: ctrl=%zu anch=%zu rules=%zu\n",
		        n_ctrl, n_anch, n_rules);
		return 1;
	}

	/* Spot-check key N-Z anchors */
	const csg_grid_b_anchor_t *a_split = csg_uikit_grid_b_find_anchor("tiling-splitter");
	const csg_grid_b_anchor_t *a_sash  = csg_uikit_grid_b_find_anchor("sash-drag-handle");
	const csg_grid_b_anchor_t *a_zoom  = csg_uikit_grid_b_find_anchor("zoomable-media-viewport");
	const csg_grid_b_anchor_t *a_newc  = csg_uikit_grid_b_find_anchor("new-conversation-button");
	if (!a_split || a_split->main_js_line != 23635u ||
	    !a_sash || a_sash->main_js_line != 18869u ||
	    !a_zoom || a_zoom->main_js_line != 17130u ||
	    !a_newc || a_newc->in_live_dom != 1u) {
		fprintf(stderr, "FAIL anchor spot check\n");
		return 1;
	}

	/* Verify split-pane clamping math against captured viewport 1829x983 */
	if (assert_f("clamp_sidebar(256)", csg_uikit_grid_b_clamp_sidebar_w(1829.0f, 256.0f), 256.0f) ||
	    assert_f("clamp_sidebar(600)", csg_uikit_grid_b_clamp_sidebar_w(1829.0f, 600.0f), 456.0f) ||
	    assert_f("clamp_sidebar(100)", csg_uikit_grid_b_clamp_sidebar_w(1829.0f, 100.0f), 256.0f) ||
	    assert_f("clamp_aux(40%)", csg_uikit_grid_b_clamp_aux_w(1572.0f, 1572.0f * 0.40f), 628.8f) ||
	    assert_f("clamp_aux(100)", csg_uikit_grid_b_clamp_aux_w(1572.0f, 100.0f), 308.0f)) {
		return 1;
	}

	/* Mount into csg_vdom_t and verify zero heap allocations + zero idle patch bytes */
	ev_capture_t cap = {0, 0, 0};
	csg_vdom_t vdom;
	csg_vdom_init(&vdom, on_test_event, &cap);
	csg_vdom_begin_frame(&vdom);
	csg_vdom_mount_surface(&vdom, s);
	uint32_t patch_bytes = csg_vdom_commit(&vdom);
	if (patch_bytes == 0u || vdom.alloc_count != 0u) {
		fprintf(stderr, "FAIL mount: patch_bytes=%u allocs=%llu\n",
		        patch_bytes, (unsigned long long)vdom.alloc_count);
		return 1;
	}
	uint32_t idle_bytes = csg_vdom_idle_tick(&vdom);
	if (idle_bytes != 0u || vdom.alloc_count != 0u) {
		fprintf(stderr, "FAIL idle: idle_bytes=%u allocs=%llu\n",
		        idle_bytes, (unsigned long long)vdom.alloc_count);
		return 1;
	}

	/* Dispatch click events on Turbo (controls[81]) and Toggle Side Panel (controls[85]) */
	if (!csg_vdom_dispatch_event(&vdom, CSG_GRID_B_NODE_TURBO_PRESET_BTN, CSG_EV_CLICK, NULL, 0) ||
	    cap.count != 1 || cap.last_handler != CSG_GRID_B_EV_TURBO_PRESET_CLICK) {
		fprintf(stderr, "FAIL turbo event dispatch\n");
		return 1;
	}
	if (!csg_vdom_dispatch_event(&vdom, CSG_GRID_B_NODE_TOGGLE_SIDE_PANEL_BTN, CSG_EV_CLICK, NULL, 0) ||
	    cap.count != 2 || cap.last_handler != CSG_GRID_B_EV_TOGGLE_SIDE_PANEL) {
		fprintf(stderr, "FAIL toggle side panel event dispatch\n");
		return 1;
	}

	printf("PASS test_uikit_grid_b nodes=%zu tokens=%zu events=%zu checklist_rows=%zu patch_bytes=%u allocs=%llu\n",
	       s->node_count, s->token_count, s->event_count, n_ctrl + n_anch, patch_bytes,
	       (unsigned long long)vdom.alloc_count);
	return 0;
}
