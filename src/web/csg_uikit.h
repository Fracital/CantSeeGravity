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
	CSG_SURF_ID_FIREJAIL        = 20,  /* events 3200..3299 */
	CSG_SURF_ID_REMOTE          = 21,  /* events 3300..3399 */
	CSG_SURF_ID_AUTOMATIONS     = 22,  /* events 3400..3499 */
	CSG_SURF_ID_PLUGINS         = 23,  /* events 3500..3599 */
	CSG_SURF_ID_AUX             = 24,  /* events 5100..5199 */
	CSG_SURF_ID_MODELPOP        = 25,  /* events 600..699 */
	CSG_SURF_ID_FOOTER          = 26,  /* events 1100..1199 */
	CSG_SURF_ID_CHROME          = 27,  /* events 1700..1799 */
	CSG_SURF_ID_STATUS_EXPAND   = 28,  /* events 5200..5299 */
	CSG_SURF_ID_MARKETPLACE     = 29,  /* events 3600..3699 */
	CSG_SURF_ID_TERM_VIEW       = 30,  /* events 5201..5214 */
	CSG_SURF_ID_BROWSER         = 31,  /* events 1501..1531 */
	CSG_SURF_ID_SWARM_PANEL     = 32,  /* events 9200..9299 */
	CSG_SURF_ID_MCP             = 33,  /* events 200..336 */
	CSG_SURF_ID_EDITOR          = 34,  /* events 1200..1299 */
	CSG_SURF_ID_OVERVIEW        = 35,  /* events 5200..5299 */
	CSG_SURF_ID_HOTBOX          = 36,  /* events 3600..3699 */
	CSG_SURF_ID_QRSYNC          = 37,  /* events 9100..9199 */
	CSG_SURF_ID_MCP_HUB         = 38,  /* events 770..786 */
	CSG_SURF_ID_COUNT           = 39
} csg_uikit_surface_id_t;

#ifdef __cplusplus
}
#endif

#endif /* CSG_UIKIT_H */
