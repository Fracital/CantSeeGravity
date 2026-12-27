#include "csg_snow.h"

#include <math.h>
#include <string.h>

static float clamp01(float v) {
    if (v < 0.0f) return 0.0f;
    if (v > 1.0f) return 1.0f;
    return v;
}

/* Mulberry32 PRNG matching main.js:20746 (hde). */
static float rand_mulberry32(uint32_t *state) {
    uint32_t a = *state + 1831565813u;
    *state = a;
    uint32_t b = (a ^ (a >> 15)) * (1u | a);
    b ^= b + ((b ^ (b >> 7)) * (61u | b));
    return (float)(b ^ (b >> 14)) / 4294967296.0f;
}

static float snow_edge_margin(float corner_radius_px) {
    float margin = roundf(corner_radius_px * 0.62f);
    if (margin < 8.0f) margin = 8.0f;
    if (margin > 16.0f) margin = 16.0f;
    return margin;
}

static void recompute_drift_targets(csg_snow_state_t *s) {
    float h = clamp01(s->context_fraction);
    float base_h = 3.2f + 8.8f * powf(h, 1.8f);
    float margin = snow_edge_margin(s->corner_radius_px);
    float w = s->composer_rect.w > 1.0f ? s->composer_rect.w : 768.0f;

    for (int i = 0; i < CSG_SNOW_DRIFT_BINS; ++i) {
        float px = ((float)i / (float)(CSG_SNOW_DRIFT_BINS - 1)) * (w - 1.0f);
        float edge = px < (w - 1.0f - px) ? px : (w - 1.0f - px);
        float taper = clamp01((edge - margin) / 22.0f);
        float wave = 0.72f +
                     0.16f * sinf(px * 0.045f + 1.0f) +
                     0.08f * sinf(px * 0.13f + 4.0f) +
                     0.04f * sinf(px * 0.31f);
        float val = base_h * wave;
        if (val < 0.3f) val = 0.3f;
        s->drift_target[i] = val * taper;

        /* Corner arc profile p[x] matching main.js:20749. */
        float k = s->corner_radius_px;
        if (edge >= k) {
            s->corner_profile[i] = 0.0f;
        } else {
            float d = k - edge;
            float sq = k * k - d * d;
            s->corner_profile[i] = k - sqrtf(sq > 0.0f ? sq : 0.0f);
        }
    }
}

static void respawn_flake(csg_snow_state_t *s, csg_snow_flake_t *f, bool from_top) {
    float w = s->composer_rect.w > 1.0f ? s->composer_rect.w : 768.0f;
    float canvas_w = w + 32.0f;
    float top_y = s->composer_rect.y - s->fall_zone_h;
    f->x = (s->composer_rect.x - 16.0f) + rand_mulberry32(&s->rng_state) * canvas_w;
    f->y = from_top ? (top_y - 4.0f) : (top_y + rand_mulberry32(&s->rng_state) * s->fall_zone_h);
    f->vy = 13.0f + rand_mulberry32(&s->rng_state) * 16.0f;
    f->radius = 0.6f + rand_mulberry32(&s->rng_state);
    f->alpha = 0.35f + rand_mulberry32(&s->rng_state) * 0.5f;
    f->sway = 0.6f + rand_mulberry32(&s->rng_state) * 1.2f;
    f->phase = rand_mulberry32(&s->rng_state) * 6.28f;
}

static void update_ridge_offsets(csg_snow_state_t *s) {
    float ea = s->has_agy_theme ? 5.0f : 0.0f;
    /* Matches main.js:20761 & 20767: --snow-ridge-top (-8px fallback), --snow-dismiss-top (-97px fallback). */
    s->ridge_top_px = s->has_agy_theme ? (-ea - 3.0f) : CSG_SNOW_RIDGE_TOP_FALLBACK;
    s->dismiss_top_px = s->has_agy_theme ? (-(ea + 96.0f) + 4.0f) : CSG_SNOW_DISMISS_TOP_FALLBACK;
}

void csg_snow_init(csg_snow_state_t *s, csg_snow_rect_t composer_rect, float fall_zone_h, uint32_t seed) {
    if (!s) {
        return;
    }
    memset(s, 0, sizeof(*s));
    s->enabled = true;
    s->paused_idle = false;
    s->seasonal_hat = false;
    s->has_agy_theme = true;
    s->composer_rect = composer_rect;
    s->fall_zone_h = fall_zone_h > 16.0f ? fall_zone_h : CSG_SNOW_RIDGE_Y;
    s->corner_radius_px = 26.0f; /* 21px composer radius + 5px agy theme inset */
    s->context_fraction = 0.0f;
    s->rng_state = seed ? seed : 5u;
    s->flake_count = CSG_SNOW_MAX_FLAKES;
    s->active_flakes = (uint32_t)lroundf(20.0f + 24.0f * powf(clamp01(s->context_fraction), 1.5f));
    if (s->active_flakes > CSG_SNOW_MAX_FLAKES) {
        s->active_flakes = CSG_SNOW_MAX_FLAKES;
    }
    update_ridge_offsets(s);
    recompute_drift_targets(s);
    for (int i = 0; i < CSG_SNOW_DRIFT_BINS; ++i) {
        s->drift_height[i] = s->drift_target[i];
    }
    for (uint32_t i = 0; i < s->flake_count; ++i) {
        respawn_flake(s, &s->flakes[i], false);
    }
}

void csg_snow_resize(csg_snow_state_t *s, csg_snow_rect_t composer_rect, float fall_zone_h) {
    if (!s) {
        return;
    }
    s->composer_rect = composer_rect;
    s->fall_zone_h = fall_zone_h > 16.0f ? fall_zone_h : CSG_SNOW_RIDGE_Y;
    update_ridge_offsets(s);
    recompute_drift_targets(s);
}

void csg_snow_set_context_fraction(csg_snow_state_t *s, float frac, bool compacted, bool snap) {
    if (!s) {
        return;
    }
    float next = clamp01(frac);
    bool trigger_puff = compacted || (s->context_fraction - next >= 0.15f);
    s->context_fraction = next;
    s->active_flakes = (uint32_t)lroundf(20.0f + 24.0f * powf(next, 1.5f));
    if (s->active_flakes > CSG_SNOW_MAX_FLAKES) {
        s->active_flakes = CSG_SNOW_MAX_FLAKES;
    }
    recompute_drift_targets(s);
    if (snap) {
        for (int i = 0; i < CSG_SNOW_DRIFT_BINS; ++i) {
            s->drift_height[i] = s->drift_target[i];
        }
    } else if (trigger_puff) {
        csg_snow_puff(s, 28u, 0.15f, true);
    }
}

void csg_snow_puff(csg_snow_state_t *s, uint32_t count, float retain_factor, bool force_all) {
    if (!s) {
        return;
    }
    for (int i = 0; i < CSG_SNOW_DRIFT_BINS; ++i) {
        if (force_all) {
            s->drift_height[i] *= retain_factor;
        } else if (s->drift_height[i] > s->drift_target[i]) {
            s->drift_height[i] = s->drift_target[i] +
                                 (s->drift_height[i] - s->drift_target[i]) * retain_factor;
        }
    }
    float w = s->composer_rect.w > 24.0f ? s->composer_rect.w : 768.0f;
    for (uint32_t i = 0; i < count; ++i) {
        if (s->puff_count >= CSG_SNOW_MAX_PUFFS) {
            break;
        }
        float offset = 12.0f + rand_mulberry32(&s->rng_state) * (w - 24.0f);
        int bin = (int)((offset / w) * (float)(CSG_SNOW_DRIFT_BINS - 1));
        if (bin < 0) bin = 0;
        if (bin >= CSG_SNOW_DRIFT_BINS) bin = CSG_SNOW_DRIFT_BINS - 1;
        csg_snow_puff_t *p = &s->puffs[s->puff_count++];
        p->x = s->composer_rect.x + offset;
        p->y = s->composer_rect.y + s->corner_profile[bin] - s->drift_height[bin] - 1.0f;
        p->vx = (rand_mulberry32(&s->rng_state) - 0.5f) * 46.0f;
        p->vy = -(8.0f + rand_mulberry32(&s->rng_state) * 30.0f);
        p->life = 0.0f;
        p->max_life = 0.7f + rand_mulberry32(&s->rng_state) * 0.6f;
        p->radius = 0.7f + rand_mulberry32(&s->rng_state) * 0.9f;
    }
}

void csg_snow_clear_puffs(csg_snow_state_t *s) {
    if (s) {
        s->puff_count = 0;
    }
}

bool csg_snow_has_active_puffs(const csg_snow_state_t *s) {
    return s && s->puff_count > 0;
}

bool csg_snow_step(csg_snow_state_t *s, float dt_sec) {
    if (!s || !s->enabled || s->paused_idle || dt_sec <= 0.0f) {
        return false;
    }
    if (dt_sec > 0.1f) {
        dt_sec = 0.1f;
    }
    s->time_sec += dt_sec;

    float w = s->composer_rect.w > 1.0f ? s->composer_rect.w : 768.0f;
    float ridge_y = s->composer_rect.y;
    float bottom_y = ridge_y + (CSG_SNOW_CANVAS_H - CSG_SNOW_RIDGE_Y) + 4.0f;
    float relax = dt_sec * 4.0f;
    if (relax > 1.0f) relax = 1.0f;

    /* Relax drift height toward [target, target + 2.4 * taper] matching main.js:20750. */
    float margin = snow_edge_margin(s->corner_radius_px);
    for (int i = 0; i < CSG_SNOW_DRIFT_BINS; ++i) {
        float px = ((float)i / (float)(CSG_SNOW_DRIFT_BINS - 1)) * (w - 1.0f);
        float edge = px < (w - 1.0f - px) ? px : (w - 1.0f - px);
        if (edge < margin) {
            s->drift_height[i] = 0.0f;
            continue;
        }
        float taper = clamp01((edge - margin) / 22.0f);
        float target = s->drift_target[i];
        float cap = target + 2.4f * taper;
        if (s->drift_height[i] < target - 0.02f) {
            s->drift_height[i] += (target - s->drift_height[i]) * relax;
        } else if (s->drift_height[i] > cap + 0.02f) {
            s->drift_height[i] += (cap - s->drift_height[i]) * relax;
        }
    }

    /* Step active flakes + Gaussian landing deposit matching main.js:20750-20751. */
    for (uint32_t i = 0; i < s->active_flakes; ++i) {
        csg_snow_flake_t *f = &s->flakes[i];
        float prev_y = f->y;
        f->y += f->vy * dt_sec;
        f->x += sinf(s->time_sec * f->sway + f->phase) * 7.0f * dt_sec;

        float rel_x = f->x - s->composer_rect.x;
        if (rel_x > 8.0f && rel_x < w - 8.0f) {
            int bin = (int)((rel_x / w) * (float)(CSG_SNOW_DRIFT_BINS - 1));
            if (bin >= 0 && bin < CSG_SNOW_DRIFT_BINS) {
                float surface_y = ridge_y + s->corner_profile[bin] - s->drift_height[bin];
                if (prev_y < surface_y && f->y >= surface_y) {
                    for (int off = -2; off <= 2; ++off) {
                        int b = bin + off;
                        if (b >= 0 && b < CSG_SNOW_DRIFT_BINS) {
                            float bpx = ((float)b / (float)(CSG_SNOW_DRIFT_BINS - 1)) * (w - 1.0f);
                            float bedge = bpx < (w - 1.0f - bpx) ? bpx : (w - 1.0f - bpx);
                            float btaper = clamp01((bedge - margin) / 22.0f);
                            float cap = s->drift_target[b] + 2.4f * btaper;
                            float inc = s->drift_height[b] + 0.3f * f->radius * expf(-(float)(off * off) / 2.0f);
                            if (inc > cap) inc = cap;
                            if (inc > s->drift_height[b]) s->drift_height[b] = inc;
                        }
                    }
                    respawn_flake(s, f, true);
                    continue;
                }
            }
        }
        if (f->y > bottom_y) {
            respawn_flake(s, f, true);
        }
    }

    /* Step puff particles with gravity 70 px/s^2 matching main.js:20751. */
    uint32_t write_idx = 0;
    for (uint32_t i = 0; i < s->puff_count; ++i) {
        csg_snow_puff_t p = s->puffs[i];
        p.life += dt_sec;
        if (p.life <= p.max_life) {
            p.vy += 70.0f * dt_sec;
            p.x += p.vx * dt_sec;
            p.y += p.vy * dt_sec;
            s->puffs[write_idx++] = p;
        }
    }
    s->puff_count = write_idx;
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
    uint32_t n = s->active_flakes < max_flakes ? s->active_flakes : max_flakes;
    for (uint32_t i = 0; i < n; ++i) {
        out_xyra[i * 4u + 0u] = s->flakes[i].x;
        out_xyra[i * 4u + 1u] = s->flakes[i].y;
        out_xyra[i * 4u + 2u] = s->flakes[i].radius;
        out_xyra[i * 4u + 3u] = s->flakes[i].alpha;
    }
    return n;
}

uint32_t csg_snow_pack_puffs(const csg_snow_state_t *s, float *out_xyra, uint32_t max_puffs) {
    if (!s || !out_xyra || !s->enabled) {
        return 0;
    }
    uint32_t n = s->puff_count < max_puffs ? s->puff_count : max_puffs;
    for (uint32_t i = 0; i < n; ++i) {
        float life_frac = clamp01(1.0f - s->puffs[i].life / s->puffs[i].max_life);
        out_xyra[i * 4u + 0u] = s->puffs[i].x;
        out_xyra[i * 4u + 1u] = s->puffs[i].y;
        out_xyra[i * 4u + 2u] = s->puffs[i].radius;
        out_xyra[i * 4u + 3u] = clamp01(0.85f * life_frac);
    }
    return n;
}
