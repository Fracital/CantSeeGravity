#undef NDEBUG
#include "csg_uikit_composer.h"

#include <assert.h>
#include <math.h>
#include <stdio.h>
#include <string.h>

static bool approx(float a, float b) {
	return fabsf(a - b) < 0.05f;
}

static void noop_event(void *user, uint16_t node_id, uint16_t handler_id,
                       csg_dom_event_type_t type, const char *payload, size_t len) {
	(void)user;
	(void)node_id;
	(void)handler_id;
	(void)type;
	(void)payload;
	(void)len;
}

int main(void) {
	const csg_uikit_composer_desc_t *desc = csg_uikit_composer_descriptor();
	const csg_uikit_surface_t *surf = csg_uikit_composer_surface();

	assert(desc != NULL);
	assert(surf == &desc->surface);
	assert(strcmp(surf->name, "composer") == 0);
	assert(surf->node_count == 40u);
	assert(surf->token_count == 16u);
	assert(surf->event_count == 14u);
	assert(desc->menu_count == 5u);

	/* Verify exact captured rects from parity/dom/geometry.json */
	assert(approx(desc->layout.viewport_w, 1829.0f));
	assert(approx(desc->layout.viewport_h, 983.0f));
	assert(approx(desc->layout.surface_composer.x, 655.0f));
	assert(approx(desc->layout.surface_composer.y, 833.0f));
	assert(approx(desc->layout.surface_composer.w, 768.0f));
	assert(approx(desc->layout.surface_composer.h, 118.0f));
	assert(approx(desc->layout.snow_canvas.x, 639.0f));
	assert(approx(desc->layout.snow_canvas.y, 732.0f));
	assert(approx(desc->layout.snow_canvas.w, 800.0f));
	assert(approx(desc->layout.snow_canvas.h, 124.0f));
	assert(approx(desc->layout.message_input.x, 660.0f));
	assert(approx(desc->layout.message_input.y, 874.0f));
	assert(approx(desc->layout.message_input.w, 758.0f));
	assert(approx(desc->layout.message_input.h, 40.0f));
	assert(approx(desc->layout.add_context_btn.x, 662.0f));
	assert(approx(desc->layout.add_context_btn.y, 916.0f));
	assert(approx(desc->layout.model_picker_btn.x, 690.0f));
	assert(approx(desc->layout.model_picker_btn.w, 227.7f));
	assert(approx(desc->layout.mode_picker_btn.x, 1307.3f));
	assert(approx(desc->layout.mode_picker_btn.w, 78.7f));
	assert(approx(desc->layout.send_btn.x, 1388.0f));
	assert(approx(desc->layout.send_btn.w, 28.0f));

	/* Verify valid parent-child tree order */
	assert(surf->nodes[0].id == CSG_COMPOSER_NODE_DOCK);
	assert(surf->nodes[0].parent_id == 0u);
	for (size_t i = 1; i < surf->node_count; i++) {
		bool found_parent = false;
		for (size_t j = 0; j < i; j++) {
			if (surf->nodes[j].id == surf->nodes[i].parent_id) {
				found_parent = true;
				break;
			}
		}
		assert(found_parent);
	}

	/* Verify VDOM mount via csg_vdom_mount_surface() with zero heap allocations & zero idle patches */
	csg_vdom_t vdom;
	csg_vdom_init(&vdom, noop_event, NULL);
	csg_vdom_begin_frame(&vdom);
	csg_vdom_mount_surface(&vdom, surf);
	uint32_t patch_bytes = csg_vdom_commit(&vdom);
	assert(patch_bytes > 0u);
	assert(vdom.alloc_count == 0u);
	assert(csg_vdom_front(&vdom)->count == surf->node_count);

	/* Ensure zero silent VDOM attribute truncation across all mounted nodes */
	const csg_vdom_tree_t *front = csg_vdom_front(&vdom);
	for (size_t i = 0; i < surf->node_count; i++) {
		const csg_uikit_node_t *spec = &surf->nodes[i];
		size_t cls_len = spec->classes ? strlen(spec->classes) : 0u;
		assert(cls_len < CSG_VDOM_VAL_MAX);
		bool found_node = false;
		for (uint32_t j = 0; j < front->count; j++) {
			const csg_vdom_node_t *vn = &front->nodes[j];
			if (vn->id == spec->id) {
				found_node = true;
				if (cls_len > 0u) {
					bool found_cls = false;
					for (uint8_t k = 0; k < vn->attr_count; k++) {
						if (strcmp(vn->attrs[k].key, "class") == 0) {
							assert(strcmp(vn->attrs[k].val, spec->classes) == 0);
							found_cls = true;
							break;
						}
					}
					assert(found_cls);
				}
				break;
			}
		}
		assert(found_node);
	}

	for (int i = 0; i < 100; i++) {
		assert(csg_vdom_idle_tick(&vdom) == 0u);
	}
	assert(vdom.alloc_count == 0u);

	/* Verify real C snow engine binding (CSG_THEME_SNOW, snow_default_on=1, seasonal_hat=false) */
	assert(desc->snow.snow_theme == CSG_THEME_SNOW);
	assert(desc->snow.snow_default_on == 1u);
	assert(desc->snow.seasonal_hat_default == 0u);
	assert(csg_theme_get(CSG_THEME_SNOW)->snow_default_on == 1u);

	csg_snow_state_t snow;
	csg_uikit_composer_snow_bind(&snow, CSG_THEME_SNOW, 0x20261225u);
	assert(snow.enabled == true);
	assert(snow.seasonal_hat == false);
	assert(snow.flake_count == CSG_SNOW_MAX_FLAKES);

	assert(csg_snow_step(&snow, 0.016f) == true);
	float xyra[CSG_SNOW_MAX_FLAKES * 4u];
	uint32_t packed = csg_uikit_composer_snow_pack(&snow, xyra, CSG_SNOW_MAX_FLAKES);
	assert(packed == snow.active_flakes);
	assert(packed >= 20u && packed <= CSG_SNOW_MAX_FLAKES);
	for (uint32_t i = 0; i < packed; i++) {
		float x = xyra[i * 4u + 0u];
		float y = xyra[i * 4u + 1u];
		float r = xyra[i * 4u + 2u];
		float a = xyra[i * 4u + 3u];
		assert(isfinite(x) && isfinite(y) && isfinite(r) && isfinite(a));
		assert(x >= 655.0f && x <= 655.0f + 768.0f);
		assert(r > 0.0f && a > 0.0f && a <= 1.0f);
	}

	/* Switching to stock-dark disables snow (not an always-on overlay) */
	csg_uikit_composer_snow_set_theme(&snow, CSG_THEME_STOCK_DARK);
	assert(snow.enabled == false);
	assert(csg_uikit_composer_snow_pack(&snow, xyra, CSG_SNOW_MAX_FLAKES) == 0u);

	/* Optional seasonal hat toggle works only when explicitly requested */
	csg_uikit_composer_snow_set_hat(&snow, true);
	assert(snow.seasonal_hat == true);
	csg_uikit_composer_snow_set_hat(&snow, false);
	assert(snow.seasonal_hat == false);

	/* Scope (folder/branch) header shows ONLY on new_conversation with no active conversation */
	assert(csg_uikit_composer_show_scope_header(CSG_COMPOSER_VIEW_HOME, false) == false);
	assert(csg_uikit_composer_show_scope_header(CSG_COMPOSER_VIEW_NEW_CONVERSATION, false) == true);
	assert(csg_uikit_composer_show_scope_header(CSG_COMPOSER_VIEW_NEW_CONVERSATION, true) == false);
	assert(csg_uikit_composer_show_scope_header(CSG_COMPOSER_VIEW_CONVERSATION, false) == false);
	assert(csg_uikit_composer_show_scope_header(CSG_COMPOSER_VIEW_CONVERSATION, true) == false);

	/* All 212 checklist parity anchors registered in static const table */
	assert(csg_uikit_composer_parity_anchor_count() == 212u);
	assert(strcmp(csg_uikit_composer_parity_anchor_row_id(0u), "composer-0001") == 0);
	assert(strcmp(csg_uikit_composer_parity_anchor_row_id(211u), "composer-0212") == 0);
	assert(csg_uikit_composer_parity_anchor_testid(212u) == NULL);

	printf("[test_uikit_composer] PASS: nodes=%zu tokens=%zu events=%zu menus=%zu patch=%uB snow_flakes=%u allocs=0\n",
	       surf->node_count, surf->token_count, surf->event_count, desc->menu_count,
	       patch_bytes, packed);
	return 0;
}
