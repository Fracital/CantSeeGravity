#ifndef CSG_UIKIT_MCP_HUB_H
#define CSG_UIKIT_MCP_HUB_H

#include "web/csg_uikit.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/*
 * Static-const Darkmatter MCP Hub UIKit descriptor and zero-malloc binary
 * VDOM patch emitter backing web/ui/mcp/mcp_hub_view.js.
 *
 * Suggested registry ID (do not modify src/web/csg_uikit.h from this unit):
 *   CSG_SURF_ID_MCP_HUB = 38
 *
 * Wire format matches src/web/csg_vdom.h and web/ui/vdom/csg_vdom_applier.js:
 *   CLEAR_ROOT, CREATE_ELEM, SET_TEXT, SET_ATTR, SET_STYLE, SET_SVG.
 *
 * Zero heap allocation (no malloc/free), zero idle timers, plain ASCII only.
 */

#define CSG_UIKIT_MCP_HUB_ABI_VERSION  1u
#define CSG_MH_SUGGESTED_SURFACE_ID    38u /* CSG_SURF_ID_MCP_HUB */

#define CSG_MH_CONNECTOR_COUNT         7u
#define CSG_MH_FLAGSHIP_COUNT          3u
#define CSG_MH_FILTER_COUNT            8u
#define CSG_MH_DRAWER_TAB_COUNT        6u
#define CSG_MH_OS_COUNT                3u

#define CSG_MH_QUERY_MAX               64u
#define CSG_MH_SELECTED_MAX            48u
#define CSG_MH_PATCH_CAP               65536u

/* T-Mobile Velvet palette constants */
#define CSG_MH_COLOR_BG                "#05000a"
#define CSG_MH_COLOR_SURFACE           "#09000c"
#define CSG_MH_COLOR_CARD              "#0f0011"
#define CSG_MH_COLOR_ACCENT            "#d6006c"
#define CSG_MH_COLOR_TEXT              "#f7f4f8"
#define CSG_MH_COLOR_MUTED             "#93859d"
#define CSG_MH_COLOR_OK                "#34d399"

typedef enum csg_mh_filter {
	CSG_MH_FILTER_ALL                 = 0,
	CSG_MH_FILTER_CONNECTED           = 1,
	CSG_MH_FILTER_REVERSE_ENGINEERING = 2,
	CSG_MH_FILTER_GAME_DEV            = 3,
	CSG_MH_FILTER_INFRA_OPS           = 4,
	CSG_MH_FILTER_DATABASES           = 5,
	CSG_MH_FILTER_BROWSER_WEB         = 6,
	CSG_MH_FILTER_LOCAL               = 7
} csg_mh_filter_t;

typedef enum csg_mh_drawer_tab {
	CSG_MH_TAB_OVERVIEW    = 0,
	CSG_MH_TAB_TOOLS       = 1,
	CSG_MH_TAB_AUTH        = 2,
	CSG_MH_TAB_SETUP       = 3,
	CSG_MH_TAB_LOGS        = 4,
	CSG_MH_TAB_PERMISSIONS = 5
} csg_mh_drawer_tab_t;

typedef enum csg_mh_os {
	CSG_MH_OS_WINDOWS = 0,
	CSG_MH_OS_LINUX   = 1,
	CSG_MH_OS_MACOS   = 2
} csg_mh_os_t;

typedef enum csg_mh_perm {
	CSG_MH_PERM_ALLOW = 0,
	CSG_MH_PERM_ASK   = 1,
	CSG_MH_PERM_DENY  = 2
} csg_mh_perm_t;

/* Non-overlapping event ID range 9300..9399 */
typedef enum csg_mh_event_id {
	CSG_MH_EV_SEARCH_INPUT    = 9301,
	CSG_MH_EV_FILTER_SELECT   = 9302,
	CSG_MH_EV_CARD_CONNECT    = 9303,
	CSG_MH_EV_CARD_DISCONNECT = 9304,
	CSG_MH_EV_CARD_MANAGE     = 9305,
	CSG_MH_EV_DRAWER_CLOSE    = 9306,
	CSG_MH_EV_DRAWER_TAB      = 9307,
	CSG_MH_EV_OS_SELECT       = 9308,
	CSG_MH_EV_REFRESH_ALL     = 9309,
	CSG_MH_EV_MODAL_OPEN      = 9310,
	CSG_MH_EV_MODAL_CLOSE     = 9311,
	CSG_MH_EV_MODAL_TAB       = 9312,
	CSG_MH_EV_ESCAPE          = 9313
} csg_mh_event_id_t;

typedef struct csg_mh_filter_desc {
	csg_mh_filter_t id;
	const char     *slug;
	const char     *label;
} csg_mh_filter_desc_t;

typedef struct csg_mh_connector_desc {
	uint8_t         index;
	const char     *slug;
	const char     *name;
	const char     *category_label;
	csg_mh_filter_t filter_cat;
	bool            flagship;
	bool            is_local;
	const char     *transport;
	const char     *description;
	const char     *os_badges;
	uint8_t         tool_count;
	const char     *svg_icon;
	const char     *path_windows;
	const char     *path_linux;
	const char     *path_macos;
} csg_mh_connector_desc_t;

typedef struct csg_mh_state {
	csg_mh_filter_t     active_filter;
	csg_mh_drawer_tab_t drawer_tab;
	csg_mh_os_t         active_os;
	uint32_t            connected_mask;
	bool                drawer_open;
	bool                modal_open;
	uint8_t             modal_tab;
	uint16_t            latency_ms;
	char                selected_slug[CSG_MH_SELECTED_MAX];
	char                query[CSG_MH_QUERY_MAX];
} csg_mh_state_t;

/* Shared static-const VDOM surface descriptor (zero heap alloc). */
const csg_uikit_surface_t *csg_uikit_mcp_hub_surface(void);

/* Static-const data accessors. */
const csg_mh_filter_desc_t    *csg_uikit_mcp_hub_filters(size_t *out_count);
const csg_mh_connector_desc_t *csg_uikit_mcp_hub_connectors(size_t *out_count);
const csg_mh_connector_desc_t *csg_uikit_mcp_hub_find_connector(const char *slug);

/* Pure zero-malloc state machine. */
void csg_uikit_mcp_hub_state_init(csg_mh_state_t *state);
bool csg_uikit_mcp_hub_handle_event(
	csg_mh_state_t *state,
	uint16_t        event_id,
	const char     *payload
);

/*
 * Standalone zero-malloc binary VDOM patch emitter.
 * Writes CSG_PATCH_* ops into out_buf (matching web/ui/vdom/csg_vdom_applier.js)
 * and returns the number of bytes written, or 0 on overflow/invalid arguments.
 */
uint32_t csg_uikit_mcp_hub_emit_patch(
	const csg_mh_state_t *state,
	uint8_t              *out_buf,
	uint32_t              out_cap
);

/* Convenience emitter for default initial hub state. */
uint32_t csg_uikit_mcp_hub_emit_default(uint8_t *out_buf, uint32_t out_cap);

#ifdef __cplusplus
}
#endif

#endif /* CSG_UIKIT_MCP_HUB_H */
