#include "csg_account_dispatch.h"

#include <string.h>

static void copy_reason(char *dst, size_t cap, const char *src) {
    if (!dst || cap == 0) {
        return;
    }
    if (!src) {
        dst[0] = '\0';
        return;
    }
    size_t n = strlen(src);
    if (n >= cap) {
        n = cap - 1;
    }
    memcpy(dst, src, n);
    dst[n] = '\0';
}

bool csg_dispatch_build_ide_request(
    const csg_account_store_t *store,
    csg_provider_id_t provider,
    const csg_request_ctx_t *base_ctx,
    csg_token_lookup_fn token_fn,
    void *token_ud,
    csg_dispatch_result_t *out
) {
    if (!store || !base_ctx || !token_fn || !out) {
        return false;
    }
    memset(out, 0, sizeof(*out));
    out->selection.index = -1;

    const csg_account_t *primary = csg_accounts_select_for_ide(store);
    if (!primary || primary->role != CSG_ROLE_PRIMARY) {
        copy_reason(out->selection.reason, sizeof(out->selection.reason),
                    "no primary Google account configured for IDE behavior");
        return false;
    }

    const char *token = token_fn(primary, token_ud);
    if (!token || !token[0]) {
        copy_reason(out->selection.reason, sizeof(out->selection.reason),
                    "primary account token unavailable");
        return false;
    }

    csg_request_ctx_t ctx = *base_ctx;
    ctx.access_token = token;
    ctx.auth_mode = CSG_AUTH_OAUTH;

    if (csg_build_request(provider, &ctx, &out->request) != 0) {
        copy_reason(out->selection.reason, sizeof(out->selection.reason),
                    "request builder rejected primary IDE context");
        return false;
    }

    out->selection.account = primary;
    out->selection.index = store->primary_index;
    out->selection.used_rotation = false;
    copy_reason(out->selection.reason, sizeof(out->selection.reason),
                "bound strictly to primary Google account for IDE behavior");
    out->ok = true;
    return true;
}

bool csg_dispatch_build_inference_request(
    csg_account_store_t *store,
    csg_provider_id_t provider,
    const csg_request_ctx_t *base_ctx,
    int64_t now_sec,
    csg_token_lookup_fn token_fn,
    void *token_ud,
    csg_dispatch_result_t *out
) {
    if (!store || !base_ctx || !token_fn || !out) {
        return false;
    }
    memset(out, 0, sizeof(*out));

    out->selection = csg_accounts_select_for_inference(store, base_ctx->model_id, now_sec);
    if (!out->selection.account) {
        return false;
    }

    const char *token = token_fn(out->selection.account, token_ud);
    if (!token || !token[0]) {
        copy_reason(out->selection.reason, sizeof(out->selection.reason),
                    "selected account token unavailable");
        return false;
    }

    csg_request_ctx_t ctx = *base_ctx;
    ctx.access_token = token;
    ctx.auth_mode = CSG_AUTH_OAUTH;

    if (csg_build_request(provider, &ctx, &out->request) != 0) {
        copy_reason(out->selection.reason, sizeof(out->selection.reason),
                    "request builder rejected inference context");
        return false;
    }

    out->ok = true;
    return true;
}
