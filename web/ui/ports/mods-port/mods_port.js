/*
 * 1:1 Web JS port and drop-in helper for the 15 KNOWN_MODS, ASAR hook sites,
 * getPatchesGate, restoreStockAuthOnce, stripPersonaCustomModels, and seasonal
 * touch row and holiday DOM anchors.
 *
 * Mirrors src/uikit/ports/mods-port/csg_mods_port.c logic and Antigravity
 * 2.43.1 DOM/Tailwind classes verbatim.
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
    title: "Account Profile Bar",
    description: "Show the active authenticated user identity in the bottom-left sidebar and mask native greetings.",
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
    patchTarget: "main.js:L14542,L20720,L20745-L20767",
    stockSymbolOverride: "Stock jetski.seasonalTouches.enabled and holiday-snow-overlay/holiday-frost-overlay mount state",
    ipcOrEndpoint: "jetski.seasonalTouches.enabled",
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
  "--background": "#101010",
  "--card": "#191919",
  "--foreground": "#cccccc",
  "--muted-foreground": "#6e6e6e",
  "--border": "#191919",
  "--primary": "#007acc",
  "--primary-foreground": "#ffffff",
  "--error": "#de5555",
  "--secondary": "#272727",
  "--secondary-foreground": "#9d9d9d"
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

const HOLIDAY_HAT_IMG_SRC =
  "data:image/webp;base64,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";

const PARTY_BURST_ITEMS = [
  { emoji: "\uD83C\uDF81", fontSizePx: 19 },
  { emoji: "\uD83C\uDF84", fontSizePx: 18 },
  { emoji: "\uD83C\uDF89", fontSizePx: 18 },
  { emoji: "\u2744\uFE0F", fontSizePx: 15 },
  { emoji: "\uD83C\uDF81", fontSizePx: 15 },
  { emoji: "\u2728", fontSizePx: 13 },
  { emoji: "\u2728", fontSizePx: 12 },
  { emoji: "\u2744\uFE0F", fontSizePx: 12 }
];

function resolveSafeHttpsUrl(rawUrl) {
  if (typeof rawUrl !== "string") return "";
  const trimmed = rawUrl.trim();
  if (!trimmed || !/^https:\/\/[^/\\]/i.test(trimmed)) return "";
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" || parsed.username || parsed.password) return "";
    return parsed.href;
  } catch {
    return "";
  }
}

export function applySnowEffectModState(doc, enabled) {
  if (!doc) return;
  const legacyStyleEl = doc.getElementById(SNOW_MOD_STYLE_ID);
  if (legacyStyleEl) legacyStyleEl.remove();
  if (doc.documentElement?.setAttribute) {
    doc.documentElement.setAttribute("data-seasonal-touches", enabled ? "true" : "false");
  }
}

function escapeHtml(str) {
  return String(str ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function renderSwitchHtml({ checked, disabled = false, evId, modId = "", labelledBy = "", describedBy = "" }) {
  const attrs = [
    'type="button"',
    'role="switch"',
    `aria-checked="${checked ? "true" : "false"}"`,
    `data-ev="${evId}"`
  ];
  if (modId) attrs.push(`data-mod="${escapeHtml(modId)}"`);
  if (disabled) attrs.push("disabled");
  if (labelledBy) attrs.push(`aria-labelledby="${escapeHtml(labelledBy)}"`);
  if (describedBy) attrs.push(`aria-describedby="${escapeHtml(describedBy)}"`);
  const trackBg = checked ? "bg-primary" : "bg-secondary";
  const thumbTranslate = checked ? "translate-x-[24px] rtl:-translate-x-[24px]" : "translate-x-[4px] rtl:-translate-x-[4px]";
  return `<button ${attrs.join(" ")} class="relative inline-flex items-center rounded-full transition-colors duration-200 ease-in-out shrink-0 h-6 w-11 ${trackBg} cursor-pointer"><span class="inline-block rounded-full bg-white transition-transform duration-200 ease-in-out shadow-sm h-4 w-4 ${thumbTranslate}"></span></button>`;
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

  const resolvedUserIdentity =
    typeof opts.userIdentity === "string" && opts.userIdentity.trim()
      ? opts.userIdentity.trim()
      : typeof opts.activeEmail === "string" && opts.activeEmail.trim()
        ? opts.activeEmail.trim()
        : "";
  const resolvedBlogUrl = resolveSafeHttpsUrl(opts.blogUrl || "");
  const resolvedBlogLabel = typeof opts.blogLabel === "string" && opts.blogLabel.trim() ? opts.blogLabel.trim() : "Learn more";

  const state = {
    patchesEnabled: opts.patchesEnabled !== false,
    mods: loadPersistedMods(),
    activeTab: opts.activeTab || "mods",
    seasonalTouchesEnabled: opts.seasonalTouchesEnabled !== false,
    holidayHatOpen: false,
    holidayHatDismissed: false,
    holidayFrostDismissed: false,
    userIdentity: resolvedUserIdentity,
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
    const seasonalOverlaysMounted =
      !gate.disabled && state.mods.snowEffect && state.seasonalTouchesEnabled && !state.holidayFrostDismissed;
    applySnowEffectModState(doc, seasonalOverlaysMounted);

    const hatCardId = "holiday-hat-card-region";
    const hatClosed = !state.holidayHatOpen;

    rootEl.innerHTML = `
      <div id="agy-settings-mods-view" class="p-6 flex flex-col gap-4 w-full max-w-2xl mx-auto">
        <div class="agy-mods-container">
          <div class="flex justify-between items-start gap-4 w-full bg-transparent">
            <div class="flex-1 flex flex-col gap-1 min-w-0 bg-transparent">
              <h2 class="agy-section-title">Mods</h2>
              <div class="agy-card-sub">${gate.disabled ? `Stock mode (${escapeHtml(gate.reason)})` : `Patches active (${enabledCount}/15)`}${state.userIdentity ? ` &middot; ${escapeHtml(state.userIdentity)}` : ""}</div>
            </div>
            <div class="flex items-center gap-2 shrink-0">
              <button type="button" class="agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center bg-secondary text-secondary-foreground hover:text-foreground border-none h-7 text-sm rounded-md gap-1.5 px-2.5" data-ev="2203">Restore Stock Auth</button>
              <button type="button" class="agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center bg-secondary text-secondary-foreground hover:text-foreground border-none h-7 text-sm rounded-md gap-1.5 px-2.5" data-ev="2200">Gate: ${state.patchesEnabled ? "ON" : "OFF"}</button>
              <button type="button" class="agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center bg-primary text-primary-foreground hover:opacity-90 shadow-sm border-none h-7 text-sm rounded-md gap-1.5 px-2.5" data-ev="2202">Reset to Stock</button>
            </div>
          </div>

          <div class="flex items-center gap-2" role="tablist">
            <button type="button" class="agy-button agy-button-xs inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center ${state.activeTab === "mods" ? "bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground hover:text-foreground"} border-none h-6 text-sm rounded-md gap-1 px-2.5" data-ev="2204">Mods (15)</button>
            <button type="button" class="agy-button agy-button-xs inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center ${state.activeTab === "hooks" ? "bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground hover:text-foreground"} border-none h-6 text-sm rounded-md gap-1 px-2.5" data-ev="2205">ASAR Hooks (12)</button>
            <button type="button" class="agy-button agy-button-xs inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center ${state.activeTab === "seasonal" ? "bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground hover:text-foreground"} border-none h-6 text-sm rounded-md gap-1 px-2.5" data-ev="2206">Seasonal (14)</button>
          </div>

          <div class="agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border${state.activeTab === "mods" ? "" : " hidden"}">
            <div class="agy-mods-list">
              ${MOD_DEFINITIONS.map((m) => `
                <div class="agy-card agy-mod-row" data-mod-id="${escapeHtml(m.id)}">
                  <div class="min-w-0 flex-1 flex flex-col gap-0.5">
                    <div class="agy-mod-title font-medium text-foreground">${escapeHtml(m.title)}</div>
                    <div class="agy-mod-desc text-sm text-muted-foreground">${escapeHtml(m.description)}</div>
                  </div>
                  <div class="agy-provider-switch shrink-0">
                    ${renderSwitchHtml({
                      checked: Boolean(state.mods[m.id]),
                      disabled: !state.patchesEnabled,
                      evId: 2201,
                      modId: m.id
                    })}
                  </div>
                </div>
              `).join("")}
            </div>
          </div>

          <div class="agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border${state.activeTab === "hooks" ? "" : " hidden"}">
            <div class="agy-mods-list">
              ${ASAR_HOOK_SITES.map((h) => `
                <div class="agy-card agy-mod-row">
                  <div class="min-w-0 flex-1 flex flex-col gap-0.5">
                    <div class="agy-mod-title font-medium text-foreground">${escapeHtml(h.asarFile)}:L${h.line} (${escapeHtml(h.hookMarker)})</div>
                    <div class="agy-mod-desc text-sm text-muted-foreground">${escapeHtml(h.exportedSymbol)}: ${escapeHtml(h.stockContext)}</div>
                  </div>
                </div>
              `).join("")}
            </div>
          </div>

          <div class="agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border${state.activeTab === "seasonal" ? "" : " hidden"}">
            <div id="appearance-seasonal-touches" class="w-full" data-testid="seasonal-touches-setting-row">
              <div class="py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center">
                <div class="min-w-0 flex-1 flex flex-col gap-0.5">
                  <div class="flex min-w-0 items-center gap-1.5">
                    <span class="min-w-0" id="seasonal-touches-label">Seasonal touches</span>
                  </div>
                  <span class="text-sm text-muted-foreground whitespace-pre-wrap" id="seasonal-touches-description">Small holiday details through Jan 1</span>
                </div>
                <div class="shrink-0">
                  <span class="inline-flex">
                    ${renderSwitchHtml({
                      checked: state.seasonalTouchesEnabled,
                      evId: 2208,
                      labelledBy: "seasonal-touches-label",
                      describedBy: "seasonal-touches-description"
                    })}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div class="relative w-full">
            ${state.holidayHatOpen ? `
              <div aria-hidden="true" data-find-ignore="true" data-testid="holiday-hat-party-burst" class="pointer-events-none absolute overflow-visible select-none z-[5]" style="left: 26px; top: -8px; width: 0px; height: 0px;">
                ${PARTY_BURST_ITEMS.map((item) => `<span class="absolute left-0 top-0 block leading-none" style="font-size: ${item.fontSizePx}px; opacity: 0;">${item.emoji}</span>`).join("")}
              </div>
            ` : ""}
            <button type="button" data-testid="holiday-hat-button" aria-label="Holiday gift" aria-expanded="${state.holidayHatOpen ? "true" : "false"}" aria-controls="${hatCardId}" data-ev="2209" class="absolute left-0 top-0 cursor-pointer select-none rounded-xl border-0 bg-transparent p-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring z-[5]" style="width: 70px; transform: translate(${state.holidayHatOpen ? "-10px, -36px" : "-34px, -42px"}); transform-origin: 62% 88%; filter: drop-shadow(rgba(0, 0, 0, 0.6) 0px 5px 7px); opacity: ${state.holidayHatDismissed ? "0" : "1"}; pointer-events: ${state.holidayHatDismissed ? "none" : "auto"}; transition: opacity 300ms;">
              <img src="${HOLIDAY_HAT_IMG_SRC}" alt="" draggable="false" class="pointer-events-none block h-auto w-full select-none" style="transform: rotate(-18deg); transform-origin: 62% 88%;" />
            </button>
            <div id="${hatCardId}" role="region" aria-label="Holiday reset gift"${hatClosed ? ' aria-hidden="true"' : ""} data-testid="holiday-hat-card-wrapper" data-open="${state.holidayHatOpen ? "true" : "false"}" class="relative overflow-hidden" style="height: ${state.holidayHatOpen ? "auto" : "0px"}; margin-inline: 14px; transition: height 460ms cubic-bezier(0.22, 1, 0.36, 1);">
              <div data-testid="holiday-hat-card" class="rounded-t-2xl border border-border border-b-0 bg-card text-foreground" style="padding: 14px 16px 19px;">
                <div class="flex items-start gap-3">
                  <span aria-hidden="true" class="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-secondary text-secondary-foreground">
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M440-142.77q-112.54-14.62-186.27-99.15T180-440q0-61 24.08-116.88t67.46-98.19l42.77,42.77q-36.85,33.62-55.58,78.04T240-440q0,88 56.19,155.12T440-202.77v60ZM520-142v-60q86.62-17.54 143.31-83.96T720-440q0-100-70-170T480-680H465.85l54,54l-42.15,42.15L351.54-710L477.69-836.15L519.85-794l-54,54H480q125.54,0 212.77,87.23T780-440q0,112.92-73.92,197.08T520-142Z"></path></svg>
                  </span>
                  <div class="min-w-0 flex-1">
                    <div data-testid="holiday-hat-title" class="text-sm font-medium text-foreground">A holiday reset, on us</div>
                    <div data-testid="holiday-hat-subtitle" class="mt-0.5 text-xs text-muted-foreground">Your Gemini usage limits have been reset!</div>
                  </div>
                  <button ${hatClosed ? 'disabled="" tabindex="-1"' : ""} class="agy-button agy-button-icon-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 ${hatClosed ? "pointer-events-none " : ""}bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary h-5 w-5 shrink-0 flex items-center justify-center rounded-md ms-auto shrink-0" aria-label="Hide holiday hat" type="button" data-testid="holiday-hat-close-button" data-ev="2210">
                    <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z"></path></svg>
                  </button>
                </div>
                <div class="mt-3 flex flex-wrap items-center gap-2 ps-10" style="visibility: visible;">
                  <button ${hatClosed ? 'disabled="" tabindex="-1"' : ""} class="agy-button agy-button-xs inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 ${hatClosed ? "pointer-events-none " : ""}bg-primary text-primary-foreground hover:opacity-90 shadow-sm border-none h-6 text-sm rounded-md gap-1 px-2.5" type="button" data-testid="holiday-hat-celebrate-button">Got it</button>
                  ${state.holidayHatOpen && resolvedBlogUrl ? `<a class="agy-button agy-button-xs inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary h-6 text-sm rounded-md gap-1 px-2.5" href="${escapeHtml(resolvedBlogUrl)}" target="_blank" rel="noopener noreferrer" data-testid="holiday-hat-blog-link">${escapeHtml(resolvedBlogLabel)}</a>` : ""}
                </div>
              </div>
            </div>
            ${seasonalOverlaysMounted ? `
              <div class="surface-composer relative flex flex-col p-px rounded-2xl bg-card-border">
                <div data-testid="holiday-snow-overlay" data-context-fraction="0.00" class="pointer-events-none absolute inset-0 z-[2]" style="contain: layout; --snow-ridge-top: -8px; --snow-dismiss-top: -97px;">
                  <canvas aria-hidden="true" class="pointer-events-none absolute block" width="800" height="124" style="left: -16px; top: -101px; width: 800px; height: 124px;"></canvas>
                  <div data-testid="holiday-snow-ridge-hit" class="pointer-events-auto absolute left-4 right-4 h-[8px]" style="top: var(--snow-ridge-top, -8px);"></div>
                  <button type="button" data-testid="holiday-frost-dismiss-button" aria-label="Hide Seasonal Touches" data-ev="2208" class="absolute z-[3] flex h-5 w-5 cursor-pointer items-center justify-center rounded-full border border-border bg-card/90 text-muted-foreground shadow-sm transition-[opacity,background-color] duration-150 hover:bg-secondary hover:text-foreground focus:pointer-events-auto focus:opacity-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring pointer-events-auto can-hover:pointer-events-none can-hover:opacity-0" style="top: var(--snow-dismiss-top, -97px); right: -12px;">
                    <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z"></path></svg>
                  </button>
                </div>
                <div class="surface-composer-card relative z-[1] flex flex-col gap-0 p-1 rounded-[calc(theme(borderRadius.2xl)-1px)] bg-card">
                  <div aria-hidden="true" data-testid="holiday-frost-overlay" class="pointer-events-none absolute inset-0 -z-[1] overflow-hidden rounded-[inherit]">
                    <canvas class="absolute left-0 top-0 block"></canvas>
                  </div>
                </div>
              </div>
            ` : ""}
          </div>
        </div>
      </div>
    `;
  }

  rootEl.addEventListener("click", (ev) => {
    const el = ev.target.closest("[data-ev]");
    if (!el) return;
    const evId = Number(el.dataset.ev);
    if (evId === 2200) {
      state.patchesEnabled = !state.patchesEnabled;
      render();
    } else if (evId === 2201) {
      if (!state.patchesEnabled) return;
      const key = el.dataset.mod;
      if (KNOWN_MODS.includes(key)) {
        state.mods[key] = !state.mods[key];
        persistMods(state.mods);
        render();
      }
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
    }
  });

  render();
  return { getState: () => state, getGate: currentGate, render };
}

export function initModsPort(opts = {}) {
  const doc = opts.document || (typeof document !== "undefined" ? document : null);
  if (!doc) return null;
  const target = opts.rootEl || doc.getElementById("agy-settings-mods-view");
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
