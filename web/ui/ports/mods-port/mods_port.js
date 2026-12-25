/*
 * 1:1 Web JS port and drop-in helper for the 15 KNOWN_MODS, ASAR hook sites,
 * getPatchesGate, restoreStockAuthOnce, stripPersonaCustomModels, seasonal
 * touch row and holiday DOM anchors, and clearly separated Kali (OURS / DESIGN)
 * surfaces.
 *
 * Mirrors src/uikit/ports/mods-port/csg_mods_port.c node-for-node,
 * event-for-event, and token-for-token.
 */

export const DEFAULT_LS_GOMEMLIMIT = "12GiB";
export const DEFAULT_LS_GOGC = "50";
export const SNOW_MOD_STYLE_ID = "agy-mod-snow-style";
export const MODS_CACHE_KEY = "agy.modsCache.v1";
export const SAVED_BG_BEFORE_DISABLE_KEY = "agy.savedBgBeforeDisable.v1";

export const KNOWN_MODS = [
  "accountSwitcher",
  "neonModelLock",
  "darcyIdentity",
  "customTheme",
  "snowEffect",
  "onboardingBypass",
  "instantSettings",
  "multiMonitor",
  "browserTabBar",
  "tabAutocomplete",
  "personaMod",
  "modelFallback",
  "orchestratorQuotaFallback",
  "tokenmaxxing",
  "voiceAgent"
];

export const DEFAULT_MODS = {
  accountSwitcher: true,
  neonModelLock: true,
  darcyIdentity: true,
  customTheme: true,
  snowEffect: true,
  onboardingBypass: true,
  instantSettings: true,
  multiMonitor: true,
  browserTabBar: true,
  tabAutocomplete: true,
  personaMod: true,
  modelFallback: false,
  orchestratorQuotaFallback: true,
  tokenmaxxing: true,
  voiceAgent: true
};

export const MOD_DEFINITIONS = [
  {
    index: 0,
    id: "accountSwitcher",
    title: "Antigravity Account Switcher",
    description: "Work and personal Antigravity account pool with automatic cooldown rotation.",
    customPatchesLine: 59,
    liveJsLine: 19209,
    patchTarget: "languageServer.js:L253,L324; customPatches.js:L1340-L1527 (agy-account:* IPC)",
    stockSymbolOverride: "languageServer.startAndMonitorLanguageServer spawnArgs and ~/.gemini stock OAuth token",
    ipcOrEndpoint: "ipc:agy-account:status,usage,switch,setAutoSwitch,saveLocalProfile",
    defaultEnabled: true,
    requiresRestart: true
  },
  {
    index: 1,
    id: "neonModelLock",
    title: "Model Lock (Orchestrator / Neon / Helium / Hydrogen + Sonnet)",
    description: "Lock the model picker to Orchestrator, Gemini Neon/Helium/Hydrogen (Medium/Low), and Claude Sonnet (Medium/Low), defaulting to Gemini Neon (Medium).",
    customPatchesLine: 60,
    liveJsLine: 19214,
    patchTarget: "customPatches.js:L3116-L3215 (applyLivePatchInner -> live.js); live.css:L7634",
    stockSymbolOverride: "Renderer model-selector-trigger default model selection and picker filter",
    ipcOrEndpoint: "live.js:neonModelLock",
    defaultEnabled: true,
    requiresRestart: false
  },
  {
    index: 2,
    id: "darcyIdentity",
    title: "Darcy Reed Profile Bar",
    description: "Show Darcy Reed Ultra in the bottom-left sidebar and mask native greetings.",
    customPatchesLine: 61,
    liveJsLine: 19219,
    patchTarget: "customPatches.js:L1523 (agy-account:getIdentity); live.js:L19435,L20865; live.css:L6106",
    stockSymbolOverride: "Stock account profile badge, sidebar identity header, and native greetings",
    ipcOrEndpoint: "ipc:agy-account:getIdentity",
    defaultEnabled: true,
    requiresRestart: false
  },
  {
    index: 3,
    id: "customTheme",
    title: "Themes & Frosted Glass",
    description: "Custom color themes, frosted glass surfaces, and WebGL/canvas background shaders.",
    customPatchesLine: 62,
    liveJsLine: 19224,
    patchTarget: "customPatches.js:L3149-L3186 (insertCSS live.css + backgrounds.js); live.js:L19366",
    stockSymbolOverride: "Root :root CSS variables, body[data-agy-theme], and .surface-composer background",
    ipcOrEndpoint: "live.css + backgrounds.js + agy.savedBgBeforeDisable.v1",
    defaultEnabled: true,
    requiresRestart: false
  },
  {
    index: 4,
    id: "snowEffect",
    title: "Holiday Snow & Frost",
    description: "Animated snow particles and composer frost cap.",
    customPatchesLine: 63,
    liveJsLine: 19229,
    patchTarget: "live.css:L2107-L2150; live.js:L19350 (agy-mod-snow-style); main.js:L14542,L20745-L20767",
    stockSymbolOverride: "Stock jetski.seasonalTouches.enabled and holiday-snow-overlay/holiday-frost-overlay display",
    ipcOrEndpoint: "style#agy-mod-snow-style",
    defaultEnabled: true,
    requiresRestart: false
  },
  {
    index: 5,
    id: "onboardingBypass",
    title: "Onboarding & Popup Bypass",
    description: "Skip Antigravity welcome/auth loops and auto-accept safe workspace prompts.",
    customPatchesLine: 64,
    liveJsLine: 19234,
    patchTarget: "main.js:L434 (registerMainStorage); remote/hostStores.js:L77,L172; customPatches.js:L852-L899",
    stockSymbolOverride: "StorageManager keys agy.onboarding.welcomeModalSeen, cloudResourceDisclosureSeen, workflows.deprecation_banner_dismissed, ide-install-wizard-shown, lastLoginIsGcpTos",
    ipcOrEndpoint: "customPatches.syncOnboardingStorageEverywhere",
    defaultEnabled: true,
    requiresRestart: true
  },
  {
    index: 6,
    id: "instantSettings",
    title: "Instant Settings Injection",
    description: "Inject Settings tabs, Appearance, and profile UI immediately without idle delay.",
    customPatchesLine: 65,
    liveJsLine: 19239,
    patchTarget: "customPatches.js:L3188-L3215 (live.js + cosUi.js); live.css:L2477-L2651",
    stockSymbolOverride: "Stock /settings route hydration and Settings modal tab injection",
    ipcOrEndpoint: "live.js + cosUi.js",
    defaultEnabled: true,
    requiresRestart: false
  },
  {
    index: 7,
    id: "multiMonitor",
    title: "Multi-Monitor Bridge",
    description: "Bridge two taskbar-aware windows across monitors with live active/inactive chat rearrangement.",
    customPatchesLine: 66,
    liveJsLine: 19244,
    patchTarget: "customPatches.js:L53,L683-L775,L1751-L1794 (agy-multimonitor:* IPC), L3269,L3354",
    stockSymbolOverride: "utils.createWindow single-hub BrowserWindow lifecycle and windowState bounds",
    ipcOrEndpoint: "ipc:agy-multimonitor:get-state,set-enabled,update-config,swap,resnap,pin,move,rebalance",
    defaultEnabled: true,
    requiresRestart: false
  },
  {
    index: 8,
    id: "browserTabBar",
    title: "Browser Tab Bar & Repositionable Sidebar",
    description: "Google-style top/bottom/left/right tab strip with folder groups, pinned tabs, drag reorder, and right-click menu.",
    customPatchesLine: 67,
    liveJsLine: 19249,
    patchTarget: "customPatches.js:L3293 (tabStrip.js watcher); live.js:L19453; live.css:L4644-L5590",
    stockSymbolOverride: "Stock top pane titlebar and native left sidebar conversation list layout",
    ipcOrEndpoint: "window.__agyTabStrip",
    defaultEnabled: true,
    requiresRestart: false
  },
  {
    index: 9,
    id: "tabAutocomplete",
    title: "Tab Autocomplete",
    description: "Inline ghost-text completion in the chat composer (Tab to accept, Alt+Right for next word).",
    customPatchesLine: 68,
    liveJsLine: 19254,
    patchTarget: "customPatches.js:L3294 (tabAutocomplete.js watcher); live.css:L6955",
    stockSymbolOverride: "Composer lexical textarea Tab and Alt+Right keydown handlers",
    ipcOrEndpoint: "tabAutocomplete.js",
    defaultEnabled: true,
    requiresRestart: false
  },
  {
    index: 10,
    id: "personaMod",
    title: "Persona Mod & MiniMax Account",
    description: "Load estro.help personas and speak to agents via MiniMax Code OAuth (MiniMax M4) or native agent.",
    customPatchesLine: 69,
    liveJsLine: 19259,
    patchTarget: "customPatches.js:L132-L173 (stripPersonaCustomModels), L1431,L1649 (/_agy/persona/), L3208",
    stockSymbolOverride: "~/.gemini/antigravity/antigravity_state.pbtxt custom_models_config and model picker rows",
    ipcOrEndpoint: "http:/_agy/persona/* + window.__agyPersonaProxyBase",
    defaultEnabled: true,
    requiresRestart: true
  },
  {
    index: 11,
    id: "modelFallback",
    title: "Cross-Provider Fallback & Auto-Routing",
    description: "Automatically route 429/refused requests to other providers (Kali, MiniMax, OpenCode). Off by default so selected models stay selected.",
    customPatchesLine: 70,
    liveJsLine: 19264,
    patchTarget: "customPatches.js:L1886-L1898 (accountProxy.js); L3018-L3048 (prepareLanguageServerSpawn); live.js:L19489,L19508",
    stockSymbolOverride: "Cloud Code upstream model dispatch on HTTP 429/503 errors",
    ipcOrEndpoint: "http:/_agy/fallback + config.fallback.enabled",
    defaultEnabled: false,
    requiresRestart: false
  },
  {
    index: 12,
    id: "orchestratorQuotaFallback",
    title: "Auto-fallback on quota exhausted",
    description: "Automatically respawn quota-exhausted (429 / RESOURCE_EXHAUSTED) subagents on the next healthy model with the same task brief.",
    customPatchesLine: 71,
    liveJsLine: 19269,
    patchTarget: "customPatches.js:L1376 (agy-account:usage), L1409 (agy-account:setAutoSwitch); live.js:L19515",
    stockSymbolOverride: "Orchestrator model quota check and subagent respawn policy",
    ipcOrEndpoint: "http:/_agy/orchestrator/quota-cooldowns",
    defaultEnabled: true,
    requiresRestart: false
  },
  {
    index: 13,
    id: "tokenmaxxing",
    title: "Tokenmaxxing Usage Sync",
    description: "Report Antigravity, MiniMax, and Kali underlying model token usage to tokenmaxxing.sh.",
    customPatchesLine: 72,
    liveJsLine: 19274,
    patchTarget: "customPatches.js:L1651 (/_agy/tokenmaxxing/ -> /account/tokenmaxxing/); live.js:L25161-L25325",
    stockSymbolOverride: "Default Cloud Code proxy usage accounting and OAuth account panel",
    ipcOrEndpoint: "http:/_agy/tokenmaxxing/state,sync,accounts/active,accounts/remove,logout",
    defaultEnabled: true,
    requiresRestart: false
  },
  {
    index: 14,
    id: "voiceAgent",
    title: "Hey Agent (Local Voice)",
    description: "Local wake-word ('Hey Agent') dictation, voice commands, and Kokoro TTS via companion.",
    customPatchesLine: 73,
    liveJsLine: 19279,
    patchTarget: "customPatches.js:L3297 (voiceAgentUi.js watcher); live.css:L2393,L7061",
    stockSymbolOverride: "Composer voice-live-pill and mic button audio capture pipeline",
    ipcOrEndpoint: "voiceAgentUi.js",
    defaultEnabled: true,
    requiresRestart: false
  }
];

export const ASAR_HOOK_SITES = [
  { asarFile: "parity/reverse/asar/dist/main.js", line: 434, hookMarker: "agy-main-storage", exportedSymbol: "registerMainStorage", stockContext: "Registers StorageManager and runs syncOnboardingStorageToStore when patches are enabled" },
  { asarFile: "parity/reverse/asar/dist/main.js", line: 610, hookMarker: "agy-main-patches", exportedSymbol: "attachMainPatches", stockContext: "Starts accountProxy/syncHub/IPC or calls restoreStockAuthOnce() when patches disabled" },
  { asarFile: "parity/reverse/asar/dist/main.js", line: 820, hookMarker: "agy-tray-toggle", exportedSymbol: "registerTrayRuntime, toggleTray, buildTrayActions", stockContext: "Hooks Electron system tray runtime and dynamic tray menu actions" },
  { asarFile: "parity/reverse/asar/dist/languageServer.js", line: 253, hookMarker: "agy-ls-proxy-init", exportedSymbol: "attachMainPatches", stockContext: "Ensures proxy and stock-auth standdown are initialized before LS spawn" },
  { asarFile: "parity/reverse/asar/dist/languageServer.js", line: 324, hookMarker: "agy-ls-proxy", exportedSymbol: "prepareLanguageServerSpawn", stockContext: "Injects GOMEMLIMIT=12GiB/GOGC=50 and rewrites LS spawnArgs for accountProxy" },
  { asarFile: "parity/reverse/asar/dist/utils.js", line: 1386, hookMarker: "agy-custom-patches", exportedSymbol: "attachHubPatches", stockContext: "Attaches live.css/backgrounds.js/cosUi.js/live.js injector and fs.watch to hub BrowserWindow" },
  { asarFile: "parity/reverse/asar/dist/utils.js", line: 1406, hookMarker: "agy-resume-url", exportedSymbol: "getLastLocalHubPath", stockContext: "Resumes last safe local hub path (non-onboarding) when reopening window" },
  { asarFile: "parity/reverse/asar/dist/remote/hostStores.js", line: 77, hookMarker: "AGY_HOST_STORES_HOOK", exportedSymbol: "registerHostStores", stockContext: "Registers remote SSH host storage map for cross-host sync and onboarding suppression" },
  { asarFile: "parity/reverse/asar/dist/remote/hostStores.js", line: 172, hookMarker: "onHostStoreWrite", exportedSymbol: "onHostStoreWrite", stockContext: "Pushes synced storage keys to remote hub with 2500ms echo suppression" },
  { asarFile: "parity/reverse/asar/dist/remote/remoteManager.js", line: 823, hookMarker: "AGY_REMOTE_MANAGER_HOOK", exportedSymbol: "onRemoteConnected", stockContext: "Connects remote sync client and account bundle sync on SSH session ready (also L828)" },
  { asarFile: "parity/reverse/asar/dist/remote/remoteManager.js", line: 1030, hookMarker: "onRemoteConnected", exportedSymbol: "onRemoteConnected", stockContext: "Binds newly opened SSH BrowserWindow to remote sync client and debug error cache" },
  { asarFile: "parity/reverse/asar/dist/remote/remoteManager.js", line: 1166, hookMarker: "onRemoteDisconnected", exportedSymbol: "onRemoteDisconnected", stockContext: "Cleans up remote sync client, timers, and debug error cache on disconnect/dispose (also L1527)" }
];

export const SEASONAL_ANCHORS = [
  { testId: "seasonal-touches-setting-row", refFile: "parity/reverse/bundles/main.js", refLine: 14542, x: 0, y: 0, w: 0, h: 0 },
  { testId: "holiday-hat-button", refFile: "parity/dom/controls.json", refLine: 782, x: 656, y: 818, w: 70, h: 54 },
  { testId: "holiday-hat-close-button", refFile: "parity/dom/controls.json", refLine: 793, x: 1382, y: 858, w: 20, h: 20 },
  { testId: "holiday-hat-blog-link", refFile: "parity/reverse/bundles/main.js", refLine: 20711, x: 0, y: 0, w: 0, h: 0 },
  { testId: "holiday-hat-card-wrapper", refFile: "parity/reverse/bundles/main.js", refLine: 20713, x: 0, y: 0, w: 0, h: 0 },
  { testId: "holiday-hat-card", refFile: "parity/reverse/bundles/main.js", refLine: 20714, x: 0, y: 0, w: 0, h: 0 },
  { testId: "holiday-hat-title", refFile: "parity/reverse/bundles/main.js", refLine: 20715, x: 0, y: 0, w: 0, h: 0 },
  { testId: "holiday-hat-subtitle", refFile: "parity/reverse/bundles/main.js", refLine: 20715, x: 0, y: 0, w: 0, h: 0 },
  { testId: "holiday-hat-celebrate-button", refFile: "parity/reverse/bundles/main.js", refLine: 20716, x: 0, y: 0, w: 0, h: 0 },
  { testId: "holiday-hat-party-burst", refFile: "parity/reverse/bundles/main.js", refLine: 20719, x: 0, y: 0, w: 0, h: 0 },
  { testId: "holiday-hat-hide-menu-item", refFile: "parity/reverse/bundles/main.js", refLine: 20727, x: 0, y: 0, w: 0, h: 0 },
  { testId: "holiday-frost-overlay", refFile: "parity/reverse/bundles/main.js", refLine: 20745, x: 656, y: 833, w: 766, h: 116 },
  { testId: "holiday-snow-overlay", refFile: "parity/reverse/bundles/main.js", refLine: 20766, x: 639, y: 732, w: 800, h: 124 },
  { testId: "holiday-snow-ridge-hit", refFile: "parity/reverse/bundles/main.js", refLine: 20766, x: 0, y: 0, w: 0, h: 0 }
];

export const KALI_SURFACES = [
  {
    checklistId: "kali-security-0001",
    title: "Security Audit Command Routing",
    originTag: "OURS (DESIGN)",
    artifact: "src/adapter/csg_tool_adapter.h",
    summary: "Routes canonical csg_generic_tool_id_t calls across all 7 real providers; not a stock Antigravity feature.",
    isStock: false
  },
  {
    checklistId: "kali-security-0002",
    title: "Authorized Target Scope Verification Gate",
    originTag: "OURS (DESIGN)",
    artifact: "src/net/csg_transport.h",
    summary: "Fail-closed pre-execution scope allowlist gate bound to csg_transport; not a stock Antigravity feature.",
    isStock: false
  },
  {
    checklistId: "kali-security-0003",
    title: "Security Tool Output Panel & Diff Viewer",
    originTag: "OURS (DESIGN)",
    artifact: "src/ide/csg_ide.h",
    summary: "Structured review output and unified diff panel in CSG_PANEL_REVIEW / CSG_PANEL_TERMINAL; not a stock Antigravity feature.",
    isStock: false
  },
  {
    checklistId: "kali-security-0004",
    title: "Isolated Security Scan Execution Sandbox",
    originTag: "OURS (DESIGN)",
    artifact: "src/providers/csg_harness.h",
    summary: "Deterministic session UUID and environment isolation via csg_harness_env_t; not a stock Antigravity feature.",
    isStock: false
  }
];

/* Mirror of csg_mods_port_surface() (surface id 11, events 2200-2299) */
export const SURFACE_ID = 11;
export const SURFACE_TOKENS = {
  "--background": "#070708",
  "--card": "#131317",
  "--foreground": "#ffffff",
  "--muted-foreground": "#87888f",
  "--border": "rgb(255 255 255 / 0.06)",
  "--primary": "#2f71e3",
  "--destructive": "#e23a3a",
  "--ours-badge-bg": "#2a1d0f",
  "--ours-badge-fg": "#f59e0b",
  "--stock-badge-fg": "#22c55e"
};

export const SURFACE_EVENTS = {
  2200: "mods-port:toggle-gate",
  2201: "mods-port:toggle-mod",
  2202: "mods-port:reset-to-stock",
  2203: "mods-port:restore-stock-auth",
  2204: "mods-port:tab-mods",
  2205: "mods-port:tab-hooks",
  2206: "mods-port:tab-seasonal",
  2207: "mods-port:tab-kali",
  2208: "mods-port:seasonal-toggle",
  2209: "mods-port:holiday-gift",
  2210: "mods-port:holiday-hide",
  2211: "mods-port:kali-verify-scope"
};

let patchesGateCache = null;

export function getPatchesGate({ envFlag = "", config = null } = {}) {
  if (patchesGateCache) return patchesGateCache;
  let gate = { disabled: false, reason: "" };
  const trimmed = String(envFlag || "").trim();
  if (trimmed === "1") {
    gate = { disabled: true, reason: "AGY_PATCHES_DISABLED=1" };
  } else if (trimmed !== "0") {
    if (config && typeof config === "object") {
      if (config.patchesEnabled === false) {
        gate = { disabled: true, reason: "patchesEnabled is false" };
      } else if (
        config.mods &&
        typeof config.mods === "object" &&
        KNOWN_MODS.every((id) => config.mods[id] === false)
      ) {
        gate = { disabled: true, reason: "all mods are off" };
      }
    }
  }
  patchesGateCache = gate;
  return gate;
}

export function isPatchesDisabled(opts = {}) {
  return getPatchesGate(opts).disabled;
}

export function resetPatchesGateForTests() {
  patchesGateCache = null;
}

export function stripPersonaCustomModels(pbtxt) {
  const text = String(pbtxt || "");
  const start = /^custom_models_config:\s*\{/m.exec(text);
  if (!start) return null;
  let i = start.index + start[0].length;
  let depth = 1;
  let inStr = false;
  for (; i < text.length && depth > 0; i += 1) {
    const c = text[i];
    if (inStr) {
      if (c === "\\") i += 1;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === "{") depth += 1;
    else if (c === "}") depth -= 1;
  }
  if (depth !== 0) return null;
  if (!/persona:|minimax/i.test(text.slice(start.index, i))) return null;
  let end = i;
  if (text[end] === "\r") end += 1;
  if (text[end] === "\n") end += 1;
  return text.slice(0, start.index) + text.slice(end);
}

export function createStockAuthRestorer() {
  let restored = false;
  let callCount = 0;
  return {
    restoreStockAuthOnce({ pbtxt = null, restoreSessionToken = null } = {}) {
      if (restored) {
        return { executed: false, scrubbed: false, pbtxtOut: pbtxt, tokenRestored: false, callCount };
      }
      restored = true;
      callCount += 1;
      const next = pbtxt === null ? null : stripPersonaCustomModels(pbtxt);
      const tokenRestored = typeof restoreSessionToken === "function" ? Boolean(restoreSessionToken()) : false;
      return {
        executed: true,
        scrubbed: next !== null,
        pbtxtOut: next !== null ? next : pbtxt,
        tokenRestored,
        callCount
      };
    },
    reset() {
      restored = false;
      callCount = 0;
    }
  };
}

export function applyLanguageServerGoEnv(env, fallbackEnv = {}) {
  if (!env || typeof env !== "object") return env;
  const memLimit =
    typeof env.GOMEMLIMIT === "string" && env.GOMEMLIMIT.trim()
      ? env.GOMEMLIMIT.trim()
      : typeof fallbackEnv?.GOMEMLIMIT === "string" && fallbackEnv.GOMEMLIMIT.trim()
        ? fallbackEnv.GOMEMLIMIT.trim()
        : "";
  env.GOMEMLIMIT = memLimit || DEFAULT_LS_GOMEMLIMIT;

  const gogc =
    typeof env.GOGC === "string" && env.GOGC.trim()
      ? env.GOGC.trim()
      : typeof fallbackEnv?.GOGC === "string" && fallbackEnv.GOGC.trim()
        ? fallbackEnv.GOGC.trim()
        : "";
  env.GOGC = gogc || DEFAULT_LS_GOGC;
  return env;
}

export function buildOnboardingSuppressionPatch(activeEmail = null, existing = null) {
  const patch = {
    "agy.onboarding.welcomeModalSeen": "true",
    "jetski.onboarding.cloudResourceDisclosureSeen": "true",
    "agy.workflows.deprecation_banner_dismissed": "true",
    "ide-install-wizard-shown": "true",
    "agy.onboarding.lastLoginIsGcpTos": "false"
  };
  if (typeof activeEmail === "string" && activeEmail.trim()) {
    patch["agy.onboarding.lastLoginUsername"] = activeEmail.trim();
  }
  if (existing && typeof existing === "object") {
    if (existing["agy.onboarding.lastLoginIsGcpTos"] === "true") {
      patch["agy.onboarding.lastLoginIsGcpTos"] = "true";
    }
    if (existing.runInBackground === undefined) {
      patch.runInBackground = "true";
    }
  }
  return patch;
}

export function isPatchableHubUrl(rawUrl) {
  if (typeof rawUrl !== "string") return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed === "about:blank") return false;
  return trimmed.startsWith("http://") || trimmed.startsWith("https://");
}

export function extractSafeHubPath(rawUrl) {
  if (typeof rawUrl !== "string" || !rawUrl) return null;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.hostname !== "127.0.0.1" && parsed.hostname !== "localhost") {
      return null;
    }
    const pathname = parsed.pathname || "/";
    if (pathname.startsWith("/onboarding")) {
      return null;
    }
    return `${pathname}${parsed.search || ""}`;
  } catch {
    return null;
  }
}

export function sanitizeModsObject(rawMods) {
  const out = { ...DEFAULT_MODS };
  if (rawMods && typeof rawMods === "object") {
    for (const key of KNOWN_MODS) {
      if (typeof rawMods[key] === "boolean") {
        out[key] = rawMods[key];
      }
    }
  }
  return out;
}

export function isSeasonalDateActive(now = new Date()) {
  const year = now.getFullYear();
  const month = now.getMonth();
  const day = now.getDate();
  return (year === 2026 && month === 11) || (year === 2027 && month === 0 && day === 1);
}

export function isSeasonalFeatureActive({ featureEnabled, ignoreDate = false, now = new Date() }) {
  return featureEnabled ? Boolean(ignoreDate) || isSeasonalDateActive(now) : false;
}

export function decodeSeasonalTouchesEnabled(storedVal) {
  return storedVal !== "false";
}

export function validateKaliScope(targetHost, authorizedScope) {
  const t = String(targetHost || "").trim();
  const s = String(authorizedScope || "").trim();
  if (!t || !s || t.length > 253 || s.length > 253) return false;
  if (!/^[A-Za-z0-9.:-]+$/.test(t)) return false;
  return t === s || t.endsWith("." + s);
}

export function applySnowEffectModState(doc, enabled) {
  if (!doc) return;
  let styleEl = doc.getElementById(SNOW_MOD_STYLE_ID);
  if (enabled) {
    if (styleEl) styleEl.remove();
    return;
  }
  if (!styleEl) {
    styleEl = doc.createElement("style");
    styleEl.id = SNOW_MOD_STYLE_ID;
    doc.head.appendChild(styleEl);
  }
  styleEl.textContent =
    '[data-testid="holiday-snow-overlay"], [data-testid="holiday-frost-overlay"] { display: none !important; }';
}

function escapeHtml(str) {
  return String(str ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function mountModsPort(rootEl, opts = {}) {
  if (!rootEl) return null;
  const doc = opts.document || rootEl.ownerDocument;
  const restorer = createStockAuthRestorer();

  const storage = opts.storage || (typeof window !== "undefined" ? window.localStorage : null);

  function loadPersistedMods() {
    if (opts.mods) return sanitizeModsObject(opts.mods);
    try {
      const raw = storage?.getItem?.(MODS_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") return sanitizeModsObject(parsed);
      }
    } catch {}
    return sanitizeModsObject(DEFAULT_MODS);
  }

  function persistMods(nextMods) {
    try {
      storage?.setItem?.(MODS_CACHE_KEY, JSON.stringify(sanitizeModsObject(nextMods)));
    } catch {}
  }

  const state = {
    patchesEnabled: opts.patchesEnabled !== false,
    mods: loadPersistedMods(),
    activeTab: opts.activeTab || "mods",
    seasonalTouchesEnabled: opts.seasonalTouchesEnabled !== false,
    holidayHatOpen: false,
    holidayHatDismissed: false,
    holidayFrostDismissed: false,
    kaliTarget: "127.0.0.1",
    kaliScope: "127.0.0.1",
    kaliScopeVerified: null,
    resetCount: 0,
    lastRestoreResult: null
  };

  function currentGate() {
    resetPatchesGateForTests();
    return getPatchesGate({
      envFlag: opts.envFlag || "",
      config: { patchesEnabled: state.patchesEnabled, mods: state.mods }
    });
  }

  function render() {
    const gate = currentGate();
    const enabledCount = KNOWN_MODS.filter((k) => state.mods[k]).length;
    applySnowEffectModState(doc, !gate.disabled && state.mods.snowEffect);

    rootEl.innerHTML = `
      <main id="mods-port-root" class="csg-mp-root">
        <header id="mods-port-header" class="csg-mp-header">
          <h1 id="mods-port-title" class="csg-mp-title">Mods 1:1 Port &amp; Stock Gate</h1>
          <div class="csg-mp-actions">
            <span id="mods-port-gate-badge" class="csg-mp-badge ${gate.disabled ? "is-stock" : "is-modded"}">
              ${gate.disabled ? `STOCK MODE (${escapeHtml(gate.reason)})` : `PATCHES ACTIVE (${enabledCount}/15)`}
            </span>
            <button type="button" id="mods-port-restore-auth" class="csg-mp-btn" data-ev="2203">Restore Stock Auth</button>
            <button type="button" id="mods-port-gate-toggle" class="csg-mp-btn" data-ev="2200">Gate: ${state.patchesEnabled ? "ON" : "OFF"}</button>
            <button type="button" id="mods-port-reset-stock" class="csg-mp-btn csg-mp-danger" data-ev="2202">Reset to Stock</button>
          </div>
        </header>

        <nav id="mods-port-tabs" class="csg-mp-tabs" role="tablist">
          <button type="button" id="mods-port-tab-mods" class="csg-mp-tab${state.activeTab === "mods" ? " is-active" : ""}" data-ev="2204">KNOWN_MODS (15)</button>
          <button type="button" id="mods-port-tab-hooks" class="csg-mp-tab${state.activeTab === "hooks" ? " is-active" : ""}" data-ev="2205">ASAR Hooks (12)</button>
          <button type="button" id="mods-port-tab-seasonal" class="csg-mp-tab${state.activeTab === "seasonal" ? " is-active" : ""}" data-ev="2206">Stock Seasonal (14)</button>
          <button type="button" id="mods-port-tab-kali" class="csg-mp-tab${state.activeTab === "kali" ? " is-active" : ""}" data-ev="2207">Kali / Security (OURS)</button>
        </nav>

        <section id="mods-port-mods-list" class="csg-mp-panel${state.activeTab === "mods" ? "" : " is-hidden"}">
          ${MOD_DEFINITIONS.map((m) => `
            <article class="csg-mp-card" data-mod-id="${escapeHtml(m.id)}">
              <div>
                <strong>${escapeHtml(m.id)}</strong> <span class="csg-mp-meta">L${m.customPatchesLine} | ${escapeHtml(m.title)}</span>
                <div class="csg-mp-desc">${escapeHtml(m.description)}</div>
                <div class="csg-mp-meta">Target: <code>${escapeHtml(m.patchTarget)}</code></div>
                <div class="csg-mp-meta">Stock override: ${escapeHtml(m.stockSymbolOverride)}</div>
              </div>
              <label class="csg-mp-switch">
                <input type="checkbox" data-ev="2201" data-mod="${escapeHtml(m.id)}" ${state.mods[m.id] ? "checked" : ""} ${!state.patchesEnabled ? "disabled" : ""} />
                <span>${state.mods[m.id] ? "On" : "Off"}</span>
              </label>
            </article>
          `).join("")}
        </section>

        <section id="mods-port-hooks-table" class="csg-mp-panel${state.activeTab === "hooks" ? "" : " is-hidden"}">
          <table class="csg-mp-table">
            <thead><tr><th>ASAR File</th><th>Line</th><th>Marker</th><th>Export</th><th>Behavior</th></tr></thead>
            <tbody>
              ${ASAR_HOOK_SITES.map((h) => `
                <tr>
                  <td><code>${escapeHtml(h.asarFile)}</code></td>
                  <td>L${h.line}</td>
                  <td><code>${escapeHtml(h.hookMarker)}</code></td>
                  <td><code>${escapeHtml(h.exportedSymbol)}</code></td>
                  <td>${escapeHtml(h.stockContext)}</td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </section>

        <div id="seasonal-touches-setting-row" class="csg-mp-seasonal-row" data-testid="seasonal-touches-setting-row">
          <span><strong>jetski.seasonalTouches.enabled</strong> (main.js:L14542, default true)</span>
          <button type="button" class="csg-mp-btn" data-ev="2208">${state.seasonalTouchesEnabled ? "Enabled" : "Disabled"}</button>
        </div>
        <button type="button" id="holiday-hat-button" class="csg-mp-holiday-btn" data-testid="holiday-hat-button" data-ev="2209">Holiday gift</button>
        <button type="button" id="holiday-hat-close-button" class="csg-mp-holiday-close" data-testid="holiday-hat-close-button" data-ev="2210">x</button>
        <div id="holiday-hat-card-wrapper" class="csg-mp-holiday-wrapper" data-testid="holiday-hat-card-wrapper" data-open="${state.holidayHatOpen ? "true" : "false"}">
          <div id="holiday-hat-card" class="csg-mp-holiday-card" data-testid="holiday-hat-card">
            <div id="holiday-hat-title" class="csg-mp-holiday-title" data-testid="holiday-hat-title">Holiday Hat Card</div>
            <div id="holiday-hat-subtitle" class="csg-mp-holiday-sub" data-testid="holiday-hat-subtitle">Dismissed: ${state.holidayHatDismissed ? "yes" : "no"}</div>
            <button type="button" id="holiday-hat-celebrate-button" class="csg-mp-btn" data-testid="holiday-hat-celebrate-button">Celebrate</button>
            <a id="holiday-hat-blog-link" class="csg-mp-holiday-link" href="https://antigravity.google" target="_blank" rel="noopener noreferrer" data-testid="holiday-hat-blog-link">Blog</a>
            <div id="holiday-hat-party-burst" class="csg-mp-holiday-burst" data-testid="holiday-hat-party-burst" aria-hidden="true"></div>
          </div>
        </div>
        <div id="holiday-snow-overlay" class="holiday-snow-overlay" data-testid="holiday-snow-overlay">
          <div id="holiday-snow-ridge-hit" class="csg-mp-holiday-ridge" data-testid="holiday-snow-ridge-hit"></div>
        </div>
        <div id="holiday-frost-overlay" class="holiday-frost-overlay" data-testid="holiday-frost-overlay"></div>

        <section id="mods-port-kali-section" class="csg-mp-kali-section">
          <div class="csg-mp-kali-head">
            <h2>Kali / Security Tooling Surfaces</h2>
            <span id="mods-port-kali-origin" class="csg-mp-ours-badge">OURS (DESIGN)</span>
          </div>
          ${KALI_SURFACES.map((k) => `
            <article class="csg-mp-card">
              <div>
                <strong>${escapeHtml(k.checklistId)}</strong>: ${escapeHtml(k.title)}
                <span class="csg-mp-ours-badge">${escapeHtml(k.originTag)}</span>
                <div class="csg-mp-desc">${escapeHtml(k.summary)}</div>
                <div class="csg-mp-meta">Artifact: <code>${escapeHtml(k.artifact)}</code> | Stock: false</div>
              </div>
            </article>
          `).join("")}
          <button type="button" id="mods-port-kali-verify" class="csg-mp-btn" data-ev="2211">Verify Scope (${state.kaliScopeVerified === null ? "unverified" : state.kaliScopeVerified ? "ALLOWED" : "BLOCKED"})</button>
        </section>
      </main>
    `;
  }

  rootEl.addEventListener("click", (ev) => {
    const el = ev.target.closest("[data-ev]");
    if (!el) return;
    const evId = Number(el.dataset.ev);
    if (evId === 2200) {
      state.patchesEnabled = !state.patchesEnabled;
      render();
    } else if (evId === 2202) {
      state.patchesEnabled = false;
      for (const k of KNOWN_MODS) state.mods[k] = false;
      persistMods(state.mods);
      state.seasonalTouchesEnabled = false;
      state.holidayHatDismissed = true;
      state.holidayFrostDismissed = true;
      state.resetCount += 1;
      state.lastRestoreResult = restorer.restoreStockAuthOnce({});
      render();
    } else if (evId === 2203) {
      state.lastRestoreResult = restorer.restoreStockAuthOnce({});
      render();
    } else if (evId === 2204) {
      state.activeTab = "mods";
      render();
    } else if (evId === 2205) {
      state.activeTab = "hooks";
      render();
    } else if (evId === 2206) {
      state.activeTab = "seasonal";
      render();
    } else if (evId === 2207) {
      state.activeTab = "kali";
      render();
    } else if (evId === 2208) {
      state.seasonalTouchesEnabled = !state.seasonalTouchesEnabled;
      render();
    } else if (evId === 2209) {
      state.holidayHatOpen = !state.holidayHatOpen;
      render();
    } else if (evId === 2210) {
      state.holidayHatOpen = false;
      state.holidayHatDismissed = true;
      render();
    } else if (evId === 2211) {
      state.kaliScopeVerified = validateKaliScope(state.kaliTarget, state.kaliScope);
      render();
    }
  });

  rootEl.addEventListener("change", (ev) => {
    const el = ev.target.closest('input[data-ev="2201"]');
    if (!el) return;
    const key = el.dataset.mod;
    if (KNOWN_MODS.includes(key)) {
      state.mods[key] = Boolean(el.checked);
      persistMods(state.mods);
      render();
    }
  });

  render();
  return { getState: () => state, getGate: currentGate, render };
}

export function initModsPort(opts = {}) {
  const doc = opts.document || (typeof document !== "undefined" ? document : null);
  if (!doc) return null;
  const target = opts.rootEl || doc.getElementById("agy-settings-mods-view") || doc.getElementById("mods-port-host");
  if (!target) {
    return { mounted: false, surfaceId: SURFACE_ID, knownMods: KNOWN_MODS.length };
  }
  return mountModsPort(target, { ...opts, document: doc });
}

if (typeof window !== "undefined") {
  window.CsgModsPort = Object.freeze({
    SURFACE_ID,
    KNOWN_MODS,
    DEFAULT_MODS,
    MOD_DEFINITIONS,
    ASAR_HOOK_SITES,
    SEASONAL_ANCHORS,
    KALI_SURFACES,
    SURFACE_TOKENS,
    SURFACE_EVENTS,
    getPatchesGate,
    isPatchesDisabled,
    resetPatchesGateForTests,
    stripPersonaCustomModels,
    createStockAuthRestorer,
    applyLanguageServerGoEnv,
    buildOnboardingSuppressionPatch,
    isPatchableHubUrl,
    extractSafeHubPath,
    sanitizeModsObject,
    isSeasonalDateActive,
    isSeasonalFeatureActive,
    decodeSeasonalTouchesEnabled,
    validateKaliScope,
    applySnowEffectModState,
    mountModsPort,
    initModsPort
  });
}
