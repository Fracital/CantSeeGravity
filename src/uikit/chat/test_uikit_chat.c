#include "csg_uikit_chat.h"
#include "web/csg_vdom.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define CHECK(cond)                                                          \
	do {                                                                 \
		if (!(cond)) {                                               \
			fprintf(stderr, "CHECK failed at %s:%d: %s\n",       \
			        __FILE__, __LINE__, #cond);                  \
			exit(1);                                             \
		}                                                            \
	} while (0)

static uint16_t g_last_handler = 0;

static void on_test_event(void *user, uint16_t node_id, uint16_t handler_id,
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
	CHECK(s->tokens != NULL && s->token_count == 25u);
	CHECK(s->events != NULL && s->event_count > 0u);

	/* Verify every node stays within VDOM field limits and valid parent order */
	for (size_t i = 0; i < s->node_count; i++) {
		const csg_uikit_node_t *n = &s->nodes[i];
		CHECK(n->id != 0);
		CHECK(n->tag != NULL && strlen(n->tag) < CSG_VDOM_TAG_MAX);
		if (n->classes) CHECK(strlen(n->classes) < CSG_VDOM_VAL_MAX);
		if (n->dom_id)  CHECK(strlen(n->dom_id) < CSG_VDOM_VAL_MAX);
		if (n->text)    CHECK(strlen(n->text) < CSG_VDOM_TEXT_MAX);
		if (n->parent_id != 0) {
			bool found_parent = false;
			for (size_t j = 0; j < i; j++) {
				if (s->nodes[j].id == n->parent_id) {
					found_parent = true;
					break;
				}
			}
			CHECK(found_parent);
		}
	}

	/* Mount into real csg_vdom_t via csg_vdom_mount_surface() */
	csg_vdom_t v;
	csg_vdom_init(&v, on_test_event, NULL);
	csg_vdom_begin_frame(&v);
	csg_vdom_mount_surface(&v, s);
	uint32_t patch_len = csg_vdom_commit(&v);
	CHECK(patch_len > 0);
	CHECK(v.alloc_count == 0);
	CHECK(csg_vdom_front(&v)->count == s->node_count);

	/* Zero-alloc idle invariant: 100 idle ticks produce 0 bytes and 0 allocs */
	for (int t = 0; t < 100; t++) {
		CHECK(csg_vdom_idle_tick(&v) == 0);
	}
	CHECK(v.alloc_count == 0);
	CHECK(v.idle_ticks == 100);
}

int main(void) {
	const csg_uikit_surface_t *conv  = csg_uikit_chat_conversation_surface();
	const csg_uikit_surface_t *diff  = csg_uikit_chat_turn_diff_surface();
	const csg_uikit_surface_t *files = csg_uikit_chat_files_surface();
	const csg_uikit_surface_t *empty = csg_uikit_chat_empty_surface();

	CHECK(csg_uikit_chat_surface() == conv);
	verify_surface(conv);
	verify_surface(diff);
	verify_surface(files);
	verify_surface(empty);

	/* Verify event routing on Copy Code button (id=117 -> CSG_CHAT_EV_COPY_CODE) */
	csg_vdom_t v;
	csg_vdom_init(&v, on_test_event, NULL);
	csg_vdom_begin_frame(&v);
	csg_vdom_mount_surface(&v, conv);
	(void)csg_vdom_commit(&v);
	g_last_handler = 0;
	CHECK(csg_vdom_dispatch_event(&v, 117, CSG_EV_CLICK, "", 0));
	CHECK(g_last_handler == CSG_CHAT_EV_COPY_CODE);

	printf("csg_test_uikit_chat PASS: conv=%zu diff=%zu files=%zu empty=%zu tokens=%zu events=%zu allocs=0\n",
	       conv->node_count, diff->node_count, files->node_count, empty->node_count,
	       conv->token_count, conv->event_count);
	return 0;
}
