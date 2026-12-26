#include "qr/csg_qr_core.h"

#include <stdio.h>
#include <string.h>

/* =========================================================================
 * ISO/IEC 18004 Tables for Versions 1..10, ECC Levels L(0), M(1), Q(2), H(3)
 * ========================================================================= */

typedef struct {
	uint16_t total_cw;
	uint8_t  ec_per_block;
	uint8_t  g1_blocks;
	uint8_t  g1_data_cw;
	uint8_t  g2_blocks;
	uint8_t  g2_data_cw;
} qr_ver_ecc_t;

/* Exact ISO/IEC 18004 Table 9 for versions 1..14 */
static const qr_ver_ecc_t k_ver_ecc[14][4] = {
	/* V1  (21x21, total 26) */
	{ { 26,  7, 1, 19, 0,  0 }, { 26, 10, 1, 16, 0,  0 }, { 26, 13, 1, 13, 0,  0 }, { 26, 17, 1,  9, 0,  0 } },
	/* V2  (25x25, total 44) */
	{ { 44, 10, 1, 34, 0,  0 }, { 44, 16, 1, 28, 0,  0 }, { 44, 22, 1, 22, 0,  0 }, { 44, 28, 1, 16, 0,  0 } },
	/* V3  (29x29, total 70) */
	{ { 70, 15, 1, 55, 0,  0 }, { 70, 26, 1, 44, 0,  0 }, { 70, 18, 2, 17, 0,  0 }, { 70, 22, 2, 13, 0,  0 } },
	/* V4  (33x33, total 100) */
	{ {100, 20, 1, 80, 0,  0 }, {100, 18, 2, 32, 0,  0 }, {100, 26, 2, 24, 0,  0 }, {100, 16, 4,  9, 0,  0 } },
	/* V5  (37x37, total 134) */
	{ {134, 26, 1,108, 0,  0 }, {134, 24, 2, 43, 0,  0 }, {134, 18, 2, 15, 2, 16 }, {134, 22, 2, 11, 2, 12 } },
	/* V6  (41x41, total 172) */
	{ {172, 18, 2, 68, 0,  0 }, {172, 16, 4, 27, 0,  0 }, {172, 24, 4, 19, 0,  0 }, {172, 28, 4, 15, 0,  0 } },
	/* V7  (45x45, total 196) */
	{ {196, 20, 2, 78, 0,  0 }, {196, 18, 4, 31, 0,  0 }, {196, 18, 2, 14, 4, 15 }, {196, 26, 4, 13, 1, 14 } },
	/* V8  (49x49, total 242) */
	{ {242, 24, 2, 97, 0,  0 }, {242, 22, 2, 38, 2, 39 }, {242, 22, 4, 18, 2, 19 }, {242, 26, 4, 14, 2, 15 } },
	/* V9  (53x53, total 292) */
	{ {292, 30, 2,116, 0,  0 }, {292, 22, 3, 36, 2, 37 }, {292, 20, 4, 16, 4, 17 }, {292, 24, 4, 12, 4, 13 } },
	/* V10 (57x57, total 346) */
	{ {346, 18, 2, 68, 2, 69 }, {346, 26, 4, 43, 1, 44 }, {346, 24, 6, 19, 2, 20 }, {346, 28, 6, 15, 2, 16 } },
	/* V11 (61x61, total 404) */
	{ {404, 20, 4, 81, 0,  0 }, {404, 30, 1, 50, 4, 51 }, {404, 28, 4, 22, 4, 23 }, {404, 24, 3, 12, 8, 13 } },
	/* V12 (65x65, total 466) */
	{ {466, 24, 2, 92, 2, 93 }, {466, 22, 6, 36, 2, 37 }, {466, 26, 4, 20, 6, 21 }, {466, 28, 7, 14, 4, 15 } },
	/* V13 (69x69, total 532) */
	{ {532, 26, 4,107, 0,  0 }, {532, 22, 8, 37, 1, 38 }, {532, 24, 8, 20, 4, 21 }, {532, 22,12, 11, 4, 12 } },
	/* V14 (73x73, total 581) */
	{ {581, 30, 3,115, 1,116 }, {581, 24, 4, 40, 5, 41 }, {581, 20,11, 16, 5, 17 }, {581, 24,11, 12, 5, 13 } }
};

/* Alignment pattern center coordinates for V1..V14 (terminated by 0) */
static const uint8_t k_align_pos[14][4] = {
	{ 0,  0,  0,  0 },
	{ 6, 18,  0,  0 },
	{ 6, 22,  0,  0 },
	{ 6, 26,  0,  0 },
	{ 6, 30,  0,  0 },
	{ 6, 34,  0,  0 },
	{ 6, 22, 38,  0 },
	{ 6, 24, 42,  0 },
	{ 6, 26, 46,  0 },
	{ 6, 28, 50,  0 },
	{ 6, 30, 54,  0 },
	{ 6, 32, 58,  0 },
	{ 6, 34, 62,  0 },
	{ 6, 26, 46, 66 }
};

/* ECC format indicator bits: L=01, M=00, Q=11, H=10 */
static const uint8_t k_ecc_format_bits[4] = { 1u, 0u, 3u, 2u };

/* =========================================================================
 * GF(256) Arithmetic (primitive polynomial x^8 + x^4 + x^3 + x^2 + 1 = 0x11D)
 * ========================================================================= */

static uint8_t gf_mul(uint8_t a, uint8_t b) {
	uint8_t p = 0u;
	for (int i = 0; i < 8; i++) {
		if (b & 1u) p ^= a;
		bool hi = (a & 0x80u) != 0u;
		a = (uint8_t)(a << 1);
		if (hi) a ^= 0x1Du;
		b >>= 1;
	}
	return p;
}

static uint8_t gf_pow(uint8_t exp) {
	uint8_t v = 1u;
	for (uint8_t i = 0u; i < exp; i++) {
		v = gf_mul(v, 2u);
	}
	return v;
}

static uint8_t gf_inv(uint8_t a) {
	if (a == 0u) return 0u;
	/* a^254 in GF(256) */
	uint8_t res = 1u;
	uint8_t base = a;
	uint8_t exp = 254u;
	while (exp > 0u) {
		if (exp & 1u) res = gf_mul(res, base);
		base = gf_mul(base, base);
		exp >>= 1;
	}
	return res;
}

static void rs_compute_ec(const uint8_t *data, size_t data_len, uint8_t *ec_out, size_t ec_len) {
	uint8_t gen[32];
	memset(gen, 0, sizeof(gen));
	gen[0] = 1u;

	uint8_t root = 1u;
	for (size_t i = 0u; i < ec_len; i++) {
		for (size_t j = i + 1u; j > 0u; j--) {
			gen[j] = (uint8_t)(gen[j] ^ gf_mul(gen[j - 1u], root));
		}
		root = gf_mul(root, 2u);
	}

	memset(ec_out, 0, ec_len);
	for (size_t i = 0u; i < data_len; i++) {
		uint8_t factor = (uint8_t)(data[i] ^ ec_out[0]);
		memmove(ec_out, ec_out + 1, ec_len - 1u);
		ec_out[ec_len - 1u] = 0u;
		for (size_t j = 0u; j < ec_len; j++) {
			ec_out[j] = (uint8_t)(ec_out[j] ^ gf_mul(gen[j + 1u], factor));
		}
	}
}

/* =========================================================================
 * Matrix Function Patterns, Format/Version Info, Data Placement & Masking
 * ========================================================================= */

static inline void set_func(uint8_t *mod, uint8_t *is_func, uint8_t sz, int x, int y, bool dark) {
	if (x < 0 || y < 0 || x >= (int)sz || y >= (int)sz) return;
	size_t idx = (size_t)y * sz + (size_t)x;
	mod[idx] = dark ? 1u : 0u;
	is_func[idx] = 1u;
}

static void draw_finder(uint8_t *mod, uint8_t *is_func, uint8_t sz, int cx, int cy) {
	for (int dy = -4; dy <= 4; dy++) {
		for (int dx = -4; dx <= 4; dx++) {
			int dist = (dx < 0 ? -dx : dx);
			int ady = (dy < 0 ? -dy : dy);
			if (ady > dist) dist = ady;
			bool dark = (dist != 2 && dist != 4);
			set_func(mod, is_func, sz, cx + dx, cy + dy, dark);
		}
	}
}

static void draw_alignment(uint8_t *mod, uint8_t *is_func, uint8_t sz, int cx, int cy) {
	for (int dy = -2; dy <= 2; dy++) {
		for (int dx = -2; dx <= 2; dx++) {
			int dist = (dx < 0 ? -dx : dx);
			int ady = (dy < 0 ? -dy : dy);
			if (ady > dist) dist = ady;
			set_func(mod, is_func, sz, cx + dx, cy + dy, dist != 1);
		}
	}
}

static uint32_t calc_format_bits(csg_qr_ecc_t ecc, uint8_t mask) {
	uint32_t data = ((uint32_t)k_ecc_format_bits[ecc] << 3) | (uint32_t)(mask & 7u);
	uint32_t rem = data;
	for (int i = 0; i < 10; i++) {
		rem = (rem << 1) ^ ((rem >> 9) * 0x537u);
	}
	return ((data << 10) | rem) ^ 0x5412u;
}

static void draw_format_bits(uint8_t *mod, uint8_t *is_func, uint8_t sz, csg_qr_ecc_t ecc, uint8_t mask) {
	uint32_t bits = calc_format_bits(ecc, mask);

	/* First copy around top-left finder */
	for (int i = 0; i <= 5; i++) set_func(mod, is_func, sz, 8, i, ((bits >> i) & 1u) != 0u);
	set_func(mod, is_func, sz, 8, 7, ((bits >> 6) & 1u) != 0u);
	set_func(mod, is_func, sz, 8, 8, ((bits >> 7) & 1u) != 0u);
	set_func(mod, is_func, sz, 7, 8, ((bits >> 8) & 1u) != 0u);
	for (int i = 9; i < 15; i++) set_func(mod, is_func, sz, 14 - i, 8, ((bits >> i) & 1u) != 0u);

	/* Second copy split across bottom-left and top-right */
	for (int i = 0; i < 8; i++) set_func(mod, is_func, sz, (int)sz - 1 - i, 8, ((bits >> i) & 1u) != 0u);
	for (int i = 8; i < 15; i++) set_func(mod, is_func, sz, 8, (int)sz - 15 + i, ((bits >> i) & 1u) != 0u);
	set_func(mod, is_func, sz, 8, (int)sz - 8, true); /* Dark module */
}

static void draw_version_bits(uint8_t *mod, uint8_t *is_func, uint8_t sz, uint8_t version) {
	if (version < 7u) return;
	uint32_t rem = (uint32_t)version;
	for (int i = 0; i < 12; i++) {
		rem = (rem << 1) ^ ((rem >> 11) * 0x1F25u);
	}
	uint32_t bits = ((uint32_t)version << 12) | rem;
	for (int i = 0; i < 18; i++) {
		bool dark = ((bits >> i) & 1u) != 0u;
		int a = (int)sz - 11 + (i % 3);
		int b = i / 3;
		set_func(mod, is_func, sz, a, b, dark);
		set_func(mod, is_func, sz, b, a, dark);
	}
}

static void draw_function_patterns(uint8_t *mod, uint8_t *is_func, uint8_t version, uint8_t sz) {
	memset(mod, 0, (size_t)sz * sz);
	memset(is_func, 0, (size_t)sz * sz);

	/* Timing patterns */
	for (int i = 0; i < (int)sz; i++) {
		set_func(mod, is_func, sz, 6, i, (i % 2) == 0);
		set_func(mod, is_func, sz, i, 6, (i % 2) == 0);
	}

	/* 3 Finder patterns */
	draw_finder(mod, is_func, sz, 3, 3);
	draw_finder(mod, is_func, sz, (int)sz - 4, 3);
	draw_finder(mod, is_func, sz, 3, (int)sz - 4);

	/* Alignment patterns */
	const uint8_t *ap = k_align_pos[version - 1u];
	int acnt = 0;
	while (acnt < 4 && ap[acnt] != 0u) acnt++;
	for (int i = 0; i < acnt; i++) {
		for (int j = 0; j < acnt; j++) {
			if ((i == 0 && j == 0) || (i == 0 && j == acnt - 1) || (i == acnt - 1 && j == 0)) {
				continue;
			}
			draw_alignment(mod, is_func, sz, (int)ap[i], (int)ap[j]);
		}
	}

	/* Reserve format & version areas */
	draw_format_bits(mod, is_func, sz, CSG_QR_ECC_L, 0u);
	draw_version_bits(mod, is_func, sz, version);
}

static void place_codewords(
	uint8_t *mod,
	const uint8_t *is_func,
	uint8_t sz,
	const uint8_t *cw,
	size_t cw_len
) {
	size_t bit_idx = 0u;
	size_t total_bits = cw_len * 8u;
	for (int right = (int)sz - 1; right >= 1; right -= 2) {
		if (right == 6) right = 5;
		for (int vert = 0; vert < (int)sz; vert++) {
			for (int j = 0; j < 2; j++) {
				int x = right - j;
				bool upward = (((right + 1) & 2) == 0);
				int y = upward ? ((int)sz - 1 - vert) : vert;
				size_t idx = (size_t)y * sz + (size_t)x;
				if (!is_func[idx] && bit_idx < total_bits) {
					uint8_t b = (uint8_t)((cw[bit_idx >> 3] >> (7u - (bit_idx & 7u))) & 1u);
					mod[idx] = b;
					bit_idx++;
				}
			}
		}
	}
}

static bool mask_bit(uint8_t mask, int x, int y) {
	switch (mask) {
	case 0: return ((x + y) % 2) == 0;
	case 1: return (y % 2) == 0;
	case 2: return (x % 3) == 0;
	case 3: return ((x + y) % 3) == 0;
	case 4: return (((x / 3) + (y / 2)) % 2) == 0;
	case 5: return (((x * y) % 2) + ((x * y) % 3)) == 0;
	case 6: return ((((x * y) % 2) + ((x * y) % 3)) % 2) == 0;
	case 7: return ((((x + y) % 2) + ((x * y) % 3)) % 2) == 0;
	default: return false;
	}
}

static void apply_mask(uint8_t *mod, const uint8_t *is_func, uint8_t sz, uint8_t mask) {
	for (int y = 0; y < (int)sz; y++) {
		for (int x = 0; x < (int)sz; x++) {
			size_t idx = (size_t)y * sz + (size_t)x;
			if (!is_func[idx] && mask_bit(mask, x, y)) {
				mod[idx] ^= 1u;
			}
		}
	}
}

/* All 4 ISO/IEC 18004 Section 7.8.3.1 mask evaluation penalty rules */
static uint32_t evaluate_penalty(const uint8_t *mod, uint8_t sz) {
	uint32_t penalty = 0u;

	/* Rule 1: 5+ consecutive same-color modules in rows & columns */
	for (int y = 0; y < (int)sz; y++) {
		uint8_t run_c = mod[(size_t)y * sz];
		uint32_t run_l = 1u;
		for (int x = 1; x < (int)sz; x++) {
			uint8_t c = mod[(size_t)y * sz + (size_t)x];
			if (c == run_c) {
				run_l++;
			} else {
				if (run_l >= 5u) penalty += 3u + (run_l - 5u);
				run_c = c;
				run_l = 1u;
			}
		}
		if (run_l >= 5u) penalty += 3u + (run_l - 5u);
	}
	for (int x = 0; x < (int)sz; x++) {
		uint8_t run_c = mod[(size_t)x];
		uint32_t run_l = 1u;
		for (int y = 1; y < (int)sz; y++) {
			uint8_t c = mod[(size_t)y * sz + (size_t)x];
			if (c == run_c) {
				run_l++;
			} else {
				if (run_l >= 5u) penalty += 3u + (run_l - 5u);
				run_c = c;
				run_l = 1u;
			}
		}
		if (run_l >= 5u) penalty += 3u + (run_l - 5u);
	}

	/* Rule 2: 2x2 blocks of same color (+3 each) */
	for (int y = 0; y < (int)sz - 1; y++) {
		for (int x = 0; x < (int)sz - 1; x++) {
			uint8_t c = mod[(size_t)y * sz + (size_t)x];
			if (c == mod[(size_t)y * sz + (size_t)(x + 1)] &&
			    c == mod[(size_t)(y + 1) * sz + (size_t)x] &&
			    c == mod[(size_t)(y + 1) * sz + (size_t)(x + 1)]) {
				penalty += 3u;
			}
		}
	}

	/* Rule 3: 1:1:3:1:1 finder-like patterns with 4-module light border (+40 each) */
	static const uint8_t patA[11] = { 1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0 };
	static const uint8_t patB[11] = { 0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1 };
	for (int y = 0; y < (int)sz; y++) {
		for (int x = 0; x <= (int)sz - 11; x++) {
			bool ma = true, mb = true;
			for (int k = 0; k < 11; k++) {
				uint8_t c = mod[(size_t)y * sz + (size_t)(x + k)];
				if (c != patA[k]) ma = false;
				if (c != patB[k]) mb = false;
			}
			if (ma || mb) penalty += 40u;
		}
	}
	for (int x = 0; x < (int)sz; x++) {
		for (int y = 0; y <= (int)sz - 11; y++) {
			bool ma = true, mb = true;
			for (int k = 0; k < 11; k++) {
				uint8_t c = mod[(size_t)(y + k) * sz + (size_t)x];
				if (c != patA[k]) ma = false;
				if (c != patB[k]) mb = false;
			}
			if (ma || mb) penalty += 40u;
		}
	}

	/* Rule 4: Dark module ratio balance */
	uint32_t dark = 0u;
	uint32_t total = (uint32_t)sz * (uint32_t)sz;
	for (uint32_t i = 0u; i < total; i++) dark += mod[i];
	int pct = (int)((dark * 100u) / total);
	int diff = pct > 50 ? (pct - 50) : (50 - pct);
	penalty += (uint32_t)(diff / 5) * 10u;

	return penalty;
}

/* =========================================================================
 * Public Encoder API
 * ========================================================================= */

bool csg_qr_core_encode(
	const uint8_t *data,
	size_t data_len,
	csg_qr_ecc_t ecc,
	bool center_brand_hole,
	csg_qr_matrix_t *out
) {
	if (!out || (!data && data_len > 0u)) return false;
	if ((unsigned)ecc > (unsigned)CSG_QR_ECC_H) return false;
	if (center_brand_hole && ecc != CSG_QR_ECC_H) {
		ecc = CSG_QR_ECC_H;
	}

	/* 1. Automatic minimum version selection (V1..V10; min V4 for center brand hole) */
	uint8_t min_ver = center_brand_hole ? 4u : 1u;
	uint8_t version = 0u;
	for (uint8_t v = min_ver; v <= CSG_QR_MAX_VERSION; v++) {
		const qr_ver_ecc_t *spec = &k_ver_ecc[v - 1u][ecc];
		size_t data_cap = (size_t)spec->g1_blocks * spec->g1_data_cw +
		                  (size_t)spec->g2_blocks * spec->g2_data_cw;
		/* Byte mode: 4-bit mode (0100) + (8 or 16)-bit count + data_len bytes */
		size_t count_bits = (v <= 9u) ? 8u : 16u;
		size_t need_bits = 4u + count_bits + data_len * 8u;
		if (need_bits <= data_cap * 8u) {
			version = v;
			break;
		}
	}
	if (version == 0u) return false;

	const qr_ver_ecc_t *spec = &k_ver_ecc[version - 1u][ecc];
	size_t total_data_cw = (size_t)spec->g1_blocks * spec->g1_data_cw +
	                       (size_t)spec->g2_blocks * spec->g2_data_cw;

	/* 2. Build Byte-mode bit stream + terminator + 0xEC/0x11 pad bytes */
	uint8_t data_cw[600];
	memset(data_cw, 0, sizeof(data_cw));
	size_t bit_pos = 0u;
	/* Mode indicator 0100 */
	for (int b = 3; b >= 0; b--) {
		if ((0x4u >> b) & 1u) data_cw[bit_pos >> 3] |= (uint8_t)(1u << (7u - (bit_pos & 7u)));
		bit_pos++;
	}
	/* Character count indicator */
	size_t count_bits = (version <= 9u) ? 8u : 16u;
	for (int b = (int)count_bits - 1; b >= 0; b--) {
		if ((data_len >> b) & 1u) data_cw[bit_pos >> 3] |= (uint8_t)(1u << (7u - (bit_pos & 7u)));
		bit_pos++;
	}
	/* Payload bytes */
	for (size_t i = 0u; i < data_len; i++) {
		for (int b = 7; b >= 0; b--) {
			if ((data[i] >> b) & 1u) data_cw[bit_pos >> 3] |= (uint8_t)(1u << (7u - (bit_pos & 7u)));
			bit_pos++;
		}
	}
	/* Terminator (up to 4 zero bits) + byte alignment */
	size_t rem_bits = total_data_cw * 8u - bit_pos;
	bit_pos += (rem_bits < 4u) ? rem_bits : 4u;
	while ((bit_pos & 7u) != 0u) bit_pos++;
	size_t byte_pos = bit_pos >> 3;
	uint8_t pad = 0xECu;
	while (byte_pos < total_data_cw) {
		data_cw[byte_pos++] = pad;
		pad = (pad == 0xECu) ? 0x11u : 0xECu;
	}

	/* 3. Split into blocks, compute Reed-Solomon EC, and interleave */
	uint8_t block_data[16][128];
	uint8_t block_ec[16][32];
	uint8_t block_dlen[16];
	uint8_t num_blocks = (uint8_t)(spec->g1_blocks + spec->g2_blocks);
	size_t off = 0u;
	uint8_t max_dlen = 0u;
	for (uint8_t b = 0u; b < num_blocks; b++) {
		uint8_t dl = (b < spec->g1_blocks) ? spec->g1_data_cw : spec->g2_data_cw;
		block_dlen[b] = dl;
		if (dl > max_dlen) max_dlen = dl;
		memcpy(block_data[b], data_cw + off, dl);
		off += dl;
		rs_compute_ec(block_data[b], dl, block_ec[b], spec->ec_per_block);
	}

	uint8_t final_cw[600];
	size_t fpos = 0u;
	for (uint8_t i = 0u; i < max_dlen; i++) {
		for (uint8_t b = 0u; b < num_blocks; b++) {
			if (i < block_dlen[b]) final_cw[fpos++] = block_data[b][i];
		}
	}
	for (uint8_t i = 0u; i < spec->ec_per_block; i++) {
		for (uint8_t b = 0u; b < num_blocks; b++) {
			final_cw[fpos++] = block_ec[b][i];
		}
	}

	/* 4. Place function patterns & data, evaluate all 8 masks with 4 penalty rules */
	uint8_t sz = (uint8_t)(17u + 4u * version);
	uint8_t base_mod[CSG_QR_MAX_BYTES];
	uint8_t is_func[CSG_QR_MAX_BYTES];
	draw_function_patterns(base_mod, is_func, version, sz);
	place_codewords(base_mod, is_func, sz, final_cw, fpos);

	uint32_t best_pen = 0xFFFFFFFFu;
	uint8_t best_mask = 0u;
	uint8_t best_mod[CSG_QR_MAX_BYTES];
	uint8_t cand_mod[CSG_QR_MAX_BYTES];

	for (uint8_t m = 0u; m < 8u; m++) {
		memcpy(cand_mod, base_mod, (size_t)sz * sz);
		apply_mask(cand_mod, is_func, sz, m);
		draw_format_bits(cand_mod, is_func, sz, ecc, m);
		draw_version_bits(cand_mod, is_func, sz, version);
		uint32_t pen = evaluate_penalty(cand_mod, sz);
		if (pen < best_pen) {
			best_pen = pen;
			best_mask = m;
			memcpy(best_mod, cand_mod, (size_t)sz * sz);
		}
	}

	memset(out, 0, sizeof(*out));
	out->version = version;
	out->size = sz;
	out->mask = best_mask;
	out->ecc = ecc;
	memcpy(out->modules, best_mod, (size_t)sz * sz);

	/* 5. Optional centered brand mark hole (ECC H + Version >= 4) */
	if (center_brand_hole) {
		/* Keep hole conservative (~15% of module width, odd size) so ECC H (30%) recovers cleanly.
		 * Never overwrite function patterns (including V7..V13 central 5x5 alignment patterns). */
		uint8_t hole = (version >= 7u) ? 7u : 5u;
		uint8_t start = (uint8_t)((sz - hole) / 2u);
		for (uint8_t y = start; y < start + hole; y++) {
			for (uint8_t x = start; x < start + hole; x++) {
				size_t idx = (size_t)y * sz + x;
				if (!is_func[idx]) {
					out->modules[idx] = 0u;
				}
			}
		}
		out->has_center_hole = true;
		out->hole_size = hole;
	}

	return true;
}

bool csg_qr_core_get(const csg_qr_matrix_t *qr, uint8_t x, uint8_t y) {
	if (!qr || x >= qr->size || y >= qr->size) return false;
	return qr->modules[(size_t)y * qr->size + x] != 0u;
}

size_t csg_qr_core_to_svg_path(
	const csg_qr_matrix_t *qr,
	uint8_t quiet_zone,
	char *out_d,
	size_t out_cap
) {
	if (!qr || !out_d || out_cap < 2u || qr->size == 0u) return 0u;
	size_t pos = 0u;
	out_d[0] = '\0';

	for (uint8_t y = 0u; y < qr->size; y++) {
		uint8_t x = 0u;
		while (x < qr->size) {
			if (!csg_qr_core_get(qr, x, y)) {
				x++;
				continue;
			}
			uint8_t start = x;
			while (x < qr->size && csg_qr_core_get(qr, x, y)) x++;
			uint8_t run = (uint8_t)(x - start);
			int n = snprintf(out_d + pos, out_cap - pos, "M%u,%uh%uv1h-%uz",
			                 (unsigned)(start + quiet_zone),
			                 (unsigned)(y + quiet_zone),
			                 (unsigned)run, (unsigned)run);
			if (n <= 0 || (size_t)n >= out_cap - pos) return 0u;
			pos += (size_t)n;
		}
	}
	return pos;
}

size_t csg_qr_core_to_svg(
	const csg_qr_matrix_t *qr,
	uint8_t quiet_zone,
	const char *fg_color,
	const char *bg_color,
	char *out_svg,
	size_t out_cap
) {
	if (!qr || !out_svg || out_cap < 128u || qr->size == 0u) return 0u;
	const char *fg = (fg_color && fg_color[0]) ? fg_color : "#0c1f17";
	const char *bg = (bg_color && bg_color[0]) ? bg_color : "#ffffff";
	unsigned total = (unsigned)qr->size + 2u * (unsigned)quiet_zone;

	int head = snprintf(
		out_svg, out_cap,
		"<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 %u %u\" shape-rendering=\"crispEdges\">"
		"<rect width=\"%u\" height=\"%u\" fill=\"%s\"/>"
		"<path fill=\"%s\" d=\"",
		total, total, total, total, bg, fg
	);
	if (head <= 0 || (size_t)head >= out_cap) return 0u;
	size_t pos = (size_t)head;

	size_t plen = csg_qr_core_to_svg_path(qr, quiet_zone, out_svg + pos, out_cap - pos);
	if (plen == 0u) return 0u;
	pos += plen;

	int tail = 0;
	if (qr->has_center_hole && qr->hole_size > 0u) {
		double hole_xy = (double)((qr->size - qr->hole_size) / 2u + quiet_zone);
		double scale = (double)qr->hole_size / 180.0;
		/* Verbatim Antigravity A-mark from parity/assets/svg_icons.json[72] */
		tail = snprintf(
			out_svg + pos, out_cap - pos,
			"\"/><g transform=\"translate(%.2f,%.2f) scale(%.5f)\">"
			"<path d=\"M144.248 149.062C151.748 154.688 162.998 150.938 152.685 140.625"
			"C121.748 110.625 128.31 28.125 89.8727 28.125C51.4352 28.125 57.9977 110.625 "
			"27.0602 140.625C15.8102 151.875 27.9977 154.688 35.4977 149.062"
			"C64.5602 129.375 62.6852 94.6875 89.8727 94.6875"
			"C117.06 94.6875 115.185 129.375 144.248 149.062Z\" fill=\"%s\"/></g></svg>",
			hole_xy, hole_xy, scale, fg
		);
	} else {
		tail = snprintf(out_svg + pos, out_cap - pos, "\"/></svg>");
	}
	if (tail <= 0 || (size_t)tail >= out_cap - pos) return 0u;
	return pos + (size_t)tail;
}

/* =========================================================================
 * Pure C11 RS Error-Correcting Decoder (Berlekamp-Massey + Chien + Forney)
 * ========================================================================= */

static bool rs_correct_block(uint8_t *cw, size_t n, size_t ec_len) {
	/* 1. Compute syndromes S_0 .. S_{ec_len-1} at roots alpha^0 .. alpha^{ec_len-1} */
	uint8_t syn[32];
	bool has_err = false;
	for (size_t i = 0u; i < ec_len; i++) {
		uint8_t root = gf_pow((uint8_t)i);
		uint8_t s = 0u;
		for (size_t j = 0u; j < n; j++) {
			s = (uint8_t)(gf_mul(s, root) ^ cw[j]);
		}
		syn[i] = s;
		if (s != 0u) has_err = true;
	}
	if (!has_err) return true;

	/* 2. Berlekamp-Massey for error locator polynomial C(x) */
	uint8_t C[32], B[32], T[32];
	memset(C, 0, sizeof(C));
	memset(B, 0, sizeof(B));
	C[0] = 1u;
	B[0] = 1u;
	size_t L = 0u;
	size_t m = 1u;
	uint8_t b = 1u;

	for (size_t k = 0u; k < ec_len; k++) {
		uint8_t d = syn[k];
		for (size_t i = 1u; i <= L; i++) {
			d = (uint8_t)(d ^ gf_mul(C[i], syn[k - i]));
		}
		if (d == 0u) {
			m++;
		} else {
			memcpy(T, C, sizeof(C));
			uint8_t coef = gf_mul(d, gf_inv(b));
			for (size_t i = 0u; i + m < 32u; i++) {
				C[i + m] = (uint8_t)(C[i + m] ^ gf_mul(coef, B[i]));
			}
			if (2u * L <= k) {
				L = k + 1u - L;
				memcpy(B, T, sizeof(B));
				b = d;
				m = 1u;
			} else {
				m++;
			}
		}
	}
	if (L > ec_len / 2u) return false;

	/* 3. Chien search for error positions */
	size_t err_pos[16];
	uint8_t err_xinv[16];
	size_t found = 0u;
	for (size_t pos = 0u; pos < n; pos++) {
		/* Position pos corresponds to power p = n - 1 - pos; X_i = alpha^p, X_i^-1 = alpha^(255-p) */
		uint8_t p = (uint8_t)(n - 1u - pos);
		uint8_t xinv = gf_pow((uint8_t)((255u - p) % 255u));
		uint8_t eval = C[0];
		uint8_t xp = xinv;
		for (size_t i = 1u; i <= L; i++) {
			eval = (uint8_t)(eval ^ gf_mul(C[i], xp));
			xp = gf_mul(xp, xinv);
		}
		if (eval == 0u) {
			if (found >= 16u) return false;
			err_pos[found] = pos;
			err_xinv[found] = xinv;
			found++;
		}
	}
	if (found != L) return false;

	/* 4. Error evaluator Omega(x) = (S(x) * C(x)) mod x^ec_len + Forney algorithm */
	uint8_t omega[32];
	memset(omega, 0, sizeof(omega));
	for (size_t i = 0u; i < ec_len; i++) {
		for (size_t j = 0u; j <= L && i + j < ec_len; j++) {
			omega[i + j] = (uint8_t)(omega[i + j] ^ gf_mul(syn[i], C[j]));
		}
	}

	for (size_t k = 0u; k < found; k++) {
		uint8_t xinv = err_xinv[k];
		uint8_t num = 0u;
		uint8_t xp = 1u;
		for (size_t i = 0u; i < L; i++) {
			num = (uint8_t)(num ^ gf_mul(omega[i], xp));
			xp = gf_mul(xp, xinv);
		}
		/* Formal derivative C'(xinv) in GF(2^m): odd terms only */
		uint8_t den = 0u;
		uint8_t xinv2 = gf_mul(xinv, xinv);
		xp = 1u;
		for (size_t i = 1u; i <= L; i += 2u) {
			den = (uint8_t)(den ^ gf_mul(C[i], xp));
			xp = gf_mul(xp, xinv2);
		}
		if (den == 0u) return false;
		/* Since FCR = 0 (roots alpha^0..alpha^{ec-1}), e_k = X_k * Omega(X_k^-1) / C'(X_k^-1) */
		uint8_t xk = gf_inv(xinv);
		uint8_t mag = gf_mul(xk, gf_mul(num, gf_inv(den)));
		cw[err_pos[k]] ^= mag;
	}

	/* 5. Re-verify all syndromes == 0 */
	for (size_t i = 0u; i < ec_len; i++) {
		uint8_t root = gf_pow((uint8_t)i);
		uint8_t s = 0u;
		for (size_t j = 0u; j < n; j++) s = (uint8_t)(gf_mul(s, root) ^ cw[j]);
		if (s != 0u) return false;
	}
	return true;
}

bool csg_qr_core_decode(
	const csg_qr_matrix_t *qr,
	uint8_t *out_data,
	size_t out_cap,
	size_t *out_len
) {
	if (!qr || !out_data || !out_len || qr->version < 1u || qr->version > CSG_QR_MAX_VERSION) {
		return false;
	}
	uint8_t sz = qr->size;
	if (sz != (uint8_t)(17u + 4u * qr->version)) return false;

	/* Reconstruct function mask and unmask data modules */
	uint8_t dummy_mod[CSG_QR_MAX_BYTES];
	uint8_t is_func[CSG_QR_MAX_BYTES];
	draw_function_patterns(dummy_mod, is_func, qr->version, sz);

	uint8_t unmasked[CSG_QR_MAX_BYTES];
	memcpy(unmasked, qr->modules, (size_t)sz * sz);
	apply_mask(unmasked, is_func, sz, qr->mask);

	const qr_ver_ecc_t *spec = &k_ver_ecc[qr->version - 1u][qr->ecc];
	uint8_t raw_cw[600];
	memset(raw_cw, 0, sizeof(raw_cw));

	size_t bit_idx = 0u;
	size_t total_bits = (size_t)spec->total_cw * 8u;
	for (int right = (int)sz - 1; right >= 1; right -= 2) {
		if (right == 6) right = 5;
		for (int vert = 0; vert < (int)sz; vert++) {
			for (int j = 0; j < 2; j++) {
				int x = right - j;
				bool upward = (((right + 1) & 2) == 0);
				int y = upward ? ((int)sz - 1 - vert) : vert;
				size_t idx = (size_t)y * sz + (size_t)x;
				if (!is_func[idx] && bit_idx < total_bits) {
					if (unmasked[idx]) {
						raw_cw[bit_idx >> 3] |= (uint8_t)(1u << (7u - (bit_idx & 7u)));
					}
					bit_idx++;
				}
			}
		}
	}

	/* De-interleave blocks and run RS error correction */
	uint8_t num_blocks = (uint8_t)(spec->g1_blocks + spec->g2_blocks);
	uint8_t block_cw[16][160];
	uint8_t block_dlen[16];
	uint8_t max_dlen = 0u;
	for (uint8_t b = 0u; b < num_blocks; b++) {
		block_dlen[b] = (b < spec->g1_blocks) ? spec->g1_data_cw : spec->g2_data_cw;
		if (block_dlen[b] > max_dlen) max_dlen = block_dlen[b];
	}

	size_t rpos = 0u;
	for (uint8_t i = 0u; i < max_dlen; i++) {
		for (uint8_t b = 0u; b < num_blocks; b++) {
			if (i < block_dlen[b]) block_cw[b][i] = raw_cw[rpos++];
		}
	}
	for (uint8_t i = 0u; i < spec->ec_per_block; i++) {
		for (uint8_t b = 0u; b < num_blocks; b++) {
			block_cw[b][block_dlen[b] + i] = raw_cw[rpos++];
		}
	}

	uint8_t data_cw[600];
	size_t dpos = 0u;
	for (uint8_t b = 0u; b < num_blocks; b++) {
		size_t blen = (size_t)block_dlen[b] + (size_t)spec->ec_per_block;
		if (!rs_correct_block(block_cw[b], blen, spec->ec_per_block)) {
			return false;
		}
		memcpy(data_cw + dpos, block_cw[b], block_dlen[b]);
		dpos += block_dlen[b];
	}

	/* Parse Byte-mode header: mode=0100, count (8 or 16 bits), payload bytes */
	uint8_t mode = (uint8_t)(data_cw[0] >> 4);
	if (mode != 4u) return false;

	size_t len = 0u;
	size_t bit_off = 4u;
	size_t count_bits = (qr->version <= 9u) ? 8u : 16u;
	for (size_t i = 0u; i < count_bits; i++) {
		len = (len << 1) | ((data_cw[bit_off >> 3] >> (7u - (bit_off & 7u))) & 1u);
		bit_off++;
	}
	if (len > out_cap || bit_off + len * 8u > dpos * 8u) return false;

	for (size_t i = 0u; i < len; i++) {
		uint8_t val = 0u;
		for (int b = 0; b < 8; b++) {
			val = (uint8_t)((val << 1) | ((data_cw[bit_off >> 3] >> (7u - (bit_off & 7u))) & 1u));
			bit_off++;
		}
		out_data[i] = val;
	}
	*out_len = len;
	return true;
}
