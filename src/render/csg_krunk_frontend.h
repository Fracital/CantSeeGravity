#ifndef CSG_KRUNK_FRONTEND_H
#define CSG_KRUNK_FRONTEND_H

#include "../ide/csg_ide.h"
#include "csg_painter.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

/*
 * KrunkNative native frontend binding (GLFW + GLAD + Lexbor).
 * - Opens a native GLFW OpenGL 3.3 Core window (or headless context),
 *   uploads csg_surface_t to a GL texture, and draws a fullscreen quad.
 * - Uses KrunkNative's vendored Lexbor amalgamation to parse HTML fragments
 *   into our C DOM layer when CSG_WITH_LEXBOR=1.
 * - Zero per-frame heap allocation in csg_krunk_frontend_present().
 */

typedef struct csg_krunk_frontend {
    void *glfw_window;
    uint32_t gl_tex;
    uint32_t gl_vao;
    uint32_t gl_prog;
    uint32_t width;
    uint32_t height;
    bool initialized;
} csg_krunk_frontend_t;

bool csg_krunk_frontend_init(
    csg_krunk_frontend_t *fe,
    uint32_t width,
    uint32_t height,
    const char *title,
    bool hidden_window
);
void csg_krunk_frontend_destroy(csg_krunk_frontend_t *fe);
bool csg_krunk_frontend_poll_and_present(
    csg_krunk_frontend_t *fe,
    csg_ide_t *ide,
    csg_surface_t *surface,
    float dt_sec
);

/* Parse an HTML snippet via KrunkNative's vendored Lexbor parser and count elements. */
size_t csg_krunk_lexbor_count_elements(const char *html, size_t len);

#endif /* CSG_KRUNK_FRONTEND_H */
