#ifndef CSG_ASM_H
#define CSG_ASM_H

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define CSG_ASM_CAP_AVX2  (1u << 0)
#define CSG_ASM_CAP_SHANI (1u << 1)
#define CSG_ASM_CAP_SSE42 (1u << 2)
#define CSG_ASM_CAP_AESNI (1u << 3)

#if defined(__x86_64__) || defined(_M_X64)

uint32_t csg_asm_caps(void);
void csg_asm_sha256_block(uint32_t state[8], const uint8_t *blocks, size_t nblocks);
void csg_asm_ws_unmask(uint8_t *buf, size_t len, uint32_t mask_le);
size_t csg_asm_find_crlf(const uint8_t *buf, size_t len);
uint32_t csg_asm_fnv1a32(const uint8_t *buf, size_t len, uint32_t seed);
int csg_asm_ct_eq(const uint8_t *a, const uint8_t *b, size_t len);
size_t csg_asm_json_scan_safe(const uint8_t *buf, size_t len);
void csg_asm_ascii_lower(uint8_t *dst, const uint8_t *src, size_t len);
void csg_asm_hex_encode(char *dst, const uint8_t *src, size_t len);
int csg_asm_hex_decode(uint8_t *dst, const char *src, size_t hex_len);
size_t csg_asm_memchr2(const uint8_t *buf, size_t len, uint8_t c1, uint8_t c2);
uint32_t csg_asm_crc32c(const uint8_t *buf, size_t len, uint32_t seed);
size_t csg_asm_base64_encode(char *dst, const uint8_t *src, size_t len);
ptrdiff_t csg_asm_base64_decode(uint8_t *dst, const char *src, size_t b64_len);
void csg_asm_chacha20_xor(uint8_t *out, const uint8_t *in, size_t len,
                          const uint8_t key[32], uint32_t counter,
                          const uint8_t nonce[12]);
void csg_asm_aes128_ctr_xor(uint8_t *out, const uint8_t *in, size_t len,
                            const uint8_t key[16], const uint8_t nonce_ctr[16]);
int csg_asm_utf8_validate(const uint8_t *buf, size_t len);
size_t csg_asm_varint_decode(uint64_t *out, const uint8_t *buf, size_t len);
const uint8_t *csg_asm_strcasestr_ascii(const uint8_t *haystack, size_t hlen,
                                        const uint8_t *needle, size_t nlen);
size_t csg_asm_varint_encode(uint8_t *dst, uint64_t val);
ptrdiff_t csg_asm_connect_frame_peek(const uint8_t *buf, size_t len,
                                     uint8_t *out_flags, uint32_t *out_payload_len);
size_t csg_asm_sse_find_event_end(const uint8_t *buf, size_t len);
int csg_asm_memeq_avx2(const uint8_t *a, const uint8_t *b, size_t len);
size_t csg_asm_json_escape_len(const uint8_t *src, size_t len);
uint32_t csg_asm_crc32_ieee(uint32_t init, const uint8_t *buf, size_t len);
/* Standard FNV-1a 64-bit offset basis: 0xcbf29ce484222325ULL */
uint64_t csg_asm_fnv1a64(uint64_t init, const uint8_t *buf, size_t len);
void csg_asm_ascii_upper(uint8_t *dst, const uint8_t *src, size_t len);
size_t csg_asm_count_byte(const uint8_t *buf, size_t len, uint8_t byte);
size_t csg_asm_trim_ascii_ws(const uint8_t *buf, size_t len, size_t *out_start);
size_t csg_asm_common_prefix(const uint8_t *a, size_t alen, const uint8_t *b, size_t blen);
const uint8_t *csg_asm_memmem_avx2(const uint8_t *haystack, size_t hlen,
                                  const uint8_t *needle, size_t nlen);
void csg_asm_sha256_oneshot(uint8_t out[32], const uint8_t *msg, size_t msg_len);
void csg_asm_hmac_sha256(uint8_t out[32], const uint8_t *key, size_t key_len,
                         const uint8_t *msg, size_t msg_len);
size_t csg_asm_url_encode_len(const uint8_t *src, size_t len);
ptrdiff_t csg_asm_url_decode(uint8_t *dst, const uint8_t *src, size_t len);
size_t csg_asm_popcnt_u64_array(const uint64_t *buf, size_t count);
uint64_t csg_asm_xxhash64(uint64_t seed, const uint8_t *buf, size_t len);
void csg_asm_sha512_oneshot(uint8_t out[64], const uint8_t *msg, size_t msg_len);
void csg_asm_poly1305_mac(uint8_t tag[16], const uint8_t *msg, size_t len, const uint8_t key[32]);
size_t csg_asm_utf8_to_utf16_len(const uint8_t *buf, size_t len);
size_t csg_asm_count_codepoints(const uint8_t *buf, size_t len);
size_t csg_asm_find_char_any4(const uint8_t *buf, size_t len,
                              uint8_t c0, uint8_t c1, uint8_t c2, uint8_t c3);
ptrdiff_t csg_asm_lz4_decompress(const uint8_t *src, size_t src_len,
                                 uint8_t *dst, size_t dst_cap);
int csg_asm_is_binary_buf(const uint8_t *buf, size_t len);
size_t csg_asm_find_line_end(const uint8_t *buf, size_t len);
size_t csg_asm_find_line_start(const uint8_t *buf, size_t pos);
uint32_t csg_asm_adler32(uint32_t init, const uint8_t *buf, size_t len);
void csg_asm_xor_bytes(uint8_t *dst, const uint8_t *a, const uint8_t *b, size_t len);
uint64_t csg_asm_siphash24(const uint8_t key[16], const uint8_t *msg, size_t len);

#else

/* Portable C11 fallback for non-x86_64 builds (e.g. wasm32, arm64). */

static inline uint32_t csg_asm_caps(void) {
  return 0u;
}

static inline uint32_t csg_asm__rotr32(uint32_t x, unsigned n) {
  return (x >> n) | (x << (32u - n));
}

static inline void csg_asm_sha256_block(uint32_t state[8], const uint8_t *blocks, size_t nblocks) {
  static const uint32_t k[64] = {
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
  for (size_t b = 0; b < nblocks; ++b) {
    const uint8_t *p = blocks + b * 64u;
    uint32_t w[64];
    for (unsigned i = 0; i < 16u; ++i) {
      w[i] = ((uint32_t)p[i * 4u] << 24) |
             ((uint32_t)p[i * 4u + 1u] << 16) |
             ((uint32_t)p[i * 4u + 2u] << 8) |
             ((uint32_t)p[i * 4u + 3u]);
    }
    for (unsigned i = 16u; i < 64u; ++i) {
      uint32_t s0 = csg_asm__rotr32(w[i - 15u], 7u) ^ csg_asm__rotr32(w[i - 15u], 18u) ^ (w[i - 15u] >> 3);
      uint32_t s1 = csg_asm__rotr32(w[i - 2u], 17u) ^ csg_asm__rotr32(w[i - 2u], 19u) ^ (w[i - 2u] >> 10);
      w[i] = w[i - 16u] + s0 + w[i - 7u] + s1;
    }
    uint32_t a = state[0], bv = state[1], c = state[2], d = state[3];
    uint32_t e = state[4], f = state[5], g = state[6], h = state[7];
    for (unsigned i = 0; i < 64u; ++i) {
      uint32_t S1 = csg_asm__rotr32(e, 6u) ^ csg_asm__rotr32(e, 11u) ^ csg_asm__rotr32(e, 25u);
      uint32_t ch = (e & f) ^ ((~e) & g);
      uint32_t t1 = h + S1 + ch + k[i] + w[i];
      uint32_t S0 = csg_asm__rotr32(a, 2u) ^ csg_asm__rotr32(a, 13u) ^ csg_asm__rotr32(a, 22u);
      uint32_t maj = (a & bv) ^ (a & c) ^ (bv & c);
      uint32_t t2 = S0 + maj;
      h = g; g = f; f = e; e = d + t1;
      d = c; c = bv; bv = a; a = t1 + t2;
    }
    state[0] += a; state[1] += bv; state[2] += c; state[3] += d;
    state[4] += e; state[5] += f; state[6] += g; state[7] += h;
  }
}

static inline void csg_asm_ws_unmask(uint8_t *buf, size_t len, uint32_t mask_le) {
  uint8_t m[4] = {
    (uint8_t)(mask_le & 0xffu),
    (uint8_t)((mask_le >> 8) & 0xffu),
    (uint8_t)((mask_le >> 16) & 0xffu),
    (uint8_t)((mask_le >> 24) & 0xffu)
  };
  for (size_t i = 0; i < len; ++i) {
    buf[i] ^= m[i & 3u];
  }
}

static inline size_t csg_asm_find_crlf(const uint8_t *buf, size_t len) {
  if (len < 2u) {
    return SIZE_MAX;
  }
  for (size_t i = 0; i + 1u < len; ++i) {
    if (buf[i] == (uint8_t)'\r' && buf[i + 1u] == (uint8_t)'\n') {
      return i;
    }
  }
  return SIZE_MAX;
}

static inline uint32_t csg_asm_fnv1a32(const uint8_t *buf, size_t len, uint32_t seed) {
  uint32_t h = seed;
  for (size_t i = 0; i < len; ++i) {
    h ^= (uint32_t)buf[i];
    h *= 0x01000193u;
  }
  return h;
}

static inline int csg_asm_ct_eq(const uint8_t *a, const uint8_t *b, size_t len) {
  uint32_t diff = 0u;
  for (size_t i = 0; i < len; ++i) {
    diff |= (uint32_t)(a[i] ^ b[i]);
  }
  return diff == 0u;
}

static inline size_t csg_asm_json_scan_safe(const uint8_t *buf, size_t len) {
  for (size_t i = 0; i < len; ++i) {
    uint8_t c = buf[i];
    if (c < 0x20u || c == (uint8_t)'"' || c == (uint8_t)'\\') {
      return i;
    }
  }
  return len;
}

static inline void csg_asm_ascii_lower(uint8_t *dst, const uint8_t *src, size_t len) {
  for (size_t i = 0; i < len; ++i) {
    uint8_t c = src[i];
    if (c >= (uint8_t)'A' && c <= (uint8_t)'Z') {
      c = (uint8_t)(c | 0x20u);
    }
    dst[i] = c;
  }
}

static inline void csg_asm_hex_encode(char *dst, const uint8_t *src, size_t len) {
  static const char lut[16] = {
    '0', '1', '2', '3', '4', '5', '6', '7',
    '8', '9', 'a', 'b', 'c', 'd', 'e', 'f'
  };
  for (size_t i = 0; i < len; ++i) {
    uint8_t b = src[i];
    dst[i * 2u] = lut[(b >> 4) & 0x0fu];
    dst[i * 2u + 1u] = lut[b & 0x0fu];
  }
}

static inline int csg_asm__hex_val(unsigned char c) {
  if (c >= '0' && c <= '9') {
    return (int)(c - '0');
  }
  if (c >= 'a' && c <= 'f') {
    return (int)(c - 'a' + 10);
  }
  if (c >= 'A' && c <= 'F') {
    return (int)(c - 'A' + 10);
  }
  return -1;
}

static inline int csg_asm_hex_decode(uint8_t *dst, const char *src, size_t hex_len) {
  if ((hex_len & 1u) != 0u) {
    return 0;
  }
  for (size_t i = 0; i < hex_len; i += 2u) {
    int hi = csg_asm__hex_val((unsigned char)src[i]);
    int lo = csg_asm__hex_val((unsigned char)src[i + 1u]);
    if (hi < 0 || lo < 0) {
      return 0;
    }
    dst[i >> 1] = (uint8_t)((hi << 4) | lo);
  }
  return 1;
}

static inline size_t csg_asm_memchr2(const uint8_t *buf, size_t len, uint8_t c1, uint8_t c2) {
  for (size_t i = 0; i < len; ++i) {
    if (buf[i] == c1 || buf[i] == c2) {
      return i;
    }
  }
  return SIZE_MAX;
}

static inline uint32_t csg_asm_crc32c(const uint8_t *buf, size_t len, uint32_t seed) {
  uint32_t crc = ~seed;
  for (size_t i = 0; i < len; ++i) {
    crc ^= (uint32_t)buf[i];
    for (unsigned k = 0; k < 8u; ++k) {
      uint32_t mask = (uint32_t)-(int32_t)(crc & 1u);
      crc = (crc >> 1) ^ (0x82f63b78u & mask);
    }
  }
  return ~crc;
}

static inline size_t csg_asm_base64_encode(char *dst, const uint8_t *src, size_t len) {
  static const char lut[64] =
      "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  size_t out_len = 0u;
  size_t i = 0u;
  while (i + 3u <= len) {
    uint32_t v = ((uint32_t)src[i] << 16) | ((uint32_t)src[i + 1u] << 8) | (uint32_t)src[i + 2u];
    dst[out_len + 0u] = lut[(v >> 18) & 0x3fu];
    dst[out_len + 1u] = lut[(v >> 12) & 0x3fu];
    dst[out_len + 2u] = lut[(v >> 6) & 0x3fu];
    dst[out_len + 3u] = lut[v & 0x3fu];
    out_len += 4u;
    i += 3u;
  }
  size_t rem = len - i;
  if (rem == 1u) {
    uint32_t v = (uint32_t)src[i] << 16;
    dst[out_len + 0u] = lut[(v >> 18) & 0x3fu];
    dst[out_len + 1u] = lut[(v >> 12) & 0x3fu];
    dst[out_len + 2u] = '=';
    dst[out_len + 3u] = '=';
    out_len += 4u;
  } else if (rem == 2u) {
    uint32_t v = ((uint32_t)src[i] << 16) | ((uint32_t)src[i + 1u] << 8);
    dst[out_len + 0u] = lut[(v >> 18) & 0x3fu];
    dst[out_len + 1u] = lut[(v >> 12) & 0x3fu];
    dst[out_len + 2u] = lut[(v >> 6) & 0x3fu];
    dst[out_len + 3u] = '=';
    out_len += 4u;
  }
  return out_len;
}

static inline int csg_asm__b64_val(unsigned char c) {
  if (c >= 'A' && c <= 'Z') {
    return (int)(c - 'A');
  }
  if (c >= 'a' && c <= 'z') {
    return (int)(c - 'a' + 26);
  }
  if (c >= '0' && c <= '9') {
    return (int)(c - '0' + 52);
  }
  if (c == '+') {
    return 62;
  }
  if (c == '/') {
    return 63;
  }
  if (c == '=') {
    return 0xfe;
  }
  return 0xff;
}

static inline ptrdiff_t csg_asm_base64_decode(uint8_t *dst, const char *src, size_t b64_len) {
  if (b64_len == 0u) {
    return 0;
  }
  if ((b64_len & 3u) != 0u) {
    return -1;
  }
  size_t out_len = 0u;
  size_t i = 0u;
  while (i + 4u < b64_len) {
    int v0 = csg_asm__b64_val((unsigned char)src[i + 0u]);
    int v1 = csg_asm__b64_val((unsigned char)src[i + 1u]);
    int v2 = csg_asm__b64_val((unsigned char)src[i + 2u]);
    int v3 = csg_asm__b64_val((unsigned char)src[i + 3u]);
    if (((v0 | v1 | v2 | v3) & 0xc0) != 0) {
      return -1;
    }
    dst[out_len + 0u] = (uint8_t)((v0 << 2) | (v1 >> 4));
    dst[out_len + 1u] = (uint8_t)(((v1 & 0x0f) << 4) | (v2 >> 2));
    dst[out_len + 2u] = (uint8_t)(((v2 & 0x03) << 6) | v3);
    out_len += 3u;
    i += 4u;
  }
  int v0 = csg_asm__b64_val((unsigned char)src[i + 0u]);
  int v1 = csg_asm__b64_val((unsigned char)src[i + 1u]);
  int v2 = csg_asm__b64_val((unsigned char)src[i + 2u]);
  int v3 = csg_asm__b64_val((unsigned char)src[i + 3u]);
  if (((v0 | v1) & 0xc0) != 0) {
    return -1;
  }
  if (v2 == 0xfe) {
    if (v3 != 0xfe || (v1 & 0x0f) != 0) {
      return -1;
    }
    dst[out_len++] = (uint8_t)((v0 << 2) | (v1 >> 4));
  } else if (v2 == 0xff) {
    return -1;
  } else if (v3 == 0xfe) {
    if ((v2 & 0x03) != 0) {
      return -1;
    }
    dst[out_len++] = (uint8_t)((v0 << 2) | (v1 >> 4));
    dst[out_len++] = (uint8_t)(((v1 & 0x0f) << 4) | (v2 >> 2));
  } else if (v3 == 0xff) {
    return -1;
  } else {
    dst[out_len++] = (uint8_t)((v0 << 2) | (v1 >> 4));
    dst[out_len++] = (uint8_t)(((v1 & 0x0f) << 4) | (v2 >> 2));
    dst[out_len++] = (uint8_t)(((v2 & 0x03) << 6) | v3);
  }
  return (ptrdiff_t)out_len;
}

static inline uint32_t csg_asm__rotl32(uint32_t x, unsigned n) {
  return (x << n) | (x >> (32u - n));
}

static inline uint32_t csg_asm__load_le32(const uint8_t *p) {
  return ((uint32_t)p[0]) | ((uint32_t)p[1] << 8) | ((uint32_t)p[2] << 16) | ((uint32_t)p[3] << 24);
}

static inline void csg_asm__chacha_qr(uint32_t s[16], int a, int b, int c, int d) {
  s[a] += s[b]; s[d] ^= s[a]; s[d] = csg_asm__rotl32(s[d], 16u);
  s[c] += s[d]; s[b] ^= s[c]; s[b] = csg_asm__rotl32(s[b], 12u);
  s[a] += s[b]; s[d] ^= s[a]; s[d] = csg_asm__rotl32(s[d], 8u);
  s[c] += s[d]; s[b] ^= s[c]; s[b] = csg_asm__rotl32(s[b], 7u);
}

static inline void csg_asm_chacha20_xor(uint8_t *out, const uint8_t *in, size_t len,
                                        const uint8_t key[32], uint32_t counter,
                                        const uint8_t nonce[12]) {
  uint32_t init[16];
  init[0] = 0x61707865u;
  init[1] = 0x3320646eu;
  init[2] = 0x79622d32u;
  init[3] = 0x6b206574u;
  for (int i = 0; i < 8; ++i) {
    init[4 + i] = csg_asm__load_le32(key + i * 4);
  }
  init[12] = counter;
  init[13] = csg_asm__load_le32(nonce + 0);
  init[14] = csg_asm__load_le32(nonce + 4);
  init[15] = csg_asm__load_le32(nonce + 8);

  size_t off = 0u;
  while (off < len) {
    uint32_t s[16];
    for (int i = 0; i < 16; ++i) {
      s[i] = init[i];
    }
    for (int r = 0; r < 10; ++r) {
      csg_asm__chacha_qr(s, 0, 4, 8, 12);
      csg_asm__chacha_qr(s, 1, 5, 9, 13);
      csg_asm__chacha_qr(s, 2, 6, 10, 14);
      csg_asm__chacha_qr(s, 3, 7, 11, 15);
      csg_asm__chacha_qr(s, 0, 5, 10, 15);
      csg_asm__chacha_qr(s, 1, 6, 11, 12);
      csg_asm__chacha_qr(s, 2, 7, 8, 13);
      csg_asm__chacha_qr(s, 3, 4, 9, 14);
    }
    uint8_t ks[64];
    for (int i = 0; i < 16; ++i) {
      uint32_t w = s[i] + init[i];
      ks[i * 4 + 0] = (uint8_t)(w & 0xffu);
      ks[i * 4 + 1] = (uint8_t)((w >> 8) & 0xffu);
      ks[i * 4 + 2] = (uint8_t)((w >> 16) & 0xffu);
      ks[i * 4 + 3] = (uint8_t)((w >> 24) & 0xffu);
    }
    size_t chunk = (len - off < 64u) ? (len - off) : 64u;
    for (size_t i = 0u; i < chunk; ++i) {
      out[off + i] = (uint8_t)(in[off + i] ^ ks[i]);
    }
    init[12] += 1u;
    off += chunk;
  }
}

static inline uint8_t csg_asm__aes_xtime(uint8_t x) {
  return (uint8_t)((x << 1) ^ ((x & 0x80u) ? 0x1bu : 0x00u));
}

static inline void csg_asm_aes128_ctr_xor(uint8_t *out, const uint8_t *in, size_t len,
                                          const uint8_t key[16], const uint8_t nonce_ctr[16]) {
  static const uint8_t sbox[256] = {
    0x63,0x7c,0x77,0x7b,0xf2,0x6b,0x6f,0xc5,0x30,0x01,0x67,0x2b,0xfe,0xd7,0xab,0x76,
    0xca,0x82,0xc9,0x7d,0xfa,0x59,0x47,0xf0,0xad,0xd4,0xa2,0xaf,0x9c,0xa4,0x72,0xc0,
    0xb7,0xfd,0x93,0x26,0x36,0x3f,0xf7,0xcc,0x34,0xa5,0xe5,0xf1,0x71,0xd8,0x31,0x15,
    0x04,0xc7,0x23,0xc3,0x18,0x96,0x05,0x9a,0x07,0x12,0x80,0xe2,0xeb,0x27,0xb2,0x75,
    0x09,0x83,0x2c,0x1a,0x1b,0x6e,0x5a,0xa0,0x52,0x3b,0xd6,0xb3,0x29,0xe3,0x2f,0x84,
    0x53,0xd1,0x00,0xed,0x20,0xfc,0xb1,0x5b,0x6a,0xcb,0xbe,0x39,0x4a,0x4c,0x58,0xcf,
    0xd0,0xef,0xaa,0xfb,0x43,0x4d,0x33,0x85,0x45,0xf9,0x02,0x7f,0x50,0x3c,0x9f,0xa8,
    0x51,0xa3,0x40,0x8f,0x92,0x9d,0x38,0xf5,0xbc,0xb6,0xda,0x21,0x10,0xff,0xf3,0xd2,
    0xcd,0x0c,0x13,0xec,0x5f,0x97,0x44,0x17,0xc4,0xa7,0x7e,0x3d,0x64,0x5d,0x19,0x73,
    0x60,0x81,0x4f,0xdc,0x22,0x2a,0x90,0x88,0x46,0xee,0xb8,0x14,0xde,0x5e,0x0b,0xdb,
    0xe0,0x32,0x3a,0x0a,0x49,0x06,0x24,0x5c,0xc2,0xd3,0xac,0x62,0x91,0x95,0xe4,0x79,
    0xe7,0xc8,0x37,0x6d,0x8d,0xd5,0x4e,0xa9,0x6c,0x56,0xf4,0xea,0x65,0x7a,0xae,0x08,
    0xba,0x78,0x25,0x2e,0x1c,0xa6,0xb4,0xc6,0xe8,0xdd,0x74,0x1f,0x4b,0xbd,0x8b,0x8a,
    0x70,0x3e,0xb5,0x66,0x48,0x03,0xf6,0x0e,0x61,0x35,0x57,0xb9,0x86,0xc1,0x1d,0x9e,
    0xe1,0xf8,0x98,0x11,0x69,0xd9,0x8e,0x94,0x9b,0x1e,0x87,0xe9,0xce,0x55,0x28,0xdf,
    0x8c,0xa1,0x89,0x0d,0xbf,0xe6,0x42,0x68,0x41,0x99,0x2d,0x0f,0xb0,0x54,0xbb,0x16
  };
  static const uint8_t rcon[10] = {0x01,0x02,0x04,0x08,0x10,0x20,0x40,0x80,0x1b,0x36};
  uint8_t rk[176];
  for (int i = 0; i < 16; ++i) {
    rk[i] = key[i];
  }
  for (int r = 0; r < 10; ++r) {
    uint8_t *prev = rk + r * 16;
    uint8_t *cur = prev + 16;
    cur[0] = (uint8_t)(prev[0] ^ sbox[prev[13]] ^ rcon[r]);
    cur[1] = (uint8_t)(prev[1] ^ sbox[prev[14]]);
    cur[2] = (uint8_t)(prev[2] ^ sbox[prev[15]]);
    cur[3] = (uint8_t)(prev[3] ^ sbox[prev[12]]);
    for (int i = 4; i < 16; ++i) {
      cur[i] = (uint8_t)(prev[i] ^ cur[i - 4]);
    }
  }
  uint8_t ctr[16];
  for (int i = 0; i < 16; ++i) {
    ctr[i] = nonce_ctr[i];
  }
  size_t off = 0u;
  while (off < len) {
    uint8_t s[16];
    for (int i = 0; i < 16; ++i) {
      s[i] = (uint8_t)(ctr[i] ^ rk[i]);
    }
    for (int r = 1; r <= 10; ++r) {
      uint8_t t[16];
      for (int i = 0; i < 16; ++i) {
        t[i] = sbox[s[i]];
      }
      /* ShiftRows */
      s[0] = t[0];  s[1] = t[5];  s[2] = t[10]; s[3] = t[15];
      s[4] = t[4];  s[5] = t[9];  s[6] = t[14]; s[7] = t[3];
      s[8] = t[8];  s[9] = t[13]; s[10] = t[2]; s[11] = t[7];
      s[12] = t[12]; s[13] = t[1]; s[14] = t[6]; s[15] = t[11];
      if (r < 10) {
        for (int c = 0; c < 4; ++c) {
          uint8_t *col = s + c * 4;
          uint8_t a = col[0], b = col[1], cv = col[2], d = col[3];
          uint8_t u = (uint8_t)(a ^ b ^ cv ^ d);
          col[0] = (uint8_t)(a ^ u ^ csg_asm__aes_xtime((uint8_t)(a ^ b)));
          col[1] = (uint8_t)(b ^ u ^ csg_asm__aes_xtime((uint8_t)(b ^ cv)));
          col[2] = (uint8_t)(cv ^ u ^ csg_asm__aes_xtime((uint8_t)(cv ^ d)));
          col[3] = (uint8_t)(d ^ u ^ csg_asm__aes_xtime((uint8_t)(d ^ a)));
        }
      }
      for (int i = 0; i < 16; ++i) {
        s[i] ^= rk[r * 16 + i];
      }
    }
    size_t chunk = (len - off < 16u) ? (len - off) : 16u;
    for (size_t i = 0u; i < chunk; ++i) {
      out[off + i] = (uint8_t)(in[off + i] ^ s[i]);
    }
    for (int i = 15; i >= 0; --i) {
      if (++ctr[i] != 0u) {
        break;
      }
    }
    off += chunk;
  }
}

static inline int csg_asm_utf8_validate(const uint8_t *buf, size_t len) {
  size_t i = 0u;
  while (i < len) {
    uint8_t b0 = buf[i];
    if (b0 < 0x80u) {
      ++i;
    } else if (b0 >= 0xc2u && b0 <= 0xdfu) {
      if (i + 1u >= len || (buf[i + 1u] & 0xc0u) != 0x80u) {
        return 0;
      }
      i += 2u;
    } else if (b0 >= 0xe0u && b0 <= 0xefu) {
      if (i + 2u >= len) {
        return 0;
      }
      uint8_t b1 = buf[i + 1u];
      uint8_t b2 = buf[i + 2u];
      if ((b2 & 0xc0u) != 0x80u) {
        return 0;
      }
      if (b0 == 0xe0u) {
        if (b1 < 0xa0u || b1 > 0xbfu) return 0;
      } else if (b0 == 0xedu) {
        if (b1 < 0x80u || b1 > 0x9fu) return 0;
      } else {
        if ((b1 & 0xc0u) != 0x80u) return 0;
      }
      i += 3u;
    } else if (b0 >= 0xf0u && b0 <= 0xf4u) {
      if (i + 3u >= len) {
        return 0;
      }
      uint8_t b1 = buf[i + 1u];
      uint8_t b2 = buf[i + 2u];
      uint8_t b3 = buf[i + 3u];
      if ((b2 & 0xc0u) != 0x80u || (b3 & 0xc0u) != 0x80u) {
        return 0;
      }
      if (b0 == 0xf0u) {
        if (b1 < 0x90u || b1 > 0xbfu) return 0;
      } else if (b0 == 0xf4u) {
        if (b1 < 0x80u || b1 > 0x8fu) return 0;
      } else {
        if ((b1 & 0xc0u) != 0x80u) return 0;
      }
      i += 4u;
    } else {
      return 0;
    }
  }
  return 1;
}

static inline size_t csg_asm_varint_decode(uint64_t *out, const uint8_t *buf, size_t len) {
  uint64_t val = 0u;
  size_t limit = (len < 10u) ? len : 10u;
  for (size_t i = 0u; i < limit; ++i) {
    uint8_t b = buf[i];
    if (i == 9u && b > 0x01u) {
      return 0u;
    }
    val |= (uint64_t)(b & 0x7fu) << (i * 7u);
    if ((b & 0x80u) == 0u) {
      *out = val;
      return i + 1u;
    }
  }
  return 0u;
}

static inline const uint8_t *csg_asm_strcasestr_ascii(const uint8_t *haystack, size_t hlen,
                                                      const uint8_t *needle, size_t nlen) {
  if (nlen == 0u) {
    return haystack;
  }
  if (nlen > hlen) {
    return NULL;
  }
  size_t last = hlen - nlen;
  for (size_t i = 0u; i <= last; ++i) {
    size_t j = 0u;
    while (j < nlen) {
      uint8_t a = haystack[i + j];
      uint8_t b = needle[j];
      if (a >= (uint8_t)'A' && a <= (uint8_t)'Z') a = (uint8_t)(a | 0x20u);
      if (b >= (uint8_t)'A' && b <= (uint8_t)'Z') b = (uint8_t)(b | 0x20u);
      if (a != b) break;
      ++j;
    }
    if (j == nlen) {
      return haystack + i;
    }
  }
  return NULL;
}

static inline size_t csg_asm_varint_encode(uint8_t *dst, uint64_t val) {
  size_t n = 0u;
  while (val >= 0x80u) {
    dst[n++] = (uint8_t)((val & 0x7fu) | 0x80u);
    val >>= 7;
  }
  dst[n++] = (uint8_t)val;
  return n;
}

static inline ptrdiff_t csg_asm_connect_frame_peek(const uint8_t *buf, size_t len,
                                                   uint8_t *out_flags,
                                                   uint32_t *out_payload_len) {
  if (len < 5u) {
    return 0;
  }
  uint8_t flags = buf[0];
  uint32_t payload_len = ((uint32_t)buf[1] << 24) |
                         ((uint32_t)buf[2] << 16) |
                         ((uint32_t)buf[3] << 8) |
                         (uint32_t)buf[4];
  if ((flags & 0xfcu) != 0u || payload_len > 0x7ffffffau) {
    return -1;
  }
  if (out_flags != NULL) {
    *out_flags = flags;
  }
  if (out_payload_len != NULL) {
    *out_payload_len = payload_len;
  }
  return (ptrdiff_t)(5u + payload_len);
}

static inline size_t csg_asm_sse_find_event_end(const uint8_t *buf, size_t len) {
  for (size_t i = 0u; i + 1u < len; ++i) {
    if (buf[i] == (uint8_t)'\n' && buf[i + 1u] == (uint8_t)'\n') {
      return i + 2u;
    }
    if (i + 3u < len &&
        buf[i] == (uint8_t)'\r' && buf[i + 1u] == (uint8_t)'\n' &&
        buf[i + 2u] == (uint8_t)'\r' && buf[i + 3u] == (uint8_t)'\n') {
      return i + 4u;
    }
  }
  return SIZE_MAX;
}

static inline int csg_asm_memeq_avx2(const uint8_t *a, const uint8_t *b, size_t len) {
  for (size_t i = 0u; i < len; ++i) {
    if (a[i] != b[i]) {
      return 0;
    }
  }
  return 1;
}

static inline size_t csg_asm_json_escape_len(const uint8_t *src, size_t len) {
  size_t total = 0u;
  for (size_t i = 0u; i < len; ++i) {
    uint8_t c = src[i];
    if (c == (uint8_t)'"' || c == (uint8_t)'\\' ||
        c == (uint8_t)'\b' || c == (uint8_t)'\f' ||
        c == (uint8_t)'\n' || c == (uint8_t)'\r' || c == (uint8_t)'\t') {
      total += 2u;
    } else if (c < 0x20u) {
      total += 6u;
    } else {
      total += 1u;
    }
  }
  return total;
}

static inline uint32_t csg_asm_crc32_ieee(uint32_t init, const uint8_t *buf, size_t len) {
  uint32_t crc = ~init;
  for (size_t i = 0u; i < len; ++i) {
    crc ^= (uint32_t)buf[i];
    for (unsigned k = 0u; k < 8u; ++k) {
      uint32_t mask = (uint32_t)-(int32_t)(crc & 1u);
      crc = (crc >> 1) ^ (0xedb88320u & mask);
    }
  }
  return ~crc;
}

/* Standard FNV-1a 64-bit offset basis: 0xcbf29ce484222325ULL */
static inline uint64_t csg_asm_fnv1a64(uint64_t init, const uint8_t *buf, size_t len) {
  uint64_t h = init;
  for (size_t i = 0u; i < len; ++i) {
    h ^= (uint64_t)buf[i];
    h *= 0x100000001b3ULL;
  }
  return h;
}

static inline void csg_asm_ascii_upper(uint8_t *dst, const uint8_t *src, size_t len) {
  for (size_t i = 0u; i < len; ++i) {
    uint8_t c = src[i];
    if (c >= (uint8_t)'a' && c <= (uint8_t)'z') {
      c = (uint8_t)(c ^ 0x20u);
    }
    dst[i] = c;
  }
}

static inline size_t csg_asm_count_byte(const uint8_t *buf, size_t len, uint8_t byte) {
  size_t count = 0u;
  for (size_t i = 0u; i < len; ++i) {
    if (buf[i] == byte) {
      ++count;
    }
  }
  return count;
}

static inline int csg_asm__is_ascii_ws(uint8_t c) {
  return c == (uint8_t)' ' || c == (uint8_t)'\t' ||
         c == (uint8_t)'\r' || c == (uint8_t)'\n';
}

static inline size_t csg_asm_trim_ascii_ws(const uint8_t *buf, size_t len, size_t *out_start) {
  size_t start = 0u;
  while (start < len && csg_asm__is_ascii_ws(buf[start])) {
    ++start;
  }
  if (start == len) {
    if (out_start != NULL) {
      *out_start = 0u;
    }
    return 0u;
  }
  size_t end = len;
  while (end > start && csg_asm__is_ascii_ws(buf[end - 1u])) {
    --end;
  }
  if (out_start != NULL) {
    *out_start = start;
  }
  return end - start;
}

static inline size_t csg_asm_common_prefix(const uint8_t *a, size_t alen,
                                           const uint8_t *b, size_t blen) {
  size_t n = (alen < blen) ? alen : blen;
  for (size_t i = 0u; i < n; ++i) {
    if (a[i] != b[i]) {
      return i;
    }
  }
  return n;
}

static inline const uint8_t *csg_asm_memmem_avx2(const uint8_t *haystack, size_t hlen,
                                                 const uint8_t *needle, size_t nlen) {
  if (nlen == 0u) {
    return haystack;
  }
  if (nlen > hlen) {
    return NULL;
  }
  size_t last = hlen - nlen;
  uint8_t first = needle[0];
  for (size_t i = 0u; i <= last; ++i) {
    if (haystack[i] == first) {
      size_t j = 1u;
      while (j < nlen && haystack[i + j] == needle[j]) {
        ++j;
      }
      if (j == nlen) {
        return haystack + i;
      }
    }
  }
  return NULL;
}

static inline void csg_asm_sha256_oneshot(uint8_t out[32], const uint8_t *msg, size_t msg_len) {
  uint32_t state[8] = {
    0x6a09e667u, 0xbb67ae85u, 0x3c6ef372u, 0xa54ff53au,
    0x510e527fu, 0x9b05688cu, 0x1f83d9abu, 0x5be0cd19u
  };
  size_t full_blocks = msg_len / 64u;
  if (full_blocks > 0u) {
    csg_asm_sha256_block(state, msg, full_blocks);
  }
  uint8_t tail[128];
  for (size_t i = 0u; i < 128u; ++i) {
    tail[i] = 0u;
  }
  size_t rem = msg_len % 64u;
  for (size_t i = 0u; i < rem; ++i) {
    tail[i] = msg[full_blocks * 64u + i];
  }
  tail[rem] = 0x80u;
  size_t ntail = (rem + 9u <= 64u) ? 1u : 2u;
  uint64_t bitlen = (uint64_t)msg_len * 8u;
  size_t len_off = ntail * 64u - 8u;
  for (int i = 0; i < 8; ++i) {
    tail[len_off + (size_t)i] = (uint8_t)((bitlen >> (56 - 8 * i)) & 0xffu);
  }
  csg_asm_sha256_block(state, tail, ntail);
  for (int i = 0; i < 8; ++i) {
    out[i * 4 + 0] = (uint8_t)((state[i] >> 24) & 0xffu);
    out[i * 4 + 1] = (uint8_t)((state[i] >> 16) & 0xffu);
    out[i * 4 + 2] = (uint8_t)((state[i] >> 8) & 0xffu);
    out[i * 4 + 3] = (uint8_t)(state[i] & 0xffu);
  }
}

static inline void csg_asm_hmac_sha256(uint8_t out[32], const uint8_t *key, size_t key_len,
                                       const uint8_t *msg, size_t msg_len) {
  uint8_t kblock[64];
  for (size_t i = 0u; i < 64u; ++i) {
    kblock[i] = 0u;
  }
  if (key_len > 64u) {
    csg_asm_sha256_oneshot(kblock, key, key_len);
  } else {
    for (size_t i = 0u; i < key_len; ++i) {
      kblock[i] = key[i];
    }
  }
  uint8_t ipad[64];
  uint8_t opad[64];
  for (size_t i = 0u; i < 64u; ++i) {
    ipad[i] = (uint8_t)(kblock[i] ^ 0x36u);
    opad[i] = (uint8_t)(kblock[i] ^ 0x5cu);
  }

  uint32_t state[8] = {
    0x6a09e667u, 0xbb67ae85u, 0x3c6ef372u, 0xa54ff53au,
    0x510e527fu, 0x9b05688cu, 0x1f83d9abu, 0x5be0cd19u
  };
  csg_asm_sha256_block(state, ipad, 1u);
  size_t full = msg_len / 64u;
  if (full > 0u) {
    csg_asm_sha256_block(state, msg, full);
  }
  uint8_t tail[128];
  for (size_t i = 0u; i < 128u; ++i) {
    tail[i] = 0u;
  }
  size_t rem = msg_len % 64u;
  for (size_t i = 0u; i < rem; ++i) {
    tail[i] = msg[full * 64u + i];
  }
  tail[rem] = 0x80u;
  size_t ntail = (rem + 9u <= 64u) ? 1u : 2u;
  uint64_t bitlen = ((uint64_t)msg_len + 64u) * 8u;
  size_t len_off = ntail * 64u - 8u;
  for (int i = 0; i < 8; ++i) {
    tail[len_off + (size_t)i] = (uint8_t)((bitlen >> (56 - 8 * i)) & 0xffu);
  }
  csg_asm_sha256_block(state, tail, ntail);
  uint8_t inner_hash[32];
  for (int i = 0; i < 8; ++i) {
    inner_hash[i * 4 + 0] = (uint8_t)((state[i] >> 24) & 0xffu);
    inner_hash[i * 4 + 1] = (uint8_t)((state[i] >> 16) & 0xffu);
    inner_hash[i * 4 + 2] = (uint8_t)((state[i] >> 8) & 0xffu);
    inner_hash[i * 4 + 3] = (uint8_t)(state[i] & 0xffu);
  }

  state[0] = 0x6a09e667u;
  state[1] = 0xbb67ae85u;
  state[2] = 0x3c6ef372u;
  state[3] = 0xa54ff53au;
  state[4] = 0x510e527fu;
  state[5] = 0x9b05688cu;
  state[6] = 0x1f83d9abu;
  state[7] = 0x5be0cd19u;
  csg_asm_sha256_block(state, opad, 1u);
  for (size_t i = 0u; i < 64u; ++i) {
    tail[i] = 0u;
  }
  for (size_t i = 0u; i < 32u; ++i) {
    tail[i] = inner_hash[i];
  }
  tail[32] = 0x80u;
  tail[62] = 0x03u;
  tail[63] = 0x00u;
  csg_asm_sha256_block(state, tail, 1u);
  for (int i = 0; i < 8; ++i) {
    out[i * 4 + 0] = (uint8_t)((state[i] >> 24) & 0xffu);
    out[i * 4 + 1] = (uint8_t)((state[i] >> 16) & 0xffu);
    out[i * 4 + 2] = (uint8_t)((state[i] >> 8) & 0xffu);
    out[i * 4 + 3] = (uint8_t)(state[i] & 0xffu);
  }
}

static inline size_t csg_asm_url_encode_len(const uint8_t *src, size_t len) {
  size_t total = 0u;
  for (size_t i = 0u; i < len; ++i) {
    uint8_t c = src[i];
    if ((c >= (uint8_t)'A' && c <= (uint8_t)'Z') ||
        (c >= (uint8_t)'a' && c <= (uint8_t)'z') ||
        (c >= (uint8_t)'0' && c <= (uint8_t)'9') ||
        c == (uint8_t)'-' || c == (uint8_t)'_' ||
        c == (uint8_t)'.' || c == (uint8_t)'~') {
      total += 1u;
    } else {
      total += 3u;
    }
  }
  return total;
}

static inline ptrdiff_t csg_asm_url_decode(uint8_t *dst, const uint8_t *src, size_t len) {
  size_t i = 0u;
  size_t o = 0u;
  while (i < len) {
    uint8_t c = src[i];
    if (c == (uint8_t)'%') {
      if (i + 2u >= len) {
        return -1;
      }
      int hi = csg_asm__hex_val(src[i + 1u]);
      int lo = csg_asm__hex_val(src[i + 2u]);
      if (hi < 0 || lo < 0) {
        return -1;
      }
      dst[o++] = (uint8_t)((hi << 4) | lo);
      i += 3u;
    } else {
      dst[o++] = c;
      i += 1u;
    }
  }
  return (ptrdiff_t)o;
}

static inline size_t csg_asm_popcnt_u64_array(const uint64_t *buf, size_t count) {
  size_t total = 0u;
  for (size_t i = 0u; i < count; ++i) {
    uint64_t x = buf[i];
    x -= (x >> 1) & 0x5555555555555555ULL;
    x = (x & 0x3333333333333333ULL) + ((x >> 2) & 0x3333333333333333ULL);
    x = (x + (x >> 4)) & 0x0f0f0f0f0f0f0f0fULL;
    total += (size_t)((x * 0x0101010101010101ULL) >> 56);
  }
  return total;
}

static inline uint64_t csg_asm__rotl64(uint64_t x, unsigned n) {
  return (x << n) | (x >> (64u - n));
}

static inline uint64_t csg_asm__load_le64(const uint8_t *p) {
  return ((uint64_t)p[0]) |
         ((uint64_t)p[1] << 8) |
         ((uint64_t)p[2] << 16) |
         ((uint64_t)p[3] << 24) |
         ((uint64_t)p[4] << 32) |
         ((uint64_t)p[5] << 40) |
         ((uint64_t)p[6] << 48) |
         ((uint64_t)p[7] << 56);
}

static inline uint64_t csg_asm__xxh64_round(uint64_t acc, uint64_t input) {
  acc += input * 0xC2B2AE3D27D4EB4FULL;
  acc = csg_asm__rotl64(acc, 31u);
  acc *= 0x9E3779B185EBCA87ULL;
  return acc;
}

static inline uint64_t csg_asm__xxh64_merge_round(uint64_t acc, uint64_t val) {
  val = csg_asm__xxh64_round(0ULL, val);
  acc ^= val;
  acc = acc * 0x9E3779B185EBCA87ULL + 0x85EBCA77C2B2AE63ULL;
  return acc;
}

static inline uint64_t csg_asm_xxhash64(uint64_t seed, const uint8_t *buf, size_t len) {
  const uint64_t p1 = 0x9E3779B185EBCA87ULL;
  const uint64_t p2 = 0xC2B2AE3D27D4EB4FULL;
  const uint64_t p3 = 0x165667B19E3779F9ULL;
  const uint64_t p4 = 0x85EBCA77C2B2AE63ULL;
  const uint64_t p5 = 0x27D4EB2F165667C5ULL;

  const uint8_t *p = buf;
  size_t rem = len;
  uint64_t h64;

  if (len >= 32u) {
    uint64_t v1 = seed + p1 + p2;
    uint64_t v2 = seed + p2;
    uint64_t v3 = seed;
    uint64_t v4 = seed - p1;
    do {
      v1 = csg_asm__xxh64_round(v1, csg_asm__load_le64(p + 0u));
      v2 = csg_asm__xxh64_round(v2, csg_asm__load_le64(p + 8u));
      v3 = csg_asm__xxh64_round(v3, csg_asm__load_le64(p + 16u));
      v4 = csg_asm__xxh64_round(v4, csg_asm__load_le64(p + 24u));
      p += 32u;
      rem -= 32u;
    } while (rem >= 32u);

    h64 = csg_asm__rotl64(v1, 1u) +
          csg_asm__rotl64(v2, 7u) +
          csg_asm__rotl64(v3, 12u) +
          csg_asm__rotl64(v4, 18u);
    h64 = csg_asm__xxh64_merge_round(h64, v1);
    h64 = csg_asm__xxh64_merge_round(h64, v2);
    h64 = csg_asm__xxh64_merge_round(h64, v3);
    h64 = csg_asm__xxh64_merge_round(h64, v4);
  } else {
    h64 = seed + p5;
  }

  h64 += (uint64_t)len;

  while (rem >= 8u) {
    uint64_t k1 = csg_asm__xxh64_round(0ULL, csg_asm__load_le64(p));
    h64 ^= k1;
    h64 = csg_asm__rotl64(h64, 27u) * p1 + p4;
    p += 8u;
    rem -= 8u;
  }

  if (rem >= 4u) {
    h64 ^= (uint64_t)csg_asm__load_le32(p) * p1;
    h64 = csg_asm__rotl64(h64, 23u) * p2 + p3;
    p += 4u;
    rem -= 4u;
  }

  while (rem > 0u) {
    h64 ^= (uint64_t)(*p) * p5;
    h64 = csg_asm__rotl64(h64, 11u) * p1;
    p += 1u;
    rem -= 1u;
  }

  h64 ^= h64 >> 33;
  h64 *= p2;
  h64 ^= h64 >> 29;
  h64 *= p3;
  h64 ^= h64 >> 32;
  return h64;
}

static inline uint64_t csg_asm__rotr64(uint64_t x, unsigned n) {
  return (x >> n) | (x << (64u - n));
}

static inline uint64_t csg_asm__load_be64(const uint8_t *p) {
  return ((uint64_t)p[0] << 56) |
         ((uint64_t)p[1] << 48) |
         ((uint64_t)p[2] << 40) |
         ((uint64_t)p[3] << 32) |
         ((uint64_t)p[4] << 24) |
         ((uint64_t)p[5] << 16) |
         ((uint64_t)p[6] << 8) |
         ((uint64_t)p[7]);
}

static inline void csg_asm__sha512_block(uint64_t state[8], const uint8_t *p) {
  static const uint64_t k[80] = {
    0x428a2f98d728ae22ULL, 0x7137449123ef65cdULL, 0xb5c0fbcfec4d3b2fULL, 0xe9b5dba58189dbbcULL,
    0x3956c25bf348b538ULL, 0x59f111f1b605d019ULL, 0x923f82a4af194f9bULL, 0xab1c5ed5da6d8118ULL,
    0xd807aa98a3030242ULL, 0x12835b0145706fbeULL, 0x243185be4ee4b28cULL, 0x550c7dc3d5ffb4e2ULL,
    0x72be5d74f27b896fULL, 0x80deb1fe3b1696b1ULL, 0x9bdc06a725c71235ULL, 0xc19bf174cf692694ULL,
    0xe49b69c19ef14ad2ULL, 0xefbe4786384f25e3ULL, 0x0fc19dc68b8cd5b5ULL, 0x240ca1cc77ac9c65ULL,
    0x2de92c6f592b0275ULL, 0x4a7484aa6ea6e483ULL, 0x5cb0a9dcbd41fbd4ULL, 0x76f988da831153b5ULL,
    0x983e5152ee66dfabULL, 0xa831c66d2db43210ULL, 0xb00327c898fb213fULL, 0xbf597fc7beef0ee4ULL,
    0xc6e00bf33da88fc2ULL, 0xd5a79147930aa725ULL, 0x06ca6351e003826fULL, 0x142929670a0e6e70ULL,
    0x27b70a8546d22ffcULL, 0x2e1b21385c26c926ULL, 0x4d2c6dfc5ac42aedULL, 0x53380d139d95b3dfULL,
    0x650a73548baf63deULL, 0x766a0abb3c77b2a8ULL, 0x81c2c92e47edaee6ULL, 0x92722c851482353bULL,
    0xa2bfe8a14cf10364ULL, 0xa81a664bbc423001ULL, 0xc24b8b70d0f89791ULL, 0xc76c51a30654be30ULL,
    0xd192e819d6ef5218ULL, 0xd69906245565a910ULL, 0xf40e35855771202aULL, 0x106aa07032bbd1b8ULL,
    0x19a4c116b8d2d0c8ULL, 0x1e376c085141ab53ULL, 0x2748774cdf8eeb99ULL, 0x34b0bcb5e19b48a8ULL,
    0x391c0cb3c5c95a63ULL, 0x4ed8aa4ae3418acbULL, 0x5b9cca4f7763e373ULL, 0x682e6ff3d6b2b8a3ULL,
    0x748f82ee5defb2fcULL, 0x78a5636f43172f60ULL, 0x84c87814a1f0ab72ULL, 0x8cc702081a6439ecULL,
    0x90befffa23631e28ULL, 0xa4506cebde82bde9ULL, 0xbef9a3f7b2c67915ULL, 0xc67178f2e372532bULL,
    0xca273eceea26619cULL, 0xd186b8c721c0c207ULL, 0xeada7dd6cde0eb1eULL, 0xf57d4f7fee6ed178ULL,
    0x06f067aa72176fbaULL, 0x0a637dc5a2c898a6ULL, 0x113f9804bef90daeULL, 0x1b710b35131c471bULL,
    0x28db77f523047d84ULL, 0x32caab7b40c72493ULL, 0x3c9ebe0a15c9bebcULL, 0x431d67c49c100d4cULL,
    0x4cc5d4becb3e42b6ULL, 0x597f299cfc657e2aULL, 0x5fcb6fab3ad6faecULL, 0x6c44198c4a475817ULL
  };
  uint64_t w[80];
  for (unsigned i = 0u; i < 16u; ++i) {
    w[i] = csg_asm__load_be64(p + i * 8u);
  }
  for (unsigned i = 16u; i < 80u; ++i) {
    uint64_t s0 = csg_asm__rotr64(w[i - 15u], 1u) ^ csg_asm__rotr64(w[i - 15u], 8u) ^ (w[i - 15u] >> 7);
    uint64_t s1 = csg_asm__rotr64(w[i - 2u], 19u) ^ csg_asm__rotr64(w[i - 2u], 61u) ^ (w[i - 2u] >> 6);
    w[i] = w[i - 16u] + s0 + w[i - 7u] + s1;
  }
  uint64_t a = state[0], b = state[1], c = state[2], d = state[3];
  uint64_t e = state[4], f = state[5], g = state[6], h = state[7];
  for (unsigned i = 0u; i < 80u; ++i) {
    uint64_t S1 = csg_asm__rotr64(e, 14u) ^ csg_asm__rotr64(e, 18u) ^ csg_asm__rotr64(e, 41u);
    uint64_t ch = (e & f) ^ ((~e) & g);
    uint64_t t1 = h + S1 + ch + k[i] + w[i];
    uint64_t S0 = csg_asm__rotr64(a, 28u) ^ csg_asm__rotr64(a, 34u) ^ csg_asm__rotr64(a, 39u);
    uint64_t maj = (a & b) ^ (a & c) ^ (b & c);
    uint64_t t2 = S0 + maj;
    h = g; g = f; f = e; e = d + t1;
    d = c; c = b; b = a; a = t1 + t2;
  }
  state[0] += a; state[1] += b; state[2] += c; state[3] += d;
  state[4] += e; state[5] += f; state[6] += g; state[7] += h;
}

static inline void csg_asm_sha512_oneshot(uint8_t out[64], const uint8_t *msg, size_t msg_len) {
  uint64_t state[8] = {
    0x6a09e667f3bcc908ULL, 0xbb67ae8584caa73bULL, 0x3c6ef372fe94f82bULL, 0xa54ff53a5f1d36f1ULL,
    0x510e527fade682d1ULL, 0x9b05688c2b3e6c1fULL, 0x1f83d9abfb41bd6bULL, 0x5be0cd19137e2179ULL
  };
  size_t full_blocks = msg_len / 128u;
  for (size_t i = 0u; i < full_blocks; ++i) {
    csg_asm__sha512_block(state, msg + i * 128u);
  }
  uint8_t tail[256];
  for (size_t i = 0u; i < 256u; ++i) {
    tail[i] = 0u;
  }
  size_t rem = msg_len % 128u;
  for (size_t i = 0u; i < rem; ++i) {
    tail[i] = msg[full_blocks * 128u + i];
  }
  tail[rem] = 0x80u;
  size_t ntail = (rem + 17u <= 128u) ? 1u : 2u;
  uint64_t bitlen_hi = (uint64_t)msg_len >> 61;
  uint64_t bitlen_lo = (uint64_t)msg_len << 3;
  size_t len_off = ntail * 128u - 16u;
  for (int i = 0; i < 8; ++i) {
    tail[len_off + (size_t)i] = (uint8_t)((bitlen_hi >> (56 - 8 * i)) & 0xffu);
    tail[len_off + 8u + (size_t)i] = (uint8_t)((bitlen_lo >> (56 - 8 * i)) & 0xffu);
  }
  for (size_t i = 0u; i < ntail; ++i) {
    csg_asm__sha512_block(state, tail + i * 128u);
  }
  for (int i = 0; i < 8; ++i) {
    for (int j = 0; j < 8; ++j) {
      out[i * 8 + j] = (uint8_t)((state[i] >> (56 - 8 * j)) & 0xffu);
    }
  }
}

static inline void csg_asm_poly1305_mac(uint8_t tag[16], const uint8_t *msg, size_t len,
                                        const uint8_t key[32]) {
  uint64_t r0 = csg_asm__load_le64(key + 0u) & 0x0ffffffc0fffffffULL;
  uint64_t r1 = csg_asm__load_le64(key + 8u) & 0x0ffffffc0ffffffcULL;
  uint64_t s0 = csg_asm__load_le64(key + 16u);
  uint64_t s1 = csg_asm__load_le64(key + 24u);

  uint64_t h0 = 0ULL, h1 = 0ULL, h2 = 0ULL;
  uint64_t t0 = r0 & 0xffffffffULL, t1 = r0 >> 32;
  uint64_t t2 = r1 & 0xffffffffULL, t3 = r1 >> 32;
  uint64_t r1_5 = (r1 >> 2) * 5ULL;
  uint64_t u0 = r1_5 & 0xffffffffULL, u1 = r1_5 >> 32;

  size_t off = 0u;
  while (off < len) {
    uint64_t m0 = 0ULL, m1 = 0ULL, hib = 0ULL;
    size_t rem = len - off;
    if (rem >= 16u) {
      m0 = csg_asm__load_le64(msg + off);
      m1 = csg_asm__load_le64(msg + off + 8u);
      hib = 1ULL;
      off += 16u;
    } else {
      uint8_t tmp[16] = {0};
      for (size_t i = 0u; i < rem; ++i) {
        tmp[i] = msg[off + i];
      }
      tmp[rem] = 1u;
      m0 = csg_asm__load_le64(tmp);
      m1 = csg_asm__load_le64(tmp + 8u);
      off = len;
    }
    uint64_t c = 0ULL;
    h0 += m0;
    c = (h0 < m0) ? 1ULL : 0ULL;
    uint64_t n1 = h1 + m1;
    uint64_t c1 = (n1 < h1) ? 1ULL : 0ULL;
    h1 = n1 + c;
    c = c1 + ((h1 < n1) ? 1ULL : 0ULL);
    h2 += hib + c;

    /* 64x64->128 multiply using 32-bit limbs for strict ISO C11 portability */
    uint64_t a0 = h0 & 0xffffffffULL, a1 = h0 >> 32;
    uint64_t b0 = h1 & 0xffffffffULL, b1 = h1 >> 32;

    uint64_t p00 = a0 * t0, p01 = a0 * t1, p10 = a1 * t0, p11 = a1 * t1;
    uint64_t mid = (p00 >> 32) + (p01 & 0xffffffffULL) + (p10 & 0xffffffffULL);
    uint64_t lo0 = (p00 & 0xffffffffULL) | (mid << 32);
    uint64_t hi0 = p11 + (p01 >> 32) + (p10 >> 32) + (mid >> 32);

    p00 = b0 * u0; p01 = b0 * u1; p10 = b1 * u0; p11 = b1 * u1;
    mid = (p00 >> 32) + (p01 & 0xffffffffULL) + (p10 & 0xffffffffULL);
    uint64_t lo1 = (p00 & 0xffffffffULL) | (mid << 32);
    uint64_t hi1 = p11 + (p01 >> 32) + (p10 >> 32) + (mid >> 32);

    uint64_t d0lo = lo0 + lo1;
    uint64_t d0hi = hi0 + hi1 + ((d0lo < lo0) ? 1ULL : 0ULL);

    p00 = a0 * t2; p01 = a0 * t3; p10 = a1 * t2; p11 = a1 * t3;
    mid = (p00 >> 32) + (p01 & 0xffffffffULL) + (p10 & 0xffffffffULL);
    lo0 = (p00 & 0xffffffffULL) | (mid << 32);
    hi0 = p11 + (p01 >> 32) + (p10 >> 32) + (mid >> 32);

    p00 = b0 * t0; p01 = b0 * t1; p10 = b1 * t0; p11 = b1 * t1;
    mid = (p00 >> 32) + (p01 & 0xffffffffULL) + (p10 & 0xffffffffULL);
    lo1 = (p00 & 0xffffffffULL) | (mid << 32);
    hi1 = p11 + (p01 >> 32) + (p10 >> 32) + (mid >> 32);

    uint64_t d1lo = lo0 + lo1;
    uint64_t d1hi = hi0 + hi1 + ((d1lo < lo0) ? 1ULL : 0ULL);

    uint64_t h2s1 = h2 * r1_5;
    uint64_t nd1lo = d1lo + h2s1;
    d1hi += (nd1lo < d1lo) ? 1ULL : 0ULL;
    d1lo = nd1lo;

    uint64_t d2 = h2 * r0;
    h0 = d0lo;
    h1 = d0hi + d1lo;
    h2 = d2 + d1hi + ((h1 < d0hi) ? 1ULL : 0ULL);

    uint64_t carry = (h2 >> 2) * 5ULL;
    h2 &= 3ULL;
    h0 += carry;
    c = (h0 < carry) ? 1ULL : 0ULL;
    h1 += c;
    h2 += (h1 < c) ? 1ULL : 0ULL;
  }

  uint64_t g0 = h0 + 5ULL;
  uint64_t c = (g0 < h0) ? 1ULL : 0ULL;
  uint64_t g1 = h1 + c;
  c = (g1 < h1) ? 1ULL : 0ULL;
  uint64_t g2 = h2 + c;
  uint64_t mask = (g2 >= 4ULL) ? ~0ULL : 0ULL;
  h0 = (h0 & ~mask) | (g0 & mask);
  h1 = (h1 & ~mask) | (g1 & mask);

  h0 += s0;
  c = (h0 < s0) ? 1ULL : 0ULL;
  h1 += s1 + c;

  for (int i = 0; i < 8; ++i) {
    tag[i] = (uint8_t)((h0 >> (i * 8)) & 0xffu);
    tag[8 + i] = (uint8_t)((h1 >> (i * 8)) & 0xffu);
  }
}

static inline size_t csg_asm_utf8_to_utf16_len(const uint8_t *buf, size_t len) {
  size_t i = 0u;
  size_t out = 0u;
  while (i < len) {
    uint8_t b0 = buf[i];
    if (b0 < 0x80u) {
      ++i;
      ++out;
    } else if (b0 >= 0xc2u && b0 <= 0xdfu) {
      if (i + 1u >= len || (buf[i + 1u] & 0xc0u) != 0x80u) {
        return SIZE_MAX;
      }
      i += 2u;
      ++out;
    } else if (b0 >= 0xe0u && b0 <= 0xefu) {
      if (i + 2u >= len) {
        return SIZE_MAX;
      }
      uint8_t b1 = buf[i + 1u];
      uint8_t b2 = buf[i + 2u];
      if ((b2 & 0xc0u) != 0x80u) {
        return SIZE_MAX;
      }
      if (b0 == 0xe0u) {
        if (b1 < 0xa0u || b1 > 0xbfu) return SIZE_MAX;
      } else if (b0 == 0xedu) {
        if (b1 < 0x80u || b1 > 0x9fu) return SIZE_MAX;
      } else {
        if ((b1 & 0xc0u) != 0x80u) return SIZE_MAX;
      }
      i += 3u;
      ++out;
    } else if (b0 >= 0xf0u && b0 <= 0xf4u) {
      if (i + 3u >= len) {
        return SIZE_MAX;
      }
      uint8_t b1 = buf[i + 1u];
      uint8_t b2 = buf[i + 2u];
      uint8_t b3 = buf[i + 3u];
      if ((b2 & 0xc0u) != 0x80u || (b3 & 0xc0u) != 0x80u) {
        return SIZE_MAX;
      }
      if (b0 == 0xf0u) {
        if (b1 < 0x90u || b1 > 0xbfu) return SIZE_MAX;
      } else if (b0 == 0xf4u) {
        if (b1 < 0x80u || b1 > 0x8fu) return SIZE_MAX;
      } else {
        if ((b1 & 0xc0u) != 0x80u) return SIZE_MAX;
      }
      i += 4u;
      out += 2u;
    } else {
      return SIZE_MAX;
    }
  }
  return out;
}

static inline size_t csg_asm_count_codepoints(const uint8_t *buf, size_t len) {
  size_t count = 0u;
  for (size_t i = 0u; i < len; ++i) {
    if ((buf[i] & 0xc0u) != 0x80u) {
      ++count;
    }
  }
  return count;
}

static inline size_t csg_asm_find_char_any4(const uint8_t *buf, size_t len,
                                            uint8_t c0, uint8_t c1, uint8_t c2, uint8_t c3) {
  for (size_t i = 0u; i < len; ++i) {
    uint8_t b = buf[i];
    if (b == c0 || b == c1 || b == c2 || b == c3) {
      return i;
    }
  }
  return len;
}

static inline ptrdiff_t csg_asm_lz4_decompress(const uint8_t *src, size_t src_len,
                                               uint8_t *dst, size_t dst_cap) {
  size_t ip = 0u;
  size_t op = 0u;
  if (src_len == 0u) {
    return 0;
  }
  for (;;) {
    if (ip >= src_len) {
      return -1;
    }
    uint8_t token = src[ip++];
    size_t lit_len = (size_t)(token >> 4);
    if (lit_len == 15u) {
      for (;;) {
        if (ip >= src_len) {
          return -1;
        }
        uint8_t s = src[ip++];
        if (s > SIZE_MAX - lit_len) {
          return -1;
        }
        lit_len += s;
        if (s != 255u) {
          break;
        }
      }
    }
    if (lit_len > src_len - ip || lit_len > dst_cap - op) {
      return -1;
    }
    for (size_t i = 0u; i < lit_len; ++i) {
      dst[op + i] = src[ip + i];
    }
    ip += lit_len;
    op += lit_len;
    if (ip == src_len) {
      break;
    }
    if (src_len - ip < 2u) {
      return -1;
    }
    size_t offset = (size_t)src[ip] | ((size_t)src[ip + 1u] << 8);
    ip += 2u;
    if (offset == 0u || offset > op) {
      return -1;
    }
    size_t match_len = (size_t)(token & 0x0fu) + 4u;
    if ((token & 0x0fu) == 15u) {
      for (;;) {
        if (ip >= src_len) {
          return -1;
        }
        uint8_t s = src[ip++];
        if (s > SIZE_MAX - match_len) {
          return -1;
        }
        match_len += s;
        if (s != 255u) {
          break;
        }
      }
    }
    if (match_len > dst_cap - op) {
      return -1;
    }
    for (size_t i = 0u; i < match_len; ++i) {
      dst[op + i] = dst[op - offset + i];
    }
    op += match_len;
    if (ip == src_len) {
      break;
    }
  }
  return (ptrdiff_t)op;
}

static inline int csg_asm_is_binary_buf(const uint8_t *buf, size_t len) {
  for (size_t i = 0u; i < len; ++i) {
    if (buf[i] == 0x00u) {
      return 1;
    }
  }
  return 0;
}

static inline size_t csg_asm_find_line_end(const uint8_t *buf, size_t len) {
  for (size_t i = 0u; i < len; ++i) {
    uint8_t c = buf[i];
    if (c == (uint8_t)'\n' || c == (uint8_t)'\r') {
      return i;
    }
  }
  return len;
}

static inline size_t csg_asm_find_line_start(const uint8_t *buf, size_t pos) {
  size_t i = pos;
  while (i > 0u) {
    if (buf[i - 1u] == (uint8_t)'\n') {
      return i;
    }
    --i;
  }
  return 0u;
}

static inline uint32_t csg_asm_adler32(uint32_t init, const uint8_t *buf, size_t len) {
  const uint32_t mod_adler = 65521u;
  const size_t nmax = 5552u;
  uint32_t a = init & 0xffffu;
  uint32_t b = (init >> 16) & 0xffffu;
  size_t off = 0u;
  while (off < len) {
    size_t chunk = (len - off < nmax) ? (len - off) : nmax;
    for (size_t i = 0u; i < chunk; ++i) {
      a += (uint32_t)buf[off + i];
      b += a;
    }
    a %= mod_adler;
    b %= mod_adler;
    off += chunk;
  }
  return (b << 16) | a;
}

static inline void csg_asm_xor_bytes(uint8_t *dst, const uint8_t *a, const uint8_t *b, size_t len) {
  for (size_t i = 0u; i < len; ++i) {
    dst[i] = (uint8_t)(a[i] ^ b[i]);
  }
}

static inline uint64_t csg_asm_siphash24(const uint8_t key[16], const uint8_t *msg, size_t len) {
  uint64_t k0 = csg_asm__load_le64(key);
  uint64_t k1 = csg_asm__load_le64(key + 8u);
  uint64_t v0 = 0x736f6d6570736575ULL ^ k0;
  uint64_t v1 = 0x646f72616e646f6dULL ^ k1;
  uint64_t v2 = 0x6c7967656e657261ULL ^ k0;
  uint64_t v3 = 0x7465646279746573ULL ^ k1;

#define CSG_SIPROUND()                                         \
  do {                                                         \
    v0 += v1; v1 = csg_asm__rotl64(v1, 13u); v1 ^= v0;         \
    v0 = csg_asm__rotl64(v0, 32u);                             \
    v2 += v3; v3 = csg_asm__rotl64(v3, 16u); v3 ^= v2;         \
    v0 += v3; v3 = csg_asm__rotl64(v3, 21u); v3 ^= v0;         \
    v2 += v1; v1 = csg_asm__rotl64(v1, 17u); v1 ^= v2;         \
    v2 = csg_asm__rotl64(v2, 32u);                             \
  } while (0)

  size_t full_blocks = len / 8u;
  for (size_t i = 0u; i < full_blocks; ++i) {
    uint64_t m = csg_asm__load_le64(msg + i * 8u);
    v3 ^= m;
    CSG_SIPROUND();
    CSG_SIPROUND();
    v0 ^= m;
  }

  uint64_t b = (uint64_t)len << 56;
  const uint8_t *tail = msg + full_blocks * 8u;
  size_t rem = len & 7u;
  switch (rem) {
    case 7: b |= (uint64_t)tail[6] << 48; /* fall through */
    case 6: b |= (uint64_t)tail[5] << 40; /* fall through */
    case 5: b |= (uint64_t)tail[4] << 32; /* fall through */
    case 4: b |= (uint64_t)tail[3] << 24; /* fall through */
    case 3: b |= (uint64_t)tail[2] << 16; /* fall through */
    case 2: b |= (uint64_t)tail[1] << 8;  /* fall through */
    case 1: b |= (uint64_t)tail[0];       /* fall through */
    case 0: break;
  }

  v3 ^= b;
  CSG_SIPROUND();
  CSG_SIPROUND();
  v0 ^= b;

  v2 ^= 0xffULL;
  CSG_SIPROUND();
  CSG_SIPROUND();
  CSG_SIPROUND();
  CSG_SIPROUND();

#undef CSG_SIPROUND
  return v0 ^ v1 ^ v2 ^ v3;
}

#endif /* defined(__x86_64__) || defined(_M_X64) */

#ifdef __cplusplus
}
#endif

#endif /* CSG_ASM_H */
