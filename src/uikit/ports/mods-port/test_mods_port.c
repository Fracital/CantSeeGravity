#include "uikit/ports/mods-port/csg_mods_port.h"
#include "web/csg_vdom.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define CHECK(cond) do { \
	if (!(cond)) { \
		fprintf(stderr, "FAIL %s:%d: %s\n", __FILE__, __LINE__, #cond); \
		return 1; \
	} \
} while (0)

static bool dummy_restore_token_cb(void *ctx) {
	int *calls = (int *)ctx;
	if (calls) *calls += 1;
	return true;
}

int main(void) {
	/* 1. Verify all 15 KNOWN_MODS in exact customPatches.js:L58-L74 order */
	size_t mod_count = 0u;
	const csg_mp_mod_desc_t *mods = csg_mods_port_known_mods(&mod_count);
	CHECK(mod_count == 15u);
	CHECK(strcmp(mods[0].key, "accountSwitcher") == 0 && mods[0].custom_patches_line == 59u && mods[0].default_enabled);
	CHECK(strcmp(mods[11].key, "modelFallback") == 0 && mods[11].custom_patches_line == 70u && !mods[11].default_enabled);
	CHECK(strcmp(mods[14].key, "voiceAgent") == 0 && mods[14].custom_patches_line == 73u && mods[14].default_enabled);
	CHECK(csg_mods_port_find_mod("personaMod") == &mods[10]);
	CHECK(csg_mods_port_find_mod("nonexistent") == NULL);

	/* 2. Verify all 12 ASAR hook sites */
	size_t hook_count = 0u;
	const csg_mp_asar_hook_site_t *hooks = csg_mods_port_asar_hooks(&hook_count);
	CHECK(hook_count == 12u);
	CHECK(hooks[0].line == 434u && hooks[3].line == 253u && hooks[5].line == 1386u);

	/* 3. Verify getPatchesGate semantics (env=1, env=0, config patchesEnabled=false, all mods off, cache) */
	csg_mods_gate_reset();
	csg_mp_gate_input_t gi;
	memset(&gi, 0, sizeof(gi));
	gi.env_agy_patches_disabled = "1";
	csg_mp_gate_result_t gr = csg_mods_gate_eval(&gi);
	CHECK(gr.disabled && gr.reason_code == CSG_MP_GATE_DISABLED_ENV);
	CHECK(strcmp(gr.reason, "AGY_PATCHES_DISABLED=1") == 0);

	gi.env_agy_patches_disabled = "0";
	gi.has_config = true;
	gi.patches_enabled = false;
	gr = csg_mods_gate_eval(&gi);
	CHECK(!gr.disabled && gr.reason_code == CSG_MP_GATE_ENABLED);

	gi.env_agy_patches_disabled = "";
	gr = csg_mods_gate_eval(&gi);
	CHECK(gr.disabled && gr.reason_code == CSG_MP_GATE_DISABLED_CONFIG_FLAG);
	CHECK(strcmp(gr.reason, "patchesEnabled is false") == 0);

	gi.patches_enabled = true;
	gi.has_mods_object = true;
	gi.explicit_false_mask = (1u << 15u) - 1u;
	gr = csg_mods_gate_eval(&gi);
	CHECK(gr.disabled && gr.reason_code == CSG_MP_GATE_DISABLED_ALL_MODS_OFF);
	CHECK(strcmp(gr.reason, "all mods are off") == 0);

	/* Only 14 mods off -> still enabled */
	gi.explicit_false_mask = (1u << 14u) - 1u;
	gr = csg_mods_gate_eval(&gi);
	CHECK(!gr.disabled);

	/* Process cache check */
	csg_mods_gate_reset();
	gi.env_agy_patches_disabled = "1";
	CHECK(csg_mods_is_patches_disabled(&gi));
	gi.env_agy_patches_disabled = "0";
	CHECK(csg_mods_is_patches_disabled(&gi)); /* cached */
	csg_mods_gate_reset();
	CHECK(!csg_mods_is_patches_disabled(&gi));

	/* 4. Verify stripPersonaCustomModels */
	char out_buf[512];
	size_t out_len = 0u;
	const char *pb_persona =
		"version: 1\n"
		"custom_models_config: {\n"
		"  models: { id: \"persona:darcy\" note: \"escaped \\\"brace }\\\"\" }\n"
		"}\n"
		"theme: \"dark\"\n";
	CHECK(csg_mods_strip_persona_custom_models(pb_persona, out_buf, sizeof(out_buf), &out_len));
	CHECK(strcmp(out_buf, "version: 1\ntheme: \"dark\"\n") == 0);

	const char *pb_stock_only =
		"version: 1\n"
		"custom_models_config: {\n"
		"  models: { id: \"gemini-pro\" }\n"
		"}\n";
	CHECK(!csg_mods_strip_persona_custom_models(pb_stock_only, out_buf, sizeof(out_buf), &out_len));

	const char *pb_unbalanced = "custom_models_config: { id: \"minimax\" ";
	CHECK(!csg_mods_strip_persona_custom_models(pb_unbalanced, out_buf, sizeof(out_buf), &out_len));

	/* 5. Verify restoreStockAuthOnce idempotency */
	csg_mp_stock_restore_state_t rst;
	memset(&rst, 0, sizeof(rst));
	int cb_calls = 0;
	CHECK(csg_mods_restore_stock_auth_once(&rst, pb_persona, out_buf, sizeof(out_buf), &out_len, dummy_restore_token_cb, &cb_calls));
	CHECK(rst.restored && rst.pbtxt_scrubbed && rst.session_token_restored && cb_calls == 1);
	CHECK(!csg_mods_restore_stock_auth_once(&rst, pb_persona, out_buf, sizeof(out_buf), &out_len, dummy_restore_token_cb, &cb_calls));
	CHECK(cb_calls == 1);

	/* 6. Verify applyLanguageServerGoEnv precedence */
	csg_mp_go_env_t go_env;
	memset(&go_env, 0, sizeof(go_env));
	csg_mods_apply_ls_go_env(&go_env, NULL, NULL);
	CHECK(strcmp(go_env.gomemlimit, "12GiB") == 0);
	CHECK(strcmp(go_env.gogc, "50") == 0);

	memset(&go_env, 0, sizeof(go_env));
	csg_mods_apply_ls_go_env(&go_env, "8GiB", "80");
	CHECK(strcmp(go_env.gomemlimit, "8GiB") == 0);
	CHECK(strcmp(go_env.gogc, "80") == 0);

	/* 7. Verify buildOnboardingSuppressionPatch */
	csg_mp_onboarding_patch_t op;
	csg_mods_build_onboarding_patch(&op, "darcy@example.com", true, false);
	CHECK(strcmp(op.welcome_modal_seen, "true") == 0);
	CHECK(strcmp(op.last_login_is_gcp_tos, "true") == 0);
	CHECK(strcmp(op.run_in_background, "true") == 0);
	CHECK(strcmp(op.last_login_username, "darcy@example.com") == 0);

	/* 8. Verify extractSafeHubPath & isPatchableHubUrl */
	char hub_path[128];
	CHECK(csg_mods_extract_safe_hub_path("http://127.0.0.1:4123/chat/abc?tab=1#top", hub_path, sizeof(hub_path)));
	CHECK(strcmp(hub_path, "/chat/abc?tab=1") == 0);
	CHECK(!csg_mods_extract_safe_hub_path("http://127.0.0.1:4123/onboarding/step1", hub_path, sizeof(hub_path)));
	CHECK(!csg_mods_extract_safe_hub_path("https://example.com/chat", hub_path, sizeof(hub_path)));
	CHECK(csg_mods_is_patchable_hub_url("http://127.0.0.1:4123/"));
	CHECK(!csg_mods_is_patchable_hub_url("about:blank"));

	/* 9. Verify seasonal date window, 14 anchors, and 4 Kali (OURS) surfaces */
	CHECK(csg_mods_seasonal_date_active(2026, 11, 25));
	CHECK(csg_mods_seasonal_date_active(2027, 0, 1));
	CHECK(!csg_mods_seasonal_date_active(2027, 0, 2));
	CHECK(csg_mods_seasonal_feature_active(true, true, 2025, 5, 10));
	CHECK(!csg_mods_seasonal_feature_active(false, true, 2026, 11, 25));
	CHECK(csg_mods_decode_seasonal_touches(NULL));
	CHECK(!csg_mods_decode_seasonal_touches("false"));

	size_t seasonal_count = 0u;
	const csg_mp_seasonal_anchor_t *s_anchors = csg_mods_port_seasonal_anchors(&seasonal_count);
	CHECK(seasonal_count == 14u);
	CHECK(strcmp(s_anchors[0].test_id, "seasonal-touches-setting-row") == 0);

	size_t kali_count = 0u;
	const csg_mp_kali_surface_t *kali = csg_mods_port_kali_surfaces(&kali_count);
	CHECK(kali_count == 4u);
	for (size_t i = 0u; i < kali_count; ++i) {
		CHECK(!kali[i].is_stock);
		CHECK(strcmp(kali[i].origin_tag, "OURS (DESIGN)") == 0);
	}
	CHECK(csg_mods_kali_scope_validate("api.staging.local", "staging.local"));
	CHECK(!csg_mods_kali_scope_validate("evil.com", "staging.local"));
	CHECK(!csg_mods_kali_scope_validate("evil:80.staging.local", "staging.local"));
	CHECK(!csg_mods_kali_scope_validate("*.staging.local", "staging.local"));
	CHECK(!csg_mods_kali_scope_validate("", "staging.local"));

	/* 10. Verify runtime state & VDOM surface registration (id 11, events 2200-2299) with zero heap allocation */
	csg_mp_runtime_t rt;
	csg_mods_runtime_init(&rt);
	CHECK(csg_mods_runtime_is_mod_enabled(&rt, CSG_MP_MOD_ACCOUNT_SWITCHER));
	CHECK(!csg_mods_runtime_is_mod_enabled(&rt, CSG_MP_MOD_MODEL_FALLBACK));
	CHECK(!csg_mods_runtime_is_stock_mode(&rt, NULL));
	CHECK(csg_mods_runtime_handle_event(&rt, CSG_MP_EV_RESET_TO_STOCK, 0u));
	CHECK(csg_mods_runtime_is_stock_mode(&rt, NULL));
	CHECK(!csg_mods_runtime_handle_event(&rt, CSG_MP_EV_KALI_VERIFY_SCOPE, 0u));
	CHECK(!rt.kali_scope_verified);

	static csg_vdom_t vdom;
	csg_vdom_init(&vdom, NULL, NULL);
	const csg_uikit_surface_t *surf = csg_mods_port_surface();
	CHECK(csg_vdom_register_surface((csg_uikit_surface_id_t)CSG_MP_SURFACE_ID, surf));
	CHECK(csg_vdom_get_surface((csg_uikit_surface_id_t)CSG_MP_SURFACE_ID) == surf);
	csg_vdom_begin_frame(&vdom);
	CHECK(csg_vdom_mount_registered(&vdom, (csg_uikit_surface_id_t)CSG_MP_SURFACE_ID));
	uint32_t patch_bytes = csg_vdom_commit(&vdom);
	CHECK(patch_bytes > 0u);
	CHECK(vdom.alloc_count == 0u);
	CHECK(csg_vdom_front(&vdom)->count == surf->node_count);

	printf("PASS test_mods_port surface_id=%u mods=%zu hooks=%zu seasonal=%zu kali=%zu nodes=%zu tokens=%zu events=%zu patch_bytes=%u allocs=%llu\n",
		CSG_MP_SURFACE_ID, mod_count, hook_count, seasonal_count, kali_count,
		surf->node_count, surf->token_count, surf->event_count, patch_bytes,
		(unsigned long long)vdom.alloc_count);
	return 0;
}
