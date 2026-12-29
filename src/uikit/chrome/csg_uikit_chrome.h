#ifndef CSG_UIKIT_CHROME_H
#define CSG_UIKIT_CHROME_H

#include "web/csg_uikit.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/*
 * Static-const C11 descriptor for the Darkmatter Workbench Window Chrome,
 * Traffic Lights / Custom Frameless Controls, Zoom Controller, Window Bounds,
 * and Multi-Monitor Bridge.
 *
 * Grounded in:
 *   - parity/dom/geometry.json (viewport 1829x983, geom[11], [761..772], [894..915])
 *   - parity/dom/live_dom.json (titlebar & cluster buttons, app-region: no-drag)
 *   - parity/css/custom_properties.json & compiled_tailwind.css (--color-window-close)
 *   - parity/reverse/asar/dist/{preload.js,ipcHandlers.js,customWindowControls.js,
 *     windowState.js,hubZoom.js,menu.js,customPatches.js}
 *   - parity/reverse/bundles/main.js:L19240-19247, L22117-22140, L23559-23591
 *
 * Zero heap allocation, zero idle timers, static const data only.
 */

#define CSG_CHROME_VIEWPORT_W          1829.0f
#define CSG_CHROME_VIEWPORT_H          983.0f
#define CSG_CHROME_SIDEBAR_W           256.0f
#define CSG_CHROME_TITLEBAR_H          40.0f
#define CSG_CHROME_CONTROLS_RESERVE_W  96.0f
#define CSG_CHROME_ICON_BTN_SIZE       28.0f

/* Window bounds defaults matching parity/reverse/asar/dist/windowState.js */
#define CSG_WIN_DEFAULT_W              1400
#define CSG_WIN_DEFAULT_H              900
#define CSG_WIN_MIN_W                  500
#define CSG_WIN_MIN_H                  400
#define CSG_WIN_MIN_VISIBLE_PX         64
#define CSG_WIN_CASCADE_OFFSET_PX      28
#define CSG_WIN_SAVE_DEBOUNCE_MS       250

/* Hub zoom step matching parity/reverse/asar/dist/hubZoom.js */
#define CSG_HUB_ZOOM_STEP              0.5f

/* Registered numeric surface ID in src/web/csg_uikit.h (CSG_SURF_ID_CHROME = 27) */
#define CSG_CHROME_SUGGESTED_SURFACE_ID 27u

/* Window control glyph kinds matching chrome_controller.js WINDOW_CONTROL_GLYPHS */
enum {
	CSG_CHROME_GLYPH_MINIMIZE = 0,
	CSG_CHROME_GLYPH_MAXIMIZE = 1,
	CSG_CHROME_GLYPH_RESTORE  = 2,
	CSG_CHROME_GLYPH_CLOSE    = 3
};

/* Chrome platform modes matching web/ui/chrome/index.html data-chrome-platform */
enum {
	CSG_CHROME_PLATFORM_LINUX   = 0,
	CSG_CHROME_PLATFORM_WINDOWS = 1,
	CSG_CHROME_PLATFORM_MACOS   = 2
};

/* Independent zoom bounds matching chrome_controller.js (25%..500%) */
#define CSG_CHROME_ZOOM_PCT_MIN        25
#define CSG_CHROME_ZOOM_PCT_MAX        500
#define CSG_CHROME_ZOOM_PCT_DEFAULT    100

/* Node IDs (700..773) forming a 1:1 tree with web/ui/chrome/index.html */
enum {
	CSG_CHROME_NODE_ROOT                    = 700,
	CSG_CHROME_NODE_AGY_SHELL               = 701,
	CSG_CHROME_NODE_AGY_INSET_SHELL         = 702,
	CSG_CHROME_NODE_TOP_LEFT_CLUSTER        = 703,
	CSG_CHROME_NODE_WIN_CONTROLS_RESERVE    = 704,
	CSG_CHROME_NODE_LEGACY_RESERVE          = 705,
	CSG_CHROME_NODE_BRAND_TRIGGER           = 706,
	CSG_CHROME_NODE_BTN_SIDEBAR_TOGGLE      = 707,
	CSG_CHROME_NODE_BTN_SEARCH              = 708,
	CSG_CHROME_NODE_SIDEBAR_SPLIT           = 709,
	CSG_CHROME_NODE_SIDEBAR_PANE            = 710,
	CSG_CHROME_NODE_SIDEBAR_TOP_SPACER      = 711,
	CSG_CHROME_NODE_SSH_SWITCHER_STATUS     = 712,
	CSG_CHROME_NODE_SSH_SWITCHER_LOCAL_BTN  = 713,
	CSG_CHROME_NODE_MAIN_SHEET              = 714,
	CSG_CHROME_NODE_TITLEBAR_WRAP           = 715,
	CSG_CHROME_NODE_TITLEBAR_CONTAINER      = 716,
	CSG_CHROME_NODE_TITLEBAR_LEFT           = 717,
	CSG_CHROME_NODE_CLOUD_ICON              = 718,
	CSG_CHROME_NODE_ANNOUNCEMENT_SLOT       = 719,
	CSG_CHROME_NODE_PANE_TOOLBAR            = 720,
	CSG_CHROME_NODE_BTN_MORE_ACTIONS        = 721,
	CSG_CHROME_NODE_BTN_HOTBOX              = 722,
	CSG_CHROME_NODE_CUSTOM_CONTROLS_DIVIDER = 723,
	CSG_CHROME_NODE_MM_STATE_READOUT        = 724,
	CSG_CHROME_NODE_MM_TOGGLE_BTN           = 725,
	CSG_CHROME_NODE_MM_SWAP_BTN             = 726,
	CSG_CHROME_NODE_MM_RESNAP_BTN           = 727,
	CSG_CHROME_NODE_MM_REBALANCE_BTN        = 728,
	CSG_CHROME_NODE_MEDIA_ZOOM_CONTROLS     = 729,
	CSG_CHROME_NODE_MEDIA_ZOOM_OUT          = 730,
	CSG_CHROME_NODE_MEDIA_ZOOM_RESET        = 731,
	CSG_CHROME_NODE_MEDIA_ZOOM_PERCENT      = 732,
	CSG_CHROME_NODE_MEDIA_ZOOM_IN           = 733,
	CSG_CHROME_NODE_MODAL_ZOOM_CONTROLS     = 734,
	CSG_CHROME_NODE_MODAL_ZOOM_OUT          = 735,
	CSG_CHROME_NODE_MODAL_ZOOM_RESET        = 736,
	CSG_CHROME_NODE_MODAL_ZOOM_IN           = 737,
	CSG_CHROME_NODE_TOOLBAR_ZOOM_GROUP      = 738,
	CSG_CHROME_NODE_TOOLBAR_ZOOM_OUT        = 739,
	CSG_CHROME_NODE_TOOLBAR_ZOOM_LEVEL      = 740,
	CSG_CHROME_NODE_TOOLBAR_ZOOM_IN         = 741,
	CSG_CHROME_NODE_URL_CHROME_IMPORT       = 742,
	CSG_CHROME_NODE_URL_CHROME_PROFILE_SEL  = 743,
	CSG_CHROME_NODE_URL_CHROME_IMPORT_BTN   = 744,
	CSG_CHROME_NODE_URL_CHROME_LOADING      = 745,
	CSG_CHROME_NODE_URL_CHROME_EXCLUDED     = 746,
	CSG_CHROME_NODE_URL_CHROME_SUCCESS      = 747,
	CSG_CHROME_NODE_URL_CHROME_REMOTE_DBG   = 748,
	CSG_CHROME_NODE_URL_CHROME_COPY_DBG     = 749,
	CSG_CHROME_NODE_URL_CHROME_INELIGIBLE   = 750,
	CSG_CHROME_NODE_CHROME_LOG              = 751,
	CSG_CHROME_NODE_DETACHED_SPACER         = 752,
	CSG_CHROME_NODE_AUX_SIDE_PANEL          = 753,
	CSG_CHROME_NODE_TOP_RIGHT_CLUSTER       = 754,
	CSG_CHROME_NODE_BTN_AUX_TOGGLE          = 755,
	CSG_CHROME_NODE_APP_LOGO_MENU           = 756,
	CSG_CHROME_NODE_APP_MENU_RELAUNCH       = 757,
	CSG_CHROME_NODE_APP_LOGO_ZOOM_TRIGGER   = 758,
	CSG_CHROME_NODE_APP_MENU_DEVTOOLS       = 759,
	CSG_CHROME_NODE_APP_LOGO_ZOOM_SUBMENU   = 760,
	CSG_CHROME_NODE_APP_MENU_ZOOM_IN        = 761,
	CSG_CHROME_NODE_APP_MENU_ZOOM_OUT       = 762,
	CSG_CHROME_NODE_APP_MENU_ZOOM_RESET     = 763,
	CSG_CHROME_NODE_TITLEBAR_MORE_MENU      = 764,
	CSG_CHROME_NODE_COPY_LINK_ITEM          = 765,
	CSG_CHROME_NODE_CONTEXT_MENU_POPUP      = 766,
	CSG_CHROME_NODE_CONTEXT_SUBMENU_TRIGGER = 767,
	CSG_CHROME_NODE_LINK_DEFAULT_HINT       = 768,
	CSG_CHROME_NODE_CONTEXT_MENU_SUBMENU    = 769,
	CSG_CHROME_NODE_CUSTOM_WIN_CONTROLS     = 770,
	CSG_CHROME_NODE_BTN_WIN_MINIMIZE        = 771,
	CSG_CHROME_NODE_BTN_WIN_MAXIMIZE        = 772,
	CSG_CHROME_NODE_BTN_WIN_CLOSE           = 773,
	CSG_CHROME_NODE_NAV_BACK_BTN            = 774,
	CSG_CHROME_NODE_HEADER_NAV_BACK         = 775,
	CSG_CHROME_NODE_NAV_FORWARD_BTN         = 776,
	CSG_CHROME_NODE_HEADER_NAV_FORWARD      = 777,
	CSG_CHROME_NODE_TAB_CLOSE_BTN           = 778,
	CSG_CHROME_NODE_FX_BG_HOST              = 779,
	CSG_CHROME_NODE_FX_BG_CANVAS            = 780,
	CSG_CHROME_NODE_FX_BG_DIM               = 781,
	CSG_CHROME_NODE_PWA_INSTALL_BTN         = 782,
	CSG_CHROME_NODE_PWA_INSTALL_ID          = 783,
	CSG_CHROME_NODE_OPEN_EDITOR_BTN         = 784,
	CSG_CHROME_NODE_OPEN_EDITOR_ID          = 785,
	CSG_CHROME_NODE_SIDE_PANEL_SCROLLER     = 786,
	CSG_CHROME_NODE_TABSTRIP_DOWNLOADS_BTN  = 787,
	CSG_CHROME_NODE_TABSTRIP_DOWNLOADS_TID  = 788
};

/* Event IDs (1701..1717 reserved for chrome surface; shell events 1007..1010 shared) */
enum {
	CSG_CHROME_EV_WINDOW_MINIMIZE       = 1701,
	CSG_CHROME_EV_WINDOW_MAXIMIZE       = 1702,
	CSG_CHROME_EV_WINDOW_CLOSE          = 1703,
	CSG_CHROME_EV_APP_LOGO_MENU         = 1704,
	CSG_CHROME_EV_ZOOM_IN               = 1705,
	CSG_CHROME_EV_ZOOM_OUT              = 1706,
	CSG_CHROME_EV_ZOOM_RESET            = 1707,
	CSG_CHROME_EV_TOGGLE_DEVTOOLS       = 1708,
	CSG_CHROME_EV_RELAUNCH_APP          = 1709,
	CSG_CHROME_EV_CONTEXT_MENU_OPEN     = 1710,
	CSG_CHROME_EV_CONTEXT_MENU_CLOSE    = 1711,
	CSG_CHROME_EV_COPY_TITLEBAR_LINK    = 1712,
	CSG_CHROME_EV_MM_TOGGLE_ENABLED     = 1713,
	CSG_CHROME_EV_MM_SWAP_MONITORS      = 1714,
	CSG_CHROME_EV_MM_RESNAP             = 1715,
	CSG_CHROME_EV_MM_REBALANCE          = 1716,
	CSG_CHROME_EV_SSH_SWITCH_LOCAL      = 1717,
	CSG_CHROME_EV_PWA_INSTALL           = 1718,
	CSG_CHROME_EV_MEDIA_ZOOM_IN         = 1719,
	CSG_CHROME_EV_MEDIA_ZOOM_OUT        = 1720,
	CSG_CHROME_EV_MEDIA_ZOOM_RESET      = 1721,
	CSG_CHROME_EV_MODAL_ZOOM_IN         = 1722,
	CSG_CHROME_EV_MODAL_ZOOM_OUT        = 1723,
	CSG_CHROME_EV_MODAL_ZOOM_RESET      = 1724,
	CSG_CHROME_EV_TOOLBAR_ZOOM_CHANGE   = 1725,
	CSG_CHROME_EV_TOGGLE_SIDEBAR        = 1008,
	CSG_CHROME_EV_OPEN_SEARCH           = 1009,
	CSG_CHROME_EV_TOGGLE_AUX_PANEL      = 1010,
	CSG_CHROME_EV_MORE_ACTIONS          = 1007
};

#define CSG_CHROME_EVMASK_CLICK (1u << 1)

/* Static-const IPC channel descriptor for window chrome & multi-monitor */
typedef struct csg_chrome_ipc_channel {
	const char *channel;
	const char *direction; /* "invoke" or "push" */
	const char *checklist_id;
	const char *locator;
} csg_chrome_ipc_channel_t;

typedef struct csg_window_rect {
	int32_t x;
	int32_t y;
	int32_t width;
	int32_t height;
} csg_window_rect_t;

typedef struct csg_window_state {
	bool    has_coords;
	int32_t x;
	int32_t y;
	int32_t width;
	int32_t height;
	bool    is_maximized;
	bool    is_fullscreen;
} csg_window_state_t;

typedef enum {
	CSG_ZOOM_IN    = 0,
	CSG_ZOOM_OUT   = 1,
	CSG_ZOOM_RESET = 2
} csg_zoom_action_t;

typedef enum {
	CSG_MM_PIN_NONE      = 0,
	CSG_MM_PIN_PRIMARY   = 1,
	CSG_MM_PIN_SECONDARY = 2
} csg_mm_pin_t;

typedef struct csg_mm_rebalance_result {
	uint16_t primary_count;
	uint16_t secondary_count;
} csg_mm_rebalance_result_t;

typedef struct csg_chrome_ui_state {
	bool     is_maximized;
	bool     is_minimized;
	bool     is_closed;
	bool     devtools_open;
	bool     sidebar_collapsed;
	bool     aux_open;
	bool     app_menu_open;
	bool     zoom_submenu_open;
	bool     more_menu_open;
	bool     ctx_menu_open;
	bool     ctx_submenu_open;
	bool     mm_enabled;
	uint8_t  platform;
	float    zoom_level;
	int16_t  media_viewport_pct;
	int16_t  media_modal_pct;
	int16_t  toolbar_zoom_pct;
	uint32_t relaunch_count;
	uint32_t resnap_count;
	uint32_t rebalance_count;
} csg_chrome_ui_state_t;

const csg_uikit_surface_t      *csg_uikit_chrome_surface(void);
const csg_uikit_node_t         *csg_uikit_chrome_find_node(uint16_t id);
const char                     *csg_uikit_chrome_find_token(const char *css_var);
const csg_chrome_ipc_channel_t *csg_uikit_chrome_ipc_table(size_t *out_count);

/* Pure zero-alloc WASM binary VDOM patch emitter and UI state reducers */
const char *csg_chrome_control_glyph_svg(uint8_t glyph_kind);
void        csg_chrome_state_init(csg_chrome_ui_state_t *st);
int32_t     csg_chrome_clamp_zoom_pct(int32_t pct);
bool        csg_chrome_state_apply_event(
	csg_chrome_ui_state_t *st,
	uint16_t event_id,
	int32_t value);
uint32_t    csg_uikit_chrome_emit_patch(uint8_t *out_buf, uint32_t out_cap);
uint32_t    csg_uikit_chrome_emit_state_patch(
	const csg_chrome_ui_state_t *st,
	uint8_t *out_buf,
	uint32_t out_cap);

/* Pure zero-alloc window bounds, zoom, and multi-monitor helpers */
csg_window_state_t csg_window_state_resolve(
	csg_window_state_t state,
	const csg_window_rect_t *displays,
	size_t display_count);

csg_window_state_t csg_window_state_cascade(
	csg_window_state_t base,
	const csg_window_rect_t *display_area);

float csg_hub_zoom_step(float current_level, csg_zoom_action_t action, bool clamp_remote);

csg_mm_rebalance_result_t csg_multimonitor_rebalance(
	const csg_mm_pin_t *pins,
	size_t pane_count,
	uint8_t *out_sides);

#ifdef __cplusplus
}
#endif

#endif /* CSG_UIKIT_CHROME_H */
