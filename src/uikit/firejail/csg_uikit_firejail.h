#ifndef CSG_UIKIT_FIREJAIL_H
#define CSG_UIKIT_FIREJAIL_H

#include "web/csg_uikit.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/*
 * Static-memory C11 UIKit descriptor for the Firejail Manager surface.
 * Mirrors the 4-card vertical flow in web/ui/firejail/firejail_layer.js:
 *   1. Execution Mode (Active Target + Target Layer 4-mode group)
 *   2. Sandboxes (count pill + New Sandbox + sandbox rows / empty state)
 *   3. Sandbox Configuration (3 text fields, 5 role="switch" flags,
 *      proxychains textarea, Remote SSH Target grid, Save/Stop/Delete)
 *   4. Command Preview (run/join/shutdown group, command input, copy, <pre>)
 *
 * Uses verbatim Material Symbols weight-300 icon paths (computer, shield_auto,
 * shield_lock, shield_turbo) matching src/uikit/icons/csg_verbatim_icons.c.
 * Zero heap allocation, zero idle timers, strict C11.
 */

#define CSG_FIREJAIL_EVENT_BASE           3200u
#define CSG_FIREJAIL_EVENT_MAX            3299u
#define CSG_FIREJAIL_MODE_COUNT           4u
#define CSG_FIREJAIL_SWITCH_COUNT         5u
#define CSG_FIREJAIL_ICON_COUNT           4u
#define CSG_FIREJAIL_PREVIEW_ACTION_COUNT 3u

typedef enum csg_firejail_target_mode {
	CSG_FJ_UI_MODE_HOST            = 0,
	CSG_FJ_UI_MODE_REMOTE          = 1,
	CSG_FJ_UI_MODE_FIREJAIL_HOST   = 2,
	CSG_FJ_UI_MODE_FIREJAIL_REMOTE = 3
} csg_firejail_target_mode_t;

typedef enum csg_firejail_uikit_node_id {
	CSG_FJ_NODE_PANEL              = 3200,

	/* Card 1: Execution Mode */
	CSG_FJ_NODE_MODE_SECTION       = 3201,
	CSG_FJ_NODE_MODE_HEAD          = 3202,
	CSG_FJ_NODE_MODE_TITLE_ROW     = 3203,
	CSG_FJ_NODE_MODE_TITLE         = 3204,
	CSG_FJ_NODE_MODE_SOURCE_PILL   = 3205,
	CSG_FJ_NODE_MODE_ACTIONS       = 3206,
	CSG_FJ_NODE_REFRESH_BTN        = 3207,
	CSG_FJ_NODE_IMPORT_BTN         = 3208,
	CSG_FJ_NODE_EXPORT_BTN         = 3209,
	CSG_FJ_NODE_MODE_CARD          = 3210,
	CSG_FJ_NODE_ACTIVE_ROW         = 3211,
	CSG_FJ_NODE_ACTIVE_INFO        = 3212,
	CSG_FJ_NODE_ACTIVE_TITLE       = 3213,
	CSG_FJ_NODE_ACTIVE_DESC        = 3214,
	CSG_FJ_NODE_ACTIVE_BADGE       = 3215,
	CSG_FJ_NODE_LAYER_ROW          = 3216,
	CSG_FJ_NODE_LAYER_INFO         = 3217,
	CSG_FJ_NODE_LAYER_TITLE        = 3218,
	CSG_FJ_NODE_LAYER_DESC         = 3219,
	CSG_FJ_NODE_MODE_GROUP         = 3220,
	CSG_FJ_NODE_MODE_HOST          = 3221,
	CSG_FJ_NODE_MODE_REMOTE        = 3222,
	CSG_FJ_NODE_MODE_FJ_HOST       = 3223,
	CSG_FJ_NODE_MODE_FJ_REMOTE     = 3224,

	/* Card 2: Sandboxes */
	CSG_FJ_NODE_LIST_SECTION       = 3225,
	CSG_FJ_NODE_LIST_HEAD          = 3226,
	CSG_FJ_NODE_LIST_TITLE_ROW     = 3227,
	CSG_FJ_NODE_LIST_TITLE         = 3228,
	CSG_FJ_NODE_LIST_COUNT_PILL    = 3229,
	CSG_FJ_NODE_NEW_BTN            = 3230,
	CSG_FJ_NODE_LIST_CARD          = 3231,
	CSG_FJ_NODE_LIST_EMPTY_ROW     = 3232,
	CSG_FJ_NODE_LIST_EMPTY_TEXT    = 3233,

	/* Card 3: Sandbox Configuration */
	CSG_FJ_NODE_CFG_SECTION        = 3234,
	CSG_FJ_NODE_CFG_HEAD           = 3235,
	CSG_FJ_NODE_CFG_TITLE          = 3236,
	CSG_FJ_NODE_CFG_STATUS         = 3237,
	CSG_FJ_NODE_CFG_FORM           = 3238,
	CSG_FJ_NODE_NAME_ROW           = 3239,
	CSG_FJ_NODE_NAME_LABEL         = 3240,
	CSG_FJ_NODE_NAME_INPUT         = 3241,
	CSG_FJ_NODE_PRIVDIR_ROW        = 3242,
	CSG_FJ_NODE_PRIVDIR_LABEL      = 3243,
	CSG_FJ_NODE_PRIVDIR_INPUT      = 3244,
	CSG_FJ_NODE_PROFILE_ROW        = 3245,
	CSG_FJ_NODE_PROFILE_LABEL      = 3246,
	CSG_FJ_NODE_PROFILE_HINT       = 3247,
	CSG_FJ_NODE_PROFILE_INPUT      = 3248,

	/* 5 role="switch" boolean flag rows */
	CSG_FJ_NODE_SW_NETNONE_ROW     = 3249,
	CSG_FJ_NODE_SW_NETNONE_INFO    = 3250,
	CSG_FJ_NODE_SW_NETNONE_TITLE   = 3251,
	CSG_FJ_NODE_SW_NETNONE_DESC    = 3252,
	CSG_FJ_NODE_SW_NETNONE_BTN     = 3253,

	CSG_FJ_NODE_SW_NOROOT_ROW      = 3254,
	CSG_FJ_NODE_SW_NOROOT_INFO     = 3255,
	CSG_FJ_NODE_SW_NOROOT_TITLE    = 3256,
	CSG_FJ_NODE_SW_NOROOT_DESC     = 3257,
	CSG_FJ_NODE_SW_NOROOT_BTN      = 3258,

	CSG_FJ_NODE_SW_CAPSDROP_ROW    = 3259,
	CSG_FJ_NODE_SW_CAPSDROP_INFO   = 3260,
	CSG_FJ_NODE_SW_CAPSDROP_TITLE  = 3261,
	CSG_FJ_NODE_SW_CAPSDROP_DESC   = 3262,
	CSG_FJ_NODE_SW_CAPSDROP_BTN    = 3263,

	CSG_FJ_NODE_SW_SECCOMP_ROW     = 3264,
	CSG_FJ_NODE_SW_SECCOMP_INFO    = 3265,
	CSG_FJ_NODE_SW_SECCOMP_TITLE   = 3266,
	CSG_FJ_NODE_SW_SECCOMP_DESC    = 3267,
	CSG_FJ_NODE_SW_SECCOMP_BTN     = 3268,

	CSG_FJ_NODE_SW_PROXY_ROW       = 3269,
	CSG_FJ_NODE_SW_PROXY_INFO      = 3270,
	CSG_FJ_NODE_SW_PROXY_TITLE     = 3271,
	CSG_FJ_NODE_SW_PROXY_DESC      = 3272,
	CSG_FJ_NODE_SW_PROXY_BTN       = 3273,

	/* Proxychains list + Remote SSH target + Form actions */
	CSG_FJ_NODE_PROXY_TEXT_ROW     = 3274,
	CSG_FJ_NODE_PROXY_TEXT_LABEL   = 3275,
	CSG_FJ_NODE_PROXY_TEXT_HINT    = 3276,
	CSG_FJ_NODE_PROXY_TEXTAREA     = 3277,
	CSG_FJ_NODE_REMOTE_ROW         = 3278,
	CSG_FJ_NODE_REMOTE_TITLE       = 3279,
	CSG_FJ_NODE_REMOTE_HINT        = 3280,
	CSG_FJ_NODE_REMOTE_GRID        = 3281,
	CSG_FJ_NODE_REMOTE_HOST_INPUT  = 3282,
	CSG_FJ_NODE_REMOTE_USER_INPUT  = 3283,
	CSG_FJ_NODE_REMOTE_PORT_INPUT  = 3284,
	CSG_FJ_NODE_FORM_ACTIONS_ROW   = 3285,
	CSG_FJ_NODE_SAVE_BTN           = 3286,
	CSG_FJ_NODE_STOP_FORM_BTN      = 3287,
	CSG_FJ_NODE_DELETE_BTN         = 3288,

	/* Card 4: Command Preview */
	CSG_FJ_NODE_PREV_SECTION       = 3289,
	CSG_FJ_NODE_PREV_HEAD          = 3290,
	CSG_FJ_NODE_PREV_TITLE         = 3291,
	CSG_FJ_NODE_PREV_ACTION_GROUP  = 3292,
	CSG_FJ_NODE_PREV_ACT_RUN       = 3293,
	CSG_FJ_NODE_PREV_ACT_JOIN      = 3294,
	CSG_FJ_NODE_PREV_ACT_SHUTDOWN  = 3295,
	CSG_FJ_NODE_PREV_CARD          = 3296,
	CSG_FJ_NODE_PREV_CMD_ROW       = 3297,
	CSG_FJ_NODE_PREV_CMD_INPUT     = 3298,
	CSG_FJ_NODE_PREV_COPY_BTN      = 3299,
	CSG_FJ_NODE_PREV_BODY_ROW      = 3300,
	CSG_FJ_NODE_PREV_PRE           = 3301
} csg_firejail_uikit_node_id_t;

typedef enum csg_firejail_uikit_event_id {
	CSG_FJ_EV_REFRESH          = 3200,
	CSG_FJ_EV_OPEN_IMPORT      = 3201,
	CSG_FJ_EV_OPEN_EXPORT      = 3202,
	CSG_FJ_EV_MODE_HOST        = 3203,
	CSG_FJ_EV_MODE_REMOTE      = 3204,
	CSG_FJ_EV_MODE_FJ_HOST     = 3205,
	CSG_FJ_EV_MODE_FJ_REMOTE   = 3206,
	CSG_FJ_EV_NEW_SANDBOX      = 3207,
	CSG_FJ_EV_TOGGLE_NETNONE   = 3208,
	CSG_FJ_EV_TOGGLE_NOROOT    = 3209,
	CSG_FJ_EV_TOGGLE_CAPSDROP  = 3210,
	CSG_FJ_EV_TOGGLE_SECCOMP   = 3211,
	CSG_FJ_EV_TOGGLE_PROXY     = 3212,
	CSG_FJ_EV_SAVE_PROFILE     = 3213,
	CSG_FJ_EV_STOP_SANDBOX     = 3214,
	CSG_FJ_EV_DELETE_PROFILE   = 3215,
	CSG_FJ_EV_PREVIEW_RUN      = 3216,
	CSG_FJ_EV_PREVIEW_JOIN     = 3217,
	CSG_FJ_EV_PREVIEW_SHUTDOWN = 3218,
	CSG_FJ_EV_COPY_PREVIEW     = 3219
} csg_firejail_uikit_event_id_t;

typedef struct csg_firejail_icon_desc {
	const char *name;
	const char *view_box;
	const char *path_d;
	uint16_t    width;
	uint16_t    height;
} csg_firejail_icon_desc_t;

typedef struct csg_firejail_mode_desc {
	csg_firejail_target_mode_t mode;
	const char                *id_str;
	const char                *label;
	const char                *icon_name;
	uint16_t                   event_id;
} csg_firejail_mode_desc_t;

typedef struct csg_firejail_switch_desc {
	const char *field;
	const char *title;
	const char *description;
	const char *test_id;
	bool        default_on;
	uint16_t    event_id;
} csg_firejail_switch_desc_t;

typedef struct csg_firejail_preview_action_desc {
	const char *action;
	uint16_t    event_id;
} csg_firejail_preview_action_desc_t;

const csg_uikit_surface_t                *csg_uikit_firejail_surface(void);
const csg_firejail_mode_desc_t           *csg_uikit_firejail_modes(size_t *out_count);
const csg_firejail_switch_desc_t         *csg_uikit_firejail_switches(size_t *out_count);
const csg_firejail_icon_desc_t           *csg_uikit_firejail_icons(size_t *out_count);
const csg_firejail_icon_desc_t           *csg_uikit_firejail_find_icon(const char *name);
const csg_firejail_preview_action_desc_t *csg_uikit_firejail_preview_actions(size_t *out_count);

/*
 * Zero-malloc orthogonal target label/authority formatter mirroring
 * formatExecutionTargetLabel() in web/ui/firejail/firejail_layer.js.
 */
bool csg_uikit_firejail_format_target_label(
	csg_firejail_target_mode_t mode,
	const char                *jail,
	const char                *remote_host,
	char                      *out_label,
	size_t                     label_cap,
	char                      *out_authority,
	size_t                     authority_cap
);

#ifdef __cplusplus
}
#endif

#endif /* CSG_UIKIT_FIREJAIL_H */
