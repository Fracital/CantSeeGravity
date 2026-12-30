#include "hot/csg_hot_markdown.h"
#include "hot/csg_hot_diff.h"

#include <stdbool.h>
#include <string.h>

typedef struct html_buf {
	uint8_t *ptr;
	uint32_t len;
	uint32_t cap;
	bool overflow;
} html_buf_t;

static void hb_put_bytes(html_buf_t *b, const void *data, uint32_t n) {
	if (b->overflow || n == 0u) return;
	if (n > b->cap - b->len) {
		b->overflow = true;
		return;
	}
	memcpy(b->ptr + b->len, data, n);
	b->len += n;
}

#define HB_PUT_LIT(b, lit) hb_put_bytes((b), (lit), (uint32_t)(sizeof(lit) - 1u))

static void hb_put_str(html_buf_t *b, const char *s) {
	hb_put_bytes(b, s, (uint32_t)strlen(s));
}

static void hb_put_char(html_buf_t *b, uint8_t c) {
	if (b->overflow) return;
	if (b->len >= b->cap) {
		b->overflow = true;
		return;
	}
	b->ptr[b->len++] = c;
}

static void hb_put_u32(html_buf_t *b, uint32_t v) {
	char tmp[16];
	uint32_t n = 0u;
	if (v == 0u) {
		hb_put_char(b, '0');
		return;
	}
	while (v > 0u) {
		tmp[n++] = (char)('0' + (v % 10u));
		v /= 10u;
	}
	for (uint32_t i = n; i > 0u; --i) hb_put_char(b, (uint8_t)tmp[i - 1u]);
}

static void hb_put_escaped(html_buf_t *b, const uint8_t *s, uint32_t n) {
	if (b->overflow || n == 0u) return;
	uint32_t start = 0u;
	for (uint32_t i = 0u; i < n; ++i) {
		const char *rep = NULL;
		uint32_t rlen = 0u;
		switch (s[i]) {
		case '&':  rep = "&amp;";  rlen = 5u; break;
		case '<':  rep = "&lt;";   rlen = 4u; break;
		case '>':  rep = "&gt;";   rlen = 4u; break;
		case '"':  rep = "&quot;"; rlen = 6u; break;
		default: break;
		}
		if (rep) {
			if (i > start) hb_put_bytes(b, s + start, i - start);
			hb_put_bytes(b, rep, rlen);
			start = i + 1u;
		}
	}
	if (n > start) hb_put_bytes(b, s + start, n - start);
}

typedef struct hl_ctx {
	const uint8_t *src;
	html_buf_t *hb;
} hl_ctx_t;

static void hl_emit(void *vctx, uint32_t start, uint32_t len, uint32_t kind) {
	hl_ctx_t *ctx = (hl_ctx_t *)vctx;
	if (ctx->hb->overflow || len == 0u) return;
	const char *open_tag = NULL;
	uint32_t open_len = 0u;
	switch (kind) {
	case CSG_HOT_TOK_COMMENT:   open_tag = "<span class=\"tok-cm\">";        open_len = 21u; break;
	case CSG_HOT_TOK_KEYWORD:   open_tag = "<span class=\"tok-kw\">";        open_len = 21u; break;
	case CSG_HOT_TOK_STRING:    open_tag = "<span class=\"tok-str\">";       open_len = 22u; break;
	case CSG_HOT_TOK_NUMBER:    open_tag = "<span class=\"tok-num\">";       open_len = 22u; break;
	case CSG_HOT_TOK_FUNCTION:  open_tag = "<span class=\"tok-fn\">";        open_len = 21u; break;
	case CSG_HOT_TOK_TYPE:      open_tag = "<span class=\"tok-type\">";      open_len = 23u; break;
	case CSG_HOT_TOK_PROPERTY:  open_tag = "<span class=\"tok-attr\">";      open_len = 23u; break;
	case CSG_HOT_TOK_OPERATOR:  open_tag = "<span class=\"tok-op\">";        open_len = 21u; break;
	case CSG_HOT_TOK_PUNCT:     open_tag = "<span class=\"tok-punct\">";     open_len = 24u; break;
	case CSG_HOT_TOK_TAG:       open_tag = "<span class=\"tok-tag\">";       open_len = 22u; break;
	case CSG_HOT_TOK_VAR:       open_tag = "<span class=\"tok-var\">";       open_len = 22u; break;
	case CSG_HOT_TOK_DIFF_ADD:  open_tag = "<span class=\"tok-diff-add\">";  open_len = 27u; break;
	case CSG_HOT_TOK_DIFF_DEL:  open_tag = "<span class=\"tok-diff-del\">";  open_len = 27u; break;
	case CSG_HOT_TOK_DIFF_HUNK: open_tag = "<span class=\"tok-diff-hunk\">"; open_len = 28u; break;
	default:
		hb_put_escaped(ctx->hb, ctx->src + start, len);
		return;
	}
	hb_put_bytes(ctx->hb, open_tag, open_len);
	hb_put_escaped(ctx->hb, ctx->src + start, len);
	HB_PUT_LIT(ctx->hb, "</span>");
}

static void hl_into_buf(html_buf_t *hb, const uint8_t *code, uint32_t code_len, uint32_t lang_id) {
	if (!code || code_len == 0u) return;
	if (lang_id == CSG_HOT_LANG_TEXT) {
		hb_put_escaped(hb, code, code_len);
		return;
	}
	hl_ctx_t ctx;
	ctx.src = code;
	ctx.hb = hb;
	csg_hot_tokenize_bytes_cb(code, code_len, lang_id, hl_emit, &ctx);
}

uint32_t csg_hot_highlight_code_buf(const uint8_t *code, uint32_t code_len,
                                    uint32_t lang_id, uint8_t *out, uint32_t out_cap) {
	if (!out || out_cap == 0u) return 0u;
	if (!code || code_len == 0u) return 0u;
	html_buf_t hb;
	hb.ptr = out;
	hb.len = 0u;
	hb.cap = out_cap;
	hb.overflow = false;
	hl_into_buf(&hb, code, code_len, lang_id);
	return hb.overflow ? 0u : hb.len;
}

/* --- Safe URL scheme validation --- */

static uint8_t lower_ch(uint8_t c) {
	return (c >= 'A' && c <= 'Z') ? (uint8_t)(c + 32) : c;
}

static bool starts_with_ci(const uint8_t *s, uint32_t len, const char *pfx) {
	uint32_t pl = (uint32_t)strlen(pfx);
	if (len < pl) return false;
	for (uint32_t i = 0u; i < pl; ++i) {
		if (lower_ch(s[i]) != lower_ch((uint8_t)pfx[i])) return false;
	}
	return true;
}

static bool is_safe_url(const uint8_t *url, uint32_t len, bool is_image) {
	/* Reject empty, leading/trailing control chars, and whitespace tricks. */
	uint32_t s = 0u;
	while (s < len && url[s] <= 0x20u) s++;
	if (s >= len) return false;
	const uint8_t *u = url + s;
	uint32_t n = len - s;

	for (uint32_t i = 0u; i < n; ++i) {
		if (u[i] < 0x20u || u[i] == 0x7Fu) return false;
	}

	if (starts_with_ci(u, n, "https://") || starts_with_ci(u, n, "http://")) return true;
	if (!is_image && starts_with_ci(u, n, "mailto:")) return true;
	if (!is_image && u[0] == '#') return true;
	if (u[0] == '/' && (n == 1u || (u[1] != '/' && u[1] != '\\'))) return true;
	if (n >= 2u && u[0] == '.' && u[1] == '/') return true;
	if (n >= 3u && u[0] == '.' && u[1] == '.' && u[2] == '/') return true;
	return false;
}

/* --- Inline Markdown parser (single-pass, zero regex) --- */

static uint32_t find_char(const uint8_t *s, uint32_t start, uint32_t end, uint8_t ch) {
	if (start >= end) return end;
	const uint8_t *p = (const uint8_t *)memchr(s + start, (int)ch, (size_t)(end - start));
	return p ? (uint32_t)(p - s) : end;
}

static uint32_t find_pair(const uint8_t *s, uint32_t start, uint32_t end, uint8_t ch) {
	uint32_t i = start;
	while (i + 1u < end) {
		const uint8_t *p = (const uint8_t *)memchr(s + i, (int)ch, (size_t)(end - 1u - i));
		if (!p) return end;
		uint32_t idx = (uint32_t)(p - s);
		if (s[idx + 1u] == ch) return idx;
		i = idx + 1u;
	}
	return end;
}

/* Inline special bytes: ` * ~ _ ! [ h & < > " */
static const uint8_t k_md_inline_special[256] = {
	['`'] = 1u, ['*'] = 1u, ['~'] = 1u, ['_'] = 1u,
	['!'] = 1u, ['['] = 1u, ['h'] = 1u,
	['&'] = 1u, ['<'] = 1u, ['>'] = 1u, ['"'] = 1u
};

static bool is_word_char(uint8_t c) {
	return (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') ||
	       (c >= '0' && c <= '9') || c == '_';
}

static bool is_url_char(uint8_t c) {
	return c > 0x20u && c != '<' && c != '>' && c != '"' && c != '\'' && c != '`';
}

static void render_inline(html_buf_t *hb, const uint8_t *s, uint32_t len, bool in_link) {
	uint32_t i = 0u;
	while (i < len && !hb->overflow) {
		uint32_t plain_start = i;
		while (i < len && !k_md_inline_special[s[i]]) i++;
		if (i > plain_start) {
			hb_put_bytes(hb, s + plain_start, i - plain_start);
			if (i >= len || hb->overflow) break;
		}
		uint8_t c = s[i];

		/* Inline code span: `...` */
		if (c == '`') {
			uint32_t tick_len = 0u;
			while (i + tick_len < len && s[i + tick_len] == '`') tick_len++;
			uint32_t j = i + tick_len;
			uint32_t close = len;
			while (j < len) {
				if (s[j] == '`') {
					uint32_t cl = 0u;
					while (j + cl < len && s[j + cl] == '`') cl++;
					if (cl == tick_len) { close = j; break; }
					j += cl;
				} else {
					j++;
				}
			}
			if (close < len) {
				hb_put_str(hb, "<code>");
				hb_put_escaped(hb, s + i + tick_len, close - (i + tick_len));
				hb_put_str(hb, "</code>");
				i = close + tick_len;
				continue;
			}
			hb_put_bytes(hb, s + i, tick_len);
			i += tick_len;
			continue;
		}

		/* Bold+italic ***...*** */
		if (c == '*' && i + 2u < len && s[i + 1u] == '*' && s[i + 2u] == '*') {
			uint32_t j = i + 3u;
			uint32_t close = len;
			while (j + 2u < len) {
				if (s[j] == '*' && s[j + 1u] == '*' && s[j + 2u] == '*') { close = j; break; }
				j++;
			}
			if (close < len && close > i + 3u) {
				hb_put_str(hb, "<strong><em>");
				render_inline(hb, s + i + 3u, close - (i + 3u), in_link);
				hb_put_str(hb, "</em></strong>");
				i = close + 3u;
				continue;
			}
		}

		/* Bold **...** */
		if (c == '*' && i + 1u < len && s[i + 1u] == '*') {
			uint32_t close = find_pair(s, i + 2u, len, '*');
			if (close < len && close > i + 2u) {
				hb_put_str(hb, "<strong>");
				render_inline(hb, s + i + 2u, close - (i + 2u), in_link);
				hb_put_str(hb, "</strong>");
				i = close + 2u;
				continue;
			}
		}

		/* Strikethrough ~~...~~ */
		if (c == '~' && i + 1u < len && s[i + 1u] == '~') {
			uint32_t close = find_pair(s, i + 2u, len, '~');
			if (close < len && close > i + 2u) {
				hb_put_str(hb, "<del>");
				render_inline(hb, s + i + 2u, close - (i + 2u), in_link);
				hb_put_str(hb, "</del>");
				i = close + 2u;
				continue;
			}
		}

		/* Italic *...* */
		if (c == '*' && i + 1u < len && s[i + 1u] != ' ' && s[i + 1u] != '\t' && s[i + 1u] != '*') {
			uint32_t close = find_char(s, i + 1u, len, '*');
			if (close < len && close > i + 1u && s[close - 1u] != ' ') {
				hb_put_str(hb, "<em>");
				render_inline(hb, s + i + 1u, close - (i + 1u), in_link);
				hb_put_str(hb, "</em>");
				i = close + 1u;
				continue;
			}
		}

		/* Italic _..._ at word boundaries */
		if (c == '_' && (i == 0u || !is_word_char(s[i - 1u])) &&
		    i + 1u < len && s[i + 1u] != ' ' && s[i + 1u] != '_') {
			uint32_t close = find_char(s, i + 1u, len, '_');
			if (close < len && close > i + 1u && s[close - 1u] != ' ' &&
			    (close + 1u == len || !is_word_char(s[close + 1u]))) {
				hb_put_str(hb, "<em>");
				render_inline(hb, s + i + 1u, close - (i + 1u), in_link);
				hb_put_str(hb, "</em>");
				i = close + 1u;
				continue;
			}
		}

		/* Image ![alt](url) */
		if (c == '!' && i + 1u < len && s[i + 1u] == '[') {
			uint32_t rb = find_char(s, i + 2u, len, ']');
			if (rb + 1u < len && s[rb + 1u] == '(') {
				uint32_t rp = find_char(s, rb + 2u, len, ')');
				if (rp < len) {
					const uint8_t *alt = s + i + 2u;
					uint32_t alt_len = rb - (i + 2u);
					const uint8_t *url = s + rb + 2u;
					uint32_t url_len = rp - (rb + 2u);
					if (is_safe_url(url, url_len, true)) {
						hb_put_str(hb, "<img src=\"");
						hb_put_escaped(hb, url, url_len);
						hb_put_str(hb, "\" alt=\"");
						hb_put_escaped(hb, alt, alt_len);
						hb_put_str(hb, "\" class=\"max-w-full rounded-lg border border-border my-1\" loading=\"lazy\" decoding=\"async\">");
					} else {
						hb_put_escaped(hb, alt, alt_len);
					}
					i = rp + 1u;
					continue;
				}
			}
		}

		/* Link [label](url) */
		if (!in_link && c == '[') {
			uint32_t rb = find_char(s, i + 1u, len, ']');
			if (rb > i + 1u && rb + 1u < len && s[rb + 1u] == '(') {
				uint32_t rp = find_char(s, rb + 2u, len, ')');
				if (rp < len) {
					const uint8_t *lbl = s + i + 1u;
					uint32_t lbl_len = rb - (i + 1u);
					const uint8_t *url = s + rb + 2u;
					uint32_t url_len = rp - (rb + 2u);
					if (is_safe_url(url, url_len, false)) {
						hb_put_str(hb, "<a href=\"");
						hb_put_escaped(hb, url, url_len);
						hb_put_str(hb, "\" target=\"_blank\" rel=\"noopener noreferrer\" class=\"text-blue-400 hover:text-blue-300 no-underline\">");
						render_inline(hb, lbl, lbl_len, true);
						hb_put_str(hb, "</a>");
					} else {
						/* Reject unsafe scheme (javascript:, data:, vbscript:, etc.) */
						hb_put_escaped(hb, lbl, lbl_len);
					}
					i = rp + 1u;
					continue;
				}
			}
		}

		/* Bare URL autolink: http:// or https:// */
		if (!in_link && c == 'h' && (i == 0u || !is_word_char(s[i - 1u])) &&
		    (starts_with_ci(s + i, len - i, "https://") ||
		     starts_with_ci(s + i, len - i, "http://"))) {
			uint32_t j = i;
			int32_t open_p = 0;
			int32_t close_p = 0;
			while (j < len && is_url_char(s[j])) {
				if (s[j] == '(') open_p++;
				else if (s[j] == ')') close_p++;
				j++;
			}
			while (j > i) {
				uint8_t last = s[j - 1u];
				if (last == ')' && close_p > open_p) {
					close_p--;
					j--;
				} else if (last == '.' || last == ',' || last == ':' || last == ';' ||
				           last == '!' || last == '?') {
					j--;
				} else {
					break;
				}
			}
			uint32_t ulen = j - i;
			if (ulen > 8u) {
				hb_put_str(hb, "<a href=\"");
				hb_put_escaped(hb, s + i, ulen);
				hb_put_str(hb, "\" target=\"_blank\" rel=\"noopener noreferrer\" class=\"text-blue-400 hover:text-blue-300 no-underline\">");
				hb_put_escaped(hb, s + i, ulen);
				hb_put_str(hb, "</a>");
				i = j;
				continue;
			}
		}

		/* Escaped plain text */
		switch (c) {
		case '&':  hb_put_str(hb, "&amp;");  break;
		case '<':  hb_put_str(hb, "&lt;");   break;
		case '>':  hb_put_str(hb, "&gt;");   break;
		case '"':  hb_put_str(hb, "&quot;"); break;
		default:   hb_put_char(hb, c);       break;
		}
		i++;
	}
}

/* --- Block-level Markdown parser --- */

typedef struct line_slice {
	const uint8_t *ptr;
	uint32_t len;
} line_slice_t;

static line_slice_t next_line(const uint8_t *md, uint32_t md_len, uint32_t *pos) {
	line_slice_t ls;
	uint32_t s = *pos;
	const uint8_t *nl = (const uint8_t *)memchr(md + s, '\n', (size_t)(md_len - s));
	uint32_t e = nl ? (uint32_t)(nl - md) : md_len;
	ls.ptr = md + s;
	ls.len = (e > s && md[e - 1u] == '\r') ? (e - s - 1u) : (e - s);
	*pos = (e < md_len) ? (e + 1u) : md_len;
	return ls;
}

static bool is_blank_line(line_slice_t ls) {
	for (uint32_t i = 0u; i < ls.len; ++i) {
		if (ls.ptr[i] != ' ' && ls.ptr[i] != '\t') return false;
	}
	return true;
}

static bool is_hr_line(line_slice_t ls) {
	uint32_t i = 0u;
	while (i < ls.len && (ls.ptr[i] == ' ' || ls.ptr[i] == '\t')) i++;
	if (i >= ls.len) return false;
	uint8_t ch = ls.ptr[i];
	if (ch != '-' && ch != '*' && ch != '_') return false;
	uint32_t cnt = 0u;
	while (i < ls.len && ls.ptr[i] == ch) { cnt++; i++; }
	while (i < ls.len && (ls.ptr[i] == ' ' || ls.ptr[i] == '\t')) i++;
	return cnt >= 3u && i == ls.len;
}

static uint32_t parse_heading(line_slice_t ls, const uint8_t **text_out, uint32_t *text_len) {
	uint32_t lvl = 0u;
	while (lvl < ls.len && lvl < 6u && ls.ptr[lvl] == '#') lvl++;
	if (lvl == 0u || lvl >= ls.len || ls.ptr[lvl] != ' ') return 0u;
	uint32_t s = lvl;
	while (s < ls.len && ls.ptr[s] == ' ') s++;
	if (s >= ls.len) return 0u;
	*text_out = ls.ptr + s;
	*text_len = ls.len - s;
	return lvl;
}

static bool parse_fence_open(line_slice_t ls, const uint8_t **lang_out, uint32_t *lang_len) {
	if (ls.len < 3u || ls.ptr[0] != '`' || ls.ptr[1] != '`' || ls.ptr[2] != '`') return false;
	uint32_t i = 3u;
	uint32_t ls_start = i;
	while (i < ls.len) {
		uint8_t c = ls.ptr[i];
		if ((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') ||
		    (c >= '0' && c <= '9') || c == '_' || c == '+' || c == '-') {
			i++;
		} else {
			break;
		}
	}
	uint32_t j = i;
	while (j < ls.len && (ls.ptr[j] == ' ' || ls.ptr[j] == '\t')) j++;
	if (j != ls.len) return false;
	*lang_out = ls.ptr + ls_start;
	*lang_len = i - ls_start;
	return true;
}

static bool is_fence_close(line_slice_t ls) {
	if (ls.len < 3u || ls.ptr[0] != '`' || ls.ptr[1] != '`' || ls.ptr[2] != '`') return false;
	for (uint32_t i = 3u; i < ls.len; ++i) {
		if (ls.ptr[i] != ' ' && ls.ptr[i] != '\t') return false;
	}
	return true;
}

static bool is_bq_line(line_slice_t ls, line_slice_t *inner) {
	uint32_t i = 0u;
	while (i < ls.len && (ls.ptr[i] == ' ' || ls.ptr[i] == '\t')) i++;
	if (i >= ls.len || ls.ptr[i] != '>') return false;
	i++;
	if (i < ls.len && ls.ptr[i] == ' ') i++;
	inner->ptr = ls.ptr + i;
	inner->len = ls.len - i;
	return true;
}

static bool parse_ol_line(line_slice_t ls, uint32_t *num_out, line_slice_t *inner) {
	uint32_t i = 0u;
	while (i < ls.len && (ls.ptr[i] == ' ' || ls.ptr[i] == '\t')) i++;
	if (i >= ls.len || ls.ptr[i] < '0' || ls.ptr[i] > '9') return false;
	uint32_t num = 0u;
	while (i < ls.len && ls.ptr[i] >= '0' && ls.ptr[i] <= '9') {
		num = num * 10u + (uint32_t)(ls.ptr[i] - '0');
		i++;
	}
	if (i + 1u >= ls.len || ls.ptr[i] != '.' || ls.ptr[i + 1u] != ' ') return false;
	i += 2u;
	while (i < ls.len && ls.ptr[i] == ' ') i++;
	*num_out = num;
	inner->ptr = ls.ptr + i;
	inner->len = ls.len - i;
	return true;
}

static bool parse_ul_line(line_slice_t ls, line_slice_t *inner) {
	uint32_t i = 0u;
	while (i < ls.len && (ls.ptr[i] == ' ' || ls.ptr[i] == '\t')) i++;
	if (i + 1u >= ls.len || (ls.ptr[i] != '-' && ls.ptr[i] != '*') || ls.ptr[i + 1u] != ' ') {
		return false;
	}
	i += 2u;
	while (i < ls.len && ls.ptr[i] == ' ') i++;
	inner->ptr = ls.ptr + i;
	inner->len = ls.len - i;
	return true;
}

static bool line_has_pipe(line_slice_t ls) {
	return memchr(ls.ptr, '|', (size_t)ls.len) != NULL;
}

static bool is_table_sep(line_slice_t ls) {
	if (!line_has_pipe(ls)) return false;
	bool saw_dash = false;
	for (uint32_t i = 0u; i < ls.len; ++i) {
		uint8_t c = ls.ptr[i];
		if (c == '-') saw_dash = true;
		else if (c != '|' && c != ':' && c != ' ' && c != '\t') return false;
	}
	return saw_dash;
}

static uint32_t split_table_cells(line_slice_t ls, line_slice_t *cells, uint32_t max_cells) {
	uint32_t s = 0u;
	uint32_t e = ls.len;
	while (s < e && (ls.ptr[s] == ' ' || ls.ptr[s] == '\t')) s++;
	while (e > s && (ls.ptr[e - 1u] == ' ' || ls.ptr[e - 1u] == '\t')) e--;
	if (s < e && ls.ptr[s] == '|') s++;
	if (e > s && ls.ptr[e - 1u] == '|') e--;

	uint32_t count = 0u;
	bool in_code = false;
	uint32_t cur = s;
	for (uint32_t i = s; i <= e; ++i) {
		if (i < e && ls.ptr[i] == '\\' && i + 1u < e && ls.ptr[i + 1u] == '|') {
			i++;
			continue;
		}
		if (i < e && ls.ptr[i] == '`') {
			in_code = !in_code;
			continue;
		}
		if (i == e || (ls.ptr[i] == '|' && !in_code)) {
			uint32_t cs = cur;
			uint32_t ce = i;
			while (cs < ce && (ls.ptr[cs] == ' ' || ls.ptr[cs] == '\t')) cs++;
			while (ce > cs && (ls.ptr[ce - 1u] == ' ' || ls.ptr[ce - 1u] == '\t')) ce--;
			if (count < max_cells) {
				cells[count].ptr = ls.ptr + cs;
				cells[count].len = ce - cs;
				count++;
			}
			cur = i + 1u;
		}
	}
	return count;
}

static uint8_t parse_table_align(line_slice_t cell) {
	if (cell.len == 0u) return 0u;
	bool left_c = cell.ptr[0] == ':';
	bool right_c = cell.ptr[cell.len - 1u] == ':';
	if (left_c && right_c) return 2u; /* center */
	if (right_c) return 1u;           /* right */
	return 0u;                        /* left */
}

static const char *const k_copy_svg =
	"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"16\" height=\"16\" "
	"viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"w-4 h-4\">"
	"<path d=\"M360-240q-33 0-56.5-23.5T280-320v-480q0-33 23.5-56.5T360-880h360q33 0 56.5 "
	"23.5T800-800v480q0 33-23.5 56.5T720-240H360Zm0-80h360v-480H360v480ZM200-80q-33 "
	"0-56.5-23.5T120-160v-560h80v560h440v80H200Zm160-240v-480 480Z\"/></svg>";

uint32_t csg_hot_render_markdown_buf(const uint8_t *md, uint32_t md_len,
                                     uint8_t *out, uint32_t out_cap) {
	if (!out || out_cap == 0u) return 0u;
	if (!md || md_len == 0u) return 0u;

	html_buf_t hb;
	hb.ptr = out;
	hb.len = 0u;
	hb.cap = out_cap;
	hb.overflow = false;

	uint32_t pos = 0u;
	while (pos < md_len && !hb.overflow) {
		uint32_t line_start = pos;
		line_slice_t ls = next_line(md, md_len, &pos);

		/* Strip single-line or block HTML comment outside code fences. */
		if (ls.len >= 4u && memcmp(ls.ptr, "<!--", 4) == 0) {
			uint32_t cpos = line_start + 4u;
			while (cpos + 2u < md_len &&
			       !(md[cpos] == '-' && md[cpos + 1u] == '-' && md[cpos + 2u] == '>')) {
				cpos++;
			}
			pos = (cpos + 2u < md_len) ? (cpos + 3u) : md_len;
			continue;
		}

		/* Fenced code block */
		const uint8_t *lang_p = NULL;
		uint32_t lang_l = 0u;
		if (parse_fence_open(ls, &lang_p, &lang_l)) {
			uint32_t code_start = pos;
			uint32_t code_end = pos;
			while (pos < md_len) {
				uint32_t cur_start = pos;
				line_slice_t cl = next_line(md, md_len, &pos);
				if (is_fence_close(cl)) {
					code_end = cur_start;
					break;
				}
				code_end = pos;
			}
			if (code_end > code_start && md[code_end - 1u] == '\n') code_end--;
			if (code_end > code_start && md[code_end - 1u] == '\r') code_end--;

			const uint8_t *disp_lang = lang_l > 0u ? lang_p : (const uint8_t *)"text";
			uint32_t disp_len = lang_l > 0u ? lang_l : 4u;
			uint32_t lang_id = csg_hot_lang_from_name((const char *)disp_lang, disp_len);

			hb_put_str(&hb, "<div dir=\"ltr\" class=\"csg-codeblock md-code-surface relative whitespace-pre-wrap word-break-all my-2 rounded-xl bg-muted border border-border\">");
			hb_put_str(&hb, "<div class=\"csg-codeblock-header min-h-7 relative box-border flex flex-row items-center justify-between rounded-t border-b border-border px-2 py-0.5\">");
			hb_put_str(&hb, "<div class=\"csg-code-lang font-sans text-base text-muted-foreground\">");
			hb_put_escaped(&hb, disp_lang, disp_len);
			hb_put_str(&hb, "</div><div class=\"flex flex-row items-center gap-2 justify-end\">");
			hb_put_str(&hb, "<button type=\"button\" data-csg-action=\"chat.code.copy\" aria-label=\"Copy\" title=\"Copy\" class=\"csg-code-copy appearance-none bg-transparent border-0 p-0 cursor-pointer text-secondary-foreground hover:text-foreground transition-colors\">");
			hb_put_str(&hb, k_copy_svg);
			hb_put_str(&hb, "</button></div></div><div class=\"p-3\"><pre dir=\"ltr\" class=\"csg-code-pre m-0 whitespace-pre-wrap break-words font-mono text-sm\"><code dir=\"ltr\" class=\"language-");
			hb_put_escaped(&hb, disp_lang, disp_len);
			hb_put_str(&hb, "\">");
			if (code_end > code_start) {
				hl_into_buf(&hb, md + code_start, code_end - code_start, lang_id);
			}
			hb_put_str(&hb, "</code></pre></div></div>");
			continue;
		}

		if (is_blank_line(ls)) continue;

		if (is_hr_line(ls)) {
			hb_put_str(&hb, "<hr class=\"my-3 border-0 border-t border-border\">");
			continue;
		}

		const uint8_t *htext = NULL;
		uint32_t hlen = 0u;
		uint32_t hlvl = parse_heading(ls, &htext, &hlen);
		if (hlvl > 0u) {
			if (hlvl > 4u) hlvl = 4u;
			hb_put_str(&hb, "<h");
			hb_put_char(&hb, (uint8_t)('0' + hlvl));
			hb_put_char(&hb, '>');
			render_inline(&hb, htext, hlen, false);
			hb_put_str(&hb, "</h");
			hb_put_char(&hb, (uint8_t)('0' + hlvl));
			hb_put_char(&hb, '>');
			continue;
		}

		/* Blockquote */
		line_slice_t inner;
		if (is_bq_line(ls, &inner)) {
			hb_put_str(&hb, "<blockquote>");
			render_inline(&hb, inner.ptr, inner.len, false);
			while (pos < md_len) {
				uint32_t save = pos;
				line_slice_t nxt = next_line(md, md_len, &pos);
				if (is_bq_line(nxt, &inner)) {
					hb_put_str(&hb, "<br>");
					render_inline(&hb, inner.ptr, inner.len, false);
				} else {
					pos = save;
					break;
				}
			}
			hb_put_str(&hb, "</blockquote>");
			continue;
		}

		/* Ordered list */
		uint32_t ol_num = 1u;
		if (parse_ol_line(ls, &ol_num, &inner)) {
			hb_put_str(&hb, "<ol");
			if (ol_num != 1u) {
				hb_put_str(&hb, " start=\"");
				hb_put_u32(&hb, ol_num);
				hb_put_char(&hb, '"');
			}
			hb_put_str(&hb, "><li>");
			render_inline(&hb, inner.ptr, inner.len, false);
			hb_put_str(&hb, "</li>");
			while (pos < md_len) {
				uint32_t save = pos;
				line_slice_t nxt = next_line(md, md_len, &pos);
				uint32_t dummy = 0u;
				if (parse_ol_line(nxt, &dummy, &inner)) {
					hb_put_str(&hb, "<li>");
					render_inline(&hb, inner.ptr, inner.len, false);
					hb_put_str(&hb, "</li>");
				} else {
					pos = save;
					break;
				}
			}
			hb_put_str(&hb, "</ol>");
			continue;
		}

		/* Unordered / task list */
		if (parse_ul_line(ls, &inner)) {
			hb_put_str(&hb, "<ul>");
			bool first = true;
			for (;;) {
				if (!first) {
					uint32_t save = pos;
					line_slice_t nxt = next_line(md, md_len, &pos);
					if (!parse_ul_line(nxt, &inner)) {
						pos = save;
						break;
					}
				}
				first = false;
				if (inner.len >= 4u && inner.ptr[0] == '[' &&
				    (inner.ptr[1] == ' ' || inner.ptr[1] == 'x' || inner.ptr[1] == 'X') &&
				    inner.ptr[2] == ']' && inner.ptr[3] == ' ') {
					bool checked = (inner.ptr[1] == 'x' || inner.ptr[1] == 'X');
					hb_put_str(&hb, "<li class=\"csg-task-item\"><input type=\"checkbox\" class=\"csg-task-box\" disabled");
					if (checked) hb_put_str(&hb, " checked");
					hb_put_str(&hb, "> <span>");
					render_inline(&hb, inner.ptr + 4u, inner.len - 4u, false);
					hb_put_str(&hb, "</span></li>");
				} else {
					hb_put_str(&hb, "<li>");
					render_inline(&hb, inner.ptr, inner.len, false);
					hb_put_str(&hb, "</li>");
				}
				if (pos >= md_len) break;
			}
			hb_put_str(&hb, "</ul>");
			continue;
		}

		/* Pipe table */
		if (line_has_pipe(ls) && pos < md_len) {
			uint32_t save_after_hdr = pos;
			line_slice_t sep = next_line(md, md_len, &pos);
			if (is_table_sep(sep)) {
				line_slice_t sep_cells[32];
				uint8_t aligns[32];
				uint32_t sep_n = split_table_cells(sep, sep_cells, 32u);
				for (uint32_t c = 0u; c < sep_n; ++c) aligns[c] = parse_table_align(sep_cells[c]);

				hb_put_str(&hb, "<div class=\"md-table-bleed\"><div class=\"md-table-host\" data-width-mode=\"column\"><div class=\"md-table-scroll\" role=\"region\" tabindex=\"0\" aria-label=\"Scrollable table\"><table class=\"md-table-el\"><thead><tr>");
				line_slice_t hcells[32];
				uint32_t hn = split_table_cells(ls, hcells, 32u);
				for (uint32_t c = 0u; c < hn; ++c) {
					hb_put_str(&hb, "<th");
					if (c < sep_n && aligns[c] == 1u) hb_put_str(&hb, " style=\"text-align:right\"");
					else if (c < sep_n && aligns[c] == 2u) hb_put_str(&hb, " style=\"text-align:center\"");
					hb_put_char(&hb, '>');
					render_inline(&hb, hcells[c].ptr, hcells[c].len, false);
					hb_put_str(&hb, "</th>");
				}
				hb_put_str(&hb, "</tr></thead><tbody>");
				while (pos < md_len) {
					uint32_t save_row = pos;
					line_slice_t row = next_line(md, md_len, &pos);
					if (is_blank_line(row) || !line_has_pipe(row)) {
						pos = save_row;
						break;
					}
					line_slice_t rcells[32];
					uint32_t rn = split_table_cells(row, rcells, 32u);
					hb_put_str(&hb, "<tr>");
					for (uint32_t c = 0u; c < rn; ++c) {
						hb_put_str(&hb, "<td");
						if (c < sep_n && aligns[c] == 1u) hb_put_str(&hb, " style=\"text-align:right\"");
						else if (c < sep_n && aligns[c] == 2u) hb_put_str(&hb, " style=\"text-align:center\"");
						hb_put_char(&hb, '>');
						render_inline(&hb, rcells[c].ptr, rcells[c].len, false);
						hb_put_str(&hb, "</td>");
					}
					hb_put_str(&hb, "</tr>");
				}
				hb_put_str(&hb, "</tbody></table></div></div></div>");
				continue;
			}
			pos = save_after_hdr;
		}

		/* Paragraph */
		hb_put_str(&hb, "<p>");
		render_inline(&hb, ls.ptr, ls.len, false);
		while (pos < md_len) {
			uint32_t save = pos;
			line_slice_t nxt = next_line(md, md_len, &pos);
			if (is_blank_line(nxt) || is_hr_line(nxt)) { pos = save; break; }
			const uint8_t *dl = NULL;
			uint32_t dll = 0u;
			uint32_t dn = 0u;
			line_slice_t di;
			if (parse_fence_open(nxt, &dl, &dll) ||
			    parse_heading(nxt, &dl, &dll) > 0u ||
			    is_bq_line(nxt, &di) ||
			    parse_ol_line(nxt, &dn, &di) ||
			    parse_ul_line(nxt, &di)) {
				pos = save;
				break;
			}
			if (line_has_pipe(nxt) && pos < md_len) {
				uint32_t save2 = pos;
				line_slice_t maybe_sep = next_line(md, md_len, &pos);
				pos = save2;
				if (is_table_sep(maybe_sep)) {
					pos = save;
					break;
				}
			}
			hb_put_str(&hb, "<br>");
			render_inline(&hb, nxt.ptr, nxt.len, false);
		}
		hb_put_str(&hb, "</p>");
	}

	return hb.overflow ? 0u : hb.len;
}
