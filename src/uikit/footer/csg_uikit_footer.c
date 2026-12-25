#include "uikit/footer/csg_uikit_footer.h"

#include <stdio.h>
#include <string.h>

/*
 * Static const node tree grounded in parity/dom/geometry.json[792..881],
 * parity/dom/live_dom.json, parity/dom/menus/05_model_picker.json,
 * and parity/reverse/bundles/main.js.
 * Zero heap allocation, zero idle timers.
 */
static const csg_uikit_node_t k_footer_nodes[] = {
	{
		.id = CSG_FOOTER_NODE_ROOT,
		.parent_id = 0,
		.tag = "div",
		.dom_id = "csg-workbench-footer-root",
		.classes = "z-[1] shrink-0 w-full flex flex-col items-center px-4 pb-6",
		.text = "",
		.x = 257.0f, .y = 833.0f, .w = 1564.0f, .h = 142.0f,
		.event_id = 0, .event_mask = 0
	},
	{
		.id = CSG_FOOTER_NODE_ANNOUNCEMENTS,
		.parent_id = CSG_FOOTER_NODE_ROOT,
		.tag = "section",
		.dom_id = "csg-footer-announcements",
		.classes = "w-full flex flex-col",
		.text = "",
		.x = 655.0f, .y = 817.0f, .w = 768.0f, .h = 0.0f,
		.event_id = 0, .event_mask = 0
	},
	{
		.id = CSG_FOOTER_NODE_HOLIDAY_BANNER,
		.parent_id = CSG_FOOTER_NODE_ANNOUNCEMENTS,
		.tag = "div",
		.dom_id = "holiday-hat-card-wrapper",
		.classes = "rounded-t-2xl border border-border border-b-0 bg-card text-foreground",
		.text = "",
		.x = 669.0f, .y = 833.0f, .w = 740.0f, .h = 104.0f,
		.event_id = 0, .event_mask = 0
	},
	{
		.id = CSG_FOOTER_NODE_HOLIDAY_TITLE,
		.parent_id = CSG_FOOTER_NODE_HOLIDAY_BANNER,
		.tag = "div",
		.dom_id = "holiday-hat-card-title",
		.classes = "text-sm font-medium text-foreground",
		.text = "A holiday reset, on us",
		.x = 726.0f, .y = 848.0f, .w = 634.0f, .h = 16.0f,
		.event_id = 0, .event_mask = 0
	},
	{
		.id = CSG_FOOTER_NODE_HOLIDAY_SUBTITLE,
		.parent_id = CSG_FOOTER_NODE_HOLIDAY_BANNER,
		.tag = "div",
		.dom_id = "holiday-hat-card-subtitle",
		.classes = "mt-0.5 text-xs text-muted-foreground",
		.text = "Your Gemini usage limits have been reset!",
		.x = 726.0f, .y = 866.0f, .w = 634.0f, .h = 16.0f,
		.event_id = 0, .event_mask = 0
	},
	{
		.id = CSG_FOOTER_NODE_HOLIDAY_DISMISS,
		.parent_id = CSG_FOOTER_NODE_HOLIDAY_BANNER,
		.tag = "button",
		.dom_id = "holiday-hat-dismiss",
		.classes = "agy-button agy-button-icon-sm inline-flex items-center font-medium",
		.text = "x",
		.x = 1372.0f, .y = 848.0f, .w = 20.0f, .h = 20.0f,
		.event_id = CSG_FOOTER_EV_DISMISS_HOLIDAY, .event_mask = CSG_FOOTER_EVMASK_CLICK
	},
	{
		.id = CSG_FOOTER_NODE_HOLIDAY_GOT_IT,
		.parent_id = CSG_FOOTER_NODE_HOLIDAY_BANNER,
		.tag = "button",
		.dom_id = "holiday-hat-got-it",
		.classes = "agy-button agy-button-xs inline-flex items-center font-medium",
		.text = "Got it",
		.x = 726.0f, .y = 894.0f, .w = 52.3f, .h = 24.0f,
		.event_id = CSG_FOOTER_EV_ACK_HOLIDAY, .event_mask = CSG_FOOTER_EVMASK_CLICK
	},
	{
		.id = CSG_FOOTER_NODE_CONN_BANNER,
		.parent_id = CSG_FOOTER_NODE_ANNOUNCEMENTS,
		.tag = "div",
		.dom_id = "sidecar-error-banner",
		.classes = "surface-opaque mb-1 flex w-full items-center gap-2 rounded-lg border bg-muted px-3 py-2 text-sm",
		.text = "",
		.x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f,
		.event_id = 0, .event_mask = 0
	},
	{
		.id = CSG_FOOTER_NODE_CONN_BANNER_TEXT,
		.parent_id = CSG_FOOTER_NODE_CONN_BANNER,
		.tag = "span",
		.dom_id = "sidecar-error-banner-text",
		.classes = "min-w-0 flex-1 text-warning",
		.text = "Language server connected",
		.x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f,
		.event_id = 0, .event_mask = 0
	},
	{
		.id = CSG_FOOTER_NODE_TRUST_BANNER,
		.parent_id = CSG_FOOTER_NODE_ANNOUNCEMENTS,
		.tag = "div",
		.dom_id = "workspace-trust-restricted-banner",
		.classes = "surface-opaque mb-1 flex w-full flex-col rounded-lg border bg-muted px-2.5 py-1.5 shadow-md",
		.text = "",
		.x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f,
		.event_id = 0, .event_mask = 0
	},
	{
		.id = CSG_FOOTER_NODE_TRUST_TEXT,
		.parent_id = CSG_FOOTER_NODE_TRUST_BANNER,
		.tag = "span",
		.dom_id = "workspace-trust-banner-text",
		.classes = "min-w-0 flex-1 text-sm text-secondary-foreground",
		.text = "Restricted workspace mode",
		.x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f,
		.event_id = 0, .event_mask = 0
	},
	{
		.id = CSG_FOOTER_NODE_TRUST_BTN,
		.parent_id = CSG_FOOTER_NODE_TRUST_BANNER,
		.tag = "button",
		.dom_id = "workspace-trust-banner-trust-btn",
		.classes = "agy-button agy-button-sm inline-flex items-center font-medium",
		.text = "Trust Workspace",
		.x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f,
		.event_id = CSG_FOOTER_EV_TRUST_WORKSPACE, .event_mask = CSG_FOOTER_EVMASK_CLICK
	},
	{
		.id = CSG_FOOTER_NODE_TRUST_ERROR,
		.parent_id = CSG_FOOTER_NODE_TRUST_BANNER,
		.tag = "span",
		.dom_id = "workspace-trust-banner-error",
		.classes = "text-sm text-error",
		.text = "",
		.x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f,
		.event_id = 0, .event_mask = 0
	},
	{
		.id = CSG_FOOTER_NODE_RESET_BANNER,
		.parent_id = CSG_FOOTER_NODE_ANNOUNCEMENTS,
		.tag = "div",
		.dom_id = "banked-reset-success-banner",
		.classes = "flex items-center justify-between gap-2 rounded-md border border-success/30 bg-success/10 px-3 py-2 text-sm text-success",
		.text = "Banked quota reset applied",
		.x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f,
		.event_id = 0, .event_mask = 0
	},
	{
		.id = CSG_FOOTER_NODE_RESET_DISMISS,
		.parent_id = CSG_FOOTER_NODE_RESET_BANNER,
		.tag = "button",
		.dom_id = "banked-reset-success-banner-dismiss",
		.classes = "agy-button agy-button-icon-sm inline-flex items-center",
		.text = "x",
		.x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f,
		.event_id = CSG_FOOTER_EV_DISMISS_RESET_BANNER, .event_mask = CSG_FOOTER_EVMASK_CLICK
	},
	{
		.id = CSG_FOOTER_NODE_WORKSPACE_BAR,
		.parent_id = CSG_FOOTER_NODE_ROOT,
		.tag = "div",
		.dom_id = "csg-workspace-context-bar",
		.classes = "relative z-[1] flex w-full items-center justify-between py-1 gap-2 text-sm pl-1 pr-2",
		.text = "",
		.x = 656.0f, .y = 834.0f, .w = 766.0f, .h = 36.0f,
		.event_id = 0, .event_mask = 0
	},
	{
		.id = CSG_FOOTER_NODE_PROJECT_BTN,
		.parent_id = CSG_FOOTER_NODE_WORKSPACE_BAR,
		.tag = "button",
		.dom_id = "project-selector-trigger",
		.classes = "agy-button agy-button-custom inline-flex items-center font-medium transition-colors select-none",
		.text = "cantseegravity",
		.x = 660.0f, .y = 838.0f, .w = 143.7f, .h = 28.0f,
		.event_id = CSG_FOOTER_EV_SELECT_PROJECT, .event_mask = CSG_FOOTER_EVMASK_CLICK
	},
	{
		.id = CSG_FOOTER_NODE_PROJECT_BADGE,
		.parent_id = CSG_FOOTER_NODE_PROJECT_BTN,
		.tag = "span",
		.dom_id = "project-selector-trigger-badge",
		.classes = "relative inline-flex shrink-0",
		.text = "local",
		.x = 668.0f, .y = 844.0f, .w = 16.0f, .h = 16.0f,
		.event_id = 0, .event_mask = 0
	},
	{
		.id = CSG_FOOTER_NODE_ENV_BTN,
		.parent_id = CSG_FOOTER_NODE_WORKSPACE_BAR,
		.tag = "button",
		.dom_id = "environment-selector-trigger",
		.classes = "agy-button agy-button-custom inline-flex items-center font-medium transition-colors select-none",
		.text = "Local Checkout",
		.x = 805.7f, .y = 838.0f, .w = 138.5f, .h = 28.0f,
		.event_id = CSG_FOOTER_EV_SELECT_ENVIRONMENT, .event_mask = CSG_FOOTER_EVMASK_CLICK
	},
	{
		.id = CSG_FOOTER_NODE_BRANCH_STATUS,
		.parent_id = CSG_FOOTER_NODE_WORKSPACE_BAR,
		.tag = "span",
		.dom_id = "branch-list-status",
		.classes = "text-xs text-muted-foreground truncate",
		.text = "main",
		.x = 948.0f, .y = 842.0f, .w = 120.0f, .h = 20.0f,
		.event_id = 0, .event_mask = 0
	},
	{
		.id = CSG_FOOTER_NODE_COMPOSER_FOOTER,
		.parent_id = CSG_FOOTER_NODE_ROOT,
		.tag = "div",
		.dom_id = "agy-composer-footer",
		.classes = "agy-composer-footer @container/input-footer flex w-full items-center justify-between gap-1 p-0.5",
		.text = "",
		.x = 660.0f, .y = 914.0f, .w = 758.0f, .h = 32.0f,
		.event_id = 0, .event_mask = 0
	},
	{
		.id = CSG_FOOTER_NODE_ADD_CONTEXT_BTN,
		.parent_id = CSG_FOOTER_NODE_COMPOSER_FOOTER,
		.tag = "button",
		.dom_id = "composer-add-context-btn",
		.classes = "p-1.5 rounded-full text-secondary-foreground hover:bg-secondary cursor-pointer",
		.text = "+",
		.x = 662.0f, .y = 916.0f, .w = 28.0f, .h = 28.0f,
		.event_id = CSG_FOOTER_EV_ADD_CONTEXT, .event_mask = CSG_FOOTER_EVMASK_CLICK
	},
	{
		.id = CSG_FOOTER_NODE_MODEL_BTN,
		.parent_id = CSG_FOOTER_NODE_COMPOSER_FOOTER,
		.tag = "button",
		.dom_id = "composer-model-selector",
		.classes = "flex cursor-pointer items-center h-7 gap-1 rounded-full pl-2 pr-1.5 text-secondary-foreground",
		.text = "",
		.x = 690.0f, .y = 916.0f, .w = 227.7f, .h = 28.0f,
		.event_id = CSG_FOOTER_EV_SELECT_MODEL, .event_mask = CSG_FOOTER_EVMASK_CLICK
	},
	{
		.id = CSG_FOOTER_NODE_MODEL_LABEL,
		.parent_id = CSG_FOOTER_NODE_MODEL_BTN,
		.tag = "span",
		.dom_id = "composer-model-label",
		.classes = "min-w-0 overflow-x-clip text-ellipsis whitespace-nowrap",
		.text = "Orchestrator Gemini Neon Medium",
		.x = 698.0f, .y = 925.7f, .w = 197.7f, .h = 8.6f,
		.event_id = 0, .event_mask = 0
	},
	{
		.id = CSG_FOOTER_NODE_MODE_BTN,
		.parent_id = CSG_FOOTER_NODE_COMPOSER_FOOTER,
		.tag = "button",
		.dom_id = "composer-mode-selector",
		.classes = "flex cursor-pointer items-center h-7 gap-1 rounded-full pl-2 pr-1.5 text-secondary-foreground",
		.text = "",
		.x = 1307.3f, .y = 916.0f, .w = 78.7f, .h = 28.0f,
		.event_id = CSG_FOOTER_EV_SELECT_MODE, .event_mask = CSG_FOOTER_EVMASK_CLICK
	},
	{
		.id = CSG_FOOTER_NODE_MODE_LABEL,
		.parent_id = CSG_FOOTER_NODE_MODE_BTN,
		.tag = "span",
		.dom_id = "composer-mode-label",
		.classes = "min-w-0 whitespace-nowrap",
		.text = "Turbo",
		.x = 1331.3f, .y = 925.7f, .w = 32.7f, .h = 8.6f,
		.event_id = 0, .event_mask = 0
	},
	{
		.id = CSG_FOOTER_NODE_SEND_BTN,
		.parent_id = CSG_FOOTER_NODE_COMPOSER_FOOTER,
		.tag = "button",
		.dom_id = "composer-send-button",
		.classes = "agy-send-button flex items-center justify-center w-7 h-7 p-1.5 rounded-full text-muted-foreground bg-secondary",
		.text = "Send",
		.x = 1388.0f, .y = 916.0f, .w = 28.0f, .h = 28.0f,
		.event_id = CSG_FOOTER_EV_SEND_MESSAGE, .event_mask = CSG_FOOTER_EVMASK_CLICK
	},
	{
		.id = CSG_FOOTER_NODE_STATUS_BAR,
		.parent_id = CSG_FOOTER_NODE_ROOT,
		.tag = "footer",
		.dom_id = "csg-workbench-statusbar",
		.classes = "csg-statusbar flex w-full items-center justify-between border-t border-border bg-sidebar px-3 h-7 text-xs text-secondary-foreground",
		.text = "",
		.x = 257.0f, .y = 955.0f, .w = 1572.0f, .h = 28.0f,
		.event_id = 0, .event_mask = 0
	},
	{
		.id = CSG_FOOTER_NODE_STATUS_BRANCH,
		.parent_id = CSG_FOOTER_NODE_STATUS_BAR,
		.tag = "button",
		.dom_id = "status-branch-repo",
		.classes = "csg-status-item inline-flex items-center gap-1 px-1.5 h-6 rounded hover:bg-secondary",
		.text = "cantseegravity / main",
		.x = 265.0f, .y = 957.0f, .w = 156.0f, .h = 24.0f,
		.event_id = CSG_FOOTER_EV_OPEN_BRANCH_PICKER, .event_mask = CSG_FOOTER_EVMASK_CLICK
	},
	{
		.id = CSG_FOOTER_NODE_STATUS_SYNC,
		.parent_id = CSG_FOOTER_NODE_STATUS_BAR,
		.tag = "button",
		.dom_id = "status-sync-indicator",
		.classes = "csg-status-item inline-flex items-center gap-1 px-1.5 h-6 rounded hover:bg-secondary",
		.text = "Synced",
		.x = 425.0f, .y = 957.0f, .w = 72.0f, .h = 24.0f,
		.event_id = CSG_FOOTER_EV_TRIGGER_SYNC, .event_mask = CSG_FOOTER_EVMASK_CLICK
	},
	{
		.id = CSG_FOOTER_NODE_STATUS_MODEL,
		.parent_id = CSG_FOOTER_NODE_STATUS_BAR,
		.tag = "button",
		.dom_id = "status-model-mode",
		.classes = "csg-status-item inline-flex items-center gap-1 px-1.5 h-6 rounded hover:bg-secondary",
		.text = "Orchestrator Gemini Neon Medium | Turbo",
		.x = 505.0f, .y = 957.0f, .w = 260.0f, .h = 24.0f,
		.event_id = CSG_FOOTER_EV_SELECT_MODEL, .event_mask = CSG_FOOTER_EVMASK_CLICK
	},
	{
		.id = CSG_FOOTER_NODE_STATUS_QUOTA,
		.parent_id = CSG_FOOTER_NODE_STATUS_BAR,
		.tag = "button",
		.dom_id = "status-quota-usage",
		.classes = "csg-status-item inline-flex items-center gap-1 px-1.5 h-6 rounded hover:bg-secondary tabular-nums",
		.text = "Quota: 100%",
		.x = 773.0f, .y = 957.0f, .w = 148.0f, .h = 24.0f,
		.event_id = CSG_FOOTER_EV_OPEN_USAGE_VIEW, .event_mask = CSG_FOOTER_EVMASK_CLICK
	},
	{
		.id = CSG_FOOTER_NODE_STATUS_CONN,
		.parent_id = CSG_FOOTER_NODE_STATUS_BAR,
		.tag = "button",
		.dom_id = "status-connection-latency",
		.classes = "csg-status-item inline-flex items-center gap-1.5 px-1.5 h-6 rounded hover:bg-secondary tabular-nums",
		.text = "Connected 12ms",
		.x = 1320.0f, .y = 957.0f, .w = 124.0f, .h = 24.0f,
		.event_id = CSG_FOOTER_EV_OPEN_CONN_STATUS, .event_mask = CSG_FOOTER_EVMASK_CLICK
	},
	{
		.id = CSG_FOOTER_NODE_STATUS_PROBLEMS,
		.parent_id = CSG_FOOTER_NODE_STATUS_BAR,
		.tag = "button",
		.dom_id = "status-problems-counter",
		.classes = "csg-status-item inline-flex items-center gap-1.5 px-1.5 h-6 rounded hover:bg-secondary tabular-nums",
		.text = "0 err 0 warn",
		.x = 1450.0f, .y = 957.0f, .w = 96.0f, .h = 24.0f,
		.event_id = CSG_FOOTER_EV_OPEN_PROBLEMS, .event_mask = CSG_FOOTER_EVMASK_CLICK
	},
	{
		.id = CSG_FOOTER_NODE_STATUS_VERSION,
		.parent_id = CSG_FOOTER_NODE_STATUS_BAR,
		.tag = "button",
		.dom_id = "app-version",
		.classes = "csg-status-item inline-flex items-center gap-1 px-1.5 h-6 rounded hover:bg-secondary font-mono",
		.text = "v2.42.0",
		.x = 1552.0f, .y = 957.0f, .w = 64.0f, .h = 24.0f,
		.event_id = CSG_FOOTER_EV_OPEN_ABOUT_VERSION, .event_mask = CSG_FOOTER_EVMASK_CLICK
	},
	{
		.id = CSG_FOOTER_NODE_STATUS_TRAY,
		.parent_id = CSG_FOOTER_NODE_STATUS_BAR,
		.tag = "button",
		.dom_id = "status-tray-agents",
		.classes = "csg-status-item inline-flex items-center gap-1 px-1.5 h-6 rounded hover:bg-secondary",
		.text = "No agents running",
		.x = 1622.0f, .y = 957.0f, .w = 126.0f, .h = 24.0f,
		.event_id = CSG_FOOTER_EV_OPEN_TRAY_MENU, .event_mask = CSG_FOOTER_EVMASK_CLICK
	},
	{
		.id = CSG_FOOTER_NODE_STATUS_NOTIF_BTN,
		.parent_id = CSG_FOOTER_NODE_STATUS_BAR,
		.tag = "button",
		.dom_id = "status-notifications-trigger",
		.classes = "csg-status-item inline-flex items-center gap-1 px-1.5 h-6 rounded hover:bg-secondary",
		.text = "0",
		.x = 1754.0f, .y = 957.0f, .w = 64.0f, .h = 24.0f,
		.event_id = CSG_FOOTER_EV_TOGGLE_NOTIFICATIONS, .event_mask = CSG_FOOTER_EVMASK_CLICK
	},
	{
		.id = CSG_FOOTER_NODE_STICKY_SHELVES,
		.parent_id = CSG_FOOTER_NODE_ROOT,
		.tag = "div",
		.dom_id = "bottom-sticky-shelves",
		.classes = "absolute bottom-0 left-0 right-0 flex flex-col border-t border-border/40 px-2 pt-1 bg-background",
		.text = "",
		.x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f,
		.event_id = 0, .event_mask = 0
	},
	{
		.id = CSG_FOOTER_NODE_TOAST_VIEWPORT,
		.parent_id = CSG_FOOTER_NODE_ROOT,
		.tag = "div",
		.dom_id = "toast-viewport",
		.classes = "z-[7000] toast-viewport fixed bottom-3 right-3 left-3 sm:left-auto sm:w-full max-w-sm ml-auto pointer-events-none",
		.text = "",
		.x = 1433.0f, .y = 867.0f, .w = 384.0f, .h = 80.0f,
		.event_id = 0, .event_mask = 0
	},
	{
		.id = CSG_FOOTER_NODE_TOAST_ITEM,
		.parent_id = CSG_FOOTER_NODE_TOAST_VIEWPORT,
		.tag = "div",
		.dom_id = "toast-notification",
		.classes = "toast-root agy-toast surface-glass bg-card text-foreground rounded-xl border border-border shadow-md p-3 pointer-events-auto",
		.text = "Ready",
		.x = 1433.0f, .y = 867.0f, .w = 384.0f, .h = 80.0f,
		.event_id = 0, .event_mask = 0
	},
	{
		.id = CSG_FOOTER_NODE_TOAST_DISMISS,
		.parent_id = CSG_FOOTER_NODE_TOAST_ITEM,
		.tag = "button",
		.dom_id = "toast-notification-dismiss",
		.classes = "agy-button agy-button-icon-sm inline-flex items-center",
		.text = "x",
		.x = 1785.0f, .y = 879.0f, .w = 20.0f, .h = 20.0f,
		.event_id = CSG_FOOTER_EV_DISMISS_TOAST, .event_mask = CSG_FOOTER_EVMASK_CLICK
	},
	{
		.id = CSG_FOOTER_NODE_TOAST_ACTION,
		.parent_id = CSG_FOOTER_NODE_TOAST_ITEM,
		.tag = "button",
		.dom_id = "toast-notification-action",
		.classes = "agy-button agy-button-xs inline-flex items-center font-medium",
		.text = "View Usage",
		.x = 1445.0f, .y = 911.0f, .w = 88.0f, .h = 24.0f,
		.event_id = CSG_FOOTER_EV_TOAST_ACTION, .event_mask = CSG_FOOTER_EVMASK_CLICK
	},
	{
		.id = CSG_FOOTER_NODE_BOTTOM_TERMINAL,
		.parent_id = CSG_FOOTER_NODE_ROOT,
		.tag = "div",
		.dom_id = "bottom-terminal-panel",
		.classes = "relative flex flex-col border-t border-border bg-card",
		.text = "",
		.x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f,
		.event_id = 0, .event_mask = 0
	},
	{
		.id = CSG_FOOTER_NODE_TERM_RESIZE,
		.parent_id = CSG_FOOTER_NODE_BOTTOM_TERMINAL,
		.tag = "div",
		.dom_id = "bottom-terminal-panel-resize-handle",
		.classes = "absolute -top-1 left-0 right-0 h-2 cursor-row-resize z-10 touch-none",
		.text = "",
		.x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f,
		.event_id = 0, .event_mask = 0
	},
	{
		.id = CSG_FOOTER_NODE_TERM_TITLE,
		.parent_id = CSG_FOOTER_NODE_BOTTOM_TERMINAL,
		.tag = "span",
		.dom_id = "bottom-terminal-panel-title",
		.classes = "text-muted-foreground truncate min-w-0",
		.text = "Terminal",
		.x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f,
		.event_id = 0, .event_mask = 0
	},
	{
		.id = CSG_FOOTER_NODE_TERM_SHELL,
		.parent_id = CSG_FOOTER_NODE_BOTTOM_TERMINAL,
		.tag = "button",
		.dom_id = "bottom-terminal-panel-active-shell",
		.classes = "agy-button agy-button-sm min-w-0",
		.text = "bash",
		.x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f,
		.event_id = CSG_FOOTER_EV_TERM_SELECT_SHELL, .event_mask = CSG_FOOTER_EVMASK_CLICK
	},
	{
		.id = CSG_FOOTER_NODE_BOTTOM_SHEET,
		.parent_id = CSG_FOOTER_NODE_ROOT,
		.tag = "div",
		.dom_id = "bottom-sheet",
		.classes = "fixed inset-x-0 bottom-0 z-[4001] rounded-t-2xl border border-border bg-card",
		.text = "",
		.x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f,
		.event_id = 0, .event_mask = 0
	},
	{
		.id = CSG_FOOTER_NODE_SHEET_GRABBER,
		.parent_id = CSG_FOOTER_NODE_BOTTOM_SHEET,
		.tag = "div",
		.dom_id = "bottom-sheet-grabber",
		.classes = "h-1 w-9 rounded-full bg-muted-foreground/40",
		.text = "",
		.x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f,
		.event_id = 0, .event_mask = 0
	}
};

/*
 * Exact Stock Dark CSS custom properties from parity/css/custom_properties.json.
 */
static const csg_uikit_token_t k_footer_tokens[] = {
	{ "--background",           "#070708" },
	{ "--foreground",           "#FFFFFF" },
	{ "--primary",              "#2F71E3" },
	{ "--primary-foreground",   "#FFFFFF" },
	{ "--secondary",            "rgb(255 255 255 / 0.075)" },
	{ "--secondary-foreground", "#BCBDC6" },
	{ "--muted",                "rgb(255 255 255 / 0.042)" },
	{ "--muted-foreground",     "#87888F" },
	{ "--placeholder",          "#636470" },
	{ "--border",               "rgb(255 255 255 / 0.06)" },
	{ "--card",                 "#131317" },
	{ "--card-border",          "rgb(255 255 255 / 0.08)" },
	{ "--sidebar",              "#111114" },
	{ "--sidebar-secondary",    "rgb(255 255 255 / 0.09)" },
	{ "--glass",                "#131317" },
	{ "--glass-border",         "rgb(255 255 255 / 0.085)" },
	{ "--success",              "#7aae66" },
	{ "--warning",              "#f3c949" },
	{ "--error",                "#de5555" },
	{ "--link",                 "#6a9fcb" },
	{ "--ease-expo-out",        "cubic-bezier(0.16, 1, 0.3, 1)" },
	{ "--ease-cubic-out",       "cubic-bezier(0.23, 1, 0.32, 1)" }
};

static const csg_uikit_event_binding_t k_footer_events[] = {
	{ CSG_FOOTER_EV_DISMISS_HOLIDAY,      "click", "footer.holiday.dismiss" },
	{ CSG_FOOTER_EV_ACK_HOLIDAY,          "click", "footer.holiday.acknowledge" },
	{ CSG_FOOTER_EV_TRUST_WORKSPACE,      "click", "footer.workspace.trust" },
	{ CSG_FOOTER_EV_DISMISS_RESET_BANNER, "click", "footer.quota.dismiss_reset_banner" },
	{ CSG_FOOTER_EV_SELECT_PROJECT,       "click", "footer.workspace.select_project" },
	{ CSG_FOOTER_EV_SELECT_ENVIRONMENT,   "click", "footer.workspace.select_env" },
	{ CSG_FOOTER_EV_ADD_CONTEXT,          "click", "footer.composer.add_context" },
	{ CSG_FOOTER_EV_SELECT_MODEL,         "click", "footer.composer.select_model" },
	{ CSG_FOOTER_EV_SELECT_MODE,          "click", "footer.composer.select_mode" },
	{ CSG_FOOTER_EV_SEND_MESSAGE,         "click", "footer.composer.send" },
	{ CSG_FOOTER_EV_OPEN_BRANCH_PICKER,   "click", "footer.status.open_branch" },
	{ CSG_FOOTER_EV_TRIGGER_SYNC,         "click", "footer.status.sync" },
	{ CSG_FOOTER_EV_OPEN_USAGE_VIEW,      "click", "footer.status.open_usage" },
	{ CSG_FOOTER_EV_OPEN_CONN_STATUS,     "click", "footer.status.open_connection" },
	{ CSG_FOOTER_EV_OPEN_PROBLEMS,        "click", "footer.status.open_problems" },
	{ CSG_FOOTER_EV_OPEN_ABOUT_VERSION,   "click", "footer.status.open_version" },
	{ CSG_FOOTER_EV_OPEN_TRAY_MENU,       "click", "footer.status.open_tray" },
	{ CSG_FOOTER_EV_TOGGLE_NOTIFICATIONS, "click", "footer.status.toggle_notifications" },
	{ CSG_FOOTER_EV_DISMISS_TOAST,        "click", "footer.toast.dismiss" },
	{ CSG_FOOTER_EV_TOAST_ACTION,         "click", "footer.toast.primary_action" },
	{ CSG_FOOTER_EV_TERM_SELECT_SHELL,    "click", "footer.terminal.select_shell" }
};

static const csg_uikit_surface_t k_footer_surface = {
	.name = "workbench-footer",
	.nodes = k_footer_nodes,
	.node_count = sizeof(k_footer_nodes) / sizeof(k_footer_nodes[0]),
	.tokens = k_footer_tokens,
	.token_count = sizeof(k_footer_tokens) / sizeof(k_footer_tokens[0]),
	.events = k_footer_events,
	.event_count = sizeof(k_footer_events) / sizeof(k_footer_events[0])
};

/*
 * Data-driven status bar indicator table.
 * Adding a new status indicator is one static struct entry here.
 */
static const csg_footer_status_item_t k_footer_status_items[] = {
	{
		.id = "branch-repo",
		.testid = "branch-list-status",
		.label = "Branch",
		.default_value = "cantseegravity / main",
		.aria_label = "Current repository and git branch",
		.artifact = "parity/dom/geometry.json",
		.locator = "elements[832..846]",
		.node_id = CSG_FOOTER_NODE_STATUS_BRANCH,
		.event_id = CSG_FOOTER_EV_OPEN_BRANCH_PICKER,
		.align = CSG_FOOTER_ALIGN_LEFT,
		.provenance = CSG_FOOTER_PROV_CAPTURED
	},
	{
		.id = "sync-status",
		.testid = "local-machine-bridge-status-text",
		.label = "Sync",
		.default_value = "Synced",
		.aria_label = "Workspace and local bridge sync status",
		.artifact = "parity/reverse/bundles/main.js",
		.locator = "L15364",
		.node_id = CSG_FOOTER_NODE_STATUS_SYNC,
		.event_id = CSG_FOOTER_EV_TRIGGER_SYNC,
		.align = CSG_FOOTER_ALIGN_LEFT,
		.provenance = CSG_FOOTER_PROV_DESIGN
	},
	{
		.id = "model-mode",
		.testid = "composer-model-selector",
		.label = "Model",
		.default_value = "Orchestrator Gemini Neon Medium | Turbo",
		.aria_label = "Current model and execution mode",
		.artifact = "parity/dom/geometry.json",
		.locator = "elements[865..874]",
		.node_id = CSG_FOOTER_NODE_STATUS_MODEL,
		.event_id = CSG_FOOTER_EV_SELECT_MODEL,
		.align = CSG_FOOTER_ALIGN_LEFT,
		.provenance = CSG_FOOTER_PROV_CAPTURED
	},
	{
		.id = "token-quota",
		.testid = "banked-resets-covered-badge",
		.label = "Quota",
		.default_value = "Quota: 100%",
		.aria_label = "Live model quota and usage readout",
		.artifact = "parity/dom/menus/05_model_picker.json",
		.locator = "overlay.nodes[2].items[6]",
		.node_id = CSG_FOOTER_NODE_STATUS_QUOTA,
		.event_id = CSG_FOOTER_EV_OPEN_USAGE_VIEW,
		.align = CSG_FOOTER_ALIGN_LEFT,
		.provenance = CSG_FOOTER_PROV_CAPTURED
	},
	{
		.id = "connection-latency",
		.testid = "rc-status-pill",
		.label = "Connection",
		.default_value = "Connected 12ms",
		.aria_label = "Language server connection and latency",
		.artifact = "parity/screenshots/00_live_antigravity_main.png",
		.locator = "connection-banner+main.js:L22045",
		.node_id = CSG_FOOTER_NODE_STATUS_CONN,
		.event_id = CSG_FOOTER_EV_OPEN_CONN_STATUS,
		.align = CSG_FOOTER_ALIGN_RIGHT,
		.provenance = CSG_FOOTER_PROV_DESIGN
	},
	{
		.id = "problems",
		.testid = "sidecar-error-banner",
		.label = "Problems",
		.default_value = "0 err 0 warn",
		.aria_label = "Error and warning counters",
		.artifact = "parity/reverse/bundles/main.js",
		.locator = "L18356",
		.node_id = CSG_FOOTER_NODE_STATUS_PROBLEMS,
		.event_id = CSG_FOOTER_EV_OPEN_PROBLEMS,
		.align = CSG_FOOTER_ALIGN_RIGHT,
		.provenance = CSG_FOOTER_PROV_DESIGN
	},
	{
		.id = "app-version",
		.testid = "app-version",
		.label = "Version",
		.default_value = "v2.42.0",
		.aria_label = "Application version",
		.artifact = "parity/reverse/bundles/main.js",
		.locator = "L14224",
		.node_id = CSG_FOOTER_NODE_STATUS_VERSION,
		.event_id = CSG_FOOTER_EV_OPEN_ABOUT_VERSION,
		.align = CSG_FOOTER_ALIGN_RIGHT,
		.provenance = CSG_FOOTER_PROV_DESIGN
	},
	{
		.id = "tray-agents",
		.testid = "status-task-running",
		.label = "Agents",
		.default_value = "No agents running",
		.aria_label = "System tray running agent status",
		.artifact = "parity/reverse/asar/dist/tray.js",
		.locator = "L50-54",
		.node_id = CSG_FOOTER_NODE_STATUS_TRAY,
		.event_id = CSG_FOOTER_EV_OPEN_TRAY_MENU,
		.align = CSG_FOOTER_ALIGN_RIGHT,
		.provenance = CSG_FOOTER_PROV_DESIGN
	},
	{
		.id = "notifications",
		.testid = "toast-notification",
		.label = "Notifications",
		.default_value = "0",
		.aria_label = "Notifications and bottom-right toast region",
		.artifact = "parity/reverse/bundles/main.js",
		.locator = "L19899-L19906",
		.node_id = CSG_FOOTER_NODE_STATUS_NOTIF_BTN,
		.event_id = CSG_FOOTER_EV_TOGGLE_NOTIFICATIONS,
		.align = CSG_FOOTER_ALIGN_RIGHT,
		.provenance = CSG_FOOTER_PROV_DESIGN
	}
};

/*
 * Complete 87-row checklist anchor table for shell-footer-0001..shell-footer-0087.
 * Every row cites its exact artifact, locator, and CAPTURED vs DESIGN status.
 */
static const csg_footer_anchor_t k_footer_anchors[87] = {
	{ "shell-footer-0001", "agents-section-badge", "span", "parity/reverse/bundles/main.js", "L22579", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0002", "app-version", "span", "parity/reverse/bundles/main.js", "L14224", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0003", "archived-chat-banner", "div", "parity/reverse/bundles/main.js", "L22340", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0004", "ask-question-progress", "span", "parity/reverse/bundles/main.js", "L17749", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0005", "ask-question-shortcut-badge", "div", "parity/reverse/bundles/main.js", "L17723", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0006", "ask-question-writein-shortcut-badge", "div", "parity/reverse/bundles/main.js", "L17727", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0007", "aux-pane-floating-composer-attachment-badge", "span", "parity/reverse/bundles/main.js", "L23538", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0008", "aux-pane-floating-composer-comment-badge", "span", "parity/reverse/bundles/main.js", "L23537", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0009", "aux-pane-floating-composer-status", "button", "parity/reverse/bundles/main.js", "L23511", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0010", "banked-reset-success-banner", "div", "parity/reverse/bundles/main.js", "L15175", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0011", "banked-reset-success-banner-dismiss", "button", "parity/reverse/bundles/main.js", "L15175", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0012", "banked-resets-covered-badge", "span", "parity/reverse/bundles/main.js", "L15176", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0013", "battle-auto-trigger-banner", "div", "parity/reverse/bundles/main.js", "L20434", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0014", "best-of-n-recommendation-banner", "div", "parity/reverse/bundles/main.js", "L20441", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0015", "bottom-sheet", "div", "parity/reverse/bundles/main.js", "L5715", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0016", "bottom-sheet-backdrop", "div", "parity/reverse/bundles/main.js", "L7558", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0017", "bottom-sheet-grabber", "div", "parity/reverse/bundles/main.js", "L7560", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0018", "bottom-sticky-shelves", "div", "parity/reverse/bundles/main.js", "L20208", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0019", "bottom-terminal-panel", "div", "parity/reverse/bundles/main.js", "L19736", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0020", "bottom-terminal-panel-active-shell", "button", "parity/reverse/bundles/main.js", "L22924", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0021", "bottom-terminal-panel-empty", "div", "parity/reverse/bundles/main.js", "L23056", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0022", "bottom-terminal-panel-empty-new", "button", "parity/reverse/bundles/main.js", "L23056", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0023", "bottom-terminal-panel-menu-kill", "button", "parity/reverse/bundles/main.js", "L22925", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0024", "bottom-terminal-panel-menu-split", "button", "parity/reverse/bundles/main.js", "L22925", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0025", "bottom-terminal-panel-resize-handle", "div", "parity/reverse/bundles/main.js", "L23053", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0026", "bottom-terminal-panel-starting", "div", "parity/reverse/bundles/main.js", "L23055", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0027", "bottom-terminal-panel-title", "span", "parity/reverse/bundles/main.js", "L23053", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0028", "branch-list-status", "div", "parity/reverse/bundles/main.js", "L20617", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0029", "builtin-browser-caa-banner", "div", "parity/reverse/bundles/main.js", "L13626", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0030", "credentials-error-banner", "div", "parity/reverse/bundles/main.js", "L14757", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0031", "customization-hooks-badge", "span", "parity/reverse/bundles/main.js", "L18156", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0032", "customization-needs-review-badge", "span", "parity/reverse/bundles/main.js", "L15308", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0033", "customization-new-badge", "span", "parity/reverse/bundles/main.js", "L18136", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0034", "ephemeral-tool-status", "div", "parity/reverse/bundles/main.js", "L17425", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0035", "feature-banner", "div", "parity/reverse/bundles/main.js", "L22285", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0036", "feed-card-exit-progress", "div", "parity/reverse/bundles/main.js", "L21735", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0037", "feed-card-step-progress", "div", "parity/reverse/bundles/main.js", "L21758", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0038", "feedback-chat-space-card", "div", "parity/reverse/bundles/main.js", "L14814", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0039", "feedback-description-hint", "div", "parity/reverse/bundles/main.js", "L14818", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0040", "feedback-steps-hint", "div", "parity/reverse/bundles/main.js", "L14819", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0041", "file-title-badge", "span", "parity/reverse/bundles/main.js", "L17830", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0042", "file-viewer-reconnecting-banner", "div", "parity/reverse/bundles/main.js", "L18743", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0043", "fork-banner-deleted-parent", "div", "parity/reverse/bundles/main.js", "L22218", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0044", "gcp-project-combobox-banner", "div", "parity/reverse/bundles/main.js", "L14397", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0045", "hover-card-status-item", "div", "parity/reverse/bundles/main.js", "L8287", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0046", "hover-card-status-item-copy", "button", "parity/reverse/bundles/main.js", "L8287", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0047", "idle-status-text", "span", "parity/reverse/bundles/main.js", "L17777", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0048", "inline-card-recommended-badge", "span", "parity/reverse/bundles/main.js", "L11761", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0049", "jetbox-service-announcement-banner", "div", "parity/reverse/bundles/main.js", "L22137", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0050", "live-browser-status", "div", "parity/reverse/bundles/main.js", "L27352", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0051", "live-status-hover", "div", "parity/reverse/bundles/main.js", "L17560", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0052", "live-status-trailing", "div", "parity/reverse/bundles/main.js", "L17561", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0053", "load-more-status-pill", "div", "parity/reverse/bundles/main.js", "L22156", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0054", "load-newer-status", "div", "parity/reverse/bundles/main.js", "L22218", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0055", "local-machine-bridge-status-text", "div", "parity/reverse/bundles/main.js", "L15364", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0056", "location-composer-banner", "div", "parity/reverse/bundles/main.js", "L20491", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0057", "media-modal-footer", "div", "parity/reverse/bundles/main.js", "L6324", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0058", "media-modal-video-feedback", "div", "parity/reverse/bundles/main.js", "L6232", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0059", "preview-banner-switch-to-workspace", "button", "parity/reverse/bundles/main.js", "L13332", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0060", "preview-slow-guard-banner", "div", "parity/reverse/bundles/main.js", "L13332", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0061", "product-name-badge", "sup", "parity/reverse/bundles/main.js", "L23597", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0062", "progress-updates-timeline", "div", "parity/reverse/bundles/main.js", "L17337", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0063", "project-selector-item-badge", "span", "parity/reverse/bundles/main.js", "L20304", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0064", "project-selector-trigger-badge", "span", "parity/reverse/bundles/main.js", "L20330", CSG_FOOTER_PROV_CAPTURED },
	{ "shell-footer-0065", "queued-messages-status", "span", "parity/reverse/bundles/main.js", "L20949", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0066", "rc-pairing-expired-banner", "div", "parity/reverse/bundles/main.js", "L14679", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0067", "rc-status-pill", "button", "parity/reverse/bundles/main.js", "L22045", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0068", "rc-status-popover", "div", "parity/reverse/bundles/main.js", "L22045", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0069", "run-command-target-badge", "span", "parity/reverse/bundles/main.js", "L19120", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0070", "running-status", "div", "parity/reverse/bundles/main.js", "L15059", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0071", "setup-script-status", "div", "parity/reverse/bundles/main.js", "L14496", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0072", "side-panel-link-drop-indicator", "div", "parity/reverse/bundles/main.js", "L23073", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0073", "side-question-tool-status", "div", "parity/reverse/bundles/main.js", "L20391", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0074", "side-question-waiting-status", "div", "parity/reverse/bundles/main.js", "L20392", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0075", "sidecar-error-banner", "div", "parity/reverse/bundles/main.js", "L18356", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0076", "status-icon-stack", "span", "parity/reverse/bundles/main.js", "L8282", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0077", "status-loading-spinner", "span", "parity/dom/live_dom.json", "main.js:L17065", CSG_FOOTER_PROV_CAPTURED },
	{ "shell-footer-0078", "status-task-running", "svg", "parity/reverse/bundles/main.js", "L17066", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0079", "suggested-input-tab-badge", "button", "parity/reverse/bundles/main.js", "L21103", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0080", "url-security-indicator", "button", "parity/reverse/bundles/main.js", "L13567", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0081", "workflow-deprecation-banner", "div", "parity/reverse/bundles/main.js", "L20511", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0082", "workspace-mismatch-banner", "div", "parity/reverse/bundles/main.js", "L20515", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0083", "workspace-trust-banner-error", "span", "parity/reverse/bundles/main.js", "L20494", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0084", "workspace-trust-banner-text", "span", "parity/reverse/bundles/main.js", "L20493", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0085", "workspace-trust-banner-trust-btn", "button", "parity/reverse/bundles/main.js", "L20494", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0086", "workspace-trust-restricted-banner", "div", "parity/reverse/bundles/main.js", "L20493", CSG_FOOTER_PROV_DESIGN },
	{ "shell-footer-0087", "system-tray-menu", "menu", "parity/reverse/asar/dist/tray.js", "module root", CSG_FOOTER_PROV_DESIGN }
};

const csg_uikit_surface_t *csg_uikit_footer_surface(void) {
	return &k_footer_surface;
}

const csg_footer_status_item_t *csg_uikit_footer_status_items(size_t *out_count) {
	if (out_count) {
		*out_count = sizeof(k_footer_status_items) / sizeof(k_footer_status_items[0]);
	}
	return k_footer_status_items;
}

const csg_footer_anchor_t *csg_uikit_footer_anchors(size_t *out_count) {
	if (out_count) {
		*out_count = sizeof(k_footer_anchors) / sizeof(k_footer_anchors[0]);
	}
	return k_footer_anchors;
}

size_t csg_uikit_footer_render_usage_json(
	const csg_account_store_t *store,
	int64_t now_sec,
	char *out_buf,
	size_t out_cap
) {
	return csg_usage_render_json(store, now_sec, out_buf, out_cap);
}

size_t csg_uikit_footer_render_usage_html(
	const csg_account_store_t *store,
	int64_t now_sec,
	char *out_buf,
	size_t out_cap
) {
	return csg_usage_render_html(store, now_sec, out_buf, out_cap);
}

size_t csg_uikit_footer_format_model_status(
	csg_provider_id_t provider_id,
	const csg_account_store_t *store,
	const char *model_id,
	const char *mode_label,
	int64_t now_sec,
	char *out_buf,
	size_t out_cap
) {
	if (!out_buf || out_cap == 0) {
		return 0;
	}
	out_buf[0] = '\0';

	const csg_provider_spec_t *prov = csg_provider_get(provider_id);
	const char *prov_name = prov ? prov->display_name : "Unknown Provider";
	const char *mode = (mode_label && mode_label[0]) ? mode_label : "Turbo";
	const char *model_display = (model_id && model_id[0]) ? model_id : "Orchestrator Gemini Neon Medium";

	const csg_account_t *primary = store ? csg_accounts_select_for_ide(store) : NULL;
	const csg_model_quota_t *quota = NULL;
	if (primary && model_id && model_id[0]) {
		quota = csg_account_find_quota_const(primary, model_id);
	}
	if (!quota && primary && primary->quota_count > 0) {
		quota = &primary->quotas[0];
	}

	int n = 0;
	if (quota) {
		if (quota->display_name[0] != '\0') {
			model_display = quota->display_name;
		}
		if (quota->reset_epoch_sec > now_sec) {
			int64_t rem = quota->reset_epoch_sec - now_sec;
			int64_t hrs = rem / 3600;
			int64_t mins = (rem % 3600) / 60;
			n = snprintf(
				out_buf, out_cap,
				"%s | %s | %s | %.0f%% (%lldh %lldm)",
				model_display, mode, prov_name,
				quota->remaining_pct, (long long)hrs, (long long)mins
			);
		} else {
			n = snprintf(
				out_buf, out_cap,
				"%s | %s | %s | %.0f%%",
				model_display, mode, prov_name, quota->remaining_pct
			);
		}
	} else {
		n = snprintf(out_buf, out_cap, "%s | %s | %s", model_display, mode, prov_name);
	}

	if (n < 0) {
		out_buf[0] = '\0';
		return 0;
	}
	return ((size_t)n >= out_cap) ? (out_cap - 1) : (size_t)n;
}

size_t csg_uikit_footer_format_tray_label(
	uint32_t running_agents,
	char *out_buf,
	size_t out_cap
) {
	if (!out_buf || out_cap == 0) {
		return 0;
	}
	int n = 0;
	if (running_agents == 0) {
		n = snprintf(out_buf, out_cap, "No agents running");
	} else if (running_agents == 1) {
		n = snprintf(out_buf, out_cap, "1 agent running");
	} else {
		n = snprintf(out_buf, out_cap, "%u agents running", running_agents);
	}
	if (n < 0) {
		out_buf[0] = '\0';
		return 0;
	}
	return ((size_t)n >= out_cap) ? (out_cap - 1) : (size_t)n;
}

void csg_uikit_footer_mount_live(
	csg_vdom_t *v,
	const csg_account_store_t *store,
	csg_provider_id_t provider_id,
	const char *model_id,
	const char *mode_label,
	const char *branch_name,
	uint32_t latency_ms,
	uint32_t error_count,
	uint32_t warning_count,
	uint32_t running_agents,
	int64_t now_sec
) {
	if (!v) {
		return;
	}
	csg_vdom_mount_surface(v, &k_footer_surface);

	char buf[160];

	/* Live branch & repo indicator */
	if (branch_name && branch_name[0]) {
		snprintf(buf, sizeof(buf), "cantseegravity / %s", branch_name);
		csg_vdom_text(v, CSG_FOOTER_NODE_STATUS_BRANCH, buf);
		csg_vdom_text(v, CSG_FOOTER_NODE_BRANCH_STATUS, branch_name);
	}

	/* Live model + mode + provider indicator from @oauth + @infra */
	csg_uikit_footer_format_model_status(
		provider_id, store, model_id, mode_label, now_sec, buf, sizeof(buf)
	);
	csg_vdom_text(v, CSG_FOOTER_NODE_STATUS_MODEL, buf);

	const csg_account_t *primary = store ? csg_accounts_select_for_ide(store) : NULL;
	const csg_model_quota_t *quota = NULL;
	if (primary && model_id && model_id[0]) {
		quota = csg_account_find_quota_const(primary, model_id);
	}
	if (!quota && primary && primary->quota_count > 0) {
		quota = &primary->quotas[0];
	}
	if (quota) {
		if (quota->display_name[0] != '\0') {
			csg_vdom_text(v, CSG_FOOTER_NODE_MODEL_LABEL, quota->display_name);
		}
		snprintf(
			buf, sizeof(buf),
			"Quota %.0f%% (%u/%u) | %s",
			quota->remaining_pct,
			quota->used_requests,
			quota->limit_requests,
			primary->plan_tier[0] ? primary->plan_tier : "Ultra"
		);
		csg_vdom_text(v, CSG_FOOTER_NODE_STATUS_QUOTA, buf);
	}

	if (mode_label && mode_label[0]) {
		csg_vdom_text(v, CSG_FOOTER_NODE_MODE_LABEL, mode_label);
	}

	/* Live connection latency indicator */
	snprintf(buf, sizeof(buf), "Connected %ums", latency_ms);
	csg_vdom_text(v, CSG_FOOTER_NODE_STATUS_CONN, buf);

	/* Live error/warning indicator */
	snprintf(buf, sizeof(buf), "%u err %u warn", error_count, warning_count);
	csg_vdom_text(v, CSG_FOOTER_NODE_STATUS_PROBLEMS, buf);

	/* Live tray running agent label (tray.js parity) */
	csg_uikit_footer_format_tray_label(running_agents, buf, sizeof(buf));
	csg_vdom_text(v, CSG_FOOTER_NODE_STATUS_TRAY, buf);
}
