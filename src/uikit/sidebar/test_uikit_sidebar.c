#undef NDEBUG

#include "uikit/sidebar/csg_uikit_sidebar.h"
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

static int assert_rect(const char *name, uint16_t id, float x, float y, float w, float h) {
	const csg_uikit_node_t *n = csg_uikit_sidebar_find_node(id);
	if (!n) {
		fprintf(stderr, "FAIL missing node %s (id=%u)\n", name, id);
		return 1;
	}
	return assert_f(name, n->x, x) ||
	       assert_f(name, n->y, y) ||
	       assert_f(name, n->w, w) ||
	       assert_f(name, n->h, h);
}

int main(void) {
	const csg_uikit_surface_t *s = csg_uikit_sidebar_surface();
	if (!s || strcmp(s->name, "sidebar") != 0) {
		fprintf(stderr, "FAIL surface name\n");
		return 1;
	}
	if (s->node_count != 101u || s->token_count != 41u || s->event_count != 30u) {
		fprintf(stderr, "FAIL counts: nodes=%zu tokens=%zu events=%zu\n",
		        s->node_count, s->token_count, s->event_count);
		return 1;
	}

	/* Verify rendered 1829x983 rects matching web/ui/sidebar/index.html 1:1 */
	if (assert_rect("sidebar-pane", CSG_SIDEBAR_NODE_PANE, 0.0f, 0.0f, 256.0f, 983.0f) ||
	    assert_rect("sidebar-toggle", CSG_SIDEBAR_NODE_TOGGLE, 196.5f, 7.75f, 24.5f, 24.5f) ||
	    assert_rect("sidebar-navigation-items", CSG_SIDEBAR_NODE_NAV_ITEMS, 7.0f, 40.0f, 242.0f, 100.0f) ||
	    assert_rect("customize-sidebar-button", CSG_SIDEBAR_NODE_CUSTOMIZE_BTN, 223.5f, 179.25f, 17.5f, 17.5f) ||
	    assert_rect("sidebar-add-project-button", CSG_SIDEBAR_NODE_ADD_PROJECT_BTN, 202.5f, 179.25f, 17.5f, 17.5f) ||
	    assert_rect("projects-section-header", CSG_SIDEBAR_NODE_PROJECTS_HEADER, 7.0f, 174.0f, 242.0f, 26.0f) ||
	    assert_rect("conversations-add-button", CSG_SIDEBAR_NODE_CONVERSATIONS_ADD_BTN, 223.5f, 243.75f, 17.5f, 17.5f) ||
	    assert_rect("agy-sidebar-profile-bar", CSG_SIDEBAR_NODE_PROFILE_BAR, 7.0f, 940.0f, 214.0f, 36.0f) ||
	    assert_rect("settings-button", CSG_SIDEBAR_NODE_BTN_SETTINGS, 224.5f, 945.75f, 24.5f, 24.5f) ||
	    assert_rect("sidebar-sash", CSG_SIDEBAR_NODE_SASH, 252.5f, 0.0f, 8.0f, 983.0f) ||
	    assert_rect("toggle-aux-sidebar", CSG_SIDEBAR_NODE_AUX_TOGGLE, 1797.5f, 7.25f, 24.5f, 24.5f)) {
		return 1;
	}

	/* Verify tokens match parity/css/custom_properties.json and @ui-shell */
	const char *sb = csg_uikit_sidebar_find_token("--sidebar");
	const char *sw = csg_uikit_sidebar_find_token("--sidebar-width");
	const char *pr = csg_uikit_sidebar_find_token("--primary");
	if (!sb || strcmp(sb, "#111114") != 0 ||
	    !sw || strcmp(sw, "min(256px, max(0px, 100vw - 309px))") != 0 ||
	    !pr || strcmp(pr, "#2F71E3") != 0) {
		fprintf(stderr, "FAIL token values\n");
		return 1;
	}

	/* Verify zero hardcoded projects or rows (all driven from real runtime state) */
	size_t project_count = 99u;
	const csg_sidebar_project_t *projects = csg_uikit_sidebar_projects(&project_count);
	if (projects != NULL || project_count != 0u) {
		fprintf(stderr, "FAIL expected zero hardcoded projects, got count=%zu\n", project_count);
		return 1;
	}

	size_t row_count = 99u;
	const csg_sidebar_row_t *rows = csg_uikit_sidebar_rows(&row_count);
	if (rows != NULL || row_count != 0u) {
		fprintf(stderr, "FAIL expected zero hardcoded rows, got count=%zu\n", row_count);
		return 1;
	}

	size_t parity_count = 0;
	const csg_sidebar_parity_row_t *prows = csg_uikit_sidebar_parity_rows(&parity_count);
	if (!prows || parity_count != 62u ||
	    strcmp(prows[0].checklist_id, "shell-sidebar-0001") != 0 ||
	    strcmp(prows[61].checklist_id, "shell-sidebar-0062") != 0) {
		fprintf(stderr, "FAIL parity rows count=%zu\n", parity_count);
		return 1;
	}

	/* Verify every node parent_id exists earlier in the tree */
	for (size_t i = 0; i < s->node_count; i++) {
		uint16_t pid = s->nodes[i].parent_id;
		if (pid != 0 && csg_uikit_sidebar_find_node(pid) == NULL) {
			fprintf(stderr, "FAIL dangling parent_id=%u on node=%u\n", pid, s->nodes[i].id);
			return 1;
		}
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

	printf("PASS test_uikit_sidebar nodes=%zu tokens=%zu events=%zu projects=%zu rows=%zu parity=%zu patch_bytes=%u allocs=%llu\n",
	       s->node_count, s->token_count, s->event_count, project_count, row_count, parity_count, patch_bytes,
	       (unsigned long long)vdom.alloc_count);
	return 0;
}
