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
		"sr-only", "Darkmatter",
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

/* Verbatim Material Symbols weight-300 SVGs from parity/dom/live_rip/sidebar.html */
static const csg_sidebar_icon_t k_sidebar_icons[] = {
	{
		"add", "0 -960 960 960",
		"M450-450H250q-12.75,0-21.37-8.63T220-480.01t8.62-21.37T250-510H450V-710q0-12.75 8.63-21.37T480.01-740t21.37,8.62T510-710v200H710q12.75,0 21.37,8.63T740-479.99t-8.62,21.37T710-450H510v200q0,12.75-8.63,21.37T479.99-220t-21.37-8.62T450-250V-450Z",
		NULL, 16u, 0u
	},
	{
		"schedule", "0 -960 960 960",
		"M510-492.15V-650q0-12.75-8.63-21.37T479.99-680t-21.37,8.62T450-650v167.08q0,7.06 2.62,13.69T460.85-457l137,137q8.31,8.31 20.88,8.5T640-320t8.69-21.08T640-362.15l-130-130ZM480.07-100q-78.84,0-148.2-29.92T211.18-211.13T129.93-331.76T100-479.93t29.92-148.2t81.21-120.68t120.63-81.25T479.93-860t148.2,29.92t120.68,81.21t81.25,120.63T860-480.07t-29.92,148.2T748.87-211.18T628.24-129.93T480.07-100ZM480-480Zm0,320q133,0 226.5-93.5T800-480T706.5-706.5T480-800T253.5-706.5T160-480t93.5,226.5T480-160Z",
		NULL, 16u, 0u
	},
	{
		"plugins", "0 -960 960 960",
		"M166.15-530q-15.37,0-25.76-10.39T130-566.15V-793.85q0-15.37 10.39-25.76T166.15-830H393.85q15.37,0 25.76,10.39T430-793.85v227.69q0,15.37-10.39,25.76T393.85-530H166.15ZM190-770v180V-770ZM566.15-530q-15.37,0-25.76-10.39T530-566.15V-793.85q0-15.37 10.39-25.76T566.15-830H793.85q15.37,0 25.76,10.39T830-793.85v227.69q0,15.37-10.39,25.76T793.85-530H566.15ZM590-770v180V-770ZM166.15-130q-15.37,0-25.76-10.39T130-166.15V-393.85q0-15.37 10.39-25.76T166.15-430H393.85q15.37,0 25.76,10.39T430-393.85v227.69q0,15.37-10.39,25.76T393.85-130H166.15ZM190-370v180V-370ZM679.99-130q-12.76,0-21.37-8.62T650-160v-90H559q-12.38,0-20.69-8.63T530-280.01t8.62-21.37T560-310h90v-91q0-12.38 8.63-20.69T680.01-430t21.37,8.62T710-400v90h91q12.38,0 20.69,8.63T830-279.99t-8.62,21.37T800-250H710v91q0,12.38-8.63,20.69T679.99-130ZM590-770v180H770V-770H590Zm-400,0v180H370V-770H190Zm0,400v180H370V-370H190Z",
		NULL, 16u, 0u
	},
	{
		"chevronDown", "0 -960 960 960",
		"M466.54-375.23q-6.23-2.31-11.85-7.92L274.92-562.92q-8.31-8.31-8.5-20.88t8.5-21.27T296-613.77t21.08,8.69L480-442.15L642.92-605.08q8.31-8.31 20.88-8.5t21.27,8.5T693.77-584t-8.69,21.08L505.31-383.15q-5.62,5.62-11.85,7.92T480-372.92t-13.46-2.31Z",
		NULL, 12u, 0u
	},
	{
		"moreVert", "0 -960 960 960",
		"M480-189.23q-24.75,0-42.37-17.62T420-249.23t17.62-42.37T480-309.23t42.37,17.62T540-249.23t-17.62,42.37T480-189.23ZM480-420q-24.75,0-42.37-17.62T420-480t17.62-42.37T480-540t42.37,17.62T540-480t-17.62,42.37T480-420Zm0-230.77q-24.75,0-42.37-17.62T420-710.77t17.62-42.37T480-770.77t42.37,17.62T540-710.77t-17.62,42.37T480-650.77Z",
		NULL, 16u, 0u
	},
	{
		"tune", "0 -960 960 960",
		"M458.62-138.63Q450-147.25 450-160V-320q0-12.75 8.63-21.37T480.01-350t21.37,8.62T510-320v50H800q12.75,0 21.37,8.63T830-239.99t-8.62,21.37T800-210H510v50q0,12.75-8.63,21.37T479.99-130t-21.37-8.62ZM160-210q-12.75,0-21.37-8.63T130-240.01t8.62-21.37T160-270H320q12.75,0 21.37,8.63T350-239.99t-8.62,21.37T320-210H160ZM298.62-378.63Q290-387.25 290-400v-50H160q-12.75,0-21.37-8.63T130-480.01t8.62-21.37T160-510H290v-50q0-12.75 8.63-21.37T320.01-590t21.37,8.62T350-560v160q0,12.75-8.63,21.37T319.99-370t-21.37-8.62ZM480-450q-12.75,0-21.37-8.63T450-480.01t8.62-21.37T480-510H800q12.75,0 21.37,8.63T830-479.99t-8.62,21.37T800-450H480ZM618.62-618.63Q610-627.25 610-640V-800q0-12.75 8.63-21.37T640.01-830t21.37,8.62T670-800v50H800q12.75,0 21.37,8.63T830-719.99t-8.62,21.37T800-690H670v50q0,12.75-8.63,21.37T639.99-610t-21.37-8.62ZM160-690q-12.75,0-21.37-8.63T130-720.01t8.62-21.37T160-750H480q12.75,0 21.37,8.63T510-719.99t-8.62,21.37T480-690H160Z",
		NULL, 16u, 0u
	},
	{
		"archive", "0 -960 960 960",
		"M480-256.16L626.15-402.31L584-444.46l-74,74v-178H450v178l-74-74l-42.15,42.15L480-256.16ZM200-643.85v431.54q0,5.39 3.46,8.85t8.85,3.46H747.69q5.39,0 8.85-3.46t3.46-8.85V-643.85H200ZM215.39-140q-29.92,0-52.65-22.73T140-215.39V-679.77q0-12.85 4.12-24.5t12.35-21.5l56.15-67.92q9.85-12.85 24.62-19.58T268.46-820h422.3q16.46,0 31.42,6.73T747-793.69L803.54-725q8.23,9.85 12.35,21.69T820-678.61v463.23q0,29.92-22.73,52.65T744.61-140H215.39Zm0.23-563.84H744l-43.62-51.92q-1.92-1.92-4.42-3.08T690.77-760H268.85q-2.69,0-5.19,1.15t-4.42,3.08l-43.62,51.92ZM480-421.92Z",
		NULL, 16u, 0u
	},
	{
		"settings", "0 -960 960 960",
		"M435.69-100q-20.46,0-35.35-13.58T382.23-147l-9.77-74.85q-16.08-5.38-32.96-15.08t-30.19-20.77L240-228.23q-18.85,8.31-37.88,1.62t-29.58-24.31l-45.08-78.15q-10.54-17.61-6.08-37.27t20.46-32.42l59.92-45q-1.38-8.92-1.96-17.92t-0.58-17.92q0-8.54 0.58-17.35t1.96-19.27l-59.92-45q-16-12.77-20.27-32.61t6.27-37.46l44.69-77q10.54-17.23 29.58-24.11T240-731l68.92,29.08q14.46-11.46 30.89-20.96t32.27-15.27L382.23-813q3.23-19.85 18.11-33.42T435.69-860h88.61q20.46,0 35.35,13.58T577.77-813l9.77,75.23q18,6.54 32.58,15.27t29.42,20.58L720.39-731q18.85-8.31 37.88-1.42t29.58,24.11l44.69,77.38q10.54,17.61 6.08,37.27t-20.46,32.42l-61.46,46.15q2.15,9.69 2.35,18.12T759.23-480q0,8.15-0.38,16.58t-2.77,19.27l60.31,45.39q16,12.77 20.65,32.42t-5.88,37.27l-45.31,77.77Q775.31-233.69 756.08-227T718-228.62l-68.46-29.46q-14.85,11.85-30.31,20.96t-31.69,14.88L577.77-147q-3.23,19.85-18.11,33.42T524.31-100H435.69ZM440-160h78.62L533-267.15q30.62-8 55.96-22.73t48.88-37.88L737.23-286l39.38-68l-86.77-65.38q5-15.54 6.81-30.46T698.46-480q0-15.62-1.81-30.15t-6.81-29.69L777.38-606L738-674L637.46-631.62q-20.08-21.46-48.12-37.92t-56.73-23.31L520-800H440.62L427.38-693.23q-30.62,7.23-56.54,22.15t-49.46,38.46L222-674l-39.38,68L269-541.62q-5,14.23-7,29.62t-2,32.38Q260-464 262-449t6.62,29.62l-86,65.38L222-286l99-42q22.77,23.38 48.69,38.31T427-266.77L440-160Zm40.46-200q49.92,0 84.96-35.04T600.46-480t-35.04-84.96T480.46-600q-50.54,0-85.27,35.04T360.46-480t34.73,84.96T480.46-360ZM480-480Z",
		NULL, 16u, 0u
	},
	{
		"leftPanel", "0 -960 960 960",
		"M212.31-140q-29.92,0-51.11-21.19T140-212.31V-747.69q0-29.92 21.19-51.11T212.31-820H747.69q29.92,0 51.11,21.19T820-747.69v535.38q0,29.92-21.19,51.11T747.69-140H212.31ZM380-200H747.69q4.62,0 8.46-3.85t3.85-8.46V-747.69q0-4.62-3.85-8.46T747.69-760H380v560Z",
		NULL, 18u, 0u
	},
	{
		"search", "0 -960 960 960",
		"M380.77-335.39q-102.46,0-173.54-71.08T136.16-580t71.08-173.54t173.54-71.08t173.54,71.08T625.38-580q0,42.85-14.38,81.85t-38.38,67.85L802.77-200.15q8.31,8.31 8.5,20.88T802.77-158t-21.08,8.69T760.62-158L530.46-388.16q-30,24.77-69,38.77t-80.69,14Zm0-60q77.31,0 130.96-53.65T565.39-580T511.73-710.96T380.77-764.62T249.81-710.96T196.15-580t53.65,130.96t130.96,53.65Z",
		NULL, 18u, 0u
	},
	{
		"rightPanel", "0 -960 960 960",
		"M212.31-140q-29.92,0-51.11-21.19T140-212.31V-747.69q0-29.92 21.19-51.11T212.31-820H747.69q29.92,0 51.11,21.19T820-747.69v535.38q0,29.92-21.19,51.11T747.69-140H212.31ZM640-200H747.69q4.62,0 8.46,0t3.85,0V-747.69q0-4.62-3.85-8.46T747.69-760H640v560Zm-60,0V-760H212.31q-4.62,0-8.46,3.85T200-747.69v535.38q0,4.62 3.85,8.46t8.46,3.85H580Zm60,0H747.69q4.62,0 8.46,0t3.85,0t-3.85,0t-8.46,0H640Z",
		NULL, 18u, 0u
	},
	{
		"folder", "0 -960 960 960",
		"M172.31-180Q142-180 121-201t-21-51.31V-707.69Q100-738 121-759t51.31-21H391.92l80,80H787.69Q818-700 839-679t21,51.31v375.38Q860-222 839-201t-51.31,21H172.31Zm0-60H787.69q5.39,0 8.85-3.46t3.46-8.85V-627.69q0-5.39-3.46-8.85T787.69-640H447.38l-80-80H172.31q-5.39,0-8.85,3.46T160-707.69v455.38q0,5.39 3.46,8.85t8.85,3.46ZM160-240q0,0 0-3.46t0-8.85V-707.69q0-5.39 0-8.85t0-3.46v80q0,0 0,3.46t0,8.85v375.38q0,5.39 0,8.85t0,3.46Z",
		NULL, 14u, 0u
	},
	{
		"folderOpen", "0 -960 960 960",
		"M170-180q-29.15,0-49.58-20.42T100-250V-707.69q0-29.15 21.58-50.73T172.31-780H391.92l80,80H787.69q26.85,0 46.31,17.35T856.54-640H447.38l-80-80H172.31q-5.39,0-8.85,3.46T160-707.69v455.38q0,4.23 2.12,6.92t5.58,4.62L261-552.31H927.31L830.46-229.69q-6.85,22.54-25.65,36.11T763.08-180H170Zm60.54-60H770.77l75.46-252.31H306L230.54-240Zm0,0L306-492.31L230.54-240ZM160-640v-67.69q0-5.39 0-8.85t0-3.46v80Z",
		NULL, 14u, 0u
	},
	{
		"createFolder", "0 0 24 24",
		"M4 18V6V10.3672V10V18ZM4.30775 19.5C3.80258 19.5 3.375 19.325 3.025 18.975C2.675 18.625 2.5 18.1974 2.5 17.6922V6.30775C2.5 5.80258 2.675 5.375 3.025 5.025C3.375 4.675 3.80258 4.5 4.30775 4.5H9.05C9.291 4.5 9.52275 4.54683 9.74525 4.6405C9.96758 4.734 10.1608 4.86283 10.325 5.027L11.798 6.5H19.6923C20.1974 6.5 20.625 6.675 20.975 7.025C21.325 7.375 21.5 7.80258 21.5 8.30775V10.3172C21.5 10.5301 21.4282 10.7083 21.2845 10.852C21.141 10.9955 20.9628 11.0672 20.75 11.0672C20.5372 11.0672 20.359 10.9955 20.2155 10.852C20.0718 10.7083 20 10.5301 20 10.3172V8.30775C20 8.21792 19.9712 8.14417 19.9135 8.0865C19.8558 8.02883 19.7821 8 19.6923 8H11.1845L9.1845 6H4.30775C4.21792 6 4.14417 6.02883 4.0865 6.0865C4.02883 6.14417 4 6.21792 4 6.30775V17.6922C4 17.7821 4.02883 17.8558 4.0865 17.9135C4.14417 17.9712 4.21792 18 4.30775 18H11.3942C11.6071 18 11.7853 18.0718 11.9288 18.2155C12.0724 18.359 12.1442 18.5372 12.1442 18.75C12.1442 18.9628 12.0724 19.141 11.9288 19.2845C11.7853 19.4282 11.6071 19.5 11.3942 19.5H4.30775Z",
		"M17.5 20V17.75H15.25C15.0372 17.75 14.859 17.6782 14.7155 17.5345C14.5718 17.391 14.5 17.2128 14.5 17C14.5 16.7872 14.5718 16.609 14.7155 16.4655C14.859 16.3218 15.0372 16.25 15.25 16.25H17.5V14C17.5 13.7872 17.5718 13.609 17.7155 13.4655C17.859 13.3218 18.0372 13.25 18.25 13.25C18.4628 13.25 18.641 13.3218 18.7845 13.4655C18.9282 13.609 19 13.7872 19 14V16.25H21.25C21.4628 16.25 21.641 16.3218 21.7845 16.4655C21.9282 16.609 22 16.7872 22 17C22 17.2128 21.9282 17.391 21.7845 17.5345C21.641 17.6782 21.4628 17.75 21.25 17.75H19V20C19 20.2128 18.9282 20.391 18.7845 20.5345C18.641 20.6782 18.4628 20.75 18.25 20.75C18.0372 20.75 17.859 20.6782 17.7155 20.5345C17.5718 20.391 17.5 20.2128 17.5 20Z",
		16u, 0u
	},
	{
		"statusTaskRunning", "0 0 16 16",
		"M3.7 5.2L6.7 8L3.7 10.8",
		"M8.3 10.8H12.3",
		16u, 1u
	}
};

const csg_sidebar_parity_row_t *csg_uikit_sidebar_parity_rows(size_t *out_count) {
	if (out_count) {
		*out_count = sizeof(k_sidebar_parity_rows) / sizeof(k_sidebar_parity_rows[0]);
	}
	return k_sidebar_parity_rows;
}

const csg_sidebar_icon_t *csg_uikit_sidebar_icons(size_t *out_count) {
	if (out_count) {
		*out_count = sizeof(k_sidebar_icons) / sizeof(k_sidebar_icons[0]);
	}
	return k_sidebar_icons;
}

const csg_sidebar_icon_t *csg_uikit_sidebar_find_icon(const char *name) {
	if (!name) return NULL;
	const size_t count = sizeof(k_sidebar_icons) / sizeof(k_sidebar_icons[0]);
	for (size_t i = 0; i < count; i++) {
		if (strcmp(k_sidebar_icons[i].name, name) == 0) {
			return &k_sidebar_icons[i];
		}
	}
	return NULL;
}
