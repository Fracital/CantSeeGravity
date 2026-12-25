#include "../src/ide/csg_ide.h"
#include "../src/render/csg_painter.h"
#include "../src/sync/csg_sync.h"
#include "../src/ui/csg_settings.h"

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
    uint8_t backing[4096];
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
    CHECK(strcmp(ide.profile_name, "Darcy Reed") == 0);
    CHECK(strcmp(ide.profile_tier, "Ultra") == 0);
    CHECK(!ide.signed_in);
    CHECK(csg_budget_within_idle_limit(&ide.budget));

    /* First tick emits initial UI + snow commands with zero frame allocations. */
    CHECK(csg_ide_tick(&ide, 0.016f));
    CHECK(ide.render.count > 100);
    CHECK(ide.budget.frame_allocs == 0);

    /* Unfocus window: snow pauses, render is clean, tick emits 0 work. */
    csg_ide_set_focus(&ide, false);
    CHECK(!csg_ide_tick(&ide, 0.016f));
    CHECK(ide.budget.frame_allocs == 0);

    /* Re-focus and run 180 frames of snow physics; verify vertex packing + drift. */
    csg_ide_set_focus(&ide, true);
    for (int i = 0; i < 180; ++i) {
        CHECK(csg_ide_tick(&ide, 0.016f));
        CHECK(ide.budget.frame_allocs == 0);
    }
    float verts[CSG_SNOW_MAX_FLAKES * 4];
    uint32_t packed = csg_snow_pack_vertices(&ide.snow, verts, CSG_SNOW_MAX_FLAKES);
    CHECK(packed == CSG_SNOW_MAX_FLAKES);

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
    CHECK(csg_ide_on_input(&ide, &ev));
    CHECK(ide.snow.composer_rect.y < 844.0f - 34.0f - 112.0f);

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
    CHECK(dark->bg_app == 0x111114FFu);
    CHECK(dark->bg_sidebar == 0x111114FFu);
    CHECK(dark->bg_composer == 0x0D0D11FFu);
    CHECK(dark->bg_card == 0x15151AFFu);
    CHECK(dark->text_primary == 0xFFFFFFFFu);

    /* First-class snow theme + settings pane defaults */
    csg_settings_state_t st;
    csg_settings_init_defaults(&st);
    CHECK(!st.seasonal_hat_toggle);
    csg_settings_set_theme(&st, CSG_THEME_SNOW);
    CHECK(st.snow_over_chatbar);
    CHECK(strcmp(csg_theme_get(CSG_THEME_SNOW)->name, "snow") == 0);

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

    csg_ide_destroy(&ide);
    printf("[pass] test_parity_metrics_themes_and_painter\n");
}

int main(void) {
    test_arena_and_budget();
    test_ide_idle_zero_work_and_snow();
    test_wasm_static_buffer_mode();
    test_mobile_platform_and_sync();
    test_parity_metrics_themes_and_painter();
    printf("ALL IDE CORE TESTS PASSED\n");
    return 0;
}
