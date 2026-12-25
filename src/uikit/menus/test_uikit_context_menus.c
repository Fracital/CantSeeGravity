#include "uikit/menus/csg_uikit_context_menus.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define CHECK(cond) do { \
	if (!(cond)) { \
		fprintf(stderr, "FAIL %s:%d: %s\n", __FILE__, __LINE__, #cond); \
		exit(1); \
	} \
} while (0)

int main(void) {
	uint16_t count = csg_uikit_context_menus_count();
	CHECK(count == 16u);

	uint32_t total_items = 0;
	uint32_t actionable_items = 0;
	uint32_t submenu_items = 0;

	for (uint16_t i = 0; i < count; i++) {
		const csg_ctx_menu_def_t *m = csg_uikit_context_menu_get(i);
		CHECK(m != NULL);
		CHECK(m->id != NULL && m->id[0] != '\0');
		CHECK(m->target_attr != NULL && m->target_attr[0] != '\0');
		CHECK(m->source_ref != NULL && m->source_ref[0] != '\0');
		CHECK(m->z_index == CSG_MENU_Z_INDEX);
		CHECK(m->item_count > 0u);
		CHECK(csg_uikit_context_menu_find(m->id) == m);
		CHECK(csg_uikit_context_menu_for_target((csg_ctx_target_t)m->target_kind) == m);

		for (uint16_t j = 0; j < m->item_count; j++) {
			const csg_ctx_menu_item_t *it = &m->items[j];
			total_items++;
			CHECK(it->id != NULL && it->id[0] != '\0');
			CHECK(csg_uikit_context_menu_item_find(m, it->id) == it);

			if ((it->flags & CSG_MENU_FLAG_HAS_SUBMENU) != 0) {
				submenu_items++;
				CHECK(it->submenu_id != NULL && it->submenu_id[0] != '\0');
			}

			if (it->kind == CSG_MENU_ITEM_HEADER ||
			    it->kind == CSG_MENU_ITEM_SEPARATOR ||
			    (it->flags & CSG_MENU_FLAG_DISABLED) != 0) {
				CHECK(csg_uikit_context_menus_resolve_action(m->id, it->id) == NULL);
			} else {
				const char *act = csg_uikit_context_menus_resolve_action(m->id, it->id);
				CHECK(act != NULL && act[0] != '\0');
				CHECK(it->event_id >= 1400u);
				actionable_items++;
			}
		}
	}

	/* Spot-check key reference actions from menu.js, tray.js, and main.js */
	CHECK(strcmp(csg_uikit_context_menus_resolve_action("app_logo_menu", "app_file"), "menu:app_file") == 0);
	CHECK(strcmp(csg_uikit_context_menus_resolve_action("app_logo_menu", "app_zoom"), "menu:app_zoom") == 0);
	CHECK(csg_uikit_context_menus_resolve_action("app_logo_menu", "app_version") == NULL);
	CHECK(csg_uikit_context_menus_resolve_action("tray_context_menu", "tray_running_agents") == NULL);
	CHECK(strcmp(csg_uikit_context_menus_resolve_action("tray_context_menu", "tray_quit"), "ipc:app.quit") == 0);
	CHECK(strcmp(csg_uikit_context_menus_resolve_action("chat_message_context_menu", "msg_copy"), "chat:copy_message") == 0);
	CHECK(strcmp(csg_uikit_context_menus_resolve_action("project_row_context_menu", "proj_settings"), "route:/settings/project") == 0);
	CHECK(strcmp(csg_uikit_context_menus_resolve_action("terminal_context_menu", "term_split"), "terminal:split") == 0);
	CHECK(strcmp(csg_uikit_context_menus_resolve_action("terminal_context_menu", "term_kill"), "terminal:kill") == 0);
	CHECK(strcmp(csg_uikit_context_menus_resolve_action("file_viewer_context_menu", "fv_ask_agent"), "editor:ask_agent") == 0);
	CHECK(strcmp(csg_uikit_context_menus_resolve_action("diff_view_context_menu", "diff_accept"), "diff:accept_hunk") == 0);
	CHECK(strcmp(csg_uikit_context_menus_resolve_action("jj_worktree_menu", "wt_local"), "worktree:select_local") == 0);

	printf("test_uikit_context_menus: PASS (ctx_menus=%u total_items=%u actionable=%u submenus=%u zero_noops=1)\n",
	       (unsigned)count, (unsigned)total_items, (unsigned)actionable_items, (unsigned)submenu_items);
	return 0;
}
