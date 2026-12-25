#include "uikit/ipc/csg_uikit_ipc.h"
#include "web/csg_vdom.h"

#include <stdio.h>
#include <string.h>

int main(void) {
	const csg_uikit_surface_t *s = csg_uikit_ipc_surface();
	if (!s || strcmp(s->name, "ipc") != 0) {
		fprintf(stderr, "FAIL surface name\n");
		return 1;
	}
	if (s->node_count != 26u || s->token_count == 0u || s->event_count != 10u) {
		fprintf(stderr, "FAIL counts: nodes=%zu tokens=%zu events=%zu\n",
		        s->node_count, s->token_count, s->event_count);
		return 1;
	}

	/* Verify every node parent_id exists in the tree */
	for (size_t i = 0; i < s->node_count; i++) {
		uint16_t pid = s->nodes[i].parent_id;
		if (pid != 0 && csg_uikit_ipc_find_node(pid) == NULL) {
			fprintf(stderr, "FAIL dangling parent_id=%u on node=%u\n", pid, s->nodes[i].id);
			return 1;
		}
	}

	/* Verify captured CSS tokens from parity/css/custom_properties.json */
	const char *card = csg_uikit_ipc_find_token("--card");
	const char *primary = csg_uikit_ipc_find_token("--primary");
	const char *ease = csg_uikit_ipc_find_token("--ease-expo-out");
	if (!card || strcmp(card, "#131317") != 0 ||
	    !primary || strcmp(primary, "#2F71E3") != 0 ||
	    !ease || strcmp(ease, "cubic-bezier(0.16, 1, 0.3, 1)") != 0) {
		fprintf(stderr, "FAIL token values\n");
		return 1;
	}

	/* Verify preload globals (ipc-storage-0001..0009) */
	size_t pg_count = 0;
	const csg_ipc_preload_global_t *pgs = csg_uikit_ipc_preload_globals(&pg_count);
	if (!pgs || pg_count != 9u) {
		fprintf(stderr, "FAIL preload_globals count=%zu\n", pg_count);
		return 1;
	}

	/* Verify Electron IPC channel table & dangling preload count */
	size_t ch_count = 0;
	const csg_ipc_channel_desc_t *chs = csg_uikit_ipc_channels(&ch_count);
	if (!chs || ch_count < 99u) {
		fprintf(stderr, "FAIL channels count=%zu\n", ch_count);
		return 1;
	}
	const csg_ipc_channel_desc_t *notif = csg_uikit_ipc_find_channel("notification:send");
	const csg_ipc_channel_desc_t *mic = csg_uikit_ipc_find_channel("mic:get-access-status");
	const csg_ipc_channel_desc_t *stor = csg_uikit_ipc_find_channel("storage:update-items");
	if (!notif || !notif->electron_has_handler ||
	    !mic || !mic->electron_has_handler ||
	    !stor || !stor->electron_has_handler) {
		fprintf(stderr, "FAIL core IPC channels lookup\n");
		return 1;
	}

	size_t dangling = csg_uikit_ipc_count_dangling_preload();
	if (dangling != 11u) {
		fprintf(stderr, "FAIL expected 11 dangling preload channels, got %zu\n", dangling);
		return 1;
	}

	/* Verify all 49 entries from parity/reverse/js_analysis/ipc_channels.json are audited */
	size_t b49_count = 0;
	const csg_ipc_bundle_token_t *b49 = csg_uikit_ipc_bundle_tokens(&b49_count);
	if (!b49 || b49_count != 49u) {
		fprintf(stderr, "FAIL bundle_49 count=%zu\n", b49_count);
		return 1;
	}
	for (size_t i = 0; i < b49_count; i++) {
		if (b49[i].is_real_ipc_channel) {
			fprintf(stderr, "FAIL bundle_49[%zu] unexpectedly marked real IPC\n", i);
			return 1;
		}
	}

	/* Verify all 10 routes from parity/reverse/js_analysis/routes.json */
	size_t route_count = 0;
	const char *const *routes = csg_uikit_ipc_routes(&route_count);
	if (!routes || route_count != 10u) {
		fprintf(stderr, "FAIL routes count=%zu\n", route_count);
		return 1;
	}

	/* Mount into csg_vdom_t and verify zero heap allocations + zero idle patch bytes */
	csg_vdom_t vdom;
	csg_vdom_init(&vdom, NULL, NULL);
	csg_vdom_begin_frame(&vdom);
	csg_vdom_mount_surface(&vdom, s);
	uint32_t patch_bytes = csg_vdom_commit(&vdom);
	if (patch_bytes == 0u || vdom.alloc_count != 0u) {
		fprintf(stderr, "FAIL mount: patch_bytes=%u allocs=%llu\n",
		        patch_bytes, (unsigned long long)vdom.alloc_count);
		return 1;
	}
	uint32_t idle_bytes = csg_vdom_idle_tick(&vdom);
	if (idle_bytes != 0u || vdom.alloc_count != 0u) {
		fprintf(stderr, "FAIL idle: idle_bytes=%u allocs=%llu\n",
		        idle_bytes, (unsigned long long)vdom.alloc_count);
		return 1;
	}

	/* Exercise zero-alloc C11 IPC runtime dispatcher across core + dangling + host-only channels */
	csg_ipc_runtime_t rt;
	csg_ipc_runtime_init(&rt);
	char out[256];
	if (csg_ipc_dispatch(&rt, "storage:update-items", "jetski.developer.customFlagOverrides", "{\"a\":1}", out, sizeof(out)) != CSG_IPC_RC_OK) {
		fprintf(stderr, "FAIL storage:update-items\n");
		return 1;
	}
	const char *sv = csg_ipc_storage_get(&rt, "jetski.developer.customFlagOverrides");
	if (!sv || strcmp(sv, "{\"a\":1}") != 0) {
		fprintf(stderr, "FAIL storage_get\n");
		return 1;
	}
	if (csg_ipc_dispatch(&rt, "notification:send", "Build", "Done", out, sizeof(out)) != CSG_IPC_RC_OK ||
	    rt.notification_count != 1u) {
		fprintf(stderr, "FAIL notification:send\n");
		return 1;
	}
	if (csg_ipc_dispatch(&rt, "mic:request-access", NULL, "granted", out, sizeof(out)) != CSG_IPC_RC_OK ||
	    strcmp(out, "granted") != 0) {
		fprintf(stderr, "FAIL mic:request-access\n");
		return 1;
	}
	if (csg_ipc_dispatch(&rt, "agent:update-active-count", NULL, "3", out, sizeof(out)) != CSG_IPC_RC_OK ||
	    rt.active_agent_count != 3u) {
		fprintf(stderr, "FAIL agent:update-active-count\n");
		return 1;
	}
	if (csg_ipc_dispatch(&rt, "deep-link", NULL, "antigravity://open?id=1", out, sizeof(out)) != CSG_IPC_RC_OK ||
	    csg_ipc_dispatch(&rt, "deep-link:get-stored", NULL, NULL, out, sizeof(out)) != CSG_IPC_RC_OK ||
	    strcmp(out, "antigravity://open?id=1") != 0) {
		fprintf(stderr, "FAIL deep-link\n");
		return 1;
	}
	if (csg_ipc_dispatch(&rt, "shell:open-external", NULL, "https://antigravity.google", out, sizeof(out)) != CSG_IPC_RC_OK ||
	    rt.external_opened != 1u) {
		fprintf(stderr, "FAIL shell:open-external\n");
		return 1;
	}
	if (csg_ipc_dispatch(&rt, "agy-browser:open", NULL, NULL, out, sizeof(out)) != CSG_IPC_RC_ERR_DANGLING) {
		fprintf(stderr, "FAIL dangling channel detection\n");
		return 1;
	}
	if (csg_ipc_dispatch(&rt, "webview:get-memory-usage", NULL, NULL, out, sizeof(out)) != CSG_IPC_RC_ERR_HOST_ONLY) {
		fprintf(stderr, "FAIL host-only channel detection\n");
		return 1;
	}
	if (csg_ipc_dispatch(&rt, "nonexistent:channel", NULL, NULL, out, sizeof(out)) != CSG_IPC_RC_ERR_UNKNOWN_CH) {
		fprintf(stderr, "FAIL unknown channel detection\n");
		return 1;
	}

	printf("PASS test_uikit_ipc nodes=%zu tokens=%zu events=%zu channels=%zu dangling=%zu "
	       "bundle49=%zu routes=%zu dispatched=%u patch_bytes=%u allocs=%llu\n",
	       s->node_count, s->token_count, s->event_count, ch_count, dangling,
	       b49_count, route_count, rt.dispatched_count, patch_bytes,
	       (unsigned long long)vdom.alloc_count);
	return 0;
}
