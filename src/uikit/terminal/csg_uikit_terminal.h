#ifndef CSG_UIKIT_TERMINAL_H
#define CSG_UIKIT_TERMINAL_H

#include "web/csg_uikit.h"
#include "net/csg_transport.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/*
 * Static-const C11 descriptor and CSG1 wire codec for the Darkmatter
 * terminal surface, Aux side panel, inline command/output card, and shell integration.
 *
 * Grounded in:
 *   - parity/dom/geometry.json (shell idx=5..6 1829x983, aux pane idx=884..891 628.8x983, strip h=40)
 *   - parity/dom/live_dom.json (.children[0].children[1] inline .xterm stylesheet)
 *   - parity/reverse/bundles/main.js:
 *       SCe @11794180  (#bottom-terminal-panel, default h=320, min=160, max=70vh, header h=36)
 *       XBe @11744366  (bottom-terminal-panel-sidebar, w=192, row h=28)
 *       YBe @11746024  (bottom-terminal-panel-active-shell menu: split/kill)
 *       PCe @11789200  (terminal-split-container, vertical divider w=1)
 *       MCe @11780299  (xterm options: fontSize=13, cursorBlink=true, minContrast=4.5, scrollback=1000)
 *       Mef @14972100  (xterm theme: --foreground, --background, --selection)
 *       jCe @11750562  (terminal selection popup: Quote / Side Question)
 *       SQd @9691074   (group/terminal-card inline output card, pre max-h=300)
 *       BId @9391090   (run-command header with CWD breadcrumb, prompt $, copy, exit error)
 *       rLe @12212831  (/terminal-standalone route)
 *       fob/kob @3651200 (createTerminal, listTerminals, closeTerminal, sendTerminalInput, streamTerminalOutput)
 *   - parity/css/custom_properties.json & compiled_tailwind.css (--background, --foreground, --font-mono)
 *   - parity/assets/fonts.json ("Google Sans Code", weight 300..800)
 *   - parity/assets/fetched/i18n/en.json (verbatim terminal strings)
 *
 * Zero heap allocations, zero idle timers, static const descriptor data only.
 */

#define CSG_TERM_PANEL_DEFAULT_H   320.0f /* SCe @11793000 */
#define CSG_TERM_PANEL_MIN_H       160.0f /* ZBe @11746427 */
#define CSG_TERM_HEADER_H           36.0f /* h-9 in SCe @11794394 */
#define CSG_TERM_SIDEBAR_W         192.0f /* w-48 in SCe @11795100 */
#define CSG_TERM_SIDEBAR_ROW_H      28.0f /* h-7 in XBe @11744366 */
#define CSG_TERM_AUX_PANEL_W       628.8f /* parity/dom/geometry.json[884] */
#define CSG_TERM_AUX_STRIP_H        40.0f /* parity/dom/geometry.json[889] */
#define CSG_TERM_CARD_PRE_MAX_H    300.0f /* max-h-[300px] in SQd @9692100 */
#define CSG_TERM_FONT_SIZE_PX       13.0f /* MCe @11780299 */
#define CSG_TERM_SCROLLBACK_LINES 1000u   /* Z8 @14924074 */

/* Node IDs (1..30) for the terminal surface tree */
enum {
	CSG_TERM_NODE_ROOT               = 1,  /* #bottom-terminal-panel */
	CSG_TERM_NODE_RESIZE_HANDLE      = 2,  /* bottom-terminal-panel-resize-handle */
	CSG_TERM_NODE_HEADER             = 3,  /* h-9 header bar */
	CSG_TERM_NODE_TITLE              = 4,  /* bottom-terminal-panel-title ("Terminal") */
	CSG_TERM_NODE_HEADER_SPACER      = 5,  /* flex-1 */
	CSG_TERM_NODE_ACTIVE_SHELL       = 6,  /* bottom-terminal-panel-active-shell */
	CSG_TERM_NODE_BTN_SPLIT          = 7,  /* bottom-terminal-panel-menu-split (inside YBe dropdown) */
	CSG_TERM_NODE_BTN_NEW            = 8,  /* bottom-terminal-panel-new */
	CSG_TERM_NODE_BTN_CLOSE          = 11, /* bottom-terminal-panel-close */
	CSG_TERM_NODE_BODY               = 12, /* flex-1 flex-row body */
	CSG_TERM_NODE_SPLIT_CONTAINER    = 13, /* terminal-split-container */
	CSG_TERM_NODE_PANE_PRIMARY       = 14, /* terminal-pane-0 */
	CSG_TERM_NODE_CWD_BREADCRUMB     = 15, /* CWD breadcrumb + tooltip */
	CSG_TERM_NODE_PROMPT             = 16, /* "$" shell prompt */
	CSG_TERM_NODE_COMMAND_INPUT      = 17, /* interactive command input */
	CSG_TERM_NODE_XTERM_VIEWPORT     = 18, /* .xterm .xterm-viewport scrollback */
	CSG_TERM_NODE_STARTING           = 19, /* bottom-terminal-panel-starting (SCe @11795550) */
	CSG_TERM_NODE_EXIT_BADGE         = 20, /* exit code display */
	CSG_TERM_NODE_SPLIT_DIVIDER      = 21, /* terminal-split-divider-0 */
	CSG_TERM_NODE_PANE_SECONDARY     = 22, /* terminal-pane-1 (split) */
	CSG_TERM_NODE_SIDEBAR            = 23, /* bottom-terminal-panel-sidebar */
	CSG_TERM_NODE_SIDEBAR_ROW_0      = 24, /* bottom-terminal-panel-row-0 */
	CSG_TERM_NODE_OUTPUT_CARD        = 25, /* group/terminal-card (SQd) */
	CSG_TERM_NODE_CARD_HEADER        = 26, /* SQd command header */
	CSG_TERM_NODE_CARD_COPY          = 27, /* RQd / BId Copy Command button */
	CSG_TERM_NODE_CARD_PRE           = 28, /* SQd output <pre> max-h-[300px] */
	CSG_TERM_NODE_SEL_POPUP_QUOTE    = 29, /* terminal-selection-popup-quote-button */
	CSG_TERM_NODE_SEL_POPUP_SIDE_Q   = 30, /* terminal-selection-popup-side-question-button */
	/* Wave 8 parity anchors (terminal-0006..0011, 0015..0017) */
	CSG_TERM_NODE_STANDALONE_VIEW    = 31, /* standalone-terminal-view (/terminal-standalone) */
	CSG_TERM_NODE_TAB_SURFACE        = 32, /* terminal-tab-surface (main.js L23047) */
	CSG_TERM_NODE_TAB_CONNECTING     = 33, /* terminal-tab-connecting (main.js L23050) */
	CSG_TERM_NODE_ACTIVE             = 34, /* terminal-active (main.js L23037) */
	CSG_TERM_NODE_PW_BLOCKED         = 35, /* terminal-password-prompt-blocked (main.js L23038) */
	CSG_TERM_NODE_PW_ALLOW_NON_CORP  = 36, /* terminal-allow-non-corp-password (main.js L23040) */
	CSG_TERM_NODE_PW_DISMISS         = 37, /* terminal-dismiss-password-warning (main.js L23041) */
	CSG_TERM_NODE_PW_WARNING         = 38, /* terminal-password-warning (main.js L23228) */
	CSG_TERM_NODE_TASKS_SIDEBAR      = 39, /* terminals-and-tasks-sidebar (main.js L23175) */
	/* Wave 26/27 floating Overview + Subagents card nodes (overview_panel.js) */
	CSG_TERM_NODE_OV_TOGGLE          = 40, /* toggle-overview-panel */
	CSG_TERM_NODE_OV_HOST            = 41, /* overview-panel-host */
	CSG_TERM_NODE_OV_GUTTER          = 42, /* overview-panel-host-gutter */
	CSG_TERM_NODE_OV_PANEL           = 43, /* overview-panel */
	CSG_TERM_NODE_OV_SENTINEL        = 44, /* overview-panel-settled-sentinel */
	CSG_TERM_NODE_OV_CUSTOMIZE       = 45, /* overview-panel-customize-trigger */
	CSG_TERM_NODE_OV_ROW_REVIEW      = 46, /* overview-panel-row-review */
	CSG_TERM_NODE_OV_ROW_REV_DETAIL  = 47, /* overview-panel-row-review-detail */
	CSG_TERM_NODE_OV_ROW_FILES       = 48, /* overview-panel-row-files */
	CSG_TERM_NODE_OV_ROW_TERMINAL    = 49, /* overview-panel-row-terminal */
	CSG_TERM_NODE_OV_ROW_PLUGINS     = 50, /* overview-panel-row-plugins */
	CSG_TERM_NODE_OV_SUBAGENT        = 51, /* subagent-node */
	CSG_TERM_NODE_OV_SPINNER         = 52, /* status-loading-spinner */
	CSG_TERM_NODE_OV_SUBAGENT_STOP   = 53, /* subagent-stop */
	/* Wave 31 Overview diff stats + Review Changes diff viewer (overview_panel.js, review_diff_view.js) */
	CSG_TERM_NODE_OV_REV_DIFF_STATS  = 54, /* overview-panel-row-review-diff-stats */
	CSG_TERM_NODE_REV_LOADING        = 55, /* review-changes-loading */
	CSG_TERM_NODE_REV_SECTION_EDITS  = 56, /* review-changes-section-agentEdits */
	CSG_TERM_NODE_REV_FILE_ROW       = 57, /* changed-file-row */
	/* Wave 50b synced terminal menu/sidebar/empty-state nodes */
	CSG_TERM_NODE_BTN_KILL           = 58, /* bottom-terminal-panel-menu-kill */
	CSG_TERM_NODE_SIDEBAR_SPLIT_0    = 59, /* bottom-terminal-panel-split-0 */
	CSG_TERM_NODE_SIDEBAR_KILL_0     = 60, /* bottom-terminal-panel-kill-0 */
	CSG_TERM_NODE_EMPTY_STATE        = 61, /* bottom-terminal-panel-empty */
	/* Wave 51 embedded Usage collapse inside floating Overview card */
	CSG_TERM_NODE_OV_USAGE_SECTION   = 62, /* agy-sidebar-usage-section */
	/* Wave 51 Hotbox sidecar SVG/style nodes (hotbox_panel.js) */
	CSG_TERM_NODE_HB_JB_CONE         = 63, /* hb-jb-cone */
	CSG_TERM_NODE_HB_JB_FILTER       = 64, /* hb-jb-filter */
	CSG_TERM_NODE_HB_JB_EMBER        = 65, /* hb-jb-ember */
	CSG_TERM_NODE_HB_STYLES          = 66, /* csg-hotbox-styles */
	CSG_TERM_NODE_HB_EMBER_GLOW      = 67, /* hb-ember-glow */
	CSG_TERM_NODE_HB_ARC_LEFT        = 68, /* hb-arc-left */
	CSG_TERM_NODE_HB_ARC_RIGHT       = 69, /* hb-arc-right */
	CSG_TERM_NODE_HB_ARROW           = 70, /* hb-arrow */
	CSG_TERM_NODE_HB_ARROW_ACTIVE    = 71, /* hb-arrow-active */
	CSG_TERM_NODE_HB_ARROW_SPURT     = 72, /* hb-arrow-spurt */
	/* Wave 52 Overview background task row + deadline remaining testids */
	CSG_TERM_NODE_BG_TASK_ROW        = 73, /* background-task-row */
	CSG_TERM_NODE_TASK_DEADLINE_REM  = 74, /* task-deadline-remaining */
	/* Wave 121 Overview goal row + artifact row testids */
	CSG_TERM_NODE_GOAL_ROW           = 75, /* accumulated-item-all_goals */
	CSG_TERM_NODE_ARTIFACT_ROW       = 76, /* artifact-row */
	/* Wave 136 Overview goals collapsible body */
	CSG_TERM_NODE_OV_GOALS_BODY      = 77  /* overview-goals-body */
};

/* Event handler IDs (5001..5016 reserved for terminal surface) */
enum {
	CSG_TERM_EV_NEW_TERMINAL      = 5001,
	CSG_TERM_EV_SPLIT_TERMINAL    = 5002,
	CSG_TERM_EV_KILL_TERMINAL     = 5003,
	CSG_TERM_EV_CLOSE_PANEL       = 5004,
	CSG_TERM_EV_SELECT_PROCESS    = 5007,
	CSG_TERM_EV_COMMAND_INPUT     = 5008,
	CSG_TERM_EV_COMMAND_SUBMIT    = 5009,
	CSG_TERM_EV_COMMAND_KEYDOWN   = 5010,
	CSG_TERM_EV_COPY_COMMAND      = 5011,
	CSG_TERM_EV_QUOTE_SELECTION   = 5012,
	CSG_TERM_EV_SIDE_QUESTION     = 5013,
	CSG_TERM_EV_RESIZE_PANEL      = 5014,
	CSG_TERM_EV_ALLOW_NON_CORP_PW = 5015,
	CSG_TERM_EV_DISMISS_PW_WARN   = 5016
};

/* Event bitmasks matching 1 << csg_dom_event_type_t in src/web/csg_vdom.h */
#define CSG_TERM_EVMASK_CLICK   (1u << 1)
#define CSG_TERM_EVMASK_INPUT   (1u << 2)
#define CSG_TERM_EVMASK_SUBMIT  (1u << 3)
#define CSG_TERM_EVMASK_KEYDOWN (1u << 4)

/*
 * CSG1 terminal wire payload framing (carried inside CSG_PKT_DATA on
 * CSG_CHAN_RELIABLE_ORDERED). Mirrors the 5 real LS RPCs in main.js @4505550:
 *   createTerminal, listTerminals, closeTerminal, sendTerminalInput,
 *   streamTerminalOutput (events: output, title, cwd, exitCode).
 *
 * Binary layout (big-endian, 8-byte header + payload):
 *   [0..1] uint16_t magic   = 0x5452 ("TR")
 *   [2]    uint8_t  op      = csg_term_wire_op_t
 *   [3]    uint8_t  flags   = bit 0: is_scrollback
 *   [4..5] uint16_t term_id = logical terminal session ID
 *   [6..7] uint16_t len     = payload byte length
 */
#define CSG_TERM_WIRE_MAGIC      0x5452u
#define CSG_TERM_WIRE_HEADER_LEN 8u
#define CSG_TERM_WIRE_MAX_DATA   1024u

typedef enum {
	CSG_TERM_OP_CREATE   = 0x01, /* createTerminal */
	CSG_TERM_OP_LIST     = 0x02, /* listTerminals */
	CSG_TERM_OP_CLOSE    = 0x03, /* closeTerminal */
	CSG_TERM_OP_INPUT    = 0x04, /* sendTerminalInput */
	CSG_TERM_OP_OUTPUT   = 0x05, /* streamTerminalOutput -> output */
	CSG_TERM_OP_TITLE    = 0x06, /* streamTerminalOutput -> title */
	CSG_TERM_OP_CWD      = 0x07, /* streamTerminalOutput -> cwd */
	CSG_TERM_OP_EXIT     = 0x08, /* streamTerminalOutput -> exitCode (int32 BE) */
	CSG_TERM_OP_RESIZE   = 0x09, /* cols (u16 BE) + rows (u16 BE) */
	CSG_TERM_OP_SPLIT    = 0x0A, /* createTerminal with splitFromTerminalId */
	CSG_TERM_OP_CLEAR    = 0x0B  /* DESIGN: clear viewport/scrollback */
} csg_term_wire_op_t;

typedef struct {
	uint8_t  op;
	uint8_t  flags;
	uint16_t term_id;
	uint16_t data_len;
	uint8_t  data[CSG_TERM_WIRE_MAX_DATA];
} csg_term_wire_msg_t;

/* Aux side panel geometry constants (parity/dom/live_rip/aux_panel.html) */
#define CSG_AUX_STRIP_H          40.0f
#define CSG_AUX_HEADER_H         40.0f
#define CSG_AUX_TAB_MIN_W        48.0f /* min-w-12 */
#define CSG_AUX_TAB_MAX_W       200.0f /* max-w-[200px] */
#define CSG_AUX_RIGHT_CLUSTER_W  76.0f
#define CSG_AUX_REVIEW_SIDEBAR_W 288.0f /* w-72 */

/* Node IDs (1..27) for the decoupled Aux side panel surface tree */
enum {
	CSG_AUX_NODE_ROOT            = 1,  /* #aux-side-panel */
	CSG_AUX_NODE_MOBILE_HEADER   = 2,  /* #csg-mobile-aux-header */
	CSG_AUX_NODE_MOBILE_TITLE    = 3,  /* [data-m-aux-title="1"] */
	CSG_AUX_NODE_MOBILE_CLOSE    = 4,  /* #csg-mobile-aux-close */
	CSG_AUX_NODE_STRIP           = 5,  /* [data-side-panel-strip="true"] */
	CSG_AUX_NODE_SCROLLER        = 6,  /* [data-testid="side-panel-tab-strip-scroller"] */
	CSG_AUX_NODE_TAB_OVERVIEW    = 7,  /* pinned Overview tab */
	CSG_AUX_NODE_TAB_REVIEW      = 8,  /* Review Changes tab */
	CSG_AUX_NODE_TAB_FILES       = 9,  /* Files tab */
	CSG_AUX_NODE_TAB_BROWSER     = 10, /* Browser tab */
	CSG_AUX_NODE_TAB_TERMINAL    = 11, /* Terminal tab */
	CSG_AUX_NODE_TAB_CLOSE       = 12, /* close button inside closable tab */
	CSG_AUX_NODE_BODY            = 13, /* [data-side-panel-body="true"] */
	CSG_AUX_NODE_HEADER_OVERVIEW = 14, /* Overview tab pane header */
	CSG_AUX_NODE_HEADER_BROWSER  = 15, /* Browser tab pane header */
	CSG_AUX_NODE_HEADER_TERMINAL = 16, /* Terminal tab pane header */
	CSG_AUX_NODE_HEADER_REVIEW   = 17, /* [data-testid="review-changes-header"] */
	CSG_AUX_NODE_REVIEW_COUNT    = 18, /* Uncommitted file count pill */
	CSG_AUX_NODE_REVIEW_STATS    = 19, /* +N/-N diff stats */
	CSG_AUX_NODE_REVIEW_CLOSE    = 20, /* [data-review-close="true"] */
	CSG_AUX_NODE_REVIEW_MAIN     = 21, /* [data-review-main-scroll="true"] */
	CSG_AUX_NODE_REVIEW_SIDEBAR  = 22, /* review aside sidebar */
	CSG_AUX_NODE_REVIEW_SECTION  = 23, /* [data-testid="review-changes-section-agentEdits"] */
	CSG_AUX_NODE_REVIEW_FILE_ROW = 24, /* [data-testid="changed-file-row"] */
	CSG_AUX_NODE_REVIEW_LOADING  = 25, /* [data-testid="review-changes-loading"] */
	CSG_AUX_NODE_REVIEW_EMPTY    = 26, /* empty state ("No file changes") */
	CSG_AUX_NODE_TOGGLE_BTN      = 27  /* [data-testid="toggle-aux-sidebar"] */
};

/* Event handler IDs (5101..5110 reserved for Aux side panel surface) */
enum {
	CSG_AUX_EV_SELECT_TAB        = 5101,
	CSG_AUX_EV_CLOSE_TAB         = 5102,
	CSG_AUX_EV_CLOSE_PANEL       = 5103,
	CSG_AUX_EV_CLOSE_REVIEW      = 5104,
	CSG_AUX_EV_TOGGLE_GROUP      = 5105,
	CSG_AUX_EV_TOGGLE_FILE       = 5106,
	CSG_AUX_EV_JUMP_FILE         = 5107,
	CSG_AUX_EV_TOGGLE_SIDE_PANEL = 5108,
	CSG_AUX_EV_MOBILE_SWITCH     = 5109,
	CSG_AUX_EV_MOBILE_CLOSE      = 5110
};

/* Verbatim Material Symbols weight-300 icon IDs for Aux tabs & headers */
typedef enum {
	CSG_AUX_ICON_CLOSE         = 0,
	CSG_AUX_ICON_FILE          = 1,
	CSG_AUX_ICON_REVIEW        = 2,
	CSG_AUX_ICON_TERMINAL      = 3,
	CSG_AUX_ICON_BROWSER       = 4,
	CSG_AUX_ICON_OVERVIEW      = 5,
	CSG_AUX_ICON_TAB           = 6,
	CSG_AUX_ICON_CHEVRON_RIGHT = 7,
	CSG_AUX_ICON_KEEP          = 8,
	CSG_AUX_ICON_COUNT         = 9
} csg_aux_icon_id_t;

typedef struct {
	const char *name;
	const char *view_box;
	uint16_t    width;
	uint16_t    height;
	uint8_t     path_count;
	const char *paths[3];
} csg_uikit_aux_icon_t;

typedef struct {
	const char *id;
	const char *title;
	const char *icon_name;
	bool        default_pinned;
	bool        default_closable;
} csg_uikit_aux_tab_desc_t;

/* Descriptor accessors (zero heap allocation, static const) */
const csg_uikit_surface_t       *csg_uikit_terminal_surface(void);
const csg_uikit_node_t          *csg_uikit_terminal_find_node(uint16_t id);
const char                      *csg_uikit_terminal_find_token(const char *css_var);
const csg_uikit_event_binding_t *csg_uikit_terminal_find_event(uint16_t event_id);

/* Aux side panel descriptors & verbatim icon accessors (zero heap allocation) */
const csg_uikit_surface_t        *csg_uikit_aux_surface(void);
const csg_uikit_node_t           *csg_uikit_aux_find_node(uint16_t id);
const char                       *csg_uikit_aux_find_token(const char *css_var);
const csg_uikit_event_binding_t  *csg_uikit_aux_find_event(uint16_t event_id);
const csg_uikit_aux_icon_t       *csg_uikit_aux_icon_by_id(csg_aux_icon_id_t id);
const csg_uikit_aux_icon_t       *csg_uikit_aux_find_icon(const char *name);
const csg_uikit_aux_tab_desc_t   *csg_uikit_aux_tabs(size_t *out_count);
const csg_uikit_aux_tab_desc_t   *csg_uikit_aux_find_tab(const char *id);

/* Wire codec + CSG1 transport helpers (zero heap allocation) */
size_t    csg_term_wire_encode(uint8_t *out, size_t cap, const csg_term_wire_msg_t *msg);
bool      csg_term_wire_decode(const uint8_t *in, size_t len, csg_term_wire_msg_t *out);
csg_err_t csg_term_transport_send(csg_transport_t *t, const csg_term_wire_msg_t *msg);
bool      csg_term_transport_recv(csg_transport_t *t, csg_term_wire_msg_t *out);

#ifdef __cplusplus
}
#endif

#endif /* CSG_UIKIT_TERMINAL_H */
