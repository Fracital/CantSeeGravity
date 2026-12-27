#include "uikit/onboarding/csg_uikit_onboarding.h"
#include "web/csg_vdom.h"

#include <math.h>
#include <stdio.h>
#include <string.h>

static int check_f(const char *name, float got, float want) {
	if (fabsf(got - want) > 0.05f) {
		fprintf(stderr, "FAIL %s: got %.2f want %.2f\n", name, (double)got, (double)want);
		return 1;
	}
	return 0;
}

int main(void) {
	const csg_uikit_surface_t *s = csg_uikit_onboarding_surface();
	if (!s || strcmp(s->name, "onboarding") != 0) {
		fprintf(stderr, "FAIL surface name\n");
		return 1;
	}
	if (s->node_count != 43u || s->token_count != 21u || s->event_count != 26u) {
		fprintf(stderr, "FAIL counts: nodes=%zu tokens=%zu events=%zu\n",
		        s->node_count, s->token_count, s->event_count);
		return 1;
	}

	/* 1. Verify parent_id integrity across all 57 nodes */
	for (size_t i = 0; i < s->node_count; i++) {
		uint16_t pid = s->nodes[i].parent_id;
		if (pid != 0u && csg_uikit_onboarding_find_node(pid) == NULL) {
			fprintf(stderr, "FAIL dangling parent_id=%u on node=%u\n", pid, s->nodes[i].id);
			return 1;
		}
	}

	/* 2. Verify synced rects: Holiday Hat Card, Interface Layout, and Banked Resets */
	const csg_uikit_node_t *holiday = csg_uikit_onboarding_find_node(CSG_ONB_NODE_HOLIDAY_CARD);
	const csg_uikit_node_t *got_it  = csg_uikit_onboarding_find_node(CSG_ONB_NODE_HOLIDAY_GOT_IT);
	const csg_uikit_node_t *layout  = csg_uikit_onboarding_find_node(CSG_ONB_NODE_LAYOUT_GROUP);
	const csg_uikit_node_t *banked  = csg_uikit_onboarding_find_node(CSG_ONB_NODE_BANKED_RESETS_CARD);
	if (!holiday || !got_it || !layout || !banked ||
	    check_f("holiday.x", holiday->x, 28.0f) ||
	    check_f("holiday.w", holiday->w, 1758.0f) ||
	    check_f("got_it.w", got_it->w, 46.56f) ||
	    check_f("layout.x", layout->x, 14.0f) ||
	    check_f("layout.w", layout->w, 1786.0f) ||
	    check_f("banked.w", banked->w, 1786.0f)) {
		return 1;
	}

	/* 3. Verify 7-step table, 8 pref keys, 5 updater IPC channels, 2 analytics RPCs */
	size_t step_count = 0, pref_count = 0, ipc_count = 0, rpc_count = 0;
	const csg_onboarding_step_t *steps = csg_uikit_onboarding_steps(&step_count);
	const csg_onb_pref_spec_t *pspecs  = csg_uikit_onboarding_pref_specs(&pref_count);
	const csg_updater_ipc_spec_t *ipcs = csg_uikit_onboarding_updater_ipc_specs(&ipc_count);
	const csg_analytics_rpc_spec_t *rpcs = csg_uikit_onboarding_analytics_rpcs(&rpc_count);
	if (!steps || step_count != 7u || !pspecs || pref_count != 8u ||
	    !ipcs || ipc_count != 5u || !rpcs || rpc_count != 2u) {
		fprintf(stderr, "FAIL table counts\n");
		return 1;
	}

	/* 4. Verify onboarding preferences read/write (updater-onboarding-0001..0008) */
	csg_onb_prefs_t prefs;
	csg_onb_prefs_init(&prefs);
	for (size_t i = 0; i < pref_count; i++) {
		if (!csg_onb_prefs_set(&prefs, pspecs[i].key, "true") ||
		    strcmp(csg_onb_prefs_get(&prefs, pspecs[i].key), "true") != 0) {
			fprintf(stderr, "FAIL pref %s\n", pspecs[i].key);
			return 1;
		}
	}

	/* 5. Verify auto-updater state machine (updater-onboarding-0009..0014, 0041) */
	csg_updater_machine_t up;
	csg_updater_init(&up, "2026.12.18.1048586977");
	if (strcmp(csg_updater_menu_label(up.state), "Check for Updates") != 0 ||
	    !csg_updater_check_for_updates(&up, true, "2026.12.25.1052000001") ||
	    up.state != CSG_UPDATER_AVAILABLE_FOR_DOWNLOAD ||
	    !csg_updater_apply(&up) ||
	    up.state != CSG_UPDATER_READY ||
	    strcmp(csg_updater_menu_label(up.state), "Restart to Update") != 0 ||
	    !csg_updater_quit_and_install(&up) ||
	    strcmp(up.current_version, "2026.12.25.1052000001") != 0) {
		fprintf(stderr, "FAIL updater state machine\n");
		return 1;
	}

	/* 6. Verify AnalyticsService RPC encoders + JSON escaping + truncation clamping */
	char rpc_buf[512];
	size_t r1 = csg_analytics_encode_command_usage("onboarding.complete", 1u, rpc_buf, sizeof(rpc_buf));
	if (r1 == 0u || strstr(rpc_buf, "RecordCommandUsage") == NULL) {
		fprintf(stderr, "FAIL RecordCommandUsage\n");
		return 1;
	}
	size_t r2 = csg_analytics_encode_cortex_trajectory("traj_001", 7u, true, rpc_buf, sizeof(rpc_buf));
	if (r2 == 0u || strstr(rpc_buf, "RecordCortexTrajectory") == NULL) {
		fprintf(stderr, "FAIL RecordCortexTrajectory\n");
		return 1;
	}
	size_t r3 = csg_analytics_encode_command_usage("a\"b\\c\nd\x01", 2u, rpc_buf, sizeof(rpc_buf));
	if (r3 == 0u || strstr(rpc_buf, "a\\\"b\\\\c\\nd\\u0001") == NULL) {
		fprintf(stderr, "FAIL JSON escape in RecordCommandUsage: %s\n", rpc_buf);
		return 1;
	}
	char tiny_buf[24];
	size_t r_trunc = csg_analytics_encode_cortex_trajectory("traj_overflow_test", 99u, true, tiny_buf, sizeof(tiny_buf));
	if (r_trunc >= sizeof(tiny_buf) || tiny_buf[sizeof(tiny_buf) - 1u] != '\0') {
		fprintf(stderr, "FAIL JSON truncation clamp: len=%zu cap=%zu\n", r_trunc, sizeof(tiny_buf));
		return 1;
	}

	/* 7. Verify WSL provisioning splash + HTML/XSS escaping + truncation clamping */
	csg_provision_splash_t splash;
	csg_provision_splash_init(&splash, "Ubuntu", true);
	csg_provision_splash_set_status(&splash, "Downloading language server...");
	char splash_html[512];
	size_t sh = csg_provision_splash_render_html(&splash, splash_html, sizeof(splash_html));
	if (sh == 0u || splash.width != 380u || splash.height != 150u ||
	    strstr(splash_html, "Setting up WSL: Ubuntu") == NULL ||
	    strstr(splash_html, "#131313") == NULL) {
		fprintf(stderr, "FAIL provision splash\n");
		return 1;
	}
	csg_provision_splash_t xss_splash;
	csg_provision_splash_init(&xss_splash, "<img src=x onerror=\"alert(1)\">", true);
	csg_provision_splash_set_status(&xss_splash, "<script>x&'y'</script>");
	size_t sh_xss = csg_provision_splash_render_html(&xss_splash, splash_html, sizeof(splash_html));
	if (sh_xss == 0u || strstr(splash_html, "<script>") != NULL || strstr(splash_html, "<img") != NULL ||
	    strstr(splash_html, "&lt;img src=x onerror=&quot;alert(1)&quot;&gt;") == NULL ||
	    strstr(splash_html, "&lt;script&gt;x&amp;&#39;y&#39;&lt;/script&gt;") == NULL) {
		fprintf(stderr, "FAIL HTML escape in provision splash: %s\n", splash_html);
		return 1;
	}
	size_t sh_trunc = csg_provision_splash_render_html(&xss_splash, tiny_buf, sizeof(tiny_buf));
	if (sh_trunc >= sizeof(tiny_buf) || tiny_buf[sizeof(tiny_buf) - 1u] != '\0') {
		fprintf(stderr, "FAIL HTML truncation clamp: len=%zu cap=%zu\n", sh_trunc, sizeof(tiny_buf));
		return 1;
	}
	csg_provision_splash_close(&splash);
	if (splash.visible) {
		fprintf(stderr, "FAIL provision splash close\n");
		return 1;
	}

	/* 8. Mount into csg_vdom_t and verify zero heap allocations + zero idle patch bytes */
	csg_vdom_t vdom;
	csg_vdom_init(&vdom, NULL, NULL);
	csg_vdom_begin_frame(&vdom);
	csg_vdom_mount_surface(&vdom, s);
	uint32_t patch_bytes = csg_vdom_commit(&vdom);
	if (patch_bytes == 0u || vdom.alloc_count != 0u || csg_vdom_idle_tick(&vdom) != 0u) {
		fprintf(stderr, "FAIL vdom mount/idle patch=%u allocs=%llu\n",
		        patch_bytes, (unsigned long long)vdom.alloc_count);
		return 1;
	}

	/* 9. Verify @infra accounts + usage bindings */
	csg_account_store_t store;
	csg_accounts_init(&store);
	int idx0 = -1, idx1 = -1;
	if (!csg_accounts_add(&store, "acct_1", "tickletickets@outlook.com", "Tickle Tipson",
	                      "personal", "google", CSG_ROLE_PRIMARY, &idx0) ||
	    !csg_accounts_add(&store, "acct_2", "rot1@example.com", "Rotation One",
	                      "work", "google", CSG_ROLE_ROTATION, &idx1)) {
		fprintf(stderr, "FAIL accounts_add\n");
		return 1;
	}
	csg_account_seed_default_models(&store.accounts[idx0], 1700010000);
	csg_account_seed_default_models(&store.accounts[idx1], 1700010000);
	if (!csg_uikit_onboarding_switch_primary_account(&store, "acct_2")) {
		fprintf(stderr, "FAIL switch_primary_account\n");
		return 1;
	}
	csg_account_t *a2 = csg_accounts_find(&store, "acct_2");
	a2->quotas[0].remaining_pct = 5.0;
	a2->quotas[0].banked_reset_available = true;
	if (!csg_uikit_onboarding_claim_banked_reset(&store, "acct_2", a2->quotas[0].model_id, 1700000000)) {
		fprintf(stderr, "FAIL claim_banked_reset\n");
		return 1;
	}
	char html_buf[8192];
	char json_buf[8192];
	size_t html_len = csg_uikit_onboarding_render_usage_html(&store, 1700000000, html_buf, sizeof(html_buf));
	size_t json_len = csg_uikit_onboarding_render_usage_json(&store, 1700000000, json_buf, sizeof(json_buf));
	if (html_len == 0u || json_len == 0u) {
		fprintf(stderr, "FAIL usage render\n");
		return 1;
	}

	printf("PASS test_uikit_onboarding nodes=%zu steps=%zu prefs=%zu ipcs=%zu rpcs=%zu tokens=%zu events=%zu patch_bytes=%u allocs=%llu\n",
	       s->node_count, step_count, pref_count, ipc_count, rpc_count,
	       s->token_count, s->event_count, patch_bytes, (unsigned long long)vdom.alloc_count);
	return 0;
}
