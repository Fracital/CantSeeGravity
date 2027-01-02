#ifndef CSG_ORCHESTRATOR_H
#define CSG_ORCHESTRATOR_H

/*
 * CantSeeGravity C11 Agent Orchestrator, Subagent Tree & Chat Runtime.
 *
 * Pure ISO C11, zero heap allocations on the hot path, zero idle timers.
 * Connects over @web's CSG1 transport (src/net/csg_transport.h), resolves
 * provider-native tool names via @oauth (src/adapter/csg_tool_adapter.h,
 * src/providers/csg_provider.h), selects primary/rotation accounts via
 * @infra (src/accounts/csg_accounts.h), and appends turn records to
 * @sync (src/sync/csg_sync.h).
 */

#include "accounts/csg_accounts.h"
#include "net/csg_transport.h"
#include "orchestrator/csg_orch_adapter_bridge.h"
#include "orchestrator/csg_orchestrator_proto.h"
#include "sync/csg_sync.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define CSG_ORCH_MAX_STEPS      32u
#define CSG_ORCH_MAX_DIFFS      16u
#define CSG_ORCH_MAX_SUBAGENTS  12u
#define CSG_ORCH_MAX_QUEUE      64u
#define CSG_ORCH_MAX_SCRIPT     16u
#define CSG_ORCH_MAX_CONVS      16u

/* Page/pane state matching main.js L1689, L4809-L4818 (homePane / newConversationPanes / conversationPanes) */
typedef enum csg_orch_page_kind {
	CSG_ORCH_PAGE_HOME             = 0,
	CSG_ORCH_PAGE_NEW_CONVERSATION = 1,
	CSG_ORCH_PAGE_CONVERSATION     = 2
} csg_orch_page_kind_t;

/*
 * OrchestratorModelRoles (parity/reverse/bundles/main.js L274, L1683):
 * coordinator ("orchestratorModel"), executor ("orchestratorExecutorModel"),
 * and subagent model assignments with validation.
 */
typedef struct csg_orch_model_roles {
	char    orchestrator_model[CSG_ORCH_MODEL_MAX];
	char    executor_model[CSG_ORCH_MODEL_MAX];
	char    subagent_model[CSG_ORCH_MODEL_MAX];
	uint8_t coordinator_provider;
	uint8_t executor_provider;
	uint8_t subagent_provider;
} csg_orch_model_roles_t;

/*
 * Per-conversation orchestrator binding (parity/reverse/bundles/main.js L5165
 * orchestratorByConversation): binds and restores independent role/model/mode
 * state per conversationId without heap allocation.
 */
typedef struct csg_orch_conv_binding {
	bool                    in_use;
	char                    conversation_id[CSG_ORCH_ID_MAX];
	csg_orch_model_roles_t  roles;
	csg_orch_perm_preset_t  perm_preset;
	csg_orch_page_kind_t    page_kind;
	uint32_t                last_turn_id;
} csg_orch_conv_binding_t;

typedef struct csg_orch_conv_registry {
	csg_orch_conv_binding_t slots[CSG_ORCH_MAX_CONVS];
	uint32_t                count;
} csg_orch_conv_registry_t;

/* Role/turn routing target for orchestratorExecutorModel dispatch */
typedef enum csg_orch_dispatch_role {
	CSG_ORCH_ROLE_COORDINATOR = 0,
	CSG_ORCH_ROLE_EXECUTOR    = 1,
	CSG_ORCH_ROLE_SUBAGENT    = 2
} csg_orch_dispatch_role_t;

typedef struct csg_orch_dispatch_target {
	uint8_t     provider_id;
	const char *model_id;
	char        session_uuid[37];
	char        user_agent[160];
} csg_orch_dispatch_target_t;

/* Client-side reduced step record (matches trajectorySlice.stepsInSlice) */
typedef struct csg_orch_step {
	uint32_t               step_index;
	uint32_t               turn_id;
	csg_orch_step_type_t   step_type;
	csg_orch_step_status_t step_status;
	uint8_t                generic_tool_id;
	bool                   needs_attention;
	char                   tool_name[CSG_ORCH_TOOL_NAME_MAX];
	char                   tool_call_id[CSG_ORCH_ID_MAX];
	char                   tool_summary[CSG_ORCH_SHORT_MAX];
	char                   tool_args[CSG_ORCH_SHORT_MAX];
	char                   tool_result[CSG_ORCH_SHORT_MAX];
	char                   text[CSG_ORCH_TEXT_MAX];
	char                   thinking[CSG_ORCH_SHORT_MAX];
	char                   thought_signature[CSG_ORCH_SHORT_MAX];
	char                   subagent_id[CSG_ORCH_ID_MAX];
	char                   error_message[CSG_ORCH_SHORT_MAX];
} csg_orch_step_t;

/* Client-side reduced file diff record (matches trajectoryFileDiffs) */
typedef struct csg_orch_diff {
	char     path[CSG_ORCH_PATH_MAX];
	uint32_t additions;
	uint32_t deletions;
	char     hunk[CSG_ORCH_HUNK_MAX];
} csg_orch_diff_t;

/* Client-side subagent tree node (matches SubagentNode / kCa sort buckets) */
typedef struct csg_orch_subagent {
	char                  cascade_id[CSG_ORCH_ID_MAX];
	char                  parent_cascade_id[CSG_ORCH_ID_MAX];
	csg_orch_run_status_t status;
	bool                  needs_attention;
	bool                  killed;
	uint32_t              step_count;
	char                  last_summary[CSG_ORCH_SHORT_MAX];
} csg_orch_subagent_t;

/* Client event callback fired on every incoming AgentStateUpdate */
typedef void (*csg_orch_update_cb_t)(const csg_orch_state_update_t *update, void *user_data);

/* Client-side orchestrator controller (drives chat UI or headless harness) */
typedef struct csg_orch_client {
	csg_transport_t      *transport;
	csg_orch_update_cb_t  on_update;
	void                 *on_update_ud;

	csg_orch_page_kind_t  page_kind;

	char                  conversation_id[CSG_ORCH_ID_MAX];
	char                  trajectory_id[CSG_ORCH_ID_MAX];
	char                  model_id[CSG_ORCH_MODEL_MAX];
	char                  account_email[CSG_ORCH_MODEL_MAX];
	uint8_t               provider_id;
	csg_orch_perm_preset_t perm_preset;
	csg_orch_run_status_t status;
	csg_orch_phase_t      phase;
	bool                  fully_idle;
	bool                  started;
	uint32_t              next_turn_id;
	uint32_t              updates_received;
	uint32_t              pending_approval_step;
	bool                  has_pending_approval;
	char                  pending_approval_cascade[CSG_ORCH_ID_MAX];

	csg_orch_step_t       steps[CSG_ORCH_MAX_STEPS];
	uint32_t              step_count;

	csg_orch_diff_t       diffs[CSG_ORCH_MAX_DIFFS];
	uint32_t              diff_count;

	csg_orch_subagent_t   subagents[CSG_ORCH_MAX_SUBAGENTS];
	uint32_t              subagent_count;
} csg_orch_client_t;

/* Scriptable action step executed by the server runtime during a turn */
typedef enum csg_orch_action_kind {
	CSG_ORCH_ACT_THINK      = 1,
	CSG_ORCH_ACT_TOOL       = 2,
	CSG_ORCH_ACT_FILE_DIFF  = 3,
	CSG_ORCH_ACT_SUBAGENT   = 4,
	CSG_ORCH_ACT_TEXT_CHUNK = 5,
	CSG_ORCH_ACT_ERROR      = 6
} csg_orch_action_kind_t;

typedef struct csg_orch_action {
	csg_orch_action_kind_t kind;
	uint8_t                tool_id;
	bool                   require_approval;
	int32_t                error_code;
	uint32_t               diff_additions;
	uint32_t               diff_deletions;
	char                   arg_key[48];
	char                   arg_val[CSG_ORCH_SHORT_MAX];
	char                   summary[CSG_ORCH_SHORT_MAX];
	char                   result[CSG_ORCH_SHORT_MAX];
	char                   path[CSG_ORCH_PATH_MAX];
	char                   hunk[CSG_ORCH_HUNK_MAX];
	char                   text[CSG_ORCH_TEXT_MAX];
	char                   thought_signature[CSG_ORCH_SHORT_MAX];
	char                   subagent_id[CSG_ORCH_ID_MAX];
} csg_orch_action_t;

/* Optional custom tool executor callback on the server */
typedef bool (*csg_orch_tool_exec_fn)(
	uint8_t provider_id,
	const csg_orch_native_tool_t *native_call,
	char *result_out,
	size_t result_cap,
	void *user_data
);

/* Server-side orchestrator runtime */
typedef struct csg_orch_server {
	csg_transport_t       *transport;
	csg_account_store_t   *accounts;
	csg_sync_state_t      *sync;
	csg_orch_tool_exec_fn  tool_exec;
	void                  *tool_exec_ud;

	char                   cascade_id[CSG_ORCH_ID_MAX];
	char                   trajectory_id[CSG_ORCH_ID_MAX];
	char                   workspace_uri[CSG_ORCH_PATH_MAX];
	char                   model_id[CSG_ORCH_MODEL_MAX];
	char                   active_account_id[CSG_ACCT_ID_LEN];
	char                   active_account_email[CSG_ORCH_MODEL_MAX];
	uint8_t                active_account_role;
	uint8_t                active_quota_pct;
	uint8_t                provider_id;
	csg_orch_perm_preset_t perm_preset;

	csg_orch_run_status_t  status;
	csg_orch_phase_t       phase;
	bool                   fully_idle;
	bool                   waiting_approval;
	uint32_t               waiting_step_index;
	char                   waiting_cascade_id[CSG_ORCH_ID_MAX];

	uint32_t               active_turn_id;
	uint32_t               next_step_index;
	uint32_t               update_seq;

	/* Active turn action plan (zero-allocation fixed array) */
	csg_orch_action_t      script[CSG_ORCH_MAX_SCRIPT];
	uint32_t               script_len;
	uint32_t               script_cursor;
	bool                   turn_active;
	bool                   has_custom_script;

	/* Tracked active subagent during INVOKE_SUBAGENT */
	bool                   subagent_active;
	char                   subagent_id[CSG_ORCH_ID_MAX];
	uint32_t               subagent_step_index;
	uint8_t                subagent_stage;

	/* Bounded outbound update queue so transport backpressure never drops frames */
	csg_orch_frame_t       out_queue[CSG_ORCH_MAX_QUEUE];
	uint32_t               out_head;
	uint32_t               out_tail;
	uint32_t               out_count;

	/* Metrics */
	uint32_t              turns_completed;
	uint32_t              turns_canceled;
	uint32_t              turns_errored;
	uint32_t              approvals_granted;
	uint32_t              approvals_denied;

	/* OrchestratorModelRoles + per-conversation binding registry */
	csg_orch_model_roles_t   roles;
	csg_orch_conv_registry_t conv_bindings;
} csg_orch_server_t;

/* --- OrchestratorModelRoles & orchestratorByConversation API --- */

void csg_orch_roles_init_default(csg_orch_model_roles_t *roles);
bool csg_orch_roles_validate(const csg_orch_model_roles_t *roles);

void csg_orch_conv_registry_init(csg_orch_conv_registry_t *reg);
bool csg_orch_conv_bind(
	csg_orch_conv_registry_t *reg,
	const char *conversation_id,
	const csg_orch_model_roles_t *roles,
	csg_orch_perm_preset_t perm_preset,
	csg_orch_page_kind_t page_kind
);
const csg_orch_conv_binding_t *csg_orch_conv_restore(
	const csg_orch_conv_registry_t *reg,
	const char *conversation_id
);

/* Routes coordinator / executor / subagent turns and formats harness session + UA */
bool csg_orch_dispatch_for_role(
	const csg_orch_model_roles_t *roles,
	const char *conversation_id,
	csg_orch_dispatch_role_t role,
	csg_orch_dispatch_target_t *out
);

/* --- Client API --- */

void csg_orch_client_init(
	csg_orch_client_t *c,
	csg_transport_t *transport,
	csg_orch_update_cb_t on_update,
	void *user_data
);

csg_err_t csg_orch_client_start_cascade(
	csg_orch_client_t *c,
	const char *cascade_id,
	const char *workspace_uri,
	uint8_t provider_id,
	const char *model_id,
	csg_orch_perm_preset_t perm_preset
);

csg_err_t csg_orch_client_send_message(
	csg_orch_client_t *c,
	const char *text
);

csg_err_t csg_orch_client_respond_interaction(
	csg_orch_client_t *c,
	const char *cascade_id,
	uint32_t step_index,
	bool approved,
	const char *reason
);

csg_err_t csg_orch_client_cancel(
	csg_orch_client_t *c,
	bool force_stop_tree
);

csg_err_t csg_orch_client_revert_step(
	csg_orch_client_t *c,
	uint32_t step_index
);

/* DeleteAgentMessage parity: removes step_index from client step slice with bounds checks */
csg_err_t csg_orch_delete_agent_message(
	csg_orch_client_t *c,
	uint32_t step_index
);

/* Incremental SSE delta parser (handles split \n\n and \r\n\r\n frames and [DONE]) */
#define CSG_ORCH_SSE_BUF_MAX   16384u
#define CSG_ORCH_SSE_SIG_MAX   256u
#define CSG_ORCH_SSE_CALL_MAX  1024u

typedef struct csg_orch_sse_delta {
	bool has_text;
	bool has_thought_signature;
	bool has_function_call;
	bool is_done;
	char text[CSG_ORCH_TEXT_MAX];
	char thought_signature[CSG_ORCH_SSE_SIG_MAX];
	char function_call_name[CSG_ORCH_TOOL_NAME_MAX];
	char function_call_args[CSG_ORCH_SSE_CALL_MAX];
} csg_orch_sse_delta_t;

typedef void (*csg_orch_sse_delta_cb_t)(const csg_orch_sse_delta_t *delta, void *user_data);

typedef struct csg_orch_sse_parser {
	char                    buf[CSG_ORCH_SSE_BUF_MAX];
	size_t                  len;
	bool                    done;
	uint32_t                events_parsed;
	csg_orch_sse_delta_cb_t on_delta;
	void                   *user_data;
} csg_orch_sse_parser_t;

void csg_orch_sse_parser_init(
	csg_orch_sse_parser_t *p,
	csg_orch_sse_delta_cb_t on_delta,
	void *user_data
);

/* Returns number of complete SSE events emitted in this call, or -1 on error/overflow. */
int csg_orch_sse_feed_chunk(
	csg_orch_sse_parser_t *p,
	const char *chunk,
	size_t chunk_len
);

/* Page navigation & folder/branch prompt visibility (ONLY on new_conversation) */
void csg_orch_client_set_page(csg_orch_client_t *c, csg_orch_page_kind_t page);
bool csg_orch_client_show_folder_branch_prompt(const csg_orch_client_t *c);

/* Drains incoming frames from transport and reduces them via Kda/Jda logic */
int csg_orch_client_poll(csg_orch_client_t *c, uint64_t now_ms);

/* --- Server API --- */

void csg_orch_server_init(
	csg_orch_server_t *s,
	csg_transport_t *transport,
	csg_account_store_t *accounts,
	csg_sync_state_t *sync,
	csg_orch_tool_exec_fn tool_exec,
	void *tool_exec_ud
);

/*
 * Optional: configure a deterministic action plan for the next turn.
 * If not set, the server synthesizes a live provider-aware plan from the
 * user prompt (thinking -> native tool call -> diff -> streamed response).
 */
void csg_orch_server_set_turn_script(
	csg_orch_server_t *s,
	const csg_orch_action_t *actions,
	uint32_t count
);

/*
 * Polls incoming RPC frames, advances the active turn by one step, and flushes
 * queued AgentStateUpdate frames over the CSG1 transport. Zero idle timers.
 */
int csg_orch_server_step(csg_orch_server_t *s, uint64_t now_ms);

#ifdef __cplusplus
}
#endif

#endif /* CSG_ORCHESTRATOR_H */
