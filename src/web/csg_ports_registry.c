#include "csg_ports_registry.h"

#include "uikit/automations/csg_uikit_automations.h"
#include "uikit/browser/csg_uikit_browser.h"
#include "uikit/chat/csg_uikit_chat.h"
#include "uikit/chat/csg_uikit_status_expand.h"
#include "uikit/chrome/csg_uikit_chrome.h"
#include "uikit/composer/csg_uikit_composer.h"
#include "uikit/editor/csg_uikit_editor.h"
#include "uikit/firejail/csg_uikit_firejail.h"
#include "uikit/header/csg_uikit_header.h"
#include "uikit/hotbox/csg_uikit_hotbox.h"
#include "uikit/mcp/csg_uikit_marketplace.h"
#include "uikit/mcp/csg_uikit_mcp.h"
#include "uikit/mcp/csg_uikit_mcp_hub.h"
#include "uikit/menus/csg_uikit_menus.h"
#include "uikit/modelpop/csg_uikit_modelpop.h"
#include "uikit/orchestrator/csg_uikit_swarm_panel.h"
#include "uikit/overview/csg_uikit_overview.h"
#include "uikit/qr/csg_uikit_qr.h"
#if defined(CSG_WASM) || defined(CSG_HAVE_UIKIT_SETTINGS)
#include "uikit/settings/csg_uikit_settings.h"
#endif
#ifdef CSG_WASM
#include "uikit/accounts/csg_uikit_accounts.h"
#include "uikit/footer/csg_uikit_footer.h"
/* Avoid pulling csg_uikit_agents.h alongside csg_uikit_modelpop.h (shared CSG_FAMILY_* enum names). */
extern const csg_uikit_surface_t *csg_uikit_agents_surface(void);
#endif
#include "uikit/remote/csg_uikit_remote.h"
#include "uikit/terminal/csg_uikit_term_view.h"
#include "uikit/terminal/csg_uikit_terminal.h"
#include "uikit/ports/chat-runtime/csg_uikit_chat_runtime.h"
#include "uikit/ports/ctx-app/csg_uikit_ctx_app.h"
#include "uikit/ports/ctx-chat/csg_uikit_ctx_chat.h"
#include "uikit/ports/ctx-editor/csg_uikit_ctx_editor.h"
#include "uikit/ports/ctx-files/csg_uikit_ctx_files.h"
#include "uikit/ports/hmr/csg_uikit_hmr.h"
#include "uikit/ports/mods-port/csg_mods_port.h"
#include "uikit/ports/shortcut-runtime/csg_shortcut_runtime.h"
#include "uikit/ports/sidebar-port/csg_sidebar_port.h"
#include "uikit/ports/tabstrip-port/csg_uikit_tabstrip_port.h"
#include "uikit/sidebar/csg_uikit_sidebar.h"

uint32_t csg_web_register_all_ports(void) {
	uint32_t count = 0u;
	if (csg_vdom_register_surface(CSG_SURF_ID_TABSTRIP_PORT, csg_uikit_tabstrip_port_surface())) count++;
	if (csg_vdom_register_surface(CSG_SURF_ID_MODS_PORT,     csg_mods_port_surface()))           count++;
	if (csg_vdom_register_surface(CSG_SURF_ID_CTX_APP,       csg_uikit_ctx_app_surface()))       count++;
	if (csg_vdom_register_surface(CSG_SURF_ID_CTX_CHAT,      csg_uikit_ctx_chat_surface()))      count++;
	if (csg_vdom_register_surface(CSG_SURF_ID_CTX_EDITOR,    csg_uikit_ctx_editor_surface()))    count++;
	if (csg_vdom_register_surface(CSG_SURF_ID_CTX_FILES,     csg_uikit_ctx_files_surface()))     count++;
	if (csg_vdom_register_surface(CSG_SURF_ID_SHORTCUT_RT,   csg_shortcut_runtime_surface()))    count++;
	if (csg_vdom_register_surface(CSG_SURF_ID_SIDEBAR_PORT,  csg_sidebar_port_get_surface()))    count++;
	if (csg_vdom_register_surface(CSG_SURF_ID_CHAT_RUNTIME,  csg_uikit_chat_runtime_surface()))  count++;
	if (csg_vdom_register_surface(CSG_SURF_ID_HMR,           csg_uikit_hmr_surface()))           count++;
	if (csg_vdom_register_surface(CSG_SURF_ID_SIDEBAR,       csg_uikit_sidebar_surface()))       count++;
	if (csg_vdom_register_surface(CSG_SURF_ID_CHAT,          csg_uikit_chat_surface()))          count++;
	if (csg_vdom_register_surface(CSG_SURF_ID_COMPOSER,      csg_uikit_composer_surface()))      count++;
	if (csg_vdom_register_surface(CSG_SURF_ID_MENUS,         csg_uikit_menus_surface()))         count++;
#if defined(CSG_WASM) || defined(CSG_HAVE_UIKIT_SETTINGS)
	if (csg_vdom_register_surface(CSG_SURF_ID_SETTINGS,      csg_uikit_settings_surface()))      count++;
#endif
#ifdef CSG_WASM
	if (csg_vdom_register_surface(CSG_SURF_ID_ACCOUNTS,      csg_uikit_accounts_surface()))      count++;
	if (csg_vdom_register_surface(CSG_SURF_ID_AGENTS,        csg_uikit_agents_surface()))        count++;
	if (csg_vdom_register_surface(CSG_SURF_ID_FOOTER,        csg_uikit_footer_surface()))        count++;
#endif
	if (csg_vdom_register_surface(CSG_SURF_ID_FIREJAIL,      csg_uikit_firejail_surface()))      count++;
	if (csg_vdom_register_surface(CSG_SURF_ID_REMOTE,        csg_uikit_remote_surface()))        count++;
	if (csg_vdom_register_surface(CSG_SURF_ID_AUTOMATIONS,   csg_uikit_automations_surface()))   count++;
	if (csg_vdom_register_surface(CSG_SURF_ID_PLUGINS,       csg_uikit_plugins_surface()))       count++;
	if (csg_vdom_register_surface(CSG_SURF_ID_AUX,           csg_uikit_aux_surface()))           count++;
	if (csg_vdom_register_surface(CSG_SURF_ID_HEADER,        csg_uikit_header_surface()))        count++;
	if (csg_vdom_register_surface(CSG_SURF_ID_MODELPOP,      csg_uikit_modelpop_surface()))      count++;
	if (csg_vdom_register_surface(CSG_SURF_ID_CHROME,        csg_uikit_chrome_surface()))        count++;
	if (csg_vdom_register_surface(CSG_SURF_ID_STATUS_EXPAND, csg_uikit_status_expand_surface())) count++;
	if (csg_vdom_register_surface(CSG_SURF_ID_MARKETPLACE,   csg_uikit_marketplace_surface()))   count++;
	if (csg_vdom_register_surface(CSG_SURF_ID_TERM_VIEW,     csg_uikit_term_view_surface()))     count++;
	if (csg_vdom_register_surface(CSG_SURF_ID_BROWSER,       csg_uikit_browser_surface()))       count++;
	if (csg_vdom_register_surface(CSG_SURF_ID_SWARM_PANEL,   csg_uikit_swarm_panel_surface()))   count++;
	if (csg_vdom_register_surface(CSG_SURF_ID_MCP,           csg_uikit_mcp_surface()))           count++;
	if (csg_vdom_register_surface(CSG_SURF_ID_EDITOR,        csg_uikit_editor_surface()))        count++;
	if (csg_vdom_register_surface(CSG_SURF_ID_OVERVIEW,      csg_uikit_overview_surface()))      count++;
	if (csg_vdom_register_surface(CSG_SURF_ID_HOTBOX,        csg_uikit_hotbox_surface()))        count++;
	if (csg_vdom_register_surface(CSG_SURF_ID_QRSYNC,        csg_uikit_qr_modal_surface()))      count++;
	if (csg_vdom_register_surface(CSG_SURF_ID_MCP_HUB,       csg_uikit_mcp_hub_surface()))       count++;
	return count;
}
