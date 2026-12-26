#include "uikit/mods/csg_uikit_mods.h"
#include "web/csg_vdom.h"

#include <stdlib.h>
#include <string.h>

#define EV_BIT(e) ((uint8_t)(1u << (uint8_t)(e)))

/*
 * Authoritative 15 KNOWN_MODS table grounded in:
 *   parity/reverse/asar/dist/customPatches.js (L58-L75)
 *   parity/reverse/asar/dist/{main,languageServer,utils}.js
 *   parity/reverse/asar/dist/remote/{hostStores,remoteManager}.js
 *   parity/css/stylesheets/live.css
 */
static const csg_known_mod_desc_t k_known_mods[CSG_MODS_COUNT] = {
	{
		.id = CSG_MOD_ACCOUNT_SWITCHER,
		.mod_key = "accountSwitcher",
		.display_name = "Account Switcher & Proxy",
		.checklist_id = "mod-separation-0006",
		.custom_patches_line = 59u,
		.layer = CSG_MOD_LAYER_MAIN_AND_PROXY,
		.patch_target = "languageServer.js:L253,L324; customPatches.js:L1340-L1527 (agy-account:* IPC); live.css:L4144",
		.stock_symbol_override = "languageServer.startAndMonitorLanguageServer spawnArgs & ~/.gemini stock OAuth token",
		.mod_behavior = "Starts local accountProxy.js, routes Cloud Code endpoints through localhost proxy, and exposes multi-profile switching, usage rings, and remote bundle sync.",
		.enable_disable_semantics = "Config key mods.accountSwitcher (restart required). When all KNOWN_MODS are false or AGY_PATCHES_DISABLED=1, restoreStockAuthOnce() restores the stock session token.",
		.default_priority = 1u,
		.conflict_mask = (1u << CSG_MOD_PERSONA_MOD) | (1u << CSG_MOD_TOKENMAXXING),
		.requires_restart = true,
		.default_enabled = false
	},
	{
		.id = CSG_MOD_NEON_MODEL_LOCK,
		.mod_key = "neonModelLock",
		.display_name = "Neon Model Lock",
		.checklist_id = "mod-separation-0007",
		.custom_patches_line = 60u,
		.layer = CSG_MOD_LAYER_RENDERER_LIVE,
		.patch_target = "customPatches.js:L3116-L3215 (applyLivePatchInner -> live.js); live.css:L7634",
		.stock_symbol_override = "Renderer model-selector-trigger default model selection state",
		.mod_behavior = "Locks the active conversation model picker to Gemini Neon across new chats and reconnects unless overridden by personaMod.",
		.enable_disable_semantics = "Config key mods.neonModelLock (live toggle via live.js watcher at customPatches.js:L3285-L3310). Off in stock mode.",
		.default_priority = 2u,
		.conflict_mask = (1u << CSG_MOD_PERSONA_MOD) | (1u << CSG_MOD_MODEL_FALLBACK),
		.requires_restart = false,
		.default_enabled = false
	},
	{
		.id = CSG_MOD_DARCY_IDENTITY,
		.mod_key = "darcyIdentity",
		.display_name = "Darcy Identity Branding",
		.checklist_id = "mod-separation-0008",
		.custom_patches_line = 61u,
		.layer = CSG_MOD_LAYER_RENDERER_LIVE,
		.patch_target = "customPatches.js:L1523 (agy-account:getIdentity); live.js; live.css:L6106",
		.stock_symbol_override = "Stock account profile badge and sidebar identity header",
		.mod_behavior = "Replaces sidebar profile label and dropdown workspace tools with custom identity metadata returned by agy-account:getIdentity.",
		.enable_disable_semantics = "Config key mods.darcyIdentity (live toggle via live.js). Stock mode renders Google account profile unchanged.",
		.default_priority = 3u,
		.conflict_mask = 0u,
		.requires_restart = false,
		.default_enabled = false
	},
	{
		.id = CSG_MOD_CUSTOM_THEME,
		.mod_key = "customTheme",
		.display_name = "Custom Theme & Live Backgrounds",
		.checklist_id = "mod-separation-0009",
		.custom_patches_line = 62u,
		.layer = CSG_MOD_LAYER_CSS_AND_FX,
		.patch_target = "customPatches.js:L3149-L3186 (insertCSS live.css + backgrounds.js); live.css:L2249,L3310",
		.stock_symbol_override = "Root :root CSS variables, data-agy-theme attribute, and .surface-composer background",
		.mod_behavior = "Injects live.css and backgrounds.js shader/image layers, glassmorphism surfaces, and the visual theme preset strip.",
		.enable_disable_semantics = "Config key mods.customTheme (live toggle; removeInsertedCSS removes injected stylesheet at customPatches.js:L3166-L3173).",
		.default_priority = 4u,
		.conflict_mask = (1u << CSG_MOD_SNOW_EFFECT),
		.requires_restart = false,
		.default_enabled = false
	},
	{
		.id = CSG_MOD_SNOW_EFFECT,
		.mod_key = "snowEffect",
		.display_name = "Seasonal Snow & Frost Layer",
		.checklist_id = "mod-separation-0010",
		.custom_patches_line = 63u,
		.layer = CSG_MOD_LAYER_CSS_AND_FX,
		.patch_target = "live.css:L2107-L2150 ([data-testid=holiday-snow-overlay], [data-testid=holiday-frost-overlay]); main.js:L14542,L20745-L20767",
		.stock_symbol_override = "Stock jetski.seasonalTouches.enabled preference & holiday-snow-overlay compositor containment",
		.mod_behavior = "Promotes holiday-snow-overlay and holiday-frost-overlay canvases to GPU layers while decoupling seasonal snow/hat overlays from stock theme.",
		.enable_disable_semantics = "Config key mods.snowEffect plus stock key jetski.seasonalTouches.enabled (main.js:L14542). Both default off in pure stock parity.",
		.default_priority = 5u,
		.conflict_mask = (1u << CSG_MOD_CUSTOM_THEME),
		.requires_restart = false,
		.default_enabled = false
	},
	{
		.id = CSG_MOD_ONBOARDING_BYPASS,
		.mod_key = "onboardingBypass",
		.display_name = "Onboarding Modal Bypass",
		.checklist_id = "mod-separation-0011",
		.custom_patches_line = 64u,
		.layer = CSG_MOD_LAYER_STORAGE_SYNC,
		.patch_target = "main.js:L434 (registerMainStorage); remote/hostStores.js:L77,L172; customPatches.js:L852-L899",
		.stock_symbol_override = "StorageManager items agy.onboarding.welcomeModalSeen, cloudResourceDisclosureSeen, ide-install-wizard-shown",
		.mod_behavior = "Writes onboarding suppression flags into main StorageManager and remote hostStores on startup and account state change.",
		.enable_disable_semantics = "Config key mods.onboardingBypass (restart required for startup store hydration). Stock mode leaves onboarding flags untouched.",
		.default_priority = 6u,
		.conflict_mask = 0u,
		.requires_restart = true,
		.default_enabled = false
	},
	{
		.id = CSG_MOD_INSTANT_SETTINGS,
		.mod_key = "instantSettings",
		.display_name = "Instant Settings Panel",
		.checklist_id = "mod-separation-0012",
		.custom_patches_line = 65u,
		.layer = CSG_MOD_LAYER_RENDERER_LIVE,
		.patch_target = "customPatches.js:L3188-L3215 (live.js, cosUi.js); live.css:L2477-L2651",
		.stock_symbol_override = "Stock /settings route transition and settings search input",
		.mod_behavior = "Pre-hydrates settings tabs and injects quick-search and Mods settings page inside the Settings modal without route reload latency.",
		.enable_disable_semantics = "Config key mods.instantSettings (live toggle via live.js). Stock mode uses standard /settings route.",
		.default_priority = 7u,
		.conflict_mask = 0u,
		.requires_restart = false,
		.default_enabled = false
	},
	{
		.id = CSG_MOD_MULTI_MONITOR,
		.mod_key = "multiMonitor",
		.display_name = "Multi-Monitor Split Windows",
		.checklist_id = "mod-separation-0013",
		.custom_patches_line = 66u,
		.layer = CSG_MOD_LAYER_WINDOW_MANAGER,
		.patch_target = "customPatches.js:L53,L683-L775,L1751-L1794 (agy-multimonitor:* IPC), L3269,L3354; live.css:L6367",
		.stock_symbol_override = "utils.createWindow single-hub BrowserWindow lifecycle and windowState bounds",
		.mod_behavior = "Loads multiMonitor.js MultiMonitorController to manage primary/secondary hub windows, display snapping, pane pinning, and rebalancing.",
		.enable_disable_semantics = "Config key mods.multiMonitor and IPC agy-multimonitor:set-enabled (L1756). Hot-reloads via fs.watch on multiMonitor.js (L3269).",
		.default_priority = 8u,
		.conflict_mask = (1u << CSG_MOD_BROWSER_TAB_BAR),
		.requires_restart = false,
		.default_enabled = false
	},
	{
		.id = CSG_MOD_BROWSER_TAB_BAR,
		.mod_key = "browserTabBar",
		.display_name = "Browser Tab Bar & Vertical Strip",
		.checklist_id = "mod-separation-0014",
		.custom_patches_line = 67u,
		.layer = CSG_MOD_LAYER_RENDERER_LIVE,
		.patch_target = "customPatches.js:L3293 (tabStrip.js watcher); live.css:L4644-L5590",
		.stock_symbol_override = "Stock top pane titlebar and native left sidebar conversation list layout",
		.mod_behavior = "Injects Chromium-style repositionable tab strip, pinned tabs, folder groups, and split-screen drag overlay via tabStrip.js.",
		.enable_disable_semantics = "Config key mods.browserTabBar (live toggle via tabStrip.js watcher at L3293). Stock mode keeps native sidebar.",
		.default_priority = 9u,
		.conflict_mask = (1u << CSG_MOD_MULTI_MONITOR),
		.requires_restart = false,
		.default_enabled = false
	},
	{
		.id = CSG_MOD_TAB_AUTOCOMPLETE,
		.mod_key = "tabAutocomplete",
		.display_name = "Tab Autocomplete Ghost Text",
		.checklist_id = "mod-separation-0015",
		.custom_patches_line = 68u,
		.layer = CSG_MOD_LAYER_RENDERER_LIVE,
		.patch_target = "customPatches.js:L3294 (tabAutocomplete.js watcher); live.css:L6955",
		.stock_symbol_override = "Composer lexical textarea Tab keydown handler",
		.mod_behavior = "Attaches inline ghost-text completion overlay to the chat composer and accepts predictions on Tab.",
		.enable_disable_semantics = "Config key mods.tabAutocomplete (live toggle via tabAutocomplete.js watcher at L3294). Stock mode leaves Tab unbound.",
		.default_priority = 10u,
		.conflict_mask = 0u,
		.requires_restart = false,
		.default_enabled = false
	},
	{
		.id = CSG_MOD_PERSONA_MOD,
		.mod_key = "personaMod",
		.display_name = "Persona & Custom Models Proxy",
		.checklist_id = "mod-separation-0016",
		.custom_patches_line = 69u,
		.layer = CSG_MOD_LAYER_MAIN_AND_PROXY,
		.patch_target = "customPatches.js:L132-L173 (stripPersonaCustomModels), L1431,L1649 (/_agy/persona/), L2189,L3208; live.css:L7487-L7634",
		.stock_symbol_override = "~/.gemini/antigravity/antigravity_state.pbtxt custom_models_config & model picker rows",
		.mod_behavior = "Exposes window.__agyPersonaProxyBase, injects MiniMax/Kali/custom persona models into model picker, and syncs persona config to remote hosts.",
		.enable_disable_semantics = "Config key mods.personaMod (restart required for LS state). Stock mode invokes scrubStockModelState() (L158) to strip custom_models_config.",
		.default_priority = 11u,
		.conflict_mask = (1u << CSG_MOD_ACCOUNT_SWITCHER) | (1u << CSG_MOD_NEON_MODEL_LOCK),
		.requires_restart = true,
		.default_enabled = false
	},
	{
		.id = CSG_MOD_MODEL_FALLBACK,
		.mod_key = "modelFallback",
		.display_name = "Automatic Model Fallback",
		.checklist_id = "mod-separation-0017",
		.custom_patches_line = 70u,
		.layer = CSG_MOD_LAYER_MAIN_AND_PROXY,
		.patch_target = "customPatches.js:L1886-L1898 (accountProxy.js); L3018-L3048 (prepareLanguageServerSpawn)",
		.stock_symbol_override = "Cloud Code upstream model dispatch on HTTP 429/503 errors",
		.mod_behavior = "Intercepts upstream model rate-limit or capacity failures in accountProxy.js and retries with the configured fallback model chain.",
		.enable_disable_semantics = "Config key mods.modelFallback (restart required when proxy is disabled). Stock mode surfaces upstream errors directly.",
		.default_priority = 12u,
		.conflict_mask = (1u << CSG_MOD_NEON_MODEL_LOCK) | (1u << CSG_MOD_ORCHESTRATOR_QUOTA_FALLBACK),
		.requires_restart = false,
		.default_enabled = false
	},
	{
		.id = CSG_MOD_ORCHESTRATOR_QUOTA_FALLBACK,
		.mod_key = "orchestratorQuotaFallback",
		.display_name = "Orchestrator Quota Fallback",
		.checklist_id = "mod-separation-0018",
		.custom_patches_line = 71u,
		.layer = CSG_MOD_LAYER_MAIN_AND_PROXY,
		.patch_target = "customPatches.js:L1376 (agy-account:usage), L1409 (agy-account:setAutoSwitch)",
		.stock_symbol_override = "Orchestrator model quota check and account rotation policy",
		.mod_behavior = "Detects Orchestrator quota exhaustion and automatically rotates accounts or steps down to a secondary tier before failing the turn.",
		.enable_disable_semantics = "Config key mods.orchestratorQuotaFallback (live config via agy-account:saveConfig at L1426). Disabled in stock mode.",
		.default_priority = 13u,
		.conflict_mask = (1u << CSG_MOD_MODEL_FALLBACK),
		.requires_restart = false,
		.default_enabled = false
	},
	{
		.id = CSG_MOD_TOKENMAXXING,
		.mod_key = "tokenmaxxing",
		.display_name = "Tokenmaxxing Context & Proxy",
		.checklist_id = "mod-separation-0019",
		.custom_patches_line = 72u,
		.layer = CSG_MOD_LAYER_MAIN_AND_PROXY,
		.patch_target = "customPatches.js:L1651 (/_agy/tokenmaxxing/ -> /account/tokenmaxxing/)",
		.stock_symbol_override = "Default prompt caching and context window budget in Cloud Code proxy",
		.mod_behavior = "Routes /_agy/tokenmaxxing/* proxy API requests for aggressive prompt cache breakpoint reuse and multi-provider token budgeting.",
		.enable_disable_semantics = "Config key mods.tokenmaxxing (requires active accountProxy.js). Disabled completely when patches gate is off.",
		.default_priority = 14u,
		.conflict_mask = (1u << CSG_MOD_ACCOUNT_SWITCHER),
		.requires_restart = false,
		.default_enabled = false
	},
	{
		.id = CSG_MOD_VOICE_AGENT,
		.mod_key = "voiceAgent",
		.display_name = "Hey Agent Local Voice",
		.checklist_id = "mod-separation-0020",
		.custom_patches_line = 73u,
		.layer = CSG_MOD_LAYER_RENDERER_LIVE,
		.patch_target = "customPatches.js:L3297 (voiceAgentUi.js watcher); live.css:L2393,L7061",
		.stock_symbol_override = "Composer voice-live-pill and mic button audio capture pipeline",
		.mod_behavior = "Loads voiceAgentUi.js for local wake-word detection and hands-free dictation integrated with the composer voice pill.",
		.enable_disable_semantics = "Config key mods.voiceAgent (live toggle via voiceAgentUi.js watcher at L3297). Stock mode uses native voice pill.",
		.default_priority = 15u,
		.conflict_mask = 0u,
		.requires_restart = false,
		.default_enabled = false
	}
};

/*
 * All 39 checklist rows owned by this track:
 *   mod-separation-0001..0035 (34 PARITY, 1 DESIGN)
 *   kali-security-0001..0004 (4 DESIGN)
 */
static const csg_mod_anchor_desc_t k_checklist_anchors[CSG_MODS_CHECKLIST_ROWS] = {
	{"mod-separation-0001", "Mod & Patch Separation (Stock vs KNOWN_MODS)", "Captured control: Holiday gift (button)", false, "parity/dom/controls.json", "index 71 (70x54 at 656,818)", "ui-mods"},
	{"mod-separation-0002", "Mod & Patch Separation (Stock vs KNOWN_MODS)", "Captured control: Hide holiday hat (button)", false, "parity/dom/controls.json", "index 72 (20x20 at 1382,858)", "ui-mods"},
	{"mod-separation-0003", "Mod & Patch Separation (Stock vs KNOWN_MODS)", "Preference key: jetski.seasonalTouches.enabled", false, "parity/reverse/bundles/main.js", "L14542", "ui-mods"},
	{"mod-separation-0004", "Mod & Patch Separation (Stock vs KNOWN_MODS)", "Holiday snow overlay styles", false, "parity/css/stylesheets/live.css", "L2108 (.holiday-snow-overlay)", "ui-mods"},
	{"mod-separation-0005", "Mod & Patch Separation (Stock vs KNOWN_MODS)", "Holiday frost overlay styles", false, "parity/css/stylesheets/live.css", "L2123 (.holiday-frost-overlay)", "ui-mods"},
	{"mod-separation-0006", "Mod & Patch Separation (Stock vs KNOWN_MODS)", "KNOWN_MOD entry: accountSwitcher", false, "parity/reverse/asar/dist/customPatches.js", "L59 (KNOWN_MODS)", "ui-mods"},
	{"mod-separation-0007", "Mod & Patch Separation (Stock vs KNOWN_MODS)", "KNOWN_MOD entry: neonModelLock", false, "parity/reverse/asar/dist/customPatches.js", "L60 (KNOWN_MODS)", "ui-mods"},
	{"mod-separation-0008", "Mod & Patch Separation (Stock vs KNOWN_MODS)", "KNOWN_MOD entry: darcyIdentity", false, "parity/reverse/asar/dist/customPatches.js", "L61 (KNOWN_MODS)", "ui-mods"},
	{"mod-separation-0009", "Mod & Patch Separation (Stock vs KNOWN_MODS)", "KNOWN_MOD entry: customTheme", false, "parity/reverse/asar/dist/customPatches.js", "L62 (KNOWN_MODS)", "ui-mods"},
	{"mod-separation-0010", "Mod & Patch Separation (Stock vs KNOWN_MODS)", "KNOWN_MOD entry: snowEffect", false, "parity/reverse/asar/dist/customPatches.js", "L63 (KNOWN_MODS)", "ui-mods"},
	{"mod-separation-0011", "Mod & Patch Separation (Stock vs KNOWN_MODS)", "KNOWN_MOD entry: onboardingBypass", false, "parity/reverse/asar/dist/customPatches.js", "L64 (KNOWN_MODS)", "ui-mods"},
	{"mod-separation-0012", "Mod & Patch Separation (Stock vs KNOWN_MODS)", "KNOWN_MOD entry: instantSettings", false, "parity/reverse/asar/dist/customPatches.js", "L65 (KNOWN_MODS)", "ui-mods"},
	{"mod-separation-0013", "Mod & Patch Separation (Stock vs KNOWN_MODS)", "KNOWN_MOD entry: multiMonitor", false, "parity/reverse/asar/dist/customPatches.js", "L53,L66 (KNOWN_MODS)", "ui-mods"},
	{"mod-separation-0014", "Mod & Patch Separation (Stock vs KNOWN_MODS)", "KNOWN_MOD entry: browserTabBar", false, "parity/reverse/asar/dist/customPatches.js", "L67 (KNOWN_MODS)", "ui-mods"},
	{"mod-separation-0015", "Mod & Patch Separation (Stock vs KNOWN_MODS)", "KNOWN_MOD entry: tabAutocomplete", false, "parity/reverse/asar/dist/customPatches.js", "L68 (KNOWN_MODS)", "ui-mods"},
	{"mod-separation-0016", "Mod & Patch Separation (Stock vs KNOWN_MODS)", "KNOWN_MOD entry: personaMod", false, "parity/reverse/asar/dist/customPatches.js", "L69 (KNOWN_MODS)", "ui-mods"},
	{"mod-separation-0017", "Mod & Patch Separation (Stock vs KNOWN_MODS)", "KNOWN_MOD entry: modelFallback", false, "parity/reverse/asar/dist/customPatches.js", "L70 (KNOWN_MODS)", "ui-mods"},
	{"mod-separation-0018", "Mod & Patch Separation (Stock vs KNOWN_MODS)", "KNOWN_MOD entry: orchestratorQuotaFallback", false, "parity/reverse/asar/dist/customPatches.js", "L71 (KNOWN_MODS)", "ui-mods"},
	{"mod-separation-0019", "Mod & Patch Separation (Stock vs KNOWN_MODS)", "KNOWN_MOD entry: tokenmaxxing", false, "parity/reverse/asar/dist/customPatches.js", "L72 (KNOWN_MODS)", "ui-mods"},
	{"mod-separation-0020", "Mod & Patch Separation (Stock vs KNOWN_MODS)", "KNOWN_MOD entry: voiceAgent", false, "parity/reverse/asar/dist/customPatches.js", "L73 (KNOWN_MODS)", "ui-mods"},
	{"mod-separation-0021", "Mod & Patch Separation (Stock vs KNOWN_MODS)", "UI anchor: data-testid=\"holiday-frost-dismiss-button\"", false, "parity/reverse/bundles/main.js", "L20767", "ui-mods"},
	{"mod-separation-0022", "Mod & Patch Separation (Stock vs KNOWN_MODS)", "UI anchor: data-testid=\"holiday-frost-overlay\"", false, "parity/reverse/bundles/main.js", "L20745", "ui-mods"},
	{"mod-separation-0023", "Mod & Patch Separation (Stock vs KNOWN_MODS)", "UI anchor: data-testid=\"holiday-hat-blog-link\"", false, "parity/reverse/bundles/main.js", "L20711", "ui-mods"},
	{"mod-separation-0024", "Mod & Patch Separation (Stock vs KNOWN_MODS)", "UI anchor: data-testid=\"holiday-hat-button\"", false, "parity/reverse/bundles/main.js", "L20728", "ui-mods"},
	{"mod-separation-0025", "Mod & Patch Separation (Stock vs KNOWN_MODS)", "UI anchor: data-testid=\"holiday-hat-card\"", false, "parity/reverse/bundles/main.js", "L20713", "ui-mods"},
	{"mod-separation-0026", "Mod & Patch Separation (Stock vs KNOWN_MODS)", "UI anchor: data-testid=\"holiday-hat-card-wrapper\"", false, "parity/reverse/bundles/main.js", "L20713", "ui-mods"},
	{"mod-separation-0027", "Mod & Patch Separation (Stock vs KNOWN_MODS)", "UI anchor: data-testid=\"holiday-hat-celebrate-button\"", false, "parity/reverse/bundles/main.js", "L20716", "ui-mods"},
	{"mod-separation-0028", "Mod & Patch Separation (Stock vs KNOWN_MODS)", "UI anchor: data-testid=\"holiday-hat-close-button\"", false, "parity/reverse/bundles/main.js", "L20715", "ui-mods"},
	{"mod-separation-0029", "Mod & Patch Separation (Stock vs KNOWN_MODS)", "UI anchor: data-testid=\"holiday-hat-party-burst\"", false, "parity/reverse/bundles/main.js", "L20719", "ui-mods"},
	{"mod-separation-0030", "Mod & Patch Separation (Stock vs KNOWN_MODS)", "UI anchor: data-testid=\"holiday-hat-subtitle\"", false, "parity/reverse/bundles/main.js", "L20715", "ui-mods"},
	{"mod-separation-0031", "Mod & Patch Separation (Stock vs KNOWN_MODS)", "UI anchor: data-testid=\"holiday-hat-title\"", false, "parity/reverse/bundles/main.js", "L20715", "ui-mods"},
	{"mod-separation-0032", "Mod & Patch Separation (Stock vs KNOWN_MODS)", "UI anchor: data-testid=\"holiday-snow-overlay\"", false, "parity/reverse/bundles/main.js", "L20766", "ui-mods"},
	{"mod-separation-0033", "Mod & Patch Separation (Stock vs KNOWN_MODS)", "UI anchor: data-testid=\"holiday-snow-ridge-hit\"", false, "parity/reverse/bundles/main.js", "L20766", "ui-mods"},
	{"mod-separation-0034", "Mod & Patch Separation (Stock vs KNOWN_MODS)", "UI anchor: data-testid=\"seasonal-touches-setting-row\"", false, "parity/reverse/bundles/main.js", "L14542", "ui-mods"},
	{"mod-separation-0035", "Mod & Patch Separation (Stock vs KNOWN_MODS)", "Native C snow renderer module", true, "src/snow/csg_snow.c", "module/spec root", "ui-mods"},
	{"kali-security-0001", "Kali / Security Tooling Surfaces", "Kali security audit command routing (design only)", true, "src/adapter/csg_tool_adapter.h", "module/spec root", "ui-kali"},
	{"kali-security-0002", "Kali / Security Tooling Surfaces", "Authorized target scope verification gate (design only)", true, "src/net/csg_transport.h", "module/spec root", "ui-kali"},
	{"kali-security-0003", "Kali / Security Tooling Surfaces", "Security tool output panel and diff viewer (design only)", true, "src/ide/csg_ide.h", "module/spec root", "ui-kali"},
	{"kali-security-0004", "Kali / Security Tooling Surfaces", "Isolated security scan execution sandbox (design only)", true, "src/providers/csg_harness.h", "module/spec root", "ui-kali"}
};

/*
 * 4 Kali / Security Tooling DESIGN surfaces.
 * Not present in stock Antigravity; explicitly marked DESIGN.
 */
static const csg_kali_surface_desc_t k_kali_surfaces[CSG_KALI_SURFACE_COUNT] = {
	{
		.checklist_id = "kali-security-0001",
		.title = "Security Audit Command Routing",
		.artifact = "src/adapter/csg_tool_adapter.h",
		.summary = "Maps canonical csg_generic_tool_id_t calls across all 7 registered providers without inventing tool names.",
		.is_design = true
	},
	{
		.checklist_id = "kali-security-0002",
		.title = "Authorized Target Scope Verification Gate",
		.artifact = "src/net/csg_transport.h",
		.summary = "Pre-execution allowlist gate bound to csg_transport state; blocks out-of-scope targets before dispatch.",
		.is_design = true
	},
	{
		.checklist_id = "kali-security-0003",
		.title = "Security Tool Output Panel & Diff Viewer",
		.artifact = "src/ide/csg_ide.h",
		.summary = "Structured review panel and unified diff inspector mounted in the CSG_PANEL_REVIEW / CSG_PANEL_TERMINAL lane.",
		.is_design = true
	},
	{
		.checklist_id = "kali-security-0004",
		.title = "Isolated Security Scan Execution Sandbox",
		.artifact = "src/providers/csg_harness.h",
		.summary = "Deterministic session UUID and environment isolation using csg_harness_env_t and csg_harness_deterministic_uuid.",
		.is_design = true
	}
};

/*
 * Real tool names verbatim from src/adapter/csg_tool_adapter.h + csg_tool_adapter.c
 * and real provider slugs verbatim from src/providers/csg_provider_table.c.
 */
static const csg_kali_tool_route_desc_t k_kali_tool_routes[CSG_KALI_TOOL_ROUTE_COUNT] = {
	{CSG_TOOL_READ_FILE,          "read_file",          CSG_PROVIDER_ANTIGRAVITY,  "antigravity",  "inspection",  false, true},
	{CSG_TOOL_WRITE_FILE,         "write_file",         CSG_PROVIDER_ANTIGRAVITY,  "antigravity",  "artifact",    true,  true},
	{CSG_TOOL_EDIT_FILE,          "edit_file",          CSG_PROVIDER_CLAUDE_CODE,  "claude-code",  "remediation", true,  true},
	{CSG_TOOL_RUN_COMMAND,        "run_command",        CSG_PROVIDER_ANTIGRAVITY,  "antigravity",  "audit-exec",  true,  true},
	{CSG_TOOL_GREP_SEARCH,        "grep_search",        CSG_PROVIDER_GEMINI_CLI,   "gemini-cli",   "static-scan", false, true},
	{CSG_TOOL_GLOB_FILES,         "glob_files",         CSG_PROVIDER_GEMINI_CLI,   "gemini-cli",   "discovery",   false, true},
	{CSG_TOOL_LIST_DIR,           "list_dir",           CSG_PROVIDER_AI_STUDIO,    "ai-studio",    "discovery",   false, true},
	{CSG_TOOL_WEB_SEARCH,         "web_search",         CSG_PROVIDER_ANTIGRAVITY,  "antigravity",  "advisory",    true,  true},
	{CSG_TOOL_WEB_FETCH,          "web_fetch",          CSG_PROVIDER_CLAUDE_CODE,  "claude-code",  "advisory",    true,  true},
	{CSG_TOOL_SPAWN_AGENT,        "spawn_agent",        CSG_PROVIDER_OPENCODE,     "opencode",     "orchestrate", true,  true},
	{CSG_TOOL_ASK_USER,           "ask_user",           CSG_PROVIDER_ANTIGRAVITY,  "antigravity",  "approval",    false, true},
	{CSG_TOOL_WRITE_TODOS,        "write_todos",        CSG_PROVIDER_FREEBUFF,     "freebuff",     "tracking",    false, true},
	{CSG_TOOL_ENTER_PLAN_MODE,    "enter_plan_mode",    CSG_PROVIDER_CLAUDE_CODE,  "claude-code",  "planning",    false, true},
	{CSG_TOOL_EXIT_PLAN_MODE,     "exit_plan_mode",     CSG_PROVIDER_CLAUDE_CODE,  "claude-code",  "planning",    false, true},
	{CSG_TOOL_MCP_LIST_RESOURCES, "mcp_list_resources", CSG_PROVIDER_MINIMAX_CODE, "minimax-code", "mcp-audit",   true,  true},
	{CSG_TOOL_MCP_READ_RESOURCE,  "mcp_read_resource",  CSG_PROVIDER_MINIMAX_CODE, "minimax-code", "mcp-audit",   true,  true},
	{CSG_TOOL_END_TURN,           "end_turn",           CSG_PROVIDER_FREEBUFF,     "freebuff",     "lifecycle",   false, true}
};

/* Dark-mode CSS tokens verbatim from parity/css/custom_properties.json */
static const csg_uikit_token_t k_mods_tokens[] = {
	{"--background",           "#070708"},
	{"--foreground",           "#FFFFFF"},
	{"--sidebar",              "#111114"},
	{"--shell",                "#111114"},
	{"--card",                 "#131317"},
	{"--card-border",          "rgb(255 255 255 / 0.08)"},
	{"--border",               "rgb(255 255 255 / 0.06)"},
	{"--muted",                "rgb(255 255 255 / 0.042)"},
	{"--muted-foreground",     "#87888F"},
	{"--secondary",            "rgb(255 255 255 / 0.075)"},
	{"--secondary-foreground", "#BCBDC6"},
	{"--primary",              "#2F71E3"},
	{"--primary-foreground",   "#FFFFFF"},
	{"--error",                "#de5555"},
	{"--warning",              "#f3c949"},
	{"--success",              "#7aae66"},
	{"--link",                 "#6a9fcb"},
	{"--scrim",                "rgb(0 0 0 / 0.64)"},
	{"--snow-ridge-top",       "-8px"},
	{"--snow-dismiss-top",     "-97px"}
};

/*
 * Static-const VDOM node tree for the Mod & Patch Separation surface.
 * Fits well within CSG_VDOM_MAX_NODES (128).
 */
static const csg_uikit_node_t k_mods_nodes[] = {
	/* Shell root & header (measured at 1829x983 in web/ui/mods/index.html) */
	{1u,  0u, "section", "csg-mods-root",       "csg-mods-shell bg-background text-foreground", NULL, 0.0f, 0.0f, 1814.0f, 2392.67f, 0u, 0u},
	{2u,  1u, "header",  "csg-mods-header",     "csg-mods-header", "Mods & Patch Separation (Stock vs KNOWN_MODS)", 191.0f, 20.0f, 1432.0f, 81.48f, 0u, 0u},
	{3u,  2u, "button",  "csg-mods-master",     "csg-mod-btn csg-mod-master", "Master Patches Gate", 1371.25f, 44.73f, 116.7f, 32.0f, CSG_MODS_EV_MASTER_TOGGLE, EV_BIT(CSG_EV_CLICK)},
	{4u,  2u, "button",  "csg-mods-reset",      "csg-mod-btn csg-mod-danger", "Reset to Stock", 1497.95f, 44.73f, 104.05f, 32.0f, CSG_MODS_EV_RESET_TO_STOCK, EV_BIT(CSG_EV_CLICK)},

	/* Navigation tabs */
	{5u,  1u, "nav",     "csg-mods-tabs",       "csg-mods-tabs", NULL, 191.0f, 117.48f, 1432.0f, 47.0f, 0u, 0u},
	{6u,  5u, "button",  "csg-tab-mods",        "csg-tab is-active", "KNOWN_MODS (15)", 191.0f, 117.48f, 152.8f, 34.0f, CSG_MODS_EV_TAB_MODS, EV_BIT(CSG_EV_CLICK)},
	{7u,  5u, "button",  "csg-tab-seasonal",    "csg-tab", "Seasonal Parity Anchors", 351.8f, 117.48f, 171.64f, 34.0f, CSG_MODS_EV_TAB_SEASONAL, EV_BIT(CSG_EV_CLICK)},
	{8u,  5u, "button",  "csg-tab-kali",        "csg-tab", "Kali Security (DESIGN)", 531.44f, 117.48f, 171.59f, 34.0f, CSG_MODS_EV_TAB_KALI, EV_BIT(CSG_EV_CLICK)},

	/* Filter strip */
	{9u,  1u, "div",     "csg-mods-filters",    "csg-mods-filters", NULL, 191.0f, 274.66f, 443.48f, 28.0f, 0u, 0u},
	{10u, 9u, "button",  "csg-filter-all",      "csg-chip is-active", "All (15)", 191.0f, 274.66f, 62.02f, 28.0f, CSG_MODS_EV_FILTER_ALL, EV_BIT(CSG_EV_CLICK)},
	{11u, 9u, "button",  "csg-filter-enabled",  "csg-chip", "Enabled", 261.02f, 274.66f, 86.05f, 28.0f, CSG_MODS_EV_FILTER_ENABLED, EV_BIT(CSG_EV_CLICK)},
	{12u, 9u, "button",  "csg-filter-conflict", "csg-chip", "Conflicts", 564.47f, 274.66f, 70.02f, 28.0f, CSG_MODS_EV_FILTER_CONFLICTS, EV_BIT(CSG_EV_CLICK)},

	/* 15 KNOWN_MODS rows container */
	{20u, 1u, "div",     "csg-mods-list",       "csg-mods-list", NULL, 191.0f, 316.66f, 1432.0f, 2028.02f, 0u, 0u},
	{21u, 20u, "button", "mod-accountSwitcher",          "csg-mod-row", "1. accountSwitcher (L59)",           191.0f, 316.66f, 1432.0f, 134.53f, CSG_MODS_EV_MOD_TOGGLE, EV_BIT(CSG_EV_CLICK)},
	{22u, 20u, "button", "mod-neonModelLock",            "csg-mod-row", "2. neonModelLock (L60)",             191.0f, 459.19f, 1432.0f, 123.2f,  CSG_MODS_EV_MOD_TOGGLE, EV_BIT(CSG_EV_CLICK)},
	{23u, 20u, "button", "mod-darcyIdentity",            "csg-mod-row", "3. darcyIdentity (L61)",             191.0f, 590.39f, 1432.0f, 123.2f,  CSG_MODS_EV_MOD_TOGGLE, EV_BIT(CSG_EV_CLICK)},
	{24u, 20u, "button", "mod-customTheme",              "csg-mod-row", "4. customTheme (L62)",               191.0f, 721.59f, 1432.0f, 134.53f, CSG_MODS_EV_MOD_TOGGLE, EV_BIT(CSG_EV_CLICK)},
	{25u, 20u, "button", "mod-snowEffect",               "csg-mod-row", "5. snowEffect (L63)",                191.0f, 864.13f, 1432.0f, 134.53f, CSG_MODS_EV_MOD_TOGGLE, EV_BIT(CSG_EV_CLICK)},
	{26u, 20u, "button", "mod-onboardingBypass",         "csg-mod-row", "6. onboardingBypass (L64)",          191.0f, 1006.66f, 1432.0f, 134.53f, CSG_MODS_EV_MOD_TOGGLE, EV_BIT(CSG_EV_CLICK)},
	{27u, 20u, "button", "mod-instantSettings",          "csg-mod-row", "7. instantSettings (L65)",           191.0f, 1149.19f, 1432.0f, 123.2f,  CSG_MODS_EV_MOD_TOGGLE, EV_BIT(CSG_EV_CLICK)},
	{28u, 20u, "button", "mod-multiMonitor",             "csg-mod-row", "8. multiMonitor (L53,L66)",          191.0f, 1280.39f, 1432.0f, 134.53f, CSG_MODS_EV_MOD_TOGGLE, EV_BIT(CSG_EV_CLICK)},
	{29u, 20u, "button", "mod-browserTabBar",            "csg-mod-row", "9. browserTabBar (L67)",             191.0f, 1422.92f, 1432.0f, 123.2f,  CSG_MODS_EV_MOD_TOGGLE, EV_BIT(CSG_EV_CLICK)},
	{30u, 20u, "button", "mod-tabAutocomplete",          "csg-mod-row", "10. tabAutocomplete (L68)",          191.0f, 1554.13f, 1432.0f, 123.2f,  CSG_MODS_EV_MOD_TOGGLE, EV_BIT(CSG_EV_CLICK)},
	{31u, 20u, "button", "mod-personaMod",               "csg-mod-row", "11. personaMod (L69)",               191.0f, 1685.33f, 1432.0f, 134.53f, CSG_MODS_EV_MOD_TOGGLE, EV_BIT(CSG_EV_CLICK)},
	{32u, 20u, "button", "mod-modelFallback",            "csg-mod-row", "12. modelFallback (L70)",            191.0f, 1827.86f, 1432.0f, 123.2f,  CSG_MODS_EV_MOD_TOGGLE, EV_BIT(CSG_EV_CLICK)},
	{33u, 20u, "button", "mod-orchestratorQuotaFallback","csg-mod-row", "13. orchestratorQuotaFallback (L71)",191.0f, 1959.06f, 1432.0f, 123.2f,  CSG_MODS_EV_MOD_TOGGLE, EV_BIT(CSG_EV_CLICK)},
	{34u, 20u, "button", "mod-tokenmaxxing",             "csg-mod-row", "14. tokenmaxxing (L72)",             191.0f, 2090.27f, 1432.0f, 123.2f,  CSG_MODS_EV_MOD_TOGGLE, EV_BIT(CSG_EV_CLICK)},
	{35u, 20u, "button", "mod-voiceAgent",               "csg-mod-row", "15. voiceAgent (L73)",               191.0f, 2221.47f, 1432.0f, 123.2f,  CSG_MODS_EV_MOD_TOGGLE, EV_BIT(CSG_EV_CLICK)},

	/* Priority & order controls */
	{36u, 21u, "button", "csg-mod-prio-up",     "csg-mod-btn", "Move Priority Up",   212.0f, 349.59f, 28.0f, 28.0f, CSG_MODS_EV_PRIORITY_UP, EV_BIT(CSG_EV_CLICK)},
	{37u, 21u, "button", "csg-mod-prio-down",   "csg-mod-btn", "Move Priority Down", 244.0f, 349.59f, 28.0f, 28.0f, CSG_MODS_EV_PRIORITY_DOWN, EV_BIT(CSG_EV_CLICK)},

	/* Seasonal parity anchors grounded in controls.json (71,72) & main.js (L14542, L20711-L20767) */
	{40u, 1u, "div",     "seasonal-touches-setting-row", "csg-mod-layer csg-seasonal-row", "jetski.seasonalTouches.enabled", 272.0f, 804.0f, 360.0f, 44.0f, CSG_MODS_EV_SEASONAL_TOGGLE, EV_BIT(CSG_EV_CLICK)},
	{41u, 1u, "button",  "holiday-hat-button",           "csg-mod-layer csg-holiday-gift", "Holiday gift", CSG_MODS_HOLIDAY_GIFT_X, CSG_MODS_HOLIDAY_GIFT_Y, CSG_MODS_HOLIDAY_GIFT_W, CSG_MODS_HOLIDAY_GIFT_H, CSG_MODS_EV_HOLIDAY_GIFT_CLICK, EV_BIT(CSG_EV_CLICK)},
	{42u, 1u, "button",  "holiday-hat-close-button",     "csg-mod-layer csg-holiday-close", "Hide holiday hat", CSG_MODS_HIDE_HAT_X, CSG_MODS_HIDE_HAT_Y, CSG_MODS_HIDE_HAT_W, CSG_MODS_HIDE_HAT_H, CSG_MODS_EV_HOLIDAY_HAT_HIDE, EV_BIT(CSG_EV_CLICK)},
	{43u, 1u, "div",     "holiday-snow-overlay",         "csg-mod-layer holiday-snow-overlay", NULL, 656.0f, 720.0f, 726.0f, 124.0f, 0u, 0u},
	{44u, 1u, "div",     "holiday-frost-overlay",        "csg-mod-layer holiday-frost-overlay", NULL, 656.0f, 818.0f, 726.0f, 96.0f, 0u, 0u},
	{45u, 44u,"button",  "holiday-frost-dismiss-button", "csg-mod-layer csg-frost-dismiss", "Dismiss frost", 1362.0f, 721.0f, 20.0f, 20.0f, CSG_MODS_EV_FROST_DISMISS, EV_BIT(CSG_EV_CLICK)},
	{46u, 1u, "button",  "holiday-hat-celebrate-button", "csg-mod-layer csg-holiday-celebrate", "Celebrate", 740.0f, 818.0f, 112.0f, 32.0f, CSG_MODS_EV_HOLIDAY_CELEBRATE, EV_BIT(CSG_EV_CLICK)},
	{47u, 40u,"div",     "appearance-seasonal-touches",  "csg-mod-layer", NULL, 272.0f, 804.0f, 360.0f, 44.0f, 0u, 0u},
	{48u, 1u, "a",       "holiday-hat-blog-link",        "csg-mod-layer", "Holiday blog", 860.0f, 818.0f, 96.0f, 20.0f, 0u, 0u},
	{49u, 1u, "div",     "holiday-hat-card-wrapper",     "csg-mod-layer", NULL, 272.0f, 856.0f, 360.0f, 72.0f, 0u, 0u},
	{50u, 49u,"div",     "holiday-hat-card",             "csg-mod-layer", NULL, 272.0f, 856.0f, 360.0f, 72.0f, 0u, 0u},
	{51u, 50u,"div",     "holiday-hat-title",            "csg-mod-layer", "Seasonal Hat Card", 284.0f, 864.0f, 320.0f, 20.0f, 0u, 0u},
	{52u, 50u,"div",     "holiday-hat-subtitle",         "csg-mod-layer", "Captured controls.json idx 71/72", 284.0f, 886.0f, 320.0f, 16.0f, 0u, 0u},
	{53u, 50u,"div",     "holiday-hat-party-burst",      "csg-mod-layer", NULL, 284.0f, 856.0f, 0.0f, 0.0f, 0u, 0u},
	{54u, 43u,"div",     "holiday-snow-ridge-hit",       "csg-mod-layer", NULL, 656.0f, 712.0f, 726.0f, 8.0f, 0u, 0u},
	/* Kali DESIGN panel anchors mirrored in web/ui/mods/mods_surface.js */
	{55u, 1u, "section", "kali-security-0001",           "csg-kali-card", "Security Audit Command Routing", 272.0f, 80.0f, 760.0f, 200.0f, 0u, 0u},
	{56u, 1u, "section", "kali-security-0002",           "csg-kali-card", "Authorized Target Scope Verification Gate", 1048.0f, 80.0f, 760.0f, 200.0f, 0u, 0u},
	{57u, 1u, "div",     "kali-security-0003",           "csg-kali-card", "Security Tool Output Panel & Diff Viewer", 272.0f, 296.0f, 760.0f, 200.0f, 0u, 0u},
	{58u, 1u, "div",     "kali-security-0004",           "csg-kali-card", "Isolated Security Scan Execution Sandbox", 1048.0f, 296.0f, 760.0f, 200.0f, 0u, 0u}
};

static const csg_uikit_event_binding_t k_mods_events[] = {
	{CSG_MODS_EV_MASTER_TOGGLE,      "click", "mods.toggleMasterGate"},
	{CSG_MODS_EV_MOD_TOGGLE,         "click", "mods.toggleEntry"},
	{CSG_MODS_EV_PRIORITY_UP,        "click", "mods.movePriorityUp"},
	{CSG_MODS_EV_PRIORITY_DOWN,      "click", "mods.movePriorityDown"},
	{CSG_MODS_EV_RESET_TO_STOCK,     "click", "mods.resetToStock"},
	{CSG_MODS_EV_FILTER_ALL,         "click", "mods.filterAll"},
	{CSG_MODS_EV_FILTER_ENABLED,     "click", "mods.filterEnabled"},
	{CSG_MODS_EV_FILTER_CONFLICTS,   "click", "mods.filterConflicts"},
	{CSG_MODS_EV_SEASONAL_TOGGLE,    "click", "seasonal.toggleTouches"},
	{CSG_MODS_EV_HOLIDAY_GIFT_CLICK, "click", "seasonal.openHolidayGift"},
	{CSG_MODS_EV_HOLIDAY_HAT_HIDE,   "click", "seasonal.hideHolidayHat"},
	{CSG_MODS_EV_HOLIDAY_CELEBRATE,  "click", "seasonal.celebrate"},
	{CSG_MODS_EV_FROST_DISMISS,      "click", "seasonal.dismissFrost"},
	{CSG_MODS_EV_TAB_MODS,           "click", "mods.selectTabMods"},
	{CSG_MODS_EV_TAB_SEASONAL,       "click", "mods.selectTabSeasonal"},
	{CSG_MODS_EV_TAB_KALI,           "click", "mods.selectTabKali"}
};

static const csg_uikit_surface_t k_mods_surface = {
	.name = "uikit.mods",
	.nodes = k_mods_nodes,
	.node_count = sizeof(k_mods_nodes) / sizeof(k_mods_nodes[0]),
	.tokens = k_mods_tokens,
	.token_count = sizeof(k_mods_tokens) / sizeof(k_mods_tokens[0]),
	.events = k_mods_events,
	.event_count = sizeof(k_mods_events) / sizeof(k_mods_events[0])
};

/*
 * Static-const VDOM surface for Kali / Security Tooling (4 DESIGN rows).
 */
static const csg_uikit_node_t k_kali_nodes[] = {
	{1u,  0u, "section", "csg-kali-root",          "csg-kali-shell bg-background text-foreground", NULL, 0.0f, 0.0f, 1829.0f, 983.0f, 0u, 0u},
	{2u,  1u, "header",  "csg-kali-header",        "csg-kali-header", "Kali / Security Tooling Surfaces (DESIGN)", 256.0f, 0.0f, 1573.0f, 64.0f, 0u, 0u},
	{3u,  1u, "div",     "kali-security-0001",     "csg-kali-card", "Security Audit Command Routing (csg_tool_adapter.h)", 272.0f, 80.0f, 760.0f, 200.0f, CSG_KALI_EV_ROUTE_TOOL, EV_BIT(CSG_EV_CLICK)},
	{4u,  1u, "div",     "kali-security-0002",     "csg-kali-card", "Authorized Target Scope Verification Gate (csg_transport.h)", 1048.0f, 80.0f, 760.0f, 200.0f, CSG_KALI_EV_VERIFY_SCOPE, EV_BIT(CSG_EV_CLICK)},
	{5u,  1u, "div",     "kali-security-0003",     "csg-kali-card", "Security Tool Output Panel & Diff Viewer (csg_ide.h)", 272.0f, 296.0f, 760.0f, 200.0f, CSG_KALI_EV_TOGGLE_DIFF, EV_BIT(CSG_EV_CLICK)},
	{6u,  1u, "div",     "kali-security-0004",     "csg-kali-card", "Isolated Security Scan Execution Sandbox (csg_harness.h)", 1048.0f, 296.0f, 760.0f, 200.0f, CSG_KALI_EV_SANDBOX_CHECK, EV_BIT(CSG_EV_CLICK)},
	{7u,  3u, "button",  "kali-route-run-command", "csg-kali-btn", "Route run_command -> antigravity", 288.0f, 224.0f, 260.0f, 32.0f, CSG_KALI_EV_ROUTE_TOOL, EV_BIT(CSG_EV_CLICK)},
	{8u,  4u, "button",  "kali-scope-verify-btn",  "csg-kali-btn", "Verify Authorized Target Scope", 1064.0f, 224.0f, 260.0f, 32.0f, CSG_KALI_EV_VERIFY_SCOPE, EV_BIT(CSG_EV_CLICK)},
	{9u,  5u, "button",  "kali-diff-toggle-btn",   "csg-kali-btn", "Toggle Security Diff Viewer", 288.0f, 440.0f, 260.0f, 32.0f, CSG_KALI_EV_TOGGLE_DIFF, EV_BIT(CSG_EV_CLICK)},
	{10u, 6u, "button",  "kali-sandbox-check-btn", "csg-kali-btn", "Check Harness Sandbox Isolation", 1064.0f, 440.0f, 260.0f, 32.0f, CSG_KALI_EV_SANDBOX_CHECK, EV_BIT(CSG_EV_CLICK)}
};

static const csg_uikit_event_binding_t k_kali_events[] = {
	{CSG_KALI_EV_ROUTE_TOOL,    "click", "kali.routeAuditTool"},
	{CSG_KALI_EV_VERIFY_SCOPE,  "click", "kali.verifyTargetScope"},
	{CSG_KALI_EV_TOGGLE_DIFF,   "click", "kali.toggleDiffViewer"},
	{CSG_KALI_EV_SANDBOX_CHECK, "click", "kali.checkSandboxIsolation"}
};

static const csg_uikit_surface_t k_kali_surface = {
	.name = "uikit.kali",
	.nodes = k_kali_nodes,
	.node_count = sizeof(k_kali_nodes) / sizeof(k_kali_nodes[0]),
	.tokens = k_mods_tokens,
	.token_count = sizeof(k_mods_tokens) / sizeof(k_mods_tokens[0]),
	.events = k_kali_events,
	.event_count = sizeof(k_kali_events) / sizeof(k_kali_events[0])
};

const csg_uikit_surface_t *csg_uikit_mods_surface(void) {
	return &k_mods_surface;
}

const csg_uikit_surface_t *csg_uikit_mods_kali_surface(void) {
	return &k_kali_surface;
}

const csg_known_mod_desc_t *csg_uikit_mods_table(size_t *out_count) {
	if (out_count != NULL) {
		*out_count = CSG_MODS_COUNT;
	}
	return k_known_mods;
}

const csg_known_mod_desc_t *csg_uikit_mods_find(const char *mod_key) {
	if (mod_key == NULL) {
		return NULL;
	}
	for (size_t i = 0u; i < CSG_MODS_COUNT; ++i) {
		if (strcmp(k_known_mods[i].mod_key, mod_key) == 0) {
			return &k_known_mods[i];
		}
	}
	return NULL;
}

const csg_mod_anchor_desc_t *csg_uikit_mods_anchors(size_t *out_count) {
	if (out_count != NULL) {
		*out_count = CSG_MODS_CHECKLIST_ROWS;
	}
	return k_checklist_anchors;
}

const csg_kali_surface_desc_t *csg_uikit_kali_surfaces(size_t *out_count) {
	if (out_count != NULL) {
		*out_count = CSG_KALI_SURFACE_COUNT;
	}
	return k_kali_surfaces;
}

const csg_kali_tool_route_desc_t *csg_uikit_mods_kali_routes(size_t *out_count) {
	if (out_count != NULL) {
		*out_count = CSG_KALI_TOOL_ROUTE_COUNT;
	}
	return k_kali_tool_routes;
}

void csg_uikit_mods_state_init(csg_mods_state_t *st) {
	if (st == NULL) {
		return;
	}
	memset(st, 0, sizeof(*st));
	st->patches_disabled_env = false;
	st->patches_enabled = true;
	st->enabled_mask = 0u; /* Stock-first: all 15 KNOWN_MODS off by default */
	for (uint8_t i = 0u; i < CSG_MODS_COUNT; ++i) {
		st->priority_order[i] = i;
	}
	st->seasonal_touches_enabled = false;
	st->holiday_hat_visible = false;
	st->holiday_frost_dismissed = true;
	st->active_tab = 0u;
	st->filter_mode = 0u;
	st->reset_to_stock_count = 0u;
	st->kali_scope_verified = false;
	st->kali_diff_open = false;
	st->kali_sandbox_locked = true;
}

/*
 * Mirrors customPatches.js:L97-L115 getPatchesGate():
 * Stock mode is active when AGY_PATCHES_DISABLED=1, patchesEnabled===false,
 * or all 15 KNOWN_MODS are false (enabled_mask == 0).
 */
bool csg_uikit_mods_is_stock_mode(const csg_mods_state_t *st) {
	if (st == NULL) {
		return true;
	}
	if (st->patches_disabled_env || !st->patches_enabled) {
		return true;
	}
	return st->enabled_mask == 0u;
}

bool csg_uikit_mods_toggle(csg_mods_state_t *st, uint8_t mod_index) {
	if (st == NULL || mod_index >= CSG_MODS_COUNT) {
		return false;
	}
	st->enabled_mask ^= (1u << mod_index);
	return true;
}

bool csg_uikit_mods_move_priority(csg_mods_state_t *st, uint8_t slot_index, int8_t delta) {
	if (st == NULL || slot_index >= CSG_MODS_COUNT || delta == 0) {
		return false;
	}
	int next = (int)slot_index + (int)delta;
	if (next < 0 || next >= (int)CSG_MODS_COUNT) {
		return false;
	}
	uint8_t tmp = st->priority_order[slot_index];
	st->priority_order[slot_index] = st->priority_order[(uint8_t)next];
	st->priority_order[(uint8_t)next] = tmp;
	return true;
}

uint32_t csg_uikit_mods_active_conflicts(const csg_mods_state_t *st, uint8_t mod_index) {
	if (st == NULL || mod_index >= CSG_MODS_COUNT) {
		return 0u;
	}
	if ((st->enabled_mask & (1u << mod_index)) == 0u) {
		return 0u;
	}
	return st->enabled_mask & k_known_mods[mod_index].conflict_mask;
}

void csg_uikit_mods_reset_to_stock(csg_mods_state_t *st) {
	if (st == NULL) {
		return;
	}
	st->patches_enabled = false;
	st->enabled_mask = 0u;
	for (uint8_t i = 0u; i < CSG_MODS_COUNT; ++i) {
		st->priority_order[i] = i;
	}
	st->seasonal_touches_enabled = false;
	st->holiday_hat_visible = false;
	st->holiday_frost_dismissed = true;
	st->reset_to_stock_count += 1u;
}

static bool parse_u8_payload(const char *payload, uint8_t *out_val) {
	if (payload == NULL || payload[0] == '\0' || out_val == NULL) {
		return false;
	}
	char *end = NULL;
	unsigned long v = strtoul(payload, &end, 10);
	if (end == payload || *end != '\0' || v > 255ul) {
		return false;
	}
	*out_val = (uint8_t)v;
	return true;
}

bool csg_uikit_mods_handle_event(csg_mods_state_t *st, uint16_t event_id, const char *payload) {
	if (st == NULL) {
		return false;
	}
	uint8_t idx = 0u;
	switch (event_id) {
	case CSG_MODS_EV_MASTER_TOGGLE:
		st->patches_enabled = !st->patches_enabled;
		return true;
	case CSG_MODS_EV_MOD_TOGGLE:
		if (!parse_u8_payload(payload, &idx)) {
			return false;
		}
		return csg_uikit_mods_toggle(st, idx);
	case CSG_MODS_EV_PRIORITY_UP:
		if (!parse_u8_payload(payload, &idx)) {
			return false;
		}
		return csg_uikit_mods_move_priority(st, idx, -1);
	case CSG_MODS_EV_PRIORITY_DOWN:
		if (!parse_u8_payload(payload, &idx)) {
			return false;
		}
		return csg_uikit_mods_move_priority(st, idx, 1);
	case CSG_MODS_EV_RESET_TO_STOCK:
		csg_uikit_mods_reset_to_stock(st);
		return true;
	case CSG_MODS_EV_FILTER_ALL:
		st->filter_mode = 0u;
		return true;
	case CSG_MODS_EV_FILTER_ENABLED:
		st->filter_mode = 1u;
		return true;
	case CSG_MODS_EV_FILTER_CONFLICTS:
		st->filter_mode = 2u;
		return true;
	case CSG_MODS_EV_SEASONAL_TOGGLE:
		st->seasonal_touches_enabled = !st->seasonal_touches_enabled;
		st->holiday_hat_visible = st->seasonal_touches_enabled;
		st->holiday_frost_dismissed = !st->seasonal_touches_enabled;
		return true;
	case CSG_MODS_EV_HOLIDAY_GIFT_CLICK:
		st->holiday_hat_visible = true;
		return true;
	case CSG_MODS_EV_HOLIDAY_HAT_HIDE:
		st->holiday_hat_visible = false;
		return true;
	case CSG_MODS_EV_HOLIDAY_CELEBRATE:
		st->seasonal_touches_enabled = true;
		st->holiday_hat_visible = true;
		return true;
	case CSG_MODS_EV_FROST_DISMISS:
		st->holiday_frost_dismissed = true;
		return true;
	case CSG_MODS_EV_TAB_MODS:
		st->active_tab = 0u;
		return true;
	case CSG_MODS_EV_TAB_SEASONAL:
		st->active_tab = 1u;
		return true;
	case CSG_MODS_EV_TAB_KALI:
		st->active_tab = 2u;
		return true;
	case CSG_KALI_EV_VERIFY_SCOPE: {
		/* Fail closed: require explicit "target|authorized_scope" payload. */
		st->kali_scope_verified = false;
		if (payload == NULL || payload[0] == '\0') {
			return false;
		}
		const char *sep = strchr(payload, '|');
		if (sep == NULL || sep == payload || sep[1] == '\0') {
			return false;
		}
		size_t tlen = (size_t)(sep - payload);
		if (tlen > 253u) {
			return false;
		}
		char target_buf[254];
		memcpy(target_buf, payload, tlen);
		target_buf[tlen] = '\0';
		st->kali_scope_verified = csg_uikit_kali_scope_validate(target_buf, sep + 1);
		return st->kali_scope_verified;
	}
	case CSG_KALI_EV_TOGGLE_DIFF:
		st->kali_diff_open = !st->kali_diff_open;
		return true;
	case CSG_KALI_EV_SANDBOX_CHECK:
		return st->kali_sandbox_locked;
	default:
		return false;
	}
}

static bool is_valid_scope_hostname(const char *s, size_t len) {
	if (s == NULL || len == 0u || len > 253u) {
		return false;
	}
	if (s[0] == '.' || s[0] == '-' || s[len - 1u] == '.' || s[len - 1u] == '-') {
		return false;
	}
	for (size_t i = 0u; i < len; ++i) {
		char c = s[i];
		bool ok = (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') ||
		          (c >= '0' && c <= '9') || c == '.' || c == '-';
		if (!ok) {
			return false;
		}
		if (c == '.' && i > 0u && s[i - 1u] == '.') {
			return false;
		}
	}
	return true;
}

/*
 * Exact-match or leading-subdomain scope check (zero heap allocation).
 * Accepts target == authorized_scope, or target ending with ".<authorized_scope>".
 * Rejects empty strings, wildcards, colons, scheme injections, and path traversal.
 */
bool csg_uikit_kali_scope_validate(const char *target_host, const char *authorized_scope) {
	if (target_host == NULL || authorized_scope == NULL) {
		return false;
	}
	size_t tlen = strlen(target_host);
	size_t slen = strlen(authorized_scope);
	if (!is_valid_scope_hostname(target_host, tlen) ||
	    !is_valid_scope_hostname(authorized_scope, slen)) {
		return false;
	}
	if (tlen == slen && strcmp(target_host, authorized_scope) == 0) {
		return true;
	}
	if (tlen > slen + 1u &&
	    target_host[tlen - slen - 1u] == '.' &&
	    strcmp(target_host + (tlen - slen), authorized_scope) == 0) {
		return true;
	}
	return false;
}
