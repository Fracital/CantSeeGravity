#ifndef CSG_HOT_ANSI_H
#define CSG_HOT_ANSI_H

#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define CSG_ANSI_FLAG_BOLD      (1u << 0)
#define CSG_ANSI_FLAG_DIM       (1u << 1)
#define CSG_ANSI_FLAG_ITALIC    (1u << 2)
#define CSG_ANSI_FLAG_UNDERLINE (1u << 3)
#define CSG_ANSI_FLAG_INVERSE   (1u << 4)
#define CSG_ANSI_FLAG_STRIKE    (1u << 5)
#define CSG_ANSI_FLAG_FG_SET    (1u << 6)
#define CSG_ANSI_FLAG_BG_SET    (1u << 7)
#define CSG_ANSI_BASIC_FG_SHIFT 8u
#define CSG_ANSI_BASIC_BG_SHIFT 16u

typedef struct csg_ansi_segment {
	uint32_t start;   /* UTF-16 code unit offset in original input */
	uint32_t len;     /* UTF-16 code unit length */
	uint32_t fg_rgba; /* 0xRRGGBBFF when CSG_ANSI_FLAG_FG_SET */
	uint32_t bg_rgba; /* 0xRRGGBBFF when CSG_ANSI_FLAG_BG_SET */
	uint32_t flags;   /* style bits + basic ANSI codes (30..37/90..97, 40..47/100..107) */
} csg_ansi_segment_t;

/*
 * Single-pass ANSI/VT100 SGR parser.
 * Strips OSC and non-SGR CSI sequences, parses 16/256/24-bit RGB SGR codes,
 * and writes flat segment records into out:
 *   u32 seg_count
 *   csg_ansi_segment_t segments[seg_count]
 * Returns total bytes written to out, or 0 on overflow.
 */
uint32_t csg_hot_parse_ansi_buf(const uint8_t *in, uint32_t in_len,
                                uint8_t *out, uint32_t out_cap);

#ifdef __cplusplus
}
#endif

#endif /* CSG_HOT_ANSI_H */
