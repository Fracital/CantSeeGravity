#ifndef CSG_UIKIT_BRAND_H
#define CSG_UIKIT_BRAND_H

#include "web/csg_uikit.h"

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/*
 * Static-const brand & identity surface descriptor.
 * Grounded in:
 * - parity/assets/svg_icons.json[72] (Antigravity watermark, 180x180 -> 112x112)
 * - parity/dom/geometry.json[788, 789, 896, 897]
 * - parity/css/computed_styles.json[788, 789, 791, 896, 897]
 * - parity/reverse/bundles/index.html:44-48 (favicon)
 * - parity/reverse/bundles/main.js (@3300179 P$a, @3308951 Fz, @3329730 W$a,
 *   @3330966 GoogleGLogo, @2969061 ChromeProductIcon, @11481593 .home-greeting-mark)
 * - parity/reverse/asar_manifest.json (icon.png, icon.ico, trayTemplate.png, trayTemplate@2x.png)
 * - parity/reverse/asar/dist/{loadingOverlay.js,provisionSplash.js,tray.js}
 *
 * Invariants: zero heap allocation, zero idle timers, static const data only.
 */

typedef enum csg_brand_node_id {
	CSG_BRAND_NODE_ROOT                  = 1,
	CSG_BRAND_NODE_APP_LOGO_TRIGGER      = 2, /* main.js@12054538 EIe: dom_id="app-logo-menu-trigger" */
	CSG_BRAND_NODE_APP_LOGO_MARK         = 3, /* Fz size=22 inside app-logo-menu-trigger */
	CSG_BRAND_NODE_APP_LOGO_CHEVRON      = 4, /* keyboard_arrow_down size=14 inside app-logo-menu-trigger */
	CSG_BRAND_NODE_HOME_GREETING         = 5, /* coordinated with @ui-shell: dom_id="home-greeting" */
	CSG_BRAND_NODE_HOME_GREETING_MARK    = 6, /* coordinated with @ui-shell: dom_id="home-greeting-mark" */
	CSG_BRAND_NODE_TITLEBAR_COLOR_MARK   = 7,
	CSG_BRAND_NODE_LOADING_SPLASH        = 8,
	CSG_BRAND_NODE_LOADING_SPLASH_LOGO   = 9,
	CSG_BRAND_NODE_PROVISION_SPLASH      = 10,
	CSG_BRAND_NODE_PROVISION_SPINNER     = 11,
	/* Synced live JS DOM anchors from web/ui/brand/surfaces.html & brand_surfaces.js */
	CSG_BRAND_NODE_SVG_MASK0             = 12,
	CSG_BRAND_NODE_SVG_FILTER0           = 13,
	CSG_BRAND_NODE_SVG_FILTER1           = 14,
	CSG_BRAND_NODE_SVG_FILTER2           = 15,
	CSG_BRAND_NODE_SVG_FILTER3           = 16,
	CSG_BRAND_NODE_SVG_FILTER4           = 17,
	CSG_BRAND_NODE_SVG_FILTER5           = 18,
	CSG_BRAND_NODE_SVG_FILTER6           = 19,
	CSG_BRAND_NODE_SVG_FILTER7           = 20,
	CSG_BRAND_NODE_SVG_FILTER8           = 21,
	CSG_BRAND_NODE_SVG_FILTER9           = 22,
	CSG_BRAND_NODE_SVG_FILTER10          = 23,
	CSG_BRAND_NODE_SVG_CLIP0             = 24,
	CSG_BRAND_NODE_STATUS                = 25,
	CSG_BRAND_NODE_APP_LOGO_MENU         = 26,
	CSG_BRAND_NODE_NEW_CONVERSATION_BTN  = 27,
	CSG_BRAND_NODE_SIDEBAR_HEADER_LOGO   = 28
} csg_brand_node_id_t;

typedef enum csg_brand_event_id {
	CSG_BRAND_EV_NEW_CONVERSATION_MARK = 1,
	CSG_BRAND_EV_OPEN_APP_LOGO_MENU    = 2
} csg_brand_event_id_t;

#define CSG_BRAND_EVMASK_CLICK (1u << 0)

/*
 * Single canonical model-family & orchestrator icon measurement contract.
 * Grounded in parity/css/stylesheets/live.css:1471-1515 & main.js@7488660 (zX size=14).
 * Consumed by ui-modelpop, ui-agents, ui-composer, ui-accounts, ui-assets, ui-shell.
 */
#define CSG_BRAND_FAMILY_ICON_SIZE_PX      14u
#define CSG_BRAND_FAMILY_ICON_SIZE_F       14.0f
#define CSG_BRAND_FAMILY_ICON_GAP_PX       6u
#define CSG_BRAND_FAMILY_ICON_GAP_F        6.0f
#define CSG_BRAND_FAMILY_ORCH_LABEL_GAP_PX 4u

typedef struct csg_uikit_brand_asset {
	const char *id;
	const char *asset_class;
	const char *rel_path;
	const char *url;
	const char *content_type;
	const char *sha256;
	const char *view_box;
	const char *sprite_id;
	const char *source_artifact;
	uint32_t    bytes;
	uint16_t    width;
	uint16_t    height;
	uint8_t     verified;
	uint8_t     is_design;
} csg_uikit_brand_asset_t;

typedef struct csg_uikit_brand_desc {
	const csg_uikit_surface_t     *surface;
	const csg_uikit_brand_asset_t *assets;
	size_t                         asset_count;
	const char                    *product_name;
	const char                    *app_version;
	const char                    *desktop_name;
	const char                    *watermark_sprite_id;
	const char                    *assets_sprite_alias_id;
} csg_uikit_brand_desc_t;

/* Shared csg_uikit_surface_t accessor (consumable by csg_vdom_mount_surface). */
const csg_uikit_surface_t     *csg_uikit_brand_surface(void);

/* Full static-const brand descriptor accessor. */
const csg_uikit_brand_desc_t  *csg_uikit_brand_descriptor(void);

/* Zero-allocation read-only lookups. */
const csg_uikit_brand_asset_t *csg_uikit_brand_find_asset(const char *id_or_url);
const csg_uikit_node_t        *csg_uikit_brand_find_node(uint16_t id);
const char                    *csg_uikit_brand_find_token(const char *css_var);

#ifdef __cplusplus
}
#endif

#endif /* CSG_UIKIT_BRAND_H */
