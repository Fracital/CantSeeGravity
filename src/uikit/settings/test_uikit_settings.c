#include "csg_uikit_settings.h"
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

static void test_descriptor_rects_and_tables(void) {
	const csg_uikit_settings_descriptor_t *d = csg_uikit_settings_get_descriptor();
	CHECK(d != NULL);
	CHECK(strcmp(d->surface.name, "settings") == 0);

	/* Exact measured rects from parity/dom/menus/diffs/08_settings_modal.json */
	CHECK(d->viewport_w == 1829.0f && d->viewport_h == 983.0f);
	CHECK(d->dialog_x == 403.0f && d->dialog_y == 98.0f);
	CHECK(d->dialog_w == 1024.0f && d->dialog_h == 786.0f);
	CHECK(d->search_x == 413.0f && d->search_y == 112.0f);
	CHECK(d->search_w == 206.0f && d->search_h == 30.0f);
	CHECK(d->close_x == 1382.0f && d->close_y == 115.0f);
	CHECK(d->close_w == 28.0f && d->close_h == 28.0f);
	CHECK(d->header_x == 715.0f && d->header_y == 123.0f);
	CHECK(d->header_w == 624.0f && d->header_h == 28.0f);

	CHECK(d->pane_count == CSG_SET_TAB_COUNT);
	CHECK(d->control_count == 41u);
	CHECK(d->surface.node_count == 44u);
	CHECK(d->surface.node_count < CSG_VDOM_MAX_NODES);
	CHECK(d->surface.token_count == 21u);
	CHECK(d->surface.event_count == 42u);
	CHECK(d->pref_key_count == 22u);
	CHECK(d->anchor_count == 31u);
	CHECK(d->checklist_tab_count == 15u);
	CHECK(d->checklist_row_count == 110u);

	/* Verify Sync Chain is honestly marked DESIGN while live tabs are not */
	const csg_settings_pane_desc_t *gen = csg_uikit_settings_find_pane(CSG_SET_TAB_GENERAL);
	const csg_settings_pane_desc_t *sync = csg_uikit_settings_find_pane(CSG_SET_TAB_SYNC);
	CHECK(!gen->is_design);
	CHECK(sync->is_design);
	CHECK(strcmp(gen->label, "General") == 0);
	CHECK(strcmp(sync->label, "Sync Chain") == 0);

	/* Canonical default appearance ("christmas" + "threads") & all 37 real themes */
	const csg_default_appearance_t *def = csg_uikit_settings_default_appearance();
	CHECK(def != NULL);
	CHECK(strcmp(def->theme, "christmas") == 0);
	CHECK(strcmp(def->wallpaper, "threads") == 0);
	CHECK(strcmp(def->accent, "#e23a3a") == 0);
	CHECK(strcmp(def->bg, "#0c1f17") == 0);
	CHECK(strcmp(def->fg, "#fbf3e4") == 0);
	CHECK(strcmp(def->ribbon, "#e23a3a") == 0);
	CHECK(strcmp(def->pointer, "subtle") == 0);
	CHECK(def->glass == true);
	CHECK(strcmp(def->browser_tabs, "top") == 0);
	CHECK(strcmp(def->sidebar, "left") == 0);

	size_t theme_count = 0;
	const csg_theme_preset_desc_t *themes = csg_uikit_settings_theme_presets(&theme_count);
	CHECK(themes != NULL && theme_count == 38u);
	const csg_theme_preset_desc_t *tm = csg_uikit_settings_find_theme("tmobile-card");
	CHECK(tm != NULL && strcmp(tm->name, "tmobile-card") == 0);
	CHECK(strcmp(tm->bg, "#05000a") == 0 && strcmp(tm->accent, "#d6006c") == 0);
	CHECK(strcmp(tm->wallpaper, "tmobile-velvet") == 0);
	const csg_theme_preset_desc_t *xmas = csg_uikit_settings_find_theme("christmas");
	const csg_theme_preset_desc_t *pink = csg_uikit_settings_find_theme("pink");
	const csg_theme_preset_desc_t *tokyo = csg_uikit_settings_find_theme("tokyo");
	CHECK(strcmp(xmas->bg, "#0c1f17") == 0 && strcmp(xmas->accent, "#e23a3a") == 0 && strcmp(xmas->fg, "#fbf3e4") == 0);
	CHECK(strcmp(pink->bg, "#d9468f") == 0 && strcmp(pink->accent, "#ff2e93") == 0 && strcmp(pink->ribbon, "#ffffff") == 0);
	CHECK(strcmp(tokyo->bg, "#1a1b26") == 0 && strcmp(tokyo->accent, "#7aa2f7") == 0);

	/* Verify every pane's control slice is in bounds */
	size_t total_sliced = 0;
	for (size_t i = 0; i < d->pane_count; i++) {
		const csg_settings_pane_desc_t *p = &d->panes[i];
		CHECK((size_t)p->first_control + (size_t)p->control_count <= d->control_count);
		total_sliced += p->control_count;
	}
	CHECK(total_sliced == d->control_count);
}

static void test_vdom_mount_zero_alloc(void) {
	csg_vdom_t vdom;
	csg_vdom_init(&vdom, NULL, NULL);
	csg_vdom_begin_frame(&vdom);
	csg_vdom_mount_surface(&vdom, csg_uikit_settings_surface());
	uint32_t bytes = csg_vdom_commit(&vdom);

	CHECK(bytes > 0u);
	CHECK(vdom.alloc_count == 0u);
	const csg_uikit_surface_t *surf = csg_uikit_settings_surface();
	CHECK(csg_vdom_front(&vdom)->count == surf->node_count);
	for (size_t i = 0; i < surf->node_count; i++) {
		const csg_uikit_node_t *src = &surf->nodes[i];
		if (src->classes) {
			CHECK(strlen(src->classes) < CSG_VDOM_VAL_MAX);
		}
		bool matched = false;
		const csg_vdom_tree_t *tree = csg_vdom_front(&vdom);
		for (uint16_t j = 0; j < tree->count; j++) {
			if (tree->nodes[j].id == src->id) {
				matched = true;
				if (src->classes) {
					bool class_ok = false;
					for (uint8_t a = 0; a < tree->nodes[j].attr_count; a++) {
						if (strcmp(tree->nodes[j].attrs[a].key, "class") == 0 &&
						    strcmp(tree->nodes[j].attrs[a].val, src->classes) == 0) {
							class_ok = true;
							break;
						}
					}
					CHECK(class_ok);
				}
				break;
			}
		}
		CHECK(matched);
	}
	CHECK(csg_vdom_idle_tick(&vdom) == 0u);
	CHECK(vdom.alloc_count == 0u);
}

static void test_theme_and_account_usage_wiring(void) {
	csg_settings_state_t st;
	csg_settings_init_defaults(&st);
	st.open = true;

	csg_account_store_t store;
	csg_accounts_init(&store);
	int idx = -1;
	CHECK(csg_accounts_add(&store, "acct-darcy", "darcy@cantseegravity.dev", "Darcy Reed",
	                       "primary", "google", CSG_ROLE_PRIMARY, &idx));
	CHECK(idx >= 0 && idx < CSG_MAX_ACCOUNTS);
	csg_account_seed_default_models(&store.accounts[idx], 1700003600);
	CHECK(csg_accounts_add(&store, "acct-rot-1", "rot1@cantseegravity.dev", "Overflow 1",
	                       "rotation-1", "google", CSG_ROLE_ROTATION, &idx));

	/* Theme controls drive CSG_THEME_SNOW, DARCY_PINK, STOCK_DARK, STOCK_LIGHT */
	CHECK(csg_uikit_settings_handle_event(&st, &store, 1700000000, CSG_SET_EV_THEME_SNOW, NULL));
	CHECK(st.theme == CSG_THEME_SNOW && st.snow_over_chatbar == true);

	CHECK(csg_uikit_settings_handle_event(&st, &store, 1700000000, 9999u, NULL) == false);
	CHECK(csg_uikit_settings_handle_event(&st, &store, 1700000000, CSG_SET_EV_THEME_LIGHT, NULL));
	CHECK(st.theme == CSG_THEME_STOCK_LIGHT && st.snow_over_chatbar == false);

	CHECK(csg_uikit_settings_handle_event(&st, &store, 1700000000, CSG_SET_EV_THEME_DARK, NULL));
	CHECK(st.theme == CSG_THEME_STOCK_DARK && st.snow_over_chatbar == false);

	CHECK(csg_uikit_settings_handle_event(&st, &store, 1700000000, CSG_SET_EV_THEME_DARCY_PINK, NULL));
	CHECK(st.theme == CSG_THEME_DARCY_PINK && st.snow_over_chatbar == true);

	/* Usage JSON & HTML delegation to @infra's src/accounts/csg_usage_ui.c */
	char json_buf[4096];
	size_t jlen = csg_uikit_settings_render_usage_json(&store, 1700000000, json_buf, sizeof(json_buf));
	CHECK(jlen > 0u);
	CHECK(strstr(json_buf, "\"darcy@cantseegravity.dev\"") != NULL);
	CHECK(strstr(json_buf, "\"rotationPool\":{\"total\":1,\"active\":1") != NULL);

	char html_buf[4096];
	size_t hlen = csg_uikit_settings_render_usage_html(&store, 1700000000, html_buf, sizeof(html_buf));
	CHECK(hlen > 0u);
	CHECK(strstr(html_buf, "View Usage") != NULL);
	CHECK(strstr(html_buf, "Primary IDE") != NULL);

	/* Account primary switch */
	CHECK(csg_uikit_settings_handle_event(&st, &store, 1700000000, CSG_SET_EV_ACCOUNT_SET_PRIMARY, "acct-rot-1"));
	const csg_account_t *primary = csg_accounts_select_for_ide(&store);
	CHECK(primary != NULL && strcmp(primary->id, "acct-rot-1") == 0);

	/* Synced C/JS event enum IDs */
	CHECK(CSG_SET_EV_BROWSER_INTEGRATED_TOGGLE == 612);
	CHECK(CSG_SET_EV_BROWSER_STREAM_MODE == 613);
	CHECK(CSG_SET_EV_SYNC_OPEN_QR == 624);
	CHECK(CSG_SET_EV_ENV_CONNECT_DEVBOX == 628);
	CHECK(CSG_SET_EV_TAB_ACCOUNTS == 632);
	CHECK(CSG_SET_EV_TAB_MODS == 633);
	CHECK(CSG_SET_EV_TAB_MULTIMONITOR == 634);
	CHECK(CSG_SET_EV_TAB_COS == 635);
	CHECK(CSG_SET_EV_TAB_ENVIRONMENTS == 636);

	/* Additional event handler transitions & boundary checks */
	CHECK(csg_uikit_settings_handle_event(NULL, &store, 1700000000, CSG_SET_EV_CLOSE, NULL) == false);
	CHECK(csg_uikit_settings_handle_event(&st, &store, 1700000000, CSG_SET_EV_TAB_APPEARANCE, NULL));
	CHECK(st.active_tab == CSG_SET_TAB_APPEARANCE);
	CHECK(csg_uikit_settings_handle_event(&st, &store, 1700000000, CSG_SET_EV_SEARCH_INPUT, "theme"));
	CHECK(strcmp(st.search_query, "theme") == 0);
	bool prev_seasonal = st.seasonal_hat_toggle;
	CHECK(csg_uikit_settings_handle_event(&st, &store, 1700000000, CSG_SET_EV_SEASONAL_TOGGLE, NULL));
	CHECK(st.seasonal_hat_toggle == !prev_seasonal);
	bool prev_snow = st.snow_over_chatbar;
	CHECK(csg_uikit_settings_handle_event(&st, &store, 1700000000, CSG_SET_EV_SNOW_TOGGLE, NULL));
	CHECK(st.snow_over_chatbar == !prev_snow);
	bool prev_idle = st.low_idle_memory_mode;
	CHECK(csg_uikit_settings_handle_event(&st, &store, 1700000000, CSG_SET_EV_SYNC_LOW_IDLE, NULL));
	CHECK(st.low_idle_memory_mode == !prev_idle);
	bool prev_udp = st.udp_transport_primary;
	CHECK(csg_uikit_settings_handle_event(&st, &store, 1700000000, CSG_SET_EV_SYNC_UDP_PRIMARY, NULL));
	CHECK(st.udp_transport_primary == !prev_udp);
	CHECK(csg_uikit_settings_handle_event(&st, &store, 1700000000, CSG_SET_EV_CLOSE, NULL));
	CHECK(st.open == false);
	CHECK(strcmp(csg_uikit_settings_find_theme(NULL)->name, "christmas") == 0);
}

int main(void) {
	test_descriptor_rects_and_tables();
	test_vdom_mount_zero_alloc();
	test_theme_and_account_usage_wiring();
	printf("[PASS] test_uikit_settings (nodes=%zu controls=%zu panes=%zu tokens=%zu events=%zu prefs=%zu anchors=%zu tabs=%zu rows=%zu)\n",
	       csg_uikit_settings_surface()->node_count,
	       csg_uikit_settings_get_descriptor()->control_count,
	       csg_uikit_settings_get_descriptor()->pane_count,
	       csg_uikit_settings_surface()->token_count,
	       csg_uikit_settings_surface()->event_count,
	       csg_uikit_settings_get_descriptor()->pref_key_count,
	       csg_uikit_settings_get_descriptor()->anchor_count,
	       csg_uikit_settings_get_descriptor()->checklist_tab_count,
	       csg_uikit_settings_get_descriptor()->checklist_row_count);
	return 0;
}
