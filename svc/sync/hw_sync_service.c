/*
 * svc/sync/hw_sync_service.c - Pure C11 holyWisp Sync Service (libhw_agy_sync.so).
 *
 * Exports HW_APP_ABI_VERSION 1 (hw_app_module_v1 + hw_app_health_v1) for holyWisp
 * AND can run standalone on loopback/edge.
 *
 * Security & Architecture:
 * - Zero plaintext visibility: server stores opaque base64 ciphertext blobs only.
 * - Chain + device authentication: verifies HMAC-SHA256 over
 *   (timestamp_ms | method | path | chain_id_hex | device_id_hex | body_sha256)
 *   with +/- 24h replay window and per-device revocation list.
 * - Storage: SQLite3 WAL database (sync_chains, sync_devices, sync_log) or
 *   shared holyWisp Postgres pool (host->pg) when provided.
 * - Audit trail: appends JSONL audit records to /var/log/holywisp/audit.jsonl
 *   (or configured audit_path) matching holyWisp MCP hw_audit format.
 * - Endpoints:
 *     GET  /v1/sync/health  (and /_hw/health)
 *     POST /v1/sync/push    (idempotent optimistic-concurrency commit)
 *     GET  /v1/sync/pull    (monotonic cursor pull, ?cursor=<seq>&limit=<n>)
 *     POST /v1/sync/revoke  (device revocation)
 */
#define _POSIX_C_SOURCE 200809L

#include "holywisp/app.h"
#include "holywisp/sha256.h"
#include "../../src/infra/csg_device_trust.h"

#include <ctype.h>
#include <errno.h>
#include <fcntl.h>
#include <pthread.h>
#include <sqlite3.h>
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <strings.h>
#include <sys/stat.h>
#include <time.h>
#include <unistd.h>

#define AGY_SYNC_DEFAULT_DB       "/var/lib/holywisp/agy_sync.db"
#define AGY_SYNC_DEFAULT_AUDIT    "/var/log/holywisp/audit.jsonl"
#define AGY_SYNC_DEFAULT_RELEASES "/var/lib/holywisp/darkmatter/releases"
#define AGY_SYNC_API_VERSION      "1.0.0"
#define AGY_SYNC_MAX_PULL         128
#define AGY_SYNC_MAX_BODY         (4u * 1024u * 1024u)
#define AGY_SYNC_REPLAY_MS        (86400LL * 1000LL)
#define AGY_SYNC_QR_SLOTS         32u
#define AGY_SYNC_QR_DEFAULT_TTL   1800LL
#define AGY_SYNC_QR_MAX_TTL       3600LL
#define AGY_SYNC_VAULT_ENTITY     "accounts.vault"
#define AGY_SYNC_MAX_SMALL_FILE   (512u * 1024u)
#define AGY_SYNC_SSE_MAX          128u
#define AGY_SYNC_RL_SLOTS         256u
#define AGY_SYNC_RL_BURST         60.0
#define AGY_SYNC_RL_REFILL_PER_S  10.0

typedef struct agy_qr_challenge {
    bool active;
    uint8_t code_hash[32];
    int64_t expires_sec;
} agy_qr_challenge;

typedef struct agy_sync_state agy_sync_state;

typedef struct agy_sse_sub {
    bool active;
    char chain_id[65];
    char device_id[65];
    hw_app_sse_stream *stream;
    agy_sync_state *owner;
} agy_sse_sub;

typedef struct agy_rl_bucket {
    char ip[64];
    double tokens;
    int64_t last_ms;
} agy_rl_bucket;

const hw_app_module *hw_app_module_v1(void);
int hw_app_health_v1(void *state, char *detail, size_t detail_cap);

struct agy_sync_state {
    sqlite3 *db;
    pthread_mutex_t mu;
    char db_path[256];
    char audit_path[256];
    char releases_dir[256];
    char trust_store_path[256];
    char owner_token[128];
    char cors_extra[512];
    int64_t started_sec;
    csg_device_trust_store_t trust_store;
    bool enforce_device_trust;
    agy_qr_challenge qr_challenges[AGY_SYNC_QR_SLOTS];
    agy_sse_sub sse_subs[AGY_SYNC_SSE_MAX];
    agy_rl_bucket rl_buckets[AGY_SYNC_RL_SLOTS];
    uint64_t total_pushes;
    uint64_t total_pulls;
    uint64_t total_conflicts;
    uint64_t total_revoked;
    uint64_t total_rate_limited;
    uint64_t total_sse_events;
};

/* ---- Utilities ---- */

static int64_t now_wall_ms(void) {
    struct timespec ts;
    if (clock_gettime(CLOCK_REALTIME, &ts) != 0) {
        return 0;
    }
    return (int64_t)ts.tv_sec * 1000LL + (int64_t)ts.tv_nsec / 1000000LL;
}

static const char *find_header(const hw_app_http_req *req, const char *name) {
    if (!req || !req->headers || !name) {
        return NULL;
    }
    for (size_t i = 0; i < req->header_count; ++i) {
        if (req->headers[i].name && strcasecmp(req->headers[i].name, name) == 0) {
            return req->headers[i].value;
        }
    }
    return NULL;
}

static bool is_valid_hex64(const char *s) {
    if (!s || strlen(s) != 64u) {
        return false;
    }
    for (size_t i = 0; i < 64u; ++i) {
        if (!isxdigit((unsigned char)s[i])) {
            return false;
        }
    }
    return true;
}

static bool hex_to_bytes(const char *hex, uint8_t *out, size_t out_len) {
    if (!hex || !out || strlen(hex) != out_len * 2u) {
        return false;
    }
    for (size_t i = 0; i < out_len; ++i) {
        int hi = 0, lo = 0;
        char c0 = hex[i * 2u];
        char c1 = hex[i * 2u + 1u];
        if (c0 >= '0' && c0 <= '9') hi = c0 - '0';
        else if (c0 >= 'a' && c0 <= 'f') hi = c0 - 'a' + 10;
        else if (c0 >= 'A' && c0 <= 'F') hi = c0 - 'A' + 10;
        else return false;
        if (c1 >= '0' && c1 <= '9') lo = c1 - '0';
        else if (c1 >= 'a' && c1 <= 'f') lo = c1 - 'a' + 10;
        else if (c1 >= 'A' && c1 <= 'F') lo = c1 - 'A' + 10;
        else return false;
        out[i] = (uint8_t)((hi << 4) | lo);
    }
    return true;
}

static void bytes_to_hex(const uint8_t *in, size_t len, char *out) {
    static const char lut[] = "0123456789abcdef";
    for (size_t i = 0; i < len; ++i) {
        out[i * 2u] = lut[(in[i] >> 4) & 0xFu];
        out[i * 2u + 1u] = lut[in[i] & 0xFu];
    }
    out[len * 2u] = '\0';
}

static int ct_eq_bytes(const uint8_t *a, const uint8_t *b, size_t n) {
    uint8_t diff = 0u;
    for (size_t i = 0; i < n; ++i) {
        diff |= (uint8_t)(a[i] ^ b[i]);
    }
    return diff == 0u;
}

static void audit_append(
    const agy_sync_state *st,
    const char *action,
    const char *chain_hex,
    const char *device_hex,
    const char *client_ip,
    const char *status
) {
    if (!st || st->audit_path[0] == '\0') {
        return;
    }
    FILE *f = fopen(st->audit_path, "a");
    if (!f) {
        return;
    }
    time_t epoch = (time_t)(now_wall_ms() / 1000LL);
    struct tm gm;
    char iso[32] = "1970-01-01T00:00:00Z";
    if (gmtime_r(&epoch, &gm) != NULL) {
        (void)strftime(iso, sizeof(iso), "%Y-%m-%dT%H:%M:%SZ", &gm);
    }
    char chain_short[17];
    char dev_short[17];
    snprintf(chain_short, sizeof(chain_short), "%.16s", chain_hex ? chain_hex : "");
    snprintf(dev_short, sizeof(dev_short), "%.16s", device_hex ? device_hex : "");
    bool ok = status && strcmp(status, "ok") == 0;
    fprintf(
        f,
        "{\"ts\":\"%s\",\"epoch\":%lld,\"requestIp\":\"%s\",\"principal\":\"agy_sync\",\"role\":\"sync\",\"user\":\"agy_sync\",\"action\":\"%s\",\"target\":\"agy_sync:%s\",\"ok\":%s,\"summary\":\"%s dev=%s status=%s\"}\n",
        iso,
        (long long)epoch,
        client_ip ? client_ip : "local",
        action ? action : "sync_unknown",
        chain_short,
        ok ? "true" : "false",
        action ? action : "sync_unknown",
        dev_short,
        status ? status : "ok"
    );
    (void)fclose(f);
}

/* ---- Minimal JSON field extractors (strict, zero-dep) ---- */

static bool json_find_str(const char *obj, const char *end, const char *key, char *out, size_t out_cap) {
    char pat[64];
    int plen = snprintf(pat, sizeof(pat), "\"%s\"", key);
    if (plen <= 0 || (size_t)plen >= sizeof(pat)) {
        return false;
    }
    const char *p = obj;
    while (p < end) {
        const char *hit = strstr(p, pat);
        if (!hit || hit >= end) {
            return false;
        }
        const char *q = hit + plen;
        while (q < end && (*q == ' ' || *q == '\t' || *q == '\r' || *q == '\n')) q++;
        if (q >= end || *q != ':') {
            p = hit + 1;
            continue;
        }
        q++;
        while (q < end && (*q == ' ' || *q == '\t' || *q == '\r' || *q == '\n')) q++;
        if (q >= end || *q != '"') {
            return false;
        }
        q++;
        size_t o = 0u;
        while (q < end && *q != '"') {
            if (*q == '\\' && q + 1 < end) {
                q++;
            }
            if (o + 1u >= out_cap) {
                return false;
            }
            out[o++] = *q++;
        }
        if (q >= end || *q != '"') {
            return false;
        }
        out[o] = '\0';
        return true;
    }
    return false;
}

static bool json_find_i64(const char *obj, const char *end, const char *key, int64_t *out) {
    char pat[64];
    int plen = snprintf(pat, sizeof(pat), "\"%s\"", key);
    if (plen <= 0 || (size_t)plen >= sizeof(pat)) {
        return false;
    }
    const char *p = obj;
    while (p < end) {
        const char *hit = strstr(p, pat);
        if (!hit || hit >= end) {
            return false;
        }
        const char *q = hit + plen;
        while (q < end && (*q == ' ' || *q == '\t' || *q == '\r' || *q == '\n')) q++;
        if (q >= end || *q != ':') {
            p = hit + 1;
            continue;
        }
        q++;
        while (q < end && (*q == ' ' || *q == '\t' || *q == '\r' || *q == '\n')) q++;
        if (q >= end || (!isdigit((unsigned char)*q) && *q != '-')) {
            return false;
        }
        char *ep = NULL;
        long long v = strtoll(q, &ep, 10);
        if (ep == q || ep > end) {
            return false;
        }
        *out = (int64_t)v;
        return true;
    }
    return false;
}

static uint64_t parse_query_u64(const char *query, const char *key, uint64_t def_val) {
    if (!query || !key) {
        return def_val;
    }
    size_t klen = strlen(key);
    const char *p = query;
    while (*p) {
        if (strncmp(p, key, klen) == 0 && p[klen] == '=') {
            return strtoull(p + klen + 1u, NULL, 10);
        }
        const char *amp = strchr(p, '&');
        if (!amp) break;
        p = amp + 1;
    }
    return def_val;
}

/* ---- SQLite schema ---- */

static int init_schema(sqlite3 *db, char *err, size_t err_cap) {
    static const char *schema_sql =
        "PRAGMA journal_mode=WAL;"
        "PRAGMA synchronous=NORMAL;"
        "CREATE TABLE IF NOT EXISTS sync_chains ("
        "  chain_id TEXT PRIMARY KEY,"
        "  created_ms INTEGER NOT NULL"
        ");"
        "CREATE TABLE IF NOT EXISTS sync_devices ("
        "  device_id TEXT NOT NULL,"
        "  chain_id TEXT NOT NULL,"
        "  last_cursor INTEGER NOT NULL DEFAULT 0,"
        "  revoked INTEGER NOT NULL DEFAULT 0,"
        "  updated_ms INTEGER NOT NULL,"
        "  PRIMARY KEY (chain_id, device_id)"
        ");"
        "CREATE TABLE IF NOT EXISTS sync_log ("
        "  seq INTEGER PRIMARY KEY AUTOINCREMENT,"
        "  chain_id TEXT NOT NULL,"
        "  entity_id TEXT NOT NULL,"
        "  version INTEGER NOT NULL,"
        "  op INTEGER NOT NULL,"
        "  ciphertext TEXT NOT NULL,"
        "  updated_ms INTEGER NOT NULL"
        ");"
        "CREATE INDEX IF NOT EXISTS idx_sync_log_chain_seq ON sync_log(chain_id, seq);"
        "CREATE INDEX IF NOT EXISTS idx_sync_log_chain_entity ON sync_log(chain_id, entity_id, version);";

    char *sq_err = NULL;
    if (sqlite3_exec(db, schema_sql, NULL, NULL, &sq_err) != SQLITE_OK) {
        if (err && err_cap > 0u) {
            snprintf(err, err_cap, "sqlite schema error: %s", sq_err ? sq_err : "unknown");
        }
        sqlite3_free(sq_err);
        return -1;
    }
    return 0;
}

/* ---- Auth & device trust verification ---- */

static bool extract_cookie_value(const char *cookie_hdr, const char *name, char *out, size_t out_cap) {
    if (!cookie_hdr || !name || !out || out_cap == 0u) return false;
    size_t nlen = strlen(name);
    const char *p = cookie_hdr;
    while (*p) {
        while (*p == ' ' || *p == ';') p++;
        if (strncmp(p, name, nlen) == 0 && p[nlen] == '=') {
            p += nlen + 1u;
            const char *end = strchr(p, ';');
            size_t len = end ? (size_t)(end - p) : strlen(p);
            if (len == 0u || len >= out_cap) return false;
            memcpy(out, p, len);
            out[len] = '\0';
            return true;
        }
        const char *semi = strchr(p, ';');
        if (!semi) break;
        p = semi + 1;
    }
    return false;
}

static int verify_request_auth(
    agy_sync_state *st,
    const hw_app_http_req *req,
    char out_chain[65],
    char out_device[65],
    int *out_http_status
) {
    /* Security gate: reject any URL query ?token= parameter outright. */
    if (req->query && (strstr(req->query, "token=") != NULL)) {
        *out_http_status = 401;
        return -1;
    }

    const char *chain_hdr = find_header(req, "X-HW-Sync-Chain");
    const char *dev_hdr = find_header(req, "X-HW-Sync-Device");
    const char *auth_hdr = find_header(req, "X-HW-Sync-Auth");
    if (!is_valid_hex64(chain_hdr) || !is_valid_hex64(dev_hdr) || !auth_hdr) {
        *out_http_status = 401;
        return -1;
    }

    /* Unified holyWisp device-trust gate (csg_trust_verify_request) when configured. */
    if (st->enforce_device_trust) {
        if (st->trust_store_path[0] != '\0') {
            (void)csg_trust_load_file(&st->trust_store, st->trust_store_path);
        }
        const char *cookie_hdr = find_header(req, "Cookie");
        const char *trust_dev = find_header(req, "X-CSG-Device-Id");
        char cookie_tok[128];
        char dev_trunc[CSG_TRUST_ID_LEN];
        if (!trust_dev || !trust_dev[0]) {
            snprintf(dev_trunc, sizeof(dev_trunc), "%.63s", dev_hdr);
            trust_dev = dev_trunc;
        }
        if (!extract_cookie_value(cookie_hdr, "__Host-csg_device", cookie_tok, sizeof(cookie_tok))) {
            *out_http_status = 401;
            return -1;
        }
        uint64_t now_sec = (uint64_t)(now_wall_ms() / 1000LL);
        if (!csg_trust_verify_request(&st->trust_store, trust_dev, cookie_tok, now_sec)) {
            const csg_trusted_device_t *td = csg_trust_find(&st->trust_store, trust_dev);
            if (td && td->state == CSG_DEVICE_STATE_REVOKED) {
                st->total_revoked++;
                *out_http_status = 403;
                return -2;
            }
            *out_http_status = 401;
            return -1;
        }
    }

    /* Format: "<timestamp_ms>.<hmac_sha256_hex>" */
    const char *dot = strchr(auth_hdr, '.');
    if (!dot || strlen(dot + 1) != 64u) {
        *out_http_status = 401;
        return -1;
    }
    char ts_str[32];
    size_t ts_len = (size_t)(dot - auth_hdr);
    if (ts_len == 0u || ts_len >= sizeof(ts_str)) {
        *out_http_status = 401;
        return -1;
    }
    memcpy(ts_str, auth_hdr, ts_len);
    ts_str[ts_len] = '\0';
    int64_t ts_ms = strtoll(ts_str, NULL, 10);
    int64_t now_ms = now_wall_ms();
    int64_t delta = now_ms - ts_ms;
    if (delta < 0) delta = -delta;
    if (delta > AGY_SYNC_REPLAY_MS) {
        *out_http_status = 401;
        return -1;
    }

    uint8_t got_mac[32];
    if (!hex_to_bytes(dot + 1, got_mac, 32u)) {
        *out_http_status = 401;
        return -1;
    }

    /* Compute expected HMAC-SHA256 keyed by chain_id bytes (server never knows enc_key). */
    uint8_t chain_bytes[32];
    if (!hex_to_bytes(chain_hdr, chain_bytes, 32u)) {
        *out_http_status = 401;
        return -1;
    }

    uint8_t body_hash[32];
    hw_sha256(req->body ? (const void *)req->body : (const void *)"", req->body_len, body_hash);
    char body_hex[65];
    bytes_to_hex(body_hash, 32u, body_hex);

    char msg[512];
    int mlen = snprintf(
        msg, sizeof(msg), "%s|%s|%s|%s|%s|%s",
        ts_str,
        req->method ? req->method : "",
        req->path ? req->path : "",
        chain_hdr,
        dev_hdr,
        body_hex
    );
    if (mlen <= 0 || (size_t)mlen >= sizeof(msg)) {
        *out_http_status = 400;
        return -1;
    }

    uint8_t expected_mac[32];
    hw_hmac_sha256(chain_bytes, 32u, msg, (size_t)mlen, expected_mac);
    if (!ct_eq_bytes(expected_mac, got_mac, 32u)) {
        *out_http_status = 401;
        return -1;
    }

    /* Ensure chain and device rows exist; reject if device is revoked. */
    sqlite3_stmt *q = NULL;
    if (sqlite3_prepare_v2(
            st->db,
            "SELECT revoked FROM sync_devices WHERE chain_id=?1 AND device_id=?2;",
            -1, &q, NULL) == SQLITE_OK) {
        sqlite3_bind_text(q, 1, chain_hdr, -1, SQLITE_STATIC);
        sqlite3_bind_text(q, 2, dev_hdr, -1, SQLITE_STATIC);
        if (sqlite3_step(q) == SQLITE_ROW) {
            int revoked = sqlite3_column_int(q, 0);
            sqlite3_finalize(q);
            if (revoked != 0) {
                st->total_revoked++;
                *out_http_status = 403;
                return -2;
            }
        } else {
            sqlite3_finalize(q);
            sqlite3_stmt *ins1 = NULL;
            if (sqlite3_prepare_v2(
                    st->db,
                    "INSERT OR IGNORE INTO sync_chains(chain_id, created_ms) VALUES(?1, ?2);",
                    -1, &ins1, NULL) == SQLITE_OK) {
                sqlite3_bind_text(ins1, 1, chain_hdr, -1, SQLITE_STATIC);
                sqlite3_bind_int64(ins1, 2, now_ms);
                (void)sqlite3_step(ins1);
                sqlite3_finalize(ins1);
            }
            sqlite3_stmt *ins2 = NULL;
            if (sqlite3_prepare_v2(
                    st->db,
                    "INSERT OR IGNORE INTO sync_devices(device_id, chain_id, last_cursor, revoked, updated_ms) "
                    "VALUES(?1, ?2, 0, 0, ?3);",
                    -1, &ins2, NULL) == SQLITE_OK) {
                sqlite3_bind_text(ins2, 1, dev_hdr, -1, SQLITE_STATIC);
                sqlite3_bind_text(ins2, 2, chain_hdr, -1, SQLITE_STATIC);
                sqlite3_bind_int64(ins2, 3, now_ms);
                (void)sqlite3_step(ins2);
                sqlite3_finalize(ins2);
            }
        }
    }

    memcpy(out_chain, chain_hdr, 65u);
    memcpy(out_device, dev_hdr, 65u);
    *out_http_status = 200;
    return 0;
}

/* ---- HTTP Handlers ---- */

static void sse_broadcast(
    agy_sync_state *st,
    const char *chain_id,
    const char *sender_device_id,
    uint64_t seq,
    const char *entity_id,
    int64_t version
) {
    if (!st || !chain_id || !entity_id) return;
    char frame[512];
    int flen = snprintf(
        frame, sizeof(frame),
        "event: sync\ndata: {\"seq\":%llu,\"entity_id\":\"%s\",\"version\":%lld}\n\n",
        (unsigned long long)seq, entity_id, (long long)version
    );
    if (flen <= 0 || (size_t)flen >= sizeof(frame)) return;
    for (size_t i = 0; i < AGY_SYNC_SSE_MAX; ++i) {
        agy_sse_sub *sub = &st->sse_subs[i];
        if (!sub->active || !sub->stream || !sub->stream->send) continue;
        if (strcmp(sub->chain_id, chain_id) != 0) continue;
        if (sender_device_id && strcmp(sub->device_id, sender_device_id) == 0) continue;
        if (sub->stream->send(sub->stream, frame, (size_t)flen) < 0) {
            sub->active = false;
            sub->stream = NULL;
        } else {
            st->total_sse_events++;
        }
    }
}

static int agy_sse_on_open(void *app_ud, hw_app_sse_stream *stream) {
    agy_sse_sub *pending = (agy_sse_sub *)app_ud;
    if (!pending || !pending->owner || !stream) return -1;
    agy_sync_state *st = pending->owner;
    pthread_mutex_lock(&st->mu);
    int slot = -1;
    for (size_t i = 0; i < AGY_SYNC_SSE_MAX; ++i) {
        if (!st->sse_subs[i].active) {
            slot = (int)i;
            break;
        }
    }
    if (slot < 0) {
        pthread_mutex_unlock(&st->mu);
        free(pending);
        return -1;
    }
    st->sse_subs[slot] = *pending;
    st->sse_subs[slot].active = true;
    st->sse_subs[slot].stream = stream;
    stream->app_ud = &st->sse_subs[slot];
    free(pending);
    pthread_mutex_unlock(&st->mu);
    return 0;
}

static void agy_sse_on_close(void *app_ud, hw_app_sse_stream *stream) {
    (void)app_ud;
    if (!stream || !stream->app_ud) return;
    agy_sse_sub *sub = (agy_sse_sub *)stream->app_ud;
    if (sub->owner) {
        pthread_mutex_lock(&sub->owner->mu);
        sub->active = false;
        sub->stream = NULL;
        stream->app_ud = NULL;
        pthread_mutex_unlock(&sub->owner->mu);
    }
}

static bool rl_allow_ip(agy_sync_state *st, const char *ip_in) {
    if (!st) return true;
    const char *ip = (ip_in && ip_in[0]) ? ip_in : "unknown";
    int64_t now = now_wall_ms();
    int empty_slot = -1;
    int oldest_slot = 0;
    int64_t oldest_ms = st->rl_buckets[0].last_ms;
    for (size_t i = 0; i < AGY_SYNC_RL_SLOTS; ++i) {
        agy_rl_bucket *b = &st->rl_buckets[i];
        if (b->ip[0] == '\0') {
            if (empty_slot < 0) empty_slot = (int)i;
            continue;
        }
        if (strcmp(b->ip, ip) == 0) {
            double dt = (double)(now - b->last_ms) / 1000.0;
            if (dt > 0.0) {
                b->tokens += dt * AGY_SYNC_RL_REFILL_PER_S;
                if (b->tokens > AGY_SYNC_RL_BURST) b->tokens = AGY_SYNC_RL_BURST;
                b->last_ms = now;
            }
            if (b->tokens < 1.0) {
                st->total_rate_limited++;
                return false;
            }
            b->tokens -= 1.0;
            return true;
        }
        if (b->last_ms < oldest_ms) {
            oldest_ms = b->last_ms;
            oldest_slot = (int)i;
        }
    }
    int idx = (empty_slot >= 0) ? empty_slot : oldest_slot;
    agy_rl_bucket *b = &st->rl_buckets[idx];
    snprintf(b->ip, sizeof(b->ip), "%s", ip);
    b->tokens = AGY_SYNC_RL_BURST - 1.0;
    b->last_ms = now;
    return true;
}

static int handle_push(
    agy_sync_state *st,
    const hw_app_http_req *req,
    hw_app_http_resp *resp,
    const char *chain_id,
    const char *device_id
) {
    if (!req->body || req->body_len == 0u || req->body_len > AGY_SYNC_MAX_BODY) {
        return hw_app_http_resp_set_json(resp, 400, "{\"ok\":false,\"error\":\"invalid body\"}");
    }

    char *body = (char *)malloc(req->body_len + 1u);
    if (!body) {
        return hw_app_http_resp_set_json(resp, 500, "{\"ok\":false,\"error\":\"oom\"}");
    }
    memcpy(body, req->body, req->body_len);
    body[req->body_len] = '\0';

    const char *arr = strstr(body, "\"records\"");
    if (!arr) {
        free(body);
        return hw_app_http_resp_set_json(resp, 400, "{\"ok\":false,\"error\":\"missing records\"}");
    }
    const char *p = strchr(arr, '[');
    if (!p) {
        free(body);
        return hw_app_http_resp_set_json(resp, 400, "{\"ok\":false,\"error\":\"malformed records\"}");
    }

    sqlite3_exec(st->db, "BEGIN IMMEDIATE;", NULL, NULL, NULL);
    int64_t now_ms = now_wall_ms();
    uint64_t last_seq = 0u;
    uint64_t conflict_ver = 0u;
    int conflict = 0;
    int bad = 0;

    while ((p = strchr(p, '{')) != NULL) {
        const char *end = strchr(p, '}');
        if (!end) {
            bad = 1;
            break;
        }
        char entity_id[128];
        char ct_b64[8192];
        int64_t base_ver = 0;
        int64_t op = 1;
        int64_t updated_ms = now_ms;

        if (!json_find_str(p, end, "entity_id", entity_id, sizeof(entity_id)) ||
            !json_find_i64(p, end, "version", &base_ver) ||
            !json_find_i64(p, end, "op", &op) ||
            !json_find_str(p, end, "ciphertext", ct_b64, sizeof(ct_b64))) {
            bad = 1;
            break;
        }
        (void)json_find_i64(p, end, "updated_ms", &updated_ms);

        /* Check current max version for optimistic concurrency. */
        int64_t cur_ver = 0;
        sqlite3_stmt *vq = NULL;
        if (sqlite3_prepare_v2(
                st->db,
                "SELECT COALESCE(MAX(version), 0) FROM sync_log WHERE chain_id=?1 AND entity_id=?2;",
                -1, &vq, NULL) == SQLITE_OK) {
            sqlite3_bind_text(vq, 1, chain_id, -1, SQLITE_STATIC);
            sqlite3_bind_text(vq, 2, entity_id, -1, SQLITE_STATIC);
            if (sqlite3_step(vq) == SQLITE_ROW) {
                cur_ver = sqlite3_column_int64(vq, 0);
            }
            sqlite3_finalize(vq);
        }

        if (cur_ver != base_ver) {
            conflict = 1;
            conflict_ver = (uint64_t)cur_ver;
            break;
        }

        sqlite3_stmt *ins = NULL;
        if (sqlite3_prepare_v2(
                st->db,
                "INSERT INTO sync_log(chain_id, entity_id, version, op, ciphertext, updated_ms) "
                "VALUES(?1, ?2, ?3, ?4, ?5, ?6);",
                -1, &ins, NULL) != SQLITE_OK) {
            bad = 1;
            break;
        }
        sqlite3_bind_text(ins, 1, chain_id, -1, SQLITE_STATIC);
        sqlite3_bind_text(ins, 2, entity_id, -1, SQLITE_STATIC);
        sqlite3_bind_int64(ins, 3, cur_ver + 1);
        sqlite3_bind_int64(ins, 4, op);
        sqlite3_bind_text(ins, 5, ct_b64, -1, SQLITE_STATIC);
        sqlite3_bind_int64(ins, 6, updated_ms);
        if (sqlite3_step(ins) != SQLITE_DONE) {
            sqlite3_finalize(ins);
            bad = 1;
            break;
        }
        sqlite3_finalize(ins);
        last_seq = (uint64_t)sqlite3_last_insert_rowid(st->db);
        p = end + 1;
    }

    free(body);

    if (conflict) {
        sqlite3_exec(st->db, "ROLLBACK;", NULL, NULL, NULL);
        st->total_conflicts++;
        char out[128];
        snprintf(out, sizeof(out), "{\"ok\":false,\"error\":\"conflict\",\"conflict_version\":%llu}",
                 (unsigned long long)conflict_ver);
        audit_append(st, "sync_push", chain_id, device_id, req->client_ip, "conflict");
        return hw_app_http_resp_set_json(resp, 409, out);
    }
    if (bad) {
        sqlite3_exec(st->db, "ROLLBACK;", NULL, NULL, NULL);
        return hw_app_http_resp_set_json(resp, 400, "{\"ok\":false,\"error\":\"invalid record\"}");
    }

    if (last_seq > 0u) {
        sqlite3_stmt *upd = NULL;
        if (sqlite3_prepare_v2(
                st->db,
                "UPDATE sync_devices SET last_cursor=MAX(last_cursor, ?1), updated_ms=?2 "
                "WHERE chain_id=?3 AND device_id=?4;",
                -1, &upd, NULL) == SQLITE_OK) {
            sqlite3_bind_int64(upd, 1, (sqlite3_int64)last_seq);
            sqlite3_bind_int64(upd, 2, now_ms);
            sqlite3_bind_text(upd, 3, chain_id, -1, SQLITE_STATIC);
            sqlite3_bind_text(upd, 4, device_id, -1, SQLITE_STATIC);
            (void)sqlite3_step(upd);
            sqlite3_finalize(upd);
        }
    }

    sqlite3_exec(st->db, "COMMIT;", NULL, NULL, NULL);
    st->total_pushes++;
    audit_append(st, "sync_push", chain_id, device_id, req->client_ip, "ok");
    if (last_seq > 0u) {
        sse_broadcast(st, chain_id, device_id, last_seq, "sync.batch", (int64_t)last_seq);
    }

    char out[128];
    snprintf(out, sizeof(out), "{\"ok\":true,\"cursor\":%llu}", (unsigned long long)last_seq);
    return hw_app_http_resp_set_json(resp, 200, out);
}

static int handle_pull(
    agy_sync_state *st,
    const hw_app_http_req *req,
    hw_app_http_resp *resp,
    const char *chain_id,
    const char *device_id
) {
    uint64_t cursor = parse_query_u64(req->query, "cursor", 0u);
    uint64_t limit = parse_query_u64(req->query, "limit", 32u);
    if (limit == 0u || limit > AGY_SYNC_MAX_PULL) {
        limit = 32u;
    }

    sqlite3_stmt *q = NULL;
    if (sqlite3_prepare_v2(
            st->db,
            "SELECT seq, entity_id, version, op, ciphertext, updated_ms "
            "FROM sync_log WHERE chain_id=?1 AND seq>?2 ORDER BY seq ASC LIMIT ?3;",
            -1, &q, NULL) != SQLITE_OK) {
        return hw_app_http_resp_set_json(resp, 500, "{\"ok\":false,\"error\":\"db query\"}");
    }
    sqlite3_bind_text(q, 1, chain_id, -1, SQLITE_STATIC);
    sqlite3_bind_int64(q, 2, (sqlite3_int64)cursor);
    sqlite3_bind_int64(q, 3, (sqlite3_int64)(limit + 1u));

    size_t cap = 65536u;
    char *buf = (char *)malloc(cap);
    if (!buf) {
        sqlite3_finalize(q);
        return hw_app_http_resp_set_json(resp, 500, "{\"ok\":false,\"error\":\"oom\"}");
    }
    size_t len = (size_t)snprintf(buf, cap, "{\"ok\":true,\"records\":[");
    uint64_t next_cursor = cursor;
    uint64_t count = 0u;
    int has_more = 0;

    while (sqlite3_step(q) == SQLITE_ROW) {
        if (count >= limit) {
            has_more = 1;
            break;
        }
        uint64_t seq = (uint64_t)sqlite3_column_int64(q, 0);
        const char *eid = (const char *)sqlite3_column_text(q, 1);
        uint64_t ver = (uint64_t)sqlite3_column_int64(q, 2);
        int op = sqlite3_column_int(q, 3);
        const char *ct = (const char *)sqlite3_column_text(q, 4);
        int64_t ums = sqlite3_column_int64(q, 5);

        size_t need = strlen(eid ? eid : "") + strlen(ct ? ct : "") + 160u;
        if (len + need + 128u > cap) {
            size_t new_cap = (cap + need + 128u) * 2u;
            char *nb = (char *)realloc(buf, new_cap);
            if (!nb) {
                free(buf);
                sqlite3_finalize(q);
                return hw_app_http_resp_set_json(resp, 500, "{\"ok\":false,\"error\":\"oom\"}");
            }
            buf = nb;
            cap = new_cap;
        }
        len += (size_t)snprintf(
            buf + len, cap - len,
            "%s{\"seq\":%llu,\"entity_id\":\"%s\",\"version\":%llu,\"op\":%d,\"updated_ms\":%lld,\"ciphertext\":\"%s\"}",
            count > 0u ? "," : "",
            (unsigned long long)seq,
            eid ? eid : "",
            (unsigned long long)ver,
            op,
            (long long)ums,
            ct ? ct : ""
        );
        next_cursor = seq;
        count++;
    }
    sqlite3_finalize(q);

    len += (size_t)snprintf(
        buf + len, cap - len,
        "],\"next_cursor\":%llu,\"has_more\":%s}",
        (unsigned long long)next_cursor,
        has_more ? "true" : "false"
    );

    if (next_cursor > cursor) {
        sqlite3_stmt *upd = NULL;
        if (sqlite3_prepare_v2(
                st->db,
                "UPDATE sync_devices SET last_cursor=MAX(last_cursor, ?1), updated_ms=?2 "
                "WHERE chain_id=?3 AND device_id=?4;",
                -1, &upd, NULL) == SQLITE_OK) {
            sqlite3_bind_int64(upd, 1, (sqlite3_int64)next_cursor);
            sqlite3_bind_int64(upd, 2, now_wall_ms());
            sqlite3_bind_text(upd, 3, chain_id, -1, SQLITE_STATIC);
            sqlite3_bind_text(upd, 4, device_id, -1, SQLITE_STATIC);
            (void)sqlite3_step(upd);
            sqlite3_finalize(upd);
        }
    }

    st->total_pulls++;
    int rc = hw_app_http_resp_set_json(resp, 200, buf);
    free(buf);
    return rc;
}

static bool verify_owner_bearer(const agy_sync_state *st, const hw_app_http_req *req) {
    if (!st || !req || st->owner_token[0] == '\0') return false;
    /* Security gate: reject any URL query ?token= parameter outright. */
    if (req->query && strstr(req->query, "token=") != NULL) return false;
    const char *auth = find_header(req, "Authorization");
    if (!auth || strncmp(auth, "Bearer ", 7u) != 0) return false;
    const char *tok = auth + 7u;
    size_t want_len = strlen(st->owner_token);
    if (strlen(tok) != want_len) return false;
    return ct_eq_bytes((const uint8_t *)tok, (const uint8_t *)st->owner_token, want_len) != 0;
}

static int handle_trust_enroll(agy_sync_state *st, const hw_app_http_req *req, hw_app_http_resp *resp) {
    if (!st->enforce_device_trust || st->trust_store_path[0] == '\0') {
        return hw_app_http_resp_set_json(resp, 503, "{\"ok\":false,\"error\":\"trust store not configured\"}");
    }
    if (!verify_owner_bearer(st, req)) {
        return hw_app_http_resp_set_json(resp, 401, "{\"ok\":false,\"error\":\"unauthorized\"}");
    }
    if (!req->body || req->body_len == 0u || req->body_len > 2048u) {
        return hw_app_http_resp_set_json(resp, 400, "{\"ok\":false,\"error\":\"invalid body\"}");
    }
    char body[2049];
    memcpy(body, req->body, req->body_len);
    body[req->body_len] = '\0';

    char raw_dev[128] = {0};
    char label[CSG_TRUST_LABEL_LEN] = "device";
    char pubkey[CSG_TRUST_PUBKEY_HEX_LEN] = {0};
    if (!json_find_str(body, body + req->body_len, "device_id", raw_dev, sizeof(raw_dev))) {
        return hw_app_http_resp_set_json(resp, 400, "{\"ok\":false,\"error\":\"missing device_id\"}");
    }
    (void)json_find_str(body, body + req->body_len, "label", label, sizeof(label));
    if (!json_find_str(body, body + req->body_len, "pubkey_hex", pubkey, sizeof(pubkey))) {
        snprintf(pubkey, sizeof(pubkey), "%.64s", raw_dev);
    }
    char dev_id[CSG_TRUST_ID_LEN];
    snprintf(dev_id, sizeof(dev_id), "%.63s", raw_dev);

    (void)csg_trust_load_file(&st->trust_store, st->trust_store_path);
    uint64_t now_sec = (uint64_t)(now_wall_ms() / 1000LL);
    int idx = csg_trust_enroll_device(&st->trust_store, dev_id, label, pubkey, now_sec);
    if (idx < 0 || !csg_trust_save_file(&st->trust_store, st->trust_store_path)) {
        return hw_app_http_resp_set_json(resp, 500, "{\"ok\":false,\"error\":\"enroll failed\"}");
    }
    audit_append(st, "trust_enroll", dev_id, dev_id, req->client_ip, "ok");
    char out[256];
    snprintf(out, sizeof(out), "{\"ok\":true,\"device_id\":\"%s\",\"state\":\"pending\"}", dev_id);
    return hw_app_http_resp_set_json(resp, 200, out);
}

static int handle_trust_approve(agy_sync_state *st, const hw_app_http_req *req, hw_app_http_resp *resp) {
    if (!st->enforce_device_trust || st->trust_store_path[0] == '\0') {
        return hw_app_http_resp_set_json(resp, 503, "{\"ok\":false,\"error\":\"trust store not configured\"}");
    }
    if (!verify_owner_bearer(st, req)) {
        return hw_app_http_resp_set_json(resp, 401, "{\"ok\":false,\"error\":\"unauthorized\"}");
    }
    if (!req->body || req->body_len == 0u || req->body_len > 2048u) {
        return hw_app_http_resp_set_json(resp, 400, "{\"ok\":false,\"error\":\"invalid body\"}");
    }
    char body[2049];
    memcpy(body, req->body, req->body_len);
    body[req->body_len] = '\0';

    char raw_dev[128] = {0};
    int64_t ttl_sec = (int64_t)CSG_TRUST_DEFAULT_TTL_SEC;
    if (!json_find_str(body, body + req->body_len, "device_id", raw_dev, sizeof(raw_dev))) {
        return hw_app_http_resp_set_json(resp, 400, "{\"ok\":false,\"error\":\"missing device_id\"}");
    }
    (void)json_find_i64(body, body + req->body_len, "ttl_sec", &ttl_sec);
    if (ttl_sec <= 0 || ttl_sec > 86400LL * 30LL) ttl_sec = (int64_t)CSG_TRUST_DEFAULT_TTL_SEC;
    char dev_id[CSG_TRUST_ID_LEN];
    snprintf(dev_id, sizeof(dev_id), "%.63s", raw_dev);

    (void)csg_trust_load_file(&st->trust_store, st->trust_store_path);
    uint64_t now_sec = (uint64_t)(now_wall_ms() / 1000LL);
    char cookie_tok[128] = {0};
    if (!csg_trust_approve_device(&st->trust_store, dev_id, now_sec, (uint64_t)ttl_sec, cookie_tok, sizeof(cookie_tok)) ||
        !csg_trust_save_file(&st->trust_store, st->trust_store_path)) {
        return hw_app_http_resp_set_json(resp, 404, "{\"ok\":false,\"error\":\"approve failed\"}");
    }

    char set_cookie[256] = {0};
    if (csg_trust_format_set_cookie(cookie_tok, (uint64_t)ttl_sec, set_cookie, sizeof(set_cookie)) > 0 &&
        resp->extra_header_count < HW_APP_MAX_HEADERS) {
        if (strncasecmp(set_cookie, "Set-Cookie:", 11u) == 0) {
            snprintf(resp->extra_headers[resp->extra_header_count++], HW_APP_MAX_HDR_LINE, "%s", set_cookie);
        } else {
            snprintf(resp->extra_headers[resp->extra_header_count++], HW_APP_MAX_HDR_LINE, "Set-Cookie: %s", set_cookie);
        }
    }
    audit_append(st, "trust_approve", dev_id, dev_id, req->client_ip, "ok");
    /* Never put raw token in JSON response body; delivered solely via HttpOnly Secure SameSite=Strict Set-Cookie. */
    char out[256];
    snprintf(out, sizeof(out), "{\"ok\":true,\"device_id\":\"%s\",\"state\":\"trusted\",\"ttl_sec\":%lld}", dev_id, (long long)ttl_sec);
    return hw_app_http_resp_set_json(resp, 200, out);
}

static bool consume_qr_enroll_code(agy_sync_state *st, const char *code_hex, int64_t now_sec) {
    if (!st || !code_hex || strlen(code_hex) != 32u) return false;
    uint8_t h[32];
    hw_sha256(code_hex, 32u, h);
    for (size_t i = 0; i < AGY_SYNC_QR_SLOTS; ++i) {
        if (st->qr_challenges[i].active) {
            if (st->qr_challenges[i].expires_sec < now_sec) {
                st->qr_challenges[i].active = false;
                continue;
            }
            if (ct_eq_bytes(st->qr_challenges[i].code_hash, h, 32u)) {
                memset(&st->qr_challenges[i], 0, sizeof(st->qr_challenges[i]));
                return true;
            }
        }
    }
    return false;
}

static int handle_trust_qr_code(agy_sync_state *st, const hw_app_http_req *req, hw_app_http_resp *resp) {
    if (!st->enforce_device_trust || st->trust_store_path[0] == '\0') {
        return hw_app_http_resp_set_json(resp, 503, "{\"ok\":false,\"error\":\"trust store not configured\"}");
    }
    if (!verify_owner_bearer(st, req)) {
        return hw_app_http_resp_set_json(resp, 401, "{\"ok\":false,\"error\":\"unauthorized\"}");
    }
    int64_t ttl_sec = AGY_SYNC_QR_DEFAULT_TTL;
    char chain_seed[65] = {0};
    if (req->body && req->body_len > 0u && req->body_len <= 2048u) {
        char body[2049];
        memcpy(body, req->body, req->body_len);
        body[req->body_len] = '\0';
        (void)json_find_i64(body, body + req->body_len, "ttl_sec", &ttl_sec);
        (void)json_find_str(body, body + req->body_len, "chain_seed", chain_seed, sizeof(chain_seed));
    }
    if (ttl_sec <= 0 || ttl_sec > AGY_SYNC_QR_MAX_TTL) ttl_sec = AGY_SYNC_QR_DEFAULT_TTL;

    uint8_t raw[16];
    FILE *ur = fopen("/dev/urandom", "rb");
    if (!ur || fread(raw, 1u, sizeof(raw), ur) != sizeof(raw)) {
        if (ur) (void)fclose(ur);
        return hw_app_http_resp_set_json(resp, 500, "{\"ok\":false,\"error\":\"rng failed\"}");
    }
    (void)fclose(ur);

    char enroll_code[33];
    bytes_to_hex(raw, sizeof(raw), enroll_code);
    int64_t now_sec = now_wall_ms() / 1000LL;
    int64_t exp_sec = now_sec + ttl_sec;

    size_t slot = 0u;
    for (size_t i = 0; i < AGY_SYNC_QR_SLOTS; ++i) {
        if (!st->qr_challenges[i].active || st->qr_challenges[i].expires_sec < now_sec) {
            slot = i;
            break;
        }
        slot = i;
    }
    st->qr_challenges[slot].active = true;
    hw_sha256(enroll_code, 32u, st->qr_challenges[slot].code_hash);
    st->qr_challenges[slot].expires_sec = exp_sec;

    audit_append(st, "trust_qr_mint", enroll_code, "qr", req->client_ip, "ok");

    char out[512];
    if (is_valid_hex64(chain_seed)) {
        snprintf(
            out, sizeof(out),
            "{\"ok\":true,\"v\":2,\"host\":\"cantseegravity.int.eli.gift\",\"chain_seed\":\"%s\",\"enroll_code\":\"%s\",\"exp\":%lld,\"ttl_sec\":%lld}",
            chain_seed, enroll_code, (long long)exp_sec, (long long)ttl_sec
        );
    } else {
        snprintf(
            out, sizeof(out),
            "{\"ok\":true,\"v\":2,\"host\":\"cantseegravity.int.eli.gift\",\"enroll_code\":\"%s\",\"exp\":%lld,\"ttl_sec\":%lld}",
            enroll_code, (long long)exp_sec, (long long)ttl_sec
        );
    }
    return hw_app_http_resp_set_json(resp, 200, out);
}

static int handle_trust_qr_redeem(agy_sync_state *st, const hw_app_http_req *req, hw_app_http_resp *resp) {
    if (!st->enforce_device_trust || st->trust_store_path[0] == '\0') {
        return hw_app_http_resp_set_json(resp, 503, "{\"ok\":false,\"error\":\"trust store not configured\"}");
    }
    if (req->query && strstr(req->query, "token=") != NULL) {
        return hw_app_http_resp_set_json(resp, 401, "{\"ok\":false,\"error\":\"unauthorized\"}");
    }
    if (!req->body || req->body_len == 0u || req->body_len > 2048u) {
        return hw_app_http_resp_set_json(resp, 400, "{\"ok\":false,\"error\":\"invalid body\"}");
    }
    char body[2049];
    memcpy(body, req->body, req->body_len);
    body[req->body_len] = '\0';

    char enroll_code[64] = {0};
    char raw_dev[128] = {0};
    char label[CSG_TRUST_LABEL_LEN] = "qr-device";
    char pubkey[CSG_TRUST_PUBKEY_HEX_LEN] = {0};
    if (!json_find_str(body, body + req->body_len, "enroll_code", enroll_code, sizeof(enroll_code)) ||
        !json_find_str(body, body + req->body_len, "device_id", raw_dev, sizeof(raw_dev))) {
        return hw_app_http_resp_set_json(resp, 400, "{\"ok\":false,\"error\":\"missing enroll_code or device_id\"}");
    }
    (void)json_find_str(body, body + req->body_len, "label", label, sizeof(label));
    if (!json_find_str(body, body + req->body_len, "pubkey_hex", pubkey, sizeof(pubkey))) {
        snprintf(pubkey, sizeof(pubkey), "%.64s", raw_dev);
    }
    int64_t now_sec = now_wall_ms() / 1000LL;
    if (!consume_qr_enroll_code(st, enroll_code, now_sec)) {
        audit_append(st, "trust_qr_redeem", raw_dev, raw_dev, req->client_ip, "denied");
        return hw_app_http_resp_set_json(resp, 401, "{\"ok\":false,\"error\":\"invalid or expired enroll_code\"}");
    }
    char dev_id[CSG_TRUST_ID_LEN];
    snprintf(dev_id, sizeof(dev_id), "%.63s", raw_dev);

    (void)csg_trust_load_file(&st->trust_store, st->trust_store_path);
    if (csg_trust_enroll_device(&st->trust_store, dev_id, label, pubkey, (uint64_t)now_sec) < 0) {
        return hw_app_http_resp_set_json(resp, 500, "{\"ok\":false,\"error\":\"enroll failed\"}");
    }
    char cookie_tok[128] = {0};
    if (!csg_trust_approve_device(&st->trust_store, dev_id, (uint64_t)now_sec, CSG_TRUST_DEFAULT_TTL_SEC, cookie_tok, sizeof(cookie_tok)) ||
        !csg_trust_save_file(&st->trust_store, st->trust_store_path)) {
        return hw_app_http_resp_set_json(resp, 500, "{\"ok\":false,\"error\":\"approve failed\"}");
    }
    char set_cookie[256] = {0};
    if (csg_trust_format_set_cookie(cookie_tok, CSG_TRUST_DEFAULT_TTL_SEC, set_cookie, sizeof(set_cookie)) > 0 &&
        resp->extra_header_count < HW_APP_MAX_HEADERS) {
        if (strncasecmp(set_cookie, "Set-Cookie:", 11u) == 0) {
            snprintf(resp->extra_headers[resp->extra_header_count++], HW_APP_MAX_HDR_LINE, "%s", set_cookie);
        } else {
            snprintf(resp->extra_headers[resp->extra_header_count++], HW_APP_MAX_HDR_LINE, "Set-Cookie: %s", set_cookie);
        }
    }
    audit_append(st, "trust_enroll", dev_id, dev_id, req->client_ip, "ok");
    audit_append(st, "trust_approve", dev_id, dev_id, req->client_ip, "ok");
    char out[256];
    snprintf(out, sizeof(out), "{\"ok\":true,\"device_id\":\"%s\",\"state\":\"trusted\",\"ttl_sec\":%llu}",
             dev_id, (unsigned long long)CSG_TRUST_DEFAULT_TTL_SEC);
    return hw_app_http_resp_set_json(resp, 200, out);
}

static int handle_trust_revoke(agy_sync_state *st, const hw_app_http_req *req, hw_app_http_resp *resp) {
    if (!st->enforce_device_trust || st->trust_store_path[0] == '\0') {
        return hw_app_http_resp_set_json(resp, 503, "{\"ok\":false,\"error\":\"trust store not configured\"}");
    }
    if (!verify_owner_bearer(st, req)) {
        return hw_app_http_resp_set_json(resp, 401, "{\"ok\":false,\"error\":\"unauthorized\"}");
    }
    if (!req->body || req->body_len == 0u || req->body_len > 2048u) {
        return hw_app_http_resp_set_json(resp, 400, "{\"ok\":false,\"error\":\"invalid body\"}");
    }
    char body[2049];
    memcpy(body, req->body, req->body_len);
    body[req->body_len] = '\0';

    char raw_dev[128] = {0};
    char reason[64] = "owner_revoked";
    if (!json_find_str(body, body + req->body_len, "device_id", raw_dev, sizeof(raw_dev))) {
        return hw_app_http_resp_set_json(resp, 400, "{\"ok\":false,\"error\":\"missing device_id\"}");
    }
    (void)json_find_str(body, body + req->body_len, "reason", reason, sizeof(reason));
    char dev_id[CSG_TRUST_ID_LEN];
    snprintf(dev_id, sizeof(dev_id), "%.63s", raw_dev);

    (void)csg_trust_load_file(&st->trust_store, st->trust_store_path);
    uint64_t now_sec = (uint64_t)(now_wall_ms() / 1000LL);
    if (!csg_trust_revoke_device(&st->trust_store, dev_id, reason, now_sec) ||
        !csg_trust_save_file(&st->trust_store, st->trust_store_path)) {
        return hw_app_http_resp_set_json(resp, 404, "{\"ok\":false,\"error\":\"revoke failed\"}");
    }
    st->total_revoked++;
    audit_append(st, "trust_revoke", dev_id, dev_id, req->client_ip, "ok");
    char out[256];
    snprintf(out, sizeof(out), "{\"ok\":true,\"device_id\":\"%s\",\"state\":\"revoked\"}", dev_id);
    return hw_app_http_resp_set_json(resp, 200, out);
}

static int handle_revoke(
    agy_sync_state *st,
    const hw_app_http_req *req,
    hw_app_http_resp *resp,
    const char *chain_id,
    const char *device_id
) {
    if (!req->body || req->body_len == 0u || req->body_len > 1024u) {
        return hw_app_http_resp_set_json(resp, 400, "{\"ok\":false,\"error\":\"invalid body\"}");
    }
    char body[1025];
    memcpy(body, req->body, req->body_len);
    body[req->body_len] = '\0';
    char target[65];
    if (!json_find_str(body, body + req->body_len, "device_id", target, sizeof(target)) ||
        !is_valid_hex64(target)) {
        return hw_app_http_resp_set_json(resp, 400, "{\"ok\":false,\"error\":\"invalid device_id\"}");
    }
    sqlite3_stmt *upd = NULL;
    if (sqlite3_prepare_v2(
            st->db,
            "UPDATE sync_devices SET revoked=1, updated_ms=?1 WHERE chain_id=?2 AND device_id=?3;",
            -1, &upd, NULL) == SQLITE_OK) {
        sqlite3_bind_int64(upd, 1, now_wall_ms());
        sqlite3_bind_text(upd, 2, chain_id, -1, SQLITE_STATIC);
        sqlite3_bind_text(upd, 3, target, -1, SQLITE_STATIC);
        (void)sqlite3_step(upd);
        sqlite3_finalize(upd);
    }
    audit_append(st, "sync_revoke", chain_id, device_id, req->client_ip, "ok");
    return hw_app_http_resp_set_json(resp, 200, "{\"ok\":true,\"revoked\":true}");
}

static void add_resp_hdr(hw_app_http_resp *resp, const char *line) {
    if (!resp || !line || resp->extra_header_count >= HW_APP_MAX_HEADERS) {
        return;
    }
    snprintf(resp->extra_headers[resp->extra_header_count++], HW_APP_MAX_HDR_LINE, "%s", line);
}

static bool is_valid_port_str(const char *s) {
    if (!s || !*s) return false;
    for (const char *p = s; *p; ++p) {
        if (!isdigit((unsigned char)*p)) return false;
    }
    long v = strtol(s, NULL, 10);
    return v >= 1 && v <= 65535;
}

static bool is_allowed_origin(const agy_sync_state *st, const char *origin) {
    if (!origin || !*origin) return false;
    if (strcmp(origin, "https://kali.best") == 0 ||
        strcmp(origin, "https://www.kali.best") == 0 ||
        strcmp(origin, "https://darkmatter-8v9.pages.dev") == 0 ||
        strcmp(origin, "https://elektron-app.pages.dev") == 0 ||
        strcmp(origin, "https://elektron-389.pages.dev") == 0) {
        return true;
    }
    /* Allow Cloudflare Pages preview subdomains for Darkmatter. */
    static const char pages_suffix[] = ".darkmatter-8v9.pages.dev";
    size_t olen = strlen(origin);
    size_t slen = sizeof(pages_suffix) - 1u;
    if (strncmp(origin, "https://", 8u) == 0 && olen > 8u + slen &&
        strcmp(origin + olen - slen, pages_suffix) == 0) {
        bool ok = true;
        for (size_t i = 8u; i < olen - slen; ++i) {
            unsigned char c = (unsigned char)origin[i];
            if (!isalnum(c) && c != '-') { ok = false; break; }
        }
        if (ok) return true;
    }
    /* Allow loopback dev origins with optional port. */
    static const char *const loop_prefixes[] = {
        "http://127.0.0.1", "http://localhost",
        "https://127.0.0.1", "https://localhost",
    };
    for (size_t i = 0; i < 4u; ++i) {
        size_t plen = strlen(loop_prefixes[i]);
        if (strncmp(origin, loop_prefixes[i], plen) == 0) {
            if (origin[plen] == '\0') return true;
            if (origin[plen] == ':' && is_valid_port_str(origin + plen + 1u)) return true;
        }
    }
    /* Optional operator-configured comma-separated allowlist. */
    if (st && st->cors_extra[0] != '\0') {
        const char *p = st->cors_extra;
        while (*p) {
            while (*p == ' ' || *p == ',') p++;
            const char *end = strchr(p, ',');
            size_t len = end ? (size_t)(end - p) : strlen(p);
            while (len > 0u && p[len - 1u] == ' ') len--;
            if (len == olen && strncmp(p, origin, len) == 0) return true;
            if (!end) break;
            p = end + 1u;
        }
    }
    return false;
}

static void apply_security_and_cors_headers(
    const agy_sync_state *st,
    const hw_app_http_req *req,
    hw_app_http_resp *resp
) {
    add_resp_hdr(resp, "Strict-Transport-Security: max-age=31536000; includeSubDomains");
    add_resp_hdr(resp, "X-Content-Type-Options: nosniff");
    add_resp_hdr(resp, "Referrer-Policy: no-referrer");

    const char *origin = find_header(req, "Origin");
    if (origin && is_allowed_origin(st, origin)) {
        char hdr[HW_APP_MAX_HDR_LINE];
        snprintf(hdr, sizeof(hdr), "Access-Control-Allow-Origin: %s", origin);
        add_resp_hdr(resp, hdr);
        add_resp_hdr(resp, "Access-Control-Allow-Credentials: true");
        add_resp_hdr(resp, "Vary: Origin");
        add_resp_hdr(resp, "Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS, HEAD");
        add_resp_hdr(resp, "Access-Control-Allow-Headers: Content-Type, Authorization, X-HW-Sync-Chain, X-HW-Sync-Device, X-HW-Sync-Auth, X-CSG-Device-Id, X-CSG-Chain-Token, X-CSG-Owner-Token");
        add_resp_hdr(resp, "Access-Control-Expose-Headers: X-Content-SHA256, X-Darkmatter-Version, ETag");
        add_resp_hdr(resp, "Access-Control-Max-Age: 86400");
    }
}

static bool is_safe_asset_name(const char *name) {
    if (!name || !*name || name[0] == '.') return false;
    if (strstr(name, "..") != NULL) return false;
    size_t len = 0u;
    for (const char *p = name; *p; ++p) {
        unsigned char c = (unsigned char)*p;
        if (!isalnum(c) && c != '.' && c != '_' && c != '-') return false;
        if (++len > 128u) return false;
    }
    return len > 0u;
}

static bool is_safe_json_token(const char *s, bool allow_b64) {
    if (!s || !*s) return false;
    for (const char *p = s; *p; ++p) {
        unsigned char c = (unsigned char)*p;
        if (allow_b64) {
            if (!isalnum(c) && c != '+' && c != '/' && c != '=' && c != '_' && c != '-') return false;
        } else {
            if (!isalnum(c) && c != '.' && c != '_' && c != ':' && c != '/' && c != '-') return false;
        }
    }
    return true;
}

static bool read_small_release_file(const agy_sync_state *st, const char *filename, char **out_buf, size_t *out_len) {
    if (!st || st->releases_dir[0] == '\0' || !is_safe_asset_name(filename)) return false;
    char path[512];
    int n = snprintf(path, sizeof(path), "%s/%s", st->releases_dir, filename);
    if (n <= 0 || (size_t)n >= sizeof(path)) return false;
    int fd = open(path, O_RDONLY | O_NOFOLLOW);
    if (fd < 0) return false;
    struct stat sb;
    if (fstat(fd, &sb) != 0 || !S_ISREG(sb.st_mode) || sb.st_size < 0 || (size_t)sb.st_size > AGY_SYNC_MAX_SMALL_FILE) {
        (void)close(fd);
        return false;
    }
    size_t sz = (size_t)sb.st_size;
    char *buf = (char *)malloc(sz + 1u);
    if (!buf) {
        (void)close(fd);
        return false;
    }
    size_t got = 0u;
    while (got < sz) {
        ssize_t r = read(fd, buf + got, sz - got);
        if (r <= 0) {
            if (r < 0 && errno == EINTR) continue;
            free(buf);
            (void)close(fd);
            return false;
        }
        got += (size_t)r;
    }
    (void)close(fd);
    buf[sz] = '\0';
    *out_buf = buf;
    *out_len = sz;
    return true;
}

static void read_latest_version(const agy_sync_state *st, char *out, size_t out_cap) {
    snprintf(out, out_cap, "none");
    char *buf = NULL;
    size_t len = 0u;
    if (!read_small_release_file(st, "VERSION", &buf, &len) || !buf) return;
    while (len > 0u && (buf[len - 1u] == '\n' || buf[len - 1u] == '\r' || buf[len - 1u] == ' ')) {
        buf[--len] = '\0';
    }
    if (len > 0u && is_safe_json_token(buf, false)) {
        snprintf(out, out_cap, "%s", buf);
    }
    free(buf);
}

static bool lookup_sha256_for_asset(const agy_sync_state *st, const char *asset, char out_hex[65]) {
    out_hex[0] = '\0';
    char *buf = NULL;
    size_t len = 0u;
    if (!read_small_release_file(st, "SHA256SUMS", &buf, &len) || !buf) return false;
    bool found = false;
    char *line = buf;
    while (*line) {
        char *nl = strchr(line, '\n');
        if (nl) *nl = '\0';
        size_t l = strlen(line);
        if (l > 0u && line[l - 1u] == '\r') line[--l] = '\0';
        if (l >= 66u) {
            char hash[65];
            memcpy(hash, line, 64u);
            hash[64] = '\0';
            if (is_valid_hex64(hash)) {
                const char *fname = line + 64u;
                while (*fname == ' ' || *fname == '\t' || *fname == '*') fname++;
                if (strncmp(fname, "./", 2u) == 0) fname += 2u;
                if (strcmp(fname, asset) == 0) {
                    memcpy(out_hex, hash, 65u);
                    found = true;
                    break;
                }
            }
        }
        if (!nl) break;
        line = nl + 1u;
    }
    free(buf);
    return found;
}

static int handle_updates_route(const agy_sync_state *st, const hw_app_http_req *req, hw_app_http_resp *resp, const char *sub) {
    bool is_head = (req->method && strcmp(req->method, "HEAD") == 0);
    if (!req->method || (strcmp(req->method, "GET") != 0 && !is_head)) {
        return hw_app_http_resp_set_json(resp, 405, "{\"ok\":false,\"error\":\"method not allowed\"}");
    }
    if (strcmp(sub, "manifest") == 0 || strcmp(sub, "manifest.sig") == 0 ||
        strcmp(sub, "VERSION") == 0 || strcmp(sub, "SHA256SUMS") == 0 ||
        strcmp(sub, "SHA256SUMS.sig") == 0) {
        const char *fname = sub;
        if (strcmp(sub, "manifest") == 0) fname = "manifest.json";
        else if (strcmp(sub, "manifest.sig") == 0) fname = "manifest.json.sig";
        const char *ctype = "text/plain; charset=utf-8";
        if (strcmp(fname, "manifest.json") == 0) ctype = "application/json";
        else if (strcmp(fname, "SHA256SUMS.sig") == 0 || strcmp(fname, "manifest.json.sig") == 0) {
            ctype = "application/octet-stream";
        }

        char *buf = NULL;
        size_t len = 0u;
        if (!read_small_release_file(st, fname, &buf, &len)) {
            return hw_app_http_resp_set_json(resp, 404, "{\"ok\":false,\"error\":\"release metadata not published\"}");
        }
        resp->status = 200;
        snprintf(resp->content_type, sizeof(resp->content_type), "%s", ctype);
        add_resp_hdr(resp, "Cache-Control: no-cache");
        char ver[64];
        read_latest_version(st, ver, sizeof(ver));
        if (strcmp(ver, "none") != 0) {
            char vhdr[96];
            snprintf(vhdr, sizeof(vhdr), "X-Darkmatter-Version: %s", ver);
            add_resp_hdr(resp, vhdr);
        }
        if (is_head) {
            resp->head_content_length = (uint64_t)len;
            resp->has_head_len = 1;
            free(buf);
            return 0;
        }
        int rc = hw_app_http_resp_set_body(resp, buf, len);
        free(buf);
        return rc;
    }

    if (strncmp(sub, "download/", 9u) == 0) {
        const char *asset = sub + 9u;
        if (!is_safe_asset_name(asset)) {
            return hw_app_http_resp_set_json(resp, 400, "{\"ok\":false,\"error\":\"invalid asset name\"}");
        }
        char path[512];
        int n = snprintf(path, sizeof(path), "%s/%s", st->releases_dir, asset);
        if (n <= 0 || (size_t)n >= sizeof(path)) {
            return hw_app_http_resp_set_json(resp, 400, "{\"ok\":false,\"error\":\"asset path too long\"}");
        }
        int fd = open(path, O_RDONLY | O_NOFOLLOW);
        if (fd < 0) {
            return hw_app_http_resp_set_json(resp, 404, "{\"ok\":false,\"error\":\"asset not found\"}");
        }
        struct stat sb;
        if (fstat(fd, &sb) != 0 || !S_ISREG(sb.st_mode) || sb.st_size < 0) {
            (void)close(fd);
            return hw_app_http_resp_set_json(resp, 404, "{\"ok\":false,\"error\":\"asset not found\"}");
        }
        resp->status = 200;
        snprintf(resp->content_type, sizeof(resp->content_type), "application/octet-stream");
        add_resp_hdr(resp, "Cache-Control: public, max-age=300");
        char disp[256];
        snprintf(disp, sizeof(disp), "Content-Disposition: attachment; filename=\"%s\"", asset);
        add_resp_hdr(resp, disp);
        char sha_hex[65];
        if (lookup_sha256_for_asset(st, asset, sha_hex)) {
            char shdr[96];
            snprintf(shdr, sizeof(shdr), "X-Content-SHA256: %s", sha_hex);
            add_resp_hdr(resp, shdr);
        }
        if (is_head) {
            resp->head_content_length = (uint64_t)sb.st_size;
            resp->has_head_len = 1;
            (void)close(fd);
            return 0;
        }
        resp->file_fd = fd;
        resp->file_size = (uint64_t)sb.st_size;
        return 0;
    }

    return hw_app_http_resp_set_json(resp, 404, "{\"ok\":false,\"error\":\"not found\"}");
}

static int handle_sessions(
    agy_sync_state *st,
    hw_app_http_resp *resp,
    const char *chain_id
) {
    sqlite3_stmt *q = NULL;
    if (sqlite3_prepare_v2(
            st->db,
            "SELECT device_id, last_cursor, revoked, updated_ms "
            "FROM sync_devices WHERE chain_id=?1 ORDER BY updated_ms DESC LIMIT 128;",
            -1, &q, NULL) != SQLITE_OK) {
        return hw_app_http_resp_set_json(resp, 500, "{\"ok\":false,\"error\":\"db query\"}");
    }
    sqlite3_bind_text(q, 1, chain_id, -1, SQLITE_STATIC);

    size_t cap = 16384u;
    char *buf = (char *)malloc(cap);
    if (!buf) {
        sqlite3_finalize(q);
        return hw_app_http_resp_set_json(resp, 500, "{\"ok\":false,\"error\":\"oom\"}");
    }
    size_t len = (size_t)snprintf(buf, cap, "{\"ok\":true,\"sessions\":[");
    uint64_t count = 0u;
    while (sqlite3_step(q) == SQLITE_ROW) {
        const char *did = (const char *)sqlite3_column_text(q, 0);
        uint64_t lcur = (uint64_t)sqlite3_column_int64(q, 1);
        int rev = sqlite3_column_int(q, 2);
        int64_t ums = sqlite3_column_int64(q, 3);
        if (len + 256u > cap) {
            size_t nc = cap * 2u;
            char *nb = (char *)realloc(buf, nc);
            if (!nb) break;
            buf = nb;
            cap = nc;
        }
        len += (size_t)snprintf(
            buf + len, cap - len,
            "%s{\"device_id\":\"%s\",\"last_cursor\":%llu,\"revoked\":%s,\"updated_ms\":%lld}",
            count > 0u ? "," : "",
            did ? did : "",
            (unsigned long long)lcur,
            rev ? "true" : "false",
            (long long)ums
        );
        count++;
    }
    sqlite3_finalize(q);
    len += (size_t)snprintf(buf + len, cap - len, "],\"count\":%llu}", (unsigned long long)count);
    int rc = hw_app_http_resp_set_json(resp, 200, buf);
    free(buf);
    return rc;
}

static int handle_snapshot(
    agy_sync_state *st,
    hw_app_http_resp *resp,
    const char *chain_id
) {
    sqlite3_stmt *q = NULL;
    if (sqlite3_prepare_v2(
            st->db,
            "SELECT l.seq, l.entity_id, l.version, l.op, l.ciphertext, l.updated_ms "
            "FROM sync_log l "
            "INNER JOIN ("
            "  SELECT entity_id, MAX(seq) AS max_seq FROM sync_log WHERE chain_id=?1 GROUP BY entity_id"
            ") m ON l.entity_id = m.entity_id AND l.seq = m.max_seq "
            "WHERE l.chain_id=?1 ORDER BY l.seq ASC LIMIT 256;",
            -1, &q, NULL) != SQLITE_OK) {
        return hw_app_http_resp_set_json(resp, 500, "{\"ok\":false,\"error\":\"db query\"}");
    }
    sqlite3_bind_text(q, 1, chain_id, -1, SQLITE_STATIC);

    size_t cap = 65536u;
    char *buf = (char *)malloc(cap);
    if (!buf) {
        sqlite3_finalize(q);
        return hw_app_http_resp_set_json(resp, 500, "{\"ok\":false,\"error\":\"oom\"}");
    }
    size_t len = (size_t)snprintf(buf, cap, "{\"ok\":true,\"e2ee\":true,\"records\":[");
    uint64_t max_seq = 0u;
    uint64_t count = 0u;
    while (sqlite3_step(q) == SQLITE_ROW) {
        uint64_t seq = (uint64_t)sqlite3_column_int64(q, 0);
        const char *eid = (const char *)sqlite3_column_text(q, 1);
        uint64_t ver = (uint64_t)sqlite3_column_int64(q, 2);
        int op = sqlite3_column_int(q, 3);
        const char *ct = (const char *)sqlite3_column_text(q, 4);
        int64_t ums = sqlite3_column_int64(q, 5);
        if (!eid || !ct) continue;
        size_t need = strlen(eid) + strlen(ct) + 160u;
        if (len + need + 128u > cap) {
            size_t nc = (cap + need + 128u) * 2u;
            char *nb = (char *)realloc(buf, nc);
            if (!nb) break;
            buf = nb;
            cap = nc;
        }
        len += (size_t)snprintf(
            buf + len, cap - len,
            "%s{\"seq\":%llu,\"entity_id\":\"%s\",\"version\":%llu,\"op\":%d,\"updated_ms\":%lld,\"ciphertext\":\"%s\"}",
            count > 0u ? "," : "",
            (unsigned long long)seq, eid, (unsigned long long)ver, op, (long long)ums, ct
        );
        if (seq > max_seq) max_seq = seq;
        count++;
    }
    sqlite3_finalize(q);
    len += (size_t)snprintf(buf + len, cap - len, "],\"cursor\":%llu,\"count\":%llu}",
                            (unsigned long long)max_seq, (unsigned long long)count);
    st->total_pulls++;
    int rc = hw_app_http_resp_set_json(resp, 200, buf);
    free(buf);
    return rc;
}

static int handle_vault_get(
    agy_sync_state *st,
    hw_app_http_resp *resp,
    const char *chain_id
) {
    sqlite3_stmt *q = NULL;
    if (sqlite3_prepare_v2(
            st->db,
            "SELECT seq, version, ciphertext, updated_ms FROM sync_log "
            "WHERE chain_id=?1 AND entity_id=?2 ORDER BY seq DESC LIMIT 1;",
            -1, &q, NULL) != SQLITE_OK) {
        return hw_app_http_resp_set_json(resp, 500, "{\"ok\":false,\"error\":\"db query\"}");
    }
    sqlite3_bind_text(q, 1, chain_id, -1, SQLITE_STATIC);
    sqlite3_bind_text(q, 2, AGY_SYNC_VAULT_ENTITY, -1, SQLITE_STATIC);

    if (sqlite3_step(q) != SQLITE_ROW) {
        sqlite3_finalize(q);
        return hw_app_http_resp_set_json(
            resp, 200,
            "{\"ok\":true,\"e2ee\":true,\"entity_id\":\"accounts.vault\",\"seq\":0,\"version\":0,\"updated_ms\":0,\"ciphertext\":\"\"}"
        );
    }
    uint64_t seq = (uint64_t)sqlite3_column_int64(q, 0);
    uint64_t ver = (uint64_t)sqlite3_column_int64(q, 1);
    const char *ct = (const char *)sqlite3_column_text(q, 2);
    int64_t ums = sqlite3_column_int64(q, 3);
    size_t cap = (ct ? strlen(ct) : 0u) + 256u;
    char *buf = (char *)malloc(cap);
    if (!buf) {
        sqlite3_finalize(q);
        return hw_app_http_resp_set_json(resp, 500, "{\"ok\":false,\"error\":\"oom\"}");
    }
    snprintf(
        buf, cap,
        "{\"ok\":true,\"e2ee\":true,\"entity_id\":\"accounts.vault\",\"seq\":%llu,\"version\":%llu,\"updated_ms\":%lld,\"ciphertext\":\"%s\"}",
        (unsigned long long)seq, (unsigned long long)ver, (long long)ums, ct ? ct : ""
    );
    sqlite3_finalize(q);
    st->total_pulls++;
    int rc = hw_app_http_resp_set_json(resp, 200, buf);
    free(buf);
    return rc;
}

static int handle_vault_put(
    agy_sync_state *st,
    const hw_app_http_req *req,
    hw_app_http_resp *resp,
    const char *chain_id,
    const char *device_id
) {
    if (!req->body || req->body_len == 0u || req->body_len > AGY_SYNC_MAX_BODY) {
        return hw_app_http_resp_set_json(resp, 400, "{\"ok\":false,\"error\":\"invalid body\"}");
    }
    char *body = (char *)malloc(req->body_len + 1u);
    if (!body) {
        return hw_app_http_resp_set_json(resp, 500, "{\"ok\":false,\"error\":\"oom\"}");
    }
    memcpy(body, req->body, req->body_len);
    body[req->body_len] = '\0';

    int64_t base_ver = 0;
    size_t ct_cap = 131072u;
    char *ct_b64 = (char *)malloc(ct_cap);
    if (!ct_b64) {
        free(body);
        return hw_app_http_resp_set_json(resp, 500, "{\"ok\":false,\"error\":\"oom\"}");
    }
    if (!json_find_i64(body, body + req->body_len, "version", &base_ver) ||
        !json_find_str(body, body + req->body_len, "ciphertext", ct_b64, ct_cap) ||
        !is_safe_json_token(ct_b64, true)) {
        free(ct_b64);
        free(body);
        return hw_app_http_resp_set_json(resp, 400, "{\"ok\":false,\"error\":\"invalid vault payload\"}");
    }
    int64_t now_ms = now_wall_ms();
    int64_t updated_ms = now_ms;
    (void)json_find_i64(body, body + req->body_len, "updated_ms", &updated_ms);
    free(body);

    sqlite3_exec(st->db, "BEGIN IMMEDIATE;", NULL, NULL, NULL);
    int64_t cur_ver = 0;
    sqlite3_stmt *vq = NULL;
    if (sqlite3_prepare_v2(
            st->db,
            "SELECT COALESCE(MAX(version), 0) FROM sync_log WHERE chain_id=?1 AND entity_id=?2;",
            -1, &vq, NULL) == SQLITE_OK) {
        sqlite3_bind_text(vq, 1, chain_id, -1, SQLITE_STATIC);
        sqlite3_bind_text(vq, 2, AGY_SYNC_VAULT_ENTITY, -1, SQLITE_STATIC);
        if (sqlite3_step(vq) == SQLITE_ROW) cur_ver = sqlite3_column_int64(vq, 0);
        sqlite3_finalize(vq);
    }
    if (cur_ver != base_ver) {
        sqlite3_exec(st->db, "ROLLBACK;", NULL, NULL, NULL);
        free(ct_b64);
        st->total_conflicts++;
        char out[128];
        snprintf(out, sizeof(out), "{\"ok\":false,\"error\":\"conflict\",\"conflict_version\":%lld}", (long long)cur_ver);
        return hw_app_http_resp_set_json(resp, 409, out);
    }
    sqlite3_stmt *ins = NULL;
    if (sqlite3_prepare_v2(
            st->db,
            "INSERT INTO sync_log(chain_id, entity_id, version, op, ciphertext, updated_ms) "
            "VALUES(?1, ?2, ?3, 1, ?4, ?5);",
            -1, &ins, NULL) != SQLITE_OK) {
        sqlite3_exec(st->db, "ROLLBACK;", NULL, NULL, NULL);
        free(ct_b64);
        return hw_app_http_resp_set_json(resp, 500, "{\"ok\":false,\"error\":\"db insert\"}");
    }
    sqlite3_bind_text(ins, 1, chain_id, -1, SQLITE_STATIC);
    sqlite3_bind_text(ins, 2, AGY_SYNC_VAULT_ENTITY, -1, SQLITE_STATIC);
    sqlite3_bind_int64(ins, 3, cur_ver + 1);
    sqlite3_bind_text(ins, 4, ct_b64, -1, SQLITE_STATIC);
    sqlite3_bind_int64(ins, 5, updated_ms);
    if (sqlite3_step(ins) != SQLITE_DONE) {
        sqlite3_finalize(ins);
        sqlite3_exec(st->db, "ROLLBACK;", NULL, NULL, NULL);
        free(ct_b64);
        return hw_app_http_resp_set_json(resp, 500, "{\"ok\":false,\"error\":\"db commit\"}");
    }
    sqlite3_finalize(ins);
    free(ct_b64);
    uint64_t seq = (uint64_t)sqlite3_last_insert_rowid(st->db);
    sqlite3_exec(st->db, "COMMIT;", NULL, NULL, NULL);
    st->total_pushes++;
    audit_append(st, "vault_put", chain_id, device_id, req->client_ip, "ok");
    sse_broadcast(st, chain_id, device_id, seq, AGY_SYNC_VAULT_ENTITY, cur_ver + 1);

    char out[160];
    snprintf(out, sizeof(out), "{\"ok\":true,\"e2ee\":true,\"cursor\":%llu,\"version\":%lld}",
             (unsigned long long)seq, (long long)(cur_ver + 1));
    return hw_app_http_resp_set_json(resp, 200, out);
}

/* ---- holyWisp hw_app_module v1 callbacks ---- */

static void *agy_sync_init(const hw_app_host_ctx *host, char *err, size_t err_cap) {
    agy_sync_state *st = (agy_sync_state *)calloc(1u, sizeof(*st));
    if (!st) {
        if (err && err_cap > 0u) snprintf(err, err_cap, "oom");
        return NULL;
    }
    pthread_mutexattr_t mattr;
    pthread_mutexattr_init(&mattr);
    pthread_mutexattr_settype(&mattr, PTHREAD_MUTEX_RECURSIVE);
    pthread_mutex_init(&st->mu, &mattr);
    pthread_mutexattr_destroy(&mattr);
    const char *db_env = getenv("HW_AGY_SYNC_DB");
    const char *audit_env = getenv("HW_AGY_SYNC_AUDIT");
    const char *rel_env = getenv("HW_AGY_SYNC_RELEASES_DIR");
    const char *cors_env = getenv("HW_AGY_SYNC_CORS_ORIGINS");
    const char *trust_env = getenv("HW_AGY_SYNC_TRUST_STORE");
    const char *owner_env = getenv("HW_AGY_SYNC_OWNER_TOKEN");
    st->started_sec = now_wall_ms() / 1000LL;
    if (host && host->arg && host->arg[0] != '\0') {
        snprintf(st->db_path, sizeof(st->db_path), "%s", host->arg);
    } else if (db_env && db_env[0] != '\0') {
        snprintf(st->db_path, sizeof(st->db_path), "%s", db_env);
    } else {
        snprintf(st->db_path, sizeof(st->db_path), "%s", AGY_SYNC_DEFAULT_DB);
    }
    snprintf(st->audit_path, sizeof(st->audit_path), "%s",
             (audit_env && audit_env[0] != '\0') ? audit_env : AGY_SYNC_DEFAULT_AUDIT);
    snprintf(st->releases_dir, sizeof(st->releases_dir), "%s",
             (rel_env && rel_env[0] != '\0') ? rel_env : AGY_SYNC_DEFAULT_RELEASES);
    if (cors_env && cors_env[0] != '\0') {
        snprintf(st->cors_extra, sizeof(st->cors_extra), "%s", cors_env);
    }
    if (owner_env && owner_env[0] != '\0') {
        snprintf(st->owner_token, sizeof(st->owner_token), "%s", owner_env);
    }
    if (trust_env && trust_env[0] != '\0') {
        snprintf(st->trust_store_path, sizeof(st->trust_store_path), "%s", trust_env);
        csg_trust_store_init(&st->trust_store, "cantseegravity.int.eli.gift", "/mcp", "/sandbox/");
        (void)csg_trust_load_file(&st->trust_store, st->trust_store_path);
        st->enforce_device_trust = true;
    }

    if (sqlite3_open(st->db_path, &st->db) != SQLITE_OK) {
        if (err && err_cap > 0u) {
            snprintf(err, err_cap, "sqlite3_open(%s) failed: %s",
                     st->db_path, st->db ? sqlite3_errmsg(st->db) : "oom");
        }
        if (st->db) sqlite3_close(st->db);
        pthread_mutex_destroy(&st->mu);
        free(st);
        return NULL;
    }
    if (init_schema(st->db, err, err_cap) != 0) {
        sqlite3_close(st->db);
        pthread_mutex_destroy(&st->mu);
        free(st);
        return NULL;
    }
    return st;
}

static int verify_device_cookie_only(
    agy_sync_state *st,
    const hw_app_http_req *req,
    char out_dev[CSG_TRUST_ID_LEN]
) {
    /* Security gate: reject ?token= query parameter outright. */
    if (req->query && strstr(req->query, "token=") != NULL) {
        return 401;
    }
    if (!st->enforce_device_trust || st->trust_store_path[0] == '\0') {
        return 401;
    }
    const char *cookie_hdr = find_header(req, "Cookie");
    char cookie_tok[128];
    if (!extract_cookie_value(cookie_hdr, "__Host-csg_device", cookie_tok, sizeof(cookie_tok))) {
        return 401;
    }
    (void)csg_trust_load_file(&st->trust_store, st->trust_store_path);
    uint64_t now_sec = (uint64_t)(now_wall_ms() / 1000LL);

    /* If X-CSG-Device-Id is provided, verify that specific device; otherwise scan trusted devices. */
    const char *dev_hdr = find_header(req, "X-CSG-Device-Id");
    if (dev_hdr && dev_hdr[0] != '\0') {
        char dev_trunc[CSG_TRUST_ID_LEN];
        snprintf(dev_trunc, sizeof(dev_trunc), "%.63s", dev_hdr);
        if (csg_trust_verify_request(&st->trust_store, dev_trunc, cookie_tok, now_sec)) {
            if (out_dev) snprintf(out_dev, CSG_TRUST_ID_LEN, "%s", dev_trunc);
            return 200;
        }
        return 401;
    }
    for (size_t i = 0; i < st->trust_store.device_count; ++i) {
        const char *did = st->trust_store.devices[i].device_id;
        if (did[0] != '\0' && csg_trust_verify_request(&st->trust_store, did, cookie_tok, now_sec)) {
            if (out_dev) snprintf(out_dev, CSG_TRUST_ID_LEN, "%s", did);
            return 200;
        }
    }
    return 401;
}

static int agy_sync_on_http(void *state, const hw_app_http_req *req, hw_app_http_resp *resp) {
    agy_sync_state *st = (agy_sync_state *)state;
    if (!st || !req || !req->path || !resp) {
        return 0;
    }

    const char *p = req->path;
    bool is_preflight = (req->method && strcmp(req->method, "OPTIONS") == 0);
    bool is_index = (strcmp(p, "/") == 0 || strcmp(p, "/v1") == 0 || strcmp(p, "/v1/") == 0);
    bool is_sync = (strncmp(p, "/v1/sync/", 9u) == 0 || strncmp(p, "/api/sync/", 10u) == 0);
    bool is_trust = (strncmp(p, "/v1/trust/", 10u) == 0 || strncmp(p, "/api/trust/", 11u) == 0);
    bool is_vault = (strcmp(p, "/v1/accounts/vault") == 0 || strcmp(p, "/api/accounts/vault") == 0);
    bool is_updates = (strncmp(p, "/v1/updates/", 12u) == 0 || strncmp(p, "/api/updates/", 13u) == 0);
    bool is_health = (strcmp(p, "/v1/health") == 0 || strcmp(p, "/api/health") == 0 ||
                      strcmp(p, "/v1/sync/health") == 0 || strcmp(p, "/api/sync/health") == 0 ||
                      strcmp(p, "/_hw/health") == 0);
    bool is_automations = (strcmp(p, "/api/automations") == 0);
    bool is_goals = (strcmp(p, "/api/goals") == 0);
    bool is_plugins = (strcmp(p, "/api/plugins") == 0);
    bool is_usage = (strcmp(p, "/api/usage") == 0);
    bool is_auth_session = (strcmp(p, "/api/auth/session") == 0);
    bool is_voice_status = (strcmp(p, "/api/voice/status") == 0);
    bool is_hot_reload_status = (strcmp(p, "/api/hot-reload/status") == 0);
    bool is_ssr_session = (strcmp(p, "/api/ssr/session") == 0);
    bool is_firejail_cmd = (strcmp(p, "/api/firejail/command") == 0);
    bool is_darkmatter_api = (is_automations || is_goals || is_plugins || is_usage ||
                              is_auth_session || is_voice_status || is_hot_reload_status ||
                              is_ssr_session || is_firejail_cmd);
    bool is_mcp_gate = (strncmp(p, "/api/mcp/holywisp/", 18u) == 0);
    bool is_api_preflight = (is_preflight && (strncmp(p, "/api/", 5u) == 0 || strncmp(p, "/v1/", 4u) == 0));

    if (!is_index && !is_sync && !is_trust && !is_vault && !is_updates && !is_health &&
        !is_darkmatter_api && !is_mcp_gate && !is_api_preflight) {
        return 0;
    }

    apply_security_and_cors_headers(st, req, resp);

    if (is_preflight) {
        resp->status = 204;
        return 1;
    }

    if (is_darkmatter_api) {
        char out[512];
        int64_t now_sec = now_wall_ms() / 1000LL;
        int64_t up = now_sec - st->started_sec;
        if (up < 0) up = 0;

        if (is_automations) {
            (void)hw_app_http_resp_set_json(resp, 200, "{\"ok\":true,\"automations\":[],\"count\":0}");
            return 1;
        }
        if (is_goals) {
            (void)hw_app_http_resp_set_json(resp, 200, "{\"ok\":true,\"goals\":[],\"count\":0}");
            return 1;
        }
        if (is_plugins) {
            (void)hw_app_http_resp_set_json(resp, 200, "{\"ok\":true,\"plugins\":[],\"count\":0}");
            return 1;
        }
        if (is_usage) {
            pthread_mutex_lock(&st->mu);
            unsigned long long pushes = (unsigned long long)st->total_pushes;
            unsigned long long pulls = (unsigned long long)st->total_pulls;
            pthread_mutex_unlock(&st->mu);
            snprintf(
                out, sizeof(out),
                "{\"ok\":true,\"source\":\"darkmatter-api\",\"stale\":false,"
                "\"fetched_at_epoch\":%lld,\"conversations_total\":0,"
                "\"conversations_running\":0,\"steps_total\":0,"
                "\"sync\":{\"pushes\":%llu,\"pulls\":%llu},"
                "\"antigravity\":[],\"providers\":[],\"quotas\":[]}",
                (long long)now_sec, pushes, pulls
            );
            (void)hw_app_http_resp_set_json(resp, 200, out);
            return 1;
        }
        if (is_auth_session) {
            char chain_id[65];
            char device_id[65];
            int auth_status = 200;
            pthread_mutex_lock(&st->mu);
            int auth_rc = verify_request_auth(st, req, chain_id, device_id, &auth_status);
            pthread_mutex_unlock(&st->mu);
            bool authed = (auth_rc == 0);
            snprintf(
                out, sizeof(out),
                "{\"ok\":true,\"authenticated\":%s,\"account_count\":%u,"
                "\"active_plan\":\"\",\"auth_expired_reason\":\"\","
                "\"standalone\":false,\"service\":\"darkmatter-api\"}",
                authed ? "true" : "false", authed ? 1u : 0u
            );
            (void)hw_app_http_resp_set_json(resp, 200, out);
            return 1;
        }
        if (is_voice_status) {
            (void)hw_app_http_resp_set_json(
                resp, 200,
                "{\"ok\":true,\"available\":false,\"engine\":\"none\","
                "\"has_dev_snd\":false,\"endpoint_configured\":false}"
            );
            return 1;
        }
        if (is_hot_reload_status) {
            snprintf(
                out, sizeof(out),
                "{\"ok\":true,\"hot_reload\":false,\"pid\":%ld,"
                "\"uptime_sec\":%lld,\"css_rev\":1,\"state_rev\":1}",
                (long)getpid(), (long long)up
            );
            (void)hw_app_http_resp_set_json(resp, 200, out);
            return 1;
        }
        if (is_ssr_session) {
            snprintf(
                out, sizeof(out),
                "{\"ok\":true,\"standalone\":false,\"mode\":\"api\","
                "\"connectrpc_routes\":0,\"workers\":1,\"accounts_loaded\":0}"
            );
            (void)hw_app_http_resp_set_json(resp, 200, out);
            return 1;
        }
        if (is_firejail_cmd) {
            (void)hw_app_http_resp_set_json(
                resp, 200,
                "{\"ok\":true,\"available\":false,\"mode\":\"offline\","
                "\"execution_mode\":\"browser\","
                "\"error\":\"firejail_unavailable_on_api\","
                "\"message\":\"Firejail requires a connected daemon host.\"}"
            );
            return 1;
        }
    }

    if (is_index) {
        char ver[64];
        char out[640];
        pthread_mutex_lock(&st->mu);
        read_latest_version(st, ver, sizeof(ver));
        pthread_mutex_unlock(&st->mu);
        snprintf(
            out, sizeof(out),
            "{\"ok\":true,\"service\":\"darkmatter-api\",\"version\":\"%s\","
            "\"e2ee\":true,\"ed25519_updates\":true,\"latest_release\":\"%s\","
            "\"endpoints\":[\"/v1/health\",\"/v1/sync/push\",\"/v1/sync/pull\","
            "\"/v1/sync/events\",\"/v1/sync/sessions\",\"/v1/sync/snapshot\","
            "\"/v1/sync/revoke\",\"/v1/accounts/vault\",\"/v1/trust/qr-code\","
            "\"/v1/trust/qr-redeem\",\"/v1/updates/manifest\",\"/v1/updates/manifest.sig\","
            "\"/v1/updates/SHA256SUMS\",\"/v1/updates/SHA256SUMS.sig\",\"/v1/updates/download/<asset>\"]}",
            AGY_SYNC_API_VERSION, ver
        );
        (void)hw_app_http_resp_set_json(resp, 200, out);
        return 1;
    }

    if (is_sync || is_trust || is_vault) {
        pthread_mutex_lock(&st->mu);
        bool allowed = rl_allow_ip(st, req->client_ip);
        pthread_mutex_unlock(&st->mu);
        if (!allowed) {
            add_resp_hdr(resp, "Retry-After: 5");
            (void)hw_app_http_resp_set_json(resp, 429, "{\"ok\":false,\"error\":\"rate limited\"}");
            return 1;
        }
    }

    /*
     * Enforce __Host-csg_device trust gate on /api/mcp/holywisp/ routes before
     * proxy_pass forwards to devbox: return 401 if cookie is absent, forged,
     * expired, or revoked; return 0 (pass through to proxy_pass) when trusted.
     */
    if (is_mcp_gate) {
        pthread_mutex_lock(&st->mu);
        char dev_id[CSG_TRUST_ID_LEN] = {0};
        int code = verify_device_cookie_only(st, req, dev_id);
        if (code != 200) {
            audit_append(st, "mcp_gate_deny", dev_id, dev_id, req->client_ip, "denied");
            pthread_mutex_unlock(&st->mu);
            (void)hw_app_http_resp_set_json(resp, 401, "{\"ok\":false,\"error\":\"untrusted device\"}");
            return 1;
        }
        audit_append(st, "mcp_gate_allow", dev_id, dev_id, req->client_ip, "ok");
        pthread_mutex_unlock(&st->mu);
        return 0; /* Pass through to cantseegravity.conf proxy_pass */
    }

    if (is_health) {
        char ver[64];
        char out[512];
        int64_t up = (now_wall_ms() / 1000LL) - st->started_sec;
        if (up < 0) up = 0;
        pthread_mutex_lock(&st->mu);
        read_latest_version(st, ver, sizeof(ver));
        snprintf(
            out, sizeof(out),
            "{\"ok\":true,\"service\":\"darkmatter-api\",\"version\":\"%s\",\"e2ee\":true,"
            "\"uptime_sec\":%lld,"
            "\"pushes\":%llu,\"pulls\":%llu,\"conflicts\":%llu,\"revoked\":%llu,"
            "\"sync\":{\"pushes\":%llu,\"pulls\":%llu,\"conflicts\":%llu,\"revoked\":%llu},"
            "\"updates\":{\"channel\":\"stable\",\"latest_version\":\"%s\"}}",
            AGY_SYNC_API_VERSION,
            (long long)up,
            (unsigned long long)st->total_pushes,
            (unsigned long long)st->total_pulls,
            (unsigned long long)st->total_conflicts,
            (unsigned long long)st->total_revoked,
            (unsigned long long)st->total_pushes,
            (unsigned long long)st->total_pulls,
            (unsigned long long)st->total_conflicts,
            (unsigned long long)st->total_revoked,
            ver
        );
        pthread_mutex_unlock(&st->mu);
        (void)hw_app_http_resp_set_json(resp, 200, out);
        return 1;
    }

    if (is_updates) {
        const char *sub = (strncmp(p, "/v1/updates/", 12u) == 0) ? (p + 12u) : (p + 13u);
        (void)handle_updates_route(st, req, resp, sub);
        return 1;
    }

    if (is_trust) {
        const char *sub = (strncmp(p, "/v1/trust/", 10u) == 0) ? (p + 10u) : (p + 11u);
        pthread_mutex_lock(&st->mu);
        if (strcmp(sub, "enroll") == 0 && strcmp(req->method, "POST") == 0) {
            (void)handle_trust_enroll(st, req, resp);
        } else if (strcmp(sub, "approve") == 0 && strcmp(req->method, "POST") == 0) {
            (void)handle_trust_approve(st, req, resp);
        } else if (strcmp(sub, "revoke") == 0 && strcmp(req->method, "POST") == 0) {
            (void)handle_trust_revoke(st, req, resp);
        } else if (strcmp(sub, "qr-code") == 0 && strcmp(req->method, "POST") == 0) {
            (void)handle_trust_qr_code(st, req, resp);
        } else if (strcmp(sub, "qr-redeem") == 0 && strcmp(req->method, "POST") == 0) {
            (void)handle_trust_qr_redeem(st, req, resp);
        } else {
            (void)hw_app_http_resp_set_json(resp, 404, "{\"ok\":false,\"error\":\"not found\"}");
        }
        pthread_mutex_unlock(&st->mu);
        return 1;
    }

    pthread_mutex_lock(&st->mu);
    char chain_id[65];
    char device_id[65];
    int auth_status = 200;
    int auth_rc = verify_request_auth(st, req, chain_id, device_id, &auth_status);
    if (auth_rc != 0) {
        pthread_mutex_unlock(&st->mu);
        (void)hw_app_http_resp_set_json(
            resp,
            auth_status,
            auth_rc == -2 ? "{\"ok\":false,\"error\":\"revoked\"}" : "{\"ok\":false,\"error\":\"unauthorized\"}"
        );
        return 1;
    }

    if (is_vault) {
        if (strcmp(req->method, "GET") == 0) {
            (void)handle_vault_get(st, resp, chain_id);
        } else if (strcmp(req->method, "POST") == 0) {
            (void)handle_vault_put(st, req, resp, chain_id, device_id);
        } else {
            (void)hw_app_http_resp_set_json(resp, 405, "{\"ok\":false,\"error\":\"method not allowed\"}");
        }
        pthread_mutex_unlock(&st->mu);
        return 1;
    }

    const char *sub = (strncmp(p, "/v1/sync/", 9u) == 0) ? (p + 9u) : (p + 10u);
    if (strcmp(sub, "push") == 0 && strcmp(req->method, "POST") == 0) {
        (void)handle_push(st, req, resp, chain_id, device_id);
    } else if (strcmp(sub, "pull") == 0 && strcmp(req->method, "GET") == 0) {
        (void)handle_pull(st, req, resp, chain_id, device_id);
    } else if (strcmp(sub, "revoke") == 0 && strcmp(req->method, "POST") == 0) {
        (void)handle_revoke(st, req, resp, chain_id, device_id);
    } else if (strcmp(sub, "sessions") == 0 && strcmp(req->method, "GET") == 0) {
        (void)handle_sessions(st, resp, chain_id);
    } else if (strcmp(sub, "snapshot") == 0 && strcmp(req->method, "GET") == 0) {
        (void)handle_snapshot(st, resp, chain_id);
    } else if (strcmp(sub, "events") == 0 && strcmp(req->method, "GET") == 0) {
        agy_sse_sub *pending = (agy_sse_sub *)calloc(1u, sizeof(*pending));
        if (!pending) {
            (void)hw_app_http_resp_set_json(resp, 500, "{\"ok\":false,\"error\":\"oom\"}");
        } else {
            pending->owner = st;
            snprintf(pending->chain_id, sizeof(pending->chain_id), "%s", chain_id);
            snprintf(pending->device_id, sizeof(pending->device_id), "%s", device_id);
            resp->status = 200;
            snprintf(resp->content_type, sizeof(resp->content_type), "text/event-stream");
            add_resp_hdr(resp, "Cache-Control: no-cache");
            add_resp_hdr(resp, "X-Accel-Buffering: no");
            const char *hello = "event: ready\ndata: {\"ok\":true,\"e2ee\":true}\n\n";
            (void)hw_app_http_resp_set_body(resp, hello, strlen(hello));
            resp->sse_open = agy_sse_on_open;
            resp->sse_close = agy_sse_on_close;
            resp->sse_ud = pending;
            resp->sse_keepalive_ms = 15000u;
        }
    } else {
        (void)hw_app_http_resp_set_json(resp, 404, "{\"ok\":false,\"error\":\"not found\"}");
    }
    pthread_mutex_unlock(&st->mu);
    return 1;
}

static void agy_sync_destroy(void *state) {
    agy_sync_state *st = (agy_sync_state *)state;
    if (!st) return;
    if (st->db) sqlite3_close(st->db);
    pthread_mutex_destroy(&st->mu);
    free(st);
}

int hw_app_health_v1(void *state, char *detail, size_t detail_cap) {
    agy_sync_state *st = (agy_sync_state *)state;
    if (!st || !st->db) {
        if (detail && detail_cap > 0u) snprintf(detail, detail_cap, "db not open");
        return -1;
    }
    if (detail && detail_cap > 0u) {
        snprintf(detail, detail_cap, "agy_sync ok (pushes=%llu pulls=%llu)",
                 (unsigned long long)st->total_pushes, (unsigned long long)st->total_pulls);
    }
    return 0;
}

static const hw_app_module g_agy_sync_mod = {
    .abi_version = HW_APP_ABI_VERSION,
    .name = "agy_sync",
    .default_mounts = {"/", "/v1/", "/api/", "/_hw/health"},
    .default_mount_count = 4,
    .init = agy_sync_init,
    .on_http = agy_sync_on_http,
    .on_ws = NULL,
    .allow_domain = NULL,
    .on_reload = NULL,
    .destroy = agy_sync_destroy,
};

const hw_app_module *hw_app_module_v1(void) {
    return &g_agy_sync_mod;
}
