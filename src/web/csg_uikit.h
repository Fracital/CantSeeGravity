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

/*
 * Canonical surface ID table and non-overlapping event ID ranges shared by
 * @hmr, @cjs-identity, and all ported UIKit surfaces.
 */
typedef enum csg_uikit_surface_id {
	CSG_SURF_ID_ALL             = 0,
	CSG_SURF_ID_SHELL           = 1,   /* events 100..199 */
	CSG_SURF_ID_COMPOSER        = 2,   /* events 200..299 */
	CSG_SURF_ID_CHAT            = 3,   /* events 300..399 */
	CSG_SURF_ID_MENUS           = 4,   /* events 400..499 */
	CSG_SURF_ID_SETTINGS        = 5,   /* events 500..699 */
	CSG_SURF_ID_SIDEBAR         = 6,   /* events 700..799 */
	CSG_SURF_ID_ACCOUNTS        = 7,   /* events 800..899 */
	CSG_SURF_ID_AGENTS          = 8,   /* events 900..999 */
	CSG_SURF_ID_HEADER          = 9,   /* events 2000..2099 */
	CSG_SURF_ID_TABSTRIP_PORT   = 10,  /* events 2100..2199 */
	CSG_SURF_ID_MODS_PORT       = 11,  /* events 2200..2299 */
	CSG_SURF_ID_CTX_APP         = 12,  /* events 2300..2399 */
	CSG_SURF_ID_CTX_CHAT        = 13,  /* events 2400..2499 */
	CSG_SURF_ID_CTX_EDITOR      = 14,  /* events 2500..2599 */
	CSG_SURF_ID_CTX_FILES       = 15,  /* events 2600..2699 */
	CSG_SURF_ID_SHORTCUT_RT     = 16,  /* events 2700..2899 */
	CSG_SURF_ID_SIDEBAR_PORT    = 17,  /* events 2900..2999 */
	CSG_SURF_ID_CHAT_RUNTIME    = 18,  /* events 3000..3099 */
	CSG_SURF_ID_HMR             = 19,  /* events 3100..3199 */
	CSG_SURF_ID_COUNT           = 20
} csg_uikit_surface_id_t;

#ifdef __cplusplus
}
#endif

#endif /* CSG_UIKIT_H */
