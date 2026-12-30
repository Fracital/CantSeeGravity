/*
 * WebAssembly reactor entry point for Darkmatter's C11 hot-path engines.
 * Compiles with zero malloc under -std=c11 -O3 -Wall -Wextra -Werror -Wpedantic.
 */
#include "accounts/csg_accounts_hot.h"
#include "hot/csg_hot_ansi.h"
#include "hot/csg_hot_diff.h"
#include "hot/csg_hot_fuzzy.h"
#include "hot/csg_hot_markdown.h"

#include <stdint.h>

#ifdef CSG_WASM
#define CSG_HOT_EXPORT __attribute__((visibility("default")))
#else
#define CSG_HOT_EXPORT
#endif

#define CSG_HOT_IN_CAP  (512u * 1024u)
#define CSG_HOT_OUT_CAP (2048u * 1024u)

_Alignas(8) static uint8_t g_in_buf[CSG_HOT_IN_CAP];
_Alignas(8) static uint8_t g_out_buf[CSG_HOT_OUT_CAP];

CSG_HOT_EXPORT uint32_t csg_hot_version(void) {
	return 1u;
}

CSG_HOT_EXPORT uint8_t *csg_hot_in_ptr(void) {
	return g_in_buf;
}

CSG_HOT_EXPORT uint32_t csg_hot_in_cap(void) {
	return CSG_HOT_IN_CAP;
}

CSG_HOT_EXPORT uint8_t *csg_hot_out_ptr(void) {
	return g_out_buf;
}

CSG_HOT_EXPORT uint32_t csg_hot_out_cap(void) {
	return CSG_HOT_OUT_CAP;
}

CSG_HOT_EXPORT uint32_t csg_hot_diff_lines(uint32_t in_len) {
	if (in_len > CSG_HOT_IN_CAP) return 0u;
	return csg_hot_diff_lines_buf(g_in_buf, in_len, g_out_buf, CSG_HOT_OUT_CAP);
}

CSG_HOT_EXPORT uint32_t csg_hot_tokenize_line(uint32_t in_len, uint32_t lang_id) {
	if (in_len > CSG_HOT_IN_CAP) return 0u;
	return csg_hot_tokenize_line_buf(g_in_buf, in_len, lang_id, g_out_buf, CSG_HOT_OUT_CAP);
}

CSG_HOT_EXPORT uint32_t csg_hot_render_markdown(uint32_t in_len) {
	if (in_len > CSG_HOT_IN_CAP) return 0u;
	return csg_hot_render_markdown_buf(g_in_buf, in_len, g_out_buf, CSG_HOT_OUT_CAP);
}

CSG_HOT_EXPORT uint32_t csg_hot_highlight_code(uint32_t in_len, uint32_t lang_id) {
	if (in_len > CSG_HOT_IN_CAP) return 0u;
	return csg_hot_highlight_code_buf(g_in_buf, in_len, lang_id, g_out_buf, CSG_HOT_OUT_CAP);
}

CSG_HOT_EXPORT uint32_t csg_hot_parse_ansi(uint32_t in_len) {
	if (in_len > CSG_HOT_IN_CAP) return 0u;
	return csg_hot_parse_ansi_buf(g_in_buf, in_len, g_out_buf, CSG_HOT_OUT_CAP);
}

CSG_HOT_EXPORT uint32_t csg_hot_fuzzy_batch(uint32_t in_len) {
	if (in_len > CSG_HOT_IN_CAP) return 0u;
	return csg_hot_fuzzy_batch_buf(g_in_buf, in_len, g_out_buf, CSG_HOT_OUT_CAP);
}

CSG_HOT_EXPORT uint32_t csg_hot_accounts_eval_ring(uint32_t in_len) {
	if (in_len > CSG_HOT_IN_CAP) return 0u;
	return csg_hot_accounts_eval_ring_buf(g_in_buf, in_len, g_out_buf, CSG_HOT_OUT_CAP);
}

CSG_HOT_EXPORT uint32_t csg_hot_accounts_process(uint32_t in_len) {
	if (in_len > CSG_HOT_IN_CAP) return 0u;
	return csg_hot_accounts_process_buf(g_in_buf, in_len, g_out_buf, CSG_HOT_OUT_CAP);
}
