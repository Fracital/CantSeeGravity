#ifndef CSG_ACCOUNT_DISPATCH_H
#define CSG_ACCOUNT_DISPATCH_H

#include "csg_accounts.h"
#include "../providers/csg_request_builder.h"

#include <stdbool.h>
#include <stdint.h>

/*
 * End-to-end plumbing between the C11 accounts model (CSG_ROLE_PRIMARY vs
 * CSG_ROLE_ROTATION) and the first-party OAuth request builder.
 *
 * Contract:
 *   - csg_dispatch_build_ide_request(): ALWAYS selects CSG_ROLE_PRIMARY for
 *     IDE behaviors (remote sessions, harness identity, request attribution,
 *     settings sync). Never uses a rotation-only account.
 *   - csg_dispatch_build_inference_request(): selects CSG_ROLE_PRIMARY when
 *     healthy above quota_floor_pct, otherwise rotates across CSG_ROLE_ROTATION
 *     accounts without mutating or replacing the primary account.
 */

typedef const char *(*csg_token_lookup_fn)(const csg_account_t *acct, void *user_data);

typedef struct csg_dispatch_result {
    csg_selection_result_t selection;
    csg_built_request_t request;
    bool ok;
} csg_dispatch_result_t;

bool csg_dispatch_build_ide_request(
    const csg_account_store_t *store,
    csg_provider_id_t provider,
    const csg_request_ctx_t *base_ctx,
    csg_token_lookup_fn token_fn,
    void *token_ud,
    csg_dispatch_result_t *out
);

bool csg_dispatch_build_inference_request(
    csg_account_store_t *store,
    csg_provider_id_t provider,
    const csg_request_ctx_t *base_ctx,
    int64_t now_sec,
    csg_token_lookup_fn token_fn,
    void *token_ud,
    csg_dispatch_result_t *out
);

#endif /* CSG_ACCOUNT_DISPATCH_H */
