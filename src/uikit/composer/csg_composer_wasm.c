/*
 * Minimal WASM reactor bridge exposing the real C snow engine (src/snow/csg_snow.c)
 * bound to the composer descriptor (src/uikit/composer/csg_uikit_composer.c).
 *
 * Zero heap allocation, zero idle timers. Produces interleaved [x, y, radius, alpha]
 * floats via csg_snow_pack_vertices() for zero-copy Float32Array upload to Canvas2D/WebGL.
 */

#include "csg_uikit_composer.h"

#include <stdbool.h>
#include <stdint.h>

#ifdef CSG_WASM
#define CSG_COMPOSER_EXPORT __attribute__((visibility("default")))
#else
#define CSG_COMPOSER_EXPORT
#endif

static csg_snow_state_t g_composer_snow;
static float            g_composer_snow_xyra[CSG_SNOW_MAX_FLAKES * 4u];
static float            g_composer_snow_puffs_xyra[CSG_SNOW_MAX_PUFFS * 4u];
static bool             g_composer_snow_ready = false;

CSG_COMPOSER_EXPORT uint32_t csg_composer_snow_init(uint32_t theme_id, uint32_t seed) {
	csg_theme_id_t theme = (theme_id < (uint32_t)CSG_THEME_COUNT)
	                           ? (csg_theme_id_t)theme_id
	                           : CSG_THEME_SNOW;
	csg_uikit_composer_snow_bind(&g_composer_snow, theme, seed);
	g_composer_snow_ready = true;
	return g_composer_snow.enabled ? 1u : 0u;
}

CSG_COMPOSER_EXPORT void csg_composer_snow_resize(float x, float y, float w, float h, float fall_zone_h) {
	if (!g_composer_snow_ready) {
		return;
	}
	csg_snow_rect_t r = { x, y, w, h };
	csg_snow_resize(&g_composer_snow, r, fall_zone_h);
}

CSG_COMPOSER_EXPORT uint32_t csg_composer_snow_step(float dt_sec) {
	if (!g_composer_snow_ready) {
		return 0u;
	}
	return csg_snow_step(&g_composer_snow, dt_sec) ? 1u : 0u;
}

CSG_COMPOSER_EXPORT uint32_t csg_composer_snow_pack_vertices(void) {
	if (!g_composer_snow_ready) {
		return 0u;
	}
	return csg_uikit_composer_snow_pack(&g_composer_snow, g_composer_snow_xyra, CSG_SNOW_MAX_FLAKES);
}

CSG_COMPOSER_EXPORT const float *csg_composer_snow_vertices_ptr(void) {
	return g_composer_snow_xyra;
}

CSG_COMPOSER_EXPORT const float *csg_composer_snow_drift_ptr(void) {
	return g_composer_snow.drift_height;
}

CSG_COMPOSER_EXPORT const float *csg_composer_snow_corner_profile_ptr(void) {
	return g_composer_snow.corner_profile;
}

CSG_COMPOSER_EXPORT uint32_t csg_composer_snow_drift_bins(void) {
	return CSG_SNOW_DRIFT_BINS;
}

CSG_COMPOSER_EXPORT void csg_composer_snow_puff(uint32_t count, float retain_factor) {
	if (!g_composer_snow_ready) {
		return;
	}
	csg_snow_puff(&g_composer_snow, count, retain_factor, false);
}

CSG_COMPOSER_EXPORT uint32_t csg_composer_snow_pack_puffs(void) {
	if (!g_composer_snow_ready) {
		return 0u;
	}
	return csg_snow_pack_puffs(&g_composer_snow, g_composer_snow_puffs_xyra, CSG_SNOW_MAX_PUFFS);
}

CSG_COMPOSER_EXPORT const float *csg_composer_snow_puffs_ptr(void) {
	return g_composer_snow_puffs_xyra;
}

CSG_COMPOSER_EXPORT uint32_t csg_composer_snow_set_theme(uint32_t theme_id) {
	if (!g_composer_snow_ready || theme_id >= (uint32_t)CSG_THEME_COUNT) {
		return 0u;
	}
	csg_uikit_composer_snow_set_theme(&g_composer_snow, (csg_theme_id_t)theme_id);
	return g_composer_snow.enabled ? 1u : 0u;
}

CSG_COMPOSER_EXPORT void csg_composer_snow_set_enabled(uint32_t enabled) {
	if (!g_composer_snow_ready) {
		return;
	}
	csg_snow_set_enabled(&g_composer_snow, enabled != 0u);
}

CSG_COMPOSER_EXPORT void csg_composer_snow_set_idle(uint32_t paused_idle) {
	if (!g_composer_snow_ready) {
		return;
	}
	csg_snow_set_idle(&g_composer_snow, paused_idle != 0u);
}

CSG_COMPOSER_EXPORT void csg_composer_snow_set_hat(uint32_t enabled) {
	if (!g_composer_snow_ready) {
		return;
	}
	csg_uikit_composer_snow_set_hat(&g_composer_snow, enabled != 0u);
}

CSG_COMPOSER_EXPORT uint32_t csg_composer_snow_hat_enabled(void) {
	return (g_composer_snow_ready && g_composer_snow.seasonal_hat) ? 1u : 0u;
}

CSG_COMPOSER_EXPORT uint32_t csg_composer_snow_is_enabled(void) {
	return (g_composer_snow_ready && g_composer_snow.enabled) ? 1u : 0u;
}

CSG_COMPOSER_EXPORT uint32_t csg_composer_descriptor_node_count(void) {
	return (uint32_t)csg_uikit_composer_surface()->node_count;
}

CSG_COMPOSER_EXPORT uint32_t csg_composer_show_scope_header(uint32_t view_kind, uint32_t has_active_conv) {
	return csg_uikit_composer_show_scope_header((csg_composer_view_kind_t)view_kind, has_active_conv != 0u) ? 1u : 0u;
}
