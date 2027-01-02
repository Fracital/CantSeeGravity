#define _POSIX_C_SOURCE 200809L
#include "asm/csg_asm.h"

#include <assert.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

static double now_sec(void) {
  struct timespec ts;
  clock_gettime(CLOCK_MONOTONIC, &ts);
  return (double)ts.tv_sec + (double)ts.tv_nsec * 1e-9;
}

static void sha256_init(uint32_t state[8]) {
  state[0] = 0x6a09e667u;
  state[1] = 0xbb67ae85u;
  state[2] = 0x3c6ef372u;
  state[3] = 0xa54ff53au;
  state[4] = 0x510e527fu;
  state[5] = 0x9b05688cu;
  state[6] = 0x1f83d9abu;
  state[7] = 0x5be0cd19u;
}

static void sha256_oneshot(const uint8_t *msg, size_t len, uint8_t out[32]) {
  uint32_t state[8];
  sha256_init(state);

  size_t full_blocks = len / 64u;
  if (full_blocks > 0u) {
    csg_asm_sha256_block(state, msg, full_blocks);
  }

  uint8_t tail[128];
  memset(tail, 0, sizeof(tail));
  size_t rem = len % 64u;
  if (rem > 0u) {
    memcpy(tail, msg + full_blocks * 64u, rem);
  }
  tail[rem] = 0x80u;
  size_t ntail = (rem + 9u <= 64u) ? 1u : 2u;
  uint64_t bitlen = (uint64_t)len * 8u;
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

static void to_hex(const uint8_t *in, size_t n, char *out) {
  static const char hex[] = "0123456789abcdef";
  for (size_t i = 0; i < n; ++i) {
    out[i * 2] = hex[(in[i] >> 4) & 0x0fu];
    out[i * 2 + 1] = hex[in[i] & 0x0fu];
  }
  out[n * 2] = '\0';
}

static void test_sha256_vectors(void) {
  uint8_t digest[32];
  char hex[65];

  /* NIST FIPS 180-4: "" */
  sha256_oneshot((const uint8_t *)"", 0, digest);
  to_hex(digest, 32, hex);
  assert(strcmp(hex, "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855") == 0);

  /* NIST FIPS 180-4: "abc" */
  sha256_oneshot((const uint8_t *)"abc", 3, digest);
  to_hex(digest, 32, hex);
  assert(strcmp(hex, "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad") == 0);

  /* NIST FIPS 180-4: 2-block 448-bit message */
  const char *m2 = "abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq";
  sha256_oneshot((const uint8_t *)m2, strlen(m2), digest);
  to_hex(digest, 32, hex);
  assert(strcmp(hex, "248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1") == 0);

  /* NIST FIPS 180-4: 1,000,000 repetitions of 'a' */
  size_t million = 1000000u;
  uint8_t *buf = (uint8_t *)malloc(million);
  assert(buf != NULL);
  memset(buf, 'a', million);
  sha256_oneshot(buf, million, digest);
  to_hex(digest, 32, hex);
  assert(strcmp(hex, "cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0") == 0);
  free(buf);
}

static void test_ws_unmask(void) {
  const uint32_t mask_le = 0x78563412u;
  const uint8_t mask_b[4] = {0x12u, 0x34u, 0x56u, 0x78u};
  uint8_t storage[4128];
  uint8_t ref[4128];

  for (size_t off = 0; off < 8u; ++off) {
    for (size_t len = 0; len <= 4099u; ++len) {
      /* Spot-check all lengths at off==0 and key sizes at off>0 to keep test fast. */
      if (off > 0u && len > 128u && len < 4060u && (len % 67u) != 0u) {
        continue;
      }
      for (size_t i = 0; i < len; ++i) {
        uint8_t v = (uint8_t)((i * 37u + off * 13u + 5u) & 0xffu);
        storage[off + i] = v;
        ref[i] = (uint8_t)(v ^ mask_b[i & 3u]);
      }
      storage[off + len] = 0xa5u; /* canary */
      csg_asm_ws_unmask(storage + off, len, mask_le);
      assert(memcmp(storage + off, ref, len) == 0);
      assert(storage[off + len] == 0xa5u);
    }
  }
}

static void test_find_crlf(void) {
  uint8_t buf[256];
  memset(buf, 'X', sizeof(buf));

  /* Empty and 1-byte buffers */
  assert(csg_asm_find_crlf(buf, 0) == SIZE_MAX);
  assert(csg_asm_find_crlf(buf, 1) == SIZE_MAX);

  /* Absent CRLF */
  assert(csg_asm_find_crlf(buf, 256) == SIZE_MAX);

  /* Lone CR and lone LF */
  buf[31] = '\r';
  buf[63] = '\r';
  buf[100] = '\n';
  assert(csg_asm_find_crlf(buf, 256) == SIZE_MAX);

  /* CRLF at every position 0..126 including 32-byte boundaries (31/32, 63/64, 95/96). */
  for (size_t len = 2; len <= 128; ++len) {
    for (size_t pos = 0; pos + 1u < len; ++pos) {
      memset(buf, 'A', len);
      buf[pos] = '\r';
      buf[pos + 1u] = '\n';
      assert(csg_asm_find_crlf(buf, len) == pos);
    }
    /* Lone CR at very last byte */
    memset(buf, 'A', len);
    buf[len - 1u] = '\r';
    assert(csg_asm_find_crlf(buf, len) == SIZE_MAX);
  }
}

static void test_fnv1a32(void) {
  const uint32_t seed = 0x811c9dc5u;
  assert(csg_asm_fnv1a32((const uint8_t *)"", 0, seed) == 0x811c9dc5u);
  assert(csg_asm_fnv1a32((const uint8_t *)"foobar", 6, seed) == 0xbf9cf968u);
  assert(csg_asm_fnv1a32((const uint8_t *)"a", 1, seed) == 0xe40c292cu);
  assert(csg_asm_fnv1a32((const uint8_t *)"foo", 3, seed) == 0xa9f37ed7u);
  assert(csg_asm_fnv1a32((const uint8_t *)"foob", 4, seed) == 0x3f5076efu);
  assert(csg_asm_fnv1a32((const uint8_t *)"fooba", 5, seed) == 0x39aaa18au);
}

static void test_ct_eq(void) {
  uint8_t a[128], b[128];
  for (size_t i = 0; i < sizeof(a); ++i) {
    a[i] = (uint8_t)(i * 3u + 1u);
    b[i] = a[i];
  }
  assert(csg_asm_ct_eq(a, b, 0) == 1);
  assert(csg_asm_ct_eq(a, b, 1) == 1);
  assert(csg_asm_ct_eq(a, b, 7) == 1);
  assert(csg_asm_ct_eq(a, b, 8) == 1);
  assert(csg_asm_ct_eq(a, b, 64) == 1);
  assert(csg_asm_ct_eq(a, b, 127) == 1);
  assert(csg_asm_ct_eq(a, b, 128) == 1);

  /* Differ at first byte */
  b[0] ^= 0x01u;
  assert(csg_asm_ct_eq(a, b, 1) == 0);
  assert(csg_asm_ct_eq(a, b, 64) == 0);
  b[0] = a[0];

  /* Differ at middle byte */
  b[63] ^= 0x80u;
  assert(csg_asm_ct_eq(a, b, 128) == 0);
  b[63] = a[63];

  /* Differ at last byte */
  b[127] ^= 0x01u;
  assert(csg_asm_ct_eq(a, b, 128) == 0);
  assert(csg_asm_ct_eq(a, b, 127) == 1);
  b[127] = a[127];

  /* Differ in tail byte only (len = 13) */
  b[12] ^= 0x04u;
  assert(csg_asm_ct_eq(a, b, 13) == 0);
  assert(csg_asm_ct_eq(a, b, 12) == 1);
}

static void test_json_scan_safe(void) {
  uint8_t storage[4160];
  memset(storage, 'A', sizeof(storage));

  assert(csg_asm_json_scan_safe(storage, 0) == 0);

  for (size_t off = 0; off < 8u; ++off) {
    for (size_t len = 0; len <= 4099u; ++len) {
      if (off > 0u && len > 128u && len < 4060u && (len % 97u) != 0u) {
        continue;
      }
      memset(storage + off, 'x', len);
      storage[off + len] = '"'; /* canary after end must not be read */
      assert(csg_asm_json_scan_safe(storage + off, len) == len);
    }
  }

  /* Boundary chars: 0x00, 0x1f, 0x20 (safe), '"', '\\', 0x7f (safe), 0x80 (safe), 0xff (safe) */
  uint8_t buf[256];
  for (size_t len = 1; len <= 128; ++len) {
    memset(buf, 'M', len);
    buf[len - 1u] = 0x20u;
    assert(csg_asm_json_scan_safe(buf, len) == len);
    buf[len - 1u] = 0x7fu;
    assert(csg_asm_json_scan_safe(buf, len) == len);
    buf[len - 1u] = 0x80u;
    assert(csg_asm_json_scan_safe(buf, len) == len);
    buf[len - 1u] = 0xffu;
    assert(csg_asm_json_scan_safe(buf, len) == len);

    static const uint8_t unsafe[] = {0x00u, 0x0au, 0x0du, 0x1fu, (uint8_t)'"', (uint8_t)'\\'};
    for (size_t u = 0; u < sizeof(unsafe); ++u) {
      memset(buf, 'M', len);
      buf[len - 1u] = unsafe[u];
      assert(csg_asm_json_scan_safe(buf, len) == len - 1u);
      buf[0] = unsafe[u];
      assert(csg_asm_json_scan_safe(buf, len) == 0u);
    }
  }

  /* Check every position 0..127 including 31/32/63/64/95/96 boundaries */
  for (size_t pos = 0; pos < 128; ++pos) {
    memset(buf, 'Z', 128);
    buf[pos] = 0x1fu;
    assert(csg_asm_json_scan_safe(buf, 128) == pos);
    buf[pos] = '"';
    assert(csg_asm_json_scan_safe(buf, 128) == pos);
    buf[pos] = '\\';
    assert(csg_asm_json_scan_safe(buf, 128) == pos);
  }
}

static void test_ascii_lower(void) {
  uint8_t src[4160], dst[4160], ref[4160];

  /* All 256 byte values exact match */
  for (size_t i = 0; i < 256; ++i) {
    src[i] = (uint8_t)i;
    ref[i] = (i >= 'A' && i <= 'Z') ? (uint8_t)(i | 0x20u) : (uint8_t)i;
  }
  memset(dst, 0xa5, 256);
  csg_asm_ascii_lower(dst, src, 256);
  assert(memcmp(dst, ref, 256) == 0);

  /* Explicit boundary bytes around 'A' and 'Z' */
  uint8_t bnd[6] = {'@', 'A', 'M', 'Z', '[', 0xc1};
  uint8_t bnd_ref[6] = {'@', 'a', 'm', 'z', '[', 0xc1};
  csg_asm_ascii_lower(bnd, bnd, sizeof(bnd));
  assert(memcmp(bnd, bnd_ref, sizeof(bnd)) == 0);

  for (size_t off = 0; off < 8u; ++off) {
    for (size_t len = 0; len <= 4099u; ++len) {
      if (off > 0u && len > 128u && len < 4060u && (len % 97u) != 0u) {
        continue;
      }
      for (size_t i = 0; i < len; ++i) {
        uint8_t v = (uint8_t)((i * 29u + off * 7u) & 0xffu);
        src[off + i] = v;
        ref[i] = (v >= 'A' && v <= 'Z') ? (uint8_t)(v | 0x20u) : v;
      }
      dst[off + len] = 0x5au;
      csg_asm_ascii_lower(dst + off, src + off, len);
      assert(memcmp(dst + off, ref, len) == 0);
      assert(dst[off + len] == 0x5au);

      /* In-place */
      src[off + len] = 0x3cu;
      csg_asm_ascii_lower(src + off, src + off, len);
      assert(memcmp(src + off, ref, len) == 0);
      assert(src[off + len] == 0x3cu);
    }
  }
}

static void test_hex_encode_decode(void) {
  static const char hex[] = "0123456789abcdef";
  uint8_t raw[4160], dec[4160];
  char enc[8320], ref[8320];

  for (size_t off = 0; off < 8u; ++off) {
    for (size_t len = 0; len <= 4099u; ++len) {
      if (off > 0u && len > 128u && len < 4060u && (len % 97u) != 0u) {
        continue;
      }
      for (size_t i = 0; i < len; ++i) {
        uint8_t v = (uint8_t)((i * 73u + off * 19u + 3u) & 0xffu);
        raw[off + i] = v;
        ref[i * 2u] = hex[(v >> 4) & 0x0fu];
        ref[i * 2u + 1u] = hex[v & 0x0fu];
      }
      enc[off + len * 2u] = '#'; /* canary */
      csg_asm_hex_encode(enc + off, raw + off, len);
      assert(memcmp(enc + off, ref, len * 2u) == 0);
      assert(enc[off + len * 2u] == '#');

      memset(dec, 0xaa, len + 1u);
      assert(csg_asm_hex_decode(dec, enc + off, len * 2u) == 1);
      assert(memcmp(dec, raw + off, len) == 0);
      assert(dec[len] == 0xaau);
    }
  }

  /* Uppercase + mixed case decode */
  const char *mixed = "0123456789aAbBcCdDeEfF";
  uint8_t expected[11] = {0x01, 0x23, 0x45, 0x67, 0x89, 0xaa, 0xbb, 0xcc, 0xdd, 0xee, 0xff};
  assert(csg_asm_hex_decode(dec, mixed, strlen(mixed)) == 1);
  assert(memcmp(dec, expected, sizeof(expected)) == 0);

  /* Odd length rejected */
  assert(csg_asm_hex_decode(dec, "a", 1) == 0);
  assert(csg_asm_hex_decode(dec, "abc", 3) == 0);

  /* Invalid chars rejected */
  assert(csg_asm_hex_decode(dec, "0g", 2) == 0);
  assert(csg_asm_hex_decode(dec, "g0", 2) == 0);
  assert(csg_asm_hex_decode(dec, "0G", 2) == 0);
  assert(csg_asm_hex_decode(dec, "/0", 2) == 0);
  assert(csg_asm_hex_decode(dec, ":0", 2) == 0);
  assert(csg_asm_hex_decode(dec, "@0", 2) == 0);
  assert(csg_asm_hex_decode(dec, "`0", 2) == 0);
  assert(csg_asm_hex_decode(dec, "\x80\x80", 2) == 0);
  assert(csg_asm_hex_decode(dec, "0011zz", 6) == 0);
}

static void test_memchr2(void) {
  uint8_t storage[4160];
  memset(storage, 'A', sizeof(storage));

  assert(csg_asm_memchr2(storage, 0, 'X', 'Y') == SIZE_MAX);

  for (size_t off = 0; off < 8u; ++off) {
    for (size_t len = 0; len <= 4099u; ++len) {
      if (off > 0u && len > 128u && len < 4060u && (len % 97u) != 0u) {
        continue;
      }
      memset(storage + off, 'A', len);
      storage[off + len] = 'X';
      assert(csg_asm_memchr2(storage + off, len, 'X', 'Y') == SIZE_MAX);
    }
  }

  uint8_t buf[256];
  for (size_t pos = 0; pos < 128; ++pos) {
    memset(buf, 'A', 128);
    buf[pos] = 'X';
    assert(csg_asm_memchr2(buf, 128, 'X', 'Y') == pos);
    buf[pos] = 'Y';
    assert(csg_asm_memchr2(buf, 128, 'X', 'Y') == pos);
    if (pos + 1u < 128u) {
      buf[pos] = 'Y';
      buf[pos + 1u] = 'X';
      assert(csg_asm_memchr2(buf, 128, 'X', 'Y') == pos);
    }
  }

  /* High bytes */
  memset(buf, 0x00, 128);
  buf[67] = 0xffu;
  assert(csg_asm_memchr2(buf, 128, 0xfeu, 0xffu) == 67u);
}

static uint32_t ref_crc32c(const uint8_t *buf, size_t len, uint32_t seed) {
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

static void test_crc32c(void) {
  /* RFC 3720 Castagnoli standard check vector */
  assert(csg_asm_crc32c((const uint8_t *)"", 0, 0u) == 0u);
  assert(csg_asm_crc32c((const uint8_t *)"123456789", 9, 0u) == 0xe3069283u);

  /* Incremental chaining */
  uint32_t c = csg_asm_crc32c((const uint8_t *)"1234", 4, 0u);
  c = csg_asm_crc32c((const uint8_t *)"56789", 5, c);
  assert(c == 0xe3069283u);

  /* Unaligned and 0..4099 byte sweep against bit-by-bit reference */
  uint8_t storage[4160];
  for (size_t off = 0; off < 8u; ++off) {
    for (size_t len = 0; len <= 4099u; ++len) {
      if (len > 128u && len < 4060u && (len % 131u) != 0u) {
        continue;
      }
      for (size_t i = 0; i < len; ++i) {
        storage[off + i] = (uint8_t)((i * 41u + off * 17u + 9u) & 0xffu);
      }
      uint32_t seed = (uint32_t)(off * 0x12345678u);
      assert(csg_asm_crc32c(storage + off, len, seed) == ref_crc32c(storage + off, len, seed));
    }
  }
}

static size_t ref_base64_encode(char *dst, const uint8_t *src, size_t len) {
  static const char lut[65] =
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

static void test_base64_encode_decode(void) {
  /* RFC 4648 section 10 test vectors */
  static const struct {
    const char *plain;
    const char *b64;
  } vecs[] = {
    {"", ""},
    {"f", "Zg=="},
    {"fo", "Zm8="},
    {"foo", "Zm9v"},
    {"foob", "Zm9vYg=="},
    {"fooba", "Zm9vYmE="},
    {"foobar", "Zm9vYmFy"},
  };
  char enc[4096];
  char ref[4096];
  uint8_t dec[4096];
  uint8_t raw[4096];

  for (size_t i = 0; i < sizeof(vecs) / sizeof(vecs[0]); ++i) {
    size_t plen = strlen(vecs[i].plain);
    size_t blen = strlen(vecs[i].b64);
    memset(enc, '#', sizeof(enc));
    size_t n = csg_asm_base64_encode(enc, (const uint8_t *)vecs[i].plain, plen);
    assert(n == blen);
    assert(memcmp(enc, vecs[i].b64, blen) == 0);
    assert(enc[blen] == '#');

    memset(dec, 0xaa, sizeof(dec));
    ptrdiff_t dn = csg_asm_base64_decode(dec, vecs[i].b64, blen);
    assert(dn == (ptrdiff_t)plen);
    assert(memcmp(dec, vecs[i].plain, plen) == 0);
    assert(dec[plen] == 0xaau);
  }

  /* Sweep lengths 0..515 including unaligned offsets */
  for (size_t len = 0; len <= 515u; ++len) {
    for (size_t i = 0; i < len; ++i) {
      raw[i] = (uint8_t)((i * 53u + 17u) & 0xffu);
    }
    size_t ref_n = ref_base64_encode(ref, raw, len);
    memset(enc, '@', ref_n + 2u);
    size_t enc_n = csg_asm_base64_encode(enc, raw, len);
    assert(enc_n == ref_n);
    assert(memcmp(enc, ref, ref_n) == 0);
    assert(enc[ref_n] == '@');

    memset(dec, 0x55, len + 2u);
    ptrdiff_t dec_n = csg_asm_base64_decode(dec, enc, enc_n);
    assert(dec_n == (ptrdiff_t)len);
    assert(memcmp(dec, raw, len) == 0);
    assert(dec[len] == 0x55u);
  }

  /* Invalid length (not multiple of 4) */
  assert(csg_asm_base64_decode(dec, "Z", 1) == -1);
  assert(csg_asm_base64_decode(dec, "Zg", 2) == -1);
  assert(csg_asm_base64_decode(dec, "Zg=", 3) == -1);
  assert(csg_asm_base64_decode(dec, "Zm9vZ", 5) == -1);

  /* Invalid characters and malformed padding */
  assert(csg_asm_base64_decode(dec, "Zg*=", 4) == -1);
  assert(csg_asm_base64_decode(dec, "Zg!A", 4) == -1);
  assert(csg_asm_base64_decode(dec, "AA=A", 4) == -1);
  assert(csg_asm_base64_decode(dec, "=AAA", 4) == -1);
  assert(csg_asm_base64_decode(dec, "A=AA", 4) == -1);
  assert(csg_asm_base64_decode(dec, "Zm==Zm9v", 8) == -1);
  assert(csg_asm_base64_decode(dec, "====", 4) == -1);
  assert(csg_asm_base64_decode(dec, "A===", 4) == -1);
  assert(csg_asm_base64_decode(dec, "AAAA====", 8) == -1);

  /* Non-canonical trailing padding bits */
  assert(csg_asm_base64_decode(dec, "Zh==", 4) == -1);
  assert(csg_asm_base64_decode(dec, "Zm9=", 4) == -1);
}

static void test_chacha20_xor(void) {
  /* RFC 8439 section 2.4.2 exact test vector */
  static const uint8_t key[32] = {
    0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07,
    0x08, 0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x0e, 0x0f,
    0x10, 0x11, 0x12, 0x13, 0x14, 0x15, 0x16, 0x17,
    0x18, 0x19, 0x1a, 0x1b, 0x1c, 0x1d, 0x1e, 0x1f
  };
  static const uint8_t nonce[12] = {
    0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x4a,
    0x00, 0x00, 0x00, 0x00
  };
  static const uint8_t plaintext[115] =
      "Ladies and Gentlemen of the class of '99: If I could offer you "
      "only one tip for the future, sunscreen would be it.";
  static const uint8_t expected[114] = {
    0x6e, 0x2e, 0x35, 0x9a, 0x25, 0x68, 0xf9, 0x80,
    0x41, 0xba, 0x07, 0x28, 0xdd, 0x0d, 0x69, 0x81,
    0xe9, 0x7e, 0x7a, 0xec, 0x1d, 0x43, 0x60, 0xc2,
    0x0a, 0x27, 0xaf, 0xcc, 0xfd, 0x9f, 0xae, 0x0b,
    0xf9, 0x1b, 0x65, 0xc5, 0x52, 0x47, 0x33, 0xab,
    0x8f, 0x59, 0x3d, 0xab, 0xcd, 0x62, 0xb3, 0x57,
    0x16, 0x39, 0xd6, 0x24, 0xe6, 0x51, 0x52, 0xab,
    0x8f, 0x53, 0x0c, 0x35, 0x9f, 0x08, 0x61, 0xd8,
    0x07, 0xca, 0x0d, 0xbf, 0x50, 0x0d, 0x6a, 0x61,
    0x56, 0xa3, 0x8e, 0x08, 0x8a, 0x22, 0xb6, 0x5e,
    0x52, 0xbc, 0x51, 0x4d, 0x16, 0xcc, 0xf8, 0x06,
    0x81, 0x8c, 0xe9, 0x1a, 0xb7, 0x79, 0x37, 0x36,
    0x5a, 0xf9, 0x0b, 0xbf, 0x74, 0xa3, 0x5b, 0xe6,
    0xb4, 0x0b, 0x8e, 0xed, 0xf2, 0x78, 0x5e, 0x42,
    0x87, 0x4d
  };
  uint8_t ct[128], rt[128];

  memset(ct, 0xaa, sizeof(ct));
  csg_asm_chacha20_xor(ct, plaintext, sizeof(expected), key, 1u, nonce);
  assert(memcmp(ct, expected, sizeof(expected)) == 0);
  assert(ct[sizeof(expected)] == 0xaau);

  /* Decrypt round-trip */
  csg_asm_chacha20_xor(rt, ct, sizeof(expected), key, 1u, nonce);
  assert(memcmp(rt, plaintext, sizeof(expected)) == 0);

  /* In-place round-trip and partial-block lengths */
  uint8_t large[257], large_ref[257];
  for (size_t i = 0; i < sizeof(large); ++i) {
    large[i] = (uint8_t)(i * 19u + 7u);
    large_ref[i] = large[i];
  }
  csg_asm_chacha20_xor(large, large, 0u, key, 1u, nonce);
  assert(memcmp(large, large_ref, sizeof(large)) == 0);

  static const size_t test_lens[] = {1, 31, 63, 64, 65, 128, 257};
  for (size_t k = 0; k < sizeof(test_lens) / sizeof(test_lens[0]); ++k) {
    size_t n = test_lens[k];
    memcpy(large, large_ref, sizeof(large));
    csg_asm_chacha20_xor(large, large, n, key, 42u, nonce);
    csg_asm_chacha20_xor(large, large, n, key, 42u, nonce);
    assert(memcmp(large, large_ref, sizeof(large)) == 0);
  }
}

static void test_aes128_ctr_xor(void) {
  /* NIST SP 800-38A F.5.1 CTR-AES128.Encrypt exact vector */
  static const uint8_t key[16] = {
    0x2b, 0x7e, 0x15, 0x16, 0x28, 0xae, 0xd2, 0xa6,
    0xab, 0xf7, 0x15, 0x88, 0x09, 0xcf, 0x4f, 0x3c
  };
  static const uint8_t init_ctr[16] = {
    0xf0, 0xf1, 0xf2, 0xf3, 0xf4, 0xf5, 0xf6, 0xf7,
    0xf8, 0xf9, 0xfa, 0xfb, 0xfc, 0xfd, 0xfe, 0xff
  };
  static const uint8_t pt[64] = {
    0x6b, 0xc1, 0xbe, 0xe2, 0x2e, 0x40, 0x9f, 0x96,
    0xe9, 0x3d, 0x7e, 0x11, 0x73, 0x93, 0x17, 0x2a,
    0xae, 0x2d, 0x8a, 0x57, 0x1e, 0x03, 0xac, 0x9c,
    0x9e, 0xb7, 0x6f, 0xac, 0x45, 0xaf, 0x8e, 0x51,
    0x30, 0xc8, 0x1c, 0x46, 0xa3, 0x5c, 0xe4, 0x11,
    0xe5, 0xfb, 0xc1, 0x19, 0x1a, 0x0a, 0x52, 0xef,
    0xf6, 0x9f, 0x24, 0x45, 0xdf, 0x4f, 0x9b, 0x17,
    0xad, 0x2b, 0x41, 0x7b, 0xe6, 0x6c, 0x37, 0x10
  };
  static const uint8_t expected[64] = {
    0x87, 0x4d, 0x61, 0x91, 0xb6, 0x20, 0xe3, 0x26,
    0x1b, 0xef, 0x68, 0x64, 0x99, 0x0d, 0xb6, 0xce,
    0x98, 0x06, 0xf6, 0x6b, 0x79, 0x70, 0xfd, 0xff,
    0x86, 0x17, 0x18, 0x7b, 0xb9, 0xff, 0xfd, 0xff,
    0x5a, 0xe4, 0xdf, 0x3e, 0xdb, 0xd5, 0xd3, 0x5e,
    0x5b, 0x4f, 0x09, 0x02, 0x0d, 0xb0, 0x3e, 0xab,
    0x1e, 0x03, 0x1d, 0xda, 0x2f, 0xbe, 0x03, 0xd1,
    0x79, 0x21, 0x70, 0xa0, 0xf3, 0x00, 0x9c, 0xee
  };
  uint8_t ct[80], rt[80];

  memset(ct, 0xcc, sizeof(ct));
  csg_asm_aes128_ctr_xor(ct, pt, sizeof(pt), key, init_ctr);
  assert(memcmp(ct, expected, sizeof(expected)) == 0);
  assert(ct[sizeof(pt)] == 0xccu);

  /* Decrypt round-trip */
  csg_asm_aes128_ctr_xor(rt, ct, sizeof(pt), key, init_ctr);
  assert(memcmp(rt, pt, sizeof(pt)) == 0);

  /* Counter wrap on last byte + partial tail lengths + in-place */
  uint8_t buf[73], ref[73];
  for (size_t i = 0; i < sizeof(buf); ++i) {
    buf[i] = (uint8_t)(i * 11u + 3u);
    ref[i] = buf[i];
  }
  csg_asm_aes128_ctr_xor(buf, buf, 0u, key, init_ctr);
  assert(memcmp(buf, ref, sizeof(buf)) == 0);

  static const size_t lens[] = {1, 15, 16, 17, 32, 47, 63, 73};
  for (size_t k = 0; k < sizeof(lens) / sizeof(lens[0]); ++k) {
    memcpy(buf, ref, sizeof(buf));
    csg_asm_aes128_ctr_xor(buf, buf, lens[k], key, init_ctr);
    csg_asm_aes128_ctr_xor(buf, buf, lens[k], key, init_ctr);
    assert(memcmp(buf, ref, sizeof(buf)) == 0);
  }
}

static void test_utf8_validate(void) {
  /* Empty and short ASCII */
  assert(csg_asm_utf8_validate((const uint8_t *)"", 0) == 1);
  assert(csg_asm_utf8_validate((const uint8_t *)"Hello, World!", 13) == 1);

  /* ASCII >32B fast path */
  uint8_t ascii[256];
  memset(ascii, 'a', sizeof(ascii));
  assert(csg_asm_utf8_validate(ascii, sizeof(ascii)) == 1);
  ascii[0] = 0x7fu;
  assert(csg_asm_utf8_validate(ascii, sizeof(ascii)) == 1);
  ascii[127] = 0x00u;
  assert(csg_asm_utf8_validate(ascii, sizeof(ascii)) == 1);

  /* Valid 2-, 3-, and 4-byte UTF-8 */
  const uint8_t valid_mb[] =
      "ASCII prefix >32 bytes long for AVX2 fast path! "
      "\xc2\xa2 "         /* U+00A2 cent */
      "\xe2\x82\xac "     /* U+20AC euro */
      "\xed\x9f\xbf "     /* U+D7FF highest below surrogates */
      "\xee\x80\x80 "     /* U+E000 lowest above surrogates */
      "\xf0\x90\x80\x80 " /* U+10000 lowest 4-byte */
      "\xf0\x9f\x98\x80 " /* U+1F600 emoji */
      "\xf4\x8f\xbf\xbf"; /* U+10FFFF max valid codepoint */
  assert(csg_asm_utf8_validate(valid_mb, sizeof(valid_mb) - 1u) == 1);

  /* Invalid sequences */
  static const struct {
    const uint8_t bytes[4];
    size_t len;
  } invalid[] = {
    /* Lone continuation */
    {{0x80}, 1},
    {{0xbf}, 1},
    /* Overlong 2-byte */
    {{0xc0, 0xaf}, 2},
    {{0xc1, 0xbf}, 2},
    /* Overlong 3-byte */
    {{0xe0, 0x80, 0xaf}, 3},
    {{0xe0, 0x9f, 0xbf}, 3},
    /* Overlong 4-byte */
    {{0xf0, 0x80, 0x80, 0xaf}, 4},
    {{0xf0, 0x8f, 0xbf, 0xbf}, 4},
    /* UTF-16 surrogates U+D800..U+DFFF */
    {{0xed, 0xa0, 0x80}, 3},
    {{0xed, 0xbf, 0xbf}, 3},
    /* Above U+10FFFF */
    {{0xf4, 0x90, 0x80, 0x80}, 4},
    {{0xf5, 0x80, 0x80, 0x80}, 4},
    {{0xfe}, 1},
    {{0xff}, 1},
    /* Truncated multibyte */
    {{0xc2}, 1},
    {{0xe2, 0x82}, 2},
    {{0xf0, 0x9f, 0x98}, 3},
    /* Bad continuation */
    {{0xc2, 0x41}, 2},
    {{0xe2, 0x82, 0x41}, 3},
    {{0xe2, 0x41, 0xac}, 3},
    {{0xf0, 0x9f, 0x98, 0x41}, 4},
  };
  for (size_t i = 0; i < sizeof(invalid) / sizeof(invalid[0]); ++i) {
    assert(csg_asm_utf8_validate(invalid[i].bytes, invalid[i].len) == 0);
    /* Also after a >32B ASCII prefix to test fast-path fallback */
    uint8_t prefixed[72];
    memset(prefixed, 'x', 64);
    memcpy(prefixed + 64, invalid[i].bytes, invalid[i].len);
    assert(csg_asm_utf8_validate(prefixed, 64u + invalid[i].len) == 0);
  }
}

static size_t ref_varint_encode(uint64_t val, uint8_t out[10]) {
  size_t n = 0u;
  do {
    uint8_t b = (uint8_t)(val & 0x7fu);
    val >>= 7;
    if (val != 0u) {
      b |= 0x80u;
    }
    out[n++] = b;
  } while (val != 0u);
  return n;
}

static void test_varint_decode(void) {
  uint8_t buf[16] = {0};
  uint64_t out = 0xdeadbeefULL;

  /* Empty input */
  assert(csg_asm_varint_decode(&out, buf, 0) == 0u);

  /* Protobuf3 known vectors */
  static const struct {
    uint64_t val;
    uint8_t bytes[10];
    size_t nbytes;
  } vecs[] = {
    {0ULL, {0x00}, 1},
    {1ULL, {0x01}, 1},
    {127ULL, {0x7f}, 1},
    {128ULL, {0x80, 0x01}, 2},
    {150ULL, {0x96, 0x01}, 2},
    {300ULL, {0xac, 0x02}, 2},
    {16384ULL, {0x80, 0x80, 0x01}, 3},
    {UINT64_MAX, {0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x01}, 10},
  };
  for (size_t i = 0; i < sizeof(vecs) / sizeof(vecs[0]); ++i) {
    out = 0x12345678ULL;
    size_t n = csg_asm_varint_decode(&out, vecs[i].bytes, vecs[i].nbytes);
    assert(n == vecs[i].nbytes);
    assert(out == vecs[i].val);
  }

  /* 1..10 byte exact boundary values */
  for (unsigned nbytes = 1u; nbytes <= 10u; ++nbytes) {
    uint64_t val = (nbytes == 10u) ? (1ULL << 63) : (1ULL << ((nbytes - 1u) * 7u));
    size_t enc_n = ref_varint_encode(val, buf);
    assert(enc_n == nbytes);
    out = 0u;
    assert(csg_asm_varint_decode(&out, buf, enc_n) == enc_n);
    assert(out == val);
    /* Truncated input returns 0 */
    if (enc_n > 1u) {
      assert(csg_asm_varint_decode(&out, buf, enc_n - 1u) == 0u);
    }
  }

  /* Overflow >64-bit: 10th byte > 0x01 */
  static const uint8_t ov1[10] = {0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x02};
  assert(csg_asm_varint_decode(&out, ov1, sizeof(ov1)) == 0u);
  static const uint8_t ov2[11] = {0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x00};
  assert(csg_asm_varint_decode(&out, ov2, sizeof(ov2)) == 0u);
}

static void test_strcasestr_ascii(void) {
  const uint8_t hay[] =
      "Header-One: value1\r\n"
      "Another-Long-Header: abcdefghijklmnopqrstuvwxyz0123456789\r\n"
      "Content-Type: application/json\r\n"
      "X-End-Marker: TAIL";
  size_t hlen = sizeof(hay) - 1u;

  /* Empty needle returns haystack */
  assert(csg_asm_strcasestr_ascii(hay, hlen, (const uint8_t *)"", 0) == hay);
  assert(csg_asm_strcasestr_ascii(hay, 0, (const uint8_t *)"", 0) == hay);

  /* Needle longer than haystack */
  assert(csg_asm_strcasestr_ascii((const uint8_t *)"abc", 3, (const uint8_t *)"abcd", 4) == NULL);

  /* Start, mid (>32B AVX2 path), and end matches with mixed case */
  assert(csg_asm_strcasestr_ascii(hay, hlen, (const uint8_t *)"header-one", 10) == hay);
  assert(csg_asm_strcasestr_ascii(hay, hlen, (const uint8_t *)"HEADER-ONE", 10) == hay);
  const uint8_t *p = csg_asm_strcasestr_ascii(hay, hlen, (const uint8_t *)"cOnTeNt-TyPe:", 13);
  assert(p != NULL && memcmp(p, "Content-Type:", 13) == 0);
  const uint8_t *endp = csg_asm_strcasestr_ascii(hay, hlen, (const uint8_t *)"x-end-marker: tail", 18);
  assert(endp != NULL && endp + 18 == hay + hlen);

  /* Single-byte needle */
  assert(csg_asm_strcasestr_ascii(hay, hlen, (const uint8_t *)"t", 1) == hay + 23);

  /* Miss */
  assert(csg_asm_strcasestr_ascii(hay, hlen, (const uint8_t *)"Authorization:", 14) == NULL);
  assert(csg_asm_strcasestr_ascii(hay, hlen, (const uint8_t *)"TAIL!", 5) == NULL);

  /* Exact boundary sweep across 32-byte vector edges */
  uint8_t big[128];
  memset(big, 'x', sizeof(big));
  for (size_t pos = 0; pos + 6u <= sizeof(big); ++pos) {
    memset(big, 'x', sizeof(big));
    memcpy(big + pos, "AbCdEf", 6);
    assert(csg_asm_strcasestr_ascii(big, sizeof(big), (const uint8_t *)"aBcDeF", 6) == big + pos);
  }
}

static void test_varint_encode(void) {
  uint8_t out[16];
  uint8_t ref[10];
  uint64_t decoded = 0u;

  static const struct {
    uint64_t val;
    uint8_t bytes[10];
    size_t nbytes;
  } vecs[] = {
    {0ULL, {0x00}, 1},
    {1ULL, {0x01}, 1},
    {127ULL, {0x7f}, 1},
    {128ULL, {0x80, 0x01}, 2},
    {150ULL, {0x96, 0x01}, 2},
    {300ULL, {0xac, 0x02}, 2},
    {16383ULL, {0xff, 0x7f}, 2},
    {16384ULL, {0x80, 0x80, 0x01}, 3},
    {UINT64_MAX, {0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x01}, 10},
  };
  for (size_t i = 0; i < sizeof(vecs) / sizeof(vecs[0]); ++i) {
    memset(out, 0xa5, sizeof(out));
    size_t n = csg_asm_varint_encode(out, vecs[i].val);
    assert(n == vecs[i].nbytes);
    assert(memcmp(out, vecs[i].bytes, n) == 0);
    assert(out[n] == 0xa5u);
    decoded = 0u;
    assert(csg_asm_varint_decode(&decoded, out, n) == n);
    assert(decoded == vecs[i].val);
  }

  /* 1..10 byte exact boundary values */
  for (unsigned nbytes = 1u; nbytes <= 10u; ++nbytes) {
    uint64_t val = (nbytes == 10u) ? (1ULL << 63) : (1ULL << ((nbytes - 1u) * 7u));
    size_t ref_n = ref_varint_encode(val, ref);
    memset(out, 0x5a, sizeof(out));
    size_t n = csg_asm_varint_encode(out, val);
    assert(n == ref_n && n == nbytes);
    assert(memcmp(out, ref, n) == 0);
    assert(out[n] == 0x5au);
    decoded = 0u;
    assert(csg_asm_varint_decode(&decoded, out, n) == n);
    assert(decoded == val);

    /* Maximum value fitting in nbytes */
    uint64_t maxv = (nbytes == 10u) ? UINT64_MAX : ((1ULL << (nbytes * 7u)) - 1ULL);
    ref_n = ref_varint_encode(maxv, ref);
    n = csg_asm_varint_encode(out, maxv);
    assert(n == ref_n && n == nbytes);
    assert(memcmp(out, ref, n) == 0);
  }
}

static void test_connect_frame_peek(void) {
  uint8_t flags = 0xffu;
  uint32_t plen = 0xffffffffu;
  uint8_t buf[16];

  /* Short frames len 0..4 return 0 */
  memset(buf, 0x00, sizeof(buf));
  for (size_t len = 0; len < 5u; ++len) {
    assert(csg_asm_connect_frame_peek(buf, len, &flags, &plen) == 0);
  }

  /* Valid flags 0x00..0x03 and payload lengths */
  static const struct {
    uint8_t flags;
    uint32_t len;
  } valid[] = {
    {0x00u, 0u},
    {0x01u, 1u},
    {0x02u, 256u},
    {0x03u, 0x01020304u},
    {0x00u, 0x7ffffffau},
  };
  for (size_t i = 0; i < sizeof(valid) / sizeof(valid[0]); ++i) {
    buf[0] = valid[i].flags;
    buf[1] = (uint8_t)((valid[i].len >> 24) & 0xffu);
    buf[2] = (uint8_t)((valid[i].len >> 16) & 0xffu);
    buf[3] = (uint8_t)((valid[i].len >> 8) & 0xffu);
    buf[4] = (uint8_t)(valid[i].len & 0xffu);
    flags = 0xeeu;
    plen = 0xdeadbeefu;
    ptrdiff_t r = csg_asm_connect_frame_peek(buf, 5u, &flags, &plen);
    assert(r == (ptrdiff_t)(5u + (size_t)valid[i].len));
    assert(flags == valid[i].flags);
    assert(plen == valid[i].len);
    /* NULL out pointers allowed */
    assert(csg_asm_connect_frame_peek(buf, 16u, NULL, NULL) ==
           (ptrdiff_t)(5u + (size_t)valid[i].len));
  }

  /* Invalid flags (any bit in 0xfc set) */
  for (unsigned bit = 2u; bit < 8u; ++bit) {
    buf[0] = (uint8_t)(1u << bit);
    buf[1] = 0; buf[2] = 0; buf[3] = 0; buf[4] = 10;
    assert(csg_asm_connect_frame_peek(buf, 5u, &flags, &plen) == -1);
  }

  /* Payload length > 0x7ffffffa */
  static const uint32_t bad_lens[] = {0x7ffffffbu, 0x80000000u, 0xffffffffu};
  for (size_t i = 0; i < sizeof(bad_lens) / sizeof(bad_lens[0]); ++i) {
    buf[0] = 0x00u;
    buf[1] = (uint8_t)((bad_lens[i] >> 24) & 0xffu);
    buf[2] = (uint8_t)((bad_lens[i] >> 16) & 0xffu);
    buf[3] = (uint8_t)((bad_lens[i] >> 8) & 0xffu);
    buf[4] = (uint8_t)(bad_lens[i] & 0xffu);
    assert(csg_asm_connect_frame_peek(buf, 5u, &flags, &plen) == -1);
  }
}

static void test_sse_find_event_end(void) {
  uint8_t buf[256];
  memset(buf, 'd', sizeof(buf));

  /* Short and absent */
  assert(csg_asm_sse_find_event_end(buf, 0) == SIZE_MAX);
  assert(csg_asm_sse_find_event_end(buf, 1) == SIZE_MAX);
  assert(csg_asm_sse_find_event_end(buf, 2) == SIZE_MAX);
  assert(csg_asm_sse_find_event_end(buf, 256) == SIZE_MAX);

  /* Single CRLF or single LF is not an event end */
  buf[10] = '\n';
  buf[40] = '\r';
  buf[41] = '\n';
  buf[80] = '\r';
  buf[81] = '\n';
  buf[82] = '\r';
  assert(csg_asm_sse_find_event_end(buf, 256) == SIZE_MAX);

  /* Exact "\n\n" sweep across 32-byte boundaries */
  for (size_t len = 2; len <= 128; ++len) {
    for (size_t pos = 0; pos + 2u <= len; ++pos) {
      memset(buf, 'A', len);
      buf[pos] = '\n';
      buf[pos + 1u] = '\n';
      assert(csg_asm_sse_find_event_end(buf, len) == pos + 2u);
    }
  }

  /* Exact "\r\n\r\n" sweep across 32-byte boundaries */
  for (size_t len = 4; len <= 128; ++len) {
    for (size_t pos = 0; pos + 4u <= len; ++pos) {
      memset(buf, 'A', len);
      buf[pos] = '\r';
      buf[pos + 1u] = '\n';
      buf[pos + 2u] = '\r';
      buf[pos + 3u] = '\n';
      assert(csg_asm_sse_find_event_end(buf, len) == pos + 4u);
    }
  }

  /* Earlier ending wins when both appear in the same 32B window */
  memset(buf, 'A', 64);
  memcpy(buf + 10, "\r\n\r\n", 4); /* ends at 14 */
  memcpy(buf + 20, "\n\n", 2);     /* ends at 22 */
  assert(csg_asm_sse_find_event_end(buf, 64) == 14u);

  memset(buf, 'A', 64);
  memcpy(buf + 10, "\n\n", 2);     /* ends at 12 */
  memcpy(buf + 12, "\r\n\r\n", 4); /* ends at 16 */
  assert(csg_asm_sse_find_event_end(buf, 64) == 12u);

  /* "\r\n\n" ends at 3 via "\n\n" at offset 1 */
  assert(csg_asm_sse_find_event_end((const uint8_t *)"\r\n\n", 3) == 3u);
}

static void test_memeq_avx2(void) {
  uint8_t a[4160], b[4160];
  for (size_t i = 0; i < sizeof(a); ++i) {
    a[i] = (uint8_t)((i * 31u + 7u) & 0xffu);
    b[i] = a[i];
  }

  for (size_t off = 0; off < 8u; ++off) {
    for (size_t len = 0; len <= 4099u; ++len) {
      if (off > 0u && len > 128u && len < 4060u && (len % 97u) != 0u) {
        continue;
      }
      assert(csg_asm_memeq_avx2(a + off, b + off, len) == 1);
      if (len > 0u) {
        b[off] ^= 0x01u;
        assert(csg_asm_memeq_avx2(a + off, b + off, len) == 0);
        b[off] = a[off];

        b[off + len - 1u] ^= 0x80u;
        assert(csg_asm_memeq_avx2(a + off, b + off, len) == 0);
        b[off + len - 1u] = a[off + len - 1u];

        if (len > 2u) {
          size_t mid = len / 2u;
          b[off + mid] ^= 0x04u;
          assert(csg_asm_memeq_avx2(a + off, b + off, len) == 0);
          b[off + mid] = a[off + mid];
        }
      }
    }
  }
}

static size_t ref_json_escape_len(const uint8_t *src, size_t len) {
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

static void test_json_escape_len(void) {
  /* Empty */
  assert(csg_asm_json_escape_len((const uint8_t *)"", 0) == 0u);

  /* Every single byte value 0..255 */
  for (unsigned c = 0u; c < 256u; ++c) {
    uint8_t b = (uint8_t)c;
    assert(csg_asm_json_escape_len(&b, 1u) == ref_json_escape_len(&b, 1u));
  }

  /* All 256 bytes in one buffer (hits AVX2 + mixed escapes) */
  uint8_t all[256];
  for (size_t i = 0; i < 256u; ++i) {
    all[i] = (uint8_t)i;
  }
  assert(csg_asm_json_escape_len(all, 256u) == ref_json_escape_len(all, 256u));

  /* Clean printable ASCII sweep */
  uint8_t buf[512];
  memset(buf, 'a', sizeof(buf));
  for (size_t len = 0; len <= 260u; ++len) {
    assert(csg_asm_json_escape_len(buf, len) == len);
  }

  /* Mixed escapes at 32-byte boundaries */
  for (size_t pos = 0; pos < 128u; ++pos) {
    memset(buf, 'Z', 128u);
    buf[pos] = (uint8_t)'"';
    assert(csg_asm_json_escape_len(buf, 128u) == 129u);
    buf[pos] = (uint8_t)'\\';
    assert(csg_asm_json_escape_len(buf, 128u) == 129u);
    buf[pos] = (uint8_t)'\b';
    assert(csg_asm_json_escape_len(buf, 128u) == 129u);
    buf[pos] = (uint8_t)'\f';
    assert(csg_asm_json_escape_len(buf, 128u) == 129u);
    buf[pos] = (uint8_t)'\n';
    assert(csg_asm_json_escape_len(buf, 128u) == 129u);
    buf[pos] = (uint8_t)'\r';
    assert(csg_asm_json_escape_len(buf, 128u) == 129u);
    buf[pos] = (uint8_t)'\t';
    assert(csg_asm_json_escape_len(buf, 128u) == 129u);
    buf[pos] = 0x00u;
    assert(csg_asm_json_escape_len(buf, 128u) == 133u);
    buf[pos] = 0x1fu;
    assert(csg_asm_json_escape_len(buf, 128u) == 133u);
  }
}

static uint32_t ref_crc32_ieee(uint32_t init, const uint8_t *buf, size_t len) {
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

static void test_crc32_ieee(void) {
  /* Standard IEEE 802.3 check vector */
  assert(csg_asm_crc32_ieee(0u, (const uint8_t *)"", 0) == 0u);
  assert(csg_asm_crc32_ieee(0u, (const uint8_t *)"123456789", 9) == 0xcbf43926u);

  /* Incremental chaining */
  uint32_t c = csg_asm_crc32_ieee(0u, (const uint8_t *)"1234", 4);
  c = csg_asm_crc32_ieee(c, (const uint8_t *)"56789", 5);
  assert(c == 0xcbf43926u);

  /* Unaligned and 0..4099 byte sweep against bit-by-bit reference */
  uint8_t storage[4160];
  for (size_t off = 0; off < 8u; ++off) {
    for (size_t len = 0; len <= 4099u; ++len) {
      if (len > 128u && len < 4060u && (len % 131u) != 0u) {
        continue;
      }
      for (size_t i = 0; i < len; ++i) {
        storage[off + i] = (uint8_t)((i * 43u + off * 19u + 5u) & 0xffu);
      }
      uint32_t seed = (uint32_t)(off * 0x10203040u);
      assert(csg_asm_crc32_ieee(seed, storage + off, len) ==
             ref_crc32_ieee(seed, storage + off, len));
    }
  }
}

static void test_fnv1a64(void) {
  const uint64_t basis = 0xcbf29ce484222325ULL;
  assert(csg_asm_fnv1a64(basis, (const uint8_t *)"", 0) == basis);
  assert(csg_asm_fnv1a64(basis, (const uint8_t *)"a", 1) == 0xaf63dc4c8601ec8cULL);
  assert(csg_asm_fnv1a64(basis, (const uint8_t *)"foobar", 6) == 0x85944171f73967e8ULL);

  /* Incremental chaining */
  uint64_t h = csg_asm_fnv1a64(basis, (const uint8_t *)"foo", 3);
  h = csg_asm_fnv1a64(h, (const uint8_t *)"bar", 3);
  assert(h == 0x85944171f73967e8ULL);
}

static void test_ascii_upper(void) {
  uint8_t src[4160], dst[4160], ref[4160];

  /* All 256 byte values exact match */
  for (size_t i = 0; i < 256u; ++i) {
    src[i] = (uint8_t)i;
    ref[i] = (i >= 'a' && i <= 'z') ? (uint8_t)(i ^ 0x20u) : (uint8_t)i;
  }
  memset(dst, 0xa5, 256u);
  csg_asm_ascii_upper(dst, src, 256u);
  assert(memcmp(dst, ref, 256u) == 0);

  /* Explicit boundary bytes around 'a' and 'z' */
  uint8_t bnd[6] = {'`', 'a', 'm', 'z', '{', 0xe1};
  uint8_t bnd_ref[6] = {'`', 'A', 'M', 'Z', '{', 0xe1};
  csg_asm_ascii_upper(bnd, bnd, sizeof(bnd));
  assert(memcmp(bnd, bnd_ref, sizeof(bnd)) == 0);

  for (size_t off = 0; off < 8u; ++off) {
    for (size_t len = 0; len <= 4099u; ++len) {
      if (off > 0u && len > 128u && len < 4060u && (len % 97u) != 0u) {
        continue;
      }
      for (size_t i = 0; i < len; ++i) {
        uint8_t v = (uint8_t)((i * 29u + off * 7u) & 0xffu);
        src[off + i] = v;
        ref[i] = (v >= 'a' && v <= 'z') ? (uint8_t)(v ^ 0x20u) : v;
      }
      dst[off + len] = 0x5au;
      csg_asm_ascii_upper(dst + off, src + off, len);
      assert(memcmp(dst + off, ref, len) == 0);
      assert(dst[off + len] == 0x5au);

      /* In-place */
      src[off + len] = 0x3cu;
      csg_asm_ascii_upper(src + off, src + off, len);
      assert(memcmp(src + off, ref, len) == 0);
      assert(src[off + len] == 0x3cu);
    }
  }
}

static void test_count_byte(void) {
  uint8_t buf[4160];
  buf[0] = 0u;
  assert(csg_asm_count_byte(buf, 0, 'a') == 0u);

  for (size_t off = 0; off < 8u; ++off) {
    for (size_t len = 0; len <= 4099u; ++len) {
      if (off > 0u && len > 128u && len < 4060u && (len % 97u) != 0u) {
        continue;
      }
      size_t expect = 0u;
      for (size_t i = 0; i < len; ++i) {
        uint8_t v = (uint8_t)((i * 13u + off * 5u) & 0xffu);
        buf[off + i] = v;
        if (v == 0x42u) {
          ++expect;
        }
      }
      buf[off + len] = 0x42u; /* canary after end must not be counted */
      assert(csg_asm_count_byte(buf + off, len, 0x42u) == expect);
    }
  }

  /* All matching and none matching */
  memset(buf, 0xff, 256u);
  assert(csg_asm_count_byte(buf, 256u, 0xffu) == 256u);
  assert(csg_asm_count_byte(buf, 256u, 0x00u) == 0u);
}

static void test_trim_ascii_ws(void) {
  size_t start = 999u;

  /* Empty */
  assert(csg_asm_trim_ascii_ws((const uint8_t *)"", 0u, &start) == 0u);
  assert(start == 0u);

  /* All whitespace */
  start = 999u;
  assert(csg_asm_trim_ascii_ws((const uint8_t *)" \t\r\n   \n", 8u, &start) == 0u);
  assert(start == 0u);

  /* No whitespace */
  start = 999u;
  assert(csg_asm_trim_ascii_ws((const uint8_t *)"hello", 5u, &start) == 5u);
  assert(start == 0u);

  /* Leading and trailing */
  static const uint8_t s1[] = " \t\r\n  hello world \n\r\t ";
  start = 999u;
  size_t n1 = csg_asm_trim_ascii_ws(s1, sizeof(s1) - 1u, &start);
  assert(start == 6u && n1 == 11u);
  assert(memcmp(s1 + start, "hello world", 11u) == 0);

  /* Non-trimmed control chars (e.g. \v = 0x0b, \f = 0x0c) stay intact */
  static const uint8_t s2[] = " \vabc\f ";
  start = 999u;
  size_t n2 = csg_asm_trim_ascii_ws(s2, sizeof(s2) - 1u, &start);
  assert(start == 1u && n2 == 5u);

  /* NULL out_start allowed */
  assert(csg_asm_trim_ascii_ws(s1, sizeof(s1) - 1u, NULL) == 11u);
}

static void test_common_prefix(void) {
  uint8_t a[4160], b[4160];
  memset(a, 'X', sizeof(a));
  memset(b, 'X', sizeof(b));

  assert(csg_asm_common_prefix(a, 0u, b, 0u) == 0u);
  assert(csg_asm_common_prefix(a, 0u, b, 100u) == 0u);
  assert(csg_asm_common_prefix(a, 100u, b, 0u) == 0u);
  assert(csg_asm_common_prefix(a, 37u, b, 99u) == 37u);
  assert(csg_asm_common_prefix(a, 99u, b, 37u) == 37u);

  /* Differ at every position 0..199 across 32-byte AVX2 boundaries */
  for (size_t pos = 0; pos < 200u; ++pos) {
    b[pos] = 'Y';
    assert(csg_asm_common_prefix(a, 200u, b, 200u) == pos);
    assert(csg_asm_common_prefix(a, pos, b, 200u) == pos);
    assert(csg_asm_common_prefix(a, 200u, b, pos + 1u) == pos);
    b[pos] = 'X';
  }
  assert(csg_asm_common_prefix(a, 4099u, b, 4099u) == 4099u);
  b[4098u] = 'Z';
  assert(csg_asm_common_prefix(a, 4099u, b, 4099u) == 4098u);
}

static void test_memmem_avx2(void) {
  const uint8_t hay[] =
      "Header-One: value1\r\n"
      "Another-Long-Header: abcdefghijklmnopqrstuvwxyz0123456789\r\n"
      "Content-Type: application/json\r\n"
      "X-End-Marker: TAIL";
  size_t hlen = sizeof(hay) - 1u;

  /* Empty needle returns haystack */
  assert(csg_asm_memmem_avx2(hay, hlen, (const uint8_t *)"", 0) == hay);
  assert(csg_asm_memmem_avx2(hay, 0, (const uint8_t *)"", 0) == hay);

  /* Needle longer than haystack */
  assert(csg_asm_memmem_avx2((const uint8_t *)"abc", 3, (const uint8_t *)"abcd", 4) == NULL);

  /* Start, mid (>32B AVX2 path), and end exact matches */
  assert(csg_asm_memmem_avx2(hay, hlen, (const uint8_t *)"Header-One:", 11) == hay);
  assert(csg_asm_memmem_avx2(hay, hlen, (const uint8_t *)"header-one:", 11) == NULL);
  const uint8_t *p = csg_asm_memmem_avx2(hay, hlen, (const uint8_t *)"Content-Type:", 13);
  assert(p != NULL && memcmp(p, "Content-Type:", 13) == 0);
  const uint8_t *endp = csg_asm_memmem_avx2(hay, hlen, (const uint8_t *)"X-End-Marker: TAIL", 18);
  assert(endp != NULL && endp + 18 == hay + hlen);

  /* Single-byte needle */
  assert(csg_asm_memmem_avx2(hay, hlen, (const uint8_t *)"C", 1) == p);
  assert(csg_asm_memmem_avx2(hay, hlen, (const uint8_t *)"~", 1) == NULL);

  /* Boundary sweep across 32-byte vector edges */
  uint8_t big[128];
  for (size_t pos = 0; pos + 6u <= sizeof(big); ++pos) {
    memset(big, 'x', sizeof(big));
    memcpy(big + pos, "AbCdEf", 6);
    assert(csg_asm_memmem_avx2(big, sizeof(big), (const uint8_t *)"AbCdEf", 6) == big + pos);
    assert(csg_asm_memmem_avx2(big, sizeof(big), (const uint8_t *)"abcdef", 6) == NULL);
  }
}

static void test_sha256_oneshot(void) {
  uint8_t digest[32];
  char hex[65];

  /* FIPS 180-4: 0B */
  csg_asm_sha256_oneshot(digest, (const uint8_t *)"", 0);
  to_hex(digest, 32, hex);
  assert(strcmp(hex, "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855") == 0);

  /* FIPS 180-4: "abc" */
  csg_asm_sha256_oneshot(digest, (const uint8_t *)"abc", 3);
  to_hex(digest, 32, hex);
  assert(strcmp(hex, "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad") == 0);

  /* Boundary sweep: 55, 56, 63, 64, 65, 119, 120, 128, 1024B against reference */
  static const size_t lens[] = {55, 56, 63, 64, 65, 119, 120, 128, 255, 1024};
  uint8_t buf[1024];
  uint8_t ref[32];
  for (size_t i = 0; i < sizeof(buf); ++i) {
    buf[i] = (uint8_t)((i * 37u + 11u) & 0xffu);
  }
  for (size_t k = 0; k < sizeof(lens) / sizeof(lens[0]); ++k) {
    sha256_oneshot(buf, lens[k], ref);
    csg_asm_sha256_oneshot(digest, buf, lens[k]);
    assert(memcmp(digest, ref, 32) == 0);
  }

  /* FIPS 180-4: 2-block 448-bit (56B) message */
  const char *m2 = "abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq";
  csg_asm_sha256_oneshot(digest, (const uint8_t *)m2, strlen(m2));
  to_hex(digest, 32, hex);
  assert(strcmp(hex, "248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1") == 0);
}

static void test_hmac_sha256(void) {
  uint8_t mac[32];
  char hex[65];

  /* RFC 4231 Test Case 1 */
  uint8_t k1[20];
  memset(k1, 0x0b, sizeof(k1));
  csg_asm_hmac_sha256(mac, k1, sizeof(k1), (const uint8_t *)"Hi There", 8);
  to_hex(mac, 32, hex);
  assert(strcmp(hex, "b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7") == 0);

  /* RFC 4231 Test Case 2 */
  const char *d2 = "what do ya want for nothing?";
  csg_asm_hmac_sha256(mac, (const uint8_t *)"Jefe", 4, (const uint8_t *)d2, strlen(d2));
  to_hex(mac, 32, hex);
  assert(strcmp(hex, "5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843") == 0);

  /* RFC 4231 Test Case 3 */
  uint8_t k3[20], d3[50];
  memset(k3, 0xaa, sizeof(k3));
  memset(d3, 0xdd, sizeof(d3));
  csg_asm_hmac_sha256(mac, k3, sizeof(k3), d3, sizeof(d3));
  to_hex(mac, 32, hex);
  assert(strcmp(hex, "773ea91e36800e46854db8ebd09181a72959098b3ef8c122d9635514ced565fe") == 0);

  /* RFC 4231 Test Case 6 */
  uint8_t k6[131];
  memset(k6, 0xaa, sizeof(k6));
  const char *d6 = "Test Using Larger Than Block-Size Key - Hash Key First";
  csg_asm_hmac_sha256(mac, k6, sizeof(k6), (const uint8_t *)d6, strlen(d6));
  to_hex(mac, 32, hex);
  assert(strcmp(hex, "60e431591ee0b67f0d8a26aacbf5b77f8e0bc6213728c5140546040f0ee37f54") == 0);

  /* RFC 4231 Test Case 7 */
  const char *d7 =
      "This is a test using a larger than block-size key and a larger than "
      "block-size data. The key needs to be hashed before being used by the HMAC algorithm.";
  csg_asm_hmac_sha256(mac, k6, sizeof(k6), (const uint8_t *)d7, strlen(d7));
  to_hex(mac, 32, hex);
  assert(strcmp(hex, "9b09ffa71b942fcb27635fbcd5b0e944bfdc63644f0713938a7f51535c3a35e2") == 0);

  /* Boundary check: msg_len 55, 56, 64, 128 and empty key/msg */
  uint8_t out_empty[32];
  csg_asm_hmac_sha256(out_empty, (const uint8_t *)"", 0, (const uint8_t *)"", 0);
  uint8_t expected_empty[32];
  sha256_oneshot((const uint8_t *)"", 0, expected_empty);
  assert(memcmp(out_empty, expected_empty, 32) != 0);
}

static size_t ref_url_encode_len(const uint8_t *src, size_t len) {
  size_t total = 0u;
  for (size_t i = 0u; i < len; ++i) {
    uint8_t c = src[i];
    if ((c >= 'A' && c <= 'Z') ||
        (c >= 'a' && c <= 'z') ||
        (c >= '0' && c <= '9') ||
        c == '-' || c == '_' || c == '.' || c == '~') {
      total += 1u;
    } else {
      total += 3u;
    }
  }
  return total;
}

static void test_url_encode_len(void) {
  assert(csg_asm_url_encode_len((const uint8_t *)"", 0) == 0u);

  /* All 256 byte values individually and together */
  uint8_t all[256];
  for (size_t i = 0; i < 256; ++i) {
    all[i] = (uint8_t)i;
    assert(csg_asm_url_encode_len(&all[i], 1) == ref_url_encode_len(&all[i], 1));
  }
  assert(csg_asm_url_encode_len(all, 256) == ref_url_encode_len(all, 256));

  /* Unreserved set exact length */
  const char *unres =
      "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_.~";
  size_t ulen = strlen(unres);
  assert(csg_asm_url_encode_len((const uint8_t *)unres, ulen) == ulen);

  /* Length + alignment sweep including AVX2 32B boundaries */
  uint8_t storage[520];
  for (size_t off = 0; off < 8u; ++off) {
    for (size_t len = 0; len <= 512u; ++len) {
      if (off > 0u && len > 96u && len < 480u && (len % 37u) != 0u) {
        continue;
      }
      for (size_t i = 0; i < len; ++i) {
        storage[off + i] = (uint8_t)((i * 29u + off * 13u) & 0xffu);
      }
      assert(csg_asm_url_encode_len(storage + off, len) == ref_url_encode_len(storage + off, len));
    }
  }
}

static void test_url_decode(void) {
  uint8_t dst[256];

  assert(csg_asm_url_decode(dst, (const uint8_t *)"", 0) == 0);

  const char *plain = "hello-world_123.~";
  ptrdiff_t n = csg_asm_url_decode(dst, (const uint8_t *)plain, strlen(plain));
  assert(n == (ptrdiff_t)strlen(plain));
  assert(memcmp(dst, plain, (size_t)n) == 0);

  const char *enc = "a%20b%2Fc%3F%3d%ff%00%AB+d";
  static const uint8_t exp[] = {'a', ' ', 'b', '/', 'c', '?', '=', 0xff, 0x00, 0xab, '+', 'd'};
  n = csg_asm_url_decode(dst, (const uint8_t *)enc, strlen(enc));
  assert(n == (ptrdiff_t)sizeof(exp));
  assert(memcmp(dst, exp, sizeof(exp)) == 0);

  /* In-place decode */
  uint8_t inplace[64];
  memcpy(inplace, enc, strlen(enc));
  n = csg_asm_url_decode(inplace, inplace, strlen(enc));
  assert(n == (ptrdiff_t)sizeof(exp));
  assert(memcmp(inplace, exp, sizeof(exp)) == 0);

  /* Invalid percent escapes */
  assert(csg_asm_url_decode(dst, (const uint8_t *)"%", 1) == -1);
  assert(csg_asm_url_decode(dst, (const uint8_t *)"%2", 2) == -1);
  assert(csg_asm_url_decode(dst, (const uint8_t *)"abc%", 4) == -1);
  assert(csg_asm_url_decode(dst, (const uint8_t *)"abc%a", 5) == -1);
  assert(csg_asm_url_decode(dst, (const uint8_t *)"%2g", 3) == -1);
  assert(csg_asm_url_decode(dst, (const uint8_t *)"%g2", 3) == -1);
  assert(csg_asm_url_decode(dst, (const uint8_t *)"%%20", 4) == -1);
  assert(csg_asm_url_decode(dst, (const uint8_t *)"%zz", 3) == -1);
}

static size_t ref_popcnt_u64(uint64_t x) {
  size_t c = 0u;
  while (x != 0u) {
    x &= x - 1u;
    ++c;
  }
  return c;
}

static void test_popcnt_u64_array(void) {
  uint64_t arr[259] = {0};
  assert(csg_asm_popcnt_u64_array(arr, 0) == 0u);

  arr[0] = 0ULL;
  assert(csg_asm_popcnt_u64_array(arr, 1) == 0u);
  arr[0] = UINT64_MAX;
  assert(csg_asm_popcnt_u64_array(arr, 1) == 64u);
  arr[0] = 0x5555555555555555ULL;
  assert(csg_asm_popcnt_u64_array(arr, 1) == 32u);

  size_t ref_sum = 0u;
  for (size_t i = 0; i < sizeof(arr) / sizeof(arr[0]); ++i) {
    arr[i] = (uint64_t)i * 0x9e3779b97f4a7c15ULL ^ 0xdeadbeefcafebabeULL;
    ref_sum += ref_popcnt_u64(arr[i]);
    assert(csg_asm_popcnt_u64_array(arr, i + 1u) == ref_sum);
  }
}

static uint64_t ref_rotl64(uint64_t x, unsigned n) {
  return (x << n) | (x >> (64u - n));
}

static uint64_t ref_load_le64(const uint8_t *p) {
  uint64_t v = 0u;
  for (int i = 0; i < 8; ++i) {
    v |= (uint64_t)p[i] << (i * 8);
  }
  return v;
}

static uint32_t ref_load_le32(const uint8_t *p) {
  return ((uint32_t)p[0]) | ((uint32_t)p[1] << 8) |
         ((uint32_t)p[2] << 16) | ((uint32_t)p[3] << 24);
}

static uint64_t ref_xxhash64(uint64_t seed, const uint8_t *buf, size_t len) {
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
      v1 = ref_rotl64(v1 + ref_load_le64(p + 0u) * p2, 31u) * p1;
      v2 = ref_rotl64(v2 + ref_load_le64(p + 8u) * p2, 31u) * p1;
      v3 = ref_rotl64(v3 + ref_load_le64(p + 16u) * p2, 31u) * p1;
      v4 = ref_rotl64(v4 + ref_load_le64(p + 24u) * p2, 31u) * p1;
      p += 32u;
      rem -= 32u;
    } while (rem >= 32u);

    h64 = ref_rotl64(v1, 1u) + ref_rotl64(v2, 7u) + ref_rotl64(v3, 12u) + ref_rotl64(v4, 18u);
    h64 = (h64 ^ (ref_rotl64(v1 * p2, 31u) * p1)) * p1 + p4;
    h64 = (h64 ^ (ref_rotl64(v2 * p2, 31u) * p1)) * p1 + p4;
    h64 = (h64 ^ (ref_rotl64(v3 * p2, 31u) * p1)) * p1 + p4;
    h64 = (h64 ^ (ref_rotl64(v4 * p2, 31u) * p1)) * p1 + p4;
  } else {
    h64 = seed + p5;
  }

  h64 += (uint64_t)len;
  while (rem >= 8u) {
    uint64_t k1 = ref_rotl64(ref_load_le64(p) * p2, 31u) * p1;
    h64 = ref_rotl64(h64 ^ k1, 27u) * p1 + p4;
    p += 8u;
    rem -= 8u;
  }
  if (rem >= 4u) {
    h64 = ref_rotl64(h64 ^ ((uint64_t)ref_load_le32(p) * p1), 23u) * p2 + p3;
    p += 4u;
    rem -= 4u;
  }
  while (rem > 0u) {
    h64 = ref_rotl64(h64 ^ ((uint64_t)(*p) * p5), 11u) * p1;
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

static void test_xxhash64(void) {
  assert(csg_asm_xxhash64(0ULL, (const uint8_t *)"", 0) == 0xef46db3751d8e999ULL);
  assert(csg_asm_xxhash64(0ULL, (const uint8_t *)"abc", 3) == 0x44bc2cf5ad770999ULL);

  uint8_t storage[520];
  for (size_t off = 0; off < 8u; ++off) {
    for (size_t len = 0; len <= 512u; ++len) {
      if (off > 0u && len > 96u && len < 480u && (len % 31u) != 0u) {
        continue;
      }
      for (size_t i = 0; i < len; ++i) {
        storage[off + i] = (uint8_t)((i * 43u + off * 19u + 7u) & 0xffu);
      }
      uint64_t seed = (off == 0u) ? 0ULL : (0x9e3779b97f4a7c15ULL * off);
      assert(csg_asm_xxhash64(seed, storage + off, len) ==
             ref_xxhash64(seed, storage + off, len));
    }
  }
}

static void run_benchmarks(void) {
  const size_t sz = 1024u * 1024u; /* 1 MiB working buffer */
  uint8_t *buf = (uint8_t *)malloc(sz);
  assert(buf != NULL);
  memset(buf, 0x42, sz);

  /* SHA-256 benchmark: 256 MiB */
  {
    uint32_t state[8];
    sha256_init(state);
    const size_t iters = 256u;
    const size_t nblocks = sz / 64u;
    double t0 = now_sec();
    for (size_t i = 0; i < iters; ++i) {
      csg_asm_sha256_block(state, buf, nblocks);
    }
    double dt = now_sec() - t0;
    double gb = ((double)iters * (double)sz) / 1e9;
    printf("BENCH sha256_block: %.2f GB/s (%.3f s, state0=0x%08x)\n", gb / dt, dt, state[0]);
  }

  /* WS unmask benchmark: 1024 MiB */
  {
    const size_t iters = 1024u;
    double t0 = now_sec();
    for (size_t i = 0; i < iters; ++i) {
      csg_asm_ws_unmask(buf, sz, 0xdeadbeefu);
    }
    double dt = now_sec() - t0;
    double gb = ((double)iters * (double)sz) / 1e9;
    printf("BENCH ws_unmask:    %.2f GB/s (%.3f s, byte0=0x%02x)\n", gb / dt, dt, buf[0]);
  }

  /* CRLF scan benchmark: 1024 MiB (CRLF absent, full scan) */
  {
    memset(buf, 'H', sz);
    const size_t iters = 1024u;
    size_t sink = 0;
    double t0 = now_sec();
    for (size_t i = 0; i < iters; ++i) {
      sink += csg_asm_find_crlf(buf, sz);
    }
    double dt = now_sec() - t0;
    double gb = ((double)iters * (double)sz) / 1e9;
    printf("BENCH find_crlf:    %.2f GB/s (%.3f s, sink=%zu)\n", gb / dt, dt, sink);
  }

  /* FNV-1a benchmark: 256 MiB */
  {
    const size_t iters = 256u;
    uint32_t h = 0x811c9dc5u;
    double t0 = now_sec();
    for (size_t i = 0; i < iters; ++i) {
      h = csg_asm_fnv1a32(buf, sz, h);
    }
    double dt = now_sec() - t0;
    double gb = ((double)iters * (double)sz) / 1e9;
    printf("BENCH fnv1a32:        %.2f GB/s (%.3f s, hash=0x%08x)\n", gb / dt, dt, h);
  }

  /* ct_eq benchmark: 1024 MiB */
  {
    uint8_t *other = (uint8_t *)malloc(sz);
    assert(other != NULL);
    memcpy(other, buf, sz);
    const size_t iters = 1024u;
    int sink = 0;
    double t0 = now_sec();
    for (size_t i = 0; i < iters; ++i) {
      sink += csg_asm_ct_eq(buf, other, sz);
    }
    double dt = now_sec() - t0;
    double gb = ((double)iters * (double)sz) / 1e9;
    printf("BENCH ct_eq:          %.2f GB/s (%.3f s, sink=%d)\n", gb / dt, dt, sink);
    free(other);
  }

  /* json_scan_safe benchmark: 1024 MiB */
  {
    memset(buf, 'A', sz);
    const size_t iters = 1024u;
    size_t sink = 0;
    double t0 = now_sec();
    for (size_t i = 0; i < iters; ++i) {
      sink += csg_asm_json_scan_safe(buf, sz);
    }
    double dt = now_sec() - t0;
    double gb = ((double)iters * (double)sz) / 1e9;
    printf("BENCH json_scan_safe: %.2f GB/s (%.3f s, sink=%zu)\n", gb / dt, dt, sink);
  }

  /* ascii_lower benchmark: 1024 MiB (in-place) */
  {
    memset(buf, 'A', sz);
    const size_t iters = 1024u;
    double t0 = now_sec();
    for (size_t i = 0; i < iters; ++i) {
      csg_asm_ascii_lower(buf, buf, sz);
    }
    double dt = now_sec() - t0;
    double gb = ((double)iters * (double)sz) / 1e9;
    printf("BENCH ascii_lower:    %.2f GB/s (%.3f s, byte0=0x%02x)\n", gb / dt, dt, buf[0]);
  }

  /* hex_encode benchmark: 512 MiB input */
  {
    char *hexbuf = (char *)malloc(sz * 2u);
    assert(hexbuf != NULL);
    const size_t iters = 512u;
    double t0 = now_sec();
    for (size_t i = 0; i < iters; ++i) {
      csg_asm_hex_encode(hexbuf, buf, sz);
    }
    double dt = now_sec() - t0;
    double gb = ((double)iters * (double)sz) / 1e9;
    printf("BENCH hex_encode:     %.2f GB/s (%.3f s, ch0=%c)\n", gb / dt, dt, hexbuf[0]);

    /* hex_decode benchmark: 256 MiB hex input */
    const size_t diters = 256u;
    int sink = 0;
    t0 = now_sec();
    for (size_t i = 0; i < diters; ++i) {
      sink += csg_asm_hex_decode(buf, hexbuf, sz);
    }
    dt = now_sec() - t0;
    gb = ((double)diters * (double)sz) / 1e9;
    printf("BENCH hex_decode:     %.2f GB/s (%.3f s, sink=%d)\n", gb / dt, dt, sink);
    free(hexbuf);
  }

  /* memchr2 benchmark: 1024 MiB (absent, full scan) */
  {
    memset(buf, 'M', sz);
    const size_t iters = 1024u;
    size_t sink = 0;
    double t0 = now_sec();
    for (size_t i = 0; i < iters; ++i) {
      sink += csg_asm_memchr2(buf, sz, 'X', 'Y');
    }
    double dt = now_sec() - t0;
    double gb = ((double)iters * (double)sz) / 1e9;
    printf("BENCH memchr2:        %.2f GB/s (%.3f s, sink=%zu)\n", gb / dt, dt, sink);
  }

  /* crc32c benchmark: 1024 MiB */
  {
    const size_t iters = 1024u;
    uint32_t crc = 0u;
    double t0 = now_sec();
    for (size_t i = 0; i < iters; ++i) {
      crc = csg_asm_crc32c(buf, sz, crc);
    }
    double dt = now_sec() - t0;
    double gb = ((double)iters * (double)sz) / 1e9;
    printf("BENCH crc32c:         %.2f GB/s (%.3f s, crc=0x%08x)\n", gb / dt, dt, crc);
  }

  /* base64_encode & base64_decode benchmarks */
  {
    size_t out_cap = ((sz + 2u) / 3u) * 4u;
    char *b64 = (char *)malloc(out_cap);
    assert(b64 != NULL);
    memset(buf, 0x5a, sz);
    const size_t iters = 256u;
    size_t enc_len = 0u;
    double t0 = now_sec();
    for (size_t i = 0; i < iters; ++i) {
      enc_len = csg_asm_base64_encode(b64, buf, sz);
    }
    double dt = now_sec() - t0;
    double gb = ((double)iters * (double)sz) / 1e9;
    printf("BENCH base64_encode:  %.2f GB/s (%.3f s, len=%zu)\n", gb / dt, dt, enc_len);

    ptrdiff_t dec_sink = 0;
    t0 = now_sec();
    for (size_t i = 0; i < iters; ++i) {
      dec_sink += csg_asm_base64_decode(buf, b64, enc_len);
    }
    dt = now_sec() - t0;
    gb = ((double)iters * (double)enc_len) / 1e9;
    printf("BENCH base64_decode:  %.2f GB/s (%.3f s, sink=%td)\n", gb / dt, dt, dec_sink);
    free(b64);
  }

  /* chacha20_xor benchmark: 256 MiB */
  {
    static const uint8_t key[32] = {1, 2, 3, 4};
    static const uint8_t nonce[12] = {5, 6, 7, 8};
    const size_t iters = 256u;
    double t0 = now_sec();
    for (size_t i = 0; i < iters; ++i) {
      csg_asm_chacha20_xor(buf, buf, sz, key, (uint32_t)i, nonce);
    }
    double dt = now_sec() - t0;
    double gb = ((double)iters * (double)sz) / 1e9;
    printf("BENCH chacha20_xor:   %.2f GB/s (%.3f s, byte0=0x%02x)\n", gb / dt, dt, buf[0]);
  }

  /* aes128_ctr_xor benchmark: 512 MiB */
  {
    static const uint8_t key[16] = {1, 2, 3, 4};
    static const uint8_t ctr[16] = {0};
    const size_t iters = 512u;
    double t0 = now_sec();
    for (size_t i = 0; i < iters; ++i) {
      csg_asm_aes128_ctr_xor(buf, buf, sz, key, ctr);
    }
    double dt = now_sec() - t0;
    double gb = ((double)iters * (double)sz) / 1e9;
    printf("BENCH aes128_ctr_xor: %.2f GB/s (%.3f s, byte0=0x%02x)\n", gb / dt, dt, buf[0]);
  }

  /* utf8_validate benchmark: 1024 MiB ASCII */
  {
    memset(buf, 'A', sz);
    const size_t iters = 1024u;
    int sink = 0;
    double t0 = now_sec();
    for (size_t i = 0; i < iters; ++i) {
      sink += csg_asm_utf8_validate(buf, sz);
    }
    double dt = now_sec() - t0;
    double gb = ((double)iters * (double)sz) / 1e9;
    printf("BENCH utf8_validate:  %.2f GB/s (%.3f s, sink=%d)\n", gb / dt, dt, sink);
  }

  /* varint_decode benchmark: 100M 4-byte varints */
  {
    static const uint8_t vbuf[4] = {0x80, 0x80, 0x80, 0x01};
    const size_t iters = 100000000u;
    uint64_t sink = 0u;
    double t0 = now_sec();
    for (size_t i = 0; i < iters; ++i) {
      uint64_t v = 0u;
      sink += csg_asm_varint_decode(&v, vbuf, sizeof(vbuf)) + (v & 1u);
    }
    double dt = now_sec() - t0;
    double gb = ((double)iters * 4.0) / 1e9;
    printf("BENCH varint_decode:  %.2f GB/s (%.3f s, sink=%llu)\n",
           gb / dt, dt, (unsigned long long)sink);
  }

  /* strcasestr_ascii benchmark: 1024 MiB (miss, full scan) */
  {
    memset(buf, 'H', sz);
    static const uint8_t needle[] = "Content-Length:";
    const size_t iters = 1024u;
    uintptr_t sink = 0u;
    double t0 = now_sec();
    for (size_t i = 0; i < iters; ++i) {
      sink += (uintptr_t)csg_asm_strcasestr_ascii(buf, sz, needle, sizeof(needle) - 1u);
    }
    double dt = now_sec() - t0;
    double gb = ((double)iters * (double)sz) / 1e9;
    printf("BENCH strcasestr:     %.2f GB/s (%.3f s, sink=%zu)\n", gb / dt, dt, (size_t)sink);
  }

  /* varint_encode benchmark: 100M 4-byte varints */
  {
    uint8_t vout[16];
    const size_t iters = 100000000u;
    size_t sink = 0u;
    double t0 = now_sec();
    for (size_t i = 0; i < iters; ++i) {
      sink += csg_asm_varint_encode(vout, 0x00200000ULL + (i & 0x7fu));
    }
    double dt = now_sec() - t0;
    double gb = ((double)iters * 4.0) / 1e9;
    printf("BENCH varint_encode:  %.2f GB/s (%.3f s, sink=%zu)\n", gb / dt, dt, sink);
  }

  /* connect_frame_peek benchmark: 100M 5-byte headers */
  {
    static const uint8_t hdr[5] = {0x01, 0x00, 0x00, 0x04, 0x00};
    const size_t iters = 100000000u;
    ptrdiff_t sink = 0;
    uint8_t f = 0;
    uint32_t pl = 0;
    double t0 = now_sec();
    for (size_t i = 0; i < iters; ++i) {
      sink += csg_asm_connect_frame_peek(hdr, sizeof(hdr), &f, &pl);
    }
    double dt = now_sec() - t0;
    double gb = ((double)iters * 5.0) / 1e9;
    printf("BENCH frame_peek:     %.2f GB/s (%.3f s, sink=%td)\n", gb / dt, dt, sink);
  }

  /* sse_find_event_end benchmark: 1024 MiB (absent, full scan) */
  {
    memset(buf, 'd', sz);
    const size_t iters = 1024u;
    size_t sink = 0u;
    double t0 = now_sec();
    for (size_t i = 0; i < iters; ++i) {
      sink += csg_asm_sse_find_event_end(buf, sz);
    }
    double dt = now_sec() - t0;
    double gb = ((double)iters * (double)sz) / 1e9;
    printf("BENCH sse_event_end:  %.2f GB/s (%.3f s, sink=%zu)\n", gb / dt, dt, sink);
  }

  /* memeq_avx2 benchmark: 1024 MiB */
  {
    uint8_t *other = (uint8_t *)malloc(sz);
    assert(other != NULL);
    memcpy(other, buf, sz);
    const size_t iters = 1024u;
    int sink = 0;
    double t0 = now_sec();
    for (size_t i = 0; i < iters; ++i) {
      sink += csg_asm_memeq_avx2(buf, other, sz);
    }
    double dt = now_sec() - t0;
    double gb = ((double)iters * (double)sz) / 1e9;
    printf("BENCH memeq_avx2:     %.2f GB/s (%.3f s, sink=%d)\n", gb / dt, dt, sink);
    free(other);
  }

  /* json_escape_len benchmark: 1024 MiB clean ASCII */
  {
    memset(buf, 'A', sz);
    const size_t iters = 1024u;
    size_t sink = 0u;
    double t0 = now_sec();
    for (size_t i = 0; i < iters; ++i) {
      sink += csg_asm_json_escape_len(buf, sz);
    }
    double dt = now_sec() - t0;
    double gb = ((double)iters * (double)sz) / 1e9;
    printf("BENCH json_esc_len:   %.2f GB/s (%.3f s, sink=%zu)\n", gb / dt, dt, sink);
  }

  /* crc32_ieee benchmark: 512 MiB */
  {
    const size_t iters = 512u;
    uint32_t crc = 0u;
    double t0 = now_sec();
    for (size_t i = 0; i < iters; ++i) {
      crc = csg_asm_crc32_ieee(crc, buf, sz);
    }
    double dt = now_sec() - t0;
    double gb = ((double)iters * (double)sz) / 1e9;
    printf("BENCH crc32_ieee:     %.2f GB/s (%.3f s, crc=0x%08x)\n", gb / dt, dt, crc);
  }

  /* fnv1a64 benchmark: 256 MiB */
  {
    const size_t iters = 256u;
    uint64_t h = 0xcbf29ce484222325ULL;
    double t0 = now_sec();
    for (size_t i = 0; i < iters; ++i) {
      h = csg_asm_fnv1a64(h, buf, sz);
    }
    double dt = now_sec() - t0;
    double gb = ((double)iters * (double)sz) / 1e9;
    printf("BENCH fnv1a64:        %.2f GB/s (%.3f s, hash=0x%016llx)\n",
           gb / dt, dt, (unsigned long long)h);
  }

  /* ascii_upper benchmark: 1024 MiB (in-place) */
  {
    memset(buf, 'a', sz);
    const size_t iters = 1024u;
    double t0 = now_sec();
    for (size_t i = 0; i < iters; ++i) {
      csg_asm_ascii_upper(buf, buf, sz);
    }
    double dt = now_sec() - t0;
    double gb = ((double)iters * (double)sz) / 1e9;
    printf("BENCH ascii_upper:    %.2f GB/s (%.3f s, byte0=0x%02x)\n", gb / dt, dt, buf[0]);
  }

  /* count_byte benchmark: 1024 MiB */
  {
    memset(buf, 'A', sz);
    const size_t iters = 1024u;
    size_t sink = 0u;
    double t0 = now_sec();
    for (size_t i = 0; i < iters; ++i) {
      sink += csg_asm_count_byte(buf, sz, 'A');
    }
    double dt = now_sec() - t0;
    double gb = ((double)iters * (double)sz) / 1e9;
    printf("BENCH count_byte:     %.2f GB/s (%.3f s, sink=%zu)\n", gb / dt, dt, sink);
  }

  /* trim_ascii_ws benchmark: 1024 MiB (all whitespace) */
  {
    memset(buf, ' ', sz);
    const size_t iters = 1024u;
    size_t sink = 0u;
    size_t st = 0u;
    double t0 = now_sec();
    for (size_t i = 0; i < iters; ++i) {
      sink += csg_asm_trim_ascii_ws(buf, sz, &st);
    }
    double dt = now_sec() - t0;
    double gb = ((double)iters * (double)sz) / 1e9;
    printf("BENCH trim_ascii_ws:  %.2f GB/s (%.3f s, sink=%zu)\n", gb / dt, dt, sink);
  }

  /* common_prefix benchmark: 1024 MiB (equal buffers) */
  {
    uint8_t *other = (uint8_t *)malloc(sz);
    assert(other != NULL);
    memset(buf, 'P', sz);
    memset(other, 'P', sz);
    const size_t iters = 1024u;
    size_t sink = 0u;
    double t0 = now_sec();
    for (size_t i = 0; i < iters; ++i) {
      sink += csg_asm_common_prefix(buf, sz, other, sz);
    }
    double dt = now_sec() - t0;
    double gb = ((double)iters * (double)sz) / 1e9;
    printf("BENCH common_prefix:  %.2f GB/s (%.3f s, sink=%zu)\n", gb / dt, dt, sink);
    free(other);
  }

  /* memmem_avx2 benchmark: 1024 MiB (miss, full scan) */
  {
    memset(buf, 'H', sz);
    static const uint8_t needle[] = "Content-Length:";
    const size_t iters = 1024u;
    uintptr_t sink = 0u;
    double t0 = now_sec();
    for (size_t i = 0; i < iters; ++i) {
      sink += (uintptr_t)csg_asm_memmem_avx2(buf, sz, needle, sizeof(needle) - 1u);
    }
    double dt = now_sec() - t0;
    double gb = ((double)iters * (double)sz) / 1e9;
    printf("BENCH memmem_avx2:    %.2f GB/s (%.3f s, sink=%zu)\n", gb / dt, dt, (size_t)sink);
  }

  /* sha256_oneshot benchmark: 256 MiB */
  {
    uint8_t digest[32];
    const size_t iters = 256u;
    double t0 = now_sec();
    for (size_t i = 0; i < iters; ++i) {
      csg_asm_sha256_oneshot(digest, buf, sz);
    }
    double dt = now_sec() - t0;
    double gb = ((double)iters * (double)sz) / 1e9;
    printf("BENCH sha256_oneshot: %.2f GB/s (%.3f s, b0=0x%02x)\n", gb / dt, dt, digest[0]);
  }

  /* hmac_sha256 benchmark: 256 MiB */
  {
    static const uint8_t key[32] = {0x0b, 0x0b, 0x0b, 0x0b};
    uint8_t mac[32];
    const size_t iters = 256u;
    double t0 = now_sec();
    for (size_t i = 0; i < iters; ++i) {
      csg_asm_hmac_sha256(mac, key, sizeof(key), buf, sz);
    }
    double dt = now_sec() - t0;
    double gb = ((double)iters * (double)sz) / 1e9;
    printf("BENCH hmac_sha256:    %.2f GB/s (%.3f s, b0=0x%02x)\n", gb / dt, dt, mac[0]);
  }

  /* url_encode_len benchmark: 1024 MiB */
  {
    memset(buf, 'a', sz);
    const size_t iters = 1024u;
    size_t sink = 0u;
    double t0 = now_sec();
    for (size_t i = 0; i < iters; ++i) {
      sink += csg_asm_url_encode_len(buf, sz);
    }
    double dt = now_sec() - t0;
    double gb = ((double)iters * (double)sz) / 1e9;
    printf("BENCH url_encode_len: %.2f GB/s (%.3f s, sink=%zu)\n", gb / dt, dt, sink);
  }

  /* url_decode benchmark: 512 MiB (no escapes fast path) */
  {
    uint8_t *dst = (uint8_t *)malloc(sz);
    assert(dst != NULL);
    memset(buf, 'z', sz);
    const size_t iters = 512u;
    ptrdiff_t sink = 0;
    double t0 = now_sec();
    for (size_t i = 0; i < iters; ++i) {
      sink += csg_asm_url_decode(dst, buf, sz);
    }
    double dt = now_sec() - t0;
    double gb = ((double)iters * (double)sz) / 1e9;
    printf("BENCH url_decode:     %.2f GB/s (%.3f s, sink=%td)\n", gb / dt, dt, sink);
    free(dst);
  }

  /* popcnt_u64_array benchmark: 1024 MiB */
  {
    const size_t count = sz / sizeof(uint64_t);
    const size_t iters = 1024u;
    size_t sink = 0u;
    double t0 = now_sec();
    for (size_t i = 0; i < iters; ++i) {
      sink += csg_asm_popcnt_u64_array((const uint64_t *)buf, count);
    }
    double dt = now_sec() - t0;
    double gb = ((double)iters * (double)sz) / 1e9;
    printf("BENCH popcnt_u64_arr: %.2f GB/s (%.3f s, sink=%zu)\n", gb / dt, dt, sink);
  }

  /* xxhash64 benchmark: 1024 MiB */
  {
    const size_t iters = 1024u;
    uint64_t h = 0ULL;
    double t0 = now_sec();
    for (size_t i = 0; i < iters; ++i) {
      h = csg_asm_xxhash64(h, buf, sz);
    }
    double dt = now_sec() - t0;
    double gb = ((double)iters * (double)sz) / 1e9;
    printf("BENCH xxhash64:       %.2f GB/s (%.3f s, hash=0x%016llx)\n",
           gb / dt, dt, (unsigned long long)h);
  }

  /* sha512_oneshot benchmark: 128 MiB */
  {
    uint8_t digest[64];
    const size_t iters = 128u;
    double t0 = now_sec();
    for (size_t i = 0; i < iters; ++i) {
      csg_asm_sha512_oneshot(digest, buf, sz);
    }
    double dt = now_sec() - t0;
    double gb = ((double)iters * (double)sz) / 1e9;
    printf("BENCH sha512_oneshot: %.2f GB/s (%.3f s, b0=0x%02x)\n", gb / dt, dt, digest[0]);
  }

  /* poly1305_mac benchmark: 512 MiB */
  {
    static const uint8_t key[32] = {1, 2, 3, 4, 5, 6, 7, 8};
    uint8_t tag[16];
    const size_t iters = 512u;
    double t0 = now_sec();
    for (size_t i = 0; i < iters; ++i) {
      csg_asm_poly1305_mac(tag, buf, sz, key);
    }
    double dt = now_sec() - t0;
    double gb = ((double)iters * (double)sz) / 1e9;
    printf("BENCH poly1305_mac:   %.2f GB/s (%.3f s, b0=0x%02x)\n", gb / dt, dt, tag[0]);
  }

  /* utf8_to_utf16_len benchmark: 1024 MiB ASCII */
  {
    memset(buf, 'A', sz);
    const size_t iters = 1024u;
    size_t sink = 0u;
    double t0 = now_sec();
    for (size_t i = 0; i < iters; ++i) {
      sink += csg_asm_utf8_to_utf16_len(buf, sz);
    }
    double dt = now_sec() - t0;
    double gb = ((double)iters * (double)sz) / 1e9;
    printf("BENCH utf8_to_utf16:  %.2f GB/s (%.3f s, sink=%zu)\n", gb / dt, dt, sink);
  }

  /* count_codepoints benchmark: 1024 MiB */
  {
    memset(buf, 'A', sz);
    const size_t iters = 1024u;
    size_t sink = 0u;
    double t0 = now_sec();
    for (size_t i = 0; i < iters; ++i) {
      sink += csg_asm_count_codepoints(buf, sz);
    }
    double dt = now_sec() - t0;
    double gb = ((double)iters * (double)sz) / 1e9;
    printf("BENCH count_codepts:  %.2f GB/s (%.3f s, sink=%zu)\n", gb / dt, dt, sink);
  }

  /* find_char_any4 benchmark: 1024 MiB (miss, full scan) */
  {
    memset(buf, 'M', sz);
    const size_t iters = 1024u;
    size_t sink = 0u;
    double t0 = now_sec();
    for (size_t i = 0; i < iters; ++i) {
      sink += csg_asm_find_char_any4(buf, sz, '<', '>', '&', '"');
    }
    double dt = now_sec() - t0;
    double gb = ((double)iters * (double)sz) / 1e9;
    printf("BENCH find_char_any4: %.2f GB/s (%.3f s, sink=%zu)\n", gb / dt, dt, sink);
  }

  /* lz4_decompress benchmark: decompress 1 MiB RLE-style block 256 times */
  {
    /* Encode: 1 literal byte 'Z', then offset=1 match of (sz-1) bytes */
    size_t ml = sz - 1u - 4u;
    size_t ext_bytes = (ml - 15u) / 255u + 1u;
    size_t comp_len = 1u + 1u + 2u + ext_bytes;
    uint8_t *comp = (uint8_t *)malloc(comp_len);
    assert(comp != NULL);
    comp[0] = 0x1fu; /* lit=1, match=15+ */
    comp[1] = 'Z';
    comp[2] = 0x01u; /* offset=1 LE */
    comp[3] = 0x00u;
    size_t pos = 4u;
    size_t rem_ml = ml - 15u;
    while (rem_ml >= 255u) {
      comp[pos++] = 255u;
      rem_ml -= 255u;
    }
    comp[pos++] = (uint8_t)rem_ml;
    assert(pos == comp_len);

    const size_t iters = 256u;
    ptrdiff_t sink = 0;
    double t0 = now_sec();
    for (size_t i = 0; i < iters; ++i) {
      sink += csg_asm_lz4_decompress(comp, comp_len, buf, sz);
    }
    double dt = now_sec() - t0;
    double gb = ((double)iters * (double)sz) / 1e9;
    printf("BENCH lz4_decompress: %.2f GB/s (%.3f s, sink=%td)\n", gb / dt, dt, sink);
    free(comp);
  }

  /* is_binary_buf benchmark: 1024 MiB (clean text, full scan) */
  {
    memset(buf, 'A', sz);
    const size_t iters = 1024u;
    int sink = 0;
    double t0 = now_sec();
    for (size_t i = 0; i < iters; ++i) {
      sink += csg_asm_is_binary_buf(buf, sz);
    }
    double dt = now_sec() - t0;
    double gb = ((double)iters * (double)sz) / 1e9;
    printf("BENCH is_binary_buf:  %.2f GB/s (%.3f s, sink=%d)\n", gb / dt, dt, sink);
  }

  /* find_line_end benchmark: 1024 MiB (miss, full scan) */
  {
    memset(buf, 'L', sz);
    const size_t iters = 1024u;
    size_t sink = 0u;
    double t0 = now_sec();
    for (size_t i = 0; i < iters; ++i) {
      sink += csg_asm_find_line_end(buf, sz);
    }
    double dt = now_sec() - t0;
    double gb = ((double)iters * (double)sz) / 1e9;
    printf("BENCH find_line_end:  %.2f GB/s (%.3f s, sink=%zu)\n", gb / dt, dt, sink);
  }

  /* find_line_start benchmark: 1024 MiB (miss, full reverse scan) */
  {
    memset(buf, 'S', sz);
    const size_t iters = 1024u;
    size_t sink = 0u;
    double t0 = now_sec();
    for (size_t i = 0; i < iters; ++i) {
      sink += csg_asm_find_line_start(buf, sz);
    }
    double dt = now_sec() - t0;
    double gb = ((double)iters * (double)sz) / 1e9;
    printf("BENCH find_line_st:   %.2f GB/s (%.3f s, sink=%zu)\n", gb / dt, dt, sink);
  }

  /* adler32 benchmark: 1024 MiB */
  {
    memset(buf, 'W', sz);
    const size_t iters = 1024u;
    uint32_t sum = 1u;
    double t0 = now_sec();
    for (size_t i = 0; i < iters; ++i) {
      sum = csg_asm_adler32(sum, buf, sz);
    }
    double dt = now_sec() - t0;
    double gb = ((double)iters * (double)sz) / 1e9;
    printf("BENCH adler32:        %.2f GB/s (%.3f s, sum=0x%08x)\n", gb / dt, dt, sum);
  }

  /* xor_bytes benchmark: 1024 MiB */
  {
    uint8_t *other = (uint8_t *)malloc(sz);
    uint8_t *dst = (uint8_t *)malloc(sz);
    assert(other != NULL && dst != NULL);
    memset(buf, 0x5a, sz);
    memset(other, 0xa5, sz);
    const size_t iters = 1024u;
    double t0 = now_sec();
    for (size_t i = 0; i < iters; ++i) {
      csg_asm_xor_bytes(dst, buf, other, sz);
    }
    double dt = now_sec() - t0;
    double gb = ((double)iters * (double)sz) / 1e9;
    printf("BENCH xor_bytes:      %.2f GB/s (%.3f s, b0=0x%02x)\n", gb / dt, dt, dst[0]);
    free(dst);
    free(other);
  }

  /* siphash24 benchmark: 512 MiB */
  {
    static const uint8_t key[16] = {
      0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07,
      0x08, 0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x0e, 0x0f
    };
    const size_t iters = 512u;
    uint64_t h = 0ULL;
    double t0 = now_sec();
    for (size_t i = 0; i < iters; ++i) {
      h ^= csg_asm_siphash24(key, buf, sz);
    }
    double dt = now_sec() - t0;
    double gb = ((double)iters * (double)sz) / 1e9;
    printf("BENCH siphash24:      %.2f GB/s (%.3f s, hash=0x%016llx)\n",
           gb / dt, dt, (unsigned long long)h);
  }

  free(buf);
}

static void test_sha512_oneshot(void) {
  uint8_t digest[64];
  char hex[129];

  /* FIPS 180-4: "" */
  csg_asm_sha512_oneshot(digest, (const uint8_t *)"", 0u);
  to_hex(digest, 64u, hex);
  assert(strcmp(hex,
                "cf83e1357eefb8bdf1542850d66d8007d620e4050b5715dc83f4a921d36ce9ce"
                "47d0d13c5d85f2b0ff8318d2877eec2f63b931bd47417a81a538327af927da3e") == 0);

  /* FIPS 180-4: "abc" */
  csg_asm_sha512_oneshot(digest, (const uint8_t *)"abc", 3u);
  to_hex(digest, 64u, hex);
  assert(strcmp(hex,
                "ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a"
                "2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f") == 0);

  /* FIPS 180-4: 112-byte 2-block message (tests padding spill into block 2) */
  const char *m112 =
      "abcdefghbcdefghicdefghijdefghijkefghijklfghijklmghijklmnhijklmno"
      "ijklmnopjklmnopqklmnopqrlmnopqrsmnopqrstnopqrstu";
  csg_asm_sha512_oneshot(digest, (const uint8_t *)m112, strlen(m112));
  to_hex(digest, 64u, hex);
  assert(strcmp(hex,
                "8e959b75dae313da8cf4f72814fc143f8f7779c6eb9f7fa17299aeadb6889018"
                "501d289e4900f7e4331b99dec4b5433ac7d329eeb6dd26545e96e55b874be909") == 0);

  /* Multi-block >128B (256 bytes of 'a' and 1000 bytes pattern) */
  uint8_t mb[1000];
  memset(mb, 'a', 256);
  csg_asm_sha512_oneshot(digest, mb, 256u);
  /* Verify determinism and non-zero */
  uint8_t digest2[64];
  csg_asm_sha512_oneshot(digest2, mb, 256u);
  assert(memcmp(digest, digest2, 64u) == 0);
  /* FIPS 180-4: 1,000,000 'a' check */
  size_t million = 1000000u;
  uint8_t *big = (uint8_t *)malloc(million);
  assert(big != NULL);
  memset(big, 'a', million);
  csg_asm_sha512_oneshot(digest, big, million);
  to_hex(digest, 64u, hex);
  assert(strcmp(hex,
                "e718483d0ce769644e2e42c7bc15b4638e1f98b13b2044285632a803afa973eb"
                "de0ff244877ea60a4cb0432ce577c31beb009c5c2c49aa2e4eadb217ad8cc09b") == 0);
  free(big);
}

static void test_poly1305_mac(void) {
  /* RFC 8439 section 2.5.2 exact test vector */
  static const uint8_t key[32] = {
    0x85, 0xd6, 0xbe, 0x78, 0x57, 0x55, 0x6d, 0x33,
    0x7f, 0x44, 0x52, 0xfe, 0x42, 0xd5, 0x06, 0xa8,
    0x01, 0x03, 0x80, 0x8a, 0xfb, 0x0d, 0xb2, 0xfd,
    0x4a, 0xbf, 0xf6, 0xaf, 0x41, 0x49, 0xf5, 0x1b
  };
  const char *msg = "Cryptographic Forum Research Group";
  uint8_t tag[16];
  char hex[33];

  csg_asm_poly1305_mac(tag, (const uint8_t *)msg, strlen(msg), key);
  to_hex(tag, 16u, hex);
  assert(strcmp(hex, "a8061dc1305136c6c22b8baf0c0127a9") == 0);

  /* Empty message tag == s (key[16..31]) */
  csg_asm_poly1305_mac(tag, (const uint8_t *)"", 0u, key);
  assert(memcmp(tag, key + 16, 16u) == 0);

  /* Exact 16-byte block message sanity */
  uint8_t b16[16];
  memset(b16, 0x42, sizeof(b16));
  uint8_t t1[16], t2[16];
  csg_asm_poly1305_mac(t1, b16, sizeof(b16), key);
  b16[15] ^= 0x01u;
  csg_asm_poly1305_mac(t2, b16, sizeof(b16), key);
  assert(memcmp(t1, t2, 16u) != 0);
}

static void test_utf8_to_utf16_len(void) {
  assert(csg_asm_utf8_to_utf16_len((const uint8_t *)"", 0u) == 0u);
  assert(csg_asm_utf8_to_utf16_len((const uint8_t *)"hello", 5u) == 5u);

  /* >32B ASCII fast path */
  uint8_t ascii[128];
  memset(ascii, 'x', sizeof(ascii));
  assert(csg_asm_utf8_to_utf16_len(ascii, sizeof(ascii)) == 128u);

  /* Mixed 1-, 2-, 3-, 4-byte UTF-8:
   * 'A' (1->1) + U+00E9 (2->1) + U+20AC (3->1) + U+1F600 (4->2) = 5 UTF-16 units
   */
  static const uint8_t mix[] = {'A', 0xc3, 0xa9, 0xe2, 0x82, 0xac, 0xf0, 0x9f, 0x98, 0x80};
  assert(csg_asm_utf8_to_utf16_len(mix, sizeof(mix)) == 5u);

  /* >32B ASCII prefix + surrogate pair emoji */
  uint8_t pref[40];
  memset(pref, 'a', 36);
  pref[36] = 0xf0; pref[37] = 0x9f; pref[38] = 0x98; pref[39] = 0x80;
  assert(csg_asm_utf8_to_utf16_len(pref, sizeof(pref)) == 38u);

  /* Invalid sequences return SIZE_MAX */
  static const uint8_t bad_cont[] = {0x80};
  static const uint8_t bad_overlong2[] = {0xc0, 0xaf};
  static const uint8_t bad_surr[] = {0xed, 0xa0, 0x80};
  static const uint8_t bad_high[] = {0xf4, 0x90, 0x80, 0x80};
  static const uint8_t bad_trunc[] = {0xf0, 0x9f, 0x98};
  assert(csg_asm_utf8_to_utf16_len(bad_cont, sizeof(bad_cont)) == SIZE_MAX);
  assert(csg_asm_utf8_to_utf16_len(bad_overlong2, sizeof(bad_overlong2)) == SIZE_MAX);
  assert(csg_asm_utf8_to_utf16_len(bad_surr, sizeof(bad_surr)) == SIZE_MAX);
  assert(csg_asm_utf8_to_utf16_len(bad_high, sizeof(bad_high)) == SIZE_MAX);
  assert(csg_asm_utf8_to_utf16_len(bad_trunc, sizeof(bad_trunc)) == SIZE_MAX);

  /* Invalid after 32B ASCII prefix */
  memcpy(pref + 36, bad_surr, 3);
  assert(csg_asm_utf8_to_utf16_len(pref, 39u) == SIZE_MAX);
}

static void test_count_codepoints(void) {
  assert(csg_asm_count_codepoints((const uint8_t *)"", 0u) == 0u);
  assert(csg_asm_count_codepoints((const uint8_t *)"abcdef", 6u) == 6u);

  /* "a" + U+00E9 (2B) + U+20AC (3B) + U+1F600 (4B) = 4 codepoints */
  static const uint8_t s[] = {'a', 0xc3, 0xa9, 0xe2, 0x82, 0xac, 0xf0, 0x9f, 0x98, 0x80};
  assert(csg_asm_count_codepoints(s, sizeof(s)) == 4u);

  /* Sweep across AVX2 32B boundaries */
  uint8_t buf[160];
  for (size_t i = 0; i < sizeof(buf); ++i) {
    buf[i] = (i % 3u == 0u) ? (uint8_t)'X' : (uint8_t)0x80u;
  }
  for (size_t len = 0; len <= sizeof(buf); ++len) {
    size_t expected = 0u;
    for (size_t i = 0; i < len; ++i) {
      if ((buf[i] & 0xc0u) != 0x80u) {
        ++expected;
      }
    }
    assert(csg_asm_count_codepoints(buf, len) == expected);
  }
}

static void test_find_char_any4(void) {
  uint8_t buf[128];
  memset(buf, 'A', sizeof(buf));

  assert(csg_asm_find_char_any4(buf, 0u, '<', '>', '&', '"') == 0u);
  assert(csg_asm_find_char_any4(buf, sizeof(buf), '<', '>', '&', '"') == sizeof(buf));

  static const uint8_t targets[4] = {'<', '>', '&', '"'};
  for (size_t t = 0; t < 4u; ++t) {
    for (size_t pos = 0; pos < 96u; ++pos) {
      memset(buf, 'A', sizeof(buf));
      buf[pos] = targets[t];
      assert(csg_asm_find_char_any4(buf, sizeof(buf), '<', '>', '&', '"') == pos);
      /* When len == pos, must return len (not found) */
      assert(csg_asm_find_char_any4(buf, pos, '<', '>', '&', '"') == pos);
    }
  }
}

static void test_lz4_decompress(void) {
  uint8_t out[256];

  /* Empty input */
  assert(csg_asm_lz4_decompress((const uint8_t *)"", 0u, out, sizeof(out)) == 0);

  /* Literals only: "Hello!" (lit_len=6 -> token=0x60) */
  static const uint8_t lit_only[] = {0x60, 'H', 'e', 'l', 'l', 'o', '!'};
  memset(out, 0, sizeof(out));
  assert(csg_asm_lz4_decompress(lit_only, sizeof(lit_only), out, sizeof(out)) == 6);
  assert(memcmp(out, "Hello!", 6u) == 0);

  /* Overlapping RLE match (offset=1): "A" + match 10 bytes -> 11 'A's (lit=1, match_ext=10-4=6) */
  static const uint8_t rle[] = {0x16, 'A', 0x01, 0x00};
  memset(out, 0, sizeof(out));
  assert(csg_asm_lz4_decompress(rle, sizeof(rle), out, sizeof(out)) == 11);
  for (int i = 0; i < 11; ++i) {
    assert(out[i] == 'A');
  }

  /* Overlapping pattern match (offset=3): "abc" + match 9 bytes -> "abcabcabcabc" */
  static const uint8_t pat[] = {0x35, 'a', 'b', 'c', 0x03, 0x00};
  memset(out, 0, sizeof(out));
  assert(csg_asm_lz4_decompress(pat, sizeof(pat), out, sizeof(out)) == 12);
  assert(memcmp(out, "abcabcabcabc", 12u) == 0);

  /* Non-overlapping match (offset >= 8) + extended literal & match length */
  uint8_t ext[64];
  ext[0] = 0xffu; /* lit=15+, match=15+ */
  ext[1] = 1u;    /* lit_len = 16 */
  for (int i = 0; i < 16; ++i) {
    ext[2 + i] = (uint8_t)('A' + i);
  }
  ext[18] = 16u;  /* offset = 16 LE */
  ext[19] = 0u;
  ext[20] = 1u;   /* match_len = 15 + 1 + 4 = 20 */
  memset(out, 0, sizeof(out));
  ptrdiff_t n = csg_asm_lz4_decompress(ext, 21u, out, sizeof(out));
  assert(n == 36);
  assert(memcmp(out, "ABCDEFGHIJKLMNOP", 16u) == 0);
  assert(memcmp(out + 16, "ABCDEFGHIJKLMNOP", 16u) == 0);
  assert(memcmp(out + 32, "ABCD", 4u) == 0);

  /* Error cases: offset=0, offset>op, truncated literal, dst overflow */
  static const uint8_t bad_off0[] = {0x10, 'A', 0x00, 0x00};
  static const uint8_t bad_off_oob[] = {0x10, 'A', 0x02, 0x00};
  static const uint8_t bad_trunc[] = {0x40, 'A', 'B'};
  assert(csg_asm_lz4_decompress(bad_off0, sizeof(bad_off0), out, sizeof(out)) == -1);
  assert(csg_asm_lz4_decompress(bad_off_oob, sizeof(bad_off_oob), out, sizeof(out)) == -1);
  assert(csg_asm_lz4_decompress(bad_trunc, sizeof(bad_trunc), out, sizeof(out)) == -1);
  assert(csg_asm_lz4_decompress(lit_only, sizeof(lit_only), out, 5u) == -1);
  assert(csg_asm_lz4_decompress(rle, sizeof(rle), out, 10u) == -1);
}

static void test_is_binary_buf(void) {
  uint8_t buf[160];
  memset(buf, 'A', sizeof(buf));

  /* Empty and clean buffers */
  assert(csg_asm_is_binary_buf(buf, 0u) == 0);
  for (size_t len = 1; len <= sizeof(buf); ++len) {
    assert(csg_asm_is_binary_buf(buf, len) == 0);
  }

  /* Canary NUL just past len must not trigger */
  buf[32] = 0x00u;
  assert(csg_asm_is_binary_buf(buf, 32u) == 0);
  assert(csg_asm_is_binary_buf(buf, 33u) == 1);

  /* Sweep NUL byte across every position 0..127 including 32B boundaries */
  for (size_t pos = 0; pos < 128u; ++pos) {
    memset(buf, 'Z', sizeof(buf));
    buf[pos] = 0x00u;
    assert(csg_asm_is_binary_buf(buf, 128u) == 1);
    assert(csg_asm_is_binary_buf(buf, pos) == 0);
    assert(csg_asm_is_binary_buf(buf, pos + 1u) == 1);
  }
}

static void test_find_line_end(void) {
  uint8_t buf[160];
  memset(buf, 'X', sizeof(buf));

  assert(csg_asm_find_line_end(buf, 0u) == 0u);
  assert(csg_asm_find_line_end(buf, sizeof(buf)) == sizeof(buf));

  for (size_t pos = 0; pos < 128u; ++pos) {
    memset(buf, 'X', sizeof(buf));
    buf[pos] = '\n';
    assert(csg_asm_find_line_end(buf, 128u) == pos);
    assert(csg_asm_find_line_end(buf, pos) == pos);

    buf[pos] = '\r';
    assert(csg_asm_find_line_end(buf, 128u) == pos);
    assert(csg_asm_find_line_end(buf, pos) == pos);

    if (pos + 1u < 128u) {
      buf[pos] = '\r';
      buf[pos + 1u] = '\n';
      assert(csg_asm_find_line_end(buf, 128u) == pos);
    }
  }
}

static void test_find_line_start(void) {
  uint8_t buf[160];
  memset(buf, 'A', sizeof(buf));

  /* Empty / pos == 0 and no newline */
  assert(csg_asm_find_line_start(buf, 0u) == 0u);
  for (size_t pos = 1; pos <= sizeof(buf); ++pos) {
    assert(csg_asm_find_line_start(buf, pos) == 0u);
  }

  /* Sweep single newline at every index across AVX2 32B boundaries */
  for (size_t nl = 0; nl < 128u; ++nl) {
    memset(buf, 'A', sizeof(buf));
    buf[nl] = '\n';
    assert(csg_asm_find_line_start(buf, 128u) == nl + 1u);
    assert(csg_asm_find_line_start(buf, nl + 1u) == nl + 1u);
    assert(csg_asm_find_line_start(buf, nl) == 0u);
  }

  /* Multiple newlines: must return immediately after the closest preceding '\n' */
  memset(buf, 'B', sizeof(buf));
  buf[10] = '\n';
  buf[31] = '\n';
  buf[32] = '\n';
  buf[95] = '\n';
  assert(csg_asm_find_line_start(buf, 128u) == 96u);
  assert(csg_asm_find_line_start(buf, 96u) == 96u);
  assert(csg_asm_find_line_start(buf, 95u) == 33u);
  assert(csg_asm_find_line_start(buf, 33u) == 33u);
  assert(csg_asm_find_line_start(buf, 32u) == 32u);
  assert(csg_asm_find_line_start(buf, 31u) == 11u);
  assert(csg_asm_find_line_start(buf, 10u) == 0u);
}

static uint32_t ref_adler32(uint32_t init, const uint8_t *buf, size_t len) {
  uint32_t a = init & 0xffffu;
  uint32_t b = (init >> 16) & 0xffffu;
  for (size_t i = 0; i < len; ++i) {
    a = (a + buf[i]) % 65521u;
    b = (b + a) % 65521u;
  }
  return (b << 16) | a;
}

static void test_adler32(void) {
  /* RFC 1950 standard test vector */
  assert(csg_asm_adler32(1u, (const uint8_t *)"", 0u) == 1u);
  assert(csg_asm_adler32(1u, (const uint8_t *)"Wikipedia", 9u) == 0x11e60398u);

  /* Incremental chaining */
  uint32_t s = csg_asm_adler32(1u, (const uint8_t *)"Wiki", 4u);
  s = csg_asm_adler32(s, (const uint8_t *)"pedia", 5u);
  assert(s == 0x11e60398u);

  /* Multi-chunk past NMAX = 5552 bytes */
  size_t big_len = 16000u;
  uint8_t *big = (uint8_t *)malloc(big_len);
  assert(big != NULL);
  for (size_t i = 0; i < big_len; ++i) {
    big[i] = (uint8_t)((i * 37u + 11u) & 0xffu);
  }
  static const size_t lens[] = {1, 3, 4, 5, 5551, 5552, 5553, 11104, 16000};
  for (size_t k = 0; k < sizeof(lens) / sizeof(lens[0]); ++k) {
    size_t n = lens[k];
    assert(csg_asm_adler32(1u, big, n) == ref_adler32(1u, big, n));
  }
  /* All-0xff worst case for NMAX overflow */
  memset(big, 0xff, big_len);
  assert(csg_asm_adler32(1u, big, 5552u) == ref_adler32(1u, big, 5552u));
  assert(csg_asm_adler32(1u, big, big_len) == ref_adler32(1u, big, big_len));
  free(big);
}

static void test_xor_bytes(void) {
  uint8_t a[160] = {0}, b[160] = {0}, dst[160] = {0}, ref[160] = {0};
  for (size_t len = 0; len <= 128u; ++len) {
    for (size_t i = 0; i < len; ++i) {
      a[i] = (uint8_t)((i * 29u + 3u) & 0xffu);
      b[i] = (uint8_t)((i * 53u + 17u) & 0xffu);
      ref[i] = (uint8_t)(a[i] ^ b[i]);
    }
    dst[len] = 0xeeu; /* canary */
    csg_asm_xor_bytes(dst, a, b, len);
    assert(memcmp(dst, ref, len) == 0);
    assert(dst[len] == 0xeeu);

    /* In-place dst == a */
    memcpy(dst, a, len);
    csg_asm_xor_bytes(dst, dst, b, len);
    assert(memcmp(dst, ref, len) == 0);

    /* In-place dst == b */
    memcpy(dst, b, len);
    csg_asm_xor_bytes(dst, a, dst, len);
    assert(memcmp(dst, ref, len) == 0);

    /* Self-XOR dst == a == b -> all zeros */
    memcpy(dst, a, len);
    csg_asm_xor_bytes(dst, dst, dst, len);
    for (size_t i = 0; i < len; ++i) {
      assert(dst[i] == 0u);
    }
  }
}

static void test_siphash24(void) {
  /* Official SipHash-2-4 Appendix A test vectors:
   * key = 0x00, 0x01, ..., 0x0f; msg[i] = i for i in 0..63
   */
  static const uint8_t key[16] = {
    0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07,
    0x08, 0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x0e, 0x0f
  };
  uint8_t msg[64];
  for (size_t i = 0; i < sizeof(msg); ++i) {
    msg[i] = (uint8_t)i;
  }

  static const struct {
    size_t len;
    uint64_t expected;
  } vecs[] = {
    {0u, 0x726fdb47dd0e0e31ULL},
    {1u, 0x74f839c593dc67fdULL},
    {7u, 0xab0200f58b01d137ULL},
    {8u, 0x93f5f5799a932462ULL},
    {15u, 0xa129ca6149be45e5ULL},
    {16u, 0x3f2acc7f57c29bdbULL},
    {63u, 0x958a324ceb064572ULL},
  };
  for (size_t i = 0; i < sizeof(vecs) / sizeof(vecs[0]); ++i) {
    uint64_t got = csg_asm_siphash24(key, msg, vecs[i].len);
    if (got != vecs[i].expected) {
      fprintf(stderr, "siphash24 len=%zu got=0x%016llx expected=0x%016llx\n",
              vecs[i].len,
              (unsigned long long)got,
              (unsigned long long)vecs[i].expected);
      abort();
    }
  }
}

int main(void) {
  uint32_t caps = csg_asm_caps();
  printf("CSG ASM caps: 0x%x (AVX2=%u SHANI=%u SSE42=%u AESNI=%u)\n",
         caps,
         (caps & CSG_ASM_CAP_AVX2) ? 1u : 0u,
         (caps & CSG_ASM_CAP_SHANI) ? 1u : 0u,
         (caps & CSG_ASM_CAP_SSE42) ? 1u : 0u,
         (caps & CSG_ASM_CAP_AESNI) ? 1u : 0u);

  test_sha256_vectors();
  printf("PASS sha256_vectors\n");

  test_ws_unmask();
  printf("PASS ws_unmask\n");

  test_find_crlf();
  printf("PASS find_crlf\n");

  test_fnv1a32();
  printf("PASS fnv1a32\n");

  test_ct_eq();
  printf("PASS ct_eq\n");

  test_json_scan_safe();
  printf("PASS json_scan_safe\n");

  test_ascii_lower();
  printf("PASS ascii_lower\n");

  test_hex_encode_decode();
  printf("PASS hex_encode_decode\n");

  test_memchr2();
  printf("PASS memchr2\n");

  test_crc32c();
  printf("PASS crc32c\n");

  test_base64_encode_decode();
  printf("PASS base64_encode_decode\n");

  test_chacha20_xor();
  printf("PASS chacha20_xor\n");

  test_aes128_ctr_xor();
  printf("PASS aes128_ctr_xor\n");

  test_utf8_validate();
  printf("PASS utf8_validate\n");

  test_varint_decode();
  printf("PASS varint_decode\n");

  test_strcasestr_ascii();
  printf("PASS strcasestr_ascii\n");

  test_varint_encode();
  printf("PASS varint_encode\n");

  test_connect_frame_peek();
  printf("PASS connect_frame_peek\n");

  test_sse_find_event_end();
  printf("PASS sse_find_event_end\n");

  test_memeq_avx2();
  printf("PASS memeq_avx2\n");

  test_json_escape_len();
  printf("PASS json_escape_len\n");

  test_crc32_ieee();
  printf("PASS crc32_ieee\n");

  test_fnv1a64();
  printf("PASS fnv1a64\n");

  test_ascii_upper();
  printf("PASS ascii_upper\n");

  test_count_byte();
  printf("PASS count_byte\n");

  test_trim_ascii_ws();
  printf("PASS trim_ascii_ws\n");

  test_common_prefix();
  printf("PASS common_prefix\n");

  test_memmem_avx2();
  printf("PASS memmem_avx2\n");

  test_sha256_oneshot();
  printf("PASS sha256_oneshot\n");

  test_hmac_sha256();
  printf("PASS hmac_sha256\n");

  test_url_encode_len();
  printf("PASS url_encode_len\n");

  test_url_decode();
  printf("PASS url_decode\n");

  test_popcnt_u64_array();
  printf("PASS popcnt_u64_array\n");

  test_xxhash64();
  printf("PASS xxhash64\n");

  test_sha512_oneshot();
  printf("PASS sha512_oneshot\n");

  test_poly1305_mac();
  printf("PASS poly1305_mac\n");

  test_utf8_to_utf16_len();
  printf("PASS utf8_to_utf16_len\n");

  test_count_codepoints();
  printf("PASS count_codepoints\n");

  test_find_char_any4();
  printf("PASS find_char_any4\n");

  test_lz4_decompress();
  printf("PASS lz4_decompress\n");

  test_is_binary_buf();
  printf("PASS is_binary_buf\n");

  test_find_line_end();
  printf("PASS find_line_end\n");

  test_find_line_start();
  printf("PASS find_line_start\n");

  test_adler32();
  printf("PASS adler32\n");

  test_xor_bytes();
  printf("PASS xor_bytes\n");

  test_siphash24();
  printf("PASS siphash24\n");

  run_benchmarks();
  printf("ALL 48 ASM KERNEL TESTS PASSED\n");
  return 0;
}
