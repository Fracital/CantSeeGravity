#include "uikit/assets/csg_uikit_assets.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define CHECK(cond)                                                               \
	do {                                                                          \
		if (!(cond)) {                                                            \
			fprintf(stderr, "FAIL %s:%d: %s\n", __FILE__, __LINE__, #cond);       \
			return 1;                                                             \
		}                                                                         \
	} while (0)

int main(int argc, char **argv) {
	const csg_uikit_surface_t     *surf = csg_uikit_assets_surface();
	const csg_uikit_assets_desc_t *desc = csg_uikit_assets_descriptor();
	const csg_uikit_token_t       *tok;
	const csg_uikit_token_t       *light_tokens;
	const csg_uikit_icon_desc_t   *icon;
	const csg_uikit_asset_entry_t *asset;
	size_t                         count = 0u;
	size_t                         i;
	size_t                         verified_assets = 0u;
	size_t                         loaded_fonts = 0u;

	if (argc > 1 && strcmp(argv[1], "--dump-tokens") == 0) {
		for (i = 0u; i < desc->css_var_count; ++i) {
			const char *k = desc->css_vars[i].css_var;
			const char *v = desc->css_vars[i].resolved_value;
			const char *p;
			fputs(k, stdout);
			fputc('\t', stdout);
			for (p = v; *p != '\0'; ++p) {
				if (*p == '\n') {
					fputs("\\n", stdout);
				} else if (*p == '\r') {
					fputs("\\r", stdout);
				} else if (*p == '\t') {
					fputs("\\t", stdout);
				} else {
					fputc(*p, stdout);
				}
			}
			fputc('\n', stdout);
		}
		return 0;
	}

	CHECK(surf != NULL);
	CHECK(desc != NULL);
	CHECK(desc->surface == surf);
	CHECK(strcmp(surf->name, "assets") == 0);
	CHECK(surf->token_count == CSG_UIKIT_ASSET_TOKEN_COUNT);
	CHECK(desc->css_var_count == 155u);
	CHECK(desc->icon_count == 88u);
	CHECK(desc->font_count == 100u);
	CHECK(desc->manifest_count >= 9u);

	/* Verify all 8 STOCK_DARK baseline values match parity/css/custom_properties.json exactly */
	tok = csg_uikit_assets_find_token("--background");
	CHECK(tok != NULL && strcmp(tok->value, "#070708") == 0);
	tok = csg_uikit_assets_find_token("--card");
	CHECK(tok != NULL && strcmp(tok->value, "#131317") == 0);
	tok = csg_uikit_assets_find_token("--sidebar-secondary");
	CHECK(tok != NULL && strcmp(tok->value, "rgb(255 255 255 / 0.09)") == 0);
	tok = csg_uikit_assets_find_token("--border");
	CHECK(tok != NULL && strcmp(tok->value, "rgb(255 255 255 / 0.06)") == 0);
	tok = csg_uikit_assets_find_token("--card-border");
	CHECK(tok != NULL && strcmp(tok->value, "rgb(255 255 255 / 0.08)") == 0);
	tok = csg_uikit_assets_find_token("--secondary-foreground");
	CHECK(tok != NULL && strcmp(tok->value, "#BCBDC6") == 0);
	tok = csg_uikit_assets_find_token("--muted-foreground");
	CHECK(tok != NULL && strcmp(tok->value, "#87888F") == 0);
	tok = csg_uikit_assets_find_token("--primary");
	CHECK(tok != NULL && strcmp(tok->value, "#2F71E3") == 0);
	tok = csg_uikit_assets_find_token("--foreground");
	CHECK(tok != NULL && strcmp(tok->value, "#FFFFFF") == 0);
	tok = csg_uikit_assets_find_token("--sidebar");
	CHECK(tok != NULL && strcmp(tok->value, "#111114") == 0);
	tok = csg_uikit_assets_find_token("--max-conversation-width");
	CHECK(tok != NULL && strcmp(tok->value, "48rem") == 0);

	/* Verify light theme data swap */
	light_tokens = csg_uikit_assets_theme_tokens(CSG_UIKIT_THEME_STOCK_LIGHT, &count);
	CHECK(light_tokens != NULL && count == 155u);
	CHECK(strcmp(light_tokens[0].css_var, "--syntax-default-fg") == 0);
	CHECK(strcmp(light_tokens[0].value, "black") == 0);

	/* Verify SVG icon lookups including recovered full paths for 33 and 70 */
	icon = csg_uikit_assets_find_icon("csg-icon-00");
	CHECK(icon != NULL && strcmp(icon->parent_label, "New Conversation") == 0);
	icon = csg_uikit_assets_find_icon("icon-new-conversation");
	CHECK(icon != NULL && icon->idx == 0u);
	icon = csg_uikit_assets_find_icon("csg-icon-33");
	CHECK(icon != NULL && icon->bytes == 1901u);
	icon = csg_uikit_assets_find_icon("csg-icon-70");
	CHECK(icon != NULL && icon->bytes == 1603u);
	icon = csg_uikit_assets_find_icon("csg-icon-87");
	CHECK(icon != NULL && icon->idx == 87u);

	/* Verify asset manifest entries (upstream + deterministic dash-sanitized shipped) */
	asset = csg_uikit_assets_find_asset("/assets/css/compiled_tailwind.css");
	CHECK(asset != NULL && asset->bytes == 480591u && asset->upstream_bytes == 480591u &&
	      asset->dashes_replaced == 0u && asset->manifest_verified == 1u &&
	      asset->defer_after_first_paint == 0u &&
	      strcmp(asset->sha256, asset->upstream_sha256) == 0);
	asset = csg_uikit_assets_find_asset("/assets/css/jetbox.css");
	CHECK(asset != NULL && asset->bytes == 90426u && asset->upstream_bytes == 90462u &&
	      asset->dashes_replaced == 18u && asset->manifest_verified == 1u &&
	      asset->defer_after_first_paint == 1u);
	asset = csg_uikit_assets_find_asset("/assets/css/live.css");
	CHECK(asset != NULL && asset->bytes == 264663u && asset->upstream_bytes == 264663u &&
	      asset->dashes_replaced == 0u && asset->manifest_verified == 1u &&
	      asset->defer_after_first_paint == 0u &&
	      strcmp(asset->sha256, asset->upstream_sha256) == 0);
	asset = csg_uikit_assets_find_asset("/assets/images/darcy-avatar.png");
	CHECK(asset != NULL && asset->bytes == 10256u && asset->manifest_verified == 1u &&
	      strcmp(asset->sha256,
	             "8e9769ba334120be8307370fe36d0fce84b458534779d2f4e1636f287e21d3bf") == 0);

	for (i = 0u; i < desc->manifest_count; ++i) {
		if (desc->manifest[i].manifest_verified) {
			verified_assets++;
		}
	}
	CHECK(verified_assets == desc->manifest_count);

	for (i = 0u; i < desc->font_count; ++i) {
		CHECK(desc->fonts[i].woff2_url != NULL && desc->fonts[i].woff2_url[0] != '\0');
		CHECK(desc->fonts[i].woff2_sha256 != NULL && strlen(desc->fonts[i].woff2_sha256) == 64u);
		CHECK(desc->fonts[i].woff2_bytes > 0u);
		if (desc->fonts[i].loaded) {
			loaded_fonts++;
		}
	}
	CHECK(loaded_fonts == 1u);

	/* Verify layout metrics from parity/dom/geometry.json */
	CHECK(desc->layout != NULL);
	CHECK(desc->layout->viewport_w == 1829.0f);
	CHECK(desc->layout->viewport_h == 983.0f);
	CHECK(desc->layout->sidebar_w == 256.0f);
	CHECK(desc->all_verbatim_css_raw_bytes == 835680u);
	CHECK(desc->deferred_jetbox_raw_bytes == 90426u);

	printf("[PASS] test_uikit_assets: tokens=%zu icons=%zu fonts=%zu(loaded=%zu) "
	       "manifest=%zu(verified=%zu) raw_css=%uB deferred_jetbox=%uB\n",
	       surf->token_count, desc->icon_count, desc->font_count, loaded_fonts,
	       desc->manifest_count, verified_assets, desc->all_verbatim_css_raw_bytes,
	       desc->deferred_jetbox_raw_bytes);
	return 0;
}
