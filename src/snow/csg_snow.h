#ifndef CSG_SNOW_H
#define CSG_SNOW_H

#include <stdbool.h>
#include <stdint.h>

/*
 * Exact C11 port of Antigravity's holiday-snow-overlay (main.js:20745-20767).
 * - Mulberry32 PRNG seeded with 5.
 * - 44 flakes (active count = round(20 + 24 * context_fraction^1.5)).
 * - Puff bursts on typing (5, 0.74), clear (22, 0.04), compaction (28, 0.15).
 * - Ridge geometry fallbacks: --snow-ridge-top = -8px, --snow-dismiss-top = -97px,
 *   canvas height = 124px, left = -16px, ridge_y = 96px.
 * - Zero heap allocations, zero idle timers.
 */

#define CSG_SNOW_MAX_FLAKES          44
#define CSG_SNOW_MAX_PUFFS           64
#define CSG_SNOW_DRIFT_BINS          128
#define CSG_SNOW_CANVAS_H            124.0f
#define CSG_SNOW_RIDGE_Y             96.0f
#define CSG_SNOW_RIDGE_TOP_FALLBACK  (-8.0f)
#define CSG_SNOW_DISMISS_TOP_FALLBACK (-97.0f)

typedef struct csg_snow_flake {
    float x;
    float y;
    float vy;
    float radius;
    float alpha;
    float sway;
    float phase;
} csg_snow_flake_t;

typedef struct csg_snow_puff {
    float x;
    float y;
    float vx;
    float vy;
    float life;
    float max_life;
    float radius;
} csg_snow_puff_t;

typedef struct csg_snow_rect {
    float x;
    float y;
    float w;
    float h;
} csg_snow_rect_t;

typedef struct csg_snow_state {
    bool enabled;
    bool paused_idle;
    bool seasonal_hat;       /* Optional toggle (default false), never hardcoded */
    bool has_agy_theme;      /* Ea = has_agy_theme ? 5 : 0 (main.js:20760) */
    csg_snow_rect_t composer_rect;
    float fall_zone_h;
    float corner_radius_px;
    float ridge_top_px;      /* Computed -Ea - 3, fallback -8px */
    float dismiss_top_px;    /* Computed -(Ea + 96) + 4, fallback -97px */
    float context_fraction;  /* 0..1 */
    float time_sec;
    uint32_t rng_state;
    uint32_t flake_count;
    uint32_t active_flakes;
    uint32_t puff_count;
    uint64_t step_count;
    csg_snow_flake_t flakes[CSG_SNOW_MAX_FLAKES];
    csg_snow_puff_t puffs[CSG_SNOW_MAX_PUFFS];
    float drift_height[CSG_SNOW_DRIFT_BINS];
    float drift_target[CSG_SNOW_DRIFT_BINS];
    float corner_profile[CSG_SNOW_DRIFT_BINS];
} csg_snow_state_t;

void csg_snow_init(csg_snow_state_t *s, csg_snow_rect_t composer_rect, float fall_zone_h, uint32_t seed);
void csg_snow_resize(csg_snow_state_t *s, csg_snow_rect_t composer_rect, float fall_zone_h);
void csg_snow_set_context_fraction(csg_snow_state_t *s, float frac, bool compacted, bool snap);
void csg_snow_puff(csg_snow_state_t *s, uint32_t count, float retain_factor, bool force_all);
void csg_snow_clear_puffs(csg_snow_state_t *s);
bool csg_snow_has_active_puffs(const csg_snow_state_t *s);
bool csg_snow_step(csg_snow_state_t *s, float dt_sec);
void csg_snow_set_idle(csg_snow_state_t *s, bool paused_idle);
void csg_snow_set_enabled(csg_snow_state_t *s, bool enabled);

uint32_t csg_snow_pack_vertices(const csg_snow_state_t *s, float *out_xyra, uint32_t max_flakes);
uint32_t csg_snow_pack_puffs(const csg_snow_state_t *s, float *out_xyra, uint32_t max_puffs);

#endif /* CSG_SNOW_H */
