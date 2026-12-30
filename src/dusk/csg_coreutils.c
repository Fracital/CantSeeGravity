#include "csg_coreutils.h"
#include "csg_dusk_vfs.h"
#include "csg_git_vfs.h"

#include <ctype.h>
#include <limits.h>
#include <stdarg.h>
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

/* ---- Dynamic buffer & string helpers ---- */

typedef struct {
	char *data;
	size_t len;
	size_t cap;
	bool oom;
} cu_buf_t;

static void cu_buf_free(cu_buf_t *b)
{
	free(b->data);
	b->data = NULL;
	b->len = 0;
	b->cap = 0;
	b->oom = false;
}

static bool cu_buf_reserve(cu_buf_t *b, size_t add)
{
	if (b->oom)
		return false;
	if (add > SIZE_MAX - b->len - 1u) {
		b->oom = true;
		return false;
	}
	size_t need = b->len + add + 1u;
	if (need <= b->cap)
		return true;
	size_t nc = b->cap ? b->cap * 2u : 256u;
	while (nc < need) {
		if (nc > SIZE_MAX / 2u) {
			nc = need;
			break;
		}
		nc *= 2u;
	}
	char *p = (char *)realloc(b->data, nc);
	if (!p) {
		b->oom = true;
		return false;
	}
	b->data = p;
	b->cap = nc;
	return true;
}

static void cu_buf_append(cu_buf_t *b, const void *src, size_t n)
{
	if (n == 0)
		return;
	if (!cu_buf_reserve(b, n))
		return;
	memcpy(b->data + b->len, src, n);
	b->len += n;
	b->data[b->len] = '\0';
}

static void cu_buf_puts(cu_buf_t *b, const char *s)
{
	if (s)
		cu_buf_append(b, s, strlen(s));
}

static void cu_buf_putc(cu_buf_t *b, char c)
{
	cu_buf_append(b, &c, 1u);
}

static void cu_buf_printf(cu_buf_t *b, const char *fmt, ...)
{
	if (b->oom)
		return;
	va_list ap, ap2;
	va_start(ap, fmt);
	va_copy(ap2, ap);
	int n = vsnprintf(NULL, 0, fmt, ap);
	va_end(ap);
	if (n < 0) {
		va_end(ap2);
		b->oom = true;
		return;
	}
	if (!cu_buf_reserve(b, (size_t)n)) {
		va_end(ap2);
		return;
	}
	vsnprintf(b->data + b->len, (size_t)n + 1u, fmt, ap2);
	va_end(ap2);
	b->len += (size_t)n;
}

static void cu_buf_detach(cu_buf_t *b, char **out_buf, size_t *out_len)
{
	if (out_buf) {
		if (b->len > 0 && b->data) {
			*out_buf = b->data;
			if (out_len)
				*out_len = b->len;
			b->data = NULL;
			b->len = 0;
			b->cap = 0;
			return;
		}
		*out_buf = NULL;
	}
	if (out_len)
		*out_len = 0;
	cu_buf_free(b);
}

static char *cu_strndup(const char *s, size_t n)
{
	char *p = (char *)malloc(n + 1u);
	if (!p)
		return NULL;
	if (n > 0)
		memcpy(p, s, n);
	p[n] = '\0';
	return p;
}

static char *cu_strdup(const char *s)
{
	return s ? cu_strndup(s, strlen(s)) : NULL;
}

static bool cu_contains_ci(const char *hay, const char *needle)
{
	size_t nlen = strlen(needle);
	if (nlen == 0)
		return true;
	size_t hlen = strlen(hay);
	if (nlen > hlen)
		return false;
	for (size_t i = 0; i <= hlen - nlen; i++) {
		size_t j = 0;
		while (j < nlen && tolower((unsigned char)hay[i + j]) == tolower((unsigned char)needle[j]))
			j++;
		if (j == nlen)
			return true;
	}
	return false;
}

static void cu_join(char out[CSG_VFS_PATH_MAX], const char *a, const char *b)
{
	size_t pos = 0;
	size_t alen = strcmp(a, "/") == 0 ? 0 : strlen(a);
	if (alen >= CSG_VFS_PATH_MAX - 2u)
		alen = CSG_VFS_PATH_MAX - 2u;
	if (alen > 0) {
		memcpy(out, a, alen);
		pos = alen;
	}
	out[pos++] = '/';
	size_t blen = strlen(b);
	if (blen > CSG_VFS_PATH_MAX - 1u - pos)
		blen = CSG_VFS_PATH_MAX - 1u - pos;
	if (blen > 0) {
		memcpy(out + pos, b, blen);
		pos += blen;
	}
	out[pos] = '\0';
}

static const char *cu_basename_ptr(const char *path)
{
	const char *s = strrchr(path, '/');
	return s ? s + 1 : path;
}

static int cu_cmp_dirent(const void *a, const void *b)
{
	return strcmp(((const csg_vfs_dirent_t *)a)->name,
	              ((const csg_vfs_dirent_t *)b)->name);
}

typedef struct {
	char **items;
	size_t count;
	size_t cap;
} cu_lines_t;

static void cu_lines_free(cu_lines_t *l)
{
	for (size_t i = 0; i < l->count; i++)
		free(l->items[i]);
	free(l->items);
	l->items = NULL;
	l->count = 0;
	l->cap = 0;
}

static void cu_lines_push(cu_lines_t *l, const char *s, size_t n)
{
	if (l->count == l->cap) {
		size_t nc = l->cap ? l->cap * 2u : 16u;
		char **p = (char **)realloc(l->items, nc * sizeof(*p));
		if (!p)
			return;
		l->items = p;
		l->cap = nc;
	}
	char *dup = cu_strndup(s, n);
	if (dup)
		l->items[l->count++] = dup;
}

static void cu_split_lines(const char *text, size_t len, cu_lines_t *out)
{
	memset(out, 0, sizeof(*out));
	if (!text || len == 0)
		return;
	size_t start = 0;
	for (size_t i = 0; i < len; i++) {
		if (text[i] == '\n') {
			size_t ll = i - start;
			if (ll > 0 && text[start + ll - 1u] == '\r')
				ll--;
			cu_lines_push(out, text + start, ll);
			start = i + 1u;
		}
	}
	if (start < len) {
		size_t ll = len - start;
		if (ll > 0 && text[start + ll - 1u] == '\r')
			ll--;
		cu_lines_push(out, text + start, ll);
	}
}

/* ---- Pure C11 SHA-256 (FIPS 180-4) ---- */

static uint32_t cu_rotr32(uint32_t x, unsigned n)
{
	return (x >> n) | (x << (32u - n));
}

static const uint32_t CU_SHA256_K[64] = {
	0x428a2f98u,0x71374491u,0xb5c0fbcfu,0xe9b5dba5u,0x3956c25bu,0x59f111f1u,0x923f82a4u,0xab1c5ed5u,
	0xd807aa98u,0x12835b01u,0x243185beu,0x550c7dc3u,0x72be5d74u,0x80deb1feu,0x9bdc06a7u,0xc19bf174u,
	0xe49b69c1u,0xefbe4786u,0x0fc19dc6u,0x240ca1ccu,0x2de92c6fu,0x4a7484aau,0x5cb0a9dcu,0x76f988dau,
	0x983e5152u,0xa831c66du,0xb00327c8u,0xbf597fc7u,0xc6e00bf3u,0xd5a79147u,0x06ca6351u,0x14292967u,
	0x27b70a85u,0x2e1b2138u,0x4d2c6dfcu,0x53380d13u,0x650a7354u,0x766a0abbu,0x81c2c92eu,0x92722c85u,
	0xa2bfe8a1u,0xa81a664bu,0xc24b8b70u,0xc76c51a3u,0xd192e819u,0xd6990624u,0xf40e3585u,0x106aa070u,
	0x19a4c116u,0x1e376c08u,0x2748774cu,0x34b0bcb5u,0x391c0cb3u,0x4ed8aa4au,0x5b9cca4fu,0x682e6ff3u,
	0x748f82eeu,0x78a5636fu,0x84c87814u,0x8cc70208u,0x90befffau,0xa4506cebu,0xbef9a3f7u,0xc67178f2u
};

typedef struct {
	uint32_t h[8];
	uint64_t total;
	uint8_t block[64];
	size_t block_len;
} cu_sha256_ctx_t;

static void cu_sha256_transform(uint32_t h[8], const uint8_t blk[64])
{
	uint32_t w[64];
	for (int i = 0; i < 16; i++) {
		w[i] = ((uint32_t)blk[i * 4] << 24) |
		       ((uint32_t)blk[i * 4 + 1] << 16) |
		       ((uint32_t)blk[i * 4 + 2] << 8) |
		       ((uint32_t)blk[i * 4 + 3]);
	}
	for (int i = 16; i < 64; i++) {
		uint32_t s0 = cu_rotr32(w[i - 15], 7u) ^ cu_rotr32(w[i - 15], 18u) ^ (w[i - 15] >> 3);
		uint32_t s1 = cu_rotr32(w[i - 2], 17u) ^ cu_rotr32(w[i - 2], 19u) ^ (w[i - 2] >> 10);
		w[i] = w[i - 16] + s0 + w[i - 7] + s1;
	}
	uint32_t a = h[0], b = h[1], c = h[2], d = h[3];
	uint32_t e = h[4], f = h[5], g = h[6], hh = h[7];
	for (int i = 0; i < 64; i++) {
		uint32_t S1 = cu_rotr32(e, 6u) ^ cu_rotr32(e, 11u) ^ cu_rotr32(e, 25u);
		uint32_t ch = (e & f) ^ ((~e) & g);
		uint32_t t1 = hh + S1 + ch + CU_SHA256_K[i] + w[i];
		uint32_t S0 = cu_rotr32(a, 2u) ^ cu_rotr32(a, 13u) ^ cu_rotr32(a, 22u);
		uint32_t maj = (a & b) ^ (a & c) ^ (b & c);
		uint32_t t2 = S0 + maj;
		hh = g; g = f; f = e; e = d + t1;
		d = c; c = b; b = a; a = t1 + t2;
	}
	h[0] += a; h[1] += b; h[2] += c; h[3] += d;
	h[4] += e; h[5] += f; h[6] += g; h[7] += hh;
}

static void cu_sha256_init(cu_sha256_ctx_t *ctx)
{
	ctx->h[0] = 0x6a09e667u; ctx->h[1] = 0xbb67ae85u;
	ctx->h[2] = 0x3c6ef372u; ctx->h[3] = 0xa54ff53au;
	ctx->h[4] = 0x510e527fu; ctx->h[5] = 0x9b05688cu;
	ctx->h[6] = 0x1f83d9abu; ctx->h[7] = 0x5be0cd19u;
	ctx->total = 0;
	ctx->block_len = 0;
}

static void cu_sha256_update(cu_sha256_ctx_t *ctx, const uint8_t *data, size_t len)
{
	ctx->total += (uint64_t)len;
	while (len > 0) {
		size_t space = 64u - ctx->block_len;
		size_t take = len < space ? len : space;
		memcpy(ctx->block + ctx->block_len, data, take);
		ctx->block_len += take;
		data += take;
		len -= take;
		if (ctx->block_len == 64u) {
			cu_sha256_transform(ctx->h, ctx->block);
			ctx->block_len = 0;
		}
	}
}

void csg_sha256(const uint8_t *data, size_t len, uint8_t out[32])
{
	cu_sha256_ctx_t ctx;
	cu_sha256_init(&ctx);
	if (len > 0 && data)
		cu_sha256_update(&ctx, data, len);
	uint64_t bit_len = ctx.total * 8u;
	uint8_t pad = 0x80u, zero = 0u;
	cu_sha256_update(&ctx, &pad, 1u);
	while (ctx.block_len != 56u)
		cu_sha256_update(&ctx, &zero, 1u);
	uint8_t len_be[8];
	for (int i = 0; i < 8; i++)
		len_be[i] = (uint8_t)((bit_len >> (56 - i * 8)) & 0xffu);
	cu_sha256_update(&ctx, len_be, 8u);
	for (int i = 0; i < 8; i++) {
		out[i * 4]     = (uint8_t)((ctx.h[i] >> 24) & 0xffu);
		out[i * 4 + 1] = (uint8_t)((ctx.h[i] >> 16) & 0xffu);
		out[i * 4 + 2] = (uint8_t)((ctx.h[i] >> 8) & 0xffu);
		out[i * 4 + 3] = (uint8_t)(ctx.h[i] & 0xffu);
	}
}

void csg_sha256_hex(const uint8_t *data, size_t len, char out_hex[65])
{
	static const char hex[] = "0123456789abcdef";
	uint8_t digest[32];
	csg_sha256(data, len, digest);
	for (int i = 0; i < 32; i++) {
		out_hex[i * 2] = hex[(digest[i] >> 4) & 0xfu];
		out_hex[i * 2 + 1] = hex[digest[i] & 0xfu];
	}
	out_hex[64] = '\0';
}

/* ---- Compact self-contained glob & step-bounded ERE regex matcher ---- */

static bool cu_glob_match(const char *pat, const char *str)
{
	while (*pat && *str) {
		if (*pat == '*') {
			while (*pat == '*') pat++;
			if (!*pat) return true;
			while (*str) {
				if (cu_glob_match(pat, str)) return true;
				str++;
			}
			return cu_glob_match(pat, str);
		} else if (*pat == '?') {
			pat++;
			str++;
		} else if (*pat == '[') {
			pat++;
			bool inv = false;
			if (*pat == '!' || *pat == '^') { inv = true; pat++; }
			bool matched = false;
			while (*pat && *pat != ']') {
				if (pat[1] == '-' && pat[2] && pat[2] != ']') {
					if ((unsigned char)*str >= (unsigned char)pat[0] &&
					    (unsigned char)*str <= (unsigned char)pat[2])
						matched = true;
					pat += 3;
				} else {
					if (*pat == *str) matched = true;
					pat++;
				}
			}
			if (*pat == ']') pat++;
			if (matched == inv) return false;
			str++;
		} else {
			if (*pat != *str) return false;
			pat++;
			str++;
		}
	}
	while (*pat == '*') pat++;
	return *pat == '\0' && *str == '\0';
}

#define CU_REGEX_MAX_STEPS 200000u

typedef struct {
	bool ci;
	unsigned steps;
	bool aborted;
} cu_rx_state_t;

static char cu_rx_fold(char c, bool ci)
{
	return ci ? (char)tolower((unsigned char)c) : c;
}

static bool cu_rx_match_atom(const char *p, char ch, bool ci, const char **next_p)
{
	if (*p == '\\' && p[1]) {
		*next_p = p + 2;
		return cu_rx_fold(p[1], ci) == cu_rx_fold(ch, ci);
	}
	if (*p == '.') {
		*next_p = p + 1;
		return ch != '\n';
	}
	if (*p == '[') {
		const char *q = p + 1;
		bool inv = false;
		if (*q == '^') { inv = true; q++; }
		bool hit = false;
		char cfold = cu_rx_fold(ch, ci);
		bool first = true;
		while (*q && (*q != ']' || first)) {
			first = false;
			if (*q == '\\' && q[1]) {
				if (cu_rx_fold(q[1], ci) == cfold) hit = true;
				q += 2;
			} else if (q[1] == '-' && q[2] && q[2] != ']') {
				char lo = cu_rx_fold(q[0], ci);
				char hi = cu_rx_fold(q[2], ci);
				if ((unsigned char)cfold >= (unsigned char)lo &&
				    (unsigned char)cfold <= (unsigned char)hi)
					hit = true;
				q += 3;
			} else {
				if (cu_rx_fold(*q, ci) == cfold) hit = true;
				q++;
			}
		}
		if (*q == ']') q++;
		*next_p = q;
		return hit != inv;
	}
	*next_p = p + 1;
	return cu_rx_fold(*p, ci) == cu_rx_fold(ch, ci);
}

static const char *cu_rx_atom_end(const char *p)
{
	if (*p == '\\' && p[1]) return p + 2;
	if (*p == '[') {
		const char *q = p + 1;
		if (*q == '^') q++;
		if (*q == ']') q++;
		while (*q && *q != ']') {
			if (*q == '\\' && q[1]) q += 2;
			else q++;
		}
		return *q == ']' ? q + 1 : q;
	}
	return *p ? p + 1 : p;
}

static bool cu_rx_here(const char *pat, const char *pat_end, const char *text,
                       cu_rx_state_t *st, const char **out_end);

static bool cu_rx_branch(const char *pat, const char *pat_end, const char *text,
                         cu_rx_state_t *st, const char **out_end)
{
	if (++st->steps > CU_REGEX_MAX_STEPS) {
		st->aborted = true;
		return false;
	}
	if (pat >= pat_end) {
		if (out_end) *out_end = text;
		return true;
	}
	if (*pat == '$') {
		if (*text == '\0' || *text == '\n')
			return cu_rx_branch(pat + 1, pat_end, text, st, out_end);
		return false;
	}
	if (*pat == '(') {
		int depth = 1;
		const char *q = pat + 1;
		while (q < pat_end && depth > 0) {
			if (*q == '\\' && q + 1 < pat_end) { q += 2; continue; }
			if (*q == '(') depth++;
			else if (*q == ')') depth--;
			if (depth > 0) q++;
		}
		if (depth == 0) {
			const char *inner_start = pat + 1;
			const char *inner_end = q;
			const char *after = q + 1;
			char quant = (after < pat_end && (*after == '*' || *after == '+' || *after == '?')) ? *after : '\0';
			const char *rest = quant ? after + 1 : after;
			if (quant == '\0') {
				const char *mid = NULL;
				if (!cu_rx_here(inner_start, inner_end, text, st, &mid))
					return false;
				return cu_rx_branch(rest, pat_end, mid, st, out_end);
			}
			if (quant == '?') {
				const char *mid = NULL;
				if (cu_rx_here(inner_start, inner_end, text, st, &mid)) {
					if (cu_rx_branch(rest, pat_end, mid, st, out_end))
						return true;
				}
				return cu_rx_branch(rest, pat_end, text, st, out_end);
			}
			/* '*' or '+' on group */
			const char *cur = text;
			if (quant == '+') {
				const char *mid = NULL;
				if (!cu_rx_here(inner_start, inner_end, cur, st, &mid))
					return false;
				cur = mid;
			}
			if (cu_rx_branch(rest, pat_end, cur, st, out_end))
				return true;
			for (int rep = 0; rep < 256 && !st->aborted; rep++) {
				const char *mid = NULL;
				if (!cu_rx_here(inner_start, inner_end, cur, st, &mid) || mid == cur)
					break;
				cur = mid;
				if (cu_rx_branch(rest, pat_end, cur, st, out_end))
					return true;
			}
			return false;
		}
	}
	const char *aend = cu_rx_atom_end(pat);
	char quant = (aend < pat_end && (*aend == '*' || *aend == '+' || *aend == '?')) ? *aend : '\0';
	const char *rest = quant ? aend + 1 : aend;

	if (quant == '*') {
		const char *cur = text;
		const char *np = NULL;
		while (*cur && cu_rx_match_atom(pat, *cur, st->ci, &np))
			cur++;
		while (cur >= text && !st->aborted) {
			if (cu_rx_branch(rest, pat_end, cur, st, out_end))
				return true;
			if (cur == text) break;
			cur--;
		}
		return false;
	}
	if (quant == '+') {
		const char *np = NULL;
		if (!*text || !cu_rx_match_atom(pat, *text, st->ci, &np))
			return false;
		const char *cur = text + 1;
		while (*cur && cu_rx_match_atom(pat, *cur, st->ci, &np))
			cur++;
		while (cur > text && !st->aborted) {
			if (cu_rx_branch(rest, pat_end, cur, st, out_end))
				return true;
			cur--;
		}
		return false;
	}
	if (quant == '?') {
		const char *np = NULL;
		if (*text && cu_rx_match_atom(pat, *text, st->ci, &np)) {
			if (cu_rx_branch(rest, pat_end, text + 1, st, out_end))
				return true;
		}
		return cu_rx_branch(rest, pat_end, text, st, out_end);
	}
	const char *np = NULL;
	if (!*text || !cu_rx_match_atom(pat, *text, st->ci, &np))
		return false;
	return cu_rx_branch(rest, pat_end, text + 1, st, out_end);
}

static bool cu_rx_here(const char *pat, const char *pat_end, const char *text,
                       cu_rx_state_t *st, const char **out_end)
{
	/* Split top-level alternation '|' */
	const char *seg = pat;
	const char *p = pat;
	int depth = 0;
	while (p <= pat_end) {
		if (p < pat_end && *p == '\\' && p + 1 < pat_end) {
			p += 2;
			continue;
		}
		if (p < pat_end && *p == '[') {
			p++;
			if (p < pat_end && *p == '^') p++;
			if (p < pat_end && *p == ']') p++;
			while (p < pat_end && *p != ']') {
				if (*p == '\\' && p + 1 < pat_end) p += 2;
				else p++;
			}
			if (p < pat_end) p++;
			continue;
		}
		if (p < pat_end && *p == '(') depth++;
		else if (p < pat_end && *p == ')') { if (depth > 0) depth--; }
		if (p == pat_end || (*p == '|' && depth == 0)) {
			const char *bstart = seg;
			bool anchor = false;
			if (bstart < p && *bstart == '^') {
				anchor = true;
				bstart++;
			}
			(void)anchor;
			if (cu_rx_branch(bstart, p, text, st, out_end))
				return true;
			if (st->aborted)
				return false;
			if (p == pat_end)
				break;
			seg = p + 1;
		}
		p++;
	}
	return false;
}

static bool cu_rx_search(const char *pattern, const char *text, bool ci,
                         size_t *out_start, size_t *out_len)
{
	size_t plen = strlen(pattern);
	const char *pat_end = pattern + plen;
	cu_rx_state_t st = { ci, 0, false };

	bool top_anchor = (plen > 0 && pattern[0] == '^' && strchr(pattern, '|') == NULL);
	const char *end = NULL;
	if (top_anchor) {
		if (cu_rx_here(pattern + 1, pat_end, text, &st, &end)) {
			if (out_start) *out_start = 0;
			if (out_len) *out_len = (size_t)(end - text);
			return true;
		}
		return false;
	}
	size_t tlen = strlen(text);
	for (size_t i = 0; i <= tlen && !st.aborted; i++) {
		if (cu_rx_here(pattern, pat_end, text + i, &st, &end)) {
			if (out_start) *out_start = i;
			if (out_len) *out_len = (size_t)(end - (text + i));
			return true;
		}
	}
	return false;
}

/* ---- Context helpers ---- */

typedef struct {
	csg_dusk_vfs_t *vfs;
	const csg_coreutils_ctx *cfg;
	const char *cwd;
	const char *stdin_buf;
	size_t stdin_len;
	const char *const *env_keys;
	const char *const *env_vals;
	size_t env_count;
	cu_buf_t out;
	cu_buf_t err;
} cu_run_t;

static int cu_resolve(const cu_run_t *r, const char *arg, char out[CSG_VFS_PATH_MAX])
{
	return csg_vfs_resolve_path(r->cwd, arg, out, CSG_VFS_PATH_MAX);
}

static void cu_format_mode(uint32_t mode, char out[11])
{
	if ((mode & CSG_VFS_S_IFMT) == CSG_VFS_S_IFDIR) out[0] = 'd';
	else if ((mode & CSG_VFS_S_IFMT) == CSG_VFS_S_IFLNK) out[0] = 'l';
	else out[0] = '-';
	static const char rwx[] = "rwxrwxrwx";
	for (int i = 0; i < 9; i++)
		out[1 + i] = (mode & (1u << (8 - i))) ? rwx[i] : '-';
	out[10] = '\0';
}

static void cu_format_size(size_t sz, bool human, char out[32])
{
	if (!human) {
		snprintf(out, 32, "%zu", sz);
		return;
	}
	if (sz < 1024u) snprintf(out, 32, "%zu", sz);
	else if (sz < 1024u * 1024u) snprintf(out, 32, "%.1fK", (double)sz / 1024.0);
	else if (sz < 1024u * 1024u * 1024u) snprintf(out, 32, "%.1fM", (double)sz / (1024.0 * 1024.0));
	else snprintf(out, 32, "%.1fG", (double)sz / (1024.0 * 1024.0 * 1024.0));
}

/* ---- File/dir commands ---- */

static int cu_ls_dir(cu_run_t *r, const char *canon, const char *label,
                     bool opt_l, bool opt_a, bool opt_R, bool opt_h, bool show_header,
                     int depth)
{
	if (depth > 32)
		return 0;
	csg_vfs_stat_t st;
	int rc = csg_vfs_stat(r->vfs, canon, &st);
	if (rc != CSG_VFS_OK) {
		cu_buf_printf(&r->err, "ls: %s: %s\n", label, csg_vfs_strerror(rc));
		return 1;
	}
	if (!st.is_dir) {
		if (opt_l) {
			char mb[11], sb[32];
			cu_format_mode(st.mode, mb);
			cu_format_size(st.size, opt_h, sb);
			cu_buf_printf(&r->out, "%s %u %u %6s %s\n", mb, st.uid, st.gid, sb, label);
		} else {
			cu_buf_printf(&r->out, "%s\n", label);
		}
		return 0;
	}
	if (show_header || opt_R)
		cu_buf_printf(&r->out, "%s:\n", label);

	csg_vfs_dirent_t *ents = NULL;
	size_t cnt = 0;
	rc = csg_vfs_readdir(r->vfs, canon, &ents, &cnt);
	if (rc != CSG_VFS_OK) {
		cu_buf_printf(&r->err, "ls: %s: %s\n", label, csg_vfs_strerror(rc));
		return 1;
	}
	if (cnt > 1u)
		qsort(ents, cnt, sizeof(*ents), cu_cmp_dirent);

	for (size_t i = 0; i < cnt; i++) {
		if (!opt_a && ents[i].name[0] == '.')
			continue;
		if (opt_l) {
			char full[CSG_VFS_PATH_MAX];
			cu_join(full, canon, ents[i].name);
			csg_vfs_stat_t est;
			memset(&est, 0, sizeof(est));
			csg_vfs_lstat(r->vfs, full, &est);
			char mb[11], sb[32];
			cu_format_mode(est.mode, mb);
			cu_format_size(est.size, opt_h, sb);
			cu_buf_printf(&r->out, "%s %u %u %6s %s\n", mb, est.uid, est.gid, sb, ents[i].name);
		} else {
			cu_buf_printf(&r->out, "%s\n", ents[i].name);
		}
	}
	if (opt_R) {
		for (size_t i = 0; i < cnt; i++) {
			if (!opt_a && ents[i].name[0] == '.')
				continue;
			if (!ents[i].is_dir)
				continue;
			char full[CSG_VFS_PATH_MAX];
			char sub_label[CSG_VFS_PATH_MAX];
			cu_join(full, canon, ents[i].name);
			cu_join(sub_label, label, ents[i].name);
			cu_buf_putc(&r->out, '\n');
			cu_ls_dir(r, full, sub_label, opt_l, opt_a, opt_R, opt_h, true, depth + 1);
		}
	}
	csg_vfs_readdir_free(ents);
	return 0;
}

static int cmd_ls(cu_run_t *r, int argc, const char *const *argv)
{
	bool opt_l = false, opt_a = false, opt_R = false, opt_h = false;
	int first_path = argc;
	for (int i = 1; i < argc; i++) {
		if (strcmp(argv[i], "--") == 0) { first_path = i + 1; break; }
		if (argv[i][0] == '-' && argv[i][1] != '\0') {
			for (const char *p = argv[i] + 1; *p; p++) {
				if (*p == 'l') opt_l = true;
				else if (*p == 'a') opt_a = true;
				else if (*p == 'R') opt_R = true;
				else if (*p == 'h') opt_h = true;
			}
		} else {
			first_path = i;
			break;
		}
	}
	if (first_path >= argc)
		return cu_ls_dir(r, r->cwd, ".", opt_l, opt_a, opt_R, opt_h, false, 0);
	int rc = 0;
	bool multi = (argc - first_path) > 1;
	for (int i = first_path; i < argc; i++) {
		char canon[CSG_VFS_PATH_MAX];
		if (cu_resolve(r, argv[i], canon) != CSG_VFS_OK) {
			cu_buf_printf(&r->err, "ls: %s: No such file or directory\n", argv[i]);
			rc = 1;
			continue;
		}
		if (cu_ls_dir(r, canon, argv[i], opt_l, opt_a, opt_R, opt_h, multi, 0) != 0)
			rc = 1;
	}
	return rc;
}

static int cmd_mkdir(cu_run_t *r, int argc, const char *const *argv)
{
	bool opt_p = false;
	int rc = 0;
	bool any = false;
	for (int i = 1; i < argc; i++) {
		if (argv[i][0] == '-' && argv[i][1] != '\0') {
			if (strchr(argv[i] + 1, 'p')) opt_p = true;
			continue;
		}
		any = true;
		char canon[CSG_VFS_PATH_MAX];
		int vrc = cu_resolve(r, argv[i], canon);
		if (vrc == CSG_VFS_OK)
			vrc = opt_p ? csg_vfs_mkdir_p(r->vfs, canon, CSG_VFS_DEFAULT_DIR_MODE)
			            : csg_vfs_mkdir(r->vfs, canon, CSG_VFS_DEFAULT_DIR_MODE);
		if (vrc != CSG_VFS_OK) {
			cu_buf_printf(&r->err, "mkdir: %s: %s\n", argv[i], csg_vfs_strerror(vrc));
			rc = 1;
		}
	}
	if (!any) {
		cu_buf_puts(&r->err, "mkdir: missing operand\n");
		return 1;
	}
	return rc;
}

static int cmd_rm(cu_run_t *r, int argc, const char *const *argv)
{
	bool opt_r = false, opt_f = false;
	int rc = 0;
	bool any = false;
	for (int i = 1; i < argc; i++) {
		if (argv[i][0] == '-' && argv[i][1] != '\0' && strcmp(argv[i], "--") != 0) {
			for (const char *p = argv[i] + 1; *p; p++) {
				if (*p == 'r' || *p == 'R') opt_r = true;
				else if (*p == 'f') opt_f = true;
			}
			continue;
		}
		if (strcmp(argv[i], "--") == 0) continue;
		any = true;
		char canon[CSG_VFS_PATH_MAX];
		int vrc = cu_resolve(r, argv[i], canon);
		if (vrc != CSG_VFS_OK) {
			if (!opt_f) {
				cu_buf_printf(&r->err, "rm: %s: %s\n", argv[i], csg_vfs_strerror(vrc));
				rc = 1;
			}
			continue;
		}
		if (strcmp(canon, "/") == 0) {
			cu_buf_puts(&r->err, "rm: refusing to remove '/'\n");
			rc = 1;
			continue;
		}
		csg_vfs_stat_t st;
		vrc = csg_vfs_lstat(r->vfs, canon, &st);
		if (vrc != CSG_VFS_OK) {
			if (!opt_f) {
				cu_buf_printf(&r->err, "rm: %s: %s\n", argv[i], csg_vfs_strerror(vrc));
				rc = 1;
			}
			continue;
		}
		if (st.is_dir) {
			if (!opt_r) {
				cu_buf_printf(&r->err, "rm: %s: Is a directory\n", argv[i]);
				rc = 1;
				continue;
			}
			vrc = csg_vfs_rm_rf(r->vfs, canon);
		} else {
			vrc = csg_vfs_unlink(r->vfs, canon);
		}
		if (vrc != CSG_VFS_OK && !opt_f) {
			cu_buf_printf(&r->err, "rm: %s: %s\n", argv[i], csg_vfs_strerror(vrc));
			rc = 1;
		}
	}
	if (!any && !opt_f) {
		cu_buf_puts(&r->err, "rm: missing operand\n");
		return 1;
	}
	return rc;
}

static int cmd_rmdir(cu_run_t *r, int argc, const char *const *argv)
{
	int rc = 0;
	for (int i = 1; i < argc; i++) {
		char canon[CSG_VFS_PATH_MAX];
		int vrc = cu_resolve(r, argv[i], canon);
		if (vrc == CSG_VFS_OK)
			vrc = csg_vfs_rmdir(r->vfs, canon);
		if (vrc != CSG_VFS_OK) {
			cu_buf_printf(&r->err, "rmdir: %s: %s\n", argv[i], csg_vfs_strerror(vrc));
			rc = 1;
		}
	}
	return rc;
}

static int cu_copy_rec(csg_dusk_vfs_t *vfs, const char *src, const char *dst, bool opt_r, int depth)
{
	if (depth > 32)
		return CSG_VFS_ERR_ELOOP;
	csg_vfs_stat_t st;
	int rc = csg_vfs_lstat(vfs, src, &st);
	if (rc != CSG_VFS_OK)
		return rc;
	if (!st.is_dir)
		return csg_vfs_copy(vfs, src, dst);
	if (!opt_r)
		return CSG_VFS_ERR_EISDIR;
	rc = csg_vfs_mkdir_p(vfs, dst, st.mode & CSG_VFS_PERM_MASK);
	if (rc != CSG_VFS_OK)
		return rc;
	csg_vfs_dirent_t *ents = NULL;
	size_t cnt = 0;
	rc = csg_vfs_readdir(vfs, src, &ents, &cnt);
	if (rc != CSG_VFS_OK)
		return rc;
	for (size_t i = 0; i < cnt; i++) {
		char ssub[CSG_VFS_PATH_MAX], dsub[CSG_VFS_PATH_MAX];
		cu_join(ssub, src, ents[i].name);
		cu_join(dsub, dst, ents[i].name);
		rc = cu_copy_rec(vfs, ssub, dsub, true, depth + 1);
		if (rc != CSG_VFS_OK)
			break;
	}
	csg_vfs_readdir_free(ents);
	return rc;
}

static int cmd_cp(cu_run_t *r, int argc, const char *const *argv)
{
	bool opt_r = false;
	const char *args[2] = { NULL, NULL };
	int npos = 0;
	for (int i = 1; i < argc; i++) {
		if (argv[i][0] == '-' && argv[i][1] != '\0') {
			if (strchr(argv[i] + 1, 'r') || strchr(argv[i] + 1, 'R')) opt_r = true;
			continue;
		}
		if (npos < 2) args[npos] = argv[i];
		npos++;
	}
	if (npos < 2) {
		cu_buf_puts(&r->err, "cp: missing file operand\n");
		return 1;
	}
	char src[CSG_VFS_PATH_MAX], dst[CSG_VFS_PATH_MAX];
	if (cu_resolve(r, args[0], src) != CSG_VFS_OK || cu_resolve(r, args[1], dst) != CSG_VFS_OK) {
		cu_buf_puts(&r->err, "cp: invalid path\n");
		return 1;
	}
	if (csg_vfs_is_dir(r->vfs, dst)) {
		char joined[CSG_VFS_PATH_MAX];
		cu_join(joined, dst, cu_basename_ptr(src));
		memcpy(dst, joined, strlen(joined) + 1u);
	}
	int vrc = cu_copy_rec(r->vfs, src, dst, opt_r, 0);
	if (vrc != CSG_VFS_OK) {
		cu_buf_printf(&r->err, "cp: %s\n", csg_vfs_strerror(vrc));
		return 1;
	}
	return 0;
}

static int cmd_mv(cu_run_t *r, int argc, const char *const *argv)
{
	if (argc < 3) {
		cu_buf_puts(&r->err, "mv: missing file operand\n");
		return 1;
	}
	char src[CSG_VFS_PATH_MAX], dst[CSG_VFS_PATH_MAX];
	if (cu_resolve(r, argv[1], src) != CSG_VFS_OK || cu_resolve(r, argv[2], dst) != CSG_VFS_OK) {
		cu_buf_puts(&r->err, "mv: invalid path\n");
		return 1;
	}
	if (csg_vfs_is_dir(r->vfs, dst)) {
		char joined[CSG_VFS_PATH_MAX];
		cu_join(joined, dst, cu_basename_ptr(src));
		memcpy(dst, joined, strlen(joined) + 1u);
	}
	int vrc = csg_vfs_rename(r->vfs, src, dst);
	if (vrc != CSG_VFS_OK) {
		cu_buf_printf(&r->err, "mv: %s\n", csg_vfs_strerror(vrc));
		return 1;
	}
	return 0;
}

static int cmd_touch(cu_run_t *r, int argc, const char *const *argv)
{
	if (argc < 2) {
		cu_buf_puts(&r->err, "touch: missing file operand\n");
		return 1;
	}
	int rc = 0;
	uint64_t now_ms = (r->cfg && r->cfg->now_sec ? r->cfg->now_sec : (uint64_t)time(NULL)) * 1000u;
	for (int i = 1; i < argc; i++) {
		char canon[CSG_VFS_PATH_MAX];
		int vrc = cu_resolve(r, argv[i], canon);
		if (vrc == CSG_VFS_OK) {
			if (csg_vfs_exists(r->vfs, canon))
				vrc = csg_vfs_utimes(r->vfs, canon, now_ms, now_ms);
			else
				vrc = csg_vfs_write_file(r->vfs, canon, "", 0, CSG_VFS_DEFAULT_FILE_MODE);
		}
		if (vrc != CSG_VFS_OK) {
			cu_buf_printf(&r->err, "touch: %s: %s\n", argv[i], csg_vfs_strerror(vrc));
			rc = 1;
		}
	}
	return rc;
}

static int cmd_chmod(cu_run_t *r, int argc, const char *const *argv)
{
	if (argc < 3) {
		cu_buf_puts(&r->err, "chmod: missing operand\n");
		return 1;
	}
	char *end = NULL;
	unsigned long mode = strtoul(argv[1], &end, 8);
	if (!end || *end != '\0' || mode > 07777ul) {
		cu_buf_printf(&r->err, "chmod: invalid mode: '%s'\n", argv[1]);
		return 1;
	}
	int rc = 0;
	for (int i = 2; i < argc; i++) {
		char canon[CSG_VFS_PATH_MAX];
		int vrc = cu_resolve(r, argv[i], canon);
		if (vrc == CSG_VFS_OK)
			vrc = csg_vfs_chmod(r->vfs, canon, (uint32_t)mode);
		if (vrc != CSG_VFS_OK) {
			cu_buf_printf(&r->err, "chmod: %s: %s\n", argv[i], csg_vfs_strerror(vrc));
			rc = 1;
		}
	}
	return rc;
}

static int cmd_stat(cu_run_t *r, int argc, const char *const *argv)
{
	if (argc < 2) {
		cu_buf_puts(&r->err, "stat: missing operand\n");
		return 1;
	}
	int rc = 0;
	for (int i = 1; i < argc; i++) {
		char canon[CSG_VFS_PATH_MAX];
		csg_vfs_stat_t st;
		int vrc = cu_resolve(r, argv[i], canon);
		if (vrc == CSG_VFS_OK)
			vrc = csg_vfs_lstat(r->vfs, canon, &st);
		if (vrc != CSG_VFS_OK) {
			cu_buf_printf(&r->err, "stat: %s: %s\n", argv[i], csg_vfs_strerror(vrc));
			rc = 1;
			continue;
		}
		const char *kind = st.is_dir ? "directory" : (st.is_symlink ? "symbolic link" : "regular file");
		cu_buf_printf(&r->out, "  File: %s\n  Size: %zu\tInode: %llu\tType: %s\nAccess: (%04o)\tUid: %u\tGid: %u\n",
		              argv[i], st.size, (unsigned long long)st.ino, kind,
		              st.mode & CSG_VFS_PERM_MASK, st.uid, st.gid);
	}
	return rc;
}

static int cmd_ln(cu_run_t *r, int argc, const char *const *argv)
{
	bool opt_s = false;
	const char *args[2] = { NULL, NULL };
	int npos = 0;
	for (int i = 1; i < argc; i++) {
		if (argv[i][0] == '-' && argv[i][1] != '\0') {
			if (strchr(argv[i] + 1, 's')) opt_s = true;
			continue;
		}
		if (npos < 2) args[npos] = argv[i];
		npos++;
	}
	if (npos < 2) {
		cu_buf_puts(&r->err, "ln: missing file operand\n");
		return 1;
	}
	char link_path[CSG_VFS_PATH_MAX];
	if (cu_resolve(r, args[1], link_path) != CSG_VFS_OK) {
		cu_buf_puts(&r->err, "ln: invalid link path\n");
		return 1;
	}
	int vrc;
	if (opt_s) {
		vrc = csg_vfs_symlink(r->vfs, args[0], link_path);
	} else {
		char src[CSG_VFS_PATH_MAX];
		if (cu_resolve(r, args[0], src) != CSG_VFS_OK) {
			cu_buf_puts(&r->err, "ln: invalid target path\n");
			return 1;
		}
		vrc = csg_vfs_copy(r->vfs, src, link_path);
	}
	if (vrc != CSG_VFS_OK) {
		cu_buf_printf(&r->err, "ln: %s\n", csg_vfs_strerror(vrc));
		return 1;
	}
	return 0;
}

static int cmd_readlink(cu_run_t *r, int argc, const char *const *argv)
{
	if (argc < 2) {
		cu_buf_puts(&r->err, "readlink: missing operand\n");
		return 1;
	}
	char canon[CSG_VFS_PATH_MAX], target[CSG_VFS_PATH_MAX];
	int vrc = cu_resolve(r, argv[1], canon);
	if (vrc == CSG_VFS_OK)
		vrc = csg_vfs_readlink(r->vfs, canon, target, sizeof(target));
	if (vrc != CSG_VFS_OK)
		return 1;
	cu_buf_printf(&r->out, "%s\n", target);
	return 0;
}

static void cu_tree_walk(cu_run_t *r, const char *canon, const char *prefix, int depth, size_t *dirs, size_t *files)
{
	if (depth > 32)
		return;
	csg_vfs_dirent_t *ents = NULL;
	size_t cnt = 0;
	if (csg_vfs_readdir(r->vfs, canon, &ents, &cnt) != CSG_VFS_OK)
		return;
	if (cnt > 1u)
		qsort(ents, cnt, sizeof(*ents), cu_cmp_dirent);
	for (size_t i = 0; i < cnt; i++) {
		bool last = (i + 1u == cnt);
		cu_buf_printf(&r->out, "%s%s %s\n", prefix, last ? "`--" : "|--", ents[i].name);
		if (ents[i].is_dir) {
			(*dirs)++;
			char sub[CSG_VFS_PATH_MAX];
			cu_join(sub, canon, ents[i].name);
			char npref[512];
			snprintf(npref, sizeof(npref), "%s%s", prefix, last ? "    " : "|   ");
			cu_tree_walk(r, sub, npref, depth + 1, dirs, files);
		} else {
			(*files)++;
		}
	}
	csg_vfs_readdir_free(ents);
}

static int cmd_tree(cu_run_t *r, int argc, const char *const *argv)
{
	const char *arg = argc > 1 ? argv[1] : ".";
	char canon[CSG_VFS_PATH_MAX];
	if (cu_resolve(r, arg, canon) != CSG_VFS_OK || !csg_vfs_is_dir(r->vfs, canon)) {
		cu_buf_printf(&r->err, "tree: %s: No such directory\n", arg);
		return 1;
	}
	cu_buf_printf(&r->out, "%s\n", arg);
	size_t dirs = 0, files = 0;
	cu_tree_walk(r, canon, "", 0, &dirs, &files);
	cu_buf_printf(&r->out, "\n%zu directories, %zu files\n", dirs, files);
	return 0;
}

static void cu_find_walk(cu_run_t *r, const char *canon, const char *label,
                         const char *name_pat, char type_filter, int max_depth, int depth)
{
	const char *base = cu_basename_ptr(canon);
	if (strcmp(canon, "/") == 0) base = "/";
	bool is_dir = csg_vfs_is_dir(r->vfs, canon);
	bool type_ok = (type_filter == '\0') ||
	               (type_filter == 'd' && is_dir) ||
	               (type_filter == 'f' && !is_dir && csg_vfs_is_file(r->vfs, canon)) ||
	               (type_filter == 'l' && csg_vfs_is_symlink(r->vfs, canon));
	bool name_ok = (!name_pat || cu_glob_match(name_pat, base));
	if (type_ok && name_ok)
		cu_buf_printf(&r->out, "%s\n", label);

	if (!is_dir || (max_depth >= 0 && depth >= max_depth) || depth >= 32)
		return;
	csg_vfs_dirent_t *ents = NULL;
	size_t cnt = 0;
	if (csg_vfs_readdir(r->vfs, canon, &ents, &cnt) != CSG_VFS_OK)
		return;
	if (cnt > 1u)
		qsort(ents, cnt, sizeof(*ents), cu_cmp_dirent);
	for (size_t i = 0; i < cnt; i++) {
		char sub[CSG_VFS_PATH_MAX], slabel[CSG_VFS_PATH_MAX];
		cu_join(sub, canon, ents[i].name);
		if (strcmp(label, "/") == 0)
			snprintf(slabel, sizeof(slabel), "/%s", ents[i].name);
		else
			snprintf(slabel, sizeof(slabel), "%s/%s", label, ents[i].name);
		cu_find_walk(r, sub, slabel, name_pat, type_filter, max_depth, depth + 1);
	}
	csg_vfs_readdir_free(ents);
}

static int cmd_find(cu_run_t *r, int argc, const char *const *argv)
{
	const char *root = ".";
	int i = 1;
	if (i < argc && argv[i][0] != '-')
		root = argv[i++];
	const char *name_pat = NULL;
	char type_filter = '\0';
	int max_depth = -1;
	while (i < argc) {
		if (strcmp(argv[i], "-name") == 0 && i + 1 < argc) {
			name_pat = argv[++i];
		} else if (strcmp(argv[i], "-type") == 0 && i + 1 < argc) {
			type_filter = argv[++i][0];
		} else if (strcmp(argv[i], "-maxdepth") == 0 && i + 1 < argc) {
			max_depth = atoi(argv[++i]);
		}
		i++;
	}
	char canon[CSG_VFS_PATH_MAX];
	if (cu_resolve(r, root, canon) != CSG_VFS_OK || !csg_vfs_exists(r->vfs, canon)) {
		cu_buf_printf(&r->err, "find: '%s': No such file or directory\n", root);
		return 1;
	}
	cu_find_walk(r, canon, root, name_pat, type_filter, max_depth, 0);
	return 0;
}

static int cmd_basename(cu_run_t *r, int argc, const char *const *argv)
{
	if (argc < 2) {
		cu_buf_puts(&r->err, "basename: missing operand\n");
		return 1;
	}
	char tmp[CSG_VFS_PATH_MAX];
	strncpy(tmp, argv[1], sizeof(tmp) - 1u);
	tmp[sizeof(tmp) - 1u] = '\0';
	size_t n = strlen(tmp);
	while (n > 1u && tmp[n - 1u] == '/')
		tmp[--n] = '\0';
	const char *base = (strcmp(tmp, "/") == 0) ? "/" : cu_basename_ptr(tmp);
	size_t blen = strlen(base);
	if (argc >= 3) {
		size_t slen = strlen(argv[2]);
		if (slen > 0 && slen < blen && strcmp(base + blen - slen, argv[2]) == 0)
			blen -= slen;
	}
	cu_buf_append(&r->out, base, blen);
	cu_buf_putc(&r->out, '\n');
	return 0;
}

static int cmd_dirname(cu_run_t *r, int argc, const char *const *argv)
{
	if (argc < 2) {
		cu_buf_puts(&r->err, "dirname: missing operand\n");
		return 1;
	}
	char tmp[CSG_VFS_PATH_MAX];
	strncpy(tmp, argv[1], sizeof(tmp) - 1u);
	tmp[sizeof(tmp) - 1u] = '\0';
	size_t n = strlen(tmp);
	while (n > 1u && tmp[n - 1u] == '/')
		tmp[--n] = '\0';
	char *slash = strrchr(tmp, '/');
	if (!slash) {
		cu_buf_puts(&r->out, ".\n");
	} else if (slash == tmp) {
		cu_buf_puts(&r->out, "/\n");
	} else {
		*slash = '\0';
		cu_buf_printf(&r->out, "%s\n", tmp);
	}
	return 0;
}

static int cmd_realpath(cu_run_t *r, int argc, const char *const *argv)
{
	if (argc < 2) {
		cu_buf_puts(&r->err, "realpath: missing operand\n");
		return 1;
	}
	int rc = 0;
	for (int i = 1; i < argc; i++) {
		char joined[CSG_VFS_PATH_MAX], realp[CSG_VFS_PATH_MAX];
		int vrc = cu_resolve(r, argv[i], joined);
		if (vrc == CSG_VFS_OK) {
			if (csg_vfs_realpath(r->vfs, joined, realp, sizeof(realp)) == CSG_VFS_OK)
				cu_buf_printf(&r->out, "%s\n", realp);
			else
				cu_buf_printf(&r->out, "%s\n", joined);
		} else {
			cu_buf_printf(&r->err, "realpath: %s: %s\n", argv[i], csg_vfs_strerror(vrc));
			rc = 1;
		}
	}
	return rc;
}

/* ---- Input reader helper (file or stdin) ---- */

static bool cu_read_input(cu_run_t *r, const char *path, char **out_buf, size_t *out_len)
{
	if (!path || strcmp(path, "-") == 0) {
		*out_buf = cu_strndup(r->stdin_buf ? r->stdin_buf : "", r->stdin_len);
		*out_len = r->stdin_len;
		return true;
	}
	char canon[CSG_VFS_PATH_MAX];
	if (cu_resolve(r, path, canon) != CSG_VFS_OK) {
		cu_buf_printf(&r->err, "%s: invalid path\n", path);
		return false;
	}
	uint8_t *raw = NULL;
	size_t len = 0;
	int vrc = csg_vfs_read_file(r->vfs, canon, &raw, &len);
	if (vrc != CSG_VFS_OK) {
		cu_buf_printf(&r->err, "%s: %s\n", path, csg_vfs_strerror(vrc));
		return false;
	}
	char *txt = (char *)malloc(len + 1u);
	if (!txt) {
		free(raw);
		return false;
	}
	if (len > 0) memcpy(txt, raw, len);
	txt[len] = '\0';
	free(raw);
	*out_buf = txt;
	*out_len = len;
	return true;
}

/* ---- Text / stream commands ---- */

static int cmd_cat(cu_run_t *r, int argc, const char *const *argv)
{
	bool opt_n = false;
	int first = argc;
	for (int i = 1; i < argc; i++) {
		if (strcmp(argv[i], "-n") == 0) opt_n = true;
		else { first = i; break; }
	}
	size_t lno = 1;
	int rc = 0;
	int count = (first < argc) ? (argc - first) : 1;
	for (int k = 0; k < count; k++) {
		const char *p = (first < argc) ? argv[first + k] : "-";
		char *buf = NULL;
		size_t len = 0;
		if (!cu_read_input(r, p, &buf, &len)) { rc = 1; continue; }
		if (!opt_n) {
			cu_buf_append(&r->out, buf, len);
		} else {
			size_t start = 0;
			for (size_t i = 0; i < len; i++) {
				if (buf[i] == '\n') {
					cu_buf_printf(&r->out, "%6zu\t", lno++);
					cu_buf_append(&r->out, buf + start, i - start + 1u);
					start = i + 1u;
				}
			}
			if (start < len) {
				cu_buf_printf(&r->out, "%6zu\t", lno++);
				cu_buf_append(&r->out, buf + start, len - start);
			}
		}
		free(buf);
	}
	return rc;
}

static int cmd_head(cu_run_t *r, int argc, const char *const *argv)
{
	int n = 10;
	const char *file = NULL;
	for (int i = 1; i < argc; i++) {
		if (strcmp(argv[i], "-n") == 0 && i + 1 < argc) n = atoi(argv[++i]);
		else if (argv[i][0] == '-' && isdigit((unsigned char)argv[i][1])) n = atoi(argv[i] + 1);
		else file = argv[i];
	}
	if (n < 0) n = 0;
	char *buf = NULL;
	size_t len = 0;
	if (!cu_read_input(r, file, &buf, &len)) return 1;
	int seen = 0;
	for (size_t i = 0; i < len && seen < n; i++) {
		cu_buf_putc(&r->out, buf[i]);
		if (buf[i] == '\n') seen++;
	}
	free(buf);
	return 0;
}

static int cmd_tail(cu_run_t *r, int argc, const char *const *argv)
{
	int n = 10;
	const char *file = NULL;
	for (int i = 1; i < argc; i++) {
		if (strcmp(argv[i], "-n") == 0 && i + 1 < argc) n = atoi(argv[++i]);
		else if (argv[i][0] == '-' && isdigit((unsigned char)argv[i][1])) n = atoi(argv[i] + 1);
		else file = argv[i];
	}
	if (n <= 0) return 0;
	char *buf = NULL;
	size_t len = 0;
	if (!cu_read_input(r, file, &buf, &len)) return 1;
	cu_lines_t lines;
	cu_split_lines(buf, len, &lines);
	size_t start = lines.count > (size_t)n ? lines.count - (size_t)n : 0;
	for (size_t i = start; i < lines.count; i++)
		cu_buf_printf(&r->out, "%s\n", lines.items[i]);
	cu_lines_free(&lines);
	free(buf);
	return 0;
}

static int cmd_wc(cu_run_t *r, int argc, const char *const *argv)
{
	bool opt_l = false, opt_w = false, opt_c = false;
	const char *file = NULL;
	for (int i = 1; i < argc; i++) {
		if (argv[i][0] == '-' && argv[i][1] != '\0') {
			for (const char *p = argv[i] + 1; *p; p++) {
				if (*p == 'l') opt_l = true;
				else if (*p == 'w') opt_w = true;
				else if (*p == 'c') opt_c = true;
			}
		} else {
			file = argv[i];
		}
	}
	bool all = (!opt_l && !opt_w && !opt_c);
	char *buf = NULL;
	size_t len = 0;
	if (!cu_read_input(r, file, &buf, &len)) return 1;
	size_t lc = 0, wc = 0;
	bool in_w = false;
	for (size_t i = 0; i < len; i++) {
		if (buf[i] == '\n') lc++;
		if (isspace((unsigned char)buf[i])) in_w = false;
		else if (!in_w) { wc++; in_w = true; }
	}
	free(buf);
	bool sp = false;
	if (all || opt_l) { cu_buf_printf(&r->out, "%zu", lc); sp = true; }
	if (all || opt_w) { cu_buf_printf(&r->out, "%s%zu", sp ? " " : "", wc); sp = true; }
	if (all || opt_c) { cu_buf_printf(&r->out, "%s%zu", sp ? " " : "", len); }
	if (file) cu_buf_printf(&r->out, " %s", file);
	cu_buf_putc(&r->out, '\n');
	return 0;
}

static int cu_grep_one(cu_run_t *r, const char *label, const char *pat,
                       const char *buf, size_t len,
                       bool opt_i, bool opt_n, bool opt_v, bool opt_E, bool opt_c, bool opt_l,
                       bool show_label, size_t *total_matches)
{
	cu_lines_t lines;
	cu_split_lines(buf, len, &lines);
	size_t hits = 0;
	for (size_t i = 0; i < lines.count; i++) {
		bool matched;
		if (opt_E)
			matched = cu_rx_search(pat, lines.items[i], opt_i, NULL, NULL);
		else if (opt_i)
			matched = cu_contains_ci(lines.items[i], pat);
		else
			matched = (strstr(lines.items[i], pat) != NULL);
		if (opt_v) matched = !matched;
		if (!matched) continue;
		hits++;
		if (opt_l) {
			cu_buf_printf(&r->out, "%s\n", label);
			break;
		}
		if (!opt_c) {
			if (show_label) cu_buf_printf(&r->out, "%s:", label);
			if (opt_n) cu_buf_printf(&r->out, "%zu:", i + 1u);
			cu_buf_printf(&r->out, "%s\n", lines.items[i]);
		}
	}
	if (opt_c && !opt_l) {
		if (show_label) cu_buf_printf(&r->out, "%s:", label);
		cu_buf_printf(&r->out, "%zu\n", hits);
	}
	*total_matches += hits;
	cu_lines_free(&lines);
	return 0;
}

static void cu_grep_rec(cu_run_t *r, const char *canon, const char *label, const char *pat,
                        bool opt_i, bool opt_n, bool opt_v, bool opt_E, bool opt_c, bool opt_l,
                        size_t *total_matches, int depth)
{
	if (depth > 32) return;
	if (!csg_vfs_is_dir(r->vfs, canon)) {
		uint8_t *raw = NULL;
		size_t len = 0;
		if (csg_vfs_read_file(r->vfs, canon, &raw, &len) == CSG_VFS_OK) {
			cu_grep_one(r, label, pat, (const char *)raw, len,
			            opt_i, opt_n, opt_v, opt_E, opt_c, opt_l, true, total_matches);
			free(raw);
		}
		return;
	}
	csg_vfs_dirent_t *ents = NULL;
	size_t cnt = 0;
	if (csg_vfs_readdir(r->vfs, canon, &ents, &cnt) != CSG_VFS_OK)
		return;
	if (cnt > 1u) qsort(ents, cnt, sizeof(*ents), cu_cmp_dirent);
	for (size_t i = 0; i < cnt; i++) {
		char sub[CSG_VFS_PATH_MAX], slabel[CSG_VFS_PATH_MAX];
		cu_join(sub, canon, ents[i].name);
		cu_join(slabel, label, ents[i].name);
		cu_grep_rec(r, sub, slabel, pat, opt_i, opt_n, opt_v, opt_E, opt_c, opt_l, total_matches, depth + 1);
	}
	csg_vfs_readdir_free(ents);
}

static int cmd_grep(cu_run_t *r, int argc, const char *const *argv)
{
	bool opt_i = false, opt_n = false, opt_r = false, opt_v = false;
	bool opt_E = false, opt_c = false, opt_l = false;
	const char *pat = NULL;
	int first_file = argc;
	for (int i = 1; i < argc; i++) {
		if (!pat && argv[i][0] == '-' && argv[i][1] != '\0') {
			for (const char *p = argv[i] + 1; *p; p++) {
				if (*p == 'i') opt_i = true;
				else if (*p == 'n') opt_n = true;
				else if (*p == 'r' || *p == 'R') opt_r = true;
				else if (*p == 'v') opt_v = true;
				else if (*p == 'E') opt_E = true;
				else if (*p == 'c') opt_c = true;
				else if (*p == 'l') opt_l = true;
			}
		} else if (!pat) {
			pat = argv[i];
		} else {
			first_file = i;
			break;
		}
	}
	if (!pat) {
		cu_buf_puts(&r->err, "grep: missing pattern\n");
		return 2;
	}
	size_t total = 0;
	if (first_file >= argc) {
		char *buf = cu_strndup(r->stdin_buf ? r->stdin_buf : "", r->stdin_len);
		cu_grep_one(r, "(standard input)", pat, buf, r->stdin_len,
		            opt_i, opt_n, opt_v, opt_E, opt_c, opt_l, false, &total);
		free(buf);
		return total > 0 ? 0 : 1;
	}
	bool multi = (argc - first_file) > 1 || opt_r;
	for (int i = first_file; i < argc; i++) {
		char canon[CSG_VFS_PATH_MAX];
		if (cu_resolve(r, argv[i], canon) != CSG_VFS_OK) {
			cu_buf_printf(&r->err, "grep: %s: invalid path\n", argv[i]);
			continue;
		}
		if (opt_r && csg_vfs_is_dir(r->vfs, canon)) {
			cu_grep_rec(r, canon, argv[i], pat, opt_i, opt_n, opt_v, opt_E, opt_c, opt_l, &total, 0);
		} else {
			uint8_t *raw = NULL;
			size_t len = 0;
			int vrc = csg_vfs_read_file(r->vfs, canon, &raw, &len);
			if (vrc != CSG_VFS_OK) {
				cu_buf_printf(&r->err, "grep: %s: %s\n", argv[i], csg_vfs_strerror(vrc));
				continue;
			}
			cu_grep_one(r, argv[i], pat, (const char *)raw, len,
			            opt_i, opt_n, opt_v, opt_E, opt_c, opt_l, multi, &total);
			free(raw);
		}
	}
	return total > 0 ? 0 : 1;
}

static int cmd_sed(cu_run_t *r, int argc, const char *const *argv)
{
	bool opt_n = false;
	const char *script = NULL;
	const char *file = NULL;
	for (int i = 1; i < argc; i++) {
		if (strcmp(argv[i], "-n") == 0) opt_n = true;
		else if (!script) script = argv[i];
		else if (!file) file = argv[i];
	}
	if (!script) {
		cu_buf_puts(&r->err, "sed: missing script\n");
		return 1;
	}
	char *buf = NULL;
	size_t len = 0;
	if (!cu_read_input(r, file, &buf, &len)) return 1;
	cu_lines_t lines;
	cu_split_lines(buf, len, &lines);
	free(buf);

	/* Parse optional address (/pat/ or line N), then command: s/a/b/[g], d, p */
	const char *p = script;
	while (*p == ' ') p++;
	char *addr_pat = NULL;
	size_t addr_line = 0;
	if (*p == '/') {
		p++;
		const char *end = strchr(p, '/');
		if (end) { addr_pat = cu_strndup(p, (size_t)(end - p)); p = end + 1; }
	} else if (isdigit((unsigned char)*p)) {
		addr_line = (size_t)strtoull(p, (char **)&p, 10);
	}
	while (*p == ' ') p++;

	bool is_sub = (*p == 's' && p[1] != '\0');
	bool is_del = (*p == 'd');
	bool is_print = (*p == 'p');
	char *sub_pat = NULL, *sub_rep = NULL;
	bool sub_global = false, sub_print = false;
	if (is_sub) {
		char delim = p[1];
		const char *s1 = p + 2;
		const char *s2 = strchr(s1, delim);
		if (s2) {
			const char *s3 = strchr(s2 + 1, delim);
			if (s3) {
				sub_pat = cu_strndup(s1, (size_t)(s2 - s1));
				sub_rep = cu_strndup(s2 + 1, (size_t)(s3 - (s2 + 1)));
				for (const char *fl = s3 + 1; *fl; fl++) {
					if (*fl == 'g') sub_global = true;
					else if (*fl == 'p') sub_print = true;
				}
			}
		}
	}

	for (size_t i = 0; i < lines.count; i++) {
		const char *line = lines.items[i];
		bool selected = true;
		if (addr_pat) selected = cu_rx_search(addr_pat, line, false, NULL, NULL);
		else if (addr_line > 0) selected = (i + 1u == addr_line);

		if (is_del && selected)
			continue;
		if (is_print && selected) {
			cu_buf_printf(&r->out, "%s\n", line);
			if (!opt_n) cu_buf_printf(&r->out, "%s\n", line);
			continue;
		}
		if (is_sub && sub_pat && sub_rep && selected) {
			cu_buf_t outl = {0};
			const char *cur = line;
			bool changed = false;
			bool prev_nonempty_end = false;
			for (;;) {
				size_t ms = 0, ml = 0;
				if (!cu_rx_search(sub_pat, cur, false, &ms, &ml)) {
					cu_buf_puts(&outl, cur);
					break;
				}
				/* POSIX sed: after a non-empty match, skip a 0-length match at the same boundary. */
				if (prev_nonempty_end && ms == 0 && ml == 0) {
					if (*cur == '\0') break;
					cu_buf_putc(&outl, *cur);
					cur++;
					prev_nonempty_end = false;
					continue;
				}
				cu_buf_append(&outl, cur, ms);
				cu_buf_puts(&outl, sub_rep);
				changed = true;
				if (ml == 0) {
					if (cur[ms] == '\0') break;
					cu_buf_putc(&outl, cur[ms]);
					cur += ms + 1u;
					prev_nonempty_end = false;
				} else {
					cur += ms + ml;
					prev_nonempty_end = true;
				}
				if (!sub_global) {
					cu_buf_puts(&outl, cur);
					break;
				}
			}
			if (!opt_n || (sub_print && changed))
				cu_buf_printf(&r->out, "%s\n", outl.data ? outl.data : "");
			cu_buf_free(&outl);
		} else if (!opt_n) {
			cu_buf_printf(&r->out, "%s\n", line);
		}
	}

	free(addr_pat);
	free(sub_pat);
	free(sub_rep);
	cu_lines_free(&lines);
	return 0;
}

static void cu_awk_split_fields(const char *line, char fs, bool ws_mode, cu_lines_t *fields)
{
	memset(fields, 0, sizeof(*fields));
	if (ws_mode) {
		const char *p = line;
		while (*p) {
			while (*p == ' ' || *p == '\t') p++;
			if (!*p) break;
			const char *s = p;
			while (*p && *p != ' ' && *p != '\t') p++;
			cu_lines_push(fields, s, (size_t)(p - s));
		}
	} else {
		const char *s = line;
		for (const char *p = line; ; p++) {
			if (*p == fs || *p == '\0') {
				cu_lines_push(fields, s, (size_t)(p - s));
				if (*p == '\0') break;
				s = p + 1;
			}
		}
	}
}

static void cu_awk_exec_print(cu_run_t *r, const char *action, const char *line,
                              const cu_lines_t *fields, size_t nr, size_t nf)
{
	const char *p = strstr(action, "print");
	if (!p) return;
	p += 5;
	while (*p == ' ' || *p == '\t') p++;
	if (*p == '\0' || *p == '}' || *p == ';') {
		cu_buf_printf(&r->out, "%s\n", line);
		return;
	}
	bool first = true;
	while (*p && *p != '}' && *p != ';') {
		while (*p == ' ' || *p == '\t') p++;
		if (!first) cu_buf_putc(&r->out, ' ');
		first = false;
		if (*p == '"') {
			p++;
			while (*p && *p != '"') {
				if (*p == '\\' && p[1]) {
					p++;
					if (*p == 'n') cu_buf_putc(&r->out, '\n');
					else if (*p == 't') cu_buf_putc(&r->out, '\t');
					else cu_buf_putc(&r->out, *p);
				} else {
					cu_buf_putc(&r->out, *p);
				}
				p++;
			}
			if (*p == '"') p++;
		} else if (*p == '$') {
			p++;
			if (strncmp(p, "NF", 2u) == 0) {
				p += 2;
				if (nf > 0 && nf <= fields->count) cu_buf_puts(&r->out, fields->items[nf - 1u]);
			} else {
				unsigned long idx = strtoul(p, (char **)&p, 10);
				if (idx == 0) cu_buf_puts(&r->out, line);
				else if (idx <= fields->count) cu_buf_puts(&r->out, fields->items[idx - 1u]);
			}
		} else if (strncmp(p, "NR", 2u) == 0) {
			p += 2;
			cu_buf_printf(&r->out, "%zu", nr);
		} else if (strncmp(p, "NF", 2u) == 0) {
			p += 2;
			cu_buf_printf(&r->out, "%zu", nf);
		} else {
			while (*p && *p != ',' && *p != '}' && *p != ';' && *p != ' ') {
				cu_buf_putc(&r->out, *p++);
			}
		}
		while (*p == ' ' || *p == '\t') p++;
		if (*p == ',') p++;
	}
	cu_buf_putc(&r->out, '\n');
}

static int cmd_awk(cu_run_t *r, int argc, const char *const *argv)
{
	char fs = ' ';
	bool ws_mode = true;
	const char *prog = NULL;
	const char *file = NULL;
	for (int i = 1; i < argc; i++) {
		if (strcmp(argv[i], "-F") == 0 && i + 1 < argc) {
			fs = argv[++i][0];
			ws_mode = (fs == ' ');
		} else if (strncmp(argv[i], "-F", 2u) == 0 && argv[i][2] != '\0') {
			fs = argv[i][2];
			ws_mode = (fs == ' ');
		} else if (!prog) {
			prog = argv[i];
		} else if (!file) {
			file = argv[i];
		}
	}
	if (!prog) {
		cu_buf_puts(&r->err, "awk: missing program\n");
		return 1;
	}
	char *buf = NULL;
	size_t len = 0;
	if (!cu_read_input(r, file, &buf, &len)) return 1;
	cu_lines_t lines;
	cu_split_lines(buf, len, &lines);
	free(buf);

	/* Extract optional BEGIN {...}, END {...}, and main /pat/ {...} */
	const char *begin_p = strstr(prog, "BEGIN");
	const char *end_p = strstr(prog, "END");
	if (begin_p) {
		const char *lb = strchr(begin_p, '{');
		const char *rb = lb ? strchr(lb, '}') : NULL;
		if (lb && rb) {
			char *act = cu_strndup(lb + 1, (size_t)(rb - lb - 1));
			cu_lines_t empty = {0};
			cu_awk_exec_print(r, act, "", &empty, 0, 0);
			free(act);
		}
	}

	char *pat = NULL;
	const char *main_act = NULL;
	const char *p = prog;
	while (*p) {
		while (*p == ' ' || *p == '\t' || *p == '\n') p++;
		if (strncmp(p, "BEGIN", 5u) == 0 || strncmp(p, "END", 3u) == 0) {
			const char *rb = strchr(p, '}');
			if (!rb) break;
			p = rb + 1;
			continue;
		}
		if (*p == '/') {
			p++;
			const char *e = strchr(p, '/');
			if (e) { free(pat); pat = cu_strndup(p, (size_t)(e - p)); p = e + 1; }
		}
		while (*p == ' ' || *p == '\t') p++;
		if (*p == '{') {
			const char *rb = strchr(p, '}');
			if (rb) { main_act = p + 1; break; }
		}
		if (*p) p++;
	}

	char *act_copy = NULL;
	if (main_act) {
		const char *rb = strchr(main_act, '}');
		act_copy = cu_strndup(main_act, rb ? (size_t)(rb - main_act) : strlen(main_act));
	}

	for (size_t i = 0; i < lines.count; i++) {
		if (pat && !cu_rx_search(pat, lines.items[i], false, NULL, NULL))
			continue;
		cu_lines_t fields;
		cu_awk_split_fields(lines.items[i], fs, ws_mode, &fields);
		cu_awk_exec_print(r, act_copy ? act_copy : "print $0", lines.items[i], &fields, i + 1u, fields.count);
		cu_lines_free(&fields);
	}

	if (end_p) {
		const char *lb = strchr(end_p, '{');
		const char *rb = lb ? strchr(lb, '}') : NULL;
		if (lb && rb) {
			char *act = cu_strndup(lb + 1, (size_t)(rb - lb - 1));
			cu_lines_t empty = {0};
			cu_awk_exec_print(r, act, "", &empty, lines.count, 0);
			free(act);
		}
	}

	free(act_copy);
	free(pat);
	cu_lines_free(&lines);
	return 0;
}

static bool g_sort_rev = false;
static bool g_sort_num = false;

static int cu_sort_cmp(const void *a, const void *b)
{
	const char *sa = *(const char *const *)a;
	const char *sb = *(const char *const *)b;
	int c;
	if (g_sort_num) {
		double da = strtod(sa, NULL);
		double db = strtod(sb, NULL);
		c = (da < db) ? -1 : (da > db ? 1 : strcmp(sa, sb));
	} else {
		c = strcmp(sa, sb);
	}
	return g_sort_rev ? -c : c;
}

static int cmd_sort(cu_run_t *r, int argc, const char *const *argv)
{
	bool opt_r = false, opt_n = false, opt_u = false;
	const char *file = NULL;
	for (int i = 1; i < argc; i++) {
		if (argv[i][0] == '-' && argv[i][1] != '\0') {
			for (const char *p = argv[i] + 1; *p; p++) {
				if (*p == 'r') opt_r = true;
				else if (*p == 'n') opt_n = true;
				else if (*p == 'u') opt_u = true;
			}
		} else {
			file = argv[i];
		}
	}
	char *buf = NULL;
	size_t len = 0;
	if (!cu_read_input(r, file, &buf, &len)) return 1;
	cu_lines_t lines;
	cu_split_lines(buf, len, &lines);
	free(buf);
	g_sort_rev = opt_r;
	g_sort_num = opt_n;
	if (lines.count > 1u)
		qsort(lines.items, lines.count, sizeof(*lines.items), cu_sort_cmp);
	for (size_t i = 0; i < lines.count; i++) {
		if (opt_u && i > 0 && strcmp(lines.items[i], lines.items[i - 1u]) == 0)
			continue;
		cu_buf_printf(&r->out, "%s\n", lines.items[i]);
	}
	cu_lines_free(&lines);
	return 0;
}

static int cmd_uniq(cu_run_t *r, int argc, const char *const *argv)
{
	bool opt_c = false, opt_d = false, opt_u = false;
	const char *file = NULL;
	for (int i = 1; i < argc; i++) {
		if (argv[i][0] == '-' && argv[i][1] != '\0') {
			for (const char *p = argv[i] + 1; *p; p++) {
				if (*p == 'c') opt_c = true;
				else if (*p == 'd') opt_d = true;
				else if (*p == 'u') opt_u = true;
			}
		} else {
			file = argv[i];
		}
	}
	char *buf = NULL;
	size_t len = 0;
	if (!cu_read_input(r, file, &buf, &len)) return 1;
	cu_lines_t lines;
	cu_split_lines(buf, len, &lines);
	free(buf);
	size_t i = 0;
	while (i < lines.count) {
		size_t j = i + 1u;
		while (j < lines.count && strcmp(lines.items[j], lines.items[i]) == 0)
			j++;
		size_t run = j - i;
		bool emit = (!opt_d && !opt_u) || (opt_d && run > 1u) || (opt_u && run == 1u);
		if (emit) {
			if (opt_c) cu_buf_printf(&r->out, "%7zu %s\n", run, lines.items[i]);
			else cu_buf_printf(&r->out, "%s\n", lines.items[i]);
		}
		i = j;
	}
	cu_lines_free(&lines);
	return 0;
}

static int cmd_cut(cu_run_t *r, int argc, const char *const *argv)
{
	char delim = '\t';
	const char *flist = NULL;
	const char *file = NULL;
	for (int i = 1; i < argc; i++) {
		if (strcmp(argv[i], "-d") == 0 && i + 1 < argc) delim = argv[++i][0];
		else if (strncmp(argv[i], "-d", 2u) == 0 && argv[i][2]) delim = argv[i][2];
		else if (strcmp(argv[i], "-f") == 0 && i + 1 < argc) flist = argv[++i];
		else if (strncmp(argv[i], "-f", 2u) == 0 && argv[i][2]) flist = argv[i] + 2;
		else file = argv[i];
	}
	if (!flist) {
		cu_buf_puts(&r->err, "cut: missing -f field list\n");
		return 1;
	}
	bool want[128] = {false};
	const char *p = flist;
	while (*p) {
		int a = atoi(p);
		while (isdigit((unsigned char)*p)) p++;
		int b = a;
		if (*p == '-') {
			p++;
			b = isdigit((unsigned char)*p) ? atoi(p) : 127;
			while (isdigit((unsigned char)*p)) p++;
		}
		if (a < 1) a = 1;
		if (b > 127) b = 127;
		for (int k = a; k <= b; k++) want[k] = true;
		if (*p == ',') p++;
	}
	char *buf = NULL;
	size_t len = 0;
	if (!cu_read_input(r, file, &buf, &len)) return 1;
	cu_lines_t lines;
	cu_split_lines(buf, len, &lines);
	free(buf);
	for (size_t i = 0; i < lines.count; i++) {
		cu_lines_t fields;
		cu_awk_split_fields(lines.items[i], delim, false, &fields);
		bool first = true;
		for (size_t k = 0; k < fields.count && k < 127u; k++) {
			if (!want[k + 1u]) continue;
			if (!first) cu_buf_putc(&r->out, delim);
			first = false;
			cu_buf_puts(&r->out, fields.items[k]);
		}
		cu_buf_putc(&r->out, '\n');
		cu_lines_free(&fields);
	}
	cu_lines_free(&lines);
	return 0;
}

static size_t cu_tr_expand_set(const char *src, char *dst, size_t cap)
{
	size_t out = 0;
	for (size_t i = 0; src[i] != '\0' && out < cap; i++) {
		unsigned char c = (unsigned char)src[i];
		if (c == '\\' && src[i + 1] != '\0') {
			i++;
			if (src[i] == 'n') c = '\n';
			else if (src[i] == 't') c = '\t';
			else if (src[i] == 'r') c = '\r';
			else c = (unsigned char)src[i];
			dst[out++] = (char)c;
			continue;
		}
		if (src[i + 1] == '-' && src[i + 2] != '\0') {
			unsigned char end = (unsigned char)src[i + 2];
			if (c <= end) {
				for (unsigned int ch = c; ch <= end && out < cap; ch++)
					dst[out++] = (char)ch;
				i += 2;
				continue;
			}
		}
		dst[out++] = (char)c;
	}
	return out;
}

static int cmd_tr(cu_run_t *r, int argc, const char *const *argv)
{
	bool opt_d = false;
	const char *s1 = NULL, *s2 = NULL;
	for (int i = 1; i < argc; i++) {
		if (strcmp(argv[i], "-d") == 0) opt_d = true;
		else if (!s1) s1 = argv[i];
		else if (!s2) s2 = argv[i];
	}
	if (!s1 || (!opt_d && !s2)) {
		cu_buf_puts(&r->err, "tr: missing operand\n");
		return 1;
	}
	char set1[512];
	char set2[512];
	size_t s1l = cu_tr_expand_set(s1, set1, sizeof(set1));
	size_t s2l = opt_d ? 0u : cu_tr_expand_set(s2, set2, sizeof(set2));
	if (!opt_d && s2l == 0u) {
		cu_buf_puts(&r->err, "tr: when not truncating set1, string2 must be non-empty\n");
		return 1;
	}
	for (size_t i = 0; i < r->stdin_len; i++) {
		char c = r->stdin_buf[i];
		size_t idx = s1l;
		for (size_t j = 0; j < s1l; j++) {
			if (set1[j] == c) { idx = j; break; }
		}
		if (opt_d) {
			if (idx == s1l) cu_buf_putc(&r->out, c);
		} else {
			if (idx < s1l) {
				cu_buf_putc(&r->out, idx < s2l ? set2[idx] : set2[s2l - 1u]);
			} else {
				cu_buf_putc(&r->out, c);
			}
		}
	}
	return 0;
}

static int cmd_diff(cu_run_t *r, int argc, const char *const *argv)
{
	bool unified = false;
	const char *f1 = NULL, *f2 = NULL;
	for (int i = 1; i < argc; i++) {
		if (strcmp(argv[i], "-u") == 0) unified = true;
		else if (!f1) f1 = argv[i];
		else if (!f2) f2 = argv[i];
	}
	if (!f1 || !f2) {
		cu_buf_puts(&r->err, "diff: missing file operand\n");
		return 2;
	}
	char *b1 = NULL, *b2 = NULL;
	size_t l1 = 0, l2 = 0;
	if (!cu_read_input(r, f1, &b1, &l1)) return 2;
	if (!cu_read_input(r, f2, &b2, &l2)) { free(b1); return 2; }
	if (l1 == l2 && (l1 == 0 || memcmp(b1, b2, l1) == 0)) {
		free(b1); free(b2);
		return 0;
	}
	cu_lines_t a, b;
	cu_split_lines(b1, l1, &a);
	cu_split_lines(b2, l2, &b);
	free(b1); free(b2);

	size_t p = 0;
	while (p < a.count && p < b.count && strcmp(a.items[p], b.items[p]) == 0) p++;
	size_t ae = a.count, be = b.count;
	while (ae > p && be > p && strcmp(a.items[ae - 1u], b.items[be - 1u]) == 0) {
		ae--; be--;
	}
	if (unified) {
		size_t cs = p > 3u ? p - 3u : 0;
		size_t ace = ae + 3u < a.count ? ae + 3u : a.count;
		size_t bce = be + 3u < b.count ? be + 3u : b.count;
		cu_buf_printf(&r->out, "--- %s\n+++ %s\n@@ -%zu,%zu +%zu,%zu @@\n",
		              f1, f2, cs + 1u, ace - cs, cs + 1u, bce - cs);
		for (size_t i = cs; i < p; i++) cu_buf_printf(&r->out, " %s\n", a.items[i]);
		for (size_t i = p; i < ae; i++) cu_buf_printf(&r->out, "-%s\n", a.items[i]);
		for (size_t i = p; i < be; i++) cu_buf_printf(&r->out, "+%s\n", b.items[i]);
		for (size_t i = ae; i < ace; i++) cu_buf_printf(&r->out, " %s\n", a.items[i]);
	} else {
		for (size_t i = p; i < ae; i++) cu_buf_printf(&r->out, "< %s\n", a.items[i]);
		cu_buf_puts(&r->out, "---\n");
		for (size_t i = p; i < be; i++) cu_buf_printf(&r->out, "> %s\n", b.items[i]);
	}
	cu_lines_free(&a);
	cu_lines_free(&b);
	return 1;
}

static int cmd_tee(cu_run_t *r, int argc, const char *const *argv)
{
	bool opt_a = false;
	int rc = 0;
	if (r->stdin_len > 0 && r->stdin_buf)
		cu_buf_append(&r->out, r->stdin_buf, r->stdin_len);
	for (int i = 1; i < argc; i++) {
		if (strcmp(argv[i], "-a") == 0) { opt_a = true; continue; }
		char canon[CSG_VFS_PATH_MAX];
		int vrc = cu_resolve(r, argv[i], canon);
		if (vrc == CSG_VFS_OK) {
			if (opt_a && csg_vfs_exists(r->vfs, canon))
				vrc = csg_vfs_append_file(r->vfs, canon, r->stdin_buf ? r->stdin_buf : "", r->stdin_len);
			else
				vrc = csg_vfs_write_file(r->vfs, canon, r->stdin_buf ? r->stdin_buf : "", r->stdin_len,
				                         CSG_VFS_DEFAULT_FILE_MODE);
		}
		if (vrc != CSG_VFS_OK) {
			cu_buf_printf(&r->err, "tee: %s: %s\n", argv[i], csg_vfs_strerror(vrc));
			rc = 1;
		}
	}
	return rc;
}

static int cmd_xargs(cu_run_t *r, int argc, const char *const *argv)
{
	int batch = 0;
	int i = 1;
	while (i < argc) {
		if (strcmp(argv[i], "-n") == 0 && i + 1 < argc) { batch = atoi(argv[++i]); i++; }
		else break;
	}
	int base_argc = argc - i;
	const char *const *base_argv = (base_argc > 0) ? (argv + i) : NULL;

	/* Tokenize stdin by whitespace */
	cu_lines_t toks = {0};
	size_t pos = 0;
	while (pos < r->stdin_len) {
		while (pos < r->stdin_len && isspace((unsigned char)r->stdin_buf[pos])) pos++;
		if (pos >= r->stdin_len) break;
		size_t s = pos;
		while (pos < r->stdin_len && !isspace((unsigned char)r->stdin_buf[pos])) pos++;
		cu_lines_push(&toks, r->stdin_buf + s, pos - s);
	}
	if (toks.count == 0) {
		cu_lines_free(&toks);
		return 0;
	}
	if (batch <= 0) batch = (int)toks.count;

	int rc = 0;
	for (size_t off = 0; off < toks.count; off += (size_t)batch) {
		size_t take = toks.count - off;
		if (take > (size_t)batch) take = (size_t)batch;
		if (!base_argv) {
			for (size_t k = 0; k < take; k++)
				cu_buf_printf(&r->out, "%s%s", k ? " " : "", toks.items[off + k]);
			cu_buf_putc(&r->out, '\n');
		} else {
			int sub_argc = base_argc + (int)take;
			const char **sub_argv = (const char **)malloc((size_t)sub_argc * sizeof(const char *));
			if (!sub_argv) { rc = 1; break; }
			for (int k = 0; k < base_argc; k++) sub_argv[k] = base_argv[k];
			for (size_t k = 0; k < take; k++) sub_argv[base_argc + (int)k] = toks.items[off + k];
			char *so = NULL, *se = NULL;
			size_t sol = 0, sel = 0;
			int src = csg_coreutils_dispatch((void *)r->cfg, sub_argc, sub_argv,
			                                 NULL, 0, &so, &sol, &se, &sel,
			                                 r->cwd, r->env_keys, r->env_vals, r->env_count);
			free(sub_argv);
			if (so) { cu_buf_append(&r->out, so, sol); free(so); }
			if (se) { cu_buf_append(&r->err, se, sel); free(se); }
			if (src != 0) rc = src;
		}
	}
	cu_lines_free(&toks);
	return rc;
}

/* ---- Utility / data commands ---- */

static int cmd_seq(cu_run_t *r, int argc, const char *const *argv)
{
	long first = 1, step = 1, last = 0;
	if (argc == 2) {
		last = strtol(argv[1], NULL, 10);
	} else if (argc == 3) {
		first = strtol(argv[1], NULL, 10);
		last = strtol(argv[2], NULL, 10);
	} else if (argc >= 4) {
		first = strtol(argv[1], NULL, 10);
		step = strtol(argv[2], NULL, 10);
		last = strtol(argv[3], NULL, 10);
	} else {
		cu_buf_puts(&r->err, "seq: missing operand\n");
		return 1;
	}
	if (step == 0) {
		cu_buf_puts(&r->err, "seq: zero increment\n");
		return 1;
	}
	long count = 0;
	for (long v = first; (step > 0 ? v <= last : v >= last) && count < 100000; count++) {
		cu_buf_printf(&r->out, "%ld\n", v);
		if (step > 0 ? v > LONG_MAX - step : v < LONG_MIN - step) break;
		v += step;
	}
	return 0;
}

static int cu_b64_val(unsigned char c)
{
	if (c >= 'A' && c <= 'Z') return c - 'A';
	if (c >= 'a' && c <= 'z') return c - 'a' + 26;
	if (c >= '0' && c <= '9') return c - '0' + 52;
	if (c == '+') return 62;
	if (c == '/') return 63;
	return -1;
}

static int cmd_base64(cu_run_t *r, int argc, const char *const *argv)
{
	static const char tbl[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
	bool decode = false;
	const char *file = NULL;
	for (int i = 1; i < argc; i++) {
		if (strcmp(argv[i], "-d") == 0 || strcmp(argv[i], "--decode") == 0) decode = true;
		else file = argv[i];
	}
	char *buf = NULL;
	size_t len = 0;
	if (!cu_read_input(r, file, &buf, &len)) return 1;
	if (!decode) {
		const unsigned char *in = (const unsigned char *)buf;
		for (size_t i = 0; i < len; i += 3u) {
			uint32_t v = (uint32_t)in[i] << 16;
			if (i + 1u < len) v |= (uint32_t)in[i + 1u] << 8;
			if (i + 2u < len) v |= (uint32_t)in[i + 2u];
			cu_buf_putc(&r->out, tbl[(v >> 18) & 0x3fu]);
			cu_buf_putc(&r->out, tbl[(v >> 12) & 0x3fu]);
			cu_buf_putc(&r->out, (i + 1u < len) ? tbl[(v >> 6) & 0x3fu] : '=');
			cu_buf_putc(&r->out, (i + 2u < len) ? tbl[v & 0x3fu] : '=');
		}
		cu_buf_putc(&r->out, '\n');
	} else {
		uint32_t acc = 0;
		int bits = 0;
		for (size_t i = 0; i < len; i++) {
			unsigned char c = (unsigned char)buf[i];
			if (isspace(c) || c == '=') continue;
			int v = cu_b64_val(c);
			if (v < 0) continue;
			acc = (acc << 6) | (uint32_t)v;
			bits += 6;
			if (bits >= 8) {
				bits -= 8;
				cu_buf_putc(&r->out, (char)((acc >> bits) & 0xffu));
			}
		}
	}
	free(buf);
	return 0;
}

static int cmd_sha256sum(cu_run_t *r, int argc, const char *const *argv)
{
	int rc = 0;
	if (argc < 2) {
		char hex[65];
		csg_sha256_hex((const uint8_t *)(r->stdin_buf ? r->stdin_buf : ""), r->stdin_len, hex);
		cu_buf_printf(&r->out, "%s  -\n", hex);
		return 0;
	}
	for (int i = 1; i < argc; i++) {
		char *buf = NULL;
		size_t len = 0;
		if (!cu_read_input(r, argv[i], &buf, &len)) { rc = 1; continue; }
		char hex[65];
		csg_sha256_hex((const uint8_t *)buf, len, hex);
		free(buf);
		cu_buf_printf(&r->out, "%s  %s\n", hex, argv[i]);
	}
	return rc;
}

/* ---- Minimal self-contained JSON query engine for jq ---- */

typedef enum {
	JQ_NULL, JQ_BOOL, JQ_NUM, JQ_STR, JQ_ARR, JQ_OBJ
} jq_kind_t;

typedef struct jq_val {
	jq_kind_t kind;
	bool b;
	char *raw; /* number text or unescaped string */
	struct jq_val **items;
	char **keys;
	size_t count;
} jq_val_t;

static void jq_free(jq_val_t *v)
{
	if (!v) return;
	free(v->raw);
	for (size_t i = 0; i < v->count; i++) {
		if (v->keys) free(v->keys[i]);
		jq_free(v->items[i]);
	}
	free(v->keys);
	free(v->items);
	free(v);
}

static void jq_skip_ws(const char **pp)
{
	while (**pp == ' ' || **pp == '\t' || **pp == '\r' || **pp == '\n')
		(*pp)++;
}

static char *jq_parse_str(const char **pp)
{
	const char *p = *pp;
	if (*p != '"') return NULL;
	p++;
	cu_buf_t b = {0};
	while (*p && *p != '"') {
		if (*p == '\\' && p[1]) {
			p++;
			if (*p == 'n') cu_buf_putc(&b, '\n');
			else if (*p == 'r') cu_buf_putc(&b, '\r');
			else if (*p == 't') cu_buf_putc(&b, '\t');
			else cu_buf_putc(&b, *p);
		} else {
			cu_buf_putc(&b, *p);
		}
		p++;
	}
	if (*p == '"') p++;
	*pp = p;
	return b.data ? b.data : cu_strdup("");
}

static jq_val_t *jq_parse(const char **pp, int depth)
{
	if (depth > 64) return NULL;
	jq_skip_ws(pp);
	const char *p = *pp;
	if (!*p) return NULL;
	jq_val_t *v = (jq_val_t *)calloc(1, sizeof(*v));
	if (!v) return NULL;
	if (*p == 'n' && strncmp(p, "null", 4u) == 0) {
		v->kind = JQ_NULL;
		*pp = p + 4;
		return v;
	}
	if (*p == 't' && strncmp(p, "true", 4u) == 0) {
		v->kind = JQ_BOOL; v->b = true;
		*pp = p + 4;
		return v;
	}
	if (*p == 'f' && strncmp(p, "false", 5u) == 0) {
		v->kind = JQ_BOOL; v->b = false;
		*pp = p + 5;
		return v;
	}
	if (*p == '"') {
		v->kind = JQ_STR;
		v->raw = jq_parse_str(pp);
		return v;
	}
	if (*p == '-' || isdigit((unsigned char)*p)) {
		v->kind = JQ_NUM;
		const char *s = p;
		if (*p == '-') p++;
		while (isdigit((unsigned char)*p) || *p == '.' || *p == 'e' || *p == 'E' || *p == '+' || *p == '-') p++;
		v->raw = cu_strndup(s, (size_t)(p - s));
		*pp = p;
		return v;
	}
	if (*p == '[') {
		v->kind = JQ_ARR;
		p++;
		size_t cap = 0;
		for (;;) {
			jq_skip_ws(&p);
			if (!*p) { jq_free(v); return NULL; }
			if (*p == ']') { p++; break; }
			jq_val_t *el = jq_parse(&p, depth + 1);
			if (!el) { jq_free(v); return NULL; }
			if (v->count == cap) {
				size_t nc = cap ? cap * 2u : 8u;
				jq_val_t **ni = (jq_val_t **)realloc(v->items, nc * sizeof(*ni));
				if (!ni) { jq_free(el); jq_free(v); return NULL; }
				v->items = ni; cap = nc;
			}
			v->items[v->count++] = el;
			jq_skip_ws(&p);
			if (*p == ',') p++;
		}
		*pp = p;
		return v;
	}
	if (*p == '{') {
		v->kind = JQ_OBJ;
		p++;
		size_t cap = 0;
		for (;;) {
			jq_skip_ws(&p);
			if (!*p) { jq_free(v); return NULL; }
			if (*p == '}') { p++; break; }
			char *k = jq_parse_str(&p);
			if (!k) { jq_free(v); return NULL; }
			jq_skip_ws(&p);
			if (*p == ':') p++;
			jq_val_t *el = jq_parse(&p, depth + 1);
			if (!el) { free(k); jq_free(v); return NULL; }
			if (v->count == cap) {
				size_t nc = cap ? cap * 2u : 8u;
				char **nk = (char **)realloc(v->keys, nc * sizeof(*nk));
				jq_val_t **ni = (jq_val_t **)realloc(v->items, nc * sizeof(*ni));
				if (!nk || !ni) {
					if (nk) v->keys = nk;
					if (ni) v->items = ni;
					free(k); jq_free(el);
					jq_free(v);
					return NULL;
				}
				v->keys = nk; v->items = ni; cap = nc;
			}
			v->keys[v->count] = k;
			v->items[v->count] = el;
			v->count++;
			jq_skip_ws(&p);
			if (*p == ',') p++;
		}
		*pp = p;
		return v;
	}
	free(v);
	return NULL;
}

static void jq_emit(cu_buf_t *out, const jq_val_t *v, bool raw_str)
{
	if (!v || v->kind == JQ_NULL) { cu_buf_puts(out, "null"); return; }
	if (v->kind == JQ_BOOL) { cu_buf_puts(out, v->b ? "true" : "false"); return; }
	if (v->kind == JQ_NUM) { cu_buf_puts(out, v->raw ? v->raw : "0"); return; }
	if (v->kind == JQ_STR) {
		if (raw_str) { cu_buf_puts(out, v->raw ? v->raw : ""); return; }
		cu_buf_putc(out, '"');
		for (const char *s = v->raw ? v->raw : ""; *s; s++) {
			if (*s == '"' || *s == '\\') { cu_buf_putc(out, '\\'); cu_buf_putc(out, *s); }
			else if (*s == '\n') cu_buf_puts(out, "\\n");
			else if (*s == '\t') cu_buf_puts(out, "\\t");
			else cu_buf_putc(out, *s);
		}
		cu_buf_putc(out, '"');
		return;
	}
	if (v->kind == JQ_ARR) {
		cu_buf_putc(out, '[');
		for (size_t i = 0; i < v->count; i++) {
			if (i) cu_buf_putc(out, ',');
			jq_emit(out, v->items[i], false);
		}
		cu_buf_putc(out, ']');
		return;
	}
	if (v->kind == JQ_OBJ) {
		cu_buf_putc(out, '{');
		for (size_t i = 0; i < v->count; i++) {
			if (i) cu_buf_putc(out, ',');
			cu_buf_printf(out, "\"%s\":", v->keys[i]);
			jq_emit(out, v->items[i], false);
		}
		cu_buf_putc(out, '}');
	}
}

static const jq_val_t *jq_obj_get(const jq_val_t *v, const char *key)
{
	if (!v || v->kind != JQ_OBJ) return NULL;
	for (size_t i = 0; i < v->count; i++) {
		if (strcmp(v->keys[i], key) == 0)
			return v->items[i];
	}
	return NULL;
}

static int cmd_jq(cu_run_t *r, int argc, const char *const *argv)
{
	bool raw_out = false;
	const char *filter = ".";
	const char *file = NULL;
	bool got_filter = false;
	for (int i = 1; i < argc; i++) {
		if (strcmp(argv[i], "-r") == 0) raw_out = true;
		else if (!got_filter) { filter = argv[i]; got_filter = true; }
		else if (!file) file = argv[i];
	}
	char *buf = NULL;
	size_t len = 0;
	if (!cu_read_input(r, file, &buf, &len)) return 1;
	const char *p = buf;
	jq_val_t *root = jq_parse(&p, 0);
	free(buf);
	if (!root) {
		cu_buf_puts(&r->err, "jq: parse error: invalid JSON\n");
		return 1;
	}

	const char *fp = filter;
	while (*fp == ' ') fp++;
	if (strcmp(fp, "keys") == 0) {
		if (root->kind == JQ_OBJ) {
			cu_buf_putc(&r->out, '[');
			for (size_t i = 0; i < root->count; i++)
				cu_buf_printf(&r->out, "%s\"%s\"", i ? "," : "", root->keys[i]);
			cu_buf_puts(&r->out, "]\n");
		} else if (root->kind == JQ_ARR) {
			cu_buf_putc(&r->out, '[');
			for (size_t i = 0; i < root->count; i++)
				cu_buf_printf(&r->out, "%s%zu", i ? "," : "", i);
			cu_buf_puts(&r->out, "]\n");
		} else {
			cu_buf_puts(&r->err, "jq: error: keys requires object or array\n");
			jq_free(root);
			return 1;
		}
		jq_free(root);
		return 0;
	}
	if (strcmp(fp, "length") == 0) {
		if (root->kind == JQ_STR) cu_buf_printf(&r->out, "%zu\n", root->raw ? strlen(root->raw) : 0);
		else if (root->kind == JQ_ARR || root->kind == JQ_OBJ) cu_buf_printf(&r->out, "%zu\n", root->count);
		else if (root->kind == JQ_NULL) cu_buf_puts(&r->out, "0\n");
		else cu_buf_puts(&r->out, "1\n");
		jq_free(root);
		return 0;
	}

	const jq_val_t *cur = root;
	bool iter_all = false;
	if (*fp == '.') fp++;
	while (*fp && cur) {
		while (*fp == ' ' || *fp == '\t') fp++;
		if (!*fp) break;
		if (*fp == '|') {
			fp++;
			while (*fp == ' ') fp++;
			if (strcmp(fp, "keys") == 0 && cur->kind == JQ_OBJ) {
				cu_buf_putc(&r->out, '[');
				for (size_t i = 0; i < cur->count; i++)
					cu_buf_printf(&r->out, "%s\"%s\"", i ? "," : "", cur->keys[i]);
				cu_buf_puts(&r->out, "]\n");
				jq_free(root);
				return 0;
			}
			if (strcmp(fp, "length") == 0) {
				size_t n = (cur->kind == JQ_STR) ? (cur->raw ? strlen(cur->raw) : 0) :
				           ((cur->kind == JQ_ARR || cur->kind == JQ_OBJ) ? cur->count : 0);
				cu_buf_printf(&r->out, "%zu\n", n);
				jq_free(root);
				return 0;
			}
			break;
		}
		if (*fp == '[') {
			fp++;
			if (*fp == ']') {
				fp++;
				iter_all = true;
				if (*fp == '.') fp++;
				break;
			}
			size_t idx = (size_t)strtoull(fp, (char **)&fp, 10);
			if (*fp == ']') fp++;
			cur = (cur->kind == JQ_ARR && idx < cur->count) ? cur->items[idx] : NULL;
			if (*fp == '.') fp++;
			continue;
		}
		const char *s = fp;
		while (*fp && *fp != '.' && *fp != '[' && *fp != '|' && *fp != ' ') fp++;
		if (fp > s) {
			char *k = cu_strndup(s, (size_t)(fp - s));
			cur = jq_obj_get(cur, k);
			free(k);
		}
		if (*fp == '.') fp++;
	}

	if (iter_all && cur) {
		if (cur->kind == JQ_ARR || cur->kind == JQ_OBJ) {
			for (size_t i = 0; i < cur->count; i++) {
				const jq_val_t *el = cur->items[i];
				if (*fp) {
					const char *subk = fp;
					const char *e = subk;
					while (*e && *e != '.' && *e != '[') e++;
					char *k = cu_strndup(subk, (size_t)(e - subk));
					el = jq_obj_get(el, k);
					free(k);
				}
				jq_emit(&r->out, el, raw_out);
				cu_buf_putc(&r->out, '\n');
			}
		}
	} else {
		jq_emit(&r->out, cur, raw_out);
		cu_buf_putc(&r->out, '\n');
	}
	jq_free(root);
	return 0;
}

static int cmd_sleep(cu_run_t *r, int argc, const char *const *argv)
{
	if (argc < 2) {
		cu_buf_puts(&r->err, "sleep: missing operand\n");
		return 1;
	}
	char *end = NULL;
	double secs = strtod(argv[1], &end);
	if (!end || *end != '\0' || secs < 0.0 || secs > 86400.0) {
		cu_buf_printf(&r->err, "sleep: invalid time interval '%s'\n", argv[1]);
		return 1;
	}
	/* Bounded no-op inside sandboxed VFS runtime (never blocks WASM/event loop). */
	return 0;
}

static int cmd_date(cu_run_t *r, int argc, const char *const *argv)
{
	(void)argc; (void)argv;
	time_t t = (r->cfg && r->cfg->now_sec) ? (time_t)r->cfg->now_sec : time(NULL);
	struct tm *tm_p = gmtime(&t);
	char buf[64];
	if (tm_p && strftime(buf, sizeof(buf), "%Y-%m-%d %H:%M:%S UTC", tm_p) > 0)
		cu_buf_printf(&r->out, "%s\n", buf);
	else
		cu_buf_printf(&r->out, "%llu\n", (unsigned long long)t);
	return 0;
}

static int cmd_uname(cu_run_t *r, int argc, const char *const *argv)
{
	bool all = false;
	for (int i = 1; i < argc; i++) {
		if (strcmp(argv[i], "-a") == 0) all = true;
	}
	if (all)
		cu_buf_puts(&r->out, "Dusk darkmatter 1.0.0 #1 C11 wasm32-wasi\n");
	else
		cu_buf_puts(&r->out, "Dusk\n");
	return 0;
}

static int cmd_whoami(cu_run_t *r, int argc, const char *const *argv)
{
	(void)argc; (void)argv;
	const char *user = (r->cfg && r->cfg->username) ? r->cfg->username : "user";
	cu_buf_printf(&r->out, "%s\n", user);
	return 0;
}

static int cmd_id(cu_run_t *r, int argc, const char *const *argv)
{
	(void)argc; (void)argv;
	const char *user = (r->cfg && r->cfg->username) ? r->cfg->username : "user";
	uint32_t uid = (r->cfg && r->cfg->uid) ? r->cfg->uid : CSG_VFS_DEFAULT_UID;
	uint32_t gid = (r->cfg && r->cfg->gid) ? r->cfg->gid : CSG_VFS_DEFAULT_GID;
	cu_buf_printf(&r->out, "uid=%u(%s) gid=%u(%s) groups=%u(%s)\n",
	              uid, user, gid, user, gid, user);
	return 0;
}

/* ---- Dispatch table ---- */

typedef int (*cu_handler_fn)(cu_run_t *r, int argc, const char *const *argv);

typedef struct {
	const char *name;
	cu_handler_fn fn;
} cu_entry_t;

static const cu_entry_t CU_TABLE[] = {
	{ "ls", cmd_ls },
	{ "mkdir", cmd_mkdir },
	{ "rm", cmd_rm },
	{ "rmdir", cmd_rmdir },
	{ "cp", cmd_cp },
	{ "mv", cmd_mv },
	{ "touch", cmd_touch },
	{ "chmod", cmd_chmod },
	{ "stat", cmd_stat },
	{ "ln", cmd_ln },
	{ "readlink", cmd_readlink },
	{ "tree", cmd_tree },
	{ "find", cmd_find },
	{ "basename", cmd_basename },
	{ "dirname", cmd_dirname },
	{ "realpath", cmd_realpath },
	{ "cat", cmd_cat },
	{ "head", cmd_head },
	{ "tail", cmd_tail },
	{ "wc", cmd_wc },
	{ "grep", cmd_grep },
	{ "sed", cmd_sed },
	{ "awk", cmd_awk },
	{ "sort", cmd_sort },
	{ "uniq", cmd_uniq },
	{ "cut", cmd_cut },
	{ "tr", cmd_tr },
	{ "diff", cmd_diff },
	{ "tee", cmd_tee },
	{ "xargs", cmd_xargs },
	{ "seq", cmd_seq },
	{ "base64", cmd_base64 },
	{ "sha256sum", cmd_sha256sum },
	{ "jq", cmd_jq },
	{ "sleep", cmd_sleep },
	{ "date", cmd_date },
	{ "uname", cmd_uname },
	{ "whoami", cmd_whoami },
	{ "id", cmd_id },
	{ NULL, NULL }
};

int csg_coreutils_is_builtin(const char *name)
{
	if (!name) return 0;
	if (strcmp(name, "git") == 0) return 1;
	for (size_t i = 0; CU_TABLE[i].name; i++) {
		if (strcmp(CU_TABLE[i].name, name) == 0)
			return 1;
	}
	return 0;
}

int csg_coreutils_dispatch(void *ctx,
                           int argc,
                           const char *const *argv,
                           const char *stdin_buf,
                           size_t stdin_len,
                           char **stdout_buf,
                           size_t *stdout_len,
                           char **stderr_buf,
                           size_t *stderr_len,
                           const char *cwd,
                           const char *const *env_keys,
                           const char *const *env_vals,
                           size_t env_count)
{
	if (stdout_buf) *stdout_buf = NULL;
	if (stdout_len) *stdout_len = 0;
	if (stderr_buf) *stderr_buf = NULL;
	if (stderr_len) *stderr_len = 0;

	if (!ctx || argc < 1 || !argv || !argv[0])
		return 127;

	const csg_coreutils_ctx *cfg = (const csg_coreutils_ctx *)ctx;
	if (!cfg->vfs)
		return 1;

	if (strcmp(argv[0], "git") == 0) {
		return csg_git_vfs_exec(cfg->vfs, cfg->now_sec, argc, argv,
		                        stdout_buf, stdout_len, stderr_buf, stderr_len,
		                        cwd, env_keys, env_vals, env_count);
	}

	cu_run_t r;
	memset(&r, 0, sizeof(r));
	r.vfs = cfg->vfs;
	r.cfg = cfg;
	r.cwd = (cwd && cwd[0]) ? cwd : "/";
	r.stdin_buf = stdin_buf;
	r.stdin_len = stdin_len;
	r.env_keys = env_keys;
	r.env_vals = env_vals;
	r.env_count = env_count;

	for (size_t i = 0; CU_TABLE[i].name; i++) {
		if (strcmp(CU_TABLE[i].name, argv[0]) == 0) {
			int code = CU_TABLE[i].fn(&r, argc, argv);
			cu_buf_detach(&r.out, stdout_buf, stdout_len);
			cu_buf_detach(&r.err, stderr_buf, stderr_len);
			return code;
		}
	}

	cu_buf_printf(&r.err, "%s: command not found\n", argv[0]);
	cu_buf_detach(&r.out, stdout_buf, stdout_len);
	cu_buf_detach(&r.err, stderr_buf, stderr_len);
	return 127;
}
