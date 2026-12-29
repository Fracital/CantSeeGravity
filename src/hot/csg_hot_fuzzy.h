#ifndef CSG_HOT_FUZZY_H
#define CSG_HOT_FUZZY_H

#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

typedef struct csg_fuzzy_match {
	uint32_t index;
	int32_t score;
} csg_fuzzy_match_t;

/*
 * Batch fuzzy scorer (word-boundary, camelCase, prefix, consecutive match bonuses).
 * Input format:
 *   u32 query_len
 *   u32 item_count
 *   u32 top_k (0 = return all matching items up to out_cap)
 *   u32 flags (bit 0 = case_sensitive)
 *   query bytes (query_len)
 *   u32 item_lens[item_count]
 *   concatenated raw UTF-8 item bytes
 * Output format:
 *   u32 match_count
 *   csg_fuzzy_match_t matches[match_count] (sorted descending by score, ties by ascending index)
 * Returns total bytes written to out, or 0 on error / overflow.
 */
uint32_t csg_hot_fuzzy_batch_buf(const uint8_t *in, uint32_t in_len,
                                 uint8_t *out, uint32_t out_cap);

#ifdef __cplusplus
}
#endif

#endif /* CSG_HOT_FUZZY_H */
