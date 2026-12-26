#define _POSIX_C_SOURCE 200809L

#include "infra/csg_device_trust.h"

#include <errno.h>
#include <fcntl.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#include <unistd.h>
#if defined(__linux__)
#include <sys/random.h>
#endif

static bool os_csprng_bytes(uint8_t *buf, size_t len) {
    if (!buf || len == 0u) return false;
    size_t got = 0u;
#if defined(__linux__)
    while (got < len) {
        ssize_t n = getrandom(buf + got, len - got, 0);
        if (n < 0) {
            if (errno == EINTR) continue;
            break;
        }
        got += (size_t)n;
    }
    if (got == len) return true;
#endif
    int fd = open("/dev/urandom", O_RDONLY);
    if (fd < 0) return false;
    while (got < len) {
        ssize_t n = read(fd, buf + got, len - got);
        if (n < 0) {
            if (errno == EINTR) continue;
            close(fd);
            return false;
        }
        if (n == 0) {
            close(fd);
            return false;
        }
        got += (size_t)n;
    }
    close(fd);
    return true;
}

static void tcopy(char *dst, size_t cap, const char *src) {
    if (!dst || cap == 0) return;
    if (!src) {
        dst[0] = '\0';
        return;
    }
    size_t n = strlen(src);
    if (n >= cap) n = cap - 1u;
    memcpy(dst, src, n);
    dst[n] = '\0';
}

/* Deterministic 256-bit keyed mixing (4x64 FNV/splitmix lanes) for token-hash storage */
static void hash_token_hex(const char *device_id,
                           const char *raw_token,
                           char out_hex[CSG_TRUST_TOKEN_HASH_LEN]) {
    uint64_t h[4] = {
        0x243f6a8885a308d3ULL,
        0x13198a2e03707344ULL,
        0xa4093822299f31d0ULL,
        0x082efa98ec4e6c89ULL
    };
    const char *inputs[2] = { device_id ? device_id : "", raw_token ? raw_token : "" };
    for (int k = 0; k < 2; ++k) {
        for (const unsigned char *p = (const unsigned char *)inputs[k]; *p; ++p) {
            for (int lane = 0; lane < 4; ++lane) {
                h[lane] ^= (uint64_t)(*p) + (uint64_t)(lane * 31 + k * 17);
                h[lane] *= 0x100000001b3ULL;
                h[lane] ^= (h[lane] >> 31);
            }
        }
        for (int lane = 0; lane < 4; ++lane) {
            h[lane] ^= 0xffULL;
            h[lane] *= 0x9e3779b97f4a7c15ULL;
        }
    }
    snprintf(out_hex, CSG_TRUST_TOKEN_HASH_LEN,
             "%016llx%016llx%016llx%016llx",
             (unsigned long long)h[0], (unsigned long long)h[1],
             (unsigned long long)h[2], (unsigned long long)h[3]);
}

static bool ct_equal(const char *a, const char *b) {
    if (!a || !b) return false;
    size_t la = strlen(a);
    size_t lb = strlen(b);
    if (la == 0 || la != lb) return false;
    unsigned char diff = 0;
    for (size_t i = 0; i < la; ++i) {
        diff |= (unsigned char)(a[i] ^ b[i]);
    }
    return diff == 0;
}

static void record_audit(csg_device_trust_store_t *store,
                         uint64_t now_sec,
                         const char *device_id,
                         const char *action,
                         const char *detail) {
    if (!store) return;
    size_t idx = store->audit_count < CSG_TRUST_MAX_AUDIT
                     ? store->audit_count++
                     : (CSG_TRUST_MAX_AUDIT - 1u);
    if (store->audit_count == CSG_TRUST_MAX_AUDIT && idx == CSG_TRUST_MAX_AUDIT - 1u) {
        memmove(&store->audit[0], &store->audit[1],
                (CSG_TRUST_MAX_AUDIT - 1u) * sizeof(store->audit[0]));
    }
    store->audit[idx].timestamp = now_sec;
    tcopy(store->audit[idx].device_id, sizeof(store->audit[idx].device_id), device_id);
    tcopy(store->audit[idx].action, sizeof(store->audit[idx].action), action);
    tcopy(store->audit[idx].detail, sizeof(store->audit[idx].detail), detail);
}

void csg_trust_store_init(csg_device_trust_store_t *store,
                          const char *host,
                          const char *mcp_endpoint,
                          const char *sandbox_path) {
    if (!store) return;
    memset(store, 0, sizeof(*store));
    tcopy(store->host, sizeof(store->host),
          (host && host[0]) ? host : "cantseegravity.int.eli.gift");
    tcopy(store->mcp_endpoint, sizeof(store->mcp_endpoint),
          (mcp_endpoint && mcp_endpoint[0]) ? mcp_endpoint : "https://holywisp-mcp.int.eli.gift/");
    tcopy(store->sandbox_path, sizeof(store->sandbox_path),
          (sandbox_path && sandbox_path[0]) ? sandbox_path : "/sandbox/");
    store->challenge_nonce = 1ULL;
}

static csg_trusted_device_t *find_mut(csg_device_trust_store_t *store, const char *device_id) {
    if (!store || !device_id || !device_id[0]) return NULL;
    for (size_t i = 0; i < store->device_count; ++i) {
        if (strcmp(store->devices[i].device_id, device_id) == 0) {
            return &store->devices[i];
        }
    }
    return NULL;
}

const csg_trusted_device_t *csg_trust_find(const csg_device_trust_store_t *store,
                                           const char *device_id) {
    if (!store || !device_id || !device_id[0]) return NULL;
    for (size_t i = 0; i < store->device_count; ++i) {
        if (strcmp(store->devices[i].device_id, device_id) == 0) {
            return &store->devices[i];
        }
    }
    return NULL;
}

int csg_trust_enroll_device(csg_device_trust_store_t *store,
                            const char *device_id,
                            const char *label,
                            const char *pubkey_hex,
                            uint64_t now_sec) {
    if (!store || !device_id || !device_id[0] || !pubkey_hex || strlen(pubkey_hex) < 16u) {
        return -1;
    }
    if (find_mut(store, device_id) != NULL) return -1;
    if (store->device_count >= CSG_TRUST_MAX_DEVICES) return -1;
    size_t idx = store->device_count++;
    csg_trusted_device_t *d = &store->devices[idx];
    memset(d, 0, sizeof(*d));
    tcopy(d->device_id, sizeof(d->device_id), device_id);
    tcopy(d->label, sizeof(d->label), (label && label[0]) ? label : device_id);
    tcopy(d->pubkey_hex, sizeof(d->pubkey_hex), pubkey_hex);
    tcopy(d->remote_host, sizeof(d->remote_host), store->host);
    d->state = CSG_DEVICE_STATE_PENDING;
    d->created_at = now_sec;
    record_audit(store, now_sec, device_id, "enroll", d->label);
    return (int)idx;
}

bool csg_trust_approve_device(csg_device_trust_store_t *store,
                              const char *device_id,
                              uint64_t now_sec,
                              uint64_t ttl_sec,
                              char *out_cookie_token,
                              size_t out_token_cap) {
    if (!store || !device_id || !out_cookie_token || out_token_cap < 48u) return false;
    csg_trusted_device_t *d = find_mut(store, device_id);
    if (!d || d->state == CSG_DEVICE_STATE_REVOKED) return false;

    uint64_t ttl = ttl_sec > 0 ? ttl_sec : CSG_TRUST_DEFAULT_TTL_SEC;
    store->challenge_nonce++;

    /* Generate 32 bytes (256 bits) of OS CSPRNG entropy; fail closed if RNG unavailable. */
    uint8_t rnd[32];
    if (!os_csprng_bytes(rnd, sizeof(rnd))) {
        return false;
    }
    static const char k_hex[] = "0123456789abcdef";
    char raw_tok[CSG_TRUST_TOKEN_HASH_LEN];
    for (size_t i = 0; i < sizeof(rnd); ++i) {
        raw_tok[i * 2u] = k_hex[(rnd[i] >> 4u) & 0x0fu];
        raw_tok[i * 2u + 1u] = k_hex[rnd[i] & 0x0fu];
    }
    raw_tok[64] = '\0';
    memset(rnd, 0, sizeof(rnd));
    snprintf(out_cookie_token, out_token_cap, "csgdt_%s", raw_tok);
    memset(raw_tok, 0, sizeof(raw_tok));

    /* Store ONLY the salted hash, never the raw bearer/cookie token */
    hash_token_hex(d->device_id, out_cookie_token, d->token_hash);
    d->state = CSG_DEVICE_STATE_TRUSTED;
    d->trusted_at = now_sec;
    d->expires_at = now_sec + ttl;
    d->last_seen_at = now_sec;
    record_audit(store, now_sec, device_id, "approve", "device_trusted");
    return true;
}

bool csg_trust_revoke_device(csg_device_trust_store_t *store,
                             const char *device_id,
                             const char *reason,
                             uint64_t now_sec) {
    if (!store || !device_id) return false;
    csg_trusted_device_t *d = find_mut(store, device_id);
    if (!d) return false;
    d->state = CSG_DEVICE_STATE_REVOKED;
    d->revoked_at = now_sec;
    d->expires_at = 0;
    memset(d->token_hash, 0, sizeof(d->token_hash));
    tcopy(d->revoke_reason, sizeof(d->revoke_reason),
          (reason && reason[0]) ? reason : "manual_revocation");
    record_audit(store, now_sec, device_id, "revoke", d->revoke_reason);
    return true;
}

bool csg_trust_verify_request(csg_device_trust_store_t *store,
                              const char *device_id,
                              const char *cookie_token,
                              uint64_t now_sec) {
    if (!store || !device_id || !cookie_token || !cookie_token[0]) return false;
    csg_trusted_device_t *d = find_mut(store, device_id);
    if (!d) return false;
    if (d->state != CSG_DEVICE_STATE_TRUSTED) return false;
    if (d->expires_at != 0 && now_sec > d->expires_at) return false;
    char candidate_hash[CSG_TRUST_TOKEN_HASH_LEN];
    hash_token_hex(d->device_id, cookie_token, candidate_hash);
    if (!ct_equal(candidate_hash, d->token_hash)) return false;
    d->last_seen_at = now_sec;
    return true;
}

int csg_trust_format_set_cookie(const char *cookie_token,
                                uint64_t max_age_sec,
                                char *out_header,
                                size_t out_cap) {
    if (!cookie_token || !cookie_token[0] || !out_header || out_cap < 128u) return -1;
    int n = snprintf(out_header, out_cap,
                     "Set-Cookie: __Host-csg_device=%s; Path=/; Max-Age=%llu; "
                     "HttpOnly; Secure; SameSite=Strict",
                     cookie_token, (unsigned long long)max_age_sec);
    if (n < 0 || (size_t)n >= out_cap) return -1;
    return n;
}

size_t csg_trust_count_by_state(const csg_device_trust_store_t *store,
                                csg_device_trust_state_t state) {
    if (!store) return 0;
    size_t c = 0;
    for (size_t i = 0; i < store->device_count; ++i) {
        if (store->devices[i].state == state) c++;
    }
    return c;
}

bool csg_trust_save_file(const csg_device_trust_store_t *store, const char *path) {
    if (!store || !path || !path[0]) return false;
    FILE *fp = fopen(path, "w");
    if (!fp) return false;
    fprintf(fp, "{\"host\":\"%s\",\"mcp\":\"%s\",\"sandbox\":\"%s\",\"devices\":[\n",
            store->host, store->mcp_endpoint, store->sandbox_path);
    for (size_t i = 0; i < store->device_count; ++i) {
        const csg_trusted_device_t *d = &store->devices[i];
        fprintf(fp,
                "  {\"id\":\"%s\",\"label\":\"%s\",\"pubkey\":\"%s\","
                "\"token_hash\":\"%s\",\"state\":%d,\"created\":%llu,"
                "\"trusted\":%llu,\"expires\":%llu,\"revoked\":%llu}%s\n",
                d->device_id, d->label, d->pubkey_hex, d->token_hash,
                (int)d->state,
                (unsigned long long)d->created_at,
                (unsigned long long)d->trusted_at,
                (unsigned long long)d->expires_at,
                (unsigned long long)d->revoked_at,
                (i + 1u < store->device_count) ? "," : "");
    }
    fprintf(fp, "]}\n");
    fclose(fp);
    (void)chmod(path, 0600);
    return true;
}

static bool extract_json_str(const char *line, const char *key, char *out, size_t cap) {
    char pat[64];
    snprintf(pat, sizeof(pat), "\"%s\":\"", key);
    const char *p = strstr(line, pat);
    if (!p) return false;
    p += strlen(pat);
    const char *end = strchr(p, '"');
    if (!end) return false;
    size_t n = (size_t)(end - p);
    if (n >= cap) n = cap - 1u;
    memcpy(out, p, n);
    out[n] = '\0';
    return true;
}

static bool extract_json_u64(const char *line, const char *key, uint64_t *out) {
    char pat[64];
    snprintf(pat, sizeof(pat), "\"%s\":", key);
    const char *p = strstr(line, pat);
    if (!p) return false;
    p += strlen(pat);
    *out = (uint64_t)strtoull(p, NULL, 10);
    return true;
}

bool csg_trust_load_file(csg_device_trust_store_t *store, const char *path) {
    if (!store || !path || !path[0]) return false;
    FILE *fp = fopen(path, "r");
    if (!fp) return false;
    store->device_count = 0;
    char line[512];
    while (fgets(line, (int)sizeof(line), fp)) {
        if (!strstr(line, "\"token_hash\":")) continue;
        if (store->device_count >= CSG_TRUST_MAX_DEVICES) break;
        csg_trusted_device_t *d = &store->devices[store->device_count];
        memset(d, 0, sizeof(*d));
        uint64_t st = 0;
        if (!extract_json_str(line, "id", d->device_id, sizeof(d->device_id))) continue;
        extract_json_str(line, "label", d->label, sizeof(d->label));
        extract_json_str(line, "pubkey", d->pubkey_hex, sizeof(d->pubkey_hex));
        extract_json_str(line, "token_hash", d->token_hash, sizeof(d->token_hash));
        extract_json_u64(line, "state", &st);
        d->state = (csg_device_trust_state_t)st;
        extract_json_u64(line, "created", &d->created_at);
        extract_json_u64(line, "trusted", &d->trusted_at);
        extract_json_u64(line, "expires", &d->expires_at);
        extract_json_u64(line, "revoked", &d->revoked_at);
        tcopy(d->remote_host, sizeof(d->remote_host), store->host);
        store->device_count++;
    }
    fclose(fp);
    return true;
}
