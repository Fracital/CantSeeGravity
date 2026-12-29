#ifndef CSG_UIKIT_TERM_VIEW_H
#define CSG_UIKIT_TERM_VIEW_H

#include "web/csg_uikit.h"
#include "web/csg_vdom.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/*
 * Pure-C11 zero-malloc VDOM surface descriptor and dynamic patch emitter for
 * web/ui/terminal/terminal.js (decoupled terminal view surface).
 *
 * Contract:
 *   - Zero heap allocation (no malloc/calloc/realloc/free).
 *   - Zero idle timers, zero stdio dependency, wasm32-wasi safe.
 *   - Emits binary CSG_PATCH_* streams consumed by web/ui/vdom/csg_vdom_applier.js.
 *   - Preserves exact DOM IDs, CSS classes, layout geometry, and event bindings
 *     matching web/ui/terminal/index.html and web/ui/terminal/terminal.js.
 */

#define CSG_TERM_VIEW_ABI_VERSION     1u
#define CSG_TERM_VIEW_DEFAULT_H       320.0f
#define CSG_TERM_VIEW_MIN_H           160.0f
#define CSG_TERM_VIEW_HEADER_H        36.0f
#define CSG_TERM_VIEW_SIDEBAR_W       192.0f
#define CSG_TERM_VIEW_MAX_PANES       2u
#define CSG_TERM_VIEW_MAX_LINES       64u
#define CSG_TERM_VIEW_LINE_MAX        CSG_VDOM_TEXT_MAX
#define CSG_TERM_VIEW_CWD_MAX         160u
#define CSG_TERM_VIEW_TITLE_MAX       64u
#define CSG_TERM_VIEW_DEFAULT_CWD     "~"
#define CSG_TERM_VIEW_DEFAULT_TITLE   "bash"

/* Gemini accent palette (hex stops matching the shared UI palette) */
#define CSG_TERM_VIEW_GEMINI_STOP_1   "#b668a4"
#define CSG_TERM_VIEW_GEMINI_STOP_2   "#994b75"
#define CSG_TERM_VIEW_GEMINI_STOP_3   "#caaa6f"
#define CSG_TERM_VIEW_GEMINI_STOP_4   "#4cbd9f"
#define CSG_TERM_VIEW_GEMINI_STOP_5   "#3990f9"
#define CSG_TERM_VIEW_GEMINI_STOP_6   "#3884f4"

/* Event mask bits aligned with (1u << csg_dom_event_type_t) in src/web/csg_vdom.h */
#define CSG_TERM_VIEW_EVMASK_CLICK    ((uint8_t)(1u << CSG_EV_CLICK))
#define CSG_TERM_VIEW_EVMASK_INPUT    ((uint8_t)(1u << CSG_EV_INPUT))
#define CSG_TERM_VIEW_EVMASK_SUBMIT   ((uint8_t)(1u << CSG_EV_SUBMIT))
#define CSG_TERM_VIEW_EVMASK_KEYDOWN  ((uint8_t)(1u << CSG_EV_KEYDOWN))

/* Numeric surface ID matching CSG_SURF_ID_TERM_VIEW in src/web/csg_uikit.h */
#define CSG_TERM_VIEW_SUGGESTED_SURF_ID 30u

/* Static node IDs for the decoupled terminal view tree (1..40) */
enum {
	CSG_TV_NODE_ROOT             = 1,  /* #bottom-terminal-panel */
	CSG_TV_NODE_RESIZE_HANDLE    = 2,  /* #bottom-terminal-panel-resize-handle */
	CSG_TV_NODE_HEADER           = 3,  /* #bottom-terminal-panel-header */
	CSG_TV_NODE_TITLE            = 4,  /* #bottom-terminal-panel-title */
	CSG_TV_NODE_CWD_BREADCRUMB   = 5,  /* #terminal-cwd-breadcrumb */
	CSG_TV_NODE_EXIT_BADGE       = 6,  /* #terminal-exit-code */
	CSG_TV_NODE_PW_WARNING       = 7,  /* #terminal-password-warning */
	CSG_TV_NODE_SPACER           = 8,  /* #bottom-terminal-panel-spacer */
	CSG_TV_NODE_SHELL_DROPDOWN   = 9,  /* [data-csg-role="active-shell-dropdown"] */
	CSG_TV_NODE_ACTIVE_SHELL     = 10, /* #bottom-terminal-panel-active-shell */
	CSG_TV_NODE_SHELL_LABEL      = 11, /* [data-csg-role="active-shell-label"] */
	CSG_TV_NODE_SHELL_MENU       = 12, /* [data-csg-role="active-shell-menu"] */
	CSG_TV_NODE_MENU_SPLIT       = 13, /* #bottom-terminal-panel-menu-split */
	CSG_TV_NODE_MENU_KILL        = 14, /* #bottom-terminal-panel-menu-kill */
	CSG_TV_NODE_BTN_NEW          = 15, /* #bottom-terminal-panel-new */
	CSG_TV_NODE_BTN_CLOSE        = 16, /* #bottom-terminal-panel-close */
	CSG_TV_NODE_BODY             = 17, /* #bottom-terminal-panel-body */
	CSG_TV_NODE_TAB_SURFACE      = 18, /* #terminal-tab-surface */
	CSG_TV_NODE_SPLIT_CONTAINER  = 19, /* #terminal-split-container */
	CSG_TV_NODE_PANE_0           = 20, /* #terminal-pane-0 */
	CSG_TV_NODE_ACTIVE           = 21, /* #terminal-active */
	CSG_TV_NODE_VIEWPORT         = 22, /* #terminal-scrollback-viewport */
	CSG_TV_NODE_SCREEN           = 23, /* .xterm-screen */
	CSG_TV_NODE_PROMPT_FORM      = 24, /* .csg-term-prompt-row */
	CSG_TV_NODE_PROMPT           = 25, /* #terminal-prompt */
	CSG_TV_NODE_COMMAND_INPUT    = 26, /* #terminal-command-input */
	CSG_TV_NODE_PW_BLOCKED       = 27, /* #terminal-password-prompt-blocked */
	CSG_TV_NODE_PW_ALLOW         = 28, /* #terminal-allow-non-corp-password */
	CSG_TV_NODE_PW_DISMISS       = 29, /* #terminal-dismiss-password-warning */
	CSG_TV_NODE_SPLIT_DIVIDER    = 30, /* #terminal-split-divider-0 */
	CSG_TV_NODE_PANE_1           = 31, /* #terminal-pane-1 */
	CSG_TV_NODE_TAB_CONNECTING   = 32, /* #terminal-tab-connecting */
	CSG_TV_NODE_SIDEBAR          = 33, /* #bottom-terminal-panel-sidebar */
	CSG_TV_NODE_TASKS_SIDEBAR    = 34, /* #terminals-and-tasks-sidebar */
	CSG_TV_NODE_SIDEBAR_LIST     = 35, /* [data-csg-role="sidebar-list"] */
	CSG_TV_NODE_STANDALONE_VIEW  = 36, /* #standalone-terminal-view */
	CSG_TV_NODE_STARTING         = 37, /* #bottom-terminal-panel-starting */
	CSG_TV_NODE_EMPTY_STATE      = 38, /* #bottom-terminal-panel-empty */
	CSG_TV_NODE_EMPTY_NEW_BTN    = 39, /* [data-csg-role="empty-new-btn"] */
	CSG_TV_NODE_SEL_POPUP        = 40, /* [data-csg-role="selection-popup"] */
	CSG_TV_NODE_SEL_QUOTE        = 41, /* #terminal-selection-popup-quote-button */
	CSG_TV_NODE_SEL_SIDE_Q       = 42, /* #terminal-selection-popup-side-question-button */
	CSG_TV_NODE_OUTPUT_CARD      = 43, /* #terminal-output-card */
	CSG_TV_NODE_CARD_HEADER      = 44, /* #terminal-output-card-header */
	CSG_TV_NODE_CARD_COPY        = 45, /* #terminal-card-copy-button */
	CSG_TV_NODE_CARD_PRE         = 46, /* #terminal-output-card-pre */
	CSG_TV_NODE_LINE_BASE        = 64  /* 64..127 reserved for scrollback lines */
};

/* Event handler IDs (5201..5214 reserved for decoupled terminal view surface) */
enum {
	CSG_TV_EV_NEW_TERMINAL       = 5201,
	CSG_TV_EV_SPLIT_TERMINAL     = 5202,
	CSG_TV_EV_KILL_TERMINAL      = 5203,
	CSG_TV_EV_CLOSE_PANEL        = 5204,
	CSG_TV_EV_SELECT_PROCESS     = 5205,
	CSG_TV_EV_COMMAND_INPUT      = 5206,
	CSG_TV_EV_COMMAND_SUBMIT     = 5207,
	CSG_TV_EV_COMMAND_KEYDOWN    = 5208,
	CSG_TV_EV_COPY_COMMAND       = 5209,
	CSG_TV_EV_QUOTE_SELECTION    = 5210,
	CSG_TV_EV_SIDE_QUESTION      = 5211,
	CSG_TV_EV_RESIZE_PANEL       = 5212,
	CSG_TV_EV_ALLOW_NON_CORP_PW  = 5213,
	CSG_TV_EV_DISMISS_PW_WARN    = 5214
};

/* Zero-malloc dynamic state for the decoupled terminal view emitter. */
typedef struct csg_term_view_state {
	char     title[CSG_TERM_VIEW_TITLE_MAX];
	char     cwd[CSG_TERM_VIEW_CWD_MAX];
	char     lines[CSG_TERM_VIEW_MAX_LINES][CSG_TERM_VIEW_LINE_MAX];
	uint16_t line_head;
	uint16_t line_count;
	uint16_t group_count;
	uint16_t pane_count;
	uint16_t active_pane_id;
	int32_t  exit_code;
	bool     has_exit_code;
	bool     running;
	bool     initializing;
	bool     menu_open;
	bool     password_blocked;
	bool     standalone_open;
	float    panel_height_px;
} csg_term_view_state_t;

/* Static-const descriptor accessors (zero heap allocation). */
const csg_uikit_surface_t       *csg_uikit_term_view_surface(void);
const csg_uikit_node_t          *csg_uikit_term_view_find_node(uint16_t id);
const char                      *csg_uikit_term_view_find_token(const char *css_var);
const csg_uikit_event_binding_t *csg_uikit_term_view_find_event(uint16_t event_id);

/* Zero-malloc state helpers. */
void     csg_term_view_state_init(csg_term_view_state_t *st);
bool     csg_term_view_set_cwd(csg_term_view_state_t *st, const char *cwd);
bool     csg_term_view_set_title(csg_term_view_state_t *st, const char *title);
void     csg_term_view_set_exit_code(csg_term_view_state_t *st, bool has_code, int32_t code);
void     csg_term_view_set_panel_height(csg_term_view_state_t *st, float height_px, float viewport_h);
void     csg_term_view_set_password_blocked(csg_term_view_state_t *st, bool blocked);
void     csg_term_view_set_running(csg_term_view_state_t *st, bool running);
void     csg_term_view_append_line(csg_term_view_state_t *st, const char *line);
void     csg_term_view_clear_lines(csg_term_view_state_t *st);
uint32_t csg_term_view_format_exit_label(bool has_code, int32_t code, char *out, size_t cap);

/* Build dynamic terminal view frame into caller-owned csg_vdom_t (zero alloc). */
void     csg_term_view_build_vdom(const csg_term_view_state_t *st, csg_vdom_t *v);

/* Emit standalone CLEAR_ROOT + full binary patch stream without touching global VDOM state. */
uint32_t csg_term_view_emit_patch(const csg_term_view_state_t *st,
                                  uint8_t *out_buf, uint32_t out_cap);

#ifdef __cplusplus
}
#endif

#endif /* CSG_UIKIT_TERM_VIEW_H */
