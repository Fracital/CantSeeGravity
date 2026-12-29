#include "uikit/automations/csg_uikit_automations.h"
#include "web/csg_vdom.h"

#include <stdio.h>
#include <string.h>

#define EV_BIT(e) ((uint8_t)(1u << (unsigned)(e)))

static const csg_uikit_node_t k_auto_nodes[] = {
	/* 1: Root viewport shell (CAPTURED: geo[0] 1829x983) */
	{
		CSG_AUTO_NODE_ROOT, 0, "div", "csg-automations-root",
		"relative w-screen h-[100dvh] overflow-hidden dark bg-background text-foreground flex",
		NULL, 0.0f, 0.0f, 1829.0f, 983.0f, 0, 0
	},
	/* 2: Left sidebar (CAPTURED: geo[10] 0,0,256,983) */
	{
		CSG_AUTO_NODE_SIDEBAR, CSG_AUTO_NODE_ROOT, "nav", "csg-automations-sidebar",
		"h-full w-full flex flex-col pb-2 bg-sidebar",
		NULL, 0.0f, 0.0f, 256.0f, 983.0f, 0, 0
	},
	/* 3: Sidebar Automations button (CAPTURED: geo[20] 8,76,240,32; controls[0] 128,92) */
	{
		CSG_AUTO_NODE_NAV_BUTTON, CSG_AUTO_NODE_SIDEBAR, "button", "automations-button",
		"agy-button agy-button-custom inline-flex items-center font-normal rounded-lg py-1.5 w-full justify-start min-w-0 gap-2 px-2.5 bg-transparent text-foreground hover:bg-sidebar-muted",
		"Automations", 8.0f, 76.0f, 240.0f, 32.0f,
		CSG_AUTO_EV_OPEN_VIEW, EV_BIT(CSG_EV_CLICK)
	},
	/* 4: Credential status dot on sidebar button (CAPTURED markup: main.js L22877) */
	{
		CSG_AUTO_NODE_STATUS_DOT, CSG_AUTO_NODE_NAV_BUTTON, "span", "automations-status-dot",
		"ml-auto h-2 w-2 shrink-0 rounded-full bg-warning",
		NULL, 229.0f, 88.0f, 8.0f, 8.0f, 0, 0
	},
	/* 5: Main Automations inset view (CAPTURED: geo[781] 257,40,1564,935; main.js pLe) */
	{
		CSG_AUTO_NODE_VIEW, CSG_AUTO_NODE_ROOT, "div", "sidecars-view",
		"@container/sidecars flex-1 flex flex-row overflow-hidden h-full min-h-0 min-w-0 bg-background",
		NULL, 257.0f, 40.0f, 1564.0f, 935.0f, 0, 0
	},
	/* 6: Header row (CAPTURED: 02_automations.png; max-w-[880px] centered in 1564px) */
	{
		CSG_AUTO_NODE_HEADER, CSG_AUTO_NODE_VIEW, "div", "automations-header",
		"flex flex-wrap items-center justify-between gap-x-4 gap-y-2",
		NULL, 631.0f, 73.0f, 816.0f, 32.0f, 0, 0
	},
	/* 7: Heading "Automations" (CAPTURED: 02_automations.png, main.js pLe) */
	{
		CSG_AUTO_NODE_TITLE, CSG_AUTO_NODE_HEADER, "h1", "automations-title",
		"text-xl font-medium text-foreground select-none m-0",
		"Automations", 643.0f, 75.0f, 114.22f, 28.0f, 0, 0
	},
	/* 8: Create with Prompt button (CAPTURED: 02_automations.png, main.js pLe) */
	{
		CSG_AUTO_NODE_BTN_CREATE_PROMPT, CSG_AUTO_NODE_HEADER, "button", "sidecar-create-with-prompt",
		"agy-button inline-flex items-center gap-1.5 rounded-lg bg-secondary text-secondary-foreground pl-2.5 pr-3 h-8 text-base font-medium",
		"Create with Prompt", 1177.09f, 73.0f, 177.36f, 32.0f,
		CSG_AUTO_EV_CREATE_WITH_PROMPT, EV_BIT(CSG_EV_CLICK)
	},
	/* 9: + New button (CAPTURED: 02_automations.png, main.js pLe) */
	{
		CSG_AUTO_NODE_BTN_NEW, CSG_AUTO_NODE_HEADER, "button", "sidecar-new-button",
		"agy-button inline-flex items-center gap-1.5 rounded-lg bg-secondary text-secondary-foreground pl-2.5 pr-3 h-8 text-base font-medium",
		"New", 1362.45f, 73.0f, 72.55f, 32.0f,
		CSG_AUTO_EV_OPEN_NEW_FLOW, EV_BIT(CSG_EV_CLICK)
	},
	/* 10: Search input (CAPTURED markup: main.js pLe) */
	{
		CSG_AUTO_NODE_SEARCH, CSG_AUTO_NODE_VIEW, "input", "sidecars-search-input",
		"w-full h-9 rounded-lg border border-border bg-muted px-3 text-sm text-foreground placeholder:text-placeholder",
		NULL, 643.0f, 290.0f, 792.0f, 36.0f,
		CSG_AUTO_EV_SEARCH_INPUT, EV_BIT(CSG_EV_INPUT)
	},
	/* 11: Empty state (CAPTURED: 02_automations.png, main.js pLe) */
	{
		CSG_AUTO_NODE_EMPTY_STATE, CSG_AUTO_NODE_VIEW, "div", "sidecar-list-empty",
		"px-2.5 py-16",
		"No automations yet", 631.0f, 306.0f, 816.0f, 196.0f, 0, 0
	},
	/* 12: Automation list container (CAPTURED markup: main.js SKe) */
	{
		CSG_AUTO_NODE_LIST, CSG_AUTO_NODE_VIEW, "section", "sidecar-list",
		"flex flex-col",
		NULL, 631.0f, 342.0f, 816.0f, 348.0f, 0, 0
	},
	/* 13: Group header (CAPTURED markup: main.js L23772, data-testid="automation-group") */
	{
		CSG_AUTO_NODE_GROUP_SCHEDULED, CSG_AUTO_NODE_LIST, "h2", "automation-group",
		"m-0 grid grid-cols-[minmax(0,1fr)_150px_150px_112px] items-baseline gap-x-4 px-3 pb-1 pt-5 text-sm font-normal text-muted-foreground select-none",
		"Scheduled", 631.0f, 342.0f, 816.0f, 44.0f, 0, 0
	},
	/* 14: Automation row (CAPTURED markup: main.js XKe/UKe) */
	{
		CSG_AUTO_NODE_ROW, CSG_AUTO_NODE_LIST, "div", "sidecar-row",
		"group grid min-h-[52px] cursor-pointer grid-cols-[minmax(0,1fr)_150px_150px_112px] items-center gap-x-4 rounded-[10px] px-3 py-2 hover:bg-muted",
		NULL, 631.0f, 386.0f, 816.0f, 54.0f,
		CSG_AUTO_EV_OPEN_DETAIL, EV_BIT(CSG_EV_CLICK)
	},
	/* 15: Row automation name (CAPTURED markup: main.js L23778) */
	{
		CSG_AUTO_NODE_ROW_NAME, CSG_AUTO_NODE_ROW, "div", "automation-name",
		"truncate leading-5 text-foreground",
		"Morning bug summary", 643.0f, 394.0f, 158.3f, 20.0f, 0, 0
	},
	/* 16: Row untrusted warning badge (CAPTURED markup: main.js L23774) */
	{
		CSG_AUTO_NODE_ROW_UNTRUSTED, CSG_AUTO_NODE_ROW, "span", "automation-untrusted-warning",
		"flex shrink-0 items-center text-warning select-none",
		NULL, 771.67f, 548.0f, 16.0f, 16.0f, 0, 0
	},
	/* 17: Row error badge (CAPTURED markup: main.js L23775) */
	{
		CSG_AUTO_NODE_ROW_ERROR, CSG_AUTO_NODE_ROW, "span", "automation-error",
		"flex shrink-0 items-center text-error select-none",
		NULL, 808.47f, 646.0f, 16.0f, 16.0f, 0, 0
	},
	/* 18: Row next run cell (CAPTURED markup: main.js L23782) */
	{
		CSG_AUTO_NODE_ROW_NEXT_RUN, CSG_AUTO_NODE_ROW, "span", "automation-next-run",
		"whitespace-nowrap text-secondary-foreground tabular-nums",
		"Tomorrow, 9:00 AM", 991.0f, 403.0f, 150.0f, 20.0f, 0, 0
	},
	/* 19: Row last run cell (CAPTURED markup: main.js L23781) */
	{
		CSG_AUTO_NODE_ROW_LAST_RUN, CSG_AUTO_NODE_ROW, "span", "automation-last-run",
		"flex items-center gap-1.5 text-secondary-foreground tabular-nums",
		"Today, 9:00 AM", 1157.0f, 403.0f, 150.0f, 20.0f, 0, 0
	},
	/* 20: Row last run starting indicator (CAPTURED markup: main.js L23789) */
	{
		CSG_AUTO_NODE_ROW_LAST_RUN_STARTING, CSG_AUTO_NODE_ROW_LAST_RUN, "span", "automation-last-run-starting",
		"flex items-center gap-1.5 text-muted-foreground",
		"Starting...", 1157.0f, 403.0f, 88.0f, 20.0f, 0, 0
	},
	/* 21: Row last run error indicator (CAPTURED markup: main.js L23790) */
	{
		CSG_AUTO_NODE_ROW_LAST_RUN_ERROR, CSG_AUTO_NODE_ROW_LAST_RUN, "span", "automation-last-run-error",
		"flex items-center gap-1 text-error",
		"Failed", 1157.0f, 653.0f, 117.3f, 20.0f, 0, 0
	},
	/* 22: Row Run Now button (CAPTURED markup: main.js L23789) */
	{
		CSG_AUTO_NODE_ROW_RUN_NOW, CSG_AUTO_NODE_ROW, "button", "automation-run-now",
		"agy-button inline-flex items-center justify-center rounded-lg h-7 w-7 text-muted-foreground hover:bg-secondary",
		NULL, 1369.0f, 399.0f, 28.0f, 28.0f,
		CSG_AUTO_EV_RUN_NOW, EV_BIT(CSG_EV_CLICK)
	},
	/* 23: Row Restart button for always-on sidecars (CAPTURED markup: main.js L23788) */
	{
		CSG_AUTO_NODE_ROW_RESTART, CSG_AUTO_NODE_ROW, "button", "automation-restart",
		"agy-button inline-flex items-center justify-center rounded-lg h-7 w-7 text-muted-foreground hover:bg-secondary",
		NULL, 1369.0f, 551.0f, 28.0f, 28.0f,
		CSG_AUTO_EV_RESTART, EV_BIT(CSG_EV_CLICK)
	},
	/* 24: Row enabled switch (CAPTURED markup: main.js UKe) */
	{
		CSG_AUTO_NODE_ROW_TOGGLE, CSG_AUTO_NODE_ROW, "button", "sidecar-enable-toggle",
		"agy-switch inline-flex items-center rounded-full h-5 w-9 cursor-pointer",
		NULL, 1403.0f, 404.0f, 32.0f, 18.0f,
		CSG_AUTO_EV_TOGGLE_ENABLED, EV_BIT(CSG_EV_CLICK)
	},
	/* 25: Per-automation detail page (CAPTURED markup: main.js L23766) */
	{
		CSG_AUTO_NODE_DETAIL_PAGE, CSG_AUTO_NODE_VIEW, "div", "automation-detail-page",
		"flex w-full max-w-[880px] mx-auto flex-col px-8 pt-8 pb-20",
		NULL, 631.0f, 40.0f, 880.0f, 895.0f, 0, 0
	},
	/* 26: Detail error banner (CAPTURED markup: main.js L23762) */
	{
		CSG_AUTO_NODE_DETAIL_ERROR, CSG_AUTO_NODE_DETAIL_PAGE, "p", "automation-detail-error",
		"m-0 mt-2 flex items-start gap-1.5 text-compact text-error",
		"Could not start.", 663.0f, 128.0f, 816.0f, 24.0f, 0, 0
	},
	/* 27: Settings container (CAPTURED markup: main.js L23683) */
	{
		CSG_AUTO_NODE_SETTINGS, CSG_AUTO_NODE_DETAIL_PAGE, "div", "automation-settings",
		"flex flex-col gap-1",
		NULL, 663.0f, 160.0f, 816.0f, 120.0f, 0, 0
	},
	/* 28: Settings edit pipeline bar (CAPTURED markup: main.js L23683) */
	{
		CSG_AUTO_NODE_SETTINGS_EDIT, CSG_AUTO_NODE_SETTINGS, "div", "automation-settings-edit",
		"grid items-stretch rounded-xl border border-border cursor-pointer hover:bg-muted transition-colors",
		NULL, 663.0f, 188.0f, 816.0f, 64.0f,
		CSG_AUTO_EV_SETTINGS_EDIT, EV_BIT(CSG_EV_CLICK)
	},
	/* 29: Model unavailable warning (CAPTURED markup: main.js L23687) */
	{
		CSG_AUTO_NODE_MODEL_UNAVAILABLE, CSG_AUTO_NODE_SETTINGS, "p", "automation-model-unavailable",
		"m-0 flex items-center gap-1.5 text-compact text-warning",
		"Pick a model to change it.", 663.0f, 258.0f, 816.0f, 20.0f, 0, 0
	},
	/* 30: Schedule editor controls (CAPTURED markup: main.js L23657) */
	{
		CSG_AUTO_NODE_SCHEDULE_EDITOR, CSG_AUTO_NODE_SETTINGS, "div", "automation-schedule-editor",
		"flex flex-col gap-2.5",
		NULL, 663.0f, 288.0f, 816.0f, 96.0f,
		CSG_AUTO_EV_SCHEDULE_CHANGE, EV_BIT(CSG_EV_INPUT)
	},
	/* 31: Settings Save button (CAPTURED markup: main.js L23690) */
	{
		CSG_AUTO_NODE_SETTINGS_SAVE, CSG_AUTO_NODE_SETTINGS, "button", "automation-settings-save",
		"agy-button rounded-lg bg-primary text-primary-foreground px-3 h-8 text-sm font-medium",
		"Save", 663.0f, 392.0f, 64.0f, 32.0f,
		CSG_AUTO_EV_SETTINGS_SAVE, EV_BIT(CSG_EV_CLICK)
	},
	/* 32: Settings Cancel button (CAPTURED markup: main.js L23691) */
	{
		CSG_AUTO_NODE_SETTINGS_CANCEL, CSG_AUTO_NODE_SETTINGS, "button", "automation-settings-cancel",
		"agy-button rounded-lg bg-secondary text-foreground px-3 h-8 text-sm font-medium",
		"Cancel", 735.0f, 392.0f, 72.0f, 32.0f,
		CSG_AUTO_EV_SETTINGS_CANCEL, EV_BIT(CSG_EV_CLICK)
	},
	/* 33: Instructions section (CAPTURED markup: main.js L23692) */
	{
		CSG_AUTO_NODE_INSTRUCTIONS, CSG_AUTO_NODE_DETAIL_PAGE, "section", "automation-instructions",
		"flex flex-col",
		NULL, 663.0f, 444.0f, 816.0f, 132.0f, 0, 0
	},
	/* 34: Instructions Edit button (CAPTURED markup: main.js L23696) */
	{
		CSG_AUTO_NODE_INSTRUCTIONS_EDIT, CSG_AUTO_NODE_INSTRUCTIONS, "button", "automation-instructions-edit",
		"agy-button inline-flex items-center gap-1 rounded-md px-2 h-6 text-sm text-muted-foreground hover:bg-muted",
		"Edit", 1423.0f, 444.0f, 56.0f, 24.0f,
		CSG_AUTO_EV_INSTRUCTIONS_EDIT, EV_BIT(CSG_EV_CLICK)
	},
	/* 35: Instructions read-sources summary (CAPTURED markup: main.js L23696) */
	{
		CSG_AUTO_NODE_INSTRUCTIONS_READS, CSG_AUTO_NODE_INSTRUCTIONS, "p", "automation-instructions-reads",
		"m-0 text-compact text-muted-foreground",
		"Reads Buganizer, read-only", 679.0f, 480.0f, 784.0f, 20.0f, 0, 0
	},
	/* 36: Instructions text container (CAPTURED markup: main.js L23692) */
	{
		CSG_AUTO_NODE_INSTRUCTIONS_TEXT, CSG_AUTO_NODE_INSTRUCTIONS, "div", "automation-instructions-text",
		"flex flex-col gap-2 select-text",
		NULL, 679.0f, 504.0f, 784.0f, 64.0f, 0, 0
	},
	/* 37: Instructions markdown body (CAPTURED markup: main.js L23693) */
	{
		CSG_AUTO_NODE_INSTRUCTIONS_MD, CSG_AUTO_NODE_INSTRUCTIONS_TEXT, "div", "automation-instructions-markdown",
		"leading-6 text-foreground",
		NULL, 679.0f, 504.0f, 784.0f, 64.0f, 0, 0
	},
	/* 38: Command section (CAPTURED markup: main.js L23685/L23699) */
	{
		CSG_AUTO_NODE_COMMAND, CSG_AUTO_NODE_DETAIL_PAGE, "section", "automation-command",
		"flex flex-col",
		NULL, 663.0f, 588.0f, 816.0f, 80.0f, 0, 0
	},
	/* 39: Command text code block (CAPTURED markup: main.js L23699) */
	{
		CSG_AUTO_NODE_COMMAND_TEXT, CSG_AUTO_NODE_COMMAND, "code", "automation-command-text",
		"break-all font-mono text-sm text-foreground select-text",
		NULL, 679.0f, 624.0f, 784.0f, 24.0f, 0, 0
	},
	/* 40: Raw args section (CAPTURED markup: main.js L23700) */
	{
		CSG_AUTO_NODE_RAW_ARGS, CSG_AUTO_NODE_DETAIL_PAGE, "section", "automation-raw-args",
		"flex flex-col",
		NULL, 663.0f, 676.0f, 816.0f, 80.0f, 0, 0
	},
	/* 41: Raw args text code block (CAPTURED markup: main.js L23701) */
	{
		CSG_AUTO_NODE_RAW_ARGS_TEXT, CSG_AUTO_NODE_RAW_ARGS, "code", "automation-raw-args-text",
		"break-all font-mono text-sm text-foreground select-text",
		NULL, 679.0f, 712.0f, 784.0f, 24.0f, 0, 0
	},
	/* 42: Run history section (CAPTURED markup: main.js L23702) */
	{
		CSG_AUTO_NODE_RUNS, CSG_AUTO_NODE_DETAIL_PAGE, "section", "automation-runs",
		"flex flex-col",
		NULL, 663.0f, 768.0f, 816.0f, 160.0f, 0, 0
	},
	/* 43: All runs toggle button (CAPTURED markup: main.js L23703) */
	{
		CSG_AUTO_NODE_RUNS_ALL, CSG_AUTO_NODE_RUNS, "button", "automation-runs-all",
		"agy-button rounded-md px-2 h-6 text-sm text-muted-foreground hover:bg-muted",
		"All runs", 1411.0f, 768.0f, 68.0f, 24.0f,
		CSG_AUTO_EV_SHOW_ALL_RUNS, EV_BIT(CSG_EV_CLICK)
	},
	/* 44: Run history row (CAPTURED markup: main.js L23702) */
	{
		CSG_AUTO_NODE_RUN_ITEM, CSG_AUTO_NODE_RUNS, "button", "automation-run",
		"h-auto w-full justify-start rounded-none px-3 py-2.5 text-left font-normal text-secondary-foreground",
		NULL, 663.0f, 800.0f, 816.0f, 40.0f,
		CSG_AUTO_EV_OPEN_RUN, EV_BIT(CSG_EV_CLICK)
	},
	/* 45: Run status indicator (CAPTURED markup: main.js L23707) */
	{
		CSG_AUTO_NODE_RUN_STATUS, CSG_AUTO_NODE_RUN_ITEM, "span", "automation-status",
		"flex h-4 w-4 shrink-0 items-center justify-center",
		NULL, 675.0f, 812.0f, 16.0f, 16.0f, 0, 0
	},
	/* 46: Create / New Automation flow (CAPTURED markup: main.js oLe) */
	{
		CSG_AUTO_NODE_CREATE_MODAL, CSG_AUTO_NODE_VIEW, "div", "new-sidecar-modal",
		"flex-1 overflow-y-auto w-full max-w-2xl mx-auto flex flex-col gap-6 p-8 pb-20 text-left",
		NULL, 703.0f, 40.0f, 672.0f, 680.0f, 0, 0
	},
	/* 47: Local / Cloud execution kind toggle (CAPTURED markup: main.js L23825) */
	{
		CSG_AUTO_NODE_KIND_TOGGLE, CSG_AUTO_NODE_CREATE_MODAL, "button", "automation-kind-toggle",
		"agy-select-trigger flex items-center gap-1.5 pl-2.5 pr-2 h-8 rounded-lg border border-border bg-muted text-foreground text-sm font-medium",
		"This computer", 735.0f, 120.0f, 148.0f, 32.0f,
		CSG_AUTO_EV_KIND_CHANGE, EV_BIT(CSG_EV_CLICK)
	},
	/* 48: Create submit button (CAPTURED markup: main.js oLe) */
	{
		CSG_AUTO_NODE_CREATE_SUBMIT, CSG_AUTO_NODE_CREATE_MODAL, "button", "new-sidecar-submit",
		"agy-button rounded-lg bg-primary text-primary-foreground px-3 h-8 text-sm font-medium",
		"Create", 1267.0f, 72.0f, 76.0f, 32.0f,
		CSG_AUTO_EV_CREATE_SUBMIT, EV_BIT(CSG_EV_CLICK)
	},
	/* 49: Sidebar nav items container (CAPTURED: geo[12]/[13]) */
	{
		CSG_AUTO_NODE_SIDEBAR_NAV_ITEMS, CSG_AUTO_NODE_SIDEBAR, "div", "sidebar-navigation-items",
		"agy-sidebar-nav", NULL, 0.0f, 40.0f, 256.0f, 68.0f, 0, 0
	},
	/* 50: New Conversation sidebar button */
	{
		CSG_AUTO_NODE_NEW_CONVO_BTN, CSG_AUTO_NODE_SIDEBAR_NAV_ITEMS, "button", "new-conversation-button",
		"agy-sidebar-btn is-outline", "New Conversation", 8.0f, 40.0f, 240.0f, 32.0f, 0, 0
	},
	/* 51: Cloud trigger row */
	{
		CSG_AUTO_NODE_CLOUD_ROW, CSG_AUTO_NODE_LIST, "div", "cloud-trigger-row",
		"agy-row", NULL, 631.0f, 440.0f, 816.0f, 54.0f,
		CSG_AUTO_EV_OPEN_DETAIL, EV_BIT(CSG_EV_CLICK)
	},
	/* 52: Cloud trigger enable toggle */
	{
		CSG_AUTO_NODE_CLOUD_TOGGLE, CSG_AUTO_NODE_CLOUD_ROW, "button", "cloud-trigger-enable-toggle",
		"agy-switch", NULL, 1403.0f, 458.0f, 32.0f, 18.0f,
		CSG_AUTO_EV_TOGGLE_ENABLED, EV_BIT(CSG_EV_CLICK)
	},
	/* 53..59: Schedule editor sub-controls (main.js KJe) */
	{
		CSG_AUTO_NODE_SCHED_REPEAT, CSG_AUTO_NODE_SCHEDULE_EDITOR, "select", "schedule-repeat",
		"agy-select", NULL, 739.0f, 288.0f, 140.0f, 32.0f,
		CSG_AUTO_EV_SCHEDULE_CHANGE, EV_BIT(CSG_EV_INPUT)
	},
	{
		CSG_AUTO_NODE_SCHED_TIME, CSG_AUTO_NODE_SCHEDULE_EDITOR, "select", "schedule-time",
		"agy-select", NULL, 900.0f, 288.0f, 110.0f, 32.0f,
		CSG_AUTO_EV_SCHEDULE_CHANGE, EV_BIT(CSG_EV_INPUT)
	},
	{
		CSG_AUTO_NODE_SCHED_TIMEZONE, CSG_AUTO_NODE_SCHEDULE_EDITOR, "span", "schedule-timezone",
		"agy-cell-muted", "America/Los_Angeles", 1018.0f, 294.0f, 140.0f, 20.0f, 0, 0
	},
	{
		CSG_AUTO_NODE_SCHED_CUSTOM, CSG_AUTO_NODE_SCHEDULE_EDITOR, "div", "schedule-custom",
		"agy-custom-box", NULL, 739.0f, 330.0f, 680.0f, 96.0f, 0, 0
	},
	{
		CSG_AUTO_NODE_SCHED_EVERY_HOURS, CSG_AUTO_NODE_SCHED_CUSTOM, "select", "schedule-every-hours",
		"agy-select", NULL, 830.0f, 342.0f, 64.0f, 32.0f,
		CSG_AUTO_EV_SCHEDULE_CHANGE, EV_BIT(CSG_EV_INPUT)
	},
	{
		CSG_AUTO_NODE_SCHED_CUSTOM_UNIT, CSG_AUTO_NODE_SCHED_CUSTOM, "select", "schedule-custom-unit",
		"agy-select", NULL, 902.0f, 342.0f, 96.0f, 32.0f,
		CSG_AUTO_EV_SCHEDULE_CHANGE, EV_BIT(CSG_EV_INPUT)
	},
	{
		CSG_AUTO_NODE_SCHED_DOM, CSG_AUTO_NODE_SCHED_CUSTOM, "select", "schedule-day-of-month",
		"agy-select", NULL, 1040.0f, 342.0f, 64.0f, 32.0f,
		CSG_AUTO_EV_SCHEDULE_CHANGE, EV_BIT(CSG_EV_INPUT)
	},
	/* 60..71: Detail pane & editor sub-controls (main.js NKe/hKe/jKe) */
	{
		CSG_AUTO_NODE_SIDECAR_DETAIL, CSG_AUTO_NODE_DETAIL_PAGE, "div", "sidecar-detail",
		"flex flex-col gap-5", NULL, 663.0f, 72.0f, 816.0f, 820.0f, 0, 0
	},
	{
		CSG_AUTO_NODE_DETAIL_CLOSE, CSG_AUTO_NODE_SIDECAR_DETAIL, "button", "sidecar-detail-close",
		"agy-btn agy-btn-ghost agy-btn-icon", NULL, 663.0f, 72.0f, 28.0f, 28.0f,
		CSG_AUTO_EV_CLOSE_DETAIL, EV_BIT(CSG_EV_CLICK)
	},
	{
		CSG_AUTO_NODE_DETAIL_TOGGLE, CSG_AUTO_NODE_SIDECAR_DETAIL, "button", "sidecar-detail-enable-toggle",
		"agy-switch", NULL, 1300.0f, 78.0f, 32.0f, 18.0f,
		CSG_AUTO_EV_TOGGLE_ENABLED, EV_BIT(CSG_EV_CLICK)
	},
	{
		CSG_AUTO_NODE_DETAIL_RUN_NOW, CSG_AUTO_NODE_SIDECAR_DETAIL, "button", "sidecar-detail-run-now",
		"agy-btn agy-btn-secondary agy-btn-rect", "Run Now", 1340.0f, 72.0f, 96.0f, 32.0f,
		CSG_AUTO_EV_RUN_NOW, EV_BIT(CSG_EV_CLICK)
	},
	{
		CSG_AUTO_NODE_SCHEDULE_VALUE, CSG_AUTO_NODE_SETTINGS_EDIT, "div", "automation-schedule-value",
		"agy-pipeline-cell", NULL, 663.0f, 188.0f, 260.0f, 64.0f, 0, 0
	},
	{
		CSG_AUTO_NODE_MODEL_VALUE, CSG_AUTO_NODE_SETTINGS_EDIT, "div", "automation-model-value",
		"agy-pipeline-cell", NULL, 940.0f, 188.0f, 260.0f, 64.0f, 0, 0
	},
	{
		CSG_AUTO_NODE_SCHED_EDITOR_PANEL, CSG_AUTO_NODE_SETTINGS, "div", "schedule-editor-panel",
		"agy-editor-panel", NULL, 663.0f, 280.0f, 816.0f, 220.0f, 0, 0
	},
	{
		CSG_AUTO_NODE_SCHED_EDITOR_MODEL, CSG_AUTO_NODE_SCHED_EDITOR_PANEL, "select", "schedule-editor-model",
		"agy-select", NULL, 739.0f, 392.0f, 200.0f, 32.0f,
		CSG_AUTO_EV_SCHEDULE_CHANGE, EV_BIT(CSG_EV_INPUT)
	},
	{
		CSG_AUTO_NODE_SCHED_EDITOR_CONV, CSG_AUTO_NODE_SCHED_EDITOR_PANEL, "select", "schedule-editor-conversation-mode",
		"agy-select", NULL, 739.0f, 432.0f, 180.0f, 32.0f,
		CSG_AUTO_EV_SCHEDULE_CHANGE, EV_BIT(CSG_EV_INPUT)
	},
	{
		CSG_AUTO_NODE_SCHED_EDITOR_PROMPT, CSG_AUTO_NODE_INSTRUCTIONS, "textarea", "schedule-editor-prompt",
		"agy-textarea", NULL, 679.0f, 504.0f, 784.0f, 96.0f,
		CSG_AUTO_EV_INSTRUCTIONS_EDIT, EV_BIT(CSG_EV_INPUT)
	},
	{
		CSG_AUTO_NODE_SCHED_EDITOR_SAVE, CSG_AUTO_NODE_INSTRUCTIONS, "button", "schedule-editor-save",
		"agy-btn agy-btn-primary", "Save", 679.0f, 612.0f, 64.0f, 32.0f,
		CSG_AUTO_EV_INSTRUCTIONS_SAVE, EV_BIT(CSG_EV_CLICK)
	},
	{
		CSG_AUTO_NODE_SCHED_EDITOR_RESET, CSG_AUTO_NODE_INSTRUCTIONS, "button", "schedule-editor-reset",
		"agy-btn agy-btn-secondary agy-btn-rect", "Cancel", 751.0f, 612.0f, 72.0f, 32.0f,
		CSG_AUTO_EV_INSTRUCTIONS_RESET, EV_BIT(CSG_EV_CLICK)
	},
	/* 72..77: Create flow sub-controls (main.js oLe) */
	{
		CSG_AUTO_NODE_NEW_NAME, CSG_AUTO_NODE_CREATE_MODAL, "input", "new-sidecar-name",
		"agy-input-title", NULL, 735.0f, 72.0f, 400.0f, 36.0f, 0, 0
	},
	{
		CSG_AUTO_NODE_NEW_TITLE_REQ, CSG_AUTO_NODE_CREATE_MODAL, "span", "new-sidecar-title-required",
		"agy-pill-required", "Required", 1145.0f, 78.0f, 72.0f, 24.0f, 0, 0
	},
	{
		CSG_AUTO_NODE_NEW_TRIG_SCHED, CSG_AUTO_NODE_CREATE_MODAL, "button", "new-sidecar-trigger-scheduled",
		"agy-trigger-choice is-selected", "Scheduled", 735.0f, 196.0f, 290.0f, 40.0f,
		CSG_AUTO_EV_TRIGGER_SELECT, EV_BIT(CSG_EV_CLICK)
	},
	{
		CSG_AUTO_NODE_NEW_TRIG_EVENT, CSG_AUTO_NODE_CREATE_MODAL, "button", "new-sidecar-trigger-event",
		"agy-trigger-choice", "Event trigger", 1033.0f, 196.0f, 290.0f, 40.0f,
		CSG_AUTO_EV_TRIGGER_SELECT, EV_BIT(CSG_EV_CLICK)
	},
	{
		CSG_AUTO_NODE_NEW_INSTR_REQ, CSG_AUTO_NODE_CREATE_MODAL, "span", "new-sidecar-instructions-required",
		"agy-pill-required", "Required", 820.0f, 380.0f, 72.0f, 24.0f, 0, 0
	},
	{
		CSG_AUTO_NODE_NEW_PROMPT, CSG_AUTO_NODE_CREATE_MODAL, "textarea", "new-sidecar-prompt",
		"agy-textarea", NULL, 735.0f, 412.0f, 608.0f, 96.0f, 0, 0
	},
	/* 78..81: Wave 136 offline OAuth callout + remote chat setup card */
	{
		CSG_AUTO_NODE_OAUTH_CALLOUT, CSG_AUTO_NODE_VIEW, "div", "remote-automation-oauth-consent-callout",
		"agy-oauth-callout", NULL, 643.0f, 121.0f, 792.0f, 46.0f, 0, 0
	},
	{
		CSG_AUTO_NODE_OAUTH_AUTHORIZE, CSG_AUTO_NODE_OAUTH_CALLOUT, "button", "remote-automation-authorize-credentials",
		"agy-btn agy-btn-secondary agy-btn-sm agy-btn-rect", "Connect", 1346.23f, 130.0f, 75.77f, 28.0f, 0, 0
	},
	{
		CSG_AUTO_NODE_REMOTE_CHAT_CARD, CSG_AUTO_NODE_VIEW, "section", "remote-automation-chat-card",
		"agy-remote-chat-card", NULL, 643.0f, 183.0f, 792.0f, 91.0f, 0, 0
	},
	{
		CSG_AUTO_NODE_REMOTE_CHAT_SETUP, CSG_AUTO_NODE_REMOTE_CHAT_CARD, "button", "remote-automation-chat-setup",
		"agy-btn agy-btn-primary agy-btn-sm", "Set up in chat", 1285.45f, 214.5f, 132.55f, 28.0f, 0, 0
	}
};

/* Exact dark-theme tokens from parity/css/custom_properties.json */
static const csg_uikit_token_t k_auto_tokens[] = {
	{ "--background",           "#070708" },
	{ "--foreground",           "#FFFFFF" },
	{ "--card",                 "#131317" },
	{ "--primary",              "#2F71E3" },
	{ "--primary-foreground",   "#FFFFFF" },
	{ "--secondary",            "rgb(255 255 255 / 0.075)" },
	{ "--secondary-foreground", "#BCBDC6" },
	{ "--muted",                "rgb(255 255 255 / 0.042)" },
	{ "--muted-foreground",     "#87888F" },
	{ "--border",               "rgb(255 255 255 / 0.06)" },
	{ "--sidebar",              "#111114" },
	{ "--sidebar-muted",        "rgb(255 255 255 / 0.048)" },
	{ "--sidebar-secondary",    "rgb(255 255 255 / 0.09)" },
	{ "--error",                "#de5555" },
	{ "--warning",              "#f3c949" },
	{ "--success",              "#7aae66" },
	{ "--placeholder",          "#636470" },
	{ "--font-sans",            "\"Google Sans Flex\", \"Google Sans\", system-ui, -apple-system, BlinkMacSystemFont, \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif" },
	{ "--radius-lg",            "8px" },
	{ "--radius-xl",            "12px" }
};

static const csg_uikit_event_binding_t k_auto_events[] = {
	{ CSG_AUTO_EV_OPEN_VIEW,          "click",  "automations.open_view" },
	{ CSG_AUTO_EV_CREATE_WITH_PROMPT, "click",  "automations.create_with_prompt" },
	{ CSG_AUTO_EV_OPEN_NEW_FLOW,      "click",  "automations.open_new_flow" },
	{ CSG_AUTO_EV_SEARCH_INPUT,       "input",  "automations.search" },
	{ CSG_AUTO_EV_OPEN_DETAIL,        "click",  "automations.open_detail" },
	{ CSG_AUTO_EV_TOGGLE_ENABLED,     "click",  "automations.toggle_enabled" },
	{ CSG_AUTO_EV_RUN_NOW,            "click",  "automations.run_now" },
	{ CSG_AUTO_EV_RESTART,            "click",  "automations.restart" },
	{ CSG_AUTO_EV_SETTINGS_EDIT,      "click",  "automations.settings_edit" },
	{ CSG_AUTO_EV_SETTINGS_SAVE,      "click",  "automations.settings_save" },
	{ CSG_AUTO_EV_SETTINGS_CANCEL,    "click",  "automations.settings_cancel" },
	{ CSG_AUTO_EV_SCHEDULE_CHANGE,    "change", "automations.schedule_change" },
	{ CSG_AUTO_EV_INSTRUCTIONS_EDIT,  "click",  "automations.instructions_edit" },
	{ CSG_AUTO_EV_INSTRUCTIONS_SAVE,  "click",  "automations.instructions_save" },
	{ CSG_AUTO_EV_INSTRUCTIONS_RESET, "click",  "automations.instructions_reset" },
	{ CSG_AUTO_EV_OPEN_RUN,           "click",  "automations.open_run" },
	{ CSG_AUTO_EV_SHOW_ALL_RUNS,      "click",  "automations.show_all_runs" },
	{ CSG_AUTO_EV_KIND_CHANGE,        "click",  "automations.kind_change" },
	{ CSG_AUTO_EV_TRIGGER_SELECT,     "click",  "automations.trigger_select" },
	{ CSG_AUTO_EV_CREATE_SUBMIT,      "click",  "automations.create_submit" },
	{ CSG_AUTO_EV_DELETE_AUTOMATION,  "click",  "automations.delete" },
	{ CSG_AUTO_EV_CLOSE_DETAIL,       "click",  "automations.close_detail" }
};

static const csg_uikit_surface_t k_auto_surface = {
	"automations",
	k_auto_nodes,
	sizeof(k_auto_nodes) / sizeof(k_auto_nodes[0]),
	k_auto_tokens,
	sizeof(k_auto_tokens) / sizeof(k_auto_tokens[0]),
	k_auto_events,
	sizeof(k_auto_events) / sizeof(k_auto_events[0])
};

const csg_uikit_surface_t *csg_uikit_automations_surface(void) {
	return &k_auto_surface;
}

const csg_uikit_node_t *csg_uikit_automations_find_node(uint16_t id) {
	for (size_t i = 0; i < k_auto_surface.node_count; i++) {
		if (k_auto_nodes[i].id == id) {
			return &k_auto_nodes[i];
		}
	}
	return NULL;
}

const char *csg_uikit_automations_find_token(const char *css_var) {
	if (!css_var) {
		return NULL;
	}
	for (size_t i = 0; i < k_auto_surface.token_count; i++) {
		if (strcmp(k_auto_tokens[i].css_var, css_var) == 0) {
			return k_auto_tokens[i].value;
		}
	}
	return NULL;
}

const csg_uikit_event_binding_t *csg_uikit_automations_find_event(uint16_t event_id) {
	for (size_t i = 0; i < k_auto_surface.event_count; i++) {
		if (k_auto_events[i].event_id == event_id) {
			return &k_auto_events[i];
		}
	}
	return NULL;
}

const char *csg_automation_kind_name(csg_automation_kind_t kind) {
	switch (kind) {
	case CSG_AUTO_KIND_LOCAL: return "local";
	case CSG_AUTO_KIND_CLOUD: return "cloud";
	default: return "unknown";
	}
}

const char *csg_automation_trigger_name(csg_automation_trigger_t trigger) {
	switch (trigger) {
	case CSG_AUTO_TRIG_CRON:   return "cron";
	case CSG_AUTO_TRIG_EVENT:  return "event";
	case CSG_AUTO_TRIG_MANUAL: return "manual";
	default: return "unknown";
	}
}

const char *csg_automation_repeat_name(csg_automation_repeat_t repeat) {
	switch (repeat) {
	case CSG_AUTO_REPEAT_HOURLY:   return "hourly";
	case CSG_AUTO_REPEAT_HOURS:    return "hours";
	case CSG_AUTO_REPEAT_DAILY:    return "daily";
	case CSG_AUTO_REPEAT_WEEKDAYS: return "weekdays";
	case CSG_AUTO_REPEAT_DAYS:     return "days";
	case CSG_AUTO_REPEAT_MONTHLY:  return "monthly";
	default: return "unknown";
	}
}

const char *csg_automation_group_name(csg_automation_group_t group) {
	switch (group) {
	case CSG_AUTO_GROUP_SCHEDULED: return "scheduled";
	case CSG_AUTO_GROUP_LIVE:      return "live";
	case CSG_AUTO_GROUP_PAUSED:    return "paused";
	default: return "unknown";
	}
}

const char *csg_automation_sidecar_status_name(csg_automation_sidecar_status_t status) {
	switch (status) {
	case CSG_AUTO_SIDECAR_UNSPECIFIED: return "UNSPECIFIED";
	case CSG_AUTO_SIDECAR_RUNNING:     return "RUNNING";
	case CSG_AUTO_SIDECAR_STOPPED:     return "STOPPED";
	case CSG_AUTO_SIDECAR_ERRORED:     return "ERRORED";
	case CSG_AUTO_SIDECAR_BACKOFF:     return "BACKOFF";
	case CSG_AUTO_SIDECAR_STARTING:    return "STARTING";
	default: return "UNSPECIFIED";
	}
}

const char *csg_automation_run_outcome_name(csg_automation_run_outcome_t outcome) {
	switch (outcome) {
	case CSG_AUTO_RUN_OK:          return "ok";
	case CSG_AUTO_RUN_RUNNING:     return "running";
	case CSG_AUTO_RUN_NEEDS_INPUT: return "needsInput";
	case CSG_AUTO_RUN_FAILED:      return "failed";
	case CSG_AUTO_RUN_UNKNOWN:     return "unknown";
	case CSG_AUTO_RUN_STARTING:    return "starting";
	default: return "unknown";
	}
}

bool csg_automation_format_cron(csg_automation_repeat_t repeat,
                                uint8_t hour,
                                uint8_t minute,
                                uint8_t every_hours,
                                uint8_t day_of_week,
                                uint8_t day_of_month,
                                const char *time_zone,
                                char *out_buf,
                                size_t out_cap) {
	if (!out_buf || out_cap == 0) {
		return false;
	}
	uint8_t h = (hour <= 23u) ? hour : 9u;
	uint8_t m = (minute <= 59u) ? minute : 0u;
	uint8_t eh = (every_hours >= 1u && every_hours <= 23u) ? every_hours : 2u;
	uint8_t dow = (day_of_week <= 6u) ? day_of_week : 1u;
	uint8_t dom = (day_of_month >= 1u && day_of_month <= 28u) ? day_of_month : 1u;

	char cron_part[48];
	int n = 0;
	switch (repeat) {
	case CSG_AUTO_REPEAT_HOURLY:
		n = snprintf(cron_part, sizeof(cron_part), "%u * * * *", (unsigned)m);
		break;
	case CSG_AUTO_REPEAT_HOURS:
		n = snprintf(cron_part, sizeof(cron_part), "%u */%u * * *", (unsigned)m, (unsigned)eh);
		break;
	case CSG_AUTO_REPEAT_DAILY:
		n = snprintf(cron_part, sizeof(cron_part), "%u %u * * *", (unsigned)m, (unsigned)h);
		break;
	case CSG_AUTO_REPEAT_WEEKDAYS:
		n = snprintf(cron_part, sizeof(cron_part), "%u %u * * 1-5", (unsigned)m, (unsigned)h);
		break;
	case CSG_AUTO_REPEAT_DAYS:
		n = snprintf(cron_part, sizeof(cron_part), "%u %u * * %u", (unsigned)m, (unsigned)h, (unsigned)dow);
		break;
	case CSG_AUTO_REPEAT_MONTHLY:
		n = snprintf(cron_part, sizeof(cron_part), "%u %u %u * *", (unsigned)m, (unsigned)h, (unsigned)dom);
		break;
	default:
		return false;
	}
	if (n <= 0 || (size_t)n >= sizeof(cron_part)) {
		return false;
	}

	int written = 0;
	if (time_zone && time_zone[0] != '\0') {
		written = snprintf(out_buf, out_cap, "CRON_TZ=%s %s", time_zone, cron_part);
	} else {
		written = snprintf(out_buf, out_cap, "%s", cron_part);
	}
	return written > 0 && (size_t)written < out_cap;
}

/* Verbatim Material Symbols weight-300 icons (viewBox="0 -960 960 960") */
static const csg_plugins_auto_icon_t k_plugins_auto_icons[CSG_PA_ICON_COUNT] = {
	{
		CSG_PA_ICON_SCHEDULE, "schedule", 16u,
		"M510-492.15V-650q0-12.75-8.63-21.37T479.99-680t-21.37,8.62T450-650v167.08q0,7.06 2.62,13.69T460.85-457l137,137q8.31,8.31 20.88,8.5T640-320t8.69-21.08T640-362.15l-130-130ZM480.07-100q-78.84,0-148.2-29.92T211.18-211.13T129.93-331.76T100-479.93t29.92-148.2t81.21-120.68t120.63-81.25T479.93-860t148.2,29.92t120.68,81.21t81.25,120.63T860-480.07t-29.92,148.2T748.87-211.18T628.24-129.93T480.07-100ZM480-480Zm0,320q133,0 226.5-93.5T800-480T706.5-706.5T480-800T253.5-706.5T160-480t93.5,226.5T480-160Z"
	},
	{
		CSG_PA_ICON_ADD, "add", 14u,
		"M450-450H250q-12.75,0-21.37-8.63T220-480.01t8.62-21.37T250-510H450V-710q0-12.75 8.63-21.37T480.01-740t21.37,8.62T510-710v200H710q12.75,0 21.37,8.63T740-479.99t-8.62,21.37T710-450H510v200q0,12.75-8.63,21.37T479.99-220t-21.37-8.62T450-250V-450Z"
	},
	{
		CSG_PA_ICON_AUTO_AWESOME, "auto_awesome", 14u,
		"M740-616.16L697.69-710l-93.84-42.31l93.84-42.31L740-888.46l42.31,93.84l93.84,42.31L782.31-710L740-616.16Zm0,544.61l-42.31-93.84l-93.84-42.31L697.69-250L740-343.84L782.31-250l93.84,42.31l-93.84,42.31L740-71.54ZM355.38-208.47L270.77-395.39L83.85-480l186.92-84.61l84.61-186.92L440-564.61L626.92-480L440-395.39L355.38-208.47Zm0-145.53l40-86l86-40l-86-40l-40-86l-40,86l-86,40l86,40l40,86Zm0-126Z"
	},
	{
		CSG_PA_ICON_PLAY_ARROW, "play_arrow", 18u,
		"M340-236.16V-723.84L723.07-480L340-236.16ZM400-480Zm0,134L610.77-480L400-614v268Z"
	},
	{
		CSG_PA_ICON_PLAY_ARROW_FILL, "play_arrow_fill", 16u,
		"M340-236.16V-723.84L723.07-480L340-236.16Z"
	},
	{
		CSG_PA_ICON_RESTART_ALT, "restart_alt", 18u,
		"M440-142.77q-112.54-14.62-186.27-99.15T180-440q0-61 24.08-116.88t67.46-98.19l42.77,42.77q-36.85,33.62-55.58,78.04T240-440q0,88 56.19,155.12T440-202.77v60ZM520-142v-60q86.62-17.54 143.31-83.96T720-440q0-100-70-170T480-680H465.85l54,54l-42.15,42.15L351.54-710L477.69-836.15L519.85-794l-54,54H480q125.54,0 212.77,87.23T780-440q0,112.92-73.92,197.08T520-142Z"
	},
	{
		CSG_PA_ICON_MORE_VERT, "more_vert", 22u,
		"M480-189.23q-24.75,0-42.37-17.62T420-249.23t17.62-42.37T480-309.23t42.37,17.62T540-249.23t-17.62,42.37T480-189.23ZM480-420q-24.75,0-42.37-17.62T420-480t17.62-42.37T480-540t42.37,17.62T540-480t-17.62,42.37T480-420Zm0-230.77q-24.75,0-42.37-17.62T420-710.77t17.62-42.37T480-770.77t42.37,17.62T540-710.77t-17.62,42.37T480-650.77Z"
	},
	{
		CSG_PA_ICON_EDIT, "edit", 16u,
		"M200-200h50.46L659.92-609.46l-50.46-50.46L200-250.46V-200Zm-60,60V-275.38L667.62-802.77q9.07-8.24 20.04-12.74T710.65-820t23.31,4.27t19.97,13.58l48.85,49.46q9.31,8.69 13.27,20T820-710.07q0,12.07-4.12,23.03T802.77-667L275.38-140H140ZM760.38-710.15l-50.23-50.23l50.23,50.23Zm-126.13,75.9l-24.79-25.67l50.46,50.46l-25.67-24.79Z"
	},
	{
		CSG_PA_ICON_DELETE, "delete", 16u,
		"M292.31-140q-29.92,0-51.11-21.19T220-212.31V-720H180v-60H360v-35.38H600V-780H780v60H740v507.69Q740-182 719-161t-51.31,21H292.31ZM680-720H280v507.69q0,5.39 3.46,8.85t8.85,3.46H667.69q4.62,0 8.46-3.85t3.85-8.46V-720ZM376.16-280h60V-640h-60v360Zm147.69,0h60V-640h-60v360ZM280-720v507.69q0,5.39 0,8.85t0,3.46t0-3.46t0-8.85V-720Z"
	},
	{
		CSG_PA_ICON_CHECK, "check", 16u,
		"M382-339.38L727.54-684.92q8.92-8.92 20.88-9.12t21.27,9.12T779-663.54t-9.31,21.38l-362.38,363Q396.46-268.31 382-268.31t-25.31-10.85l-167-167q-8.92-8.92-8.81-21.19t9.42-21.58t21.38-9.31t21.38,9.31L382-339.38Z"
	},
	{
		CSG_PA_ICON_WARNING, "warning", 16u,
		"M74.62-140L480-840L885.38-140H74.62ZM178-200H782L480-720L178-200Zm324.92-57.08q9.38-9.38 9.38-22.92t-9.38-22.92T480-312.31t-22.92,9.38T447.69-280t9.38,22.92T480-247.69t22.92-9.38ZM450-352.31h60v-200H450v200ZM480-460Z"
	},
	{
		CSG_PA_ICON_ERROR, "error", 16u,
		"M502.92-300.15q9.38-9.38 9.38-22.92T502.92-346T480-355.38T457.08-346t-9.38,22.92t9.38,22.92T480-290.77t22.92-9.38ZM450-436.92h60v-240H450v240ZM480.07-100q-78.84,0-148.2-29.92T211.18-211.13T129.93-331.76T100-479.93t29.92-148.2t81.21-120.68t120.63-81.25T479.93-860t148.2,29.92t120.68,81.21t81.25,120.63T860-480.07t-29.92,148.2T748.87-211.18T628.24-129.93T480.07-100ZM480-160q134,0 227-93t93-227T707-707T480-800T253-707T160-480t93,227t227,93Zm0-320Z"
	},
	{
		CSG_PA_ICON_CHEVRON_RIGHT, "chevron_right", 16u,
		"M517.85-480L354.92-642.92q-8.31-8.31-8.5-20.88t8.5-21.27T376-693.77t21.08,8.69L576.85-505.31q5.62,5.62 7.92,11.85T587.08-480t-2.31,13.46t-7.92,11.85L397.08-274.92q-8.31,8.31-20.88,8.5t-21.27-8.5T346.23-296t8.69-21.08L517.85-480Z"
	},
	{
		CSG_PA_ICON_CLOSE, "close", 16u,
		"M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z"
	},
	{
		CSG_PA_ICON_ARROW_BACK, "arrow_back", 16u,
		"M294.92-450L522.77-222.15L480-180L180-480L480-780l42.77,42.15L294.92-510H780v60H294.92Z"
	},
	{
		/* Verbatim M85.39 computer-with-stand from parity/assets/svg_icons.json */
		CSG_PA_ICON_COMPUTER, "computer", 14u,
		"M85.39-150.77q-12.77,0-21.38-8.62t-8.62-21.38T64-202.15t21.38-8.62H874.61q12.77,0 21.38,8.62t8.62,21.38T896-159.39t-21.38,8.62H85.39Zm86.92-100q-30.31,0-51.31-21t-21-51.31V-738.46q0-30.31 21-51.31t51.31-21H787.69q30.31,0 51.31,21t21,51.31v415.38q0,30.31-21,51.31t-51.31,21H172.31Zm0-60H787.69q4.62,0 8.46-3.85t3.85-8.46V-738.46q0-4.62-3.85-8.46t-8.46-3.85H172.31q-4.62,0-8.46,3.85T160-738.46v415.38q0,4.62 3.85,8.46t8.46,3.85Zm-12.31,0q0,0 0-3.85t0-8.46V-738.46q0-4.62 0-8.46t0-3.85t0,3.85t0,8.46v415.38q0,4.62 0,8.46t0,3.85Z"
	},
	{
		CSG_PA_ICON_CLOUD, "cloud", 14u,
		"M260-180q-82.92,0-141.46-57.61T60-378.15q0-73.38 47-130.54t119.92-67.61Q246.15-666 317.12-723T480-780q108.54,0 184.27,75.73T740-520v20h12.31q63.23,4.92 105.46,50.85T900-340q0,66.92-46.54,113.46T740-180H260Zm0-60H740q42,0 71-29t29-71t-29-71t-71-29H680v-80q0-83-58.5-141.5T480-720T338.5-661.5T280-520H260q-58,0-99,41t-41,99t41,99t99,41ZM480-480Z"
	},
	{
		CSG_PA_ICON_BOLT, "bolt", 16u,
		"M422-232L629-480H469l29-227L313-440H452L422-232ZM343.08-102.31l40-277.69h-185L527.69-855.77h49.23L537.31-540h220l-365,437.69H343.08ZM471-470Z"
	},
	{
		CSG_PA_ICON_TERMINAL, "terminal", 16u,
		"M172.31-180Q142-180 121-201t-21-51.31V-707.69Q100-738 121-759t51.31-21H787.69Q818-780 839-759t21,51.31v455.38Q860-222 839-201t-51.31,21H172.31Zm0-60H787.69q4.62,0 8.46-3.85t3.85-8.46V-640H160v387.69q0,4.62 3.85,8.46t8.46,3.85ZM300-294.23L258.23-336l103-104l-104-104L300-585.77L445.77-440L300-294.23ZM490-290v-60H710v60H490Z"
	},
	{
		CSG_PA_ICON_ARTICLE, "article", 16u,
		"M290-290H550v-60H290v60Zm0-160H670v-60H290v60Zm0-160H670v-60H290v60ZM212.31-140Q182-140 161-161t-21-51.31V-747.69Q140-778 161-799t51.31-21H747.69Q778-820 799-799t21,51.31v535.38Q820-182 799-161t-51.31,21H212.31Zm0-60H747.69q4.62,0 8.46-3.85t3.85-8.46V-747.69q0-4.62-3.85-8.46T747.69-760H212.31q-4.62,0-8.46,3.85T200-747.69v535.38q0,4.62 3.85,8.46t8.46,3.85ZM200-760q0,0 0,3.46t0,8.85v535.38q0,5.39 0,8.85t0,3.46t0-3.46t0-8.85V-747.69q0-5.39 0-8.85t0-3.46Z"
	},
	{
		CSG_PA_ICON_CHAT, "chat", 14u,
		"M250-410H550v-60H250v60Zm0-120H710v-60H250v60Zm0-120H710v-60H250v60ZM100-118.46V-787.69Q100-818 121-839t51.31-21H787.69Q818-860 839-839t21,51.31v455.38Q860-302 839-281t-51.31,21H241.54L100-118.46ZM216-320H787.69q4.62,0 8.46-3.85t3.85-8.46V-787.69q0-4.62-3.85-8.46T787.69-800H172.31q-4.62,0-8.46,3.85T160-787.69v523.08L216-320Zm-56,0V-787.69q0-4.62 0-8.46t0-3.85t0,3.85t0,8.46v455.38q0,4.62 0,8.46t0,3.85Z"
	},
	{
		CSG_PA_ICON_SEARCH, "search", 16u,
		"M380.77-335.39q-102.46,0-173.54-71.08T136.16-580t71.08-173.54t173.54-71.08t173.54,71.08T625.38-580q0,42.85-14.38,81.85t-38.38,67.85L802.77-200.15q8.31,8.31 8.5,20.88T802.77-158t-21.08,8.69T760.62-158L530.46-388.16q-30,24.77-69,38.77t-80.69,14Zm0-60q77.31,0 130.96-53.65T565.39-580T511.73-710.96T380.77-764.62T249.81-710.96T196.15-580t53.65,130.96t130.96,53.65Z"
	},
	{
		CSG_PA_ICON_FILTER, "filter", 16u,
		"M441.15-260q-12.75,0-21.37-8.63t-8.62-21.38t8.62-21.37T441.15-320h77.31q12.75,0 21.37,8.63t8.62,21.38t-8.62,21.37T518.46-260H441.15Zm-155-190q-12.75,0-21.37-8.63t-8.62-21.38t8.62-21.37T286.15-510H673.46q12.75,0 21.37,8.63t8.62,21.38t-8.62,21.37T673.46-450H286.15ZM170-640q-12.75,0-21.37-8.63T140-670.01t8.62-21.37T170-700H790q12.75,0 21.37,8.63T820-669.99t-8.62,21.37T790-640H170Z"
	},
	{
		CSG_PA_ICON_PLUGINS, "plugins", 16u,
		"M166.15-530q-15.37,0-25.76-10.39T130-566.15V-793.85q0-15.37 10.39-25.76T166.15-830H393.85q15.37,0 25.76,10.39T430-793.85v227.69q0,15.37-10.39,25.76T393.85-530H166.15ZM190-770v180V-770ZM566.15-530q-15.37,0-25.76-10.39T530-566.15V-793.85q0-15.37 10.39-25.76T566.15-830H793.85q15.37,0 25.76,10.39T830-793.85v227.69q0,15.37-10.39,25.76T793.85-530H566.15ZM590-770v180V-770ZM166.15-130q-15.37,0-25.76-10.39T130-166.15V-393.85q0-15.37 10.39-25.76T166.15-430H393.85q15.37,0 25.76,10.39T430-393.85v227.69q0,15.37-10.39,25.76T393.85-130H166.15ZM190-370v180V-370ZM679.99-130q-12.76,0-21.37-8.62T650-160v-90H559q-12.38,0-20.69-8.63T530-280.01t8.62-21.37T560-310h90v-91q0-12.38 8.63-20.69T680.01-430t21.37,8.62T710-400v90h91q12.38,0 20.69,8.63T830-279.99t-8.62,21.37T800-250H710v91q0,12.38-8.63,20.69T679.99-130ZM590-770v180H770V-770H590Zm-400,0v180H370V-770H190Zm0,400v180H370V-370H190Z"
	}
};

const char *csg_plugins_auto_icon_path(csg_plugins_auto_icon_id_t id) {
	if ((unsigned)id >= (unsigned)CSG_PA_ICON_COUNT) {
		return NULL;
	}
	return k_plugins_auto_icons[id].path_d;
}

const char *csg_plugins_auto_icon_name(csg_plugins_auto_icon_id_t id) {
	if ((unsigned)id >= (unsigned)CSG_PA_ICON_COUNT) {
		return NULL;
	}
	return k_plugins_auto_icons[id].name;
}

size_t csg_plugins_auto_icon_count(void) {
	return sizeof(k_plugins_auto_icons) / sizeof(k_plugins_auto_icons[0]);
}

/* Verbatim Plugins & Customizations nodes from parity/dom/live_rip/plugins.html */
static const csg_uikit_node_t k_plugins_nodes[] = {
	{
		CSG_PLUG_NODE_ROOT, 0, "div", "plugins-view",
		"flex-1 flex flex-col overflow-hidden h-full min-h-0 bg-background",
		NULL, 257.0f, 40.0f, 1564.0f, 935.0f, 0, 0
	},
	{
		CSG_PLUG_NODE_NAV_BUTTON, CSG_PLUG_NODE_ROOT, "a", "plugins-button",
		"agy-button agy-button-custom inline-flex items-center font-normal rounded-lg py-1.5 w-full justify-start min-w-0 gap-2 px-2.5 overflow-hidden bg-sidebar-secondary text-foreground",
		"Plugins", 8.0f, 112.0f, 240.0f, 32.0f,
		CSG_PLUG_EV_OPEN_VIEW, EV_BIT(CSG_EV_CLICK)
	},
	{
		CSG_PLUG_NODE_STICKY_HEADER, CSG_PLUG_NODE_ROOT, "div", "plugins-sticky-header",
		"sticky top-0 z-20 bg-background",
		NULL, 257.0f, 40.0f, 1564.0f, 128.0f, 0, 0
	},
	{
		CSG_PLUG_NODE_TITLE, CSG_PLUG_NODE_STICKY_HEADER, "h1", "plugins-title",
		"text-xl font-medium text-foreground select-none sm:px-3 m-0",
		"Plugins", 623.0f, 72.0f, 96.0f, 28.0f, 0, 0
	},
	{
		CSG_PLUG_NODE_TABS, CSG_PLUG_NODE_STICKY_HEADER, "nav", "plugins-tabs",
		"agy-pill inline-flex items-center h-8 rounded-lg border border-border bg-secondary/20 p-0.5 gap-0.5 select-none",
		NULL, 1260.0f, 72.0f, 180.0f, 32.0f, 0, 0
	},
	{
		CSG_PLUG_NODE_TAB_BROWSE, CSG_PLUG_NODE_TABS, "a", "plugins-tab-browse",
		"agy-pill inline-flex items-center justify-center h-full px-2 rounded-md shrink-0 whitespace-nowrap no-underline bg-secondary text-foreground active",
		"Marketplace", 1262.0f, 74.0f, 98.0f, 28.0f,
		CSG_PLUG_EV_TAB_BROWSE, EV_BIT(CSG_EV_CLICK)
	},
	{
		CSG_PLUG_NODE_TAB_INSTALLED, CSG_PLUG_NODE_TABS, "a", "plugins-tab-installed",
		"agy-pill inline-flex items-center justify-center h-full px-2 rounded-md shrink-0 whitespace-nowrap no-underline text-secondary-foreground hover:text-foreground",
		"Installed", 1362.0f, 74.0f, 76.0f, 28.0f,
		CSG_PLUG_EV_TAB_INSTALLED, EV_BIT(CSG_EV_CLICK)
	},
	{
		CSG_PLUG_NODE_SEARCH, CSG_PLUG_NODE_STICKY_HEADER, "input", "customizations-search",
		"w-full h-full !pl-7 pr-3 placeholder:text-placeholder bg-transparent outline-none no-focus-ring text-foreground select-text",
		NULL, 623.0f, 120.0f, 792.0f, 32.0f,
		CSG_PLUG_EV_SEARCH_INPUT, EV_BIT(CSG_EV_INPUT)
	},
	{
		CSG_PLUG_NODE_FILTER_BTN, CSG_PLUG_NODE_STICKY_HEADER, "button", "marketplace-filter-button",
		"agy-button agy-button-custom agy-pill h-8 w-8 shrink-0 flex items-center justify-center rounded-lg bg-muted border border-border text-secondary-foreground hover:text-foreground",
		NULL, 1423.0f, 120.0f, 32.0f, 32.0f,
		CSG_PLUG_EV_FILTER_TOGGLE, EV_BIT(CSG_EV_CLICK)
	},
	{
		CSG_PLUG_NODE_MARKETPLACE, CSG_PLUG_NODE_ROOT, "div", "customizations-marketplace",
		"flex flex-col gap-4",
		NULL, 623.0f, 176.0f, 832.0f, 700.0f, 0, 0
	},
	{
		CSG_PLUG_NODE_FEATURED, CSG_PLUG_NODE_MARKETPLACE, "section", "featured-carousel",
		"agy-spotlight-host",
		NULL, 623.0f, 176.0f, 832.0f, 248.0f, 0, 0
	},
	{
		CSG_PLUG_NODE_FEATURED_STAGE, CSG_PLUG_NODE_FEATURED, "div", "featured-carousel-stage",
		"agy-spotlight-stage",
		NULL, 623.0f, 176.0f, 480.0f, 246.0f, 0, 0
	},
	{
		CSG_PLUG_NODE_FEATURED_EYEBROW, CSG_PLUG_NODE_FEATURED, "span", "featured-carousel-eyebrow",
		"text-sm font-medium text-muted-foreground truncate",
		"Featured", 1135.0f, 212.0f, 280.0f, 20.0f, 0, 0
	},
	{
		CSG_PLUG_NODE_FEATURED_HEADLINE, CSG_PLUG_NODE_FEATURED, "h3", "featured-carousel-headline",
		"text-2xl leading-tight font-semibold tracking-tight text-foreground m-0 truncate",
		"Firebase", 1135.0f, 238.0f, 280.0f, 30.0f, 0, 0
	},
	{
		CSG_PLUG_NODE_FEATURED_DESC, CSG_PLUG_NODE_FEATURED, "p", "featured-carousel-description",
		"mt-2.5 text-sm leading-relaxed text-muted-foreground m-0 line-clamp-3",
		"Prototype, build and run modern apps with Firebase backend, AI, and operational infrastructure.",
		1135.0f, 278.0f, 280.0f, 60.0f, 0, 0
	},
	{
		CSG_PLUG_NODE_FEATURED_ACTIONS, CSG_PLUG_NODE_FEATURED, "div", "featured-carousel-actions",
		"mt-4 flex items-center gap-2",
		NULL, 1135.0f, 354.0f, 280.0f, 28.0f,
		CSG_PLUG_EV_CARD_DETAILS, EV_BIT(CSG_EV_CLICK)
	},
	{
		CSG_PLUG_NODE_CARD, CSG_PLUG_NODE_MARKETPLACE, "div", "customization-card",
		"agy-card relative isolate rounded-xl hover:bg-muted/70 transition-colors",
		NULL, 623.0f, 464.0f, 412.0f, 72.0f,
		CSG_PLUG_EV_CARD_INSTALL, EV_BIT(CSG_EV_CLICK)
	},
	{
		CSG_PLUG_NODE_INSTALLED, CSG_PLUG_NODE_ROOT, "div", "customizations-installed",
		"flex flex-col gap-6",
		NULL, 623.0f, 176.0f, 832.0f, 320.0f, 0, 0
	},
	{
		CSG_PLUG_NODE_INSTALLED_PLUGINS, CSG_PLUG_NODE_INSTALLED, "section", "customizations-installed-plugins",
		"flex flex-col gap-3",
		"Installed Plugins", 623.0f, 176.0f, 832.0f, 280.0f,
		CSG_PLUG_EV_CARD_MORE, EV_BIT(CSG_EV_CLICK)
	},
	{
		CSG_PLUG_NODE_FOOTER, CSG_PLUG_NODE_MARKETPLACE, "footer", "marketplace-footer",
		"mt-4 border-t border-border/60 pt-5 px-3",
		NULL, 623.0f, 800.0f, 832.0f, 64.0f, 0, 0
	},
	{
		CSG_PLUG_NODE_DISCLAIMER, CSG_PLUG_NODE_FOOTER, "p", "third-party-tools-disclaimer",
		"m-0 text-sm text-muted-foreground leading-relaxed",
		"Third-party developer tools are governed by their respective providers and terms. Review requested permissions before connecting external tools to your Darkmatter instance.",
		635.0f, 820.0f, 808.0f, 40.0f, 0, 0
	}
};

static const csg_uikit_event_binding_t k_plugins_events[] = {
	{ CSG_PLUG_EV_OPEN_VIEW,     "click", "plugins.open_view" },
	{ CSG_PLUG_EV_TAB_BROWSE,    "click", "plugins.tab_browse" },
	{ CSG_PLUG_EV_TAB_INSTALLED, "click", "plugins.tab_installed" },
	{ CSG_PLUG_EV_SEARCH_INPUT,  "input", "plugins.search" },
	{ CSG_PLUG_EV_FILTER_TOGGLE, "click", "plugins.filter_toggle" },
	{ CSG_PLUG_EV_CARD_INSTALL,  "click", "plugins.card_install" },
	{ CSG_PLUG_EV_CARD_MORE,     "click", "plugins.card_more" },
	{ CSG_PLUG_EV_CARD_DETAILS,  "click", "plugins.card_details" }
};

static const csg_uikit_surface_t k_plugins_surface = {
	"plugins",
	k_plugins_nodes,
	sizeof(k_plugins_nodes) / sizeof(k_plugins_nodes[0]),
	k_auto_tokens,
	sizeof(k_auto_tokens) / sizeof(k_auto_tokens[0]),
	k_plugins_events,
	sizeof(k_plugins_events) / sizeof(k_plugins_events[0])
};

const csg_uikit_surface_t *csg_uikit_plugins_surface(void) {
	return &k_plugins_surface;
}

static const csg_plugins_auto_card_t k_plugins_auto_cards[] = {
	{
		CSG_PA_CARD_AUTO_EMPTY,
		"sidecar-list-empty",
		"No automations yet",
		"Run a prompt on a schedule, like a morning summary of yesterday's changes. Runs show up here.",
		"New",
		CSG_PA_ICON_SCHEDULE,
		false
	},
	{
		CSG_PA_CARD_AUTO_OAUTH_CALLOUT,
		"remote-automation-oauth-consent-callout",
		"Connect an account",
		"Connect an account so the agent can run automations while you're offline.",
		"Connect",
		CSG_PA_ICON_WARNING,
		false
	},
	{
		CSG_PA_CARD_AUTO_REMOTE_CHAT,
		"remote-automation-chat-card",
		"Set up or change a remote automation in chat",
		"Describe what should run and when - the agent will ask any follow-up questions and configure the schedule for you.",
		"Set up in chat",
		CSG_PA_ICON_AUTO_AWESOME,
		false
	},
	{
		CSG_PA_CARD_PLUGIN,
		"customization-card",
		"Google Docs",
		"Read, draft, and edit docs.",
		"Install Google Docs",
		CSG_PA_ICON_ADD,
		false
	},
	{
		CSG_PA_CARD_PLUGIN,
		"customization-card",
		"Google Drive",
		"Search, upload, download, and share files.",
		"More actions for Google Drive",
		CSG_PA_ICON_MORE_VERT,
		true
	}
};

const csg_plugins_auto_card_t *csg_plugins_auto_cards(void) {
	return k_plugins_auto_cards;
}

size_t csg_plugins_auto_card_count(void) {
	return sizeof(k_plugins_auto_cards) / sizeof(k_plugins_auto_cards[0]);
}

static bool csg_pa_append_escaped(char *out_buf, size_t out_cap, size_t *pos, const char *src) {
	if (!out_buf || !pos || !src) {
		return false;
	}
	for (const unsigned char *p = (const unsigned char *)src; *p != '\0'; p++) {
		const char *rep = NULL;
		size_t rep_len = 0u;
		switch (*p) {
		case '&':  rep = "&amp;";  rep_len = 5u; break;
		case '<':  rep = "&lt;";   rep_len = 4u; break;
		case '>':  rep = "&gt;";   rep_len = 4u; break;
		case '"':  rep = "&quot;"; rep_len = 6u; break;
		case '\'': rep = "&#39;";  rep_len = 5u; break;
		default:   break;
		}
		if (rep) {
			if (*pos + rep_len >= out_cap) {
				return false;
			}
			memcpy(out_buf + *pos, rep, rep_len);
			*pos += rep_len;
		} else {
			if (*pos + 1u >= out_cap) {
				return false;
			}
			out_buf[*pos] = (char)(*p);
			*pos += 1u;
		}
	}
	out_buf[*pos] = '\0';
	return true;
}

static bool csg_pa_append_raw(char *out_buf, size_t out_cap, size_t *pos, const char *src) {
	if (!out_buf || !pos || !src) {
		return false;
	}
	size_t n = strlen(src);
	if (*pos + n >= out_cap) {
		return false;
	}
	memcpy(out_buf + *pos, src, n);
	*pos += n;
	out_buf[*pos] = '\0';
	return true;
}

bool csg_plugins_auto_render_automations_empty_html(char *out_buf, size_t out_cap) {
	if (!out_buf || out_cap == 0u) {
		return false;
	}
	out_buf[0] = '\0';
	const char *sparkle_d = csg_plugins_auto_icon_path(CSG_PA_ICON_AUTO_AWESOME);
	const char *add_d = csg_plugins_auto_icon_path(CSG_PA_ICON_ADD);
	if (!sparkle_d || !add_d) {
		return false;
	}
	int n = snprintf(
		out_buf, out_cap,
		"<div class=\"@container/sidecars flex-1 flex flex-row overflow-hidden h-full min-h-0 min-w-0 bg-background\" data-testid=\"sidecars-view\" data-sidecar-type=\"automation\">"
		"<div class=\"flex-1 min-h-0 min-w-0 overflow-y-auto custom-scrollbar\">"
		"<div class=\"w-full mx-auto flex flex-col gap-4 max-w-[880px] px-4 pt-5 pb-20 @min-[640px]/sidecars:px-8 @min-[640px]/sidecars:pt-8\">"
		"<div class=\"flex flex-wrap items-center justify-between gap-x-4 gap-y-2\">"
		"<div class=\"min-w-0 px-3\"><h1 class=\"text-xl font-medium text-foreground select-none m-0\">Automations</h1></div>"
		"<div class=\"flex flex-wrap items-center gap-2 px-3\">"
		"<button class=\"agy-button agy-button-md inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-secondary text-secondary-foreground hover:text-foreground border-none h-8 text-base rounded-lg gap-1.5 pl-2.5 pr-3\" data-testid=\"sidecar-create-with-prompt\">"
		"<span class=\"shrink-0 flex items-center\"><svg xmlns=\"http://www.w3.org/2000/svg\" width=\"14\" height=\"14\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"%s\"></path></svg></span>Create with Prompt</button>"
		"<button class=\"agy-button agy-button-md inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-secondary text-secondary-foreground hover:text-foreground border-none h-8 text-base rounded-lg gap-1.5 pl-2.5 pr-3\" aria-label=\"Add automation\" data-testid=\"sidecar-new-button\">"
		"<span class=\"shrink-0 flex items-center\"><svg xmlns=\"http://www.w3.org/2000/svg\" width=\"14\" height=\"14\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"%s\"></path></svg></span>New</button>"
		"</div></div>"
		"<div><div class=\"px-2.5 py-16\" data-testid=\"sidecar-list-empty\">"
		"<p class=\"m-0 text-lg text-foreground\">No automations yet</p>"
		"<p class=\"m-0 mt-1 max-w-md text-muted-foreground\">Run a prompt on a schedule, like a morning summary of yesterday's changes. Runs show up here.</p>"
		"</div></div></div></div></div>",
		sparkle_d, add_d);
	return n > 0 && (size_t)n < out_cap;
}

bool csg_plugins_auto_render_plugin_card_html(const char *name,
                                              const char *description,
                                              const char *href,
                                              bool installed,
                                              char *out_buf,
                                              size_t out_cap) {
	if (!out_buf || out_cap == 0u || !name) {
		return false;
	}
	const char *desc = description ? description : "";
	const char *link = href ? href : "#";
	const char *icon_d = csg_plugins_auto_icon_path(installed ? CSG_PA_ICON_MORE_VERT : CSG_PA_ICON_ADD);
	if (!icon_d) {
		return false;
	}
	const char *aria_prefix = installed ? "More actions for " : "Install ";
	size_t pos = 0u;
	out_buf[0] = '\0';
	return csg_pa_append_raw(out_buf, out_cap, &pos,
	                         "<div class=\"agy-card relative isolate rounded-xl hover:bg-muted/70 transition-colors\" data-testid=\"customization-card\" data-card-name=\"") &&
	       csg_pa_append_escaped(out_buf, out_cap, &pos, name) &&
	       csg_pa_append_raw(out_buf, out_cap, &pos,
	                         "\"><div class=\"flex items-center gap-3 p-3 min-h-[72px]\">"
	                         "<div class=\"flex-1 min-w-0 flex flex-col gap-0.5 pr-4\">"
	                         "<div class=\"flex flex-wrap items-center gap-x-1.5 gap-y-0.5 min-w-0\">"
	                         "<div title=\"") &&
	       csg_pa_append_escaped(out_buf, out_cap, &pos, name) &&
	       csg_pa_append_raw(out_buf, out_cap, &pos,
	                         "\" class=\"font-medium text-foreground truncate min-w-0 max-w-full\"><a href=\"") &&
	       csg_pa_append_escaped(out_buf, out_cap, &pos, link) &&
	       csg_pa_append_raw(out_buf, out_cap, &pos,
	                         "\" class=\"rounded-sm after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary text-left\">") &&
	       csg_pa_append_escaped(out_buf, out_cap, &pos, name) &&
	       csg_pa_append_raw(out_buf, out_cap, &pos,
	                         "</a></div></div><div class=\"text-sm text-muted-foreground truncate\">") &&
	       csg_pa_append_escaped(out_buf, out_cap, &pos, desc) &&
	       csg_pa_append_raw(out_buf, out_cap, &pos,
	                         "</div></div><div class=\"relative z-10 flex-shrink-0 flex items-center\">"
	                         "<button class=\"agy-button agy-button-icon inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary h-6 w-6 shrink-0 rounded-md\" aria-label=\"") &&
	       csg_pa_append_raw(out_buf, out_cap, &pos, aria_prefix) &&
	       csg_pa_append_escaped(out_buf, out_cap, &pos, name) &&
	       csg_pa_append_raw(out_buf, out_cap, &pos,
	                         "\" type=\"button\"><svg xmlns=\"http://www.w3.org/2000/svg\" width=\"22\" height=\"22\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"") &&
	       csg_pa_append_raw(out_buf, out_cap, &pos, icon_d) &&
	       csg_pa_append_raw(out_buf, out_cap, &pos, "\"></path></svg></button></div></div></div>");
}
