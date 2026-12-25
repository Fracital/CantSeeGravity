/*
 * Separate TU for provider/account benchmark so net/csg_proto.h and
 * providers/csg_provider.h (which both define csg_header_t) do not collide.
 */
#define _POSIX_C_SOURCE 200809L

#include "accounts/csg_accounts.h"
#include "providers/csg_provider.h"
#include "providers/csg_request_builder.h"

#include <stddef.h>
#include <stdint.h>
#include <string.h>
#include <time.h>

static uint64_t mono_ns(void) {
    struct timespec ts;
    clock_gettime(CLOCK_MONOTONIC, &ts);
    return (uint64_t)ts.tv_sec * 1000000000ULL + (uint64_t)ts.tv_nsec;
}

static csg_account_store_t g_accounts;
static csg_built_request_t g_built_req;

void csg_perf_bench_accounts_and_providers(
    double *out_accounts_ms,
    double *out_providers_ms,
    size_t *out_provider_count,
    size_t *out_headers_built,
    size_t *out_sizeof_account_store
) {
    uint64_t t0 = mono_ns();
    csg_accounts_init(&g_accounts);
    csg_accounts_add(&g_accounts, "acct-primary", "primary@example.com", "Primary", "primary", "antigravity", CSG_ROLE_PRIMARY, NULL);
    csg_accounts_add(&g_accounts, "acct-rot-1", "rot1@example.com", "Rot1", "rot1", "antigravity", CSG_ROLE_ROTATION, NULL);
    csg_accounts_add(&g_accounts, "acct-rot-2", "rot2@example.com", "Rot2", "rot2", "gemini-cli", CSG_ROLE_ROTATION, NULL);
    csg_accounts_add(&g_accounts, "acct-rot-3", "rot3@example.com", "Rot3", "rot3", "claude-code", CSG_ROLE_ROTATION, NULL);
    uint64_t t1 = mono_ns();
    *out_accounts_ms = (double)(t1 - t0) / 1e6;

    t0 = mono_ns();
    size_t provider_count = 0;
    for (int i = 0; i < (int)CSG_PROVIDER_COUNT; i++) {
        const csg_provider_spec_t *spec = csg_provider_get((csg_provider_id_t)i);
        if (spec && spec->slug) provider_count++;
    }
    csg_request_ctx_t rctx;
    memset(&rctx, 0, sizeof(rctx));
    rctx.access_token = "tok_bench_1234";
    rctx.auth_mode = CSG_AUTH_OAUTH;
    rctx.is_stream = true;
    rctx.model_id = "gemini-3.5-pro";
    rctx.cli_version = "2.43.1";
    rctx.os_name = "linux";
    csg_build_request(CSG_PROVIDER_ANTIGRAVITY, &rctx, &g_built_req);
    t1 = mono_ns();

    *out_providers_ms = (double)(t1 - t0) / 1e6;
    *out_provider_count = provider_count;
    *out_headers_built = g_built_req.headers.count;
    *out_sizeof_account_store = sizeof(csg_account_store_t);
}
