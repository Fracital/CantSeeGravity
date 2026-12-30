#include "csg_ide.h"

#include <stdio.h>
#include <string.h>

static void compute_composer_rect(const csg_ide_t *ide, csg_snow_rect_t *out) {
    const csg_layout_metrics_t *m = csg_layout_metrics_default();
    float sa_left = ide->safe_area.left;
    float sa_right = ide->safe_area.right;
    float sa_top = ide->safe_area.top;
    float sa_bottom = ide->safe_area.bottom;
    float usable_w = ide->viewport_w - sa_left - sa_right;
    if (usable_w < 260.0f) usable_w = 260.0f;

    float left = sa_left + (ide->sidebar_open ? m->sidebar_w : 0.0f);
    float right = sa_right + (ide->overview_open ? m->overview_w : 0.0f);
    float center_w = ide->viewport_w - left - right;
    if (center_w < 260.0f) {
        /* Narrow/mobile viewport: keep composer within safe-area bounds. */
        left = sa_left;
        center_w = usable_w;
    }
    float comp_w = center_w - 48.0f;
    if (comp_w > m->composer_max_w) {
        comp_w = m->composer_max_w;
    }
    if (comp_w < 260.0f) {
        comp_w = usable_w < 260.0f ? usable_w : 260.0f;
    }
    float comp_y = ide->viewport_h - sa_bottom - m->composer_min_h - m->composer_bottom_margin;
    if (comp_y < sa_top + m->top_tabbar_h) {
        comp_y = sa_top + m->top_tabbar_h;
    }
    out->x = left + (center_w - comp_w) * 0.5f;
    out->y = comp_y;
    out->w = comp_w;
    out->h = m->composer_min_h;
}

static void rebuild_lazy_dom(csg_ide_t *ide) {
    const csg_layout_metrics_t *m = csg_layout_metrics_default();
    ide->dom_count = 0;

    float sa_top = ide->safe_area.top;
    float sa_left = ide->safe_area.left;
    float sa_right = ide->safe_area.right;
    float sa_bottom = ide->safe_area.bottom;
    float safe_h = ide->viewport_h - sa_top - sa_bottom;
    if (safe_h < 0.0f) safe_h = 0.0f;

    csg_snow_rect_t comp;
    compute_composer_rect(ide, &comp);

    /* Root shell */
    csg_dom_node_t *root = &ide->dom_nodes[ide->dom_count++];
    root->id = 0;
    root->parent_id = 0;
    root->visible = 1;
    root->dirty = 1;
    root->tag = "div";
    root->label = "root";
    root->x = sa_left;
    root->y = sa_top;
    root->w = ide->viewport_w - sa_left - sa_right;
    root->h = safe_h;

    /* Top bar starts right of sidebar (idx=761: x=257, y=0, w=1572, h=40 at 0 safe-area) */
    csg_dom_node_t *tabs = &ide->dom_nodes[ide->dom_count++];
    tabs->id = 1;
    tabs->parent_id = 0;
    tabs->visible = 1;
    tabs->dirty = 1;
    tabs->tag = "header";
    tabs->label = "tab-strip";
    tabs->x = sa_left + (ide->sidebar_open ? (m->sidebar_w + 1.0f) : 0.0f);
    tabs->y = sa_top;
    tabs->w = ide->viewport_w - sa_right - tabs->x;
    if (tabs->w < 0.0f) tabs->w = 0.0f;
    tabs->h = m->top_tabbar_h;

    /* Left sidebar is full safe height (idx=8..10: 0,0,256x983 at 0 safe-area) */
    csg_dom_node_t *sb = &ide->dom_nodes[ide->dom_count++];
    sb->id = 2;
    sb->parent_id = 0;
    sb->visible = ide->sidebar_open ? 1u : 0u;
    sb->dirty = 1;
    sb->tag = "aside";
    sb->label = "sidebar";
    sb->x = sa_left;
    sb->y = sa_top;
    sb->w = ide->sidebar_open ? m->sidebar_w : 0.0f;
    sb->h = safe_h;

    /* Right Overview panel (lazy visibility) */
    csg_dom_node_t *ov = &ide->dom_nodes[ide->dom_count++];
    ov->id = 3;
    ov->parent_id = 0;
    ov->visible = ide->overview_open ? 1u : 0u;
    ov->dirty = 1;
    ov->tag = "aside";
    ov->label = "overview";
    ov->x = ide->viewport_w - sa_right - m->overview_w;
    ov->y = sa_top + m->header_h;
    ov->w = ide->overview_open ? m->overview_w : 0.0f;
    ov->h = safe_h > m->header_h ? (safe_h - m->header_h) : 0.0f;

    /* Chat composer bar */
    csg_dom_node_t *cb = &ide->dom_nodes[ide->dom_count++];
    cb->id = 4;
    cb->parent_id = 0;
    cb->visible = 1;
    cb->dirty = 1;
    cb->tag = "section";
    cb->label = "composer";
    cb->x = comp.x;
    cb->y = comp.y;
    cb->w = comp.w;
    cb->h = comp.h;
}

static bool init_common(csg_ide_t *ide, csg_run_mode_t mode, float viewport_w, float viewport_h) {
    ide->mode = mode;
    ide->theme = CSG_THEME_DARCY_PINK;
    ide->active_panel = CSG_PANEL_CHAT;
    ide->sidebar_open = true;
    ide->overview_open = true;
    ide->window_focused = true;
    ide->signed_in = false; /* Zero sign-in required: clean anonymous guest state */

    snprintf(ide->profile_name, sizeof(ide->profile_name), "%s", "Guest");
    snprintf(ide->profile_tier, sizeof(ide->profile_tier), "%s", "Sign in");
    snprintf(ide->active_workspace, sizeof(ide->active_workspace), "%s", "No Project");
    snprintf(ide->active_model, sizeof(ide->active_model), "%s", "Orchestrator Gemini Neon Medium");
    snprintf(ide->execution_mode, sizeof(ide->execution_mode), "%s", "Turbo");

    ide->viewport_w = viewport_w > 320.0f ? viewport_w : 1829.0f;
    ide->viewport_h = viewport_h > 240.0f ? viewport_h : 983.0f;

    csg_budget_init(&ide->budget, CSG_IDE_IDLE_BUDGET_BYTES);
    csg_arena_attach_budget(&ide->arena, &ide->budget);
    ide->dom_nodes = (csg_dom_node_t *)csg_arena_alloc(
        &ide->arena,
        sizeof(csg_dom_node_t) * CSG_IDE_MAX_DOM_NODES,
        8u
    );
    if (!ide->dom_nodes) {
        return false;
    }

    csg_snow_rect_t comp;
    compute_composer_rect(ide, &comp);
    csg_snow_init(&ide->snow, comp, 128.0f, 0x20261225u);

    csg_render_init(&ide->render);
    rebuild_lazy_dom(ide);
    csg_render_mark_dirty(&ide->render, 0.0f, 0.0f, ide->viewport_w, ide->viewport_h);
    return true;
}

bool csg_ide_init(csg_ide_t *ide, csg_run_mode_t mode, float viewport_w, float viewport_h) {
    if (!ide) {
        return false;
    }
    memset(ide, 0, sizeof(*ide));
    if (!csg_arena_init_heap(&ide->arena, CSG_IDE_DEFAULT_ARENA_BYTES)) {
        return false;
    }
    if (!init_common(ide, mode, viewport_w, viewport_h)) {
        csg_arena_destroy(&ide->arena);
        return false;
    }
    return true;
}

bool csg_ide_init_buffer(
    csg_ide_t *ide,
    csg_run_mode_t mode,
    void *arena_buf,
    size_t arena_cap,
    float viewport_w,
    float viewport_h
) {
    if (!ide) {
        return false;
    }
    memset(ide, 0, sizeof(*ide));
    if (!csg_arena_init_buffer(&ide->arena, arena_buf, arena_cap)) {
        return false;
    }
    return init_common(ide, mode, viewport_w, viewport_h);
}

void csg_ide_destroy(csg_ide_t *ide) {
    if (!ide) {
        return;
    }
    csg_arena_destroy(&ide->arena);
    memset(ide, 0, sizeof(*ide));
}

void csg_ide_resize(csg_ide_t *ide, float viewport_w, float viewport_h) {
    if (!ide) {
        return;
    }
    ide->viewport_w = viewport_w > 320.0f ? viewport_w : 320.0f;
    ide->viewport_h = viewport_h > 240.0f ? viewport_h : 240.0f;
    rebuild_lazy_dom(ide);
    csg_snow_rect_t comp;
    compute_composer_rect(ide, &comp);
    csg_snow_resize(&ide->snow, comp, 128.0f);
    csg_render_mark_dirty(&ide->render, 0.0f, 0.0f, ide->viewport_w, ide->viewport_h);
}

void csg_ide_set_focus(csg_ide_t *ide, bool focused) {
    if (!ide) {
        return;
    }
    ide->window_focused = focused;
    /* Pause snow animation when unfocused so idle remote sessions burn 0 CPU. */
    csg_snow_set_idle(&ide->snow, !focused);
}

void csg_ide_set_theme(csg_ide_t *ide, csg_theme_id_t theme) {
    if (!ide) {
        return;
    }
    ide->theme = theme;
    csg_render_mark_dirty(&ide->render, 0.0f, 0.0f, ide->viewport_w, ide->viewport_h);
}

void csg_ide_select_panel(csg_ide_t *ide, csg_panel_id_t panel) {
    if (!ide) {
        return;
    }
    ide->active_panel = panel;
    csg_render_mark_dirty(&ide->render, 0.0f, 0.0f, ide->viewport_w, ide->viewport_h);
}

void csg_ide_bind_platform(
    csg_ide_t *ide,
    csg_platform_ops_t platform,
    csg_storage_ops_t storage,
    csg_net_ops_t net
) {
    if (!ide) {
        return;
    }
    ide->platform = platform;
    ide->storage = storage;
    ide->net = net;
}

bool csg_ide_on_input(csg_ide_t *ide, const csg_input_event_t *ev) {
    if (!ide || !ev) {
        return false;
    }
    switch (ev->kind) {
        case CSG_INPUT_SAFE_AREA:
            ide->safe_area = ev->safe_area;
            rebuild_lazy_dom(ide);
            {
                csg_snow_rect_t comp;
                compute_composer_rect(ide, &comp);
                csg_snow_resize(&ide->snow, comp, 128.0f);
            }
            csg_render_mark_dirty(&ide->render, 0.0f, 0.0f, ide->viewport_w, ide->viewport_h);
            return true;
        case CSG_INPUT_LIFECYCLE:
            if (ev->lifecycle == CSG_LIFE_BACKGROUND || ev->lifecycle == CSG_LIFE_LOW_MEMORY) {
                csg_ide_set_focus(ide, false);
            } else {
                csg_ide_set_focus(ide, true);
                csg_render_mark_dirty(&ide->render, 0.0f, 0.0f, ide->viewport_w, ide->viewport_h);
            }
            return true;
        case CSG_INPUT_TOUCH_BEGIN:
        case CSG_INPUT_POINTER_DOWN:
            /* Trigger mobile IME if tap lands inside composer rect. */
            if (ide->platform.set_ime_visible) {
                const csg_snow_rect_t *c = &ide->snow.composer_rect;
                bool in_composer = ev->x >= c->x && ev->x <= (c->x + c->w) &&
                                   ev->y >= c->y && ev->y <= (c->y + c->h);
                ide->platform.set_ime_visible(ide->platform.ctx, in_composer, c->x, c->y, c->w, c->h);
            }
            csg_render_mark_dirty(&ide->render, 0.0f, 0.0f, ide->viewport_w, ide->viewport_h);
            return true;
        case CSG_INPUT_KEY_DOWN:
        case CSG_INPUT_TEXT_UTF8:
        case CSG_INPUT_IME_PREEDIT:
            csg_render_mark_dirty(&ide->render, 0.0f, 0.0f, ide->viewport_w, ide->viewport_h);
            return true;
        default:
            return false;
    }
}

bool csg_ide_tick(csg_ide_t *ide, float dt_sec) {
    if (!ide) {
        return false;
    }
    /* Strict zero per-frame allocation enforcement. */
    csg_budget_begin_frame(&ide->budget, true);

    bool snow_moved = csg_snow_step(&ide->snow, dt_sec);
    if (snow_moved) {
        csg_render_mark_dirty(
            &ide->render,
            ide->snow.composer_rect.x,
            ide->snow.composer_rect.y - ide->snow.fall_zone_h,
            ide->snow.composer_rect.w,
            ide->snow.fall_zone_h + 12.0f
        );
    }

    if (!csg_render_has_work(&ide->render)) {
        csg_budget_end_frame(&ide->budget);
        return false;
    }

    const csg_theme_tokens_t *t = csg_theme_get(ide->theme);
    const csg_layout_metrics_t *m = csg_layout_metrics_default();

    csg_render_begin_frame(&ide->render);
    csg_render_rect(&ide->render, 0.0f, 0.0f, ide->viewport_w, ide->viewport_h, t->bg_app);

    for (uint32_t i = 0; i < ide->dom_count; ++i) {
        const csg_dom_node_t *n = &ide->dom_nodes[i];
        if (!n->visible) {
            continue;
        }
        if (strcmp(n->label, "sidebar") == 0) {
            const char *footer_label = ide->signed_in ? ide->profile_name : "Sign in";
            csg_render_rect(&ide->render, n->x, n->y, n->w, n->h, t->bg_sidebar);
            csg_render_text(&ide->render, n->x + 16.0f, n->y + n->h - 28.0f, t->text_primary, footer_label);
        } else if (strcmp(n->label, "overview") == 0) {
            csg_render_round_rect(&ide->render, n->x, n->y, n->w - 16.0f, n->h - 24.0f, 12.0f, t->bg_card);
        } else if (strcmp(n->label, "composer") == 0) {
            csg_render_round_rect(&ide->render, n->x, n->y, n->w, n->h, m->composer_radius, t->bg_composer);
            csg_render_text(&ide->render, n->x + 18.0f, n->y + 26.0f, t->text_muted, "Ask anything, @ to mention, / for actions");
            csg_render_text(&ide->render, n->x + 42.0f, n->y + n->h - 20.0f, t->text_secondary, ide->active_model);
        }
    }

    if (ide->snow.enabled) {
        float comp_w = ide->snow.composer_rect.w > 1.0f ? ide->snow.composer_rect.w : 768.0f;
        float bin_w = comp_w / (float)CSG_SNOW_DRIFT_BINS;
        uint32_t drift_col = (t->snow_color & 0xFFFFFF00u) | 0xE6u;
        for (uint32_t i = 0; i < CSG_SNOW_DRIFT_BINS; ++i) {
            float dh = ide->snow.drift_height[i];
            if (dh > 0.05f) {
                float dx = ide->snow.composer_rect.x + (float)i * bin_w;
                float dy = ide->snow.composer_rect.y + ide->snow.corner_profile[i] - dh;
                csg_render_rect(&ide->render, dx, dy, bin_w + 0.5f, dh, drift_col);
            }
        }

        uint32_t active_flakes = ide->snow.active_flakes < CSG_SNOW_MAX_FLAKES
            ? ide->snow.active_flakes
            : CSG_SNOW_MAX_FLAKES;
        for (uint32_t i = 0; i < active_flakes; ++i) {
            const csg_snow_flake_t *f = &ide->snow.flakes[i];
            uint32_t a = (uint32_t)(f->alpha * 255.0f) & 0xFFu;
            uint32_t col = (t->snow_color & 0xFFFFFF00u) | a;
            csg_render_circle(&ide->render, f->x, f->y, f->radius, col);
        }

        uint32_t puff_count = ide->snow.puff_count < CSG_SNOW_MAX_PUFFS
            ? ide->snow.puff_count
            : CSG_SNOW_MAX_PUFFS;
        for (uint32_t i = 0; i < puff_count; ++i) {
            const csg_snow_puff_t *p = &ide->snow.puffs[i];
            float life_frac = p->max_life > 0.0f ? (1.0f - p->life / p->max_life) : 0.0f;
            if (life_frac < 0.0f) life_frac = 0.0f;
            if (life_frac > 1.0f) life_frac = 1.0f;
            uint32_t a = (uint32_t)(0.85f * life_frac * 255.0f) & 0xFFu;
            uint32_t col = (t->snow_color & 0xFFFFFF00u) | a;
            csg_render_circle(&ide->render, p->x, p->y, p->radius, col);
        }
    }

    csg_render_clear_dirty(&ide->render);
    ide->frame_count++;
    csg_budget_end_frame(&ide->budget);
    return true;
}
