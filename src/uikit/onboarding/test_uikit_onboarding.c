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
	if (s->node_count != 37u || s->token_count != 21u || s->event_count != 17u) {
		fprintf(stderr, "FAIL counts: nodes=%zu tokens=%zu events=%zu\n",
		        s->node_count, s->token_count, s->event_count);
		return 1;
	}

	/* 1. Verify parent_id integrity across all 36 nodes */
	for (size_t i = 0; i < s->node_count; i++) {
		uint16_t pid = s->nodes[i].parent_id;
		if (pid != 0u && csg_uikit_onboarding_find_node(pid) == NULL) {
			fprintf(stderr, "FAIL dangling parent_id=%u on node=%u\n", pid, s->nodes[i].id);
			return 1;
		}
	}

	/* 2. Verify captured rects: Holiday Reset Gift (parity/dom/geometry.json[803..816]) */
	const csg_uikit_node_t *holiday = csg_uikit_onboarding_find_node(CSG_ONB_NODE_HOLIDAY_CARD);
	const csg_uikit_node_t *got_it  = csg_uikit_onboarding_find_node(CSG_ONB_NODE_HOLIDAY_GOT_IT);
	if (!holiday || !got_it || strcmp(got_it->text, "Got it") != 0) {
		fprintf(stderr, "FAIL holiday nodes\n");
		return 1;
	}
	if (check_f("holiday.x", holiday->x, 669.0f) ||
	    check_f("holiday.y", holiday->y, 833.0f) ||
	    check_f("holiday.w", holiday->w, 740.0f) ||
	    check_f("holiday.h", holiday->h, 104.0f) ||
	    check_f("got_it.w", got_it->w, 52.3f) ||
	    check_f("got_it.h", got_it->h, 24.0f)) {
		return 1;
	}

	/* 3. Verify captured rects: Interface Layout (08_settings_modal.json) & Account card */
	const csg_uikit_node_t *layout = csg_uikit_onboarding_find_node(CSG_ONB_NODE_LAYOUT_GROUP);
	const csg_uikit_node_t *acct   = csg_uikit_onboarding_find_node(CSG_ONB_NODE_ACCOUNT_CARD);
	if (!layout || !acct ||
	    check_f("layout.x", layout->x, 715.0f) ||
	    check_f("layout.w", layout->w, 624.0f) ||
	    check_f("acct.w", acct->w, 208.0f) ||
	    check_f("acct.h", acct->h, 48.0f)) {
		return 1;
	}

	/* 4. Verify data-driven onboarding step table (7 steps in exact main.js order) */
	size_t step_count = 0;
	const csg_onboarding_step_t *steps = csg_uikit_onboarding_steps(&step_count);
	const uint8_t want_order[7] = { 2u, 1u, 9u, 7u, 8u, 10u, 4u };
	if (!steps || step_count != 7u) {
		fprintf(stderr, "FAIL step_count=%zu\n", step_count);
		return 1;
	}
	for (size_t i = 0; i < step_count; i++) {
		if (steps[i].step_id != want_order[i]) {
			fprintf(stderr, "FAIL step[%zu]=%u want=%u\n", i, steps[i].step_id, want_order[i]);
			return 1;
		}
	}
	if (steps[2].provenance != CSG_ONB_PROVENANCE_CAPTURED ||
	    steps[0].provenance != CSG_ONB_PROVENANCE_DESIGN) {
		fprintf(stderr, "FAIL step provenance flags\n");
		return 1;
	}

	/* 5. Verify tokens match parity/css/custom_properties.json */
	const char *bg = csg_uikit_onboarding_find_token("--background");
	const char *pr = csg_uikit_onboarding_find_token("--primary");
	if (!bg || strcmp(bg, "#070708") != 0 || !pr || strcmp(pr, "#2F71E3") != 0) {
		fprintf(stderr, "FAIL tokens\n");
		return 1;
	}

	/* 6. Mount into csg_vdom_t and verify zero heap allocations + zero idle patch bytes */
	csg_vdom_t vdom;
	csg_vdom_init(&vdom, NULL, NULL);
	csg_vdom_begin_frame(&vdom);
	csg_vdom_mount_surface(&vdom, s);
	uint32_t patch_bytes = csg_vdom_commit(&vdom);
	if (patch_bytes == 0u || vdom.alloc_count != 0u) {
		fprintf(stderr, "FAIL vdom mount: patch_bytes=%u allocs=%llu\n",
		        patch_bytes, (unsigned long long)vdom.alloc_count);
		return 1;
	}
	if (csg_vdom_idle_tick(&vdom) != 0u || vdom.alloc_count != 0u) {
		fprintf(stderr, "FAIL vdom idle\n");
		return 1;
	}

	/* 7. Verify live bindings to @infra csg_accounts + csg_usage_ui */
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

	/* Switch primary account via onboarding binding */
	if (!csg_uikit_onboarding_switch_primary_account(&store, "acct_2")) {
		fprintf(stderr, "FAIL switch_primary_account\n");
		return 1;
	}
	const csg_account_t *ide = csg_uikit_onboarding_active_ide_account(&store);
	if (!ide || strcmp(ide->id, "acct_2") != 0) {
		fprintf(stderr, "FAIL active_ide_account\n");
		return 1;
	}

	/* Claim banked quota reset via onboarding binding */
	csg_account_t *a2 = csg_accounts_find(&store, "acct_2");
	if (!a2 || a2->quota_count == 0u) {
		fprintf(stderr, "FAIL seeded quotas\n");
		return 1;
	}
	a2->quotas[0].remaining_pct = 5.0;
	a2->quotas[0].banked_reset_available = true;
	if (!csg_uikit_onboarding_claim_banked_reset(&store, "acct_2", a2->quotas[0].model_id, 1700000000)) {
		fprintf(stderr, "FAIL claim_banked_reset\n");
		return 1;
	}
	if (a2->quotas[0].remaining_pct < 99.0) {
		fprintf(stderr, "FAIL banked reset did not restore quota\n");
		return 1;
	}

	/* Render View Usage HTML & JSON via @infra renderers */
	char html_buf[8192];
	char json_buf[8192];
	size_t html_len = csg_uikit_onboarding_render_usage_html(&store, 1700000000, html_buf, sizeof(html_buf));
	size_t json_len = csg_uikit_onboarding_render_usage_json(&store, 1700000000, json_buf, sizeof(json_buf));
	if (html_len == 0u || strstr(html_buf, "View Usage") == NULL || strstr(html_buf, "Rotation One") == NULL) {
		fprintf(stderr, "FAIL usage_render_html len=%zu\n", html_len);
		return 1;
	}
	if (json_len == 0u || strstr(json_buf, "\"primary\"") == NULL || strstr(json_buf, "\"rotationPool\"") == NULL) {
		fprintf(stderr, "FAIL usage_render_json len=%zu\n", json_len);
		return 1;
	}

	printf("PASS test_uikit_onboarding nodes=%zu steps=%zu tokens=%zu events=%zu patch_bytes=%u allocs=%llu usage_html=%zu usage_json=%zu\n",
	       s->node_count, step_count, s->token_count, s->event_count, patch_bytes,
	       (unsigned long long)vdom.alloc_count, html_len, json_len);
	return 0;
}
