#ifndef CSG_UIKIT_H
#define CSG_UIKIT_H

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/*
 * Shared static-const descriptor contract for UI surfaces (src/uikit/<surface>/).
 * Zero heap allocation, zero idle timers, static const data only.
 * Consumed directly by src/web/csg_vdom.c via csg_vdom_mount_surface().
 */

typedef struct csg_uikit_node {
	uint16_t    id;
	uint16_t    parent_id;
	const char *tag;
	const char *dom_id;
	const char *classes;
	const char *text;
	float       x;
	float       y;
	float       w;
	float       h;
	uint16_t    event_id;
	uint8_t     event_mask; /* Bitmask of csg_dom_event_type_t (1<<CSG_EV_*) */
} csg_uikit_node_t;

typedef struct csg_uikit_token {
	const char *css_var;
	const char *value;
} csg_uikit_token_t;

typedef struct csg_uikit_event_binding {
	uint16_t    event_id;
	const char *dom_event;
	const char *action_name;
} csg_uikit_event_binding_t;

typedef struct csg_uikit_surface {
	const char                      *name;
	const csg_uikit_node_t          *nodes;
	size_t                           node_count;
	const csg_uikit_token_t         *tokens;
	size_t                           token_count;
	const csg_uikit_event_binding_t *events;
	size_t                           event_count;
} csg_uikit_surface_t;

#ifdef __cplusplus
}
#endif

#endif /* CSG_UIKIT_H */
