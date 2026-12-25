#undef NDEBUG

#include "uikit/header/csg_uikit_header.h"
#include "uikit/shell/csg_uikit_shell.h"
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
	const csg_uikit_surface_t *s = csg_uikit_header_surface();
	const csg_uikit_surface_t *shell = csg_uikit_shell_surface();
	if (!s || strcmp(s->name, "header") != 0) {
		fprintf(stderr, "FAIL surface name\n");
		return 1;
	}
	if (s->node_count != 36u || s->token_count != 41u || s->event_count != 16u) {
		fprintf(stderr, "FAIL counts: nodes=%zu tokens=%zu events=%zu\n",
		        s->node_count, s->token_count, s->event_count);
		return 1;
	}

	/* Verify shared 41-token parity with ui-shell */
	if (!shell || shell->token_count != s->token_count) {
		fprintf(stderr, "FAIL shell token count mismatch\n");
		return 1;
	}
	for (size_t i = 0; i < shell->token_count; i++) {
		const char *v = csg_uikit_header_find_token(shell->tokens[i].css_var);
		if (!v || strcmp(v, shell->tokens[i].value) != 0) {
			fprintf(stderr, "FAIL token mismatch on %s\n", shell->tokens[i].css_var);
			return 1;
		}
	}

	/* Verify top tab strip (Row 1, y=0..36) and header right group (Row 2, y=42) never collide */
	const csg_uikit_node_t *tabstrip = csg_uikit_header_find_node(CSG_HEADER_NODE_TABSTRIP_BAR);
	const csg_uikit_node_t *win_min  = csg_uikit_header_find_node(CSG_HEADER_NODE_WIN_MINIMIZE);
	const csg_uikit_node_t *brand_dd = csg_uikit_header_find_node(CSG_HEADER_NODE_BRAND_DROPDOWN);
	const csg_uikit_node_t *nav_back = csg_uikit_header_find_node(CSG_HEADER_NODE_BTN_NAV_BACK);
	const csg_uikit_node_t *nav_fwd  = csg_uikit_header_find_node(CSG_HEADER_NODE_BTN_NAV_FORWARD);
	const csg_uikit_node_t *more_btn = csg_uikit_header_find_node(CSG_HEADER_NODE_BTN_MORE_ACTIONS);
	const csg_uikit_node_t *hotbox   = csg_uikit_header_find_node(CSG_HEADER_NODE_BTN_HOTBOX);
	const csg_uikit_node_t *history  = csg_uikit_header_find_node(CSG_HEADER_NODE_BTN_HISTORY);
	const csg_uikit_node_t *aux_btn  = csg_uikit_header_find_node(CSG_HEADER_NODE_BTN_AUX_TOGGLE);
	const csg_uikit_node_t *menu_pop = csg_uikit_header_find_node(CSG_HEADER_NODE_MORE_MENU_POPUP);
	const csg_uikit_node_t *menu_plg = csg_uikit_header_find_node(CSG_HEADER_NODE_MORE_MENU_PLUGINS);

	if (!tabstrip || !win_min || !brand_dd || !nav_back || !nav_fwd ||
	    !more_btn || !hotbox || !history || !aux_btn || !menu_pop || !menu_plg) {
		fprintf(stderr, "FAIL missing required header nodes\n");
		return 1;
	}
	if (assert_f("tabstrip.w", tabstrip->w, 1829.0f) ||
	    assert_f("tabstrip.h", tabstrip->h, 36.0f) ||
	    assert_f("win_min.y", win_min->y, 6.0f) ||
	    assert_f("more_btn.x", more_btn->x, 1697.0f) ||
	    assert_f("more_btn.y", more_btn->y, 42.0f) ||
	    assert_f("hotbox.x", hotbox->x, 1729.0f) ||
	    assert_f("hotbox.y", hotbox->y, 42.0f) ||
	    assert_f("history.x", history->x, 1761.0f) ||
	    assert_f("history.y", history->y, 42.0f) ||
	    assert_f("aux_btn.x", aux_btn->x, 1793.0f) ||
	    assert_f("aux_btn.y", aux_btn->y, 42.0f) ||
	    assert_f("menu_pop.x", menu_pop->x, 1577.0f) ||
	    assert_f("menu_pop.y", menu_pop->y, 38.0f) ||
	    assert_f("menu_pop.w", menu_pop->w, 180.0f) ||
	    assert_f("menu_pop.h", menu_pop->h, 37.0f) ||
	    assert_f("menu_plg.x", menu_plg->x, 1582.0f) ||
	    assert_f("menu_plg.y", menu_plg->y, 43.0f) ||
	    assert_f("menu_plg.w", menu_plg->w, 170.0f) ||
	    assert_f("menu_plg.h", menu_plg->h, 27.0f)) {
		return 1;
	}

	/* Verify tree parent ordering */
	for (size_t i = 0; i < s->node_count; i++) {
		uint16_t pid = s->nodes[i].parent_id;
		if (pid != 0) {
			int found = 0;
			for (size_t j = 0; j < i; j++) {
				if (s->nodes[j].id == pid) {
					found = 1;
					break;
				}
			}
			if (!found) {
				fprintf(stderr, "FAIL parent_id=%u not earlier than node=%u\n", pid, s->nodes[i].id);
				return 1;
			}
		}
	}

	/* Verify zero hardcoded default tabs (strictly runtime-driven) */
	size_t tab_count = 99u;
	const csg_header_tab_t *tabs = csg_uikit_header_default_tabs(&tab_count);
	if (!tabs || tab_count != 0u) {
		fprintf(stderr, "FAIL default tabs count=%zu want 0\n", tab_count);
		return 1;
	}

	/* Verify all 43 checklist anchors */
	size_t anchor_count = 0;
	const csg_header_anchor_t *anchors = csg_uikit_header_anchors(&anchor_count);
	if (!anchors || anchor_count != 43u) {
		fprintf(stderr, "FAIL anchor count=%zu want 43\n", anchor_count);
		return 1;
	}

	/* Mount into csg_vdom_t and verify zero heap allocations + zero idle patch bytes */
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

	printf("PASS test_uikit_header nodes=%zu tabs=%zu anchors=%zu tokens=%zu events=%zu patch_bytes=%u allocs=%llu\n",
	       s->node_count, tab_count, anchor_count, s->token_count, s->event_count,
	       patch_bytes, (unsigned long long)vdom.alloc_count);
	return 0;
}
