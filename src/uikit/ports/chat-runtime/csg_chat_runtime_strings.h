#ifndef CSG_CHAT_RUNTIME_STRINGS_H
#define CSG_CHAT_RUNTIME_STRINGS_H

/*
 * Verbatim Chat UI Strings, i18n Plumbing, Thinking & Board Read Formatters.
 * Pure ISO C11, zero heap allocations, zero idle timers.
 *
 * Every string is grounded 1:1 in:
 *   - parity/assets/fetched/i18n/en.json (7,577 Chrome i18n message keys)
 *   - parity/reverse/bundles/main.js:17333-17336 (fqd/gqd thinking block)
 *   - parity/reverse/bundles/main.js:17415-17435 (atd/btd/ctd/dtd/gtd/ltd/mtd)
 *   - parity/reverse/bundles/main.js:17793-17802 (hzd/izd/jzd tool summaries)
 *   - parity/reverse/bundles/main.js:17824-17825 (feedback buttons)
 *   - parity/reverse/bundles/main.js:21053 (composer placeholder)
 *   - parity/reverse/bundles/main.js:21863 (subagent status labels)
 */

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

typedef struct csg_cr_i18n_entry {
	const char *key;
	const char *message;
	const char *placeholder_1;
	const char *placeholder_2;
	const char *ref_anchor;
} csg_cr_i18n_entry_t;

/* Static-const i18n table (exact keys from parity/assets/fetched/i18n/en.json) */
const csg_cr_i18n_entry_t *csg_cr_i18n_table(size_t *out_count);
const char *csg_cr_i18n_get(const char *key, const char *sub1, const char *sub2,
                            char *out, size_t out_cap);

/* Verbatim Thinking / Thought formatters (main.js:17333-17336) */
size_t csg_cr_fmt_thinking_live(int32_t elapsed_sec, char *out, size_t out_cap);
size_t csg_cr_fmt_thought_done(int32_t duration_sec, bool has_duration, char *out, size_t out_cap);
size_t csg_cr_fmt_elapsed_hms(uint64_t elapsed_ms, char *out, size_t out_cap);

/* Verbatim Board & Tool Read formatters (main.js:17428, 17793-17802) */
size_t csg_cr_fmt_read_board(uint32_t count, const char *source, char *out, size_t out_cap);
size_t csg_cr_fmt_tool_summary(const char *kind, const char *arg1, const char *arg2,
                               char *out, size_t out_cap);

#ifdef __cplusplus
}
#endif

#endif /* CSG_CHAT_RUNTIME_STRINGS_H */
