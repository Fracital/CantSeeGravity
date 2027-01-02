/*
 * Unit tests and throughput benchmark for K2B1 blob compression (csg_knwp2_blob).
 */

#define _POSIX_C_SOURCE 200809L

#include "csg_knwp2.h"
#include "csg_knwp2_blob.h"

#include <assert.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

static double now_sec(void) {
    struct timespec ts;
    clock_gettime(CLOCK_MONOTONIC, &ts);
    return (double)ts.tv_sec + (double)ts.tv_nsec * 1e-9;
}

static uint32_t xorshift32(uint32_t *state) {
    uint32_t x = *state;
    x ^= x << 13;
    x ^= x >> 17;
    x ^= x << 5;
    *state = x;
    return x;
}

static const char *mode_name(uint8_t m) {
    switch (m) {
    case CSG_KNWP2_BLOB_MODE_RAW:   return "RAW";
    case CSG_KNWP2_BLOB_MODE_TANS1: return "TANS1";
    case CSG_KNWP2_BLOB_MODE_TANS2: return "TANS2";
    default:                        return "UNKNOWN";
    }
}

static void verify_roundtrip(const char *label, const uint8_t *raw, size_t raw_len, int expect_compress, int expect_raw) {
    size_t enc_cap = csg_knwp2_blob_max_encoded(raw_len);
    uint8_t *enc = (uint8_t *)malloc(enc_cap ? enc_cap : 1u);
    uint8_t *dec = (uint8_t *)malloc(raw_len ? raw_len : 1u);
    assert(enc && dec);

    size_t enc_len = 0;
    double t0 = now_sec();
    int rc = csg_knwp2_blob_compress(raw, raw_len, enc, enc_cap, &enc_len);
    double t1 = now_sec();
    assert(rc == KNWP2_OK);
    assert(csg_knwp2_blob_is_compressed(enc, enc_len));

    size_t peek = 0;
    assert(csg_knwp2_blob_peek_raw_len(enc, enc_len, &peek) == KNWP2_OK);
    assert(peek == raw_len);

    uint8_t mode = enc[4];
    if (expect_compress) {
        assert(enc_len < raw_len);
        assert(mode == CSG_KNWP2_BLOB_MODE_TANS1 || mode == CSG_KNWP2_BLOB_MODE_TANS2);
    }
    if (expect_raw) {
        assert(mode == CSG_KNWP2_BLOB_MODE_RAW);
        assert(enc_len == raw_len + CSG_KNWP2_BLOB_HDR_SIZE);
    }

    size_t dec_len = 0;
    double t2 = now_sec();
    rc = csg_knwp2_blob_decompress(enc, enc_len, dec, raw_len, &dec_len);
    double t3 = now_sec();
    assert(rc == KNWP2_OK);
    assert(dec_len == raw_len);
    if (raw_len > 0u) {
        assert(memcmp(dec, raw, raw_len) == 0);
    }

    double enc_mbps = (t1 > t0 && raw_len > 0u) ? ((double)raw_len / (1024.0 * 1024.0)) / (t1 - t0) : 0.0;
    double dec_mbps = (t3 > t2 && raw_len > 0u) ? ((double)raw_len / (1024.0 * 1024.0)) / (t3 - t2) : 0.0;
    double ratio = (raw_len > 0u) ? (double)enc_len / (double)raw_len : 1.0;
    printf("[blob] %-20s mode=%-5s raw=%6zu enc=%6zu ratio=%.3f enc=%.1f MB/s dec=%.1f MB/s\n",
           label, mode_name(mode), raw_len, enc_len, ratio, enc_mbps, dec_mbps);

    free(enc);
    free(dec);
}

static size_t fill_json(uint8_t *buf, size_t len) {
    static const char *tmpl =
        "{\"type\":\"message\",\"role\":\"assistant\",\"model\":\"gemini-2.5\","
        "\"status\":\"completed\",\"content\":\"Building the K2B1 tANS blob codec "
        "with automatic RAW fallback and IEEE CRC-32 verification.\"}\n";
    size_t tlen = strlen(tmpl);
    size_t pos = 0;
    while (pos < len) {
        size_t chunk = len - pos;
        if (chunk > tlen) chunk = tlen;
        memcpy(buf + pos, tmpl, chunk);
        pos += chunk;
    }
    return len;
}

static size_t fill_mixed_chat(uint8_t *buf, size_t len) {
    static const uint8_t proto_hdr[] = { 0x0A, 0x42, 0x08, 0x01, 0x12, 0x3E };
    size_t pos = 0;
    uint32_t step = 0;
    while (pos < len) {
        char line[256];
        int n = snprintf(
            line, sizeof(line),
            "{\"step\":%u,\"kind\":\"tool_call\",\"name\":\"read_file\","
            "\"args\":{\"Path\":\"/home/dev/src/CantSeeGravity/src/net/csg_knwp2.c\","
            "\"StartLine\":%u,\"EndLine\":%u},\"status\":\"ok\"}\n",
            step, (step * 40u) % 2000u, ((step * 40u) % 2000u) + 80u
        );
        step++;
        if (pos + sizeof(proto_hdr) < len) {
            memcpy(buf + pos, proto_hdr, sizeof(proto_hdr));
            pos += sizeof(proto_hdr);
        }
        size_t copy_n = (size_t)n;
        if (pos + copy_n > len) copy_n = len - pos;
        memcpy(buf + pos, line, copy_n);
        pos += copy_n;
    }
    return len;
}

static void test_error_cases(void) {
    uint8_t json[4096];
    fill_json(json, sizeof(json));

    uint8_t enc[4096 + CSG_KNWP2_BLOB_HDR_SIZE];
    size_t enc_len = 0;
    assert(csg_knwp2_blob_compress(json, sizeof(json), enc, sizeof(enc), &enc_len) == KNWP2_OK);
    assert(enc[4] == CSG_KNWP2_BLOB_MODE_TANS1 || enc[4] == CSG_KNWP2_BLOB_MODE_TANS2);

    uint8_t out[4096];
    size_t out_len = 0;

    /* Bad magic */
    uint8_t bad[4096 + CSG_KNWP2_BLOB_HDR_SIZE];
    memcpy(bad, enc, enc_len);
    bad[0] = 'X';
    assert(!csg_knwp2_blob_is_compressed(bad, enc_len));
    assert(csg_knwp2_blob_decompress(bad, enc_len, out, sizeof(out), &out_len) == KNWP2_ERR_CORRUPT);

    /* Truncated header */
    assert(!csg_knwp2_blob_is_compressed(enc, 10u));
    assert(csg_knwp2_blob_decompress(enc, 10u, out, sizeof(out), &out_len) == KNWP2_ERR_TRUNCATED);

    /* Truncated payload */
    assert(csg_knwp2_blob_decompress(enc, enc_len - 4u, out, sizeof(out), &out_len) == KNWP2_ERR_TRUNCATED);

    /* Wrong out_cap */
    assert(csg_knwp2_blob_decompress(enc, enc_len, out, sizeof(json) - 1u, &out_len) == KNWP2_ERR_NO_SPACE);

    /* Corrupted CRC-32 */
    memcpy(bad, enc, enc_len);
    bad[16] ^= 0x5Au;
    assert(csg_knwp2_blob_decompress(bad, enc_len, out, sizeof(out), &out_len) == KNWP2_ERR_CORRUPT);

    /* Invalid table sum: tamper first frequency entry byte (offset 20 + 2(count) + 1(sym)) */
    memcpy(bad, enc, enc_len);
    bad[CSG_KNWP2_BLOB_HDR_SIZE + 3u] ^= 0x01u;
    assert(csg_knwp2_blob_decompress(bad, enc_len, out, sizeof(out), &out_len) == KNWP2_ERR_CORRUPT);

    printf("[blob] error-case checks passed\n");
}

int main(void) {
    /* 1. Empty */
    verify_roundtrip("empty", NULL, 0u, 0, 1);

    /* 2. 1 byte */
    uint8_t one = 0x42u;
    verify_roundtrip("1B", &one, 1u, 0, 1);

    /* 3. 16 bytes */
    uint8_t b16[16];
    for (size_t i = 0; i < sizeof(b16); ++i) b16[i] = (uint8_t)('A' + i);
    verify_roundtrip("16B", b16, sizeof(b16), 0, 1);

    /* 4. 4 KiB repetitive JSON */
    uint8_t json4k[4096];
    fill_json(json4k, sizeof(json4k));
    verify_roundtrip("4KiB-json", json4k, sizeof(json4k), 1, 0);

    /* 5. 64 KiB mixed chat transcript / protobuf */
    uint8_t *chat64k = (uint8_t *)malloc(65536u);
    assert(chat64k);
    fill_mixed_chat(chat64k, 65536u);
    verify_roundtrip("64KiB-chat-proto", chat64k, 65536u, 1, 0);
    free(chat64k);

    /* 6. 16 KiB pseudo-random (must fall back to RAW) */
    uint8_t *rnd16k = (uint8_t *)malloc(16384u);
    assert(rnd16k);
    uint32_t rng = 0xDEADBEEFu;
    for (size_t i = 0; i < 16384u; ++i) rnd16k[i] = (uint8_t)(xorshift32(&rng) & 0xFFu);
    verify_roundtrip("16KiB-random", rnd16k, 16384u, 0, 1);
    free(rnd16k);

    /* 7. Error cases */
    test_error_cases();

    printf("[blob] ALL TESTS PASSED\n");
    return 0;
}
