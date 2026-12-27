#ifndef CSG_UIKIT_GRID_A_H
#define CSG_UIKIT_GRID_A_H

#include "web/csg_uikit.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/*
 * Static-const C11 descriptor for the Antigravity Workbench Grid Layout &
 * Shell Containers, Part A (A-M anchors, 568 parity rows:
 * shell-grid-a-0001..shell-grid-a-0568).
 *
 * Grounded in:
 *   - parity/dom/live_dom.json (784 hydrated nodes, 34 live data-testid anchors)
 *   - parity/dom/geometry.json (916 visible element rects, viewport 1829x983)
 *   - parity/dom/controls.json (86 controls; indices 5,31,69,70,73,74,75,76,77,78,79)
 *   - parity/css/stylesheets/compiled_tailwind.css (L14420-14760 inset shell,
 *     @property --card-gap-left/--card-gap-right, tiling panes, sash traces)
 *   - parity/css/stylesheets/live.css (L4867-4955 .agy-layout-vars, sidebar flip)
 *   - parity/css/custom_properties.json (155 resolved custom properties)
 *   - parity/reverse/bundles/main.js (L6294 modal-backdrop, L18857-18868 fOd
 *     SplitPane/sash drag math, L20251-20259 conversation-list-sidebar
 *     virtualizer, L23574-23594 XIe shell layout & @property --sidebar-width)
 *
 * Zero heap allocations, zero idle timers, static const data only.
 */

/* Captured viewport and shell container geometry (parity/dom/geometry.json) */
#define CSG_GRID_A_VIEWPORT_W            1829.0f
#define CSG_GRID_A_VIEWPORT_H             983.0f
#define CSG_GRID_A_SIDEBAR_DEFAULT_W      256.0f
#define CSG_GRID_A_SASH_TRACK_W             1.0f
#define CSG_GRID_A_SASH_HIT_W               8.0f
#define CSG_GRID_A_SASH_HANDLE_HIT_W       12.0f
#define CSG_GRID_A_MAIN_SHEET_X           257.0f
#define CSG_GRID_A_MAIN_SHEET_W          1572.0f
#define CSG_GRID_A_MAIN_BODY_W           1564.0f
#define CSG_GRID_A_MAIN_BODY_H            935.0f
#define CSG_GRID_A_HEADER_H                40.0f
#define CSG_GRID_A_AUX_DEFAULT_W          360.0f
#define CSG_GRID_A_AUX_CAPTURED_W         628.8f
#define CSG_GRID_A_AUX_BODY_W             620.8f
#define CSG_GRID_A_CARD_GAP_PX              8.0f
#define CSG_GRID_A_CARD_RADIUS_PX          12.0f

/* Captured split-pane & virtualizer constants (parity/reverse/bundles/main.js) */
#define CSG_GRID_A_CONTENT_MIN_W_DESKTOP  300.0f /* main.js:L23578 */
#define CSG_GRID_A_CONTENT_MIN_W_MOBILE   180.0f /* main.js:L23578 */
#define CSG_GRID_A_NARROW_VIEWPORT_W      618.0f /* main.js:L23576 */
#define CSG_GRID_A_COLLAPSE_OVERSHOOT_PX   64.0f /* main.js:L18864 */
#define CSG_GRID_A_COLLAPSE_HOLD_MS       220u   /* main.js:L18865 */
#define CSG_GRID_A_RESET_CLICK_SLOP_PX      8.0f /* main.js:L18864 */
#define CSG_GRID_A_RESET_CLICK_MAX_MS     300u   /* main.js:L18864 */
#define CSG_GRID_A_VIRTUAL_OVERSCAN        10u   /* main.js:L20253 */
#define CSG_GRID_A_VIRTUAL_ROW_H           33.0f /* main.js:L20252 */
#define CSG_GRID_A_VIRTUAL_ROW_2LINE_H     49.0f /* main.js:L20252 */
#define CSG_GRID_A_VIRTUAL_HEADER_H        24.0f /* geometry.json[43] */
#define CSG_GRID_A_CHECKLIST_COUNT        568u

/* Node IDs (1..68, <= CSG_VDOM_MAX_NODES=128) forming the Grid Part A DOM tree */
enum {
	CSG_GRID_A_NODE_ROOT                    = 1,
	CSG_GRID_A_NODE_VIEWPORT                = 2,
	CSG_GRID_A_NODE_THEME_ROOT              = 3,
	CSG_GRID_A_NODE_AGY_SHELL               = 4,
	CSG_GRID_A_NODE_INSET_SHELL             = 5,
	CSG_GRID_A_NODE_SIDEBAR_SPLIT           = 6,
	CSG_GRID_A_NODE_SIDEBAR_PANE            = 7,
	CSG_GRID_A_NODE_SIDEBAR_TOP_SPACER      = 8,
	CSG_GRID_A_NODE_SIDEBAR_NAV             = 9,
	CSG_GRID_A_NODE_SIDEBAR_DIVIDER         = 10,
	CSG_GRID_A_NODE_SIDEBAR_SCROLL_WRAP     = 11,
	CSG_GRID_A_NODE_CONV_LIST_SIDEBAR       = 12,
	CSG_GRID_A_NODE_CONV_VIRTUAL_STAGE      = 13,
	CSG_GRID_A_NODE_PINNED_SECTION_HEADER   = 14,
	CSG_GRID_A_NODE_CTRL_MORE_OPTIONS       = 15, /* controls.json[5] */
	CSG_GRID_A_NODE_CTRL_CREATE_PROJECT     = 16, /* controls.json[31] */
	CSG_GRID_A_NODE_SIDEBAR_SASH_TRACK      = 17,
	CSG_GRID_A_NODE_SIDEBAR_SASH_HANDLE     = 18,
	CSG_GRID_A_NODE_SIDEBAR_SASH_LINE       = 19,
	CSG_GRID_A_NODE_MAIN_SHEET              = 20,
	CSG_GRID_A_NODE_AUX_PANE_SPLIT          = 21,
	CSG_GRID_A_NODE_MAIN_CONTENT_COL        = 22,
	CSG_GRID_A_NODE_TITLEBAR_HEADER         = 23,
	CSG_GRID_A_NODE_TITLEBAR_BREADCRUMB     = 24,
	CSG_GRID_A_NODE_TITLEBAR_ANNOUNCEMENT   = 25,
	CSG_GRID_A_NODE_TITLEBAR_TOOLBAR        = 26,
	CSG_GRID_A_NODE_CTRL_MORE_ACTIONS       = 27, /* controls.json[69] */
	CSG_GRID_A_NODE_CTRL_HOTBOX             = 28, /* controls.json[70] */
	CSG_GRID_A_NODE_MAIN_CONTENT_BODY       = 29,
	CSG_GRID_A_NODE_TILING_GRID_HOST        = 30,
	CSG_GRID_A_NODE_TILING_PANE_PRIMARY     = 31,
	CSG_GRID_A_NODE_HOME_SURFACE            = 32,
	CSG_GRID_A_NODE_HOME_SCROLL             = 33,
	CSG_GRID_A_NODE_HOME_GREETING           = 34, /* data-testid=home-greeting */
	CSG_GRID_A_NODE_CARD_DECK_EDGE          = 35, /* data-testid=card-deck-edge */
	CSG_GRID_A_NODE_CARD_DECK_COUNTER       = 36, /* data-testid=card-deck-counter */
	CSG_GRID_A_NODE_COMPOSER_DOCK           = 37,
	CSG_GRID_A_NODE_HOLIDAY_CARD_WRAPPER    = 38,
	CSG_GRID_A_NODE_CTRL_GOT_IT             = 39, /* controls.json[73] */
	CSG_GRID_A_NODE_AGENT_INPUT_BOX         = 40,
	CSG_GRID_A_NODE_CTRL_HIDE_SEASONAL      = 41, /* controls.json[74] */
	CSG_GRID_A_NODE_COMPOSER_META_GRID      = 42,
	CSG_GRID_A_NODE_CTRL_WORKSPACE_BTN      = 43, /* controls.json[75] */
	CSG_GRID_A_NODE_CTRL_CHECKOUT_BTN       = 44, /* controls.json[76] */
	CSG_GRID_A_NODE_CTRL_MESSAGE_INPUT      = 45, /* controls.json[77] */
	CSG_GRID_A_NODE_COMPOSER_FOOTER         = 46,
	CSG_GRID_A_NODE_CTRL_ADD_CONTEXT        = 47, /* controls.json[78] */
	CSG_GRID_A_NODE_CTRL_HIDDEN_INPUT       = 48, /* controls.json[79] */
	CSG_GRID_A_NODE_AUX_SASH_TRACK          = 49,
	CSG_GRID_A_NODE_AUX_PANE_CONTAINER      = 50,
	CSG_GRID_A_NODE_AUX_HEADER_STRIP        = 51,
	CSG_GRID_A_NODE_AUX_TAB_SCROLLER        = 52,
	CSG_GRID_A_NODE_AUX_BODY_STAGE          = 53,
	CSG_GRID_A_NODE_AUX_FLOATING_COMPOSER   = 54, /* data-testid=aux-pane-floating-composer */
	CSG_GRID_A_NODE_AUX_FLOATING_HOST       = 55, /* data-testid=aux-pane-floating-composer-host */
	CSG_GRID_A_NODE_AUX_FLOATING_SHELF      = 56, /* data-testid=aux-pane-floating-composer-shelf */
	CSG_GRID_A_NODE_BROWSER_OVERLAY_HOST    = 57, /* data-testid=builtin-browser-overlay-host */
	CSG_GRID_A_NODE_SHEET_OVERLAY_CLIP      = 58,
	CSG_GRID_A_NODE_TOP_LEFT_CLUSTER        = 59,
	CSG_GRID_A_NODE_APP_LOGO_MENU_TRIGGER   = 60, /* data-testid=app-logo-menu-trigger */
	CSG_GRID_A_NODE_TOP_RIGHT_CLUSTER       = 61,
	CSG_GRID_A_NODE_COMMENT_OVERLAY_RECT    = 62, /* data-testid=comment-overlay-rect */
	CSG_GRID_A_NODE_COMMENT_THREAD          = 63, /* data-testid=comment-thread */
	CSG_GRID_A_NODE_COMMENTS_MODAL          = 64, /* data-testid=comments-modal */
	CSG_GRID_A_NODE_CLOUD_TRIGGER_PANEL     = 65, /* data-testid=cloud-trigger-editor-panel */
	CSG_GRID_A_NODE_COORDINATOR_HOVER_CARD  = 66, /* data-testid=coordinator-hover-card */
	CSG_GRID_A_NODE_CREDENTIAL_MODAL        = 67, /* data-testid=credential-modal */
	CSG_GRID_A_NODE_MODAL_BACKDROP          = 68, /* data-testid=modal-backdrop */
	CSG_GRID_A_NODE_CONV_ROW_SIDEBAR        = 69, /* data-testid=conversation-row-sidebar */
	CSG_GRID_A_NODE_CONV_ARCHIVE_BTN        = 70, /* data-testid=conversation-archive-button */
	CSG_GRID_A_NODE_CONV_KEBAB              = 71, /* data-testid=conversation-kebab */
	CSG_GRID_A_NODE_APP_LOGO_MENU           = 72, /* data-testid=app-logo-menu */
	CSG_GRID_A_NODE_PANE_TITLE_BAR          = 73  /* data-testid=pane-title-bar */
};

/* Event handler IDs (3100..3199 reserved for ui-grid-a) */
enum {
	CSG_GRID_A_EV_MORE_OPTIONS          = 3101,
	CSG_GRID_A_EV_CREATE_PROJECT        = 3102,
	CSG_GRID_A_EV_SIDEBAR_SASH_DRAG     = 3103,
	CSG_GRID_A_EV_MORE_ACTIONS          = 3104,
	CSG_GRID_A_EV_OPEN_HOTBOX           = 3105,
	CSG_GRID_A_EV_DISMISS_HOLIDAY       = 3106,
	CSG_GRID_A_EV_HIDE_SEASONAL         = 3107,
	CSG_GRID_A_EV_SELECT_WORKSPACE      = 3108,
	CSG_GRID_A_EV_SELECT_CHECKOUT       = 3109,
	CSG_GRID_A_EV_MESSAGE_INPUT         = 3110,
	CSG_GRID_A_EV_ADD_CONTEXT           = 3111,
	CSG_GRID_A_EV_HIDDEN_FILE_INPUT     = 3112,
	CSG_GRID_A_EV_AUX_SASH_DRAG         = 3113,
	CSG_GRID_A_EV_FLOATING_COMPOSER     = 3114,
	CSG_GRID_A_EV_APP_LOGO_MENU         = 3115,
	CSG_GRID_A_EV_MODAL_BACKDROP_CLICK  = 3116
};

#define CSG_GRID_A_EVMASK_CLICK   (1u << 1)
#define CSG_GRID_A_EVMASK_INPUT   (1u << 2)
#define CSG_GRID_A_EVMASK_KEYDOWN (1u << 4)

typedef enum {
	CSG_GRID_A_ROW_CONTROL     = 0,
	CSG_GRID_A_ROW_LIVE_ANCHOR = 1,
	CSG_GRID_A_ROW_JS_ANCHOR   = 2
} csg_grid_a_row_kind_t;

typedef struct csg_grid_a_checklist_row {
	const char           *id;       /* shell-grid-a-0001..0568 */
	const char           *anchor;   /* control label or data-testid */
	const char           *artifact; /* parity/dom/controls.json or parity/reverse/bundles/main.js */
	const char           *locator;  /* index N (...) or Lnnnn */
	csg_grid_a_row_kind_t kind;
} csg_grid_a_checklist_row_t;

typedef struct csg_grid_a_region {
	const char *name;
	const char *selector_or_testid;
	const char *geom_locator;
	float       x;
	float       y;
	float       w;
	float       h;
	float       min_w;
	float       max_w;
	const char *sizing_rule;
} csg_grid_a_region_t;

const csg_uikit_surface_t        *csg_uikit_grid_a_surface(void);
const csg_uikit_node_t           *csg_uikit_grid_a_find_node(uint16_t id);
const char                       *csg_uikit_grid_a_find_token(const char *css_var);
const csg_grid_a_checklist_row_t *csg_uikit_grid_a_checklist(size_t *out_count);
const csg_grid_a_checklist_row_t *csg_uikit_grid_a_find_anchor(const char *anchor);
const csg_grid_a_region_t        *csg_uikit_grid_a_regions(size_t *out_count);

#ifdef __cplusplus
}
#endif

#endif /* CSG_UIKIT_GRID_A_H */
