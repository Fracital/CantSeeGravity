#undef NDEBUG
#include "uikit/mods/csg_uikit_mods.h"
#include "web/csg_vdom.h"

#include <assert.h>
#include <stdio.h>
#include <string.h>

static int g_event_hits = 0;
static uint16_t g_last_handler = 0;

static void on_vdom_event(
	void *user,
	uint16_t node_id,
	uint16_t handler_id,
	csg_dom_event_type_t type,
	const char *payload,
	size_t len
) {
	(void)user;
	(void)node_id;
	(void)type;
	(void)payload;
	(void)len;
	g_event_hits++;
	g_last_handler = handler_id;
}

int main(void) {
	/* 1. Verify all 15 KNOWN_MODS in exact customPatches.js:L58-L74 order */
	size_t mod_count = 0u;
	const csg_known_mod_desc_t *mods = csg_uikit_mods_table(&mod_count);
	assert(mods != NULL);
	assert(mod_count == 15u);
	assert(strcmp(mods[0].mod_key, "accountSwitcher") == 0 && mods[0].custom_patches_line == 59u);
	assert(strcmp(mods[7].mod_key, "multiMonitor") == 0 && mods[7].custom_patches_line == 66u);
	assert(strcmp(mods[10].mod_key, "personaMod") == 0 && mods[10].custom_patches_line == 69u);
	assert(strcmp(mods[14].mod_key, "voiceAgent") == 0 && mods[14].custom_patches_line == 73u);
	assert(csg_uikit_mods_find("tokenmaxxing") == &mods[CSG_MOD_TOKENMAXXING]);
	assert(csg_uikit_mods_find("nonexistent") == NULL);

	/* 2. Verify all 39 checklist rows (35 mod-separation + 4 kali-security) */
	size_t anchor_count = 0u;
	const csg_mod_anchor_desc_t *anchors = csg_uikit_mods_anchors(&anchor_count);
	assert(anchors != NULL);
	assert(anchor_count == 39u);
	assert(strcmp(anchors[0].checklist_id, "mod-separation-0001") == 0);
	assert(strcmp(anchors[34].checklist_id, "mod-separation-0035") == 0);
	assert(anchors[34].is_design == true);
	assert(strcmp(anchors[35].checklist_id, "kali-security-0001") == 0);
	assert(strcmp(anchors[38].checklist_id, "kali-security-0004") == 0);
	assert(anchors[38].is_design == true);

	/* 3. Verify 4 Kali DESIGN surfaces and 17 real tool routes */
	size_t kali_count = 0u;
	const csg_kali_surface_desc_t *kali = csg_uikit_kali_surfaces(&kali_count);
	assert(kali != NULL && kali_count == 4u);
	for (size_t i = 0u; i < kali_count; ++i) {
		assert(kali[i].is_design == true);
	}

	size_t route_count = 0u;
	const csg_kali_tool_route_desc_t *routes = csg_uikit_mods_kali_routes(&route_count);
	assert(routes != NULL && route_count == CSG_TOOL_COUNT);
	assert(strcmp(routes[CSG_TOOL_RUN_COMMAND].generic_name, "run_command") == 0);
	assert(strcmp(routes[CSG_TOOL_RUN_COMMAND].provider_slug, "antigravity") == 0);

	/* 4. Mount uikit.mods surface into csg_vdom_t with zero heap allocations */
	const csg_uikit_surface_t *mods_surf = csg_uikit_mods_surface();
	assert(mods_surf != NULL);
	assert(mods_surf->node_count > 0u && mods_surf->node_count <= CSG_VDOM_MAX_NODES);
	assert(mods_surf->token_count >= 18u);
	assert(mods_surf->event_count >= 14u);

	csg_vdom_t vdom;
	csg_vdom_init(&vdom, on_vdom_event, NULL);
	csg_vdom_begin_frame(&vdom);
	csg_vdom_mount_surface(&vdom, mods_surf);
	uint32_t ops = csg_vdom_commit(&vdom);
	assert(ops > 0u);
	assert(vdom.alloc_count == 0u);
	assert(csg_vdom_front(&vdom)->count == (uint16_t)mods_surf->node_count);

	/* Zero-alloc idle tick */
	assert(csg_vdom_idle_tick(&vdom) == 0u);
	assert(vdom.alloc_count == 0u);

	/* Dispatch click on Reset to Stock button (node 4 -> CSG_MODS_EV_RESET_TO_STOCK) */
	assert(csg_vdom_dispatch_event(&vdom, 4u, CSG_EV_CLICK, NULL, 0u) == true);
	assert(g_event_hits == 1 && g_last_handler == CSG_MODS_EV_RESET_TO_STOCK);

	/* 5. Mount uikit.kali DESIGN surface into csg_vdom_t */
	const csg_uikit_surface_t *kali_surf = csg_uikit_mods_kali_surface();
	assert(kali_surf != NULL);
	assert(kali_surf->node_count > 0u && kali_surf->node_count <= CSG_VDOM_MAX_NODES);

	csg_vdom_t kvdom;
	csg_vdom_init(&kvdom, on_vdom_event, NULL);
	csg_vdom_begin_frame(&kvdom);
	csg_vdom_mount_surface(&kvdom, kali_surf);
	assert(csg_vdom_commit(&kvdom) > 0u);
	assert(kvdom.alloc_count == 0u);
	assert(csg_vdom_idle_tick(&kvdom) == 0u);

	/* 6. Pure state machine: stock gate, toggles, conflicts, priority, reset-to-stock */
	csg_mods_state_t st;
	csg_uikit_mods_state_init(&st);
	assert(csg_uikit_mods_is_stock_mode(&st) == true);

	assert(csg_uikit_mods_handle_event(&st, CSG_MODS_EV_MOD_TOGGLE, "1") == true);  /* neonModelLock */
	assert(csg_uikit_mods_is_stock_mode(&st) == false);
	assert(csg_uikit_mods_active_conflicts(&st, CSG_MOD_NEON_MODEL_LOCK) == 0u);

	assert(csg_uikit_mods_handle_event(&st, CSG_MODS_EV_MOD_TOGGLE, "10") == true); /* personaMod */
	assert((csg_uikit_mods_active_conflicts(&st, CSG_MOD_NEON_MODEL_LOCK) & (1u << CSG_MOD_PERSONA_MOD)) != 0u);

	/* Priority reordering */
	assert(st.priority_order[0] == CSG_MOD_ACCOUNT_SWITCHER);
	assert(st.priority_order[1] == CSG_MOD_NEON_MODEL_LOCK);
	assert(csg_uikit_mods_handle_event(&st, CSG_MODS_EV_PRIORITY_UP, "1") == true);
	assert(st.priority_order[0] == CSG_MOD_NEON_MODEL_LOCK);
	assert(st.priority_order[1] == CSG_MOD_ACCOUNT_SWITCHER);
	assert(csg_uikit_mods_handle_event(&st, CSG_MODS_EV_PRIORITY_UP, "0") == false);

	/* Reset to stock */
	assert(csg_uikit_mods_handle_event(&st, CSG_MODS_EV_RESET_TO_STOCK, NULL) == true);
	assert(csg_uikit_mods_is_stock_mode(&st) == true);
	assert(st.enabled_mask == 0u);
	assert(st.patches_enabled == false);
	assert(st.reset_to_stock_count == 1u);

	/* Seasonal parity toggle */
	assert(csg_uikit_mods_handle_event(&st, CSG_MODS_EV_SEASONAL_TOGGLE, NULL) == true);
	assert(st.seasonal_touches_enabled == true);
	assert(st.holiday_hat_visible == true);
	assert(csg_uikit_mods_handle_event(&st, CSG_MODS_EV_HOLIDAY_HAT_HIDE, NULL) == true);
	assert(st.holiday_hat_visible == false);

	/* 7. Kali target scope gate validator (fail-closed) */
	assert(csg_uikit_kali_scope_validate("127.0.0.1", "127.0.0.1") == true);
	assert(csg_uikit_kali_scope_validate("lab.example.local", "example.local") == true);
	assert(csg_uikit_kali_scope_validate("evil-example.local", "example.local") == false);
	assert(csg_uikit_kali_scope_validate("evil:80.127.0.0.1", "127.0.0.1") == false);
	assert(csg_uikit_kali_scope_validate("*.example.local", "example.local") == false);
	assert(csg_uikit_kali_scope_validate("http://127.0.0.1/x", "127.0.0.1") == false);
	assert(csg_uikit_kali_scope_validate("", "127.0.0.1") == false);
	assert(csg_uikit_mods_handle_event(&st, CSG_KALI_EV_VERIFY_SCOPE, "127.0.0.1") == false);
	assert(st.kali_scope_verified == false);
	assert(csg_uikit_mods_handle_event(&st, CSG_KALI_EV_VERIFY_SCOPE, "lab.example.local|example.local") == true);
	assert(st.kali_scope_verified == true);

	printf("test_uikit_mods: all assertions passed (%zu mods, %zu anchors, %zu kali routes)\n",
	       mod_count, anchor_count, route_count);
	return 0;
}
