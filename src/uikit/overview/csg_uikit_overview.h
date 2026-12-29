#ifndef CSG_UIKIT_OVERVIEW_H
#define CSG_UIKIT_OVERVIEW_H

#include "web/csg_uikit.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/*
 * Static-memory, zero-malloc C11 UIKit descriptor and binary VDOM patch
 * emitter for the floating Overview + Subagents + Background Tasks + Goals +
 * Artifacts + Plugins panel (web/ui/terminal/overview_panel.js).
 *
 * Surface ID: 35 (CSG_SURF_ID_OVERVIEW in src/web/csg_uikit.h).
 * Non-overlapping event ID range: 5200..5299 (adjacent to terminal 5001..5016
 * and aux 5100..5199).
 *
 * Zero heap allocation (no malloc/calloc/realloc/free). Zero idle timers.
 * Plain ASCII only.
 */

#define CSG_OVERVIEW_SUGGESTED_SURFACE_ID 35u
#define CSG_OVERVIEW_EVENT_BASE           5200u
#define CSG_OVERVIEW_EVENT_MAX            5299u

#define CSG_OVERVIEW_TESTID_COUNT         15u
#define CSG_OVERVIEW_SECTION_COUNT        8u
#define CSG_OVERVIEW_DEFAULT_PLUGIN_COUNT 4u
#define CSG_OVERVIEW_ICON_COUNT           11u

#define CSG_OVERVIEW_MAX_SUBAGENTS        16u
#define CSG_OVERVIEW_MAX_TASKS            12u
#define CSG_OVERVIEW_MAX_GOALS            12u
#define CSG_OVERVIEW_MAX_ARTIFACTS        16u
#define CSG_OVERVIEW_MAX_PLUGINS          12u

#define CSG_OVERVIEW_ID_MAX               64u
#define CSG_OVERVIEW_TITLE_MAX            128u
#define CSG_OVERVIEW_STATE_MAX            24u
#define CSG_OVERVIEW_URI_MAX              256u
#define CSG_OVERVIEW_KIND_MAX             24u
#define CSG_OVERVIEW_CRON_MAX             32u

/* Real Gemini palette stops used by shared UI tokens */
#define CSG_OVERVIEW_GEMINI_STOP_1        "#b668a4"
#define CSG_OVERVIEW_GEMINI_STOP_2        "#994b75"
#define CSG_OVERVIEW_GEMINI_STOP_3        "#caaa6f"
#define CSG_OVERVIEW_GEMINI_STOP_4        "#4cbd9f"
#define CSG_OVERVIEW_GEMINI_STOP_5        "#3990f9"
#define CSG_OVERVIEW_GEMINI_STOP_6        "#3884f4"

typedef enum csg_overview_icon_id {
	CSG_OV_ICON_MORE          = 0,
	CSG_OV_ICON_USAGE_REFRESH = 1,
	CSG_OV_ICON_REVIEW        = 2,
	CSG_OV_ICON_FILES         = 3,
	CSG_OV_ICON_TERMINAL      = 4,
	CSG_OV_ICON_PLUGINS       = 5,
	CSG_OV_ICON_CHEVRON_RIGHT = 6,
	CSG_OV_ICON_CHECK_SM      = 7,
	CSG_OV_ICON_GOAL_RING     = 8,
	CSG_OV_ICON_DESCRIPTION   = 9,
	CSG_OV_ICON_STOP          = 10
} csg_overview_icon_id_t;

typedef enum csg_overview_node_id {
	CSG_OV_NODE_HOST              = 5200,
	CSG_OV_NODE_SENTINEL_WRAP     = 5201,
	CSG_OV_NODE_SENTINEL          = 5202,
	CSG_OV_NODE_GUTTER            = 5203,
	CSG_OV_NODE_PANEL             = 5204,
	CSG_OV_NODE_HEADER_WRAP       = 5205,
	CSG_OV_NODE_HEADER_ROW        = 5206,
	CSG_OV_NODE_HEADER_TITLE      = 5207,
	CSG_OV_NODE_HEADER_ACTIONS    = 5208,
	CSG_OV_NODE_CUSTOMIZE_TRIGGER = 5209,

	/* Embedded usage collapse */
	CSG_OV_NODE_USAGE_SECTION     = 5210,
	CSG_OV_NODE_USAGE_COLLAPSE    = 5211,
	CSG_OV_NODE_USAGE_INNER       = 5212,
	CSG_OV_NODE_USAGE_HEAD        = 5213,
	CSG_OV_NODE_USAGE_TITLE       = 5214,
	CSG_OV_NODE_USAGE_REFRESH     = 5215,
	CSG_OV_NODE_USAGE_HOST        = 5216,
	CSG_OV_NODE_USAGE_LOADING     = 5217,

	/* Scrollable body and nav rows */
	CSG_OV_NODE_SCROLL_BODY       = 5218,
	CSG_OV_NODE_NAV_GROUP         = 5219,
	CSG_OV_NODE_ROW_REVIEW        = 5220,
	CSG_OV_NODE_ROW_REVIEW_LABEL  = 5221,
	CSG_OV_NODE_ROW_REVIEW_DETAIL = 5222,
	CSG_OV_NODE_ROW_REVIEW_STATS  = 5223,
	CSG_OV_NODE_ROW_FILES         = 5224,
	CSG_OV_NODE_ROW_FILES_LABEL   = 5225,
	CSG_OV_NODE_ROW_TERM          = 5226,
	CSG_OV_NODE_ROW_TERM_LABEL    = 5227,
	CSG_OV_NODE_ROW_PLUGINS       = 5228,
	CSG_OV_NODE_ROW_PLUGINS_LABEL = 5229,
	CSG_OV_NODE_ROW_PLUGINS_CHEV  = 5230,

	/* Subagents section */
	CSG_OV_NODE_SUB_SECTION       = 5231,
	CSG_OV_NODE_SUB_TOGGLE        = 5232,
	CSG_OV_NODE_SUB_LABEL         = 5233,
	CSG_OV_NODE_SUB_COUNT         = 5234,
	CSG_OV_NODE_SUB_COLLAPSE      = 5235,
	CSG_OV_NODE_SUB_COLLAPSE_IN   = 5236,
	CSG_OV_NODE_SUB_LIST          = 5237,
	CSG_OV_NODE_SUB_EMPTY         = 5238,

	/* Background Tasks section */
	CSG_OV_NODE_TASK_SECTION      = 5239,
	CSG_OV_NODE_TASK_TOGGLE       = 5240,
	CSG_OV_NODE_TASK_LABEL        = 5241,
	CSG_OV_NODE_TASK_COUNT        = 5242,
	CSG_OV_NODE_TASK_COLLAPSE     = 5243,
	CSG_OV_NODE_TASK_COLLAPSE_IN  = 5244,
	CSG_OV_NODE_TASK_LIST         = 5245,

	/* Goals section */
	CSG_OV_NODE_GOAL_SECTION      = 5246,
	CSG_OV_NODE_GOAL_TOGGLE       = 5247,
	CSG_OV_NODE_GOAL_LABEL        = 5248,
	CSG_OV_NODE_GOAL_COUNT        = 5249,
	CSG_OV_NODE_GOAL_COLLAPSE     = 5250,
	CSG_OV_NODE_GOAL_COLLAPSE_IN  = 5251,
	CSG_OV_NODE_GOAL_BODY         = 5252,
	CSG_OV_NODE_GOAL_LIST         = 5253,

	/* Artifacts section */
	CSG_OV_NODE_ART_SECTION       = 5254,
	CSG_OV_NODE_ART_TOGGLE        = 5255,
	CSG_OV_NODE_ART_LABEL         = 5256,
	CSG_OV_NODE_ART_COUNT         = 5257,
	CSG_OV_NODE_ART_COLLAPSE      = 5258,
	CSG_OV_NODE_ART_COLLAPSE_IN   = 5259,
	CSG_OV_NODE_ART_LIST          = 5260,

	/* Popovers (rendered conditionally by patch emitter) */
	CSG_OV_NODE_CUSTOMIZE_MENU    = 5261,
	CSG_OV_NODE_PLUGINS_MENU      = 5262,
	CSG_OV_NODE_PLUGINS_SEP       = 5263,
	CSG_OV_NODE_PLUGINS_MANAGE    = 5264
} csg_overview_node_id_t;

typedef enum csg_overview_event_id {
	CSG_OV_EV_CUSTOMIZE_TOGGLE  = 5200,
	CSG_OV_EV_SECTION_TOGGLE    = 5201,
	CSG_OV_EV_USAGE_TOGGLE      = 5202,
	CSG_OV_EV_USAGE_REFRESH     = 5203,
	CSG_OV_EV_NAV_REVIEW        = 5204,
	CSG_OV_EV_NAV_FILES         = 5205,
	CSG_OV_EV_NAV_TERMINAL      = 5206,
	CSG_OV_EV_NAV_PLUGINS       = 5207,
	CSG_OV_EV_PLUGIN_SELECT     = 5208,
	CSG_OV_EV_PLUGINS_MANAGE    = 5209,
	CSG_OV_EV_SUB_TOGGLE        = 5210,
	CSG_OV_EV_SUB_SEE_ALL       = 5211,
	CSG_OV_EV_SUB_INSPECT       = 5212,
	CSG_OV_EV_SUB_STOP          = 5213,
	CSG_OV_EV_TASK_TOGGLE       = 5214,
	CSG_OV_EV_TASK_SEE_ALL      = 5215,
	CSG_OV_EV_TASK_CLICK        = 5216,
	CSG_OV_EV_TASK_CANCEL       = 5217,
	CSG_OV_EV_GOAL_TOGGLE       = 5218,
	CSG_OV_EV_GOAL_SEE_ALL      = 5219,
	CSG_OV_EV_GOAL_CLICK        = 5220,
	CSG_OV_EV_ART_TOGGLE        = 5221,
	CSG_OV_EV_ART_SEE_ALL       = 5222,
	CSG_OV_EV_ART_CLICK         = 5223
} csg_overview_event_id_t;

typedef struct csg_overview_icon_desc {
	csg_overview_icon_id_t id;
	const char            *name;
	uint16_t               width;
	uint16_t               height;
	const char            *svg_markup;
} csg_overview_icon_desc_t;

typedef struct csg_overview_section_desc {
	const char *key;
	const char *label;
} csg_overview_section_desc_t;

typedef struct csg_overview_default_plugin_desc {
	const char *id;
	const char *title;
	const char *aux_kind;
} csg_overview_default_plugin_desc_t;

typedef struct csg_overview_section_prefs {
	bool review;
	bool files;
	bool terminal;
	bool plugins;
	bool subagents;
	bool background_tasks;
	bool goals;
	bool artifacts;
} csg_overview_section_prefs_t;

typedef struct csg_overview_collapse_prefs {
	bool subagents;
	bool background_tasks;
	bool goals;
	bool artifacts;
} csg_overview_collapse_prefs_t;

typedef struct csg_overview_review {
	bool     present;
	uint32_t additions;
	uint32_t deletions;
} csg_overview_review_t;

typedef struct csg_overview_subagent {
	char id[CSG_OVERVIEW_ID_MAX];
	char title[CSG_OVERVIEW_TITLE_MAX];
	char state[CSG_OVERVIEW_STATE_MAX];
	bool running;
} csg_overview_subagent_t;

typedef struct csg_overview_task {
	char     id[CSG_OVERVIEW_ID_MAX];
	char     label[CSG_OVERVIEW_TITLE_MAX];
	char     kind[CSG_OVERVIEW_KIND_MAX];
	char     status[CSG_OVERVIEW_STATE_MAX];
	char     cron_label[CSG_OVERVIEW_CRON_MAX];
	uint32_t remaining_sec;
	bool     has_remaining_sec;
	bool     running;
} csg_overview_task_t;

typedef struct csg_overview_goal {
	char id[CSG_OVERVIEW_ID_MAX];
	char text[CSG_OVERVIEW_TITLE_MAX];
	bool active;
} csg_overview_goal_t;

typedef struct csg_overview_artifact {
	char id[CSG_OVERVIEW_ID_MAX];
	char title[CSG_OVERVIEW_TITLE_MAX];
	char uri[CSG_OVERVIEW_URI_MAX];
} csg_overview_artifact_t;

typedef struct csg_overview_plugin {
	char id[CSG_OVERVIEW_ID_MAX];
	char title[CSG_OVERVIEW_TITLE_MAX];
	char aux_kind[CSG_OVERVIEW_KIND_MAX];
} csg_overview_plugin_t;

typedef struct csg_overview_state {
	bool                          open;
	bool                          usage_open;
	bool                          customize_open;
	bool                          plugins_open;
	csg_overview_section_prefs_t  visible_sections;
	csg_overview_collapse_prefs_t expanded;
	bool                          show_all_subagents;
	bool                          show_all_tasks;
	bool                          show_all_goals;
	bool                          show_all_artifacts;

	csg_overview_review_t         review;
	char                          review_detail[CSG_OVERVIEW_TITLE_MAX];

	csg_overview_subagent_t       subagents[CSG_OVERVIEW_MAX_SUBAGENTS];
	size_t                        subagent_count;
	size_t                        subagents_total;
	size_t                        running_subagents_count;
	size_t                        waiting_subagents_count;

	csg_overview_task_t           tasks[CSG_OVERVIEW_MAX_TASKS];
	size_t                        task_count;
	size_t                        tasks_total;
	size_t                        running_tasks_count;

	csg_overview_goal_t           goals[CSG_OVERVIEW_MAX_GOALS];
	size_t                        goal_count;
	size_t                        goals_total;
	size_t                        active_goals_count;

	csg_overview_artifact_t       artifacts[CSG_OVERVIEW_MAX_ARTIFACTS];
	size_t                        artifact_count;
	size_t                        artifacts_total;

	csg_overview_plugin_t         plugins[CSG_OVERVIEW_MAX_PLUGINS];
	size_t                        plugin_count;
} csg_overview_state_t;

/* Static-const descriptor accessors (zero heap allocation) */
const csg_uikit_surface_t                *csg_uikit_overview_surface(void);
const csg_uikit_node_t                   *csg_uikit_overview_find_node(uint16_t id);
const char                               *csg_uikit_overview_find_token(const char *css_var);
const csg_uikit_event_binding_t          *csg_uikit_overview_find_event(uint16_t event_id);
const csg_overview_icon_desc_t           *csg_uikit_overview_icon_by_id(csg_overview_icon_id_t id);
const csg_overview_section_desc_t        *csg_uikit_overview_sections(size_t *out_count);
const csg_overview_default_plugin_desc_t *csg_uikit_overview_default_plugins(size_t *out_count);
const char                               *csg_uikit_overview_testid(size_t index);
size_t                                    csg_uikit_overview_testid_count(void);

/* State helpers (zero heap allocation) */
void   csg_overview_state_init(csg_overview_state_t *st);
bool   csg_overview_is_safe_artifact_path(const char *path);
size_t csg_overview_format_status_summary(const csg_overview_state_t *st,
                                          char *out, size_t out_cap);

/*
 * Emit a complete CSG_PATCH_* binary VDOM patch stream representing `st`
 * into `out_buf` (compatible with web/ui/vdom/csg_vdom_applier.js).
 * Returns emitted byte length, or 0 on invalid arguments or buffer overflow.
 */
uint32_t csg_overview_emit_patch(const csg_overview_state_t *st,
                                 uint8_t *out_buf, uint32_t out_cap);

#ifdef __cplusplus
}
#endif

#endif /* CSG_UIKIT_OVERVIEW_H */
