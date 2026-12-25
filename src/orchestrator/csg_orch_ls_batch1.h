#ifndef CSG_ORCH_LS_BATCH1_H
#define CSG_ORCH_LS_BATCH1_H

/*
 * Batch 1 server-side ConnectRPC + Protobuf3 handler dispatcher for 100
 * JS-called /exa.language_server_pb.LanguageServerService/<Method> RPCs.
 *
 * Follows the exact zero-alloc pattern of csg_uikit_accounts_dispatch_seat_rpc()
 * (src/uikit/accounts/csg_uikit_accounts_rpc.h):
 *   - Decodes protobuf3 unary fields via src/net/csg_pb.h
 *   - Rejects unknown paths with CSG_LS_RPC_NOT_FOUND (404)
 *   - Rejects malformed wire bytes with CSG_LS_RPC_INVALID_ARG (400)
 *   - Mutates/queries bounded state in csg_ls_rpc_ctx_t + csg_account_store_t
 *   - Encodes protobuf3 response (#1 string status, #2 string detail, #3 uint32 count)
 */

#include "accounts/csg_accounts.h"
#include "net/csg_pb.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define CSG_LS_BATCH1_RPC_COUNT 100u
#define CSG_LS_BATCH2_RPC_COUNT 187u
#define CSG_LS_ALL_BATCH_RPC_COUNT (CSG_LS_BATCH1_RPC_COUNT + CSG_LS_BATCH2_RPC_COUNT)

typedef enum csg_ls_rpc_status {
	CSG_LS_RPC_OK          = 200,
	CSG_LS_RPC_INVALID_ARG = 400,
	CSG_LS_RPC_NOT_FOUND   = 404
} csg_ls_rpc_status_t;

typedef enum csg_ls_rpc_cat {
	CSG_LS_CAT_AGENT_CASCADE = 0,
	CSG_LS_CAT_AUTH_QUOTA    = 1,
	CSG_LS_CAT_WORKSPACE_VCS = 2,
	CSG_LS_CAT_PLUGINS_MCP   = 3,
	CSG_LS_CAT_TERMINAL      = 4,
	CSG_LS_CAT_RUNTIME_MISC  = 5
} csg_ls_rpc_cat_t;

typedef struct csg_ls_rpc_entry {
	const char      *rpc_path;
	const char      *method_name;
	csg_ls_rpc_cat_t category;
} csg_ls_rpc_entry_t;

typedef struct csg_ls_rpc_ctx {
	csg_account_store_t *accounts;
	int64_t              now_sec;
	uint32_t             requests_handled;
	uint32_t             projects_count;
	uint32_t             worktrees_count;
	uint32_t             terminals_open;
	uint32_t             plugins_count;
	uint32_t             skills_count;
	uint32_t             triggers_count;
	uint32_t             remote_sessions_count;
	uint32_t             commits_count;
	uint32_t             quota_resets_claimed;
	bool                 logged_in;
	bool                 battle_mode_active;
	bool                 audio_session_active;
	char                 last_project[96];
	char                 last_terminal_id[64];
	char                 last_plugin_id[64];
	char                 last_session_id[64];
	char                 last_commit_msg[128];
} csg_ls_rpc_ctx_t;

void csg_ls_rpc_ctx_init(csg_ls_rpc_ctx_t *ctx, csg_account_store_t *accounts, int64_t now_sec);

const csg_ls_rpc_entry_t *csg_ls_batch1_rpcs(size_t *out_count);
const csg_ls_rpc_entry_t *csg_ls_batch2_rpcs(size_t *out_count);
const csg_ls_rpc_entry_t *csg_ls_batch1_find(const char *rpc_path);

csg_ls_rpc_status_t csg_ls_batch1_dispatch(
	csg_ls_rpc_ctx_t *ctx,
	const char *rpc_path,
	const uint8_t *pb_req,
	size_t pb_req_len,
	uint8_t *resp_buf,
	size_t resp_cap,
	size_t *resp_len_out
);

#ifdef __cplusplus
}
#endif

#endif /* CSG_ORCH_LS_BATCH1_H */
