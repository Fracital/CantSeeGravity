#include "csg_snow.h"

#include <math.h>
#include <string.h>

static uint32_t xorshift32(uint32_t *state) {
    uint32_t x = *state;
    if (x == 0) {
        x = 0x9E3779B9u;
    }
    x ^= x << 13;
    x ^= x >> 17;
    x ^= x << 5;
    *state = x;
    return x;
}

static float rand_unit(uint32_t *state) {
    return (float)(xorshift32(state) & 0x00FFFFFFu) / 16777216.0f;
}

static void respawn_flake(csg_snow_state_t *s, csg_snow_flake_t *f, bool initial) {
    float w = s->composer_rect.w > 1.0f ? s->composer_rect.w : 640.0f;
    float top_y = s->composer_rect.y - s->fall_zone_h;
    f->x = s->composer_rect.x + rand_unit(&s->rng_state) * w;
    f->y = initial ? (top_y + rand_unit(&s->rng_state) * s->fall_zone_h)
                   : (top_y - rand_unit(&s->rng_state) * 18.0f);
    f->vx = (rand_unit(&s->rng_state) - 0.5f) * 14.0f;
    f->vy = 18.0f + rand_unit(&s->rng_state) * 28.0f;
    f->radius = 1.1f + rand_unit(&s->rng_state) * 2.2f;
    f->alpha = 0.35f + rand_unit(&s->rng_state) * 0.55f;
    f->phase = rand_unit(&s->rng_state) * 6.2831853f;
}

void csg_snow_init(csg_snow_state_t *s, csg_snow_rect_t composer_rect, float fall_zone_h, uint32_t seed) {
    if (!s) {
        return;
    }
    memset(s, 0, sizeof(*s));
    s->enabled = true;
    s->paused_idle = false;
    s->composer_rect = composer_rect;
    s->fall_zone_h = fall_zone_h > 16.0f ? fall_zone_h : 120.0f;
    s->rng_state = seed ? seed : 0xD0C41E5u;
    s->flake_count = CSG_SNOW_MAX_FLAKES;
    for (uint32_t i = 0; i < s->flake_count; ++i) {
        respawn_flake(s, &s->flakes[i], true);
    }
}

void csg_snow_resize(csg_snow_state_t *s, csg_snow_rect_t composer_rect, float fall_zone_h) {
    if (!s) {
        return;
    }
    s->composer_rect = composer_rect;
    s->fall_zone_h = fall_zone_h > 16.0f ? fall_zone_h : 120.0f;
}

bool csg_snow_step(csg_snow_state_t *s, float dt_sec) {
    if (!s || !s->enabled || s->paused_idle) {
        return false;
    }
    if (dt_sec <= 0.0f) {
        return false;
    }
    if (dt_sec > 0.1f) {
        dt_sec = 0.1f;
    }

    float min_x = s->composer_rect.x;
    float max_x = s->composer_rect.x + (s->composer_rect.w > 1.0f ? s->composer_rect.w : 640.0f);
    float settle_y = s->composer_rect.y + 2.0f;
    float span_x = max_x - min_x;

    for (uint32_t i = 0; i < s->flake_count; ++i) {
        csg_snow_flake_t *f = &s->flakes[i];
        f->phase += dt_sec * 1.9f;
        f->x += (f->vx + sinf(f->phase) * 9.0f) * dt_sec;
        f->y += f->vy * dt_sec;

        if (f->x < min_x) {
            f->x = max_x;
        } else if (f->x > max_x) {
            f->x = min_x;
        }

        if (f->y >= settle_y) {
            float u = (f->x - min_x) / span_x;
            int bin = (int)(u * (float)CSG_SNOW_DRIFT_BINS);
            if (bin < 0) bin = 0;
            if (bin >= CSG_SNOW_DRIFT_BINS) bin = CSG_SNOW_DRIFT_BINS - 1;
            if (s->drift_height[bin] < 7.5f) {
                s->drift_height[bin] += 0.18f;
            }
            respawn_flake(s, f, false);
        }
    }

    /* Gentle melt/smoothing keeps the snowdrift organic along the composer rim. */
    for (int i = 0; i < CSG_SNOW_DRIFT_BINS; ++i) {
        if (s->drift_height[i] > 0.0f) {
            s->drift_height[i] -= 0.03f * dt_sec;
            if (s->drift_height[i] < 0.0f) {
                s->drift_height[i] = 0.0f;
            }
        }
    }

    s->step_count++;
    return true;
}

void csg_snow_set_idle(csg_snow_state_t *s, bool paused_idle) {
    if (s) {
        s->paused_idle = paused_idle;
    }
}

void csg_snow_set_enabled(csg_snow_state_t *s, bool enabled) {
    if (s) {
        s->enabled = enabled;
    }
}

uint32_t csg_snow_pack_vertices(const csg_snow_state_t *s, float *out_xyra, uint32_t max_flakes) {
    if (!s || !out_xyra || !s->enabled) {
        return 0;
    }
    uint32_t n = s->flake_count < max_flakes ? s->flake_count : max_flakes;
    for (uint32_t i = 0; i < n; ++i) {
        out_xyra[i * 4u + 0u] = s->flakes[i].x;
        out_xyra[i * 4u + 1u] = s->flakes[i].y;
        out_xyra[i * 4u + 2u] = s->flakes[i].radius;
        out_xyra[i * 4u + 3u] = s->flakes[i].alpha;
    }
    return n;
}
