#include "../src/ide/csg_family_icons.h"
#include "../src/ide/csg_geometry.h"
#include "../src/ide/csg_ide.h"
#include "../src/ide/csg_multimonitor.h"
#include "../src/render/csg_krunk_frontend.h"
#include "../src/render/csg_painter.h"
#include "../src/sync/csg_sync.h"
#include "../src/ui/csg_settings.h"
#include "../src/uikit/shell/csg_shell_desc.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define CHECK(cond)                                                               \
    do {                                                                          \
        if (!(cond)) {                                                            \
            fprintf(stderr, "FAIL %s:%d: %s\n", __FILE__, __LINE__, #cond);       \
            exit(1);                                                              \
        }                                                                         \
    } while (0)

static void test_arena_and_budget(void) {
    _Alignas(16) uint8_t backing[4096];
    csg_arena_t a;
    CHECK(csg_arena_init_buffer(&a, backing, sizeof(backing)));

    void *p1 = csg_arena_alloc(&a, 64, 16);
    CHECK(p1 != NULL);
    CHECK(((uintptr_t)p1 % 16u) == 0);

    size_t mark = csg_arena_mark(&a);
    char *s = csg_arena_strdup(&a, "Darcy Reed");
    CHECK(s != NULL && strcmp(s, "Darcy Reed") == 0);
    csg_arena_rewind(&a, mark);
    CHECK(a.offset == mark);

    csg_mem_budget_t b;
    csg_budget_init(&b, 8u * 1024u * 1024u);
    csg_arena_attach_budget(&a, &b);
    CHECK(csg_arena_alloc(&a, 32, 8) != NULL);
    CHECK(csg_budget_within_idle_limit(&b));

    csg_budget_begin_frame(&b, true);
    CHECK(csg_arena_alloc(&a, 16, 8) == NULL); /* Real frozen-frame guard in csg_arena_alloc */
    CHECK(!csg_budget_record(&b, 16u));
    csg_budget_end_frame(&b);
    printf("[pass] test_arena_and_budget\n");
}

static void test_ide_idle_zero_work_and_snow(void) {
    csg_ide_t ide;
    CHECK(csg_ide_init(&ide, CSG_MODE_SINGLE, 1829.0f, 983.0f));
    CHECK(strcmp(ide.profile_name, "Guest") == 0);
    CHECK(strcmp(ide.profile_tier, "Sign in") == 0);
    CHECK(strcmp(ide.active_workspace, "No Project") == 0);
    CHECK(!ide.signed_in);
    CHECK(csg_budget_within_idle_limit(&ide.budget));

    /* First tick emits initial UI + snow commands with zero frame allocations. */
    CHECK(csg_ide_tick(&ide, 0.016f));
    CHECK(ide.render.count > 20);
    CHECK(ide.budget.frame_allocs == 0);

    /* Unfocus window: snow pauses, render is clean, tick emits 0 work. */
    csg_ide_set_focus(&ide, false);
    CHECK(!csg_ide_tick(&ide, 0.016f));
    CHECK(ide.budget.frame_allocs == 0);

    /* Verify exact main.js:20767 ridge/dismiss fallbacks and puff bursts. */
    CHECK(ide.snow.ridge_top_px == -8.0f);
    CHECK(ide.snow.dismiss_top_px == -97.0f);
    csg_snow_puff(&ide.snow, 5u, 0.74f, false);
    CHECK(csg_snow_has_active_puffs(&ide.snow));
    float puff_verts[CSG_SNOW_MAX_PUFFS * 4];
    CHECK(csg_snow_pack_puffs(&ide.snow, puff_verts, CSG_SNOW_MAX_PUFFS) == 5u);

    /* Re-focus and run 180 frames of snow physics; verify vertex packing + drift. */
    csg_ide_set_focus(&ide, true);
    for (int i = 0; i < 180; ++i) {
        CHECK(csg_ide_tick(&ide, 0.016f));
        CHECK(ide.budget.frame_allocs == 0);
    }
    float verts[CSG_SNOW_MAX_FLAKES * 4];
    uint32_t packed = csg_snow_pack_vertices(&ide.snow, verts, CSG_SNOW_MAX_FLAKES);
    CHECK(packed == ide.snow.active_flakes && packed >= 20u && packed <= CSG_SNOW_MAX_FLAKES);

    float total_drift = 0.0f;
    for (int i = 0; i < CSG_SNOW_DRIFT_BINS; ++i) {
        total_drift += ide.snow.drift_height[i];
    }
    CHECK(total_drift > 0.0f);

    csg_ide_destroy(&ide);
    printf("[pass] test_ide_idle_zero_work_and_snow (packed=%u, drift=%.2f)\n", packed, total_drift);
}

static void test_wasm_static_buffer_mode(void) {
    static uint8_t static_arena[256 * 1024];
    csg_ide_t ide;
    CHECK(csg_ide_init_buffer(&ide, CSG_MODE_CLIENT, static_arena, sizeof(static_arena), 1280.0f, 720.0f));
    CHECK(!ide.arena.owns_memory);
    CHECK(csg_ide_tick(&ide, 0.016f));
    CHECK(ide.arena.offset < 32 * 1024);
    csg_ide_destroy(&ide);
    printf("[pass] test_wasm_static_buffer_mode\n");
}

static void test_mobile_platform_and_sync(void) {
    csg_ide_t ide;
    CHECK(csg_ide_init(&ide, CSG_MODE_CLIENT, 390.0f, 844.0f));

    /* Apply iOS/Android safe-area insets and background lifecycle pause. */
    csg_input_event_t ev = {0};
    ev.kind = CSG_INPUT_SAFE_AREA;
    ev.safe_area.top = 47.0f;
    ev.safe_area.bottom = 34.0f;
    ev.safe_area.left = 12.0f;
    ev.safe_area.right = 12.0f;
    CHECK(csg_ide_on_input(&ide, &ev));
    CHECK(ide.snow.composer_rect.y < 844.0f - 34.0f - 112.0f);
    CHECK(ide.dom_nodes[0].x == 12.0f && ide.dom_nodes[0].y == 47.0f);
    CHECK(ide.dom_nodes[1].y == 47.0f);
    CHECK(ide.dom_nodes[2].x == 12.0f && ide.dom_nodes[2].y == 47.0f);

    /* Software painter 5x7 text + scissor clip regression (zero heap allocs). */
    static uint8_t fb[64u * 32u * 4u];
    memset(fb, 0, sizeof(fb));
    csg_surface_t surf = { fb, 64u, 32u, 64u * 4u };
    csg_render_list_t rl;
    csg_render_init(&rl);
    csg_render_begin_frame(&rl);
    CHECK(csg_render_clip_push(&rl, 4.0f, 4.0f, 20.0f, 12.0f));
    CHECK(csg_render_text(&rl, 6.0f, 6.0f, 0xFF8844FFu, "HI WORLD"));
    CHECK(csg_render_clip_pop(&rl));
    csg_paint_software(&surf, &rl);
    uint32_t inside_lit = 0u;
    uint32_t outside_lit = 0u;
    for (uint32_t y = 0; y < 32u; ++y) {
        for (uint32_t x = 0; x < 64u; ++x) {
            const uint8_t *px = fb + (size_t)y * surf.stride_bytes + (size_t)x * 4u;
            if (px[0] == 0xFFu && px[1] == 0x88u && px[2] == 0x44u) {
                if (x >= 4u && x < 24u && y >= 4u && y < 16u) inside_lit++;
                else outside_lit++;
            }
        }
    }
    CHECK(inside_lit > 10u);
    CHECK(outside_lit == 0u);

    ev.kind = CSG_INPUT_LIFECYCLE;
    ev.lifecycle = CSG_LIFE_BACKGROUND;
    CHECK(csg_ide_on_input(&ide, &ev));
    CHECK(csg_ide_tick(&ide, 0.016f)); /* Flushes pending safe-area redraw once */
    CHECK(!csg_ide_tick(&ide, 0.016f)); /* Backgrounded: 0 draw calls, 0 CPU */
    csg_ide_destroy(&ide);

    /* Sync-chain oplog + LWW conflict resolution test. */
    csg_sync_state_t sync;
    csg_sync_store_ops_t no_store = {0};
    csg_sync_init(&sync, 0x1001u, no_store, NULL, NULL);
    const uint8_t val[] = "darcy-pink";
    CHECK(csg_sync_append(&sync, CSG_SYNC_OP_PUT, "ui.theme", val, (uint16_t)(sizeof(val) - 1u), 1000u));
    csg_sync_record_t out[4];
    uint32_t drained = csg_sync_drain_pending(&sync, out, 4);
    CHECK(drained == 1);
    CHECK(strcmp(out[0].key, "ui.theme") == 0);
    CHECK(out[0].lamport == 1);

    csg_sync_record_t remote = out[0];
    remote.device_id = 0x2002u;
    remote.lamport = 5;
    CHECK(csg_sync_apply_remote(&sync, &remote));
    CHECK(sync.lamport == 5);
    CHECK(sync.applied_remote == 1);
    printf("[pass] test_mobile_platform_and_sync\n");
}

static void test_parity_metrics_themes_and_painter(void) {
    /* Verify exact verifier parity fixes against parity/dom/geometry.json */
    const csg_layout_metrics_t *m = csg_layout_metrics_default();
    CHECK(m->top_tabbar_h == 40.0f && m->header_h == 40.0f);
    CHECK(m->composer_min_h == 118.0f && m->composer_max_w == 768.0f);
    CHECK(m->composer_radius == 21.0f && m->composer_bottom_margin == 32.0f);

    const csg_theme_tokens_t *dark = csg_theme_get(CSG_THEME_STOCK_DARK);
    CHECK(dark->bg_app == 0x070708FFu);
    CHECK(dark->bg_sidebar == 0x111114FFu);
    CHECK(dark->bg_composer == 0x0D0D11FFu);
    CHECK(dark->bg_card == 0x131317FFu);
    CHECK(dark->bg_hover == 0xFFFFFF17u);
    CHECK(dark->border_subtle == 0xFFFFFF0Fu);
    CHECK(dark->border_active == 0xFFFFFF14u);
    CHECK(dark->text_primary == 0xFFFFFFFFu);
    CHECK(dark->text_secondary == 0xBCBDC6FFu);
    CHECK(dark->text_muted == 0x87888FFFu);
    CHECK(dark->accent == 0x2F71E3FFu);

    /* First-class snow theme + settings pane capture alignment (08_settings_modal.json) */
    csg_settings_state_t st;
    csg_settings_init_defaults(&st);
    CHECK(!st.seasonal_hat_toggle);
    csg_settings_set_theme(&st, CSG_THEME_SNOW);
    CHECK(st.snow_over_chatbar);
    CHECK(strcmp(csg_theme_get(CSG_THEME_SNOW)->name, "snow") == 0);
    size_t nav_count = 0;
    const csg_settings_nav_item_t *nav = csg_settings_nav_items(&nav_count);
    CHECK(nav != NULL && nav_count == 13);
    CHECK(strcmp(nav[9].id, "conversations") == 0 && nav[9].x == 420.0f && nav[9].y == 687.0f);
    CHECK(strcmp(nav[10].id, "give-feedback") == 0 && nav[10].x == 442.0f && nav[10].y == 783.0f);
    CHECK(strcmp(nav[11].id, "account-footer") == 0 && nav[11].x == 412.0f && nav[11].y == 828.0f);
    CHECK(strcmp(nav[12].id, "sync-chain") == 0 && nav[12].is_design == true);

    /* Verify sidebar full height (y=0, h=983) and top bar x=257 */
    csg_ide_t ide;
    CHECK(csg_ide_init(&ide, CSG_MODE_SINGLE, 1829.0f, 983.0f));
    CHECK(ide.dom_nodes[1].x == 257.0f && ide.dom_nodes[1].h == 40.0f);
    CHECK(ide.dom_nodes[2].y == 0.0f && ide.dom_nodes[2].h == 983.0f);
    CHECK(!ide.snow.seasonal_hat);
    CHECK(csg_ide_tick(&ide, 0.016f));

    /* Software painter renders non-zero frame into caller buffer (zero internal allocs) */
    uint32_t pw = 320, ph = 180;
    static uint8_t fb[320 * 180 * 4];
    csg_ide_resize(&ide, (float)pw, (float)ph);
    CHECK(csg_ide_tick(&ide, 0.016f));
    csg_surface_t surf = { .rgba = fb, .width = pw, .height = ph, .stride_bytes = pw * 4u };
    csg_paint_software(&surf, &ide.render);
    CHECK(fb[0] == 0xBC && fb[1] == 0x2F && fb[2] == 0x6F); /* darcy-pink sidebar pixel at (0,0) */
    const char *ppm_path = "/tmp/csg_render_preview.ppm";
    CHECK(csg_surface_write_ppm(&surf, ppm_path));
    remove(ppm_path);

    /* Static-const shell descriptor parity check (Welcome back, Darcy.) */
    size_t node_count = 0, tok_count = 0, evt_count = 0;
    CHECK(csg_shell_nodes(&node_count) != NULL && node_count >= 16);
    CHECK(csg_shell_tokens(CSG_THEME_SNOW, &tok_count) != NULL && tok_count >= 7);
    CHECK(csg_shell_events(&evt_count) != NULL && evt_count >= 9);
    const csg_shell_node_t *welcome = csg_shell_find_by_dom_id("csg-welcome-heading");
    CHECK(welcome != NULL && strcmp(welcome->text, "Welcome back, Darcy.") == 0);
    CHECK(welcome->h == 32.0f && welcome->y == 448.5f);

    csg_ide_destroy(&ide);
    printf("[pass] test_parity_metrics_themes_and_painter\n");
}

static void test_shell_core_design_rows_and_geometry(void) {
    /* Verify shared geometry source matches parity/dom/geometry.json at 1829x983 */
    size_t anchor_count = 0;
    const csg_geo_rect_t *anchors = csg_geometry_anchors(&anchor_count);
    CHECK(anchors != NULL && anchor_count >= 16u);
    const csg_geo_rect_t *vp = csg_geometry_find_anchor("viewport");
    const csg_geo_rect_t *sb = csg_geometry_find_anchor("sidebar");
    const csg_geo_rect_t *ms = csg_geometry_find_anchor("main-sheet");
    const csg_geo_rect_t *cb = csg_geometry_find_anchor("composer-box");
    const csg_geo_rect_t *ht = csg_geometry_find_anchor("home-title");
    CHECK(vp != NULL && vp->w == 1829.0f && vp->h == 983.0f);
    CHECK(sb != NULL && sb->x == 0.0f && sb->y == 0.0f && sb->w == 256.0f && sb->h == 983.0f);
    CHECK(ms != NULL && ms->x == 257.0f && ms->w == 1572.0f && ms->h == 983.0f);
    CHECK(cb != NULL && cb->x == 655.0f && cb->y == 833.0f && cb->w == 768.0f && cb->h == 118.0f);
    CHECK(ht != NULL && ht->x == 835.1f && ht->y == 448.5f && ht->h == 32.0f);

    const csg_geo_icon_metrics_t *im = csg_geometry_icon_metrics();
    CHECK(im != NULL && im->icon_box_w == 14.0f && im->icon_box_h == 14.0f);
    CHECK(im->label_gap == 4.0f && im->row_height == 32.0f && im->tab_strip_h == 34.0f);

    /* Unified family inline SVG icon registry (zero alloc, real captured glyphs) */
    size_t fam_count = 0;
    const csg_family_icon_t *fams = csg_family_icons_all(&fam_count);
    CHECK(fams != NULL && fam_count >= 7u);
    const csg_family_icon_t *fi_orch = csg_family_icon_for_model("Orchestrator Gemini Neon Medium");
    const csg_family_icon_t *fi_gem = csg_family_icon_for_model("Gemini Neon Medium");
    const csg_family_icon_t *fi_cld = csg_family_icon_for_model("Claude Sonnet 4.6");
    const csg_family_icon_t *fi_gpt = csg_family_icon_for_model("GPT-5.3 Codex");
    CHECK(fi_orch != NULL && strcmp(fi_orch->family_id, "orchestrator") == 0 && fi_orch->box_px == 14u);
    CHECK(fi_gem != NULL && strcmp(fi_gem->family_id, "gemini") == 0 && strstr(fi_gem->inline_svg, "<svg") != NULL);
    CHECK(fi_cld != NULL && strcmp(fi_cld->family_id, "claude") == 0 && strstr(fi_cld->inline_svg, "<svg") != NULL);
    CHECK(fi_gpt != NULL && strcmp(fi_gpt->family_id, "openai") == 0 && strstr(fi_gpt->inline_svg, "<svg") != NULL);

    /* shell-core-0018 (csg_render.c): dirty union + command list recording */
    csg_render_list_t rl;
    csg_render_init(&rl);
    CHECK(!csg_render_has_work(&rl));
    csg_render_mark_dirty(&rl, 10.0f, 20.0f, 30.0f, 40.0f);
    csg_render_mark_dirty(&rl, 25.0f, 10.0f, 50.0f, 60.0f);
    CHECK(csg_render_has_work(&rl));
    CHECK(rl.dirty_x == 10.0f && rl.dirty_y == 10.0f);
    CHECK(rl.dirty_w == 65.0f && rl.dirty_h == 60.0f);
    csg_render_begin_frame(&rl);
    CHECK(csg_render_rect(&rl, 0.0f, 0.0f, 64.0f, 64.0f, 0x0C1F17FFu));
    CHECK(csg_render_round_rect(&rl, 4.0f, 4.0f, 56.0f, 24.0f, 6.0f, 0xE23A3AFFu));
    CHECK(csg_render_circle(&rl, 32.0f, 44.0f, 8.0f, 0xFFFFFFFFu));
    CHECK(csg_render_text(&rl, 8.0f, 16.0f, 0xFBF3E4FFu, "christmas"));
    CHECK(rl.count == 4u && rl.dropped == 0u);
    csg_render_clear_dirty(&rl);
    CHECK(!csg_render_has_work(&rl));

    /* shell-core-0019 (csg_painter.c) + shell-core-0020 (csg_krunk_frontend.c) */
    csg_ide_t ide;
    static uint8_t static_arena[256u * 1024u];
    static uint8_t fb[64u * 64u * 4u];
    CHECK(csg_ide_init_buffer(&ide, CSG_MODE_SINGLE, static_arena, sizeof(static_arena), 64.0f, 64.0f));
    csg_surface_t surf = { .rgba = fb, .width = 64u, .height = 64u, .stride_bytes = 64u * 4u };
    csg_paint_software(&surf, &rl);
    CHECK(fb[0] == 0x0Cu && fb[1] == 0x1Fu && fb[2] == 0x17u && fb[3] == 0xFFu);

    csg_krunk_frontend_t fe;
    CHECK(csg_krunk_frontend_init(&fe, 64u, 64u, "CantSeeGravity", true));
    CHECK(fe.initialized && fe.width == 64u && fe.height == 64u);
    CHECK(csg_krunk_frontend_poll_and_present(&fe, &ide, &surf, 0.016f));
    CHECK(ide.budget.frame_allocs == 0u);
    (void)csg_krunk_lexbor_count_elements("<div><span>ok</span></div>", 26u);
    csg_krunk_frontend_destroy(&fe);
    CHECK(!fe.initialized);
    csg_ide_destroy(&ide);

    printf("[pass] test_shell_core_design_rows_and_geometry (5/5 rows: 0016..0020, anchors=%zu)\n",
           anchor_count);
}

typedef struct mm_cb_tally {
    uint32_t state_calls;
    uint32_t apply_calls;
    uint32_t last_pane_count;
} mm_cb_tally_t;

static void on_mm_state_cb(const csg_mm_state_t *st, void *user) {
    mm_cb_tally_t *t = (mm_cb_tally_t *)user;
    if (st && t) t->state_calls++;
}

static void on_mm_apply_cb(const csg_mm_pane_t *panes, uint32_t count, void *user) {
    mm_cb_tally_t *t = (mm_cb_tally_t *)user;
    if (t) {
        (void)panes;
        t->apply_calls++;
        t->last_pane_count = count;
    }
}

static void test_multimonitor_bridge_and_ipc(void) {
    csg_mm_bridge_t br;
    mm_cb_tally_t tally = {0, 0, 0};
    csg_mm_init(&br);
    csg_mm_set_on_state_change(&br, on_mm_state_cb, &tally);
    csg_mm_set_on_apply_panes(&br, on_mm_apply_cb, &tally);

    size_t ch_count = 0;
    const char *const *ch = csg_mm_ipc_channels(&ch_count);
    CHECK(ch != NULL && ch_count == CSG_MM_IPC_CHANNELS);
    CHECK(csg_mm_has_ipc_channel("agy-multimonitor:apply-panes"));
    CHECK(csg_mm_has_ipc_channel("agy-multimonitor:get-state"));
    CHECK(csg_mm_has_ipc_channel("agy-multimonitor:move"));
    CHECK(csg_mm_has_ipc_channel("agy-multimonitor:pin"));
    CHECK(csg_mm_has_ipc_channel("agy-multimonitor:rebalance"));
    CHECK(csg_mm_has_ipc_channel("agy-multimonitor:report-activity"));
    CHECK(csg_mm_has_ipc_channel("agy-multimonitor:report-panes"));
    CHECK(csg_mm_has_ipc_channel("agy-multimonitor:resnap"));
    CHECK(csg_mm_has_ipc_channel("agy-multimonitor:set-enabled"));
    CHECK(csg_mm_has_ipc_channel("agy-multimonitor:state"));
    CHECK(csg_mm_has_ipc_channel("agy-multimonitor:swap"));
    CHECK(csg_mm_has_ipc_channel("agy-multimonitor:update-config"));
    CHECK(!csg_mm_has_ipc_channel("agy-multimonitor:nonexistent"));

    CHECK(csg_mm_set_enabled(&br, true));
    CHECK(csg_mm_get_state(&br)->enabled);
    csg_mm_config_t cfg = { .auto_rebalance = true, .snap_on_focus = false, .max_panes_per_monitor = 3u, .gap_px = 12u };
    CHECK(csg_mm_update_config(&br, &cfg));
    CHECK(csg_mm_get_state(&br)->config.max_panes_per_monitor == 3u);

    csg_mm_pane_t panes[2];
    memset(panes, 0, sizeof(panes));
    strcpy(panes[0].conversation_id, "conv-a");
    panes[0].side = CSG_MM_SIDE_PRIMARY;
    panes[0].w = 900; panes[0].h = 983;
    strcpy(panes[1].conversation_id, "conv-b");
    panes[1].side = CSG_MM_SIDE_SECONDARY;
    panes[1].w = 900; panes[1].h = 983;

    CHECK(csg_mm_report_window_panes(&br, panes, 2u));
    CHECK(csg_mm_report_activity(&br, "conv-a", 123456789ULL));
    CHECK(strcmp(csg_mm_get_state(&br)->last_active_conversation, "conv-a") == 0);
    CHECK(csg_mm_pin_conversation(&br, "conv-a", CSG_MM_SIDE_SECONDARY));
    CHECK(csg_mm_move_conversation(&br, "conv-b", CSG_MM_SIDE_PRIMARY));
    CHECK(csg_mm_swap_monitors(&br));
    CHECK(csg_mm_get_state(&br)->swapped);
    CHECK(csg_mm_resnap_windows(&br));
    CHECK(csg_mm_get_state(&br)->resnap_count == 1u);
    CHECK(csg_mm_rebalance_now(&br));
    CHECK(csg_mm_get_state(&br)->rebalance_count == 1u);
    CHECK(csg_mm_get_state(&br)->panes[0].side == CSG_MM_SIDE_SECONDARY);
    CHECK(tally.state_calls >= 8u && tally.apply_calls >= 4u && tally.last_pane_count == 2u);

    printf("[pass] test_multimonitor_bridge_and_ipc (12/12 channels, state_cb=%u, apply_cb=%u)\n",
           tally.state_calls, tally.apply_calls);
}

int main(void) {
    test_arena_and_budget();
    test_ide_idle_zero_work_and_snow();
    test_wasm_static_buffer_mode();
    test_mobile_platform_and_sync();
    test_parity_metrics_themes_and_painter();
    test_shell_core_design_rows_and_geometry();
    test_multimonitor_bridge_and_ipc();
    printf("ALL IDE CORE TESTS PASSED\n");
    return 0;
}
