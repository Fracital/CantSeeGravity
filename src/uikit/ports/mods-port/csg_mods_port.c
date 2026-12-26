#include "uikit/ports/mods-port/csg_mods_port.h"

#include <ctype.h>
#include <string.h>

/* 15 KNOWN_MODS in exact parity/reverse/asar/dist/customPatches.js:L58-L74 order */
static const csg_mp_mod_desc_t k_known_mods[CSG_MP_MOD_COUNT] = {
	{
		CSG_MP_MOD_ACCOUNT_SWITCHER,
		"accountSwitcher",
		"Antigravity Account Switcher",
		"Work and personal Antigravity account pool with automatic cooldown rotation.",
		59u,
		19209u,
		"languageServer.js:L253,L324; customPatches.js:L1340-L1527 (agy-account:* IPC)",
		"languageServer.startAndMonitorLanguageServer spawnArgs and ~/.gemini stock OAuth token",
		"ipc:agy-account:status,usage,switch,setAutoSwitch,saveLocalProfile",
		true,
		true
	},
	{
		CSG_MP_MOD_NEON_MODEL_LOCK,
		"neonModelLock",
		"Model Lock (Orchestrator / Neon / Helium / Hydrogen + Sonnet)",
		"Lock the model picker to Orchestrator, Gemini Neon/Helium/Hydrogen (Medium/Low), and Claude Sonnet (Medium/Low), defaulting to Gemini Neon (Medium).",
		60u,
		19214u,
		"customPatches.js:L3116-L3215 (applyLivePatchInner -> live.js); live.css:L7634",
		"Renderer model-selector-trigger default model selection and picker filter",
		"live.js:neonModelLock",
		true,
		false
	},
	{
		CSG_MP_MOD_DARCY_IDENTITY,
		"darcyIdentity",
		"Darcy Reed Profile Bar",
		"Show Darcy Reed Ultra in the bottom-left sidebar and mask native greetings.",
		61u,
		19219u,
		"customPatches.js:L1523 (agy-account:getIdentity); live.js:L19435,L20865; live.css:L6106",
		"Stock account profile badge, sidebar identity header, and native greetings",
		"ipc:agy-account:getIdentity",
		true,
		false
	},
	{
		CSG_MP_MOD_CUSTOM_THEME,
		"customTheme",
		"Themes & Frosted Glass",
		"Custom color themes, frosted glass surfaces, and WebGL/canvas background shaders.",
		62u,
		19224u,
		"customPatches.js:L3149-L3186 (insertCSS live.css + backgrounds.js); live.js:L19366",
		"Root :root CSS variables, body[data-agy-theme], and .surface-composer background",
		"live.css + backgrounds.js + agy.savedBgBeforeDisable.v1",
		true,
		false
	},
	{
		CSG_MP_MOD_SNOW_EFFECT,
		"snowEffect",
		"Holiday Snow & Frost",
		"Animated snow particles and composer frost cap.",
		63u,
		19229u,
		"live.css:L2107-L2150; live.js:L19350 (agy-mod-snow-style); main.js:L14542,L20745-L20767",
		"Stock jetski.seasonalTouches.enabled and holiday-snow-overlay/holiday-frost-overlay display",
		"style#agy-mod-snow-style",
		true,
		false
	},
	{
		CSG_MP_MOD_ONBOARDING_BYPASS,
		"onboardingBypass",
		"Onboarding & Popup Bypass",
		"Skip Antigravity welcome/auth loops and auto-accept safe workspace prompts.",
		64u,
		19234u,
		"main.js:L434 (registerMainStorage); remote/hostStores.js:L77,L172; customPatches.js:L852-L899",
		"StorageManager keys agy.onboarding.welcomeModalSeen, cloudResourceDisclosureSeen, workflows.deprecation_banner_dismissed, ide-install-wizard-shown, lastLoginIsGcpTos",
		"customPatches.syncOnboardingStorageEverywhere",
		true,
		true
	},
	{
		CSG_MP_MOD_INSTANT_SETTINGS,
		"instantSettings",
		"Instant Settings Injection",
		"Inject Settings tabs, Appearance, and profile UI immediately without idle delay.",
		65u,
		19239u,
		"customPatches.js:L3188-L3215 (live.js + cosUi.js); live.css:L2477-L2651",
		"Stock /settings route hydration and Settings modal tab injection",
		"live.js + cosUi.js",
		true,
		false
	},
	{
		CSG_MP_MOD_MULTI_MONITOR,
		"multiMonitor",
		"Multi-Monitor Bridge",
		"Bridge two taskbar-aware windows across monitors with live active/inactive chat rearrangement.",
		66u,
		19244u,
		"customPatches.js:L53,L683-L775,L1751-L1794 (agy-multimonitor:* IPC), L3269,L3354",
		"utils.createWindow single-hub BrowserWindow lifecycle and windowState bounds",
		"ipc:agy-multimonitor:get-state,set-enabled,update-config,swap,resnap,pin,move,rebalance",
		true,
		false
	},
	{
		CSG_MP_MOD_BROWSER_TAB_BAR,
		"browserTabBar",
		"Browser Tab Bar & Repositionable Sidebar",
		"Google-style top/bottom/left/right tab strip with folder groups, pinned tabs, drag reorder, and right-click menu.",
		67u,
		19249u,
		"customPatches.js:L3293 (tabStrip.js watcher); live.js:L19453; live.css:L4644-L5590",
		"Stock top pane titlebar and native left sidebar conversation list layout",
		"window.__agyTabStrip",
		true,
		false
	},
	{
		CSG_MP_MOD_TAB_AUTOCOMPLETE,
		"tabAutocomplete",
		"Tab Autocomplete",
		"Inline ghost-text completion in the chat composer (Tab to accept, Alt+Right for next word).",
		68u,
		19254u,
		"customPatches.js:L3294 (tabAutocomplete.js watcher); live.css:L6955",
		"Composer lexical textarea Tab and Alt+Right keydown handlers",
		"tabAutocomplete.js",
		true,
		false
	},
	{
		CSG_MP_MOD_PERSONA_MOD,
		"personaMod",
		"Persona Mod & MiniMax Account",
		"Load estro.help personas and speak to agents via MiniMax Code OAuth (MiniMax M4) or native agent.",
		69u,
		19259u,
		"customPatches.js:L132-L173 (stripPersonaCustomModels), L1431,L1649 (/_agy/persona/), L3208",
		"~/.gemini/antigravity/antigravity_state.pbtxt custom_models_config and model picker rows",
		"http:/_agy/persona/* + window.__agyPersonaProxyBase",
		true,
		true
	},
	{
		CSG_MP_MOD_MODEL_FALLBACK,
		"modelFallback",
		"Cross-Provider Fallback & Auto-Routing",
		"Automatically route 429/refused requests to other providers (Kali, MiniMax, OpenCode). Off by default so selected models stay selected.",
		70u,
		19264u,
		"customPatches.js:L1886-L1898 (accountProxy.js); L3018-L3048 (prepareLanguageServerSpawn); live.js:L19489,L19508",
		"Cloud Code upstream model dispatch on HTTP 429/503 errors",
		"http:/_agy/fallback + config.fallback.enabled",
		false,
		false
	},
	{
		CSG_MP_MOD_ORCHESTRATOR_QUOTA_FALLBACK,
		"orchestratorQuotaFallback",
		"Auto-fallback on quota exhausted",
		"Automatically respawn quota-exhausted (429 / RESOURCE_EXHAUSTED) subagents on the next healthy model with the same task brief.",
		71u,
		19269u,
		"customPatches.js:L1376 (agy-account:usage), L1409 (agy-account:setAutoSwitch); live.js:L19515",
		"Orchestrator model quota check and subagent respawn policy",
		"http:/_agy/orchestrator/quota-cooldowns",
		true,
		false
	},
	{
		CSG_MP_MOD_TOKENMAXXING,
		"tokenmaxxing",
		"Tokenmaxxing Usage Sync",
		"Report Antigravity, MiniMax, and Kali underlying model token usage to tokenmaxxing.sh.",
		72u,
		19274u,
		"customPatches.js:L1651 (/_agy/tokenmaxxing/ -> /account/tokenmaxxing/); live.js:L25161-L25325",
		"Default Cloud Code proxy usage accounting and OAuth account panel",
		"http:/_agy/tokenmaxxing/state,sync,accounts/active,accounts/remove,logout",
		true,
		false
	},
	{
		CSG_MP_MOD_VOICE_AGENT,
		"voiceAgent",
		"Hey Agent (Local Voice)",
		"Local wake-word ('Hey Agent') dictation, voice commands, and Kokoro TTS via companion.",
		73u,
		19279u,
		"customPatches.js:L3297 (voiceAgentUi.js watcher); live.css:L2393,L7061",
		"Composer voice-live-pill and mic button audio capture pipeline",
		"voiceAgentUi.js",
		true,
		false
	}
};

/* All 12 ASAR hook call sites across the 5 Electron dist files */
static const csg_mp_asar_hook_site_t k_asar_hooks[CSG_MP_ASAR_HOOK_COUNT] = {
	{
		"parity/reverse/asar/dist/main.js",
		434u,
		"agy-main-storage",
		"registerMainStorage",
		"Registers StorageManager and runs syncOnboardingStorageToStore when patches are enabled"
	},
	{
		"parity/reverse/asar/dist/main.js",
		610u,
		"agy-main-patches",
		"attachMainPatches",
		"Starts accountProxy/syncHub/IPC or calls restoreStockAuthOnce() when patches disabled"
	},
	{
		"parity/reverse/asar/dist/main.js",
		820u,
		"agy-tray-toggle",
		"registerTrayRuntime, toggleTray, buildTrayActions",
		"Hooks Electron system tray runtime and dynamic tray menu actions"
	},
	{
		"parity/reverse/asar/dist/languageServer.js",
		253u,
		"agy-ls-proxy-init",
		"attachMainPatches",
		"Ensures proxy and stock-auth standdown are initialized before LS spawn"
	},
	{
		"parity/reverse/asar/dist/languageServer.js",
		324u,
		"agy-ls-proxy",
		"prepareLanguageServerSpawn",
		"Injects GOMEMLIMIT=12GiB/GOGC=50 and rewrites LS spawnArgs for accountProxy"
	},
	{
		"parity/reverse/asar/dist/utils.js",
		1386u,
		"agy-custom-patches",
		"attachHubPatches",
		"Attaches live.css/backgrounds.js/cosUi.js/live.js injector and fs.watch to hub BrowserWindow"
	},
	{
		"parity/reverse/asar/dist/utils.js",
		1406u,
		"agy-resume-url",
		"getLastLocalHubPath",
		"Resumes last safe local hub path (non-onboarding) when reopening window"
	},
	{
		"parity/reverse/asar/dist/remote/hostStores.js",
		77u,
		"AGY_HOST_STORES_HOOK",
		"registerHostStores",
		"Registers remote SSH host storage map for cross-host sync and onboarding suppression"
	},
	{
		"parity/reverse/asar/dist/remote/hostStores.js",
		172u,
		"onHostStoreWrite",
		"onHostStoreWrite",
		"Pushes synced storage keys to remote hub with 2500ms echo suppression"
	},
	{
		"parity/reverse/asar/dist/remote/remoteManager.js",
		823u,
		"AGY_REMOTE_MANAGER_HOOK",
		"onRemoteConnected",
		"Connects remote sync client and account bundle sync on SSH session ready (also L828)"
	},
	{
		"parity/reverse/asar/dist/remote/remoteManager.js",
		1030u,
		"onRemoteConnected",
		"onRemoteConnected",
		"Binds newly opened SSH BrowserWindow to remote sync client and debug error cache"
	},
	{
		"parity/reverse/asar/dist/remote/remoteManager.js",
		1166u,
		"onRemoteDisconnected",
		"onRemoteDisconnected",
		"Cleans up remote sync client, timers, and debug error cache on disconnect/dispose (also L1527)"
	}
};

/* All 14 stock seasonal touch row and holiday DOM anchors */
static const csg_mp_seasonal_anchor_t k_seasonal_anchors[CSG_MP_SEASONAL_COUNT] = {
	{
		"seasonal-touches-setting-row",
		"parity/reverse/bundles/main.js",
		14542u,
		0.0f, 0.0f, 0.0f, 0.0f,
		"Stock Appearance setting row bound to jetski.seasonalTouches.enabled (default true)"
	},
	{
		"holiday-hat-button",
		"parity/dom/controls.json",
		782u,
		656.0f, 818.0f, 70.0f, 54.0f,
		"Holiday gift trigger button above composer (70x54 at 656,818)"
	},
	{
		"holiday-hat-close-button",
		"parity/dom/controls.json",
		793u,
		1382.0f, 858.0f, 20.0f, 20.0f,
		"Hide holiday hat close button inside card (20x20 at 1382,858)"
	},
	{
		"holiday-hat-blog-link",
		"parity/reverse/bundles/main.js",
		20711u,
		0.0f, 0.0f, 0.0f, 0.0f,
		"External HTTPS holiday blog link inside hat card"
	},
	{
		"holiday-hat-card-wrapper",
		"parity/reverse/bundles/main.js",
		20713u,
		0.0f, 0.0f, 0.0f, 0.0f,
		"Animated region wrapper (460ms cubic-bezier(0.22,1,0.36,1), data-open)"
	},
	{
		"holiday-hat-card",
		"parity/reverse/bundles/main.js",
		20714u,
		0.0f, 0.0f, 0.0f, 0.0f,
		"Rounded top card (padding 14px 16px 19px)"
	},
	{
		"holiday-hat-title",
		"parity/reverse/bundles/main.js",
		20715u,
		0.0f, 0.0f, 0.0f, 0.0f,
		"Card heading text (swaps on celebrated state)"
	},
	{
		"holiday-hat-subtitle",
		"parity/reverse/bundles/main.js",
		20715u,
		0.0f, 0.0f, 0.0f, 0.0f,
		"Card subtitle text (swaps on celebrated state)"
	},
	{
		"holiday-hat-celebrate-button",
		"parity/reverse/bundles/main.js",
		20716u,
		0.0f, 0.0f, 0.0f, 0.0f,
		"Primary celebrate action button triggering party burst"
	},
	{
		"holiday-hat-party-burst",
		"parity/reverse/bundles/main.js",
		20719u,
		0.0f, 0.0f, 0.0f, 0.0f,
		"Emoji particle burst container"
	},
	{
		"holiday-hat-hide-menu-item",
		"parity/reverse/bundles/main.js",
		20727u,
		0.0f, 0.0f, 0.0f, 0.0f,
		"Context menu item to dismiss holiday hat permanently (holidayHatDismissed)"
	},
	{
		"holiday-frost-overlay",
		"parity/reverse/bundles/main.js",
		20745u,
		656.0f, 833.0f, 766.0f, 116.0f,
		"Frost fern canvas overlay on composer (hidden when snowEffect mod is off)"
	},
	{
		"holiday-snow-overlay",
		"parity/reverse/bundles/main.js",
		20766u,
		639.0f, 732.0f, 800.0f, 124.0f,
		"Snowdrift and flake canvas overlay above composer (hidden when snowEffect mod is off)"
	},
	{
		"holiday-snow-ridge-hit",
		"parity/reverse/bundles/main.js",
		20766u,
		0.0f, 0.0f, 0.0f, 0.0f,
		"Interactive hit target along snowdrift ridge for dismiss menu"
	}
};

/* Four Kali / Security Tooling surfaces clearly separated as OURS (DESIGN) */
static const csg_mp_kali_surface_t k_kali_surfaces[CSG_MP_KALI_COUNT] = {
	{
		"kali-security-0001",
		"Security Audit Command Routing",
		"OURS (DESIGN)",
		"src/adapter/csg_tool_adapter.h",
		"Routes canonical csg_generic_tool_id_t calls across all 7 real providers; not a stock Antigravity feature.",
		false
	},
	{
		"kali-security-0002",
		"Authorized Target Scope Verification Gate",
		"OURS (DESIGN)",
		"src/net/csg_transport.h",
		"Fail-closed pre-execution scope allowlist gate bound to csg_transport; not a stock Antigravity feature.",
		false
	},
	{
		"kali-security-0003",
		"Security Tool Output Panel & Diff Viewer",
		"OURS (DESIGN)",
		"src/ide/csg_ide.h",
		"Structured review output and unified diff panel in CSG_PANEL_REVIEW / CSG_PANEL_TERMINAL; not a stock Antigravity feature.",
		false
	},
	{
		"kali-security-0004",
		"Isolated Security Scan Execution Sandbox",
		"OURS (DESIGN)",
		"src/providers/csg_harness.h",
		"Deterministic session UUID and environment isolation via csg_harness_env_t; not a stock Antigravity feature.",
		false
	}
};

/* Static-const VDOM surface descriptor mirrored 1:1 in web/ui/ports/mods-port/mods_port.js */
static const csg_uikit_node_t k_surface_nodes[30] = {
	{ CSG_MP_NODE_ROOT,            0u,                         "main",    "mods-port-root",               "csg-mp-root",              "Mods Port",                    0.0f,   0.0f, 1829.0f, 983.0f, 0u,                          0u },
	{ CSG_MP_NODE_HEADER,          CSG_MP_NODE_ROOT,           "header",  "mods-port-header",             "csg-mp-header",            "",                             0.0f,   0.0f, 1829.0f,  56.0f, 0u,                          0u },
	{ CSG_MP_NODE_TITLE,           CSG_MP_NODE_HEADER,         "h1",      "mods-port-title",              "csg-mp-title",             "Mods 1:1 Port & Stock Gate",  20.0f,  14.0f,  360.0f,  28.0f, 0u,                          0u },
	{ CSG_MP_NODE_GATE_BADGE,      CSG_MP_NODE_HEADER,         "span",    "mods-port-gate-badge",         "csg-mp-badge",             "PATCHES ACTIVE",            1000.0f,  16.0f,  180.0f,  24.0f, 0u,                          0u },
	{ CSG_MP_NODE_STOCK_RESTORE,   CSG_MP_NODE_HEADER,         "button",  "mods-port-restore-auth",       "csg-mp-btn",               "Restore Stock Auth",        1190.0f,  14.0f,  160.0f,  28.0f, CSG_MP_EV_RESTORE_AUTH,      (1u << 1) },
	{ CSG_MP_NODE_GATE_TOGGLE_BTN, CSG_MP_NODE_HEADER,         "button",  "mods-port-gate-toggle",        "csg-mp-btn",               "Toggle Patches Gate",       1360.0f,  14.0f,  150.0f,  28.0f, CSG_MP_EV_TOGGLE_GATE,       (1u << 1) },
	{ CSG_MP_NODE_RESET_STOCK_BTN, CSG_MP_NODE_HEADER,         "button",  "mods-port-reset-stock",        "csg-mp-btn csg-mp-danger", "Reset to Stock",            1520.0f,  14.0f,  139.0f,  28.0f, CSG_MP_EV_RESET_TO_STOCK,    (1u << 1) },
	{ CSG_MP_NODE_TABS,            CSG_MP_NODE_ROOT,           "nav",     "mods-port-tabs",               "csg-mp-tabs",              "",                             0.0f,  56.0f, 1829.0f,  40.0f, 0u,                          0u },
	{ CSG_MP_NODE_TAB_MODS,        CSG_MP_NODE_TABS,           "button",  "mods-port-tab-mods",           "csg-mp-tab",               "KNOWN_MODS (15)",             20.0f,  60.0f,  160.0f,  32.0f, CSG_MP_EV_TAB_MODS,          (1u << 1) },
	{ CSG_MP_NODE_TAB_HOOKS,       CSG_MP_NODE_TABS,           "button",  "mods-port-tab-hooks",          "csg-mp-tab",               "ASAR Hooks (12)",            188.0f,  60.0f,  160.0f,  32.0f, CSG_MP_EV_TAB_HOOKS,         (1u << 1) },
	{ CSG_MP_NODE_TAB_SEASONAL,    CSG_MP_NODE_TABS,           "button",  "mods-port-tab-seasonal",       "csg-mp-tab",               "Stock Seasonal (14)",        356.0f,  60.0f,  176.0f,  32.0f, CSG_MP_EV_TAB_SEASONAL,      (1u << 1) },
	{ CSG_MP_NODE_TAB_KALI,        CSG_MP_NODE_TABS,           "button",  "mods-port-tab-kali",           "csg-mp-tab",               "Kali / Security (OURS)",     540.0f,  60.0f,  196.0f,  32.0f, CSG_MP_EV_TAB_KALI,          (1u << 1) },
	{ CSG_MP_NODE_MODS_LIST,       CSG_MP_NODE_ROOT,           "section", "mods-port-mods-list",          "csg-mp-panel",             "",                            20.0f, 108.0f, 1789.0f, 440.0f, CSG_MP_EV_TOGGLE_MOD,        (1u << 1) },
	{ CSG_MP_NODE_HOOKS_TABLE,     CSG_MP_NODE_ROOT,           "section", "mods-port-hooks-table",        "csg-mp-panel",             "",                            20.0f, 108.0f, 1789.0f, 440.0f, 0u,                          0u },
	{ CSG_MP_NODE_SEASONAL_ROW,    CSG_MP_NODE_ROOT,           "div",     "seasonal-touches-setting-row", "csg-mp-seasonal-row",      "jetski.seasonalTouches",      20.0f, 560.0f,  600.0f,  44.0f, CSG_MP_EV_SEASONAL_TOGGLE,   (1u << 1) },
	{ CSG_MP_NODE_HOLIDAY_HAT_BTN, CSG_MP_NODE_ROOT,           "button",  "holiday-hat-button",           "csg-mp-holiday-btn",       "Holiday gift",               656.0f, 818.0f,   70.0f,  54.0f, CSG_MP_EV_HOLIDAY_GIFT,      (1u << 1) },
	{ CSG_MP_NODE_HOLIDAY_CLOSE,   CSG_MP_NODE_ROOT,           "button",  "holiday-hat-close-button",     "csg-mp-holiday-close",     "Hide holiday hat",          1382.0f, 858.0f,   20.0f,  20.0f, CSG_MP_EV_HOLIDAY_HIDE,      (1u << 1) },
	{ CSG_MP_NODE_HOLIDAY_WRAPPER, CSG_MP_NODE_ROOT,           "div",     "holiday-hat-card-wrapper",     "csg-mp-holiday-wrapper",   "",                           656.0f, 620.0f,  420.0f, 100.0f, 0u,                          0u },
	{ CSG_MP_NODE_HOLIDAY_CARD,    CSG_MP_NODE_HOLIDAY_WRAPPER,"div",     "holiday-hat-card",             "csg-mp-holiday-card",      "",                           656.0f, 620.0f,  420.0f, 100.0f, 0u,                          0u },
	{ CSG_MP_NODE_HOLIDAY_TITLE,   CSG_MP_NODE_HOLIDAY_CARD,   "div",     "holiday-hat-title",            "csg-mp-holiday-title",     "Holiday Hat Card",           672.0f, 632.0f,  300.0f,  20.0f, 0u,                          0u },
	{ CSG_MP_NODE_HOLIDAY_SUB,     CSG_MP_NODE_HOLIDAY_CARD,   "div",     "holiday-hat-subtitle",         "csg-mp-holiday-sub",       "Dismissed: no",              672.0f, 656.0f,  300.0f,  18.0f, 0u,                          0u },
	{ CSG_MP_NODE_HOLIDAY_CELEB,   CSG_MP_NODE_HOLIDAY_CARD,   "button",  "holiday-hat-celebrate-button", "csg-mp-btn",               "Celebrate",                  672.0f, 684.0f,  100.0f,  24.0f, 0u,                          0u },
	{ CSG_MP_NODE_HOLIDAY_BLOG,    CSG_MP_NODE_HOLIDAY_CARD,   "a",       "holiday-hat-blog-link",        "csg-mp-holiday-link",      "Blog",                       784.0f, 684.0f,   60.0f,  24.0f, 0u,                          0u },
	{ CSG_MP_NODE_HOLIDAY_BURST,   CSG_MP_NODE_HOLIDAY_CARD,   "div",     "holiday-hat-party-burst",      "csg-mp-holiday-burst",     "",                           656.0f, 620.0f,   10.0f,  10.0f, 0u,                          0u },
	{ CSG_MP_NODE_HOLIDAY_SNOW,    CSG_MP_NODE_ROOT,           "div",     "holiday-snow-overlay",         "holiday-snow-overlay",     "",                           639.0f, 732.0f,  800.0f, 124.0f, 0u,                          0u },
	{ CSG_MP_NODE_HOLIDAY_RIDGE,   CSG_MP_NODE_HOLIDAY_SNOW,   "div",     "holiday-snow-ridge-hit",       "csg-mp-holiday-ridge",     "",                           639.0f, 732.0f,  800.0f,   8.0f, 0u,                          0u },
	{ CSG_MP_NODE_HOLIDAY_FROST,   CSG_MP_NODE_ROOT,           "div",     "holiday-frost-overlay",        "holiday-frost-overlay",    "",                           656.0f, 833.0f,  766.0f, 116.0f, 0u,                          0u },
	{ CSG_MP_NODE_KALI_SECTION,    CSG_MP_NODE_ROOT,           "section", "mods-port-kali-section",       "csg-mp-kali-section",      "Kali / Security Surfaces",    20.0f, 620.0f,  600.0f, 320.0f, 0u,                          0u },
	{ CSG_MP_NODE_KALI_BADGE,      CSG_MP_NODE_KALI_SECTION,   "span",    "mods-port-kali-origin",        "csg-mp-ours-badge",        "OURS (DESIGN)",              460.0f, 632.0f,  140.0f,  22.0f, 0u,                          0u },
	{ CSG_MP_NODE_KALI_SCOPE_BTN,  CSG_MP_NODE_KALI_SECTION,   "button",  "mods-port-kali-verify",        "csg-mp-btn",               "Verify Scope",                36.0f, 888.0f,  130.0f,  28.0f, CSG_MP_EV_KALI_VERIFY_SCOPE, (1u << 1) }
};

static const csg_uikit_token_t k_surface_tokens[10] = {
	{ "--background",       "#070708" },
	{ "--card",             "#131317" },
	{ "--foreground",       "#ffffff" },
	{ "--muted-foreground", "#87888f" },
	{ "--border",           "rgb(255 255 255 / 0.06)" },
	{ "--primary",          "#2f71e3" },
	{ "--destructive",      "#e23a3a" },
	{ "--ours-badge-bg",    "#2a1d0f" },
	{ "--ours-badge-fg",    "#f59e0b" },
	{ "--stock-badge-fg",   "#22c55e" }
};

static const csg_uikit_event_binding_t k_surface_events[12] = {
	{ CSG_MP_EV_TOGGLE_GATE,       "click", "mods-port:toggle-gate" },
	{ CSG_MP_EV_TOGGLE_MOD,        "click", "mods-port:toggle-mod" },
	{ CSG_MP_EV_RESET_TO_STOCK,    "click", "mods-port:reset-to-stock" },
	{ CSG_MP_EV_RESTORE_AUTH,      "click", "mods-port:restore-stock-auth" },
	{ CSG_MP_EV_TAB_MODS,          "click", "mods-port:tab-mods" },
	{ CSG_MP_EV_TAB_HOOKS,         "click", "mods-port:tab-hooks" },
	{ CSG_MP_EV_TAB_SEASONAL,      "click", "mods-port:tab-seasonal" },
	{ CSG_MP_EV_TAB_KALI,          "click", "mods-port:tab-kali" },
	{ CSG_MP_EV_SEASONAL_TOGGLE,   "click", "mods-port:seasonal-toggle" },
	{ CSG_MP_EV_HOLIDAY_GIFT,      "click", "mods-port:holiday-gift" },
	{ CSG_MP_EV_HOLIDAY_HIDE,      "click", "mods-port:holiday-hide" },
	{ CSG_MP_EV_KALI_VERIFY_SCOPE, "click", "mods-port:kali-verify-scope" }
};

static const csg_uikit_surface_t k_surface = {
	"mods-port",
	k_surface_nodes,
	sizeof(k_surface_nodes) / sizeof(k_surface_nodes[0]),
	k_surface_tokens,
	sizeof(k_surface_tokens) / sizeof(k_surface_tokens[0]),
	k_surface_events,
	sizeof(k_surface_events) / sizeof(k_surface_events[0])
};

/* Process-cached patches gate (mirrors patchesGateCache in customPatches.js:L96) */
static bool                 g_gate_cached = false;
static csg_mp_gate_result_t g_gate_cache  = { false, CSG_MP_GATE_ENABLED, "" };

const csg_uikit_surface_t *csg_mods_port_surface(void) {
	return &k_surface;
}

const csg_mp_mod_desc_t *csg_mods_port_known_mods(size_t *out_count) {
	if (out_count) *out_count = CSG_MP_MOD_COUNT;
	return k_known_mods;
}

const csg_mp_mod_desc_t *csg_mods_port_find_mod(const char *key) {
	size_t i;
	if (!key || !key[0]) return NULL;
	for (i = 0u; i < CSG_MP_MOD_COUNT; ++i) {
		if (strcmp(k_known_mods[i].key, key) == 0) {
			return &k_known_mods[i];
		}
	}
	return NULL;
}

const csg_mp_asar_hook_site_t *csg_mods_port_asar_hooks(size_t *out_count) {
	if (out_count) *out_count = CSG_MP_ASAR_HOOK_COUNT;
	return k_asar_hooks;
}

const csg_mp_seasonal_anchor_t *csg_mods_port_seasonal_anchors(size_t *out_count) {
	if (out_count) *out_count = CSG_MP_SEASONAL_COUNT;
	return k_seasonal_anchors;
}

const csg_mp_kali_surface_t *csg_mods_port_kali_surfaces(size_t *out_count) {
	if (out_count) *out_count = CSG_MP_KALI_COUNT;
	return k_kali_surfaces;
}

static bool str_trimmed_eq(const char *s, const char *lit) {
	size_t len;
	size_t lit_len;
	if (!s) return false;
	while (*s && isspace((unsigned char)*s)) ++s;
	len = strlen(s);
	while (len > 0u && isspace((unsigned char)s[len - 1u])) --len;
	lit_len = strlen(lit);
	return len == lit_len && memcmp(s, lit, lit_len) == 0;
}

csg_mp_gate_result_t csg_mods_gate_eval(const csg_mp_gate_input_t *in) {
	csg_mp_gate_result_t out;
	const uint32_t all_mods_mask = (1u << CSG_MP_MOD_COUNT) - 1u;

	out.disabled    = false;
	out.reason_code = CSG_MP_GATE_ENABLED;
	out.reason      = "";

	if (!in) return out;

	if (str_trimmed_eq(in->env_agy_patches_disabled, "1")) {
		out.disabled    = true;
		out.reason_code = CSG_MP_GATE_DISABLED_ENV;
		out.reason      = "AGY_PATCHES_DISABLED=1";
		return out;
	}
	if (str_trimmed_eq(in->env_agy_patches_disabled, "0")) {
		return out;
	}

	if (in->has_config) {
		if (!in->patches_enabled) {
			out.disabled    = true;
			out.reason_code = CSG_MP_GATE_DISABLED_CONFIG_FLAG;
			out.reason      = "patchesEnabled is false";
			return out;
		}
		if (in->has_mods_object && ((in->explicit_false_mask & all_mods_mask) == all_mods_mask)) {
			out.disabled    = true;
			out.reason_code = CSG_MP_GATE_DISABLED_ALL_MODS_OFF;
			out.reason      = "all mods are off";
			return out;
		}
	}
	return out;
}

csg_mp_gate_result_t csg_mods_gate_get(const csg_mp_gate_input_t *in) {
	if (!g_gate_cached) {
		g_gate_cache  = csg_mods_gate_eval(in);
		g_gate_cached = true;
	}
	return g_gate_cache;
}

bool csg_mods_is_patches_disabled(const csg_mp_gate_input_t *in) {
	return csg_mods_gate_get(in).disabled;
}

void csg_mods_gate_reset(void) {
	g_gate_cached            = false;
	g_gate_cache.disabled    = false;
	g_gate_cache.reason_code = CSG_MP_GATE_ENABLED;
	g_gate_cache.reason      = "";
}

static bool contains_ci_token(const char *hay, size_t hay_len, const char *needle) {
	size_t nlen = strlen(needle);
	size_t i;
	size_t j;
	if (nlen == 0u || hay_len < nlen) return false;
	for (i = 0u; i + nlen <= hay_len; ++i) {
		for (j = 0u; j < nlen; ++j) {
			if (tolower((unsigned char)hay[i + j]) != tolower((unsigned char)needle[j])) {
				break;
			}
		}
		if (j == nlen) return true;
	}
	return false;
}

bool csg_mods_strip_persona_custom_models(
	const char *pbtxt,
	char       *out_buf,
	size_t      out_cap,
	size_t     *out_len
) {
	const char *p;
	const char *start = NULL;
	const char *brace = NULL;
	size_t      total_len;
	size_t      start_idx;
	size_t      i;
	size_t      end_idx;
	size_t      prefix_len;
	size_t      suffix_len;
	int         depth;
	bool        in_str;

	if (!pbtxt || !out_buf || out_cap == 0u) return false;
	total_len = strlen(pbtxt);

	/* Match /^custom_models_config:\s*\{/m */
	p = pbtxt;
	while (*p) {
		const char *line_start = p;
		if (strncmp(line_start, "custom_models_config:", 21u) == 0) {
			const char *q = line_start + 21u;
			while (*q && (*q == ' ' || *q == '\t' || *q == '\r' || *q == '\n')) ++q;
			if (*q == '{') {
				start = line_start;
				brace = q;
				break;
			}
		}
		while (*p && *p != '\n') ++p;
		if (*p == '\n') ++p;
	}
	if (!start || !brace) return false;

	start_idx = (size_t)(start - pbtxt);
	i         = (size_t)(brace - pbtxt) + 1u;
	depth     = 1;
	in_str    = false;

	for (; i < total_len && depth > 0; ++i) {
		char c = pbtxt[i];
		if (in_str) {
			if (c == '\\') {
				if (i + 1u < total_len) ++i;
			} else if (c == '"') {
				in_str = false;
			}
			continue;
		}
		if (c == '"') {
			in_str = true;
		} else if (c == '{') {
			depth += 1;
		} else if (c == '}') {
			depth -= 1;
		}
	}
	if (depth != 0) return false;

	/* Only strip if block references persona: or minimax (case-insensitive) */
	if (!contains_ci_token(pbtxt + start_idx, i - start_idx, "persona:") &&
	    !contains_ci_token(pbtxt + start_idx, i - start_idx, "minimax")) {
		return false;
	}

	end_idx = i;
	if (end_idx < total_len && pbtxt[end_idx] == '\r') end_idx += 1u;
	if (end_idx < total_len && pbtxt[end_idx] == '\n') end_idx += 1u;

	prefix_len = start_idx;
	suffix_len = total_len - end_idx;
	if (prefix_len + suffix_len + 1u > out_cap) return false;

	if (prefix_len > 0u) memcpy(out_buf, pbtxt, prefix_len);
	if (suffix_len > 0u) memcpy(out_buf + prefix_len, pbtxt + end_idx, suffix_len);
	out_buf[prefix_len + suffix_len] = '\0';
	if (out_len) *out_len = prefix_len + suffix_len;
	return true;
}

bool csg_mods_restore_stock_auth_once(
	csg_mp_stock_restore_state_t *st,
	const char                   *pbtxt_in,
	char                         *pbtxt_out,
	size_t                        pbtxt_cap,
	size_t                       *pbtxt_out_len,
	csg_mp_restore_token_fn       restore_token_cb,
	void                         *cb_ctx
) {
	if (!st) return false;
	if (st->restored) return false;

	st->restored   = true;
	st->call_count += 1u;
	st->pbtxt_scrubbed = false;
	st->session_token_restored = false;

	if (pbtxt_in && pbtxt_out && pbtxt_cap > 0u) {
		st->pbtxt_scrubbed = csg_mods_strip_persona_custom_models(
			pbtxt_in, pbtxt_out, pbtxt_cap, pbtxt_out_len
		);
	}
	if (restore_token_cb) {
		st->session_token_restored = restore_token_cb(cb_ctx);
	}
	return true;
}

static bool copy_trimmed_nonempty(char *dst, size_t cap, const char *src) {
	size_t len;
	if (!src || !dst || cap == 0u) return false;
	while (*src && isspace((unsigned char)*src)) ++src;
	len = strlen(src);
	while (len > 0u && isspace((unsigned char)src[len - 1u])) --len;
	if (len == 0u) return false;
	if (len >= cap) len = cap - 1u;
	memcpy(dst, src, len);
	dst[len] = '\0';
	return true;
}

void csg_mods_apply_ls_go_env(
	csg_mp_go_env_t *env_io,
	const char      *fallback_gomemlimit,
	const char      *fallback_gogc
) {
	char tmp[64];
	if (!env_io) return;

	if (copy_trimmed_nonempty(tmp, sizeof(tmp), env_io->gomemlimit)) {
		memcpy(env_io->gomemlimit, tmp, sizeof(env_io->gomemlimit));
	} else if (copy_trimmed_nonempty(tmp, sizeof(tmp), fallback_gomemlimit)) {
		memcpy(env_io->gomemlimit, tmp, sizeof(env_io->gomemlimit));
	} else {
		(void)copy_trimmed_nonempty(env_io->gomemlimit, sizeof(env_io->gomemlimit), CSG_MP_DEFAULT_GOMEMLIMIT);
	}

	if (copy_trimmed_nonempty(tmp, sizeof(env_io->gogc), env_io->gogc)) {
		memcpy(env_io->gogc, tmp, sizeof(env_io->gogc));
	} else if (copy_trimmed_nonempty(tmp, sizeof(env_io->gogc), fallback_gogc)) {
		memcpy(env_io->gogc, tmp, sizeof(env_io->gogc));
	} else {
		(void)copy_trimmed_nonempty(env_io->gogc, sizeof(env_io->gogc), CSG_MP_DEFAULT_GOGC);
	}
}

void csg_mods_build_onboarding_patch(
	csg_mp_onboarding_patch_t *out,
	const char                *active_email,
	bool                       existing_is_gcp_tos_true,
	bool                       existing_has_run_in_bg
) {
	if (!out) return;
	out->welcome_modal_seen              = "true";
	out->cloud_resource_disclosure_seen  = "true";
	out->workflows_deprecation_dismissed = "true";
	out->ide_install_wizard_shown        = "true";
	out->last_login_is_gcp_tos           = existing_is_gcp_tos_true ? "true" : "false";
	out->run_in_background               = existing_has_run_in_bg ? NULL : "true";
	out->last_login_username             = NULL;

	if (active_email) {
		const char *p = active_email;
		while (*p && isspace((unsigned char)*p)) ++p;
		if (*p != '\0') {
			out->last_login_username = p;
		}
	}
}

bool csg_mods_is_patchable_hub_url(const char *raw_url) {
	size_t len;
	if (!raw_url) return false;
	while (*raw_url && isspace((unsigned char)*raw_url)) ++raw_url;
	len = strlen(raw_url);
	while (len > 0u && isspace((unsigned char)raw_url[len - 1u])) --len;
	if (len == 0u) return false;
	if (len == 11u && memcmp(raw_url, "about:blank", 11u) == 0) return false;
	if (len >= 7u && memcmp(raw_url, "http://", 7u) == 0) return true;
	if (len >= 8u && memcmp(raw_url, "https://", 8u) == 0) return true;
	return false;
}

bool csg_mods_extract_safe_hub_path(const char *raw_url, char *out_buf, size_t out_cap) {
	const char *scheme_end;
	const char *host_start;
	const char *host_end;
	const char *path_start;
	const char *hash_pos;
	size_t      host_len;
	size_t      path_len;

	if (!raw_url || !out_buf || out_cap < 2u) return false;
	scheme_end = strstr(raw_url, "://");
	if (!scheme_end) return false;

	host_start = scheme_end + 3u;
	host_end   = host_start;
	while (*host_end && *host_end != ':' && *host_end != '/' && *host_end != '?' && *host_end != '#') {
		++host_end;
	}
	host_len = (size_t)(host_end - host_start);
	if (!((host_len == 9u && memcmp(host_start, "127.0.0.1", 9u) == 0) ||
	      (host_len == 9u && memcmp(host_start, "localhost", 9u) == 0))) {
		return false;
	}

	path_start = host_end;
	if (*path_start == ':') {
		++path_start;
		while (*path_start && isdigit((unsigned char)*path_start)) ++path_start;
	}
	if (*path_start == '\0' || *path_start == '#') {
		out_buf[0] = '/';
		out_buf[1] = '\0';
		return true;
	}
	if (*path_start != '/') return false;

	if (strncmp(path_start, "/onboarding", 11u) == 0) {
		return false;
	}

	hash_pos = strchr(path_start, '#');
	path_len = hash_pos ? (size_t)(hash_pos - path_start) : strlen(path_start);
	if (path_len + 1u > out_cap) return false;

	memcpy(out_buf, path_start, path_len);
	out_buf[path_len] = '\0';
	return true;
}

bool csg_mods_seasonal_date_active(int year, int month_zero_based, int day) {
	return (year == 2026 && month_zero_based == 11) ||
	       (year == 2027 && month_zero_based == 0 && day == 1);
}

bool csg_mods_seasonal_feature_active(bool feature_enabled, bool ignore_date, int year, int month_zero_based, int day) {
	if (!feature_enabled) return false;
	return ignore_date || csg_mods_seasonal_date_active(year, month_zero_based, day);
}

bool csg_mods_decode_seasonal_touches(const char *stored_val) {
	if (!stored_val) return true;
	return strcmp(stored_val, "false") != 0;
}

static bool is_valid_mp_hostname(const char *s, size_t len) {
	size_t i;
	if (!s || len == 0u || len > 253u) return false;
	if (s[0] == '.' || s[0] == '-' || s[len - 1u] == '.' || s[len - 1u] == '-') return false;
	for (i = 0u; i < len; ++i) {
		unsigned char c = (unsigned char)s[i];
		if (!(isalnum(c) || c == '.' || c == '-')) return false;
		if (c == '.' && i > 0u && s[i - 1u] == '.') return false;
	}
	return true;
}

bool csg_mods_kali_scope_validate(const char *target_host, const char *authorized_scope) {
	size_t tlen;
	size_t slen;

	if (!target_host || !authorized_scope) return false;
	tlen = strlen(target_host);
	slen = strlen(authorized_scope);
	if (!is_valid_mp_hostname(target_host, tlen) ||
	    !is_valid_mp_hostname(authorized_scope, slen)) {
		return false;
	}
	if (strcmp(target_host, authorized_scope) == 0) return true;
	if (tlen > slen + 1u &&
	    target_host[tlen - slen - 1u] == '.' &&
	    strcmp(target_host + (tlen - slen), authorized_scope) == 0) {
		return true;
	}
	return false;
}

void csg_mods_runtime_init(csg_mp_runtime_t *rt) {
	if (!rt) return;
	memset(rt, 0, sizeof(*rt));
	rt->patches_enabled          = true;
	rt->mods_mask                = CSG_MP_DEFAULT_MODS_MASK;
	rt->seasonal_touches_enabled = true;
	rt->holiday_hat_dismissed    = false;
	rt->holiday_frost_dismissed  = false;
	rt->active_tab               = 0u;
	rt->kali_scope_verified      = false;
	rt->reset_count              = 0u;
}

bool csg_mods_runtime_is_mod_enabled(const csg_mp_runtime_t *rt, csg_mp_mod_id_t id) {
	if (!rt || (uint32_t)id >= CSG_MP_MOD_COUNT) return false;
	return (rt->mods_mask & (1u << (uint32_t)id)) != 0u;
}

bool csg_mods_runtime_set_mod(csg_mp_runtime_t *rt, csg_mp_mod_id_t id, bool enabled) {
	uint32_t bit;
	if (!rt || (uint32_t)id >= CSG_MP_MOD_COUNT) return false;
	bit = 1u << (uint32_t)id;
	if (enabled) rt->mods_mask |= bit;
	else rt->mods_mask &= ~bit;
	return true;
}

bool csg_mods_runtime_is_stock_mode(const csg_mp_runtime_t *rt, const char *env_flag) {
	csg_mp_gate_input_t in;
	const uint32_t all_mask = (1u << CSG_MP_MOD_COUNT) - 1u;
	if (!rt) return true;
	in.env_agy_patches_disabled = env_flag;
	in.has_config               = true;
	in.patches_enabled          = rt->patches_enabled;
	in.has_mods_object          = true;
	in.explicit_false_mask      = (~rt->mods_mask) & all_mask;
	return csg_mods_gate_eval(&in).disabled;
}

void csg_mods_runtime_reset_to_stock(csg_mp_runtime_t *rt) {
	if (!rt) return;
	rt->patches_enabled          = false;
	rt->mods_mask                = 0u;
	rt->seasonal_touches_enabled = false;
	rt->holiday_hat_dismissed    = true;
	rt->holiday_frost_dismissed  = true;
	rt->reset_count             += 1u;
}

bool csg_mods_runtime_handle_event(csg_mp_runtime_t *rt, uint16_t event_id, uint8_t arg) {
	if (!rt) return false;
	switch (event_id) {
	case CSG_MP_EV_TOGGLE_GATE:
		rt->patches_enabled = !rt->patches_enabled;
		return true;
	case CSG_MP_EV_TOGGLE_MOD:
		if (arg >= CSG_MP_MOD_COUNT) return false;
		return csg_mods_runtime_set_mod(
			rt, (csg_mp_mod_id_t)arg, !csg_mods_runtime_is_mod_enabled(rt, (csg_mp_mod_id_t)arg)
		);
	case CSG_MP_EV_RESET_TO_STOCK:
		csg_mods_runtime_reset_to_stock(rt);
		return true;
	case CSG_MP_EV_RESTORE_AUTH:
		(void)csg_mods_restore_stock_auth_once(&rt->stock_restore, NULL, NULL, 0u, NULL, NULL, NULL);
		return true;
	case CSG_MP_EV_TAB_MODS:
		rt->active_tab = 0u;
		return true;
	case CSG_MP_EV_TAB_HOOKS:
		rt->active_tab = 1u;
		return true;
	case CSG_MP_EV_TAB_SEASONAL:
		rt->active_tab = 2u;
		return true;
	case CSG_MP_EV_TAB_KALI:
		rt->active_tab = 3u;
		return true;
	case CSG_MP_EV_SEASONAL_TOGGLE:
		rt->seasonal_touches_enabled = !rt->seasonal_touches_enabled;
		return true;
	case CSG_MP_EV_HOLIDAY_GIFT:
		rt->holiday_hat_dismissed = false;
		return true;
	case CSG_MP_EV_HOLIDAY_HIDE:
		rt->holiday_hat_dismissed = true;
		return true;
	case CSG_MP_EV_KALI_VERIFY_SCOPE:
		/* Fail closed: event carries no explicit target/scope strings. */
		rt->kali_scope_verified = false;
		return false;
	default:
		return false;
	}
}
