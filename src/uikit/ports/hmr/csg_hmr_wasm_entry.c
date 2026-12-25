/*
 * Standalone wasm32-wasi reactor entry point for the HMR surface.
 * Compiles with:
 *   zig cc -target wasm32-wasi -mexec-model=reactor -std=c11 -O2 \
 *     -Wall -Wextra -Werror -Wpedantic -DCSG_WASM=1 -Isrc ...
 * Zero heap allocation, zero idle timers.
 */
#include "csg_uikit_hmr.h"

#include <stddef.h>
#include <stdint.h>

#ifdef CSG_WASM
#define CSG_EXPORT __attribute__((visibility("default")))
#else
#define CSG_EXPORT
#endif

static csg_vdom_t            g_hmr_vdom;
static csg_uikit_hmr_state_t g_hmr_state;
static uint8_t               g_hmr_scratch[256];
static uint8_t               g_hmr_snapshot[CSG_UIKIT_HMR_SNAPSHOT_BYTES];
static const char           *g_fallback_reason = "";
static bool                  g_hmr_ready = false;

static size_t cstr_len(const char *s) {
	if (!s) return 0u;
	size_t n = 0u;
	while (s[n] != '\0') n++;
	return n;
}

static void hmr_on_event(void *user, uint16_t node_id, uint16_t handler_id,
                         csg_dom_event_type_t type, const char *payload, size_t len) {
	(void)user;
	(void)node_id;
	(void)payload;
	(void)len;
	if (handler_id == CSG_UIKIT_HMR_EVENT_PING && type == CSG_EV_CLICK) {
		g_hmr_state.ping_count += 1u;
		csg_vdom_mark_dirty(&g_hmr_vdom);
	}
}

CSG_EXPORT uint32_t csg_hmr_wasm_init(void) {
	csg_uikit_hmr_state_init(&g_hmr_state);
	csg_vdom_init(&g_hmr_vdom, hmr_on_event, NULL);
	g_fallback_reason = "";
	g_hmr_ready = true;
	return csg_uikit_hmr_mount(&g_hmr_vdom, csg_uikit_hmr_surface(), &g_hmr_state);
}

CSG_EXPORT uint32_t csg_hmr_wasm_remount(void) {
	if (!g_hmr_ready) return csg_hmr_wasm_init();
	g_hmr_state.generation += 1u;
	return csg_uikit_hmr_mount(&g_hmr_vdom, csg_uikit_hmr_surface(), &g_hmr_state);
}

CSG_EXPORT uint32_t csg_hmr_wasm_rehydrate(uint32_t snapshot_len) {
	csg_vdom_init(&g_hmr_vdom, hmr_on_event, NULL);
	g_hmr_ready = true;
	if (snapshot_len > sizeof(g_hmr_scratch)) snapshot_len = (uint32_t)sizeof(g_hmr_scratch);
	csg_uikit_hmr_rehydrate_result_t res = csg_uikit_hmr_rehydrate(
		&g_hmr_vdom, csg_uikit_hmr_surface(), g_hmr_scratch, (size_t)snapshot_len, &g_hmr_state
	);
	if (res.status != CSG_UIKIT_HMR_REHYDRATE_OK) {
		g_fallback_reason = res.fallback_reason ? res.fallback_reason : "unknown rehydrate error";
		return 0u;
	}
	g_fallback_reason = "";
	return res.patch_len;
}

CSG_EXPORT uint32_t csg_hmr_wasm_dispatch_event(uint16_t node_id, uint8_t event_type, uint32_t payload_len) {
	if (!g_hmr_ready) return 0u;
	if (payload_len > sizeof(g_hmr_scratch)) payload_len = (uint32_t)sizeof(g_hmr_scratch);
	if (!csg_vdom_dispatch_event(&g_hmr_vdom, node_id, (csg_dom_event_type_t)event_type,
	                             (const char *)g_hmr_scratch, (size_t)payload_len)) {
		return 0u;
	}
	if (!g_hmr_vdom.dirty) return 0u;
	return csg_uikit_hmr_mount(&g_hmr_vdom, csg_uikit_hmr_surface(), &g_hmr_state);
}

CSG_EXPORT uint32_t csg_hmr_wasm_snapshot_capture(void) {
	return (uint32_t)csg_uikit_hmr_snapshot_encode(&g_hmr_state, g_hmr_snapshot, sizeof(g_hmr_snapshot));
}

CSG_EXPORT const uint8_t *csg_hmr_wasm_snapshot_ptr(void) {
	return g_hmr_snapshot;
}

CSG_EXPORT uint8_t *csg_hmr_wasm_scratch_ptr(void) {
	return g_hmr_scratch;
}

CSG_EXPORT uint32_t csg_hmr_wasm_scratch_cap(void) {
	return (uint32_t)sizeof(g_hmr_scratch);
}

CSG_EXPORT const uint8_t *csg_hmr_wasm_patch_ptr(void) {
	return g_hmr_vdom.patch_buf;
}

CSG_EXPORT uint32_t csg_hmr_wasm_patch_len(void) {
	return g_hmr_vdom.patch_len;
}

CSG_EXPORT const char *csg_hmr_wasm_fallback_reason_ptr(void) {
	return g_fallback_reason;
}

CSG_EXPORT uint32_t csg_hmr_wasm_fallback_reason_len(void) {
	return (uint32_t)cstr_len(g_fallback_reason);
}

CSG_EXPORT uint32_t csg_hmr_wasm_surface_version(void) {
	return csg_uikit_hmr_surface_version();
}

CSG_EXPORT uint32_t csg_hmr_wasm_alloc_count(void) {
	return (uint32_t)g_hmr_vdom.alloc_count;
}

CSG_EXPORT uint32_t csg_hmr_wasm_node_count(void) {
	return (uint32_t)csg_vdom_front(&g_hmr_vdom)->count;
}

CSG_EXPORT uint32_t csg_hmr_wasm_ping_count(void) {
	return g_hmr_state.ping_count;
}

CSG_EXPORT uint32_t csg_hmr_wasm_generation(void) {
	return g_hmr_state.generation;
}
