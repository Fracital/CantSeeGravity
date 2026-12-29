#ifndef CSG_UIKIT_STATUS_EXPAND_H
#define CSG_UIKIT_STATUS_EXPAND_H

#include "web/csg_uikit.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/*
 * Live Status Expandable Drawer & Running Items Popover Card
 * (parity target: web/ui/chat/live_status_expand.js).
 *
 * Pure static const descriptors and zero-malloc binary VDOM patch emitters
 * matching the opcode format decoded by web/ui/vdom/csg_vdom_applier.js
 * and defined in src/web/csg_vdom.h.
 *
 * Zero heap allocation, zero idle timers, plain ASCII only.
 */

#define CSG_UIKIT_STATUS_EXPAND_ABI_VERSION 1u
#define CSG_STATUS_EXPAND_MAX_STEPS         64u
#define CSG_STATUS_EXPAND_MAX_SUBAGENTS     32u
#define CSG_STATUS_EXPAND_MAX_TASKS         32u
#define CSG_STATUS_EXPAND_PANEL_MAX_H_PX    500u
#define CSG_STATUS_EXPAND_DETAIL_MAX_H_PX   300u
#define CSG_STATUS_EXPAND_POPOVER_MAX_W_PX  320u
#define CSG_STATUS_EXPAND_POPOVER_MAX_H_PX  240u
#define CSG_STATUS_EXPAND_CLOSE_DELAY_MS    180u
#define CSG_STATUS_EXPAND_ANIM_MS           150u

/* Canonical surface ID matching CSG_SURF_ID_STATUS_EXPAND in src/web/csg_uikit.h. */
#define CSG_STATUS_EXPAND_SUGGESTED_SURF_ID 28u

/* Event IDs reserved for status-expand surface (5200..5299 namespace). */
enum {
	CSG_STATUS_EXPAND_EV_TOGGLE_PANEL    = 5200,
	CSG_STATUS_EXPAND_EV_TOGGLE_STEP     = 5201,
	CSG_STATUS_EXPAND_EV_OPEN_FILE       = 5202,
	CSG_STATUS_EXPAND_EV_OPEN_POPOVER    = 5203,
	CSG_STATUS_EXPAND_EV_CLOSE_POPOVER   = 5204,
	CSG_STATUS_EXPAND_EV_OPEN_SUBAGENT   = 5205,
	CSG_STATUS_EXPAND_EV_STOP_SUBAGENT   = 5206,
	CSG_STATUS_EXPAND_EV_STOP_TASK       = 5207
};

/* Exact SVG icon identifiers used by live_status_expand.js. */
typedef enum csg_status_expand_icon_id {
	CSG_STATUS_ICON_DESCRIPTION_FILE = 0,
	CSG_STATUS_ICON_CHEVRON_RIGHT,
	CSG_STATUS_ICON_STOP_CIRCLE,
	CSG_STATUS_ICON_TASK_RUNNING,
	CSG_STATUS_ICON_COUNT
} csg_status_expand_icon_id_t;

/* File-extension short badge mapping (mirrors buildFileExtIconEl). */
typedef struct csg_status_ext_badge {
	const char *ext;
	const char *badge;
	const char *color_hex;
} csg_status_ext_badge_t;

/* Input step descriptor for zero-malloc live drawer emission. */
typedef struct csg_status_expand_step {
	const char *icon;      /* Allowed: terminal|file|edit|search|board|tool */
	const char *label;     /* Formatted human label */
	const char *file_path; /* Optional absolute/file:// path */
	const char *file_base; /* Optional basename shown inside file pill */
	const char *detail;    /* Optional expandable detail output */
	bool        expanded;  /* Initial aria-expanded state */
} csg_status_expand_step_t;

/* Input subagent descriptor for zero-malloc running-items popover emission. */
typedef struct csg_status_subagent {
	const char *id;
	const char *name;
	const char *state; /* running|working|waiting|active */
} csg_status_subagent_t;

/* Input background task descriptor for zero-malloc running-items popover emission. */
typedef struct csg_status_task {
	const char *label;
	bool        has_summary;
	bool        running;
	uint32_t    remaining_sec; /* 0 omits deadline badge */
} csg_status_task_t;

/* Static const VDOM surface descriptors for csg_vdom_mount_surface(). */
const csg_uikit_surface_t *csg_uikit_status_expand_surface(void);
const csg_uikit_surface_t *csg_uikit_status_expand_running_card_surface(void);

/* Verbatim SVG lookup (returns NULL if id is out of range). */
const char *csg_uikit_status_expand_icon_svg(csg_status_expand_icon_id_t id);

/* File-extension badge lookup from basename (returns NULL for generic file icon). */
const csg_status_ext_badge_t *csg_uikit_status_expand_ext_badge(const char *file_base);

/* Allowed step icon validator (matches resolveAllowedStepIconKey). */
const char *csg_status_expand_allowed_icon(const char *raw_icon);

/* Zero-malloc duration formatters matching JS output verbatim. */
size_t csg_status_expand_format_elapsed(uint32_t sec, char *out, size_t out_cap);
size_t csg_status_expand_format_remaining(uint32_t sec, char *out, size_t out_cap);

/* Safe file URI normalizer (preserves file://, blocks non-file schemes). */
size_t csg_status_expand_safe_file_uri(const char *raw_path, char *out, size_t out_cap);

/*
 * Zero-malloc binary VDOM patch emitters compatible with
 * web/ui/vdom/csg_vdom_applier.js applyPatchBuffer().
 * Returns bytes written, or 0 on invalid input or buffer overflow.
 */
uint32_t csg_status_expand_emit_steps(
	const csg_status_expand_step_t *steps,
	size_t                          step_count,
	uint8_t                        *out_buf,
	uint32_t                        out_cap
);

uint32_t csg_status_expand_emit_running_card(
	const csg_status_subagent_t *subagents,
	size_t                       subagent_count,
	const csg_status_task_t     *tasks,
	size_t                       task_count,
	uint8_t                     *out_buf,
	uint32_t                     out_cap
);

#ifdef __cplusplus
}
#endif

#endif /* CSG_UIKIT_STATUS_EXPAND_H */
