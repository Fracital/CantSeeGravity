#include "csg_painter.h"

#include <math.h>
#include <stddef.h>

#ifndef CSG_WASM
#include <stdio.h>
#endif

#ifdef CSG_WITH_KRUNK_GL
#include <glad/glad.h>
#endif

static void blend_pixel(csg_surface_t *dst, int x, int y, uint32_t rgba, uint8_t cov) {
    if (x < 0 || y < 0 || (uint32_t)x >= dst->width || (uint32_t)y >= dst->height || cov == 0) {
        return;
    }
    uint8_t sr = (uint8_t)((rgba >> 24) & 0xFFu);
    uint8_t sg = (uint8_t)((rgba >> 16) & 0xFFu);
    uint8_t sb = (uint8_t)((rgba >> 8) & 0xFFu);
    uint8_t sa = (uint8_t)(rgba & 0xFFu);
    uint32_t a = ((uint32_t)sa * (uint32_t)cov) / 255u;
    if (a == 0) {
        return;
    }
    uint8_t *p = dst->rgba + (size_t)y * dst->stride_bytes + (size_t)x * 4u;
    if (a == 255u) {
        p[0] = sr;
        p[1] = sg;
        p[2] = sb;
        p[3] = 255u;
        return;
    }
    uint32_t inv = 255u - a;
    p[0] = (uint8_t)((sr * a + p[0] * inv) / 255u);
    p[1] = (uint8_t)((sg * a + p[1] * inv) / 255u);
    p[2] = (uint8_t)((sb * a + p[2] * inv) / 255u);
    p[3] = 255u;
}

static void draw_rect(csg_surface_t *dst, float fx, float fy, float fw, float fh, uint32_t col) {
    int x0 = (int)floorf(fx);
    int y0 = (int)floorf(fy);
    int x1 = (int)ceilf(fx + fw);
    int y1 = (int)ceilf(fy + fh);
    if (x0 < 0) x0 = 0;
    if (y0 < 0) y0 = 0;
    if (x1 > (int)dst->width) x1 = (int)dst->width;
    if (y1 > (int)dst->height) y1 = (int)dst->height;
    for (int y = y0; y < y1; ++y) {
        for (int x = x0; x < x1; ++x) {
            blend_pixel(dst, x, y, col, 255u);
        }
    }
}

static void draw_round_rect(
    csg_surface_t *dst,
    float fx,
    float fy,
    float fw,
    float fh,
    float radius,
    uint32_t col
) {
    float r = radius;
    if (r > fw * 0.5f) r = fw * 0.5f;
    if (r > fh * 0.5f) r = fh * 0.5f;
    int x0 = (int)floorf(fx);
    int y0 = (int)floorf(fy);
    int x1 = (int)ceilf(fx + fw);
    int y1 = (int)ceilf(fy + fh);
    if (x0 < 0) x0 = 0;
    if (y0 < 0) y0 = 0;
    if (x1 > (int)dst->width) x1 = (int)dst->width;
    if (y1 > (int)dst->height) y1 = (int)dst->height;

    float cx0 = fx + r;
    float cy0 = fy + r;
    float cx1 = fx + fw - r;
    float cy1 = fy + fh - r;

    for (int y = y0; y < y1; ++y) {
        float py = (float)y + 0.5f;
        for (int x = x0; x < x1; ++x) {
            float px = (float)x + 0.5f;
            float dx = 0.0f;
            float dy = 0.0f;
            if (px < cx0) dx = cx0 - px;
            else if (px > cx1) dx = px - cx1;
            if (py < cy0) dy = cy0 - py;
            else if (py > cy1) dy = py - cy1;
            if (dx == 0.0f || dy == 0.0f) {
                blend_pixel(dst, x, y, col, 255u);
            } else {
                float d = sqrtf(dx * dx + dy * dy);
                if (d <= r - 0.5f) {
                    blend_pixel(dst, x, y, col, 255u);
                } else if (d < r + 0.5f) {
                    uint8_t cov = (uint8_t)((r + 0.5f - d) * 255.0f);
                    blend_pixel(dst, x, y, col, cov);
                }
            }
        }
    }
}

static void draw_circle(csg_surface_t *dst, float cx, float cy, float r, uint32_t col) {
    int x0 = (int)floorf(cx - r - 1.0f);
    int y0 = (int)floorf(cy - r - 1.0f);
    int x1 = (int)ceilf(cx + r + 1.0f);
    int y1 = (int)ceilf(cy + r + 1.0f);
    if (x0 < 0) x0 = 0;
    if (y0 < 0) y0 = 0;
    if (x1 > (int)dst->width) x1 = (int)dst->width;
    if (y1 > (int)dst->height) y1 = (int)dst->height;
    for (int y = y0; y < y1; ++y) {
        float dy = ((float)y + 0.5f) - cy;
        for (int x = x0; x < x1; ++x) {
            float dx = ((float)x + 0.5f) - cx;
            float d = sqrtf(dx * dx + dy * dy);
            if (d <= r - 0.5f) {
                blend_pixel(dst, x, y, col, 255u);
            } else if (d < r + 0.5f) {
                uint8_t cov = (uint8_t)((r + 0.5f - d) * 255.0f);
                blend_pixel(dst, x, y, col, cov);
            }
        }
    }
}

void csg_paint_software(csg_surface_t *dst, const csg_render_list_t *list) {
    if (!dst || !dst->rgba || !list) {
        return;
    }
    for (uint32_t i = 0; i < list->count; ++i) {
        const csg_render_cmd_t *c = &list->cmds[i];
        switch (c->kind) {
            case CSG_CMD_RECT:
                draw_rect(dst, c->x, c->y, c->w, c->h, c->color);
                break;
            case CSG_CMD_ROUND_RECT:
                draw_round_rect(dst, c->x, c->y, c->w, c->h, c->radius, c->color);
                break;
            case CSG_CMD_CIRCLE:
                draw_circle(dst, c->x, c->y, c->radius, c->color);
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
