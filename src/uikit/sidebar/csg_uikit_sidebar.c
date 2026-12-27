#include "uikit/sidebar/csg_uikit_sidebar.h"

#include <string.h>

/*
 * Static-const workbench sidebar and activity rail surface descriptor.
 * Captured rects are taken verbatim from parity/dom/geometry.json (1829x983)
 * and parity/dom/controls.json. Dynamic overlays/menus/popovers that are not
 * open in the initial Hub screenshot carry zero-origin rects and are grounded
 * in parity/reverse/bundles/main.js at the exact line locators recorded in
 * k_sidebar_parity_rows[].
 */

static const csg_uikit_node_t k_sidebar_nodes[] = {
	/* geom[7] data-testid=sidebar-split */
	{
		CSG_SIDEBAR_NODE_SPLIT, 0, "div", "sidebar-split",
		"relative flex w-full h-full outline-none", "",
		0.0f, 0.0f, 1829.0f, 983.0f, 0, 0
	},
	/* geom[10] role=navigation aria-label=Sidebar */
	{
		CSG_SIDEBAR_NODE_PANE, CSG_SIDEBAR_NODE_SPLIT, "div", "sidebar-pane",
		"h-full w-full flex flex-col pb-2 bg-sidebar", "",
		0.0f, 0.0f, 0.0f, 983.0f, 0, 0
	},
	/* geom[11] top spacer aligned with 40px titlebar chrome */
	{
		CSG_SIDEBAR_NODE_TOP_SPACER, CSG_SIDEBAR_NODE_PANE, "div", "sidebar-top-spacer",
		"shrink-0 flex items-center pr-2", "",
		0.0f, 0.0f, 21.0f, 40.0f, 0, 0
	},
	/* geom[897] data-testid=sidebar-header-wordmark (visually hidden via clip-path:inset(50%) with cap[896] computed box) */
	{
		CSG_SIDEBAR_NODE_WORDMARK, CSG_SIDEBAR_NODE_TOP_SPACER, "span", "sidebar-header-wordmark",
		"sr-only", "Antigravity",
		13.0f, 14.0f, 16.0f, 12.0f, 0, 0
	},
	/* geom[899] controls[83] data-testid=sidebar-toggle (shell-sidebar-0005) */
	{
		CSG_SIDEBAR_NODE_TOGGLE, CSG_SIDEBAR_NODE_TOP_SPACER, "button", "sidebar-toggle",
		"agy-button agy-button-icon-lg h-7 w-7 shrink-0 rounded-lg", "",
		14.0f, 7.75f, 24.5f, 24.5f, CSG_SIDEBAR_EV_TOGGLE_SIDEBAR, CSG_SIDEBAR_EVMASK_CLICK
	},
	/* geom[904] controls[84] data-testid=sidebar-search-button */
	{
		CSG_SIDEBAR_NODE_SEARCH, CSG_SIDEBAR_NODE_TOP_SPACER, "button", "sidebar-search-button",
		"agy-button agy-button-icon-lg h-7 w-7 shrink-0 rounded-lg", "",
		42.0f, 7.75f, 24.5f, 24.5f, CSG_SIDEBAR_EV_OPEN_SEARCH, CSG_SIDEBAR_EVMASK_CLICK
	},
	/* main.js:L22862 data-testid=sidebar-wsl-label (shell-sidebar-0058, dynamic WSL only) */
	{
		CSG_SIDEBAR_NODE_WSL_LABEL, CSG_SIDEBAR_NODE_TOP_SPACER, "span", "sidebar-wsl-label",
		"shrink-0 max-w-[50%] truncate px-2 text-sm text-muted-foreground select-none", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	/* geom[13] data-testid=sidebar-navigation-items (shell-sidebar-0052) */
	{
		CSG_SIDEBAR_NODE_NAV_ITEMS, CSG_SIDEBAR_NODE_PANE, "div", "sidebar-navigation-items",
		"flex flex-col gap-1", "",
		7.0f, 40.0f, 0.0f, 100.0f, 0, 0
	},
	/* geom[14] data-testid=new-conversation-button */
	{
		CSG_SIDEBAR_NODE_BTN_NEW_CONV, CSG_SIDEBAR_NODE_NAV_ITEMS, "a", "new-conversation-button",
		"agy-button agy-button-custom agy-sidebar-raised bg-background text-foreground shadow-sm",
		"New Conversation",
		7.0f, 40.0f, 17.5f, 32.0f, CSG_SIDEBAR_EV_NEW_CONVERSATION, CSG_SIDEBAR_EVMASK_CLICK
	},
	/* geom[20] controls[0] data-testid=automations-button */
	{
		CSG_SIDEBAR_NODE_BTN_AUTOMATIONS, CSG_SIDEBAR_NODE_NAV_ITEMS, "button", "automations-button",
		"agy-button agy-button-custom bg-transparent text-foreground",
		"Automations",
		7.0f, 75.5f, 17.5f, 30.5f, CSG_SIDEBAR_EV_NAV_AUTOMATIONS, CSG_SIDEBAR_EVMASK_CLICK
	},
	/* geom[27] data-testid=plugins-button */
	{
		CSG_SIDEBAR_NODE_BTN_PLUGINS, CSG_SIDEBAR_NODE_NAV_ITEMS, "a", "plugins-button",
		"agy-button agy-button-custom bg-transparent text-foreground",
		"Plugins",
		7.0f, 109.5f, 17.5f, 30.5f, CSG_SIDEBAR_EV_NAV_PLUGINS, CSG_SIDEBAR_EVMASK_CLICK
	},
	/* geom[33] top horizontal divider */
	{
		CSG_SIDEBAR_NODE_DIVIDER_TOP, CSG_SIDEBAR_NODE_PANE, "div", "sidebar-divider-top",
		"mt-3 h-px shrink-0", "",
		0.0f, 150.5f, 0.0f, 1.0f, 0, 0
	},
	/* geom[37] data-testid=conversation-list-sidebar */
	{
		CSG_SIDEBAR_NODE_LIST_SCROLL, CSG_SIDEBAR_NODE_PANE, "div", "conversation-list-sidebar",
		"relative w-full h-full overflow-y-auto overscroll-none outline-none px-2", "",
		0.0f, 162.0f, 14.0f, 759.5f, 0, 0
	},
	/* geom[43] data-testid=pinned-section-header (hidden unless inboxMode=true) */
	{
		CSG_SIDEBAR_NODE_PINNED_HEADER, CSG_SIDEBAR_NODE_LIST_SCROLL, "div", "pinned-section-header",
		"group/section-header flex items-center justify-between select-none pl-2 py-1 pr-1 bg-sidebar", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	/* geom[46] controls[1] Pinned toggle (shell-sidebar-0001, hidden unless inboxMode=true) */
	{
		CSG_SIDEBAR_NODE_PINNED_TOGGLE, CSG_SIDEBAR_NODE_PINNED_HEADER, "button", "pinned-toggle-btn",
		"flex min-w-0 items-center border-none bg-transparent p-0 text-left cursor-pointer",
		"Pinned",
		0.0f, 0.0f, 0.0f, 0.0f, CSG_SIDEBAR_EV_TOGGLE_PINNED, CSG_SIDEBAR_EVMASK_CLICK
	},
	/* controls[2] Pinned Actions button (shell-sidebar-0002, hidden unless inboxMode=true) */
	{
		CSG_SIDEBAR_NODE_PINNED_ACTIONS, CSG_SIDEBAR_NODE_PINNED_HEADER, "button", "pinned-actions-btn",
		"agy-button agy-button-icon-sm h-5 w-5 shrink-0 rounded-md hover:bg-sidebar-secondary", "",
		0.0f, 0.0f, 0.0f, 0.0f, CSG_SIDEBAR_EV_PINNED_ACTIONS, CSG_SIDEBAR_EVMASK_CLICK
	},
	/* geom[333] Unread section header (hidden unless inboxMode=true) */
	{
		CSG_SIDEBAR_NODE_UNREAD_HEADER, CSG_SIDEBAR_NODE_LIST_SCROLL, "div", "unread-section-header",
		"group/section-header flex items-center justify-between select-none pl-2 py-1 pr-1 bg-sidebar", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	/* geom[334] controls[30] Unread toggle (shell-sidebar-0004, hidden unless inboxMode=true) */
	{
		CSG_SIDEBAR_NODE_UNREAD_TOGGLE, CSG_SIDEBAR_NODE_UNREAD_HEADER, "button", "unread-toggle-btn",
		"flex min-w-0 items-center border-none bg-transparent p-0 text-left cursor-pointer",
		"Unread",
		0.0f, 0.0f, 0.0f, 0.0f, CSG_SIDEBAR_EV_TOGGLE_UNREAD, CSG_SIDEBAR_EVMASK_CLICK
	},
	/* Unread rows data container (hidden unless inboxMode=true) */
	{
		CSG_SIDEBAR_NODE_UNREAD_ROWS, CSG_SIDEBAR_NODE_LIST_SCROLL, "div", "sidebar-unread-rows",
		"flex flex-col gap-px", "",
		0.0f, 0.0f, 0.0f, 0.0f, CSG_SIDEBAR_EV_SELECT_ROW, CSG_SIDEBAR_EVMASK_CLICK
	},
	/* geom[739] main.js:L17069 data-testid=status-unread-dot (shell-sidebar-0059) */
	{
		CSG_SIDEBAR_NODE_STATUS_UNREAD_DOT, CSG_SIDEBAR_NODE_UNREAD_ROWS, "div", "status-unread-dot",
		"relative flex items-center justify-center", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	/* main.js:L20197 data-testid=sidebar-row-shortcut-badge (shell-sidebar-0056) */
	{
		CSG_SIDEBAR_NODE_ROW_SHORTCUT_BADGE, CSG_SIDEBAR_NODE_LIST_SCROLL, "div", "sidebar-row-shortcut-badge",
		"agy-row-shortcut-badge absolute top-0 bottom-0 right-0 pl-7 flex items-center justify-end z-20 opacity-0 pointer-events-none", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	/* main.js:L20270 data-testid=sidebar-section-highlight (shell-sidebar-0057) */
	{
		CSG_SIDEBAR_NODE_SECTION_HIGHLIGHT, CSG_SIDEBAR_NODE_LIST_SCROLL, "div", "sidebar-section-highlight",
		"absolute left-0 w-full pointer-events-none rounded-md ring-1 ring-inset ring-primary/40 bg-primary/5", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	/* main.js:L20264 data-testid=sidebar-drop-preview (shell-sidebar-0050) */
	{
		CSG_SIDEBAR_NODE_DROP_PREVIEW, CSG_SIDEBAR_NODE_LIST_SCROLL, "div", "sidebar-drop-preview",
		"pointer-events-none h-0.5 rounded-full bg-primary", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	/* main.js:L22502 data-testid=sidebar-list-skeleton (shell-sidebar-0051) */
	{
		CSG_SIDEBAR_NODE_LIST_SKELETON, CSG_SIDEBAR_NODE_LIST_SCROLL, "div", "sidebar-list-skeleton",
		"flex flex-col gap-1.5 px-2 py-1", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	/* geom[742] bottom horizontal divider */
	{
		CSG_SIDEBAR_NODE_DIVIDER_BOTTOM, CSG_SIDEBAR_NODE_PANE, "div", "sidebar-divider-bottom",
		"mx-2 h-px shrink-0", "",
		7.0f, 932.0f, 0.0f, 1.0f, 0, 0
	},
	/* geom[743] sidebar footer container */
	{
		CSG_SIDEBAR_NODE_FOOTER, CSG_SIDEBAR_NODE_PANE, "div", "sidebar-footer",
		"flex items-center gap-1 pt-2 px-2 relative", "",
		0.0f, 933.0f, 14.0f, 43.0f, 0, 0
	},
	/* geom[744] controls[68] data-testid=settings-button (trailing icon button) */
	{
		CSG_SIDEBAR_NODE_BTN_SETTINGS, CSG_SIDEBAR_NODE_FOOTER, "button", "settings-button",
		"agy-button agy-button-icon-lg h-7 w-7 shrink-0 rounded-lg",
		"",
		22.5f, 945.75f, 24.5f, 24.5f, CSG_SIDEBAR_EV_OPEN_SETTINGS, CSG_SIDEBAR_EVMASK_CLICK
	},
	/* geom[752] data-testid=sidebar-sash (8px hit target centered on x=256.5) */
	{
		CSG_SIDEBAR_NODE_SASH, CSG_SIDEBAR_NODE_SPLIT, "div", "sidebar-sash",
		"absolute z-10 bg-transparent flex items-center justify-center touch-none flex-row top-0 h-full cursor-col-resize transition-all shrink-0 group", "",
		-3.5f, 0.0f, 8.0f, 983.0f, CSG_SIDEBAR_EV_RESIZE_SASH, CSG_SIDEBAR_EVMASK_CLICK
	},
	/* geom[911] controls[85] data-testid=toggle-aux-sidebar */
	{
		CSG_SIDEBAR_NODE_AUX_TOGGLE, CSG_SIDEBAR_NODE_SPLIT, "button", "toggle-aux-sidebar",
		"agy-button agy-button-icon-lg h-7 w-7 shrink-0 rounded-lg", "",
		1797.5f, 7.25f, 24.5f, 24.5f, CSG_SIDEBAR_EV_TOGGLE_AUX_SIDEBAR, CSG_SIDEBAR_EVMASK_CLICK
	},
	/* geom[888] collapsed aux right panel (display:none when closed) */
	{
		CSG_SIDEBAR_NODE_AUX_PANEL, CSG_SIDEBAR_NODE_SPLIT, "aside", "aux-side-panel",
		"h-full w-full flex flex-col browser-hole-ancestor", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	/* main.js:L23595 data-testid=sidebar-peek-hot-zone (shell-sidebar-0054) */
	{
		CSG_SIDEBAR_NODE_PEEK_HOT_ZONE, CSG_SIDEBAR_NODE_SPLIT, "div", "sidebar-peek-hot-zone",
		"absolute inset-y-0 left-0 w-3 z-40", "",
		0.0f, 0.0f, 10.5f, 983.0f, 0, 0
	},
	/* main.js:L23594 data-testid=sidebar-popover-backdrop (shell-sidebar-0055) */
	{
		CSG_SIDEBAR_NODE_POPOVER_BACKDROP, CSG_SIDEBAR_NODE_SPLIT, "div", "sidebar-popover-backdrop",
		"absolute inset-0 z-40 bg-[var(--scrim)]", "",
		0.0f, 0.0f, 0.0f, 0.0f, CSG_SIDEBAR_EV_DISMISS_OVERLAY, CSG_SIDEBAR_EVMASK_CLICK
	},
	/* main.js:L18874 data-testid=in-tab-sidebar-overlay (shell-sidebar-0021) */
	{
		CSG_SIDEBAR_NODE_IN_TAB_OVERLAY, CSG_SIDEBAR_NODE_SPLIT, "div", "in-tab-sidebar-overlay",
		"absolute inset-y-0 left-0 z-50 flex flex-col bg-background border-r border-border shadow-xl", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	/* main.js:L18874 data-testid=in-tab-sidebar-scrim (shell-sidebar-0022) */
	{
		CSG_SIDEBAR_NODE_IN_TAB_SCRIM, CSG_SIDEBAR_NODE_SPLIT, "div", "in-tab-sidebar-scrim",
		"absolute inset-0 z-40 bg-[var(--scrim)]", "",
		0.0f, 0.0f, 0.0f, 0.0f, CSG_SIDEBAR_EV_DISMISS_OVERLAY, CSG_SIDEBAR_EVMASK_CLICK
	},
	/* main.js:L22614 data-testid=customize-sidebar-menu (shell-sidebar-0010, hidden until opened) */
	{
		CSG_SIDEBAR_NODE_CUSTOMIZE_MENU, CSG_SIDEBAR_NODE_SPLIT, "div", "customize-sidebar-menu",
		"!w-60 rounded-lg border border-border bg-card p-1 shadow-xl", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	/* main.js:L22537 data-testid=folder-sort-option-last_updated (shell-sidebar-0014) */
	{
		CSG_SIDEBAR_NODE_SORT_LAST_UPDATED, CSG_SIDEBAR_NODE_CUSTOMIZE_MENU, "button", "folder-sort-option-last_updated",
		"flex w-full items-center justify-between rounded-md px-2 py-1.5 text-sm", "Last updated",
		0.0f, 0.0f, 0.0f, 0.0f, CSG_SIDEBAR_EV_SORT_LAST_UPDATED, CSG_SIDEBAR_EVMASK_CLICK
	},
	/* main.js:L22538 data-testid=folder-sort-option-last_user_prompt (shell-sidebar-0015) */
	{
		CSG_SIDEBAR_NODE_SORT_LAST_PROMPT, CSG_SIDEBAR_NODE_CUSTOMIZE_MENU, "button", "folder-sort-option-last_user_prompt",
		"flex w-full items-center justify-between rounded-md px-2 py-1.5 text-sm", "Last user prompt",
		0.0f, 0.0f, 0.0f, 0.0f, CSG_SIDEBAR_EV_SORT_LAST_PROMPT, CSG_SIDEBAR_EVMASK_CLICK
	},
	/* main.js:L22538 data-testid=folder-sort-option-custom (shell-sidebar-0013) */
	{
		CSG_SIDEBAR_NODE_SORT_CUSTOM, CSG_SIDEBAR_NODE_CUSTOMIZE_MENU, "button", "folder-sort-option-custom",
		"flex w-full items-center justify-between rounded-md px-2 py-1.5 text-sm", "Custom order",
		0.0f, 0.0f, 0.0f, 0.0f, CSG_SIDEBAR_EV_SORT_CUSTOM, CSG_SIDEBAR_EVMASK_CLICK
	},
	/* main.js:L22598 data-testid=filter-last-activity (shell-sidebar-0012) */
	{
		CSG_SIDEBAR_NODE_FILTER_LAST_ACTIVITY, CSG_SIDEBAR_NODE_CUSTOMIZE_MENU, "button", "filter-last-activity",
		"flex w-full items-center justify-between rounded-md px-2 py-1.5 text-sm", "Last activity",
		0.0f, 0.0f, 0.0f, 0.0f, CSG_SIDEBAR_EV_FILTER_ACTIVITY, CSG_SIDEBAR_EVMASK_CLICK
	},
	/* main.js:L22585 data-testid=sidebar-agents-show-item (shell-sidebar-0049) */
	{
		CSG_SIDEBAR_NODE_AGENTS_SHOW_ITEM, CSG_SIDEBAR_NODE_CUSTOMIZE_MENU, "button", "sidebar-agents-show-item",
		"flex w-full items-center justify-between rounded-md px-2 py-1.5 text-sm", "Show Agents",
		0.0f, 0.0f, 0.0f, 0.0f, CSG_SIDEBAR_EV_TOGGLE_AGENTS_SHOW, CSG_SIDEBAR_EVMASK_CLICK
	},
	/* main.js:L20267 data-testid=sidebar-agents-manage-action (shell-sidebar-0048) */
	{
		CSG_SIDEBAR_NODE_AGENTS_MANAGE_ACTION, CSG_SIDEBAR_NODE_LIST_SCROLL, "button", "sidebar-agents-manage-action",
		"agy-button agy-button-icon-sm h-5 w-5 shrink-0 rounded-md hover:bg-sidebar-secondary", "Manage Agents",
		0.0f, 0.0f, 0.0f, 0.0f, CSG_SIDEBAR_EV_MANAGE_AGENTS, CSG_SIDEBAR_EVMASK_CLICK
	},
	/* main.js:L20215 data-testid=sidebar-agent-hover-card (shell-sidebar-0039..0043) */
	{
		CSG_SIDEBAR_NODE_AGENT_HOVER_CARD, CSG_SIDEBAR_NODE_SPLIT, "div", "sidebar-agent-hover-card",
		"rounded-lg border border-border bg-card p-3 shadow-xl", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	/* main.js:L22644 data-testid=sidebar-agent-drag-overlay (shell-sidebar-0037) */
	{
		CSG_SIDEBAR_NODE_AGENT_DRAG_OVERLAY, CSG_SIDEBAR_NODE_SPLIT, "div", "sidebar-agent-drag-overlay",
		"pointer-events-none rounded-md bg-sidebar-secondary px-2 py-1 shadow-lg", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	/* main.js:L22015 data-testid=overview-panel-host (shell-sidebar-0026) */
	{
		CSG_SIDEBAR_NODE_OVERVIEW_PANEL_HOST, CSG_SIDEBAR_NODE_AUX_PANEL, "div", "overview-panel-host",
		"flex h-full w-full flex-col min-h-0", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	/* main.js:L21835 data-testid=overview-panel (shell-sidebar-0024) */
	{
		CSG_SIDEBAR_NODE_OVERVIEW_PANEL, CSG_SIDEBAR_NODE_OVERVIEW_PANEL_HOST, "div", "overview-panel",
		"flex flex-1 flex-col min-h-0 overflow-y-auto p-3", "",
		0.0f, 0.0f, 0.0f, 0.0f, CSG_SIDEBAR_EV_TOGGLE_OVERVIEW, CSG_SIDEBAR_EVMASK_CLICK
	},
	/* main.js:L23144 data-testid=tab-file-tree-sidebar (shell-sidebar-0060) */
	{
		CSG_SIDEBAR_NODE_TAB_FILE_TREE, CSG_SIDEBAR_NODE_AUX_PANEL, "div", "tab-file-tree-sidebar",
		"flex flex-col gap-4 h-full w-full bg-background py-2 overflow-hidden", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	/* main.js:L22921 data-testid=bottom-terminal-panel-sidebar (shell-sidebar-0007) */
	{
		CSG_SIDEBAR_NODE_BOTTOM_TERMINAL_SIDEBAR, CSG_SIDEBAR_NODE_AUX_PANEL, "div", "bottom-terminal-panel-sidebar",
		"w-full h-full bg-background flex flex-col min-h-0", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	/* main.js:L19572 data-testid=workspace-trust-folder-list (shell-sidebar-0061, 0062) */
	{
		CSG_SIDEBAR_NODE_FOLDER_TRUST_LIST, CSG_SIDEBAR_NODE_SPLIT, "ul", "workspace-trust-folder-list",
		"max-h-60 overflow-y-auto rounded border bg-muted p-2 text-sm", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	/* main.js:L22505 data-testid=project-folder-selection-step (shell-sidebar-0032, 0033) */
	{
		CSG_SIDEBAR_NODE_PROJECT_FOLDER_STEP, CSG_SIDEBAR_NODE_SPLIT, "div", "project-folder-selection-step",
		"flex flex-col gap-3 p-4", "",
		0.0f, 0.0f, 0.0f, 0.0f, 0, 0
	},
	/* Pinned rows data container (hidden unless inboxMode=true) */
	{
		CSG_SIDEBAR_NODE_PINNED_ROWS, CSG_SIDEBAR_NODE_LIST_SCROLL, "div", "sidebar-pinned-rows",
		"flex flex-col gap-px", "",
		0.0f, 0.0f, 0.0f, 0.0f, CSG_SIDEBAR_EV_SELECT_ROW, CSG_SIDEBAR_EVMASK_CLICK
	},
	/* Real runtime Projects section header + data-driven project rows container */
	{
		CSG_SIDEBAR_NODE_PROJECTS_HEADER, CSG_SIDEBAR_NODE_LIST_SCROLL, "div", "projects-section-header",
		"group/section-header flex items-center justify-between select-none pl-2 py-1 pr-1 bg-sidebar",
		"Projects",
		7.0f, 174.0f, 16.0f, 26.0f, 0, 0
	},
	/* geom[342] data-testid=sidebar-add-project-button (shell-sidebar-0035) */
	{
		CSG_SIDEBAR_NODE_ADD_PROJECT_BTN, CSG_SIDEBAR_NODE_PROJECTS_HEADER, "button", "sidebar-add-project-button",
		"agy-button agy-button-icon-sm h-5 w-5 shrink-0 rounded-md hover:bg-sidebar-secondary", "",
		15.0f, 179.25f, 17.5f, 17.5f, CSG_SIDEBAR_EV_ADD_PROJECT, CSG_SIDEBAR_EVMASK_CLICK
	},
	/* controls[3] main.js:L22609 data-testid=customize-sidebar-button (shell-sidebar-0003, 0009) */
	{
		CSG_SIDEBAR_NODE_CUSTOMIZE_BTN, CSG_SIDEBAR_NODE_PROJECTS_HEADER, "button", "customize-sidebar-button",
		"agy-button agy-button-icon-sm h-5 w-5 shrink-0 rounded-md hover:bg-sidebar-secondary", "",
		36.0f, 179.25f, 17.5f, 17.5f, CSG_SIDEBAR_EV_CUSTOMIZE_MENU, CSG_SIDEBAR_EVMASK_CLICK
	},
	{
		CSG_SIDEBAR_NODE_PROJECTS_ROWS, CSG_SIDEBAR_NODE_LIST_SCROLL, "div", "sidebar-projects-rows",
		"flex flex-col gap-px", "",
		7.0f, 205.25f, 0.0f, 42.0f, CSG_SIDEBAR_EV_SELECT_PROJECT, CSG_SIDEBAR_EVMASK_CLICK
	},
	/* Real runtime Conversations section header + right "+" action + rows container */
	{
		CSG_SIDEBAR_NODE_CONVERSATIONS_HEADER, CSG_SIDEBAR_NODE_LIST_SCROLL, "div", "conversations-section-header",
		"group/section-header flex items-center justify-between select-none pl-2 py-1 pr-1 bg-sidebar",
		"Conversations",
		7.0f, 257.75f, 16.0f, 26.0f, 0, 0
	},
	{
		CSG_SIDEBAR_NODE_CONVERSATIONS_ADD_BTN, CSG_SIDEBAR_NODE_CONVERSATIONS_HEADER, "button", "conversations-add-button",
		"agy-button agy-button-icon-sm h-5 w-5 shrink-0 rounded-md hover:bg-sidebar-secondary", "",
		15.0f, 263.0f, 17.5f, 17.5f, CSG_SIDEBAR_EV_CONVERSATIONS_ADD, CSG_SIDEBAR_EVMASK_CLICK
	},
	{
		CSG_SIDEBAR_NODE_CONVERSATIONS_ROWS, CSG_SIDEBAR_NODE_LIST_SCROLL, "div", "sidebar-conversations-rows",
		"flex flex-col gap-px", "",
		7.0f, 283.75f, 0.0f, 56.0f, CSG_SIDEBAR_EV_SELECT_ROW, CSG_SIDEBAR_EVMASK_CLICK
	},
	/* Additional parity DOM nodes (dynamic templates carry 0,0,0,0 rects in empty state) */
	{ CSG_SIDEBAR_NODE_ROOT, 0, "div", "sidebar-root", "h-full w-full", "", 0.0f, 0.0f, 1829.0f, 983.0f, 0, 0 },
	{ CSG_SIDEBAR_NODE_DRAG_PLACEHOLDER, CSG_SIDEBAR_NODE_LIST_SCROLL, "div", "sidebar-agent-drag-placeholder", "csg-hidden h-8 rounded-md border border-dashed border-border", "", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_SIDEBAR_NODE_CONV_ARCHIVE_BTN, CSG_SIDEBAR_NODE_CONVERSATIONS_ROWS, "button", "conversation-archive-button", "agy-button agy-button-icon h-6 w-6 shrink-0 rounded-md", "", 0.0f, 0.0f, 0.0f, 0.0f, CSG_SIDEBAR_EV_ARCHIVE_ROW, CSG_SIDEBAR_EVMASK_CLICK },
	{ CSG_SIDEBAR_NODE_CONV_KEBAB_BTN, CSG_SIDEBAR_NODE_CONVERSATIONS_ROWS, "button", "conversation-kebab", "agy-button agy-button-icon h-6 w-6 shrink-0 rounded-md", "", 0.0f, 0.0f, 0.0f, 0.0f, CSG_SIDEBAR_EV_ROW_MORE_OPTIONS, CSG_SIDEBAR_EVMASK_CLICK },
	{ CSG_SIDEBAR_NODE_SCROLL_UNREAD_BADGE, CSG_SIDEBAR_NODE_LIST_SCROLL, "button", "scroll-to-bottom-unread-badge", "csg-hidden absolute bottom-2 right-3 rounded-full bg-primary px-2 py-0.5 text-xs text-primary-foreground", "Unread", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_SIDEBAR_NODE_OVERVIEW_BACKDROP, CSG_SIDEBAR_NODE_OVERVIEW_PANEL_HOST, "div", "overview-panel-overlay-backdrop", "csg-hidden", "", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_SIDEBAR_NODE_OVERVIEW_SENTINEL, CSG_SIDEBAR_NODE_OVERVIEW_PANEL_HOST, "div", "overview-panel-settled-sentinel", "csg-hidden", "", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_SIDEBAR_NODE_OVERVIEW_CARD, CSG_SIDEBAR_NODE_OVERVIEW_PANEL_HOST, "div", "overview-panel-overview-card", "p-3 border-b border-border", "", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_SIDEBAR_NODE_OVERVIEW_TOGGLE, CSG_SIDEBAR_NODE_OVERVIEW_CARD, "button", "overview-panel-overview-toggle", "csg-section-toggle", "Overview", 0.0f, 0.0f, 0.0f, 0.0f, CSG_SIDEBAR_EV_TOGGLE_OVERVIEW, CSG_SIDEBAR_EVMASK_CLICK },
	{ CSG_SIDEBAR_NODE_OVERVIEW_CUSTOMIZE, CSG_SIDEBAR_NODE_OVERVIEW_CARD, "button", "overview-panel-customize-trigger", "csg-icon-btn h-5 w-5", "", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_SIDEBAR_NODE_BATTLE_OVERVIEW_DD, CSG_SIDEBAR_NODE_OVERVIEW_CARD, "div", "battle-overview-dropdown", "csg-hidden", "", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_SIDEBAR_NODE_GITHUB_OVERVIEW_AUTH, CSG_SIDEBAR_NODE_OVERVIEW_CARD, "div", "github-overview-auth-secondary", "csg-hidden", "", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_SIDEBAR_NODE_OVERVIEW_GOALS_BODY, CSG_SIDEBAR_NODE_OVERVIEW_PANEL, "div", "overview-goals-body", "text-xs text-muted-foreground", "Active goals and workspace files", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_SIDEBAR_NODE_NOTIF_BADGE_COLOR_ROW, CSG_SIDEBAR_NODE_CUSTOMIZE_MENU, "div", "sidebar-notification-badge-color-setting-row", "px-2 py-1 text-xs text-muted-foreground flex items-center justify-between", "", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_SIDEBAR_NODE_WS_TRUST_FOLDER, CSG_SIDEBAR_NODE_FOLDER_TRUST_LIST, "li", "workspace-trust-folder", "flex items-center justify-between gap-2", "", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_SIDEBAR_NODE_CFG_BRANCHES_LABEL, CSG_SIDEBAR_NODE_WS_TRUST_FOLDER, "span", "configure-branches-folder-label", "text-muted-foreground", "", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_SIDEBAR_NODE_FOLDER_TRUST_CTRL, CSG_SIDEBAR_NODE_WS_TRUST_FOLDER, "div", "folder-trust-control", "flex items-center gap-1 shrink-0", "", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_SIDEBAR_NODE_FOLDER_TRUST_BADGE, CSG_SIDEBAR_NODE_FOLDER_TRUST_CTRL, "span", "folder-trust-badge", "text-xs text-muted-foreground", "Trusted", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_SIDEBAR_NODE_FOLDER_TRUST_BTN, CSG_SIDEBAR_NODE_FOLDER_TRUST_CTRL, "button", "folder-trust-btn", "csg-menu-item", "Trust", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_SIDEBAR_NODE_FOLDER_UNTRUST_BTN, CSG_SIDEBAR_NODE_FOLDER_TRUST_CTRL, "button", "folder-untrust-btn", "csg-menu-item", "Untrust", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_SIDEBAR_NODE_PROJ_ADD_FOLDER_BTN, CSG_SIDEBAR_NODE_PROJECT_FOLDER_STEP, "button", "project-add-folder-button", "csg-menu-item", "Add Folder", 0.0f, 0.0f, 0.0f, 0.0f, CSG_SIDEBAR_EV_ADD_PROJECT_FOLDER, CSG_SIDEBAR_EVMASK_CLICK },
	{ CSG_SIDEBAR_NODE_DECLARED_PERMS_FOLDER, CSG_SIDEBAR_NODE_PROJECT_FOLDER_STEP, "button", "declared-permissions-arg-folder", "csg-menu-item", "Permissions Folder", 0.0f, 0.0f, 0.0f, 0.0f, CSG_SIDEBAR_EV_ADD_PROJECT_FOLDER, CSG_SIDEBAR_EVMASK_CLICK },
	{ CSG_SIDEBAR_NODE_PROJ_FOLDER_NEXT, CSG_SIDEBAR_NODE_PROJECT_FOLDER_STEP, "button", "project-folder-selection-next", "csg-menu-item", "Next", 0.0f, 0.0f, 0.0f, 0.0f, CSG_SIDEBAR_EV_CONFIRM_NEW_PROJECT, CSG_SIDEBAR_EVMASK_CLICK },
	{ CSG_SIDEBAR_NODE_AGENT_HOVER_TITLE, CSG_SIDEBAR_NODE_AGENT_HOVER_CARD, "div", "sidebar-agent-hover-card-title", "text-sm font-medium", "", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_SIDEBAR_NODE_AGENT_HOVER_STATUS, CSG_SIDEBAR_NODE_AGENT_HOVER_CARD, "div", "sidebar-agent-hover-card-status", "text-xs text-muted-foreground", "", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_SIDEBAR_NODE_AGENT_HOVER_DESC, CSG_SIDEBAR_NODE_AGENT_HOVER_CARD, "div", "sidebar-agent-hover-card-description", "text-xs text-secondary-foreground mt-1", "", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_SIDEBAR_NODE_AGENT_HOVER_BACKLOG, CSG_SIDEBAR_NODE_AGENT_HOVER_CARD, "div", "sidebar-agent-hover-card-backlog", "text-xs text-muted-foreground mt-1", "", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_SIDEBAR_NODE_AGENT_ROW_TRAILING, CSG_SIDEBAR_NODE_LIST_SCROLL, "div", "sidebar-agent-row-trailing", "flex items-center gap-1 shrink-0", "", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_SIDEBAR_NODE_AGENT_SHARED_ICON, CSG_SIDEBAR_NODE_AGENT_ROW_TRAILING, "span", "sidebar-agent-shared-icon", "text-xs text-muted-foreground", "S", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_SIDEBAR_NODE_AGENT_MENTION_BADGE, CSG_SIDEBAR_NODE_AGENT_ROW_TRAILING, "span", "sidebar-agent-mention-badge", "rounded-full bg-primary px-1.5 text-[11px] text-primary-foreground", "", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_SIDEBAR_NODE_AGENT_BACKLOG_BADGE, CSG_SIDEBAR_NODE_AGENT_ROW_TRAILING, "span", "sidebar-agent-backlog-badge", "rounded-full bg-sidebar-secondary px-1.5 text-[11px] text-muted-foreground", "", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_SIDEBAR_NODE_AGENT_PROV_SPINNER, CSG_SIDEBAR_NODE_AGENT_ROW_TRAILING, "span", "sidebar-agent-provisioning-spinner", "text-xs text-muted-foreground", "...", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_SIDEBAR_NODE_PROJECT_CTX_MENU, CSG_SIDEBAR_NODE_SPLIT, "div", "sidebar-project-context-menu", "csg-popover-card", "", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_SIDEBAR_NODE_CONVERSATION_CTX_MENU, CSG_SIDEBAR_NODE_SPLIT, "div", "sidebar-conversation-context-menu", "csg-popover-card", "", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	/* live.css:4000-4160 #agy-sidebar-profile-bar and #agy-account-menu */
	{ CSG_SIDEBAR_NODE_PROFILE_BAR, CSG_SIDEBAR_NODE_FOOTER, "button", "agy-sidebar-profile-bar", "agy-sidebar-profile-bar", "", 7.0f, 940.0f, 12.0f, 36.0f, CSG_SIDEBAR_EV_TOGGLE_PROFILE_MENU, CSG_SIDEBAR_EVMASK_CLICK },
	{ CSG_SIDEBAR_NODE_ACCOUNT_MENU, CSG_SIDEBAR_NODE_FOOTER, "div", "agy-account-menu", "csg-hidden", "", 0.0f, 0.0f, 0.0f, 0.0f, CSG_SIDEBAR_EV_SWITCH_ACCOUNT, CSG_SIDEBAR_EVMASK_CLICK },
	/* Dynamic row and running-spinner template nodes (0,0,0,0 in empty state) */
	{ CSG_SIDEBAR_NODE_CONV_ROW_SIDEBAR, CSG_SIDEBAR_NODE_CONVERSATIONS_ROWS, "div", "conversation-row-sidebar", "relative w-full select-none cursor-pointer flex flex-row justify-between rounded-lg agy-sidebar-row group rounded-[7px] px-2 py-1.5 items-center hover:bg-sidebar-muted", "", 0.0f, 0.0f, 0.0f, 0.0f, CSG_SIDEBAR_EV_SELECT_ROW, CSG_SIDEBAR_EVMASK_CLICK },
	{ CSG_SIDEBAR_NODE_STATUS_LOADING_SPINNER, CSG_SIDEBAR_NODE_CONV_ROW_SIDEBAR, "span", "status-loading-spinner", "grid place-content-center shrink-0 opacity-70", "", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_SIDEBAR_NODE_PROJ_NAME_INPUT, CSG_SIDEBAR_NODE_PROJECT_FOLDER_STEP, "input", "project-folder-name-input", "w-full rounded-md border border-border bg-background px-2 py-1 text-xs text-foreground outline-none", "", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_SIDEBAR_NODE_PROJ_PATH_INPUT, CSG_SIDEBAR_NODE_PROJECT_FOLDER_STEP, "input", "project-folder-path-input", "w-full rounded-md border border-border bg-background px-2 py-1 text-xs text-foreground outline-none", "", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_SIDEBAR_NODE_NEW_CONV_SHORTCUT, CSG_SIDEBAR_NODE_BTN_NEW_CONV, "kbd", "new-conversation-shortcut", "agy-sidebar-shortcut-hint hidden group-hover/sidebar-button:inline-flex", "Ctrl+N", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_SIDEBAR_NODE_SECTION_HEADER, CSG_SIDEBAR_NODE_LIST_SCROLL, "div", "section-header", "", "", 7.0f, 174.0f, 0.0f, 26.0f, 0, 0 },
	{ CSG_SIDEBAR_NODE_SECTION_HOVER_REVEAL, CSG_SIDEBAR_NODE_PROJECTS_HEADER, "span", "section-hover-reveal", "flex items-center gap-1 opacity-0 group-hover/section-header:opacity-100", "", 15.0f, 179.25f, 17.5f, 17.5f, 0, 0 },
	{ CSG_SIDEBAR_NODE_STATUS_TASK_RUNNING, CSG_SIDEBAR_NODE_CONV_ROW_SIDEBAR, "svg", "status-task-running", "shrink-0 opacity-70", "", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_SIDEBAR_NODE_CUSTOMIZE_GROUP_BY, CSG_SIDEBAR_NODE_CUSTOMIZE_MENU, "div", "customize-group-by", "flex flex-col gap-0.5", "", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_SIDEBAR_NODE_CUSTOMIZE_SORT_BY, CSG_SIDEBAR_NODE_CUSTOMIZE_MENU, "div", "customize-sort-by", "flex flex-col gap-0.5", "", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_SIDEBAR_NODE_CUSTOMIZE_FILTERS, CSG_SIDEBAR_NODE_CUSTOMIZE_MENU, "div", "customize-filters", "flex flex-col gap-0.5", "", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_SIDEBAR_NODE_CUSTOMIZE_ARCHIVED_ONLY, CSG_SIDEBAR_NODE_CUSTOMIZE_MENU, "button", "customize-archived-only", "flex w-full items-center justify-between rounded-md px-2 py-1.5 text-sm", "Archived only", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_SIDEBAR_NODE_CUSTOMIZE_ADVANCED, CSG_SIDEBAR_NODE_CUSTOMIZE_MENU, "div", "customize-advanced", "flex flex-col gap-0.5", "", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_SIDEBAR_NODE_CSG_PINNED_SECTION, CSG_SIDEBAR_NODE_LIST_SCROLL, "div", "csg-pinned-section", "flex flex-col gap-px", "", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_SIDEBAR_NODE_PINNED_SECTION, CSG_SIDEBAR_NODE_LIST_SCROLL, "div", "pinned-section", "flex flex-col gap-px", "", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_SIDEBAR_NODE_CSG_PINNED_LIST, CSG_SIDEBAR_NODE_LIST_SCROLL, "div", "csg-pinned-list", "flex flex-col gap-px", "", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 }
};

/*
 * Resolved CSS custom properties from parity/css/custom_properties.json (Stock Dark).
 * Matches @ui-shell's 41 tokens verbatim for cross-surface consistency.
 */
static const csg_uikit_token_t k_sidebar_tokens[] = {
	{ "--background",              "#070708" },
	{ "--color-background",        "#070708" },
	{ "--foreground",              "#FFFFFF" },
	{ "--primary",                 "#2F71E3" },
	{ "--primary-foreground",      "#FFFFFF" },
	{ "--secondary",               "rgb(255 255 255 / 0.075)" },
	{ "--secondary-foreground",    "#BCBDC6" },
	{ "--muted",                   "rgb(255 255 255 / 0.042)" },
	{ "--muted-foreground",        "#87888F" },
	{ "--placeholder",             "#636470" },
	{ "--border",                  "rgb(255 255 255 / 0.06)" },
	{ "--card",                    "#131317" },
	{ "--card-border",             "rgb(255 255 255 / 0.08)" },
	{ "--sidebar",                 "#111114" },
	{ "--color-sidebar",           "#111114" },
	{ "--sidebar-secondary",       "rgb(255 255 255 / 0.09)" },
	{ "--sidebar-muted",           "rgb(255 255 255 / 0.048)" },
	{ "--shell",                   "#111114" },
	{ "--glass",                   "#131317" },
	{ "--glass-border",            "rgb(255 255 255 / 0.085)" },
	{ "--glass-highlight",         "rgb(255 255 255 / 0.085)" },
	{ "--cta",                     "#007acc" },
	{ "--cta-foreground",          "#ffffff" },
	{ "--scrim",                   "rgb(0 0 0 / 0.64)" },
	{ "--error",                   "#de5555" },
	{ "--warning",                 "#f3c949" },
	{ "--link",                    "#6a9fcb" },
	{ "--success",                 "#7aae66" },
	{ "--ease-expo-out",           "cubic-bezier(0.16, 1, 0.3, 1)" },
	{ "--ease-cubic-out",          "cubic-bezier(0.23, 1, 0.32, 1)" },
	{ "--font-sans",               "\"Google Sans Flex\", \"Google Sans\", system-ui, -apple-system, BlinkMacSystemFont, \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif" },
	{ "--font-weight-light",       "250" },
	{ "--font-weight-normal",      "350" },
	{ "--font-weight-medium",      "450" },
	{ "--font-weight-semibold",    "550" },
	{ "--font-weight-bold",        "650" },
	{ "--font-weight-black",       "850" },
	{ "--sidebar-width",           "min(256px, max(0px, 100vw - 309px))" },
	{ "--aux-pane-width",          "0px" },
	{ "--max-conversation-width",  "48rem" },
	{ "--max-artifact-width",      "56rem" }
};

static const csg_uikit_event_binding_t k_sidebar_events[] = {
	{ CSG_SIDEBAR_EV_TOGGLE_SIDEBAR,     "click", "sidebar.toggle" },
	{ CSG_SIDEBAR_EV_OPEN_SEARCH,        "click", "sidebar.open_search" },
	{ CSG_SIDEBAR_EV_NEW_CONVERSATION,   "click", "sidebar.new_conversation" },
	{ CSG_SIDEBAR_EV_NAV_AUTOMATIONS,    "click", "sidebar.nav_automations" },
	{ CSG_SIDEBAR_EV_NAV_PLUGINS,        "click", "sidebar.nav_plugins" },
	{ CSG_SIDEBAR_EV_TOGGLE_PINNED,      "click", "sidebar.toggle_pinned" },
	{ CSG_SIDEBAR_EV_PINNED_ACTIONS,     "click", "sidebar.pinned_actions" },
	{ CSG_SIDEBAR_EV_CUSTOMIZE_MENU,     "click", "sidebar.customize_menu" },
	{ CSG_SIDEBAR_EV_TOGGLE_UNREAD,      "click", "sidebar.toggle_unread" },
	{ CSG_SIDEBAR_EV_ADD_PROJECT,        "click", "sidebar.add_project" },
	{ CSG_SIDEBAR_EV_SELECT_ROW,         "click", "sidebar.select_row" },
	{ CSG_SIDEBAR_EV_ARCHIVE_ROW,        "click", "sidebar.archive_row" },
	{ CSG_SIDEBAR_EV_ROW_MORE_OPTIONS,   "click", "sidebar.row_more_options" },
	{ CSG_SIDEBAR_EV_OPEN_SETTINGS,      "click", "sidebar.open_settings" },
	{ CSG_SIDEBAR_EV_RESIZE_SASH,        "click", "sidebar.resize_sash" },
	{ CSG_SIDEBAR_EV_TOGGLE_AUX_SIDEBAR, "click", "sidebar.toggle_aux_sidebar" },
	{ CSG_SIDEBAR_EV_SORT_LAST_UPDATED,  "click", "sidebar.sort_last_updated" },
	{ CSG_SIDEBAR_EV_SORT_LAST_PROMPT,   "click", "sidebar.sort_last_prompt" },
	{ CSG_SIDEBAR_EV_SORT_CUSTOM,        "click", "sidebar.sort_custom" },
	{ CSG_SIDEBAR_EV_FILTER_ACTIVITY,    "click", "sidebar.filter_last_activity" },
	{ CSG_SIDEBAR_EV_TOGGLE_AGENTS_SHOW, "click", "sidebar.toggle_agents_show" },
	{ CSG_SIDEBAR_EV_MANAGE_AGENTS,      "click", "sidebar.manage_agents" },
	{ CSG_SIDEBAR_EV_DISMISS_OVERLAY,    "click", "sidebar.dismiss_overlay" },
	{ CSG_SIDEBAR_EV_TOGGLE_OVERVIEW,    "click", "sidebar.toggle_overview" },
	{ CSG_SIDEBAR_EV_SELECT_PROJECT,     "click", "sidebar.select_project" },
	{ CSG_SIDEBAR_EV_CONVERSATIONS_ADD,  "click", "sidebar.conversations_add" },
	{ CSG_SIDEBAR_EV_TOGGLE_PROFILE_MENU,"click", "sidebar.toggle_profile_menu" },
	{ CSG_SIDEBAR_EV_SWITCH_ACCOUNT,     "click", "sidebar.switch_account" },
	{ CSG_SIDEBAR_EV_ADD_PROJECT_FOLDER, "click", "sidebar.add_project_folder" },
	{ CSG_SIDEBAR_EV_CONFIRM_NEW_PROJECT,"click", "sidebar.confirm_new_project" }
};

/* No hardcoded projects or conversations; populated dynamically from runtime state */

/* Complete 62-row parity table for shell-sidebar-0001..shell-sidebar-0062 */
static const csg_sidebar_parity_row_t k_sidebar_parity_rows[62] = {
	{ "shell-sidebar-0001", "Pinned", "parity/dom/controls.json", "index 1 (58x16 at 45,181)", CSG_SIDEBAR_SRC_CAPTURED_DOM },
	{ "shell-sidebar-0002", "Pinned Actions", "parity/dom/controls.json", "index 2 (20x20 at 210,181)", CSG_SIDEBAR_SRC_CAPTURED_DOM },
	{ "shell-sidebar-0003", "Customize Sidebar", "parity/dom/controls.json", "index 3 (20x20 at 234,181)", CSG_SIDEBAR_SRC_CAPTURED_DOM },
	{ "shell-sidebar-0004", "Unread", "parity/dom/controls.json", "index 30 (60x16 at 46,648)", CSG_SIDEBAR_SRC_CAPTURED_DOM },
	{ "shell-sidebar-0005", "Toggle Sidebar", "parity/dom/controls.json", "index 83 (28x28 at 114,20)", CSG_SIDEBAR_SRC_CAPTURED_DOM },
	{ "shell-sidebar-0006", "battle-overview-dropdown", "parity/reverse/bundles/main.js", "L22024", CSG_SIDEBAR_SRC_BUNDLE_MAIN },
	{ "shell-sidebar-0007", "bottom-terminal-panel-sidebar", "parity/reverse/bundles/main.js", "L22921", CSG_SIDEBAR_SRC_BUNDLE_MAIN },
	{ "shell-sidebar-0008", "configure-branches-folder-label", "parity/reverse/bundles/main.js", "L20618", CSG_SIDEBAR_SRC_BUNDLE_MAIN },
	{ "shell-sidebar-0009", "customize-sidebar-button", "parity/reverse/bundles/main.js", "L22609", CSG_SIDEBAR_SRC_CAPTURED_DOM },
	{ "shell-sidebar-0010", "customize-sidebar-menu", "parity/reverse/bundles/main.js", "L22614", CSG_SIDEBAR_SRC_BUNDLE_MAIN },
	{ "shell-sidebar-0011", "declared-permissions-arg-folder", "parity/reverse/bundles/main.js", "L18083", CSG_SIDEBAR_SRC_BUNDLE_MAIN },
	{ "shell-sidebar-0012", "filter-last-activity", "parity/reverse/bundles/main.js", "L22598", CSG_SIDEBAR_SRC_BUNDLE_MAIN },
	{ "shell-sidebar-0013", "folder-sort-option-custom", "parity/reverse/bundles/main.js", "L22538", CSG_SIDEBAR_SRC_BUNDLE_MAIN },
	{ "shell-sidebar-0014", "folder-sort-option-last_updated", "parity/reverse/bundles/main.js", "L22537", CSG_SIDEBAR_SRC_BUNDLE_MAIN },
	{ "shell-sidebar-0015", "folder-sort-option-last_user_prompt", "parity/reverse/bundles/main.js", "L22538", CSG_SIDEBAR_SRC_BUNDLE_MAIN },
	{ "shell-sidebar-0016", "folder-trust-badge", "parity/reverse/bundles/main.js", "L15679", CSG_SIDEBAR_SRC_BUNDLE_MAIN },
	{ "shell-sidebar-0017", "folder-trust-btn", "parity/reverse/bundles/main.js", "L15680", CSG_SIDEBAR_SRC_BUNDLE_MAIN },
	{ "shell-sidebar-0018", "folder-trust-control", "parity/reverse/bundles/main.js", "L15678", CSG_SIDEBAR_SRC_BUNDLE_MAIN },
	{ "shell-sidebar-0019", "folder-untrust-btn", "parity/reverse/bundles/main.js", "L15680", CSG_SIDEBAR_SRC_BUNDLE_MAIN },
	{ "shell-sidebar-0020", "github-overview-auth-secondary", "parity/reverse/bundles/main.js", "L29521", CSG_SIDEBAR_SRC_BUNDLE_MAIN },
	{ "shell-sidebar-0021", "in-tab-sidebar-overlay", "parity/reverse/bundles/main.js", "L18874", CSG_SIDEBAR_SRC_BUNDLE_MAIN },
	{ "shell-sidebar-0022", "in-tab-sidebar-scrim", "parity/reverse/bundles/main.js", "L18874", CSG_SIDEBAR_SRC_BUNDLE_MAIN },
	{ "shell-sidebar-0023", "overview-goals-body", "parity/reverse/bundles/main.js", "L21834", CSG_SIDEBAR_SRC_BUNDLE_MAIN },
	{ "shell-sidebar-0024", "overview-panel", "parity/reverse/bundles/main.js", "L21835", CSG_SIDEBAR_SRC_BUNDLE_MAIN },
	{ "shell-sidebar-0025", "overview-panel-customize-trigger", "parity/reverse/bundles/main.js", "L21995", CSG_SIDEBAR_SRC_BUNDLE_MAIN },
	{ "shell-sidebar-0026", "overview-panel-host", "parity/reverse/bundles/main.js", "L22015", CSG_SIDEBAR_SRC_BUNDLE_MAIN },
	{ "shell-sidebar-0027", "overview-panel-overlay-backdrop", "parity/reverse/bundles/main.js", "L23415", CSG_SIDEBAR_SRC_BUNDLE_MAIN },
	{ "shell-sidebar-0028", "overview-panel-overview-card", "parity/reverse/bundles/main.js", "L22016", CSG_SIDEBAR_SRC_BUNDLE_MAIN },
	{ "shell-sidebar-0029", "overview-panel-overview-toggle", "parity/reverse/bundles/main.js", "L22017", CSG_SIDEBAR_SRC_BUNDLE_MAIN },
	{ "shell-sidebar-0030", "overview-panel-settled-sentinel", "parity/reverse/bundles/main.js", "L23415", CSG_SIDEBAR_SRC_BUNDLE_MAIN },
	{ "shell-sidebar-0031", "project-add-folder-button", "parity/reverse/bundles/main.js", "L15693", CSG_SIDEBAR_SRC_BUNDLE_MAIN },
	{ "shell-sidebar-0032", "project-folder-selection-next", "parity/reverse/bundles/main.js", "L22509", CSG_SIDEBAR_SRC_BUNDLE_MAIN },
	{ "shell-sidebar-0033", "project-folder-selection-step", "parity/reverse/bundles/main.js", "L22505", CSG_SIDEBAR_SRC_BUNDLE_MAIN },
	{ "shell-sidebar-0034", "scroll-to-bottom-unread-badge", "parity/reverse/bundles/main.js", "L6347", CSG_SIDEBAR_SRC_BUNDLE_MAIN },
	{ "shell-sidebar-0035", "sidebar-add-project-button", "parity/reverse/bundles/main.js", "L22558", CSG_SIDEBAR_SRC_CAPTURED_DOM },
	{ "shell-sidebar-0036", "sidebar-agent-backlog-badge", "parity/reverse/bundles/main.js", "L20227", CSG_SIDEBAR_SRC_BUNDLE_MAIN },
	{ "shell-sidebar-0037", "sidebar-agent-drag-overlay", "parity/reverse/bundles/main.js", "L22644", CSG_SIDEBAR_SRC_BUNDLE_MAIN },
	{ "shell-sidebar-0038", "sidebar-agent-drag-placeholder", "parity/reverse/bundles/main.js", "L20264", CSG_SIDEBAR_SRC_BUNDLE_MAIN },
	{ "shell-sidebar-0039", "sidebar-agent-hover-card", "parity/reverse/bundles/main.js", "L20215", CSG_SIDEBAR_SRC_BUNDLE_MAIN },
	{ "shell-sidebar-0040", "sidebar-agent-hover-card-backlog", "parity/reverse/bundles/main.js", "L20217", CSG_SIDEBAR_SRC_BUNDLE_MAIN },
	{ "shell-sidebar-0041", "sidebar-agent-hover-card-description", "parity/reverse/bundles/main.js", "L20216", CSG_SIDEBAR_SRC_BUNDLE_MAIN },
	{ "shell-sidebar-0042", "sidebar-agent-hover-card-status", "parity/reverse/bundles/main.js", "L20216", CSG_SIDEBAR_SRC_BUNDLE_MAIN },
	{ "shell-sidebar-0043", "sidebar-agent-hover-card-title", "parity/reverse/bundles/main.js", "L20215", CSG_SIDEBAR_SRC_BUNDLE_MAIN },
	{ "shell-sidebar-0044", "sidebar-agent-mention-badge", "parity/reverse/bundles/main.js", "L20220", CSG_SIDEBAR_SRC_BUNDLE_MAIN },
	{ "shell-sidebar-0045", "sidebar-agent-provisioning-spinner", "parity/reverse/bundles/main.js", "L20227", CSG_SIDEBAR_SRC_BUNDLE_MAIN },
	{ "shell-sidebar-0046", "sidebar-agent-row-trailing", "parity/reverse/bundles/main.js", "L20232", CSG_SIDEBAR_SRC_BUNDLE_MAIN },
	{ "shell-sidebar-0047", "sidebar-agent-shared-icon", "parity/reverse/bundles/main.js", "L20232", CSG_SIDEBAR_SRC_BUNDLE_MAIN },
	{ "shell-sidebar-0048", "sidebar-agents-manage-action", "parity/reverse/bundles/main.js", "L20267", CSG_SIDEBAR_SRC_BUNDLE_MAIN },
	{ "shell-sidebar-0049", "sidebar-agents-show-item", "parity/reverse/bundles/main.js", "L22585", CSG_SIDEBAR_SRC_BUNDLE_MAIN },
	{ "shell-sidebar-0050", "sidebar-drop-preview", "parity/reverse/bundles/main.js", "L20264", CSG_SIDEBAR_SRC_BUNDLE_MAIN },
	{ "shell-sidebar-0051", "sidebar-list-skeleton", "parity/reverse/bundles/main.js", "L22502", CSG_SIDEBAR_SRC_BUNDLE_MAIN },
	{ "shell-sidebar-0052", "sidebar-navigation-items", "parity/reverse/bundles/main.js", "L22876", CSG_SIDEBAR_SRC_CAPTURED_DOM },
	{ "shell-sidebar-0053", "sidebar-notification-badge-color-setting-row", "parity/reverse/bundles/main.js", "L27793", CSG_SIDEBAR_SRC_BUNDLE_MAIN },
	{ "shell-sidebar-0054", "sidebar-peek-hot-zone", "parity/reverse/bundles/main.js", "L23595", CSG_SIDEBAR_SRC_BUNDLE_MAIN },
	{ "shell-sidebar-0055", "sidebar-popover-backdrop", "parity/reverse/bundles/main.js", "L23594", CSG_SIDEBAR_SRC_BUNDLE_MAIN },
	{ "shell-sidebar-0056", "sidebar-row-shortcut-badge", "parity/reverse/bundles/main.js", "L20197", CSG_SIDEBAR_SRC_BUNDLE_MAIN },
	{ "shell-sidebar-0057", "sidebar-section-highlight", "parity/reverse/bundles/main.js", "L20270", CSG_SIDEBAR_SRC_BUNDLE_MAIN },
	{ "shell-sidebar-0058", "sidebar-wsl-label", "parity/reverse/bundles/main.js", "L22862", CSG_SIDEBAR_SRC_BUNDLE_MAIN },
	{ "shell-sidebar-0059", "status-unread-dot", "parity/reverse/bundles/main.js", "L17069", CSG_SIDEBAR_SRC_CAPTURED_DOM },
	{ "shell-sidebar-0060", "tab-file-tree-sidebar", "parity/reverse/bundles/main.js", "L23144", CSG_SIDEBAR_SRC_BUNDLE_MAIN },
	{ "shell-sidebar-0061", "workspace-trust-folder", "parity/reverse/bundles/main.js", "L19572", CSG_SIDEBAR_SRC_BUNDLE_MAIN },
	{ "shell-sidebar-0062", "workspace-trust-folder-list", "parity/reverse/bundles/main.js", "L19572", CSG_SIDEBAR_SRC_BUNDLE_MAIN }
};

static const csg_uikit_surface_t k_sidebar_surface = {
	"sidebar",
	k_sidebar_nodes,
	sizeof(k_sidebar_nodes) / sizeof(k_sidebar_nodes[0]),
	k_sidebar_tokens,
	sizeof(k_sidebar_tokens) / sizeof(k_sidebar_tokens[0]),
	k_sidebar_events,
	sizeof(k_sidebar_events) / sizeof(k_sidebar_events[0])
};

const csg_uikit_surface_t *csg_uikit_sidebar_surface(void) {
	return &k_sidebar_surface;
}

const csg_uikit_node_t *csg_uikit_sidebar_find_node(uint16_t id) {
	for (size_t i = 0; i < k_sidebar_surface.node_count; i++) {
		if (k_sidebar_nodes[i].id == id) {
			return &k_sidebar_nodes[i];
		}
	}
	return NULL;
}

const char *csg_uikit_sidebar_find_token(const char *css_var) {
	if (!css_var) return NULL;
	for (size_t i = 0; i < k_sidebar_surface.token_count; i++) {
		if (strcmp(k_sidebar_tokens[i].css_var, css_var) == 0) {
			return k_sidebar_tokens[i].value;
		}
	}
	return NULL;
}

const csg_sidebar_row_t *csg_uikit_sidebar_rows(size_t *out_count) {
	if (out_count) {
		*out_count = 0u;
	}
	return NULL;
}

const csg_sidebar_project_t *csg_uikit_sidebar_projects(size_t *out_count) {
	if (out_count) {
		*out_count = 0u;
	}
	return NULL;
}

const csg_sidebar_parity_row_t *csg_uikit_sidebar_parity_rows(size_t *out_count) {
	if (out_count) {
		*out_count = sizeof(k_sidebar_parity_rows) / sizeof(k_sidebar_parity_rows[0]);
	}
	return k_sidebar_parity_rows;
}
