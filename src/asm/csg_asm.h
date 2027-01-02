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

#endif /* defined(__x86_64__) || defined(_M_X64) */

#ifdef __cplusplus
}
#endif

#endif /* CSG_ASM_H */
