#ifndef CSG_UIKIT_MARKETPLACE_H
#define CSG_UIKIT_MARKETPLACE_H

#include "web/csg_uikit.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/*
 * Static-const Plugins Marketplace UIKit descriptor and zero-malloc binary
 * VDOM patch emitter backing web/ui/mcp/plugins_marketplace.js.
 *
 * Grounded in:
 *   - web/ui/mcp/plugins_marketplace.js (exact DOM, Tailwind classes,
 *     container queries, mobile 1-column grid, SVG icons, and interactions)
 *   - Inventory doc (icon #32 search, icon #33 marketplace-filter-button)
 *   - src/web/csg_uikit.h (shared static-const surface ABI)
 *   - src/web/csg_vdom.h & web/ui/vdom/csg_vdom_applier.js (CSG_PATCH_* wire
 *     format: CLEAR_ROOT, CREATE_ELEM, SET_TEXT, SET_ATTR, SET_STYLE, SET_SVG)
 *
 * Zero heap allocation, zero idle timers, plain ASCII only.
 */

#define CSG_UIKIT_MARKETPLACE_ABI_VERSION 1u
#define CSG_MKT_SUGGESTED_SURFACE_ID      29u /* CSG_SURF_ID_MARKETPLACE */

#define CSG_MKT_FEATURED_COUNT  6u
#define CSG_MKT_SHELF_COUNT     10u
#define CSG_MKT_FILTER_COUNT    6u
#define CSG_MKT_DEFAULT_SECS    2u
#define CSG_MKT_DEFAULT_PLUGINS 11u
#define CSG_MKT_MAX_PLUGINS     32u
#define CSG_MKT_QUERY_MAX       64u
#define CSG_MKT_NOTICE_MAX      96u
#define CSG_MKT_SELECTED_MAX    64u
#define CSG_MKT_PATCH_CAP       65536u /* Full browse view emits ~60 KiB */

/* Real Gemini palette constants (never muddy 4-color rainbow) */
#define CSG_MKT_GEMINI_STOP_1 "#b668a4"
#define CSG_MKT_GEMINI_STOP_2 "#994b75"
#define CSG_MKT_GEMINI_STOP_3 "#caaa6f"
#define CSG_MKT_GEMINI_STOP_4 "#4cbd9f"
#define CSG_MKT_GEMINI_STOP_5 "#3990f9"
#define CSG_MKT_GEMINI_STOP_6 "#3884f4"

typedef enum csg_mkt_tab {
	CSG_MKT_TAB_BROWSE    = 0,
	CSG_MKT_TAB_INSTALLED = 1
} csg_mkt_tab_t;

typedef enum csg_mkt_category {
	CSG_MKT_CAT_ALL               = 0,
	CSG_MKT_CAT_GOOGLE_WORKSPACE  = 1,
	CSG_MKT_CAT_BUILD_WITH_GOOGLE = 2,
	CSG_MKT_CAT_DEVELOPER_TOOLS   = 3,
	CSG_MKT_CAT_CLOUD_HOSTING     = 4,
	CSG_MKT_CAT_BUSINESS          = 5
} csg_mkt_category_t;

/* Non-overlapping event ID range 3600..3699 (after CSG_SURF_ID_PLUGINS 3500..3599) */
typedef enum csg_mkt_event_id {
	CSG_MKT_EV_TAB_BROWSE       = 3601,
	CSG_MKT_EV_TAB_INSTALLED    = 3602,
	CSG_MKT_EV_SEARCH_INPUT     = 3603,
	CSG_MKT_EV_FILTER_TOGGLE    = 3604,
	CSG_MKT_EV_FILTER_SELECT    = 3605,
	CSG_MKT_EV_FEATURED_SELECT  = 3606,
	CSG_MKT_EV_FEATURED_ADD     = 3607,
	CSG_MKT_EV_FEATURED_DETAILS = 3608,
	CSG_MKT_EV_CARD_INSTALL     = 3609,
	CSG_MKT_EV_CARD_MORE        = 3610,
	CSG_MKT_EV_OPEN_DETAIL      = 3611,
	CSG_MKT_EV_DETAIL_BACK      = 3612,
	CSG_MKT_EV_PLUGIN_TOGGLE    = 3613,
	CSG_MKT_EV_PLUGIN_UNINSTALL = 3614,
	CSG_MKT_EV_ESCAPE           = 3615
} csg_mkt_event_id_t;

typedef struct csg_mkt_shelf_desc {
	const char *slug;
	const char *description;
} csg_mkt_shelf_desc_t;

typedef struct csg_mkt_featured_desc {
	uint8_t     index;
	const char *id;
	const char *name;
	const char *eyebrow;
	const char *description;
	const char *icon;
	const char *fallback_glyph;
	const char *left;
	const char *top;
	const char *rotate;
	const char *sway_dur;
	const char *sway_delay;
} csg_mkt_featured_desc_t;

typedef struct csg_mkt_filter_item {
	csg_mkt_category_t category;
	const char        *id;
	const char        *label;
} csg_mkt_filter_item_t;

typedef struct csg_mkt_plugin_desc {
	uint8_t            index;
	const char        *id;
	const char        *name;
	const char        *description;
	const char        *icon;
	csg_mkt_category_t category;
	const char        *section_slug;
	const char        *section_title;
} csg_mkt_plugin_desc_t;

typedef struct csg_mkt_icon_spec {
	const char *name;
	const char *view_box;
	uint16_t    width;
	uint16_t    height;
	const char *svg_markup;
} csg_mkt_icon_spec_t;

typedef struct csg_mkt_state {
	csg_mkt_tab_t      active_tab;
	csg_mkt_category_t filter_category;
	bool               filter_open;
	uint8_t            active_featured_idx;
	uint32_t           installed_mask;
	uint32_t           enabled_mask;
	uint32_t           featured_installed_mask;
	int16_t            open_card_menu_idx;
	char               selected_plugin_id[CSG_MKT_SELECTED_MAX];
	char               query[CSG_MKT_QUERY_MAX];
	char               notice[CSG_MKT_NOTICE_MAX];
} csg_mkt_state_t;

/* Shared static-const VDOM surface descriptor (zero heap alloc). */
const csg_uikit_surface_t *csg_uikit_marketplace_surface(void);

/* Static-const data accessors. */
const csg_mkt_shelf_desc_t    *csg_uikit_marketplace_shelves(size_t *out_count);
const csg_mkt_featured_desc_t *csg_uikit_marketplace_featured(size_t *out_count);
const csg_mkt_filter_item_t   *csg_uikit_marketplace_filters(size_t *out_count);
const csg_mkt_plugin_desc_t   *csg_uikit_marketplace_plugins(size_t *out_count);
const csg_mkt_icon_spec_t     *csg_uikit_marketplace_icons(size_t *out_count);
const char                    *csg_uikit_marketplace_spotlight_css(void);
const char                    *csg_uikit_marketplace_shelf_desc(const char *slug);
const csg_mkt_plugin_desc_t   *csg_uikit_marketplace_find_plugin(const char *id);
const csg_mkt_featured_desc_t *csg_uikit_marketplace_find_featured(const char *id);

/* Pure zero-malloc state machine. */
void csg_uikit_marketplace_state_init(csg_mkt_state_t *state);
bool csg_uikit_marketplace_handle_event(
	csg_mkt_state_t *state,
	uint16_t         event_id,
	const char      *payload
);

/*
 * Standalone zero-malloc binary VDOM patch emitter.
 * Writes CSG_PATCH_* ops into out_buf (matching web/ui/vdom/csg_vdom_applier.js)
 * and returns the number of bytes written, or 0 on overflow/invalid arguments.
 */
uint32_t csg_uikit_marketplace_emit_patch(
	const csg_mkt_state_t *state,
	uint8_t               *out_buf,
	uint32_t               out_cap
);

/* Convenience emitter for default initial browse state. */
uint32_t csg_uikit_marketplace_emit_default(uint8_t *out_buf, uint32_t out_cap);

#ifdef __cplusplus
}
#endif

#endif /* CSG_UIKIT_MARKETPLACE_H */
