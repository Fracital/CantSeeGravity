#include "hot/csg_hot_ansi.h"
#include "hot/csg_hot_diff.h"
#include "hot/csg_hot_fuzzy.h"
#include "hot/csg_hot_markdown.h"

#include <assert.h>
#include <stdbool.h>
#include <stdio.h>
#include <string.h>

_Alignas(8) static uint8_t g_in[256u * 1024u];
_Alignas(8) static uint8_t g_out[512u * 1024u];

static void put_u32(uint8_t *p, uint32_t v) {
	p[0] = (uint8_t)(v & 0xFFu);
	p[1] = (uint8_t)((v >> 8) & 0xFFu);
	p[2] = (uint8_t)((v >> 16) & 0xFFu);
	p[3] = (uint8_t)((v >> 24) & 0xFFu);
}

static uint32_t get_u32(const uint8_t *p) {
	return (uint32_t)p[0] | ((uint32_t)p[1] << 8) |
	       ((uint32_t)p[2] << 16) | ((uint32_t)p[3] << 24);
}

static uint32_t pack_diff(const char *const *a, uint32_t na,
                          const char *const *b, uint32_t nb, uint32_t flags) {
	uint32_t pos = 0u;
	put_u32(g_in + pos, na); pos += 4u;
	put_u32(g_in + pos, nb); pos += 4u;
	put_u32(g_in + pos, flags); pos += 4u;
	for (uint32_t i = 0u; i < na; ++i) {
		put_u32(g_in + pos, (uint32_t)strlen(a[i]));
		pos += 4u;
	}
	for (uint32_t i = 0u; i < nb; ++i) {
		put_u32(g_in + pos, (uint32_t)strlen(b[i]));
		pos += 4u;
	}
	for (uint32_t i = 0u; i < na; ++i) {
		uint32_t l = (uint32_t)strlen(a[i]);
		memcpy(g_in + pos, a[i], l);
		pos += l;
	}
	for (uint32_t i = 0u; i < nb; ++i) {
		uint32_t l = (uint32_t)strlen(b[i]);
		memcpy(g_in + pos, b[i], l);
		pos += l;
	}
	return pos;
}

static void test_diff(void) {
	const char *old_lines[] = { "a", "b", "c", "d", "e" };
	const char *new_lines[] = { "a", "B", "c", "x", "e" };
	uint32_t in_len = pack_diff(old_lines, 5u, new_lines, 5u, 0u);
	uint32_t out_len = csg_hot_diff_lines_buf(g_in, in_len, g_out, sizeof(g_out));
	assert(out_len >= 4u);
	uint32_t n = get_u32(g_out);
	const csg_hot_diff_chunk_t *c = (const csg_hot_diff_chunk_t *)(const void *)(g_out + 4u);
	uint32_t old_sum = 0u, new_sum = 0u;
	for (uint32_t i = 0u; i < n; ++i) {
		if (c[i].op == 0u) { old_sum += c[i].count; new_sum += c[i].count; }
		else if (c[i].op == 1u) { old_sum += c[i].count; }
		else if (c[i].op == 2u) { new_sum += c[i].count; }
		else assert(0);
	}
	assert(old_sum == 5u && new_sum == 5u);
	assert(c[0].op == 0u && c[0].count == 1u);
	assert(c[1].op == 1u && c[1].count == 1u);
	assert(c[2].op == 2u && c[2].count == 1u);

	/* Ignore-whitespace mode */
	const char *ws_a[] = { "  int  x = 1;  " };
	const char *ws_b[] = { "int x=1;" };
	in_len = pack_diff(ws_a, 1u, ws_b, 1u, 1u);
	out_len = csg_hot_diff_lines_buf(g_in, in_len, g_out, sizeof(g_out));
	assert(out_len == 12u);
	assert(get_u32(g_out) == 1u);
	assert(c[0].op == 0u && c[0].count == 1u);

	/* FNV-1a known vector */
	assert(csg_hot_fnv1a64("hello", 5u) == 0xa430d84680aabd0bULL);

	/* Large edit distance (exercises linear-space Myers divide-and-conquer) */
	static char buf_a[800][16];
	static char buf_b[800][16];
	static const char *ptr_a[800];
	static const char *ptr_b[800];
	for (int i = 0; i < 800; ++i) {
		snprintf(buf_a[i], sizeof(buf_a[i]), "old_%d", i);
		snprintf(buf_b[i], sizeof(buf_b[i]), "new_%d", i);
		if (i % 4 == 0) strcpy(buf_b[i], buf_a[i]);
		ptr_a[i] = buf_a[i];
		ptr_b[i] = buf_b[i];
	}
	in_len = pack_diff(ptr_a, 800u, ptr_b, 800u, 0u);
	out_len = csg_hot_diff_lines_buf(g_in, in_len, g_out, sizeof(g_out));
	assert(out_len > 4u);
	n = get_u32(g_out);
	old_sum = 0u;
	new_sum = 0u;
	for (uint32_t i = 0u; i < n; ++i) {
		if (c[i].op == 0u) { old_sum += c[i].count; new_sum += c[i].count; }
		else if (c[i].op == 1u) { old_sum += c[i].count; }
		else if (c[i].op == 2u) { new_sum += c[i].count; }
	}
	assert(old_sum == 800u && new_sum == 800u);
}

static void test_tokenize(void) {
	const char *line = "const total = foo(42); // sum";
	uint32_t out_len = csg_hot_tokenize_line_buf((const uint8_t *)line, (uint32_t)strlen(line),
	                                         CSG_HOT_LANG_JS, g_out, sizeof(g_out));
	assert(out_len > 4u);
	uint32_t n = get_u32(g_out);
	const csg_hot_token_t *toks = (const csg_hot_token_t *)(const void *)(g_out + 4u);
	bool saw_kw = false, saw_fn = false, saw_num = false, saw_cm = false;
	for (uint32_t i = 0u; i < n; ++i) {
		if (toks[i].kind == CSG_HOT_TOK_KEYWORD) saw_kw = true;
		if (toks[i].kind == CSG_HOT_TOK_FUNCTION) saw_fn = true;
		if (toks[i].kind == CSG_HOT_TOK_NUMBER) saw_num = true;
		if (toks[i].kind == CSG_HOT_TOK_COMMENT) saw_cm = true;
	}
	assert(saw_kw && saw_fn && saw_num && saw_cm);
}

static void test_markdown(void) {
	const char *md =
		"# Title\n\n"
		"Hello **bold** *ital* ~~del~~ `x < y` [ok](https://example.com) "
		"[bad](javascript:alert(1)) [d](data:text/html,hi) [v](vbscript:1)\n\n"
		"<script>alert(1)</script>\n\n"
		"```c\nint main(void) { return 0; }\n```\n\n"
		"> quoted\n\n"
		"---\n\n"
		"- one\n- [x] done\n\n"
		"| a | b |\n| --- | ---: |\n| 1 | 2 |\n";
	uint32_t out_len = csg_hot_render_markdown_buf((const uint8_t *)md, (uint32_t)strlen(md),
	                                           g_out, sizeof(g_out));
	assert(out_len > 0u && out_len < sizeof(g_out));
	g_out[out_len] = '\0';
	const char *html = (const char *)g_out;
	assert(strstr(html, "<h1>Title</h1>") != NULL);
	assert(strstr(html, "<strong>bold</strong>") != NULL);
	assert(strstr(html, "<em>ital</em>") != NULL);
	assert(strstr(html, "<del>del</del>") != NULL);
	assert(strstr(html, "<code>x &lt; y</code>") != NULL);
	assert(strstr(html, "href=\"https://example.com\"") != NULL);
	assert(strstr(html, "javascript:") == NULL);
	assert(strstr(html, "data:text/html") == NULL);
	assert(strstr(html, "vbscript:") == NULL);
	assert(strstr(html, "<script>") == NULL);
	assert(strstr(html, "&lt;script&gt;") != NULL);
	assert(strstr(html, "tok-kw") != NULL);
	assert(strstr(html, "<blockquote>quoted</blockquote>") != NULL);
	assert(strstr(html, "<hr ") != NULL);
	assert(strstr(html, "csg-task-box") != NULL);
	assert(strstr(html, "text-align:right") != NULL);

	/* Standalone highlight */
	const char *code = "if (a < b) return \"<x>\";";
	uint32_t hl_len = csg_hot_highlight_code_buf((const uint8_t *)code, (uint32_t)strlen(code),
	                                         CSG_HOT_LANG_C, g_out, sizeof(g_out));
	assert(hl_len > 0u);
	g_out[hl_len] = '\0';
	assert(strstr((const char *)g_out, "tok-kw") != NULL);
	assert(strstr((const char *)g_out, "&lt;x&gt;") != NULL);
}

static void test_ansi(void) {
	const char *s = "\x1b]0;title\x07\x1b[1;31merr\x1b[0m \x1b[38;5;208m256\x1b[38;2;10;20;30mrgb\x1b[2K!";
	uint32_t out_len = csg_hot_parse_ansi_buf((const uint8_t *)s, (uint32_t)strlen(s),
	                                      g_out, sizeof(g_out));
	assert(out_len > 4u);
	uint32_t n = get_u32(g_out);
	const csg_ansi_segment_t *segs = (const csg_ansi_segment_t *)(const void *)(g_out + 4u);
	assert(n == 5u);
	assert((segs[0].flags & CSG_ANSI_FLAG_BOLD) != 0u);
	assert(((segs[0].flags >> CSG_ANSI_BASIC_FG_SHIFT) & 0xFFu) == 31u);
	assert(segs[1].flags == 0u && segs[1].fg_rgba == 0u);
	assert((segs[2].flags & CSG_ANSI_FLAG_FG_SET) != 0u && segs[2].fg_rgba == 0xFF8700FFu);
	assert((segs[3].flags & CSG_ANSI_FLAG_FG_SET) != 0u && segs[3].fg_rgba == 0x0A141EFFu);
	assert(segs[4].len == 1u);
}

static void test_fuzzy(void) {
	const char *query = "odc";
	const char *items[] = { "foo/bar/baz.txt", "openDiffConfig", "old_doc_cache", "xyz" };
	uint32_t qlen = (uint32_t)strlen(query);
	uint32_t pos = 0u;
	put_u32(g_in + pos, qlen); pos += 4u;
	put_u32(g_in + pos, 4u); pos += 4u;
	put_u32(g_in + pos, 2u); pos += 4u;
	put_u32(g_in + pos, 0u); pos += 4u;
	memcpy(g_in + pos, query, qlen); pos += qlen;
	for (uint32_t i = 0u; i < 4u; ++i) {
		put_u32(g_in + pos, (uint32_t)strlen(items[i]));
		pos += 4u;
	}
	for (uint32_t i = 0u; i < 4u; ++i) {
		uint32_t l = (uint32_t)strlen(items[i]);
		memcpy(g_in + pos, items[i], l);
		pos += l;
	}
	uint32_t out_len = csg_hot_fuzzy_batch_buf(g_in, pos, g_out, sizeof(g_out));
	assert(out_len == 4u + 2u * sizeof(csg_fuzzy_match_t));
	assert(get_u32(g_out) == 2u);
	const csg_fuzzy_match_t *m = (const csg_fuzzy_match_t *)(const void *)(g_out + 4u);
	assert(m[0].score >= m[1].score);
	assert((m[0].index == 1u && m[1].index == 2u) || (m[0].index == 2u && m[1].index == 1u));
}

int main(void) {
	test_diff();
	test_tokenize();
	test_markdown();
	test_ansi();
	test_fuzzy();
	printf("[PASS] csg_test_hot\n");
	return 0;
}
