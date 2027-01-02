#ifndef CSG_ORCHESTRATOR_PROTO_H
#define CSG_ORCHESTRATOR_PROTO_H

/*
 * Wire protocol framing for CantSeeGravity Orchestrator over CSG1 transport.
 * Pure ISO C11, zero heap allocations, bounded fixed-size records.
 *
 * Grounded in parity/reverse/bundles/main.js:
 *   - CascadeRunStatus (L1015)
 *   - CortexStepStatus (L1013)
 *   - CortexStepType (L1027-L1031)
 *   - AgentStateUpdate / Kda reducer (L1202-L1206)
 *   - RPCs: startCascade, sendUserCascadeMessage, streamAgentStateUpdates,
 *     handleCascadeUserInteraction, cancelCascadeInvocation,
 *     forceStopCascadeTree, revertToCascadeStep (L7343, L7352-L7357)
 *   - Phases: phase:loading, phase:thinking, phase:thinking-ellipsis,
 *     phase:working (L13447-L13453, ipc_channels.json)
 */

#include "net/csg_proto.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define CSG_ORCH_WIRE_MAGIC      0x4F524348u /* "ORCH" */
#define CSG_ORCH_WIRE_VERSION    1u

#define CSG_ORCH_ID_MAX          64u
#define CSG_ORCH_MODEL_MAX       96u
#define CSG_ORCH_TOOL_NAME_MAX   64u
#define CSG_ORCH_PHASE_MAX       32u
#define CSG_ORCH_PATH_MAX        160u
#define CSG_ORCH_TEXT_MAX        1024u
#define CSG_ORCH_SHORT_MAX       256u
#define CSG_ORCH_HUNK_MAX        512u
#define CSG_ORCH_FRAME_MAX       4096u

/* RPC and stream frame message types carried inside CSG_PKT_DATA */
typedef enum csg_orch_msg_type {
	CSG_ORCH_MSG_NONE                = 0x00,
	CSG_ORCH_MSG_START_CASCADE       = 0x01,
	CSG_ORCH_MSG_START_CASCADE_ACK   = 0x02,
	CSG_ORCH_MSG_SEND_USER_MESSAGE   = 0x03,
	CSG_ORCH_MSG_AGENT_STATE_UPDATE  = 0x04,
	CSG_ORCH_MSG_USER_INTERACTION    = 0x05,
	CSG_ORCH_MSG_CANCEL_INVOCATION   = 0x06,
	CSG_ORCH_MSG_REVERT_STEP         = 0x07
} csg_orch_msg_type_t;

/* Exact CascadeRunStatus from parity/reverse/bundles/main.js L1015 */
typedef enum csg_orch_run_status {
	CSG_ORCH_RUN_UNSPECIFIED = 0,
	CSG_ORCH_RUN_IDLE        = 1,
	CSG_ORCH_RUN_RUNNING     = 2,
	CSG_ORCH_RUN_CANCELING   = 3,
	CSG_ORCH_RUN_BUSY        = 4
} csg_orch_run_status_t;

/* Exact CortexStepStatus from parity/reverse/bundles/main.js L1013 */
typedef enum csg_orch_step_status {
	CSG_ORCH_STEP_UNSPECIFIED = 0,
	CSG_ORCH_STEP_PENDING     = 1,
	CSG_ORCH_STEP_RUNNING     = 2,
	CSG_ORCH_STEP_DONE        = 3,
	CSG_ORCH_STEP_INVALID     = 4,
	CSG_ORCH_STEP_CLEARED     = 5,
	CSG_ORCH_STEP_CANCELED    = 6,
	CSG_ORCH_STEP_ERROR       = 7,
	CSG_ORCH_STEP_GENERATING  = 8,
	CSG_ORCH_STEP_WAITING     = 9,
	CSG_ORCH_STEP_QUEUED      = 11,
	CSG_ORCH_STEP_INTERRUPTED = 12
} csg_orch_step_status_t;

/* Exact CortexStepType values from parity/reverse/bundles/main.js L1027-L1031 */
typedef enum csg_orch_step_type {
	CSG_ORCH_STYPE_UNSPECIFIED       = 0,
	CSG_ORCH_STYPE_DUMMY             = 1,
	CSG_ORCH_STYPE_FINISH            = 2,
	CSG_ORCH_STYPE_PLAN_INPUT        = 3,
	CSG_ORCH_STYPE_CODE_ACTION       = 5,
	CSG_ORCH_STYPE_GREP_SEARCH       = 7,
	CSG_ORCH_STYPE_VIEW_FILE         = 8,
	CSG_ORCH_STYPE_LIST_DIRECTORY    = 9,
	CSG_ORCH_STYPE_USER_INPUT        = 14,
	CSG_ORCH_STYPE_PLANNER_RESPONSE  = 15,
	CSG_ORCH_STYPE_ERROR_MESSAGE     = 17,
	CSG_ORCH_STYPE_RUN_COMMAND       = 21,
	CSG_ORCH_STYPE_CHECKPOINT        = 23,
	CSG_ORCH_STYPE_FIND              = 25,
	CSG_ORCH_STYPE_SEARCH_WEB        = 33,
	CSG_ORCH_STYPE_MCP_TOOL          = 38,
	CSG_ORCH_STYPE_FILE_CHANGE       = 86,
	CSG_ORCH_STYPE_EPHEMERAL_MESSAGE = 90,
	CSG_ORCH_STYPE_SYSTEM_MESSAGE    = 101,
	CSG_ORCH_STYPE_INVOKE_SUBAGENT   = 127,
	CSG_ORCH_STYPE_GENERIC           = 132,
	CSG_ORCH_STYPE_ASK_QUESTION      = 138
} csg_orch_step_type_t;

/* Exact streaming phases from main.js L13447-L13453 and ipc_channels.json */
typedef enum csg_orch_phase {
	CSG_ORCH_PHASE_IDLE              = 0,
	CSG_ORCH_PHASE_LOADING           = 1,
	CSG_ORCH_PHASE_THINKING          = 2,
	CSG_ORCH_PHASE_THINKING_ELLIPSIS = 3,
	CSG_ORCH_PHASE_WORKING           = 4
} csg_orch_phase_t;

/* Local Permissions presets from parity/dom/menus/diffs/10_execution_mode_menu.json */
typedef enum csg_orch_perm_preset {
	CSG_ORCH_PERM_REQUEST_REVIEW = 0,
	CSG_ORCH_PERM_AUTO           = 1,
	CSG_ORCH_PERM_TURBO          = 2
} csg_orch_perm_preset_t;

/* StartCascadeRequest */
typedef struct csg_orch_start_req {
	char     cascade_id[CSG_ORCH_ID_MAX];
	char     parent_cascade_id[CSG_ORCH_ID_MAX];
	char     workspace_uri[CSG_ORCH_PATH_MAX];
	char     model_id[CSG_ORCH_MODEL_MAX];
	uint8_t  provider_id;
	uint8_t  perm_preset;
} csg_orch_start_req_t;

/* StartCascadeResponse */
typedef struct csg_orch_start_ack {
	char     cascade_id[CSG_ORCH_ID_MAX];
	char     trajectory_id[CSG_ORCH_ID_MAX];
	uint8_t  status;
	uint8_t  ok;
} csg_orch_start_ack_t;

/* SendUserCascadeMessageRequest */
typedef struct csg_orch_send_msg_req {
	char     cascade_id[CSG_ORCH_ID_MAX];
	char     model_id[CSG_ORCH_MODEL_MAX];
	char     text[CSG_ORCH_TEXT_MAX];
	uint32_t turn_id;
	uint8_t  provider_id;
	uint8_t  perm_preset;
} csg_orch_send_msg_req_t;

/* HandleCascadeUserInteractionRequest */
typedef struct csg_orch_interaction_req {
	char     cascade_id[CSG_ORCH_ID_MAX];
	char     trajectory_id[CSG_ORCH_ID_MAX];
	uint32_t step_index;
	uint8_t  approved;
	char     reason[CSG_ORCH_SHORT_MAX];
} csg_orch_interaction_req_t;

/* CancelCascadeInvocation / ForceStopCascadeTree */
typedef struct csg_orch_cancel_req {
	char     cascade_id[CSG_ORCH_ID_MAX];
	uint8_t  force_stop_tree;
} csg_orch_cancel_req_t;

/* RevertToCascadeStep */
typedef struct csg_orch_revert_req {
	char     cascade_id[CSG_ORCH_ID_MAX];
	uint32_t step_index;
} csg_orch_revert_req_t;

/* AgentStateUpdate (mirrors Kda/Jda in main.js L1196-L1206) */
typedef struct csg_orch_state_update {
	char     conversation_id[CSG_ORCH_ID_MAX];
	char     trajectory_id[CSG_ORCH_ID_MAX];
	char     parent_cascade_id[CSG_ORCH_ID_MAX];
	char     subagent_id[CSG_ORCH_ID_MAX];
	uint8_t  status;           /* csg_orch_run_status_t */
	uint8_t  phase;            /* csg_orch_phase_t */
	uint8_t  fully_idle;
	uint8_t  needs_attention;
	uint8_t  is_delta;
	uint8_t  provider_id;
	uint8_t  account_role;
	uint8_t  quota_pct;        /* 0..100 */
	uint32_t turn_id;
	uint32_t seq;
	uint32_t step_index;
	uint16_t step_type;        /* csg_orch_step_type_t */
	uint8_t  step_status;      /* csg_orch_step_status_t */
	uint8_t  generic_tool_id;
	int32_t  error_code;
	uint32_t diff_additions;
	uint32_t diff_deletions;
	char     model_id[CSG_ORCH_MODEL_MAX];
	char     account_email[CSG_ORCH_MODEL_MAX];
	char     tool_name[CSG_ORCH_TOOL_NAME_MAX];
	char     tool_call_id[CSG_ORCH_ID_MAX];
	char     tool_summary[CSG_ORCH_SHORT_MAX];
	char     tool_args[CSG_ORCH_SHORT_MAX];
	char     tool_result[CSG_ORCH_SHORT_MAX];
	char     text[CSG_ORCH_TEXT_MAX];
	char     thinking[CSG_ORCH_SHORT_MAX];
	char     thought_signature[CSG_ORCH_SHORT_MAX];
	char     diff_path[CSG_ORCH_PATH_MAX];
	char     diff_hunk[CSG_ORCH_HUNK_MAX];
	char     error_message[CSG_ORCH_SHORT_MAX];
} csg_orch_state_update_t;

/* Tagged union for all orchestrator wire frames */
typedef struct csg_orch_frame {
	csg_orch_msg_type_t type;
	union {
		csg_orch_start_req_t       start_req;
		csg_orch_start_ack_t       start_ack;
		csg_orch_send_msg_req_t    send_msg;
		csg_orch_state_update_t    update;
		csg_orch_interaction_req_t interaction;
		csg_orch_cancel_req_t      cancel;
		csg_orch_revert_req_t      revert;
	} u;
} csg_orch_frame_t;

/* String name tables matching parity/reverse/bundles/main.js */
const char *csg_orch_run_status_name(csg_orch_run_status_t status);
const char *csg_orch_step_status_name(csg_orch_step_status_t status);
const char *csg_orch_step_type_name(csg_orch_step_type_t type);
const char *csg_orch_phase_name(csg_orch_phase_t phase);
const char *csg_orch_perm_preset_name(csg_orch_perm_preset_t preset);

/*
 * Verbatim streaming phase & thinking/thought label formatter grounded in
 * parity/assets/fetched/i18n/en.json (keys 1804094464324927487,
 * 5961430860466365337, 184321626656491481, 1510378428836716751) and
 * parity/reverse/bundles/main.js L13447-L13453.
 */
size_t csg_orch_format_phase_label(
	csg_orch_phase_t phase,
	uint32_t elapsed_sec,
	bool completed_thinking,
	char *out,
	size_t cap
);

/* Zero-allocation binary wire codec */
size_t csg_orch_frame_encode(uint8_t *out, size_t cap, const csg_orch_frame_t *frame);
bool   csg_orch_frame_decode(const uint8_t *buf, size_t len, csg_orch_frame_t *out);

/* Zero-allocation NDJSON event formatter with stock main.js field names */
size_t csg_orch_update_to_json(const csg_orch_state_update_t *u, char *out, size_t cap);

#ifdef __cplusplus
}
#endif

#endif /* CSG_ORCHESTRATOR_PROTO_H */
