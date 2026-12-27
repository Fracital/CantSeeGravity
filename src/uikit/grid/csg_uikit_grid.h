#ifndef CSG_UIKIT_GRID_H
#define CSG_UIKIT_GRID_H

#include "web/csg_uikit.h"

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/*
 * Static-const C11 descriptor for the Antigravity workbench grid layout,
 * shell containers, split sashes, tiling grid, and state-driven conversation tree.
 *
 * Grounded in:
 *   - parity/dom/live_dom.json (sidebar-split, sidebar-sash, conversation-list-sidebar)
 *   - parity/dom/geometry.json (1829x983 viewport rects)
 *   - parity/css/custom_properties.json (Stock Dark + .agy-layout-vars)
 *   - parity/reverse/bundles/main.js (L18857..18870 SplitPane/Sash,
 *     L20245..20271 ConversationListSidebar virtualizer & empty state,
 *     L23593..23642 TilingGrid)
 *   - parity/reverse/asar/dist/preload.js (L2454..2485 window.agyMultiMonitorBridge)
 *
 * Zero hardcoded projects or conversations. Rows are populated strictly from
 * live runtime state into caller-owned zero-alloc buffers.
 * Zero heap allocations, zero idle timers.
 */

#define CSG_GRID_VIEWPORT_W          1829.0f
#define CSG_GRID_VIEWPORT_H           983.0f
#define CSG_GRID_SIDEBAR_DEFAULT_W    256.0f
#define CSG_GRID_SIDEBAR_MIN_W        256.0f
#define CSG_GRID_SIDEBAR_MAX_W        456.0f
#define CSG_GRID_SIDEBAR_MIN_FILL_W   309.0f
#define CSG_GRID_SASH_LINE_W            1.0f
#define CSG_GRID_SASH_HIT_W             8.0f
#define CSG_GRID_MAIN_SHEET_X         257.0f
#define CSG_GRID_MAIN_SHEET_W        1572.0f
#define CSG_GRID_TOOLBAR_H             40.0f
#define CSG_GRID_LIST_Y               169.0f
#define CSG_GRID_LIST_H               753.0f
#define CSG_GRID_SECTION_HEADER_H      24.0f
#define CSG_GRID_SECTION_GAP_H         14.0f
#define CSG_GRID_ROW_STRIDE_H          33.0f
#define CSG_GRID_ROW_INNER_H           32.0f
#define CSG_GRID_VIRTUAL_OVERSCAN      10u
#define CSG_GRID_MAX_TREE_ROWS         64u
#define CSG_GRID_TITLE_MAX             96u
#define CSG_GRID_ID_MAX                48u
#define CSG_GRID_MULTIMONITOR_CHANS    12u

/* Node IDs (1..34) forming the workbench grid shell and empty-state tree */
enum {
	CSG_GRID_NODE_ROOT                  = 1,
	CSG_GRID_NODE_VIEWPORT              = 2,
	CSG_GRID_NODE_THEME_ROOT            = 3,
	CSG_GRID_NODE_AGY_SHELL             = 4,
	CSG_GRID_NODE_INSET_SHELL           = 5,
	CSG_GRID_NODE_SIDEBAR_SPLIT         = 6,
	CSG_GRID_NODE_SIDEBAR_WRAP          = 7,
	CSG_GRID_NODE_SIDEBAR_PANE          = 8,
	CSG_GRID_NODE_SIDEBAR_TOP_SPACER    = 9,
	CSG_GRID_NODE_SIDEBAR_NAV           = 10,
	CSG_GRID_NODE_NEW_CONVERSATION_BTN  = 11,
	CSG_GRID_NODE_SIDEBAR_DIVIDER       = 12,
	CSG_GRID_NODE_SIDEBAR_SCROLL_HOST   = 13,
	CSG_GRID_NODE_CONV_LIST_SIDEBAR     = 14,
	CSG_GRID_NODE_CONV_LIST_EMPTY       = 15,
	CSG_GRID_NODE_BOTTOM_STICKY_SHELVES = 16,
	CSG_GRID_NODE_SIDEBAR_FOOTER        = 17,
	CSG_GRID_NODE_SASH_CONTAINER        = 18,
	CSG_GRID_NODE_SIDEBAR_SASH          = 19,
	CSG_GRID_NODE_SASH_HAIRLINE         = 20,
	CSG_GRID_NODE_MAIN_SHEET_WRAP       = 21,
	CSG_GRID_NODE_AUX_PANE_SPLIT        = 22,
	CSG_GRID_NODE_MAIN_SHEET            = 23,
	CSG_GRID_NODE_TILING_SPLIT          = 24,
	CSG_GRID_NODE_TILING_PANE_PRIMARY   = 25,
	CSG_GRID_NODE_TILING_SPLITTER       = 26,
	CSG_GRID_NODE_TILING_PANE_SECONDARY = 27,
	CSG_GRID_NODE_MAIN_TOOLBAR          = 28,
	CSG_GRID_NODE_TOOLBAR_LEFT_CLUSTER  = 29,
	CSG_GRID_NODE_TOOLBAR_DRAG_SPACER   = 30,
	CSG_GRID_NODE_TOOLBAR_RIGHT_CLUSTER = 31,
	CSG_GRID_NODE_BTN_MORE_ACTIONS      = 32,
	CSG_GRID_NODE_BTN_HOTBOX            = 33,
	CSG_GRID_NODE_BTN_TOGGLE_SIDE_PANEL = 34,
	CSG_GRID_NODE_PAGE_CONTAINER        = 35,
	CSG_GRID_NODE_AUX_SASH              = 36,
	CSG_GRID_NODE_AUX_PANEL             = 37,
	CSG_GRID_NODE_LAYOUT_VARS_STYLE     = 38
};

/* Event handler IDs (1501..1510 reserved for grid surface) */
enum {
	CSG_GRID_EV_NEW_CONVERSATION     = 1501,
	CSG_GRID_EV_SASH_DRAG_START      = 1502,
	CSG_GRID_EV_SASH_RESET           = 1503,
	CSG_GRID_EV_TILING_SPLITTER_DRAG = 1504,
	CSG_GRID_EV_MORE_ACTIONS         = 1505,
	CSG_GRID_EV_OPEN_HOTBOX          = 1506,
	CSG_GRID_EV_TOGGLE_SIDE_PANEL    = 1507,
	CSG_GRID_EV_AUX_SASH_DRAG        = 1508,
	CSG_GRID_EV_TREE_KEYDOWN         = 1509,
	CSG_GRID_EV_OPEN_ROW             = 1510
};

#define CSG_GRID_EVMASK_CLICK   (1u << 1)
#define CSG_GRID_EVMASK_KEYDOWN (1u << 4)

typedef enum {
	CSG_GRID_ROW_CONVERSATION = 0,
	CSG_GRID_ROW_PROJECT      = 1
} csg_grid_row_kind_t;

typedef enum {
	CSG_GRID_SECTION_PINNED = 0,
	CSG_GRID_SECTION_UNREAD = 1
} csg_grid_section_t;

typedef enum {
	CSG_GRID_ROW_STATUS_IDLE    = 0,
	CSG_GRID_ROW_STATUS_LOADING = 1,
	CSG_GRID_ROW_STATUS_UNREAD  = 2
} csg_grid_row_status_t;

typedef struct csg_grid_tree_row {
	char                  id[CSG_GRID_ID_MAX];
	char                  title[CSG_GRID_TITLE_MAX];
	csg_grid_row_kind_t   kind;
	csg_grid_section_t    section;
	csg_grid_row_status_t status;
} csg_grid_tree_row_t;

/* Zero-alloc runtime tree store (populated from live state, never hardcoded) */
typedef struct csg_grid_tree_state {
	csg_grid_tree_row_t rows[CSG_GRID_MAX_TREE_ROWS];
	size_t              count;
	int32_t             selected_index;
} csg_grid_tree_state_t;

typedef struct csg_grid_ipc_channel {
	const char *channel;
	const char *bridge_method;
	uint8_t     is_event; /* 0 = invoke, 1 = on() listener */
} csg_grid_ipc_channel_t;

const csg_uikit_surface_t    *csg_uikit_grid_surface(void);
const csg_uikit_node_t       *csg_uikit_grid_find_node(uint16_t id);
const char                   *csg_uikit_grid_find_token(const char *css_var);
const csg_grid_ipc_channel_t *csg_uikit_grid_multimonitor_channels(void);
size_t                        csg_uikit_grid_multimonitor_channel_count(void);

/* Zero-alloc runtime tree state operations */
void csg_grid_tree_init(csg_grid_tree_state_t *state);
int  csg_grid_tree_push_row(csg_grid_tree_state_t *state, const char *id,
                            const char *title, csg_grid_row_kind_t kind,
                            csg_grid_section_t section, csg_grid_row_status_t status);
int  csg_grid_tree_select(csg_grid_tree_state_t *state, const char *id);

typedef enum {
	CSG_GRID_LAYOUT_SINGLE     = 0,
	CSG_GRID_LAYOUT_SPLIT_H    = 1,
	CSG_GRID_LAYOUT_SPLIT_V    = 2,
	CSG_GRID_LAYOUT_AUX_DOCKED = 3,
	CSG_GRID_LAYOUT_COUNT      = 4
} csg_grid_layout_mode_t;

typedef struct csg_grid_layout_rects {
	float primary_x, primary_y, primary_w, primary_h;
	float splitter_x, splitter_y, splitter_w, splitter_h;
	float secondary_x, secondary_y, secondary_w, secondary_h;
	float aux_x, aux_y, aux_w, aux_h;
} csg_grid_layout_rects_t;

/* Verbatim hubZoom.js + ipcHandlers.js:622-623 constants */
#define CSG_GRID_ZOOM_STEP           0.5f
#define CSG_GRID_ZOOM_BASE           1.2f
#define CSG_GRID_ZOOM_MIN_FACTOR     0.25f
#define CSG_GRID_ZOOM_MAX_FACTOR     5.0f
#define CSG_GRID_ZOOM_DEFAULT_LEVEL  0.0f
#define CSG_GRID_FONT_BASE_PX       14.0f

/* Pure layout math, multimonitor rotation & hubZoom matching parity/reverse/ */
float csg_grid_clamp_sidebar_w(float viewport_w, float requested_w, int collapsed);
float csg_grid_clamp_tiling_pct(float container_px, int is_vertical, float requested_pct);
void  csg_grid_virtual_range(float scroll_top, float viewport_h, size_t item_count,
                             size_t *out_start, size_t *out_end);
csg_grid_layout_mode_t csg_grid_rotate_layout(csg_grid_layout_mode_t current);
void csg_grid_compute_layout_rects(float viewport_w, float viewport_h, float sidebar_w,
                                   csg_grid_layout_mode_t mode, float split_pct,
                                   csg_grid_layout_rects_t *out);
float csg_grid_zoom_step(float current_level, int action); /* +1=in, -1=out, 0=reset */
float csg_grid_zoom_factor(float zoom_level);              /* 1.2^zoom_level */

#ifdef __cplusplus
}
#endif

#endif /* CSG_UIKIT_GRID_H */
