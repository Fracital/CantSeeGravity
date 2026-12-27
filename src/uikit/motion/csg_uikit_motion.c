#include "uikit/motion/csg_uikit_motion.h"

#include <string.h>

#include "csg_uikit_motion_data.inc"

/*
 * Static-const motion surface nodes representing the ambient snow/frost CSS
 * host wrappers (live.css:2107-2150) and the opt-in seasonal hat toggle
 * (OFF by default; DESIGN toggle attribute, captured geometry/transition).
 * Mounted via csg_vdom_mount_surface() in src/web/csg_vdom.c.
 */
static const csg_uikit_node_t k_motion_nodes[] = {
	{
		1000u, 0u, "div", "csg-motion-root", "overlay-scrollbars",
		"", 0.0f, 0.0f, 1829.0f, 983.0f, 0u, 0u
	},
	{
		1001u, 1000u, "div", "csg-holiday-snow-overlay", "csg-snow-ambient",
		"", 646.0f, 778.0f, 786.0f, 96.0f, 0u, 0u
	},
	{
		1002u, 1000u, "div", "csg-holiday-frost-overlay", "csg-frost-ambient",
		"", 646.0f, 874.0f, 786.0f, 92.0f, 0u, 0u
	},
	{
		1003u, 1000u, "button", "csg-seasonal-hat-toggle", "csg-seasonal-hat-control",
		"", 612.0f, 832.0f, 70.0f, 42.0f, 1001u, (uint8_t)(1u << 1) /* CSG_EV_CLICK */
	},
	{
		1004u, 1001u, "button", "csg-snow-dismiss-btn", "csg-snow-dismiss-btn",
		"", 646.0f, 789.0f, 16.0f, 6.0f, 1003u, (uint8_t)(1u << 1) /* CSG_EV_CLICK */
	},
	{
		1005u, 1001u, "div", "holiday-snow-overlay", "",
		"", 646.0f, 796.0f, 786.0f, 149.0f, 0u, 0u
	},
	{
		1006u, 1005u, "div", "holiday-snow-ridge-hit", "",
		"", 646.0f, 924.0f, 786.0f, 0.0f, 0u, 0u
	},
	{
		1007u, 1005u, "button", "holiday-frost-dismiss-button", "",
		"", 646.0f, 924.0f, 28.0f, 21.0f, 0u, 0u
	},
	{
		1008u, 1002u, "div", "holiday-frost-overlay", "",
		"", 646.0f, 874.0f, 786.0f, 0.0f, 0u, 0u
	},
};

static const csg_uikit_event_binding_t k_motion_events[] = {
	{ 1001u, "click", "motion.toggle_seasonal_hat" },
	{ 1002u, "change", "motion.set_reduced_motion" },
	{ 1003u, "click", "motion.dismiss_snow" },
};

static const csg_uikit_surface_t k_motion_surface = {
	"motion",
	k_motion_nodes,
	sizeof(k_motion_nodes) / sizeof(k_motion_nodes[0]),
	k_motion_tokens,
	sizeof(k_motion_tokens) / sizeof(k_motion_tokens[0]),
	k_motion_events,
	sizeof(k_motion_events) / sizeof(k_motion_events[0]),
};

static const csg_uikit_motion_desc_t k_motion_desc = {
	&k_motion_surface,
	k_motion_keyframes,
	sizeof(k_motion_keyframes) / sizeof(k_motion_keyframes[0]),
	k_motion_curves,
	sizeof(k_motion_curves) / sizeof(k_motion_curves[0]),
	k_motion_transitions,
	sizeof(k_motion_transitions) / sizeof(k_motion_transitions[0]),
	k_motion_animations,
	sizeof(k_motion_animations) / sizeof(k_motion_animations[0]),
	k_motion_states,
	sizeof(k_motion_states) / sizeof(k_motion_states[0]),
	CSG_UIKIT_MOTION_SEASONAL_HAT_DEFAULT,
	CSG_UIKIT_MOTION_CAPTURE_ANIM_DECLS,
	CSG_UIKIT_MOTION_CAPTURE_TRANS_DECLS,
	CSG_UIKIT_MOTION_CAPTURE_BEZIER_OCCUR,
	CSG_UIKIT_MOTION_CAPTURE_INLINE_MOTION,
};

const csg_uikit_surface_t *csg_uikit_motion_surface(void) {
	return &k_motion_surface;
}

const csg_uikit_motion_desc_t *csg_uikit_motion_descriptor(void) {
	return &k_motion_desc;
}

const csg_uikit_token_t *csg_uikit_motion_find_token(const char *css_var) {
	size_t i;
	if (!css_var) {
		return NULL;
	}
	for (i = 0u; i < k_motion_surface.token_count; ++i) {
		if (strcmp(k_motion_surface.tokens[i].css_var, css_var) == 0) {
			return &k_motion_surface.tokens[i];
		}
	}
	return NULL;
}

const csg_motion_keyframe_t *csg_uikit_motion_find_keyframe(const char *name) {
	size_t i;
	if (!name) {
		return NULL;
	}
	for (i = 0u; i < k_motion_desc.keyframe_count; ++i) {
		if (strcmp(k_motion_desc.keyframes[i].name, name) == 0) {
			return &k_motion_desc.keyframes[i];
		}
	}
	return NULL;
}

const csg_motion_curve_t *csg_uikit_motion_find_curve(const char *name) {
	size_t i;
	if (!name) {
		return NULL;
	}
	for (i = 0u; i < k_motion_desc.curve_count; ++i) {
		if (strcmp(k_motion_desc.curves[i].name, name) == 0) {
			return &k_motion_desc.curves[i];
		}
	}
	return NULL;
}

const csg_motion_transition_t *csg_uikit_motion_find_transition(const char *id) {
	size_t i;
	if (!id) {
		return NULL;
	}
	for (i = 0u; i < k_motion_desc.transition_count; ++i) {
		if (strcmp(k_motion_desc.transitions[i].id, id) == 0) {
			return &k_motion_desc.transitions[i];
		}
	}
	return NULL;
}

const csg_motion_animation_t *csg_uikit_motion_find_animation(const char *id) {
	size_t i;
	if (!id) {
		return NULL;
	}
	for (i = 0u; i < k_motion_desc.animation_count; ++i) {
		if (strcmp(k_motion_desc.animations[i].id, id) == 0) {
			return &k_motion_desc.animations[i];
		}
	}
	return NULL;
}

const csg_motion_interaction_state_t *csg_uikit_motion_find_state(const char *state) {
	size_t i;
	if (!state) {
		return NULL;
	}
	for (i = 0u; i < k_motion_desc.state_count; ++i) {
		if (strcmp(k_motion_desc.states[i].state, state) == 0) {
			return &k_motion_desc.states[i];
		}
	}
	return NULL;
}
