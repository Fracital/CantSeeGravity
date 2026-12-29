#ifndef CSG_UIKIT_HEADER_H
#define CSG_UIKIT_HEADER_H

#include "web/csg_uikit.h"

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/*
 * Static-const C11 descriptor for the Darkmatter Workbench Top Tab Strip & Header Row.
 *
 * Grounded in:
 *   - parity/css/stylesheets/live.css (#agy-browser-tabstrip.agy-tabstrip--top, .agy-tab)
 *   - parity/dom/live_dom.json & parity/dom/geometry.json (viewport 1829x983)
 *   - parity/dom/controls.json ([69], [70], [83], [84], [85])
 *   - parity/dom/menus/diffs/13_header_more_menu.json (1577,38,180x37)
 *   - parity/css/custom_properties.json (shared 41 tokens matching ui-shell)
 *   - parity/reverse/bundles/main.js (41 header/toolbar data-testid anchors)
 *
 * Zero heap allocations, zero idle timers, static const data only.
 */

#define CSG_HEADER_VIEWPORT_W  1829.0f
#define CSG_HEADER_VIEWPORT_H  983.0f
#define CSG_HEADER_SIDEBAR_W   256.0f
#define CSG_HEADER_TABSTRIP_H  36.0f
#define CSG_HEADER_HEIGHT      40.0f

#define CSG_HEADER_MORE_MENU_X 1577.0f
#define CSG_HEADER_MORE_MENU_Y 38.0f
#define CSG_HEADER_MORE_MENU_W 180.0f
#define CSG_HEADER_MORE_MENU_H 37.0f

#define CSG_HEADER_BRAND_LOGO_PATH   "/brand/svg/darkmatter-logo.svg"
#define CSG_HEADER_BRAND_LOGO_SYMBOL "csg-icon-72"

/* Node IDs (1..36) forming the top tab strip + header row DOM tree */
enum {
	CSG_HEADER_NODE_ROOT                  = 1,
	CSG_HEADER_NODE_TABSTRIP_BAR          = 2,
	CSG_HEADER_NODE_TABSTRIP_VIEWPORT     = 3,
	CSG_HEADER_NODE_TABSTRIP_TABS         = 4,
	CSG_HEADER_NODE_TABSTRIP_NEW_BTN      = 5,
	CSG_HEADER_NODE_TABSTRIP_WINCONTROLS  = 6,
	CSG_HEADER_NODE_WIN_MINIMIZE          = 7,
	CSG_HEADER_NODE_WIN_MAXIMIZE          = 8,
	CSG_HEADER_NODE_WIN_CLOSE             = 9,
	CSG_HEADER_NODE_HEADER_ROW            = 10,
	CSG_HEADER_NODE_TOP_LEFT_CLUSTER      = 11,
	CSG_HEADER_NODE_BRAND_DROPDOWN        = 12,
	CSG_HEADER_NODE_BRAND_LOGO            = 13,
	CSG_HEADER_NODE_BRAND_CHEVRON         = 14,
	CSG_HEADER_NODE_BTN_SIDEBAR_TOGGLE    = 15,
	CSG_HEADER_NODE_BTN_NAV_BACK          = 16,
	CSG_HEADER_NODE_BTN_NAV_FORWARD       = 17,
	CSG_HEADER_NODE_BTN_SEARCH            = 18,
	CSG_HEADER_NODE_MAIN_CONTENT_HEADER   = 19,
	CSG_HEADER_NODE_TITLEBAR_CONTAINER    = 20,
	CSG_HEADER_NODE_TITLEBAR_LEADING      = 21,
	CSG_HEADER_NODE_ANNOUNCEMENT_SLOT     = 22,
	CSG_HEADER_NODE_PANE_TOOLBAR          = 23,
	CSG_HEADER_NODE_PANE_TOOLBAR_GROUP    = 24,
	CSG_HEADER_NODE_BTN_MORE_ACTIONS      = 25,
	CSG_HEADER_NODE_BTN_HOTBOX            = 26,
	CSG_HEADER_NODE_BTN_HISTORY           = 27,
	CSG_HEADER_NODE_TOP_RIGHT_CLUSTER     = 28,
	CSG_HEADER_NODE_BTN_AUX_TOGGLE        = 29,
	CSG_HEADER_NODE_MORE_MENU_PRESENT     = 30,
	CSG_HEADER_NODE_MORE_MENU_POPUP       = 31,
	CSG_HEADER_NODE_MORE_MENU_GROUP       = 32,
	CSG_HEADER_NODE_MORE_MENU_PLUGINS     = 33,
	CSG_HEADER_NODE_AUX_TAB_STRIP         = 34,
	CSG_HEADER_NODE_AUX_TAB_SCROLLER      = 35,
	CSG_HEADER_NODE_AUX_TRAILING_TABS     = 36,
	CSG_HEADER_NODE_BTN_USAGE_TOGGLE      = 37,
	CSG_HEADER_NODE_TITLEBAR_USAGE_TOGGLE = 38,
	CSG_HEADER_NODE_BTN_OPEN_EDITOR       = 39,
	CSG_HEADER_NODE_BTN_TOGGLE_OVERVIEW   = 40
};

/* Event handler IDs (2001..2020 reserved for header surface) */
enum {
	CSG_HEADER_EV_TOGGLE_SIDEBAR          = 2001,
	CSG_HEADER_EV_OPEN_SEARCH             = 2002,
	CSG_HEADER_EV_MORE_ACTIONS            = 2003,
	CSG_HEADER_EV_HOTBOX_SHORTCUT         = 2004,
	CSG_HEADER_EV_TOGGLE_AUX_PANEL        = 2005,
	CSG_HEADER_EV_MORE_MENU_PLUGINS       = 2006,
	CSG_HEADER_EV_SELECT_TAB              = 2007,
	CSG_HEADER_EV_CLOSE_TAB               = 2008,
	CSG_HEADER_EV_NEW_TAB                 = 2009,
	CSG_HEADER_EV_BRAND_DROPDOWN          = 2010,
	CSG_HEADER_EV_NAV_BACK                = 2011,
	CSG_HEADER_EV_NAV_FORWARD             = 2012,
	CSG_HEADER_EV_OPEN_HISTORY            = 2013,
	CSG_HEADER_EV_WIN_MINIMIZE            = 2014,
	CSG_HEADER_EV_WIN_MAXIMIZE            = 2015,
	CSG_HEADER_EV_WIN_CLOSE               = 2016
};

/* Event bitmasks matching 1 << csg_dom_event_type_t in src/web/csg_vdom.h */
#define CSG_HEADER_EVMASK_CLICK    (1u << 1)
#define CSG_HEADER_EVMASK_DBLCLICK (1u << 2)
#define CSG_HEADER_EVMASK_POINTER  (1u << 3)

typedef enum {
	CSG_HEADER_TAB_WORKSPACE     = 0,
	CSG_HEADER_TAB_AGENT         = 1,
	CSG_HEADER_TAB_FILE          = 2,
	CSG_HEADER_TAB_SIDE_QUESTION = 3,
	CSG_HEADER_TAB_TERMINAL      = 4,
	CSG_HEADER_TAB_BROWSER       = 5,
	CSG_HEADER_TAB_NEW_TAB       = 6
} csg_header_tab_kind_t;

typedef struct csg_header_tab {
	const char           *id;
	csg_header_tab_kind_t kind;
	const char           *title;
	const char           *short_title;
	const char           *age;
	const char           *route;
	uint8_t               active;
	uint8_t               running;
	uint8_t               pinned;
	uint8_t               closable;
} csg_header_tab_t;

typedef struct csg_header_anchor {
	const char *checklist_id;
	const char *testid;
	const char *artifact;
	const char *locator;
	uint8_t     captured_in_live_dom; /* 1 = CAPTURED, 0 = DESIGN (main.js only) */
} csg_header_anchor_t;

const csg_uikit_surface_t       *csg_uikit_header_surface(void);
const csg_uikit_node_t          *csg_uikit_header_find_node(uint16_t id);
const char                      *csg_uikit_header_find_token(const char *css_var);
const csg_uikit_event_binding_t *csg_uikit_header_find_event(uint16_t event_id);
const csg_header_tab_t          *csg_uikit_header_default_tabs(size_t *out_count);
const csg_header_anchor_t       *csg_uikit_header_anchors(size_t *out_count);
const char                      *csg_uikit_header_tab_kind_name(csg_header_tab_kind_t kind);
const char                      *csg_uikit_header_brand_logo_path(void);
const char                      *csg_uikit_header_brand_logo_symbol(void);

#ifdef __cplusplus
}
#endif

#endif /* CSG_UIKIT_HEADER_H */
