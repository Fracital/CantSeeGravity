#ifndef CSG_UIKIT_MODELPOP_H
#define CSG_UIKIT_MODELPOP_H

#include "adapter/csg_tool_adapter.h"
#include "providers/csg_provider.h"
#include "web/csg_uikit.h"
#include "web/csg_vdom.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/*
 * Model Picker, Execution Modes, Reasoning Effort & Custom API Auto-Detect Popup.
 *
 * Ground truth sources:
 *   - parity/dom/menus/05_model_picker.json
 *   - parity/dom/menus/diffs/10_execution_mode_menu.json
 *   - parity/dom/geometry.json (viewport 1829x983, controls[80..81], geom[856..875])
 *   - parity/css/computed_styles.json & parity/css/stylesheets/live.css
 *   - parity/reverse/bundles/main.js (ModelProvider enum, model-selector-* anchors)
 *   - src/adapter/csg_tool_adapter.h & src/providers/csg_provider_table.c (@oauth)
 *
 * Contract:
 *   - Zero heap allocation, zero idle timers, static const descriptors only.
 *   - Consumed directly by csg_vdom_mount_surface() in src/web/csg_vdom.c.
 */

#define CSG_UIKIT_MODELPOP_ABI_VERSION 1u
#define CSG_MODELPOP_Z_INDEX           2147482000
#define CSG_MODELPOP_MAX_DETECTED      CSG_IMPORT_MAX_MODELS
#define CSG_MODELPOP_ICON_BOX_PX       14.0f
#define CSG_MODELPOP_ICON_GAP_PX       6.0f
#define CSG_MODELPOP_EFFORT_GAP_PX     4.0f
#define CSG_MODELPOP_HOVER_OPEN_MS     75u
#define CSG_MODELPOP_HOVER_CLOSE_MS    180u
#define CSG_MODELPOP_PUTER_MODEL_COUNT 5u

/* Sampled Gemini brand gradient stops (never muddy 4-color rainbow) */
#define CSG_MODELPOP_GEMINI_STOP_1     "#b668a4"
#define CSG_MODELPOP_GEMINI_STOP_2     "#994b75"
#define CSG_MODELPOP_GEMINI_STOP_3     "#caaa6f"
#define CSG_MODELPOP_GEMINI_STOP_4     "#4cbd9f"
#define CSG_MODELPOP_GEMINI_STOP_5     "#3990f9"
#define CSG_MODELPOP_GEMINI_STOP_6     "#3884f4"

/* Event mask bits aligned with (1u << csg_dom_event_type_t) in csg_vdom.h */
#define CSG_MODELPOP_EV_CLICK   ((uint8_t)(1u << CSG_EV_CLICK))   /* 0x02 */
#define CSG_MODELPOP_EV_INPUT   ((uint8_t)(1u << CSG_EV_INPUT))   /* 0x04 */
#define CSG_MODELPOP_EV_SUBMIT  ((uint8_t)(1u << CSG_EV_SUBMIT))  /* 0x08 */
#define CSG_MODELPOP_EV_KEYDOWN ((uint8_t)(1u << CSG_EV_KEYDOWN)) /* 0x10 */
#define CSG_MODELPOP_EV_HOVER   ((uint8_t)0x20u)
#define CSG_MODELPOP_EV_OPEN    ((uint8_t)0x40u)

/*
 * Model families enumerated from parity/reverse/bundles/main.js (J.ModelProvider)
 * plus active provider families in src/providers/csg_provider_table.c and
 * custom API model detection.
 */
typedef enum csg_model_family_id {
	CSG_FAMILY_UNSPECIFIED = 0,
	CSG_FAMILY_ANTIGRAVITY, /* main.js ModelProvider.ANTIGRAVITY (captured csg-icon-72) */
	CSG_FAMILY_GOOGLE,      /* main.js ModelProvider.GOOGLE (Gemini) */
	CSG_FAMILY_ANTHROPIC,   /* main.js ModelProvider.ANTHROPIC (Claude) */
	CSG_FAMILY_OPENAI,      /* main.js ModelProvider.OPENAI (GPT) */
	CSG_FAMILY_DEEPSEEK,    /* main.js ModelProvider.DEEPSEEK */
	CSG_FAMILY_GLM,         /* main.js ModelProvider.GLM */
	CSG_FAMILY_KIMI,        /* main.js ModelProvider.KIMI */
	CSG_FAMILY_XAI,         /* main.js ModelProvider.XAI (Grok) */
	CSG_FAMILY_MINIMAX,     /* provider table CSG_PROVIDER_MINIMAX_CODE */
	CSG_FAMILY_OPENCODE,    /* provider table CSG_PROVIDER_OPENCODE */
	CSG_FAMILY_FREEBUFF,    /* provider table CSG_PROVIDER_FREEBUFF */
	CSG_FAMILY_QWEN,        /* custom API family */
	CSG_FAMILY_MISTRAL,     /* custom API family */
	CSG_FAMILY_LLAMA,       /* custom API family */
	CSG_FAMILY_PUTER,       /* Puter free-in-browser provider */
	CSG_FAMILY_COUNT
} csg_model_family_id_t;

typedef enum csg_model_icon_status {
	CSG_MODEL_ICON_PARITY = 0, /* Mapped to a captured sprite id csg-icon-00..87 */
	CSG_MODEL_ICON_DESIGN = 1  /* No captured SVG in sprite; marked DESIGN explicitly */
} csg_model_icon_status_t;

typedef enum csg_reasoning_effort {
	CSG_EFFORT_LOW = 0,
	CSG_EFFORT_MEDIUM,
	CSG_EFFORT_HIGH,
	CSG_EFFORT_MAX,
	CSG_EFFORT_COUNT
} csg_reasoning_effort_t;

typedef enum csg_exec_mode_id {
	CSG_EXEC_MODE_REQUEST_REVIEW = 0,
	CSG_EXEC_MODE_AUTO,
	CSG_EXEC_MODE_TURBO,
	CSG_EXEC_MODE_COUNT
} csg_exec_mode_id_t;

typedef struct csg_model_family_icon {
	csg_model_family_id_t   family_id;
	const char             *slug;
	const char             *display_name;
	const char             *sprite_icon_id; /* "csg-icon-72" for PARITY, NULL for DESIGN */
	csg_model_icon_status_t status;
	const char             *view_box;       /* Verbatim SVG viewBox from main.js */
	const char             *svg_path;       /* Verbatim SVG path d from main.js (never text fallback) */
	const char             *accent_hex;
	const char             *source_note;
} csg_model_family_icon_t;

typedef struct csg_modelpop_builtin_model {
	const char            *id;
	const char            *display_name;
	const char            *effort_label;
	const char            *badge;
	csg_model_family_id_t  family_id;
	csg_provider_id_t      provider_id;
	const char            *icon_id;
	bool                   is_orchestrator;
	bool                   has_effort_submenu;
	bool                   default_selected;
	float                  x;
	float                  y;
	float                  w;
	float                  h;
	uint16_t               node_id;
	uint16_t               event_id;
} csg_modelpop_builtin_model_t;

typedef struct csg_modelpop_exec_mode {
	csg_exec_mode_id_t id;
	const char        *slug;
	const char        *label;
	const char        *description;
	const char        *badge;
	bool               default_checked;
	float              x;
	float              y;
	float              w;
	float              h;
	uint16_t           node_id;
	uint16_t           event_id;
} csg_modelpop_exec_mode_t;

/*
 * Data-driven detected custom model entry for the add/remove popup.
 * Mirrors csg_custom_model_entry_t from src/adapter/csg_tool_adapter.h plus
 * family_id, icon_id, and enabled flag for UI synchronization.
 */
typedef struct csg_modelpop_detected_model {
	char                  model_name[128];
	char                  display_name[128];
	char                  api_provider[64];
	csg_model_family_id_t family_id;
	csg_provider_id_t     provider_id;
	const char           *icon_id; /* sprite icon id or NULL if DESIGN */
	bool                  enabled;
	uint32_t              max_tokens;
	uint32_t              max_output_tokens;
	bool                  supports_images;
	bool                  supports_tool_calls;
	bool                  supports_thinking;
} csg_modelpop_detected_model_t;

/*
 * Static const seed entry matching the 16 imported custom models across
 * 11 minimax-code, 1 opencode, and 4 antigravity primary entries.
 */
typedef struct csg_modelpop_seed_model {
	const char           *model_name;
	const char           *display_name;
	const char           *api_provider;
	csg_model_family_id_t family_id;
	csg_provider_id_t     provider_id;
	const char           *icon_id;
	bool                  enabled;
} csg_modelpop_seed_model_t;

typedef struct csg_uikit_modelpop_desc {
	uint32_t                             abi_version;
	float                                viewport_w;
	float                                viewport_h;
	const csg_uikit_surface_t           *surface;
	const csg_model_family_icon_t       *families;
	size_t                               family_count;
	const csg_modelpop_builtin_model_t  *builtins;
	size_t                               builtin_count;
	const csg_modelpop_exec_mode_t      *exec_modes;
	size_t                               exec_mode_count;
	const csg_modelpop_seed_model_t     *default_detected;
	size_t                               default_detected_count;
} csg_uikit_modelpop_desc_t;

/* Zero-allocation runtime state for the model picker and custom model popup. */
typedef struct csg_modelpop_state {
	csg_modelpop_detected_model_t detected[CSG_MODELPOP_MAX_DETECTED];
	size_t                        detected_count;
	char                          selected_model_id[128];
	csg_reasoning_effort_t        effort;
	csg_exec_mode_id_t            exec_mode;
	bool                          picker_open;
	bool                          exec_menu_open;
	bool                          custom_popup_open;
	uint32_t                      sync_generation;
} csg_modelpop_state_t;

/* Shared VDOM surface descriptor consumed directly by csg_vdom_mount_surface() */
const csg_uikit_surface_t *csg_uikit_modelpop_surface(void);

/* Static const default free-in-browser Puter model entry. */
typedef struct csg_modelpop_puter_model {
	const char           *id;
	const char           *model_name;
	const char           *display_name;
	const char           *provider_badge;
	const char           *tier_badge;
	csg_model_family_id_t family_id;
	bool                  is_free;
} csg_modelpop_puter_model_t;

/* Default free-in-browser Puter model table (zero heap allocation). */
const csg_modelpop_puter_model_t *csg_modelpop_puter_defaults(size_t *out_count);

/* Full static const modelpop descriptor */
const csg_uikit_modelpop_desc_t *csg_uikit_modelpop_descriptor(void);

/* Family icon classification and lookup */
const csg_model_family_icon_t *csg_modelpop_family_get(csg_model_family_id_t id);
csg_model_family_id_t csg_modelpop_classify_family(
	const char       *model_name,
	const char       *display_name,
	csg_provider_id_t provider_id
);

/* Reasoning effort & execution mode labels */
const char *csg_modelpop_effort_label(csg_reasoning_effort_t effort);
const csg_modelpop_exec_mode_t *csg_modelpop_exec_mode_get(csg_exec_mode_id_t mode);

/* Zero-alloc state management and live adapter bridge */
void csg_modelpop_state_init(csg_modelpop_state_t *state);

/*
 * Syncs all models from @oauth's csg_custom_model_registry_t into state.
 * Preserves enabled flags for existing models and appends newly detected ones.
 * Returns total detected model count in state.
 */
size_t csg_modelpop_sync_from_adapter(
	csg_modelpop_state_t              *state,
	const csg_custom_model_registry_t *reg
);

/* Add (enable) or remove (disable) a detected model in the picker */
bool csg_modelpop_add_model(csg_modelpop_state_t *state, const char *model_name);
bool csg_modelpop_remove_model(csg_modelpop_state_t *state, const char *model_name);

const csg_modelpop_detected_model_t *csg_modelpop_find_detected(
	const csg_modelpop_state_t *state,
	const char                 *model_name
);

size_t csg_modelpop_list_by_provider(
	const csg_modelpop_state_t           *state,
	csg_provider_id_t                     provider_id,
	const csg_modelpop_detected_model_t **out_items,
	size_t                                max_items
);

size_t csg_modelpop_count_enabled(const csg_modelpop_state_t *state);

bool csg_modelpop_select_model(csg_modelpop_state_t *state, const char *model_id);
void csg_modelpop_set_effort(csg_modelpop_state_t *state, csg_reasoning_effort_t effort);
void csg_modelpop_set_exec_mode(csg_modelpop_state_t *state, csg_exec_mode_id_t mode);

#ifdef __cplusplus
}
#endif

#endif /* CSG_UIKIT_MODELPOP_H */
