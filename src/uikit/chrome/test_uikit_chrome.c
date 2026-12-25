#undef NDEBUG
#include "uikit/chrome/csg_uikit_chrome.h"
#include "web/csg_vdom.h"

#include <assert.h>
#include <math.h>
#include <stdio.h>
#include <string.h>

static int assert_f(const char *name, float got, float want) {
	if (fabsf(got - want) > 0.05f) {
		fprintf(stderr, "FAIL %s: got %.2f want %.2f\n", name, (double)got, (double)want);
		return 1;
	}
	return 0;
}

int main(void) {
	const csg_uikit_surface_t *s = csg_uikit_chrome_surface();
	assert(s != NULL);
	assert(strcmp(s->name, "chrome") == 0);
	assert(s->node_count == 86u);
	assert(s->token_count == 25u);
	assert(s->event_count == 22u);

	/* Verify exact live 1829x983 rects aligned 1:1 with web/ui/chrome/index.html */
	const csg_uikit_node_t *tl = csg_uikit_chrome_find_node(CSG_CHROME_NODE_TOP_LEFT_CLUSTER);
	assert(tl != NULL);
	assert(!assert_f("top_left.w", tl->w, 162.88f));
	assert(!assert_f("top_left.h", tl->h, 40.0f));

	const csg_uikit_node_t *sb_btn = csg_uikit_chrome_find_node(CSG_CHROME_NODE_BTN_SIDEBAR_TOGGLE);
	assert(sb_btn != NULL);
	assert(!assert_f("sidebar_toggle.x", sb_btn->x, 102.88f));
	assert(!assert_f("sidebar_toggle.y", sb_btn->y, 6.0f));
	assert(!assert_f("sidebar_toggle.w", sb_btn->w, 28.0f));
	assert(sb_btn->event_id == CSG_CHROME_EV_TOGGLE_SIDEBAR);

	const csg_uikit_node_t *aux_btn = csg_uikit_chrome_find_node(CSG_CHROME_NODE_BTN_AUX_TOGGLE);
	assert(aux_btn != NULL);
	assert(!assert_f("aux_toggle.x", aux_btn->x, 1695.0f));
	assert(!assert_f("aux_toggle.y", aux_btn->y, 6.0f));
	assert(aux_btn->event_id == CSG_CHROME_EV_TOGGLE_AUX_PANEL);

	const csg_uikit_node_t *more_btn = csg_uikit_chrome_find_node(CSG_CHROME_NODE_BTN_MORE_ACTIONS);
	assert(more_btn != NULL);
	assert(!assert_f("more_actions.x", more_btn->x, 1616.0f));
	assert(!assert_f("more_actions.y", more_btn->y, 6.0f));

	const csg_uikit_node_t *win_ctrl = csg_uikit_chrome_find_node(CSG_CHROME_NODE_CUSTOM_WIN_CONTROLS);
	assert(win_ctrl != NULL);
	assert(!assert_f("custom_window_controls.x", win_ctrl->x, 1733.0f));
	assert(!assert_f("custom_window_controls.w", win_ctrl->w, 96.0f));

	/* Verify circular PWA install button sits immediately left of window controls without shifting them */
	const csg_uikit_node_t *pwa_btn = csg_uikit_chrome_find_node(CSG_CHROME_NODE_PWA_INSTALL_BTN);
	assert(pwa_btn != NULL);
	assert(!assert_f("pwa_install.x", pwa_btn->x, 1697.0f));
	assert(!assert_f("pwa_install.y", pwa_btn->y, 5.0f));
	assert(!assert_f("pwa_install.w", pwa_btn->w, 30.0f));
	assert(!assert_f("pwa_install.h", pwa_btn->h, 30.0f));
	assert(pwa_btn->x + pwa_btn->w < win_ctrl->x);
	assert(pwa_btn->event_id == CSG_CHROME_EV_PWA_INSTALL);

	/* Verify tokens match parity/css/custom_properties.json & compiled_tailwind.css */
	const char *close_tok = csg_uikit_chrome_find_token("--color-window-close");
	assert(close_tok != NULL && strcmp(close_tok, "#c42b1c") == 0);
	const char *bg_tok = csg_uikit_chrome_find_token("--background");
	assert(bg_tok != NULL && strcmp(bg_tok, "#070708") == 0);
	const char *scw_tok = csg_uikit_chrome_find_token("--static-cluster-width");
	assert(scw_tok != NULL && strcmp(scw_tok, "168px") == 0);

	/* Verify IPC channel table covers 13 chrome + 12 multi-monitor channels = 25 */
	size_t ipc_count = 0;
	const csg_chrome_ipc_channel_t *ipc = csg_uikit_chrome_ipc_table(&ipc_count);
	assert(ipc != NULL && ipc_count == 25u);

	/* Verify every node parent_id exists in the tree */
	for (size_t i = 0; i < s->node_count; i++) {
		uint16_t pid = s->nodes[i].parent_id;
		if (pid != 0) {
			assert(csg_uikit_chrome_find_node(pid) != NULL);
		}
	}

	/* Verify windowState.js resolution & cascading */
	const csg_window_rect_t displays[2] = {
		{ 0, 0, 1920, 1080 },
		{ 1920, 0, 1920, 1080 }
	};
	csg_window_state_t offscreen = { true, 5000, 5000, 1400, 900, false, false };
	csg_window_state_t resolved = csg_window_state_resolve(offscreen, displays, 2);
	assert(!resolved.has_coords);
	assert(resolved.width == 1400 && resolved.height == 900);

	csg_window_state_t base = { true, 100, 100, 1200, 800, true, false };
	csg_window_state_t cascaded = csg_window_state_cascade(base, &displays[0]);
	assert(cascaded.x == 128 && cascaded.y == 128);
	assert(!cascaded.is_maximized);

	/* Verify hubZoom.js step & remote clamp */
	float z1 = csg_hub_zoom_step(0.0f, CSG_ZOOM_IN, true);
	assert(!assert_f("zoom_in", z1, 0.5f));
	float z2 = csg_hub_zoom_step(z1, CSG_ZOOM_RESET, true);
	assert(!assert_f("zoom_reset", z2, 0.0f));
	float zmax = csg_hub_zoom_step(20.0f, CSG_ZOOM_IN, true);
	assert(zmax <= 8.83f);

	/* Verify multi-monitor rebalance with pinned panes */
	const csg_mm_pin_t pins[4] = {
		CSG_MM_PIN_PRIMARY,
		CSG_MM_PIN_NONE,
		CSG_MM_PIN_NONE,
		CSG_MM_PIN_SECONDARY
	};
	uint8_t sides[4] = { 0 };
	csg_mm_rebalance_result_t mm = csg_multimonitor_rebalance(pins, 4, sides);
	assert(mm.primary_count == 2u && mm.secondary_count == 2u);
	assert(sides[0] == 0u && sides[3] == 1u);

	/* Mount into csg_vdom_t and verify zero heap allocations & zero idle bytes */
	csg_vdom_t vdom;
	csg_vdom_init(&vdom, NULL, NULL);
	csg_vdom_begin_frame(&vdom);
	csg_vdom_mount_surface(&vdom, s);
	uint32_t patch_bytes = csg_vdom_commit(&vdom);
	assert(patch_bytes > 0u);
	assert(vdom.alloc_count == 0u);

	uint32_t idle_bytes = csg_vdom_idle_tick(&vdom);
	assert(idle_bytes == 0u);
	assert(vdom.alloc_count == 0u);

	printf("PASS test_uikit_chrome nodes=%zu tokens=%zu events=%zu ipc=%zu patch_bytes=%u allocs=%llu\n",
	       s->node_count, s->token_count, s->event_count, ipc_count, patch_bytes,
	       (unsigned long long)vdom.alloc_count);
	return 0;
}
