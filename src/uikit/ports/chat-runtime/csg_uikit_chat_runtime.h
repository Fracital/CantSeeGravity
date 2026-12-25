#ifndef CSG_UIKIT_CHAT_RUNTIME_H
#define CSG_UIKIT_CHAT_RUNTIME_H

/*
 * CantSeeGravity Chat Runtime Drop-In Helper (C11 Surface + State Machine).
 *
 * Pure ISO C11, zero heap allocations, zero idle timers, static-const
 * descriptors paired 1:1 with web/ui/ports/chat-runtime/chat_runtime.js.
 *
 * Grounded in captured reference truth:
 *   - parity/dom/geometry.json (viewport 1829x983, elements 779..911)
 *   - parity/dom/live_dom.json (chat pane, composer, snow, status nodes)
 *   - parity/css/custom_properties.json (resolved dark-theme tokens)
 *   - parity/dom/menus/05_model_picker.json
 *   - parity/dom/menus/diffs/09_composer_plus_menu.json
 *   - parity/dom/menus/diffs/10_execution_mode_menu.json
 *   - parity/dom/menus/diffs/11_workspace_picker.json
 *   - parity/reverse/bundles/main.js (RPCs, Kda/Jda reducer, renderers)
 *   - parity/reverse/language_server/rpc_paths.json
 *   - ~/.local/share/antigravity-patch/live.js (slash, artifact, toolCall)
 */

#include "web/csg_uikit.h"
#include "web/csg_vdom.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define CSG_CR_SURFACE_ID                  18u
#define CSG_CR_EVENT_BASE                3000u
#define CSG_CR_EVENT_MAX                 3099u
#define CSG_CR_VIEWPORT_W                1829.0f
#define CSG_CR_VIEWPORT_H                 983.0f
#define CSG_CR_AUTO_SCROLL_PX              25.0f
#define CSG_CR_SCROLL_BTN_PX              100.0f
#define CSG_CR_MAX_CONVERSATION_W         768.0f
#define CSG_CR_MAX_ARTIFACT_W             896.0f

#define CSG_CR_MAX_MESSAGES                32u
#define CSG_CR_MAX_TOOLS                   24u
#define CSG_CR_MAX_DIFFS                   16u
#define CSG_CR_MAX_ARTIFACTS               16u
#define CSG_CR_MAX_ATTACHMENTS              8u
#define CSG_CR_MAX_SLASH_CMDS              16u
#define CSG_CR_MAX_SUBAGENTS               12u
#define CSG_CR_MAX_MODELS                  12u
#define CSG_CR_MAX_DISPATCH_LOG            64u

#define CSG_CR_ID_CAP                      64u
#define CSG_CR_SHORT_CAP                  128u
#define CSG_CR_TEXT_CAP                   512u
#define CSG_CR_PATH_CAP                   160u
#define CSG_CR_HUNK_CAP                   384u

/* Node IDs (8100..8135), mirrored 1:1 in web/ui/ports/chat-runtime/chat_runtime.js */
typedef enum csg_cr_node_id {
	CSG_CR_NODE_ROOT                  = 8100, /* geom[779] (257,40,1564,935) */
	CSG_CR_NODE_SCROLLER              = 8101, /* geom[786] (257,40,1564,793) */
	CSG_CR_NODE_EMPTY_GREETING        = 8102, /* geom[788] (835.1,312.5,407.9,168) */
	CSG_CR_NODE_GREETING_MARK         = 8103, /* geom[789] (983,312.5,112,112) */
	CSG_CR_NODE_MESSAGE_LIST          = 8104, /* conversation message column */
	CSG_CR_NODE_USER_TURN             = 8105, /* user prompt bubble */
	CSG_CR_NODE_ASSISTANT_TURN        = 8106, /* streamed plannerResponse */
	CSG_CR_NODE_THINKING_DISCLOSURE   = 8107, /* collapsible reasoning block */
	CSG_CR_NODE_PHASE_STATUS          = 8108, /* phase:loading/thinking/working */
	CSG_CR_NODE_TOOL_CARD             = 8109, /* runCommand/viewFile/codeAction */
	CSG_CR_NODE_APPROVAL_BAR          = 8110, /* HandleCascadeUserInteraction */
	CSG_CR_NODE_APPROVE_BTN           = 8111, /* Approve tool interaction */
	CSG_CR_NODE_DENY_BTN              = 8112, /* Deny tool interaction */
	CSG_CR_NODE_DIFF_PANEL            = 8113, /* GetTurnDiff / GetTrajectoryFileDiffs */
	CSG_CR_NODE_ARTIFACT_CARD         = 8114, /* ListAgentArtifacts / GetArtifactSnapshots */
	CSG_CR_NODE_SUBAGENT_TREE         = 8115, /* invokeSubagent / kCa sort */
	CSG_CR_NODE_SUBAGENT_STOP_BTN     = 8116, /* ForceStopCascadeTree */
	CSG_CR_NODE_SCROLL_BOTTOM_BTN     = 8117, /* scrollToBottomThreshold=100 */
	CSG_CR_NODE_TURN_ACTIONS          = 8118, /* copy/fork/revert/feedback */
	CSG_CR_NODE_COMPOSER_DOCK         = 8119, /* geom[795] (257,833,1564,142) */
	CSG_CR_NODE_COMPOSER_ROOT         = 8120, /* geom[817] (655,833,768,118) */
	CSG_CR_NODE_HEADER_BAR            = 8121, /* geom[827] (656,834,766,36) */
	CSG_CR_NODE_WORKSPACE_BTN         = 8122, /* geom[832] (660,838,143.7,28) */
	CSG_CR_NODE_ENV_BTN               = 8123, /* geom[841] (805.7,838,138.5,28) */
	CSG_CR_NODE_COMPOSER_CARD         = 8124, /* geom[847] (656,870,766,80) */
	CSG_CR_NODE_ATTACHMENTS_BAR       = 8125, /* main.js:7645 chat-composer-attachments */
	CSG_CR_NODE_INPUT_COMBOBOX        = 8126, /* geom[854] (660,874,758,40) */
	CSG_CR_NODE_SLASH_POPOVER         = 8127, /* GetSlashCommands / GetAllWorkflows */
	CSG_CR_NODE_COMPOSER_FOOTER       = 8128, /* geom[856] (660,914,758,32) */
	CSG_CR_NODE_ADD_CONTEXT_BTN       = 8129, /* geom[858] (662,916,28,28) */
	CSG_CR_NODE_MODEL_BTN             = 8130, /* geom[865] (690,916,227.7,28) */
	CSG_CR_NODE_MODE_BTN              = 8131, /* geom[871] (1307.3,916,78.7,28) */
	CSG_CR_NODE_SEND_BTN              = 8132, /* geom[879] (1388,916,28,28) */
	CSG_CR_NODE_CANCEL_BTN            = 8133, /* CancelCascadeInvocation */
	CSG_CR_NODE_AUX_PANEL             = 8134, /* geom[884] (1829,0,628.8,983) */
	CSG_CR_NODE_AUX_TOGGLE_BTN        = 8135  /* geom[911] (1793,6,28,28) */
} csg_cr_node_id_t;

/* Event IDs (3000..3025, reserved range 3000..3099 for surface 18 CHAT_RUNTIME) */
typedef enum csg_cr_event_id {
	CSG_CR_EV_SEND_MESSAGE            = 3000,
	CSG_CR_EV_CANCEL_TURN             = 3001,
	CSG_CR_EV_APPROVE_TOOL            = 3002,
	CSG_CR_EV_DENY_TOOL               = 3003,
	CSG_CR_EV_OPEN_DIFF               = 3004,
	CSG_CR_EV_OPEN_ARTIFACT           = 3005,
	CSG_CR_EV_ADD_ATTACHMENT          = 3006,
	CSG_CR_EV_REMOVE_ATTACHMENT       = 3007,
	CSG_CR_EV_SWITCH_MODEL            = 3008,
	CSG_CR_EV_SWITCH_PERM_MODE        = 3009,
	CSG_CR_EV_TRIGGER_SLASH           = 3010,
	CSG_CR_EV_EXEC_SLASH              = 3011,
	CSG_CR_EV_STOP_SUBAGENT_TREE      = 3012,
	CSG_CR_EV_SELECT_SUBAGENT         = 3013,
	CSG_CR_EV_REVERT_STEP             = 3014,
	CSG_CR_EV_FEEDBACK_UP             = 3015,
	CSG_CR_EV_FEEDBACK_DOWN           = 3016,
	CSG_CR_EV_COPY_MESSAGE            = 3017,
	CSG_CR_EV_TOGGLE_THINKING         = 3018,
	CSG_CR_EV_SCROLL_BOTTOM           = 3019,
	CSG_CR_EV_SWITCH_WORKSPACE        = 3020,
	CSG_CR_EV_SWITCH_ENV              = 3021,
	CSG_CR_EV_TOGGLE_AUX_PANEL        = 3022,
	CSG_CR_EV_EXPORT_MARKDOWN         = 3023,
	CSG_CR_EV_INPUT_CHANGE            = 3024,
	CSG_CR_EV_NEW_CONVERSATION        = 3025
} csg_cr_event_id_t;

/* Reference RPC and IPC channel identifiers */
typedef enum csg_cr_channel_id {
	CSG_CR_CH_START_CASCADE           = 0,
	CSG_CR_CH_SEND_USER_MESSAGE       = 1,
	CSG_CR_CH_STREAM_AGENT_UPDATES    = 2,
	CSG_CR_CH_HANDLE_INTERACTION      = 3,
	CSG_CR_CH_CANCEL_INVOCATION       = 4,
	CSG_CR_CH_FORCE_STOP_TREE         = 5,
	CSG_CR_CH_REVERT_STEP             = 6,
	CSG_CR_CH_GET_REVERT_PREVIEW      = 7,
	CSG_CR_CH_GET_TURN_DIFF           = 8,
	CSG_CR_CH_GET_TRAJECTORY_DIFFS    = 9,
	CSG_CR_CH_LIST_ARTIFACTS          = 10,
	CSG_CR_CH_GET_ARTIFACT_SNAPSHOTS  = 11,
	CSG_CR_CH_GET_AVAILABLE_MODELS    = 12,
	CSG_CR_CH_GET_MODEL_CONFIGS       = 13,
	CSG_CR_CH_GET_SLASH_COMMANDS      = 14,
	CSG_CR_CH_GET_ALL_WORKFLOWS       = 15,
	CSG_CR_CH_RECORD_FEEDBACK         = 16,
	CSG_CR_CH_CONVERT_MARKDOWN        = 17,
	CSG_CR_CH_UPDATE_ANNOTATIONS      = 18,
	CSG_CR_CH_GET_PERM_SETTINGS       = 19,
	CSG_CR_CH_GET_WORKSPACE_INFOS     = 20,
	CSG_CR_CH_ADD_TRACKED_WORKSPACE   = 21,
	CSG_CR_CH_CALL_MCP_APP_TOOL       = 22,
	CSG_CR_CH_IPC_ENV_LOCAL           = 23,
	CSG_CR_CH_IPC_ENV_CLOUD           = 24,
	CSG_CR_CH_IPC_PHASE_LOADING       = 25,
	CSG_CR_CH_IPC_PHASE_THINKING      = 26,
	CSG_CR_CH_IPC_PHASE_WORKING       = 27,
	CSG_CR_CH_ROUTE_FILES             = 28,
	CSG_CR_CH_ROUTE_SETTINGS          = 29,
	CSG_CR_CH_COUNT                   = 30
} csg_cr_channel_id_t;

typedef enum csg_cr_run_status {
	CSG_CR_RUN_UNSPECIFIED = 0,
	CSG_CR_RUN_IDLE        = 1,
	CSG_CR_RUN_RUNNING     = 2,
	CSG_CR_RUN_CANCELING   = 3,
	CSG_CR_RUN_BUSY        = 4
} csg_cr_run_status_t;

typedef enum csg_cr_step_status {
	CSG_CR_STEP_UNSPECIFIED = 0,
	CSG_CR_STEP_PENDING     = 1,
	CSG_CR_STEP_RUNNING     = 2,
	CSG_CR_STEP_DONE        = 3,
	CSG_CR_STEP_CANCELED    = 6,
	CSG_CR_STEP_ERROR       = 7,
	CSG_CR_STEP_GENERATING  = 8,
	CSG_CR_STEP_WAITING     = 9
} csg_cr_step_status_t;

typedef enum csg_cr_phase {
	CSG_CR_PHASE_IDLE              = 0,
	CSG_CR_PHASE_LOADING           = 1,
	CSG_CR_PHASE_THINKING          = 2,
	CSG_CR_PHASE_THINKING_ELLIPSIS = 3,
	CSG_CR_PHASE_WORKING           = 4
} csg_cr_phase_t;

typedef enum csg_cr_perm_preset {
	CSG_CR_PERM_REQUEST_REVIEW = 0,
	CSG_CR_PERM_AUTO           = 1,
	CSG_CR_PERM_TURBO          = 2
} csg_cr_perm_preset_t;

typedef enum csg_cr_subagent_bucket {
	CSG_CR_BUCKET_NEEDS_ATTENTION = 0,
	CSG_CR_BUCKET_RUNNING         = 1,
	CSG_CR_BUCKET_DONE            = 2,
	CSG_CR_BUCKET_KILLED          = 3
} csg_cr_subagent_bucket_t;

typedef struct csg_cr_channel_desc {
	csg_cr_channel_id_t id;
	const char         *feature_id;
	const char         *route_or_channel;
	const char         *ref_anchor;
} csg_cr_channel_desc_t;

typedef struct csg_cr_message {
	uint32_t turn_id;
	uint8_t  role; /* 0=user, 1=assistant, 2=system */
	bool     streaming;
	bool     thinking_open;
	int8_t   feedback; /* -1=down, 0=none, 1=up */
	char     text[CSG_CR_TEXT_CAP];
	char     thinking[CSG_CR_SHORT_CAP];
} csg_cr_message_t;

typedef struct csg_cr_tool_call {
	uint32_t             step_index;
	csg_cr_step_status_t status;
	bool                 needs_attention;
	bool                 approved;
	char                 name[CSG_CR_ID_CAP];
	char                 args[CSG_CR_SHORT_CAP];
	char                 result[CSG_CR_SHORT_CAP];
} csg_cr_tool_call_t;

typedef struct csg_cr_diff {
	uint32_t additions;
	uint32_t deletions;
	char     path[CSG_CR_PATH_CAP];
	char     hunk[CSG_CR_HUNK_CAP];
} csg_cr_diff_t;

typedef struct csg_cr_artifact {
	char     id[CSG_CR_ID_CAP];
	char     title[CSG_CR_SHORT_CAP];
	char     path[CSG_CR_PATH_CAP];
	char     mime[CSG_CR_ID_CAP];
	uint32_t size_bytes;
} csg_cr_artifact_t;

typedef struct csg_cr_attachment {
	char     name[CSG_CR_SHORT_CAP];
	char     path[CSG_CR_PATH_CAP];
	char     mime[CSG_CR_ID_CAP];
	uint32_t size_bytes;
	bool     is_folder;
} csg_cr_attachment_t;

typedef struct csg_cr_slash_cmd {
	char name[CSG_CR_ID_CAP];
	char description[CSG_CR_SHORT_CAP];
	bool is_skill;
} csg_cr_slash_cmd_t;

typedef struct csg_cr_subagent {
	char                     cascade_id[CSG_CR_ID_CAP];
	char                     parent_id[CSG_CR_ID_CAP];
	csg_cr_run_status_t      status;
	bool                     needs_attention;
	bool                     killed;
	uint32_t                 step_count;
	char                     summary[CSG_CR_SHORT_CAP];
} csg_cr_subagent_t;

typedef struct csg_cr_dispatch_entry {
	csg_cr_channel_id_t channel;
	uint32_t            seq;
	char                detail[CSG_CR_SHORT_CAP];
} csg_cr_dispatch_entry_t;

typedef struct csg_cr_state {
	char                 conversation_id[CSG_CR_ID_CAP];
	char                 trajectory_id[CSG_CR_ID_CAP];
	char                 workspace_uri[CSG_CR_PATH_CAP];
	char                 model_id[CSG_CR_ID_CAP];
	char                 env_mode[CSG_CR_ID_CAP]; /* "env:local" or "env:cloud" */
	csg_cr_perm_preset_t perm_preset;
	csg_cr_run_status_t  run_status;
	csg_cr_phase_t       phase;
	bool                 fully_idle;
	bool                 aux_panel_open;
	bool                 slash_popover_open;
	bool                 sticky_auto_scroll;
	bool                 show_scroll_bottom;
	float                distance_from_bottom_px;
	uint32_t             next_turn_id;
	uint32_t             dispatch_seq;
	uint64_t             alloc_count; /* invariant: always 0 */

	csg_cr_message_t     messages[CSG_CR_MAX_MESSAGES];
	uint32_t             message_count;

	csg_cr_tool_call_t   tools[CSG_CR_MAX_TOOLS];
	uint32_t             tool_count;

	csg_cr_diff_t        diffs[CSG_CR_MAX_DIFFS];
	uint32_t             diff_count;

	csg_cr_artifact_t    artifacts[CSG_CR_MAX_ARTIFACTS];
	uint32_t             artifact_count;

	csg_cr_attachment_t  attachments[CSG_CR_MAX_ATTACHMENTS];
	uint32_t             attachment_count;

	csg_cr_slash_cmd_t   slash_cmds[CSG_CR_MAX_SLASH_CMDS];
	uint32_t             slash_cmd_count;

	csg_cr_subagent_t    subagents[CSG_CR_MAX_SUBAGENTS];
	uint32_t             subagent_count;

	csg_cr_dispatch_entry_t dispatch_log[CSG_CR_MAX_DISPATCH_LOG];
	uint32_t             dispatch_count;
} csg_cr_state_t;

/* Static-const UIKit surface & reference channel table (zero heap alloc) */
const csg_uikit_surface_t   *csg_uikit_chat_runtime_surface(void);
const csg_uikit_node_t      *csg_uikit_chat_runtime_find_node(uint16_t id);
const char                  *csg_uikit_chat_runtime_find_token(const char *css_var);
const csg_cr_channel_desc_t *csg_uikit_chat_runtime_channels(size_t *out_count);
const csg_cr_channel_desc_t *csg_uikit_chat_runtime_channel(csg_cr_channel_id_t id);

/* Pure C11 zero-allocation runtime controller */
void csg_cr_init(csg_cr_state_t *st, const char *conversation_id, const char *workspace_uri);
bool csg_cr_start_cascade(csg_cr_state_t *st, const char *cascade_id, const char *model_id);
bool csg_cr_add_attachment(csg_cr_state_t *st, const char *name, const char *path,
                           const char *mime, uint32_t size_bytes, bool is_folder);
bool csg_cr_remove_attachment(csg_cr_state_t *st, uint32_t index);
bool csg_cr_send_message(csg_cr_state_t *st, const char *text);
bool csg_cr_ingest_stream_chunk(csg_cr_state_t *st, csg_cr_phase_t phase,
                                const char *thinking_delta, const char *text_delta,
                                bool is_final);
bool csg_cr_upsert_tool_call(csg_cr_state_t *st, uint32_t step_index, const char *name,
                             const char *args, csg_cr_step_status_t status,
                             bool needs_attention, const char *result);
bool csg_cr_respond_interaction(csg_cr_state_t *st, uint32_t step_index, bool approved,
                                const char *reason);
bool csg_cr_add_diff(csg_cr_state_t *st, const char *path, uint32_t additions,
                     uint32_t deletions, const char *hunk);
bool csg_cr_add_artifact(csg_cr_state_t *st, const char *id, const char *title,
                         const char *path, const char *mime, uint32_t size_bytes);
bool csg_cr_switch_model(csg_cr_state_t *st, const char *model_id);
bool csg_cr_set_perm_preset(csg_cr_state_t *st, csg_cr_perm_preset_t preset);
bool csg_cr_register_slash_cmd(csg_cr_state_t *st, const char *name,
                               const char *description, bool is_skill);
bool csg_cr_exec_slash_cmd(csg_cr_state_t *st, const char *input_text);
bool csg_cr_upsert_subagent(csg_cr_state_t *st, const char *cascade_id,
                            const char *parent_id, csg_cr_run_status_t status,
                            bool needs_attention, bool killed, const char *summary);
csg_cr_subagent_bucket_t csg_cr_subagent_sort_bucket(const csg_cr_subagent_t *sa);
bool csg_cr_force_stop_tree(csg_cr_state_t *st, const char *cascade_id);
bool csg_cr_cancel_turn(csg_cr_state_t *st);
bool csg_cr_revert_step(csg_cr_state_t *st, uint32_t step_index);
bool csg_cr_record_feedback(csg_cr_state_t *st, uint32_t turn_id, int8_t vote);
void csg_cr_update_scroll(csg_cr_state_t *st, float distance_from_bottom_px);
bool csg_cr_switch_workspace(csg_cr_state_t *st, const char *workspace_uri);
bool csg_cr_switch_env(csg_cr_state_t *st, bool is_cloud);
bool csg_cr_export_markdown(csg_cr_state_t *st, char *out_buf, size_t out_cap, size_t *out_len);
bool csg_cr_dispatch_vdom_event(csg_cr_state_t *st, uint16_t event_id, const char *payload);

#ifdef __cplusplus
}
#endif

#endif /* CSG_UIKIT_CHAT_RUNTIME_H */
