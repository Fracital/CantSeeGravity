#include "csg_uikit_ctx_chat.h"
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

static void verify_items(const csg_ctx_chat_item_t *items, size_t count, size_t *out_fired) {
	CHECK(items != NULL && count > 0);
	for (size_t i = 0; i < count; i++) {
		const csg_ctx_chat_item_t *it = &items[i];
		CHECK(it->id != NULL && it->id[0] != '\0');
		CHECK(it->ref_anchor != NULL && it->ref_anchor[0] != '\0');
		if (it->kind == CSG_CTX_ITEM_SEPARATOR) {
			CHECK(it->event_id == 0);
		} else if (it->kind == CSG_CTX_ITEM_LABEL) {
			CHECK(it->label != NULL && it->label[0] != '\0');
			CHECK(it->event_id == 0);
		} else if (it->kind == CSG_CTX_ITEM_SUBMENU) {
			CHECK(it->label != NULL && it->label[0] != '\0');
			CHECK(it->submenu_items != NULL && it->submenu_count > 0);
			verify_items(it->submenu_items, it->submenu_count, out_fired);
		} else {
			CHECK(it->label != NULL && it->label[0] != '\0');
			CHECK(it->action != NULL && it->action[0] != '\0');
			CHECK(it->event_id >= CSG_CTX_CHAT_EV_FIRST && it->event_id <= CSG_CTX_CHAT_EV_LAST);
			csg_ctx_chat_dispatch_result_t res;
			CHECK(csg_ctx_chat_dispatch(it->event_id, &res));
			CHECK(res.handled);
			CHECK(res.event_id == it->event_id);
			CHECK(res.action != NULL && strcmp(res.action, it->action) == 0);
			(*out_fired)++;
		}
	}
}

int main(void) {
	const csg_uikit_surface_t *s = csg_uikit_ctx_chat_surface();
	CHECK(s != NULL);
	CHECK(strcmp(s->name, "ctx-chat") == 0);
	CHECK(s->nodes != NULL && s->node_count > 0 && s->node_count <= CSG_VDOM_MAX_NODES);
	CHECK(s->tokens != NULL && s->token_count == 25u);
	CHECK(s->events != NULL && s->event_count == 97u);

	/* Validate VDOM node field bounds and parent topological ordering */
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

	/* Mount into real csg_vdom_t and enforce zero-alloc + zero-idle-timer invariants */
	csg_vdom_t v;
	csg_vdom_init(&v, on_test_event, NULL);
	csg_vdom_begin_frame(&v);
	csg_vdom_mount_surface(&v, s);
	uint32_t patch_len = csg_vdom_commit(&v);
	CHECK(patch_len > 0);
	CHECK(v.alloc_count == 0);
	CHECK(csg_vdom_front(&v)->count == s->node_count);

	for (int t = 0; t < 100; t++) {
		CHECK(csg_vdom_idle_tick(&v) == 0);
	}
	CHECK(v.alloc_count == 0);
	CHECK(v.idle_ticks == 100);

	/* Dispatch click through VDOM on mounted nodes */
	g_last_handler = 0;
	CHECK(csg_vdom_dispatch_event(&v, 1314, CSG_EV_CLICK, "", 0));
	CHECK(g_last_handler == CSG_CTX_CHAT_EV_USER_UNDO_TO_HERE);
	g_last_handler = 0;
	CHECK(csg_vdom_dispatch_event(&v, 1330, CSG_EV_CLICK, "", 0));
	CHECK(g_last_handler == CSG_CTX_CHAT_EV_AGENT_FORK_CURRENT);

	/* Exhaustively verify every menu, submenu, separator, label, and fired action */
	size_t menu_count = csg_ctx_chat_menu_count();
	CHECK(menu_count == (size_t)CSG_CTX_CHAT_TARGET_COUNT);
	size_t fired = 0;
	for (size_t m = 0; m < menu_count; m++) {
		const csg_ctx_chat_menu_t *menu = csg_ctx_chat_menu_for_target((csg_ctx_chat_target_t)m);
		CHECK(menu != NULL);
		CHECK(menu->name != NULL && menu->selector != NULL && menu->ref_anchor != NULL);
		CHECK(csg_ctx_chat_menu_by_name(menu->name) == menu);
		verify_items(menu->items, menu->item_count, &fired);
	}
	CHECK(fired == csg_ctx_chat_actionable_item_count());
	CHECK(fired == s->event_count);

	/* Verify every event ID in 2400..2496 dispatches to its exact binding action */
	for (size_t i = 0; i < s->event_count; i++) {
		csg_ctx_chat_dispatch_result_t res;
		CHECK(csg_ctx_chat_dispatch(s->events[i].event_id, &res));
		CHECK(res.handled);
		CHECK(strcmp(res.action, s->events[i].action_name) == 0);
	}
	csg_ctx_chat_dispatch_result_t bad;
	CHECK(!csg_ctx_chat_dispatch(2399, &bad));
	CHECK(!csg_ctx_chat_dispatch(2497, &bad));

	printf("PASS test_uikit_ctx_chat menus=%zu items=%zu nodes=%zu tokens=%zu events=%zu fired=%zu patch_bytes=%u allocs=%llu\n",
	       menu_count, fired, s->node_count, s->token_count, s->event_count, fired,
	       patch_len, (unsigned long long)v.alloc_count);
	return 0;
}
