#if defined(__APPLE__) && !defined(_DARWIN_C_SOURCE)
#define _DARWIN_C_SOURCE 1
#endif
#define _POSIX_C_SOURCE 200809L

#include "darkmatter_daemon.h"
#include "darkmatter_ipc.h"
#ifdef CSG_HAVE_ASM
#include "asm/csg_asm.h"
#endif

#include <arpa/inet.h>
#include <ctype.h>
#include <errno.h>
#include <fcntl.h>
#include <netdb.h>
#include <netinet/in.h>
#include <poll.h>
#include <signal.h>
#include <stdarg.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <sys/types.h>
#include <sys/wait.h>
#include <unistd.h>

/* First 256 BIP39 English words, matching web/astro/ssr_server.mjs */
static const char *const DM_SYNC_WORDS[256] = {
    "able", "about", "above", "absent", "absorb", "abstract", "absurd", "abuse",
    "access", "accident", "account", "accuse", "achieve", "acid", "acoustic", "acquire",
    "across", "act", "action", "actor", "actress", "actual", "adapt", "add",
    "addict", "address", "adjust", "admit", "adult", "advance", "advice", "aerobic",
    "affair", "afford", "afraid", "again", "age", "agent", "agree", "ahead",
    "aim", "air", "airport", "aisle", "alarm", "album", "alcohol", "alert",
    "alien", "all", "alley", "allow", "almost", "alone", "alpha", "already",
    "also", "alter", "always", "amateur", "amazing", "among", "amount", "amused",
    "analyst", "anchor", "ancient", "anger", "angle", "angry", "animal", "ankle",
    "announce", "annual", "another", "answer", "antenna", "antique", "anxiety", "any",
    "apart", "apology", "appear", "apple", "approve", "april", "arch", "arctic",
    "area", "arena", "argue", "arm", "armed", "armor", "army", "around",
    "arrange", "arrest", "arrive", "arrow", "art", "artefact", "artist", "artwork",
    "ask", "aspect", "assault", "asset", "assist", "assume", "asthma", "athlete",
    "atom", "attack", "attend", "attitude", "attract", "auction", "audit", "august",
    "aunt", "author", "auto", "autumn", "average", "avocado", "avoid", "awake",
    "aware", "away", "awesome", "awful", "awkward", "axis", "baby", "bachelor",
    "bacon", "badge", "bag", "balance", "balcony", "ball", "bamboo", "banana",
    "banner", "bar", "barely", "bargain", "barrel", "base", "basic", "basket",
    "battle", "beach", "bean", "beauty", "because", "become", "beef", "before",
    "begin", "behave", "behind", "believe", "below", "belt", "bench", "benefit",
    "best", "betray", "better", "between", "beyond", "bicycle", "bid", "bike",
    "bind", "biology", "bird", "birth", "bitter", "black", "blade", "blame",
    "blanket", "blast", "bleak", "bless", "blind", "blood", "blossom", "blouse",
    "blue", "blur", "blush", "board", "boat", "body", "boil", "bomb",
    "bone", "bonus", "book", "boost", "border", "boring", "borrow", "boss",
    "bottom", "bounce", "box", "boy", "bracket", "brain", "brand", "brass",
    "brave", "bread", "breeze", "brick", "bridge", "brief", "bright", "bring",
    "brisk", "broccoli", "broken", "bronze", "broom", "brother", "brown", "brush",
    "bubble", "buddy", "budget", "buffalo", "build", "bulb", "bulk", "bullet",
    "bundle", "bunker", "burden", "burger", "burst", "bus", "business", "busy",
    "butter", "buyer", "buzz", "cabbage", "cabin", "cable", "cactus", "cage"
};

/* --- Constant-time & memory-wiping helpers --- */

void dm_secure_zero(void *ptr, size_t n) {
    volatile uint8_t *p = (volatile uint8_t *)ptr;
    while (n-- > 0u) {
        *p++ = 0u;
    }
}

int dm_consttime_eq(const void *a, const void *b, size_t n) {
#ifdef CSG_HAVE_ASM
    if (n == 0u) return 1;
    return csg_asm_ct_eq((const uint8_t *)a, (const uint8_t *)b, n) ? 1 : 0;
#else
    volatile const uint8_t *pa = (volatile const uint8_t *)a;
    volatile const uint8_t *pb = (volatile const uint8_t *)b;
    uint8_t diff = 0u;
    size_t i;
    for (i = 0u; i < n; i++) {
        diff |= (uint8_t)(pa[i] ^ pb[i]);
    }
    return diff == 0u ? 1 : 0;
#endif
}

/* --- Compact FIPS 180-4 SHA-256 + RFC 2104 HMAC-SHA256 --- */

#ifndef CSG_HAVE_ASM
static const uint32_t dm_sha256_k[64] = {
    0x428a2f98u, 0x71374491u, 0xb5c0fbcfu, 0xe9b5dba5u,
    0x3956c25bu, 0x59f111f1u, 0x923f82a4u, 0xab1c5ed5u,
    0xd807aa98u, 0x12835b01u, 0x243185beu, 0x550c7dc3u,
    0x72be5d74u, 0x80deb1feu, 0x9bdc06a7u, 0xc19bf174u,
    0xe49b69c1u, 0xefbe4786u, 0x0fc19dc6u, 0x240ca1ccu,
    0x2de92c6fu, 0x4a7484aau, 0x5cb0a9dcu, 0x76f988dau,
    0x983e5152u, 0xa831c66du, 0xb00327c8u, 0xbf597fc7u,
    0xc6e00bf3u, 0xd5a79147u, 0x06ca6351u, 0x14292967u,
    0x27b70a85u, 0x2e1b2138u, 0x4d2c6dfcu, 0x53380d13u,
    0x650a7354u, 0x766a0abbu, 0x81c2c92eu, 0x92722c85u,
    0xa2bfe8a1u, 0xa81a664bu, 0xc24b8b70u, 0xc76c51a3u,
    0xd192e819u, 0xd6990624u, 0xf40e3585u, 0x106aa070u,
    0x19a4c116u, 0x1e376c08u, 0x2748774cu, 0x34b0bcb5u,
    0x391c0cb3u, 0x4ed8aa4au, 0x5b9cca4fu, 0x682e6ff3u,
    0x748f82eeu, 0x78a5636fu, 0x84c87814u, 0x8cc70208u,
    0x90befffau, 0xa4506cebu, 0xbef9a3f7u, 0xc67178f2u
};
#endif

typedef struct dm_sha256_ctx {
    uint32_t h[8];
    uint64_t total_len;
    uint8_t buf[64];
    size_t buf_len;
} dm_sha256_ctx_t;

#ifndef CSG_HAVE_ASM
static uint32_t dm_rotr32(uint32_t x, uint32_t n) {
    return (x >> n) | (x << (32u - n));
}
#endif

static void dm_sha256_compress(uint32_t h[8], const uint8_t blk[64]) {
#ifdef CSG_HAVE_ASM
    csg_asm_sha256_block(h, blk, 1u);
#else
    uint32_t w[64];
    uint32_t a, b, c, d, e, f, g, hh;
    size_t i;

    for (i = 0u; i < 16u; i++) {
        w[i] = ((uint32_t)blk[i * 4u] << 24) |
               ((uint32_t)blk[i * 4u + 1u] << 16) |
               ((uint32_t)blk[i * 4u + 2u] << 8) |
               ((uint32_t)blk[i * 4u + 3u]);
    }
    for (i = 16u; i < 64u; i++) {
        uint32_t s0 = dm_rotr32(w[i - 15u], 7u) ^ dm_rotr32(w[i - 15u], 18u) ^ (w[i - 15u] >> 3u);
        uint32_t s1 = dm_rotr32(w[i - 2u], 17u) ^ dm_rotr32(w[i - 2u], 19u) ^ (w[i - 2u] >> 10u);
        w[i] = w[i - 16u] + s0 + w[i - 7u] + s1;
    }

    a = h[0]; b = h[1]; c = h[2]; d = h[3];
    e = h[4]; f = h[5]; g = h[6]; hh = h[7];

    for (i = 0u; i < 64u; i++) {
        uint32_t S1 = dm_rotr32(e, 6u) ^ dm_rotr32(e, 11u) ^ dm_rotr32(e, 25u);
        uint32_t ch = (e & f) ^ ((~e) & g);
        uint32_t t1 = hh + S1 + ch + dm_sha256_k[i] + w[i];
        uint32_t S0 = dm_rotr32(a, 2u) ^ dm_rotr32(a, 13u) ^ dm_rotr32(a, 22u);
        uint32_t maj = (a & b) ^ (a & c) ^ (b & c);
        uint32_t t2 = S0 + maj;

        hh = g; g = f; f = e; e = d + t1;
        d = c; c = b; b = a; a = t1 + t2;
    }

    h[0] += a; h[1] += b; h[2] += c; h[3] += d;
    h[4] += e; h[5] += f; h[6] += g; h[7] += hh;
#endif
}

static void dm_sha256_init(dm_sha256_ctx_t *ctx) {
    ctx->h[0] = 0x6a09e667u; ctx->h[1] = 0xbb67ae85u;
    ctx->h[2] = 0x3c6ef372u; ctx->h[3] = 0xa54ff53au;
    ctx->h[4] = 0x510e527fu; ctx->h[5] = 0x9b05688cu;
    ctx->h[6] = 0x1f83d9abu; ctx->h[7] = 0x5be0cd19u;
    ctx->total_len = 0u;
    ctx->buf_len = 0u;
}

static void dm_sha256_update(dm_sha256_ctx_t *ctx, const uint8_t *data, size_t len) {
    ctx->total_len += (uint64_t)len;
#ifdef CSG_HAVE_ASM
    if (ctx->buf_len > 0u && len > 0u) {
        size_t take = 64u - ctx->buf_len;
        if (take > len) take = len;
        memcpy(ctx->buf + ctx->buf_len, data, take);
        ctx->buf_len += take;
        data += take;
        len -= take;
        if (ctx->buf_len == 64u) {
            csg_asm_sha256_block(ctx->h, ctx->buf, 1u);
            ctx->buf_len = 0u;
        }
    }
    if (len >= 64u) {
        size_t nblocks = len / 64u;
        csg_asm_sha256_block(ctx->h, data, nblocks);
        size_t consumed = nblocks * 64u;
        data += consumed;
        len -= consumed;
    }
    if (len > 0u) {
        memcpy(ctx->buf + ctx->buf_len, data, len);
        ctx->buf_len += len;
    }
#else
    while (len > 0u) {
        size_t take = 64u - ctx->buf_len;
        if (take > len) take = len;
        memcpy(ctx->buf + ctx->buf_len, data, take);
        ctx->buf_len += take;
        data += take;
        len -= take;
        if (ctx->buf_len == 64u) {
            dm_sha256_compress(ctx->h, ctx->buf);
            ctx->buf_len = 0u;
        }
    }
#endif
}

static void dm_sha256_final(dm_sha256_ctx_t *ctx, uint8_t out[DM_SHA256_LEN]) {
    uint64_t bits = ctx->total_len * 8u;
    size_t i;
    ctx->buf[ctx->buf_len++] = 0x80u;
    if (ctx->buf_len > 56u) {
        while (ctx->buf_len < 64u) ctx->buf[ctx->buf_len++] = 0u;
        dm_sha256_compress(ctx->h, ctx->buf);
        ctx->buf_len = 0u;
    }
    while (ctx->buf_len < 56u) ctx->buf[ctx->buf_len++] = 0u;
    for (i = 0u; i < 8u; i++) {
        ctx->buf[56u + i] = (uint8_t)(bits >> (56u - i * 8u));
    }
    dm_sha256_compress(ctx->h, ctx->buf);
    for (i = 0u; i < 8u; i++) {
        out[i * 4u]      = (uint8_t)(ctx->h[i] >> 24);
        out[i * 4u + 1u] = (uint8_t)(ctx->h[i] >> 16);
        out[i * 4u + 2u] = (uint8_t)(ctx->h[i] >> 8);
        out[i * 4u + 3u] = (uint8_t)(ctx->h[i]);
    }
    dm_secure_zero(ctx, sizeof(*ctx));
}

void dm_sha256(const uint8_t *data, size_t len, uint8_t out[DM_SHA256_LEN]) {
    dm_sha256_ctx_t ctx;
    dm_sha256_init(&ctx);
    if (len > 0u) dm_sha256_update(&ctx, data, len);
    dm_sha256_final(&ctx, out);
}

void dm_hmac_sha256(const uint8_t *key, size_t key_len,
                    const uint8_t *data, size_t data_len,
                    uint8_t out[DM_SHA256_LEN]) {
    uint8_t k_pad[64];
    uint8_t ipad[64];
    uint8_t opad[64];
    uint8_t inner[DM_SHA256_LEN];
    dm_sha256_ctx_t ctx;
    size_t i;

    memset(k_pad, 0, sizeof(k_pad));
    if (key_len > 64u) {
        dm_sha256(key, key_len, k_pad);
    } else if (key_len > 0u) {
        memcpy(k_pad, key, key_len);
    }
    for (i = 0u; i < 64u; i++) {
        ipad[i] = (uint8_t)(k_pad[i] ^ 0x36u);
        opad[i] = (uint8_t)(k_pad[i] ^ 0x5cu);
    }
    dm_sha256_init(&ctx);
    dm_sha256_update(&ctx, ipad, 64u);
    if (data_len > 0u) dm_sha256_update(&ctx, data, data_len);
    dm_sha256_final(&ctx, inner);

    dm_sha256_init(&ctx);
    dm_sha256_update(&ctx, opad, 64u);
    dm_sha256_update(&ctx, inner, DM_SHA256_LEN);
    dm_sha256_final(&ctx, out);

    dm_secure_zero(k_pad, sizeof(k_pad));
    dm_secure_zero(ipad, sizeof(ipad));
    dm_secure_zero(opad, sizeof(opad));
    dm_secure_zero(inner, sizeof(inner));
}

int dm_csprng_bytes(uint8_t *out, size_t len) {
    int fd;
    size_t off = 0u;
    if (!out || len == 0u) return -1;
    fd = open("/dev/urandom", O_RDONLY);
    if (fd < 0) return -1;
    while (off < len) {
        ssize_t n = read(fd, out + off, len - off);
        if (n < 0) {
            if (errno == EINTR) continue;
            close(fd);
            dm_secure_zero(out, len);
            return -1;
        }
        if (n == 0) {
            close(fd);
            dm_secure_zero(out, len);
            return -1;
        }
        off += (size_t)n;
    }
    close(fd);
    return 0;
}

void dm_hex_encode(const uint8_t *in, size_t len, char *out) {
#ifdef CSG_HAVE_ASM
    csg_asm_hex_encode(out, in, len);
#else
    static const char hex[] = "0123456789abcdef";
    size_t i;
    for (i = 0u; i < len; i++) {
        out[i * 2u] = hex[(in[i] >> 4) & 0x0fu];
        out[i * 2u + 1u] = hex[in[i] & 0x0fu];
    }
#endif
    out[len * 2u] = '\0';
}

static int dm_hex_val(char c) {
    if (c >= '0' && c <= '9') return c - '0';
    if (c >= 'a' && c <= 'f') return c - 'a' + 10;
    if (c >= 'A' && c <= 'F') return c - 'A' + 10;
    return -1;
}

static int dm_hex_decode(const char *hex, uint8_t *out, size_t out_len) {
#ifdef CSG_HAVE_ASM
    return csg_asm_hex_decode(out, hex, out_len * 2u) ? 0 : -1;
#else
    size_t i;
    for (i = 0u; i < out_len; i++) {
        int hi = dm_hex_val(hex[i * 2u]);
        int lo = dm_hex_val(hex[i * 2u + 1u]);
        if (hi < 0 || lo < 0) return -1;
        out[i] = (uint8_t)((hi << 4) | lo);
    }
    return 0;
#endif
}

static int dm_is_lower_hex_str(const char *s, size_t exact_len) {
    size_t i;
    for (i = 0u; i < exact_len; i++) {
        char c = s[i];
        if (!((c >= '0' && c <= '9') || (c >= 'a' && c <= 'f'))) return 0;
    }
    return s[exact_len] == '\0';
}

/* --- Portable string & formatting helpers --- */

static int dm_tolower_ascii(int c) {
    if (c >= 'A' && c <= 'Z') return c + ('a' - 'A');
    return c;
}

static void dm_ascii_lower_buf(char *dst, const char *src, size_t len) {
#ifdef CSG_HAVE_ASM
    csg_asm_ascii_lower((uint8_t *)dst, (const uint8_t *)src, len);
#else
    size_t i;
    for (i = 0u; i < len; i++) {
        dst[i] = (char)dm_tolower_ascii((unsigned char)src[i]);
    }
#endif
}

static int dm_has_crlf(const char *p, size_t len) {
#ifdef CSG_HAVE_ASM
    return csg_asm_memchr2((const uint8_t *)p, len, (uint8_t)'\r', (uint8_t)'\n') != SIZE_MAX;
#else
    return memchr(p, '\n', len) != NULL || memchr(p, '\r', len) != NULL;
#endif
}

static int dm_strcasecmp(const char *a, const char *b) {
    while (*a && *b) {
        int ca = dm_tolower_ascii((unsigned char)*a);
        int cb = dm_tolower_ascii((unsigned char)*b);
        if (ca != cb) return ca - cb;
        a++;
        b++;
    }
    return dm_tolower_ascii((unsigned char)*a) - dm_tolower_ascii((unsigned char)*b);
}

static int dm_strncasecmp(const char *a, const char *b, size_t n) {
    size_t i;
    for (i = 0u; i < n; i++) {
        int ca = dm_tolower_ascii((unsigned char)a[i]);
        int cb = dm_tolower_ascii((unsigned char)b[i]);
        if (ca != cb) return ca - cb;
        if (ca == 0) return 0;
    }
    return 0;
}

static void dm_copy_str(char *dst, size_t cap, const char *src) {
    size_t len;
    if (!dst || cap == 0u) return;
    if (!src) {
        dst[0] = '\0';
        return;
    }
    len = strlen(src);
    if (len >= cap) len = cap - 1u;
    memcpy(dst, src, len);
    dst[len] = '\0';
}

static int dm_buf_append(char *dst, size_t cap, size_t *pos, const char *fmt, ...) {
    va_list ap;
    int n;
    if (!dst || !pos || *pos >= cap) return -1;
    va_start(ap, fmt);
    n = vsnprintf(dst + *pos, cap - *pos, fmt, ap);
    va_end(ap);
    if (n < 0 || (size_t)n >= cap - *pos) return -1;
    *pos += (size_t)n;
    return 0;
}

static void dm_json_escape(const char *src, char *dst, size_t cap) {
    size_t j = 0u;
    const unsigned char *p = (const unsigned char *)(src ? src : "");
    if (cap == 0u) return;
    while (*p && j + 7u < cap) {
        unsigned char c = *p++;
        if (c == '"' || c == '\\') {
            dst[j++] = '\\';
            dst[j++] = (char)c;
        } else if (c == '\b') {
            dst[j++] = '\\'; dst[j++] = 'b';
        } else if (c == '\f') {
            dst[j++] = '\\'; dst[j++] = 'f';
        } else if (c == '\n') {
            dst[j++] = '\\'; dst[j++] = 'n';
        } else if (c == '\r') {
            dst[j++] = '\\'; dst[j++] = 'r';
        } else if (c == '\t') {
            dst[j++] = '\\'; dst[j++] = 't';
        } else if (c < 0x20u || c == 0x7fu) {
            static const char hex[] = "0123456789abcdef";
            dst[j++] = '\\'; dst[j++] = 'u'; dst[j++] = '0'; dst[j++] = '0';
            dst[j++] = hex[(c >> 4) & 0x0fu];
            dst[j++] = hex[c & 0x0fu];
        } else {
            dst[j++] = (char)c;
        }
    }
    dst[j] = '\0';
}

static int64_t dm_now_sec(void) {
    return (int64_t)time(NULL);
}

static int dm_is_safe_id(const char *s, size_t min_len, size_t max_len) {
    size_t len = 0u;
    if (!s) return 0;
    while (s[len]) {
        unsigned char c = (unsigned char)s[len];
        if (!((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') ||
              (c >= '0' && c <= '9') || c == '.' || c == '_' || c == '-')) {
            return 0;
        }
        len++;
        if (len > max_len) return 0;
    }
    return len >= min_len;
}

static int dm_parse_port_strict(const char *s, int allow_zero, uint16_t *out) {
    unsigned long val = 0ul;
    size_t i = 0u;
    if (!s || !s[0]) return -1;
    while (s[i]) {
        if (s[i] < '0' || s[i] > '9') return -1;
        val = val * 10ul + (unsigned long)(s[i] - '0');
        if (val > 65535ul) return -1;
        i++;
    }
    if (!allow_zero && val == 0ul) return -1;
    *out = (uint16_t)val;
    return 0;
}

static int dm_set_nonblock_cloexec(int fd) {
    int flags = fcntl(fd, F_GETFL, 0);
    if (flags < 0) return -1;
    if (fcntl(fd, F_SETFL, flags | O_NONBLOCK) < 0) return -1;
    flags = fcntl(fd, F_GETFD, 0);
    if (flags >= 0) {
        (void)fcntl(fd, F_SETFD, flags | FD_CLOEXEC);
    }
    return 0;
}

/* --- Security validation helpers --- */

int dm_is_loopback_host(const char *host) {
    if (!host || !host[0]) return 0;
    if (dm_strcasecmp(host, "127.0.0.1") == 0) return 1;
    if (dm_strcasecmp(host, "localhost") == 0) return 1;
    if (strcmp(host, "::1") == 0) return 1;
    if (strcmp(host, "[::1]") == 0) return 1;
    return 0;
}

static int dm_split_host_and_optional_port(const char *raw, char *host_out, size_t host_cap) {
    size_t len;
    const char *p;
    if (!raw || !raw[0]) return -1;
    len = strlen(raw);
    if (len >= host_cap) return -1;
    for (p = raw; *p; p++) {
        unsigned char c = (unsigned char)*p;
        if (c <= 0x20u || c >= 0x7fu || c == '@' || c == '/' || c == '\\' || c == '?' || c == '#') {
            return -1;
        }
    }
    if (raw[0] == '[') {
        const char *rb = strchr(raw, ']');
        size_t hlen;
        if (!rb) return -1;
        hlen = (size_t)(rb - raw + 1);
        if (hlen >= host_cap) return -1;
        memcpy(host_out, raw, hlen);
        host_out[hlen] = '\0';
        if (rb[1] == '\0') return 0;
        if (rb[1] == ':') {
            uint16_t port = 0u;
            return dm_parse_port_strict(rb + 2, 0, &port);
        }
        return -1;
    } else {
        const char *colon = strchr(raw, ':');
        if (!colon) {
            dm_copy_str(host_out, host_cap, raw);
            return 0;
        }
        if (strchr(colon + 1, ':') != NULL) return -1;
        {
            size_t hlen = (size_t)(colon - raw);
            uint16_t port = 0u;
            if (hlen == 0u || hlen >= host_cap) return -1;
            if (dm_parse_port_strict(colon + 1, 0, &port) != 0) return -1;
            memcpy(host_out, raw, hlen);
            host_out[hlen] = '\0';
            return 0;
        }
    }
}

int dm_is_allowed_host(const char *host_hdr, const char *listen_host) {
    char host[DM_HOST_CAP];
    if (dm_split_host_and_optional_port(host_hdr, host, sizeof(host)) != 0) {
        return 0;
    }
    if (dm_is_loopback_host(host)) return 1;
    if (dm_strcasecmp(host, "kali.best") == 0) return 1;
    if (listen_host && listen_host[0] && dm_strcasecmp(host, listen_host) == 0) return 1;
    return 0;
}

static int dm_valid_single_subdomain_label(const char *sub, size_t len) {
    size_t i = 0u;
    if (len == 0u || len > 63u) return 0;
    if (sub[0] == '-' || sub[len - 1u] == '-') return 0;
    for (i = 0u; i < len; i++) {
        unsigned char c = (unsigned char)sub[i];
        if (!((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') ||
              (c >= '0' && c <= '9') || c == '-')) {
            return 0;
        }
    }
    return 1;
}

static int dm_is_same_loopback_origin(const char *origin_hdr, const char *listen_host, uint16_t port) {
    char expected1[DM_HOST_CAP + 32u];
    char expected2[DM_HOST_CAP + 32u];
    if (!origin_hdr || !origin_hdr[0] || port == 0u) return 0;
    if (strcmp(listen_host, "::1") == 0 || strcmp(listen_host, "[::1]") == 0) {
        (void)snprintf(expected1, sizeof(expected1), "http://[::1]:%u", (unsigned)port);
    } else {
        (void)snprintf(expected1, sizeof(expected1), "http://%s:%u", listen_host, (unsigned)port);
    }
    (void)snprintf(expected2, sizeof(expected2), "http://localhost:%u", (unsigned)port);
    if (dm_strcasecmp(origin_hdr, expected1) == 0) return 1;
    if (dm_strcasecmp(origin_hdr, expected2) == 0) return 1;
    return 0;
}

int dm_is_allowed_origin(const char *origin_hdr) {
    char host[DM_HOST_CAP];
    const char *rest;
    if (!origin_hdr || !origin_hdr[0]) return 0;
    if (dm_strcasecmp(origin_hdr, "null") == 0) return 0;

    if (dm_strncasecmp(origin_hdr, "https://", 8u) == 0) {
        rest = origin_hdr + 8u;
        if (dm_strcasecmp(rest, "kali.best") == 0) return 1;
        if (dm_strcasecmp(rest, "darkmatter-8v9.pages.dev") == 0) return 1;
        {
            static const char suffix[] = ".darkmatter-8v9.pages.dev";
            size_t rlen = strlen(rest);
            size_t slen = sizeof(suffix) - 1u;
            if (rlen > slen && dm_strcasecmp(rest + (rlen - slen), suffix) == 0) {
                return dm_valid_single_subdomain_label(rest, rlen - slen);
            }
        }
        return 0;
    }

    if (dm_strncasecmp(origin_hdr, "http://", 7u) == 0) {
        rest = origin_hdr + 7u;
        if (dm_split_host_and_optional_port(rest, host, sizeof(host)) != 0) return 0;
        if (dm_strcasecmp(host, "localhost") == 0) return 1;
        if (strcmp(host, "127.0.0.1") == 0) return 1;
        return 0;
    }

    return 0;
}

int dm_is_safe_path(const char *path) {
    size_t i;
    if (!path || path[0] != '/') return 0;
    for (i = 0u; path[i]; i++) {
        unsigned char c = (unsigned char)path[i];
        if (c <= 0x1fu || c == 0x7fu || c == '\\' || c == '#') return 0;
        if (c == '.' && path[i + 1u] == '.') return 0;
        if (c == '%') {
            int h1 = dm_hex_val(path[i + 1u]);
            int h2 = dm_hex_val(path[i + 2u]);
            int byte;
            if (h1 < 0 || h2 < 0) return 0;
            byte = (h1 << 4) | h2;
            /* Block encoded NUL, dot, slash, backslash */
            if (byte == 0x00 || byte == '.' || byte == '/' || byte == '\\' || byte < 0x20 || byte == 0x7f) {
                return 0;
            }
            /* Block double-encoded %252e / %252f / %255c / %2500 */
            if (byte == '%') {
                if (path[i + 3u] != '\0' && path[i + 4u] != '\0') {
                    int d1 = dm_hex_val(path[i + 3u]);
                    int d2 = dm_hex_val(path[i + 4u]);
                    if (d1 >= 0 && d2 >= 0) {
                        int dbyte = (d1 << 4) | d2;
                        if (dbyte == 0x00 || dbyte == '.' || dbyte == '/' || dbyte == '\\') {
                            return 0;
                        }
                    }
                }
            }
        }
    }
    return 1;
}

static int dm_query_has_token_param(const char *query) {
    const char *p = query;
    if (!p || !p[0]) return 0;
    while (*p) {
        if (dm_strncasecmp(p, "token=", 6u) == 0) return 1;
        while (*p && *p != '&') p++;
        if (*p == '&') p++;
    }
    return 0;
}

/* --- Config & state persistence --- */

void dm_config_defaults(dm_config_t *cfg) {
    memset(cfg, 0, sizeof(*cfg));
    dm_copy_str(cfg->listen_host, sizeof(cfg->listen_host), DM_DEFAULT_LISTEN_HOST);
    cfg->listen_port = DM_DEFAULT_LISTEN_PORT;
    dm_copy_str(cfg->ag_hub_host, sizeof(cfg->ag_hub_host), DM_DEFAULT_AG_HUB_HOST);
    cfg->ag_hub_port = DM_DEFAULT_AG_HUB_PORT;
    dm_copy_str(cfg->session_name, sizeof(cfg->session_name), DM_DEFAULT_NAME);
    cfg->ipc_inherit_fd = -1;
    cfg->sse_heartbeat_sec = DM_SSE_HEARTBEAT_SEC;
}

int dm_parse_host_port(const char *spec, char *host_out, size_t host_cap, uint16_t *port_out) {
    const char *colon;
    if (!spec || !spec[0] || !host_out || !port_out) return -1;
    if (spec[0] == '[') {
        const char *rb = strchr(spec, ']');
        size_t hlen;
        if (!rb || rb[1] != ':') return -1;
        hlen = (size_t)(rb - spec - 1);
        if (hlen == 0u || hlen >= host_cap) return -1;
        if (dm_parse_port_strict(rb + 2, 1, port_out) != 0) return -1;
        memcpy(host_out, spec + 1, hlen);
        host_out[hlen] = '\0';
        return 0;
    }
    colon = strrchr(spec, ':');
    if (!colon) return -1;
    if (dm_parse_port_strict(colon + 1, 1, port_out) != 0) return -1;
    {
        size_t hlen = (size_t)(colon - spec);
        if (hlen == 0u || hlen >= host_cap) return -1;
        memcpy(host_out, spec, hlen);
        host_out[hlen] = '\0';
    }
    return 0;
}

static void dm_derive_chain_id(const uint8_t key[DM_KEY_LEN], char out[DM_CHAIN_ID_CAP]) {
    static const char tag[] = "darkmatter-chain-id-v1:";
    uint8_t msg[sizeof(tag) - 1u + DM_KEY_LEN];
    uint8_t digest[DM_SHA256_LEN];
    memcpy(msg, tag, sizeof(tag) - 1u);
    memcpy(msg + sizeof(tag) - 1u, key, DM_KEY_LEN);
    dm_sha256(msg, sizeof(msg), digest);
    dm_hex_encode(digest, 16u, out); /* 32 hex chars */
    dm_secure_zero(msg, sizeof(msg));
    dm_secure_zero(digest, sizeof(digest));
}

static int dm_load_state(dm_daemon_t *d) {
    char path[DM_PATH_CAP + 32u];
    struct stat st;
    int fd;
    FILE *fp;
    char line[256];
    int got_key = 0;

    if (!d->cfg.state_dir[0]) return 0;
    if (snprintf(path, sizeof(path), "%s/daemon.state", d->cfg.state_dir) >= (int)sizeof(path)) {
        return -1;
    }
    fd = open(path, O_RDONLY | O_NOFOLLOW);
    if (fd < 0) {
        return (errno == ENOENT) ? 0 : -1;
    }
    if (fstat(fd, &st) != 0 || !S_ISREG(st.st_mode) ||
        st.st_uid != geteuid() || (st.st_mode & 0077) != 0) {
        close(fd);
        return -1;
    }
    fp = fdopen(fd, "r");
    if (!fp) {
        close(fd);
        return -1;
    }

    if (!fgets(line, (int)sizeof(line), fp) || strncmp(line, "DMSTATE1", 8u) != 0) {
        fclose(fp);
        return -1;
    }
    while (fgets(line, (int)sizeof(line), fp)) {
        size_t len = strlen(line);
        while (len > 0u && (line[len - 1u] == '\n' || line[len - 1u] == '\r')) {
            line[--len] = '\0';
        }
        if (strncmp(line, "chain_key=", 10u) == 0 && len == 10u + 64u) {
            if (dm_hex_decode(line + 10u, d->chain_key, DM_KEY_LEN) == 0) {
                got_key = 1;
            }
        } else if (strncmp(line, "chain_id=", 9u) == 0 && !d->cfg.chain_id[0]) {
            if (dm_is_safe_id(line + 9u, 1u, DM_CHAIN_ID_CAP - 1u)) {
                dm_copy_str(d->chain_id, sizeof(d->chain_id), line + 9u);
            }
        } else if (strncmp(line, "dev=", 4u) == 0) {
            char *id = line + 4u;
            char *sp1 = strchr(id, ' ');
            char *sp2;
            size_t i;
            if (!sp1) continue;
            *sp1 = '\0';
            sp2 = strchr(sp1 + 1, ' ');
            if (!sp2) continue;
            *sp2 = '\0';
            if (!dm_is_safe_id(id, 1u, DM_DEVICE_ID_CAP - 1u)) continue;
            if (!dm_is_lower_hex_str(sp1 + 1, 64u)) continue;
            for (i = 0u; i < DM_MAX_DEVICES; i++) {
                if (!d->devices[i].active) {
                    if (dm_hex_decode(sp1 + 1, d->devices[i].token_hash, DM_SHA256_LEN) == 0) {
                        d->devices[i].active = 1;
                        dm_copy_str(d->devices[i].device_id, sizeof(d->devices[i].device_id), id);
                        d->devices[i].created_at = (int64_t)strtoll(sp2 + 1, NULL, 10);
                    }
                    break;
                }
            }
        } else if (strncmp(line, "rev=", 4u) == 0 && len == 4u + 64u) {
            size_t i;
            if (!dm_is_lower_hex_str(line + 4u, 64u)) continue;
            for (i = 0u; i < DM_MAX_REVOKED; i++) {
                if (!d->revoked[i].active) {
                    if (dm_hex_decode(line + 4u, d->revoked[i].token_hash, DM_SHA256_LEN) == 0) {
                        d->revoked[i].active = 1;
                    }
                    break;
                }
            }
        }
    }
    fclose(fp);
    return got_key ? 1 : 0;
}

static int dm_save_state(const dm_daemon_t *d) {
    char tmp_path[DM_PATH_CAP + 40u];
    char final_path[DM_PATH_CAP + 32u];
    char key_hex[DM_KEY_LEN * 2u + 1u];
    char hash_hex[DM_SHA256_LEN * 2u + 1u];
    struct stat st;
    int fd;
    FILE *fp;
    size_t i;

    if (!d->cfg.state_dir[0]) return 0;
    if (mkdir(d->cfg.state_dir, 0700) != 0 && errno != EEXIST) return -1;
    if (lstat(d->cfg.state_dir, &st) != 0 || !S_ISDIR(st.st_mode) ||
        st.st_uid != geteuid() || (st.st_mode & 0022) != 0) {
        return -1;
    }

    if (snprintf(tmp_path, sizeof(tmp_path), "%s/daemon.state.XXXXXX", d->cfg.state_dir) >= (int)sizeof(tmp_path) ||
        snprintf(final_path, sizeof(final_path), "%s/daemon.state", d->cfg.state_dir) >= (int)sizeof(final_path)) {
        return -1;
    }

    /* mkstemp uses O_RDWR | O_CREAT | O_EXCL atomically and never follows symlinks */
    fd = mkstemp(tmp_path);
    if (fd < 0) return -1;
    if (fchmod(fd, 0600) != 0) {
        close(fd);
        (void)unlink(tmp_path);
        return -1;
    }
    fp = fdopen(fd, "w");
    if (!fp) {
        close(fd);
        (void)unlink(tmp_path);
        return -1;
    }

    dm_hex_encode(d->chain_key, DM_KEY_LEN, key_hex);
    fprintf(fp, "DMSTATE1\nchain_key=%s\nchain_id=%s\n", key_hex, d->chain_id);
    dm_secure_zero(key_hex, sizeof(key_hex));

    for (i = 0u; i < DM_MAX_DEVICES; i++) {
        if (d->devices[i].active) {
            dm_hex_encode(d->devices[i].token_hash, DM_SHA256_LEN, hash_hex);
            fprintf(fp, "dev=%s %s %lld\n",
                    d->devices[i].device_id, hash_hex, (long long)d->devices[i].created_at);
        }
    }
    for (i = 0u; i < DM_MAX_REVOKED; i++) {
        if (d->revoked[i].active) {
            dm_hex_encode(d->revoked[i].token_hash, DM_SHA256_LEN, hash_hex);
            fprintf(fp, "rev=%s\n", hash_hex);
        }
    }
    dm_secure_zero(hash_hex, sizeof(hash_hex));

    if (fflush(fp) != 0 || fsync(fileno(fp)) != 0) {
        fclose(fp);
        (void)unlink(tmp_path);
        return -1;
    }
    fclose(fp);
    if (rename(tmp_path, final_path) != 0) {
        (void)unlink(tmp_path);
        return -1;
    }
    return 0;
}

/* --- Rate limiter (5 failures -> 60s lockout) --- */

static int dm_rate_is_locked(dm_daemon_t *d, const char *ip, int64_t now, int64_t *retry_after) {
    size_t i;
    for (i = 0u; i < DM_RATE_LIMIT_SLOTS; i++) {
        dm_rate_slot_t *s = &d->rate_limits[i];
        if (!s->active) continue;
        if (strcmp(s->ip, ip) == 0) {
            if (s->locked_until > now) {
                if (retry_after) *retry_after = s->locked_until - now;
                return 1;
            }
            if (s->locked_until != 0 && s->locked_until <= now) {
                s->locked_until = 0;
                s->fails = 0u;
                s->window_start = now;
            }
            return 0;
        }
    }
    if (d->global_rate_locked_until > now) {
        if (retry_after) *retry_after = d->global_rate_locked_until - now;
        return 1;
    }
    return 0;
}

static void dm_rate_record_failure(dm_daemon_t *d, const char *ip, int64_t now) {
    size_t i;
    size_t target = DM_RATE_LIMIT_SLOTS;
    size_t oldest = DM_RATE_LIMIT_SLOTS;
    int64_t oldest_ts = now + 1;

    for (i = 0u; i < DM_RATE_LIMIT_SLOTS; i++) {
        dm_rate_slot_t *s = &d->rate_limits[i];
        if (s->active && strcmp(s->ip, ip) == 0) {
            target = i;
            break;
        }
        if (!s->active && target == DM_RATE_LIMIT_SLOTS) {
            target = i;
        }
        /* Never evict an actively locked slot */
        if (s->active && s->locked_until <= now && s->window_start < oldest_ts) {
            oldest_ts = s->window_start;
            oldest = i;
        }
    }

    if (target == DM_RATE_LIMIT_SLOTS) {
        target = oldest;
    }
    if (target == DM_RATE_LIMIT_SLOTS) {
        /* All slots are actively locked: trip global overflow lockout */
        if ((now - d->global_rate_window_start) > 300) {
            d->global_rate_fails = 0u;
            d->global_rate_window_start = now;
        }
        d->global_rate_fails++;
        if (d->global_rate_fails >= DM_RATE_LIMIT_MAX_FAILS) {
            d->global_rate_locked_until = now + DM_RATE_LIMIT_LOCK_SEC;
        }
        return;
    }

    {
        dm_rate_slot_t *s = &d->rate_limits[target];
        if (!s->active || strcmp(s->ip, ip) != 0 || (now - s->window_start) > 300) {
            s->active = 1;
            dm_copy_str(s->ip, sizeof(s->ip), ip);
            s->fails = 0u;
            s->window_start = now;
            s->locked_until = 0;
        }
        s->fails++;
        if (s->fails >= DM_RATE_LIMIT_MAX_FAILS) {
            s->locked_until = now + DM_RATE_LIMIT_LOCK_SEC;
        }
    }
}

static void dm_rate_record_success(dm_daemon_t *d, const char *ip) {
    size_t i;
    for (i = 0u; i < DM_RATE_LIMIT_SLOTS; i++) {
        if (d->rate_limits[i].active && strcmp(d->rate_limits[i].ip, ip) == 0) {
            memset(&d->rate_limits[i], 0, sizeof(d->rate_limits[i]));
            return;
        }
    }
}

/* --- Sync words, QR enrollments & chain-signed device tokens --- */

static void dm_purge_expired_qr(dm_daemon_t *d, int64_t now) {
    size_t i;
    for (i = 0u; i < DM_MAX_PENDING_QR; i++) {
        if (d->pending_qr[i].active && d->pending_qr[i].exp <= now) {
            dm_secure_zero(&d->pending_qr[i], sizeof(d->pending_qr[i]));
        }
    }
}

static void dm_derive_sync_words(const char *chain_seed_hex, const char *enroll_code_hex,
                                 const char *words_out[25], char phrase_out[512]) {
    char combined[160];
    uint8_t digest[DM_SHA256_LEN];
    size_t i;
    size_t pos = 0u;

    (void)snprintf(combined, sizeof(combined), "%s:%s", chain_seed_hex, enroll_code_hex);
    dm_sha256((const uint8_t *)combined, strlen(combined), digest);
    dm_secure_zero(combined, sizeof(combined));

    phrase_out[0] = '\0';
    for (i = 0u; i < 25u; i++) {
        words_out[i] = DM_SYNC_WORDS[digest[i]];
        (void)dm_buf_append(phrase_out, 512u, &pos, "%s%s", i == 0u ? "" : " ", words_out[i]);
    }
    dm_secure_zero(digest, sizeof(digest));
}

static int dm_mint_device_token(dm_daemon_t *d, const char *device_id, int64_t now,
                                char token_out[DM_TOKEN_CAP]) {
    uint8_t id_bytes[8];
    uint8_t sec_bytes[16];
    uint8_t sig_bytes[DM_SHA256_LEN];
    uint8_t tok_hash[DM_SHA256_LEN];
    char id_hex[17];
    char sec_hex[33];
    char sig_hex[65];
    char payload[96];
    size_t i;
    size_t slot = DM_MAX_DEVICES;
    size_t oldest = 0u;
    int64_t oldest_ts = now;

    if (dm_csprng_bytes(id_bytes, sizeof(id_bytes)) != 0 ||
        dm_csprng_bytes(sec_bytes, sizeof(sec_bytes)) != 0) {
        return -1;
    }
    dm_hex_encode(id_bytes, sizeof(id_bytes), id_hex);
    dm_hex_encode(sec_bytes, sizeof(sec_bytes), sec_hex);
    (void)snprintf(payload, sizeof(payload), "dm-dev-v1:%s:%s", id_hex, sec_hex);
    dm_hmac_sha256(d->chain_key, DM_KEY_LEN, (const uint8_t *)payload, strlen(payload), sig_bytes);
    dm_hex_encode(sig_bytes, sizeof(sig_bytes), sig_hex);
    (void)snprintf(token_out, DM_TOKEN_CAP, "dm1.%s.%s.%s", id_hex, sec_hex, sig_hex);

    dm_sha256((const uint8_t *)token_out, strlen(token_out), tok_hash);

    for (i = 0u; i < DM_MAX_DEVICES; i++) {
        if (!d->devices[i].active) {
            slot = i;
            break;
        }
        if (d->devices[i].created_at <= oldest_ts) {
            oldest_ts = d->devices[i].created_at;
            oldest = i;
        }
    }
    if (slot == DM_MAX_DEVICES) slot = oldest;

    d->devices[slot].active = 1;
    dm_copy_str(d->devices[slot].device_id, sizeof(d->devices[slot].device_id), device_id);
    memcpy(d->devices[slot].token_hash, tok_hash, DM_SHA256_LEN);
    d->devices[slot].created_at = now;

    dm_secure_zero(id_bytes, sizeof(id_bytes));
    dm_secure_zero(sec_bytes, sizeof(sec_bytes));
    dm_secure_zero(sig_bytes, sizeof(sig_bytes));
    dm_secure_zero(tok_hash, sizeof(tok_hash));
    dm_secure_zero(payload, sizeof(payload));

    if (dm_save_state(d) != 0) {
        memset(&d->devices[slot], 0, sizeof(d->devices[slot]));
        dm_secure_zero(token_out, DM_TOKEN_CAP);
        return -1;
    }
    return 0;
}

static int dm_verify_csrf(const dm_daemon_t *d, const char *supplied) {
    size_t slen;
    if (!d || !supplied || !supplied[0]) return 0;
    slen = strlen(supplied);
    if (slen == 1u && supplied[0] == '1') {
        return d->allow_legacy_csrf ? 1 : 0;
    }
    if (d->csrf_token_len == 0u || slen != d->csrf_token_len) {
        return 0;
    }
    return dm_consttime_eq(supplied, d->csrf_token, d->csrf_token_len);
}

static int dm_verify_token(const dm_daemon_t *d, const char *token) {
    uint8_t tok_hash[DM_SHA256_LEN];
    size_t tlen;
    size_t i;
    int revoked_hit = 0;
    int device_hit = 0;

    if (!token || !token[0]) return 0;
    tlen = strlen(token);
    if (tlen < 16u || tlen >= DM_TOKEN_CAP) return 0;
    for (i = 0u; i < tlen; i++) {
        unsigned char c = (unsigned char)token[i];
        if (c <= 0x20u || c >= 0x7fu) return 0;
    }

    dm_sha256((const uint8_t *)token, tlen, tok_hash);

    for (i = 0u; i < DM_MAX_REVOKED; i++) {
        if (d->revoked[i].active) {
            revoked_hit |= dm_consttime_eq(tok_hash, d->revoked[i].token_hash, DM_SHA256_LEN);
        }
    }
    for (i = 0u; i < DM_MAX_DEVICES; i++) {
        if (d->devices[i].active) {
            device_hit |= dm_consttime_eq(tok_hash, d->devices[i].token_hash, DM_SHA256_LEN);
        }
    }
    dm_secure_zero(tok_hash, sizeof(tok_hash));

    if (revoked_hit) return 0;
    /* No stateless fallback: evicted or unregistered tokens fail closed */
    return device_hit ? 1 : 0;
}

/* --- Minimal safe JSON extractors (no malloc) --- */

static const char *dm_skip_ws(const char *p) {
    while (*p == ' ' || *p == '\t' || *p == '\r' || *p == '\n') p++;
    return p;
}

static int dm_json_parse_string_val(const char **pp, char *out, size_t cap) {
    const char *p = dm_skip_ws(*pp);
    size_t j = 0u;
    if (*p != '"') return -1;
    p++;
    while (*p && *p != '"') {
        if (*p == '\\') {
            p++;
            if (*p == '"' || *p == '\\' || *p == '/') {
                if (j + 1u >= cap) return -1;
                out[j++] = *p++;
            } else if (*p == 'n') {
                if (j + 1u >= cap) return -1;
                out[j++] = '\n'; p++;
            } else if (*p == 'r') {
                if (j + 1u >= cap) return -1;
                out[j++] = '\r'; p++;
            } else if (*p == 't') {
                if (j + 1u >= cap) return -1;
                out[j++] = '\t'; p++;
            } else {
                return -1;
            }
        } else {
            if ((unsigned char)*p < 0x20u) return -1;
            if (j + 1u >= cap) return -1;
            out[j++] = *p++;
        }
    }
    if (*p != '"') return -1;
    out[j] = '\0';
    *pp = p + 1;
    return 0;
}

static const char *dm_json_find_key(const char *json, const char *key) {
    size_t klen = strlen(key);
    const char *p = json;
    int depth = 0;
    int in_str = 0;
    if (!json) return NULL;
    while (*p) {
        if (in_str) {
            if (*p == '\\' && p[1] != '\0') {
                p += 2;
                continue;
            }
            if (*p == '"') in_str = 0;
            p++;
            continue;
        }
        if (*p == '{') {
            depth++;
            p++;
            continue;
        }
        if (*p == '}') {
            depth--;
            p++;
            continue;
        }
        if (*p == '"' && depth == 1) {
            const char *start = p + 1;
            const char *q = start;
            while (*q && *q != '"') {
                if (*q == '\\' && q[1]) q += 2;
                else q++;
            }
            if (*q == '"') {
                size_t len = (size_t)(q - start);
                const char *after = dm_skip_ws(q + 1);
                if (len == klen && memcmp(start, key, klen) == 0 && *after == ':') {
                    return dm_skip_ws(after + 1);
                }
                p = q + 1;
                continue;
            }
        }
        if (*p == '"') in_str = 1;
        p++;
    }
    return NULL;
}

static int dm_json_get_string(const char *json, const char *key, char *out, size_t cap) {
    const char *v = dm_json_find_key(json, key);
    if (!v || *v != '"') return -1;
    return dm_json_parse_string_val(&v, out, cap);
}

static int dm_json_get_int(const char *json, const char *key, int64_t *out) {
    const char *v = dm_json_find_key(json, key);
    int64_t sign = 1;
    int64_t val = 0;
    int digits = 0;
    if (!v) return -1;
    if (*v == '-') { sign = -1; v++; }
    while (*v >= '0' && *v <= '9') {
        if (val > 1000000000LL) return -1;
        val = val * 10 + (*v - '0');
        v++;
        digits = 1;
    }
    if (!digits) return -1;
    *out = val * sign;
    return 0;
}

static int dm_json_get_words_phrase(const char *json, const char *key, char *out, size_t cap) {
    const char *v = dm_json_find_key(json, key);
    char word[48];
    size_t pos = 0u;
    int count = 0;

    if (!v) return -1;
    out[0] = '\0';

    if (*v == '"') {
        char raw[512];
        const char *p = raw;
        if (dm_json_parse_string_val(&v, raw, sizeof(raw)) != 0) return -1;
        while (*p) {
            size_t wlen = 0u;
            while (*p && isspace((unsigned char)*p)) p++;
            if (!*p) break;
            while (*p && !isspace((unsigned char)*p)) {
                if (wlen + 1u >= sizeof(word)) return -1;
                word[wlen++] = (char)dm_tolower_ascii((unsigned char)*p++);
            }
            word[wlen] = '\0';
            if (dm_buf_append(out, cap, &pos, "%s%s", count == 0 ? "" : " ", word) != 0) return -1;
            count++;
        }
        return count == 25 ? 0 : -1;
    }

    if (*v == '[') {
        v++;
        for (;;) {
            size_t k;
            v = dm_skip_ws(v);
            if (*v == ']') break;
            if (count > 0) {
                if (*v != ',') return -1;
                v = dm_skip_ws(v + 1);
            }
            if (dm_json_parse_string_val(&v, word, sizeof(word)) != 0) return -1;
            for (k = 0u; word[k]; k++) {
                word[k] = (char)dm_tolower_ascii((unsigned char)word[k]);
            }
            if (dm_buf_append(out, cap, &pos, "%s%s", count == 0 ? "" : " ", word) != 0) return -1;
            count++;
            if (count > 25) return -1;
        }
        return count == 25 ? 0 : -1;
    }

    return -1;
}

/* --- HTTP request parsing --- */

typedef struct dm_header {
    char name[64];
    char value[512];
} dm_header_t;

#define DM_MAX_HEADERS 32u

typedef struct dm_http_req {
    char method[16];
    char target[DM_MAX_URI_BYTES + 1u];
    char path[DM_MAX_URI_BYTES + 1u];
    char query[DM_MAX_URI_BYTES + 1u];
    char host[DM_HOST_CAP + 16u];
    char origin[256];
    char auth_token[DM_TOKEN_CAP];
    char csrf[DM_CSRF_TOKEN_CAP];
    char sec_fetch_site[32];
    char last_event_id[32];
    char content_type[128];
    char accept[128];
    char connection[128];
    int has_host;
    int has_origin;
    int has_auth;
    int has_chain_tok;
    int has_cl;
    int has_te;
    size_t content_length;
    const char *body;
    size_t body_len;
    dm_header_t headers[DM_MAX_HEADERS];
    size_t header_count;
} dm_http_req_t;

static int dm_is_token_char(unsigned char c) {
    if ((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9')) return 1;
    return strchr("!#$%&'*+-.^_`|~", (int)c) != NULL;
}

static int dm_parse_http_request(const char *raw, size_t raw_len, dm_http_req_t *req,
                                 int *err_status, const char **err_msg) {
    const char *hdr_end = NULL;
    size_t i;
    const char *p;
    const char *line_end;
    size_t rline_len;
    const char *sp1, *sp2;
    const char *qmark;
    int is_http11 = 0;

    memset(req, 0, sizeof(*req));
    *err_status = 400;
    *err_msg = "bad_request";

    if (memchr(raw, '\0', raw_len) != NULL) {
        *err_msg = "nul_byte_rejected";
        return -1;
    }

    for (i = 0u; i + 3u < raw_len; i++) {
        if (raw[i] == '\r' && raw[i + 1u] == '\n' &&
            raw[i + 2u] == '\r' && raw[i + 3u] == '\n') {
            hdr_end = raw + i + 4u;
            break;
        }
    }
    if (!hdr_end) return 1; /* incomplete headers */
    if ((size_t)(hdr_end - raw) > DM_MAX_HEADER_BYTES) {
        *err_status = 431;
        *err_msg = "headers_too_large";
        return -1;
    }

    /* Request line */
    p = raw;
    line_end = strstr(p, "\r\n");
    if (!line_end) return -1;
    rline_len = (size_t)(line_end - p);
    if (rline_len == 0u || dm_has_crlf(p, rline_len)) return -1;

    sp1 = memchr(p, ' ', rline_len);
    if (!sp1) return -1;
    sp2 = memchr(sp1 + 1, ' ', (size_t)(line_end - (sp1 + 1)));
    if (!sp2) return -1;
    if (memchr(sp2 + 1, ' ', (size_t)(line_end - (sp2 + 1))) != NULL) return -1;

    {
        size_t mlen = (size_t)(sp1 - p);
        size_t tlen = (size_t)(sp2 - (sp1 + 1));
        size_t vlen = (size_t)(line_end - (sp2 + 1));
        size_t k;
        if (mlen == 0u || mlen >= sizeof(req->method)) return -1;
        for (k = 0u; k < mlen; k++) {
            if (!(p[k] >= 'A' && p[k] <= 'Z')) return -1;
        }
        memcpy(req->method, p, mlen);
        req->method[mlen] = '\0';

        if (tlen == 0u || tlen > DM_MAX_URI_BYTES) {
            *err_status = 414;
            *err_msg = "uri_too_long";
            return -1;
        }
        memcpy(req->target, sp1 + 1, tlen);
        req->target[tlen] = '\0';

        if (vlen == 8u && memcmp(sp2 + 1, "HTTP/1.1", 8u) == 0) {
            is_http11 = 1;
        } else if (vlen == 8u && memcmp(sp2 + 1, "HTTP/1.0", 8u) == 0) {
            is_http11 = 0;
        } else {
            *err_status = 505;
            *err_msg = "http_version_not_supported";
            return -1;
        }
    }

    qmark = strchr(req->target, '?');
    if (qmark) {
        size_t plen = (size_t)(qmark - req->target);
        if (plen >= sizeof(req->path)) return -1;
        memcpy(req->path, req->target, plen);
        req->path[plen] = '\0';
        dm_copy_str(req->query, sizeof(req->query), qmark + 1);
    } else {
        dm_copy_str(req->path, sizeof(req->path), req->target);
    }

    if (!dm_is_safe_path(req->path)) {
        *err_msg = "invalid_path";
        return -1;
    }

    /* Headers */
    p = line_end + 2;
    while (p < hdr_end - 2) {
        const char *colon;
        size_t llen;
        size_t nlen;
        const char *vstart;
        const char *vend;
        char name[64];
        char val[512];
        size_t vlen;
        size_t k;

        line_end = strstr(p, "\r\n");
        if (!line_end) return -1;
        llen = (size_t)(line_end - p);
        if (llen == 0u || dm_has_crlf(p, llen)) return -1;
        if (p[0] == ' ' || p[0] == '\t') {
            *err_msg = "obs_fold_rejected";
            return -1;
        }
        colon = memchr(p, ':', llen);
        if (!colon || colon == p) return -1;
        nlen = (size_t)(colon - p);
        if (nlen >= sizeof(name)) {
            *err_status = 431;
            *err_msg = "header_name_too_long";
            return -1;
        }
        for (k = 0u; k < nlen; k++) {
            if (!dm_is_token_char((unsigned char)p[k])) return -1;
        }
        dm_ascii_lower_buf(name, p, nlen);
        name[nlen] = '\0';

        vstart = colon + 1;
        while (vstart < line_end && (*vstart == ' ' || *vstart == '\t')) vstart++;
        vend = line_end;
        while (vend > vstart && (vend[-1] == ' ' || vend[-1] == '\t')) vend--;
        vlen = (size_t)(vend - vstart);
        if (vlen >= sizeof(val)) {
            *err_status = 431;
            *err_msg = "header_value_too_long";
            return -1;
        }
        for (k = 0u; k < vlen; k++) {
            unsigned char c = (unsigned char)vstart[k];
            if (c < 0x20u && c != '\t') return -1;
            if (c == 0x7fu) return -1;
        }
        memcpy(val, vstart, vlen);
        val[vlen] = '\0';

        if (req->header_count < DM_MAX_HEADERS) {
            dm_copy_str(req->headers[req->header_count].name, sizeof(req->headers[0].name), name);
            dm_copy_str(req->headers[req->header_count].value, sizeof(req->headers[0].value), val);
            req->header_count++;
        }

        if (strcmp(name, "host") == 0) {
            if (req->has_host) {
                *err_msg = "duplicate_host";
                return -1;
            }
            req->has_host = 1;
            dm_copy_str(req->host, sizeof(req->host), val);
        } else if (strcmp(name, "origin") == 0) {
            if (req->has_origin) {
                *err_msg = "duplicate_origin";
                return -1;
            }
            req->has_origin = 1;
            dm_copy_str(req->origin, sizeof(req->origin), val);
        } else if (strcmp(name, "transfer-encoding") == 0) {
            req->has_te = 1;
        } else if (strcmp(name, "content-length") == 0) {
            size_t cl = 0u;
            if (req->has_cl || vlen == 0u) {
                *err_msg = "invalid_content_length";
                return -1;
            }
            for (k = 0u; k < vlen; k++) {
                if (val[k] < '0' || val[k] > '9') {
                    *err_msg = "invalid_content_length";
                    return -1;
                }
                if (cl > (DM_MAX_BODY_BYTES + 1u) / 10u + 1u) {
                    *err_status = 413;
                    *err_msg = "payload_too_large";
                    return -1;
                }
                cl = cl * 10u + (size_t)(val[k] - '0');
            }
            if (cl > DM_MAX_BODY_BYTES) {
                *err_status = 413;
                *err_msg = "payload_too_large";
                return -1;
            }
            req->has_cl = 1;
            req->content_length = cl;
        } else if (strcmp(name, "authorization") == 0) {
            if (req->has_auth) {
                *err_msg = "duplicate_authorization";
                return -1;
            }
            req->has_auth = 1;
            if (dm_strncasecmp(val, "Bearer ", 7u) == 0 && val[7] != '\0') {
                dm_copy_str(req->auth_token, sizeof(req->auth_token), val + 7);
            }
        } else if (strcmp(name, "x-csg-chain-token") == 0) {
            if (req->has_chain_tok) {
                *err_msg = "duplicate_chain_token";
                return -1;
            }
            req->has_chain_tok = 1;
            if (!req->auth_token[0] && val[0] != '\0') {
                dm_copy_str(req->auth_token, sizeof(req->auth_token), val);
            }
        } else if (strcmp(name, "x-csg-csrf") == 0) {
            /* Avoid silent prefix truncation on oversized header values. */
            if (strlen(val) < sizeof(req->csrf)) {
                dm_copy_str(req->csrf, sizeof(req->csrf), val);
            } else {
                req->csrf[0] = '\0';
            }
        } else if (strcmp(name, "sec-fetch-site") == 0) {
            dm_copy_str(req->sec_fetch_site, sizeof(req->sec_fetch_site), val);
        } else if (strcmp(name, "last-event-id") == 0) {
            dm_copy_str(req->last_event_id, sizeof(req->last_event_id), val);
        } else if (strcmp(name, "content-type") == 0) {
            dm_copy_str(req->content_type, sizeof(req->content_type), val);
        } else if (strcmp(name, "accept") == 0) {
            dm_copy_str(req->accept, sizeof(req->accept), val);
        } else if (strcmp(name, "connection") == 0) {
            dm_copy_str(req->connection, sizeof(req->connection), val);
        }

        p = line_end + 2;
    }

    if (req->has_te) {
        *err_msg = "transfer_encoding_rejected";
        return -1;
    }
    if (is_http11 && !req->has_host) {
        *err_msg = "missing_host";
        return -1;
    }

    {
        size_t hdr_len = (size_t)(hdr_end - raw);
        size_t body_avail = raw_len - hdr_len;
        if (body_avail < req->content_length) return 1; /* incomplete body */
        req->body = hdr_end;
        req->body_len = req->content_length;
    }
    return 0;
}

/* --- HTTP response builders --- */

static const char *dm_status_reason(int status) {
    switch (status) {
        case 200: return "OK";
        case 204: return "No Content";
        case 400: return "Bad Request";
        case 401: return "Unauthorized";
        case 403: return "Forbidden";
        case 404: return "Not Found";
        case 405: return "Method Not Allowed";
        case 413: return "Payload Too Large";
        case 414: return "URI Too Long";
        case 429: return "Too Many Requests";
        case 431: return "Request Header Fields Too Large";
        case 500: return "Internal Server Error";
        case 502: return "Bad Gateway";
        case 503: return "Service Unavailable";
        case 504: return "Gateway Timeout";
        case 505: return "HTTP Version Not Supported";
        default:  return "Error";
    }
}

static void dm_set_response(dm_conn_t *c, int status, const char *content_type,
                            const char *allow_origin, const char *extra_hdr,
                            const char *body, size_t body_len) {
    size_t pos = 0u;
    c->resp_len = 0u;
    c->resp_sent = 0u;

    (void)dm_buf_append(c->resp_buf, sizeof(c->resp_buf), &pos,
                        "HTTP/1.1 %d %s\r\n"
                        "X-Content-Type-Options: nosniff\r\n"
                        "Cache-Control: no-store\r\n"
                        "Referrer-Policy: no-referrer\r\n"
                        "X-Frame-Options: DENY\r\n"
                        "Connection: close\r\n",
                        status, dm_status_reason(status));

    if (allow_origin && allow_origin[0]) {
        (void)dm_buf_append(c->resp_buf, sizeof(c->resp_buf), &pos,
                            "Access-Control-Allow-Origin: %s\r\n"
                            "Vary: Origin\r\n",
                            allow_origin);
    }
    if (extra_hdr && extra_hdr[0]) {
        (void)dm_buf_append(c->resp_buf, sizeof(c->resp_buf), &pos, "%s", extra_hdr);
    }
    if (content_type && content_type[0]) {
        (void)dm_buf_append(c->resp_buf, sizeof(c->resp_buf), &pos,
                            "Content-Type: %s\r\n", content_type);
    }
    (void)dm_buf_append(c->resp_buf, sizeof(c->resp_buf), &pos,
                        "Content-Length: %zu\r\n\r\n", body_len);

    if (body && body_len > 0u) {
        if (pos + body_len > sizeof(c->resp_buf)) {
            static const char err_body[] = "{\"ok\":false,\"error\":\"response_too_large\"}";
            pos = 0u;
            (void)dm_buf_append(c->resp_buf, sizeof(c->resp_buf), &pos,
                                "HTTP/1.1 502 Bad Gateway\r\n"
                                "X-Content-Type-Options: nosniff\r\n"
                                "Cache-Control: no-store\r\n"
                                "Referrer-Policy: no-referrer\r\n"
                                "X-Frame-Options: DENY\r\n"
                                "Connection: close\r\n"
                                "Content-Type: application/json; charset=utf-8\r\n"
                                "Content-Length: %zu\r\n\r\n%s",
                                sizeof(err_body) - 1u, err_body);
            c->resp_len = pos;
            c->mode = DM_CONN_WRITE_RESP;
            return;
        }
        memcpy(c->resp_buf + pos, body, body_len);
        pos += body_len;
    }
    c->resp_len = pos;
    c->mode = DM_CONN_WRITE_RESP;
}

static void dm_set_error(dm_conn_t *c, int status, const char *allow_origin,
                         const char *extra_hdr, const char *err_code);

static void dm_set_response_dyn(dm_conn_t *c, int status, const char *content_type,
                                const char *allow_origin, const char *extra_hdr,
                                const char *body, size_t body_len) {
    char hdr[1024];
    size_t hpos = 0u;
    size_t total;
    char *buf;

    c->resp_len = 0u;
    c->resp_sent = 0u;
    if (c->dyn_resp) {
        dm_secure_zero(c->dyn_resp, c->dyn_resp_len);
        free(c->dyn_resp);
        c->dyn_resp = NULL;
        c->dyn_resp_len = 0u;
        c->dyn_resp_sent = 0u;
    }

    (void)dm_buf_append(hdr, sizeof(hdr), &hpos,
                        "HTTP/1.1 %d %s\r\n"
                        "X-Content-Type-Options: nosniff\r\n"
                        "Cache-Control: no-store\r\n"
                        "Referrer-Policy: no-referrer\r\n"
                        "X-Frame-Options: DENY\r\n"
                        "Connection: close\r\n",
                        status, dm_status_reason(status));
    if (allow_origin && allow_origin[0]) {
        (void)dm_buf_append(hdr, sizeof(hdr), &hpos,
                            "Access-Control-Allow-Origin: %s\r\n"
                            "Vary: Origin\r\n",
                            allow_origin);
    }
    if (extra_hdr && extra_hdr[0]) {
        (void)dm_buf_append(hdr, sizeof(hdr), &hpos, "%s", extra_hdr);
    }
    if (content_type && content_type[0]) {
        (void)dm_buf_append(hdr, sizeof(hdr), &hpos,
                            "Content-Type: %s\r\n", content_type);
    }
    (void)dm_buf_append(hdr, sizeof(hdr), &hpos,
                        "Content-Length: %zu\r\n\r\n", body_len);

    total = hpos + body_len;
    if (total <= sizeof(c->resp_buf)) {
        memcpy(c->resp_buf, hdr, hpos);
        if (body && body_len > 0u) memcpy(c->resp_buf + hpos, body, body_len);
        c->resp_len = total;
        c->mode = DM_CONN_WRITE_RESP;
        return;
    }
    buf = (char *)malloc(total);
    if (!buf) {
        dm_set_error(c, 500, allow_origin, NULL, "out_of_memory");
        return;
    }
    memcpy(buf, hdr, hpos);
    if (body && body_len > 0u) memcpy(buf + hpos, body, body_len);
    c->dyn_resp = buf;
    c->dyn_resp_len = total;
    c->dyn_resp_sent = 0u;
    c->mode = DM_CONN_WRITE_RESP;
}

static void dm_set_json(dm_conn_t *c, int status, const char *allow_origin,
                        const char *extra_hdr, const char *json) {
    dm_set_response(c, status, "application/json; charset=utf-8",
                    allow_origin, extra_hdr, json, strlen(json));
}

static void dm_set_error(dm_conn_t *c, int status, const char *allow_origin,
                         const char *extra_hdr, const char *err_code) {
    char body[192];
    (void)snprintf(body, sizeof(body), "{\"ok\":false,\"error\":\"%s\"}", err_code);
    dm_set_json(c, status, allow_origin, extra_hdr, body);
}

/* --- Non-blocking loopback connection to --ag-hub --- */

static int dm_connect_ag_hub(const dm_daemon_t *d, int timeout_ms) {
    struct addrinfo hints;
    struct addrinfo *res = NULL;
    char port_str[16];
    int fd = -1;
    int rc;

    if (!dm_is_loopback_host(d->cfg.ag_hub_host) || d->cfg.ag_hub_port == 0u) {
        return -1;
    }

    memset(&hints, 0, sizeof(hints));
    hints.ai_family = AF_UNSPEC;
    hints.ai_socktype = SOCK_STREAM;
    (void)snprintf(port_str, sizeof(port_str), "%u", (unsigned)d->cfg.ag_hub_port);

    if (getaddrinfo(d->cfg.ag_hub_host, port_str, &hints, &res) != 0 || !res) {
        return -1;
    }

    fd = socket(res->ai_family, res->ai_socktype, res->ai_protocol);
    if (fd < 0) {
        freeaddrinfo(res);
        return -1;
    }
    (void)dm_set_nonblock_cloexec(fd);

    rc = connect(fd, res->ai_addr, res->ai_addrlen);
    freeaddrinfo(res);
    if (rc < 0 && errno != EINPROGRESS) {
        close(fd);
        return -1;
    }
    if (rc < 0) {
        struct pollfd pfd;
        int so_err = 0;
        socklen_t slen = sizeof(so_err);
        pfd.fd = fd;
        pfd.events = POLLOUT;
        pfd.revents = 0;
        rc = poll(&pfd, 1, timeout_ms);
        if (rc <= 0 || !(pfd.revents & (POLLOUT | POLLERR | POLLHUP))) {
            close(fd);
            return -1;
        }
        if (getsockopt(fd, SOL_SOCKET, SO_ERROR, &so_err, &slen) != 0 || so_err != 0) {
            close(fd);
            return -1;
        }
    }
    return fd;
}

static int dm_hub_write_all(int fd, const char *buf, size_t len, int timeout_ms) {
    size_t sent = 0u;
    while (sent < len) {
        struct pollfd pfd;
        ssize_t n;
        pfd.fd = fd;
        pfd.events = POLLOUT;
        pfd.revents = 0;
        if (poll(&pfd, 1, timeout_ms) <= 0) return -1;
        n = send(fd, buf + sent, len - sent, MSG_NOSIGNAL);
        if (n < 0) {
            if (errno == EINTR || errno == EAGAIN || errno == EWOULDBLOCK) continue;
            return -1;
        }
        if (n == 0) return -1;
        sent += (size_t)n;
    }
    return 0;
}

static ssize_t dm_hub_read_all(int fd, char *buf, size_t cap, int timeout_ms) {
    size_t total = 0u;
    while (total < cap - 1u) {
        struct pollfd pfd;
        ssize_t n;
        pfd.fd = fd;
        pfd.events = POLLIN;
        pfd.revents = 0;
        if (poll(&pfd, 1, timeout_ms) <= 0) break;
        n = recv(fd, buf + total, (cap - 1u) - total, 0);
        if (n < 0) {
            if (errno == EINTR || errno == EAGAIN || errno == EWOULDBLOCK) continue;
            return -1;
        }
        if (n == 0) break;
        total += (size_t)n;
    }
    buf[total] = '\0';
    return (ssize_t)total;
}

/* Probe --ag-hub for sessions JSON; returns 1 if reachable, 0 otherwise. */
static int dm_probe_ag_hub_sessions(const dm_daemon_t *d, char *extra_items, size_t cap) {
    int fd;
    char req_buf[256];
    char resp_buf[8192];
    ssize_t n;
    const char *body;
    const char *p;
    int status = 0;

    extra_items[0] = '\0';
    fd = dm_connect_ag_hub(d, DM_AG_HUB_CONNECT_MS);
    if (fd < 0) return 0;

    (void)snprintf(req_buf, sizeof(req_buf),
                   "GET /v1/sync/sessions HTTP/1.1\r\n"
                   "Host: %s:%u\r\n"
                   "Connection: close\r\n\r\n",
                   d->cfg.ag_hub_host, (unsigned)d->cfg.ag_hub_port);

    if (dm_hub_write_all(fd, req_buf, strlen(req_buf), 200) != 0) {
        close(fd);
        return 0;
    }
    n = dm_hub_read_all(fd, resp_buf, sizeof(resp_buf), 250);
    close(fd);
    if (n <= 0) return 0;

    if (sscanf(resp_buf, "HTTP/%*d.%*d %d", &status) != 1 || status != 200) {
        return 0;
    }
    body = strstr(resp_buf, "\r\n\r\n");
    if (!body) return 0;
    body = dm_skip_ws(body + 4);

    /* Extract inner items if upstream returned {"sessions":[...]} */
    p = dm_json_find_key(body, "sessions");
    if (p && *p == '[') {
        const char *start = dm_skip_ws(p + 1);
        const char *q = start;
        int depth = 1;
        int in_str = 0;
        while (*q && depth > 0) {
            if (in_str) {
                if (*q == '\\' && q[1]) { q += 2; continue; }
                if (*q == '"') in_str = 0;
            } else {
                if (*q == '"') in_str = 1;
                else if (*q == '[') depth++;
                else if (*q == ']') depth--;
            }
            if (depth > 0) q++;
        }
        if (depth == 0) {
            size_t ilen = (size_t)(q - start);
            while (ilen > 0u && isspace((unsigned char)start[ilen - 1u])) ilen--;
            if (ilen > 0u && ilen < cap) {
                memcpy(extra_items, start, ilen);
                extra_items[ilen] = '\0';
            }
        }
    }
    return 1;
}

static int dm_is_hop_by_hop_header(const char *name, const char *conn_hdr) {
    static const char *const hop[] = {
        "connection", "keep-alive", "proxy-authenticate", "proxy-authorization",
        "te", "trailer", "transfer-encoding", "upgrade", "host", "content-length",
        "authorization", "x-csg-chain-token", NULL
    };
    size_t i;
    for (i = 0u; hop[i]; i++) {
        if (dm_strcasecmp(name, hop[i]) == 0) return 1;
    }
    /* Also strip any header name explicitly listed in Connection: */
    if (conn_hdr && conn_hdr[0]) {
        const char *p = conn_hdr;
        size_t nlen = strlen(name);
        while (*p) {
            const char *tok;
            size_t tlen;
            while (*p == ' ' || *p == '\t' || *p == ',') p++;
            if (!*p) break;
            tok = p;
            while (*p && *p != ',' && *p != ' ' && *p != '\t') p++;
            tlen = (size_t)(p - tok);
            if (tlen == nlen && dm_strncasecmp(tok, name, nlen) == 0) return 1;
        }
    }
    return 0;
}

static void dm_handle_ag_proxy(dm_daemon_t *d, dm_conn_t *c, const dm_http_req_t *req,
                               const char *allow_origin) {
    const char *subpath;
    char upstream_path[DM_MAX_URI_BYTES + 16u];
    char req_hdr[DM_MAX_HEADER_BYTES + 512u];
    char resp_raw[DM_MAX_RESP_BYTES];
    size_t pos = 0u;
    size_t i;
    int fd;
    ssize_t n;
    const char *hdr_end;
    int status = 502;
    char ctype[128] = "application/octet-stream";

    subpath = req->path + strlen("/api/ag");
    if (subpath[0] == '\0') subpath = "/";
    if (subpath[0] != '/' || !dm_is_safe_path(subpath)) {
        dm_set_error(c, 400, allow_origin, NULL, "invalid_path");
        return;
    }

    if (req->query[0]) {
        if (snprintf(upstream_path, sizeof(upstream_path), "%s?%s",
                     subpath, req->query) >= (int)sizeof(upstream_path)) {
            dm_set_error(c, 414, allow_origin, NULL, "uri_too_long");
            return;
        }
    } else {
        dm_copy_str(upstream_path, sizeof(upstream_path), subpath);
    }

    fd = dm_connect_ag_hub(d, DM_AG_HUB_CONNECT_MS);
    if (fd < 0) {
        dm_set_error(c, 502, allow_origin, NULL, "ag_hub_unreachable");
        return;
    }

    if (dm_buf_append(req_hdr, sizeof(req_hdr), &pos,
                      "%s %s HTTP/1.1\r\n"
                      "Host: %s:%u\r\n"
                      "Connection: close\r\n"
                      "X-Forwarded-For: %s\r\n",
                      req->method, upstream_path,
                      d->cfg.ag_hub_host, (unsigned)d->cfg.ag_hub_port,
                      c->peer_ip) != 0) {
        close(fd);
        dm_set_error(c, 431, allow_origin, NULL, "headers_too_large");
        return;
    }

    for (i = 0u; i < req->header_count; i++) {
        if (dm_is_hop_by_hop_header(req->headers[i].name, req->connection)) continue;
        if (strcmp(req->headers[i].name, "origin") == 0) continue;
        if (dm_buf_append(req_hdr, sizeof(req_hdr), &pos,
                          "%s: %s\r\n", req->headers[i].name, req->headers[i].value) != 0) {
            close(fd);
            dm_set_error(c, 431, allow_origin, NULL, "headers_too_large");
            return;
        }
    }
    if (req->body_len > 0u) {
        if (dm_buf_append(req_hdr, sizeof(req_hdr), &pos,
                          "Content-Length: %zu\r\n", req->body_len) != 0) {
            close(fd);
            dm_set_error(c, 431, allow_origin, NULL, "headers_too_large");
            return;
        }
    }
    if (dm_buf_append(req_hdr, sizeof(req_hdr), &pos, "\r\n") != 0) {
        close(fd);
        dm_set_error(c, 431, allow_origin, NULL, "headers_too_large");
        return;
    }

    if (dm_hub_write_all(fd, req_hdr, pos, DM_AG_HUB_IO_MS) != 0 ||
        (req->body_len > 0u && dm_hub_write_all(fd, req->body, req->body_len, DM_AG_HUB_IO_MS) != 0)) {
        close(fd);
        dm_set_error(c, 502, allow_origin, NULL, "ag_hub_write_failed");
        return;
    }

    n = dm_hub_read_all(fd, resp_raw, sizeof(resp_raw), DM_AG_HUB_IO_MS);
    close(fd);
    if (n <= 0) {
        dm_set_error(c, 502, allow_origin, NULL, "ag_hub_empty_response");
        return;
    }

    hdr_end = strstr(resp_raw, "\r\n\r\n");
    if (!hdr_end || sscanf(resp_raw, "HTTP/%*d.%*d %d", &status) != 1 || status < 100 || status > 599) {
        dm_set_error(c, 502, allow_origin, NULL, "ag_hub_bad_response");
        return;
    }

    /* Extract safe Content-Type and reject upstream Transfer-Encoding */
    {
        const char *p = strstr(resp_raw, "\r\n");
        while (p && p < hdr_end) {
            const char *nl;
            p += 2;
            if (p >= hdr_end) break;
            nl = strstr(p, "\r\n");
            if (!nl) break;
            if (dm_strncasecmp(p, "transfer-encoding:", 18u) == 0) {
                dm_set_error(c, 502, allow_origin, NULL, "ag_hub_bad_response");
                return;
            }
            if (dm_strncasecmp(p, "content-type:", 13u) == 0) {
                const char *v = p + 13;
                size_t vl;
                size_t k;
                int clean = 1;
                while (v < nl && (*v == ' ' || *v == '\t')) v++;
                vl = (size_t)(nl - v);
                for (k = 0u; k < vl; k++) {
                    unsigned char ch = (unsigned char)v[k];
                    if (ch < 0x20u || ch == 0x7fu) {
                        clean = 0;
                        break;
                    }
                }
                if (clean && vl > 0u && vl < sizeof(ctype)) {
                    memcpy(ctype, v, vl);
                    ctype[vl] = '\0';
                }
            }
            p = nl;
        }
    }

    {
        const char *body = hdr_end + 4;
        size_t blen = (size_t)(n - (body - resp_raw));
        if (blen > DM_MAX_PROXY_RESP_BYTES) blen = DM_MAX_PROXY_RESP_BYTES;
        dm_set_response(c, status, ctype, allow_origin, NULL, body, blen);
    }
}

/* --- SSE broadcast & realtime IPC callbacks --- */

static void dm_conn_close(dm_conn_t *c);

static void dm_sse_queue_to_conn(dm_conn_t *sc, const char *msg, size_t len) {
    if (!sc || sc->mode != DM_CONN_SSE || sc->fd < 0 || !msg || len == 0u) return;
    if (sc->resp_len == 0u) {
        ssize_t w = send(sc->fd, msg, len, MSG_NOSIGNAL);
        if (w < 0) {
            if (errno != EAGAIN && errno != EWOULDBLOCK && errno != EINTR) {
                dm_conn_close(sc);
                return;
            }
            w = 0;
        }
        if ((size_t)w >= len) return;
        msg += (size_t)w;
        len -= (size_t)w;
    }
    if (sc->resp_len + len > sizeof(sc->resp_buf)) {
        /* Drop slow/backpressured stream rather than blocking the daemon loop */
        dm_conn_close(sc);
        return;
    }
    memcpy(sc->resp_buf + sc->resp_len, msg, len);
    sc->resp_len += len;
}

static void dm_sse_broadcast_raw(dm_daemon_t *d, const char *msg, size_t len) {
    size_t i;
    for (i = 0u; i < DM_MAX_CONNS; i++) {
        dm_conn_t *sc = &d->conns[i];
        if (sc->mode == DM_CONN_SSE && sc->fd >= 0) {
            dm_sse_queue_to_conn(sc, msg, len);
        }
    }
}

static void dm_sse_broadcast(dm_daemon_t *d, const char *event_name, const char *data_json) {
    char msg[1024];
    int m = snprintf(msg, sizeof(msg), "event: %s\ndata: %s\n\n", event_name, data_json);
    if (m <= 0 || (size_t)m >= sizeof(msg)) return;
    dm_sse_broadcast_raw(d, msg, (size_t)m);
}

static void dm_sse_broadcast_id(dm_daemon_t *d, uint64_t rev,
                                const char *event_name, const char *data_json, size_t data_len) {
    char stack_msg[4096];
    char hdr[96];
    int hlen = snprintf(hdr, sizeof(hdr), "id: %llu\nevent: %s\ndata: ",
                        (unsigned long long)rev, event_name);
    size_t total;
    char *buf;
    if (hlen <= 0) return;
    total = (size_t)hlen + data_len + 2u;
    if (total <= sizeof(stack_msg)) {
        buf = stack_msg;
    } else {
        buf = (char *)malloc(total);
        if (!buf) return;
    }
    memcpy(buf, hdr, (size_t)hlen);
    if (data_len > 0u) memcpy(buf + hlen, data_json, data_len);
    buf[hlen + data_len] = '\n';
    buf[hlen + data_len + 1u] = '\n';
    dm_sse_broadcast_raw(d, buf, total);
    if (buf != stack_msg) free(buf);
}

static size_t dm_sanitize_json_line(const uint8_t *src, size_t src_len,
                                    char *dst, size_t dst_cap) {
    size_t i;
    size_t n = src_len;
    if (n + 1u > dst_cap) n = dst_cap - 1u;
    for (i = 0u; i < n; i++) {
        unsigned char c = src[i];
        /* Replace raw newlines so untrusted payload bytes cannot forge SSE frames */
        if (c == '\r' || c == '\n' || c == 0u) {
            dst[i] = ' ';
        } else {
            dst[i] = (char)c;
        }
    }
    dst[n] = '\0';
    return n;
}

static uint64_t dm_query_get_u64(const char *query, const char *key, int *found_out) {
    size_t klen = strlen(key);
    const char *p = query;
    if (found_out) *found_out = 0;
    if (!p || !p[0]) return 0u;
    while (*p) {
        if (strncmp(p, key, klen) == 0 && p[klen] == '=') {
            const char *v = p + klen + 1u;
            uint64_t val = 0u;
            int any = 0;
            while (*v >= '0' && *v <= '9') {
                val = val * 10u + (uint64_t)(*v - '0');
                v++;
                any = 1;
            }
            if (any && (*v == '\0' || *v == '&')) {
                if (found_out) *found_out = 1;
                return val;
            }
            return 0u;
        }
        while (*p && *p != '&') p++;
        if (*p == '&') p++;
    }
    return 0u;
}

static uint64_t dm_read_u64_le(const uint8_t *p) {
    uint64_t v = 0u;
    size_t i;
    for (i = 0u; i < 8u; i++) v |= ((uint64_t)p[i]) << (i * 8u);
    return v;
}

static uint32_t dm_read_u32_le(const uint8_t *p) {
    return ((uint32_t)p[0]) | ((uint32_t)p[1] << 8) |
           ((uint32_t)p[2] << 16) | ((uint32_t)p[3] << 24);
}

static void dm_write_u64_le(uint8_t *p, uint64_t v) {
    size_t i;
    for (i = 0u; i < 8u; i++) p[i] = (uint8_t)((v >> (i * 8u)) & 0xffu);
}

static void dm_on_ipc_peer_change(void *ctx, dm_ipc_peer_t *peer, int connected) {
    dm_daemon_t *d = (dm_daemon_t *)ctx;
    char ev[192];
    int64_t now = dm_now_sec();
    if (!d || !d->rt || !peer) return;
    if (peer->role == DM_IPC_ROLE_AG_BRIDGE || !connected) {
        dm_ipc_peer_t *active = dm_ipc_server_find_bridge(d->ipc);
        d->rt->ag_ipc_connected = (active != NULL) ? 1 : 0;
        d->rt->ag_ipc_pid = active ? active->peer_pid : 0;
        (void)snprintf(ev, sizeof(ev),
                       "{\"agIpcConnected\":%s,\"pid\":%d,\"ts\":%lld}",
                       d->rt->ag_ipc_connected ? "true" : "false",
                       (int)d->rt->ag_ipc_pid, (long long)now);
        dm_sse_broadcast(d, "ag_ipc_status", ev);
    }
    if (!d->rt->ag_ipc_connected) {
        /* Fail any pending command requests immediately when bridge disconnects */
        size_t i;
        for (i = 0u; i < DM_MAX_CONNS; i++) {
            dm_conn_t *hc = &d->conns[i];
            if (hc->mode == DM_CONN_WAIT_IPC) {
                hc->pending_req_id = 0u;
                dm_set_error(hc, 503, hc->allow_origin[0] ? hc->allow_origin : NULL,
                             NULL, "ag_ipc_disconnected");
            }
        }
    }
}

static void dm_on_ipc_frame(void *ctx, dm_ipc_peer_t *peer,
                            uint16_t msg_type, const uint8_t *payload,
                            uint32_t payload_len) {
    dm_daemon_t *d = (dm_daemon_t *)ctx;
    int64_t now = dm_now_sec();
    (void)peer;
    if (!d || !d->rt) return;

    if (msg_type == DM_IPC_AG_SNAPSHOT) {
        size_t clean_len;
        const char *trimmed;
        char *sse_buf;
        size_t sse_cap;
        int slen;

        if (payload_len == 0u || payload_len > DM_RT_SNAPSHOT_MAX_BYTES) return;
        clean_len = dm_sanitize_json_line(payload, payload_len,
                                          d->rt->snapshot, sizeof(d->rt->snapshot));
        trimmed = dm_skip_ws(d->rt->snapshot);
        if (*trimmed != '{' && *trimmed != '[') {
            d->rt->snapshot[0] = '\0';
            d->rt->snapshot_len = 0u;
            return;
        }
        d->rt->snapshot_len = clean_len;
        d->rt->snapshot_ts = now;
        d->rt->last_event_ts = now;
        d->rt->sync_rev++;

        sse_cap = clean_len + 128u;
        sse_buf = (char *)malloc(sse_cap);
        if (sse_buf) {
            slen = snprintf(sse_buf, sse_cap,
                            "{\"ok\":true,\"rev\":%llu,\"ts\":%lld,\"snapshot\":%s}",
                            (unsigned long long)d->rt->sync_rev,
                            (long long)now, d->rt->snapshot);
            if (slen > 0 && (size_t)slen < sse_cap) {
                dm_sse_broadcast_id(d, d->rt->sync_rev, "ag_snapshot", sse_buf, (size_t)slen);
            }
            free(sse_buf);
        }
        return;
    }

    if (msg_type == DM_IPC_AG_DELTA) {
        size_t slot;
        dm_rt_delta_t *entry;
        size_t clean_len;
        const char *trimmed;

        if (payload_len == 0u || payload_len >= DM_RT_DELTA_MAX_BYTES) return;
        slot = d->rt->delta_head;
        entry = &d->rt->deltas[slot];
        clean_len = dm_sanitize_json_line(payload, payload_len, entry->json, sizeof(entry->json));
        trimmed = dm_skip_ws(entry->json);
        if (*trimmed != '{' && *trimmed != '[') {
            entry->json[0] = '\0';
            entry->json_len = 0u;
            return;
        }
        d->rt->sync_rev++;
        d->rt->last_event_ts = now;
        entry->rev = d->rt->sync_rev;
        entry->ts = now;
        entry->json_len = clean_len;
        dm_copy_str(entry->event_name, sizeof(entry->event_name), "ag_delta");
        d->rt->delta_head = (d->rt->delta_head + 1u) % DM_RT_RING_CAP;
        if (d->rt->delta_count < DM_RT_RING_CAP) d->rt->delta_count++;

        dm_sse_broadcast_id(d, entry->rev, "ag_delta", entry->json, entry->json_len);
        return;
    }

    if (msg_type == DM_IPC_CMD_RESPONSE) {
        uint64_t req_id;
        uint32_t status;
        const char *body;
        size_t body_len;
        size_t i;

        if (payload_len < 12u) return;
        req_id = dm_read_u64_le(payload);
        status = dm_read_u32_le(payload + 8u);
        if (status < 200u || status > 599u) status = 200u;
        body = (const char *)(payload + 12u);
        body_len = (size_t)(payload_len - 12u);
        for (i = 0u; i < DM_MAX_CONNS; i++) {
            dm_conn_t *hc = &d->conns[i];
            if (hc->mode == DM_CONN_WAIT_IPC && hc->pending_req_id == req_id) {
                hc->pending_req_id = 0u;
                dm_set_response_dyn(hc, (int)status, "application/json; charset=utf-8",
                                    hc->allow_origin[0] ? hc->allow_origin : NULL,
                                    NULL, body, body_len);
                return;
            }
        }
    }
}

static int dm_resolve_ipc_paths(dm_daemon_t *d, char sock_out[DM_PATH_CAP], char key_out[DM_PATH_CAP]) {
    sock_out[0] = '\0';
    key_out[0] = '\0';
    if (d->cfg.disable_ipc) return 0;

    if (d->cfg.ipc_socket_path[0]) {
        dm_copy_str(sock_out, DM_PATH_CAP, d->cfg.ipc_socket_path);
    } else if (d->cfg.state_dir[0] && d->cfg.ipc_inherit_fd < 0) {
        if (snprintf(sock_out, DM_PATH_CAP, "%s/ipc.sock", d->cfg.state_dir) >= (int)DM_PATH_CAP) {
            return -1;
        }
    }

    if (d->cfg.ipc_key_path[0]) {
        dm_copy_str(key_out, DM_PATH_CAP, d->cfg.ipc_key_path);
    } else if (d->cfg.state_dir[0]) {
        if (snprintf(key_out, DM_PATH_CAP, "%s/ipc.key", d->cfg.state_dir) >= (int)DM_PATH_CAP) {
            return -1;
        }
    } else if (sock_out[0]) {
        const char *slash = strrchr(sock_out, '/');
        if (slash) {
            size_t dlen = (size_t)(slash - sock_out);
            if (dlen + 9u >= DM_PATH_CAP) return -1;
            memcpy(key_out, sock_out, dlen);
            memcpy(key_out + dlen, "/ipc.key", 9u);
        } else {
            dm_copy_str(key_out, DM_PATH_CAP, "ipc.key");
        }
    }
    return 0;
}

/* --- Route handlers --- */

/* --- Authenticated local MCP bridge (no shell, O_NOFOLLOW config) --- */

typedef struct dm_mcp_env_kv {
    char key[64];
    char val[256];
} dm_mcp_env_kv_t;

typedef struct dm_mcp_server_entry {
    char name[65];
    char command[DM_PATH_CAP];
    char args[DM_MAX_MCP_ARGS][256];
    size_t args_count;
    char cwd[DM_PATH_CAP];
    dm_mcp_env_kv_t env[DM_MAX_MCP_ENV];
    size_t env_count;
    int has_url;
    int disabled;
} dm_mcp_server_entry_t;

static int dm_is_valid_env_key(const char *k) {
    size_t i = 0u;
    if (!k || !k[0]) return 0;
    if (!((k[0] >= 'A' && k[0] <= 'Z') || (k[0] >= 'a' && k[0] <= 'z') || k[0] == '_')) {
        return 0;
    }
    for (i = 1u; k[i]; i++) {
        char c = k[i];
        if (!((c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z') ||
              (c >= '0' && c <= '9') || c == '_')) {
            return 0;
        }
        if (i >= 63u) return 0;
    }
    return 1;
}

static int dm_is_safe_abs_path(const char *p) {
    size_t i;
    if (!p || p[0] != '/') return 0;
    for (i = 0u; p[i]; i++) {
        unsigned char c = (unsigned char)p[i];
        if (c < 0x20u || c == 0x7fu) return 0;
        if (c == '.' && p[i + 1u] == '.') {
            if ((i == 0u || p[i - 1u] == '/') && (p[i + 2u] == '\0' || p[i + 2u] == '/')) {
                return 0;
            }
        }
    }
    return 1;
}

static const char *dm_path_basename(const char *p) {
    const char *sl;
    if (!p) return "";
    sl = strrchr(p, '/');
    return sl ? sl + 1 : p;
}

static int dm_json_skip_value(const char **pp, int depth) {
    const char *p = dm_skip_ws(*pp);
    if (depth > 16 || !*p) return -1;
    if (*p == '"') {
        p++;
        while (*p && *p != '"') {
            if (*p == '\\') {
                if (!p[1]) return -1;
                p += 2;
            } else {
                p++;
            }
        }
        if (*p != '"') return -1;
        *pp = p + 1;
        return 0;
    }
    if (*p == '{') {
        p++;
        for (;;) {
            p = dm_skip_ws(p);
            if (*p == '}') { *pp = p + 1; return 0; }
            if (*p != '"') return -1;
            if (dm_json_skip_value(&p, depth + 1) != 0) return -1;
            p = dm_skip_ws(p);
            if (*p != ':') return -1;
            p++;
            if (dm_json_skip_value(&p, depth + 1) != 0) return -1;
            p = dm_skip_ws(p);
            if (*p == ',') { p++; continue; }
            if (*p == '}') { *pp = p + 1; return 0; }
            return -1;
        }
    }
    if (*p == '[') {
        p++;
        for (;;) {
            p = dm_skip_ws(p);
            if (*p == ']') { *pp = p + 1; return 0; }
            if (dm_json_skip_value(&p, depth + 1) != 0) return -1;
            p = dm_skip_ws(p);
            if (*p == ',') { p++; continue; }
            if (*p == ']') { *pp = p + 1; return 0; }
            return -1;
        }
    }
    if (strncmp(p, "true", 4u) == 0) { *pp = p + 4; return 0; }
    if (strncmp(p, "false", 5u) == 0) { *pp = p + 5; return 0; }
    if (strncmp(p, "null", 4u) == 0) { *pp = p + 4; return 0; }
    if (*p == '-' || (*p >= '0' && *p <= '9')) {
        if (*p == '-') p++;
        if (*p < '0' || *p > '9') return -1;
        while (*p >= '0' && *p <= '9') p++;
        if (*p == '.') {
            p++;
            if (*p < '0' || *p > '9') return -1;
            while (*p >= '0' && *p <= '9') p++;
        }
        if (*p == 'e' || *p == 'E') {
            p++;
            if (*p == '+' || *p == '-') p++;
            if (*p < '0' || *p > '9') return -1;
            while (*p >= '0' && *p <= '9') p++;
        }
        *pp = p;
        return 0;
    }
    return -1;
}

static int dm_resolve_mcp_config_path(const dm_daemon_t *d, char out[DM_PATH_CAP]) {
    const char *home;
    if (d->cfg.mcp_config_path[0]) {
        if (!dm_is_safe_abs_path(d->cfg.mcp_config_path)) return -1;
        dm_copy_str(out, DM_PATH_CAP, d->cfg.mcp_config_path);
        return 0;
    }
    home = getenv("HOME");
    if (!home || !dm_is_safe_abs_path(home)) return -1;
    if (snprintf(out, DM_PATH_CAP, "%s/.gemini/config/mcp_config.json", home) >= (int)DM_PATH_CAP) {
        return -1;
    }
    return 0;
}

/* Returns: >= 0 server count (0 if ENOENT), -1 on security/parse failure */
static int dm_load_mcp_config(const dm_daemon_t *d, dm_mcp_server_entry_t *out_servers,
                              size_t max_servers, int *out_missing) {
    char path[DM_PATH_CAP];
    static char raw[DM_MCP_CONFIG_MAX_BYTES + 1u];
    struct stat st;
    int fd;
    size_t got = 0u;
    const char *p;
    size_t count = 0u;

    *out_missing = 0;
    if (dm_resolve_mcp_config_path(d, path) != 0) return -1;

    fd = open(path, O_RDONLY | O_NOFOLLOW);
    if (fd < 0) {
        if (errno == ENOENT) {
            *out_missing = 1;
            return 0;
        }
        return -1;
    }
    if (fstat(fd, &st) != 0 || !S_ISREG(st.st_mode) ||
        st.st_uid != geteuid() || (st.st_mode & 0022) != 0 ||
        st.st_size < 0 || (size_t)st.st_size > DM_MCP_CONFIG_MAX_BYTES) {
        close(fd);
        return -1;
    }
    while (got < (size_t)st.st_size) {
        ssize_t n = read(fd, raw + got, (size_t)st.st_size - got);
        if (n < 0) {
            if (errno == EINTR) continue;
            close(fd);
            dm_secure_zero(raw, got);
            return -1;
        }
        if (n == 0) break;
        got += (size_t)n;
    }
    close(fd);
    raw[got] = '\0';
    if (memchr(raw, '\0', got) != NULL) {
        dm_secure_zero(raw, got);
        return -1;
    }

    p = dm_json_find_key(raw, "mcpServers");
    if (!p) {
        dm_secure_zero(raw, got);
        return 0;
    }
    p = dm_skip_ws(p);
    if (*p != '{') {
        dm_secure_zero(raw, got);
        return -1;
    }
    p++;

    for (;;) {
        char sname[65];
        dm_mcp_server_entry_t *ent;
        p = dm_skip_ws(p);
        if (*p == '}') break;
        if (dm_json_parse_string_val(&p, sname, sizeof(sname)) != 0) {
            dm_secure_zero(raw, got);
            return -1;
        }
        p = dm_skip_ws(p);
        if (*p != ':') {
            dm_secure_zero(raw, got);
            return -1;
        }
        p = dm_skip_ws(p + 1);
        if (*p != '{') {
            if (dm_json_skip_value(&p, 1) != 0) {
                dm_secure_zero(raw, got);
                return -1;
            }
        } else {
            p++;
            ent = (count < max_servers && dm_is_safe_id(sname, 1u, 64u)) ? &out_servers[count] : NULL;
            if (ent) {
                memset(ent, 0, sizeof(*ent));
                dm_copy_str(ent->name, sizeof(ent->name), sname);
            }
            for (;;) {
                char key[64];
                p = dm_skip_ws(p);
                if (*p == '}') { p++; break; }
                if (dm_json_parse_string_val(&p, key, sizeof(key)) != 0) {
                    dm_secure_zero(raw, got);
                    return -1;
                }
                p = dm_skip_ws(p);
                if (*p != ':') {
                    dm_secure_zero(raw, got);
                    return -1;
                }
                p = dm_skip_ws(p + 1);

                if (ent && strcmp(key, "command") == 0 && *p == '"') {
                    if (dm_json_parse_string_val(&p, ent->command, sizeof(ent->command)) != 0) {
                        dm_secure_zero(raw, got);
                        return -1;
                    }
                } else if (ent && strcmp(key, "cwd") == 0 && *p == '"') {
                    if (dm_json_parse_string_val(&p, ent->cwd, sizeof(ent->cwd)) != 0) {
                        dm_secure_zero(raw, got);
                        return -1;
                    }
                } else if (ent && (strcmp(key, "url") == 0 || strcmp(key, "serverUrl") == 0) && *p == '"') {
                    char tmp_url[256];
                    if (dm_json_parse_string_val(&p, tmp_url, sizeof(tmp_url)) != 0) {
                        dm_secure_zero(raw, got);
                        return -1;
                    }
                    if (tmp_url[0]) ent->has_url = 1;
                    dm_secure_zero(tmp_url, sizeof(tmp_url));
                } else if (ent && strcmp(key, "disabled") == 0) {
                    if (strncmp(p, "true", 4u) == 0) { ent->disabled = 1; p += 4; }
                    else if (strncmp(p, "false", 5u) == 0) { ent->disabled = 0; p += 5; }
                    else if (dm_json_skip_value(&p, 2) != 0) {
                        dm_secure_zero(raw, got);
                        return -1;
                    }
                } else if (ent && strcmp(key, "args") == 0 && *p == '[') {
                    p++;
                    for (;;) {
                        p = dm_skip_ws(p);
                        if (*p == ']') { p++; break; }
                        if (ent->args_count < DM_MAX_MCP_ARGS && *p == '"') {
                            if (dm_json_parse_string_val(&p, ent->args[ent->args_count],
                                                         sizeof(ent->args[0])) != 0) {
                                dm_secure_zero(raw, got);
                                return -1;
                            }
                            ent->args_count++;
                        } else if (dm_json_skip_value(&p, 2) != 0) {
                            dm_secure_zero(raw, got);
                            return -1;
                        }
                        p = dm_skip_ws(p);
                        if (*p == ',') { p++; continue; }
                        if (*p == ']') { p++; break; }
                        dm_secure_zero(raw, got);
                        return -1;
                    }
                } else if (ent && strcmp(key, "env") == 0 && *p == '{') {
                    p++;
                    for (;;) {
                        char ek[64];
                        char ev[256];
                        p = dm_skip_ws(p);
                        if (*p == '}') { p++; break; }
                        if (dm_json_parse_string_val(&p, ek, sizeof(ek)) != 0) {
                            dm_secure_zero(raw, got);
                            return -1;
                        }
                        p = dm_skip_ws(p);
                        if (*p != ':') {
                            dm_secure_zero(raw, got);
                            return -1;
                        }
                        p = dm_skip_ws(p + 1);
                        if (*p == '"') {
                            if (dm_json_parse_string_val(&p, ev, sizeof(ev)) != 0) {
                                dm_secure_zero(ev, sizeof(ev));
                                dm_secure_zero(raw, got);
                                return -1;
                            }
                            if (ent->env_count < DM_MAX_MCP_ENV && dm_is_valid_env_key(ek)) {
                                dm_copy_str(ent->env[ent->env_count].key,
                                            sizeof(ent->env[0].key), ek);
                                dm_copy_str(ent->env[ent->env_count].val,
                                            sizeof(ent->env[0].val), ev);
                                ent->env_count++;
                            }
                            dm_secure_zero(ev, sizeof(ev));
                        } else if (dm_json_skip_value(&p, 2) != 0) {
                            dm_secure_zero(raw, got);
                            return -1;
                        }
                        p = dm_skip_ws(p);
                        if (*p == ',') { p++; continue; }
                        if (*p == '}') { p++; break; }
                        dm_secure_zero(raw, got);
                        return -1;
                    }
                } else if (dm_json_skip_value(&p, 2) != 0) {
                    dm_secure_zero(raw, got);
                    return -1;
                }
                p = dm_skip_ws(p);
                if (*p == ',') { p++; continue; }
                if (*p == '}') { p++; break; }
                dm_secure_zero(raw, got);
                return -1;
            }
            if (ent) count++;
        }
        p = dm_skip_ws(p);
        if (*p == ',') { p++; continue; }
        if (*p == '}') break;
        dm_secure_zero(raw, got);
        return -1;
    }

    dm_secure_zero(raw, got);
    return (int)count;
}

static int dm_resolve_mcp_exe(const char *cmd, char out[DM_PATH_CAP]) {
    struct stat st;
    const char *path_env;
    const char *p;

    if (!cmd || !cmd[0] || cmd[0] == '-') return -1;
    for (p = cmd; *p; p++) {
        unsigned char c = (unsigned char)*p;
        if (c < 0x20u || c == 0x7fu) return -1;
    }

    if (strchr(cmd, '/') != NULL) {
        if (!dm_is_safe_abs_path(cmd)) return -1;
        if (stat(cmd, &st) != 0 || !S_ISREG(st.st_mode) || access(cmd, X_OK) != 0) return -1;
        dm_copy_str(out, DM_PATH_CAP, cmd);
        return 0;
    }

    path_env = getenv("PATH");
    if (!path_env || !path_env[0]) path_env = "/usr/local/bin:/usr/bin:/bin";
    p = path_env;
    while (*p) {
        const char *sep = strchr(p, ':');
        size_t dlen = sep ? (size_t)(sep - p) : strlen(p);
        if (dlen > 0u && dlen < DM_PATH_CAP && p[0] == '/') {
            char dir[DM_PATH_CAP];
            char cand[DM_PATH_CAP];
            memcpy(dir, p, dlen);
            dir[dlen] = '\0';
            if (dm_is_safe_abs_path(dir) &&
                snprintf(cand, sizeof(cand), "%s/%s", dir, cmd) < (int)sizeof(cand)) {
                if (stat(cand, &st) == 0 && S_ISREG(st.st_mode) && access(cand, X_OK) == 0) {
                    dm_copy_str(out, DM_PATH_CAP, cand);
                    return 0;
                }
            }
        }
        if (!sep) break;
        p = sep + 1;
    }
    return -1;
}

static void dm_redact_mcp_secrets(char *buf, size_t cap, const dm_mcp_server_entry_t *ent) {
    static const char mask[] = "[REDACTED]";
    size_t i;
    for (i = 0u; i < ent->env_count; i++) {
        size_t slen = strlen(ent->env[i].val);
        char *hit;
        if (slen < 6u) continue;
        while ((hit = strstr(buf, ent->env[i].val)) != NULL) {
            size_t blen = strlen(buf);
            size_t mlen = sizeof(mask) - 1u;
            size_t tail = strlen(hit + slen);
            if (blen - slen + mlen >= cap) {
                /* Overwrite in-place when buffer cannot grow */
                size_t k;
                for (k = 0u; k < slen; k++) hit[k] = '*';
                break;
            }
            memmove(hit + mlen, hit + slen, tail + 1u);
            memcpy(hit, mask, mlen);
        }
    }
}

static int dm_is_safe_mcp_method(const char *m) {
    size_t i;
    if (!m || !m[0]) return 0;
    for (i = 0u; m[i]; i++) {
        unsigned char c = (unsigned char)m[i];
        if (!((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') ||
              (c >= '0' && c <= '9') || c == '_' || c == '.' ||
              c == '/' || c == ':' || c == '-')) {
            return 0;
        }
        if (i >= 127u) return 0;
    }
    return 1;
}

static void dm_handle_mcp_discover(dm_daemon_t *d, dm_conn_t *c, const char *allow_origin) {
    static dm_mcp_server_entry_t servers[DM_MAX_MCP_SERVERS];
    int missing = 0;
    int count;
    char body[8192];
    size_t pos = 0u;
    int i;

    count = dm_load_mcp_config(d, servers, DM_MAX_MCP_SERVERS, &missing);
    if (count < 0) {
        dm_secure_zero(servers, sizeof(servers));
        dm_set_error(c, 403, allow_origin, NULL, "mcp_config_rejected");
        return;
    }

    (void)dm_buf_append(body, sizeof(body), &pos, "{\"ok\":true,\"available\":true,\"servers\":[");
    for (i = 0; i < count; i++) {
        const dm_mcp_server_entry_t *s = &servers[i];
        char esc_name[140];
        char esc_cmd[140];
        char exe_path[DM_PATH_CAP];
        const char *transport = s->has_url ? "http" : "stdio";
        int avail = 0;
        if (!s->disabled) {
            if (s->has_url) avail = 1;
            else if (s->command[0] && dm_resolve_mcp_exe(s->command, exe_path) == 0) avail = 1;
        }
        dm_json_escape(s->name, esc_name, sizeof(esc_name));
        dm_json_escape(s->has_url ? "" : dm_path_basename(s->command), esc_cmd, sizeof(esc_cmd));
        if (dm_buf_append(body, sizeof(body), &pos,
                          "%s{\"name\":\"%s\",\"transport\":\"%s\",\"available\":%s,"
                          "\"command\":\"%s\",\"hasEnv\":%s,\"argsCount\":%zu}",
                          i == 0 ? "" : ",",
                          esc_name, transport, avail ? "true" : "false",
                          esc_cmd, s->env_count > 0u ? "true" : "false",
                          s->args_count) != 0) {
            break;
        }
    }
    (void)dm_buf_append(body, sizeof(body), &pos, "]}");
    dm_secure_zero(servers, sizeof(servers));
    dm_set_json(c, 200, allow_origin, NULL, body);
}

static void dm_close_child_fds(void) {
    int fd;
    for (fd = 3; fd < 1024; fd++) {
        (void)close(fd);
    }
}

static int dm_build_mcp_envp(const dm_mcp_server_entry_t *ent, char store[DM_MAX_MCP_ENV + 8u][328],
                             char *envp[DM_MAX_MCP_ENV + 9u]) {
    static const char *const base_keys[] = { "PATH", "HOME", "USER", "LANG", "TMPDIR", NULL };
    size_t n = 0u;
    size_t i;

    for (i = 0u; base_keys[i]; i++) {
        const char *v = getenv(base_keys[i]);
        if (!v) continue;
        if (snprintf(store[n], sizeof(store[0]), "%s=%s", base_keys[i], v) < (int)sizeof(store[0])) {
            envp[n] = store[n];
            n++;
        }
    }
    for (i = 0u; i < ent->env_count && n < DM_MAX_MCP_ENV + 8u; i++) {
        size_t j;
        int replaced = 0;
        size_t klen = strlen(ent->env[i].key);
        if (snprintf(store[n], sizeof(store[0]), "%s=%s",
                     ent->env[i].key, ent->env[i].val) >= (int)sizeof(store[0])) {
            continue;
        }
        for (j = 0u; j < n; j++) {
            if (strncmp(store[j], ent->env[i].key, klen) == 0 && store[j][klen] == '=') {
                dm_copy_str(store[j], sizeof(store[0]), store[n]);
                replaced = 1;
                break;
            }
        }
        if (!replaced) {
            envp[n] = store[n];
            n++;
        }
    }
    envp[n] = NULL;
    return (int)n;
}

static void dm_reap_child(pid_t pid) {
    int status = 0;
    int tries;
    if (pid <= 0) return;
    if (waitpid(pid, &status, WNOHANG) == pid) return;
    (void)kill(pid, SIGTERM);
    for (tries = 0; tries < 15; tries++) {
        if (waitpid(pid, &status, WNOHANG) == pid) return;
        {
            struct pollfd dummy;
            (void)poll(&dummy, 0, 10);
        }
    }
    (void)kill(pid, SIGKILL);
    (void)waitpid(pid, &status, 0);
}

static void dm_handle_mcp_call(dm_daemon_t *d, dm_conn_t *c, const dm_http_req_t *req,
                               const char *allow_origin) {
    static dm_mcp_server_entry_t servers[DM_MAX_MCP_SERVERS];
    static char body_str[DM_MAX_BODY_BYTES + 1u];
    static char rpc_req[DM_MAX_BODY_BYTES + 256u];
    static char rpc_resp[DM_MAX_MCP_RESP_BYTES + 1u];
    static char env_store[DM_MAX_MCP_ENV + 8u][328];
    static char out_buf[DM_MAX_RESP_BYTES];
    char *envp[DM_MAX_MCP_ENV + 9u];
    char *argv[DM_MAX_MCP_ARGS + 2u];
    char server_name[65];
    char method_name[128];
    char exe_path[DM_PATH_CAP];
    char esc_name[140];
    int missing = 0;
    int count;
    int found = -1;
    int i;
    int in_pipe[2] = { -1, -1 };
    int out_pipe[2] = { -1, -1 };
    pid_t pid;
    size_t rpc_len = 0u;
    size_t got = 0u;
    size_t sent = 0u;
    int64_t deadline_ms;
    struct timespec ts;
    const char *p;
    const char *nl;

    /* Strict CSRF gate in addition to bearer auth */
    if (!dm_verify_csrf(d, req->csrf) ||
        (req->sec_fetch_site[0] &&
         dm_strcasecmp(req->sec_fetch_site, "same-origin") != 0 &&
         dm_strcasecmp(req->sec_fetch_site, "none") != 0)) {
        dm_set_error(c, 403, allow_origin, NULL, "csrf_required");
        return;
    }

    if (req->body_len == 0u || req->body_len > DM_MAX_BODY_BYTES) {
        dm_set_error(c, 400, allow_origin, NULL, "invalid_body");
        return;
    }
    memcpy(body_str, req->body, req->body_len);
    body_str[req->body_len] = '\0';

    if (dm_json_get_string(body_str, "server", server_name, sizeof(server_name)) != 0 ||
        !dm_is_safe_id(server_name, 1u, 64u)) {
        dm_set_error(c, 400, allow_origin, NULL, "invalid_server");
        return;
    }

    /* Build JSON-RPC 2.0 request line */
    p = dm_json_find_key(body_str, "request");
    if (p && *p == '{') {
        const char *end = p;
        size_t rlen;
        if (dm_json_skip_value(&end, 1) != 0) {
            dm_set_error(c, 400, allow_origin, NULL, "invalid_jsonrpc");
            return;
        }
        rlen = (size_t)(end - p);
        if (rlen + 2u >= sizeof(rpc_req)) {
            dm_set_error(c, 413, allow_origin, NULL, "payload_too_large");
            return;
        }
        memcpy(rpc_req, p, rlen);
        rpc_req[rlen] = '\0';
        if (dm_json_get_string(rpc_req, "method", method_name, sizeof(method_name)) != 0 ||
            !dm_is_safe_mcp_method(method_name)) {
            dm_set_error(c, 400, allow_origin, NULL, "invalid_method");
            return;
        }
        rpc_req[rlen] = '\n';
        rpc_req[rlen + 1u] = '\0';
        rpc_len = rlen + 1u;
    } else {
        int64_t id_val = 1;
        const char *params = dm_json_find_key(body_str, "params");
        char params_buf[DM_MAX_BODY_BYTES];
        size_t plen = 2u;
        char esc_method[260];
        memcpy(params_buf, "{}", 3u);
        if (dm_json_get_string(body_str, "method", method_name, sizeof(method_name)) != 0 ||
            !dm_is_safe_mcp_method(method_name)) {
            dm_set_error(c, 400, allow_origin, NULL, "invalid_method");
            return;
        }
        (void)dm_json_get_int(body_str, "id", &id_val);
        if (params) {
            const char *pend = params;
            if (dm_json_skip_value(&pend, 1) != 0) {
                dm_set_error(c, 400, allow_origin, NULL, "invalid_params");
                return;
            }
            plen = (size_t)(pend - params);
            if (plen >= sizeof(params_buf)) {
                dm_set_error(c, 413, allow_origin, NULL, "payload_too_large");
                return;
            }
            memcpy(params_buf, params, plen);
            params_buf[plen] = '\0';
        }
        dm_json_escape(method_name, esc_method, sizeof(esc_method));
        if (dm_buf_append(rpc_req, sizeof(rpc_req), &rpc_len,
                          "{\"jsonrpc\":\"2.0\",\"id\":%lld,\"method\":\"%s\",\"params\":%s}\n",
                          (long long)id_val, esc_method, params_buf) != 0) {
            dm_set_error(c, 413, allow_origin, NULL, "payload_too_large");
            return;
        }
    }

    count = dm_load_mcp_config(d, servers, DM_MAX_MCP_SERVERS, &missing);
    if (count < 0) {
        dm_secure_zero(servers, sizeof(servers));
        dm_set_error(c, 403, allow_origin, NULL, "mcp_config_rejected");
        return;
    }
    for (i = 0; i < count; i++) {
        if (strcmp(servers[i].name, server_name) == 0) {
            found = i;
            break;
        }
    }
    if (found < 0) {
        dm_secure_zero(servers, sizeof(servers));
        dm_set_error(c, 404, allow_origin, NULL, "mcp_server_not_found");
        return;
    }
    if (servers[found].disabled) {
        dm_secure_zero(servers, sizeof(servers));
        dm_set_error(c, 403, allow_origin, NULL, "mcp_server_disabled");
        return;
    }
    if (servers[found].has_url) {
        dm_secure_zero(servers, sizeof(servers));
        dm_set_error(c, 400, allow_origin, NULL, "mcp_server_not_stdio");
        return;
    }
    if (dm_resolve_mcp_exe(servers[found].command, exe_path) != 0) {
        dm_secure_zero(servers, sizeof(servers));
        dm_set_error(c, 502, allow_origin, NULL, "mcp_executable_missing");
        return;
    }
    if (servers[found].cwd[0]) {
        struct stat cst;
        if (!dm_is_safe_abs_path(servers[found].cwd) ||
            stat(servers[found].cwd, &cst) != 0 || !S_ISDIR(cst.st_mode)) {
            dm_secure_zero(servers, sizeof(servers));
            dm_set_error(c, 403, allow_origin, NULL, "mcp_cwd_rejected");
            return;
        }
    }

    if (pipe(in_pipe) != 0 || pipe(out_pipe) != 0) {
        if (in_pipe[0] >= 0) { close(in_pipe[0]); close(in_pipe[1]); }
        if (out_pipe[0] >= 0) { close(out_pipe[0]); close(out_pipe[1]); }
        dm_secure_zero(servers, sizeof(servers));
        dm_set_error(c, 500, allow_origin, NULL, "pipe_failed");
        return;
    }

    argv[0] = exe_path;
    for (i = 0; i < (int)servers[found].args_count; i++) {
        argv[i + 1] = servers[found].args[i];
    }
    argv[servers[found].args_count + 1u] = NULL;
    (void)dm_build_mcp_envp(&servers[found], env_store, envp);

    pid = fork();
    if (pid < 0) {
        close(in_pipe[0]); close(in_pipe[1]);
        close(out_pipe[0]); close(out_pipe[1]);
        dm_secure_zero(env_store, sizeof(env_store));
        dm_secure_zero(servers, sizeof(servers));
        dm_set_error(c, 500, allow_origin, NULL, "fork_failed");
        return;
    }
    if (pid == 0) {
        int devnull;
        (void)dup2(in_pipe[0], STDIN_FILENO);
        (void)dup2(out_pipe[1], STDOUT_FILENO);
        devnull = open("/dev/null", O_WRONLY);
        if (devnull >= 0) {
            (void)dup2(devnull, STDERR_FILENO);
            if (devnull > 2) close(devnull);
        }
        dm_close_child_fds();
        if (servers[found].cwd[0] && chdir(servers[found].cwd) != 0) {
            _exit(126);
        }
        (void)execve(exe_path, argv, envp);
        _exit(127);
    }

    close(in_pipe[0]);
    close(out_pipe[1]);
    (void)dm_set_nonblock_cloexec(in_pipe[1]);
    (void)dm_set_nonblock_cloexec(out_pipe[0]);

    (void)clock_gettime(CLOCK_MONOTONIC, &ts);
    deadline_ms = (int64_t)ts.tv_sec * 1000LL + (int64_t)(ts.tv_nsec / 1000000L) + DM_MCP_CALL_TIMEOUT_MS;

    while (sent < rpc_len) {
        struct pollfd pfd;
        int64_t now_ms;
        int wait_ms;
        ssize_t w;
        (void)clock_gettime(CLOCK_MONOTONIC, &ts);
        now_ms = (int64_t)ts.tv_sec * 1000LL + (int64_t)(ts.tv_nsec / 1000000L);
        wait_ms = (int)(deadline_ms - now_ms);
        if (wait_ms <= 0) break;
        pfd.fd = in_pipe[1];
        pfd.events = POLLOUT;
        pfd.revents = 0;
        if (poll(&pfd, 1, wait_ms) <= 0) break;
        w = write(in_pipe[1], rpc_req + sent, rpc_len - sent);
        if (w < 0) {
            if (errno == EINTR || errno == EAGAIN || errno == EWOULDBLOCK) continue;
            break;
        }
        if (w == 0) break;
        sent += (size_t)w;
    }
    close(in_pipe[1]);

    while (got < DM_MAX_MCP_RESP_BYTES) {
        struct pollfd pfd;
        int64_t now_ms;
        int wait_ms;
        ssize_t r;
        (void)clock_gettime(CLOCK_MONOTONIC, &ts);
        now_ms = (int64_t)ts.tv_sec * 1000LL + (int64_t)(ts.tv_nsec / 1000000L);
        wait_ms = (int)(deadline_ms - now_ms);
        if (wait_ms <= 0) break;
        pfd.fd = out_pipe[0];
        pfd.events = POLLIN;
        pfd.revents = 0;
        if (poll(&pfd, 1, wait_ms) <= 0) break;
        r = read(out_pipe[0], rpc_resp + got, DM_MAX_MCP_RESP_BYTES - got);
        if (r < 0) {
            if (errno == EINTR || errno == EAGAIN || errno == EWOULDBLOCK) continue;
            break;
        }
        if (r == 0) break;
        got += (size_t)r;
        rpc_resp[got] = '\0';
        if (memchr(rpc_resp, '\n', got) != NULL) break;
    }
    close(out_pipe[0]);
    dm_reap_child(pid);
    dm_secure_zero(env_store, sizeof(env_store));

    if (got == 0u) {
        dm_secure_zero(servers, sizeof(servers));
        dm_set_error(c, 502, allow_origin, NULL, "mcp_no_response");
        return;
    }
    rpc_resp[got] = '\0';
    nl = strchr(rpc_resp, '\n');
    if (nl) {
        got = (size_t)(nl - rpc_resp);
        rpc_resp[got] = '\0';
    }
    while (got > 0u && (rpc_resp[got - 1u] == '\r' || rpc_resp[got - 1u] == ' ' || rpc_resp[got - 1u] == '\t')) {
        rpc_resp[--got] = '\0';
    }

    dm_redact_mcp_secrets(rpc_resp, sizeof(rpc_resp), &servers[found]);
    dm_secure_zero(servers, sizeof(servers));

    {
        const char *vp = dm_skip_ws(rpc_resp);
        if ((*vp != '{' && *vp != '[') || dm_json_skip_value(&vp, 1) != 0) {
            dm_secure_zero(rpc_resp, sizeof(rpc_resp));
            dm_set_error(c, 502, allow_origin, NULL, "mcp_bad_response");
            return;
        }
    }

    dm_json_escape(server_name, esc_name, sizeof(esc_name));
    {
        size_t opos = 0u;
        if (dm_buf_append(out_buf, sizeof(out_buf), &opos,
                          "{\"ok\":true,\"server\":\"%s\",\"response\":%s}",
                          esc_name, rpc_resp) != 0) {
            dm_secure_zero(rpc_resp, sizeof(rpc_resp));
            dm_set_error(c, 502, allow_origin, NULL, "response_too_large");
            return;
        }
    }
    dm_secure_zero(rpc_resp, sizeof(rpc_resp));
    dm_set_json(c, 200, allow_origin, NULL, out_buf);
    dm_secure_zero(out_buf, sizeof(out_buf));
}

static void dm_handle_request(dm_daemon_t *d, dm_conn_t *c, const dm_http_req_t *req) {
    const char *allow_origin = NULL;
    int64_t now = dm_now_sec();

    /* Strict Host allowlist blocks DNS rebinding */
    if (req->has_host && !dm_is_allowed_host(req->host, d->cfg.listen_host)) {
        dm_set_error(c, 403, NULL, NULL, "host_forbidden");
        return;
    }

    /* Strict Origin allowlist */
    if (req->has_origin) {
        if (!dm_is_allowed_origin(req->origin)) {
            dm_set_error(c, 403, NULL, NULL, "origin_forbidden");
            return;
        }
        allow_origin = req->origin;
    }

    /* Never accept ?token= in URLs */
    if (dm_query_has_token_param(req->query)) {
        dm_set_error(c, 401, allow_origin, NULL, "query_token_rejected");
        return;
    }

    /* CORS preflight */
    if (strcmp(req->method, "OPTIONS") == 0) {
        const char *cors =
            "Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS\r\n"
            "Access-Control-Allow-Headers: Authorization, Content-Type, X-CSG-Chain-Token, X-CSG-CSRF\r\n"
            "Access-Control-Max-Age: 600\r\n";
        dm_set_response(c, 204, NULL, allow_origin, cors, NULL, 0u);
        return;
    }

    /* Minimal unauthenticated liveness endpoints */
    if (strcmp(req->method, "GET") == 0 &&
        (strcmp(req->path, "/v1/sync/health") == 0 || strcmp(req->path, "/api/health") == 0)) {
        dm_set_json(c, 200, allow_origin, NULL,
                    "{\"ok\":true,\"service\":\"darkmatter-daemon\"}");
        return;
    }

    /* Rate-limited QR / phrase redemption (burns single-use code, returns persistent token) */
    if (strcmp(req->method, "POST") == 0 &&
        (strcmp(req->path, "/api/sync/qr-redeem") == 0 ||
         strcmp(req->path, "/v1/trust/qr-redeem") == 0)) {
        int64_t retry_after = 0;
        char body_str[DM_MAX_BODY_BYTES + 1u];
        char code_str[128];
        char phrase_str[512];
        char dev_id[DM_DEVICE_ID_CAP];
        char token[DM_TOKEN_CAP];
        char esc_dev[DM_DEVICE_ID_CAP * 2u];
        char esc_chain[DM_CHAIN_ID_CAP * 2u];
        char resp[1024];
        size_t i;
        int matched = -1;
        int has_code = 0;
        int has_phrase = 0;
        uint8_t input_hash[DM_SHA256_LEN];

        if (dm_rate_is_locked(d, c->peer_ip, now, &retry_after)) {
            char hdr[64];
            (void)snprintf(hdr, sizeof(hdr), "Retry-After: %lld\r\n", (long long)(retry_after > 0 ? retry_after : 1));
            dm_set_error(c, 429, allow_origin, hdr, "rate_limited");
            return;
        }

        dm_purge_expired_qr(d, now);

        /* Reject bad explicit auth header as a failure too */
        if (req->auth_token[0] && !dm_verify_token(d, req->auth_token)) {
            dm_rate_record_failure(d, c->peer_ip, now);
            dm_set_error(c, 401, allow_origin, NULL, "invalid_token");
            return;
        }

        if (req->body_len == 0u || req->body_len > DM_MAX_BODY_BYTES) {
            dm_rate_record_failure(d, c->peer_ip, now);
            dm_set_error(c, 401, allow_origin, NULL, "invalid_or_expired_enrollment");
            return;
        }
        memcpy(body_str, req->body, req->body_len);
        body_str[req->body_len] = '\0';

        code_str[0] = '\0';
        phrase_str[0] = '\0';
        dev_id[0] = '\0';

        if (dm_json_get_string(body_str, "enroll_code", code_str, sizeof(code_str)) == 0 ||
            dm_json_get_string(body_str, "code", code_str, sizeof(code_str)) == 0) {
            size_t clen = strlen(code_str);
            dm_ascii_lower_buf(code_str, code_str, clen);
            if (clen == 32u && dm_is_lower_hex_str(code_str, 32u)) {
                has_code = 1;
                dm_sha256((const uint8_t *)code_str, clen, input_hash);
            }
        }
        if (!has_code) {
            if (dm_json_get_words_phrase(body_str, "words", phrase_str, sizeof(phrase_str)) == 0 ||
                dm_json_get_words_phrase(body_str, "phrase", phrase_str, sizeof(phrase_str)) == 0) {
                has_phrase = 1;
                dm_sha256((const uint8_t *)phrase_str, strlen(phrase_str), input_hash);
            }
        }

        if (has_code || has_phrase) {
            for (i = 0u; i < DM_MAX_PENDING_QR; i++) {
                if (!d->pending_qr[i].active) continue;
                if (has_code && dm_consttime_eq(input_hash, d->pending_qr[i].code_hash, DM_SHA256_LEN)) {
                    matched = (int)i;
                } else if (has_phrase && dm_consttime_eq(input_hash, d->pending_qr[i].words_hash, DM_SHA256_LEN)) {
                    matched = (int)i;
                }
            }
        }

        dm_secure_zero(input_hash, sizeof(input_hash));
        dm_secure_zero(code_str, sizeof(code_str));
        dm_secure_zero(phrase_str, sizeof(phrase_str));

        if (matched < 0) {
            dm_rate_record_failure(d, c->peer_ip, now);
            dm_set_error(c, 401, allow_origin, NULL, "invalid_or_expired_enrollment");
            return;
        }

        /* Burn single-use enrollment slot immediately */
        dm_secure_zero(&d->pending_qr[matched], sizeof(d->pending_qr[matched]));
        dm_rate_record_success(d, c->peer_ip);

        if (dm_json_get_string(body_str, "device_id", dev_id, sizeof(dev_id)) != 0 ||
            !dm_is_safe_id(dev_id, 1u, DM_DEVICE_ID_CAP - 1u)) {
            uint8_t rbytes[6];
            char rhex[13];
            if (dm_csprng_bytes(rbytes, sizeof(rbytes)) != 0) {
                dm_set_error(c, 500, allow_origin, NULL, "rng_failed");
                return;
            }
            dm_hex_encode(rbytes, sizeof(rbytes), rhex);
            (void)snprintf(dev_id, sizeof(dev_id), "dev-%s", rhex);
        }

        if (dm_mint_device_token(d, dev_id, now, token) != 0) {
            dm_set_error(c, 500, allow_origin, NULL, "token_mint_failed");
            return;
        }

        dm_json_escape(dev_id, esc_dev, sizeof(esc_dev));
        dm_json_escape(d->chain_id, esc_chain, sizeof(esc_chain));
        (void)snprintf(resp, sizeof(resp),
                       "{\"ok\":true,\"state\":\"trusted\",\"device_id\":\"%s\","
                       "\"token\":\"%s\",\"chainId\":\"%s\"}",
                       esc_dev, token, esc_chain);
        dm_secure_zero(token, sizeof(token));
        dm_set_json(c, 200, allow_origin, NULL, resp);
        dm_secure_zero(resp, sizeof(resp));

        {
            char ev[256];
            (void)snprintf(ev, sizeof(ev), "{\"device_id\":\"%s\",\"ts\":%lld}", esc_dev, (long long)now);
            dm_sse_broadcast(d, "device_enrolled", ev);
        }
        return;
    }

    /* QR mint: requires valid auth OR (local loopback + X-CSG-CSRF: 1 + same/absent Origin) */
    if (strcmp(req->method, "POST") == 0 &&
        (strcmp(req->path, "/api/sync/qr-code") == 0 ||
         strcmp(req->path, "/v1/sync/qr-code") == 0)) {
        int authed = req->auth_token[0] ? dm_verify_token(d, req->auth_token) : 0;
        int origin_ok_for_mint = (!req->has_origin ||
                                  dm_is_same_loopback_origin(req->origin, d->cfg.listen_host, d->bound_port));
        int fetch_site_ok = (!req->sec_fetch_site[0] ||
                             dm_strcasecmp(req->sec_fetch_site, "same-origin") == 0 ||
                             dm_strcasecmp(req->sec_fetch_site, "none") == 0);
        int local_csrf = (c->is_loopback && dm_verify_csrf(d, req->csrf) && fetch_site_ok);
        int64_t ttl = DM_QR_TTL_DEFAULT_SEC;
        uint8_t seed_bytes[32];
        uint8_t code_bytes[16];
        char seed_hex[65];
        char code_hex[33];
        const char *words[25];
        char phrase[512];
        char words_json[768];
        char esc_chain[DM_CHAIN_ID_CAP * 2u];
        char esc_host[DM_HOST_CAP * 2u];
        char resp[2560];
        size_t i, slot = 0u, wpos = 0u;
        int64_t oldest_ts = now;

        if (!authed && local_csrf && !origin_ok_for_mint) {
            dm_set_error(c, 403, NULL, NULL, "origin_forbidden");
            return;
        }
        if (!authed && !local_csrf) {
            dm_set_error(c, 401, allow_origin, NULL, "unauthorized");
            return;
        }

        dm_purge_expired_qr(d, now);

        if (req->body_len > 0u && req->body_len <= 4096u) {
            char btmp[4097];
            int64_t req_ttl = 0;
            memcpy(btmp, req->body, req->body_len);
            btmp[req->body_len] = '\0';
            if (dm_json_get_int(btmp, "ttl_sec", &req_ttl) == 0) {
                if (req_ttl < DM_QR_TTL_MIN_SEC) ttl = DM_QR_TTL_MIN_SEC;
                else if (req_ttl > DM_QR_TTL_MAX_SEC) ttl = DM_QR_TTL_MAX_SEC;
                else ttl = req_ttl;
            }
        }

        if (dm_csprng_bytes(seed_bytes, sizeof(seed_bytes)) != 0 ||
            dm_csprng_bytes(code_bytes, sizeof(code_bytes)) != 0) {
            dm_set_error(c, 500, allow_origin, NULL, "rng_failed");
            return;
        }
        dm_hex_encode(seed_bytes, sizeof(seed_bytes), seed_hex);
        dm_hex_encode(code_bytes, sizeof(code_bytes), code_hex);
        dm_secure_zero(seed_bytes, sizeof(seed_bytes));
        dm_secure_zero(code_bytes, sizeof(code_bytes));

        dm_derive_sync_words(seed_hex, code_hex, words, phrase);

        /* Store ONLY SHA-256 hashes of the code and phrase */
        for (i = 0u; i < DM_MAX_PENDING_QR; i++) {
            if (!d->pending_qr[i].active) {
                slot = i;
                break;
            }
            if (d->pending_qr[i].created_at <= oldest_ts) {
                oldest_ts = d->pending_qr[i].created_at;
                slot = i;
            }
        }
        dm_secure_zero(&d->pending_qr[slot], sizeof(d->pending_qr[slot]));
        d->pending_qr[slot].active = 1;
        dm_sha256((const uint8_t *)code_hex, 32u, d->pending_qr[slot].code_hash);
        dm_sha256((const uint8_t *)phrase, strlen(phrase), d->pending_qr[slot].words_hash);
        d->pending_qr[slot].created_at = now;
        d->pending_qr[slot].exp = now + ttl;

        words_json[0] = '\0';
        for (i = 0u; i < 25u; i++) {
            (void)dm_buf_append(words_json, sizeof(words_json), &wpos,
                                "%s\"%s\"", i == 0u ? "" : ",", words[i]);
        }
        dm_json_escape(d->chain_id, esc_chain, sizeof(esc_chain));
        dm_json_escape(d->cfg.listen_host, esc_host, sizeof(esc_host));

        (void)snprintf(resp, sizeof(resp),
                       "{\"ok\":true,\"enroll_code\":\"%s\",\"exp\":%lld,\"ttl_sec\":%lld,"
                       "\"chainId\":\"%s\",\"uri\":\"darkmatter://sync?code=%s&hub=%s:%u\","
                       "\"words\":[%s],\"phrase\":\"%s\","
                       "\"payload\":{\"v\":2,\"host\":\"%s:%u\",\"chain_seed\":\"%s\","
                       "\"enroll_code\":\"%s\",\"exp\":%lld}}",
                       code_hex, (long long)(now + ttl), (long long)ttl,
                       esc_chain, code_hex, esc_host, (unsigned)d->bound_port,
                       words_json, phrase,
                       esc_host, (unsigned)d->bound_port, seed_hex,
                       code_hex, (long long)(now + ttl));

        dm_secure_zero(seed_hex, sizeof(seed_hex));
        dm_secure_zero(code_hex, sizeof(code_hex));
        dm_secure_zero(phrase, sizeof(phrase));
        dm_set_json(c, 200, allow_origin, NULL, resp);
        dm_secure_zero(resp, sizeof(resp));
        return;
    }

    /* ALL remaining routes require valid enrolled bearer / chain token */
    if (!req->auth_token[0] || !dm_verify_token(d, req->auth_token)) {
        dm_set_error(c, 401, allow_origin, NULL, "unauthorized");
        return;
    }

    /* Session discovery (merges reachable patched Antigravity hub) */
    if (strcmp(req->method, "GET") == 0 &&
        (strcmp(req->path, "/v1/sync/sessions") == 0 ||
         strcmp(req->path, "/api/sync/sessions") == 0)) {
        char esc_name[DM_NAME_CAP * 2u];
        char esc_chain[DM_CHAIN_ID_CAP * 2u];
        char hub_items[4096];
        char self_id[80];
        char body[8192];
        int hub_ok;

        dm_json_escape(d->cfg.session_name, esc_name, sizeof(esc_name));
        dm_json_escape(d->chain_id, esc_chain, sizeof(esc_chain));
        (void)snprintf(self_id, sizeof(self_id), "dm-%.16s", esc_chain);

        hub_ok = dm_probe_ag_hub_sessions(d, hub_items, sizeof(hub_items));

        (void)snprintf(body, sizeof(body),
                       "{\"ok\":true,\"id\":\"%s\",\"kind\":\"darkmatter-daemon\","
                       "\"name\":\"%s\",\"version\":\"%s\","
                       "\"capabilities\":[\"sync\",\"qr\",\"terminal\",\"firejail\",\"voice\",\"ag-bridge\",\"realtime-ipc\"],"
                       "\"chainId\":\"%s\",\"ts\":%lld,\"agHubReachable\":%s,"
                       "\"agIpcConnected\":%s,\"syncRev\":%llu,"
                       "\"ipcTransport\":\"unix-so_peercred-hmac\","
                       "\"sessions\":[{\"id\":\"%s\",\"kind\":\"darkmatter-daemon\","
                       "\"name\":\"%s\",\"version\":\"%s\","
                       "\"capabilities\":[\"sync\",\"qr\",\"terminal\",\"firejail\",\"voice\",\"ag-bridge\",\"realtime-ipc\"],"
                       "\"chainId\":\"%s\",\"agIpcConnected\":%s,\"syncRev\":%llu,\"ts\":%lld}%s%s]}",
                       self_id, esc_name, DM_DAEMON_VERSION, esc_chain, (long long)now,
                       hub_ok ? "true" : "false",
                       (d->rt && d->rt->ag_ipc_connected) ? "true" : "false",
                       (unsigned long long)(d->rt ? d->rt->sync_rev : 0u),
                       self_id, esc_name, DM_DAEMON_VERSION, esc_chain,
                       (d->rt && d->rt->ag_ipc_connected) ? "true" : "false",
                       (unsigned long long)(d->rt ? d->rt->sync_rev : 0u),
                       (long long)now,
                       hub_items[0] ? "," : "", hub_items);
        dm_set_json(c, 200, allow_origin, NULL, body);
        return;
    }

    /* Real-time Antigravity snapshot */
    if (strcmp(req->method, "GET") == 0 &&
        (strcmp(req->path, "/v1/sync/snapshot") == 0 ||
         strcmp(req->path, "/api/sync/snapshot") == 0)) {
        char esc_chain[DM_CHAIN_ID_CAP * 2u];
        size_t cap;
        char *body;
        int m;
        const char *snap = (d->rt && d->rt->snapshot_len > 0u) ? d->rt->snapshot : "null";
        size_t snap_len = (d->rt && d->rt->snapshot_len > 0u) ? d->rt->snapshot_len : 4u;

        dm_json_escape(d->chain_id, esc_chain, sizeof(esc_chain));
        cap = snap_len + 384u;
        body = (char *)malloc(cap);
        if (!body) {
            dm_set_error(c, 500, allow_origin, NULL, "out_of_memory");
            return;
        }
        m = snprintf(body, cap,
                     "{\"ok\":true,\"chainId\":\"%s\",\"rev\":%llu,"
                     "\"agIpcConnected\":%s,\"agIpcPid\":%d,"
                     "\"lastEventTs\":%lld,\"snapshotTs\":%lld,\"snapshot\":%s}",
                     esc_chain,
                     (unsigned long long)(d->rt ? d->rt->sync_rev : 0u),
                     (d->rt && d->rt->ag_ipc_connected) ? "true" : "false",
                     (int)(d->rt ? d->rt->ag_ipc_pid : 0),
                     (long long)(d->rt ? d->rt->last_event_ts : 0),
                     (long long)(d->rt ? d->rt->snapshot_ts : 0),
                     snap);
        if (m > 0 && (size_t)m < cap) {
            dm_set_response_dyn(c, 200, "application/json; charset=utf-8",
                                allow_origin, NULL, body, (size_t)m);
        } else {
            dm_set_error(c, 500, allow_origin, NULL, "encode_failed");
        }
        free(body);
        return;
    }

    /* Bidirectional command relay from web/phone -> Antigravity IPC bridge */
    if (strcmp(req->method, "POST") == 0 &&
        (strcmp(req->path, "/v1/sync/ag/command") == 0 ||
         strcmp(req->path, "/api/sync/ag/command") == 0)) {
        dm_ipc_peer_t *bridge = d->ipc ? dm_ipc_server_find_bridge(d->ipc) : NULL;
        uint64_t req_id;
        uint8_t stack_payload[8u + DM_IPC_INLINE_BUF_BYTES];
        uint8_t *frame_payload;
        size_t total;
        int used_heap = 0;
        if (!bridge || !d->rt) {
            dm_set_error(c, 503, allow_origin, NULL, "ag_ipc_disconnected");
            return;
        }
        if (req->body_len == 0u || req->body_len > DM_MAX_BODY_BYTES) {
            dm_set_error(c, 400, allow_origin, NULL, "invalid_command_body");
            return;
        }
        req_id = ++d->rt->next_cmd_id;
        total = 8u + req->body_len;
        if (total <= sizeof(stack_payload)) {
            frame_payload = stack_payload;
        } else {
            frame_payload = (uint8_t *)malloc(total);
            if (!frame_payload) {
                dm_set_error(c, 500, allow_origin, NULL, "out_of_memory");
                return;
            }
            used_heap = 1;
        }
        dm_write_u64_le(frame_payload, req_id);
        memcpy(frame_payload + 8u, req->body, req->body_len);
        if (dm_ipc_server_send_frame(bridge, DM_IPC_CMD_REQUEST,
                                     frame_payload, (uint32_t)total) != 0) {
            dm_secure_zero(frame_payload, total);
            if (used_heap) free(frame_payload);
            dm_set_error(c, 502, allow_origin, NULL, "ag_ipc_send_failed");
            return;
        }
        dm_secure_zero(frame_payload, total);
        if (used_heap) free(frame_payload);
        dm_copy_str(c->allow_origin, sizeof(c->allow_origin), allow_origin ? allow_origin : "");
        c->pending_req_id = req_id;
        c->started_at = now;
        c->last_io_at = now;
        c->mode = DM_CONN_WAIT_IPC;
        return;
    }

    /* SSE event stream (supports ?since=<rev> and Last-Event-ID replay) */
    if (strcmp(req->method, "GET") == 0 && strcmp(req->path, "/v1/sync/events") == 0) {
        char esc_chain[DM_CHAIN_ID_CAP * 2u];
        size_t pos = 0u;
        size_t i, sse_count = 0u;
        int has_since = 0;
        uint64_t since_rev = dm_query_get_u64(req->query, "since", &has_since);
        if (!has_since && req->last_event_id[0]) {
            uint64_t parsed = 0u;
            const char *p = req->last_event_id;
            int any = 0;
            while (*p >= '0' && *p <= '9') {
                parsed = parsed * 10u + (uint64_t)(*p - '0');
                p++;
                any = 1;
            }
            if (any && *p == '\0') {
                has_since = 1;
                since_rev = parsed;
            }
        }
        for (i = 0u; i < DM_MAX_CONNS; i++) {
            if (d->conns[i].mode == DM_CONN_SSE) sse_count++;
        }
        if (sse_count >= DM_MAX_SSE_CONNS) {
            dm_set_error(c, 429, allow_origin, "Retry-After: 5\r\n", "too_many_streams");
            return;
        }
        dm_json_escape(d->chain_id, esc_chain, sizeof(esc_chain));

        c->resp_len = 0u;
        c->resp_sent = 0u;
        (void)dm_buf_append(c->resp_buf, sizeof(c->resp_buf), &pos,
                            "HTTP/1.1 200 OK\r\n"
                            "Content-Type: text/event-stream\r\n"
                            "Cache-Control: no-store\r\n"
                            "Connection: keep-alive\r\n"
                            "X-Accel-Buffering: no\r\n"
                            "X-Content-Type-Options: nosniff\r\n"
                            "Referrer-Policy: no-referrer\r\n"
                            "X-Frame-Options: DENY\r\n");
        if (allow_origin && allow_origin[0]) {
            (void)dm_buf_append(c->resp_buf, sizeof(c->resp_buf), &pos,
                                "Access-Control-Allow-Origin: %s\r\nVary: Origin\r\n",
                                allow_origin);
        }
        (void)dm_buf_append(c->resp_buf, sizeof(c->resp_buf), &pos,
                            "\r\n: connected\n\n"
                            "event: sync_ready\n"
                            "data: {\"ok\":true,\"chainId\":\"%s\",\"rev\":%llu,\"agIpcConnected\":%s,\"ts\":%lld}\n\n",
                            esc_chain,
                            (unsigned long long)(d->rt ? d->rt->sync_rev : 0u),
                            (d->rt && d->rt->ag_ipc_connected) ? "true" : "false",
                            (long long)now);
        /* Flush initial SSE frame immediately, then replay missed deltas if requested */
        c->last_heartbeat_at = now;
        c->mode = DM_CONN_SSE;
        {
            ssize_t w = send(c->fd, c->resp_buf, pos, MSG_NOSIGNAL);
            if (w < 0 && errno != EAGAIN && errno != EWOULDBLOCK) {
                dm_conn_close(c);
                return;
            }
            if (w > 0 && (size_t)w < pos) {
                memmove(c->resp_buf, c->resp_buf + w, pos - (size_t)w);
                c->resp_len = pos - (size_t)w;
            } else {
                c->resp_len = 0u;
            }
        }
        if (has_since && d->rt && since_rev < d->rt->sync_rev) {
            size_t oldest_idx = (d->rt->delta_head + DM_RT_RING_CAP - d->rt->delta_count) % DM_RT_RING_CAP;
            uint64_t oldest_rev = (d->rt->delta_count > 0u) ? d->rt->deltas[oldest_idx].rev : 0u;
            if (d->rt->delta_count > 0u && oldest_rev <= since_rev + 1u) {
                size_t k;
                for (k = 0u; k < d->rt->delta_count && c->mode == DM_CONN_SSE; k++) {
                    const dm_rt_delta_t *de = &d->rt->deltas[(oldest_idx + k) % DM_RT_RING_CAP];
                    if (de->rev > since_rev && de->json_len > 0u) {
                        char hdr[96];
                        int hl = snprintf(hdr, sizeof(hdr), "id: %llu\nevent: %s\ndata: ",
                                          (unsigned long long)de->rev, de->event_name);
                        if (hl > 0) {
                            dm_sse_queue_to_conn(c, hdr, (size_t)hl);
                            dm_sse_queue_to_conn(c, de->json, de->json_len);
                            dm_sse_queue_to_conn(c, "\n\n", 2u);
                        }
                    }
                }
            } else if (d->rt->snapshot_len > 0u) {
                size_t scap = d->rt->snapshot_len + 160u;
                char *sbuf = (char *)malloc(scap);
                if (sbuf) {
                    int sl = snprintf(sbuf, scap,
                                      "id: %llu\nevent: ag_snapshot\n"
                                      "data: {\"ok\":true,\"rev\":%llu,\"ts\":%lld,\"snapshot\":%s}\n\n",
                                      (unsigned long long)d->rt->sync_rev,
                                      (unsigned long long)d->rt->sync_rev,
                                      (long long)d->rt->snapshot_ts,
                                      d->rt->snapshot);
                    if (sl > 0 && (size_t)sl < scap) {
                        dm_sse_queue_to_conn(c, sbuf, (size_t)sl);
                    }
                    free(sbuf);
                }
            }
        }
        return;
    }

    /* Authenticated local MCP discovery & stdio JSON-RPC bridge */
    if (strcmp(req->method, "GET") == 0 && strcmp(req->path, "/api/mcp/local/discover") == 0) {
        dm_handle_mcp_discover(d, c, allow_origin);
        return;
    }
    if (strcmp(req->method, "POST") == 0 && strcmp(req->path, "/api/mcp/local/call") == 0) {
        dm_handle_mcp_call(d, c, req, allow_origin);
        return;
    }

    /* Authenticated bounded reverse proxy to --ag-hub loopback port */
    if (strncmp(req->path, "/api/ag/", 8u) == 0 || strcmp(req->path, "/api/ag") == 0) {
        dm_handle_ag_proxy(d, c, req, allow_origin);
        return;
    }

    dm_set_error(c, 404, allow_origin, NULL, "not_found");
}

/* --- Daemon lifecycle & poll() event loop --- */

int dm_daemon_init(dm_daemon_t *d, const dm_config_t *cfg) {
    int loaded;
    if (!d || !cfg) return -1;
    memset(d, 0, sizeof(*d));
    d->cfg = *cfg;
    d->listen_fd = -1;
    if (d->cfg.sse_heartbeat_sec <= 0) {
        d->cfg.sse_heartbeat_sec = DM_SSE_HEARTBEAT_SEC;
    }
    if (!d->cfg.allow_non_loopback && !dm_is_loopback_host(d->cfg.listen_host)) {
        return -1;
    }
    if (!dm_is_loopback_host(d->cfg.ag_hub_host)) {
        return -1;
    }

    loaded = dm_load_state(d);
    if (loaded < 0) return -1;
    if (loaded == 0) {
        if (dm_csprng_bytes(d->chain_key, DM_KEY_LEN) != 0) return -1;
    }
    if (d->cfg.chain_id[0]) {
        if (!dm_is_safe_id(d->cfg.chain_id, 1u, DM_CHAIN_ID_CAP - 1u)) return -1;
        dm_copy_str(d->chain_id, sizeof(d->chain_id), d->cfg.chain_id);
    } else if (!d->chain_id[0]) {
        dm_derive_chain_id(d->chain_key, d->chain_id);
    }
    if (d->cfg.state_dir[0] && loaded == 0) {
        (void)dm_save_state(d);
    }

    d->rt = (dm_rt_state_t *)calloc(1u, sizeof(*d->rt));
    if (!d->rt) {
        dm_secure_zero(d->chain_key, sizeof(d->chain_key));
        return -1;
    }

    {
        /* Keep default 1 for compatibility with legacy callers and test_darkmatter_daemon.c
         * (which send X-CSG-CSRF: 1). Set DM_ALLOW_LEGACY_CSRF=0 to require the random token. */
        const char *legacy_env = getenv("DM_ALLOW_LEGACY_CSRF");
        const char *csrf_env = getenv("DM_DAEMON_CSRF_TOKEN");
        if (legacy_env && (strcmp(legacy_env, "0") == 0 ||
                           dm_strcasecmp(legacy_env, "false") == 0 ||
                           dm_strcasecmp(legacy_env, "no") == 0)) {
            d->allow_legacy_csrf = 0;
        } else {
            d->allow_legacy_csrf = 1;
        }
        if (csrf_env && csrf_env[0]) {
            size_t tlen = strlen(csrf_env);
            if (tlen >= sizeof(d->csrf_token)) {
                dm_daemon_close(d);
                return -1;
            }
            memcpy(d->csrf_token, csrf_env, tlen);
            d->csrf_token[tlen] = '\0';
            d->csrf_token_len = tlen;
        } else {
            uint8_t csrf_raw[32];
            if (dm_csprng_bytes(csrf_raw, sizeof(csrf_raw)) != 0) {
                dm_daemon_close(d);
                return -1;
            }
            dm_hex_encode(csrf_raw, sizeof(csrf_raw), d->csrf_token);
            dm_secure_zero(csrf_raw, sizeof(csrf_raw));
            d->csrf_token_len = 64u;
        }
    }

    if (!d->cfg.disable_ipc) {
        char sock_path[DM_PATH_CAP];
        char key_path[DM_PATH_CAP];
        if (dm_resolve_ipc_paths(d, sock_path, key_path) != 0) {
            dm_daemon_close(d);
            return -1;
        }
        if (sock_path[0] || d->cfg.ipc_inherit_fd >= 0) {
            dm_ipc_server_cfg_t icfg;
            memset(&icfg, 0, sizeof(icfg));
            dm_copy_str(icfg.socket_path, sizeof(icfg.socket_path), sock_path);
            dm_copy_str(icfg.key_path, sizeof(icfg.key_path), key_path);
            dm_copy_str(icfg.allow_exe_prefix, sizeof(icfg.allow_exe_prefix), d->cfg.ipc_allow_exe_prefix);
            dm_copy_str(icfg.chain_id, sizeof(icfg.chain_id), d->chain_id);
            icfg.inherit_fd = d->cfg.ipc_inherit_fd;
            icfg.on_frame = dm_on_ipc_frame;
            icfg.on_peer_change = dm_on_ipc_peer_change;
            icfg.user_ctx = d;

            d->ipc = dm_ipc_server_create(&icfg);
            if (!d->ipc) {
                dm_daemon_close(d);
                return -1;
            }
            if (icfg.socket_path[0] && dm_ipc_server_bind(d->ipc) != 0) {
                dm_daemon_close(d);
                return -1;
            }
            if (d->cfg.ipc_inherit_fd >= 0) {
                if (dm_ipc_server_attach_fd(d->ipc, d->cfg.ipc_inherit_fd, DM_IPC_ROLE_AG_BRIDGE) != 0) {
                    dm_daemon_close(d);
                    return -1;
                }
            }
        }
    }
    return 0;
}

int dm_daemon_bind(dm_daemon_t *d) {
    struct addrinfo hints;
    struct addrinfo *res = NULL;
    char port_str[16];
    int fd;
    int yes = 1;
    struct sockaddr_storage ss;
    socklen_t slen = sizeof(ss);

    memset(&hints, 0, sizeof(hints));
    hints.ai_family = AF_UNSPEC;
    hints.ai_socktype = SOCK_STREAM;
    hints.ai_flags = AI_PASSIVE;
    (void)snprintf(port_str, sizeof(port_str), "%u", (unsigned)d->cfg.listen_port);

    if (getaddrinfo(d->cfg.listen_host, port_str, &hints, &res) != 0 || !res) {
        return -1;
    }
    fd = socket(res->ai_family, res->ai_socktype, res->ai_protocol);
    if (fd < 0) {
        freeaddrinfo(res);
        return -1;
    }
    (void)setsockopt(fd, SOL_SOCKET, SO_REUSEADDR, &yes, sizeof(yes));
    (void)dm_set_nonblock_cloexec(fd);

    if (bind(fd, res->ai_addr, res->ai_addrlen) != 0 || listen(fd, 16) != 0) {
        freeaddrinfo(res);
        close(fd);
        return -1;
    }
    freeaddrinfo(res);

    if (getsockname(fd, (struct sockaddr *)&ss, &slen) == 0) {
        if (ss.ss_family == AF_INET) {
            d->bound_port = ntohs(((struct sockaddr_in *)&ss)->sin_port);
        } else if (ss.ss_family == AF_INET6) {
            d->bound_port = ntohs(((struct sockaddr_in6 *)&ss)->sin6_port);
        }
    }
    d->listen_fd = fd;
    return 0;
}

static void dm_conn_close(dm_conn_t *c) {
    if (c->fd >= 0) {
        close(c->fd);
    }
    dm_secure_zero(c->req_buf, c->req_len);
    dm_secure_zero(c->resp_buf, c->resp_len);
    if (c->dyn_resp) {
        dm_secure_zero(c->dyn_resp, c->dyn_resp_len);
        free(c->dyn_resp);
        c->dyn_resp = NULL;
    }
    c->dyn_resp_len = 0u;
    c->dyn_resp_sent = 0u;
    c->fd = -1;
    c->mode = DM_CONN_FREE;
    c->pending_req_id = 0u;
    c->allow_origin[0] = '\0';
    c->req_len = 0u;
    c->req_expected = 0u;
    c->req_headers_done = 0;
    c->resp_len = 0u;
    c->resp_sent = 0u;
    c->peer_ip[0] = '\0';
}

static void dm_accept_client(dm_daemon_t *d, int64_t now) {
    struct sockaddr_storage ss;
    socklen_t slen = sizeof(ss);
    int cfd = accept(d->listen_fd, (struct sockaddr *)&ss, &slen);
    size_t i;
    size_t ip_conns = 0u;
    dm_conn_t *slot = NULL;
    char ip[DM_IP_CAP];
    int is_lo = 0;

    if (cfd < 0) return;
    (void)dm_set_nonblock_cloexec(cfd);

    ip[0] = '\0';
    if (ss.ss_family == AF_INET) {
        struct sockaddr_in *s4 = (struct sockaddr_in *)&ss;
        (void)inet_ntop(AF_INET, &s4->sin_addr, ip, sizeof(ip));
        if ((ntohl(s4->sin_addr.s_addr) >> 24) == 127u) is_lo = 1;
    } else if (ss.ss_family == AF_INET6) {
        struct sockaddr_in6 *s6 = (struct sockaddr_in6 *)&ss;
        (void)inet_ntop(AF_INET6, &s6->sin6_addr, ip, sizeof(ip));
        if (IN6_IS_ADDR_LOOPBACK(&s6->sin6_addr)) is_lo = 1;
    }
    if (!ip[0]) dm_copy_str(ip, sizeof(ip), "unknown");

    for (i = 0u; i < DM_MAX_CONNS; i++) {
        if (d->conns[i].mode == DM_CONN_FREE) {
            if (!slot) slot = &d->conns[i];
        } else if (strcmp(d->conns[i].peer_ip, ip) == 0) {
            ip_conns++;
        }
    }
    if (!slot || ip_conns >= DM_MAX_CONNS_PER_IP) {
        close(cfd);
        return;
    }

    slot->fd = cfd;
    slot->mode = DM_CONN_READ_REQ;
    slot->is_loopback = is_lo;
    dm_copy_str(slot->peer_ip, sizeof(slot->peer_ip), ip);
    slot->started_at = now;
    slot->last_io_at = now;
    slot->last_heartbeat_at = now;
    slot->req_len = 0u;
    slot->req_expected = 0u;
    slot->req_headers_done = 0;
    slot->resp_len = 0u;
    slot->resp_sent = 0u;
}

int dm_daemon_step(dm_daemon_t *d, int timeout_ms) {
    struct pollfd pfds[1u + DM_MAX_CONNS + 1u + DM_IPC_MAX_PEERS];
    int map[1u + DM_MAX_CONNS];
    int ipc_map[1u + DM_IPC_MAX_PEERS];
    nfds_t http_nfds = 0u;
    size_t ipc_nfds = 0u;
    int64_t now = dm_now_sec();
    size_t i;
    int rc;

    if (d->listen_fd < 0) return -1;
    pfds[http_nfds].fd = d->listen_fd;
    pfds[http_nfds].events = POLLIN;
    pfds[http_nfds].revents = 0;
    map[http_nfds] = -1;
    http_nfds++;

    for (i = 0u; i < DM_MAX_CONNS; i++) {
        dm_conn_t *c = &d->conns[i];
        if (c->mode == DM_CONN_FREE) continue;
        if (c->mode == DM_CONN_READ_REQ || c->mode == DM_CONN_WRITE_RESP) {
            if ((now - c->last_io_at) > DM_IDLE_TIMEOUT_SEC ||
                (now - c->started_at) > DM_TOTAL_REQ_TIMEOUT_SEC) {
                dm_conn_close(c);
                continue;
            }
        } else if (c->mode == DM_CONN_WAIT_IPC) {
            if ((now - c->started_at) > DM_CMD_TIMEOUT_SEC) {
                c->pending_req_id = 0u;
                dm_set_error(c, 504, c->allow_origin[0] ? c->allow_origin : NULL,
                             NULL, "gateway_timeout");
            } else {
                pfds[http_nfds].fd = c->fd;
                pfds[http_nfds].events = POLLIN;
                pfds[http_nfds].revents = 0;
                map[http_nfds] = (int)i;
                http_nfds++;
                continue;
            }
        }
        pfds[http_nfds].fd = c->fd;
        if (c->mode == DM_CONN_READ_REQ) {
            pfds[http_nfds].events = POLLIN;
        } else if (c->mode == DM_CONN_WRITE_RESP) {
            pfds[http_nfds].events = POLLOUT;
        } else {
            pfds[http_nfds].events = (short)(POLLIN | (c->resp_len > 0u ? POLLOUT : 0));
        }
        pfds[http_nfds].revents = 0;
        map[http_nfds] = (int)i;
        http_nfds++;
    }

    if (d->ipc) {
        ipc_nfds = dm_ipc_server_fill_pollfds(d->ipc, pfds + http_nfds, ipc_map, 1u + DM_IPC_MAX_PEERS);
    }

    rc = poll(pfds, http_nfds + (nfds_t)ipc_nfds, timeout_ms);
    if (rc < 0) {
        return (errno == EINTR) ? 0 : -1;
    }
    now = dm_now_sec();

    for (i = 0u; i < (size_t)http_nfds; i++) {
        short rev = pfds[i].revents;
        if (map[i] == -1) {
            if (rev & POLLIN) dm_accept_client(d, now);
            continue;
        }
        {
            dm_conn_t *c = &d->conns[map[i]];
            if (c->mode == DM_CONN_FREE) continue;

            if (rev & (POLLERR | POLLNVAL)) {
                dm_conn_close(c);
                continue;
            }

            if (c->mode == DM_CONN_WAIT_IPC && (rev & (POLLHUP | POLLIN))) {
                char sink[16];
                ssize_t r = recv(c->fd, sink, sizeof(sink), 0);
                if (r == 0 || (r < 0 && errno != EAGAIN && errno != EWOULDBLOCK && errno != EINTR)) {
                    dm_conn_close(c);
                }
                continue;
            }

            if (c->mode == DM_CONN_READ_REQ && (rev & (POLLIN | POLLHUP))) {
                size_t avail = (sizeof(c->req_buf) - 1u) - c->req_len;
                ssize_t n;
                if (avail == 0u) {
                    dm_set_error(c, 413, NULL, NULL, "payload_too_large");
                    continue;
                }
                n = recv(c->fd, c->req_buf + c->req_len, avail, 0);
                if (n < 0) {
                    if (errno != EAGAIN && errno != EWOULDBLOCK && errno != EINTR) {
                        dm_conn_close(c);
                    }
                    continue;
                }
                if (n == 0) {
                    dm_conn_close(c);
                    continue;
                }
                c->req_len += (size_t)n;
                c->req_buf[c->req_len] = '\0';
                c->last_io_at = now;

                {
                    dm_http_req_t req;
                    int err_status = 400;
                    const char *err_msg = "bad_request";
                    int prc = dm_parse_http_request(c->req_buf, c->req_len, &req, &err_status, &err_msg);
                    if (prc < 0) {
                        dm_set_error(c, err_status, NULL, NULL, err_msg);
                    } else if (prc == 0) {
                        dm_handle_request(d, c, &req);
                    } else if (c->req_len > DM_MAX_HEADER_BYTES &&
                               strstr(c->req_buf, "\r\n\r\n") == NULL) {
                        dm_set_error(c, 431, NULL, NULL, "headers_too_large");
                    }
                }
                continue;
            }

            if (c->mode == DM_CONN_WRITE_RESP && (rev & POLLOUT)) {
                const char *src = c->dyn_resp ? c->dyn_resp : c->resp_buf;
                size_t total = c->dyn_resp ? c->dyn_resp_len : c->resp_len;
                size_t sent = c->dyn_resp ? c->dyn_resp_sent : c->resp_sent;
                ssize_t n = send(c->fd, src + sent, total - sent, MSG_NOSIGNAL);
                if (n < 0) {
                    if (errno != EAGAIN && errno != EWOULDBLOCK && errno != EINTR) {
                        dm_conn_close(c);
                    }
                    continue;
                }
                sent += (size_t)n;
                if (c->dyn_resp) c->dyn_resp_sent = sent;
                else c->resp_sent = sent;
                c->last_io_at = now;
                if (sent >= total) {
                    dm_conn_close(c);
                }
                continue;
            }

            if (c->mode == DM_CONN_SSE) {
                if (rev & (POLLHUP | POLLIN)) {
                    char sink[64];
                    ssize_t r = recv(c->fd, sink, sizeof(sink), 0);
                    if (r == 0 || (r < 0 && errno != EAGAIN && errno != EWOULDBLOCK && errno != EINTR)) {
                        dm_conn_close(c);
                        continue;
                    }
                }
                if (c->resp_len > 0u && (rev & POLLOUT)) {
                    ssize_t w = send(c->fd, c->resp_buf, c->resp_len, MSG_NOSIGNAL);
                    if (w < 0) {
                        if (errno != EAGAIN && errno != EWOULDBLOCK && errno != EINTR) {
                            dm_conn_close(c);
                        }
                        continue;
                    }
                    if ((size_t)w < c->resp_len) {
                        memmove(c->resp_buf, c->resp_buf + w, c->resp_len - (size_t)w);
                        c->resp_len -= (size_t)w;
                    } else {
                        c->resp_len = 0u;
                    }
                }
            }
        }
    }

    if (d->ipc) {
        if (ipc_nfds > 0u) {
            dm_ipc_server_handle_poll(d->ipc, pfds + http_nfds, ipc_map, ipc_nfds);
        }
        dm_ipc_server_tick(d->ipc, now);
    }

    /* Periodic SSE keepalive heartbeats */
    for (i = 0u; i < DM_MAX_CONNS; i++) {
        dm_conn_t *c = &d->conns[i];
        if (c->mode == DM_CONN_SSE && (now - c->last_heartbeat_at) >= d->cfg.sse_heartbeat_sec) {
            static const char ka[] = ": keepalive\n\n";
            dm_sse_queue_to_conn(c, ka, sizeof(ka) - 1u);
            c->last_heartbeat_at = now;
        }
    }

    return 0;
}

void dm_daemon_close(dm_daemon_t *d) {
    size_t i;
    if (!d) return;
    if (d->ipc) {
        dm_ipc_server_destroy(d->ipc);
        d->ipc = NULL;
    }
    if (d->listen_fd >= 0) {
        close(d->listen_fd);
        d->listen_fd = -1;
    }
    for (i = 0u; i < DM_MAX_CONNS; i++) {
        if (d->conns[i].mode != DM_CONN_FREE) {
            dm_conn_close(&d->conns[i]);
        }
    }
    if (d->rt) {
        dm_secure_zero(d->rt, sizeof(*d->rt));
        free(d->rt);
        d->rt = NULL;
    }
    dm_secure_zero(d->chain_key, sizeof(d->chain_key));
    dm_secure_zero(d->pending_qr, sizeof(d->pending_qr));
    dm_secure_zero(d->csrf_token, sizeof(d->csrf_token));
    d->csrf_token_len = 0u;
}

#ifndef DM_NO_MAIN
static volatile sig_atomic_t g_stop = 0;
static dm_daemon_t g_daemon;

static void dm_on_signal(int sig) {
    (void)sig;
    g_stop = 1;
}

static void dm_print_usage(const char *argv0) {
    fprintf(stderr,
            "Usage: %s [--listen host:port] [--ag-hub host:port] [--name session-name]\n"
            "          [--chain-id id] [--state-dir path] [--ipc-sock path]\n"
            "          [--ipc-key path] [--ipc-fd fd] [--ipc-allow-exe prefix] [--no-ipc]\n",
            argv0);
}

int main(int argc, char **argv) {
    dm_config_t cfg;
    struct sigaction sa;
    int i;

    dm_config_defaults(&cfg);

    for (i = 1; i < argc; i++) {
        if (strcmp(argv[i], "--listen") == 0 && i + 1 < argc) {
            if (dm_parse_host_port(argv[++i], cfg.listen_host, sizeof(cfg.listen_host),
                                   &cfg.listen_port) != 0) {
                fprintf(stderr, "darkmatter-daemon: invalid --listen value\n");
                return 2;
            }
        } else if (strcmp(argv[i], "--ag-hub") == 0 && i + 1 < argc) {
            if (dm_parse_host_port(argv[++i], cfg.ag_hub_host, sizeof(cfg.ag_hub_host),
                                   &cfg.ag_hub_port) != 0) {
                fprintf(stderr, "darkmatter-daemon: invalid --ag-hub value\n");
                return 2;
            }
        } else if (strcmp(argv[i], "--name") == 0 && i + 1 < argc) {
            dm_copy_str(cfg.session_name, sizeof(cfg.session_name), argv[++i]);
        } else if (strcmp(argv[i], "--chain-id") == 0 && i + 1 < argc) {
            dm_copy_str(cfg.chain_id, sizeof(cfg.chain_id), argv[++i]);
        } else if (strcmp(argv[i], "--state-dir") == 0 && i + 1 < argc) {
            dm_copy_str(cfg.state_dir, sizeof(cfg.state_dir), argv[++i]);
        } else if (strcmp(argv[i], "--mcp-config") == 0 && i + 1 < argc) {
            dm_copy_str(cfg.mcp_config_path, sizeof(cfg.mcp_config_path), argv[++i]);
        } else if (strcmp(argv[i], "--ipc-sock") == 0 && i + 1 < argc) {
            dm_copy_str(cfg.ipc_socket_path, sizeof(cfg.ipc_socket_path), argv[++i]);
        } else if (strcmp(argv[i], "--ipc-key") == 0 && i + 1 < argc) {
            dm_copy_str(cfg.ipc_key_path, sizeof(cfg.ipc_key_path), argv[++i]);
        } else if (strcmp(argv[i], "--ipc-allow-exe") == 0 && i + 1 < argc) {
            dm_copy_str(cfg.ipc_allow_exe_prefix, sizeof(cfg.ipc_allow_exe_prefix), argv[++i]);
        } else if (strcmp(argv[i], "--ipc-fd") == 0 && i + 1 < argc) {
            char *endp = NULL;
            long fdval = strtol(argv[++i], &endp, 10);
            if (!endp || *endp != '\0' || fdval < 0 || fdval > 1024) {
                fprintf(stderr, "darkmatter-daemon: invalid --ipc-fd value\n");
                return 2;
            }
            cfg.ipc_inherit_fd = (int)fdval;
        } else if (strcmp(argv[i], "--no-ipc") == 0) {
            cfg.disable_ipc = 1;
        } else if (strcmp(argv[i], "--help") == 0 || strcmp(argv[i], "-h") == 0) {
            dm_print_usage(argv[0]);
            return 0;
        } else {
            dm_print_usage(argv[0]);
            return 2;
        }
    }

    if (!cfg.disable_ipc && cfg.ipc_inherit_fd < 0 && !cfg.ipc_socket_path[0] && !cfg.state_dir[0]) {
        const char *xdg = getenv("XDG_RUNTIME_DIR");
        if (xdg && xdg[0]) {
            (void)snprintf(cfg.ipc_socket_path, sizeof(cfg.ipc_socket_path),
                           "%s/darkmatter/ipc.sock", xdg);
        }
    }

    memset(&sa, 0, sizeof(sa));
    sa.sa_handler = dm_on_signal;
    sigemptyset(&sa.sa_mask);
    (void)sigaction(SIGINT, &sa, NULL);
    (void)sigaction(SIGTERM, &sa, NULL);
    (void)signal(SIGPIPE, SIG_IGN);

    if (dm_daemon_init(&g_daemon, &cfg) != 0) {
        fprintf(stderr, "darkmatter-daemon: init failed (loopback-only listen/ag-hub required)\n");
        return 1;
    }
    if (dm_daemon_bind(&g_daemon) != 0) {
        fprintf(stderr, "darkmatter-daemon: bind failed on %s:%u\n",
                cfg.listen_host, (unsigned)cfg.listen_port);
        dm_daemon_close(&g_daemon);
        return 1;
    }

    fprintf(stdout, "darkmatter-daemon %s listening on %s:%u (ag-hub %s:%u, chain=%s)\n",
            DM_DAEMON_VERSION, cfg.listen_host, (unsigned)g_daemon.bound_port,
            cfg.ag_hub_host, (unsigned)cfg.ag_hub_port, g_daemon.chain_id);
    fflush(stdout);

    while (!g_stop) {
        if (dm_daemon_step(&g_daemon, 500) != 0) break;
    }

    dm_daemon_close(&g_daemon);
    return 0;
}
#endif /* DM_NO_MAIN */
