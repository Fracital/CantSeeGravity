/*
 * svc/sync/hw_sync_client.c - Pure C11 holyWisp Sync Client implementation.
 *
 * Zero internal heap allocations in hw_sync_client (1024-byte caller-owned
 * state), zero external JS/TS deps, links directly against holyWisp's
 * ChaCha20-Poly1305 (aead.h), SHA-256/HKDF/HMAC (sha256.h), and Base64.
 * Supports both live HTTPS/HTTP via libcurl and in-process holyWisp
 * hw_app_module dispatch via hw_sync_client_set_http_hook().
 */
#define _POSIX_C_SOURCE 200809L

#include "hw_sync_client.h"

#include "holywisp/aead.h"
#include "holywisp/base64.h"
#include "holywisp/sha256.h"

#include <ctype.h>
#include <curl/curl.h>
#include <fcntl.h>
#include <stdbool.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <unistd.h>

#define HW_SYNC_HTTP_BUF_CAP 65536u
#define HW_SYNC_CT_OVERHEAD  (HW_SYNC_KEY_VER_LEN + HW_SYNC_NONCE_LEN + HW_SYNC_TAG_LEN)

typedef struct hw_sync_hook_slot {
    hw_sync_http_fn fn;
    void *ud;
} hw_sync_hook_slot;

/* Stored inside c->reserved[0..15] without growing hw_sync_client past 1024 B. */
static hw_sync_hook_slot *client_hook_slot(hw_sync_client *c) {
    return (hw_sync_hook_slot *)(void *)&c->reserved[0];
}

/* Device cookie stored at c->reserved[16..143] (128 bytes). */
static char *client_cookie_slot(hw_sync_client *c) {
    return (char *)(void *)&c->reserved[16];
}

static int64_t now_ms_wall(void) {
    struct timespec ts;
    if (clock_gettime(CLOCK_REALTIME, &ts) != 0) {
        return 0;
    }
    return (int64_t)ts.tv_sec * 1000LL + (int64_t)ts.tv_nsec / 1000000LL;
}

static int fill_random_bytes(uint8_t *out, size_t len) {
    int fd = open("/dev/urandom", O_RDONLY);
    if (fd < 0) {
        return -1;
    }
    size_t got = 0u;
    while (got < len) {
        ssize_t n = read(fd, out + got, len - got);
        if (n <= 0) {
            close(fd);
            return -1;
        }
        got += (size_t)n;
    }
    close(fd);
    return 0;
}

static void to_hex(const uint8_t *in, size_t len, char *out) {
    static const char lut[] = "0123456789abcdef";
    for (size_t i = 0; i < len; ++i) {
        out[i * 2u] = lut[(in[i] >> 4) & 0xFu];
        out[i * 2u + 1u] = lut[in[i] & 0xFu];
    }
    out[len * 2u] = '\0';
}

static int b64_val(unsigned char c) {
    if (c >= 'A' && c <= 'Z') return (int)(c - 'A');
    if (c >= 'a' && c <= 'z') return (int)(c - 'a' + 26);
    if (c >= '0' && c <= '9') return (int)(c - '0' + 52);
    if (c == '+') return 62;
    if (c == '/') return 63;
    return -1;
}

static bool b64_decode(const char *in, size_t in_len, uint8_t *out, size_t out_cap, size_t *out_len) {
    if (!in || !out || !out_len || (in_len % 4u) != 0u) {
        return false;
    }
    size_t o = 0u;
    for (size_t i = 0; i < in_len; i += 4u) {
        int v0 = b64_val((unsigned char)in[i]);
        int v1 = b64_val((unsigned char)in[i + 1u]);
        int v2 = in[i + 2u] == '=' ? 0 : b64_val((unsigned char)in[i + 2u]);
        int v3 = in[i + 3u] == '=' ? 0 : b64_val((unsigned char)in[i + 3u]);
        if (v0 < 0 || v1 < 0 || v2 < 0 || v3 < 0) {
            return false;
        }
        uint32_t triple = ((uint32_t)v0 << 18) | ((uint32_t)v1 << 12) | ((uint32_t)v2 << 6) | (uint32_t)v3;
        if (o >= out_cap) return false;
        out[o++] = (uint8_t)((triple >> 16) & 0xFFu);
        if (in[i + 2u] != '=') {
            if (o >= out_cap) return false;
            out[o++] = (uint8_t)((triple >> 8) & 0xFFu);
        }
        if (in[i + 3u] != '=') {
            if (o >= out_cap) return false;
            out[o++] = (uint8_t)(triple & 0xFFu);
        }
    }
    *out_len = o;
    return true;
}

static size_t build_aad(
    const uint8_t chain_id[HW_SYNC_CHAIN_ID_LEN],
    const char *entity_id,
    uint64_t version,
    uint8_t key_version,
    uint8_t *aad,
    size_t aad_cap
) {
    size_t elen = strlen(entity_id);
    size_t need = HW_SYNC_CHAIN_ID_LEN + 1u + 8u + elen;
    if (need > aad_cap) {
        return 0u;
    }
    memcpy(aad, chain_id, HW_SYNC_CHAIN_ID_LEN);
    aad[HW_SYNC_CHAIN_ID_LEN] = key_version;
    for (unsigned i = 0; i < 8u; ++i) {
        aad[HW_SYNC_CHAIN_ID_LEN + 1u + i] = (uint8_t)((version >> (i * 8u)) & 0xFFu);
    }
    memcpy(aad + HW_SYNC_CHAIN_ID_LEN + 9u, entity_id, elen);
    return need;
}

/* ---- Public API ---- */

int hw_sync_derive_chain_key(
    const uint8_t *seed,
    size_t seed_len,
    uint8_t out_chain_id[HW_SYNC_CHAIN_ID_LEN],
    uint8_t out_enc_key[HW_SYNC_KEY_LEN]
) {
    if (!seed || seed_len == 0u || !out_chain_id || !out_enc_key) {
        return HW_SYNC_ERR_ARG;
    }
    static const uint8_t salt[] = "holywisp-agy-sync-v1";
    static const uint8_t info_chain[] = "chain-id-v1";
    static const uint8_t info_enc[] = "enc-key-v1";

    uint8_t prk[HW_SHA256_LEN];
    hw_hkdf_extract(salt, sizeof(salt) - 1u, seed, seed_len, prk);
    if (hw_hkdf_expand(prk, info_chain, sizeof(info_chain) - 1u, out_chain_id, HW_SYNC_CHAIN_ID_LEN) != 0) {
        return HW_SYNC_ERR_CRYPTO;
    }
    if (hw_hkdf_expand(prk, info_enc, sizeof(info_enc) - 1u, out_enc_key, HW_SYNC_KEY_LEN) != 0) {
        return HW_SYNC_ERR_CRYPTO;
    }
    memset(prk, 0, sizeof(prk));
    return HW_SYNC_OK;
}

int hw_sync_client_init(
    hw_sync_client *c,
    const char *base_url,
    const uint8_t chain_id[HW_SYNC_CHAIN_ID_LEN],
    const uint8_t device_id[HW_SYNC_DEVICE_ID_LEN],
    const uint8_t enc_key[HW_SYNC_KEY_LEN],
    hw_sync_cursor start_cursor
) {
    if (!c || !base_url || !chain_id || !device_id || !enc_key) {
        return HW_SYNC_ERR_ARG;
    }
    size_t ulen = strlen(base_url);
    if (ulen == 0u || ulen >= HW_SYNC_URL_MAX) {
        return HW_SYNC_ERR_BUF;
    }
    memset(c, 0, sizeof(*c));
    memcpy(c->base_url, base_url, ulen + 1u);
    memcpy(c->chain_id, chain_id, HW_SYNC_CHAIN_ID_LEN);
    memcpy(c->device_id, device_id, HW_SYNC_DEVICE_ID_LEN);
    memcpy(c->enc_key, enc_key, HW_SYNC_KEY_LEN);
    memcpy(c->auth_key, chain_id, HW_SYNC_CHAIN_ID_LEN);
    c->cursor = start_cursor;
    c->key_version = 1u;
    return HW_SYNC_OK;
}

int hw_sync_client_set_base_url(hw_sync_client *c, const char *base_url) {
    if (!c || !base_url || base_url[0] == '\0') {
        return HW_SYNC_ERR_ARG;
    }
    size_t ulen = strlen(base_url);
    if (ulen >= HW_SYNC_URL_MAX) {
        return HW_SYNC_ERR_BUF;
    }
    memcpy(c->base_url, base_url, ulen + 1u);
    return HW_SYNC_OK;
}

int hw_sync_client_set_key_version(hw_sync_client *c, uint8_t key_version) {
    if (!c || key_version == 0u) {
        return HW_SYNC_ERR_ARG;
    }
    c->key_version = key_version;
    return HW_SYNC_OK;
}

int hw_sync_client_set_device_cookie(hw_sync_client *c, const char *cookie_token) {
    if (!c) return HW_SYNC_ERR_ARG;
    char *slot = client_cookie_slot(c);
    if (!cookie_token || cookie_token[0] == '\0') {
        slot[0] = '\0';
        return HW_SYNC_OK;
    }
    size_t len = strlen(cookie_token);
    if (len >= 128u) return HW_SYNC_ERR_BUF;
    memcpy(slot, cookie_token, len + 1u);
    return HW_SYNC_OK;
}

void hw_sync_client_set_http_hook(hw_sync_client *c, hw_sync_http_fn fn, void *ud) {
    if (!c) return;
    hw_sync_hook_slot *slot = client_hook_slot(c);
    slot->fn = fn;
    slot->ud = ud;
}

hw_sync_cursor hw_sync_get_cursor(const hw_sync_client *c) {
    hw_sync_cursor z = {0};
    return c ? c->cursor : z;
}

void hw_sync_set_cursor(hw_sync_client *c, hw_sync_cursor cursor) {
    if (c) c->cursor = cursor;
}

int hw_sync_seal_record(
    const hw_sync_client *c,
    const char *entity_id,
    uint64_t version,
    const uint8_t *plain,
    size_t plain_len,
    uint8_t *out_ct,
    size_t out_ct_cap,
    size_t *out_ct_len
) {
    if (!c || !entity_id || entity_id[0] == '\0' || !out_ct || !out_ct_len) {
        return HW_SYNC_ERR_ARG;
    }
    if (plain_len > 0u && !plain) {
        return HW_SYNC_ERR_ARG;
    }
    size_t need = HW_SYNC_CT_OVERHEAD + plain_len;
    if (need > out_ct_cap) {
        return HW_SYNC_ERR_BUF;
    }
    uint8_t nonce[HW_SYNC_NONCE_LEN];
    if (fill_random_bytes(nonce, sizeof(nonce)) != 0) {
        return HW_SYNC_ERR_CRYPTO;
    }
    uint8_t aad[HW_SYNC_CHAIN_ID_LEN + 9u + HW_SYNC_ENTITY_ID_MAX];
    size_t aad_len = build_aad(c->chain_id, entity_id, version, c->key_version, aad, sizeof(aad));
    if (aad_len == 0u) {
        return HW_SYNC_ERR_ARG;
    }
    out_ct[0] = c->key_version;
    memcpy(out_ct + 1u, nonce, HW_SYNC_NONCE_LEN);
    hw_chacha20poly1305_seal(
        c->enc_key,
        nonce,
        aad,
        aad_len,
        plain ? plain : (const uint8_t *)"",
        plain_len,
        out_ct + 1u + HW_SYNC_NONCE_LEN
    );
    *out_ct_len = need;
    return HW_SYNC_OK;
}

int hw_sync_open_record(
    const hw_sync_client *c,
    const char *entity_id,
    uint64_t version,
    const uint8_t *ct,
    size_t ct_len,
    uint8_t *out_plain,
    size_t out_plain_cap,
    size_t *out_plain_len
) {
    if (!c || !entity_id || entity_id[0] == '\0' || !ct || !out_plain || !out_plain_len) {
        return HW_SYNC_ERR_ARG;
    }
    if (ct_len < HW_SYNC_CT_OVERHEAD) {
        return HW_SYNC_ERR_CRYPTO;
    }
    size_t plain_len = ct_len - HW_SYNC_CT_OVERHEAD;
    if (plain_len > out_plain_cap) {
        return HW_SYNC_ERR_BUF;
    }
    uint8_t kver = ct[0];
    const uint8_t *nonce = ct + 1u;
    const uint8_t *body = ct + 1u + HW_SYNC_NONCE_LEN;
    uint8_t aad[HW_SYNC_CHAIN_ID_LEN + 9u + HW_SYNC_ENTITY_ID_MAX];
    size_t aad_len = build_aad(c->chain_id, entity_id, version, kver, aad, sizeof(aad));
    if (aad_len == 0u) {
        return HW_SYNC_ERR_ARG;
    }
    if (hw_chacha20poly1305_open(
            c->enc_key,
            nonce,
            aad,
            aad_len,
            body,
            plain_len + HW_SYNC_TAG_LEN,
            out_plain) != 0) {
        return HW_SYNC_ERR_CRYPTO;
    }
    *out_plain_len = plain_len;
    return HW_SYNC_OK;
}

/* ---- HTTP Transport (in-process hook OR live libcurl HTTPS) ---- */

typedef struct curl_buf {
    uint8_t *data;
    size_t len;
    size_t cap;
} curl_buf;

static size_t curl_write_cb(void *ptr, size_t size, size_t nmemb, void *ud) {
    curl_buf *b = (curl_buf *)ud;
    size_t n = size * nmemb;
    if (b->len + n > b->cap) {
        return 0u;
    }
    memcpy(b->data + b->len, ptr, n);
    b->len += n;
    return n;
}

static int perform_http(
    hw_sync_client *c,
    const char *method,
    const char *path,
    const char *query,
    const uint8_t *req_body,
    size_t req_len,
    int *out_status,
    uint8_t *resp_buf,
    size_t resp_cap,
    size_t *out_resp_len
) {
    char chain_hex[65];
    char dev_hex[65];
    to_hex(c->chain_id, HW_SYNC_CHAIN_ID_LEN, chain_hex);
    to_hex(c->device_id, HW_SYNC_DEVICE_ID_LEN, dev_hex);

    uint8_t body_hash[32];
    hw_sha256(req_body ? (const void *)req_body : (const void *)"", req_len, body_hash);
    char body_hex[65];
    to_hex(body_hash, 32u, body_hex);

    char ts_str[32];
    snprintf(ts_str, sizeof(ts_str), "%lld", (long long)now_ms_wall());

    char msg[512];
    int mlen = snprintf(msg, sizeof(msg), "%s|%s|%s|%s|%s|%s", ts_str, method, path, chain_hex, dev_hex, body_hex);
    if (mlen <= 0 || (size_t)mlen >= sizeof(msg)) {
        return HW_SYNC_ERR_BUF;
    }
    uint8_t mac[32];
    hw_hmac_sha256(c->auth_key, HW_SYNC_KEY_LEN, msg, (size_t)mlen, mac);
    char mac_hex[65];
    to_hex(mac, 32u, mac_hex);

    char auth_hdr[128];
    snprintf(auth_hdr, sizeof(auth_hdr), "%s.%s", ts_str, mac_hex);

    hw_sync_hook_slot *slot = client_hook_slot(c);
    if (slot->fn) {
        return slot->fn(
            slot->ud, method, path, query ? query : "",
            auth_hdr, chain_hex, dev_hex,
            req_body, req_len,
            out_status, resp_buf, resp_cap, out_resp_len
        );
    }

    /* Live HTTP/HTTPS via libcurl. */
    CURL *curl = curl_easy_init();
    if (!curl) {
        return HW_SYNC_ERR_NET;
    }
    char url[512];
    if (query && query[0] != '\0') {
        snprintf(url, sizeof(url), "%s%s?%s", c->base_url, path, query);
    } else {
        snprintf(url, sizeof(url), "%s%s", c->base_url, path);
    }

    char h_chain[96];
    char h_dev[96];
    char h_auth[160];
    snprintf(h_chain, sizeof(h_chain), "X-HW-Sync-Chain: %s", chain_hex);
    snprintf(h_dev, sizeof(h_dev), "X-HW-Sync-Device: %s", dev_hex);
    snprintf(h_auth, sizeof(h_auth), "X-HW-Sync-Auth: %s", auth_hdr);

    struct curl_slist *hdrs = NULL;
    hdrs = curl_slist_append(hdrs, h_chain);
    hdrs = curl_slist_append(hdrs, h_dev);
    hdrs = curl_slist_append(hdrs, h_auth);
    hdrs = curl_slist_append(hdrs, "Content-Type: application/json");
    const char *cookie_tok = client_cookie_slot(c);
    char h_cookie[192];
    if (cookie_tok && cookie_tok[0] != '\0') {
        snprintf(h_cookie, sizeof(h_cookie), "Cookie: __Host-csg_device=%.127s", cookie_tok);
        hdrs = curl_slist_append(hdrs, h_cookie);
    }

    curl_buf rb = {resp_buf, 0u, resp_cap};
    curl_easy_setopt(curl, CURLOPT_URL, url);
    curl_easy_setopt(curl, CURLOPT_HTTPHEADER, hdrs);
    curl_easy_setopt(curl, CURLOPT_WRITEFUNCTION, curl_write_cb);
    curl_easy_setopt(curl, CURLOPT_WRITEDATA, &rb);
    curl_easy_setopt(curl, CURLOPT_TIMEOUT, 15L);
    if (strcmp(method, "POST") == 0) {
        curl_easy_setopt(curl, CURLOPT_POST, 1L);
        curl_easy_setopt(curl, CURLOPT_POSTFIELDS, (const char *)req_body);
        curl_easy_setopt(curl, CURLOPT_POSTFIELDSIZE, (long)req_len);
    }

    CURLcode cres = curl_easy_perform(curl);
    long code = 0;
    curl_easy_getinfo(curl, CURLINFO_RESPONSE_CODE, &code);
    curl_slist_free_all(hdrs);
    curl_easy_cleanup(curl);

    if (cres != CURLE_OK) {
        return HW_SYNC_ERR_NET;
    }
    *out_status = (int)code;
    *out_resp_len = rb.len;
    return HW_SYNC_OK;
}

/* ---- Minimal JSON helpers for push/pull ---- */

static bool json_get_u64(const char *s, const char *end, const char *key, uint64_t *out) {
    char pat[64];
    int plen = snprintf(pat, sizeof(pat), "\"%s\"", key);
    if (plen <= 0 || (size_t)plen >= sizeof(pat)) return false;
    const char *hit = strstr(s, pat);
    if (!hit || hit >= end) return false;
    const char *q = strchr(hit + plen, ':');
    if (!q || q >= end) return false;
    q++;
    while (q < end && (*q == ' ' || *q == '\t')) q++;
    if (q >= end || !isdigit((unsigned char)*q)) return false;
    *out = strtoull(q, NULL, 10);
    return true;
}

static bool json_get_str(const char *s, const char *end, const char *key, char *out, size_t cap) {
    char pat[64];
    int plen = snprintf(pat, sizeof(pat), "\"%s\"", key);
    if (plen <= 0 || (size_t)plen >= sizeof(pat)) return false;
    const char *hit = strstr(s, pat);
    if (!hit || hit >= end) return false;
    const char *q = strchr(hit + plen, ':');
    if (!q || q >= end) return false;
    q++;
    while (q < end && (*q == ' ' || *q == '\t')) q++;
    if (q >= end || *q != '"') return false;
    q++;
    size_t o = 0u;
    while (q < end && *q != '"') {
        if (o + 1u >= cap) return false;
        out[o++] = *q++;
    }
    if (q >= end || *q != '"') return false;
    out[o] = '\0';
    return true;
}

int hw_sync_push(
    hw_sync_client *c,
    const hw_sync_record *records,
    size_t count,
    hw_sync_cursor *out_cursor,
    uint64_t *out_conflict_version
) {
    if (!c || (!records && count > 0u)) {
        return HW_SYNC_ERR_ARG;
    }
    if (count == 0u) {
        if (out_cursor) *out_cursor = c->cursor;
        return HW_SYNC_OK;
    }

    static uint8_t req_buf[HW_SYNC_HTTP_BUF_CAP];
    static uint8_t resp_buf[8192];
    size_t off = (size_t)snprintf((char *)req_buf, sizeof(req_buf), "{\"records\":[");

    for (size_t i = 0; i < count; ++i) {
        uint8_t ct[2048];
        size_t ct_len = 0u;
        /* Seal bound to expected server version (base_version + 1). */
        int src = hw_sync_seal_record(
            c,
            records[i].entity_id,
            records[i].version + 1u,
            records[i].payload,
            records[i].payload_len,
            ct,
            sizeof(ct),
            &ct_len
        );
        if (src != HW_SYNC_OK) {
            return src;
        }
        char ct_b64[3072];
        size_t b64_len = hw_base64_encode(ct, ct_len, ct_b64, sizeof(ct_b64));
        if (b64_len == 0u) {
            return HW_SYNC_ERR_BUF;
        }
        int n = snprintf(
            (char *)req_buf + off,
            sizeof(req_buf) - off,
            "%s{\"entity_id\":\"%s\",\"version\":%llu,\"op\":%d,\"updated_ms\":%lld,\"ciphertext\":\"%s\"}",
            i > 0u ? "," : "",
            records[i].entity_id,
            (unsigned long long)records[i].version,
            (int)records[i].op,
            (long long)records[i].updated_ms,
            ct_b64
        );
        if (n < 0 || off + (size_t)n + 4u >= sizeof(req_buf)) {
            return HW_SYNC_ERR_BUF;
        }
        off += (size_t)n;
    }
    off += (size_t)snprintf((char *)req_buf + off, sizeof(req_buf) - off, "]}");

    int status = 0;
    size_t resp_len = 0u;
    int hrc = perform_http(c, "POST", "/v1/sync/push", "", req_buf, off, &status, resp_buf, sizeof(resp_buf) - 1u, &resp_len);
    if (hrc != HW_SYNC_OK) {
        return hrc;
    }
    resp_buf[resp_len] = '\0';

    if (status == 401) return HW_SYNC_ERR_AUTH;
    if (status == 403) return HW_SYNC_ERR_REVOKED;
    if (status == 409) {
        uint64_t cv = 0u;
        if (json_get_u64((const char *)resp_buf, (const char *)resp_buf + resp_len, "conflict_version", &cv) &&
            out_conflict_version) {
            *out_conflict_version = cv;
        }
        return HW_SYNC_ERR_CONFLICT;
    }
    if (status != 200) {
        return HW_SYNC_ERR_PROTOCOL;
    }

    uint64_t cur = c->cursor.seq;
    if (json_get_u64((const char *)resp_buf, (const char *)resp_buf + resp_len, "cursor", &cur)) {
        if (cur > c->cursor.seq) {
            c->cursor.seq = cur;
        }
    }
    if (out_cursor) {
        *out_cursor = c->cursor;
    }
    return HW_SYNC_OK;
}

int hw_sync_pull(
    hw_sync_client *c,
    hw_sync_record *out_records,
    size_t max_records,
    size_t *out_count,
    uint8_t *arena,
    size_t arena_cap,
    hw_sync_cursor *out_next_cursor,
    int *out_has_more
) {
    if (!c || !out_records || !out_count || !arena || arena_cap == 0u) {
        return HW_SYNC_ERR_ARG;
    }
    *out_count = 0u;
    if (out_has_more) *out_has_more = 0;

    char query[96];
    snprintf(query, sizeof(query), "cursor=%llu&limit=%zu",
             (unsigned long long)c->cursor.seq, max_records);

    static uint8_t resp_buf[HW_SYNC_HTTP_BUF_CAP];
    int status = 0;
    size_t resp_len = 0u;
    int hrc = perform_http(c, "GET", "/v1/sync/pull", query, NULL, 0u, &status, resp_buf, sizeof(resp_buf) - 1u, &resp_len);
    if (hrc != HW_SYNC_OK) {
        return hrc;
    }
    resp_buf[resp_len] = '\0';

    if (status == 401) return HW_SYNC_ERR_AUTH;
    if (status == 403) return HW_SYNC_ERR_REVOKED;
    if (status != 200) return HW_SYNC_ERR_PROTOCOL;

    const char *s = (const char *)resp_buf;
    const char *end_all = s + resp_len;
    const char *arr = strstr(s, "\"records\"");
    if (!arr) return HW_SYNC_ERR_PROTOCOL;
    const char *p = strchr(arr, '[');
    const char *arr_end = p ? strchr(p, ']') : NULL;
    if (!p || !arr_end) return HW_SYNC_ERR_PROTOCOL;

    size_t count = 0u;
    size_t arena_off = 0u;
    while (count < max_records && (p = strchr(p, '{')) != NULL && p < arr_end) {
        const char *obj_end = strchr(p, '}');
        if (!obj_end || obj_end > arr_end) break;

        hw_sync_record *rec = &out_records[count];
        memset(rec, 0, sizeof(*rec));
        uint64_t seq = 0u, ver = 0u, op_u = 1u, ums = 0u;
        char ct_b64[3072];
        if (!json_get_str(p, obj_end, "entity_id", rec->entity_id, sizeof(rec->entity_id)) ||
            !json_get_u64(p, obj_end, "seq", &seq) ||
            !json_get_u64(p, obj_end, "version", &ver) ||
            !json_get_u64(p, obj_end, "op", &op_u) ||
            !json_get_str(p, obj_end, "ciphertext", ct_b64, sizeof(ct_b64))) {
            return HW_SYNC_ERR_PROTOCOL;
        }
        (void)json_get_u64(p, obj_end, "updated_ms", &ums);

        uint8_t ct_raw[2048];
        size_t ct_len = 0u;
        if (!b64_decode(ct_b64, strlen(ct_b64), ct_raw, sizeof(ct_raw), &ct_len)) {
            return HW_SYNC_ERR_PROTOCOL;
        }
        size_t plain_len = 0u;
        int orc = hw_sync_open_record(
            c,
            rec->entity_id,
            ver,
            ct_raw,
            ct_len,
            arena + arena_off,
            arena_cap - arena_off,
            &plain_len
        );
        if (orc != HW_SYNC_OK) {
            return orc;
        }
        rec->seq = seq;
        rec->version = ver;
        rec->op = (hw_sync_op)op_u;
        rec->updated_ms = (int64_t)ums;
        rec->payload = arena + arena_off;
        rec->payload_len = plain_len;
        rec->payload_cap = arena_cap - arena_off;
        arena_off += plain_len;
        count++;
        p = obj_end + 1;
    }

    uint64_t next_cur = c->cursor.seq;
    (void)json_get_u64(arr_end, end_all, "next_cursor", &next_cur);
    if (next_cur > c->cursor.seq) {
        c->cursor.seq = next_cur;
    }
    if (out_next_cursor) {
        *out_next_cursor = c->cursor;
    }
    if (out_has_more) {
        *out_has_more = strstr(arr_end, "\"has_more\":true") != NULL ? 1 : 0;
    }
    *out_count = count;
    return HW_SYNC_OK;
}

int hw_sync_revoke_device(hw_sync_client *c, const uint8_t target_device_id[HW_SYNC_DEVICE_ID_LEN]) {
    if (!c || !target_device_id) {
        return HW_SYNC_ERR_ARG;
    }
    char target_hex[65];
    to_hex(target_device_id, HW_SYNC_DEVICE_ID_LEN, target_hex);
    char body[128];
    int blen = snprintf(body, sizeof(body), "{\"device_id\":\"%s\"}", target_hex);
    if (blen <= 0 || (size_t)blen >= sizeof(body)) {
        return HW_SYNC_ERR_BUF;
    }
    uint8_t resp[256];
    size_t rlen = 0u;
    int status = 0;
    int rc = perform_http(c, "POST", "/v1/sync/revoke", "", (const uint8_t *)body, (size_t)blen, &status, resp, sizeof(resp) - 1u, &rlen);
    if (rc != HW_SYNC_OK) return rc;
    if (status == 401) return HW_SYNC_ERR_AUTH;
    if (status == 403) return HW_SYNC_ERR_REVOKED;
    return status == 200 ? HW_SYNC_OK : HW_SYNC_ERR_PROTOCOL;
}
