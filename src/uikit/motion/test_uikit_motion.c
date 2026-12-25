#include "uikit/motion/csg_uikit_motion.h"
#include "web/csg_vdom.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define CHECK(cond)                                                               \
	do {                                                                          \
		if (!(cond)) {                                                            \
			fprintf(stderr, "[FAIL] %s:%d: CHECK(%s)\n", __FILE__, __LINE__,      \
			        #cond);                                                       \
			return 1;                                                             \
		}                                                                         \
	} while (0)

int main(void) {
	const csg_uikit_surface_t            *surf = csg_uikit_motion_surface();
	const csg_uikit_motion_desc_t        *desc = csg_uikit_motion_descriptor();
	const csg_uikit_token_t              *tok;
	const csg_motion_keyframe_t          *kf;
	const csg_motion_curve_t             *curve;
	const csg_motion_transition_t        *tr;
	const csg_motion_animation_t         *an;
	const csg_motion_interaction_state_t *st;
	csg_vdom_t                            vdom;
	uint32_t                              patch_bytes;

	CHECK(surf != NULL);
	CHECK(desc != NULL);
	CHECK(desc->surface == surf);
	CHECK(strcmp(surf->name, "motion") == 0);

	/* Verify exact counts grounded in parity/ capture */
	CHECK(desc->keyframe_count == CSG_UIKIT_MOTION_KEYFRAME_COUNT);
	CHECK(desc->curve_count == CSG_UIKIT_MOTION_CURVE_COUNT);
	CHECK(surf->token_count == CSG_UIKIT_MOTION_TOKEN_COUNT);
	CHECK(desc->transition_count == CSG_UIKIT_MOTION_TRANSITION_COUNT);
	CHECK(desc->animation_count == CSG_UIKIT_MOTION_ANIMATION_COUNT);
	CHECK(desc->state_count == CSG_UIKIT_MOTION_STATE_COUNT);
	CHECK(desc->seasonal_hat_default_enabled == 0u);

	/* Verify core easing, duration, and snow ridge tokens */
	tok = csg_uikit_motion_find_token("--ease-expo-out");
	CHECK(tok != NULL && strcmp(tok->value, "cubic-bezier(0.16, 1, 0.3, 1)") == 0);
	tok = csg_uikit_motion_find_token("--ease-cubic-out");
	CHECK(tok != NULL && strcmp(tok->value, "cubic-bezier(0.23, 1, 0.32, 1)") == 0);
	tok = csg_uikit_motion_find_token("--default-transition-duration");
	CHECK(tok != NULL && strcmp(tok->value, "150ms") == 0);
	tok = csg_uikit_motion_find_token("--default-transition-timing-function");
	CHECK(tok != NULL && strcmp(tok->value, "cubic-bezier(0.4, 0, 0.2, 1)") == 0);
	tok = csg_uikit_motion_find_token("--snow-ridge-top");
	CHECK(tok != NULL && strcmp(tok->value, "-8px") == 0);
	tok = csg_uikit_motion_find_token("--snow-dismiss-top");
	CHECK(tok != NULL && strcmp(tok->value, "-97px") == 0);
	tok = csg_uikit_motion_find_token("--snow-canvas-height");
	CHECK(tok != NULL && strcmp(tok->value, "124px") == 0);
	tok = csg_uikit_motion_find_token("--snow-flake-pool");
	CHECK(tok != NULL && strcmp(tok->value, "44") == 0);
	tok = csg_uikit_motion_find_token("--snow-idle-frame-ms");
	CHECK(tok != NULL && strcmp(tok->value, "70ms") == 0);

	/* Verify keyframes across all three stylesheets */
	kf = csg_uikit_motion_find_keyframe("agentStateDot");
	CHECK(kf != NULL && strcmp(kf->stylesheet, "compiled_tailwind.css") == 0 && kf->start_line == 13111u);
	kf = csg_uikit_motion_find_keyframe("sdk-slide-in-left");
	CHECK(kf != NULL && strcmp(kf->stylesheet, "jetbox.css") == 0 && kf->start_line == 1258u);
	kf = csg_uikit_motion_find_keyframe("agy-dialog-in");
	CHECK(kf != NULL && strcmp(kf->stylesheet, "live.css") == 0 && kf->start_line == 3051u);
	kf = csg_uikit_motion_find_keyframe("agyVoicePulse");
	CHECK(kf != NULL && strcmp(kf->stylesheet, "live.css") == 0 && kf->start_line == 7343u);

	/* Verify cubic-bezier curves */
	curve = csg_uikit_motion_find_curve("ease-expo-out");
	CHECK(curve != NULL && curve->occurrences == 9u);
	curve = csg_uikit_motion_find_curve("ease-in-out-default");
	CHECK(curve != NULL && curve->occurrences == 16u);
	curve = csg_uikit_motion_find_curve("ease-quint-out");
	CHECK(curve != NULL && curve->occurrences == 7u);

	/* Verify captured inline transitions & animations */
	tr = csg_uikit_motion_find_transition("sidebar-pane-resize");
	CHECK(tr != NULL && tr->duration_ms == 500 && tr->delay_ms == 0);
	tr = csg_uikit_motion_find_transition("composer-drawer-height");
	CHECK(tr != NULL && tr->duration_ms == 460);
	tr = csg_uikit_motion_find_transition("fx-bg-host-no-transition");
	CHECK(tr != NULL && tr->duration_ms == 0);
	tr = csg_uikit_motion_find_transition("tab-item");
	CHECK(tr != NULL && tr->duration_ms == 140);
	tr = csg_uikit_motion_find_transition("tab-drop-indicator");
	CHECK(tr != NULL && tr->duration_ms == 90);
	tr = csg_uikit_motion_find_transition("mods-search-focus-ring");
	CHECK(tr != NULL && tr->duration_ms == 140);
	tr = csg_uikit_motion_find_transition("opencode-filter-focus-ring");
	CHECK(tr != NULL && tr->duration_ms == 120);
	tr = csg_uikit_motion_find_transition("send-button-shadow");
	CHECK(tr != NULL && tr->duration_ms == 150);
	tr = csg_uikit_motion_find_transition("media-modal-zoom");
	CHECK(tr != NULL && tr->duration_ms == 150);
	tr = csg_uikit_motion_find_transition("hub-window-zoom");
	CHECK(tr != NULL && tr->duration_ms == 0);
	tr = csg_uikit_motion_find_transition("qr-modal-dialog-out");
	CHECK(tr != NULL && tr->duration_ms == 180);
	tr = csg_uikit_motion_find_transition("qr-word-copy-btn");
	CHECK(tr != NULL && tr->duration_ms == 120);
	an = csg_uikit_motion_find_animation("agent-state-dot-1");
	CHECK(an != NULL && an->duration_ms == 1400 && an->delay_ms == -1050);
	an = csg_uikit_motion_find_animation("holiday-snow-canvas");
	CHECK(an != NULL && an->duration_ms == 70);
	an = csg_uikit_motion_find_animation("qr-modal-dialog-in");
	CHECK(an != NULL && an->duration_ms == 200);
	an = csg_uikit_motion_find_animation("qr-generating-shimmer");
	CHECK(an != NULL && an->duration_ms == 1500);
	an = csg_uikit_motion_find_animation("qr-scan-sweep");
	CHECK(an != NULL && an->duration_ms == 1800);
	an = csg_uikit_motion_find_animation("qr-copy-flash");
	CHECK(an != NULL && an->duration_ms == 650);
	an = csg_uikit_motion_find_animation("shimmer-text-mask");
	CHECK(an != NULL && an->duration_ms == 1925);
	an = csg_uikit_motion_find_animation("shimmer-text-content");
	CHECK(an != NULL && an->duration_ms == 1925);

	/* Verify interaction states */
	st = csg_uikit_motion_find_state("focus-visible");
	CHECK(st != NULL && strcmp(st->cursor, "pointer") == 0);
	st = csg_uikit_motion_find_state("disabled");
	CHECK(st != NULL && strcmp(st->cursor, "not-allowed") == 0);
	st = csg_uikit_motion_find_state("dragging");
	CHECK(st != NULL && strcmp(st->cursor, "col-resize") == 0);

	/* Verify direct consumption by csg_vdom_mount_surface() with zero heap allocs */
	csg_vdom_init(&vdom, NULL, NULL);
	csg_vdom_begin_frame(&vdom);
	csg_vdom_mount_surface(&vdom, surf);
	patch_bytes = csg_vdom_commit(&vdom);
	CHECK(patch_bytes > 0u);
	CHECK(vdom.alloc_count == 0u);
	CHECK(csg_vdom_idle_tick(&vdom) == 0u);

	printf("[PASS] test_uikit_motion: keyframes=%zu curves=%zu tokens=%zu "
	       "transitions=%zu animations=%zu states=%zu hat_default=%u "
	       "vdom_patch=%uB allocs=%llu\n",
	       desc->keyframe_count, desc->curve_count, surf->token_count,
	       desc->transition_count, desc->animation_count, desc->state_count,
	       (unsigned)desc->seasonal_hat_default_enabled,
	       patch_bytes, (unsigned long long)vdom.alloc_count);
	return 0;
}
