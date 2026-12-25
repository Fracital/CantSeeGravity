#ifndef CSG_SYNC_STORE_H
#define CSG_SYNC_STORE_H

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/*
 * Native-server-only PostgreSQL (libpq) + Redis (hiredis) storage and hot API
 * response cache layer for CantSeeGravity E2EE sync chains and trusted devices.
 *
 * Configuration:
 *   - CSG_PG_URI    (e.g. postgresql://user:pass@terp.db:5432/cantseegravity)
 *   - CSG_REDIS_URI (e.g. redis://172.16.5.65:6379/0)
 *
 * When CSG_PG_URI or CSG_REDIS_URI are unset (or when built without libpq or
 * hiredis), falls back cleanly to bounded in-memory / file-backed storage with
 * zero secrets embedded in code or emitted to logs.
 */

#define CSG_STORE_CHAIN_MAX       65u
#define CSG_STORE_ACCOUNT_MAX     64u
#define CSG_STORE_ENTITY_MAX      128u
#define CSG_STORE_DEVICE_MAX      64u
#define CSG_STORE_LABEL_MAX       64u
#define CSG_STORE_PUBKEY_MAX      65u
#define CSG_STORE_HASH_MAX        65u
#define CSG_STORE_ENDPOINT_MAX    96u
#define CSG_STORE_ETAG_MAX        64u
#define CSG_STORE_CT_MAX          4096u
#define CSG_STORE_SNAP_MAX        8192u

#define CSG_STORE_MEM_CHAINS      32u
#define CSG_STORE_MEM_RECORDS     256u
#define CSG_STORE_MEM_DEVICES     64u
#define CSG_STORE_MEM_SNAPSHOTS   64u

typedef enum csg_store_err {
    CSG_STORE_OK           =  0,
    CSG_STORE_ERR_ARG      = -1,
    CSG_STORE_ERR_NOTFOUND = -2,
    CSG_STORE_ERR_CONFLICT = -3,
    CSG_STORE_ERR_FULL     = -4,
    CSG_STORE_ERR_BACKEND  = -5,
} csg_store_err_t;

typedef enum csg_store_backend_flags {
    CSG_STORE_BACKEND_MEMORY   = 0u,
    CSG_STORE_BACKEND_POSTGRES = 1u << 0,
    CSG_STORE_BACKEND_REDIS    = 1u << 1,
} csg_store_backend_flags_t;

typedef struct csg_store_chain {
    char sync_chain_id[CSG_STORE_CHAIN_MAX];
    char account_id[CSG_STORE_ACCOUNT_MAX];
    uint8_t key_version;
    int64_t created_ms;
    int64_t updated_ms;
} csg_store_chain_t;

typedef struct csg_store_record {
    uint64_t seq;
    char sync_chain_id[CSG_STORE_CHAIN_MAX];
    char entity_id[CSG_STORE_ENTITY_MAX];
    uint64_t version;
    uint8_t op; /* 1=PUT, 2=DEL */
    char ciphertext[CSG_STORE_CT_MAX];
    int64_t updated_ms;
} csg_store_record_t;

typedef struct csg_store_device {
    char sync_chain_id[CSG_STORE_CHAIN_MAX];
    char device_id[CSG_STORE_DEVICE_MAX];
    char label[CSG_STORE_LABEL_MAX];
    char pubkey_hex[CSG_STORE_PUBKEY_MAX];
    char token_hash[CSG_STORE_HASH_MAX];
    uint8_t state; /* 0=pending, 1=trusted, 2=revoked */
    uint64_t last_cursor;
    int64_t expires_sec;
    int64_t revoked_sec;
    int64_t updated_ms;
} csg_store_device_t;

typedef struct csg_store_snapshot {
    char sync_chain_id[CSG_STORE_CHAIN_MAX];
    char endpoint_key[CSG_STORE_ENDPOINT_MAX];
    char payload_json[CSG_STORE_SNAP_MAX];
    char etag[CSG_STORE_ETAG_MAX];
    int32_t ttl_sec;
    int64_t updated_ms;
} csg_store_snapshot_t;

typedef struct csg_sync_store csg_sync_store_t;

/*
 * Open store using explicit URIs (if non-NULL/non-empty) or environment
 * variables CSG_PG_URI / CSG_REDIS_URI. If both are unset, runs in
 * in-memory fallback mode (optionally persisted to fallback_file).
 */
csg_sync_store_t *csg_sync_store_open(
    const char *pg_uri,
    const char *redis_uri,
    const char *fallback_file
);

void csg_sync_store_close(csg_sync_store_t *st);

/* Bitmask of csg_store_backend_flags_t active on this handle. */
uint32_t csg_sync_store_backends(const csg_sync_store_t *st);

/* Ensure Postgres tables exist (no-op in memory fallback mode). */
csg_store_err_t csg_sync_store_ensure_schema(csg_sync_store_t *st);

/* Sync chain lifecycle. */
csg_store_err_t csg_sync_store_upsert_chain(
    csg_sync_store_t *st,
    const csg_store_chain_t *chain
);
csg_store_err_t csg_sync_store_get_chain(
    csg_sync_store_t *st,
    const char *sync_chain_id,
    csg_store_chain_t *out_chain
);

/*
 * Append an encrypted sync record with optimistic concurrency:
 * base_version must equal the current max version for (sync_chain_id, entity_id).
 * On mismatch returns CSG_STORE_ERR_CONFLICT and sets *out_conflict_version.
 */
csg_store_err_t csg_sync_store_append_record(
    csg_sync_store_t *st,
    const char *sync_chain_id,
    const char *entity_id,
    uint64_t base_version,
    uint8_t op,
    const char *ciphertext_b64,
    int64_t updated_ms,
    uint64_t *out_seq,
    uint64_t *out_new_version,
    uint64_t *out_conflict_version
);

csg_store_err_t csg_sync_store_pull_records(
    csg_sync_store_t *st,
    const char *sync_chain_id,
    uint64_t after_seq,
    size_t max_records,
    csg_store_record_t *out_records,
    size_t *out_count,
    bool *out_has_more
);

/* Trusted device lifecycle. */
csg_store_err_t csg_sync_store_upsert_device(
    csg_sync_store_t *st,
    const csg_store_device_t *dev
);
csg_store_err_t csg_sync_store_get_device(
    csg_sync_store_t *st,
    const char *sync_chain_id,
    const char *device_id,
    csg_store_device_t *out_dev
);
csg_store_err_t csg_sync_store_revoke_device(
    csg_sync_store_t *st,
    const char *sync_chain_id,
    const char *device_id,
    int64_t revoked_sec
);

/*
 * Hot API response cache keyed by (sync_chain_id, endpoint_key).
 * Writes through to Redis (with EX ttl_sec) and Postgres csg_api_snapshots
 * (or bounded memory fallback when backends are unset).
 */
csg_store_err_t csg_sync_store_cache_put(
    csg_sync_store_t *st,
    const csg_store_snapshot_t *snap
);
csg_store_err_t csg_sync_store_cache_get(
    csg_sync_store_t *st,
    const char *sync_chain_id,
    const char *endpoint_key,
    int64_t now_ms,
    csg_store_snapshot_t *out_snap
);
csg_store_err_t csg_sync_store_cache_invalidate(
    csg_sync_store_t *st,
    const char *sync_chain_id,
    const char *endpoint_key
);

/* Optional atomic persistence of memory fallback state to fallback_file. */
bool csg_sync_store_flush_fallback(const csg_sync_store_t *st);

#ifdef __cplusplus
}
#endif

#endif /* CSG_SYNC_STORE_H */
