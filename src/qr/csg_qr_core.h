#ifndef CSG_QR_CORE_H
#define CSG_QR_CORE_H

/*
 * Pure ISO C11 Byte-Mode QR Code Encoder (ISO/IEC 18004, Versions 1..10,
 * ECC levels L/M/Q/H), zero heap allocations, zero external dependencies.
 *
 * Implements:
 *   - GF(256) (poly 0x11D) Reed-Solomon error correction with multi-block
 *     interleaving
 *   - Automatic minimum version selection for byte-mode payloads (V1..V10)
 *   - Finder patterns, separators, timing patterns, dark module, alignment
 *     patterns, format info (BCH 15,5), and version info (BCH 18,6 for V7..10)
 *   - Standard 8-mask evaluation using all 4 ISO/IEC 18004 penalty rules
 *   - Module matrix output + crisp SVG path string output (no canvas raster)
 *   - Optional centered brand mark hole for ECC H + Version >= 4
 */

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define CSG_QR_MIN_VERSION  1u
#define CSG_QR_MAX_VERSION  14u
#define CSG_QR_MAX_SIZE     73u /* 17 + 4 * 14 */
#define CSG_QR_QUIET_ZONE   4u
#define CSG_QR_MAX_BYTES    (CSG_QR_MAX_SIZE * CSG_QR_MAX_SIZE)

typedef enum csg_qr_ecc {
	CSG_QR_ECC_L = 0, /* ~7%  recovery */
	CSG_QR_ECC_M = 1, /* ~15% recovery */
	CSG_QR_ECC_Q = 2, /* ~25% recovery */
	CSG_QR_ECC_H = 3  /* ~30% recovery (required for center brand hole) */
} csg_qr_ecc_t;

typedef struct csg_qr_matrix {
	uint8_t      version;
	uint8_t      size; /* 17 + 4 * version */
	uint8_t      mask; /* 0..7 */
	csg_qr_ecc_t ecc;
	bool         has_center_hole;
	uint8_t      hole_size; /* modules cleared in center (0 if none) */
	uint8_t      modules[CSG_QR_MAX_BYTES]; /* 0 = light, 1 = dark, row-major [y * size + x] */
} csg_qr_matrix_t;

/*
 * Encodes raw bytes in Byte mode (ISO/IEC 18004) with automatic version
 * selection (1..10). If center_brand_hole is true, enforces ecc == CSG_QR_ECC_H
 * and min_version >= 4, then clears a centered square hole tolerated by ECC H.
 */
bool csg_qr_core_encode(
	const uint8_t *data,
	size_t data_len,
	csg_qr_ecc_t ecc,
	bool center_brand_hole,
	csg_qr_matrix_t *out
);

/* Read module bit at (x, y) in [0..size-1]. Returns false out of bounds. */
bool csg_qr_core_get(const csg_qr_matrix_t *qr, uint8_t x, uint8_t y);

/*
 * Formats only the SVG path "d" attribute (merged horizontal runs per row,
 * offset by quiet_zone modules) into out_d. Zero heap allocation.
 * Returns bytes written (excluding NUL), or 0 on overflow.
 */
size_t csg_qr_core_to_svg_path(
	const csg_qr_matrix_t *qr,
	uint8_t quiet_zone,
	char *out_d,
	size_t out_cap
);

/*
 * Formats a complete standalone crisp <svg viewBox="0 0 N N"> document
 * containing the white quiet-zone background, merged dark module <path>, and
 * optional centered Antigravity brand mark (when qr->has_center_hole is true).
 * Returns bytes written (excluding NUL), or 0 on overflow.
 */
size_t csg_qr_core_to_svg(
	const csg_qr_matrix_t *qr,
	uint8_t quiet_zone,
	const char *fg_color,
	const char *bg_color,
	char *out_svg,
	size_t out_cap
);

/*
 * Pure C11 Byte-Mode QR Decoder for round-trip verification:
 * Reads format info, unmasks data modules, performs Reed-Solomon syndrome
 * check (and verifies zero uncorrectable errors or corrects up to floor(ec/2)
 * byte errors per block via Berlekamp-Massey + Chien + Forney), and decodes
 * the byte-mode payload back into out_data.
 */
bool csg_qr_core_decode(
	const csg_qr_matrix_t *qr,
	uint8_t *out_data,
	size_t out_cap,
	size_t *out_len
);

#ifdef __cplusplus
}
#endif

#endif /* CSG_QR_CORE_H */
