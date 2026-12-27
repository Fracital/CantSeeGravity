/**
 * Data-driven 1:1 Antigravity Settings modal renderer.
 * Consumes SETTINGS_PANES, SETTINGS_SECTIONS, SETTINGS_ICONS from settings_data.js
 * and wires:
 *   - Theme control -> CSG_THEME_STOCK_DARK, CSG_THEME_STOCK_LIGHT,
 *                      CSG_THEME_DARCY_PINK, CSG_THEME_SNOW
 *   - Accounts control -> Primary IDE account + Rotation pool (csg_accounts.h)
 *   - Usage control -> View Usage surface matching @infra's csg_usage_ui.c
 */

import {
  CSG_DEFAULT_APPEARANCE,
  SETTINGS_EVENT_IDS,
  SETTINGS_ICONS,
  SETTINGS_PANES,
  SETTINGS_PROJECTS,
  SETTINGS_PROMPT_PRESETS,
  SETTINGS_PROMPT_SECTIONS_DEFAULT,
  SETTINGS_PROVIDERS_DEFAULT,
  SETTINGS_SECTIONS,
} from "./settings_data.js";
import {
  ACCENT_SWATCHES,
  BG_SWATCHES,
  RIBBON_SWATCHES,
  SETTINGS_WALLPAPERS,
  THEME_PRESETS,
  applySavedAppearanceFromStorage,
  applyThemeToDocument,
  resolvePreset,
  resolveThemeTokens,
} from "./theme_presets.js";

const BG_PREVIEW_STYLES = Object.freeze({
  none: "linear-gradient(135deg, rgba(128,128,140,0.14) 0%, rgba(128,128,140,0.05) 100%)",
  "custom-wallpaper": "radial-gradient(circle at 75% 28%, rgba(251,191,36,0.75), transparent 42%), linear-gradient(160deg, #1e1b4b 0%, #7c3aed 48%, #f472b6 100%)",
  "acid-squares": "repeating-conic-gradient(from 0deg, rgba(163,230,53,0.45) 0% 25%, rgba(6,182,212,0.28) 0% 50%) 0 0 / 12px 12px, radial-gradient(circle at 30% 35%, #84cc16, #052e16 80%)",
  "aero-shards": "linear-gradient(125deg, #0c192c 0%, #0284c7 35%, rgba(224,242,254,0.85) 50%, #0369a1 64%, #082f49 100%)",
  antigravity: "radial-gradient(circle at 50% 50%, transparent 22%, rgba(168,85,247,0.85) 34%, rgba(56,189,248,0.55) 44%, transparent 56%), radial-gradient(circle at 20% 25%, #fff 1px, transparent 2px), #09071a",
  aurora: "radial-gradient(ellipse at 25% 25%, rgba(52,211,153,0.82), transparent 60%), radial-gradient(ellipse at 75% 30%, rgba(139,92,246,0.78), transparent 58%), linear-gradient(180deg, #07131f 0%, #0b1026 100%)",
  balatro: "conic-gradient(from 40deg at 50% 50%, #dc2626, #2563eb, #f59e0b, #7c3aed, #dc2626)",
  ballpit: "radial-gradient(circle at 24% 40%, #fb7185 0%, #be123c 18%, transparent 22%), radial-gradient(circle at 56% 58%, #38bdf8 0%, #0284c7 18%, transparent 22%), radial-gradient(circle at 78% 34%, #fbbf24 0%, #d97706 16%, transparent 20%), #111322",
  beams: "repeating-linear-gradient(118deg, transparent 0 10px, rgba(192,132,252,0.5) 10px 13px, rgba(255,255,255,0.75) 13px 15px, transparent 15px 26px), linear-gradient(180deg, #090812, #1b1035)",
  "color-bends": "linear-gradient(115deg, #ec4899 0%, #8b5cf6 32%, #06b6d4 66%, #f59e0b 100%)",
  "crt-warp": "repeating-linear-gradient(0deg, rgba(0,0,0,0.35) 0 2px, transparent 2px 4px), radial-gradient(ellipse at 50% 50%, #22c55e 0%, #0f766e 48%, #042f2e 100%)",
  "dark-veil": "radial-gradient(ellipse at 65% 35%, rgba(139,92,246,0.58), transparent 62%), radial-gradient(ellipse at 30% 75%, rgba(59,130,246,0.38), transparent 58%), #07070c",
  dither: "radial-gradient(rgba(255,255,255,0.3) 1px, transparent 1px) 0 0 / 4px 4px, linear-gradient(135deg, #3b0764 0%, #a21caf 50%, #1d4ed8 100%)",
  "dot-field": "radial-gradient(rgba(196,181,253,0.72) 1.2px, transparent 1.5px) 0 0 / 7px 7px, radial-gradient(circle at 50% 50%, rgba(124,58,237,0.75), #090915 72%)",
  "dot-grid": "radial-gradient(rgba(56,189,248,0.75) 1.3px, transparent 1.6px) 0 0 / 8px 8px, linear-gradient(145deg, #0f172a, #1e1b4b)",
  "faulty-terminal": "repeating-linear-gradient(0deg, rgba(0,0,0,0.42) 0 2px, transparent 2px 4px), linear-gradient(90deg, #052e16 0%, #16a34a 22%, #052e16 40%, #22c55e 68%, #022c22 100%)",
  ferrofluid: "radial-gradient(circle at 35% 45%, #e2e8f0 0%, #475569 24%, #09090b 54%), radial-gradient(circle at 72% 60%, #94a3b8 0%, #18181b 38%, #030712 72%)",
  "floating-lines": "repeating-linear-gradient(164deg, transparent 0 5px, rgba(56,189,248,0.68) 5px 6.5px, transparent 6.5px 11px), linear-gradient(135deg, #061326, #1e1b4b)",
  "flux-lines": "repeating-radial-gradient(circle at 50% 50%, rgba(232,121,249,0.55) 0 1.5px, transparent 1.5px 6px), linear-gradient(135deg, #1e1b4b, #312e81)",
  galaxy: "radial-gradient(circle at 20% 30%, #fff 1px, transparent 2px), radial-gradient(circle at 74% 26%, #fde68a 1.2px, transparent 2.2px), radial-gradient(circle at 52% 68%, #7dd3fc 1px, transparent 2px), radial-gradient(ellipse at 55% 45%, rgba(124,58,237,0.62), #050510 74%)",
  "ghost-fibers": "repeating-linear-gradient(142deg, transparent 0 4px, rgba(165,243,252,0.42) 4px 5px, transparent 5px 10px), radial-gradient(ellipse at 40% 50%, #1e293b, #090b14)",
  "gradient-ascii": "repeating-linear-gradient(90deg, rgba(16,185,129,0.32) 0 4px, transparent 4px 7px), repeating-linear-gradient(0deg, rgba(6,182,212,0.28) 0 4px, transparent 4px 7px), linear-gradient(135deg, #042f2e, #0f172a)",
  "gradient-blinds": "repeating-linear-gradient(90deg, rgba(255,255,255,0.2) 0 6px, rgba(0,0,0,0.28) 6px 12px), radial-gradient(circle at 55% 40%, #f472b6, #312e81 75%)",
  "gradient-waves": "linear-gradient(170deg, #1e1b4b 0%, #9333ea 45%, #fb7185 78%, #fde68a 100%)",
  grainient: "radial-gradient(circle at 25% 30%, #fb923c, transparent 58%), radial-gradient(circle at 78% 70%, #6366f1, transparent 60%), linear-gradient(135deg, #3b0764, #1e1b4b)",
  "grid-distortion": "linear-gradient(rgba(168,85,247,0.42) 1px, transparent 1px) 0 0 / 11px 11px, linear-gradient(90deg, rgba(45,212,191,0.42) 1px, transparent 1px) 0 0 / 11px 11px, #0f1021",
  "grid-motion": "repeating-linear-gradient(135deg, rgba(99,102,241,0.32) 0 8px, rgba(15,23,42,0.85) 8px 16px), radial-gradient(circle at 60% 45%, #818cf8, #0f172a 65%)",
  "grid-scan": "linear-gradient(180deg, transparent 40%, rgba(34,211,238,0.85) 48%, transparent 56%), linear-gradient(rgba(34,211,238,0.35) 1px, transparent 1px) 0 0 / 10px 10px, linear-gradient(90deg, rgba(34,211,238,0.35) 1px, transparent 1px) 0 0 / 10px 10px, #06121e",
  hyperspeed: "conic-gradient(from 0deg at 50% 50%, #090616 0deg, #ec4899 18deg, #090616 36deg, #38bdf8 82deg, #090616 108deg, #f59e0b 195deg, #090616 225deg, #a855f7 305deg, #090616 360deg)",
  iridescence: "linear-gradient(125deg, #f9a8d4 0%, #c4b5fd 28%, #93c5fd 54%, #6ee7b7 78%, #fde68a 100%)",
  "letter-glitch": "repeating-linear-gradient(90deg, rgba(34,197,94,0.45) 0 3px, rgba(6,182,212,0.3) 3px 6px, rgba(236,72,153,0.28) 6px 9px, transparent 9px 14px), #0a0c10",
  lightfall: "repeating-linear-gradient(90deg, transparent 0 8px, rgba(147,197,253,0.65) 8px 10px, transparent 10px 18px), linear-gradient(180deg, #1e1b4b, #020617)",
  lightning: "linear-gradient(128deg, #090b1a 38%, #38bdf8 48%, #ffffff 50%, #818cf8 53%, #090b1a 64%)",
  "light-pillar": "linear-gradient(90deg, #090714 18%, rgba(168,85,247,0.75) 42%, #fef08a 50%, rgba(168,85,247,0.75) 58%, #090714 82%)",
  "light-rays": "conic-gradient(from 140deg at 50% -10%, transparent 0deg, rgba(253,224,71,0.62) 22deg, transparent 40deg, rgba(255,255,255,0.5) 62deg, transparent 84deg), #111827",
  "light-tunnel": "repeating-radial-gradient(circle at 50% 50%, #38bdf8 0 2px, #312e81 2px 6px, #090718 6px 10px)",
  "line-waves": "repeating-linear-gradient(172deg, transparent 0 3px, rgba(196,181,253,0.55) 3px 4px, transparent 4px 8px), radial-gradient(ellipse at 50% 50%, rgba(168,85,247,0.45), #0c0a1a 75%)",
  "liquid-chrome": "linear-gradient(135deg, #111827 0%, #e5e7eb 28%, #374151 50%, #f9fafb 72%, #0f172a 100%)",
  "liquid-ether": "radial-gradient(circle at 30% 40%, #2dd4bf, transparent 55%), radial-gradient(circle at 72% 60%, #8b5cf6, transparent 58%), #0a1026",
  "magic-rings": "repeating-radial-gradient(circle at 50% 50%, transparent 0 4px, rgba(192,132,252,0.78) 4px 5.5px, transparent 5.5px 10px), #0d071c",
  "magnet-lines": "repeating-linear-gradient(45deg, rgba(96,165,250,0.55) 0 2px, transparent 2px 9px), radial-gradient(circle at 68% 45%, rgba(168,85,247,0.5), #0f172a 70%)",
  "micro-slats": "repeating-linear-gradient(0deg, rgba(255,255,255,0.22) 0 1px, transparent 1px 3px), linear-gradient(135deg, #0f172a 0%, #6366f1 50%, #0f172a 100%)",
  "molten-metal": "radial-gradient(circle at 35% 50%, #fde047 0%, #f97316 32%, #991b1b 65%, #1c0a0a 100%)",
  orb: "radial-gradient(circle at 50% 50%, #090714 26%, #c084fc 38%, #f472b6 48%, #38bdf8 56%, #090714 70%)",
  particles: "radial-gradient(circle at 22% 35%, #fde68a 1.5px, transparent 2.5px), radial-gradient(circle at 48% 62%, #93c5fd 1.8px, transparent 3px), radial-gradient(circle at 76% 32%, #f9a8d4 1.6px, transparent 2.8px), radial-gradient(circle at 64% 72%, #fff 1.2px, transparent 2px), #0b1020",
  "pattern-waves": "radial-gradient(rgba(255,255,255,0.28) 1px, transparent 1px) 0 0 / 5px 5px, linear-gradient(145deg, #312e81 0%, #9333ea 55%, #1e293b 100%)",
  "pixel-blast": "repeating-conic-gradient(rgba(244,114,182,0.35) 0% 25%, rgba(56,189,248,0.28) 0% 50%) 0 0 / 8px 8px, radial-gradient(circle at 50% 50%, #f59e0b, #1e1b4b 78%)",
  "pixel-snow": "radial-gradient(#ffffff 1.2px, transparent 1.5px) 0 0 / 12px 12px, radial-gradient(#bfdbfe 1px, transparent 1.3px) 6px 6px / 12px 12px, linear-gradient(180deg, #0f172a, #1e3a5f)",
  plasma: "radial-gradient(ellipse at 30% 35%, #ec4899, transparent 55%), radial-gradient(ellipse at 70% 65%, #f59e0b, transparent 55%), #2e1065",
  "plasma-wave": "linear-gradient(135deg, #090718 0%, #06b6d4 35%, #ec4899 65%, #090718 100%)",
  prism: "linear-gradient(120deg, #090910 26%, #ef4444 40%, #eab308 48%, #22c55e 54%, #3b82f6 60%, #a855f7 68%, #090910 82%)",
  "prismatic-burst": "conic-gradient(from 20deg at 35% 50%, #f43f5e, #f59e0b, #10b981, #3b82f6, #8b5cf6, #f43f5e)",
  radar: "conic-gradient(from 220deg at 50% 50%, rgba(34,197,94,0.82) 0deg, transparent 70deg), repeating-radial-gradient(circle at 50% 50%, transparent 0 5px, rgba(34,197,94,0.4) 5px 6px, transparent 6px 11px), #041c0d",
  "ripple-grid": "radial-gradient(circle at 50% 50%, rgba(56,189,248,0.6) 0 18%, transparent 24%, rgba(129,140,248,0.45) 36%, transparent 48%), linear-gradient(rgba(148,163,184,0.22) 1px, transparent 1px) 0 0 / 9px 9px, linear-gradient(90deg, rgba(148,163,184,0.22) 1px, transparent 1px) 0 0 / 9px 9px, #0b1120",
  scanner: "linear-gradient(180deg, transparent 42%, rgba(244,63,94,0.88) 49%, rgba(56,189,248,0.85) 53%, transparent 60%), repeating-linear-gradient(0deg, rgba(255,255,255,0.08) 0 1px, transparent 1px 3px), #0a0a12",
  "shape-grid": "repeating-linear-gradient(90deg, rgba(129,140,248,0.26) 0 1px, transparent 1px 12px), repeating-linear-gradient(0deg, rgba(129,140,248,0.26) 0 1px, transparent 1px 12px), radial-gradient(circle at 55% 45%, rgba(232,121,249,0.55), #111322 65%)",
  "shape-waves": "linear-gradient(140deg, #1e1b4b 0%, #6366f1 38%, #2dd4bf 72%, #0f172a 100%)",
  "side-rays": "conic-gradient(from 55deg at 0% 50%, transparent 0deg, rgba(56,189,248,0.65) 18deg, transparent 36deg, rgba(167,139,250,0.55) 56deg, transparent 78deg), #0c1222",
  silk: "linear-gradient(130deg, #1f1028 0%, #7e22ce 34%, #f472b6 54%, #4c1d95 76%, #130b1c 100%)",
  "sliced-waves": "repeating-linear-gradient(90deg, transparent 0 4px, rgba(56,189,248,0.55) 4px 7px, rgba(168,85,247,0.45) 7px 10px, transparent 10px 14px), #090b1a",
  "soft-aurora": "radial-gradient(ellipse at 30% 35%, rgba(167,243,208,0.72), transparent 60%), radial-gradient(ellipse at 72% 60%, rgba(196,181,253,0.72), transparent 60%), #171a2b",
  threads: "radial-gradient(circle at 22% 28%, rgba(244,245,246,0.55) 0 1px, transparent 2px), radial-gradient(circle at 78% 72%, rgba(244,245,246,0.45) 0 1px, transparent 2px), repeating-linear-gradient(155deg, transparent 0 5px, rgba(244,245,246,0.52) 5px 6px, rgba(212,212,216,0.28) 6px 7.5px, transparent 7.5px 12px), #08080a",
  "tmobile-velvet": "radial-gradient(ellipse 90% 90% at 96% 6%, rgba(56,0,34,0.55) 0%, rgba(16,0,12,0.5) 42%, transparent 66%), radial-gradient(circle 120% at 95% 6%, transparent 54%, #000 59%, #4c0029 64%, #76003c 66%, #2b0018 69%, #000 74%, #3d0021 77%, #5c0030 79%, #05000a 84%), #05000a",
  topography: "repeating-radial-gradient(ellipse at 45% 55%, transparent 0 4px, rgba(52,211,153,0.55) 4px 5px, transparent 5px 10px), #071714",
  waves: "repeating-linear-gradient(168deg, rgba(59,130,246,0.42) 0 4px, rgba(30,58,138,0.55) 4px 9px), linear-gradient(180deg, #0b1120, #1d4ed8)",
  "web-threads": "radial-gradient(circle at 30% 40%, rgba(255,255,255,0.78) 0 2px, transparent 10px), radial-gradient(circle at 72% 55%, rgba(192,132,252,0.85) 0 2px, transparent 12px), repeating-linear-gradient(32deg, transparent 0 7px, rgba(167,139,250,0.4) 7px 8px, transparent 8px 15px), #0c081c",
});

function getBgPreviewStyle(opt, customUrl) {
  if (opt.id === "custom-wallpaper" && customUrl && !/\.(mp4|webm|ogg|mov)(\?|$)/i.test(customUrl)) {
    return `url("${String(customUrl).replace(/"/g, '\\"')}") center / cover no-repeat`;
  }
  return BG_PREVIEW_STYLES[opt.id] || "linear-gradient(135deg, #1e1b4b 0%, #6d28d9 52%, #0ea5e9 100%)";
}

function normalizeHexInput(val) {
  const raw = String(val || "").trim().replace(/^#/, "");
  if (/^[0-9a-f]{6}$/i.test(raw)) return `#${raw.toLowerCase()}`;
  if (/^[0-9a-f]{3}$/i.test(raw)) {
    return `#${raw.split("").map((c) => c + c).join("").toLowerCase()}`;
  }
  return null;
}

if (typeof window !== "undefined" && typeof document !== "undefined") {
  try {
    applySavedAppearanceFromStorage();
  } catch {}
}

function escHtml(v) {
  return String(v == null ? "" : v)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function svgIcon(name, size = 16, cls = "shrink-0") {
  const path = SETTINGS_ICONS[name] || SETTINGS_ICONS.general;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="${cls}">${path}</svg>`;
}

function quotaColor(pct) {
  if (pct >= 50) return "#7aae66";
  if (pct >= 15) return "#f3c949";
  return "#de5555";
}

function defaultUsageData() {
  const ssr = typeof window !== "undefined" ? window.__CSG_SSR_STATE__ : null;
  const acct = (ssr && ssr.authenticated === true && ssr.account && typeof ssr.account === "object")
    ? ssr.account
    : null;
  const planTier = acct ? String(acct.planTier || acct.plan_tier || acct.plan || "Free") : "Free";
  return {
    primary: {
      id: acct && acct.id ? String(acct.id) : "",
      email: acct && acct.email ? String(acct.email) : "",
      displayName: acct ? String(acct.displayName || acct.display_name || acct.name || "") : "",
      planTier,
      state: acct ? "active" : "signed_out",
      flexCredits: 0,
      models: [
        { modelId: "gemini-neon", displayName: "Gemini Models - Weekly Limit Remaining", tier: planTier, remainingPct: 100.0, resetIn: "23h 34m", bankedReset: false, isNew: true },
        { modelId: "gemini-5h", displayName: "Gemini Models - Five Hour Limit Remaining", tier: planTier, remainingPct: 100.0, resetIn: "2h 48m", bankedReset: true, isNew: false },
        { modelId: "claude-gpt-wk", displayName: "Claude and GPT models - Weekly Limit Remaining", tier: "Partner", remainingPct: 100.0, resetIn: "3d 4h", bankedReset: false, isNew: false },
        { modelId: "claude-gpt-5h", displayName: "Claude and GPT models - Five Hour Limit Remaining", tier: "Partner", remainingPct: 100.0, resetIn: "Ready", bankedReset: false, isNew: false },
      ],
    },
    rotationPool: {
      total: 0,
      active: 0,
      accounts: [],
    },
  };
}

const SETTINGS_STORAGE_KEY = "csg.settings.state.v1";
const FESTIVE_STORAGE_KEY = "agy.festive.v1";
const IDENTITY_STORAGE_KEY = "agy.identity.v1";
const FALLBACK_AVATAR_URL = "";
const VALID_AVATAR_DATA_URL_RE = /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/i;
const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
const MAX_GIF_BYTES = Math.floor(1.5 * 1024 * 1024);

function loadFestivePrefs() {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      const raw = JSON.parse(window.localStorage.getItem(FESTIVE_STORAGE_KEY) || "null");
      if (raw && typeof raw === "object") {
        return {
          snow: raw.snow !== false,
          frost: raw.frost !== false,
          christmasHat: raw.christmasHat !== false,
        };
      }
    }
  } catch {}
  return { snow: true, frost: true, christmasHat: true };
}

function loadIdentityPrefs() {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      const raw = JSON.parse(window.localStorage.getItem(IDENTITY_STORAGE_KEY) || "null");
      if (raw && typeof raw === "object") {
        const avatar = typeof raw.avatarDataUrl === "string" && VALID_AVATAR_DATA_URL_RE.test(raw.avatarDataUrl)
          ? raw.avatarDataUrl
          : FALLBACK_AVATAR_URL;
        return {
          displayName: typeof raw.displayName === "string" ? raw.displayName : "",
          planBadge: typeof raw.planBadge === "string" ? raw.planBadge : "",
          maskNativeIdentity: raw.maskNativeIdentity !== false,
          avatarDataUrl: avatar,
          hasCustomAvatar: Boolean(raw.hasCustomAvatar && avatar !== FALLBACK_AVATAR_URL),
        };
      }
    }
  } catch {}
  return {
    displayName: "",
    planBadge: "",
    maskNativeIdentity: true,
    avatarDataUrl: FALLBACK_AVATAR_URL,
    hasCustomAvatar: false,
  };
}

function loadPersistedSettings() {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    }
  } catch {}
  return {};
}

function normalizeQueueBehavior(val) {
  const s = String(val || "").trim().toLowerCase();
  return s === "send immediately" || s === "send_immediately" || s === "immediate"
    ? "send_immediately"
    : "queue";
}

function queueBehaviorToLabel(val) {
  return normalizeQueueBehavior(val) === "send_immediately" ? "Send Immediately" : "Queue";
}

function savePersistedSettings(state) {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      const {
        usage,
        open,
        searchQuery,
        shortcutQuery,
        themeFilter,
        bgSearchQuery,
        promptsLoaded,
        promptsLoading,
        promptsSaving,
        promptsSections,
        promptsCustomOverride,
        promptsAppend,
        promptsPerProviderOverrides,
        promptsEffectivePreview,
        providersLoaded,
        providersLoading,
        providersList,
        providerDraftKeys,
        providerTestStatus,
        providerSavingSlug,
        ...persist
      } = state;
      persist.queuedMessageBehavior = normalizeQueueBehavior(
        state.queuedMessages || state.queuedMessageBehavior
      );
      window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(persist));
    }
  } catch {}
}

function showSettingsToast(msg, type = "info") {
  try {
    if (typeof window !== "undefined" && typeof window.csgToast === "function") {
      window.csgToast(String(msg || ""), { type });
    }
  } catch {}
}

function formatCharTokenCount(text) {
  const s = String(text || "");
  const chars = s.length;
  const estTokens = Math.ceil(chars / 4);
  return `${chars} chars / ~${estTokens} tok`;
}

export function mountSettingsModal(rootEl, opts = {}) {
  if (!rootEl) return null;

  const saved = opts.disablePersist ? {} : loadPersistedSettings();
  const savedFestive = opts.disablePersist ? { snow: true, frost: true, christmasHat: true } : loadFestivePrefs();
  const savedIdentity = opts.disablePersist ? { displayName: "", planBadge: "", maskNativeIdentity: true, avatarDataUrl: FALLBACK_AVATAR_URL, hasCustomAvatar: false } : loadIdentityPrefs();
  const scrollByTab = new Map();
  let lastFocusedBeforeOpen = null;
  const initialTheme = saved.theme || opts.theme || CSG_DEFAULT_APPEARANCE.theme;
  const initialQueuedBehavior = normalizeQueueBehavior(
    saved.queuedMessageBehavior || saved.queuedMessages || "queue"
  );

  const state = {
    open: opts.open !== false,
    activeTab: opts.activeTab || opts.tab || opts.pane || saved.activeTab || "general",
    searchQuery: "",
    shortcutQuery: "",
    interfaceLayout: saved.interfaceLayout || "software_engineering",
    queuedMessages: queueBehaviorToLabel(initialQueuedBehavior),
    queuedMessageBehavior: initialQueuedBehavior,
    sendKey: saved.sendKey || "Enter",
    conversationSteps: saved.conversationSteps || "Default",
    language: saved.language || "System default",
    theme: saved.theme || opts.theme || CSG_DEFAULT_APPEARANCE.theme,
    wallpaper: opts.wallpaper || saved.wallpaper || CSG_DEFAULT_APPEARANCE.wallpaper,
    ribbon: opts.ribbon || saved.ribbon || CSG_DEFAULT_APPEARANCE.ribbon,
    pointer: opts.pointer || saved.pointer || CSG_DEFAULT_APPEARANCE.pointer,
    glass: opts.glass !== undefined ? opts.glass : (saved.glass !== undefined ? saved.glass : CSG_DEFAULT_APPEARANCE.glass),
    showBrowserTabBar: saved.showBrowserTabBar !== undefined ? Boolean(saved.showBrowserTabBar) : true,
    browserTabs: opts.browserTabs || saved.browserTabs || CSG_DEFAULT_APPEARANCE.browserTabs,
    sidebarVisible: saved.sidebarVisible !== undefined ? Boolean(saved.sidebarVisible) : true,
    sidebarPosition: opts.sidebar || saved.sidebarPosition || CSG_DEFAULT_APPEARANCE.sidebar,
    themeFilter: "all",
    bgSearchQuery: "",
    bgCustomUrl: saved.bgCustomUrl || "",
    accentOverride: saved.accentOverride || "",
    bgOverride: saved.bgOverride || "",
    ribbonOverride: saved.ribbonOverride || "",
    moveActiveSessionFirstOnType: saved.moveActiveSessionFirstOnType !== undefined
      ? Boolean(saved.moveActiveSessionFirstOnType)
      : (typeof window !== "undefined" && window.localStorage && window.localStorage.getItem("csg.tabstrip.moveActiveFirstOnType") === "1"),
    contrast: saved.contrast || "Default",
    font: saved.font || "Google Sans",
    fontSize: saved.fontSize || "14px",
    seasonalHatToggle: Boolean(saved.seasonalHatToggle),
    snowOverChatbar: initialTheme === "christmas" || initialTheme === "darcy-pink" || initialTheme === "pink" || initialTheme === "snow",
    festiveSnow: savedFestive.snow,
    festiveFrost: savedFestive.frost,
    festiveChristmasHat: savedFestive.christmasHat,
    identityDisplayName: savedIdentity.displayName,
    identityPlanBadge: savedIdentity.planBadge,
    identityMaskNative: savedIdentity.maskNativeIdentity,
    identityAvatarUrl: savedIdentity.avatarDataUrl,
    identityHasCustomAvatar: savedIdentity.hasCustomAvatar,
    darkPreset: saved.darkPreset || "Default Dark",
    colorBg: saved.colorBg || CSG_DEFAULT_APPEARANCE.bg,
    colorFg: saved.colorFg || CSG_DEFAULT_APPEARANCE.fg,
    colorAccent: saved.colorAccent || CSG_DEFAULT_APPEARANCE.accent,
    microphone: saved.microphone || "System default",
    notifEnable: saved.notifEnable !== undefined ? saved.notifEnable : true,
    notifSound: Boolean(saved.notifSound),
    notifVolume: saved.notifVolume !== undefined ? saved.notifVolume : 100,
    orchestratorModel: saved.orchestratorModel || "Gemini Neon Medium",
    executorModel: saved.executorModel || "Gemini Helium Medium",
    creditOverages: saved.creditOverages !== undefined ? saved.creditOverages : true,
    permPreset: saved.permPreset || "Turbo",
    browserJsPolicy: saved.browserJsPolicy || "Always Proceed",
    browserIntegrated: saved.browserIntegrated !== undefined ? saved.browserIntegrated : true,
    browserStreamMode: saved.browserStreamMode || "SSH Stream (devbox)",
    lowIdleMemoryMode: saved.lowIdleMemoryMode !== undefined ? saved.lowIdleMemoryMode : true,
    udpTransportPrimary: saved.udpTransportPrimary !== undefined ? saved.udpTransportPrimary : true,
    projects: Array.isArray(opts.projects) ? opts.projects : SETTINGS_PROJECTS,
    projectsLoaded: false,
    telemetryEnabled: saved.telemetryEnabled !== undefined ? saved.telemetryEnabled : false,
    themeCodePreview: Boolean(saved.themeCodePreview),
    holywispEnvs: [],
    holywispEnvsLoaded: false,
    holywispEnvStatus: "",
    holywispNewEnvName: "",
    syncStatus: "Active",
    syncedDevices: Array.isArray(opts.syncedDevices) ? opts.syncedDevices : [
      { id: "dev-this", name: "This Browser", platform: "Web / WASM", lastSeen: "Active now", active: true },
      { id: "dev-devbox", name: "devbox", platform: "Linux x86_64", lastSeen: "Connected", active: true },
    ],
    usage: opts.usage || defaultUsageData(),
    usageLoaded: false,
    usageLoading: false,
    usageLiveStats: null,
    promptsLoaded: false,
    promptsLoading: false,
    promptsSaving: false,
    promptsPreviewOpen: false,
    promptsActivePreset: "antigravity-gemini",
    promptsProviderOverride: "global",
    promptsSections: SETTINGS_PROMPT_SECTIONS_DEFAULT.map((s) => ({ ...s })),
    promptsCustomOverride: "",
    promptsAppend: "",
    promptsPerProviderOverrides: {},
    promptsEffectivePreview: "",
    providersLoaded: false,
    providersLoading: false,
    providersList: SETTINGS_PROVIDERS_DEFAULT.map((p) => ({ ...p })),
    providerDraftKeys: {},
    providerTestStatus: {},
    providerSavingSlug: "",
  };

  function formatResetCountdown(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    if (s <= 0) return "Ready";
    const d = Math.floor(s / 86400);
    const h = Math.floor((s % 86400) / 3600);
    const m = Math.floor((s % 3600) / 60);
    if (d > 0) return `${d}d ${h}h`;
    if (h > 0) return `${h}h ${m}m`;
    return `${Math.max(1, m)}m`;
  }

  function resolveUsageApiUrl() {
    return "/api/usage";
  }

  function applyLiveUsagePayload(data) {
    if (!data || !data.ok) return;
    const accountEmail = data.account || (state.usage.primary && state.usage.primary.email) || "";
    const planLabel = data.plan ? (String(data.plan).includes("Google") ? String(data.plan) : `Google AI ${data.plan}`) : ((state.usage.primary && state.usage.primary.planTier) || "Free");
    const quotas = Array.isArray(data.quotas) ? data.quotas : [];
    const models = quotas.map((q) => {
      const pct = Number.isFinite(Number(q.remaining_pct)) ? Math.max(0, Math.min(100, Number(q.remaining_pct))) : 100;
      const resetSec = q.reset_in_seconds !== undefined ? q.reset_in_seconds : data.reset_in_seconds;
      return {
        modelId: String(q.id || q.label || "model"),
        displayName: String(q.label || q.id || "Model"),
        tier: planLabel,
        remainingPct: pct,
        usedPct: Number.isFinite(Number(q.used_pct)) ? Number(q.used_pct) : Math.max(0, 100 - pct),
        resetIn: formatResetCountdown(resetSec),
        resetSeconds: Number(resetSec) || 0,
        bankedReset: false,
        isNew: false,
      };
    });
    if (state.usage.primary) {
      state.usage.primary.email = accountEmail;
      state.usage.primary.planTier = planLabel;
      if (models.length > 0) state.usage.primary.models = models;
    }
    state.usageLiveStats = {
      conversationsTotal: Number(data.conversations_total) || 0,
      conversationsRunning: Number(data.conversations_running) || 0,
      stepsTotal: Number(data.steps_total) || 0,
      resetIn: formatResetCountdown(data.reset_in_seconds),
      resetAtEpoch: Number(data.reset_at_epoch) || 0,
    };
  }

  async function fetchLiveUsage(force = false) {
    if ((!force && state.usageLoaded) || typeof fetch !== "function" || opts.disableFetch) return;
    state.usageLoaded = true;
    state.usageLoading = true;
    if (state.open && state.activeTab === "usage") render();
    try {
      const resp = await fetch(resolveUsageApiUrl(), { credentials: "same-origin" }).catch(() => null);
      if (resp && resp.ok) {
        const data = await resp.json();
        applyLiveUsagePayload(data);
      }
    } catch {}
    state.usageLoading = false;
    if (state.open && state.activeTab === "usage") render();
  }

  function openQrSyncModal(mode) {
    if (typeof window === "undefined") return;
    const raiseAboveSettings = () => {
      if (typeof document === "undefined") return;
      const modal = document.getElementById("qr-sync-modal");
      if (modal) modal.style.zIndex = "2147482100";
    };
    const openNow = () => {
      if (typeof window.csgOpenQrSync === "function") {
        window.csgOpenQrSync({ mode });
        raiseAboveSettings();
        return true;
      }
      if (window.csgQrSyncModal && typeof window.csgQrSyncModal.open === "function") {
        window.csgQrSyncModal.open({ mode });
        raiseAboveSettings();
        return true;
      }
      return false;
    };
    if (openNow()) return;
    import("/ui/dialogs/qr_sync_modal.js")
      .then((mod) => {
        if (openNow()) return;
        if (mod && typeof mod.openQrSyncModal === "function") {
          mod.openQrSyncModal({ mode });
          raiseAboveSettings();
          return;
        }
        window.dispatchEvent(new CustomEvent("csg:open-qr-sync", { detail: { mode } }));
        raiseAboveSettings();
      })
      .catch(() => {
        window.dispatchEvent(new CustomEvent("csg:open-qr-sync", { detail: { mode } }));
      });
  }

  async function fetchHolywispTools() {
    if (typeof fetch !== "function" || opts.disableFetch) {
      return { ok: false, tools: [] };
    }
    const resp = await fetch("/api/mcp/holywisp/tools", {
      method: "GET",
      credentials: "same-origin",
      headers: { Accept: "application/json" },
    });
    const text = await resp.text();
    let parsed = null;
    try { parsed = JSON.parse(text); } catch {}
    if (!resp.ok || !parsed || !parsed.ok) {
      return { ok: false, status: resp.status, tools: [] };
    }
    return { ok: true, tools: Array.isArray(parsed.tools) ? parsed.tools : [] };
  }

  async function callHolywispMcp(toolName, args = {}) {
    if (typeof fetch !== "function" || opts.disableFetch) {
      return { ok: false, error: "fetch_unavailable" };
    }
    const resp = await fetch("/api/mcp/holywisp/call", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ name: toolName, arguments: args }),
    });
    const text = await resp.text();
    let parsed = null;
    try { parsed = JSON.parse(text); } catch {}
    if (!resp.ok || (parsed && parsed.ok === false) || (parsed && parsed.error)) {
      return { ok: false, status: resp.status, error: (parsed && parsed.error && (parsed.error.message || parsed.error)) || text || ("HTTP " + resp.status) };
    }
    let inner = parsed && parsed.result !== undefined ? parsed.result : parsed;
    if (inner && Array.isArray(inner.content) && inner.content[0] && typeof inner.content[0].text === "string") {
      try { inner = JSON.parse(inner.content[0].text); } catch { inner = inner.content[0].text; }
    }
    return { ok: true, result: inner };
  }

  async function refreshHolywispEnvs() {
    if (opts.disableFetch || typeof fetch !== "function") return;
    state.holywispEnvsLoaded = true;
    state.holywispEnvStatus = "Loading environments...";
    if (state.open && state.activeTab === "environments") render();
    try {
      const toolsInfo = await fetchHolywispTools();
      if (!toolsInfo.ok) {
        state.holywispEnvStatus = toolsInfo.status === 401
          ? "Connect to a trusted device to manage holyWisp environments."
          : "holyWisp MCP bridge is not connected right now.";
        if (state.open && state.activeTab === "environments") render();
        return;
      }
      const res = await callHolywispMcp("hw_env_list", {});
      if (res.ok) {
        const raw = res.result;
        const list = Array.isArray(raw) ? raw : (raw && Array.isArray(raw.environments) ? raw.environments : (raw && Array.isArray(raw.envs) ? raw.envs : []));
        state.holywispEnvs = list;
        state.holywispEnvStatus = list.length ? `${list.length} environment(s) loaded` : "No active holyWisp environments";
      } else {
        state.holywispEnvStatus = res.status === 401
          ? "Connect to a trusted device to manage holyWisp environments."
          : "No active holyWisp environments available right now.";
      }
    } catch {
      state.holywispEnvStatus = "Unable to reach holyWisp environments right now.";
    }
    if (state.open && state.activeTab === "environments") render();
  }

  function renderEnvironmentsPane(pane) {
    const envs = Array.isArray(state.holywispEnvs) ? state.holywispEnvs : [];
    const envRows = envs.length
      ? envs.map((e) => {
          const name = escHtml(e.name || e.id || e.slug || "env");
          const st = escHtml(e.status || e.state || "ready");
          const url = escHtml(e.url || "");
          return `
            <div class="csg-settings-row py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center">
              <div class="min-w-0 flex-1 flex flex-col gap-0.5">
                <div class="text-sm font-medium text-foreground">${name} <span class="text-xs text-muted-foreground">(${st})</span></div>
                <div class="text-xs text-muted-foreground">${url || "Managed holyWisp environment"}</div>
              </div>
              <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
                <button type="button" class="csg-select-pill" data-hw-env-action="hw_env_start_dev" data-hw-env-name="${name}">Start Dev</button>
                <button type="button" class="csg-select-pill" data-hw-env-action="hw_env_url" data-hw-env-name="${name}">URL</button>
                <button type="button" class="csg-select-pill" style="color:var(--error,#de5555);" data-hw-env-action="hw_env_destroy" data-hw-env-name="${name}">Destroy</button>
              </div>
            </div>`;
        }).join("")
      : `<div class="csg-settings-row py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center">
           <div class="text-xs text-muted-foreground">${escHtml(state.holywispEnvStatus || "Click Refresh to load active holyWisp environments.")}</div>
         </div>`;

    return `
      <div data-role="settings-fullscreen-breadcrumbs" style="display:none;">Settings / ${pane.title}</div>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px;">
        <h2 id="csg-pane-title" data-role="settings-title-bar-text" class="m-0 text-xl font-medium text-foreground" style="font-size:20px;line-height:28px;">${pane.title}</h2>
        <button type="button" class="csg-select-pill" data-hw-env-action="hw_env_list">Refresh</button>
      </div>
      <div id="csg-pane-subtitle" style="font-size:13px;color:var(--muted-foreground);margin-bottom:24px;">${pane.subtitle}</div>
      <h3 style="font-size:14px;font-weight:500;margin:0 0 8px 0;">holyWisp Environments</h3>
      <div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border" style="margin-bottom:20px;">
        <div class="csg-settings-row py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center">
          <input type="text" placeholder="New environment name..." value="${escHtml(state.holywispNewEnvName)}" data-hw-env-input="1"
            class="csg-select-pill" style="flex:1;min-width:0;cursor:text;" />
          <button type="button" class="csg-select-pill" style="background:var(--primary);color:var(--primary-foreground);border-color:var(--primary);" data-hw-env-action="hw_env_create">Create Environment</button>
        </div>
        ${envRows}
      </div>
      <h3 style="font-size:14px;font-weight:500;margin:0 0 8px 0;">Remote Hosts</h3>
      <div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">
        <div class="csg-settings-row py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center">
          <div>
            <div class="text-sm font-medium text-foreground">SSH: devbox</div>
            <div class="text-xs text-muted-foreground">Primary holyWisp devbox environment.</div>
          </div>
          <button type="button" class="csg-select-pill" data-btn-event="${SETTINGS_EVENT_IDS.ENV_CONNECT_DEVBOX}">Connect</button>
        </div>
      </div>
    `;
  }

  function fetchLiveProjects() {
    if (state.projectsLoaded || typeof fetch !== "function" || opts.disableFetch) return;
    state.projectsLoaded = true;
    fetch("/api/projects", { credentials: "same-origin" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        const list = Array.isArray(data) ? data : (data && Array.isArray(data.projects) ? data.projects : null);
        if (!list) return;
        state.projects = list.map((p) => {
          const name = typeof p === "string" ? p : (p.name || p.label || p.slug || "");
          return { slug: name, label: name };
        }).filter((p) => p.label);
        if (state.open) render();
      })
      .catch(() => {});
  }

  const emit = (eventId, payload = "") => {
    if (!opts.disablePersist) savePersistedSettings(state);
    if (typeof opts.onEvent === "function") {
      opts.onEvent(eventId, payload, { ...state });
    }
  };

  function applyLayoutPrefsToDocument() {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    const tabPos = String(state.browserTabs || "top");
    const tabbarEnabled = Boolean(state.showBrowserTabBar) && tabPos !== "off";
    const sbPos = String(state.sidebarPosition || "left");
    const sbVisible = state.sidebarVisible !== false;
    if (root) {
      root.setAttribute("data-agy-tabbar-enabled", tabbarEnabled ? "1" : "0");
      root.setAttribute("data-agy-tabbar-pos", tabPos);
      root.setAttribute("data-agy-browser-tabs", tabPos);
      root.setAttribute("data-agy-sidebar", sbPos);
      root.setAttribute("data-agy-sidebar-visible", sbVisible ? "1" : "0");
      if (root.dataset) {
        root.dataset.csgTabBarVisible = tabbarEnabled ? "true" : "false";
        root.dataset.csgBrowserTabs = tabPos;
        root.dataset.csgSidebarPosition = sbPos;
        root.dataset.csgSidebarVisible = sbVisible ? "true" : "false";
        root.dataset.csgMoveActiveFirstOnType = state.moveActiveSessionFirstOnType ? "true" : "false";
      }
    }
    const tabstrip = document.getElementById("agy-browser-tabstrip");
    if (tabstrip) {
      tabstrip.dataset.position = tabPos;
      tabstrip.style.display = tabbarEnabled ? "" : "none";
    }
    try {
      if (typeof window !== "undefined" && window.__agyTabStrip) {
        if (typeof window.__agyTabStrip.setTabBarEnabled === "function") window.__agyTabStrip.setTabBarEnabled(tabbarEnabled);
        if (typeof window.__agyTabStrip.setTabBarPosition === "function") window.__agyTabStrip.setTabBarPosition(tabPos === "bottom" ? "bottom" : "top");
        if (typeof window.__agyTabStrip.setSidebarVisible === "function") window.__agyTabStrip.setSidebarVisible(sbVisible);
        if (typeof window.__agyTabStrip.setSidebarPosition === "function") window.__agyTabStrip.setSidebarPosition(sbPos === "right" ? "right" : "left");
      }
      if (typeof window !== "undefined" && window.localStorage) {
        window.localStorage.setItem("csg.tabstrip.moveActiveFirstOnType", state.moveActiveSessionFirstOnType ? "1" : "0");
        window.localStorage.setItem("csg.tabstrip.position", tabPos);
        window.localStorage.setItem("csg.tabstrip.visible", tabbarEnabled ? "1" : "0");
        window.localStorage.setItem("csg.sidebar.side", sbPos);
        window.localStorage.setItem("csg.sidebar.visible", sbVisible ? "1" : "0");
      }
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("csg:appearance-layout-changed", {
          detail: {
            showBrowserTabBar: tabbarEnabled,
            browserTabs: tabPos,
            sidebarVisible: sbVisible,
            sidebarPosition: sbPos,
            moveActiveSessionFirstOnType: state.moveActiveSessionFirstOnType,
          },
        }));
      }
    } catch {}
  }

  function applyFestiveEffectsToDocument() {
    const festive = {
      snow: Boolean(state.festiveSnow),
      frost: Boolean(state.festiveFrost),
      christmasHat: Boolean(state.festiveChristmasHat),
    };
    try {
      if (!opts.disablePersist && typeof window !== "undefined" && window.localStorage) {
        window.localStorage.setItem(FESTIVE_STORAGE_KEY, JSON.stringify(festive));
      }
      if (typeof document !== "undefined") {
        let styleEl = document.querySelector('style[data-role="agy-festive-style"]');
        if (!styleEl) {
          styleEl = document.createElement("style");
          styleEl.setAttribute("data-role", "agy-festive-style");
          document.head.appendChild(styleEl);
        }
        const rules = [];
        const tidAttr = "data-" + "testid";
        if (!festive.snow) {
          rules.push(`html body [${tidAttr}="holiday-snow-overlay"] { display: none; }`);
        }
        if (!festive.frost) {
          rules.push(`html body [${tidAttr}="holiday-frost-overlay"], html body [${tidAttr}="holiday-frost-dismiss-button"] { display: none; }`);
        }
        if (!festive.christmasHat) {
          rules.push(`html body [${tidAttr}^="holiday-hat-"] { display: none; }`);
        }
        styleEl.textContent = rules.join("\n");
      }
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("csg:festive-changed", { detail: festive }));
      }
    } catch {}
  }

  function persistIdentityToDocument() {
    const payload = {
      displayName: String(state.identityDisplayName || "").trim(),
      planBadge: String(state.identityPlanBadge || "").trim(),
      maskNativeIdentity: Boolean(state.identityMaskNative),
      avatarDataUrl: VALID_AVATAR_DATA_URL_RE.test(String(state.identityAvatarUrl || ""))
        ? state.identityAvatarUrl
        : FALLBACK_AVATAR_URL,
      hasCustomAvatar: Boolean(state.identityHasCustomAvatar && state.identityAvatarUrl !== FALLBACK_AVATAR_URL),
    };
    if (state.usage && state.usage.primary) {
      state.usage.primary.displayName = payload.displayName;
    }
    try {
      if (!opts.disablePersist && typeof window !== "undefined" && window.localStorage) {
        window.localStorage.setItem(IDENTITY_STORAGE_KEY, JSON.stringify(payload));
      }
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("csg:profile-identity-changed", { detail: payload }));
      }
    } catch {}
  }

  function processIdentityAvatarFile(file) {
    if (!file) return;
    if (file.size > MAX_AVATAR_BYTES) {
      showSettingsToast("Profile image must be 2 MiB or smaller", "error");
      return;
    }
    const mime = String(file.type || "").toLowerCase();
    if (!/^image\/(png|jpeg|jpg|webp|gif)$/.test(mime)) {
      showSettingsToast("Only PNG, JPEG, WebP, or GIF images are supported", "error");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      if (!VALID_AVATAR_DATA_URL_RE.test(dataUrl)) {
        showSettingsToast("Invalid image data URL", "error");
        return;
      }
      if (mime === "image/gif") {
        if (file.size > MAX_GIF_BYTES) {
          showSettingsToast("Animated GIF must be 1.5 MB or smaller", "error");
          return;
        }
        state.identityAvatarUrl = dataUrl;
        state.identityHasCustomAvatar = true;
        persistIdentityToDocument();
        showSettingsToast("Profile picture updated", "success");
        render();
        return;
      }
      const img = new Image();
      img.onload = () => {
        try {
          const canvas = document.createElement("canvas");
          canvas.width = 256;
          canvas.height = 256;
          const ctx = canvas.getContext("2d");
          const side = Math.min(img.naturalWidth || img.width || 256, img.naturalHeight || img.height || 256);
          const sx = Math.max(0, Math.floor(((img.naturalWidth || side) - side) / 2));
          const sy = Math.max(0, Math.floor(((img.naturalHeight || side) - side) / 2));
          ctx.drawImage(img, sx, sy, side, side, 0, 0, 256, 256);
          const cropped = canvas.toDataURL("image/png");
          if (VALID_AVATAR_DATA_URL_RE.test(cropped)) {
            state.identityAvatarUrl = cropped;
            state.identityHasCustomAvatar = true;
            persistIdentityToDocument();
            showSettingsToast("Profile picture updated", "success");
            render();
          }
        } catch {
          showSettingsToast("Failed to crop profile picture", "error");
        }
      };
      img.onerror = () => showSettingsToast("Failed to decode image", "error");
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  }

  function applyWallpaperToDocument(wallpaperId) {
    if (wallpaperId !== undefined) state.wallpaper = String(wallpaperId || "none");
    const wid = String(state.wallpaper || CSG_DEFAULT_APPEARANCE.wallpaper);
    if (typeof document !== "undefined") {
      document.documentElement.setAttribute("data-agy-wallpaper", wid);
      document.documentElement.classList.toggle("agy-bg-glass", state.glass !== false);
      document.documentElement.style.setProperty("--agy-panel-blur", state.glass !== false ? "10px" : "0px");
    }
    try {
      if (typeof window !== "undefined") {
        if (window.CSGWallpaper && typeof window.CSGWallpaper.setWallpaper === "function") {
          window.CSGWallpaper.setWallpaper(wid);
        }
        window.dispatchEvent(new CustomEvent("csg:wallpaper-changed", {
          detail: {
            id: wid,
            wallpaper: wid,
            panelGlass: state.glass !== false,
            pointerMode: state.pointer || "subtle",
            customMediaUrl: state.bgCustomUrl || "",
          },
        }));
      }
    } catch {}
  }

  function applyTheme(themeId, themeOpts = {}) {
    const customOpts = {
      bgOverride: state.bgOverride || "",
      accentOverride: state.accentOverride || "",
      ribbonOverride: state.ribbonOverride || "",
      glass: state.glass !== false,
    };
    const resolved = applyThemeToDocument(themeId, customOpts);
    state.theme = resolved ? resolved.name : themeId;
    if (resolved) {
      state.colorBg = resolved.bg;
      state.colorFg = resolved.fg;
      state.colorAccent = resolved.accent;
      state.ribbon = resolved.ribbon;
      if (themeOpts.syncRecommendedBg) {
        if (resolved.recommendedBg) {
          state.wallpaper = resolved.recommendedBg;
        } else if (state.wallpaper === "tmobile-velvet") {
          state.wallpaper = "aurora";
        }
      }
      if (typeof document !== "undefined" && state.wallpaper) {
        document.documentElement.setAttribute("data-agy-wallpaper", String(state.wallpaper));
      }
      try {
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("csg:theme-changed", {
            detail: {
              theme: resolved.name,
              wallpaper: state.wallpaper,
              recommendedBg: resolved.recommendedBg || null,
              bgColor: resolved.bg,
              ribbonColor: resolved.ribbon,
              accent: resolved.accent,
              glass: state.glass !== false,
              pointer: state.pointer || "subtle",
            },
          }));
          if (themeOpts.syncRecommendedBg) {
            window.dispatchEvent(new CustomEvent("csg:wallpaper-changed", {
              detail: { id: state.wallpaper, wallpaper: state.wallpaper },
            }));
          }
        }
      } catch {}
    }
    state.snowOverChatbar = state.theme === "christmas" || state.theme === "pink" || state.theme === "darcy-pink" || state.theme === "snow";
  }

  function renderAppearancePane(pane) {
    const canonicalTheme = resolvePreset(state.theme).name;
    const activeTokens = resolveThemeTokens(canonicalTheme, {
      bgOverride: state.bgOverride || "",
      accentOverride: state.accentOverride || "",
      ribbonOverride: state.ribbonOverride || "",
    });
    const activeAccent = String(state.accentOverride || activeTokens.accent || "#d6006c").toLowerCase();
    const activeBg = String(state.bgOverride || activeTokens.bg || activeTokens.background || "#05000a").toLowerCase();
    const activeRibbon = String(state.ribbonOverride || activeTokens.ribbon || activeAccent || "#7a003f").toLowerCase();
    const hasAnyOverride = Boolean(state.accentOverride || state.bgOverride || state.ribbonOverride);

    const tbOn = state.showBrowserTabBar !== false;
    const tbPos = state.browserTabs === "bottom" ? "bottom" : "top";
    const sbOn = state.sidebarVisible !== false;
    const sbPos = state.sidebarPosition === "right" ? "right" : "left";
    const curBadge = String(state.identityPlanBadge || "");
    const maskOn = state.identityMaskNative !== false;
    const curFilter = state.themeFilter || "all";

    const themeCardsHtml = THEME_PRESETS.filter((preset) => {
      if (curFilter === "light" && !preset.light && preset.name !== "custom") return false;
      if (curFilter === "dark" && preset.light) return false;
      return true;
    }).map((preset) => {
      const isSelected = canonicalTheme === preset.name;
      const t = resolveThemeTokens(preset);
      const swatchStyle = [
        `--swatch-bg:${t.bg || t.background || "#141418"}`,
        `--swatch-sidebar:${t.sidebar || t.bg || "#141418"}`,
        `--swatch-sidebar-active:${t.sidebarActive || t.secondary || t.bg || "#141418"}`,
        `--swatch-new-chat-bg:${t.newChatBg || t.accent || "#9333ea"}`,
        `--swatch-new-chat-border:${t.newChatBorder || t.border || t.accent || "#9333ea"}`,
        `--swatch-composer-bg:${t.composerBg || t.card || t.bg || "#141418"}`,
        `--swatch-composer-border:${t.composerBorder || t.border || "rgba(128,128,140,0.35)"}`,
        `--swatch-ssh-pill-bg:${t.sshPillBg || t.sidebarActive || "#1c1829"}`,
        `--swatch-ssh-pill-border:${t.sshPillBorder || t.border || "transparent"}`,
        `--swatch-card:${t.card || t.composerBg || t.bg || "#141418"}`,
        `--swatch-border:${t.border || "rgba(128,128,140,0.28)"}`,
        `--swatch-fg:${t.fg || (t.light ? "#141414" : "#f3f3f7")}`,
        `--swatch-fg-muted:${t.fgMuted || t.fg || "#f3f3f7"}`,
        `--swatch-accent:${t.accent || "#9333ea"}`,
      ].join(";");
      return `
        <button type="button" class="agy-theme-card${isSelected ? " is-selected" : ""}" data-ap-theme-card="${escHtml(preset.name)}" title="${escHtml(preset.label)}" style="${swatchStyle}">
          <div class="agy-theme-preview">
            <div class="agy-theme-preview-rail">
              <div class="agy-theme-preview-newchat"><span></span></div>
              <div class="agy-theme-preview-row-active"></div>
              <div class="agy-theme-preview-row-muted"></div>
              <div class="agy-theme-preview-row-muted is-short"></div>
              <div class="agy-theme-preview-ssh"></div>
            </div>
            <div class="agy-theme-preview-main">
              <div class="agy-theme-preview-bubble">
                <div class="agy-theme-preview-bar"></div>
                <div class="agy-theme-preview-line"></div>
              </div>
              <div class="agy-theme-preview-composer">
                <span class="agy-theme-preview-composer-line"></span>
                <span class="agy-theme-preview-send"></span>
              </div>
            </div>
          </div>
          <div class="agy-theme-meta-top">
            <span class="agy-theme-name">${escHtml(preset.label)}</span>
            <span class="agy-theme-radio"></span>
          </div>
        </button>`;
    }).join("");

    const renderColorRow = (role, label, activeHex, isOverridden, swatches) => {
      const safeHex = /^#[0-9a-f]{6}$/i.test(activeHex) ? activeHex.toLowerCase() : "#ffffff";
      const dots = swatches.map((sw) => {
        const hexLower = sw.hex.toLowerCase();
        return `<button type="button" class="agy-color-swatch${safeHex === hexLower ? " is-active" : ""}" title="${escHtml(sw.name)}" aria-label="${escHtml(label)} ${escHtml(sw.name)}" data-ap-swatch-role="${role}" data-ap-swatch-hex="${hexLower}" style="background-color:${hexLower};"></button>`;
      }).join("");
      return `
        <div class="agy-color-row" data-color-role="${role}">
          <span class="agy-color-label">${escHtml(label)}</span>
          <div class="agy-color-controls">
            <div class="agy-color-swatches">${dots}</div>
            <div class="agy-color-picker-wrap">
              <span class="agy-color-swatch-btn" title="Pick ${escHtml(label.toLowerCase())} color" style="background-color:${safeHex};">
                <input type="color" class="agy-color-native-input" aria-label="${escHtml(label)} color picker" data-ap-color-picker="${role}" value="${safeHex}" />
              </span>
              <input type="text" class="agy-color-hex-input" aria-label="${escHtml(label)} hex color" data-ap-color-hex="${role}" maxlength="7" spellcheck="false" value="${safeHex}" />
            </div>
            <button type="button" class="agy-bg-seg-btn agy-color-reset" data-ap-color-reset="${role}" style="${isOverridden ? "" : "display:none;"}">Reset</button>
          </div>
        </div>`;
    };

    const bgQuery = String(state.bgSearchQuery || "").trim().toLowerCase();
    const bgCardsHtml = SETTINGS_WALLPAPERS.filter((opt) => {
      if (!bgQuery) return true;
      return opt.title.toLowerCase().includes(bgQuery) || opt.id.toLowerCase().includes(bgQuery);
    }).map((opt) => {
      const selected = String(state.wallpaper || CSG_DEFAULT_APPEARANCE.wallpaper) === opt.id;
      const previewStyle = getBgPreviewStyle(opt, state.bgCustomUrl);
      const label = opt.id === "custom-wallpaper" ? "Custom Wallpaper" : opt.title;
      return `
        <button type="button" class="agy-bg-card${selected ? " is-selected" : ""}" data-ap-bg-id="${escHtml(opt.id)}" title="${escHtml(opt.title)}">
          <div class="agy-bg-preview" style="background:${escHtml(previewStyle)};"></div>
          <div class="agy-bg-card-title">${escHtml(label)}</div>
        </button>`;
    }).join("");

    const curPointer = String(state.pointer || "subtle");
    const pointerBtnsHtml = [
      ["off", "Off"],
      ["subtle", "Subtle"],
      ["normal", "Normal"],
      ["reactive", "Reactive"],
    ].map(([k, lbl]) => `<button type="button" class="agy-bg-seg-btn${curPointer === k ? " is-active" : ""}" data-ap-pointer="${k}">${lbl}</button>`).join("");

    const festiveRowsHtml = [
      ["festiveSnow", "Holiday Snow", ""],
      ["festiveFrost", "Composer Frost", ""],
      ["festiveChristmasHat", "Christmas Hat", formatRowTid("seasonal-touches-setting-row")],
    ].map(([key, lbl, tid]) => `
      <div class="agy-ap-sidebar-row"${tid}>
        <span class="agy-ap-sidebar-row-label">${lbl}</span>
        <div class="agy-bg-seg">
          <button type="button" class="agy-bg-seg-btn${state[key] ? " is-active" : ""}" data-ap-festive-key="${key}" data-ap-festive-val="1">On</button>
          <button type="button" class="agy-bg-seg-btn${!state[key] ? " is-active" : ""}" data-ap-festive-key="${key}" data-ap-festive-val="0">Off</button>
        </div>
      </div>`).join("");

    const badgeBtnsHtml = [
      ["", "Auto"],
      ["Ultra", "Ultra"],
      ["Pro", "Pro"],
      ["Max", "Max"],
    ].map(([val, lbl]) => `<button type="button" class="agy-bg-seg-btn${curBadge === val ? " is-active" : ""}" data-identity-badge-preset="${escHtml(val)}">${lbl}</button>`).join("");

    return `
      <div data-role="settings-fullscreen-breadcrumbs" style="display:none;">Settings / ${escHtml(pane.title)}</div>
      <h2 id="csg-pane-title" data-role="settings-title-bar-text" class="m-0 text-xl text-foreground" style="font-size:20px;font-weight:450;line-height:28px;letter-spacing:-0.3px;margin:0 0 4px 0;">${escHtml(pane.title)}</h2>
      <div id="csg-pane-subtitle" style="font-size:14px;line-height:20px;color:var(--muted-foreground);margin-bottom:20px;">${escHtml(pane.subtitle)}</div>

      <div id="agy-appearance-panel">
        <div class="agy-ap-sidebar-section" data-agy-appearance-sidebar="1">
          <div class="agy-bg-title">Sidebar &amp; Tab Bar</div>
          <div class="agy-ap-sidebar-row">
            <span class="agy-ap-sidebar-row-label">Browser Tabs (Pinned)</span>
            <div class="agy-ap-sidebar-controls">
              <div class="agy-bg-seg">
                <button type="button" class="agy-bg-seg-btn${tbOn ? " is-active" : ""}" data-ap-tb-enabled="1">On</button>
                <button type="button" class="agy-bg-seg-btn${!tbOn ? " is-active" : ""}" data-ap-tb-enabled="0">Off</button>
              </div>
              <div class="agy-bg-seg">
                <button type="button" class="agy-bg-seg-btn${tbOn && tbPos === "top" ? " is-active" : ""}" data-ap-tb-pos="top">Top</button>
                <button type="button" class="agy-bg-seg-btn${tbOn && tbPos === "bottom" ? " is-active" : ""}" data-ap-tb-pos="bottom">Bottom</button>
              </div>
            </div>
          </div>
          <div class="agy-ap-sidebar-row">
            <span class="agy-ap-sidebar-row-label">Sidebar</span>
            <div class="agy-ap-sidebar-controls">
              <div class="agy-bg-seg">
                <button type="button" class="agy-bg-seg-btn${sbOn ? " is-active" : ""}" data-ap-sb-visible="1">On</button>
                <button type="button" class="agy-bg-seg-btn${!sbOn ? " is-active" : ""}" data-ap-sb-visible="0">Off</button>
              </div>
              <div class="agy-bg-seg">
                <button type="button" class="agy-bg-seg-btn${sbOn && sbPos === "left" ? " is-active" : ""}" data-ap-sb-pos="left">Left</button>
                <button type="button" class="agy-bg-seg-btn${sbOn && sbPos === "right" ? " is-active" : ""}" data-ap-sb-pos="right">Right</button>
              </div>
            </div>
          </div>
          <div class="agy-ap-sidebar-hint">Browser tabs show your pinned conversations. Sidebar can be toggled and docked left or right independently.</div>
        </div>

        <div class="agy-ap-sidebar-section agy-ap-identity-section" data-agy-appearance-identity="1">
          <div class="agy-bg-title">Profile Identity</div>
          <div class="agy-ap-identity-row">
            <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" style="display:none;" data-identity-file="1" />
            <button type="button" class="agy-ap-identity-avatar-btn" title="Click or drop an image to update profile picture" aria-label="Change profile picture" data-identity-avatar-btn="1">
              <img src="${escHtml(state.identityAvatarUrl || FALLBACK_AVATAR_URL)}" alt="Profile avatar" class="agy-ap-identity-avatar" width="52" height="52" />
              <span class="agy-ap-identity-avatar-overlay">Edit</span>
            </button>
            <div class="agy-ap-identity-fields">
              <div class="agy-ap-identity-name-row">
                <input type="text" class="agy-ap-identity-input" maxLength="80" placeholder="Display Name" value="${escHtml(state.identityDisplayName)}" aria-label="Profile display name" data-identity-name="1" />
                <button type="button" class="agy-bg-seg-btn is-active" data-identity-save="1">Save</button>
                ${state.identityHasCustomAvatar ? `<button type="button" class="agy-bg-seg-btn" data-identity-clear-pfp="1">Clear PFP</button>` : ""}
                <button type="button" class="agy-bg-seg-btn" data-identity-reset="1">Reset</button>
              </div>
              <div class="agy-ap-sidebar-row">
                <span class="agy-ap-sidebar-row-label">Plan Badge</span>
                <div class="agy-ap-sidebar-controls">
                  <div class="agy-bg-seg">${badgeBtnsHtml}</div>
                  <input type="text" class="agy-ap-identity-input agy-ap-identity-badge-input" maxLength="24" placeholder="Auto" value="${escHtml(state.identityPlanBadge)}" aria-label="Profile plan badge" data-identity-badge="1" />
                </div>
              </div>
              <div class="agy-ap-sidebar-row">
                <span class="agy-ap-sidebar-row-label">Mask Native Identity</span>
                <div class="agy-bg-seg">
                  <button type="button" class="agy-bg-seg-btn${maskOn ? " is-active" : ""}" data-identity-mask-val="1">On</button>
                  <button type="button" class="agy-bg-seg-btn${!maskOn ? " is-active" : ""}" data-identity-mask-val="0">Off</button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="agy-ap-sidebar-section agy-ap-festive-section" data-agy-appearance-festive="1">
          <div class="agy-bg-title">Festive Effects</div>
          ${festiveRowsHtml}
        </div>

        <div class="agy-ap-head">
          <div class="agy-bg-title">Theme</div>
          <div style="display:inline-flex;align-items:center;gap:8px;">
            <button type="button" class="agy-bg-seg-btn" data-ap-theme-default="1" title="Reset to default T-Mobile Card + T-Mobile Velvet theme">Default</button>
            <div class="agy-bg-seg">
              <button type="button" class="agy-bg-seg-btn${curFilter === "all" ? " is-active" : ""}" data-ap-theme-filter="all">All</button>
              <button type="button" class="agy-bg-seg-btn${curFilter === "light" ? " is-active" : ""}" data-ap-theme-filter="light">Light</button>
              <button type="button" class="agy-bg-seg-btn${curFilter === "dark" ? " is-active" : ""}" data-ap-theme-filter="dark">Dark</button>
            </div>
          </div>
        </div>

        <div class="agy-theme-grid">${themeCardsHtml}</div>

        <div class="agy-colors-section">
          <div class="agy-colors-head">
            <span class="agy-colors-title">Colors</span>
            ${hasAnyOverride ? `<button type="button" class="agy-bg-seg-btn agy-color-reset" data-ap-color-reset-all="1">Reset all</button>` : ""}
          </div>
          ${renderColorRow("accent", "Accent", activeAccent, Boolean(state.accentOverride), ACCENT_SWATCHES)}
          ${renderColorRow("bg", "Background", activeBg, Boolean(state.bgOverride), BG_SWATCHES)}
          ${renderColorRow("ribbon", "Ribbon / Shader", activeRibbon, Boolean(state.ribbonOverride), RIBBON_SWATCHES)}
        </div>

        <div class="agy-ap-head agy-ap-head-bg">
          <div class="agy-bg-title-wrap">
            <div class="agy-bg-title">Background</div>
          </div>
          <div class="agy-bg-inline">
            <input type="file" accept="image/*,video/*" style="display:none;" data-ap-bg-file="1" />
            <button type="button" class="agy-bg-seg-btn is-active" data-ap-bg-upload="1">Upload</button>
            <label class="agy-bg-check">
              <input type="checkbox" data-ap-glass="1" ${state.glass !== false ? "checked" : ""} />
              Glass
            </label>
            <button type="button" class="agy-bg-seg-btn" data-ap-bg-clear="1" style="${state.wallpaper === "none" ? "display:none;" : ""}">Reset</button>
          </div>
        </div>

        <div class="agy-bg-row agy-bg-pointer-row">
          <span class="agy-bg-pointer-label">Pointer</span>
          <div class="agy-bg-seg">${pointerBtnsHtml}</div>
        </div>

        <div class="agy-ap-inputs">
          <input type="text" class="agy-bg-input" placeholder="Wallpaper image/GIF/video URL..." value="${escHtml(state.bgCustomUrl && !state.bgCustomUrl.startsWith("data:") ? state.bgCustomUrl : "")}" data-ap-bg-url="1" />
          <input type="search" class="agy-bg-input" placeholder="Search ${SETTINGS_WALLPAPERS.length} shaders..." value="${escHtml(state.bgSearchQuery)}" data-ap-bg-search="1" />
        </div>

        <div class="agy-bg-grid agy-bg-grid-compact" data-ap-bg-grid="1">${bgCardsHtml}</div>
      </div>
      <div aria-live="polite" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0);">${escHtml(pane.title)} settings loaded</div>
    `;
  }

  function renderUsagePane(pane) {
    if (!state.usageLoaded && !opts.disableFetch) {
      fetchLiveUsage(false);
    }
    const u = state.usage;
    const primary = u.primary;
    const pool = u.rotationPool;
    const stats = state.usageLiveStats;
    const circumference = 81.68140899333463;
    const renderQuotaRows = (list) => list
      .map((m) => {
        const pct = Math.max(0, Math.min(100, Number(m.remainingPct) || 0));
        const offset = (circumference * (1 - pct / 100)).toFixed(2);
        const strokeCls = pct >= 50 ? "stroke-green-500 dark:stroke-green-600" : pct >= 15 ? "stroke-amber-500" : "stroke-red-500";
        const barCol = quotaColor(pct);
        const emailText = escHtml(primary && primary.email ? primary.email : "");
        const modelName = escHtml(m.displayName);
        const resetText = escHtml(m.resetIn);
        const modelIdAttr = escHtml(m.modelId);
        const emailSuffix = emailText ? ` ${emailText}` : "";
        const descText = pct >= 100
          ? `Your quota is full, resets in ${resetText}.${emailSuffix ? emailSuffix + `: ${Math.round(pct)}%` : ""}`
          : `${Math.round(pct)}% remaining, resets in ${resetText}.${emailSuffix}`;
        return `
          <div class="py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center">
            <div class="min-w-0 flex-1 flex flex-col gap-0.5">
              <div class="flex min-w-0 items-center gap-1.5">
                <span class="min-w-0"><span>${modelName}</span></span>
                ${m.isNew ? '<span class="text-xs" style="color:#6a9fcb;">New</span>' : ""}
              </div>
              <span class="text-sm text-muted-foreground whitespace-pre-wrap">${descText}</span>
              <div class="w-full h-1 rounded-full overflow-hidden mt-1" style="background:var(--muted);">
                <div style="height:100%;width:${pct}%;background:${barCol};transition:width 200ms ease;"></div>
              </div>
            </div>
            <div class="shrink-0">
              <div class="flex flex-row flex-wrap items-center gap-3 flex-shrink-0 justify-end" style="min-width:96px;gap:12px;">
                <span class="font-semibold text-foreground text-right whitespace-nowrap">${Math.round(pct)}%</span>
                <div class="relative flex-shrink-0" style="width:32px;height:32px;">
                  <div class="relative rounded-full bg-muted/20 dark:bg-muted/10 flex items-center justify-center flex-shrink-0 w-full h-full">
                    <svg aria-hidden="true" viewBox="0 0 32 32" width="32" height="32" shape-rendering="geometricPrecision" class="w-full h-full transform -rotate-90" style="width:32px;height:32px;">
                      <circle cx="16" cy="16" r="13" fill="transparent" stroke="currentColor" stroke-opacity="0.4" class="text-muted-foreground" stroke-width="3"></circle>
                      <circle cx="16" cy="16" r="13" fill="transparent" class="${strokeCls}" stroke-width="4" stroke-dasharray="${circumference}" stroke-dashoffset="${offset}" stroke-linecap="butt"></circle>
                    </svg>
                  </div>
                </div>
                ${m.bankedReset ? `<button type="button" class="csg-select-pill whitespace-nowrap shrink-0" data-action="claim-reset" data-model="${modelIdAttr}">Claim Reset</button>` : ""}
              </div>
            </div>
          </div>`;
      })
      .join("");

    const allModels = primary && Array.isArray(primary.models) ? primary.models : [];
    const geminiModels = allModels.filter((m) => /gemini|orchestrator/i.test(`${m.modelId} ${m.displayName}`));
    const partnerModels = allModels.filter((m) => !/gemini|orchestrator/i.test(`${m.modelId} ${m.displayName}`));
    const quotaSectionsHtml = (geminiModels.length > 0 && partnerModels.length > 0)
      ? `
        <div class="space-y-2">
          <div class="flex flex-col gap-1"><div class="flex items-center justify-between"><div class="flex items-center gap-1.5"><h3 class="m-0 font-medium">Gemini Models</h3></div></div></div>
          <div><div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">${renderQuotaRows(geminiModels)}</div></div>
        </div>
        <div class="space-y-2">
          <div class="flex flex-col gap-1"><div class="flex items-center justify-between"><div class="flex items-center gap-1.5"><h3 class="m-0 font-medium">Claude and GPT models</h3></div></div></div>
          <div><div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">${renderQuotaRows(partnerModels)}</div></div>
        </div>`
      : `
        <div class="space-y-2">
          <div class="flex flex-col gap-1"><div class="flex items-center justify-between"><div class="flex items-center gap-1.5"><h3 class="m-0 font-medium">Model Quota</h3></div></div></div>
          <div><div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">${renderQuotaRows(allModels)}</div></div>
        </div>`;

    const poolHtml = pool.accounts.length > 0
      ? pool.accounts
          .map(
            (a) => `
        <div class="py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center">
          <div class="min-w-0 flex-1 flex flex-col gap-0.5">
            <div class="text-sm font-medium text-foreground">${escHtml(a.email)} <span class="text-xs text-muted-foreground">(${escHtml(a.label)})</span></div>
            <div class="text-sm text-muted-foreground">State: ${escHtml(a.state)} &middot; Requests: ${Number(a.requests) || 0} &middot; Errors: ${Number(a.errors) || 0}</div>
          </div>
          <button type="button" class="agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center bg-secondary text-secondary-foreground hover:text-foreground border-none h-7 text-base rounded-md gap-1.5 px-2.5" data-action="set-primary" data-account-id="${escHtml(a.id)}">Set Primary</button>
        </div>`
          )
          .join("")
      : `<div class="py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center">
          <div class="text-sm text-muted-foreground">No additional rotation accounts configured.</div>
        </div>`;

    const liveActivityLine = stats
      ? `Active conversations: ${Number(stats.conversationsRunning) || 0} running / ${Number(stats.conversationsTotal) || 0} total &middot; ${(Number(stats.stepsTotal) || 0).toLocaleString()} steps &middot; Next reset in ${escHtml(stats.resetIn)}`
      : "Manage your plan, model quota, and credits.";

    return `
      <div class="flex flex-col w-full bg-transparent" style="gap:8px;margin-bottom:0;">
        <div class="flex justify-between items-start w-full bg-transparent" style="gap:16px;">
          <div class="flex-1 flex flex-col min-w-0 bg-transparent" style="gap:4px;">
            <h2 class="m-0 truncate text-foreground flex items-center" style="font-size:20px;font-weight:450;line-height:28px;letter-spacing:-0.3px;gap:6px;">
              <span>${escHtml(pane.title)}</span>
              <span class="shrink-0" style="display:inline-flex;align-items:center;">
                <button type="button" aria-label="Refresh quota and credits data" data-action="usage-refresh"
                  data-role="settings-account-refresh-button"
                  class="agy-button agy-button-icon-lg inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary h-7 w-7 shrink-0 rounded-lg"
                  style="width:28px;height:28px;padding:0;font-size:20px;">
                  ${svgIcon("refresh", 20, state.usageLoading ? "animate-spin" : "")}
                </button>
              </span>
            </h2>
            <div class="text-muted-foreground bg-transparent" style="font-size:14px;line-height:20px;">${liveActivityLine}</div>
          </div>
        </div>
      </div>

      <div class="flex flex-col w-full" style="gap:32px;margin-top:24px;">
        <div class="space-y-2">
          <div class="flex flex-col gap-1">
            <div class="flex items-center justify-between">
              <div class="flex items-center gap-1.5"><h3 class="m-0" style="font-size:14px;font-weight:450;line-height:20px;letter-spacing:-0.112px;">Plan</h3></div>
            </div>
          </div>
          <div>
            <div class="agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">
              <div data-role="models-plan" class="w-full">
                <div class="py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center">
                  <div class="min-w-0 flex-1 flex flex-col gap-0.5">
                    <div class="flex min-w-0 items-center gap-1.5"><span class="min-w-0"><div class="font-medium">Your plan: ${escHtml(primary && primary.planTier ? primary.planTier : "Free")}</div></span></div>
                    <span class="text-sm text-muted-foreground whitespace-pre-wrap">You are subscribed to the best Google AI plan.</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="space-y-2">
          <div class="flex flex-col gap-1">
            <div class="flex items-center justify-between">
              <div class="flex items-center gap-1.5"><h3 class="m-0" style="font-size:14px;font-weight:450;line-height:20px;letter-spacing:-0.112px;">Model Credits</h3></div>
            </div>
          </div>
          <div>
            <div class="agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">
              <div data-role="models-ai-credit-overages" class="w-full">
                <div class="py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center">
                  <div class="min-w-0 flex-1 flex flex-col gap-0.5">
                    <div class="flex min-w-0 items-center gap-1.5"><span class="min-w-0">Enable AI credit overages</span></div>
                    <span class="text-sm text-muted-foreground whitespace-pre-wrap">When toggled on, Antigravity will use your AI credits to fulfill model requests once you're out of model quota.</span>
                  </div>
                  <div class="shrink-0">
                    <button type="button" role="switch" aria-checked="${state.creditOverages}" class="csg-switch relative inline-flex items-center rounded-full transition-colors duration-200 ease-in-out shrink-0 h-6 w-11 cursor-pointer" data-switch="creditOverages" data-event-id="${SETTINGS_EVENT_IDS.USAGE_OVERAGE}">
                      <span class="csg-switch-thumb inline-block rounded-full bg-white transition-transform duration-200 ease-in-out shadow-sm h-4 w-4"></span>
                    </button>
                  </div>
                </div>
              </div>
              <div data-role="models-available-ai-credits" class="w-full">
                <div class="py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center">
                  <div class="min-w-0 flex-1 flex flex-col gap-0.5">
                    <div class="flex min-w-0 items-center gap-1.5"><span class="min-w-0">Available AI credits: ${Number(primary ? primary.flexCredits : 0) || 0}</span></div>
                  </div>
                  <div class="shrink-0">
                    <div class="flex gap-2 bg-transparent">
                      <a href="https://antigravity.google/g1-activity" target="_blank" rel="noopener noreferrer" class="agy-button agy-button-sm inline-flex items-center transition-colors select-none outline-none cursor-pointer justify-center bg-secondary text-secondary-foreground hover:text-foreground border-none h-7 rounded-full gap-1.5 px-2.5" style="font-size:14px;font-weight:450;line-height:20px;">See Activity</a>
                      <a href="https://antigravity.google/g1-credits" target="_blank" rel="noopener noreferrer" class="agy-button agy-button-sm inline-flex items-center transition-colors select-none outline-none cursor-pointer justify-center bg-primary text-primary-foreground hover:opacity-90 shadow-sm border-none h-7 rounded-full gap-1.5 px-2.5" style="font-size:14px;font-weight:450;line-height:20px;">Get More AI Credits</a>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="w-full">
          <div class="flex flex-col" style="gap:16px;" data-role="models-quota-section">
            ${quotaSectionsHtml}
          </div>
        </div>

        <div class="space-y-2">
          <div class="flex items-center justify-between">
            <h3 class="m-0 font-medium">Primary Account &amp; Rotation Pool (${pool.active}/${pool.total} active)</h3>
            <button type="button" class="agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center bg-secondary text-secondary-foreground hover:text-foreground border-none h-7 text-base rounded-md gap-1.5 px-2.5" data-role="settings-open-account-switcher" data-btn-event="${SETTINGS_EVENT_IDS.ACCOUNT_SWITCHER}">Switch Accounts</button>
          </div>
          <div class="agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border" data-role="settings-accounts-slot">${poolHtml}</div>
        </div>
      </div>
    `;
  }

  const tidAttrName = "data-" + "testid";
  const formatRowTid = (val) => (val ? ` ${tidAttrName}="${escHtml(val)}"` : "");
  function renderControl(ctrl) {
    const designBadge = "";
    if (ctrl.kind === "radio_card") {
      const checked = state[ctrl.groupKey] === ctrl.value;
      const domId = ctrl.id === "layout_knowledge" ? "csg-gen-layout-kw" : ctrl.id === "layout_swe" ? "csg-gen-layout-swe" : `csg-${ctrl.id}`;
      const act = ctrl.id === "layout_knowledge" ? "settings.general.layout.knowledge_work" : "settings.general.layout.software_engineering";
      const cardIcon = ctrl.id === "layout_knowledge" ? "layout_kw" : ctrl.id === "layout_swe" ? "layout_swe" : "";
      return `
        <button type="button" id="${domId}" data-csg-action="${act}" role="radio" aria-checked="${checked}" aria-label="${escHtml(ctrl.label)}"
          class="csg-radio-card flex flex-col p-3.5 rounded-xl border text-left select-none cursor-pointer transition-all duration-150 border-border bg-transparent hover:bg-secondary/60" data-radio-group="${escHtml(ctrl.groupKey)}" data-radio-value="${escHtml(ctrl.value)}" data-event-id="${ctrl.eventId}">
          ${cardIcon ? `<div class="flex items-center text-foreground" style="height:18px;margin-bottom:2px;">${svgIcon(cardIcon, 18)}</div>` : ""}
          <span class="text-sm font-medium text-foreground">${escHtml(ctrl.label)}</span>
          <span class="text-xs leading-4 text-muted-foreground">${escHtml(ctrl.description)}</span>
        </button>`;
    }
    if (ctrl.kind === "segmented") {
      const cur = state[ctrl.stateKey];
      const lblId = ctrl.id === "queued_messages" ? "csg-gen-queued-lbl" : ctrl.id === "send_message" ? "csg-gen-send-lbl" : "";
      const descId = ctrl.id === "queued_messages" ? "csg-gen-queued-desc" : ctrl.id === "send_message" ? "csg-gen-send-desc" : "";
      const btns = ctrl.options
        .map((opt) => {
          const val = opt.value || opt.label;
          const pressed = cur === val;
          let bid = "";
          let bact = "";
          if (opt.eventId === SETTINGS_EVENT_IDS.QUEUED_QUEUE) { bid = "csg-gen-queued-queue"; bact = "settings.general.queued.queue"; }
          else if (opt.eventId === SETTINGS_EVENT_IDS.QUEUED_IMMEDIATE) { bid = "csg-gen-queued-imm"; bact = "settings.general.queued.send_immediately"; }
          else if (opt.eventId === SETTINGS_EVENT_IDS.SEND_ENTER) { bid = "csg-gen-send-enter"; bact = "settings.general.send.enter"; }
          else if (opt.eventId === SETTINGS_EVENT_IDS.SEND_CTRL_ENTER) { bid = "csg-gen-send-ctrl"; bact = "settings.general.send.ctrl_enter"; }
          return `<button type="button" ${bid ? `id="${bid}"` : ""} ${bact ? `data-csg-action="${bact}"` : ""} ${pressed ? 'data-pressed=""' : ""} aria-pressed="${pressed}" aria-label="${escHtml(opt.ariaLabel || opt.label)}"
            class="inline-flex items-center justify-center transition-colors text-secondary-foreground outline-none cursor-pointer border-none shrink-0 select-none h-full hover:text-foreground px-2 rounded-md gap-1.5"
            data-seg-key="${escHtml(ctrl.stateKey)}" data-seg-val="${escHtml(val)}" data-event-id="${opt.eventId}">${escHtml(opt.label)}</button>`;
        })
        .join("");
      const helperRow = ctrl.id === "queued_messages"
        ? `<div class="px-3 pb-2 w-full" style="margin-top:-4px;box-sizing:border-box;">
             <span class="flex items-center gap-1 text-muted-foreground" style="font-size:12px;line-height:16px;">
               <span>Keyboard shortcuts</span>
               <span class="cursor-pointer inline-flex items-center hover:text-foreground" title="Press Enter to queue follow-up messages while the agent is running, or Ctrl+Enter to send immediately.">${svgIcon("info", 14, "w-3.5 h-3.5")}</span>
             </span>
           </div>`
        : "";
      if (helperRow) {
        return `
          <div class="w-full" style="border-bottom:1px solid var(--border);">
            <div class="csg-settings-row py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center" style="border-bottom:none;">
              <div class="min-w-0 flex-1 flex flex-col gap-0.5">
                <span ${lblId ? `id="${lblId}"` : ""} class="min-w-0 text-sm font-medium text-foreground" style="display:inline-block;">${ctrl.label}${designBadge}</span>
                ${ctrl.description ? `<span ${descId ? `id="${descId}"` : ""} class="text-sm text-muted-foreground whitespace-pre-wrap" style="display:inline-block;font-size:12px;">${ctrl.description}</span>` : ""}
              </div>
              <div role="group" data-orientation="horizontal" aria-orientation="horizontal" data-slot="toggle-group" class="csg-segmented inline-flex items-center rounded-lg border border-border bg-secondary/20 p-0.5 gap-0.5 select-none h-8">${btns}</div>
            </div>
            ${helperRow}
          </div>`;
      }
      return `
        <div class="csg-settings-row py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center">
          <div class="min-w-0 flex-1 flex flex-col gap-0.5">
            <span ${lblId ? `id="${lblId}"` : ""} class="min-w-0 text-sm font-medium text-foreground" style="display:inline-block;">${ctrl.label}${designBadge}</span>
            ${ctrl.description ? `<span ${descId ? `id="${descId}"` : ""} class="text-sm text-muted-foreground whitespace-pre-wrap" style="display:inline-block;font-size:12px;">${ctrl.description}</span>` : ""}
          </div>
          <div role="group" data-orientation="horizontal" aria-orientation="horizontal" data-slot="toggle-group" class="csg-segmented inline-flex items-center rounded-lg border border-border bg-secondary/20 p-0.5 gap-0.5 select-none h-8">${btns}</div>
        </div>`;
    }
    if (ctrl.kind === "switch") {
      const checked = Boolean(state[ctrl.stateKey]);
      const rowTid = formatRowTid(ctrl.rowTestid);
      return `
        <div class="csg-settings-row py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center"${rowTid}>
          <div class="min-w-0 flex-1 flex flex-col gap-0.5">
            <div class="text-sm font-medium text-foreground">${ctrl.label}${designBadge}</div>
            ${ctrl.description ? `<div class="text-sm text-muted-foreground whitespace-pre-wrap" style="font-size:12px;">${ctrl.description}</div>` : ""}
          </div>
          <button type="button" role="switch" aria-checked="${checked}" aria-label="${ctrl.label}"
            class="csg-switch relative inline-flex items-center rounded-full transition-colors duration-200 ease-in-out shrink-0 h-6 w-11 cursor-pointer" data-switch="${ctrl.stateKey}" data-event-id="${ctrl.eventId}">
            <span class="csg-switch-thumb inline-block rounded-full bg-white transition-transform duration-200 ease-in-out shadow-sm h-4 w-4"></span>
          </button>
        </div>`;
    }
    if (ctrl.kind === "select") {
      const cur = state[ctrl.stateKey];
      const optsHtml = ctrl.options
        .map((o) => `<option value="${escHtml(o)}" ${o === cur ? "selected" : ""}>${escHtml(o)}</option>`)
        .join("");
      const iconHtml = ctrl.showModelIcon
        ? `<span data-role="model-selector-icon"${formatRowTid("model-selector-icon")} style="display:inline-flex;align-items:center;justify-content:center;width:14px;height:14px;flex-shrink:0;color:var(--primary);">${svgIcon("models", 14)}</span>`
        : "";
      const rowTid = formatRowTid(ctrl.rowTestid);
      return `
        <div class="csg-settings-row"${rowTid}>
          <div>
            <div style="font-size:13px;font-weight:500;">${ctrl.label}${designBadge}</div>
            ${ctrl.description ? `<div style="font-size:12px;color:var(--muted-foreground);margin-top:2px;">${ctrl.description}</div>` : ""}
          </div>
          <div style="display:inline-flex;align-items:center;gap:4px;">
            ${iconHtml}
            <span class="csg-select-wrap">
              <select class="csg-select-pill" aria-label="${ctrl.label}" data-select-key="${ctrl.stateKey}" data-event-id="${ctrl.eventId}">
                ${optsHtml}
              </select>
              ${svgIcon("chevron_down", 12, "csg-select-chevron")}
            </span>
          </div>
        </div>`;
    }
    if (ctrl.kind === "slider") {
      const val = state[ctrl.stateKey];
      return `
        <div class="csg-settings-row">
          <div>
            <div style="font-size:13px;font-weight:500;">${ctrl.label}</div>
            <div style="font-size:12px;color:var(--muted-foreground);margin-top:2px;">${ctrl.description}</div>
          </div>
          <div style="display:flex;align-items:center;gap:10px;">
            <input type="range" min="${ctrl.min}" max="${ctrl.max}" value="${val}" aria-label="${escHtml(ctrl.ariaLabel || ctrl.label)}"
              data-slider-key="${ctrl.stateKey}" data-event-id="${ctrl.eventId}"
              class="appearance-none cursor-pointer max-w-[120px] h-1.5 rounded-full outline-none"
              style="width:120px;background:linear-gradient(to right, var(--primary) ${val}%, var(--sidebar-secondary) ${val}%);" />
            <span class="text-sm w-8 font-medium text-right">${val}%</span>
          </div>
        </div>`;
    }
    if (ctrl.kind === "color") {
      const raw = String(state[ctrl.stateKey] || "").trim();
      const safeHex = /^#[0-9a-fA-F]{6}$/.test(raw) ? raw : "#000000";
      return `
        <div class="csg-settings-row">
          <div style="font-size:13px;font-weight:500;">${escHtml(ctrl.label)}</div>
          <div style="display:flex;align-items:center;gap:6px;">
            <span style="display:inline-block;width:16px;height:16px;border-radius:4px;background:${safeHex};border:1px solid var(--card-border);"></span>
            <input type="text" value="${escHtml(raw)}" aria-label="${escHtml(ctrl.label)}" class="csg-select-pill" style="width:92px;font-family:monospace;"
              data-color-key="${escHtml(ctrl.stateKey)}" data-event-id="${ctrl.eventId}" />
          </div>
        </div>`;
    }
    if (ctrl.kind === "button") {
      const rowTid = formatRowTid(ctrl.rowTestid);
      return `
        <div class="csg-settings-row"${rowTid}>
          <div>
            <div style="font-size:13px;font-weight:500;">
              ${ctrl.label}
              ${ctrl.badge ? `<span${formatRowTid("settings-row-badge")} class="ml-1.5 inline-flex items-center text-[10px] font-semibold leading-none bg-secondary text-secondary-foreground px-1.5 py-0.5 rounded-full select-none border border-border">${ctrl.badge}</span>` : ""}
              ${designBadge}
            </div>
            <div style="font-size:12px;color:var(--muted-foreground);margin-top:2px;">${ctrl.description}</div>
          </div>
          <button type="button" class="csg-select-pill whitespace-nowrap shrink-0" style="white-space:nowrap;flex-shrink:0;" ${ctrl.testid ? `data-role="${ctrl.testid}"` : ""} data-btn-event="${ctrl.eventId}">${ctrl.buttonLabel}</button>
        </div>`;
    }
    if (ctrl.kind === "shortcut") {
      const keys = ctrl.keys
        .map((k) => `<kbd class="csg-kbd-chip">${escHtml(k)}</kbd>`)
        .join(' <span style="color:var(--muted-foreground);font-size:11px;">+</span> ');
      return `
        <div class="csg-settings-row">
          <span style="font-size:13px;">${escHtml(ctrl.label)}</span>
          <div style="display:flex;align-items:center;gap:4px;">${keys}</div>
        </div>`;
    }
    return "";
  }

  function compileEffectivePrompt() {
    const provKey = state.promptsProviderOverride;
    if (provKey && provKey !== "global") {
      const ov = state.promptsPerProviderOverrides[provKey];
      if (typeof ov === "string" && ov.trim().length > 0) return ov;
    }
    if (state.promptsCustomOverride && state.promptsCustomOverride.trim().length > 0) {
      return state.promptsAppend && state.promptsAppend.trim().length > 0
        ? `${state.promptsCustomOverride.trim()}\n\n${state.promptsAppend.trim()}`
        : state.promptsCustomOverride.trim();
    }
    const parts = [];
    for (const sec of state.promptsSections) {
      if (!sec.enabled) continue;
      const body = String(sec.content || "").trim();
      if (!body) continue;
      parts.push(`<${sec.id}>\n${body}\n</${sec.id}>`);
    }
    if (state.promptsAppend && state.promptsAppend.trim().length > 0) {
      parts.push(state.promptsAppend.trim());
    }
    return parts.join("\n\n");
  }

  function applyLivePromptsPayload(data) {
    if (!data || typeof data !== "object") return;
    if (typeof data.active_preset === "string" && data.active_preset) {
      state.promptsActivePreset = data.active_preset;
    }
    if (typeof data.custom_system_prompt === "string") {
      state.promptsCustomOverride = data.custom_system_prompt;
    }
    if (typeof data.append_prompt === "string") {
      state.promptsAppend = data.append_prompt;
    }
    if (data.per_provider_overrides && typeof data.per_provider_overrides === "object") {
      state.promptsPerProviderOverrides = { ...data.per_provider_overrides };
    }
    if (typeof data.effective_preview === "string") {
      state.promptsEffectivePreview = data.effective_preview;
    }
    if (Array.isArray(data.sections) && data.sections.length > 0) {
      const byId = new Map(data.sections.map((s) => [String(s.id || s.key || ""), s]));
      state.promptsSections = SETTINGS_PROMPT_SECTIONS_DEFAULT.map((def) => {
        const hit = byId.get(def.id);
        if (!hit) return { ...def };
        return {
          id: def.id,
          label: hit.label || def.label,
          enabled: hit.enabled !== undefined ? Boolean(hit.enabled) : def.enabled,
          content: typeof hit.content === "string" ? hit.content : (typeof hit.text === "string" ? hit.text : def.content),
        };
      });
    } else if (data.sections && typeof data.sections === "object") {
      state.promptsSections = SETTINGS_PROMPT_SECTIONS_DEFAULT.map((def) => {
        const hit = data.sections[def.id];
        if (!hit) return { ...def };
        if (typeof hit === "string") return { ...def, content: hit };
        return {
          id: def.id,
          label: hit.label || def.label,
          enabled: hit.enabled !== undefined ? Boolean(hit.enabled) : def.enabled,
          content: typeof hit.content === "string" ? hit.content : (typeof hit.text === "string" ? hit.text : def.content),
        };
      });
    }
  }

  async function fetchLivePrompts(force = false) {
    if ((!force && state.promptsLoaded) || typeof fetch !== "function" || opts.disableFetch) return;
    state.promptsLoaded = true;
    state.promptsLoading = true;
    if (state.open && state.activeTab === "prompts") render();
    try {
      const resp = await fetch("/api/prompts", { credentials: "same-origin", headers: { Accept: "application/json" } }).catch(() => null);
      if (resp && resp.ok) {
        const data = await resp.json();
        applyLivePromptsPayload(data);
      }
    } catch {}
    state.promptsLoading = false;
    if (state.open && state.activeTab === "prompts") render();
  }

  async function saveLivePrompts() {
    if (typeof fetch !== "function" || opts.disableFetch) return;
    state.promptsSaving = true;
    if (state.open && state.activeTab === "prompts") render();
    try {
      const sectionsObj = {};
      for (const s of state.promptsSections) {
        sectionsObj[s.id] = { enabled: Boolean(s.enabled), content: String(s.content || "") };
      }
      const payload = {
        active_preset: state.promptsActivePreset,
        sections: state.promptsSections.map((s) => ({
          id: s.id,
          label: s.label,
          enabled: Boolean(s.enabled),
          content: String(s.content || ""),
        })),
        sections_map: sectionsObj,
        custom_system_prompt: state.promptsCustomOverride,
        append_prompt: state.promptsAppend,
        per_provider_overrides: state.promptsPerProviderOverrides,
      };
      const resp = await fetch("/api/prompts", {
        method: "PUT",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(payload),
      });
      if (resp.ok) {
        const data = await resp.json().catch(() => null);
        if (data) applyLivePromptsPayload(data);
        showSettingsToast("System prompts saved", "success");
      } else {
        showSettingsToast(`Failed to save system prompts (HTTP ${resp.status})`, "error");
      }
    } catch {
      showSettingsToast("Failed to save system prompts", "error");
    }
    state.promptsSaving = false;
    if (state.open && state.activeTab === "prompts") render();
  }

  async function resetLivePrompts(sectionId) {
    if (typeof fetch !== "function" || opts.disableFetch) {
      if (sectionId) {
        const def = SETTINGS_PROMPT_SECTIONS_DEFAULT.find((s) => s.id === sectionId);
        const cur = state.promptsSections.find((s) => s.id === sectionId);
        if (def && cur) { cur.enabled = def.enabled; cur.content = def.content; }
      } else {
        state.promptsActivePreset = "antigravity-gemini";
        state.promptsSections = SETTINGS_PROMPT_SECTIONS_DEFAULT.map((s) => ({ ...s }));
        state.promptsCustomOverride = "";
        state.promptsAppend = "";
        state.promptsPerProviderOverrides = {};
      }
      if (state.open && state.activeTab === "prompts") render();
      return;
    }
    try {
      const body = sectionId ? { section: sectionId } : { all: true };
      const resp = await fetch("/api/prompts/reset", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(body),
      });
      if (resp.ok) {
        const data = await resp.json().catch(() => null);
        if (data && (data.sections || data.active_preset)) {
          applyLivePromptsPayload(data);
        } else {
          await fetchLivePrompts(true);
        }
        showSettingsToast(sectionId ? `Reset ${sectionId} section to built-in default` : "Reset all system prompts to built-in Gemini default", "success");
      } else {
        showSettingsToast(`Failed to reset prompts (HTTP ${resp.status})`, "error");
      }
    } catch {
      showSettingsToast("Failed to reset system prompts", "error");
    }
    if (state.open && state.activeTab === "prompts") render();
  }

  function renderPromptsPane(pane) {
    if (!state.promptsLoaded && !opts.disableFetch) {
      fetchLivePrompts(false);
    }
    const presetOpts = SETTINGS_PROMPT_PRESETS.map(
      (p) => `<option value="${escHtml(p.id)}" ${p.id === state.promptsActivePreset ? "selected" : ""}>${escHtml(p.label)}</option>`
    ).join("");
    const providerOpts = [
      `<option value="global" ${state.promptsProviderOverride === "global" ? "selected" : ""}>Global (All Providers)</option>`,
      ...state.providersList.map(
        (p) => `<option value="${escHtml(p.slug)}" ${p.slug === state.promptsProviderOverride ? "selected" : ""}>${escHtml(p.display_name)}</option>`
      ),
    ].join("");
    const sectionCardsHtml = state.promptsSections.map((sec) => {
      const counter = formatCharTokenCount(sec.content);
      return `
        <div class="csg-settings-row" style="flex-direction:column;align-items:stretch;gap:8px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
            <div style="display:flex;align-items:center;gap:8px;min-width:0;">
              <span class="text-sm font-medium text-foreground">${escHtml(sec.label)}</span>
              <span class="text-xs text-muted-foreground" data-prompt-sec-count="${escHtml(sec.id)}">${escHtml(counter)}</span>
            </div>
            <div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">
              <button type="button" class="csg-select-pill whitespace-nowrap shrink-0" data-prompt-reset-sec="${escHtml(sec.id)}">Reset Section</button>
              <button type="button" role="switch" aria-checked="${Boolean(sec.enabled)}" aria-label="Toggle ${escHtml(sec.label)} section"
                class="csg-switch relative inline-flex items-center rounded-full transition-colors duration-200 ease-in-out shrink-0 h-6 w-11 cursor-pointer"
                data-prompt-sec-toggle="${escHtml(sec.id)}">
                <span class="csg-switch-thumb inline-block rounded-full bg-white transition-transform duration-200 ease-in-out shadow-sm h-4 w-4"></span>
              </button>
            </div>
          </div>
          <textarea class="csg-settings-textarea" rows="3" aria-label="${escHtml(sec.label)} prompt content"
            data-prompt-sec-input="${escHtml(sec.id)}">${escHtml(sec.content)}</textarea>
        </div>`;
    }).join("");
    const activeProviderOverrideText = state.promptsProviderOverride !== "global"
      ? String(state.promptsPerProviderOverrides[state.promptsProviderOverride] || "")
      : "";
    const compiledText = compileEffectivePrompt();
    const compiledCount = formatCharTokenCount(compiledText);
    return `
      <div data-role="settings-fullscreen-breadcrumbs" style="display:none;">Settings / ${escHtml(pane.title)}</div>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:4px;">
        <h2 id="csg-pane-title" data-role="settings-title-bar-text" class="m-0 text-xl text-foreground" style="font-size:20px;font-weight:450;line-height:28px;letter-spacing:-0.3px;">${escHtml(pane.title)}</h2>
        <div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">
          <button type="button" class="csg-select-pill whitespace-nowrap shrink-0" data-prompt-reset-all="1">Reset All to Built-in Gemini Default</button>
          <button type="button" class="csg-select-pill whitespace-nowrap shrink-0" style="background:var(--primary);color:var(--primary-foreground);" data-prompt-save="1">${state.promptsSaving ? "Saving..." : "Save Prompts"}</button>
        </div>
      </div>
      <div id="csg-pane-subtitle" style="font-size:14px;line-height:20px;color:var(--muted-foreground);margin-bottom:24px;">${escHtml(pane.subtitle)}</div>

      <div style="margin-bottom:24px;">
        <h3 style="display:inline-block;font-size:14px;font-weight:450;line-height:20px;letter-spacing:-0.112px;margin:0 0 8px 0;">Preset &amp; Scope</h3>
        <div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden">
          <div class="csg-settings-row">
            <div>
              <div class="text-sm font-medium text-foreground">Prompt Preset</div>
              <div class="text-xs text-muted-foreground">Select the base system prompt profile.</div>
            </div>
            <span class="csg-select-wrap">
              <select class="csg-select-pill" aria-label="Prompt Preset" data-prompt-preset="1">${presetOpts}</select>
              ${svgIcon("chevron_down", 12, "csg-select-chevron")}
            </span>
          </div>
          <div class="csg-settings-row">
            <div>
              <div class="text-sm font-medium text-foreground">Per-Provider Override</div>
              <div class="text-xs text-muted-foreground">Inspect or override the system prompt for a specific provider.</div>
            </div>
            <span class="csg-select-wrap">
              <select class="csg-select-pill" aria-label="Per-Provider Override" data-prompt-provider-select="1">${providerOpts}</select>
              ${svgIcon("chevron_down", 12, "csg-select-chevron")}
            </span>
          </div>
          ${state.promptsProviderOverride !== "global" ? `
          <div class="csg-settings-row" style="flex-direction:column;align-items:stretch;gap:6px;">
            <div style="display:flex;align-items:center;justify-content:space-between;">
              <span class="text-sm font-medium text-foreground">Provider Override (${escHtml(state.promptsProviderOverride)})</span>
              <span class="text-xs text-muted-foreground" data-prompt-provider-count="1">${escHtml(formatCharTokenCount(activeProviderOverrideText))}</span>
            </div>
            <textarea class="csg-settings-textarea" rows="3" placeholder="Leave empty to inherit global sections..."
              aria-label="Provider specific prompt override" data-prompt-provider-text="1">${escHtml(activeProviderOverrideText)}</textarea>
          </div>` : ""}
        </div>
      </div>

      <div style="margin-bottom:24px;">
        <h3 style="display:inline-block;font-size:14px;font-weight:450;line-height:20px;letter-spacing:-0.112px;margin:0 0 8px 0;">Built-in Gemini Prompt Sections</h3>
        <div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden">
          ${sectionCardsHtml}
        </div>
      </div>

      <div style="margin-bottom:24px;">
        <h3 style="display:inline-block;font-size:14px;font-weight:450;line-height:20px;letter-spacing:-0.112px;margin:0 0 8px 0;">Custom Override / Append</h3>
        <div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden">
          <div class="csg-settings-row" style="flex-direction:column;align-items:stretch;gap:6px;">
            <div style="display:flex;align-items:center;justify-content:space-between;">
              <span class="text-sm font-medium text-foreground">Custom Full System Prompt Override</span>
              <span class="text-xs text-muted-foreground" data-prompt-custom-count="1">${escHtml(formatCharTokenCount(state.promptsCustomOverride))}</span>
            </div>
            <textarea class="csg-settings-textarea" rows="3" placeholder="Optional full replacement for all built-in sections..."
              aria-label="Custom Override" data-prompt-custom="1">${escHtml(state.promptsCustomOverride)}</textarea>
          </div>
          <div class="csg-settings-row" style="flex-direction:column;align-items:stretch;gap:6px;">
            <div style="display:flex;align-items:center;justify-content:space-between;">
              <span class="text-sm font-medium text-foreground">Append Instructions</span>
              <span class="text-xs text-muted-foreground" data-prompt-append-count="1">${escHtml(formatCharTokenCount(state.promptsAppend))}</span>
            </div>
            <textarea class="csg-settings-textarea" rows="3" placeholder="Appended to the end of the compiled system prompt..."
              aria-label="Append Instructions" data-prompt-append="1">${escHtml(state.promptsAppend)}</textarea>
          </div>
        </div>
      </div>

      <div style="margin-bottom:24px;">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
          <h3 style="display:inline-block;font-size:14px;font-weight:450;line-height:20px;letter-spacing:-0.112px;margin:0;">Compiled System Prompt Preview</h3>
          <div style="display:flex;align-items:center;gap:8px;">
            <span class="text-xs text-muted-foreground" data-prompt-preview-count="1">${escHtml(compiledCount)}</span>
            <button type="button" class="csg-select-pill whitespace-nowrap shrink-0" data-prompt-preview-toggle="1">${state.promptsPreviewOpen ? "Hide Preview" : "Show Preview"}</button>
          </div>
        </div>
        ${state.promptsPreviewOpen ? `
        <div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden">
          <pre data-prompt-preview-body="1" style="margin:0;white-space:pre-wrap;word-break:break-word;font-family:'Google Sans Code', ui-monospace, monospace;font-size:12px;line-height:18px;color:var(--secondary-foreground);max-height:320px;overflow-y:auto;">${escHtml(compiledText || "(Empty system prompt)")}</pre>
        </div>` : ""}
      </div>
    `;
  }

  function applyLiveProvidersPayload(data) {
    const rawList = Array.isArray(data) ? data : (data && Array.isArray(data.providers) ? data.providers : null);
    if (!rawList || rawList.length === 0) return;
    const bySlug = new Map(rawList.map((p) => [String(p.slug || p.id || ""), p]));
    const merged = SETTINGS_PROVIDERS_DEFAULT.map((def) => {
      const hit = bySlug.get(def.slug);
      if (!hit) return { ...def };
      bySlug.delete(def.slug);
      return {
        ...def,
        ...hit,
        slug: def.slug,
        display_name: hit.display_name || def.display_name,
        default_base_url: hit.default_base_url || def.default_base_url,
        custom_base_url: typeof hit.custom_base_url === "string" ? hit.custom_base_url : (typeof hit.base_url === "string" ? hit.base_url : ""),
        auth_mode: hit.auth_mode || def.auth_mode,
        enabled: hit.enabled !== undefined ? Boolean(hit.enabled) : def.enabled,
        has_credentials: Boolean(hit.has_credentials),
        connected: Boolean(hit.connected),
      };
    });
    for (const extra of bySlug.values()) {
      if (extra && (extra.slug || extra.id)) {
        merged.push({
          slug: String(extra.slug || extra.id),
          display_name: String(extra.display_name || extra.slug || extra.id),
          wire: String(extra.wire || "openai"),
          auth_mode: String(extra.auth_mode || "auto"),
          default_base_url: String(extra.default_base_url || ""),
          custom_base_url: String(extra.custom_base_url || extra.base_url || ""),
          enabled: Boolean(extra.enabled),
          has_credentials: Boolean(extra.has_credentials),
          connected: Boolean(extra.connected),
          models: Array.isArray(extra.models) ? extra.models : [],
        });
      }
    }
    state.providersList = merged;
  }

  async function fetchLiveProviders(force = false) {
    if ((!force && state.providersLoaded) || typeof fetch !== "function" || opts.disableFetch) return;
    state.providersLoaded = true;
    state.providersLoading = true;
    if (state.open && state.activeTab === "providers") render();
    try {
      const resp = await fetch("/api/providers", { credentials: "same-origin", headers: { Accept: "application/json" } }).catch(() => null);
      if (resp && resp.ok) {
        const data = await resp.json();
        applyLiveProvidersPayload(data);
      }
    } catch {}
    state.providersLoading = false;
    if (state.open && state.activeTab === "providers") render();
  }

  async function saveProviderConfig(slug) {
    if (typeof fetch !== "function" || opts.disableFetch) return;
    const prov = state.providersList.find((p) => p.slug === slug);
    if (!prov) return;
    state.providerSavingSlug = slug;
    if (state.open && state.activeTab === "providers") render();
    try {
      const draftKey = String(state.providerDraftKeys[slug] || "").trim();
      const body = {
        enabled: Boolean(prov.enabled),
        base_url: String(prov.custom_base_url || "").trim(),
        auth_mode: String(prov.auth_mode || "auto"),
      };
      if (draftKey) body.api_key = draftKey;
      const resp = await fetch(`/api/providers/${encodeURIComponent(slug)}`, {
        method: "PUT",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(body),
      });
      if (resp.ok) {
        delete state.providerDraftKeys[slug];
        if (draftKey) prov.has_credentials = true;
        const data = await resp.json().catch(() => null);
        if (data && data.provider) applyLiveProvidersPayload([data.provider]);
        else await fetchLiveProviders(true);
        showSettingsToast(`Saved ${prov.display_name} provider settings`, "success");
      } else {
        showSettingsToast(`Failed to save ${prov.display_name} (HTTP ${resp.status})`, "error");
      }
    } catch {
      showSettingsToast(`Failed to save ${prov.display_name}`, "error");
    }
    state.providerSavingSlug = "";
    if (state.open && state.activeTab === "providers") render();
  }

  async function testProviderConnection(slug) {
    if (typeof fetch !== "function" || opts.disableFetch) return;
    const prov = state.providersList.find((p) => p.slug === slug);
    if (!prov) return;
    state.providerTestStatus[slug] = { testing: true, ok: null, text: "Testing..." };
    if (state.open && state.activeTab === "providers") render();
    try {
      const resp = await fetch(`/api/providers/${encodeURIComponent(slug)}/test`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({}),
      });
      const data = await resp.json().catch(() => ({}));
      const ms = Number.isFinite(Number(data.latency_ms)) ? `${Math.round(Number(data.latency_ms))}ms` : "";
      if (resp.ok && data.ok !== false) {
        const msg = `Connected${ms ? ` (${ms})` : ""}`;
        state.providerTestStatus[slug] = { testing: false, ok: true, text: msg };
        showSettingsToast(`${prov.display_name}: ${msg}`, "success");
      } else {
        const err = String(data.error || `HTTP ${resp.status}`);
        state.providerTestStatus[slug] = { testing: false, ok: false, text: `Failed: ${err}` };
        showSettingsToast(`${prov.display_name}: ${err}`, "error");
      }
    } catch {
      state.providerTestStatus[slug] = { testing: false, ok: false, text: "Connection check failed" };
      showSettingsToast(`${prov.display_name}: connection check failed`, "error");
    }
    if (state.open && state.activeTab === "providers") render();
  }

  function renderProvidersPane(pane) {
    if (!state.providersLoaded && !opts.disableFetch) {
      fetchLiveProviders(false);
    }
    const cardsHtml = state.providersList.map((p) => {
      const slug = escHtml(p.slug);
      const authMode = String(p.auth_mode || "auto").toLowerCase();
      let statusCode = "not_configured";
      let statusLabel = "Not Configured";
      if (p.connected || (p.has_credentials && authMode === "oauth")) {
        statusCode = "connected";
        statusLabel = "Connected";
      } else if (p.has_credentials) {
        statusCode = "key_set";
        statusLabel = "API Key Set";
      }
      const testInfo = state.providerTestStatus[p.slug];
      const testText = testInfo ? testInfo.text : "";
      const testColor = testInfo ? (testInfo.ok === true ? "var(--success, #7aae66)" : testInfo.ok === false ? "var(--error, #de5555)" : "var(--muted-foreground)") : "var(--muted-foreground)";
      const isSaving = state.providerSavingSlug === p.slug;
      return `
        <div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden" style="margin-bottom:14px;">
          <div class="csg-settings-row">
            <div style="display:flex;align-items:center;gap:8px;min-width:0;">
              <span class="text-sm font-medium text-foreground">${escHtml(p.display_name)}</span>
              <span class="csg-settings-status-pill" data-status="${statusCode}">${statusLabel}</span>
            </div>
            <button type="button" role="switch" aria-checked="${Boolean(p.enabled)}" aria-label="Enable ${escHtml(p.display_name)}"
              class="csg-switch relative inline-flex items-center rounded-full transition-colors duration-200 ease-in-out shrink-0 h-6 w-11 cursor-pointer"
              data-prov-toggle="${slug}">
              <span class="csg-switch-thumb inline-block rounded-full bg-white transition-transform duration-200 ease-in-out shadow-sm h-4 w-4"></span>
            </button>
          </div>
          <div class="csg-settings-row">
            <div style="min-width:110px;">
              <div class="text-xs font-medium text-foreground">Base URL</div>
              <div class="text-xs text-muted-foreground">Optional override</div>
            </div>
            <input type="url" class="csg-settings-input" style="max-width:340px;" placeholder="${escHtml(p.default_base_url || "https://...")}"
              value="${escHtml(p.custom_base_url || "")}" aria-label="${escHtml(p.display_name)} Base URL" data-prov-url="${slug}" />
          </div>
          <div class="csg-settings-row">
            <div>
              <div class="text-xs font-medium text-foreground">Auth Mode</div>
              <div class="text-xs text-muted-foreground">Auto, OAuth, or API Key</div>
            </div>
            <span class="csg-select-wrap">
              <select class="csg-select-pill" aria-label="${escHtml(p.display_name)} Auth Mode" data-prov-auth="${slug}">
                <option value="auto" ${authMode === "auto" ? "selected" : ""}>Auto</option>
                <option value="oauth" ${authMode === "oauth" ? "selected" : ""}>OAuth</option>
                <option value="api_key" ${authMode === "api_key" ? "selected" : ""}>API Key</option>
              </select>
              ${svgIcon("chevron_down", 12, "csg-select-chevron")}
            </span>
          </div>
          <div class="csg-settings-row">
            <div style="min-width:110px;">
              <div class="text-xs font-medium text-foreground">API Key</div>
              <div class="text-xs text-muted-foreground">Write-only (never shown)</div>
            </div>
            <input type="password" autocomplete="new-password" class="csg-settings-input" style="max-width:340px;"
              placeholder="${p.has_credentials ? "Key stored (enter new key to replace)" : "Enter API key..."}"
              value="" aria-label="${escHtml(p.display_name)} API Key" data-prov-key="${slug}" />
          </div>
          <div class="csg-settings-row">
            <div class="text-xs" style="color:${testColor};">${escHtml(testText || `Wire: ${p.wire || "openai"}`)}</div>
            <div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">
              <button type="button" class="csg-select-pill whitespace-nowrap shrink-0" data-prov-test="${slug}">${testInfo && testInfo.testing ? "Testing..." : "Test Connection"}</button>
              <button type="button" class="csg-select-pill whitespace-nowrap shrink-0" style="background:var(--primary);color:var(--primary-foreground);" data-prov-save="${slug}">${isSaving ? "Saving..." : "Save"}</button>
            </div>
          </div>
        </div>`;
    }).join("");

    return `
      <div data-role="settings-fullscreen-breadcrumbs" style="display:none;">Settings / ${escHtml(pane.title)}</div>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:4px;">
        <h2 id="csg-pane-title" data-role="settings-title-bar-text" class="m-0 text-xl text-foreground" style="font-size:20px;font-weight:450;line-height:28px;letter-spacing:-0.3px;">${escHtml(pane.title)}</h2>
        <button type="button" class="csg-select-pill whitespace-nowrap shrink-0" data-prov-refresh="1">${state.providersLoading ? "Refreshing..." : "Refresh"}</button>
      </div>
      <div id="csg-pane-subtitle" style="font-size:14px;line-height:20px;color:var(--muted-foreground);margin-bottom:24px;">${escHtml(pane.subtitle)}</div>
      ${cardsHtml}
    `;
  }

  function renderPaneContent(pane) {
    if (pane.slug === "appearance") {
      return renderAppearancePane(pane);
    }
    if (pane.slug === "usage") {
      return renderUsagePane(pane);
    }
    if (pane.slug === "environments") {
      if (!state.holywispEnvsLoaded) refreshHolywispEnvs();
      return renderEnvironmentsPane(pane);
    }
    if (pane.slug === "prompts") {
      return renderPromptsPane(pane);
    }
    if (pane.slug === "providers") {
      return renderProvidersPane(pane);
    }

    const q = state.searchQuery.trim().toLowerCase();
    const scq = state.shortcutQuery.trim().toLowerCase();
    const groupsHtml = pane.groups
      .map((grp) => {
        const controls = grp.controls.filter((c) => {
          if (pane.slug === "keyboard_shortcuts" && scq) {
            return c.label.toLowerCase().includes(scq);
          }
          if (!q) return true;
          return (
            c.label.toLowerCase().includes(q) ||
            (c.description || "").toLowerCase().includes(q)
          );
        });
        if (controls.length === 0) return "";
        const h3Id = grp.title === "Interface Layout" ? "csg-gen-sec-layout" : grp.title === "Input Box" ? "csg-gen-sec-input" : "";
        const wrapId = grp.title === "Interface Layout" ? "csg-gen-layout-group" : grp.title === "Input Box" ? "csg-gen-input-card" : "";
        const body =
          grp.layout === "radio-cards"
            ? `<div ${wrapId ? `id="${wrapId}"` : ""} role="radiogroup" aria-label="${grp.title}" class="flex flex-nowrap gap-3">${controls.map(renderControl).join("")}</div>`
            : grp.layout === "profile_identity"
            ? `<div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden">
                <div class="agy-ap-identity-row">
                  <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" style="display:none;" data-identity-file="1" />
                  <button type="button" class="agy-ap-identity-avatar-btn" title="Click or drop an image to update profile picture" aria-label="Change profile picture" data-identity-avatar-btn="1">
                    <img src="${escHtml(state.identityAvatarUrl || FALLBACK_AVATAR_URL)}" alt="Profile avatar" class="agy-ap-identity-avatar" width="52" height="52" />
                    <span class="agy-ap-identity-avatar-overlay">Edit</span>
                  </button>
                  <div class="agy-ap-identity-fields">
                    <div style="display:flex;align-items:center;gap:8px;">
                      <input type="text" class="csg-settings-input" placeholder="Display Name" value="${escHtml(state.identityDisplayName)}" aria-label="Display Name" data-identity-name="1" />
                      <button type="button" class="csg-select-pill whitespace-nowrap shrink-0" style="background:var(--primary);color:var(--primary-foreground);" data-identity-save="1">Save</button>
                    </div>
                    <div style="display:flex;align-items:center;gap:8px;">
                      <input type="text" class="csg-settings-input" placeholder="Plan Badge (optional)" value="${escHtml(state.identityPlanBadge)}" aria-label="Plan Badge" data-identity-badge="1" />
                      ${state.identityHasCustomAvatar ? `<button type="button" class="csg-select-pill whitespace-nowrap shrink-0" data-identity-clear-pfp="1">Clear PFP</button>` : ""}
                      <button type="button" class="csg-select-pill whitespace-nowrap shrink-0" data-identity-reset="1">Reset</button>
                    </div>
                  </div>
                </div>
                <div class="csg-settings-row" style="padding:8px 0 0 0;border-top:1px solid var(--border);border-bottom:none;">
                  <div>
                    <div class="text-sm font-medium text-foreground">Mask Native Identity</div>
                    <div class="text-xs text-muted-foreground">Replace native account name and avatar with your custom profile identity.</div>
                  </div>
                  <button type="button" role="switch" aria-checked="${Boolean(state.identityMaskNative)}" aria-label="Mask Native Identity"
                    class="csg-switch relative inline-flex items-center rounded-full transition-colors duration-200 ease-in-out shrink-0 h-6 w-11 cursor-pointer"
                    data-identity-mask="1">
                    <span class="csg-switch-thumb inline-block rounded-full bg-white transition-transform duration-200 ease-in-out shadow-sm h-4 w-4"></span>
                  </button>
                </div>
              </div>`
            : grp.layout === "sync_onboarding"
            ? `<div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden" style="padding:16px;">
                <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">
                  <div style="font-size:14px;font-weight:600;color:var(--foreground);">Encrypted Sync Chain</div>
                  <span class="inline-flex items-center text-[10px] font-semibold leading-none bg-secondary text-secondary-foreground px-1.5 py-0.5 rounded-full select-none border border-border">${escHtml(state.syncStatus)}</span>
                </div>
                <p style="font-size:12px;line-height:18px;color:var(--muted-foreground);margin:0 0 12px 0;">
                  Brave-style end-to-end encrypted sync keeps your devices aligned without storing plaintext keys on any server.
                </p>
                <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:14px;">
                  ${["Preferences", "Themes & Wallpapers", "Keyboard Shortcuts", "Workspaces", "Model Presets"].map((chip) => `<span class="inline-flex items-center text-[10px] font-semibold leading-none bg-secondary text-secondary-foreground px-2 py-1 rounded-full select-none border border-border">${chip}</span>`).join("")}
                </div>
                <div style="margin-bottom:14px;">
                  <button type="button" class="csg-select-pill" style="background:var(--primary);color:var(--primary-foreground);border-color:var(--primary);padding:4px 14px;" data-sync-action="start" data-btn-event="${SETTINGS_EVENT_IDS.SYNC_OPEN_QR}">Pair a New Device</button>
                </div>
                <div style="border-top:1px solid var(--border);padding-top:12px;">
                  <div style="font-size:12px;font-weight:600;color:var(--muted-foreground);margin-bottom:8px;text-transform:uppercase;letter-spacing:0.04em;">Synced Devices</div>
                  <div class="csg-synced-devices">
                    ${state.syncedDevices.map((d) => `
                      <div class="csg-synced-device-row">
                        <div>
                          <div style="font-size:13px;font-weight:500;color:var(--foreground);">${escHtml(d.name)} <span style="font-size:11px;color:var(--muted-foreground);font-weight:400;">(${escHtml(d.platform)})</span></div>
                          <div style="font-size:11px;color:var(--muted-foreground);">${escHtml(d.lastSeen)}</div>
                        </div>
                        <div style="display:flex;align-items:center;gap:8px;">
                          <span class="inline-block h-2 w-2 rounded-full ${d.active ? "bg-green-500" : "bg-muted-foreground"}"></span>
                          <button type="button" class="csg-device-unlink-btn" data-unlink-device="${escHtml(d.id)}" aria-label="Unlink ${escHtml(d.name)}">Unlink</button>
                        </div>
                      </div>`).join("")}
                  </div>
                </div>
              </div>
              <hr class="csg-settings-section-divider" />`
            : `<div ${wrapId ? `id="${wrapId}"` : ""} class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">${controls.map(renderControl).join("")}</div>`;
        const learnMoreHtml = grp.learnMoreUrl
          ? ` <a href="${escHtml(grp.learnMoreUrl)}" target="_blank" rel="noopener noreferrer" style="color:var(--link, #ea7873);text-decoration:none;">Learn more.</a>`
          : "";
        return `
          <div style="margin-bottom:24px;">
            <h3 ${h3Id ? `id="${h3Id}"` : ""} style="display:inline-block;font-size:14px;font-weight:450;line-height:20px;letter-spacing:-0.112px;margin:0 0 8px 0;">${grp.title}</h3>
            ${grp.description ? `<div style="font-size:12px;color:var(--muted-foreground);margin-bottom:10px;">${grp.description}${learnMoreHtml}</div>` : ""}
            ${body}
          </div>`;
      })
      .join("");

    const shortcutSearch =
      pane.slug === "keyboard_shortcuts"
        ? `<div class="agy-field relative flex items-center rounded-full border border-border" style="height:32px;margin-bottom:18px;border-radius:9999px;background:color-mix(in srgb, var(--agy-theme-sidebar, var(--sidebar-muted)) 58%, transparent);border-color:var(--agy-theme-border, var(--border));box-sizing:border-box;">
            ${svgIcon("search", 16, "absolute left-2.5 text-muted-foreground pointer-events-none")}
            <input type="text" aria-label="Search shortcuts" placeholder="Search shortcuts..." value="${escHtml(state.shortcutQuery)}"
              data-shortcut-search="true" class="w-full h-full bg-transparent outline-none no-focus-ring text-foreground placeholder:text-placeholder"
              style="height:30px;padding:0 12px 0 32px;font-size:13px;color:var(--foreground);box-sizing:border-box;" />
          </div>`
        : "";

    return `
      <div data-role="settings-fullscreen-breadcrumbs" style="display:none;">Settings / ${pane.title}</div>
      <h2 id="csg-pane-title" data-role="settings-title-bar-text" class="m-0 text-xl text-foreground" style="font-size:20px;font-weight:450;line-height:28px;letter-spacing:-0.3px;margin:0 0 4px 0;">
        ${pane.title}
      </h2>
      <div id="csg-pane-subtitle" style="font-size:14px;line-height:20px;color:var(--muted-foreground);margin-bottom:24px;">${pane.subtitle}</div>
      ${shortcutSearch}
      ${groupsHtml || '<div data-role="settings-search-empty" style="font-size:13px;color:var(--muted-foreground);">No matching settings in this pane.</div>'}
      <div aria-live="polite" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0);">${pane.title} settings loaded</div>
    `;
  }

  function renderSidebar() {
    const q = state.searchQuery.trim().toLowerCase();
    const secHtml = SETTINGS_SECTIONS.map((sec, secIdx) => {
      const hdrPad = secIdx === 0 ? "padding:4px 16px 2px 16px;" : "padding:16px 16px 2px 16px;";
      if (sec.id === "projects") {
        const projList = Array.isArray(state.projects) ? state.projects : [];
        const items = projList.length > 0
          ? projList.map(
            (p) => {
              const sel = state.selectedProject === p.slug;
              const slugLower = p.slug.toLowerCase();
              const isCaptured = slugLower === "cantseegravity" || slugLower === "vibeos" || slugLower === "holywisp";
              return `
          <div class="relative group/nav-item mx-2">
            <button type="button" class="csg-settings-nav-row" data-project-row="${escHtml(p.slug)}" data-role="settings-nav-item-${escHtml(p.label)}" aria-selected="${sel ? "true" : "false"}">
              ${svgIcon("folder", 16, "shrink-0")}
              <span ${isCaptured ? `id="csg-proj-${escHtml(slugLower)}"` : ""} class="truncate flex-1">${escHtml(p.label)}</span>
            </button>
          </div>`;
            }
          ).join("")
          : `<div style="padding:4px 16px;font-size:12px;color:var(--muted-foreground);">No projects found</div>`;
        return `
          <div style="${hdrPad}"><h2 id="csg-sec-projects" class="m-0 uppercase text-muted-foreground select-none" style="font-size:11px;font-weight:550;line-height:16px;letter-spacing:-0.165px;">${sec.label}</h2></div>
          <div class="flex flex-col" style="gap:2px;">${items}</div>
          <button type="button" id="csg-proj-show-all" class="text-muted-foreground hover:text-foreground cursor-pointer border-none text-left" style="background:transparent;font-size:12px;line-height:16px;height:24px;margin:0 16px;padding:4px 0;">Show All</button>
        `;
      }

      const panes = SETTINGS_PANES.filter((p) => p.section === sec.id).filter((p) => {
        if (!q) return true;
        if (p.label.toLowerCase().includes(q) || p.subtitle.toLowerCase().includes(q)) return true;
        return p.groups.some((g) => g.controls.some((c) => c.label.toLowerCase().includes(q)));
      });
      if (panes.length === 0) return "";

      const tabDomId = (slug) => {
        if (slug === "keyboard_shortcuts") return "csg-tab-shortcuts";
        if (slug === "sync_chain") return "csg-tab-sync";
        if (slug === "accounts" || slug === "mods" || slug === "multimonitor" || slug === "cos" || slug === "environments" || slug === "prompts" || slug === "providers") return "";
        return `csg-tab-${slug}`;
      };
      const secDomId = sec.id === "not_in_project" ? "csg-sec-not-in-project" : (sec.id === "system" ? "" : `csg-sec-${sec.id}`);

      const items = panes
        .map((p) => {
          const active = p.slug === state.activeTab;
          const tid = tabDomId(p.slug);
          return `
            <div class="relative group/nav-item mx-2">
              <button type="button" ${tid ? `id="${tid}"` : ""} data-csg-action="settings.tab.${p.slug}" data-role="settings-nav-item-${p.label}" data-tab="${p.slug}" data-event-id="${p.eventId}"
                aria-current="${active ? "page" : "false"}"
                class="flex items-center gap-1.5 w-full px-2 py-1 rounded-lg cursor-pointer border-none text-left transition-all outline-none ${active ? "bg-sidebar-secondary" : "hover:bg-sidebar-muted"}"
                style="background:${active ? "var(--secondary, #262629)" : "transparent"};color:${active ? "var(--foreground)" : "var(--secondary-foreground)"};font-size:14px;font-weight:350;">
                ${svgIcon(p.icon, 16)}
                <span class="truncate flex-1">${p.label}</span>
              </button>
            </div>`;
        })
        .join("");

      return `
        <div style="${hdrPad}"><h2 ${secDomId ? `id="${secDomId}"` : ""} class="m-0 uppercase text-muted-foreground select-none" style="font-size:11px;font-weight:550;line-height:16px;letter-spacing:-0.165px;">${sec.label}</h2></div>
        <div class="flex flex-col" style="gap:2px;">${items}</div>
      `;
    }).join("");

    const primary = state.usage.primary;
    return `
      <aside id="csg-settings-sidebar" class="csg-settings-sidebar-col settings-sidebar" data-role="settings-sidebar">
        <div class="csg-settings-sidebar-scroll">
          <div class="sticky top-0" style="padding:12px 8px 4px 8px;background:color-mix(in srgb, var(--agy-theme-sidebar, var(--sidebar, #0a0a0c)) 68%, transparent);z-index:6;box-sizing:border-box;">
            <div class="agy-field relative flex items-center rounded-lg bg-sidebar-muted border border-border" style="height:32px;border-radius:8px;background:color-mix(in srgb, var(--agy-theme-sidebar, var(--sidebar-muted)) 58%, transparent);border-color:var(--agy-theme-border, var(--border));box-sizing:border-box;">
              ${svgIcon("search", 16, "absolute left-2 text-muted-foreground pointer-events-none")}
              <input type="text" id="csg-settings-search" data-csg-action="settings.search" role="combobox" aria-label="Search settings" data-role="settings-search-input"
                placeholder="Search settings" value="${escHtml(state.searchQuery)}"
                class="w-full h-full bg-transparent outline-none no-focus-ring text-foreground placeholder:text-placeholder"
                style="height:30px;padding:0 28px;font-size:12px;color:var(--foreground);box-sizing:border-box;" />
            </div>
          </div>
          ${secHtml}
        </div>
        <div style="margin-top:auto;flex-shrink:0;padding:0;">
          <div style="padding:0 8px 12px 8px;">
            <button type="button" id="csg-btn-feedback" data-csg-action="settings.feedback" data-btn-event="${SETTINGS_EVENT_IDS.FEEDBACK}"
              class="flex items-center w-full rounded-lg cursor-pointer border-none text-left"
              style="height:28px;padding:4px 8px;gap:6px;background:transparent;color:var(--secondary-foreground);font-size:14px;line-height:20px;box-sizing:border-box;">
              ${svgIcon("conversations", 16)}
              <span>Give Feedback</span>
            </button>
          </div>
          <div style="padding:8px;border-top:1px solid var(--border);">
            <button type="button" id="csg-btn-account" data-csg-action="settings.account_footer" data-role="settings-nav-item-Account" data-btn-event="${SETTINGS_EVENT_IDS.ACCOUNT_FOOTER}"
              class="flex items-center w-full rounded-lg cursor-pointer border-none text-left"
              style="height:48px;min-height:48px;padding:6px 8px;gap:8px;background:transparent;color:var(--foreground);box-sizing:border-box;">
              ${(state.identityAvatarUrl || FALLBACK_AVATAR_URL)
                ? `<img src="${escHtml(state.identityAvatarUrl || FALLBACK_AVATAR_URL)}" alt="${escHtml(state.identityDisplayName || (primary && primary.displayName) || "Account")}" class="csg-settings-avatar-img" width="28" height="28" />`
                : `<span class="csg-settings-avatar-img inline-flex items-center justify-center rounded-full bg-secondary text-foreground" style="width:28px;height:28px;font-size:12px;font-weight:500;">?</span>`}
              <span style="display:flex;flex-direction:column;min-width:0;">
                <span class="truncate" style="font-size:13px;font-weight:500;">${escHtml(state.identityMaskNative && state.identityDisplayName ? state.identityDisplayName : ((primary && primary.displayName) || "Account"))}</span>
                <span class="truncate" style="font-size:11px;color:var(--muted-foreground);">${escHtml((primary && primary.email) || "")}</span>
              </span>
            </button>
          </div>
        </div>
      </aside>
    `;
  }

  function applyLiveShellTestids() {
    if (typeof window === "undefined" || !rootEl) return;
    const isStandalone = /\/web\/ui\/settings\/index\.html/i.test(window.location.pathname || "");
    if (isStandalone) return;
    const tidAttr = "data-" + "testid";
    const setTid = (sel, val) => {
      const el = rootEl.querySelector(sel);
      if (el) el.setAttribute(tidAttr, val);
    };
    setTid("#csg-settings-sidebar", "settings-sidebar");
    setTid("#csg-settings-search", "settings-search-input");
    setTid("#csg-settings-content", "settings-main-scroller");
    setTid("#csg-tab-general", "settings-nav-item-General");
    setTid("#csg-tab-appearance", "settings-nav-item-Appearance");
    setTid("#csg-tab-voice", "settings-nav-item-Voice");
    setTid("#csg-tab-shortcuts", "settings-nav-item-Shortcuts");
    setTid("#csg-tab-notifications", "settings-nav-item-Notifications");
    setTid("#csg-tab-models", "settings-nav-item-Models");
    setTid("#csg-tab-usage", "settings-nav-item-Usage");
    setTid("#csg-tab-permissions", "settings-nav-item-Permissions");
    setTid("#csg-tab-browser", "settings-nav-item-Browser");
    setTid("#csg-tab-conversations", "settings-nav-item-Conversations");
    setTid("#csg-btn-feedback", "settings-nav-item-Provide Feedback");
    setTid("#csg-btn-account", "settings-nav-item-Account");
    setTid("#csg-gen-layout-kw", "mode-option-non-technical");
    setTid("#csg-gen-layout-swe", "mode-option-developer");
    setTid('[data-role="settings-account-refresh-button"]', "settings-account-refresh-button");
    setTid('[data-role="models-quota-section"]', "models-quota-section");
    rootEl.querySelectorAll('circle[stroke-dasharray="81.68140899333463"]').forEach((c) => {
      c.setAttribute(tidAttr, "quota-progress-circle");
    });
    rootEl.querySelectorAll("button[data-project-row]").forEach((btn) => {
      const lbl = btn.getAttribute("data-project-row");
      if (lbl) btn.setAttribute(tidAttr, "settings-nav-item-" + lbl);
    });
    const sidebar = rootEl.querySelector("#csg-settings-sidebar");
    if (sidebar && !sidebar.querySelector(`[${tidAttr}="settings-search-results"]`)) {
      const ul = document.createElement("ul");
      ul.setAttribute("role", "listbox");
      ul.setAttribute("aria-label", "Settings search results");
      ul.setAttribute(tidAttr, "settings-search-results");
      ul.hidden = true;
      ul.className = "m-0 p-0 list-none flex flex-col gap-0.5";
      const searchEl = sidebar.querySelector("#csg-settings-search");
      if (searchEl && searchEl.parentElement && searchEl.parentElement.parentElement) {
        searchEl.parentElement.parentElement.appendChild(ul);
      } else {
        sidebar.appendChild(ul);
      }
    }
  }

  function getFocusableInDialog() {
    const dlg = rootEl.querySelector("#csg-settings-dialog");
    if (!dlg) return [];
    const sel = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    return Array.from(dlg.querySelectorAll(sel)).filter((el) => {
      if (el.offsetParent === null && el !== document.activeElement) return false;
      const st = typeof getComputedStyle === "function" ? getComputedStyle(el) : null;
      return !st || (st.display !== "none" && st.visibility !== "hidden");
    });
  }

  function closeModal() {
    if (!state.open) return;
    state.open = false;
    emit(SETTINGS_EVENT_IDS.CLOSE);
    render();
    if (lastFocusedBeforeOpen && lastFocusedBeforeOpen.isConnected && typeof lastFocusedBeforeOpen.focus === "function") {
      try { lastFocusedBeforeOpen.focus(); } catch {}
    }
    lastFocusedBeforeOpen = null;
  }

  function openLiveModelPicker(anchorEl) {
    if (typeof window === "undefined") return;
    const openNow = () => {
      if (window.CSGModelPop && typeof window.CSGModelPop.openLivePicker === "function") {
        window.CSGModelPop.openLivePicker(anchorEl || null);
        return true;
      }
      return false;
    };
    if (openNow()) return;
    import("/ui/modelpop/modelpop.js")
      .then(() => {
        if (!openNow()) {
          window.dispatchEvent(new CustomEvent("csg:settings:models-sync", { detail: { action: "open-popup" } }));
        }
      })
      .catch(() => {
        window.dispatchEvent(new CustomEvent("csg:settings:models-sync", { detail: { action: "open-popup" } }));
      });
  }

  function render() {
    if (!state.open) {
      rootEl.innerHTML = "";
      return;
    }
    const activePane = SETTINGS_PANES.find((p) => p.slug === state.activeTab) || SETTINGS_PANES[0];
    const splitHtml = `
      ${renderSidebar()}
      <section id="csg-settings-content" class="csg-settings-content-col" data-role="settings-main-scroller">
        <div data-role="settings-content">${renderPaneContent(activePane)}</div>
      </section>
    `;
    const existingSplit = rootEl.querySelector("#csg-settings-split");
    const prevScroller = rootEl.querySelector("#csg-settings-content");
    const prevScrollTop = prevScroller ? prevScroller.scrollTop : 0;
    const prevThemeGrid = rootEl.querySelector(".agy-theme-grid");
    const prevThemeGridLeft = prevThemeGrid ? prevThemeGrid.scrollLeft : 0;
    const prevBgGrid = rootEl.querySelector("[data-ap-bg-grid]");
    const prevBgGridTop = prevBgGrid ? prevBgGrid.scrollTop : 0;
    let freshlyMounted = false;
    if (existingSplit && rootEl.querySelector("#csg-settings-dialog")) {
      existingSplit.innerHTML = splitHtml;
      const nextScroller = rootEl.querySelector("#csg-settings-content");
      if (nextScroller && prevScrollTop > 0) nextScroller.scrollTop = prevScrollTop;
      const nextThemeGrid = rootEl.querySelector(".agy-theme-grid");
      if (nextThemeGrid && prevThemeGridLeft > 0) nextThemeGrid.scrollLeft = prevThemeGridLeft;
      const nextBgGrid = rootEl.querySelector("[data-ap-bg-grid]");
      if (nextBgGrid && prevBgGridTop > 0) nextBgGrid.scrollTop = prevBgGridTop;
    } else {
      freshlyMounted = true;
      if (typeof document !== "undefined" && document.activeElement && !rootEl.contains(document.activeElement)) {
        lastFocusedBeforeOpen = document.activeElement;
      }
      rootEl.innerHTML = `
        <div id="csg-settings-backdrop" role="presentation" class="csg-settings-backdrop">
          <div id="csg-settings-dialog" role="dialog" aria-modal="true" aria-label="Settings" data-modal-shell=""
            class="agy-dialog agy-dialog--settings-ref settings-modal-container csg-settings-dialog-frame animate-modalScaleIn">
            <button type="button" id="csg-settings-close" data-csg-action="settings.close" aria-label="Close" data-action="close"
              class="agy-button agy-button-icon-lg csg-settings-close-btn absolute z-30 top-4 right-4">
              ${svgIcon("close", 20)}
            </button>
            <div id="csg-settings-split" style="display:flex;">
              ${splitHtml}
            </div>
          </div>
        </div>
      `;
    }
    applyLiveShellTestids();
    wireDomEvents();
    if (freshlyMounted && typeof document !== "undefined") {
      const initialEl = rootEl.querySelector("#csg-settings-search") || getFocusableInDialog()[0];
      if (initialEl && typeof initialEl.focus === "function") {
        try { initialEl.focus({ preventScroll: true }); } catch {}
      }
    }
  }

  function wireDomEvents() {
    const closeBtn = rootEl.querySelector('[data-action="close"]');
    if (closeBtn && !closeBtn.dataset.csgBound) {
      closeBtn.dataset.csgBound = "1";
      closeBtn.addEventListener("click", () => {
        closeModal();
      });
    }

    const searchInput = rootEl.querySelector('[data-role="settings-search-input"]');
    if (searchInput) {
      const commitSearch = (val) => {
        state.searchQuery = val;
        emit(SETTINGS_EVENT_IDS.SEARCH_INPUT, state.searchQuery);
        render();
        const nextInput = rootEl.querySelector('[data-role="settings-search-input"]');
        if (nextInput) {
          nextInput.focus();
          nextInput.setSelectionRange(state.searchQuery.length, state.searchQuery.length);
        }
      };
      searchInput.addEventListener("input", (ev) => {
        if (ev.isComposing) return;
        commitSearch(ev.target.value);
      });
      searchInput.addEventListener("compositionend", (ev) => {
        commitSearch(ev.target.value);
      });
    }

    const scInput = rootEl.querySelector('[data-shortcut-search="true"]');
    if (scInput) {
      const commitScSearch = (val) => {
        state.shortcutQuery = val;
        emit(SETTINGS_EVENT_IDS.SHORTCUT_SEARCH, state.shortcutQuery);
        render();
        const nextSc = rootEl.querySelector('[data-shortcut-search="true"]');
        if (nextSc) {
          nextSc.focus();
          nextSc.setSelectionRange(state.shortcutQuery.length, state.shortcutQuery.length);
        }
      };
      scInput.addEventListener("input", (ev) => {
        if (ev.isComposing) return;
        commitScSearch(ev.target.value);
      });
      scInput.addEventListener("compositionend", (ev) => {
        commitScSearch(ev.target.value);
      });
    }

    rootEl.querySelectorAll("[data-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const scroller = rootEl.querySelector("#csg-settings-content");
        if (scroller) scrollByTab.set(state.activeTab, scroller.scrollTop);
        state.activeTab = btn.dataset.tab;
        emit(Number(btn.dataset.eventId));
        render();
        const nextScroller = rootEl.querySelector("#csg-settings-content");
        if (nextScroller) nextScroller.scrollTop = scrollByTab.get(state.activeTab) || 0;
      });
    });

    const backdrop = rootEl.querySelector("#csg-settings-backdrop");
    if (backdrop && !backdrop.dataset.csgBound) {
      backdrop.dataset.csgBound = "1";
      backdrop.addEventListener("click", (ev) => {
        if (ev.target === backdrop) {
          closeModal();
        }
      });
    }

    rootEl.querySelectorAll("[data-color-key]").forEach((inp) => {
      inp.addEventListener("input", () => {
        const valid = /^#[0-9a-fA-F]{6}$/.test(inp.value.trim());
        inp.classList.toggle("csg-color-invalid", !valid);
        inp.setAttribute("aria-invalid", valid ? "false" : "true");
        if (valid) {
          state[inp.dataset.colorKey] = inp.value.trim();
          emit(Number(inp.dataset.eventId), inp.value.trim());
        }
      });
    });

    rootEl.querySelectorAll("[data-radio-group]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state[btn.dataset.radioGroup] = btn.dataset.radioValue;
        emit(Number(btn.dataset.eventId), btn.dataset.radioValue);
        render();
      });
    });

    rootEl.querySelectorAll("[data-seg-key]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.segKey;
        const val = btn.dataset.segVal;
        if (key === "theme") {
          applyTheme(val);
        } else {
          state[key] = val;
          if (key === "queuedMessages") {
            state.queuedMessageBehavior = normalizeQueueBehavior(val);
          }
          if (key === "browserTabs" || key === "sidebarPosition") applyLayoutPrefsToDocument();
        }
        emit(Number(btn.dataset.eventId), val);
        render();
      });
    });

    rootEl.querySelectorAll("[data-switch]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.switch;
        state[key] = !state[key];
        if (key === "showBrowserTabBar" || key === "moveActiveSessionFirstOnType") applyLayoutPrefsToDocument();
        if (key === "festiveSnow" || key === "festiveFrost" || key === "festiveChristmasHat") applyFestiveEffectsToDocument();
        emit(Number(btn.dataset.eventId), String(state[key]));
        render();
      });
    });

    const idFile = rootEl.querySelector("[data-identity-file]");
    const idAvatarBtn = rootEl.querySelector("[data-identity-avatar-btn]");
    if (idAvatarBtn && idFile) {
      idAvatarBtn.addEventListener("click", () => idFile.click());
      idFile.addEventListener("change", () => {
        if (idFile.files && idFile.files[0]) processIdentityAvatarFile(idFile.files[0]);
      });
      idAvatarBtn.addEventListener("dragover", (ev) => {
        ev.preventDefault();
        idAvatarBtn.classList.add("is-dragover");
      });
      idAvatarBtn.addEventListener("dragleave", () => {
        idAvatarBtn.classList.remove("is-dragover");
      });
      idAvatarBtn.addEventListener("drop", (ev) => {
        ev.preventDefault();
        idAvatarBtn.classList.remove("is-dragover");
        const f = ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0];
        if (f) processIdentityAvatarFile(f);
      });
    }
    const idNameInp = rootEl.querySelector("[data-identity-name]");
    if (idNameInp) {
      idNameInp.addEventListener("input", () => { state.identityDisplayName = idNameInp.value; });
    }
    const idBadgeInp = rootEl.querySelector("[data-identity-badge]");
    if (idBadgeInp) {
      idBadgeInp.addEventListener("input", () => { state.identityPlanBadge = idBadgeInp.value; });
    }
    const idSaveBtn = rootEl.querySelector("[data-identity-save]");
    if (idSaveBtn) {
      idSaveBtn.addEventListener("click", () => {
        persistIdentityToDocument();
        showSettingsToast("Profile identity saved", "success");
        render();
      });
    }
    const idClearPfpBtn = rootEl.querySelector("[data-identity-clear-pfp]");
    if (idClearPfpBtn) {
      idClearPfpBtn.addEventListener("click", () => {
        state.identityAvatarUrl = FALLBACK_AVATAR_URL;
        state.identityHasCustomAvatar = false;
        persistIdentityToDocument();
        showSettingsToast("Profile picture cleared", "success");
        render();
      });
    }
    const idResetBtn = rootEl.querySelector("[data-identity-reset]");
    if (idResetBtn) {
      idResetBtn.addEventListener("click", () => {
        state.identityDisplayName = "";
        state.identityPlanBadge = "";
        state.identityMaskNative = true;
        state.identityAvatarUrl = FALLBACK_AVATAR_URL;
        state.identityHasCustomAvatar = false;
        persistIdentityToDocument();
        showSettingsToast("Profile identity reset", "success");
        render();
      });
    }
    const idMaskBtn = rootEl.querySelector("[data-identity-mask]");
    if (idMaskBtn) {
      idMaskBtn.addEventListener("click", () => {
        state.identityMaskNative = !state.identityMaskNative;
        persistIdentityToDocument();
        render();
      });
    }
    rootEl.querySelectorAll("[data-identity-mask-val]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.identityMaskNative = btn.dataset.identityMaskVal === "1";
        persistIdentityToDocument();
        render();
      });
    });
    rootEl.querySelectorAll("[data-identity-badge-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.identityPlanBadge = btn.dataset.identityBadgePreset || "";
        persistIdentityToDocument();
        render();
      });
    });

    /* Appearance panel 1:1 controls */
    rootEl.querySelectorAll("[data-ap-tb-enabled]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.showBrowserTabBar = btn.dataset.apTbEnabled === "1";
        applyLayoutPrefsToDocument();
        emit(SETTINGS_EVENT_IDS.DARK_PRESET, String(state.showBrowserTabBar));
        render();
      });
    });
    rootEl.querySelectorAll("[data-ap-tb-pos]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.showBrowserTabBar = true;
        state.browserTabs = btn.dataset.apTbPos === "bottom" ? "bottom" : "top";
        applyLayoutPrefsToDocument();
        emit(SETTINGS_EVENT_IDS.DARK_PRESET, state.browserTabs);
        render();
      });
    });
    rootEl.querySelectorAll("[data-ap-sb-visible]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.sidebarVisible = btn.dataset.apSbVisible === "1";
        applyLayoutPrefsToDocument();
        emit(SETTINGS_EVENT_IDS.DARK_PRESET, String(state.sidebarVisible));
        render();
      });
    });
    rootEl.querySelectorAll("[data-ap-sb-pos]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.sidebarVisible = true;
        state.sidebarPosition = btn.dataset.apSbPos === "right" ? "right" : "left";
        applyLayoutPrefsToDocument();
        emit(SETTINGS_EVENT_IDS.DARK_PRESET, state.sidebarPosition);
        render();
      });
    });
    rootEl.querySelectorAll("[data-ap-festive-key]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.apFestiveKey;
        state[key] = btn.dataset.apFestiveVal === "1";
        applyFestiveEffectsToDocument();
        emit(SETTINGS_EVENT_IDS.SNOW_TOGGLE, `${key}:${state[key]}`);
        render();
      });
    });
    rootEl.querySelectorAll("[data-ap-theme-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.themeFilter = btn.dataset.apThemeFilter || "all";
        render();
      });
    });
    const apDefaultBtn = rootEl.querySelector("[data-ap-theme-default]");
    if (apDefaultBtn) {
      apDefaultBtn.addEventListener("click", () => {
        state.accentOverride = "";
        state.bgOverride = "";
        state.ribbonOverride = "";
        state.glass = CSG_DEFAULT_APPEARANCE.glass;
        state.pointer = CSG_DEFAULT_APPEARANCE.pointer;
        state.wallpaper = CSG_DEFAULT_APPEARANCE.wallpaper;
        applyTheme(CSG_DEFAULT_APPEARANCE.theme, { syncRecommendedBg: true });
        applyWallpaperToDocument(CSG_DEFAULT_APPEARANCE.wallpaper);
        emit(SETTINGS_EVENT_IDS.DARK_PRESET, CSG_DEFAULT_APPEARANCE.theme);
        render();
      });
    }
    rootEl.querySelectorAll("[data-ap-theme-card]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const name = btn.dataset.apThemeCard;
        state.accentOverride = "";
        state.bgOverride = "";
        state.ribbonOverride = "";
        applyTheme(name, { syncRecommendedBg: true });
        emit(SETTINGS_EVENT_IDS.DARK_PRESET, name);
        render();
      });
    });
    const applyColorOverride = (role, hex) => {
      const clean = normalizeHexInput(hex);
      if (!clean) return;
      if (role === "accent") state.accentOverride = clean;
      else if (role === "bg") state.bgOverride = clean;
      else if (role === "ribbon") state.ribbonOverride = clean;
      applyTheme(state.theme);
      emit(SETTINGS_EVENT_IDS.COLOR_ACCENT, `${role}:${clean}`);
    };
    const apColorResetAll = rootEl.querySelector("[data-ap-color-reset-all]");
    if (apColorResetAll) {
      apColorResetAll.addEventListener("click", () => {
        state.accentOverride = "";
        state.bgOverride = "";
        state.ribbonOverride = "";
        applyTheme(state.theme);
        emit(SETTINGS_EVENT_IDS.COLOR_ACCENT, "reset-all");
        render();
      });
    }
    rootEl.querySelectorAll("[data-ap-swatch-role]").forEach((btn) => {
      btn.addEventListener("click", () => {
        applyColorOverride(btn.dataset.apSwatchRole, btn.dataset.apSwatchHex);
        render();
      });
    });
    rootEl.querySelectorAll("[data-ap-color-picker]").forEach((inp) => {
      inp.addEventListener("input", () => {
        const role = inp.dataset.apColorPicker;
        const clean = inp.value.toLowerCase();
        applyColorOverride(role, clean);
        const row = inp.closest(".agy-color-row");
        if (row) {
          const sw = row.querySelector(".agy-color-swatch-btn");
          if (sw) sw.style.backgroundColor = clean;
          const hexInp = row.querySelector(`[data-ap-color-hex="${role}"]`);
          if (hexInp && document.activeElement !== hexInp) hexInp.value = clean;
          row.querySelectorAll(".agy-color-swatch").forEach((d) => {
            d.classList.toggle("is-active", d.dataset.apSwatchHex === clean);
          });
          const rst = row.querySelector(`[data-ap-color-reset="${role}"]`);
          if (rst) rst.style.display = "";
        }
      });
    });
    rootEl.querySelectorAll("[data-ap-color-hex]").forEach((inp) => {
      inp.addEventListener("input", () => {
        const role = inp.dataset.apColorHex;
        const clean = normalizeHexInput(inp.value);
        if (!clean) return;
        applyColorOverride(role, clean);
        const row = inp.closest(".agy-color-row");
        if (row) {
          const sw = row.querySelector(".agy-color-swatch-btn");
          if (sw) sw.style.backgroundColor = clean;
          const pick = row.querySelector(`[data-ap-color-picker="${role}"]`);
          if (pick) pick.value = clean;
          row.querySelectorAll(".agy-color-swatch").forEach((d) => {
            d.classList.toggle("is-active", d.dataset.apSwatchHex === clean);
          });
          const rst = row.querySelector(`[data-ap-color-reset="${role}"]`);
          if (rst) rst.style.display = "";
        }
      });
      inp.addEventListener("blur", () => {
        const clean = normalizeHexInput(inp.value);
        if (clean) inp.value = clean;
      });
    });
    rootEl.querySelectorAll("[data-ap-color-reset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const role = btn.dataset.apColorReset;
        if (role === "accent") state.accentOverride = "";
        else if (role === "bg") state.bgOverride = "";
        else if (role === "ribbon") state.ribbonOverride = "";
        applyTheme(state.theme);
        emit(SETTINGS_EVENT_IDS.COLOR_ACCENT, `${role}:reset`);
        render();
      });
    });
    const apBgFile = rootEl.querySelector("[data-ap-bg-file]");
    const apBgUpload = rootEl.querySelector("[data-ap-bg-upload]");
    if (apBgUpload && apBgFile) {
      apBgUpload.addEventListener("click", () => apBgFile.click());
      apBgFile.addEventListener("change", () => {
        const file = apBgFile.files && apBgFile.files[0];
        if (!file) return;
        if (String(file.type || "").startsWith("video/")) {
          state.bgCustomUrl = URL.createObjectURL(file);
          applyWallpaperToDocument("custom-wallpaper");
          emit(SETTINGS_EVENT_IDS.DARK_PRESET, "custom-wallpaper");
          render();
        } else {
          const reader = new FileReader();
          reader.onload = () => {
            if (typeof reader.result === "string") {
              state.bgCustomUrl = reader.result;
              applyWallpaperToDocument("custom-wallpaper");
              emit(SETTINGS_EVENT_IDS.DARK_PRESET, "custom-wallpaper");
              render();
            }
          };
          reader.readAsDataURL(file);
        }
      });
    }
    const apGlass = rootEl.querySelector("[data-ap-glass]");
    if (apGlass) {
      apGlass.addEventListener("change", () => {
        state.glass = Boolean(apGlass.checked);
        applyTheme(state.theme);
        applyWallpaperToDocument(state.wallpaper);
        emit(SETTINGS_EVENT_IDS.DARK_PRESET, `glass:${state.glass}`);
      });
    }
    const apBgClear = rootEl.querySelector("[data-ap-bg-clear]");
    if (apBgClear) {
      apBgClear.addEventListener("click", () => {
        state.bgCustomUrl = "";
        applyWallpaperToDocument("none");
        emit(SETTINGS_EVENT_IDS.DARK_PRESET, "none");
        render();
      });
    }
    rootEl.querySelectorAll("[data-ap-pointer]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.pointer = btn.dataset.apPointer || "subtle";
        applyWallpaperToDocument(state.wallpaper);
        emit(SETTINGS_EVENT_IDS.DARK_PRESET, `pointer:${state.pointer}`);
        render();
      });
    });
    const apBgUrl = rootEl.querySelector("[data-ap-bg-url]");
    if (apBgUrl) {
      apBgUrl.addEventListener("change", () => {
        const val = apBgUrl.value.trim();
        if (!val) return;
        state.bgCustomUrl = val;
        applyWallpaperToDocument("custom-wallpaper");
        emit(SETTINGS_EVENT_IDS.DARK_PRESET, "custom-wallpaper");
        render();
      });
    }
    const apBgSearch = rootEl.querySelector("[data-ap-bg-search]");
    if (apBgSearch) {
      apBgSearch.addEventListener("input", () => {
        state.bgSearchQuery = apBgSearch.value;
        const pos = apBgSearch.selectionStart;
        render();
        const nextInp = rootEl.querySelector("[data-ap-bg-search]");
        if (nextInp) {
          nextInp.focus();
          if (typeof pos === "number") nextInp.setSelectionRange(pos, pos);
        }
      });
    }
    rootEl.querySelectorAll("[data-ap-bg-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const wid = btn.dataset.apBgId || "none";
        applyWallpaperToDocument(wid);
        emit(SETTINGS_EVENT_IDS.DARK_PRESET, wid);
        const gridEl = rootEl.querySelector("[data-ap-bg-grid]");
        if (gridEl) {
          gridEl.querySelectorAll(".agy-bg-card").forEach((c) => {
            c.classList.toggle("is-selected", c.dataset.apBgId === wid);
          });
        }
        const clr = rootEl.querySelector("[data-ap-bg-clear]");
        if (clr) clr.style.display = wid === "none" ? "none" : "";
      });
    });

    rootEl.querySelectorAll("[data-select-key]").forEach((sel) => {
      sel.addEventListener("change", () => {
        if (sel.dataset.selectKey === "theme") {
          applyTheme(sel.value);
          render();
        } else {
          state[sel.dataset.selectKey] = sel.value;
        }
        emit(Number(sel.dataset.eventId), sel.value);
      });
    });

    rootEl.querySelectorAll("[data-slider-key]").forEach((inp) => {
      inp.addEventListener("input", () => {
        const val = Number(inp.value);
        state[inp.dataset.sliderKey] = val;
        inp.style.background = `linear-gradient(to right, var(--primary) ${val}%, var(--sidebar-secondary) ${val}%)`;
        const lbl = inp.nextElementSibling;
        if (lbl) lbl.textContent = `${val}%`;
        emit(Number(inp.dataset.eventId), inp.value);
      });
    });

    rootEl.querySelectorAll("[data-project-row]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.selectedProject = btn.dataset.projectRow;
        render();
      });
    });

    rootEl.querySelectorAll("[data-unlink-device]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const devId = btn.dataset.unlinkDevice;
        state.syncedDevices = state.syncedDevices.filter((d) => d.id !== devId);
        emit(SETTINGS_EVENT_IDS.SYNC_LEAVE, devId);
        render();
      });
    });

    rootEl.querySelectorAll("[data-action='set-primary']").forEach((btn) => {
      btn.addEventListener("click", () => {
        const acctId = btn.dataset.accountId;
        const idx = state.usage.rotationPool.accounts.findIndex((a) => a.id === acctId);
        if (idx >= 0 && state.usage.primary) {
          const promoted = state.usage.rotationPool.accounts[idx];
          const prevPrimary = state.usage.primary;
          state.usage.rotationPool.accounts[idx] = {
            id: prevPrimary.id,
            email: prevPrimary.email,
            label: "demoted",
            state: "active",
            requests: 0,
            errors: 0,
          };
          state.usage.primary = {
            ...prevPrimary,
            id: promoted.id,
            email: promoted.email,
            displayName: promoted.label,
          };
          emit(SETTINGS_EVENT_IDS.ACCOUNT_SET_PRIMARY, acctId);
          render();
        }
      });
    });

    rootEl.querySelectorAll("[data-action='claim-reset']").forEach((btn) => {
      btn.addEventListener("click", () => {
        const modelId = btn.dataset.model;
        const m = state.usage.primary.models.find((x) => x.modelId === modelId);
        if (m) {
          m.remainingPct = 100.0;
          m.bankedReset = false;
          m.resetIn = "Ready";
        }
        emit(SETTINGS_EVENT_IDS.ACCOUNT_CLAIM_RESET, modelId);
        render();
      });
    });

    let accountsHandle = null;
    if (state.activeTab === "usage") {
      const slot = rootEl.querySelector('[data-role="settings-accounts-slot"]');
      if (slot) {
        if (typeof opts.mountAccountsSurface === "function") {
          accountsHandle = opts.mountAccountsSurface(slot, state.usage);
        } else if (typeof window !== "undefined" && typeof window.csgMountAccountsSurface === "function") {
          accountsHandle = window.csgMountAccountsSurface(slot, { tab: "account" });
        }
      }
    }

    rootEl.querySelectorAll("[data-btn-event]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const evId = Number(btn.dataset.btnEvent);
        if (evId === SETTINGS_EVENT_IDS.SYNC_OPEN_QR) {
          openQrSyncModal(btn.dataset.syncAction || "start");
        } else if (evId === SETTINGS_EVENT_IDS.ENV_CONNECT_DEVBOX) {
          if (typeof window !== "undefined") {
            window.dispatchEvent(new CustomEvent("csg:open-remote-hub", { detail: { host: "devbox" } }));
          }
        } else if (evId === SETTINGS_EVENT_IDS.MODEL_OPEN_PICKER) {
          if (typeof opts.onOpenModelPicker === "function") {
            opts.onOpenModelPicker({ ...state });
          } else {
            openLiveModelPicker(btn);
          }
        } else if (evId === SETTINGS_EVENT_IDS.MODEL_AUTODETECT) {
          if (typeof opts.onAutoDetectModels === "function") {
            opts.onAutoDetectModels({ ...state });
          } else {
            openLiveModelPicker(btn);
          }
        } else if (evId === SETTINGS_EVENT_IDS.ACCOUNT_SWITCHER || evId === SETTINGS_EVENT_IDS.ACCOUNT_FOOTER) {
          if (typeof opts.onOpenAccountSwitcher === "function") {
            opts.onOpenAccountSwitcher({ ...state });
          } else if (accountsHandle && typeof accountsHandle.switchTab === "function") {
            accountsHandle.switchTab("account");
          } else {
            state.activeTab = "usage";
            render();
          }
        }
        emit(evId);
      });
    });

    const envInput = rootEl.querySelector("[data-hw-env-input]");
    if (envInput) {
      envInput.addEventListener("input", () => {
        state.holywispNewEnvName = envInput.value;
      });
    }

    rootEl.querySelectorAll("[data-hw-env-action]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const tool = btn.dataset.hwEnvAction;
        const envName = btn.dataset.hwEnvName || state.holywispNewEnvName.trim();
        if (tool === "hw_env_list") {
          await refreshHolywispEnvs();
          return;
        }
        if (tool === "hw_env_create" && !envName) {
          state.holywispEnvStatus = "Enter an environment name first";
          render();
          return;
        }
        state.holywispEnvStatus = `Running ${tool}...`;
        render();
        const args = tool === "hw_env_create" ? { name: envName } : { name: envName, env: envName };
        const res = await callHolywispMcp(tool, args);
        if (res.ok) {
          if (tool === "hw_env_create") state.holywispNewEnvName = "";
          if (tool === "hw_env_url") {
            const url = typeof res.result === "string" ? res.result : (res.result && res.result.url) || JSON.stringify(res.result);
            state.holywispEnvStatus = `${envName}: ${url}`;
          } else {
            state.holywispEnvStatus = `${tool} succeeded`;
            await refreshHolywispEnvs();
            return;
          }
        } else {
          state.holywispEnvStatus = `${tool} failed: ${res.error}`;
        }
        render();
      });
    });

    const refreshBtn = rootEl.querySelector("[data-action='usage-refresh']");
    if (refreshBtn) {
      refreshBtn.addEventListener("click", () => {
        fetchLiveUsage(true);
        emit(SETTINGS_EVENT_IDS.USAGE_REFRESH);
      });
    }

    const syncPromptPreviewDom = () => {
      const compiled = compileEffectivePrompt();
      const cntEl = rootEl.querySelector("[data-prompt-preview-count]");
      if (cntEl) cntEl.textContent = formatCharTokenCount(compiled);
      const bodyEl = rootEl.querySelector("[data-prompt-preview-body]");
      if (bodyEl) bodyEl.textContent = compiled || "(Empty system prompt)";
    };

    const promptPresetSel = rootEl.querySelector("[data-prompt-preset]");
    if (promptPresetSel) {
      promptPresetSel.addEventListener("change", () => {
        state.promptsActivePreset = promptPresetSel.value;
        syncPromptPreviewDom();
      });
    }
    const promptProvSel = rootEl.querySelector("[data-prompt-provider-select]");
    if (promptProvSel) {
      promptProvSel.addEventListener("change", () => {
        state.promptsProviderOverride = promptProvSel.value;
        render();
      });
    }
    const promptProvText = rootEl.querySelector("[data-prompt-provider-text]");
    if (promptProvText) {
      promptProvText.addEventListener("input", () => {
        state.promptsPerProviderOverrides[state.promptsProviderOverride] = promptProvText.value;
        const cnt = rootEl.querySelector("[data-prompt-provider-count]");
        if (cnt) cnt.textContent = formatCharTokenCount(promptProvText.value);
        syncPromptPreviewDom();
      });
    }
    rootEl.querySelectorAll("[data-prompt-sec-toggle]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const sid = btn.dataset.promptSecToggle;
        const sec = state.promptsSections.find((s) => s.id === sid);
        if (sec) {
          sec.enabled = !sec.enabled;
          render();
        }
      });
    });
    rootEl.querySelectorAll("[data-prompt-sec-input]").forEach((ta) => {
      ta.addEventListener("input", () => {
        const sid = ta.dataset.promptSecInput;
        const sec = state.promptsSections.find((s) => s.id === sid);
        if (sec) sec.content = ta.value;
        const cnt = rootEl.querySelector(`[data-prompt-sec-count="${sid}"]`);
        if (cnt) cnt.textContent = formatCharTokenCount(ta.value);
        syncPromptPreviewDom();
      });
    });
    rootEl.querySelectorAll("[data-prompt-reset-sec]").forEach((btn) => {
      btn.addEventListener("click", () => {
        resetLivePrompts(btn.dataset.promptResetSec);
      });
    });
    const promptResetAll = rootEl.querySelector("[data-prompt-reset-all]");
    if (promptResetAll) {
      promptResetAll.addEventListener("click", () => {
        resetLivePrompts(null);
      });
    }
    const promptSaveBtn = rootEl.querySelector("[data-prompt-save]");
    if (promptSaveBtn) {
      promptSaveBtn.addEventListener("click", () => {
        saveLivePrompts();
      });
    }
    const promptCustomTa = rootEl.querySelector("[data-prompt-custom]");
    if (promptCustomTa) {
      promptCustomTa.addEventListener("input", () => {
        state.promptsCustomOverride = promptCustomTa.value;
        const cnt = rootEl.querySelector("[data-prompt-custom-count]");
        if (cnt) cnt.textContent = formatCharTokenCount(promptCustomTa.value);
        syncPromptPreviewDom();
      });
    }
    const promptAppendTa = rootEl.querySelector("[data-prompt-append]");
    if (promptAppendTa) {
      promptAppendTa.addEventListener("input", () => {
        state.promptsAppend = promptAppendTa.value;
        const cnt = rootEl.querySelector("[data-prompt-append-count]");
        if (cnt) cnt.textContent = formatCharTokenCount(promptAppendTa.value);
        syncPromptPreviewDom();
      });
    }
    const promptPreviewToggle = rootEl.querySelector("[data-prompt-preview-toggle]");
    if (promptPreviewToggle) {
      promptPreviewToggle.addEventListener("click", () => {
        state.promptsPreviewOpen = !state.promptsPreviewOpen;
        render();
      });
    }

    const provRefreshBtn = rootEl.querySelector("[data-prov-refresh]");
    if (provRefreshBtn) {
      provRefreshBtn.addEventListener("click", () => {
        fetchLiveProviders(true);
      });
    }
    rootEl.querySelectorAll("[data-prov-toggle]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const slug = btn.dataset.provToggle;
        const prov = state.providersList.find((p) => p.slug === slug);
        if (prov) {
          prov.enabled = !prov.enabled;
          render();
        }
      });
    });
    rootEl.querySelectorAll("[data-prov-url]").forEach((inp) => {
      inp.addEventListener("input", () => {
        const slug = inp.dataset.provUrl;
        const prov = state.providersList.find((p) => p.slug === slug);
        if (prov) prov.custom_base_url = inp.value;
      });
    });
    rootEl.querySelectorAll("[data-prov-auth]").forEach((sel) => {
      sel.addEventListener("change", () => {
        const slug = sel.dataset.provAuth;
        const prov = state.providersList.find((p) => p.slug === slug);
        if (prov) prov.auth_mode = sel.value;
      });
    });
    rootEl.querySelectorAll("[data-prov-key]").forEach((inp) => {
      inp.addEventListener("input", () => {
        const slug = inp.dataset.provKey;
        state.providerDraftKeys[slug] = inp.value;
      });
    });
    rootEl.querySelectorAll("[data-prov-test]").forEach((btn) => {
      btn.addEventListener("click", () => {
        testProviderConnection(btn.dataset.provTest);
      });
    });
    rootEl.querySelectorAll("[data-prov-save]").forEach((btn) => {
      btn.addEventListener("click", () => {
        saveProviderConfig(btn.dataset.provSave);
      });
    });
  }

  const onKeyDown = (ev) => {
    if (!state.open) return;
    if (ev.key === "Escape") {
      ev.preventDefault();
      ev.stopPropagation();
      closeModal();
      return;
    }
    if ((ev.ctrlKey || ev.metaKey) && String(ev.key || "").toLowerCase() === "f") {
      const searchEl = rootEl.querySelector("#csg-settings-search");
      if (searchEl) {
        ev.preventDefault();
        ev.stopPropagation();
        searchEl.focus();
        if (typeof searchEl.select === "function") searchEl.select();
      }
      return;
    }
    if (ev.key === "Tab") {
      const focusables = getFocusableInDialog();
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;
      if (ev.shiftKey) {
        if (active === first || !rootEl.contains(active)) {
          ev.preventDefault();
          last.focus();
        }
      } else if (active === last || !rootEl.contains(active)) {
        ev.preventDefault();
        first.focus();
      }
    }
  };
  if (typeof document !== "undefined") {
    document.addEventListener("keydown", onKeyDown);
  }

  const openModal = (tabSlug) => {
    if (tabSlug) {
      const normalized = tabSlug === "account" ? "accounts" : String(tabSlug);
      const found = SETTINGS_PANES.find((p) => p.slug === normalized);
      if (found) state.activeTab = found.slug;
    }
    state.open = true;
    render();
  };

  let onOpenSettings = null;
  if (typeof window !== "undefined") {
    onOpenSettings = (ev) => {
      const targetTab = (ev && ev.detail && (ev.detail.tab || ev.detail.pane)) || "";
      openModal(targetTab || null);
    };
    window.addEventListener("csg:open-settings", onOpenSettings);
    window.addEventListener("csg:accounts:open-settings", onOpenSettings);
  }

  applyTheme(state.theme);
  applyLayoutPrefsToDocument();
  applyFestiveEffectsToDocument();
  render();
  fetchLiveProjects();

  const api = {
    getState: () => ({ ...state }),
    setTab: (slug) => {
      openModal(slug || "general");
    },
    setTheme: (themeId) => {
      applyTheme(themeId);
      render();
    },
    setUsage: (usageJson) => {
      state.usage = typeof usageJson === "string" ? JSON.parse(usageJson) : usageJson;
      render();
    },
    open: (tabSlug) => {
      openModal(tabSlug || null);
    },
    close: () => {
      closeModal();
    },
    destroy: () => {
      if (typeof document !== "undefined") {
        document.removeEventListener("keydown", onKeyDown);
      }
      if (typeof window !== "undefined" && onOpenSettings) {
        window.removeEventListener("csg:open-settings", onOpenSettings);
        window.removeEventListener("csg:accounts:open-settings", onOpenSettings);
      }
      if (typeof window !== "undefined" && window.__csgSettingsCtrl === api) {
        window.__csgSettingsCtrl = null;
      }
      rootEl.innerHTML = "";
    },
  };
  if (typeof window !== "undefined") {
    window.__csgSettingsCtrl = api;
  }
  return api;
}
