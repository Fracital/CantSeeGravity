#ifndef CSG_SIDEBAR_PORT_H
#define CSG_SIDEBAR_PORT_H

#include "web/csg_uikit.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/*
 * Line-by-line C11 port of the Antigravity desktop workbench sidebar.
 * Grounded in:
 *   - parity/dom/live_dom.json (773 sidebar nodes, 1829x983 viewport)
 *   - parity/dom/geometry.json (916 elements, exact captured rects)
 *   - parity/dom/controls.json (86 controls)
 *   - parity/css/custom_properties.json (Stock Dark resolved tokens)
 *   - parity/reverse/bundles/main.js (sidebar-split @12075292, Xwe/c4 @11513381,
 *     role:"navigation" @11715300, sidebar-navigation-items @11718468,
 *     settings-button @11722682, sidebar-toggle/$pe @11242341,
 *     pinned-section-header/mye @11568329, customize-sidebar-button @11583969,
 *     sidebar-add-project-button @11560737, conversation-archive-button @10285057,
 *     conversation-kebab @10259725, status-loading-spinner @8599962,
 *     status-unread-dot @8602041, toggle-aux-sidebar @12078766)
 *
 * Strict C11, zero heap allocation, zero idle timers, static const descriptors.
 */

#define CSG_SB_PORT_SURFACE_ID     17u
#define CSG_SB_PORT_EVENT_BASE     2900u
#define CSG_SB_PORT_VIEWPORT_W     1829.0f
#define CSG_SB_PORT_VIEWPORT_H     983.0f
#define CSG_SB_PORT_DEFAULT_W      256.0f
#define CSG_SB_PORT_MIN_W          200.0f
#define CSG_SB_PORT_MAX_W          480.0f
#define CSG_SB_PORT_SASH_W         8.0f
#define CSG_SB_PORT_TOP_SPACER_H   40.0f
#define CSG_SB_PORT_ROW_H          33.0f
#define CSG_SB_PORT_ROW_INNER_H    32.0f
#define CSG_SB_PORT_HEADER_H       24.0f
#define CSG_SB_PORT_SECTION_GAP_H  14.0f
#define CSG_SB_PORT_MAX_CONV_ID    64u

/* Node IDs (1..60) matching the reference DOM tree in exact preorder. */
enum {
	CSG_SBP_NODE_SPLIT                   = 1,
	CSG_SBP_NODE_PANE                    = 2,
	CSG_SBP_NODE_PANE_INNER              = 3,
	CSG_SBP_NODE_CONTENTS_VARS           = 4,
	CSG_SBP_NODE_NAV_ROOT                = 5,
	CSG_SBP_NODE_TOP_SPACER              = 6,
	CSG_SBP_NODE_TOP_SPACER_INNER        = 7,
	CSG_SBP_NODE_NAV_WRAP                = 8,
	CSG_SBP_NODE_NAV_ITEMS               = 9,
	CSG_SBP_NODE_NEW_CONV_BTN            = 10,
	CSG_SBP_NODE_NEW_CONV_ICON           = 11,
	CSG_SBP_NODE_NEW_CONV_LABEL          = 12,
	CSG_SBP_NODE_NEW_CONV_SHORTCUT       = 13,
	CSG_SBP_NODE_AUTOMATIONS_BTN         = 14,
	CSG_SBP_NODE_AUTOMATIONS_ICON        = 15,
	CSG_SBP_NODE_AUTOMATIONS_LABEL       = 16,
	CSG_SBP_NODE_PLUGINS_GROUP           = 17,
	CSG_SBP_NODE_PLUGINS_BTN             = 18,
	CSG_SBP_NODE_PLUGINS_ICON            = 19,
	CSG_SBP_NODE_PLUGINS_LABEL           = 20,
	CSG_SBP_NODE_TOP_DIVIDER             = 21,
	CSG_SBP_NODE_SCROLL_OUTER            = 22,
	CSG_SBP_NODE_SCROLL_REL              = 23,
	CSG_SBP_NODE_SCROLL_INNER            = 24,
	CSG_SBP_NODE_CONV_LIST               = 25,
	CSG_SBP_NODE_CONV_CANVAS             = 26,
	CSG_SBP_NODE_PINNED_STICKY           = 27,
	CSG_SBP_NODE_PINNED_HEADER           = 28,
	CSG_SBP_NODE_PINNED_TOGGLE_BTN       = 29,
	CSG_SBP_NODE_PINNED_LABEL            = 30,
	CSG_SBP_NODE_PINNED_CHEVRON          = 31,
	CSG_SBP_NODE_PINNED_ACTIONS_BTN      = 32,
	CSG_SBP_NODE_CUSTOMIZE_SIDEBAR_BTN   = 33,
	CSG_SBP_NODE_CONV_ROW                = 34,
	CSG_SBP_NODE_CONV_ROW_LINK           = 35,
	CSG_SBP_NODE_CONV_ROW_TITLE          = 36,
	CSG_SBP_NODE_CONV_ROW_ACTIONS        = 37,
	CSG_SBP_NODE_CONV_ARCHIVE_BTN        = 38,
	CSG_SBP_NODE_CONV_KEBAB_BTN          = 39,
	CSG_SBP_NODE_CONV_ROW_AGE            = 40,
	CSG_SBP_NODE_STATUS_SPINNER          = 41,
	CSG_SBP_NODE_STATUS_UNREAD_DOT       = 42,
	CSG_SBP_NODE_SECTION_GAP             = 43,
	CSG_SBP_NODE_UNREAD_HEADER           = 44,
	CSG_SBP_NODE_UNREAD_TOGGLE_BTN       = 45,
	CSG_SBP_NODE_UNREAD_LABEL            = 46,
	CSG_SBP_NODE_UNREAD_CHEVRON          = 47,
	CSG_SBP_NODE_ADD_PROJECT_BTN         = 48,
	CSG_SBP_NODE_BOTTOM_DIVIDER          = 49,
	CSG_SBP_NODE_FOOTER_WRAP             = 50,
	CSG_SBP_NODE_SETTINGS_BTN            = 51,
	CSG_SBP_NODE_SETTINGS_ICON           = 52,
	CSG_SBP_NODE_SETTINGS_LABEL          = 53,
	CSG_SBP_NODE_SASH_WRAP               = 54,
	CSG_SBP_NODE_SASH                    = 55,
	CSG_SBP_NODE_TOPLEFT_OVERLAY         = 56,
	CSG_SBP_NODE_WORDMARK                = 57,
	CSG_SBP_NODE_SIDEBAR_TOGGLE_BTN      = 58,
	CSG_SBP_NODE_SIDEBAR_SEARCH_BTN      = 59,
	CSG_SBP_NODE_TOGGLE_AUX_SIDEBAR_BTN  = 60
};

/* Event IDs (2901..2916, reserved SIDEBAR_PORT range 2900-2999). */
enum {
	CSG_SBP_EV_NEW_CONVERSATION          = 2901,
	CSG_SBP_EV_AUTOMATIONS_OPEN          = 2902,
	CSG_SBP_EV_PLUGINS_OPEN              = 2903,
	CSG_SBP_EV_PINNED_TOGGLE             = 2904,
	CSG_SBP_EV_PINNED_ACTIONS            = 2905,
	CSG_SBP_EV_CUSTOMIZE_SIDEBAR         = 2906,
	CSG_SBP_EV_CONVERSATION_OPEN         = 2907,
	CSG_SBP_EV_CONVERSATION_ARCHIVE      = 2908,
	CSG_SBP_EV_CONVERSATION_KEBAB        = 2909,
	CSG_SBP_EV_UNREAD_TOGGLE             = 2910,
	CSG_SBP_EV_CREATE_PROJECT            = 2911,
	CSG_SBP_EV_SETTINGS_OPEN             = 2912,
	CSG_SBP_EV_SASH_RESIZE               = 2913,
	CSG_SBP_EV_SIDEBAR_TOGGLE            = 2914,
	CSG_SBP_EV_SEARCH_CONVERSATIONS      = 2915,
	CSG_SBP_EV_TOGGLE_AUX_SIDEBAR        = 2916
};

/* Verbatim SVG glyph IDs (1..13) extracted from parity/reverse/bundles/main.js. */
typedef enum {
	CSG_SB_GLYPH_ADD                     = 1,
	CSG_SB_GLYPH_SCHEDULE                = 2,
	CSG_SB_GLYPH_DASHBOARD_CUSTOMIZE     = 3,
	CSG_SB_GLYPH_CHEVRON_DOWN            = 4,
	CSG_SB_GLYPH_MORE_VERT               = 5,
	CSG_SB_GLYPH_TUNE                    = 6,
	CSG_SB_GLYPH_ARCHIVE                 = 7,
	CSG_SB_GLYPH_CREATE_NEW_FOLDER_1     = 8,
	CSG_SB_GLYPH_CREATE_NEW_FOLDER_2     = 9,
	CSG_SB_GLYPH_SETTINGS                = 10,
	CSG_SB_GLYPH_DOCK_TO_RIGHT_FILL      = 11,
	CSG_SB_GLYPH_SEARCH                  = 12,
	CSG_SB_GLYPH_DOCK_TO_LEFT            = 13
} csg_sidebar_port_glyph_id_t;

typedef struct {
	csg_sidebar_port_glyph_id_t id;
	const char                 *name;
	const char                 *view_box;
	uint16_t                    width;
	uint16_t                    height;
	uint32_t                    main_js_offset;
	uint32_t                    path_len;
	const char                 *path_d;
} csg_sidebar_port_glyph_t;

typedef struct {
	float    sidebar_width;
	bool     sidebar_open;
	bool     aux_sidebar_open;
	bool     pinned_collapsed;
	bool     unread_collapsed;
	bool     search_open;
	bool     customize_open;
	bool     pinned_menu_open;
	bool     create_project_open;
	uint16_t last_event_id;
	uint32_t dispatch_count;
	uint32_t alloc_count;
	uint32_t idle_timer_count;
	char     active_route[64];
	char     active_conversation_id[CSG_SB_PORT_MAX_CONV_ID];
} csg_sidebar_port_state_t;

extern const csg_uikit_surface_t csg_sidebar_port_surface;

const csg_uikit_surface_t       *csg_sidebar_port_get_surface(void);
const csg_sidebar_port_glyph_t  *csg_sidebar_port_get_glyphs(size_t *out_count);
const csg_sidebar_port_glyph_t  *csg_sidebar_port_find_glyph(csg_sidebar_port_glyph_id_t id);
const csg_uikit_node_t          *csg_sidebar_port_find_node(uint16_t node_id);
const csg_uikit_event_binding_t *csg_sidebar_port_find_event(uint16_t event_id);

void  csg_sidebar_port_init(csg_sidebar_port_state_t *st);
float csg_sidebar_port_clamp_width(float width_px);
bool  csg_sidebar_port_dispatch(csg_sidebar_port_state_t *st,
                                uint16_t event_id,
                                float numeric_arg,
                                const char *str_arg);

#ifdef __cplusplus
}
#endif

#endif /* CSG_SIDEBAR_PORT_H */
