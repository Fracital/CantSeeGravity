#ifndef _POSIX_C_SOURCE
#define _POSIX_C_SOURCE 200809L
#endif
#if defined(__APPLE__) && !defined(_DARWIN_C_SOURCE)
#define _DARWIN_C_SOURCE 1
#endif

#include "csg_sync_bind.h"

#include <stdio.h>
#include <string.h>
#if !defined(__EMSCRIPTEN__) && !defined(_WIN32)
#include <errno.h>
#include <fcntl.h>
#include <stdlib.h>
#include <sys/stat.h>
#include <unistd.h>
#endif

#define CSG_SYNC_ENV_MAGIC0 0x43u /* 'C' */
#define CSG_SYNC_ENV_MAGIC1 0x53u /* 'S' */
#define CSG_SYNC_ENV_HEADER 22u

#define CSG_SYNC_STATE_MAGIC_LEN 8u
#define CSG_SYNC_STATE_VERSION   1u
#define CSG_SYNC_STATE_HDR_SIZE  416u
#define CSG_SYNC_STATE_REC_SIZE  (8u + 4u + 4u + 1u + 1u + 2u + CSG_SYNC_KEY_MAX + CSG_SYNC_VALUE_MAX)
#define CSG_SYNC_STATE_BUF_MAX   (CSG_SYNC_STATE_HDR_SIZE + 8u + CSG_SYNC_OPLOG_CAP * CSG_SYNC_STATE_REC_SIZE)

static uint32_t derive_u32_device_id(const uint8_t device_id[CSG_HW_DEVICE_ID_LEN]) {
    uint32_t h = 2166136261u;
    for (size_t i = 0; i < CSG_HW_DEVICE_ID_LEN; ++i) {
        h ^= (uint32_t)device_id[i];
        h *= 16777619u;
    }
    return h == 0u ? 1u : h;
}

static uint64_t fnv1a_64(const uint8_t *data, size_t len) {
    uint64_t h = 14695981039346656037ULL;
    for (size_t i = 0; i < len; ++i) {
        h ^= (uint64_t)data[i];
        h *= 1099511628211ULL;
    }
    return h;
}

static void put_u16_le(uint8_t *p, uint16_t v) {
    p[0] = (uint8_t)(v & 0xFFu);
    p[1] = (uint8_t)((v >> 8) & 0xFFu);
}

static void put_u32_le(uint8_t *p, uint32_t v) {
    p[0] = (uint8_t)(v & 0xFFu);
    p[1] = (uint8_t)((v >> 8) & 0xFFu);
    p[2] = (uint8_t)((v >> 16) & 0xFFu);
    p[3] = (uint8_t)((v >> 24) & 0xFFu);
}

static void put_u64_le(uint8_t *p, uint64_t v) {
    for (unsigned i = 0; i < 8u; ++i) {
        p[i] = (uint8_t)((v >> (i * 8u)) & 0xFFu);
    }
}

static uint16_t get_u16_le(const uint8_t *p) {
    return (uint16_t)((uint16_t)p[0] | ((uint16_t)p[1] << 8));
}

static uint32_t get_u32_le(const uint8_t *p) {
    return (uint32_t)p[0] |
           ((uint32_t)p[1] << 8) |
           ((uint32_t)p[2] << 16) |
           ((uint32_t)p[3] << 24);
}

static uint64_t get_u64_le(const uint8_t *p) {
    uint64_t v = 0;
    for (unsigned i = 0; i < 8u; ++i) {
        v |= ((uint64_t)p[i]) << (i * 8u);
    }
    return v;
}

static void copy_cstr(char *dst, size_t cap, const char *src) {
    if (!dst || cap == 0u) {
        return;
    }
    if (!src) {
        dst[0] = '\0';
        return;
    }
    size_t n = strlen(src);
    if (n >= cap) {
        n = cap - 1u;
    }
    memcpy(dst, src, n);
    dst[n] = '\0';
}

/* ---- Bounded local KV store ---- */

static bool memstore_get(void *ctx, const char *key, csg_sync_record_t *out_rec) {
    csg_sync_memstore_t *ms = (csg_sync_memstore_t *)ctx;
    if (!ms || !key || !out_rec) {
        return false;
    }
    for (uint32_t i = 0; i < CSG_SYNC_MEMSTORE_CAP; ++i) {
        if (ms->slots[i].occupied && !ms->slots[i].tombstone &&
            strcmp(ms->slots[i].rec.key, key) == 0) {
            *out_rec = ms->slots[i].rec;
            return true;
        }
    }
    return false;
}

static bool memstore_put(void *ctx, const csg_sync_record_t *rec) {
    csg_sync_memstore_t *ms = (csg_sync_memstore_t *)ctx;
    if (!ms || !rec || rec->key[0] == '\0') {
        return false;
    }
    int free_idx = -1;
    int tomb_idx = -1;
    for (uint32_t i = 0; i < CSG_SYNC_MEMSTORE_CAP; ++i) {
        if (ms->slots[i].occupied) {
            if (strcmp(ms->slots[i].rec.key, rec->key) == 0) {
                if (ms->slots[i].tombstone) {
                    ms->slots[i].tombstone = 0u;
                    ms->count++;
                }
                ms->slots[i].rec = *rec;
                return true;
            }
            if (ms->slots[i].tombstone && tomb_idx < 0) {
                tomb_idx = (int)i;
            }
        } else if (free_idx < 0) {
            free_idx = (int)i;
        }
    }
    int dst = (free_idx >= 0) ? free_idx : tomb_idx;
    if (dst < 0) {
        return false;
    }
    ms->slots[dst].occupied = 1u;
    ms->slots[dst].tombstone = 0u;
    ms->slots[dst].server_version = 0u;
    ms->slots[dst].rec = *rec;
    ms->count++;
    return true;
}

static bool memstore_del(void *ctx, const char *key) {
    csg_sync_memstore_t *ms = (csg_sync_memstore_t *)ctx;
    if (!ms || !key) {
        return false;
    }
    for (uint32_t i = 0; i < CSG_SYNC_MEMSTORE_CAP; ++i) {
        if (ms->slots[i].occupied && strcmp(ms->slots[i].rec.key, key) == 0) {
            if (!ms->slots[i].tombstone) {
                /* Retain server_version as a tombstone so pending delete flush
                 * sends the true current version instead of version=0. */
                ms->slots[i].tombstone = 1u;
                ms->slots[i].rec.op = (uint8_t)CSG_SYNC_OP_DELETE;
                ms->slots[i].rec.value_len = 0u;
                if (ms->count > 0u) {
                    ms->count--;
                }
                return true;
            }
            return false;
        }
    }
    return false;
}

void csg_sync_memstore_init(csg_sync_memstore_t *ms) {
    if (!ms) {
        return;
    }
    memset(ms, 0, sizeof(*ms));
}

csg_sync_store_ops_t csg_sync_memstore_ops(csg_sync_memstore_t *ms) {
    csg_sync_store_ops_t ops;
    ops.ctx = ms;
    ops.get_record = memstore_get;
    ops.put_record = memstore_put;
    ops.del_record = memstore_del;
    return ops;
}

bool csg_sync_memstore_get_version(
    const csg_sync_memstore_t *ms,
    const char *key,
    uint64_t *out_version
) {
    if (!ms || !key || !out_version) {
        return false;
    }
    for (uint32_t i = 0; i < CSG_SYNC_MEMSTORE_CAP; ++i) {
        if (ms->slots[i].occupied && strcmp(ms->slots[i].rec.key, key) == 0) {
            *out_version = ms->slots[i].server_version;
            return true;
        }
    }
    return false;
}

bool csg_sync_memstore_set_version(
    csg_sync_memstore_t *ms,
    const char *key,
    uint64_t version
) {
    if (!ms || !key) {
        return false;
    }
    for (uint32_t i = 0; i < CSG_SYNC_MEMSTORE_CAP; ++i) {
        if (ms->slots[i].occupied && strcmp(ms->slots[i].rec.key, key) == 0) {
            ms->slots[i].server_version = version;
            return true;
        }
    }
    return false;
}

/* ---- Keyspace and per-account isolation ---- */

static const char *domain_segment(csg_sync_domain_t domain) {
    switch (domain) {
        case CSG_SYNC_DOMAIN_SETTINGS: return "settings";
        case CSG_SYNC_DOMAIN_CHATS:    return "chats";
        case CSG_SYNC_DOMAIN_SESSIONS: return "sessions";
        case CSG_SYNC_DOMAIN_ACCOUNTS: return "accounts";
        default:                       return NULL;
    }
}

static bool segment_valid(const char *s, bool allow_slash) {
    if (!s || s[0] == '\0') {
        return false;
    }
    for (const char *p = s; *p != '\0'; ++p) {
        if (*p == '.' && p[1] == '.') {
            return false;
        }
        if (!allow_slash && *p == '/') {
            return false;
        }
        if ((unsigned char)*p < 0x21u || (unsigned char)*p > 0x7Eu) {
            return false;
        }
    }
    return true;
}

bool csg_sync_format_key(
    const char *account_id,
    csg_sync_domain_t domain,
    const char *item_id,
    char *out_key,
    size_t out_cap
) {
    const char *dom = domain_segment(domain);
    if (!dom || !out_key || out_cap == 0u) {
        return false;
    }
    if (!segment_valid(account_id, false) || !segment_valid(item_id, true)) {
        return false;
    }
    int n = snprintf(out_key, out_cap, "acct/%s/%s/%s", account_id, dom, item_id);
    if (n < 0 || (size_t)n >= out_cap || (size_t)n >= CSG_SYNC_KEY_MAX) {
        out_key[0] = '\0';
        return false;
    }
    return true;
}

bool csg_sync_key_matches_account(const char *key, const char *account_id) {
    if (!key || !account_id || account_id[0] == '\0') {
        return false;
    }
    if (strncmp(key, "acct/", 5u) != 0) {
        return false;
    }
    size_t alen = strlen(account_id);
    if (strncmp(key + 5u, account_id, alen) != 0) {
        return false;
    }
    return key[5u + alen] == '/';
}

/* ---- Envelope encode / decode (carries key_version + Lamport/HLC) ---- */

static bool encode_envelope(
    const csg_sync_record_t *rec,
    uint8_t key_version,
    uint8_t *out,
    size_t out_cap,
    size_t *out_len
) {
    size_t need = CSG_SYNC_ENV_HEADER + (size_t)rec->value_len;
    if (!out || !out_len || need > out_cap) {
        return false;
    }
    out[0] = CSG_SYNC_ENV_MAGIC0;
    out[1] = CSG_SYNC_ENV_MAGIC1;
    out[2] = key_version;
    out[3] = 0u; /* reserved */
    put_u32_le(out + 4u, rec->lamport);
    put_u64_le(out + 8u, rec->hlc_ms);
    put_u32_le(out + 16u, rec->device_id);
    put_u16_le(out + 20u, rec->value_len);
    if (rec->value_len > 0u) {
        memcpy(out + CSG_SYNC_ENV_HEADER, rec->value, rec->value_len);
    }
    *out_len = need;
    return true;
}

static unsigned char ascii_lower(unsigned char c) {
    return (c >= 'A' && c <= 'Z') ? (unsigned char)(c + 32) : c;
}

static bool starts_with_ci(const char *s, const char *pfx) {
    while (*pfx != '\0') {
        if (*s == '\0' || ascii_lower((unsigned char)*s) != ascii_lower((unsigned char)*pfx)) {
            return false;
        }
        s++;
        pfx++;
    }
    return true;
}

static bool is_auth_delim(char c) {
    return c == '\0' || c == ':' || c == '/' || c == '?' || c == '#';
}

static bool is_valid_sync_base_url(const char *url) {
    if (!url || url[0] == '\0') {
        return false;
    }
    for (const unsigned char *p = (const unsigned char *)url; *p != '\0'; ++p) {
        if (*p <= 0x20u || *p >= 0x7Fu || *p == '\\') {
            return false;
        }
    }
    const char *auth = NULL;
    bool is_https = false;
    if (starts_with_ci(url, "https://")) {
        auth = url + 8u;
        is_https = true;
    } else if (starts_with_ci(url, "http://")) {
        auth = url + 7u;
    } else {
        return false;
    }
    if (*auth == '\0' || *auth == '/' || *auth == '?' || *auth == '#' || *auth == ':') {
        return false;
    }
    /* Reject userinfo (@) in authority to prevent host confusion. */
    for (const char *q = auth; *q != '\0' && *q != '/' && *q != '?' && *q != '#'; ++q) {
        if (*q == '@') {
            return false;
        }
    }
    if (is_https) {
        return true;
    }
    if (strncmp(auth, "127.0.0.1", 9u) == 0 && is_auth_delim(auth[9])) {
        return true;
    }
    if (starts_with_ci(auth, "localhost") && is_auth_delim(auth[9])) {
        return true;
    }
    if (strncmp(auth, "[::1]", 5u) == 0 && is_auth_delim(auth[5])) {
        return true;
    }
    return false;
}

static bool decode_envelope(
    const csg_hw_sync_record_t *wire,
    csg_sync_record_t *out_rec,
    uint8_t *out_key_version
) {
    if (!wire || !out_rec || wire->entity_id[0] == '\0') {
        return false;
    }
    if (!wire->payload && wire->payload_len > 0u) {
        return false;
    }
    memset(out_rec, 0, sizeof(*out_rec));
    copy_cstr(out_rec->key, sizeof(out_rec->key), wire->entity_id);
    out_rec->op = (wire->op == CSG_HW_SYNC_OP_DEL)
        ? (uint8_t)CSG_SYNC_OP_DELETE
        : (uint8_t)CSG_SYNC_OP_PUT;

    if (wire->payload && wire->payload_len >= CSG_SYNC_ENV_HEADER &&
        wire->payload[0] == CSG_SYNC_ENV_MAGIC0 &&
        wire->payload[1] == CSG_SYNC_ENV_MAGIC1) {
        uint16_t vlen = get_u16_le(wire->payload + 20u);
        if ((size_t)CSG_SYNC_ENV_HEADER + (size_t)vlen != wire->payload_len ||
            vlen > CSG_SYNC_VALUE_MAX) {
            return false;
        }
        if (out_key_version) {
            *out_key_version = wire->payload[2];
        }
        out_rec->lamport = get_u32_le(wire->payload + 4u);
        out_rec->hlc_ms = get_u64_le(wire->payload + 8u);
        out_rec->device_id = get_u32_le(wire->payload + 16u);
        out_rec->value_len = vlen;
        if (vlen > 0u) {
            memcpy(out_rec->value, wire->payload + CSG_SYNC_ENV_HEADER, vlen);
        }
        return true;
    }

    /* Raw payload fallback if another client did not wrap in CSG envelope. */
    if (wire->payload_len > CSG_SYNC_VALUE_MAX) {
        return false;
    }
    if (out_key_version) {
        *out_key_version = 1u;
    }
    out_rec->hlc_ms = wire->updated_ms > 0 ? (uint64_t)wire->updated_ms : 0u;
    out_rec->lamport = (uint32_t)(wire->version & 0xFFFFFFFFu);
    out_rec->value_len = (uint16_t)wire->payload_len;
    if (wire->payload && wire->payload_len > 0u) {
        memcpy(out_rec->value, wire->payload, wire->payload_len);
    }
    return true;
}

/* ---- Public binding lifecycle ---- */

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
) {
    if (!b || !segment_valid(account_id, false) || !chain_id || !device_id) {
        return false;
    }
    memset(b, 0, sizeof(*b));
    csg_sync_memstore_init(&b->local_store);
    copy_cstr(b->account_id, sizeof(b->account_id), account_id);
    copy_cstr(b->base_url, sizeof(b->base_url), base_url ? base_url : "");
    memcpy(b->chain_id, chain_id, CSG_HW_CHAIN_ID_LEN);
    memcpy(b->device_id_bytes, device_id, CSG_HW_DEVICE_ID_LEN);
    b->account_role = account_role;
    b->transport = transport;
    b->key_version = 1u;
    if (transport.get_cursor && transport.ctx) {
        b->cursor = transport.get_cursor(transport.ctx);
    }

    csg_sync_init(
        &b->core,
        derive_u32_device_id(device_id),
        csg_sync_memstore_ops(&b->local_store),
        conflict_cb,
        conflict_ctx
    );
    return true;
}

bool csg_sync_bind_init_from_accounts(
    csg_sync_binding_t *b,
    const csg_account_store_t *store,
    const char *base_url,
    const uint8_t chain_id[CSG_HW_CHAIN_ID_LEN],
    const uint8_t device_id[CSG_HW_DEVICE_ID_LEN],
    csg_sync_transport_ops_t transport,
    csg_sync_conflict_fn conflict_cb,
    void *conflict_ctx
) {
    const csg_account_t *primary = csg_accounts_select_for_ide(store);
    if (!primary || primary->role != CSG_ROLE_PRIMARY) {
        return false;
    }
    return csg_sync_bind_init(
        b,
        primary->id,
        CSG_ROLE_PRIMARY,
        base_url,
        chain_id,
        device_id,
        transport,
        conflict_cb,
        conflict_ctx
    );
}

bool csg_sync_bind_refresh_role(
    csg_sync_binding_t *b,
    const csg_account_store_t *store
) {
    if (!b || !store) {
        return false;
    }
    const csg_account_t *primary = csg_accounts_select_for_ide(store);
    if (primary && strcmp(primary->id, b->account_id) == 0) {
        b->account_role = CSG_ROLE_PRIMARY;
        return true;
    }
    b->account_role = CSG_ROLE_ROTATION;
    return false;
}

int csg_sync_bind_set_url(csg_sync_binding_t *b, const char *base_url) {
    if (!b || !base_url || base_url[0] == '\0') {
        return CSG_HW_SYNC_ERR_ARG;
    }
    if (strlen(base_url) >= CSG_HW_URL_MAX) {
        return CSG_HW_SYNC_ERR_BUF;
    }
    if (!is_valid_sync_base_url(base_url)) {
        return CSG_HW_SYNC_ERR_ARG;
    }
    if (b->transport.set_base_url && b->transport.ctx) {
        int rc = b->transport.set_base_url(b->transport.ctx, base_url);
        if (rc != CSG_HW_SYNC_OK) {
            return rc;
        }
    }
    copy_cstr(b->base_url, sizeof(b->base_url), base_url);
    return CSG_HW_SYNC_OK;
}

void csg_sync_bind_set_key_version(csg_sync_binding_t *b, uint8_t key_version) {
    if (!b || key_version == 0u) {
        return;
    }
    b->key_version = key_version;
}

void csg_sync_bind_set_account_role(
    csg_sync_binding_t *b,
    csg_account_role_t role
) {
    if (!b) {
        return;
    }
    b->account_role = role;
}

static bool put_domain_entity(
    csg_sync_binding_t *b,
    csg_sync_domain_t domain,
    const char *item_id,
    csg_sync_op_kind_t op,
    const uint8_t *value,
    uint16_t value_len,
    uint64_t now_ms
) {
    if (!b || b->account_role != CSG_ROLE_PRIMARY) {
        return false;
    }
    char key[CSG_SYNC_KEY_MAX];
    if (!csg_sync_format_key(b->account_id, domain, item_id, key, sizeof(key))) {
        return false;
    }
    return csg_sync_append(&b->core, op, key, value, value_len, now_ms);
}

bool csg_sync_put_setting(
    csg_sync_binding_t *b,
    const char *setting_key,
    const uint8_t *value,
    uint16_t value_len,
    uint64_t now_ms
) {
    return put_domain_entity(
        b, CSG_SYNC_DOMAIN_SETTINGS, setting_key, CSG_SYNC_OP_PUT, value, value_len, now_ms
    );
}

bool csg_sync_put_chat(
    csg_sync_binding_t *b,
    const char *chat_id,
    const uint8_t *value,
    uint16_t value_len,
    uint64_t now_ms
) {
    return put_domain_entity(
        b, CSG_SYNC_DOMAIN_CHATS, chat_id, CSG_SYNC_OP_PUT, value, value_len, now_ms
    );
}

bool csg_sync_put_session(
    csg_sync_binding_t *b,
    const char *session_id,
    const uint8_t *value,
    uint16_t value_len,
    uint64_t now_ms
) {
    return put_domain_entity(
        b, CSG_SYNC_DOMAIN_SESSIONS, session_id, CSG_SYNC_OP_PUT, value, value_len, now_ms
    );
}

bool csg_sync_put_account_state(
    csg_sync_binding_t *b,
    const char *subkey,
    const uint8_t *value,
    uint16_t value_len,
    uint64_t now_ms
) {
    return put_domain_entity(
        b, CSG_SYNC_DOMAIN_ACCOUNTS, subkey, CSG_SYNC_OP_PUT, value, value_len, now_ms
    );
}

bool csg_sync_delete_entity(
    csg_sync_binding_t *b,
    csg_sync_domain_t domain,
    const char *item_id,
    uint64_t now_ms
) {
    return put_domain_entity(
        b, domain, item_id, CSG_SYNC_OP_DELETE, NULL, 0u, now_ms
    );
}

/* ---- Push and pull over transport ---- */

static void requeue_records(
    csg_sync_state_t *s,
    const csg_sync_record_t *recs,
    uint32_t count
) {
    if (!s || !recs || count == 0u) {
        return;
    }
    /* Prepend failed batch back onto the head preserving original FIFO order. */
    for (uint32_t i = count; i > 0u; --i) {
        if (s->count >= CSG_SYNC_OPLOG_CAP) {
            break;
        }
        s->head = (s->head + CSG_SYNC_OPLOG_CAP - 1u) % CSG_SYNC_OPLOG_CAP;
        s->oplog[s->head] = recs[i - 1u];
        s->count++;
    }
}

int csg_sync_bind_flush(
    csg_sync_binding_t *b,
    uint64_t *out_conflict_version
) {
    if (!b || !b->transport.push || !b->transport.ctx) {
        return CSG_HW_SYNC_ERR_ARG;
    }
    if (b->account_role != CSG_ROLE_PRIMARY) {
        return CSG_HW_SYNC_ERR_AUTH;
    }
    if (b->core.count == 0u) {
        return CSG_HW_SYNC_OK;
    }

    csg_sync_record_t drained[CSG_SYNC_PUSH_BATCH_MAX];
    csg_hw_sync_record_t wire[CSG_SYNC_PUSH_BATCH_MAX];
    uint8_t payloads[CSG_SYNC_PUSH_BATCH_MAX][CSG_SYNC_ENV_HEADER + CSG_SYNC_VALUE_MAX];

    uint32_t n = csg_sync_drain_pending(&b->core, drained, CSG_SYNC_PUSH_BATCH_MAX);
    if (n == 0u) {
        return CSG_HW_SYNC_OK;
    }

    for (uint32_t i = 0; i < n; ++i) {
        memset(&wire[i], 0, sizeof(wire[i]));
        copy_cstr(wire[i].entity_id, sizeof(wire[i].entity_id), drained[i].key);
        uint64_t ver = 0u;
        (void)csg_sync_memstore_get_version(&b->local_store, drained[i].key, &ver);
        /* Account for earlier mutations to the same key within this batch. */
        for (uint32_t j = 0; j < i; ++j) {
            if (strcmp(drained[j].key, drained[i].key) == 0) {
                ver++;
            }
        }
        wire[i].version = ver;
        wire[i].updated_ms = (int64_t)drained[i].hlc_ms;
        wire[i].op = (drained[i].op == (uint8_t)CSG_SYNC_OP_DELETE)
            ? CSG_HW_SYNC_OP_DEL
            : CSG_HW_SYNC_OP_PUT;

        size_t plen = 0u;
        if (!encode_envelope(
                &drained[i],
                b->key_version,
                payloads[i],
                sizeof(payloads[i]),
                &plen)) {
            requeue_records(&b->core, drained, n);
            return CSG_HW_SYNC_ERR_BUF;
        }
        wire[i].payload = payloads[i];
        wire[i].payload_len = plen;
        wire[i].payload_cap = sizeof(payloads[i]);
    }

    csg_hw_sync_cursor_t new_cursor = b->cursor;
    uint64_t conflict_ver = 0u;
    int rc = b->transport.push(
        b->transport.ctx,
        wire,
        (size_t)n,
        &new_cursor,
        &conflict_ver
    );
    if (out_conflict_version) {
        *out_conflict_version = conflict_ver;
    }
    if (rc != CSG_HW_SYNC_OK) {
        requeue_records(&b->core, drained, n);
        return rc;
    }

    for (uint32_t i = 0; i < n; ++i) {
        uint64_t ver = 0u;
        if (csg_sync_memstore_get_version(&b->local_store, drained[i].key, &ver)) {
            (void)csg_sync_memstore_set_version(&b->local_store, drained[i].key, ver + 1u);
        }
    }
    if (new_cursor.seq > b->cursor.seq) {
        b->cursor = new_cursor;
    }
    b->pushed_records += n;
    return CSG_HW_SYNC_OK;
}

int csg_sync_bind_pull(
    csg_sync_binding_t *b,
    uint8_t *arena,
    size_t arena_cap,
    size_t *out_applied,
    int *out_has_more
) {
    if (!b || !b->transport.pull || !b->transport.ctx || !arena || arena_cap == 0u) {
        return CSG_HW_SYNC_ERR_ARG;
    }
    if (out_applied) {
        *out_applied = 0u;
    }
    if (out_has_more) {
        *out_has_more = 0;
    }

    csg_hw_sync_record_t wire[CSG_SYNC_PULL_BATCH_MAX];
    memset(wire, 0, sizeof(wire));
    size_t count = 0u;
    csg_hw_sync_cursor_t next_cursor = b->cursor;
    int has_more = 0;

    int rc = b->transport.pull(
        b->transport.ctx,
        wire,
        CSG_SYNC_PULL_BATCH_MAX,
        &count,
        arena,
        arena_cap,
        &next_cursor,
        &has_more
    );
    if (rc != CSG_HW_SYNC_OK) {
        return rc;
    }

    size_t applied = 0u;
    for (size_t i = 0; i < count; ++i) {
        if (!csg_sync_key_matches_account(wire[i].entity_id, b->account_id)) {
            b->rejected_foreign_records++;
            continue;
        }
        csg_sync_record_t rec;
        uint8_t kver = 1u;
        if (!decode_envelope(&wire[i], &rec, &kver)) {
            continue;
        }
        if (csg_sync_apply_remote(&b->core, &rec)) {
            (void)csg_sync_memstore_set_version(
                &b->local_store, rec.key, wire[i].version
            );
            applied++;
        }
        b->pulled_records++;
    }

    if (next_cursor.seq > b->cursor.seq) {
        b->cursor = next_cursor;
        if (b->transport.set_cursor) {
            b->transport.set_cursor(b->transport.ctx, next_cursor);
        }
    }
    if (out_applied) {
        *out_applied = applied;
    }
    if (out_has_more) {
        *out_has_more = has_more;
    }
    return CSG_HW_SYNC_OK;
}

/* ---- Local change log + cursor checkpoint persistence ---- */

bool csg_sync_bind_serialize_state(
    const csg_sync_binding_t *b,
    uint8_t *out_buf,
    size_t out_cap,
    size_t *out_len
) {
    if (!b || !out_buf || !out_len) {
        return false;
    }
    size_t pending = (size_t)b->core.count;
    size_t need = CSG_SYNC_STATE_HDR_SIZE + pending * CSG_SYNC_STATE_REC_SIZE + 8u;
    if (need > out_cap) {
        return false;
    }

    memset(out_buf, 0, need);
    size_t off = 0u;
    memcpy(out_buf + off, "CSGSYNC1", CSG_SYNC_STATE_MAGIC_LEN); off += 8u;
    put_u32_le(out_buf + off, CSG_SYNC_STATE_VERSION); off += 4u;
    out_buf[off++] = b->key_version;
    out_buf[off++] = (uint8_t)b->account_role;
    off += 2u; /* reserved */
    put_u64_le(out_buf + off, b->cursor.seq); off += 8u;
    put_u32_le(out_buf + off, b->core.lamport); off += 4u;
    put_u32_le(out_buf + off, b->core.count); off += 4u;
    memcpy(out_buf + off, b->chain_id, CSG_HW_CHAIN_ID_LEN); off += CSG_HW_CHAIN_ID_LEN;
    memcpy(out_buf + off, b->device_id_bytes, CSG_HW_DEVICE_ID_LEN); off += CSG_HW_DEVICE_ID_LEN;
    memcpy(out_buf + off, b->account_id, CSG_SYNC_ACCOUNT_ID_MAX); off += CSG_SYNC_ACCOUNT_ID_MAX;
    memcpy(out_buf + off, b->base_url, CSG_HW_URL_MAX); off += CSG_HW_URL_MAX;
    /* off is now 416 == CSG_SYNC_STATE_HDR_SIZE */

    for (uint32_t i = 0; i < b->core.count; ++i) {
        uint32_t slot = (b->core.head + i) % CSG_SYNC_OPLOG_CAP;
        const csg_sync_record_t *r = &b->core.oplog[slot];
        put_u64_le(out_buf + off, r->hlc_ms); off += 8u;
        put_u32_le(out_buf + off, r->lamport); off += 4u;
        put_u32_le(out_buf + off, r->device_id); off += 4u;
        out_buf[off++] = r->op;
        out_buf[off++] = 0u;
        put_u16_le(out_buf + off, r->value_len); off += 2u;
        memcpy(out_buf + off, r->key, CSG_SYNC_KEY_MAX); off += CSG_SYNC_KEY_MAX;
        memcpy(out_buf + off, r->value, CSG_SYNC_VALUE_MAX); off += CSG_SYNC_VALUE_MAX;
    }

    uint64_t csum = fnv1a_64(out_buf, off);
    put_u64_le(out_buf + off, csum);
    off += 8u;
    *out_len = off;
    return true;
}

bool csg_sync_bind_deserialize_state(
    csg_sync_binding_t *b,
    const uint8_t *buf,
    size_t len
) {
    if (!b || !buf || len < CSG_SYNC_STATE_HDR_SIZE + 8u) {
        return false;
    }
    if (memcmp(buf, "CSGSYNC1", CSG_SYNC_STATE_MAGIC_LEN) != 0) {
        return false;
    }
    uint64_t expected = get_u64_le(buf + len - 8u);
    uint64_t actual = fnv1a_64(buf, len - 8u);
    if (expected != actual) {
        return false;
    }

    size_t off = 8u;
    uint32_t ver = get_u32_le(buf + off); off += 4u;
    if (ver != CSG_SYNC_STATE_VERSION) {
        return false;
    }
    uint8_t key_ver = buf[off++];
    uint8_t role = buf[off++];
    off += 2u;
    uint64_t cursor_seq = get_u64_le(buf + off); off += 8u;
    uint32_t lamport = get_u32_le(buf + off); off += 4u;
    uint32_t pending = get_u32_le(buf + off); off += 4u;
    if (pending > CSG_SYNC_OPLOG_CAP) {
        return false;
    }
    if (CSG_SYNC_STATE_HDR_SIZE + (size_t)pending * CSG_SYNC_STATE_REC_SIZE + 8u != len) {
        return false;
    }

    memcpy(b->chain_id, buf + off, CSG_HW_CHAIN_ID_LEN); off += CSG_HW_CHAIN_ID_LEN;
    memcpy(b->device_id_bytes, buf + off, CSG_HW_DEVICE_ID_LEN); off += CSG_HW_DEVICE_ID_LEN;
    memcpy(b->account_id, buf + off, CSG_SYNC_ACCOUNT_ID_MAX);
    b->account_id[CSG_SYNC_ACCOUNT_ID_MAX - 1u] = '\0';
    off += CSG_SYNC_ACCOUNT_ID_MAX;
    memcpy(b->base_url, buf + off, CSG_HW_URL_MAX);
    b->base_url[CSG_HW_URL_MAX - 1u] = '\0';
    off += CSG_HW_URL_MAX;

    b->key_version = key_ver == 0u ? 1u : key_ver;
    b->account_role = (role == (uint8_t)CSG_ROLE_PRIMARY)
        ? CSG_ROLE_PRIMARY
        : CSG_ROLE_ROTATION;
    b->cursor.seq = cursor_seq;
    b->core.device_id = derive_u32_device_id(b->device_id_bytes);
    b->core.lamport = lamport;
    b->core.head = 0u;
    b->core.count = 0u;

    for (uint32_t i = 0; i < pending; ++i) {
        csg_sync_record_t r;
        memset(&r, 0, sizeof(r));
        r.hlc_ms = get_u64_le(buf + off); off += 8u;
        r.lamport = get_u32_le(buf + off); off += 4u;
        r.device_id = get_u32_le(buf + off); off += 4u;
        r.op = buf[off++];
        off++; /* pad */
        r.value_len = get_u16_le(buf + off); off += 2u;
        if (r.value_len > CSG_SYNC_VALUE_MAX) {
            return false;
        }
        memcpy(r.key, buf + off, CSG_SYNC_KEY_MAX);
        r.key[CSG_SYNC_KEY_MAX - 1u] = '\0';
        off += CSG_SYNC_KEY_MAX;
        memcpy(r.value, buf + off, CSG_SYNC_VALUE_MAX);
        off += CSG_SYNC_VALUE_MAX;

        b->core.oplog[b->core.count++] = r;
    }

    if (b->transport.set_cursor && b->transport.ctx) {
        b->transport.set_cursor(b->transport.ctx, b->cursor);
    }
    return true;
}

/* ---- window.agyRemoteSyncBridge parity surface (sync-multimonitor-0002) ---- */

static void emit_bridge_event(
    const csg_sync_binding_t *b,
    csg_sync_bridge_event_kind_t kind,
    const char *entity_id
) {
    if (b && b->event_cb) {
        b->event_cb(b->event_ctx, kind, entity_id ? entity_id : "", b->cursor.seq);
    }
}

void csg_sync_bridge_set_event_cb(
    csg_sync_binding_t *b,
    csg_sync_bridge_event_fn cb,
    void *ctx
) {
    if (!b) {
        return;
    }
    b->event_cb = cb;
    b->event_ctx = ctx;
}

bool csg_sync_bridge_get_state(
    const csg_sync_binding_t *b,
    csg_sync_bridge_state_t *out_state
) {
    if (!b || !out_state) {
        return false;
    }
    memset(out_state, 0, sizeof(*out_state));
    copy_cstr(out_state->account_id, sizeof(out_state->account_id), b->account_id);
    copy_cstr(out_state->base_url, sizeof(out_state->base_url), b->base_url);
    out_state->account_role = b->account_role;
    out_state->cursor_seq = b->cursor.seq;
    out_state->pending_count = b->core.count;
    out_state->lamport = b->core.lamport;
    out_state->key_version = b->key_version;
    out_state->pushed_records = b->pushed_records;
    out_state->pulled_records = b->pulled_records;
    out_state->rejected_foreign_records = b->rejected_foreign_records;
    return true;
}

bool csg_sync_bridge_update_draft(
    csg_sync_binding_t *b,
    const char *conversation_id,
    const uint8_t *draft_utf8,
    uint16_t draft_len,
    uint64_t now_ms
) {
    bool ok = csg_sync_put_chat(b, conversation_id, draft_utf8, draft_len, now_ms);
    if (ok) {
        emit_bridge_event(b, CSG_SYNC_EVT_DRAFT_UPDATED, conversation_id);
    }
    return ok;
}

bool csg_sync_bridge_push_storage(
    csg_sync_binding_t *b,
    const char *storage_key,
    const uint8_t *value_utf8,
    uint16_t value_len,
    uint64_t now_ms
) {
    bool ok = csg_sync_put_setting(b, storage_key, value_utf8, value_len, now_ms);
    if (ok) {
        emit_bridge_event(b, CSG_SYNC_EVT_STORAGE_PUSHED, storage_key);
    }
    return ok;
}

#ifndef __EMSCRIPTEN__
static uint8_t g_state_io_buf[CSG_SYNC_STATE_BUF_MAX];

#ifndef _WIN32
static bool bind_write_all_fd(int fd, const uint8_t *buf, size_t len) {
    size_t done = 0u;
    while (done < len) {
        ssize_t n = write(fd, buf + done, len - done);
        if (n < 0) {
            if (errno == EINTR) continue;
            return false;
        }
        if (n == 0) return false;
        done += (size_t)n;
    }
    return true;
}

bool csg_sync_bind_save_file(const csg_sync_binding_t *b, const char *path) {
    if (!b || !path || path[0] == '\0') {
        return false;
    }
    size_t len = 0u;
    if (!csg_sync_bind_serialize_state(b, g_state_io_buf, sizeof(g_state_io_buf), &len)) {
        return false;
    }
    char tmp_path[528];
    int n = snprintf(tmp_path, sizeof(tmp_path), "%s.tmp.XXXXXX", path);
    if (n <= 0 || (size_t)n >= sizeof(tmp_path)) {
        return false;
    }
    int fd = mkstemp(tmp_path);
    if (fd < 0) {
        return false;
    }
    bool ok = fchmod(fd, S_IRUSR | S_IWUSR) == 0 &&
              bind_write_all_fd(fd, g_state_io_buf, len) &&
              fsync(fd) == 0;
    int rc = close(fd);
    if (!ok || rc != 0) {
        (void)unlink(tmp_path);
        return false;
    }
    if (rename(tmp_path, path) != 0) {
        (void)unlink(tmp_path);
        return false;
    }
    return true;
}

bool csg_sync_bind_load_file(csg_sync_binding_t *b, const char *path) {
    if (!b || !path || path[0] == '\0') {
        return false;
    }
    int fd = open(path, O_RDONLY | O_NOFOLLOW);
    if (fd < 0) {
        return false;
    }
    struct stat sb;
    if (fstat(fd, &sb) != 0 || !S_ISREG(sb.st_mode) ||
        sb.st_size <= 0 || (uint64_t)sb.st_size > sizeof(g_state_io_buf)) {
        (void)close(fd);
        return false;
    }
    size_t total = 0u;
    while (total < sizeof(g_state_io_buf)) {
        ssize_t n = read(fd, g_state_io_buf + total, sizeof(g_state_io_buf) - total);
        if (n < 0) {
            if (errno == EINTR) continue;
            (void)close(fd);
            return false;
        }
        if (n == 0) break;
        total += (size_t)n;
    }
    uint8_t extra = 0u;
    if (total == sizeof(g_state_io_buf)) {
        ssize_t n;
        do {
            n = read(fd, &extra, 1u);
        } while (n < 0 && errno == EINTR);
        if (n != 0) {
            (void)close(fd);
            return false;
        }
    }
    (void)close(fd);
    if (total == 0u) {
        return false;
    }
    return csg_sync_bind_deserialize_state(b, g_state_io_buf, total);
}
#else
bool csg_sync_bind_save_file(const csg_sync_binding_t *b, const char *path) {
    if (!b || !path || path[0] == '\0') {
        return false;
    }
    size_t len = 0u;
    if (!csg_sync_bind_serialize_state(b, g_state_io_buf, sizeof(g_state_io_buf), &len)) {
        return false;
    }
    char tmp_path[512];
    int n = snprintf(tmp_path, sizeof(tmp_path), "%s.tmp", path);
    if (n < 0 || (size_t)n >= sizeof(tmp_path)) {
        return false;
    }
    FILE *f = fopen(tmp_path, "wb");
    if (!f) {
        return false;
    }
    size_t wr = fwrite(g_state_io_buf, 1u, len, f);
    int rc = fclose(f);
    if (wr != len || rc != 0) {
        (void)remove(tmp_path);
        return false;
    }
    (void)remove(path);
    if (rename(tmp_path, path) != 0) {
        (void)remove(tmp_path);
        return false;
    }
    return true;
}

bool csg_sync_bind_load_file(csg_sync_binding_t *b, const char *path) {
    if (!b || !path || path[0] == '\0') {
        return false;
    }
    FILE *f = fopen(path, "rb");
    if (!f) {
        return false;
    }
    size_t rd = fread(g_state_io_buf, 1u, sizeof(g_state_io_buf), f);
    int eof_ok = feof(f) || rd < sizeof(g_state_io_buf);
    (void)fclose(f);
    if (!eof_ok || rd == 0u) {
        return false;
    }
    return csg_sync_bind_deserialize_state(b, g_state_io_buf, rd);
}
#endif
#endif

/* ---- Direct holyWisp libholywisp-sync.a bridge ---- */
#ifdef CSG_HAVE_HOLYWISP_SYNC
static int hw_bridge_push(
    void *ctx,
    const csg_hw_sync_record_t *records,
    size_t count,
    csg_hw_sync_cursor_t *out_cursor,
    uint64_t *out_conflict_version
) {
    hw_sync_client *c = (hw_sync_client *)ctx;
    hw_sync_record tmp[CSG_SYNC_PUSH_BATCH_MAX];
    if (count > CSG_SYNC_PUSH_BATCH_MAX) {
        return CSG_HW_SYNC_ERR_BUF;
    }
    for (size_t i = 0; i < count; ++i) {
        memset(&tmp[i], 0, sizeof(tmp[i]));
        copy_cstr(tmp[i].entity_id, sizeof(tmp[i].entity_id), records[i].entity_id);
        tmp[i].version = records[i].version;
        tmp[i].seq = records[i].seq;
        tmp[i].updated_ms = records[i].updated_ms;
        tmp[i].op = (hw_sync_op)records[i].op;
        tmp[i].payload = records[i].payload;
        tmp[i].payload_len = records[i].payload_len;
        tmp[i].payload_cap = records[i].payload_cap;
    }
    hw_sync_cursor cur = {0};
    int rc = hw_sync_push(c, tmp, count, &cur, out_conflict_version);
    if (out_cursor) {
        out_cursor->seq = cur.seq;
    }
    return rc;
}

static int hw_bridge_pull(
    void *ctx,
    csg_hw_sync_record_t *out_records,
    size_t max_records,
    size_t *out_count,
    uint8_t *arena,
    size_t arena_cap,
    csg_hw_sync_cursor_t *out_next_cursor,
    int *out_has_more
) {
    hw_sync_client *c = (hw_sync_client *)ctx;
    hw_sync_record tmp[CSG_SYNC_PULL_BATCH_MAX];
    size_t cap = max_records < CSG_SYNC_PULL_BATCH_MAX ? max_records : CSG_SYNC_PULL_BATCH_MAX;
    size_t cnt = 0u;
    hw_sync_cursor next = {0};
    int rc = hw_sync_pull(c, tmp, cap, &cnt, arena, arena_cap, &next, out_has_more);
    if (rc != CSG_HW_SYNC_OK) {
        return rc;
    }
    for (size_t i = 0; i < cnt; ++i) {
        memset(&out_records[i], 0, sizeof(out_records[i]));
        copy_cstr(out_records[i].entity_id, sizeof(out_records[i].entity_id), tmp[i].entity_id);
        out_records[i].version = tmp[i].version;
        out_records[i].seq = tmp[i].seq;
        out_records[i].updated_ms = tmp[i].updated_ms;
        out_records[i].op = (csg_hw_sync_op_t)tmp[i].op;
        out_records[i].payload = tmp[i].payload;
        out_records[i].payload_len = tmp[i].payload_len;
        out_records[i].payload_cap = tmp[i].payload_cap;
    }
    if (out_count) {
        *out_count = cnt;
    }
    if (out_next_cursor) {
        out_next_cursor->seq = next.seq;
    }
    return rc;
}

static csg_hw_sync_cursor_t hw_bridge_get_cursor(const void *ctx) {
    hw_sync_cursor c = hw_sync_get_cursor((const hw_sync_client *)ctx);
    csg_hw_sync_cursor_t out;
    out.seq = c.seq;
    return out;
}

static void hw_bridge_set_cursor(void *ctx, csg_hw_sync_cursor_t cursor) {
    hw_sync_cursor c;
    c.seq = cursor.seq;
    hw_sync_set_cursor((hw_sync_client *)ctx, c);
}

#ifdef CSG_SYNC_LOCAL_HEADER
static int hw_bridge_set_base_url(void *ctx, const char *base_url) {
    return hw_sync_client_set_base_url((hw_sync_client *)ctx, base_url);
}
#endif

csg_sync_transport_ops_t csg_sync_transport_holywisp(hw_sync_client *client) {
    csg_sync_transport_ops_t ops;
    memset(&ops, 0, sizeof(ops));
    ops.ctx = client;
    ops.push = hw_bridge_push;
    ops.pull = hw_bridge_pull;
    ops.get_cursor = hw_bridge_get_cursor;
    ops.set_cursor = hw_bridge_set_cursor;
#ifdef CSG_SYNC_LOCAL_HEADER
    ops.set_base_url = hw_bridge_set_base_url;
#endif
    return ops;
}
#endif
