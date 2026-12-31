#include "uikit/modelpop/csg_uikit_modelpop.h"

#include "adapter/csg_tool_adapter.h"
#include "import/csg_import.h"
#include "providers/csg_provider.h"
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
	return fabsf(a - b) < 0.05f;
}

static uint32_t g_events_received = 0u;
static void on_vdom_ev(void *user, uint16_t node_id, uint16_t handler_id,
                       csg_dom_event_type_t type, const char *payload, size_t len) {
	(void)user;
	(void)node_id;
	(void)handler_id;
	(void)type;
	(void)payload;
	(void)len;
	g_events_received += 1u;
}

static void test_descriptor_and_rects(void) {
	const csg_uikit_modelpop_desc_t *desc = csg_uikit_modelpop_descriptor();
	const csg_uikit_surface_t *surf = csg_uikit_modelpop_surface();

	CHECK(desc != NULL);
	CHECK(surf != NULL);
	CHECK(desc->surface == surf);
	CHECK(desc->abi_version == CSG_UIKIT_MODELPOP_ABI_VERSION);
	CHECK(feq(desc->viewport_w, 1829.0f) && feq(desc->viewport_h, 983.0f));
	CHECK(strcmp(surf->name, "modelpop") == 0);
	CHECK(surf->node_count == 67u);
	CHECK(surf->token_count == 16u);
	CHECK(surf->event_count == 26u);

	/* Verify exact captured rects from geometry.json and menu captures */
	CHECK(strcmp(surf->nodes[1].dom_id, "csg-model-selector-trigger") == 0);
	CHECK(feq(surf->nodes[1].x, 690.0f) && feq(surf->nodes[1].y, 916.0f) &&
	      feq(surf->nodes[1].w, 227.7f) && feq(surf->nodes[1].h, 28.0f));

	CHECK(strcmp(surf->nodes[2].dom_id, "csg-model-selector-panel") == 0);
	CHECK(feq(surf->nodes[2].x, 690.0f) && feq(surf->nodes[2].y, 690.0f) &&
	      feq(surf->nodes[2].w, 354.0f) && feq(surf->nodes[2].h, 222.0f));

	CHECK(strcmp(surf->nodes[20].dom_id, "csg-exec-mode-trigger") == 0);
	CHECK(feq(surf->nodes[20].x, 1307.3f) && feq(surf->nodes[20].y, 916.0f) &&
	      feq(surf->nodes[20].w, 78.7f) && feq(surf->nodes[20].h, 28.0f));

	CHECK(strcmp(surf->nodes[21].dom_id, "csg-exec-mode-menu") == 0);
	CHECK(feq(surf->nodes[21].x, 980.0f) && feq(surf->nodes[21].y, 737.0f) &&
	      feq(surf->nodes[21].w, 406.0f) && feq(surf->nodes[21].h, 173.0f));

	CHECK(desc->builtin_count == 9u);
	CHECK(desc->exec_mode_count == 3u);
	CHECK(desc->default_detected_count == 17u);

	/* Family icons: Antigravity is PARITY (csg-icon-72); all 15 families carry real inline SVG paths at 14x14 / 6px gap */
	CHECK(desc->family_count == (size_t)CSG_FAMILY_COUNT);
	CHECK(feq(CSG_MODELPOP_ICON_BOX_PX, 14.0f) && feq(CSG_MODELPOP_ICON_GAP_PX, 6.0f));
	for (size_t i = 0; i < desc->family_count; ++i) {
		const csg_model_family_icon_t *fi = csg_modelpop_family_get((csg_model_family_id_t)i);
		CHECK(fi != NULL);
		CHECK(fi->view_box != NULL && fi->view_box[0] != '\0');
		CHECK(fi->svg_path != NULL && fi->svg_path[0] == 'M');
	}
	const csg_model_family_icon_t *agy = csg_modelpop_family_get(CSG_FAMILY_ANTIGRAVITY);
	CHECK(agy != NULL && agy->status == CSG_MODEL_ICON_PARITY);
	CHECK(agy->sprite_icon_id != NULL && strcmp(agy->sprite_icon_id, "csg-icon-72") == 0);

	const csg_model_family_icon_t *gem = csg_modelpop_family_get(CSG_FAMILY_GOOGLE);
	CHECK(gem != NULL && gem->status == CSG_MODEL_ICON_DESIGN && gem->sprite_icon_id == NULL);

	const csg_model_family_icon_t *cl = csg_modelpop_family_get(CSG_FAMILY_ANTHROPIC);
	CHECK(cl != NULL && cl->status == CSG_MODEL_ICON_DESIGN && cl->sprite_icon_id == NULL);

	printf("[PASS] test_descriptor_and_rects (%zu nodes, %zu tokens, %zu events, %zu families)\n",
	       surf->node_count, surf->token_count, surf->event_count, desc->family_count);
}

static void test_vdom_mount_zero_alloc(void) {
	static csg_vdom_t vdom;
	const csg_uikit_surface_t *surf = csg_uikit_modelpop_surface();

	csg_vdom_init(&vdom, on_vdom_ev, NULL);
	csg_vdom_begin_frame(&vdom);
	csg_vdom_mount_surface(&vdom, surf);
	size_t patch_len = csg_vdom_commit(&vdom);
	CHECK(patch_len > 0u);
	CHECK(csg_vdom_front(&vdom)->count == surf->node_count);
	CHECK(vdom.alloc_count == 0u);
	CHECK(csg_vdom_idle_tick(&vdom) == 0u);

	/* Dispatch click on model picker trigger node 601 */
	g_events_received = 0u;
	csg_vdom_dispatch_event(&vdom, 601u, CSG_EV_CLICK, "", 0u);
	CHECK(g_events_received == 1u);

	printf("[PASS] test_vdom_mount_zero_alloc (mounted %u nodes, patch=%zu bytes, allocs=%llu)\n",
	       (unsigned)csg_vdom_front(&vdom)->count, patch_len,
	       (unsigned long long)vdom.alloc_count);
}

static void test_adapter_bridge_and_add_remove(void) {
	const csg_uikit_modelpop_desc_t *desc = csg_uikit_modelpop_descriptor();
	static csg_imported_model_t imported[17];
	static csg_custom_model_registry_t reg;
	static csg_modelpop_state_t state;

	memset(imported, 0, sizeof(imported));
	for (size_t i = 0; i < desc->default_detected_count; ++i) {
		snprintf(imported[i].model_name, sizeof(imported[i].model_name), "%s",
		         desc->default_detected[i].model_name);
		snprintf(imported[i].display_name, sizeof(imported[i].display_name), "%s",
		         desc->default_detected[i].display_name);
		snprintf(imported[i].api_provider, sizeof(imported[i].api_provider), "%s",
		         desc->default_detected[i].api_provider);
		imported[i].max_tokens = 200000u;
		imported[i].max_output_tokens = 32768u;
		imported[i].supports_tool_calls = true;
		imported[i].supports_thinking = true;
	}

	csg_adapter_custom_registry_init(&reg);
	size_t registered = csg_adapter_register_imported_models(&reg, imported, 17u);
	CHECK(registered == 17u);

	csg_modelpop_state_init(&state);
	size_t synced = csg_modelpop_sync_from_adapter(&state, &reg);
	CHECK(synced == 17u);
	CHECK(csg_modelpop_count_enabled(&state) == 17u);

	/* Verify exact provider distribution: 12 minimax-code, 1 opencode, 4 antigravity */
	const csg_modelpop_detected_model_t *bucket[32];
	CHECK(csg_modelpop_list_by_provider(&state, CSG_PROVIDER_MINIMAX_CODE, bucket, 32u) == 12u);
	CHECK(csg_modelpop_list_by_provider(&state, CSG_PROVIDER_OPENCODE, bucket, 32u) == 1u);
	CHECK(csg_modelpop_list_by_provider(&state, CSG_PROVIDER_ANTIGRAVITY, bucket, 32u) == 4u);

	/* Verify family classification */
	const csg_modelpop_detected_model_t *m4 =
		csg_modelpop_find_detected(&state, "persona:raw@minimax:MiniMax-M4");
	CHECK(m4 != NULL && m4->family_id == CSG_FAMILY_MINIMAX && m4->enabled);

	const csg_modelpop_detected_model_t *ds =
		csg_modelpop_find_detected(&state, "persona:raw@opencode:deepseek-v4.1-flash-free");
	CHECK(ds != NULL && ds->family_id == CSG_FAMILY_DEEPSEEK &&
	      ds->provider_id == CSG_PROVIDER_OPENCODE);

	const csg_modelpop_detected_model_t *gpt =
		csg_modelpop_find_detected(&state, "persona:raw@chatgpt:gpt-6-luna");
	CHECK(gpt != NULL && gpt->family_id == CSG_FAMILY_OPENAI &&
	      gpt->provider_id == CSG_PROVIDER_ANTIGRAVITY);

	/* Select custom model, then remove it and verify fallback to orchestrator */
	CHECK(csg_modelpop_select_model(&state, "persona:raw@minimax:MiniMax-M4"));
	CHECK(strcmp(state.selected_model_id, "persona:raw@minimax:MiniMax-M4") == 0);

	CHECK(csg_modelpop_remove_model(&state, "persona:raw@minimax:MiniMax-M4"));
	CHECK(csg_modelpop_count_enabled(&state) == 16u);
	CHECK(strcmp(state.selected_model_id, "orchestrator-gemini-neon-medium") == 0);
	CHECK(!csg_modelpop_select_model(&state, "persona:raw@minimax:MiniMax-M4"));

	/* Re-syncing from adapter preserves disabled state for removed model */
	csg_modelpop_sync_from_adapter(&state, &reg);
	CHECK(csg_modelpop_count_enabled(&state) == 16u);

	/* Re-add model */
	CHECK(csg_modelpop_add_model(&state, "persona:raw@minimax:MiniMax-M4"));
	CHECK(csg_modelpop_count_enabled(&state) == 17u);
	CHECK(csg_modelpop_select_model(&state, "persona:raw@minimax:MiniMax-M4"));

	/* Dynamic orchestrator base model and kali persona target selection */
	CHECK(csg_modelpop_select_model(&state, "orchestrator:gemini-carbon"));
	CHECK(strcmp(state.selected_model_id, "orchestrator:gemini-carbon") == 0);
	CHECK(csg_modelpop_select_model(&state, "persona:kali-catgirl@native:gemini-4-carbon"));
	CHECK(strcmp(state.selected_model_id, "persona:kali-catgirl@native:gemini-4-carbon") == 0);

	/* Effort and execution mode transitions */
	csg_modelpop_set_effort(&state, CSG_EFFORT_HIGH);
	CHECK(strcmp(csg_modelpop_effort_label(state.effort), "High") == 0);
	csg_modelpop_set_exec_mode(&state, CSG_EXEC_MODE_AUTO);
	CHECK(strcmp(csg_modelpop_exec_mode_get(state.exec_mode)->label, "Auto") == 0);

	printf("[PASS] test_adapter_bridge_and_add_remove (17 models: 12 minimax-code, 1 opencode, 4 antigravity)\n");
}

int main(void) {
	test_descriptor_and_rects();
	test_vdom_mount_zero_alloc();
	test_adapter_bridge_and_add_remove();
	printf("ALL modelpop C11 tests passed.\n");
	return 0;
}
