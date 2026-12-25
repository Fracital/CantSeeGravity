#ifndef CSG_UIKIT_EDITOR_H
#define CSG_UIKIT_EDITOR_H

#include "web/csg_uikit.h"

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

#ifdef __cplusplus
}
#endif

#endif /* CSG_UIKIT_EDITOR_H */
