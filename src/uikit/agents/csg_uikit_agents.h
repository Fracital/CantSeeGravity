#ifndef CSG_UIKIT_AGENTS_H
#define CSG_UIKIT_AGENTS_H

#include "accounts/csg_accounts.h"
#include "adapter/csg_tool_adapter.h"
#include "ide/csg_geometry.h"
#include "providers/csg_provider.h"
#include "web/csg_uikit.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/*
 * Static-const C11 descriptor for the Darkmatter agent surfaces:
 *   - Sidebar agent / conversation list + live status indicators
 *   - Agent detail pane, streaming phase, task/plan/todo checklist, tool-call rows
 *   - Permission preset menu & inline subagent/tool approval prompt
 *   - Orchestrator model-role & quota selector
 *   - Overview / Aux panel: Subagent tree (SavedDestination$Subagent), Background Tasks
 *   - Kali workspace panel (marked DESIGN: 0 occurrences in captured baseline)
 *
 * Grounded in:
 *   - parity/dom/live_dom.json (864 nodes)
 *   - parity/dom/geometry.json (916 rects, viewport 1829x983)
 *   - parity/dom/controls.json (86 controls)
 *   - parity/dom/menus/05_model_picker.json & diffs/10_execution_mode_menu.json
 *   - parity/css/custom_properties.json (155 tokens)
 *   - parity/css/stylesheets/compiled_tailwind.css & live.css
 *   - parity/reverse/bundles/main.js (SubagentNode, CortexStepStatus, CascadeRunStatus)
 *   - reverse/android_apk/reports/dex_summary.json (SavedDestination$Subagent)
 *
 * Zero heap allocations, zero idle timers, static const data only.
 */

#define CSG_AGENTS_SURFACE_ID 8u /* matches CSG_SURF_ID_AGENTS in src/web/csg_uikit.h */

#define CSG_AGENTS_VIEWPORT_W  1829.0f
#define CSG_AGENTS_VIEWPORT_H  983.0f
#define CSG_AGENTS_SIDEBAR_W   256.0f
#define CSG_AGENTS_AUX_OPEN_W  340.0f
#define CSG_AGENTS_AUX_FULL_W  628.8f
#define CSG_AGENTS_SUBAGENT_COLLAPSE_LIMIT 8u

/* Real Gemini four-point sparkle palette */
#define CSG_AGENTS_GEMINI_STOP_1 "#b668a4"
#define CSG_AGENTS_GEMINI_STOP_2 "#994b75"
#define CSG_AGENTS_GEMINI_STOP_3 "#caaa6f"
#define CSG_AGENTS_GEMINI_STOP_4 "#c8af6c"
#define CSG_AGENTS_GEMINI_STOP_5 "#4cbd9f"
#define CSG_AGENTS_GEMINI_STOP_6 "#3eaf91"
#define CSG_AGENTS_GEMINI_STOP_7 "#3990f9"
#define CSG_AGENTS_GEMINI_STOP_8 "#3884f4"

/* Node IDs (1..82) within CSG_VDOM_MAX_NODES (128), covering all 37 agents-swarm-* anchors */
enum {
	CSG_AGENTS_NODE_ROOT                   = 1,
	/* Left sidebar: Agent / conversation list (CAPTURED: geo#10, #43, #103, #96) */
	CSG_AGENTS_NODE_SIDEBAR                = 2,
	CSG_AGENTS_NODE_SIDEBAR_LIST           = 3,
	CSG_AGENTS_NODE_SECTION_PINNED         = 4,
	CSG_AGENTS_NODE_ROW_ACTIVE             = 5,
	CSG_AGENTS_NODE_ROW_ACTIVE_STATUS      = 6,
	CSG_AGENTS_NODE_STATUS_SPINNER         = 7,
	CSG_AGENTS_NODE_ROW_UNREAD             = 8,
	CSG_AGENTS_NODE_STATUS_UNREAD_DOT      = 9,
	/* Main pane: Agent detail view (CAPTURED: geo#781) */
	CSG_AGENTS_NODE_DETAIL_PANE            = 10,
	CSG_AGENTS_NODE_DETAIL_HEADER          = 11,
	CSG_AGENTS_NODE_PHASE_PILL             = 12,
	CSG_AGENTS_NODE_ACCOUNT_QUOTA_PILL     = 13,
	CSG_AGENTS_NODE_DETAIL_SCROLL          = 14,
	/* Task / Plan / Todo checklist surface (DESIGN layout, CAPTURED tokens/i18n) */
	CSG_AGENTS_NODE_PLAN_CARD              = 15,
	CSG_AGENTS_NODE_PLAN_TITLE             = 16,
	CSG_AGENTS_NODE_TODO_LIST              = 17,
	CSG_AGENTS_NODE_TODO_ITEM_1            = 18,
	CSG_AGENTS_NODE_TODO_ITEM_2            = 19,
	CSG_AGENTS_NODE_BTN_PROCEED_PLAN       = 20,
	/* Tool call & tool result rows (DESIGN layout, @oauth native tool names) */
	CSG_AGENTS_NODE_TOOL_LIST              = 21,
	CSG_AGENTS_NODE_TOOL_ROW_1             = 22,
	CSG_AGENTS_NODE_TOOL_ROW_1_NAME        = 23,
	CSG_AGENTS_NODE_TOOL_ROW_1_STATUS      = 24,
	CSG_AGENTS_NODE_TOOL_ROW_1_RESULT      = 25,
	/* Inline approval / permission prompt (CAPTURED classes/testids: main.js @11182600) */
	CSG_AGENTS_NODE_APPROVAL_CARD          = 26,
	CSG_AGENTS_NODE_APPROVAL_LABEL         = 27,
	CSG_AGENTS_NODE_APPROVAL_META          = 28,
	CSG_AGENTS_NODE_BTN_APPROVE            = 29,
	CSG_AGENTS_NODE_BTN_DENY               = 30,
	/* Composer footer: Orchestrator & Permissions controls (CAPTURED: geo#865, #871) */
	CSG_AGENTS_NODE_FOOTER_BAR             = 31,
	CSG_AGENTS_NODE_BTN_ORCHESTRATOR_MODEL = 32,
	CSG_AGENTS_NODE_BTN_PERMISSIONS_PRESET = 33,
	/* Local Permissions menu overlay (CAPTURED: diffs/10_execution_mode_menu.json) */
	CSG_AGENTS_NODE_PERM_MENU              = 34,
	CSG_AGENTS_NODE_PERM_OPT_REVIEW        = 35,
	CSG_AGENTS_NODE_PERM_OPT_AUTO          = 36,
	CSG_AGENTS_NODE_PERM_OPT_TURBO         = 37,
	/* Orchestrator model picker overlay (CAPTURED: 05_model_picker.json) */
	CSG_AGENTS_NODE_ORCH_MENU              = 38,
	CSG_AGENTS_NODE_ORCH_MODE_TOGGLE       = 39,
	CSG_AGENTS_NODE_ORCH_ROW_NEON          = 40,
	CSG_AGENTS_NODE_ORCH_ROW_SONNET        = 41,
	/* Right Aux / Overview panel (CAPTURED: geo#884, #889, #891, #911, main.js overview-panel) */
	CSG_AGENTS_NODE_AUX_PANEL              = 42,
	CSG_AGENTS_NODE_AUX_HEADER             = 43,
	CSG_AGENTS_NODE_BTN_AUX_TOGGLE         = 44,
	CSG_AGENTS_NODE_SUBAGENTS_SECTION      = 45,
	CSG_AGENTS_NODE_SUBAGENT_NODE_1        = 46,
	CSG_AGENTS_NODE_SUBAGENT_EXPAND        = 47,
	CSG_AGENTS_NODE_SUBAGENT_STOP          = 48,
	CSG_AGENTS_NODE_SUBAGENT_CHILDREN_MORE = 49,
	CSG_AGENTS_NODE_BG_TASKS_SECTION       = 50,
	/* Kali workspace panel (DESIGN: 0 matches in captured baseline) */
	CSG_AGENTS_NODE_KALI_PANEL             = 51,
	CSG_AGENTS_NODE_KALI_STATUS_PILL       = 52,
	/* Wave 8 agents-swarm-0001..0037 captured main.js testid anchors (53..82) */
	CSG_AGENTS_NODE_CROSS_WINDOW_BANNER    = 53,
	CSG_AGENTS_NODE_AGENT_EMBED            = 54,
	CSG_AGENTS_NODE_AGENT_EMBED_FALLBACK   = 55,
	CSG_AGENTS_NODE_AGENT_EMBED_OPEN_BTN   = 56,
	CSG_AGENTS_NODE_INLINE_CARD_SLOT       = 57,
	CSG_AGENTS_NODE_INPUT_BOX              = 58,
	CSG_AGENTS_NODE_AGENT_LOADING          = 59,
	CSG_AGENTS_NODE_MEDIA_SLOT             = 60,
	CSG_AGENTS_NODE_MESSAGE_BUBBLE         = 61,
	CSG_AGENTS_NODE_AGENT_RESPONSE         = 62,
	CSG_AGENTS_NODE_SELECTOR_SUBMENU       = 63,
	CSG_AGENTS_NODE_SELECTOR_LABEL         = 64,
	CSG_AGENTS_NODE_SELECTOR_OPTION        = 65,
	CSG_AGENTS_NODE_STATUS_CANCELED        = 66,
	CSG_AGENTS_NODE_STATUS_DONE            = 67,
	CSG_AGENTS_NODE_STATUS_DOT             = 68,
	CSG_AGENTS_NODE_STATUS_KILLED          = 69,
	CSG_AGENTS_NODE_BG_TASK_CMD            = 70,
	CSG_AGENTS_NODE_BG_TASK_CMD_COPY       = 71,
	CSG_AGENTS_NODE_BG_TASK_CMD_EXPAND     = 72,
	CSG_AGENTS_NODE_ORCH_PICKER_DEFAULT    = 73,
	CSG_AGENTS_NODE_ORCH_PICKER_EFFORT     = 74,
	CSG_AGENTS_NODE_ORCH_PICKER_ROW        = 75,
	CSG_AGENTS_NODE_SUBAGENT_PERM_SOURCE   = 76,
	CSG_AGENTS_NODE_SUBAGENT_STEPS_TOGGLE  = 77,
	CSG_AGENTS_NODE_SUBAGENT_TAB_CONTENT   = 78,
	CSG_AGENTS_NODE_SUBAGENT_TAB_SIDEBAR   = 79,
	CSG_AGENTS_NODE_SUBAGENT_TAB_HEADER    = 80,
	CSG_AGENTS_NODE_SUBAGENT_TAB_OPEN_FULL = 81,
	CSG_AGENTS_NODE_SUBAGENT_TAB_CONV      = 82,
	CSG_AGENTS_NODE_SUBAGENT_TAB_COMPOSER  = 83,
	CSG_AGENTS_NODE_SUBAGENTS_SEE_MORE     = 84,
	/* Wave 19 Swarms & Skills live panel (85..89) */
	CSG_AGENTS_NODE_SWARMS_SKILLS_SECTION  = 85,
	CSG_AGENTS_NODE_SWARMS_LIST            = 86,
	CSG_AGENTS_NODE_SWARM_BOARD_LINK       = 87,
	CSG_AGENTS_NODE_SKILLS_LIST            = 88,
	CSG_AGENTS_NODE_SWARMS_REFRESH_BTN     = 89,
	/* Synced live JS DOM anchors (90..97) */
	CSG_AGENTS_NODE_SECTION_HEADER         = 90,
	CSG_AGENTS_NODE_ROW_SIDEBAR            = 91,
	CSG_AGENTS_NODE_BREADCRUMB_SEGMENT     = 92,
	CSG_AGENTS_NODE_CONVERSATION_NAVIGATOR = 93,
	CSG_AGENTS_NODE_USAGE_TOGGLE_BTN       = 94,
	CSG_AGENTS_NODE_EXTENSION_SHORTCUT     = 95,
	CSG_AGENTS_NODE_STATUS_TASK_RUNNING    = 96,
	CSG_AGENTS_NODE_PERM_OPT_SANDBOX       = 97
};

/* Event handler IDs (7001..7020 reserved for agents surface) */
enum {
	CSG_AGENTS_EV_SELECT_SESSION      = 7001,
	CSG_AGENTS_EV_TOGGLE_TODO         = 7002,
	CSG_AGENTS_EV_PROCEED_PLAN        = 7003,
	CSG_AGENTS_EV_TOGGLE_TOOL_RESULT  = 7004,
	CSG_AGENTS_EV_STEP_APPROVE        = 7005,
	CSG_AGENTS_EV_STEP_DENY           = 7006,
	CSG_AGENTS_EV_OPEN_MODEL_PICKER   = 7007,
	CSG_AGENTS_EV_OPEN_PERM_MENU      = 7008,
	CSG_AGENTS_EV_SET_PERM_REVIEW     = 7009,
	CSG_AGENTS_EV_SET_PERM_AUTO       = 7010,
	CSG_AGENTS_EV_SET_PERM_TURBO      = 7011,
	CSG_AGENTS_EV_TOGGLE_ORCH_MODE    = 7012,
	CSG_AGENTS_EV_PICK_ORCH_MODEL     = 7013,
	CSG_AGENTS_EV_TOGGLE_AUX_PANEL    = 7014,
	CSG_AGENTS_EV_SELECT_SUBAGENT     = 7015,
	CSG_AGENTS_EV_EXPAND_SUBAGENT     = 7016,
	CSG_AGENTS_EV_STOP_SUBAGENT       = 7017,
	CSG_AGENTS_EV_TOGGLE_SUBAGENT_ALL = 7018,
	CSG_AGENTS_EV_TOGGLE_BG_TASKS     = 7019,
	CSG_AGENTS_EV_TOGGLE_KALI_PANEL   = 7020,
	CSG_AGENTS_EV_OPEN_EMBED          = 7021,
	CSG_AGENTS_EV_BG_TASK_COPY        = 7022,
	CSG_AGENTS_EV_BG_TASK_EXPAND      = 7023,
	CSG_AGENTS_EV_SUBAGENT_PERM_SRC   = 7024,
	CSG_AGENTS_EV_SUBAGENT_STEPS      = 7025,
	CSG_AGENTS_EV_SUBAGENT_OPEN_FULL  = 7026,
	CSG_AGENTS_EV_SUBAGENTS_SEE_MORE  = 7027,
	CSG_AGENTS_EV_OPEN_SWARM_BOARD    = 7028,
	CSG_AGENTS_EV_REFRESH_SWARMS      = 7029
};

/* Event bitmasks matching 1 << csg_dom_event_type_t in src/web/csg_vdom.h */
#define CSG_AGENTS_EVMASK_CLICK (1u << 1)

/* Exact CascadeRunStatus from parity/reverse/bundles/main.js @1262549 */
typedef enum csg_cascade_run_status {
	CSG_CASCADE_UNSPECIFIED = 0,
	CSG_CASCADE_IDLE        = 1,
	CSG_CASCADE_RUNNING     = 2,
	CSG_CASCADE_CANCELING   = 3,
	CSG_CASCADE_BUSY        = 4
} csg_cascade_run_status_t;

/* Exact CortexStepStatus from parity/reverse/bundles/main.js @1262549 */
typedef enum csg_cortex_step_status {
	CSG_STEP_UNSPECIFIED = 0,
	CSG_STEP_PENDING     = 1,
	CSG_STEP_RUNNING     = 2,
	CSG_STEP_DONE        = 3,
	CSG_STEP_INVALID     = 4,
	CSG_STEP_CLEARED     = 5,
	CSG_STEP_CANCELED    = 6,
	CSG_STEP_ERROR       = 7,
	CSG_STEP_GENERATING  = 8,
	CSG_STEP_WAITING     = 9,
	CSG_STEP_QUEUED      = 11,
	CSG_STEP_INTERRUPTED = 12
} csg_cortex_step_status_t;

/* Exact subagent sort bucket order kCa from parity/reverse/bundles/main.js @2470269 */
typedef enum csg_subagent_sort_bucket {
	CSG_SUBAGENT_NEEDS_ATTENTION = 0,
	CSG_SUBAGENT_RUNNING         = 1,
	CSG_SUBAGENT_DONE            = 2,
	CSG_SUBAGENT_KILLED          = 3
} csg_subagent_sort_bucket_t;

/* Exact Local Permissions presets from parity/dom/menus/diffs/10_execution_mode_menu.json */
typedef enum csg_permission_preset {
	CSG_PERM_REQUEST_REVIEW = 0,
	CSG_PERM_AUTO           = 1,
	CSG_PERM_TURBO          = 2
} csg_permission_preset_t;

/* Exact streaming phases from parity/reverse/js_analysis/ipc_channels.json */
typedef enum csg_agent_phase {
	CSG_PHASE_IDLE              = 0,
	CSG_PHASE_LOADING           = 1,
	CSG_PHASE_THINKING          = 2,
	CSG_PHASE_THINKING_ELLIPSIS = 3,
	CSG_PHASE_WORKING           = 4
} csg_agent_phase_t;

/* Exact status-unread-dot tone map Vld from parity/reverse/bundles/main.js @8602041 */
typedef enum csg_status_tone {
	CSG_TONE_PRIMARY = 0,
	CSG_TONE_ERROR   = 1,
	CSG_TONE_AMBER   = 2,
	CSG_TONE_MUTED   = 3
} csg_status_tone_t;

/* Model family IDs for inline 16x16 SVG badges on orchestrator & subagent rows */
typedef enum csg_model_family {
	CSG_FAMILY_ORCHESTRATOR = 0,
	CSG_FAMILY_GEMINI       = 1,
	CSG_FAMILY_CLAUDE       = 2,
	CSG_FAMILY_OPENAI       = 3,
	CSG_FAMILY_DEEPSEEK     = 4,
	CSG_FAMILY_MINIMAX      = 5,
	CSG_FAMILY_OPENCODE     = 6,
	CSG_FAMILY_FREEBUFF     = 7,
	CSG_FAMILY_COUNT        = 8
} csg_model_family_t;

const csg_uikit_surface_t       *csg_uikit_agents_surface(void);
const csg_uikit_node_t          *csg_uikit_agents_find_node(uint16_t id);
const csg_uikit_event_binding_t *csg_uikit_agents_find_event(uint16_t event_id);
const char                      *csg_uikit_agents_find_token(const char *css_var);
const csg_geo_icon_metrics_t    *csg_uikit_agents_icon_metrics(void);
csg_model_family_t               csg_uikit_agents_model_family(const char *model_id);
const char                      *csg_uikit_agents_family_svg(csg_model_family_t family);

/*
 * Zero-allocation binary VDOM patch emitter writing CLEAR_ROOT + CREATE_ELEM +
 * SET_ATTR(id, class) + SET_TEXT ops directly into out_buf (matches the wire
 * format decoded by web/ui/vdom/csg_vdom_applier.js and src/web/csg_vdom.c).
 * Returns byte length written, or 0 on invalid arguments or overflow.
 */
uint32_t csg_uikit_agents_emit_surface(uint8_t *out_buf, uint32_t out_cap);

/*
 * Zero-allocation event action resolver/formatter for events 7001..7029.
 * Writes "<action_name>" (or "<action_name>:<payload>" when payload is non-empty)
 * into out_buf. Returns false if event_id is unknown or out_buf is too small.
 */
bool csg_uikit_agents_dispatch_event(
	uint16_t event_id,
	const char *payload,
	size_t payload_len,
	char *out_buf,
	size_t out_cap
);

/*
 * Pure static-const provider native tool lookup by provider slug and generic
 * tool name (zero heap allocation, safe under CSG_WASM=1 without external deps).
 */
const char *csg_uikit_agents_tool_native_name_by_slug(
	const char *provider_slug,
	const char *generic_tool
);

const char *csg_uikit_agents_run_status_name(csg_cascade_run_status_t status);
const char *csg_uikit_agents_step_status_name(csg_cortex_step_status_t status);
const char *csg_uikit_agents_permission_preset_name(csg_permission_preset_t preset);
const char *csg_uikit_agents_phase_channel(csg_agent_phase_t phase);
const char *csg_uikit_agents_status_tone_class(csg_status_tone_t tone);

/*
 * Returns the exact provider-native tool name from @oauth's tool adapter
 * (src/adapter/csg_tool_adapter.c) for display in tool call & approval rows.
 */
const char *csg_uikit_agents_tool_native_name(
	csg_provider_id_t provider,
	csg_generic_tool_id_t tool
);

/*
 * Zero-allocation approval/quota banner formatter combining @infra's
 * primary/rotation account selection and quota state with @oauth's real
 * provider slug and native tool name.
 */
bool csg_uikit_agents_format_approval_line(
	csg_account_store_t *store,
	csg_provider_id_t provider,
	csg_generic_tool_id_t tool,
	const char *model_id,
	int64_t now_sec,
	char *out_buf,
	size_t out_cap
);

#ifdef __cplusplus
}
#endif

#endif /* CSG_UIKIT_AGENTS_H */
