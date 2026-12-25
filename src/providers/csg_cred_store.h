#ifndef CSG_CRED_STORE_H
#define CSG_CRED_STORE_H

/*
 * Device-bound credential & session store for Antigravity remote connections
 * and first-party provider OAuth tokens (Gemini, Antigravity, Claude, MiniMax,
 * OpenCode, Freebuff).
 *
 * Security invariants enforced in C11 (zero heap allocations, zero idle timers):
 * 1. Tokens are bound to an explicit device_id and provider_id with hard expiry
 *    and immediate revocation (never reused across devices or after revoke).
 * 2. Web session cookies strictly emit HttpOnly; Secure; SameSite=Strict
 *    (or SameSite=Lax on OAuth redirect callback only) with Max-Age bound.
 * 3. URL & log sanitizer strips/rejects tokens in URLs, query strings,
 *    fragments (#t=, access_token=, code=, csrf=, _workstationAccessToken=,
 *    _cloudshellAccessToken=), DOM attributes, and log lines.
 * 4. Memory zeroing uses a volatile wipe (csg_secure_zero) before slot reuse
 *    or revocation so secrets never linger in stack/struct buffers.
 * 5. Never stores raw secrets in localStorage or unredacted JSON.
 */

#include "infra/csg_device_trust.h"
#include "providers/csg_provider.h"
#include "providers/csg_request_builder.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define CSG_CRED_MAX_SLOTS        32u
#define CSG_CRED_MAX_DEVICES      16u
#define CSG_CRED_DEVICE_ID_LEN    64u
#define CSG_CRED_TOKEN_LEN        256u
#define CSG_CRED_SCOPE_LEN        256u
#define CSG_CRED_FP_LEN           17u /* 16 hex chars + NUL (SHA-256 prefix) */

typedef enum csg_cred_err {
    CSG_CRED_OK = 0,
    CSG_CRED_ERR_INVALID_ARG = -1,
    CSG_CRED_ERR_DEVICE_UNTRUSTED = -2,
    CSG_CRED_ERR_DEVICE_REVOKED = -3,
    CSG_CRED_ERR_TOKEN_EXPIRED = -4,
    CSG_CRED_ERR_TOKEN_REVOKED = -5,
    CSG_CRED_ERR_DEVICE_MISMATCH = -6,
    CSG_CRED_ERR_NOT_FOUND = -7,
    CSG_CRED_ERR_FULL = -8,
    CSG_CRED_ERR_UNSAFE_URL = -9
} csg_cred_err_t;

typedef struct csg_cred_device_rec {
    bool in_use;
    char device_id[CSG_CRED_DEVICE_ID_LEN];
    char label[64];
    uint8_t pubkey_sha256[32];
    int64_t trusted_at_sec;
    int64_t revoked_at_sec;
    bool revoked;
} csg_cred_device_rec_t;

typedef struct csg_cred_slot {
    bool in_use;
    csg_provider_id_t provider;
    char account_id[CSG_ACCT_ID_LEN];
    char device_id[CSG_CRED_DEVICE_ID_LEN];
    char access_token[CSG_CRED_TOKEN_LEN];
    char refresh_token[CSG_CRED_TOKEN_LEN];
    char scopes[CSG_CRED_SCOPE_LEN];
    char fingerprint_hex[CSG_CRED_FP_LEN]; /* safe redacted ID for logs/UI */
    int64_t issued_at_sec;
    int64_t expires_at_sec;
    bool revoked;
} csg_cred_slot_t;

typedef struct csg_cred_store {
    csg_cred_device_rec_t devices[CSG_CRED_MAX_DEVICES];
    csg_cred_slot_t slots[CSG_CRED_MAX_SLOTS];
} csg_cred_store_t;

/* Constant-time wipe that cannot be optimized out by the compiler. */
void csg_secure_zero(void *ptr, size_t len);

/* Constant-time byte comparison (returns true iff equal). */
bool csg_consttime_eq(const uint8_t *a, const uint8_t *b, size_t len);

void csg_cred_store_init(csg_cred_store_t *store);
void csg_cred_store_wipe(csg_cred_store_t *store);

/* Device trust management (mirrors @infra trust store). */
csg_cred_err_t csg_cred_trust_device(
    csg_cred_store_t *store,
    const char *device_id,
    const char *label,
    const uint8_t pubkey_sha256[32],
    int64_t now_sec
);

/* Revokes a device AND immediately wipes/revokes all tokens bound to it. */
csg_cred_err_t csg_cred_revoke_device(
    csg_cred_store_t *store,
    const char *device_id,
    int64_t now_sec
);

bool csg_cred_is_device_trusted(const csg_cred_store_t *store, const char *device_id);

/*
 * Stores a device-scoped OAuth token pair. Refuses untrusted/revoked devices,
 * zero/negative TTLs, or tokens containing control/whitespace characters.
 */
csg_cred_err_t csg_cred_put_token(
    csg_cred_store_t *store,
    csg_provider_id_t provider,
    const char *account_id,
    const char *device_id,
    const char *access_token,
    const char *refresh_token,
    const char *scopes,
    int64_t now_sec,
    int64_t ttl_sec
);

/*
 * Retrieves an active access token ONLY if the device is trusted, matches the
 * binding, is not revoked, and now_sec < expires_at_sec.
 */
csg_cred_err_t csg_cred_get_active_token(
    const csg_cred_store_t *store,
    csg_provider_id_t provider,
    const char *account_id,
    const char *device_id,
    int64_t now_sec,
    char *out_token,
    size_t out_token_cap
);

/* Rotates access (and optionally refresh) token on refresh, wiping old bytes. */
csg_cred_err_t csg_cred_refresh_token(
    csg_cred_store_t *store,
    csg_provider_id_t provider,
    const char *account_id,
    const char *device_id,
    const char *new_access_token,
    const char *new_refresh_token,
    int64_t now_sec,
    int64_t ttl_sec
);

/* Revokes and securely zeroes a specific provider/account/device token slot. */
csg_cred_err_t csg_cred_revoke_token(
    csg_cred_store_t *store,
    csg_provider_id_t provider,
    const char *account_id,
    const char *device_id
);

/*
 * Formats a hardened Set-Cookie header value for web session auth:
 *   __Host-csg_session=<val>; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=<ttl>
 * Rejects invalid names, control chars, or non-__Host- prefix.
 */
int csg_cred_format_session_cookie(
    const char *cookie_name,
    const char *session_value,
    int64_t max_age_sec,
    bool same_site_lax_for_oauth,
    char *out_buf,
    size_t out_cap
);

/*
 * Returns true iff url contains NO forbidden secret query/fragment parameters
 * (access_token, refresh_token, id_token, token, api_key, csrf, #t=,
 * _workstationAccessToken, _cloudshellAccessToken, sessionKey).
 */
bool csg_cred_url_is_safe(const char *url);

/*
 * Redacts sensitive query/fragment parameters from a URL before logging or
 * exposing to UI/DOM (matching parity/reverse/asar/dist/authBootstrap.js:244).
 */
int csg_cred_redact_url(const char *url, char *out_buf, size_t out_cap);

/*
 * Redacts Bearer tokens, sk-ant-*, ya29.*, AIza*, and x-codeium-csrf-token
 * values from any log line before emission.
 */
int csg_cred_redact_log_line(const char *line, char *out_buf, size_t out_cap);

/*
 * End-to-end gated credential path binding @infra's device trust store
 * (csg_device_trust_store_t) directly to @oauth's credential store and
 * first-party request builder.
 *
 * Strict check order (fails closed on first failure; zero secrets leaked):
 *   1. Device exists in trust_store and state == CSG_DEVICE_STATE_TRUSTED
 *      (PENDING -> CSG_CRED_ERR_DEVICE_UNTRUSTED, REVOKED -> CSG_CRED_ERR_DEVICE_REVOKED)
 *   2. Device trust entry is not expired (now_sec < expires_at)
 *   3. Constant-time __Host-csg_device cookie verification via
 *      csg_trust_verify_request(trust_store, device_id, cookie_token, now_sec)
 *   4. Device-bound provider OAuth token is active, non-revoked, non-expired
 *      for (provider, account_id, device_id)
 *   5. Build exact first-party request headers via csg_build_request() and
 *      confirm the resulting URL carries zero secret query/fragment params,
 *      then wipe the temporary stack token copy via csg_secure_zero().
 */
csg_cred_err_t csg_cred_build_trusted_provider_request(
    csg_device_trust_store_t *trust_store,
    const csg_cred_store_t *cred_store,
    const char *device_id,
    const char *cookie_token,
    csg_provider_id_t provider,
    const char *account_id,
    const csg_request_ctx_t *base_ctx,
    int64_t now_sec,
    csg_built_request_t *out_req
);

#ifdef __cplusplus
}
#endif

#endif /* CSG_CRED_STORE_H */
