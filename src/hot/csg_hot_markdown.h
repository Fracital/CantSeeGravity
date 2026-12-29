#ifndef CSG_HOT_MARKDOWN_H
#define CSG_HOT_MARKDOWN_H

#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/*
 * Highlights raw source code into HTML with <span class="tok-*"> tags.
 * Always escapes &, <, >, " before wrapping tokens.
 * Returns byte length written to out, or 0 on overflow.
 */
uint32_t csg_hot_highlight_code_buf(const uint8_t *code, uint32_t code_len,
                                    uint32_t lang_id, uint8_t *out, uint32_t out_cap);

/*
 * Single-pass zero-regex Markdown-to-HTML renderer with built-in C11
 * code block syntax coloring and safe-scheme link/image filtering.
 * Returns byte length written to out, or 0 on overflow.
 */
uint32_t csg_hot_render_markdown_buf(const uint8_t *md, uint32_t md_len,
                                     uint8_t *out, uint32_t out_cap);

#ifdef __cplusplus
}
#endif

#endif /* CSG_HOT_MARKDOWN_H */
