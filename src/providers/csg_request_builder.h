#ifndef CSG_REQUEST_BUILDER_H
#define CSG_REQUEST_BUILDER_H

#include "providers/csg_provider.h"

#include <stddef.h>

typedef enum csg_request_purpose {
    CSG_REQ_PURPOSE_IDE = 0,
    CSG_REQ_PURPOSE_INFERENCE = 1
} csg_request_purpose_t;

typedef struct csg_built_request {
    csg_provider_id_t provider;
    char url[512];
    csg_header_list_t headers;
    bool is_oauth;
    char session_id[64];
    char turn_id[64];
    char billing_system_block[256];
    bool has_account_binding;
    csg_account_role_t account_role;
    bool used_rotation;
    char account_id[CSG_ACCT_ID_LEN];
    char account_email[CSG_ACCT_EMAIL_LEN];
} csg_built_request_t;

/*
 * Builds the exact ordered HTTP header list and endpoint URL for a provider,
 * matching the captured first-party client wire profile (exact header names,
 * casing, order, auth mode, streaming flags, and caching headers).
 * Returns 0 on success, -1 on invalid arguments.
 */
int csg_build_request(
    csg_provider_id_t provider,
    const csg_request_ctx_t *ctx,
    csg_built_request_t *out
);

/*
 * Account-aware request builder bound to the single-primary account model:
 * - CSG_REQ_PURPOSE_IDE strictly calls csg_accounts_select_for_ide() and
 *   refuses rotation-only accounts (fails with -1 if no primary is set).
 * - CSG_REQ_PURPOSE_INFERENCE calls csg_accounts_select_for_inference() and
 *   records the selected account's role, id, email, and used_rotation flag.
 */
int csg_build_request_for_account(
    csg_provider_id_t provider,
    const csg_request_ctx_t *ctx,
    csg_request_purpose_t purpose,
    csg_account_store_t *accounts,
    int64_t now_sec,
    csg_built_request_t *out
);

/*
 * Builds the local Antigravity language_server UI bootstrap mint request
 * (POST http[s]://127.0.0.1:<ls_port>/auth/mint) matching
 * parity/reverse/asar/dist/authBootstrap.js:138-167:
 * exact headers Content-Type, Content-Length, x-codeium-csrf-token, and
 * explicitly omits Origin (unexpected Origin returns HTTP 403).
 * Set use_tls=false when discovery reports httpsPort==0 and httpPort>0.
 */
int csg_build_antigravity_auth_mint_request_ex(
    uint16_t ls_port,
    const char *csrf_token,
    bool use_tls,
    csg_built_request_t *out
);

/* Wrapper keeping existing callers on https://. */
int csg_build_antigravity_auth_mint_request(
    uint16_t ls_port,
    const char *csrf_token,
    csg_built_request_t *out
);

/*
 * Builds a ConnectRPC request against the local Antigravity language_server
 * (e.g. /exa.language_server_pb.LanguageServerService/<Method>) with exact
 * Connect-Protocol-Version: 1 and x-codeium-csrf-token headers.
 * When is_stream is true, uses Connect streaming Content-Type
 * ("application/connect+proto" or "application/connect+json").
 * Set use_tls=false when discovery reports httpsPort==0 and httpPort>0.
 */
int csg_build_antigravity_connect_rpc_request_ex(
    uint16_t ls_port,
    const char *rpc_path,
    const char *csrf_token,
    bool use_protobuf,
    bool is_stream,
    bool use_tls,
    csg_built_request_t *out
);

/* Wrapper keeping existing callers on unary https://. */
int csg_build_antigravity_connect_rpc_request(
    uint16_t ls_port,
    const char *rpc_path,
    const char *csrf_token,
    bool use_protobuf,
    csg_built_request_t *out
);

/*
 * Builds the exact 1:1 Antigravity v1internal wire JSON envelope with zero
 * extra/invented fields:
 * {"project":"...","requestId":"...","model":"...","userAgent":"antigravity","requestType":"agent","request":<request_body_json>}
 */
int csg_build_ag_envelope_json(
    const char *project,
    const char *request_id,
    const char *model,
    const char *request_body_json,
    char *out_buf,
    size_t out_cap
);

/* Convenience helper to find a header by exact case-sensitive name. */
const char *csg_header_list_find_exact(const csg_header_list_t *list, const char *name);

#endif
