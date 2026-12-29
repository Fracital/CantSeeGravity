#include "csg_uikit_dialogs.h"

#include <string.h>

/*
 * Static-const Antigravity Overlay Registry & VDOM Surface Descriptor.
 * Zero heap allocation, zero idle timers, static const data only.
 */

static const csg_settings_modal_ref_t k_settings_ref = {
	.z_index    = CSG_OVERLAY_Z_MODAL,
	.backdrop_x = 0.0f,    .backdrop_y = 0.0f,   .backdrop_w = 1829.0f, .backdrop_h = 983.0f,
	.dialog_x   = 403.0f,  .dialog_y   = 98.0f,  .dialog_w   = 1024.0f, .dialog_h   = 786.0f,
	.close_x    = 1382.0f, .close_y    = 115.0f, .close_w    = 28.0f,   .close_h    = 28.0f,
	.search_x   = 413.0f,  .search_y   = 112.0f, .search_w   = 206.0f,  .search_h   = 30.0f
};

static const csg_overlay_def_t k_overlay_registry[] = {
	{
		.id              = "settings-modal",
		.kind            = CSG_OVERLAY_DIALOG,
		.trigger_id      = "btn-settings",
		.z_index         = CSG_OVERLAY_Z_MODAL,
		.backdrop_z      = CSG_OVERLAY_Z_MODAL,
		.dismiss_flags   = CSG_DISMISS_ESCAPE | CSG_DISMISS_OUTSIDE_PRESS | CSG_DISMISS_CLOSE_BUTTON,
		.modal           = true,
		.focus_trap      = true,
		.x               = 403.0f, .y = 98.0f, .w = 1024.0f, .h = 786.0f,
		.route_or_action = "/settings",
		.source_artifact = "parity/dom/menus/diffs/08_settings_modal.json (ref; owned by @ui-settings)"
	},
	{
		.id              = "modal-dialog-standard",
		.kind            = CSG_OVERLAY_DIALOG,
		.trigger_id      = "trigger-modal-standard",
		.z_index         = CSG_OVERLAY_Z_MODAL,
		.backdrop_z      = CSG_OVERLAY_Z_MODAL,
		.dismiss_flags   = CSG_DISMISS_ESCAPE | CSG_DISMISS_OUTSIDE_PRESS | CSG_DISMISS_CLOSE_BUTTON,
		.modal           = true,
		.focus_trap      = true,
		.x               = 658.0f, .y = 311.0f, .w = 512.0f, .h = 360.0f,
		.route_or_action = "dialog:standard:open",
		.source_artifact = "parity/reverse/bundles/main.js@4082600 (ZI)"
	},
	{
		.id              = "confirm-alert-dialog",
		.kind            = CSG_OVERLAY_ALERTDIALOG,
		.trigger_id      = "trigger-confirm-alert",
		.z_index         = CSG_OVERLAY_Z_MODAL,
		.backdrop_z      = CSG_OVERLAY_Z_MODAL,
		.dismiss_flags   = CSG_DISMISS_ESCAPE | CSG_DISMISS_OUTSIDE_PRESS | CSG_DISMISS_CLOSE_BUTTON,
		.modal           = true,
		.focus_trap      = true,
		.x               = 690.0f, .y = 391.0f, .w = 448.0f, .h = 200.0f,
		.route_or_action = "dialog:confirm:delete",
		.source_artifact = "parity/reverse/bundles/main.js@7173961 (voice-delete-recordings-modal)"
	},
	{
		.id              = "confirm-delete-conversation",
		.kind            = CSG_OVERLAY_ALERTDIALOG,
		.trigger_id      = "trigger-delete-conversation",
		.z_index         = CSG_OVERLAY_Z_MODAL,
		.backdrop_z      = CSG_OVERLAY_Z_MODAL,
		.dismiss_flags   = CSG_DISMISS_ESCAPE | CSG_DISMISS_OUTSIDE_PRESS | CSG_DISMISS_CLOSE_BUTTON,
		.modal           = true,
		.focus_trap      = true,
		.x               = 690.0f, .y = 391.0f, .w = 448.0f, .h = 200.0f,
		.route_or_action = "conversation:delete",
		.source_artifact = "parity/reverse/bundles/main.js@10157425 (confirm-delete-conversation)"
	},
	{
		.id              = "confirm-archive-conversation",
		.kind            = CSG_OVERLAY_ALERTDIALOG,
		.trigger_id      = "trigger-archive-conversation",
		.z_index         = CSG_OVERLAY_Z_MODAL,
		.backdrop_z      = CSG_OVERLAY_Z_MODAL,
		.dismiss_flags   = CSG_DISMISS_ESCAPE | CSG_DISMISS_OUTSIDE_PRESS | CSG_DISMISS_CLOSE_BUTTON,
		.modal           = true,
		.focus_trap      = true,
		.x               = 690.0f, .y = 391.0f, .w = 448.0f, .h = 200.0f,
		.route_or_action = "conversation:archive",
		.source_artifact = "parity/reverse/bundles/main.js@10156585 (confirm-archive-conversation)"
	},
	{
		.id              = "rename-conversation-dialog",
		.kind            = CSG_OVERLAY_DIALOG,
		.trigger_id      = "trigger-rename-conversation",
		.z_index         = CSG_OVERLAY_Z_MODAL,
		.backdrop_z      = CSG_OVERLAY_Z_MODAL,
		.dismiss_flags   = CSG_DISMISS_ESCAPE | CSG_DISMISS_OUTSIDE_PRESS | CSG_DISMISS_CLOSE_BUTTON,
		.modal           = true,
		.focus_trap      = true,
		.x               = 690.0f, .y = 391.0f, .w = 448.0f, .h = 200.0f,
		.route_or_action = "conversation:rename",
		.source_artifact = "parity/reverse/bundles/main.js@10225225 (rename-conversation-input)"
	},
	{
		.id              = "ssh-connect-dialog",
		.kind            = CSG_OVERLAY_DIALOG,
		.trigger_id      = "trigger-ssh-connect",
		.z_index         = CSG_OVERLAY_Z_MODAL,
		.backdrop_z      = CSG_OVERLAY_Z_MODAL,
		.dismiss_flags   = CSG_DISMISS_ESCAPE | CSG_DISMISS_OUTSIDE_PRESS | CSG_DISMISS_CLOSE_BUTTON,
		.modal           = true,
		.focus_trap      = true,
		.x               = 658.0f, .y = 311.0f, .w = 512.0f, .h = 320.0f,
		.route_or_action = "ssh:connect",
		.source_artifact = "parity/reverse/bundles/main.js@9923334 (ssh-connect-dialog)"
	},
	{
		.id              = "qr-sync-modal",
		.kind            = CSG_OVERLAY_DIALOG,
		.trigger_id      = "trigger-qr-sync-modal",
		.z_index         = CSG_OVERLAY_Z_MODAL,
		.backdrop_z      = CSG_OVERLAY_Z_MODAL,
		.dismiss_flags   = CSG_DISMISS_ESCAPE | CSG_DISMISS_OUTSIDE_PRESS | CSG_DISMISS_CLOSE_BUTTON,
		.modal           = true,
		.focus_trap      = true,
		.x               = 634.5f, .y = 161.5f, .w = 560.0f, .h = 660.0f,
		.route_or_action = "/v1/trust/qr-code",
		.source_artifact = "docs/sync/qr-enrollment-spec.md (560x660 dead-center glass modal, 240x240 SVG QR, 25 words)"
	},
	{
		.id              = "permissions-form-dialog",
		.kind            = CSG_OVERLAY_DIALOG,
		.trigger_id      = "trigger-permissions-dialog",
		.z_index         = CSG_OVERLAY_Z_MODAL,
		.backdrop_z      = CSG_OVERLAY_Z_MODAL,
		.dismiss_flags   = CSG_DISMISS_ESCAPE | CSG_DISMISS_OUTSIDE_PRESS | CSG_DISMISS_CLOSE_BUTTON,
		.modal           = true,
		.focus_trap      = true,
		.x               = 594.0f, .y = 271.0f, .w = 640.0f, .h = 440.0f,
		.route_or_action = "/plugins",
		.source_artifact = "parity/reverse/bundles/main.js@9150658 (declared-permissions-dialog)"
	},
	{
		.id              = "media-lightbox-modal",
		.kind            = CSG_OVERLAY_DIALOG,
		.trigger_id      = "trigger-media-lightbox",
		.z_index         = CSG_OVERLAY_Z_MODAL,
		.backdrop_z      = CSG_OVERLAY_Z_MODAL,
		.dismiss_flags   = CSG_DISMISS_ESCAPE | CSG_DISMISS_OUTSIDE_PRESS | CSG_DISMISS_CLOSE_BUTTON,
		.modal           = true,
		.focus_trap      = true,
		.x               = 214.0f, .y = 98.0f, .w = 1400.0f, .h = 786.0f,
		.route_or_action = "dialog:media:preview",
		.source_artifact = "parity/reverse/bundles/main.js@4095997 (media-modal)"
	},
	{
		.id              = "search-quick-input-modal",
		.kind            = CSG_OVERLAY_DIALOG,
		.trigger_id      = "trigger-search-modal",
		.z_index         = CSG_OVERLAY_Z_QUICK_INPUT,
		.backdrop_z      = CSG_OVERLAY_Z_QUICK_INPUT,
		.dismiss_flags   = CSG_DISMISS_ESCAPE | CSG_DISMISS_OUTSIDE_PRESS,
		.modal           = true,
		.focus_trap      = true,
		.x               = 594.0f, .y = 246.0f, .w = 640.0f, .h = 520.0f,
		.route_or_action = "dialog:search:conversations",
		.source_artifact = "parity/reverse/bundles/main.js@10070368; parity/screenshots/07_search_modal.png"
	},
	{
		.id              = "popover-dropdown-panel",
		.kind            = CSG_OVERLAY_POPOVER,
		.trigger_id      = "trigger-popover-panel",
		.z_index         = CSG_OVERLAY_Z_POPOVER,
		.backdrop_z      = 0,
		.dismiss_flags   = CSG_DISMISS_ESCAPE | CSG_DISMISS_OUTSIDE_PRESS,
		.modal           = false,
		.focus_trap      = false,
		.x               = 662.0f, .y = 717.0f, .w = 160.0f, .h = 195.0f,
		.route_or_action = "popover:add_context",
		.source_artifact = "parity/dom/menus/diffs/09_composer_plus_menu.json; main.js@6658461"
	},
	{
		.id              = "bottom-sheet-aux-drawer",
		.kind            = CSG_OVERLAY_SHEET,
		.trigger_id      = "trigger-bottom-sheet",
		.z_index         = CSG_OVERLAY_Z_SHEET_VIEWPORT,
		.backdrop_z      = CSG_OVERLAY_Z_SHEET_BACKDROP,
		.dismiss_flags   = CSG_DISMISS_ESCAPE | CSG_DISMISS_OUTSIDE_PRESS | CSG_DISMISS_CLOSE_BUTTON | CSG_DISMISS_SWIPE_DOWN,
		.modal           = true,
		.focus_trap      = true,
		.x               = 574.0f, .y = 540.0f, .w = 680.0f, .h = 443.0f,
		.route_or_action = "sheet:aux:open",
		.source_artifact = "parity/reverse/bundles/main.js@4588497 (bottom-sheet)"
	},
	{
		.id              = "mobile-sidebar-drawer",
		.kind            = CSG_OVERLAY_DRAWER,
		.trigger_id      = "trigger-sidebar-drawer",
		.z_index         = CSG_OVERLAY_Z_SIDEBAR_DRAWER,
		.backdrop_z      = CSG_OVERLAY_Z_SIDEBAR_BACKDROP,
		.dismiss_flags   = CSG_DISMISS_ESCAPE | CSG_DISMISS_OUTSIDE_PRESS | CSG_DISMISS_CLOSE_BUTTON,
		.modal           = true,
		.focus_trap      = true,
		.x               = 0.0f, .y = 0.0f, .w = 256.0f, .h = 983.0f,
		.route_or_action = "drawer:sidebar:toggle",
		.source_artifact = "parity/reverse/bundles/main.js@12076030 (sidebar-popover-backdrop)"
	},
	{
		.id              = "webview-prompt-card",
		.kind            = CSG_OVERLAY_DIALOG,
		.trigger_id      = "trigger-webview-prompt",
		.z_index         = CSG_OVERLAY_Z_WEBVIEW_CARD,
		.backdrop_z      = 0,
		.dismiss_flags   = CSG_DISMISS_ESCAPE | CSG_DISMISS_CLOSE_BUTTON,
		.modal           = false,
		.focus_trap      = false,
		.x               = 704.0f, .y = 72.0f, .w = 420.0f, .h = 176.0f,
		.route_or_action = "browser:text",
		.source_artifact = "parity/reverse/bundles/main.js@6878018 (webview-prompt-card)"
	},
	{
		.id              = "toast-notification-stack",
		.kind            = CSG_OVERLAY_TOAST,
		.trigger_id      = "trigger-toast-push",
		.z_index         = CSG_OVERLAY_Z_TOAST,
		.backdrop_z      = 0,
		.dismiss_flags   = CSG_DISMISS_CLOSE_BUTTON | CSG_DISMISS_SWIPE_DOWN | CSG_DISMISS_TIMEOUT,
		.modal           = false,
		.focus_trap      = false,
		.x               = 1433.0f, .y = 895.0f, .w = 384.0f, .h = 76.0f,
		.route_or_action = "toast:push",
		.source_artifact = "parity/reverse/bundles/main.js@10123406, @10133586"
	},
	{
		.id              = "agent-input-banner",
		.kind            = CSG_OVERLAY_BANNER,
		.trigger_id      = "trigger-input-banner",
		.z_index         = CSG_OVERLAY_Z_BASE,
		.backdrop_z      = 0,
		.dismiss_flags   = CSG_DISMISS_CLOSE_BUTTON,
		.modal           = false,
		.focus_trap      = false,
		.x               = 669.0f, .y = 833.0f, .w = 740.0f, .h = 104.0f,
		.route_or_action = "banner:holiday_reset:dismiss",
		.source_artifact = "parity/dom/geometry.json [804..816]; parity/css/computed_styles.json [804]"
	},
	{
		.id              = "compact-tooltip",
		.kind            = CSG_OVERLAY_TOOLTIP,
		.trigger_id      = NULL,
		.z_index         = CSG_OVERLAY_Z_TOOLTIP,
		.backdrop_z      = 0,
		.dismiss_flags   = CSG_DISMISS_ESCAPE | CSG_DISMISS_POINTER_OUT | CSG_DISMISS_SCROLL,
		.modal           = false,
		.focus_trap      = false,
		.x               = 0.0f, .y = 0.0f, .w = 180.0f, .h = 28.0f,
		.route_or_action = "tooltip:show",
		.source_artifact = "parity/reverse/bundles/main.js@4061853 (OEb zIndex: 8000)"
	}
};

static const csg_uikit_node_t k_dialog_nodes[] = {
	/* Root overlay portal host (viewport 1829x983) */
	{ CSG_DIALOGS_NODE_ROOT, 0, "div", "agy-overlay-root", "agy-overlay-root", NULL,
	  0.0f, 0.0f, 1829.0f, 1017.69f, 0, 0 },

	/* 1. Standard Modal Shell (YI / ZI, z-[5000]) */
	{ CSG_DIALOGS_NODE_MODAL_SHELL, CSG_DIALOGS_NODE_ROOT, "div", "modal-dialog-standard", "agy-overlay-hidden", NULL,
	  0.0f, 0.0f, 1829.0f, 140.84f, CSG_DIALOGS_EV_MODAL_KEYDOWN, CSG_DIALOGS_EVMASK_KEYDOWN },
	{ CSG_DIALOGS_NODE_MODAL_BACKDROP, CSG_DIALOGS_NODE_MODAL_SHELL, "div", "modal-backdrop", "agy-modal-backdrop animate-backdropFadeIn", NULL,
	  0.0f, 0.0f, 1829.0f, 0.0f, CSG_DIALOGS_EV_MODAL_BACKDROP, CSG_DIALOGS_EVMASK_CLICK },
	{ CSG_DIALOGS_NODE_MODAL_POSITIONER, CSG_DIALOGS_NODE_MODAL_SHELL, "div", "modal-positioner", "agy-modal-positioner animate-modalFadeIn", NULL,
	  0.0f, 0.0f, 1829.0f, 140.84f, 0, 0 },
	{ CSG_DIALOGS_NODE_MODAL_DIALOG, CSG_DIALOGS_NODE_MODAL_POSITIONER, "div", "modal-dialog-frame", "agy-dialog animate-modalScaleIn", NULL,
	  0.0f, 0.0f, 512.0f, 140.84f, 0, 0 },
	{ CSG_DIALOGS_NODE_MODAL_HEADER, CSG_DIALOGS_NODE_MODAL_DIALOG, "div", "modal-header", "agy-dialog-header", NULL,
	  17.0f, 17.0f, 478.0f, 85.84f, 0, 0 },
	{ CSG_DIALOGS_NODE_MODAL_TITLE, CSG_DIALOGS_NODE_MODAL_HEADER, "h2", "modal-title", "agy-dialog-title", "Modal Dialog",
	  17.0f, 34.42f, 478.0f, 30.0f, 0, 0 },
	{ CSG_DIALOGS_NODE_MODAL_CLOSE, CSG_DIALOGS_NODE_MODAL_HEADER, "button", "modal-close", "agy-dialog-close", "Close",
	  17.0f, 81.84f, 50.08f, 21.0f, CSG_DIALOGS_EV_MODAL_CLOSE, CSG_DIALOGS_EVMASK_CLICK },
	{ CSG_DIALOGS_NODE_MODAL_BODY, CSG_DIALOGS_NODE_MODAL_DIALOG, "div", "modal-body", "agy-dialog-body", NULL,
	  17.0f, 102.84f, 478.0f, 0.0f, 0, 0 },
	{ CSG_DIALOGS_NODE_MODAL_FOOTER, CSG_DIALOGS_NODE_MODAL_DIALOG, "div", "modal-footer", "agy-dialog-footer", NULL,
	  17.0f, 102.84f, 478.0f, 21.0f, 0, 0 },
	{ CSG_DIALOGS_NODE_MODAL_CANCEL, CSG_DIALOGS_NODE_MODAL_FOOTER, "button", "modal-cancel", "agy-btn agy-btn--secondary", "Cancel",
	  17.0f, 102.84f, 57.5f, 21.0f, CSG_DIALOGS_EV_MODAL_CLOSE, CSG_DIALOGS_EVMASK_CLICK },
	{ CSG_DIALOGS_NODE_MODAL_CONFIRM, CSG_DIALOGS_NODE_MODAL_FOOTER, "button", "modal-confirm", "agy-btn agy-btn--primary", "Confirm",
	  78.95f, 102.84f, 62.66f, 21.0f, CSG_DIALOGS_EV_MODAL_CONFIRM, CSG_DIALOGS_EVMASK_CLICK },

	/* 2. Search / Quick Input Modal (z-[5050], 07_search_modal.png) */
	{ CSG_DIALOGS_NODE_QUICK_INPUT_LAYER, CSG_DIALOGS_NODE_ROOT, "div", "search-quick-input-modal", "agy-overlay-hidden agy-quick-input-layer", NULL,
	  0.0f, 140.84f, 1829.0f, 23.0f, 0, 0 },
	{ CSG_DIALOGS_NODE_QUICK_INPUT_BOX, CSG_DIALOGS_NODE_QUICK_INPUT_LAYER, "div", "quick-input-widget", "quick-input-widget surface-glass", NULL,
	  0.0f, 140.84f, 640.0f, 23.0f, 0, 0 },
	{ CSG_DIALOGS_NODE_QUICK_INPUT_FIELD, CSG_DIALOGS_NODE_QUICK_INPUT_BOX, "input", "quick-input-field", "quick-input-field", NULL,
	  1.0f, 141.84f, 185.0f, 21.0f, CSG_DIALOGS_EV_QUICK_INPUT_CHANGE, CSG_DIALOGS_EVMASK_INPUT | CSG_DIALOGS_EVMASK_KEYDOWN },
	{ CSG_DIALOGS_NODE_QUICK_INPUT_LIST, CSG_DIALOGS_NODE_QUICK_INPUT_BOX, "div", "quick-input-list", "quick-input-list", NULL,
	  1.0f, 162.84f, 638.0f, 0.0f, CSG_DIALOGS_EV_QUICK_INPUT_SUBMIT, CSG_DIALOGS_EVMASK_CLICK },

	/* 3. Popover / Dropdown Panel (verbatim live_rip/dropdowns.json, 09_composer_plus_menu.json) */
	{ CSG_DIALOGS_NODE_POPOVER_POS, CSG_DIALOGS_NODE_ROOT, "div", "popover-dropdown-panel", "agy-overlay-hidden agy-popover-positioner", NULL,
	  0.0f, 163.84f, 1829.0f, 22.0f, 0, 0 },
	{ CSG_DIALOGS_NODE_POPOVER_PANEL, CSG_DIALOGS_NODE_POPOVER_POS, "div", "popover-panel", "agy-overlay surface-glass bg-card text-foreground rounded-[10px] border border-border shadow-md outline-none no-focus-ring min-w-[160px] scrollbar-none flex flex-col animate-slideIn origin-[var(--transform-origin)] overflow-y-auto p-1 gap-px", NULL,
	  0.0f, 163.84f, 1829.0f, 22.0f, CSG_DIALOGS_EV_POPOVER_DISMISS, CSG_DIALOGS_EVMASK_KEYDOWN },
	{ CSG_DIALOGS_NODE_POPOVER_HEADING, CSG_DIALOGS_NODE_POPOVER_PANEL, "div", "popover-heading", "agy-popover-heading text-sm px-2 pb-1 text-muted-foreground font-medium select-none", "Add Context",
	  1.0f, 164.84f, 1827.0f, 20.0f, 0, 0 },

	/* 4. Bottom Sheet / Aux Drawer (JM @4588497, z-4000/4001) */
	{ CSG_DIALOGS_NODE_SHEET_BACKDROP, CSG_DIALOGS_NODE_ROOT, "div", "bottom-sheet-backdrop", "agy-overlay-hidden aux-drawer-backdrop", NULL,
	  0.0f, 0.0f, 1829.0f, 983.0f, CSG_DIALOGS_EV_SHEET_DISMISS, CSG_DIALOGS_EVMASK_CLICK },
	{ CSG_DIALOGS_NODE_SHEET_VIEWPORT, CSG_DIALOGS_NODE_ROOT, "div", "bottom-sheet-viewport", "agy-overlay-hidden aux-drawer-viewport", NULL,
	  0.0f, 185.84f, 1829.0f, 1.0f, 0, 0 },
	{ CSG_DIALOGS_NODE_SHEET_POPUP, CSG_DIALOGS_NODE_SHEET_VIEWPORT, "div", "bottom-sheet-aux-drawer", "aux-drawer-popup", NULL,
	  0.0f, 185.84f, 1829.0f, 1.0f, CSG_DIALOGS_EV_SHEET_DISMISS, CSG_DIALOGS_EVMASK_KEYDOWN },
	{ CSG_DIALOGS_NODE_SHEET_GRABBER, CSG_DIALOGS_NODE_SHEET_POPUP, "div", "bottom-sheet-grabber", "aux-drawer-grabber", NULL,
	  1.0f, 186.84f, 1827.0f, 0.0f, 0, 0 },

	/* 5. Mobile Sidebar Drawer (main.js@12076030, z-40/50) */
	{ CSG_DIALOGS_NODE_DRAWER_BACKDROP, CSG_DIALOGS_NODE_ROOT, "div", "sidebar-popover-backdrop", "agy-overlay-hidden agy-sidebar-drawer-backdrop", NULL,
	  0.0f, 0.0f, 1829.0f, 983.0f, CSG_DIALOGS_EV_DRAWER_DISMISS, CSG_DIALOGS_EVMASK_CLICK },
	{ CSG_DIALOGS_NODE_DRAWER_PANEL, CSG_DIALOGS_NODE_ROOT, "aside", "mobile-sidebar-drawer", "agy-overlay-hidden agy-sidebar-drawer surface-opaque", NULL,
	  0.0f, 186.84f, 1829.0f, 0.0f, CSG_DIALOGS_EV_DRAWER_DISMISS, CSG_DIALOGS_EVMASK_KEYDOWN },

	/* 6. Webview Prompt Card (main.js@6878018, z-[6000]) */
	{ CSG_DIALOGS_NODE_WEBVIEW_CARD, CSG_DIALOGS_NODE_ROOT, "div", "webview-prompt-card", "agy-overlay-hidden agy-webview-prompt-card", NULL,
	  -210.0f, 186.84f, 420.0f, 55.0f, 0, 0 },
	{ CSG_DIALOGS_NODE_WEBVIEW_INPUT, CSG_DIALOGS_NODE_WEBVIEW_CARD, "input", "webview-prompt-input", "agy-webview-prompt-input", NULL,
	  -193.0f, 203.84f, 185.0f, 21.0f, CSG_DIALOGS_EV_WEBVIEW_SUBMIT, CSG_DIALOGS_EVMASK_INPUT | CSG_DIALOGS_EVMASK_SUBMIT },
	{ CSG_DIALOGS_NODE_WEBVIEW_SUBMIT, CSG_DIALOGS_NODE_WEBVIEW_CARD, "button", "webview-prompt-ok", "agy-btn agy-btn--primary", "OK",
	  -4.5f, 203.84f, 35.27f, 21.0f, CSG_DIALOGS_EV_WEBVIEW_SUBMIT, CSG_DIALOGS_EVMASK_CLICK },

	/* 7. Inline Composer Banner (parity/dom/geometry.json [804..816]) */
	{ CSG_DIALOGS_NODE_BANNER_ROOT, CSG_DIALOGS_NODE_ROOT, "div", "agent-input-banner", "agy-input-banner", NULL,
	  0.0f, 186.84f, 1829.0f, 61.0f, 0, 0 },
	{ CSG_DIALOGS_NODE_BANNER_TITLE, CSG_DIALOGS_NODE_BANNER_ROOT, "div", "banner-title", "agy-banner-title", "A holiday reset, on us",
	  0.0f, 186.84f, 1829.0f, 20.0f, 0, 0 },
	{ CSG_DIALOGS_NODE_BANNER_BODY, CSG_DIALOGS_NODE_BANNER_ROOT, "div", "banner-body", "agy-banner-body", "Your Gemini usage limits have been reset!",
	  0.0f, 206.84f, 1829.0f, 20.0f, 0, 0 },
	{ CSG_DIALOGS_NODE_BANNER_CTA, CSG_DIALOGS_NODE_BANNER_ROOT, "button", "banner-cta", "agy-btn agy-btn--secondary agy-btn--xs", "Got it",
	  0.0f, 226.84f, 47.86f, 21.0f, CSG_DIALOGS_EV_BANNER_DISMISS, CSG_DIALOGS_EVMASK_CLICK },
	{ CSG_DIALOGS_NODE_BANNER_CLOSE, CSG_DIALOGS_NODE_BANNER_ROOT, "button", "banner-close", "agy-dialog-close", "Dismiss",
	  51.36f, 226.84f, 62.66f, 21.0f, CSG_DIALOGS_EV_BANNER_DISMISS, CSG_DIALOGS_EVMASK_CLICK },

	/* 8. Toast Viewport & Root (t2d/s2d, z-[7000], limit 5) */
	{ CSG_DIALOGS_NODE_TOAST_VIEWPORT, CSG_DIALOGS_NODE_ROOT, "div", "toast-notification-stack", "toast-viewport", NULL,
	  1433.0f, 971.0f, 384.0f, 0.0f, 0, 0 },
	{ CSG_DIALOGS_NODE_TOAST_ROOT, CSG_DIALOGS_NODE_TOAST_VIEWPORT, "div", "toast-item-0", "toast-root agy-toast surface-glass", NULL,
	  1433.0f, 928.0f, 384.0f, 43.0f, 0, 0 },
	{ CSG_DIALOGS_NODE_TOAST_TITLE, CSG_DIALOGS_NODE_TOAST_ROOT, "div", "toast-title-0", "toast-title", "Notifications",
	  1434.0f, 929.0f, 382.0f, 20.0f, 0, 0 },
	{ CSG_DIALOGS_NODE_TOAST_DESC, CSG_DIALOGS_NODE_TOAST_ROOT, "div", "toast-desc-0", "toast-description", NULL,
	  1434.0f, 949.0f, 382.0f, 0.0f, 0, 0 },
	{ CSG_DIALOGS_NODE_TOAST_DISMISS, CSG_DIALOGS_NODE_TOAST_ROOT, "button", "toast-dismiss-0", "agy-dialog-close", "Dismiss",
	  1434.0f, 949.0f, 62.66f, 21.0f, CSG_DIALOGS_EV_TOAST_DISMISS, CSG_DIALOGS_EVMASK_CLICK },

	/* 9. Compact Tooltip (UI / REb / OEb @4061853, z-index: 8000) */
	{ CSG_DIALOGS_NODE_TOOLTIP, CSG_DIALOGS_NODE_ROOT, "div", "compact-tooltip", "compact-tooltip surface-glass agy-overlay-hidden", NULL,
	  0.0f, 247.84f, 320.0f, 10.0f, 0, 0 },

	/* 10. SSH & Remote Connection Dialog (main.js:L19542..19559, L20274; ui-dialogs-0001..0018) */
	{ CSG_DIALOGS_NODE_SSH_DIALOG, CSG_DIALOGS_NODE_ROOT, "div", "ssh-connect-dialog", "agy-dialog agy-overlay-hidden", NULL,
	  0.0f, 257.84f, 512.0f, 289.0f, 0, 0 },
	{ CSG_DIALOGS_NODE_SSH_HOST_INPUT, CSG_DIALOGS_NODE_SSH_DIALOG, "input", "ssh-connect-host-input", "agy-webview-prompt-input", NULL,
	  17.0f, 274.84f, 478.0f, 21.0f, CSG_DIALOGS_EV_SSH_HOST_INPUT, CSG_DIALOGS_EVMASK_INPUT | CSG_DIALOGS_EVMASK_KEYDOWN },
	{ CSG_DIALOGS_NODE_SSH_CONNECT_BTN, CSG_DIALOGS_NODE_SSH_DIALOG, "button", "ssh-connect-button", "agy-btn agy-btn--primary", "Connect",
	  17.0f, 295.84f, 478.0f, 21.0f, CSG_DIALOGS_EV_SSH_CONNECT, CSG_DIALOGS_EVMASK_CLICK },
	{ CSG_DIALOGS_NODE_SSH_VALIDATION, CSG_DIALOGS_NODE_SSH_DIALOG, "p", "ssh-connect-validation", "agy-ssh-validation", NULL,
	  17.0f, 330.84f, 478.0f, 0.0f, 0, 0 },
	{ CSG_DIALOGS_NODE_SSH_PROGRESS, CSG_DIALOGS_NODE_SSH_DIALOG, "div", "ssh-connect-progress", "agy-ssh-progress", "Connecting to SSH host...",
	  17.0f, 344.84f, 478.0f, 20.0f, 0, 0 },
	{ CSG_DIALOGS_NODE_SSH_ERROR, CSG_DIALOGS_NODE_SSH_DIALOG, "div", "ssh-connect-error", "agy-ssh-error", NULL,
	  17.0f, 364.84f, 478.0f, 0.0f, 0, 0 },
	{ CSG_DIALOGS_NODE_SSH_CONFIG_FILE, CSG_DIALOGS_NODE_SSH_DIALOG, "div", "ssh-config-file", "agy-ssh-config-file", NULL,
	  17.0f, 364.84f, 478.0f, 21.0f, 0, 0 },
	{ CSG_DIALOGS_NODE_SSH_CONFIG_NAME, CSG_DIALOGS_NODE_SSH_CONFIG_FILE, "span", "ssh-config-file-name", "agy-ssh-config-name", "~/.ssh/config",
	  17.0f, 366.84f, 91.92f, 16.0f, 0, 0 },
	{ CSG_DIALOGS_NODE_SSH_CONFIG_CHOOSE, CSG_DIALOGS_NODE_SSH_CONFIG_FILE, "button", "ssh-config-file-choose", "agy-btn agy-btn--secondary agy-btn--xs", "Choose",
	  113.38f, 364.84f, 61.95f, 21.0f, CSG_DIALOGS_EV_SSH_CONFIG_CHOOSE, CSG_DIALOGS_EVMASK_CLICK },
	{ CSG_DIALOGS_NODE_SSH_CONFIG_DEF, CSG_DIALOGS_NODE_SSH_CONFIG_FILE, "button", "ssh-config-file-use-default", "agy-btn agy-btn--secondary agy-btn--xs", "Use Default",
	  179.78f, 364.84f, 85.64f, 21.0f, CSG_DIALOGS_EV_SSH_CONFIG_DEFAULT, CSG_DIALOGS_EVMASK_CLICK },
	{ CSG_DIALOGS_NODE_SSH_GROUP_LABEL, CSG_DIALOGS_NODE_SSH_DIALOG, "div", "ssh-connect-host-group-label", "agy-popover-heading", "SSH Config Hosts",
	  17.0f, 385.84f, 478.0f, 20.0f, 0, 0 },
	{ CSG_DIALOGS_NODE_SSH_HOST_OPTION, CSG_DIALOGS_NODE_SSH_DIALOG, "button", "ssh-connect-host-option", "agy-popover-item", "devbox",
	  17.0f, 405.84f, 478.0f, 21.0f, CSG_DIALOGS_EV_SSH_HOST_SELECT, CSG_DIALOGS_EVMASK_CLICK },
	{ CSG_DIALOGS_NODE_SSH_HOST_ICON, CSG_DIALOGS_NODE_SSH_HOST_OPTION, "span", "ssh-connect-host-option-icon", "agy-ssh-host-icon", NULL,
	  234.5f, 408.84f, 0.0f, 15.0f, 0, 0 },
	{ CSG_DIALOGS_NODE_SSH_HOST_ACTION, CSG_DIALOGS_NODE_SSH_DIALOG, "button", "ssh-connect-host-action", "agy-dialog-close", "Hide",
	  17.0f, 426.84f, 478.0f, 21.0f, CSG_DIALOGS_EV_SSH_HOST_ACTION, CSG_DIALOGS_EVMASK_CLICK },
	{ CSG_DIALOGS_NODE_SSH_HIDDEN_TOGGLE, CSG_DIALOGS_NODE_SSH_DIALOG, "button", "ssh-connect-hidden-hosts-toggle", "agy-btn agy-btn--secondary agy-btn--xs", "Show hidden hosts",
	  17.0f, 447.84f, 478.0f, 21.0f, CSG_DIALOGS_EV_SSH_HIDDEN_TOGGLE, CSG_DIALOGS_EVMASK_CLICK },
	{ CSG_DIALOGS_NODE_SSH_HOST_LABEL, CSG_DIALOGS_NODE_SSH_DIALOG, "span", "ssh-host-label", "agy-ssh-host-label", "This Computer",
	  17.0f, 468.84f, 478.0f, 20.0f, 0, 0 },
	{ CSG_DIALOGS_NODE_SSH_SIGNIN_SUB, CSG_DIALOGS_NODE_SSH_DIALOG, "span", "ssh-sign-in-subtitle", "agy-ssh-signin-sub", "Sign in on remote host",
	  17.0f, 488.84f, 478.0f, 20.0f, 0, 0 },
	{ CSG_DIALOGS_NODE_SSH_PROJECT_ITEM, CSG_DIALOGS_NODE_SSH_DIALOG, "button", "ssh-host-project-item", "agy-popover-item", "Remote host",
	  17.0f, 508.84f, 478.0f, 21.0f, CSG_DIALOGS_EV_SSH_PROJECT_SELECT, CSG_DIALOGS_EVMASK_CLICK },

	/* 11. QR Sync Enrollment & Scanner Modal (docs/sync/qr-enrollment-spec.md, 560x660 dead-center @ 1829x983) */
	{ CSG_DIALOGS_NODE_QR_MODAL, CSG_DIALOGS_NODE_ROOT, "div", "qr-sync-modal", "agy-overlay-hidden", NULL,
	  0.0f, 546.84f, 1829.0f, 470.84f, 0, 0 },
	{ CSG_DIALOGS_NODE_QR_BACKDROP, CSG_DIALOGS_NODE_QR_MODAL, "div", "qr-sync-backdrop", "agy-modal-backdrop agy-modal-backdrop--blur", NULL,
	  0.0f, 546.84f, 1829.0f, 0.0f, CSG_DIALOGS_EV_QR_CLOSE, CSG_DIALOGS_EVMASK_CLICK },
	{ CSG_DIALOGS_NODE_QR_FRAME, CSG_DIALOGS_NODE_QR_MODAL, "div", "qr-sync-frame", "agy-dialog agy-qr-modal surface-glass", NULL,
	  0.0f, 546.84f, 512.0f, 470.84f, 0, 0 },
	{ CSG_DIALOGS_NODE_QR_HEADER, CSG_DIALOGS_NODE_QR_FRAME, "div", "qr-sync-header", "agy-dialog-header", NULL,
	  17.0f, 563.84f, 478.0f, 85.84f, 0, 0 },
	{ CSG_DIALOGS_NODE_QR_TITLE, CSG_DIALOGS_NODE_QR_HEADER, "h2", "qr-sync-title", "agy-dialog-title", "Link Device with Sync Chain",
	  17.0f, 581.27f, 478.0f, 30.0f, 0, 0 },
	{ CSG_DIALOGS_NODE_QR_CLOSE, CSG_DIALOGS_NODE_QR_HEADER, "button", "qr-sync-close", "agy-dialog-close", "Close",
	  17.0f, 628.69f, 50.08f, 21.0f, CSG_DIALOGS_EV_QR_CLOSE, CSG_DIALOGS_EVMASK_CLICK },
	{ CSG_DIALOGS_NODE_QR_TAB_PRESENT, CSG_DIALOGS_NODE_QR_FRAME, "button", "qr-tab-present", "agy-btn agy-btn--secondary", "Show QR & Words",
	  17.0f, 649.69f, 478.0f, 21.0f, CSG_DIALOGS_EV_QR_TAB_PRESENT, CSG_DIALOGS_EVMASK_CLICK },
	{ CSG_DIALOGS_NODE_QR_TAB_SCAN, CSG_DIALOGS_NODE_QR_FRAME, "button", "qr-tab-scan", "agy-btn agy-btn--secondary", "Scan / Paste Code",
	  17.0f, 670.69f, 478.0f, 21.0f, CSG_DIALOGS_EV_QR_TAB_SCAN, CSG_DIALOGS_EVMASK_CLICK },
	{ CSG_DIALOGS_NODE_QR_STATUS_BADGE, CSG_DIALOGS_NODE_QR_FRAME, "div", "qr-sync-status-badge", "agy-qr-status-badge", "Generating enrollment code...",
	  17.0f, 691.69f, 478.0f, 20.0f, 0, 0 },
	{ CSG_DIALOGS_NODE_QR_SVG_SLOT, CSG_DIALOGS_NODE_QR_FRAME, "div", "qr-sync-svg-slot", "agy-qr-svg-slot", NULL,
	  17.0f, 711.69f, 478.0f, 0.0f, 0, 0 },
	{ CSG_DIALOGS_NODE_QR_TTL, CSG_DIALOGS_NODE_QR_FRAME, "div", "qr-sync-ttl", "agy-qr-ttl", "Expires in 30:00",
	  17.0f, 711.69f, 478.0f, 20.0f, 0, 0 },
	{ CSG_DIALOGS_NODE_QR_WORDS_GRID, CSG_DIALOGS_NODE_QR_FRAME, "div", "qr-sync-words-grid", "agy-qr-words-grid", NULL,
	  17.0f, 731.69f, 478.0f, 0.0f, 0, 0 },
	{ CSG_DIALOGS_NODE_QR_COPY_ALL, CSG_DIALOGS_NODE_QR_FRAME, "button", "qr-copy-all-words", "agy-btn agy-btn--primary", "Copy all 25 words",
	  17.0f, 731.69f, 478.0f, 21.0f, CSG_DIALOGS_EV_QR_COPY_ALL, CSG_DIALOGS_EVMASK_CLICK },
	{ CSG_DIALOGS_NODE_QR_REGENERATE, CSG_DIALOGS_NODE_QR_FRAME, "button", "qr-sync-regenerate", "agy-btn agy-btn--secondary", "Regenerate",
	  17.0f, 752.69f, 478.0f, 21.0f, CSG_DIALOGS_EV_QR_REGENERATE, CSG_DIALOGS_EVMASK_CLICK },
	{ CSG_DIALOGS_NODE_QR_SCAN_VIDEO, CSG_DIALOGS_NODE_QR_FRAME, "video", "qr-scan-video", "agy-qr-scan-video", NULL,
	  17.0f, 773.69f, 478.0f, 150.0f, 0, 0 },
	{ CSG_DIALOGS_NODE_QR_SCAN_STATUS, CSG_DIALOGS_NODE_QR_FRAME, "div", "qr-scan-camera-status", "agy-qr-scan-status", "Point camera at the Darkmatter enrollment QR code",
	  17.0f, 923.69f, 478.0f, 20.0f, 0, 0 },
	{ CSG_DIALOGS_NODE_QR_MANUAL_INPUT, CSG_DIALOGS_NODE_QR_FRAME, "textarea", "qr-scan-manual-input", "agy-qr-manual-input", NULL,
	  17.0f, 943.69f, 478.0f, 36.0f, 0, 0 },
	{ CSG_DIALOGS_NODE_QR_MANUAL_SUBMIT, CSG_DIALOGS_NODE_QR_FRAME, "button", "qr-scan-manual-submit", "agy-btn agy-btn--primary", "Approve Device",
	  17.0f, 979.69f, 478.0f, 21.0f, CSG_DIALOGS_EV_QR_MANUAL_SUBMIT, CSG_DIALOGS_EVMASK_CLICK },

	/* Additional dynamic toast and QR modal template nodes */
	{ CSG_DIALOGS_NODE_TOAST_NOTIF_DISM, CSG_DIALOGS_NODE_TOAST_ROOT, "button", "toast-notification-dismiss", "agy-dialog-close", "Dismiss",
	  0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_DIALOGS_NODE_TOAST_VP_ALIAS, CSG_DIALOGS_NODE_ROOT, "div", "toast-viewport", "toast-viewport", NULL,
	  0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_DIALOGS_NODE_QR_POSITIONER, CSG_DIALOGS_NODE_QR_MODAL, "div", "qr-sync-positioner", "agy-modal-positioner", NULL,
	  0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_DIALOGS_NODE_QR_PANEL_PRESENT, CSG_DIALOGS_NODE_QR_FRAME, "div", "qr-panel-present", "agy-qr-panel", NULL,
	  0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_DIALOGS_NODE_QR_TOGGLE_WORDS, CSG_DIALOGS_NODE_QR_FRAME, "button", "qr-toggle-words", "agy-btn agy-btn--secondary", "Show words",
	  0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_DIALOGS_NODE_QR_PANEL_SCAN, CSG_DIALOGS_NODE_QR_FRAME, "div", "qr-panel-scan", "agy-qr-panel", NULL,
	  0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_DIALOGS_NODE_QR_SCAN_CAPTURE, CSG_DIALOGS_NODE_QR_FRAME, "button", "qr-scan-capture", "agy-btn agy-btn--secondary", "Capture",
	  0.0f, 0.0f, 0.0f, 0.0f, 0, 0 }
};

static const csg_uikit_token_t k_dialog_tokens[] = {
	{ "--background",           "#101010" },
	{ "--card",                 "#191919" },
	{ "--border",               "#191919" },
	{ "--card-border",          "#222222" },
	{ "--glass-border",         "#191919" },
	{ "--foreground",           "#cccccc" },
	{ "--secondary-foreground", "#9d9d9d" },
	{ "--muted-foreground",     "#6e6e6e" },
	{ "--primary",              "#007acc" },
	{ "--primary-foreground",   "#FFFFFF" },
	{ "--secondary",            "#272727" },
	{ "--error",                "#de5555" },
	{ "--warning",              "#e8975f" },
	{ "--success",              "#7aae66" },
	{ "--ease-expo-out",        "cubic-bezier(0.16, 1, 0.3, 1)" },
	{ "--ease-cubic-out",       "cubic-bezier(0.23, 1, 0.32, 1)" }
};

static const csg_uikit_event_binding_t k_dialog_events[] = {
	{ CSG_DIALOGS_EV_MODAL_CLOSE,        "click",   "overlay.modal.close" },
	{ CSG_DIALOGS_EV_MODAL_BACKDROP,     "click",   "overlay.modal.outside_press" },
	{ CSG_DIALOGS_EV_MODAL_CONFIRM,      "click",   "overlay.modal.confirm" },
	{ CSG_DIALOGS_EV_MODAL_KEYDOWN,      "keydown", "overlay.modal.keydown" },
	{ CSG_DIALOGS_EV_QUICK_INPUT_CHANGE, "input",   "overlay.quick_input.filter" },
	{ CSG_DIALOGS_EV_QUICK_INPUT_SUBMIT, "click",   "overlay.quick_input.select" },
	{ CSG_DIALOGS_EV_POPOVER_DISMISS,    "keydown", "overlay.popover.dismiss" },
	{ CSG_DIALOGS_EV_SHEET_DISMISS,      "click",   "overlay.sheet.dismiss" },
	{ CSG_DIALOGS_EV_DRAWER_DISMISS,     "click",   "overlay.drawer.dismiss" },
	{ CSG_DIALOGS_EV_WEBVIEW_SUBMIT,     "submit",  "browser:text" },
	{ CSG_DIALOGS_EV_BANNER_DISMISS,     "click",   "overlay.banner.dismiss" },
	{ CSG_DIALOGS_EV_TOAST_DISMISS,      "click",   "overlay.toast.dismiss" },
	{ CSG_DIALOGS_EV_SSH_HOST_INPUT,     "input",   "ssh:validate-host" },
	{ CSG_DIALOGS_EV_SSH_CONNECT,        "click",   "ssh:connect" },
	{ CSG_DIALOGS_EV_SSH_CONFIG_CHOOSE,  "click",   "ssh:choose-config-file" },
	{ CSG_DIALOGS_EV_SSH_CONFIG_DEFAULT, "click",   "ssh:use-default-config" },
	{ CSG_DIALOGS_EV_SSH_HOST_SELECT,    "click",   "ssh:select-host" },
	{ CSG_DIALOGS_EV_SSH_HOST_ACTION,    "click",   "ssh:host-row-action" },
	{ CSG_DIALOGS_EV_SSH_HIDDEN_TOGGLE,  "click",   "ssh:toggle-hidden-hosts" },
	{ CSG_DIALOGS_EV_SSH_PROJECT_SELECT, "click",   "ssh:open-host-project" },
	{ CSG_DIALOGS_EV_QR_CLOSE,           "click",   "qr.modal.close" },
	{ CSG_DIALOGS_EV_QR_TAB_PRESENT,     "click",   "qr.mode.present" },
	{ CSG_DIALOGS_EV_QR_TAB_SCAN,        "click",   "qr.mode.scan" },
	{ CSG_DIALOGS_EV_QR_COPY_ALL,        "click",   "qr.words.copy_all" },
	{ CSG_DIALOGS_EV_QR_REGENERATE,      "click",   "qr.enroll.regenerate" },
	{ CSG_DIALOGS_EV_QR_MANUAL_SUBMIT,   "click",   "qr.enroll.approve" }
};

static const csg_uikit_surface_t k_dialogs_surface = {
	.name        = "dialogs",
	.nodes       = k_dialog_nodes,
	.node_count  = sizeof(k_dialog_nodes) / sizeof(k_dialog_nodes[0]),
	.tokens      = k_dialog_tokens,
	.token_count = sizeof(k_dialog_tokens) / sizeof(k_dialog_tokens[0]),
	.events      = k_dialog_events,
	.event_count = sizeof(k_dialog_events) / sizeof(k_dialog_events[0])
};

/* Additional overlay surfaces from OVERLAY_INVENTORY.md and 17_hotbox.{json,png}.
 * Kept separate from k_overlay_registry so existing callers/tests expecting 18
 * primary entries stay stable. */
static const csg_overlay_def_t k_extended_overlay_registry[] = {
	{
		.id              = "sidecar-logs-dialog",
		.kind            = CSG_OVERLAY_DIALOG,
		.trigger_id      = "trigger-sidecar-logs",
		.z_index         = CSG_OVERLAY_Z_MODAL,
		.backdrop_z      = CSG_OVERLAY_Z_MODAL,
		.dismiss_flags   = CSG_DISMISS_ESCAPE | CSG_DISMISS_OUTSIDE_PRESS | CSG_DISMISS_CLOSE_BUTTON,
		.modal           = true,
		.focus_trap      = true,
		.x               = 626.0f, .y = 231.0f, .w = 576.0f, .h = 520.0f,
		.route_or_action = "dialog:sidecar:logs",
		.source_artifact = "parity/reverse/bundles/main.js@9287715, @9293494"
	},
	{
		.id              = "markdown-table-modal",
		.kind            = CSG_OVERLAY_DIALOG,
		.trigger_id      = "trigger-markdown-table",
		.z_index         = CSG_OVERLAY_Z_MODAL,
		.backdrop_z      = CSG_OVERLAY_Z_MODAL,
		.dismiss_flags   = CSG_DISMISS_ESCAPE | CSG_DISMISS_OUTSIDE_PRESS | CSG_DISMISS_CLOSE_BUTTON,
		.modal           = true,
		.focus_trap      = true,
		.x               = 214.0f, .y = 140.0f, .w = 1400.0f, .h = 700.0f,
		.route_or_action = "dialog:markdown:table",
		.source_artifact = "parity/reverse/bundles/main.js@5534693"
	},
	{
		.id              = "raw-text-lightbox-modal",
		.kind            = CSG_OVERLAY_DIALOG,
		.trigger_id      = "trigger-raw-text-lightbox",
		.z_index         = CSG_OVERLAY_Z_MODAL,
		.backdrop_z      = CSG_OVERLAY_Z_MODAL,
		.dismiss_flags   = CSG_DISMISS_ESCAPE | CSG_DISMISS_OUTSIDE_PRESS | CSG_DISMISS_CLOSE_BUTTON,
		.modal           = true,
		.focus_trap      = true,
		.x               = 183.0f, .y = 147.0f, .w = 1463.0f, .h = 688.0f,
		.route_or_action = "dialog:raw_text:lightbox",
		.source_artifact = "parity/reverse/bundles/main.js@9707879"
	},
	{
		.id              = "webview-device-chooser",
		.kind            = CSG_OVERLAY_DIALOG,
		.trigger_id      = "trigger-webview-device-chooser",
		.z_index         = CSG_OVERLAY_Z_DEVICE_CHOOSER,
		.backdrop_z      = 0,
		.dismiss_flags   = CSG_DISMISS_ESCAPE | CSG_DISMISS_CLOSE_BUTTON,
		.modal           = false,
		.focus_trap      = false,
		.x               = 704.0f, .y = 72.0f, .w = 360.0f, .h = 260.0f,
		.route_or_action = "browser:device_chooser",
		.source_artifact = "parity/reverse/bundles/main.js@6873549 (webview-device-chooser-bubble)"
	},
	{
		.id              = "nux-toast",
		.kind            = CSG_OVERLAY_TOAST,
		.trigger_id      = "trigger-nux-toast",
		.z_index         = CSG_OVERLAY_Z_NUX_TOAST,
		.backdrop_z      = 0,
		.dismiss_flags   = CSG_DISMISS_CLOSE_BUTTON,
		.modal           = false,
		.focus_trap      = false,
		.x               = 1433.0f, .y = 820.0f, .w = 384.0f, .h = 96.0f,
		.route_or_action = "nux:toast:show",
		.source_artifact = "parity/reverse/bundles/main.js@10096300 (B1d)"
	},
	{
		.id              = "hotbox-popup",
		.kind            = CSG_OVERLAY_POPOVER,
		.trigger_id      = "titlebar-extension-shortcut",
		.z_index         = CSG_OVERLAY_Z_HOTBOX,
		.backdrop_z      = 0,
		.dismiss_flags   = CSG_DISMISS_ESCAPE | CSG_DISMISS_OUTSIDE_PRESS | CSG_DISMISS_CLOSE_BUTTON,
		.modal           = false,
		.focus_trap      = false,
		.x               = 1041.0f, .y = 40.0f, .w = 788.0f, .h = 943.0f,
		.route_or_action = "grid_a.open_hotbox",
		.source_artifact = "web/ui/menus/captures/17_hotbox.json, 17_hotbox.png"
	}
};

const csg_uikit_surface_t *csg_uikit_dialogs_surface(void) {
	return &k_dialogs_surface;
}

const csg_overlay_def_t *csg_uikit_dialogs_registry(size_t *out_count) {
	if (out_count) {
		*out_count = sizeof(k_overlay_registry) / sizeof(k_overlay_registry[0]);
	}
	return k_overlay_registry;
}

const csg_overlay_def_t *csg_uikit_dialogs_extended_registry(size_t *out_count) {
	if (out_count) {
		*out_count = sizeof(k_extended_overlay_registry) / sizeof(k_extended_overlay_registry[0]);
	}
	return k_extended_overlay_registry;
}

const csg_overlay_def_t *csg_uikit_dialogs_find_overlay(const char *id) {
	if (!id) return NULL;
	size_t count = sizeof(k_overlay_registry) / sizeof(k_overlay_registry[0]);
	for (size_t i = 0; i < count; i++) {
		if (strcmp(k_overlay_registry[i].id, id) == 0) {
			return &k_overlay_registry[i];
		}
	}
	return NULL;
}

const csg_overlay_def_t *csg_uikit_dialogs_find_any_overlay(const char *id) {
	const csg_overlay_def_t *found = csg_uikit_dialogs_find_overlay(id);
	if (found) return found;
	if (!id) return NULL;
	size_t count = sizeof(k_extended_overlay_registry) / sizeof(k_extended_overlay_registry[0]);
	for (size_t i = 0; i < count; i++) {
		if (strcmp(k_extended_overlay_registry[i].id, id) == 0) {
			return &k_extended_overlay_registry[i];
		}
	}
	return NULL;
}

const char *csg_overlay_kind_name(csg_overlay_kind_t kind) {
	switch (kind) {
		case CSG_OVERLAY_DIALOG:      return "dialog";
		case CSG_OVERLAY_ALERTDIALOG: return "alertdialog";
		case CSG_OVERLAY_POPOVER:     return "popover";
		case CSG_OVERLAY_SHEET:       return "sheet";
		case CSG_OVERLAY_DRAWER:      return "drawer";
		case CSG_OVERLAY_TOAST:       return "toast";
		case CSG_OVERLAY_BANNER:      return "banner";
		case CSG_OVERLAY_TOOLTIP:     return "tooltip";
		default:                      return "unknown";
	}
}

const csg_uikit_node_t *csg_uikit_dialogs_find_node(uint16_t id) {
	for (size_t i = 0; i < k_dialogs_surface.node_count; i++) {
		if (k_dialogs_surface.nodes[i].id == id) {
			return &k_dialogs_surface.nodes[i];
		}
	}
	return NULL;
}

const char *csg_uikit_dialogs_find_token(const char *css_var) {
	if (!css_var) return NULL;
	for (size_t i = 0; i < k_dialogs_surface.token_count; i++) {
		if (strcmp(k_dialogs_surface.tokens[i].css_var, css_var) == 0) {
			return k_dialogs_surface.tokens[i].value;
		}
	}
	return NULL;
}

const csg_settings_modal_ref_t *csg_uikit_dialogs_settings_ref(void) {
	return &k_settings_ref;
}

void csg_overlay_stack_init(csg_overlay_stack_t *st) {
	if (!st) return;
	memset(st, 0, sizeof(*st));
}

bool csg_overlay_stack_push(csg_overlay_stack_t *st,
                            const char *id,
                            uint16_t z_index,
                            uint8_t dismiss_flags,
                            uint8_t state_flags,
                            uint16_t opener_node_id) {
	if (!st || !id) return false;

	for (size_t i = 0; i < st->count; i++) {
		if (st->items[i].id && strcmp(st->items[i].id, id) == 0) {
			csg_overlay_stack_entry_t existing = st->items[i];
			for (size_t j = i + 1; j < st->count; j++) {
				st->items[j - 1] = st->items[j];
			}
			existing.z_index       = z_index;
			existing.dismiss_flags = dismiss_flags;
			existing.state_flags   = state_flags;
			st->items[st->count - 1] = existing;
			return true;
		}
	}

	if (st->count >= CSG_OVERLAY_STACK_CAP) return false;

	csg_overlay_stack_entry_t *slot = &st->items[st->count++];
	slot->id             = id;
	slot->z_index        = z_index;
	slot->opener_node_id = opener_node_id;
	slot->dismiss_flags  = dismiss_flags;
	slot->state_flags    = state_flags;
	return true;
}

bool csg_overlay_stack_pop(csg_overlay_stack_t *st,
                           csg_overlay_stack_entry_t *out_entry) {
	if (!st || st->count == 0) return false;
	st->count--;
	if (out_entry) *out_entry = st->items[st->count];
	memset(&st->items[st->count], 0, sizeof(st->items[st->count]));
	return true;
}

bool csg_overlay_stack_remove(csg_overlay_stack_t *st,
                              const char *id,
                              csg_overlay_stack_entry_t *out_entry) {
	if (!st || !id || st->count == 0) return false;
	for (size_t i = st->count; i > 0; i--) {
		size_t idx = i - 1;
		if (st->items[idx].id && strcmp(st->items[idx].id, id) == 0) {
			if (out_entry) *out_entry = st->items[idx];
			for (size_t j = idx + 1; j < st->count; j++) {
				st->items[j - 1] = st->items[j];
			}
			st->count--;
			memset(&st->items[st->count], 0, sizeof(st->items[st->count]));
			return true;
		}
	}
	return false;
}

const csg_overlay_stack_entry_t *csg_overlay_stack_top(const csg_overlay_stack_t *st) {
	if (!st || st->count == 0) return NULL;
	return &st->items[st->count - 1];
}

bool csg_overlay_stack_contains(const csg_overlay_stack_t *st, const char *id) {
	if (!st || !id) return false;
	for (size_t i = 0; i < st->count; i++) {
		if (st->items[i].id && strcmp(st->items[i].id, id) == 0) {
			return true;
		}
	}
	return false;
}

size_t csg_overlay_stack_depth(const csg_overlay_stack_t *st) {
	return st ? st->count : 0;
}

bool csg_overlay_stack_set_pending(csg_overlay_stack_t *st,
                                   const char *id,
                                   bool pending) {
	if (!st || !id) return false;
	for (size_t i = 0; i < st->count; i++) {
		if (st->items[i].id && strcmp(st->items[i].id, id) == 0) {
			if (pending) st->items[i].state_flags |= CSG_OVERLAY_FLAG_PENDING_LOCK;
			else st->items[i].state_flags &= (uint8_t)~CSG_OVERLAY_FLAG_PENDING_LOCK;
			return true;
		}
	}
	return false;
}

bool csg_overlay_stack_dismiss_top(csg_overlay_stack_t *st,
                                   uint8_t trigger_flag,
                                   csg_overlay_stack_entry_t *out_closed) {
	if (!st || st->count == 0 || trigger_flag == 0) return false;

	const csg_overlay_stack_entry_t *top = &st->items[st->count - 1];
	/* Respect pending/destructive locks strictly on the topmost overlay. */
	if ((top->state_flags & CSG_OVERLAY_FLAG_PENDING_LOCK) != 0) {
		if (trigger_flag == CSG_DISMISS_OUTSIDE_PRESS ||
		    trigger_flag == CSG_DISMISS_ESCAPE) {
			return false;
		}
	}
	if ((top->state_flags & CSG_OVERLAY_FLAG_DESTRUCTIVE) != 0 &&
	    trigger_flag == CSG_DISMISS_OUTSIDE_PRESS) {
		return false;
	}
	if ((top->dismiss_flags & trigger_flag) == 0) {
		return false;
	}

	return csg_overlay_stack_pop(st, out_closed);
}
