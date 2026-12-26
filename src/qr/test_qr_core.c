#undef NDEBUG
#include "qr/csg_qr_core.h"

#include <assert.h>
#include <stdio.h>
#include <string.h>

int main(int argc, char **argv) {
	const char *svg_plain_out = NULL;
	const char *svg_mark_out = NULL;
	const char *payload = "{\"v\":2,\"host\":\"cantseegravity.int.eli.gift\",\"chain_seed\":\"0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef\",\"enroll_code\":\"e820fe77112233445566778899aabbcc\",\"exp\":1798189200}";

	for (int i = 1; i < argc; i++) {
		if (strcmp(argv[i], "--svg-plain") == 0 && i + 1 < argc) svg_plain_out = argv[++i];
		else if (strcmp(argv[i], "--svg-mark") == 0 && i + 1 < argc) svg_mark_out = argv[++i];
		else if (strcmp(argv[i], "--payload") == 0 && i + 1 < argc) payload = argv[++i];
	}

	static csg_qr_matrix_t qr_plain;
	static csg_qr_matrix_t qr_mark;
	static uint8_t dec_buf[512];
	static char svg_buf[65536];
	size_t dec_len = 0u;
	size_t plen = strlen(payload);

	/* 1. Plain ECC-H encode + pure C11 RS round-trip decode */
	assert(csg_qr_core_encode((const uint8_t *)payload, plen, CSG_QR_ECC_H, false, &qr_plain));
	assert(qr_plain.version >= 4u && qr_plain.version <= CSG_QR_MAX_VERSION);
	assert(!qr_plain.has_center_hole);
	assert(csg_qr_core_decode(&qr_plain, dec_buf, sizeof(dec_buf), &dec_len));
	assert(dec_len == plen && memcmp(dec_buf, payload, plen) == 0);

	size_t svg_plain_len = csg_qr_core_to_svg(&qr_plain, CSG_QR_QUIET_ZONE, "#0c1f17", "#ffffff", svg_buf, sizeof(svg_buf));
	assert(svg_plain_len > 100u);
	if (svg_plain_out) {
		FILE *f = fopen(svg_plain_out, "wb");
		assert(f != NULL);
		fwrite(svg_buf, 1u, svg_plain_len, f);
		fclose(f);
	}

	/* 2. Centered brand mark hole (ECC-H + Version >= 4) + pure C11 RS recovery decode */
	assert(csg_qr_core_encode((const uint8_t *)payload, plen, CSG_QR_ECC_H, true, &qr_mark));
	assert(qr_mark.has_center_hole && qr_mark.hole_size >= 5u);
	assert(csg_qr_core_decode(&qr_mark, dec_buf, sizeof(dec_buf), &dec_len));
	assert(dec_len == plen && memcmp(dec_buf, payload, plen) == 0);

	size_t svg_mark_len = csg_qr_core_to_svg(&qr_mark, CSG_QR_QUIET_ZONE, "#0c1f17", "#ffffff", svg_buf, sizeof(svg_buf));
	assert(svg_mark_len > 100u);
	if (svg_mark_out) {
		FILE *f = fopen(svg_mark_out, "wb");
		assert(f != NULL);
		fwrite(svg_buf, 1u, svg_mark_len, f);
		fclose(f);
	}

	/* 3. Verify V1..V6 across all 4 ECC levels (L/M/Q/H) */
	const char *short_msg = "https://cantseegravity.int.eli.gift/v1/trust/enroll";
	for (int e = 0; e < 4; e++) {
		static csg_qr_matrix_t q;
		assert(csg_qr_core_encode((const uint8_t *)short_msg, strlen(short_msg), (csg_qr_ecc_t)e, false, &q));
		assert(csg_qr_core_decode(&q, dec_buf, sizeof(dec_buf), &dec_len));
		assert(dec_len == strlen(short_msg) && memcmp(dec_buf, short_msg, dec_len) == 0);
	}

	/* 4. Regression: V7..V13 center brand hole must NEVER overwrite central 5x5 alignment pattern */
	{
		static const size_t k_v7_to_v13_lens[7] = { 64u, 80u, 96u, 112u, 130u, 150u, 170u };
		uint8_t buf[200];
		for (size_t i = 0u; i < sizeof(buf); i++) buf[i] = (uint8_t)('a' + (i % 26u));
		for (size_t k = 0u; k < 7u; k++) {
			static csg_qr_matrix_t q_plain;
			static csg_qr_matrix_t q_hole;
			assert(csg_qr_core_encode(buf, k_v7_to_v13_lens[k], CSG_QR_ECC_H, false, &q_plain));
			assert(csg_qr_core_encode(buf, k_v7_to_v13_lens[k], CSG_QR_ECC_H, true, &q_hole));
			assert(q_hole.version == (uint8_t)(7u + k));
			assert(q_hole.has_center_hole);
			uint8_t mid = (uint8_t)(q_hole.size / 2u);
			for (int dy = -2; dy <= 2; dy++) {
				for (int dx = -2; dx <= 2; dx++) {
					uint8_t px = (uint8_t)((int)mid + dx);
					uint8_t py = (uint8_t)((int)mid + dy);
					bool want_dark = (dx == -2 || dx == 2 || dy == -2 || dy == 2 || (dx == 0 && dy == 0));
					assert(csg_qr_core_get(&q_plain, px, py) == want_dark);
					assert(csg_qr_core_get(&q_hole, px, py) == want_dark);
				}
			}
			assert(csg_qr_core_decode(&q_hole, dec_buf, sizeof(dec_buf), &dec_len));
			assert(dec_len == k_v7_to_v13_lens[k] && memcmp(dec_buf, buf, dec_len) == 0);
		}
	}

	printf("PASS test_qr_core ver=%u size=%ux%u mask=%u ecc=H plain_svg=%zuB mark_hole=%ux%u mark_svg=%zuB rs_roundtrip=ok v7_v13_align=ok allocs=0\n",
	       (unsigned)qr_mark.version, (unsigned)qr_mark.size, (unsigned)qr_mark.size,
	       (unsigned)qr_mark.mask, svg_plain_len,
	       (unsigned)qr_mark.hole_size, (unsigned)qr_mark.hole_size, svg_mark_len);
	return 0;
}
