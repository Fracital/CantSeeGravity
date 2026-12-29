#ifndef CSG_UIKIT_MCP_H
#define CSG_UIKIT_MCP_H

#include "adapter/csg_tool_adapter.h"
#include "providers/csg_provider.h"
#include "web/csg_uikit.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/*
 * Static-const MCP, Plugins, Extensions & Skills UIKit descriptor grounded in:
 *   - parity/dom/geometry.json (1829x983 viewport; sidebar 0,0,256,983;
 *     Plugins nav item 8,112,240,32; label 42,118,45.4,20)
 *   - parity/dom/menus/03_plugins.json (trigger button idx=2 at 128,128,240,32;
 *     overlay node count=0, so interior pane rects are measured from
 *     parity/screenshots/03_plugins.png and marked where DESIGN)
 *   - parity/screenshots/03_plugins.png (visual baseline: Plugins header,
 *     Marketplace/Installed segmented tabs, search + filter, Featured Firebase
 *     banner, Google Workspace 6-item 2-col grid, Build with Google 2-col grid)
 *   - parity/css/custom_properties.json (exact dark-mode CSS tokens)
 *   - parity/reverse/bundles/main.js (all 121 data-testid anchors)
 *   - parity/reverse/asar/dist/{mcpAppViewPreload,guestWebMcpController,
 *     mcpAppViews,preload,ipcHandlers}.js (bridge, WebMCP, view & IPC contracts)
 *   - parity/reverse/language_server/rpc_paths.json (CascadePluginsService &
 *     ContextProviderService RPC paths)
 *   - src/adapter/csg_tool_adapter.h & src/providers/csg_provider.h (real
 *     provider & tool names)
 *   - src/web/csg_uikit.h (shared static-const ABI consumed by
 *     csg_vdom_mount_surface in src/web/csg_vdom.c)
 *
 * Zero heap allocation, zero idle timers, static const data only.
 */

#define CSG_MCP_VIEWPORT_W          1829.0f
#define CSG_MCP_VIEWPORT_H          983.0f
#define CSG_MCP_SIDEBAR_W           256.0f
#define CSG_MCP_TRIGGER_X           8.0f
#define CSG_MCP_TRIGGER_Y           112.0f
#define CSG_MCP_TRIGGER_W           240.0f
#define CSG_MCP_TRIGGER_H           32.0f
#define CSG_MCP_CONTENT_X           256.0f
#define CSG_MCP_CONTENT_Y           0.0f
#define CSG_MCP_CONTENT_W           1573.0f
#define CSG_MCP_CONTENT_H           983.0f
#define CSG_MCP_COLUMN_X            622.0f
#define CSG_MCP_COLUMN_W            840.0f

#define CSG_MCP_MAX_PLUGINS         16u
#define CSG_MCP_MAX_SERVERS         16u
#define CSG_MCP_MAX_SKILLS          16u
#define CSG_MCP_MAX_PERMISSIONS     24u

/*
 * Registered numeric surface ID in src/web/csg_uikit.h and
 * src/web/csg_ports_registry.c (CSG_SURF_ID_MCP = 33).
 */
#define CSG_MCP_SURFACE_ID_SUGGESTED 33u

/* Real Gemini accent gradient stops (never muddy 4-color rainbow). */
#define CSG_MCP_GEMINI_STOP_1 "#b668a4"
#define CSG_MCP_GEMINI_STOP_2 "#994b75"
#define CSG_MCP_GEMINI_STOP_3 "#caaa6f"
#define CSG_MCP_GEMINI_STOP_4 "#4cbd9f"
#define CSG_MCP_GEMINI_STOP_5 "#3990f9"
#define CSG_MCP_GEMINI_STOP_6 "#3884f4"

/* Security & resource constants verbatim from parity/reverse/asar/dist/ */
#define CSG_MCP_APP_VIEW_SCHEME            "agy-mcp-app"
#define CSG_MCP_APP_VIEW_PARTITION_PREFIX  "persist:agy-mcp-app-"
#define CSG_MCP_APP_MAX_DOC_BYTES          (16u * 1024u * 1024u)
#define CSG_MCP_APP_MAX_SERVER_NAME_LEN    512u
#define CSG_MCP_APP_MAX_SERVER_ORIGIN_LEN  2048u
#define CSG_MCP_APP_MAX_ALLOW_LEN          2048u
#define CSG_MCP_APP_UNATTACHED_TTL_MS      60000u
#define CSG_WEBMCP_MAX_PAYLOAD_BYTES       (64u * 1024u)
#define CSG_WEBMCP_MAX_TOOLS_PER_TAB       64u

typedef enum csg_mcp_tab {
	CSG_MCP_TAB_MARKETPLACE = 0,
	CSG_MCP_TAB_INSTALLED   = 1,
	CSG_MCP_TAB_SERVERS     = 2, /* DESIGN tab for direct MCP server management */
	CSG_MCP_TAB_SKILLS      = 3, /* DESIGN tab surfacing skills-rules-filter */
	CSG_MCP_TAB_PERMISSIONS = 4, /* Surfaces plugin-permissions-allowed/included */
	CSG_MCP_TAB_COUNT
} csg_mcp_tab_t;

typedef enum csg_mcp_transport {
	CSG_MCP_TRANSPORT_STDIO = 0,
	CSG_MCP_TRANSPORT_HTTPS = 1,
	CSG_MCP_TRANSPORT_CLOUD = 2
} csg_mcp_transport_t;

typedef enum csg_mcp_server_status {
	CSG_MCP_STATUS_CONNECTED    = 0,
	CSG_MCP_STATUS_DISCONNECTED = 1,
	CSG_MCP_STATUS_NEEDS_AUTH   = 2,
	CSG_MCP_STATUS_ERROR        = 3
} csg_mcp_server_status_t;

typedef enum csg_skill_location {
	CSG_SKILL_LOC_LOCAL  = 1,
	CSG_SKILL_LOC_REMOTE = 2,
	CSG_SKILL_LOC_BOTH   = 3
} csg_skill_location_t;

typedef enum csg_perm_scope {
	CSG_PERM_SCOPE_GLOBAL  = 1,
	CSG_PERM_SCOPE_PROJECT = 2
} csg_perm_scope_t;

typedef enum csg_mcp_event_id {
	CSG_MCP_EV_OPEN_VIEW             = 700,
	CSG_MCP_EV_TAB_MARKETPLACE       = 701,
	CSG_MCP_EV_TAB_INSTALLED         = 702,
	CSG_MCP_EV_TAB_SERVERS           = 703,
	CSG_MCP_EV_TAB_SKILLS            = 704,
	CSG_MCP_EV_TAB_PERMISSIONS       = 705,

	CSG_MCP_EV_SEARCH_INPUT          = 710,
	CSG_MCP_EV_FILTER_TOGGLE         = 711,
	CSG_MCP_EV_SWITCHER_TOGGLE       = 712,
	CSG_MCP_EV_UPDATES_TOGGLE        = 713,
	CSG_MCP_EV_UPDATES_ALL           = 714,
	CSG_MCP_EV_AUTO_UPDATES_TOGGLE   = 715,

	CSG_MCP_EV_FEATURED_ADD          = 720,
	CSG_MCP_EV_FEATURED_DETAILS      = 721,
	CSG_MCP_EV_PLUGIN_INSTALL_TOGGLE = 722,
	CSG_MCP_EV_PLUGIN_SELECT_DETAIL  = 723,
	CSG_MCP_EV_PLUGIN_CLOSE_DETAIL   = 724,
	CSG_MCP_EV_PLUGIN_UPDATE         = 725,

	CSG_MCP_EV_SERVER_TOGGLE         = 730,
	CSG_MCP_EV_SERVER_RESTART        = 731,
	CSG_MCP_EV_SERVER_CONFIGURE      = 732,
	CSG_MCP_EV_SERVER_CONFIG_CONFIRM = 733,
	CSG_MCP_EV_SERVER_SIGN_IN        = 734,
	CSG_MCP_EV_SERVER_FIX_AGENT      = 735,

	CSG_MCP_EV_PERM_REVOKE           = 740,
	CSG_MCP_EV_PERM_REVOKE_ALL       = 741,
	CSG_MCP_EV_PERM_GRANT            = 742,

	CSG_MCP_EV_SKILL_FILTER_ALL      = 750,
	CSG_MCP_EV_SKILL_FILTER_LOCAL    = 751,
	CSG_MCP_EV_SKILL_FILTER_REMOTE   = 752,
	CSG_MCP_EV_SKILL_TOGGLE          = 753,

	CSG_MCP_EV_ELICIT_SUBMIT         = 760,
	CSG_MCP_EV_ELICIT_DECLINE        = 761,
	CSG_MCP_EV_APP_OPEN_SIDE_PANE    = 762,
	CSG_MCP_EV_SIDEBAR_COLLAPSE      = 763
} csg_mcp_event_id_t;

typedef struct csg_mcp_plugin_desc {
	uint16_t    id;
	const char *slug;
	const char *name;
	const char *description;
	const char *category;
	const char *author;
	const char *version;
	const char *route;
	bool        featured;
	bool        installed_by_default;
	bool        has_update;
	bool        has_mcp_app;
	bool        is_design;
} csg_mcp_plugin_desc_t;

typedef struct csg_mcp_server_desc {
	uint16_t                id;
	const char             *name;
	const char             *display_name;
	const char             *origin_or_cmd;
	const char             *plugin_slug;
	csg_provider_id_t       provider_id;
	csg_mcp_transport_t     transport;
	csg_mcp_server_status_t initial_status;
	bool                    enabled_by_default;
	bool                    requires_oauth;
	const char             *tool_names_csv;
	const char             *config_var_name;
	bool                    is_design;
} csg_mcp_server_desc_t;

typedef struct csg_mcp_skill_desc {
	uint16_t             id;
	const char          *slug;
	const char          *name;
	const char          *description;
	csg_skill_location_t location;
	const char          *source_path;
	bool                 enabled_by_default;
	bool                 is_design;
} csg_mcp_skill_desc_t;

typedef struct csg_mcp_permission_desc {
	uint16_t         id;
	const char      *plugin_slug;
	const char      *grant_key;
	const char      *label;
	const char      *description;
	csg_perm_scope_t scope;
	bool             is_included_default;
	bool             granted_by_default;
	bool             is_design;
} csg_mcp_permission_desc_t;

typedef struct csg_mcp_anchor_desc {
	const char *checklist_id;
	const char *anchor;
	const char *artifact;
	const char *locator;
	bool        is_design;
} csg_mcp_anchor_desc_t;

typedef struct csg_uikit_mcp_descriptor {
	csg_uikit_surface_t              surface;
	float                            viewport_w;
	float                            viewport_h;
	float                            trigger_x;
	float                            trigger_y;
	float                            trigger_w;
	float                            trigger_h;
	const csg_mcp_plugin_desc_t     *plugins;
	size_t                           plugin_count;
	const csg_mcp_server_desc_t     *servers;
	size_t                           server_count;
	const csg_mcp_skill_desc_t      *skills;
	size_t                           skill_count;
	const csg_mcp_permission_desc_t *permissions;
	size_t                           permission_count;
	const csg_mcp_anchor_desc_t     *anchors;
	size_t                           anchor_count;
} csg_uikit_mcp_descriptor_t;

typedef struct csg_mcp_state {
	csg_mcp_tab_t active_tab;
	int16_t       selected_plugin_idx;
	bool          filter_menu_open;
	bool          switcher_menu_open;
	bool          updates_popover_open;
	bool          auto_updates_enabled;
	bool          sidebar_plugins_collapsed;
	bool          sidebar_more_open;
	bool          submenu_open;
	bool          visibility_menu_open;
	bool          config_modal_open;
	bool          revoke_all_modal_open;
	int16_t       config_server_idx;
	uint8_t       skill_location_filter; /* 0 = all, 1 = local, 2 = remote */
	uint32_t      plugin_installed_mask;
	uint32_t      plugin_update_pending_mask;
	uint32_t      server_enabled_mask;
	uint32_t      server_restart_count;
	uint32_t      skill_enabled_mask;
	uint32_t      perm_granted_mask;
	uint8_t       elicitation_status; /* 0 = pending, 1 = submitted, 2 = declined */
	bool          app_side_pane_open;
	char          filter_category[32];
	char          search_query[64];
} csg_mcp_state_t;

/* Static-const descriptor accessors (zero heap alloc). */
const csg_uikit_mcp_descriptor_t *csg_uikit_mcp_get_descriptor(void);
const csg_uikit_surface_t        *csg_uikit_mcp_surface(void);
const csg_mcp_anchor_desc_t      *csg_uikit_mcp_anchors(size_t *out_count);
const csg_mcp_plugin_desc_t      *csg_uikit_mcp_find_plugin(const char *slug);
const csg_mcp_server_desc_t      *csg_uikit_mcp_find_server(const char *name);
const char                       *csg_uikit_mcp_tab_slug(csg_mcp_tab_t tab);
const char                       *csg_uikit_mcp_transport_name(csg_mcp_transport_t transport);
const char                       *csg_uikit_mcp_status_name(csg_mcp_server_status_t status);

/* Pure state machine (zero heap alloc, zero timers). */
void csg_uikit_mcp_state_init(csg_mcp_state_t *state);
bool csg_uikit_mcp_handle_event(csg_mcp_state_t *state, uint16_t event_id, const char *payload);

/*
 * Zero-malloc binary VDOM patch emitters (src/web/csg_vdom.h wire format).
 * csg_uikit_mcp_emit_surface() emits the static 137-node descriptor tree.
 * csg_uikit_mcp_emit_patch() emits the full state-driven MCP DOM tree
 * (sidebar, header, tabs, search, featured banner, plugin grid/detail,
 * servers, skills, permissions, modals, hidden parity anchors).
 * Both return bytes written, or 0 on invalid arguments or buffer overflow.
 */
uint32_t csg_uikit_mcp_emit_surface(uint8_t *out_buf, uint32_t out_cap);
uint32_t csg_uikit_mcp_emit_patch(const csg_mcp_state_t *state,
                                  uint8_t *out_buf, uint32_t out_cap);

/*
 * Native security boundary validators grounded in parity/reverse/asar/dist/:
 *   - guestWebMcpController.js: https/loopback-only + payment/IDP blocklist
 *   - mcpAppViews.js: document size / origin / serverName / allow validation
 *   - mcpAppViewPreload.js: agy-mcp-app://h-* bridge-only host exposure
 *   - ipcHandlers.js:L458 / preload.js:L63: extensions:send-authorities validation
 */
bool csg_webmcp_validate_url(const char *url);
bool csg_mcp_app_validate_view_request(
	const char *server_name,
	const char *server_origin,
	size_t      document_bytes,
	size_t      allow_len
);
bool csg_mcp_validate_bridge_origin(const char *url);
bool csg_ext_validate_authority_entry(const char *authority, const char *target_path);

#ifdef __cplusplus
}
#endif

#endif /* CSG_UIKIT_MCP_H */
