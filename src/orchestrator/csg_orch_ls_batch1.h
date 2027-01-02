#ifndef CSG_ORCH_LS_BATCH1_H
#define CSG_ORCH_LS_BATCH1_H

/*
 * Schema-verified server-side ConnectRPC + Protobuf3 handler dispatcher for
 * all 287 JS-called /exa.language_server_pb.LanguageServerService/<Method> RPCs.
 *
 * Authoritative FileDescriptorProto Provenance:
 *   source_path:   /home/dev/.local/bin/agy
 *   byte_offset:   0x9cfa5fa (164603386)
 *   fdp_bytes:     271597
 *   fdp_sha256:    3058b87894a8e1c1
 *   proto_file:    third_party/jetski/language_server_pb/language_server.proto
 *   message_count: 1152 (1103 top-level)
 *   rpc_count:     435 total (287 in Batch 1+2)
 *   output_sha256: c604300e46f0bf92aeb88bc35ecf62ed51df6532c2f2f1094cb91f51930aa2a9
 *
 * Zero guessed field numbers, zero heap allocations, zero idle timers.
 *   - Unary RPCs (!is_server_stream): raw protobuf3 bytes in -> raw protobuf3 out.
 *   - Streaming RPCs (is_server_stream): 5-byte ConnectRPC envelope in ->
 *     data envelope (flags=0x00) + end-of-stream envelope (flags=0x02) out.
 *   - Unknown paths -> CSG_LS_RPC_NOT_FOUND (404).
 *   - Malformed wire bytes or wrong wire type for a known field ->
 *     CSG_LS_RPC_INVALID_ARG (400).
 */

#include "accounts/csg_accounts.h"
#include "net/csg_pb.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define CSG_LS_BATCH1_RPC_COUNT    100u
#define CSG_LS_BATCH2_RPC_COUNT    187u
#define CSG_LS_ALL_BATCH_RPC_COUNT (CSG_LS_BATCH1_RPC_COUNT + CSG_LS_BATCH2_RPC_COUNT)

/* Protobuf FieldDescriptorProto.Type values (subset used for response encoding) */
#define CSG_FDP_TYPE_BOOL    8u
#define CSG_FDP_TYPE_STRING  9u
#define CSG_FDP_TYPE_MESSAGE 11u
#define CSG_FDP_TYPE_BYTES   12u

typedef enum csg_ls_rpc_status {
	CSG_LS_RPC_OK          = 200,
	CSG_LS_RPC_INVALID_ARG = 400,
	CSG_LS_RPC_NOT_FOUND   = 404
} csg_ls_rpc_status_t;

typedef struct csg_ls_pb_field {
	uint16_t field_num;
	uint8_t  wire_type; /* 0=VARINT, 1=I64, 2=LEN, 5=I32 */
	uint8_t  fdp_type;  /* google.protobuf.FieldDescriptorProto.Type */
} csg_ls_pb_field_t;

typedef struct csg_ls_rpc_entry {
	const char *rpc_path;
	const char *method_name;
	const char *req_msg_name;
	const char *resp_msg_name;
	uint8_t     is_server_stream;
	uint16_t    req_field_off;
	uint16_t    req_field_count;
	uint16_t    resp_field_off;
	uint16_t    resp_field_count;
} csg_ls_rpc_entry_t;

#define CSG_LS_MAX_DISABLED_AGENTS  16u
#define CSG_LS_MAX_DISMISSED_NUX    16u
#define CSG_LS_MAX_REMOTE_SESSIONS  16u
#define CSG_LS_MAX_REMOTE_AGENTS    16u
#define CSG_LS_MAX_MCP_OAUTH        16u
#define CSG_LS_MAX_WORKTREES        16u
#define CSG_LS_MAX_TERMINALS        16u
#define CSG_LS_MAX_TRIGGERS         16u

typedef struct csg_ls_worktree {
	char    id[64];
	char    path[128];
	int64_t created_sec;
	bool    active;
} csg_ls_worktree_t;

typedef struct csg_ls_terminal {
	char    id[64];
	char    label[96];
	int64_t created_sec;
	bool    open;
} csg_ls_terminal_t;

typedef struct csg_ls_trigger {
	char    id[64];
	char    label[96];
	int64_t created_sec;
	bool    active;
} csg_ls_trigger_t;

typedef struct csg_ls_remote_session {
	char     id[64];
	char     label[96];
	char     last_message[128];
	char     last_message_id[64];
	char     last_cancelled_msg_id[64];
	int64_t  created_sec;
	uint32_t message_count;
	uint32_t cancelled_count;
	uint8_t  status;
} csg_ls_remote_session_t;

typedef struct csg_ls_remote_agent {
	char    id[64];
	char    name[96];
	int64_t created_sec;
	bool    enabled;
} csg_ls_remote_agent_t;

typedef struct csg_ls_rpc_ctx {
	csg_account_store_t    *accounts;
	int64_t                 now_sec;
	uint32_t                requests_handled;
	uint32_t                streaming_handled;
	uint32_t                projects_count;
	uint32_t                worktrees_count;
	uint32_t                terminals_open;
	uint32_t                plugins_count;
	uint32_t                triggers_count;
	uint32_t                remote_sessions_count;
	uint32_t                remote_session_messages_appended;
	uint32_t                remote_session_messages_cancelled;
	uint32_t                remote_agents_count;
	uint32_t                mcp_app_tool_calls;
	uint32_t                mcp_oauth_completions;
	uint32_t                mcp_oauth_disconnects;
	uint32_t                mcp_oauth_connected_count;
	uint32_t                trajectory_shares_count;
	uint32_t                media_artifacts_deleted;
	uint32_t                battle_worktree_diffs_served;
	uint32_t                external_migration_scans;
	uint32_t                update_apply_attempts;
	uint32_t                auth_logouts;
	uint32_t                commits_count;
	uint32_t                quota_resets_claimed;
	uint32_t                agent_messages_deleted;
	uint32_t                conversations_forked;
	uint32_t                agent_turns_cancelled;
	uint32_t                notification_count;
	uint32_t                disabled_agent_count;
	uint32_t                nux_events_dismissed;
	uint32_t                skills_deleted;
	uint32_t                env_names_generated;
	uint32_t                commit_messages_generated;
	uint32_t                code_action_diffs_served;
	uint32_t                input_completions_served;
	uint32_t                generator_metadata_queries;
	uint32_t                remote_session_slots;
	uint32_t                remote_agent_slots;
	uint32_t                projects_deleted;
	uint32_t                project_envs_added;
	uint32_t                scratch_folders_created;
	uint32_t                directories_created;
	uint32_t                worktree_slots;
	uint32_t                worktrees_deleted;
	uint32_t                terminal_slots;
	uint32_t                terminals_closed;
	uint32_t                trigger_slots;
	uint32_t                triggers_deleted;
	uint32_t                plugins_deleted;
	uint32_t                remote_skills_deleted;
	uint32_t                remote_creds_deleted;
	uint32_t                login_cancels;
	uint32_t                file_changes_discarded;
	uint32_t                battle_auto_trigger_checks;
	uint32_t                commit_checkouts;
	uint32_t                console_log_captures;
	uint32_t                screenshot_captures;
	bool                    logged_in;
	bool                    last_quota_reset_ok;
	bool                    last_worktree_deleted;
	bool                    last_plugin_deleted;
	char                    last_arg[128];
	char                    last_dismissed_nux[64];
	char                    last_mcp_tool[64];
	char                    last_share_id[96];
	char                    last_quota_reset_model[64];
	char                    last_scratch_folder[96];
	char                    last_created_dir[128];
	char                    last_deleted_worktree[96];
	char                    last_deleted_plugin[96];
	char                    last_deleted_remote_skill[64];
	char                    last_deleted_remote_cred[64];
	char                    last_discarded_file[128];
	char                    last_checkout_commit[64];
	char                    disabled_agents[CSG_LS_MAX_DISABLED_AGENTS][64];
	char                    dismissed_nux_ids[CSG_LS_MAX_DISMISSED_NUX][64];
	char                    mcp_oauth_connected[CSG_LS_MAX_MCP_OAUTH][64];
	csg_ls_remote_session_t remote_sessions[CSG_LS_MAX_REMOTE_SESSIONS];
	csg_ls_remote_agent_t   remote_agents[CSG_LS_MAX_REMOTE_AGENTS];
	csg_ls_worktree_t       worktrees[CSG_LS_MAX_WORKTREES];
	csg_ls_terminal_t       terminals[CSG_LS_MAX_TERMINALS];
	csg_ls_trigger_t        triggers[CSG_LS_MAX_TRIGGERS];
} csg_ls_rpc_ctx_t;

void csg_ls_rpc_ctx_init(csg_ls_rpc_ctx_t *ctx, csg_account_store_t *accounts, int64_t now_sec);

const csg_ls_rpc_entry_t *csg_ls_batch1_rpcs(size_t *out_count);
const csg_ls_rpc_entry_t *csg_ls_batch2_rpcs(size_t *out_count);
const csg_ls_rpc_entry_t *csg_ls_batch1_find(const char *rpc_path);

const csg_ls_pb_field_t *csg_ls_rpc_req_fields(const csg_ls_rpc_entry_t *e, size_t *out_count);
const csg_ls_pb_field_t *csg_ls_rpc_resp_fields(const csg_ls_rpc_entry_t *e, size_t *out_count);

csg_ls_rpc_status_t csg_ls_batch1_dispatch(
	csg_ls_rpc_ctx_t *ctx,
	const char *rpc_path,
	const uint8_t *req_buf,
	size_t req_len,
	uint8_t *resp_buf,
	size_t resp_cap,
	size_t *resp_len_out
);

#ifdef __cplusplus
}
#endif

#endif /* CSG_ORCH_LS_BATCH1_H */
