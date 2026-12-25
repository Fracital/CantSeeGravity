#ifndef CSG_UIKIT_MOTION_H
#define CSG_UIKIT_MOTION_H

#include "web/csg_uikit.h"

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/*
 * Static-const motion, keyframe, easing-curve, transition, animation, and
 * interaction-state descriptor for CantSeeGravity UI surfaces.
 *
 * Grounded verbatim in:
 *   - parity/css/stylesheets/compiled_tailwind.css (480,591 B, sha256 b631f49dbb32a820)
 *   - parity/css/stylesheets/jetbox.css            ( 90,462 B, sha256 4374f81b09435b80)
 *   - parity/css/stylesheets/live.css              (264,663 B, sha256 3c09bc482c76ad6e)
 *   - parity/css/custom_properties.json            (155 properties)
 *   - parity/css/computed_styles.json              (916 elements)
 *   - parity/dom/live_dom.json                     (784 nodes)
 *   - parity/dom/geometry.json                     (916 rects)
 *   - parity/dom/controls.json                     ( 86 controls)
 *
 * Invariants:
 *   - Zero heap allocation
 *   - Zero idle timers
 *   - Static const data only
 *   - Optional seasonal Santa hat is OFF by default (never hardcoded)
 */

#define CSG_UIKIT_MOTION_KEYFRAME_COUNT          45u
#define CSG_UIKIT_MOTION_CURVE_COUNT             18u
#define CSG_UIKIT_MOTION_TOKEN_COUNT             38u
#define CSG_UIKIT_MOTION_TRANSITION_COUNT        51u
#define CSG_UIKIT_MOTION_ANIMATION_COUNT         32u
#define CSG_UIKIT_MOTION_STATE_COUNT             10u

/* Capture-wide totals reported in web/ui/motion/motion_inventory.json */
#define CSG_UIKIT_MOTION_CAPTURE_ANIM_DECLS      78u
#define CSG_UIKIT_MOTION_CAPTURE_TRANS_DECLS    330u
#define CSG_UIKIT_MOTION_CAPTURE_BEZIER_OCCUR    52u
#define CSG_UIKIT_MOTION_CAPTURE_CSS_TOKENS      38u
#define CSG_UIKIT_MOTION_CAPTURE_INLINE_MOTION   19u
#define CSG_UIKIT_MOTION_CAPTURE_CURSOR_DECLS   166u
#define CSG_UIKIT_MOTION_CAPTURE_SCROLLBAR_DECLS 201u

/* Seasonal Santa hat toggle default: strictly OFF (0). */
#define CSG_UIKIT_MOTION_SEASONAL_HAT_DEFAULT     0u

typedef struct csg_motion_keyframe {
	const char *name;
	const char *stylesheet;
	uint32_t    start_line;
	uint32_t    end_line;
	uint16_t    step_count;
} csg_motion_keyframe_t;

typedef struct csg_motion_curve {
	const char *name;
	const char *css_value;
	float       p1x;
	float       p1y;
	float       p2x;
	float       p2y;
	uint16_t    occurrences;
	const char *first_source_ref;
} csg_motion_curve_t;

typedef struct csg_motion_transition {
	const char *id;
	const char *selector;
	const char *property;
	int32_t     duration_ms;
	int32_t     delay_ms;
	const char *timing_function;
	const char *source_ref;
} csg_motion_transition_t;

typedef struct csg_motion_animation {
	const char *id;
	const char *selector;
	const char *keyframe_name;
	int32_t     duration_ms;
	int32_t     delay_ms;
	const char *timing_function;
	const char *iteration_count;
	const char *source_ref;
} csg_motion_animation_t;

typedef struct csg_motion_interaction_state {
	const char *state;
	const char *selector;
	const char *properties;
	const char *cursor;
	const char *opacity;
	const char *transition;
	const char *capture_ref;
} csg_motion_interaction_state_t;

typedef struct csg_uikit_motion_desc {
	const csg_uikit_surface_t            *surface;
	const csg_motion_keyframe_t          *keyframes;
	size_t                                keyframe_count;
	const csg_motion_curve_t             *curves;
	size_t                                curve_count;
	const csg_motion_transition_t        *transitions;
	size_t                                transition_count;
	const csg_motion_animation_t         *animations;
	size_t                                animation_count;
	const csg_motion_interaction_state_t *states;
	size_t                                state_count;
	uint8_t                               seasonal_hat_default_enabled;
	uint32_t                              capture_animation_decl_count;
	uint32_t                              capture_transition_decl_count;
	uint32_t                              capture_bezier_occurrence_count;
	uint32_t                              capture_inline_motion_count;
} csg_uikit_motion_desc_t;

/* Shared csg_uikit_surface_t accessor (consumable by csg_vdom_mount_surface). */
const csg_uikit_surface_t            *csg_uikit_motion_surface(void);

/* Full static-const motion descriptor accessor. */
const csg_uikit_motion_desc_t        *csg_uikit_motion_descriptor(void);

/* Zero-allocation read-only lookups. */
const csg_uikit_token_t              *csg_uikit_motion_find_token(const char *css_var);
const csg_motion_keyframe_t          *csg_uikit_motion_find_keyframe(const char *name);
const csg_motion_curve_t             *csg_uikit_motion_find_curve(const char *name);
const csg_motion_transition_t        *csg_uikit_motion_find_transition(const char *id);
const csg_motion_animation_t         *csg_uikit_motion_find_animation(const char *id);
const csg_motion_interaction_state_t *csg_uikit_motion_find_state(const char *state);

#ifdef __cplusplus
}
#endif

#endif /* CSG_UIKIT_MOTION_H */
