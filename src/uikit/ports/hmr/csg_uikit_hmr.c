#include "csg_uikit_hmr.h"

#include <string.h>

#include "csg_uikit_hmr_data.inc"

static const csg_uikit_surface_t k_hmr_surface = {
	.name        = "hmr",
	.nodes       = k_hmr_surface_nodes,
	.node_count  = sizeof(k_hmr_surface_nodes) / sizeof(k_hmr_surface_nodes[0]),
	.tokens      = k_hmr_surface_tokens,
	.token_count = sizeof(k_hmr_surface_tokens) / sizeof(k_hmr_surface_tokens[0]),
	.events      = k_hmr_surface_events,
	.event_count = sizeof(k_hmr_surface_events) / sizeof(k_hmr_surface_events[0])
};

static void put_be32(uint8_t *p, uint32_t v) {
	p[0] = (uint8_t)((v >> 24) & 0xFFu);
	p[1] = (uint8_t)((v >> 16) & 0xFFu);
	p[2] = (uint8_t)((v >> 8) & 0xFFu);
	p[3] = (uint8_t)(v & 0xFFu);
}

static uint32_t get_be32(const uint8_t *p) {
	return ((uint32_t)p[0] << 24) |
	       ((uint32_t)p[1] << 16) |
	       ((uint32_t)p[2] << 8) |
	       (uint32_t)p[3];
}

static size_t fmt_u32(char *dst, size_t cap, uint32_t v) {
	char tmp[16];
	size_t n = 0;
	if (v == 0u) {
		tmp[n++] = '0';
	} else {
		while (v > 0u && n < sizeof(tmp)) {
			tmp[n++] = (char)('0' + (v % 10u));
			v /= 10u;
		}
	}
	size_t out = 0;
	while (n > 0u && out + 1u < cap) {
		dst[out++] = tmp[--n];
	}
	if (cap > 0u) dst[out] = '\0';
	return out;
}

static void append_str(char *dst, size_t cap, const char *src) {
	size_t len = 0;
	while (len < cap && dst[len] != '\0') len++;
	size_t i = 0;
	while (src && src[i] != '\0' && len + 1u < cap) {
		dst[len++] = src[i++];
	}
	if (len < cap) dst[len] = '\0';
}

const csg_uikit_surface_t *csg_uikit_hmr_surface(void) {
	return &k_hmr_surface;
}

uint32_t csg_uikit_hmr_surface_version(void) {
	return CSG_UIKIT_HMR_SURFACE_VERSION;
}

void csg_uikit_hmr_state_init(csg_uikit_hmr_state_t *state) {
	if (!state) return;
	memset(state, 0, sizeof(*state));
	state->sidebar_open = 1u;
}

size_t csg_uikit_hmr_snapshot_encode(const csg_uikit_hmr_state_t *state,
                                     uint8_t *dst, size_t cap) {
	if (!state || !dst || cap < CSG_UIKIT_HMR_SNAPSHOT_BYTES) return 0u;
	put_be32(dst + 0, CSG_UIKIT_HMR_SNAPSHOT_MAGIC);
	put_be32(dst + 4, CSG_UIKIT_HMR_SNAPSHOT_VERSION);
	put_be32(dst + 8, state->generation);
	put_be32(dst + 12, state->ping_count);
	put_be32(dst + 16, state->chat_scroll_top);
	put_be32(dst + 20, state->open_menu_id);
	put_be32(dst + 24, state->model_index);
	dst[28] = (uint8_t)(state->conversation_count & 0xFFu);
	dst[29] = state->sidebar_open;
	dst[30] = state->aux_open;
	dst[31] = (uint8_t)((state->active_panel & 0x0Fu) | ((state->surface_flags & 0x0Fu) << 4));
	return CSG_UIKIT_HMR_SNAPSHOT_BYTES;
}

bool csg_uikit_hmr_snapshot_decode(const uint8_t *src, size_t len,
                                   csg_uikit_hmr_state_t *out,
                                   const char **reason_out) {
	if (reason_out) *reason_out = NULL;
	if (!src || !out) {
		if (reason_out) *reason_out = "null snapshot buffer";
		return false;
	}
	if (len != CSG_UIKIT_HMR_SNAPSHOT_BYTES) {
		if (reason_out) *reason_out = "snapshot byte length mismatch";
		return false;
	}
	uint32_t magic = get_be32(src + 0);
	if (magic != CSG_UIKIT_HMR_SNAPSHOT_MAGIC) {
		if (reason_out) *reason_out = "snapshot magic mismatch";
		return false;
	}
	uint32_t version = get_be32(src + 4);
	if (version != CSG_UIKIT_HMR_SNAPSHOT_VERSION) {
		if (reason_out) *reason_out = "snapshot schema version mismatch";
		return false;
	}
	out->generation         = get_be32(src + 8);
	out->ping_count         = get_be32(src + 12);
	out->chat_scroll_top    = get_be32(src + 16);
	out->open_menu_id       = get_be32(src + 20);
	out->model_index        = get_be32(src + 24);
	out->conversation_count = (uint32_t)src[28];
	out->sidebar_open       = src[29];
	out->aux_open           = src[30];
	out->active_panel       = (uint8_t)(src[31] & 0x0Fu);
	out->surface_flags      = (uint8_t)((src[31] >> 4) & 0x0Fu);
	if ((out->surface_flags & 0x08u) != 0u) {
		if (reason_out) *reason_out = "surface marked non-rehydratable";
		return false;
	}
	return true;
}

uint32_t csg_uikit_hmr_mount(csg_vdom_t *v, const csg_uikit_surface_t *surface,
                             const csg_uikit_hmr_state_t *state) {
	if (!v || !surface) return 0u;
	csg_vdom_begin_frame(v);
	csg_vdom_mount_surface(v, surface);
	if (state) {
		char status_buf[64];
		char num_buf[16];
		char gen_buf[16];
		status_buf[0] = '\0';
		append_str(status_buf, sizeof(status_buf), "gen=");
		fmt_u32(gen_buf, sizeof(gen_buf), state->generation);
		append_str(status_buf, sizeof(status_buf), gen_buf);
		append_str(status_buf, sizeof(status_buf), " pings=");
		fmt_u32(num_buf, sizeof(num_buf), state->ping_count);
		append_str(status_buf, sizeof(status_buf), num_buf);
		csg_vdom_text(v, 903u, status_buf);
		csg_vdom_attr(v, 900u, "data-hmr-gen", gen_buf);
		csg_vdom_attr(v, 900u, "data-surface-id", "19");
	}
	return csg_vdom_commit(v);
}

csg_uikit_hmr_rehydrate_result_t csg_uikit_hmr_rehydrate(
	csg_vdom_t *v,
	const csg_uikit_surface_t *surface,
	const uint8_t *snapshot,
	size_t snapshot_len,
	csg_uikit_hmr_state_t *state_out
) {
	csg_uikit_hmr_rehydrate_result_t res;
	res.status = CSG_UIKIT_HMR_REHYDRATE_FALLBACK;
	res.patch_len = 0u;
	res.fallback_reason = NULL;

	if (!v || !surface || !state_out) {
		res.fallback_reason = "missing vdom, surface, or state";
		return res;
	}

	csg_uikit_hmr_state_t decoded;
	const char *reason = NULL;
	if (!csg_uikit_hmr_snapshot_decode(snapshot, snapshot_len, &decoded, &reason)) {
		res.fallback_reason = reason ? reason : "snapshot decode failed";
		return res;
	}

	decoded.generation += 1u;
	*state_out = decoded;
	res.patch_len = csg_uikit_hmr_mount(v, surface, state_out);
	res.status = CSG_UIKIT_HMR_REHYDRATE_OK;
	res.fallback_reason = NULL;
	return res;
}
