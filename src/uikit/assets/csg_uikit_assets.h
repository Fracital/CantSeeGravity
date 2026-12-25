#ifndef CSG_UIKIT_ASSETS_H
#define CSG_UIKIT_ASSETS_H

#include "web/csg_uikit.h"

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/*
 * Static-const UI asset, theme-token, SVG icon, font, and layout descriptor.
 * Grounded in parity/assets/manifest.json, parity/css/custom_properties.json,
 * parity/assets/svg_icons.json, parity/assets/fonts.json, and
 * parity/dom/geometry.json.
 *
 * Invariants: zero heap allocation, zero idle timers, static const data only.
 */

#define CSG_UIKIT_ASSET_TOKEN_COUNT 155u
#define CSG_UIKIT_ASSET_ICON_COUNT   88u
#define CSG_UIKIT_ASSET_FONT_COUNT  100u

typedef enum csg_uikit_theme_id {
	CSG_UIKIT_THEME_STOCK_DARK  = 0,
	CSG_UIKIT_THEME_STOCK_LIGHT = 1,
	CSG_UIKIT_THEME_COUNT       = 2
} csg_uikit_theme_id_t;

typedef struct csg_uikit_asset_entry {
	const char *asset_class;
	const char *rel_path;
	const char *url;
	const char *hashed_url;
	const char *content_type;
	const char *cache_control;
	const char *sha256;
	const char *upstream_sha256;
	uint32_t    bytes;
	uint32_t    upstream_bytes;
	uint32_t    gzip_bytes;
	uint32_t    brotli_bytes;
	uint16_t    dashes_replaced;
	uint8_t     manifest_verified;
	uint8_t     defer_after_first_paint;
} csg_uikit_asset_entry_t;

typedef struct csg_uikit_css_var {
	const char *css_var;
	const char *resolved_value;
	const char *light_rule_value;
	const char *dark_rule_value;
	uint8_t     has_resolved;
} csg_uikit_css_var_t;

typedef struct csg_uikit_icon_desc {
	uint16_t    idx;
	uint16_t    unique_symbol_idx;
	const char *symbol_id;
	const char *semantic_alias;
	const char *parent_label;
	const char *view_box;
	uint16_t    width;
	uint16_t    height;
	uint32_t    bytes;
	const char *sha256;
} csg_uikit_icon_desc_t;

typedef struct csg_uikit_font_desc {
	uint16_t    idx;
	const char *family;
	const char *weight;
	const char *style;
	const char *status;
	uint8_t     loaded;
	const char *woff2_url;
	const char *woff2_sha256;
	uint32_t    woff2_bytes;
} csg_uikit_font_desc_t;

typedef struct csg_uikit_assets_layout {
	float viewport_w;
	float viewport_h;
	float sidebar_w;
	float sidebar_header_h;
	float sidebar_item_h;
	float greeting_x;
	float greeting_y;
	float greeting_w;
	float greeting_h;
	float greeting_mark_size;
	float greeting_title_h;
} csg_uikit_assets_layout_t;

typedef struct csg_uikit_assets_desc {
	const csg_uikit_surface_t       *surface;
	const csg_uikit_asset_entry_t   *manifest;
	size_t                           manifest_count;
	const csg_uikit_css_var_t       *css_vars;
	size_t                           css_var_count;
	const csg_uikit_icon_desc_t     *icons;
	size_t                           icon_count;
	const csg_uikit_font_desc_t     *fonts;
	size_t                           font_count;
	const csg_uikit_assets_layout_t *layout;
	uint32_t                         first_paint_css_raw_bytes;
	uint32_t                         all_verbatim_css_raw_bytes;
	uint32_t                         deferred_jetbox_raw_bytes;
} csg_uikit_assets_desc_t;

/* Shared csg_uikit_surface_t accessor (consumable by csg_vdom_mount_surface). */
const csg_uikit_surface_t     *csg_uikit_assets_surface(void);

/* Full static-const asset descriptor accessor. */
const csg_uikit_assets_desc_t *csg_uikit_assets_descriptor(void);

/* Pure data-swap theme token table accessor (155 entries). */
const csg_uikit_token_t       *csg_uikit_assets_theme_tokens(csg_uikit_theme_id_t theme_id,
                                                             size_t *out_count);

/* Zero-allocation read-only lookups. */
const csg_uikit_token_t       *csg_uikit_assets_find_token(const char *css_var);
const csg_uikit_icon_desc_t   *csg_uikit_assets_find_icon(const char *symbol_or_alias);
const csg_uikit_asset_entry_t *csg_uikit_assets_find_asset(const char *url_or_path);

#ifdef __cplusplus
}
#endif

#endif /* CSG_UIKIT_ASSETS_H */
