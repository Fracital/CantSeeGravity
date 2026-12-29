#include "uikit/terminal/csg_uikit_terminal.h"

#include <string.h>

/*
 * Static-const terminal surface descriptor.
 * All classes, testids, colors, typography, and dimensions are traced to:
 *   - parity/dom/geometry.json
 *   - parity/dom/live_dom.json
 *   - parity/css/custom_properties.json
 *   - parity/css/stylesheets/compiled_tailwind.css
 *   - parity/assets/fonts.json
 *   - parity/assets/fetched/i18n/en.json
 *   - parity/reverse/bundles/main.js
 *
 * Elements not present in the captured bottom-terminal-panel are explicitly
 * marked DESIGN in their comments and dom_id/action names.
 */

static const csg_uikit_node_t k_terminal_nodes[] = {
	/* 1: Bottom terminal panel root - SCe @11794180, default height 320px */
	{
		.id         = CSG_TERM_NODE_ROOT,
		.parent_id  = 0,
		.tag        = "div",
		.dom_id     = "bottom-terminal-panel",
		.classes    = "relative shrink-0 w-full border-t border-border bg-background flex flex-col min-h-0",
		.text       = "",
		.x          = 0.0f,
		.y          = 663.0f,
		.w          = 1829.0f,
		.h          = 320.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	/* 2: Top drag resize handle - SCe @11794394 */
	{
		.id         = CSG_TERM_NODE_RESIZE_HANDLE,
		.parent_id  = CSG_TERM_NODE_ROOT,
		.tag        = "div",
		.dom_id     = "bottom-terminal-panel-resize-handle",
		.classes    = "absolute -top-1 left-0 right-0 h-2 cursor-row-resize z-10 touch-none",
		.text       = "",
		.x          = 0.0f,
		.y          = 660.0f,
		.w          = 1829.0f,
		.h          = 8.0f,
		.event_id   = CSG_TERM_EV_RESIZE_PANEL,
		.event_mask = CSG_TERM_EVMASK_CLICK
	},
	/* 3: Panel header bar (h-9 = 36px) - SCe @11794394 */
	{
		.id         = CSG_TERM_NODE_HEADER,
		.parent_id  = CSG_TERM_NODE_ROOT,
		.tag        = "div",
		.dom_id     = "bottom-terminal-panel-header",
		.classes    = "shrink-0 h-9 flex items-center gap-0.5 pl-3 pr-2",
		.text       = "",
		.x          = 0.0f,
		.y          = 664.0f,
		.w          = 1829.0f,
		.h          = 36.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	/* 4: Panel title - i18n 556017180936156298 ("Terminal") */
	{
		.id         = CSG_TERM_NODE_TITLE,
		.parent_id  = CSG_TERM_NODE_HEADER,
		.tag        = "span",
		.dom_id     = "bottom-terminal-panel-title",
		.classes    = "text-muted-foreground truncate min-w-0",
		.text       = "Terminal",
		.x          = 12.0f,
		.y          = 674.0f,
		.w          = 47.95f,
		.h          = 16.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	/* 5: Header flex spacer */
	{
		.id         = CSG_TERM_NODE_HEADER_SPACER,
		.parent_id  = CSG_TERM_NODE_HEADER,
		.tag        = "div",
		.dom_id     = "bottom-terminal-panel-spacer",
		.classes    = "flex-1",
		.text       = "",
		.x          = 213.97f,
		.y          = 682.0f,
		.w          = 1482.08f,
		.h          = 0.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	/* 6: Active shell dropdown trigger - YBe @11746024 */
	{
		.id         = CSG_TERM_NODE_ACTIVE_SHELL,
		.parent_id  = CSG_TERM_NODE_HEADER,
		.tag        = "button",
		.dom_id     = "bottom-terminal-panel-active-shell",
		.classes    = "agy-button agy-button-ghost inline-flex items-center gap-1.5 min-w-0 h-7 px-2 rounded-md text-sm",
		.text       = "bash",
		.x          = 1698.05f,
		.y          = 668.0f,
		.w          = 62.95f,
		.h          = 28.0f,
		.event_id   = CSG_TERM_EV_SELECT_PROCESS,
		.event_mask = CSG_TERM_EVMASK_CLICK
	},
	/* 7: Split Terminal menu item inside YBe dropdown - YBe @11746282, i18n 7157333437274052442 */
	{
		.id         = CSG_TERM_NODE_BTN_SPLIT,
		.parent_id  = CSG_TERM_NODE_ACTIVE_SHELL,
		.tag        = "button",
		.dom_id     = "bottom-terminal-panel-menu-split",
		.classes    = "flex items-center gap-2 w-full px-2 py-1.5 rounded-md text-sm text-foreground hover:bg-secondary",
		.text       = "Split Terminal",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = 0.0f,
		.h          = 0.0f,
		.event_id   = CSG_TERM_EV_SPLIT_TERMINAL,
		.event_mask = CSG_TERM_EVMASK_CLICK
	},
	/* 8: New Terminal button - SCe @11794654, i18n 4977697593015836491 */
	{
		.id         = CSG_TERM_NODE_BTN_NEW,
		.parent_id  = CSG_TERM_NODE_HEADER,
		.tag        = "button",
		.dom_id     = "bottom-terminal-panel-new",
		.classes    = "agy-button agy-button-icon inline-flex items-center justify-center w-7 h-7 rounded-full text-muted-foreground hover:text-foreground hover:bg-secondary",
		.text       = "New Terminal",
		.x          = 1763.0f,
		.y          = 668.0f,
		.w          = 28.0f,
		.h          = 28.0f,
		.event_id   = CSG_TERM_EV_NEW_TERMINAL,
		.event_mask = CSG_TERM_EVMASK_CLICK
	},
	/* 11: Close Panel button - SCe @11794654, i18n 1065037192160241236 */
	{
		.id         = CSG_TERM_NODE_BTN_CLOSE,
		.parent_id  = CSG_TERM_NODE_HEADER,
		.tag        = "button",
		.dom_id     = "bottom-terminal-panel-close",
		.classes    = "agy-button agy-button-icon inline-flex items-center justify-center w-7 h-7 rounded-full text-muted-foreground hover:text-foreground hover:bg-secondary",
		.text       = "Close Panel",
		.x          = 1793.0f,
		.y          = 667.5f,
		.w          = 28.0f,
		.h          = 28.0f,
		.event_id   = CSG_TERM_EV_CLOSE_PANEL,
		.event_mask = CSG_TERM_EVMASK_CLICK
	},
	/* 12: Panel body (terminal split view + process sidebar) - SCe @11794900 */
	{
		.id         = CSG_TERM_NODE_BODY,
		.parent_id  = CSG_TERM_NODE_ROOT,
		.tag        = "div",
		.dom_id     = "bottom-terminal-panel-body",
		.classes    = "flex-1 min-h-0 min-w-0 flex flex-row",
		.text       = "",
		.x          = 0.0f,
		.y          = 700.0f,
		.w          = 1829.0f,
		.h          = 283.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	/* 13: Split terminal container - PCe @11789200 */
	{
		.id         = CSG_TERM_NODE_SPLIT_CONTAINER,
		.parent_id  = CSG_TERM_NODE_BODY,
		.tag        = "div",
		.dom_id     = "terminal-split-container",
		.classes    = "flex flex-row w-full h-full min-w-0 min-h-0",
		.text       = "",
		.x          = 0.0f,
		.y          = 700.0f,
		.w          = 1829.0f,
		.h          = 283.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	/* 14: Primary terminal pane - PCe @11789700 */
	{
		.id         = CSG_TERM_NODE_PANE_PRIMARY,
		.parent_id  = CSG_TERM_NODE_SPLIT_CONTAINER,
		.tag        = "div",
		.dom_id     = "terminal-pane-0",
		.classes    = "relative min-w-0 h-full overflow-hidden flex-1 xterm",
		.text       = "",
		.x          = 0.0f,
		.y          = 700.0f,
		.w          = 1829.0f,
		.h          = 283.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	/* 15: CWD breadcrumb - BId @9391200 / SQd @9691200 */
	{
		.id         = CSG_TERM_NODE_CWD_BREADCRUMB,
		.parent_id  = CSG_TERM_NODE_PANE_PRIMARY,
		.tag        = "span",
		.dom_id     = "terminal-cwd-breadcrumb",
		.classes    = "min-w-0 overflow-hidden text-ellipsis whitespace-nowrap font-mono text-muted-foreground",
		.text       = "~/src/cantseegravity",
		.x          = 69.95f,
		.y          = 674.0f,
		.w          = 132.02f,
		.h          = 16.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	/* 16: Shell prompt - BId @9391250 / SQd @9691300 */
	{
		.id         = CSG_TERM_NODE_PROMPT,
		.parent_id  = CSG_TERM_NODE_PANE_PRIMARY,
		.tag        = "span",
		.dom_id     = "terminal-prompt",
		.classes    = "shrink-0 text-muted-foreground font-mono",
		.text       = "$",
		.x          = 0.0f,
		.y          = 740.0f,
		.w          = 146.25f,
		.h          = 20.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	/* 17: Interactive command input - replaces xterm-helper-textarea for C VDOM */
	{
		.id         = CSG_TERM_NODE_COMMAND_INPUT,
		.parent_id  = CSG_TERM_NODE_PANE_PRIMARY,
		.tag        = "input",
		.dom_id     = "terminal-command-input",
		.classes    = "min-w-0 flex-1 bg-transparent text-foreground font-mono outline-none",
		.text       = "",
		.x          = 152.25f,
		.y          = 742.0f,
		.w          = 1666.75f,
		.h          = 18.19f,
		.event_id   = CSG_TERM_EV_COMMAND_INPUT,
		.event_mask = CSG_TERM_EVMASK_INPUT | CSG_TERM_EVMASK_SUBMIT | CSG_TERM_EVMASK_KEYDOWN
	},
	/* 18: xterm viewport scrollback - .xterm .xterm-viewport @9941929 */
	{
		.id         = CSG_TERM_NODE_XTERM_VIEWPORT,
		.parent_id  = CSG_TERM_NODE_PANE_PRIMARY,
		.tag        = "div",
		.dom_id     = "terminal-scrollback-viewport",
		.classes    = "xterm-viewport overflow-y-auto font-mono",
		.text       = "",
		.x          = 0.0f,
		.y          = 700.0f,
		.w          = 1829.0f,
		.h          = 283.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	/* 19: Starting terminal state - SCe @11795550 */
	{
		.id         = CSG_TERM_NODE_STARTING,
		.parent_id  = CSG_TERM_NODE_BODY,
		.tag        = "div",
		.dom_id     = "bottom-terminal-panel-starting",
		.classes    = "h-full flex items-center justify-center gap-2 text-muted-foreground",
		.text       = "Starting terminal...",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = 0.0f,
		.h          = 0.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	/* 20: Exit code badge - SQd @9692050 / kob @3653500 */
	{
		.id         = CSG_TERM_NODE_EXIT_BADGE,
		.parent_id  = CSG_TERM_NODE_PANE_PRIMARY,
		.tag        = "span",
		.dom_id     = "terminal-exit-code",
		.classes    = "inline-flex items-center font-mono text-xs text-muted-foreground",
		.text       = "exit 0",
		.x          = 211.97f,
		.y          = 682.0f,
		.w          = 0.0f,
		.h          = 0.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	/* 21: Split vertical divider - PCe @11789400 */
	{
		.id         = CSG_TERM_NODE_SPLIT_DIVIDER,
		.parent_id  = CSG_TERM_NODE_SPLIT_CONTAINER,
		.tag        = "div",
		.dom_id     = "terminal-split-divider-0",
		.classes    = "relative w-px shrink-0 cursor-col-resize bg-border hover:bg-primary/60 active:bg-primary transition-colors",
		.text       = "",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = 0.0f,
		.h          = 0.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	/* 22: Secondary split terminal pane - PCe @11789700 */
	{
		.id         = CSG_TERM_NODE_PANE_SECONDARY,
		.parent_id  = CSG_TERM_NODE_SPLIT_CONTAINER,
		.tag        = "div",
		.dom_id     = "terminal-pane-1",
		.classes    = "relative min-w-0 h-full overflow-hidden flex-1 xterm",
		.text       = "",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = 0.0f,
		.h          = 0.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	/* 23: Process list sidebar (w-48 = 192px) - XBe @11744366 */
	{
		.id         = CSG_TERM_NODE_SIDEBAR,
		.parent_id  = CSG_TERM_NODE_BODY,
		.tag        = "div",
		.dom_id     = "bottom-terminal-panel-sidebar",
		.classes    = "w-48 shrink-0 h-full border-l border-border bg-background flex flex-col min-h-0",
		.text       = "",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = 0.0f,
		.h          = 0.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	/* 24: Process sidebar row 0 (h-7 = 28px) - XBe @11744500 */
	{
		.id         = CSG_TERM_NODE_SIDEBAR_ROW_0,
		.parent_id  = CSG_TERM_NODE_SIDEBAR,
		.tag        = "div",
		.dom_id     = "bottom-terminal-panel-row-0",
		.classes    = "group flex items-center gap-1.5 mx-1.5 px-2 h-7 shrink-0 rounded-md select-none bg-secondary text-foreground",
		.text       = "bash",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = 0.0f,
		.h          = 0.0f,
		.event_id   = CSG_TERM_EV_SELECT_PROCESS,
		.event_mask = CSG_TERM_EVMASK_CLICK
	},
	/* 25: Inline terminal output card - SQd @9691074 */
	{
		.id         = CSG_TERM_NODE_OUTPUT_CARD,
		.parent_id  = CSG_TERM_NODE_ROOT,
		.tag        = "div",
		.dom_id     = "terminal-output-card",
		.classes    = "group/terminal-card mt-0.5 flex flex-col overflow-hidden rounded-lg border shadow-sm bg-background",
		.text       = "",
		.x          = 530.5f,
		.y          = 34.0f,
		.w          = 768.0f,
		.h          = 79.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	/* 26: Inline card command header - SQd @9691200 */
	{
		.id         = CSG_TERM_NODE_CARD_HEADER,
		.parent_id  = CSG_TERM_NODE_OUTPUT_CARD,
		.tag        = "div",
		.dom_id     = "terminal-output-card-header",
		.classes    = "relative flex items-start gap-2 border-b border-border px-3 py-1.5 font-mono text-sm",
		.text       = "$ ",
		.x          = 531.5f,
		.y          = 35.0f,
		.w          = 766.0f,
		.h          = 29.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	/* 27: Inline card Copy Command button - RQd/BId @9392100, i18n 4926532039041139550 */
	{
		.id         = CSG_TERM_NODE_CARD_COPY,
		.parent_id  = CSG_TERM_NODE_CARD_HEADER,
		.tag        = "button",
		.dom_id     = "terminal-card-copy-button",
		.classes    = "cursor-pointer items-center justify-center rounded-full p-1 text-secondary-foreground hover:text-foreground",
		.text       = "Copy Command",
		.x          = 1214.89f,
		.y          = 38.0f,
		.w          = 24.0f,
		.h          = 24.0f,
		.event_id   = CSG_TERM_EV_COPY_COMMAND,
		.event_mask = CSG_TERM_EVMASK_CLICK
	},
	/* 28: Inline card output scrollback <pre> - SQd @9692100 */
	{
		.id         = CSG_TERM_NODE_CARD_PRE,
		.parent_id  = CSG_TERM_NODE_OUTPUT_CARD,
		.tag        = "pre",
		.dom_id     = "terminal-output-card-pre",
		.classes    = "max-h-[300px] overflow-auto whitespace-pre-wrap break-words px-3 py-2 font-mono text-sm",
		.text       = "",
		.x          = 531.5f,
		.y          = 64.0f,
		.w          = 766.0f,
		.h          = 48.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	/* 29: Terminal selection popup Quote button - jCe @11750562, i18n 6731546218994641059 */
	{
		.id         = CSG_TERM_NODE_SEL_POPUP_QUOTE,
		.parent_id  = CSG_TERM_NODE_PANE_PRIMARY,
		.tag        = "button",
		.dom_id     = "terminal-selection-popup-quote-button",
		.classes    = "flex items-center gap-1 justify-center px-2 py-1 transition-colors cursor-pointer hover:bg-secondary text-sm",
		.text       = "Quote",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = 0.0f,
		.h          = 0.0f,
		.event_id   = CSG_TERM_EV_QUOTE_SELECTION,
		.event_mask = CSG_TERM_EVMASK_CLICK
	},
	/* 30: Terminal selection popup Side Question button - jCe @11751033, i18n 8708215763560476951 */
	{
		.id         = CSG_TERM_NODE_SEL_POPUP_SIDE_Q,
		.parent_id  = CSG_TERM_NODE_PANE_PRIMARY,
		.tag        = "button",
		.dom_id     = "terminal-selection-popup-side-question-button",
		.classes    = "flex items-center gap-1 justify-center px-2 py-1 transition-colors cursor-pointer hover:bg-secondary text-sm border-l border-border",
		.text       = "Side Question",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = 0.0f,
		.h          = 0.0f,
		.event_id   = CSG_TERM_EV_SIDE_QUESTION,
		.event_mask = CSG_TERM_EVMASK_CLICK
	},
	/* 31: Standalone terminal view route - rLe @12212831 (/terminal-standalone) */
	{
		.id         = CSG_TERM_NODE_STANDALONE_VIEW,
		.parent_id  = CSG_TERM_NODE_ROOT,
		.tag        = "div",
		.dom_id     = "standalone-terminal-view",
		.classes    = "flex h-[100dvh] w-screen flex-col overflow-hidden bg-background csg-term-hidden",
		.text       = "",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = 0.0f,
		.h          = 0.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	/* 32: Terminal tab surface - QCe main.js L23047 */
	{
		.id         = CSG_TERM_NODE_TAB_SURFACE,
		.parent_id  = CSG_TERM_NODE_BODY,
		.tag        = "div",
		.dom_id     = "terminal-tab-surface",
		.classes    = "w-full h-full relative min-h-0 min-w-0 overflow-hidden flex-1",
		.text       = "",
		.x          = 0.0f,
		.y          = 700.0f,
		.w          = 1829.0f,
		.h          = 283.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	/* 33: Terminal tab connecting state - RCe main.js L23050 */
	{
		.id         = CSG_TERM_NODE_TAB_CONNECTING,
		.parent_id  = CSG_TERM_NODE_TAB_SURFACE,
		.tag        = "div",
		.dom_id     = "terminal-tab-connecting",
		.classes    = "flex items-center justify-center h-full opacity-50 csg-term-hidden",
		.text       = "Connecting...",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = 0.0f,
		.h          = 0.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	/* 34: Active terminal wrapper - NCe main.js L23037 */
	{
		.id         = CSG_TERM_NODE_ACTIVE,
		.parent_id  = CSG_TERM_NODE_PANE_PRIMARY,
		.tag        = "div",
		.dom_id     = "terminal-active",
		.classes    = "w-full h-full relative",
		.text       = "",
		.x          = 0.0f,
		.y          = 700.0f,
		.w          = 1829.0f,
		.h          = 283.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	/* 35: Password prompt blocked alert - NCe main.js L23038 */
	{
		.id         = CSG_TERM_NODE_PW_BLOCKED,
		.parent_id  = CSG_TERM_NODE_ACTIVE,
		.tag        = "div",
		.dom_id     = "terminal-password-prompt-blocked",
		.classes    = "absolute inset-x-3 top-2 z-20 rounded-lg border bg-card p-3 shadow-lg flex flex-col gap-2 text-sm text-foreground csg-term-hidden",
		.text       = "Password prompt blocked",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = 0.0f,
		.h          = 0.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	/* 36: Allow next non-corp password button - NCe main.js L23040 */
	{
		.id         = CSG_TERM_NODE_PW_ALLOW_NON_CORP,
		.parent_id  = CSG_TERM_NODE_PW_BLOCKED,
		.tag        = "button",
		.dom_id     = "terminal-allow-non-corp-password",
		.classes    = "px-2.5 py-1 rounded-md bg-secondary text-foreground text-sm",
		.text       = "Allow Next Non-Corp Prompt",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = 0.0f,
		.h          = 0.0f,
		.event_id   = CSG_TERM_EV_ALLOW_NON_CORP_PW,
		.event_mask = CSG_TERM_EVMASK_CLICK
	},
	/* 37: Dismiss password warning button - NCe main.js L23041 */
	{
		.id         = CSG_TERM_NODE_PW_DISMISS,
		.parent_id  = CSG_TERM_NODE_PW_BLOCKED,
		.tag        = "button",
		.dom_id     = "terminal-dismiss-password-warning",
		.classes    = "px-2.5 py-1 rounded-md text-muted-foreground hover:text-foreground transition-colors",
		.text       = "Dismiss",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = 0.0f,
		.h          = 0.0f,
		.event_id   = CSG_TERM_EV_DISMISS_PW_WARN,
		.event_mask = CSG_TERM_EVMASK_CLICK
	},
	/* 38: Password warning note indicator - GFe main.js L23228 */
	{
		.id         = CSG_TERM_NODE_PW_WARNING,
		.parent_id  = CSG_TERM_NODE_HEADER,
		.tag        = "span",
		.dom_id     = "terminal-password-warning",
		.classes    = "csg-term-hidden inline-flex items-center text-xs text-muted-foreground",
		.text       = "",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = 0.0f,
		.h          = 0.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	/* 39: Terminals and tasks sidebar - main.js L23175 */
	{
		.id         = CSG_TERM_NODE_TASKS_SIDEBAR,
		.parent_id  = CSG_TERM_NODE_SIDEBAR,
		.tag        = "div",
		.dom_id     = "terminals-and-tasks-sidebar",
		.classes    = "flex flex-col gap-px overflow-y-auto h-full w-full bg-background px-1 py-2",
		.text       = "",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = 0.0f,
		.h          = 0.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	/* 40..53: Floating Overview + Subagents card (web/ui/terminal/overview_panel.js) */
	{ .id = CSG_TERM_NODE_OV_HOST,           .parent_id = CSG_TERM_NODE_ROOT,        .tag = "div",    .dom_id = "overview-panel-host",              .classes = "relative flex h-full w-full min-h-0 min-w-0 outline-none", .text = "", .x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f, .event_id = 0, .event_mask = 0 },
	{ .id = CSG_TERM_NODE_OV_SENTINEL,       .parent_id = CSG_TERM_NODE_OV_HOST,     .tag = "div",    .dom_id = "overview-panel-settled-sentinel",  .classes = "agy-layout-vars invisible h-0", .text = "", .x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f, .event_id = 0, .event_mask = 0 },
	{ .id = CSG_TERM_NODE_OV_GUTTER,         .parent_id = CSG_TERM_NODE_OV_HOST,     .tag = "div",    .dom_id = "overview-panel-host-gutter",       .classes = "animate-overview-panel origin-top-right absolute top-2 right-2 flex flex-col overflow-hidden rounded-xl border border-border z-30 shadow-md surface-glass", .text = "", .x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f, .event_id = 0, .event_mask = 0 },
	{ .id = CSG_TERM_NODE_OV_PANEL,          .parent_id = CSG_TERM_NODE_OV_GUTTER,   .tag = "div",    .dom_id = "overview-panel",                   .classes = "flex flex-auto w-full min-h-0 flex-col", .text = "", .x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f, .event_id = 0, .event_mask = 0 },
	{ .id = CSG_TERM_NODE_OV_TOGGLE,         .parent_id = CSG_TERM_NODE_OV_PANEL,    .tag = "button", .dom_id = "toggle-overview-panel",            .classes = "agy-button agy-button-icon-lg inline-flex items-center justify-center h-5 w-5 rounded-lg", .text = "", .x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f, .event_id = 0, .event_mask = 0 },
	{ .id = CSG_TERM_NODE_OV_CUSTOMIZE,      .parent_id = CSG_TERM_NODE_OV_PANEL,    .tag = "button", .dom_id = "overview-panel-customize-trigger", .classes = "group flex items-center justify-center h-5 w-5 rounded-md", .text = "", .x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f, .event_id = 0, .event_mask = 0 },
	{ .id = CSG_TERM_NODE_OV_ROW_REVIEW,     .parent_id = CSG_TERM_NODE_OV_PANEL,    .tag = "button", .dom_id = "overview-panel-row-review",        .classes = "flex w-full items-center gap-1.5 rounded-lg py-1.5 px-2", .text = "Review", .x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f, .event_id = 0, .event_mask = 0 },
	{ .id = CSG_TERM_NODE_OV_ROW_REV_DETAIL, .parent_id = CSG_TERM_NODE_OV_ROW_REVIEW,.tag = "span",  .dom_id = "overview-panel-row-review-detail", .classes = "empty:hidden min-w-0 flex-1 basis-0 truncate text-muted-foreground", .text = "", .x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f, .event_id = 0, .event_mask = 0 },
	{ .id = CSG_TERM_NODE_OV_ROW_FILES,      .parent_id = CSG_TERM_NODE_OV_PANEL,    .tag = "button", .dom_id = "overview-panel-row-files",         .classes = "flex w-full items-center gap-1.5 rounded-lg py-1.5 px-2", .text = "Files", .x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f, .event_id = 0, .event_mask = 0 },
	{ .id = CSG_TERM_NODE_OV_ROW_TERMINAL,   .parent_id = CSG_TERM_NODE_OV_PANEL,    .tag = "button", .dom_id = "overview-panel-row-terminal",      .classes = "flex w-full items-center gap-1.5 rounded-lg py-1.5 px-2", .text = "Terminal", .x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f, .event_id = 0, .event_mask = 0 },
	{ .id = CSG_TERM_NODE_OV_ROW_PLUGINS,    .parent_id = CSG_TERM_NODE_OV_PANEL,    .tag = "button", .dom_id = "overview-panel-row-plugins",       .classes = "flex w-full items-center gap-1.5 rounded-lg py-1.5 px-2", .text = "Plugins", .x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f, .event_id = 0, .event_mask = 0 },
	{ .id = CSG_TERM_NODE_OV_SUBAGENT,       .parent_id = CSG_TERM_NODE_OV_PANEL,    .tag = "div",    .dom_id = "subagent-node",                    .classes = "flex w-full items-center gap-1.5 rounded-lg py-1.5 px-2 group agy-hover-row", .text = "", .x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f, .event_id = 0, .event_mask = 0 },
	{ .id = CSG_TERM_NODE_OV_SPINNER,        .parent_id = CSG_TERM_NODE_OV_SUBAGENT, .tag = "span",   .dom_id = "status-loading-spinner",           .classes = "grid place-content-center shrink-0 opacity-70", .text = "", .x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f, .event_id = 0, .event_mask = 0 },
	{ .id = CSG_TERM_NODE_OV_SUBAGENT_STOP,  .parent_id = CSG_TERM_NODE_OV_SUBAGENT, .tag = "button", .dom_id = "subagent-stop",                    .classes = "flex items-center justify-center cursor-pointer transition-colors rounded-md p-1", .text = "", .x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f, .event_id = 0, .event_mask = 0 },
	/* 54..57: Wave 31 Overview diff stats + Review Changes diff viewer */
	{ .id = CSG_TERM_NODE_OV_REV_DIFF_STATS, .parent_id = CSG_TERM_NODE_OV_ROW_REV_DETAIL, .tag = "span",   .dom_id = "overview-panel-row-review-diff-stats", .classes = "inline-flex items-center gap-1 tabular-nums whitespace-nowrap text-sm", .text = "", .x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f, .event_id = 0, .event_mask = 0 },
	{ .id = CSG_TERM_NODE_REV_LOADING,       .parent_id = CSG_TERM_NODE_ROOT,             .tag = "div",    .dom_id = "review-changes-loading",               .classes = "flex items-center justify-center h-full w-full bg-background", .text = "Loading review changes...", .x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f, .event_id = 0, .event_mask = 0 },
	{ .id = CSG_TERM_NODE_REV_SECTION_EDITS, .parent_id = CSG_TERM_NODE_ROOT,             .tag = "div",    .dom_id = "review-changes-section-agentEdits",    .classes = "w-full flex flex-col gap-2", .text = "Changed Files", .x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f, .event_id = 0, .event_mask = 0 },
	{ .id = CSG_TERM_NODE_REV_FILE_ROW,      .parent_id = CSG_TERM_NODE_REV_SECTION_EDITS,.tag = "button", .dom_id = "changed-file-row",                     .classes = "flex w-full items-center gap-1.5 rounded-lg border-none text-left outline-none py-1.5 px-2", .text = "", .x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f, .event_id = 0, .event_mask = 0 },
	/* 58..61: Wave 50b synced terminal menu/sidebar/empty-state nodes */
	{ .id = CSG_TERM_NODE_BTN_KILL,          .parent_id = CSG_TERM_NODE_ACTIVE_SHELL,     .tag = "button", .dom_id = "bottom-terminal-panel-menu-kill",      .classes = "csg-term-menu-item destructive", .text = "Kill Terminal", .x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f, .event_id = CSG_TERM_EV_KILL_TERMINAL, .event_mask = CSG_TERM_EVMASK_CLICK },
	{ .id = CSG_TERM_NODE_SIDEBAR_SPLIT_0,   .parent_id = CSG_TERM_NODE_SIDEBAR_ROW_0,    .tag = "button", .dom_id = "bottom-terminal-panel-split-0",        .classes = "flex items-center justify-center w-5 h-5 rounded shrink-0", .text = "", .x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f, .event_id = CSG_TERM_EV_SPLIT_TERMINAL, .event_mask = CSG_TERM_EVMASK_CLICK },
	{ .id = CSG_TERM_NODE_SIDEBAR_KILL_0,    .parent_id = CSG_TERM_NODE_SIDEBAR_ROW_0,    .tag = "button", .dom_id = "bottom-terminal-panel-kill-0",         .classes = "flex items-center justify-center w-5 h-5 rounded shrink-0", .text = "", .x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f, .event_id = CSG_TERM_EV_KILL_TERMINAL, .event_mask = CSG_TERM_EVMASK_CLICK },
	{ .id = CSG_TERM_NODE_EMPTY_STATE,       .parent_id = CSG_TERM_NODE_BODY,             .tag = "div",    .dom_id = "bottom-terminal-panel-empty",          .classes = "csg-term-hidden absolute inset-0 h-full flex flex-col items-center justify-center gap-3 text-muted-foreground bg-background", .text = "No active terminals", .x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f, .event_id = 0, .event_mask = 0 },
	/* 62: Wave 51 embedded Usage collapse inside floating Overview card */
	{ .id = CSG_TERM_NODE_OV_USAGE_SECTION,  .parent_id = CSG_TERM_NODE_OV_PANEL,         .tag = "div",    .dom_id = "agy-sidebar-usage-section",            .classes = "w-full", .text = "Usage", .x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f, .event_id = 0, .event_mask = 0 },
	/* 63..72: Wave 51 Hotbox sidecar SVG/style defs (web/ui/terminal/hotbox_panel.js) */
	{ .id = CSG_TERM_NODE_HB_JB_CONE,        .parent_id = CSG_TERM_NODE_ROOT,             .tag = "linearGradient", .dom_id = "hb-jb-cone",        .classes = "", .text = "", .x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f, .event_id = 0, .event_mask = 0 },
	{ .id = CSG_TERM_NODE_HB_JB_FILTER,      .parent_id = CSG_TERM_NODE_ROOT,             .tag = "linearGradient", .dom_id = "hb-jb-filter",      .classes = "", .text = "", .x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f, .event_id = 0, .event_mask = 0 },
	{ .id = CSG_TERM_NODE_HB_JB_EMBER,       .parent_id = CSG_TERM_NODE_ROOT,             .tag = "radialGradient", .dom_id = "hb-jb-ember",       .classes = "", .text = "", .x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f, .event_id = 0, .event_mask = 0 },
	{ .id = CSG_TERM_NODE_HB_STYLES,         .parent_id = CSG_TERM_NODE_ROOT,             .tag = "style",          .dom_id = "csg-hotbox-styles", .classes = "", .text = "", .x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f, .event_id = 0, .event_mask = 0 },
	{ .id = CSG_TERM_NODE_HB_EMBER_GLOW,     .parent_id = CSG_TERM_NODE_ROOT,             .tag = "radialGradient", .dom_id = "hb-ember-glow",     .classes = "", .text = "", .x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f, .event_id = 0, .event_mask = 0 },
	{ .id = CSG_TERM_NODE_HB_ARC_LEFT,       .parent_id = CSG_TERM_NODE_ROOT,             .tag = "path",           .dom_id = "hb-arc-left",       .classes = "", .text = "", .x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f, .event_id = 0, .event_mask = 0 },
	{ .id = CSG_TERM_NODE_HB_ARC_RIGHT,      .parent_id = CSG_TERM_NODE_ROOT,             .tag = "path",           .dom_id = "hb-arc-right",      .classes = "", .text = "", .x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f, .event_id = 0, .event_mask = 0 },
	{ .id = CSG_TERM_NODE_HB_ARROW,          .parent_id = CSG_TERM_NODE_ROOT,             .tag = "marker",         .dom_id = "hb-arrow",          .classes = "", .text = "", .x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f, .event_id = 0, .event_mask = 0 },
	{ .id = CSG_TERM_NODE_HB_ARROW_ACTIVE,   .parent_id = CSG_TERM_NODE_ROOT,             .tag = "marker",         .dom_id = "hb-arrow-active",   .classes = "", .text = "", .x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f, .event_id = 0, .event_mask = 0 },
	{ .id = CSG_TERM_NODE_HB_ARROW_SPURT,    .parent_id = CSG_TERM_NODE_ROOT,             .tag = "marker",         .dom_id = "hb-arrow-spurt",    .classes = "", .text = "", .x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f, .event_id = 0, .event_mask = 0 },
	/* 73..74: Wave 52 Overview background task row + deadline remaining */
	{ .id = CSG_TERM_NODE_BG_TASK_ROW,       .parent_id = CSG_TERM_NODE_OV_PANEL,         .tag = "div",            .dom_id = "background-task-row",     .classes = "flex w-full items-center gap-1.5 rounded-lg py-1.5 px-2 text-xs", .text = "", .x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f, .event_id = 0, .event_mask = 0 },
	{ .id = CSG_TERM_NODE_TASK_DEADLINE_REM, .parent_id = CSG_TERM_NODE_BG_TASK_ROW,      .tag = "span",           .dom_id = "task-deadline-remaining", .classes = "text-muted-foreground tabular-nums shrink-0", .text = "", .x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f, .event_id = 0, .event_mask = 0 },
	/* 75..76: Wave 121 Overview goal row + artifact row */
	{ .id = CSG_TERM_NODE_GOAL_ROW,          .parent_id = CSG_TERM_NODE_OV_PANEL,         .tag = "button",         .dom_id = "accumulated-item-all_goals", .classes = "flex w-full items-center gap-1.5 rounded-lg py-1.5 px-2 text-left", .text = "", .x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f, .event_id = 0, .event_mask = 0 },
	{ .id = CSG_TERM_NODE_ARTIFACT_ROW,      .parent_id = CSG_TERM_NODE_OV_PANEL,         .tag = "button",         .dom_id = "artifact-row",            .classes = "flex w-full items-center gap-1.5 rounded-lg py-1.5 px-2 text-left", .text = "", .x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f, .event_id = 0, .event_mask = 0 },
	/* 77: Wave 136 Overview goals collapsible body */
	{ .id = CSG_TERM_NODE_OV_GOALS_BODY,     .parent_id = CSG_TERM_NODE_OV_PANEL,         .tag = "div",            .dom_id = "overview-goals-body",     .classes = "", .text = "", .x = 0.0f, .y = 0.0f, .w = 0.0f, .h = 0.0f, .event_id = 0, .event_mask = 0 }
};

/* Exact CSS custom properties from parity/css/custom_properties.json & compiled_tailwind.css */
static const csg_uikit_token_t k_terminal_tokens[] = {
	{ "--background",           "#070708" },
	{ "--foreground",           "#FFFFFF" },
	{ "--border",               "rgb(255 255 255 / 0.06)" },
	{ "--muted",                "rgb(255 255 255 / 0.042)" },
	{ "--muted-foreground",     "#87888F" },
	{ "--secondary",            "rgb(255 255 255 / 0.075)" },
	{ "--secondary-foreground", "#BCBDC6" },
	{ "--primary",              "#2F71E3" },
	{ "--primary-foreground",   "#FFFFFF" },
	{ "--error",                "#de5555" },
	{ "--warning",              "#f3c949" },
	{ "--success",              "#7aae66" },
	{ "--link",                 "#6a9fcb" },
	{ "--card",                 "#131317" },
	{ "--sidebar",              "#111114" },
	{ "--shell",                "#111114" },
	{ "--ease-expo-out",        "cubic-bezier(0.16, 1, 0.3, 1)" },
	{ "--editor-font-family",   "\"Google Sans Code\", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, \"Liberation Mono\", \"Courier New\", monospace" },
	{ "--font-mono",            "var(--editor-font-family, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, \"Liberation Mono\", \"Courier New\", monospace)" },
	{ "--terminal-font-size",   "13px" },
	{ "--terminal-selection",   "#528bff3d" }
};

static const csg_uikit_event_binding_t k_terminal_events[] = {
	{ CSG_TERM_EV_NEW_TERMINAL,     "click",   "terminal.new" },
	{ CSG_TERM_EV_SPLIT_TERMINAL,   "click",   "terminal.split" },
	{ CSG_TERM_EV_KILL_TERMINAL,    "click",   "terminal.kill" },
	{ CSG_TERM_EV_CLOSE_PANEL,      "click",   "terminal.close_panel" },
	{ CSG_TERM_EV_SELECT_PROCESS,   "click",   "terminal.select_process" },
	{ CSG_TERM_EV_COMMAND_INPUT,    "input",   "terminal.command_input" },
	{ CSG_TERM_EV_COMMAND_SUBMIT,   "submit",  "terminal.command_submit" },
	{ CSG_TERM_EV_COMMAND_KEYDOWN,  "keydown", "terminal.command_keydown" },
	{ CSG_TERM_EV_COPY_COMMAND,     "click",   "terminal.copy_command" },
	{ CSG_TERM_EV_QUOTE_SELECTION,  "click",   "terminal.send_selection_to_agent" },
	{ CSG_TERM_EV_SIDE_QUESTION,    "click",   "terminal.side_question_selection" },
	{ CSG_TERM_EV_RESIZE_PANEL,     "click",   "terminal.resize_panel" },
	{ CSG_TERM_EV_ALLOW_NON_CORP_PW,"click",   "terminal.allow_non_corp_password" },
	{ CSG_TERM_EV_DISMISS_PW_WARN,  "click",   "terminal.dismiss_password_warning" }
};

static const csg_uikit_surface_t k_terminal_surface = {
	.name        = "terminal",
	.nodes       = k_terminal_nodes,
	.node_count  = sizeof(k_terminal_nodes) / sizeof(k_terminal_nodes[0]),
	.tokens      = k_terminal_tokens,
	.token_count = sizeof(k_terminal_tokens) / sizeof(k_terminal_tokens[0]),
	.events      = k_terminal_events,
	.event_count = sizeof(k_terminal_events) / sizeof(k_terminal_events[0])
};

const csg_uikit_surface_t *csg_uikit_terminal_surface(void) {
	return &k_terminal_surface;
}

const csg_uikit_node_t *csg_uikit_terminal_find_node(uint16_t id) {
	for (size_t i = 0; i < k_terminal_surface.node_count; i++) {
		if (k_terminal_nodes[i].id == id) return &k_terminal_nodes[i];
	}
	return NULL;
}

const char *csg_uikit_terminal_find_token(const char *css_var) {
	if (!css_var) return NULL;
	for (size_t i = 0; i < k_terminal_surface.token_count; i++) {
		if (strcmp(k_terminal_tokens[i].css_var, css_var) == 0) {
			return k_terminal_tokens[i].value;
		}
	}
	return NULL;
}

const csg_uikit_event_binding_t *csg_uikit_terminal_find_event(uint16_t event_id) {
	for (size_t i = 0; i < k_terminal_surface.event_count; i++) {
		if (k_terminal_events[i].event_id == event_id) {
			return &k_terminal_events[i];
		}
	}
	return NULL;
}

/* --- Decoupled Aux side panel surface descriptor (zero heap allocation) --- */

static const csg_uikit_node_t k_aux_nodes[] = {
	/* 1: Aux side panel root (#aux-side-panel) */
	{
		.id         = CSG_AUX_NODE_ROOT,
		.parent_id  = 0,
		.tag        = "div",
		.dom_id     = "aux-side-panel",
		.classes    = "h-full w-full flex flex-col browser-hole-ancestor",
		.text       = "",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = CSG_TERM_AUX_PANEL_W,
		.h          = 983.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	/* 2: Sticky mobile aux header (#csg-mobile-aux-header) */
	{
		.id         = CSG_AUX_NODE_MOBILE_HEADER,
		.parent_id  = CSG_AUX_NODE_ROOT,
		.tag        = "div",
		.dom_id     = "csg-mobile-aux-header",
		.classes    = "csg-m-aux-header-wrap",
		.text       = "",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = 390.0f,
		.h          = 44.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	/* 3: Mobile header title */
	{
		.id         = CSG_AUX_NODE_MOBILE_TITLE,
		.parent_id  = CSG_AUX_NODE_MOBILE_HEADER,
		.tag        = "span",
		.dom_id     = "csg-mobile-aux-title",
		.classes    = "csg-m-aux-title",
		.text       = "Side Panel",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = 0.0f,
		.h          = 0.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	/* 4: Mobile header close button */
	{
		.id         = CSG_AUX_NODE_MOBILE_CLOSE,
		.parent_id  = CSG_AUX_NODE_MOBILE_HEADER,
		.tag        = "button",
		.dom_id     = "csg-mobile-aux-close",
		.classes    = "csg-m-icon-btn",
		.text       = "Close panel",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = 32.0f,
		.h          = 32.0f,
		.event_id   = CSG_AUX_EV_MOBILE_CLOSE,
		.event_mask = CSG_TERM_EVMASK_CLICK
	},
	/* 5: Verbatim right-sidepane tab strip ([data-side-panel-strip="true"]) */
	{
		.id         = CSG_AUX_NODE_STRIP,
		.parent_id  = CSG_AUX_NODE_ROOT,
		.tag        = "div",
		.dom_id     = "side-panel-tab-strip",
		.classes    = "agy-layout-vars shrink-0 flex items-center gap-0.5 border-b pl-1.5",
		.text       = "",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = CSG_TERM_AUX_PANEL_W,
		.h          = CSG_AUX_STRIP_H,
		.event_id   = 0,
		.event_mask = 0
	},
	/* 6: Horizontal tab scroller ([data-testid="side-panel-tab-strip-scroller"]) */
	{
		.id         = CSG_AUX_NODE_SCROLLER,
		.parent_id  = CSG_AUX_NODE_STRIP,
		.tag        = "div",
		.dom_id     = "side-panel-tab-strip-scroller",
		.classes    = "flex items-center overflow-x-auto select-none scrollbar-none min-w-0 gap-px py-1",
		.text       = "",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = CSG_TERM_AUX_PANEL_W - CSG_AUX_RIGHT_CLUSTER_W,
		.h          = CSG_AUX_STRIP_H,
		.event_id   = 0,
		.event_mask = 0
	},
	/* 7: Pinned Overview tab */
	{
		.id         = CSG_AUX_NODE_TAB_OVERVIEW,
		.parent_id  = CSG_AUX_NODE_SCROLLER,
		.tag        = "button",
		.dom_id     = "aux-tab-overview",
		.classes    = "agy-aux-tab group relative flex shrink-0 max-w-full min-w-12 items-center overflow-hidden rounded-lg bg-transparent text-secondary-foreground hover:bg-muted hover:text-foreground",
		.text       = "Overview",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = 92.0f,
		.h          = 28.0f,
		.event_id   = CSG_AUX_EV_SELECT_TAB,
		.event_mask = CSG_TERM_EVMASK_CLICK
	},
	/* 8: Review Changes tab */
	{
		.id         = CSG_AUX_NODE_TAB_REVIEW,
		.parent_id  = CSG_AUX_NODE_SCROLLER,
		.tag        = "button",
		.dom_id     = "aux-tab-review",
		.classes    = "agy-aux-tab group relative flex shrink-0 max-w-full min-w-12 items-center overflow-hidden rounded-lg bg-secondary text-foreground",
		.text       = "Review Changes",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = 136.0f,
		.h          = 28.0f,
		.event_id   = CSG_AUX_EV_SELECT_TAB,
		.event_mask = CSG_TERM_EVMASK_CLICK
	},
	/* 9: Files tab */
	{
		.id         = CSG_AUX_NODE_TAB_FILES,
		.parent_id  = CSG_AUX_NODE_SCROLLER,
		.tag        = "button",
		.dom_id     = "aux-tab-files",
		.classes    = "agy-aux-tab group relative flex shrink-0 max-w-full min-w-12 items-center overflow-hidden rounded-lg bg-transparent text-secondary-foreground hover:bg-muted hover:text-foreground",
		.text       = "Files",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = 72.0f,
		.h          = 28.0f,
		.event_id   = CSG_AUX_EV_SELECT_TAB,
		.event_mask = CSG_TERM_EVMASK_CLICK
	},
	/* 10: Browser tab */
	{
		.id         = CSG_AUX_NODE_TAB_BROWSER,
		.parent_id  = CSG_AUX_NODE_SCROLLER,
		.tag        = "button",
		.dom_id     = "aux-tab-browser",
		.classes    = "agy-aux-tab group relative flex shrink-0 max-w-full min-w-12 items-center overflow-hidden rounded-lg bg-transparent text-secondary-foreground hover:bg-muted hover:text-foreground",
		.text       = "Browser",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = 88.0f,
		.h          = 28.0f,
		.event_id   = CSG_AUX_EV_SELECT_TAB,
		.event_mask = CSG_TERM_EVMASK_CLICK
	},
	/* 11: Terminal tab */
	{
		.id         = CSG_AUX_NODE_TAB_TERMINAL,
		.parent_id  = CSG_AUX_NODE_SCROLLER,
		.tag        = "button",
		.dom_id     = "aux-tab-terminal",
		.classes    = "agy-aux-tab group relative flex shrink-0 max-w-full min-w-12 items-center overflow-hidden rounded-lg bg-transparent text-secondary-foreground hover:bg-muted hover:text-foreground",
		.text       = "Terminal",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = 92.0f,
		.h          = 28.0f,
		.event_id   = CSG_AUX_EV_SELECT_TAB,
		.event_mask = CSG_TERM_EVMASK_CLICK
	},
	/* 12: Closable tab hover close button */
	{
		.id         = CSG_AUX_NODE_TAB_CLOSE,
		.parent_id  = CSG_AUX_NODE_TAB_REVIEW,
		.tag        = "button",
		.dom_id     = "aux-tab-close",
		.classes    = "flex items-center justify-center w-[19px] h-[19px] rounded-full text-muted-foreground hover:text-foreground hover:bg-border cursor-pointer border-none bg-transparent outline-none focus-visible:ring-1 focus-visible:ring-primary",
		.text       = "Close",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = 19.0f,
		.h          = 19.0f,
		.event_id   = CSG_AUX_EV_CLOSE_TAB,
		.event_mask = CSG_TERM_EVMASK_CLICK
	},
	/* 13: Aux side panel body ([data-side-panel-body="true"]) */
	{
		.id         = CSG_AUX_NODE_BODY,
		.parent_id  = CSG_AUX_NODE_ROOT,
		.tag        = "div",
		.dom_id     = "side-panel-body",
		.classes    = "flex-grow basis-0 overflow-hidden",
		.text       = "",
		.x          = 0.0f,
		.y          = CSG_AUX_STRIP_H,
		.w          = CSG_TERM_AUX_PANEL_W,
		.h          = 943.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	/* 14: Overview pane header */
	{
		.id         = CSG_AUX_NODE_HEADER_OVERVIEW,
		.parent_id  = CSG_AUX_NODE_BODY,
		.tag        = "div",
		.dom_id     = "aux-header-overview",
		.classes    = "flex shrink-0 items-center justify-between gap-2 border-b border-border px-4 h-10 select-none",
		.text       = "Overview",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = CSG_TERM_AUX_PANEL_W,
		.h          = CSG_AUX_HEADER_H,
		.event_id   = 0,
		.event_mask = 0
	},
	/* 15: Browser pane header */
	{
		.id         = CSG_AUX_NODE_HEADER_BROWSER,
		.parent_id  = CSG_AUX_NODE_BODY,
		.tag        = "div",
		.dom_id     = "aux-header-browser",
		.classes    = "flex shrink-0 items-center justify-between gap-2 border-b border-border px-4 h-10 select-none",
		.text       = "Browser",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = CSG_TERM_AUX_PANEL_W,
		.h          = CSG_AUX_HEADER_H,
		.event_id   = 0,
		.event_mask = 0
	},
	/* 16: Terminal pane header */
	{
		.id         = CSG_AUX_NODE_HEADER_TERMINAL,
		.parent_id  = CSG_AUX_NODE_BODY,
		.tag        = "div",
		.dom_id     = "aux-header-terminal",
		.classes    = "flex shrink-0 items-center justify-between gap-2 border-b border-border px-4 h-10 select-none",
		.text       = "Terminal",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = CSG_TERM_AUX_PANEL_W,
		.h          = CSG_AUX_HEADER_H,
		.event_id   = 0,
		.event_mask = 0
	},
	/* 17: Review Changes header ([data-testid="review-changes-header"]) */
	{
		.id         = CSG_AUX_NODE_HEADER_REVIEW,
		.parent_id  = CSG_AUX_NODE_BODY,
		.tag        = "div",
		.dom_id     = "review-changes-header",
		.classes    = "flex shrink-0 items-center justify-between gap-2 border-b border-border px-4 h-10 select-none",
		.text       = "Uncommitted",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = CSG_TERM_AUX_PANEL_W,
		.h          = CSG_AUX_HEADER_H,
		.event_id   = 0,
		.event_mask = 0
	},
	/* 18: Review count badge */
	{
		.id         = CSG_AUX_NODE_REVIEW_COUNT,
		.parent_id  = CSG_AUX_NODE_HEADER_REVIEW,
		.tag        = "span",
		.dom_id     = "review-changes-count",
		.classes    = "text-[10px] bg-muted text-muted-foreground rounded-full px-1.5 py-0.5 leading-none",
		.text       = "0",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = 0.0f,
		.h          = 0.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	/* 19: Review diff stats (+N/-N) */
	{
		.id         = CSG_AUX_NODE_REVIEW_STATS,
		.parent_id  = CSG_AUX_NODE_HEADER_REVIEW,
		.tag        = "div",
		.dom_id     = "review-changes-diff-stats",
		.classes    = "flex items-center gap-1 text-sm font-medium shrink-0 tabular-nums",
		.text       = "+0 -0",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = 0.0f,
		.h          = 0.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	/* 20: Review close button */
	{
		.id         = CSG_AUX_NODE_REVIEW_CLOSE,
		.parent_id  = CSG_AUX_NODE_HEADER_REVIEW,
		.tag        = "button",
		.dom_id     = "review-changes-close",
		.classes    = "flex items-center justify-center h-7 w-7 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary cursor-pointer transition-colors border-none bg-transparent outline-none",
		.text       = "Close Review Changes",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = 28.0f,
		.h          = 28.0f,
		.event_id   = CSG_AUX_EV_CLOSE_REVIEW,
		.event_mask = CSG_TERM_EVMASK_CLICK
	},
	/* 21: Review main diff scroll region */
	{
		.id         = CSG_AUX_NODE_REVIEW_MAIN,
		.parent_id  = CSG_AUX_NODE_BODY,
		.tag        = "div",
		.dom_id     = "review-changes-main",
		.classes    = "h-full overflow-y-auto outline-none flex-1 min-w-0 bg-background",
		.text       = "",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = 0.0f,
		.h          = 0.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	/* 22: Review file sidebar (w-72 max-w-[40%]) */
	{
		.id         = CSG_AUX_NODE_REVIEW_SIDEBAR,
		.parent_id  = CSG_AUX_NODE_BODY,
		.tag        = "aside",
		.dom_id     = "review-changes-sidebar",
		.classes    = "w-72 max-w-[40%] shrink-0 border-l border-border h-full bg-background",
		.text       = "",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = CSG_AUX_REVIEW_SIDEBAR_W,
		.h          = 0.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	/* 23: Review agentEdits group section */
	{
		.id         = CSG_AUX_NODE_REVIEW_SECTION,
		.parent_id  = CSG_AUX_NODE_REVIEW_SIDEBAR,
		.tag        = "div",
		.dom_id     = "review-changes-section-agentEdits",
		.classes    = "w-full flex flex-col gap-2",
		.text       = "Uncommitted",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = 0.0f,
		.h          = 0.0f,
		.event_id   = CSG_AUX_EV_TOGGLE_GROUP,
		.event_mask = CSG_TERM_EVMASK_CLICK
	},
	/* 24: Changed file row */
	{
		.id         = CSG_AUX_NODE_REVIEW_FILE_ROW,
		.parent_id  = CSG_AUX_NODE_REVIEW_SECTION,
		.tag        = "div",
		.dom_id     = "changed-file-row",
		.classes    = "flex w-full items-center justify-between gap-1.5 px-2 py-1 min-w-0 cursor-pointer group/file-title rounded-lg hover:bg-secondary",
		.text       = "",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = 0.0f,
		.h          = 0.0f,
		.event_id   = CSG_AUX_EV_JUMP_FILE,
		.event_mask = CSG_TERM_EVMASK_CLICK
	},
	/* 25: Review loading state */
	{
		.id         = CSG_AUX_NODE_REVIEW_LOADING,
		.parent_id  = CSG_AUX_NODE_BODY,
		.tag        = "div",
		.dom_id     = "review-changes-loading",
		.classes    = "flex items-center justify-center h-full w-full bg-background",
		.text       = "Loading review changes...",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = 0.0f,
		.h          = 0.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	/* 26: Review empty state */
	{
		.id         = CSG_AUX_NODE_REVIEW_EMPTY,
		.parent_id  = CSG_AUX_NODE_REVIEW_MAIN,
		.tag        = "div",
		.dom_id     = "review-changes-empty",
		.classes    = "w-full h-full flex flex-col items-center justify-center p-4 text-secondary-foreground text-sm",
		.text       = "No file changes",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = 0.0f,
		.h          = 0.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	/* 27: Toggle Side Panel button ([data-testid="toggle-aux-sidebar"]) */
	{
		.id         = CSG_AUX_NODE_TOGGLE_BTN,
		.parent_id  = CSG_AUX_NODE_ROOT,
		.tag        = "button",
		.dom_id     = "toggle-aux-sidebar",
		.classes    = "agy-button agy-button-icon-lg inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 h-7 w-7 shrink-0 rounded-lg group bg-transparent text-secondary-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary",
		.text       = "Toggle Side Panel",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = 28.0f,
		.h          = 28.0f,
		.event_id   = CSG_AUX_EV_TOGGLE_SIDE_PANEL,
		.event_mask = CSG_TERM_EVMASK_CLICK
	}
};

static const csg_uikit_token_t k_aux_tokens[] = {
	{ "--background",           "#070708" },
	{ "--foreground",           "#FFFFFF" },
	{ "--border",               "rgb(255 255 255 / 0.06)" },
	{ "--muted",                "rgb(255 255 255 / 0.042)" },
	{ "--muted-foreground",     "#87888F" },
	{ "--secondary",            "rgb(255 255 255 / 0.075)" },
	{ "--secondary-foreground", "#BCBDC6" },
	{ "--primary",              "#2F71E3" },
	{ "--strip-row-height",     "40px" },
	{ "--strip-top-padding",    "0px" },
	{ "--right-cluster-width",  "76px" },
	{ "--ease-expo-out",        "cubic-bezier(0.16, 1, 0.3, 1)" }
};

static const csg_uikit_event_binding_t k_aux_events[] = {
	{ CSG_AUX_EV_SELECT_TAB,        "click", "aux.select_tab" },
	{ CSG_AUX_EV_CLOSE_TAB,         "click", "aux.close_tab" },
	{ CSG_AUX_EV_CLOSE_PANEL,       "click", "aux.close_panel" },
	{ CSG_AUX_EV_CLOSE_REVIEW,      "click", "aux.close_review" },
	{ CSG_AUX_EV_TOGGLE_GROUP,      "click", "aux.toggle_group" },
	{ CSG_AUX_EV_TOGGLE_FILE,       "click", "aux.toggle_file" },
	{ CSG_AUX_EV_JUMP_FILE,         "click", "aux.jump_file" },
	{ CSG_AUX_EV_TOGGLE_SIDE_PANEL, "click", "aux.toggle_side_panel" },
	{ CSG_AUX_EV_MOBILE_SWITCH,     "click", "aux.mobile_switch" },
	{ CSG_AUX_EV_MOBILE_CLOSE,      "click", "aux.mobile_close" }
};

static const csg_uikit_surface_t k_aux_surface = {
	.name        = "aux",
	.nodes       = k_aux_nodes,
	.node_count  = sizeof(k_aux_nodes) / sizeof(k_aux_nodes[0]),
	.tokens      = k_aux_tokens,
	.token_count = sizeof(k_aux_tokens) / sizeof(k_aux_tokens[0]),
	.events      = k_aux_events,
	.event_count = sizeof(k_aux_events) / sizeof(k_aux_events[0])
};

/* Verbatim Material Symbols weight-300 icons (parity/dom/live_rip) */
static const csg_uikit_aux_icon_t k_aux_icons[CSG_AUX_ICON_COUNT] = {
	{
		.name       = "close",
		.view_box   = "0 -960 960 960",
		.width      = 14u,
		.height     = 14u,
		.path_count = 1u,
		.paths      = {
			"M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z",
			NULL, NULL
		}
	},
	{
		.name       = "file",
		.view_box   = "0 -960 960 960",
		.width      = 16u,
		.height     = 16u,
		.path_count = 1u,
		.paths      = {
			"M252.31-100Q222-100 201-121t-21-51.31V-787.69Q180-818 201-839t51.31-21H570L780-650v477.69Q780-142 759-121t-51.31,21H252.31ZM540-620V-800H252.31q-4.62,0-8.46,3.85T240-787.69v615.38q0,4.62 3.85,8.46t8.46,3.85H707.69q4.62,0 8.46-3.85t3.85-8.46V-620H540ZM240-800v180V-800v180v447.69q0,4.62 0,8.46t0,3.85t0-3.85t0-8.46V-787.69q0-4.62 0-8.46t0-3.85Z",
			NULL, NULL
		}
	},
	{
		.name       = "review",
		.view_box   = "0 -960 960 960",
		.width      = 16u,
		.height     = 16u,
		.path_count = 1u,
		.paths      = {
			"M510-530h60v-80h80v-60H570v-80H510v80H430v60h80v80ZM430-370H650v-60H430v60ZM332.31-220Q302-220 281-241t-21-51.31V-827.69Q260-858 281-879t51.31-21H610L820-690v397.69Q820-262 799-241t-51.31,21H332.31Zm0-60H747.69q4.62,0 8.46-3.85t3.85-8.46V-660L580-840H332.31q-4.62,0-8.46,3.85T320-827.69v535.38q0,4.62 3.85,8.46t8.46,3.85Zm-160,220Q142-60 121-81t-21-51.31V-660h60v527.69q0,4.62 3.85,8.46t8.46,3.85H580v60H172.31ZM320-280q0,0 0-3.85t0-8.46V-827.69q0-4.62 0-8.46t0-3.85v180v367.69q0,4.62 0,8.46t0,3.85Z",
			NULL, NULL
		}
	},
	{
		.name       = "terminal",
		.view_box   = "0 0 24 24",
		.width      = 16u,
		.height     = 16u,
		.path_count = 3u,
		.paths      = {
			"M4.02975 19.9703C4.38308 20.3234 4.80908 20.5 5.30775 20.5H18.6923C19.1909 20.5 19.6169 20.3234 19.9703 19.9703C20.3234 19.6169 20.5 19.1909 20.5 18.6923V5.30775C20.5 4.80908 20.3234 4.38308 19.9703 4.02975C19.6169 3.67658 19.1909 3.5 18.6923 3.5H5.30775C4.80908 3.5 4.38308 3.67658 4.02975 4.02975C3.67658 4.38308 3.5 4.80908 3.5 5.30775V18.6923C3.5 19.1909 3.67658 19.6169 4.02975 19.9703ZM5.09625 5.09625C5.16025 5.03208 5.23075 5 5.30775 5H18.6923C18.7693 5 18.8398 5.03208 18.9038 5.09625C18.9679 5.16025 19 5.23075 19 5.30775V18.6923C19 18.7693 18.9679 18.8398 18.9038 18.9038C18.8398 18.9679 18.7693 19 18.6923 19H5.30775C5.23075 19 5.16025 18.9679 5.09625 18.9038C5.03208 18.8398 5 18.7693 5 18.6923V5.30775C5 5.23075 5.03208 5.16025 5.09625 5.09625Z",
			"M11.25 15.8122C11.0375 15.8122 10.8594 15.7403 10.7158 15.5965C10.5719 15.4526 10.5 15.2745 10.5 15.062C10.5 14.8493 10.5719 14.6712 10.7158 14.5277C10.8594 14.384 11.0375 14.3122 11.25 14.3122H15.25C15.4625 14.3122 15.6406 14.3841 15.7842 14.528C15.9281 14.6718 16 14.85 16 15.0625C16 15.2751 15.9281 15.4532 15.7842 15.5967C15.6406 15.7404 15.4625 15.8122 15.25 15.8122H11.25Z",
			"M7.223 8.49222L8.72689 9.99995L7.22795 11.4915C7.07928 11.6401 7.00495 11.8167 7.00495 12.0212C7.00495 12.2257 7.07928 12.4023 7.22795 12.551C7.37661 12.6996 7.5517 12.774 7.7532 12.774C7.95453 12.774 8.1307 12.6996 8.2817 12.551L10.2076 10.6327C10.3883 10.4519 10.4786 10.2409 10.4786 9.99995C10.4786 9.75895 10.3883 9.54803 10.2076 9.3672L8.27675 7.43272C8.12575 7.28405 7.94959 7.20972 7.74825 7.20972C7.54675 7.20972 7.37166 7.28405 7.223 7.43272C7.07433 7.58138 7 7.75797 7 7.96247C7 8.16697 7.07433 8.34355 7.223 8.49222Z"
		}
	},
	{
		.name       = "browser",
		.view_box   = "0 -960 960 960",
		.width      = 16u,
		.height     = 16u,
		.path_count = 1u,
		.paths      = {
			"M332.5-129.96q-69.35-29.96-120.96-81.58T129.96-332.5T100-480.31t29.96-147.5t81.58-120.65T332.5-830.04T480.31-860t147.5,29.96t120.65,81.58t81.58,120.65T860-480.31T830.04-332.5T748.46-211.54T627.81-129.96T480.31-100T332.5-129.96ZM480-160.85q30.62-40.62 51.54-81.92t34.08-90.31H394.38q13.92,50.54 34.46,91.85T480-160.85Zm-77.46-11q-23-33-41.31-75.04t-28.46-86.19H197.08q31.69,62.31 85,104.69t120.46,56.54Zm154.92,0Q624.61-186 677.92-228.38t85-104.69H627.23q-12.08,44.54-30.39,86.58t-39.39,74.65ZM171.92-393.08H320.62q-3.77-22.31-5.46-43.73T313.46-480t1.69-43.19t5.46-43.73H171.92q-5.77,20.38-8.85,42.38T160-480t3.08,44.54t8.85,42.38Zm208.69,0H579.39q3.77-22.31 5.46-43.35T586.54-480t-1.69-43.58t-5.46-43.35H380.61q-3.77,22.31-5.46,43.35T373.46-480t1.69,43.58t5.46,43.35Zm258.77,0H788.08q5.77-20.38 8.85-42.38T800-480t-3.08-44.54t-8.85-42.38H639.38q3.77,22.31 5.46,43.73T646.54-480t-1.69,43.19t-5.46,43.73ZM627.23-626.92H762.92Q730.85-690 678.5-731.62T557.46-788.54q23,34.92 40.92,76.39t28.85,85.23Zm-232.85,0H565.62q-13.92-50.15-35.04-92.42T480-799.15q-29.46,37.54-50.58,79.81t-35.04,92.42Zm-197.31,0H332.77q10.92-43.77 28.85-85.23t40.92-76.39q-69.08,15.31-121.23,57.12t-84.23,104.5Z",
			NULL, NULL
		}
	},
	{
		.name       = "overview",
		.view_box   = "0 -960 960 960",
		.width      = 18u,
		.height     = 18u,
		.path_count = 1u,
		.paths      = {
			"M290-290H550v-60H290v60Zm0-160H670v-60H290v60Zm0-160H670v-60H290v60ZM212.31-140Q182-140 161-161t-21-51.31V-747.69Q140-778 161-799t51.31-21H747.69Q778-820 799-799t21,51.31v535.38Q820-182 799-161t-51.31,21H212.31Zm0-60H747.69q4.62,0 8.46-3.85t3.85-8.46V-747.69q0-4.62-3.85-8.46T747.69-760H212.31q-4.62,0-8.46,3.85T200-747.69v535.38q0,4.62 3.85,8.46t8.46,3.85ZM200-760q0,0 0,3.46t0,8.85v535.38q0,5.39 0,8.85t0,3.46t0-3.46t0-8.85V-747.69q0-5.39 0-8.85t0-3.46Z",
			NULL, NULL
		}
	},
	{
		.name       = "tab",
		.view_box   = "0 -960 960 960",
		.width      = 18u,
		.height     = 18u,
		.path_count = 1u,
		.paths      = {
			"M212.31-140q-29.92,0-51.11-21.19T140-212.31V-747.69q0-29.92 21.19-51.11T212.31-820H747.69q29.92,0 51.11,21.19T820-747.69v535.38q0,29.92-21.19,51.11T747.69-140H212.31ZM640-200H747.69q4.62,0 8.46,0t3.85,0V-747.69q0-4.62-3.85-8.46T747.69-760H640v560Zm-60,0V-760H212.31q-4.62,0-8.46,3.85T200-747.69v535.38q0,4.62 3.85,8.46t8.46,3.85H580Zm60,0H747.69q4.62,0 8.46,0t3.85,0t-3.85,0t-8.46,0H640Z",
			NULL, NULL
		}
	},
	{
		.name       = "chevron_right",
		.view_box   = "0 -960 960 960",
		.width      = 14u,
		.height     = 14u,
		.path_count = 1u,
		.paths      = {
			"M517.85-480L354.92-642.92q-8.31-8.31-8.5-20.88t8.5-21.27T376-693.77t21.08,8.69L576.85-505.31q5.62,5.62 7.92,11.85T587.08-480t-2.31,13.46t-7.92,11.85L397.08-274.92q-8.31,8.31-20.88,8.5t-21.27-8.5T346.23-296t8.69-21.08L517.85-480Z",
			NULL, NULL
		}
	},
	{
		.name       = "keep",
		.view_box   = "0 -960 960 960",
		.width      = 16u,
		.height     = 16u,
		.path_count = 1u,
		.paths      = {
			"M640-760v280l68 68q6 6 9 13.5t3 15.5v23q0 17-11.5 28.5T680-320H520v234q0 17-11.5 28.5T480-46q-17 0-28.5-11.5T440-86v-234H280q-17 0-28.5-11.5T240-360v-23q0-8 3-15.5t9-13.5l68-68v-280h-40q-17 0-28.5-11.5T240-800q0-17 11.5-28.5T280-840h400q17 0 28.5 11.5T720-800q0 17-11.5 28.5T680-760h-40Z",
			NULL, NULL
		}
	}
};

static const csg_uikit_aux_tab_desc_t k_aux_tabs[] = {
	{ "overview", "Overview",       "overview", true,  false },
	{ "review",   "Review Changes", "review",   false, true  },
	{ "files",    "Files",          "file",     false, true  },
	{ "browser",  "Browser",        "browser",  false, true  },
	{ "terminal", "Terminal",       "terminal", false, true  }
};

const csg_uikit_surface_t *csg_uikit_aux_surface(void) {
	return &k_aux_surface;
}

const csg_uikit_node_t *csg_uikit_aux_find_node(uint16_t id) {
	for (size_t i = 0; i < k_aux_surface.node_count; i++) {
		if (k_aux_nodes[i].id == id) return &k_aux_nodes[i];
	}
	return NULL;
}

const char *csg_uikit_aux_find_token(const char *css_var) {
	if (!css_var) return NULL;
	for (size_t i = 0; i < k_aux_surface.token_count; i++) {
		if (strcmp(k_aux_tokens[i].css_var, css_var) == 0) {
			return k_aux_tokens[i].value;
		}
	}
	return NULL;
}

const csg_uikit_event_binding_t *csg_uikit_aux_find_event(uint16_t event_id) {
	for (size_t i = 0; i < k_aux_surface.event_count; i++) {
		if (k_aux_events[i].event_id == event_id) {
			return &k_aux_events[i];
		}
	}
	return NULL;
}

const csg_uikit_aux_icon_t *csg_uikit_aux_icon_by_id(csg_aux_icon_id_t id) {
	if ((int)id < 0 || (int)id >= (int)CSG_AUX_ICON_COUNT) return NULL;
	return &k_aux_icons[(size_t)id];
}

const csg_uikit_aux_icon_t *csg_uikit_aux_find_icon(const char *name) {
	if (!name) return NULL;
	for (size_t i = 0; i < (size_t)CSG_AUX_ICON_COUNT; i++) {
		if (strcmp(k_aux_icons[i].name, name) == 0) {
			return &k_aux_icons[i];
		}
	}
	return NULL;
}

const csg_uikit_aux_tab_desc_t *csg_uikit_aux_tabs(size_t *out_count) {
	if (out_count) *out_count = sizeof(k_aux_tabs) / sizeof(k_aux_tabs[0]);
	return k_aux_tabs;
}

const csg_uikit_aux_tab_desc_t *csg_uikit_aux_find_tab(const char *id) {
	if (!id) return NULL;
	size_t n = sizeof(k_aux_tabs) / sizeof(k_aux_tabs[0]);
	for (size_t i = 0; i < n; i++) {
		if (strcmp(k_aux_tabs[i].id, id) == 0) {
			return &k_aux_tabs[i];
		}
	}
	return NULL;
}

/* --- CSG1 wire codec for terminal RPCs (zero heap allocation) --- */

size_t csg_term_wire_encode(uint8_t *out, size_t cap, const csg_term_wire_msg_t *msg) {
	if (!out || !msg) return 0;
	if (msg->data_len > CSG_TERM_WIRE_MAX_DATA) return 0;
	size_t total = CSG_TERM_WIRE_HEADER_LEN + (size_t)msg->data_len;
	if (cap < total) return 0;

	csg_put_u16(out + 0, CSG_TERM_WIRE_MAGIC);
	out[2] = msg->op;
	out[3] = msg->flags;
	csg_put_u16(out + 4, msg->term_id);
	csg_put_u16(out + 6, msg->data_len);
	if (msg->data_len > 0) {
		memcpy(out + CSG_TERM_WIRE_HEADER_LEN, msg->data, msg->data_len);
	}
	return total;
}

bool csg_term_wire_decode(const uint8_t *in, size_t len, csg_term_wire_msg_t *out) {
	if (!in || !out || len < CSG_TERM_WIRE_HEADER_LEN) return false;
	uint16_t magic = csg_get_u16(in + 0);
	if (magic != CSG_TERM_WIRE_MAGIC) return false;
	uint16_t dlen = csg_get_u16(in + 6);
	if (dlen > CSG_TERM_WIRE_MAX_DATA) return false;
	if (len < CSG_TERM_WIRE_HEADER_LEN + (size_t)dlen) return false;

	out->op       = in[2];
	out->flags    = in[3];
	out->term_id  = csg_get_u16(in + 4);
	out->data_len = dlen;
	if (dlen > 0) {
		memcpy(out->data, in + CSG_TERM_WIRE_HEADER_LEN, dlen);
	}
	if (dlen < CSG_TERM_WIRE_MAX_DATA) {
		out->data[dlen] = '\0';
	}
	return true;
}

csg_err_t csg_term_transport_send(csg_transport_t *t, const csg_term_wire_msg_t *msg) {
	if (!t || !msg) return CSG_ERR_INVALID;
	uint8_t buf[CSG_TERM_WIRE_HEADER_LEN + CSG_TERM_WIRE_MAX_DATA];
	size_t n = csg_term_wire_encode(buf, sizeof(buf), msg);
	if (n == 0) return CSG_ERR_INVALID;
	return csg_transport_send(t, CSG_CHAN_RELIABLE_ORDERED, buf, n);
}

bool csg_term_transport_recv(csg_transport_t *t, csg_term_wire_msg_t *out) {
	if (!t || !out) return false;
	uint8_t buf[CSG_TERM_WIRE_HEADER_LEN + CSG_TERM_WIRE_MAX_DATA];
	csg_channel_t ch = CSG_CHAN_UNRELIABLE;
	int n = csg_transport_recv(t, buf, sizeof(buf), &ch);
	if (n <= 0) return false;
	return csg_term_wire_decode(buf, (size_t)n, out);
}
