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

  free(buf);
}

int main(void) {
  uint32_t caps = csg_asm_caps();
  printf("CSG ASM caps: 0x%x (AVX2=%u SHANI=%u SSE42=%u)\n",
         caps,
         (caps & CSG_ASM_CAP_AVX2) ? 1u : 0u,
         (caps & CSG_ASM_CAP_SHANI) ? 1u : 0u,
         (caps & CSG_ASM_CAP_SSE42) ? 1u : 0u);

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

  run_benchmarks();
  printf("ALL ASM KERNEL TESTS PASSED\n");
  return 0;
}
