#ifndef CSG_HOT_DIFF_H
#define CSG_HOT_DIFF_H

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

typedef enum csg_hot_lang {
	CSG_HOT_LANG_TEXT = 0,
	CSG_HOT_LANG_JS = 1,
	CSG_HOT_LANG_TS = 2,
	CSG_HOT_LANG_C = 3,
	CSG_HOT_LANG_CPP = 4,
	CSG_HOT_LANG_RUST = 5,
	CSG_HOT_LANG_PYTHON = 6,
	CSG_HOT_LANG_GO = 7,
	CSG_HOT_LANG_JSON = 8,
	CSG_HOT_LANG_CSS = 9,
	CSG_HOT_LANG_HTML = 10,
	CSG_HOT_LANG_DIFF = 11,
	CSG_HOT_LANG_SHELL = 12,
	CSG_HOT_LANG_SQL = 13,
	CSG_HOT_LANG_CONFIG = 14,
	CSG_HOT_LANG_MARKDOWN = 15
} csg_hot_lang_t;

typedef enum csg_hot_tok_kind {
	CSG_HOT_TOK_PLAIN = 0,
	CSG_HOT_TOK_COMMENT = 1,
	CSG_HOT_TOK_KEYWORD = 2,
	CSG_HOT_TOK_STRING = 3,
	CSG_HOT_TOK_NUMBER = 4,
	CSG_HOT_TOK_FUNCTION = 5,
	CSG_HOT_TOK_TYPE = 6,
	CSG_HOT_TOK_PROPERTY = 7,
	CSG_HOT_TOK_OPERATOR = 8,
	CSG_HOT_TOK_PUNCT = 9,
	CSG_HOT_TOK_TAG = 10,
	CSG_HOT_TOK_VAR = 11,
	CSG_HOT_TOK_DIFF_ADD = 12,
	CSG_HOT_TOK_DIFF_DEL = 13,
	CSG_HOT_TOK_DIFF_HUNK = 14
} csg_hot_tok_kind_t;

typedef struct csg_hot_diff_chunk {
	uint32_t op;    /* 0=equal, 1=removed, 2=added */
	uint32_t count;
} csg_hot_diff_chunk_t;

typedef struct csg_hot_token {
	uint32_t start; /* UTF-16 code unit offset for JS slicing */
	uint32_t len;   /* UTF-16 code unit length */
	uint32_t kind;  /* csg_hot_tok_kind_t */
} csg_hot_token_t;

typedef struct csg_hot_byte_token {
	uint32_t start; /* byte offset */
	uint32_t len;   /* byte length */
	uint32_t kind;  /* csg_hot_tok_kind_t */
} csg_hot_byte_token_t;

uint64_t csg_hot_fnv1a64(const char *s, size_t len);
uint32_t csg_hot_lang_from_name(const char *name, size_t len);

/*
 * Input format:
 *   u32 old_count
 *   u32 new_count
 *   u32 flags (bit 0 = ignore ASCII whitespace)
 *   u32 old_lens[old_count]
 *   u32 new_lens[new_count]
 *   raw UTF-8 bytes of old lines followed by new lines
 * Output format:
 *   u32 chunk_count
 *   csg_hot_diff_chunk_t chunks[chunk_count]
 * Returns total bytes written to out, or 0 on error / overflow / fallback.
 */
uint32_t csg_hot_diff_lines_buf(const uint8_t *in, uint32_t in_len,
                                uint8_t *out, uint32_t out_cap);

/*
 * Output format:
 *   u32 token_count
 *   csg_hot_token_t tokens[token_count]
 * Returns total bytes written to out, or 0 on error / overflow.
 */
uint32_t csg_hot_tokenize_line_buf(const uint8_t *line, uint32_t line_len,
                                   uint32_t lang_id, uint8_t *out, uint32_t out_cap);

/*
 * Byte-offset tokenizer callback used by csg_hot_highlight_code.
 * Returns number of tokens emitted (capped at out_cap_tokens).
 */
uint32_t csg_hot_tokenize_bytes_cb(const uint8_t *src, uint32_t src_len,
                                   uint32_t lang_id,
                                   void (*emit)(void *ctx, uint32_t start, uint32_t len, uint32_t kind),
                                   void *ctx);

#ifdef __cplusplus
}
#endif

#endif /* CSG_HOT_DIFF_H */
