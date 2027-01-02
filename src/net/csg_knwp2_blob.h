#ifndef CSG_KNWP2_BLOB_H
#define CSG_KNWP2_BLOB_H

/*
 * K2B1: Self-contained blob compression format built on KNWP2 10-bit 4-way
 * interleaved tANS (single-table TANS1 and context-switched 2-table TANS2)
 * with automatic incompressible RAW fallback and IEEE CRC-32 integrity check.
 *
 * Wire / storage layout:
 *   [magic:4 = "K2B1"]
 *   [mode:u8]           (0 = RAW, 1 = TANS1, 2 = TANS2)
 *   [split_thresh:u8]   (context threshold for TANS2, 0 otherwise)
 *   [flags:u16_le]      (reserved, 0)
 *   [raw_len:u32_le]
 *   [comp_len:u32_le]   (payload bytes after header + frequency table(s))
 *   [crc32_ieee:u32_le] (IEEE 802.3 CRC-32 over the raw uncompressed bytes)
 *   [freq_table(s)]     (omitted for RAW; 1 sparse table for TANS1; 2 for TANS2)
 *   [payload]           (raw bytes for RAW; tANS bitstream for TANS1/TANS2)
 */

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define CSG_KNWP2_BLOB_MAGIC0   'K'
#define CSG_KNWP2_BLOB_MAGIC1   '2'
#define CSG_KNWP2_BLOB_MAGIC2   'B'
#define CSG_KNWP2_BLOB_MAGIC3   '1'
#define CSG_KNWP2_BLOB_HDR_SIZE 20u

typedef enum csg_knwp2_blob_mode {
    CSG_KNWP2_BLOB_MODE_RAW   = 0,
    CSG_KNWP2_BLOB_MODE_TANS1 = 1,
    CSG_KNWP2_BLOB_MODE_TANS2 = 2
} csg_knwp2_blob_mode_t;

/* Returns true if buf starts with the 4-byte "K2B1" magic and is >= 20 bytes. */
bool csg_knwp2_blob_is_compressed(const uint8_t *buf, size_t len);

/* Upper bound on encoded byte length for a raw buffer of raw_len bytes. */
size_t csg_knwp2_blob_max_encoded(size_t raw_len);

/* Reads raw_len from a K2B1 header without decompressing. Returns KNWP2_OK or < 0. */
int csg_knwp2_blob_peek_raw_len(const uint8_t *buf, size_t len, size_t *out_raw_len);

/*
 * Compresses in[0..in_len) into out[0..out_cap).
 * Tries TANS2 (context-switched) and TANS1 (single-table), picks the smallest
 * encoding, and falls back to RAW if neither beats raw_len + 20 bytes.
 * Returns KNWP2_OK (0) on success or negative KNWP2_ERR_* code.
 */
int csg_knwp2_blob_compress(
    const uint8_t *in,
    size_t in_len,
    uint8_t *out,
    size_t out_cap,
    size_t *out_len
);

/*
 * Decompresses K2B1 blob in[0..in_len) into out[0..out_cap).
 * Verifies magic, header bounds, raw_len <= out_cap, table sum == 1024,
 * and IEEE CRC-32 of decoded bytes.
 * Returns KNWP2_OK (0) on success or negative KNWP2_ERR_* code.
 */
int csg_knwp2_blob_decompress(
    const uint8_t *in,
    size_t in_len,
    uint8_t *out,
    size_t out_cap,
    size_t *out_len
);

#ifdef __cplusplus
}
#endif

#endif /* CSG_KNWP2_BLOB_H */
