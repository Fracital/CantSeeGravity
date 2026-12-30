/**
 * Darkmatter Onboarding flow: local-first profile, avatar, appearance,
 * QR / Sync Chain session linking, padded OAuth provider cards with runtime
 * desktop gating, Puter browser sign-in, expandable API key setup, and calm
 * guest skip. Zero corporate telemetry bloat, zero bundler, pure ES module.
 */

export const ONBOARDING_COMPLETED_KEY = "csg.onboarding.completed.v1";
import {
  SSH_PICKER_ICONS,
  autoScanAndImportAccounts,
  formatTargetLabel,
  loadKeychainAccounts,
  loadSshSyncPrefs,
  mergeImportedAccounts,
  pullAccountsFromTarget,
  saveSshSyncPrefs,
  targetIconHtml
} from "../sync/ssh_account_sync.js";
export const PROFILE_STORAGE_KEY = "csg.profile.v1";
export const SETTINGS_STORAGE_KEY = "csg.settings.state.v1";
export const FESTIVE_STORAGE_KEY = "agy.festive.v1";
export const SYNC_SESSIONS_STORAGE_KEY = "csg.sync.sessions.v1";
export const SYNC_TOKEN_STORAGE_KEY = "csg.sync.token.v1";
export const API_KEYS_STORAGE_KEY = "csg.apikeys.v1";
export const CSG_ONB_STORAGE_KEY = "csg_onboarding_state_v1";

export const INSTALL_COMMAND =
  "curl -fsSL https://raw.githubusercontent.com/Fracital/Darkmatter/main/install.sh | sh";
export const RELEASES_URL = "https://github.com/Fracital/Darkmatter/releases";
export const DARKMATTER_LOGO_URL = "/brand/svg/darkmatter-logo.svg";
export const DARCY_AVATAR_URL = "/assets/images/darcy-avatar.png";

export const DEFAULT_PROFILE = Object.freeze({
  displayName: "Darcy Reed",
  avatarDataUrl: DARCY_AVATAR_URL,
  presetId: "darcy",
  guest: false
});

export const ONBOARDING_CAP_FLAGS = Object.freeze({
  PUTER: 1 << 0,
  WEB_OAUTH: 1 << 1,
  DESKTOP_REQUIRED: 1 << 2,
  API_KEY: 1 << 3,
  GUEST: 1 << 4,
  QR_SCAN: 1 << 5
});

export const ONBOARDING_STEPS = Object.freeze([
  {
    stepId: 2,
    key: "welcome-signin",
    label: "Sign In",
    title: "How do you want to use Darkmatter?",
    subtitle: "Customize your profile, link a running session, or pick a provider.",
    testId: "onboarding-unified-sign-in"
  },
  {
    stepId: 1,
    key: "theme-picker",
    label: "Theme",
    title: "Choose your appearance",
    subtitle: "Pick T-Mobile Velvet, Stock Dark, Midnight Obsidian, or Stock Light.",
    testId: "onboarding-theme-picker"
  },
  {
    stepId: 9,
    key: "interface-layout",
    label: "Interface Layout",
    title: "Interface Layout",
    subtitle: "Configure your interface layout, chat input, and workspace defaults.",
    testId: "onboarding-interface-layout"
  },
  {
    stepId: 7,
    key: "terms-telemetry",
    label: "Privacy",
    title: "Local-First Privacy",
    subtitle: "Darkmatter runs without corporate telemetry or marketing opt-ins by default.",
    testId: "post-onboarding-terms-body"
  },
  {
    stepId: 8,
    key: "starter-plugins",
    label: "Providers",
    title: "Choose your providers",
    subtitle: "Use free browser providers, link a desktop session, or bring an API key.",
    testId: "onboarding-starter-plugins"
  },
  {
    stepId: 10,
    key: "persona",
    label: "Profile",
    title: "How do you want to use Darkmatter?",
    subtitle: "Set your display name, avatar, and appearance right on arrival.",
    testId: "onboarding-persona-picker"
  },
  {
    stepId: 4,
    key: "complete",
    label: "Done",
    title: "Welcome to Darkmatter",
    subtitle: "Your workspace is ready.",
    testId: "onboarding-complete-btn"
  }
]);

export const ONBOARDING_PREF_KEYS = Object.freeze([
  "agy.onboarding",
  "agy.onboarding.lastLoginIsGcpTos",
  "agy.onboarding.lastLoginStrategy",
  "agy.onboarding.lastLoginUsername",
  "agy.onboarding.lastWifProvider",
  "agy.onboarding.welcomeModalSeen",
  "jetski.onboarding",
  "jetski.onboarding.cloudResourceDisclosureSeen"
]);

export const UPDATER_IPC_CHANNELS = Object.freeze([
  "updater:apply",
  "updater:check-for-updates",
  "updater:get-state",
  "updater:quit-and-install",
  "updater:state-changed"
]);

export const ANALYTICS_RPC_PATHS = Object.freeze([
  "/exa.analytics_pb.AnalyticsService/RecordCommandUsage",
  "/exa.analytics_pb.AnalyticsService/RecordCortexTrajectory"
]);

export const DEFAULT_ACCOUNTS = Object.freeze([]);

export const ONBOARDING_THEMES = Object.freeze([
  Object.freeze({
    id: "tmobile-card",
    label: "T-Mobile Velvet",
    bg: "#05000a",
    card: "#0f0011",
    accent: "#d6006c",
    fg: "#ececef",
    border: "#260019",
    wallpaper: "tmobile-velvet",
    light: false
  }),
  Object.freeze({
    id: "default",
    label: "Stock Dark",
    bg: "#141418",
    card: "#1b1b21",
    accent: "#f3f3f7",
    fg: "#f3f3f7",
    border: "#2a2a32",
    wallpaper: "none",
    light: false
  }),
  Object.freeze({
    id: "abstract",
    label: "Midnight Obsidian",
    bg: "#08080a",
    card: "#111114",
    accent: "#f4f5f6",
    fg: "#f4f5f6",
    border: "#26262e",
    wallpaper: "none",
    light: false
  }),
  Object.freeze({
    id: "light",
    label: "Stock Light",
    bg: "#f5f5f4",
    card: "#ffffff",
    accent: "#111111",
    fg: "#111111",
    border: "#d4d4d8",
    wallpaper: "none",
    light: true
  })
]);

const VELVET_CREST_DATA_URL =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0' y1='0' x2='1' y2='1'%3E%3Cstop offset='0' stop-color='%23d6006c'/%3E%3Cstop offset='1' stop-color='%233b0054'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='64' height='64' rx='16' fill='url(%23g)'/%3E%3Ccircle cx='32' cy='25' r='11' fill='%23ffffff' fill-opacity='0.9'/%3E%3Cpath d='M16 51c2-9 9-14 16-14s14 5 16 14' fill='%23ffffff' fill-opacity='0.9'/%3E%3C/svg%3E";

const OBSIDIAN_PRISM_DATA_URL =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0' y1='0' x2='1' y2='1'%3E%3Cstop offset='0' stop-color='%23101828'/%3E%3Cstop offset='1' stop-color='%234cbd9f'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='64' height='64' rx='16' fill='url(%23g)'/%3E%3Cpath d='M32 12l16 32H16z' fill='%23ececef' fill-opacity='0.88'/%3E%3C/svg%3E";

export const ONBOARDING_PRESET_AVATARS = Object.freeze([
  Object.freeze({ id: "darcy", label: "Darcy", url: DARCY_AVATAR_URL }),
  Object.freeze({ id: "syringe", label: "Darkmatter Logo", url: DARKMATTER_LOGO_URL }),
  Object.freeze({ id: "velvet", label: "Velvet Crest", url: VELVET_CREST_DATA_URL }),
  Object.freeze({ id: "prism", label: "Obsidian Prism", url: OBSIDIAN_PRISM_DATA_URL })
]);

export const ONBOARDING_PROVIDERS = Object.freeze([
  Object.freeze({
    id: "puter",
    label: "Puter",
    subtitle: "Instant multi-model AI right in your browser, no key required.",
    badge: "Free in browser",
    iconKey: "puter",
    actionLabel: "Sign in with Puter",
    capabilities: ONBOARDING_CAP_FLAGS.PUTER | ONBOARDING_CAP_FLAGS.WEB_OAUTH,
    requiresDesktop: false
  }),
  Object.freeze({
    id: "gemini",
    label: "Google / Gemini",
    subtitle: "Sign in with Google for Gemini models in the browser.",
    badge: "Browser ready",
    iconKey: "gemini",
    actionLabel: "Continue with Gemini",
    capabilities: ONBOARDING_CAP_FLAGS.WEB_OAUTH | ONBOARDING_CAP_FLAGS.API_KEY,
    requiresDesktop: false
  }),
  Object.freeze({
    id: "aistudio",
    label: "AI Studio",
    subtitle: "Connect Google AI Studio projects and Gemini keys.",
    badge: "Browser ready",
    iconKey: "aistudio",
    actionLabel: "Connect AI Studio",
    capabilities: ONBOARDING_CAP_FLAGS.WEB_OAUTH | ONBOARDING_CAP_FLAGS.API_KEY,
    requiresDesktop: false
  }),
  Object.freeze({
    id: "openai",
    label: "OpenAI / ChatGPT",
    subtitle: "Use GPT and o-series models directly from the web.",
    badge: "Browser ready",
    iconKey: "openai",
    actionLabel: "Continue with OpenAI",
    capabilities: ONBOARDING_CAP_FLAGS.WEB_OAUTH | ONBOARDING_CAP_FLAGS.API_KEY,
    requiresDesktop: false
  }),
  Object.freeze({
    id: "minimax",
    label: "MiniMax",
    subtitle: "Fast MiniMax reasoning and coding endpoints.",
    badge: "Browser ready",
    iconKey: "minimax",
    actionLabel: "Connect MiniMax",
    capabilities: ONBOARDING_CAP_FLAGS.WEB_OAUTH | ONBOARDING_CAP_FLAGS.API_KEY,
    requiresDesktop: false
  }),
  Object.freeze({
    id: "opencode",
    label: "OpenCode",
    subtitle: "OpenCode workspaces and models ready in browser.",
    badge: "Browser ready",
    iconKey: "opencode",
    actionLabel: "Connect OpenCode",
    capabilities: ONBOARDING_CAP_FLAGS.WEB_OAUTH | ONBOARDING_CAP_FLAGS.API_KEY,
    requiresDesktop: false
  }),
  Object.freeze({
    id: "freebuff",
    label: "Freebuff",
    subtitle: "Free community inference endpoints with quick start.",
    badge: "Browser ready",
    iconKey: "freebuff",
    actionLabel: "Use Freebuff",
    capabilities: ONBOARDING_CAP_FLAGS.WEB_OAUTH,
    requiresDesktop: false
  }),
  Object.freeze({
    id: "claude-cli",
    label: "Claude Code CLI",
    subtitle: "Local Claude Code runtime bridged from your desktop.",
    badge: "Desktop app required",
    iconKey: "claude",
    actionLabel: "Connect Claude CLI",
    capabilities: ONBOARDING_CAP_FLAGS.DESKTOP_REQUIRED | ONBOARDING_CAP_FLAGS.API_KEY,
    requiresDesktop: true
  }),
  Object.freeze({
    id: "gemini-cli",
    label: "Gemini CLI",
    subtitle: "Local Gemini CLI tools running on your workstation.",
    badge: "Desktop app required",
    iconKey: "gemini",
    actionLabel: "Connect Gemini CLI",
    capabilities: ONBOARDING_CAP_FLAGS.DESKTOP_REQUIRED,
    requiresDesktop: true
  }),
  Object.freeze({
    id: "local-firejail",
    label: "Local Host / Firejail Agent",
    subtitle: "Sandboxed local shell, git, and Firejail agent runtime.",
    badge: "Desktop app required",
    iconKey: "firejail",
    actionLabel: "Attach Local Host",
    capabilities: ONBOARDING_CAP_FLAGS.DESKTOP_REQUIRED | ONBOARDING_CAP_FLAGS.QR_SCAN,
    requiresDesktop: true
  })
]);

export const API_KEY_PROVIDERS = Object.freeze([
  Object.freeze({ id: "gemini", label: "Gemini" }),
  Object.freeze({ id: "anthropic", label: "Anthropic" }),
  Object.freeze({ id: "openai", label: "OpenAI" }),
  Object.freeze({ id: "openrouter", label: "OpenRouter" }),
  Object.freeze({ id: "custom", label: "Custom OpenAI-compatible URL" })
]);

const SAFE_AVATAR_URL_RE = /^(?:\/[A-Za-z0-9_./-]+|https?:\/\/[^\s"'<>]+|data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+|data:image\/svg\+xml,%3Csvg[\s\S]+%3C\/svg%3E)$/i;
const SAFE_UPLOAD_DATA_URL_RE = /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i;
const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
const AVATAR_MAX_DIM = 192;

export function escapeHtml(s) {
  return String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function getStorage() {
  try {
    if (typeof window !== "undefined" && window.localStorage) return window.localStorage;
    if (typeof localStorage !== "undefined") return localStorage;
  } catch {
    return null;
  }
  return null;
}

function readJson(key, fallback = null) {
  const storage = getStorage();
  if (!storage || typeof storage.getItem !== "function") return fallback;
  try {
    const raw = storage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (parsed === null || parsed === undefined) return fallback;
    if (Array.isArray(fallback) && !Array.isArray(parsed)) return fallback;
    if (fallback && typeof fallback === "object" && !Array.isArray(fallback)) {
      if (typeof parsed !== "object" || Array.isArray(parsed)) return fallback;
    }
    return parsed;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  const storage = getStorage();
  if (!storage || typeof storage.setItem !== "function") return false;
  try {
    storage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function dispatchAppEvent(name, detail) {
  if (typeof window === "undefined" || typeof window.dispatchEvent !== "function") return;
  try {
    const EventCtor =
      (typeof window.CustomEvent === "function" && window.CustomEvent) ||
      (typeof CustomEvent === "function" && CustomEvent);
    if (EventCtor) {
      window.dispatchEvent(new EventCtor(name, { detail }));
    }
  } catch {
    /* ignore event dispatch errors in minimal environments */
  }
}

function isSafeAvatarUrl(url) {
  return typeof url === "string" && SAFE_AVATAR_URL_RE.test(url.trim());
}

function isSafeHttpUrl(raw) {
  try {
    const u = new URL(String(raw || "").trim());
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

function renderGeminiSvg(uid) {
  const p = `dm-gem-${uid}`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" data-icon="" data-agy-model-logo="gemini" aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none">` +
    `<defs>` +
    `<linearGradient id="${p}-base" x1="15%" y1="15%" x2="85%" y2="85%"><stop offset="0%" stop-color="#b668a4"/><stop offset="48%" stop-color="#3884f4"/><stop offset="100%" stop-color="#4cbd9f"/></linearGradient>` +
    `<radialGradient id="${p}-top" cx="50%" cy="6%" r="52%"><stop offset="0%" stop-color="#b668a4"/><stop offset="45%" stop-color="#994b75" stop-opacity="0.72"/><stop offset="100%" stop-color="#994b75" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="${p}-left" cx="6%" cy="50%" r="50%"><stop offset="0%" stop-color="#caaa6f"/><stop offset="48%" stop-color="#c8af6c" stop-opacity="0.78"/><stop offset="100%" stop-color="#c8af6c" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="${p}-bot" cx="50%" cy="94%" r="52%"><stop offset="0%" stop-color="#4cbd9f"/><stop offset="48%" stop-color="#3eaf91" stop-opacity="0.78"/><stop offset="100%" stop-color="#3eaf91" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="${p}-right" cx="94%" cy="50%" r="54%"><stop offset="0%" stop-color="#3990f9"/><stop offset="52%" stop-color="#3884f4" stop-opacity="0.82"/><stop offset="100%" stop-color="#3884f4" stop-opacity="0"/></radialGradient>` +
    `</defs>` +
    `<path d="M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z" fill="url(#${p}-base)"/>` +
    `<path d="M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z" fill="url(#${p}-top)"/>` +
    `<path d="M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z" fill="url(#${p}-left)"/>` +
    `<path d="M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z" fill="url(#${p}-bot)"/>` +
    `<path d="M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z" fill="url(#${p}-right)"/>` +
    `</svg>`
  );
}

function renderProviderIconSvg(iconKey, uid) {
  switch (iconKey) {
    case "gemini":
      return renderGeminiSvg(uid);
    case "aistudio":
      return `<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none"><defs><linearGradient id="dm-ais-${uid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#4285f4"/><stop offset="100%" stop-color="#9b72cb"/></linearGradient></defs><path d="M12 2c.7 5.2 4.8 9.3 10 10-5.2.7-9.3 4.8-10 10-.7-5.2-4.8-9.3-10-10 5.2-.7 9.3-4.8 10-10Z" fill="url(#dm-ais-${uid})"/></svg>`;
    case "puter":
      return `<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none"><defs><linearGradient id="dm-put-${uid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#38bdf8"/><stop offset="100%" stop-color="#6366f1"/></linearGradient></defs><rect x="2" y="2" width="20" height="20" rx="6" fill="url(#dm-put-${uid})"/><path d="M8.5 16.5V7.5h4.2a2.9 2.9 0 0 1 0 5.8h-2v3.2H8.5Zm2.2-5.1h1.8a1.05 1.05 0 0 0 0-2.1h-1.8v2.1Z" fill="#ffffff"/></svg>`;
    case "claude":
      return `<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="#d97757"><path d="M4.71 15.96l4.72-2.65.08-.23-.08-.13h-.23l-.79-.05-2.69-.07-2.34-.1-2.26-.12-.57-.12-.53-.71.05-.35.48-.32.69.06 1.52.1 2.28.16 1.65.1 2.45.25h.39l.05-.16-.13-.1-.1-.09L7.2 9.48 4.65 7.79l-1.33-.97-.72-.49-.36-.46-.16-1 .65-.72.88.06.22.06.89.68 1.9 1.47 2.48 1.83.36.3.15-.1-.02-.08-.16-.27-1.35-2.44-1.44-2.48-.64-1.03-.17-.62c-.06-.25-.1-.47-.1-.73l.75-1.01.41-.13.99.13.42.36.62 1.41 1 2.22 1.55 3.02.45.9.24.83.09.25h.16v-.15l.13-1.7.24-2.1.23-2.69.08-.76.37-.9.74-.49.58.28.48.68-.07.44-.28 1.85-.56 2.9-.36 1.94h.21l.24-.24.98-1.3 1.65-2.06.73-.82.85-.9.54-.43h1.03l.76 1.13-.34 1.16-1.06 1.35-.88 1.14-1.26 1.7-.79 1.36.07.11.19-.02 2.85-.61 1.54-.28 1.84-.31.83.39.09.4-.33.81-1.97.48-2.31.46-3.44.81-.04.03.05.06 1.55.15.66.03h1.62l3.02.22.79.52.47.64-.08.48-1.21.62-1.64-.39-3.82-.91-1.31-.33h-.18v.11l1.09 1.07 2 1.81 2.51 2.33.13.58-.32.45-.34-.05-2.2-1.66-.85-.74-1.93-1.62h-.13v.17l.44.65 2.35 3.53.12 1.08-.17.35-.61.21-.67-.12-1.37-1.93-1.42-2.17-1.14-1.95-.14.08-.68 7.26-.32.37-.73.28-.61-.46-.32-.75.32-1.48.39-1.93.32-1.53.28-1.9.17-.63-.01-.04-.14.02-1.44 1.98-2.19 2.96-1.73 1.85-.41.17-.72-.37.07-.66.4-.59 2.4-3.05 1.44-1.89.94-1.09-.01-.16h-.06L6.3 18.23l-1.14.15-.49-.46.06-.75.23-.24 1.92-1.32z"/></svg>`;
    case "openai":
      return `<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="#10a37f"><path d="M22.282 9.821a5.985 5.985 0 0 0-.516-4.91 6.046 6.046 0 0 0-6.51-2.9A6.065 6.065 0 0 0 4.981 4.18a5.985 5.985 0 0 0-3.998 2.9 6.046 6.046 0 0 0 .743 7.097 5.98 5.98 0 0 0 .51 4.911 6.051 6.051 0 0 0 6.515 2.9A5.985 5.985 0 0 0 13.26 24a6.056 6.056 0 0 0 5.772-4.206 5.99 5.99 0 0 0 3.997-2.9 6.056 6.056 0 0 0-.747-7.073zM13.26 22.43a4.476 4.476 0 0 1-2.876-1.04l.141-.081 4.779-2.758a.795.795 0 0 0 .392-.681v-6.737l2.02 1.168a.071.071 0 0 1 .038.052v5.583a4.504 4.504 0 0 1-4.494 4.494zM3.6 18.304a4.47 4.47 0 0 1-.535-3.014l.142.085 4.783 2.759a.771.771 0 0 0 .78 0l5.843-3.369v2.332a.08.08 0 0 1-.033.062L9.74 19.95a4.5 4.5 0 0 1-6.14-1.646zM2.34 7.896a4.485 4.485 0 0 1 2.366-1.973V11.6a.766.766 0 0 0 .388.676l5.815 3.355-2.02 1.168a.076.076 0 0 1-.071 0l-4.83-2.786A4.504 4.504 0 0 1 2.34 7.872zm16.597 3.855l-5.833-3.387L15.119 7.2a.076.076 0 0 1 .071 0l4.83 2.791a4.494 4.494 0 0 1-.676 8.105v-5.678a.79.79 0 0 0-.407-.667zm2.01-3.023l-.141-.085-4.774-2.782a.776.776 0 0 0-.785 0L9.409 9.23V6.897a.066.066 0 0 1 .028-.061l4.83-2.787a4.5 4.5 0 0 1 6.68 4.66zm-12.64 4.135l-2.02-1.164a.08.08 0 0 1-.038-.057V6.075a4.5 4.5 0 0 1 7.375-3.453l-.142.08L8.704 5.46a.795.795 0 0 0-.393.681zm1.097-2.365l2.602-1.5 2.607 1.5v2.999l-2.597 1.5-2.607-1.5z" fill="#10a37f"/></svg>`;
    case "minimax":
      return `<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" width="22" height="22" viewBox="0 0 24 24"><defs><linearGradient id="dm-mm-${uid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ff6b6b"/><stop offset="50%" stop-color="#e23b7c"/><stop offset="100%" stop-color="#7c3aed"/></linearGradient></defs><rect x="0.5" y="0.5" width="23" height="23" rx="5" fill="#000000"/><rect x="3.5" y="9" width="2.4" height="6" rx="1.2" fill="url(#dm-mm-${uid})"/><rect x="7.1" y="6" width="2.4" height="12" rx="1.2" fill="url(#dm-mm-${uid})"/><rect x="10.7" y="8" width="2.4" height="8" rx="1.2" fill="url(#dm-mm-${uid})"/><rect x="14.3" y="4.5" width="2.4" height="15" rx="1.2" fill="url(#dm-mm-${uid})"/><rect x="17.9" y="8.5" width="2.4" height="7" rx="1.2" fill="url(#dm-mm-${uid})"/></svg>`;
    case "opencode":
      return `<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="#8b5cf6" fill-rule="evenodd"><path d="M16 6H8v12h8V6zm4 16H4V2h16v20z"/></svg>`;
    case "freebuff":
      return `<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#22c55e" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2 3 14h9l-1 8 10-12h-9l1-8Z"/></svg>`;
    case "firejail":
    default:
      return `<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" width="22" height="22" viewBox="0 -960 960 960" fill="currentColor"><path d="M480-100.77q-130.77-35.38-215.38-154.23T180-520v-240l300-112.31L780-760v240q0,146.15-84.62,265T480-100.77Zm0-62.31q103.85-33 171.92-128.08T720-520v-198.46L480-808.46L240-718.46V-520q0,133.77 68.08,228.85T480-163.08ZM480-480Z"/></svg>`;
  }
}

const ICON_QR_CAMERA = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-275.39q68.85,0 116.73-47.88T644.61-440T596.73-556.73T480-604.61T363.27-556.73T315.39-440t47.88,116.73T480-275.39Zm0-60q-44.31,0-74.46-30.15T375.38-440t30.15-74.46T480-544.62t74.46,30.15T584.62-440t-30.15,74.46T480-335.38ZM172.31-140Q142-140 121-161t-21-51.31V-667.69Q100-698 121-719t51.31-21H294.46l74-80H591.54l74,80H787.69Q818-740 839-719t21,51.31v455.38Q860-182 839-161t-51.31,21H172.31Zm0-60H787.69q5.39,0 8.85-3.46t3.46-8.85V-667.69q0-5.39-3.46-8.85T787.69-680H638.77l-73.38-80H394.62l-73.38,80H172.31q-5.39,0-8.85,3.46T160-667.69v455.38q0,5.39 3.46,8.85t8.85,3.46ZM480-440Z"/></svg>`;
const ICON_LINK = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M432.31-298.46H281.54q-75.34,0-128.44-53.09T100-479.98t53.1-128.44t128.44-53.11H432.31v60H281.54q-50.38,0-85.96,35.58T160-480t35.58,85.96t85.96,35.58H432.31v60ZM330-450v-60H630v60H330ZM527.69-298.46v-60H678.46q50.38,0 85.96-35.58T800-480t-35.58-85.96t-85.96-35.58H527.69v-60H678.46q75.34,0 128.44,53.09T860-480.02T806.9-351.58T678.46-298.46H527.69Z"/></svg>`;
const ICON_KEY = `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M234.27-434.27Q215.39-453.15 215.39-480t18.88-45.73T280-544.61t45.73,18.88T344.61-480t-18.88,45.73T280-415.39t-45.73-18.88ZM280-260q-91.54,0-155.77-64.23T60-480t64.23-155.77T280-700q64.31,0 116.31,33.19T475.69-580H835.77l100,100L781.92-326.93l-74.23-55.77l-76.15,56.54L553.46-380H475.69q-27.38,53.23-79.38,86.62T280-260Zm0-60q57.54,0 99.65-34.77T434.62-440H572.31l57.62,39.85l78.15-57.15L776-405.38L850.62-480l-40-40h-376q-12.85-50.46-54.96-85.23T280-640q-66,0-113,47T120-480t47,113t113,47Z"/></svg>`;
const ICON_DOWNLOAD = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M466.54-345.85q-6.23-2.31-11.85-7.92L330.31-478.15q-8.92-8.92-8.81-20.88t8.81-21.27q9.31-9.31 21.38-9.62t21.38,9L450-444V-750q0-12.77 8.62-21.38T480-780t21.38,8.62T510-750v306l76.92-76.92q8.92-8.92 21.19-8.81t21.58,9.42q8.69,9.31 9,21.08t-9,21.08L505.31-353.77q-5.62,5.62-11.85,7.92T480-343.54t-13.46-2.31ZM252.31-180Q222-180 201-201t-21-51.31v-78.46q0-12.77 8.62-21.38T210-360.77t21.38,8.62T240-330.77v78.46q0,4.62 3.85,8.46t8.46,3.85H707.69q4.62,0 8.46-3.85t3.85-8.46v-78.46q0-12.77 8.62-21.38T750-360.77t21.38,8.62T780-330.77v78.46Q780-222 759-201t-51.31,21H252.31Z"/></svg>`;
const ICON_CHEVRON_DOWN = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-344L240-584l56-56 184 184 184-184 56 56-240 240Z"/></svg>`;
const ICON_UPLOAD = `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M440-320v-326L336-542l-56-58 200-200 200 200-56 58-104-104v326h-80ZM240-160q-33 0-56.5-23.5T160-240v-120h80v120h480v-120h80v120q0 33-23.5 56.5T720-160H240Z"/></svg>`;

export function isDesktopRuntime(winOverride) {
  const win = winOverride !== undefined ? winOverride : typeof window !== "undefined" ? window : null;
  if (!win) return false;
  if (win.__CSG_DESKTOP__ === true) return true;
  if (win.electronAPI) return true;
  if (win.electronUpdater && win.electronUpdater.__native === true) return true;
  if (win.__TAURI__ || win.csgNative) return true;
  const ua = win.navigator && typeof win.navigator.userAgent === "string" ? win.navigator.userAgent : "";
  return /\b(Electron|DarkmatterDesktop|CSGDesktop)\b/i.test(ua);
}

export function shouldAutoOpenOnboarding(winOverride) {
  const win = winOverride !== undefined ? winOverride : typeof window !== "undefined" ? window : null;
  if (win && win.location && typeof win.location.search === "string") {
    try {
      const params = new URLSearchParams(win.location.search);
      if (params.get("onboarding") === "1") return true;
    } catch {
      /* ignore malformed query string */
    }
  }
  const storage = getStorage();
  if (!storage || typeof storage.getItem !== "function") return false;
  if (storage.getItem(ONBOARDING_COMPLETED_KEY) === "1") return false;
  const saved = readJson(CSG_ONB_STORAGE_KEY, null);
  if (saved && saved.prefs && saved.prefs["agy.onboarding"] === "true") return false;
  return true;
}

export function parseSyncLinkInput(rawInput) {
  const raw = String(rawInput || "").trim();
  if (!raw) {
    return { ok: false, error: "Paste a Sync Chain code, darkmatter://sync URI, or Hub URL." };
  }
  if (/^(javascript|data|vbscript):/i.test(raw)) {
    return { ok: false, error: "That URL scheme is not allowed." };
  }
  if (/^darkmatter:\/\/sync\b/i.test(raw)) {
    try {
      const parsed = new URL(raw.replace(/^darkmatter:/i, "https:"));
      const code = parsed.searchParams.get("code") || parsed.searchParams.get("token") || "";
      const hub = parsed.searchParams.get("hub") || parsed.searchParams.get("url") || "";
      const chainId = parsed.searchParams.get("chain") || parsed.searchParams.get("chainId") || "";
      const name = parsed.searchParams.get("name") || "Linked Desktop Session";
      if (hub && !isSafeHttpUrl(hub)) {
        return { ok: false, error: "Sync URI contains an invalid Hub URL." };
      }
      if (!code && !hub) {
        return { ok: false, error: "Sync URI is missing a code or hub parameter." };
      }
      return {
        ok: true,
        token: code,
        session: {
          id: `sync-${Date.now()}`,
          kind: "darkmatter-daemon",
          name,
          hubUrl: hub,
          chainId: chainId || "paired-uri",
          hasPhrase: false,
          source: "onboarding",
          enrolled: true,
          zeroNag: true,
          linkedAt: new Date().toISOString()
        }
      };
    } catch {
      return { ok: false, error: "Could not parse darkmatter://sync URI." };
    }
  }
  if (/^[a-z]+:\/\//i.test(raw)) {
    if (!isSafeHttpUrl(raw)) {
      return { ok: false, error: "Hub URL must start with http:// or https://." };
    }
    try {
      const u = new URL(raw);
      const token = u.searchParams.get("token") || "";
      return {
        ok: true,
        token,
        session: {
          id: `hub-${u.host.replace(/[^a-zA-Z0-9.-]/g, "_")}`,
          kind: "darkmatter-hub",
          name: u.host,
          hubUrl: u.origin + u.pathname.replace(/\/+$/, ""),
          chainId: u.searchParams.get("chainId") || "",
          hasPhrase: false,
          source: "onboarding",
          enrolled: true,
          zeroNag: true,
          linkedAt: new Date().toISOString()
        }
      };
    } catch {
      return { ok: false, error: "Invalid Hub URL." };
    }
  }
  const words = raw.split(/\s+/).filter(Boolean);
  if (words.length >= 12 && words.every((w) => /^[a-z0-9-]+$/i.test(w))) {
    return {
      ok: true,
      token: words.join(" "),
      session: {
        id: `chain-${Date.now()}`,
        kind: "sync-chain",
        name: "Sync Chain Session",
        hubUrl: "",
        chainId: `words-${words.length}`,
        hasPhrase: true,
        source: "onboarding",
        enrolled: true,
        zeroNag: true,
        linkedAt: new Date().toISOString()
      }
    };
  }
  if (/^[A-Za-z0-9_.:-]{12,}$/.test(raw)) {
    return {
      ok: true,
      token: raw,
      session: {
        id: `token-${Date.now()}`,
        kind: "sync-token",
        name: "Linked Session",
        hubUrl: "",
        chainId: "direct-token",
        hasPhrase: false,
        source: "onboarding",
        enrolled: true,
        zeroNag: true,
        linkedAt: new Date().toISOString()
      }
    };
  }
  return { ok: false, error: "Enter a 25-word Sync Chain code, darkmatter://sync URI, or Hub URL." };
}

function resolveTheme(themeId) {
  const id = String(themeId || "").toLowerCase();
  const alias = id === "stock-dark" ? "default" : id === "stock-light" ? "light" : id;
  return ONBOARDING_THEMES.find((t) => t.id === alias) || ONBOARDING_THEMES[0];
}

function applyThemeLive(themeSpec) {
  if (typeof document === "undefined") return;
  const t = themeSpec || ONBOARDING_THEMES[0];
  const root = document.documentElement;
  if (root) {
    root.setAttribute("data-csg-theme", t.id);
    root.setAttribute("data-agy-theme", t.id);
    root.setAttribute("data-agy-wallpaper", t.wallpaper || "none");
    if (root.classList) {
      root.classList.toggle("dark", !t.light);
      root.classList.toggle("agy-theme-dark", !t.light);
      root.classList.toggle("agy-theme-light", Boolean(t.light));
    }
    if (root.style) {
      root.style.colorScheme = t.light ? "light" : "dark";
      if (typeof root.style.setProperty === "function") {
        root.style.setProperty("--background", t.bg);
        root.style.setProperty("--foreground", t.fg);
        root.style.setProperty("--card", t.card);
        root.style.setProperty("--border", t.border);
        root.style.setProperty("--primary", t.accent);
        root.style.setProperty("--accent", t.accent);
      }
    }
  }
  if (document.body) {
    document.body.setAttribute("data-agy-theme", t.id);
    document.body.setAttribute("data-csg-theme", t.id);
    if (document.body.classList) {
      document.body.classList.toggle("dark", !t.light);
    }
  }
}

function loadSavedProfile() {
  const raw = readJson(PROFILE_STORAGE_KEY, null);
  if (raw && typeof raw === "object") {
    const name = typeof raw.displayName === "string" && raw.displayName.trim()
      ? raw.displayName.trim()
      : DEFAULT_PROFILE.displayName;
    const avatar = isSafeAvatarUrl(raw.avatarDataUrl)
      ? raw.avatarDataUrl
      : isSafeAvatarUrl(raw.avatarUrl)
        ? raw.avatarUrl
        : DEFAULT_PROFILE.avatarDataUrl;
    return {
      displayName: name,
      avatarDataUrl: avatar,
      presetId: typeof raw.presetId === "string" ? raw.presetId : "custom",
      guest: Boolean(raw.guest)
    };
  }
  return { ...DEFAULT_PROFILE };
}

function saveProfile(profile) {
  const cleanName = String(profile.displayName || "").trim() || DEFAULT_PROFILE.displayName;
  const cleanAvatar = isSafeAvatarUrl(profile.avatarDataUrl)
    ? profile.avatarDataUrl
    : DEFAULT_PROFILE.avatarDataUrl;
  const payload = {
    displayName: cleanName,
    avatarDataUrl: cleanAvatar,
    avatarUrl: cleanAvatar,
    presetId: profile.presetId || "custom",
    guest: Boolean(profile.guest),
    updatedAt: new Date().toISOString()
  };
  writeJson(PROFILE_STORAGE_KEY, payload);
  dispatchAppEvent("csg:profile-identity-changed", {
    displayName: payload.displayName,
    avatarDataUrl: payload.avatarDataUrl,
    hasCustomAvatar: payload.presetId === "custom"
  });
  dispatchAppEvent("csg:profile-changed", payload);
  dispatchAppEvent("csg:profile-updated", payload);
  return payload;
}

function loadSavedThemeId() {
  const settings = readJson(SETTINGS_STORAGE_KEY, null);
  if (settings && typeof settings.theme === "string" && settings.theme) {
    return resolveTheme(settings.theme).id;
  }
  const legacy = readJson(CSG_ONB_STORAGE_KEY, null);
  if (legacy && typeof legacy.theme === "string" && legacy.theme) {
    return resolveTheme(legacy.theme).id;
  }
  return ONBOARDING_THEMES[0].id;
}

function saveThemeSettings(themeSpec) {
  const current = readJson(SETTINGS_STORAGE_KEY, {});
  const next = {
    ...(current && typeof current === "object" ? current : {}),
    theme: themeSpec.id,
    wallpaper: themeSpec.wallpaper,
    accent: themeSpec.accent,
    bg: themeSpec.bg,
    light: Boolean(themeSpec.light),
    glass: true
  };
  writeJson(SETTINGS_STORAGE_KEY, next);
  applyThemeLive(themeSpec);
  dispatchAppEvent("csg:theme-changed", { theme: themeSpec.id, preset: themeSpec });
  return next;
}

function loadFestiveEnabled(now = new Date()) {
  const raw = readJson(FESTIVE_STORAGE_KEY, null);
  if (raw && typeof raw === "object") {
    if (raw.userConfigured === true) {
      return raw.snow !== false || raw.frost !== false || raw.christmasHat !== false;
    }
    if (raw.snow === false && raw.frost === false && raw.christmasHat === false) {
      return false;
    }
  }
  return now.getMonth() === 11;
}

function saveFestiveEnabled(enabled) {
  const on = Boolean(enabled);
  const payload = { snow: on, frost: on, christmasHat: on, userConfigured: true };
  writeJson(FESTIVE_STORAGE_KEY, payload);
  if (typeof document !== "undefined" && document.documentElement) {
    document.documentElement.setAttribute("data-csg-festive", on ? "1" : "0");
  }
  dispatchAppEvent("csg:festive-changed", payload);
  return payload;
}

function stripSyncSecrets(raw) {
  if (!raw || typeof raw !== "object") return null;
  const { token, enrolledToken, secret, phrase, authToken, bearerToken, ...meta } = raw;
  void token;
  void enrolledToken;
  void secret;
  void phrase;
  void authToken;
  void bearerToken;
  return meta;
}

function saveEnrolledSyncToken(token) {
  const clean = typeof token === "string" ? token.trim() : "";
  if (!clean) return false;
  const storage = getStorage();
  if (!storage || typeof storage.setItem !== "function") return false;
  try {
    storage.setItem(SYNC_TOKEN_STORAGE_KEY, clean);
    return true;
  } catch {
    return false;
  }
}

function loadSyncSessions() {
  const raw = readJson(SYNC_SESSIONS_STORAGE_KEY, []);
  return Array.isArray(raw) ? raw.map(stripSyncSecrets).filter(Boolean) : [];
}

function saveSyncSession(session, enrolledToken) {
  const tokenToSave =
    (typeof enrolledToken === "string" && enrolledToken.trim()) ||
    (session && typeof session.enrolledToken === "string" && session.enrolledToken.trim()) ||
    (session && typeof session.token === "string" && session.token.trim()) ||
    "";
  if (tokenToSave) {
    saveEnrolledSyncToken(tokenToSave);
  }
  const cleanSession = stripSyncSecrets(session);
  const list = loadSyncSessions();
  const next = list.filter(
    (item) => item.id !== cleanSession.id && !(cleanSession.hubUrl && item.hubUrl === cleanSession.hubUrl)
  );
  next.unshift(cleanSession);
  writeJson(SYNC_SESSIONS_STORAGE_KEY, next);
  dispatchAppEvent("csg:sync-session-linked", {
    id: cleanSession.id,
    kind: cleanSession.kind,
    name: cleanSession.name,
    hubUrl: cleanSession.hubUrl,
    enrolled: true,
    zeroNag: true
  });
  dispatchAppEvent("csg:accounts-changed", {
    provider: "sync",
    action: "link",
    sessionId: cleanSession.id
  });
  return next;
}

function loadSavedApiKeys() {
  const raw = readJson(API_KEYS_STORAGE_KEY, {});
  return raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
}

function saveApiKeyRecord(provider, apiKey, baseUrl) {
  const existing = loadSavedApiKeys();
  const next = {
    ...existing,
    [provider]: {
      provider,
      apiKey,
      baseUrl: baseUrl || "",
      savedAt: new Date().toISOString()
    }
  };
  writeJson(API_KEYS_STORAGE_KEY, next);
  dispatchAppEvent("csg:apikeys-changed", { provider, saved: true });
  return next;
}

function loadSessionAccounts(bridge) {
  if (bridge && Array.isArray(bridge.accounts) && bridge.accounts.length > 0) {
    return bridge.accounts.map((a) => ({ ...a }));
  }
  if (typeof window !== "undefined") {
    if (window.csgAccountsApi && typeof window.csgAccountsApi.list === "function") {
      const live = window.csgAccountsApi.list();
      if (Array.isArray(live) && live.length > 0) {
        return live.map((a) => ({ ...a }));
      }
    }
    const ssr = window.__CSG_SSR_STATE__;
    if (ssr && ssr.authenticated === true && ssr.account && typeof ssr.account === "object") {
      const a = ssr.account;
      return [{
        id: a.id || "acct-session",
        displayName: a.displayName || a.display_name || a.name || "",
        email: a.email || "",
        planTier: a.planTier || a.plan_tier || a.plan || "",
        role: "primary",
        state: "active"
      }];
    }
  }
  return DEFAULT_ACCOUNTS.map((a) => ({ ...a }));
}

export function createElectronUpdaterBridge(bridge = {}) {
  if (typeof window !== "undefined" && window.electronUpdater) {
    return window.electronUpdater;
  }
  let state = { type: "idle", currentVersion: "", availableVersion: "" };
  const listeners = new Set();
  function emit(next) {
    state = next;
    for (const cb of listeners) cb(state);
  }
  const api = {
    channels: UPDATER_IPC_CHANNELS,
    onStateChanged(callback) {
      listeners.add(callback);
      return () => listeners.delete(callback);
    },
    async getState() {
      if (typeof bridge.getUpdaterState === "function") {
        const remote = await bridge.getUpdaterState();
        if (remote && typeof remote === "object") emit({ ...state, ...remote });
      }
      return state;
    },
    async checkForUpdates() {
      emit({ ...state, type: "checking" });
      if (typeof bridge.checkForUpdates === "function") {
        const remote = await bridge.checkForUpdates();
        if (remote && typeof remote === "object") emit({ ...state, ...remote });
      } else {
        emit({ ...state, type: "idle" });
      }
      return state;
    },
    async applyUpdate() {
      if (typeof bridge.applyUpdate === "function") {
        const remote = await bridge.applyUpdate();
        if (remote && typeof remote === "object") emit({ ...state, ...remote });
      }
      return state;
    },
    async quitAndInstall() {
      if (typeof bridge.quitAndInstall === "function") {
        await bridge.quitAndInstall();
      }
      return state;
    }
  };
  if (typeof window !== "undefined" && !window.electronUpdater) {
    window.electronUpdater = api;
  }
  return api;
}

function saveLegacyState(state) {
  const primary = state.accounts.find((a) => a.role === "primary") || state.accounts[0] || null;
  writeJson(CSG_ONB_STORAGE_KEY, {
    theme: state.theme,
    layout: state.layout,
    telemetryEnabled: false,
    marketingEmailsEnabled: false,
    holidayBannerDismissed: state.holidayBannerDismissed,
    bankedResetsRemaining: state.bankedResetsRemaining,
    primaryAccountId: primary ? primary.id : null,
    prefs: state.prefs
  });
}

function resizeImageFileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    if (!file) {
      reject(new Error("No file selected."));
      return;
    }
    const mime = String(file.type || "").toLowerCase();
    if (!/^image\/(png|jpeg|jpg|webp|gif)$/.test(mime)) {
      reject(new Error("Choose a PNG, JPEG, WebP, or GIF image."));
      return;
    }
    if (typeof file.size === "number" && file.size > MAX_UPLOAD_BYTES) {
      reject(new Error("Image must be 4 MiB or smaller."));
      return;
    }
    if (typeof FileReader === "undefined") {
      reject(new Error("File reading is unavailable in this browser."));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.onload = () => {
      const rawUrl = typeof reader.result === "string" ? reader.result : "";
      if (!SAFE_UPLOAD_DATA_URL_RE.test(rawUrl)) {
        reject(new Error("Unsupported image format."));
        return;
      }
      if (typeof document === "undefined" || typeof Image === "undefined") {
        resolve(rawUrl);
        return;
      }
      try {
        const img = new Image();
        img.onerror = () => resolve(rawUrl);
        img.onload = () => {
          try {
            const w = img.naturalWidth || img.width || AVATAR_MAX_DIM;
            const h = img.naturalHeight || img.height || AVATAR_MAX_DIM;
            const scale = Math.min(1, AVATAR_MAX_DIM / Math.max(w, h, 1));
            const canvas = document.createElement("canvas");
            canvas.width = Math.max(1, Math.round(w * scale));
            canvas.height = Math.max(1, Math.round(h * scale));
            const ctx = canvas.getContext && canvas.getContext("2d");
            if (!ctx) {
              resolve(rawUrl);
              return;
            }
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            const resized = canvas.toDataURL("image/png");
            resolve(SAFE_UPLOAD_DATA_URL_RE.test(resized) ? resized : rawUrl);
          } catch {
            resolve(rawUrl);
          }
        };
        img.src = rawUrl;
      } catch {
        resolve(rawUrl);
      }
    };
    reader.readAsDataURL(file);
  });
}

async function copyInstallCommand() {
  const nav =
    (typeof window !== "undefined" && window.navigator) ||
    (typeof navigator !== "undefined" ? navigator : null);
  if (nav && nav.clipboard && typeof nav.clipboard.writeText === "function") {
    try {
      await nav.clipboard.writeText(INSTALL_COMMAND);
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

function ensureOnboardingStylesheet() {
  if (typeof document === "undefined" || !document.head) return;
  if (document.getElementById("dm-onboarding-stylesheet")) return;
  const links = document.querySelectorAll ? document.querySelectorAll('link[rel="stylesheet"]') : [];
  for (const lnk of links) {
    const href = lnk.getAttribute ? String(lnk.getAttribute("href") || "") : "";
    if (href.includes("onboarding_append.css")) return;
  }
  const link = document.createElement("link");
  link.id = "dm-onboarding-stylesheet";
  link.rel = "stylesheet";
  link.href = "/ui/onboarding/onboarding_append.css";
  document.head.appendChild(link);
}

export function createOnboardingController(mountEl, bridge = {}) {
  ensureOnboardingStylesheet();
  const updater = createElectronUpdaterBridge(bridge);
  const legacySaved = readJson(CSG_ONB_STORAGE_KEY, null);
  const prefs = Object.create(null);
  for (const k of ONBOARDING_PREF_KEYS) prefs[k] = "false";
  prefs["agy.onboarding.lastLoginStrategy"] = "local";
  prefs["agy.onboarding.lastLoginUsername"] = "";
  prefs["agy.onboarding.lastWifProvider"] = "";
  if (legacySaved && legacySaved.prefs && typeof legacySaved.prefs === "object") {
    for (const k of ONBOARDING_PREF_KEYS) {
      if (typeof legacySaved.prefs[k] === "string") prefs[k] = legacySaved.prefs[k];
    }
  }

  const profile = loadSavedProfile();
  const initialTheme = resolveTheme(loadSavedThemeId());
  const festiveEnabled = loadFestiveEnabled();
  const accounts = loadSessionAccounts(bridge);
  const desktopRuntime =
    typeof bridge.isDesktop === "boolean" ? bridge.isDesktop : isDesktopRuntime();

  const initialSshPrefs = loadSshSyncPrefs();
  const initialSshTargets = [];
  if (initialSshPrefs.host) {
    initialSshTargets.push({
      id: initialSshPrefs.host,
      kind: "ssh",
      host: initialSshPrefs.host,
      user: initialSshPrefs.user || "",
      port: initialSshPrefs.port || "22",
      label: `SSH: ${initialSshPrefs.host}`,
      desc: "SSH Host"
    });
  }
  const initialKeychainAccounts = loadKeychainAccounts();

  const state = {
    open: true,
    desktopRuntime,
    profile,
    theme: initialTheme.id,
    festiveEnabled,
    layout: (legacySaved && legacySaved.layout) || "software-engineering",
    syncInput: "",
    syncError: "",
    qrScanHintOpen: false,
    linkedSessions: loadSyncSessions(),
    autoScanState: "idle",
    autoScanSummary: "",
    importedAccounts: initialKeychainAccounts,
    sshTargets: initialSshTargets,
    selectedSshTargetId: initialSshPrefs.selectedId || initialSshPrefs.host || "",
    sshMenuOpen: false,
    customSshOpen: false,
    customSshHost: initialSshPrefs.host || "",
    customSshUser: initialSshPrefs.user || "",
    customSshPort: initialSshPrefs.port || "22",
    sshPullBusy: false,
    sshPullNote: "",
    sshPullError: "",
    connectedProviders: Object.create(null),
    puterBusy: false,
    copiedDesktopId: "",
    apiKeyExpanded: false,
    apiKeyProvider: "gemini",
    apiKeyBaseUrl: "",
    apiKeyValue: "",
    apiKeyError: "",
    savedApiKeyProviders: Object.keys(loadSavedApiKeys()),
    statusKind: "",
    statusNote: "",
    telemetryEnabled: false,
    marketingEmailsEnabled: false,
    holidayBannerDismissed: Boolean(legacySaved && legacySaved.holidayBannerDismissed),
    bankedResetsRemaining:
      legacySaved && typeof legacySaved.bankedResetsRemaining === "number"
        ? legacySaved.bankedResetsRemaining
        : 1,
    accounts,
    prefs,
    updater,
    analyticsLog: []
  };

  function setStatus(kind, note) {
    state.statusKind = kind || "";
    state.statusNote = note || "";
  }

  function getSelectedSshTarget() {
    const list = Array.isArray(state.sshTargets) ? state.sshTargets : [];
    if (state.selectedSshTargetId === "__custom__" || state.customSshOpen) {
      const h = String(state.customSshHost || "").trim();
      return {
        id: "__custom__",
        kind: "custom",
        host: h,
        user: String(state.customSshUser || "").trim(),
        port: String(state.customSshPort || "22").trim(),
        label: h ? `SSH: ${h}` : "Custom SSH Host",
        desc: "Custom SSH Host"
      };
    }
    const found = list.find((t) => t && (t.id === state.selectedSshTargetId || t.host === state.selectedSshTargetId));
    return found || list[0] || null;
  }

  function runAutoScan(force = false) {
    if (!force && state.autoScanState !== "idle") return;
    state.autoScanState = "scanning";
    state.autoScanSummary = "Scanning connected local daemon and SSH hosts...";
    if (state.open) render();
    void autoScanAndImportAccounts({ disableFetch: Boolean(bridge.disableFetch) })
      .then((res) => {
        if (Array.isArray(res.targets) && res.targets.length > 0) {
          state.sshTargets = res.targets;
          if (!state.customSshOpen && !res.targets.some((t) => t.id === state.selectedSshTargetId)) {
            state.selectedSshTargetId = res.targets[0].id;
          }
        }
        state.importedAccounts = Array.isArray(res.accounts) ? res.accounts : loadKeychainAccounts();
        if (state.importedAccounts.length > 0) {
          const merged = mergeImportedAccounts(state.accounts, state.importedAccounts, "");
          state.accounts = merged.accounts;
        }
        state.autoScanState = "done";
        const targetLabel = state.sshTargets[0] ? formatTargetLabel(state.sshTargets[0]) : "local daemon";
        if (res.added > 0) {
          state.autoScanSummary = `Auto-imported ${res.added} account${res.added === 1 ? "" : "s"} from ${res.scannedSources[0] || targetLabel}.`;
        } else if (state.importedAccounts.length > 0) {
          state.autoScanSummary = `${state.importedAccounts.length} account${state.importedAccounts.length === 1 ? "" : "s"} ready in local keychain.`;
        } else if (state.sshTargets.length > 0) {
          state.autoScanSummary = `Scanned ${targetLabel}. Pick an SSH host below to pull accounts.`;
        } else {
          state.autoScanSummary = "No SSH hosts configured yet. Add a custom SSH host below to pull accounts.";
        }
        if (state.open) render();
      })
      .catch(() => {
        state.autoScanState = "done";
        state.autoScanSummary = "Pick an SSH host below to pull accounts into your local keychain.";
        if (state.open) render();
      });
  }

  function recordCommandUsage(commandName) {
    state.analyticsLog.push({ rpc: ANALYTICS_RPC_PATHS[0], command: commandName, count: 1 });
  }

  function recordCortexTrajectory(trajectoryId, steps, completed) {
    state.analyticsLog.push({ rpc: ANALYTICS_RPC_PATHS[1], trajectoryId, steps, completed });
  }

  function markComplete({ guest = false } = {}) {
    state.profile.guest = Boolean(guest);
    saveProfile(state.profile);
    const storage = getStorage();
    if (storage && typeof storage.setItem === "function") {
      storage.setItem(ONBOARDING_COMPLETED_KEY, "1");
    }
    state.prefs["agy.onboarding"] = "true";
    state.prefs["agy.onboarding.welcomeModalSeen"] = "true";
    state.prefs["jetski.onboarding"] = "true";
    saveLegacyState(state);
    recordCortexTrajectory("onboarding-flow", ONBOARDING_STEPS.length, true);
    if (typeof bridge.onOnboardingComplete === "function") {
      bridge.onOnboardingComplete({
        guest: state.profile.guest,
        profile: { ...state.profile },
        theme: state.theme
      });
    }
    dispatchAppEvent("csg:onboarding-completed", {
      guest: state.profile.guest,
      theme: state.theme,
      displayName: state.profile.displayName
    });
  }

  let prevFocusEl = null;

  function onOverlayKeyDown(ev) {
    if (!state.open) return;
    if (ev && (ev.key === "Escape" || ev.key === "Esc" || ev.code === "Escape")) {
      const topId = typeof window !== "undefined" && window.CSGOverlayCoordinator?.peek?.();
      if (topId && topId !== "onboarding") return;
      if (state.sshMenuOpen) {
        ev.preventDefault();
        ev.stopPropagation();
        if (typeof ev.stopImmediatePropagation === "function") ev.stopImmediatePropagation();
        state.sshMenuOpen = false;
        render();
        return;
      }
      if (mountEl && mountEl.classList && mountEl.classList.contains("dm-onb-overlay")) {
        ev.preventDefault();
        ev.stopPropagation();
        if (typeof ev.stopImmediatePropagation === "function") ev.stopImmediatePropagation();
        if (typeof bridge.onClose === "function") bridge.onClose({ dismissed: true });
        else closeSurface();
      }
      return;
    }
    if (ev && ev.key === "Tab" && mountEl && mountEl.classList && mountEl.classList.contains("dm-onb-overlay")) {
      const focusables = Array.from(
        mountEl.querySelectorAll('button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')
      ).filter((el) => el && !el.hidden && typeof el.getBoundingClientRect === "function" && el.getBoundingClientRect().width > 0);
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (ev.shiftKey) {
        if (document.activeElement === first || !mountEl.contains(document.activeElement)) {
          ev.preventDefault();
          last.focus();
        }
      } else if (document.activeElement === last || !mountEl.contains(document.activeElement)) {
        ev.preventDefault();
        first.focus();
      }
    }
  }

  function openSurface() {
    ensureOnboardingStylesheet();
    if ((!state.open || !prevFocusEl) && typeof document !== "undefined") {
      const cur = document.activeElement;
      if (cur && cur !== document.body && typeof cur.focus === "function" && (!mountEl || !mountEl.contains || !mountEl.contains(cur))) {
        prevFocusEl = cur;
      }
    }
    state.open = true;
    state.desktopRuntime =
      typeof bridge.isDesktop === "boolean" ? bridge.isDesktop : isDesktopRuntime();
    if (mountEl) {
      mountEl.hidden = false;
      if (mountEl.style) {
        const isOverlay = mountEl.classList && mountEl.classList.contains("dm-onb-overlay");
        mountEl.style.display = isOverlay ? "flex" : "block";
      }
    }
    if (typeof window !== "undefined") {
      try { window.CSGOverlayCoordinator?.push?.("onboarding", closeSurface); } catch (_) {}
      if (typeof window.addEventListener === "function") {
        window.removeEventListener("keydown", onOverlayKeyDown, true);
        window.addEventListener("keydown", onOverlayKeyDown, true);
      }
    }
    render();
    if (mountEl && mountEl.classList && mountEl.classList.contains("dm-onb-overlay")) {
      const firstFocusable = mountEl.querySelector('button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])');
      if (firstFocusable && typeof firstFocusable.focus === "function") {
        try { firstFocusable.focus({ preventScroll: true }); } catch (_) { firstFocusable.focus(); }
      }
    }
    runAutoScan(false);
  }

  function closeSurface() {
    state.open = false;
    if (typeof window !== "undefined") {
      try { window.CSGOverlayCoordinator?.release?.("onboarding"); } catch (_) {}
      if (typeof window.removeEventListener === "function") {
        window.removeEventListener("keydown", onOverlayKeyDown, true);
      }
    }
    if (mountEl) {
      const reduceMotion = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
      if (!reduceMotion && mountEl.classList?.contains("dm-onb-overlay") && !mountEl.hidden) {
        mountEl.classList.add("is-closing");
        window.setTimeout(() => {
          mountEl.classList.remove("is-closing");
          if (!state.open) {
            mountEl.hidden = true;
            if (mountEl.style) mountEl.style.display = "none";
          }
        }, 140);
      } else {
        mountEl.classList?.remove("is-closing");
        mountEl.hidden = true;
        if (mountEl.style) mountEl.style.display = "none";
      }
    }
    const target = prevFocusEl;
    prevFocusEl = null;
    if (target && target.isConnected && typeof target.focus === "function") {
      try { target.focus({ preventScroll: true }); } catch (_) { target.focus(); }
    }
  }

  function setPrimaryAccount(accountId) {
    for (const a of state.accounts) {
      a.role = a.id === accountId ? "primary" : "rotation";
    }
    if (typeof bridge.setPrimaryAccount === "function") {
      bridge.setPrimaryAccount(accountId);
    }
    saveLegacyState(state);
    render();
  }

  function claimBankedReset() {
    if (state.bankedResetsRemaining <= 0) return;
    state.bankedResetsRemaining -= 1;
    setStatus("success", "Reset applied.");
    saveLegacyState(state);
    render();
  }

  function updateGreetingLive() {
    if (!mountEl || typeof mountEl.querySelectorAll !== "function") return;
    const displayName = state.profile.displayName || DEFAULT_PROFILE.displayName;
    for (const el of mountEl.querySelectorAll("[data-testid='onboarding-greeting-name']")) {
      el.textContent = displayName;
    }
    for (const el of mountEl.querySelectorAll("[data-testid='onboarding-guest-label']")) {
      el.textContent = `${displayName} - Guest`;
    }
    for (const el of mountEl.querySelectorAll("[data-testid='onboarding-avatar-preview']")) {
      el.setAttribute("alt", `${displayName} avatar`);
    }
  }

  async function handlePuterSignIn() {
    if (state.puterBusy) return;
    state.puterBusy = true;
    setStatus("", "Opening Puter sign-in...");
    render();
    try {
      let provider =
        bridge.puterProvider ||
        (typeof window !== "undefined" && window.CSGPuterProvider ? window.CSGPuterProvider : null);
      if (!provider || typeof provider.signIn !== "function") {
        try {
          const mod = await import("../providers/puter_provider.js");
          provider = mod.default || mod;
        } catch {
          provider = null;
        }
      }
      if (!provider || typeof provider.signIn !== "function") {
        setStatus("error", "Puter provider is unavailable right now. Try another option or Guest mode.");
        return;
      }
      const res = await provider.signIn();
      if (res && res.ok && res.account) {
        state.connectedProviders.puter = res.account;
        setStatus("success", `Connected Puter as ${res.account.username || "Puter user"}.`);
        dispatchAppEvent("csg:accounts-changed", {
          provider: "puter",
          action: "signin",
          account: res.account
        });
      } else {
        const msg = res && res.error && res.error.message ? res.error.message : "Puter sign-in did not complete.";
        setStatus("error", msg);
      }
    } catch (err) {
      setStatus("error", err && err.message ? err.message : "Puter sign-in failed.");
    } finally {
      state.puterBusy = false;
      render();
    }
  }

  function renderProviderCard(p, index) {
    const locked = p.requiresDesktop && !state.desktopRuntime;
    const connected = Boolean(state.connectedProviders[p.id]);
    const isPuter = p.id === "puter";
    const badgeClass = isPuter
      ? "dm-pill dm-pill--accent"
      : connected
        ? "dm-pill dm-pill--success"
        : locked
          ? "dm-pill dm-pill--desktop"
          : "dm-pill";
    const badgeText = connected
      ? p.id === "puter" && state.connectedProviders.puter.username
        ? `Signed in: ${state.connectedProviders.puter.username}`
        : "Connected"
      : locked
        ? "Desktop app required"
        : p.requiresDesktop && state.desktopRuntime
          ? "Desktop ready"
          : p.badge;

    const btnLabel = isPuter && state.puterBusy
      ? "Signing in..."
      : connected
        ? "Connected"
        : p.actionLabel;

    const copied = state.copiedDesktopId === p.id;
    const footerHtml = locked
      ? `<button type="button" class="dm-btn dm-btn--primary dm-provider-card-dl" data-testid="onboarding-download-${escapeHtml(p.id)}" data-action="provider.download_desktop" data-val="${escapeHtml(p.id)}">${ICON_DOWNLOAD}<span>${copied ? "Install command copied" : "Download Darkmatter"}</span></button>
         <a class="dm-releases-link" href="${RELEASES_URL}" target="_blank" rel="noreferrer" data-testid="onboarding-releases-${escapeHtml(p.id)}">Open Releases</a>`
      : `<button type="button" class="dm-btn ${isPuter ? "dm-btn--primary" : ""} dm-provider-action-btn" data-testid="onboarding-provider-btn-${escapeHtml(p.id)}" data-action="provider.connect" data-val="${escapeHtml(p.id)}" ${isPuter && state.puterBusy ? "disabled" : ""}><span>${escapeHtml(btnLabel)}</span></button>`;

    return `
      <article class="dm-provider-card ${locked ? "dm-provider-card--dimmed" : ""}" data-testid="onboarding-provider-${escapeHtml(p.id)}" data-desktop-required="${p.requiresDesktop ? "true" : "false"}" data-desktop-locked="${locked ? "true" : "false"}">
        <div class="dm-provider-card-main">
          <div class="dm-provider-icon-well">${renderProviderIconSvg(p.iconKey, `${p.id}-${index}`)}</div>
          <div class="dm-provider-body">
            <div class="dm-provider-title-row">
              <span class="dm-provider-name">${escapeHtml(p.label)}</span>
              <span class="${badgeClass}" data-testid="onboarding-provider-badge-${escapeHtml(p.id)}">${escapeHtml(badgeText)}</span>
            </div>
            <p class="dm-provider-desc">${escapeHtml(p.subtitle)}</p>
          </div>
        </div>
        <div class="dm-provider-footer">${footerHtml}</div>
      </article>
    `;
  }

  function render() {
    if (!mountEl) return;
    const themeSpec = resolveTheme(state.theme);
    applyThemeLive(themeSpec);

    const browserProviders = ONBOARDING_PROVIDERS.filter((p) => !p.requiresDesktop);
    const desktopProviders = ONBOARDING_PROVIDERS.filter((p) => p.requiresDesktop);
    const displayName = state.profile.displayName || DEFAULT_PROFILE.displayName;
    const avatarSrc = isSafeAvatarUrl(state.profile.avatarDataUrl)
      ? state.profile.avatarDataUrl
      : DARCY_AVATAR_URL;
    const linkedCount = state.linkedSessions.length;
    const savedKeysCount = state.savedApiKeyProviders.length;
    const selectedSshTarget = getSelectedSshTarget();
    const selectedSshLabel = formatTargetLabel(selectedSshTarget);
    const sshTargets = Array.isArray(state.sshTargets) ? state.sshTargets : [];
    const importedAccounts = Array.isArray(state.importedAccounts) ? state.importedAccounts : [];
    const sshMenuItemsHtml = (sshTargets.length > 0
      ? sshTargets.map((t) => {
          const isActive = !state.customSshOpen && selectedSshTarget && selectedSshTarget.id === t.id;
          return `
        <button type="button" role="menuitem" class="dm-ssh-picker-item${isActive ? " is-active" : ""}" data-action="ssh.select_target" data-val="${escapeHtml(t.id)}">
          <span class="dm-ssh-picker-item-icon">${targetIconHtml(t)}</span>
          <span class="dm-ssh-picker-item-body">
            <span class="dm-ssh-picker-item-label">${escapeHtml(formatTargetLabel(t))}</span>
            <span class="dm-ssh-picker-item-desc">${escapeHtml(t.desc || "SSH Host")}</span>
          </span>
          <span class="dm-ssh-picker-item-check">${isActive ? SSH_PICKER_ICONS.check : ""}</span>
        </button>
      `;
        }).join("")
      : `<div class="dm-ssh-picker-empty" role="presentation" style="padding:8px 12px;font-size:12px;color:var(--muted-foreground);">No SSH hosts configured</div>`) + `
      <div class="dm-ssh-picker-sep" role="separator"></div>
      <button type="button" role="menuitem" class="dm-ssh-picker-item${state.customSshOpen ? " is-active" : ""}" data-action="ssh.select_target" data-val="__custom__">
        <span class="dm-ssh-picker-item-icon">${SSH_PICKER_ICONS.plus}</span>
        <span class="dm-ssh-picker-item-body">
          <span class="dm-ssh-picker-item-label">Custom SSH Host...</span>
          <span class="dm-ssh-picker-item-desc">Enter host, user, and port</span>
        </span>
        <span class="dm-ssh-picker-item-check">${state.customSshOpen ? SSH_PICKER_ICONS.check : ""}</span>
      </button>
    `;

    const isOverlayMode = Boolean(mountEl.classList && mountEl.classList.contains("dm-onb-overlay"));
    mountEl.className = isOverlayMode ? "dm-onb-root dm-onb-overlay" : "dm-onb-root";
    if (isOverlayMode) {
      if (typeof mountEl.setAttribute === "function") {
        mountEl.setAttribute("role", "dialog");
        mountEl.setAttribute("aria-modal", "true");
        mountEl.setAttribute("aria-label", "Welcome to Darkmatter");
      }
    } else if (typeof mountEl.removeAttribute === "function") {
      mountEl.removeAttribute("role");
      mountEl.removeAttribute("aria-modal");
      mountEl.removeAttribute("aria-label");
    }
    mountEl.innerHTML = `
      <div class="dm-onb-shell" data-testid="onboarding-brand-shell" data-theme="${escapeHtml(themeSpec.id)}" data-desktop-runtime="${state.desktopRuntime ? "true" : "false"}">
        <div class="dm-onb-backdrop" aria-hidden="true"></div>
        ${isOverlayMode ? `<button type="button" class="dm-onb-overlay-close" data-testid="onboarding-close-btn" data-action="onboarding.dismiss" aria-label="Close onboarding" title="Close"><svg width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z"/></svg></button>` : ""}
        <div class="dm-onb-container">

          <header class="dm-onb-hero">
            <div class="dm-onb-logo-frame" data-testid="onboarding-logo">
              <img src="${DARKMATTER_LOGO_URL}" alt="Darkmatter logo" class="dm-onb-logo" width="50" height="50" />
            </div>
            <span class="dm-onb-eyebrow">Local-first &middot; Zero telemetry</span>
            <h1 class="dm-onb-title">How do you want to use Darkmatter?</h1>
            <p class="dm-onb-subtitle" data-testid="onboarding-welcome-subtitle">
              Welcome, <strong data-testid="onboarding-greeting-name">${escapeHtml(displayName)}</strong>. Make it yours, link a running session, or pick a provider to jump straight in.
            </p>
          </header>

          ${state.statusNote ? `
            <div class="dm-onb-status" role="status" data-kind="${escapeHtml(state.statusKind)}" data-testid="onboarding-status-banner">
              <span>${escapeHtml(state.statusNote)}</span>
            </div>
          ` : ""}

          <section class="dm-onb-setup-grid" aria-label="Profile and appearance">
            <div class="dm-onb-card">
              <div>
                <h2 class="dm-onb-section-title">Your Name &amp; Avatar</h2>
                <p class="dm-onb-section-desc">Stored locally in your browser profile.</p>
              </div>
              <div class="dm-profile-row">
                <button type="button" class="dm-profile-avatar-btn" data-action="profile.trigger_upload" title="Upload custom avatar" aria-label="Upload custom avatar">
                  <img src="${escapeHtml(avatarSrc)}" alt="${escapeHtml(displayName)} avatar" class="dm-profile-avatar-img" data-testid="onboarding-avatar-preview" width="56" height="56" onerror="if(!this.dataset.fb){this.dataset.fb='1';this.src='/ui/accounts/avatar.png';}" />
                </button>
                <div class="dm-profile-fields">
                  <label class="dm-label" for="dm-onb-display-name">Display Name</label>
                  <input id="dm-onb-display-name" class="dm-input" type="text" maxlength="64" autocomplete="name" data-testid="onboarding-name-input" data-action="profile.name_input" value="${escapeHtml(displayName)}" placeholder="Darcy Reed" />
                </div>
              </div>
              <div class="dm-avatar-bar" role="group" aria-label="Preset avatars">
                ${ONBOARDING_PRESET_AVATARS.map((av) => `
                  <button type="button" class="dm-avatar-preset" data-testid="onboarding-avatar-preset-${escapeHtml(av.id)}" data-action="profile.select_avatar" data-val="${escapeHtml(av.id)}" aria-pressed="${state.profile.presetId === av.id ? "true" : "false"}" title="${escapeHtml(av.label)}">
                    <img src="${escapeHtml(av.url)}" alt="${escapeHtml(av.label)}" width="36" height="36" onerror="if(!this.dataset.fb){this.dataset.fb='1';this.src='/ui/accounts/avatar.png';}" />
                  </button>
                `).join("")}
                <button type="button" class="dm-avatar-upload-btn" data-testid="onboarding-avatar-upload-btn" data-action="profile.trigger_upload">${ICON_UPLOAD}<span>Upload</span></button>
                <input id="dm-onb-avatar-file" class="dm-hidden-file" type="file" accept="image/*" data-testid="onboarding-avatar-file" data-action="profile.avatar_file" />
              </div>
            </div>

            <div class="dm-onb-card" data-testid="onboarding-theme-picker">
              <div>
                <h2 class="dm-onb-section-title">Appearance</h2>
                <p class="dm-onb-section-desc">Live preview across Darkmatter.</p>
              </div>
              <div class="dm-theme-grid" role="group" aria-label="Theme presets">
                ${ONBOARDING_THEMES.map((t) => `
                  <button type="button" class="dm-theme-swatch" data-testid="onboarding-theme-${escapeHtml(t.id)}" data-action="theme.select" data-val="${escapeHtml(t.id)}" aria-pressed="${themeSpec.id === t.id ? "true" : "false"}">
                    <span class="dm-theme-chip" style="background:${escapeHtml(t.bg)};border-color:${escapeHtml(t.border)};" aria-hidden="true">
                      <span class="dm-theme-chip-dot" style="background:${escapeHtml(t.accent)};"></span>
                    </span>
                    <span>${escapeHtml(t.label)}</span>
                  </button>
                `).join("")}
              </div>
              <button type="button" class="dm-festive-toggle" data-testid="onboarding-festive-toggle" data-action="theme.toggle_festive" aria-pressed="${state.festiveEnabled ? "true" : "false"}">
                <span>Festive December snow &amp; frost</span>
                <span class="dm-pill ${state.festiveEnabled ? "dm-pill--accent" : ""}">${state.festiveEnabled ? "On" : "Off"}</span>
              </button>
            </div>
          </section>

          <section class="dm-onb-card dm-sync-card" data-testid="onboarding-sync-card" aria-label="Auto-scan, pull accounts from server, or link running session">
            <div class="dm-onb-card-head">
              <div>
                <h2 class="dm-onb-section-title">Sync Keychain &amp; Pull Accounts</h2>
                <p class="dm-onb-section-desc" data-testid="onboarding-autoscan-summary">${escapeHtml(state.autoScanSummary || "Auto-scans connected local daemon and SSH hosts, or pull accounts directly from a server.")}</p>
              </div>
              <span class="dm-pill dm-pill--neutral" data-testid="onboarding-keychain-count">${importedAccounts.length > 0 ? `${importedAccounts.length} in keychain` : (linkedCount > 0 ? `${linkedCount} linked` : "Keychain ready")}</span>
            </div>

            <div class="dm-ssh-pull-bar" data-testid="onboarding-ssh-pull-bar">
              <div class="dm-ssh-picker-wrap" data-onb-ssh-picker="1">
                <button type="button" class="dm-ssh-picker-btn" data-testid="onboarding-ssh-host-picker" data-action="ssh.toggle_menu" aria-haspopup="menu" aria-expanded="${state.sshMenuOpen ? "true" : "false"}" aria-label="Select SSH host: ${escapeHtml(selectedSshLabel)}">
                  ${targetIconHtml(selectedSshTarget)}
                  <span class="dm-ssh-picker-label">${escapeHtml(selectedSshLabel)}</span>
                  ${SSH_PICKER_ICONS.chevron}
                </button>
                ${state.sshMenuOpen ? `
                  <div class="dm-ssh-picker-menu" role="menu" data-testid="onboarding-ssh-host-menu">
                    ${sshMenuItemsHtml}
                  </div>
                ` : ""}
              </div>
              <button type="button" class="dm-btn dm-btn--primary dm-ssh-pull-btn" data-testid="onboarding-pull-from-server" data-action="ssh.pull" ${state.sshPullBusy ? "disabled" : ""}>
                ${SSH_PICKER_ICONS.pull}<span>${state.sshPullBusy ? "Pulling..." : "Pull from Server"}</span>
              </button>
            </div>

            ${state.customSshOpen ? `
              <div class="dm-ssh-custom-grid" data-testid="onboarding-custom-ssh-fields">
                <div class="dm-field">
                  <label class="dm-label" for="dm-onb-ssh-host">SSH Host</label>
                  <input id="dm-onb-ssh-host" type="text" class="dm-input" autocomplete="off" spellcheck="false" data-action="ssh.host_input" value="${escapeHtml(state.customSshHost)}" placeholder="host.example.com or ssh-alias" />
                </div>
                <div class="dm-field">
                  <label class="dm-label" for="dm-onb-ssh-user">SSH User</label>
                  <input id="dm-onb-ssh-user" type="text" class="dm-input" autocomplete="off" spellcheck="false" data-action="ssh.user_input" value="${escapeHtml(state.customSshUser)}" placeholder="username" />
                </div>
                <div class="dm-field">
                  <label class="dm-label" for="dm-onb-ssh-port">Port</label>
                  <input id="dm-onb-ssh-port" type="text" class="dm-input" autocomplete="off" spellcheck="false" data-action="ssh.port_input" value="${escapeHtml(state.customSshPort)}" placeholder="22" />
                </div>
              </div>
            ` : ""}

            ${state.sshPullError ? `<p class="dm-field-error" role="alert" data-testid="onboarding-ssh-error">${escapeHtml(state.sshPullError)}</p>` : ""}
            ${state.sshPullNote && !state.sshPullError ? `<p class="dm-ssh-pull-note" role="status" data-testid="onboarding-ssh-note">${escapeHtml(state.sshPullNote)}</p>` : ""}

            ${importedAccounts.length > 0 ? `
              <div class="dm-imported-accounts" data-testid="onboarding-imported-accounts" aria-label="Imported accounts preview">
                ${importedAccounts.slice(0, 5).map((acct) => `
                  <div class="dm-imported-acct-row">
                    <div class="dm-imported-acct-main">
                      <span class="dm-imported-acct-email">${escapeHtml(acct.email || acct.displayName || "Account")}</span>
                      <span class="dm-imported-acct-meta">${escapeHtml(acct.provider || "darkmatter")}${acct.plan ? ` &middot; ${escapeHtml(acct.plan)}` : ""}</span>
                    </div>
                    <span class="dm-pill dm-pill--neutral">${escapeHtml(acct.sourceHost || "local")}</span>
                  </div>
                `).join("")}
              </div>
            ` : ""}

            <div class="dm-sync-divider"></div>

            <div class="dm-sync-actions">
              <button type="button" class="dm-btn" data-testid="onboarding-scan-qr-btn" data-action="sync.scan_qr">
                ${ICON_QR_CAMERA}<span>Scan QR Code</span>
              </button>
              <div class="dm-sync-form">
                <input type="text" class="dm-input" autocomplete="off" spellcheck="false" data-testid="onboarding-sync-input" data-action="sync.input" value="${escapeHtml(state.syncInput)}" placeholder="25-word Sync Chain code, darkmatter://sync?..., or Hub URL" aria-label="Sync Chain code, URI, or Hub URL" />
                <button type="button" class="dm-btn" data-testid="onboarding-sync-connect" data-action="sync.connect">
                  ${ICON_LINK}<span>Connect Session</span>
                </button>
              </div>
            </div>
            ${state.syncError ? `<p class="dm-field-error" role="alert" data-testid="onboarding-sync-error">${escapeHtml(state.syncError)}</p>` : ""}
            ${state.qrScanHintOpen ? `<div class="dm-sync-hint" data-testid="onboarding-qr-hint">QR scanner triggered. Point your camera at the desktop Sync modal QR code, or paste the 25-word Sync Chain code above.</div>` : ""}
          </section>

          <section class="dm-onb-card" aria-label="Browser-ready providers">
            <div class="dm-onb-card-head">
              <div>
                <h2 class="dm-onb-section-title">Ready in Browser</h2>
                <p class="dm-onb-section-desc">Full brightness, zero install required. Start with Puter free in your browser.</p>
              </div>
              <span class="dm-pill dm-pill--accent">${browserProviders.length} web ready</span>
            </div>
            <div class="dm-provider-grid" data-testid="onboarding-browser-providers">
              ${browserProviders.map((p, idx) => renderProviderCard(p, idx)).join("")}
            </div>

            <div class="dm-subheading">
              <div>
                <h2 class="dm-onb-section-title">Desktop App Providers</h2>
                <p class="dm-onb-section-desc">${state.desktopRuntime ? "Desktop runtime detected. Local CLI and Firejail agents are unlocked." : "Install the Darkmatter desktop app to unlock local CLI and Firejail agents."}</p>
              </div>
              <span class="dm-pill ${state.desktopRuntime ? "dm-pill--success" : "dm-pill--desktop"}">${state.desktopRuntime ? "Unlocked" : "Desktop required"}</span>
            </div>
            <div class="dm-provider-grid" data-testid="onboarding-desktop-providers">
              ${desktopProviders.map((p, idx) => renderProviderCard(p, idx + browserProviders.length)).join("")}
            </div>
          </section>

          <section class="dm-onb-card" data-testid="onboarding-apikey-card" aria-label="Use an API key">
            <button type="button" class="dm-apikey-toggle" data-testid="onboarding-apikey-toggle" data-action="apikey.toggle" aria-expanded="${state.apiKeyExpanded ? "true" : "false"}">
              <span class="dm-apikey-toggle-left">
                <span class="dm-provider-icon-well">${ICON_KEY}</span>
                <span>
                  <span class="dm-provider-name" style="display:block;">Use an API Key</span>
                  <span class="dm-onb-section-desc" style="display:block;">Gemini, Anthropic, OpenAI, OpenRouter, or custom OpenAI-compatible URL.</span>
                </span>
              </span>
              <span style="display:flex;align-items:center;gap:8px;">
                ${savedKeysCount > 0 ? `<span class="dm-pill dm-pill--success" data-testid="onboarding-apikey-saved-pill">${savedKeysCount} saved</span>` : ""}
                ${ICON_CHEVRON_DOWN}
              </span>
            </button>
            ${state.apiKeyExpanded ? `
              <div class="dm-apikey-panel" data-testid="onboarding-apikey-panel">
                <div class="dm-field">
                  <label class="dm-label" for="dm-apikey-provider">Provider</label>
                  <select id="dm-apikey-provider" class="dm-select" data-testid="onboarding-apikey-provider" data-action="apikey.provider">
                    ${API_KEY_PROVIDERS.map((kp) => `<option value="${escapeHtml(kp.id)}" ${state.apiKeyProvider === kp.id ? "selected" : ""}>${escapeHtml(kp.label)}</option>`).join("")}
                  </select>
                </div>
                <div class="dm-field">
                  <label class="dm-label" for="dm-apikey-input">API Key</label>
                  <input id="dm-apikey-input" type="password" class="dm-input" autocomplete="off" spellcheck="false" data-testid="onboarding-apikey-input" data-action="apikey.input" value="${escapeHtml(state.apiKeyValue)}" placeholder="Paste your API key" />
                </div>
                ${state.apiKeyProvider === "custom" ? `
                  <div class="dm-field dm-field--full">
                    <label class="dm-label" for="dm-apikey-base-url">OpenAI-compatible Base URL</label>
                    <input id="dm-apikey-base-url" type="url" class="dm-input" autocomplete="off" spellcheck="false" data-testid="onboarding-apikey-baseurl" data-action="apikey.baseurl" value="${escapeHtml(state.apiKeyBaseUrl)}" placeholder="https://api.example.com/v1" />
                  </div>
                ` : ""}
                ${state.apiKeyError ? `<p class="dm-field-error dm-field--full" role="alert" data-testid="onboarding-apikey-error">${escapeHtml(state.apiKeyError)}</p>` : ""}
                <div class="dm-field dm-field--full">
                  <button type="button" class="dm-btn dm-btn--primary" data-testid="onboarding-apikey-save" data-action="apikey.save">Save Key &amp; Continue</button>
                </div>
              </div>
            ` : ""}
          </section>

          <footer class="dm-onb-footer">
            <div class="dm-guest-meta">
              <strong style="font-size:13px;" data-testid="onboarding-guest-label">${escapeHtml(displayName)} &middot; Guest</strong>
              <span class="dm-guest-caption">No account required. Change anything later in Settings.</span>
            </div>
            <div class="dm-footer-btns">
              <button type="button" class="dm-btn dm-btn--ghost" data-testid="onboarding-guest-continue" data-action="onboarding.guest">Continue as Guest</button>
              <button type="button" class="dm-btn dm-btn--primary" data-testid="onboarding-enter-btn" data-action="onboarding.enter">Enter Darkmatter</button>
            </div>
          </footer>

        </div>
      </div>
    `;
  }

  mountEl.addEventListener("input", (ev) => {
    const el = ev.target && ev.target.closest ? ev.target.closest("[data-action]") : null;
    if (!el) return;
    const act = el.getAttribute("data-action");
    if (act === "profile.name_input") {
      state.profile.displayName = el.value;
      saveProfile(state.profile);
      updateGreetingLive();
    } else if (act === "sync.input") {
      state.syncInput = el.value;
      state.syncError = "";
    } else if (act === "ssh.host_input") {
      state.customSshHost = el.value;
      state.sshPullError = "";
      saveSshSyncPrefs({ host: state.customSshHost });
    } else if (act === "ssh.user_input") {
      state.customSshUser = el.value;
      saveSshSyncPrefs({ user: state.customSshUser });
    } else if (act === "ssh.port_input") {
      state.customSshPort = el.value;
      saveSshSyncPrefs({ port: state.customSshPort });
    } else if (act === "apikey.input") {
      state.apiKeyValue = el.value;
      state.apiKeyError = "";
    } else if (act === "apikey.baseurl") {
      state.apiKeyBaseUrl = el.value;
      state.apiKeyError = "";
    }
  });

  mountEl.addEventListener("change", (ev) => {
    const el = ev.target && ev.target.closest ? ev.target.closest("[data-action]") : null;
    if (!el) return;
    const act = el.getAttribute("data-action");
    if (act === "apikey.provider") {
      state.apiKeyProvider = el.value;
      state.apiKeyError = "";
      render();
    } else if (act === "profile.avatar_file") {
      const file = el.files && el.files[0];
      if (!file) return;
      void resizeImageFileToDataUrl(file)
        .then((dataUrl) => {
          state.profile.avatarDataUrl = dataUrl;
          state.profile.presetId = "custom";
          saveProfile(state.profile);
          setStatus("success", "Avatar updated.");
          render();
        })
        .catch((err) => {
          setStatus("error", err && err.message ? err.message : "Could not load avatar image.");
          render();
        });
    }
  });

  mountEl.addEventListener("click", (ev) => {
    if (ev.target === mountEl && mountEl.classList && mountEl.classList.contains("dm-onb-overlay")) {
      if (typeof bridge.onClose === "function") bridge.onClose({ dismissed: true });
      else closeSurface();
      return;
    }
    const btn = ev.target && ev.target.closest ? ev.target.closest("[data-action]") : null;
    if (!btn) {
      if (state.sshMenuOpen && (!ev.target || !ev.target.closest || !ev.target.closest("[data-onb-ssh-picker]"))) {
        state.sshMenuOpen = false;
        render();
      }
      return;
    }
    const action = btn.getAttribute("data-action");
    const val = btn.getAttribute("data-val") || "";
    recordCommandUsage(action);

    switch (action) {
      case "ssh.toggle_menu": {
        state.sshMenuOpen = !state.sshMenuOpen;
        render();
        break;
      }
      case "ssh.select_target": {
        state.sshMenuOpen = false;
        state.sshPullError = "";
        if (val === "__custom__") {
          state.customSshOpen = true;
          state.selectedSshTargetId = "__custom__";
        } else {
          state.customSshOpen = false;
          state.selectedSshTargetId = val || "";
          const chosen = (state.sshTargets || []).find((t) => t && t.id === val);
          if (chosen && chosen.host) {
            state.customSshHost = chosen.host;
            saveSshSyncPrefs({ host: chosen.host, selectedId: chosen.id });
          }
        }
        render();
        break;
      }
      case "ssh.pull": {
        if (state.sshPullBusy) break;
        const target = getSelectedSshTarget();
        if (!target || (target.kind === "custom" && !String(target.host || "").trim())) {
          state.customSshOpen = true;
          state.sshPullError = "Enter an SSH host before pulling accounts.";
          render();
          break;
        }
        state.sshPullBusy = true;
        state.sshMenuOpen = false;
        state.sshPullError = "";
        state.sshPullNote = `Pulling accounts from ${formatTargetLabel(target)}...`;
        render();
        void pullAccountsFromTarget(target, {
          disableFetch: Boolean(bridge.disableFetch),
          user: state.customSshUser,
          port: state.customSshPort
        }).then((res) => {
          state.sshPullBusy = false;
          state.importedAccounts = Array.isArray(res.accounts) ? res.accounts : loadKeychainAccounts();
          if (state.importedAccounts.length > 0) {
            const merged = mergeImportedAccounts(state.accounts, state.importedAccounts, res.sourceLabel);
            state.accounts = merged.accounts;
          }
          state.sshPullNote = res.message;
          if (!res.ok && res.error) state.sshPullError = res.message;
          else state.sshPullError = "";
          render();
        });
        break;
      }
      case "profile.trigger_upload": {
        const fileInput = mountEl.querySelector ? mountEl.querySelector("[data-testid='onboarding-avatar-file']") : null;
        if (fileInput && typeof fileInput.click === "function") fileInput.click();
        break;
      }
      case "profile.select_avatar": {
        const preset = ONBOARDING_PRESET_AVATARS.find((a) => a.id === val);
        if (preset) {
          state.profile.avatarDataUrl = preset.url;
          state.profile.presetId = preset.id;
          saveProfile(state.profile);
          setStatus("success", `Avatar set to ${preset.label}.`);
          render();
        }
        break;
      }
      case "theme.select": {
        const spec = resolveTheme(val);
        state.theme = spec.id;
        saveThemeSettings(spec);
        saveLegacyState(state);
        render();
        break;
      }
      case "theme.toggle_festive": {
        state.festiveEnabled = !state.festiveEnabled;
        saveFestiveEnabled(state.festiveEnabled);
        render();
        break;
      }
      case "sync.scan_qr": {
        state.qrScanHintOpen = true;
        state.syncError = "";
        const openDetail = { mode: "scan", source: "onboarding", baseUrl: "" };
        if (typeof window !== "undefined" && typeof window.csgOpenQrSync === "function") {
          void Promise.resolve(window.csgOpenQrSync(null, openDetail)).catch(() => {});
        } else {
          void import("../dialogs/qr_sync_modal.js")
            .then((mod) => {
              if (mod && typeof mod.openQrSyncModal === "function") {
                return mod.openQrSyncModal(openDetail);
              }
            })
            .catch(() => {});
        }
        dispatchAppEvent("csg:open-qr-sync", openDetail);
        render();
        break;
      }
      case "sync.connect": {
        const parsed = parseSyncLinkInput(state.syncInput);
        if (!parsed.ok) {
          state.syncError = parsed.error;
          render();
          break;
        }
        state.linkedSessions = saveSyncSession(parsed.session, parsed.token);
        state.syncInput = "";
        state.syncError = "";
        setStatus("success", `Session linked: ${parsed.session.name}. Zero-nag access is saved.`);
        render();
        break;
      }
      case "provider.connect": {
        if (val === "puter") {
          void handlePuterSignIn();
          break;
        }
        const provider = ONBOARDING_PROVIDERS.find((p) => p.id === val);
        if (!provider) break;
        if (provider.requiresDesktop && !state.desktopRuntime) {
          setStatus("", `Download the Darkmatter desktop app to use ${provider.label}.`);
          render();
          break;
        }
        state.connectedProviders[provider.id] = { provider: provider.id, selectedAt: new Date().toISOString() };
        state.prefs["agy.onboarding.lastLoginStrategy"] = provider.id;
        saveLegacyState(state);
        setStatus("success", `${provider.label} selected. Continue whenever you are ready.`);
        dispatchAppEvent("csg:provider-selected", { provider: provider.id, desktop: state.desktopRuntime });
        render();
        break;
      }
      case "provider.download_desktop": {
        state.copiedDesktopId = val;
        void copyInstallCommand().then((copied) => {
          setStatus(
            "success",
            copied
              ? `Install command copied: ${INSTALL_COMMAND}`
              : `Run in terminal: ${INSTALL_COMMAND}`
          );
          render();
        });
        break;
      }
      case "apikey.toggle": {
        state.apiKeyExpanded = !state.apiKeyExpanded;
        state.apiKeyError = "";
        render();
        break;
      }
      case "apikey.save": {
        const key = String(state.apiKeyValue || "").trim();
        const baseUrl = String(state.apiKeyBaseUrl || "").trim();
        if (!key) {
          state.apiKeyError = "Paste an API key before saving.";
          render();
          break;
        }
        if (state.apiKeyProvider === "custom" && !isSafeHttpUrl(baseUrl)) {
          state.apiKeyError = "Enter a valid http:// or https:// base URL.";
          render();
          break;
        }
        const allKeys = saveApiKeyRecord(state.apiKeyProvider, key, baseUrl);
        state.savedApiKeyProviders = Object.keys(allKeys);
        state.apiKeyValue = "";
        state.apiKeyError = "";
        setStatus("success", `API key saved locally for ${state.apiKeyProvider}.`);
        markComplete({ guest: false });
        render();
        break;
      }
      case "onboarding.dismiss": {
        if (typeof bridge.onClose === "function") bridge.onClose({ dismissed: true });
        else closeSurface();
        break;
      }
      case "onboarding.guest": {
        markComplete({ guest: true });
        if (typeof bridge.onClose === "function") bridge.onClose({ guest: true });
        else if (mountEl.classList && mountEl.classList.contains("dm-onb-overlay")) closeSurface();
        else {
          setStatus("success", `Ready as ${state.profile.displayName || DEFAULT_PROFILE.displayName} - Guest.`);
          render();
        }
        break;
      }
      case "onboarding.enter": {
        markComplete({ guest: false });
        if (typeof bridge.onClose === "function") bridge.onClose({ guest: false });
        else if (mountEl.classList && mountEl.classList.contains("dm-onb-overlay")) closeSurface();
        else {
          setStatus("success", "Preferences saved. Welcome to Darkmatter.");
          render();
        }
        break;
      }
    }
  });

  render();
  runAutoScan(false);
  return {
    state,
    render,
    runAutoScan,
    openSurface,
    closeSurface,
    setPrimaryAccount,
    claimBankedReset,
    recordCommandUsage,
    recordCortexTrajectory,
    markComplete
  };
}

let _singletonCtrl = null;

export function initOnboardingSurface(options = {}) {
  if (typeof document === "undefined") return null;
  let mountEl = options.mountEl || document.getElementById("csg-onboarding-root");
  if (!mountEl) {
    mountEl = document.createElement("div");
    mountEl.id = "csg-onboarding-root";
    mountEl.className = "dm-onb-root dm-onb-overlay";
    mountEl.setAttribute("role", "dialog");
    mountEl.setAttribute("aria-modal", "true");
    mountEl.setAttribute("aria-label", "Darkmatter Onboarding");
    mountEl.hidden = true;
    if (mountEl.style) mountEl.style.display = "none";
    document.body.appendChild(mountEl);
  }
  const ctrl = createOnboardingController(mountEl, options.bridge || {});
  _singletonCtrl = ctrl;

  const autoOpen = options.forceOpen === true ? true : options.startHidden === true ? false : shouldAutoOpenOnboarding();
  if (autoOpen) {
    ctrl.openSurface();
  } else {
    ctrl.closeSurface();
  }

  if (typeof window !== "undefined") {
    window.csgOnboarding = ctrl;
  }
  return ctrl;
}

const CSGOnboardingApi = {
  open(options = {}) {
    if (!_singletonCtrl) {
      return initOnboardingSurface({ ...options, forceOpen: true });
    }
    _singletonCtrl.openSurface();
    return _singletonCtrl;
  },
  close() {
    if (_singletonCtrl) _singletonCtrl.closeSurface();
  },
  isOpen() {
    return Boolean(_singletonCtrl && _singletonCtrl.state && _singletonCtrl.state.open);
  },
  toggle(options = {}) {
    return this.isOpen() ? this.close() : this.open(options);
  },
  init: initOnboardingSurface,
  getController: () => _singletonCtrl,
  openIfNeeded(options = {}) {
    return shouldAutoOpenOnboarding() ? this.open(options) : null;
  },
  providers: ONBOARDING_PROVIDERS,
  themes: ONBOARDING_THEMES,
  presetAvatars: ONBOARDING_PRESET_AVATARS,
  capabilities: ONBOARDING_CAP_FLAGS,
  defaultProfile: DEFAULT_PROFILE,
  installCommand: INSTALL_COMMAND,
  releasesUrl: RELEASES_URL,
  isDesktopRuntime,
  shouldAutoOpenOnboarding,
  parseSyncLinkInput
};

if (typeof window !== "undefined") {
  window.CSGOnboarding = CSGOnboardingApi;
}

export default CSGOnboardingApi;
