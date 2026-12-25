#include "uikit/ports/ctx-editor/csg_uikit_ctx_editor.h"
#include "web/csg_vdom.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define CHECK(cond)                                                          \
	do {                                                                 \
		if (!(cond)) {                                               \
			fprintf(stderr, "FAIL %s:%d: %s\n", __FILE__,        \
			        __LINE__, #cond);                            \
			exit(1);                                             \
		}                                                            \
	} while (0)

static uint32_t g_vdom_events_seen = 0u;

static void on_vdom_event(void *user, uint16_t node_id, uint16_t handler_id,
                          csg_dom_event_type_t type, const char *payload, size_t len) {
	csg_ctx_ed_state_t *st = (csg_ctx_ed_state_t *)user;
	(void)node_id;
	(void)type;
	(void)payload;
	(void)len;
	CHECK(csg_ctx_ed_dispatch(st, handler_id));
	g_vdom_events_seen += 1u;
}

int main(void) {
	const csg_ctx_ed_desc_t *desc = csg_uikit_ctx_editor_descriptor();
	const csg_uikit_surface_t *surf = csg_uikit_ctx_editor_surface();
	csg_vdom_t vdom;
	csg_ctx_ed_state_t st;
	uint32_t patch_bytes;
	uint32_t idle_bytes;
	uint16_t m;
	uint16_t i;
	uint32_t total_items = 0u;
	uint32_t actionable_items = 0u;
	uint32_t separator_items = 0u;

	CHECK(desc != NULL);
	CHECK(surf != NULL);
	CHECK(desc->abi_version == CSG_CTX_EDITOR_ABI_VERSION);
	CHECK(desc->surface_id == CSG_SURF_ID_CTX_EDITOR);
	CHECK(desc->surface == surf);
	CHECK(desc->menu_count == CSG_CTX_EDITOR_MENU_COUNT);

	csg_ctx_ed_state_init(&st);
	csg_vdom_init(&vdom, on_vdom_event, &st);
	csg_vdom_begin_frame(&vdom);
	csg_vdom_mount_surface(&vdom, surf);
	patch_bytes = csg_vdom_commit(&vdom);
	CHECK(patch_bytes > 0u);
	CHECK(vdom.alloc_count == 0u);

	idle_bytes = csg_vdom_idle_tick(&vdom);
	CHECK(idle_bytes == 0u);
	CHECK(vdom.alloc_count == 0u);

	/* Verify every menu, every item, and fire every actionable item */
	for (m = 0u; m < desc->menu_count; ++m) {
		const csg_ctx_ed_menu_t *menu = &desc->menus[m];
		CHECK(csg_uikit_ctx_editor_find_menu(menu->id) == menu);
		CHECK(csg_ctx_ed_open_menu(&st, menu->id));
		CHECK(st.open);
		CHECK(strcmp(st.active_menu_id, menu->id) == 0);

		for (i = 0u; i < menu->item_count; ++i) {
			const csg_ctx_ed_item_t *it = &menu->items[i];
			total_items += 1u;
			CHECK(csg_uikit_ctx_editor_find_item(menu, it->id) == it);

			if (it->kind == CSG_CTX_ED_ITEM_SEPARATOR) {
				separator_items += 1u;
				CHECK(it->event_id == 0u);
				CHECK(!csg_ctx_ed_dispatch(&st, 0u));
				continue;
			}

			CHECK(it->label != NULL && it->label[0] != '\0');
			CHECK(it->action != NULL && it->action[0] != '\0');
			CHECK(it->event_id >= 2500u && it->event_id <= 2599u);
			CHECK(csg_uikit_ctx_editor_find_by_event(it->event_id, NULL) == it);

			CHECK(csg_ctx_ed_open_menu(&st, menu->id));
			CHECK(csg_ctx_ed_dispatch(&st, it->event_id));
			CHECK(st.last_event_id == it->event_id);
			CHECK(strcmp(st.last_action, it->action) == 0);
			actionable_items += 1u;

			if (it->kind == CSG_CTX_ED_ITEM_SUBMENU) {
				CHECK(it->submenu_id != NULL);
				CHECK(csg_uikit_ctx_editor_find_menu(it->submenu_id) != NULL);
				CHECK(st.open);
				CHECK(strcmp(st.active_submenu_id, it->submenu_id) == 0);
			} else {
				CHECK(!st.open);
			}
		}
	}

	/* Verify stateful toggles flipped cleanly */
	CHECK(st.word_wrap == false);
	CHECK(st.rtl_mode == true);
	CHECK(st.tab_pinned == true);
	CHECK(st.split_diff == true);
	CHECK(st.expand_all_diffs == true);
	CHECK(st.ignore_whitespace == true);
	CHECK(st.output_word_wrap == false);
	CHECK(st.dispatch_count == actionable_items);
	CHECK(actionable_items == surf->event_count);

	/* Verify VDOM click dispatch routes into C handler (node 4 -> CSG_CTX_ED_EV_COPY) */
	CHECK(csg_vdom_dispatch_event(&vdom, 4u, CSG_EV_CLICK, NULL, 0u));
	CHECK(g_vdom_events_seen == 1u);
	CHECK(st.last_event_id == CSG_CTX_ED_EV_COPY);
	CHECK(vdom.alloc_count == 0u);

	printf("PASS test_uikit_ctx_editor surface_id=%u menus=%u items=%u actionable=%u separators=%u "
	       "nodes=%zu tokens=%zu events=%zu patch_bytes=%u allocs=%llu\n",
	       (unsigned)desc->surface_id,
	       (unsigned)desc->menu_count,
	       (unsigned)total_items,
	       (unsigned)actionable_items,
	       (unsigned)separator_items,
	       surf->node_count,
	       surf->token_count,
	       surf->event_count,
	       (unsigned)patch_bytes,
	       (unsigned long long)vdom.alloc_count);
	return 0;
}
