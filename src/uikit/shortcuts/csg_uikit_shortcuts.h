#ifndef CSG_UIKIT_SHORTCUTS_H
#define CSG_UIKIT_SHORTCUTS_H

#include "web/csg_uikit.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/*
 * Static-const C11 descriptor for Antigravity Command Palette (FastPick)
 * and Keyboard Shortcuts registry.
 *
 * Grounded in:
 *   - parity/dom/menus/07_search_modal.json (dialog 595,246 640x531; listbox 596,284 638x492)
 *   - parity/screenshots/07_search_modal.png
 *   - parity/css/custom_properties.json (resolved dark theme tokens)
 *   - parity/css/stylesheets/compiled_tailwind.css (.agy-shortcut-keycap, .agy-fastpick)
 *   - parity/reverse/bundles/main.js (jra@2114629, sk@2119197, ygf@15030962, categories@7600652)
 *   - parity/reverse/asar/dist/menu.js (Electron accelerators)
 *   - parity/reverse/js_analysis/routes.json (10 captured routes)
 *
 * Zero heap allocation, zero idle timers, static const data only.
 */

#define CSG_SHORTCUTS_VIEWPORT_W 1829.0f
#define CSG_SHORTCUTS_VIEWPORT_H 983.0f
#define CSG_PALETTE_DIALOG_X     595.0f
#define CSG_PALETTE_DIALOG_Y     246.0f
#define CSG_PALETTE_DIALOG_W     640.0f
#define CSG_PALETTE_DIALOG_H     531.0f
#define CSG_PALETTE_LISTBOX_X    596.0f
#define CSG_PALETTE_LISTBOX_Y    284.0f
#define CSG_PALETTE_LISTBOX_W    638.0f
#define CSG_PALETTE_LISTBOX_H    492.0f

/* Modifier bitmask for keybinding matching */
#define CSG_MOD_NONE  0x00u
#define CSG_MOD_CTRL  0x01u
#define CSG_MOD_ALT   0x02u
#define CSG_MOD_SHIFT 0x04u
#define CSG_MOD_META  0x08u

/* Event bitmasks matching 1 << csg_dom_event_type_t in src/web/csg_vdom.h */
#define CSG_SHORTCUTS_EVMASK_CLICK   (1u << 1)
#define CSG_SHORTCUTS_EVMASK_INPUT   (1u << 2)
#define CSG_SHORTCUTS_EVMASK_SUBMIT  (1u << 3)
#define CSG_SHORTCUTS_EVMASK_KEYDOWN (1u << 4)

typedef enum {
	CSG_SCOPE_GLOBAL       = 0,
	CSG_SCOPE_WINDOW       = 1,
	CSG_SCOPE_EDITOR       = 2,
	CSG_SCOPE_COMPOSER     = 3,
	CSG_SCOPE_CONVERSATION = 4,
	CSG_SCOPE_TERMINAL     = 5,
	CSG_SCOPE_SETTINGS     = 6,
	CSG_SCOPE_PALETTE      = 7
} csg_shortcut_scope_t;

typedef struct csg_shortcut_binding {
	const char          *action_id;
	const char          *label;
	const char          *category;
	csg_shortcut_scope_t scope;
	uint8_t              win_mods;
	const char          *win_key;
	const char          *win_display;
	uint8_t              mac_mods;
	const char          *mac_key;
	const char          *mac_display;
	bool                 disable_in_web;
	bool                 hide_from_palette;
	const char          *dispatch_target; /* Real route: / ipc: / palette: / action: */
	uint16_t             event_id;
} csg_shortcut_binding_t;

/* Node IDs (601..616) for the FastPick Command Palette surface */
enum {
	CSG_SHORTCUTS_NODE_BACKDROP      = 601,
	CSG_SHORTCUTS_NODE_DIALOG        = 602,
	CSG_SHORTCUTS_NODE_FASTPICK      = 603,
	CSG_SHORTCUTS_NODE_HEADER        = 604,
	CSG_SHORTCUTS_NODE_PREFIX_BTN    = 605,
	CSG_SHORTCUTS_NODE_INPUT_WRAP    = 606,
	CSG_SHORTCUTS_NODE_INPUT         = 607,
	CSG_SHORTCUTS_NODE_FILTER_BTN    = 608,
	CSG_SHORTCUTS_NODE_BODY          = 609,
	CSG_SHORTCUTS_NODE_LISTBOX       = 610,
	CSG_SHORTCUTS_NODE_GROUP_PRIMARY = 611,
	CSG_SHORTCUTS_NODE_SHOW_MORE     = 612,
	CSG_SHORTCUTS_NODE_EMPTY_STATE   = 613,
	CSG_SHORTCUTS_NODE_OVERLAY_ROOT  = 614,
	CSG_SHORTCUTS_NODE_OVERLAY_MODAL = 615,
	CSG_SHORTCUTS_NODE_OVERLAY_CLOSE = 616
};

/* Event handler IDs (6001..6099 reserved for shortcuts & palette surface) */
enum {
	CSG_SHORTCUTS_EV_BACKDROP_CLOSE       = 6001,
	CSG_SHORTCUTS_EV_PREFIX_TOGGLE        = 6002,
	CSG_SHORTCUTS_EV_PALETTE_INPUT        = 6003,
	CSG_SHORTCUTS_EV_PALETTE_KEYDOWN      = 6004,
	CSG_SHORTCUTS_EV_PALETTE_SUBMIT       = 6005,
	CSG_SHORTCUTS_EV_FILTER_TOGGLE        = 6006,
	CSG_SHORTCUTS_EV_LISTBOX_ACTIVATE     = 6007,
	CSG_SHORTCUTS_EV_GROUP_EXPAND         = 6008,
	CSG_SHORTCUTS_EV_OVERLAY_CLOSE        = 6009,
	CSG_SHORTCUTS_EV_OPEN_FILE_PICKER     = 6010,
	CSG_SHORTCUTS_EV_OPEN_CMD_PALETTE     = 6011,
	CSG_SHORTCUTS_EV_OPEN_CONVO_PICKER    = 6012,
	CSG_SHORTCUTS_EV_OPEN_WORKSPACE       = 6013,
	CSG_SHORTCUTS_EV_NEW_CONVERSATION     = 6014,
	CSG_SHORTCUTS_EV_NEW_WINDOW           = 6015,
	CSG_SHORTCUTS_EV_OPEN_SETTINGS        = 6016,
	CSG_SHORTCUTS_EV_SEARCH_SETTINGS      = 6017,
	CSG_SHORTCUTS_EV_OPEN_OVERLAY         = 6018,
	CSG_SHORTCUTS_EV_TOGGLE_SIDEBAR       = 6019,
	CSG_SHORTCUTS_EV_TOGGLE_AUX_PANE      = 6020,
	CSG_SHORTCUTS_EV_TOGGLE_TERMINAL      = 6021,
	CSG_SHORTCUTS_EV_CODE_SEARCH          = 6022,
	CSG_SHORTCUTS_EV_FOCUS_INPUT          = 6023,
	CSG_SHORTCUTS_EV_TOGGLE_MODEL         = 6024,
	CSG_SHORTCUTS_EV_ACCEPT_STEP          = 6025,
	CSG_SHORTCUTS_EV_REJECT_STEP          = 6026,
	CSG_SHORTCUTS_EV_CANCEL_INVOCATION    = 6027,
	CSG_SHORTCUTS_EV_ZOOM_IN              = 6028,
	CSG_SHORTCUTS_EV_ZOOM_OUT             = 6029,
	CSG_SHORTCUTS_EV_ZOOM_RESET           = 6030,
	CSG_SHORTCUTS_EV_TOGGLE_DEVTOOLS      = 6031,
	CSG_SHORTCUTS_EV_SSH_CONNECT          = 6032,
	CSG_SHORTCUTS_EV_SSH_STOP_SERVER      = 6033,
	CSG_SHORTCUTS_EV_SSH_LOCAL_WINDOW     = 6034
};

typedef struct csg_shortcut_anchor {
	const char *checklist_id;
	const char *test_id;
	const char *tag;
	const char *stock_classes;
	const char *source_locator;
} csg_shortcut_anchor_t;

const csg_uikit_surface_t    *csg_uikit_shortcuts_surface(void);
const csg_shortcut_binding_t *csg_uikit_shortcuts_table(size_t *out_count);
const csg_shortcut_anchor_t  *csg_uikit_shortcuts_anchors(size_t *out_count);
const csg_shortcut_anchor_t  *csg_uikit_shortcuts_find_anchor(const char *test_id);
const csg_shortcut_binding_t *csg_uikit_shortcuts_match(uint8_t mods, const char *key,
                                                        bool is_macos,
                                                        csg_shortcut_scope_t scope);
const csg_shortcut_binding_t *csg_uikit_shortcuts_find_action(const char *action_id);
const csg_uikit_node_t       *csg_uikit_shortcuts_find_node(uint16_t id);
const char                   *csg_uikit_shortcuts_find_token(const char *css_var);

#ifdef __cplusplus
}
#endif

#endif /* CSG_UIKIT_SHORTCUTS_H */
