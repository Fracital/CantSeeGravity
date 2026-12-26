#include "csg_render.h"

#include <string.h>

void csg_render_init(csg_render_list_t *r) {
    if (!r) {
        return;
    }
    memset(r, 0, sizeof(*r));
}

void csg_render_begin_frame(csg_render_list_t *r) {
    if (!r) {
        return;
    }
    r->count = 0;
    r->dropped = 0;
}

void csg_render_mark_dirty(csg_render_list_t *r, float x, float y, float w, float h) {
    if (!r) {
        return;
    }
    if (!r->dirty) {
        r->dirty = true;
        r->dirty_x = x;
        r->dirty_y = y;
        r->dirty_w = w;
        r->dirty_h = h;
        return;
    }
    float x0 = r->dirty_x < x ? r->dirty_x : x;
    float y0 = r->dirty_y < y ? r->dirty_y : y;
    float r1 = r->dirty_x + r->dirty_w;
    float r2 = x + w;
    float b1 = r->dirty_y + r->dirty_h;
    float b2 = y + h;
    float x1 = r1 > r2 ? r1 : r2;
    float y1 = b1 > b2 ? b1 : b2;
    r->dirty_x = x0;
    r->dirty_y = y0;
    r->dirty_w = x1 - x0;
    r->dirty_h = y1 - y0;
}

void csg_render_clear_dirty(csg_render_list_t *r) {
    if (!r) {
        return;
    }
    r->dirty = false;
    r->dirty_x = 0.0f;
    r->dirty_y = 0.0f;
    r->dirty_w = 0.0f;
    r->dirty_h = 0.0f;
}

bool csg_render_has_work(const csg_render_list_t *r) {
    return r && r->dirty;
}

static bool push_cmd(csg_render_list_t *r, const csg_render_cmd_t *cmd) {
    if (!r) {
        return false;
    }
    if (r->count >= CSG_RENDER_MAX_CMDS) {
        r->dropped++;
        return false;
    }
    r->cmds[r->count++] = *cmd;
    return true;
}

bool csg_render_rect(csg_render_list_t *r, float x, float y, float w, float h, uint32_t color) {
    csg_render_cmd_t c = {0};
    c.kind = CSG_CMD_RECT;
    c.x = x;
    c.y = y;
    c.w = w;
    c.h = h;
    c.color = color;
    return push_cmd(r, &c);
}

bool csg_render_round_rect(
    csg_render_list_t *r,
    float x,
    float y,
    float w,
    float h,
    float radius,
    uint32_t color
) {
    csg_render_cmd_t c = {0};
    c.kind = CSG_CMD_ROUND_RECT;
    c.x = x;
    c.y = y;
    c.w = w;
    c.h = h;
    c.radius = radius;
    c.color = color;
    return push_cmd(r, &c);
}

bool csg_render_circle(csg_render_list_t *r, float cx, float cy, float radius, uint32_t color) {
    csg_render_cmd_t c = {0};
    c.kind = CSG_CMD_CIRCLE;
    c.x = cx;
    c.y = cy;
    c.radius = radius;
    c.color = color;
    return push_cmd(r, &c);
}

bool csg_render_text(csg_render_list_t *r, float x, float y, uint32_t color, const char *text) {
    csg_render_cmd_t c = {0};
    c.kind = CSG_CMD_TEXT;
    c.x = x;
    c.y = y;
    c.color = color;
    c.text = text;
    return push_cmd(r, &c);
}

bool csg_render_clip_push(csg_render_list_t *r, float x, float y, float w, float h) {
    csg_render_cmd_t c = {0};
    c.kind = CSG_CMD_CLIP_PUSH;
    c.x = x;
    c.y = y;
    c.w = w;
    c.h = h;
    return push_cmd(r, &c);
}

bool csg_render_clip_pop(csg_render_list_t *r) {
    csg_render_cmd_t c = {0};
    c.kind = CSG_CMD_CLIP_POP;
    return push_cmd(r, &c);
}
