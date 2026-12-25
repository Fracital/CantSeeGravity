#ifndef CSG_PAINTER_H
#define CSG_PAINTER_H

#include "csg_render.h"

#include <stdbool.h>
#include <stdint.h>

/*
 * Zero-allocation RGBA8 software + KrunkNative GLAD/GLFW painter for csg_render_list_t.
 * - Software path rasterizes into caller-owned RGBA8 buffer (works headless in CI,
 *   WASM Canvas2D ImageData, and native verification screenshots).
 * - Optional KrunkNative GLAD/GLFW upload path compiles when CSG_WITH_KRUNK_GL=1.
 */

typedef struct csg_surface {
    uint8_t *rgba;
    uint32_t width;
    uint32_t height;
    uint32_t stride_bytes;
} csg_surface_t;

void csg_paint_software(csg_surface_t *dst, const csg_render_list_t *list);

#ifndef CSG_WASM
bool csg_surface_write_ppm(const csg_surface_t *src, const char *path);
#endif

#ifdef CSG_WITH_KRUNK_GL
bool csg_gl_present_surface(const csg_surface_t *src, uint32_t gl_tex_id);
#endif

#endif /* CSG_PAINTER_H */
