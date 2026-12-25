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
	const csg_uikit_surface_t *s = csg_uikit_shell_surface();
	if (!s || strcmp(s->name, "shell") != 0) {
		fprintf(stderr, "FAIL surface name\n");
		return 1;
	}
	if (s->node_count != 35u || s->token_count != 41u || s->event_count != 10u) {
		fprintf(stderr, "FAIL counts: nodes=%zu tokens=%zu events=%zu\n",
		        s->node_count, s->token_count, s->event_count);
		return 1;
	}

	/* Verify welcome greeting node matches parity/dom/geometry.json[791] */
	const csg_uikit_node_t *title = csg_uikit_shell_find_node(CSG_SHELL_NODE_HOME_GREETING_TITLE);
	if (!title || strcmp(title->tag, "h1") != 0 ||
	    strcmp(title->text, "Welcome back, Darcy. Where should we pick up?") != 0) {
		fprintf(stderr, "FAIL greeting title text or tag\n");
		return 1;
	}
	if (assert_f("greeting.x", title->x, 835.1f) ||
	    assert_f("greeting.y", title->y, 448.5f) ||
	    assert_f("greeting.w", title->w, 407.9f) ||
	    assert_f("greeting.h", title->h, 32.0f)) {
		return 1;
	}

	/* Verify watermark SVG node matches parity/dom/geometry.json[789] */
	const csg_uikit_node_t *mark = csg_uikit_shell_find_node(CSG_SHELL_NODE_HOME_GREETING_MARK);
	if (!mark || assert_f("mark.x", mark->x, 983.0f) ||
	    assert_f("mark.y", mark->y, 312.5f) ||
	    assert_f("mark.w", mark->w, 112.0f) ||
	    assert_f("mark.h", mark->h, 112.0f)) {
		return 1;
	}

	/* Verify tokens match parity/css/custom_properties.json */
	const char *bg = csg_uikit_shell_find_token("--background");
	const char *sb = csg_uikit_shell_find_token("--sidebar");
	const char *fg = csg_uikit_shell_find_token("--foreground");
	if (!bg || strcmp(bg, "#070708") != 0 ||
	    !sb || strcmp(sb, "#111114") != 0 ||
	    !fg || strcmp(fg, "#FFFFFF") != 0) {
		fprintf(stderr, "FAIL token values\n");
		return 1;
	}

	/* Verify every node parent_id exists earlier in the tree */
	for (size_t i = 0; i < s->node_count; i++) {
		uint16_t pid = s->nodes[i].parent_id;
		if (pid != 0 && csg_uikit_shell_find_node(pid) == NULL) {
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

	printf("PASS test_uikit_shell nodes=%zu tokens=%zu events=%zu patch_bytes=%u allocs=%llu\n",
	       s->node_count, s->token_count, s->event_count, patch_bytes,
	       (unsigned long long)vdom.alloc_count);
	return 0;
}
