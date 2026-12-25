#include "uikit/grid/csg_uikit_grid.h"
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

int main(void) {
	const csg_uikit_surface_t *s = csg_uikit_grid_surface();
	if (!s || strcmp(s->name, "grid") != 0) {
		fprintf(stderr, "FAIL surface name\n");
		return 1;
	}
	if (s->node_count != 37u || s->token_count != 20u || s->event_count != 10u) {
		fprintf(stderr, "FAIL counts: nodes=%zu tokens=%zu events=%zu\n",
		        s->node_count, s->token_count, s->event_count);
		return 1;
	}

	/* Verify exact captured rects from parity/dom/geometry.json */
	const csg_uikit_node_t *sash = csg_uikit_grid_find_node(CSG_GRID_NODE_SIDEBAR_SASH);
	if (!sash || assert_f("sash.x", sash->x, 252.5f) ||
	    assert_f("sash.w", sash->w, 8.0f) || assert_f("sash.h", sash->h, 983.0f)) {
		return 1;
	}
	const csg_uikit_node_t *aux_split = csg_uikit_grid_find_node(CSG_GRID_NODE_AUX_PANE_SPLIT);
	if (!aux_split || assert_f("aux_split.x", aux_split->x, 257.0f) ||
	    assert_f("aux_split.w", aux_split->w, 1572.0f) || assert_f("aux_split.h", aux_split->h, 983.0f)) {
		return 1;
	}
	const csg_uikit_node_t *sheet = csg_uikit_grid_find_node(CSG_GRID_NODE_MAIN_SHEET);
	if (!sheet || assert_f("sheet.x", sheet->x, 257.0f) ||
	    assert_f("sheet.w", sheet->w, 1572.0f) || assert_f("sheet.h", sheet->h, 983.0f)) {
		return 1;
	}
	const csg_uikit_node_t *list = csg_uikit_grid_find_node(CSG_GRID_NODE_CONV_LIST_SIDEBAR);
	if (!list || assert_f("list.y", list->y, 169.0f) ||
	    assert_f("list.w", list->w, 256.0f) || assert_f("list.h", list->h, 753.0f)) {
		return 1;
	}

	/* Verify recycled .agy-layout-vars tokens */
	const char *sbw = csg_uikit_grid_find_token("--sidebar-width");
	const char *aux = csg_uikit_grid_find_token("--aux-pane-width");
	if (!sbw || strcmp(sbw, "min(256px, max(0px, 100vw - 309px))") != 0 ||
	    !aux || strcmp(aux, "0px") != 0) {
		fprintf(stderr, "FAIL layout tokens\n");
		return 1;
	}

	/* Verify 12 agy-multimonitor IPC channels */
	if (csg_uikit_grid_multimonitor_channel_count() != 12u) {
		fprintf(stderr, "FAIL multimonitor channel count\n");
		return 1;
	}

	/* Verify runtime state-driven tree (starts empty, zero hardcoded rows) */
	csg_grid_tree_state_t tree;
	csg_grid_tree_init(&tree);
	if (tree.count != 0u || tree.selected_index != -1) {
		fprintf(stderr, "FAIL empty init\n");
		return 1;
	}
	if (csg_grid_tree_push_row(&tree, "proj-1", "Workspace", CSG_GRID_ROW_PROJECT,
	                           CSG_GRID_SECTION_PINNED, CSG_GRID_ROW_STATUS_IDLE) != 0 ||
	    csg_grid_tree_push_row(&tree, "conv-1", "Thread", CSG_GRID_ROW_CONVERSATION,
	                           CSG_GRID_SECTION_UNREAD, CSG_GRID_ROW_STATUS_UNREAD) != 0) {
		fprintf(stderr, "FAIL push row\n");
		return 1;
	}
	if (tree.count != 2u || csg_grid_tree_select(&tree, "conv-1") != 1) {
		fprintf(stderr, "FAIL select row\n");
		return 1;
	}

	/* Verify layout math */
	if (assert_f("sidebar_default", csg_grid_clamp_sidebar_w(1829.0f, 256.0f, 0), 256.0f) ||
	    assert_f("sidebar_max", csg_grid_clamp_sidebar_w(1829.0f, 600.0f, 0), 456.0f) ||
	    assert_f("sidebar_narrow", csg_grid_clamp_sidebar_w(500.0f, 256.0f, 0), 191.0f) ||
	    assert_f("sidebar_collapsed", csg_grid_clamp_sidebar_w(1829.0f, 256.0f, 1), 0.0f) ||
	    assert_f("tiling_h_min", csg_grid_clamp_tiling_pct(1572.0f, 0, 1.0f), 5.0f) ||
	    assert_f("tiling_v_min", csg_grid_clamp_tiling_pct(400.0f, 1, 10.0f), 20.0f)) {
		return 1;
	}

	size_t v_start = 0, v_end = 0;
	csg_grid_virtual_range(0.0f, 753.0f, 0u, &v_start, &v_end);
	if (v_start != 0u || v_end != 0u) {
		fprintf(stderr, "FAIL empty virtual range\n");
		return 1;
	}

	/* Verify multimonitor layout rotation cycle across all 4 modes at 1829x983 */
	csg_grid_layout_mode_t mode = CSG_GRID_LAYOUT_SINGLE;
	csg_grid_layout_rects_t lr;
	csg_grid_compute_layout_rects(1829.0f, 983.0f, 256.0f, mode, 50.0f, &lr);
	if (assert_f("rot0.pw", lr.primary_w, 1572.0f) || assert_f("rot0.aw", lr.aux_w, 0.0f)) {
		return 1;
	}
	mode = csg_grid_rotate_layout(mode);
	csg_grid_compute_layout_rects(1829.0f, 983.0f, 256.0f, mode, 50.0f, &lr);
	if (mode != CSG_GRID_LAYOUT_SPLIT_H || assert_f("rot1.pw", lr.primary_w, 784.0f) ||
	    assert_f("rot1.sw", lr.secondary_w, 784.0f)) {
		return 1;
	}
	mode = csg_grid_rotate_layout(mode);
	csg_grid_compute_layout_rects(1829.0f, 983.0f, 256.0f, mode, 50.0f, &lr);
	if (mode != CSG_GRID_LAYOUT_SPLIT_V || assert_f("rot2.ph", lr.primary_h, 489.5f) ||
	    assert_f("rot2.sh", lr.secondary_h, 489.5f)) {
		return 1;
	}
	mode = csg_grid_rotate_layout(mode);
	csg_grid_compute_layout_rects(1829.0f, 983.0f, 256.0f, mode, 50.0f, &lr);
	if (mode != CSG_GRID_LAYOUT_AUX_DOCKED || assert_f("rot3.pw", lr.primary_w, 1152.0f) ||
	    assert_f("rot3.aw", lr.aux_w, 420.0f)) {
		return 1;
	}
	if (csg_grid_rotate_layout(mode) != CSG_GRID_LAYOUT_SINGLE) {
		fprintf(stderr, "FAIL rotation wrap\n");
		return 1;
	}

	/* Verify verbatim hubZoom.js + ipcHandlers.js math (step=0.5, factor=1.2^level, 25%..500%) */
	float z0 = csg_grid_zoom_step(0.0f, 0);
	float z1 = csg_grid_zoom_step(z0, +1);
	float z2 = csg_grid_zoom_step(z1, +1);
	float zm = csg_grid_zoom_step(z0, -1);
	if (assert_f("zoom.reset", z0, 0.0f) ||
	    assert_f("zoom.step1", z1, 0.5f) ||
	    assert_f("zoom.step2", z2, 1.0f) ||
	    assert_f("zoom.factor1", csg_grid_zoom_factor(z2), 1.2f) ||
	    assert_f("zoom.stepm", zm, -0.5f) ||
	    assert_f("zoom.min", csg_grid_zoom_factor(csg_grid_zoom_step(-20.0f, -1)), 0.25f) ||
	    assert_f("zoom.max", csg_grid_zoom_factor(csg_grid_zoom_step(20.0f, +1)), 5.0f)) {
		return 1;
	}

	/* Verify every node parent_id exists earlier in the tree */
	for (size_t i = 0; i < s->node_count; i++) {
		uint16_t pid = s->nodes[i].parent_id;
		if (pid != 0u && csg_uikit_grid_find_node(pid) == NULL) {
			fprintf(stderr, "FAIL dangling parent_id=%u on node=%u\n", pid, s->nodes[i].id);
			return 1;
		}
	}

	/* Mount empty-state surface into csg_vdom_t and measure deltas */
	csg_vdom_t vdom;
	csg_vdom_init(&vdom, NULL, NULL);
	csg_vdom_begin_frame(&vdom);
	csg_vdom_mount_surface(&vdom, s);
	uint32_t mount_bytes = csg_vdom_commit(&vdom);
	uint32_t mount_ops   = vdom.patch_op_count;
	if (mount_bytes == 0u || vdom.alloc_count != 0u) {
		fprintf(stderr, "FAIL mount: patch_bytes=%u allocs=%llu\n",
		        mount_bytes, (unsigned long long)vdom.alloc_count);
		return 1;
	}
	uint32_t idle_bytes = csg_vdom_idle_tick(&vdom);
	if (idle_bytes != 0u || vdom.alloc_count != 0u) {
		fprintf(stderr, "FAIL idle: idle_bytes=%u allocs=%llu\n",
		        idle_bytes, (unsigned long long)vdom.alloc_count);
		return 1;
	}

	/* Row insert delta from live state */
	csg_vdom_begin_frame(&vdom);
	csg_vdom_mount_surface(&vdom, s);
	csg_vdom_elem(&vdom, 38u, CSG_GRID_NODE_CONV_LIST_SIDEBAR, "div");
	csg_vdom_attr(&vdom, 38u, "data-sidebar-row-id", tree.rows[1].id);
	csg_vdom_text(&vdom, 38u, tree.rows[1].title);
	uint32_t insert_bytes = csg_vdom_commit(&vdom);
	uint32_t insert_ops   = vdom.patch_op_count;
	if (insert_bytes == 0u || vdom.alloc_count != 0u) {
		fprintf(stderr, "FAIL insert delta\n");
		return 1;
	}

	/* Selection delta */
	csg_vdom_begin_frame(&vdom);
	csg_vdom_mount_surface(&vdom, s);
	csg_vdom_elem(&vdom, 38u, CSG_GRID_NODE_CONV_LIST_SIDEBAR, "div");
	csg_vdom_attr(&vdom, 38u, "data-sidebar-row-id", tree.rows[1].id);
	csg_vdom_attr(&vdom, 38u, "data-selected", "true");
	csg_vdom_text(&vdom, 38u, tree.rows[1].title);
	uint32_t select_bytes = csg_vdom_commit(&vdom);
	uint32_t select_ops   = vdom.patch_op_count;
	if (select_bytes == 0u || vdom.alloc_count != 0u) {
		fprintf(stderr, "FAIL select delta\n");
		return 1;
	}

	/* Scroll delta */
	csg_vdom_begin_frame(&vdom);
	csg_vdom_mount_surface(&vdom, s);
	csg_vdom_elem(&vdom, 38u, CSG_GRID_NODE_CONV_LIST_SIDEBAR, "div");
	csg_vdom_attr(&vdom, 38u, "data-sidebar-row-id", tree.rows[1].id);
	csg_vdom_attr(&vdom, 38u, "data-selected", "true");
	csg_vdom_style(&vdom, 38u, "transform", "translateY(-33px)");
	csg_vdom_text(&vdom, 38u, tree.rows[1].title);
	uint32_t scroll_bytes = csg_vdom_commit(&vdom);
	uint32_t scroll_ops   = vdom.patch_op_count;
	if (scroll_bytes == 0u || vdom.alloc_count != 0u) {
		fprintf(stderr, "FAIL scroll delta\n");
		return 1;
	}

	printf("PASS test_uikit_grid nodes=%zu tokens=%zu events=%zu ipc=%zu "
	       "mount=%uB(%uops) insert=%uB(%uops) select=%uB(%uops) scroll=%uB(%uops) "
	       "idle=%uB allocs=%llu\n",
	       s->node_count, s->token_count, s->event_count,
	       csg_uikit_grid_multimonitor_channel_count(),
	       mount_bytes, mount_ops,
	       insert_bytes, insert_ops,
	       select_bytes, select_ops,
	       scroll_bytes, scroll_ops,
	       idle_bytes,
	       (unsigned long long)vdom.alloc_count);
	return 0;
}
