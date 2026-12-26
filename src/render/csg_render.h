#ifndef CSG_RENDER_H
#define CSG_RENDER_H

#include <stdbool.h>
#include <stdint.h>

/*
 * Zero-allocation 2D render command buffer with dirty-rect tracking.
 * When nothing is dirty (idle state), csg_render_has_work() is false and
 * zero draw calls or allocations occur.
 */

#define CSG_RENDER_MAX_CMDS 512

typedef enum csg_cmd_kind {
    CSG_CMD_NONE = 0,
    CSG_CMD_RECT = 1,
    CSG_CMD_ROUND_RECT = 2,
    CSG_CMD_CIRCLE = 3,
    CSG_CMD_TEXT = 4,
    CSG_CMD_CLIP_PUSH = 5,
    CSG_CMD_CLIP_POP = 6,
} csg_cmd_kind_t;

typedef struct csg_render_cmd {
    uint8_t kind;
    uint8_t _pad[3];
    float x;
    float y;
    float w;
    float h;
    float radius;
    uint32_t color;
    const char *text;
} csg_render_cmd_t;

typedef struct csg_render_list {
    uint32_t count;
    uint32_t dropped;
    bool dirty;
    float dirty_x;
    float dirty_y;
    float dirty_w;
    float dirty_h;
    csg_render_cmd_t cmds[CSG_RENDER_MAX_CMDS];
} csg_render_list_t;

void csg_render_init(csg_render_list_t *r);
void csg_render_begin_frame(csg_render_list_t *r);
void csg_render_mark_dirty(csg_render_list_t *r, float x, float y, float w, float h);
void csg_render_clear_dirty(csg_render_list_t *r);
bool csg_render_has_work(const csg_render_list_t *r);

bool csg_render_rect(csg_render_list_t *r, float x, float y, float w, float h, uint32_t color);
bool csg_render_round_rect(
    csg_render_list_t *r,
    float x,
    float y,
    float w,
    float h,
    float radius,
    uint32_t color
);
bool csg_render_circle(csg_render_list_t *r, float cx, float cy, float radius, uint32_t color);
bool csg_render_text(csg_render_list_t *r, float x, float y, uint32_t color, const char *text);
bool csg_render_clip_push(csg_render_list_t *r, float x, float y, float w, float h);
bool csg_render_clip_pop(csg_render_list_t *r);

#endif /* CSG_RENDER_H */
