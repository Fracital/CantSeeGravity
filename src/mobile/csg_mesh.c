#include "csg_mesh.h"

#include <string.h>

/* ---------------- SHA-256 (FIPS 180-4) ---------------- */

static const uint32_t k_sha256[64] = {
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

static inline uint32_t rotr32(uint32_t x, uint32_t n) {
    return (x >> n) | (x << (32u - n));
}

static inline uint32_t load_be32(const uint8_t *p) {
    return ((uint32_t)p[0] << 24) |
           ((uint32_t)p[1] << 16) |
           ((uint32_t)p[2] << 8)  |
           ((uint32_t)p[3]);
}

static inline void store_be32(uint8_t *p, uint32_t v) {
    p[0] = (uint8_t)(v >> 24);
    p[1] = (uint8_t)(v >> 16);
    p[2] = (uint8_t)(v >> 8);
    p[3] = (uint8_t)(v);
}

static inline uint16_t load_be16(const uint8_t *p) {
    return (uint16_t)(((uint16_t)p[0] << 8) | (uint16_t)p[1]);
}

static inline void store_be16(uint8_t *p, uint16_t v) {
    p[0] = (uint8_t)(v >> 8);
    p[1] = (uint8_t)(v);
}

typedef struct sha256_ctx {
    uint32_t h[8];
    uint8_t  buf[64];
    size_t   buf_len;
    uint64_t total_bits;
} sha256_ctx_t;

static void sha256_compress(sha256_ctx_t *ctx, const uint8_t *block) {
    uint32_t w[64];
    for (int i = 0; i < 16; ++i) {
        w[i] = load_be32(block + (size_t)i * 4u);
    }
    for (int i = 16; i < 64; ++i) {
        uint32_t s0 = rotr32(w[i - 15], 7u) ^ rotr32(w[i - 15], 18u) ^ (w[i - 15] >> 3);
        uint32_t s1 = rotr32(w[i - 2], 17u) ^ rotr32(w[i - 2], 19u) ^ (w[i - 2] >> 10);
        w[i] = w[i - 16] + s0 + w[i - 7] + s1;
    }

    uint32_t a = ctx->h[0];
    uint32_t b = ctx->h[1];
    uint32_t c = ctx->h[2];
    uint32_t d = ctx->h[3];
    uint32_t e = ctx->h[4];
    uint32_t f = ctx->h[5];
    uint32_t g = ctx->h[6];
    uint32_t h = ctx->h[7];

    for (int i = 0; i < 64; ++i) {
        uint32_t S1 = rotr32(e, 6u) ^ rotr32(e, 11u) ^ rotr32(e, 25u);
        uint32_t ch = (e & f) ^ ((~e) & g);
        uint32_t temp1 = h + S1 + ch + k_sha256[i] + w[i];
        uint32_t S0 = rotr32(a, 2u) ^ rotr32(a, 13u) ^ rotr32(a, 22u);
        uint32_t maj = (a & b) ^ (a & c) ^ (b & c);
        uint32_t temp2 = S0 + maj;

        h = g;
        g = f;
        f = e;
        e = d + temp1;
        d = c;
        c = b;
        b = a;
        a = temp1 + temp2;
    }

    ctx->h[0] += a;
    ctx->h[1] += b;
    ctx->h[2] += c;
    ctx->h[3] += d;
    ctx->h[4] += e;
    ctx->h[5] += f;
    ctx->h[6] += g;
    ctx->h[7] += h;
}

static void sha256_init(sha256_ctx_t *ctx) {
    ctx->h[0] = 0x6a09e667u;
    ctx->h[1] = 0xbb67ae85u;
    ctx->h[2] = 0x3c6ef372u;
    ctx->h[3] = 0xa54ff53au;
    ctx->h[4] = 0x510e527fu;
    ctx->h[5] = 0x9b05688cu;
    ctx->h[6] = 0x1f83d9abu;
    ctx->h[7] = 0x5be0cd19u;
    ctx->buf_len = 0u;
    ctx->total_bits = 0u;
}

static void sha256_update(sha256_ctx_t *ctx, const uint8_t *data, size_t len) {
    if (!data || len == 0u) return;
    ctx->total_bits += (uint64_t)len * 8u;
    size_t i = 0u;
    if (ctx->buf_len > 0u) {
        size_t take = 64u - ctx->buf_len;
        if (take > len) take = len;
        memcpy(ctx->buf + ctx->buf_len, data, take);
        ctx->buf_len += take;
        i += take;
        if (ctx->buf_len == 64u) {
            sha256_compress(ctx, ctx->buf);
            ctx->buf_len = 0u;
        }
    }
    while (i + 64u <= len) {
        sha256_compress(ctx, data + i);
        i += 64u;
    }
    if (i < len) {
        ctx->buf_len = len - i;
        memcpy(ctx->buf, data + i, ctx->buf_len);
    }
}

static void sha256_final(sha256_ctx_t *ctx, uint8_t out[CSG_SHA256_DIGEST_LEN]) {
    ctx->buf[ctx->buf_len++] = 0x80u;
    if (ctx->buf_len > 56u) {
        memset(ctx->buf + ctx->buf_len, 0, 64u - ctx->buf_len);
        sha256_compress(ctx, ctx->buf);
        ctx->buf_len = 0u;
    }
    memset(ctx->buf + ctx->buf_len, 0, 56u - ctx->buf_len);
    uint64_t bits = ctx->total_bits;
    for (int i = 0; i < 8; ++i) {
        ctx->buf[56 + i] = (uint8_t)(bits >> (56 - i * 8));
    }
    sha256_compress(ctx, ctx->buf);
    for (int i = 0; i < 8; ++i) {
        store_be32(out + (size_t)i * 4u, ctx->h[i]);
    }
}

void csg_sha256(const uint8_t *data, size_t len, uint8_t out[CSG_SHA256_DIGEST_LEN]) {
    sha256_ctx_t ctx;
    sha256_init(&ctx);
    sha256_update(&ctx, data, len);
    sha256_final(&ctx, out);
}

void csg_hmac_sha256(
    const uint8_t *key, size_t key_len,
    const uint8_t *msg, size_t msg_len,
    uint8_t out[CSG_SHA256_DIGEST_LEN]
) {
    uint8_t k_block[64];
    uint8_t ipad[64];
    uint8_t opad[64];
    uint8_t inner[CSG_SHA256_DIGEST_LEN];

    memset(k_block, 0, sizeof(k_block));
    if (key && key_len > 64u) {
        csg_sha256(key, key_len, k_block);
    } else if (key && key_len > 0u) {
        memcpy(k_block, key, key_len);
    }

    for (size_t i = 0u; i < 64u; ++i) {
        ipad[i] = (uint8_t)(k_block[i] ^ 0x36u);
        opad[i] = (uint8_t)(k_block[i] ^ 0x5cu);
    }

    sha256_ctx_t ctx;
    sha256_init(&ctx);
    sha256_update(&ctx, ipad, 64u);
    sha256_update(&ctx, msg, msg_len);
    sha256_final(&ctx, inner);

    sha256_init(&ctx);
    sha256_update(&ctx, opad, 64u);
    sha256_update(&ctx, inner, CSG_SHA256_DIGEST_LEN);
    sha256_final(&ctx, out);
}

bool csg_hkdf_sha256(
    const uint8_t *salt, size_t salt_len,
    const uint8_t *ikm, size_t ikm_len,
    const uint8_t *info, size_t info_len,
    uint8_t *okm, size_t okm_len
) {
    if (!okm || okm_len == 0u || okm_len > 255u * CSG_SHA256_DIGEST_LEN) {
        return false;
    }
    uint8_t zero_salt[CSG_SHA256_DIGEST_LEN];
    memset(zero_salt, 0, sizeof(zero_salt));
    const uint8_t *actual_salt = (salt && salt_len > 0u) ? salt : zero_salt;
    size_t actual_salt_len = (salt && salt_len > 0u) ? salt_len : sizeof(zero_salt);

    /* Extract */
    uint8_t prk[CSG_SHA256_DIGEST_LEN];
    csg_hmac_sha256(actual_salt, actual_salt_len, ikm, ikm_len, prk);

    /* Expand */
    uint8_t t_prev[CSG_SHA256_DIGEST_LEN];
    size_t t_prev_len = 0u;
    size_t out_pos = 0u;
    uint8_t counter = 1u;

    while (out_pos < okm_len) {
        uint8_t k_block[64];
        uint8_t ipad[64];
        uint8_t opad[64];
        uint8_t inner[CSG_SHA256_DIGEST_LEN];
        memset(k_block, 0, sizeof(k_block));
        memcpy(k_block, prk, CSG_SHA256_DIGEST_LEN);
        for (size_t i = 0u; i < 64u; ++i) {
            ipad[i] = (uint8_t)(k_block[i] ^ 0x36u);
            opad[i] = (uint8_t)(k_block[i] ^ 0x5cu);
        }

        sha256_ctx_t ctx;
        sha256_init(&ctx);
        sha256_update(&ctx, ipad, 64u);
        if (t_prev_len > 0u) sha256_update(&ctx, t_prev, t_prev_len);
        if (info && info_len > 0u) sha256_update(&ctx, info, info_len);
        sha256_update(&ctx, &counter, 1u);
        sha256_final(&ctx, inner);

        sha256_init(&ctx);
        sha256_update(&ctx, opad, 64u);
        sha256_update(&ctx, inner, CSG_SHA256_DIGEST_LEN);
        sha256_final(&ctx, t_prev);
        t_prev_len = CSG_SHA256_DIGEST_LEN;

        size_t copy = okm_len - out_pos;
        if (copy > CSG_SHA256_DIGEST_LEN) copy = CSG_SHA256_DIGEST_LEN;
        memcpy(okm + out_pos, t_prev, copy);
        out_pos += copy;
        counter++;
    }
    return true;
}

static uint8_t *write_u32_be_blob(uint8_t *dst, const void *src, size_t len) {
    store_be32(dst, (uint32_t)len);
    dst += 4u;
    if (len > 0u) {
        memcpy(dst, src, len);
        dst += len;
    }
    return dst;
}

size_t csg_mesh_encode_channel_binding_transcript(
    const uint8_t *input, size_t input_len,
    const char *local_fp,
    const char *remote_fp,
    uint8_t *out_buf, size_t out_cap
) {
    if ((!input && input_len > 0u) || !local_fp || !remote_fp || !out_buf) {
        return 0u;
    }
    const char *fp_lo = local_fp;
    const char *fp_hi = remote_fp;
    if (strcmp(fp_lo, fp_hi) > 0) {
        fp_lo = remote_fp;
        fp_hi = local_fp;
    }
    size_t lo_len = strlen(fp_lo);
    size_t hi_len = strlen(fp_hi);
    /* Exact 32-bit overflow guards matching libagy_webrtc_jni.so sub_14C53D (0x14c5f3..0x14c611). */
    if ((uint64_t)input_len > 0xFFFFFFFFull ||
        (uint64_t)lo_len > 0xFFFFFFF7ull ||
        (uint64_t)hi_len > (0xFFFFFFF7ull - (uint64_t)lo_len)) {
        return 0u;
    }
    size_t total = input_len + lo_len + hi_len + 16u;
    if (total > out_cap) {
        return 0u;
    }
    uint8_t *p = write_u32_be_blob(out_buf, input, input_len);
    store_be32(p, (uint32_t)(lo_len + hi_len + 8u));
    p += 4u;
    p = write_u32_be_blob(p, fp_lo, lo_len);
    (void)write_u32_be_blob(p, fp_hi, hi_len);
    return total;
}

bool csg_mesh_build_channel_binding(
    const uint8_t *dtls_fingerprint, size_t fp_len,
    const uint8_t *challenge_nonce, size_t nonce_len,
    uint8_t out_binding[CSG_SHA256_DIGEST_LEN]
) {
    if (!dtls_fingerprint || fp_len == 0u || !challenge_nonce || nonce_len == 0u || !out_binding) {
        return false;
    }
    static const uint8_t info[] = "agy-mesh-channel-binding-v1";
    return csg_hkdf_sha256(
        challenge_nonce, nonce_len,
        dtls_fingerprint, fp_len,
        info, sizeof(info) - 1u,
        out_binding, CSG_SHA256_DIGEST_LEN
    );
}

/* ---------------- Proxy codec framing ---------------- */

size_t csg_mesh_encode_frame(
    const csg_mesh_frame_hdr_t *hdr,
    const uint8_t *payload,
    uint8_t *out_buf,
    size_t out_cap
) {
    if (!hdr || !out_buf) return 0u;
    size_t total = CSG_MESH_HDR_WIRE_SIZE + (size_t)hdr->payload_len;
    if (total > out_cap || hdr->payload_len > CSG_MESH_MAX_CHUNK_LEN) {
        return 0u;
    }
    if (hdr->payload_len > 0u && !payload) {
        return 0u;
    }
    store_be32(out_buf + 0, hdr->magic ? hdr->magic : CSG_MESH_FRAME_MAGIC);
    store_be32(out_buf + 4, hdr->request_id);
    store_be16(out_buf + 8, hdr->seq);
    store_be16(out_buf + 10, hdr->flags);
    out_buf[12] = hdr->kind;
    out_buf[13] = hdr->reserved;
    store_be16(out_buf + 14, hdr->payload_len);
    if (hdr->payload_len > 0u) {
        memcpy(out_buf + CSG_MESH_HDR_WIRE_SIZE, payload, hdr->payload_len);
    }
    return total;
}

bool csg_mesh_decode_frame(
    const uint8_t *in_buf,
    size_t in_len,
    csg_mesh_frame_hdr_t *out_hdr,
    const uint8_t **out_payload
) {
    if (!in_buf || !out_hdr || in_len < CSG_MESH_HDR_WIRE_SIZE) {
        return false;
    }
    uint32_t magic = load_be32(in_buf + 0);
    if (magic != CSG_MESH_FRAME_MAGIC) {
        return false;
    }
    uint16_t plen = load_be16(in_buf + 14);
    if (CSG_MESH_HDR_WIRE_SIZE + (size_t)plen > in_len) {
        return false;
    }
    out_hdr->magic = magic;
    out_hdr->request_id = load_be32(in_buf + 4);
    out_hdr->seq = load_be16(in_buf + 8);
    out_hdr->flags = load_be16(in_buf + 10);
    out_hdr->kind = in_buf[12];
    out_hdr->reserved = in_buf[13];
    out_hdr->payload_len = plen;
    if (out_payload) {
        *out_payload = (plen > 0u) ? (in_buf + CSG_MESH_HDR_WIRE_SIZE) : NULL;
    }
    return true;
}

static bool ascii_ieq_prefix(const char *s, size_t len, const char *prefix) {
    size_t i = 0u;
    while (prefix[i] != '\0') {
        if (i >= len) return false;
        char a = s[i];
        char b = prefix[i];
        if (a >= 'A' && a <= 'Z') a = (char)(a - 'A' + 'a');
        if (b >= 'A' && b <= 'Z') b = (char)(b - 'A' + 'a');
        if (a != b) return false;
        i++;
    }
    return true;
}

size_t csg_mesh_strip_auth_headers(
    const char *headers_in,
    size_t in_len,
    char *out_buf,
    size_t out_cap
) {
    if (!headers_in || !out_buf || out_cap == 0u) return 0u;
    size_t pos = 0u;
    size_t out_len = 0u;

    while (pos < in_len) {
        size_t line_start = pos;
        while (pos < in_len && headers_in[pos] != '\n') {
            pos++;
        }
        size_t line_end = (pos < in_len) ? (pos + 1u) : pos;
        size_t line_len = line_end - line_start;
        pos = line_end;

        const char *line = headers_in + line_start;
        if (ascii_ieq_prefix(line, line_len, "authorization:") ||
            ascii_ieq_prefix(line, line_len, "proxy-authorization:")) {
            continue;
        }
        if (out_len + line_len >= out_cap) {
            break;
        }
        memcpy(out_buf + out_len, line, line_len);
        out_len += line_len;
    }
    out_buf[out_len] = '\0';
    return out_len;
}
