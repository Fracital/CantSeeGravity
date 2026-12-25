#ifndef CSG_DEVICE_TRUST_H
#define CSG_DEVICE_TRUST_H

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define CSG_TRUST_MAX_DEVICES        32u
#define CSG_TRUST_MAX_AUDIT          64u
#define CSG_TRUST_ID_LEN             64u
#define CSG_TRUST_LABEL_LEN          64u
#define CSG_TRUST_PUBKEY_HEX_LEN     65u
#define CSG_TRUST_TOKEN_HASH_LEN     65u
#define CSG_TRUST_CHALLENGE_LEN      65u
#define CSG_TRUST_DEFAULT_TTL_SEC    86400ULL

typedef enum {
    CSG_DEVICE_STATE_PENDING = 0,
    CSG_DEVICE_STATE_TRUSTED = 1,
    CSG_DEVICE_STATE_REVOKED = 2
} csg_device_trust_state_t;

typedef struct {
    char device_id[CSG_TRUST_ID_LEN];
    char label[CSG_TRUST_LABEL_LEN];
    char pubkey_hex[CSG_TRUST_PUBKEY_HEX_LEN];
    char token_hash[CSG_TRUST_TOKEN_HASH_LEN];
    csg_device_trust_state_t state;
    uint64_t created_at;
    uint64_t trusted_at;
    uint64_t expires_at;
    uint64_t revoked_at;
    uint64_t last_seen_at;
    char remote_host[64];
    char revoke_reason[64];
} csg_trusted_device_t;

typedef struct {
    uint64_t timestamp;
    char device_id[CSG_TRUST_ID_LEN];
    char action[32];
    char detail[96];
} csg_trust_audit_entry_t;

typedef struct {
    char host[64];
    char mcp_endpoint[128];
    char sandbox_path[64];
    csg_trusted_device_t devices[CSG_TRUST_MAX_DEVICES];
    size_t device_count;
    csg_trust_audit_entry_t audit[CSG_TRUST_MAX_AUDIT];
    size_t audit_count;
    uint64_t challenge_nonce;
} csg_device_trust_store_t;

void csg_trust_store_init(csg_device_trust_store_t *store,
                          const char *host,
                          const char *mcp_endpoint,
                          const char *sandbox_path);

/* Register a device in PENDING state; returns index or -1 */
int csg_trust_enroll_device(csg_device_trust_store_t *store,
                            const char *device_id,
                            const char *label,
                            const char *pubkey_hex,
                            uint64_t now_sec);

/* Approve a pending device and mint a device-scoped opaque token (only hash stored) */
bool csg_trust_approve_device(csg_device_trust_store_t *store,
                              const char *device_id,
                              uint64_t now_sec,
                              uint64_t ttl_sec,
                              char *out_cookie_token,
                              size_t out_token_cap);

/* Revoke a device immediately; invalidates its token hash and records audit entry */
bool csg_trust_revoke_device(csg_device_trust_store_t *store,
                             const char *device_id,
                             const char *reason,
                             uint64_t now_sec);

/* Constant-time verification of device_id + cookie token against TRUSTED non-expired entry */
bool csg_trust_verify_request(csg_device_trust_store_t *store,
                              const char *device_id,
                              const char *cookie_token,
                              uint64_t now_sec);

/* Format HttpOnly; Secure; SameSite=Strict Set-Cookie header (never URL or localStorage) */
int csg_trust_format_set_cookie(const char *cookie_token,
                                uint64_t max_age_sec,
                                char *out_header,
                                size_t out_cap);

/* Persist/reload trust store as mode-0600 JSON (stores only token hashes, never raw tokens) */
bool csg_trust_save_file(const csg_device_trust_store_t *store, const char *path);
bool csg_trust_load_file(csg_device_trust_store_t *store, const char *path);

const csg_trusted_device_t *csg_trust_find(const csg_device_trust_store_t *store,
                                           const char *device_id);
size_t csg_trust_count_by_state(const csg_device_trust_store_t *store,
                                csg_device_trust_state_t state);

#ifdef __cplusplus
}
#endif

#endif
