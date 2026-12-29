#ifndef CSG_UIKIT_EDITOR_H
#define CSG_UIKIT_EDITOR_H

#include "web/csg_uikit.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/*
 * Editor, Diff, and File Viewer surface descriptors.
 * Pure static const data: zero heap allocations, zero idle timers.
 * Consumed directly by src/web/csg_vdom.c via csg_vdom_mount_surface().
 *
 * Grounded layout constants (parity/dom/geometry.json & main.js):
 *   - Viewport:            1829 x 983 (geometry.json)
 *   - Main content pane:   x=257,  y=40, w=1564.0, h=935.0 (geometry.json[779])
 *   - Side panel root:     x=1829, y=0,  w=628.8,  h=983.0 (geometry.json[888])
 *   - Side panel tabstrip: x=1829, y=0,  w=628.8,  h=40.0  (geometry.json[889])
 *   - Side panel body:     x=1829, y=40, w=620.8,  h=935.0 (geometry.json[891])
 *   - Default context:     top=3, bottom=3 lines (main.js @5634190)
 *   - Diff size threshold: 4000 lines or 2097152 bytes (main.js @3548400)
 *   - Intra-line pair min: similarity >= 0.3, match ratio >= 0.4 (main.js @5632050)
 */

#define CSG_EDITOR_VIEWPORT_W                 1829.0f
#define CSG_EDITOR_VIEWPORT_H                  983.0f
#define CSG_EDITOR_MAIN_PANE_X                 257.0f
#define CSG_EDITOR_MAIN_PANE_Y                  40.0f
#define CSG_EDITOR_MAIN_PANE_W                1564.0f
#define CSG_EDITOR_MAIN_PANE_H                 935.0f
#define CSG_EDITOR_SIDE_PANEL_X               1829.0f
#define CSG_EDITOR_SIDE_PANEL_Y                  0.0f
#define CSG_EDITOR_SIDE_PANEL_W                628.8f
#define CSG_EDITOR_SIDE_PANEL_H                983.0f
#define CSG_EDITOR_TABSTRIP_H                   40.0f
#define CSG_EDITOR_SIDE_BODY_W                 620.8f
#define CSG_EDITOR_SIDE_BODY_H                 935.0f

#define CSG_EDITOR_DIFF_CONTEXT_LINES            3u
#define CSG_EDITOR_DIFF_EXPAND_STEP             10u
#define CSG_EDITOR_DIFF_MAX_LINES             4000u
#define CSG_EDITOR_DIFF_MAX_BYTES          2097152u
#define CSG_EDITOR_PARITY_ROW_COUNT             31u

/* Canonical numeric surface ID matching CSG_SURF_ID_EDITOR (34) in src/web/csg_uikit.h */
#define CSG_EDITOR_SURFACE_ID_SUGGESTED         34u
#define CSG_EDITOR_WASM_ABI_VERSION              1u
#define CSG_EDITOR_DEFAULT_PATCH_CAP         65536u
#define CSG_EDITOR_MAX_OPEN_TABS                32u
#define CSG_EDITOR_MAX_FILES                   128u

/* Binary VDOM patch opcodes matching web/ui/vdom/csg_vdom_applier.js and src/web/csg_vdom.h */
enum {
	CSG_ED_OP_CREATE_ELEM      = 0x01,
	CSG_ED_OP_SET_TEXT         = 0x02,
	CSG_ED_OP_SET_ATTR         = 0x03,
	CSG_ED_OP_REMOVE_ATTR      = 0x04,
	CSG_ED_OP_SET_STYLE        = 0x05,
	CSG_ED_OP_REMOVE_NODE      = 0x06,
	CSG_ED_OP_CLEAR_ROOT       = 0x07,
	CSG_ED_OP_SET_SVG          = 0x08,
	CSG_ED_OP_REPLACE_CHILDREN = 0x09
};

typedef enum csg_editor_view_kind {
	CSG_EDITOR_VIEW_DIFF        = 0,
	CSG_EDITOR_VIEW_CODE        = 1,
	CSG_EDITOR_VIEW_FILE_TREE   = 2,
	CSG_EDITOR_VIEW_INLINE_DIFF = 3,
	CSG_EDITOR_VIEW_ARTIFACT    = 4
} csg_editor_view_kind_t;

typedef struct csg_editor_file_summary {
	const char *uri;
	char        status; /* 'M', 'A', 'D', 'U' */
	uint32_t    additions;
	uint32_t    deletions;
	bool        collapsed;
	bool        active;
} csg_editor_file_summary_t;

typedef struct csg_editor_render_state {
	const char                      *route;
	const char                      *active_tab;
	const char                      *workspace_name;
	const char                      *diff_view_mode;
	const char                      *tree_filter;
	const char                      *find_query;
	uint32_t                         find_match_index;
	uint32_t                         find_match_count;
	bool                             render_side_by_side;
	bool                             ignore_whitespace;
	bool                             word_wrap;
	bool                             expand_all;
	bool                             find_visible;
	bool                             diff_mode_menu_open;
	bool                             loading_changes;
	bool                             tree_paused;
	const char *const               *open_tabs;
	uint16_t                         open_tab_count;
	const csg_editor_file_summary_t *files;
	uint16_t                         file_count;
} csg_editor_render_state_t;

typedef struct csg_editor_diff_row_spec {
	uint16_t    row_id;
	uint16_t    parent_id;
	const char *file_uri;
	uint8_t     diff_type; /* 0=add, 1=del, 2=ctx, 3=mod */
	const char *side;      /* "original" or "modified" */
	uint32_t    orig_line;
	uint32_t    mod_line;
	bool        has_orig_line;
	bool        has_mod_line;
	const char *line_num_width;
	const char *bg_class;
	const char *text;
	bool        active_commenting;
} csg_editor_diff_row_spec_t;

/* Event IDs bound on editor/diff/file-tree surface nodes (disjoint from chat 400..440) */
enum {
	CSG_EDITOR_EV_SELECT_TAB        = 500,
	CSG_EDITOR_EV_CLOSE_TAB         = 501,
	CSG_EDITOR_EV_BREADCRUMB_NAV    = 502,
	CSG_EDITOR_EV_TOGGLE_SPLIT      = 503,
	CSG_EDITOR_EV_TOGGLE_WHITESPACE = 504,
	CSG_EDITOR_EV_TOGGLE_WORD_WRAP  = 505,
	CSG_EDITOR_EV_TOGGLE_FIND       = 506,
	CSG_EDITOR_EV_EXPAND_ALL_DIFFS  = 507,
	CSG_EDITOR_EV_COLLAPSE_ALL_DIFFS= 508,
	CSG_EDITOR_EV_TOGGLE_FILE_ACC   = 509,
	CSG_EDITOR_EV_EXPAND_CONTEXT_ALL= 510,
	CSG_EDITOR_EV_EXPAND_CONTEXT_TOP= 511,
	CSG_EDITOR_EV_EXPAND_CONTEXT_BOT= 512,
	CSG_EDITOR_EV_COPY_CODE         = 513,
	CSG_EDITOR_EV_TOGGLE_DIR        = 514,
	CSG_EDITOR_EV_OPEN_FILE         = 515,
	CSG_EDITOR_EV_FILTER_TREE       = 516,
	CSG_EDITOR_EV_ADD_LINE_COMMENT  = 517,
	CSG_EDITOR_EV_CLEAR_FILTER      = 518,
	CSG_EDITOR_EV_SELECT_DIFF_MODE  = 519,
	CSG_EDITOR_EV_CODE_PREVIEW_MODE = 520,
	CSG_EDITOR_EV_ARTIFACT_REVIEW   = 521,
	CSG_EDITOR_EV_ARTIFACT_SUBMIT   = 522,
	CSG_EDITOR_EV_REVIEW_PLUGIN_SRC = 523
};

/* Primary default editor surface (Diff viewer / Review tab). */
const csg_uikit_surface_t *csg_uikit_editor_surface(void);

/* Individual editor surfaces. */
const csg_uikit_surface_t *csg_uikit_editor_diff_surface(void);
const csg_uikit_surface_t *csg_uikit_editor_code_surface(void);
const csg_uikit_surface_t *csg_uikit_editor_file_tree_surface(void);
const csg_uikit_surface_t *csg_uikit_editor_inline_diff_surface(void);
const csg_uikit_surface_t *csg_uikit_editor_artifact_surface(void);

/* Pure-C11 zero-malloc binary VDOM patch emitter (WASM + native). */
uint32_t csg_uikit_editor_wasm_abi_version(void);
uint32_t csg_uikit_editor_emit_surface_patch(csg_editor_view_kind_t kind,
                                             uint8_t *out_buf,
                                             uint32_t out_cap);
uint32_t csg_uikit_editor_emit_shell_patch(const csg_editor_render_state_t *state,
                                           uint8_t *out_buf,
                                           uint32_t out_cap);
uint32_t csg_uikit_editor_emit_diff_row_patch(const csg_editor_diff_row_spec_t *row,
                                              uint8_t *out_buf,
                                              uint32_t out_cap);

/* Zero-malloc static patch buffer helpers for direct WASM invocation. */
uint8_t *csg_uikit_editor_patch_ptr(void);
uint32_t csg_uikit_editor_patch_cap(void);
uint32_t csg_uikit_editor_emit_surface_wasm(uint32_t kind);

/* Zero-malloc event lookup & routing. */
uint16_t csg_uikit_editor_action_event_id(const char *action_name);
uint16_t csg_uikit_editor_dispatch_event(uint16_t node_id, uint8_t event_mask);

#ifdef __cplusplus
}
#endif

#endif /* CSG_UIKIT_EDITOR_H */
