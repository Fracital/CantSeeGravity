/*
 * Pure SSR HTML renderers and compact binary ArrayBuffer/DataView state codec
 * for the Antigravity Settings dialog.
 *
 * Verbatim markup, data-testid attributes, SVG icons, and Tailwind classes
 * extracted from parity/dom/live_rip/settings.html and main.js.
 * Zero JSON.parse or JSON.stringify on the hot path; strict HTML escaping on
 * all user-controlled text and attributes.
 */

const MAGIC_0 = 0x43; /* 'C' */
const MAGIC_1 = 0x53; /* 'S' */
const MAGIC_2 = 0x47; /* 'G' */
const MAGIC_3 = 0x53; /* 'S' */
const WIRE_VERSION = 1;

const FLAG_OPEN = 1 << 0;
const FLAG_AUTHENTICATED = 1 << 1;
const FLAG_PROJECTS_EXPANDED = 1 << 2;
const FLAG_HIDE_ACCOUNT_INFO = 1 << 3;
const FLAG_TELEMETRY = 1 << 4;
const FLAG_MARKETING_EMAILS = 1 << 5;
const FLAG_AI_CREDIT_OVERAGES = 1 << 6;
const FLAG_SEASONAL_TOUCHES = 1 << 7;
const FLAG_VERBOSE_STEPS = 1 << 8;
const FLAG_NOTIF_ENABLED = 1 << 9;
const FLAG_NOTIF_SOUND = 1 << 10;
const FLAG_SYNC_ACTIVE = 1 << 11;

const PANE_IDS = Object.freeze([
  "general",
  "appearance",
  "voice",
  "shortcuts",
  "notifications",
  "usage",
  "permissions",
  "browser",
  "conversations",
  "feedback",
  "account",
  "sync",
]);

export const CORE_SETTINGS_PANES = Object.freeze([
  Object.freeze({ id: "general", testId: "General", label: "General", title: "General", section: "preferences" }),
  Object.freeze({ id: "appearance", testId: "Appearance", label: "Appearance", title: "Appearance", section: "preferences" }),
  Object.freeze({ id: "voice", testId: "Voice", label: "Voice", title: "Voice", section: "preferences" }),
  Object.freeze({ id: "shortcuts", testId: "Shortcuts", label: "Keyboard Shortcuts", title: "Shortcuts", section: "preferences" }),
  Object.freeze({ id: "notifications", testId: "Notifications", label: "Notifications", title: "Notifications", section: "preferences" }),
  Object.freeze({ id: "usage", testId: "Usage", label: "Usage", title: "Usage", section: "agent" }),
  Object.freeze({ id: "permissions", testId: "Permissions", label: "Permissions", title: "Permissions", section: "agent" }),
  Object.freeze({ id: "browser", testId: "Browser", label: "Browser", title: "Browser", section: "agent" }),
  Object.freeze({ id: "conversations", testId: "Conversations", label: "Conversations", title: "Conversations", section: "not_in_project" }),
  Object.freeze({ id: "feedback", testId: "Provide Feedback", label: "Give Feedback", title: "Give Feedback", section: "footer" }),
  Object.freeze({ id: "account", testId: "Account", label: "Account", title: "Account", section: "footer" }),
]);

export const SYNC_PANE_ID = "sync";

/* 21 projects so expanded sidebar = 5 Preferences + 3 Agent + 21 Projects + 1 Conversations + 1 Feedback + 1 Account = 32 items */
export const DEFAULT_SETTINGS_PROJECTS = Object.freeze([
  Object.freeze({ slug: "cantseegravity", label: "cantseegravity" }),
  Object.freeze({ slug: "vibeos", label: "vibeos" }),
  Object.freeze({ slug: "KrunkNative", label: "KrunkNative" }),
  Object.freeze({ slug: "holywisp", label: "holywisp" }),
  Object.freeze({ slug: "infra", label: "infra" }),
  Object.freeze({ slug: "vibebox", label: "vibebox" }),
  Object.freeze({ slug: "js2wasm", label: "js2wasm" }),
  Object.freeze({ slug: "lil-xan", label: "lil-xan" }),
  Object.freeze({ slug: "antigravity-mods", label: "antigravity-mods" }),
  Object.freeze({ slug: "edge-proxy", label: "edge-proxy" }),
  Object.freeze({ slug: "sync-daemon", label: "sync-daemon" }),
  Object.freeze({ slug: "uikit-c11", label: "uikit-c11" }),
  Object.freeze({ slug: "desktop-shell", label: "desktop-shell" }),
  Object.freeze({ slug: "wayland-bridge", label: "wayland-bridge" }),
  Object.freeze({ slug: "shader-lab", label: "shader-lab" }),
  Object.freeze({ slug: "mcp-gateway", label: "mcp-gateway" }),
  Object.freeze({ slug: "parity-suite", label: "parity-suite" }),
  Object.freeze({ slug: "bench-harness", label: "bench-harness" }),
  Object.freeze({ slug: "qr-codec", label: "qr-codec" }),
  Object.freeze({ slug: "docs-site", label: "docs-site" }),
  Object.freeze({ slug: "dotfiles", label: "dotfiles" }),
]);

export const THEME_GRID_PRESETS = Object.freeze([
  Object.freeze({ id: "default-dark", label: "Default Dark", bg: "#070708", fg: "#f4f4f5", accent: "#6366f1" }),
  Object.freeze({ id: "default-light", label: "Default Light", bg: "#ffffff", fg: "#18181b", accent: "#4f46e5" }),
  Object.freeze({ id: "abstract", label: "Abstract", bg: "#0b0d17", fg: "#e2e8f0", accent: "#38bdf8" }),
  Object.freeze({ id: "tmobile-card", label: "T-Mobile Card", bg: "#1a0814", fg: "#fce7f3", accent: "#e20074" }),
  Object.freeze({ id: "hot-pink", label: "Hot Pink", bg: "#1c0a17", fg: "#fdf2f8", accent: "#ec4899" }),
  Object.freeze({ id: "darcy-pink", label: "Darcy Pink", bg: "#190c16", fg: "#fce7f3", accent: "#f472b6" }),
  Object.freeze({ id: "christmas", label: "Christmas", bg: "#0b1410", fg: "#ecfdf5", accent: "#ef4444" }),
  Object.freeze({ id: "snow", label: "Snow", bg: "#f8fafc", fg: "#0f172a", accent: "#3b82f6" }),
  Object.freeze({ id: "midnight", label: "Midnight", bg: "#090d16", fg: "#e2e8f0", accent: "#818cf8" }),
  Object.freeze({ id: "obsidian", label: "Obsidian", bg: "#0a0a0c", fg: "#e4e4e7", accent: "#a78bfa" }),
  Object.freeze({ id: "nord", label: "Nord", bg: "#2e3440", fg: "#eceff4", accent: "#88c0d0" }),
  Object.freeze({ id: "dracula", label: "Dracula", bg: "#282a36", fg: "#f8f8f2", accent: "#bd93f9" }),
  Object.freeze({ id: "tokyo-night", label: "Tokyo Night", bg: "#1a1b26", fg: "#c0caf5", accent: "#7aa2f7" }),
  Object.freeze({ id: "catppuccin-mocha", label: "Catppuccin Mocha", bg: "#1e1e2e", fg: "#cdd6f4", accent: "#cba6f7" }),
  Object.freeze({ id: "catppuccin-latte", label: "Catppuccin Latte", bg: "#eff1f5", fg: "#4c4f69", accent: "#8839ef" }),
  Object.freeze({ id: "gruvbox-dark", label: "Gruvbox Dark", bg: "#282828", fg: "#ebdbb2", accent: "#fabd2f" }),
  Object.freeze({ id: "gruvbox-light", label: "Gruvbox Light", bg: "#fbf1c7", fg: "#3c3836", accent: "#d79921" }),
  Object.freeze({ id: "solarized-dark", label: "Solarized Dark", bg: "#002b36", fg: "#93a1a1", accent: "#268bd2" }),
  Object.freeze({ id: "solarized-light", label: "Solarized Light", bg: "#fdf6e3", fg: "#657b83", accent: "#268bd2" }),
  Object.freeze({ id: "monokai", label: "Monokai", bg: "#272822", fg: "#f8f8f2", accent: "#a6e22e" }),
  Object.freeze({ id: "one-dark", label: "One Dark", bg: "#282c34", fg: "#abb2bf", accent: "#61afef" }),
  Object.freeze({ id: "rose-pine", label: "Rose Pine", bg: "#191724", fg: "#e0def4", accent: "#ebbcba" }),
  Object.freeze({ id: "rose-pine-dawn", label: "Rose Pine Dawn", bg: "#faf4ed", fg: "#575279", accent: "#d7827e" }),
  Object.freeze({ id: "kanagawa", label: "Kanagawa", bg: "#1f1f28", fg: "#dcd7ba", accent: "#7e9cd8" }),
  Object.freeze({ id: "everforest", label: "Everforest", bg: "#2d353b", fg: "#d3c6aa", accent: "#a7c080" }),
  Object.freeze({ id: "ayu-dark", label: "Ayu Dark", bg: "#0b0e14", fg: "#bfbdb6", accent: "#e6b450" }),
  Object.freeze({ id: "ayu-mirage", label: "Ayu Mirage", bg: "#1f2430", fg: "#cccac2", accent: "#ffcc66" }),
  Object.freeze({ id: "github-dark", label: "GitHub Dark", bg: "#0d1117", fg: "#c9d1d9", accent: "#58a6ff" }),
  Object.freeze({ id: "github-light", label: "GitHub Light", bg: "#ffffff", fg: "#24292f", accent: "#0969da" }),
  Object.freeze({ id: "synthwave", label: "Synthwave", bg: "#262335", fg: "#ffffff", accent: "#ff7edb" }),
  Object.freeze({ id: "cyberpunk", label: "Cyberpunk", bg: "#0d0221", fg: "#f0f6fc", accent: "#ff2a6d" }),
  Object.freeze({ id: "amber-terminal", label: "Amber Terminal", bg: "#120e05", fg: "#fde68a", accent: "#f59e0b" }),
  Object.freeze({ id: "emerald-forest", label: "Emerald Forest", bg: "#061510", fg: "#d1fae5", accent: "#10b981" }),
  Object.freeze({ id: "oceanic", label: "Oceanic", bg: "#0c1926", fg: "#dbeafe", accent: "#0ea5e9" }),
  Object.freeze({ id: "crimson-noir", label: "Crimson Noir", bg: "#14080a", fg: "#ffe4e6", accent: "#f43f5e" }),
  Object.freeze({ id: "slate-pro", label: "Slate Pro", bg: "#0f172a", fg: "#f1f5f9", accent: "#94a3b8" }),
  Object.freeze({ id: "sandstone", label: "Sandstone", bg: "#f5f0e6", fg: "#292524", accent: "#d97706" }),
  Object.freeze({ id: "graphite", label: "Graphite", bg: "#18181b", fg: "#f4f4f5", accent: "#a1a1aa" }),
]);

export const SETTINGS_SEARCH_INDEX = Object.freeze([
  Object.freeze({ id: "general-interface-layout", label: "Interface Layout", screen: "General", section: "Interface Layout", pane: "general", keywords: "layout knowledge work developer swe" }),
  Object.freeze({ id: "queuedMessageDeliveryStrategy", label: "Queued message delivery", screen: "General", section: "Input Box", pane: "general", keywords: "queue immediate send input" }),
  Object.freeze({ id: "sendMessageShortcut", label: "Send message shortcut", screen: "General", section: "Input Box", pane: "general", keywords: "enter ctrl submit shortcut" }),
  Object.freeze({ id: "verboseConversationSteps", label: "Verbose conversation steps", screen: "General", section: "Chat", pane: "general", keywords: "steps chat verbose" }),
  Object.freeze({ id: "theme", label: "Theme", screen: "Appearance", section: "Appearance", pane: "appearance", keywords: "dark light system color theme" }),
  Object.freeze({ id: "theme-dark-preset", label: "Dark Theme Preset", screen: "Appearance", section: "Dark Theme", pane: "appearance", keywords: "theme preset grid color" }),
  Object.freeze({ id: "appearance-contrast", label: "Contrast", screen: "Appearance", section: "Appearance", pane: "appearance", keywords: "contrast strong default" }),
  Object.freeze({ id: "appearance-font", label: "Font family", screen: "Appearance", section: "Appearance", pane: "appearance", keywords: "font typography" }),
  Object.freeze({ id: "seasonal-touches", label: "Seasonal touches", screen: "Appearance", section: "Appearance", pane: "appearance", keywords: "christmas snow seasonal" }),
  Object.freeze({ id: "voice-microphone", label: "Microphone", screen: "Voice", section: "Voice mode", pane: "voice", keywords: "mic audio voice input" }),
  Object.freeze({ id: "shortcut-openCommandPalette", label: "Open Command Palette", screen: "Shortcuts", section: "Navigation", pane: "shortcuts", keywords: "keyboard shortcut command palette" }),
  Object.freeze({ id: "shortcut-settings-open", label: "Open Settings", screen: "Shortcuts", section: "Navigation", pane: "shortcuts", keywords: "keyboard shortcut settings" }),
  Object.freeze({ id: "notif-enable", label: "Enable notifications", screen: "Notifications", section: "General", pane: "notifications", keywords: "notification alert sound" }),
  Object.freeze({ id: "notif-sound", label: "Notification sound", screen: "Notifications", section: "Sound", pane: "notifications", keywords: "sound audio volume" }),
  Object.freeze({ id: "models-plan", label: "Plan and Model Quota", screen: "Usage", section: "Plan", pane: "usage", keywords: "plan quota credits usage" }),
  Object.freeze({ id: "models-ai-credit-overages", label: "Enable AI credit overages", screen: "Usage", section: "Model Credits", pane: "usage", keywords: "credits overage billing" }),
  Object.freeze({ id: "usage-rotation-pool", label: "Rotation Pool", screen: "Usage", section: "Primary Account & Rotation Pool", pane: "usage", keywords: "pool accounts rotation disabled primary" }),
  Object.freeze({ id: "permissions-preset", label: "Permission preset", screen: "Permissions", section: "Global Permissions", pane: "permissions", keywords: "turbo safe custom permission" }),
  Object.freeze({ id: "permissions-tool-permissions", label: "Tool permissions", screen: "Permissions", section: "Global Permissions", pane: "permissions", keywords: "tools shell file permission" }),
  Object.freeze({ id: "permissions-network-rules", label: "Network rules", screen: "Permissions", section: "Global Permissions", pane: "permissions", keywords: "network firewall domain permission" }),
  Object.freeze({ id: "browserJsExecutionPolicy", label: "JavaScript execution policy", screen: "Browser", section: "Browser Subagent", pane: "browser", keywords: "browser javascript subagent" }),
  Object.freeze({ id: "conversations-history", label: "Conversation history", screen: "Conversations", section: "Conversations", pane: "conversations", keywords: "conversations archive history" }),
  Object.freeze({ id: "account-telemetry", label: "Enable telemetry", screen: "Account", section: "General", pane: "account", keywords: "telemetry privacy account" }),
  Object.freeze({ id: "hideAccountInfo", label: "Hide name and email", screen: "Account", section: "General", pane: "account", keywords: "hide pii privacy email name" }),
  Object.freeze({ id: "sync-qr-chain", label: "Sync Chain and QR Code", screen: "Sync", section: "Sync Chain", pane: "sync", keywords: "sync qr 25 words chain devices" }),
]);

const LAYOUT_MODES = Object.freeze(["non-technical", "developer"]);
const QUEUED_MODES = Object.freeze(["queue", "immediate"]);
const SEND_SHORTCUTS = Object.freeze(["enter", "ctrl-enter"]);
const THEME_MODES = Object.freeze(["system", "light", "dark"]);
const CONTRAST_MODES = Object.freeze(["default", "strong"]);
const PERMISSION_PRESETS = Object.freeze(["Turbo", "Balanced", "Strict", "Custom"]);
const BROWSER_JS_POLICIES = Object.freeze(["Ask", "Allow", "Block"]);
const POOL_STATES = Object.freeze(["active", "primary", "paused", "disabled", "suspended"]);
const SYNC_MODES = Object.freeze(["idle", "start", "show", "join"]);

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder("utf-8", { fatal: false });

/* Verbatim SVG paths extracted from parity/dom/live_rip/settings.html */
const SVG_CLOSE =
  '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z"></path></svg>';

const SVG_SEARCH =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="absolute left-2 text-muted-foreground pointer-events-none"><path d="M781.69-136.92L530.46-388.16q-30,24.77-69,38.77t-80.69,14q-102.46,0-173.54-71.08T136.16-580t71.08-173.54t173.54-71.08t173.54,71.08T625.38-580q0,42.85-14.38,81.85t-38.38,67.85L823.84-179.08l-42.15,42.15ZM380.77-395.38q77.31,0 130.96-53.65T565.39-580T511.73-710.96T380.77-764.62T249.81-710.96T196.15-580t53.65,130.96t130.96,53.65Z"></path></svg>';

const SVG_CHEVRON =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="w-3 h-3 shrink-0 opacity-70 ml-auto"><path d="M480-357.85L253.85-584L296-626.15l184,184l184-184L706.15-584L480-357.85Z"></path></svg>';

const SVG_REFRESH =
  '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M481.54-180q-125.62,0-212.81-87.17T181.54-479.94t87.19-212.83T481.54-780q70.15,0 132.77,31.19t104.15,88.04V-780h60v244.61H533.85v-60h158q-31.62-57.92-87.69-91.27T481.54-720q-100,0-170,70t-70,170t70,170t170,70q77,0 139-44t87-116h63.23Q743.54-302.08 663.5-241.04T481.54-180Z"></path></svg>';

const NAV_ICON_PATHS = Object.freeze({
  general: "M387.69-100L372.46-221.85q-16.08-5.38-32.96-15.08t-30.19-20.77L196.46-210L104.16-370l97.61-73.77q-1.38-8.92-1.96-17.92t-0.58-17.92q0-8.54 0.58-17.35t1.96-19.27L104.16-590l92.31-159.23l112.46,47.31q14.46-11.46 30.89-20.96t32.27-15.27L387.69-860H572.31l15.23,122.23q18,6.54 32.58,15.27t29.42,20.58l114-47.31L855.84-590l-99.15,74.92q2.15,9.69 2.35,18.12T759.23-480q0,8.15-0.38,16.58t-2.77,19.27L854.46-370L762.15-210L649.54-258.08q-14.85,11.85-30.31,20.96t-31.69,14.88L572.31-100H387.69ZM480.46-360q49.92,0 84.96-35.04T600.46-480t-35.04-84.96T480.46-600q-50.54,0-85.27,35.04T360.46-480t34.73,84.96T480.46-360Z",
  appearance: "M479.23-100q-77.77,0-146.92-29.96T211.54-211.54T129.96-332.5T100-480q0-79.15 30.77-148.5t83.58-120.65t123.54-81.08T488.77-860q75,0 142.15,25.58t117.96,70.81t80.96,107.5T860-521.08q0,103.85-61.73,162.46T640-300H567.54q-17.08,0-27.31,11.15T530-262.46q0,18.54 15,38.54T560-178q0,39.61-21.92,58.81T479.23-100Z",
  voice: "M409.04-449.04Q380-478.08 380-520V-760q0-41.92 29.04-70.96T480-860t70.96,29.04T580-760v240q0,41.92-29.04,70.96T480-420t-70.96-29.04ZM450-130V-261.85q-99-11.31-164.5-84.92T220-520h60q0,83 58.5,141.5T480-320t141.5-58.5T680-520h60q0,99.61-65.5,173.23T510-261.85V-130H450Z",
  shortcuts: "M172.31-220Q142-220 121-241t-21-51.31V-667.69Q100-698 121-719t51.31-21H787.69Q818-740 839-719t21,51.31v375.38Q860-262 839-241t-51.31,21H172.31Zm152.31-104.62H635.38v-70.77H324.62v70.77Z",
  notifications: "M180-204.62v-60h72.31V-563.08q0-80.69 49.81-142.69T430-785.08V-810q0-20.83 14.57-35.42T479.95-860t35.43,14.58T530-810v24.92q78.08,17.31 127.88,79.31t49.81,142.69v298.46H780v60H180ZM479.93-92.31q-29.85,0-51.05-21.24t-21.19-51.07H552.31q0,29.92-21.26,51.11T479.93-92.31Z",
  usage: "M100-140v-60H860v60H100Zm40-115.38V-500H240v244.61H140Zm193.08,0V-700h100v444.61h-100Zm193.46,0V-580h100v324.61h-100Zm193.46,0V-820H820v564.61H720Z",
  permissions: "M480-100.77Q350.23-136.16 265.12-253.54T180-516V-746.15L480-858.46L780-746.15V-516q0,145.08-85.11,262.46T480-100.77ZM480-164q104-33 172-132t68-220V-705L480-794.62L240-705v189q0,121 68,220T480-164Z",
  browser: "M332.5-129.96q-69.35-29.96-120.96-81.58T129.96-332.5T100-480.31t29.96-147.5t81.58-120.65T332.5-830.04T480.31-860t147.5,29.96t120.65,81.58t81.58,120.65T860-480.31T830.04-332.5T748.46-211.54T627.81-129.96T480.31-100T332.5-129.96Z",
  folder: "M172.31-180Q142-180 121-201t-21-51.31V-707.69Q100-738 121-759t51.31-21H391.92l80,80H787.69Q818-700 839-679t21,51.31v375.38Q860-222 839-201t-51.31,21H172.31Z",
  feedback: "M480-371.54q13.92,0 23.11-9.19t9.19-23.11t-9.19-23.11T480-436.15t-23.11,9.19t-9.19,23.11t9.19,23.11T480-371.54ZM450-510.77h60V-752.31H450v241.54ZM100-118.46V-787.69Q100-818 121-839t51.31-21H787.69Q818-860 839-839t21,51.31v455.38Q860-302 839-281t-51.31,21H241.54L100-118.46Z",
});

export function escapeHtml(value) {
  if (value === null || value === undefined) return "";
  const str = String(value);
  let out = "";
  let last = 0;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    let rep = "";
    if (ch === 38) rep = "&amp;";       /* & */
    else if (ch === 60) rep = "&lt;";   /* < */
    else if (ch === 62) rep = "&gt;";   /* > */
    else if (ch === 34) rep = "&quot;"; /* " */
    else if (ch === 39) rep = "&#39;";  /* ' */
    else if (ch === 96) rep = "&#96;";  /* ` */
    else continue;
    if (i > last) out += str.slice(last, i);
    out += rep;
    last = i + 1;
  }
  return last === 0 ? str : (last < str.length ? out + str.slice(last) : out);
}

function sanitizeImageUrl(url) {
  const s = String(url || "").trim();
  if (!s) return "";
  if (/^https:\/\//i.test(s)) return s;
  if (/^\/[^/]/.test(s)) return s;
  if (/^data:image\/(?:png|jpeg|webp);base64,[a-zA-Z0-9+/=]+$/.test(s)) return s;
  return "";
}

function isBinaryBuffer(value) {
  return value instanceof ArrayBuffer || ArrayBuffer.isView(value);
}

function clampInt(val, min, max, fallback) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.trunc(n)));
}

function indexOfOrDefault(arr, val, defIdx = 0) {
  const idx = arr.indexOf(val);
  return idx >= 0 ? idx : defIdx;
}

export function normalizeSettingsDialogState(input) {
  if (isBinaryBuffer(input)) {
    return decodeSettingsDialogState(input);
  }
  const src = input && typeof input === "object" ? input : {};
  const authenticated = src.authenticated !== false;
  const activePaneRaw = String(src.activePane || "general").toLowerCase();
  const activePane = PANE_IDS.includes(activePaneRaw) ? activePaneRaw : "general";

  const rawProjects = Array.isArray(src.projects) ? src.projects : DEFAULT_SETTINGS_PROJECTS;
  const projects = [];
  for (let i = 0; i < rawProjects.length; i++) {
    const p = rawProjects[i];
    if (!p) continue;
    const slug = String(p.slug || p.id || p.label || "").trim();
    const label = String(p.label || p.name || slug).trim();
    if (!slug) continue;
    projects.push({ slug, label });
  }

  const rawPool = Array.isArray(src.rotationPool) ? src.rotationPool : [];
  const rotationPool = [];
  for (let i = 0; i < rawPool.length; i++) {
    const a = rawPool[i];
    if (!a) continue;
    let status = String(a.state || a.status || "").toLowerCase();
    if (!POOL_STATES.includes(status)) {
      if (a.suspended) status = "suspended";
      else if (a.disabled) status = "disabled";
      else if (a.paused || a.inPool === false) status = "paused";
      else if (a.isPrimary) status = "primary";
      else status = "active";
    }
    rotationPool.push({
      id: String(a.id || `acct-${i}`),
      email: String(a.email || ""),
      label: String(a.label || ""),
      plan: String(a.plan || ""),
      state: status,
      isPrimary: status === "primary" || Boolean(a.isPrimary),
      disabled: status === "disabled" || Boolean(a.disabled),
      paused: status === "paused" || Boolean(a.paused),
      suspended: status === "suspended" || Boolean(a.suspended),
      inPool: status === "active" || status === "primary",
      g5h: a.g5h === null || a.g5h === undefined ? -1 : clampInt(a.g5h, 0, 100, -1),
      gWk: a.gWk === null || a.gWk === undefined ? -1 : clampInt(a.gWk, 0, 100, -1),
      c5h: a.c5h === null || a.c5h === undefined ? -1 : clampInt(a.c5h, 0, 100, -1),
      cWk: a.cWk === null || a.cWk === undefined ? -1 : clampInt(a.cWk, 0, 100, -1),
    });
  }

  const rawDevices = Array.isArray(src.syncedDevices) ? src.syncedDevices : [];
  const syncedDevices = [];
  for (let i = 0; i < rawDevices.length; i++) {
    const d = rawDevices[i];
    if (!d) continue;
    syncedDevices.push({
      name: String(d.name || "Device"),
      platform: String(d.platform || "linux"),
      lastSeen: String(d.lastSeen || ""),
    });
  }

  const acct = src.account && typeof src.account === "object" ? src.account : {};
  const syncModeRaw = String(src.syncChainMode || "idle").toLowerCase();

  return {
    open: src.open !== false,
    authenticated,
    activePane,
    projectsExpanded: Boolean(src.projectsExpanded),
    searchQuery: String(src.searchQuery || ""),
    searchSelectedIndex: clampInt(src.searchSelectedIndex, -1, 1024, 0),
    layoutMode: LAYOUT_MODES.includes(src.layoutMode) ? src.layoutMode : "developer",
    queuedDelivery: QUEUED_MODES.includes(src.queuedDelivery) ? src.queuedDelivery : "queue",
    sendShortcut: SEND_SHORTCUTS.includes(src.sendShortcut) ? src.sendShortcut : "enter",
    verboseSteps: Boolean(src.verboseSteps),
    themeMode: THEME_MODES.includes(src.themeMode) ? src.themeMode : "dark",
    activeThemeId: String(src.activeThemeId || "default-dark"),
    contrast: CONTRAST_MODES.includes(src.contrast) ? src.contrast : "default",
    fontFamily: String(src.fontFamily || "Inter"),
    fontSize: clampInt(src.fontSize, 10, 24, 14),
    seasonalTouches: src.seasonalTouches === undefined ? new Date().getMonth() === 11 : Boolean(src.seasonalTouches),
    micDevice: String(src.micDevice || "Default Microphone"),
    notifEnabled: src.notifEnabled !== false,
    notifSound: src.notifSound !== false,
    permissionPreset: PERMISSION_PRESETS.includes(src.permissionPreset) ? src.permissionPreset : "Turbo",
    browserJsPolicy: BROWSER_JS_POLICIES.includes(src.browserJsPolicy) ? src.browserJsPolicy : "Ask",
    hideAccountInfo: Boolean(src.hideAccountInfo),
    telemetryEnabled: Boolean(src.telemetryEnabled),
    marketingEmails: Boolean(src.marketingEmails),
    aiCreditOverages: src.aiCreditOverages !== false,
    syncActive: Boolean(src.syncActive),
    syncChainMode: SYNC_MODES.includes(syncModeRaw) ? syncModeRaw : "idle",
    syncQrMatrixSize: clampInt(src.syncQrMatrixSize, 0, 64, 21),
    account: {
      name: String(acct.name || "Darcy Reed"),
      email: String(acct.email || ""),
      plan: String(acct.plan || "Google AI Ultra"),
      avatarUrl: sanitizeImageUrl(acct.avatarUrl),
      availableCredits: clampInt(acct.availableCredits, 0, 0x7fffffff, 0),
    },
    projects,
    rotationPool,
    syncedDevices,
  };
}

function encodeUtf8(str) {
  const bytes = textEncoder.encode(String(str || ""));
  return bytes.length > 0xffff ? bytes.subarray(0, 0xffff) : bytes;
}

/**
 * Encode Settings dialog state into a compact binary ArrayBuffer using DataView.
 * Zero JSON.stringify calls.
 */
export function encodeSettingsDialogState(rawState) {
  const st = normalizeSettingsDialogState(rawState);

  const searchBytes = encodeUtf8(st.searchQuery);
  const themeIdBytes = encodeUtf8(st.activeThemeId);
  const fontBytes = encodeUtf8(st.fontFamily);
  const micBytes = encodeUtf8(st.micDevice);
  const acctNameBytes = encodeUtf8(st.account.name);
  const acctEmailBytes = encodeUtf8(st.account.email);
  const acctPlanBytes = encodeUtf8(st.account.plan);
  const acctAvatarBytes = encodeUtf8(st.account.avatarUrl);

  const encProjects = st.projects.slice(0, 0xffff).map((p) => ({
    slug: encodeUtf8(p.slug),
    label: encodeUtf8(p.label),
  }));

  const encPool = st.rotationPool.slice(0, 0xffff).map((a) => ({
    id: encodeUtf8(a.id),
    email: encodeUtf8(a.email),
    label: encodeUtf8(a.label),
    plan: encodeUtf8(a.plan),
    statusIdx: indexOfOrDefault(POOL_STATES, a.state, 0),
    g5h: a.g5h,
    gWk: a.gWk,
    c5h: a.c5h,
    cWk: a.cWk,
  }));

  const encDevices = st.syncedDevices.slice(0, 0xffff).map((d) => ({
    name: encodeUtf8(d.name),
    platform: encodeUtf8(d.platform),
    lastSeen: encodeUtf8(d.lastSeen),
  }));

  let totalBytes =
    4 + /* magic */
    1 + /* version */
    2 + /* flags uint16 */
    1 + /* activePane */
    2 + /* searchSelectedIndex int16 */
    1 + /* packed layout/queued/send/themeMode */
    1 + /* packed contrast/perm/browserJs */
    1 + /* fontSize */
    1 + /* syncChainMode */
    1 + /* syncQrMatrixSize */
    4 + /* availableCredits uint32 */
    2 + searchBytes.length +
    2 + themeIdBytes.length +
    2 + fontBytes.length +
    2 + micBytes.length +
    2 + acctNameBytes.length +
    2 + acctEmailBytes.length +
    2 + acctPlanBytes.length +
    2 + acctAvatarBytes.length +
    2 + /* projects count */
    2 + /* pool count */
    2;  /* devices count */

  for (let i = 0; i < encProjects.length; i++) {
    totalBytes += 2 + encProjects[i].slug.length + 2 + encProjects[i].label.length;
  }
  for (let i = 0; i < encPool.length; i++) {
    const a = encPool[i];
    totalBytes += 1 + 8 + 2 + a.id.length + 2 + a.email.length + 2 + a.label.length + 2 + a.plan.length;
  }
  for (let i = 0; i < encDevices.length; i++) {
    const d = encDevices[i];
    totalBytes += 2 + d.name.length + 2 + d.platform.length + 2 + d.lastSeen.length;
  }

  const buf = new ArrayBuffer(totalBytes);
  const view = new DataView(buf);
  const out = new Uint8Array(buf);
  let off = 0;

  function writeStr(bytes) {
    view.setUint16(off, bytes.length, true);
    off += 2;
    out.set(bytes, off);
    off += bytes.length;
  }

  out[off++] = MAGIC_0;
  out[off++] = MAGIC_1;
  out[off++] = MAGIC_2;
  out[off++] = MAGIC_3;
  out[off++] = WIRE_VERSION;

  let flags = 0;
  if (st.open) flags |= FLAG_OPEN;
  if (st.authenticated) flags |= FLAG_AUTHENTICATED;
  if (st.projectsExpanded) flags |= FLAG_PROJECTS_EXPANDED;
  if (st.hideAccountInfo) flags |= FLAG_HIDE_ACCOUNT_INFO;
  if (st.telemetryEnabled) flags |= FLAG_TELEMETRY;
  if (st.marketingEmails) flags |= FLAG_MARKETING_EMAILS;
  if (st.aiCreditOverages) flags |= FLAG_AI_CREDIT_OVERAGES;
  if (st.seasonalTouches) flags |= FLAG_SEASONAL_TOUCHES;
  if (st.verboseSteps) flags |= FLAG_VERBOSE_STEPS;
  if (st.notifEnabled) flags |= FLAG_NOTIF_ENABLED;
  if (st.notifSound) flags |= FLAG_NOTIF_SOUND;
  if (st.syncActive) flags |= FLAG_SYNC_ACTIVE;

  view.setUint16(off, flags, true);
  off += 2;

  out[off++] = indexOfOrDefault(PANE_IDS, st.activePane, 0);
  view.setInt16(off, st.searchSelectedIndex, true);
  off += 2;

  const packedA =
    (indexOfOrDefault(LAYOUT_MODES, st.layoutMode, 1) & 0x03) |
    ((indexOfOrDefault(QUEUED_MODES, st.queuedDelivery, 0) & 0x03) << 2) |
    ((indexOfOrDefault(SEND_SHORTCUTS, st.sendShortcut, 0) & 0x03) << 4) |
    ((indexOfOrDefault(THEME_MODES, st.themeMode, 2) & 0x03) << 6);
  out[off++] = packedA;

  const packedB =
    (indexOfOrDefault(CONTRAST_MODES, st.contrast, 0) & 0x03) |
    ((indexOfOrDefault(PERMISSION_PRESETS, st.permissionPreset, 0) & 0x07) << 2) |
    ((indexOfOrDefault(BROWSER_JS_POLICIES, st.browserJsPolicy, 0) & 0x07) << 5);
  out[off++] = packedB;

  out[off++] = st.fontSize & 0xff;
  out[off++] = indexOfOrDefault(SYNC_MODES, st.syncChainMode, 0);
  out[off++] = st.syncQrMatrixSize & 0xff;
  view.setUint32(off, st.account.availableCredits >>> 0, true);
  off += 4;

  writeStr(searchBytes);
  writeStr(themeIdBytes);
  writeStr(fontBytes);
  writeStr(micBytes);
  writeStr(acctNameBytes);
  writeStr(acctEmailBytes);
  writeStr(acctPlanBytes);
  writeStr(acctAvatarBytes);

  view.setUint16(off, encProjects.length, true);
  off += 2;
  for (let i = 0; i < encProjects.length; i++) {
    writeStr(encProjects[i].slug);
    writeStr(encProjects[i].label);
  }

  view.setUint16(off, encPool.length, true);
  off += 2;
  for (let i = 0; i < encPool.length; i++) {
    const a = encPool[i];
    out[off++] = a.statusIdx;
    view.setInt16(off, a.g5h, true); off += 2;
    view.setInt16(off, a.gWk, true); off += 2;
    view.setInt16(off, a.c5h, true); off += 2;
    view.setInt16(off, a.cWk, true); off += 2;
    writeStr(a.id);
    writeStr(a.email);
    writeStr(a.label);
    writeStr(a.plan);
  }

  view.setUint16(off, encDevices.length, true);
  off += 2;
  for (let i = 0; i < encDevices.length; i++) {
    writeStr(encDevices[i].name);
    writeStr(encDevices[i].platform);
    writeStr(encDevices[i].lastSeen);
  }

  return buf;
}

/**
 * Decode binary ArrayBuffer or ArrayBufferView back into Settings dialog state.
 * Zero JSON.parse calls.
 */
export function decodeSettingsDialogState(buffer) {
  if (!isBinaryBuffer(buffer)) {
    throw new TypeError("Expected ArrayBuffer or ArrayBufferView");
  }
  const bytes = buffer instanceof ArrayBuffer
    ? new Uint8Array(buffer)
    : new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  if (bytes.byteLength < 19) {
    throw new RangeError("Settings binary state buffer too short");
  }
  if (
    bytes[0] !== MAGIC_0 ||
    bytes[1] !== MAGIC_1 ||
    bytes[2] !== MAGIC_2 ||
    bytes[3] !== MAGIC_3
  ) {
    throw new Error("Invalid Settings binary state magic header");
  }
  if (bytes[4] !== WIRE_VERSION) {
    throw new Error(`Unsupported Settings binary wire version: ${bytes[4]}`);
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let off = 5;

  function readStr() {
    if (off + 2 > bytes.byteLength) throw new RangeError("Truncated string length");
    const len = view.getUint16(off, true);
    off += 2;
    if (off + len > bytes.byteLength) throw new RangeError("Truncated string payload");
    const str = textDecoder.decode(bytes.subarray(off, off + len));
    off += len;
    return str;
  }

  const flags = view.getUint16(off, true);
  off += 2;
  const activePaneIdx = bytes[off++];
  const searchSelectedIndex = view.getInt16(off, true);
  off += 2;
  const packedA = bytes[off++];
  const packedB = bytes[off++];
  const fontSize = bytes[off++];
  const syncModeIdx = bytes[off++];
  const syncQrMatrixSize = bytes[off++];
  const availableCredits = view.getUint32(off, true);
  off += 4;

  const searchQuery = readStr();
  const activeThemeId = readStr();
  const fontFamily = readStr();
  const micDevice = readStr();
  const acctName = readStr();
  const acctEmail = readStr();
  const acctPlan = readStr();
  const acctAvatarUrl = sanitizeImageUrl(readStr());

  const projCount = view.getUint16(off, true);
  off += 2;
  const projects = new Array(projCount);
  for (let i = 0; i < projCount; i++) {
    projects[i] = { slug: readStr(), label: readStr() };
  }

  const poolCount = view.getUint16(off, true);
  off += 2;
  const rotationPool = new Array(poolCount);
  for (let i = 0; i < poolCount; i++) {
    const statusIdx = bytes[off++];
    const g5h = view.getInt16(off, true); off += 2;
    const gWk = view.getInt16(off, true); off += 2;
    const c5h = view.getInt16(off, true); off += 2;
    const cWk = view.getInt16(off, true); off += 2;
    const id = readStr();
    const email = readStr();
    const label = readStr();
    const plan = readStr();
    const status = POOL_STATES[statusIdx] || "active";
    rotationPool[i] = {
      id,
      email,
      label,
      plan,
      state: status,
      isPrimary: status === "primary",
      disabled: status === "disabled",
      paused: status === "paused",
      suspended: status === "suspended",
      inPool: status === "active" || status === "primary",
      g5h,
      gWk,
      c5h,
      cWk,
    };
  }

  const devCount = view.getUint16(off, true);
  off += 2;
  const syncedDevices = new Array(devCount);
  for (let i = 0; i < devCount; i++) {
    syncedDevices[i] = {
      name: readStr(),
      platform: readStr(),
      lastSeen: readStr(),
    };
  }

  return {
    open: Boolean(flags & FLAG_OPEN),
    authenticated: Boolean(flags & FLAG_AUTHENTICATED),
    activePane: PANE_IDS[activePaneIdx] || "general",
    projectsExpanded: Boolean(flags & FLAG_PROJECTS_EXPANDED),
    searchQuery,
    searchSelectedIndex,
    layoutMode: LAYOUT_MODES[packedA & 0x03] || "developer",
    queuedDelivery: QUEUED_MODES[(packedA >> 2) & 0x03] || "queue",
    sendShortcut: SEND_SHORTCUTS[(packedA >> 4) & 0x03] || "enter",
    verboseSteps: Boolean(flags & FLAG_VERBOSE_STEPS),
    themeMode: THEME_MODES[(packedA >> 6) & 0x03] || "dark",
    activeThemeId,
    contrast: CONTRAST_MODES[packedB & 0x03] || "default",
    fontFamily,
    fontSize,
    seasonalTouches: Boolean(flags & FLAG_SEASONAL_TOUCHES),
    micDevice,
    notifEnabled: Boolean(flags & FLAG_NOTIF_ENABLED),
    notifSound: Boolean(flags & FLAG_NOTIF_SOUND),
    permissionPreset: PERMISSION_PRESETS[(packedB >> 2) & 0x07] || "Turbo",
    browserJsPolicy: BROWSER_JS_POLICIES[(packedB >> 5) & 0x07] || "Ask",
    hideAccountInfo: Boolean(flags & FLAG_HIDE_ACCOUNT_INFO),
    telemetryEnabled: Boolean(flags & FLAG_TELEMETRY),
    marketingEmails: Boolean(flags & FLAG_MARKETING_EMAILS),
    aiCreditOverages: Boolean(flags & FLAG_AI_CREDIT_OVERAGES),
    syncActive: Boolean(flags & FLAG_SYNC_ACTIVE),
    syncChainMode: SYNC_MODES[syncModeIdx] || "idle",
    syncQrMatrixSize,
    account: {
      name: acctName,
      email: acctEmail,
      plan: acctPlan,
      avatarUrl: acctAvatarUrl,
      availableCredits,
    },
    projects,
    rotationPool,
    syncedDevices,
  };
}

export function searchSettingsIndex(query) {
  const q = String(query || "").trim().toLowerCase();
  if (!q) return [];
  const results = [];
  for (let i = 0; i < SETTINGS_SEARCH_INDEX.length; i++) {
    const entry = SETTINGS_SEARCH_INDEX[i];
    const hay = `${entry.label} ${entry.screen} ${entry.section} ${entry.keywords}`.toLowerCase();
    if (hay.includes(q)) {
      const breadcrumb = entry.section && entry.section !== entry.screen
        ? `${entry.screen} > ${entry.section}`
        : entry.screen;
      results.push({
        id: entry.id,
        label: entry.label,
        screen: entry.screen,
        section: entry.section,
        pane: entry.pane,
        breadcrumb,
      });
    }
  }
  return results;
}

function renderNavSvg(pathD, isActive) {
  const cls = isActive
    ? "shrink-0 transition-colors text-foreground"
    : "shrink-0 transition-colors text-muted-foreground group-hover/nav-item:text-foreground";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="${cls}"><path d="${pathD}"></path></svg>`;
}

function renderNavItem(testId, label, iconKey, isActive) {
  const btnCls = isActive
    ? "flex items-center gap-1.5 w-full px-2 py-1 rounded-lg cursor-pointer border-none text-left transition-all outline-none bg-sidebar-secondary"
    : "flex items-center gap-1.5 w-full px-2 py-1 rounded-lg cursor-pointer border-none text-left transition-all outline-none hover:bg-sidebar-muted";
  const spanCls = isActive
    ? "transition-colors select-none truncate flex-1 text-foreground"
    : "transition-colors select-none truncate flex-1 text-secondary-foreground group-hover/nav-item:text-foreground";
  const currentAttr = isActive ? ' aria-current="page"' : "";
  const iconHtml = iconKey && NAV_ICON_PATHS[iconKey] ? renderNavSvg(NAV_ICON_PATHS[iconKey], isActive) : "";
  return (
    `<div class="relative group/nav-item mx-2">` +
    `<button type="button" data-testid="settings-nav-item-${escapeHtml(testId)}"${currentAttr} class="${btnCls}">` +
    `${iconHtml}<span class="${spanCls}">${escapeHtml(label)}</span>` +
    `</button></div>`
  );
}

function renderSwitch(id, checked, labelId, descId) {
  const trackCls = checked
    ? "relative inline-flex items-center rounded-full transition-colors duration-200 ease-in-out shrink-0 h-6 w-11 bg-primary cursor-pointer"
    : "relative inline-flex items-center rounded-full transition-colors duration-200 ease-in-out shrink-0 h-6 w-11 bg-secondary cursor-pointer";
  const thumbCls = checked
    ? "inline-block rounded-full bg-white transition-transform duration-200 ease-in-out shadow-sm h-4 w-4 translate-x-[24px] rtl:-translate-x-[24px]"
    : "inline-block rounded-full bg-white transition-transform duration-200 ease-in-out shadow-sm h-4 w-4 translate-x-[4px] rtl:-translate-x-[4px]";
  return (
    `<button type="button" role="switch" id="${escapeHtml(id)}" aria-checked="${checked ? "true" : "false"}" ` +
    `aria-labelledby="${escapeHtml(labelId)}" aria-describedby="${escapeHtml(descId)}" class="${trackCls}">` +
    `<span class="${thumbCls}"></span></button>`
  );
}

function renderSelectTrigger(id, valueText, minW = "min-w-[140px]") {
  return (
    `<button class="agy-select-trigger capitalize appearance-none px-2 py-1 bg-secondary text-secondary-foreground hover:text-foreground rounded-md border-none cursor-pointer flex items-center gap-1 justify-between ${minW}" ` +
    `type="button" tabindex="0" id="${escapeHtml(id)}" role="combobox" aria-expanded="false" aria-haspopup="listbox">` +
    `<span class="truncate">${escapeHtml(valueText)}</span>${SVG_CHEVRON}</button>`
  );
}

/**
 * Render search results listbox (ul[role="listbox"] + li[role="option"] with " > " breadcrumbs).
 * Zero nested <button> elements inside <li role="option">.
 */
export function renderSettingsSearchResultsHtml(state) {
  const st = normalizeSettingsDialogState(state);
  const query = st.searchQuery.trim();
  const matches = searchSettingsIndex(query);
  const hasQuery = query.length > 0;
  const hasResults = hasQuery && matches.length > 0;

  let emptyHtml = "";
  if (hasQuery && matches.length === 0) {
    emptyHtml = '<p data-testid="settings-search-empty" class="m-0 px-4 py-1 text-sm text-muted-foreground">No matching settings</p>';
  }

  let itemsHtml = "";
  if (hasResults) {
    const selIdx = st.searchSelectedIndex >= 0 && st.searchSelectedIndex < matches.length
      ? st.searchSelectedIndex
      : 0;
    for (let i = 0; i < matches.length; i++) {
      const m = matches[i];
      const isSelected = i === selIdx;
      const liCls = isSelected
        ? "mx-2 px-2 py-1 rounded-lg cursor-pointer flex flex-col scroll-mt-14 bg-sidebar-secondary"
        : "mx-2 px-2 py-1 rounded-lg cursor-pointer flex flex-col scroll-mt-14 hover:bg-sidebar-muted";
      const safeLabel = escapeHtml(m.label);
      const safeBread = escapeHtml(m.breadcrumb);
      itemsHtml +=
        `<li id="settings-search-listbox-${i}" role="option" aria-selected="${isSelected ? "true" : "false"}" data-pane="${escapeHtml(m.pane)}" class="${liCls}">` +
        `<span class="text-sm text-foreground truncate" title="${safeLabel}">${safeLabel}</span>` +
        (m.breadcrumb !== m.label
          ? `<span class="text-xs text-muted-foreground truncate" title="${safeBread}">${safeBread}</span>`
          : "") +
        `</li>`;
    }
  }

  return (
    emptyHtml +
    `<ul id="settings-search-listbox" role="listbox" aria-label="Settings search results" data-testid="settings-search-results"${hasResults ? "" : ' hidden=""'} class="m-0 p-0 list-none flex flex-col gap-0.5">${itemsHtml}</ul>`
  );
}

/**
 * Render the Settings left sidebar (32 items when projectsExpanded=true with 21 projects,
 * 14 items + Show All button when collapsed).
 */
export function renderSettingsSidebarHtml(state) {
  const st = normalizeSettingsDialogState(state);
  const query = st.searchQuery.trim();
  const matches = searchSettingsIndex(query);
  const expanded = query.length > 0 && matches.length > 0;

  const prefItems = [
    renderNavItem("General", "General", "general", st.activePane === "general"),
    renderNavItem("Appearance", "Appearance", "appearance", st.activePane === "appearance"),
    renderNavItem("Voice", "Voice", "voice", st.activePane === "voice"),
    renderNavItem("Shortcuts", "Keyboard Shortcuts", "shortcuts", st.activePane === "shortcuts"),
    renderNavItem("Notifications", "Notifications", "notifications", st.activePane === "notifications"),
  ].join("");

  const agentItems = [
    renderNavItem("Usage", "Usage", "usage", st.activePane === "usage"),
    renderNavItem("Permissions", "Permissions", "permissions", st.activePane === "permissions"),
    renderNavItem("Browser", "Browser", "browser", st.activePane === "browser"),
  ].join("");

  /* Zero-leak: unauthenticated users receive zero private project names */
  const visibleProjects = st.authenticated
    ? (st.projectsExpanded ? st.projects : st.projects.slice(0, 3))
    : [];
  const projectItems = visibleProjects
    .map((p) => renderNavItem(p.label, p.label, "folder", false))
    .join("");
  const showToggleHtml = st.authenticated && st.projects.length > 3
    ? `<button type="button" class="text-sm text-muted-foreground hover:text-foreground mx-4 py-1 cursor-pointer border-none bg-transparent text-left transition-colors select-none hover:underline font-medium outline-none">${st.projectsExpanded ? "Show Less" : "Show All"}</button>`
    : "";

  const convoItems = renderNavItem("Conversations", "Conversations", "", st.activePane === "conversations");
  const feedbackItem = renderNavItem("Provide Feedback", "Give Feedback", "feedback", st.activePane === "feedback");

  /* Zero-leak: unauthenticated or hideAccountInfo masks user name/email/avatar */
  const displayName = !st.authenticated
    ? "Sign in"
    : (st.hideAccountInfo ? "Account" : (st.account.name || "Account"));
  const displayEmail = !st.authenticated || st.hideAccountInfo ? "" : st.account.email;
  const safeAvatar = st.authenticated && !st.hideAccountInfo ? sanitizeImageUrl(st.account.avatarUrl) : "";
  const initialChar = escapeHtml((displayName || "A").charAt(0).toUpperCase());
  const avatarInner = safeAvatar
    ? `<img src="${escapeHtml(safeAvatar)}" alt="${escapeHtml(displayName)}" draggable="false" referrerpolicy="no-referrer" class="h-full w-full object-cover">`
    : `<span class="text-xs font-medium">${initialChar}</span>`;

  const accountBtnCls = st.activePane === "account"
    ? "flex items-center gap-2 group mx-2 px-2 py-1.5 rounded-lg cursor-pointer border-none text-left transition-all outline-none bg-sidebar-secondary"
    : "flex items-center gap-2 group mx-2 px-2 py-1.5 rounded-lg cursor-pointer border-none text-left transition-all outline-none hover:bg-sidebar-muted";

  return (
    `<div class="h-full w-full flex flex-col bg-sidebar" data-testid="settings-sidebar">` +
    `<div class="flex-1 flex flex-col gap-1 pb-3 overflow-y-auto">` +
    `<div class="flex flex-col gap-1">` +
    `<div class="sticky top-0 bg-sidebar px-2 pt-3 pb-1">` +
    `<div class="agy-field focus-within-ring relative flex items-center h-8 rounded-lg bg-sidebar-muted border border-border" style="background-color:rgba(255,255,255,0.043);border:1px solid rgba(255,255,255,0.14);">` +
    SVG_SEARCH +
    `<input type="text" role="combobox" aria-label="Search settings" aria-autocomplete="list" aria-expanded="${expanded ? "true" : "false"}" aria-controls="settings-search-listbox" data-settings-search="true" data-testid="settings-search-input" placeholder="Search settings" class="w-full h-full !pl-7 pr-7 bg-transparent outline-none no-focus-ring text-sm text-foreground placeholder:text-placeholder" value="${escapeHtml(st.searchQuery)}">` +
    `</div></div>` +
    renderSettingsSearchResultsHtml(st) +
    `</div>` +
    `<div class="px-4 pb-0.5 pt-1"><h2 class="m-0 text-xs font-semibold uppercase tracking-wider text-muted-foreground select-none">Preferences</h2></div>` +
    `<div class="flex flex-col gap-0.5">${prefItems}</div>` +
    `<div class="px-4 pb-0.5 pt-4"><h2 class="m-0 text-xs font-semibold uppercase tracking-wider text-muted-foreground select-none">Agent</h2></div>` +
    `<div class="flex flex-col gap-0.5">${agentItems}</div>` +
    `<div class="px-4 pt-4 pb-0.5"><h2 class="m-0 text-xs font-semibold uppercase tracking-wider text-muted-foreground select-none">Projects</h2></div>` +
    `<div class="flex flex-col gap-0.5">${projectItems}${showToggleHtml}</div>` +
    `<div class="px-4 pt-4 pb-0.5"><h2 class="m-0 text-xs font-semibold uppercase tracking-wider text-muted-foreground select-none">Not in Project</h2></div>` +
    `<div class="flex flex-col gap-0.5">${convoItems}</div>` +
    `<div class="flex-1"></div>` +
    feedbackItem +
    `</div>` +
    `<div class="flex flex-col border-t border-solid border-sidebar-border py-2">` +
    `<button type="button" data-testid="settings-nav-item-Account"${st.activePane === "account" ? ' aria-current="page"' : ""} class="${accountBtnCls}">` +
    `<div class="flex-none flex items-center justify-center overflow-hidden rounded-full bg-sidebar-secondary text-secondary-foreground select-none" style="width: 28px; height: 28px;">${avatarInner}</div>` +
    `<div class="flex flex-col min-w-0 flex-1">` +
    `<span class="text-foreground truncate select-none">${escapeHtml(displayName)}</span>` +
    (displayEmail ? `<span class="text-sm text-muted-foreground truncate select-none">${escapeHtml(displayEmail)}</span>` : "") +
    `</div></button></div>` +
    `</div>`
  );
}

/**
 * Render the 4-column Appearance theme preset grid (38 presets).
 */
export function renderThemeGridHtml(state) {
  const st = normalizeSettingsDialogState(state);
  let cards = "";
  for (let i = 0; i < THEME_GRID_PRESETS.length; i++) {
    const t = THEME_GRID_PRESETS[i];
    const active = st.activeThemeId === t.id;
    const borderCls = active ? "border-primary ring-1 ring-primary" : "border-border hover:bg-secondary/60";
    cards +=
      `<button type="button" role="radio" aria-checked="${active ? "true" : "false"}" data-theme-id="${escapeHtml(t.id)}" ` +
      `class="agy-theme-card flex flex-col gap-1.5 p-2 rounded-lg border text-left cursor-pointer transition-all ${borderCls}">` +
      `<div class="w-full h-10 rounded-md border border-border overflow-hidden flex items-end p-1.5" style="background-color: ${escapeHtml(t.bg)};">` +
      `<span class="inline-block w-3 h-3 rounded-full" style="background-color: ${escapeHtml(t.accent)};"></span>` +
      `<span class="inline-block w-8 h-1.5 rounded-full ml-1.5" style="background-color: ${escapeHtml(t.fg)}; opacity: 0.7;"></span>` +
      `</div>` +
      `<span class="text-xs font-medium text-foreground truncate w-full">${escapeHtml(t.label)}</span>` +
      `</button>`;
  }
  return `<div role="radiogroup" aria-label="Theme Presets" class="agy-theme-grid grid grid-cols-4 gap-2" data-testid="theme-preset-grid">${cards}</div>`;
}

function renderGeneralPane(st) {
  const isKnowledge = st.layoutMode === "non-technical";
  const isDev = !isKnowledge;
  const activeCard = "border-primary bg-secondary/40";
  const idleCard = "border-border bg-transparent hover:bg-secondary/60";
  return (
    `<div class="p-6 flex flex-col gap-4 w-full max-w-2xl mx-auto">` +
    `<div class="flex flex-col gap-2 w-full mb-2 bg-transparent">` +
    `<div class="flex justify-between items-start gap-4 w-full bg-transparent pr-8 lg:pr-0">` +
    `<div class="flex-1 flex flex-col gap-1 min-w-0 bg-transparent">` +
    `<h2 class="text-2xl m-0 font-medium truncate text-foreground flex-1">General</h2>` +
    `<div class="text-muted-foreground bg-transparent">Configure your interface layout, chat input, application behavior, and workspace defaults.</div>` +
    `</div></div></div>` +
    `<div class="flex flex-col gap-8 w-full"><div class="space-y-6">` +
    `<div class="space-y-2"><div class="flex flex-col gap-1"><div class="flex items-center justify-between"><div class="flex items-center gap-1.5"><h3 class="m-0 font-medium">Interface Layout</h3></div></div></div>` +
    `<div id="general-interface-layout"><div id="project4kMode" role="radiogroup" aria-label="Interface Layout" class="grid grid-cols-2 gap-3">` +
    `<span ${isKnowledge ? 'data-checked=""' : 'data-unchecked=""'} role="radio" tabindex="${isKnowledge ? "0" : "-1"}" aria-checked="${isKnowledge ? "true" : "false"}" aria-label="Knowledge Work" data-testid="mode-option-non-technical" class="flex flex-col p-3.5 rounded-xl border text-left select-none cursor-pointer transition-all duration-150 ${isKnowledge ? activeCard : idleCard}">` +
    `<div class="font-medium text-foreground">Knowledge Work</div><div class="text-sm text-muted-foreground">Focused writing and research layout.</div></span>` +
    `<span ${isDev ? 'data-checked=""' : 'data-unchecked=""'} role="radio" tabindex="${isDev ? "0" : "-1"}" aria-checked="${isDev ? "true" : "false"}" aria-label="Software Engineering" data-testid="mode-option-developer" class="flex flex-col p-3.5 rounded-xl border text-left select-none cursor-pointer transition-all duration-150 ${isDev ? activeCard : idleCard}">` +
    `<div class="font-medium text-foreground">Software Engineering</div><div class="text-sm text-muted-foreground">Full IDE, files, terminal, and agent controls.</div></span>` +
    `</div></div></div>` +
    `<div class="space-y-2"><h3 class="m-0 font-medium">Input Box</h3>` +
    `<div class="agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">` +
    `<div id="queuedMessageDeliveryStrategy" class="py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center">` +
    `<div class="min-w-0 flex-1 flex flex-col gap-0.5"><span class="min-w-0">Queued message delivery</span><span class="text-sm text-muted-foreground">Choose how messages sent while the agent is working are delivered.</span></div>` +
    `<div class="shrink-0">${renderSelectTrigger("queued-delivery-select", st.queuedDelivery === "immediate" ? "Immediate" : "Queue")}</div></div>` +
    `<div id="sendMessageShortcut" class="py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center">` +
    `<div class="min-w-0 flex-1 flex flex-col gap-0.5"><span class="min-w-0">Send message shortcut</span><span class="text-sm text-muted-foreground">Keyboard shortcut used to submit prompts.</span></div>` +
    `<div class="shrink-0">${renderSelectTrigger("send-shortcut-select", st.sendShortcut === "ctrl-enter" ? "Ctrl+Enter" : "Enter")}</div></div>` +
    `</div></div>` +
    `<div class="space-y-2"><h3 class="m-0 font-medium">Chat</h3>` +
    `<div class="agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">` +
    `<div id="verboseConversationSteps" class="py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center">` +
    `<div class="min-w-0 flex-1 flex flex-col gap-0.5"><span class="min-w-0" id="verbose-steps-label">Verbose conversation steps</span><span class="text-sm text-muted-foreground" id="verbose-steps-desc">Expand intermediate tool steps by default.</span></div>` +
    `<div class="shrink-0">${renderSwitch("verbose-steps-switch", st.verboseSteps, "verbose-steps-label", "verbose-steps-desc")}</div></div>` +
    `</div></div>` +
    `</div></div></div>`
  );
}

function renderAppearancePane(st) {
  return (
    `<div class="p-6 flex flex-col gap-4 w-full max-w-2xl mx-auto">` +
    `<div class="flex flex-col gap-2 w-full mb-2 bg-transparent">` +
    `<div class="flex-1 flex flex-col gap-1 min-w-0 bg-transparent">` +
    `<h2 class="text-2xl m-0 font-medium truncate text-foreground flex-1">Appearance</h2>` +
    `<div class="text-muted-foreground bg-transparent">Customize theme presets, contrast, typography, and seasonal touches.</div>` +
    `</div></div>` +
    `<div class="flex flex-col gap-8 w-full">` +
    `<div class="space-y-2"><h3 class="m-0 font-medium">Appearance</h3>` +
    `<div class="agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">` +
    `<div id="theme" class="py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center">` +
    `<div class="min-w-0 flex-1 flex flex-col gap-0.5"><span class="min-w-0">Theme mode</span><span class="text-sm text-muted-foreground">Match system appearance or lock light or dark mode.</span></div>` +
    `<div class="shrink-0">${renderSelectTrigger("theme-mode-select", st.themeMode)}</div></div>` +
    `<div id="appearance-contrast" class="py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center">` +
    `<div class="min-w-0 flex-1 flex flex-col gap-0.5"><span class="min-w-0">Contrast</span></div>` +
    `<div class="shrink-0">${renderSelectTrigger("contrast-select", st.contrast)}</div></div>` +
    `<div id="appearance-font" class="py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center">` +
    `<div class="min-w-0 flex-1 flex flex-col gap-0.5"><span class="min-w-0">Font</span></div>` +
    `<div class="shrink-0">${renderSelectTrigger("font-select", st.fontFamily)}</div></div>` +
    `<div id="appearance-font-size" class="py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center">` +
    `<div class="min-w-0 flex-1 flex flex-col gap-0.5"><span class="min-w-0">Font size</span></div>` +
    `<div class="shrink-0">${renderSelectTrigger("font-size-select", `${st.fontSize}px`, "min-w-[88px]")}</div></div>` +
    `<div data-testid="seasonal-touches-setting-row" class="py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center">` +
    `<div class="min-w-0 flex-1 flex flex-col gap-0.5"><span class="min-w-0" id="seasonal-label">Seasonal touches</span><span class="text-sm text-muted-foreground" id="seasonal-desc">Enable seasonal snow and visual effects.</span></div>` +
    `<div class="shrink-0">${renderSwitch("seasonal-switch", st.seasonalTouches, "seasonal-label", "seasonal-desc")}</div></div>` +
    `</div></div>` +
    `<div class="space-y-2"><div class="flex items-center justify-between"><h3 class="m-0 font-medium">Dark Theme</h3>` +
    `<button type="button" data-testid="theme-code-preview-toggle" class="agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center bg-secondary text-secondary-foreground hover:text-foreground border-none h-7 text-sm rounded-md gap-1.5 px-2.5">Code Preview</button></div>` +
    renderThemeGridHtml(st) +
    `</div></div></div>`
  );
}

function renderVoicePane(st) {
  return (
    `<div class="p-6 flex flex-col gap-4 w-full max-w-2xl mx-auto">` +
    `<div class="flex flex-col gap-2 w-full mb-2 bg-transparent">` +
    `<h2 class="text-2xl m-0 font-medium truncate text-foreground flex-1">Voice</h2>` +
    `<div class="text-muted-foreground bg-transparent">Configure voice input and microphone preferences.</div></div>` +
    `<div id="voice" class="space-y-2"><h3 class="m-0 font-medium">Voice mode</h3>` +
    `<div class="agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">` +
    `<div id="voice-microphone" data-testid="voice-settings-mic" class="py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center">` +
    `<div class="min-w-0 flex-1 flex flex-col gap-0.5"><span class="min-w-0" id="voice-microphone-label">Microphone</span><span class="text-sm text-muted-foreground" id="voice-microphone-description">Select the audio input device for voice dictation.</span></div>` +
    `<div class="shrink-0">${renderSelectTrigger("voice-mic-select", st.micDevice, "min-w-[160px]")}</div></div>` +
    `</div></div></div>`
  );
}

function renderShortcutsPane() {
  const rows = [
    ["openCommandPalette", "Open Command Palette", "Ctrl+Shift+P"],
    ["openNewConversation", "New Conversation", "Ctrl+Shift+O"],
    ["settings.open", "Open Settings", "Ctrl+,"],
    ["settings.search", "Search Settings", "Ctrl+F"],
    ["focusInput", "Focus Input", "Ctrl+L"],
    ["sidebar.toggleSidebar", "Toggle Sidebar", "Ctrl+B"],
    ["toggleAuxPane", "Toggle Side Panel", "Ctrl+Alt+B"],
    ["toggleOverviewPanel", "Toggle Overview", "Ctrl+Alt+O"],
  ];
  const rowHtml = rows
    .map(
      ([id, label, keys]) =>
        `<div data-testid="shortcut-row-${escapeHtml(id)}" class="py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center">` +
        `<span class="text-sm text-foreground">${escapeHtml(label)}</span>` +
        `<kbd class="px-2 py-0.5 text-xs rounded bg-secondary text-secondary-foreground border border-border">${escapeHtml(keys)}</kbd></div>`
    )
    .join("");
  return (
    `<div class="p-6 flex flex-col gap-4 w-full max-w-2xl mx-auto">` +
    `<div class="flex flex-col gap-2 w-full mb-2 bg-transparent">` +
    `<h2 class="text-2xl m-0 font-medium truncate text-foreground flex-1">Shortcuts</h2>` +
    `<div class="text-muted-foreground bg-transparent">Review keyboard shortcuts for navigation, conversations, and layout controls.</div></div>` +
    `<div class="space-y-2"><h3 class="m-0 font-medium">Navigation</h3>` +
    `<div class="agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">${rowHtml}</div></div></div>`
  );
}

function renderNotificationsPane(st) {
  return (
    `<div class="p-6 flex flex-col gap-4 w-full max-w-2xl mx-auto">` +
    `<div class="flex flex-col gap-2 w-full mb-2 bg-transparent">` +
    `<h2 class="text-2xl m-0 font-medium truncate text-foreground flex-1">Notifications</h2>` +
    `<div class="text-muted-foreground bg-transparent">Control desktop alerts and completion sounds.</div></div>` +
    `<div class="space-y-2"><h3 class="m-0 font-medium">General</h3>` +
    `<div class="agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">` +
    `<div class="py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center">` +
    `<div class="min-w-0 flex-1 flex flex-col gap-0.5"><span class="min-w-0" id="notif-enable-label">Desktop notifications</span><span class="text-sm text-muted-foreground" id="notif-enable-desc">Notify when an agent turn finishes or needs approval.</span></div>` +
    `<div class="shrink-0">${renderSwitch("notif-enable-switch", st.notifEnabled, "notif-enable-label", "notif-enable-desc")}</div></div>` +
    `<div class="py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center">` +
    `<div class="min-w-0 flex-1 flex flex-col gap-0.5"><span class="min-w-0" id="notif-sound-label">Sound</span><span class="text-sm text-muted-foreground" id="notif-sound-desc">Play a subtle chime on task completion.</span></div>` +
    `<div class="shrink-0">${renderSwitch("notif-sound-switch", st.notifSound, "notif-sound-label", "notif-sound-desc")}</div></div>` +
    `</div></div></div>`
  );
}

function renderMiniQuotaRing(pct, label) {
  const hasVal = typeof pct === "number" && pct >= 0;
  const clamped = hasVal ? Math.max(0, Math.min(100, pct)) : 0;
  const circ = 81.68140899333463;
  const offset = (circ * (1 - clamped / 100)).toFixed(2);
  const strokeCls = clamped >= 50 ? "stroke-green-500" : clamped >= 15 ? "stroke-amber-500" : "stroke-red-500";
  const valText = hasVal ? `${clamped}%` : "--";
  const ringSvg = hasVal
    ? `<svg width="14" height="14" viewBox="0 0 32 32" aria-hidden="true" class="-rotate-90 shrink-0"><circle cx="16" cy="16" r="13" fill="none" stroke="currentColor" stroke-width="4" class="opacity-20"></circle><circle cx="16" cy="16" r="13" fill="none" class="${strokeCls}" stroke-width="4" stroke-dasharray="${circ.toFixed(2)}" stroke-dashoffset="${offset}" stroke-linecap="butt"></circle></svg>`
    : "";
  return (
    `<span class="inline-flex items-center gap-1 text-xs text-muted-foreground">` +
    `${ringSvg}<span>${escapeHtml(label)}</span>` +
    `<span class="${hasVal ? "font-medium text-foreground" : "text-muted-foreground"}">${escapeHtml(valText)}</span></span>`
  );
}

function renderPoolStatusBadge(acct) {
  if (acct.suspended || acct.state === "suspended") {
    return '<span class="px-1.5 py-0.5 text-xs rounded bg-destructive/15 text-destructive font-medium" data-status="error">Suspended</span>';
  }
  if (acct.disabled || acct.state === "disabled") {
    return '<span class="px-1.5 py-0.5 text-xs rounded bg-secondary text-muted-foreground font-medium" data-status="disabled">Disabled</span>';
  }
  if (acct.paused || acct.state === "paused" || acct.inPool === false) {
    return '<span class="px-1.5 py-0.5 text-xs rounded bg-secondary text-muted-foreground font-medium" data-status="paused">Paused</span>';
  }
  if (acct.isPrimary || acct.state === "primary") {
    return '<span class="px-1.5 py-0.5 text-xs rounded bg-primary/15 text-primary font-medium" data-status="connected">Primary</span>';
  }
  return '<span class="px-1.5 py-0.5 text-xs rounded bg-secondary text-foreground font-medium" data-status="connected">Active</span>';
}

/**
 * Render the Usage pane including Plan, Model Credits, Primary Account & Rotation Pool
 * (including disabled, paused, and suspended accounts), and Model Quota.
 */
export function renderUsagePaneHtml(state) {
  const st = normalizeSettingsDialogState(state);
  const poolAccounts = st.authenticated ? st.rotationPool : [];
  const activeCount = poolAccounts.filter((a) => !a.disabled && !a.paused && !a.suspended && a.inPool !== false).length;
  const totalCount = poolAccounts.length;

  const poolRowsHtml = totalCount > 0
    ? poolAccounts
        .map((a) => {
          const excluded = Boolean(a.disabled || a.paused || a.suspended || a.inPool === false);
          return (
            `<div class="py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center" data-testid="usage-pool-account" data-account-id="${escapeHtml(a.id)}" data-excluded="${excluded ? "true" : "false"}"${excluded ? ' style="opacity: 0.65;"' : ""}>` +
            `<div class="min-w-0 flex-1 flex flex-col gap-1">` +
            `<div class="text-sm font-medium text-foreground flex items-center flex-wrap gap-1.5">` +
            `<span>${escapeHtml(a.email || a.label || a.id)}</span>` +
            (a.plan ? `<span class="text-xs text-muted-foreground">(${escapeHtml(a.plan)})</span>` : "") +
            renderPoolStatusBadge(a) +
            `</div>` +
            `<div class="flex flex-wrap items-center gap-3">` +
            renderMiniQuotaRing(a.g5h, "G 5h") +
            renderMiniQuotaRing(a.gWk, "G Wk") +
            renderMiniQuotaRing(a.c5h, "C 5h") +
            renderMiniQuotaRing(a.cWk, "C Wk") +
            `</div></div>` +
            (!a.isPrimary && !a.disabled && !a.suspended
              ? `<button type="button" class="agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center bg-secondary text-secondary-foreground hover:text-foreground border-none h-7 text-sm rounded-md gap-1.5 px-2.5 shrink-0" data-action="set-primary" data-account-id="${escapeHtml(a.id)}">Set Primary</button>`
              : "") +
            `</div>`
          );
        })
        .join("")
    : `<div class="py-3 px-3 text-sm text-muted-foreground">No accounts in rotation pool.</div>`;

  const planLabel = st.authenticated ? st.account.plan : "Sign in to view plan";

  return (
    `<div class="p-6 flex flex-col gap-4 w-full max-w-2xl mx-auto">` +
    `<div class="flex flex-col gap-2 w-full mb-2 bg-transparent">` +
    `<div class="flex-1 flex flex-col gap-1 min-w-0 bg-transparent">` +
    `<h2 class="text-2xl m-0 font-medium truncate text-foreground flex-1"><div class="flex items-center gap-1.5"><span>Usage</span><button type="button" class="agy-button agy-button-icon-lg inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary h-7 w-7 shrink-0 flex items-center justify-center rounded-lg" aria-label="Refresh quota and credits data" title="Refresh quota and credits data">${SVG_REFRESH}</button></div></h2>` +
    `<div class="text-muted-foreground bg-transparent">Track your plan, model quota, rotation pool, and credits.</div>` +
    `</div></div>` +
    `<div class="flex flex-col gap-8 w-full">` +
    `<div class="space-y-2"><h3 class="m-0 font-medium">Plan</h3>` +
    `<div class="agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">` +
    `<div id="models-plan" class="py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center">` +
    `<div class="min-w-0 flex-1 flex flex-col gap-0.5"><div class="font-medium">Your plan: ${escapeHtml(planLabel)}</div><span class="text-sm text-muted-foreground">Manage your active subscription and quota tier.</span></div>` +
    `</div></div></div>` +
    `<div class="space-y-2"><h3 class="m-0 font-medium">Model Credits</h3>` +
    `<div class="agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">` +
    `<div id="models-ai-credit-overages" class="py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center">` +
    `<div class="min-w-0 flex-1 flex flex-col gap-0.5"><span class="min-w-0" id="credit-overages-label">Enable AI credit overages</span><span class="text-sm text-muted-foreground" id="credit-overages-desc">Use AI credits once model quota is exhausted.</span></div>` +
    `<div class="shrink-0">${renderSwitch("credit-overages-switch", st.aiCreditOverages, "credit-overages-label", "credit-overages-desc")}</div></div>` +
    `<div id="models-available-ai-credits" class="py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center">` +
    `<span class="text-sm text-foreground">Available AI credits</span>` +
    `<span class="text-sm font-medium text-foreground">${st.authenticated ? escapeHtml(String(st.account.availableCredits)) : "0"}</span></div>` +
    `</div></div>` +
    `<div class="space-y-2"><div class="flex items-center justify-between">` +
    `<h3 class="m-0 font-medium">Primary Account &amp; Rotation Pool (${activeCount}/${totalCount} active)</h3>` +
    `<button type="button" class="agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center bg-secondary text-secondary-foreground hover:text-foreground border-none h-7 text-sm rounded-md gap-1.5 px-2.5" data-action="open-account-switcher">Switch Accounts</button>` +
    `</div>` +
    `<div class="agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border" data-testid="usage-rotation-pool">${poolRowsHtml}</div></div>` +
    `<div class="space-y-2" id="models-quota" data-testid="models-quota-section"><h3 class="m-0 font-medium">Model Quota</h3>` +
    `<div class="agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">` +
    `<div class="py-2 px-3 text-sm text-muted-foreground">Live quota windows refresh automatically for active pool accounts.</div>` +
    `</div></div></div></div>`
  );
}

/**
 * Render the Permissions pane verbatim from parity/dom/live_rip/settings.html.
 */
export function renderPermissionsPaneHtml(state) {
  const st = normalizeSettingsDialogState(state);
  return (
    `<div class="p-6 flex flex-col gap-4 w-full max-w-2xl mx-auto">` +
    `<div class="flex flex-col gap-2 w-full mb-2 bg-transparent">` +
    `<div class="flex justify-between items-start gap-4 w-full bg-transparent pr-8 lg:pr-0">` +
    `<div class="flex-1 flex flex-col gap-1 min-w-0 bg-transparent">` +
    `<h2 class="text-2xl m-0 font-medium truncate text-foreground flex-1">Permissions</h2>` +
    `<div class="text-muted-foreground bg-transparent">Control what the agent can access and run without asking for approval.</div>` +
    `</div></div></div>` +
    `<div class="flex flex-col gap-8 w-full"><div class="space-y-6"><div id="agent-permissions">` +
    `<div class="flex flex-col gap-8 w-full bg-transparent"><div class="space-y-2">` +
    `<div class="flex flex-col gap-1"><div class="flex items-center justify-between"><div class="flex items-center gap-1.5"><h3 class="m-0 font-medium">Global Permissions</h3></div></div>` +
    `<div class="text-sm text-muted-foreground leading-relaxed"><span>Configure global allowed and denied resource permissions. <a href="https://antigravity.google/docs/permissions" target="_blank" rel="noopener noreferrer" class="text-link hover:underline cursor-pointer font-medium">Learn more</a>.</span></div></div>` +
    `<div><div class="agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">` +
    `<div id="permissions-preset" class="w-full"><div class="py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center">` +
    `<div class="min-w-0 flex-1 flex flex-col gap-0.5"><div class="flex min-w-0 items-center gap-1.5"><span class="min-w-0">Permission preset</span></div><span class="text-sm text-muted-foreground whitespace-pre-wrap">Controls the actions the agent can take.</span></div>` +
    `<div class="shrink-0">${renderSelectTrigger("permissions-preset-select", st.permissionPreset)}</div></div></div>` +
    `<div id="permissions-tool-permissions" data-testid="tool-permissions-row" class="w-full"><div class="py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center">` +
    `<div class="min-w-0 flex-1 flex flex-col gap-0.5"><div class="flex min-w-0 items-center gap-1.5"><span class="min-w-0">Tool permissions</span><span data-testid="settings-row-badge" class="px-1.5 py-0.5 text-xs rounded bg-secondary text-secondary-foreground">${escapeHtml(st.permissionPreset)}</span></div><span class="text-sm text-muted-foreground whitespace-pre-wrap">Manage shell, file edit, and MCP tool execution rules.</span></div>` +
    `<div class="shrink-0"><button type="button" class="agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center bg-secondary text-secondary-foreground hover:text-foreground border-none h-7 text-sm rounded-md gap-1.5 px-2.5">Configure</button></div></div></div>` +
    `<div id="permissions-network-rules" class="w-full"><div class="py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center">` +
    `<div class="min-w-0 flex-1 flex flex-col gap-0.5"><div class="flex min-w-0 items-center gap-1.5"><span class="min-w-0">Network rules</span></div><span class="text-sm text-muted-foreground whitespace-pre-wrap">Allowlist or denylist outbound network domains.</span></div>` +
    `<div class="shrink-0"><button type="button" class="agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center bg-secondary text-secondary-foreground hover:text-foreground border-none h-7 text-sm rounded-md gap-1.5 px-2.5">Edit Rules</button></div></div></div>` +
    `</div></div></div></div></div></div></div></div>`
  );
}

function renderBrowserPane(st) {
  return (
    `<div class="p-6 flex flex-col gap-4 w-full max-w-2xl mx-auto">` +
    `<div class="flex flex-col gap-2 w-full mb-2 bg-transparent">` +
    `<h2 class="text-2xl m-0 font-medium truncate text-foreground flex-1">Browser</h2>` +
    `<div class="text-muted-foreground bg-transparent">Configure browser subagent policies and actuation rules.</div></div>` +
    `<div id="browser-subagent" class="space-y-2"><h3 class="m-0 font-medium">Browser Subagent</h3>` +
    `<div class="agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">` +
    `<div id="browserJsExecutionPolicy" class="py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center">` +
    `<div class="min-w-0 flex-1 flex flex-col gap-0.5"><span class="min-w-0">JavaScript execution policy</span><span class="text-sm text-muted-foreground">Control when the browser subagent may run scripts on pages.</span></div>` +
    `<div class="shrink-0">${renderSelectTrigger("browser-js-policy-select", st.browserJsPolicy)}</div></div>` +
    `<div id="browser-actuation-rules" class="py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center">` +
    `<div class="min-w-0 flex-1 flex flex-col gap-0.5"><span class="min-w-0">Actuation rules</span><span class="text-sm text-muted-foreground">Manage allowed domains for browser automation.</span></div>` +
    `<div class="shrink-0"><button type="button" class="agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center bg-secondary text-secondary-foreground hover:text-foreground border-none h-7 text-sm rounded-md gap-1.5 px-2.5">Manage</button></div></div>` +
    `</div></div></div>`
  );
}

function renderConversationsPane() {
  return (
    `<div class="p-6 flex flex-col gap-4 w-full max-w-2xl mx-auto">` +
    `<div class="flex flex-col gap-2 w-full mb-2 bg-transparent">` +
    `<h2 class="text-2xl m-0 font-medium truncate text-foreground flex-1">Conversations</h2>` +
    `<div class="text-muted-foreground bg-transparent">Manage conversations not linked to a project workspace.</div></div>` +
    `<div class="agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">` +
    `<div class="py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center">` +
    `<div class="min-w-0 flex-1 flex flex-col gap-0.5"><span class="min-w-0">Conversation storage</span><span class="text-sm text-muted-foreground">Review and archive standalone conversation transcripts.</span></div>` +
    `<div class="shrink-0"><button type="button" class="agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center bg-secondary text-secondary-foreground hover:text-foreground border-none h-7 text-sm rounded-md gap-1.5 px-2.5">Manage</button></div></div>` +
    `</div></div>`
  );
}

function renderFeedbackPane() {
  return (
    `<div class="p-6 flex flex-col gap-4 w-full max-w-2xl mx-auto">` +
    `<div class="flex flex-col gap-2 w-full mb-2 bg-transparent">` +
    `<h2 class="text-2xl m-0 font-medium truncate text-foreground flex-1">Give Feedback</h2>` +
    `<div class="text-muted-foreground bg-transparent">Share bug reports or feature suggestions with the team.</div></div>` +
    `<div class="agy-card bg-transparent rounded-xl border border-border overflow-hidden p-3 flex flex-col gap-3">` +
    `<textarea rows="5" aria-label="Feedback message" placeholder="Describe your feedback..." class="w-full rounded-lg bg-muted border border-border p-2.5 text-sm text-foreground outline-none resize-none"></textarea>` +
    `<div class="flex justify-end"><button type="button" class="agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center bg-primary text-primary-foreground border-none h-8 text-sm rounded-md gap-1.5 px-3">Submit Feedback</button></div>` +
    `</div></div>`
  );
}

function renderAccountPane(st) {
  const emailDisplay = st.authenticated && !st.hideAccountInfo ? st.account.email : "Hidden";
  const planDisplay = st.authenticated ? st.account.plan : "Sign in to view plan";
  return (
    `<div class="p-6 flex flex-col gap-4 w-full max-w-2xl mx-auto">` +
    `<div class="flex flex-col gap-2 w-full mb-2 bg-transparent">` +
    `<div class="flex justify-between items-start gap-4 w-full bg-transparent pr-8 lg:pr-0">` +
    `<div class="flex-1 flex flex-col gap-1 min-w-0 bg-transparent">` +
    `<div class="flex items-center gap-1.5 min-w-0"><h2 class="text-2xl m-0 font-medium truncate text-foreground">Account</h2>` +
    `<div class="shrink-0"><button class="agy-button agy-button-icon-lg inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary h-7 w-7 shrink-0 flex items-center justify-center rounded-lg" aria-label="Refresh plan and quota" data-testid="settings-account-refresh-button" type="button">${SVG_REFRESH}</button></div></div>` +
    `<div class="text-muted-foreground bg-transparent">Manage your plan, credentials, and general preferences.</div>` +
    `</div></div></div>` +
    `<div class="flex flex-col gap-8 w-full">` +
    `<div class="space-y-2"><h3 class="m-0 font-medium">General</h3>` +
    `<div class="agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">` +
    `<div id="account-telemetry" class="w-full"><div data-testid="telemetry-setting-row" class="py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center">` +
    `<div class="min-w-0 flex-1 flex flex-col gap-0.5"><span class="min-w-0" id="acct-telemetry-label">Enable telemetry</span><span class="text-sm text-muted-foreground whitespace-pre-wrap" id="acct-telemetry-desc">When toggled on, Antigravity collects usage data to help Google enhance performance and features.</span></div>` +
    `<div class="shrink-0">${renderSwitch("acct-telemetry-switch", st.telemetryEnabled, "acct-telemetry-label", "acct-telemetry-desc")}</div></div></div>` +
    `<div id="account-marketing-emails" class="w-full"><div class="py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center">` +
    `<div class="min-w-0 flex-1 flex flex-col gap-0.5"><span class="min-w-0" id="acct-marketing-label">Marketing emails</span><span class="text-sm text-muted-foreground whitespace-pre-wrap" id="acct-marketing-desc">Receive product updates, tips, and promotions from Google Antigravity via email.</span></div>` +
    `<div class="shrink-0">${renderSwitch("acct-marketing-switch", st.marketingEmails, "acct-marketing-label", "acct-marketing-desc")}</div></div></div>` +
    `<div id="hideAccountInfo" class="w-full"><div class="py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center">` +
    `<div class="min-w-0 flex-1 flex flex-col gap-0.5"><span class="min-w-0" id="acct-hide-label">Hide name and email</span><span class="text-sm text-muted-foreground whitespace-pre-wrap" id="acct-hide-desc">Hide your name, email, and profile photo from the greeting, settings, and feedback screens.</span></div>` +
    `<div class="shrink-0">${renderSwitch("acct-hide-switch", st.hideAccountInfo, "acct-hide-label", "acct-hide-desc")}</div></div></div>` +
    `</div></div>` +
    `<div class="space-y-2"><h3 class="m-0 font-medium">Account</h3>` +
    `<div class="agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">` +
    `<div id="account-plan" class="py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center">` +
    `<div class="min-w-0 flex-1 flex flex-col gap-0.5"><div class="font-medium">Your plan: ${escapeHtml(planDisplay)}</div><span class="text-sm text-muted-foreground whitespace-pre-wrap">You are subscribed to the best Google AI plan.</span></div></div>` +
    `<div id="account-email" class="py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center">` +
    `<div class="min-w-0 flex-1 flex flex-col gap-0.5"><span class="min-w-0">Email</span><span class="text-sm text-muted-foreground whitespace-pre-wrap">${escapeHtml(emailDisplay)}</span></div>` +
    `<div class="shrink-0"><button type="button" class="agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-secondary text-secondary-foreground hover:text-foreground border-none h-7 text-base rounded-md gap-1.5 px-2.5">Sign Out</button></div></div>` +
    `</div></div>` +
    `<div class="text-sm text-muted-foreground mt-auto pt-4">By using this app, you agree to its <a href="https://antigravity.google/terms" class="text-link hover:underline" target="_blank" rel="noreferrer">Terms of Service</a></div>` +
    `</div></div>`
  );
}

/**
 * Render the Sync and QR pane.
 * Zero-leak: never serializes 25-word phrases, tokens, or private synced device lists
 * when unauthenticated.
 */
export function renderSyncQrPaneHtml(state) {
  const st = normalizeSettingsDialogState(state);
  const devices = st.authenticated ? st.syncedDevices : [];
  const deviceRowsHtml = devices.length > 0
    ? devices
        .map(
          (d) =>
            `<div class="py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center" data-testid="synced-device-row">` +
            `<div class="min-w-0 flex-1 flex flex-col gap-0.5">` +
            `<div class="text-sm font-medium text-foreground">${escapeHtml(d.name)} <span class="text-xs text-muted-foreground font-normal">(${escapeHtml(d.platform)})</span></div>` +
            (d.lastSeen ? `<span class="text-xs text-muted-foreground">Last seen: ${escapeHtml(d.lastSeen)}</span>` : "") +
            `</div></div>`
        )
        .join("")
    : `<div class="py-3 px-3 text-sm text-muted-foreground">No synced devices linked yet.</div>`;

  const statusText = !st.authenticated
    ? "Sign in required"
    : (st.syncActive ? "Sync Chain Active" : "Not Paired");

  return (
    `<div class="p-6 flex flex-col gap-4 w-full max-w-2xl mx-auto" data-testid="settings-sync-pane">` +
    `<div class="flex flex-col gap-2 w-full mb-2 bg-transparent">` +
    `<h2 class="text-2xl m-0 font-medium truncate text-foreground flex-1">Sync</h2>` +
    `<div class="text-muted-foreground bg-transparent">Pair devices end-to-end using QR code or a 25-word sync phrase.</div></div>` +
    `<div class="flex flex-col gap-8 w-full">` +
    `<div class="space-y-2"><div class="flex items-center justify-between"><h3 class="m-0 font-medium">Sync Chain</h3>` +
    `<span class="text-xs font-medium text-muted-foreground" data-testid="sync-chain-status">${escapeHtml(statusText)}</span></div>` +
    `<div class="agy-card bg-transparent rounded-xl border border-border overflow-hidden p-4 flex flex-col gap-4">` +
    `<div class="flex flex-wrap gap-2">` +
    `<button type="button" data-sync-action="start" data-testid="sync-start-btn" class="agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center bg-primary text-primary-foreground border-none h-7 text-sm rounded-md gap-1.5 px-3">Start Sync Chain</button>` +
    `<button type="button" data-sync-action="show" data-testid="sync-show-qr-btn" class="agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center bg-secondary text-secondary-foreground hover:text-foreground border-none h-7 text-sm rounded-md gap-1.5 px-3">Show QR &amp; 25 Words</button>` +
    `<button type="button" data-sync-action="join" data-testid="sync-join-btn" class="agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center bg-secondary text-secondary-foreground hover:text-foreground border-none h-7 text-sm rounded-md gap-1.5 px-3">Join Sync Chain</button>` +
    `</div>` +
    `<div class="flex items-center gap-4 border-t border-border pt-3" data-testid="sync-qr-panel" data-sync-mode="${escapeHtml(st.syncChainMode)}">` +
    `<div class="w-24 h-24 rounded-lg border border-border bg-muted flex items-center justify-center text-xs text-muted-foreground select-none" data-testid="sync-qr-matrix" data-matrix-size="${st.syncQrMatrixSize}">QR ${st.syncQrMatrixSize}x${st.syncQrMatrixSize}</div>` +
    `<div class="min-w-0 flex-1 flex flex-col gap-1">` +
    `<div class="text-sm font-medium text-foreground">Zero-knowledge device pairing</div>` +
    `<div class="text-xs text-muted-foreground">Scan the QR code on your second device or open Join Sync Chain to paste a sync phrase locally. Phrases are never serialized into SSR HTML.</div>` +
    `</div></div></div></div>` +
    `<div class="space-y-2"><h3 class="m-0 font-medium">Synced Devices</h3>` +
    `<div class="agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border" data-testid="synced-devices-list">${deviceRowsHtml}</div></div>` +
    `</div></div>`
  );
}

/**
 * Render a single Settings pane by id (11 core panes plus sync).
 */
export function renderSettingsPaneHtml(paneId, state) {
  const st = normalizeSettingsDialogState(state);
  switch (String(paneId || st.activePane).toLowerCase()) {
    case "general": return renderGeneralPane(st);
    case "appearance": return renderAppearancePane(st);
    case "voice": return renderVoicePane(st);
    case "shortcuts": return renderShortcutsPane();
    case "notifications": return renderNotificationsPane(st);
    case "usage": return renderUsagePaneHtml(st);
    case "permissions": return renderPermissionsPaneHtml(st);
    case "browser": return renderBrowserPane(st);
    case "conversations": return renderConversationsPane();
    case "feedback": return renderFeedbackPane();
    case "account": return renderAccountPane(st);
    case "sync": return renderSyncQrPaneHtml(st);
    default: return renderGeneralPane(st);
  }
}

/**
 * Pure SSR renderer for the full Antigravity Settings dialog modal shell.
 * Returns empty string when state.open is false.
 * Accepts either a plain state object or a binary ArrayBuffer/ArrayBufferView.
 */
export function renderSettingsDialogHtml(state) {
  const st = normalizeSettingsDialogState(state);
  if (!st.open) return "";

  const paneOrder = [
    "account",
    "general",
    "appearance",
    "voice",
    "shortcuts",
    "notifications",
    "usage",
    "permissions",
    "browser",
    "conversations",
    "feedback",
    "sync",
  ];

  let panesHtml = "";
  for (let i = 0; i < paneOrder.length; i++) {
    const pid = paneOrder[i];
    const isActive = st.activePane === pid;
    panesHtml +=
      `<div data-pane-id="${pid}" style="display: ${isActive ? "block" : "none"};">` +
      `<div class="w-full bg-transparent h-full overflow-y-auto">${renderSettingsPaneHtml(pid, st)}</div></div>`;
  }

  return (
    `<div data-open="" tabindex="-1" data-base-ui-focusable="" role="dialog" data-modal-shell="" aria-label="Settings" ` +
    `class="agy-dialog bg-background w-full h-full overflow-hidden flex flex-col relative settings-modal-container outline-none animate-modalScaleIn max-w-5xl max-h-[80vh] rounded-2xl shadow-2xl border" style="--nested-dialogs: 0;">` +
    `<button class="agy-button agy-button-icon-lg inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary h-7 w-7 shrink-0 flex items-center justify-center rounded-lg absolute z-30 no-focus-ring top-4 right-4" aria-label="Close" type="button" data-autofocus="true">${SVG_CLOSE}</button>` +
    `<div class="flex-1 overflow-hidden min-h-0"><div class="h-full w-full bg-background text-foreground overflow-hidden">` +
    `<div class="relative w-full h-full flex flex-col overflow-hidden"><div class="flex-1 min-h-0 w-full relative">` +
    `<div data-split-root="true" class="relative flex w-full h-full outline-none">` +
    `<div class="flex" style="position: relative; width: 224px; flex-shrink: 0; overflow: hidden;">` +
    `<div class="h-full w-full" style="display: flex; flex-direction: row; width: 100%; height: 100%;">` +
    renderSettingsSidebarHtml(st) +
    `</div></div>` +
    `<div data-split-fill-edge="left" style="position: relative; flex-grow: 1; flex-basis: 0px; min-width: 0px;">` +
    `<div class="relative w-full h-full min-h-0 flex-grow flex flex-col">` +
    `<div data-testid="settings-main-scroller" class="flex w-full h-full overflow-auto min-h-0">` +
    `<div class="grow w-full">${panesHtml}</div>` +
    `</div></div></div></div></div></div></div></div></div>`
  );
}
