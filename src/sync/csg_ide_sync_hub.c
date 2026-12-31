#include "csg_ide_sync_hub.h"

#include <string.h>

static const char *const k_ide_names[CSG_IDE_COUNT] = {
    "antigravity",
    "vscode",
    "claude-code",
    "claude-desktop",
    "cursor",
    "opencode",
};

static const char *const k_cat_names[CSG_IDE_CAT_COUNT] = {
    "hook",
    "byok",
    "alias",
    "ws",
    "acct",
};

const char *csg_ide_kind_name(csg_ide_kind_t kind) {
    if ((unsigned)kind >= (unsigned)CSG_IDE_COUNT) {
        return "unknown";
    }
    return k_ide_names[kind];
}

const char *csg_ide_cat_name(csg_ide_sync_cat_t cat) {
    if ((unsigned)cat >= (unsigned)CSG_IDE_CAT_COUNT) {
        return "unknown";
    }
    return k_cat_names[cat];
}

static bool is_valid_ident_char(unsigned char c) {
    return (c >= 'a' && c <= 'z') ||
           (c >= 'A' && c <= 'Z') ||
           (c >= '0' && c <= '9') ||
           c == '-' || c == '_' || c == '.';
}

bool csg_ide_format_key(
    csg_ide_sync_cat_t cat,
    const char *item_name,
    char *out_key,
    size_t out_cap
) {
    if ((unsigned)cat >= (unsigned)CSG_IDE_CAT_COUNT ||
        !item_name || item_name[0] == '\0' || !out_key || out_cap == 0u) {
        return false;
    }
    size_t nlen = strlen(item_name);
    if (nlen > CSG_IDE_ITEM_NAME_MAX) {
        return false;
    }
    for (size_t i = 0; i < nlen; ++i) {
        if (!is_valid_ident_char((unsigned char)item_name[i])) {
            return false;
        }
    }
    const char *prefix = k_cat_names[cat];
    size_t plen = strlen(prefix);
    size_t total = plen + 1u + nlen;
    if (total + 1u > out_cap || total + 1u > CSG_SYNC_KEY_MAX) {
        return false;
    }
    memcpy(out_key, prefix, plen);
    out_key[plen] = '/';
    memcpy(out_key + plen + 1u, item_name, nlen);
    out_key[total] = '\0';
    return true;
}

static bool starts_with_ci(const char *s, size_t len, const char *prefix) {
    size_t plen = strlen(prefix);
    if (len < plen) {
        return false;
    }
    for (size_t i = 0; i < plen; ++i) {
        unsigned char a = (unsigned char)s[i];
        unsigned char b = (unsigned char)prefix[i];
        if (a >= 'A' && a <= 'Z') {
            a = (unsigned char)(a + ('a' - 'A'));
        }
        if (b >= 'A' && b <= 'Z') {
            b = (unsigned char)(b + ('a' - 'A'));
        }
        if (a != b) {
            return false;
        }
    }
    return true;
}

bool csg_ide_validate_byok_endpoint(const char *url, size_t len) {
    if (!url || len == 0u || len > CSG_SYNC_VALUE_MAX) {
        return false;
    }
    for (size_t i = 0; i < len; ++i) {
        unsigned char c = (unsigned char)url[i];
        if (c <= 0x20u || c == 0x7fu) {
            return false;
        }
    }

    size_t scheme_len = 0u;
    bool is_https = starts_with_ci(url, len, "https://");
    bool is_http = starts_with_ci(url, len, "http://");
    if (is_https) {
        scheme_len = 8u;
    } else if (is_http) {
        scheme_len = 7u;
    } else {
        return false;
    }

    const char *authority = url + scheme_len;
    size_t rem = len - scheme_len;
    if (rem == 0u) {
        return false;
    }

    /* Isolate authority (up to first '/', '?', or '#'). */
    size_t auth_len = rem;
    for (size_t i = 0; i < rem; ++i) {
        char c = authority[i];
        if (c == '/' || c == '?' || c == '#') {
            auth_len = i;
            break;
        }
    }
    if (auth_len == 0u) {
        return false;
    }

    /* Reject userinfo ("user:pass@host") in synced endpoint URLs. */
    for (size_t i = 0; i < auth_len; ++i) {
        if (authority[i] == '@') {
            return false;
        }
    }

    /* Plain HTTP is permitted only for local loopback endpoints. */
    if (is_http) {
        bool loopback =
            starts_with_ci(authority, auth_len, "localhost") ||
            starts_with_ci(authority, auth_len, "127.0.0.1") ||
            starts_with_ci(authority, auth_len, "[::1]");
        if (!loopback) {
            return false;
        }
    }

    return true;
}

/* ---- Bounded local KV store with tombstone retention ---- */

void csg_ide_kv_init(csg_ide_kv_t *kv) {
    if (!kv) {
        return;
    }
    memset(kv, 0, sizeof(*kv));
}

static int kv_find_slot(const csg_ide_kv_t *kv, const char *key) {
    for (uint32_t i = 0; i < CSG_IDE_KV_CAP; ++i) {
        if (kv->slots[i].occupied && strcmp(kv->slots[i].rec.key, key) == 0) {
            return (int)i;
        }
    }
    return -1;
}

static bool kv_get_cb(void *ctx, const char *key, csg_sync_record_t *out_rec) {
    const csg_ide_kv_t *kv = (const csg_ide_kv_t *)ctx;
    if (!kv || !key || !out_rec) {
        return false;
    }
    int idx = kv_find_slot(kv, key);
    if (idx < 0) {
        return false;
    }
    *out_rec = kv->slots[idx].rec;
    return true;
}

static bool kv_put_cb(void *ctx, const csg_sync_record_t *rec) {
    csg_ide_kv_t *kv = (csg_ide_kv_t *)ctx;
    if (!kv || !rec || rec->key[0] == '\0') {
        return false;
    }
    int idx = kv_find_slot(kv, rec->key);
    if (idx >= 0) {
        kv->slots[idx].rec = *rec;
        return true;
    }
    for (uint32_t i = 0; i < CSG_IDE_KV_CAP; ++i) {
        if (!kv->slots[i].occupied) {
            kv->slots[i].occupied = 1u;
            kv->slots[i].rec = *rec;
            kv->count++;
            return true;
        }
    }
    return false;
}

/*
 * Retain a tombstone record on delete so older delayed PUT records cannot
 * resurrect a key under LWW merge.
 */
static bool kv_del_cb(void *ctx, const char *key) {
    csg_ide_kv_t *kv = (csg_ide_kv_t *)ctx;
    if (!kv || !key || key[0] == '\0') {
        return false;
    }
    int idx = kv_find_slot(kv, key);
    if (idx >= 0) {
        kv->slots[idx].rec.op = (uint8_t)CSG_SYNC_OP_DELETE;
        kv->slots[idx].rec.value_len = 0u;
        memset(kv->slots[idx].rec.value, 0, sizeof(kv->slots[idx].rec.value));
        return true;
    }
    return false;
}

static csg_sync_store_ops_t kv_store_ops(csg_ide_kv_t *kv) {
    csg_sync_store_ops_t ops;
    ops.ctx = kv;
    ops.get_record = kv_get_cb;
    ops.put_record = kv_put_cb;
    ops.del_record = kv_del_cb;
    return ops;
}

bool csg_ide_kv_get_live(
    const csg_ide_kv_t *kv,
    const char *key,
    csg_sync_record_t *out_rec
) {
    if (!kv || !key || !out_rec) {
        return false;
    }
    int idx = kv_find_slot(kv, key);
    if (idx < 0 || kv->slots[idx].rec.op != (uint8_t)CSG_SYNC_OP_PUT) {
        return false;
    }
    *out_rec = kv->slots[idx].rec;
    return true;
}

uint32_t csg_ide_kv_live_count(const csg_ide_kv_t *kv) {
    if (!kv) {
        return 0u;
    }
    uint32_t n = 0u;
    for (uint32_t i = 0; i < CSG_IDE_KV_CAP; ++i) {
        if (kv->slots[i].occupied &&
            kv->slots[i].rec.op == (uint8_t)CSG_SYNC_OP_PUT) {
            n++;
        }
    }
    return n;
}

static void fnv1a_update(uint64_t *h, const void *data, size_t len) {
    const uint8_t *p = (const uint8_t *)data;
    for (size_t i = 0; i < len; ++i) {
        *h ^= (uint64_t)p[i];
        *h *= 1099511628211ULL;
    }
}

uint64_t csg_ide_kv_digest(const csg_ide_kv_t *kv) {
    uint64_t h = 14695981039346656037ULL;
    if (!kv) {
        return h;
    }
    uint32_t idxs[CSG_IDE_KV_CAP];
    uint32_t n = 0u;
    for (uint32_t i = 0; i < CSG_IDE_KV_CAP; ++i) {
        if (kv->slots[i].occupied &&
            kv->slots[i].rec.op == (uint8_t)CSG_SYNC_OP_PUT) {
            idxs[n++] = i;
        }
    }
    /* Insertion sort by key for order-independent canonical digest. */
    for (uint32_t i = 1u; i < n; ++i) {
        uint32_t cur = idxs[i];
        uint32_t j = i;
        while (j > 0u &&
               strcmp(kv->slots[idxs[j - 1u]].rec.key, kv->slots[cur].rec.key) > 0) {
            idxs[j] = idxs[j - 1u];
            j--;
        }
        idxs[j] = cur;
    }
    for (uint32_t i = 0; i < n; ++i) {
        const csg_sync_record_t *r = &kv->slots[idxs[i]].rec;
        fnv1a_update(&h, r->key, strlen(r->key) + 1u);
        fnv1a_update(&h, &r->lamport, sizeof(r->lamport));
        fnv1a_update(&h, &r->hlc_ms, sizeof(r->hlc_ms));
        fnv1a_update(&h, &r->device_id, sizeof(r->device_id));
        fnv1a_update(&h, &r->value_len, sizeof(r->value_len));
        fnv1a_update(&h, r->value, r->value_len);
    }
    return h;
}

/* ---- Deterministic, idempotent LWW conflict resolution ---- */

csg_sync_resolution_t csg_ide_sync_lww_resolve(
    void *ctx,
    const csg_sync_record_t *local_rec,
    const csg_sync_record_t *remote_rec
) {
    uint64_t *skip_counter = (uint64_t *)ctx;
    if (!local_rec || !remote_rec) {
        return CSG_SYNC_KEEP_LOCAL;
    }
    if (remote_rec->lamport != local_rec->lamport) {
        return remote_rec->lamport > local_rec->lamport
            ? CSG_SYNC_TAKE_REMOTE
            : CSG_SYNC_KEEP_LOCAL;
    }
    if (remote_rec->hlc_ms != local_rec->hlc_ms) {
        return remote_rec->hlc_ms > local_rec->hlc_ms
            ? CSG_SYNC_TAKE_REMOTE
            : CSG_SYNC_KEEP_LOCAL;
    }
    if (remote_rec->device_id != local_rec->device_id) {
        return remote_rec->device_id > local_rec->device_id
            ? CSG_SYNC_TAKE_REMOTE
            : CSG_SYNC_KEEP_LOCAL;
    }
    /* Exact same (lamport, hlc_ms, peer_id): skip if identical (idempotent). */
    if (remote_rec->op == local_rec->op &&
        remote_rec->value_len == local_rec->value_len &&
        (remote_rec->value_len == 0u ||
         memcmp(remote_rec->value, local_rec->value, remote_rec->value_len) == 0)) {
        if (skip_counter) {
            (*skip_counter)++;
        }
        return CSG_SYNC_KEEP_LOCAL;
    }
    /* Canonical fallback tie-break if two distinct payloads share the stamp. */
    if (remote_rec->op != local_rec->op) {
        return remote_rec->op > local_rec->op
            ? CSG_SYNC_TAKE_REMOTE
            : CSG_SYNC_KEEP_LOCAL;
    }
    uint16_t min_len = remote_rec->value_len < local_rec->value_len
        ? remote_rec->value_len
        : local_rec->value_len;
    int cmp = min_len > 0u ? memcmp(remote_rec->value, local_rec->value, min_len) : 0;
    if (cmp != 0) {
        return cmp > 0 ? CSG_SYNC_TAKE_REMOTE : CSG_SYNC_KEEP_LOCAL;
    }
    return remote_rec->value_len > local_rec->value_len
        ? CSG_SYNC_TAKE_REMOTE
        : CSG_SYNC_KEEP_LOCAL;
}

/* ---- Pure-C11 zero-heap authenticated envelope cipher ---- */

static uint64_t rotl64(uint64_t x, unsigned r) {
    return (x << r) | (x >> (64u - r));
}

static uint64_t load64_le(const uint8_t *p) {
    return ((uint64_t)p[0]) |
           ((uint64_t)p[1] << 8) |
           ((uint64_t)p[2] << 16) |
           ((uint64_t)p[3] << 24) |
           ((uint64_t)p[4] << 32) |
           ((uint64_t)p[5] << 40) |
           ((uint64_t)p[6] << 48) |
           ((uint64_t)p[7] << 56);
}

static void store64_le(uint8_t *p, uint64_t v) {
    p[0] = (uint8_t)(v & 0xffu);
    p[1] = (uint8_t)((v >> 8) & 0xffu);
    p[2] = (uint8_t)((v >> 16) & 0xffu);
    p[3] = (uint8_t)((v >> 24) & 0xffu);
    p[4] = (uint8_t)((v >> 32) & 0xffu);
    p[5] = (uint8_t)((v >> 40) & 0xffu);
    p[6] = (uint8_t)((v >> 48) & 0xffu);
    p[7] = (uint8_t)((v >> 56) & 0xffu);
}

static void store32_le(uint8_t *p, uint32_t v) {
    p[0] = (uint8_t)(v & 0xffu);
    p[1] = (uint8_t)((v >> 8) & 0xffu);
    p[2] = (uint8_t)((v >> 16) & 0xffu);
    p[3] = (uint8_t)((v >> 24) & 0xffu);
}

static void store16_le(uint8_t *p, uint16_t v) {
    p[0] = (uint8_t)(v & 0xffu);
    p[1] = (uint8_t)((v >> 8) & 0xffu);
}

static uint16_t load16_le(const uint8_t *p) {
    return (uint16_t)(((uint16_t)p[0]) | ((uint16_t)p[1] << 8));
}

static void arx_permute(uint64_t s[4]) {
    for (int i = 0; i < 8; ++i) {
        s[0] += s[1]; s[1] = rotl64(s[1], 13u); s[1] ^= s[0];
        s[2] += s[3]; s[3] = rotl64(s[3], 16u); s[3] ^= s[2];
        s[0] = rotl64(s[0], 32u);
        s[2] += s[1]; s[1] = rotl64(s[1], 17u); s[1] ^= s[2];
        s[0] += s[3]; s[3] = rotl64(s[3], 21u); s[3] ^= s[0];
        s[2] = rotl64(s[2], 32u);
    }
}

static void init_cipher_state(
    uint64_t s[4],
    const uint8_t key[CSG_IDE_CHAIN_KEY_LEN],
    const uint8_t chain_id[CSG_IDE_CHAIN_ID_LEN],
    const uint8_t nonce[CSG_IDE_NONCE_LEN],
    uint64_t domain_sep
) {
    s[0] = load64_le(key + 0) ^ load64_le(chain_id + 0) ^ domain_sep;
    s[1] = load64_le(key + 8) ^ load64_le(chain_id + 8);
    s[2] = load64_le(key + 16) ^ load64_le(chain_id + 16) ^ load64_le(nonce + 0);
    s[3] = load64_le(key + 24) ^ load64_le(chain_id + 24) ^ load64_le(nonce + 8);
    arx_permute(s);
}

static void xor_keystream(
    const uint8_t key[CSG_IDE_CHAIN_KEY_LEN],
    const uint8_t chain_id[CSG_IDE_CHAIN_ID_LEN],
    const uint8_t nonce[CSG_IDE_NONCE_LEN],
    const uint8_t *in,
    uint8_t *out,
    size_t len
) {
    uint64_t base[4];
    init_cipher_state(base, key, chain_id, nonce, 0x43534753594e4331ULL);
    size_t off = 0u;
    uint64_t ctr = 0u;
    while (off < len) {
        uint64_t blk[4] = { base[0] ^ ctr, base[1], base[2], base[3] ^ (ctr << 17) };
        arx_permute(blk);
        uint8_t ks[32];
        store64_le(ks + 0, blk[0]);
        store64_le(ks + 8, blk[1]);
        store64_le(ks + 16, blk[2]);
        store64_le(ks + 24, blk[3]);
        size_t chunk = len - off;
        if (chunk > 32u) {
            chunk = 32u;
        }
        for (size_t i = 0; i < chunk; ++i) {
            out[off + i] = (uint8_t)(in[off + i] ^ ks[i]);
        }
        off += chunk;
        ctr++;
    }
}

static void mac_absorb(uint64_t s[4], const uint8_t *data, size_t len) {
    size_t off = 0u;
    while (off + 8u <= len) {
        s[0] ^= load64_le(data + off);
        arx_permute(s);
        off += 8u;
    }
    if (off < len) {
        uint8_t tail[8] = {0};
        memcpy(tail, data + off, len - off);
        s[0] ^= load64_le(tail);
        arx_permute(s);
    }
    s[1] ^= (uint64_t)len;
}

static void compute_tag(
    const uint8_t chain_id[CSG_IDE_CHAIN_ID_LEN],
    const uint8_t chain_key[CSG_IDE_CHAIN_KEY_LEN],
    const csg_ide_envelope_t *env,
    uint8_t out_tag[CSG_IDE_TAG_LEN]
) {
    uint64_t s[4];
    init_cipher_state(s, chain_key, chain_id, env->nonce, 0x4353474d41433131ULL);

    uint8_t hdr[28];
    store64_le(hdr + 0, env->seq);
    store64_le(hdr + 8, env->hlc_ms);
    store32_le(hdr + 16, env->lamport);
    store32_le(hdr + 20, env->peer_id);
    hdr[24] = env->key_version;
    hdr[25] = env->ide_kind;
    store16_le(hdr + 26, env->ciphertext_len);

    mac_absorb(s, hdr, sizeof(hdr));
    mac_absorb(s, env->ciphertext, env->ciphertext_len);
    s[2] ^= 0xff00ff00ff00ff00ULL;
    arx_permute(s);
    store64_le(out_tag + 0, s[0] ^ s[2]);
    store64_le(out_tag + 8, s[1] ^ s[3]);
}

static bool ct_equal(const uint8_t *a, const uint8_t *b, size_t len) {
    uint8_t diff = 0u;
    for (size_t i = 0; i < len; ++i) {
        diff |= (uint8_t)(a[i] ^ b[i]);
    }
    return diff == 0u;
}

static void derive_nonce(
    uint64_t peer_id,
    uint64_t ctr,
    uint64_t hlc_ms,
    uint8_t out_nonce[CSG_IDE_NONCE_LEN]
) {
    store64_le(out_nonce + 0, (peer_id << 32) ^ ctr);
    store64_le(out_nonce + 8, hlc_ms ^ (ctr * 0x9e3779b97f4a7c15ULL));
}

int csg_ide_sync_seal(
    const uint8_t chain_id[CSG_IDE_CHAIN_ID_LEN],
    const uint8_t chain_key[CSG_IDE_CHAIN_KEY_LEN],
    uint8_t key_version,
    csg_ide_kind_t ide_kind,
    const uint8_t nonce[CSG_IDE_NONCE_LEN],
    uint64_t seq,
    const csg_sync_record_t *rec,
    csg_ide_envelope_t *out_env
) {
    if (!chain_id || !chain_key || !nonce || !rec || !out_env) {
        return CSG_IDE_SYNC_ERR_ARG;
    }
    if (rec->key[0] == '\0' || rec->value_len > CSG_SYNC_VALUE_MAX) {
        return CSG_IDE_SYNC_ERR_ARG;
    }
    size_t klen = strlen(rec->key);
    if (klen >= CSG_SYNC_KEY_MAX) {
        return CSG_IDE_SYNC_ERR_KEY;
    }

    uint8_t body[CSG_IDE_BODY_MAX];
    size_t pos = 0u;
    body[pos++] = rec->op;
    body[pos++] = (uint8_t)klen;
    body[pos++] = 0u;
    body[pos++] = 0u;
    memcpy(body + pos, rec->key, klen);
    pos += klen;
    store16_le(body + pos, rec->value_len);
    pos += 2u;
    if (rec->value_len > 0u) {
        memcpy(body + pos, rec->value, rec->value_len);
        pos += rec->value_len;
    }
    if (pos > CSG_IDE_BODY_MAX) {
        return CSG_IDE_SYNC_ERR_ARG;
    }

    memset(out_env, 0, sizeof(*out_env));
    out_env->seq = seq;
    out_env->hlc_ms = rec->hlc_ms;
    out_env->lamport = rec->lamport;
    out_env->peer_id = rec->device_id;
    out_env->key_version = key_version;
    out_env->ide_kind = (uint8_t)ide_kind;
    out_env->ciphertext_len = (uint16_t)pos;
    memcpy(out_env->nonce, nonce, CSG_IDE_NONCE_LEN);

    xor_keystream(chain_key, chain_id, nonce, body, out_env->ciphertext, pos);
    compute_tag(chain_id, chain_key, out_env, out_env->tag);
    return CSG_IDE_SYNC_OK;
}

int csg_ide_sync_open(
    const uint8_t chain_id[CSG_IDE_CHAIN_ID_LEN],
    const uint8_t chain_key[CSG_IDE_CHAIN_KEY_LEN],
    uint8_t expected_key_version,
    const csg_ide_envelope_t *env,
    csg_sync_record_t *out_rec
) {
    if (!chain_id || !chain_key || !env || !out_rec) {
        return CSG_IDE_SYNC_ERR_ARG;
    }
    if (env->key_version != expected_key_version ||
        env->ciphertext_len < 6u ||
        env->ciphertext_len > CSG_IDE_BODY_MAX) {
        return CSG_IDE_SYNC_ERR_AUTH;
    }

    uint8_t expected_tag[CSG_IDE_TAG_LEN];
    compute_tag(chain_id, chain_key, env, expected_tag);
    if (!ct_equal(expected_tag, env->tag, CSG_IDE_TAG_LEN)) {
        return CSG_IDE_SYNC_ERR_AUTH;
    }

    uint8_t body[CSG_IDE_BODY_MAX];
    xor_keystream(
        chain_key,
        chain_id,
        env->nonce,
        env->ciphertext,
        body,
        env->ciphertext_len
    );

    uint8_t op = body[0];
    uint8_t klen = body[1];
    if ((op != (uint8_t)CSG_SYNC_OP_PUT && op != (uint8_t)CSG_SYNC_OP_DELETE) ||
        klen == 0u || klen >= CSG_SYNC_KEY_MAX ||
        (size_t)4u + klen + 2u > env->ciphertext_len) {
        return CSG_IDE_SYNC_ERR_AUTH;
    }
    uint16_t vlen = load16_le(body + 4u + klen);
    if (vlen > CSG_SYNC_VALUE_MAX ||
        (size_t)4u + klen + 2u + vlen != env->ciphertext_len) {
        return CSG_IDE_SYNC_ERR_AUTH;
    }

    memset(out_rec, 0, sizeof(*out_rec));
    out_rec->hlc_ms = env->hlc_ms;
    out_rec->lamport = env->lamport;
    out_rec->device_id = env->peer_id;
    out_rec->op = op;
    memcpy(out_rec->key, body + 4u, klen);
    out_rec->key[klen] = '\0';
    out_rec->value_len = vlen;
    if (vlen > 0u) {
        memcpy(out_rec->value, body + 4u + klen + 2u, vlen);
    }
    return CSG_IDE_SYNC_OK;
}

/* ---- Hub lifecycle and peer management ---- */

int csg_ide_hub_init(
    csg_ide_sync_hub_t *hub,
    uint32_t hub_peer_id,
    const uint8_t chain_id[CSG_IDE_CHAIN_ID_LEN],
    const uint8_t chain_key[CSG_IDE_CHAIN_KEY_LEN],
    uint8_t key_version
) {
    if (!hub || !chain_id || !chain_key) {
        return CSG_IDE_SYNC_ERR_ARG;
    }
    memset(hub, 0, sizeof(*hub));
    hub->hub_peer_id = hub_peer_id;
    hub->key_version = key_version;
    memcpy(hub->chain_id, chain_id, CSG_IDE_CHAIN_ID_LEN);
    memcpy(hub->chain_key, chain_key, CSG_IDE_CHAIN_KEY_LEN);
    csg_ide_kv_init(&hub->kv);
    csg_sync_init(
        &hub->sync,
        hub_peer_id,
        kv_store_ops(&hub->kv),
        csg_ide_sync_lww_resolve,
        &hub->idempotent_skips
    );
    return CSG_IDE_SYNC_OK;
}

int csg_ide_hub_register_peer(
    csg_ide_sync_hub_t *hub,
    csg_ide_kind_t ide_kind,
    uint32_t peer_id,
    uint64_t now_ms
) {
    if (!hub || (unsigned)ide_kind >= (unsigned)CSG_IDE_COUNT || peer_id == 0u) {
        return CSG_IDE_SYNC_ERR_ARG;
    }
    for (uint32_t i = 0; i < CSG_IDE_COUNT; ++i) {
        if (hub->peers[i].connected &&
            i != (uint32_t)ide_kind &&
            hub->peers[i].peer_id == peer_id) {
            return CSG_IDE_SYNC_ERR_PEER;
        }
    }
    csg_ide_peer_slot_t *slot = &hub->peers[ide_kind];
    slot->connected = 1u;
    slot->ide_kind = (uint8_t)ide_kind;
    slot->peer_id = peer_id;
    slot->last_seen_ms = now_ms;
    return CSG_IDE_SYNC_OK;
}

int csg_ide_hub_unregister_peer(csg_ide_sync_hub_t *hub, uint32_t peer_id) {
    if (!hub || peer_id == 0u) {
        return CSG_IDE_SYNC_ERR_ARG;
    }
    for (uint32_t i = 0; i < CSG_IDE_COUNT; ++i) {
        if (hub->peers[i].connected && hub->peers[i].peer_id == peer_id) {
            memset(&hub->peers[i], 0, sizeof(hub->peers[i]));
            return CSG_IDE_SYNC_OK;
        }
    }
    return CSG_IDE_SYNC_ERR_NOTFOUND;
}

uint32_t csg_ide_hub_connected_count(const csg_ide_sync_hub_t *hub) {
    if (!hub) {
        return 0u;
    }
    uint32_t n = 0u;
    for (uint32_t i = 0; i < CSG_IDE_COUNT; ++i) {
        if (hub->peers[i].connected) {
            n++;
        }
    }
    return n;
}

static bool hub_peer_is_registered(
    const csg_ide_sync_hub_t *hub,
    csg_ide_kind_t ide_kind,
    uint32_t peer_id
) {
    if ((unsigned)ide_kind >= (unsigned)CSG_IDE_COUNT) {
        return false;
    }
    const csg_ide_peer_slot_t *slot = &hub->peers[ide_kind];
    return slot->connected && slot->peer_id == peer_id;
}

/* ---- Peer lifecycle and typed writers ---- */

int csg_ide_peer_init(
    csg_ide_peer_t *peer,
    csg_ide_kind_t ide_kind,
    uint32_t peer_id,
    const uint8_t chain_id[CSG_IDE_CHAIN_ID_LEN],
    const uint8_t chain_key[CSG_IDE_CHAIN_KEY_LEN],
    uint8_t key_version
) {
    if (!peer || (unsigned)ide_kind >= (unsigned)CSG_IDE_COUNT ||
        peer_id == 0u || !chain_id || !chain_key) {
        return CSG_IDE_SYNC_ERR_ARG;
    }
    memset(peer, 0, sizeof(*peer));
    peer->ide_kind = ide_kind;
    peer->peer_id = peer_id;
    peer->key_version = key_version;
    memcpy(peer->chain_id, chain_id, CSG_IDE_CHAIN_ID_LEN);
    memcpy(peer->chain_key, chain_key, CSG_IDE_CHAIN_KEY_LEN);
    csg_ide_kv_init(&peer->kv);
    csg_sync_init(
        &peer->sync,
        peer_id,
        kv_store_ops(&peer->kv),
        csg_ide_sync_lww_resolve,
        &peer->idempotent_skips
    );
    return CSG_IDE_SYNC_OK;
}

static int peer_put_cstr(
    csg_ide_peer_t *peer,
    csg_ide_sync_cat_t cat,
    const char *item_name,
    const char *value,
    uint64_t now_ms
) {
    if (!peer || !item_name || !value) {
        return CSG_IDE_SYNC_ERR_ARG;
    }
    char key[CSG_SYNC_KEY_MAX];
    if (!csg_ide_format_key(cat, item_name, key, sizeof(key))) {
        return CSG_IDE_SYNC_ERR_KEY;
    }
    size_t vlen = strlen(value);
    if (vlen > CSG_SYNC_VALUE_MAX) {
        return CSG_IDE_SYNC_ERR_ARG;
    }
    if (!csg_sync_append(
            &peer->sync,
            CSG_SYNC_OP_PUT,
            key,
            (const uint8_t *)value,
            (uint16_t)vlen,
            now_ms)) {
        return CSG_IDE_SYNC_ERR_FULL;
    }
    return CSG_IDE_SYNC_OK;
}

int csg_ide_peer_put_hook_rule(
    csg_ide_peer_t *peer,
    const char *rule_name,
    const char *rule_spec,
    uint64_t now_ms
) {
    return peer_put_cstr(peer, CSG_IDE_CAT_HOOK_RULE, rule_name, rule_spec, now_ms);
}

int csg_ide_peer_put_byok_endpoint(
    csg_ide_peer_t *peer,
    const char *provider_name,
    const char *endpoint_url,
    uint64_t now_ms
) {
    if (!peer || !provider_name || !endpoint_url) {
        return CSG_IDE_SYNC_ERR_ARG;
    }
    if (!csg_ide_validate_byok_endpoint(endpoint_url, strlen(endpoint_url))) {
        return CSG_IDE_SYNC_ERR_POLICY;
    }
    return peer_put_cstr(
        peer,
        CSG_IDE_CAT_BYOK_ENDPOINT,
        provider_name,
        endpoint_url,
        now_ms
    );
}

int csg_ide_peer_put_model_alias(
    csg_ide_peer_t *peer,
    const char *alias_name,
    const char *target_model,
    uint64_t now_ms
) {
    return peer_put_cstr(
        peer,
        CSG_IDE_CAT_MODEL_ALIAS,
        alias_name,
        target_model,
        now_ms
    );
}

int csg_ide_peer_put_workspace_meta(
    csg_ide_peer_t *peer,
    const char *workspace_id,
    const char *meta_json,
    uint64_t now_ms
) {
    return peer_put_cstr(peer, CSG_IDE_CAT_WORKSPACE, workspace_id, meta_json, now_ms);
}

int csg_ide_peer_put_account_meta(
    csg_ide_peer_t *peer,
    const char *account_id,
    const char *meta_json,
    uint64_t now_ms
) {
    return peer_put_cstr(peer, CSG_IDE_CAT_ACCOUNT, account_id, meta_json, now_ms);
}

int csg_ide_peer_delete(
    csg_ide_peer_t *peer,
    csg_ide_sync_cat_t cat,
    const char *item_name,
    uint64_t now_ms
) {
    if (!peer || !item_name) {
        return CSG_IDE_SYNC_ERR_ARG;
    }
    char key[CSG_SYNC_KEY_MAX];
    if (!csg_ide_format_key(cat, item_name, key, sizeof(key))) {
        return CSG_IDE_SYNC_ERR_KEY;
    }
    if (!csg_sync_append(&peer->sync, CSG_SYNC_OP_DELETE, key, NULL, 0u, now_ms)) {
        return CSG_IDE_SYNC_ERR_FULL;
    }
    /* Stamp the tombstone with the delete's full LWW metadata (csg_sync's
     * del_record vtable only receives key). */
    csg_sync_record_t tomb;
    memset(&tomb, 0, sizeof(tomb));
    tomb.hlc_ms = now_ms;
    tomb.lamport = peer->sync.lamport;
    tomb.device_id = peer->peer_id;
    tomb.op = (uint8_t)CSG_SYNC_OP_DELETE;
    memcpy(tomb.key, key, strlen(key) + 1u);
    if (!kv_put_cb(&peer->kv, &tomb)) {
        return CSG_IDE_SYNC_ERR_FULL;
    }
    return CSG_IDE_SYNC_OK;
}

bool csg_ide_peer_get(
    const csg_ide_peer_t *peer,
    csg_ide_sync_cat_t cat,
    const char *item_name,
    char *out_buf,
    size_t out_cap
) {
    if (!peer || !item_name || !out_buf || out_cap == 0u) {
        return false;
    }
    char key[CSG_SYNC_KEY_MAX];
    if (!csg_ide_format_key(cat, item_name, key, sizeof(key))) {
        return false;
    }
    csg_sync_record_t rec;
    if (!csg_ide_kv_get_live(&peer->kv, key, &rec)) {
        return false;
    }
    if ((size_t)rec.value_len + 1u > out_cap) {
        return false;
    }
    if (rec.value_len > 0u) {
        memcpy(out_buf, rec.value, rec.value_len);
    }
    out_buf[rec.value_len] = '\0';
    return true;
}

/* ---- Envelope log, ingest, export, push/pull/sync ---- */

static void hub_log_append(csg_ide_sync_hub_t *hub, const csg_ide_envelope_t *env) {
    if (hub->log_count >= CSG_IDE_HUB_LOG_CAP) {
        hub->log_head = (hub->log_head + 1u) % CSG_IDE_HUB_LOG_CAP;
        hub->log_count--;
    }
    uint32_t slot = (hub->log_head + hub->log_count) % CSG_IDE_HUB_LOG_CAP;
    hub->log[slot] = *env;
    hub->log_count++;
}

int csg_ide_hub_ingest_envelope(
    csg_ide_sync_hub_t *hub,
    const csg_ide_envelope_t *env,
    uint64_t now_ms
) {
    if (!hub || !env) {
        return CSG_IDE_SYNC_ERR_ARG;
    }
    csg_sync_record_t rec;
    int rc = csg_ide_sync_open(
        hub->chain_id,
        hub->chain_key,
        hub->key_version,
        env,
        &rec
    );
    if (rc != CSG_IDE_SYNC_OK) {
        hub->auth_failures++;
        return rc;
    }
    if (!hub_peer_is_registered(hub, (csg_ide_kind_t)env->ide_kind, env->peer_id)) {
        return CSG_IDE_SYNC_ERR_PEER;
    }

    hub->peers[env->ide_kind].last_seen_ms = now_ms;

    if (csg_sync_apply_remote(&hub->sync, &rec)) {
        if (rec.op == (uint8_t)CSG_SYNC_OP_DELETE) {
            (void)kv_put_cb(&hub->kv, &rec);
        }
        uint64_t seq = ++hub->next_seq;
        uint8_t nonce[CSG_IDE_NONCE_LEN];
        derive_nonce(hub->hub_peer_id, ++hub->nonce_ctr, now_ms, nonce);

        csg_ide_envelope_t stored;
        rc = csg_ide_sync_seal(
            hub->chain_id,
            hub->chain_key,
            hub->key_version,
            (csg_ide_kind_t)env->ide_kind,
            nonce,
            seq,
            &rec,
            &stored
        );
        if (rc != CSG_IDE_SYNC_OK) {
            return rc;
        }
        hub_log_append(hub, &stored);
    }
    return CSG_IDE_SYNC_OK;
}

uint32_t csg_ide_hub_export_since(
    const csg_ide_sync_hub_t *hub,
    uint64_t after_seq,
    csg_ide_envelope_t *out_envs,
    uint32_t max_out
) {
    if (!hub || !out_envs || max_out == 0u) {
        return 0u;
    }
    uint32_t written = 0u;
    for (uint32_t i = 0; i < hub->log_count && written < max_out; ++i) {
        uint32_t idx = (hub->log_head + i) % CSG_IDE_HUB_LOG_CAP;
        if (hub->log[idx].seq > after_seq) {
            out_envs[written++] = hub->log[idx];
        }
    }
    return written;
}

int csg_ide_hub_push_from_peer(
    csg_ide_sync_hub_t *hub,
    csg_ide_peer_t *peer,
    uint64_t now_ms,
    uint32_t *out_pushed
) {
    if (!hub || !peer) {
        return CSG_IDE_SYNC_ERR_ARG;
    }
    if (!hub_peer_is_registered(hub, peer->ide_kind, peer->peer_id)) {
        return CSG_IDE_SYNC_ERR_PEER;
    }
    if (out_pushed) {
        *out_pushed = 0u;
    }

    uint32_t total = 0u;
    csg_sync_record_t batch[16];
    for (;;) {
        uint32_t n = csg_sync_drain_pending(&peer->sync, batch, 16u);
        if (n == 0u) {
            break;
        }
        for (uint32_t i = 0; i < n; ++i) {
            uint8_t nonce[CSG_IDE_NONCE_LEN];
            derive_nonce(peer->peer_id, ++peer->nonce_ctr, now_ms, nonce);

            csg_ide_envelope_t env;
            int rc = csg_ide_sync_seal(
                peer->chain_id,
                peer->chain_key,
                peer->key_version,
                peer->ide_kind,
                nonce,
                0u,
                &batch[i],
                &env
            );
            if (rc != CSG_IDE_SYNC_OK) {
                return rc;
            }
            rc = csg_ide_hub_ingest_envelope(hub, &env, now_ms);
            if (rc != CSG_IDE_SYNC_OK) {
                return rc;
            }
            total++;
        }
    }
    if (out_pushed) {
        *out_pushed = total;
    }
    return CSG_IDE_SYNC_OK;
}

int csg_ide_hub_pull_to_peer(
    csg_ide_sync_hub_t *hub,
    csg_ide_peer_t *peer,
    uint64_t now_ms,
    uint32_t *out_applied
) {
    if (!hub || !peer) {
        return CSG_IDE_SYNC_ERR_ARG;
    }
    if (!hub_peer_is_registered(hub, peer->ide_kind, peer->peer_id)) {
        return CSG_IDE_SYNC_ERR_PEER;
    }
    if (out_applied) {
        *out_applied = 0u;
    }

    uint32_t applied = 0u;
    for (uint32_t i = 0; i < hub->log_count; ++i) {
        uint32_t idx = (hub->log_head + i) % CSG_IDE_HUB_LOG_CAP;
        const csg_ide_envelope_t *env = &hub->log[idx];
        if (env->seq <= peer->hub_cursor) {
            continue;
        }
        csg_sync_record_t rec;
        int rc = csg_ide_sync_open(
            peer->chain_id,
            peer->chain_key,
            peer->key_version,
            env,
            &rec
        );
        if (rc != CSG_IDE_SYNC_OK) {
            peer->auth_failures++;
            return rc;
        }
        if (csg_sync_apply_remote(&peer->sync, &rec)) {
            if (rec.op == (uint8_t)CSG_SYNC_OP_DELETE) {
                (void)kv_put_cb(&peer->kv, &rec);
            }
            applied++;
        }
        peer->hub_cursor = env->seq;
    }
    hub->peers[peer->ide_kind].last_seen_ms = now_ms;
    hub->peers[peer->ide_kind].last_synced_seq = peer->hub_cursor;
    if (out_applied) {
        *out_applied = applied;
    }
    return CSG_IDE_SYNC_OK;
}

int csg_ide_hub_sync_all(
    csg_ide_sync_hub_t *hub,
    csg_ide_peer_t *peers,
    uint32_t peer_count,
    uint64_t now_ms,
    uint32_t *out_total_pushed,
    uint32_t *out_total_applied
) {
    if (!hub || !peers || peer_count == 0u) {
        return CSG_IDE_SYNC_ERR_ARG;
    }
    uint32_t pushed_sum = 0u;
    uint32_t applied_sum = 0u;

    for (uint32_t i = 0; i < peer_count; ++i) {
        uint32_t p = 0u;
        int rc = csg_ide_hub_push_from_peer(hub, &peers[i], now_ms, &p);
        if (rc != CSG_IDE_SYNC_OK) {
            return rc;
        }
        pushed_sum += p;
    }
    for (uint32_t i = 0; i < peer_count; ++i) {
        uint32_t a = 0u;
        int rc = csg_ide_hub_pull_to_peer(hub, &peers[i], now_ms, &a);
        if (rc != CSG_IDE_SYNC_OK) {
            return rc;
        }
        applied_sum += a;
    }

    if (out_total_pushed) {
        *out_total_pushed = pushed_sum;
    }
    if (out_total_applied) {
        *out_total_applied = applied_sum;
    }
    return CSG_IDE_SYNC_OK;
}
