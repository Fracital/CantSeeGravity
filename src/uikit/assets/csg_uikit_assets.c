#include "uikit/assets/csg_uikit_assets.h"

#include <string.h>

#include "uikit/assets/csg_uikit_assets_data.inc"

/*
 * Resolved layout numbers extracted from parity/dom/geometry.json
 * (viewport 1829x983, sidebar geom[8]=256x983, header geom[11]=256x40,
 * nav item geom[14]=240x32, greeting geom[788]=835.1,312.5 407.9x168,
 * greeting mark geom[789]=112x112, greeting title geom[791]=407.9x32).
 */
static const csg_uikit_assets_layout_t k_csg_assets_layout = {
	1829.0f,  /* viewport_w */
	983.0f,   /* viewport_h */
	256.0f,   /* sidebar_w */
	40.0f,    /* sidebar_header_h */
	32.0f,    /* sidebar_item_h */
	835.1f,   /* greeting_x */
	312.5f,   /* greeting_y */
	407.9f,   /* greeting_w */
	168.0f,   /* greeting_h */
	112.0f,   /* greeting_mark_size */
	32.0f     /* greeting_title_h */
};

static const csg_uikit_surface_t k_csg_assets_surface = {
	"assets",
	NULL,
	0u,
	k_csg_assets_tokens,
	CSG_UIKIT_ASSET_TOKEN_COUNT,
	NULL,
	0u
};

static const csg_uikit_assets_desc_t k_csg_assets_desc = {
	&k_csg_assets_surface,
	k_csg_assets_manifest,
	sizeof(k_csg_assets_manifest) / sizeof(k_csg_assets_manifest[0]),
	k_csg_assets_css_vars,
	CSG_UIKIT_ASSET_TOKEN_COUNT,
	k_csg_assets_icons,
	CSG_UIKIT_ASSET_ICON_COUNT,
	k_csg_assets_fonts,
	CSG_UIKIT_ASSET_FONT_COUNT,
	&k_csg_assets_layout,
	745254u, /* compiled_tailwind.css (480591) + live.css (264663) */
	835680u, /* shipped: compiled_tailwind (480591) + jetbox (90426) + live (264663) */
	90426u   /* shipped jetbox.css (upstream 90462 - 36B from 18 U+2014->'-' dashes) deferred past first paint */
};

const csg_uikit_surface_t *csg_uikit_assets_surface(void) {
	return &k_csg_assets_surface;
}

const csg_uikit_assets_desc_t *csg_uikit_assets_descriptor(void) {
	return &k_csg_assets_desc;
}

const csg_uikit_token_t *csg_uikit_assets_theme_tokens(csg_uikit_theme_id_t theme_id,
                                                       size_t *out_count) {
	if (out_count != NULL) {
		*out_count = CSG_UIKIT_ASSET_TOKEN_COUNT;
	}
	if (theme_id == CSG_UIKIT_THEME_STOCK_LIGHT) {
		return k_csg_assets_tokens_light;
	}
	return k_csg_assets_tokens;
}

const csg_uikit_token_t *csg_uikit_assets_find_token(const char *css_var) {
	size_t i;
	if (css_var == NULL) {
		return NULL;
	}
	for (i = 0u; i < CSG_UIKIT_ASSET_TOKEN_COUNT; ++i) {
		if (strcmp(k_csg_assets_tokens[i].css_var, css_var) == 0) {
			return &k_csg_assets_tokens[i];
		}
	}
	return NULL;
}

const csg_uikit_icon_desc_t *csg_uikit_assets_find_icon(const char *symbol_or_alias) {
	size_t i;
	if (symbol_or_alias == NULL) {
		return NULL;
	}
	for (i = 0u; i < CSG_UIKIT_ASSET_ICON_COUNT; ++i) {
		if (strcmp(k_csg_assets_icons[i].symbol_id, symbol_or_alias) == 0 ||
		    strcmp(k_csg_assets_icons[i].semantic_alias, symbol_or_alias) == 0) {
			return &k_csg_assets_icons[i];
		}
	}
	return NULL;
}

const csg_uikit_asset_entry_t *csg_uikit_assets_find_asset(const char *url_or_path) {
	size_t i;
	size_t n = sizeof(k_csg_assets_manifest) / sizeof(k_csg_assets_manifest[0]);
	if (url_or_path == NULL) {
		return NULL;
	}
	for (i = 0u; i < n; ++i) {
		if (strcmp(k_csg_assets_manifest[i].url, url_or_path) == 0 ||
		    strcmp(k_csg_assets_manifest[i].hashed_url, url_or_path) == 0 ||
		    strcmp(k_csg_assets_manifest[i].rel_path, url_or_path) == 0) {
			return &k_csg_assets_manifest[i];
		}
	}
	return NULL;
}
