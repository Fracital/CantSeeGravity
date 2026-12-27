#ifndef CSG_UIKIT_GRID_B_H
#define CSG_UIKIT_GRID_B_H

#include "web/csg_uikit.h"

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/*
 * Static-const C11 descriptor for the Antigravity Workbench Grid Layout and
 * Shell Containers, Part B (N to Z data-testid anchors + controls.json[81,85]).
 *
 * Grounded in:
 *   - parity/dom/live_dom.json (shell split roots, sashes, inset sheet, aux pane)
 *   - parity/dom/geometry.json (exact float rects at 1829x983 viewport)
 *   - parity/dom/controls.json (index 81 Turbo, index 85 Toggle Side Panel)
 *   - parity/css/stylesheets/compiled_tailwind.css (L14440-14850 inset/sash/tiling)
 *   - parity/css/custom_properties.json (.agy-layout-vars, split/card tokens)
 *   - parity/reverse/bundles/main.js (331 N-Z data-testid anchors)
 *   - docs/checklist/feature_parity.json (shell-grid-b-0001..shell-grid-b-0333)
 *
 * Zero heap allocations, zero idle timers, static const data only.
 */

#define CSG_GRID_B_VIEWPORT_W       1829.0f
#define CSG_GRID_B_VIEWPORT_H        983.0f
#define CSG_GRID_B_SIDEBAR_MIN_W     256.0f
#define CSG_GRID_B_SIDEBAR_MAX_W     456.0f
#define CSG_GRID_B_SIDEBAR_SASH_W      1.0f
#define CSG_GRID_B_SIDEBAR_HANDLE_W    8.0f
#define CSG_GRID_B_MAIN_MIN_W        308.0f
#define CSG_GRID_B_SHEET_W          1572.0f
#define CSG_GRID_B_BODY_W           1564.0f
#define CSG_GRID_B_BODY_H            935.0f
#define CSG_GRID_B_AUX_MIN_W         308.0f
#define CSG_GRID_B_AUX_MAIN_MIN_W    300.0f
#define CSG_GRID_B_AUX_DEFAULT_PCT    40.0f
#define CSG_GRID_B_AUX_W             628.8f
#define CSG_GRID_B_AUX_BODY_W        620.8f
#define CSG_GRID_B_TITLEBAR_H         40.0f
#define CSG_GRID_B_CARD_GAP            8.0f
#define CSG_GRID_B_CARD_RADIUS        12.0f

#define CSG_GRID_B_NODE_COUNT         56u
#define CSG_GRID_B_TOKEN_COUNT        30u
#define CSG_GRID_B_EVENT_COUNT        17u
#define CSG_GRID_B_CONTROL_COUNT       2u
#define CSG_GRID_B_ANCHOR_COUNT      331u
#define CSG_GRID_B_CHECKLIST_TOTAL   333u
#define CSG_GRID_B_PANEL_RULE_COUNT    8u

/* Node IDs (1..48, well within CSG_VDOM_MAX_NODES=128) */
enum {
	CSG_GRID_B_NODE_ROOT                  = 1,
	CSG_GRID_B_NODE_AGY_SHELL             = 2,
	CSG_GRID_B_NODE_INSET_SHELL           = 3,
	CSG_GRID_B_NODE_SIDEBAR_SPLIT         = 4,
	CSG_GRID_B_NODE_SIDEBAR_SIZED         = 5,
	CSG_GRID_B_NODE_SIDEBAR_COLUMN        = 6,
	CSG_GRID_B_NODE_SIDEBAR_HEADER_SPACER = 7,
	CSG_GRID_B_NODE_SIDEBAR_NAV           = 8,
	CSG_GRID_B_NODE_NEW_CONV_BTN          = 9,
	CSG_GRID_B_NODE_SECTION_HOVER_REVEAL  = 10,
	CSG_GRID_B_NODE_SIDEBAR_SASH          = 11,
	CSG_GRID_B_NODE_SIDEBAR_SASH_HANDLE   = 12,
	CSG_GRID_B_NODE_AGY_SHEET             = 13,
	CSG_GRID_B_NODE_AUX_PANE_SPLIT        = 14,
	CSG_GRID_B_NODE_MAIN_TITLEBAR         = 15,
	CSG_GRID_B_NODE_TITLEBAR_TOOLBAR      = 16,
	CSG_GRID_B_NODE_MAIN_CONTENT_BODY     = 17,
	CSG_GRID_B_NODE_MAIN_SCROLL_REGION    = 18,
	CSG_GRID_B_NODE_COMPOSER_DOCK         = 19,
	CSG_GRID_B_NODE_TURBO_PRESET_BTN      = 20,
	CSG_GRID_B_NODE_AUX_PANE_SASH         = 21,
	CSG_GRID_B_NODE_AUX_PANE_SIZED        = 22,
	CSG_GRID_B_NODE_SIDE_PANEL_STRIP      = 23,
	CSG_GRID_B_NODE_SIDE_PANEL_SCROLLER   = 24,
	CSG_GRID_B_NODE_SIDE_PANEL_BODY       = 25,
	CSG_GRID_B_NODE_SHEET_OVERLAY_LAYER   = 26,
	CSG_GRID_B_NODE_TOP_LEFT_CLUSTER      = 27,
	CSG_GRID_B_NODE_TOGGLE_SIDEBAR_BTN    = 28,
	CSG_GRID_B_NODE_TOP_RIGHT_CLUSTER     = 29,
	CSG_GRID_B_NODE_TOGGLE_SIDE_PANEL_BTN = 30,
	/* Conditional N-Z workbench containers from parity/reverse/bundles/main.js */
	CSG_GRID_B_NODE_TILING_SPLITTER       = 31,
	CSG_GRID_B_NODE_SASH_DRAG_HANDLE      = 32,
	CSG_GRID_B_NODE_SASH_DRAG_SHIELD      = 33,
	CSG_GRID_B_NODE_SIDE_PANEL_DROP_ZONE  = 34,
	CSG_GRID_B_NODE_SIDE_PANEL_POPOVER    = 35,
	CSG_GRID_B_NODE_SIDE_QUESTION_PANEL   = 36,
	CSG_GRID_B_NODE_SIDE_QUESTION_RESIZE  = 37,
	CSG_GRID_B_NODE_SIDECARS_VIEW         = 38,
	CSG_GRID_B_NODE_SIDECAR_IFRAME_SLOT   = 39,
	CSG_GRID_B_NODE_SIDECAR_WS_OVERLAY    = 40,
	CSG_GRID_B_NODE_OVERLAY_SCROLLBAR     = 41,
	CSG_GRID_B_NODE_VERTICAL_SCROLLBAR    = 42,
	CSG_GRID_B_NODE_QUEUED_MSGS_LIST      = 43,
	CSG_GRID_B_NODE_TITLE_MENU_BAR        = 44,
	CSG_GRID_B_NODE_RC_PAIRING_MODAL      = 45,
	CSG_GRID_B_NODE_WS_TRUST_MODAL        = 46,
	CSG_GRID_B_NODE_UNAUTH_OVERLAY        = 47,
	CSG_GRID_B_NODE_ZOOMABLE_VIEWPORT     = 48,
	CSG_GRID_B_NODE_SIDE_PANEL_SASH       = 49,
	CSG_GRID_B_NODE_PERMS_TRIGGER         = 50,
	CSG_GRID_B_NODE_SIDE_QUESTION_ANSWER  = 51,
	CSG_GRID_B_NODE_PERMS_MENU            = 52,
	CSG_GRID_B_NODE_PDF_VIEWPORT          = 53,
	CSG_GRID_B_NODE_VSCROLL_THUMB         = 54,
	CSG_GRID_B_NODE_MEDIA_TRANSFORM       = 55,
	CSG_GRID_B_NODE_MEDIA_STAGE           = 56
};

/* Event handler IDs (3201..3220 reserved for grid-b; grid-a uses 3100..3199) */
enum {
	CSG_GRID_B_EV_TURBO_PRESET_CLICK      = 3201,
	CSG_GRID_B_EV_TOGGLE_SIDE_PANEL       = 3202,
	CSG_GRID_B_EV_TOGGLE_SIDEBAR          = 3203,
	CSG_GRID_B_EV_NEW_CONVERSATION        = 3204,
	CSG_GRID_B_EV_SIDEBAR_SASH_DRAG       = 3205,
	CSG_GRID_B_EV_AUX_SASH_DRAG           = 3206,
	CSG_GRID_B_EV_TILING_SPLITTER_DRAG    = 3207,
	CSG_GRID_B_EV_SASH_HANDLE_DRAG        = 3208,
	CSG_GRID_B_EV_SIDE_QUESTION_RESIZE    = 3209,
	CSG_GRID_B_EV_SIDE_PANEL_DROP         = 3210,
	CSG_GRID_B_EV_SIDE_PANEL_POPOVER      = 3211,
	CSG_GRID_B_EV_SIDECAR_SELECT          = 3212,
	CSG_GRID_B_EV_SIDECAR_TOGGLE          = 3213,
	CSG_GRID_B_EV_OVERLAY_SCROLL_DRAG     = 3214,
	CSG_GRID_B_EV_VERTICAL_SCROLL_DRAG    = 3215,
	CSG_GRID_B_EV_QUEUED_MSG_REORDER      = 3216,
	CSG_GRID_B_EV_TITLE_MENU_SELECT       = 3217,
	CSG_GRID_B_EV_RC_PAIRING_ACTION       = 3218,
	CSG_GRID_B_EV_WS_TRUST_DECISION       = 3219,
	CSG_GRID_B_EV_VIEWPORT_ZOOM           = 3220
};

#define CSG_GRID_B_EVMASK_CLICK   (1u << 1)
#define CSG_GRID_B_EVMASK_INPUT   (1u << 2)
#define CSG_GRID_B_EVMASK_SUBMIT  (1u << 3)
#define CSG_GRID_B_EVMASK_KEYDOWN (1u << 4)

typedef struct csg_grid_b_control {
	const char *checklist_id;
	uint16_t    controls_index;
	uint16_t    geometry_index;
	uint16_t    node_id;
	uint16_t    event_id;
	const char *label;
	const char *aria_label;
	float       ctrl_x;
	float       ctrl_y;
	float       ctrl_w;
	float       ctrl_h;
	float       geom_x;
	float       geom_y;
	float       geom_w;
	float       geom_h;
} csg_grid_b_control_t;

typedef struct csg_grid_b_anchor {
	const char *checklist_id;
	const char *data_testid;
	uint32_t    main_js_line;
	const char *group;
	uint8_t     in_live_dom;
} csg_grid_b_anchor_t;

typedef struct csg_grid_b_panel_rule {
	const char *name;
	const char *selector;
	const char *formula;
	float       min_px;
	float       max_px;
	float       captured_px;
	const char *source_artifact;
} csg_grid_b_panel_rule_t;

const csg_uikit_surface_t     *csg_uikit_grid_b_surface(void);
const csg_uikit_node_t        *csg_uikit_grid_b_find_node(uint16_t id);
const char                    *csg_uikit_grid_b_find_token(const char *css_var);
const csg_grid_b_control_t    *csg_uikit_grid_b_controls(size_t *out_count);
const csg_grid_b_anchor_t     *csg_uikit_grid_b_anchors(size_t *out_count);
const csg_grid_b_anchor_t     *csg_uikit_grid_b_find_anchor(const char *testid);
const csg_grid_b_panel_rule_t *csg_uikit_grid_b_panel_rules(size_t *out_count);

/* Exact split-pane clamping math grounded in parity/dom/live_dom.json */
float csg_uikit_grid_b_clamp_sidebar_w(float viewport_w, float desired_w);
float csg_uikit_grid_b_clamp_aux_w(float sheet_w, float desired_w);

#ifdef __cplusplus
}
#endif

#endif /* CSG_UIKIT_GRID_B_H */
