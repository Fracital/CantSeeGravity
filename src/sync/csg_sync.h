#ifndef CSG_SYNC_H
#define CSG_SYNC_H

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

/*
 * Stable sync-chain surface for @sync (Brave-style sync chain).
 * Pure ISO C11, zero heap allocations, bounded ring oplog.
 * @sync binds to this header without reaching into src/ide/ internals.
 */

#define CSG_SYNC_KEY_MAX     128
#define CSG_SYNC_VALUE_MAX   512
#define CSG_SYNC_OPLOG_CAP   128

typedef enum csg_sync_op_kind {
    CSG_SYNC_OP_PUT    = 1,
    CSG_SYNC_OP_DELETE = 2,
} csg_sync_op_kind_t;

typedef enum csg_sync_resolution {
    CSG_SYNC_KEEP_LOCAL  = 0,
    CSG_SYNC_TAKE_REMOTE = 1,
} csg_sync_resolution_t;

typedef struct csg_sync_record {
    uint64_t hlc_ms;
    uint32_t lamport;
    uint32_t device_id;
    uint8_t  op;
    uint8_t  _pad[3];
    char     key[CSG_SYNC_KEY_MAX];
    uint16_t value_len;
    uint8_t  value[CSG_SYNC_VALUE_MAX];
} csg_sync_record_t;

/* Custom conflict resolution callback; if NULL, deterministic LWW applies. */
typedef csg_sync_resolution_t (*csg_sync_conflict_fn)(
    void *ctx,
    const csg_sync_record_t *local_rec,
    const csg_sync_record_t *remote_rec
);

/* Backing local store vtable provided by @sync or platform storage. */
typedef struct csg_sync_store_ops {
    void *ctx;
    bool (*get_record)(void *ctx, const char *key, csg_sync_record_t *out_rec);
    bool (*put_record)(void *ctx, const csg_sync_record_t *rec);
    bool (*del_record)(void *ctx, const char *key);
} csg_sync_store_ops_t;

typedef struct csg_sync_state {
    uint32_t device_id;
    uint32_t lamport;
    uint32_t head;
    uint32_t count;
    uint64_t applied_remote;
    uint64_t conflicts_resolved;
    csg_sync_store_ops_t store;
    csg_sync_conflict_fn conflict_cb;
    void *conflict_ctx;
    csg_sync_record_t oplog[CSG_SYNC_OPLOG_CAP];
} csg_sync_state_t;

void csg_sync_init(
    csg_sync_state_t *s,
    uint32_t device_id,
    csg_sync_store_ops_t store,
    csg_sync_conflict_fn conflict_cb,
    void *conflict_ctx
);

/* Append a local mutation into the bounded oplog and local store. */
bool csg_sync_append(
    csg_sync_state_t *s,
    csg_sync_op_kind_t op,
    const char *key,
    const uint8_t *value,
    uint16_t value_len,
    uint64_t now_ms
);

/* Apply an incoming remote record using conflict_cb or deterministic LWW. */
bool csg_sync_apply_remote(csg_sync_state_t *s, const csg_sync_record_t *remote);

/* Pop up to max_out pending local records for wire transmission. */
uint32_t csg_sync_drain_pending(
    csg_sync_state_t *s,
    csg_sync_record_t *out_records,
    uint32_t max_out
);

#endif /* CSG_SYNC_H */
