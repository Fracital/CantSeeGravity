#ifndef CSG_UIKIT_SIDEBAR_H
#define CSG_UIKIT_SIDEBAR_H

#include "web/csg_uikit.h"

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/*
 * Static-const C11 descriptor for the Darkmatter Workbench Sidebar and
 * Activity Rail surface (checklist slice shell-sidebar-0001..shell-sidebar-0062).
 *
 * Grounded in:
 *   - parity/dom/live_dom.json (784 hydrated nodes, viewport 1829x983)
 *   - parity/dom/geometry.json (916 visible element rects)
 *   - parity/dom/controls.json (86 interactive controls)
 *   - parity/css/custom_properties.json (Stock Dark resolved tokens)
 *   - parity/css/stylesheets/{compiled_tailwind.css,jetbox.css,live.css}
 *   - parity/reverse/bundles/main.js (dynamic menus, overlays, drag, overview, trust)
 *
 * Coordinates with @ui-shell (csg_uikit_shell_surface: 35 nodes, 41 tokens,
 * sidebar-toggle, toggle-aux-sidebar, Ctrl+Shift+O in shell_hydrate.js).
 *
 * Zero heap allocations, zero idle timers, static const data only.
 */

#define CSG_SIDEBAR_DEFAULT_W      256.0f
#define CSG_SIDEBAR_MIN_W          200.0f
#define CSG_SIDEBAR_MAX_W          480.0f
#define CSG_SIDEBAR_SASH_W         8.0f
#define CSG_SIDEBAR_TOP_SPACER_H   40.0f
#define CSG_SIDEBAR_ROW_H          32.0f
#define CSG_SIDEBAR_VIEWPORT_W     1829.0f
#define CSG_SIDEBAR_VIEWPORT_H     983.0f

/* Node IDs (1..101) for the workbench sidebar, rail, controls, and dynamic panels */
enum {
	CSG_SIDEBAR_NODE_SPLIT                   = 1,
	CSG_SIDEBAR_NODE_PANE                    = 2,
	CSG_SIDEBAR_NODE_TOP_SPACER              = 3,
	CSG_SIDEBAR_NODE_WORDMARK                = 4,
	CSG_SIDEBAR_NODE_TOGGLE                  = 5,
	CSG_SIDEBAR_NODE_SEARCH                  = 6,
	CSG_SIDEBAR_NODE_WSL_LABEL               = 7,
	CSG_SIDEBAR_NODE_NAV_ITEMS               = 8,
	CSG_SIDEBAR_NODE_BTN_NEW_CONV            = 9,
	CSG_SIDEBAR_NODE_BTN_AUTOMATIONS         = 10,
	CSG_SIDEBAR_NODE_BTN_PLUGINS             = 11,
	CSG_SIDEBAR_NODE_DIVIDER_TOP             = 12,
	CSG_SIDEBAR_NODE_LIST_SCROLL             = 13,
	CSG_SIDEBAR_NODE_PINNED_HEADER           = 14,
	CSG_SIDEBAR_NODE_PINNED_TOGGLE           = 15,
	CSG_SIDEBAR_NODE_PINNED_ACTIONS          = 16,
	CSG_SIDEBAR_NODE_CUSTOMIZE_BTN           = 17,
	CSG_SIDEBAR_NODE_PINNED_ROWS             = 18,
	CSG_SIDEBAR_NODE_UNREAD_HEADER           = 19,
	CSG_SIDEBAR_NODE_UNREAD_TOGGLE           = 20,
	CSG_SIDEBAR_NODE_ADD_PROJECT_BTN         = 21,
	CSG_SIDEBAR_NODE_UNREAD_ROWS             = 22,
	CSG_SIDEBAR_NODE_STATUS_UNREAD_DOT       = 23,
	CSG_SIDEBAR_NODE_ROW_SHORTCUT_BADGE      = 24,
	CSG_SIDEBAR_NODE_SECTION_HIGHLIGHT       = 25,
	CSG_SIDEBAR_NODE_DROP_PREVIEW            = 26,
	CSG_SIDEBAR_NODE_LIST_SKELETON           = 27,
	CSG_SIDEBAR_NODE_DIVIDER_BOTTOM          = 28,
	CSG_SIDEBAR_NODE_FOOTER                  = 29,
	CSG_SIDEBAR_NODE_BTN_SETTINGS            = 30,
	CSG_SIDEBAR_NODE_SASH                    = 31,
	CSG_SIDEBAR_NODE_AUX_TOGGLE              = 32,
	CSG_SIDEBAR_NODE_AUX_PANEL               = 33,
	CSG_SIDEBAR_NODE_PEEK_HOT_ZONE           = 34,
	CSG_SIDEBAR_NODE_POPOVER_BACKDROP        = 35,
	CSG_SIDEBAR_NODE_IN_TAB_OVERLAY          = 36,
	CSG_SIDEBAR_NODE_IN_TAB_SCRIM            = 37,
	CSG_SIDEBAR_NODE_CUSTOMIZE_MENU          = 38,
	CSG_SIDEBAR_NODE_SORT_LAST_UPDATED       = 39,
	CSG_SIDEBAR_NODE_SORT_LAST_PROMPT        = 40,
	CSG_SIDEBAR_NODE_SORT_CUSTOM             = 41,
	CSG_SIDEBAR_NODE_FILTER_LAST_ACTIVITY    = 42,
	CSG_SIDEBAR_NODE_AGENTS_SHOW_ITEM        = 43,
	CSG_SIDEBAR_NODE_AGENTS_MANAGE_ACTION    = 44,
	CSG_SIDEBAR_NODE_AGENT_HOVER_CARD        = 45,
	CSG_SIDEBAR_NODE_AGENT_DRAG_OVERLAY      = 46,
	CSG_SIDEBAR_NODE_OVERVIEW_PANEL_HOST     = 47,
	CSG_SIDEBAR_NODE_OVERVIEW_PANEL          = 48,
	CSG_SIDEBAR_NODE_TAB_FILE_TREE           = 49,
	CSG_SIDEBAR_NODE_BOTTOM_TERMINAL_SIDEBAR = 50,
	CSG_SIDEBAR_NODE_FOLDER_TRUST_LIST       = 51,
	CSG_SIDEBAR_NODE_PROJECT_FOLDER_STEP     = 52,
	CSG_SIDEBAR_NODE_PROJECTS_HEADER         = 53,
	CSG_SIDEBAR_NODE_PROJECTS_ROWS           = 54,
	CSG_SIDEBAR_NODE_CONVERSATIONS_HEADER    = 55,
	CSG_SIDEBAR_NODE_CONVERSATIONS_ADD_BTN   = 56,
	CSG_SIDEBAR_NODE_CONVERSATIONS_ROWS      = 57,
	CSG_SIDEBAR_NODE_ROOT                    = 58,
	CSG_SIDEBAR_NODE_DRAG_PLACEHOLDER        = 59,
	CSG_SIDEBAR_NODE_CONV_ARCHIVE_BTN        = 60,
	CSG_SIDEBAR_NODE_CONV_KEBAB_BTN          = 61,
	CSG_SIDEBAR_NODE_SCROLL_UNREAD_BADGE     = 62,
	CSG_SIDEBAR_NODE_OVERVIEW_BACKDROP       = 63,
	CSG_SIDEBAR_NODE_OVERVIEW_SENTINEL       = 64,
	CSG_SIDEBAR_NODE_OVERVIEW_CARD           = 65,
	CSG_SIDEBAR_NODE_OVERVIEW_TOGGLE         = 66,
	CSG_SIDEBAR_NODE_OVERVIEW_CUSTOMIZE      = 67,
	CSG_SIDEBAR_NODE_BATTLE_OVERVIEW_DD      = 68,
	CSG_SIDEBAR_NODE_GITHUB_OVERVIEW_AUTH    = 69,
	CSG_SIDEBAR_NODE_OVERVIEW_GOALS_BODY     = 70,
	CSG_SIDEBAR_NODE_NOTIF_BADGE_COLOR_ROW   = 71,
	CSG_SIDEBAR_NODE_WS_TRUST_FOLDER         = 72,
	CSG_SIDEBAR_NODE_CFG_BRANCHES_LABEL      = 73,
	CSG_SIDEBAR_NODE_FOLDER_TRUST_CTRL       = 74,
	CSG_SIDEBAR_NODE_FOLDER_TRUST_BADGE      = 75,
	CSG_SIDEBAR_NODE_FOLDER_TRUST_BTN        = 76,
	CSG_SIDEBAR_NODE_FOLDER_UNTRUST_BTN      = 77,
	CSG_SIDEBAR_NODE_PROJ_ADD_FOLDER_BTN     = 78,
	CSG_SIDEBAR_NODE_DECLARED_PERMS_FOLDER   = 79,
	CSG_SIDEBAR_NODE_PROJ_FOLDER_NEXT        = 80,
	CSG_SIDEBAR_NODE_AGENT_HOVER_TITLE       = 81,
	CSG_SIDEBAR_NODE_AGENT_HOVER_STATUS      = 82,
	CSG_SIDEBAR_NODE_AGENT_HOVER_DESC        = 83,
	CSG_SIDEBAR_NODE_AGENT_HOVER_BACKLOG     = 84,
	CSG_SIDEBAR_NODE_AGENT_ROW_TRAILING      = 85,
	CSG_SIDEBAR_NODE_AGENT_SHARED_ICON       = 86,
	CSG_SIDEBAR_NODE_AGENT_MENTION_BADGE     = 87,
	CSG_SIDEBAR_NODE_AGENT_BACKLOG_BADGE     = 88,
	CSG_SIDEBAR_NODE_AGENT_PROV_SPINNER      = 89,
	CSG_SIDEBAR_NODE_PROJECT_CTX_MENU        = 90,
	CSG_SIDEBAR_NODE_CONVERSATION_CTX_MENU   = 91,
	CSG_SIDEBAR_NODE_PROFILE_BAR             = 92,
	CSG_SIDEBAR_NODE_ACCOUNT_MENU            = 93,
	CSG_SIDEBAR_NODE_CONV_ROW_SIDEBAR        = 94,
	CSG_SIDEBAR_NODE_STATUS_LOADING_SPINNER  = 95,
	CSG_SIDEBAR_NODE_PROJ_NAME_INPUT         = 96,
	CSG_SIDEBAR_NODE_PROJ_PATH_INPUT         = 97,
	CSG_SIDEBAR_NODE_NEW_CONV_SHORTCUT       = 98,
	CSG_SIDEBAR_NODE_SECTION_HEADER          = 99,
	CSG_SIDEBAR_NODE_SECTION_HOVER_REVEAL    = 100,
	CSG_SIDEBAR_NODE_STATUS_TASK_RUNNING     = 101,
	CSG_SIDEBAR_NODE_CUSTOMIZE_GROUP_BY      = 102,
	CSG_SIDEBAR_NODE_CUSTOMIZE_SORT_BY       = 103,
	CSG_SIDEBAR_NODE_CUSTOMIZE_FILTERS       = 104,
	CSG_SIDEBAR_NODE_CUSTOMIZE_ARCHIVED_ONLY = 105,
	CSG_SIDEBAR_NODE_CUSTOMIZE_ADVANCED      = 106,
	CSG_SIDEBAR_NODE_CSG_PINNED_SECTION      = 107,
	CSG_SIDEBAR_NODE_PINNED_SECTION          = 108,
	CSG_SIDEBAR_NODE_CSG_PINNED_LIST         = 109
};

/* Event handler IDs (2101..2130 reserved for sidebar surface) */
enum {
	CSG_SIDEBAR_EV_TOGGLE_SIDEBAR       = 2101,
	CSG_SIDEBAR_EV_OPEN_SEARCH          = 2102,
	CSG_SIDEBAR_EV_NEW_CONVERSATION     = 2103,
	CSG_SIDEBAR_EV_NAV_AUTOMATIONS      = 2104,
	CSG_SIDEBAR_EV_NAV_PLUGINS          = 2105,
	CSG_SIDEBAR_EV_TOGGLE_PINNED        = 2106,
	CSG_SIDEBAR_EV_PINNED_ACTIONS       = 2107,
	CSG_SIDEBAR_EV_CUSTOMIZE_MENU       = 2108,
	CSG_SIDEBAR_EV_TOGGLE_UNREAD        = 2109,
	CSG_SIDEBAR_EV_ADD_PROJECT          = 2110,
	CSG_SIDEBAR_EV_SELECT_ROW           = 2111,
	CSG_SIDEBAR_EV_ARCHIVE_ROW          = 2112,
	CSG_SIDEBAR_EV_ROW_MORE_OPTIONS     = 2113,
	CSG_SIDEBAR_EV_OPEN_SETTINGS        = 2114,
	CSG_SIDEBAR_EV_RESIZE_SASH          = 2115,
	CSG_SIDEBAR_EV_TOGGLE_AUX_SIDEBAR   = 2116,
	CSG_SIDEBAR_EV_SORT_LAST_UPDATED    = 2117,
	CSG_SIDEBAR_EV_SORT_LAST_PROMPT     = 2118,
	CSG_SIDEBAR_EV_SORT_CUSTOM          = 2119,
	CSG_SIDEBAR_EV_FILTER_ACTIVITY      = 2120,
	CSG_SIDEBAR_EV_TOGGLE_AGENTS_SHOW   = 2121,
	CSG_SIDEBAR_EV_MANAGE_AGENTS        = 2122,
	CSG_SIDEBAR_EV_DISMISS_OVERLAY      = 2123,
	CSG_SIDEBAR_EV_TOGGLE_OVERVIEW      = 2124,
	CSG_SIDEBAR_EV_SELECT_PROJECT       = 2125,
	CSG_SIDEBAR_EV_CONVERSATIONS_ADD    = 2126,
	CSG_SIDEBAR_EV_TOGGLE_PROFILE_MENU  = 2127,
	CSG_SIDEBAR_EV_SWITCH_ACCOUNT       = 2128,
	CSG_SIDEBAR_EV_ADD_PROJECT_FOLDER   = 2129,
	CSG_SIDEBAR_EV_CONFIRM_NEW_PROJECT  = 2130
};

/* Event bitmask matching 1 << csg_dom_event_type_t in src/web/csg_vdom.h */
#define CSG_SIDEBAR_EVMASK_CLICK (1u << 1)

/* Data-driven tree row entry captured from parity/dom/live_dom.json and real instance */
typedef enum {
	CSG_SIDEBAR_SECTION_PROJECTS      = 0,
	CSG_SIDEBAR_SECTION_CONVERSATIONS = 1,
	CSG_SIDEBAR_SECTION_PINNED        = 2,
	CSG_SIDEBAR_SECTION_UNREAD        = 3
} csg_sidebar_section_t;

typedef struct csg_sidebar_project {
	const char *id;
	const char *name;
	const char *href;
} csg_sidebar_project_t;

typedef struct csg_sidebar_row {
	const char            *id;
	csg_sidebar_section_t  section;
	const char            *title;
	const char            *href;
	const char            *timestamp;
	uint8_t                unread;
	uint8_t                pinned;
	uint8_t                shortcut_digit; /* 1..9 when Alt/Meta modifier held */
} csg_sidebar_row_t;

/* Provenance classification for checklist slice shell-sidebar-0001..0062 */
typedef enum {
	CSG_SIDEBAR_SRC_CAPTURED_DOM = 0,
	CSG_SIDEBAR_SRC_BUNDLE_MAIN  = 1
} csg_sidebar_source_kind_t;

typedef struct csg_sidebar_parity_row {
	const char                *checklist_id;
	const char                *anchor;
	const char                *artifact;
	const char                *locator;
	csg_sidebar_source_kind_t  source_kind;
} csg_sidebar_parity_row_t;

/* Verbatim Material Symbols weight-300 SVG icon descriptor (zero malloc) */
typedef struct csg_sidebar_icon {
	const char *name;
	const char *view_box;
	const char *path_d;
	const char *path_d2; /* NULL for single-path icons */
	uint8_t     size;
	uint8_t     stroked; /* 1 for stroke="currentColor" (status-task-running) */
} csg_sidebar_icon_t;

const csg_uikit_surface_t    *csg_uikit_sidebar_surface(void);
const csg_uikit_node_t       *csg_uikit_sidebar_find_node(uint16_t id);
const char                   *csg_uikit_sidebar_find_token(const char *css_var);
const csg_sidebar_row_t        *csg_uikit_sidebar_rows(size_t *out_count);
const csg_sidebar_project_t    *csg_uikit_sidebar_projects(size_t *out_count);
const csg_sidebar_parity_row_t *csg_uikit_sidebar_parity_rows(size_t *out_count);
const csg_sidebar_icon_t       *csg_uikit_sidebar_icons(size_t *out_count);
const csg_sidebar_icon_t       *csg_uikit_sidebar_find_icon(const char *name);

#ifdef __cplusplus
}
#endif

#endif /* CSG_UIKIT_SIDEBAR_H */
