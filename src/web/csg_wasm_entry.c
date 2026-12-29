/*
 * WebAssembly entry point for CantSeeGravity (HTML-to-C VDOM + C11 IDE + UDP/Web transport).
 * Compiles cleanly with `zig cc -target wasm32-wasi -mexec-model=reactor -DCSG_WASM=1`.
 */
#include "csg_app_ui.h"
#include "csg_ports_registry.h"
#include "../ide/csg_ide.h"
#include "../net/csg_socket.h"
#include "../net/csg_transport.h"
#include "../qr/csg_qr_core.h"

#include <stddef.h>
#include <stdint.h>

#ifdef CSG_WASM
#define CSG_EXPORT __attribute__((visibility("default")))
#else
#define CSG_EXPORT
#endif

static uint8_t          g_ide_arena[256u * 1024u];
static csg_ide_t        g_ide;
static csg_web_sock_t   g_web_sock;
static csg_socket_t     g_sock;
static csg_transport_t  g_transport;
static csg_web_app_t    g_app;
static uint8_t          g_scratch[4096u];
static uint8_t          g_slot_patch_buf[CSG_VDOM_PATCH_CAP];
static uint32_t         g_slot_patch_len = 0u;
static csg_qr_matrix_t  g_qr_matrix;
static bool             g_initialized = false;
static bool             g_ports_registered = false;

CSG_EXPORT uint32_t csg_wasm_init(float viewport_w, float viewport_h) {
	csg_set_mock_clock_ms(1u);
	csg_ide_init_buffer(&g_ide, CSG_MODE_CLIENT, g_ide_arena, sizeof(g_ide_arena),
	                    viewport_w > 0 ? viewport_w : 1280.0f,
	                    viewport_h > 0 ? viewport_h : 720.0f);
	csg_socket_init_web(&g_sock, &g_web_sock, CSG_WEB_BACKEND_WEBTRANSPORT, 1u);
	csg_transport_init(&g_transport, &g_sock, CSG_ROLE_CLIENT, 0xA1B2C3D4E5F60708ULL);
	csg_web_app_init(&g_app, &g_ide, &g_transport, "webtransport/webrtc/ws");
	g_initialized = true;
	return csg_web_app_render(&g_app);
}

CSG_EXPORT uint32_t csg_wasm_tick(uint32_t now_ms, float dt_sec) {
	if (!g_initialized) return 0;
	return csg_web_app_tick(&g_app, (uint64_t)now_ms, dt_sec);
}

CSG_EXPORT uint32_t csg_wasm_dispatch_event(uint16_t node_id, uint8_t event_type, uint32_t payload_len) {
	if (!g_initialized) return 0;
	if (payload_len > sizeof(g_scratch)) payload_len = sizeof(g_scratch);
	return csg_web_app_dispatch_event(&g_app, node_id, (csg_dom_event_type_t)event_type,
	                                  (const char *)g_scratch, (size_t)payload_len);
}

CSG_EXPORT const uint8_t *csg_wasm_patch_ptr(void) {
	return g_app.vdom.patch_buf;
}

CSG_EXPORT uint32_t csg_wasm_patch_len(void) {
	return g_app.vdom.patch_len;
}

CSG_EXPORT uint8_t *csg_wasm_scratch_ptr(void) {
	return g_scratch;
}

CSG_EXPORT uint32_t csg_wasm_scratch_cap(void) {
	return (uint32_t)sizeof(g_scratch);
}

CSG_EXPORT uint32_t csg_wasm_net_connect(uint32_t peer_id) {
	if (!g_initialized) return 0;
	csg_addr_t srv = csg_addr_web(peer_id);
	return (csg_transport_connect(&g_transport, &srv) == CSG_OK) ? 1u : 0u;
}

CSG_EXPORT uint32_t csg_wasm_net_rx(uint32_t len) {
	if (!g_initialized || len == 0 || len > sizeof(g_scratch)) return 0;
	return csg_web_sock_push_rx(&g_web_sock, g_scratch, (size_t)len) ? 1u : 0u;
}

CSG_EXPORT uint32_t csg_wasm_net_tx_poll(void) {
	if (!g_initialized) return 0;
	int n = csg_web_sock_pop_tx(&g_web_sock, g_scratch, sizeof(g_scratch));
	return (n > 0) ? (uint32_t)n : 0u;
}

CSG_EXPORT uint32_t csg_wasm_alloc_count(void) {
	return (uint32_t)g_app.vdom.alloc_count;
}

CSG_EXPORT uint32_t csg_wasm_active_panel(void) {
	return (uint32_t)g_ide.active_panel;
}

CSG_EXPORT uint32_t csg_wasm_dom_node_count(void) {
	return (uint32_t)csg_vdom_front(&g_app.vdom)->count;
}

CSG_EXPORT uint32_t csg_wasm_idle_ticks(void) {
	return (uint32_t)g_app.vdom.idle_ticks;
}

CSG_EXPORT uint32_t csg_wasm_hmr_snapshot(void) {
	if (!g_initialized) return 0;
	return (uint32_t)csg_web_app_hmr_snapshot(&g_app, g_scratch, sizeof(g_scratch));
}

CSG_EXPORT uint32_t csg_wasm_hmr_rehydrate(uint32_t len) {
	if (!g_initialized || len == 0 || len > sizeof(g_scratch)) return 0;
	if (!csg_web_app_hmr_rehydrate(&g_app, g_scratch, (size_t)len)) return 0;
	return csg_web_app_render(&g_app);
}

CSG_EXPORT uint32_t csg_wasm_hmr_remount_surface(uint16_t surface_id) {
	if (!g_initialized) return 0;
	return csg_web_app_hmr_remount_surface(&g_app, surface_id);
}

CSG_EXPORT uint32_t csg_wasm_registered_port_count(void) {
	uint32_t count = 0u;
	for (unsigned id = (unsigned)CSG_SURF_ID_TABSTRIP_PORT; id <= (unsigned)CSG_SURF_ID_HMR; ++id) {
		if (csg_vdom_get_surface((csg_uikit_surface_id_t)id) != NULL) count++;
	}
	return count;
}

CSG_EXPORT uint32_t csg_wasm_mount_port(uint16_t surface_id) {
	if (!g_initialized) return 0;
	csg_vdom_begin_frame(&g_app.vdom);
	if (!csg_vdom_mount_registered(&g_app.vdom, (csg_uikit_surface_id_t)surface_id)) return 0;
	return csg_vdom_commit(&g_app.vdom);
}

/* Isolated slot mount: emits a standalone CLEAR_ROOT + full surface stream
 * into g_slot_patch_buf without mutating the global g_app.vdom trees. */
CSG_EXPORT uint32_t csg_wasm_mount_surface_slot(uint16_t surface_id) {
	if (!g_initialized && !g_ports_registered) {
		(void)csg_web_register_all_ports();
		g_ports_registered = true;
	}
	const csg_uikit_surface_t *surf = csg_vdom_get_surface((csg_uikit_surface_id_t)surface_id);
	if (!surf) {
		g_slot_patch_len = 0u;
		return 0u;
	}
	g_slot_patch_len = csg_vdom_emit_surface_isolated(
	    surf, g_slot_patch_buf, (uint32_t)sizeof(g_slot_patch_buf));
	return g_slot_patch_len;
}

CSG_EXPORT const uint8_t *csg_wasm_slot_patch_ptr(void) {
	return g_slot_patch_buf;
}

CSG_EXPORT uint32_t csg_wasm_slot_patch_len(void) {
	return g_slot_patch_len;
}

CSG_EXPORT uint32_t csg_wasm_qr_encode(uint32_t payload_len, uint8_t ecc, uint8_t center_brand_hole) {
	if (payload_len == 0u || payload_len > sizeof(g_scratch)) return 0u;
	csg_qr_ecc_t level = (ecc <= (uint8_t)CSG_QR_ECC_H) ? (csg_qr_ecc_t)ecc : CSG_QR_ECC_H;
	if (!csg_qr_core_encode(g_scratch, (size_t)payload_len, level, center_brand_hole != 0u, &g_qr_matrix)) {
		return 0u;
	}
	return (uint32_t)g_qr_matrix.size;
}

CSG_EXPORT const uint8_t *csg_wasm_qr_modules_ptr(void) {
	return g_qr_matrix.modules;
}

CSG_EXPORT uint32_t csg_wasm_qr_version(void) {
	return (uint32_t)g_qr_matrix.version;
}

CSG_EXPORT uint32_t csg_wasm_qr_mask(void) {
	return (uint32_t)g_qr_matrix.mask;
}

CSG_EXPORT uint32_t csg_wasm_qr_has_mark(void) {
	return g_qr_matrix.has_center_hole ? 1u : 0u;
}

CSG_EXPORT uint32_t csg_wasm_qr_hole_size(void) {
	return (uint32_t)g_qr_matrix.hole_size;
}
