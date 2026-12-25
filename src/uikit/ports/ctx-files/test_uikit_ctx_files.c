#include "uikit/ports/ctx-files/csg_uikit_ctx_files.h"
#include "web/csg_vdom.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define CHECK(cond)                                                          \
	do {                                                                     \
		if (!(cond)) {                                                       \
			fprintf(stderr, "FAIL %s:%d: %s\n", __FILE__, __LINE__, #cond); \
			return 1;                                                        \
		}                                                                    \
	} while (0)

int main(void) {
	const csg_uikit_surface_t *surf = csg_uikit_ctx_files_surface();
	csg_vdom_t vdom;
	csg_ctx_files_state_t st;
	uint16_t ev;
	uint32_t patch_bytes = 0u;
	size_t fired = 0;
	size_t menu_count;
	size_t total_items = 0;
	size_t i;

	CHECK(surf != NULL);
	CHECK(strcmp(surf->name, "ctx-files") == 0);
	CHECK(surf->node_count == 13u);
	CHECK(surf->token_count == 10u);
	CHECK(surf->event_count == CSG_CTX_FILES_EVENT_COUNT);

	menu_count = csg_uikit_ctx_files_menu_count();
	CHECK(menu_count == 12u);
	for (i = 0; i < menu_count; i++) {
		const csg_ctx_menu_def_t *m = csg_uikit_ctx_files_menu_at(i);
		CHECK(m != NULL);
		CHECK(m->id != NULL && m->title != NULL);
		CHECK(m->item_count > 0u);
		total_items += m->item_count;
	}

	CHECK(csg_uikit_ctx_files_menu_find("sidebar_project_row") != NULL);
	CHECK(csg_uikit_ctx_files_menu_find("conversation_row") != NULL);
	CHECK(csg_uikit_ctx_files_menu_find("conv_submenus") != NULL);
	CHECK(csg_uikit_ctx_files_menu_find("aux_tab") != NULL);
	CHECK(csg_uikit_ctx_files_menu_find("browser_tab") != NULL);
	CHECK(csg_uikit_ctx_files_menu_find("pinned_actions") != NULL);
	CHECK(csg_uikit_ctx_files_menu_find("conversation_group_header") != NULL);
	CHECK(csg_uikit_ctx_files_menu_find("workspace_picker") != NULL);
	CHECK(csg_uikit_ctx_files_menu_find("customize_sidebar") != NULL);
	CHECK(csg_uikit_ctx_files_menu_find("sidebar_plugin_row") != NULL);
	CHECK(csg_uikit_ctx_files_menu_find("sidebar_agent_row") != NULL);
	CHECK(csg_uikit_ctx_files_menu_find("electron_window_menu") != NULL);

	/* Register and mount into VDOM and verify zero heap allocations + zero idle ticks */
	csg_vdom_init(&vdom, NULL, NULL);
	CHECK(csg_vdom_register_surface(CSG_SURF_ID_CTX_FILES, surf));
	CHECK(csg_vdom_get_surface(CSG_SURF_ID_CTX_FILES) == surf);
	csg_vdom_begin_frame(&vdom);
	CHECK(csg_vdom_mount_registered(&vdom, CSG_SURF_ID_CTX_FILES));
	patch_bytes = csg_vdom_commit(&vdom);
	CHECK(patch_bytes > 0u);
	CHECK(vdom.patch_len == patch_bytes);
	CHECK(vdom.alloc_count == 0u);
	CHECK(csg_vdom_idle_tick(&vdom) == 0u);

	/* Open + close lifecycle */
	csg_ctx_files_init(&st);
	CHECK(csg_ctx_files_open(&st, "conversation_row", "conv-42", 220.0f, 225.0f) == 1);
	CHECK(st.open_menu_index == 1);
	CHECK(strcmp(st.active_target_id, "conv-42") == 0);
	csg_ctx_files_close(&st);
	CHECK(st.open_menu_index == -1);

	/* Fire every single event 2600..2699 and verify real state mutation */
	csg_ctx_files_init(&st);
	for (ev = CSG_CTX_FILES_EVENT_BASE; ev <= CSG_CTX_FILES_EVENT_LAST; ev++) {
		const csg_ctx_menu_item_t *item = csg_uikit_ctx_files_item_find(ev);
		uint32_t before = st.dispatch_count;
		CHECK(item != NULL);
		CHECK(item->action_name != NULL && item->action_name[0] != '\0');
		CHECK(csg_ctx_files_dispatch(&st, ev, "cantseegravity") == 1);
		CHECK(st.dispatch_count == before + 1u);
		CHECK(st.last_event_id == ev);
		CHECK(strcmp(st.last_action, item->action_name) == 0);
		fired++;
	}

	/* Spot-check concrete state transitions after firing all 100 actions */
	CHECK(fired == 100u);
	CHECK(st.project_pinned == 1u);
	CHECK(st.project_archived == 1u);
	CHECK(st.project_deleted == 1u);
	CHECK(st.conv_shared == 1u);
	CHECK(st.conv_stopped == 1u);
	CHECK(st.conv_fork_mode == 3u);
	CHECK(st.conv_snooze_hours == 168u);
	CHECK(st.tab_keep_open == 1u);
	CHECK(st.tab_pinned == 1u);
	CHECK(st.tab_muted == 1u);
	CHECK(st.tab_monitor == 2u);
	CHECK(st.pins_sort_mode == 2u);
	CHECK(st.group_sort_mode == 2u);
	CHECK(st.group_deleted == 1u);
	CHECK(st.plugin_hidden == 1u);
	CHECK(st.agent_hidden == 1u);
	CHECK(st.new_window_count == 1u);
	CHECK(st.new_tab_count == 1u);
	CHECK(strcmp(st.last_route, "https://antigravity.google/docs") == 0);

	/* Verify invalid event rejected cleanly */
	CHECK(csg_ctx_files_dispatch(&st, 2599u, "x") == 0);
	CHECK(csg_ctx_files_dispatch(&st, 2700u, "x") == 0);

	printf("PASS test_uikit_ctx_files menus=%zu items=%zu nodes=%zu tokens=%zu events=%zu fired=%zu patch_bytes=%u allocs=%lu\n",
	       menu_count, total_items, surf->node_count, surf->token_count,
	       surf->event_count, fired, patch_bytes, (unsigned long)vdom.alloc_count);
	return 0;
}
