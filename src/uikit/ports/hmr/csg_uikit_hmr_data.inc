/*
 * Static-const descriptor data for the HMR surface (src/uikit/ports/hmr/).
 * Included by csg_uikit_hmr.c. Zero heap allocation, zero idle timers.
 * Editing this .inc file triggers an incremental wasm32-wasi rebuild and
 * live VDOM surface remount via csg_vdom_mount_surface().
 */

#define CSG_UIKIT_HMR_SURFACE_VERSION 1u
#define CSG_UIKIT_HMR_LABEL_TEXT      "HMR Surface v1"
#define CSG_UIKIT_HMR_BADGE_TEXT      "rehydrated:0"

static const csg_uikit_node_t k_hmr_surface_nodes[] = {
	{
		.id         = 900u,
		.parent_id  = 0u,
		.tag        = "section",
		.dom_id     = "csg-hmr-surface",
		.classes    = "csg-hmr-surface",
		.text       = NULL,
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = 320.0f,
		.h          = 48.0f,
		.event_id   = 0u,
		.event_mask = 0u
	},
	{
		.id         = 901u,
		.parent_id  = 900u,
		.tag        = "span",
		.dom_id     = "csg-hmr-surface-label",
		.classes    = "csg-hmr-label",
		.text       = CSG_UIKIT_HMR_LABEL_TEXT,
		.x          = 8.0f,
		.y          = 8.0f,
		.w          = 160.0f,
		.h          = 24.0f,
		.event_id   = 0u,
		.event_mask = 0u
	},
	{
		.id         = 902u,
		.parent_id  = 900u,
		.tag        = "button",
		.dom_id     = "csg-hmr-surface-ping",
		.classes    = "csg-hmr-btn",
		.text       = "Ping HMR",
		.x          = 176.0f,
		.y          = 8.0f,
		.w          = 96.0f,
		.h          = 24.0f,
		.event_id   = 3101u,
		.event_mask = (uint8_t)(1u << CSG_EV_CLICK)
	},
	{
		.id         = 903u,
		.parent_id  = 900u,
		.tag        = "span",
		.dom_id     = "csg-hmr-surface-status",
		.classes    = "csg-hmr-status",
		.text       = CSG_UIKIT_HMR_BADGE_TEXT,
		.x          = 280.0f,
		.y          = 8.0f,
		.w          = 120.0f,
		.h          = 24.0f,
		.event_id   = 0u,
		.event_mask = 0u
	}
};

static const csg_uikit_token_t k_hmr_surface_tokens[] = {
	{ "--csg-hmr-accent", "#e23a3a" },
	{ "--csg-hmr-bg", "#0c1f17" },
	{ "--csg-hmr-fg", "#fbf3e4" }
};

static const csg_uikit_event_binding_t k_hmr_surface_events[] = {
	{ 3101u, "click", "hmr.ping" }
};
