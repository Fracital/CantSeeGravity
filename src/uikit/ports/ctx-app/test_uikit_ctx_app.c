#include "uikit/ports/ctx-app/csg_uikit_ctx_app.h"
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

static uint32_t g_vdom_events = 0;
static uint32_t g_dispatched = 0;

static void on_vdom_ev(void *user, uint16_t node_id, uint16_t handler_id,
                       csg_dom_event_type_t type, const char *payload, size_t len) {
	(void)user;
	(void)node_id;
	(void)handler_id;
	(void)type;
	(void)payload;
	(void)len;
	g_vdom_events++;
}

static void on_dispatch(void *user, const csg_ctx_app_dispatch_result_t *res) {
	uint32_t *count = (uint32_t *)user;
	CHECK(res != NULL);
	CHECK(res->ok == 1);
	CHECK(res->channel != NULL && res->channel[0] != '\0');
	CHECK(res->menu != NULL && res->item != NULL);
	(*count)++;
}

int main(void) {
	const csg_ctx_app_desc_t *desc = csg_uikit_ctx_app_descriptor();
	const csg_uikit_surface_t *surf = csg_uikit_ctx_app_surface();

	CHECK(desc != NULL);
	CHECK(surf != NULL);
	CHECK(desc->surface == surf);
	CHECK(desc->abi_version == CSG_CTX_APP_ABI_VERSION);
	CHECK(desc->surface_id == CSG_SURF_ID_CTX_APP);
	CHECK(desc->surface_id == 12u);
	CHECK(fabsf(desc->viewport_w - 1829.0f) < 0.01f);
	CHECK(fabsf(desc->viewport_h - 983.0f) < 0.01f);
	CHECK(desc->menu_count == 13u);
	CHECK(surf->node_count == 86u);
	CHECK(surf->node_count <= CSG_VDOM_MAX_NODES);
	CHECK(surf->token_count == 18u);
	CHECK(surf->event_count == 65u);
	for (size_t e = 0; e < surf->event_count; ++e) {
		CHECK(surf->events[e].event_id >= CSG_CTX_APP_EVENT_MIN);
		CHECK(surf->events[e].event_id <= CSG_CTX_APP_EVENT_MAX);
	}

	/* Verify every menu, every interactive item dispatches a real channel/route,
	 * and every submenu_id resolves (except external plugins_submenu). */
	uint32_t interactive_count = 0;
	uint32_t total_items = 0;
	for (uint16_t m = 0; m < desc->menu_count; ++m) {
		const csg_ctx_app_menu_t *menu = &desc->menus[m];
		CHECK(csg_ctx_app_menu_find(menu->id) == menu);
		CHECK(menu->item_count > 0u);
		for (uint16_t i = 0; i < menu->item_count; ++i) {
			const csg_ctx_app_item_t *it = &menu->items[i];
			total_items++;
			CHECK(csg_ctx_app_item_find(menu, it->id) == it);
			if (it->kind == CSG_CTX_APP_ITEM_SEPARATOR ||
			    it->kind == CSG_CTX_APP_ITEM_HEADER) {
				CHECK(it->dispatch_kind == CSG_CTX_APP_DISPATCH_NONE);
				continue;
			}
			interactive_count++;
			CHECK(it->event_id != 0u);
			CHECK(it->channel != NULL && it->channel[0] != '\0');
			csg_ctx_app_dispatch_result_t res;
			CHECK(csg_ctx_app_dispatch(it->event_id, on_dispatch, &g_dispatched, &res) == 1);
			CHECK(res.ok == 1);
			CHECK(strcmp(res.channel, it->channel) == 0);
			if (it->submenu_id && it->submenu_id[0] != '\0' &&
			    strcmp(it->submenu_id, "plugins_submenu") != 0) {
				CHECK(csg_ctx_app_menu_find(it->submenu_id) != NULL);
			}
		}
	}
	CHECK(interactive_count == 59u);
	CHECK(g_dispatched == interactive_count);
	CHECK(total_items == 72u);

	/* Verify Electron accelerator matching, including hidden CmdOrCtrl+= zoom alias */
	const csg_ctx_app_menu_t *acc_menu = NULL;
	const csg_ctx_app_item_t *acc_item = NULL;
	acc_item = csg_ctx_app_match_accelerator("CmdOrCtrl+Shift+N", &acc_menu);
	CHECK(acc_item != NULL && strcmp(acc_item->channel, "window:new") == 0);
	acc_item = csg_ctx_app_match_accelerator("CmdOrCtrl+=", &acc_menu);
	CHECK(acc_item != NULL && strcmp(acc_item->id, "hub-zoom-in-equal") == 0);
	CHECK((acc_item->flags & CSG_CTX_APP_FLAG_HIDDEN_ACCEL) != 0u);
	CHECK(strcmp(acc_item->channel, "window:zoom-in") == 0);
	acc_item = csg_ctx_app_match_accelerator("Ctrl+Shift+I", &acc_menu);
	CHECK(acc_item != NULL && strcmp(acc_item->channel, "window:toggle-devtools") == 0);
	acc_item = csg_ctx_app_match_accelerator("CmdOrCtrl+Shift+R", &acc_menu);
	CHECK(acc_item != NULL && strcmp(acc_item->channel, "page:reloadIgnoringCache") == 0);

	/* Mount directly into csg_vdom_t via csg_vdom_mount_surface() with 0 heap allocs */
	static csg_vdom_t vdom;
	csg_vdom_init(&vdom, on_vdom_ev, NULL);
	csg_vdom_begin_frame(&vdom);
	csg_vdom_mount_surface(&vdom, surf);
	uint32_t patch_bytes = csg_vdom_commit(&vdom);
	CHECK(patch_bytes > 0u);
	CHECK(csg_vdom_front(&vdom)->count == (uint16_t)surf->node_count);
	CHECK(vdom.alloc_count == 0u);

	/* Dispatch click event on logo_check_updates (node 5006) through VDOM */
	CHECK(csg_vdom_dispatch_event(&vdom, 5006u, CSG_EV_CLICK, "", 0u));
	CHECK(g_vdom_events == 1u);

	/* 100 idle ticks must emit 0 patch bytes and 0 allocs */
	for (int i = 0; i < 100; ++i) {
		CHECK(csg_vdom_idle_tick(&vdom) == 0u);
	}
	CHECK(vdom.alloc_count == 0u);

	printf("PASS test_uikit_ctx_app surface_id=%u menus=%u items=%u dispatched=%u nodes=%zu tokens=%zu events=%zu patch_bytes=%u allocs=%llu\n",
	       (unsigned)desc->surface_id,
	       (unsigned)desc->menu_count,
	       (unsigned)total_items,
	       (unsigned)g_dispatched,
	       surf->node_count,
	       surf->token_count,
	       surf->event_count,
	       (unsigned)patch_bytes,
	       (unsigned long long)vdom.alloc_count);
	return 0;
}
