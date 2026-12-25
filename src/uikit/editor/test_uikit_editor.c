#include "csg_uikit_editor.h"
#include "web/csg_vdom.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define CHECK(cond) do { \
	if (!(cond)) { \
		fprintf(stderr, "FAIL %s:%d: %s\n", __FILE__, __LINE__, #cond); \
		exit(1); \
	} \
} while (0)

static uint16_t g_last_handler = 0;

static void on_editor_event(void *user, uint16_t node_id, uint16_t handler_id,
                            csg_dom_event_type_t type, const char *payload, size_t len) {
	(void)user;
	(void)node_id;
	(void)type;
	(void)payload;
	(void)len;
	g_last_handler = handler_id;
}

static void verify_surface(const csg_uikit_surface_t *s) {
	CHECK(s != NULL);
	CHECK(s->name != NULL);
	CHECK(s->nodes != NULL && s->node_count > 0 && s->node_count <= CSG_VDOM_MAX_NODES);
	CHECK(s->tokens != NULL && s->token_count == 34u);
	CHECK(s->events != NULL && s->event_count == 18u);

	/* Validate every node fits VDOM fixed buffers and references an earlier parent */
	for (size_t i = 0; i < s->node_count; i++) {
		const csg_uikit_node_t *n = &s->nodes[i];
		CHECK(n->id != 0);
		CHECK(n->tag != NULL && strlen(n->tag) < CSG_VDOM_TAG_MAX);
		if (n->classes) CHECK(strlen(n->classes) < CSG_VDOM_VAL_MAX);
		if (n->dom_id)  CHECK(strlen(n->dom_id) < CSG_VDOM_VAL_MAX);
		if (n->text)    CHECK(strlen(n->text) < CSG_VDOM_TEXT_MAX);
		if (n->parent_id != 0) {
			bool found = false;
			for (size_t j = 0; j < i; j++) {
				if (s->nodes[j].id == n->parent_id) {
					found = true;
					break;
				}
			}
			CHECK(found);
		}
	}

	/* Mount into csg_vdom_t via csg_vdom_mount_surface() */
	csg_vdom_t v;
	csg_vdom_init(&v, on_editor_event, NULL);
	csg_vdom_begin_frame(&v);
	csg_vdom_mount_surface(&v, s);
	uint32_t patch_len = csg_vdom_commit(&v);
	CHECK(patch_len > 0);
	CHECK(v.alloc_count == 0);
	CHECK(csg_vdom_front(&v)->count == s->node_count);

	/* Zero-alloc idle invariant */
	for (int t = 0; t < 100; t++) {
		CHECK(csg_vdom_idle_tick(&v) == 0);
	}
	CHECK(v.alloc_count == 0);
	CHECK(v.idle_ticks == 100);
}

int main(void) {
	const csg_uikit_surface_t *diff   = csg_uikit_editor_diff_surface();
	const csg_uikit_surface_t *code   = csg_uikit_editor_code_surface();
	const csg_uikit_surface_t *tree   = csg_uikit_editor_file_tree_surface();
	const csg_uikit_surface_t *in_dif = csg_uikit_editor_inline_diff_surface();

	CHECK(csg_uikit_editor_surface() == diff);
	verify_surface(diff);
	verify_surface(code);
	verify_surface(tree);
	verify_surface(in_dif);

	/* Verify event routing: Split toggle (510), Whitespace (511), Word Wrap (512), Expand Context (523), Copy (521) */
	csg_vdom_t v;
	csg_vdom_init(&v, on_editor_event, NULL);
	csg_vdom_begin_frame(&v);
	csg_vdom_mount_surface(&v, diff);
	(void)csg_vdom_commit(&v);

	g_last_handler = 0;
	CHECK(csg_vdom_dispatch_event(&v, 510, CSG_EV_CLICK, "", 0));
	CHECK(g_last_handler == CSG_EDITOR_EV_TOGGLE_SPLIT);

	g_last_handler = 0;
	CHECK(csg_vdom_dispatch_event(&v, 511, CSG_EV_CLICK, "", 0));
	CHECK(g_last_handler == CSG_EDITOR_EV_TOGGLE_WHITESPACE);

	g_last_handler = 0;
	CHECK(csg_vdom_dispatch_event(&v, 523, CSG_EV_CLICK, "", 0));
	CHECK(g_last_handler == CSG_EDITOR_EV_EXPAND_CONTEXT_ALL);

	/* Verify input event on file tree filter (702) */
	csg_vdom_begin_frame(&v);
	csg_vdom_mount_surface(&v, tree);
	(void)csg_vdom_commit(&v);
	g_last_handler = 0;
	CHECK(csg_vdom_dispatch_event(&v, 702, CSG_EV_INPUT, "uikit", 5));
	CHECK(g_last_handler == CSG_EDITOR_EV_FILTER_TREE);

	printf("csg_test_uikit_editor PASS: diff=%zu code=%zu tree=%zu inline_diff=%zu tokens=%zu events=%zu allocs=0\n",
	       diff->node_count, code->node_count, tree->node_count, in_dif->node_count,
	       diff->token_count, diff->event_count);
	return 0;
}
