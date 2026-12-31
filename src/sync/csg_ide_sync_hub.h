#ifndef CSG_IDE_SYNC_HUB_H
#define CSG_IDE_SYNC_HUB_H

#include "csg_sync.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/*
 * Pure ISO C11, zero-heap central multi-IDE sync-chain hub built on
 * src/sync/csg_sync.{h,c}. Connects Antigravity, VS Code, Claude Code,
 * Claude Desktop, Cursor, and OpenCode into one encrypted Darkmatter sync
 * chain with deterministic, idempotent LWW merge (Lamport -> hlc_ms ->
 * peer_id -> canonical payload tie-break).
 *
 * Security invariants:
 * - Zero heap allocation (all state is caller-owned fixed-capacity arrays).
 * - Every envelope crossing the hub is sealed and authenticated with the
 *   chain_key and a 128-bit MAC tag covering both header metadata and
 *   ciphertext; verification uses constant-time comparison before decrypt.
 * - BYOK endpoint entries accept user-supplied provider URLs only and reject
 *   control characters, unsafe schemes, or embedded credential syntax.
 */

#define CSG_IDE_CHAIN_ID_LEN   32u
#define CSG_IDE_CHAIN_KEY_LEN  32u
#define CSG_IDE_NONCE_LEN      16u
#define CSG_IDE_TAG_LEN        16u

#define CSG_IDE_KV_CAP         64u
#define CSG_IDE_HUB_LOG_CAP    128u
#define CSG_IDE_ITEM_NAME_MAX  96u

typedef enum csg_ide_kind {
    CSG_IDE_ANTIGRAVITY    = 0,
    CSG_IDE_VSCODE         = 1,
    CSG_IDE_CLAUDE_CODE    = 2,
    CSG_IDE_CLAUDE_DESKTOP = 3,
    CSG_IDE_CURSOR         = 4,
    CSG_IDE_OPENCODE       = 5,
    CSG_IDE_COUNT          = 6,
} csg_ide_kind_t;

typedef enum csg_ide_sync_cat {
    CSG_IDE_CAT_HOOK_RULE     = 0,
    CSG_IDE_CAT_BYOK_ENDPOINT = 1,
    CSG_IDE_CAT_MODEL_ALIAS   = 2,
    CSG_IDE_CAT_WORKSPACE     = 3,
    CSG_IDE_CAT_ACCOUNT       = 4,
    CSG_IDE_CAT_COUNT         = 5,
} csg_ide_sync_cat_t;

typedef enum csg_ide_sync_err {
    CSG_IDE_SYNC_OK           =  0,
    CSG_IDE_SYNC_ERR_ARG      = -1,
    CSG_IDE_SYNC_ERR_FULL     = -2,
    CSG_IDE_SYNC_ERR_AUTH     = -3,
    CSG_IDE_SYNC_ERR_KEY      = -4,
    CSG_IDE_SYNC_ERR_POLICY   = -5,
    CSG_IDE_SYNC_ERR_NOTFOUND = -6,
    CSG_IDE_SYNC_ERR_PEER     = -7,
} csg_ide_sync_err_t;

/* Bounded local KV store with tombstone retention for LWW convergence. */
typedef struct csg_ide_kv_slot {
    uint8_t occupied;
    uint8_t _pad[7];
    csg_sync_record_t rec;
} csg_ide_kv_slot_t;

typedef struct csg_ide_kv {
    csg_ide_kv_slot_t slots[CSG_IDE_KV_CAP];
    uint32_t count;
} csg_ide_kv_t;

/*
 * Authenticated encrypted envelope carried on the Darkmatter sync chain.
 * Plaintext of the serialized csg_sync_record_t body (op, key, value_len,
 * value) is encrypted into ciphertext[ciphertext_len]; tag authenticates
 * chain_id, key_version, seq, lamport, hlc_ms, peer_id, nonce, and ciphertext.
 */
#define CSG_IDE_BODY_MAX (4u + CSG_SYNC_KEY_MAX + 2u + CSG_SYNC_VALUE_MAX)

typedef struct csg_ide_envelope {
    uint64_t seq;
    uint64_t hlc_ms;
    uint32_t lamport;
    uint32_t peer_id;
    uint8_t  key_version;
    uint8_t  ide_kind;
    uint16_t ciphertext_len;
    uint8_t  nonce[CSG_IDE_NONCE_LEN];
    uint8_t  tag[CSG_IDE_TAG_LEN];
    uint8_t  ciphertext[CSG_IDE_BODY_MAX];
} csg_ide_envelope_t;

typedef struct csg_ide_peer_slot {
    uint8_t  connected;
    uint8_t  ide_kind;
    uint8_t  _pad[6];
    uint32_t peer_id;
    uint32_t _pad2;
    uint64_t last_seen_ms;
    uint64_t last_synced_seq;
} csg_ide_peer_slot_t;

/* Represents one connected IDE node participating in the sync chain. */
typedef struct csg_ide_peer {
    csg_ide_kind_t   ide_kind;
    uint32_t         peer_id;
    uint8_t          chain_id[CSG_IDE_CHAIN_ID_LEN];
    uint8_t          chain_key[CSG_IDE_CHAIN_KEY_LEN];
    uint8_t          key_version;
    uint8_t          _pad[7];
    uint64_t         hub_cursor;
    uint64_t         nonce_ctr;
    uint64_t         auth_failures;
    uint64_t         idempotent_skips;
    csg_ide_kv_t     kv;
    csg_sync_state_t sync;
} csg_ide_peer_t;

/* Central hub aggregating and fanning out encrypted envelopes across IDEs. */
typedef struct csg_ide_sync_hub {
    uint32_t            hub_peer_id;
    uint8_t             key_version;
    uint8_t             _pad[3];
    uint8_t             chain_id[CSG_IDE_CHAIN_ID_LEN];
    uint8_t             chain_key[CSG_IDE_CHAIN_KEY_LEN];
    uint64_t            next_seq;
    uint64_t            nonce_ctr;
    uint64_t            auth_failures;
    uint64_t            idempotent_skips;
    uint32_t            log_head;
    uint32_t            log_count;
    csg_ide_peer_slot_t peers[CSG_IDE_COUNT];
    csg_ide_kv_t        kv;
    csg_sync_state_t    sync;
    csg_ide_envelope_t  log[CSG_IDE_HUB_LOG_CAP];
} csg_ide_sync_hub_t;

/* Human-readable ASCII names for IDE kinds and sync categories. */
const char *csg_ide_kind_name(csg_ide_kind_t kind);
const char *csg_ide_cat_name(csg_ide_sync_cat_t cat);

/* Format a namespaced sync key "<cat>/<item_name>". */
bool csg_ide_format_key(
    csg_ide_sync_cat_t cat,
    const char *item_name,
    char *out_key,
    size_t out_cap
);

/* Validate a user-supplied BYOK provider endpoint URL (no auth bypass). */
bool csg_ide_validate_byok_endpoint(const char *url, size_t len);

/* Kv store helpers. */
void csg_ide_kv_init(csg_ide_kv_t *kv);
bool csg_ide_kv_get_live(
    const csg_ide_kv_t *kv,
    const char *key,
    csg_sync_record_t *out_rec
);
uint32_t csg_ide_kv_live_count(const csg_ide_kv_t *kv);
uint64_t csg_ide_kv_digest(const csg_ide_kv_t *kv);

/* Deterministic conflict resolution (Lamport -> hlc_ms -> peer_id -> payload). */
csg_sync_resolution_t csg_ide_sync_lww_resolve(
    void *ctx,
    const csg_sync_record_t *local_rec,
    const csg_sync_record_t *remote_rec
);

/* Envelope seal/open using the chain_id, chain_key, and key_version. */
int csg_ide_sync_seal(
    const uint8_t chain_id[CSG_IDE_CHAIN_ID_LEN],
    const uint8_t chain_key[CSG_IDE_CHAIN_KEY_LEN],
    uint8_t key_version,
    csg_ide_kind_t ide_kind,
    const uint8_t nonce[CSG_IDE_NONCE_LEN],
    uint64_t seq,
    const csg_sync_record_t *rec,
    csg_ide_envelope_t *out_env
);

int csg_ide_sync_open(
    const uint8_t chain_id[CSG_IDE_CHAIN_ID_LEN],
    const uint8_t chain_key[CSG_IDE_CHAIN_KEY_LEN],
    uint8_t expected_key_version,
    const csg_ide_envelope_t *env,
    csg_sync_record_t *out_rec
);

/* Hub lifecycle and peer registration. */
int csg_ide_hub_init(
    csg_ide_sync_hub_t *hub,
    uint32_t hub_peer_id,
    const uint8_t chain_id[CSG_IDE_CHAIN_ID_LEN],
    const uint8_t chain_key[CSG_IDE_CHAIN_KEY_LEN],
    uint8_t key_version
);

int csg_ide_hub_register_peer(
    csg_ide_sync_hub_t *hub,
    csg_ide_kind_t ide_kind,
    uint32_t peer_id,
    uint64_t now_ms
);

int csg_ide_hub_unregister_peer(
    csg_ide_sync_hub_t *hub,
    uint32_t peer_id
);

uint32_t csg_ide_hub_connected_count(const csg_ide_sync_hub_t *hub);

/* Peer lifecycle and typed mutations. */
int csg_ide_peer_init(
    csg_ide_peer_t *peer,
    csg_ide_kind_t ide_kind,
    uint32_t peer_id,
    const uint8_t chain_id[CSG_IDE_CHAIN_ID_LEN],
    const uint8_t chain_key[CSG_IDE_CHAIN_KEY_LEN],
    uint8_t key_version
);

int csg_ide_peer_put_hook_rule(
    csg_ide_peer_t *peer,
    const char *rule_name,
    const char *rule_spec,
    uint64_t now_ms
);

int csg_ide_peer_put_byok_endpoint(
    csg_ide_peer_t *peer,
    const char *provider_name,
    const char *endpoint_url,
    uint64_t now_ms
);

int csg_ide_peer_put_model_alias(
    csg_ide_peer_t *peer,
    const char *alias_name,
    const char *target_model,
    uint64_t now_ms
);

int csg_ide_peer_put_workspace_meta(
    csg_ide_peer_t *peer,
    const char *workspace_id,
    const char *meta_json,
    uint64_t now_ms
);

int csg_ide_peer_put_account_meta(
    csg_ide_peer_t *peer,
    const char *account_id,
    const char *meta_json,
    uint64_t now_ms
);

int csg_ide_peer_delete(
    csg_ide_peer_t *peer,
    csg_ide_sync_cat_t cat,
    const char *item_name,
    uint64_t now_ms
);

bool csg_ide_peer_get(
    const csg_ide_peer_t *peer,
    csg_ide_sync_cat_t cat,
    const char *item_name,
    char *out_buf,
    size_t out_cap
);

/* Direct encrypted envelope ingest/export on the hub. */
int csg_ide_hub_ingest_envelope(
    csg_ide_sync_hub_t *hub,
    const csg_ide_envelope_t *env,
    uint64_t now_ms
);

uint32_t csg_ide_hub_export_since(
    const csg_ide_sync_hub_t *hub,
    uint64_t after_seq,
    csg_ide_envelope_t *out_envs,
    uint32_t max_out
);

/* Push, pull, and full convergence sync across connected IDEs. */
int csg_ide_hub_push_from_peer(
    csg_ide_sync_hub_t *hub,
    csg_ide_peer_t *peer,
    uint64_t now_ms,
    uint32_t *out_pushed
);

int csg_ide_hub_pull_to_peer(
    csg_ide_sync_hub_t *hub,
    csg_ide_peer_t *peer,
    uint64_t now_ms,
    uint32_t *out_applied
);

int csg_ide_hub_sync_all(
    csg_ide_sync_hub_t *hub,
    csg_ide_peer_t *peers,
    uint32_t peer_count,
    uint64_t now_ms,
    uint32_t *out_total_pushed,
    uint32_t *out_total_applied
);

#ifdef __cplusplus
}
#endif

#endif /* CSG_IDE_SYNC_HUB_H */
