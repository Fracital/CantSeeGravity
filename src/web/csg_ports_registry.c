#include "csg_ports_registry.h"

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
	return count;
}
