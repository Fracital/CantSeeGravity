#include "csg_uikit_settings.h"

#include "web/csg_vdom.h"

#include <string.h>

#define EV_MASK_CLICK ((uint8_t)(1u << (uint8_t)CSG_EV_CLICK))
#define EV_MASK_INPUT ((uint8_t)(1u << (uint8_t)CSG_EV_INPUT))

/*
 * Exact CSS custom properties from parity/css/custom_properties.json.
 * Zero heap allocation, static const only.
 */
static const csg_uikit_token_t k_settings_tokens[] = {
	{ "--background",           "#070708" },
	{ "--foreground",           "#FFFFFF" },
	{ "--primary",              "#2F71E3" },
	{ "--primary-foreground",   "#FFFFFF" },
	{ "--secondary-foreground", "#BCBDC6" },
	{ "--muted",                "rgb(255 255 255 / 0.042)" },
	{ "--muted-foreground",     "#87888F" },
	{ "--border",               "rgb(255 255 255 / 0.06)" },
	{ "--card",                 "#131317" },
	{ "--card-border",          "rgb(255 255 255 / 0.08)" },
	{ "--sidebar",              "#111114" },
	{ "--sidebar-secondary",    "rgb(255 255 255 / 0.09)" },
	{ "--sidebar-muted",        "rgb(255 255 255 / 0.048)" },
	{ "--glass-border",         "rgb(255 255 255 / 0.085)" },
	{ "--cta-foreground",       "#ffffff" },
	{ "--success",              "#7aae66" },
	{ "--warning",              "#f3c949" },
	{ "--error",                "#de5555" },
	{ "--color-background",     "#070708" },
	{ "--color-sidebar",        "#111114" },
	{ "--font-sans",            "system-ui, -apple-system, BlinkMacSystemFont, \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif" },
};

/*
 * Static const VDOM nodes for the Settings modal shell, sidebar, and default
 * General pane. Rects match the live responsive flex layout at 1829x983.
 * Total count (44 nodes) stays well within CSG_VDOM_MAX_NODES (128).
 */
static const csg_uikit_node_t k_settings_nodes[] = {
	/* Backdrop & Dialog frame */
	{ 100, 0,   "div",    "csg-settings-backdrop", "fixed inset-0 z-50 flex items-center justify-center bg-black/50", NULL, 0.0f, 0.0f, 1829.0f, 983.0f, 0, 0 },
	{ 101, 100, "div",    "csg-settings-dialog",   "agy-dialog bg-background flex flex-col relative max-w-5xl max-h-[80vh] rounded-2xl border", NULL, 402.5f, 98.5f, 1024.0f, 786.0f, 0, 0 },
	{ 102, 101, "button", "csg-settings-close",    "agy-button agy-button-icon-lg h-7 w-7 shrink-0 rounded-lg absolute z-30 top-4 right-4", "Close", 1381.5f, 115.5f, 28.0f, 28.0f, CSG_SET_EV_CLOSE, EV_MASK_CLICK },

	/* Split container: left sidebar (224px) + right content pane */
	{ 103, 101, "div",    "csg-settings-split",    "relative flex w-full h-full outline-none", NULL, 403.5f, 99.5f, 1022.0f, 784.0f, 0, 0 },
	{ 104, 103, "aside",  "csg-settings-sidebar",  "h-full flex flex-col bg-sidebar shrink-0", NULL, 403.5f, 99.5f, 224.0f, 784.0f, 0, 0 },

	/* Search combobox */
	{ 105, 104, "input",  "csg-settings-search",   "w-full h-full !pl-7 pr-7 bg-transparent outline-none text-sm text-foreground", NULL, 412.5f, 112.5f, 206.0f, 30.0f, CSG_SET_EV_SEARCH_INPUT, EV_MASK_INPUT },

	/* Section: Preferences */
	{ 106, 104, "h2",     "csg-sec-preferences",   "m-0 text-xs font-semibold uppercase tracking-wider text-muted-foreground select-none", "Preferences", 419.5f, 155.5f, 192.0f, 16.0f, 0, 0 },
	{ 107, 104, "button", "csg-tab-general",       "flex items-center gap-1.5 w-full px-2 py-1 rounded-lg text-left bg-sidebar-secondary", "General", 411.5f, 177.5f, 208.0f, 28.0f, CSG_SET_EV_TAB_GENERAL, EV_MASK_CLICK },
	{ 108, 104, "button", "csg-tab-appearance",    "flex items-center gap-1.5 w-full px-2 py-1 rounded-lg cursor-pointer text-left", "Appearance", 411.5f, 207.5f, 208.0f, 28.0f, CSG_SET_EV_TAB_APPEARANCE, EV_MASK_CLICK },
	{ 109, 104, "button", "csg-tab-voice",         "flex items-center gap-1.5 w-full px-2 py-1 rounded-lg cursor-pointer text-left", "Voice", 411.5f, 237.5f, 208.0f, 28.0f, CSG_SET_EV_TAB_VOICE, EV_MASK_CLICK },
	{ 110, 104, "button", "csg-tab-shortcuts",     "flex items-center gap-1.5 w-full px-2 py-1 rounded-lg cursor-pointer text-left", "Keyboard Shortcuts", 411.5f, 267.5f, 208.0f, 28.0f, CSG_SET_EV_TAB_SHORTCUTS, EV_MASK_CLICK },
	{ 111, 104, "button", "csg-tab-notifications", "flex items-center gap-1.5 w-full px-2 py-1 rounded-lg cursor-pointer text-left", "Notifications", 411.5f, 297.5f, 208.0f, 28.0f, CSG_SET_EV_TAB_NOTIFICATIONS, EV_MASK_CLICK },

	/* Section: Agent */
	{ 112, 104, "h2",     "csg-sec-agent",         "m-0 text-xs font-semibold uppercase tracking-wider text-muted-foreground select-none", "Agent", 419.5f, 345.5f, 192.0f, 16.0f, 0, 0 },
	{ 114, 104, "button", "csg-tab-usage",         "flex items-center gap-1.5 w-full px-2 py-1 rounded-lg cursor-pointer text-left", "Usage", 411.5f, 367.5f, 208.0f, 28.0f, CSG_SET_EV_TAB_USAGE, EV_MASK_CLICK },
	{ 115, 104, "button", "csg-tab-permissions",   "flex items-center gap-1.5 w-full px-2 py-1 rounded-lg cursor-pointer text-left", "Permissions", 411.5f, 397.5f, 208.0f, 28.0f, CSG_SET_EV_TAB_PERMISSIONS, EV_MASK_CLICK },
	{ 116, 104, "button", "csg-tab-browser",       "flex items-center gap-1.5 w-full px-2 py-1 rounded-lg cursor-pointer text-left", "Browser", 411.5f, 427.5f, 208.0f, 28.0f, CSG_SET_EV_TAB_BROWSER, EV_MASK_CLICK },

	/* Section: Projects */
	{ 117, 104, "h2",     "csg-sec-projects",      "m-0 text-xs font-semibold uppercase tracking-wider text-muted-foreground select-none", "Projects", 419.5f, 475.5f, 192.0f, 16.0f, 0, 0 },
	{ 118, 104, "span",   "csg-proj-cantseegravity","transition-colors select-none truncate flex-1 text-secondary-foreground", "cantseegravity", 441.5f, 501.5f, 170.0f, 20.0f, 0, 0 },
	{ 119, 104, "span",   "csg-proj-vibeos",       "transition-colors select-none truncate flex-1 text-secondary-foreground", "vibeos", 441.5f, 531.5f, 170.0f, 20.0f, 0, 0 },
	{ 120, 104, "span",   "csg-proj-holywisp",     "transition-colors select-none truncate flex-1 text-secondary-foreground", "holyWisp", 441.5f, 561.5f, 170.0f, 20.0f, 0, 0 },
	{ 121, 104, "button", "csg-proj-show-all",     "text-sm text-muted-foreground hover:text-foreground mx-4 py-1 cursor-pointer border-none", "Show All", 419.5f, 619.5f, 192.0f, 24.0f, 0, 0 },

	/* Section: Not in Project */
	{ 122, 104, "h2",     "csg-sec-not-in-project","m-0 text-xs font-semibold uppercase tracking-wider text-muted-foreground select-none", "Not in Project", 419.5f, 605.5f, 192.0f, 16.0f, 0, 0 },
	{ 123, 104, "button", "csg-tab-conversations", "flex items-center gap-1.5 w-full px-2 py-1 rounded-lg cursor-pointer text-left", "Conversations", 411.5f, 627.5f, 208.0f, 28.0f, CSG_SET_EV_TAB_CONVERSATIONS, EV_MASK_CLICK },

	/* Sidebar Footer: Give Feedback + Account */
	{ 125, 104, "button", "csg-btn-feedback",      "flex items-center gap-1.5 w-full px-2 py-1 rounded-lg cursor-pointer text-left", "Give Feedback", 411.5f, 778.5f, 208.0f, 28.0f, CSG_SET_EV_FEEDBACK, EV_MASK_CLICK },
	{ 126, 104, "button", "csg-btn-account",       "flex items-center gap-2 group mx-2 px-2 py-1.5 rounded-lg cursor-pointer border-none", "Darcy Reed", 411.5f, 827.5f, 208.0f, 48.0f, CSG_SET_EV_ACCOUNT_FOOTER, EV_MASK_CLICK },

	/* Right content pane (default tab: General) */
	{ 127, 103, "section","csg-settings-content",  "flex-1 h-full overflow-y-auto px-16 py-6", NULL, 627.5f, 99.5f, 798.0f, 784.0f, 0, 0 },
	{ 128, 127, "h2",     "csg-pane-title",        "text-xl font-medium text-foreground", "General", 714.5f, 123.5f, 624.0f, 28.0f, 0, 0 },
	{ 129, 127, "div",    "csg-pane-subtitle",     "text-sm text-muted-foreground", "Configure your interface layout, chat input, application behavior, and workspace defaults.", 714.5f, 155.5f, 624.0f, 20.0f, 0, 0 },

	/* General -> Interface Layout */
	{ 130, 127, "h3",     "csg-gen-sec-layout",    "text-sm font-medium text-foreground", "Interface Layout", 714.5f, 199.5f, 108.59f, 20.0f, 0, 0 },
	{ 131, 127, "div",    "csg-gen-layout-group",  "grid grid-cols-2 gap-3", NULL, 714.5f, 227.5f, 624.0f, 112.0f, 0, 0 },
	{ 132, 131, "button", "csg-gen-layout-kw",     "flex flex-col text-left p-4 rounded-xl border border-border bg-card", "Knowledge Work", 714.5f, 227.5f, 306.0f, 112.0f, CSG_SET_EV_LAYOUT_KNOWLEDGE, EV_MASK_CLICK },
	{ 133, 131, "button", "csg-gen-layout-swe",    "flex flex-col text-left p-4 rounded-xl border border-primary bg-card", "Software Engineering", 1032.5f, 227.5f, 306.0f, 112.0f, CSG_SET_EV_LAYOUT_SWE, EV_MASK_CLICK },

	/* General -> Input Box */
	{ 134, 127, "h3",     "csg-gen-sec-input",     "text-sm font-medium text-foreground", "Input Box", 714.5f, 363.5f, 62.52f, 20.0f, 0, 0 },
	{ 135, 127, "div",    "csg-gen-input-card",    "rounded-xl border border-border bg-card divide-y divide-border", NULL, 714.5f, 391.5f, 624.0f, 167.0f, 0, 0 },
	{ 136, 135, "span",   "csg-gen-queued-lbl",    "text-sm font-medium text-foreground", "Queued messages", 745.5f, 416.5f, 342.27f, 16.0f, 0, 0 },
	{ 137, 135, "span",   "csg-gen-queued-desc",   "text-xs text-muted-foreground", "Configure when follow-up messages are sent.", 745.5f, 434.5f, 342.27f, 16.0f, 0, 0 },
	{ 138, 135, "button", "csg-gen-queued-queue",  "px-3 py-1 rounded-md text-xs font-medium bg-sidebar-secondary text-foreground", "Queue", 1106.77f, 420.5f, 60.83f, 26.0f, CSG_SET_EV_QUEUED_QUEUE, EV_MASK_CLICK },
	{ 139, 135, "button", "csg-gen-queued-imm",    "px-3 py-1 rounded-md text-xs font-medium text-muted-foreground", "Send Immediately", 1169.59f, 420.5f, 134.91f, 26.0f, CSG_SET_EV_QUEUED_IMMEDIATE, EV_MASK_CLICK },
	{ 140, 135, "span",   "csg-gen-send-lbl",      "text-sm font-medium text-foreground", "Send message", 745.5f, 499.5f, 402.2f, 16.0f, 0, 0 },
	{ 141, 135, "span",   "csg-gen-send-desc",     "text-xs text-muted-foreground", "Choose which key sends a message in the chat composer.", 745.5f, 517.5f, 402.2f, 16.0f, 0, 0 },
	{ 142, 135, "button", "csg-gen-send-enter",    "px-3 py-1 rounded-md text-xs font-medium bg-sidebar-secondary text-foreground", "Enter", 1166.7f, 503.5f, 51.52f, 26.0f, CSG_SET_EV_SEND_ENTER, EV_MASK_CLICK },
	{ 143, 135, "button", "csg-gen-send-ctrl",     "px-3 py-1 rounded-md text-xs font-medium text-muted-foreground", "Ctrl+Enter", 1220.22f, 503.5f, 84.28f, 26.0f, CSG_SET_EV_SEND_CTRL_ENTER, EV_MASK_CLICK },

	/* Dynamic settings panes, search results, and theme style nodes */
	{ 144, 100, "style",    "agy-theme-style",                   NULL, NULL, 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ 145, 104, "ul",       "csg-settings-search-results",       NULL, NULL, 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ 146, 127, "div",      "agy-appearance-panel",              NULL, NULL, 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ 147, 127, "textarea", "csg-fb-desc",                       NULL, NULL, 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ 148, 127, "textarea", "csg-fb-steps",                      NULL, NULL, 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ 149, 127, "div",      "agy-settings-models-persona-panel", NULL, NULL, 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ 150, 127, "div",      "agy-settings-mods-view",            NULL, NULL, 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ 151, 127, "div",      "agy-settings-accounts-view",        NULL, NULL, 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ 152, 127, "div",      "agy-settings-multimonitor-view",    NULL, NULL, 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
	{ 153, 127, "div",      "agy-settings-cos-view",             NULL, NULL, 0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },
};

static const csg_uikit_event_binding_t k_settings_events[] = {
	{ CSG_SET_EV_CLOSE,               "click", "settings.close" },
	{ CSG_SET_EV_SEARCH_INPUT,        "input", "settings.search" },
	{ CSG_SET_EV_TAB_GENERAL,         "click", "settings.tab.general" },
	{ CSG_SET_EV_TAB_APPEARANCE,      "click", "settings.tab.appearance" },
	{ CSG_SET_EV_TAB_VOICE,           "click", "settings.tab.voice" },
	{ CSG_SET_EV_TAB_SHORTCUTS,       "click", "settings.tab.keyboard_shortcuts" },
	{ CSG_SET_EV_TAB_NOTIFICATIONS,   "click", "settings.tab.notifications" },
	{ CSG_SET_EV_TAB_MODELS,          "click", "settings.tab.models" },
	{ CSG_SET_EV_TAB_USAGE,           "click", "settings.tab.usage" },
	{ CSG_SET_EV_TAB_PERMISSIONS,     "click", "settings.tab.permissions" },
	{ CSG_SET_EV_TAB_BROWSER,         "click", "settings.tab.browser" },
	{ CSG_SET_EV_TAB_CONVERSATIONS,   "click", "settings.tab.conversations" },
	{ CSG_SET_EV_TAB_SYNC,            "click", "settings.tab.sync_chain" },
	{ CSG_SET_EV_LAYOUT_KNOWLEDGE,    "click", "settings.general.layout.knowledge_work" },
	{ CSG_SET_EV_LAYOUT_SWE,          "click", "settings.general.layout.software_engineering" },
	{ CSG_SET_EV_QUEUED_QUEUE,        "click", "settings.general.queued.queue" },
	{ CSG_SET_EV_QUEUED_IMMEDIATE,    "click", "settings.general.queued.send_immediately" },
	{ CSG_SET_EV_SEND_ENTER,          "click", "settings.general.send.enter" },
	{ CSG_SET_EV_SEND_CTRL_ENTER,     "click", "settings.general.send.ctrl_enter" },
	{ CSG_SET_EV_THEME_SYSTEM,        "click", "settings.appearance.theme.system" },
	{ CSG_SET_EV_THEME_LIGHT,         "click", "settings.appearance.theme.stock_light" },
	{ CSG_SET_EV_THEME_DARK,          "click", "settings.appearance.theme.stock_dark" },
	{ CSG_SET_EV_THEME_DARCY_PINK,    "click", "settings.appearance.theme.darcy_pink" },
	{ CSG_SET_EV_THEME_SNOW,          "click", "settings.appearance.theme.snow" },
	{ CSG_SET_EV_SEASONAL_TOGGLE,     "click", "settings.appearance.seasonal_touches" },
	{ CSG_SET_EV_SNOW_TOGGLE,         "click", "settings.appearance.snow_over_chatbar" },
	{ CSG_SET_EV_MODEL_OPEN_PICKER,   "click", "settings.models.open_picker_popup" },
	{ CSG_SET_EV_MODEL_AUTODETECT,    "click", "settings.models.autodetect_custom_apis" },
	{ CSG_SET_EV_USAGE_REFRESH,       "click", "settings.usage.refresh" },
	{ CSG_SET_EV_USAGE_OVERAGE,       "click", "settings.usage.credit_overages" },
	{ CSG_SET_EV_ACCOUNT_SET_PRIMARY, "click", "settings.accounts.set_primary" },
	{ CSG_SET_EV_ACCOUNT_CLAIM_RESET, "click", "settings.accounts.claim_banked_reset" },
	{ CSG_SET_EV_ACCOUNT_SWITCHER,    "click", "settings.accounts.open_switcher" },
	{ CSG_SET_EV_SYNC_JOIN,           "click", "settings.sync.join_chain" },
	{ CSG_SET_EV_SYNC_LEAVE,          "click", "settings.sync.leave_chain" },
	{ CSG_SET_EV_SYNC_LOW_IDLE,       "click", "settings.sync.low_idle_memory" },
	{ CSG_SET_EV_SYNC_UDP_PRIMARY,    "click", "settings.sync.udp_primary" },
	{ CSG_SET_EV_IMPORT_SUBMIT,       "click", "settings.import.submit" },
	{ CSG_SET_EV_DEBUG_UPLOAD,        "click", "settings.debug.upload_bundle" },
	{ CSG_SET_EV_MEMORY_MANAGE,       "click", "settings.memory.manage" },
	{ CSG_SET_EV_FEEDBACK,            "click", "settings.feedback" },
	{ CSG_SET_EV_ACCOUNT_FOOTER,      "click", "settings.account_footer" },
};

/*
 * Complete data-driven control table across all 11 panes.
 * Every non-DESIGN control carries the exact rect measured from
 * parity/dom/menus/diffs/08_settings_modal.json and
 * web/ui/settings/captures/pane_*.json.
 */
static const csg_settings_control_desc_t k_settings_controls[] = {
	/* --- General (indices 0..3, 4 controls) --- */
	{ 0,  CSG_SET_TAB_GENERAL, "Interface Layout", "Knowledge Work",
	  "Simplified interface for research, writing, and everyday tasks.", "Knowledge Work",
	  CSG_CTRL_RADIO_CARD, 715.0f, 227.0f, 306.0f, 112.0f, "false", NULL, CSG_SET_EV_LAYOUT_KNOWLEDGE, false },
	{ 1,  CSG_SET_TAB_GENERAL, "Interface Layout", "Software Engineering",
	  "Full interface for coding, developer tools, and managing agents.", "Software Engineering",
	  CSG_CTRL_RADIO_CARD, 1033.0f, 227.0f, 306.0f, 112.0f, "true", NULL, CSG_SET_EV_LAYOUT_SWE, false },
	{ 2,  CSG_SET_TAB_GENERAL, "Input Box", "Queued messages",
	  "Configure when follow-up messages are sent.", "Queued messages",
	  CSG_CTRL_SEGMENTED, 1128.0f, 403.0f, 197.0f, 32.0f, "Queue", "Queue|Send Immediately", CSG_SET_EV_QUEUED_QUEUE, false },
	{ 3,  CSG_SET_TAB_GENERAL, "Input Box", "Send message",
	  "Choose which key sends a message in the chat composer.", "Send message",
	  CSG_CTRL_SEGMENTED, 1186.0f, 478.0f, 140.0f, 32.0f, "Enter", "Enter|Ctrl+Enter", CSG_SET_EV_SEND_ENTER, false },

	/* --- Appearance (indices 4..15, 12 controls) --- */
	{ 4,  CSG_SET_TAB_APPEARANCE, "Chat", "Conversation steps",
	  "Choose how much detail is shown during a conversation.", "Conversation steps",
	  CSG_CTRL_SEGMENTED, 1187.0f, 239.0f, 139.0f, 32.0f, "Default", "Default|Verbose", CSG_SET_EV_STEPS_DEFAULT, false },
	{ 5,  CSG_SET_TAB_APPEARANCE, "Appearance", "Language",
	  "Display language for the application interface", "Language",
	  CSG_CTRL_COMBOBOX, 1199.0f, 357.0f, 127.0f, 28.0f, "System default", "System default|English (US)|Japanese|Spanish", CSG_SET_EV_LANG_SELECT, false },
	{ 6,  CSG_SET_TAB_APPEARANCE, "Appearance", "Theme",
	  "Select application color theme.", "Theme",
	  CSG_CTRL_SEGMENTED, 1220.0f, 407.0f, 106.0f, 32.0f, "Dark", "System|Light|Dark|Darcy Pink|Snow", CSG_SET_EV_THEME_DARK, false },
	{ 7,  CSG_SET_TAB_APPEARANCE, "Appearance", "Contrast",
	  "Adjust UI border and surface contrast.", "Contrast",
	  CSG_CTRL_SEGMENTED, 1197.0f, 456.0f, 129.0f, 32.0f, "Default", "Default|Strong", CSG_SET_EV_CONTRAST_DEFAULT, false },
	{ 8,  CSG_SET_TAB_APPEARANCE, "Appearance", "Font",
	  "Interface font family.", "Font",
	  CSG_CTRL_COMBOBOX, 1206.0f, 505.0f, 120.0f, 28.0f, "Google Sans", "Google Sans|Inter|System UI|JetBrains Mono", CSG_SET_EV_FONT_SELECT, false },
	{ 9,  CSG_SET_TAB_APPEARANCE, "Appearance", "Font size",
	  "Base interface font size.", "Font size",
	  CSG_CTRL_COMBOBOX, 1206.0f, 550.0f, 120.0f, 28.0f, "14px", "12px|13px|14px|15px|16px", CSG_SET_EV_FONT_SIZE_SELECT, false },
	{ 10, CSG_SET_TAB_APPEARANCE, "Appearance", "Seasonal touches",
	  "Small holiday details through Jan 1", "Seasonal touches",
	  CSG_CTRL_SWITCH, 1282.0f, 602.0f, 44.0f, 24.0f, "false", NULL, CSG_SET_EV_SEASONAL_TOGGLE, false },
	{ 11, CSG_SET_TAB_APPEARANCE, "Appearance", "Snow over chat bar",
	  "Native C snow layer over the chat composer (auto-enabled on Snow and Darcy Pink themes).", "Snow over chat bar",
	  CSG_CTRL_SWITCH, 1282.0f, 640.0f, 44.0f, 24.0f, "true", NULL, CSG_SET_EV_SNOW_TOGGLE, true },
	{ 12, CSG_SET_TAB_APPEARANCE, "Dark Theme", "Preset",
	  "Dark theme color preset.", "Preset",
	  CSG_CTRL_COMBOBOX, 1206.0f, 711.0f, 120.0f, 28.0f, "Default Dark", "Default Dark|Darcy Pink|Snow Night|OLED Black", CSG_SET_EV_DARK_PRESET, false },
	{ 13, CSG_SET_TAB_APPEARANCE, "Dark Theme", "Background",
	  "Primary surface background hex.", "Background",
	  CSG_CTRL_COLOR_INPUT, 1214.0f, 756.0f, 112.0f, 30.0f, "#070708", NULL, CSG_SET_EV_COLOR_BG, false },
	{ 14, CSG_SET_TAB_APPEARANCE, "Dark Theme", "Foreground",
	  "Primary text foreground hex.", "Foreground",
	  CSG_CTRL_COLOR_INPUT, 1214.0f, 803.0f, 112.0f, 30.0f, "#FFFFFF", NULL, CSG_SET_EV_COLOR_FG, false },
	{ 15, CSG_SET_TAB_APPEARANCE, "Dark Theme", "Accent",
	  "Primary interactive accent hex.", "Accent",
	  CSG_CTRL_COLOR_INPUT, 1214.0f, 850.0f, 112.0f, 30.0f, "#2F71E3", NULL, CSG_SET_EV_COLOR_ACCENT, false },

	/* --- Voice (index 16, 1 control) --- */
	{ 16, CSG_SET_TAB_VOICE, "Voice mode", "Microphone",
	  "Input device for voice mode and dictation.", "Microphone",
	  CSG_CTRL_COMBOBOX, 1186.0f, 241.0f, 140.0f, 28.0f, "System default", "System default|Built-in Microphone", CSG_SET_EV_VOICE_MIC, false },

	/* --- Keyboard Shortcuts (index 17, 1 control) --- */
	{ 17, CSG_SET_TAB_KEYBOARD_SHORTCUTS, "Navigation", "Search shortcuts",
	  "Filter keyboard shortcuts by command or keybinding.", "Search shortcuts",
	  CSG_CTRL_SEARCH_INPUT, 716.0f, 204.0f, 622.0f, 30.0f, "", NULL, CSG_SET_EV_SHORTCUT_SEARCH, false },

	/* --- Notifications (indices 18..20, 3 controls) --- */
	{ 18, CSG_SET_TAB_NOTIFICATIONS, "General", "Enable notifications for agent",
	  "Show system notifications when your action is needed or the agent finishes.", "Enable notifications for agent",
	  CSG_CTRL_SWITCH, 1282.0f, 243.0f, 44.0f, 24.0f, "true", NULL, CSG_SET_EV_NOTIF_ENABLE, false },
	{ 19, CSG_SET_TAB_NOTIFICATIONS, "Sound", "Enable sounds for agent",
	  "Play a sound when your action is needed or the agent finishes.", "Enable sounds for agent",
	  CSG_CTRL_SWITCH, 1282.0f, 359.0f, 44.0f, 24.0f, "false", NULL, CSG_SET_EV_NOTIF_SOUND, false },
	{ 20, CSG_SET_TAB_NOTIFICATIONS, "Sound", "Volume",
	  "Set the volume of agent sounds.", "Chime volume",
	  CSG_CTRL_SLIDER, 1162.0f, 423.0f, 120.0f, 6.0f, "100", "0|100", CSG_SET_EV_NOTIF_VOLUME, false },

	/* --- Models (indices 21..22, 2 controls) --- */
	{ 21, CSG_SET_TAB_MODELS, "Orchestrator Settings", "Orchestrator Model",
	  "Plans the work, makes design decisions, and reviews the result. Pick a top-tier model.", "Orchestrator Model",
	  CSG_CTRL_COMBOBOX, 1137.0f, 300.0f, 189.0f, 28.0f, "Gemini Neon Medium", "Gemini Neon Medium|Gemini Neon High|Claude Opus 4.6|GPT-5.4", CSG_SET_EV_MODEL_ORCHESTRATOR, false },
	{ 22, CSG_SET_TAB_MODELS, "Orchestrator Settings", "Executor Model",
	  "Carries out the plan: searches, edits, builds, and tests. Pick a faster, cheaper model.", "Executor Model",
	  CSG_CTRL_COMBOBOX, 1126.0f, 379.0f, 199.0f, 28.0f, "Gemini Helium Medium", "Gemini Helium Medium|Gemini Flash|Claude Sonnet 4.6", CSG_SET_EV_MODEL_EXECUTOR, false },

	/* --- Usage & Accounts (indices 23..28, 6 controls) --- */
	{ 23, CSG_SET_TAB_USAGE, "Plan", "Your plan: Google AI Ultra",
	  "You are subscribed to the best Google AI plan.", "Refresh quota and credits data",
	  CSG_CTRL_BUTTON, 776.0f, 123.0f, 28.0f, 28.0f, "Refresh", NULL, CSG_SET_EV_USAGE_REFRESH, false },
	{ 24, CSG_SET_TAB_USAGE, "Model Credits", "Enable AI credit overages",
	  "When toggled on, Darkmatter will use your AI credits to fulfill model requests once you're out of model quota.", "Enable AI credit overages",
	  CSG_CTRL_SWITCH, 1282.0f, 367.0f, 44.0f, 24.0f, "true", NULL, CSG_SET_EV_USAGE_OVERAGE, false },
	{ 25, CSG_SET_TAB_USAGE, "Model Credits", "See Activity",
	  "Available AI credits: 0", "See Activity",
	  CSG_CTRL_LINK, 1073.0f, 423.0f, 96.0f, 28.0f, "See Activity", NULL, 0, false },
	{ 26, CSG_SET_TAB_USAGE, "Model Credits", "Get More AI Credits",
	  "Purchase additional AI credits.", "Get More AI Credits",
	  CSG_CTRL_LINK, 1177.0f, 423.0f, 148.0f, 28.0f, "Get More AI Credits", NULL, 0, false },
	{ 27, CSG_SET_TAB_USAGE, "Gemini Models", "View Usage Surface",
	  "Live model quota bars and reset countdowns bound to src/accounts/csg_usage_ui.c.", "View Usage Surface",
	  CSG_CTRL_USAGE_SURFACE, 715.0f, 492.0f, 624.0f, 412.0f, "100%", NULL, CSG_SET_EV_ACCOUNT_CLAIM_RESET, false },
	{ 28, CSG_SET_TAB_USAGE, "Accounts & Rotation Pool", "Primary IDE Account & Rotation Pool",
	  "Primary account for IDE identity and rotation pool for inference overflow.", "Accounts & Rotation Pool",
	  CSG_CTRL_ACCOUNT_POOL, 715.0f, 916.0f, 624.0f, 140.0f, "primary", NULL, CSG_SET_EV_ACCOUNT_SET_PRIMARY, true },

	/* --- Permissions (indices 29..31, 3 controls) --- */
	{ 29, CSG_SET_TAB_PERMISSIONS, "Global Permissions", "Permission preset",
	  "Controls the actions the agent can take.", "Permission preset",
	  CSG_CTRL_COMBOBOX, 1186.0f, 265.0f, 140.0f, 28.0f, "Turbo", "Turbo|Auto|Ask Every Time|Review Only", CSG_SET_EV_PERM_PRESET, false },
	{ 30, CSG_SET_TAB_PERMISSIONS, "Global Permissions", "Tool permissions",
	  "Modify permissions for file, terminal, and MCP tools.", "Tool permissions",
	  CSG_CTRL_BUTTON, 1269.0f, 318.0f, 56.0f, 32.0f, "Open", NULL, CSG_SET_EV_PERM_TOOLS, false },
	{ 31, CSG_SET_TAB_PERMISSIONS, "Global Permissions", "Network access rules",
	  "Configure allowed and denied URLs for reading.", "Network access rules",
	  CSG_CTRL_BUTTON, 1269.0f, 375.0f, 56.0f, 28.0f, "Open", NULL, CSG_SET_EV_PERM_NETWORK, false },

	/* --- Browser (indices 32..33, 2 controls) --- */
	{ 32, CSG_SET_TAB_BROWSER, "Browser Subagent", "Browser JavaScript execution policy",
	  "Controls whether the agent can run custom JavaScript to automate complex browser workflows.", "Browser JavaScript execution policy",
	  CSG_CTRL_COMBOBOX, 1193.0f, 249.0f, 132.0f, 28.0f, "Always Proceed", "Always Proceed|Ask Before Running|Disabled", CSG_SET_EV_BROWSER_JS_POLICY, false },
	{ 33, CSG_SET_TAB_BROWSER, "Browser Subagent", "Browser actuation rules",
	  "Configure allowed and denied URLs for the browser subagent.", "Browser actuation rules",
	  CSG_CTRL_BUTTON, 1280.0f, 320.0f, 45.0f, 28.0f, "Edit", NULL, CSG_SET_EV_BROWSER_RULES, false },

	/* --- Conversations (indices 34..36, 3 controls) --- */
	{ 34, CSG_SET_TAB_CONVERSATIONS, "Plugins", "Rules",
	  "9,903 / 20,000 tokens (49.5%)", "Show Rules breakdowns",
	  CSG_CTRL_BUTTON, 1177.0f, 396.0f, 149.0f, 28.0f, "Show 2 breakdowns", NULL, CSG_SET_EV_CONV_BREAKDOWN, false },
	{ 35, CSG_SET_TAB_CONVERSATIONS, "Plugins", "Skills",
	  "3,262 tokens (16.3%)", "Show Skills breakdowns",
	  CSG_CTRL_BUTTON, 1171.0f, 428.0f, 154.0f, 28.0f, "Show 19 breakdowns", NULL, CSG_SET_EV_CONV_BREAKDOWN, false },
	{ 36, CSG_SET_TAB_CONVERSATIONS, "Plugins", "Mcp Tools",
	  "13,417 tokens (67.1%)", "Show Mcp Tools breakdowns",
	  CSG_CTRL_BUTTON, 1171.0f, 460.0f, 154.0f, 28.0f, "Show 18 breakdowns", NULL, CSG_SET_EV_CONV_BREAKDOWN, false },

	/* --- Sync Chain (DESIGN, indices 37..40, 4 controls) --- */
	{ 37, CSG_SET_TAB_SYNC, "Sync Chain (DESIGN)", "Join Sync Chain",
	  "Enter a 25-word sync phrase to pair this device with your encrypted sync chain.", "Join Sync Chain",
	  CSG_CTRL_BUTTON, 1186.0f, 240.0f, 140.0f, 28.0f, "Join Chain", NULL, CSG_SET_EV_SYNC_JOIN, true },
	{ 38, CSG_SET_TAB_SYNC, "Sync Chain (DESIGN)", "Leave Sync Chain",
	  "Disconnect this device and zero local sync seed material.", "Leave Sync Chain",
	  CSG_CTRL_BUTTON, 1186.0f, 292.0f, 140.0f, 28.0f, "Leave Chain", NULL, CSG_SET_EV_SYNC_LEAVE, true },
	{ 39, CSG_SET_TAB_SYNC, "Transport & Power (DESIGN)", "Low idle memory mode",
	  "Zero heap allocations and zero timers while idle.", "Low idle memory mode",
	  CSG_CTRL_SWITCH, 1282.0f, 360.0f, 44.0f, 24.0f, "true", NULL, CSG_SET_EV_SYNC_LOW_IDLE, true },
	{ 40, CSG_SET_TAB_SYNC, "Transport & Power (DESIGN)", "UDP primary transport",
	  "Prefer native CSG1 UDP/WebTransport datagrams before falling back to WebSocket.", "UDP primary transport",
	  CSG_CTRL_SWITCH, 1282.0f, 412.0f, 44.0f, 24.0f, "true", NULL, CSG_SET_EV_SYNC_UDP_PRIMARY, true },
};

static const csg_settings_pane_desc_t k_settings_panes[CSG_SET_TAB_COUNT] = {
	[CSG_SET_TAB_GENERAL] = {
		CSG_SET_TAB_GENERAL, CSG_SET_SEC_PREFERENCES, "general", "General", "General",
		"Configure your interface layout, chat input, application behavior, and workspace defaults.",
		442.0f, 181.0f, 170.0f, 20.0f, 107, CSG_SET_EV_TAB_GENERAL, 0, 4, false
	},
	[CSG_SET_TAB_APPEARANCE] = {
		CSG_SET_TAB_APPEARANCE, CSG_SET_SEC_PREFERENCES, "appearance", "Appearance", "Appearance",
		"Configure the agent's visual theme and display preferences.",
		442.0f, 211.0f, 170.0f, 20.0f, 108, CSG_SET_EV_TAB_APPEARANCE, 4, 12, false
	},
	[CSG_SET_TAB_VOICE] = {
		CSG_SET_TAB_VOICE, CSG_SET_SEC_PREFERENCES, "voice", "Voice", "Voice",
		"Configure voice mode and speech dictation preferences.",
		442.0f, 241.0f, 170.0f, 20.0f, 109, CSG_SET_EV_TAB_VOICE, 16, 1, false
	},
	[CSG_SET_TAB_KEYBOARD_SHORTCUTS] = {
		CSG_SET_TAB_KEYBOARD_SHORTCUTS, CSG_SET_SEC_PREFERENCES, "keyboard_shortcuts", "Keyboard Shortcuts", "Shortcuts",
		"Keyboard shortcuts for quick navigation and control.",
		442.0f, 271.0f, 170.0f, 20.0f, 110, CSG_SET_EV_TAB_SHORTCUTS, 17, 1, false
	},
	[CSG_SET_TAB_NOTIFICATIONS] = {
		CSG_SET_TAB_NOTIFICATIONS, CSG_SET_SEC_PREFERENCES, "notifications", "Notifications", "Notifications",
		"Manage your notification preferences.",
		442.0f, 301.0f, 170.0f, 20.0f, 111, CSG_SET_EV_TAB_NOTIFICATIONS, 18, 3, false
	},
	[CSG_SET_TAB_MODELS] = {
		CSG_SET_TAB_MODELS, CSG_SET_SEC_AGENT, "models", "Models", "Models",
		"Configure model selection and orchestrator routing.",
		442.0f, 371.0f, 170.0f, 20.0f, 113, CSG_SET_EV_TAB_MODELS, 21, 2, false
	},
	[CSG_SET_TAB_USAGE] = {
		CSG_SET_TAB_USAGE, CSG_SET_SEC_AGENT, "usage", "Usage", "Usage",
		"Manage your plan, model quota, and credits.",
		442.0f, 401.0f, 170.0f, 20.0f, 114, CSG_SET_EV_TAB_USAGE, 23, 6, false
	},
	[CSG_SET_TAB_PERMISSIONS] = {
		CSG_SET_TAB_PERMISSIONS, CSG_SET_SEC_AGENT, "permissions", "Permissions", "Permissions",
		"Control what the agent can access and run without asking for approval.",
		442.0f, 431.0f, 170.0f, 20.0f, 115, CSG_SET_EV_TAB_PERMISSIONS, 29, 3, false
	},
	[CSG_SET_TAB_BROWSER] = {
		CSG_SET_TAB_BROWSER, CSG_SET_SEC_AGENT, "browser", "Browser", "Browser",
		"Configure built-in browser, link opening, and browser subagent preferences.",
		442.0f, 461.0f, 170.0f, 20.0f, 116, CSG_SET_EV_TAB_BROWSER, 32, 2, false
	},
	[CSG_SET_TAB_CONVERSATIONS] = {
		CSG_SET_TAB_CONVERSATIONS, CSG_SET_SEC_NOT_IN_PROJECT, "conversations", "Conversations", "Conversations",
		"Settings for conversations outside of projects.",
		420.0f, 687.0f, 192.0f, 20.0f, 123, CSG_SET_EV_TAB_CONVERSATIONS, 34, 3, false
	},
	[CSG_SET_TAB_SYNC] = {
		CSG_SET_TAB_SYNC, CSG_SET_SEC_PREFERENCES, "sync_chain", "Sync Chain", "Sync Chain",
		"Encrypted cross-device settings and workspace sync (DESIGN).",
		442.0f, 717.0f, 170.0f, 20.0f, 124, CSG_SET_EV_TAB_SYNC, 37, 4, true
	},
};

/*
 * All 22 preference keys from docs/checklist/feature_parity.json
 * (settings-keys-0057..0078, grounded in parity/reverse/bundles/main.js).
 */
static const csg_settings_pref_key_t k_settings_pref_keys[] = {
	{ "agy.homeGreeting.next",                        "0" },
	{ "agy.homeSuggestions.dismissedIds",             "[]" },
	{ "agy.homeSuggestions.nextSeed",                 "0" },
	{ "agy.i18n.autoLocaleBannerDismissed",           "false" },
	{ "agy.locale",                                   "system" },
	{ "agy.sshRemote.hiddenConfigHosts",              "[]" },
	{ "agy.sshRemote.hostNoticeShown",                "false" },
	{ "agy.workflows.deprecation_banner_dismissed",   "false" },
	{ "jetski.bestOfN.nudgeDismissedAt",              "0" },
	{ "jetski.browser.history",                       "[]" },
	{ "jetski.browser.history.persist",               "true" },
	{ "jetski.contrast",                              "default" },
	{ "jetski.dictation.native_audio",                "true" },
	{ "jetski.dictation.native_audio_prompt_seen",    "false" },
	{ "jetski.feeds.dismissedItems.v1",               "[]" },
	{ "jetski.fontSize",                              "14px" },
	{ "jetski.pluginThemePresetCache.v1",             "{}" },
	{ "jetski.typeface",                              "Google Sans" },
	{ "jetski.voice.record_audio",                    "false" },
	{ "jetski.voice.session",                         "{}" },
	{ "jetski.voiceDock.dragHintSeen",                "false" },
	{ "jetski.voiceDock.position",                    "bottom-right" },
};

/*
 * All 31 data-testid="settings-*" UI anchors from
 * docs/checklist/feature_parity.json (settings-keys-0079..0109).
 */
static const char *const k_settings_anchors[] = {
	"settings-account-refresh-button",
	"settings-app-version-caption",
	"settings-app-version-card",
	"settings-app-version-copy",
	"settings-app-version-details",
	"settings-button",
	"settings-disabled-notice",
	"settings-error-messages-card",
	"settings-error-messages-copy-button",
	"settings-fullscreen-breadcrumbs",
	"settings-import-cancel",
	"settings-import-chat-info",
	"settings-import-done",
	"settings-import-retry",
	"settings-import-section",
	"settings-import-skipped-sessions",
	"settings-import-submit",
	"settings-import-success",
	"settings-import-tools-expand",
	"settings-import-tools-sublist",
	"settings-main-scroller",
	"settings-memory-manage-button",
	"settings-memory-manage-row",
	"settings-memory-toggle-row",
	"settings-nav-item-Account",
	"settings-search-empty",
	"settings-search-input",
	"settings-search-results",
	"settings-sidebar",
	"settings-title-bar-text",
	"settings-upload-debug-bundle-button",
};

/*
 * All 15 Settings tabs enumerated in docs/checklist/feature_parity.json
 * (settings-keys-0042..0056).
 */
static const char *const k_settings_checklist_tabs[] = {
	"Agents",
	"Appearance",
	"Browser",
	"Conversations",
	"Developer",
	"General",
	"Import",
	"MCP",
	"Models",
	"Notifications",
	"Permissions",
	"Plugins",
	"Terminal",
	"Usage",
	"Voice",
};

static const csg_uikit_settings_descriptor_t k_settings_descriptor = {
	.surface = {
		.name        = "settings",
		.nodes       = k_settings_nodes,
		.node_count  = sizeof(k_settings_nodes) / sizeof(k_settings_nodes[0]),
		.tokens      = k_settings_tokens,
		.token_count = sizeof(k_settings_tokens) / sizeof(k_settings_tokens[0]),
		.events      = k_settings_events,
		.event_count = sizeof(k_settings_events) / sizeof(k_settings_events[0]),
	},
	.viewport_w          = CSG_SETTINGS_VIEWPORT_W,
	.viewport_h          = CSG_SETTINGS_VIEWPORT_H,
	.dialog_x            = CSG_SETTINGS_DIALOG_X,
	.dialog_y            = CSG_SETTINGS_DIALOG_Y,
	.dialog_w            = CSG_SETTINGS_DIALOG_W,
	.dialog_h            = CSG_SETTINGS_DIALOG_H,
	.search_x            = CSG_SETTINGS_SEARCH_X,
	.search_y            = CSG_SETTINGS_SEARCH_Y,
	.search_w            = CSG_SETTINGS_SEARCH_W,
	.search_h            = CSG_SETTINGS_SEARCH_H,
	.close_x             = CSG_SETTINGS_CLOSE_X,
	.close_y             = CSG_SETTINGS_CLOSE_Y,
	.close_w             = CSG_SETTINGS_CLOSE_W,
	.close_h             = CSG_SETTINGS_CLOSE_H,
	.header_x            = CSG_SETTINGS_HEADER_X,
	.header_y            = CSG_SETTINGS_HEADER_Y,
	.header_w            = CSG_SETTINGS_HEADER_W,
	.header_h            = CSG_SETTINGS_HEADER_H,
	.panes               = k_settings_panes,
	.pane_count          = sizeof(k_settings_panes) / sizeof(k_settings_panes[0]),
	.controls            = k_settings_controls,
	.control_count       = sizeof(k_settings_controls) / sizeof(k_settings_controls[0]),
	.pref_keys           = k_settings_pref_keys,
	.pref_key_count      = sizeof(k_settings_pref_keys) / sizeof(k_settings_pref_keys[0]),
	.anchors             = k_settings_anchors,
	.anchor_count        = sizeof(k_settings_anchors) / sizeof(k_settings_anchors[0]),
	.checklist_tabs      = k_settings_checklist_tabs,
	.checklist_tab_count = sizeof(k_settings_checklist_tabs) / sizeof(k_settings_checklist_tabs[0]),
	.checklist_row_count = 110u,
};

/*
 * Canonical default appearance for first-byte SSR paint and new users
 * (stored localStorage wins for returning users). Single source of truth
 * shared with @ui-shell and @web.
 */
static const csg_default_appearance_t k_default_appearance = {
	.theme        = "christmas",
	.wallpaper    = "threads",
	.accent       = "#e23a3a",
	.bg           = "#0c1f17",
	.fg           = "#fbf3e4",
	.ribbon       = "#e23a3a",
	.pointer      = "subtle",
	.glass        = true,
	.browser_tabs = "top",
	.sidebar      = "left",
};

/*
 * All 37 real Antigravity theme presets ported 1:1 verbatim from
 * /home/dev/.local/share/antigravity-patch/themePresets.js.
 */
static const csg_theme_preset_desc_t k_theme_presets[] = {
	{ "abstract",    "Abstract",    "Abstract homepage obsidian and crisp white.",                    "#08080a", "#f4f5f6", "#f4f5f6", "#f4f5f6", "threads", "subtle", true, "top", "left", false, false },
	{ "tmobile-card","T-Mobile Card","Brushed obsidian metal, animated sweeping magenta velvet ribbons, and brushed platinum silver.", "#05000a", "#d6006c", "#ececef", "#7a003f", "tmobile-velvet", "subtle", true, "top", "left", false, false },
	{ "default",     "Default",     "Native Darkmatter theme.",                                       "#141418", "#f4f5f6", "#f3f3f7", "#f4f5f6", "threads", "subtle", true, "top", "left", false, true  },
	{ "pink",        "Hot Pink",    "Luminous bright pink with crisp white text and hot-pink accents.", "#d9468f", "#ff2e93", "#ffffff", "#ffffff", "threads", "subtle", true, "top", "left", false, false },
	{ "dark",        "Dark",        "Black and white.",                                               "#000000", "#ffffff", "#f2f2f2", "#ffffff", "threads", "subtle", true, "top", "left", false, false },
	{ "light",       "Light",       "Paper white, ink black.",                                        "#f5f5f4", "#111111", "#111111", "#111111", "threads", "subtle", true, "top", "left", true,  false },
	{ "blue",        "Blue",        "Deep navy, electric accent.",                                    "#070b16", "#5b8cff", "#f2f2f2", "#5b8cff", "threads", "subtle", true, "top", "left", false, false },
	{ "amoled-blue", "AMOLED Blue", "True black, blue accent.",                                       "#000000", "#3b82f6", "#f2f2f2", "#3b82f6", "threads", "subtle", true, "top", "left", false, false },
	{ "slate",       "Slate",       "Cool grey, steel accent.",                                       "#0f172a", "#94a3b8", "#e2e8f0", "#94a3b8", "threads", "subtle", true, "top", "left", false, false },
	{ "midnight",    "Midnight",    "Ink blue, soft white.",                                          "#0a0f1e", "#c7d2fe", "#e6e9f5", "#c7d2fe", "threads", "subtle", true, "top", "left", false, false },
	{ "ocean",       "Ocean",       "Deep sea, cyan accent.",                                         "#06141d", "#4cc9f0", "#e3f4fb", "#4cc9f0", "threads", "subtle", true, "top", "left", false, false },
	{ "nord",        "Nord",        "Arctic blues.",                                                  "#2e3440", "#88c0d0", "#eceff4", "#88c0d0", "threads", "subtle", true, "top", "left", false, false },
	{ "tokyo",       "Tokyo Night", "Night city blues.",                                              "#1a1b26", "#7aa2f7", "#c0caf5", "#7aa2f7", "threads", "subtle", true, "top", "left", false, false },
	{ "onedark",     "One Dark",    "Atom classic.",                                                  "#282c34", "#61afef", "#abb2bf", "#61afef", "threads", "subtle", true, "top", "left", false, false },
	{ "palenight",   "Palenight",   "Material purple.",                                               "#292d3e", "#c792ea", "#a6accd", "#c792ea", "threads", "subtle", true, "top", "left", false, false },
	{ "dracula",     "Dracula",     "Purple on charcoal.",                                            "#282a36", "#bd93f9", "#f8f8f2", "#bd93f9", "threads", "subtle", true, "top", "left", false, false },
	{ "mocha",       "Mocha",       "Catppuccin mocha.",                                              "#1e1e2e", "#cba6f7", "#cdd6f4", "#cba6f7", "threads", "subtle", true, "top", "left", false, false },
	{ "kanagawa",    "Kanagawa",    "Wave ink, wisteria.",                                            "#1f1f28", "#957fb8", "#dcd7ba", "#957fb8", "threads", "subtle", true, "top", "left", false, false },
	{ "everforest",  "Everforest",  "Soft woodland greens.",                                          "#2d353b", "#a7c080", "#d3c6aa", "#a7c080", "threads", "subtle", true, "top", "left", false, false },
	{ "gruvbox",     "Gruvbox",     "Warm retro.",                                                    "#282828", "#fabd2f", "#ebdbb2", "#fabd2f", "threads", "subtle", true, "top", "left", false, false },
	{ "ayu",         "Ayu Mirage",  "Dusk with amber.",                                               "#1f2430", "#ffcc66", "#cccac2", "#ffcc66", "threads", "subtle", true, "top", "left", false, false },
	{ "rosepine",    "Rose Pine",   "Soft rose on pine.",                                             "#191724", "#ebbcba", "#e0def4", "#ebbcba", "threads", "subtle", true, "top", "left", false, false },
	{ "solarized",   "Solarized",   "Classic dark teal.",                                             "#002b36", "#2aa198", "#93a1a1", "#2aa198", "threads", "subtle", true, "top", "left", false, false },
	{ "monokai",     "Monokai",     "Green on olive.",                                                "#272822", "#a6e22e", "#f8f8f2", "#a6e22e", "threads", "subtle", true, "top", "left", false, false },
	{ "forest",      "Forest",      "Deep green, moss accent.",                                       "#0b1410", "#7bd389", "#e3efe6", "#7bd389", "threads", "subtle", true, "top", "left", false, false },
	{ "terminal",    "Terminal",    "Phosphor green on black.",                                       "#000000", "#33ff33", "#c8ffc8", "#33ff33", "threads", "subtle", true, "top", "left", false, false },
	{ "ember",       "Ember",       "Near-black, orange accent.",                                     "#120c0a", "#ff7a45", "#f3ece8", "#ff7a45", "threads", "subtle", true, "top", "left", false, false },
	{ "crimson",     "Crimson",     "Dark wine, red accent.",                                         "#120508", "#e63946", "#f7e8ea", "#e63946", "threads", "subtle", true, "top", "left", false, false },
	{ "cyberpunk",   "Cyberpunk",   "Neon pink on void.",                                             "#0b0b14", "#ff2a6d", "#e8e8ff", "#ff2a6d", "threads", "subtle", true, "top", "left", false, false },
	{ "synthwave",   "Synthwave",   "Retro violet, hot pink.",                                        "#241b3a", "#ff7edb", "#f4ecff", "#ff7edb", "threads", "subtle", true, "top", "left", false, false },
	{ "coffee",      "Coffee",      "Espresso brown, caramel.",                                       "#1b1512", "#d4a373", "#f1e9e2", "#d4a373", "threads", "subtle", true, "top", "left", false, false },
	{ "sepia",       "Sepia",       "Warm paper.",                                                    "#f3ead8", "#8a5a2b", "#2b2118", "#8a5a2b", "threads", "subtle", true, "top", "left", true,  false },
	{ "lavender",    "Lavender",    "Light lilac, violet accent.",                                    "#f3f0fa", "#6b4fbb", "#221a33", "#6b4fbb", "threads", "subtle", true, "top", "left", true,  false },
	{ "mint",        "Mint",        "Light mint, green accent.",                                      "#eef7f2", "#1f8a5b", "#10261b", "#1f8a5b", "threads", "subtle", true, "top", "left", true,  false },
	{ "peach",       "Peach",       "Light cream, coral accent.",                                     "#fff4ec", "#d9532b", "#33201a", "#d9532b", "threads", "subtle", true, "top", "left", true,  false },
	{ "nordlight",   "Nord Light",  "Snow storm, frost blue.",                                        "#eceff4", "#5e81ac", "#2e3440", "#5e81ac", "threads", "subtle", true, "top", "left", true,  false },
	{ "christmas",   "Christmas",   "Pine green, berry red, falling snow.",                           "#0c1f17", "#e23a3a", "#fbf3e4", "#e23a3a", "threads", "subtle", true, "top", "left", false, false },
	{ "custom",      "Custom",      "Pick your own colours.",                                         "#0b0b10", "#f4f5f6", "#f2f2f2", "#f4f5f6", "threads", "subtle", true, "top", "left", false, false },
};

/*
 * Live sidebar navigation items mirrored 1:1 from web/ui/settings/settings_data.js
 * and web/ui/settings/settings_modal.js, including Firejail and Sync in Agent.
 */
static const csg_settings_nav_desc_t k_settings_live_nav_items[] = {
	/* Preferences */
	{ "general",            "General",            "preferences",    "csg-tab-general",       "settings-nav-item-General",          "general",            CSG_SET_EV_TAB_GENERAL,       false },
	{ "appearance",         "Appearance",         "preferences",    "csg-tab-appearance",    "settings-nav-item-Appearance",       "appearance",         CSG_SET_EV_TAB_APPEARANCE,    false },
	{ "voice",              "Voice",              "preferences",    "csg-tab-voice",         "settings-nav-item-Voice",            "voice",              CSG_SET_EV_TAB_VOICE,         false },
	{ "keyboard_shortcuts", "Keyboard Shortcuts", "preferences",    "csg-tab-shortcuts",     "settings-nav-item-Shortcuts",        "keyboard_shortcuts", CSG_SET_EV_TAB_SHORTCUTS,     false },
	{ "notifications",      "Notifications",      "preferences",    "csg-tab-notifications", "settings-nav-item-Notifications",    "notifications",      CSG_SET_EV_TAB_NOTIFICATIONS, false },
	/* Agent */
	{ "usage",              "Usage",              "agent",          "csg-tab-usage",         "settings-nav-item-Usage",            "usage",              CSG_SET_EV_TAB_USAGE,         false },
	{ "permissions",        "Permissions",        "agent",          "csg-tab-permissions",   "settings-nav-item-Permissions",      "permissions",        CSG_SET_EV_TAB_PERMISSIONS,   false },
	{ "browser",            "Browser",            "agent",          "csg-tab-browser",       "settings-nav-item-Browser",          "browser",            CSG_SET_EV_TAB_BROWSER,       false },
	{ "firejail",           "Firejail",           "agent",          "csg-tab-firejail",      "settings-nav-item-Firejail",         "firejail",           CSG_SET_EV_TAB_FIREJAIL,      false },
	{ "sync",               "Sync",               "agent",          "csg-tab-sync",          "settings-nav-item-Sync",             "sync",               CSG_SET_EV_TAB_SYNC,          false },
	/* Not in Project */
	{ "conversations",      "Conversations",      "not_in_project", "csg-tab-conversations", "settings-nav-item-Conversations",    "conversations",      CSG_SET_EV_TAB_CONVERSATIONS, false },
	/* Footer */
	{ "feedback",           "Give Feedback",      "footer",         "csg-btn-feedback",      "settings-nav-item-Provide Feedback", "conversations",      CSG_SET_EV_TAB_FEEDBACK,      false },
	{ "account",            "Account",            "footer",         "csg-btn-account",       "settings-nav-item-Account",          "account",            CSG_SET_EV_TAB_ACCOUNT,       false },
};

/*
 * Mobile two-level master-detail drill-down header descriptor matching
 * web/ui/settings/settings_modal.js and web/ui/settings/settings_append.css.
 */
static const csg_settings_mobile_header_desc_t k_settings_mobile_header = {
	.breakpoint_px   = 767u,
	.dialog_attr     = "data-mobile-view",
	.view_list       = "list",
	.view_detail     = "detail",
	.bar_id          = "csg-settings-mobile-bar",
	.back_id         = "csg-settings-mobile-back",
	.back_label      = "Settings",
	.title_id        = "csg-settings-mobile-title",
	.close_id        = "csg-settings-mobile-close",
	.swipe_edge_px   = 28u,
	.swipe_dx_px     = 60u,
	.swipe_dy_max_px = 48u,
};

/*
 * Shared Settings card, row, and toggle primitives matching
 * web/ui/settings/settings_append.css and settings_modal.js.
 */
static const csg_settings_primitive_desc_t k_settings_primitives[] = {
	{ "card",        "csg-settings-card",        NULL,     "Rounded bordered card grouping settings rows with hairline dividers." },
	{ "row",         "csg-settings-row",         NULL,     "Horizontal label/description + trailing control row inside a card." },
	{ "switch",      "csg-switch",               "switch", "Boolean toggle button using aria-checked true/false." },
	{ "switch_thumb","csg-switch-thumb",         NULL,     "Sliding thumb span rendered inside a .csg-switch control." },
	{ "status_pill", "csg-settings-status-pill", NULL,     "Inline status badge using data-status connected/key_set/local." },
	{ "this_badge",  "csg-sync-this-badge",      NULL,     "Pill badge marking the current device inside the Sync devices card." },
	{ "select_pill", "csg-select-pill",          NULL,     "Single-line non-wrapping action pill or select button." },
};

/*
 * Five Brave-Sync-style encrypted data categories mirrored from settings_modal.js.
 */
static const csg_settings_sync_category_desc_t k_settings_sync_categories[] = {
	{ "accounts",      "syncCatAccounts",      "Accounts & Keychain",     "Encrypted provider credentials, API keys, and account pool." },
	{ "conversations", "syncCatConversations", "Conversations & History", "Chat threads, pinned items, and archived history." },
	{ "settings",      "syncCatSettings",      "Settings & Appearance",   "Themes, wallpapers, shortcuts, and workspace defaults." },
	{ "firejail",      "syncCatFirejail",      "Firejail Sandboxes",      "Host and remote sandbox profiles and proxy chains." },
	{ "plugins",       "syncCatPlugins",       "Plugins & MCP Servers",   "Installed plugins, extensions, and MCP configurations." },
};

const csg_settings_nav_desc_t *csg_uikit_settings_nav_items(size_t *out_count) {
	if (out_count) {
		*out_count = sizeof(k_settings_live_nav_items) / sizeof(k_settings_live_nav_items[0]);
	}
	return k_settings_live_nav_items;
}

const csg_settings_mobile_header_desc_t *csg_uikit_settings_mobile_header(void) {
	return &k_settings_mobile_header;
}

const csg_settings_primitive_desc_t *csg_uikit_settings_primitives(size_t *out_count) {
	if (out_count) {
		*out_count = sizeof(k_settings_primitives) / sizeof(k_settings_primitives[0]);
	}
	return k_settings_primitives;
}

const csg_settings_sync_category_desc_t *csg_uikit_settings_sync_categories(size_t *out_count) {
	if (out_count) {
		*out_count = sizeof(k_settings_sync_categories) / sizeof(k_settings_sync_categories[0]);
	}
	return k_settings_sync_categories;
}

const csg_uikit_settings_descriptor_t *csg_uikit_settings_get_descriptor(void) {
	return &k_settings_descriptor;
}

const csg_uikit_surface_t *csg_uikit_settings_surface(void) {
	return &k_settings_descriptor.surface;
}

const csg_settings_pane_desc_t *csg_uikit_settings_find_pane(csg_settings_tab_t tab) {
	if ((int)tab < 0 || tab >= CSG_SET_TAB_COUNT) {
		return &k_settings_panes[CSG_SET_TAB_GENERAL];
	}
	return &k_settings_panes[tab];
}

const csg_default_appearance_t *csg_uikit_settings_default_appearance(void) {
	return &k_default_appearance;
}

const csg_theme_preset_desc_t *csg_uikit_settings_theme_presets(size_t *out_count) {
	if (out_count) {
		*out_count = sizeof(k_theme_presets) / sizeof(k_theme_presets[0]);
	}
	return k_theme_presets;
}

const csg_theme_preset_desc_t *csg_uikit_settings_find_theme(const char *name) {
	size_t n = sizeof(k_theme_presets) / sizeof(k_theme_presets[0]);
	if (!name || name[0] == '\0') {
		return &k_theme_presets[36]; /* christmas */
	}
	for (size_t i = 0; i < n; i++) {
		if (strcmp(k_theme_presets[i].name, name) == 0) {
			return &k_theme_presets[i];
		}
	}
	return &k_theme_presets[36]; /* christmas */
}

static void copy_query_bounded(char *dst, size_t cap, const char *src) {
	if (!dst || cap == 0) return;
	if (!src) {
		dst[0] = '\0';
		return;
	}
	size_t i = 0;
	while (src[i] != '\0' && i + 1u < cap) {
		dst[i] = src[i];
		i++;
	}
	dst[i] = '\0';
}

bool csg_uikit_settings_handle_event(
	csg_settings_state_t *state,
	csg_account_store_t  *accounts,
	int64_t               now_sec,
	uint16_t              event_id,
	const char           *payload
) {
	if (!state) {
		return false;
	}

	if (event_id >= CSG_SET_EV_TAB_GENERAL && event_id <= CSG_SET_EV_TAB_SYNC) {
		state->active_tab = (csg_settings_tab_t)(event_id - CSG_SET_EV_TAB_GENERAL);
		return true;
	}

	switch (event_id) {
	case CSG_SET_EV_CLOSE:
		state->open = false;
		return true;

	case CSG_SET_EV_SEARCH_INPUT:
		copy_query_bounded(state->search_query, sizeof(state->search_query), payload);
		return true;

	case CSG_SET_EV_THEME_SYSTEM:
	case CSG_SET_EV_THEME_DARK:
		csg_settings_set_theme(state, CSG_THEME_STOCK_DARK);
		return true;

	case CSG_SET_EV_THEME_LIGHT:
		csg_settings_set_theme(state, CSG_THEME_STOCK_LIGHT);
		return true;

	case CSG_SET_EV_THEME_DARCY_PINK:
		csg_settings_set_theme(state, CSG_THEME_DARCY_PINK);
		return true;

	case CSG_SET_EV_THEME_SNOW:
		csg_settings_set_theme(state, CSG_THEME_SNOW);
		return true;

	case CSG_SET_EV_SEASONAL_TOGGLE:
		state->seasonal_hat_toggle = !state->seasonal_hat_toggle;
		return true;

	case CSG_SET_EV_SNOW_TOGGLE:
		state->snow_over_chatbar = !state->snow_over_chatbar;
		return true;

	case CSG_SET_EV_ACCOUNT_SET_PRIMARY:
#ifndef CSG_WASM
		if (accounts && payload && payload[0] != '\0') {
			return csg_accounts_set_primary(accounts, payload);
		}
#else
		(void)accounts;
		(void)payload;
#endif
		return false;

	case CSG_SET_EV_ACCOUNT_CLAIM_RESET:
#ifndef CSG_WASM
		if (accounts && payload && payload[0] != '\0') {
			const csg_account_t *primary = csg_accounts_select_for_ide(accounts);
			if (!primary) return false;
			return csg_accounts_claim_banked_reset(accounts, primary->id, payload, now_sec);
		}
#else
		(void)accounts;
		(void)now_sec;
		(void)payload;
#endif
		return false;

	case CSG_SET_EV_SYNC_LOW_IDLE:
		state->low_idle_memory_mode = !state->low_idle_memory_mode;
		return true;

	case CSG_SET_EV_SYNC_UDP_PRIMARY:
		state->udp_transport_primary = !state->udp_transport_primary;
		return true;

	/*
	 * CSG_SET_EV_TAB_FIREJAIL (649) and CSG_SET_EV_MOBILE_BACK (650) are handled
	 * by the modal shell / Firejail panel without mutating the 11-tab enum state.
	 */
	default:
		return false;
	}
}

size_t csg_uikit_settings_render_usage_json(
	const csg_account_store_t *accounts,
	int64_t                    now_sec,
	char                      *out_buf,
	size_t                     out_cap
) {
#ifndef CSG_WASM
	return csg_usage_render_json(accounts, now_sec, out_buf, out_cap);
#else
	(void)accounts;
	(void)now_sec;
	if (out_buf && out_cap > 0u) out_buf[0] = '\0';
	return 0u;
#endif
}

size_t csg_uikit_settings_render_usage_html(
	const csg_account_store_t *accounts,
	int64_t                    now_sec,
	char                      *out_buf,
	size_t                     out_cap
) {
#ifndef CSG_WASM
	return csg_usage_render_html(accounts, now_sec, out_buf, out_cap);
#else
	(void)accounts;
	(void)now_sec;
	if (out_buf && out_cap > 0u) out_buf[0] = '\0';
	return 0u;
#endif
}
