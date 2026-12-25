#include "uikit/agents/csg_uikit_agents.h"

#include <stdio.h>
#include <string.h>

/*
 * Static-const DOM node table for the Antigravity agent surfaces.
 *
 * Provenance legend:
 *   CAPTURED: rect and/or classes grounded directly in parity/dom/geometry.json,
 *             parity/dom/live_dom.json, parity/dom/menus/ JSONs, or
 *             parity/reverse/bundles/main.js.
 *   DESIGN:   rect synthesized from Antigravity layout tokens where the live
 *             capture (01_hub_stock_dark.png) was on the Home screen and did
 *             not contain active conversation tool/plan/Kali DOM rects.
 */
static const csg_uikit_node_t k_agents_nodes[] = {
	/* 1: Root viewport (CAPTURED: geometry.json[0]) */
	{
		CSG_AGENTS_NODE_ROOT, 0, "div", "agy-agents-root",
		"agy-shell relative w-screen h-[100dvh] flex bg-background text-foreground",
		NULL, 0.00f, 0.00f, 1829.00f, 983.00f, 0, 0
	},
	/* 2: Sidebar container (CAPTURED: geometry.json[10]) */
	{
		CSG_AGENTS_NODE_SIDEBAR, CSG_AGENTS_NODE_ROOT, "aside", "agy-agents-sidebar",
		"h-full flex flex-col pb-2 bg-sidebar",
		NULL, 0.00f, 0.00f, 256.00f, 983.00f, 0, 0
	},
	/* 3: Conversation/agent list scroll area (CAPTURED: live_dom.json dom#43) */
	{
		CSG_AGENTS_NODE_SIDEBAR_LIST, CSG_AGENTS_NODE_SIDEBAR, "div", "conversation-list-sidebar",
		"relative w-full h-full overflow-y-auto overscroll-none outline-none px-2",
		NULL, 0.00f, 148.00f, 255.00f, 827.00f, 0, 0
	},
	/* 4: Pinned section header (CAPTURED: geometry.json[43], live_dom.json dom#49) */
	{
		CSG_AGENTS_NODE_SECTION_PINNED, CSG_AGENTS_NODE_SIDEBAR_LIST, "div", "pinned-section-header",
		"group/section-header flex items-center justify-between select-none pl-2 py-1 pr-1 bg-sidebar",
		"Pinned", 8.00f, 156.00f, 239.00f, 24.00f, 0, 0
	},
	/* 5: Active running agent row (CAPTURED: live_dom.json dom#87) */
	{
		CSG_AGENTS_NODE_ROW_ACTIVE, CSG_AGENTS_NODE_SIDEBAR_LIST, "div", "conversation-row-active",
		"agy-sidebar-row relative w-full select-none cursor-pointer flex flex-row items-center",
		"cantseegravity", 8.00f, 279.00f, 240.00f, 32.00f,
		CSG_AGENTS_EV_SELECT_SESSION, CSG_AGENTS_EVMASK_CLICK
	},
	/* 6: Row status slot (CAPTURED: geometry.json[96], live_dom.json dom#102) */
	{
		CSG_AGENTS_NODE_ROW_ACTIVE_STATUS, CSG_AGENTS_NODE_ROW_ACTIVE, "div", "agy-row-status-active",
		"agy-row-status items-center gap-1.5 flex",
		NULL, 224.00f, 287.00f, 16.00f, 16.00f, 0, 0
	},
	/* 7: 4-dot loading spinner (CAPTURED: live_dom.json dom#103, main.js @8599700) */
	{
		CSG_AGENTS_NODE_STATUS_SPINNER, CSG_AGENTS_NODE_ROW_ACTIVE_STATUS, "span", "status-loading-spinner",
		"grid place-content-center shrink-0 opacity-70",
		NULL, 224.00f, 221.00f, 16.00f, 16.00f, 0, 0
	},
	/* 8: Unread agent row (CAPTURED: geometry.json[103], live_dom.json dom#111) */
	{
		CSG_AGENTS_NODE_ROW_UNREAD, CSG_AGENTS_NODE_SIDEBAR_LIST, "div", "conversation-row-unread",
		"agy-sidebar-row relative w-full select-none cursor-pointer flex flex-row items-center",
		"holyWisp", 8.00f, 246.00f, 240.00f, 32.00f,
		CSG_AGENTS_EV_SELECT_SESSION, CSG_AGENTS_EVMASK_CLICK
	},
	/* 9: Unread dot indicator (CAPTURED: geometry.json[120], live_dom.json dom#127) */
	{
		CSG_AGENTS_NODE_STATUS_UNREAD_DOT, CSG_AGENTS_NODE_ROW_UNREAD, "div", "status-unread-dot",
		"relative flex items-center justify-center",
		NULL, 224.00f, 254.00f, 16.00f, 16.00f, 0, 0
	},
	/* 10: Main agent detail pane (CAPTURED: geometry.json[781] when aux closed) */
	{
		CSG_AGENTS_NODE_DETAIL_PANE, CSG_AGENTS_NODE_ROOT, "main", "agy-agent-detail-pane",
		"flex-1 min-h-0 flex flex-col bg-background",
		NULL, 256.00f, 0.00f, 1233.00f, 983.00f, 0, 0
	},
	/* 11: Agent detail header bar (CAPTURED: 40px titlebar cadence, geo#889) */
	{
		CSG_AGENTS_NODE_DETAIL_HEADER, CSG_AGENTS_NODE_DETAIL_PANE, "header", "agy-agent-detail-header",
		"flex items-center justify-between px-4 border-b border-border",
		"infra / lil xan", 256.00f, 0.00f, 1233.00f, 40.00f, 0, 0
	},
	/* 12: Streaming phase pill (CAPTURED: 00_live_antigravity_main.png & ipc_channels.json phase:working) */
	{
		CSG_AGENTS_NODE_PHASE_PILL, CSG_AGENTS_NODE_DETAIL_HEADER, "span", "agy-agent-phase-pill",
		"inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-sm text-secondary-foreground",
		"Working", 623.53f, 62.00f, 109.86f, 24.00f, 0, 0
	},
	/* 13: Primary/rotation account & quota pill (DESIGN, bound to @infra csg_accounts) */
	{
		CSG_AGENTS_NODE_ACCOUNT_QUOTA_PILL, CSG_AGENTS_NODE_DETAIL_HEADER, "span", "agy-account-quota-pill",
		"inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-sm bg-secondary text-secondary-foreground",
		"PRIMARY 100%", 472.91f, 7.50f, 151.14f, 24.00f, 0, 0
	},
	/* 14: Agent detail scrollable body (DESIGN rect inside captured detail pane) */
	{
		CSG_AGENTS_NODE_DETAIL_SCROLL, CSG_AGENTS_NODE_DETAIL_PANE, "div", "agy-agent-detail-scroll",
		"flex-1 min-h-0 overflow-y-auto flex flex-col gap-3 px-6 py-4",
		NULL, 256.00f, 40.00f, 1233.00f, 843.00f, 0, 0
	},
	/* 15: Task & Implementation Plan card (DESIGN rect, CAPTURED card/border tokens) */
	{
		CSG_AGENTS_NODE_PLAN_CARD, CSG_AGENTS_NODE_DETAIL_SCROLL, "section", "agy-plan-card",
		"rounded-2xl border border-card-border bg-card p-3 flex flex-col gap-2",
		NULL, 536.50f, 271.00f, 672.00f, 167.00f, 0, 0
	},
	/* 16: Plan heading (DESIGN rect, CAPTURED i18n artifact label) */
	{
		CSG_AGENTS_NODE_PLAN_TITLE, CSG_AGENTS_NODE_PLAN_CARD, "h2", "agy-plan-title",
		"text-sm font-medium text-foreground",
		"Implementation Plan & Checklist", 551.50f, 285.50f, 228.86f, 20.00f, 0, 0
	},
	/* 17: Todo / checklist list (DESIGN rect, CAPTURED class contains-task-list main.js @3247593) */
	{
		CSG_AGENTS_NODE_TODO_LIST, CSG_AGENTS_NODE_PLAN_CARD, "ul", "agy-todo-list",
		"contains-task-list flex flex-col gap-1",
		NULL, 551.50f, 317.00f, 642.00f, 108.00f, 0, 0
	},
	/* 18: Todo checklist row 1 (DESIGN rect) */
	{
		CSG_AGENTS_NODE_TODO_ITEM_1, CSG_AGENTS_NODE_TODO_LIST, "li", "agy-todo-item-1",
		"flex items-center gap-2 text-sm text-secondary-foreground",
		"Enumerate captured agent surfaces and geometry rects", 551.50f, 317.00f, 642.00f, 32.00f,
		CSG_AGENTS_EV_TOGGLE_TODO, CSG_AGENTS_EVMASK_CLICK
	},
	/* 19: Todo checklist row 2 (DESIGN rect) */
	{
		CSG_AGENTS_NODE_TODO_ITEM_2, CSG_AGENTS_NODE_TODO_LIST, "li", "agy-todo-item-2",
		"flex items-center gap-2 text-sm text-foreground",
		"Wire provider tool names and account quota approval surface", 551.50f, 355.00f, 642.00f, 32.00f,
		CSG_AGENTS_EV_TOGGLE_TODO, CSG_AGENTS_EVMASK_CLICK
	},
	/* 20: Proceed with implementation plan button (CAPTURED i18n 580546874816463195) */
	{
		CSG_AGENTS_NODE_BTN_PROCEED_PLAN, CSG_AGENTS_NODE_PLAN_CARD, "button", "agy-proceed-plan",
		"text-sm cursor-pointer rounded px-2 py-1 bg-primary text-primary-foreground font-medium",
		"Proceed with implementation plan", 950.42f, 284.00f, 243.08f, 23.00f,
		CSG_AGENTS_EV_PROCEED_PLAN, CSG_AGENTS_EVMASK_CLICK
	},
	/* 21: Tool call & tool result list (DESIGN rect, @oauth native tool names) */
	{
		CSG_AGENTS_NODE_TOOL_LIST, CSG_AGENTS_NODE_DETAIL_SCROLL, "section", "agy-tool-call-list",
		"flex flex-col gap-2",
		NULL, 536.50f, 478.00f, 672.00f, 212.00f, 0, 0
	},
	/* 22: Tool call row (DESIGN rect) */
	{
		CSG_AGENTS_NODE_TOOL_ROW_1, CSG_AGENTS_NODE_TOOL_LIST, "div", "agy-tool-row-1",
		"rounded-lg border border-border bg-card p-2 flex flex-col gap-1",
		NULL, 536.50f, 478.00f, 672.00f, 77.00f,
		CSG_AGENTS_EV_TOGGLE_TOOL_RESULT, CSG_AGENTS_EVMASK_CLICK
	},
	/* 23: Tool native name (Antigravity native name from src/adapter/csg_tool_adapter.c) */
	{
		CSG_AGENTS_NODE_TOOL_ROW_1_NAME, CSG_AGENTS_NODE_TOOL_ROW_1, "span", "agy-tool-row-1-name",
		"text-sm font-medium text-foreground",
		"run_command", 549.50f, 489.00f, 67.52f, 20.00f, 0, 0
	},
	/* 24: Tool status pill (CAPTURED CortexStepStatus: RUNNING / DONE / WAITING / ERROR) */
	{
		CSG_AGENTS_NODE_TOOL_ROW_1_STATUS, CSG_AGENTS_NODE_TOOL_ROW_1, "span", "agy-tool-row-1-status",
		"rounded-full px-2 py-0.5 text-sm bg-success/10 text-success",
		"DONE", 1138.25f, 487.00f, 57.25f, 24.00f, 0, 0
	},
	/* 25: Tool result preview (DESIGN rect) */
	{
		CSG_AGENTS_NODE_TOOL_ROW_1_RESULT, CSG_AGENTS_NODE_TOOL_ROW_1, "pre", "agy-tool-row-1-result",
		"text-sm text-muted-foreground truncate",
		"PASS test_uikit_agents", 537.50f, 519.00f, 670.00f, 35.00f, 0, 0
	},
	/* 26: Inline approval card (CAPTURED classes: main.js @11182600) */
	{
		CSG_AGENTS_NODE_APPROVAL_CARD, CSG_AGENTS_NODE_DETAIL_SCROLL, "div", "agy-approval-card",
		"flex flex-col gap-0.5 mt-0.5 mb-1 bg-yellow-500/5 border border-yellow-500/10 p-2 rounded-lg",
		NULL, 536.50f, 702.00f, 672.00f, 103.00f, 0, 0
	},
	/* 27: Needs attention label (CAPTURED i18n 1286420360117702189) */
	{
		CSG_AGENTS_NODE_APPROVAL_LABEL, CSG_AGENTS_NODE_APPROVAL_CARD, "span", "agy-approval-label",
		"text-sm text-muted-foreground truncate",
		"Needs attention", 549.50f, 715.00f, 104.19f, 20.00f, 0, 0
	},
	/* 28: Account/provider/tool approval metadata (bound to @infra + @oauth) */
	{
		CSG_AGENTS_NODE_APPROVAL_META, CSG_AGENTS_NODE_APPROVAL_CARD, "span", "agy-approval-meta",
		"text-sm text-secondary-foreground truncate",
		"antigravity: run_command (PRIMARY)", 868.69f, 713.00f, 326.81f, 24.00f, 0, 0
	},
	/* 29: Approve button (CAPTURED: main.js @11182929 subagent-approve) */
	{
		CSG_AGENTS_NODE_BTN_APPROVE, CSG_AGENTS_NODE_APPROVAL_CARD, "button", "subagent-approve",
		"text-sm cursor-pointer rounded px-1.5 py-0.5 bg-primary text-primary-foreground font-medium",
		"Approve", 549.50f, 771.00f, 74.11f, 23.00f,
		CSG_AGENTS_EV_STEP_APPROVE, CSG_AGENTS_EVMASK_CLICK
	},
	/* 30: Deny button (CAPTURED: main.js @11183215 subagent-deny) */
	{
		CSG_AGENTS_NODE_BTN_DENY, CSG_AGENTS_NODE_APPROVAL_CARD, "button", "subagent-deny",
		"text-sm cursor-pointer rounded px-1.5 py-0.5 bg-secondary text-secondary-foreground font-medium",
		"Deny", 629.61f, 771.00f, 53.95f, 23.00f,
		CSG_AGENTS_EV_STEP_DENY, CSG_AGENTS_EVMASK_CLICK
	},
	/* 31: Composer footer bar (CAPTURED: geometry.json[856]) */
	{
		CSG_AGENTS_NODE_FOOTER_BAR, CSG_AGENTS_NODE_DETAIL_PANE, "div", "agy-composer-footer",
		"agy-composer-footer flex w-full items-center justify-between",
		NULL, 500.50f, 930.00f, 744.00f, 32.00f, 0, 0
	},
	/* 32: Orchestrator model selector trigger (CAPTURED: geometry.json[865], controls.json[80]) */
	{
		CSG_AGENTS_NODE_BTN_ORCHESTRATOR_MODEL, CSG_AGENTS_NODE_FOOTER_BAR, "button", "agy-btn-orchestrator-model",
		"flex cursor-pointer items-center h-7 gap-1 rounded-full pl-2 pr-1 text-sm text-secondary-foreground",
		"Orchestrator Gemini Neon Medium", 500.50f, 932.00f, 279.28f, 28.00f,
		CSG_AGENTS_EV_OPEN_MODEL_PICKER, CSG_AGENTS_EVMASK_CLICK
	},
	/* 33: Agent permissions preset selector trigger (CAPTURED: geometry.json[871], controls.json[81]) */
	{
		CSG_AGENTS_NODE_BTN_PERMISSIONS_PRESET, CSG_AGENTS_NODE_FOOTER_BAR, "button", "agy-btn-permissions-preset",
		"flex cursor-pointer items-center h-7 gap-1 rounded-full pl-2 pr-1 text-sm text-secondary-foreground",
		"Turbo", 1153.97f, 932.00f, 90.53f, 28.00f,
		CSG_AGENTS_EV_OPEN_PERM_MENU, CSG_AGENTS_EVMASK_CLICK
	},
	/* 34: Local Permissions menu overlay (CAPTURED: diffs/10_execution_mode_menu.json) */
	{
		CSG_AGENTS_NODE_PERM_MENU, CSG_AGENTS_NODE_ROOT, "div", "agy-local-permissions-menu",
		"agy-overlay surface-glass bg-card text-foreground rounded-[10px] border border-border shadow-md p-1",
		"Local Permissions", 980.00f, 737.00f, 406.00f, 173.00f, 0, 0
	},
	/* 35: Request Review option (CAPTURED: diffs/10_execution_mode_menu.json) */
	{
		CSG_AGENTS_NODE_PERM_OPT_REVIEW, CSG_AGENTS_NODE_PERM_MENU, "button", "agy-perm-request-review",
		"flex flex-col text-left px-2 py-1.5 rounded hover:bg-secondary",
		"Request Review", 985.00f, 774.00f, 396.00f, 41.00f,
		CSG_AGENTS_EV_SET_PERM_REVIEW, CSG_AGENTS_EVMASK_CLICK
	},
	/* 36: Auto option (CAPTURED: diffs/10_execution_mode_menu.json) */
	{
		CSG_AGENTS_NODE_PERM_OPT_AUTO, CSG_AGENTS_NODE_PERM_MENU, "button", "agy-perm-auto",
		"flex flex-col text-left px-2 py-1.5 rounded hover:bg-secondary",
		"Auto", 985.00f, 817.00f, 396.00f, 41.00f,
		CSG_AGENTS_EV_SET_PERM_AUTO, CSG_AGENTS_EVMASK_CLICK
	},
	/* 37: Turbo option (CAPTURED: diffs/10_execution_mode_menu.json) */
	{
		CSG_AGENTS_NODE_PERM_OPT_TURBO, CSG_AGENTS_NODE_PERM_MENU, "button", "agy-perm-turbo",
		"flex flex-col text-left px-2 py-1.5 rounded hover:bg-secondary",
		"Turbo", 985.00f, 860.00f, 396.00f, 41.00f,
		CSG_AGENTS_EV_SET_PERM_TURBO, CSG_AGENTS_EVMASK_CLICK
	},
	/* 38: Orchestrator model picker overlay (CAPTURED: 05_model_picker.json) */
	{
		CSG_AGENTS_NODE_ORCH_MENU, CSG_AGENTS_NODE_ROOT, "div", "agy-model-picker-menu",
		"agy-overlay surface-glass bg-card text-foreground rounded-[10px] border border-border shadow-md p-1",
		"Model", 690.00f, 716.00f, 354.00f, 302.00f, 0, 0
	},
	/* 39: Orchestrator mode toggle (CAPTURED: main.js orchestrator-mode) */
	{
		CSG_AGENTS_NODE_ORCH_MODE_TOGGLE, CSG_AGENTS_NODE_ORCH_MENU, "button", "orchestrator-mode",
		"flex items-center justify-between px-2 py-1 rounded text-sm text-secondary-foreground",
		"Orchestrator", 910.72f, 728.00f, 118.28f, 18.00f,
		CSG_AGENTS_EV_TOGGLE_ORCH_MODE, CSG_AGENTS_EVMASK_CLICK
	},
	/* 40: Orchestrator Gemini Neon Medium row (CAPTURED: 05_model_picker.json, unified 32px row) */
	{
		CSG_AGENTS_NODE_ORCH_ROW_NEON, CSG_AGENTS_NODE_ORCH_MENU, "button", "orchestrator-picker-row-neon",
		"csg-family-row flex items-center justify-between px-2.5 rounded text-sm text-foreground hover:bg-secondary",
		"Orchestrator Gemini Neon Medium", 695.00f, 861.00f, 344.00f, 38.00f,
		CSG_AGENTS_EV_PICK_ORCH_MODEL, CSG_AGENTS_EVMASK_CLICK
	},
	/* 41: Claude Sonnet 5.5 Medium row (CAPTURED: 05_model_picker.json, unified 32px row) */
	{
		CSG_AGENTS_NODE_ORCH_ROW_SONNET, CSG_AGENTS_NODE_ORCH_MENU, "button", "orchestrator-picker-row-sonnet",
		"csg-family-row flex items-center justify-between px-2.5 rounded text-sm text-foreground hover:bg-secondary",
		"Claude Sonnet 5.5 Medium", 695.00f, 901.00f, 344.00f, 35.00f,
		CSG_AGENTS_EV_PICK_ORCH_MODEL, CSG_AGENTS_EVMASK_CLICK
	},
	/* 42: Right Aux / Overview panel (CAPTURED: geometry.json[884], main.js overview-panel) */
	{
		CSG_AGENTS_NODE_AUX_PANEL, CSG_AGENTS_NODE_ROOT, "aside", "overview-panel",
		"flex flex-auto min-h-0 flex-col bg-sidebar border-l border-border",
		NULL, 1489.00f, 0.00f, 340.00f, 983.00f, 0, 0
	},
	/* 43: Aux panel header (CAPTURED: geometry.json[889]) */
	{
		CSG_AGENTS_NODE_AUX_HEADER, CSG_AGENTS_NODE_AUX_PANEL, "div", "overview-panel-host-header",
		"agy-layout-vars shrink-0 flex items-center justify-between border-b border-border px-2",
		"Overview", 1490.00f, 0.00f, 339.00f, 40.00f, 0, 0
	},
	/* 44: Aux panel toggle button (CAPTURED: geometry.json[911]) */
	{
		CSG_AGENTS_NODE_BTN_AUX_TOGGLE, CSG_AGENTS_NODE_ROOT, "button", "agy-btn-aux-toggle",
		"agy-button agy-button-icon-lg inline-flex items-center justify-center",
		NULL, 1445.00f, 5.50f, 28.00f, 28.00f,
		CSG_AGENTS_EV_TOGGLE_AUX_PANEL, CSG_AGENTS_EVMASK_CLICK
	},
	/* 45: Subagents section (CAPTURED: 00_live_antigravity_main.png, main.js SubagentNode) */
	{
		CSG_AGENTS_NODE_SUBAGENTS_SECTION, CSG_AGENTS_NODE_AUX_PANEL, "section", "overview-subagents-section",
		"flex flex-col gap-1 rounded-2xl border border-border bg-card p-1.5",
		"Subagents", 1500.00f, 236.00f, 304.00f, 451.00f, 0, 0
	},
	/* 46: Subagent tree node (CAPTURED: main.js @11180452 subagent-node, unified 32px row) */
	{
		CSG_AGENTS_NODE_SUBAGENT_NODE_1, CSG_AGENTS_NODE_SUBAGENTS_SECTION, "div", "subagent-node",
		"csg-family-row flex w-full items-center min-w-0",
		"Goal Command Clear Researcher", 1509.00f, 271.00f, 286.00f, 32.00f,
		CSG_AGENTS_EV_SELECT_SUBAGENT, CSG_AGENTS_EVMASK_CLICK
	},
	/* 47: Subagent expand chevron (CAPTURED: main.js @11181000 subagent-expand) */
	{
		CSG_AGENTS_NODE_SUBAGENT_EXPAND, CSG_AGENTS_NODE_SUBAGENT_NODE_1, "button", "subagent-expand",
		"w-5 h-5 inline-flex items-center justify-center rounded hover:bg-border/50",
		">", 1765.00f, 277.00f, 20.00f, 20.00f,
		CSG_AGENTS_EV_EXPAND_SUBAGENT, CSG_AGENTS_EVMASK_CLICK
	},
	/* 48: Subagent stop button (CAPTURED: main.js @11181500 subagent-stop) */
	{
		CSG_AGENTS_NODE_SUBAGENT_STOP, CSG_AGENTS_NODE_SUBAGENT_NODE_1, "button", "subagent-stop",
		"w-5 h-5 inline-flex items-center justify-center rounded hover:bg-border/50",
		"Stop Subagent", 1765.00f, 412.00f, 20.00f, 20.00f,
		CSG_AGENTS_EV_STOP_SUBAGENT, CSG_AGENTS_EVMASK_CLICK
	},
	/* 49: Subagent children overflow toggle (>8 children, CAPTURED: main.js @11185067) */
	{
		CSG_AGENTS_NODE_SUBAGENT_CHILDREN_MORE, CSG_AGENTS_NODE_SUBAGENTS_SECTION, "button", "subagent-node-children-toggle",
		"text-sm text-muted-foreground hover:text-secondary-foreground cursor-pointer select-none py-1 text-left",
		"See all", 1509.00f, 630.00f, 160.47f, 23.00f,
		CSG_AGENTS_EV_TOGGLE_SUBAGENT_ALL, CSG_AGENTS_EVMASK_CLICK
	},
	/* 50: Background Tasks section (CAPTURED: 00_live_antigravity_main.png, main.js aux-pane-background-tasks-section) */
	{
		CSG_AGENTS_NODE_BG_TASKS_SECTION, CSG_AGENTS_NODE_AUX_PANEL, "section", "aux-pane-background-tasks-section",
		"flex items-center justify-between rounded-2xl border border-border bg-card p-2",
		"Background Tasks", 1500.00f, 813.00f, 304.00f, 78.00f,
		CSG_AGENTS_EV_TOGGLE_BG_TASKS, CSG_AGENTS_EVMASK_CLICK
	},
	/* 51: Kali workspace panel (DESIGN: 0 matches in captured baseline) */
	{
		CSG_AGENTS_NODE_KALI_PANEL, CSG_AGENTS_NODE_AUX_PANEL, "section", "agy-kali-panel-design",
		"flex flex-col gap-1.5 rounded-2xl border border-border bg-card p-2",
		"Kali Workspace [DESIGN]", 1500.00f, 1063.00f, 304.00f, 132.00f,
		CSG_AGENTS_EV_TOGGLE_KALI_PANEL, CSG_AGENTS_EVMASK_CLICK
	},
	/* 52: Kali status pill (DESIGN) */
	{
		CSG_AGENTS_NODE_KALI_STATUS_PILL, CSG_AGENTS_NODE_KALI_PANEL, "span", "agy-kali-status-pill",
		"inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-sm bg-warning/15 text-warning",
		"SANDBOX", 1712.73f, 1074.00f, 76.27f, 20.00f, 0, 0
	},
	/* 53..84: Wave 8 agents-swarm-0001..0037 captured main.js testid anchors */
	{
		CSG_AGENTS_NODE_CROSS_WINDOW_BANNER, CSG_AGENTS_NODE_DETAIL_SCROLL, "div", "agent-browser-cross-window-banner",
		"shrink-0 flex items-center gap-2 px-3 py-1.5 rounded-lg border border-border bg-card text-sm text-secondary-foreground",
		"Browser agent active in another window", 536.50f, 104.00f, 672.00f, 38.00f, 0, 0
	},
	{
		CSG_AGENTS_NODE_AGENT_EMBED, CSG_AGENTS_NODE_DETAIL_SCROLL, "div", "agent-embed",
		"relative rounded-xl border border-border bg-card p-3",
		NULL, 551.50f, 205.00f, 642.00f, 41.00f, 0, 0
	},
	{
		CSG_AGENTS_NODE_AGENT_EMBED_FALLBACK, CSG_AGENTS_NODE_AGENT_EMBED, "div", "agent-embed-fallback",
		"md-block-card my-2 p-3 bg-muted/30 rounded-xl border border-dashed border-border text-sm text-muted-foreground",
		"Embedded artifact preview", 562.50f, 215.50f, 162.66f, 20.00f, 0, 0
	},
	{
		CSG_AGENTS_NODE_AGENT_EMBED_OPEN_BTN, CSG_AGENTS_NODE_AGENT_EMBED, "button", "agent-embed-open-button",
		"agy-btn-secondary text-sm",
		"Open", 1127.77f, 214.00f, 54.73f, 23.00f,
		CSG_AGENTS_EV_OPEN_EMBED, CSG_AGENTS_EVMASK_CLICK
	},
	{
		CSG_AGENTS_NODE_INLINE_CARD_SLOT, CSG_AGENTS_NODE_DETAIL_SCROLL, "div", "agent-inline-card-slot",
		"flex flex-col gap-1",
		NULL, 551.50f, 193.00f, 642.00f, 0.00f, 0, 0
	},
	{
		CSG_AGENTS_NODE_INPUT_BOX, CSG_AGENTS_NODE_DETAIL_PANE, "div", "agent-input-box",
		"agy-composer-card",
		NULL, 489.50f, 891.00f, 766.00f, 78.00f, 0, 0
	},
	{
		CSG_AGENTS_NODE_AGENT_LOADING, CSG_AGENTS_NODE_DETAIL_SCROLL, "div", "agent-loading",
		"flex items-center whitespace-nowrap px-2 py-1 text-sm text-muted-foreground",
		"Loading", 840.06f, 64.00f, 47.34f, 20.00f, 0, 0
	},
	{
		CSG_AGENTS_NODE_MEDIA_SLOT, CSG_AGENTS_NODE_DETAIL_SCROLL, "div", "agent-media-slot",
		"flex flex-col gap-1",
		NULL, 551.50f, 199.00f, 642.00f, 0.00f, 0, 0
	},
	{
		CSG_AGENTS_NODE_MESSAGE_BUBBLE, CSG_AGENTS_NODE_DETAIL_SCROLL, "div", "agent-message-bubble",
		"min-w-0 w-full px-2 py-1 text-foreground",
		NULL, 536.50f, 154.00f, 672.00f, 105.00f, 0, 0
	},
	{
		CSG_AGENTS_NODE_AGENT_RESPONSE, CSG_AGENTS_NODE_MESSAGE_BUBBLE, "div", "agent-response",
		"flex flex-col gap-1 w-full",
		"Agent response stream ready.", 551.50f, 167.00f, 642.00f, 20.00f, 0, 0
	},
	{
		CSG_AGENTS_NODE_SELECTOR_SUBMENU, CSG_AGENTS_NODE_ORCH_MENU, "div", "agent-selector-submenu",
		"flex items-center justify-between gap-2 px-2 py-1 rounded text-sm",
		NULL, 695.00f, 753.00f, 344.00f, 28.00f, 0, 0
	},
	{
		CSG_AGENTS_NODE_SELECTOR_LABEL, CSG_AGENTS_NODE_SELECTOR_SUBMENU, "span", "agent-selector-label",
		"text-sm flex-1 truncate text-secondary-foreground",
		"Agent", 705.00f, 757.00f, 35.53f, 20.00f, 0, 0
	},
	{
		CSG_AGENTS_NODE_SELECTOR_OPTION, CSG_AGENTS_NODE_SELECTOR_SUBMENU, "span", "agent-selector-option",
		"truncate min-w-0 text-sm text-foreground",
		"Antigravity Orchestrator", 883.25f, 757.00f, 145.75f, 20.00f, 0, 0
	},
	{
		CSG_AGENTS_NODE_STATUS_CANCELED, CSG_AGENTS_NODE_DETAIL_HEADER, "span", "agent-status-canceled",
		"agy-pill",
		"Canceled", 707.63f, 7.50f, 77.66f, 24.00f, 0, 0
	},
	{
		CSG_AGENTS_NODE_STATUS_DONE, CSG_AGENTS_NODE_DETAIL_HEADER, "span", "agent-status-done",
		"agy-pill success",
		"Done", 646.05f, 7.50f, 53.58f, 24.00f, 0, 0
	},
	{
		CSG_AGENTS_NODE_STATUS_DOT, CSG_AGENTS_NODE_DETAIL_HEADER, "span", "agent-status-dot",
		"h-1.5 w-1.5 shrink-0 rounded-full bg-primary",
		NULL, 632.05f, 16.50f, 6.00f, 6.00f, 0, 0
	},
	{
		CSG_AGENTS_NODE_STATUS_KILLED, CSG_AGENTS_NODE_DETAIL_HEADER, "span", "agent-status-killed",
		"agy-pill error",
		"Killed", 793.28f, 7.50f, 54.88f, 24.00f, 0, 0
	},
	{
		CSG_AGENTS_NODE_BG_TASK_CMD, CSG_AGENTS_NODE_BG_TASKS_SECTION, "code", "background-task-command",
		"min-w-0 flex-1 whitespace-pre-wrap break-words font-mono text-sm",
		"csg_vdom zero-alloc soak check", 1515.00f, 858.00f, 226.00f, 20.00f, 0, 0
	},
	{
		CSG_AGENTS_NODE_BG_TASK_CMD_COPY, CSG_AGENTS_NODE_BG_TASKS_SECTION, "button", "background-task-command-copy",
		"subagent-mini-btn",
		"Copy", 1745.00f, 858.00f, 20.00f, 20.00f,
		CSG_AGENTS_EV_BG_TASK_COPY, CSG_AGENTS_EVMASK_CLICK
	},
	{
		CSG_AGENTS_NODE_BG_TASK_CMD_EXPAND, CSG_AGENTS_NODE_BG_TASKS_SECTION, "button", "background-task-command-expand-toggle",
		"subagent-mini-btn",
		"Expand", 1769.00f, 858.00f, 20.00f, 20.00f,
		CSG_AGENTS_EV_BG_TASK_EXPAND, CSG_AGENTS_EVMASK_CLICK
	},
	{
		CSG_AGENTS_NODE_ORCH_PICKER_DEFAULT, CSG_AGENTS_NODE_ORCH_MENU, "button", "orchestrator-picker-default",
		"agy-menu-item",
		"Default", 695.00f, 783.00f, 344.00f, 36.00f,
		CSG_AGENTS_EV_TOGGLE_ORCH_MODE, CSG_AGENTS_EVMASK_CLICK
	},
	{
		CSG_AGENTS_NODE_ORCH_PICKER_EFFORT, CSG_AGENTS_NODE_ORCH_MENU, "span", "orchestrator-picker-effort",
		"agy-pill",
		"Medium", 959.02f, 789.00f, 69.98f, 24.00f, 0, 0
	},
	{
		CSG_AGENTS_NODE_ORCH_PICKER_ROW, CSG_AGENTS_NODE_ORCH_MENU, "button", "orchestrator-picker-row",
		"agy-menu-item",
		"Gemini Neon Medium", 695.00f, 821.00f, 344.00f, 38.00f,
		CSG_AGENTS_EV_PICK_ORCH_MODEL, CSG_AGENTS_EVMASK_CLICK
	},
	{
		CSG_AGENTS_NODE_SUBAGENT_PERM_SOURCE, CSG_AGENTS_NODE_APPROVAL_CARD, "button", "subagent-permission-source",
		"agy-btn-secondary text-sm",
		"Local Permissions", 689.56f, 771.00f, 134.72f, 23.00f,
		CSG_AGENTS_EV_SUBAGENT_PERM_SRC, CSG_AGENTS_EVMASK_CLICK
	},
	{
		CSG_AGENTS_NODE_SUBAGENT_STEPS_TOGGLE, CSG_AGENTS_NODE_SUBAGENT_NODE_1, "button", "subagent-steps-toggle",
		"subagent-mini-btn",
		"Steps", 1739.00f, 412.00f, 20.00f, 20.00f,
		CSG_AGENTS_EV_SUBAGENT_STEPS, CSG_AGENTS_EVMASK_CLICK
	},
	{
		CSG_AGENTS_NODE_SUBAGENT_TAB_CONTENT, CSG_AGENTS_NODE_AUX_PANEL, "section", "subagent-tab-content",
		"agy-overview-card",
		NULL, 1500.00f, 697.00f, 304.00f, 106.00f, 0, 0
	},
	{
		CSG_AGENTS_NODE_SUBAGENT_TAB_SIDEBAR, CSG_AGENTS_NODE_SUBAGENT_TAB_CONTENT, "div", "subagent-tab-sidebar",
		"flex flex-col w-full min-w-0",
		NULL, 1509.00f, 706.00f, 286.00f, 24.00f, 0, 0
	},
	{
		CSG_AGENTS_NODE_SUBAGENT_TAB_HEADER, CSG_AGENTS_NODE_SUBAGENT_TAB_SIDEBAR, "span", "subagent-tab-header-title",
		"min-w-0 truncate font-medium text-sm",
		"Goal Command Clear Researcher", 1513.00f, 708.00f, 177.33f, 20.00f, 0, 0
	},
	{
		CSG_AGENTS_NODE_SUBAGENT_TAB_OPEN_FULL, CSG_AGENTS_NODE_SUBAGENT_TAB_SIDEBAR, "button", "subagent-tab-open-full-view",
		"agy-btn-secondary text-sm",
		"Open full view", 1696.33f, 709.50f, 94.67f, 17.00f,
		CSG_AGENTS_EV_SUBAGENT_OPEN_FULL, CSG_AGENTS_EVMASK_CLICK
	},
	{
		CSG_AGENTS_NODE_SUBAGENT_TAB_CONV, CSG_AGENTS_NODE_SUBAGENT_TAB_CONTENT, "div", "subagent-tab-conversation",
		"relative flex-grow basis-0 min-h-0 w-full text-sm text-secondary-foreground",
		"Subagent conversation stream", 1509.00f, 736.00f, 286.00f, 28.00f, 0, 0
	},
	{
		CSG_AGENTS_NODE_SUBAGENT_TAB_COMPOSER, CSG_AGENTS_NODE_SUBAGENT_TAB_CONTENT, "div", "subagent-tab-composer",
		"w-full",
		NULL, 1509.00f, 770.00f, 286.00f, 24.00f, 0, 0
	},
	{
		CSG_AGENTS_NODE_SUBAGENTS_SEE_MORE, CSG_AGENTS_NODE_SUBAGENTS_SECTION, "button", "subagents-see-more-toggle",
		"subagent-see-all",
		"See all", 1509.00f, 655.00f, 286.00f, 23.00f,
		CSG_AGENTS_EV_SUBAGENTS_SEE_MORE, CSG_AGENTS_EVMASK_CLICK
	},
	/* 85..89: Wave 19 Swarms & Skills live panel (/api/swarms, /api/skills, sidecar://swarm/swarm_board/) */
	{
		CSG_AGENTS_NODE_SWARMS_SKILLS_SECTION, CSG_AGENTS_NODE_AUX_PANEL, "section", "overview-swarms-skills-section",
		"agy-overview-card",
		"Swarms & Skills", 1500.00f, 901.00f, 304.00f, 152.00f, 0, 0
	},
	{
		CSG_AGENTS_NODE_SWARMS_LIST, CSG_AGENTS_NODE_SWARMS_SKILLS_SECTION, "div", "agy-swarms-list",
		"flex flex-col gap-1",
		NULL, 1509.00f, 936.00f, 286.00f, 28.00f, 0, 0
	},
	{
		CSG_AGENTS_NODE_SWARM_BOARD_LINK, CSG_AGENTS_NODE_SWARMS_SKILLS_SECTION, "a", "agy-swarm-board-link",
		"subagent-see-all",
		"Open Swarm Board", 1509.00f, 966.00f, 286.00f, 48.00f,
		CSG_AGENTS_EV_OPEN_SWARM_BOARD, CSG_AGENTS_EVMASK_CLICK
	},
	{
		CSG_AGENTS_NODE_SKILLS_LIST, CSG_AGENTS_NODE_SWARMS_SKILLS_SECTION, "div", "agy-skills-list",
		"flex flex-col gap-1",
		NULL, 1509.00f, 1016.00f, 286.00f, 28.00f, 0, 0
	},
	{
		CSG_AGENTS_NODE_SWARMS_REFRESH_BTN, CSG_AGENTS_NODE_SWARMS_SKILLS_SECTION, "button", "agy-swarms-refresh-btn",
		"subagent-mini-btn",
		"Refresh", 1769.00f, 912.00f, 20.00f, 20.00f,
		CSG_AGENTS_EV_REFRESH_SWARMS, CSG_AGENTS_EVMASK_CLICK
	}
};

/*
 * Exact CSS custom properties from parity/css/custom_properties.json.
 */
static const csg_uikit_token_t k_agents_tokens[] = {
	{ "--background",              "#070708" },
	{ "--foreground",              "#FFFFFF" },
	{ "--sidebar",                 "#111114" },
	{ "--sidebar-secondary",       "rgb(255 255 255 / 0.09)" },
	{ "--sidebar-muted",           "rgb(255 255 255 / 0.048)" },
	{ "--card",                    "#131317" },
	{ "--card-border",             "rgb(255 255 255 / 0.08)" },
	{ "--glass",                   "#131317" },
	{ "--glass-border",            "rgb(255 255 255 / 0.085)" },
	{ "--border",                  "rgb(255 255 255 / 0.06)" },
	{ "--muted",                   "rgb(255 255 255 / 0.042)" },
	{ "--secondary",               "rgb(255 255 255 / 0.075)" },
	{ "--secondary-foreground",    "#BCBDC6" },
	{ "--muted-foreground",        "#87888F" },
	{ "--placeholder",             "#636470" },
	{ "--primary",                 "#2F71E3" },
	{ "--primary-foreground",      "#FFFFFF" },
	{ "--success",                 "#7aae66" },
	{ "--warning",                 "#f3c949" },
	{ "--error",                   "#de5555" },
	{ "--link",                    "#6a9fcb" },
	{ "--cta",                     "#007acc" },
	{ "--cta-foreground",          "#ffffff" },
	{ "--scrim",                   "rgb(0 0 0 / 0.64)" },
	{ "--ease-expo-out",           "cubic-bezier(0.16, 1, 0.3, 1)" },
	{ "--ease-cubic-out",          "cubic-bezier(0.23, 1, 0.32, 1)" },
	{ "--max-conversation-width",  "48rem" },
	{ "--max-artifact-width",      "56rem" }
};

static const csg_uikit_event_binding_t k_agents_events[] = {
	{ CSG_AGENTS_EV_SELECT_SESSION,      "click", "agents.select_session" },
	{ CSG_AGENTS_EV_TOGGLE_TODO,         "click", "agents.toggle_todo" },
	{ CSG_AGENTS_EV_PROCEED_PLAN,        "click", "agents.proceed_plan" },
	{ CSG_AGENTS_EV_TOGGLE_TOOL_RESULT,  "click", "agents.toggle_tool_result" },
	{ CSG_AGENTS_EV_STEP_APPROVE,        "click", "agents.step_accept" },
	{ CSG_AGENTS_EV_STEP_DENY,           "click", "agents.step_reject" },
	{ CSG_AGENTS_EV_OPEN_MODEL_PICKER,   "click", "agents.open_model_picker" },
	{ CSG_AGENTS_EV_OPEN_PERM_MENU,      "click", "agents.open_permissions_menu" },
	{ CSG_AGENTS_EV_SET_PERM_REVIEW,     "click", "agents.set_permission.request_review" },
	{ CSG_AGENTS_EV_SET_PERM_AUTO,       "click", "agents.set_permission.auto" },
	{ CSG_AGENTS_EV_SET_PERM_TURBO,      "click", "agents.set_permission.turbo" },
	{ CSG_AGENTS_EV_TOGGLE_ORCH_MODE,    "click", "agents.toggle_orchestrator_mode" },
	{ CSG_AGENTS_EV_PICK_ORCH_MODEL,     "click", "agents.pick_orchestrator_model" },
	{ CSG_AGENTS_EV_TOGGLE_AUX_PANEL,    "click", "agents.toggle_aux_panel" },
	{ CSG_AGENTS_EV_SELECT_SUBAGENT,     "click", "agents.select_subagent" },
	{ CSG_AGENTS_EV_EXPAND_SUBAGENT,     "click", "agents.expand_subagent" },
	{ CSG_AGENTS_EV_STOP_SUBAGENT,       "click", "agents.stop_subagent" },
	{ CSG_AGENTS_EV_TOGGLE_SUBAGENT_ALL, "click", "agents.toggle_subagent_children" },
	{ CSG_AGENTS_EV_TOGGLE_BG_TASKS,     "click", "agents.toggle_background_tasks" },
	{ CSG_AGENTS_EV_TOGGLE_KALI_PANEL,   "click", "agents.toggle_kali_panel" },
	{ CSG_AGENTS_EV_OPEN_EMBED,          "click", "agents.open_embed" },
	{ CSG_AGENTS_EV_BG_TASK_COPY,        "click", "agents.background_task_copy" },
	{ CSG_AGENTS_EV_BG_TASK_EXPAND,      "click", "agents.background_task_expand" },
	{ CSG_AGENTS_EV_SUBAGENT_PERM_SRC,   "click", "agents.subagent_permission_source" },
	{ CSG_AGENTS_EV_SUBAGENT_STEPS,      "click", "agents.subagent_steps_toggle" },
	{ CSG_AGENTS_EV_SUBAGENT_OPEN_FULL,  "click", "agents.subagent_open_full_view" },
	{ CSG_AGENTS_EV_SUBAGENTS_SEE_MORE,  "click", "agents.subagents_see_more" },
	{ CSG_AGENTS_EV_OPEN_SWARM_BOARD,    "click", "agents.open_swarm_board" },
	{ CSG_AGENTS_EV_REFRESH_SWARMS,      "click", "agents.refresh_swarms_skills" }
};

static const csg_uikit_surface_t k_agents_surface = {
	.name        = "agents",
	.nodes       = k_agents_nodes,
	.node_count  = sizeof(k_agents_nodes) / sizeof(k_agents_nodes[0]),
	.tokens      = k_agents_tokens,
	.token_count = sizeof(k_agents_tokens) / sizeof(k_agents_tokens[0]),
	.events      = k_agents_events,
	.event_count = sizeof(k_agents_events) / sizeof(k_agents_events[0])
};

const csg_uikit_surface_t *csg_uikit_agents_surface(void) {
	return &k_agents_surface;
}

const csg_uikit_node_t *csg_uikit_agents_find_node(uint16_t id) {
	for (size_t i = 0; i < k_agents_surface.node_count; i++) {
		if (k_agents_nodes[i].id == id) {
			return &k_agents_nodes[i];
		}
	}
	return NULL;
}

const char *csg_uikit_agents_find_token(const char *css_var) {
	if (!css_var) {
		return NULL;
	}
	for (size_t i = 0; i < k_agents_surface.token_count; i++) {
		if (strcmp(k_agents_tokens[i].css_var, css_var) == 0) {
			return k_agents_tokens[i].value;
		}
	}
	return NULL;
}

const csg_geo_icon_metrics_t *csg_uikit_agents_icon_metrics(void) {
	return csg_geometry_icon_metrics();
}

csg_model_family_t csg_uikit_agents_model_family(const char *model_id) {
	if (!model_id || !model_id[0]) {
		return CSG_FAMILY_ORCHESTRATOR;
	}
	if (strstr(model_id, "orchestrator") != NULL) return CSG_FAMILY_ORCHESTRATOR;
	if (strstr(model_id, "claude") != NULL || strstr(model_id, "sonnet") != NULL || strstr(model_id, "opus") != NULL) return CSG_FAMILY_CLAUDE;
	if (strstr(model_id, "gemini") != NULL || strstr(model_id, "neon") != NULL || strstr(model_id, "helium") != NULL || strstr(model_id, "hydrogen") != NULL) return CSG_FAMILY_GEMINI;
	if (strstr(model_id, "gpt") != NULL || strstr(model_id, "openai") != NULL) return CSG_FAMILY_OPENAI;
	if (strstr(model_id, "deepseek") != NULL) return CSG_FAMILY_DEEPSEEK;
	if (strstr(model_id, "minimax") != NULL) return CSG_FAMILY_MINIMAX;
	if (strstr(model_id, "opencode") != NULL) return CSG_FAMILY_OPENCODE;
	if (strstr(model_id, "freebuff") != NULL) return CSG_FAMILY_FREEBUFF;
	return CSG_FAMILY_ORCHESTRATOR;
}

/* Verbatim 14x14 family SVGs from web/ui/brand/svg/family-*.svg (live.css:1471-1515, main.js@7488660) */
static const char *const k_family_svgs[CSG_FAMILY_COUNT] = {
	[CSG_FAMILY_ORCHESTRATOR] =
		"<svg data-testid=\"model-selector-icon\" xmlns=\"http://www.w3.org/2000/svg\" data-icon=\"\" data-agy-model-logo=\"orchestrator\" data-agy-orch-family-icon=\"1\" aria-hidden=\"true\" width=\"14\" height=\"14\" viewBox=\"0 0 24 24\" fill=\"none\" class=\"csg-family-icon agy-model-logo shrink-0 select-none agy-gemini-logo\" style=\"display:block;width:14px;height:14px;\"><defs><linearGradient id=\"agy-gem-base\" x1=\"0%\" y1=\"0%\" x2=\"100%\" y2=\"100%\"><stop offset=\"0%\" stop-color=\"#EA4335\"/><stop offset=\"35%\" stop-color=\"#FBBC04\"/><stop offset=\"68%\" stop-color=\"#34A853\"/><stop offset=\"100%\" stop-color=\"#4285F4\"/></linearGradient><radialGradient id=\"agy-gem-r\" cx=\"50%\" cy=\"6%\" r=\"46%\"><stop offset=\"0%\" stop-color=\"#EA4335\"/><stop offset=\"45%\" stop-color=\"#EA4335\" stop-opacity=\"0.85\"/><stop offset=\"100%\" stop-color=\"#EA4335\" stop-opacity=\"0\"/></radialGradient><radialGradient id=\"agy-gem-y\" cx=\"6%\" cy=\"50%\" r=\"46%\"><stop offset=\"0%\" stop-color=\"#FBBC04\"/><stop offset=\"45%\" stop-color=\"#FBBC04\" stop-opacity=\"0.85\"/><stop offset=\"100%\" stop-color=\"#FBBC04\" stop-opacity=\"0\"/></radialGradient><radialGradient id=\"agy-gem-g\" cx=\"50%\" cy=\"94%\" r=\"46%\"><stop offset=\"0%\" stop-color=\"#34A853\"/><stop offset=\"45%\" stop-color=\"#34A853\" stop-opacity=\"0.85\"/><stop offset=\"100%\" stop-color=\"#34A853\" stop-opacity=\"0\"/></radialGradient><radialGradient id=\"agy-gem-b\" cx=\"94%\" cy=\"50%\" r=\"46%\"><stop offset=\"0%\" stop-color=\"#4285F4\"/><stop offset=\"45%\" stop-color=\"#4285F4\" stop-opacity=\"0.85\"/><stop offset=\"100%\" stop-color=\"#4285F4\" stop-opacity=\"0\"/></radialGradient></defs><path d=\"M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z\" fill=\"url(#agy-gem-base)\"/><path d=\"M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z\" fill=\"url(#agy-gem-r)\"/><path d=\"M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z\" fill=\"url(#agy-gem-y)\"/><path d=\"M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z\" fill=\"url(#agy-gem-g)\"/><path d=\"M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z\" fill=\"url(#agy-gem-b)\"/></svg>",
	[CSG_FAMILY_GEMINI] =
		"<svg data-testid=\"model-selector-icon\" xmlns=\"http://www.w3.org/2000/svg\" data-icon=\"\" data-agy-model-logo=\"gemini\" aria-hidden=\"true\" width=\"14\" height=\"14\" viewBox=\"0 0 24 24\" fill=\"none\" class=\"csg-family-icon agy-model-logo shrink-0 select-none agy-gemini-logo\" style=\"display:block;width:14px;height:14px;\"><defs><linearGradient id=\"agy-gem-base\" x1=\"0%\" y1=\"0%\" x2=\"100%\" y2=\"100%\"><stop offset=\"0%\" stop-color=\"#EA4335\"/><stop offset=\"35%\" stop-color=\"#FBBC04\"/><stop offset=\"68%\" stop-color=\"#34A853\"/><stop offset=\"100%\" stop-color=\"#4285F4\"/></linearGradient><radialGradient id=\"agy-gem-r\" cx=\"50%\" cy=\"6%\" r=\"46%\"><stop offset=\"0%\" stop-color=\"#EA4335\"/><stop offset=\"45%\" stop-color=\"#EA4335\" stop-opacity=\"0.85\"/><stop offset=\"100%\" stop-color=\"#EA4335\" stop-opacity=\"0\"/></radialGradient><radialGradient id=\"agy-gem-y\" cx=\"6%\" cy=\"50%\" r=\"46%\"><stop offset=\"0%\" stop-color=\"#FBBC04\"/><stop offset=\"45%\" stop-color=\"#FBBC04\" stop-opacity=\"0.85\"/><stop offset=\"100%\" stop-color=\"#FBBC04\" stop-opacity=\"0\"/></radialGradient><radialGradient id=\"agy-gem-g\" cx=\"50%\" cy=\"94%\" r=\"46%\"><stop offset=\"0%\" stop-color=\"#34A853\"/><stop offset=\"45%\" stop-color=\"#34A853\" stop-opacity=\"0.85\"/><stop offset=\"100%\" stop-color=\"#34A853\" stop-opacity=\"0\"/></radialGradient><radialGradient id=\"agy-gem-b\" cx=\"94%\" cy=\"50%\" r=\"46%\"><stop offset=\"0%\" stop-color=\"#4285F4\"/><stop offset=\"45%\" stop-color=\"#4285F4\" stop-opacity=\"0.85\"/><stop offset=\"100%\" stop-color=\"#4285F4\" stop-opacity=\"0\"/></radialGradient></defs><path d=\"M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z\" fill=\"url(#agy-gem-base)\"/><path d=\"M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z\" fill=\"url(#agy-gem-r)\"/><path d=\"M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z\" fill=\"url(#agy-gem-y)\"/><path d=\"M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z\" fill=\"url(#agy-gem-g)\"/><path d=\"M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z\" fill=\"url(#agy-gem-b)\"/></svg>",
	[CSG_FAMILY_CLAUDE] =
		"<svg data-testid=\"model-selector-icon\" xmlns=\"http://www.w3.org/2000/svg\" data-icon=\"\" data-agy-model-logo=\"claude\" aria-hidden=\"true\" width=\"14\" height=\"14\" viewBox=\"0 0 24 24\" fill=\"#d97757\" class=\"csg-family-icon agy-model-logo shrink-0 select-none agy-claude-logo\" style=\"display:block;width:14px;height:14px;color:#d97757;\"><path d=\"M4.71 15.96l4.72-2.65.08-.23-.08-.13h-.23l-.79-.05-2.69-.07-2.34-.1-2.26-.12-.57-.12-.53-.71.05-.35.48-.32.69.06 1.52.1 2.28.16 1.65.1 2.45.25h.39l.05-.16-.13-.1-.1-.09L7.2 9.48 4.65 7.79l-1.33-.97-.72-.49-.36-.46-.16-1 .65-.72.88.06.22.06.89.68 1.9 1.47 2.48 1.83.36.3.15-.1-.02-.08-.16-.27-1.35-2.44-1.44-2.48-.64-1.03-.17-.62c-.06-.25-.1-.47-.1-.73l.75-1.01.41-.13.99.13.42.36.62 1.41 1 2.22 1.55 3.02.45.9.24.83.09.25h.16v-.15l.13-1.7.24-2.1.23-2.69.08-.76.37-.9.74-.49.58.28.48.68-.07.44-.28 1.85-.56 2.9-.36 1.94h.21l.24-.24.98-1.3 1.65-2.06.73-.82.85-.9.54-.43h1.03l.76 1.13-.34 1.16-1.06 1.35-.88 1.14-1.26 1.7-.79 1.36.07.11.19-.02 2.85-.61 1.54-.28 1.84-.31.83.39.09.4-.33.81-1.97.48-2.31.46-3.44.81-.04.03.05.06 1.55.15.66.03h1.62l3.02.22.79.52.47.64-.08.48-1.21.62-1.64-.39-3.82-.91-1.31-.33h-.18v.11l1.09 1.07 2 1.81 2.51 2.33.13.58-.32.45-.34-.05-2.2-1.66-.85-.74-1.93-1.62h-.13v.17l.44.65 2.35 3.53.12 1.08-.17.35-.61.21-.67-.12-1.37-1.93-1.42-2.17-1.14-1.95-.14.08-.68 7.26-.32.37-.73.28-.61-.46-.32-.75.32-1.48.39-1.93.32-1.53.28-1.9.17-.63-.01-.04-.14.02-1.44 1.98-2.19 2.96-1.73 1.85-.41.17-.72-.37.07-.66.4-.59 2.4-3.05 1.44-1.89.94-1.09-.01-.16h-.06L6.3 18.23l-1.14.15-.49-.46.06-.75.23-.24 1.92-1.32z\"/></svg>",
	[CSG_FAMILY_OPENAI] =
		"<svg data-testid=\"model-selector-icon\" xmlns=\"http://www.w3.org/2000/svg\" data-icon=\"\" data-agy-model-logo=\"chatgpt\" aria-hidden=\"true\" width=\"14\" height=\"14\" viewBox=\"0 0 24 24\" fill=\"#10a37f\" class=\"csg-family-icon agy-model-logo shrink-0 select-none agy-openai-logo\" style=\"display:block;width:14px;height:14px;color:#10a37f;\"><path d=\"M22.282 9.821a5.985 5.985 0 0 0-.516-4.91 6.046 6.046 0 0 0-6.51-2.9A6.065 6.065 0 0 0 4.981 4.18a5.985 5.985 0 0 0-3.998 2.9 6.046 6.046 0 0 0 .743 7.097 5.98 5.98 0 0 0 .51 4.911 6.051 6.051 0 0 0 6.515 2.9A5.985 5.985 0 0 0 13.26 24a6.056 6.056 0 0 0 5.772-4.206 5.99 5.99 0 0 0 3.997-2.9 6.056 6.056 0 0 0-.747-7.073zM13.26 22.43a4.476 4.476 0 0 1-2.876-1.04l.141-.081 4.779-2.758a.795.795 0 0 0 .392-.681v-6.737l2.02 1.168a.071.071 0 0 1 .038.052v5.583a4.504 4.504 0 0 1-4.494 4.494zM3.6 18.304a4.47 4.47 0 0 1-.535-3.014l.142.085 4.783 2.759a.771.771 0 0 0 .78 0l5.843-3.369v2.332a.08.08 0 0 1-.033.062L9.74 19.95a4.5 4.5 0 0 1-6.14-1.646zM2.34 7.896a4.485 4.485 0 0 1 2.366-1.973V11.6a.766.766 0 0 0 .388.676l5.815 3.355-2.02 1.168a.076.076 0 0 1-.071 0l-4.83-2.786A4.504 4.504 0 0 1 2.34 7.872zm16.597 3.855l-5.833-3.387L15.119 7.2a.076.076 0 0 1 .071 0l4.83 2.791a4.494 4.494 0 0 1-.676 8.105v-5.678a.79.79 0 0 0-.407-.667zm2.01-3.023l-.141-.085-4.774-2.782a.776.776 0 0 0-.785 0L9.409 9.23V6.897a.066.066 0 0 1 .028-.061l4.83-2.787a4.5 4.5 0 0 1 6.68 4.66zm-12.64 4.135l-2.02-1.164a.08.08 0 0 1-.038-.057V6.075a4.5 4.5 0 0 1 7.375-3.453l-.142.08L8.704 5.46a.795.795 0 0 0-.393.681zm1.097-2.365l2.602-1.5 2.607 1.5v2.999l-2.597 1.5-2.607-1.5z\" fill=\"#10a37f\"/></svg>",
	[CSG_FAMILY_DEEPSEEK] =
		"<svg data-testid=\"model-selector-icon\" xmlns=\"http://www.w3.org/2000/svg\" data-icon=\"\" data-agy-model-logo=\"deepseek\" aria-hidden=\"true\" width=\"14\" height=\"14\" viewBox=\"0 0 24 24\" fill=\"#4d6bfe\" class=\"csg-family-icon agy-model-logo shrink-0 select-none agy-deepseek-logo\" style=\"display:block;width:14px;height:14px;color:#4d6bfe;\"><path d=\"M21.4 10.6c-.9-.2-1.8.1-2.5.7-.4.3-.8.3-1.1 0-1.2-1.1-2.9-1.9-5.1-2.2-.8-.1-1.3-.7-1.1-1.5.2-.6.7-1 1.3-1 .5 0 .9-.4.9-.9s-.4-.9-.9-.9c-1.5 0-2.8 1-3.1 2.5-.1.6-.7 1.1-1.3 1.1-3.1.2-5.7 2.2-6.6 5.2-.5 1.8-.3 3.7.7 5.2.9 1.4 2.4 2.4 4.2 2.7 1.2.2 2.5.3 3.8.3 4.3 0 8.1-2 10.2-5.5.4-.7.8-1.5 1-2.3.3-.9.7-1.5 1.3-2 .4-.3.4-1-.1-1.2-.5-.2-1-.2-1.6-.2zM9.2 14.3c-.7 0-1.2-.5-1.2-1.2s.5-1.2 1.2-1.2 1.2.5 1.2 1.2-.5 1.2-1.2 1.2zm6.8 2.4c-1.2 1.5-3.1 2.3-5.2 2.3-1.1 0-2.2-.1-3.2-.4-.4-.1-.6-.5-.5-.9.1-.4.5-.6.9-.5.9.2 1.8.3 2.8.3 1.7 0 3.2-.6 4.1-1.7.3-.3.7-.4 1-.1.3.3.4.7.1 1z\" fill=\"#4d6bfe\"/></svg>",
	[CSG_FAMILY_MINIMAX] =
		"<svg data-testid=\"model-selector-icon\" xmlns=\"http://www.w3.org/2000/svg\" data-icon=\"\" data-agy-model-logo=\"minimax\" aria-hidden=\"true\" width=\"14\" height=\"14\" viewBox=\"0 0 24 24\" class=\"csg-family-icon agy-model-logo shrink-0 select-none\" style=\"display:block;width:14px;height:14px;\"><defs><linearGradient id=\"agy-mm-g\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\"><stop offset=\"0%\" stop-color=\"#ff6b6b\"/><stop offset=\"50%\" stop-color=\"#e23b7c\"/><stop offset=\"100%\" stop-color=\"#7c3aed\"/></linearGradient></defs><rect x=\"0.5\" y=\"0.5\" width=\"23\" height=\"23\" rx=\"5\" fill=\"#000000\"/><rect x=\"3.5\" y=\"9\" width=\"2.4\" height=\"6\" rx=\"1.2\" fill=\"url(#agy-mm-g)\"/><rect x=\"7.1\" y=\"6\" width=\"2.4\" height=\"12\" rx=\"1.2\" fill=\"url(#agy-mm-g)\"/><rect x=\"10.7\" y=\"8\" width=\"2.4\" height=\"8\" rx=\"1.2\" fill=\"url(#agy-mm-g)\"/><rect x=\"14.3\" y=\"4.5\" width=\"2.4\" height=\"15\" rx=\"1.2\" fill=\"url(#agy-mm-g)\"/><rect x=\"17.9\" y=\"8.5\" width=\"2.4\" height=\"7\" rx=\"1.2\" fill=\"url(#agy-mm-g)\"/></svg>",
	[CSG_FAMILY_OPENCODE] =
		"<svg data-testid=\"model-selector-icon\" xmlns=\"http://www.w3.org/2000/svg\" data-icon=\"\" data-agy-model-logo=\"opencode\" aria-hidden=\"true\" width=\"14\" height=\"14\" viewBox=\"0 0 24 24\" fill=\"#8b5cf6\" fill-rule=\"evenodd\" class=\"csg-family-icon agy-model-logo shrink-0 select-none agy-opencode-logo\" style=\"display:block;width:14px;height:14px;color:#8b5cf6;\"><path d=\"M16 6H8v12h8V6zm4 16H4V2h16v20z\"></path></svg>",
	[CSG_FAMILY_FREEBUFF] =
		"<svg data-testid=\"model-selector-icon\" xmlns=\"http://www.w3.org/2000/svg\" data-icon=\"\" data-agy-model-logo=\"freebuff\" aria-hidden=\"true\" width=\"14\" height=\"14\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"#22c55e\" stroke-width=\"2.1\" stroke-linecap=\"round\" stroke-linejoin=\"round\" class=\"csg-family-icon agy-model-logo shrink-0 select-none\" style=\"display:block;width:14px;height:14px;\"><path d=\"M13 2 3 14h9l-1 8 10-12h-9l1-8Z\"/></svg>"
};

const char *csg_uikit_agents_family_svg(csg_model_family_t family) {
	if (family < 0 || family >= CSG_FAMILY_COUNT) {
		return k_family_svgs[CSG_FAMILY_ORCHESTRATOR];
	}
	return k_family_svgs[family];
}

const char *csg_uikit_agents_run_status_name(csg_cascade_run_status_t status) {
	switch (status) {
		case CSG_CASCADE_IDLE:      return "IDLE";
		case CSG_CASCADE_RUNNING:   return "RUNNING";
		case CSG_CASCADE_CANCELING: return "CANCELING";
		case CSG_CASCADE_BUSY:      return "BUSY";
		case CSG_CASCADE_UNSPECIFIED:
		default:                    return "UNSPECIFIED";
	}
}

const char *csg_uikit_agents_step_status_name(csg_cortex_step_status_t status) {
	switch (status) {
		case CSG_STEP_PENDING:     return "PENDING";
		case CSG_STEP_RUNNING:     return "RUNNING";
		case CSG_STEP_DONE:        return "DONE";
		case CSG_STEP_INVALID:     return "INVALID";
		case CSG_STEP_CLEARED:     return "CLEARED";
		case CSG_STEP_CANCELED:    return "CANCELED";
		case CSG_STEP_ERROR:       return "ERROR";
		case CSG_STEP_GENERATING:  return "GENERATING";
		case CSG_STEP_WAITING:     return "WAITING";
		case CSG_STEP_QUEUED:      return "QUEUED";
		case CSG_STEP_INTERRUPTED: return "INTERRUPTED";
		case CSG_STEP_UNSPECIFIED:
		default:                   return "UNSPECIFIED";
	}
}

const char *csg_uikit_agents_permission_preset_name(csg_permission_preset_t preset) {
	switch (preset) {
		case CSG_PERM_REQUEST_REVIEW: return "Request Review";
		case CSG_PERM_AUTO:           return "Auto";
		case CSG_PERM_TURBO:          return "Turbo";
		default:                      return "Request Review";
	}
}

const char *csg_uikit_agents_phase_channel(csg_agent_phase_t phase) {
	switch (phase) {
		case CSG_PHASE_LOADING:           return "phase:loading";
		case CSG_PHASE_THINKING:          return "phase:thinking";
		case CSG_PHASE_THINKING_ELLIPSIS: return "phase:thinking-ellipsis";
		case CSG_PHASE_WORKING:           return "phase:working";
		case CSG_PHASE_IDLE:
		default:                          return "";
	}
}

const char *csg_uikit_agents_status_tone_class(csg_status_tone_t tone) {
	/* Matches Vld map in parity/reverse/bundles/main.js @8602041 */
	switch (tone) {
		case CSG_TONE_PRIMARY: return "bg-primary";
		case CSG_TONE_ERROR:   return "bg-red-600";
		case CSG_TONE_AMBER:   return "bg-amber-500";
		case CSG_TONE_MUTED:   return "bg-muted-foreground";
		default:               return "bg-primary";
	}
}

const char *csg_uikit_agents_tool_native_name(
	csg_provider_id_t provider,
	csg_generic_tool_id_t tool
) {
	const csg_tool_binding_t *binding = csg_adapter_get_binding(provider, tool);
	if (!binding || !binding->supported || !binding->native_name || !binding->native_name[0]) {
		return NULL;
	}
	return binding->native_name;
}

bool csg_uikit_agents_format_approval_line(
	csg_account_store_t *store,
	csg_provider_id_t provider,
	csg_generic_tool_id_t tool,
	const char *model_id,
	int64_t now_sec,
	char *out_buf,
	size_t out_cap
) {
	if (!store || !out_buf || out_cap == 0u) {
		return false;
	}
	const csg_provider_spec_t *pspec = csg_provider_get(provider);
	const char *tool_name = csg_uikit_agents_tool_native_name(provider, tool);
	if (!pspec || !tool_name) {
		return false;
	}

	csg_selection_result_t sel = csg_accounts_select_for_inference(store, model_id, now_sec);
	if (!sel.account) {
		int n = snprintf(out_buf, out_cap, "%s: %s (no eligible account)",
		                 pspec->slug, tool_name);
		return n > 0 && (size_t)n < out_cap;
	}

	double rem_pct = 100.0;
	if (model_id && model_id[0]) {
		const csg_model_quota_t *q = csg_account_find_quota_const(sel.account, model_id);
		if (q) {
			rem_pct = q->remaining_pct;
		}
	}

	int n = snprintf(
		out_buf, out_cap,
		"%s: %s [%s | %s | %.0f%%]",
		pspec->slug,
		tool_name,
		csg_account_role_name(sel.account->role),
		csg_account_state_name(sel.account->state),
		rem_pct
	);
	return n > 0 && (size_t)n < out_cap;
}
