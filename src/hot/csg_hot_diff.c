#include "hot/csg_hot_diff.h"

#include <stdbool.h>
#include <string.h>

#define CSG_HOT_DIFF_MAX_LINES 8192u
#define CSG_HOT_DIFF_MAX_D 512
#define CSG_HOT_DIFF_MAX_DC_DEPTH 64
#define CSG_HOT_DIFF_MAX_CHUNKS 16384u
#define CSG_HOT_DIFF_TRACE_CAP (((CSG_HOT_DIFF_MAX_D + 1) * (CSG_HOT_DIFF_MAX_D + 2)) / 2)
#define CSG_HOT_DIFF_V_LEN (2 * CSG_HOT_DIFF_MAX_D + 3)

typedef struct diff_line {
	const uint8_t *ptr;
	uint32_t len;
	uint64_t hash;
} diff_line_t;

static diff_line_t g_old_lines[CSG_HOT_DIFF_MAX_LINES];
static diff_line_t g_new_lines[CSG_HOT_DIFF_MAX_LINES];
static int16_t g_v[CSG_HOT_DIFF_V_LEN];
static int16_t g_trace[CSG_HOT_DIFF_TRACE_CAP];
static uint8_t g_ops[CSG_HOT_DIFF_MAX_LINES * 2u];
static int32_t g_dc_fwd[CSG_HOT_DIFF_MAX_LINES * 2u + 5u];
static int32_t g_dc_bwd[CSG_HOT_DIFF_MAX_LINES * 2u + 5u];
static uint8_t g_dc_old_flag[CSG_HOT_DIFF_MAX_LINES];
static uint8_t g_dc_new_flag[CSG_HOT_DIFF_MAX_LINES];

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

static bool is_ascii_ws(uint8_t c) {
	return c == ' ' || c == '\t' || c == '\n' || c == '\r' || c == '\f' || c == '\v';
}

uint64_t csg_hot_fnv1a64(const char *s, size_t len) {
	uint64_t h = 14695981039346656037ULL;
	for (size_t i = 0; i < len; ++i) {
		h ^= (uint64_t)(unsigned char)s[i];
		h *= 1099511628211ULL;
	}
	return h;
}

static uint64_t hash_line_ws(const uint8_t *s, uint32_t len, bool ignore_ws) {
	if (!ignore_ws) return csg_hot_fnv1a64((const char *)s, (size_t)len);
	uint64_t h = 14695981039346656037ULL;
	for (uint32_t i = 0; i < len; ++i) {
		if (!is_ascii_ws(s[i])) {
			h ^= (uint64_t)s[i];
			h *= 1099511628211ULL;
		}
	}
	return h;
}

static bool diff_lines_eq(const diff_line_t *a, const diff_line_t *b, bool ignore_ws) {
	if (a->hash != b->hash) return false;
	if (!ignore_ws) {
		if (a->len != b->len) return false;
		if (a->len == 0u) return true;
		return memcmp(a->ptr, b->ptr, a->len) == 0;
	}
	uint32_t i = 0u;
	uint32_t j = 0u;
	for (;;) {
		while (i < a->len && is_ascii_ws(a->ptr[i])) i++;
		while (j < b->len && is_ascii_ws(b->ptr[j])) j++;
		if (i == a->len || j == b->len) return i == a->len && j == b->len;
		if (a->ptr[i] != b->ptr[j]) return false;
		i++;
		j++;
	}
}

static bool emit_chunk(csg_hot_diff_chunk_t *chunks, uint32_t *chunk_count,
                       uint32_t max_chunks, uint32_t op, uint32_t count) {
	if (count == 0u) return true;
	if (*chunk_count > 0u && chunks[*chunk_count - 1u].op == op) {
		chunks[*chunk_count - 1u].count += count;
		return true;
	}
	if (*chunk_count >= max_chunks) return false;
	chunks[*chunk_count].op = op;
	chunks[*chunk_count].count = count;
	(*chunk_count)++;
	/* Match Od ordering: removed (1) precedes added (2) when adjacent. */
	if (*chunk_count >= 2u && op == 1u && chunks[*chunk_count - 2u].op == 2u) {
		csg_hot_diff_chunk_t tmp = chunks[*chunk_count - 2u];
		chunks[*chunk_count - 2u] = chunks[*chunk_count - 1u];
		chunks[*chunk_count - 1u] = tmp;
		/* Merge removed with preceding removed if swap made them adjacent. */
		if (*chunk_count >= 3u && chunks[*chunk_count - 3u].op == 1u) {
			chunks[*chunk_count - 3u].count += chunks[*chunk_count - 2u].count;
			chunks[*chunk_count - 2u] = chunks[*chunk_count - 1u];
			(*chunk_count)--;
		}
	}
	return true;
}

static void myers_dc_mark(int32_t a_off, int32_t a_len,
                          int32_t b_off, int32_t b_len,
                          bool ignore_ws, int32_t depth) {
	/* Trim common prefix/suffix iteratively. */
	for (;;) {
		while (a_len > 0 && b_len > 0 &&
		       diff_lines_eq(&g_old_lines[a_off], &g_new_lines[b_off], ignore_ws)) {
			a_off++;
			b_off++;
			a_len--;
			b_len--;
		}
		while (a_len > 0 && b_len > 0 &&
		       diff_lines_eq(&g_old_lines[a_off + a_len - 1], &g_new_lines[b_off + b_len - 1], ignore_ws)) {
			a_len--;
			b_len--;
		}
		if (a_len == 0) {
			for (int32_t j = 0; j < b_len; ++j) g_dc_new_flag[b_off + j] = 1u;
			return;
		}
		if (b_len == 0) {
			for (int32_t i = 0; i < a_len; ++i) g_dc_old_flag[a_off + i] = 1u;
			return;
		}
		if (depth >= CSG_HOT_DIFF_MAX_DC_DEPTH) {
			for (int32_t i = 0; i < a_len; ++i) g_dc_old_flag[a_off + i] = 1u;
			for (int32_t j = 0; j < b_len; ++j) g_dc_new_flag[b_off + j] = 1u;
			return;
		}

		int32_t max_d = (a_len + b_len + 1) / 2;
		int32_t delta = a_len - b_len;
		bool odd = (delta & 1) != 0;
		int32_t off = max_d + 1;
		int32_t *vf = g_dc_fwd;
		int32_t *vb = g_dc_bwd;

		vf[off + 1] = 0;
		vb[off + 1] = 0;

		int32_t split_x = 0;
		int32_t split_y = 0;
		int32_t mid_x = 0;
		int32_t mid_y = 0;
		bool found = false;

		for (int32_t d = 0; d <= max_d && !found; ++d) {
			for (int32_t k = -d; k <= d; k += 2) {
				int32_t x;
				if (k == -d || (k != d && vf[off + k - 1] < vf[off + k + 1])) {
					x = vf[off + k + 1];
				} else {
					x = vf[off + k - 1] + 1;
				}
				int32_t y = x - k;
				int32_t sx = x;
				int32_t sy = y;
				while (x < a_len && y < b_len &&
				       diff_lines_eq(&g_old_lines[a_off + x], &g_new_lines[b_off + y], ignore_ws)) {
					x++;
					y++;
				}
				vf[off + k] = x;
				if (odd && d >= 1 && k >= delta - (d - 1) && k <= delta + (d - 1)) {
					int32_t bk = delta - k;
					if (x + vb[off + bk] >= a_len) {
						split_x = sx;
						split_y = sy;
						mid_x = x;
						mid_y = y;
						found = true;
						break;
					}
				}
			}
			if (found) break;

			for (int32_t k = -d; k <= d; k += 2) {
				int32_t u;
				if (k == -d || (k != d && vb[off + k - 1] < vb[off + k + 1])) {
					u = vb[off + k + 1];
				} else {
					u = vb[off + k - 1] + 1;
				}
				int32_t v = u - k;
				int32_t ex = a_len - u;
				int32_t ey = b_len - v;
				while (u < a_len && v < b_len &&
				       diff_lines_eq(&g_old_lines[a_off + a_len - 1 - u],
				                     &g_new_lines[b_off + b_len - 1 - v], ignore_ws)) {
					u++;
					v++;
				}
				vb[off + k] = u;
				if (!odd && k >= -d + delta && k <= d + delta) {
					int32_t fk = delta - k;
					if (vf[off + fk] + u >= a_len) {
						split_x = a_len - u;
						split_y = b_len - v;
						mid_x = ex;
						mid_y = ey;
						found = true;
						break;
					}
				}
			}
		}

		if (!found) {
			for (int32_t i = 0; i < a_len; ++i) g_dc_old_flag[a_off + i] = 1u;
			for (int32_t j = 0; j < b_len; ++j) g_dc_new_flag[b_off + j] = 1u;
			return;
		}

		if (split_x == 0 && split_y == 0 && mid_x == a_len && mid_y == b_len) {
			return;
		}
		if ((split_x == a_len && split_y == b_len) || (mid_x == 0 && mid_y == 0)) {
			if (a_len >= b_len) {
				g_dc_old_flag[a_off] = 1u;
				a_off++;
				a_len--;
			} else {
				g_dc_new_flag[b_off] = 1u;
				b_off++;
				b_len--;
			}
			continue;
		}

		myers_dc_mark(a_off, split_x, b_off, split_y, ignore_ws, depth + 1);
		a_off += mid_x;
		a_len -= mid_x;
		b_off += mid_y;
		b_len -= mid_y;
	}
}

static uint32_t finalize_chunks(uint32_t chunk_count, uint8_t *out, uint32_t out_cap) {
	uint32_t needed = 4u + chunk_count * 8u;
	if (needed > out_cap) return 0u;
	write_u32_le(out, chunk_count);
	return needed;
}

uint32_t csg_hot_diff_lines_buf(const uint8_t *in, uint32_t in_len,
                                uint8_t *out, uint32_t out_cap) {
	if (!in || !out || in_len < 12u || out_cap < 4u) return 0u;

	uint32_t old_count = read_u32_le(in);
	uint32_t new_count = read_u32_le(in + 4u);
	uint32_t flags = read_u32_le(in + 8u);
	bool ignore_ws = (flags & 1u) != 0u;

	if (old_count > CSG_HOT_DIFF_MAX_LINES || new_count > CSG_HOT_DIFF_MAX_LINES) {
		return 0u;
	}

	uint64_t hdr_bytes = 12ULL + ((uint64_t)old_count + (uint64_t)new_count) * 4ULL;
	if (hdr_bytes > (uint64_t)in_len) return 0u;

	uint32_t pos = (uint32_t)hdr_bytes;
	const uint8_t *old_lens_p = in + 12u;
	const uint8_t *new_lens_p = old_lens_p + old_count * 4u;

	for (uint32_t i = 0; i < old_count; ++i) {
		uint32_t l = read_u32_le(old_lens_p + i * 4u);
		if (l > in_len - pos) return 0u;
		g_old_lines[i].ptr = in + pos;
		g_old_lines[i].len = l;
		g_old_lines[i].hash = hash_line_ws(in + pos, l, ignore_ws);
		pos += l;
	}
	for (uint32_t j = 0; j < new_count; ++j) {
		uint32_t l = read_u32_le(new_lens_p + j * 4u);
		if (l > in_len - pos) return 0u;
		g_new_lines[j].ptr = in + pos;
		g_new_lines[j].len = l;
		g_new_lines[j].hash = hash_line_ws(in + pos, l, ignore_ws);
		pos += l;
	}

	uint32_t max_chunks = (out_cap - 4u) / 8u;
	if (max_chunks > CSG_HOT_DIFF_MAX_CHUNKS) max_chunks = CSG_HOT_DIFF_MAX_CHUNKS;
	csg_hot_diff_chunk_t *chunks = (csg_hot_diff_chunk_t *)(void *)(out + 4u);
	uint32_t chunk_count = 0u;

	if (old_count == 0u && new_count == 0u) {
		write_u32_le(out, 0u);
		return 4u;
	}
	if (old_count == 0u) {
		if (!emit_chunk(chunks, &chunk_count, max_chunks, 2u, new_count)) return 0u;
		return finalize_chunks(chunk_count, out, out_cap);
	}
	if (new_count == 0u) {
		if (!emit_chunk(chunks, &chunk_count, max_chunks, 1u, old_count)) return 0u;
		return finalize_chunks(chunk_count, out, out_cap);
	}

	/* Prefix/suffix trim before Myers. */
	uint32_t prefix = 0u;
	while (prefix < old_count && prefix < new_count &&
	       diff_lines_eq(&g_old_lines[prefix], &g_new_lines[prefix], ignore_ws)) {
		prefix++;
	}
	uint32_t old_end = old_count;
	uint32_t new_end = new_count;
	while (old_end > prefix && new_end > prefix &&
	       diff_lines_eq(&g_old_lines[old_end - 1u], &g_new_lines[new_end - 1u], ignore_ws)) {
		old_end--;
		new_end--;
	}

	uint32_t suffix = old_count - old_end;
	int32_t m = (int32_t)(old_end - prefix);
	int32_t n = (int32_t)(new_end - prefix);

	if (m == 0 && n == 0) {
		if (!emit_chunk(chunks, &chunk_count, max_chunks, 0u, prefix)) return 0u;
		return finalize_chunks(chunk_count, out, out_cap);
	}
	if (m == 0) {
		if (!emit_chunk(chunks, &chunk_count, max_chunks, 0u, prefix)) return 0u;
		if (!emit_chunk(chunks, &chunk_count, max_chunks, 2u, (uint32_t)n)) return 0u;
		if (!emit_chunk(chunks, &chunk_count, max_chunks, 0u, suffix)) return 0u;
		return finalize_chunks(chunk_count, out, out_cap);
	}
	if (n == 0) {
		if (!emit_chunk(chunks, &chunk_count, max_chunks, 0u, prefix)) return 0u;
		if (!emit_chunk(chunks, &chunk_count, max_chunks, 1u, (uint32_t)m)) return 0u;
		if (!emit_chunk(chunks, &chunk_count, max_chunks, 0u, suffix)) return 0u;
		return finalize_chunks(chunk_count, out, out_cap);
	}

	/* Fast exact Myers O(ND) with int16_t trace up to D = CSG_HOT_DIFF_MAX_D. */
	int32_t limit_d = m + n;
	if (limit_d > CSG_HOT_DIFF_MAX_D) limit_d = CSG_HOT_DIFF_MAX_D;
	int32_t v_off = CSG_HOT_DIFF_MAX_D + 1;
	const diff_line_t *a = g_old_lines + prefix;
	const diff_line_t *b = g_new_lines + prefix;

	g_v[v_off] = 0;
	g_trace[0] = 0;
	int32_t found_d = -1;

	for (int32_t d = 1; d <= limit_d; ++d) {
		int32_t row = (d * (d + 1)) >> 1;
		int32_t u = 0;
		for (int32_t k = -d; k <= d; k += 2, ++u) {
			/* k = x - y: down (y++, added) from k+1; right (x++, removed) from k-1. */
			int32_t down_x = (k != d) ? (int32_t)g_v[v_off + k + 1] : -1;
			int32_t right_x = (k != -d) ? (int32_t)g_v[v_off + k - 1] : -1;
			int32_t x;
			if (k == -d || (k != d && right_x < down_x)) {
				x = down_x;
			} else {
				x = right_x + 1;
			}
			if (x < 0) {
				g_v[v_off + k] = -1;
				g_trace[row + u] = -1;
				continue;
			}
			int32_t y = x - k;
			while (x < m && y < n && diff_lines_eq(&a[x], &b[y], ignore_ws)) {
				x++;
				y++;
			}
			g_v[v_off + k] = (int16_t)x;
			g_trace[row + u] = (int16_t)x;
			if (x == m && y == n) {
				found_d = d;
				break;
			}
		}
		if (found_d >= 0) break;
	}

	if (found_d >= 0) {
		/* Backtrack g_trace into g_ops (reversed). */
		uint32_t op_len = 0u;
		int32_t x = m;
		int32_t y = n;
		for (int32_t d = found_d; d >= 1; --d) {
			int32_t k = x - y;
			int32_t prev_row = ((d - 1) * d) >> 1;
			int32_t idx = (k + d) >> 1;
			int32_t prev_down_x = (idx < d) ? (int32_t)g_trace[prev_row + idx] : -1;
			int32_t prev_right_x = (idx > 0) ? (int32_t)g_trace[prev_row + idx - 1] : -1;

			int32_t prev_k;
			int32_t prev_x;
			uint8_t step_op;
			if (k == -d || (k != d && prev_right_x < prev_down_x)) {
				prev_k = k + 1;
				prev_x = prev_down_x;
				step_op = 2u; /* added */
			} else {
				prev_k = k - 1;
				prev_x = prev_right_x;
				step_op = 1u; /* removed */
			}
			int32_t prev_y = prev_x - prev_k;
			while (x > prev_x && y > prev_y) {
				if (op_len >= sizeof(g_ops)) return 0u;
				g_ops[op_len++] = 0u;
				x--;
				y--;
			}
			if (op_len >= sizeof(g_ops)) return 0u;
			g_ops[op_len++] = step_op;
			x = prev_x;
			y = prev_y;
		}
		while (x > 0 && y > 0) {
			if (op_len >= sizeof(g_ops)) return 0u;
			g_ops[op_len++] = 0u;
			x--;
			y--;
		}

		if (!emit_chunk(chunks, &chunk_count, max_chunks, 0u, prefix)) return 0u;
		for (uint32_t i = op_len; i > 0u; --i) {
			if (!emit_chunk(chunks, &chunk_count, max_chunks, g_ops[i - 1u], 1u)) return 0u;
		}
		if (!emit_chunk(chunks, &chunk_count, max_chunks, 0u, suffix)) return 0u;
		return finalize_chunks(chunk_count, out, out_cap);
	}

	/* Fallback for large edit distance (D > 512): linear-space Myers divide-and-conquer. */
	memset(g_dc_old_flag + prefix, 0, (size_t)m);
	memset(g_dc_new_flag + prefix, 0, (size_t)n);
	myers_dc_mark((int32_t)prefix, m, (int32_t)prefix, n, ignore_ws, 0);

	if (!emit_chunk(chunks, &chunk_count, max_chunks, 0u, prefix)) return 0u;
	uint32_t oi = prefix;
	uint32_t ni = prefix;
	while (oi < old_end || ni < new_end) {
		while (oi < old_end && g_dc_old_flag[oi]) {
			if (!emit_chunk(chunks, &chunk_count, max_chunks, 1u, 1u)) return 0u;
			oi++;
		}
		while (ni < new_end && g_dc_new_flag[ni]) {
			if (!emit_chunk(chunks, &chunk_count, max_chunks, 2u, 1u)) return 0u;
			ni++;
		}
		if (oi < old_end && ni < new_end && !g_dc_old_flag[oi] && !g_dc_new_flag[ni]) {
			if (!emit_chunk(chunks, &chunk_count, max_chunks, 0u, 1u)) return 0u;
			oi++;
			ni++;
		}
	}
	if (!emit_chunk(chunks, &chunk_count, max_chunks, 0u, suffix)) return 0u;
	return finalize_chunks(chunk_count, out, out_cap);
}

/* --- Syntax line tokenizer (zero regex, zero malloc) --- */

static uint8_t to_lower_ascii(uint8_t c) {
	return (c >= 'A' && c <= 'Z') ? (uint8_t)(c + 32) : c;
}

static bool ascii_ieq(const char *a, const char *b, size_t len) {
	for (size_t i = 0; i < len; ++i) {
		if (to_lower_ascii((uint8_t)a[i]) != to_lower_ascii((uint8_t)b[i])) return false;
	}
	return true;
}

/* Bit flags for single-table byte classification in tokenizer hot loops. */
#define TOK_CH_IDENT_START 0x01u
#define TOK_CH_IDENT_CONT  0x02u
#define TOK_CH_DIGIT       0x04u
#define TOK_CH_HEX         0x08u
#define TOK_CH_PUNCT       0x10u
#define TOK_CH_OP          0x20u
#define TOK_CH_SPECIAL     0x40u

static const uint8_t k_tok_ch[256] = {
	/* 0x00..0x1F */
	0,0,0,0,0,0,0,0, 0,0,0,0,0,0,0,0,
	0,0,0,0,0,0,0,0, 0,0,0,0,0,0,0,0,
	/* 0x20..0x2F: ' ' ! " # $ % & ' ( ) * + , - . / */
	0,
	TOK_CH_OP|TOK_CH_SPECIAL,
	TOK_CH_SPECIAL,
	TOK_CH_SPECIAL,
	TOK_CH_SPECIAL,
	TOK_CH_OP|TOK_CH_SPECIAL,
	TOK_CH_OP|TOK_CH_SPECIAL,
	TOK_CH_SPECIAL,
	TOK_CH_PUNCT|TOK_CH_SPECIAL,
	TOK_CH_PUNCT|TOK_CH_SPECIAL,
	TOK_CH_OP|TOK_CH_SPECIAL,
	TOK_CH_OP|TOK_CH_SPECIAL,
	TOK_CH_PUNCT|TOK_CH_SPECIAL,
	TOK_CH_OP|TOK_CH_SPECIAL,
	TOK_CH_PUNCT|TOK_CH_SPECIAL,
	TOK_CH_OP|TOK_CH_SPECIAL,
	/* 0x30..0x39: '0'..'9' */
	TOK_CH_IDENT_CONT|TOK_CH_DIGIT|TOK_CH_HEX|TOK_CH_SPECIAL,
	TOK_CH_IDENT_CONT|TOK_CH_DIGIT|TOK_CH_HEX|TOK_CH_SPECIAL,
	TOK_CH_IDENT_CONT|TOK_CH_DIGIT|TOK_CH_HEX|TOK_CH_SPECIAL,
	TOK_CH_IDENT_CONT|TOK_CH_DIGIT|TOK_CH_HEX|TOK_CH_SPECIAL,
	TOK_CH_IDENT_CONT|TOK_CH_DIGIT|TOK_CH_HEX|TOK_CH_SPECIAL,
	TOK_CH_IDENT_CONT|TOK_CH_DIGIT|TOK_CH_HEX|TOK_CH_SPECIAL,
	TOK_CH_IDENT_CONT|TOK_CH_DIGIT|TOK_CH_HEX|TOK_CH_SPECIAL,
	TOK_CH_IDENT_CONT|TOK_CH_DIGIT|TOK_CH_HEX|TOK_CH_SPECIAL,
	TOK_CH_IDENT_CONT|TOK_CH_DIGIT|TOK_CH_HEX|TOK_CH_SPECIAL,
	TOK_CH_IDENT_CONT|TOK_CH_DIGIT|TOK_CH_HEX|TOK_CH_SPECIAL,
	/* 0x3A..0x40: : ; < = > ? @ */
	TOK_CH_PUNCT|TOK_CH_SPECIAL,
	TOK_CH_PUNCT|TOK_CH_SPECIAL,
	TOK_CH_OP|TOK_CH_SPECIAL,
	TOK_CH_OP|TOK_CH_SPECIAL,
	TOK_CH_OP|TOK_CH_SPECIAL,
	TOK_CH_OP|TOK_CH_SPECIAL,
	TOK_CH_SPECIAL,
	/* 0x41..0x46: 'A'..'F' */
	TOK_CH_IDENT_START|TOK_CH_IDENT_CONT|TOK_CH_HEX|TOK_CH_SPECIAL,
	TOK_CH_IDENT_START|TOK_CH_IDENT_CONT|TOK_CH_HEX|TOK_CH_SPECIAL,
	TOK_CH_IDENT_START|TOK_CH_IDENT_CONT|TOK_CH_HEX|TOK_CH_SPECIAL,
	TOK_CH_IDENT_START|TOK_CH_IDENT_CONT|TOK_CH_HEX|TOK_CH_SPECIAL,
	TOK_CH_IDENT_START|TOK_CH_IDENT_CONT|TOK_CH_HEX|TOK_CH_SPECIAL,
	TOK_CH_IDENT_START|TOK_CH_IDENT_CONT|TOK_CH_HEX|TOK_CH_SPECIAL,
	/* 0x47..0x5A: 'G'..'Z' */
	TOK_CH_IDENT_START|TOK_CH_IDENT_CONT|TOK_CH_SPECIAL,
	TOK_CH_IDENT_START|TOK_CH_IDENT_CONT|TOK_CH_SPECIAL,
	TOK_CH_IDENT_START|TOK_CH_IDENT_CONT|TOK_CH_SPECIAL,
	TOK_CH_IDENT_START|TOK_CH_IDENT_CONT|TOK_CH_SPECIAL,
	TOK_CH_IDENT_START|TOK_CH_IDENT_CONT|TOK_CH_SPECIAL,
	TOK_CH_IDENT_START|TOK_CH_IDENT_CONT|TOK_CH_SPECIAL,
	TOK_CH_IDENT_START|TOK_CH_IDENT_CONT|TOK_CH_SPECIAL,
	TOK_CH_IDENT_START|TOK_CH_IDENT_CONT|TOK_CH_SPECIAL,
	TOK_CH_IDENT_START|TOK_CH_IDENT_CONT|TOK_CH_SPECIAL,
	TOK_CH_IDENT_START|TOK_CH_IDENT_CONT|TOK_CH_SPECIAL,
	TOK_CH_IDENT_START|TOK_CH_IDENT_CONT|TOK_CH_SPECIAL,
	TOK_CH_IDENT_START|TOK_CH_IDENT_CONT|TOK_CH_SPECIAL,
	TOK_CH_IDENT_START|TOK_CH_IDENT_CONT|TOK_CH_SPECIAL,
	TOK_CH_IDENT_START|TOK_CH_IDENT_CONT|TOK_CH_SPECIAL,
	TOK_CH_IDENT_START|TOK_CH_IDENT_CONT|TOK_CH_SPECIAL,
	TOK_CH_IDENT_START|TOK_CH_IDENT_CONT|TOK_CH_SPECIAL,
	TOK_CH_IDENT_START|TOK_CH_IDENT_CONT|TOK_CH_SPECIAL,
	TOK_CH_IDENT_START|TOK_CH_IDENT_CONT|TOK_CH_SPECIAL,
	TOK_CH_IDENT_START|TOK_CH_IDENT_CONT|TOK_CH_SPECIAL,
	TOK_CH_IDENT_START|TOK_CH_IDENT_CONT|TOK_CH_SPECIAL,
	/* 0x5B..0x60: [ \ ] ^ _ ` */
	TOK_CH_PUNCT|TOK_CH_SPECIAL,
	0,
	TOK_CH_PUNCT|TOK_CH_SPECIAL,
	TOK_CH_OP|TOK_CH_SPECIAL,
	TOK_CH_IDENT_START|TOK_CH_IDENT_CONT|TOK_CH_SPECIAL,
	TOK_CH_SPECIAL,
	/* 0x61..0x66: 'a'..'f' */
	TOK_CH_IDENT_START|TOK_CH_IDENT_CONT|TOK_CH_HEX|TOK_CH_SPECIAL,
	TOK_CH_IDENT_START|TOK_CH_IDENT_CONT|TOK_CH_HEX|TOK_CH_SPECIAL,
	TOK_CH_IDENT_START|TOK_CH_IDENT_CONT|TOK_CH_HEX|TOK_CH_SPECIAL,
	TOK_CH_IDENT_START|TOK_CH_IDENT_CONT|TOK_CH_HEX|TOK_CH_SPECIAL,
	TOK_CH_IDENT_START|TOK_CH_IDENT_CONT|TOK_CH_HEX|TOK_CH_SPECIAL,
	TOK_CH_IDENT_START|TOK_CH_IDENT_CONT|TOK_CH_HEX|TOK_CH_SPECIAL,
	/* 0x67..0x7A: 'g'..'z' */
	TOK_CH_IDENT_START|TOK_CH_IDENT_CONT|TOK_CH_SPECIAL,
	TOK_CH_IDENT_START|TOK_CH_IDENT_CONT|TOK_CH_SPECIAL,
	TOK_CH_IDENT_START|TOK_CH_IDENT_CONT|TOK_CH_SPECIAL,
	TOK_CH_IDENT_START|TOK_CH_IDENT_CONT|TOK_CH_SPECIAL,
	TOK_CH_IDENT_START|TOK_CH_IDENT_CONT|TOK_CH_SPECIAL,
	TOK_CH_IDENT_START|TOK_CH_IDENT_CONT|TOK_CH_SPECIAL,
	TOK_CH_IDENT_START|TOK_CH_IDENT_CONT|TOK_CH_SPECIAL,
	TOK_CH_IDENT_START|TOK_CH_IDENT_CONT|TOK_CH_SPECIAL,
	TOK_CH_IDENT_START|TOK_CH_IDENT_CONT|TOK_CH_SPECIAL,
	TOK_CH_IDENT_START|TOK_CH_IDENT_CONT|TOK_CH_SPECIAL,
	TOK_CH_IDENT_START|TOK_CH_IDENT_CONT|TOK_CH_SPECIAL,
	TOK_CH_IDENT_START|TOK_CH_IDENT_CONT|TOK_CH_SPECIAL,
	TOK_CH_IDENT_START|TOK_CH_IDENT_CONT|TOK_CH_SPECIAL,
	TOK_CH_IDENT_START|TOK_CH_IDENT_CONT|TOK_CH_SPECIAL,
	TOK_CH_IDENT_START|TOK_CH_IDENT_CONT|TOK_CH_SPECIAL,
	TOK_CH_IDENT_START|TOK_CH_IDENT_CONT|TOK_CH_SPECIAL,
	TOK_CH_IDENT_START|TOK_CH_IDENT_CONT|TOK_CH_SPECIAL,
	TOK_CH_IDENT_START|TOK_CH_IDENT_CONT|TOK_CH_SPECIAL,
	TOK_CH_IDENT_START|TOK_CH_IDENT_CONT|TOK_CH_SPECIAL,
	TOK_CH_IDENT_START|TOK_CH_IDENT_CONT|TOK_CH_SPECIAL,
	/* 0x7B..0x7F: { | } ~ DEL */
	TOK_CH_PUNCT|TOK_CH_SPECIAL,
	TOK_CH_OP|TOK_CH_SPECIAL,
	TOK_CH_PUNCT|TOK_CH_SPECIAL,
	TOK_CH_OP|TOK_CH_SPECIAL,
	0
};

static inline bool is_ident_start(uint8_t c) {
	return (k_tok_ch[c] & TOK_CH_IDENT_START) != 0u;
}

static inline bool is_ident_char(uint8_t c) {
	return (k_tok_ch[c] & TOK_CH_IDENT_CONT) != 0u;
}

static inline bool is_digit(uint8_t c) {
	return (k_tok_ch[c] & TOK_CH_DIGIT) != 0u;
}

static inline bool is_hex(uint8_t c) {
	return (k_tok_ch[c] & TOK_CH_HEX) != 0u;
}

uint32_t csg_hot_lang_from_name(const char *name, size_t len) {
	if (!name || len == 0u) return CSG_HOT_LANG_TEXT;
	while (len > 0u && is_ascii_ws((uint8_t)name[0])) { name++; len--; }
	while (len > 0u && is_ascii_ws((uint8_t)name[len - 1u])) { len--; }
	if (len == 0u) return CSG_HOT_LANG_TEXT;

	if ((len == 1u && ascii_ieq(name, "c", 1)) ||
	    (len == 1u && ascii_ieq(name, "h", 1)) ||
	    (len == 4u && ascii_ieq(name, "objc", 4))) return CSG_HOT_LANG_C;
	if ((len == 3u && ascii_ieq(name, "cpp", 3)) ||
	    (len == 2u && ascii_ieq(name, "cc", 2)) ||
	    (len == 3u && ascii_ieq(name, "cxx", 3)) ||
	    (len == 3u && ascii_ieq(name, "hpp", 3)) ||
	    (len == 3u && ascii_ieq(name, "c++", 3))) return CSG_HOT_LANG_CPP;
	if ((len == 2u && ascii_ieq(name, "js", 2)) ||
	    (len == 3u && ascii_ieq(name, "mjs", 3)) ||
	    (len == 3u && ascii_ieq(name, "cjs", 3)) ||
	    (len == 3u && ascii_ieq(name, "jsx", 3)) ||
	    (len == 10u && ascii_ieq(name, "javascript", 10))) return CSG_HOT_LANG_JS;
	if ((len == 2u && ascii_ieq(name, "ts", 2)) ||
	    (len == 3u && ascii_ieq(name, "tsx", 3)) ||
	    (len == 10u && ascii_ieq(name, "typescript", 10))) return CSG_HOT_LANG_TS;
	if ((len == 2u && ascii_ieq(name, "rs", 2)) ||
	    (len == 4u && ascii_ieq(name, "rust", 4))) return CSG_HOT_LANG_RUST;
	if ((len == 2u && ascii_ieq(name, "py", 2)) ||
	    (len == 6u && ascii_ieq(name, "python", 6))) return CSG_HOT_LANG_PYTHON;
	if (len == 2u && ascii_ieq(name, "go", 2)) return CSG_HOT_LANG_GO;
	if ((len == 4u && ascii_ieq(name, "json", 4)) ||
	    (len == 5u && ascii_ieq(name, "jsonc", 5))) return CSG_HOT_LANG_JSON;
	if ((len == 3u && ascii_ieq(name, "css", 3)) ||
	    (len == 4u && ascii_ieq(name, "scss", 4)) ||
	    (len == 4u && ascii_ieq(name, "less", 4))) return CSG_HOT_LANG_CSS;
	if ((len == 4u && ascii_ieq(name, "html", 4)) ||
	    (len == 3u && ascii_ieq(name, "htm", 3)) ||
	    (len == 3u && ascii_ieq(name, "xml", 3)) ||
	    (len == 3u && ascii_ieq(name, "svg", 3)) ||
	    (len == 6u && ascii_ieq(name, "markup", 6))) return CSG_HOT_LANG_HTML;
	if ((len == 4u && ascii_ieq(name, "diff", 4)) ||
	    (len == 5u && ascii_ieq(name, "patch", 5))) return CSG_HOT_LANG_DIFF;
	if ((len == 2u && ascii_ieq(name, "sh", 2)) ||
	    (len == 4u && ascii_ieq(name, "bash", 4)) ||
	    (len == 3u && ascii_ieq(name, "zsh", 3)) ||
	    (len == 5u && ascii_ieq(name, "shell", 5)) ||
	    (len == 4u && ascii_ieq(name, "fish", 4))) return CSG_HOT_LANG_SHELL;
	if (len == 3u && ascii_ieq(name, "sql", 3)) return CSG_HOT_LANG_SQL;
	if ((len == 4u && ascii_ieq(name, "yaml", 4)) ||
	    (len == 3u && ascii_ieq(name, "yml", 3)) ||
	    (len == 4u && ascii_ieq(name, "toml", 4)) ||
	    (len == 3u && ascii_ieq(name, "ini", 3)) ||
	    (len == 4u && ascii_ieq(name, "conf", 4))) return CSG_HOT_LANG_CONFIG;
	if ((len == 2u && ascii_ieq(name, "md", 2)) ||
	    (len == 8u && ascii_ieq(name, "markdown", 8))) return CSG_HOT_LANG_MARKDOWN;
	return CSG_HOT_LANG_TEXT;
}

static bool word_in_sorted_list(const uint8_t *w, uint32_t len,
                                const char *const *list, size_t count, bool ci) {
	size_t lo = 0u;
	size_t hi = count;
	while (lo < hi) {
		size_t mid = lo + ((hi - lo) >> 1);
		const char *k = list[mid];
		int cmp = 0;
		uint32_t j = 0u;
		while (j < len && k[j] != '\0') {
			uint8_t wc = ci ? to_lower_ascii(w[j]) : w[j];
			uint8_t kc = (uint8_t)k[j];
			if (wc != kc) {
				cmp = (int)wc - (int)kc;
				break;
			}
			j++;
		}
		if (cmp == 0) {
			if (j == len && k[j] == '\0') return true;
			cmp = (j == len) ? -1 : 1;
		}
		if (cmp < 0) hi = mid;
		else lo = mid + 1u;
	}
	return false;
}

static bool is_keyword(uint32_t lang, const uint8_t *w, uint32_t len) {
	if (len < 2u || len > 14u) return false;
	static const char *const kw_js[] = {
		"async","await","break","case","catch","class","const","continue","debugger",
		"default","delete","do","else","export","extends","false","finally","for","from",
		"function","if","import","in","instanceof","let","new","null","of","return",
		"static","super","switch","this","throw","true","try","typeof","undefined",
		"var","void","while","with","yield"
	};
	static const char *const kw_ts[] = {
		"abstract","as","async","await","break","case","catch","class","const","continue",
		"debugger","declare","default","delete","do","else","enum","export","extends",
		"false","finally","for","from","function","if","implements","import","in",
		"instanceof","interface","is","keyof","let","namespace","never","new","null",
		"of","private","protected","public","readonly","return","satisfies","static",
		"super","switch","this","throw","true","try","type","typeof","undefined",
		"unknown","var","void","while","yield"
	};
	static const char *const kw_c[] = {
		"NULL","_Bool","_Static_assert",
		"auto","bool","break","case","char","const","continue","default","do","double",
		"else","enum","extern","false","float","for","goto","if","inline","int","long",
		"register","restrict","return","short","signed","sizeof","static","struct",
		"switch","true","typedef","union","unsigned","void","volatile","while"
	};
	static const char *const kw_cpp[] = {
		"auto","bool","break","case","catch","char","class","const","constexpr","continue",
		"default","delete","do","double","else","enum","explicit","extern","false","float",
		"for","friend","if","inline","int","long","mutable","namespace","new","noexcept",
		"nullptr","operator","override","private","protected","public","return","short",
		"signed","sizeof","static","struct","switch","template","this","throw","true","try",
		"typedef","typename","union","unsigned","using","virtual","void","volatile","while"
	};
	static const char *const kw_rust[] = {
		"Self",
		"as","async","await","break","const","continue","crate","dyn","else","enum",
		"extern","false","fn","for","if","impl","in","let","loop","match","mod","move",
		"mut","pub","ref","return","self","static","struct","super","trait",
		"true","type","unsafe","use","where","while"
	};
	static const char *const kw_py[] = {
		"False","None","True","and","as","assert","async","await","break","class",
		"continue","def","del","elif","else","except","finally","for","from","global",
		"if","import","in","is","lambda","nonlocal","not","or","pass","raise","return",
		"try","while","with","yield"
	};
	static const char *const kw_go[] = {
		"break","case","chan","const","continue","default","defer","else","fallthrough",
		"false","for","func","go","goto","if","import","interface","map","nil","package",
		"range","return","select","struct","switch","true","type","var"
	};
	static const char *const kw_sh[] = {
		"case","coproc","do","done","echo","elif","else","esac","exit","export","false",
		"fi","for","function","if","in","local","printf","readonly","return","select",
		"set","shift","source","then","time","true","unset","until","while"
	};
	static const char *const kw_json[] = { "false","null","true" };
	static const char *const kw_sql[] = {
		"add","all","alter","and","as","begin","by","case","commit","create",
		"default","delete","distinct","drop","else","end","exists","foreign","from","group",
		"having","in","index","inner","insert","into","is","join","key","left",
		"limit","not","null","offset","on","or","order","outer","primary","references",
		"right","rollback","select","set","table","then","union","unique","update","values",
		"view","when","where"
	};
	static const char *const kw_css[] = {
		"and","calc","from","hsl","important","not","only","print","rgb","rgba","screen","to","var"
	};

	switch (lang) {
	case CSG_HOT_LANG_C:
		return word_in_sorted_list(w, len, kw_c, sizeof(kw_c) / sizeof(kw_c[0]), false);
	case CSG_HOT_LANG_CPP:
		return word_in_sorted_list(w, len, kw_cpp, sizeof(kw_cpp) / sizeof(kw_cpp[0]), false);
	case CSG_HOT_LANG_TS:
		return word_in_sorted_list(w, len, kw_ts, sizeof(kw_ts) / sizeof(kw_ts[0]), false);
	case CSG_HOT_LANG_RUST:
		return word_in_sorted_list(w, len, kw_rust, sizeof(kw_rust) / sizeof(kw_rust[0]), false);
	case CSG_HOT_LANG_PYTHON:
		return word_in_sorted_list(w, len, kw_py, sizeof(kw_py) / sizeof(kw_py[0]), false);
	case CSG_HOT_LANG_GO:
		return word_in_sorted_list(w, len, kw_go, sizeof(kw_go) / sizeof(kw_go[0]), false);
	case CSG_HOT_LANG_SHELL:
		return word_in_sorted_list(w, len, kw_sh, sizeof(kw_sh) / sizeof(kw_sh[0]), false);
	case CSG_HOT_LANG_JSON:
		return word_in_sorted_list(w, len, kw_json, sizeof(kw_json) / sizeof(kw_json[0]), false);
	case CSG_HOT_LANG_SQL:
		return word_in_sorted_list(w, len, kw_sql, sizeof(kw_sql) / sizeof(kw_sql[0]), true);
	case CSG_HOT_LANG_CSS:
		return word_in_sorted_list(w, len, kw_css, sizeof(kw_css) / sizeof(kw_css[0]), true);
	case CSG_HOT_LANG_JS:
	default:
		return word_in_sorted_list(w, len, kw_js, sizeof(kw_js) / sizeof(kw_js[0]), false);
	}
}

static bool is_type_name(const uint8_t *w, uint32_t len) {
	if (len >= 3u && w[len - 2u] == '_' && w[len - 1u] == 't' && is_ident_start(w[0])) {
		return true;
	}
	if (len < 2u || len > 10u) return false;
	static const char *const types[] = {
		"Arc","Array","Box","Map","Option","Promise","Record","Result","Set","String",
		"Uint8Array","Vec","any","bigint","boolean","f16","f32","f64",
		"i16","i32","i64","i8","isize","number","object","str","string","symbol",
		"u16","u32","u64","u8","usize"
	};
	return word_in_sorted_list(w, len, types, sizeof(types) / sizeof(types[0]), false);
}

static void tokenize_diff_bytes(const uint8_t *src, uint32_t len,
                                void (*emit)(void *ctx, uint32_t start, uint32_t len, uint32_t kind),
                                void *ctx) {
	uint32_t i = 0u;
	while (i < len) {
		uint32_t start = i;
		while (i < len && src[i] != '\n') i++;
		uint32_t l = i - start;
		uint32_t kind = CSG_HOT_TOK_PLAIN;
		if (l >= 2u && src[start] == '@' && src[start + 1u] == '@') {
			kind = CSG_HOT_TOK_DIFF_HUNK;
		} else if (l >= 5u && memcmp(src + start, "diff ", 5) == 0) {
			kind = CSG_HOT_TOK_COMMENT;
		} else if (l >= 3u && (memcmp(src + start, "+++", 3) == 0 || memcmp(src + start, "---", 3) == 0)) {
			kind = CSG_HOT_TOK_COMMENT;
		} else if (l >= 1u && src[start] == '+') {
			kind = CSG_HOT_TOK_DIFF_ADD;
		} else if (l >= 1u && src[start] == '-') {
			kind = CSG_HOT_TOK_DIFF_DEL;
		}
		if (l > 0u) emit(ctx, start, l, kind);
		if (i < len && src[i] == '\n') {
			emit(ctx, i, 1u, CSG_HOT_TOK_PLAIN);
			i++;
		}
	}
}

static void tokenize_html_bytes(const uint8_t *src, uint32_t len,
                                void (*emit)(void *ctx, uint32_t start, uint32_t len, uint32_t kind),
                                void *ctx) {
	uint32_t i = 0u;
	while (i < len) {
		if (src[i] == '<') {
			if (i + 3u < len && memcmp(src + i, "<!--", 4) == 0) {
				uint32_t start = i;
				i += 4u;
				while (i + 2u < len && !(src[i] == '-' && src[i + 1u] == '-' && src[i + 2u] == '>')) i++;
				if (i + 2u < len) i += 3u;
				else i = len;
				emit(ctx, start, i - start, CSG_HOT_TOK_COMMENT);
				continue;
			}
			uint32_t open_start = i++;
			if (i < len && src[i] == '/') i++;
			emit(ctx, open_start, i - open_start, CSG_HOT_TOK_PUNCT);
			uint32_t tag_start = i;
			while (i < len && (is_ident_char(src[i]) || src[i] == '-' || src[i] == ':')) i++;
			if (i > tag_start) emit(ctx, tag_start, i - tag_start, CSG_HOT_TOK_TAG);
			while (i < len && src[i] != '>') {
				if (src[i] == '/' && i + 1u < len && src[i + 1u] == '>') break;
				if (src[i] == '"' || src[i] == '\'') {
					uint8_t q = src[i];
					uint32_t s = i++;
					while (i < len && src[i] != q) {
						if (src[i] == '\\' && i + 1u < len) i++;
						i++;
					}
					if (i < len) i++;
					emit(ctx, s, i - s, CSG_HOT_TOK_STRING);
				} else if (src[i] == '=') {
					emit(ctx, i, 1u, CSG_HOT_TOK_OPERATOR);
					i++;
				} else if (is_ident_start(src[i])) {
					uint32_t s = i++;
					while (i < len && (is_ident_char(src[i]) || src[i] == '-' || src[i] == ':')) i++;
					emit(ctx, s, i - s, CSG_HOT_TOK_PROPERTY);
				} else {
					uint32_t s = i++;
					while (i < len && src[i] != '>' && src[i] != '=' && src[i] != '"' &&
					       src[i] != '\'' && !is_ident_start(src[i]) &&
					       !(src[i] == '/' && i + 1u < len && src[i + 1u] == '>')) {
						i++;
					}
					emit(ctx, s, i - s, CSG_HOT_TOK_PLAIN);
				}
			}
			if (i < len) {
				uint32_t cs = i;
				if (src[i] == '/') i++;
				if (i < len && src[i] == '>') i++;
				emit(ctx, cs, i - cs, CSG_HOT_TOK_PUNCT);
			}
			continue;
		}
		uint32_t s = i++;
		while (i < len && src[i] != '<') i++;
		emit(ctx, s, i - s, CSG_HOT_TOK_PLAIN);
	}
}

uint32_t csg_hot_tokenize_bytes_cb(const uint8_t *src, uint32_t src_len,
                                   uint32_t lang_id,
                                   void (*emit)(void *ctx, uint32_t start, uint32_t len, uint32_t kind),
                                   void *ctx) {
	if (!src || src_len == 0u || !emit) return 0u;

	if (lang_id == CSG_HOT_LANG_TEXT) {
		emit(ctx, 0u, src_len, CSG_HOT_TOK_PLAIN);
		return 1u;
	}
	if (lang_id == CSG_HOT_LANG_DIFF) {
		tokenize_diff_bytes(src, src_len, emit, ctx);
		return 1u;
	}
	if (lang_id == CSG_HOT_LANG_HTML) {
		tokenize_html_bytes(src, src_len, emit, ctx);
		return 1u;
	}

	bool hash_comment = (lang_id == CSG_HOT_LANG_PYTHON || lang_id == CSG_HOT_LANG_SHELL ||
	                     lang_id == CSG_HOT_LANG_CONFIG);
	bool dash_comment = (lang_id == CSG_HOT_LANG_SQL);
	bool c_preproc = (lang_id == CSG_HOT_LANG_C || lang_id == CSG_HOT_LANG_CPP);

	uint32_t i = 0u;
	uint32_t count = 0u;

	while (i < src_len) {
		uint8_t c = src[i];

		/* Block comment */
		if (c == '/' && i + 1u < src_len && src[i + 1u] == '*') {
			uint32_t s = i;
			i += 2u;
			while (i + 1u < src_len && !(src[i] == '*' && src[i + 1u] == '/')) i++;
			if (i + 1u < src_len) i += 2u;
			else i = src_len;
			emit(ctx, s, i - s, CSG_HOT_TOK_COMMENT);
			count++;
			continue;
		}
		/* Line comment // */
		if (c == '/' && i + 1u < src_len && src[i + 1u] == '/') {
			uint32_t s = i;
			i += 2u;
			while (i < src_len && src[i] != '\n') i++;
			emit(ctx, s, i - s, CSG_HOT_TOK_COMMENT);
			count++;
			continue;
		}
		/* SQL -- comment */
		if (dash_comment && c == '-' && i + 1u < src_len && src[i + 1u] == '-') {
			uint32_t s = i;
			i += 2u;
			while (i < src_len && src[i] != '\n') i++;
			emit(ctx, s, i - s, CSG_HOT_TOK_COMMENT);
			count++;
			continue;
		}
		/* Hash comment or C preprocessor */
		if (c == '#') {
			if (hash_comment) {
				uint32_t s = i;
				while (i < src_len && src[i] != '\n') i++;
				emit(ctx, s, i - s, CSG_HOT_TOK_COMMENT);
				count++;
				continue;
			}
			if (c_preproc) {
				uint32_t s = i;
				while (i < src_len && src[i] != '\n') i++;
				emit(ctx, s, i - s, CSG_HOT_TOK_KEYWORD);
				count++;
				continue;
			}
			if (lang_id == CSG_HOT_LANG_CSS && i + 1u < src_len && is_hex(src[i + 1u])) {
				uint32_t s = i++;
				while (i < src_len && is_hex(src[i])) i++;
				emit(ctx, s, i - s, CSG_HOT_TOK_NUMBER);
				count++;
				continue;
			}
		}
		/* CSS @at-rule */
		if (lang_id == CSG_HOT_LANG_CSS && c == '@' && i + 1u < src_len && is_ident_start(src[i + 1u])) {
			uint32_t s = i++;
			while (i < src_len && (is_ident_char(src[i]) || src[i] == '-')) i++;
			emit(ctx, s, i - s, CSG_HOT_TOK_KEYWORD);
			count++;
			continue;
		}
		/* CSS custom property --foo */
		if (lang_id == CSG_HOT_LANG_CSS && c == '-' && i + 2u < src_len &&
		    src[i + 1u] == '-' && (is_ident_start(src[i + 2u]) || is_digit(src[i + 2u]))) {
			uint32_t s = i;
			i += 2u;
			while (i < src_len && (is_ident_char(src[i]) || src[i] == '-')) i++;
			emit(ctx, s, i - s, CSG_HOT_TOK_VAR);
			count++;
			continue;
		}
		/* Strings */
		if (c == '"' || c == '\'' || c == '`') {
			uint8_t q = c;
			uint32_t s = i++;
			while (i < src_len && src[i] != q && (q == '`' || src[i] != '\n')) {
				if (src[i] == '\\' && i + 1u < src_len) i++;
				i++;
			}
			if (i < src_len && src[i] == q) i++;
			uint32_t kind = CSG_HOT_TOK_STRING;
			if (lang_id == CSG_HOT_LANG_JSON && q == '"') {
				uint32_t p = i;
				while (p < src_len && (src[p] == ' ' || src[p] == '\t')) p++;
				if (p < src_len && src[p] == ':') kind = CSG_HOT_TOK_PROPERTY;
			}
			emit(ctx, s, i - s, kind);
			count++;
			continue;
		}
		/* Shell / template variable $foo or ${foo} */
		if (c == '$' && i + 1u < src_len && (is_ident_start(src[i + 1u]) || src[i + 1u] == '{')) {
			uint32_t s = i++;
			if (src[i] == '{') {
				i++;
				while (i < src_len && src[i] != '}' && src[i] != '\n') i++;
				if (i < src_len && src[i] == '}') i++;
			} else {
				while (i < src_len && is_ident_char(src[i])) i++;
			}
			emit(ctx, s, i - s, CSG_HOT_TOK_VAR);
			count++;
			continue;
		}
		/* Numbers */
		if (is_digit(c)) {
			uint32_t s = i;
			if (c == '0' && i + 1u < src_len && (src[i + 1u] == 'x' || src[i + 1u] == 'X')) {
				i += 2u;
				while (i < src_len && (is_hex(src[i]) || src[i] == '_')) i++;
			} else if (c == '0' && i + 1u < src_len && (src[i + 1u] == 'b' || src[i + 1u] == 'B')) {
				i += 2u;
				while (i < src_len && (src[i] == '0' || src[i] == '1' || src[i] == '_')) i++;
			} else {
				while (i < src_len && is_digit(src[i])) i++;
				if (i + 1u < src_len && src[i] == '.' && is_digit(src[i + 1u])) {
					i++;
					while (i < src_len && is_digit(src[i])) i++;
				}
				if (i < src_len && (src[i] == 'e' || src[i] == 'E')) {
					uint32_t e = i++;
					if (i < src_len && (src[i] == '+' || src[i] == '-')) i++;
					if (i < src_len && is_digit(src[i])) {
						while (i < src_len && is_digit(src[i])) i++;
					} else {
						i = e;
					}
				}
				while (i < src_len && (src[i] == 'u' || src[i] == 'U' || src[i] == 'l' ||
				       src[i] == 'L' || src[i] == 'f' || src[i] == 'F')) i++;
				if (lang_id == CSG_HOT_LANG_CSS && i < src_len) {
					if (src[i] == '%') i++;
					else {
						while (i < src_len && (src[i] >= 'a' && src[i] <= 'z')) i++;
					}
				}
			}
			emit(ctx, s, i - s, CSG_HOT_TOK_NUMBER);
			count++;
			continue;
		}
		/* Identifiers / keywords / types / functions */
		if (is_ident_start(c)) {
			uint32_t s = i++;
			while (i < src_len && is_ident_char(src[i])) i++;
			uint32_t wl = i - s;
			uint32_t kind = CSG_HOT_TOK_PLAIN;
			if (is_keyword(lang_id, src + s, wl)) {
				kind = CSG_HOT_TOK_KEYWORD;
			} else if (is_type_name(src + s, wl)) {
				kind = CSG_HOT_TOK_TYPE;
			} else if (lang_id == CSG_HOT_LANG_CSS) {
				uint32_t p = i;
				while (p < src_len && (src[p] == ' ' || src[p] == '\t')) p++;
				if (p < src_len && src[p] == ':') kind = CSG_HOT_TOK_PROPERTY;
			} else {
				uint32_t p = i;
				while (p < src_len && (src[p] == ' ' || src[p] == '\t')) p++;
				if (p < src_len && src[p] == '(') kind = CSG_HOT_TOK_FUNCTION;
			}
			emit(ctx, s, wl, kind);
			count++;
			continue;
		}
		/* Punctuation */
		if ((k_tok_ch[c] & TOK_CH_PUNCT) != 0u) {
			emit(ctx, i, 1u, CSG_HOT_TOK_PUNCT);
			i++;
			count++;
			continue;
		}
		/* Operators */
		if ((k_tok_ch[c] & TOK_CH_OP) != 0u) {
			uint32_t s = i++;
			while (i < src_len && ((k_tok_ch[src[i]] & TOK_CH_OP) != 0u) && src[i] != '/') {
				i++;
			}
			emit(ctx, s, i - s, CSG_HOT_TOK_OPERATOR);
			count++;
			continue;
		}
		/* Whitespace / other plain bytes coalesced */
		uint32_t s = i++;
		while (i < src_len && (k_tok_ch[src[i]] & TOK_CH_SPECIAL) == 0u) {
			i++;
		}
		emit(ctx, s, i - s, CSG_HOT_TOK_PLAIN);
		count++;
	}

	return count;
}

typedef struct tok_emit_ctx {
	const uint8_t *src;
	uint32_t utf16_pos;
	uint32_t byte_pos;
	csg_hot_token_t *out;
	uint32_t count;
	uint32_t cap;
	bool overflow;
} tok_emit_ctx_t;

static uint32_t count_utf16_units(const uint8_t *s, uint32_t len) {
	uint32_t units = 0u;
	uint32_t i = 0u;
	while (i < len) {
		uint32_t ascii_start = i;
		while (i < len && s[i] < 0x80u) i++;
		units += (i - ascii_start);
		if (i >= len) break;
		uint8_t b = s[i];
		if ((b & 0xE0u) == 0xC0u) {
			units += 1u;
			i += 2u;
		} else if ((b & 0xF0u) == 0xE0u) {
			units += 1u;
			i += 3u;
		} else if ((b & 0xF8u) == 0xF0u) {
			units += 2u;
			i += 4u;
		} else {
			units += 1u;
			i += 1u;
		}
	}
	return units;
}

static void tok_emit_utf16(void *vctx, uint32_t start, uint32_t len, uint32_t kind) {
	tok_emit_ctx_t *ctx = (tok_emit_ctx_t *)vctx;
	if (ctx->overflow || len == 0u) return;
	if (start > ctx->byte_pos) {
		ctx->utf16_pos += count_utf16_units(ctx->src + ctx->byte_pos, start - ctx->byte_pos);
		ctx->byte_pos = start;
	}
	uint32_t ulen = count_utf16_units(ctx->src + start, len);
	if (ctx->count > 0u && ctx->out[ctx->count - 1u].kind == kind &&
	    ctx->out[ctx->count - 1u].start + ctx->out[ctx->count - 1u].len == ctx->utf16_pos) {
		ctx->out[ctx->count - 1u].len += ulen;
	} else {
		if (ctx->count >= ctx->cap) {
			ctx->overflow = true;
			return;
		}
		ctx->out[ctx->count].start = ctx->utf16_pos;
		ctx->out[ctx->count].len = ulen;
		ctx->out[ctx->count].kind = kind;
		ctx->count++;
	}
	ctx->utf16_pos += ulen;
	ctx->byte_pos = start + len;
}

uint32_t csg_hot_tokenize_line_buf(const uint8_t *line, uint32_t line_len,
                                   uint32_t lang_id, uint8_t *out, uint32_t out_cap) {
	if (!out || out_cap < 4u) return 0u;
	if (!line || line_len == 0u) {
		write_u32_le(out, 0u);
		return 4u;
	}
	tok_emit_ctx_t ctx;
	ctx.src = line;
	ctx.utf16_pos = 0u;
	ctx.byte_pos = 0u;
	ctx.out = (csg_hot_token_t *)(void *)(out + 4u);
	ctx.count = 0u;
	ctx.cap = (out_cap - 4u) / (uint32_t)sizeof(csg_hot_token_t);
	ctx.overflow = false;

	csg_hot_tokenize_bytes_cb(line, line_len, lang_id, tok_emit_utf16, &ctx);
	if (ctx.overflow) return 0u;
	write_u32_le(out, ctx.count);
	return 4u + ctx.count * (uint32_t)sizeof(csg_hot_token_t);
}
