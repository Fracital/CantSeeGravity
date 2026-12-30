#include "app/csg_tray.h"

#include <assert.h>
#include <math.h>
#include <stdio.h>
#include <string.h>

typedef struct test_cb_ctx {
    int                 capture_calls;
    int                 restore_calls;
    int                 action_calls;
    csg_tray_action_t   last_action;
    csg_tray_snapshot_t capture_source;
    csg_tray_snapshot_t restored_seen;
} test_cb_ctx_t;

static bool cb_capture(csg_tray_snapshot_t *out_snapshot, void *user_data) {
    test_cb_ctx_t *ctx = (test_cb_ctx_t *)user_data;
    ctx->capture_calls += 1;
    *out_snapshot = ctx->capture_source;
    return true;
}

static void cb_restore(const csg_tray_snapshot_t *snapshot, void *user_data) {
    test_cb_ctx_t *ctx = (test_cb_ctx_t *)user_data;
    ctx->restore_calls += 1;
    ctx->restored_seen = *snapshot;
}

static void cb_action(csg_tray_action_t action, void *user_data) {
    test_cb_ctx_t *ctx = (test_cb_ctx_t *)user_data;
    ctx->action_calls += 1;
    ctx->last_action = action;
}

static void test_backend_specs(void) {
    const csg_tray_backend_spec_t *linux_sni = csg_tray_get_backend_spec(CSG_TRAY_BACKEND_LINUX_SNI);
    const csg_tray_backend_spec_t *macos = csg_tray_get_backend_spec(CSG_TRAY_BACKEND_MACOS_NSSTATUSITEM);
    const csg_tray_backend_spec_t *win = csg_tray_get_backend_spec(CSG_TRAY_BACKEND_WINDOWS_SHELL_NOTIFY);
    const csg_tray_backend_spec_t *web = csg_tray_get_backend_spec(CSG_TRAY_BACKEND_NONE);
    const csg_tray_backend_spec_t *unknown = csg_tray_get_backend_spec((csg_tray_backend_t)99);

    assert(strcmp(linux_sni->api, "StatusNotifierItem/X11") == 0);
    assert(strcmp(linux_sni->icon_1x_path, CSG_TRAY_ICON_1X_PATH) == 0);
    assert(strcmp(linux_sni->icon_2x_path, CSG_TRAY_ICON_2X_PATH) == 0);
    assert(linux_sni->supports_template_icon);
    assert(linux_sni->supports_click_toggle);

    assert(strcmp(macos->api, "NSStatusItem") == 0);
    assert(macos->supports_template_icon);

    assert(strcmp(win->api, "Shell_NotifyIconW") == 0);
    assert(!win->supports_template_icon);

    assert(strcmp(web->name, "web-noop") == 0);
    assert(unknown->backend == CSG_TRAY_BACKEND_NONE);
    (void)csg_tray_default_backend();
}

static void test_tooltip_and_views(void) {
    char buf[160];
    char tiny[8];

    assert(csg_tray_format_running_agents(0u, buf, sizeof(buf)));
    assert(strcmp(buf, "No agents running") == 0);
    assert(csg_tray_format_running_agents(1u, buf, sizeof(buf)));
    assert(strcmp(buf, "1 agent running") == 0);
    assert(csg_tray_format_running_agents(4u, buf, sizeof(buf)));
    assert(strcmp(buf, "4 agents running") == 0);

    assert(csg_tray_format_tooltip(0u, buf, sizeof(buf)));
    assert(strcmp(buf, "Darkmatter - No agents running") == 0);
    assert(csg_tray_format_tooltip(2u, buf, sizeof(buf)));
    assert(strcmp(buf, "Darkmatter - 2 agents running") == 0);

    assert(!csg_tray_format_tooltip(12u, tiny, sizeof(tiny)));
    assert(tiny[sizeof(tiny) - 1u] == '\0');

    assert(csg_tray_view_from_name("home") == CSG_TRAY_VIEW_HOME);
    assert(csg_tray_view_from_name("CHAT") == CSG_TRAY_VIEW_CHAT);
    assert(csg_tray_view_from_name("Settings") == CSG_TRAY_VIEW_SETTINGS);
    assert(csg_tray_view_from_name("plugins") == CSG_TRAY_VIEW_PLUGINS);
    assert(csg_tray_view_from_name("mcp") == CSG_TRAY_VIEW_MCP);
    assert(csg_tray_view_from_name("automations") == CSG_TRAY_VIEW_AUTOMATIONS);
    assert(csg_tray_view_from_name("bogus") == CSG_TRAY_VIEW_HOME);

    assert(strcmp(csg_tray_view_name(CSG_TRAY_VIEW_MCP), "mcp") == 0);
    assert(strcmp(csg_tray_view_name(CSG_TRAY_VIEW_AUTOMATIONS), "automations") == 0);
}

static void test_menu_and_hide_restore_snapshot(void) {
    csg_tray_state_t state;
    csg_tray_menu_item_t items[CSG_TRAY_MENU_MAX];
    size_t count = 0u;
    csg_tray_snapshot_t snap;
    csg_tray_snapshot_t restored;
    test_cb_ctx_t ctx;

    memset(&ctx, 0, sizeof(ctx));
    assert(csg_tray_init(&state, CSG_TRAY_BACKEND_LINUX_SNI));
    assert(state.visible);
    assert(csg_tray_set_running_agents(&state, 3u));
    assert(strcmp(state.tooltip, "Darkmatter - 3 agents running") == 0);

    assert(csg_tray_build_menu(&state, items, CSG_TRAY_MENU_MAX, &count));
    assert(count == 5u);
    assert(items[0].action == CSG_TRAY_ACTION_TOGGLE_WINDOW);
    assert(strcmp(items[0].label, "Hide Darkmatter") == 0);
    assert(items[1].action == CSG_TRAY_ACTION_NEW_CONVERSATION);
    assert(strcmp(items[1].label, "New Conversation") == 0);
    assert(items[2].action == CSG_TRAY_ACTION_SETTINGS);
    assert(strcmp(items[2].label, "Settings") == 0);
    assert(items[3].is_separator);
    assert(items[4].action == CSG_TRAY_ACTION_QUIT);
    assert(strcmp(items[4].label, "Quit") == 0);

    csg_tray_snapshot_clear(&snap);
    snprintf(snap.conversation_id, sizeof(snap.conversation_id), "conv-9f31-test");
    snap.view = CSG_TRAY_VIEW_SETTINGS;
    snprintf(snap.settings_tab, sizeof(snap.settings_tab), "appearance");
    snprintf(snap.open_menu_id, sizeof(snap.open_menu_id), "agy-account-menu");
    snap.sidebar_open = false;
    snap.aux_panel_open = true;
    snprintf(snap.aux_tab_id, sizeof(snap.aux_tab_id), "usage");
    snap.scroll_chat_top = 482.5;
    snap.scroll_sidebar_top = 128.25;
    snap.scroll_aux_top = 94.0;
    snap.scroll_page_top = 310.75;

    assert(csg_tray_hide(&state, &snap));
    assert(!state.visible);
    assert(state.has_snapshot);

    /* Menu label flips to Show Darkmatter while hidden. */
    assert(csg_tray_build_menu(&state, items, CSG_TRAY_MENU_MAX, &count));
    assert(strcmp(items[0].label, "Show Darkmatter") == 0);

    /* Calling hide again without an explicit snapshot keeps saved state. */
    assert(csg_tray_hide(&state, NULL));
    assert(!state.visible);

    csg_tray_snapshot_clear(&restored);
    assert(csg_tray_restore(&state, &restored));
    assert(state.visible);
    assert(restored.visible);
    assert(strcmp(restored.conversation_id, "conv-9f31-test") == 0);
    assert(restored.view == CSG_TRAY_VIEW_SETTINGS);
    assert(strcmp(restored.settings_tab, "appearance") == 0);
    assert(strcmp(restored.open_menu_id, "agy-account-menu") == 0);
    assert(!restored.sidebar_open);
    assert(restored.aux_panel_open);
    assert(strcmp(restored.aux_tab_id, "usage") == 0);
    assert(fabs(restored.scroll_chat_top - 482.5) < 1e-6);
    assert(fabs(restored.scroll_sidebar_top - 128.25) < 1e-6);
    assert(fabs(restored.scroll_aux_top - 94.0) < 1e-6);
    assert(fabs(restored.scroll_page_top - 310.75) < 1e-6);
    assert(restored.snapshot_seq == 1u);

    /* Callback-driven click toggle cycle. */
    csg_tray_snapshot_clear(&ctx.capture_source);
    snprintf(ctx.capture_source.conversation_id, sizeof(ctx.capture_source.conversation_id), "conv-cb-77");
    ctx.capture_source.view = CSG_TRAY_VIEW_MCP;
    ctx.capture_source.scroll_chat_top = 912.0;
    ctx.capture_source.scroll_page_top = -5.0; /* clamped to 0.0 */
    csg_tray_set_callbacks(&state, cb_capture, cb_restore, cb_action, &ctx);

    assert(csg_tray_on_click(&state, NULL, NULL));
    assert(!state.visible);
    assert(ctx.capture_calls == 1);

    assert(csg_tray_on_click(&state, NULL, &restored));
    assert(state.visible);
    assert(ctx.restore_calls == 1);
    assert(strcmp(ctx.restored_seen.conversation_id, "conv-cb-77") == 0);
    assert(ctx.restored_seen.view == CSG_TRAY_VIEW_MCP);
    assert(fabs(ctx.restored_seen.scroll_chat_top - 912.0) < 1e-6);
    assert(fabs(ctx.restored_seen.scroll_page_top - 0.0) < 1e-6);

    /* Settings action auto-restores when hidden. */
    assert(csg_tray_hide(&state, &snap));
    assert(!state.visible);
    assert(csg_tray_trigger_action(&state, CSG_TRAY_ACTION_SETTINGS, NULL, &restored));
    assert(state.visible);
    assert(ctx.last_action == CSG_TRAY_ACTION_SETTINGS);
    assert(strcmp(restored.settings_tab, "appearance") == 0);

    /* Quit action sets quit_requested. */
    assert(!state.quit_requested);
    assert(csg_tray_trigger_action(&state, CSG_TRAY_ACTION_QUIT, NULL, NULL));
    assert(state.quit_requested);
    assert(ctx.last_action == CSG_TRAY_ACTION_QUIT);
}

static void test_null_guards(void) {
    csg_tray_state_t state;
    csg_tray_menu_item_t items[2];
    size_t count = 0u;

    assert(!csg_tray_init(NULL, CSG_TRAY_BACKEND_NONE));
    assert(!csg_tray_set_running_agents(NULL, 1u));
    assert(!csg_tray_hide(NULL, NULL));
    assert(!csg_tray_restore(NULL, NULL));
    assert(!csg_tray_toggle(NULL, NULL, NULL));
    assert(!csg_tray_trigger_action(NULL, CSG_TRAY_ACTION_QUIT, NULL, NULL));
    csg_tray_snapshot_clear(NULL);
    csg_tray_set_callbacks(NULL, NULL, NULL, NULL, NULL);

    assert(csg_tray_init(&state, CSG_TRAY_BACKEND_NONE));
    assert(!csg_tray_build_menu(&state, items, 2u, &count));
    assert(!csg_tray_trigger_action(&state, CSG_TRAY_ACTION_NONE, NULL, NULL));
}

int main(void) {
    test_backend_specs();
    test_tooltip_and_views();
    test_menu_and_hide_restore_snapshot();
    test_null_guards();
    printf("csg_test_tray: all checks passed\n");
    return 0;
}
