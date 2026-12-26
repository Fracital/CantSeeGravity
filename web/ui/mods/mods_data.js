/*
 * Authoritative data tables for Mods & Patch Separation (Stock vs KNOWN_MODS)
 * and Kali / Security Tooling Surfaces (DESIGN).
 * Mirrors src/uikit/mods/csg_uikit_mods.c.
 */

export const KNOWN_MODS = [
  {
    index: 0,
    key: "accountSwitcher",
    displayName: "Account Switcher & Proxy",
    checklistId: "mod-separation-0006",
    artifact: "parity/reverse/asar/dist/customPatches.js",
    line: 59,
    layer: "Main & Proxy",
    patchTarget: "languageServer.js:L253,L324; customPatches.js:L1340-L1527 (agy-account:* IPC); live.css:L4144",
    stockOverride: "languageServer.startAndMonitorLanguageServer spawnArgs & ~/.gemini stock OAuth token",
    behavior: "Starts local accountProxy.js, routes Cloud Code endpoints through localhost proxy, and exposes multi-profile switching, usage rings, and remote bundle sync.",
    enableDisable: "Config key mods.accountSwitcher (restart required). Standing down calls restoreStockAuthOnce() (L174).",
    defaultPriority: 1,
    conflicts: ["personaMod", "tokenmaxxing"],
    requiresRestart: true
  },
  {
    index: 1,
    key: "neonModelLock",
    displayName: "Neon Model Lock",
    checklistId: "mod-separation-0007",
    artifact: "parity/reverse/asar/dist/customPatches.js",
    line: 60,
    layer: "Renderer Live",
    patchTarget: "customPatches.js:L3116-L3215 (applyLivePatchInner -> live.js); live.css:L7634",
    stockOverride: "Renderer model-selector-trigger default model selection state",
    behavior: "Locks the active conversation model picker to Gemini Neon across new chats and reconnects unless overridden by personaMod.",
    enableDisable: "Config key mods.neonModelLock (live toggle via live.js watcher at L3285-L3310). Off in stock mode.",
    defaultPriority: 2,
    conflicts: ["personaMod", "modelFallback"],
    requiresRestart: false
  },
  {
    index: 2,
    key: "darcyIdentity",
    displayName: "Darcy Identity Branding",
    checklistId: "mod-separation-0008",
    artifact: "parity/reverse/asar/dist/customPatches.js",
    line: 61,
    layer: "Renderer Live",
    patchTarget: "customPatches.js:L1523 (agy-account:getIdentity); live.js; live.css:L6106",
    stockOverride: "Stock account profile badge and sidebar identity header",
    behavior: "Replaces sidebar profile label and dropdown workspace tools with custom identity metadata returned by agy-account:getIdentity.",
    enableDisable: "Config key mods.darcyIdentity (live toggle via live.js). Stock mode renders Google account profile unchanged.",
    defaultPriority: 3,
    conflicts: [],
    requiresRestart: false
  },
  {
    index: 3,
    key: "customTheme",
    displayName: "Custom Theme & Live Backgrounds",
    checklistId: "mod-separation-0009",
    artifact: "parity/reverse/asar/dist/customPatches.js",
    line: 62,
    layer: "CSS & FX",
    patchTarget: "customPatches.js:L3149-L3186 (insertCSS live.css + backgrounds.js); live.css:L2249,L3310",
    stockOverride: "Root :root CSS variables, data-agy-theme attribute, and .surface-composer background",
    behavior: "Injects live.css and backgrounds.js shader/image layers, glass surfaces, and visual theme preset strip.",
    enableDisable: "Config key mods.customTheme (live toggle; removeInsertedCSS removes injected stylesheet at L3166-L3173).",
    defaultPriority: 4,
    conflicts: ["snowEffect"],
    requiresRestart: false
  },
  {
    index: 4,
    key: "snowEffect",
    displayName: "Seasonal Snow & Frost Layer",
    checklistId: "mod-separation-0010",
    artifact: "parity/reverse/asar/dist/customPatches.js",
    line: 63,
    layer: "CSS & FX",
    patchTarget: "live.css:L2107-L2150 ([data-testid=holiday-snow-overlay], [data-testid=holiday-frost-overlay]); main.js:L14542,L20745-L20767",
    stockOverride: "Stock jetski.seasonalTouches.enabled preference & holiday-snow-overlay compositor containment",
    behavior: "Promotes holiday-snow-overlay and holiday-frost-overlay canvases to GPU layers while decoupling seasonal overlays from stock theme.",
    enableDisable: "Config key mods.snowEffect plus stock key jetski.seasonalTouches.enabled (main.js:L14542). Both default off in stock parity.",
    defaultPriority: 5,
    conflicts: ["customTheme"],
    requiresRestart: false
  },
  {
    index: 5,
    key: "onboardingBypass",
    displayName: "Onboarding Modal Bypass",
    checklistId: "mod-separation-0011",
    artifact: "parity/reverse/asar/dist/customPatches.js",
    line: 64,
    layer: "Storage Sync",
    patchTarget: "main.js:L434 (registerMainStorage); remote/hostStores.js:L77,L172; customPatches.js:L852-L899",
    stockOverride: "StorageManager items agy.onboarding.welcomeModalSeen, jetski.onboarding.cloudResourceDisclosureSeen, ide-install-wizard-shown",
    behavior: "Writes onboarding suppression flags into main StorageManager and remote hostStores on startup and account state change.",
    enableDisable: "Config key mods.onboardingBypass (restart required for startup store hydration). Stock mode leaves flags untouched.",
    defaultPriority: 6,
    conflicts: [],
    requiresRestart: true
  },
  {
    index: 6,
    key: "instantSettings",
    displayName: "Instant Settings Panel",
    checklistId: "mod-separation-0012",
    artifact: "parity/reverse/asar/dist/customPatches.js",
    line: 65,
    layer: "Renderer Live",
    patchTarget: "customPatches.js:L3188-L3215 (live.js, cosUi.js); live.css:L2477-L2651",
    stockOverride: "Stock /settings route transition and settings search input",
    behavior: "Pre-hydrates settings tabs and injects quick-search and Mods settings page inside the Settings modal.",
    enableDisable: "Config key mods.instantSettings (live toggle via live.js). Stock mode uses standard /settings route.",
    defaultPriority: 7,
    conflicts: [],
    requiresRestart: false
  },
  {
    index: 7,
    key: "multiMonitor",
    displayName: "Multi-Monitor Split Windows",
    checklistId: "mod-separation-0013",
    artifact: "parity/reverse/asar/dist/customPatches.js",
    line: 66,
    layer: "Window Manager",
    patchTarget: "customPatches.js:L53,L683-L775,L1751-L1794 (agy-multimonitor:* IPC), L3269,L3354; live.css:L6367",
    stockOverride: "utils.createWindow single-hub BrowserWindow lifecycle and windowState bounds",
    behavior: "Loads multiMonitor.js MultiMonitorController for primary/secondary hub windows, display snapping, pane pinning, and rebalancing.",
    enableDisable: "Config key mods.multiMonitor and IPC agy-multimonitor:set-enabled (L1756). Hot-reloads via fs.watch on multiMonitor.js (L3269).",
    defaultPriority: 8,
    conflicts: ["browserTabBar"],
    requiresRestart: false
  },
  {
    index: 8,
    key: "browserTabBar",
    displayName: "Browser Tab Bar & Vertical Strip",
    checklistId: "mod-separation-0014",
    artifact: "parity/reverse/asar/dist/customPatches.js",
    line: 67,
    layer: "Renderer Live",
    patchTarget: "customPatches.js:L3293 (tabStrip.js watcher); live.css:L4644-L5590",
    stockOverride: "Stock top pane titlebar and native left sidebar conversation list layout",
    behavior: "Injects Chromium-style repositionable tab strip, pinned tabs, folder groups, and split-screen drag overlay via tabStrip.js.",
    enableDisable: "Config key mods.browserTabBar (live toggle via tabStrip.js watcher at L3293). Stock mode keeps native sidebar.",
    defaultPriority: 9,
    conflicts: ["multiMonitor"],
    requiresRestart: false
  },
  {
    index: 9,
    key: "tabAutocomplete",
    displayName: "Tab Autocomplete Ghost Text",
    checklistId: "mod-separation-0015",
    artifact: "parity/reverse/asar/dist/customPatches.js",
    line: 68,
    layer: "Renderer Live",
    patchTarget: "customPatches.js:L3294 (tabAutocomplete.js watcher); live.css:L6955",
    stockOverride: "Composer lexical textarea Tab keydown handler",
    behavior: "Attaches inline ghost-text completion overlay to the chat composer and accepts predictions on Tab.",
    enableDisable: "Config key mods.tabAutocomplete (live toggle via tabAutocomplete.js watcher at L3294). Stock mode leaves Tab unbound.",
    defaultPriority: 10,
    conflicts: [],
    requiresRestart: false
  },
  {
    index: 10,
    key: "personaMod",
    displayName: "Persona & Custom Models Proxy",
    checklistId: "mod-separation-0016",
    artifact: "parity/reverse/asar/dist/customPatches.js",
    line: 69,
    layer: "Main & Proxy",
    patchTarget: "customPatches.js:L132-L173 (stripPersonaCustomModels), L1431,L1649 (/_agy/persona/), L2189,L3208; live.css:L7487-L7634",
    stockOverride: "~/.gemini/antigravity/antigravity_state.pbtxt custom_models_config & model picker rows",
    behavior: "Exposes window.__agyPersonaProxyBase, injects MiniMax/Kali/custom persona models into model picker, and syncs persona config to remote hosts.",
    enableDisable: "Config key mods.personaMod (restart required for LS state). Stock mode invokes scrubStockModelState() (L158) to strip custom_models_config.",
    defaultPriority: 11,
    conflicts: ["accountSwitcher", "neonModelLock"],
    requiresRestart: true
  },
  {
    index: 11,
    key: "modelFallback",
    displayName: "Automatic Model Fallback",
    checklistId: "mod-separation-0017",
    artifact: "parity/reverse/asar/dist/customPatches.js",
    line: 70,
    layer: "Main & Proxy",
    patchTarget: "customPatches.js:L1886-L1898 (accountProxy.js); L3018-L3048 (prepareLanguageServerSpawn)",
    stockOverride: "Cloud Code upstream model dispatch on HTTP 429/503 errors",
    behavior: "Intercepts upstream model rate-limit or capacity failures in accountProxy.js and retries with the configured fallback model chain.",
    enableDisable: "Config key mods.modelFallback (requires active accountProxy.js). Stock mode surfaces upstream errors directly.",
    defaultPriority: 12,
    conflicts: ["neonModelLock", "orchestratorQuotaFallback"],
    requiresRestart: false
  },
  {
    index: 12,
    key: "orchestratorQuotaFallback",
    displayName: "Orchestrator Quota Fallback",
    checklistId: "mod-separation-0018",
    artifact: "parity/reverse/asar/dist/customPatches.js",
    line: 71,
    layer: "Main & Proxy",
    patchTarget: "customPatches.js:L1376 (agy-account:usage), L1409 (agy-account:setAutoSwitch)",
    stockOverride: "Orchestrator model quota check and account rotation policy",
    behavior: "Detects Orchestrator quota exhaustion and rotates accounts or steps down to a secondary tier before failing the turn.",
    enableDisable: "Config key mods.orchestratorQuotaFallback (live config via agy-account:saveConfig at L1426). Disabled in stock mode.",
    defaultPriority: 13,
    conflicts: ["modelFallback"],
    requiresRestart: false
  },
  {
    index: 13,
    key: "tokenmaxxing",
    displayName: "Tokenmaxxing Context & Proxy",
    checklistId: "mod-separation-0019",
    artifact: "parity/reverse/asar/dist/customPatches.js",
    line: 72,
    layer: "Main & Proxy",
    patchTarget: "customPatches.js:L1651 (/_agy/tokenmaxxing/ -> /account/tokenmaxxing/)",
    stockOverride: "Default prompt caching and context window budget in Cloud Code proxy",
    behavior: "Routes /_agy/tokenmaxxing/* proxy API requests for aggressive prompt cache breakpoint reuse and multi-provider token budgeting.",
    enableDisable: "Config key mods.tokenmaxxing (requires active accountProxy.js). Disabled completely when patches gate is off.",
    defaultPriority: 14,
    conflicts: ["accountSwitcher"],
    requiresRestart: false
  },
  {
    index: 14,
    key: "voiceAgent",
    displayName: "Hey Agent Local Voice",
    checklistId: "mod-separation-0020",
    artifact: "parity/reverse/asar/dist/customPatches.js",
    line: 73,
    layer: "Renderer Live",
    patchTarget: "customPatches.js:L3297 (voiceAgentUi.js watcher); live.css:L2393,L7061",
    stockOverride: "Composer voice-live-pill and mic button audio capture pipeline",
    behavior: "Loads voiceAgentUi.js for local wake-word detection and hands-free dictation integrated with the composer voice pill.",
    enableDisable: "Config key mods.voiceAgent (live toggle via voiceAgentUi.js watcher at L3297). Stock mode uses native voice pill.",
    defaultPriority: 15,
    conflicts: [],
    requiresRestart: false
  }
];

export const SEASONAL_ANCHORS = [
  { id: "mod-separation-0001", testId: "holiday-hat-button", label: "Holiday gift (70x54 at 656,818)", artifact: "parity/dom/controls.json#idx71" },
  { id: "mod-separation-0002", testId: "holiday-hat-close-button", label: "Hide holiday hat (20x20 at 1382,858)", artifact: "parity/dom/controls.json#idx72" },
  { id: "mod-separation-0003", testId: "seasonal-touches-setting-row", label: "jetski.seasonalTouches.enabled", artifact: "parity/reverse/bundles/main.js:L14542" },
  { id: "mod-separation-0021", testId: "holiday-frost-dismiss-button", label: "Dismiss frost button", artifact: "parity/reverse/bundles/main.js:L20767" },
  { id: "mod-separation-0022", testId: "holiday-frost-overlay", label: "Holiday frost overlay", artifact: "parity/reverse/bundles/main.js:L20745" },
  { id: "mod-separation-0023", testId: "holiday-hat-blog-link", label: "Holiday hat blog link", artifact: "parity/reverse/bundles/main.js:L20711" },
  { id: "mod-separation-0025", testId: "holiday-hat-card", label: "Holiday hat card", artifact: "parity/reverse/bundles/main.js:L20714" },
  { id: "mod-separation-0026", testId: "holiday-hat-card-wrapper", label: "Holiday hat card wrapper", artifact: "parity/reverse/bundles/main.js:L20713" },
  { id: "mod-separation-0027", testId: "holiday-hat-celebrate-button", label: "Celebrate button", artifact: "parity/reverse/bundles/main.js:L20716" },
  { id: "mod-separation-0029", testId: "holiday-hat-party-burst", label: "Party burst particles", artifact: "parity/reverse/bundles/main.js:L20719" },
  { id: "mod-separation-0030", testId: "holiday-hat-subtitle", label: "Holiday hat subtitle", artifact: "parity/reverse/bundles/main.js:L20715" },
  { id: "mod-separation-0031", testId: "holiday-hat-title", label: "Holiday hat title", artifact: "parity/reverse/bundles/main.js:L20715" },
  { id: "mod-separation-0032", testId: "holiday-snow-overlay", label: "Holiday snow overlay", artifact: "parity/reverse/bundles/main.js:L20766" },
  { id: "mod-separation-0033", testId: "holiday-snow-ridge-hit", label: "Holiday snow ridge hit", artifact: "parity/reverse/bundles/main.js:L20766" }
];

/* Real providers verbatim from src/providers/csg_provider_table.c */
export const REAL_PROVIDERS = [
  { slug: "antigravity",  displayName: "Google Antigravity", baseUrl: "https://daily-cloudcode-pa.googleapis.com" },
  { slug: "gemini-cli",   displayName: "Gemini CLI",         baseUrl: "https://cloudcode-pa.googleapis.com" },
  { slug: "ai-studio",    displayName: "Google AI Studio",   baseUrl: "https://generativelanguage.googleapis.com" },
  { slug: "claude-code",  displayName: "Claude Code",        baseUrl: "https://api.anthropic.com" },
  { slug: "minimax-code", displayName: "MiniMax Agent",      baseUrl: "https://agent.minimax.io" },
  { slug: "opencode",     displayName: "OpenCode",           baseUrl: "https://opencode.ai" },
  { slug: "freebuff",     displayName: "Freebuff",           baseUrl: "https://api.codebuff.com" }
];

/* Real tool routes verbatim from src/adapter/csg_tool_adapter.h + csg_tool_adapter.c */
export const KALI_TOOL_ROUTES = [
  { generic: "read_file",          antigravity: "read_file",        claudeCode: "Read",            geminiCli: "read_file",          category: "inspection",  scopeGate: false },
  { generic: "write_file",         antigravity: "write_file",       claudeCode: "Write",           geminiCli: "write_file",         category: "artifact",    scopeGate: true },
  { generic: "edit_file",          antigravity: "edit_file",        claudeCode: "Edit",            geminiCli: "replace",            category: "remediation", scopeGate: true },
  { generic: "run_command",        antigravity: "run_command",      claudeCode: "Bash",            geminiCli: "run_shell_command",  category: "audit-exec",  scopeGate: true },
  { generic: "grep_search",        antigravity: "grep_search",      claudeCode: "Grep",            geminiCli: "grep_search",        category: "static-scan", scopeGate: false },
  { generic: "glob_files",         antigravity: "find_by_name",     claudeCode: "Glob",            geminiCli: "glob",               category: "discovery",   scopeGate: false },
  { generic: "list_dir",           antigravity: "list_dir",         claudeCode: "Glob",            geminiCli: "list_directory",     category: "discovery",   scopeGate: false },
  { generic: "web_search",         antigravity: "search_web",       claudeCode: "WebSearch",       geminiCli: "google_web_search",  category: "advisory",    scopeGate: true },
  { generic: "web_fetch",          antigravity: "read_url_content", claudeCode: "WebFetch",        geminiCli: "web_fetch",          category: "advisory",    scopeGate: true },
  { generic: "spawn_agent",        antigravity: "invoke_subagent",  claudeCode: "Agent",           geminiCli: "invoke_agent",       category: "orchestrate", scopeGate: true },
  { generic: "ask_user",           antigravity: "notify_user",      claudeCode: "AskUserQuestion", geminiCli: "ask_user",           category: "approval",    scopeGate: false },
  { generic: "write_todos",        antigravity: "write_file",       claudeCode: "TodoWrite",       geminiCli: "write_todos",        category: "tracking",    scopeGate: false },
  { generic: "enter_plan_mode",    antigravity: "(unsupported)",    claudeCode: "EnterPlanMode",   geminiCli: "enter_plan_mode",    category: "planning",    scopeGate: false },
  { generic: "exit_plan_mode",     antigravity: "(unsupported)",    claudeCode: "ExitPlanMode",    geminiCli: "exit_plan_mode",     category: "planning",    scopeGate: false },
  { generic: "mcp_list_resources", antigravity: "list_resources",   claudeCode: "(unsupported)",   geminiCli: "list_mcp_resources", category: "mcp-audit",   scopeGate: true },
  { generic: "mcp_read_resource",  antigravity: "read_resource",    claudeCode: "(unsupported)",   geminiCli: "read_mcp_resource",  category: "mcp-audit",   scopeGate: true },
  { generic: "end_turn",           antigravity: "(unsupported)",    claudeCode: "(unsupported)",   geminiCli: "complete_task",      category: "lifecycle",   scopeGate: false }
];

export const KALI_DESIGN_SURFACES = [
  {
    id: "kali-security-0001",
    title: "Security Audit Command Routing",
    artifact: "src/adapter/csg_tool_adapter.h",
    status: "DESIGN",
    summary: "Maps canonical csg_generic_tool_id_t calls across all 7 real providers without inventing tool names."
  },
  {
    id: "kali-security-0002",
    title: "Authorized Target Scope Verification Gate",
    artifact: "src/net/csg_transport.h",
    status: "DESIGN",
    summary: "Pre-execution allowlist gate bound to csg_transport state; blocks out-of-scope targets before dispatch."
  },
  {
    id: "kali-security-0003",
    title: "Security Tool Output Panel & Diff Viewer",
    artifact: "src/ide/csg_ide.h",
    status: "DESIGN",
    summary: "Structured review panel and unified diff inspector mounted in CSG_PANEL_REVIEW / CSG_PANEL_TERMINAL."
  },
  {
    id: "kali-security-0004",
    title: "Isolated Security Scan Execution Sandbox",
    artifact: "src/providers/csg_harness.h",
    status: "DESIGN",
    summary: "Deterministic session UUID and environment isolation using csg_harness_env_t and csg_harness_deterministic_uuid."
  }
];
