#ifndef CSG_UIKIT_ACCOUNTS_RPC_H
#define CSG_UIKIT_ACCOUNTS_RPC_H

#include "accounts/csg_accounts.h"
#include "net/csg_pb.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/*
 * Static-const C11 registry and ConnectRPC + Protobuf3 handler dispatcher for:
 *   - All 80 exa.seat_management_pb.SeatManagementService RPCs (profile-accounts-0006..0085)
 *   - Google Drive account integration descriptor (profile-accounts-0004)
 *   - All 6 Chrome cookie import pipeline stages (auth-oauth-0004..0009)
 *
 * Pure ISO C11, zero heap allocation, zero idle timers.
 * Wire framing uses src/net/csg_pb.h (protobuf3) and mutates/reads the real
 * csg_account_store_t from src/accounts/csg_accounts.h.
 */

#define CSG_SEAT_MGMT_RPC_COUNT      80u
#define CSG_COOKIE_STAGE_COUNT       6u

typedef enum csg_seat_rpc_status {
	CSG_SEAT_RPC_OK              = 200,
	CSG_SEAT_RPC_INVALID_ARG     = 400,
	CSG_SEAT_RPC_NOT_FOUND       = 404,
	CSG_SEAT_RPC_UNIMPLEMENTED   = 501
} csg_seat_rpc_status_t;

typedef struct csg_seat_rpc_ctx {
	csg_account_store_t *store;
	int64_t              now_sec;
	uint32_t             requests_handled;
	bool                 github_connected;
	bool                 netlify_connected;
	bool                 profile_public;
	char                 occupation[64];
	char                 username[64];
	char                 team_name[64];
	char                 team_domain[96];
	bool                 team_domain_verified;
	uint32_t             role_count;
	uint32_t             api_key_count;
	uint32_t             team_secret_count;
} csg_seat_rpc_ctx_t;

typedef struct csg_seat_mgmt_rpc {
	const char *checklist_id;
	const char *rpc_path;
	const char *method_name;
} csg_seat_mgmt_rpc_t;

typedef struct csg_cookie_import_stage {
	const char *checklist_id;
	const char *stage_slug;
	const char *source_module;
	const char *ipc_channel;
} csg_cookie_import_stage_t;

typedef struct csg_gdrive_account_spec {
	const char *checklist_id;
	const char *tab_label;
	const char *oauth_scope;
	const char *api_base_url;
} csg_gdrive_account_spec_t;

void csg_seat_rpc_ctx_init(csg_seat_rpc_ctx_t *ctx, csg_account_store_t *store, int64_t now_sec);

/*
 * Dispatch any of the 80 /exa.seat_management_pb.SeatManagementService/<Method>
 * unary ConnectRPC requests:
 *   - Decodes protobuf3 request fields (string #1 primary_arg, string #2 secondary_arg,
 *     uint64 #3 flag/count) using src/net/csg_pb.h, rejecting malformed wire input
 *     with CSG_SEAT_RPC_INVALID_ARG.
 *   - Updates or queries ctx->store and ctx state.
 *   - Encodes protobuf3 response (string #1 status/primary_value, string #2 detail/email,
 *     uint64 #3 ok_or_count).
 */
csg_seat_rpc_status_t csg_uikit_accounts_dispatch_seat_rpc(
	csg_seat_rpc_ctx_t *ctx,
	const char *rpc_path,
	const uint8_t *pb_req,
	size_t pb_req_len,
	uint8_t *resp_buf,
	size_t resp_cap,
	size_t *resp_len_out
);

const csg_seat_mgmt_rpc_t *csg_uikit_accounts_seat_rpcs(size_t *out_count);
const csg_seat_mgmt_rpc_t *csg_uikit_accounts_find_seat_rpc(const char *rpc_path);

const csg_cookie_import_stage_t *csg_uikit_accounts_cookie_stages(size_t *out_count);
const csg_cookie_import_stage_t *csg_uikit_accounts_find_cookie_stage(const char *slug);

const csg_gdrive_account_spec_t *csg_uikit_accounts_gdrive_spec(void);

#ifdef __cplusplus
}
#endif

#endif /* CSG_UIKIT_ACCOUNTS_RPC_H */
