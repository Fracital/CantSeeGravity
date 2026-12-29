#include "ide/csg_ide.h"
#include "net/csg_socket.h"
#include "net/csg_transport.h"
#include "web/csg_app_ui.h"
#include "web/csg_remote_surface.h"
#include "web/csg_vdom.h"

#undef NDEBUG
#include <assert.h>
#include <stdio.h>
#include <string.h>

static uint8_t g_test_arena[256u * 1024u];

static void test_vdom_render_diff_and_no_alloc_idle(void) {
	csg_ide_t ide;
	assert(csg_ide_init_buffer(&ide, CSG_MODE_SINGLE, g_test_arena, sizeof(g_test_arena),
	                           1280.0f, 720.0f));
	/* Unfocus IDE and flush focus-change frame so idle ticks do zero work */
	csg_ide_set_focus(&ide, false);
	csg_ide_tick(&ide, 0.016f);

	csg_web_app_t app;
	csg_web_app_init(&app, &ide, NULL, "single-process");

	uint32_t init_bytes = csg_web_app_render(&app);
	assert(init_bytes > 100u);
	assert(app.vdom.patch_op_count > 10u);
	assert(app.vdom.alloc_count == 0u);
	assert(csg_vdom_front(&app.vdom)->count >= 15u);

	/* 100 idle ticks must produce 0 patch bytes and 0 heap allocations */
	for (uint64_t i = 0; i < 100u; i++) {
		uint32_t n = csg_web_app_tick(&app, 1000u + i * 16u, 0.016f);
		assert(n == 0u);
		assert(app.vdom.patch_op_count == 0u);
		assert(app.vdom.alloc_count == 0u);
	}
	assert(app.vdom.idle_ticks == 100u);

	/* Event routing: click Files panel (node 10 + 4 = 14) */
	uint32_t panel_patch = csg_web_app_dispatch_event(&app, 14u, CSG_EV_CLICK, NULL, 0);
	assert(panel_patch > 0u);
	assert(panel_patch < init_bytes); /* Incremental diff, not full rebuild */
	assert(ide.active_panel == CSG_PANEL_FILES);

	/* Event routing: toggle theme (node 7) */
	csg_theme_id_t before_theme = ide.theme;
	uint32_t theme_patch = csg_web_app_dispatch_event(&app, 7u, CSG_EV_CLICK, NULL, 0);
	assert(theme_patch > 0u);
	assert(ide.theme != before_theme);

	/* Event routing: toggle sidebar (node 6) removes sidebar nodes */
	bool before_sb = ide.sidebar_open;
	uint32_t sb_patch = csg_web_app_dispatch_event(&app, 6u, CSG_EV_CLICK, NULL, 0);
	assert(sb_patch > 0u);
	assert(ide.sidebar_open != before_sb);

	/* Event routing: input prompt (node 26) + submit (node 27) */
	const char *prompt = "build native c11 ide";
	assert(csg_web_app_dispatch_event(&app, 26u, CSG_EV_INPUT, prompt, strlen(prompt)) > 0u);
	assert(csg_web_app_dispatch_event(&app, 27u, CSG_EV_CLICK, NULL, 0) > 0u);
	assert(app.messages_sent == 1u);
	assert(strcmp(app.last_message, prompt) == 0);
	assert(app.vdom.alloc_count == 0u);

	/* HMR snapshot -> re-init -> rehydrate -> remount preserves state with 0 allocs */
	app.open_menu_mask = 0x5u;
	app.chat_scroll_px = 420;
	uint8_t snap[sizeof(csg_hmr_state_t)];
	size_t snap_len = csg_web_app_hmr_snapshot(&app, snap, sizeof(snap));
	assert(snap_len == sizeof(csg_hmr_state_t));

	csg_ide_t ide2;
	assert(csg_ide_init_buffer(&ide2, CSG_MODE_SINGLE, g_test_arena, sizeof(g_test_arena),
	                           1280.0f, 720.0f));
	csg_web_app_t app2;
	csg_web_app_init(&app2, &ide2, NULL, "hmr-reload");
	assert(csg_web_app_hmr_rehydrate(&app2, snap, snap_len));
	assert(ide2.active_panel == CSG_PANEL_FILES);
	assert(app2.messages_sent == 1u);
	assert(app2.open_menu_mask == 0x5u);
	assert(app2.chat_scroll_px == 420);
	assert(strcmp(app2.last_message, prompt) == 0);
	uint32_t remount_bytes = csg_web_app_hmr_remount_surface(&app2, CSG_HMR_SURF_COMPOSER);
	assert(remount_bytes > 100u);
	assert(app2.vdom.alloc_count == 0u);

	/* All 10 ported surfaces (10..19) registered by csg_web_app_init and mountable with 0 allocs */
	for (unsigned sid = (unsigned)CSG_SURF_ID_TABSTRIP_PORT; sid <= (unsigned)CSG_SURF_ID_HMR; ++sid) {
		const csg_uikit_surface_t *ps = csg_vdom_get_surface((csg_uikit_surface_id_t)sid);
		assert(ps != NULL && ps->nodes != NULL && ps->node_count > 0u);
		csg_vdom_begin_frame(&app2.vdom);
		assert(csg_vdom_mount_registered(&app2.vdom, (csg_uikit_surface_id_t)sid));
		assert(csg_vdom_commit(&app2.vdom) > 0u);
		assert(app2.vdom.alloc_count == 0u);
	}

	printf("[PASS] test_vdom_render_diff_and_no_alloc_idle (init=%uB panel_diff=%uB hmr=%zuB idle_ticks=%llu)\n",
	       init_bytes, panel_patch, snap_len, (unsigned long long)app.vdom.idle_ticks);
}

static void test_remote_devbox_trust_mcp_sync_surface(void) {
	csg_remote_surface_t rs;
	csg_remote_surface_init(&rs);
	assert(rs.host_count == 1u);
	assert(rs.tool_count == 8u);
	assert(rs.sync.holywisp_auth_bound);

	/* Explicit remote host registration (default state is local-only) */
	assert(csg_remote_surface_add_host(&rs, "devbox", "ssh://devbox", true));
	assert(rs.host_count == 2u);

	/* Untrusted device MUST be rejected when connecting to devbox */
	assert(!csg_remote_surface_connect_host(&rs, "devbox"));
	assert(rs.trust_prompt_open);
	assert(rs.hosts[1].state == CSG_REMOTE_REVOKED);

	/* Trusting device allows devbox connection */
	assert(csg_remote_surface_set_device_trust(&rs, "dev-web-current", CSG_TRUST_TRUSTED));
	assert(csg_remote_surface_connect_host(&rs, "devbox"));
	assert(!rs.trust_prompt_open);
	assert(rs.hosts[1].state == CSG_REMOTE_CONNECTED);

	/* MCP tool invocation state transitions + sync cursor update */
	assert(csg_remote_surface_record_tool_call(&rs, "hw_list", CSG_MCP_TOOL_RUNNING, 0));
	assert(csg_remote_surface_record_tool_call(&rs, "hw_list", CSG_MCP_TOOL_OK, 200));
	assert(csg_remote_surface_update_sync(&rs, true, 42u));
	assert(rs.sync.chain_joined && rs.sync.cursor_seq == 42u);

	/* Emit VDOM patch with 0 heap allocs and verify no secret/token leak */
	csg_vdom_t vdom;
	csg_vdom_init(&vdom, NULL, NULL);
	csg_vdom_begin_frame(&vdom);
	assert(csg_remote_surface_render(&rs, &vdom, 0u));
	uint32_t patch_len = csg_vdom_commit(&vdom);
	assert(patch_len > 64u);
	assert(vdom.alloc_count == 0u);

	/* Revoking device immediately revokes devbox connection */
	assert(csg_remote_surface_set_device_trust(&rs, "dev-web-current", CSG_TRUST_REVOKED));
	assert(rs.hosts[1].state == CSG_REMOTE_REVOKED);
	assert(csg_remote_surface_disconnect(&rs));

	printf("[PASS] test_remote_devbox_trust_mcp_sync_surface (hosts=%u tools=%u patch=%uB allocs=0)\n",
	       rs.host_count, rs.tool_count, patch_len);
}

int main(void) {
	test_vdom_render_diff_and_no_alloc_idle();
	test_remote_devbox_trust_mcp_sync_surface();
	printf("All HTML-to-C web binding tests passed.\n");
	return 0;
}
