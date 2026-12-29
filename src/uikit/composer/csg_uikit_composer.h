#ifndef CSG_UIKIT_COMPOSER_H
#define CSG_UIKIT_COMPOSER_H

#include "snow/csg_snow.h"
#include "ui/csg_theme.h"
#include "web/csg_uikit.h"
#include "web/csg_vdom.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/*
 * Static-const C11 descriptor for the Antigravity Composer surface.
 *
 * Grounded 1:1 in the captured baseline (viewport 1829x983):
 *   - parity/dom/geometry.json (idx 795..881)
 *   - parity/dom/controls.json (idx 74..82)
 *   - parity/dom/live_dom.json (data-testid="holiday-snow-overlay")
 *   - parity/css/custom_properties.json (resolved tokens)
 *   - parity/css/computed_styles.json (composer surface & control styles)
 *   - parity/dom/menus/05_model_picker.json
 *   - parity/dom/menus/diffs/09_composer_plus_menu.json
 *   - parity/dom/menus/diffs/10_execution_mode_menu.json
 *   - parity/dom/menus/diffs/11_workspace_picker.json
 *
 * Zero heap allocation, zero idle timers, static const data only.
 */

/* Node IDs (range 200..259, coordinated with @ui-menus and @web) */
typedef enum csg_composer_node_id {
	CSG_COMPOSER_NODE_DOCK               = 200, /* geom[795] */
	CSG_COMPOSER_NODE_SHELL              = 201, /* geom[796] */
	CSG_COMPOSER_NODE_ROOT               = 202, /* geom[817] .surface-composer */
	CSG_COMPOSER_NODE_SNOW_OVERLAY       = 203, /* geom[818] data-testid=holiday-snow-overlay */
	CSG_COMPOSER_NODE_SNOW_CANVAS        = 204, /* geom[819] snow particle canvas */
	CSG_COMPOSER_NODE_SNOW_DRIFT_ZONE    = 205, /* geom[820] snowdrift rim hit zone */
	CSG_COMPOSER_NODE_SNOW_DISMISS_BTN   = 206, /* geom[821] Hide Seasonal Touches */
	CSG_COMPOSER_NODE_HEADER_GRID        = 207, /* geom[824] top row wrapper */
	CSG_COMPOSER_NODE_HEADER_BAR         = 208, /* geom[827] workspace/env bar */
	CSG_COMPOSER_NODE_HEADER_LEFT        = 209, /* geom[828] */
	CSG_COMPOSER_NODE_WORKSPACE_WRAP     = 210, /* geom[831] */
	CSG_COMPOSER_NODE_WORKSPACE_BTN      = 211, /* geom[832] controls[75] cantseegravity */
	CSG_COMPOSER_NODE_WORKSPACE_LABEL    = 212, /* geom[836] */
	CSG_COMPOSER_NODE_ENV_WRAP           = 213, /* geom[839] */
	CSG_COMPOSER_NODE_ENV_BTN            = 214, /* geom[841] controls[76] Local Checkout */
	CSG_COMPOSER_NODE_ENV_LABEL          = 215, /* geom[844] */
	CSG_COMPOSER_NODE_CARD               = 216, /* geom[847] .surface-composer-card */
	CSG_COMPOSER_NODE_FROST_WRAP         = 217, /* geom[848] */
	CSG_COMPOSER_NODE_FROST_CANVAS       = 218, /* geom[849] inner frost canvas */
	CSG_COMPOSER_NODE_ATTACHMENTS        = 219, /* main.js:7645 chat-composer-attachments */
	CSG_COMPOSER_NODE_INPUT_WRAP         = 220, /* geom[850] */
	CSG_COMPOSER_NODE_INPUT_COMBOBOX     = 221, /* geom[854] controls[77] Message input */
	CSG_COMPOSER_NODE_PLACEHOLDER        = 222, /* geom[855] Ask anything, @ to mention, / for actions */
	CSG_COMPOSER_NODE_FOOTER             = 223, /* geom[856] .agy-composer-footer */
	CSG_COMPOSER_NODE_FOOTER_LEFT        = 224, /* geom[857] */
	CSG_COMPOSER_NODE_PLUS_BTN           = 225, /* geom[858] controls[78] Add Context */
	CSG_COMPOSER_NODE_FILE_INPUT         = 226, /* controls[79] hidden file input */
	CSG_COMPOSER_NODE_MODEL_WRAP         = 227, /* geom[861] */
	CSG_COMPOSER_NODE_MODEL_BTN          = 228, /* geom[865] controls[80] Select model */
	CSG_COMPOSER_NODE_MODEL_LABEL        = 229, /* geom[866] Orchestrator */
	CSG_COMPOSER_NODE_MODEL_SUBLABEL     = 230, /* geom[867] Gemini Neon Medium */
	CSG_COMPOSER_NODE_FOOTER_RIGHT       = 231, /* geom[870] */
	CSG_COMPOSER_NODE_MODE_BTN           = 232, /* geom[871] controls[81] Turbo */
	CSG_COMPOSER_NODE_MODE_LABEL         = 233, /* geom[874] Turbo */
	CSG_COMPOSER_NODE_SEND_WRAP          = 234, /* geom[877] */
	CSG_COMPOSER_NODE_SEND_BTN           = 235, /* geom[879] controls[82] Send message */
	CSG_COMPOSER_NODE_SEASONAL_HAT_BTN   = 236, /* geom[801] controls[71] optional toggle, off by default */
	CSG_COMPOSER_NODE_FOLDER_INPUT       = 237, /* main.js:7640 chat-composer-folder-input */
	CSG_COMPOSER_NODE_MIC_BTN            = 238, /* real composer footer mic button (main.js:3061934 MicIcon) */
	CSG_COMPOSER_NODE_MODEL_ICON         = 239, /* live.css:1489 14x14 inline model family SVG in composer chip */
	CSG_COMPOSER_NODE_ERROR              = 240, /* chat-composer-error */
	CSG_COMPOSER_NODE_QUEUED_CARD        = 241, /* queued-messages-card */
	CSG_COMPOSER_NODE_SNOW_OVERLAY_TID   = 242, /* holiday-snow-overlay */
	CSG_COMPOSER_NODE_SNOW_RIDGE_TID     = 243, /* holiday-snow-ridge-hit */
	CSG_COMPOSER_NODE_SNOW_DISMISS_TID   = 244, /* holiday-frost-dismiss-button */
	CSG_COMPOSER_NODE_PROJECT_TRIG_TID   = 245, /* project-selector-trigger */
	CSG_COMPOSER_NODE_ENV_TRIG_TID       = 246, /* environment-selector-trigger */
	CSG_COMPOSER_NODE_ADD_CTX_TID        = 247, /* add-context-button */
	CSG_COMPOSER_NODE_MODEL_TRIG_TID     = 248, /* model-selector-trigger */
	CSG_COMPOSER_NODE_PERM_TRIG_TID      = 249, /* permissions-selector-trigger */
	CSG_COMPOSER_NODE_VOICE_DOCK         = 250, /* voice-dock */
	CSG_COMPOSER_NODE_VOICE_MUTE         = 251, /* voice-mute-button */
	CSG_COMPOSER_NODE_VOICE_DOCK_MUTE    = 252, /* voice-dock-mute */
	CSG_COMPOSER_NODE_VOICE_SPEED        = 253, /* voice-speed-button */
	CSG_COMPOSER_NODE_SEND_BTN_TID       = 254  /* send-button */
} csg_composer_node_id_t;

/* Event IDs (range 1201..1214, coordinated with @ui-menus) */
typedef enum csg_composer_event_id {
	CSG_COMPOSER_EV_WORKSPACE_TOGGLE   = 1201,
	CSG_COMPOSER_EV_ENVIRONMENT_TOGGLE = 1202,
	CSG_COMPOSER_EV_INPUT_CHANGE       = 1203,
	CSG_COMPOSER_EV_INPUT_KEYDOWN      = 1204,
	CSG_COMPOSER_EV_CONTEXT_TOGGLE     = 1205,
	CSG_COMPOSER_EV_MODEL_TOGGLE       = 1206,
	CSG_COMPOSER_EV_MODE_TOGGLE        = 1207,
	CSG_COMPOSER_EV_SEND_SUBMIT        = 1208,
	CSG_COMPOSER_EV_SNOW_DISMISS       = 1209,
	CSG_COMPOSER_EV_HAT_TOGGLE         = 1210,
	CSG_COMPOSER_EV_ATTACHMENT_REMOVE  = 1211,
	CSG_COMPOSER_EV_ATTACHMENT_PICK    = 1212,
	CSG_COMPOSER_EV_FOLDER_PICK        = 1213,
	CSG_COMPOSER_EV_MIC_TOGGLE         = 1214
} csg_composer_event_id_t;

typedef struct csg_uikit_composer_rect {
	float x;
	float y;
	float w;
	float h;
} csg_uikit_composer_rect_t;

/* Resolved layout metrics from parity/dom/geometry.json (viewport 1829x983) */
typedef struct csg_uikit_composer_layout {
	float                     viewport_w;
	float                     viewport_h;
	csg_uikit_composer_rect_t dock;              /* geom[795] */
	csg_uikit_composer_rect_t surface_composer;  /* geom[817] */
	csg_uikit_composer_rect_t snow_overlay;      /* geom[818] */
	csg_uikit_composer_rect_t snow_canvas;       /* geom[819] */
	csg_uikit_composer_rect_t snow_drift_zone;   /* geom[820] */
	csg_uikit_composer_rect_t snow_dismiss_btn;  /* geom[821] */
	csg_uikit_composer_rect_t header_bar;        /* geom[827] */
	csg_uikit_composer_rect_t workspace_btn;     /* geom[832] */
	csg_uikit_composer_rect_t env_btn;           /* geom[841] */
	csg_uikit_composer_rect_t surface_card;      /* geom[847] */
	csg_uikit_composer_rect_t frost_canvas;      /* geom[849] */
	csg_uikit_composer_rect_t message_input;     /* geom[854] */
	csg_uikit_composer_rect_t placeholder;       /* geom[855] */
	csg_uikit_composer_rect_t footer;            /* geom[856] */
	csg_uikit_composer_rect_t add_context_btn;   /* geom[858] */
	csg_uikit_composer_rect_t model_picker_btn;  /* geom[865] */
	csg_uikit_composer_rect_t mode_picker_btn;   /* geom[871] */
	csg_uikit_composer_rect_t send_btn;          /* geom[879] */
	float                     outer_radius_px;   /* computed_styles[817]: 21px */
	float                     inner_radius_px;   /* calc(21px - 1px): 20px */
	float                     bottom_margin_px;  /* 983 - (833 + 118) = 32px */
} csg_uikit_composer_layout_t;

/* Snow hook binding the real C snow engine (src/snow/csg_snow.c) to the composer */
typedef void (*csg_snow_init_fn)(csg_snow_state_t *, csg_snow_rect_t, float, uint32_t);
typedef void (*csg_snow_resize_fn)(csg_snow_state_t *, csg_snow_rect_t, float);
typedef bool (*csg_snow_step_fn)(csg_snow_state_t *, float);
typedef void (*csg_snow_set_idle_fn)(csg_snow_state_t *, bool);
typedef void (*csg_snow_set_enabled_fn)(csg_snow_state_t *, bool);
typedef uint32_t (*csg_snow_pack_vertices_fn)(const csg_snow_state_t *, float *, uint32_t);

typedef struct csg_uikit_composer_snow_hook {
	csg_theme_id_t            snow_theme;           /* CSG_THEME_SNOW */
	uint8_t                   snow_default_on;      /* 1 (from csg_theme_get(CSG_THEME_SNOW)) */
	uint8_t                   seasonal_hat_default; /* 0 (optional toggle, never hardcoded on) */
	csg_snow_rect_t           composer_rect;        /* {655, 833, 768, 118} */
	csg_snow_rect_t           canvas_rect;          /* {639, 732, 800, 124} */
	csg_snow_rect_t           drift_hit_rect;       /* {671, 825, 736, 8} */
	csg_snow_rect_t           dismiss_btn_rect;     /* {1415, 736, 20, 20} */
	float                     fall_zone_h;          /* 101.0f (833 - 732) */
	uint32_t                  max_flakes;           /* CSG_SNOW_MAX_FLAKES (96) */
	uint32_t                  drift_bins;           /* CSG_SNOW_DRIFT_BINS (64) */
	csg_snow_init_fn          init_fn;
	csg_snow_resize_fn        resize_fn;
	csg_snow_step_fn          step_fn;
	csg_snow_set_idle_fn      set_idle_fn;
	csg_snow_set_enabled_fn   set_enabled_fn;
	csg_snow_pack_vertices_fn pack_vertices_fn;
} csg_uikit_composer_snow_hook_t;

/* Menu references coordinated with @ui-menus */
typedef struct csg_uikit_composer_menu_ref {
	const char               *menu_id;
	const char               *trigger_dom_id;
	uint16_t                  trigger_node_id;
	uint16_t                  trigger_event_id;
	csg_uikit_composer_rect_t trigger_rect;
	csg_uikit_composer_rect_t panel_rect;
	uint16_t                  captured_added_nodes;
	bool                      is_design; /* true only for uncaptured menus (e.g. 12_checkout_picker) */
	const char               *source_artifact;
} csg_uikit_composer_menu_ref_t;

/* Verbatim Local Permissions preset descriptor (parity/dom/menus/diffs/10_execution_mode_menu.json) */
typedef struct csg_uikit_composer_perm_option {
	const char *id;
	const char *testid;
	const char *label;
	const char *description;
	const char *badge;
	bool        is_default;
	bool        has_info_icon;
	const char *icon_id;
} csg_uikit_composer_perm_option_t;

/* Verbatim Add Context (+) menu item descriptor (parity/dom/menus/diffs/09_composer_plus_menu.json) */
typedef struct csg_uikit_composer_plus_item {
	const char *id;
	const char *label;
	const char *badge;
	const char *icon_id;
} csg_uikit_composer_plus_item_t;

typedef struct csg_uikit_composer_desc {
	csg_uikit_surface_t                   surface;
	csg_uikit_composer_layout_t           layout;
	csg_uikit_composer_snow_hook_t        snow;
	const csg_uikit_composer_menu_ref_t  *menus;
	size_t                                menu_count;
} csg_uikit_composer_desc_t;

typedef enum csg_composer_view_kind {
	CSG_COMPOSER_VIEW_HOME             = 0,
	CSG_COMPOSER_VIEW_NEW_CONVERSATION = 1,
	CSG_COMPOSER_VIEW_CONVERSATION     = 2
} csg_composer_view_kind_t;

/* Accessors returning static const descriptors (zero heap allocation) */
const csg_uikit_surface_t              *csg_uikit_composer_surface(void);
const csg_uikit_composer_desc_t        *csg_uikit_composer_descriptor(void);
size_t                                  csg_uikit_composer_perm_option_count(void);
const csg_uikit_composer_perm_option_t *csg_uikit_composer_perm_options(void);
const char                             *csg_uikit_composer_perm_header(void);
size_t                                  csg_uikit_composer_plus_item_count(void);
const csg_uikit_composer_plus_item_t   *csg_uikit_composer_plus_items(void);
const char                             *csg_uikit_composer_plus_header(void);

/* Scope (folder/branch) header visibility: true ONLY on new_conversation with no active conversation */
bool     csg_uikit_composer_show_scope_header(csg_composer_view_kind_t view, bool has_active_conversation);

/* Parity anchor count & lookup (all 212 docs/checklist/feature_parity.json rows for ui-composer) */
size_t      csg_uikit_composer_parity_anchor_count(void);
const char *csg_uikit_composer_parity_anchor_testid(size_t index);
const char *csg_uikit_composer_parity_anchor_row_id(size_t index);

/* Real C snow engine helpers bound to the composer surface */
void     csg_uikit_composer_snow_bind(csg_snow_state_t *snow, csg_theme_id_t theme, uint32_t seed);
void     csg_uikit_composer_snow_set_theme(csg_snow_state_t *snow, csg_theme_id_t theme);
void     csg_uikit_composer_snow_set_hat(csg_snow_state_t *snow, bool enabled);
uint32_t csg_uikit_composer_snow_pack(const csg_snow_state_t *snow, float *out_xyra, uint32_t max_flakes);

#ifdef __cplusplus
}
#endif

#endif /* CSG_UIKIT_COMPOSER_H */
