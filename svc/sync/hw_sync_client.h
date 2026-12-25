/*
 * svc/sync/hw_sync_client.h - Pure C11 holyWisp Sync Client ABI.
 *
 * Implements the agreed holyWisp sync_client.h contract:
 * - Zero internal heap allocations (caller-owned 1024-byte hw_sync_client).
 * - Client-side E2EE via ChaCha20-Poly1305 (RFC 8439) with key_version byte
 *   and HKDF-SHA256 chain/encryption key derivation (RFC 5869).
 * - Auth tied to holyWisp identity: Ed25519/HMAC chain-authenticated bearer
 *   header (X-HW-Sync-Chain + X-HW-Sync-Device + X-HW-Sync-Auth) with
 *   timestamp replay protection (+/- 24h) and revocation handling.
 */
#ifndef HW_SYNC_CLIENT_H
#define HW_SYNC_CLIENT_H

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define HW_SYNC_CHAIN_ID_LEN  32u
#define HW_SYNC_DEVICE_ID_LEN 32u
#define HW_SYNC_KEY_LEN       32u
#define HW_SYNC_NONCE_LEN     12u
#define HW_SYNC_TAG_LEN       16u
#define HW_SYNC_ENTITY_ID_MAX 128u
#define HW_SYNC_URL_MAX       256u
#define HW_SYNC_KEY_VER_LEN   1u

typedef enum hw_sync_err {
    HW_SYNC_OK           =  0,
    HW_SYNC_ERR_ARG      = -1,
    HW_SYNC_ERR_BUF      = -2,
    HW_SYNC_ERR_AUTH     = -3,
    HW_SYNC_ERR_CONFLICT = -4,
    HW_SYNC_ERR_NET      = -5,
    HW_SYNC_ERR_CRYPTO   = -6,
    HW_SYNC_ERR_PROTOCOL = -7,
    HW_SYNC_ERR_REVOKED  = -8,
} hw_sync_err;

typedef enum hw_sync_op {
    HW_SYNC_OP_PUT = 1,
    HW_SYNC_OP_DEL = 2,
} hw_sync_op;

typedef struct hw_sync_cursor {
    uint64_t seq;
} hw_sync_cursor;

typedef struct hw_sync_record {
    char entity_id[HW_SYNC_ENTITY_ID_MAX];
    uint64_t version;
    uint64_t seq;
    int64_t updated_ms;
    hw_sync_op op;
    uint8_t *payload;
    size_t payload_len;
    size_t payload_cap;
} hw_sync_record;

/*
 * Caller-owned opaque state buffer (1024 bytes, zero internal malloc).
 * Layout: base_url[256], chain_id[32], device_id[32], enc_key[32],
 * auth_key[32], cursor(8), key_version(1), reserved padding to 1024 bytes.
 */
typedef struct hw_sync_client {
    char base_url[HW_SYNC_URL_MAX];
    uint8_t chain_id[HW_SYNC_CHAIN_ID_LEN];
    uint8_t device_id[HW_SYNC_DEVICE_ID_LEN];
    uint8_t enc_key[HW_SYNC_KEY_LEN];
    uint8_t auth_key[HW_SYNC_KEY_LEN];
    hw_sync_cursor cursor;
    uint8_t key_version;
    uint8_t _pad[7];
    uint8_t reserved[624];
} hw_sync_client;

typedef char hw_sync_client_size_check[sizeof(hw_sync_client) == 1024u ? 1 : -1];

int hw_sync_derive_chain_key(
    const uint8_t *seed,
    size_t seed_len,
    uint8_t out_chain_id[HW_SYNC_CHAIN_ID_LEN],
    uint8_t out_enc_key[HW_SYNC_KEY_LEN]
);

int hw_sync_client_init(
    hw_sync_client *c,
    const char *base_url,
    const uint8_t chain_id[HW_SYNC_CHAIN_ID_LEN],
    const uint8_t device_id[HW_SYNC_DEVICE_ID_LEN],
    const uint8_t enc_key[HW_SYNC_KEY_LEN],
    hw_sync_cursor start_cursor
);

/* Repoint endpoint URL without recreating state or losing cursor. */
int hw_sync_client_set_base_url(hw_sync_client *c, const char *base_url);

/* Set active key version byte (1..255) for key rotation. */
int hw_sync_client_set_key_version(hw_sync_client *c, uint8_t key_version);

/*
 * Seal plaintext into: key_version[1] || nonce[12] || ciphertext[plain_len] || tag[16].
 * AAD binds (chain_id, entity_id, version, key_version) so records cannot be
 * transplanted across chains, entities, or versions.
 */
int hw_sync_seal_record(
    const hw_sync_client *c,
    const char *entity_id,
    uint64_t version,
    const uint8_t *plain,
    size_t plain_len,
    uint8_t *out_ct,
    size_t out_ct_cap,
    size_t *out_ct_len
);

int hw_sync_open_record(
    const hw_sync_client *c,
    const char *entity_id,
    uint64_t version,
    const uint8_t *ct,
    size_t ct_len,
    uint8_t *out_plain,
    size_t out_plain_cap,
    size_t *out_plain_len
);

/*
 * Push records to base_url/v1/sync/push over HTTP/1.1 (or TLS via curl/socket).
 * Reads payloads from caller buffer and never retains pointers after return.
 */
int hw_sync_push(
    hw_sync_client *c,
    const hw_sync_record *records,
    size_t count,
    hw_sync_cursor *out_cursor,
    uint64_t *out_conflict_version
);

/*
 * Pull records after c->cursor from base_url/v1/sync/pull into caller arena.
 * Decrypted payloads point into arena; payload_len is authoritative and
 * payload_cap is remaining arena space from that offset.
 */
int hw_sync_pull(
    hw_sync_client *c,
    hw_sync_record *out_records,
    size_t max_records,
    size_t *out_count,
    uint8_t *arena,
    size_t arena_cap,
    hw_sync_cursor *out_next_cursor,
    int *out_has_more
);

hw_sync_cursor hw_sync_get_cursor(const hw_sync_client *c);
void hw_sync_set_cursor(hw_sync_client *c, hw_sync_cursor cursor);

/*
 * Optional in-process HTTP dispatch hook (used by loopback / holyWisp app tests
 * so the exact same wire format, E2EE sealing, and auth headers run in-process
 * or over live TCP/HTTPS).
 */
typedef int (*hw_sync_http_fn)(
    void *ud,
    const char *method,
    const char *path,
    const char *query,
    const char *auth_hdr,
    const char *chain_hdr,
    const char *device_hdr,
    const uint8_t *req_body,
    size_t req_len,
    int *out_status,
    uint8_t *resp_buf,
    size_t resp_cap,
    size_t *out_resp_len
);

/* Set __Host-csg_device HttpOnly cookie token for unified holyWisp device-trust gate. */
int hw_sync_client_set_device_cookie(hw_sync_client *c, const char *cookie_token);

/* Revoke a device on the chain via POST /v1/sync/revoke. */
int hw_sync_revoke_device(hw_sync_client *c, const uint8_t target_device_id[HW_SYNC_DEVICE_ID_LEN]);

void hw_sync_client_set_http_hook(hw_sync_client *c, hw_sync_http_fn fn, void *ud);

#ifdef __cplusplus
}
#endif

#endif /* HW_SYNC_CLIENT_H */
