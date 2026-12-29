#ifndef CSG_UIKIT_SWARM_PANEL_H
#define CSG_UIKIT_SWARM_PANEL_H

#include "web/csg_uikit.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/*
 * Static-const C11 UIKit descriptor and zero-malloc binary VDOM patch emitter
 * for the live Swarm UI panel (paired 1:1 with web/ui/terminal/swarm_panel.js).
 *
 * Registry slot in src/web/csg_uikit.h:
 *   CSG_SURF_ID_SWARM_PANEL = 32
 * Event ID range: 9200..9299 (non-overlapping with orchestrator 9001..9004
 * and qr 9101..9103).
 *
 * Binary patch opcodes match src/web/csg_vdom.h and
 * web/ui/vdom/csg_vdom_applier.js byte for byte.
 * Zero heap allocations, zero libm dependencies, zero idle timers.
 */

#define CSG_SWARM_PANEL_AB_KEY         "swarm-panel"
#define CSG_SWARM_PANEL_SURFACE_ID     32u
#define CSG_SWARM_PANEL_SUGGESTED_SURF 32u
#define CSG_SWARM_PANEL_EVENT_BASE     9200u
#define CSG_SWARM_PANEL_EVENT_MAX      9299u
#define CSG_SWARM_TAB_COUNT            4u
#define CSG_SWARM_GRAPH_MAX_NODES      14u
#define CSG_SWARM_OVERVIEW_DEFAULT_CAP 5u

/* Canonical shell node IDs shared by the static surface and dynamic emitter */
enum {
	CSG_SWARM_NODE_ROOT         = 1,
	CSG_SWARM_NODE_HEADER       = 2,
	CSG_SWARM_NODE_ICON_WRAP    = 3,
	CSG_SWARM_NODE_ICON_IMG     = 4,
	CSG_SWARM_NODE_TITLE        = 5,
	CSG_SWARM_NODE_TABLIST      = 6,
	CSG_SWARM_NODE_TAB_OVERVIEW = 7,
	CSG_SWARM_NODE_TAB_BOARD    = 8,
	CSG_SWARM_NODE_TAB_MEMBERS  = 9,
	CSG_SWARM_NODE_TAB_GRAPH    = 10,
	CSG_SWARM_NODE_BODY         = 11,
	CSG_SWARM_NODE_OV_PANEL     = 12,
	CSG_SWARM_NODE_GOAL_CARD    = 13,
	CSG_SWARM_NODE_GOAL_LABEL   = 14,
	CSG_SWARM_NODE_GOAL_TITLE   = 15,
	CSG_SWARM_NODE_RUN_SECTION  = 16,
	CSG_SWARM_NODE_RUN_HEAD     = 17,
	CSG_SWARM_NODE_RUN_COUNT    = 18,
	CSG_SWARM_NODE_WAIT_COUNT   = 19,
	CSG_SWARM_NODE_RUN_LIST     = 20,
	CSG_SWARM_NODE_RUN_EMPTY    = 21,
	CSG_SWARM_NODE_SUMMARY_CARD = 22,
	CSG_SWARM_NODE_SUMMARY_TEXT = 23,
	CSG_SWARM_NODE_SUMMARY_ICON = 24,
	CSG_SWARM_NODE_PROG_SECTION = 25,
	CSG_SWARM_NODE_PROG_HEAD    = 26,
	CSG_SWARM_NODE_PROG_LABEL   = 27,
	CSG_SWARM_NODE_COMPARE_BTN  = 28,
	CSG_SWARM_NODE_PROG_TRACK   = 29,
	CSG_SWARM_NODE_PROG_FILL    = 30
};

/* Event handler IDs (9201..9210 reserved for swarm-panel surface) */
enum {
	CSG_SWARM_EV_TAB_OVERVIEW = 9201,
	CSG_SWARM_EV_TAB_BOARD    = 9202,
	CSG_SWARM_EV_TAB_MEMBERS  = 9203,
	CSG_SWARM_EV_TAB_GRAPH    = 9204,
	CSG_SWARM_EV_BOARD_FILTER = 9205,
	CSG_SWARM_EV_RUNNING_MORE = 9206,
	CSG_SWARM_EV_COMPARE_NOW  = 9207,
	CSG_SWARM_EV_OPEN_MEMBER  = 9208,
	CSG_SWARM_EV_REFRESH      = 9209,
	CSG_SWARM_EV_TAB_KEYDOWN  = 9210
};

typedef enum csg_swarm_panel_mode {
	CSG_SWARM_MODE_LOADING = 0,
	CSG_SWARM_MODE_EMPTY   = 1,
	CSG_SWARM_MODE_ACTIVE  = 2
} csg_swarm_panel_mode_t;

typedef enum csg_swarm_tab {
	CSG_SWARM_TAB_OVERVIEW = 0,
	CSG_SWARM_TAB_BOARD    = 1,
	CSG_SWARM_TAB_MEMBERS  = 2,
	CSG_SWARM_TAB_GRAPH    = 3
} csg_swarm_tab_t;

typedef enum csg_swarm_member_state {
	CSG_SWARM_MEMBER_WORKING = 0,
	CSG_SWARM_MEMBER_WAITING = 1,
	CSG_SWARM_MEMBER_STOPPED = 2,
	CSG_SWARM_MEMBER_KILLED  = 3
} csg_swarm_member_state_t;

typedef struct csg_swarm_member_desc {
	const char              *name;
	csg_swarm_member_state_t state;
	const char              *model;
	const char              *role;
	const char              *conversation_id;
	const char              *task_title;
	const char              *last_text;
	bool                     is_review;
	bool                     has_last_post_seq;
	uint32_t                 last_post_seq;
} csg_swarm_member_desc_t;

typedef struct csg_swarm_board_msg {
	uint32_t    seq;
	bool        has_seq;
	const char *agent;
	const char *time;
	const char *text;
} csg_swarm_board_msg_t;

typedef struct csg_swarm_panel_view {
	csg_swarm_panel_mode_t         mode;
	csg_swarm_tab_t                active_tab;
	bool                           show_all_running;
	const char                    *title;
	const char                    *goal_title;
	const char                    *goal_line;
	const char                    *board_filter;
	const char                    *icon_uri;
	uint32_t                       running_count;
	uint32_t                       waiting_count;
	uint32_t                       members_count;
	uint32_t                       board_total;
	uint32_t                       total_tasks;
	uint32_t                       done_count;
	uint32_t                       in_review_count;
	const csg_swarm_member_desc_t *members;
	size_t                         member_count;
	const csg_swarm_board_msg_t   *board;
	size_t                         board_count;
} csg_swarm_panel_view_t;

const csg_uikit_surface_t *csg_uikit_swarm_panel_surface(void);

csg_swarm_member_state_t csg_uikit_swarm_normalize_state(
	const char *wake_or_state,
	const char *phase,
	bool        running_flag
);

const char *csg_uikit_swarm_tab_name(csg_swarm_tab_t tab);
const char *csg_uikit_swarm_member_state_label(csg_swarm_member_state_t state);

/*
 * Emit a complete binary VDOM patch stream for the Swarm Panel into out_buf.
 * Returns bytes written, or 0 on invalid arguments or buffer overflow.
 */
uint32_t csg_uikit_swarm_panel_emit_patch(
	const csg_swarm_panel_view_t *view,
	uint8_t                      *out_buf,
	uint32_t                      out_cap
);

/*
 * Emit only the active tab body patch stream (rooted at bodyHost) into out_buf.
 * Returns bytes written, or 0 on invalid arguments or buffer overflow.
 */
uint32_t csg_uikit_swarm_panel_emit_body_patch(
	const csg_swarm_panel_view_t *view,
	uint8_t                      *out_buf,
	uint32_t                      out_cap
);

/*
 * Emit only the filtered, reverse-chronological board rows patch stream
 * (rooted at boardList) into out_buf.
 * Returns bytes written, or 0 on invalid arguments or buffer overflow.
 */
uint32_t csg_uikit_swarm_panel_emit_board_rows_patch(
	const csg_swarm_board_msg_t *board,
	size_t                       board_count,
	const char                  *filter,
	uint8_t                     *out_buf,
	uint32_t                     out_cap
);

#ifdef __cplusplus
}
#endif

#endif /* CSG_UIKIT_SWARM_PANEL_H */
