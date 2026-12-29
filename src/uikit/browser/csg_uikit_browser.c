#include "uikit/browser/csg_uikit_browser.h"

#include <string.h>

/*
 * Static-const 72-node Browser, Webview & Computer Actuator DOM tree.
 * Aux-panel geometry grounded in parity/dom/geometry.json[884..891]:
 *   root:   (1829, 0, 628.8, 983)
 *   header: (1829, 0, 628.8, 40)
 *   tabs:   (1835, 15.5, 0, 8)
 *   body:   (1829, 40, 620.8, 935)
 * UI anchors grounded in parity/reverse/bundles/main.js (L13131..L30826).
 */
static const csg_uikit_node_t k_browser_nodes[] = {
	/* Aux panel & browser-hole-ancestor shell (geometry.json[884..891]) */
	{ CSG_BROWSER_NODE_PANEL_ROOT,             0, "div", "browser-panel-root", "h-full w-full", "", 0.00f, 100.00f, 1829.00f, 836.00f, 0, 0 },
	{ CSG_BROWSER_NODE_HOLE_ANCESTOR,          1, "div", "browser-hole-ancestor", "h-full w-full flex flex-col browser-hole-ancestor", "", 0.00f, 100.00f, 1829.00f, 836.00f, 0, 0 },
	{ CSG_BROWSER_NODE_HEADER_STRIP,           2, "div", "browser-header-strip", "agy-layout-vars shrink-0 flex items-center gap-0.5 border-b pl-1.5", "", 0.00f, 100.00f, 86.72f, 836.00f, 0, 0 },
	{ CSG_BROWSER_NODE_TAB_STRIP,              3, "div", "agy-browser-tabstrip", "flex items-center overflow-x-auto select-none scrollbar-none min-w-0 gap-px py-1", "", 0.00f, 100.00f, 159.44f, 35.00f, 0, 0 },
	{ CSG_BROWSER_NODE_TAB_FAVICON_AGENT,      4, "span", "browser-tab-favicon-agent", "relative flex items-center justify-center shrink-0 leading-none", "", 18.00f, 108.00f, 16.00f, 16.00f, 0, 0 },
	{ CSG_BROWSER_NODE_TAB_FAVICON_CURSOR,     5, "svg", "browser-tab-favicon-agent-cursor", "agy-fav-cursor-svg shrink-0 block", "", 21.04f, 111.04f, 9.92f, 9.92f, 0, 0 },
	{ CSG_BROWSER_NODE_TAB_FAVICON_RING,       5, "svg", "browser-tab-favicon-agent-ring", "absolute inset-0 pointer-events-none", "", 18.00f, 108.00f, 16.00f, 16.00f, 0, 0 },

	/* Browser URL bar & omnibox pill (main.js L13246..L13254) */
	{ CSG_BROWSER_NODE_URL_BAR,                2, "form", "browser-url-bar", "flex items-center gap-1 w-full min-w-0 @container/browser-bar", "", 86.72f, 100.00f, 1097.53f, 836.00f, CSG_BROWSER_EV_NAVIGATE, CSG_BROWSER_EVMASK_SUBMIT },
	{ CSG_BROWSER_NODE_OMNIBOX_PILL,           8, "div", "browser-omnibox-pill", "relative flex-1 min-w-0 h-7 pl-1 pr-1.5 @container/omnibox rounded-full bg-secondary/50 border", "", 194.72f, 504.00f, 773.97f, 28.00f, 0, 0 },
	{ CSG_BROWSER_NODE_URL_INPUT,              9, "input", "browser-url-input", "w-full min-w-0 bg-transparent border-0 no-focus-ring focus:outline-none px-1 text-foreground", "", 203.72f, 505.00f, 757.97f, 26.00f, CSG_BROWSER_EV_URL_INPUT, CSG_BROWSER_EVMASK_INPUT | CSG_BROWSER_EVMASK_KEYDOWN },
	{ CSG_BROWSER_NODE_URL_DISPLAY,            9, "span", "browser-url-display", "pointer-events-none select-none absolute inset-y-0 left-1 right-1 flex items-center truncate", "", 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ CSG_BROWSER_NODE_URL_DANGEROUS_SCHEME,  11, "span", "browser-url-dangerous-scheme", "text-error line-through shrink-0", "", 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ CSG_BROWSER_NODE_AUTOCOMPLETE_DROPDOWN,  9, "div", "browser-autocomplete-dropdown", "absolute left-0 right-0 top-full mt-1 rounded-lg border bg-card z-40", "", 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ CSG_BROWSER_NODE_AUTOCOMPLETE_OPTION,   13, "div", "browser-autocomplete-option", "group flex items-center gap-1.5 px-2 py-1 rounded text-sm font-normal cursor-pointer", "", 0.00f, 0.00f, 0.00f, 0.00f, CSG_BROWSER_EV_AUTOCOMPLETE_SELECT, CSG_BROWSER_EVMASK_CLICK },
	{ CSG_BROWSER_NODE_HISTORY_DELETE_ITEM,   14, "button", "browser-history-delete-item", "ml-auto text-muted-foreground hover:text-error", "Remove", 0.00f, 0.00f, 0.00f, 0.00f, CSG_BROWSER_EV_HISTORY_DELETE, CSG_BROWSER_EVMASK_CLICK },

	/* Webview URL bar actions (main.js L13585..L13603) */
	{ CSG_BROWSER_NODE_BAR_DOWNLOADS,          8, "button", "webview-url-bar-downloads", "agy-button agy-button-icon-sm h-7 w-7 rounded-lg", "Downloads", 972.69f, 505.50f, 32.00f, 25.00f, CSG_BROWSER_EV_TOGGLE_DOWNLOADS, CSG_BROWSER_EVMASK_CLICK },
	{ CSG_BROWSER_NODE_BAR_DRAFT_CAPSULE,      8, "div", "webview-url-bar-draft-capsule", "flex items-center h-6 rounded bg-primary/15 text-primary shrink-0", "", 1008.69f, 506.00f, 67.56f, 24.00f, 0, 0 },
	{ CSG_BROWSER_NODE_BAR_DRAFT_REOPEN,      17, "button", "webview-url-bar-draft-reopen", "flex items-center gap-1 h-full pl-1.5 pr-1 rounded-l text-xs font-medium cursor-pointer", "Draft", 1008.69f, 507.50f, 44.89f, 21.00f, CSG_BROWSER_EV_DRAFT_REOPEN, CSG_BROWSER_EVMASK_CLICK },
	{ CSG_BROWSER_NODE_BAR_DRAFT_DISCARD,     17, "button", "webview-url-bar-draft-discard", "flex items-center justify-center h-full px-1 rounded-r hover:bg-primary/20 cursor-pointer", "x", 1053.58f, 507.50f, 22.67f, 21.00f, CSG_BROWSER_EV_DRAFT_DISCARD, CSG_BROWSER_EVMASK_CLICK },
	{ CSG_BROWSER_NODE_BAR_INSPECT,            8, "button", "webview-url-bar-inspect-button", "agy-button agy-button-icon-sm h-7 w-7 rounded-lg", "Inspect", 1080.25f, 505.50f, 32.00f, 25.00f, CSG_BROWSER_EV_TOGGLE_INSPECT, CSG_BROWSER_EVMASK_CLICK },
	{ CSG_BROWSER_NODE_BAR_OPEN_EXTERNAL,      8, "button", "webview-url-bar-open-external", "agy-button agy-button-icon-sm h-7 w-7 rounded-lg", "Open external", 1116.25f, 505.50f, 32.00f, 25.00f, CSG_BROWSER_EV_OPEN_EXTERNAL, CSG_BROWSER_EVMASK_CLICK },
	{ CSG_BROWSER_NODE_BAR_SCREENSHOT,         8, "button", "webview-url-bar-screenshot", "agy-button agy-button-icon-sm h-7 w-7 rounded-lg", "Screenshot", 1152.25f, 505.50f, 32.00f, 25.00f, CSG_BROWSER_EV_CAPTURE_SCREENSHOT, CSG_BROWSER_EVMASK_CLICK },

	/* Webview stage body & states (geometry.json[891], main.js L13154..L13919) */
	{ CSG_BROWSER_NODE_BODY_STAGE,             2, "div", "browser-body-stage", "flex-grow basis-0 overflow-hidden relative", "", 1184.25f, 100.00f, 644.75f, 836.00f, 0, 0 },
	{ CSG_BROWSER_NODE_WEBVIEW_FRAME,         23, "iframe", "browser-webview-frame", "w-full h-full border-0 bg-background", "", 1184.25f, 100.00f, 304.00f, 154.00f, 0, 0 },
	{ CSG_BROWSER_NODE_INITIAL_STATE,         23, "div", "browser-initial-state", "flex flex-col items-center justify-center h-full gap-4 px-6 text-center max-w-md mx-auto", "Enter a URL to open in Sandbox Preview", 1184.25f, 258.00f, 644.75f, 836.00f, 0, 0 },
	{ CSG_BROWSER_NODE_LOOPBACK_LOADING,      23, "div", "browser-loopback-loading-state", "flex flex-col items-center justify-center h-full gap-3 px-6 text-center", "Connecting to loopback server...", 1184.25f, 1094.00f, 644.75f, 836.00f, 0, 0 },
	{ CSG_BROWSER_NODE_LOOPBACK_UNAVAILABLE,  23, "div", "browser-loopback-unavailable-state", "flex flex-col items-center justify-center h-full gap-3 px-6 text-center", "Loopback server unavailable", 1184.25f, 1930.00f, 644.75f, 836.00f, 0, 0 },
	{ CSG_BROWSER_NODE_UNEMBEDDABLE_STATE,    23, "div", "browser-unembeddable-state", "flex flex-col items-center justify-center h-full gap-3 px-6 text-center", "This page cannot be embedded", 1184.25f, 2766.00f, 644.75f, 836.00f, 0, 0 },
	{ CSG_BROWSER_NODE_UNEMBEDDABLE_OPEN_WS,  28, "button", "browser-unembeddable-open-workspace", "flex items-center gap-1.5 rounded bg-primary text-primary-foreground px-3 py-1.5", "Open in workspace", 1441.58f, 3189.00f, 130.09f, 21.00f, CSG_BROWSER_EV_UNEMBEDDABLE_OPEN_WS, CSG_BROWSER_EVMASK_CLICK },
	{ CSG_BROWSER_NODE_ERROR_OVERLAY,         23, "div", "browser-error-overlay", "absolute inset-0 flex flex-col items-center justify-center gap-3 bg-background/95", "Page failed to load", 0.00f, 100.00f, 1829.00f, 836.00f, 0, 0 },
	{ CSG_BROWSER_NODE_ERROR_RETRY,           30, "button", "browser-error-retry-button", "rounded bg-primary text-primary-foreground px-3 py-1.5", "Retry", 831.89f, 517.00f, 47.84f, 21.00f, CSG_BROWSER_EV_ERROR_RETRY, CSG_BROWSER_EVMASK_CLICK },
	{ CSG_BROWSER_NODE_ERROR_OPEN_EXTERNAL,   30, "button", "browser-error-open-external-button", "rounded bg-secondary text-secondary-foreground px-3 py-1.5", "Open externally", 887.73f, 517.00f, 109.36f, 21.00f, CSG_BROWSER_EV_OPEN_EXTERNAL, CSG_BROWSER_EVMASK_CLICK },

	/* Certificate interstitial (main.js L13628..L13632) */
	{ CSG_BROWSER_NODE_CERT_INTERSTITIAL,     23, "div", "browser-cert-interstitial", "absolute inset-0 flex flex-col items-center justify-center gap-4 px-6 bg-background", "Your connection is not private", 1184.25f, 3602.00f, 644.75f, 40.00f, 0, 0 },
	{ CSG_BROWSER_NODE_CERT_ERROR_CODE,       33, "code", "browser-cert-error-code", "text-xs font-mono text-error", "ERR_CERT_AUTHORITY_INVALID", 1460.72f, 3605.00f, 203.50f, 15.00f, 0, 0 },
	{ CSG_BROWSER_NODE_CERT_ADVANCED_BTN,     33, "button", "browser-cert-advanced-button", "text-xs text-muted-foreground underline", "Advanced", 1184.25f, 3621.00f, 75.28f, 21.00f, CSG_BROWSER_EV_CERT_TOGGLE_ADVANCED, CSG_BROWSER_EVMASK_CLICK },
	{ CSG_BROWSER_NODE_CERT_ADVANCED_PANEL,   33, "div", "browser-cert-advanced-panel", "rounded-lg border border-border bg-card p-3 text-xs", "Proceeding pins this certificate for the current guest tab only.", 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ CSG_BROWSER_NODE_CERT_BACK_BTN,         33, "button", "browser-cert-back-button", "rounded bg-primary text-primary-foreground px-3 py-1.5", "Back to safety", 1267.53f, 3621.00f, 99.72f, 21.00f, CSG_BROWSER_EV_CERT_BACK, CSG_BROWSER_EVMASK_CLICK },
	{ CSG_BROWSER_NODE_CERT_PROCEED_BTN,      36, "button", "browser-cert-proceed-button", "text-xs text-error underline", "Proceed (unsafe)", 0.00f, 0.00f, 0.00f, 0.00f, CSG_BROWSER_EV_CERT_PROCEED, CSG_BROWSER_EVMASK_CLICK },

	/* Agent cursor overlay (main.js L13456..L13463) */
	{ CSG_BROWSER_NODE_CURSOR_OVERLAY,        23, "div", "webview-agent-cursor-overlay", "absolute inset-0 pointer-events-none z-30", "", 1184.25f, 3642.00f, 644.75f, 47.00f, 0, 0 },
	{ CSG_BROWSER_NODE_CURSOR_POINTER,        39, "div", "webview-agent-cursor-pointer", "absolute top-0 left-0 will-change-transform", "", 1184.25f, 3642.00f, 644.75f, 26.00f, 0, 0 },
	{ CSG_BROWSER_NODE_CURSOR_RIPPLE,         40, "div", "webview-agent-cursor-ripple", "absolute rounded-full border border-primary", "", 1184.25f, 3642.00f, 644.75f, 0.00f, 0, 0 },
	{ CSG_BROWSER_NODE_CURSOR_PILL,           39, "div", "webview-agent-cursor-pill", "absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-2 rounded-full bg-card border", "Agent controlling browser", 1184.25f, 3668.00f, 644.75f, 21.00f, 0, 0 },
	{ CSG_BROWSER_NODE_CURSOR_STOP_BTN,       42, "button", "webview-agent-cursor-stop-button", "rounded-full bg-error text-white px-2.5 py-0.5 text-xs", "Stop", 1395.55f, 3668.00f, 43.42f, 21.00f, CSG_BROWSER_EV_AGENT_STOP, CSG_BROWSER_EVMASK_CLICK },

	/* Downloads drawer (main.js L13586..L13595) */
	{ CSG_BROWSER_NODE_DOWNLOAD_DRAWER,       23, "div", "webview-download-drawer", "absolute right-2 top-2 w-80 rounded-xl border bg-card p-3 z-40", "Downloads", 1184.25f, 3689.00f, 320.00f, 35.00f, 0, 0 },
	{ CSG_BROWSER_NODE_DOWNLOADS_CLEAR_ALL,   44, "button", "webview-downloads-clear-all", "text-xs text-muted-foreground hover:text-foreground", "Clear all", 1381.28f, 3689.00f, 64.89f, 21.00f, CSG_BROWSER_EV_DOWNLOADS_CLEAR_ALL, CSG_BROWSER_EVMASK_CLICK },
	{ CSG_BROWSER_NODE_DOWNLOADS_CLOSE,       44, "button", "webview-downloads-close", "text-xs text-muted-foreground hover:text-foreground", "Close", 1454.17f, 3689.00f, 50.08f, 21.00f, CSG_BROWSER_EV_DOWNLOADS_CLOSE, CSG_BROWSER_EVMASK_CLICK },
	{ CSG_BROWSER_NODE_DOWNLOAD_ITEM,         44, "div", "webview-download-item", "flex items-center justify-between gap-2 rounded-lg px-2 py-1.5", "", 1184.25f, 3710.00f, 320.00f, 14.00f, 0, 0 },

	/* Picked element actions, device chooser, prompt card, site data (main.js L13665..L14602) */
	{ CSG_BROWSER_NODE_PICKED_ELEMENT_ACTIONS, 23, "div", "webview-picked-element-actions", "absolute bottom-14 left-4 flex items-center gap-1.5 rounded-lg border bg-card p-1.5 z-40", "", 1184.25f, 3724.00f, 644.75f, 23.00f, 0, 0 },
	{ CSG_BROWSER_NODE_PICKED_ADD_TO_CHAT,     48, "button", "webview-picked-element-add-to-chat", "rounded bg-primary text-primary-foreground px-2 py-1 text-xs", "Add to chat", 1185.25f, 3725.00f, 83.44f, 21.00f, CSG_BROWSER_EV_PICKED_ADD_TO_CHAT, CSG_BROWSER_EVMASK_CLICK },
	{ CSG_BROWSER_NODE_PICKED_COMMENT,         48, "button", "webview-picked-element-comment", "rounded bg-secondary text-secondary-foreground px-2 py-1 text-xs", "Comment", 1268.69f, 3725.00f, 73.78f, 21.00f, CSG_BROWSER_EV_PICKED_COMMENT, CSG_BROWSER_EVMASK_CLICK },
	{ CSG_BROWSER_NODE_DEVICE_CHOOSER,         23, "div", "webview-device-chooser-bubble", "absolute top-2 left-4 w-80 rounded-xl border bg-card p-3 z-40", "Choose a device", 1184.25f, 3747.00f, 259.06f, 109.00f, 0, 0 },
	{ CSG_BROWSER_NODE_DEVICE_CONNECT,         51, "button", "webview-device-chooser-connect", "rounded bg-primary text-primary-foreground px-2.5 py-1 text-xs", "Connect", 1364.66f, 3822.00f, 65.66f, 21.00f, CSG_BROWSER_EV_DEVICE_CONNECT, CSG_BROWSER_EVMASK_CLICK },
	{ CSG_BROWSER_NODE_DEVICE_CANCEL,          51, "button", "webview-device-chooser-cancel", "rounded bg-secondary text-secondary-foreground px-2.5 py-1 text-xs", "Cancel", 1301.16f, 3822.00f, 57.50f, 21.00f, CSG_BROWSER_EV_DEVICE_CANCEL, CSG_BROWSER_EVMASK_CLICK },
	{ CSG_BROWSER_NODE_PROMPT_CARD,            23, "div", "webview-prompt-card", "absolute top-12 left-1/2 -translate-x-1/2 w-96 rounded-xl border bg-card p-4 z-50", "", 974.25f, 3747.00f, 420.00f, 103.00f, 0, 0 },
	{ CSG_BROWSER_NODE_PROMPT_INPUT,           54, "input", "webview-prompt-input", "w-full rounded border bg-input px-2 py-1 text-sm text-foreground", "", 991.25f, 3783.00f, 386.00f, 29.00f, 0, CSG_BROWSER_EVMASK_INPUT },
	{ CSG_BROWSER_NODE_PROMPT_OK,              54, "button", "webview-prompt-ok", "rounded bg-primary text-primary-foreground px-3 py-1 text-xs", "OK", 1341.98f, 3812.00f, 35.27f, 21.00f, CSG_BROWSER_EV_PROMPT_OK, CSG_BROWSER_EVMASK_CLICK },
	{ CSG_BROWSER_NODE_PROMPT_CANCEL,          54, "button", "webview-prompt-cancel", "rounded bg-secondary text-secondary-foreground px-3 py-1 text-xs", "Cancel", 1278.48f, 3812.00f, 57.50f, 21.00f, CSG_BROWSER_EV_PROMPT_CANCEL, CSG_BROWSER_EVMASK_CLICK },
	{ CSG_BROWSER_NODE_SITE_DATA_DIALOG,       23, "div", "browser-site-data-dialog", "rounded-xl border bg-card p-4", "Site data & cookies", 1184.25f, 3747.00f, 644.75f, 59.00f, 0, 0 },
	{ CSG_BROWSER_NODE_CLEAR_DATA_BTN,         58, "button", "browser-clear-data-button", "rounded bg-secondary text-secondary-foreground px-2.5 py-1 text-xs", "Clear data", 1650.25f, 3785.00f, 77.50f, 21.00f, CSG_BROWSER_EV_CLEAR_DATA_OPEN, CSG_BROWSER_EVMASK_CLICK },
	{ CSG_BROWSER_NODE_CLEAR_DATA_CONFIRM,     58, "button", "browser-clear-data-confirm", "rounded bg-error text-white px-2.5 py-1 text-xs", "Confirm clear", 1733.75f, 3785.00f, 95.25f, 21.00f, CSG_BROWSER_EV_CLEAR_DATA_CONFIRM, CSG_BROWSER_EVMASK_CLICK },

	/* Computer Live Pane & Actuator Policies (main.js L30306..L30826) */
	{ CSG_BROWSER_NODE_COMPUTER_LIVE_PANE,     23, "div", "computer-live-pane", "flex h-full min-h-0 w-full flex-col overflow-hidden bg-background text-foreground", "", 1184.25f, 3806.00f, 322.38f, 836.00f, 0, 0 },
	{ CSG_BROWSER_NODE_COMPUTER_WINDOW_STRIP,  61, "div", "computer-live-window-strip", "relative flex min-h-10 shrink-0 items-center gap-1 border-b border-border bg-background px-2", "", 1184.25f, 3806.00f, 322.38f, 45.00f, 0, 0 },
	{ CSG_BROWSER_NODE_COMPUTER_WINDOW_TAB,    62, "button", "computer-live-window-tab", "inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs bg-secondary", "Desktop Window", 1192.25f, 3810.00f, 97.03f, 36.00f, CSG_BROWSER_EV_COMPUTER_SELECT_WINDOW, CSG_BROWSER_EVMASK_CLICK },
	{ CSG_BROWSER_NODE_COMPUTER_LIVE_STAGE,    61, "div", "computer-live-stage", "no-focus-ring relative min-h-0 flex-1 overflow-hidden bg-computer-live-stage outline-none", "", 1184.25f, 3851.00f, 322.38f, 791.00f, 0, 0 },
	{ CSG_BROWSER_NODE_COMPUTER_VIEWPORT_RING, 64, "div", "computer-live-viewport-ring", "relative rounded-xl border border-border overflow-hidden", "", 1184.25f, 3851.00f, 322.38f, 791.00f, 0, 0 },
	{ CSG_BROWSER_NODE_COMPUTER_STOP_BTN,      61, "button", "computer-live-stop-button", "rounded-lg bg-error text-white px-3 py-1 text-xs font-medium", "Stop computer control", 1293.28f, 3810.00f, 121.63f, 36.00f, CSG_BROWSER_EV_COMPUTER_STOP, CSG_BROWSER_EVMASK_CLICK },
	{ CSG_BROWSER_NODE_COMPUTER_RECONNECT_BTN, 61, "button", "computer-live-reconnect-button", "rounded-lg bg-secondary text-secondary-foreground px-3 py-1 text-xs", "Reconnect", 1418.91f, 3817.50f, 79.72f, 21.00f, CSG_BROWSER_EV_COMPUTER_RECONNECT, CSG_BROWSER_EVMASK_CLICK },
	{ CSG_BROWSER_NODE_COMPUTER_CONFIRM_CARD,  61, "div", "computer-confirmation-card", "flex flex-col gap-2 rounded-xl border border-border bg-card p-3", "Confirm computer action", 1184.25f, 3851.00f, 322.38f, 57.00f, 0, 0 },
	{ CSG_BROWSER_NODE_COMPUTER_PERMS_CARD,    61, "div", "computer-permissions-card", "flex flex-col gap-2 rounded-xl border border-border bg-card p-3", "Accessibility & Screen Recording permissions", 1184.25f, 3908.00f, 322.38f, 97.00f, 0, 0 },
	{ CSG_BROWSER_NODE_COMPUTER_PERMS_CONT,    69, "button", "computer-permissions-continue", "rounded bg-primary text-primary-foreground px-3 py-1 text-xs", "Continue", 1437.27f, 3984.00f, 69.36f, 21.00f, CSG_BROWSER_EV_COMPUTER_PERMS_CONTINUE, CSG_BROWSER_EVMASK_CLICK },
	{ CSG_BROWSER_NODE_COMPUTER_APP_POLICIES,  61, "div", "computer-app-policies", "flex flex-col gap-1.5 rounded-xl border border-border bg-card p-3", "App policies", 1184.25f, 4005.00f, 322.38f, 40.00f, 0, 0 },
	{ CSG_BROWSER_NODE_COMPUTER_REVOKE_ALL,    71, "button", "computer-app-policies-revoke-all", "rounded bg-secondary text-secondary-foreground px-2.5 py-1 text-xs", "Revoke all Always", 1383.20f, 4005.00f, 123.42f, 21.00f, CSG_BROWSER_EV_COMPUTER_REVOKE_ALL, CSG_BROWSER_EVMASK_CLICK },
	/* Builtin browser pool & remote stream controls from browser_actuator.js */
	{ CSG_BROWSER_NODE_BUILTIN_WEBVIEW_POOL,   23, "div", "builtin-browser-webview-pool", "hidden", "", 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ CSG_BROWSER_NODE_BUILTIN_BACK,            8, "button", "builtin-browser-back", "agy-button agy-button-icon-sm", "Back", 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ CSG_BROWSER_NODE_BUILTIN_FORWARD,         8, "button", "builtin-browser-forward", "agy-button agy-button-icon-sm", "Forward", 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ CSG_BROWSER_NODE_BUILTIN_RELOAD,          8, "button", "builtin-browser-reload", "agy-button agy-button-icon-sm", "Reload", 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ CSG_BROWSER_NODE_REMOTE_TAKE_CTRL_BOX,   23, "div", "remote-stream-take-control-container", "hidden", "", 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ CSG_BROWSER_NODE_REMOTE_TAKE_CTRL_BTN,   77, "button", "remote-stream-take-control-button", "rounded bg-primary text-primary-foreground px-2.5 py-1 text-xs", "Take control", 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 }
};

/* CSS custom properties grounded in parity/css/stylesheets/compiled_tailwind.css & custom_properties.json */
static const csg_uikit_token_t k_browser_tokens[] = {
	{ "--background",                 "#070708" },
	{ "--foreground",                 "#FFFFFF" },
	{ "--shell-canvas",               "var(--sidebar)" },
	{ "--sidebar",                    "#111114" },
	{ "--card",                       "#131317" },
	{ "--card-edge",                  "rgb(255 255 255 / 0.1)" },
	{ "--card-gap",                   "0.5rem" },
	{ "--card-gap-left",              "var(--card-gap)" },
	{ "--card-gap-right",             "var(--card-gap)" },
	{ "--card-radius",                "0.75rem" },
	{ "--border",                     "rgb(255 255 255 / 0.06)" },
	{ "--secondary",                  "rgb(255 255 255 / 0.075)" },
	{ "--secondary-foreground",       "#bcbdc6" },
	{ "--muted",                      "rgb(255 255 255 / 0.042)" },
	{ "--muted-foreground",           "#87888f" },
	{ "--primary",                    "#2f71e3" },
	{ "--primary-foreground",         "#ffffff" },
	{ "--error",                      "#de5555" },
	{ "--focusBorder",                "var(--primary)" },
	{ "--color-computer-live-stage",  "light-dark(#ECECEC, #1B1B1C)" },
	{ "--strip-row-height",           "40px" },
	{ "--strip-top-padding",          "0px" },
	{ "--app-font-scale",             "1" }
};

static const csg_uikit_event_binding_t k_browser_events[] = {
	{ CSG_BROWSER_EV_NAVIGATE,                "submit", "wcv:navigate" },
	{ CSG_BROWSER_EV_URL_INPUT,               "input",  "browser:omnibox-input" },
	{ CSG_BROWSER_EV_AUTOCOMPLETE_SELECT,     "click",  "browser:autocomplete-select" },
	{ CSG_BROWSER_EV_HISTORY_DELETE,          "click",  "browser:history-delete" },
	{ CSG_BROWSER_EV_TOGGLE_DOWNLOADS,        "click",  "webview:downloads-toggle" },
	{ CSG_BROWSER_EV_DRAFT_REOPEN,            "click",  "webview:draft-reopen" },
	{ CSG_BROWSER_EV_DRAFT_DISCARD,           "click",  "webview:draft-discard" },
	{ CSG_BROWSER_EV_TOGGLE_INSPECT,          "click",  "webview:inspect-toggle" },
	{ CSG_BROWSER_EV_OPEN_EXTERNAL,           "click",  "shell:open-external" },
	{ CSG_BROWSER_EV_CAPTURE_SCREENSHOT,      "click",  "wcv:capture-page" },
	{ CSG_BROWSER_EV_UNEMBEDDABLE_OPEN_WS,    "click",  "browser:unembeddable-open-workspace" },
	{ CSG_BROWSER_EV_ERROR_RETRY,             "click",  "wcv:control:reload" },
	{ CSG_BROWSER_EV_CERT_TOGGLE_ADVANCED,    "click",  "browser:cert-advanced-toggle" },
	{ CSG_BROWSER_EV_CERT_BACK,               "click",  "wcv:control:goBack" },
	{ CSG_BROWSER_EV_CERT_PROCEED,            "click",  "webview:allow-certificate" },
	{ CSG_BROWSER_EV_AGENT_STOP,              "click",  "wcv:reclaim-remote-control" },
	{ CSG_BROWSER_EV_DOWNLOADS_CLEAR_ALL,     "click",  "webview:downloads-clear-all" },
	{ CSG_BROWSER_EV_DOWNLOADS_CLOSE,         "click",  "webview:downloads-close" },
	{ CSG_BROWSER_EV_PICKED_ADD_TO_CHAT,      "click",  "webview:picked-add-to-chat" },
	{ CSG_BROWSER_EV_PICKED_COMMENT,          "click",  "webview:picked-comment" },
	{ CSG_BROWSER_EV_DEVICE_CONNECT,          "click",  "webview:device-chooser-response" },
	{ CSG_BROWSER_EV_DEVICE_CANCEL,           "click",  "webview:device-chooser-cancel" },
	{ CSG_BROWSER_EV_PROMPT_OK,               "click",  "webview:prompt-ok" },
	{ CSG_BROWSER_EV_PROMPT_CANCEL,           "click",  "webview:prompt-cancel" },
	{ CSG_BROWSER_EV_CLEAR_DATA_OPEN,         "click",  "webview:clear-site-data" },
	{ CSG_BROWSER_EV_CLEAR_DATA_CONFIRM,      "click",  "webview:clear-site-data-confirm" },
	{ CSG_BROWSER_EV_COMPUTER_SELECT_WINDOW,  "click",  "computer-preview:open" },
	{ CSG_BROWSER_EV_COMPUTER_STOP,           "click",  "computer-preview:stop-all" },
	{ CSG_BROWSER_EV_COMPUTER_RECONNECT,      "click",  "computer-preview:renew" },
	{ CSG_BROWSER_EV_COMPUTER_PERMS_CONTINUE, "click",  "computer-permissions:close-guide" },
	{ CSG_BROWSER_EV_COMPUTER_REVOKE_ALL,     "click",  "computer-permissions:revoke-all-always" }
};

static const csg_uikit_surface_t k_browser_surface = {
	"browser",
	k_browser_nodes,
	sizeof(k_browser_nodes) / sizeof(k_browser_nodes[0]),
	k_browser_tokens,
	sizeof(k_browser_tokens) / sizeof(k_browser_tokens[0]),
	k_browser_events,
	sizeof(k_browser_events) / sizeof(k_browser_events[0])
};

/* 61 preload.js globals & IPC channels (browser-actuator-0001..0061) */
static const csg_browser_ipc_entry_t k_preload_channels[] = {
	{ "browser-actuator-0001", "window.agyComputerPreview", "parity/reverse/asar/dist/preload.js", "L2035 (exposeInMainWorld)", CSG_PARITY_REAL },
	{ "browser-actuator-0002", "computer-permissions:close-guide", "parity/reverse/asar/dist/preload.js", "L1679", CSG_PARITY_DESIGN },
	{ "browser-actuator-0003", "computer-permissions:confirm-parked-op", "parity/reverse/asar/dist/preload.js", "L1713", CSG_PARITY_DESIGN },
	{ "browser-actuator-0004", "computer-permissions:get", "parity/reverse/asar/dist/preload.js", "L1671", CSG_PARITY_DESIGN },
	{ "browser-actuator-0005", "computer-permissions:get-app-consent", "parity/reverse/asar/dist/preload.js", "L1745", CSG_PARITY_DESIGN },
	{ "browser-actuator-0006", "computer-permissions:get-app-policies", "parity/reverse/asar/dist/preload.js", "L1721", CSG_PARITY_DESIGN },
	{ "browser-actuator-0007", "computer-permissions:get-parked-confirmation", "parity/reverse/asar/dist/preload.js", "L1698", CSG_PARITY_DESIGN },
	{ "browser-actuator-0008", "computer-permissions:open-settings", "parity/reverse/asar/dist/preload.js", "L1676", CSG_PARITY_DESIGN },
	{ "browser-actuator-0009", "computer-permissions:relaunch", "parity/reverse/asar/dist/preload.js", "L1682", CSG_PARITY_DESIGN },
	{ "browser-actuator-0010", "computer-permissions:revoke-all-always", "parity/reverse/asar/dist/preload.js", "L1783", CSG_PARITY_DESIGN },
	{ "browser-actuator-0011", "computer-permissions:set-app-policy", "parity/reverse/asar/dist/preload.js", "L1732", CSG_PARITY_DESIGN },
	{ "browser-actuator-0012", "computer-permissions:sync-attention", "parity/reverse/asar/dist/preload.js", "L1686", CSG_PARITY_DESIGN },
	{ "browser-actuator-0013", "computer-preview:active", "parity/reverse/asar/dist/preload.js", "L1646", CSG_PARITY_DESIGN },
	{ "browser-actuator-0014", "computer-preview:active-agent-scopes", "parity/reverse/asar/dist/preload.js", "L1666", CSG_PARITY_DESIGN },
	{ "browser-actuator-0015", "computer-preview:active-agents", "parity/reverse/asar/dist/preload.js", "L1656", CSG_PARITY_DESIGN },
	{ "browser-actuator-0016", "computer-preview:answer", "parity/reverse/asar/dist/preload.js", "L1634", CSG_PARITY_DESIGN },
	{ "browser-actuator-0017", "computer-preview:clear-conversation-final-screenshots", "parity/reverse/asar/dist/preload.js", "L1882", CSG_PARITY_DESIGN },
	{ "browser-actuator-0018", "computer-preview:close", "parity/reverse/asar/dist/preload.js", "L1639", CSG_PARITY_DESIGN },
	{ "browser-actuator-0019", "computer-preview:dismiss-final-screenshots", "parity/reverse/asar/dist/preload.js", "L1868", CSG_PARITY_DESIGN },
	{ "browser-actuator-0020", "computer-preview:final-screenshots", "parity/reverse/asar/dist/preload.js", "L1855", CSG_PARITY_DESIGN },
	{ "browser-actuator-0021", "computer-preview:get-active", "parity/reverse/asar/dist/preload.js", "L1641", CSG_PARITY_DESIGN },
	{ "browser-actuator-0022", "computer-preview:get-active-agent-scopes", "parity/reverse/asar/dist/preload.js", "L1661", CSG_PARITY_DESIGN },
	{ "browser-actuator-0023", "computer-preview:get-active-agents", "parity/reverse/asar/dist/preload.js", "L1651", CSG_PARITY_DESIGN },
	{ "browser-actuator-0024", "computer-preview:get-app-icon", "parity/reverse/asar/dist/preload.js", "L1756", CSG_PARITY_DESIGN },
	{ "browser-actuator-0025", "computer-preview:get-final-screenshots", "parity/reverse/asar/dist/preload.js", "L1842", CSG_PARITY_DESIGN },
	{ "browser-actuator-0026", "computer-preview:open", "parity/reverse/asar/dist/preload.js", "L1564", CSG_PARITY_DESIGN },
	{ "browser-actuator-0027", "computer-preview:open-finished-app", "parity/reverse/asar/dist/preload.js", "L1901", CSG_PARITY_DESIGN },
	{ "browser-actuator-0028", "computer-preview:open-port", "parity/reverse/asar/dist/preload.js", "L1564", CSG_PARITY_DESIGN },
	{ "browser-actuator-0029", "computer-preview:port", "parity/reverse/asar/dist/preload.js", "L1514", CSG_PARITY_DESIGN },
	{ "browser-actuator-0030", "computer-preview:renew", "parity/reverse/asar/dist/preload.js", "L1636", CSG_PARITY_DESIGN },
	{ "browser-actuator-0031", "computer-preview:stop-agent", "parity/reverse/asar/dist/preload.js", "L1832", CSG_PARITY_DESIGN },
	{ "browser-actuator-0032", "computer-preview:stop-all", "parity/reverse/asar/dist/preload.js", "L1790", CSG_PARITY_DESIGN },
	{ "browser-actuator-0033", "computer-preview:stopped-all", "parity/reverse/asar/dist/preload.js", "L1799", CSG_PARITY_DESIGN },
	{ "browser-actuator-0034", "script-jail:abort", "parity/reverse/asar/dist/preload.js", "L210", CSG_PARITY_REAL },
	{ "browser-actuator-0035", "script-jail:run", "parity/reverse/asar/dist/preload.js", "L209", CSG_PARITY_REAL },
	{ "browser-actuator-0036", "script-jail:warm", "parity/reverse/asar/dist/preload.js", "L211", CSG_PARITY_REAL },
	{ "browser-actuator-0037", "wcv:acquire", "parity/reverse/asar/dist/preload.js", "L105", CSG_PARITY_REAL },
	{ "browser-actuator-0038", "wcv:capture-page", "parity/reverse/asar/dist/preload.js", "L138", CSG_PARITY_REAL },
	{ "browser-actuator-0039", "wcv:control", "parity/reverse/asar/dist/preload.js", "L131", CSG_PARITY_REAL },
	{ "browser-actuator-0040", "wcv:demote", "parity/reverse/asar/dist/preload.js", "L126", CSG_PARITY_REAL },
	{ "browser-actuator-0041", "wcv:dispose", "parity/reverse/asar/dist/preload.js", "L139", CSG_PARITY_REAL },
	{ "browser-actuator-0042", "wcv:find", "parity/reverse/asar/dist/preload.js", "L127", CSG_PARITY_REAL },
	{ "browser-actuator-0043", "wcv:focus-hub", "parity/reverse/asar/dist/preload.js", "L129", CSG_PARITY_REAL },
	{ "browser-actuator-0044", "wcv:hide", "parity/reverse/asar/dist/preload.js", "L109", CSG_PARITY_REAL },
	{ "browser-actuator-0045", "wcv:insert-text", "parity/reverse/asar/dist/preload.js", "L136", CSG_PARITY_REAL },
	{ "browser-actuator-0046", "wcv:navigate", "parity/reverse/asar/dist/preload.js", "L130", CSG_PARITY_REAL },
	{ "browser-actuator-0047", "wcv:push-cursor-state", "parity/reverse/asar/dist/preload.js", "L144", CSG_PARITY_REAL },
	{ "browser-actuator-0048", "wcv:reclaim-remote-control", "parity/reverse/asar/dist/preload.js", "L148", CSG_PARITY_REAL },
	{ "browser-actuator-0049", "wcv:remote-control-command-ack", "parity/reverse/asar/dist/preload.js", "L146", CSG_PARITY_REAL },
	{ "browser-actuator-0050", "wcv:send-key", "parity/reverse/asar/dist/preload.js", "L135", CSG_PARITY_REAL },
	{ "browser-actuator-0051", "wcv:send-mouse", "parity/reverse/asar/dist/preload.js", "L133", CSG_PARITY_REAL },
	{ "browser-actuator-0052", "wcv:set-agent-controlling", "parity/reverse/asar/dist/preload.js", "L121", CSG_PARITY_REAL },
	{ "browser-actuator-0053", "wcv:set-bounds-sync", "parity/reverse/asar/dist/preload.js", "L112", CSG_PARITY_REAL },
	{ "browser-actuator-0054", "wcv:set-drag-over", "parity/reverse/asar/dist/preload.js", "L125", CSG_PARITY_REAL },
	{ "browser-actuator-0055", "wcv:set-overlay-active", "parity/reverse/asar/dist/preload.js", "L122", CSG_PARITY_REAL },
	{ "browser-actuator-0056", "wcv:set-pinned", "parity/reverse/asar/dist/preload.js", "L120", CSG_PARITY_REAL },
	{ "browser-actuator-0057", "wcv:set-portal-overlay-open", "parity/reverse/asar/dist/preload.js", "L123", CSG_PARITY_REAL },
	{ "browser-actuator-0058", "wcv:set-theme-color", "parity/reverse/asar/dist/preload.js", "L119", CSG_PARITY_REAL },
	{ "browser-actuator-0059", "wcv:set-viewport-size", "parity/reverse/asar/dist/preload.js", "L137", CSG_PARITY_REAL },
	{ "browser-actuator-0060", "wcv:show", "parity/reverse/asar/dist/preload.js", "L107", CSG_PARITY_REAL },
	{ "browser-actuator-0061", "wcv:stop-find", "parity/reverse/asar/dist/preload.js", "L128", CSG_PARITY_REAL },
};

/* 26 wcvIpcHandlers.js channels (browser-actuator-0062..0087) */
static const csg_browser_ipc_entry_t k_wcv_channels[] = {
	{ "browser-actuator-0062", "wcv:acquire", "parity/reverse/asar/dist/wcvIpcHandlers.js", "L426", CSG_PARITY_REAL },
	{ "browser-actuator-0063", "wcv:capture-page", "parity/reverse/asar/dist/wcvIpcHandlers.js", "L696", CSG_PARITY_REAL },
	{ "browser-actuator-0064", "wcv:control", "parity/reverse/asar/dist/wcvIpcHandlers.js", "L435", CSG_PARITY_REAL },
	{ "browser-actuator-0065", "wcv:demote", "parity/reverse/asar/dist/wcvIpcHandlers.js", "L556", CSG_PARITY_REAL },
	{ "browser-actuator-0066", "wcv:dispose", "parity/reverse/asar/dist/wcvIpcHandlers.js", "L699", CSG_PARITY_REAL },
	{ "browser-actuator-0067", "wcv:find", "parity/reverse/asar/dist/wcvIpcHandlers.js", "L560", CSG_PARITY_REAL },
	{ "browser-actuator-0068", "wcv:focus-hub", "parity/reverse/asar/dist/wcvIpcHandlers.js", "L577", CSG_PARITY_REAL },
	{ "browser-actuator-0069", "wcv:hide", "parity/reverse/asar/dist/wcvIpcHandlers.js", "L468", CSG_PARITY_REAL },
	{ "browser-actuator-0070", "wcv:insert-text", "parity/reverse/asar/dist/wcvIpcHandlers.js", "L677", CSG_PARITY_REAL },
	{ "browser-actuator-0071", "wcv:navigate", "parity/reverse/asar/dist/wcvIpcHandlers.js", "L589", CSG_PARITY_REAL },
	{ "browser-actuator-0072", "wcv:push-cursor-state", "parity/reverse/asar/dist/wcvIpcHandlers.js", "L16", CSG_PARITY_REAL },
	{ "browser-actuator-0073", "wcv:reclaim-remote-control", "parity/reverse/asar/dist/wcvIpcHandlers.js", "L19", CSG_PARITY_REAL },
	{ "browser-actuator-0074", "wcv:remote-control-command", "parity/reverse/asar/dist/wcvIpcHandlers.js", "L17", CSG_PARITY_REAL },
	{ "browser-actuator-0075", "wcv:remote-control-command-ack", "parity/reverse/asar/dist/wcvIpcHandlers.js", "L18", CSG_PARITY_REAL },
	{ "browser-actuator-0076", "wcv:send-key", "parity/reverse/asar/dist/wcvIpcHandlers.js", "L671", CSG_PARITY_REAL },
	{ "browser-actuator-0077", "wcv:send-mouse", "parity/reverse/asar/dist/wcvIpcHandlers.js", "L665", CSG_PARITY_REAL },
	{ "browser-actuator-0078", "wcv:set-agent-controlling", "parity/reverse/asar/dist/wcvIpcHandlers.js", "L420", CSG_PARITY_REAL },
	{ "browser-actuator-0079", "wcv:set-bounds-sync", "parity/reverse/asar/dist/wcvIpcHandlers.js", "L474", CSG_PARITY_REAL },
	{ "browser-actuator-0080", "wcv:set-drag-over", "parity/reverse/asar/dist/wcvIpcHandlers.js", "L552", CSG_PARITY_REAL },
	{ "browser-actuator-0081", "wcv:set-overlay-active", "parity/reverse/asar/dist/wcvIpcHandlers.js", "L540", CSG_PARITY_REAL },
	{ "browser-actuator-0082", "wcv:set-pinned", "parity/reverse/asar/dist/wcvIpcHandlers.js", "L518", CSG_PARITY_REAL },
	{ "browser-actuator-0083", "wcv:set-portal-overlay-open", "parity/reverse/asar/dist/wcvIpcHandlers.js", "L544", CSG_PARITY_REAL },
	{ "browser-actuator-0084", "wcv:set-theme-color", "parity/reverse/asar/dist/wcvIpcHandlers.js", "L507", CSG_PARITY_REAL },
	{ "browser-actuator-0085", "wcv:set-viewport-size", "parity/reverse/asar/dist/wcvIpcHandlers.js", "L683", CSG_PARITY_REAL },
	{ "browser-actuator-0086", "wcv:show", "parity/reverse/asar/dist/wcvIpcHandlers.js", "L444", CSG_PARITY_REAL },
	{ "browser-actuator-0087", "wcv:stop-find", "parity/reverse/asar/dist/wcvIpcHandlers.js", "L570", CSG_PARITY_REAL },
};

/* 14 Language Server BrowserViewerService & ComputerViewerService RPCs (browser-actuator-0262..0275) */
static const csg_browser_ipc_entry_t k_rpc_paths[] = {
	{ "browser-actuator-0262", "/exa.browser_viewer_pb.BrowserViewerService/CloseBrowserView", "parity/reverse/language_server/rpc_paths.json", "proto-verified (exa.browser_viewer_pb.BrowserViewerService)", CSG_PARITY_DESIGN },
	{ "browser-actuator-0263", "/exa.browser_viewer_pb.BrowserViewerService/ControlBrowserTab", "parity/reverse/language_server/rpc_paths.json", "proto-verified (exa.browser_viewer_pb.BrowserViewerService)", CSG_PARITY_DESIGN },
	{ "browser-actuator-0264", "/exa.browser_viewer_pb.BrowserViewerService/ListBrowserTabs", "parity/reverse/language_server/rpc_paths.json", "proto-verified (exa.browser_viewer_pb.BrowserViewerService)", CSG_PARITY_DESIGN },
	{ "browser-actuator-0265", "/exa.browser_viewer_pb.BrowserViewerService/OpenBrowserView", "parity/reverse/language_server/rpc_paths.json", "proto-verified (exa.browser_viewer_pb.BrowserViewerService)", CSG_PARITY_DESIGN },
	{ "browser-actuator-0266", "/exa.browser_viewer_pb.BrowserViewerService/PrepareBrowserView", "parity/reverse/language_server/rpc_paths.json", "proto-verified (exa.browser_viewer_pb.BrowserViewerService)", CSG_PARITY_DESIGN },
	{ "browser-actuator-0267", "/exa.browser_viewer_pb.BrowserViewerService/ReadBrowserFrame", "parity/reverse/language_server/rpc_paths.json", "proto-verified (exa.browser_viewer_pb.BrowserViewerService)", CSG_PARITY_DESIGN },
	{ "browser-actuator-0268", "/exa.browser_viewer_pb.BrowserViewerService/ReleaseBrowserControl", "parity/reverse/language_server/rpc_paths.json", "proto-verified (exa.browser_viewer_pb.BrowserViewerService)", CSG_PARITY_DESIGN },
	{ "browser-actuator-0269", "/exa.browser_viewer_pb.BrowserViewerService/RenewBrowserView", "parity/reverse/language_server/rpc_paths.json", "proto-verified (exa.browser_viewer_pb.BrowserViewerService)", CSG_PARITY_DESIGN },
	{ "browser-actuator-0270", "/exa.browser_viewer_pb.BrowserViewerService/TakeBrowserControl", "parity/reverse/language_server/rpc_paths.json", "proto-verified (exa.browser_viewer_pb.BrowserViewerService)", CSG_PARITY_DESIGN },
	{ "browser-actuator-0271", "/exa.computer_viewer_pb.ComputerViewerService/CloseView", "parity/reverse/language_server/rpc_paths.json", "proto-verified (exa.computer_viewer_pb.ComputerViewerService)", CSG_PARITY_DESIGN },
	{ "browser-actuator-0272", "/exa.computer_viewer_pb.ComputerViewerService/ListDesktops", "parity/reverse/language_server/rpc_paths.json", "proto-verified (exa.computer_viewer_pb.ComputerViewerService)", CSG_PARITY_DESIGN },
	{ "browser-actuator-0273", "/exa.computer_viewer_pb.ComputerViewerService/OpenView", "parity/reverse/language_server/rpc_paths.json", "proto-verified (exa.computer_viewer_pb.ComputerViewerService)", CSG_PARITY_DESIGN },
	{ "browser-actuator-0274", "/exa.computer_viewer_pb.ComputerViewerService/RenewView", "parity/reverse/language_server/rpc_paths.json", "proto-verified (exa.computer_viewer_pb.ComputerViewerService)", CSG_PARITY_DESIGN },
	{ "browser-actuator-0275", "/exa.computer_viewer_pb.ComputerViewerService/WatchView", "parity/reverse/language_server/rpc_paths.json", "proto-verified (exa.computer_viewer_pb.ComputerViewerService)", CSG_PARITY_DESIGN },
};

/* 15 computerActuatorHandler.js verbs (browser-actuator-0088..0096, 0102..0107) */
static const csg_computer_actuator_verb_t k_actuator_verbs[] = {
	{ "browser-actuator-0088", "axPress", "L62", true, false, true, CSG_PARITY_DESIGN },
	{ "browser-actuator-0089", "axSetValue", "L63", true, false, true, CSG_PARITY_DESIGN },
	{ "browser-actuator-0090", "axSelect", "L64", true, false, true, CSG_PARITY_DESIGN },
	{ "browser-actuator-0091", "axKey", "L65", true, false, true, CSG_PARITY_DESIGN },
	{ "browser-actuator-0092", "axType", "L66", true, false, false, CSG_PARITY_DESIGN },
	{ "browser-actuator-0093", "axMenu", "L67", true, false, false, CSG_PARITY_DESIGN },
	{ "browser-actuator-0094", "key", "L68", true, false, false, CSG_PARITY_REAL },
	{ "browser-actuator-0095", "text", "L69", true, false, false, CSG_PARITY_REAL },
	{ "browser-actuator-0096", "mouse", "L71", true, false, false, CSG_PARITY_REAL },
	{ "browser-actuator-0102", "focusApp", "L6506", false, false, false, CSG_PARITY_DESIGN },
	{ "browser-actuator-0103", "bindApp", "L39", false, true, false, CSG_PARITY_DESIGN },
	{ "browser-actuator-0104", "openFile", "L6642", false, false, false, CSG_PARITY_DESIGN },
	{ "browser-actuator-0105", "axSnapshot", "L40", false, true, false, CSG_PARITY_DESIGN },
	{ "browser-actuator-0106", "axScroll", "L81", false, false, true, CSG_PARITY_REAL },
	{ "browser-actuator-0107", "windowScreenshot", "L41", false, true, false, CSG_PARITY_REAL },
};

/* 5 computerActuatorHandler.js resolved-app outcomes (browser-actuator-0097..0101) */
static const char *k_actuator_outcomes[] = {
	"found",
	"denied",
	"blocked_by_user",
	"hosted_by_denied",
	"not_found"
};

/* 154 main.js data-testid UI anchors (browser-actuator-0108..0261) */
static const csg_browser_testid_anchor_t k_testid_anchors[] = {
	{ "browser-actuator-0108", "browser-autocomplete-dropdown", "L13252" },
	{ "browser-actuator-0109", "browser-autocomplete-option", "L13253" },
	{ "browser-actuator-0110", "browser-cert-advanced-button", "L13630" },
	{ "browser-actuator-0111", "browser-cert-advanced-panel", "L13631" },
	{ "browser-actuator-0112", "browser-cert-back-button", "L13631" },
	{ "browser-actuator-0113", "browser-cert-error-code", "L13630" },
	{ "browser-actuator-0114", "browser-cert-interstitial", "L13628" },
	{ "browser-actuator-0115", "browser-cert-proceed-button", "L13632" },
	{ "browser-actuator-0116", "browser-clear-data-agent-warning", "L14574" },
	{ "browser-actuator-0117", "browser-clear-data-button", "L14572" },
	{ "browser-actuator-0118", "browser-clear-data-cancel", "L14575" },
	{ "browser-actuator-0119", "browser-clear-data-confirm", "L14575" },
	{ "browser-actuator-0120", "browser-clear-data-error", "L14575" },
	{ "browser-actuator-0121", "browser-clear-data-history-option", "L14573" },
	{ "browser-actuator-0122", "browser-clear-data-site-data-option", "L14574" },
	{ "browser-actuator-0123", "browser-error-open-external-button", "L13919" },
	{ "browser-actuator-0124", "browser-error-overlay", "L13916" },
	{ "browser-actuator-0125", "browser-error-retry-button", "L13918" },
	{ "browser-actuator-0126", "browser-history-delete-item", "L13254" },
	{ "browser-actuator-0127", "browser-initial-state", "L13154" },
	{ "browser-actuator-0128", "browser-loopback-loading-state", "L13330" },
	{ "browser-actuator-0129", "browser-loopback-unavailable-state", "L13160" },
	{ "browser-actuator-0130", "browser-omnibox-pill", "L13247" },
	{ "browser-actuator-0131", "browser-site-data-delete", "L14595" },
	{ "browser-actuator-0132", "browser-site-data-delete-error", "L14595" },
	{ "browser-actuator-0133", "browser-site-data-dialog", "L14600" },
	{ "browser-actuator-0134", "browser-site-data-empty", "L14595" },
	{ "browser-actuator-0135", "browser-site-data-error", "L14594" },
	{ "browser-actuator-0136", "browser-site-data-list", "L14596" },
	{ "browser-actuator-0137", "browser-site-data-loading", "L14593" },
	{ "browser-actuator-0138", "browser-site-data-manage-button", "L14571" },
	{ "browser-actuator-0139", "browser-site-data-no-match", "L14596" },
	{ "browser-actuator-0140", "browser-site-data-open-chrome-import", "L14602" },
	{ "browser-actuator-0141", "browser-site-data-site", "L14596" },
	{ "browser-actuator-0142", "browser-subagent-open-live", "L17381" },
	{ "browser-actuator-0143", "browser-subagent-step", "L17352" },
	{ "browser-actuator-0144", "browser-subagent-step-media", "L17367" },
	{ "browser-actuator-0145", "browser-subagent-steps", "L17355" },
	{ "browser-actuator-0146", "browser-subagent-steps-earlier", "L17355" },
	{ "browser-actuator-0147", "browser-subagent-thinking", "L21859" },
	{ "browser-actuator-0148", "browser-tab-favicon-agent", "L13131" },
	{ "browser-actuator-0149", "browser-tab-favicon-agent-cursor", "L13132" },
	{ "browser-actuator-0150", "browser-tab-favicon-agent-ring", "L13133" },
	{ "browser-actuator-0151", "browser-unembeddable-open-workspace", "L13163" },
	{ "browser-actuator-0152", "browser-unembeddable-state", "L13162" },
	{ "browser-actuator-0153", "browser-url-bar", "L13246" },
	{ "browser-actuator-0154", "browser-url-dangerous-scheme", "L13250" },
	{ "browser-actuator-0155", "browser-url-display", "L13250" },
	{ "browser-actuator-0156", "browser-url-input", "L13250" },
	{ "browser-actuator-0157", "computer-app-policies", "L1685" },
	{ "browser-actuator-0158", "computer-app-policies-message", "L30826" },
	{ "browser-actuator-0159", "computer-app-policies-revoke-all", "L30825" },
	{ "browser-actuator-0160", "computer-app-policies-status", "L30825" },
	{ "browser-actuator-0161", "computer-app-policy", "L30656" },
	{ "browser-actuator-0162", "computer-app-policy-message", "L30665" },
	{ "browser-actuator-0163", "computer-app-policy-path", "L30660" },
	{ "browser-actuator-0164", "computer-app-policy-retry", "L30668" },
	{ "browser-actuator-0165", "computer-app-policy-signer", "L30661" },
	{ "browser-actuator-0166", "computer-browser-use-dismiss", "L30694" },
	{ "browser-actuator-0167", "computer-browser-use-primary", "L30694" },
	{ "browser-actuator-0168", "computer-browser-use-prompt", "L30692" },
	{ "browser-actuator-0169", "computer-confirmation-agent", "L30777" },
	{ "browser-actuator-0170", "computer-confirmation-card", "L30775" },
	{ "browser-actuator-0171", "computer-confirmation-message", "L30777" },
	{ "browser-actuator-0172", "computer-live-app-icon", "L30306" },
	{ "browser-actuator-0173", "computer-live-pane", "L30623" },
	{ "browser-actuator-0174", "computer-live-reconnect-button", "L30620" },
	{ "browser-actuator-0175", "computer-live-stage", "L30315" },
	{ "browser-actuator-0176", "computer-live-state-error", "L30620" },
	{ "browser-actuator-0177", "computer-live-state-idle", "L30548" },
	{ "browser-actuator-0178", "computer-live-state-locked", "L30618" },
	{ "browser-actuator-0179", "computer-live-state-minimized", "L30548" },
	{ "browser-actuator-0180", "computer-live-state-no-preview", "L30619" },
	{ "browser-actuator-0181", "computer-live-state-redacted", "L30547" },
	{ "browser-actuator-0182", "computer-live-state-starting", "L30549" },
	{ "browser-actuator-0183", "computer-live-stop-button", "L30601" },
	{ "browser-actuator-0184", "computer-live-viewport-ring", "L30317" },
	{ "browser-actuator-0185", "computer-live-window-clear-all", "L30630" },
	{ "browser-actuator-0186", "computer-live-window-strip", "L30623" },
	{ "browser-actuator-0187", "computer-live-window-tab", "L30625" },
	{ "browser-actuator-0188", "computer-live-window-tab-dismiss", "L30629" },
	{ "browser-actuator-0189", "computer-permissions-card", "L30795" },
	{ "browser-actuator-0190", "computer-permissions-continue", "L30797" },
	{ "browser-actuator-0191", "computer-permissions-relaunch", "L30787" },
	{ "browser-actuator-0192", "computer-permissions-relaunch-hint", "L30787" },
	{ "browser-actuator-0193", "computer-stop-all-notice", "L30597" },
	{ "browser-actuator-0194", "computer-stop-all-notice-dismiss", "L30598" },
	{ "browser-actuator-0195", "computer-stop-all-notice-manage", "L30598" },
	{ "browser-actuator-0196", "computer-subagent-app-group", "L30127" },
	{ "browser-actuator-0197", "computer-subagent-app-group-dot", "L30128" },
	{ "browser-actuator-0198", "computer-subagent-app-group-toggle", "L30127" },
	{ "browser-actuator-0199", "computer-subagent-label", "L30160" },
	{ "browser-actuator-0200", "computer-subagent-open-live", "L30160" },
	{ "browser-actuator-0201", "computer-subagent-step", "L21856" },
	{ "browser-actuator-0202", "computer-subagent-step-icon", "L21856" },
	{ "browser-actuator-0203", "computer-subagent-step-media", "L30140" },
	{ "browser-actuator-0204", "computer-subagent-steps", "L30139" },
	{ "browser-actuator-0205", "computer-subagent-steps-earlier", "L30139" },
	{ "browser-actuator-0206", "computer-subagent-thinking", "L21860" },
	{ "browser-actuator-0207", "computer-subagent-watch-live", "L30161" },
	{ "browser-actuator-0208", "webview-agent-cursor-arrow", "L13460" },
	{ "browser-actuator-0209", "webview-agent-cursor-disc", "L13459" },
	{ "browser-actuator-0210", "webview-agent-cursor-grid", "L13461" },
	{ "browser-actuator-0211", "webview-agent-cursor-keyboard", "L13462" },
	{ "browser-actuator-0212", "webview-agent-cursor-overlay", "L13456" },
	{ "browser-actuator-0213", "webview-agent-cursor-pill", "L13463" },
	{ "browser-actuator-0214", "webview-agent-cursor-pill-label", "L13463" },
	{ "browser-actuator-0215", "webview-agent-cursor-pointer", "L13458" },
	{ "browser-actuator-0216", "webview-agent-cursor-press", "L13460" },
	{ "browser-actuator-0217", "webview-agent-cursor-ripple", "L13459" },
	{ "browser-actuator-0218", "webview-agent-cursor-ripple2", "L13460" },
	{ "browser-actuator-0219", "webview-agent-cursor-scroll", "L13461" },
	{ "browser-actuator-0220", "webview-agent-cursor-stop-button", "L13457" },
	{ "browser-actuator-0221", "webview-agent-cursor-stop-container", "L12437" },
	{ "browser-actuator-0222", "webview-agent-cursor-stop-icon", "L13457" },
	{ "browser-actuator-0223", "webview-agent-cursor-svg", "L13460" },
	{ "browser-actuator-0224", "webview-device-chooser-bubble", "L13745" },
	{ "browser-actuator-0225", "webview-device-chooser-cancel", "L13749" },
	{ "browser-actuator-0226", "webview-device-chooser-connect", "L13750" },
	{ "browser-actuator-0227", "webview-device-chooser-empty", "L13748" },
	{ "browser-actuator-0228", "webview-device-chooser-heading", "L13747" },
	{ "browser-actuator-0229", "webview-device-chooser-list", "L13747" },
	{ "browser-actuator-0230", "webview-device-chooser-option", "L13748" },
	{ "browser-actuator-0231", "webview-download-agent-badge", "L13592" },
	{ "browser-actuator-0232", "webview-download-cancel", "L13594" },
	{ "browser-actuator-0233", "webview-download-drawer", "L13586" },
	{ "browser-actuator-0234", "webview-download-filename", "L13591" },
	{ "browser-actuator-0235", "webview-download-item", "L13590" },
	{ "browser-actuator-0236", "webview-download-open", "L13591" },
	{ "browser-actuator-0237", "webview-download-remove", "L13595" },
	{ "browser-actuator-0238", "webview-download-show-in-folder", "L13594" },
	{ "browser-actuator-0239", "webview-download-status", "L13592" },
	{ "browser-actuator-0240", "webview-downloads-active-badge", "L13573" },
	{ "browser-actuator-0241", "webview-downloads-clear-all", "L13587" },
	{ "browser-actuator-0242", "webview-downloads-close", "L13588" },
	{ "browser-actuator-0243", "webview-downloads-empty", "L13588" },
	{ "browser-actuator-0244", "webview-downloads-start-halo", "L13585" },
	{ "browser-actuator-0245", "webview-downloads-unread-badge", "L13586" },
	{ "browser-actuator-0246", "webview-picked-element-actions", "L13665" },
	{ "browser-actuator-0247", "webview-picked-element-add-to-chat", "L13666" },
	{ "browser-actuator-0248", "webview-picked-element-comment", "L13666" },
	{ "browser-actuator-0249", "webview-prompt-cancel", "L13757" },
	{ "browser-actuator-0250", "webview-prompt-card", "L13755" },
	{ "browser-actuator-0251", "webview-prompt-input", "L13756" },
	{ "browser-actuator-0252", "webview-prompt-message", "L13756" },
	{ "browser-actuator-0253", "webview-prompt-ok", "L13757" },
	{ "browser-actuator-0254", "webview-prompt-origin", "L13756" },
	{ "browser-actuator-0255", "webview-url-bar-downloads", "L13585" },
	{ "browser-actuator-0256", "webview-url-bar-draft-capsule", "L13600" },
	{ "browser-actuator-0257", "webview-url-bar-draft-discard", "L13601" },
	{ "browser-actuator-0258", "webview-url-bar-draft-reopen", "L13600" },
	{ "browser-actuator-0259", "webview-url-bar-inspect-button", "L13602" },
	{ "browser-actuator-0260", "webview-url-bar-open-external", "L13603" },
	{ "browser-actuator-0261", "webview-url-bar-screenshot", "L13603" },
};

/* 8 Electron/guest security & policy modules (browser-actuator-0276..0283) */
static const csg_browser_security_module_t k_security_modules[] = {
	{ "browser-actuator-0276", "scriptJail.js", "parity/reverse/asar/dist/scriptJail.js", "Sandboxed Worker execution bridge with abort/warm lifecycle", CSG_PARITY_REAL },
	{ "browser-actuator-0277", "scriptJailLockdown.js", "parity/reverse/asar/dist/scriptJailLockdown.js", "CSP default-src 'none'; script-src 'unsafe-eval'; worker-src blob: + intrinsic allowlist", CSG_PARITY_REAL },
	{ "browser-actuator-0278", "guestPermissionPolicy.js", "parity/reverse/asar/dist/guestPermissionPolicy.js", "Denies fullscreen, automatic-fullscreen, pointerLock, keyboardLock under agent control", CSG_PARITY_REAL },
	{ "browser-actuator-0279", "guestNetworkSanitizer.js", "parity/reverse/asar/dist/guestNetworkSanitizer.js", "Electron session webRequest header/body sanitizer (requires native net stack)", CSG_PARITY_DESIGN },
	{ "browser-actuator-0280", "webviewDownloadRouting.js", "parity/reverse/asar/dist/webviewDownloadRouting.js", "Download item routing, agent badge tracking, cancel/clear/open state machine", CSG_PARITY_REAL },
	{ "browser-actuator-0281", "webviewPopupSecurity.js", "parity/reverse/asar/dist/webviewPopupSecurity.js", "Omnibox/popup security labels: secure='', insecure='Not secure', dangerous='! Not secure'", CSG_PARITY_REAL },
	{ "browser-actuator-0282", "webviewSecurityState.js", "parity/reverse/asar/dist/webviewSecurityState.js", "Guest TLS/security state tracker, cert interstitial & allow-certificate flow", CSG_PARITY_REAL },
	{ "browser-actuator-0283", "webviewUploadValidation.js", "parity/reverse/asar/dist/webviewUploadValidation.js", "File upload path/type validation gate before guest submission", CSG_PARITY_REAL },
};

/* Verbatim browser & Chrome icons (matching web/ui/brand/svg/chrome-product-icon.svg) */
static const csg_browser_icon_desc_t k_browser_icons[] = {
	{
		"chrome",
		CSG_BROWSER_CHROME_ICON_PATH,
		CSG_BROWSER_CHROME_ICON_VIEWBOX,
		CSG_BROWSER_CHROME_ICON_PATH_D,
		16u,
		16u
	},
	{
		"back",
		NULL,
		"0 -960 960 960",
		"M294.92-450L522.77-222.15L480-180L180-480L480-780l42.77,42.15L294.92-510H780v60H294.92Z",
		16u,
		16u
	},
	{
		"forward",
		NULL,
		"0 -960 960 960",
		"M665.08-450H180v-60H665.08L437.23-737.85L480-780L780-480L480-180l-42.77-42.15L665.08-450Z",
		16u,
		16u
	},
	{
		"reload",
		NULL,
		"0 -960 960 960",
		"M481.54-180q-125.62,0-212.81-87.17T181.54-479.94t87.19-212.83T481.54-780q70.15,0 132.77,31.19t104.15,88.04V-780h60v244.61H533.85v-60h158q-31.62-57.92-87.69-91.27T481.54-720q-100,0-170,70t-70,170t70,170t170,70q77,0 139-44t87-116h63.23Q743.54-302.08 663.5-241.04T481.54-180Z",
		16u,
		16u
	}
};

/* STOMP relay endpoints & required assets matching web/ui/dusk/dusk_stomp.js */
static const char *const k_stomp_relays[CSG_BROWSER_STOMP_RELAY_COUNT] = {
	"wss://vibeos.fracit.al/wisp/",
	"wss://wisp.baby/",
	"wss://holywisp.fracit.al/"
};

static const char *const k_stomp_assets[CSG_BROWSER_STOMP_ASSET_COUNT] = {
	"controller.mjs",
	"holywisp.mjs",
	"serviceWorker.js",
	"rewriteWorker.js",
	"siteFrame.js"
};

/* Denied permissions when agent is controlling guest view (guestPermissionPolicy.js) */
static const char *const k_agent_denied_permissions[] = {
	"fullscreen",
	"automatic-fullscreen",
	"pointerLock",
	"keyboardLock"
};

/* Compact widget node tree mirroring mountIntegratedBrowserWidget() DOM/CSS/events */
static const csg_uikit_node_t k_browser_widget_nodes[] = {
	{ CSG_BROWSER_NODE_COMPUTER_LIVE_PANE,   0,                                    "div",    "computer-live-pane",                  "flex h-full min-h-0 w-full flex-col overflow-hidden bg-background text-foreground", "", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_BROWSER_NODE_HEADER_STRIP,         CSG_BROWSER_NODE_COMPUTER_LIVE_PANE,  "div",    "browser-widget-toolbar",              "flex items-center gap-1 w-full min-w-0", "", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_BROWSER_NODE_BUILTIN_BACK,         CSG_BROWSER_NODE_HEADER_STRIP,        "button", "builtin-browser-back",                "flex items-center justify-center rounded p-1 text-secondary-foreground shrink-0", "Back", 0.0f, 0.0f, 0.0f, 0.0f, CSG_BROWSER_EV_CERT_BACK, CSG_BROWSER_EVMASK_CLICK },
	{ CSG_BROWSER_NODE_BUILTIN_FORWARD,      CSG_BROWSER_NODE_HEADER_STRIP,        "button", "builtin-browser-forward",             "flex items-center justify-center rounded p-1 text-secondary-foreground shrink-0", "Forward", 0.0f, 0.0f, 0.0f, 0.0f, 0, CSG_BROWSER_EVMASK_CLICK },
	{ CSG_BROWSER_NODE_BUILTIN_RELOAD,       CSG_BROWSER_NODE_HEADER_STRIP,        "button", "builtin-browser-reload",              "flex items-center justify-center rounded p-1 text-secondary-foreground shrink-0", "Reload", 0.0f, 0.0f, 0.0f, 0.0f, CSG_BROWSER_EV_ERROR_RETRY, CSG_BROWSER_EVMASK_CLICK },
	{ CSG_BROWSER_NODE_URL_BAR,              CSG_BROWSER_NODE_HEADER_STRIP,        "form",   "browser-url-bar",                     "flex items-center gap-1 w-full min-w-0", "", 0.0f, 0.0f, 0.0f, 0.0f, CSG_BROWSER_EV_NAVIGATE, CSG_BROWSER_EVMASK_SUBMIT },
	{ CSG_BROWSER_NODE_OMNIBOX_PILL,         CSG_BROWSER_NODE_URL_BAR,             "div",    "browser-omnibox-pill",                "relative flex-1 min-w-0 h-7 pl-1 pr-7 rounded-full bg-secondary/50 border flex items-center gap-1", "", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_BROWSER_NODE_URL_INPUT,            CSG_BROWSER_NODE_OMNIBOX_PILL,        "input",  "browser-url-input",                   "w-full min-w-0 bg-transparent border-0 focus:outline-none px-1 text-foreground", "", 0.0f, 0.0f, 0.0f, 0.0f, CSG_BROWSER_EV_URL_INPUT, CSG_BROWSER_EVMASK_INPUT | CSG_BROWSER_EVMASK_KEYDOWN },
	{ CSG_BROWSER_NODE_BAR_DOWNLOADS,        CSG_BROWSER_NODE_URL_BAR,             "button", "webview-url-bar-downloads",           "flex items-center justify-center rounded p-1 text-secondary-foreground shrink-0 relative", "Downloads", 0.0f, 0.0f, 0.0f, 0.0f, CSG_BROWSER_EV_TOGGLE_DOWNLOADS, CSG_BROWSER_EVMASK_CLICK },
	{ CSG_BROWSER_NODE_BAR_INSPECT,          CSG_BROWSER_NODE_URL_BAR,             "button", "webview-url-bar-inspect-button",      "flex items-center justify-center rounded p-1 text-secondary-foreground shrink-0", "Inspect", 0.0f, 0.0f, 0.0f, 0.0f, CSG_BROWSER_EV_TOGGLE_INSPECT, CSG_BROWSER_EVMASK_CLICK },
	{ CSG_BROWSER_NODE_BAR_SCREENSHOT,       CSG_BROWSER_NODE_URL_BAR,             "button", "webview-url-bar-screenshot",          "flex items-center justify-center rounded p-1 text-secondary-foreground shrink-0", "Screenshot", 0.0f, 0.0f, 0.0f, 0.0f, CSG_BROWSER_EV_CAPTURE_SCREENSHOT, CSG_BROWSER_EVMASK_CLICK },
	{ CSG_BROWSER_NODE_BAR_OPEN_EXTERNAL,    CSG_BROWSER_NODE_URL_BAR,             "button", "webview-url-bar-open-external",       "flex items-center justify-center rounded p-1 text-secondary-foreground shrink-0", "Open externally", 0.0f, 0.0f, 0.0f, 0.0f, CSG_BROWSER_EV_OPEN_EXTERNAL, CSG_BROWSER_EVMASK_CLICK },
	{ CSG_BROWSER_NODE_COMPUTER_LIVE_STAGE,  CSG_BROWSER_NODE_COMPUTER_LIVE_PANE,  "div",    "computer-live-stage",                 "no-focus-ring relative min-h-0 flex-1 overflow-hidden bg-computer-live-stage outline-none", "", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_BROWSER_NODE_BUILTIN_WEBVIEW_POOL, CSG_BROWSER_NODE_COMPUTER_LIVE_STAGE, "div",    "builtin-browser-webview-pool",        "w-full h-full", "", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_BROWSER_NODE_WEBVIEW_FRAME,        CSG_BROWSER_NODE_BUILTIN_WEBVIEW_POOL,"iframe", "browser-webview-frame",               "w-full h-full border-0 bg-background", "", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_BROWSER_NODE_REMOTE_TAKE_CTRL_BOX, CSG_BROWSER_NODE_COMPUTER_LIVE_STAGE, "div",    "remote-stream-take-control-container","agc-stop-wrap", "", 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ CSG_BROWSER_NODE_REMOTE_TAKE_CTRL_BTN, CSG_BROWSER_NODE_REMOTE_TAKE_CTRL_BOX,"button", "remote-stream-take-control-button",   "shadow-lg backdrop-blur-sm", "Take control", 0.0f, 0.0f, 0.0f, 0.0f, CSG_BROWSER_EV_AGENT_STOP, CSG_BROWSER_EVMASK_CLICK }
};

static const csg_uikit_surface_t k_browser_widget_surface = {
	"browser-widget",
	k_browser_widget_nodes,
	sizeof(k_browser_widget_nodes) / sizeof(k_browser_widget_nodes[0]),
	k_browser_tokens,
	sizeof(k_browser_tokens) / sizeof(k_browser_tokens[0]),
	k_browser_events,
	sizeof(k_browser_events) / sizeof(k_browser_events[0])
};

static char csg_browser_ascii_lower(char c) {
	return (c >= 'A' && c <= 'Z') ? (char)(c + ('a' - 'A')) : c;
}

/* Match scheme prefix ignoring ASCII whitespace/control characters (<= 0x20, 0x7f). */
static bool csg_browser_has_scheme_ci(const char *s, const char *scheme_lower) {
	size_t i = 0u;
	size_t j = 0u;
	while (scheme_lower[j] != '\0') {
		unsigned char c;
		while (s[i] != '\0') {
			c = (unsigned char)s[i];
			if (c > 0x20u && c != 0x7fu) break;
			i++;
		}
		if (s[i] == '\0') return false;
		if (csg_browser_ascii_lower(s[i]) != scheme_lower[j]) return false;
		i++;
		j++;
	}
	return true;
}

static bool csg_browser_is_bare_loopback(const char *s) {
	static const char *const k_hosts[] = { "localhost", "127.0.0.1" };
	for (size_t h = 0u; h < 2u; h++) {
		const char *host = k_hosts[h];
		size_t i = 0u;
		while (host[i] != '\0' && csg_browser_ascii_lower(s[i]) == host[i]) {
			i++;
		}
		if (host[i] == '\0') {
			char next = s[i];
			if (next == '\0' || next == ':' || next == '/') {
				return true;
			}
		}
	}
	return false;
}

static bool csg_browser_str_eq_exact(const char *s, const char *target) {
	while (*s != '\0' && *target != '\0') {
		if (*s != *target) return false;
		s++;
		target++;
	}
	return (*s == '\0' && *target == '\0');
}

const csg_uikit_surface_t *csg_uikit_browser_surface(void) {
	return &k_browser_surface;
}

const csg_uikit_surface_t *csg_uikit_browser_widget_surface(void) {
	return &k_browser_widget_surface;
}

const csg_browser_icon_desc_t *csg_uikit_browser_icons(size_t *out_count) {
	if (out_count) *out_count = sizeof(k_browser_icons) / sizeof(k_browser_icons[0]);
	return k_browser_icons;
}

const char *const *csg_uikit_browser_stomp_relays(size_t *out_count) {
	if (out_count) *out_count = sizeof(k_stomp_relays) / sizeof(k_stomp_relays[0]);
	return k_stomp_relays;
}

const char *const *csg_uikit_browser_stomp_assets(size_t *out_count) {
	if (out_count) *out_count = sizeof(k_stomp_assets) / sizeof(k_stomp_assets[0]);
	return k_stomp_assets;
}

csg_browser_nav_check_t csg_uikit_browser_check_nav_url(const char *raw_url, bool allow_about) {
	csg_browser_nav_check_t res;
	res.allowed = false;
	res.dangerous = false;
	res.security = CSG_BROWSER_SEC_NEUTRAL;
	res.scheme = "";

	if (!raw_url) return res;

	/* Trim leading ASCII whitespace */
	while (*raw_url != '\0' && ((unsigned char)*raw_url <= 0x20u || (unsigned char)*raw_url == 0x7fu)) {
		raw_url++;
	}
	if (*raw_url == '\0') return res;

	/* Check explicit about:blank / about:srcdoc (ignoring trailing whitespace) */
	if (allow_about) {
		const char *end = raw_url + strlen(raw_url);
		while (end > raw_url && ((unsigned char)end[-1] <= 0x20u || (unsigned char)end[-1] == 0x7fu)) {
			end--;
		}
		size_t len = (size_t)(end - raw_url);
		if ((len == 11u && strncmp(raw_url, "about:blank", 11u) == 0) ||
		    (len == 12u && strncmp(raw_url, "about:srcdoc", 12u) == 0)) {
			res.allowed = true;
			res.dangerous = false;
			res.security = CSG_BROWSER_SEC_NEUTRAL;
			res.scheme = "about:";
			return res;
		}
	}

	static const char *const k_blocked[] = {
		"javascript:",
		"data:",
		"vbscript:",
		"file:",
		"filesystem:",
		"blob:",
		"about:"
	};
	for (size_t i = 0u; i < sizeof(k_blocked) / sizeof(k_blocked[0]); i++) {
		if (csg_browser_has_scheme_ci(raw_url, k_blocked[i])) {
			res.allowed = false;
			res.dangerous = true;
			res.security = CSG_BROWSER_SEC_DANGEROUS;
			res.scheme = k_blocked[i];
			return res;
		}
	}

	if (csg_browser_has_scheme_ci(raw_url, "https:")) {
		res.allowed = true;
		res.security = CSG_BROWSER_SEC_SECURE;
		res.scheme = "https:";
		return res;
	}
	if (csg_browser_has_scheme_ci(raw_url, "http:")) {
		res.allowed = true;
		res.security = CSG_BROWSER_SEC_INSECURE;
		res.scheme = "http:";
		return res;
	}

	/* Bare loopback host (localhost / 127.0.0.1 with optional :port or /path) defaults to http: */
	if (csg_browser_is_bare_loopback(raw_url)) {
		res.allowed = true;
		res.security = CSG_BROWSER_SEC_INSECURE;
		res.scheme = "http:";
		return res;
	}

	/* Check if an unknown explicit scheme is present before any '/', '?', '#' */
	size_t k = 0u;
	char first = raw_url[0];
	if ((first >= 'a' && first <= 'z') || (first >= 'A' && first <= 'Z')) {
		k = 1u;
		while (raw_url[k] != '\0') {
			char ch = raw_url[k];
			if (ch == ':') {
				res.allowed = false;
				res.dangerous = true;
				res.security = CSG_BROWSER_SEC_DANGEROUS;
				res.scheme = "unknown:";
				return res;
			}
			if ((ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') ||
			    (ch >= '0' && ch <= '9') || ch == '+' || ch == '-' || ch == '.') {
				k++;
				continue;
			}
			break;
		}
	}

	res.allowed = true;
	res.security = CSG_BROWSER_SEC_SECURE;
	res.scheme = "https:";
	return res;
}

const char *csg_uikit_browser_security_label(csg_browser_security_state_t security) {
	switch (security) {
		case CSG_BROWSER_SEC_INSECURE:
			return "Not secure";
		case CSG_BROWSER_SEC_DANGEROUS:
			return "! Not secure";
		case CSG_BROWSER_SEC_SECURE:
		case CSG_BROWSER_SEC_NEUTRAL:
		default:
			return "";
	}
}

const char *csg_uikit_browser_mode_name(csg_browser_transport_mode_t mode) {
	switch (mode) {
		case CSG_BROWSER_MODE_LOCAL:
			return "local";
		case CSG_BROWSER_MODE_REMOTE:
			return "remote";
		case CSG_BROWSER_MODE_STOMP_WEB:
		default:
			return "stomp-web";
	}
}

bool csg_uikit_browser_permission_denied(const char *permission, bool agent_controlling) {
	if (!agent_controlling || !permission) return false;
	for (size_t i = 0u; i < sizeof(k_agent_denied_permissions) / sizeof(k_agent_denied_permissions[0]); i++) {
		if (csg_browser_str_eq_exact(permission, k_agent_denied_permissions[i])) {
			return true;
		}
	}
	return false;
}

const csg_uikit_node_t *csg_uikit_browser_find_node(uint16_t id) {
	for (size_t i = 0; i < k_browser_surface.node_count; i++) {
		if (k_browser_nodes[i].id == id) {
			return &k_browser_nodes[i];
		}
	}
	return NULL;
}

const char *csg_uikit_browser_find_token(const char *css_var) {
	if (!css_var) return NULL;
	for (size_t i = 0; i < k_browser_surface.token_count; i++) {
		if (strcmp(k_browser_tokens[i].css_var, css_var) == 0) {
			return k_browser_tokens[i].value;
		}
	}
	return NULL;
}

const csg_browser_ipc_entry_t *csg_uikit_browser_preload_channels(size_t *out_count) {
	if (out_count) *out_count = sizeof(k_preload_channels) / sizeof(k_preload_channels[0]);
	return k_preload_channels;
}

const csg_browser_ipc_entry_t *csg_uikit_browser_wcv_channels(size_t *out_count) {
	if (out_count) *out_count = sizeof(k_wcv_channels) / sizeof(k_wcv_channels[0]);
	return k_wcv_channels;
}

const csg_browser_ipc_entry_t *csg_uikit_browser_rpc_paths(size_t *out_count) {
	if (out_count) *out_count = sizeof(k_rpc_paths) / sizeof(k_rpc_paths[0]);
	return k_rpc_paths;
}

const csg_computer_actuator_verb_t *csg_uikit_browser_actuator_verbs(size_t *out_count) {
	if (out_count) *out_count = sizeof(k_actuator_verbs) / sizeof(k_actuator_verbs[0]);
	return k_actuator_verbs;
}

const char *csg_uikit_browser_outcome_name(csg_actuator_outcome_t outcome) {
	size_t idx = (size_t)outcome;
	if (idx >= sizeof(k_actuator_outcomes) / sizeof(k_actuator_outcomes[0])) {
		return "unknown";
	}
	return k_actuator_outcomes[idx];
}

const csg_browser_testid_anchor_t *csg_uikit_browser_testid_anchors(size_t *out_count) {
	if (out_count) *out_count = sizeof(k_testid_anchors) / sizeof(k_testid_anchors[0]);
	return k_testid_anchors;
}

const csg_browser_security_module_t *csg_uikit_browser_security_modules(size_t *out_count) {
	if (out_count) *out_count = sizeof(k_security_modules) / sizeof(k_security_modules[0]);
	return k_security_modules;
}
