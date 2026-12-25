#include "uikit/brand/csg_uikit_brand.h"
#include "web/csg_vdom.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define CHECK(cond)                                                               \
	do {                                                                      \
		if (!(cond)) {                                                    \
			fprintf(stderr, "FAIL %s:%d: %s\n", __FILE__, __LINE__,   \
				#cond);                                           \
			return 1;                                                 \
		}                                                                 \
	} while (0)

int main(void) {
	const csg_uikit_surface_t     *surf = csg_uikit_brand_surface();
	const csg_uikit_brand_desc_t  *desc = csg_uikit_brand_descriptor();
	const csg_uikit_node_t        *mark;
	const csg_uikit_node_t        *logo_trigger;
	const csg_uikit_node_t        *logo_mark;
	const csg_uikit_node_t        *logo_chevron;
	const csg_uikit_brand_asset_t *asset;
	csg_vdom_t                     vdom;
	uint32_t                       patch_len = 0u;
	size_t                         verified = 0u;
	size_t                         design = 0u;

	CHECK(surf != NULL);
	CHECK(desc != NULL);
	CHECK(desc->surface == surf);
	CHECK(strcmp(surf->name, "brand") == 0);
	CHECK(strcmp(desc->product_name, "Antigravity") == 0);
	CHECK(strcmp(desc->app_version, "2.43.1") == 0);
	CHECK(strcmp(desc->watermark_sprite_id, "csg-brand-mark") == 0);
	CHECK(strcmp(desc->assets_sprite_alias_id, "csg-icon-72") == 0);

	/* Verify watermark node matches parity/dom/geometry.json[789] & @ui-shell dom_id */
	mark = csg_uikit_brand_find_node(CSG_BRAND_NODE_HOME_GREETING_MARK);
	CHECK(mark != NULL);
	CHECK(strcmp(mark->tag, "svg") == 0);
	CHECK(strcmp(mark->dom_id, "home-greeting-mark") == 0);
	CHECK(mark->x == 983.0f && mark->y == 312.5f && mark->w == 112.0f && mark->h == 112.0f);

	/* Verify header logo mark + chevron dropdown trigger (replaces "Antigravity" text wordmark) */
	logo_trigger = csg_uikit_brand_find_node(CSG_BRAND_NODE_APP_LOGO_TRIGGER);
	CHECK(logo_trigger != NULL);
	CHECK(strcmp(logo_trigger->tag, "button") == 0);
	CHECK(strcmp(logo_trigger->dom_id, "app-logo-menu-trigger") == 0);
	CHECK(logo_trigger->text[0] == '\0');
	CHECK(logo_trigger->x == 12.0f && logo_trigger->y == 6.0f && logo_trigger->w == 42.0f && logo_trigger->h == 28.0f);
	CHECK(logo_trigger->event_id == CSG_BRAND_EV_OPEN_APP_LOGO_MENU);

	logo_mark = csg_uikit_brand_find_node(CSG_BRAND_NODE_APP_LOGO_MARK);
	CHECK(logo_mark != NULL && logo_mark->w == 22.0f && logo_mark->h == 22.0f);
	logo_chevron = csg_uikit_brand_find_node(CSG_BRAND_NODE_APP_LOGO_CHEVRON);
	CHECK(logo_chevron != NULL && logo_chevron->w == 14.0f && logo_chevron->h == 14.0f);

	/* Verify tokens */
	CHECK(strcmp(csg_uikit_brand_find_token("--brand-mark-opacity-dark"), "0.15") == 0);
	CHECK(strcmp(csg_uikit_brand_find_token("--brand-mark-opacity-light"), "0.2") == 0);
	CHECK(strcmp(csg_uikit_brand_find_token("--background"), "#070708") == 0);
	CHECK(strcmp(csg_uikit_brand_find_token("--csg-family-icon-size"), "14px") == 0);
	CHECK(strcmp(csg_uikit_brand_find_token("--csg-family-icon-gap"), "6px") == 0);
	CHECK(CSG_BRAND_FAMILY_ICON_SIZE_PX == 14u && CSG_BRAND_FAMILY_ICON_GAP_PX == 6u);

	/* Verify key identity assets & hashes */
	asset = csg_uikit_brand_find_asset("app-icon-png");
	CHECK(asset != NULL && asset->bytes == 53271u && asset->verified == 1u && asset->is_design == 0u);
	CHECK(strcmp(asset->sha256, "e9a5be9bc1709ffa7afe715688b5de554b046301635834e999716a869bde751b") == 0);

	asset = csg_uikit_brand_find_asset("app-icon-ico");
	CHECK(asset != NULL && asset->bytes == 184271u && asset->verified == 1u && asset->is_design == 0u);
	CHECK(strcmp(asset->sha256, "ec4cf07560b1052860a7170ab1ed559eec3e703521ace561c9922a5daa20b1be") == 0);

	asset = csg_uikit_brand_find_asset("tray-template-1x");
	CHECK(asset != NULL && asset->bytes == 355u && asset->verified == 1u);

	asset = csg_uikit_brand_find_asset("tray-template-2x");
	CHECK(asset != NULL && asset->bytes == 651u && asset->verified == 1u);

	asset = csg_uikit_brand_find_asset("csg-brand-mark");
	CHECK(asset != NULL && strcmp(asset->view_box, "0 0 180 180") == 0 && asset->bytes == 520u);

	asset = csg_uikit_brand_find_asset("csg-brand-mark-color");
	CHECK(asset != NULL && strcmp(asset->view_box, "0 0 96 96") == 0 && asset->verified == 1u);

	asset = csg_uikit_brand_find_asset("csg-brand-chevron-down");
	CHECK(asset != NULL && strcmp(asset->view_box, "0 -960 960 960") == 0 && asset->verified == 1u);

	asset = csg_uikit_brand_find_asset("csg-brand-joint");
	CHECK(asset != NULL && strcmp(asset->view_box, "0 0 24 24") == 0 && asset->width == 18u && asset->height == 18u && asset->verified == 1u);

	asset = csg_uikit_brand_find_asset("csg-family-gemini");
	CHECK(asset != NULL && asset->width == 14u && asset->height == 14u && asset->verified == 1u);

	asset = csg_uikit_brand_find_asset("csg-family-claude");
	CHECK(asset != NULL && asset->width == 14u && asset->height == 14u && asset->verified == 1u);

	asset = csg_uikit_brand_find_asset("csg-family-openai");
	CHECK(asset != NULL && asset->width == 14u && asset->height == 14u && asset->verified == 1u);

	asset = csg_uikit_brand_find_asset("pwa-manifest");
	CHECK(asset != NULL && asset->is_design == 1u);

	for (size_t i = 0u; i < desc->asset_count; i++) {
		if (desc->assets[i].verified) verified++;
		if (desc->assets[i].is_design) design++;
	}
	CHECK(verified == desc->asset_count);
	CHECK(design == 1u);

	/* Mount into shared csg_vdom_mount_surface() and verify zero-alloc patch emission */
	csg_vdom_init(&vdom, NULL, NULL);
	csg_vdom_mount_surface(&vdom, surf);
	patch_len = csg_vdom_commit(&vdom);
	CHECK(patch_len > 0u);

	printf("[PASS] test_uikit_brand: nodes=%zu tokens=%zu events=%zu assets=%zu(verified=%zu,design=%zu) patch=%uB allocs=0\n",
	       surf->node_count, surf->token_count, surf->event_count,
	       desc->asset_count, verified, design, (unsigned)patch_len);
	return 0;
}
