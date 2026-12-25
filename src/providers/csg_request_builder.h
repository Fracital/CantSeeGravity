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

/* Convenience helper to find a header by exact case-sensitive name. */
const char *csg_header_list_find_exact(const csg_header_list_t *list, const char *name);

#endif
