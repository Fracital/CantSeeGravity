#ifndef CSG_SYNC_BIND_H
#define CSG_SYNC_BIND_H

#include "csg_sync.h"
#include "../accounts/csg_accounts.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

/*
 * Thin C11 binding from CantSeeGravity IDE domains onto holyWisp's
 * libholywisp-sync.a (include/holywisp/sync_client.h).
 *
 * Design invariants:
 * - Pure ISO C11, zero heap allocations on UI/idle paths, zero idle timers.
 * - Matches holyWisp sync_client.h constants, error codes, and ownership rules.
 * - Enforces per-account isolation (acct/<account_id>/...) and the
 *   primary-account invariant (only CSG_SYNC_ROLE_PRIMARY drives IDE sync).
 * - Reserves key_version in record envelopes and checkpoints for key rotation.
 */

#define CSG_HW_CHAIN_ID_LEN    32u
#define CSG_HW_DEVICE_ID_LEN   32u
#define CSG_HW_KEY_LEN         32u
#define CSG_HW_NONCE_LEN       12u
#define CSG_HW_TAG_LEN         16u
#define CSG_HW_ENTITY_ID_MAX   128u
#define CSG_HW_URL_MAX         256u
#define CSG_HW_CLIENT_SIZE     1024u

#define CSG_SYNC_ACCOUNT_ID_MAX 64u
#define CSG_SYNC_MEMSTORE_CAP   256u
#define CSG_SYNC_PUSH_BATCH_MAX 32u
#define CSG_SYNC_PULL_BATCH_MAX 32u

/* Matches holyWisp hw_sync_err exactly. */
typedef enum csg_hw_sync_err {
    CSG_HW_SYNC_OK           =  0,
    CSG_HW_SYNC_ERR_ARG      = -1,
    CSG_HW_SYNC_ERR_BUF      = -2,
    CSG_HW_SYNC_ERR_AUTH     = -3,
    CSG_HW_SYNC_ERR_CONFLICT = -4,
    CSG_HW_SYNC_ERR_NET      = -5,
    CSG_HW_SYNC_ERR_CRYPTO   = -6,
    CSG_HW_SYNC_ERR_PROTOCOL = -7,
    CSG_HW_SYNC_ERR_REVOKED  = -8,
} csg_hw_sync_err_t;

/* Matches holyWisp hw_sync_op exactly. */
typedef enum csg_hw_sync_op {
    CSG_HW_SYNC_OP_PUT = 1,
    CSG_HW_SYNC_OP_DEL = 2,
} csg_hw_sync_op_t;

/* Matches holyWisp hw_sync_cursor exactly. */
typedef struct csg_hw_sync_cursor {
    uint64_t seq;
} csg_hw_sync_cursor_t;

/* Matches holyWisp hw_sync_record exactly. */
typedef struct csg_hw_sync_record {
    char entity_id[CSG_HW_ENTITY_ID_MAX];
    uint64_t version;
    uint64_t seq;
    int64_t updated_ms;
    csg_hw_sync_op_t op;
    uint8_t *payload;
    size_t payload_len;
    size_t payload_cap;
} csg_hw_sync_record_t;

/* Account role uses csg_account_role_t (CSG_ROLE_PRIMARY / CSG_ROLE_ROTATION)
 * directly from src/accounts/csg_accounts.h so IDE dispatch and sync share a
 * single primary-account source of truth. */

typedef enum csg_sync_domain {
    CSG_SYNC_DOMAIN_SETTINGS = 0,
    CSG_SYNC_DOMAIN_CHATS    = 1,
    CSG_SYNC_DOMAIN_SESSIONS = 2,
    CSG_SYNC_DOMAIN_ACCOUNTS = 3,
} csg_sync_domain_t;

/*
 * Transport vtable mirroring include/holywisp/sync_client.h.
 * - push: reads payloads from caller buffer, never retains pointers.
 * - pull: writes payloads into caller-supplied arena; payload_len is
 *   authoritative and payload_cap is remaining arena space from that offset.
 */
typedef struct csg_sync_transport_ops {
    void *ctx;
    int (*push)(
        void *ctx,
        const csg_hw_sync_record_t *records,
        size_t count,
        csg_hw_sync_cursor_t *out_cursor,
        uint64_t *out_conflict_version
    );
    int (*pull)(
        void *ctx,
        csg_hw_sync_record_t *out_records,
        size_t max_records,
        size_t *out_count,
        uint8_t *arena,
        size_t arena_cap,
        csg_hw_sync_cursor_t *out_next_cursor,
        int *out_has_more
    );
    csg_hw_sync_cursor_t (*get_cursor)(const void *ctx);
    void (*set_cursor)(void *ctx, csg_hw_sync_cursor_t cursor);
    int (*set_base_url)(void *ctx, const char *base_url);
} csg_sync_transport_ops_t;

/* Zero-allocation bounded local KV store implementing csg_sync_store_ops_t. */
typedef struct csg_sync_memstore_slot {
    uint8_t occupied;
    uint8_t tombstone;
    uint8_t _pad[6];
    uint64_t server_version;
    csg_sync_record_t rec;
} csg_sync_memstore_slot_t;

typedef struct csg_sync_memstore {
    csg_sync_memstore_slot_t slots[CSG_SYNC_MEMSTORE_CAP];
    uint32_t count;
} csg_sync_memstore_t;

void csg_sync_memstore_init(csg_sync_memstore_t *ms);
csg_sync_store_ops_t csg_sync_memstore_ops(csg_sync_memstore_t *ms);
bool csg_sync_memstore_get_version(
    const csg_sync_memstore_t *ms,
    const char *key,
    uint64_t *out_version
);
bool csg_sync_memstore_set_version(
    csg_sync_memstore_t *ms,
    const char *key,
    uint64_t version
);

typedef enum csg_sync_bridge_event_kind {
    CSG_SYNC_EVT_DRAFT_UPDATED   = 1,
    CSG_SYNC_EVT_STORAGE_PUSHED  = 2,
    CSG_SYNC_EVT_FLUSH_OK        = 3,
    CSG_SYNC_EVT_PULL_APPLIED    = 4,
    CSG_SYNC_EVT_CONFLICT        = 5,
    CSG_SYNC_EVT_ROLE_CHANGED    = 6,
} csg_sync_bridge_event_kind_t;

typedef void (*csg_sync_bridge_event_fn)(
    void *ctx,
    csg_sync_bridge_event_kind_t kind,
    const char *entity_id,
    uint64_t cursor_seq
);

/* Caller-owned sync binding state (zero internal heap allocations). */
typedef struct csg_sync_binding {
    csg_sync_state_t core;
    csg_sync_memstore_t local_store;
    csg_sync_transport_ops_t transport;
    char account_id[CSG_SYNC_ACCOUNT_ID_MAX];
    char base_url[CSG_HW_URL_MAX];
    uint8_t chain_id[CSG_HW_CHAIN_ID_LEN];
    uint8_t device_id_bytes[CSG_HW_DEVICE_ID_LEN];
    csg_account_role_t account_role;
    csg_hw_sync_cursor_t cursor;
    uint8_t key_version;
    uint8_t _pad[7];
    uint64_t rejected_foreign_records;
    uint64_t pushed_records;
    uint64_t pulled_records;
    csg_sync_bridge_event_fn event_cb;
    void *event_ctx;
} csg_sync_binding_t;

bool csg_sync_bind_init(
    csg_sync_binding_t *b,
    const char *account_id,
    csg_account_role_t account_role,
    const char *base_url,
    const uint8_t chain_id[CSG_HW_CHAIN_ID_LEN],
    const uint8_t device_id[CSG_HW_DEVICE_ID_LEN],
    csg_sync_transport_ops_t transport,
    csg_sync_conflict_fn conflict_cb,
    void *conflict_ctx
);

/*
 * Initialize directly from @infra's csg_account_store_t using
 * csg_accounts_select_for_ide(). Fails if no CSG_ROLE_PRIMARY account exists.
 */
bool csg_sync_bind_init_from_accounts(
    csg_sync_binding_t *b,
    const csg_account_store_t *store,
    const char *base_url,
    const uint8_t chain_id[CSG_HW_CHAIN_ID_LEN],
    const uint8_t device_id[CSG_HW_DEVICE_ID_LEN],
    csg_sync_transport_ops_t transport,
    csg_sync_conflict_fn conflict_cb,
    void *conflict_ctx
);

/*
 * Re-check csg_accounts_select_for_ide(store) and update b->account_role.
 * Returns true if b->account_id is still the single CSG_ROLE_PRIMARY account.
 */
bool csg_sync_bind_refresh_role(
    csg_sync_binding_t *b,
    const csg_account_store_t *store
);

/* Repoint sync endpoint URL and update key version for rotation. */
int csg_sync_bind_set_url(csg_sync_binding_t *b, const char *base_url);
void csg_sync_bind_set_key_version(csg_sync_binding_t *b, uint8_t key_version);
void csg_sync_bind_set_account_role(
    csg_sync_binding_t *b,
    csg_account_role_t role
);

/* Per-account keyspace formatting and isolation check. */
bool csg_sync_format_key(
    const char *account_id,
    csg_sync_domain_t domain,
    const char *item_id,
    char *out_key,
    size_t out_cap
);
bool csg_sync_key_matches_account(const char *key, const char *account_id);

/*
 * IDE domain writers (non-blocking, zero heap allocation).
 * Require b->account_role == CSG_SYNC_ROLE_PRIMARY.
 */
bool csg_sync_put_setting(
    csg_sync_binding_t *b,
    const char *setting_key,
    const uint8_t *value,
    uint16_t value_len,
    uint64_t now_ms
);
bool csg_sync_put_chat(
    csg_sync_binding_t *b,
    const char *chat_id,
    const uint8_t *value,
    uint16_t value_len,
    uint64_t now_ms
);
bool csg_sync_put_session(
    csg_sync_binding_t *b,
    const char *session_id,
    const uint8_t *value,
    uint16_t value_len,
    uint64_t now_ms
);
bool csg_sync_put_account_state(
    csg_sync_binding_t *b,
    const char *subkey,
    const uint8_t *value,
    uint16_t value_len,
    uint64_t now_ms
);
bool csg_sync_delete_entity(
    csg_sync_binding_t *b,
    csg_sync_domain_t domain,
    const char *item_id,
    uint64_t now_ms
);

/* Flush pending local oplog records via transport.push. */
int csg_sync_bind_flush(
    csg_sync_binding_t *b,
    uint64_t *out_conflict_version
);

/*
 * Pull remote records via transport.pull into caller-supplied arena,
 * enforce per-account isolation, and apply via csg_sync_apply_remote.
 */
int csg_sync_bind_pull(
    csg_sync_binding_t *b,
    uint8_t *arena,
    size_t arena_cap,
    size_t *out_applied,
    int *out_has_more
);

/*
 * Checkpoint serialization for cursor + pending oplog persistence across
 * restarts (zero heap allocation; safe for native files and WASM storage).
 */
bool csg_sync_bind_serialize_state(
    const csg_sync_binding_t *b,
    uint8_t *out_buf,
    size_t out_cap,
    size_t *out_len
);
bool csg_sync_bind_deserialize_state(
    csg_sync_binding_t *b,
    const uint8_t *buf,
    size_t len
);

/*
 * Parity bridge for window.agyRemoteSyncBridge (sync-multimonitor-0002,
 * parity/reverse/asar/dist/preload.js:2426-2451):
 *   - csg_sync_bridge_get_state    -> agy-sync:get-state
 *   - csg_sync_bridge_update_draft -> agy-sync:update-draft
 *   - csg_sync_bridge_push_storage -> agy-sync:push-storage
 */
typedef struct csg_sync_bridge_state {
    char account_id[CSG_SYNC_ACCOUNT_ID_MAX];
    char base_url[CSG_HW_URL_MAX];
    csg_account_role_t account_role;
    uint64_t cursor_seq;
    uint32_t pending_count;
    uint32_t lamport;
    uint8_t key_version;
    uint8_t _pad[3];
    uint64_t pushed_records;
    uint64_t pulled_records;
    uint64_t rejected_foreign_records;
} csg_sync_bridge_state_t;

void csg_sync_bridge_set_event_cb(
    csg_sync_binding_t *b,
    csg_sync_bridge_event_fn cb,
    void *ctx
);
bool csg_sync_bridge_get_state(
    const csg_sync_binding_t *b,
    csg_sync_bridge_state_t *out_state
);
bool csg_sync_bridge_update_draft(
    csg_sync_binding_t *b,
    const char *conversation_id,
    const uint8_t *draft_utf8,
    uint16_t draft_len,
    uint64_t now_ms
);
bool csg_sync_bridge_push_storage(
    csg_sync_binding_t *b,
    const char *storage_key,
    const uint8_t *value_utf8,
    uint16_t value_len,
    uint64_t now_ms
);

#ifndef __EMSCRIPTEN__
bool csg_sync_bind_save_file(const csg_sync_binding_t *b, const char *path);
bool csg_sync_bind_load_file(csg_sync_binding_t *b, const char *path);
#endif

#ifdef CSG_HAVE_HOLYWISP_SYNC
#ifdef CSG_SYNC_LOCAL_HEADER
#include "../../svc/sync/hw_sync_client.h"
#else
#include <holywisp/sync_client.h>
#endif

/* Construct a transport vtable backed directly by a caller-owned hw_sync_client. */
csg_sync_transport_ops_t csg_sync_transport_holywisp(hw_sync_client *client);
#endif

#endif /* CSG_SYNC_BIND_H */
