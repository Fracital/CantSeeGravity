#include "uikit/ipc/csg_uikit_ipc.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>

/*
 * Static-const C11 descriptor for IPC, Notifications, Mic & Local Storage.
 * Zero heap allocations, zero idle timers, static const data only.
 *
 * Rects for toast viewport/items are CSS-derived on the captured 1829x983
 * viewport (fixed bottom-3 right-3 max-w-sm => x=1433, w=384) because the
 * idle Home capture in parity/dom/live_dom.json had no active toast open.
 * Mic and Storage panels are marked DESIGN for the same reason.
 */

static const csg_uikit_node_t k_ipc_nodes[] = {
	{ 1u, 0u, "div", "ipc-surfaces-root", "ipc-harness-shell", "", 434.50f, 0.00f, 960.00f, 947.38f, 0, 0 },
	{ 2u, 1u, "div", "toast-viewport", "toast-viewport fixed bottom-3 right-3 max-w-sm z-[7000]", "", 1481.00f, 971.00f, 336.00f, 0.00f, 0, 0 },
	{ 3u, 2u, "div", "toast-notification", "toast-root agy-toast surface-glass bg-card text-foreground rounded-xl border border-border shadow-lg", "", 1481.00f, 879.00f, 336.00f, 92.00f, 0, 0 },
	{ 4u, 3u, "div", "toast-notification-content", "toast-content toast-content--avatar-overflow p-3 flex flex-col gap-2", "", 1482.00f, 880.00f, 334.00f, 142.75f, 0, 0 },
	{ 5u, 4u, "div", "toast-notification-agent-avatar", "toast-agent-avatar relative mt-0.5 flex size-8 shrink-0 items-center justify-center", "", 1494.00f, 894.00f, 32.00f, 32.00f, 0, 0 },
	{ 6u, 4u, "div", "toast-notification-title", "toast-title font-medium leading-normal select-text", "Agent finished running checks", 1536.00f, 892.00f, 240.00f, 19.50f, 0, 0 },
	{ 7u, 4u, "button", "toast-notification-dismiss", "toast-close text-secondary-foreground hover:text-foreground p-0.5", "Dismiss", 1784.00f, 892.00f, 20.00f, 20.00f, CSG_IPC_EV_TOAST_DISMISS, CSG_IPC_EVMASK_CLICK },
	{ 8u, 4u, "p", "toast-notification-desc", "toast-description text-secondary-foreground leading-snug select-text", "All parity checks completed with 0 errors.", 1536.00f, 916.00f, 268.00f, 35.75f, 0, 0 },
	{ 9u, 4u, "button", "toast-notification-action", "toast-btn toast-btn--secondary", "Open", 1494.00f, 982.75f, 51.36f, 28.00f, CSG_IPC_EV_TOAST_ACTION, CSG_IPC_EVMASK_CLICK },
	{ 10u, 4u, "button", "toast-notification-secondary-action", "toast-btn toast-btn--secondary", "View Diff", 1553.36f, 982.75f, 68.92f, 28.00f, CSG_IPC_EV_TOAST_ACTION2, CSG_IPC_EVMASK_CLICK },
	{ 11u, 2u, "div", "toast-permission", "toast-root agy-toast surface-glass bg-card text-foreground rounded-xl border border-border shadow-lg", "", 1489.40f, 867.00f, 319.20f, 87.40f, 0, 0 },
	{ 12u, 11u, "div", "toast-permission-title", "toast-title font-medium leading-normal select-text", "Allow microphone access?", 1501.75f, 879.35f, 294.50f, 18.53f, 0, 0 },
	{ 13u, 11u, "p", "toast-permission-desc", "toast-description text-secondary-foreground leading-snug select-text", "Voice input requires OS microphone permission.", 1501.75f, 901.67f, 294.50f, 33.96f, 0, 0 },
	{ 14u, 11u, "button", "toast-permission-allow", "toast-btn toast-btn--primary", "Allow", 1501.75f, 947.04f, 48.15f, 26.60f, CSG_IPC_EV_PERM_ALLOW, CSG_IPC_EVMASK_CLICK },
	{ 15u, 11u, "button", "toast-permission-deny", "toast-btn toast-btn--secondary", "Don't Allow", 1557.50f, 947.04f, 76.95f, 26.60f, CSG_IPC_EV_PERM_DENY, CSG_IPC_EVMASK_CLICK },
	{ 16u, 1u, "div", "nux-toast", "nux-toast z-[7000] fixed bottom-3 right-3 max-w-sm bg-card text-foreground rounded-xl border border-border shadow-lg", "", 0.00f, 0.00f, 0.00f, 0.00f, 0, 0 },
	{ 17u, 1u, "section", "mic-permission-panel", "ipc-panel design-surface", "Desktop Microphone Bridge", 458.50f, 24.00f, 912.00f, 367.00f, 0, 0 },
	{ 18u, 17u, "span", "mic-status-badge", "ipc-badge ipc-badge--unknown", "unknown", 1289.28f, 41.00f, 64.22f, 22.50f, 0, 0 },
	{ 19u, 17u, "button", "btn-mic-request", "toast-btn toast-btn--primary", "Request Microphone Access", 475.50f, 346.00f, 174.09f, 28.00f, CSG_IPC_EV_MIC_REQUEST, CSG_IPC_EVMASK_CLICK },
	{ 20u, 17u, "button", "btn-mic-prefs", "toast-btn toast-btn--secondary", "Open System Preferences", 657.59f, 346.00f, 162.73f, 28.00f, CSG_IPC_EV_MIC_OPEN_PREFS, CSG_IPC_EVMASK_CLICK },
	{ 21u, 1u, "section", "native-storage-panel", "ipc-panel design-surface", "Native Storage Bridge", 458.50f, 407.00f, 912.00f, 516.38f, 0, 0 },
	{ 22u, 21u, "span", "storage-quota-badge", "ipc-badge", "app_storage.json", 1190.27f, 424.00f, 163.23f, 22.50f, 0, 0 },
	{ 23u, 21u, "button", "btn-storage-refresh", "toast-btn toast-btn--secondary", "Refresh Items", 475.50f, 878.38f, 96.70f, 28.00f, CSG_IPC_EV_STORAGE_REFRESH, CSG_IPC_EVMASK_CLICK },
	{ 24u, 21u, "button", "btn-notif-prefs", "toast-btn toast-btn--secondary", "Notification Preferences", 726.06f, 878.38f, 149.41f, 28.00f, CSG_IPC_EV_NOTIF_OPEN_PREFS, CSG_IPC_EVMASK_CLICK },
	{ 25u, 21u, "div", "storage-kv-list", "ipc-kv-list", "", 475.50f, 830.38f, 878.00f, 32.00f, 0, 0 },
	{ 26u, 21u, "button", "btn-toast-demo", "toast-btn toast-btn--secondary", "Send Test Notification", 580.20f, 878.38f, 137.86f, 28.00f, CSG_IPC_EV_TOAST_DEMO, CSG_IPC_EVMASK_CLICK },
};

static const csg_uikit_token_t k_ipc_tokens[] = {
	{ "--background", "#070708" },
	{ "--sidebar", "#111114" },
	{ "--foreground", "#FFFFFF" },
	{ "--card", "#131317" },
	{ "--secondary", "rgb(255 255 255 / 0.075)" },
	{ "--secondary-foreground", "#BCBDC6" },
	{ "--muted", "rgb(255 255 255 / 0.042)" },
	{ "--muted-foreground", "#87888F" },
	{ "--border", "rgb(255 255 255 / 0.06)" },
	{ "--primary", "#2F71E3" },
	{ "--primary-foreground", "#FFFFFF" },
	{ "--link", "#6a9fcb" },
	{ "--error", "#de5555" },
	{ "--warning", "#f3c949" },
	{ "--success", "#7aae66" },
	{ "--glass", "#131317" },
	{ "--glass-border", "rgb(255 255 255 / 0.085)" },
	{ "--glass-highlight", "rgb(255 255 255 / 0.085)" },
	{ "--glass-shadow", "0 16px 40px -12px rgb(0 0 0 / 0.6), 0 2px 8px -2px rgb(0 0 0 / 0.4)" },
	{ "--nux-radius-lg", "16px" },
	{ "--ease-expo-out", "cubic-bezier(0.16, 1, 0.3, 1)" },
	{ "--ease-cubic-out", "cubic-bezier(0.23, 1, 0.32, 1)" },
};

static const csg_uikit_event_binding_t k_ipc_events[] = {
	{ CSG_IPC_EV_TOAST_DISMISS, "click", "ipc.toast.dismiss" },
	{ CSG_IPC_EV_TOAST_ACTION, "click", "ipc.toast.action" },
	{ CSG_IPC_EV_TOAST_ACTION2, "click", "ipc.toast.secondary_action" },
	{ CSG_IPC_EV_PERM_ALLOW, "click", "ipc.permission.allow" },
	{ CSG_IPC_EV_PERM_DENY, "click", "ipc.permission.deny" },
	{ CSG_IPC_EV_MIC_REQUEST, "click", "ipc.mic.request_access" },
	{ CSG_IPC_EV_MIC_OPEN_PREFS, "click", "ipc.mic.open_system_preferences" },
	{ CSG_IPC_EV_STORAGE_REFRESH, "click", "ipc.storage.get_items" },
	{ CSG_IPC_EV_NOTIF_OPEN_PREFS, "click", "ipc.notification.open_system_preferences" },
	{ CSG_IPC_EV_TOAST_DEMO, "click", "ipc.toast.demo" },
};

static const csg_uikit_surface_t k_ipc_surface = {
	.name        = "ipc",
	.nodes       = k_ipc_nodes,
	.node_count  = sizeof(k_ipc_nodes) / sizeof(k_ipc_nodes[0]),
	.tokens      = k_ipc_tokens,
	.token_count = sizeof(k_ipc_tokens) / sizeof(k_ipc_tokens[0]),
	.events      = k_ipc_events,
	.event_count = sizeof(k_ipc_events) / sizeof(k_ipc_events[0]),
};

static const csg_ipc_preload_global_t k_preload_globals[] = {
	{ "ipc-storage-0001", "window.nativeNotifications", "L1965 (exposeInMainWorld)", CSG_IPC_PARTIAL },
	{ "ipc-storage-0002", "window.nativeStorage", "L1966 (exposeInMainWorld)", CSG_IPC_PARTIAL },
	{ "ipc-storage-0003", "window.agent", "L77 (exposeInMainWorld)", CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0004", "window.extensions", "L62 (exposeInMainWorld)", CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0005", "window.electronNative", "L152 (exposeInMainWorld)", CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0006", "window.desktopMic", "L350 (exposeInMainWorld)", CSG_IPC_PARTIAL },
	{ "ipc-storage-0007", "window.dialog", "L29 (exposeInMainWorld)", CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0008", "window.logs", "L59 (exposeInMainWorld)", CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0009", "window.deepLink", "L65 (exposeInMainWorld)", CSG_IPC_NOT_IMPLEMENTED },
};

static const csg_ipc_channel_desc_t k_ipc_channels[] = {
	{ "ipc-storage-0010", "actuator:stream-cancel", "window.electronNative", CSG_IPC_DIR_SEND, "streamId", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0011", "actuator:stream-start", "window.electronNative", CSG_IPC_DIR_SEND, "streamId, path, body, headers", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0012", "actuator:unary", "window.electronNative", CSG_IPC_DIR_INVOKE, "path, body, headers", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0013", "agent:update-active-count", "window.agent", CSG_IPC_DIR_INVOKE, "count", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0014", "agy-account:captureAiStudioWeb", "window.agyAccountBridge", CSG_IPC_DIR_INVOKE, "opts", false, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0015", "agy-account:captureChatGptWeb", "window.agyAccountBridge", CSG_IPC_DIR_INVOKE, "opts", false, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0016", "agy-account:disableProfile", "window.agyAccountBridge", CSG_IPC_DIR_INVOKE, "name", true, CSG_IPC_PARTIAL },
	{ "ipc-storage-0017", "agy-account:enableProfile", "window.agyAccountBridge", CSG_IPC_DIR_INVOKE, "name", true, CSG_IPC_PARTIAL },
	{ "ipc-storage-0018", "agy-account:getConfig", "window.agyAccountBridge", CSG_IPC_DIR_INVOKE, "void", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0019", "agy-account:getIdentity", "window.agyAccountBridge", CSG_IPC_DIR_INVOKE, "void", true, CSG_IPC_PARTIAL },
	{ "ipc-storage-0020", "agy-account:launchClaudeDesktop", "window.agyAccountBridge", CSG_IPC_DIR_INVOKE, "void", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0021", "agy-account:listProviderModels", "window.agyAccountBridge", CSG_IPC_DIR_INVOKE, "provider, opts", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0022", "agy-account:listUnifiedModels", "window.agyAccountBridge", CSG_IPC_DIR_INVOKE, "provider, opts", false, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0023", "agy-account:removeProfile", "window.agyAccountBridge", CSG_IPC_DIR_INVOKE, "name", true, CSG_IPC_PARTIAL },
	{ "ipc-storage-0024", "agy-account:saveAiStudioWebProfile", "window.agyAccountBridge", CSG_IPC_DIR_INVOKE, "name, session", false, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0025", "agy-account:saveChatGptWebProfile", "window.agyAccountBridge", CSG_IPC_DIR_INVOKE, "name, session", false, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0026", "agy-account:saveClaudeDesktopProfile", "window.agyAccountBridge", CSG_IPC_DIR_INVOKE, "name, opts", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0027", "agy-account:saveConfig", "window.agyAccountBridge", CSG_IPC_DIR_INVOKE, "partial", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0028", "agy-account:saveLocalProfile", "window.agyAccountBridge", CSG_IPC_DIR_INVOKE, "name", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0029", "agy-account:setAutoSwitch", "window.agyAccountBridge", CSG_IPC_DIR_INVOKE, "enabled", true, CSG_IPC_PARTIAL },
	{ "ipc-storage-0030", "agy-account:setNickname", "window.agyAccountBridge", CSG_IPC_DIR_INVOKE, "name, nickname", true, CSG_IPC_PARTIAL },
	{ "ipc-storage-0031", "agy-account:signInAiStudioWeb", "window.agyAccountBridge", CSG_IPC_DIR_INVOKE, "opts", false, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0032", "agy-account:signInAntigravityGoogle", "window.agyAccountBridge", CSG_IPC_DIR_INVOKE, "opts", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0033", "agy-account:signInChatGptWeb", "window.agyAccountBridge", CSG_IPC_DIR_INVOKE, "opts", false, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0034", "agy-account:state-changed", "window.agyAccountBridge", CSG_IPC_DIR_EVENT, "event_payload: object", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0035", "agy-account:status", "window.agyAccountBridge", CSG_IPC_DIR_INVOKE, "void", true, CSG_IPC_PARTIAL },
	{ "ipc-storage-0036", "agy-account:switch", "window.agyAccountBridge", CSG_IPC_DIR_INVOKE, "name, opts", true, CSG_IPC_PARTIAL },
	{ "ipc-storage-0037", "agy-account:syncRemote", "window.agyAccountBridge", CSG_IPC_DIR_INVOKE, "opts", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0038", "agy-account:usage", "window.agyAccountBridge", CSG_IPC_DIR_INVOKE, "opts", true, CSG_IPC_PARTIAL },
	{ "ipc-storage-0039", "agy-browser:open", "window.agyAccountBridge", CSG_IPC_DIR_INVOKE, "url", false, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0040", "agy-project:bind", "window.agyAccountBridge", CSG_IPC_DIR_INVOKE, "opts", false, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0041", "agy-project:roots", "window.agyAccountBridge", CSG_IPC_DIR_INVOKE, "void", false, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0042", "agy-project:threads", "window.agyAccountBridge", CSG_IPC_DIR_INVOKE, "projectDir", false, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0043", "agy-script-jail:port", "window.postMessage(agy-script-jail-port)", CSG_IPC_DIR_EVENT, "event_payload: object", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0044", "agy-window:visibility", "window.agyRemoteSyncBridge", CSG_IPC_DIR_EVENT, "event_payload: object", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0045", "computer:exit-fg-stage-split", "window.agyComputerPreview", CSG_IPC_DIR_INVOKE, "void", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0046", "computer:fg-stage-active", "window.agyComputerPreview", CSG_IPC_DIR_EVENT, "event_payload: object", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0047", "computer:fg-stage-split-held", "window.agyComputerPreview", CSG_IPC_DIR_EVENT, "event_payload: object", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0048", "computer:get-fg-stage-active", "window.agyComputerPreview", CSG_IPC_DIR_INVOKE, "void", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0049", "computer:get-fg-stage-split-held", "window.agyComputerPreview", CSG_IPC_DIR_INVOKE, "void", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0050", "computer:get-fg-stage-state", "window.agyComputerPreview", CSG_IPC_DIR_INVOKE, "void", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0051", "deep-link", "window.deepLink", CSG_IPC_DIR_EVENT, "event_payload: object", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0052", "deep-link:get-stored", "window.deepLink", CSG_IPC_DIR_INVOKE, "void", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0053", "dialog:get-default-download-dir", "window.electronNative", CSG_IPC_DIR_INVOKE, "void", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0054", "dialog:open-workspace", "window.dialog", CSG_IPC_DIR_INVOKE, "void", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0055", "dialog:open-workspaces", "window.dialog", CSG_IPC_DIR_INVOKE, "void", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0056", "dialog:select-download-dir", "window.electronNative", CSG_IPC_DIR_INVOKE, "defaultPath", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0057", "import-chrome-cookies-for-site", "window.electronNative", CSG_IPC_DIR_INVOKE, "partition, profileId, site", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0058", "list-chrome-cookie-sites", "window.electronNative", CSG_IPC_DIR_INVOKE, "profileId", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0059", "list-chrome-profiles", "window.electronNative", CSG_IPC_DIR_INVOKE, "void", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0060", "logs:electron", "window.logs", CSG_IPC_DIR_INVOKE, "void", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0061", "mic:get-access-status", "window.desktopMic", CSG_IPC_DIR_INVOKE, "void", true, CSG_IPC_PARTIAL },
	{ "ipc-storage-0062", "mic:open-system-preferences", "window.desktopMic", CSG_IPC_DIR_INVOKE, "void", true, CSG_IPC_PARTIAL },
	{ "ipc-storage-0063", "mic:request-access", "window.desktopMic", CSG_IPC_DIR_INVOKE, "void", true, CSG_IPC_PARTIAL },
	{ "ipc-storage-0064", "notification:clicked", "window.nativeNotifications", CSG_IPC_DIR_EVENT, "event_payload: object", true, CSG_IPC_PARTIAL },
	{ "ipc-storage-0065", "notification:open-system-preferences", "window.nativeNotifications", CSG_IPC_DIR_INVOKE, "void", true, CSG_IPC_PARTIAL },
	{ "ipc-storage-0066", "notification:send", "window.nativeNotifications", CSG_IPC_DIR_INVOKE, "options", true, CSG_IPC_PARTIAL },
	{ "ipc-storage-0067", "shell:open-external", "window.electronNative", CSG_IPC_DIR_INVOKE, "url", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0068", "shell:reveal-in-file-picker", "window.electronNative", CSG_IPC_DIR_INVOKE, "path", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0069", "storage:changed", "window.nativeStorage", CSG_IPC_DIR_EVENT, "event_payload: object", true, CSG_IPC_PARTIAL },
	{ "ipc-storage-0070", "storage:get-items", "window.nativeStorage", CSG_IPC_DIR_INVOKE, "void", true, CSG_IPC_PARTIAL },
	{ "ipc-storage-0071", "storage:update-items", "window.nativeStorage", CSG_IPC_DIR_INVOKE, "changes", true, CSG_IPC_PARTIAL },
	{ "ipc-storage-0072", "webview:allow-certificate", "window.electronNative", CSG_IPC_DIR_INVOKE, "webContentsId, url", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0073", "webview:cancel-download", "window.electronNative", CSG_IPC_DIR_INVOKE, "downloadId", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0074", "webview:clear-all-data", "window.electronNative", CSG_IPC_DIR_INVOKE, "partition", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0075", "webview:clear-cookies-for-site", "window.electronNative", CSG_IPC_DIR_INVOKE, "partition, site", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0076", "webview:clear-network-requests", "window.electronNative", CSG_IPC_DIR_INVOKE, "webContentsId", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0077", "webview:clear-site-data", "window.electronNative", CSG_IPC_DIR_INVOKE, "webContentsId, origin", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0078", "webview:device-chooser-response", "window.electronNative", CSG_IPC_DIR_INVOKE, "requestId, resolution", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0079", "webview:device-chooser-subscriber-state", "window.electronNative", CSG_IPC_DIR_SEND, "true", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0080", "webview:download-image", "window.electronNative", CSG_IPC_DIR_INVOKE, "webContentsId, url", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0081", "webview:download-progress", "window.electronNative", CSG_IPC_DIR_EVENT, "event_payload: object", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0082", "webview:execute-js-frame-isolated-world", "window.electronNative", CSG_IPC_DIR_INVOKE, "wcId, frameId, code, expectedOrigin, options", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0083", "webview:execute-js-isolated-world", "window.electronNative", CSG_IPC_DIR_INVOKE, "wcId, worldId, code", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0084", "webview:favicon-updated", "window.electronNative", CSG_IPC_DIR_EVENT, "event_payload: object", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0085", "webview:get-memory-usage", "window.electronNative", CSG_IPC_DIR_INVOKE, "webContentsIds", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0086", "webview:get-network-requests", "window.electronNative", CSG_IPC_DIR_INVOKE, "webContentsId", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0087", "webview:handle-file-chooser", "window.electronNative", CSG_IPC_DIR_INVOKE, "webContentsId, decision", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0088", "webview:handle-javascript-dialog", "window.electronNative", CSG_IPC_DIR_INVOKE, "webContentsId, decision", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0089", "webview:list-cookie-sites", "window.electronNative", CSG_IPC_DIR_INVOKE, "partition", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0090", "webview:list-frames", "window.electronNative", CSG_IPC_DIR_INVOKE, "wcId, options", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0091", "webview:open-download", "window.electronNative", CSG_IPC_DIR_INVOKE, "downloadId", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0092", "webview:open-new-tab", "window.electronNative", CSG_IPC_DIR_EVENT, "event_payload: object", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0093", "webview:prompt-response", "window.electronNative", CSG_IPC_DIR_INVOKE, "promptId, value", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0094", "webview:prompt-subscriber-state", "window.electronNative", CSG_IPC_DIR_SEND, "true", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0095", "webview:resolve-download", "window.electronNative", CSG_IPC_DIR_INVOKE, "downloadId, approve", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0096", "webview:resolve-upload-files", "window.electronNative", CSG_IPC_DIR_INVOKE, "request", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0097", "webview:security-state-changed", "window.electronNative", CSG_IPC_DIR_EVENT, "event_payload: object", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0098", "webview:set-agent-controlled", "window.electronNative", CSG_IPC_DIR_INVOKE, "webContentsId, active", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0099", "webview:set-dialog-policy", "window.electronNative", CSG_IPC_DIR_INVOKE, "webContentsId, policy", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0100", "webview:set-download-dir", "window.electronNative", CSG_IPC_DIR_INVOKE, "webContentsId, downloadDir", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0101", "webview:set-file-chooser-policy", "window.electronNative", CSG_IPC_DIR_INVOKE, "webContentsId, policy", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0102", "webview:set-input-files", "window.electronNative", CSG_IPC_DIR_INVOKE, "webContentsId, request", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0103", "webview:show-download-in-folder", "window.electronNative", CSG_IPC_DIR_INVOKE, "downloadId", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0104", "webview:webmcp-call-tool", "window.electronNative", CSG_IPC_DIR_INVOKE, "webContentsId, origin, params", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0105", "webview:webmcp-cancel-tool-call", "window.electronNative", CSG_IPC_DIR_INVOKE, "webContentsId, callId", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0106", "webview:webmcp-list-tools", "window.electronNative", CSG_IPC_DIR_INVOKE, "webContentsId, origin", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0107", "webview:webmcp-set-enabled", "window.electronNative", CSG_IPC_DIR_INVOKE, "enabled", true, CSG_IPC_NOT_IMPLEMENTED },
	{ "ipc-storage-0112", "storage:get-items-sync", "preload.js (installCustomFlagOverridesSync)", CSG_IPC_DIR_SEND_SYNC, "void", true, CSG_IPC_PARTIAL },
};

static const csg_ipc_bundle_token_t k_bundle_49[] = {
	{ "about:blank", CSG_IPC_CLASS_URL_SCHEME, false },
	{ "about:client", CSG_IPC_CLASS_URL_SCHEME, false },
	{ "about:invalid", CSG_IPC_CLASS_URL_SCHEME, false },
	{ "about:legacy-compat", CSG_IPC_CLASS_URL_SCHEME, false },
	{ "app:vscode", CSG_IPC_CLASS_UI_ENUM, false },
	{ "blob:not-found", CSG_IPC_CLASS_URL_SCHEME, false },
	{ "browser:code-block", CSG_IPC_CLASS_UI_ENUM, false },
	{ "browser:status:unavailable", CSG_IPC_CLASS_UI_ENUM, false },
	{ "browser:text", CSG_IPC_CLASS_UI_ENUM, false },
	{ "bundle:custom", CSG_IPC_CLASS_UI_ENUM, false },
	{ "computer:status", CSG_IPC_CLASS_UI_ENUM, false },
	{ "disabled:opacity-100", CSG_IPC_CLASS_TAILWIND, false },
	{ "disabled:opacity-50", CSG_IPC_CLASS_TAILWIND, false },
	{ "disabled:opacity-75", CSG_IPC_CLASS_TAILWIND, false },
	{ "empty:hidden", CSG_IPC_CLASS_TAILWIND, false },
	{ "empty:py-0", CSG_IPC_CLASS_TAILWIND, false },
	{ "env:cloud", CSG_IPC_CLASS_UI_ENUM, false },
	{ "env:local", CSG_IPC_CLASS_UI_ENUM, false },
	{ "hover:bg-secondary", CSG_IPC_CLASS_TAILWIND, false },
	{ "hover:bg-sidebar-muted", CSG_IPC_CLASS_TAILWIND, false },
	{ "hover:bg-sidebar-secondary", CSG_IPC_CLASS_TAILWIND, false },
	{ "hover:scale-105", CSG_IPC_CLASS_TAILWIND, false },
	{ "hover:text-error", CSG_IPC_CLASS_TAILWIND, false },
	{ "hover:text-foreground", CSG_IPC_CLASS_TAILWIND, false },
	{ "hover:text-secondary-foreground", CSG_IPC_CLASS_TAILWIND, false },
	{ "method:none", CSG_IPC_CLASS_UI_ENUM, false },
	{ "net::", CSG_IPC_CLASS_URL_SCHEME, false },
	{ "o:p", CSG_IPC_CLASS_URL_SCHEME, false },
	{ "os:default", CSG_IPC_CLASS_UI_ENUM, false },
	{ "persist:hub-browser-anonymous", CSG_IPC_CLASS_SESSION_PART, false },
	{ "phase:loading", CSG_IPC_CLASS_UI_ENUM, false },
	{ "phase:thinking", CSG_IPC_CLASS_UI_ENUM, false },
	{ "phase:thinking-ellipsis", CSG_IPC_CLASS_UI_ENUM, false },
	{ "phase:working", CSG_IPC_CLASS_UI_ENUM, false },
	{ "placeholder:text-placeholder", CSG_IPC_CLASS_TAILWIND, false },
	{ "rtl:rotate-180", CSG_IPC_CLASS_TAILWIND, false },
	{ "section:proactive", CSG_IPC_CLASS_UI_ENUM, false },
	{ "xlink:actuate", CSG_IPC_CLASS_XML_ATTR, false },
	{ "xlink:arcrole", CSG_IPC_CLASS_XML_ATTR, false },
	{ "xlink:href", CSG_IPC_CLASS_XML_ATTR, false },
	{ "xlink:role", CSG_IPC_CLASS_XML_ATTR, false },
	{ "xlink:show", CSG_IPC_CLASS_XML_ATTR, false },
	{ "xlink:title", CSG_IPC_CLASS_XML_ATTR, false },
	{ "xlink:type", CSG_IPC_CLASS_XML_ATTR, false },
	{ "xml:base", CSG_IPC_CLASS_XML_ATTR, false },
	{ "xml:lang", CSG_IPC_CLASS_XML_ATTR, false },
	{ "xml:space", CSG_IPC_CLASS_XML_ATTR, false },
	{ "xmlns:prefix", CSG_IPC_CLASS_XML_ATTR, false },
	{ "xmlns:xlink", CSG_IPC_CLASS_XML_ATTR, false },
};

static const char *const k_routes[] = {
	"/auth",
	"/files",
	"/oauth-callback",
	"/plugins",
	"/plugins/",
	"/plugins/browse",
	"/plugins/installed",
	"/settings",
	"/settings-standalone",
	"/terminal-standalone",
};

const csg_uikit_surface_t *csg_uikit_ipc_surface(void) {
	return &k_ipc_surface;
}

const csg_uikit_node_t *csg_uikit_ipc_find_node(uint16_t id) {
	for (size_t i = 0; i < k_ipc_surface.node_count; i++) {
		if (k_ipc_nodes[i].id == id) return &k_ipc_nodes[i];
	}
	return NULL;
}

const char *csg_uikit_ipc_find_token(const char *css_var) {
	if (!css_var) return NULL;
	for (size_t i = 0; i < k_ipc_surface.token_count; i++) {
		if (strcmp(k_ipc_tokens[i].css_var, css_var) == 0) return k_ipc_tokens[i].value;
	}
	return NULL;
}

const csg_ipc_channel_desc_t *csg_uikit_ipc_channels(size_t *out_count) {
	if (out_count) *out_count = sizeof(k_ipc_channels) / sizeof(k_ipc_channels[0]);
	return k_ipc_channels;
}

const csg_ipc_channel_desc_t *csg_uikit_ipc_find_channel(const char *channel) {
	if (!channel) return NULL;
	size_t n = sizeof(k_ipc_channels) / sizeof(k_ipc_channels[0]);
	for (size_t i = 0; i < n; i++) {
		if (strcmp(k_ipc_channels[i].channel, channel) == 0) return &k_ipc_channels[i];
	}
	return NULL;
}

const csg_ipc_preload_global_t *csg_uikit_ipc_preload_globals(size_t *out_count) {
	if (out_count) *out_count = sizeof(k_preload_globals) / sizeof(k_preload_globals[0]);
	return k_preload_globals;
}

const csg_ipc_bundle_token_t *csg_uikit_ipc_bundle_tokens(size_t *out_count) {
	if (out_count) *out_count = sizeof(k_bundle_49) / sizeof(k_bundle_49[0]);
	return k_bundle_49;
}

const char *const *csg_uikit_ipc_routes(size_t *out_count) {
	if (out_count) *out_count = sizeof(k_routes) / sizeof(k_routes[0]);
	return k_routes;
}

size_t csg_uikit_ipc_count_by_status(csg_ipc_port_status_t status) {
	size_t n = sizeof(k_ipc_channels) / sizeof(k_ipc_channels[0]);
	size_t hits = 0;
	for (size_t i = 0; i < n; i++) {
		if (k_ipc_channels[i].port_status == status) hits++;
	}
	return hits;
}

size_t csg_uikit_ipc_count_dangling_preload(void) {
	size_t n = sizeof(k_ipc_channels) / sizeof(k_ipc_channels[0]);
	size_t hits = 0;
	for (size_t i = 0; i < n; i++) {
		if (!k_ipc_channels[i].electron_has_handler) hits++;
	}
	return hits;
}

static void ipc_copy_str(char *dst, size_t cap, const char *src) {
	if (!dst || cap == 0u) return;
	if (!src) {
		dst[0] = '\0';
		return;
	}
	size_t i = 0u;
	while (src[i] != '\0' && i + 1u < cap) {
		dst[i] = src[i];
		i++;
	}
	dst[i] = '\0';
}

void csg_ipc_runtime_init(csg_ipc_runtime_t *rt) {
	if (!rt) return;
	memset(rt, 0, sizeof(*rt));
	ipc_copy_str(rt->mic_status, sizeof(rt->mic_status), "unknown");
	ipc_copy_str(rt->electron_logs, sizeof(rt->electron_logs), "[csg-ipc] runtime initialized\n");
}

csg_ipc_dispatch_rc_t csg_ipc_storage_set(csg_ipc_runtime_t *rt, const char *key, const char *val) {
	if (!rt || !key || key[0] == '\0') return CSG_IPC_RC_ERR_ARG;
	for (size_t i = 0u; i < CSG_IPC_STORAGE_MAX_ITEMS; i++) {
		if (rt->storage[i].in_use && strcmp(rt->storage[i].key, key) == 0) {
			if (!val) {
				rt->storage[i].in_use = false;
				rt->storage[i].key[0] = '\0';
				rt->storage[i].val[0] = '\0';
				if (rt->storage_count > 0u) rt->storage_count--;
				return CSG_IPC_RC_OK;
			}
			ipc_copy_str(rt->storage[i].val, sizeof(rt->storage[i].val), val);
			return CSG_IPC_RC_OK;
		}
	}
	if (!val) return CSG_IPC_RC_OK;
	for (size_t i = 0u; i < CSG_IPC_STORAGE_MAX_ITEMS; i++) {
		if (!rt->storage[i].in_use) {
			rt->storage[i].in_use = true;
			ipc_copy_str(rt->storage[i].key, sizeof(rt->storage[i].key), key);
			ipc_copy_str(rt->storage[i].val, sizeof(rt->storage[i].val), val);
			rt->storage_count++;
			return CSG_IPC_RC_OK;
		}
	}
	return CSG_IPC_RC_ERR_STORAGE_FULL;
}

const char *csg_ipc_storage_get(const csg_ipc_runtime_t *rt, const char *key) {
	if (!rt || !key) return NULL;
	for (size_t i = 0u; i < CSG_IPC_STORAGE_MAX_ITEMS; i++) {
		if (rt->storage[i].in_use && strcmp(rt->storage[i].key, key) == 0) {
			return rt->storage[i].val;
		}
	}
	return NULL;
}

csg_ipc_dispatch_rc_t csg_ipc_dispatch(csg_ipc_runtime_t *rt, const char *channel,
                                       const char *arg_key, const char *arg_val,
                                       char *out_buf, size_t out_cap) {
	if (!rt || !channel) return CSG_IPC_RC_ERR_ARG;
	if (out_buf && out_cap > 0u) out_buf[0] = '\0';

	const csg_ipc_channel_desc_t *desc = csg_uikit_ipc_find_channel(channel);
	if (!desc) return CSG_IPC_RC_ERR_UNKNOWN_CH;

	rt->dispatched_count++;
	if (!desc->electron_has_handler) {
		if (out_buf && out_cap > 0u) {
			snprintf(out_buf, out_cap, "{\"ok\":false,\"error\":\"dangling_preload_channel\",\"channel\":\"%s\"}", channel);
		}
		return CSG_IPC_RC_ERR_DANGLING;
	}

	if (strcmp(channel, "notification:send") == 0) {
		size_t slot = rt->notification_count < CSG_IPC_NOTIF_MAX_QUEUE
			? rt->notification_count++
			: (CSG_IPC_NOTIF_MAX_QUEUE - 1u);
		ipc_copy_str(rt->notifications[slot].title, sizeof(rt->notifications[slot].title), arg_key ? arg_key : "Antigravity");
		ipc_copy_str(rt->notifications[slot].body, sizeof(rt->notifications[slot].body), arg_val ? arg_val : "");
		rt->notifications[slot].silent = false;
		if (out_buf && out_cap > 0u) {
			snprintf(out_buf, out_cap, "{\"ok\":true,\"queued\":%zu}", rt->notification_count);
		}
		return CSG_IPC_RC_OK;
	}
	if (strcmp(channel, "notification:open-system-preferences") == 0) {
		rt->prefs_notif_opened++;
		if (out_buf && out_cap > 0u) snprintf(out_buf, out_cap, "{\"ok\":true,\"opened\":%u}", rt->prefs_notif_opened);
		return CSG_IPC_RC_OK;
	}
	if (strcmp(channel, "notification:clicked") == 0) {
		if (out_buf && out_cap > 0u) snprintf(out_buf, out_cap, "{\"ok\":true,\"event\":\"notification:clicked\"}");
		return CSG_IPC_RC_OK;
	}
	if (strcmp(channel, "mic:get-access-status") == 0) {
		if (out_buf && out_cap > 0u) ipc_copy_str(out_buf, out_cap, rt->mic_status);
		return CSG_IPC_RC_OK;
	}
	if (strcmp(channel, "mic:request-access") == 0) {
		ipc_copy_str(rt->mic_status, sizeof(rt->mic_status), arg_val ? arg_val : "granted");
		if (out_buf && out_cap > 0u) ipc_copy_str(out_buf, out_cap, rt->mic_status);
		return CSG_IPC_RC_OK;
	}
	if (strcmp(channel, "mic:open-system-preferences") == 0) {
		rt->prefs_mic_opened++;
		if (out_buf && out_cap > 0u) snprintf(out_buf, out_cap, "{\"ok\":true,\"opened\":%u}", rt->prefs_mic_opened);
		return CSG_IPC_RC_OK;
	}
	if (strcmp(channel, "storage:get-items") == 0 || strcmp(channel, "storage:get-items-sync") == 0) {
		if (out_buf && out_cap > 0u) {
			snprintf(out_buf, out_cap, "{\"count\":%zu}", rt->storage_count);
		}
		return CSG_IPC_RC_OK;
	}
	if (strcmp(channel, "storage:update-items") == 0) {
		csg_ipc_dispatch_rc_t rc = csg_ipc_storage_set(rt, arg_key, arg_val);
		if (out_buf && out_cap > 0u) {
			snprintf(out_buf, out_cap, "{\"ok\":%s,\"count\":%zu}", rc == CSG_IPC_RC_OK ? "true" : "false", rt->storage_count);
		}
		return rc;
	}
	if (strcmp(channel, "storage:changed") == 0) {
		if (out_buf && out_cap > 0u) snprintf(out_buf, out_cap, "{\"ok\":true,\"count\":%zu}", rt->storage_count);
		return CSG_IPC_RC_OK;
	}
	if (strcmp(channel, "agent:update-active-count") == 0) {
		rt->active_agent_count = arg_val ? (uint32_t)strtoul(arg_val, NULL, 10) : 0u;
		if (out_buf && out_cap > 0u) snprintf(out_buf, out_cap, "{\"active\":%u}", rt->active_agent_count);
		return CSG_IPC_RC_OK;
	}
	if (strcmp(channel, "logs:electron") == 0) {
		if (out_buf && out_cap > 0u) ipc_copy_str(out_buf, out_cap, rt->electron_logs);
		return CSG_IPC_RC_OK;
	}
	if (strcmp(channel, "deep-link") == 0) {
		if (arg_val) ipc_copy_str(rt->stored_deep_link, sizeof(rt->stored_deep_link), arg_val);
		if (out_buf && out_cap > 0u) ipc_copy_str(out_buf, out_cap, rt->stored_deep_link);
		return CSG_IPC_RC_OK;
	}
	if (strcmp(channel, "deep-link:get-stored") == 0) {
		if (out_buf && out_cap > 0u) ipc_copy_str(out_buf, out_cap, rt->stored_deep_link);
		return CSG_IPC_RC_OK;
	}
	if (strcmp(channel, "shell:open-external") == 0) {
		rt->external_opened++;
		if (out_buf && out_cap > 0u) snprintf(out_buf, out_cap, "{\"ok\":true,\"opened\":%u}", rt->external_opened);
		return CSG_IPC_RC_OK;
	}

	if (out_buf && out_cap > 0u) {
		snprintf(out_buf, out_cap, "{\"ok\":false,\"error\":\"electron_host_required\",\"channel\":\"%s\"}", channel);
	}
	return CSG_IPC_RC_ERR_HOST_ONLY;
}
