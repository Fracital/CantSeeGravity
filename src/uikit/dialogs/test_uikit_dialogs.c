#undef NDEBUG
#include "uikit/dialogs/csg_uikit_dialogs.h"
#include "web/csg_vdom.h"

#include <assert.h>
#include <stdio.h>
#include <string.h>

typedef struct {
	uint16_t last_node;
	uint16_t last_handler;
	uint32_t count;
} test_ev_ctx_t;

static void on_test_event(void *user, uint16_t node_id, uint16_t handler_id,
                          csg_dom_event_type_t type, const char *payload, size_t len) {
	(void)type;
	(void)payload;
	(void)len;
	test_ev_ctx_t *ctx = (test_ev_ctx_t *)user;
	ctx->last_node    = node_id;
	ctx->last_handler = handler_id;
	ctx->count++;
}

int main(void) {
	/* 1. Verify surface descriptor and VDOM mount */
	const csg_uikit_surface_t *surf = csg_uikit_dialogs_surface();
	assert(surf != NULL);
	assert(strcmp(surf->name, "dialogs") == 0);
	assert(surf->node_count > 0 && surf->node_count <= CSG_VDOM_MAX_NODES);
	assert(surf->token_count > 0);
	assert(surf->event_count > 0);

	csg_vdom_t vdom;
	test_ev_ctx_t ev_ctx = {0};
	csg_vdom_init(&vdom, on_test_event, &ev_ctx);
	csg_vdom_begin_frame(&vdom);
	csg_vdom_mount_surface(&vdom, surf);
	uint32_t ops = csg_vdom_commit(&vdom);
	assert(ops > 0);
	assert(vdom.alloc_count == 0);
	assert(csg_vdom_front(&vdom)->count == surf->node_count);

	/* 2. Zero-alloc idle invariant */
	assert(csg_vdom_idle_tick(&vdom) == 0);
	assert(vdom.alloc_count == 0);

	/* 3. Verify event dispatch through VDOM */
	assert(csg_vdom_dispatch_event(&vdom, CSG_DIALOGS_NODE_MODAL_CLOSE, CSG_EV_CLICK, NULL, 0));
	assert(ev_ctx.last_node == CSG_DIALOGS_NODE_MODAL_CLOSE);
	assert(ev_ctx.last_handler == CSG_DIALOGS_EV_MODAL_CLOSE);

	assert(csg_vdom_dispatch_event(&vdom, CSG_DIALOGS_NODE_TOAST_DISMISS, CSG_EV_CLICK, NULL, 0));
	assert(ev_ctx.last_handler == CSG_DIALOGS_EV_TOAST_DISMISS);
	assert(csg_vdom_dispatch_event(&vdom, CSG_DIALOGS_NODE_SSH_CONNECT_BTN, CSG_EV_CLICK, NULL, 0));
	assert(ev_ctx.last_handler == CSG_DIALOGS_EV_SSH_CONNECT);
	assert(ev_ctx.count == 3);
	assert(csg_uikit_dialogs_find_node(CSG_DIALOGS_NODE_SSH_DIALOG) != NULL);
	assert(csg_uikit_dialogs_find_node(CSG_DIALOGS_NODE_SSH_PROJECT_ITEM) != NULL);

	/* 4. Verify data-driven overlay registry and z-index layer ordering */
	size_t reg_count = 0;
	const csg_overlay_def_t *reg = csg_uikit_dialogs_registry(&reg_count);
	assert(reg != NULL && reg_count == 18);
	assert(csg_uikit_dialogs_find_overlay("qr-sync-modal") != NULL);
	assert(csg_uikit_dialogs_find_node(CSG_DIALOGS_NODE_QR_FRAME) != NULL);
	assert(csg_uikit_dialogs_find_node(CSG_DIALOGS_NODE_QR_SVG_SLOT) != NULL);
	assert(csg_uikit_dialogs_find_node(CSG_DIALOGS_NODE_QR_WORDS_GRID) != NULL);
	assert(csg_uikit_dialogs_find_overlay("ssh-connect-dialog") != NULL);
	assert(csg_uikit_dialogs_find_overlay("confirm-delete-conversation") != NULL);
	assert(csg_uikit_dialogs_find_overlay("confirm-archive-conversation") != NULL);
	assert(csg_uikit_dialogs_find_overlay("rename-conversation-dialog") != NULL);

	const csg_overlay_def_t *drawer  = csg_uikit_dialogs_find_overlay("mobile-sidebar-drawer");
	const csg_overlay_def_t *sheet   = csg_uikit_dialogs_find_overlay("bottom-sheet-aux-drawer");
	const csg_overlay_def_t *modal   = csg_uikit_dialogs_find_overlay("modal-dialog-standard");
	const csg_overlay_def_t *search  = csg_uikit_dialogs_find_overlay("search-quick-input-modal");
	const csg_overlay_def_t *popover = csg_uikit_dialogs_find_overlay("popover-dropdown-panel");
	const csg_overlay_def_t *toast   = csg_uikit_dialogs_find_overlay("toast-notification-stack");
	const csg_overlay_def_t *tooltip = csg_uikit_dialogs_find_overlay("compact-tooltip");
	assert(drawer && sheet && modal && search && popover && toast && tooltip);
	assert(drawer->z_index < sheet->z_index);
	assert(sheet->z_index < modal->z_index);
	assert(modal->z_index < search->z_index);
	assert(search->z_index < popover->z_index);
	assert(popover->z_index < toast->z_index);
	assert(toast->z_index < tooltip->z_index);

	/* 5. Verify @ui-settings Settings modal reference geometry agreement */
	const csg_settings_modal_ref_t *sref = csg_uikit_dialogs_settings_ref();
	assert(sref->z_index == CSG_OVERLAY_Z_MODAL);
	assert(sref->dialog_x == 403.0f && sref->dialog_y == 98.0f);
	assert(sref->dialog_w == 1024.0f && sref->dialog_h == 786.0f);
	assert(sref->close_x == 1382.0f && sref->close_y == 115.0f);
	assert(sref->search_x == 413.0f && sref->search_y == 112.0f);

	/* 6. Verify tokens */
	assert(strcmp(csg_uikit_dialogs_find_token("--card"), "#191919") == 0);
	assert(strcmp(csg_uikit_dialogs_find_token("--primary"), "#007acc") == 0);
	assert(strcmp(csg_uikit_dialogs_find_token("--error"), "#de5555") == 0);

	printf("test_uikit_dialogs PASS: %zu nodes, %zu tokens, %zu events, %zu overlays, %u patch ops, 0 allocs\n",
	       surf->node_count, surf->token_count, surf->event_count, reg_count, ops);
	return 0;
}
