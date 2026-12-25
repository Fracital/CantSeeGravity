#ifndef CSG_UIKIT_CTX_EDITOR_H
#define CSG_UIKIT_CTX_EDITOR_H

#include "web/csg_uikit.h"
#include "web/csg_vdom.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/*
 * Context menus for the editing surface (editor, diff view, terminal,
 * output panel, editor tabs, file rows, and editable inputs).
 *
 * Pure static-const C11 descriptor and zero-allocation runtime dispatcher.
 * Zero heap allocations, zero idle timers.
 *
 * Surface ID: CSG_SURF_ID_CTX_EDITOR (14), reserved events 2500..2599.
 *
 * Reference anchors:
 *   - parity/reverse/bundles/main.js:
 *       L6135-6159 (byte 3999417-4014400: wI / mDb / lDb / bDb / tI / fDb / gDb)
 *       L7253-7254 (POb / QOb / ROb Copy helper)
 *       L8217      (D0b Cut, E0b Paste)
 *       L8274-8275 (byte 6662184: a2b Lexical editor Cut/Copy/Paste/Select All)
 *       L17027     (byte 8569642: file-viewer-root onContextMenu)
 *       L18742     (FileViewer wI)
 *       L18758-18759 (ULd Find References, Copy, Copy File Path, Copy File Name, Add to Chat)
 *       L18766-18784 (mMd / nMd Diff split/stacked, Expand/Collapse, Whitespace,
 *                     Word Wrap, Refresh, Copy Content, Download, Search, RTL, Reveal)
 *       L18935-18938 (TurnDiff and FOd changed-file-row)
 *       L22921-22925 (byte 11745796: XBe / YBe terminal sidebar & active shell Split/Kill)
 *       L23035-23037 (byte 11785137: terminal-active Copy/Paste)
 *       L23356-23369 (AGe side panel / editor tab Keep Open, Pin, Close, Close Others/Left/Right)
 *       L30076-30077 (getFileActions Stage, Unstage, Discard unstaged changes)
 *   - parity/reverse/asar/dist/menu.js:
 *       L84-139    (PAGE_COMMAND_ROLES: undo, redo, cut, copy, paste, delete, selectAll)
 *       L158-255   (configureEditMenu, configureViewZoomMenu)
 *   - Baseline diffed against @ui-menus #419:
 *       src/uikit/menus/csg_uikit_context_menus.c & web/ui/menus/context_menus.js
 */

#define CSG_CTX_EDITOR_ABI_VERSION 1u
#define CSG_CTX_EDITOR_SURFACE_ID  CSG_SURF_ID_CTX_EDITOR
#define CSG_CTX_EDITOR_Z_INDEX     2147482000
#define CSG_CTX_EDITOR_MENU_COUNT  9u

/* Event bitmasks matching 1u << csg_dom_event_type_t in src/web/csg_vdom.h */
#define CSG_CTX_ED_EV_CLICK   ((uint8_t)(1u << CSG_EV_CLICK))
#define CSG_CTX_ED_EV_KEYDOWN ((uint8_t)(1u << CSG_EV_KEYDOWN))
#define CSG_CTX_ED_EV_HOVER   ((uint8_t)0x20u)
#define CSG_CTX_ED_EV_CONTEXT ((uint8_t)0x40u)

typedef enum csg_ctx_ed_item_kind {
	CSG_CTX_ED_ITEM_ACTION    = 0,
	CSG_CTX_ED_ITEM_SEPARATOR = 1,
	CSG_CTX_ED_ITEM_CHECKBOX  = 2,
	CSG_CTX_ED_ITEM_SUBMENU   = 3
} csg_ctx_ed_item_kind_t;

typedef enum csg_ctx_ed_item_flags {
	CSG_CTX_ED_FLAG_NONE        = 0x00u,
	CSG_CTX_ED_FLAG_CHECKED     = 0x01u,
	CSG_CTX_ED_FLAG_DISABLED    = 0x02u,
	CSG_CTX_ED_FLAG_HAS_SUBMENU = 0x04u,
	CSG_CTX_ED_FLAG_DESTRUCTIVE = 0x08u
} csg_ctx_ed_item_flags_t;

/* Reserved event IDs 2500..2599 for CSG_SURF_ID_CTX_EDITOR (14) */
enum {
	/* editor_code_context (2500..2516) */
	CSG_CTX_ED_EV_UNDO              = 2500,
	CSG_CTX_ED_EV_REDO              = 2501,
	CSG_CTX_ED_EV_CUT               = 2502,
	CSG_CTX_ED_EV_COPY              = 2503,
	CSG_CTX_ED_EV_PASTE             = 2504,
	CSG_CTX_ED_EV_SELECT_ALL        = 2505,
	CSG_CTX_ED_EV_FIND_REFS         = 2506,
	CSG_CTX_ED_EV_ADD_TO_CHAT       = 2507,
	CSG_CTX_ED_EV_ADD_COMMENT       = 2508,
	CSG_CTX_ED_EV_COPY_LINE_LINK    = 2509,
	CSG_CTX_ED_EV_COPY_FILE_PATH    = 2510,
	CSG_CTX_ED_EV_COPY_REL_PATH     = 2511,
	CSG_CTX_ED_EV_COPY_FILE_NAME    = 2512,
	CSG_CTX_ED_EV_OPEN_EXT_EDITOR   = 2513,
	CSG_CTX_ED_EV_REVEAL_FILE       = 2514,
	CSG_CTX_ED_EV_TOGGLE_WORD_WRAP  = 2515,
	CSG_CTX_ED_EV_OPEN_VIEW_SUBMENU = 2516,

	/* editor_view_options_sub (2517..2522) */
	CSG_CTX_ED_EV_SUB_FIND          = 2517,
	CSG_CTX_ED_EV_SUB_REFRESH       = 2518,
	CSG_CTX_ED_EV_SUB_COPY_CONTENT  = 2519,
	CSG_CTX_ED_EV_SUB_DOWNLOAD      = 2520,
	CSG_CTX_ED_EV_SUB_VIEW_DIFF     = 2521,
	CSG_CTX_ED_EV_SUB_TOGGLE_RTL    = 2522,

	/* editor_tab_context (2523..2530) */
	CSG_CTX_ED_EV_TAB_KEEP_OPEN     = 2523,
	CSG_CTX_ED_EV_TAB_TOGGLE_PIN    = 2524,
	CSG_CTX_ED_EV_TAB_OPEN_NEW      = 2525,
	CSG_CTX_ED_EV_TAB_COPY_PATH     = 2526,
	CSG_CTX_ED_EV_TAB_CLOSE         = 2527,
	CSG_CTX_ED_EV_TAB_CLOSE_OTHERS  = 2528,
	CSG_CTX_ED_EV_TAB_CLOSE_LEFT    = 2529,
	CSG_CTX_ED_EV_TAB_CLOSE_RIGHT   = 2530,

	/* diff_view_context (2531..2543) */
	CSG_CTX_ED_EV_DIFF_COPY         = 2531,
	CSG_CTX_ED_EV_DIFF_ACCEPT_HUNK  = 2532,
	CSG_CTX_ED_EV_DIFF_REVERT_HUNK  = 2533,
	CSG_CTX_ED_EV_DIFF_COMMENT      = 2534,
	CSG_CTX_ED_EV_DIFF_ASK_AGENT    = 2535,
	CSG_CTX_ED_EV_DIFF_OPEN_AT_LINE = 2536,
	CSG_CTX_ED_EV_DIFF_TOGGLE_SPLIT = 2537,
	CSG_CTX_ED_EV_DIFF_TOGGLE_EXP   = 2538,
	CSG_CTX_ED_EV_DIFF_TOGGLE_WS    = 2539,
	CSG_CTX_ED_EV_DIFF_STAGE        = 2540,
	CSG_CTX_ED_EV_DIFF_UNSTAGE      = 2541,
	CSG_CTX_ED_EV_DIFF_COPY_PATH    = 2542,

	/* terminal_viewport_context (2543..2549) */
	CSG_CTX_ED_EV_TERM_COPY         = 2543,
	CSG_CTX_ED_EV_TERM_PASTE        = 2544,
	CSG_CTX_ED_EV_TERM_SELECT_ALL   = 2545,
	CSG_CTX_ED_EV_TERM_ADD_TO_CHAT  = 2546,
	CSG_CTX_ED_EV_TERM_CLEAR        = 2547,
	CSG_CTX_ED_EV_TERM_SPLIT        = 2548,
	CSG_CTX_ED_EV_TERM_KILL         = 2549,

	/* terminal_session_context (2550..2553) */
	CSG_CTX_ED_EV_TERM_ROW_SPLIT    = 2550,
	CSG_CTX_ED_EV_TERM_ROW_NEW      = 2551,
	CSG_CTX_ED_EV_TERM_ROW_CLEAR    = 2552,
	CSG_CTX_ED_EV_TERM_ROW_KILL     = 2553,

	/* output_panel_context (2554..2559) */
	CSG_CTX_ED_EV_OUT_COPY          = 2554,
	CSG_CTX_ED_EV_OUT_COPY_ALL      = 2555,
	CSG_CTX_ED_EV_OUT_SELECT_ALL    = 2556,
	CSG_CTX_ED_EV_OUT_ATTACH_CHAT   = 2557,
	CSG_CTX_ED_EV_OUT_TOGGLE_WRAP   = 2558,
	CSG_CTX_ED_EV_OUT_CLEAR         = 2559,

	/* file_row_context (2560..2569) */
	CSG_CTX_ED_EV_FILE_OPEN_NEW_TAB = 2560,
	CSG_CTX_ED_EV_FILE_VIEW_DIFF    = 2561,
	CSG_CTX_ED_EV_FILE_REVEAL       = 2562,
	CSG_CTX_ED_EV_FILE_COPY_PATH    = 2563,
	CSG_CTX_ED_EV_FILE_COPY_REL     = 2564,
	CSG_CTX_ED_EV_FILE_ADD_TO_CHAT  = 2565,
	CSG_CTX_ED_EV_FILE_STAGE        = 2566,
	CSG_CTX_ED_EV_FILE_UNSTAGE      = 2567,
	CSG_CTX_ED_EV_FILE_REVERT       = 2568,
	CSG_CTX_ED_EV_FILE_REFRESH      = 2569,

	/* editable_input_context (2570..2576) */
	CSG_CTX_ED_EV_EDIT_UNDO         = 2570,
	CSG_CTX_ED_EV_EDIT_REDO         = 2571,
	CSG_CTX_ED_EV_EDIT_CUT          = 2572,
	CSG_CTX_ED_EV_EDIT_COPY         = 2573,
	CSG_CTX_ED_EV_EDIT_PASTE        = 2574,
	CSG_CTX_ED_EV_EDIT_DELETE       = 2575,
	CSG_CTX_ED_EV_EDIT_SELECT_ALL   = 2576
};

typedef struct csg_ctx_ed_item {
	const char *id;
	const char *label;
	const char *icon_id;
	const char *shortcut;
	const char *role;
	const char *test_id;
	const char *action;
	const char *submenu_id;
	const char *ref_source;
	uint16_t    event_id;
	uint8_t     kind;
	uint8_t     flags;
	uint8_t     event_mask;
} csg_ctx_ed_item_t;

typedef struct csg_ctx_ed_menu {
	const char              *id;
	const char              *title;
	const char              *target_selector;
	const char              *role;
	const char              *cls;
	const char              *ref_source;
	int32_t                  z_index;
	uint16_t                 item_count;
	const csg_ctx_ed_item_t *items;
} csg_ctx_ed_menu_t;

typedef struct csg_ctx_ed_state {
	const char *active_menu_id;
	const char *active_submenu_id;
	const char *last_action;
	uint16_t    last_event_id;
	uint32_t    dispatch_count;
	bool        open;
	bool        word_wrap;
	bool        split_diff;
	bool        ignore_whitespace;
	bool        rtl_mode;
	bool        expand_all_diffs;
	bool        output_word_wrap;
	bool        tab_pinned;
} csg_ctx_ed_state_t;

typedef struct csg_ctx_ed_desc {
	uint32_t                   abi_version;
	csg_uikit_surface_id_t     surface_id;
	const csg_uikit_surface_t *surface;
	uint16_t                   menu_count;
	const csg_ctx_ed_menu_t   *menus;
} csg_ctx_ed_desc_t;

/* Shared VDOM surface descriptor for csg_vdom_mount_surface() */
const csg_uikit_surface_t *csg_uikit_ctx_editor_surface(void);

/* Static-const menu registry descriptor and lookups (0 allocs) */
const csg_ctx_ed_desc_t *csg_uikit_ctx_editor_descriptor(void);
const csg_ctx_ed_menu_t *csg_uikit_ctx_editor_find_menu(const char *menu_id);
const csg_ctx_ed_item_t *csg_uikit_ctx_editor_find_item(const csg_ctx_ed_menu_t *menu,
                                                        const char *item_id);
const csg_ctx_ed_item_t *csg_uikit_ctx_editor_find_by_event(uint16_t event_id,
                                                            const csg_ctx_ed_menu_t **out_menu);

/* Zero-allocation runtime state and action dispatcher */
void csg_ctx_ed_state_init(csg_ctx_ed_state_t *st);
bool csg_ctx_ed_open_menu(csg_ctx_ed_state_t *st, const char *menu_id);
void csg_ctx_ed_close(csg_ctx_ed_state_t *st);
bool csg_ctx_ed_dispatch(csg_ctx_ed_state_t *st, uint16_t event_id);

#ifdef __cplusplus
}
#endif

#endif /* CSG_UIKIT_CTX_EDITOR_H */
