#include "uikit/menus/csg_uikit_menus.h"
#include "web/csg_vdom.h"

#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define CHECK(cond) do { \
	if (!(cond)) { \
		fprintf(stderr, "FAIL %s:%d: %s\n", __FILE__, __LINE__, #cond); \
		exit(1); \
	} \
} while (0)

static int feq(float a, float b) {
	return fabsf(a - b) < 0.01f;
}

static uint32_t g_events_received = 0;
static void on_vdom_ev(void *user, uint16_t node_id, uint16_t handler_id,
                       csg_dom_event_type_t type, const char *payload, size_t len) {
	(void)user;
	(void)node_id;
	(void)handler_id;
	(void)type;
	(void)payload;
	(void)len;
	g_events_received++;
}

int main(void) {
	const csg_uikit_menus_desc_t *desc = csg_uikit_menus_descriptor();
	const csg_uikit_surface_t *surf = csg_uikit_menus_surface();

	CHECK(desc != NULL);
	CHECK(surf != NULL);
	CHECK(desc->surface == surf);
	CHECK(desc->abi_version == CSG_UIKIT_MENUS_ABI_VERSION);
	CHECK(feq(desc->viewport_w, 1829.0f) && feq(desc->viewport_h, 983.0f));
	CHECK(desc->menu_count == 10u);
	CHECK(surf->node_count == 129u);
	CHECK(surf->token_count == 18u);
	CHECK(surf->event_count == 52u);
	CHECK(desc->metrics != NULL);
	CHECK(feq(desc->metrics->panel_border_px, 1.0f));
	CHECK(feq(desc->metrics->panel_padding_px, 4.0f));
	CHECK(feq(desc->metrics->panel_radius_px, 12.0f));
	CHECK(feq(desc->metrics->item_radius_px, 7.0f));
	CHECK(feq(desc->metrics->item_row_h_px, 26.5625f));
	CHECK(feq(desc->metrics->item_two_line_h_px, 46.5625f));
	CHECK(feq(desc->metrics->icon_btn_radius_px, 9999.0f));

	/* 12_checkout_picker was not_found and must NOT be invented */
	CHECK(csg_uikit_menu_find("12_checkout_picker") == NULL);
	CHECK(csg_uikit_menu_find("checkout_picker") == NULL);

	/* Verify exact captured panel & trigger rects against parity/dom/menus/diffs/ */
	const csg_menu_def_t *m_plus = csg_uikit_menu_find("composer_plus_menu");
	CHECK(m_plus != NULL);
	CHECK(feq(m_plus->panel_x, 662.0f) && feq(m_plus->panel_y, 717.0f) &&
	      feq(m_plus->panel_w, 160.0f) && feq(m_plus->panel_h, 195.0f));
	CHECK(m_plus->z_index == CSG_MENU_Z_INDEX);
	CHECK(m_plus->item_count == 7u);
	CHECK(m_plus->items[0].kind == CSG_MENU_ITEM_HEADER);
	CHECK(strcmp(m_plus->items[0].label, "Add Context") == 0);
	const csg_menu_item_t *drive = csg_uikit_menu_item_find(m_plus, "ctx_drive");
	CHECK(drive != NULL && strcmp(drive->badge, "Log in") == 0);
	CHECK((drive->flags & CSG_MENU_FLAG_ACCENT_BADGE) != 0);
	CHECK((drive->event_mask & CSG_MENU_EV_HOVER) != 0);

	const csg_menu_def_t *m_exec = csg_uikit_menu_find("execution_mode_menu");
	CHECK(m_exec != NULL);
	CHECK(feq(m_exec->panel_x, 980.0f) && feq(m_exec->panel_y, 737.0f) &&
	      feq(m_exec->panel_w, 406.0f) && feq(m_exec->panel_h, 173.0f));
	const csg_menu_item_t *turbo = csg_uikit_menu_item_find(m_exec, "perm_turbo");
	CHECK(turbo != NULL && (turbo->flags & CSG_MENU_FLAG_CHECKED) != 0);
	CHECK(strcmp(turbo->badge, "From settings") == 0);

	const csg_menu_def_t *m_ws = csg_uikit_menu_find("workspace_picker");
	CHECK(m_ws != NULL);
	CHECK(feq(m_ws->panel_x, 662.0f) && feq(m_ws->panel_y, 456.0f) &&
	      feq(m_ws->panel_w, 248.0f) && feq(m_ws->panel_h, 378.0f));
	CHECK(m_ws->item_count == 26u);
	CHECK(csg_uikit_menu_item_find(m_ws, "ws_sep_1")->kind == CSG_MENU_ITEM_SEPARATOR);

	const csg_menu_def_t *m_more = csg_uikit_menu_find("header_more_menu");
	CHECK(m_more != NULL);
	CHECK(feq(m_more->panel_x, 1577.0f) && feq(m_more->panel_y, 38.0f) &&
	      feq(m_more->panel_w, 180.0f) && feq(m_more->panel_h, 37.0f));
	CHECK((m_more->items[0].flags & CSG_MENU_FLAG_HAS_SUBMENU) != 0);
	CHECK((m_more->items[0].event_mask & CSG_MENU_EV_OPEN) != 0);

	const csg_menu_def_t *m_model = csg_uikit_menu_find("model_picker");
	CHECK(m_model != NULL);
	CHECK(feq(m_model->panel_x, 690.0f) && feq(m_model->panel_y, 716.0f) &&
	      feq(m_model->panel_w, 354.0f) && feq(m_model->panel_h, 196.0f));

	const csg_menu_def_t *m_search = csg_uikit_menu_find("search_modal");
	CHECK(m_search != NULL);
	CHECK(feq(m_search->panel_x, 595.0f) && feq(m_search->panel_y, 246.0f) &&
	      feq(m_search->panel_w, 640.0f) && feq(m_search->panel_h, 531.0f));

	const csg_menu_def_t *m_set = csg_uikit_menu_find("settings_modal");
	CHECK(m_set != NULL);
	CHECK(feq(m_set->panel_x, 403.0f) && feq(m_set->panel_y, 98.0f) &&
	      feq(m_set->panel_w, 1024.0f) && feq(m_set->panel_h, 786.0f));

	const csg_menu_def_t *m_sb = csg_uikit_menu_find("customize_sidebar");
	CHECK(m_sb != NULL);
	CHECK((csg_uikit_menu_item_find(m_sb, "sb_sort_by")->flags & CSG_MENU_FLAG_DISABLED) != 0);
	CHECK(csg_uikit_menu_item_find(m_sb, "sb_archived")->kind == CSG_MENU_ITEM_CHECKBOX);

	const csg_menu_def_t *m_pin = csg_uikit_menu_find("pinned_actions");
	CHECK(m_pin != NULL);
	CHECK(csg_uikit_menu_item_find(m_pin, "pin_manual_order")->kind == CSG_MENU_ITEM_RADIO);
	CHECK((csg_uikit_menu_item_find(m_pin, "pin_manual_order")->flags & CSG_MENU_FLAG_CHECKED) != 0);

	const csg_menu_def_t *m_conv = csg_uikit_menu_find("conversation_more");
	CHECK(m_conv != NULL && m_conv->item_count == 11u);
	CHECK((csg_uikit_menu_item_find(m_conv, "conv_delete")->flags & CSG_MENU_FLAG_DESTRUCTIVE) != 0);

	/* Mount directly into csg_vdom_t via csg_vdom_mount_surface() */
	static csg_vdom_t vdom;
	csg_vdom_init(&vdom, on_vdom_ev, NULL);
	csg_vdom_begin_frame(&vdom);
	csg_vdom_mount_surface(&vdom, surf);
	uint32_t patch_bytes = csg_vdom_commit(&vdom);
	CHECK(patch_bytes > 0u);
	uint16_t expected_mounted = (uint16_t)(surf->node_count < CSG_VDOM_MAX_NODES
	                                       ? surf->node_count
	                                       : CSG_VDOM_MAX_NODES);
	CHECK(csg_vdom_front(&vdom)->count == expected_mounted);
	CHECK(vdom.alloc_count == 0u);

	/* Dispatch click event on Files item (node 303) */
	CHECK(csg_vdom_dispatch_event(&vdom, 303u, CSG_EV_CLICK, "", 0u));
	CHECK(g_events_received == 1u);

	/* 100 idle ticks must emit 0 patch bytes and 0 allocs */
	for (int i = 0; i < 100; i++) {
		CHECK(csg_vdom_idle_tick(&vdom) == 0u);
	}
	CHECK(vdom.alloc_count == 0u);

	printf("test_uikit_menus: PASS (menus=%u vdom_nodes=%zu tokens=%zu events=%zu patch=%uB allocs=%llu)\n",
	       (unsigned)desc->menu_count, surf->node_count, surf->token_count,
	       surf->event_count, (unsigned)patch_bytes,
	       (unsigned long long)vdom.alloc_count);
	return 0;
}
