#ifndef CSG_UIKIT_SHELL_H
#define CSG_UIKIT_SHELL_H

#include "web/csg_uikit.h"

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/*
 * Static-const C11 descriptor for the Antigravity shell, Home, and NewRun
 * surfaces ("Welcome back, Darcy. Where should we pick up?").
 *
 * Grounded in:
 *   - parity/dom/live_dom.json (784+ hydrated nodes, viewport 1829x983)
 *   - parity/dom/geometry.json (916 visible element rects)
 *   - parity/css/custom_properties.json (155 CSS custom properties)
 *   - parity/css/computed_styles.json (resolved typography and layout)
 *   - parity/assets/fetched/i18n/en.json (key 2438941963566848969)
 *
 * Zero heap allocations, zero idle timers, static const data only.
 */

#define CSG_SHELL_VIEWPORT_W 1829.0f
#define CSG_SHELL_VIEWPORT_H 983.0f
#define CSG_SHELL_SIDEBAR_W  256.0f
#define CSG_SHELL_HEADER_H   40.0f

/* Node IDs (1..35) forming the shell DOM tree in captured order */
enum {
	CSG_SHELL_NODE_ROOT                = 1,
	CSG_SHELL_NODE_VIEWPORT            = 2,
	CSG_SHELL_NODE_THEME_ROOT          = 3,
	CSG_SHELL_NODE_AGY_SHELL           = 4,
	CSG_SHELL_NODE_INSET_SHELL         = 5,
	CSG_SHELL_NODE_SIDEBAR_SPLIT       = 6,
	CSG_SHELL_NODE_SIDEBAR_PANE        = 7,
	CSG_SHELL_NODE_SIDEBAR_TOP_SPACER  = 8,
	CSG_SHELL_NODE_SIDEBAR_NAV         = 9,
	CSG_SHELL_NODE_BTN_NEW_CONV        = 10,
	CSG_SHELL_NODE_BTN_AUTOMATIONS     = 11,
	CSG_SHELL_NODE_BTN_PLUGINS         = 12,
	CSG_SHELL_NODE_SIDEBAR_DIVIDER     = 13,
	CSG_SHELL_NODE_SIDEBAR_LIST        = 14,
	CSG_SHELL_NODE_SECTION_PROJECTS     = 15,
	CSG_SHELL_NODE_SECTION_CONVS        = 16,
	CSG_SHELL_NODE_SIDEBAR_FOOTER       = 17,
	CSG_SHELL_NODE_BTN_ACCOUNT_FOOTER   = 18,
	CSG_SHELL_NODE_MAIN_SHEET          = 19,
	CSG_SHELL_NODE_TITLEBAR_TOOLBAR    = 20,
	CSG_SHELL_NODE_BTN_MORE_ACTIONS    = 21,
	CSG_SHELL_NODE_HOME_SURFACE        = 22,
	CSG_SHELL_NODE_HOME_SCROLL         = 23,
	CSG_SHELL_NODE_HOME_GREETING       = 24,
	CSG_SHELL_NODE_HOME_GREETING_MARK  = 25,
	CSG_SHELL_NODE_HOME_GREETING_TITLE = 26,
	CSG_SHELL_NODE_COMPOSER_DOCK       = 27,
	CSG_SHELL_NODE_COMPOSER_BOX        = 28,
	CSG_SHELL_NODE_AUX_PANEL           = 29,
	CSG_SHELL_NODE_TOP_LEFT_CLUSTER    = 30,
	CSG_SHELL_NODE_APP_LOGO_TRIGGER    = 31,
	CSG_SHELL_NODE_BTN_SIDEBAR_TOGGLE  = 32,
	CSG_SHELL_NODE_BTN_SEARCH          = 33,
	CSG_SHELL_NODE_TOP_TABSTRIP        = 34,
	CSG_SHELL_NODE_BTN_AUX_TOGGLE      = 35
};

/* Event handler IDs (1000..1019 reserved for shell surface) */
enum {
	CSG_SHELL_EV_NEW_CONVERSATION = 1001,
	CSG_SHELL_EV_NAV_AUTOMATIONS  = 1002,
	CSG_SHELL_EV_NAV_PLUGINS      = 1003,
	CSG_SHELL_EV_TOGGLE_PROJECTS  = 1004,
	CSG_SHELL_EV_TOGGLE_CONVS     = 1005,
	CSG_SHELL_EV_OPEN_SETTINGS    = 1006,
	CSG_SHELL_EV_MORE_ACTIONS     = 1007,
	CSG_SHELL_EV_TOGGLE_SIDEBAR   = 1008,
	CSG_SHELL_EV_OPEN_SEARCH      = 1009,
	CSG_SHELL_EV_TOGGLE_AUX_PANEL = 1010,
	CSG_SHELL_EV_SSH_SWITCH_LOCAL = 1011
};

/* Event bitmask matching 1 << csg_dom_event_type_t in src/web/csg_vdom.h */
#define CSG_SHELL_EVMASK_CLICK (1u << 1)

/* SavedDestination routes from reverse/android_apk/reports/ */
typedef enum {
	CSG_DEST_HOME               = 0,
	CSG_DEST_NEW_RUN            = 1,
	CSG_DEST_CONVERSATION       = 2,
	CSG_DEST_CONVERSATION_FILES = 3,
	CSG_DEST_SUBAGENT           = 4,
	CSG_DEST_TURN_DIFF          = 5,
	CSG_DEST_WORKSPACE_FILE     = 6,
	CSG_DEST_SANDBOX_PREVIEW    = 7
} csg_shell_destination_t;

const csg_uikit_surface_t *csg_uikit_shell_surface(void);
const csg_uikit_node_t    *csg_uikit_shell_find_node(uint16_t id);
const char                *csg_uikit_shell_find_token(const char *css_var);
const char                *csg_uikit_shell_destination_name(csg_shell_destination_t dest);

#ifdef __cplusplus
}
#endif

#endif /* CSG_UIKIT_SHELL_H */
