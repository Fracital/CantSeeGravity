/*
 * K2B1 blob compression implementation reusing KNWP2 10-bit 4-way tANS.
 * Pure ISO C11, zero new external libraries.
 */

#include "csg_knwp2_blob.h"
#include "csg_knwp2.h"

#include <stdlib.h>
#include <string.h>

#define K2B_STACK_SCRATCH_MAX 16384u
#define K2B_MAX_TABLE_BYTES   (2u + 256u * 3u)

static inline void k2b_put_u16_le(uint8_t *p, uint16_t v) {
    p[0] = (uint8_t)(v & 0xFFu);
    p[1] = (uint8_t)((v >> 8) & 0xFFu);
}

static inline uint16_t k2b_get_u16_le(const uint8_t *p) {
    return (uint16_t)((uint16_t)p[0] | ((uint16_t)p[1] << 8));
}

static inline void k2b_put_u32_le(uint8_t *p, uint32_t v) {
    p[0] = (uint8_t)(v & 0xFFu);
    p[1] = (uint8_t)((v >> 8) & 0xFFu);
    p[2] = (uint8_t)((v >> 16) & 0xFFu);
    p[3] = (uint8_t)((v >> 24) & 0xFFu);
}

static inline uint32_t k2b_get_u32_le(const uint8_t *p) {
    return (uint32_t)p[0]
         | ((uint32_t)p[1] << 8)
         | ((uint32_t)p[2] << 16)
         | ((uint32_t)p[3] << 24);
}

/* Standard IEEE 802.3 CRC-32 (reflected polynomial 0xEDB88320). */
static uint32_t k2b_crc32_ieee(const uint8_t *data, size_t len) {
    uint32_t crc = 0xFFFFFFFFu;
    for (size_t i = 0; i < len; ++i) {
        crc ^= (uint32_t)data[i];
        for (int b = 0; b < 8; ++b) {
            uint32_t mask = -(crc & 1u);
            crc = (crc >> 1) ^ (0xEDB88320u & mask);
        }
    }
    return ~crc;
}

static void k2b_write_header(
    uint8_t *out,
    uint8_t mode,
    uint8_t split_thresh,
    uint16_t flags,
    uint32_t raw_len,
    uint32_t comp_len,
    uint32_t crc32
) {
    out[0] = (uint8_t)CSG_KNWP2_BLOB_MAGIC0;
    out[1] = (uint8_t)CSG_KNWP2_BLOB_MAGIC1;
    out[2] = (uint8_t)CSG_KNWP2_BLOB_MAGIC2;
    out[3] = (uint8_t)CSG_KNWP2_BLOB_MAGIC3;
    out[4] = mode;
    out[5] = split_thresh;
    k2b_put_u16_le(out + 6u, flags);
    k2b_put_u32_le(out + 8u, raw_len);
    k2b_put_u32_le(out + 12u, comp_len);
    k2b_put_u32_le(out + 16u, crc32);
}

/* Normalize 256 raw byte counts to sum == KNWP2_TANS_TABLE_SIZE (1024).
 * Every symbol with counts[s] > 0 is guaranteed freq >= 1. */
static void k2b_normalize_freqs(const uint64_t counts[256], uint16_t freqs[256]) {
    memset(freqs, 0, 256u * sizeof(uint16_t));
    uint64_t total_count = 0;
    uint32_t distinct = 0;
    for (uint32_t s = 0; s < 256u; ++s) {
        if (counts[s] > 0) {
            total_count += counts[s];
            distinct++;
        }
    }
    if (distinct == 0u || total_count == 0u) {
        freqs[0] = (uint16_t)KNWP2_TANS_TABLE_SIZE;
        return;
    }

    uint64_t rem_slots = (uint64_t)(KNWP2_TANS_TABLE_SIZE - distinct);
    uint32_t sum = 0;
    uint64_t frac[256];
    memset(frac, 0, sizeof(frac));
    for (uint32_t s = 0; s < 256u; ++s) {
        if (counts[s] > 0) {
            uint64_t num = counts[s] * rem_slots;
            uint64_t add = num / total_count;
            frac[s] = num % total_count;
            freqs[s] = (uint16_t)(1u + add);
            sum += (uint32_t)freqs[s];
        }
    }

    while (sum < KNWP2_TANS_TABLE_SIZE) {
        uint32_t best = 0;
        int found = 0;
        for (uint32_t s = 0; s < 256u; ++s) {
            if (counts[s] > 0) {
                if (!found || frac[s] > frac[best] ||
                    (frac[s] == frac[best] && counts[s] > counts[best])) {
                    best = s;
                    found = 1;
                }
            }
        }
        if (!found) break;
        freqs[best]++;
        frac[best] = 0;
        sum++;
    }

    while (sum > KNWP2_TANS_TABLE_SIZE) {
        uint32_t best = 0;
        for (uint32_t s = 1; s < 256u; ++s) {
            if (freqs[s] > freqs[best]) best = s;
        }
        if (freqs[best] <= 1u) break;
        freqs[best]--;
        sum--;
    }
}

/* Compact sparse table encoding:
 *   [count: u16_le] (1..256)
 *   count entries of: [sym: u8][freq: 7/15-bit varint] (freq in 1..1024)
 */
static size_t k2b_write_table(const uint16_t freqs[256], uint8_t *out, size_t out_cap) {
    uint16_t count = 0;
    for (uint32_t s = 0; s < 256u; ++s) {
        if (freqs[s] > 0u) count++;
    }
    if (out_cap < 2u) return 0u;
    k2b_put_u16_le(out, count);
    size_t pos = 2u;
    for (uint32_t s = 0; s < 256u; ++s) {
        uint16_t f = freqs[s];
        if (f == 0u) continue;
        size_t need = (f < 0x80u) ? 2u : 3u;
        if (pos + need > out_cap) return 0u;
        out[pos++] = (uint8_t)s;
        if (f < 0x80u) {
            out[pos++] = (uint8_t)f;
        } else {
            out[pos++] = (uint8_t)((f & 0x7Fu) | 0x80u);
            out[pos++] = (uint8_t)(f >> 7);
        }
    }
    return pos;
}

static int k2b_read_table(const uint8_t *in, size_t in_len, size_t *io_pos, uint16_t freqs[256]) {
    size_t pos = *io_pos;
    if (pos + 2u > in_len) return KNWP2_ERR_TRUNCATED;
    uint16_t count = k2b_get_u16_le(in + pos);
    pos += 2u;
    if (count == 0u || count > 256u) return KNWP2_ERR_CORRUPT;

    memset(freqs, 0, 256u * sizeof(uint16_t));
    uint32_t sum = 0;
    int prev_sym = -1;
    for (uint16_t i = 0; i < count; ++i) {
        if (pos + 2u > in_len) return KNWP2_ERR_TRUNCATED;
        uint8_t sym = in[pos++];
        if ((int)sym <= prev_sym) return KNWP2_ERR_CORRUPT;
        prev_sym = (int)sym;

        uint8_t b0 = in[pos++];
        uint16_t f = 0;
        if ((b0 & 0x80u) == 0u) {
            f = (uint16_t)b0;
        } else {
            if (pos >= in_len) return KNWP2_ERR_TRUNCATED;
            uint8_t b1 = in[pos++];
            f = (uint16_t)((uint16_t)(b0 & 0x7Fu) | ((uint16_t)b1 << 7));
        }
        if (f == 0u || f > KNWP2_TANS_TABLE_SIZE) return KNWP2_ERR_CORRUPT;
        freqs[sym] = f;
        sum += (uint32_t)f;
        if (sum > KNWP2_TANS_TABLE_SIZE) return KNWP2_ERR_CORRUPT;
    }
    if (sum != KNWP2_TANS_TABLE_SIZE) return KNWP2_ERR_CORRUPT;
    *io_pos = pos;
    return KNWP2_OK;
}

bool csg_knwp2_blob_is_compressed(const uint8_t *buf, size_t len) {
    return (buf != NULL &&
            len >= CSG_KNWP2_BLOB_HDR_SIZE &&
            buf[0] == (uint8_t)CSG_KNWP2_BLOB_MAGIC0 &&
            buf[1] == (uint8_t)CSG_KNWP2_BLOB_MAGIC1 &&
            buf[2] == (uint8_t)CSG_KNWP2_BLOB_MAGIC2 &&
            buf[3] == (uint8_t)CSG_KNWP2_BLOB_MAGIC3);
}

size_t csg_knwp2_blob_max_encoded(size_t raw_len) {
    return CSG_KNWP2_BLOB_HDR_SIZE + raw_len;
}

int csg_knwp2_blob_peek_raw_len(const uint8_t *buf, size_t len, size_t *out_raw_len) {
    if (!buf || !out_raw_len) return KNWP2_ERR_BAD_ARG;
    if (len < CSG_KNWP2_BLOB_HDR_SIZE) return KNWP2_ERR_TRUNCATED;
    if (!csg_knwp2_blob_is_compressed(buf, len)) return KNWP2_ERR_CORRUPT;
    *out_raw_len = (size_t)k2b_get_u32_le(buf + 8u);
    return KNWP2_OK;
}

int csg_knwp2_blob_compress(
    const uint8_t *in,
    size_t in_len,
    uint8_t *out,
    size_t out_cap,
    size_t *out_len
) {
    if (!out || !out_len || (!in && in_len > 0u)) return KNWP2_ERR_BAD_ARG;
    if (in_len > 0xFFFFFFFFu) return KNWP2_ERR_TOO_MANY;

    uint32_t crc = (in_len > 0u) ? k2b_crc32_ieee(in, in_len) : 0u;
    size_t raw_total = CSG_KNWP2_BLOB_HDR_SIZE + in_len;

    if (in_len < 32u) {
        if (out_cap < raw_total) return KNWP2_ERR_NO_SPACE;
        k2b_write_header(out, (uint8_t)CSG_KNWP2_BLOB_MODE_RAW, 0u, 0u, (uint32_t)in_len, (uint32_t)in_len, crc);
        if (in_len > 0u) memcpy(out + CSG_KNWP2_BLOB_HDR_SIZE, in, in_len);
        *out_len = raw_total;
        return KNWP2_OK;
    }

    size_t rev_cap = in_len + (in_len >> 1) + 64u;
    uint8_t rev_stack[K2B_STACK_SCRATCH_MAX];
    uint8_t *rev_buf = rev_stack;
    uint8_t *rev_heap = NULL;
    if (rev_cap > sizeof(rev_stack)) {
        rev_heap = (uint8_t *)malloc(rev_cap);
        if (!rev_heap) return KNWP2_ERR_NO_SPACE;
        rev_buf = rev_heap;
    }

    uint8_t *cand_buf = (uint8_t *)malloc(raw_total);
    if (!cand_buf) {
        free(rev_heap);
        return KNWP2_ERR_NO_SPACE;
    }

    size_t best_total = raw_total;
    uint8_t best_mode = (uint8_t)CSG_KNWP2_BLOB_MODE_RAW;
    uint8_t best_split = 0u;
    uint32_t best_comp_len = (uint32_t)in_len;
    int have_best_in_out = 0;

    knwp2_tans_table_t tbl_a;
    knwp2_tans_table_t tbl_b;

    /* Candidate 1: Single-table TANS1 */
    {
        uint64_t counts[256];
        uint16_t freqs[256];
        memset(counts, 0, sizeof(counts));
        for (size_t i = 0; i < in_len; ++i) counts[in[i]]++;
        k2b_normalize_freqs(counts, freqs);
        if (knwp2_tans_build(&tbl_a, freqs) == KNWP2_OK) {
            size_t tbl_len = k2b_write_table(freqs, cand_buf + CSG_KNWP2_BLOB_HDR_SIZE, raw_total - CSG_KNWP2_BLOB_HDR_SIZE);
            if (tbl_len > 0u) {
                size_t hdr_plus_tbl = CSG_KNWP2_BLOB_HDR_SIZE + tbl_len;
                if (hdr_plus_tbl < best_total) {
                    int n = knwp2_tans_encode4(
                        &tbl_a, in, in_len,
                        cand_buf + hdr_plus_tbl, best_total - hdr_plus_tbl,
                        rev_buf, rev_cap
                    );
                    if (n > 0 && hdr_plus_tbl + (size_t)n < best_total) {
                        size_t tot = hdr_plus_tbl + (size_t)n;
                        if (tot <= out_cap) {
                            memcpy(out + CSG_KNWP2_BLOB_HDR_SIZE, cand_buf + CSG_KNWP2_BLOB_HDR_SIZE, tot - CSG_KNWP2_BLOB_HDR_SIZE);
                            best_total = tot;
                            best_mode = (uint8_t)CSG_KNWP2_BLOB_MODE_TANS1;
                            best_split = 0u;
                            best_comp_len = (uint32_t)n;
                            have_best_in_out = 1;
                        }
                    }
                }
            }
        }
    }

    /* Candidate 2: Context-switched 2-table TANS2 */
    if (in_len >= 64u) {
        static const uint8_t thresholds[3] = { 0x20u, 0x3Au, 0x60u };
        for (size_t t = 0; t < 3u; ++t) {
            uint8_t thresh = thresholds[t];
            uint64_t counts_lo[256];
            uint64_t counts_hi[256];
            uint16_t freqs_lo[256];
            uint16_t freqs_hi[256];
            memset(counts_lo, 0, sizeof(counts_lo));
            memset(counts_hi, 0, sizeof(counts_hi));
            for (size_t i = 0; i < in_len; ++i) {
                uint8_t prev = (i == 0u) ? 0u : in[i - 1u];
                if (prev <= thresh) counts_lo[in[i]]++;
                else counts_hi[in[i]]++;
            }
            k2b_normalize_freqs(counts_lo, freqs_lo);
            k2b_normalize_freqs(counts_hi, freqs_hi);
            if (knwp2_tans_build(&tbl_a, freqs_lo) != KNWP2_OK) continue;
            if (knwp2_tans_build(&tbl_b, freqs_hi) != KNWP2_OK) continue;

            size_t t0 = k2b_write_table(freqs_lo, cand_buf + CSG_KNWP2_BLOB_HDR_SIZE, raw_total - CSG_KNWP2_BLOB_HDR_SIZE);
            if (t0 == 0u) continue;
            size_t off = CSG_KNWP2_BLOB_HDR_SIZE + t0;
            if (off >= best_total) continue;
            size_t t1 = k2b_write_table(freqs_hi, cand_buf + off, raw_total - off);
            if (t1 == 0u) continue;
            size_t hdr_plus_tbl = off + t1;
            if (hdr_plus_tbl >= best_total) continue;

            int n = knwp2_tans_encode2_4(
                &tbl_a, &tbl_b, thresh, in, in_len,
                cand_buf + hdr_plus_tbl, best_total - hdr_plus_tbl,
                rev_buf, rev_cap
            );
            if (n > 0 && hdr_plus_tbl + (size_t)n < best_total) {
                size_t tot = hdr_plus_tbl + (size_t)n;
                if (tot <= out_cap) {
                    memcpy(out + CSG_KNWP2_BLOB_HDR_SIZE, cand_buf + CSG_KNWP2_BLOB_HDR_SIZE, tot - CSG_KNWP2_BLOB_HDR_SIZE);
                    best_total = tot;
                    best_mode = (uint8_t)CSG_KNWP2_BLOB_MODE_TANS2;
                    best_split = thresh;
                    best_comp_len = (uint32_t)n;
                    have_best_in_out = 1;
                }
            }
        }
    }

    free(cand_buf);
    free(rev_heap);

    if (have_best_in_out) {
        k2b_write_header(out, best_mode, best_split, 0u, (uint32_t)in_len, best_comp_len, crc);
        *out_len = best_total;
        return KNWP2_OK;
    }

    if (out_cap < raw_total) return KNWP2_ERR_NO_SPACE;
    k2b_write_header(out, (uint8_t)CSG_KNWP2_BLOB_MODE_RAW, 0u, 0u, (uint32_t)in_len, (uint32_t)in_len, crc);
    memcpy(out + CSG_KNWP2_BLOB_HDR_SIZE, in, in_len);
    *out_len = raw_total;
    return KNWP2_OK;
}

int csg_knwp2_blob_decompress(
    const uint8_t *in,
    size_t in_len,
    uint8_t *out,
    size_t out_cap,
    size_t *out_len
) {
    if (!in || !out_len) return KNWP2_ERR_BAD_ARG;
    if (in_len < CSG_KNWP2_BLOB_HDR_SIZE) return KNWP2_ERR_TRUNCATED;
    if (!csg_knwp2_blob_is_compressed(in, in_len)) return KNWP2_ERR_CORRUPT;

    uint8_t mode = in[4];
    uint8_t split_thresh = in[5];
    uint16_t flags = k2b_get_u16_le(in + 6u);
    uint32_t raw_len = k2b_get_u32_le(in + 8u);
    uint32_t comp_len = k2b_get_u32_le(in + 12u);
    uint32_t expected_crc = k2b_get_u32_le(in + 16u);
    (void)flags;

    if ((size_t)raw_len > out_cap) return KNWP2_ERR_NO_SPACE;
    if (raw_len > 0u && !out) return KNWP2_ERR_BAD_ARG;

    size_t pos = CSG_KNWP2_BLOB_HDR_SIZE;

    if (mode == (uint8_t)CSG_KNWP2_BLOB_MODE_RAW) {
        if (comp_len != raw_len) return KNWP2_ERR_CORRUPT;
        if (pos + (size_t)comp_len > in_len) return KNWP2_ERR_TRUNCATED;
        if (raw_len > 0u) memcpy(out, in + pos, raw_len);
    } else if (mode == (uint8_t)CSG_KNWP2_BLOB_MODE_TANS1) {
        uint16_t freqs[256];
        int rc = k2b_read_table(in, in_len, &pos, freqs);
        if (rc != KNWP2_OK) return rc;
        if (pos + (size_t)comp_len > in_len) return KNWP2_ERR_TRUNCATED;
        knwp2_tans_table_t tbl;
        rc = knwp2_tans_build(&tbl, freqs);
        if (rc != KNWP2_OK) return rc;
        int dec = knwp2_tans_decode4(&tbl, in + pos, (size_t)comp_len, (size_t)raw_len, out, out_cap);
        if (dec < 0) return dec;
    } else if (mode == (uint8_t)CSG_KNWP2_BLOB_MODE_TANS2) {
        uint16_t freqs_lo[256];
        uint16_t freqs_hi[256];
        int rc = k2b_read_table(in, in_len, &pos, freqs_lo);
        if (rc != KNWP2_OK) return rc;
        rc = k2b_read_table(in, in_len, &pos, freqs_hi);
        if (rc != KNWP2_OK) return rc;
        if (pos + (size_t)comp_len > in_len) return KNWP2_ERR_TRUNCATED;
        knwp2_tans_table_t tbl_lo;
        knwp2_tans_table_t tbl_hi;
        rc = knwp2_tans_build(&tbl_lo, freqs_lo);
        if (rc != KNWP2_OK) return rc;
        rc = knwp2_tans_build(&tbl_hi, freqs_hi);
        if (rc != KNWP2_OK) return rc;
        int dec = knwp2_tans_decode2_4(&tbl_lo, &tbl_hi, split_thresh, in + pos, (size_t)comp_len, (size_t)raw_len, out, out_cap);
        if (dec < 0) return dec;
    } else {
        return KNWP2_ERR_CORRUPT;
    }

    uint32_t actual_crc = (raw_len > 0u) ? k2b_crc32_ieee(out, raw_len) : 0u;
    if (actual_crc != expected_crc) return KNWP2_ERR_CORRUPT;

    *out_len = (size_t)raw_len;
    return KNWP2_OK;
}
