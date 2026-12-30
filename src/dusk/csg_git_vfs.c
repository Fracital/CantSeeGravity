#include "csg_git_vfs.h"
#include "csg_dusk_vfs.h"

#include <ctype.h>
#include <stdarg.h>
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

/* ---- Dynamic byte buffer ---- */

typedef struct {
	char *data;
	size_t len;
	size_t cap;
	bool oom;
} gv_buf_t;

static void gv_buf_free(gv_buf_t *b)
{
	free(b->data);
	b->data = NULL;
	b->len = 0;
	b->cap = 0;
	b->oom = false;
}

static bool gv_buf_reserve(gv_buf_t *b, size_t add)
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
	size_t new_cap = b->cap ? b->cap * 2u : 256u;
	while (new_cap < need) {
		if (new_cap > SIZE_MAX / 2u) {
			new_cap = need;
			break;
		}
		new_cap *= 2u;
	}
	char *p = (char *)realloc(b->data, new_cap);
	if (!p) {
		b->oom = true;
		return false;
	}
	b->data = p;
	b->cap = new_cap;
	return true;
}

static void gv_buf_append(gv_buf_t *b, const void *src, size_t n)
{
	if (n == 0)
		return;
	if (!gv_buf_reserve(b, n))
		return;
	memcpy(b->data + b->len, src, n);
	b->len += n;
	b->data[b->len] = '\0';
}

static void gv_buf_puts(gv_buf_t *b, const char *s)
{
	if (!s)
		return;
	gv_buf_append(b, s, strlen(s));
}

static void gv_buf_putc(gv_buf_t *b, char c)
{
	gv_buf_append(b, &c, 1u);
}

static void gv_buf_printf(gv_buf_t *b, const char *fmt, ...)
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
	if (!gv_buf_reserve(b, (size_t)n)) {
		va_end(ap2);
		return;
	}
	vsnprintf(b->data + b->len, (size_t)n + 1u, fmt, ap2);
	va_end(ap2);
	b->len += (size_t)n;
}

static char *gv_strdup(const char *s)
{
	if (!s)
		return NULL;
	size_t n = strlen(s);
	char *p = (char *)malloc(n + 1u);
	if (!p)
		return NULL;
	memcpy(p, s, n + 1u);
	return p;
}

static char *gv_strndup(const char *s, size_t n)
{
	char *p = (char *)malloc(n + 1u);
	if (!p)
		return NULL;
	if (n > 0)
		memcpy(p, s, n);
	p[n] = '\0';
	return p;
}

static void gv_buf_detach(gv_buf_t *b, char **out_buf, size_t *out_len)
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
	gv_buf_free(b);
}

/* ---- Pure C11 SHA-1 (FIPS 180-4) ---- */

static uint32_t gv_rotl32(uint32_t x, unsigned n)
{
	return (x << n) | (x >> (32u - n));
}

typedef struct {
	uint32_t h[5];
	uint64_t total;
	uint8_t block[64];
	size_t block_len;
} gv_sha1_ctx_t;

static void gv_sha1_transform(uint32_t h[5], const uint8_t blk[64])
{
	uint32_t w[80];
	for (int i = 0; i < 16; i++) {
		w[i] = ((uint32_t)blk[i * 4] << 24) |
		       ((uint32_t)blk[i * 4 + 1] << 16) |
		       ((uint32_t)blk[i * 4 + 2] << 8) |
		       ((uint32_t)blk[i * 4 + 3]);
	}
	for (int i = 16; i < 80; i++)
		w[i] = gv_rotl32(w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16], 1u);

	uint32_t a = h[0];
	uint32_t b = h[1];
	uint32_t c = h[2];
	uint32_t d = h[3];
	uint32_t e = h[4];

	for (int i = 0; i < 80; i++) {
		uint32_t f, k;
		if (i < 20) {
			f = (b & c) | ((~b) & d);
			k = 0x5a827999u;
		} else if (i < 40) {
			f = b ^ c ^ d;
			k = 0x6ed9eba1u;
		} else if (i < 60) {
			f = (b & c) | (b & d) | (c & d);
			k = 0x8f1bbcdcu;
		} else {
			f = b ^ c ^ d;
			k = 0xca62c1d6u;
		}
		uint32_t temp = gv_rotl32(a, 5u) + f + e + k + w[i];
		e = d;
		d = c;
		c = gv_rotl32(b, 30u);
		b = a;
		a = temp;
	}

	h[0] += a;
	h[1] += b;
	h[2] += c;
	h[3] += d;
	h[4] += e;
}

static void gv_sha1_init(gv_sha1_ctx_t *ctx)
{
	ctx->h[0] = 0x67452301u;
	ctx->h[1] = 0xefcdab89u;
	ctx->h[2] = 0x98badcfeu;
	ctx->h[3] = 0x10325476u;
	ctx->h[4] = 0xc3d2e1f0u;
	ctx->total = 0;
	ctx->block_len = 0;
}

static void gv_sha1_update(gv_sha1_ctx_t *ctx, const uint8_t *data, size_t len)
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
			gv_sha1_transform(ctx->h, ctx->block);
			ctx->block_len = 0;
		}
	}
}

static void gv_sha1_final(gv_sha1_ctx_t *ctx, uint8_t out[20])
{
	uint64_t bit_len = ctx->total * 8u;
	uint8_t pad = 0x80u;
	gv_sha1_update(ctx, &pad, 1u);
	uint8_t zero = 0u;
	while (ctx->block_len != 56u)
		gv_sha1_update(ctx, &zero, 1u);
	uint8_t len_be[8];
	for (int i = 0; i < 8; i++)
		len_be[i] = (uint8_t)((bit_len >> (56 - i * 8)) & 0xffu);
	gv_sha1_update(ctx, len_be, 8u);
	for (int i = 0; i < 5; i++) {
		out[i * 4]     = (uint8_t)((ctx->h[i] >> 24) & 0xffu);
		out[i * 4 + 1] = (uint8_t)((ctx->h[i] >> 16) & 0xffu);
		out[i * 4 + 2] = (uint8_t)((ctx->h[i] >> 8) & 0xffu);
		out[i * 4 + 3] = (uint8_t)(ctx->h[i] & 0xffu);
	}
}

void csg_sha1(const uint8_t *data, size_t len, uint8_t out[20])
{
	gv_sha1_ctx_t ctx;
	gv_sha1_init(&ctx);
	if (len > 0 && data)
		gv_sha1_update(&ctx, data, len);
	gv_sha1_final(&ctx, out);
}

void csg_sha1_hex(const uint8_t *data, size_t len, char out_hex[41])
{
	static const char hex[] = "0123456789abcdef";
	uint8_t digest[20];
	csg_sha1(data, len, digest);
	for (int i = 0; i < 20; i++) {
		out_hex[i * 2] = hex[(digest[i] >> 4) & 0xfu];
		out_hex[i * 2 + 1] = hex[digest[i] & 0xfu];
	}
	out_hex[40] = '\0';
}

static bool gv_is_hex40(const char *s)
{
	if (!s || strlen(s) != 40u)
		return false;
	for (int i = 0; i < 40; i++) {
		unsigned char c = (unsigned char)s[i];
		if (!isxdigit(c))
			return false;
	}
	return true;
}

static void gv_bytes_to_hex(const uint8_t *in, size_t n, char *out)
{
	static const char hex[] = "0123456789abcdef";
	for (size_t i = 0; i < n; i++) {
		out[i * 2] = hex[(in[i] >> 4) & 0xfu];
		out[i * 2 + 1] = hex[in[i] & 0xfu];
	}
	out[n * 2] = '\0';
}

static int gv_hex_val(char c)
{
	if (c >= '0' && c <= '9') return c - '0';
	if (c >= 'a' && c <= 'f') return c - 'a' + 10;
	if (c >= 'A' && c <= 'F') return c - 'A' + 10;
	return -1;
}

static bool gv_hex_to_bytes20(const char *hex, uint8_t out[20])
{
	if (!gv_is_hex40(hex))
		return false;
	for (int i = 0; i < 20; i++) {
		int hi = gv_hex_val(hex[i * 2]);
		int lo = gv_hex_val(hex[i * 2 + 1]);
		if (hi < 0 || lo < 0)
			return false;
		out[i] = (uint8_t)((hi << 4) | lo);
	}
	return true;
}

/* ---- Path helpers ---- */

static void gv_parent_dir(const char *path, char out[CSG_VFS_PATH_MAX])
{
	size_t n = strlen(path);
	if (n == 0 || (n == 1 && path[0] == '/')) {
		out[0] = '/';
		out[1] = '\0';
		return;
	}
	const char *slash = strrchr(path, '/');
	if (!slash || slash == path) {
		out[0] = '/';
		out[1] = '\0';
		return;
	}
	size_t plen = (size_t)(slash - path);
	if (plen >= CSG_VFS_PATH_MAX)
		plen = CSG_VFS_PATH_MAX - 1u;
	memcpy(out, path, plen);
	out[plen] = '\0';
}

static void gv_join(char out[CSG_VFS_PATH_MAX], const char *a, const char *b)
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

static void gv_git_dir(const char *repo, char out[CSG_VFS_PATH_MAX])
{
	gv_join(out, repo, ".git");
}

static void gv_obj_path(const char *repo, const char *oid, char out[CSG_VFS_PATH_MAX])
{
	char g[CSG_VFS_PATH_MAX];
	char rel[64];
	gv_git_dir(repo, g);
	snprintf(rel, sizeof(rel), "objects/%.2s/%s", oid, oid + 2);
	gv_join(out, g, rel);
}

static const char *gv_rel_from(const char *root, const char *full)
{
	if (strcmp(root, full) == 0)
		return "";
	if (strcmp(root, "/") == 0)
		return full[0] == '/' ? full + 1 : full;
	size_t rlen = strlen(root);
	if (strncmp(full, root, rlen) == 0 && full[rlen] == '/')
		return full + rlen + 1;
	return full;
}

static void gv_trim_inplace(char *s)
{
	size_t n = strlen(s);
	while (n > 0 && (s[n - 1] == ' ' || s[n - 1] == '\t' || s[n - 1] == '\r' || s[n - 1] == '\n'))
		s[--n] = '\0';
	size_t i = 0;
	while (s[i] == ' ' || s[i] == '\t' || s[i] == '\r' || s[i] == '\n')
		i++;
	if (i > 0)
		memmove(s, s + i, n - i + 1u);
}

static const char *gv_env_get(const char *const *keys, const char *const *vals, size_t n, const char *name)
{
	if (!keys || !vals || !name)
		return NULL;
	for (size_t i = 0; i < n; i++) {
		if (keys[i] && strcmp(keys[i], name) == 0)
			return vals[i];
	}
	return NULL;
}

/* ---- VFS object helpers ---- */

static int gv_find_repo(const csg_dusk_vfs_t *vfs, const char *cwd, char out_repo[CSG_VFS_PATH_MAX])
{
	char cur[CSG_VFS_PATH_MAX];
	if (csg_vfs_canonicalize(cwd && cwd[0] ? cwd : "/", cur, sizeof(cur)) != CSG_VFS_OK)
		return CSG_VFS_ERR_ENOENT;
	for (;;) {
		char head[CSG_VFS_PATH_MAX];
		if (strcmp(cur, "/") == 0)
			strcpy(head, "/.git/HEAD");
		else
			gv_join(head, cur, ".git/HEAD");
		if (csg_vfs_exists(vfs, head)) {
			memcpy(out_repo, cur, strlen(cur) + 1u);
			return CSG_VFS_OK;
		}
		if (strcmp(cur, "/") == 0)
			return CSG_VFS_ERR_ENOENT;
		char parent[CSG_VFS_PATH_MAX];
		gv_parent_dir(cur, parent);
		memcpy(cur, parent, strlen(parent) + 1u);
	}
}

static int gv_write_object(csg_dusk_vfs_t *vfs,
                           const char *repo,
                           const char *type,
                           const uint8_t *body,
                           size_t body_len,
                           char out_oid[41])
{
	char hdr[64];
	int hlen = snprintf(hdr, sizeof(hdr), "%s %zu", type, body_len);
	if (hlen < 0 || (size_t)hlen >= sizeof(hdr))
		return CSG_VFS_ERR_EINVAL;
	size_t full_len = (size_t)hlen + 1u + body_len;
	uint8_t *full = (uint8_t *)malloc(full_len);
	if (!full)
		return CSG_VFS_ERR_ENOMEM;
	memcpy(full, hdr, (size_t)hlen);
	full[hlen] = '\0';
	if (body_len > 0 && body)
		memcpy(full + hlen + 1, body, body_len);
	csg_sha1_hex(full, full_len, out_oid);

	char path[CSG_VFS_PATH_MAX];
	gv_obj_path(repo, out_oid, path);
	int rc = CSG_VFS_OK;
	if (!csg_vfs_exists(vfs, path)) {
		char parent[CSG_VFS_PATH_MAX];
		gv_parent_dir(path, parent);
		rc = csg_vfs_mkdir_p(vfs, parent, CSG_VFS_DEFAULT_DIR_MODE);
		if (rc == CSG_VFS_OK)
			rc = csg_vfs_write_file(vfs, path, full, full_len, CSG_VFS_DEFAULT_FILE_MODE);
	}
	free(full);
	return rc;
}

static int gv_read_object(const csg_dusk_vfs_t *vfs,
                          const char *repo,
                          const char *oid,
                          char out_type[16],
                          uint8_t **out_body,
                          size_t *out_len)
{
	char path[CSG_VFS_PATH_MAX];
	gv_obj_path(repo, oid, path);
	uint8_t *raw = NULL;
	size_t raw_len = 0;
	int rc = csg_vfs_read_file(vfs, path, &raw, &raw_len);
	if (rc != CSG_VFS_OK)
		return rc;
	const uint8_t *nul = (const uint8_t *)memchr(raw, 0, raw_len);
	if (!nul) {
		free(raw);
		return CSG_VFS_ERR_CORRUPT;
	}
	size_t hdr_len = (size_t)(nul - raw);
	if (hdr_len >= 64u) {
		free(raw);
		return CSG_VFS_ERR_CORRUPT;
	}
	char hdr[64];
	memcpy(hdr, raw, hdr_len);
	hdr[hdr_len] = '\0';
	char *sp = strchr(hdr, ' ');
	if (!sp) {
		free(raw);
		return CSG_VFS_ERR_CORRUPT;
	}
	*sp = '\0';
	if (strlen(hdr) >= 16u) {
		free(raw);
		return CSG_VFS_ERR_CORRUPT;
	}
	strcpy(out_type, hdr);
	size_t expected = (size_t)strtoull(sp + 1, NULL, 10);
	size_t body_len = raw_len - (hdr_len + 1u);
	if (expected != body_len) {
		free(raw);
		return CSG_VFS_ERR_CORRUPT;
	}
	uint8_t *body = (uint8_t *)malloc(body_len + 1u);
	if (!body) {
		free(raw);
		return CSG_VFS_ERR_ENOMEM;
	}
	if (body_len > 0)
		memcpy(body, nul + 1, body_len);
	body[body_len] = '\0';
	free(raw);
	*out_body = body;
	*out_len = body_len;
	return CSG_VFS_OK;
}

static int gv_hash_file(const csg_dusk_vfs_t *vfs, const char *full, char out_oid[41])
{
	uint8_t *data = NULL;
	size_t len = 0;
	int rc = csg_vfs_read_file(vfs, full, &data, &len);
	if (rc != CSG_VFS_OK)
		return rc;
	char hdr[64];
	int hlen = snprintf(hdr, sizeof(hdr), "blob %zu", len);
	gv_sha1_ctx_t ctx;
	gv_sha1_init(&ctx);
	gv_sha1_update(&ctx, (const uint8_t *)hdr, (size_t)hlen + 1u);
	if (len > 0 && data)
		gv_sha1_update(&ctx, data, len);
	uint8_t digest[20];
	gv_sha1_final(&ctx, digest);
	gv_bytes_to_hex(digest, 20u, out_oid);
	free(data);
	return CSG_VFS_OK;
}

/* ---- Index entries (sorted array, JSON compatible with dusk_git.js) ---- */

typedef struct {
	char *path;
	char oid[41];
	char mode[8];
	size_t size;
	uint64_t mtime_ms;
} gv_index_entry_t;

typedef struct {
	gv_index_entry_t *items;
	size_t count;
	size_t cap;
} gv_index_t;

static void gv_index_free(gv_index_t *idx)
{
	for (size_t i = 0; i < idx->count; i++)
		free(idx->items[i].path);
	free(idx->items);
	idx->items = NULL;
	idx->count = 0;
	idx->cap = 0;
}

static int gv_index_find(const gv_index_t *idx, const char *path)
{
	for (size_t i = 0; i < idx->count; i++) {
		if (strcmp(idx->items[i].path, path) == 0)
			return (int)i;
	}
	return -1;
}

static int gv_index_set(gv_index_t *idx,
                        const char *path,
                        const char *oid,
                        const char *mode,
                        size_t size,
                        uint64_t mtime_ms)
{
	int pos = gv_index_find(idx, path);
	if (pos >= 0) {
		strncpy(idx->items[pos].oid, oid, 40u);
		idx->items[pos].oid[40] = '\0';
		strncpy(idx->items[pos].mode, mode ? mode : "100644", 7u);
		idx->items[pos].mode[7] = '\0';
		idx->items[pos].size = size;
		idx->items[pos].mtime_ms = mtime_ms;
		return 0;
	}
	if (idx->count == idx->cap) {
		size_t nc = idx->cap ? idx->cap * 2u : 16u;
		gv_index_entry_t *p = (gv_index_entry_t *)realloc(idx->items, nc * sizeof(*p));
		if (!p)
			return -1;
		idx->items = p;
		idx->cap = nc;
	}
	gv_index_entry_t *e = &idx->items[idx->count];
	e->path = gv_strdup(path);
	if (!e->path)
		return -1;
	strncpy(e->oid, oid, 40u);
	e->oid[40] = '\0';
	strncpy(e->mode, mode ? mode : "100644", 7u);
	e->mode[7] = '\0';
	e->size = size;
	e->mtime_ms = mtime_ms;
	idx->count++;
	return 0;
}

static void gv_index_remove(gv_index_t *idx, const char *path)
{
	int pos = gv_index_find(idx, path);
	if (pos < 0)
		return;
	free(idx->items[pos].path);
	for (size_t i = (size_t)pos + 1u; i < idx->count; i++)
		idx->items[i - 1u] = idx->items[i];
	idx->count--;
}

static int gv_cmp_idx(const void *a, const void *b)
{
	const gv_index_entry_t *ea = (const gv_index_entry_t *)a;
	const gv_index_entry_t *eb = (const gv_index_entry_t *)b;
	return strcmp(ea->path, eb->path);
}

static void gv_json_escape(gv_buf_t *b, const char *s)
{
	gv_buf_putc(b, '"');
	for (const unsigned char *p = (const unsigned char *)s; *p; p++) {
		if (*p == '"' || *p == '\\') {
			gv_buf_putc(b, '\\');
			gv_buf_putc(b, (char)*p);
		} else if (*p == '\n') {
			gv_buf_puts(b, "\\n");
		} else if (*p == '\r') {
			gv_buf_puts(b, "\\r");
		} else if (*p == '\t') {
			gv_buf_puts(b, "\\t");
		} else {
			gv_buf_putc(b, (char)*p);
		}
	}
	gv_buf_putc(b, '"');
}

static char *gv_json_parse_string(const char **pp)
{
	const char *p = *pp;
	if (*p != '"')
		return NULL;
	p++;
	gv_buf_t b = {0};
	while (*p && *p != '"') {
		if (*p == '\\' && p[1]) {
			p++;
			if (*p == 'n') gv_buf_putc(&b, '\n');
			else if (*p == 'r') gv_buf_putc(&b, '\r');
			else if (*p == 't') gv_buf_putc(&b, '\t');
			else gv_buf_putc(&b, *p);
		} else {
			gv_buf_putc(&b, *p);
		}
		p++;
	}
	if (*p == '"')
		p++;
	*pp = p;
	if (!b.data)
		return gv_strdup("");
	return b.data;
}

static void gv_skip_ws(const char **pp)
{
	while (**pp == ' ' || **pp == '\t' || **pp == '\r' || **pp == '\n')
		(*pp)++;
}

static void gv_read_index(const csg_dusk_vfs_t *vfs, const char *repo, gv_index_t *idx)
{
	memset(idx, 0, sizeof(*idx));
	char path[CSG_VFS_PATH_MAX];
	char g[CSG_VFS_PATH_MAX];
	gv_git_dir(repo, g);
	gv_join(path, g, "index");
	char *text = NULL;
	size_t len = 0;
	if (csg_vfs_read_file_text(vfs, path, &text, &len) != CSG_VFS_OK || !text)
		return;

	/* Locate "entries": { ... } */
	const char *p = strstr(text, "\"entries\"");
	if (!p) {
		free(text);
		return;
	}
	p = strchr(p, '{');
	if (!p) {
		free(text);
		return;
	}
	p++;
	for (;;) {
		gv_skip_ws(&p);
		if (!*p || *p == '}')
			break;
		if (*p == ',') {
			p++;
			continue;
		}
		char *key = gv_json_parse_string(&p);
		if (!key)
			break;
		gv_skip_ws(&p);
		if (*p == ':') p++;
		gv_skip_ws(&p);
		if (*p != '{') {
			free(key);
			break;
		}
		p++;
		char oid[41] = {0};
		char mode[8] = "100644";
		size_t size = 0;
		uint64_t mtime_ms = 0;
		for (;;) {
			gv_skip_ws(&p);
			if (!*p || *p == '}') {
				if (*p == '}') p++;
				break;
			}
			if (*p == ',') {
				p++;
				continue;
			}
			char *fk = gv_json_parse_string(&p);
			if (!fk)
				break;
			gv_skip_ws(&p);
			if (*p == ':') p++;
			gv_skip_ws(&p);
			if (*p == '"') {
				char *fv = gv_json_parse_string(&p);
				if (fv) {
					if (strcmp(fk, "oid") == 0) {
						strncpy(oid, fv, 40u);
						oid[40] = '\0';
					} else if (strcmp(fk, "mode") == 0) {
						strncpy(mode, fv, 7u);
						mode[7] = '\0';
					}
					free(fv);
				}
			} else {
				char *end = NULL;
				unsigned long long v = strtoull(p, &end, 10);
				if (strcmp(fk, "size") == 0) size = (size_t)v;
				else if (strcmp(fk, "mtimeMs") == 0) mtime_ms = (uint64_t)v;
				if (end && end > p) p = end;
				else {
					while (*p && *p != ',' && *p != '}') p++;
				}
			}
			free(fk);
		}
		if (oid[0])
			gv_index_set(idx, key, oid, mode, size, mtime_ms);
		free(key);
	}
	free(text);
}

static int gv_write_index(csg_dusk_vfs_t *vfs, const char *repo, gv_index_t *idx)
{
	if (idx->count > 1u)
		qsort(idx->items, idx->count, sizeof(*idx->items), gv_cmp_idx);
	gv_buf_t b = {0};
	gv_buf_puts(&b, "{\n  \"version\": 1,\n  \"entries\": {");
	for (size_t i = 0; i < idx->count; i++) {
		const gv_index_entry_t *e = &idx->items[i];
		gv_buf_puts(&b, i == 0 ? "\n    " : ",\n    ");
		gv_json_escape(&b, e->path);
		gv_buf_puts(&b, ": {\n      \"path\": ");
		gv_json_escape(&b, e->path);
		gv_buf_printf(&b, ",\n      \"oid\": \"%s\",\n      \"mode\": \"%s\",\n      \"size\": %zu,\n      \"mtimeMs\": %llu\n    }",
		              e->oid, e->mode, e->size, (unsigned long long)e->mtime_ms);
	}
	if (idx->count > 0)
		gv_buf_puts(&b, "\n  ");
	gv_buf_puts(&b, "}\n}\n");
	char path[CSG_VFS_PATH_MAX];
	char g[CSG_VFS_PATH_MAX];
	gv_git_dir(repo, g);
	gv_join(path, g, "index");
	int rc = b.oom ? CSG_VFS_ERR_ENOMEM
	               : csg_vfs_write_file(vfs, path, b.data, b.len, CSG_VFS_DEFAULT_FILE_MODE);
	gv_buf_free(&b);
	return rc;
}

/* ---- INI config helpers ---- */

typedef struct {
	char *key;
	char *val;
} gv_kv_t;

typedef struct {
	gv_kv_t *items;
	size_t count;
	size_t cap;
} gv_config_t;

static void gv_cfg_free(gv_config_t *c)
{
	for (size_t i = 0; i < c->count; i++) {
		free(c->items[i].key);
		free(c->items[i].val);
	}
	free(c->items);
	c->items = NULL;
	c->count = 0;
	c->cap = 0;
}

static const char *gv_cfg_get(const gv_config_t *c, const char *key)
{
	for (size_t i = 0; i < c->count; i++) {
		if (strcmp(c->items[i].key, key) == 0)
			return c->items[i].val;
	}
	return NULL;
}

static void gv_cfg_set(gv_config_t *c, const char *key, const char *val)
{
	for (size_t i = 0; i < c->count; i++) {
		if (strcmp(c->items[i].key, key) == 0) {
			free(c->items[i].val);
			c->items[i].val = gv_strdup(val);
			return;
		}
	}
	if (c->count == c->cap) {
		size_t nc = c->cap ? c->cap * 2u : 8u;
		gv_kv_t *p = (gv_kv_t *)realloc(c->items, nc * sizeof(*p));
		if (!p)
			return;
		c->items = p;
		c->cap = nc;
	}
	c->items[c->count].key = gv_strdup(key);
	c->items[c->count].val = gv_strdup(val);
	c->count++;
}

static void gv_read_config(const csg_dusk_vfs_t *vfs, const char *repo, gv_config_t *cfg)
{
	memset(cfg, 0, sizeof(*cfg));
	char path[CSG_VFS_PATH_MAX];
	char g[CSG_VFS_PATH_MAX];
	gv_git_dir(repo, g);
	gv_join(path, g, "config");
	char *text = NULL;
	size_t len = 0;
	if (csg_vfs_read_file_text(vfs, path, &text, &len) != CSG_VFS_OK || !text)
		return;
	char section[128] = {0};
	char *line = text;
	while (*line) {
		char *nl = strchr(line, '\n');
		if (nl) *nl = '\0';
		gv_trim_inplace(line);
		if (line[0] && line[0] != '#' && line[0] != ';') {
			if (line[0] == '[') {
				char *rb = strchr(line, ']');
				if (rb) {
					*rb = '\0';
					char *sec = line + 1;
					gv_trim_inplace(sec);
					char *q1 = strchr(sec, '"');
					if (q1) {
						char *q2 = strchr(q1 + 1, '"');
						if (q2) {
							*q2 = '\0';
							*q1 = '\0';
							gv_trim_inplace(sec);
							snprintf(section, sizeof(section), "%s.%s", sec, q1 + 1);
						}
					} else {
						strncpy(section, sec, sizeof(section) - 1u);
						section[sizeof(section) - 1u] = '\0';
					}
				}
			} else if (section[0]) {
				char *eq = strchr(line, '=');
				if (eq) {
					*eq = '\0';
					char *k = line;
					char *v = eq + 1;
					gv_trim_inplace(k);
					gv_trim_inplace(v);
					char full[256];
					snprintf(full, sizeof(full), "%s.%s", section, k);
					gv_cfg_set(cfg, full, v);
				}
			}
		}
		if (!nl) break;
		line = nl + 1;
	}
	free(text);
}

static int gv_cmp_kv(const void *a, const void *b)
{
	return strcmp(((const gv_kv_t *)a)->key, ((const gv_kv_t *)b)->key);
}

static int gv_write_config(csg_dusk_vfs_t *vfs, const char *repo, gv_config_t *cfg)
{
	if (cfg->count > 1u)
		qsort(cfg->items, cfg->count, sizeof(*cfg->items), gv_cmp_kv);
	gv_buf_t b = {0};
	char cur_sec[128] = {0};
	for (size_t i = 0; i < cfg->count; i++) {
		const char *dot = strrchr(cfg->items[i].key, '.');
		if (!dot)
			continue;
		size_t slen = (size_t)(dot - cfg->items[i].key);
		if (slen >= sizeof(cur_sec))
			slen = sizeof(cur_sec) - 1u;
		char sec[128];
		memcpy(sec, cfg->items[i].key, slen);
		sec[slen] = '\0';
		if (strcmp(sec, cur_sec) != 0) {
			strcpy(cur_sec, sec);
			const char *sub = strchr(sec, '.');
			if (sub) {
				gv_buf_printf(&b, "[%.*s \"%s\"]\n", (int)(sub - sec), sec, sub + 1);
			} else {
				gv_buf_printf(&b, "[%s]\n", sec);
			}
		}
		gv_buf_printf(&b, "\t%s = %s\n", dot + 1, cfg->items[i].val);
	}
	char path[CSG_VFS_PATH_MAX];
	char g[CSG_VFS_PATH_MAX];
	gv_git_dir(repo, g);
	gv_join(path, g, "config");
	int rc = b.oom ? CSG_VFS_ERR_ENOMEM
	               : csg_vfs_write_file(vfs, path, b.data, b.len, CSG_VFS_DEFAULT_FILE_MODE);
	gv_buf_free(&b);
	return rc;
}

/* ---- HEAD & Ref helpers ---- */

static int gv_read_head_raw(const csg_dusk_vfs_t *vfs, const char *repo, char out[CSG_VFS_PATH_MAX])
{
	char path[CSG_VFS_PATH_MAX];
	char g[CSG_VFS_PATH_MAX];
	gv_git_dir(repo, g);
	gv_join(path, g, "HEAD");
	char *text = NULL;
	size_t len = 0;
	int rc = csg_vfs_read_file_text(vfs, path, &text, &len);
	if (rc != CSG_VFS_OK)
		return rc;
	gv_trim_inplace(text);
	strncpy(out, text, CSG_VFS_PATH_MAX - 1u);
	out[CSG_VFS_PATH_MAX - 1u] = '\0';
	free(text);
	return CSG_VFS_OK;
}

static bool gv_valid_branch_name(const char *name)
{
	if (!name || !name[0] || name[0] == '/' || name[0] == '-' || name[0] == '.')
		return false;
	if (strstr(name, "..") || strstr(name, "//") || strstr(name, "\\"))
		return false;
	for (const unsigned char *p = (const unsigned char *)name; *p; p++) {
		if (*p <= 0x20 || *p == 0x7f || *p == '~' || *p == '^' || *p == ':' ||
		    *p == '?' || *p == '*' || *p == '[')
			return false;
	}
	return true;
}

static bool gv_current_branch(const csg_dusk_vfs_t *vfs, const char *repo, char out[CSG_VFS_PATH_MAX])
{
	char head[CSG_VFS_PATH_MAX];
	if (gv_read_head_raw(vfs, repo, head) != CSG_VFS_OK)
		return false;
	if (strncmp(head, "ref: refs/heads/", 16u) == 0) {
		strncpy(out, head + 16, CSG_VFS_PATH_MAX - 1u);
		out[CSG_VFS_PATH_MAX - 1u] = '\0';
		return true;
	}
	if (strncmp(head, "ref: ", 5u) == 0) {
		strncpy(out, head + 5, CSG_VFS_PATH_MAX - 1u);
		out[CSG_VFS_PATH_MAX - 1u] = '\0';
		return true;
	}
	return false;
}

static int gv_resolve_ref(const csg_dusk_vfs_t *vfs,
                          const char *repo,
                          const char *ref,
                          char out_oid[41],
                          int depth)
{
	if (depth > 8)
		return CSG_VFS_ERR_ELOOP;
	if (gv_is_hex40(ref)) {
		for (int i = 0; i < 40; i++)
			out_oid[i] = (char)tolower((unsigned char)ref[i]);
		out_oid[40] = '\0';
		return CSG_VFS_OK;
	}
	if (strcmp(ref, "HEAD") == 0) {
		char head[CSG_VFS_PATH_MAX];
		if (gv_read_head_raw(vfs, repo, head) != CSG_VFS_OK)
			return CSG_VFS_ERR_ENOENT;
		if (strncmp(head, "ref: ", 5u) == 0)
			return gv_resolve_ref(vfs, repo, head + 5, out_oid, depth + 1);
		if (gv_is_hex40(head)) {
			for (int i = 0; i < 40; i++)
				out_oid[i] = (char)tolower((unsigned char)head[i]);
			out_oid[40] = '\0';
			return CSG_VFS_OK;
		}
		return CSG_VFS_ERR_ENOENT;
	}
	char g[CSG_VFS_PATH_MAX];
	gv_git_dir(repo, g);
	const char *prefixes[3] = { "refs/heads/", "refs/remotes/", "refs/tags/" };
	if (strncmp(ref, "refs/", 5u) == 0) {
		char rf[CSG_VFS_PATH_MAX];
		gv_join(rf, g, ref);
		char *text = NULL;
		size_t len = 0;
		if (csg_vfs_read_file_text(vfs, rf, &text, &len) == CSG_VFS_OK && text) {
			gv_trim_inplace(text);
			int rc = CSG_VFS_ERR_ENOENT;
			if (strncmp(text, "ref: ", 5u) == 0)
				rc = gv_resolve_ref(vfs, repo, text + 5, out_oid, depth + 1);
			else if (gv_is_hex40(text)) {
				for (int i = 0; i < 40; i++)
					out_oid[i] = (char)tolower((unsigned char)text[i]);
				out_oid[40] = '\0';
				rc = CSG_VFS_OK;
			}
			free(text);
			return rc;
		}
	} else {
		for (int p = 0; p < 3; p++) {
			char rf[CSG_VFS_PATH_MAX];
			char rel[CSG_VFS_PATH_MAX];
			snprintf(rel, sizeof(rel), "%s%.900s", prefixes[p], ref);
			gv_join(rf, g, rel);
			char *text = NULL;
			size_t len = 0;
			if (csg_vfs_read_file_text(vfs, rf, &text, &len) == CSG_VFS_OK && text) {
				gv_trim_inplace(text);
				int rc = CSG_VFS_ERR_ENOENT;
				if (strncmp(text, "ref: ", 5u) == 0)
					rc = gv_resolve_ref(vfs, repo, text + 5, out_oid, depth + 1);
				else if (gv_is_hex40(text)) {
					for (int i = 0; i < 40; i++)
						out_oid[i] = (char)tolower((unsigned char)text[i]);
					out_oid[40] = '\0';
					rc = CSG_VFS_OK;
				}
				free(text);
				if (rc == CSG_VFS_OK)
					return CSG_VFS_OK;
			}
		}
	}
	/* Short SHA-1 prefix (min 4 hex chars). */
	size_t rlen = strlen(ref);
	if (rlen >= 4u && rlen < 40u) {
		bool all_hex = true;
		for (size_t i = 0; i < rlen; i++) {
			if (!isxdigit((unsigned char)ref[i])) {
				all_hex = false;
				break;
			}
		}
		if (all_hex) {
			char low[41];
			for (size_t i = 0; i < rlen; i++)
				low[i] = (char)tolower((unsigned char)ref[i]);
			low[rlen] = '\0';
			char bucket[CSG_VFS_PATH_MAX];
			char brel[32];
			snprintf(brel, sizeof(brel), "objects/%.2s", low);
			gv_join(bucket, g, brel);
			csg_vfs_dirent_t *ents = NULL;
			size_t cnt = 0;
			if (csg_vfs_readdir(vfs, bucket, &ents, &cnt) == CSG_VFS_OK) {
				int matches = 0;
				char matched[41] = {0};
				for (size_t i = 0; i < cnt; i++) {
					char full_oid[CSG_VFS_NAME_MAX + 4];
					snprintf(full_oid, sizeof(full_oid), "%.2s%s", low, ents[i].name);
					if (strncmp(full_oid, low, rlen) == 0 && gv_is_hex40(full_oid)) {
						matches++;
						memcpy(matched, full_oid, 41u);
					}
				}
				csg_vfs_readdir_free(ents);
				if (matches == 1) {
					memcpy(out_oid, matched, 41u);
					return CSG_VFS_OK;
				}
			}
		}
	}
	return CSG_VFS_ERR_ENOENT;
}

/* ---- Commit and Tree parsing/building ---- */

typedef struct {
	char tree[41];
	char parent[41];
	char author_name[128];
	char author_email[128];
	uint64_t author_time;
	char *message;
} gv_commit_t;

static void gv_commit_free(gv_commit_t *c)
{
	free(c->message);
	c->message = NULL;
}

static int gv_parse_commit(const uint8_t *body, size_t len, gv_commit_t *out)
{
	memset(out, 0, sizeof(*out));
	const char *text = (const char *)body;
	const char *split = strstr(text, "\n\n");
	size_t hdr_len = split ? (size_t)(split - text) : len;
	const char *msg = split ? split + 2 : "";
	out->message = gv_strdup(msg);

	char *hdr = gv_strndup(text, hdr_len);
	if (!hdr)
		return CSG_VFS_ERR_ENOMEM;
	char *line = hdr;
	while (*line) {
		char *nl = strchr(line, '\n');
		if (nl) *nl = '\0';
		if (strncmp(line, "tree ", 5u) == 0) {
			strncpy(out->tree, line + 5, 40u);
			out->tree[40] = '\0';
		} else if (strncmp(line, "parent ", 7u) == 0 && !out->parent[0]) {
			strncpy(out->parent, line + 7, 40u);
			out->parent[40] = '\0';
		} else if (strncmp(line, "author ", 7u) == 0) {
			const char *p = line + 7;
			const char *lt = strchr(p, '<');
			const char *gt = lt ? strchr(lt, '>') : NULL;
			if (lt && gt) {
				size_t nlen = (size_t)(lt - p);
				while (nlen > 0 && p[nlen - 1] == ' ') nlen--;
				if (nlen >= sizeof(out->author_name)) nlen = sizeof(out->author_name) - 1u;
				memcpy(out->author_name, p, nlen);
				out->author_name[nlen] = '\0';
				size_t elen = (size_t)(gt - (lt + 1));
				if (elen >= sizeof(out->author_email)) elen = sizeof(out->author_email) - 1u;
				memcpy(out->author_email, lt + 1, elen);
				out->author_email[elen] = '\0';
				out->author_time = (uint64_t)strtoull(gt + 1, NULL, 10);
			}
		}
		if (!nl) break;
		line = nl + 1;
	}
	free(hdr);
	return CSG_VFS_OK;
}

static int gv_flatten_tree(const csg_dusk_vfs_t *vfs,
                           const char *repo,
                           const char *tree_oid,
                           const char *prefix,
                           gv_index_t *out)
{
	char type[16];
	uint8_t *body = NULL;
	size_t len = 0;
	int rc = gv_read_object(vfs, repo, tree_oid, type, &body, &len);
	if (rc != CSG_VFS_OK)
		return rc;
	if (strcmp(type, "tree") != 0) {
		free(body);
		return CSG_VFS_ERR_CORRUPT;
	}
	size_t i = 0;
	while (i < len) {
		const uint8_t *sp = (const uint8_t *)memchr(body + i, ' ', len - i);
		if (!sp) break;
		size_t mode_len = (size_t)(sp - (body + i));
		const uint8_t *nul = (const uint8_t *)memchr(sp + 1, 0, len - (size_t)(sp + 1 - body));
		if (!nul) break;
		size_t name_len = (size_t)(nul - (sp + 1));
		size_t oid_off = (size_t)(nul + 1 - body);
		if (oid_off + 20u > len) break;
		char mode[8] = {0};
		if (mode_len < sizeof(mode))
			memcpy(mode, body + i, mode_len);
		char name[CSG_VFS_NAME_MAX + 1] = {0};
		if (name_len < sizeof(name))
			memcpy(name, sp + 1, name_len);
		char oid[41];
		gv_bytes_to_hex(body + oid_off, 20u, oid);
		char rel[CSG_VFS_PATH_MAX];
		if (prefix && prefix[0])
			snprintf(rel, sizeof(rel), "%s/%s", prefix, name);
		else
			snprintf(rel, sizeof(rel), "%s", name);
		if (strcmp(mode, "40000") == 0) {
			rc = gv_flatten_tree(vfs, repo, oid, rel, out);
			if (rc != CSG_VFS_OK) {
				free(body);
				return rc;
			}
		} else {
			gv_index_set(out, rel, oid, mode, 0, 0);
		}
		i = oid_off + 20u;
	}
	free(body);
	return CSG_VFS_OK;
}

static int gv_get_head_tree(const csg_dusk_vfs_t *vfs, const char *repo, gv_index_t *out)
{
	memset(out, 0, sizeof(*out));
	char oid[41];
	if (gv_resolve_ref(vfs, repo, "HEAD", oid, 0) != CSG_VFS_OK)
		return CSG_VFS_OK;
	char type[16];
	uint8_t *body = NULL;
	size_t len = 0;
	int rc = gv_read_object(vfs, repo, oid, type, &body, &len);
	if (rc != CSG_VFS_OK)
		return rc;
	gv_commit_t c;
	rc = gv_parse_commit(body, len, &c);
	free(body);
	if (rc != CSG_VFS_OK)
		return rc;
	rc = gv_flatten_tree(vfs, repo, c.tree, "", out);
	gv_commit_free(&c);
	return rc;
}

typedef struct {
	char sort_name[CSG_VFS_NAME_MAX + 2];
	char name[CSG_VFS_NAME_MAX + 1];
	char mode[8];
	char oid[41];
} gv_tree_item_t;

static int gv_cmp_tree_item(const void *a, const void *b)
{
	return strcmp(((const gv_tree_item_t *)a)->sort_name,
	              ((const gv_tree_item_t *)b)->sort_name);
}

static int gv_write_tree_prefix(csg_dusk_vfs_t *vfs,
                                const char *repo,
                                const gv_index_t *idx,
                                const char *prefix,
                                char out_oid[41])
{
	size_t plen = strlen(prefix);
	gv_tree_item_t *items = NULL;
	size_t count = 0;
	size_t cap = 0;

	for (size_t i = 0; i < idx->count; i++) {
		const char *p = idx->items[i].path;
		if (plen > 0) {
			if (strncmp(p, prefix, plen) != 0 || p[plen] != '/')
				continue;
			p += plen + 1u;
		}
		const char *slash = strchr(p, '/');
		if (!slash) {
			if (count == cap) {
				size_t nc = cap ? cap * 2u : 8u;
				gv_tree_item_t *np = (gv_tree_item_t *)realloc(items, nc * sizeof(*np));
				if (!np) {
					free(items);
					return CSG_VFS_ERR_ENOMEM;
				}
				items = np;
				cap = nc;
			}
			gv_tree_item_t *it = &items[count++];
			strncpy(it->name, p, CSG_VFS_NAME_MAX);
			it->name[CSG_VFS_NAME_MAX] = '\0';
			snprintf(it->sort_name, sizeof(it->sort_name), "%s", it->name);
			strncpy(it->mode, idx->items[i].mode, 7u);
			it->mode[7] = '\0';
			memcpy(it->oid, idx->items[i].oid, 41u);
		} else {
			size_t dlen = (size_t)(slash - p);
			char dname[CSG_VFS_NAME_MAX + 1];
			if (dlen > CSG_VFS_NAME_MAX) dlen = CSG_VFS_NAME_MAX;
			memcpy(dname, p, dlen);
			dname[dlen] = '\0';
			bool seen = false;
			for (size_t j = 0; j < count; j++) {
				if (strcmp(items[j].mode, "40000") == 0 && strcmp(items[j].name, dname) == 0) {
					seen = true;
					break;
				}
			}
			if (seen)
				continue;
			char sub_prefix[CSG_VFS_PATH_MAX];
			if (plen > 0)
				snprintf(sub_prefix, sizeof(sub_prefix), "%s/%s", prefix, dname);
			else
				snprintf(sub_prefix, sizeof(sub_prefix), "%s", dname);
			char sub_oid[41];
			int rc = gv_write_tree_prefix(vfs, repo, idx, sub_prefix, sub_oid);
			if (rc != CSG_VFS_OK) {
				free(items);
				return rc;
			}
			if (count == cap) {
				size_t nc = cap ? cap * 2u : 8u;
				gv_tree_item_t *np = (gv_tree_item_t *)realloc(items, nc * sizeof(*np));
				if (!np) {
					free(items);
					return CSG_VFS_ERR_ENOMEM;
				}
				items = np;
				cap = nc;
			}
			gv_tree_item_t *it = &items[count++];
			memcpy(it->name, dname, dlen + 1u);
			snprintf(it->sort_name, sizeof(it->sort_name), "%s/", dname);
			strcpy(it->mode, "40000");
			memcpy(it->oid, sub_oid, 41u);
		}
	}

	if (count > 1u)
		qsort(items, count, sizeof(*items), gv_cmp_tree_item);

	gv_buf_t b = {0};
	for (size_t i = 0; i < count; i++) {
		gv_buf_puts(&b, items[i].mode);
		gv_buf_putc(&b, ' ');
		gv_buf_puts(&b, items[i].name);
		gv_buf_putc(&b, '\0');
		uint8_t raw_oid[20];
		gv_hex_to_bytes20(items[i].oid, raw_oid);
		gv_buf_append(&b, raw_oid, 20u);
	}
	free(items);
	int rc = b.oom ? CSG_VFS_ERR_ENOMEM
	               : gv_write_object(vfs, repo, "tree", (const uint8_t *)b.data, b.len, out_oid);
	gv_buf_free(&b);
	return rc;
}

/* ---- Worktree walk ---- */

typedef struct {
	char **items;
	size_t count;
	size_t cap;
} gv_strlist_t;

static void gv_strlist_free(gv_strlist_t *l)
{
	for (size_t i = 0; i < l->count; i++)
		free(l->items[i]);
	free(l->items);
	l->items = NULL;
	l->count = 0;
	l->cap = 0;
}

static bool gv_strlist_has(const gv_strlist_t *l, const char *s)
{
	for (size_t i = 0; i < l->count; i++) {
		if (strcmp(l->items[i], s) == 0)
			return true;
	}
	return false;
}

static void gv_strlist_push(gv_strlist_t *l, const char *s)
{
	if (l->count == l->cap) {
		size_t nc = l->cap ? l->cap * 2u : 16u;
		char **p = (char **)realloc(l->items, nc * sizeof(*p));
		if (!p)
			return;
		l->items = p;
		l->cap = nc;
	}
	l->items[l->count++] = gv_strdup(s);
}

static int gv_cmp_strptr(const void *a, const void *b)
{
	return strcmp(*(const char *const *)a, *(const char *const *)b);
}

static void gv_walk_worktree(const csg_dusk_vfs_t *vfs,
                             const char *repo,
                             const char *cur,
                             gv_strlist_t *out)
{
	csg_vfs_dirent_t *ents = NULL;
	size_t cnt = 0;
	if (csg_vfs_readdir(vfs, cur, &ents, &cnt) != CSG_VFS_OK)
		return;
	for (size_t i = 0; i < cnt; i++) {
		if (strcmp(ents[i].name, ".git") == 0)
			continue;
		char full[CSG_VFS_PATH_MAX];
		gv_join(full, cur, ents[i].name);
		csg_vfs_stat_t st;
		if (csg_vfs_lstat(vfs, full, &st) != CSG_VFS_OK)
			continue;
		if (st.is_dir)
			gv_walk_worktree(vfs, repo, full, out);
		else if (st.is_file)
			gv_strlist_push(out, gv_rel_from(repo, full));
	}
	csg_vfs_readdir_free(ents);
}

static void gv_walk_branches(const csg_dusk_vfs_t *vfs,
                             const char *cur,
                             const char *prefix,
                             gv_strlist_t *out)
{
	csg_vfs_dirent_t *ents = NULL;
	size_t cnt = 0;
	if (csg_vfs_readdir(vfs, cur, &ents, &cnt) != CSG_VFS_OK)
		return;
	for (size_t i = 0; i < cnt; i++) {
		char full[CSG_VFS_PATH_MAX];
		gv_join(full, cur, ents[i].name);
		char rel[CSG_VFS_PATH_MAX];
		if (prefix && prefix[0])
			snprintf(rel, sizeof(rel), "%s/%s", prefix, ents[i].name);
		else
			snprintf(rel, sizeof(rel), "%s", ents[i].name);
		if (ents[i].is_dir)
			gv_walk_branches(vfs, full, rel, out);
		else
			gv_strlist_push(out, rel);
	}
	csg_vfs_readdir_free(ents);
}

/* ---- Unified line diff (matching dusk_git.js) ---- */

static void gv_split_lines(const char *text, size_t len, gv_strlist_t *out)
{
	memset(out, 0, sizeof(*out));
	if (!text || len == 0)
		return;
	if (text[len - 1] == '\n')
		len--;
	size_t start = 0;
	for (size_t i = 0; i <= len; i++) {
		if (i == len || text[i] == '\n') {
			char *s = gv_strndup(text + start, i - start);
			if (s) {
				if (out->count == out->cap) {
					size_t nc = out->cap ? out->cap * 2u : 16u;
					char **p = (char **)realloc(out->items, nc * sizeof(*p));
					if (!p) {
						free(s);
						return;
					}
					out->items = p;
					out->cap = nc;
				}
				out->items[out->count++] = s;
			}
			start = i + 1u;
		}
	}
}

static void gv_unified_diff(gv_buf_t *out,
                            const char *path,
                            const char *old_text,
                            size_t old_len,
                            const char *new_text,
                            size_t new_len,
                            const char *old_label,
                            const char *new_label)
{
	if (old_len == new_len && (old_len == 0 || memcmp(old_text, new_text, old_len) == 0))
		return;
	gv_strlist_t ol, nl;
	gv_split_lines(old_text, old_len, &ol);
	gv_split_lines(new_text, new_len, &nl);

	size_t prefix = 0;
	while (prefix < ol.count && prefix < nl.count && strcmp(ol.items[prefix], nl.items[prefix]) == 0)
		prefix++;
	size_t old_end = ol.count;
	size_t new_end = nl.count;
	while (old_end > prefix && new_end > prefix &&
	       strcmp(ol.items[old_end - 1u], nl.items[new_end - 1u]) == 0) {
		old_end--;
		new_end--;
	}
	size_t ctx_start = prefix > 3u ? prefix - 3u : 0;
	size_t old_ctx_end = old_end + 3u < ol.count ? old_end + 3u : ol.count;
	size_t new_ctx_end = new_end + 3u < nl.count ? new_end + 3u : nl.count;
	size_t old_count = old_ctx_end - ctx_start;
	size_t new_count = new_ctx_end - ctx_start;
	size_t old_start_num = old_count == 0 ? 0 : ctx_start + 1u;
	size_t new_start_num = new_count == 0 ? 0 : ctx_start + 1u;

	gv_buf_printf(out, "diff --git a/%s b/%s\n--- %s\n+++ %s\n@@ -%zu,%zu +%zu,%zu @@\n",
	              path, path, old_label, new_label, old_start_num, old_count, new_start_num, new_count);
	for (size_t i = ctx_start; i < prefix; i++)
		gv_buf_printf(out, " %s\n", ol.items[i]);
	for (size_t i = prefix; i < old_end; i++)
		gv_buf_printf(out, "-%s\n", ol.items[i]);
	for (size_t i = prefix; i < new_end; i++)
		gv_buf_printf(out, "+%s\n", nl.items[i]);
	for (size_t i = old_end; i < old_ctx_end; i++)
		gv_buf_printf(out, " %s\n", ol.items[i]);

	gv_strlist_free(&ol);
	gv_strlist_free(&nl);
}

/* ---- Main git exec ---- */

int csg_git_vfs_exec(struct csg_dusk_vfs *vfs,
                     uint64_t now_sec,
                     int argc,
                     const char *const *argv,
                     char **stdout_buf,
                     size_t *stdout_len,
                     char **stderr_buf,
                     size_t *stderr_len,
                     const char *cwd,
                     const char *const *env_keys,
                     const char *const *env_vals,
                     size_t env_count)
{
	gv_buf_t out = {0};
	gv_buf_t err = {0};
	int code = 0;

	if (!vfs || argc < 1 || !argv) {
		gv_buf_puts(&err, "git: missing vfs or arguments\n");
		code = 1;
		goto done;
	}

	int argi = 0;
	if (strcmp(argv[0], "git") == 0)
		argi = 1;
	const char *sub = (argi < argc) ? argv[argi++] : "help";

	if (strcmp(sub, "help") == 0 || strcmp(sub, "--help") == 0 || strcmp(sub, "-h") == 0) {
		gv_buf_puts(&out,
		            "usage: git COMMAND [options]\n"
		            "Commands: init, status, add, commit, log, diff, branch, checkout, reset, config, rev-parse, ls-files\n");
		goto done;
	}
	if (strcmp(sub, "--version") == 0) {
		gv_buf_puts(&out, "git version 2.45.0 (Darkmatter Dusk Git C11)\n");
		goto done;
	}

	char cwd_canon[CSG_VFS_PATH_MAX];
	if (csg_vfs_canonicalize(cwd && cwd[0] ? cwd : "/", cwd_canon, sizeof(cwd_canon)) != CSG_VFS_OK) {
		gv_buf_puts(&err, "git: invalid cwd\n");
		code = 1;
		goto done;
	}

	if (strcmp(sub, "init") == 0) {
		const char *branch = "main";
		for (int i = argi; i < argc; i++) {
			if ((strcmp(argv[i], "-b") == 0 || strcmp(argv[i], "--initial-branch") == 0) && i + 1 < argc) {
				branch = argv[++i];
			}
		}
		char g[CSG_VFS_PATH_MAX];
		gv_git_dir(cwd_canon, g);
		char p[CSG_VFS_PATH_MAX];
		gv_join(p, g, "objects");
		int rc = csg_vfs_mkdir_p(vfs, p, CSG_VFS_DEFAULT_DIR_MODE);
		if (rc == CSG_VFS_OK) {
			gv_join(p, g, "refs/heads");
			rc = csg_vfs_mkdir_p(vfs, p, CSG_VFS_DEFAULT_DIR_MODE);
		}
		if (rc == CSG_VFS_OK) {
			gv_join(p, g, "refs/tags");
			rc = csg_vfs_mkdir_p(vfs, p, CSG_VFS_DEFAULT_DIR_MODE);
		}
		if (rc != CSG_VFS_OK) {
			gv_buf_printf(&err, "git: %s\n", csg_vfs_strerror(rc));
			code = 1;
			goto done;
		}
		gv_join(p, g, "HEAD");
		if (!csg_vfs_exists(vfs, p)) {
			char head_txt[CSG_VFS_PATH_MAX + 32];
			int hn = snprintf(head_txt, sizeof(head_txt), "ref: refs/heads/%s\n", branch);
			csg_vfs_write_file(vfs, p, head_txt, (size_t)hn, CSG_VFS_DEFAULT_FILE_MODE);
		}
		gv_join(p, g, "config");
		if (!csg_vfs_exists(vfs, p)) {
			gv_config_t cfg = {0};
			gv_cfg_set(&cfg, "core.repositoryformatversion", "0");
			gv_cfg_set(&cfg, "core.filemode", "true");
			gv_cfg_set(&cfg, "core.bare", "false");
			gv_write_config(vfs, cwd_canon, &cfg);
			gv_cfg_free(&cfg);
		}
		gv_join(p, g, "index");
		if (!csg_vfs_exists(vfs, p)) {
			gv_index_t idx = {0};
			gv_write_index(vfs, cwd_canon, &idx);
			gv_index_free(&idx);
		}
		gv_buf_printf(&out, "Initialized empty Git repository in %s/.git/\n",
		              strcmp(cwd_canon, "/") == 0 ? "" : cwd_canon);
		goto done;
	}

	char repo[CSG_VFS_PATH_MAX];
	if (gv_find_repo(vfs, cwd_canon, repo) != CSG_VFS_OK) {
		gv_buf_puts(&err, "git: fatal: not a git repository (or any parent directory): .git\n");
		code = 1;
		goto done;
	}

	if (strcmp(sub, "config") == 0) {
		const char *key = NULL;
		const char *val = NULL;
		for (int i = argi; i < argc; i++) {
			if (strncmp(argv[i], "--", 2u) == 0)
				continue;
			if (!key) key = argv[i];
			else if (!val) val = argv[i];
		}
		if (!key) {
			gv_buf_puts(&err, "git: git config requires a key\n");
			code = 1;
			goto done;
		}
		gv_config_t cfg;
		gv_read_config(vfs, repo, &cfg);
		if (val) {
			gv_cfg_set(&cfg, key, val);
			int rc = gv_write_config(vfs, repo, &cfg);
			if (rc != CSG_VFS_OK) {
				gv_buf_printf(&err, "git: %s\n", csg_vfs_strerror(rc));
				code = 1;
			}
		} else {
			const char *cur = gv_cfg_get(&cfg, key);
			if (!cur) code = 1;
			else gv_buf_printf(&out, "%s\n", cur);
		}
		gv_cfg_free(&cfg);
	} else if (strcmp(sub, "add") == 0) {
		if (argi >= argc) {
			gv_buf_puts(&err, "git: nothing specified, nothing added\n");
			code = 1;
			goto done;
		}
		gv_index_t idx;
		gv_read_index(vfs, repo, &idx);
		for (int i = argi; i < argc; i++) {
			const char *fp = argv[i];
			gv_strlist_t paths = {0};
			if (strcmp(fp, ".") == 0 || strcmp(fp, "-A") == 0 || strcmp(fp, "--all") == 0) {
				gv_walk_worktree(vfs, repo, repo, &paths);
				for (size_t k = idx.count; k > 0; k--) {
					char full[CSG_VFS_PATH_MAX];
					gv_join(full, repo, idx.items[k - 1u].path);
					if (!csg_vfs_exists(vfs, full))
						gv_index_remove(&idx, idx.items[k - 1u].path);
				}
			} else {
				char clean[CSG_VFS_PATH_MAX];
				if (csg_vfs_resolve_path(cwd_canon, fp, clean, sizeof(clean)) != CSG_VFS_OK) {
					gv_buf_printf(&err, "git: fatal: invalid path '%s'\n", fp);
					code = 1;
					gv_strlist_free(&paths);
					break;
				}
				const char *rel = gv_rel_from(repo, clean);
				if (!csg_vfs_exists(vfs, clean)) {
					if (gv_index_find(&idx, rel) >= 0) {
						gv_index_remove(&idx, rel);
						continue;
					}
					gv_buf_printf(&err, "git: fatal: pathspec '%s' did not match any files\n", fp);
					code = 1;
					gv_strlist_free(&paths);
					break;
				}
				csg_vfs_stat_t st;
				csg_vfs_lstat(vfs, clean, &st);
				if (st.is_dir)
					gv_walk_worktree(vfs, repo, clean, &paths);
				else
					gv_strlist_push(&paths, rel);
			}
			for (size_t j = 0; j < paths.count; j++) {
				char full[CSG_VFS_PATH_MAX];
				gv_join(full, repo, paths.items[j]);
				uint8_t *data = NULL;
				size_t len = 0;
				int rc = csg_vfs_read_file(vfs, full, &data, &len);
				if (rc != CSG_VFS_OK) {
					gv_buf_printf(&err, "git: %s: %s\n", paths.items[j], csg_vfs_strerror(rc));
					code = 1;
					break;
				}
				csg_vfs_stat_t st;
				memset(&st, 0, sizeof(st));
				csg_vfs_stat(vfs, full, &st);
				char oid[41];
				rc = gv_write_object(vfs, repo, "blob", data, len, oid);
				free(data);
				if (rc != CSG_VFS_OK) {
					gv_buf_printf(&err, "git: %s\n", csg_vfs_strerror(rc));
					code = 1;
					break;
				}
				const char *mode = (st.mode & 0111u) ? "100755" : "100644";
				gv_index_set(&idx, paths.items[j], oid, mode, len, st.mtime_ms);
			}
			gv_strlist_free(&paths);
			if (code != 0)
				break;
		}
		if (code == 0) {
			int rc = gv_write_index(vfs, repo, &idx);
			if (rc != CSG_VFS_OK) {
				gv_buf_printf(&err, "git: %s\n", csg_vfs_strerror(rc));
				code = 1;
			}
		}
		gv_index_free(&idx);
	} else if (strcmp(sub, "status") == 0) {
		bool short_fmt = false;
		for (int i = argi; i < argc; i++) {
			if (strcmp(argv[i], "-s") == 0 || strcmp(argv[i], "--short") == 0 ||
			    strcmp(argv[i], "--porcelain") == 0)
				short_fmt = true;
		}
		char br[CSG_VFS_PATH_MAX];
		if (!gv_current_branch(vfs, repo, br))
			strcpy(br, "HEAD");
		if (!short_fmt)
			gv_buf_printf(&out, "On branch %s\n", br);

		gv_index_t head_map, idx;
		gv_get_head_tree(vfs, repo, &head_map);
		gv_read_index(vfs, repo, &idx);
		gv_strlist_t work = {0};
		gv_walk_worktree(vfs, repo, repo, &work);

		gv_strlist_t all = {0};
		for (size_t i = 0; i < head_map.count; i++)
			if (!gv_strlist_has(&all, head_map.items[i].path))
				gv_strlist_push(&all, head_map.items[i].path);
		for (size_t i = 0; i < idx.count; i++)
			if (!gv_strlist_has(&all, idx.items[i].path))
				gv_strlist_push(&all, idx.items[i].path);
		for (size_t i = 0; i < work.count; i++)
			if (!gv_strlist_has(&all, work.items[i]))
				gv_strlist_push(&all, work.items[i]);
		if (all.count > 1u)
			qsort(all.items, all.count, sizeof(*all.items), gv_cmp_strptr);

		bool clean = true;
		for (size_t i = 0; i < all.count; i++) {
			const char *rel = all.items[i];
			int hi = gv_index_find(&head_map, rel);
			int si = gv_index_find(&idx, rel);
			const char *hoid = hi >= 0 ? head_map.items[hi].oid : NULL;
			const char *soid = si >= 0 ? idx.items[si].oid : NULL;
			char woid_buf[41];
			const char *woid = NULL;
			if (gv_strlist_has(&work, rel)) {
				char full[CSG_VFS_PATH_MAX];
				gv_join(full, repo, rel);
				if (gv_hash_file(vfs, full, woid_buf) == CSG_VFS_OK)
					woid = woid_buf;
			}
			bool hs_eq = (hoid && soid && strcmp(hoid, soid) == 0) || (!hoid && !soid);
			bool sw_eq = (soid && woid && strcmp(soid, woid) == 0) || (!soid && !woid);
			if (hs_eq && sw_eq)
				continue;
			clean = false;
			char m0 = ' ', m1 = ' ';
			if (!hoid && !soid) {
				m0 = '?';
				m1 = '?';
			} else {
				if (!hs_eq)
					m0 = !hoid ? 'A' : (!soid ? 'D' : 'M');
				if (!sw_eq)
					m1 = !woid ? 'D' : 'M';
			}
			gv_buf_printf(&out, "%c%c %s\n", m0, m1, rel);
		}
		if (clean && !short_fmt)
			gv_buf_puts(&out, "nothing to commit, working tree clean\n");
		gv_strlist_free(&all);
		gv_strlist_free(&work);
		gv_index_free(&idx);
		gv_index_free(&head_map);
	} else if (strcmp(sub, "commit") == 0) {
		const char *msg = NULL;
		bool allow_empty = false;
		for (int i = argi; i < argc; i++) {
			if ((strcmp(argv[i], "-m") == 0 || strcmp(argv[i], "--message") == 0) && i + 1 < argc)
				msg = argv[++i];
			else if (strcmp(argv[i], "--allow-empty") == 0)
				allow_empty = true;
		}
		if (!msg || !msg[0]) {
			gv_buf_puts(&err, "git: git commit requires -m MESSAGE\n");
			code = 1;
			goto done;
		}
		gv_config_t cfg;
		gv_read_config(vfs, repo, &cfg);
		const char *name = gv_cfg_get(&cfg, "user.name");
		const char *email = gv_cfg_get(&cfg, "user.email");
		if (!name || !name[0])
			name = gv_env_get(env_keys, env_vals, env_count, "GIT_AUTHOR_NAME");
		if (!email || !email[0])
			email = gv_env_get(env_keys, env_vals, env_count, "GIT_AUTHOR_EMAIL");
		if (!name || !name[0] || !email || !email[0]) {
			gv_buf_puts(&err, "git: please configure git user.name and user.email first\n");
			gv_cfg_free(&cfg);
			code = 1;
			goto done;
		}

		gv_index_t idx;
		gv_read_index(vfs, repo, &idx);
		char tree_oid[41];
		int rc = gv_write_tree_prefix(vfs, repo, &idx, "", tree_oid);
		gv_index_free(&idx);
		if (rc != CSG_VFS_OK) {
			gv_buf_printf(&err, "git: %s\n", csg_vfs_strerror(rc));
			gv_cfg_free(&cfg);
			code = 1;
			goto done;
		}

		char head_oid[41];
		bool has_head = (gv_resolve_ref(vfs, repo, "HEAD", head_oid, 0) == CSG_VFS_OK);
		if (has_head && !allow_empty) {
			char type[16];
			uint8_t *body = NULL;
			size_t blen = 0;
			if (gv_read_object(vfs, repo, head_oid, type, &body, &blen) == CSG_VFS_OK) {
				gv_commit_t prev;
				gv_parse_commit(body, blen, &prev);
				free(body);
				bool same = (strcmp(prev.tree, tree_oid) == 0);
				gv_commit_free(&prev);
				if (same) {
					gv_buf_puts(&err, "git: nothing to commit, working tree clean\n");
					gv_cfg_free(&cfg);
					code = 1;
					goto done;
				}
			}
		}

		uint64_t ts = now_sec ? now_sec : (uint64_t)time(NULL);
		gv_buf_t cb = {0};
		gv_buf_printf(&cb, "tree %s\n", tree_oid);
		if (has_head)
			gv_buf_printf(&cb, "parent %s\n", head_oid);
		gv_buf_printf(&cb, "author %s <%s> %llu +0000\n", name, email, (unsigned long long)ts);
		gv_buf_printf(&cb, "committer %s <%s> %llu +0000\n\n%s\n", name, email, (unsigned long long)ts, msg);
		char commit_oid[41];
		rc = gv_write_object(vfs, repo, "commit", (const uint8_t *)cb.data, cb.len, commit_oid);
		gv_buf_free(&cb);
		gv_cfg_free(&cfg);
		if (rc != CSG_VFS_OK) {
			gv_buf_printf(&err, "git: %s\n", csg_vfs_strerror(rc));
			code = 1;
			goto done;
		}

		char head_raw[CSG_VFS_PATH_MAX];
		gv_read_head_raw(vfs, repo, head_raw);
		char g[CSG_VFS_PATH_MAX];
		gv_git_dir(repo, g);
		char ref_file[CSG_VFS_PATH_MAX];
		if (strncmp(head_raw, "ref: ", 5u) == 0) {
			gv_join(ref_file, g, head_raw + 5);
			char parent[CSG_VFS_PATH_MAX];
			gv_parent_dir(ref_file, parent);
			csg_vfs_mkdir_p(vfs, parent, CSG_VFS_DEFAULT_DIR_MODE);
		} else {
			gv_join(ref_file, g, "HEAD");
		}
		char line[48];
		int ln = snprintf(line, sizeof(line), "%s\n", commit_oid);
		csg_vfs_write_file(vfs, ref_file, line, (size_t)ln, CSG_VFS_DEFAULT_FILE_MODE);

		char br[CSG_VFS_PATH_MAX];
		if (!gv_current_branch(vfs, repo, br))
			strcpy(br, "HEAD");
		const char *nl = strchr(msg, '\n');
		size_t flen = nl ? (size_t)(nl - msg) : strlen(msg);
		gv_buf_printf(&out, "[%s %.7s] %.*s\n", br, commit_oid, (int)flen, msg);
	} else if (strcmp(sub, "log") == 0) {
		int depth = 10;
		bool oneline = false;
		for (int i = argi; i < argc; i++) {
			if (strcmp(argv[i], "-n") == 0 && i + 1 < argc)
				depth = atoi(argv[++i]);
			else if (strcmp(argv[i], "--oneline") == 0)
				oneline = true;
		}
		if (depth < 1) depth = 1;
		if (depth > 100) depth = 100;
		char oid[41];
		if (gv_resolve_ref(vfs, repo, "HEAD", oid, 0) != CSG_VFS_OK)
			goto done;
		for (int k = 0; k < depth; k++) {
			char type[16];
			uint8_t *body = NULL;
			size_t blen = 0;
			if (gv_read_object(vfs, repo, oid, type, &body, &blen) != CSG_VFS_OK)
				break;
			gv_commit_t c;
			gv_parse_commit(body, blen, &c);
			free(body);
			if (c.message)
				gv_trim_inplace(c.message);
			if (oneline) {
				const char *m = c.message ? c.message : "";
				const char *nl = strchr(m, '\n');
				size_t flen = nl ? (size_t)(nl - m) : strlen(m);
				gv_buf_printf(&out, "%.7s %.*s\n", oid, (int)flen, m);
			} else {
				gv_buf_printf(&out, "commit %s\nAuthor: %s <%s>\n\n    %s\n\n",
				              oid, c.author_name, c.author_email, c.message ? c.message : "");
			}
			char next[41];
			memcpy(next, c.parent, 41u);
			gv_commit_free(&c);
			if (!next[0])
				break;
			memcpy(oid, next, 41u);
		}
	} else if (strcmp(sub, "diff") == 0) {
		bool staged = false;
		const char *filter_arg = NULL;
		for (int i = argi; i < argc; i++) {
			if (strcmp(argv[i], "--staged") == 0 || strcmp(argv[i], "--cached") == 0)
				staged = true;
			else if (argv[i][0] != '-')
				filter_arg = argv[i];
		}
		char filter_rel_buf[CSG_VFS_PATH_MAX];
		const char *filter_rel = NULL;
		if (filter_arg) {
			if (csg_vfs_resolve_path(cwd_canon, filter_arg, filter_rel_buf, sizeof(filter_rel_buf)) == CSG_VFS_OK)
				filter_rel = gv_rel_from(repo, filter_rel_buf);
			else
				filter_rel = filter_arg;
		}
		gv_index_t head_map, idx;
		gv_get_head_tree(vfs, repo, &head_map);
		gv_read_index(vfs, repo, &idx);
		gv_strlist_t paths = {0};
		if (staged) {
			for (size_t i = 0; i < head_map.count; i++)
				if (!gv_strlist_has(&paths, head_map.items[i].path))
					gv_strlist_push(&paths, head_map.items[i].path);
			for (size_t i = 0; i < idx.count; i++)
				if (!gv_strlist_has(&paths, idx.items[i].path))
					gv_strlist_push(&paths, idx.items[i].path);
		} else {
			for (size_t i = 0; i < idx.count; i++)
				if (!gv_strlist_has(&paths, idx.items[i].path))
					gv_strlist_push(&paths, idx.items[i].path);
		}
		if (paths.count > 1u)
			qsort(paths.items, paths.count, sizeof(*paths.items), gv_cmp_strptr);
		for (size_t i = 0; i < paths.count; i++) {
			const char *rel = paths.items[i];
			if (filter_rel && strcmp(rel, filter_rel) != 0)
				continue;
			if (staged) {
				int hi = gv_index_find(&head_map, rel);
				int si = gv_index_find(&idx, rel);
				const char *a = hi >= 0 ? head_map.items[hi].oid : NULL;
				const char *b = si >= 0 ? idx.items[si].oid : NULL;
				if ((a && b && strcmp(a, b) == 0) || (!a && !b))
					continue;
				char t1[16], t2[16];
				uint8_t *b1 = NULL, *b2 = NULL;
				size_t l1 = 0, l2 = 0;
				if (a) gv_read_object(vfs, repo, a, t1, &b1, &l1);
				if (b) gv_read_object(vfs, repo, b, t2, &b2, &l2);
				char la[CSG_VFS_PATH_MAX + 4], lb[CSG_VFS_PATH_MAX + 4];
				snprintf(la, sizeof(la), "a/%s", rel);
				snprintf(lb, sizeof(lb), "b/%s", rel);
				gv_unified_diff(&out, rel, (const char *)b1, l1, (const char *)b2, l2, la, lb);
				free(b1);
				free(b2);
			} else {
				int si = gv_index_find(&idx, rel);
				if (si < 0)
					continue;
				char full[CSG_VFS_PATH_MAX];
				gv_join(full, repo, rel);
				bool in_work = csg_vfs_exists(vfs, full);
				char t1[16];
				uint8_t *b1 = NULL, *b2 = NULL;
				size_t l1 = 0, l2 = 0;
				gv_read_object(vfs, repo, idx.items[si].oid, t1, &b1, &l1);
				if (in_work)
					csg_vfs_read_file(vfs, full, &b2, &l2);
				char la[CSG_VFS_PATH_MAX + 4], lb[CSG_VFS_PATH_MAX + 4];
				snprintf(la, sizeof(la), "a/%s", rel);
				if (in_work)
					snprintf(lb, sizeof(lb), "b/%s", rel);
				else
					strcpy(lb, "/dev/null");
				gv_unified_diff(&out, rel, (const char *)b1, l1, (const char *)b2, l2, la, lb);
				free(b1);
				free(b2);
			}
		}
		gv_strlist_free(&paths);
		gv_index_free(&idx);
		gv_index_free(&head_map);
	} else if (strcmp(sub, "branch") == 0) {
		char g[CSG_VFS_PATH_MAX];
		gv_git_dir(repo, g);
		if (argi >= argc || strcmp(argv[argi], "-a") == 0 || strcmp(argv[argi], "--list") == 0) {
			char cur[CSG_VFS_PATH_MAX] = {0};
			gv_current_branch(vfs, repo, cur);
			char heads[CSG_VFS_PATH_MAX];
			gv_join(heads, g, "refs/heads");
			gv_strlist_t brs = {0};
			gv_walk_branches(vfs, heads, "", &brs);
			if (brs.count > 1u)
				qsort(brs.items, brs.count, sizeof(*brs.items), gv_cmp_strptr);
			for (size_t i = 0; i < brs.count; i++)
				gv_buf_printf(&out, "%s %s\n", strcmp(brs.items[i], cur) == 0 ? "*" : " ", brs.items[i]);
			gv_strlist_free(&brs);
		} else if (strcmp(argv[argi], "-d") == 0 || strcmp(argv[argi], "-D") == 0) {
			if (argi + 1 >= argc) {
				gv_buf_puts(&err, "git: branch name required\n");
				code = 1;
				goto done;
			}
			const char *name = argv[argi + 1];
			char cur[CSG_VFS_PATH_MAX] = {0};
			if (gv_current_branch(vfs, repo, cur) && strcmp(cur, name) == 0) {
				gv_buf_printf(&err, "git: error: cannot delete branch '%s' checked out\n", name);
				code = 1;
				goto done;
			}
			char rf[CSG_VFS_PATH_MAX];
			char rrel[CSG_VFS_PATH_MAX];
			snprintf(rrel, sizeof(rrel), "refs/heads/%.900s", name);
			gv_join(rf, g, rrel);
			int rc = csg_vfs_unlink(vfs, rf);
			if (rc != CSG_VFS_OK) {
				gv_buf_printf(&err, "git: error: branch '%s' not found\n", name);
				code = 1;
			}
		} else {
			const char *name = argv[argi];
			if (!gv_valid_branch_name(name)) {
				gv_buf_printf(&err, "git: fatal: '%s' is not a valid branch name\n", name);
				code = 1;
				goto done;
			}
			char oid[41];
			if (gv_resolve_ref(vfs, repo, "HEAD", oid, 0) != CSG_VFS_OK) {
				gv_buf_puts(&err, "git: fatal: not a valid object name: 'HEAD'\n");
				code = 1;
				goto done;
			}
			char rf[CSG_VFS_PATH_MAX];
			char rrel[CSG_VFS_PATH_MAX];
			snprintf(rrel, sizeof(rrel), "refs/heads/%.900s", name);
			gv_join(rf, g, rrel);
			if (csg_vfs_exists(vfs, rf)) {
				gv_buf_printf(&err, "git: fatal: a branch named '%s' already exists\n", name);
				code = 1;
				goto done;
			}
			char parent[CSG_VFS_PATH_MAX];
			gv_parent_dir(rf, parent);
			csg_vfs_mkdir_p(vfs, parent, CSG_VFS_DEFAULT_DIR_MODE);
			char line[48];
			int ln = snprintf(line, sizeof(line), "%s\n", oid);
			csg_vfs_write_file(vfs, rf, line, (size_t)ln, CSG_VFS_DEFAULT_FILE_MODE);
		}
	} else if (strcmp(sub, "checkout") == 0) {
		bool create = false;
		const char *ref = NULL;
		if (argi < argc && strcmp(argv[argi], "-b") == 0) {
			create = true;
			if (argi + 1 < argc)
				ref = argv[argi + 1];
		} else if (argi < argc) {
			ref = argv[argi];
		}
		if (!ref || !ref[0]) {
			gv_buf_puts(&err, "git: checkout requires a branch\n");
			code = 1;
			goto done;
		}
		char g[CSG_VFS_PATH_MAX];
		gv_git_dir(repo, g);
		if (create) {
			if (!gv_valid_branch_name(ref)) {
				gv_buf_printf(&err, "git: fatal: '%s' is not a valid branch name\n", ref);
				code = 1;
				goto done;
			}
			char cur_oid[41];
			if (gv_resolve_ref(vfs, repo, "HEAD", cur_oid, 0) != CSG_VFS_OK) {
				gv_buf_puts(&err, "git: fatal: cannot create branch without HEAD commit\n");
				code = 1;
				goto done;
			}
			char rf[CSG_VFS_PATH_MAX];
			char rrel[CSG_VFS_PATH_MAX];
			snprintf(rrel, sizeof(rrel), "refs/heads/%.900s", ref);
			gv_join(rf, g, rrel);
			if (csg_vfs_exists(vfs, rf)) {
				gv_buf_printf(&err, "git: fatal: a branch named '%s' already exists\n", ref);
				code = 1;
				goto done;
			}
			char parent[CSG_VFS_PATH_MAX];
			gv_parent_dir(rf, parent);
			csg_vfs_mkdir_p(vfs, parent, CSG_VFS_DEFAULT_DIR_MODE);
			char line[48];
			int ln = snprintf(line, sizeof(line), "%s\n", cur_oid);
			csg_vfs_write_file(vfs, rf, line, (size_t)ln, CSG_VFS_DEFAULT_FILE_MODE);
		}
		char branch_ref[CSG_VFS_PATH_MAX];
		snprintf(branch_ref, sizeof(branch_ref), "refs/heads/%s", ref);
		char branch_file[CSG_VFS_PATH_MAX];
		gv_join(branch_file, g, branch_ref);
		bool is_branch = csg_vfs_exists(vfs, branch_file);
		char target_oid[41];
		if (gv_resolve_ref(vfs, repo, is_branch ? branch_ref : ref, target_oid, 0) != CSG_VFS_OK) {
			gv_buf_printf(&err, "git: fatal: bad revision '%s'\n", ref);
			code = 1;
			goto done;
		}
		char ctype[16];
		uint8_t *cbody = NULL;
		size_t clen = 0;
		int rc = gv_read_object(vfs, repo, target_oid, ctype, &cbody, &clen);
		if (rc != CSG_VFS_OK) {
			gv_buf_printf(&err, "git: %s\n", csg_vfs_strerror(rc));
			code = 1;
			goto done;
		}
		gv_commit_t c;
		gv_parse_commit(cbody, clen, &c);
		free(cbody);
		gv_index_t target_tree = {0};
		rc = gv_flatten_tree(vfs, repo, c.tree, "", &target_tree);
		gv_commit_free(&c);
		if (rc != CSG_VFS_OK) {
			gv_index_free(&target_tree);
			gv_buf_printf(&err, "git: %s\n", csg_vfs_strerror(rc));
			code = 1;
			goto done;
		}

		gv_index_t cur_idx;
		gv_read_index(vfs, repo, &cur_idx);
		for (size_t i = 0; i < cur_idx.count; i++) {
			if (gv_index_find(&target_tree, cur_idx.items[i].path) < 0) {
				char full[CSG_VFS_PATH_MAX];
				gv_join(full, repo, cur_idx.items[i].path);
				if (csg_vfs_exists(vfs, full))
					csg_vfs_unlink(vfs, full);
			}
		}
		gv_index_free(&cur_idx);

		gv_index_t next_idx = {0};
		for (size_t i = 0; i < target_tree.count; i++) {
			char btype[16];
			uint8_t *blob = NULL;
			size_t blen = 0;
			if (gv_read_object(vfs, repo, target_tree.items[i].oid, btype, &blob, &blen) != CSG_VFS_OK)
				continue;
			char full[CSG_VFS_PATH_MAX];
			gv_join(full, repo, target_tree.items[i].path);
			char parent[CSG_VFS_PATH_MAX];
			gv_parent_dir(full, parent);
			csg_vfs_mkdir_p(vfs, parent, CSG_VFS_DEFAULT_DIR_MODE);
			uint32_t mode = strcmp(target_tree.items[i].mode, "100755") == 0 ? 0755u : 0644u;
			csg_vfs_write_file(vfs, full, blob, blen, mode);
			free(blob);
			csg_vfs_stat_t st;
			memset(&st, 0, sizeof(st));
			csg_vfs_stat(vfs, full, &st);
			gv_index_set(&next_idx, target_tree.items[i].path, target_tree.items[i].oid,
			             target_tree.items[i].mode, blen, st.mtime_ms);
		}
		gv_index_free(&target_tree);
		gv_write_index(vfs, repo, &next_idx);
		gv_index_free(&next_idx);

		char head_file[CSG_VFS_PATH_MAX];
		gv_join(head_file, g, "HEAD");
		char head_txt[CSG_VFS_PATH_MAX + 32];
		int hn;
		if (is_branch)
			hn = snprintf(head_txt, sizeof(head_txt), "ref: %s\n", branch_ref);
		else
			hn = snprintf(head_txt, sizeof(head_txt), "%s\n", target_oid);
		csg_vfs_write_file(vfs, head_file, head_txt, (size_t)hn, CSG_VFS_DEFAULT_FILE_MODE);
		gv_buf_printf(&out, "Switched to branch %s\n", ref);
	} else if (strcmp(sub, "rev-parse") == 0) {
		const char *ref = argi < argc ? argv[argi] : "HEAD";
		char oid[41];
		if (gv_resolve_ref(vfs, repo, ref, oid, 0) != CSG_VFS_OK) {
			gv_buf_printf(&err, "git: fatal: bad revision '%s'\n", ref);
			code = 1;
		} else {
			gv_buf_printf(&out, "%s\n", oid);
		}
	} else if (strcmp(sub, "ls-files") == 0) {
		gv_index_t idx;
		gv_read_index(vfs, repo, &idx);
		if (idx.count > 1u)
			qsort(idx.items, idx.count, sizeof(*idx.items), gv_cmp_idx);
		for (size_t i = 0; i < idx.count; i++)
			gv_buf_printf(&out, "%s\n", idx.items[i].path);
		gv_index_free(&idx);
	} else if (strcmp(sub, "reset") == 0) {
		bool hard = false;
		bool soft = false;
		const char *ref = "HEAD";
		for (int i = argi; i < argc; i++) {
			if (strcmp(argv[i], "--hard") == 0) hard = true;
			else if (strcmp(argv[i], "--soft") == 0) soft = true;
			else if (strcmp(argv[i], "--mixed") == 0) { /* default */ }
			else if (argv[i][0] != '-') ref = argv[i];
		}
		char target_oid[41];
		if (gv_resolve_ref(vfs, repo, ref, target_oid, 0) != CSG_VFS_OK) {
			gv_buf_printf(&err, "git: fatal: bad revision '%s'\n", ref);
			code = 1;
			goto done;
		}
		char head_raw[CSG_VFS_PATH_MAX];
		gv_read_head_raw(vfs, repo, head_raw);
		char g[CSG_VFS_PATH_MAX];
		gv_git_dir(repo, g);
		char rf[CSG_VFS_PATH_MAX];
		if (strncmp(head_raw, "ref: ", 5u) == 0)
			gv_join(rf, g, head_raw + 5);
		else
			gv_join(rf, g, "HEAD");
		char line[48];
		int ln = snprintf(line, sizeof(line), "%s\n", target_oid);
		csg_vfs_write_file(vfs, rf, line, (size_t)ln, CSG_VFS_DEFAULT_FILE_MODE);
		if (!soft) {
			char ctype[16];
			uint8_t *cbody = NULL;
			size_t clen = 0;
			if (gv_read_object(vfs, repo, target_oid, ctype, &cbody, &clen) == CSG_VFS_OK) {
				gv_commit_t c;
				gv_parse_commit(cbody, clen, &c);
				free(cbody);
				gv_index_t ttree = {0};
				gv_flatten_tree(vfs, repo, c.tree, "", &ttree);
				gv_commit_free(&c);
				if (hard) {
					gv_strlist_t work = {0};
					gv_walk_worktree(vfs, repo, repo, &work);
					for (size_t i = 0; i < work.count; i++) {
						if (gv_index_find(&ttree, work.items[i]) < 0) {
							char full[CSG_VFS_PATH_MAX];
							gv_join(full, repo, work.items[i]);
							csg_vfs_unlink(vfs, full);
						}
					}
					gv_strlist_free(&work);
					for (size_t i = 0; i < ttree.count; i++) {
						char btype[16];
						uint8_t *blob = NULL;
						size_t blen = 0;
						if (gv_read_object(vfs, repo, ttree.items[i].oid, btype, &blob, &blen) == CSG_VFS_OK) {
							char full[CSG_VFS_PATH_MAX];
							gv_join(full, repo, ttree.items[i].path);
							char parent[CSG_VFS_PATH_MAX];
							gv_parent_dir(full, parent);
							csg_vfs_mkdir_p(vfs, parent, CSG_VFS_DEFAULT_DIR_MODE);
							csg_vfs_write_file(vfs, full, blob, blen, CSG_VFS_DEFAULT_FILE_MODE);
							free(blob);
						}
					}
				}
				gv_write_index(vfs, repo, &ttree);
				gv_index_free(&ttree);
			}
		}
	} else {
		gv_buf_printf(&err, "git: unsupported command '%s'. Available: git help\n", sub);
		code = 1;
	}

done:
	gv_buf_detach(&out, stdout_buf, stdout_len);
	gv_buf_detach(&err, stderr_buf, stderr_len);
	return code;
}
