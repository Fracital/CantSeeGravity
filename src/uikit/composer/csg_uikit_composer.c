#include "csg_uikit_composer.h"
#include "csg_uikit_composer_anchors.inc"

/*
 * Static-const Antigravity Composer UI surface descriptor.
 * Zero heap allocation, zero idle timers, static const data only.
 *
 * Every rect is taken verbatim from parity/dom/geometry.json (1829x983).
 * Every CSS custom property is taken verbatim from parity/css/custom_properties.json
 * and parity/dom/live_dom.json.
 * Every menu panel rect is taken verbatim from parity/dom/menus/05_model_picker.json
 * and parity/dom/menus/diffs/{09,10,11}_*.json.
 */

#define EV_BIT(ev) ((uint8_t)(1u << (uint8_t)(ev)))

static const csg_uikit_node_t k_composer_nodes[] = {
	/* Dock & max-width wrapper (parity/dom/geometry.json idx 795, 796) */
	{
		.id         = CSG_COMPOSER_NODE_DOCK,
		.parent_id  = 0u,
		.tag        = "div",
		.dom_id     = "csg-composer-dock",
		.classes    = "z-[1] shrink-0 w-full flex flex-col items-center px-4 pb-6",
		.text       = "",
		.x = 257.0f, .y = 833.0f, .w = 1564.0f, .h = 142.0f,
		.event_id   = 0u,
		.event_mask = 0u
	},
	{
		.id         = CSG_COMPOSER_NODE_SHELL,
		.parent_id  = CSG_COMPOSER_NODE_DOCK,
		.tag        = "div",
		.dom_id     = "csg-composer-shell",
		.classes    = "flex flex-col gap-2 w-full",
		.text       = "",
		.x = 655.0f, .y = 833.0f, .w = 768.0f, .h = 118.0f,
		.event_id   = 0u,
		.event_mask = 0u
	},
	/* Outer composer surface (parity/dom/geometry.json idx 817) */
	{
		.id         = CSG_COMPOSER_NODE_ROOT,
		.parent_id  = CSG_COMPOSER_NODE_SHELL,
		.tag        = "div",
		.dom_id     = "csg-composer-root",
		.classes    = "surface-composer relative flex flex-col p-px rounded-2xl bg-card-border",
		.text       = "",
		.x = 655.0f, .y = 833.0f, .w = 768.0f, .h = 118.0f,
		.event_id   = 0u,
		.event_mask = 0u
	},
	/* Snow layer over the chat bar (parity/dom/geometry.json idx 818..821, live_dom.json) */
	{
		.id         = CSG_COMPOSER_NODE_SNOW_OVERLAY,
		.parent_id  = CSG_COMPOSER_NODE_ROOT,
		.tag        = "div",
		.dom_id     = "csg-composer-snow-overlay",
		.classes    = "pointer-events-none absolute inset-0 z-[2]",
		.text       = "",
		.x = 655.0f, .y = 833.0f, .w = 768.0f, .h = 118.0f,
		.event_id   = 0u,
		.event_mask = 0u
	},
	{
		.id         = CSG_COMPOSER_NODE_SNOW_CANVAS,
		.parent_id  = CSG_COMPOSER_NODE_SNOW_OVERLAY,
		.tag        = "canvas",
		.dom_id     = "csg-composer-snow-canvas",
		.classes    = "pointer-events-none absolute block",
		.text       = "",
		.x = 639.0f, .y = 732.0f, .w = 800.0f, .h = 124.0f,
		.event_id   = 0u,
		.event_mask = 0u
	},
	{
		.id         = CSG_COMPOSER_NODE_SNOW_DRIFT_ZONE,
		.parent_id  = CSG_COMPOSER_NODE_SNOW_OVERLAY,
		.tag        = "div",
		.dom_id     = "csg-composer-snow-drift",
		.classes    = "pointer-events-auto absolute left-4 right-4 h-[8px]",
		.text       = "",
		.x = 671.0f, .y = 825.0f, .w = 736.0f, .h = 8.0f,
		.event_id   = 0u,
		.event_mask = 0u
	},
	{
		.id         = CSG_COMPOSER_NODE_SNOW_DISMISS_BTN,
		.parent_id  = CSG_COMPOSER_NODE_SNOW_OVERLAY,
		.tag        = "button",
		.dom_id     = "csg-composer-snow-dismiss",
		.classes    = "absolute z-[3] flex h-5 w-5 items-center justify-center rounded-full border border-border",
		.text       = "",
		.x = 1415.0f, .y = 736.0f, .w = 20.0f, .h = 20.0f,
		.event_id   = CSG_COMPOSER_EV_SNOW_DISMISS,
		.event_mask = EV_BIT(CSG_EV_CLICK)
	},
	/* Optional seasonal Santa hat toggle (parity/dom/geometry.json idx 801; off by default, never hardcoded) */
	{
		.id         = CSG_COMPOSER_NODE_SEASONAL_HAT_BTN,
		.parent_id  = CSG_COMPOSER_NODE_ROOT,
		.tag        = "button",
		.dom_id     = "csg-composer-seasonal-hat",
		.classes    = "absolute left-0 top-0 cursor-pointer select-none rounded-xl border-0 bg-transparent p-0 z-[5]",
		.text       = "",
		.x = 621.0f, .y = 791.0f, .w = 70.0f, .h = 54.39f,
		.event_id   = CSG_COMPOSER_EV_HAT_TOGGLE,
		.event_mask = EV_BIT(CSG_EV_CLICK)
	},
	/* Top context row: Workspace Picker + Environment Picker (parity/dom/geometry.json idx 824..846) */
	{
		.id         = CSG_COMPOSER_NODE_HEADER_GRID,
		.parent_id  = CSG_COMPOSER_NODE_ROOT,
		.tag        = "div",
		.dom_id     = "csg-composer-header-grid",
		.classes    = "grid transition-[grid-template-rows] ease-expo-out motion-reduce:transition-none",
		.text       = "",
		.x = 655.0f, .y = 833.0f, .w = 768.0f, .h = 36.0f,
		.event_id   = 0u,
		.event_mask = 0u
	},
	{
		.id         = CSG_COMPOSER_NODE_HEADER_BAR,
		.parent_id  = CSG_COMPOSER_NODE_HEADER_GRID,
		.tag        = "div",
		.dom_id     = "csg-composer-header-bar",
		.classes    = "relative z-[1] flex w-full items-center justify-between py-1 gap-2 text-sm pl-1 pr-2",
		.text       = "",
		.x = 655.0f, .y = 833.0f, .w = 768.0f, .h = 36.0f,
		.event_id   = 0u,
		.event_mask = 0u
	},
	{
		.id         = CSG_COMPOSER_NODE_HEADER_LEFT,
		.parent_id  = CSG_COMPOSER_NODE_HEADER_BAR,
		.tag        = "div",
		.dom_id     = "csg-composer-header-left",
		.classes    = "flex items-center gap-0.5 min-w-0 flex-1",
		.text       = "",
		.x = 659.0f, .y = 837.0f, .w = 756.0f, .h = 28.0f,
		.event_id   = 0u,
		.event_mask = 0u
	},
	{
		.id         = CSG_COMPOSER_NODE_WORKSPACE_WRAP,
		.parent_id  = CSG_COMPOSER_NODE_HEADER_LEFT,
		.tag        = "div",
		.dom_id     = "csg-composer-workspace-wrap",
		.classes    = "flex items-center gap-0.5 min-w-0",
		.text       = "",
		.x = 659.0f, .y = 837.0f, .w = 154.34f, .h = 28.0f,
		.event_id   = 0u,
		.event_mask = 0u
	},
	{
		.id         = CSG_COMPOSER_NODE_WORKSPACE_BTN,
		.parent_id  = CSG_COMPOSER_NODE_WORKSPACE_WRAP,
		.tag        = "button",
		.dom_id     = "csg-composer-workspace-btn",
		.classes    = "agy-button agy-button-custom inline-flex items-center rounded-full gap-1 pl-2 pr-1.5 text-base",
		.text       = "",
		.x = 659.0f, .y = 837.0f, .w = 154.34f, .h = 28.0f,
		.event_id   = CSG_COMPOSER_EV_WORKSPACE_TOGGLE,
		.event_mask = EV_BIT(CSG_EV_CLICK)
	},
	{
		.id         = CSG_COMPOSER_NODE_WORKSPACE_LABEL,
		.parent_id  = CSG_COMPOSER_NODE_WORKSPACE_BTN,
		.tag        = "span",
		.dom_id     = "csg-composer-workspace-label",
		.classes    = "truncate flex-1 min-w-0",
		.text       = "cantseegravity",
		.x = 687.0f, .y = 841.0f, .w = 104.34f, .h = 20.0f,
		.event_id   = 0u,
		.event_mask = 0u
	},
	{
		.id         = CSG_COMPOSER_NODE_ENV_WRAP,
		.parent_id  = CSG_COMPOSER_NODE_HEADER_LEFT,
		.tag        = "div",
		.dom_id     = "csg-composer-env-wrap",
		.classes    = "flex items-center gap-1 min-w-0",
		.text       = "",
		.x = 815.34f, .y = 839.0f, .w = 69.98f, .h = 24.0f,
		.event_id   = 0u,
		.event_mask = 0u
	},
	{
		.id         = CSG_COMPOSER_NODE_ENV_BTN,
		.parent_id  = CSG_COMPOSER_NODE_ENV_WRAP,
		.tag        = "button",
		.dom_id     = "csg-composer-env-btn",
		.classes    = "agy-button agy-button-custom inline-flex items-center rounded-full h-6 px-1 gap-0.5 text-sm",
		.text       = "",
		.x = 815.34f, .y = 839.0f, .w = 69.98f, .h = 24.0f,
		.event_id   = CSG_COMPOSER_EV_ENVIRONMENT_TOGGLE,
		.event_mask = EV_BIT(CSG_EV_CLICK)
	},
	{
		.id         = CSG_COMPOSER_NODE_ENV_LABEL,
		.parent_id  = CSG_COMPOSER_NODE_ENV_BTN,
		.tag        = "span",
		.dom_id     = "csg-composer-env-label",
		.classes    = "select-none truncate min-w-0 max-w-36",
		.text       = "main",
		.x = 835.34f, .y = 843.0f, .w = 29.98f, .h = 16.0f,
		.event_id   = 0u,
		.event_mask = 0u
	},
	/* Inner composer card (parity/dom/geometry.json idx 847..881) */
	{
		.id         = CSG_COMPOSER_NODE_CARD,
		.parent_id  = CSG_COMPOSER_NODE_ROOT,
		.tag        = "div",
		.dom_id     = "csg-composer-card",
		.classes    = "surface-composer-card relative z-[1] flex flex-col gap-0 p-1 rounded-2xl bg-card",
		.text       = "",
		.x = 655.0f, .y = 869.0f, .w = 768.0f, .h = 82.0f,
		.event_id   = 0u,
		.event_mask = 0u
	},
	{
		.id         = CSG_COMPOSER_NODE_FROST_WRAP,
		.parent_id  = CSG_COMPOSER_NODE_CARD,
		.tag        = "div",
		.dom_id     = "csg-composer-frost-wrap",
		.classes    = "pointer-events-none absolute inset-0 -z-[1] overflow-hidden rounded-[inherit]",
		.text       = "",
		.x = 656.0f, .y = 870.0f, .w = 766.0f, .h = 80.0f,
		.event_id   = 0u,
		.event_mask = 0u
	},
	{
		.id         = CSG_COMPOSER_NODE_FROST_CANVAS,
		.parent_id  = CSG_COMPOSER_NODE_FROST_WRAP,
		.tag        = "canvas",
		.dom_id     = "csg-composer-frost-canvas",
		.classes    = "absolute left-0 top-0 block",
		.text       = "",
		.x = 656.0f, .y = 870.0f, .w = 768.0f, .h = 80.0f,
		.event_id   = 0u,
		.event_mask = 0u
	},
	/* Attachment chip container (parity/reverse/bundles/main.js:7645 chat-composer-attachments) */
	{
		.id         = CSG_COMPOSER_NODE_ATTACHMENTS,
		.parent_id  = CSG_COMPOSER_NODE_CARD,
		.tag        = "div",
		.dom_id     = "chat-composer-attachments",
		.classes    = "flex flex-wrap items-center gap-1 border-b border-border p-1",
		.text       = "",
		.x = 660.0f, .y = 874.0f, .w = 758.0f, .h = 0.0f,
		.event_id   = CSG_COMPOSER_EV_ATTACHMENT_REMOVE,
		.event_mask = EV_BIT(CSG_EV_CLICK)
	},
	/* Message input + placeholder (parity/dom/geometry.json idx 850..855, controls[77]) */
	{
		.id         = CSG_COMPOSER_NODE_INPUT_WRAP,
		.parent_id  = CSG_COMPOSER_NODE_CARD,
		.tag        = "div",
		.dom_id     = "csg-composer-input-wrap",
		.classes    = "relative w-full",
		.text       = "",
		.x = 660.0f, .y = 874.0f, .w = 758.0f, .h = 40.0f,
		.event_id   = 0u,
		.event_mask = 0u
	},
	{
		.id         = CSG_COMPOSER_NODE_INPUT_COMBOBOX,
		.parent_id  = CSG_COMPOSER_NODE_INPUT_WRAP,
		.tag        = "div",
		.dom_id     = "csg-composer-input",
		.classes    = "max-h-[300px] rounded-md cursor-text overflow-x-hidden overflow-y-auto leading-6 p-2",
		.text       = "",
		.x = 660.0f, .y = 874.0f, .w = 758.0f, .h = 40.0f,
		.event_id   = CSG_COMPOSER_EV_INPUT_CHANGE,
		.event_mask = EV_BIT(CSG_EV_INPUT) | EV_BIT(CSG_EV_KEYDOWN)
	},
	{
		.id         = CSG_COMPOSER_NODE_PLACEHOLDER,
		.parent_id  = CSG_COMPOSER_NODE_INPUT_WRAP,
		.tag        = "p",
		.dom_id     = "csg-composer-placeholder",
		.classes    = "pointer-events-none absolute left-2 right-2 top-2 z-0 truncate leading-6 opacity-60",
		.text       = "Ask anything, @ to mention, / for actions",
		.x = 668.0f, .y = 882.0f, .w = 742.0f, .h = 24.0f,
		.event_id   = 0u,
		.event_mask = 0u
	},
	/* Footer bar: Add Context, Model Picker, Execution Mode, Send (parity/dom/geometry.json idx 856..881) */
	{
		.id         = CSG_COMPOSER_NODE_FOOTER,
		.parent_id  = CSG_COMPOSER_NODE_CARD,
		.tag        = "div",
		.dom_id     = "csg-composer-footer",
		.classes    = "agy-composer-footer flex w-full items-center justify-between gap-1 p-0.5",
		.text       = "",
		.x = 660.0f, .y = 914.0f, .w = 758.0f, .h = 32.0f,
		.event_id   = 0u,
		.event_mask = 0u
	},
	{
		.id         = CSG_COMPOSER_NODE_FOOTER_LEFT,
		.parent_id  = CSG_COMPOSER_NODE_FOOTER,
		.tag        = "div",
		.dom_id     = "csg-composer-footer-left",
		.classes    = "flex min-w-0 flex-1 items-center gap-0",
		.text       = "",
		.x = 662.0f, .y = 916.0f, .w = 610.98f, .h = 28.0f,
		.event_id   = 0u,
		.event_mask = 0u
	},
	{
		.id         = CSG_COMPOSER_NODE_PLUS_BTN,
		.parent_id  = CSG_COMPOSER_NODE_FOOTER_LEFT,
		.tag        = "button",
		.dom_id     = "csg-composer-plus-btn",
		.classes    = "p-1.5 rounded-full text-secondary-foreground hover:bg-secondary cursor-pointer",
		.text       = "",
		.x = 662.0f, .y = 916.0f, .w = 28.0f, .h = 28.0f,
		.event_id   = CSG_COMPOSER_EV_CONTEXT_TOGGLE,
		.event_mask = EV_BIT(CSG_EV_CLICK)
	},
	{
		.id         = CSG_COMPOSER_NODE_FILE_INPUT,
		.parent_id  = CSG_COMPOSER_NODE_FOOTER_LEFT,
		.tag        = "input",
		.dom_id     = "csg-composer-file-input",
		.classes    = "hidden",
		.text       = "",
		.x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f,
		.event_id   = CSG_COMPOSER_EV_ATTACHMENT_PICK,
		.event_mask = EV_BIT(CSG_EV_INPUT)
	},
	{
		.id         = CSG_COMPOSER_NODE_FOLDER_INPUT,
		.parent_id  = CSG_COMPOSER_NODE_FOOTER_LEFT,
		.tag        = "input",
		.dom_id     = "chat-composer-folder-input",
		.classes    = "hidden",
		.text       = "",
		.x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f,
		.event_id   = CSG_COMPOSER_EV_FOLDER_PICK,
		.event_mask = EV_BIT(CSG_EV_INPUT)
	},
	{
		.id         = CSG_COMPOSER_NODE_MODEL_WRAP,
		.parent_id  = CSG_COMPOSER_NODE_FOOTER_LEFT,
		.tag        = "div",
		.dom_id     = "csg-composer-model-wrap",
		.classes    = "flex items-center gap-0 min-w-0",
		.text       = "",
		.x = 690.0f, .y = 916.0f, .w = 257.31f, .h = 28.0f,
		.event_id   = 0u,
		.event_mask = 0u
	},
	{
		.id         = CSG_COMPOSER_NODE_MODEL_BTN,
		.parent_id  = CSG_COMPOSER_NODE_MODEL_WRAP,
		.tag        = "button",
		.dom_id     = "csg-composer-model-btn",
		.classes    = "flex cursor-pointer items-center h-7 gap-1 rounded-full pl-2 pr-1 text-sm min-w-0",
		.text       = "",
		.x = 689.0f, .y = 915.0f, .w = 257.31f, .h = 28.0f,
		.event_id   = CSG_COMPOSER_EV_MODEL_TOGGLE,
		.event_mask = EV_BIT(CSG_EV_CLICK)
	},
	{
		.id         = CSG_COMPOSER_NODE_MODEL_ICON,
		.parent_id  = CSG_COMPOSER_NODE_MODEL_BTN,
		.tag        = "svg",
		.dom_id     = "csg-composer-model-icon",
		.classes    = "csg-family-icon agy-model-logo agy-gemini-logo shrink-0",
		.text       = "",
		.x = 697.0f, .y = 922.0f, .w = 14.0f, .h = 14.0f,
		.event_id   = 0u,
		.event_mask = 0u
	},
	{
		.id         = CSG_COMPOSER_NODE_MODEL_LABEL,
		.parent_id  = CSG_COMPOSER_NODE_MODEL_BTN,
		.tag        = "span",
		.dom_id     = "csg-composer-model-label",
		.classes    = "min-w-0 overflow-x-clip text-ellipsis whitespace-nowrap",
		.text       = "Orchestrator ",
		.x = 715.0f, .y = 921.0f, .w = 209.31f, .h = 16.0f,
		.event_id   = 0u,
		.event_mask = 0u
	},
	{
		.id         = CSG_COMPOSER_NODE_MODEL_SUBLABEL,
		.parent_id  = CSG_COMPOSER_NODE_MODEL_LABEL,
		.tag        = "span",
		.dom_id     = "csg-composer-model-sublabel",
		.classes    = "opacity-70",
		.text       = "Gemini Neon Medium",
		.x = 794.75f, .y = 922.0f, .w = 129.56f, .h = 14.0f,
		.event_id   = 0u,
		.event_mask = 0u
	},
	{
		.id         = CSG_COMPOSER_NODE_FOOTER_RIGHT,
		.parent_id  = CSG_COMPOSER_NODE_FOOTER,
		.tag        = "div",
		.dom_id     = "csg-composer-footer-right",
		.classes    = "shrink-0 flex items-center gap-0.5",
		.text       = "",
		.x = 1277.98f, .y = 915.0f, .w = 139.02f, .h = 28.0f,
		.event_id   = 0u,
		.event_mask = 0u
	},
	{
		.id         = CSG_COMPOSER_NODE_MODE_BTN,
		.parent_id  = CSG_COMPOSER_NODE_FOOTER_RIGHT,
		.tag        = "button",
		.dom_id     = "csg-composer-mode-btn",
		.classes    = "flex cursor-pointer items-center h-7 gap-1 rounded-full pl-1.5 pr-1 text-sm shrink-0",
		.text       = "",
		.x = 1277.98f, .y = 915.0f, .w = 79.02f, .h = 28.0f,
		.event_id   = CSG_COMPOSER_EV_MODE_TOGGLE,
		.event_mask = EV_BIT(CSG_EV_CLICK)
	},
	{
		.id         = CSG_COMPOSER_NODE_MODE_LABEL,
		.parent_id  = CSG_COMPOSER_NODE_MODE_BTN,
		.tag        = "span",
		.dom_id     = "csg-composer-mode-label",
		.classes    = "@max-[400px]/input-footer:hidden",
		.text       = "Turbo",
		.x = 1301.98f, .y = 921.0f, .w = 33.02f, .h = 16.0f,
		.event_id   = 0u,
		.event_mask = 0u
	},
	{
		.id         = CSG_COMPOSER_NODE_MIC_BTN,
		.parent_id  = CSG_COMPOSER_NODE_FOOTER_RIGHT,
		.tag        = "button",
		.dom_id     = "csg-composer-mic-btn",
		.classes    = "p-1.5 rounded-full text-secondary-foreground hover:bg-secondary cursor-pointer",
		.text       = "",
		.x = 1359.0f, .y = 915.0f, .w = 28.0f, .h = 28.0f,
		.event_id   = CSG_COMPOSER_EV_MIC_TOGGLE,
		.event_mask = EV_BIT(CSG_EV_CLICK)
	},
	{
		.id         = CSG_COMPOSER_NODE_SEND_WRAP,
		.parent_id  = CSG_COMPOSER_NODE_FOOTER_RIGHT,
		.tag        = "div",
		.dom_id     = "csg-composer-send-wrap",
		.classes    = "flex items-center gap-1.5",
		.text       = "",
		.x = 1389.0f, .y = 915.0f, .w = 28.0f, .h = 28.0f,
		.event_id   = 0u,
		.event_mask = 0u
	},
	{
		.id         = CSG_COMPOSER_NODE_SEND_BTN,
		.parent_id  = CSG_COMPOSER_NODE_SEND_WRAP,
		.tag        = "button",
		.dom_id     = "csg-composer-send-btn",
		.classes    = "agy-send-button flex items-center justify-center w-7 h-7 p-1.5 rounded-full",
		.text       = "",
		.x = 1389.0f, .y = 915.0f, .w = 28.0f, .h = 28.0f,
		.event_id   = CSG_COMPOSER_EV_SEND_SUBMIT,
		.event_mask = EV_BIT(CSG_EV_CLICK) | EV_BIT(CSG_EV_SUBMIT)
	},
	/* Parity data-testid and dynamic voice/queue/error anchors */
	{
		.id         = CSG_COMPOSER_NODE_ERROR,
		.parent_id  = CSG_COMPOSER_NODE_SHELL,
		.tag        = "div",
		.dom_id     = "chat-composer-error",
		.classes    = "hidden",
		.text       = "",
		.x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f,
		.event_id   = 0u,
		.event_mask = 0u
	},
	{
		.id         = CSG_COMPOSER_NODE_QUEUED_CARD,
		.parent_id  = CSG_COMPOSER_NODE_SHELL,
		.tag        = "div",
		.dom_id     = "queued-messages-card",
		.classes    = "hidden",
		.text       = "",
		.x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f,
		.event_id   = 0u,
		.event_mask = 0u
	},
	{
		.id         = CSG_COMPOSER_NODE_SNOW_OVERLAY_TID,
		.parent_id  = CSG_COMPOSER_NODE_ROOT,
		.tag        = "div",
		.dom_id     = "holiday-snow-overlay",
		.classes    = "pointer-events-none absolute inset-0 z-[2]",
		.text       = "",
		.x = 655.0f, .y = 833.0f, .w = 768.0f, .h = 118.0f,
		.event_id   = 0u,
		.event_mask = 0u
	},
	{
		.id         = CSG_COMPOSER_NODE_SNOW_RIDGE_TID,
		.parent_id  = CSG_COMPOSER_NODE_SNOW_OVERLAY,
		.tag        = "div",
		.dom_id     = "holiday-snow-ridge-hit",
		.classes    = "pointer-events-auto absolute left-4 right-4 h-[8px]",
		.text       = "",
		.x = 671.0f, .y = 825.0f, .w = 736.0f, .h = 8.0f,
		.event_id   = 0u,
		.event_mask = 0u
	},
	{
		.id         = CSG_COMPOSER_NODE_SNOW_DISMISS_TID,
		.parent_id  = CSG_COMPOSER_NODE_SNOW_OVERLAY,
		.tag        = "button",
		.dom_id     = "holiday-frost-dismiss-button",
		.classes    = "absolute z-[3] flex h-5 w-5 items-center justify-center rounded-full border border-border",
		.text       = "",
		.x = 1415.0f, .y = 736.0f, .w = 20.0f, .h = 20.0f,
		.event_id   = CSG_COMPOSER_EV_SNOW_DISMISS,
		.event_mask = EV_BIT(CSG_EV_CLICK)
	},
	{
		.id         = CSG_COMPOSER_NODE_PROJECT_TRIG_TID,
		.parent_id  = CSG_COMPOSER_NODE_WORKSPACE_WRAP,
		.tag        = "button",
		.dom_id     = "project-selector-trigger",
		.classes    = "agy-button agy-button-custom inline-flex items-center rounded-full gap-1 pl-2 pr-1.5 text-base",
		.text       = "",
		.x = 659.0f, .y = 837.0f, .w = 154.34f, .h = 28.0f,
		.event_id   = CSG_COMPOSER_EV_WORKSPACE_TOGGLE,
		.event_mask = EV_BIT(CSG_EV_CLICK)
	},
	{
		.id         = CSG_COMPOSER_NODE_ENV_TRIG_TID,
		.parent_id  = CSG_COMPOSER_NODE_ENV_WRAP,
		.tag        = "button",
		.dom_id     = "environment-selector-trigger",
		.classes    = "agy-button agy-button-custom inline-flex items-center rounded-full h-6 px-1 gap-0.5 text-sm",
		.text       = "",
		.x = 815.34f, .y = 839.0f, .w = 69.98f, .h = 24.0f,
		.event_id   = CSG_COMPOSER_EV_ENVIRONMENT_TOGGLE,
		.event_mask = EV_BIT(CSG_EV_CLICK)
	},
	{
		.id         = CSG_COMPOSER_NODE_ADD_CTX_TID,
		.parent_id  = CSG_COMPOSER_NODE_FOOTER_LEFT,
		.tag        = "button",
		.dom_id     = "add-context-button",
		.classes    = "p-1.5 rounded-full text-secondary-foreground hover:bg-secondary cursor-pointer",
		.text       = "",
		.x = 661.0f, .y = 915.0f, .w = 28.0f, .h = 28.0f,
		.event_id   = CSG_COMPOSER_EV_CONTEXT_TOGGLE,
		.event_mask = EV_BIT(CSG_EV_CLICK)
	},
	{
		.id         = CSG_COMPOSER_NODE_MODEL_TRIG_TID,
		.parent_id  = CSG_COMPOSER_NODE_MODEL_WRAP,
		.tag        = "button",
		.dom_id     = "model-selector-trigger",
		.classes    = "flex cursor-pointer items-center h-7 gap-1 rounded-full pl-2 pr-1 text-sm min-w-0",
		.text       = "",
		.x = 689.0f, .y = 915.0f, .w = 257.31f, .h = 28.0f,
		.event_id   = CSG_COMPOSER_EV_MODEL_TOGGLE,
		.event_mask = EV_BIT(CSG_EV_CLICK)
	},
	{
		.id         = CSG_COMPOSER_NODE_PERM_TRIG_TID,
		.parent_id  = CSG_COMPOSER_NODE_FOOTER_RIGHT,
		.tag        = "button",
		.dom_id     = "permissions-selector-trigger",
		.classes    = "flex cursor-pointer items-center h-7 gap-1 rounded-full pl-1.5 pr-1 text-sm shrink-0",
		.text       = "",
		.x = 1277.98f, .y = 915.0f, .w = 79.02f, .h = 28.0f,
		.event_id   = CSG_COMPOSER_EV_MODE_TOGGLE,
		.event_mask = EV_BIT(CSG_EV_CLICK)
	},
	{
		.id         = CSG_COMPOSER_NODE_VOICE_DOCK,
		.parent_id  = CSG_COMPOSER_NODE_SHELL,
		.tag        = "div",
		.dom_id     = "voice-dock",
		.classes    = "hidden",
		.text       = "",
		.x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f,
		.event_id   = 0u,
		.event_mask = 0u
	},
	{
		.id         = CSG_COMPOSER_NODE_VOICE_MUTE,
		.parent_id  = CSG_COMPOSER_NODE_VOICE_DOCK,
		.tag        = "button",
		.dom_id     = "voice-mute-button",
		.classes    = "hidden",
		.text       = "",
		.x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f,
		.event_id   = 0u,
		.event_mask = 0u
	},
	{
		.id         = CSG_COMPOSER_NODE_VOICE_DOCK_MUTE,
		.parent_id  = CSG_COMPOSER_NODE_VOICE_DOCK,
		.tag        = "button",
		.dom_id     = "voice-dock-mute",
		.classes    = "hidden",
		.text       = "",
		.x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f,
		.event_id   = 0u,
		.event_mask = 0u
	},
	{
		.id         = CSG_COMPOSER_NODE_VOICE_SPEED,
		.parent_id  = CSG_COMPOSER_NODE_VOICE_DOCK,
		.tag        = "button",
		.dom_id     = "voice-speed-button",
		.classes    = "hidden",
		.text       = "",
		.x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f,
		.event_id   = 0u,
		.event_mask = 0u
	},
	{
		.id         = CSG_COMPOSER_NODE_SEND_BTN_TID,
		.parent_id  = CSG_COMPOSER_NODE_SEND_WRAP,
		.tag        = "button",
		.dom_id     = "send-button",
		.classes    = "agy-send-button flex items-center justify-center w-7 h-7 p-1.5 rounded-full",
		.text       = "",
		.x = 1389.0f, .y = 915.0f, .w = 28.0f, .h = 28.0f,
		.event_id   = CSG_COMPOSER_EV_SEND_SUBMIT,
		.event_mask = EV_BIT(CSG_EV_CLICK) | EV_BIT(CSG_EV_SUBMIT)
	}
};

/* Resolved CSS custom properties from parity/css/custom_properties.json & live_dom.json */
static const csg_uikit_token_t k_composer_tokens[] = {
	{ "--border",                 "rgb(255 255 255 / 0.06)" },
	{ "--card",                   "#131317" },
	{ "--card-border",            "rgb(255 255 255 / 0.08)" },
	{ "--foreground",             "#FFFFFF" },
	{ "--secondary",              "rgb(255 255 255 / 0.075)" },
	{ "--secondary-foreground",   "#BCBDC6" },
	{ "--muted",                  "rgb(255 255 255 / 0.042)" },
	{ "--muted-foreground",       "#87888F" },
	{ "--glass",                  "#131317" },
	{ "--glass-border",           "rgb(255 255 255 / 0.085)" },
	{ "--glass-highlight",        "rgb(255 255 255 / 0.085)" },
	{ "--cta-foreground",         "#ffffff" },
	{ "--focus-ring-color",       "rgb(0 0 0 / 0.10)" },
	{ "--snow-ridge-top",         "-8px" },
	{ "--snow-dismiss-top",       "-97px" },
	{ "--accent",                 "#e23a3a" }
};

/* Event bindings coordinated with @ui-menus */
static const csg_uikit_event_binding_t k_composer_events[] = {
	{ CSG_COMPOSER_EV_WORKSPACE_TOGGLE,   "click",   "composer.workspace.toggle" },
	{ CSG_COMPOSER_EV_ENVIRONMENT_TOGGLE, "click",   "composer.environment.toggle" },
	{ CSG_COMPOSER_EV_INPUT_CHANGE,       "input",   "composer.input.change" },
	{ CSG_COMPOSER_EV_INPUT_KEYDOWN,      "keydown", "composer.input.keydown" },
	{ CSG_COMPOSER_EV_CONTEXT_TOGGLE,     "click",   "composer.context.toggle" },
	{ CSG_COMPOSER_EV_MODEL_TOGGLE,       "click",   "composer.model.toggle" },
	{ CSG_COMPOSER_EV_MODE_TOGGLE,        "click",   "composer.mode.toggle" },
	{ CSG_COMPOSER_EV_SEND_SUBMIT,        "click",   "composer.send.submit" },
	{ CSG_COMPOSER_EV_SNOW_DISMISS,       "click",   "composer.snow.dismiss" },
	{ CSG_COMPOSER_EV_HAT_TOGGLE,         "click",   "composer.hat.toggle" },
	{ CSG_COMPOSER_EV_ATTACHMENT_REMOVE,  "click",   "composer.attachment.remove" },
	{ CSG_COMPOSER_EV_ATTACHMENT_PICK,    "input",   "composer.attachment.pick" },
	{ CSG_COMPOSER_EV_FOLDER_PICK,        "input",   "composer.attachment.folder_pick" },
	{ CSG_COMPOSER_EV_MIC_TOGGLE,         "click",   "composer.mic.toggle" }
};

/* Composer menu mounts (rects from parity/dom/menus/05_model_picker.json and diffs/09..11) */
static const csg_uikit_composer_menu_ref_t k_composer_menus[] = {
	{
		.menu_id              = "workspace_picker",
		.trigger_dom_id       = "csg-composer-workspace-btn",
		.trigger_node_id      = CSG_COMPOSER_NODE_WORKSPACE_BTN,
		.trigger_event_id     = CSG_COMPOSER_EV_WORKSPACE_TOGGLE,
		.trigger_rect         = { 660.0f, 838.0f, 143.7f, 28.0f },
		.panel_rect           = { 662.0f, 456.0f, 248.0f, 378.0f },
		.captured_added_nodes = 30u,
		.is_design            = false,
		.source_artifact      = "parity/dom/menus/diffs/11_workspace_picker.json"
	},
	{
		.menu_id              = "checkout_picker",
		.trigger_dom_id       = "csg-composer-env-btn",
		.trigger_node_id      = CSG_COMPOSER_NODE_ENV_BTN,
		.trigger_event_id     = CSG_COMPOSER_EV_ENVIRONMENT_TOGGLE,
		.trigger_rect         = { 805.7f, 838.0f, 138.5f, 28.0f },
		.panel_rect           = { 805.7f, 706.0f, 220.0f, 124.0f },
		.captured_added_nodes = 0u,
		.is_design            = false,
		.source_artifact      = "parity/dom/live_rip/composer.html"
	},
	{
		.menu_id              = "composer_plus_menu",
		.trigger_dom_id       = "csg-composer-plus-btn",
		.trigger_node_id      = CSG_COMPOSER_NODE_PLUS_BTN,
		.trigger_event_id     = CSG_COMPOSER_EV_CONTEXT_TOGGLE,
		.trigger_rect         = { 662.0f, 916.0f, 28.0f, 28.0f },
		.panel_rect           = { 662.0f, 717.0f, 160.0f, 195.0f },
		.captured_added_nodes = 12u,
		.is_design            = false,
		.source_artifact      = "parity/dom/menus/diffs/09_composer_plus_menu.json"
	},
	{
		.menu_id              = "model_picker",
		.trigger_dom_id       = "csg-composer-model-btn",
		.trigger_node_id      = CSG_COMPOSER_NODE_MODEL_BTN,
		.trigger_event_id     = CSG_COMPOSER_EV_MODEL_TOGGLE,
		.trigger_rect         = { 690.0f, 916.0f, 227.7f, 28.0f },
		.panel_rect           = { 690.0f, 716.0f, 354.0f, 196.0f },
		.captured_added_nodes = 7u,
		.is_design            = false,
		.source_artifact      = "parity/dom/menus/05_model_picker.json"
	},
	{
		.menu_id              = "execution_mode_menu",
		.trigger_dom_id       = "csg-composer-mode-btn",
		.trigger_node_id      = CSG_COMPOSER_NODE_MODE_BTN,
		.trigger_event_id     = CSG_COMPOSER_EV_MODE_TOGGLE,
		.trigger_rect         = { 1307.3f, 916.0f, 78.7f, 28.0f },
		.panel_rect           = { 980.0f, 737.0f, 406.0f, 173.0f },
		.captured_added_nodes = 11u,
		.is_design            = false,
		.source_artifact      = "parity/dom/menus/diffs/10_execution_mode_menu.json"
	}
};

static const csg_uikit_composer_desc_t k_composer_desc = {
	.surface = {
		.name        = "composer",
		.nodes       = k_composer_nodes,
		.node_count  = sizeof(k_composer_nodes) / sizeof(k_composer_nodes[0]),
		.tokens      = k_composer_tokens,
		.token_count = sizeof(k_composer_tokens) / sizeof(k_composer_tokens[0]),
		.events      = k_composer_events,
		.event_count = sizeof(k_composer_events) / sizeof(k_composer_events[0])
	},
	.layout = {
		.viewport_w       = 1829.0f,
		.viewport_h       = 983.0f,
		.dock             = { 257.0f,  833.0f, 1564.0f, 142.0f },
		.surface_composer = { 655.0f,  833.0f,  768.0f, 118.0f },
		.snow_overlay     = { 655.0f,  833.0f,  768.0f, 118.0f },
		.snow_canvas      = { 639.0f,  732.0f,  800.0f, 124.0f },
		.snow_drift_zone  = { 671.0f,  825.0f,  736.0f,   8.0f },
		.snow_dismiss_btn = { 1415.0f, 736.0f,   20.0f,  20.0f },
		.header_bar       = { 656.0f,  834.0f,  766.0f,  36.0f },
		.workspace_btn    = { 660.0f,  838.0f,  143.7f,  28.0f },
		.env_btn          = { 805.7f,  838.0f,  138.5f,  28.0f },
		.surface_card     = { 656.0f,  870.0f,  766.0f,  80.0f },
		.frost_canvas     = { 656.0f,  870.0f,  766.0f,  80.0f },
		.message_input    = { 660.0f,  874.0f,  758.0f,  40.0f },
		.placeholder      = { 668.0f,  882.0f,  742.0f,  24.0f },
		.footer           = { 660.0f,  914.0f,  758.0f,  32.0f },
		.add_context_btn  = { 662.0f,  916.0f,   28.0f,  28.0f },
		.model_picker_btn = { 690.0f,  916.0f,  227.7f,  28.0f },
		.mode_picker_btn  = { 1307.3f, 916.0f,   78.7f,  28.0f },
		.send_btn         = { 1388.0f, 916.0f,   28.0f,  28.0f },
		.outer_radius_px  = 21.0f,
		.inner_radius_px  = 20.0f,
		.bottom_margin_px = 32.0f
	},
	.snow = {
		.snow_theme           = CSG_THEME_SNOW,
		.snow_default_on      = 1u,
		.seasonal_hat_default = 0u,
		.composer_rect        = { 655.0f, 833.0f, 768.0f, 118.0f },
		.canvas_rect          = { 639.0f, 732.0f, 800.0f, 124.0f },
		.drift_hit_rect       = { 671.0f, 825.0f, 736.0f,   8.0f },
		.dismiss_btn_rect     = { 1415.0f, 736.0f, 20.0f,  20.0f },
		.fall_zone_h          = 101.0f,
		.max_flakes           = CSG_SNOW_MAX_FLAKES,
		.drift_bins           = CSG_SNOW_DRIFT_BINS,
		.init_fn              = csg_snow_init,
		.resize_fn            = csg_snow_resize,
		.step_fn              = csg_snow_step,
		.set_idle_fn          = csg_snow_set_idle,
		.set_enabled_fn       = csg_snow_set_enabled,
		.pack_vertices_fn     = csg_snow_pack_vertices
	},
	.menus      = k_composer_menus,
	.menu_count = sizeof(k_composer_menus) / sizeof(k_composer_menus[0])
};

/* Verbatim Local Permissions presets (10_execution_mode_menu.json) */
static const csg_uikit_composer_perm_option_t k_composer_perm_options[] = {
	{
		.id            = "Request Review",
		.testid        = "permissions-preset-option-default",
		.label         = "Request Review",
		.description   = "Run commands in sandbox; ask before sensitive operations.",
		.badge         = NULL,
		.is_default    = false,
		.has_info_icon = false,
		.icon_id       = "lock_w300"
	},
	{
		.id            = "Auto",
		.testid        = "permissions-preset-option-auto",
		.label         = "Auto",
		.description   = "Automatically decide if commands run.",
		.badge         = NULL,
		.is_default    = false,
		.has_info_icon = false,
		.icon_id       = "shield_w300"
	},
	{
		.id            = "Turbo",
		.testid        = "permissions-preset-option-turbo",
		.label         = "Turbo",
		.description   = "Run all commands without restrictions.",
		.badge         = "From settings",
		.is_default    = true,
		.has_info_icon = true,
		.icon_id       = "shield_turbo_w300"
	}
};

/* Verbatim Add Context (+) menu items (09_composer_plus_menu.json) */
static const csg_uikit_composer_plus_item_t k_composer_plus_items[] = {
	{ .id = "files",    .label = "Files",    .badge = NULL,     .icon_id = "attach_file_w300" },
	{ .id = "folder",   .label = "Folder",   .badge = NULL,     .icon_id = "folder_w300" },
	{ .id = "mentions", .label = "Mentions", .badge = NULL,     .icon_id = "alternate_email_w300" },
	{ .id = "actions",  .label = "Actions",  .badge = NULL,     .icon_id = "slash_box_96" },
	{ .id = "browser",  .label = "Browser",  .badge = NULL,     .icon_id = "browser_ring_w300" },
	{ .id = "drive",    .label = "Drive",    .badge = "Log in", .icon_id = "drive_triangle_w300" }
};

const csg_uikit_surface_t *csg_uikit_composer_surface(void) {
	return &k_composer_desc.surface;
}

const csg_uikit_composer_desc_t *csg_uikit_composer_descriptor(void) {
	return &k_composer_desc;
}

size_t csg_uikit_composer_perm_option_count(void) {
	return sizeof(k_composer_perm_options) / sizeof(k_composer_perm_options[0]);
}

const csg_uikit_composer_perm_option_t *csg_uikit_composer_perm_options(void) {
	return k_composer_perm_options;
}

const char *csg_uikit_composer_perm_header(void) {
	return "Local Permissions";
}

size_t csg_uikit_composer_plus_item_count(void) {
	return sizeof(k_composer_plus_items) / sizeof(k_composer_plus_items[0]);
}

const csg_uikit_composer_plus_item_t *csg_uikit_composer_plus_items(void) {
	return k_composer_plus_items;
}

const char *csg_uikit_composer_plus_header(void) {
	return "Add Context";
}

bool csg_uikit_composer_show_scope_header(csg_composer_view_kind_t view, bool has_active_conversation) {
	return (view == CSG_COMPOSER_VIEW_NEW_CONVERSATION) && !has_active_conversation;
}

size_t csg_uikit_composer_parity_anchor_count(void) {
	return CSG_COMPOSER_PARITY_ANCHOR_COUNT;
}

const char *csg_uikit_composer_parity_anchor_testid(size_t index) {
	if (index >= CSG_COMPOSER_PARITY_ANCHOR_COUNT) {
		return NULL;
	}
	return k_composer_parity_anchors[index].testid;
}

const char *csg_uikit_composer_parity_anchor_row_id(size_t index) {
	if (index >= CSG_COMPOSER_PARITY_ANCHOR_COUNT) {
		return NULL;
	}
	return k_composer_parity_anchors[index].row_id;
}

void csg_uikit_composer_snow_bind(csg_snow_state_t *snow, csg_theme_id_t theme, uint32_t seed) {
	if (!snow) {
		return;
	}
	const csg_uikit_composer_snow_hook_t *hook = &k_composer_desc.snow;
	hook->init_fn(snow, hook->composer_rect, hook->fall_zone_h, seed);
	/* Seasonal hat is an optional toggle, always off by default, never hardcoded on */
	snow->seasonal_hat = (hook->seasonal_hat_default != 0u);
	csg_uikit_composer_snow_set_theme(snow, theme);
}

void csg_uikit_composer_snow_set_theme(csg_snow_state_t *snow, csg_theme_id_t theme) {
	if (!snow) {
		return;
	}
	const csg_theme_tokens_t *tok = csg_theme_get(theme);
	k_composer_desc.snow.set_enabled_fn(snow, tok && tok->snow_default_on != 0u);
}

void csg_uikit_composer_snow_set_hat(csg_snow_state_t *snow, bool enabled) {
	if (!snow) {
		return;
	}
	snow->seasonal_hat = enabled;
}

uint32_t csg_uikit_composer_snow_pack(const csg_snow_state_t *snow, float *out_xyra, uint32_t max_flakes) {
	if (!snow || !out_xyra) {
		return 0u;
	}
	return k_composer_desc.snow.pack_vertices_fn(snow, out_xyra, max_flakes);
}
