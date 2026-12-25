#ifndef CSG_AUTH_CONNECTRPC_H
#define CSG_AUTH_CONNECTRPC_H

/*
 * ConnectRPC + Protobuf3 server handlers for the 27 JS-called Auth, OAuth,
 * Plugin-Auth, Model-Catalog, and Quota RPCs on
 * /exa.language_server_pb.LanguageServerService/<Method>.
 *
 * Every field number, wire type, and RPC path is decoded directly from the
 * embedded FileDescriptorProto at offset 0x9cfa5fa of /home/dev/.local/bin/agy
 * (third_party/jetski/language_server_pb/language_server.proto).
 *
 * Pure ISO C11, zero heap allocations, zero idle timers.
 */

#include "accounts/csg_accounts.h"
#include "adapter/csg_tool_adapter.h"
#include "net/csg_pb.h"
#include "providers/csg_oauth.h"
#include "providers/csg_provider.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define CSG_AUTH_RPC_COUNT          27u
#define CSG_AUTH_MAX_PLUGIN_ACCTS   16u
#define CSG_AUTH_MAX_MCP_SESSIONS   16u

typedef enum csg_auth_rpc_status {
    CSG_AUTH_RPC_OK              = 200,
    CSG_AUTH_RPC_INVALID_ARG     = 400,
    CSG_AUTH_RPC_NOT_FOUND       = 404,
    CSG_AUTH_RPC_UNIMPLEMENTED   = 501
} csg_auth_rpc_status_t;

typedef struct csg_plugin_auth_slot {
    bool in_use;
    char plugin[64];
    char provider[64];
    char account_id[64];
    char label[64];
    char identity[128];
    bool connected;
    bool is_default;
    bool sign_in_pending;
} csg_plugin_auth_slot_t;

typedef struct csg_mcp_oauth_slot {
    bool in_use;
    char server_name[64];
    char account[128];
    char auth_url[512];
    bool connected;
    uint32_t mode;
} csg_mcp_oauth_slot_t;

typedef struct csg_auth_rpc_state {
    csg_account_store_t *accounts;
    const csg_custom_model_registry_t *custom_models;
    int64_t now_sec;
    int64_t session_generation;
    bool login_active;
    uint32_t login_mode;
    char login_auth_url[1024];
    char last_auth_code[128];
    bool has_gemini_api_key;
    int32_t gemini_api_key_len;
    char gemini_api_key_suffix[8];
    char project_id[128];
    char location[64];
    char organization_name[128];
    csg_plugin_auth_slot_t plugin_accounts[CSG_AUTH_MAX_PLUGIN_ACCTS];
    csg_mcp_oauth_slot_t mcp_sessions[CSG_AUTH_MAX_MCP_SESSIONS];
    uint32_t requests_handled;
} csg_auth_rpc_state_t;

void csg_auth_rpc_state_init(
    csg_auth_rpc_state_t *st,
    csg_account_store_t *accounts,
    const csg_custom_model_registry_t *custom_models
);

/* Returns true if path is one of the 27 handled auth/OAuth/model ConnectRPCs. */
bool csg_auth_rpc_handles_path(const char *rpc_path);

/* Returns the i-th handled ConnectRPC path (0 <= idx < CSG_AUTH_RPC_COUNT). */
const char *csg_auth_rpc_path_at(size_t idx);

/*
 * Handles a unary ConnectRPC request (raw protobuf3 bytes per Connect-Protocol-Version: 1;
 * all 27 handled methods have server_streaming=false) and writes raw protobuf3
 * response bytes into resp_pb. Also accepts a 5-byte Connect envelope only via
 * csg_auth_rpc_dispatch_framed() for callers that wrap unary payloads.
 */
csg_auth_rpc_status_t csg_auth_rpc_dispatch(
    csg_auth_rpc_state_t *st,
    const char *rpc_path,
    const uint8_t *req_pb,
    size_t req_pb_len,
    uint8_t *resp_pb,
    size_t resp_pb_cap,
    size_t *out_resp_pb_len
);

#ifdef __cplusplus
}
#endif

#endif /* CSG_AUTH_CONNECTRPC_H */
