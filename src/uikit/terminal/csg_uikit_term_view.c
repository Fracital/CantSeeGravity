#include "uikit/terminal/csg_uikit_term_view.h"

#include <string.h>

/*
 * Static-const terminal view surface descriptor matching
 * web/ui/terminal/index.html and web/ui/terminal/terminal.js.
 *
 * Zero heap allocation, zero stdio, zero idle timers, plain ASCII.
 */

static const csg_uikit_node_t k_term_view_nodes[] = {
	{
		.id         = CSG_TV_NODE_ROOT,
		.parent_id  = 0,
		.tag        = "section",
		.dom_id     = "bottom-terminal-panel",
		.classes    = "relative flex-1 w-full bg-background flex flex-col min-h-0",
		.text       = "",
		.x          = 0.0f,
		.y          = 663.0f,
		.w          = 1829.0f,
		.h          = 320.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	{
		.id         = CSG_TV_NODE_RESIZE_HANDLE,
		.parent_id  = CSG_TV_NODE_ROOT,
		.tag        = "div",
		.dom_id     = "bottom-terminal-panel-resize-handle",
		.classes    = "hidden absolute -top-1 left-0 right-0 h-2 cursor-row-resize z-10 touch-none",
		.text       = "",
		.x          = 0.0f,
		.y          = 660.0f,
		.w          = 1829.0f,
		.h          = 8.0f,
		.event_id   = CSG_TV_EV_RESIZE_PANEL,
		.event_mask = CSG_TERM_VIEW_EVMASK_CLICK
	},
	{
		.id         = CSG_TV_NODE_HEADER,
		.parent_id  = CSG_TV_NODE_ROOT,
		.tag        = "header",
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
	{
		.id         = CSG_TV_NODE_TITLE,
		.parent_id  = CSG_TV_NODE_HEADER,
		.tag        = "span",
		.dom_id     = "bottom-terminal-panel-title",
		.classes    = "text-muted-foreground truncate min-w-0 text-sm",
		.text       = "Terminal",
		.x          = 12.0f,
		.y          = 674.0f,
		.w          = 48.0f,
		.h          = 16.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	{
		.id         = CSG_TV_NODE_CWD_BREADCRUMB,
		.parent_id  = CSG_TV_NODE_HEADER,
		.tag        = "span",
		.dom_id     = "terminal-cwd-breadcrumb",
		.classes    = "ml-2 text-xs font-mono text-muted-foreground truncate min-w-0 max-w-[260px]",
		.text       = "~",
		.x          = 68.0f,
		.y          = 674.0f,
		.w          = 140.0f,
		.h          = 16.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	{
		.id         = CSG_TV_NODE_EXIT_BADGE,
		.parent_id  = CSG_TV_NODE_HEADER,
		.tag        = "span",
		.dom_id     = "terminal-exit-code",
		.classes    = "ml-2 text-xs font-mono text-muted-foreground",
		.text       = "",
		.x          = 216.0f,
		.y          = 674.0f,
		.w          = 48.0f,
		.h          = 16.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	{
		.id         = CSG_TV_NODE_PW_WARNING,
		.parent_id  = CSG_TV_NODE_HEADER,
		.tag        = "span",
		.dom_id     = "terminal-password-warning",
		.classes    = "csg-term-hidden ml-2 inline-flex items-center text-xs text-muted-foreground",
		.text       = "",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = 0.0f,
		.h          = 0.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	{
		.id         = CSG_TV_NODE_SPACER,
		.parent_id  = CSG_TV_NODE_HEADER,
		.tag        = "div",
		.dom_id     = "bottom-terminal-panel-spacer",
		.classes    = "flex-1",
		.text       = "",
		.x          = 270.0f,
		.y          = 682.0f,
		.w          = 1420.0f,
		.h          = 0.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	{
		.id         = CSG_TV_NODE_SHELL_DROPDOWN,
		.parent_id  = CSG_TV_NODE_HEADER,
		.tag        = "div",
		.dom_id     = "",
		.classes    = "csg-term-dropdown",
		.text       = "",
		.x          = 1698.0f,
		.y          = 668.0f,
		.w          = 64.0f,
		.h          = 28.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	{
		.id         = CSG_TV_NODE_ACTIVE_SHELL,
		.parent_id  = CSG_TV_NODE_SHELL_DROPDOWN,
		.tag        = "button",
		.dom_id     = "bottom-terminal-panel-active-shell",
		.classes    = "inline-flex items-center gap-1.5 h-7 px-2 rounded-md text-sm text-foreground hover:bg-secondary border-0 bg-transparent cursor-pointer min-w-0",
		.text       = "",
		.x          = 1698.0f,
		.y          = 668.0f,
		.w          = 64.0f,
		.h          = 28.0f,
		.event_id   = CSG_TV_EV_SELECT_PROCESS,
		.event_mask = CSG_TERM_VIEW_EVMASK_CLICK
	},
	{
		.id         = CSG_TV_NODE_SHELL_LABEL,
		.parent_id  = CSG_TV_NODE_ACTIVE_SHELL,
		.tag        = "span",
		.dom_id     = "",
		.classes    = "truncate font-normal",
		.text       = "bash",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = 36.0f,
		.h          = 16.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	{
		.id         = CSG_TV_NODE_SHELL_MENU,
		.parent_id  = CSG_TV_NODE_SHELL_DROPDOWN,
		.tag        = "div",
		.dom_id     = "",
		.classes    = "csg-term-dropdown-menu",
		.text       = "",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = 160.0f,
		.h          = 64.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	{
		.id         = CSG_TV_NODE_MENU_SPLIT,
		.parent_id  = CSG_TV_NODE_SHELL_MENU,
		.tag        = "button",
		.dom_id     = "bottom-terminal-panel-menu-split",
		.classes    = "csg-term-menu-item",
		.text       = "Split Terminal",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = 160.0f,
		.h          = 30.0f,
		.event_id   = CSG_TV_EV_SPLIT_TERMINAL,
		.event_mask = CSG_TERM_VIEW_EVMASK_CLICK
	},
	{
		.id         = CSG_TV_NODE_MENU_KILL,
		.parent_id  = CSG_TV_NODE_SHELL_MENU,
		.tag        = "button",
		.dom_id     = "bottom-terminal-panel-menu-kill",
		.classes    = "csg-term-menu-item destructive",
		.text       = "Kill Terminal",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = 160.0f,
		.h          = 30.0f,
		.event_id   = CSG_TV_EV_KILL_TERMINAL,
		.event_mask = CSG_TERM_VIEW_EVMASK_CLICK
	},
	{
		.id         = CSG_TV_NODE_BTN_NEW,
		.parent_id  = CSG_TV_NODE_HEADER,
		.tag        = "button",
		.dom_id     = "bottom-terminal-panel-new",
		.classes    = "csg-term-icon-btn",
		.text       = "+",
		.x          = 1765.0f,
		.y          = 668.0f,
		.w          = 28.0f,
		.h          = 28.0f,
		.event_id   = CSG_TV_EV_NEW_TERMINAL,
		.event_mask = CSG_TERM_VIEW_EVMASK_CLICK
	},
	{
		.id         = CSG_TV_NODE_BTN_CLOSE,
		.parent_id  = CSG_TV_NODE_HEADER,
		.tag        = "button",
		.dom_id     = "bottom-terminal-panel-close",
		.classes    = "csg-term-icon-btn",
		.text       = "x",
		.x          = 1795.0f,
		.y          = 668.0f,
		.w          = 28.0f,
		.h          = 28.0f,
		.event_id   = CSG_TV_EV_CLOSE_PANEL,
		.event_mask = CSG_TERM_VIEW_EVMASK_CLICK
	},
	{
		.id         = CSG_TV_NODE_BODY,
		.parent_id  = CSG_TV_NODE_ROOT,
		.tag        = "div",
		.dom_id     = "bottom-terminal-panel-body",
		.classes    = "flex-1 min-h-0 min-w-0 flex flex-row relative",
		.text       = "",
		.x          = 0.0f,
		.y          = 700.0f,
		.w          = 1829.0f,
		.h          = 283.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	{
		.id         = CSG_TV_NODE_TAB_SURFACE,
		.parent_id  = CSG_TV_NODE_BODY,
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
	{
		.id         = CSG_TV_NODE_SPLIT_CONTAINER,
		.parent_id  = CSG_TV_NODE_TAB_SURFACE,
		.tag        = "div",
		.dom_id     = "terminal-split-container",
		.classes    = "flex flex-row w-full h-full min-w-0 min-h-0 flex-1",
		.text       = "",
		.x          = 0.0f,
		.y          = 700.0f,
		.w          = 1829.0f,
		.h          = 283.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	{
		.id         = CSG_TV_NODE_PANE_0,
		.parent_id  = CSG_TV_NODE_SPLIT_CONTAINER,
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
	{
		.id         = CSG_TV_NODE_ACTIVE,
		.parent_id  = CSG_TV_NODE_PANE_0,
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
	{
		.id         = CSG_TV_NODE_VIEWPORT,
		.parent_id  = CSG_TV_NODE_ACTIVE,
		.tag        = "div",
		.dom_id     = "terminal-scrollback-viewport",
		.classes    = "xterm-viewport",
		.text       = "",
		.x          = 0.0f,
		.y          = 700.0f,
		.w          = 1829.0f,
		.h          = 283.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	{
		.id         = CSG_TV_NODE_SCREEN,
		.parent_id  = CSG_TV_NODE_VIEWPORT,
		.tag        = "div",
		.dom_id     = "",
		.classes    = "xterm-screen",
		.text       = "",
		.x          = 0.0f,
		.y          = 700.0f,
		.w          = 1829.0f,
		.h          = 283.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	{
		.id         = CSG_TV_NODE_PROMPT_FORM,
		.parent_id  = CSG_TV_NODE_SCREEN,
		.tag        = "form",
		.dom_id     = "",
		.classes    = "csg-term-prompt-row",
		.text       = "",
		.x          = 0.0f,
		.y          = 700.0f,
		.w          = 1829.0f,
		.h          = 20.0f,
		.event_id   = CSG_TV_EV_COMMAND_SUBMIT,
		.event_mask = CSG_TERM_VIEW_EVMASK_SUBMIT
	},
	{
		.id         = CSG_TV_NODE_PROMPT,
		.parent_id  = CSG_TV_NODE_PROMPT_FORM,
		.tag        = "span",
		.dom_id     = "terminal-prompt",
		.classes    = "shrink-0 text-muted-foreground",
		.text       = "~ $",
		.x          = 0.0f,
		.y          = 700.0f,
		.w          = 32.0f,
		.h          = 20.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	{
		.id         = CSG_TV_NODE_COMMAND_INPUT,
		.parent_id  = CSG_TV_NODE_PROMPT_FORM,
		.tag        = "input",
		.dom_id     = "terminal-command-input",
		.classes    = "csg-term-input",
		.text       = "",
		.x          = 36.0f,
		.y          = 700.0f,
		.w          = 1793.0f,
		.h          = 20.0f,
		.event_id   = CSG_TV_EV_COMMAND_INPUT,
		.event_mask = (uint8_t)(CSG_TERM_VIEW_EVMASK_INPUT | CSG_TERM_VIEW_EVMASK_KEYDOWN)
	},
	{
		.id         = CSG_TV_NODE_PW_BLOCKED,
		.parent_id  = CSG_TV_NODE_ACTIVE,
		.tag        = "div",
		.dom_id     = "terminal-password-prompt-blocked",
		.classes    = "absolute inset-x-3 top-2 z-20 rounded-lg border border-amber-500/40 bg-card p-3 shadow-lg flex flex-col gap-2 text-sm text-foreground csg-term-hidden",
		.text       = "Password Prompt Blocked",
		.x          = 12.0f,
		.y          = 8.0f,
		.w          = 480.0f,
		.h          = 96.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	{
		.id         = CSG_TV_NODE_PW_ALLOW,
		.parent_id  = CSG_TV_NODE_PW_BLOCKED,
		.tag        = "button",
		.dom_id     = "terminal-allow-non-corp-password",
		.classes    = "px-2.5 py-1 rounded-md bg-secondary text-foreground text-sm cursor-pointer border-0",
		.text       = "Allow Next Non-Corp Prompt",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = 192.0f,
		.h          = 28.0f,
		.event_id   = CSG_TV_EV_ALLOW_NON_CORP_PW,
		.event_mask = CSG_TERM_VIEW_EVMASK_CLICK
	},
	{
		.id         = CSG_TV_NODE_PW_DISMISS,
		.parent_id  = CSG_TV_NODE_PW_BLOCKED,
		.tag        = "button",
		.dom_id     = "terminal-dismiss-password-warning",
		.classes    = "px-2.5 py-1 rounded-md text-muted-foreground hover:text-foreground transition-colors cursor-pointer border-0 bg-transparent",
		.text       = "Dismiss",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = 64.0f,
		.h          = 28.0f,
		.event_id   = CSG_TV_EV_DISMISS_PW_WARN,
		.event_mask = CSG_TERM_VIEW_EVMASK_CLICK
	},
	{
		.id         = CSG_TV_NODE_SPLIT_DIVIDER,
		.parent_id  = CSG_TV_NODE_SPLIT_CONTAINER,
		.tag        = "div",
		.dom_id     = "terminal-split-divider-0",
		.classes    = "csg-term-hidden",
		.text       = "",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = 1.0f,
		.h          = 283.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	{
		.id         = CSG_TV_NODE_PANE_1,
		.parent_id  = CSG_TV_NODE_SPLIT_CONTAINER,
		.tag        = "div",
		.dom_id     = "terminal-pane-1",
		.classes    = "csg-term-hidden",
		.text       = "",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = 0.0f,
		.h          = 0.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	{
		.id         = CSG_TV_NODE_TAB_CONNECTING,
		.parent_id  = CSG_TV_NODE_TAB_SURFACE,
		.tag        = "div",
		.dom_id     = "terminal-tab-connecting",
		.classes    = "csg-term-hidden absolute inset-0 flex items-center justify-center h-full opacity-50 bg-background",
		.text       = "Connecting...",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = 0.0f,
		.h          = 0.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	{
		.id         = CSG_TV_NODE_SIDEBAR,
		.parent_id  = CSG_TV_NODE_BODY,
		.tag        = "aside",
		.dom_id     = "bottom-terminal-panel-sidebar",
		.classes    = "csg-term-hidden w-48 shrink-0 h-full border-l border-border bg-background flex flex-col min-h-0",
		.text       = "",
		.x          = 1637.0f,
		.y          = 700.0f,
		.w          = 192.0f,
		.h          = 283.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	{
		.id         = CSG_TV_NODE_TASKS_SIDEBAR,
		.parent_id  = CSG_TV_NODE_SIDEBAR,
		.tag        = "div",
		.dom_id     = "terminals-and-tasks-sidebar",
		.classes    = "flex flex-col gap-px overflow-y-auto h-full w-full bg-background px-1 py-2",
		.text       = "",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = 192.0f,
		.h          = 283.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	{
		.id         = CSG_TV_NODE_SIDEBAR_LIST,
		.parent_id  = CSG_TV_NODE_TASKS_SIDEBAR,
		.tag        = "div",
		.dom_id     = "",
		.classes    = "flex-1 overflow-y-auto py-1.5 flex flex-col gap-0.5",
		.text       = "",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = 184.0f,
		.h          = 260.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	{
		.id         = CSG_TV_NODE_STANDALONE_VIEW,
		.parent_id  = CSG_TV_NODE_BODY,
		.tag        = "div",
		.dom_id     = "standalone-terminal-view",
		.classes    = "csg-term-hidden flex h-[100dvh] w-screen flex-col overflow-hidden bg-background",
		.text       = "",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = 0.0f,
		.h          = 0.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	{
		.id         = CSG_TV_NODE_STARTING,
		.parent_id  = CSG_TV_NODE_BODY,
		.tag        = "div",
		.dom_id     = "bottom-terminal-panel-starting",
		.classes    = "csg-term-hidden absolute inset-0 h-full flex items-center justify-center gap-2 text-muted-foreground bg-background",
		.text       = "Starting terminal...",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = 0.0f,
		.h          = 0.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	{
		.id         = CSG_TV_NODE_EMPTY_STATE,
		.parent_id  = CSG_TV_NODE_BODY,
		.tag        = "div",
		.dom_id     = "bottom-terminal-panel-empty",
		.classes    = "csg-term-hidden absolute inset-0 h-full flex flex-col items-center justify-center gap-3 text-muted-foreground bg-background",
		.text       = "No active terminals",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = 0.0f,
		.h          = 0.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	{
		.id         = CSG_TV_NODE_EMPTY_NEW_BTN,
		.parent_id  = CSG_TV_NODE_EMPTY_STATE,
		.tag        = "button",
		.dom_id     = "",
		.classes    = "px-3 py-1.5 rounded-md bg-secondary text-foreground text-sm cursor-pointer border-0 hover:opacity-90",
		.text       = "New Terminal",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = 112.0f,
		.h          = 30.0f,
		.event_id   = CSG_TV_EV_NEW_TERMINAL,
		.event_mask = CSG_TERM_VIEW_EVMASK_CLICK
	},
	{
		.id         = CSG_TV_NODE_SEL_POPUP,
		.parent_id  = CSG_TV_NODE_BODY,
		.tag        = "div",
		.dom_id     = "",
		.classes    = "csg-term-hidden absolute z-50 agy-selection-pill surface-glass flex rounded-md bg-muted text-foreground border border-border shadow-sm overflow-hidden",
		.text       = "",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = 180.0f,
		.h          = 30.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	{
		.id         = CSG_TV_NODE_SEL_QUOTE,
		.parent_id  = CSG_TV_NODE_SEL_POPUP,
		.tag        = "button",
		.dom_id     = "terminal-selection-popup-quote-button",
		.classes    = "flex items-center gap-1 justify-center px-2 py-1 transition-colors cursor-pointer hover:bg-secondary text-sm border-0 bg-transparent text-foreground",
		.text       = "Quote",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = 64.0f,
		.h          = 28.0f,
		.event_id   = CSG_TV_EV_QUOTE_SELECTION,
		.event_mask = CSG_TERM_VIEW_EVMASK_CLICK
	},
	{
		.id         = CSG_TV_NODE_SEL_SIDE_Q,
		.parent_id  = CSG_TV_NODE_SEL_POPUP,
		.tag        = "button",
		.dom_id     = "terminal-selection-popup-side-question-button",
		.classes    = "flex items-center gap-1 justify-center px-2 py-1 transition-colors cursor-pointer hover:bg-secondary text-sm border-0 border-l border-border bg-transparent text-foreground",
		.text       = "Side Question",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = 104.0f,
		.h          = 28.0f,
		.event_id   = CSG_TV_EV_SIDE_QUESTION,
		.event_mask = CSG_TERM_VIEW_EVMASK_CLICK
	},
	{
		.id         = CSG_TV_NODE_OUTPUT_CARD,
		.parent_id  = CSG_TV_NODE_ROOT,
		.tag        = "div",
		.dom_id     = "terminal-output-card",
		.classes    = "hidden group/terminal-card mt-0.5 flex flex-col overflow-hidden rounded-lg border border-border shadow-sm bg-background",
		.text       = "",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = 0.0f,
		.h          = 0.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	{
		.id         = CSG_TV_NODE_CARD_HEADER,
		.parent_id  = CSG_TV_NODE_OUTPUT_CARD,
		.tag        = "div",
		.dom_id     = "terminal-output-card-header",
		.classes    = "relative flex items-start gap-2 border-b border-border px-3 py-1.5 font-mono text-sm",
		.text       = "",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = 0.0f,
		.h          = 0.0f,
		.event_id   = 0,
		.event_mask = 0
	},
	{
		.id         = CSG_TV_NODE_CARD_COPY,
		.parent_id  = CSG_TV_NODE_CARD_HEADER,
		.tag        = "button",
		.dom_id     = "terminal-card-copy-button",
		.classes    = "cursor-pointer inline-flex items-center justify-center rounded-full p-1 text-secondary-foreground hover:text-foreground",
		.text       = "Copy",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = 24.0f,
		.h          = 24.0f,
		.event_id   = CSG_TV_EV_COPY_COMMAND,
		.event_mask = CSG_TERM_VIEW_EVMASK_CLICK
	},
	{
		.id         = CSG_TV_NODE_CARD_PRE,
		.parent_id  = CSG_TV_NODE_OUTPUT_CARD,
		.tag        = "pre",
		.dom_id     = "terminal-output-card-pre",
		.classes    = "max-h-[300px] overflow-auto whitespace-pre-wrap break-words px-3 py-2 font-mono text-sm m-0 text-foreground",
		.text       = "",
		.x          = 0.0f,
		.y          = 0.0f,
		.w          = 0.0f,
		.h          = 0.0f,
		.event_id   = 0,
		.event_mask = 0
	}
};

static const csg_uikit_token_t k_term_view_tokens[] = {
	{ "--background",       "var(--background)" },
	{ "--foreground",       "var(--foreground)" },
	{ "--secondary",        "var(--secondary)" },
	{ "--muted",            "var(--muted)" },
	{ "--muted-foreground", "var(--muted-foreground)" },
	{ "--border",           "var(--border)" },
	{ "--primary",          "var(--primary)" },
	{ "--error",            "var(--error)" },
	{ "--font-mono",        "'Google Sans Code', monospace" },
	{ "--gemini-stop-1",    CSG_TERM_VIEW_GEMINI_STOP_1 },
	{ "--gemini-stop-2",    CSG_TERM_VIEW_GEMINI_STOP_2 },
	{ "--gemini-stop-3",    CSG_TERM_VIEW_GEMINI_STOP_3 },
	{ "--gemini-stop-4",    CSG_TERM_VIEW_GEMINI_STOP_4 },
	{ "--gemini-stop-5",    CSG_TERM_VIEW_GEMINI_STOP_5 },
	{ "--gemini-stop-6",    CSG_TERM_VIEW_GEMINI_STOP_6 }
};

static const csg_uikit_event_binding_t k_term_view_events[] = {
	{ CSG_TV_EV_NEW_TERMINAL,      "click",   "terminal.new" },
	{ CSG_TV_EV_SPLIT_TERMINAL,    "click",   "terminal.split" },
	{ CSG_TV_EV_KILL_TERMINAL,     "click",   "terminal.kill" },
	{ CSG_TV_EV_CLOSE_PANEL,       "click",   "terminal.close_panel" },
	{ CSG_TV_EV_SELECT_PROCESS,    "click",   "terminal.select_process" },
	{ CSG_TV_EV_COMMAND_INPUT,     "input",   "terminal.command_input" },
	{ CSG_TV_EV_COMMAND_SUBMIT,    "submit",  "terminal.command_submit" },
	{ CSG_TV_EV_COMMAND_KEYDOWN,   "keydown", "terminal.command_keydown" },
	{ CSG_TV_EV_COPY_COMMAND,      "click",   "terminal.copy_command" },
	{ CSG_TV_EV_QUOTE_SELECTION,   "click",   "terminal.send_selection_to_agent" },
	{ CSG_TV_EV_SIDE_QUESTION,     "click",   "terminal.side_question_selection" },
	{ CSG_TV_EV_RESIZE_PANEL,      "click",   "terminal.resize_panel" },
	{ CSG_TV_EV_ALLOW_NON_CORP_PW, "click",   "terminal.allow_non_corp_password" },
	{ CSG_TV_EV_DISMISS_PW_WARN,   "click",   "terminal.dismiss_password_warning" }
};

static const csg_uikit_surface_t k_term_view_surface = {
	.name        = "terminal",
	.nodes       = k_term_view_nodes,
	.node_count  = sizeof(k_term_view_nodes) / sizeof(k_term_view_nodes[0]),
	.tokens      = k_term_view_tokens,
	.token_count = sizeof(k_term_view_tokens) / sizeof(k_term_view_tokens[0]),
	.events      = k_term_view_events,
	.event_count = sizeof(k_term_view_events) / sizeof(k_term_view_events[0])
};

static void tv_copy_str(char *dst, size_t cap, const char *src) {
	size_t i = 0;
	if (!dst || cap == 0u) return;
	if (!src) {
		dst[0] = '\0';
		return;
	}
	while (src[i] != '\0' && i + 1u < cap) {
		dst[i] = src[i];
		i++;
	}
	dst[i] = '\0';
}

static size_t tv_str_len(const char *s) {
	size_t n = 0;
	if (!s) return 0u;
	while (s[n] != '\0') n++;
	return n;
}

static bool tv_str_eq(const char *a, const char *b) {
	size_t i = 0;
	if (!a && !b) return true;
	if (!a || !b) return false;
	while (a[i] != '\0' && b[i] != '\0') {
		if (a[i] != b[i]) return false;
		i++;
	}
	return a[i] == b[i];
}

static uint32_t tv_format_u32(uint32_t val, char *out, size_t cap) {
	char tmp[12];
	size_t n = 0;
	size_t i = 0;
	if (!out || cap == 0u) return 0u;
	if (val == 0u) {
		if (cap < 2u) {
			out[0] = '\0';
			return 0u;
		}
		out[0] = '0';
		out[1] = '\0';
		return 1u;
	}
	while (val > 0u && n < sizeof(tmp)) {
		tmp[n++] = (char)('0' + (val % 10u));
		val /= 10u;
	}
	while (i < n && i + 1u < cap) {
		out[i] = tmp[n - 1u - i];
		i++;
	}
	out[i] = '\0';
	return (uint32_t)i;
}

uint32_t csg_term_view_format_exit_label(bool has_code, int32_t code, char *out, size_t cap) {
	const char prefix[] = "exit ";
	size_t pos = 0;
	uint32_t mag = 0;
	if (!out || cap == 0u) return 0u;
	out[0] = '\0';
	if (!has_code) return 0u;
	while (prefix[pos] != '\0' && pos + 1u < cap) {
		out[pos] = prefix[pos];
		pos++;
	}
	if (code < 0) {
		if (pos + 1u < cap) out[pos++] = '-';
		mag = (uint32_t)(-(int64_t)code);
	} else {
		mag = (uint32_t)code;
	}
	pos += tv_format_u32(mag, out + pos, cap - pos);
	if (pos < cap) out[pos] = '\0';
	return (uint32_t)pos;
}

const csg_uikit_surface_t *csg_uikit_term_view_surface(void) {
	return &k_term_view_surface;
}

const csg_uikit_node_t *csg_uikit_term_view_find_node(uint16_t id) {
	size_t i;
	for (i = 0; i < k_term_view_surface.node_count; i++) {
		if (k_term_view_nodes[i].id == id) return &k_term_view_nodes[i];
	}
	return NULL;
}

const char *csg_uikit_term_view_find_token(const char *css_var) {
	size_t i;
	if (!css_var) return NULL;
	for (i = 0; i < k_term_view_surface.token_count; i++) {
		if (tv_str_eq(k_term_view_tokens[i].css_var, css_var)) {
			return k_term_view_tokens[i].value;
		}
	}
	return NULL;
}

const csg_uikit_event_binding_t *csg_uikit_term_view_find_event(uint16_t event_id) {
	size_t i;
	for (i = 0; i < k_term_view_surface.event_count; i++) {
		if (k_term_view_events[i].event_id == event_id) return &k_term_view_events[i];
	}
	return NULL;
}

void csg_term_view_state_init(csg_term_view_state_t *st) {
	if (!st) return;
	memset(st, 0, sizeof(*st));
	tv_copy_str(st->title, sizeof(st->title), CSG_TERM_VIEW_DEFAULT_TITLE);
	tv_copy_str(st->cwd, sizeof(st->cwd), CSG_TERM_VIEW_DEFAULT_CWD);
	st->group_count     = 1u;
	st->pane_count      = 1u;
	st->active_pane_id  = 0u;
	st->exit_code       = 0;
	st->has_exit_code   = false;
	st->running         = false;
	st->initializing    = false;
	st->menu_open       = false;
	st->password_blocked = false;
	st->standalone_open = false;
	st->panel_height_px = CSG_TERM_VIEW_DEFAULT_H;
}

bool csg_term_view_set_cwd(csg_term_view_state_t *st, const char *cwd) {
	if (!st) return false;
	tv_copy_str(st->cwd, sizeof(st->cwd), (cwd && cwd[0]) ? cwd : CSG_TERM_VIEW_DEFAULT_CWD);
	return true;
}

bool csg_term_view_set_title(csg_term_view_state_t *st, const char *title) {
	if (!st) return false;
	tv_copy_str(st->title, sizeof(st->title), (title && title[0]) ? title : CSG_TERM_VIEW_DEFAULT_TITLE);
	return true;
}

void csg_term_view_set_exit_code(csg_term_view_state_t *st, bool has_code, int32_t code) {
	if (!st) return;
	st->has_exit_code = has_code;
	st->exit_code     = has_code ? code : 0;
}

void csg_term_view_set_panel_height(csg_term_view_state_t *st, float height_px, float viewport_h) {
	float max_h = viewport_h * 0.7f;
	if (!st) return;
	if (max_h < CSG_TERM_VIEW_MIN_H) max_h = CSG_TERM_VIEW_MIN_H;
	if (height_px < CSG_TERM_VIEW_MIN_H) height_px = CSG_TERM_VIEW_MIN_H;
	if (height_px > max_h) height_px = max_h;
	st->panel_height_px = height_px;
}

void csg_term_view_set_password_blocked(csg_term_view_state_t *st, bool blocked) {
	if (!st) return;
	st->password_blocked = blocked;
}

void csg_term_view_set_running(csg_term_view_state_t *st, bool running) {
	if (!st) return;
	st->running = running;
}

void csg_term_view_append_line(csg_term_view_state_t *st, const char *line) {
	uint16_t slot;
	if (!st) return;
	if (st->line_count < CSG_TERM_VIEW_MAX_LINES) {
		slot = (uint16_t)((st->line_head + st->line_count) % CSG_TERM_VIEW_MAX_LINES);
		st->line_count++;
	} else {
		slot = st->line_head;
		st->line_head = (uint16_t)((st->line_head + 1u) % CSG_TERM_VIEW_MAX_LINES);
	}
	tv_copy_str(st->lines[slot], sizeof(st->lines[slot]), line ? line : "");
}

void csg_term_view_clear_lines(csg_term_view_state_t *st) {
	if (!st) return;
	st->line_head  = 0u;
	st->line_count = 0u;
}

static void tv_build_prompt(const char *cwd, char *out, size_t cap) {
	size_t n = 0;
	const char *src = (cwd && cwd[0]) ? cwd : CSG_TERM_VIEW_DEFAULT_CWD;
	if (!out || cap == 0u) return;
	while (src[n] != '\0' && n + 3u < cap) {
		out[n] = src[n];
		n++;
	}
	if (n + 2u < cap) {
		out[n++] = ' ';
		out[n++] = '$';
	}
	out[n] = '\0';
}

static void tv_format_px(float px, char *out, size_t cap) {
	uint32_t rounded;
	uint32_t len;
	if (!out || cap == 0u) return;
	if (px < 0.0f) px = 0.0f;
	rounded = (uint32_t)(px + 0.5f);
	len = tv_format_u32(rounded, out, cap);
	if (len + 2u < cap) {
		out[len++] = 'p';
		out[len++] = 'x';
		out[len]   = '\0';
	}
}

static void tv_node_override(const csg_term_view_state_t *st,
                             const csg_uikit_node_t *sn,
                             const char **out_text,
                             const char **out_classes,
                             char *scratch_exit,
                             size_t scratch_exit_cap,
                             char *scratch_prompt,
                             size_t scratch_prompt_cap) {
	*out_text    = sn->text ? sn->text : "";
	*out_classes = sn->classes ? sn->classes : "";
	if (!st) return;

	switch (sn->id) {
	case CSG_TV_NODE_CWD_BREADCRUMB:
		*out_text = st->cwd;
		break;
	case CSG_TV_NODE_EXIT_BADGE:
		(void)csg_term_view_format_exit_label(
		    st->has_exit_code, st->exit_code, scratch_exit, scratch_exit_cap);
		*out_text = scratch_exit;
		if (st->has_exit_code && st->exit_code != 0) {
			*out_classes = "ml-2 text-xs font-mono text-error";
		} else {
			*out_classes = "ml-2 text-xs font-mono text-muted-foreground";
		}
		break;
	case CSG_TV_NODE_SHELL_LABEL:
		*out_text = st->title;
		break;
	case CSG_TV_NODE_SHELL_DROPDOWN:
		*out_classes = (st->group_count >= 2u || st->group_count == 0u)
		    ? "csg-term-dropdown csg-term-hidden"
		    : "csg-term-dropdown";
		break;
	case CSG_TV_NODE_SHELL_MENU:
		*out_classes = st->menu_open ? "csg-term-dropdown-menu open" : "csg-term-dropdown-menu";
		break;
	case CSG_TV_NODE_PROMPT:
		tv_build_prompt(st->cwd, scratch_prompt, scratch_prompt_cap);
		*out_text = scratch_prompt;
		break;
	case CSG_TV_NODE_PW_BLOCKED:
		*out_classes = st->password_blocked
		    ? "absolute inset-x-3 top-2 z-20 rounded-lg border border-amber-500/40 bg-card p-3 shadow-lg flex flex-col gap-2 text-sm text-foreground"
		    : "absolute inset-x-3 top-2 z-20 rounded-lg border border-amber-500/40 bg-card p-3 shadow-lg flex flex-col gap-2 text-sm text-foreground csg-term-hidden";
		break;
	case CSG_TV_NODE_SIDEBAR:
		*out_classes = (st->group_count >= 2u)
		    ? "w-48 shrink-0 h-full border-l border-border bg-background flex flex-col min-h-0"
		    : "csg-term-hidden w-48 shrink-0 h-full border-l border-border bg-background flex flex-col min-h-0";
		break;
	case CSG_TV_NODE_STARTING:
		*out_classes = (st->group_count == 0u && st->initializing)
		    ? "absolute inset-0 h-full flex items-center justify-center gap-2 text-muted-foreground bg-background"
		    : "csg-term-hidden absolute inset-0 h-full flex items-center justify-center gap-2 text-muted-foreground bg-background";
		break;
	case CSG_TV_NODE_EMPTY_STATE:
		*out_classes = (st->group_count == 0u && !st->initializing)
		    ? "absolute inset-0 h-full flex flex-col items-center justify-center gap-3 text-muted-foreground bg-background"
		    : "csg-term-hidden absolute inset-0 h-full flex flex-col items-center justify-center gap-3 text-muted-foreground bg-background";
		break;
	case CSG_TV_NODE_STANDALONE_VIEW:
		*out_classes = st->standalone_open
		    ? "flex h-[100dvh] w-screen flex-col overflow-hidden bg-background"
		    : "csg-term-hidden flex h-[100dvh] w-screen flex-col overflow-hidden bg-background";
		break;
	case CSG_TV_NODE_SPLIT_DIVIDER:
		*out_classes = (st->pane_count >= 2u)
		    ? "relative w-px shrink-0 cursor-col-resize bg-border hover:bg-primary/60 active:bg-primary transition-colors"
		    : "csg-term-hidden";
		break;
	case CSG_TV_NODE_PANE_1:
		*out_classes = (st->pane_count >= 2u)
		    ? "relative min-w-0 h-full overflow-hidden flex-1 xterm"
		    : "csg-term-hidden";
		break;
	default:
		break;
	}
}

void csg_term_view_build_vdom(const csg_term_view_state_t *st, csg_vdom_t *v) {
	char exit_buf[32];
	char prompt_buf[CSG_TERM_VIEW_CWD_MAX + 4u];
	char height_buf[24];
	size_t i;

	if (!v) return;
	csg_vdom_begin_frame(v);

	for (i = 0; i < k_term_view_surface.node_count; i++) {
		const csg_uikit_node_t *sn = &k_term_view_nodes[i];
		const char *text = "";
		const char *classes = "";
		uint16_t nid;

		tv_node_override(st, sn, &text, &classes, exit_buf, sizeof(exit_buf),
		                 prompt_buf, sizeof(prompt_buf));
		nid = csg_vdom_elem(v, sn->id, sn->parent_id, sn->tag ? sn->tag : "div");
		if (nid == 0u) return;
		if (sn->dom_id && sn->dom_id[0]) csg_vdom_attr(v, nid, "id", sn->dom_id);
		if (classes && classes[0]) csg_vdom_attr(v, nid, "class", classes);
		if (text && text[0]) csg_vdom_text(v, nid, text);

		if (sn->id == CSG_TV_NODE_ROOT && st && st->panel_height_px > 0.0f) {
			tv_format_px(st->panel_height_px, height_buf, sizeof(height_buf));
			csg_vdom_style(v, nid, "height", height_buf);
		}
		if (sn->id == CSG_TV_NODE_COMMAND_INPUT) {
			csg_vdom_attr(v, nid, "type", "text");
			csg_vdom_attr(v, nid, "autocomplete", "off");
		}
		if (sn->event_id != 0u && sn->event_mask != 0u) {
			uint8_t ev;
			for (ev = 1u; ev <= 4u; ev++) {
				if ((sn->event_mask & (uint8_t)(1u << ev)) != 0u) {
					csg_vdom_on(v, nid, (csg_dom_event_type_t)ev, sn->event_id);
				}
			}
		}
	}

	if (st) {
		uint16_t k;
		for (k = 0u; k < st->line_count && (uint16_t)(CSG_TV_NODE_LINE_BASE + k) < CSG_VDOM_MAX_NODES; k++) {
			uint16_t slot = (uint16_t)((st->line_head + k) % CSG_TERM_VIEW_MAX_LINES);
			uint16_t lid  = (uint16_t)(CSG_TV_NODE_LINE_BASE + k);
			if (csg_vdom_elem(v, lid, CSG_TV_NODE_SCREEN, "div") == 0u) break;
			csg_vdom_attr(v, lid, "class", "csg-term-line");
			csg_vdom_text(v, lid, st->lines[slot]);
		}
	}
}

typedef struct {
	uint8_t *buf;
	uint32_t cap;
	uint32_t len;
	bool     overflow;
} tv_writer_t;

static bool tv_put_u8(tv_writer_t *w, uint8_t b) {
	if (w->overflow || w->len >= w->cap) {
		w->overflow = true;
		return false;
	}
	w->buf[w->len++] = b;
	return true;
}

static bool tv_put_u16(tv_writer_t *w, uint16_t x) {
	if (w->overflow || w->cap - w->len < 2u) {
		w->overflow = true;
		return false;
	}
	w->buf[w->len++] = (uint8_t)((x >> 8) & 0xFFu);
	w->buf[w->len++] = (uint8_t)(x & 0xFFu);
	return true;
}

static bool tv_put_bytes(tv_writer_t *w, const void *src, size_t n) {
	if (w->overflow || n > (size_t)(w->cap - w->len)) {
		w->overflow = true;
		return false;
	}
	if (n > 0u) memcpy(w->buf + w->len, src, n);
	w->len += (uint32_t)n;
	return true;
}

static void tv_emit_create(tv_writer_t *w, uint16_t id, uint16_t parent_id, const char *tag) {
	size_t tlen = tv_str_len(tag);
	if (tlen > 255u) tlen = 255u;
	if (!tv_put_u8(w, (uint8_t)CSG_PATCH_CREATE_ELEM)) return;
	(void)tv_put_u16(w, id);
	(void)tv_put_u16(w, parent_id);
	(void)tv_put_u8(w, (uint8_t)tlen);
	(void)tv_put_bytes(w, tag, tlen);
}

static void tv_emit_attr(tv_writer_t *w, uint16_t id, const char *key, const char *val) {
	size_t klen = tv_str_len(key);
	size_t vlen = tv_str_len(val);
	if (klen > 255u) klen = 255u;
	if (vlen > 65535u) vlen = 65535u;
	if (!tv_put_u8(w, (uint8_t)CSG_PATCH_SET_ATTR)) return;
	(void)tv_put_u16(w, id);
	(void)tv_put_u8(w, (uint8_t)klen);
	(void)tv_put_bytes(w, key, klen);
	(void)tv_put_u16(w, (uint16_t)vlen);
	(void)tv_put_bytes(w, val, vlen);
}

static void tv_emit_text(tv_writer_t *w, uint16_t id, const char *text) {
	size_t len = tv_str_len(text);
	if (len > 65535u) len = 65535u;
	if (!tv_put_u8(w, (uint8_t)CSG_PATCH_SET_TEXT)) return;
	(void)tv_put_u16(w, id);
	(void)tv_put_u16(w, (uint16_t)len);
	(void)tv_put_bytes(w, text, len);
}

static void tv_emit_style(tv_writer_t *w, uint16_t id, const char *prop, const char *val) {
	size_t plen = tv_str_len(prop);
	size_t vlen = tv_str_len(val);
	if (plen > 255u) plen = 255u;
	if (vlen > 255u) vlen = 255u;
	if (!tv_put_u8(w, (uint8_t)CSG_PATCH_SET_STYLE)) return;
	(void)tv_put_u16(w, id);
	(void)tv_put_u8(w, (uint8_t)plen);
	(void)tv_put_bytes(w, prop, plen);
	(void)tv_put_u8(w, (uint8_t)vlen);
	(void)tv_put_bytes(w, val, vlen);
}

uint32_t csg_term_view_emit_patch(const csg_term_view_state_t *st,
                                  uint8_t *out_buf, uint32_t out_cap) {
	tv_writer_t w;
	char exit_buf[32];
	char prompt_buf[CSG_TERM_VIEW_CWD_MAX + 4u];
	char height_buf[24];
	size_t i;

	if (!out_buf || out_cap == 0u) return 0u;
	w.buf      = out_buf;
	w.cap      = out_cap;
	w.len      = 0u;
	w.overflow = false;

	if (!tv_put_u8(&w, (uint8_t)CSG_PATCH_CLEAR_ROOT)) return 0u;

	for (i = 0; i < k_term_view_surface.node_count; i++) {
		const csg_uikit_node_t *sn = &k_term_view_nodes[i];
		const char *text = "";
		const char *classes = "";

		tv_node_override(st, sn, &text, &classes, exit_buf, sizeof(exit_buf),
		                 prompt_buf, sizeof(prompt_buf));
		tv_emit_create(&w, sn->id, sn->parent_id, sn->tag ? sn->tag : "div");
		if (sn->dom_id && sn->dom_id[0]) tv_emit_attr(&w, sn->id, "id", sn->dom_id);
		if (classes && classes[0]) tv_emit_attr(&w, sn->id, "class", classes);
		if (text && text[0]) tv_emit_text(&w, sn->id, text);
		if (sn->id == CSG_TV_NODE_ROOT && st && st->panel_height_px > 0.0f) {
			tv_format_px(st->panel_height_px, height_buf, sizeof(height_buf));
			tv_emit_style(&w, sn->id, "height", height_buf);
		}
		if (sn->id == CSG_TV_NODE_COMMAND_INPUT) {
			tv_emit_attr(&w, sn->id, "type", "text");
			tv_emit_attr(&w, sn->id, "autocomplete", "off");
		}
		if (w.overflow) return 0u;
	}

	if (st) {
		uint16_t k;
		for (k = 0u; k < st->line_count && (uint16_t)(CSG_TV_NODE_LINE_BASE + k) < CSG_VDOM_MAX_NODES; k++) {
			uint16_t slot = (uint16_t)((st->line_head + k) % CSG_TERM_VIEW_MAX_LINES);
			uint16_t lid  = (uint16_t)(CSG_TV_NODE_LINE_BASE + k);
			tv_emit_create(&w, lid, CSG_TV_NODE_SCREEN, "div");
			tv_emit_attr(&w, lid, "class", "csg-term-line");
			tv_emit_text(&w, lid, st->lines[slot]);
			if (w.overflow) return 0u;
		}
	}

	return w.overflow ? 0u : w.len;
}
