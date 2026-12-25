#include "uikit/grid/csg_uikit_grid_a.h"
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
	const csg_uikit_surface_t *s = csg_uikit_grid_a_surface();
	if (!s || strcmp(s->name, "grid-a") != 0) {
		fprintf(stderr, "FAIL surface name\n");
		return 1;
	}
	if (s->node_count != 68u || s->node_count > CSG_VDOM_MAX_NODES ||
	    s->token_count < 30u || s->event_count != 16u) {
		fprintf(stderr, "FAIL counts: nodes=%zu tokens=%zu events=%zu\n",
		        s->node_count, s->token_count, s->event_count);
		return 1;
	}

	/* Verify shell container geometry grounded in parity/dom/geometry.json */
	const csg_uikit_node_t *shell = csg_uikit_grid_a_find_node(CSG_GRID_A_NODE_AGY_SHELL);
	const csg_uikit_node_t *sash  = csg_uikit_grid_a_find_node(CSG_GRID_A_NODE_SIDEBAR_SASH_HANDLE);
	const csg_uikit_node_t *sheet = csg_uikit_grid_a_find_node(CSG_GRID_A_NODE_MAIN_SHEET);
	const csg_uikit_node_t *body  = csg_uikit_grid_a_find_node(CSG_GRID_A_NODE_MAIN_CONTENT_BODY);
	const csg_uikit_node_t *aux   = csg_uikit_grid_a_find_node(CSG_GRID_A_NODE_AUX_PANE_CONTAINER);
	if (!shell || !sash || !sheet || !body || !aux) {
		fprintf(stderr, "FAIL missing core layout nodes\n");
		return 1;
	}
	if (assert_f("shell.w", shell->w, 1829.0f) ||
	    assert_f("shell.h", shell->h, 983.0f) ||
	    assert_f("sash.x", sash->x, 252.5f) ||
	    assert_f("sash.w", sash->w, 8.0f) ||
	    assert_f("sheet.x", sheet->x, 257.0f) ||
	    assert_f("sheet.w", sheet->w, 1572.0f) ||
	    assert_f("body.w", body->w, 1564.0f) ||
	    assert_f("body.h", body->h, 935.0f) ||
	    assert_f("aux.x", aux->x, 1829.0f) ||
	    assert_f("aux.w", aux->w, 628.8f)) {
		return 1;
	}

	/* Verify captured controls from parity/dom/controls.json */
	const csg_uikit_node_t *more_opt = csg_uikit_grid_a_find_node(CSG_GRID_A_NODE_CTRL_MORE_OPTIONS);
	const csg_uikit_node_t *msg_in   = csg_uikit_grid_a_find_node(CSG_GRID_A_NODE_CTRL_MESSAGE_INPUT);
	const csg_uikit_node_t *add_ctx  = csg_uikit_grid_a_find_node(CSG_GRID_A_NODE_CTRL_ADD_CONTEXT);
	if (!more_opt || !msg_in || !add_ctx) {
		fprintf(stderr, "FAIL missing captured control nodes\n");
		return 1;
	}
	if (assert_f("more_opt.x", more_opt->x, 232.0f) ||
	    assert_f("more_opt.y", more_opt->y, 209.0f) ||
	    assert_f("msg_in.w", msg_in->w, 758.0f) ||
	    assert_f("msg_in.h", msg_in->h, 40.0f) ||
	    assert_f("add_ctx.x", add_ctx->x, 676.0f) ||
	    assert_f("add_ctx.y", add_ctx->y, 930.0f)) {
		return 1;
	}

	/* Verify exact CSS layout tokens recycled from .agy-layout-vars & compiled_tailwind.css */
	const char *sbw  = csg_uikit_grid_a_find_token("--sidebar-width");
	const char *cgap = csg_uikit_grid_a_find_token("--card-gap");
	const char *crad = csg_uikit_grid_a_find_token("--card-radius");
	const char *mcw  = csg_uikit_grid_a_find_token("--max-conversation-width");
	if (!sbw || strcmp(sbw, "min(256px, max(0px, 100vw - 309px))") != 0 ||
	    !cgap || strcmp(cgap, "0.5rem") != 0 ||
	    !crad || strcmp(crad, "0.75rem") != 0 ||
	    !mcw || strcmp(mcw, "48rem") != 0) {
		fprintf(stderr, "FAIL layout token values\n");
		return 1;
	}

	/* Verify complete 568-row static-const checklist table */
	size_t cl_count = 0;
	const csg_grid_a_checklist_row_t *cl = csg_uikit_grid_a_checklist(&cl_count);
	if (!cl || cl_count != CSG_GRID_A_CHECKLIST_COUNT) {
		fprintf(stderr, "FAIL checklist count=%zu want=%u\n", cl_count, CSG_GRID_A_CHECKLIST_COUNT);
		return 1;
	}
	if (strcmp(cl[0].id, "shell-grid-a-0001") != 0 ||
	    strcmp(cl[cl_count - 1u].id, "shell-grid-a-0568") != 0) {
		fprintf(stderr, "FAIL checklist bounds: first=%s last=%s\n",
		        cl[0].id, cl[cl_count - 1u].id);
		return 1;
	}

	const csg_grid_a_checklist_row_t *backdrop = csg_uikit_grid_a_find_anchor("modal-backdrop");
	const csg_grid_a_checklist_row_t *greeting = csg_uikit_grid_a_find_anchor("home-greeting");
	const csg_grid_a_checklist_row_t *fcomp    = csg_uikit_grid_a_find_anchor("aux-pane-floating-composer");
	if (!backdrop || strcmp(backdrop->id, "shell-grid-a-0568") != 0 ||
	    !greeting || greeting->kind != CSG_GRID_A_ROW_LIVE_ANCHOR ||
	    !fcomp || strcmp(fcomp->id, "shell-grid-a-0055") != 0) {
		fprintf(stderr, "FAIL anchor lookup\n");
		return 1;
	}

	size_t reg_count = 0;
	const csg_grid_a_region_t *regs = csg_uikit_grid_a_regions(&reg_count);
	if (!regs || reg_count < 12u) {
		fprintf(stderr, "FAIL regions count=%zu\n", reg_count);
		return 1;
	}

	/* Verify tree parent links */
	for (size_t i = 0; i < s->node_count; i++) {
		uint16_t pid = s->nodes[i].parent_id;
		if (pid != 0 && csg_uikit_grid_a_find_node(pid) == NULL) {
			fprintf(stderr, "FAIL dangling parent_id=%u on node=%u\n", pid, s->nodes[i].id);
			return 1;
		}
	}

	/* Mount into csg_vdom_t and verify zero heap allocations and zero idle patch bytes */
	csg_vdom_t vdom;
	csg_vdom_init(&vdom, NULL, NULL);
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

	printf("PASS test_uikit_grid_a nodes=%zu tokens=%zu events=%zu regions=%zu checklist_rows=%zu patch_bytes=%u allocs=%llu\n",
	       s->node_count, s->token_count, s->event_count, reg_count, cl_count,
	       patch_bytes, (unsigned long long)vdom.alloc_count);
	return 0;
}
