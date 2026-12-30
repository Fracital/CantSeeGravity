#include "hot/csg_hot_fuzzy.h"

#include <stdbool.h>
#include <string.h>

#define CSG_HOT_FUZZY_MAX_ITEMS 16384u

static csg_fuzzy_match_t g_matches[CSG_HOT_FUZZY_MAX_ITEMS];

static uint32_t read_u32_le(const uint8_t *p) {
	return (uint32_t)p[0] |
	       ((uint32_t)p[1] << 8) |
	       ((uint32_t)p[2] << 16) |
	       ((uint32_t)p[3] << 24);
}

static void write_u32_le(uint8_t *p, uint32_t v) {
	p[0] = (uint8_t)(v & 0xFFu);
	p[1] = (uint8_t)((v >> 8) & 0xFFu);
	p[2] = (uint8_t)((v >> 16) & 0xFFu);
	p[3] = (uint8_t)((v >> 24) & 0xFFu);
}

static uint8_t lower_ascii(uint8_t c) {
	return (c >= 'A' && c <= 'Z') ? (uint8_t)(c + 32) : c;
}

static bool is_upper(uint8_t c) {
	return c >= 'A' && c <= 'Z';
}

static bool is_lower_or_digit(uint8_t c) {
	return (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9');
}

static bool is_sep(uint8_t c) {
	return c == '/' || c == '\\' || c == '-' || c == '_' ||
	       c == ' ' || c == '.' || c == ':' || c == '\t';
}

static bool contains_substr(const uint8_t *text, uint32_t tlen,
                            const uint8_t *q_cmp, uint32_t qlen,
                            bool case_sensitive, uint32_t *pos_out) {
	if (qlen > tlen) return false;
	uint8_t q0 = q_cmp[0];
	uint32_t limit = tlen - qlen;
	if (case_sensitive) {
		uint32_t i = 0u;
		while (i <= limit) {
			const uint8_t *p = (const uint8_t *)memchr(text + i, (int)q0, (size_t)(limit - i + 1u));
			if (!p) return false;
			uint32_t idx = (uint32_t)(p - text);
			if (qlen == 1u || memcmp(p + 1u, q_cmp + 1u, (size_t)(qlen - 1u)) == 0) {
				if (pos_out) *pos_out = idx;
				return true;
			}
			i = idx + 1u;
		}
		return false;
	}
	for (uint32_t i = 0u; i <= limit; ++i) {
		if (lower_ascii(text[i]) != q0) continue;
		bool ok = true;
		for (uint32_t j = 1u; j < qlen; ++j) {
			if (lower_ascii(text[i + j]) != q_cmp[j]) { ok = false; break; }
		}
		if (ok) {
			if (pos_out) *pos_out = i;
			return true;
		}
	}
	return false;
}

static bool is_boundary_at(const uint8_t *text, uint32_t ti) {
	if (ti == 0u) return true;
	uint8_t prev = text[ti - 1u];
	if (is_sep(prev)) return true;
	if (is_lower_or_digit(prev) && is_upper(text[ti])) return true;
	return false;
}

static bool score_fuzzy_pass(const uint8_t *text, uint32_t tlen,
                             const uint8_t *query, const uint8_t *q_cmp, uint32_t qlen,
                             bool case_sensitive, bool boundary_only,
                             int32_t *score_out, bool *all_good_out) {
	uint32_t qi = 0u;
	int32_t score = 0;
	int32_t prev_match = -1;
	int32_t streak = 0;
	bool all_good = true;
	uint8_t cq = q_cmp[0];
	uint8_t raw_q = query[0];

	for (uint32_t ti = 0u; ti < tlen; ++ti) {
		if (tlen - ti < qlen - qi) return false;
		uint8_t raw_t = text[ti];
		uint8_t ct = case_sensitive ? raw_t : lower_ascii(raw_t);
		if (ct != cq) continue;

		bool is_bnd = is_boundary_at(text, ti);
		bool is_contig = (prev_match >= 0 && (int32_t)ti == prev_match + 1);
		if (boundary_only && !is_bnd && !is_contig) continue;
		if (!is_bnd && !is_contig) all_good = false;

		score += 10;
		if (ti == 0u) {
			score += 16;
		} else {
			uint8_t prev = text[ti - 1u];
			if (is_sep(prev)) score += 14;
			else if (is_lower_or_digit(prev) && is_upper(raw_t)) score += 12;
		}
		if (raw_t == raw_q) score += 1;

		if (prev_match >= 0) {
			int32_t gap = (int32_t)ti - prev_match - 1;
			if (gap == 0) {
				streak++;
				int32_t bonus = 10 + (streak > 4 ? 8 : streak * 2);
				score += bonus;
			} else {
				streak = 0;
				score -= (gap > 12 ? 12 : gap);
			}
		}
		prev_match = (int32_t)ti;
		qi++;
		if (qi == qlen) {
			*score_out = score;
			if (all_good_out) *all_good_out = all_good;
			return true;
		}
		cq = q_cmp[qi];
		raw_q = query[qi];
	}

	return false;
}

static bool score_fuzzy_item(const uint8_t *text, uint32_t tlen,
                             const uint8_t *query, const uint8_t *q_cmp, uint32_t qlen,
                             bool case_sensitive, int32_t *score_out) {
	if (qlen == 0u) {
		*score_out = 0;
		return true;
	}
	if (qlen > tlen) return false;

	int32_t score_gen = 0;
	bool all_good = true;
	if (!score_fuzzy_pass(text, tlen, query, q_cmp, qlen, case_sensitive, false, &score_gen, &all_good)) {
		return false;
	}
	if (!all_good) {
		int32_t score_bnd = 0;
		if (score_fuzzy_pass(text, tlen, query, q_cmp, qlen, case_sensitive, true, &score_bnd, NULL)) {
			if (score_bnd > score_gen) score_gen = score_bnd;
		}
	}

	uint32_t sub_pos = 0u;
	if (contains_substr(text, tlen, q_cmp, qlen, case_sensitive, &sub_pos)) {
		score_gen += 18;
		if (sub_pos == 0u) score_gen += 24;
		else if (is_sep(text[sub_pos - 1u])) score_gen += 10;
	}

	score_gen -= (int32_t)(tlen / 16u);
	*score_out = score_gen;
	return true;
}

static bool match_better(csg_fuzzy_match_t a, csg_fuzzy_match_t b) {
	if (a.score != b.score) return a.score > b.score;
	return a.index < b.index;
}

static void sift_down_worst(csg_fuzzy_match_t *heap, uint32_t n, uint32_t idx) {
	for (;;) {
		uint32_t left = idx * 2u + 1u;
		uint32_t right = left + 1u;
		uint32_t worst = idx;
		/* Root of heap is the WORST match so we can replace it quickly. */
		if (left < n && match_better(heap[worst], heap[left])) worst = left;
		if (right < n && match_better(heap[worst], heap[right])) worst = right;
		if (worst == idx) break;
		csg_fuzzy_match_t tmp = heap[idx];
		heap[idx] = heap[worst];
		heap[worst] = tmp;
		idx = worst;
	}
}

static void sort_matches_desc(csg_fuzzy_match_t *arr, uint32_t n) {
	/* Heapsort using worst-first heap gives exact descending order in O(n log n). */
	if (n <= 1u) return;
	for (uint32_t i = n / 2u; i > 0u; --i) {
		sift_down_worst(arr, n, i - 1u);
	}
	for (uint32_t end = n; end > 1u; --end) {
		csg_fuzzy_match_t tmp = arr[0];
		arr[0] = arr[end - 1u];
		arr[end - 1u] = tmp;
		sift_down_worst(arr, end - 1u, 0u);
	}
}

uint32_t csg_hot_fuzzy_batch_buf(const uint8_t *in, uint32_t in_len,
                                 uint8_t *out, uint32_t out_cap) {
	if (!in || !out || in_len < 16u || out_cap < 4u) return 0u;

	uint32_t qlen = read_u32_le(in);
	uint32_t item_count = read_u32_le(in + 4u);
	uint32_t top_k = read_u32_le(in + 8u);
	uint32_t flags = read_u32_le(in + 12u);
	bool case_sensitive = (flags & 1u) != 0u;

	uint64_t hdr_bytes = 16ULL + (uint64_t)qlen + (uint64_t)item_count * 4ULL;
	if (hdr_bytes > (uint64_t)in_len) return 0u;

	const uint8_t *query = in + 16u;
	const uint8_t *lens_p = query + qlen;
	uint32_t pos = (uint32_t)hdr_bytes;

	uint32_t out_max = (out_cap - 4u) / (uint32_t)sizeof(csg_fuzzy_match_t);
	uint32_t keep_k = (top_k > 0u && top_k < out_max) ? top_k : out_max;
	if (keep_k > CSG_HOT_FUZZY_MAX_ITEMS) keep_k = CSG_HOT_FUZZY_MAX_ITEMS;

	if (keep_k == 0u || item_count == 0u) {
		write_u32_le(out, 0u);
		return 4u;
	}

	/* Pre-lowercase query once per batch to avoid per-byte lowercasing in inner loops. */
	static uint8_t q_lower_buf[4096];
	const uint8_t *q_cmp = query;
	if (!case_sensitive && qlen > 0u) {
		if (qlen <= sizeof(q_lower_buf)) {
			for (uint32_t qi = 0u; qi < qlen; ++qi) {
				q_lower_buf[qi] = lower_ascii(query[qi]);
			}
			q_cmp = q_lower_buf;
		} else {
			return 0u;
		}
	}

	uint32_t count = 0u;
	for (uint32_t i = 0u; i < item_count; ++i) {
		uint32_t ilen = read_u32_le(lens_p + i * 4u);
		if (ilen > in_len - pos) return 0u;
		const uint8_t *item = in + pos;
		pos += ilen;

		int32_t score = 0;
		if (!score_fuzzy_item(item, ilen, query, q_cmp, qlen, case_sensitive, &score)) continue;

		csg_fuzzy_match_t cand;
		cand.index = i;
		cand.score = score;

		if (count < keep_k) {
			g_matches[count] = cand;
			count++;
			if (count == keep_k) {
				for (uint32_t h = count / 2u; h > 0u; --h) {
					sift_down_worst(g_matches, count, h - 1u);
				}
			}
		} else if (match_better(cand, g_matches[0])) {
			g_matches[0] = cand;
			sift_down_worst(g_matches, count, 0u);
		}
	}

	sort_matches_desc(g_matches, count);

	uint32_t out_bytes = 4u + count * (uint32_t)sizeof(csg_fuzzy_match_t);
	if (out_bytes > out_cap) return 0u;
	write_u32_le(out, count);
	if (count > 0u) {
		memcpy(out + 4u, g_matches, (size_t)count * sizeof(csg_fuzzy_match_t));
	}
	return out_bytes;
}
