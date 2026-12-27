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
