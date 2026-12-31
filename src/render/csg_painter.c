#include "csg_painter.h"

#include <math.h>
#include <stddef.h>
#include <string.h>

#ifndef CSG_WASM
#include <stdio.h>
#endif

#ifdef CSG_WITH_KRUNK_GL
#include <glad/glad.h>
#endif

#define CSG_CLIP_STACK_MAX 16u

typedef struct csg_clip_rect {
    int x0;
    int y0;
    int x1;
    int y1;
} csg_clip_rect_t;

/*
 * Compact 5x7 ASCII bitmap font (printable ASCII 0x20..0x7E, 95 glyphs).
 * Each glyph is 7 rows; bits 4..0 encode columns left-to-right.
 * Zero heap allocations, pure ISO C11 static const table.
 */
static const uint8_t k_font5x7[95][7] = {
    {0x00,0x00,0x00,0x00,0x00,0x00,0x00}, /* ' ' */
    {0x04,0x04,0x04,0x04,0x04,0x00,0x04}, /* '!' */
    {0x0A,0x0A,0x0A,0x00,0x00,0x00,0x00}, /* '"' */
    {0x0A,0x0A,0x1F,0x0A,0x1F,0x0A,0x0A}, /* '#' */
    {0x04,0x0F,0x14,0x0E,0x05,0x1E,0x04}, /* '$' */
    {0x18,0x19,0x02,0x04,0x08,0x13,0x03}, /* '%' */
    {0x0C,0x12,0x14,0x08,0x15,0x12,0x0D}, /* '&' */
    {0x0C,0x04,0x08,0x00,0x00,0x00,0x00}, /* '\'' */
    {0x02,0x04,0x08,0x08,0x08,0x04,0x02}, /* '(' */
    {0x08,0x04,0x02,0x02,0x02,0x04,0x08}, /* ')' */
    {0x00,0x04,0x15,0x0E,0x15,0x04,0x00}, /* '*' */
    {0x00,0x04,0x04,0x1F,0x04,0x04,0x00}, /* '+' */
    {0x00,0x00,0x00,0x00,0x0C,0x04,0x08}, /* ',' */
    {0x00,0x00,0x00,0x1F,0x00,0x00,0x00}, /* '-' */
    {0x00,0x00,0x00,0x00,0x00,0x0C,0x0C}, /* '.' */
    {0x00,0x01,0x02,0x04,0x08,0x10,0x00}, /* '/' */
    {0x0E,0x11,0x13,0x15,0x19,0x11,0x0E}, /* '0' */
    {0x04,0x0C,0x04,0x04,0x04,0x04,0x0E}, /* '1' */
    {0x0E,0x11,0x01,0x02,0x04,0x08,0x1F}, /* '2' */
    {0x1F,0x02,0x04,0x02,0x01,0x11,0x0E}, /* '3' */
    {0x02,0x06,0x0A,0x12,0x1F,0x02,0x02}, /* '4' */
    {0x1F,0x10,0x1E,0x01,0x01,0x11,0x0E}, /* '5' */
    {0x06,0x08,0x10,0x1E,0x11,0x11,0x0E}, /* '6' */
    {0x1F,0x01,0x02,0x04,0x08,0x08,0x08}, /* '7' */
    {0x0E,0x11,0x11,0x0E,0x11,0x11,0x0E}, /* '8' */
    {0x0E,0x11,0x11,0x0F,0x01,0x02,0x0C}, /* '9' */
    {0x00,0x0C,0x0C,0x00,0x0C,0x0C,0x00}, /* ':' */
    {0x00,0x0C,0x0C,0x00,0x0C,0x04,0x08}, /* ';' */
    {0x02,0x04,0x08,0x10,0x08,0x04,0x02}, /* '<' */
    {0x00,0x00,0x1F,0x00,0x1F,0x00,0x00}, /* '=' */
    {0x08,0x04,0x02,0x01,0x02,0x04,0x08}, /* '>' */
    {0x0E,0x11,0x01,0x02,0x04,0x00,0x04}, /* '?' */
    {0x0E,0x11,0x01,0x0D,0x15,0x15,0x0E}, /* '@' */
    {0x0E,0x11,0x11,0x11,0x1F,0x11,0x11}, /* 'A' */
    {0x1E,0x11,0x11,0x1E,0x11,0x11,0x1E}, /* 'B' */
    {0x0E,0x11,0x10,0x10,0x10,0x11,0x0E}, /* 'C' */
    {0x1C,0x12,0x11,0x11,0x11,0x12,0x1C}, /* 'D' */
    {0x1F,0x10,0x10,0x1E,0x10,0x10,0x1F}, /* 'E' */
    {0x1F,0x10,0x10,0x1E,0x10,0x10,0x10}, /* 'F' */
    {0x0E,0x11,0x10,0x17,0x11,0x11,0x0F}, /* 'G' */
    {0x11,0x11,0x11,0x1F,0x11,0x11,0x11}, /* 'H' */
    {0x0E,0x04,0x04,0x04,0x04,0x04,0x0E}, /* 'I' */
    {0x07,0x02,0x02,0x02,0x02,0x12,0x0C}, /* 'J' */
    {0x11,0x12,0x14,0x18,0x14,0x12,0x11}, /* 'K' */
    {0x10,0x10,0x10,0x10,0x10,0x10,0x1F}, /* 'L' */
    {0x11,0x1B,0x15,0x15,0x11,0x11,0x11}, /* 'M' */
    {0x11,0x11,0x19,0x15,0x13,0x11,0x11}, /* 'N' */
    {0x0E,0x11,0x11,0x11,0x11,0x11,0x0E}, /* 'O' */
    {0x1E,0x11,0x11,0x1E,0x10,0x10,0x10}, /* 'P' */
    {0x0E,0x11,0x11,0x11,0x15,0x12,0x0D}, /* 'Q' */
    {0x1E,0x11,0x11,0x1E,0x14,0x12,0x11}, /* 'R' */
    {0x0F,0x10,0x10,0x0E,0x01,0x01,0x1E}, /* 'S' */
    {0x1F,0x04,0x04,0x04,0x04,0x04,0x04}, /* 'T' */
    {0x11,0x11,0x11,0x11,0x11,0x11,0x0E}, /* 'U' */
    {0x11,0x11,0x11,0x11,0x11,0x0A,0x04}, /* 'V' */
    {0x11,0x11,0x11,0x15,0x15,0x15,0x0A}, /* 'W' */
    {0x11,0x11,0x0A,0x04,0x0A,0x11,0x11}, /* 'X' */
    {0x11,0x11,0x11,0x0A,0x04,0x04,0x04}, /* 'Y' */
    {0x1F,0x01,0x02,0x04,0x08,0x10,0x1F}, /* 'Z' */
    {0x0E,0x08,0x08,0x08,0x08,0x08,0x0E}, /* '[' */
    {0x00,0x10,0x08,0x04,0x02,0x01,0x00}, /* '\\' */
    {0x0E,0x02,0x02,0x02,0x02,0x02,0x0E}, /* ']' */
    {0x04,0x0A,0x11,0x00,0x00,0x00,0x00}, /* '^' */
    {0x00,0x00,0x00,0x00,0x00,0x00,0x1F}, /* '_' */
    {0x08,0x04,0x02,0x00,0x00,0x00,0x00}, /* '`' */
    {0x00,0x00,0x0E,0x01,0x0F,0x11,0x0F}, /* 'a' */
    {0x10,0x10,0x16,0x19,0x11,0x11,0x1E}, /* 'b' */
    {0x00,0x00,0x0E,0x10,0x10,0x11,0x0E}, /* 'c' */
    {0x01,0x01,0x0D,0x13,0x11,0x11,0x0F}, /* 'd' */
    {0x00,0x00,0x0E,0x11,0x1F,0x10,0x0E}, /* 'e' */
    {0x06,0x09,0x08,0x1C,0x08,0x08,0x08}, /* 'f' */
    {0x00,0x0F,0x11,0x11,0x0F,0x01,0x0E}, /* 'g' */
    {0x10,0x10,0x16,0x19,0x11,0x11,0x11}, /* 'h' */
    {0x04,0x00,0x0C,0x04,0x04,0x04,0x0E}, /* 'i' */
    {0x02,0x00,0x06,0x02,0x02,0x12,0x0C}, /* 'j' */
    {0x10,0x10,0x12,0x14,0x18,0x14,0x12}, /* 'k' */
    {0x0C,0x04,0x04,0x04,0x04,0x04,0x0E}, /* 'l' */
    {0x00,0x00,0x1A,0x15,0x15,0x11,0x11}, /* 'm' */
    {0x00,0x00,0x16,0x19,0x11,0x11,0x11}, /* 'n' */
    {0x00,0x00,0x0E,0x11,0x11,0x11,0x0E}, /* 'o' */
    {0x00,0x00,0x1E,0x11,0x1E,0x10,0x10}, /* 'p' */
    {0x00,0x00,0x0D,0x13,0x0F,0x01,0x01}, /* 'q' */
    {0x00,0x00,0x16,0x19,0x10,0x10,0x10}, /* 'r' */
    {0x00,0x00,0x0E,0x10,0x0E,0x01,0x1E}, /* 's' */
    {0x08,0x08,0x1C,0x08,0x08,0x09,0x06}, /* 't' */
    {0x00,0x00,0x11,0x11,0x11,0x13,0x0D}, /* 'u' */
    {0x00,0x00,0x11,0x11,0x11,0x0A,0x04}, /* 'v' */
    {0x00,0x00,0x11,0x11,0x15,0x15,0x0A}, /* 'w' */
    {0x00,0x00,0x11,0x0A,0x04,0x0A,0x11}, /* 'x' */
    {0x00,0x00,0x11,0x11,0x0F,0x01,0x0E}, /* 'y' */
    {0x00,0x00,0x1F,0x02,0x04,0x08,0x1F}, /* 'z' */
    {0x02,0x04,0x04,0x08,0x04,0x04,0x02}, /* '{' */
    {0x04,0x04,0x04,0x04,0x04,0x04,0x04}, /* '|' */
    {0x08,0x04,0x04,0x02,0x04,0x04,0x08}, /* '}' */
    {0x00,0x00,0x08,0x15,0x02,0x00,0x00}, /* '~' */
};

static csg_clip_rect_t clip_intersect(csg_clip_rect_t a, csg_clip_rect_t b) {
    csg_clip_rect_t r;
    r.x0 = (a.x0 > b.x0) ? a.x0 : b.x0;
    r.y0 = (a.y0 > b.y0) ? a.y0 : b.y0;
    r.x1 = (a.x1 < b.x1) ? a.x1 : b.x1;
    r.y1 = (a.y1 < b.y1) ? a.y1 : b.y1;
    if (r.x1 < r.x0) r.x1 = r.x0;
    if (r.y1 < r.y0) r.y1 = r.y0;
    return r;
}

/* Exact integer division by 255 for 0 <= x <= 65025 (255 * 255). */
static uint32_t div255_u32(uint32_t x) {
    return (x + 1u + (x >> 8u)) >> 8u;
}

static uint32_t pack_rgba_mem(uint8_t r, uint8_t g, uint8_t b, uint8_t a) {
    uint32_t px;
    uint8_t bytes[4] = { r, g, b, a };
    memcpy(&px, bytes, sizeof(px));
    return px;
}

static void fill_span_opaque(uint8_t *row, int x0, int x1, uint32_t px) {
    int count = x1 - x0;
    if (count <= 0) {
        return;
    }
    uint8_t *p = row + (size_t)x0 * 4u;
    uint64_t px2 = (uint64_t)px | ((uint64_t)px << 32u);
    while (count >= 2) {
        memcpy(p, &px2, sizeof(px2));
        p += 8u;
        count -= 2;
    }
    if (count > 0) {
        memcpy(p, &px, sizeof(px));
    }
}

static void blend_span_const_a(
    uint8_t *row,
    int x0,
    int x1,
    uint8_t sr,
    uint8_t sg,
    uint8_t sb,
    uint32_t a
) {
    int count = x1 - x0;
    if (count <= 0 || a == 0u) {
        return;
    }
    if (a == 255u) {
        fill_span_opaque(row, x0, x1, pack_rgba_mem(sr, sg, sb, 255u));
        return;
    }
    uint32_t inv = 255u - a;
    uint32_t sr_a = (uint32_t)sr * a;
    uint32_t sg_a = (uint32_t)sg * a;
    uint32_t sb_a = (uint32_t)sb * a;
    uint8_t *p = row + (size_t)x0 * 4u;
    for (int i = 0; i < count; ++i) {
        p[0] = (uint8_t)div255_u32(sr_a + (uint32_t)p[0] * inv);
        p[1] = (uint8_t)div255_u32(sg_a + (uint32_t)p[1] * inv);
        p[2] = (uint8_t)div255_u32(sb_a + (uint32_t)p[2] * inv);
        p[3] = 255u;
        p += 4u;
    }
}

static void blend_pixel_unchecked(
    uint8_t *p,
    uint8_t sr,
    uint8_t sg,
    uint8_t sb,
    uint32_t sa,
    uint8_t cov
) {
    uint32_t a = (cov == 255u) ? sa : div255_u32(sa * (uint32_t)cov);
    if (a == 0u) {
        return;
    }
    if (a == 255u) {
        p[0] = sr;
        p[1] = sg;
        p[2] = sb;
        p[3] = 255u;
        return;
    }
    uint32_t inv = 255u - a;
    p[0] = (uint8_t)div255_u32((uint32_t)sr * a + (uint32_t)p[0] * inv);
    p[1] = (uint8_t)div255_u32((uint32_t)sg * a + (uint32_t)p[1] * inv);
    p[2] = (uint8_t)div255_u32((uint32_t)sb * a + (uint32_t)p[2] * inv);
    p[3] = 255u;
}

static void draw_rect(
    csg_surface_t *dst,
    const csg_clip_rect_t *clip,
    float fx,
    float fy,
    float fw,
    float fh,
    uint32_t col
) {
    uint8_t sa = (uint8_t)(col & 0xFFu);
    if (fw <= 0.0f || fh <= 0.0f || sa == 0u) return;
    int x0 = (int)floorf(fx);
    int y0 = (int)floorf(fy);
    int x1 = (int)ceilf(fx + fw);
    int y1 = (int)ceilf(fy + fh);
    if (x0 < clip->x0) x0 = clip->x0;
    if (y0 < clip->y0) y0 = clip->y0;
    if (x1 > clip->x1) x1 = clip->x1;
    if (y1 > clip->y1) y1 = clip->y1;
    if (x0 >= x1 || y0 >= y1) return;

    uint8_t sr = (uint8_t)((col >> 24) & 0xFFu);
    uint8_t sg = (uint8_t)((col >> 16) & 0xFFu);
    uint8_t sb = (uint8_t)((col >> 8) & 0xFFu);
    const uint32_t stride = dst->stride_bytes;
    uint8_t *row = dst->rgba + (size_t)y0 * stride;

    if (sa == 255u) {
        uint32_t px = pack_rgba_mem(sr, sg, sb, 255u);
        for (int y = y0; y < y1; ++y) {
            fill_span_opaque(row, x0, x1, px);
            row += stride;
        }
        return;
    }
    for (int y = y0; y < y1; ++y) {
        blend_span_const_a(row, x0, x1, sr, sg, sb, sa);
        row += stride;
    }
}

static void draw_round_rect(
    csg_surface_t *dst,
    const csg_clip_rect_t *clip,
    float fx,
    float fy,
    float fw,
    float fh,
    float radius,
    uint32_t col
) {
    uint8_t sa = (uint8_t)(col & 0xFFu);
    if (fw <= 0.0f || fh <= 0.0f || sa == 0u) return;
    float r = radius < 0.0f ? 0.0f : radius;
    if (r > fw * 0.5f) r = fw * 0.5f;
    if (r > fh * 0.5f) r = fh * 0.5f;
    int x0 = (int)floorf(fx);
    int y0 = (int)floorf(fy);
    int x1 = (int)ceilf(fx + fw);
    int y1 = (int)ceilf(fy + fh);
    if (x0 < clip->x0) x0 = clip->x0;
    if (y0 < clip->y0) y0 = clip->y0;
    if (x1 > clip->x1) x1 = clip->x1;
    if (y1 > clip->y1) y1 = clip->y1;
    if (x0 >= x1 || y0 >= y1) return;

    uint8_t sr = (uint8_t)((col >> 24) & 0xFFu);
    uint8_t sg = (uint8_t)((col >> 16) & 0xFFu);
    uint8_t sb = (uint8_t)((col >> 8) & 0xFFu);
    uint32_t px = pack_rgba_mem(sr, sg, sb, 255u);
    const uint32_t stride = dst->stride_bytes;
    uint8_t *row = dst->rgba + (size_t)y0 * stride;

    float cx0 = fx + r;
    float cy0 = fy + r;
    float cx1 = fx + fw - r;
    float cy1 = fy + fh - r;

    /* Integer bounds where dx == 0.0f (px >= cx0 && px <= cx1). */
    int mid_x0 = (int)ceilf(cx0 - 0.5f);
    int mid_x1 = (int)floorf(cx1 - 0.5f) + 1;
    if (mid_x0 < x0) mid_x0 = x0;
    if (mid_x1 > x1) mid_x1 = x1;
    if (mid_x0 > mid_x1) mid_x0 = mid_x1;

    for (int y = y0; y < y1; ++y) {
        float py = (float)y + 0.5f;
        float dy = 0.0f;
        if (py < cy0) dy = cy0 - py;
        else if (py > cy1) dy = py - cy1;

        if (dy == 0.0f) {
            if (sa == 255u) {
                fill_span_opaque(row, x0, x1, px);
            } else {
                blend_span_const_a(row, x0, x1, sr, sg, sb, sa);
            }
        } else {
            float dy2 = dy * dy;
            uint8_t *p = row + (size_t)x0 * 4u;
            for (int x = x0; x < mid_x0; ++x) {
                float dx = cx0 - ((float)x + 0.5f);
                float d = sqrtf(dx * dx + dy2);
                if (d <= r - 0.5f) {
                    blend_pixel_unchecked(p, sr, sg, sb, sa, 255u);
                } else if (d < r + 0.5f) {
                    uint8_t cov = (uint8_t)((r + 0.5f - d) * 255.0f);
                    blend_pixel_unchecked(p, sr, sg, sb, sa, cov);
                }
                p += 4u;
            }
            if (mid_x0 < mid_x1) {
                if (sa == 255u) {
                    fill_span_opaque(row, mid_x0, mid_x1, px);
                } else {
                    blend_span_const_a(row, mid_x0, mid_x1, sr, sg, sb, sa);
                }
            }
            p = row + (size_t)mid_x1 * 4u;
            for (int x = mid_x1; x < x1; ++x) {
                float dx = ((float)x + 0.5f) - cx1;
                float d = sqrtf(dx * dx + dy2);
                if (d <= r - 0.5f) {
                    blend_pixel_unchecked(p, sr, sg, sb, sa, 255u);
                } else if (d < r + 0.5f) {
                    uint8_t cov = (uint8_t)((r + 0.5f - d) * 255.0f);
                    blend_pixel_unchecked(p, sr, sg, sb, sa, cov);
                }
                p += 4u;
            }
        }
        row += stride;
    }
}

static void draw_circle(
    csg_surface_t *dst,
    const csg_clip_rect_t *clip,
    float cx,
    float cy,
    float r,
    uint32_t col
) {
    uint8_t sa = (uint8_t)(col & 0xFFu);
    if (r <= 0.0f || sa == 0u) return;
    int x0 = (int)floorf(cx - r - 1.0f);
    int y0 = (int)floorf(cy - r - 1.0f);
    int x1 = (int)ceilf(cx + r + 1.0f);
    int y1 = (int)ceilf(cy + r + 1.0f);
    if (x0 < clip->x0) x0 = clip->x0;
    if (y0 < clip->y0) y0 = clip->y0;
    if (x1 > clip->x1) x1 = clip->x1;
    if (y1 > clip->y1) y1 = clip->y1;
    if (x0 >= x1 || y0 >= y1) return;

    uint8_t sr = (uint8_t)((col >> 24) & 0xFFu);
    uint8_t sg = (uint8_t)((col >> 16) & 0xFFu);
    uint8_t sb = (uint8_t)((col >> 8) & 0xFFu);
    const uint32_t stride = dst->stride_bytes;
    uint8_t *row = dst->rgba + (size_t)y0 * stride;

    for (int y = y0; y < y1; ++y) {
        float dy = ((float)y + 0.5f) - cy;
        float dy2 = dy * dy;
        uint8_t *p = row + (size_t)x0 * 4u;
        for (int x = x0; x < x1; ++x) {
            float dx = ((float)x + 0.5f) - cx;
            float d = sqrtf(dx * dx + dy2);
            if (d <= r - 0.5f) {
                blend_pixel_unchecked(p, sr, sg, sb, sa, 255u);
            } else if (d < r + 0.5f) {
                uint8_t cov = (uint8_t)((r + 0.5f - d) * 255.0f);
                blend_pixel_unchecked(p, sr, sg, sb, sa, cov);
            }
            p += 4u;
        }
        row += stride;
    }
}

static void draw_text_5x7(
    csg_surface_t *dst,
    const csg_clip_rect_t *clip,
    float fx,
    float fy,
    uint32_t col,
    const char *text
) {
    uint8_t sa = (uint8_t)(col & 0xFFu);
    if (!text || sa == 0u || clip->x0 >= clip->x1 || clip->y0 >= clip->y1) return;
    uint8_t sr = (uint8_t)((col >> 24) & 0xFFu);
    uint8_t sg = (uint8_t)((col >> 16) & 0xFFu);
    uint8_t sb = (uint8_t)((col >> 8) & 0xFFu);
    const uint32_t stride = dst->stride_bytes;
    int pen_x = (int)floorf(fx);
    int base_y = (int)floorf(fy);
    int start_x = pen_x;
    for (const unsigned char *p = (const unsigned char *)text; *p != '\0'; ++p) {
        unsigned char ch = *p;
        if (ch == '\n') {
            pen_x = start_x;
            base_y += 9;
            continue;
        }
        if (ch < 0x20u || ch > 0x7Eu) {
            ch = '?';
        }
        const uint8_t *rows = k_font5x7[ch - 0x20u];
        for (int row = 0; row < 7; ++row) {
            uint8_t bits = rows[row];
            if (bits == 0u) continue;
            int py = base_y + row;
            if (py < clip->y0 || py >= clip->y1) continue;
            uint8_t *dst_row = dst->rgba + (size_t)py * stride;
            for (int col_i = 0; col_i < 5; ++col_i) {
                if (bits & (uint8_t)(0x10u >> col_i)) {
                    int px_x = pen_x + col_i;
                    if (px_x >= clip->x0 && px_x < clip->x1) {
                        blend_pixel_unchecked(dst_row + (size_t)px_x * 4u, sr, sg, sb, sa, 255u);
                    }
                }
            }
        }
        pen_x += 6;
    }
}

void csg_paint_software(csg_surface_t *dst, const csg_render_list_t *list) {
    if (!dst || !dst->rgba || !list) {
        return;
    }
    csg_clip_rect_t clip_stack[CSG_CLIP_STACK_MAX];
    uint32_t clip_top = 0u;
    clip_stack[0].x0 = 0;
    clip_stack[0].y0 = 0;
    clip_stack[0].x1 = (int)dst->width;
    clip_stack[0].y1 = (int)dst->height;

    for (uint32_t i = 0; i < list->count; ++i) {
        const csg_render_cmd_t *c = &list->cmds[i];
        const csg_clip_rect_t *cur_clip = &clip_stack[clip_top];
        switch (c->kind) {
            case CSG_CMD_RECT:
                draw_rect(dst, cur_clip, c->x, c->y, c->w, c->h, c->color);
                break;
            case CSG_CMD_ROUND_RECT:
                draw_round_rect(dst, cur_clip, c->x, c->y, c->w, c->h, c->radius, c->color);
                break;
            case CSG_CMD_CIRCLE:
                draw_circle(dst, cur_clip, c->x, c->y, c->radius, c->color);
                break;
            case CSG_CMD_TEXT:
                draw_text_5x7(dst, cur_clip, c->x, c->y, c->color, c->text);
                break;
            case CSG_CMD_CLIP_PUSH: {
                csg_clip_rect_t next;
                next.x0 = (int)floorf(c->x);
                next.y0 = (int)floorf(c->y);
                next.x1 = (int)ceilf(c->x + (c->w > 0.0f ? c->w : 0.0f));
                next.y1 = (int)ceilf(c->y + (c->h > 0.0f ? c->h : 0.0f));
                if (clip_top + 1u < CSG_CLIP_STACK_MAX) {
                    clip_stack[clip_top + 1u] = clip_intersect(*cur_clip, next);
                    clip_top++;
                }
                break;
            }
            case CSG_CMD_CLIP_POP:
                if (clip_top > 0u) {
                    clip_top--;
                }
                break;
            default:
                break;
        }
    }
}

#ifndef CSG_WASM
bool csg_surface_write_ppm(const csg_surface_t *src, const char *path) {
    if (!src || !src->rgba || !path) {
        return false;
    }
    FILE *fp = fopen(path, "wb");
    if (!fp) {
        return false;
    }
    fprintf(fp, "P6\n%u %u\n255\n", src->width, src->height);
    for (uint32_t y = 0; y < src->height; ++y) {
        const uint8_t *row = src->rgba + (size_t)y * src->stride_bytes;
        for (uint32_t x = 0; x < src->width; ++x) {
            fwrite(row + (size_t)x * 4u, 1, 3, fp);
        }
    }
    fclose(fp);
    return true;
}
#endif

#ifdef CSG_WITH_KRUNK_GL
bool csg_gl_present_surface(const csg_surface_t *src, uint32_t gl_tex_id) {
    if (!src || !src->rgba || gl_tex_id == 0) {
        return false;
    }
    glBindTexture(GL_TEXTURE_2D, gl_tex_id);
    glTexImage2D(
        GL_TEXTURE_2D,
        0,
        GL_RGBA8,
        (GLsizei)src->width,
        (GLsizei)src->height,
        0,
        GL_RGBA,
        GL_UNSIGNED_BYTE,
        src->rgba
    );
    return true;
}
#endif
