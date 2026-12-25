#ifndef CSG_SNOW_H
#define CSG_SNOW_H

#include <stdbool.h>
#include <stdint.h>

/*
 * C-driven snow particle layer over the chat composer bar.
 * Zero heap allocations; fixed particle pool and drift heightmap.
 * Designed for direct native GL/SDL/GLFW rendering or wasm32 Canvas2D/WebGL upload.
 */

#define CSG_SNOW_MAX_FLAKES 96
#define CSG_SNOW_DRIFT_BINS 64

typedef struct csg_snow_flake {
    float x;
    float y;
    float vx;
    float vy;
    float radius;
    float alpha;
    float phase;
} csg_snow_flake_t;

typedef struct csg_snow_rect {
    float x;
    float y;
    float w;
    float h;
} csg_snow_rect_t;

typedef struct csg_snow_state {
    bool enabled;
    bool paused_idle;
    bool seasonal_hat; /* Optional toggle (default false), never hardcoded */
    csg_snow_rect_t composer_rect;
    float fall_zone_h;
    uint32_t rng_state;
    uint32_t flake_count;
    uint64_t step_count;
    csg_snow_flake_t flakes[CSG_SNOW_MAX_FLAKES];
    float drift_height[CSG_SNOW_DRIFT_BINS];
} csg_snow_state_t;

void csg_snow_init(csg_snow_state_t *s, csg_snow_rect_t composer_rect, float fall_zone_h, uint32_t seed);
void csg_snow_resize(csg_snow_state_t *s, csg_snow_rect_t composer_rect, float fall_zone_h);
bool csg_snow_step(csg_snow_state_t *s, float dt_sec);
void csg_snow_set_idle(csg_snow_state_t *s, bool paused_idle);
void csg_snow_set_enabled(csg_snow_state_t *s, bool enabled);

/*
 * Pack visible flakes into interleaved [x, y, radius, alpha] floats for
 * zero-copy WASM typed-array or native vertex-buffer upload.
 * Returns number of flakes written.
 */
uint32_t csg_snow_pack_vertices(const csg_snow_state_t *s, float *out_xyra, uint32_t max_flakes);

#endif /* CSG_SNOW_H */
