#include "uikit/ports/sidebar-port/csg_sidebar_port.h"
#include "web/csg_vdom.h"

#include <string.h>

#define CSG_SBP_EV_MASK_CLICK (1u << CSG_EV_CLICK)
#define CSG_SBP_EV_MASK_KEY   ((1u << CSG_EV_CLICK) | (1u << CSG_EV_KEYDOWN))

#include "uikit/ports/sidebar-port/csg_sidebar_port_glyphs.inc"

/*
 * Static-const 60-node descriptor table matching parity/dom/live_dom.json and
 * parity/dom/geometry.json at 1829x983 viewport with 0.0px delta.
 */
static const csg_uikit_node_t csg_sidebar_port_nodes[] = {
	/* 1: sidebar-split (main.js@12075292, live_dom [0.0.2.0]) */
	{ CSG_SBP_NODE_SPLIT, 0u, "div", "sidebar-split",
	  "relative flex w-full h-full outline-none", "",
	  0.0f, 0.0f, 1829.0f, 983.0f, 0u, 0u },

	/* 2: sidebar pane wrapper (live_dom pane) */
	{ CSG_SBP_NODE_PANE, CSG_SBP_NODE_SPLIT, "div", "sidebar-pane",
	  "flex", "",
	  0.0f, 0.0f, 256.0f, 983.0f, 0u, 0u },

	/* 3: sidebar pane inner (live_dom pane.0) */
	{ CSG_SBP_NODE_PANE_INNER, CSG_SBP_NODE_PANE, "div", "sidebar-pane-inner",
	  "h-full w-full", "",
	  0.0f, 0.0f, 256.0f, 983.0f, 0u, 0u },

	/* 4: contents variable scope (live_dom pane.0.0) */
	{ CSG_SBP_NODE_CONTENTS_VARS, CSG_SBP_NODE_PANE_INNER, "div", "sidebar-contents-vars",
	  "contents", "",
	  0.0f, 0.0f, 0.0f, 0.0f, 0u, 0u },

	/* 5: navigation root (main.js@11715300, live_dom pane.0.0.0) */
	{ CSG_SBP_NODE_NAV_ROOT, CSG_SBP_NODE_CONTENTS_VARS, "div", "sidebar-nav-root",
	  "h-full w-full flex flex-col pb-2 bg-sidebar", "",
	  0.0f, 0.0f, 256.0f, 983.0f, 0u, 0u },

	/* 6: top spacer (main.js@11715380, live_dom pane.0.0.0.0) */
	{ CSG_SBP_NODE_TOP_SPACER, CSG_SBP_NODE_NAV_ROOT, "div", "sidebar-top-spacer",
	  "shrink-0 flex items-center pr-2", "",
	  0.0f, 0.0f, 256.0f, 40.0f, 0u, 0u },

	/* 7: top spacer inner placeholder (live_dom pane.0.0.0.0.0) */
	{ CSG_SBP_NODE_TOP_SPACER_INNER, CSG_SBP_NODE_TOP_SPACER, "div", "sidebar-top-spacer-inner",
	  "", "",
	  0.0f, 20.0f, 0.0f, 0.0f, 0u, 0u },

	/* 8: navigation items wrapper (live_dom pane.0.0.0.1) */
	{ CSG_SBP_NODE_NAV_WRAP, CSG_SBP_NODE_NAV_ROOT, "div", "sidebar-nav-wrap",
	  "px-2", "",
	  0.0f, 40.0f, 256.0f, 104.0f, 0u, 0u },

	/* 9: sidebar-navigation-items (main.js@11718468, live_dom pane.0.0.0.1.0) */
	{ CSG_SBP_NODE_NAV_ITEMS, CSG_SBP_NODE_NAV_WRAP, "div", "sidebar-navigation-items",
	  "flex flex-col gap-1", "",
	  8.0f, 40.0f, 240.0f, 104.0f, 0u, 0u },

	/* 10: new-conversation-button (main.js@11718659, live_dom pane.0.0.0.1.0.0) */
	{ CSG_SBP_NODE_NEW_CONV_BTN, CSG_SBP_NODE_NAV_ITEMS, "a", "new-conversation-button",
	  "agy-button agy-button-custom inline-flex items-center font-normal rounded-lg py-1.5 flex-grow w-full justify-start min-w-0 gap-2 px-2.5 overflow-hidden agy-sidebar-raised bg-background text-foreground shadow-sm ring-1 ring-inset ring-border hover:bg-card",
	  "",
	  8.0f, 40.0f, 240.0f, 32.0f, CSG_SBP_EV_NEW_CONVERSATION, CSG_SBP_EV_MASK_KEY },

	/* 11: new-conversation icon (add, 16x16) */
	{ CSG_SBP_NODE_NEW_CONV_ICON, CSG_SBP_NODE_NEW_CONV_BTN, "svg", "new-conversation-icon",
	  "flex shrink-0", "",
	  18.0f, 48.0f, 16.0f, 16.0f, 0u, 0u },

	/* 12: new-conversation label */
	{ CSG_SBP_NODE_NEW_CONV_LABEL, CSG_SBP_NODE_NEW_CONV_BTN, "span", "new-conversation-label",
	  "truncate", "New Conversation",
	  42.0f, 46.0f, 116.0f, 20.0f, 0u, 0u },

	/* 13: new-conversation-shortcut (main.js@11718606) */
	{ CSG_SBP_NODE_NEW_CONV_SHORTCUT, CSG_SBP_NODE_NEW_CONV_BTN, "kbd", "new-conversation-shortcut",
	  "agy-sidebar-shortcut-hint agy-shortcut-keycap font-sans ml-auto -mr-0.5 shrink-0 hidden group-hover/sidebar-button:inline-flex",
	  "Ctrl+Shift+O",
	  0.0f, 0.0f, 0.0f, 0.0f, 0u, 0u },

	/* 14: automations-button (main.js@11719529, controls[0]) */
	{ CSG_SBP_NODE_AUTOMATIONS_BTN, CSG_SBP_NODE_NAV_ITEMS, "button", "automations-button",
	  "agy-button agy-button-custom inline-flex items-center font-normal rounded-lg py-1.5 flex-grow w-full justify-start min-w-0 gap-2 px-2.5 overflow-hidden bg-transparent text-foreground hover:bg-sidebar-muted",
	  "",
	  8.0f, 76.0f, 240.0f, 32.0f, CSG_SBP_EV_AUTOMATIONS_OPEN, CSG_SBP_EV_MASK_CLICK },

	/* 15: automations icon (schedule, 16x16) */
	{ CSG_SBP_NODE_AUTOMATIONS_ICON, CSG_SBP_NODE_AUTOMATIONS_BTN, "svg", "automations-icon",
	  "flex shrink-0", "",
	  18.0f, 84.0f, 16.0f, 16.0f, 0u, 0u },

	/* 16: automations label */
	{ CSG_SBP_NODE_AUTOMATIONS_LABEL, CSG_SBP_NODE_AUTOMATIONS_BTN, "span", "automations-label",
	  "truncate", "Automations",
	  42.0f, 82.0f, 81.59f, 20.0f, 0u, 0u },

	/* 17: plugins group wrapper */
	{ CSG_SBP_NODE_PLUGINS_GROUP, CSG_SBP_NODE_NAV_ITEMS, "div", "plugins-group",
	  "group relative flex w-full items-center", "",
	  8.0f, 112.0f, 240.0f, 32.0f, 0u, 0u },

	/* 18: plugins-button (main.js@11719986, href=/customizations) */
	{ CSG_SBP_NODE_PLUGINS_BTN, CSG_SBP_NODE_PLUGINS_GROUP, "a", "plugins-button",
	  "agy-button agy-button-custom inline-flex items-center font-normal rounded-lg py-1.5 flex-grow w-full justify-start min-w-0 gap-2 px-2.5 overflow-hidden bg-transparent text-foreground hover:bg-sidebar-muted",
	  "",
	  8.0f, 112.0f, 240.0f, 32.0f, CSG_SBP_EV_PLUGINS_OPEN, CSG_SBP_EV_MASK_CLICK },

	/* 19: plugins icon (dashboard_customize, 16x16) */
	{ CSG_SBP_NODE_PLUGINS_ICON, CSG_SBP_NODE_PLUGINS_BTN, "svg", "plugins-icon",
	  "flex shrink-0", "",
	  18.0f, 120.0f, 16.0f, 16.0f, 0u, 0u },

	/* 20: plugins label */
	{ CSG_SBP_NODE_PLUGINS_LABEL, CSG_SBP_NODE_PLUGINS_BTN, "span", "plugins-label",
	  "truncate", "Plugins",
	  42.0f, 118.0f, 45.39f, 20.0f, 0u, 0u },

	/* 21: top hairline divider (live_dom pane.0.0.0.2) */
	{ CSG_SBP_NODE_TOP_DIVIDER, CSG_SBP_NODE_NAV_ROOT, "div", "sidebar-top-divider",
	  "mt-3 h-px shrink-0", "",
	  0.0f, 156.0f, 256.0f, 1.0f, 0u, 0u },

	/* 22: scroll outer container (live_dom pane.0.0.0.3) */
	{ CSG_SBP_NODE_SCROLL_OUTER, CSG_SBP_NODE_NAV_ROOT, "div", "sidebar-scroll-outer",
	  "relative flex-1 min-h-0 overflow-y-auto outline-none flex flex-col py-3", "",
	  0.0f, 157.0f, 256.0f, 777.0f, 0u, 0u },

	/* 23: scroll relative wrapper (live_dom pane.0.0.0.3.0) */
	{ CSG_SBP_NODE_SCROLL_REL, CSG_SBP_NODE_SCROLL_OUTER, "div", "sidebar-scroll-rel",
	  "w-full relative flex-1 min-h-0 h-full", "",
	  0.0f, 169.0f, 256.0f, 753.0f, 0u, 0u },

	/* 24: scroll inner wrapper (live_dom pane.0.0.0.3.0.0) */
	{ CSG_SBP_NODE_SCROLL_INNER, CSG_SBP_NODE_SCROLL_REL, "div", "sidebar-scroll-inner",
	  "relative h-full w-full", "",
	  0.0f, 169.0f, 256.0f, 753.0f, 0u, 0u },

	/* 25: conversation-list-sidebar (main.js@10317178) */
	{ CSG_SBP_NODE_CONV_LIST, CSG_SBP_NODE_SCROLL_INNER, "div", "conversation-list-sidebar",
	  "relative w-full h-full overflow-y-auto overscroll-none px-2", "",
	  0.0f, 169.0f, 256.0f, 753.0f, 0u, 0u },

	/* 26: virtualized list canvas (live_dom pane.0.0.0.3.0.0.0.0) */
	{ CSG_SBP_NODE_CONV_CANVAS, CSG_SBP_NODE_CONV_LIST, "div", "conversation-list-canvas",
	  "w-full relative", "",
	  8.0f, 169.0f, 240.0f, 3498.0f, 0u, 0u },

	/* 27: pinned sticky header wrapper */
	{ CSG_SBP_NODE_PINNED_STICKY, CSG_SBP_NODE_CONV_CANVAS, "div", "pinned-sticky-wrap",
	  "bg-sidebar", "",
	  8.0f, 169.0f, 240.0f, 24.0f, 0u, 0u },

	/* 28: pinned-section-header (main.js@11568329) */
	{ CSG_SBP_NODE_PINNED_HEADER, CSG_SBP_NODE_PINNED_STICKY, "div", "pinned-section-header",
	  "group/section-header flex items-center justify-between select-none pl-2 py-1 pr-1 bg-sidebar", "",
	  8.0f, 169.0f, 240.0f, 24.0f, 0u, 0u },

	/* 29: Pinned collapse toggle button (controls[1]) */
	{ CSG_SBP_NODE_PINNED_TOGGLE_BTN, CSG_SBP_NODE_PINNED_HEADER, "button", "pinned-toggle-btn",
	  "flex min-w-0 items-center border-none bg-transparent p-0 text-left cursor-pointer font-inherit text-inherit rounded gap-1.5",
	  "",
	  16.0f, 173.0f, 57.89f, 16.0f, CSG_SBP_EV_PINNED_TOGGLE, CSG_SBP_EV_MASK_CLICK },

	/* 30: Pinned label */
	{ CSG_SBP_NODE_PINNED_LABEL, CSG_SBP_NODE_PINNED_TOGGLE_BTN, "span", "pinned-label",
	  "truncate", "Pinned",
	  16.0f, 173.0f, 39.89f, 16.0f, 0u, 0u },

	/* 31: Pinned chevron svg (12x12) */
	{ CSG_SBP_NODE_PINNED_CHEVRON, CSG_SBP_NODE_PINNED_TOGGLE_BTN, "svg", "pinned-chevron",
	  "shrink-0 transition-[opacity,transform] duration-150", "",
	  61.89f, 175.0f, 12.0f, 12.0f, 0u, 0u },

	/* 32: Pinned Actions button (controls[2]) */
	{ CSG_SBP_NODE_PINNED_ACTIONS_BTN, CSG_SBP_NODE_PINNED_HEADER, "button", "pinned-actions-button",
	  "agy-button agy-button-icon-sm h-5 w-5 shrink-0 flex items-center justify-center rounded-md hover:bg-sidebar-secondary",
	  "",
	  200.0f, 171.0f, 20.0f, 20.0f, CSG_SBP_EV_PINNED_ACTIONS, CSG_SBP_EV_MASK_CLICK },

	/* 33: customize-sidebar-button (main.js@11583969, controls[3]) */
	{ CSG_SBP_NODE_CUSTOMIZE_SIDEBAR_BTN, CSG_SBP_NODE_PINNED_HEADER, "button", "customize-sidebar-button",
	  "agy-button agy-button-icon-sm h-5 w-5 shrink-0 flex items-center justify-center rounded-md hover:bg-sidebar-secondary",
	  "",
	  224.0f, 171.0f, 20.0f, 20.0f, CSG_SBP_EV_CUSTOMIZE_SIDEBAR, CSG_SBP_EV_MASK_CLICK },

	/* 34: conversation-row-sidebar template (live_dom conv_list[1] powerMouse) */
	{ CSG_SBP_NODE_CONV_ROW, CSG_SBP_NODE_CONV_CANVAS, "div", "conversation-row-sidebar",
	  "relative w-full select-none cursor-pointer flex flex-row justify-between rounded-[7px] agy-sidebar-row group px-2 py-1.5 items-center hover:bg-sidebar-muted",
	  "",
	  8.0f, 193.0f, 240.0f, 32.0f, 0u, 0u },

	/* 35: conversation row link */
	{ CSG_SBP_NODE_CONV_ROW_LINK, CSG_SBP_NODE_CONV_ROW, "a", "conversation-row-link",
	  "agy-button agy-button-custom absolute inset-0 no-underline rounded-lg", "",
	  8.0f, 194.0f, 240.0f, 31.0f, CSG_SBP_EV_CONVERSATION_OPEN, CSG_SBP_EV_MASK_CLICK },

	/* 36: conversation row title */
	{ CSG_SBP_NODE_CONV_ROW_TITLE, CSG_SBP_NODE_CONV_ROW, "span", "conversation-row-title",
	  "truncate inline-block text-left w-full", "powerMouse",
	  16.0f, 199.0f, 200.0f, 20.0f, 0u, 0u },

	/* 37: conversation row hover actions overlay */
	{ CSG_SBP_NODE_CONV_ROW_ACTIONS, CSG_SBP_NODE_CONV_ROW, "div", "conversation-row-actions",
	  "agy-row-actions flex items-center justify-end gap-0.5 z-10 absolute top-0 bottom-0 -right-1 pl-6",
	  "",
	  170.0f, 199.0f, 74.0f, 20.0f, 0u, 0u },

	/* 38: conversation-archive-button (main.js@10285057, controls[4]) */
	{ CSG_SBP_NODE_CONV_ARCHIVE_BTN, CSG_SBP_NODE_CONV_ROW_ACTIONS, "button", "conversation-archive-button",
	  "agy-button agy-button-icon h-6 w-6 shrink-0 flex items-center justify-center rounded-md",
	  "",
	  194.0f, 197.0f, 24.0f, 24.0f, CSG_SBP_EV_CONVERSATION_ARCHIVE, CSG_SBP_EV_MASK_CLICK },

	/* 39: conversation-kebab (main.js@10259725, controls[5]) */
	{ CSG_SBP_NODE_CONV_KEBAB_BTN, CSG_SBP_NODE_CONV_ROW_ACTIONS, "button", "conversation-kebab",
	  "agy-button agy-button-icon h-6 w-6 shrink-0 flex items-center justify-center rounded-md",
	  "",
	  220.0f, 197.0f, 24.0f, 24.0f, CSG_SBP_EV_CONVERSATION_KEBAB, CSG_SBP_EV_MASK_CLICK },

	/* 40: conversation row relative age */
	{ CSG_SBP_NODE_CONV_ROW_AGE, CSG_SBP_NODE_CONV_ROW, "span", "conversation-row-age",
	  "text-sm text-foreground opacity-60 min-w-4 shrink-0 text-right tabular-nums", "1h",
	  224.0f, 201.0f, 16.0f, 16.0f, 0u, 0u },

	/* 41: status-loading-spinner (main.js@8599962, live_dom conv_list[2] kruger) */
	{ CSG_SBP_NODE_STATUS_SPINNER, CSG_SBP_NODE_CONV_ROW, "span", "status-loading-spinner",
	  "grid place-content-center shrink-0 opacity-70", "",
	  224.0f, 234.0f, 16.0f, 16.0f, 0u, 0u },

	/* 42: status-unread-dot (main.js@8602041, live_dom conv_list[3] holyWisp) */
	{ CSG_SBP_NODE_STATUS_UNREAD_DOT, CSG_SBP_NODE_CONV_ROW, "div", "status-unread-dot",
	  "relative flex items-center justify-center", "",
	  224.0f, 267.0f, 16.0f, 16.0f, 0u, 0u },

	/* 43: section gap between Pinned and Unread (live_dom conv_list[14]) */
	{ CSG_SBP_NODE_SECTION_GAP, CSG_SBP_NODE_CONV_CANVAS, "div", "section-gap",
	  "", "",
	  8.0f, 622.0f, 240.0f, 14.0f, 0u, 0u },

	/* 44: Unread section header (live_dom conv_list[15]) */
	{ CSG_SBP_NODE_UNREAD_HEADER, CSG_SBP_NODE_CONV_CANVAS, "div", "unread-section-header",
	  "group/section-header flex items-center justify-between select-none pl-2 py-1 pr-1 bg-sidebar", "",
	  8.0f, 636.0f, 240.0f, 24.0f, 0u, 0u },

	/* 45: Unread collapse toggle button (controls[30]) */
	{ CSG_SBP_NODE_UNREAD_TOGGLE_BTN, CSG_SBP_NODE_UNREAD_HEADER, "button", "unread-toggle-btn",
	  "flex min-w-0 items-center border-none bg-transparent p-0 text-left cursor-pointer font-inherit text-inherit rounded gap-1.5",
	  "",
	  16.0f, 640.0f, 60.0f, 16.0f, CSG_SBP_EV_UNREAD_TOGGLE, CSG_SBP_EV_MASK_CLICK },

	/* 46: Unread label */
	{ CSG_SBP_NODE_UNREAD_LABEL, CSG_SBP_NODE_UNREAD_TOGGLE_BTN, "span", "unread-label",
	  "truncate", "Unread",
	  16.0f, 640.0f, 42.0f, 16.0f, 0u, 0u },

	/* 47: Unread chevron svg (12x12) */
	{ CSG_SBP_NODE_UNREAD_CHEVRON, CSG_SBP_NODE_UNREAD_TOGGLE_BTN, "svg", "unread-chevron",
	  "shrink-0 transition-[opacity,transform] duration-150", "",
	  64.0f, 642.0f, 12.0f, 12.0f, 0u, 0u },

	/* 48: sidebar-add-project-button (main.js@11560737, controls[31]) */
	{ CSG_SBP_NODE_ADD_PROJECT_BTN, CSG_SBP_NODE_UNREAD_HEADER, "button", "sidebar-add-project-button",
	  "agy-button agy-button-icon-sm h-5 w-5 shrink-0 flex items-center justify-center rounded-md hover:bg-sidebar-secondary",
	  "",
	  224.0f, 638.0f, 20.0f, 20.0f, CSG_SBP_EV_CREATE_PROJECT, CSG_SBP_EV_MASK_CLICK },

	/* 49: bottom hairline divider (live_dom pane.0.0.0.4) */
	{ CSG_SBP_NODE_BOTTOM_DIVIDER, CSG_SBP_NODE_NAV_ROOT, "div", "sidebar-bottom-divider",
	  "mx-2 h-px shrink-0", "",
	  8.0f, 934.0f, 240.0f, 1.0f, 0u, 0u },

	/* 50: settings footer wrapper (main.js@11722682, live_dom pane.0.0.0.5) */
	{ CSG_SBP_NODE_FOOTER_WRAP, CSG_SBP_NODE_NAV_ROOT, "div", "sidebar-footer-wrap",
	  "flex flex-col gap-px pt-2 px-2", "",
	  0.0f, 935.0f, 256.0f, 40.0f, 0u, 0u },

	/* 51: settings-button (controls[68]) */
	{ CSG_SBP_NODE_SETTINGS_BTN, CSG_SBP_NODE_FOOTER_WRAP, "button", "settings-button",
	  "agy-button agy-button-custom inline-flex items-center font-normal rounded-lg py-1.5 flex-grow w-full justify-start min-w-0 gap-2 px-2.5 overflow-hidden bg-transparent text-foreground hover:bg-sidebar-muted",
	  "",
	  8.0f, 943.0f, 240.0f, 32.0f, CSG_SBP_EV_SETTINGS_OPEN, CSG_SBP_EV_MASK_CLICK },

	/* 52: settings icon (16x16) */
	{ CSG_SBP_NODE_SETTINGS_ICON, CSG_SBP_NODE_SETTINGS_BTN, "svg", "settings-icon",
	  "flex shrink-0", "",
	  18.0f, 951.0f, 16.0f, 16.0f, 0u, 0u },

	/* 53: settings label */
	{ CSG_SBP_NODE_SETTINGS_LABEL, CSG_SBP_NODE_SETTINGS_BTN, "span", "settings-label",
	  "truncate", "Settings",
	  42.0f, 949.0f, 51.69f, 20.0f, 0u, 0u },

	/* 54: resize sash container (live_dom sash) */
	{ CSG_SBP_NODE_SASH_WRAP, CSG_SBP_NODE_SPLIT, "div", "sidebar-sash-wrap",
	  "flex-shrink-0 relative z-30 bg-transparent w-[1px] h-full", "",
	  256.0f, 0.0f, 1.0f, 983.0f, 0u, 0u },

	/* 55: sidebar-sash handle (main.js@12075270, live_dom sash.0.0) */
	{ CSG_SBP_NODE_SASH, CSG_SBP_NODE_SASH_WRAP, "div", "sidebar-sash",
	  "absolute z-10 bg-transparent flex items-center justify-center cursor-col-resize", "",
	  252.5f, 0.0f, 8.0f, 983.0f, CSG_SBP_EV_SASH_RESIZE, CSG_SBP_EV_MASK_CLICK },

	/* 56: top-left floating header overlay (live_dom topleft) */
	{ CSG_SBP_NODE_TOPLEFT_OVERLAY, CSG_SBP_NODE_SPLIT, "div", "sidebar-topleft-overlay",
	  "absolute left-0 top-0 flex items-center shrink-0 z-50", "",
	  0.0f, 0.0f, 159.59f, 40.0f, 0u, 0u },

	/* 57: sidebar-header-wordmark (main.js@12077106, live_dom topleft.0.0.0) */
	{ CSG_SBP_NODE_WORDMARK, CSG_SBP_NODE_TOPLEFT_OVERLAY, "span", "sidebar-header-wordmark",
	  "font-semibold truncate text-[calc(0.9375rem*var(--app-font-scale,1)+var(--app-mobile-font-offset,0rem))]",
	  "Antigravity",
	  16.0f, 10.0f, 73.59f, 20.0f, 0u, 0u },

	/* 58: sidebar-toggle (main.js@11242341, controls[83]) */
	{ CSG_SBP_NODE_SIDEBAR_TOGGLE_BTN, CSG_SBP_NODE_TOPLEFT_OVERLAY, "button", "sidebar-toggle",
	  "agy-button agy-button-icon-lg h-7 w-7 shrink-0 flex items-center justify-center rounded-lg group bg-transparent text-secondary-foreground hover:text-foreground hover:bg-secondary",
	  "",
	  99.59f, 6.0f, 28.0f, 28.0f, CSG_SBP_EV_SIDEBAR_TOGGLE, CSG_SBP_EV_MASK_CLICK },

	/* 59: sidebar-search-button (main.js@12077832, controls[84]) */
	{ CSG_SBP_NODE_SIDEBAR_SEARCH_BTN, CSG_SBP_NODE_TOPLEFT_OVERLAY, "button", "sidebar-search-button",
	  "agy-button agy-button-icon-lg h-7 w-7 shrink-0 flex items-center justify-center rounded-lg group bg-transparent text-secondary-foreground hover:text-foreground hover:bg-secondary",
	  "",
	  131.59f, 6.0f, 28.0f, 28.0f, CSG_SBP_EV_SEARCH_CONVERSATIONS, CSG_SBP_EV_MASK_CLICK },

	/* 60: toggle-aux-sidebar (main.js@12078766, live_dom topright.0.0) */
	{ CSG_SBP_NODE_TOGGLE_AUX_SIDEBAR_BTN, CSG_SBP_NODE_SPLIT, "button", "toggle-aux-sidebar",
	  "agy-button agy-button-icon-lg h-7 w-7 shrink-0 flex items-center justify-center rounded-lg group bg-transparent text-secondary-foreground hover:text-foreground hover:bg-secondary",
	  "",
	  1793.0f, 6.0f, 28.0f, 28.0f, CSG_SBP_EV_TOGGLE_AUX_SIDEBAR, CSG_SBP_EV_MASK_CLICK },

	/* 61..113: wrapper/icon/review nodes synced with web/ui/ports/sidebar-port */
	{ 61u, 1u, "span", "new-conversation-icon-outer", "", "", 18.0f, 48.0f, 16.0f, 16.0f, 0u, 0u },
	{ 62u, 1u, "span", "new-conversation-icon-inner", "", "", 18.0f, 48.0f, 16.0f, 16.0f, 0u, 0u },
	{ 63u, 1u, "span", "automations-icon-outer", "", "", 18.0f, 84.0f, 16.0f, 16.0f, 0u, 0u },
	{ 64u, 1u, "span", "automations-icon-inner", "", "", 18.0f, 84.0f, 16.0f, 16.0f, 0u, 0u },
	{ 65u, 1u, "span", "plugins-icon-outer", "", "", 18.0f, 120.0f, 16.0f, 16.0f, 0u, 0u },
	{ 66u, 1u, "span", "plugins-icon-inner", "", "", 18.0f, 120.0f, 16.0f, 16.0f, 0u, 0u },
	{ 67u, 1u, "div", "pinned-title-wrap", "", "", 16.0f, 173.0f, 176.0f, 16.0f, 0u, 0u },
	{ 68u, 1u, "h2", "pinned-heading", "", "", 16.0f, 173.0f, 57.89f, 16.0f, 0u, 0u },
	{ 69u, 1u, "div", "pinned-actions-wrap", "", "", 200.0f, 171.0f, 44.0f, 20.0f, 0u, 0u },
	{ 70u, 1u, "span", "pinned-actions-hover-reveal", "", "", 200.0f, 171.0f, 20.0f, 20.0f, 0u, 0u },
	{ 71u, 1u, "div", "conversation-row-title-outer", "", "", 16.0f, 199.0f, 200.0f, 20.0f, 0u, 0u },
	{ 72u, 1u, "div", "conversation-row-title-col", "", "", 16.0f, 199.0f, 200.0f, 20.0f, 0u, 0u },
	{ 73u, 1u, "div", "conversation-row-title-inner", "", "", 16.0f, 199.0f, 200.0f, 20.0f, 0u, 0u },
	{ 74u, 1u, "div", "conversation-row-right", "", "", 224.0f, 199.0f, 16.0f, 20.0f, 0u, 0u },
	{ 75u, 1u, "div", "conversation-row-right-inner", "", "", 224.0f, 199.0f, 16.0f, 20.0f, 0u, 0u },
	{ 76u, 1u, "div", "conversation-row-status", "", "", 224.0f, 201.0f, 16.0f, 16.0f, 0u, 0u },
	{ 77u, 1u, "span", "status-loading-dot-1", "", "", 224.0f, 234.0f, 4.0f, 4.0f, 0u, 0u },
	{ 78u, 1u, "span", "status-loading-dot-2", "", "", 230.0f, 234.0f, 4.0f, 4.0f, 0u, 0u },
	{ 79u, 1u, "span", "status-loading-dot-3", "", "", 224.0f, 240.0f, 4.0f, 4.0f, 0u, 0u },
	{ 80u, 1u, "span", "status-loading-dot-4", "", "", 230.0f, 240.0f, 4.0f, 4.0f, 0u, 0u },
	{ 81u, 1u, "div", "status-unread-halo", "", "", 225.0f, 268.0f, 14.0f, 14.0f, 0u, 0u },
	{ 82u, 1u, "div", "status-unread-core", "", "", 229.0f, 272.0f, 6.0f, 6.0f, 0u, 0u },
	{ 83u, 1u, "div", "section-header", "", "", 8.0f, 636.0f, 240.0f, 24.0f, 0u, 0u },
	{ 84u, 1u, "div", "unread-section-header-inner", "", "", 8.0f, 636.0f, 240.0f, 24.0f, 0u, 0u },
	{ 85u, 1u, "div", "unread-title-wrap", "", "", 16.0f, 640.0f, 200.0f, 16.0f, 0u, 0u },
	{ 86u, 1u, "h2", "unread-heading", "", "", 16.0f, 640.0f, 60.0f, 16.0f, 0u, 0u },
	{ 87u, 1u, "div", "unread-actions-wrap", "", "", 224.0f, 638.0f, 20.0f, 20.0f, 0u, 0u },
	{ 88u, 1u, "span", "unread-actions-span", "", "", 224.0f, 638.0f, 20.0f, 20.0f, 0u, 0u },
	{ 89u, 1u, "span", "section-hover-reveal", "", "", 224.0f, 638.0f, 20.0f, 20.0f, 0u, 0u },
	{ 90u, 1u, "span", "settings-icon-outer", "", "", 18.0f, 951.0f, 16.0f, 16.0f, 0u, 0u },
	{ 91u, 1u, "span", "settings-icon-inner", "", "", 18.0f, 951.0f, 16.0f, 16.0f, 0u, 0u },
	{ 92u, 1u, "div", "sidebar-sash-line-outer", "", "", 256.0f, 0.0f, 1.0f, 983.0f, 0u, 0u },
	{ 93u, 1u, "div", "sidebar-sash-line-inner", "", "", 256.0f, 0.0f, 1.0f, 983.0f, 0u, 0u },
	{ 94u, 1u, "div", "sidebar-topleft-inner", "", "", 8.0f, 0.0f, 151.59f, 40.0f, 0u, 0u },
	{ 95u, 1u, "span", "sidebar-header-wordmark-wrap", "", "", 16.0f, 10.0f, 73.59f, 20.0f, 0u, 0u },
	{ 96u, 1u, "div", "sidebar-topleft-actions", "", "", 99.59f, 6.0f, 60.0f, 28.0f, 0u, 0u },
	{ 97u, 1u, "span", "sidebar-toggle-icon-outer", "", "", 104.59f, 11.0f, 18.0f, 18.0f, 0u, 0u },
	{ 98u, 1u, "span", "sidebar-toggle-icon-inner", "", "", 104.59f, 11.0f, 18.0f, 18.0f, 0u, 0u },
	{ 99u, 1u, "svg", "sidebar-toggle-icon", "", "", 104.59f, 11.0f, 18.0f, 18.0f, 0u, 0u },
	{ 100u, 1u, "span", "sidebar-search-icon-outer", "", "", 136.59f, 11.0f, 18.0f, 18.0f, 0u, 0u },
	{ 101u, 1u, "span", "sidebar-search-icon-inner", "", "", 136.59f, 11.0f, 18.0f, 18.0f, 0u, 0u },
	{ 102u, 1u, "svg", "sidebar-search-icon", "", "", 136.59f, 11.0f, 18.0f, 18.0f, 0u, 0u },
	{ 103u, 1u, "div", "sidebar-topright-overlay", "", "", 1785.0f, 0.0f, 44.0f, 40.0f, 0u, 0u },
	{ 104u, 1u, "div", "sidebar-topright-cluster", "", "", 1785.0f, 6.0f, 44.0f, 28.0f, 0u, 0u },
	{ 105u, 1u, "span", "toggle-aux-sidebar-icon-outer", "", "", 1798.0f, 11.0f, 18.0f, 18.0f, 0u, 0u },
	{ 106u, 1u, "span", "toggle-aux-sidebar-icon-inner", "", "", 1798.0f, 11.0f, 18.0f, 18.0f, 0u, 0u },
	{ 107u, 1u, "svg", "toggle-aux-sidebar-icon", "", "", 1798.0f, 11.0f, 18.0f, 18.0f, 0u, 0u },
	{ 108u, 1u, "div", "file-tree-node-icon", "", "", 0.0f, 0.0f, 0.0f, 0.0f, 0u, 0u },
	{ 109u, 1u, "div", "file-tree-vcs-dot", "", "", 0.0f, 0.0f, 0.0f, 0.0f, 0u, 0u },
	{ 110u, 1u, "div", "file-title-name", "", "", 0.0f, 0.0f, 0.0f, 0.0f, 0u, 0u },
	{ 111u, 1u, "div", "file-diff-accordion-toggle", "", "", 0.0f, 0.0f, 0.0f, 0.0f, 0u, 0u },
	{ 112u, 1u, "div", "code-gutter-diff", "", "", 0.0f, 0.0f, 0.0f, 0.0f, 0u, 0u },
	{ 113u, 1u, "div", "diff-gutter-strip", "", "", 0.0f, 0.0f, 0.0f, 0.0f, 0u, 0u }
};

/*
 * Static-const resolved Stock Dark design tokens from parity/css/custom_properties.json.
 */
static const csg_uikit_token_t csg_sidebar_port_tokens[] = {
	{ "--background",           "#070708" },
	{ "--color-background",     "#070708" },
	{ "--sidebar",              "#111114" },
	{ "--color-sidebar",        "#111114" },
	{ "--shell",                "#111114" },
	{ "--shell-canvas",         "var(--sidebar)" },
	{ "--sidebar-muted",        "rgb(255 255 255 / 0.048)" },
	{ "--sidebar-secondary",    "rgb(255 255 255 / 0.09)" },
	{ "--card",                 "#131317" },
	{ "--border",               "rgb(255 255 255 / 0.06)" },
	{ "--foreground",           "#FFFFFF" },
	{ "--secondary",            "rgb(255 255 255 / 0.075)" },
	{ "--secondary-foreground", "#BCBDC6" },
	{ "--muted",                "rgb(255 255 255 / 0.042)" },
	{ "--muted-foreground",     "#87888F" },
	{ "--primary",              "#2F71E3" },
	{ "--primary-foreground",   "#FFFFFF" },
	{ "--ease-expo-out",        "cubic-bezier(0.16, 1, 0.3, 1)" },
	{ "--ease-cubic-out",       "cubic-bezier(0.23, 1, 0.32, 1)" },
	{ "--sidebar-width",        "0px" }
};

/*
 * Static-const event binding table for all 16 interactive sidebar actions.
 */
static const csg_uikit_event_binding_t csg_sidebar_port_events[] = {
	{ CSG_SBP_EV_NEW_CONVERSATION,     "click",       "route:/" },
	{ CSG_SBP_EV_AUTOMATIONS_OPEN,     "click",       "action:automations.open" },
	{ CSG_SBP_EV_PLUGINS_OPEN,         "click",       "route:/customizations" },
	{ CSG_SBP_EV_PINNED_TOGGLE,        "click",       "sidebar:section.toggle.pinned" },
	{ CSG_SBP_EV_PINNED_ACTIONS,       "click",       "sidebar:pinned.actions" },
	{ CSG_SBP_EV_CUSTOMIZE_SIDEBAR,    "click",       "sidebar:customize.open" },
	{ CSG_SBP_EV_CONVERSATION_OPEN,    "click",       "route:/c/:id" },
	{ CSG_SBP_EV_CONVERSATION_ARCHIVE, "click",       "action:history.archive" },
	{ CSG_SBP_EV_CONVERSATION_KEBAB,   "click",       "menu:conversation.kebab" },
	{ CSG_SBP_EV_UNREAD_TOGGLE,        "click",       "sidebar:section.toggle.unread" },
	{ CSG_SBP_EV_CREATE_PROJECT,       "click",       "action:project.create" },
	{ CSG_SBP_EV_SETTINGS_OPEN,        "click",       "action:settings.open" },
	{ CSG_SBP_EV_SASH_RESIZE,          "pointermove", "sidebar:resize" },
	{ CSG_SBP_EV_SIDEBAR_TOGGLE,       "click",       "action:sidebar.toggleSidebar" },
	{ CSG_SBP_EV_SEARCH_CONVERSATIONS, "click",       "command:openConvoPicker" },
	{ CSG_SBP_EV_TOGGLE_AUX_SIDEBAR,   "click",       "action:auxSidebar.toggle" }
};

const csg_uikit_surface_t csg_sidebar_port_surface = {
	"sidebar-port",
	csg_sidebar_port_nodes,
	sizeof(csg_sidebar_port_nodes) / sizeof(csg_sidebar_port_nodes[0]),
	csg_sidebar_port_tokens,
	sizeof(csg_sidebar_port_tokens) / sizeof(csg_sidebar_port_tokens[0]),
	csg_sidebar_port_events,
	sizeof(csg_sidebar_port_events) / sizeof(csg_sidebar_port_events[0])
};

const csg_uikit_surface_t *csg_sidebar_port_get_surface(void) {
	return &csg_sidebar_port_surface;
}

const csg_sidebar_port_glyph_t *csg_sidebar_port_get_glyphs(size_t *out_count) {
	if (out_count != NULL) {
		*out_count = sizeof(csg_sidebar_port_glyphs) / sizeof(csg_sidebar_port_glyphs[0]);
	}
	return csg_sidebar_port_glyphs;
}

const csg_sidebar_port_glyph_t *csg_sidebar_port_find_glyph(csg_sidebar_port_glyph_id_t id) {
	size_t i;
	size_t count = sizeof(csg_sidebar_port_glyphs) / sizeof(csg_sidebar_port_glyphs[0]);
	for (i = 0u; i < count; ++i) {
		if (csg_sidebar_port_glyphs[i].id == id) {
			return &csg_sidebar_port_glyphs[i];
		}
	}
	return NULL;
}

const csg_uikit_node_t *csg_sidebar_port_find_node(uint16_t node_id) {
	size_t i;
	size_t count = csg_sidebar_port_surface.node_count;
	for (i = 0u; i < count; ++i) {
		if (csg_sidebar_port_nodes[i].id == node_id) {
			return &csg_sidebar_port_nodes[i];
		}
	}
	return NULL;
}

const csg_uikit_event_binding_t *csg_sidebar_port_find_event(uint16_t event_id) {
	size_t i;
	size_t count = csg_sidebar_port_surface.event_count;
	for (i = 0u; i < count; ++i) {
		if (csg_sidebar_port_events[i].event_id == event_id) {
			return &csg_sidebar_port_events[i];
		}
	}
	return NULL;
}

static void csg_sbp_copy_str(char *dst, size_t cap, const char *src) {
	size_t i;
	if (dst == NULL || cap == 0u) {
		return;
	}
	if (src == NULL) {
		dst[0] = '\0';
		return;
	}
	for (i = 0u; i + 1u < cap && src[i] != '\0'; ++i) {
		dst[i] = src[i];
	}
	dst[i] = '\0';
}

void csg_sidebar_port_init(csg_sidebar_port_state_t *st) {
	if (st == NULL) {
		return;
	}
	memset(st, 0, sizeof(*st));
	st->sidebar_width = CSG_SB_PORT_DEFAULT_W;
	st->sidebar_open = true;
	st->aux_sidebar_open = false;
	st->pinned_collapsed = false;
	st->unread_collapsed = false;
	st->alloc_count = 0u;
	st->idle_timer_count = 0u;
	csg_sbp_copy_str(st->active_route, sizeof(st->active_route), "/");
}

float csg_sidebar_port_clamp_width(float width_px) {
	if (width_px < CSG_SB_PORT_MIN_W) {
		return CSG_SB_PORT_MIN_W;
	}
	if (width_px > CSG_SB_PORT_MAX_W) {
		return CSG_SB_PORT_MAX_W;
	}
	return width_px;
}

bool csg_sidebar_port_dispatch(csg_sidebar_port_state_t *st,
                               uint16_t event_id,
                               float numeric_arg,
                               const char *str_arg) {
	if (st == NULL) {
		return false;
	}
	switch (event_id) {
	case CSG_SBP_EV_NEW_CONVERSATION:
		csg_sbp_copy_str(st->active_route, sizeof(st->active_route), "/");
		st->active_conversation_id[0] = '\0';
		break;
	case CSG_SBP_EV_AUTOMATIONS_OPEN:
		csg_sbp_copy_str(st->active_route, sizeof(st->active_route), "/automations");
		break;
	case CSG_SBP_EV_PLUGINS_OPEN:
		csg_sbp_copy_str(st->active_route, sizeof(st->active_route), "/customizations");
		break;
	case CSG_SBP_EV_PINNED_TOGGLE:
		st->pinned_collapsed = !st->pinned_collapsed;
		break;
	case CSG_SBP_EV_PINNED_ACTIONS:
		st->pinned_menu_open = !st->pinned_menu_open;
		break;
	case CSG_SBP_EV_CUSTOMIZE_SIDEBAR:
		st->customize_open = !st->customize_open;
		break;
	case CSG_SBP_EV_CONVERSATION_OPEN:
		if (str_arg != NULL && str_arg[0] != '\0') {
			csg_sbp_copy_str(st->active_conversation_id,
			                 sizeof(st->active_conversation_id), str_arg);
			csg_sbp_copy_str(st->active_route, sizeof(st->active_route), "/c/");
		}
		break;
	case CSG_SBP_EV_CONVERSATION_ARCHIVE:
		if (str_arg != NULL && str_arg[0] != '\0' &&
		    strcmp(st->active_conversation_id, str_arg) == 0) {
			st->active_conversation_id[0] = '\0';
		}
		break;
	case CSG_SBP_EV_CONVERSATION_KEBAB:
		if (str_arg != NULL && str_arg[0] != '\0') {
			csg_sbp_copy_str(st->active_conversation_id,
			                 sizeof(st->active_conversation_id), str_arg);
		}
		break;
	case CSG_SBP_EV_UNREAD_TOGGLE:
		st->unread_collapsed = !st->unread_collapsed;
		break;
	case CSG_SBP_EV_CREATE_PROJECT:
		st->create_project_open = !st->create_project_open;
		break;
	case CSG_SBP_EV_SETTINGS_OPEN:
		csg_sbp_copy_str(st->active_route, sizeof(st->active_route), "/settings");
		break;
	case CSG_SBP_EV_SASH_RESIZE:
		st->sidebar_width = csg_sidebar_port_clamp_width(numeric_arg);
		break;
	case CSG_SBP_EV_SIDEBAR_TOGGLE:
		st->sidebar_open = !st->sidebar_open;
		break;
	case CSG_SBP_EV_SEARCH_CONVERSATIONS:
		st->search_open = !st->search_open;
		break;
	case CSG_SBP_EV_TOGGLE_AUX_SIDEBAR:
		st->aux_sidebar_open = !st->aux_sidebar_open;
		break;
	default:
		return false;
	}
	st->last_event_id = event_id;
	st->dispatch_count += 1u;
	return true;
}
