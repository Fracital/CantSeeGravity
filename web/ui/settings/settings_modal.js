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
  SETTINGS_MOD_DEFINITIONS,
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
  resolveDefaultFestiveState,
  resolveFestivePrefs,
  resolvePreset,
  resolveThemeTokens,
} from "./theme_presets.js";
import "../extracted/astro_surface_bridge.js";
import {
  SSH_PICKER_ICONS,
  discoverRemoteTargets,
  formatTargetLabel,
  loadKeychainAccounts,
  loadSshSyncPrefs,
  mergeImportedAccounts,
  pullAccountsFromTarget,
  saveSshSyncPrefs,
  targetIconHtml,
} from "../sync/ssh_account_sync.js";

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

const MAX_WALLPAPER_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_WALLPAPER_VIDEO_BYTES = 16 * 1024 * 1024;
const VALID_WALLPAPER_IMAGE_MIME_RE = /^image\/(png|jpeg|jpg|webp|gif)$/i;
const VALID_WALLPAPER_VIDEO_MIME_RE = /^video\/(mp4|webm|ogg|quicktime)$/i;
const VALID_WALLPAPER_DATA_URL_RE = /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/i;

function sanitizeBgCustomUrl(raw, opts = {}) {
  const allowData = opts.allowData !== false;
  const allowBlob = Boolean(opts.allowBlob);
  const s = String(raw || "").trim();
  if (!s || /[\x00-\x1f\x7f]/.test(s)) return "";
  if (allowData && VALID_WALLPAPER_DATA_URL_RE.test(s)) {
    return s;
  }
  if (/^data:/i.test(s)) return "";
  if (s.startsWith("/")) {
    if (s.startsWith("//") || s.startsWith("/\\")) return "";
    return s;
  }
  try {
    const u = new URL(s);
    const proto = String(u.protocol || "").toLowerCase();
    if (proto === "https:" || proto === "http:") return u.href;
    if (allowBlob && proto === "blob:") return u.href;
  } catch {
    return "";
  }
  return "";
}

function escapeCssUrl(url) {
  return String(url || "")
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/'/g, "\\'")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)")
    .replace(/[\r\n\f]+/g, "");
}

function getBgPreviewStyle(opt, customUrl) {
  if (opt.id === "custom-wallpaper" && customUrl) {
    const safeUrl = sanitizeBgCustomUrl(customUrl, { allowData: true, allowBlob: false });
    if (safeUrl && !/\.(mp4|webm|ogg|mov)(\?|$)/i.test(safeUrl)) {
      return `url("${escapeCssUrl(safeUrl)}") center / cover no-repeat`;
    }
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

function extractSsrAccount() {
  if (typeof window === "undefined") return null;
  const ssr = window.__CSG_SSR_STATE__;
  if (!ssr || typeof ssr !== "object") return null;
  const acct = ssr.account && typeof ssr.account === "object" ? ssr.account : null;
  if (!acct) return null;
  const hasInfo = Boolean(acct.email || acct.displayName || acct.display_name || acct.name || acct.id);
  if (ssr.authenticated !== true && !hasInfo) return null;
  const rawPlan = String(acct.planTier || acct.plan_tier || acct.plan || "").trim();
  const planTier = rawPlan
    ? (rawPlan.includes("Google") ? rawPlan : `Google AI ${rawPlan}`)
    : "Free";
  return {
    id: acct.id ? String(acct.id) : "",
    email: acct.email ? String(acct.email) : "",
    displayName: String(acct.displayName || acct.display_name || acct.name || ""),
    planTier,
    avatarUrl: sanitizeSafeAvatarUrl(acct.avatarUrl || acct.avatar_url || ""),
  };
}

function sanitizeSafeAvatarUrl(raw) {
  const s = String(raw || "").trim();
  if (!s || /[\x00-\x1f\x7f"'<>]/.test(s)) return "";
  if (/^https?:\/\/[^\s"'<>]+$/i.test(s)) return s;
  if (/^\/(?!\/|\\)[^\s"'<>]*$/.test(s)) return s;
  if (/^data:image\/(?:png|jpe?g|webp|gif|avif);base64,[A-Za-z0-9+/=]+$/i.test(s)) return s;
  return "";
}

function sanitizeExternalHttpUrl(raw) {
  const s = String(raw || "").trim();
  if (!s || /[\x00-\x1f\x7f"'<>]/.test(s)) return "";
  return /^https?:\/\/[^\s"'<>]+$/i.test(s) ? s : "";
}

function formatPlanTierLabel(rawPlan, fallback = "Free") {
  const s = String(rawPlan || "").trim();
  if (!s) return fallback;
  return s.includes("Google") ? s : `Google AI ${s}`;
}

function extractQuotaPct(win) {
  if (win === null || win === undefined) return null;
  if (typeof win === "number" && Number.isFinite(win)) return Math.max(0, Math.min(100, win));
  if (typeof win === "object") {
    const raw = win.remainingPct ?? win.remaining_pct ?? win.pct ?? win.percent ?? win.remaining;
    if (raw !== undefined && raw !== null && Number.isFinite(Number(raw))) {
      return Math.max(0, Math.min(100, Number(raw)));
    }
  }
  return null;
}

function applyUsagePayloadToTarget(usageObj, data, formatResetFn) {
  if (!usageObj || !data || typeof data !== "object") return false;
  if (data.ok === false) return false;
  const fmtReset = typeof formatResetFn === "function" ? formatResetFn : (() => "Ready");
  const ssrAcct = extractSsrAccount();

  const rawAgy = Array.isArray(data.antigravity)
    ? data.antigravity
    : (Array.isArray(data.profiles)
      ? data.profiles
      : (Array.isArray(data.agy_accounts) ? data.agy_accounts : []));

  const poolAccounts = [];
  for (let i = 0; i < rawAgy.length; i += 1) {
    const p = rawAgy[i];
    if (!p || typeof p !== "object") continue;
    const statusStr = String(p.status || "").toLowerCase();
    const suspended = p.suspended === true || statusStr === "suspended";
    const disabled = p.disabled === true || statusStr === "disabled";
    const paused = !disabled && (p.paused === true || p.inPool === false || p.in_pool === false || statusStr === "off" || statusStr === "paused");
    const excluded = suspended || disabled || paused;
    const isActive = !excluded && (p.active !== false);
    const email = String(p.email || p.label || p.brand || "").trim();
    const plan = String(p.plan || p.tier || "").trim();
    const label = String(p.label || p.displayName || p.display_name || plan || "default").trim();
    poolAccounts.push({
      id: String(p.id || email || `agy-${i + 1}`),
      email,
      label,
      plan,
      state: suspended ? "suspended" : (disabled ? "disabled" : (paused ? "paused" : (isActive ? "active" : "ready"))),
      disabled,
      paused,
      suspended,
      inPool: !excluded,
      active: isActive,
      isPrimary: Boolean(p.active && !excluded),
      g5h: extractQuotaPct(p.g_5h ?? p.g5h),
      gWk: extractQuotaPct(p.g_wk ?? p.gWk),
      c5h: extractQuotaPct(p.c_5h ?? p.c5h),
      cWk: extractQuotaPct(p.c_wk ?? p.cWk),
      g5hReset: String(p.g_5h_reset || p.g5hReset || ""),
      gWkReset: String(p.g_wk_reset || p.gWkReset || ""),
      c5hReset: String(p.c_5h_reset || p.c5hReset || ""),
      cWkReset: String(p.c_wk_reset || p.cWkReset || ""),
      requests: Number(p.requests) || 0,
      errors: Number(p.errors) || 0,
      raw: p,
    });
  }

  const providerAccounts = [];
  const rawProv = data.providers;
  if (Array.isArray(rawProv)) {
    for (let i = 0; i < rawProv.length; i += 1) {
      const pr = rawProv[i];
      if (!pr || typeof pr !== "object") continue;
      const statusStr = String(pr.status || "").toLowerCase();
      const suspended = pr.suspended === true || statusStr === "suspended";
      const disabled = pr.disabled === true || statusStr === "disabled";
      const paused = !disabled && (pr.paused === true || pr.inPool === false || pr.in_pool === false || statusStr === "paused" || statusStr === "off");
      const excluded = suspended || disabled || paused;
      const brand = String(pr.brand || pr.provider || pr.label || pr.name || "Provider").trim();
      const displayEmail = String(pr.email || pr.label || brand).trim();
      const plan = String(pr.plan || pr.tier || "").trim();
      providerAccounts.push({
        id: String(pr.id || `prov-${pr.provider || brand}-${i + 1}`),
        provider: String(pr.provider || pr.id || brand),
        brand,
        email: displayEmail,
        label: String(pr.label || plan || brand),
        plan,
        state: suspended ? "suspended" : (disabled ? "disabled" : (paused ? "paused" : (pr.active !== false ? "active" : "ready"))),
        tag: String(pr.tag || (suspended ? "Suspended" : (disabled ? "Disabled" : (paused ? "Paused" : "")))),
        disabled,
        paused,
        suspended,
        inPool: !excluded,
        active: !excluded && pr.active !== false,
        isPrimary: false,
        fiveHour: extractQuotaPct(pr.five_hour ?? pr.fiveHour ?? pr.h5),
        weekly: extractQuotaPct(pr.weekly ?? pr.wk),
        fiveHourReset: String(pr.five_hour_reset || pr.fiveHourReset || ""),
        weeklyReset: String(pr.weekly_reset || pr.weeklyReset || ""),
        fiveHourLabel: String(pr.five_hour_label || ""),
        weeklyLabel: String(pr.weekly_label || ""),
        requests: Number(pr.requests) || 0,
        errors: Number(pr.errors) || 0,
      });
    }
  } else if (rawProv && typeof rawProv === "object") {
    for (const [key, entry] of Object.entries(rawProv)) {
      if (!entry) continue;
      const list = Array.isArray(entry) ? entry : (Array.isArray(entry.accounts) ? entry.accounts : [entry]);
      for (let i = 0; i < list.length; i += 1) {
        const pr = list[i];
        if (!pr || typeof pr !== "object") continue;
        const statusStr = String(pr.status || "").toLowerCase();
        const suspended = pr.suspended === true || statusStr === "suspended";
        const disabled = pr.disabled === true || statusStr === "disabled";
        const paused = !disabled && (pr.paused === true || pr.inPool === false || pr.in_pool === false || statusStr === "paused" || statusStr === "off");
        const excluded = suspended || disabled || paused;
        const brand = String(pr.brand || pr.label || key).trim();
        providerAccounts.push({
          id: String(pr.id || `prov-${key}-${i + 1}`),
          provider: key,
          brand,
          email: String(pr.email || pr.label || brand),
          label: String(pr.label || pr.plan || pr.planType || brand),
          plan: String(pr.plan || pr.planType || ""),
          state: suspended ? "suspended" : (disabled ? "disabled" : (paused ? "paused" : (pr.active !== false ? "active" : "ready"))),
          tag: String(pr.tag || (suspended ? "Suspended" : (disabled ? "Disabled" : (paused ? "Paused" : "")))),
          disabled,
          paused,
          suspended,
          inPool: !excluded,
          active: !excluded && pr.active !== false,
          isPrimary: false,
          fiveHour: extractQuotaPct(pr.five_hour ?? pr.fiveHour ?? pr.h5),
          weekly: extractQuotaPct(pr.weekly ?? pr.wk),
          fiveHourReset: String(pr.five_hour_reset || pr.fiveHourReset || ""),
          weeklyReset: String(pr.weekly_reset || pr.weeklyReset || ""),
          fiveHourLabel: String(pr.five_hour_label || ""),
          weeklyLabel: String(pr.weekly_label || ""),
          requests: Number(pr.requests) || 0,
          errors: Number(pr.errors) || 0,
        });
      }
    }
  }

  const activeAgy = poolAccounts.find((a) => a.isPrimary) || poolAccounts.find((a) => a.active) || poolAccounts[0] || null;
  const accountEmail = (activeAgy && activeAgy.email)
    || (typeof data.account === "string" ? data.account : "")
    || (ssrAcct && ssrAcct.email)
    || (usageObj.primary && usageObj.primary.email)
    || "";
  const accountName = (ssrAcct && ssrAcct.displayName)
    || (activeAgy && activeAgy.raw && (activeAgy.raw.displayName || activeAgy.raw.display_name || activeAgy.raw.name))
    || (usageObj.primary && usageObj.primary.displayName)
    || (activeAgy && activeAgy.label)
    || "";
  const planLabel = formatPlanTierLabel(
    (activeAgy && activeAgy.plan) || data.plan || (ssrAcct && ssrAcct.planTier),
    (usageObj.primary && usageObj.primary.planTier) || "Free"
  );

  const quotas = Array.isArray(data.quotas) ? data.quotas : [];
  let models = quotas.map((q) => {
    const pct = Number.isFinite(Number(q.remaining_pct)) ? Math.max(0, Math.min(100, Number(q.remaining_pct))) : 100;
    const resetSec = q.reset_in_seconds !== undefined ? q.reset_in_seconds : data.reset_in_seconds;
    return {
      modelId: String(q.id || q.label || "model"),
      displayName: String(q.label || q.id || "Model"),
      tier: planLabel,
      remainingPct: pct,
      usedPct: Number.isFinite(Number(q.used_pct)) ? Number(q.used_pct) : Math.max(0, 100 - pct),
      resetIn: fmtReset(resetSec),
      resetSeconds: Number(resetSec) || 0,
      bankedReset: false,
      isNew: false,
    };
  });

  if (models.length === 0 && activeAgy && activeAgy.raw) {
    const r = activeAgy.raw;
    const gWk = extractQuotaPct(r.gWk ?? r.g_wk ?? r.geminiWk ?? r.gemini_wk);
    const g5h = extractQuotaPct(r.g5h ?? r.g_5h ?? r.gemini5h ?? r.gemini_5h);
    const cWk = extractQuotaPct(r.cWk ?? r.c_wk ?? r.claudeWk ?? r.claude_wk);
    const c5h = extractQuotaPct(r.c5h ?? r.c_5h ?? r.claude5h ?? r.claude_5h);
    const derived = [];
    if (gWk !== null) derived.push({ modelId: "gemini-neon", displayName: "Gemini Models - Weekly Limit Remaining", tier: planLabel, remainingPct: gWk, resetIn: String(r.g_wk_reset || r.gWkReset || "Ready"), bankedReset: false, isNew: true });
    if (g5h !== null) derived.push({ modelId: "gemini-5h", displayName: "Gemini Models - Five Hour Limit Remaining", tier: planLabel, remainingPct: g5h, resetIn: String(r.g_5h_reset || r.g5hReset || "Ready"), bankedReset: false, isNew: false });
    if (cWk !== null) derived.push({ modelId: "claude-gpt-wk", displayName: "Claude and GPT models - Weekly Limit Remaining", tier: "Partner", remainingPct: cWk, resetIn: String(r.c_wk_reset || r.cWkReset || "Ready"), bankedReset: false, isNew: false });
    if (c5h !== null) derived.push({ modelId: "claude-gpt-5h", displayName: "Claude and GPT models - Five Hour Limit Remaining", tier: "Partner", remainingPct: c5h, resetIn: String(r.c_5h_reset || r.c5hReset || "Ready"), bankedReset: false, isNew: false });
    if (derived.length > 0) models = derived;
  }

  if (usageObj.primary) {
    if (activeAgy && activeAgy.id) usageObj.primary.id = activeAgy.id;
    if (accountEmail) usageObj.primary.email = accountEmail;
    if (accountName) usageObj.primary.displayName = accountName;
    usageObj.primary.planTier = planLabel;
    if (accountEmail || accountName) usageObj.primary.state = "active";
    if (models.length > 0) usageObj.primary.models = models;
  }

  const combinedPool = poolAccounts.length > 0
    ? poolAccounts.map(({ raw: _raw, ...rest }) => rest)
    : (accountEmail || accountName
      ? [{
          id: (usageObj.primary && usageObj.primary.id) || "primary",
          email: accountEmail || accountName,
          label: accountName || "primary",
          plan: planLabel,
          state: "active",
          active: true,
          isPrimary: true,
          requests: 0,
          errors: 0,
        }]
      : []);

  usageObj.rotationPool = {
    total: combinedPool.length,
    active: combinedPool.filter((a) => a.active).length,
    accounts: combinedPool,
  };
  usageObj.providers = providerAccounts;
  return true;
}

function defaultUsageData() {
  const acct = extractSsrAccount();
  const planTier = acct ? acct.planTier : "Free";
  const baseAccounts = acct
    ? [{
        id: acct.id || "primary",
        email: acct.email || acct.displayName || "Account",
        label: acct.displayName || "primary",
        plan: planTier,
        state: "active",
        active: true,
        isPrimary: true,
        requests: 0,
        errors: 0,
      }]
    : [];
  const usage = {
    primary: {
      id: acct && acct.id ? acct.id : "",
      email: acct && acct.email ? acct.email : "",
      displayName: acct ? acct.displayName : "",
      planTier,
      state: acct ? "active" : "signed_out",
      flexCredits: 0,
      models: [],
    },
    rotationPool: {
      total: baseAccounts.length,
      active: baseAccounts.length,
      accounts: baseAccounts,
    },
    providers: [],
  };
  try {
    const shared = typeof window !== "undefined" ? window.__CSG_USAGE_CACHE__ : null;
    if (shared && shared.data && typeof shared.data === "object") {
      applyUsagePayloadToTarget(usage, shared.data);
    }
  } catch {}
  return usage;
}

function getInitialProjects(optProjects) {
  if (Array.isArray(optProjects) && optProjects.length > 0) return optProjects;
  const seen = new Set();
  const collected = [];
  const pushProj = (p) => {
    if (!p) return;
    const name = String(typeof p === "string" ? p : ((p.name || p.label || p.slug || p.title) || "")).trim();
    const path = typeof p === "string" ? "" : String(p.path || p.root || p.workspacePath || "").trim();
    const lower = name.toLowerCase();
    if (!name || lower === "no project" || lower === "select project" || lower === "project" || seen.has(lower)) return;
    seen.add(lower);
    collected.push({ slug: name, label: name, path });
  };
  try {
    const synced = typeof window !== "undefined" && Array.isArray(window.csgSyncedProjects) ? window.csgSyncedProjects : [];
    for (const p of synced) pushProj(p);
    const ssr = typeof window !== "undefined" ? window.__CSG_SSR_STATE__ : null;
    const ssrList = ssr && Array.isArray(ssr.projects) ? ssr.projects : [];
    for (const p of ssrList) pushProj(p);
    if (typeof window !== "undefined" && window.localStorage) {
      for (const key of ["csg_user_projects_v1", "csg_sidebar_projects"]) {
        try {
          const raw = window.localStorage.getItem(key);
          const parsed = raw ? JSON.parse(raw) : [];
          if (Array.isArray(parsed)) {
            for (const p of parsed) pushProj(p);
          }
        } catch {}
      }
    }
    if (typeof document !== "undefined") {
      const domRows = document.querySelectorAll("[data-project-slug], [data-project-name]");
      domRows.forEach((el) => {
        const name = (el.getAttribute("data-project-name") || el.getAttribute("data-project-slug") || "").trim();
        if (name) pushProj({ name });
      });
    }
  } catch {}
  return collected.length > 0 ? collected : SETTINGS_PROJECTS;
}

const SETTINGS_STORAGE_KEY = "csg.settings.state.v1";
const SYNC_SETTINGS_STORAGE_KEY = "csg.sync.settings.v1";
const FESTIVE_STORAGE_KEY = "agy.festive.v1";
const IDENTITY_STORAGE_KEY = "agy.identity.v1";

const SYNC_CATEGORIES_META = Object.freeze([
  { id: "accounts", stateKey: "syncCatAccounts", label: "Accounts & Keychain", description: "Encrypted provider credentials, API keys, and account pool." },
  { id: "conversations", stateKey: "syncCatConversations", label: "Conversations & History", description: "Chat threads, pinned items, and archived history." },
  { id: "settings", stateKey: "syncCatSettings", label: "Settings & Appearance", description: "Themes, wallpapers, shortcuts, and workspace defaults." },
  { id: "firejail", stateKey: "syncCatFirejail", label: "Firejail Sandboxes", description: "Host and remote sandbox profiles and proxy chains." },
  { id: "plugins", stateKey: "syncCatPlugins", label: "Plugins & MCP Servers", description: "Installed plugins, extensions, and MCP configurations." },
]);

const SYNC_FALLBACK_WORDLIST = Object.freeze([
  "anchor", "arch", "atlas", "badge", "basin", "beacon", "birch", "blade",
  "bloom", "border", "breeze", "bridge", "brook", "canyon", "cargo", "cedar",
  "chalk", "cipher", "cliff", "cloud", "clover", "cobalt", "comet", "coral",
  "crest", "delta", "drift", "ember", "falcon", "field", "flint", "forest",
  "forge", "frost", "garden", "glade", "grain", "grove", "harbor", "haven",
  "hazel", "helix", "hollow", "horizon", "ivory", "jasper", "kernel", "lantern",
  "larch", "ledge", "linen", "lotus", "maple", "meadow", "mesa", "mirror",
  "moss", "nectar", "north", "notch", "oak", "orbit", "orchid", "origin",
]);

function detectThisDeviceEntry() {
  let name = "This Browser";
  let platform = "Desktop";
  try {
    if (typeof navigator !== "undefined") {
      const ua = String(navigator.userAgent || "");
      const pf = String(navigator.platform || "");
      if (/iPhone|iPad|Android|Mobile/i.test(ua)) {
        platform = /iPad/i.test(ua) ? "Tablet" : "Mobile";
        name = /iPhone/i.test(ua) ? "iPhone" : /iPad/i.test(ua) ? "iPad" : "Android Device";
      } else if (/Mac/i.test(pf) || /Macintosh/i.test(ua)) {
        platform = "macOS";
        name = "Mac Desktop";
      } else if (/Win/i.test(pf) || /Windows/i.test(ua)) {
        platform = "Windows";
        name = "Windows Desktop";
      } else if (/Linux/i.test(pf) || /Linux/i.test(ua)) {
        platform = "Linux";
        name = "Linux Workstation";
      }
    }
  } catch {}
  return {
    id: "this-device",
    name,
    platform,
    lastSeen: "Active now",
    active: true,
    isThisDevice: true,
  };
}

function generateFallbackSyncWords() {
  const words = [];
  const count = 25;
  const listLen = SYNC_FALLBACK_WORDLIST.length;
  const buf = typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function"
    ? new Uint32Array(count)
    : null;
  if (buf) {
    crypto.getRandomValues(buf);
  }
  for (let i = 0; i < count; i += 1) {
    const idx = buf ? (buf[i] % listLen) : ((i * 7 + Date.now()) % listLen);
    words.push(SYNC_FALLBACK_WORDLIST[idx]);
  }
  return words;
}

function parseInlineSyncCode(raw) {
  const text = String(raw || "").trim();
  if (!text) return { ok: false, error: "Paste a 25-word recovery phrase or QR JSON payload." };
  if (text.startsWith("{")) {
    try {
      const obj = JSON.parse(text);
      if (!obj || typeof obj !== "object" || (!obj.enroll_code && !obj.chain_seed)) {
        return { ok: false, error: "JSON payload is missing enroll_code or chain_seed." };
      }
      return { ok: true, kind: "json", payload: obj };
    } catch {
      return { ok: false, error: "Sync code JSON could not be parsed." };
    }
  }
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length !== 25) {
    return { ok: false, error: `Expected 25 space-separated words, got ${words.length}.` };
  }
  for (let i = 0; i < words.length; i += 1) {
    if (!/^[a-z]+$/.test(words[i])) {
      return { ok: false, error: `Word #${i + 1} must contain lowercase ASCII letters only.` };
    }
  }
  return { ok: true, kind: "words", words };
}

function loadSyncSettings() {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      const raw = window.localStorage.getItem(SYNC_SETTINGS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") return parsed;
      }
    }
  } catch {}
  return {};
}

function saveSyncSettingsToStorage(payload) {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.setItem(SYNC_SETTINGS_STORAGE_KEY, JSON.stringify(payload));
    }
  } catch {}
}

function buildInlineSyncQrSvg(words) {
  if (typeof window !== "undefined") {
    if (typeof window.csgRenderQrSvg === "function") {
      try {
        const svg = window.csgRenderQrSvg(Array.isArray(words) ? words.join(" ") : String(words || ""));
        if (typeof svg === "string" && svg.includes("<svg")) return svg;
      } catch {}
    }
    if (window.csgQrSyncModal && typeof window.csgQrSyncModal.onRenderQrSvg === "function") {
      try {
        const svg = window.csgQrSyncModal.onRenderQrSvg(Array.isArray(words) ? words.join(" ") : String(words || ""));
        if (typeof svg === "string" && svg.includes("<svg")) return svg;
      } catch {}
    }
  }
  return "";
}
const FALLBACK_AVATAR_URL = "/ui/accounts/avatar.png";
const VALID_AVATAR_DATA_URL_RE = /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/i;
const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
const MAX_GIF_BYTES = Math.floor(1.5 * 1024 * 1024);

const J2W_SETTINGS_NODE = Object.freeze({
  paneSwitch: 201,
  searchFilter: 202,
  themePick: 203,
  toggleSwitch: 204,
  selectChange: 205,
  textEditorInput: 206,
});
const J2W_EV_CLICK = 1 << 1;
const J2W_EV_INPUT = 1 << 2;

function dispatchSettingsJs2Wasm(nodeId, eventMask, payload) {
  try {
    const client = typeof window !== "undefined" ? window.CSGJs2WasmClient : null;
    if (!client || typeof client.dispatchEvent !== "function") return;
    const raw = typeof payload === "string" ? payload : JSON.stringify(payload || {});
    Promise.resolve(client.dispatchEvent(nodeId, eventMask, raw)).catch(() => {});
  } catch {}
}

function getLocalStorageSafe() {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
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
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          return parsed;
        }
      }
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
        colorsExpanded,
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
        projectsExpanded,
        jailsExpanded,
        permSubview,
        browserSubview,
        recordingShortcutId,
        recordingShortcutIdx,
        modsQuery,
        feedbackSubmitting,
        feedbackAttachmentName,
        feedbackStatus,
        feedbackStatusKind,
        newOutsideSandboxCmd,
        syncCodeVisible,
        syncJoinOpen,
        syncLeaveConfirmOpen,
        syncJoinDraft,
        syncJoinError,
        syncBusy,
        syncFeedback,
        syncFeedbackKind,
        syncQrSvg,
        syncSshMenuOpen,
        syncPullBusy,
        syncPullFeedback,
        syncPullFeedbackKind,
        syncRemoteTargets,
        syncRemoteTargetsLoaded,
        accountsRefreshing,
        accountsAddOpen,
        accountsAddPanel,
        accountsAddStatus,
        accountsAddStatusError,
        accountsAddBusy,
        accountsAddMmRegion,
        accountsAddGoogleSessionId,
        accountsAddGoogleUrl,
        accountsAddDeviceFlow,
        accountsEditingId,
        accountsRemovedIds,
        ...persist
      } = state;
      persist.queuedMessageBehavior = normalizeQueueBehavior(
        state.queuedMessages || state.queuedMessageBehavior
      );
      try {
        window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(persist));
      } catch (err) {
        const isQuota = Boolean(
          err && (err.name === "QuotaExceededError" || err.name === "NS_ERROR_DOM_QUOTA_REACHED" || err.code === 22 || err.code === 1014)
        );
        if (isQuota && typeof persist.bgCustomUrl === "string" && persist.bgCustomUrl.length > 256) {
          try {
            window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify({ ...persist, bgCustomUrl: "" }));
            showSettingsToast("Storage quota full: saved settings without oversized custom wallpaper.", "warning");
            return;
          } catch {}
        }
        if (isQuota) {
          showSettingsToast("Browser storage quota exceeded; settings could not be saved.", "warning");
        }
      }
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

const MOBILE_BREAKPOINT_PX = 767;

function isMobileViewport() {
  return typeof window !== "undefined" && window.innerWidth <= MOBILE_BREAKPOINT_PX;
}

function shouldUseCustomSettings() {
  try {
    return typeof window !== "undefined" && Boolean(window.CSGVdomApplier?.shouldUseCustom?.("settings"));
  } catch {
    return false;
  }
}

const CSG_SURF_ID_SETTINGS = 5;

export function mountSettingsModal(rootEl, opts = {}) {
  if (!rootEl) return null;

  const saved = opts.disablePersist ? {} : loadPersistedSettings();
  const savedSync = opts.disablePersist ? {} : loadSyncSettings();
  const savedSyncCats = savedSync.categories && typeof savedSync.categories === "object" ? savedSync.categories : {};
  const savedFestive = opts.disablePersist
    ? { ...resolveDefaultFestiveState(), userConfigured: false }
    : resolveFestivePrefs(getLocalStorageSafe());
  const savedIdentity = opts.disablePersist ? { displayName: "", planBadge: "", maskNativeIdentity: true, avatarDataUrl: FALLBACK_AVATAR_URL, hasCustomAvatar: false } : loadIdentityPrefs();
  const scrollByTab = new Map();
  let lastFocusedBeforeOpen = null;
  let firejailPanelHandle = null;
  let firejailMountSeq = 0;
  let voicePanelHandle = null;
  let voiceMountSeq = 0;
  let syncSshOutsideClickHandler = null;
  function clearSyncSshOutsideClick() {
    if (syncSshOutsideClickHandler) {
      document.removeEventListener("click", syncSshOutsideClickHandler, true);
      syncSshOutsideClickHandler = null;
    }
    if (typeof window !== "undefined" && window.CSGOverlayCoordinator && typeof window.CSGOverlayCoordinator.pop === "function") {
      window.CSGOverlayCoordinator.pop("sync-ssh-menu");
    }
  }
  let oauthPollTimer = null;
  let oauthDevicePollTimer = null;
  let oauthMessageHandler = null;
  let oauthLogoSeq = 0;

  function stopAccountsOAuthPolls() {
    if (oauthPollTimer) {
      clearInterval(oauthPollTimer);
      oauthPollTimer = null;
    }
    if (oauthDevicePollTimer) {
      clearInterval(oauthDevicePollTimer);
      oauthDevicePollTimer = null;
    }
    if (oauthMessageHandler && typeof window !== "undefined") {
      window.removeEventListener("message", oauthMessageHandler);
      oauthMessageHandler = null;
    }
  }

  function resetAccountsAddState() {
    stopAccountsOAuthPolls();
    state.accountsAddOpen = false;
    state.accountsAddPanel = "";
    state.accountsAddStatus = "";
    state.accountsAddStatusError = false;
    state.accountsAddBusy = false;
    state.accountsAddGoogleSessionId = "";
    state.accountsAddGoogleUrl = "";
    state.accountsAddDeviceFlow = null;
  }

  function syncAccountsAddOverlay() {
    if (typeof window === "undefined" || !window.CSGOverlayCoordinator) return;
    if (state.accountsAddOpen && state.open && state.activeTab === "accounts") {
      if (typeof window.CSGOverlayCoordinator.push === "function") {
        window.CSGOverlayCoordinator.push("accounts-add-form", () => {
          if (!state.accountsAddOpen) return;
          resetAccountsAddState();
          render();
        });
      }
    } else if (typeof window.CSGOverlayCoordinator.pop === "function") {
      window.CSGOverlayCoordinator.pop("accounts-add-form");
    }
  }
  const initialTheme = saved.theme || opts.theme || CSG_DEFAULT_APPEARANCE.theme;
  const initialQueuedBehavior = normalizeQueueBehavior(
    saved.queuedMessageBehavior || saved.queuedMessages || "queue"
  );
  const explicitInitTab = String(opts.activeTab || opts.tab || opts.pane || "").trim().toLowerCase();

  const state = {
    open: opts.open !== false,
    activeTab: opts.activeTab || opts.tab || opts.pane || saved.activeTab || "general",
    mobileView: (explicitInitTab && explicitInitTab !== "general") ? "detail" : "list",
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
    showBrowserTabBar: (() => {
      try {
        if (typeof window !== "undefined" && window.localStorage) {
          const vis = window.localStorage.getItem("csg.tabstrip.visible");
          if (vis === "0") return false;
          if (vis === "1") return true;
        }
      } catch {}
      return saved.showBrowserTabBar !== undefined ? Boolean(saved.showBrowserTabBar) : true;
    })(),
    browserTabs: opts.browserTabs || saved.browserTabs || CSG_DEFAULT_APPEARANCE.browserTabs,
    sidebarVisible: saved.sidebarVisible !== undefined ? Boolean(saved.sidebarVisible) : true,
    sidebarPosition: opts.sidebar || saved.sidebarPosition || CSG_DEFAULT_APPEARANCE.sidebar,
    themeFilter: "all",
    colorsExpanded: false,
    bgSearchQuery: "",
    bgCustomUrl: sanitizeBgCustomUrl(saved.bgCustomUrl, { allowData: true, allowBlob: false }),
    accentOverride: saved.accentOverride || "",
    bgOverride: saved.bgOverride || "",
    ribbonOverride: saved.ribbonOverride || "",
    moveActiveSessionFirstOnType: saved.moveActiveSessionFirstOnType !== undefined
      ? Boolean(saved.moveActiveSessionFirstOnType)
      : (() => {
          try {
            return Boolean(
              typeof window !== "undefined" &&
              window.localStorage &&
              window.localStorage.getItem("csg.tabstrip.moveActiveFirstOnType") === "1"
            );
          } catch {
            return false;
          }
        })(),
    contrast: saved.contrast || "Default",
    font: saved.font || "Google Sans",
    fontSize: saved.fontSize || "14px",
    seasonalHatToggle: Boolean(saved.seasonalHatToggle),
    snowOverChatbar: Boolean(savedFestive.snow) && (initialTheme === "tmobile-card" || initialTheme === "christmas" || initialTheme === "darcy-pink" || initialTheme === "pink" || initialTheme === "snow"),
    festiveSnow: savedFestive.snow,
    festiveFrost: savedFestive.frost,
    festiveChristmasHat: savedFestive.christmasHat,
    festiveUserConfigured: Boolean(savedFestive.userConfigured),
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
    permSandboxMode: Boolean(saved.permSandboxMode),
    browserJsPolicy: saved.browserJsPolicy || "Always Proceed",
    browserIntegrated: saved.browserIntegrated !== undefined ? saved.browserIntegrated : true,
    browserStreamMode: saved.browserStreamMode || "SSH Stream",
    lowIdleMemoryMode: saved.lowIdleMemoryMode !== undefined ? saved.lowIdleMemoryMode : true,
    udpTransportPrimary: saved.udpTransportPrimary !== undefined ? saved.udpTransportPrimary : true,
    projects: getInitialProjects(opts.projects),
    projectsLoaded: false,
    projectsExpanded: false,
    jailsExpanded: false,
    telemetryEnabled: saved.telemetryEnabled !== undefined ? saved.telemetryEnabled : false,
    marketingEmails: Boolean(saved.marketingEmails),
    hideNameAndEmail: Boolean(saved.hideNameAndEmail),
    themeCodePreview: Boolean(saved.themeCodePreview),
    darkThemeAdvancedOpen: false,
    holywispEnvs: [],
    holywispEnvsLoaded: false,
    holywispEnvStatus: "",
    holywispNewEnvName: "",
    syncStatus: savedSync.chainActive ? "Sync Chain Active" : (savedSync.mode === "local" ? "Local Only" : "Ready"),
    syncedDevices: (() => {
      const fromOpts = Array.isArray(opts.syncedDevices) ? opts.syncedDevices : null;
      const fromSaved = Array.isArray(savedSync.devices) ? savedSync.devices : null;
      const base = (fromOpts && fromOpts.length > 0) ? fromOpts : (fromSaved && fromSaved.length > 0 ? fromSaved : []);
      if (base.some((d) => d && d.isThisDevice)) return base.map((d) => ({ ...d }));
      return [detectThisDeviceEntry(), ...base.map((d) => ({ ...d }))];
    })(),
    syncChainActive: typeof savedSync.chainActive === "boolean" ? savedSync.chainActive : Boolean((savedSync.mode || saved.accountsMode || "server") === "server"),
    syncServerUrl: (() => {
      let queryApi = "";
      try {
        if (typeof window !== "undefined" && window.location && window.location.search) {
          const q = String(new URLSearchParams(window.location.search).get("api") || "").trim();
          if (q && /^https?:\/\//i.test(q)) queryApi = q.replace(/\/+$/, "");
        }
      } catch {}
      const configured =
        queryApi ||
        (opts && typeof opts.apiBase === "string" && opts.apiBase.trim().replace(/\/+$/, "")) ||
        (typeof window !== "undefined" && typeof window.__CSG_SYNC_API_BASE__ === "string" && window.__CSG_SYNC_API_BASE__.trim().replace(/\/+$/, "")) ||
        (typeof window !== "undefined" && typeof window.__CSG_API_BASE__ === "string" && window.__CSG_API_BASE__.trim().replace(/\/+$/, "")) ||
        "";
      if (typeof savedSync.serverUrl === "string" && savedSync.serverUrl.trim()) {
        const savedTrim = savedSync.serverUrl.trim().replace(/\/+$/, "");
        const locOrigin = (typeof window !== "undefined" && window.location && window.location.origin) ? String(window.location.origin).replace(/\/+$/, "") : "";
        if (configured && savedTrim === locOrigin) return configured;
        return savedTrim;
      }
      return configured || (typeof window !== "undefined" && window.location && window.location.origin ? String(window.location.origin) : "");
    })(),
    syncLastSynced: typeof savedSync.lastSynced === "string" ? savedSync.lastSynced : (saved.accountsLastSynced || "Never"),
    syncLastError: "",
    syncEverything: typeof savedSync.syncEverything === "boolean" ? savedSync.syncEverything : true,
    syncCatAccounts: typeof savedSyncCats.accounts === "boolean" ? savedSyncCats.accounts : true,
    syncCatConversations: typeof savedSyncCats.conversations === "boolean" ? savedSyncCats.conversations : true,
    syncCatSettings: typeof savedSyncCats.settings === "boolean" ? savedSyncCats.settings : true,
    syncCatFirejail: typeof savedSyncCats.firejail === "boolean" ? savedSyncCats.firejail : true,
    syncCatPlugins: typeof savedSyncCats.plugins === "boolean" ? savedSyncCats.plugins : true,
    syncRecoveryWords: Array.isArray(savedSync.recoveryWords) && savedSync.recoveryWords.length === 25 ? savedSync.recoveryWords.slice() : [],
    syncQrSvg: "",
    syncCodeVisible: false,
    syncJoinOpen: false,
    syncLeaveConfirmOpen: false,
    syncJoinDraft: "",
    syncJoinError: "",
    syncBusy: false,
    syncFeedback: "",
    syncFeedbackKind: "info",
    syncRemoteTargets: (() => {
      const prefs = loadSshSyncPrefs();
      const base = [];
      if (prefs.host) {
        base.push({
          id: prefs.host,
          kind: "ssh",
          host: prefs.host,
          user: prefs.user || "",
          port: prefs.port || "22",
          label: `SSH: ${prefs.host}`,
          desc: "SSH Host",
        });
      }
      return base;
    })(),
    syncRemoteTargetsLoaded: false,
    syncSelectedTargetId: (() => {
      const prefs = loadSshSyncPrefs();
      return prefs.selectedId || prefs.host || "";
    })(),
    syncSshMenuOpen: false,
    syncCustomSshOpen: false,
    syncPullBusy: false,
    syncPullFeedback: "",
    syncPullFeedbackKind: "info",
    syncKeychainAccounts: loadKeychainAccounts(),
    feedbackType: "Bug Report",
    feedbackDescription: "",
    feedbackSteps: "",
    feedbackIncludeDiag: true,
    feedbackAttachmentName: "",
    feedbackSubmitting: false,
    feedbackStatus: "",
    feedbackStatusKind: "",
    shortcutOverrides: saved.shortcutOverrides && typeof saved.shortcutOverrides === "object" ? saved.shortcutOverrides : {},
    recordingShortcutId: "",
    recordingShortcutIdx: -1,
    permSubview: "",
    firejailJails: [],
    firejailLoaded: false,
    firejailConfigPath: "",
    firejailAvailable: false,
    firejailActiveMode: "host",
    firejailActiveJail: "",
    firejailSource: "",
    firejailError: "",
    firejailStatus: "",
    firejailLastShell: "",
    firejailBusy: false,
    toolPermissions: Array.isArray(saved.toolPermissions) ? saved.toolPermissions : [
      { id: "file_read", label: "File Read", description: "Read files inside workspace directories", mode: "Allow" },
      { id: "file_write", label: "File Write & Edit", description: "Create or modify files in workspace", mode: "Ask" },
      { id: "terminal", label: "Terminal Commands", description: "Execute shell commands in workspace", mode: "Ask" },
      { id: "mcp", label: "MCP Server Tools", description: "Invoke connected MCP server tools", mode: "Allow" },
      { id: "web_fetch", label: "Web Search & Fetch", description: "Search the web and read URLs", mode: "Allow" },
    ],
    networkRules: Array.isArray(saved.networkRules) ? saved.networkRules : [
      { id: "nr-1", pattern: "https://*.googleapis.com/*", action: "Allow" },
      { id: "nr-2", pattern: "https://github.com/*", action: "Allow" },
    ],
    newNetworkPattern: "",
    newNetworkAction: "Allow",
    browserSubview: "",
    browserRules: Array.isArray(saved.browserRules) ? saved.browserRules : [
      { id: "br-1", pattern: "http://127.0.0.1:*", action: "Allow" },
      { id: "br-2", pattern: "https://localhost:*", action: "Allow" },
    ],
    newBrowserPattern: "",
    newBrowserAction: "Allow",
    outsideSandboxCommands: Array.isArray(saved.outsideSandboxCommands) ? saved.outsideSandboxCommands : [],
    newOutsideSandboxCmd: "",
    convExpandedBreakdowns: {},
    modsQuery: "",
    modsState: (() => {
      const def = {};
      for (const m of SETTINGS_MOD_DEFINITIONS) def[m.id] = Boolean(m.defaultEnabled);
      try {
        if (typeof window !== "undefined" && window.localStorage) {
          const raw = JSON.parse(window.localStorage.getItem("agy.mods.v1") || "null");
          if (raw && typeof raw === "object") {
            for (const k of Object.keys(def)) {
              if (typeof raw[k] === "boolean") def[k] = raw[k];
            }
          }
        }
      } catch {}
      if (saved.modsState && typeof saved.modsState === "object") {
        for (const k of Object.keys(def)) {
          if (typeof saved.modsState[k] === "boolean") def[k] = saved.modsState[k];
        }
      }
      return def;
    })(),
    accountsMode: (savedSync.mode === "local" || savedSync.mode === "server") ? savedSync.mode : (saved.accountsMode || "server"),
    accountsSshHost: saved.accountsSshHost || "",
    accountsSshUser: saved.accountsSshUser || "",
    accountsSshPort: saved.accountsSshPort || "22",
    accountsLastSynced: saved.accountsLastSynced || "Never",
    accountsLastError: "",
    accountsLocalLabel: "",
    accountsHidePii: typeof savedSync.hideAccountPii === "boolean" ? savedSync.hideAccountPii : Boolean(saved.accountsHidePii),
    accountsAutoSwitch: saved.accountsAutoSwitch !== false,
    accountsActiveId: typeof saved.accountsActiveId === "string" ? saved.accountsActiveId : "",
    accountsNicknames: saved.accountsNicknames && typeof saved.accountsNicknames === "object" ? { ...saved.accountsNicknames } : {},
    accountsOverrides: saved.accountsOverrides && typeof saved.accountsOverrides === "object" ? { ...saved.accountsOverrides } : {},
    accountsProfiles: Array.isArray(saved.accountsProfiles) ? saved.accountsProfiles : [],
    mmEnabled: Boolean(saved.mmEnabled),
    mmWorkflowMode: saved.mmWorkflowMode || "active_inactive",
    mmActiveMonitor: saved.mmActiveMonitor || "Monitor 1",
    mmRearrangeOnChat: saved.mmRearrangeOnChat !== false,
    mmAutoMoveIdle: Boolean(saved.mmAutoMoveIdle),
    mmIdleGrace: saved.mmIdleGrace || "30s",
    cosRunning: true,
    cosPort: 38291,
    cosRoots: Array.isArray(saved.cosRoots) ? saved.cosRoots : [],
    cosNewRoot: "",
    cosCapFs: saved.cosCapFs !== undefined ? Boolean(saved.cosCapFs) : true,
    cosCapTerminal: saved.cosCapTerminal !== undefined ? Boolean(saved.cosCapTerminal) : true,
    cosCapBrowser: saved.cosCapBrowser !== undefined ? Boolean(saved.cosCapBrowser) : true,
    cosCapClipboard: Boolean(saved.cosCapClipboard),
    cosPlugins: Array.isArray(saved.cosPlugins) ? saved.cosPlugins : [
      { id: "git-sync", label: "Git Workspace Sync", enabled: true },
      { id: "file-watch", label: "File Watcher", enabled: true },
      { id: "session-handoff", label: "Session Handoff", enabled: true },
    ],
    cosUiAuto: Boolean(saved.cosUiAuto),
    cosUiConfirm: saved.cosUiConfirm !== undefined ? Boolean(saved.cosUiConfirm) : true,
    cosCompactThreshold: saved.cosCompactThreshold || "80%",
    cosMaxIdleSessions: saved.cosMaxIdleSessions || "5",
    cosMcpEnabled: saved.cosMcpEnabled !== undefined ? Boolean(saved.cosMcpEnabled) : true,
    personaModels: saved.personaModels && typeof saved.personaModels === "object" ? saved.personaModels : {
      default: "Gemini Neon Medium",
      researcher: "Gemini Neon High",
      reviewer: "Claude Sonnet 4.6",
    },
    opencodeFreeEnabled: saved.opencodeFreeEnabled !== undefined ? Boolean(saved.opencodeFreeEnabled) : true,
    freebuffEnabled: saved.freebuffEnabled !== undefined ? Boolean(saved.freebuffEnabled) : true,
    chatgptModelsEnabled: Boolean(saved.chatgptModelsEnabled),
    availableModels: [],
    modelsSysPromptLines: Array.isArray(saved.modelsSysPromptLines) ? saved.modelsSysPromptLines : [
      "Follow workspace AGENTS.md rules strictly.",
      "Keep responses concise and link referenced files.",
    ],
    modelsNewPromptLine: "",
    usage: opts.usage || defaultUsageData(),
    usageLoaded: false,
    usageLoading: false,
    usageLiveStats: null,
    customInstructionsAboutYou: typeof saved.customInstructionsAboutYou === "string" ? saved.customInstructionsAboutYou : "",
    customInstructionsStyle: typeof saved.customInstructionsStyle === "string" ? saved.customInstructionsStyle : "",
    customInstructionsPersona: typeof saved.customInstructionsPersona === "string" ? saved.customInstructionsPersona : "default",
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
    if (!applyUsagePayloadToTarget(state.usage, data, formatResetCountdown)) return;
    if (data && (data.conversations_total !== undefined || data.steps_total !== undefined || data.reset_in_seconds !== undefined || data.requests_total !== undefined || data.tokens_in !== undefined || data.tokens_out !== undefined)) {
      state.usageLiveStats = {
        conversationsTotal: Number(data.conversations_total) || 0,
        conversationsRunning: Number(data.conversations_running) || 0,
        stepsTotal: Number(data.steps_total) || 0,
        requestsTotal: Number(data.requests_total != null ? data.requests_total : data.requests_5h) || 0,
        tokensIn: Number(data.tokens_in) || 0,
        tokensOut: Number(data.tokens_out) || 0,
        source: String(data.source || "live"),
        resetIn: formatResetCountdown(data.reset_in_seconds),
        resetAtEpoch: Number(data.reset_at_epoch) || 0,
      };
    }
  }

  async function fetchLiveUsage(force = false) {
    if ((!force && state.usageLoaded) || opts.disableFetch) return;
    const shared = typeof window !== "undefined" ? window.__CSG_USAGE_CACHE__ : null;
    if (!force && shared && shared.data && typeof shared.data === "object") {
      applyLiveUsagePayload(shared.data);
      if (Date.now() - (Number(shared.at) || 0) < 15000) {
        state.usageLoaded = true;
        if (state.open) render();
        return;
      }
    }
    if (typeof fetch !== "function") return;
    state.usageLoaded = true;
    state.usageLoading = true;
    if (state.open && state.activeTab === "usage") render();
    let gotLive = false;
    try {
      const resp = await fetch(resolveUsageApiUrl(), { credentials: "include", cache: "no-store" }).catch(() => null);
      if (resp && resp.ok) {
        const data = await resp.json();
        if (data && typeof data === "object" && data.ok !== false) {
          gotLive = true;
          if (typeof window !== "undefined") {
            window.__CSG_USAGE_CACHE__ = { data, at: Date.now() };
          }
          applyLiveUsagePayload(data);
        }
      }
    } catch {}
    if (!gotLive && typeof window !== "undefined") {
      try {
        const localData = typeof window.csgBuildLocalUsagePayload === "function"
          ? window.csgBuildLocalUsagePayload()
          : (typeof window.csgFetchUsage === "function" ? await window.csgFetchUsage(force) : null);
        if (localData && typeof localData === "object") {
          window.__CSG_USAGE_CACHE__ = { data: localData, at: Date.now() };
          applyLiveUsagePayload(localData);
        }
      } catch {}
    }
    state.usageLoading = false;
    if (state.open) render();
  }

  function openQrSyncModal(mode) {
    if (typeof window === "undefined") return;
    const raiseAboveSettings = () => {
      if (typeof document === "undefined") return;
      const modal = document.getElementById("qr-sync-modal");
      if (modal) {
        modal.style.position = "fixed";
        modal.style.inset = "0";
        modal.style.zIndex = "2147482100";
      }
    };
    const openNow = () => {
      if (typeof window.csgOpenQrSync === "function") {
        const res = window.csgOpenQrSync({ mode });
        raiseAboveSettings();
        if (res && typeof res.then === "function") res.then(raiseAboveSettings, () => {});
        return true;
      }
      if (window.csgQrSyncModal && typeof window.csgQrSyncModal.open === "function") {
        const res = window.csgQrSyncModal.open(null, mode);
        raiseAboveSettings();
        if (res && typeof res.then === "function") res.then(raiseAboveSettings, () => {});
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
      return { ok: false, status: 0, tools: [] };
    }
    const ctrl = typeof AbortController === "function" ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 3500) : null;
    try {
      const resp = await fetch("/api/mcp/holywisp/tools", {
        method: "GET",
        credentials: "same-origin",
        headers: { Accept: "application/json" },
        signal: ctrl ? ctrl.signal : undefined,
      });
      const text = await resp.text();
      let parsed = null;
      try { parsed = JSON.parse(text); } catch {}
      if (!resp.ok || !parsed || !parsed.ok) {
        return { ok: false, status: resp.status, tools: [] };
      }
      return { ok: true, status: resp.status, tools: Array.isArray(parsed.tools) ? parsed.tools : [] };
    } catch {
      return { ok: false, status: 0, tools: [] };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function callHolywispMcp(toolName, args = {}) {
    if (typeof fetch !== "function" || opts.disableFetch) {
      return { ok: false, status: 0, error: "fetch_unavailable" };
    }
    const ctrl = typeof AbortController === "function" ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 3500) : null;
    try {
      const resp = await fetch("/api/mcp/holywisp/call", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ name: toolName, arguments: args }),
        signal: ctrl ? ctrl.signal : undefined,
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
      return { ok: true, status: resp.status, result: inner };
    } catch {
      return { ok: false, status: 0, error: "timeout_or_offline" };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function refreshHolywispEnvs(fromRender = false) {
    if (opts.disableFetch || typeof fetch !== "function") {
      state.holywispEnvsLoaded = true;
      state.holywispEnvStatus = "No active holyWisp environments available offline.";
      return;
    }
    state.holywispEnvsLoaded = true;
    state.holywispEnvStatus = "Loading environments...";
    if (!fromRender && state.open && state.activeTab === "environments") render();
    try {
      const toolsInfo = await fetchHolywispTools();
      if (!toolsInfo.ok) {
        if (toolsInfo.status === 401) {
          state.holywispEnvStatus = "Connect to a trusted device to manage holyWisp environments.";
        } else if (toolsInfo.status === 404) {
          state.holywispEnvStatus = "No holyWisp environments configured on this host.";
        } else {
          state.holywispEnvStatus = "holyWisp MCP bridge is not connected right now.";
        }
        if (state.open && state.activeTab === "environments") render();
        return;
      }
      const res = await callHolywispMcp("hw_env_list", {});
      if (res.ok) {
        const raw = res.result;
        const list = Array.isArray(raw) ? raw : (raw && Array.isArray(raw.environments) ? raw.environments : (raw && Array.isArray(raw.envs) ? raw.envs : []));
        state.holywispEnvs = list;
        state.holywispEnvStatus = list.length ? `${list.length} environment(s) loaded` : "No active holyWisp environments";
      } else if (res.status === 401) {
        state.holywispEnvStatus = "Connect to a trusted device to manage holyWisp environments.";
      } else if (res.status === 404) {
        state.holywispEnvStatus = "No holyWisp environments configured on this host.";
      } else {
        state.holywispEnvStatus = "No active holyWisp environments available right now.";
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
            <div class="text-sm font-medium text-foreground">No SSH hosts connected</div>
            <div class="text-xs text-muted-foreground">Add or connect an SSH host via Remote Hub.</div>
          </div>
          <button type="button" class="csg-select-pill whitespace-nowrap shrink-0" style="flex-shrink:0;white-space:nowrap;" data-btn-event="${SETTINGS_EVENT_IDS.ENV_CONNECT_DEVBOX}">Open Remote Hub</button>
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
          const path = typeof p === "string" ? "" : (p.path || p.root || p.workspacePath || "");
          return { slug: name, label: name, path };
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
        if (typeof window.__agyTabStrip.setTabBarPosition === "function") window.__agyTabStrip.setTabBarPosition(tabPos === "bottom" ? "bottom" : "top");
        if (typeof window.__agyTabStrip.setTabBarEnabled === "function") window.__agyTabStrip.setTabBarEnabled(tabbarEnabled);
        if (typeof window.__agyTabStrip.setSidebarPosition === "function") window.__agyTabStrip.setSidebarPosition(sbPos === "right" ? "right" : "left");
        if (typeof window.__agyTabStrip.setSidebarVisible === "function") window.__agyTabStrip.setSidebarVisible(sbVisible);
      }
      if (typeof window !== "undefined" && window.localStorage) {
        window.localStorage.setItem("csg.tabstrip.moveActiveFirstOnType", state.moveActiveSessionFirstOnType ? "1" : "0");
        window.localStorage.setItem("csg.tabstrip.position", tabPos);
        window.localStorage.setItem("csg.tabstrip.visible", tabbarEnabled ? "1" : "0");
        window.localStorage.setItem("csg.sidebar.side", sbPos);
        window.localStorage.setItem("csg.sidebar.visible", sbVisible ? "1" : "0");
        window.localStorage.setItem("csg.sidebar.collapsed", sbVisible ? "0" : "1");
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

  function applyFestiveEffectsToDocument(isUserAction = false) {
    if (isUserAction) {
      state.festiveUserConfigured = true;
    }
    const festive = {
      snow: Boolean(state.festiveSnow),
      frost: Boolean(state.festiveFrost),
      christmasHat: Boolean(state.festiveChristmasHat),
    };
    state.snowOverChatbar = festive.snow && (
      state.theme === "tmobile-card" ||
      state.theme === "christmas" ||
      state.theme === "pink" ||
      state.theme === "darcy-pink" ||
      state.theme === "snow"
    );
    try {
      if (state.festiveUserConfigured && !opts.disablePersist && typeof window !== "undefined" && window.localStorage) {
        window.localStorage.setItem(FESTIVE_STORAGE_KEY, JSON.stringify({ ...festive, userConfigured: true }));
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
            customMediaUrl: sanitizeBgCustomUrl(state.bgCustomUrl, { allowData: true, allowBlob: true }),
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
      const prevWallpaper = state.wallpaper;
      state.colorBg = resolved.bg;
      state.colorFg = resolved.fg;
      state.colorAccent = resolved.accent;
      state.ribbon = resolved.ribbon;
      if (themeOpts.syncRecommendedBg) {
        if (resolved.recommendedBg) {
          state.wallpaper = resolved.recommendedBg;
        } else if (resolved.light || resolved.native) {
          state.wallpaper = "none";
        } else if (state.wallpaper === "tmobile-velvet") {
          state.wallpaper = "none";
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
          if (themeOpts.syncRecommendedBg && state.wallpaper !== prevWallpaper) {
            window.dispatchEvent(new CustomEvent("csg:wallpaper-changed", {
              detail: { id: state.wallpaper, wallpaper: state.wallpaper },
            }));
          }
        }
      } catch {}
    }
    state.snowOverChatbar = Boolean(state.festiveSnow) && (state.theme === "tmobile-card" || state.theme === "christmas" || state.theme === "pink" || state.theme === "darcy-pink" || state.theme === "snow");
  }

  function applyTypographyPrefsToDocument() {
    if (typeof document === "undefined" || !document.documentElement) return;
    const root = document.documentElement;
    if (state.font) {
      root.style.setProperty("--csg-font-family", String(state.font));
    }
    if (state.fontSize) {
      root.style.setProperty("--csg-font-size", String(state.fontSize));
    }
    root.setAttribute("data-csg-contrast", String(state.contrast || "Default").toLowerCase());
  }

  function renderAppearancePane(pane) {
    const q = state.searchQuery.trim().toLowerCase();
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
    const curFilter = state.themeFilter || "all";
    const curPointer = state.pointer || CSG_DEFAULT_APPEARANCE.pointer || "subtle";
    const colorsOpen = Boolean(state.colorsExpanded);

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

    const renderApSwitchRow = (key, title, desc, checked, eventId) => {
      const slug = key.replace(/[^a-z0-9]+/gi, "-").toLowerCase();
      const lblId = `csg-ap-lbl-${slug}`;
      const descId = `csg-ap-desc-${slug}`;
      return `
        <div class="csg-settings-row">
          <div class="min-w-0 flex-1 flex flex-col gap-0.5">
            <div id="${lblId}" class="text-sm font-medium text-foreground">${escHtml(title)}</div>
            <div id="${descId}" class="text-xs text-muted-foreground">${escHtml(desc)}</div>
          </div>
          <button type="button" role="switch" aria-checked="${checked ? "true" : "false"}"
            aria-labelledby="${lblId}" aria-describedby="${descId}"
            class="csg-switch" data-switch="${escHtml(key)}" data-event-id="${eventId}">
            <span class="csg-switch-thumb" aria-hidden="true"></span>
          </button>
        </div>`;
    };

    const seasonalNote = state.festiveUserConfigured
      ? "Manual override active"
      : "Auto-on in December, off Jan-Nov";

    const festiveRowsHtml = [
      ["festiveSnow", "Holiday Snow", "Gentle snowfall overlay in compatible themes."],
      ["festiveFrost", "Composer Frost", "Subtle frost trim around the message composer."],
      ["festiveChristmasHat", "Christmas Hat", "Small seasonal hat accent on app icons."],
    ].map(([key, lbl, desc]) => renderApSwitchRow(key, lbl, desc, Boolean(state[key]), SETTINGS_EVENT_IDS.SNOW_TOGGLE)).join("");

    const dedupNativeControls = [];
    for (const grp of pane.groups) {
      for (const c of grp.controls) {
        const ctrlKey = c.stateKey || c.key || c.id;
        if (ctrlKey === "theme" || ctrlKey === "seasonalTouches" || ctrlKey === "seasonalHatToggle" || ctrlKey === "darkPreset" || c.kind === "color") continue;
        if (q && !(c.label.toLowerCase().includes(q) || (c.description || "").toLowerCase().includes(q) || grp.title.toLowerCase().includes(q))) {
          continue;
        }
        dedupNativeControls.push(c);
      }
    }
    const typographyCodePreviewHtml = state.themeCodePreview
      ? `<div class="csg-settings-row" style="flex-direction:column;align-items:stretch;gap:6px;">
           <div class="text-xs font-medium text-muted-foreground">Live Code Preview</div>
           <pre style="margin:0;padding:10px;border-radius:8px;background:var(--background);border:1px solid var(--border);font-family:'Google Sans Code',ui-monospace,monospace;font-size:12px;line-height:18px;color:var(--foreground);overflow-x:auto;">const theme = { name: "${escHtml(canonicalTheme)}", accent: "${escHtml(activeAccent)}" };</pre>
         </div>`
      : "";
    const typographyCardHtml = dedupNativeControls.length > 0
      ? `
        <section class="csg-ap-section" data-agy-appearance-typography="1">
          <div class="csg-ap-section-head">
            <h3 class="csg-ap-section-title">Typography &amp; Chat</h3>
          </div>
          <div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">
            ${dedupNativeControls.map(renderControl).join("")}
            ${typographyCodePreviewHtml}
          </div>
        </section>`
      : "";

    return `
      <div data-role="settings-fullscreen-breadcrumbs" style="display:none;">Settings / ${escHtml(pane.title)}</div>
      <h2 id="csg-pane-title" data-role="settings-title-bar-text" class="m-0 text-xl text-foreground" style="font-size:20px;font-weight:450;line-height:28px;letter-spacing:-0.3px;margin:0 0 4px 0;">${escHtml(pane.title)}</h2>
      <div id="csg-pane-subtitle" style="font-size:14px;line-height:20px;color:var(--muted-foreground);margin-bottom:20px;">${escHtml(pane.subtitle)}</div>

      <div id="agy-appearance-panel">
        <section class="csg-ap-section" data-agy-appearance-theme="1">
          <div class="csg-ap-section-head">
            <h3 class="csg-ap-section-title">Theme</h3>
            <div class="csg-ap-row-controls">
              <button type="button" class="csg-select-pill whitespace-nowrap shrink-0" data-ap-theme-default="1" title="Reset to default theme">Default</button>
              <div class="csg-segmented" role="group" aria-label="Filter themes">
                <button type="button" aria-pressed="${curFilter === "all" ? "true" : "false"}" data-ap-theme-filter="all">All</button>
                <button type="button" aria-pressed="${curFilter === "light" ? "true" : "false"}" data-ap-theme-filter="light">Light</button>
                <button type="button" aria-pressed="${curFilter === "dark" ? "true" : "false"}" data-ap-theme-filter="dark">Dark</button>
              </div>
            </div>
          </div>
          <div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden">
            <div class="csg-ap-grid-wrap">
              <div class="agy-theme-grid">${themeCardsHtml}</div>
            </div>
            <div class="csg-ap-colors-collapse">
              <div class="csg-settings-row" style="border-top:1px solid var(--border);border-bottom:none;">
                <div class="min-w-0 flex-1 flex flex-col gap-0.5">
                  <div class="text-sm font-medium text-foreground">Colors</div>
                  <div class="text-xs text-muted-foreground">Override accent, background, or shader tint.</div>
                </div>
                <div class="csg-ap-row-controls">
                  <span class="csg-ap-colors-dots" aria-hidden="true">
                    <span class="csg-ap-colors-dot" style="background:${escHtml(activeAccent)};"></span>
                    <span class="csg-ap-colors-dot" style="background:${escHtml(activeBg)};"></span>
                    <span class="csg-ap-colors-dot" style="background:${escHtml(activeRibbon)};"></span>
                  </span>
                  ${hasAnyOverride ? `<button type="button" class="csg-select-pill whitespace-nowrap shrink-0" data-ap-color-reset-all="1">Reset all</button>` : ""}
                  <button type="button" class="csg-select-pill whitespace-nowrap shrink-0" data-ap-colors-toggle="1"
                    aria-expanded="${colorsOpen ? "true" : "false"}" aria-controls="csg-ap-colors-body">${colorsOpen ? "Hide" : "Customize"}</button>
                </div>
              </div>
              ${colorsOpen ? `
              <div id="csg-ap-colors-body" class="csg-ap-colors-body">
                ${renderColorRow("accent", "Accent", activeAccent, Boolean(state.accentOverride), ACCENT_SWATCHES)}
                ${renderColorRow("bg", "Background", activeBg, Boolean(state.bgOverride), BG_SWATCHES)}
                ${renderColorRow("ribbon", "Ribbon / Shader", activeRibbon, Boolean(state.ribbonOverride), RIBBON_SWATCHES)}
              </div>` : ""}
            </div>
          </div>
        </section>

        <section class="csg-ap-section" data-agy-appearance-background="1">
          <div class="csg-ap-section-head">
            <h3 class="csg-ap-section-title">Background &amp; Glass</h3>
            <div class="csg-ap-row-controls">
              <input type="file" accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm,video/ogg,video/quicktime" style="display:none;" data-ap-bg-file="1" />
              <button type="button" class="csg-select-pill whitespace-nowrap shrink-0" style="background:var(--primary);color:var(--primary-foreground);" data-ap-bg-upload="1">Upload</button>
              <button type="button" class="csg-select-pill whitespace-nowrap shrink-0" data-ap-bg-clear="1" style="${state.wallpaper === "none" ? "display:none;" : ""}">Reset</button>
            </div>
          </div>
          <div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">
            ${renderApSwitchRow("glass", "Glass", "Translucent frosted surfaces over active wallpaper or shader.", state.glass !== false, SETTINGS_EVENT_IDS.DARK_PRESET)}
            <div class="csg-settings-row">
              <div class="min-w-0 flex-1 flex flex-col gap-0.5">
                <div class="text-sm font-medium text-foreground">Pointer</div>
                <div class="text-xs text-muted-foreground">How strongly shaders react to cursor movement.</div>
              </div>
              <div class="csg-segmented" role="group" aria-label="Pointer reactivity">
                ${[
                  ["off", "Off"],
                  ["subtle", "Subtle"],
                  ["normal", "Normal"],
                  ["reactive", "Reactive"],
                ].map(([k, lbl]) => `<button type="button" aria-pressed="${curPointer === k ? "true" : "false"}" data-ap-pointer="${k}">${lbl}</button>`).join("")}
              </div>
            </div>
            <div style="border-top:1px solid var(--border);">
              <div class="csg-ap-inputs-row">
                <input type="text" class="agy-bg-input" placeholder="Wallpaper image, GIF, or video URL..." value="${escHtml(state.bgCustomUrl && !state.bgCustomUrl.startsWith("data:") ? state.bgCustomUrl : "")}" data-ap-bg-url="1" />
                <input type="search" class="agy-bg-input" placeholder="Search ${SETTINGS_WALLPAPERS.length} shaders..." value="${escHtml(state.bgSearchQuery)}" data-ap-bg-search="1" />
              </div>
              <div class="csg-ap-grid-wrap">
                <div class="agy-bg-grid agy-bg-grid-compact" data-ap-bg-grid="1">${bgCardsHtml}</div>
              </div>
            </div>
          </div>
        </section>

        <section class="csg-ap-section" data-agy-appearance-sidebar="1">
          <div class="csg-ap-section-head">
            <h3 class="csg-ap-section-title">Layout</h3>
          </div>
          <div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">
            <div class="csg-settings-row">
              <div class="min-w-0 flex-1 flex flex-col gap-0.5">
                <div id="csg-ap-lbl-browser-tabs" class="text-sm font-medium text-foreground">Browser Tabs</div>
                <div id="csg-ap-desc-browser-tabs" class="text-xs text-muted-foreground">Show pinned conversations in a tab bar.</div>
              </div>
              <div class="csg-ap-row-controls">
                ${tbOn ? `
                <div class="csg-segmented" role="group" aria-label="Browser tabs position">
                  <button type="button" aria-pressed="${tbPos === "top" ? "true" : "false"}" data-ap-tb-pos="top">Top</button>
                  <button type="button" aria-pressed="${tbPos === "bottom" ? "true" : "false"}" data-ap-tb-pos="bottom">Bottom</button>
                </div>` : ""}
                <button type="button" role="switch" aria-checked="${tbOn ? "true" : "false"}"
                  aria-labelledby="csg-ap-lbl-browser-tabs" aria-describedby="csg-ap-desc-browser-tabs"
                  class="csg-switch" data-switch="showBrowserTabBar" data-event-id="${SETTINGS_EVENT_IDS.DARK_PRESET}">
                  <span class="csg-switch-thumb" aria-hidden="true"></span>
                </button>
              </div>
            </div>
            <div class="csg-settings-row">
              <div class="min-w-0 flex-1 flex flex-col gap-0.5">
                <div id="csg-ap-lbl-sidebar" class="text-sm font-medium text-foreground">Sidebar</div>
                <div id="csg-ap-desc-sidebar" class="text-xs text-muted-foreground">Toggle and dock the sidebar left or right.</div>
              </div>
              <div class="csg-ap-row-controls">
                ${sbOn ? `
                <div class="csg-segmented" role="group" aria-label="Sidebar position">
                  <button type="button" aria-pressed="${sbPos === "left" ? "true" : "false"}" data-ap-sb-pos="left">Left</button>
                  <button type="button" aria-pressed="${sbPos === "right" ? "true" : "false"}" data-ap-sb-pos="right">Right</button>
                </div>` : ""}
                <button type="button" role="switch" aria-checked="${sbOn ? "true" : "false"}"
                  aria-labelledby="csg-ap-lbl-sidebar" aria-describedby="csg-ap-desc-sidebar"
                  class="csg-switch" data-switch="sidebarVisible" data-event-id="${SETTINGS_EVENT_IDS.DARK_PRESET}">
                  <span class="csg-switch-thumb" aria-hidden="true"></span>
                </button>
              </div>
            </div>
          </div>
        </section>

        <section class="csg-ap-section" data-agy-appearance-festive="1">
          <div class="csg-ap-section-head">
            <h3 class="csg-ap-section-title">Seasonal Effects</h3>
            <span class="csg-ap-section-note">${seasonalNote}</span>
          </div>
          <div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">
            ${festiveRowsHtml}
          </div>
        </section>

        ${typographyCardHtml}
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
    const formatResetRelative = (raw) => {
      const s = String(raw || "").trim();
      if (!s) return "";
      if (/^\d{4}-\d{2}-\d{2}T/.test(s)) {
        const ms = Date.parse(s) - Date.now();
        if (Number.isFinite(ms)) {
          if (ms <= 0) return "now";
          const mins = Math.round(ms / 60000);
          const days = Math.floor(mins / 1440);
          const hrs = Math.floor((mins % 1440) / 60);
          const remMins = mins % 60;
          if (days > 0) return `${days}d ${hrs}h`;
          if (hrs > 0) return `${hrs}h ${remMins}m`;
          return `${remMins}m`;
        }
      }
      return s;
    };
    const renderQuotaRows = (list) => list
      .map((m) => {
        const pct = Math.max(0, Math.min(100, Number(m.remainingPct) || 0));
        const offset = (circumference * (1 - pct / 100)).toFixed(2);
        const strokeCls = pct >= 50 ? "stroke-green-500 dark:stroke-green-600" : pct >= 15 ? "stroke-amber-500" : "stroke-red-500";
        const barCol = quotaColor(pct);
        const emailText = escHtml(primary && primary.email ? primary.email : "");
        const modelName = escHtml(m.displayName);
        const resetText = escHtml(formatResetRelative(m.resetIn));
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
                ${m.isNew ? '<span class="text-xs" style="color:var(--link);">New</span>' : ""}
              </div>
              <span class="text-sm text-muted-foreground whitespace-pre-wrap">${descText}</span>
              <div class="w-full h-1 rounded-full overflow-hidden mt-1" style="background:var(--muted);">
                <div class="csg-usage-bar-fill" style="height:100%;width:${pct}%;background:${barCol};"></div>
              </div>
            </div>
            <div class="shrink-0">
              <div class="flex flex-row items-center gap-3 flex-shrink-0 justify-end" style="min-width:96px;gap:12px;">
                ${m.bankedReset ? `<button type="button" class="csg-select-pill whitespace-nowrap shrink-0" data-action="claim-reset" data-model="${modelIdAttr}">Claim Reset</button>` : ""}
                <span class="font-semibold text-foreground text-right whitespace-nowrap">${Math.round(pct)}%</span>
                <div class="relative flex-shrink-0" style="width:32px;height:32px;">
                  <div class="relative rounded-full bg-muted/20 dark:bg-muted/10 flex items-center justify-center flex-shrink-0 w-full h-full">
                    <svg aria-hidden="true" viewBox="0 0 32 32" width="32" height="32" shape-rendering="geometricPrecision" class="w-full h-full transform -rotate-90" style="width:32px;height:32px;">
                      <circle cx="16" cy="16" r="13" fill="transparent" stroke="currentColor" stroke-opacity="0.4" class="text-muted-foreground" stroke-width="3"></circle>
                      <circle cx="16" cy="16" r="13" fill="transparent" class="${strokeCls}" stroke-width="4" stroke-dasharray="${circumference}" stroke-dashoffset="${offset}" stroke-linecap="butt"></circle>
                    </svg>
                  </div>
                </div>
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
          <div><div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">${allModels.length > 0 ? renderQuotaRows(allModels) : '<div class="py-2 px-3 w-full bg-transparent text-sm text-muted-foreground">No model quota data available yet.</div>'}</div></div>
        </div>`;

    const renderMiniRing = (pct, label, resetText, fallbackLabel) => {
      const hasPct = typeof pct === "number" && Number.isFinite(pct);
      const clamped = hasPct ? Math.max(0, Math.min(100, Math.round(pct))) : 0;
      const offset = (circumference * (1 - clamped / 100)).toFixed(2);
      const strokeCls = !hasPct
        ? "text-muted-foreground"
        : clamped >= 50
          ? "stroke-green-500 dark:stroke-green-600"
          : clamped >= 15
            ? "stroke-amber-500"
            : "stroke-red-500";
      const title = hasPct
        ? `${label}: ${clamped}% left${resetText ? ", resets in " + resetText : ""}`
        : `${label}: ${fallbackLabel || "quota unknown"}`;
      const valText = hasPct ? `${clamped}%` : (fallbackLabel || "--");
      return `<span class="inline-flex items-center gap-1 text-xs tabular-nums" title="${escHtml(title)}" style="white-space:nowrap;">
        <span class="text-muted-foreground">${escHtml(label)}</span>
        ${hasPct ? `<svg aria-hidden="true" viewBox="0 0 32 32" width="14" height="14" class="shrink-0 transform -rotate-90" style="width:14px;height:14px;">
          <circle cx="16" cy="16" r="13" fill="transparent" stroke="currentColor" stroke-opacity="0.32" class="text-muted-foreground" stroke-width="3.2"></circle>
          <circle cx="16" cy="16" r="13" fill="transparent" class="${strokeCls}" stroke-width="4" stroke-dasharray="${circumference}" stroke-dashoffset="${offset}" stroke-linecap="butt"></circle>
        </svg>` : ""}
        <span class="${hasPct ? "font-medium text-foreground" : "text-muted-foreground"}">${escHtml(valText)}</span>
      </span>`;
    };

    const renderStatusBadge = (a) => {
      if (a.suspended || a.state === "suspended") {
        return '<span class="csg-settings-status-pill" data-status="error" style="margin-left:6px;">Suspended</span>';
      }
      if (a.disabled || a.state === "disabled") {
        return '<span class="csg-settings-status-pill" data-status="paused" style="margin-left:6px;">Disabled</span>';
      }
      if (a.paused || a.state === "paused" || a.inPool === false) {
        return '<span class="csg-settings-status-pill" data-status="paused" style="margin-left:6px;">Paused</span>';
      }
      if (a.isPrimary) {
        return '<span class="csg-settings-status-pill" data-status="connected" style="margin-left:6px;">Primary</span>';
      }
      return '<span class="csg-settings-status-pill" data-status="connected" style="margin-left:6px;">Active</span>';
    };

    const poolHtml = pool.accounts.length > 0
      ? pool.accounts
          .map((a) => {
            const excluded = Boolean(a.disabled || a.paused || a.suspended || a.inPool === false);
            return `
        <div class="py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center" data-excluded="${excluded ? "true" : "false"}" style="${excluded ? "opacity:0.65;" : ""}">
          <div class="min-w-0 flex-1 flex flex-col gap-1">
            <div class="text-sm font-medium text-foreground flex items-center flex-wrap gap-1">
              <span>${escHtml(a.email)}</span>
              ${a.plan ? `<span class="text-xs text-muted-foreground">(${escHtml(a.plan)})</span>` : ""}
              ${renderStatusBadge(a)}
            </div>
            <div class="flex flex-wrap items-center gap-3">
              ${renderMiniRing(a.g5h, "G 5h", a.g5hReset, "--")}
              ${renderMiniRing(a.gWk, "G Wk", a.gWkReset, "--")}
              ${renderMiniRing(a.c5h, "C 5h", a.c5hReset, "--")}
              ${renderMiniRing(a.cWk, "C Wk", a.cWkReset, "--")}
            </div>
          </div>
          ${!a.isPrimary ? `<button type="button" class="agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center bg-secondary text-secondary-foreground hover:text-foreground border-none h-7 text-base rounded-md gap-1.5 px-2.5 shrink-0" data-action="set-primary" data-account-id="${escHtml(a.id)}">Set Primary</button>` : ""}
        </div>`;
          })
          .join("")
      : `<div class="py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center">
          <div class="text-sm text-muted-foreground">No additional rotation accounts configured.</div>
        </div>`;

    const provList = Array.isArray(u.providers) ? u.providers : [];
    const provActiveCount = provList.filter((p) => !p.disabled && !p.paused && !p.suspended && p.inPool !== false).length;
    const provHtml = provList.length > 0
      ? provList
          .map((p) => {
            const excluded = Boolean(p.disabled || p.paused || p.suspended || p.inPool === false);
            const titleText = p.email || p.label || p.brand || "Provider";
            const metaParts = [];
            if (p.brand && !String(titleText).toLowerCase().includes(String(p.brand).toLowerCase())) metaParts.push(p.brand);
            if (p.plan) metaParts.push(p.plan);
            return `
        <div class="py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center" data-excluded="${excluded ? "true" : "false"}" style="${excluded ? "opacity:0.65;" : ""}">
          <div class="min-w-0 flex-1 flex flex-col gap-1">
            <div class="text-sm font-medium text-foreground flex items-center flex-wrap gap-1">
              <span>${escHtml(titleText)}</span>
              ${metaParts.length > 0 ? `<span class="text-xs text-muted-foreground">(${escHtml(metaParts.join(" - "))})</span>` : ""}
              ${renderStatusBadge(p)}
            </div>
            <div class="flex flex-wrap items-center gap-3">
              ${renderMiniRing(p.fiveHour, "5h", p.fiveHourReset, p.fiveHourLabel || "--")}
              ${renderMiniRing(p.weekly, "Wk", p.weeklyReset, p.weeklyLabel || "--")}
            </div>
          </div>
        </div>`;
          })
          .join("")
      : `<div class="py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center">
          <div class="text-sm text-muted-foreground">No external provider accounts configured.</div>
        </div>`;

    const liveActivityLine = stats && stats.source !== "local-ledger"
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
                    <span class="text-sm text-muted-foreground whitespace-pre-wrap">${escHtml(primary && primary.planTier && !/^(free|guest)$/i.test(primary.planTier) ? `Active plan: ${primary.planTier}.` : "Sign in to connect an account and view plan quota.")}</span>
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
                    <span class="text-sm text-muted-foreground whitespace-pre-wrap">When toggled on, Darkmatter will use your AI credits to fulfill model requests once you're out of model quota.</span>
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
                      <a href="${escHtml(((typeof window !== "undefined" && window.__APP_CONFIG__ && window.__APP_CONFIG__.activityUrl) || "/activity"))}" target="_blank" rel="noopener noreferrer" class="agy-button agy-button-sm inline-flex items-center transition-colors select-none outline-none cursor-pointer justify-center bg-secondary text-secondary-foreground hover:text-foreground border-none h-7 rounded-full gap-1.5 px-2.5" style="font-size:14px;font-weight:450;line-height:20px;">See Activity</a>
                      <a href="${escHtml(((typeof window !== "undefined" && window.__APP_CONFIG__ && window.__APP_CONFIG__.creditsUrl) || "/credits"))}" target="_blank" rel="noopener noreferrer" class="agy-button agy-button-sm inline-flex items-center transition-colors select-none outline-none cursor-pointer justify-center bg-primary text-primary-foreground hover:opacity-90 shadow-sm border-none h-7 rounded-full gap-1.5 px-2.5" style="font-size:14px;font-weight:450;line-height:20px;">Get More AI Credits</a>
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

        <div class="space-y-2">
          <div class="flex items-center justify-between">
            <h3 class="m-0 font-medium">Provider Accounts (${provActiveCount}/${provList.length} active)</h3>
          </div>
          <div class="agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border" data-role="settings-providers-usage-slot">${provHtml}</div>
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
        <button type="button" id="${domId}" data-csg-action="${act}" role="radio" ${checked ? 'data-checked=""' : 'data-unchecked=""'} aria-checked="${checked}" aria-label="${escHtml(ctrl.label)}"
          class="csg-radio-card flex flex-col p-3.5 rounded-xl border text-left select-none cursor-pointer transition-all duration-150 ${checked ? "border-primary bg-primary/10 ring-1 ring-primary" : "border-border bg-transparent hover:bg-secondary/60"}" data-radio-group="${escHtml(ctrl.groupKey)}" data-radio-value="${escHtml(ctrl.value)}" data-event-id="${ctrl.eventId}">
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
      const badgeVal = ctrl.id === "perm_tools" ? String(state.toolPermissions.length) : ctrl.badge;
      const isExpandedConv = ctrl.eventId === SETTINGS_EVENT_IDS.CONV_BREAKDOWN && Boolean(state.convExpandedBreakdowns[ctrl.id]);
      const breakdownDetails = isExpandedConv
        ? `<div class="px-3 pb-3 pt-1 text-xs text-muted-foreground" style="border-top:1px solid var(--border);background:color-mix(in srgb, var(--muted) 50%, transparent);">
             <div style="font-weight:500;color:var(--foreground);margin-bottom:4px;">${escHtml(ctrl.label)} Token Breakdown</div>
             <div>Active context allocation: ${escHtml(ctrl.description)}</div>
           </div>`
        : "";
      return `
        <div class="w-full"${rowTid}>
          <div class="csg-settings-row" style="${isExpandedConv ? "border-bottom:none;" : ""}">
            <div>
              <div style="font-size:13px;font-weight:500;">
                ${ctrl.label}
                ${badgeVal ? `<span${formatRowTid("settings-row-badge")} class="ml-1.5 inline-flex items-center text-[10px] font-semibold leading-none bg-secondary text-secondary-foreground px-1.5 py-0.5 rounded-full select-none border border-border">${escHtml(badgeVal)}</span>` : ""}
                ${designBadge}
              </div>
              <div style="font-size:12px;color:var(--muted-foreground);margin-top:2px;">${ctrl.description}</div>
            </div>
            <button type="button" class="csg-select-pill whitespace-nowrap shrink-0" style="white-space:nowrap;flex-shrink:0;" data-ctrl-id="${escHtml(ctrl.id)}" ${ctrl.testid ? `data-role="${ctrl.testid}"` : ""} data-btn-event="${ctrl.eventId}">${isExpandedConv ? "Hide breakdown" : ctrl.buttonLabel}</button>
          </div>
          ${breakdownDetails}
        </div>`;
    }
    if (ctrl.kind === "shortcut") {
      const rowTid = formatRowTid(ctrl.rowTestid || `shortcut-row-${ctrl.id}`);
      const defaultBindings = [];
      if (Array.isArray(ctrl.keys) && ctrl.keys.length > 0) defaultBindings.push(ctrl.keys);
      if (Array.isArray(ctrl.altKeys)) {
        for (const ak of ctrl.altKeys) {
          if (Array.isArray(ak) && ak.length > 0) defaultBindings.push(ak);
        }
      }
      const hasOverride = Object.prototype.hasOwnProperty.call(state.shortcutOverrides, ctrl.id);
      const bindings = hasOverride ? (Array.isArray(state.shortcutOverrides[ctrl.id]) ? state.shortcutOverrides[ctrl.id] : []) : defaultBindings;
      const pillsHtml = bindings.map((combo, idx) => {
        const isRec = state.recordingShortcutId === ctrl.id && state.recordingShortcutIdx === idx;
        const inner = isRec
          ? `<span style="color:var(--primary);font-weight:500;">Press keys...</span>`
          : combo.map((k) => `<kbd class="csg-kbd-chip">${escHtml(k)}</kbd>`).join('<span style="color:var(--muted-foreground);font-size:11px;">+</span>');
        return `
          <span style="display:inline-flex;align-items:center;gap:3px;">
            <button type="button" class="csg-shortcut-pill${isRec ? " is-recording" : ""}" data-sc-rebind="${escHtml(ctrl.id)}" data-sc-idx="${idx}" title="Click to rebind shortcut">${inner}</button>
            <button type="button" class="csg-shortcut-icon-btn" data-sc-remove="${escHtml(ctrl.id)}" data-sc-idx="${idx}" aria-label="Remove shortcut" title="Remove shortcut">${svgIcon("close", 13)}</button>
          </span>`;
      }).join("");
      const isAdding = state.recordingShortcutId === ctrl.id && state.recordingShortcutIdx === bindings.length;
      const addPill = isAdding
        ? `<button type="button" class="csg-shortcut-pill is-recording" data-sc-rebind="${escHtml(ctrl.id)}" data-sc-idx="${bindings.length}"><span style="color:var(--primary);font-weight:500;">Press keys...</span></button>`
        : `<button type="button" class="csg-shortcut-icon-btn" data-sc-add="${escHtml(ctrl.id)}" aria-label="Add shortcut for ${escHtml(ctrl.label)}" title="Add shortcut">${svgIcon("plus", 13)}</button>`;
      const resetBtn = hasOverride
        ? `<button type="button" class="csg-shortcut-icon-btn" data-sc-reset="${escHtml(ctrl.id)}" aria-label="Reset shortcut" title="Reset to default" style="width:auto;padding:0 6px;font-size:11px;">Reset</button>`
        : "";
      return `
        <div class="csg-settings-row"${rowTid}>
          <div style="min-width:0;flex:1;">
            <div style="font-size:13px;color:var(--foreground);">${escHtml(ctrl.label)}</div>
            ${ctrl.description ? `<div style="font-size:11px;color:var(--muted-foreground);margin-top:2px;">${escHtml(ctrl.description)}</div>` : ""}
          </div>
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;justify-content:flex-end;">
            ${pillsHtml}
            ${addPill}
            ${resetBtn}
          </div>
        </div>`;
    }
    return "";
  }

  function compileEffectivePrompt() {
    const provKey = state.promptsProviderOverride;
    const appendTrim = state.promptsAppend ? state.promptsAppend.trim() : "";
    if (provKey && provKey !== "global") {
      const ov = state.promptsPerProviderOverrides[provKey];
      if (typeof ov === "string" && ov.trim().length > 0) {
        return appendTrim ? `${ov.trim()}\n\n${appendTrim}` : ov.trim();
      }
    }
    if (state.promptsCustomOverride && state.promptsCustomOverride.trim().length > 0) {
      return appendTrim
        ? `${state.promptsCustomOverride.trim()}\n\n${appendTrim}`
        : state.promptsCustomOverride.trim();
    }
    const parts = [];
    for (const sec of state.promptsSections) {
      if (!sec.enabled) continue;
      const body = String(sec.content || "").trim();
      if (!body) continue;
      parts.push(`<${sec.id}>\n${body}\n</${sec.id}>`);
    }
    if (appendTrim) {
      parts.push(appendTrim);
    }
    return parts.join("\n\n");
  }

  function syncModelsSysPromptLinesFromAppend() {
    const raw = String(state.promptsAppend || "").trim();
    state.modelsSysPromptLines = raw
      ? raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
      : [];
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
      syncModelsSysPromptLinesFromAppend();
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
        const content = typeof hit.content === "string" ? hit.content : (typeof hit.text === "string" ? hit.text : def.content);
        const defaultContent = typeof hit.default_content === "string" ? hit.default_content : def.content;
        return {
          id: def.id,
          label: hit.title || hit.label || def.label,
          enabled: hit.enabled !== undefined ? Boolean(hit.enabled) : def.enabled,
          content,
          default_content: defaultContent,
          customized: hit.customized !== undefined ? Boolean(hit.customized) : (content !== defaultContent),
        };
      });
    } else if (data.sections && typeof data.sections === "object") {
      state.promptsSections = SETTINGS_PROMPT_SECTIONS_DEFAULT.map((def) => {
        const hit = data.sections[def.id];
        if (!hit) return { ...def };
        if (typeof hit === "string") return { ...def, content: hit, customized: hit !== def.content };
        const content = typeof hit.content === "string" ? hit.content : (typeof hit.text === "string" ? hit.text : def.content);
        return {
          id: def.id,
          label: hit.title || hit.label || def.label,
          enabled: hit.enabled !== undefined ? Boolean(hit.enabled) : def.enabled,
          content,
          default_content: def.content,
          customized: content !== def.content,
        };
      });
    }
  }

  async function fetchLivePrompts(force = false) {
    if ((!force && state.promptsLoaded) || typeof fetch !== "function" || opts.disableFetch) return;
    state.promptsLoaded = true;
    state.promptsLoading = true;
    if (state.open && (state.activeTab === "prompts" || state.activeTab === "models")) render();
    try {
      const resp = await fetch("/api/prompts", { credentials: "same-origin", headers: { Accept: "application/json" } }).catch(() => null);
      if (resp && resp.ok) {
        const data = await resp.json();
        applyLivePromptsPayload(data);
      }
    } catch {}
    state.promptsLoading = false;
    if (state.open && (state.activeTab === "prompts" || state.activeTab === "models")) render();
  }

  async function saveLivePrompts() {
    if (typeof fetch !== "function" || opts.disableFetch) return;
    state.promptsSaving = true;
    if (state.open && state.activeTab === "prompts") render();
    try {
      const cleanOverrides = {};
      for (const [k, v] of Object.entries(state.promptsPerProviderOverrides || {})) {
        const trimmed = String(v || "");
        if (k && trimmed.trim().length > 0) cleanOverrides[k] = trimmed;
      }
      const payload = {
        active_preset: state.promptsActivePreset,
        sections: state.promptsSections.map((s) => ({
          id: s.id,
          enabled: Boolean(s.enabled),
          content: String(s.content || ""),
        })),
        custom_system_prompt: state.promptsCustomOverride,
        append_prompt: state.promptsAppend,
        per_provider_overrides: cleanOverrides,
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
    if (state.open && (state.activeTab === "prompts" || state.activeTab === "models")) render();
  }

  async function resetLivePrompts(sectionId, presetId = "") {
    if (typeof fetch !== "function" || opts.disableFetch) {
      if (sectionId) {
        const def = SETTINGS_PROMPT_SECTIONS_DEFAULT.find((s) => s.id === sectionId);
        const cur = state.promptsSections.find((s) => s.id === sectionId);
        if (def && cur) { cur.enabled = def.enabled; cur.content = def.content; cur.customized = false; }
      } else if (presetId) {
        const preset = SETTINGS_PROMPT_PRESETS.find((p) => p.id === presetId);
        if (preset) {
          state.promptsActivePreset = preset.id;
          const mask = Number(preset.default_section_mask) || 0x3ff;
          state.promptsSections = SETTINGS_PROMPT_SECTIONS_DEFAULT.map((s, idx) => ({
            ...s,
            enabled: Boolean(mask & (1 << idx)),
            customized: false,
          }));
          state.promptsCustomOverride = "";
          state.promptsAppend = "";
          syncModelsSysPromptLinesFromAppend();
        }
      } else {
        state.promptsActivePreset = "antigravity-gemini";
        state.promptsSections = SETTINGS_PROMPT_SECTIONS_DEFAULT.map((s) => ({ ...s, customized: false }));
        state.promptsCustomOverride = "";
        state.promptsAppend = "";
        state.promptsPerProviderOverrides = {};
        syncModelsSysPromptLinesFromAppend();
      }
      if (state.open && (state.activeTab === "prompts" || state.activeTab === "models")) render();
      return;
    }
    try {
      const body = sectionId
        ? { section_id: sectionId }
        : (presetId ? { preset: presetId } : { scope: "all" });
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
        const msg = sectionId
          ? `Reset ${sectionId} section to built-in default`
          : (presetId ? `Applied ${presetId} preset defaults` : "Reset all system prompts to built-in Gemini default");
        showSettingsToast(msg, "success");
      } else {
        showSettingsToast(`Failed to reset prompts (HTTP ${resp.status})`, "error");
      }
    } catch {
      showSettingsToast("Failed to reset system prompts", "error");
    }
    if (state.open && (state.activeTab === "prompts" || state.activeTab === "models")) render();
  }

  function renderPromptsPane(pane) {
    if (!state.promptsLoaded && !opts.disableFetch) {
      fetchLivePrompts(false);
    }
    const activePresetObj = SETTINGS_PROMPT_PRESETS.find((p) => p.id === state.promptsActivePreset) || SETTINGS_PROMPT_PRESETS[0];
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
      const defContent = typeof sec.default_content === "string"
        ? sec.default_content
        : ((SETTINGS_PROMPT_SECTIONS_DEFAULT.find((d) => d.id === sec.id) || {}).content || "");
      const isCustomized = String(sec.content || "") !== defContent;
      return `
        <div class="csg-settings-row" style="flex-direction:column;align-items:stretch;gap:8px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
            <div style="display:flex;align-items:center;gap:8px;min-width:0;">
              <span class="text-sm font-medium text-foreground">${escHtml(sec.label)}</span>
              ${isCustomized ? `<span class="csg-settings-status-pill" data-status="key_set">Edited</span>` : ""}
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
    const personaOpts = [
      ["default", "Default"],
      ["concise", "Concise Engineer"],
      ["teacher", "Clear Teacher"],
      ["reviewer", "Code Reviewer"],
      ["creative", "Creative Partner"],
    ].map(([id, lbl]) => `<option value="${id}" ${String(state.customInstructionsPersona || "default") === id ? "selected" : ""}>${lbl}</option>`).join("");
    return `
      <div data-role="settings-fullscreen-breadcrumbs" style="display:none;">Settings / ${escHtml(pane.title)}</div>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:4px;flex-wrap:wrap;">
        <div style="display:flex;align-items:center;gap:8px;">
          <button type="button" class="csg-select-pill whitespace-nowrap shrink-0" style="display:inline-flex;align-items:center;gap:4px;" data-open-subpane="models">${svgIcon("arrow_left", 14)} Models</button>
          <h2 id="csg-pane-title" data-role="settings-title-bar-text" class="m-0 text-xl text-foreground" style="font-size:20px;font-weight:450;line-height:28px;letter-spacing:-0.3px;">${escHtml(pane.title)}</h2>
        </div>
        <button type="button" class="csg-select-pill whitespace-nowrap shrink-0" style="background:var(--primary);color:var(--primary-foreground);" data-ci-save="1">Save Instructions</button>
      </div>
      <div id="csg-pane-subtitle" style="font-size:14px;line-height:20px;color:var(--muted-foreground);margin-bottom:20px;">${escHtml(pane.subtitle)}</div>

      <section class="csg-ap-section" style="margin-bottom:20px;" data-custom-instructions-card="1">
        <div class="csg-ap-section-head">
          <h3 class="csg-ap-section-title">Custom Instructions</h3>
        </div>
        <div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">
          <div class="csg-settings-row">
            <div class="min-w-0 flex-1 flex flex-col gap-0.5">
              <div class="text-sm font-medium text-foreground">Active Persona</div>
              <div class="text-xs text-muted-foreground">Choose the default tone and working style for conversations.</div>
            </div>
            <span class="csg-select-wrap">
              <select class="csg-select-pill" aria-label="Active Persona" data-ci-field="persona">${personaOpts}</select>
              ${svgIcon("chevron_down", 12, "csg-select-chevron")}
            </span>
          </div>
          <div class="csg-settings-row" style="flex-direction:column;align-items:stretch;gap:6px;">
            <label for="csg-ci-about" class="text-sm font-medium text-foreground">About You</label>
            <div class="text-xs text-muted-foreground">Role, projects, stack, or context Darkmatter should keep in mind.</div>
            <textarea id="csg-ci-about" class="csg-settings-textarea" rows="3" placeholder="Example: Systems engineer working in C11, Node.js, and Linux..." data-ci-field="aboutYou">${escHtml(state.customInstructionsAboutYou)}</textarea>
          </div>
          <div class="csg-settings-row" style="flex-direction:column;align-items:stretch;gap:6px;">
            <label for="csg-ci-style" class="text-sm font-medium text-foreground">Response Style &amp; Instructions</label>
            <div class="text-xs text-muted-foreground">How answers should be formatted, phrased, and verified.</div>
            <textarea id="csg-ci-style" class="csg-settings-textarea" rows="4" placeholder="Example: Be direct and concise. Prefer minimal diffs and run verification before finishing..." data-ci-field="style">${escHtml(state.customInstructionsStyle)}</textarea>
          </div>
        </div>
      </section>

      <details class="csg-ap-details" data-prompts-advanced="1">
        <summary class="csg-ap-details-summary">Advanced System Prompt Overrides</summary>
        <div class="csg-ap-details-body">
          <div style="display:flex;align-items:center;justify-content:flex-end;gap:8px;flex-wrap:wrap;margin-bottom:16px;">
            <button type="button" class="csg-select-pill whitespace-nowrap shrink-0" data-prompt-reset-preset="1">Apply Preset Defaults</button>
            <button type="button" class="csg-select-pill whitespace-nowrap shrink-0" data-prompt-reset-all="1">Reset Built-in Defaults</button>
            <button type="button" class="csg-select-pill whitespace-nowrap shrink-0" style="background:var(--primary);color:var(--primary-foreground);" data-prompt-save="1">${state.promptsSaving ? "Saving..." : "Save Overrides"}</button>
          </div>

          <section class="csg-ap-section" style="margin-bottom:20px;">
            <div class="csg-ap-section-head">
              <h3 class="csg-ap-section-title">Preset &amp; Scope</h3>
            </div>
            <div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">
              <div class="csg-settings-row">
                <div>
                  <div class="text-sm font-medium text-foreground">Prompt Preset</div>
                  <div class="text-xs text-muted-foreground">${escHtml(activePresetObj && activePresetObj.description ? activePresetObj.description : "Select the base system prompt profile.")}</div>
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
          </section>

          <section class="csg-ap-section" style="margin-bottom:20px;">
            <div class="csg-ap-section-head">
              <h3 class="csg-ap-section-title">System Prompt Sections</h3>
            </div>
            <div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">
              ${sectionCardsHtml}
            </div>
          </section>

          <section class="csg-ap-section" style="margin-bottom:20px;">
            <div class="csg-ap-section-head">
              <h3 class="csg-ap-section-title">Custom Override / Append</h3>
            </div>
            <div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">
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
          </section>

          <section class="csg-ap-section">
            <div class="csg-ap-section-head">
              <h3 class="csg-ap-section-title">Compiled System Prompt Preview</h3>
              <div style="display:flex;align-items:center;gap:8px;">
                <span class="text-xs text-muted-foreground" data-prompt-preview-count="1">${escHtml(compiledCount)}</span>
                <button type="button" class="csg-select-pill whitespace-nowrap shrink-0" data-prompt-preview-toggle="1">${state.promptsPreviewOpen ? "Hide Preview" : "Show Preview"}</button>
              </div>
            </div>
            ${state.promptsPreviewOpen ? `
            <div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden" style="padding:12px 16px;">
              <pre data-prompt-preview-body="1" style="margin:0;white-space:pre-wrap;word-break:break-word;font-family:'Google Sans Code', ui-monospace, monospace;font-size:12px;line-height:18px;color:var(--secondary-foreground);max-height:320px;overflow-y:auto;">${escHtml(compiledText || "(Empty system prompt)")}</pre>
            </div>` : ""}
          </section>
        </div>
      </details>
    `;
  }

  function applyLiveProvidersPayload(data, partial = false) {
    const rawList = Array.isArray(data) ? data : (data && Array.isArray(data.providers) ? data.providers : null);
    if (!rawList || rawList.length === 0) return;
    const bySlug = new Map(rawList.map((p) => [String(p.slug || p.id || ""), p]));
    const activeDefaultSlug = (data && typeof data.active_default === "string" && data.active_default)
      ? data.active_default
      : (rawList.find((p) => p && p.active_default)?.slug || "");
    const baseList = (partial && Array.isArray(state.providersList) && state.providersList.length > 0)
      ? state.providersList
      : SETTINGS_PROVIDERS_DEFAULT;
    const merged = baseList.map((def) => {
      const hit = bySlug.get(def.slug);
      if (!hit) {
        return {
          ...def,
          active_default: activeDefaultSlug ? (def.slug === activeDefaultSlug) : Boolean(def.active_default),
        };
      }
      bySlug.delete(def.slug);
      return {
        ...def,
        ...hit,
        slug: def.slug,
        display_name: hit.display_name || def.display_name,
        wire: hit.wire || def.wire,
        oauth_flow: hit.oauth_flow || def.oauth_flow || "api_key_or_bearer",
        default_base_url: hit.default_base_url || def.default_base_url,
        custom_base_url: typeof hit.custom_base_url === "string" ? hit.custom_base_url : (typeof hit.base_url === "string" ? hit.base_url : ""),
        auth_mode: hit.auth_mode || def.auth_mode,
        default_model: typeof hit.default_model === "string" ? hit.default_model : (def.default_model || ""),
        models: Array.isArray(hit.models) && hit.models.length > 0 ? hit.models : (Array.isArray(def.models) ? def.models : []),
        extra_headers: (hit.extra_headers && typeof hit.extra_headers === "object") ? hit.extra_headers : (def.extra_headers || {}),
        enabled: hit.enabled !== undefined ? Boolean(hit.enabled) : def.enabled,
        has_credentials: Boolean(hit.has_credentials),
        connected: Boolean(hit.connected),
        active_default: activeDefaultSlug ? (def.slug === activeDefaultSlug) : Boolean(hit.active_default),
      };
    });
    for (const extra of bySlug.values()) {
      if (extra && (extra.slug || extra.id)) {
        const eslug = String(extra.slug || extra.id);
        merged.push({
          slug: eslug,
          display_name: String(extra.display_name || eslug),
          wire: String(extra.wire || "openai-chat"),
          auth_mode: String(extra.auth_mode || "auto"),
          oauth_flow: String(extra.oauth_flow || "api_key_or_bearer"),
          default_base_url: String(extra.default_base_url || ""),
          custom_base_url: String(extra.custom_base_url || extra.base_url || ""),
          default_model: String(extra.default_model || ""),
          enabled: Boolean(extra.enabled),
          has_credentials: Boolean(extra.has_credentials),
          connected: Boolean(extra.connected),
          active_default: activeDefaultSlug ? (eslug === activeDefaultSlug) : Boolean(extra.active_default),
          models: Array.isArray(extra.models) ? extra.models : [],
          extra_headers: (extra.extra_headers && typeof extra.extra_headers === "object") ? extra.extra_headers : {},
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
        applyLiveProvidersPayload(data, false);
      }
    } catch {}
    state.providersLoading = false;
    if (state.open && state.activeTab === "providers") render();
  }

  async function saveProviderConfig(slug, extraBody = null) {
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
        default_model: String(prov.default_model || "").trim(),
        ...(extraBody && typeof extraBody === "object" ? extraBody : {}),
      };
      if (draftKey && !body.clear_credentials) body.api_key = draftKey;
      const resp = await fetch(`/api/providers/${encodeURIComponent(slug)}`, {
        method: "PUT",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(body),
      });
      if (resp.ok) {
        delete state.providerDraftKeys[slug];
        const data = await resp.json().catch(() => null);
        if (data && data.provider) applyLiveProvidersPayload([data.provider], true);
        else await fetchLiveProviders(true);
        const toastMsg = body.clear_credentials
          ? `Cleared credentials for ${prov.display_name}`
          : (body.active_default ? `Set ${prov.display_name} as active default provider` : `Saved ${prov.display_name} provider settings`);
        showSettingsToast(toastMsg, "success");
      } else {
        const errData = await resp.json().catch(() => ({}));
        showSettingsToast(`Failed to save ${prov.display_name}: ${errData.error || `HTTP ${resp.status}`}`, "error");
      }
    } catch {
      showSettingsToast(`Failed to save ${prov.display_name}`, "error");
    }
    state.providerSavingSlug = "";
    if (state.open && state.activeTab === "providers") render();
  }

  async function resetProviderConfig(slug) {
    if (typeof fetch !== "function" || opts.disableFetch) {
      const def = SETTINGS_PROVIDERS_DEFAULT.find((p) => p.slug === slug);
      const idx = state.providersList.findIndex((p) => p.slug === slug);
      if (def && idx >= 0) {
        state.providersList[idx] = { ...def, has_credentials: state.providersList[idx].has_credentials };
        delete state.providerDraftKeys[slug];
        delete state.providerTestStatus[slug];
        if (state.open && state.activeTab === "providers") render();
      }
      return;
    }
    const prov = state.providersList.find((p) => p.slug === slug);
    if (!prov) return;
    state.providerSavingSlug = slug;
    if (state.open && state.activeTab === "providers") render();
    try {
      const resp = await fetch(`/api/providers/${encodeURIComponent(slug)}/reset`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({}),
      });
      if (resp.ok) {
        delete state.providerDraftKeys[slug];
        delete state.providerTestStatus[slug];
        const data = await resp.json().catch(() => null);
        if (data && data.provider) applyLiveProvidersPayload([data.provider], true);
        else await fetchLiveProviders(true);
        showSettingsToast(`Reset ${prov.display_name} to defaults`, "success");
      } else {
        showSettingsToast(`Failed to reset ${prov.display_name} (HTTP ${resp.status})`, "error");
      }
    } catch {
      showSettingsToast(`Failed to reset ${prov.display_name}`, "error");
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
        const hasCreds = Boolean(data.has_credentials);
        const msg = hasCreds
          ? `Connected${ms ? ` (${ms})` : ""}`
          : `Endpoint valid, no credentials${ms ? ` (${ms})` : ""}`;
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
      const modelList = Array.isArray(p.models) ? p.models : [];
      const curModel = String(p.default_model || "");
      const modelOptions = Array.from(new Set(curModel ? [curModel, ...modelList] : modelList));
      const modelOptsHtml = modelOptions.map(
        (m) => `<option value="${escHtml(m)}" ${m === curModel ? "selected" : ""}>${escHtml(m)}</option>`
      ).join("");
      return `
        <div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden" style="margin-bottom:14px;">
          <div class="csg-settings-row">
            <div style="display:flex;align-items:center;gap:8px;min-width:0;flex-wrap:wrap;">
              <span class="text-sm font-medium text-foreground">${escHtml(p.display_name)}</span>
              <span class="csg-settings-status-pill" data-status="${statusCode}">${statusLabel}</span>
              ${p.active_default ? `<span class="csg-settings-status-pill" data-status="connected">Default</span>` : ""}
            </div>
            <div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">
              ${!p.active_default ? `<button type="button" class="csg-select-pill whitespace-nowrap shrink-0" data-prov-set-default="${slug}">Set Default</button>` : ""}
              <button type="button" role="switch" aria-checked="${Boolean(p.enabled)}" aria-label="Enable ${escHtml(p.display_name)}"
                class="csg-switch relative inline-flex items-center rounded-full transition-colors duration-200 ease-in-out shrink-0 h-6 w-11 cursor-pointer"
                data-prov-toggle="${slug}">
                <span class="csg-switch-thumb inline-block rounded-full bg-white transition-transform duration-200 ease-in-out shadow-sm h-4 w-4"></span>
              </button>
            </div>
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
              <div class="text-xs font-medium text-foreground">Default Model</div>
              <div class="text-xs text-muted-foreground">Model used for this provider</div>
            </div>
            ${modelOptsHtml ? `
            <span class="csg-select-wrap">
              <select class="csg-select-pill" aria-label="${escHtml(p.display_name)} Default Model" data-prov-model="${slug}">${modelOptsHtml}</select>
              ${svgIcon("chevron_down", 12, "csg-select-chevron")}
            </span>` : `
            <input type="text" class="csg-settings-input" style="max-width:260px;" placeholder="default"
              value="${escHtml(curModel)}" aria-label="${escHtml(p.display_name)} Default Model" data-prov-model="${slug}" />`}
          </div>
          <div class="csg-settings-row">
            <div style="min-width:110px;">
              <div class="text-xs font-medium text-foreground">API Key</div>
              <div class="text-xs text-muted-foreground">Write-only (never shown)</div>
            </div>
            <div style="display:flex;align-items:center;gap:6px;flex:1;justify-content:flex-end;">
              <input type="password" autocomplete="new-password" class="csg-settings-input" style="max-width:280px;"
                placeholder="${p.has_credentials ? "Key stored (enter new key to replace)" : "Enter API key..."}"
                value="" aria-label="${escHtml(p.display_name)} API Key" data-prov-key="${slug}" />
              ${p.has_credentials ? `<button type="button" class="csg-select-pill whitespace-nowrap shrink-0" style="color:var(--error,#de5555);" data-prov-clear-key="${slug}">Clear Key</button>` : ""}
            </div>
          </div>
          <div class="csg-settings-row">
            <div class="text-xs" style="color:${testColor};">${escHtml(testText || `Wire: ${p.wire || "openai-chat"}`)}</div>
            <div style="display:flex;align-items:center;gap:8px;flex-shrink:0;flex-wrap:wrap;">
              <button type="button" class="csg-select-pill whitespace-nowrap shrink-0" data-prov-reset="${slug}">Reset</button>
              <button type="button" class="csg-select-pill whitespace-nowrap shrink-0" data-prov-test="${slug}">${testInfo && testInfo.testing ? "Testing..." : "Test Connection"}</button>
              <button type="button" class="csg-select-pill whitespace-nowrap shrink-0" style="background:var(--primary);color:var(--primary-foreground);" data-prov-save="${slug}">${isSaving ? "Saving..." : "Save"}</button>
            </div>
          </div>
        </div>`;
    }).join("");

    return `
      <div data-role="settings-fullscreen-breadcrumbs" style="display:none;">Settings / ${escHtml(pane.title)}</div>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:4px;">
        <div style="display:flex;align-items:center;gap:8px;">
          <button type="button" class="csg-select-pill whitespace-nowrap shrink-0" style="display:inline-flex;align-items:center;gap:4px;" data-open-subpane="models">${svgIcon("arrow_left", 14)} Models</button>
          <h2 id="csg-pane-title" data-role="settings-title-bar-text" class="m-0 text-xl text-foreground" style="font-size:20px;font-weight:450;line-height:28px;letter-spacing:-0.3px;">${escHtml(pane.title)}</h2>
        </div>
        <button type="button" class="csg-select-pill whitespace-nowrap shrink-0" data-prov-refresh="1">${state.providersLoading ? "Refreshing..." : "Refresh"}</button>
      </div>
      <div id="csg-pane-subtitle" style="font-size:14px;line-height:20px;color:var(--muted-foreground);margin-bottom:24px;">${escHtml(pane.subtitle)}</div>
      ${cardsHtml}
    `;
  }

  function persistModsState() {
    try {
      if (!opts.disablePersist && typeof window !== "undefined" && window.localStorage) {
        window.localStorage.setItem("agy.mods.v1", JSON.stringify(state.modsState));
      }
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("csg:mods-changed", { detail: { ...state.modsState } }));
      }
    } catch {}
  }

  function renderAccountPane(pane) {
    const primary = state.usage && state.usage.primary ? state.usage.primary : {};
    const planLabel = primary.planTier || "Guest";
    const emailVal = state.hideNameAndEmail ? "Hidden" : (primary.email || "Not signed in");
    const controlsHtml = pane.groups[0].controls.map(renderControl).join("");
    const curBadge = String(state.identityPlanBadge || "");
    const badgePresetHtml = [
      ["", "Auto"],
      ["Ultra", "Ultra"],
      ["Pro", "Pro"],
      ["Max", "Max"],
    ].map(([val, lbl]) => `<button type="button" aria-pressed="${curBadge === val ? "true" : "false"}" data-identity-badge-preset="${escHtml(val)}">${lbl}</button>`).join("");
    return `
      <div data-role="settings-fullscreen-breadcrumbs" style="display:none;">Settings / ${escHtml(pane.title)}</div>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:4px;">
        <h2 id="csg-pane-title" data-role="settings-title-bar-text" class="m-0 text-xl text-foreground flex items-center" style="font-size:20px;font-weight:450;line-height:28px;letter-spacing:-0.3px;gap:6px;">
          <span>${escHtml(pane.title)}</span>
          <button type="button" aria-label="Refresh account data" data-action="usage-refresh" data-role="settings-account-refresh-button"
            class="agy-button agy-button-icon-lg inline-flex items-center justify-center bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary h-7 w-7 shrink-0 rounded-lg"
            style="width:28px;height:28px;padding:0;">
            ${svgIcon("refresh", 18, state.usageLoading ? "animate-spin" : "")}
          </button>
        </h2>
      </div>
      <div id="csg-pane-subtitle" style="font-size:14px;line-height:20px;color:var(--muted-foreground);margin-bottom:24px;">${escHtml(pane.subtitle)}</div>

      <div style="margin-bottom:24px;">
        <h3 style="display:inline-block;font-size:14px;font-weight:450;line-height:20px;margin:0 0 8px 0;">General</h3>
        <div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">
          ${controlsHtml}
        </div>
      </div>

      <div style="margin-bottom:24px;" data-agy-account-identity="1">
        <h3 style="display:inline-block;font-size:14px;font-weight:450;line-height:20px;margin:0 0 8px 0;">Profile Identity</h3>
        <div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">
          <div class="agy-ap-identity-row" style="padding:12px 16px;">
            <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" style="display:none;" data-identity-file="1" />
            <button type="button" class="agy-ap-identity-avatar-btn" title="Click or drop an image to update profile picture" aria-label="Change profile picture" data-identity-avatar-btn="1">
              <img src="${escHtml(state.identityAvatarUrl || FALLBACK_AVATAR_URL)}" alt="Profile avatar" class="agy-ap-identity-avatar" width="52" height="52" onerror="if(!this.dataset.fb){this.dataset.fb='1';this.src='/ui/accounts/avatar.png';}" />
              <span class="agy-ap-identity-avatar-overlay">Edit</span>
            </button>
            <div class="agy-ap-identity-fields">
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                <input type="text" class="csg-settings-input" style="flex:1 1 160px;" maxLength="80" placeholder="Display Name" value="${escHtml(state.identityDisplayName)}" aria-label="Display Name" data-identity-name="1" />
                <button type="button" class="csg-select-pill whitespace-nowrap shrink-0" style="background:var(--primary);color:var(--primary-foreground);" data-identity-save="1">Save</button>
                ${state.identityHasCustomAvatar ? `<button type="button" class="csg-select-pill whitespace-nowrap shrink-0" data-identity-clear-pfp="1">Clear PFP</button>` : ""}
                <button type="button" class="csg-select-pill whitespace-nowrap shrink-0" data-identity-reset="1">Reset</button>
              </div>
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                <div class="csg-segmented" role="group" aria-label="Plan badge preset">${badgePresetHtml}</div>
                <input type="text" class="csg-settings-input" style="max-width:120px;" maxLength="24" placeholder="Auto" value="${escHtml(state.identityPlanBadge)}" aria-label="Plan Badge" data-identity-badge="1" />
              </div>
            </div>
          </div>
          <div class="csg-settings-row">
            <div class="min-w-0 flex-1 flex flex-col gap-0.5">
              <div id="csg-acct-lbl-mask" class="text-sm font-medium text-foreground">Mask Native Identity</div>
              <div id="csg-acct-desc-mask" class="text-xs text-muted-foreground">Replace native account name and avatar with your custom profile identity.</div>
            </div>
            <button type="button" role="switch" aria-checked="${Boolean(state.identityMaskNative)}"
              aria-labelledby="csg-acct-lbl-mask" aria-describedby="csg-acct-desc-mask"
              class="csg-switch" data-identity-mask="1">
              <span class="csg-switch-thumb" aria-hidden="true"></span>
            </button>
          </div>
        </div>
      </div>

      <div style="margin-bottom:24px;">
        <h3 style="display:inline-block;font-size:14px;font-weight:450;line-height:20px;margin:0 0 8px 0;">Account</h3>
        <div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">
          <div class="csg-settings-row">
            <div>
              <div class="text-sm font-medium text-foreground">Your plan: ${escHtml(planLabel)}</div>
              <div class="text-xs text-muted-foreground">${escHtml(planLabel && !/^(free|guest)$/i.test(planLabel) ? `Active plan: ${planLabel}.` : "Sign in to view your account plan.")}</div>
            </div>
          </div>
          <div class="csg-settings-row">
            <div>
              <div class="text-sm font-medium text-foreground">Email</div>
              <div class="text-xs text-muted-foreground">${escHtml(emailVal)}</div>
            </div>
            <button type="button" class="csg-select-pill" data-account-signout="1" data-btn-event="${SETTINGS_EVENT_IDS.ACCOUNT_SIGN_OUT}">Sign Out</button>
          </div>
        </div>
        <div class="text-xs text-muted-foreground" style="margin-top:10px;">
          By using Darkmatter, you agree to its <a href="${escHtml(((typeof window !== "undefined" && window.__APP_CONFIG__ && window.__APP_CONFIG__.termsUrl) || "/terms"))}" target="_blank" rel="noopener noreferrer" style="color:var(--link, var(--primary));text-decoration:none;">Terms of Service</a>.
        </div>
      </div>
    `;
  }

  function renderFeedbackPane(pane) {
    const types = ["Bug Report", "Feature Request", "Auth and Billing", "Remote Control Issue", "General Feedback"];
    const typeRadios = types.map((t) => {
      const checked = state.feedbackType === t;
      return `
        <button type="button" role="radio" aria-checked="${checked}" data-fb-type="${escHtml(t)}"
          class="agy-bg-seg-btn${checked ? " is-active" : ""}" style="height:30px;">${escHtml(t)}</button>`;
    }).join("");
    const fbStatusHtml = state.feedbackStatus
      ? `<div class="csg-jail-banner ${state.feedbackStatusKind === "error" ? "is-error" : "is-status"}" role="${state.feedbackStatusKind === "error" ? "alert" : "status"}" data-fb-status="1" style="margin-bottom:0;">${escHtml(state.feedbackStatus)}</div>`
      : "";
    return `
      <div data-role="settings-fullscreen-breadcrumbs" style="display:none;">Settings / ${escHtml(pane.title)}</div>
      <h2 id="csg-pane-title" data-role="settings-title-bar-text" class="m-0 text-xl text-foreground" style="font-size:20px;font-weight:450;line-height:28px;letter-spacing:-0.3px;margin:0 0 4px 0;">${escHtml(pane.title)}</h2>
      <div id="csg-pane-subtitle" style="font-size:14px;line-height:20px;color:var(--muted-foreground);margin-bottom:24px;">${escHtml(pane.subtitle)}</div>

      <div class="agy-card bg-transparent rounded-xl border border-border overflow-hidden" style="padding:16px 18px;display:flex;flex-direction:column;gap:16px;">
        <div>
          <div class="text-sm font-medium text-foreground" style="margin-bottom:8px;">Feedback Type</div>
          <div role="radiogroup" aria-label="Feedback Type" style="display:flex;flex-wrap:wrap;gap:6px;">${typeRadios}</div>
        </div>
        <div>
          <label class="text-sm font-medium text-foreground" for="csg-fb-desc" style="display:block;margin-bottom:6px;">Description</label>
          <textarea id="csg-fb-desc" class="csg-settings-textarea" rows="4" placeholder="Describe what happened or what you would like to see..." data-fb-desc="1">${escHtml(state.feedbackDescription)}</textarea>
        </div>
        <div>
          <label class="text-sm font-medium text-foreground" for="csg-fb-steps" style="display:block;margin-bottom:6px;">Steps to Reproduce (optional)</label>
          <textarea id="csg-fb-steps" class="csg-settings-textarea" rows="3" placeholder="1. Open...&#10;2. Click..." data-fb-steps="1">${escHtml(state.feedbackSteps)}</textarea>
        </div>
        <div class="csg-settings-row" style="padding:8px 0;border-bottom:1px solid var(--border);">
          <div>
            <div class="text-sm font-medium text-foreground">Attach a screenshot (optional)</div>
            <div class="text-xs text-muted-foreground">${escHtml(state.feedbackAttachmentName || "PNG, JPEG, or WebP up to 5MB")}</div>
          </div>
          <div style="display:flex;align-items:center;gap:6px;">
            <input type="file" accept="image/*" style="display:none;" data-fb-file="1" />
            ${state.feedbackAttachmentName ? `<button type="button" class="csg-select-pill" data-fb-file-clear="1">Clear</button>` : ""}
            <button type="button" class="csg-select-pill" data-fb-file-btn="1">Choose File</button>
          </div>
        </div>
        ${fbStatusHtml}
        <div class="csg-settings-row" style="padding:4px 0;border-bottom:none;">
          <label class="agy-bg-check" style="color:var(--foreground);">
            <input type="checkbox" data-fb-diag="1" ${state.feedbackIncludeDiag ? "checked" : ""} />
            Include diagnostic logs and app version info
          </label>
          <button type="button" class="csg-select-pill" style="background:var(--primary);color:var(--primary-foreground);border-color:var(--primary);" data-fb-submit="1" data-btn-event="${SETTINGS_EVENT_IDS.FEEDBACK_SUBMIT}" ${state.feedbackSubmitting ? "disabled" : ""}>${state.feedbackSubmitting ? "Submitting..." : "Submit"}</button>
        </div>
      </div>
    `;
  }

  function renderModelsPane(pane) {
    const baseModelOpts = Array.from(new Set([
      "Gemini Neon Medium",
      "Gemini Neon High",
      "Gemini Helium Medium",
      "Gemini Flash",
      "Claude Opus 4.6",
      "Claude Sonnet 4.6",
      "GPT-5.4",
      ...(Array.isArray(state.availableModels) ? state.availableModels : []),
    ]));
    const q = state.searchQuery.trim().toLowerCase();
    const nativeGroupsHtml = pane.groups.map((grp) => {
      const controls = grp.controls.map((c) => {
        if (c.id === "orchestrator_model" || c.id === "executor_model") {
          return { ...c, options: baseModelOpts };
        }
        return c;
      }).filter((c) => !q || c.label.toLowerCase().includes(q) || (c.description || "").toLowerCase().includes(q));
      if (controls.length === 0) return "";
      return `
        <div style="margin-bottom:24px;">
          <h3 style="display:inline-block;font-size:14px;font-weight:450;line-height:20px;margin:0 0 8px 0;">${escHtml(grp.title)}</h3>
          ${grp.description ? `<div style="font-size:12px;color:var(--muted-foreground);margin-bottom:10px;">${escHtml(grp.description)}</div>` : ""}
          <div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">${controls.map(renderControl).join("")}</div>
        </div>`;
    }).join("");

    const personaRows = [
      ["default", "Default Persona"],
      ["researcher", "Research Assistant"],
      ["reviewer", "Code Reviewer"],
    ].map(([key, lbl]) => {
      const cur = state.personaModels[key] || "Gemini Neon Medium";
      const optsHtml = baseModelOpts.map((m) => `<option value="${escHtml(m)}" ${m === cur ? "selected" : ""}>${escHtml(m)}</option>`).join("");
      const lowerLbl = lbl.toLowerCase();
      const personaDesc = lowerLbl.endsWith("persona")
        ? `Underlying model for ${lowerLbl}`
        : `Underlying model for ${lowerLbl} persona`;
      return `
        <div class="csg-settings-row">
          <div>
            <div class="text-sm font-medium text-foreground">${escHtml(lbl)}</div>
            <div class="text-xs text-muted-foreground">${escHtml(personaDesc)}</div>
          </div>
          <span class="csg-select-wrap">
            <select class="csg-select-pill" data-persona-model="${escHtml(key)}">${optsHtml}</select>
            ${svgIcon("chevron_down", 12, "csg-select-chevron")}
          </span>
        </div>`;
    }).join("");

    const promptLinesHtml = state.modelsSysPromptLines.length > 0
      ? state.modelsSysPromptLines.map((line, i) => `
          <div class="csg-settings-row" style="gap:8px;">
            <span class="text-xs text-foreground" style="flex:1;font-family:'Google Sans Code',ui-monospace,monospace;">${escHtml(line)}</span>
            <button type="button" class="csg-shortcut-icon-btn" data-models-sp-remove="${i}" aria-label="Remove line" title="Remove line">${svgIcon("close", 13)}</button>
          </div>`).join("")
      : `<div class="csg-settings-row"><span class="text-xs text-muted-foreground">No custom system prompt lines configured.</span></div>`;

    return `
      <div data-role="settings-fullscreen-breadcrumbs" style="display:none;">Settings / ${escHtml(pane.title)}</div>
      <h2 id="csg-pane-title" data-role="settings-title-bar-text" class="m-0 text-xl text-foreground" style="font-size:20px;font-weight:450;line-height:28px;letter-spacing:-0.3px;margin:0 0 4px 0;">${escHtml(pane.title)}</h2>
      <div id="csg-pane-subtitle" style="font-size:14px;line-height:20px;color:var(--muted-foreground);margin-bottom:24px;">${escHtml(pane.subtitle)}</div>
      ${nativeGroupsHtml}

      <div id="agy-settings-models-persona-panel" style="display:flex;flex-direction:column;gap:20px;">
        <div>
          <h3 style="display:inline-block;font-size:14px;font-weight:450;line-height:20px;margin:0 0 8px 0;">Persona Base Models</h3>
          <div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">
            ${personaRows}
          </div>
        </div>

        <div data-agy-opencode-free-card="1">
          <h3 style="display:inline-block;font-size:14px;font-weight:450;line-height:20px;margin:0 0 8px 0;">OpenCode Free Models</h3>
          <div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">
            <div class="csg-settings-row">
              <div>
                <div class="text-sm font-medium text-foreground">Enable OpenCode Free tier</div>
                <div class="text-xs text-muted-foreground">Expose OpenCode Free models in the model picker and fallback pool.</div>
              </div>
              <button type="button" role="switch" aria-checked="${Boolean(state.opencodeFreeEnabled)}" class="csg-switch" data-switch="opencodeFreeEnabled" data-event-id="${SETTINGS_EVENT_IDS.MODEL_AUTODETECT}">
                <span class="csg-switch-thumb"></span>
              </button>
            </div>
          </div>
        </div>

        <div data-agy-freebuff-card="1">
          <h3 style="display:inline-block;font-size:14px;font-weight:450;line-height:20px;margin:0 0 8px 0;">Freebuff Models</h3>
          <div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">
            <div class="csg-settings-row">
              <div>
                <div class="text-sm font-medium text-foreground">Enable Freebuff routing</div>
                <div class="text-xs text-muted-foreground">Include Freebuff endpoints in model selection and auto-detection.</div>
              </div>
              <button type="button" role="switch" aria-checked="${Boolean(state.freebuffEnabled)}" class="csg-switch" data-switch="freebuffEnabled" data-event-id="${SETTINGS_EVENT_IDS.MODEL_AUTODETECT}">
                <span class="csg-switch-thumb"></span>
              </button>
            </div>
          </div>
        </div>

        <div data-agy-chatgpt-card="1">
          <h3 style="display:inline-block;font-size:14px;font-weight:450;line-height:20px;margin:0 0 8px 0;">ChatGPT Models</h3>
          <div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">
            <div class="csg-settings-row">
              <div>
                <div class="text-sm font-medium text-foreground">Enable ChatGPT / Codex models</div>
                <div class="text-xs text-muted-foreground">Use configured OpenAI / ChatGPT credentials for GPT-5 and Codex models.</div>
              </div>
              <div style="display:flex;align-items:center;gap:8px;">
                <button type="button" class="csg-select-pill" data-open-subpane="providers">Configure Providers</button>
                <button type="button" role="switch" aria-checked="${Boolean(state.chatgptModelsEnabled)}" class="csg-switch" data-switch="chatgptModelsEnabled" data-event-id="${SETTINGS_EVENT_IDS.MODEL_AUTODETECT}">
                  <span class="csg-switch-thumb"></span>
                </button>
              </div>
            </div>
          </div>
        </div>

        <div data-agy-sysprompt-card="1">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;gap:8px;flex-wrap:wrap;">
            <h3 style="display:inline-block;font-size:14px;font-weight:450;line-height:20px;margin:0;">System Prompts</h3>
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <button type="button" class="csg-select-pill" data-models-sp-action="refresh">Refresh</button>
              <button type="button" class="csg-select-pill" data-models-sp-action="clear">Clear</button>
              <button type="button" class="csg-select-pill" data-models-sp-action="reset">Reset All</button>
              <button type="button" class="csg-select-pill" data-open-subpane="prompts">Open Full Editor</button>
            </div>
          </div>
          <div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">
            ${promptLinesHtml}
            <div class="csg-settings-row" style="gap:8px;">
              <input type="text" class="csg-settings-input" placeholder="Add a system prompt line..." value="${escHtml(state.modelsNewPromptLine)}" data-models-sp-input="1" />
              <button type="button" class="csg-select-pill" style="display:inline-flex;align-items:center;gap:4px;" data-models-sp-action="add">${svgIcon("plus", 13)} Add Line</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderModsPane(pane) {
    const q = (state.modsQuery || state.searchQuery || "").trim().toLowerCase();
    const total = SETTINGS_MOD_DEFINITIONS.length;
    const enabledCount = SETTINGS_MOD_DEFINITIONS.filter((m) => Boolean(state.modsState[m.id])).length;
    const rowsHtml = SETTINGS_MOD_DEFINITIONS.filter((m) => {
      if (!q) return true;
      return m.title.toLowerCase().includes(q) || m.description.toLowerCase().includes(q) || m.id.toLowerCase().includes(q);
    }).map((m) => {
      const checked = Boolean(state.modsState[m.id]);
      return `
        <div class="csg-settings-row" data-mod-row="${escHtml(m.id)}">
          <div class="min-w-0 flex-1">
            <div class="text-sm font-medium text-foreground">${escHtml(m.title)}</div>
            <div class="text-xs text-muted-foreground">${escHtml(m.description)}</div>
          </div>
          <button type="button" role="switch" aria-checked="${checked}" aria-label="${escHtml(m.title)}"
            class="csg-switch shrink-0" data-mod-toggle="${escHtml(m.id)}">
            <span class="csg-switch-thumb"></span>
          </button>
        </div>`;
    }).join("");

    return `
      <div id="agy-settings-mods-view">
        <div data-role="settings-fullscreen-breadcrumbs" style="display:none;">Settings / ${escHtml(pane.title)}</div>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px;flex-wrap:wrap;">
          <div style="display:flex;align-items:center;gap:8px;">
            <h2 id="csg-pane-title" data-role="settings-title-bar-text" class="m-0 text-xl text-foreground" style="font-size:20px;font-weight:450;line-height:28px;">${escHtml(pane.title)}</h2>
            <span class="csg-settings-status-pill" data-status="connected">${enabledCount}/${total} on</span>
          </div>
          <div style="display:flex;align-items:center;gap:6px;">
            <button type="button" class="csg-select-pill" data-mods-bulk="enable">Enable all</button>
            <button type="button" class="csg-select-pill" data-mods-bulk="disable">Disable all</button>
            <button type="button" class="csg-select-pill" data-mods-bulk="reset">Reset</button>
          </div>
        </div>
        <div id="csg-pane-subtitle" style="font-size:14px;line-height:20px;color:var(--muted-foreground);margin-bottom:16px;">${escHtml(pane.subtitle)}</div>
        <div style="margin-bottom:14px;">
          <input type="search" class="csg-settings-input" placeholder="Filter ${total} mods..." value="${escHtml(state.modsQuery)}" data-mods-search="1" />
        </div>
        <div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">
          ${rowsHtml || '<div class="csg-settings-row"><span class="text-xs text-muted-foreground">No mods match your filter.</span></div>'}
        </div>
      </div>
    `;
  }

  const ACCT_RING_COLS = [
    { id: "gemini-5h", family: "gemini", window: "5h", label: "5h", title: "Gemini 5-hour" },
    { id: "gemini-weekly", family: "gemini", window: "weekly", label: "Wk", title: "Gemini weekly" },
    { id: "3p-5h", family: "claude", window: "5h", label: "5h", title: "Claude and GPT 5-hour" },
    { id: "3p-weekly", family: "claude", window: "weekly", label: "Wk", title: "Claude and GPT weekly" },
  ];
  const ACCT_RING_RADIUS = 8;
  const ACCT_RING_CIRCUMFERENCE = 2 * Math.PI * ACCT_RING_RADIUS;
  const ACCT_REFRESH_SVG = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9L13.5 5.5"/><path d="M13.5 2.5v3h-3"/></svg>';
  const ACCT_DELETE_SVG = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8h5.8l.6-8M7 7v3.5M9 7v3.5"/></svg>';
  const ACCT_HDR_REFRESH_SVG = '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9L13.5 5.5"/><path d="M13.5 2.5v3h-3"/></svg>';
  const ACCT_AVATAR_COLORS = ["#1a73e8", "#7c3aed", "#0d9488", "#d97706", "#db2777", "#2563eb", "#059669"];

  function acctProviderCode(providerRaw) {
    const p = String(providerRaw || "antigravity").trim().toLowerCase();
    if (!p || p === "antigravity" || p === "google" || p === "darkmatter") return 0;
    if (p === "claude") return 1;
    if (p === "aistudio") return 2;
    if (p === "geminiweb") return 3;
    if (p === "minimax") return 4;
    if (p === "opencode") return 5;
    if (p === "freebuff") return 6;
    if (p === "chatgpt") return 7;
    return 8;
  }

  function acctProviderLabel(providerRaw) {
    const p = String(providerRaw || "antigravity").trim().toLowerCase();
    if (!p || p === "antigravity" || p === "google" || p === "darkmatter") return "Antigravity";
    if (p === "claude") return "Claude";
    if (p === "aistudio") return "AI Studio";
    if (p === "geminiweb") return "Gemini Web";
    if (p === "minimax") return "MiniMax";
    if (p === "opencode") return "OpenCode";
    if (p === "freebuff") return "Freebuff";
    if (p === "chatgpt") return "ChatGPT";
    if (p === "tokenmaxxing") return "Tokenmaxxing";
    if (p === "puter") return "Puter";
    return String(providerRaw || "Provider");
  }

  function acctPlanBucketKey(planLabel) {
    const k = String(planLabel || "").trim().toLowerCase();
    if (!k) return "unknown";
    if (k.includes("ultra")) return "ultra";
    if (k.includes("max")) return "max";
    if (k.includes("enterprise")) return "enterprise";
    if (k.includes("pro")) return "pro";
    if (k.includes("teams")) return "teams";
    if (k.includes("standard")) return "standard";
    if (k.includes("free")) return "free";
    return "unknown";
  }

  function acctEvalRingHot(frac, disabledGated) {
    const hot = typeof window !== "undefined" ? window.CSGHot : null;
    if (hot && typeof hot.evalAccountRing === "function") {
      const res = hot.evalAccountRing(frac, Boolean(disabledGated), ACCT_RING_RADIUS);
      if (res) return res;
    }
    if (disabledGated) {
      return { known: true, level: "low", pct: 0, dash: 0, circumference: ACCT_RING_CIRCUMFERENCE };
    }
    if (typeof frac !== "number" || !Number.isFinite(frac) || frac < 0) {
      return { known: false, level: "unknown", pct: null, dash: 0, circumference: ACCT_RING_CIRCUMFERENCE };
    }
    const f = Math.max(0, Math.min(1, frac));
    const level = f >= 0.5 ? "ok" : f >= 0.2 ? "warn" : "low";
    return {
      known: true,
      level,
      pct: Math.round(f * 100),
      dash: Math.round(f * ACCT_RING_CIRCUMFERENCE * 100) / 100,
      circumference: ACCT_RING_CIRCUMFERENCE,
    };
  }

  function acctPctToFrac(val) {
    if (val === null || val === undefined || val === "") return -1;
    const n = Number(val);
    if (!Number.isFinite(n)) return -1;
    if (n > 1) return Math.max(0, Math.min(1, n / 100));
    if (n < 0) return -1;
    return n;
  }

  function acctRenderRingHtml(col, frac, disabledGated, resetText) {
    const st = acctEvalRingHot(frac, disabledGated);
    const reset = String(resetText || "").trim();
    const tip = disabledGated
      ? `${col.title}: 0% left (weekly limit reached${reset ? `, resets in ${reset}` : ""})`
      : st.known
        ? `${col.title}: ${st.pct}% left${reset && reset.toLowerCase() !== "ready" ? `, resets in ${reset}` : ""}`
        : `${col.title}: quota unknown`;
    const arcSvg = st.known && st.dash > 0
      ? `<circle class="agy-ring-arc" cx="11" cy="11" r="${ACCT_RING_RADIUS}" fill="none" stroke-width="3" stroke-linecap="round" stroke-dasharray="${st.dash} ${st.circumference}" transform="rotate(-90 11 11)"></circle>`
      : "";
    return `<span class="agy-ring agy-ring--${st.level}" data-ring-id="${escHtml(col.id)}" title="${escHtml(tip)}" aria-label="${escHtml(tip)}"><svg viewBox="0 0 22 22" width="22" height="22" aria-hidden="true"><circle class="agy-ring-track" cx="11" cy="11" r="${ACCT_RING_RADIUS}" fill="none" stroke-width="3"></circle>${arcSvg}</svg></span>`;
  }

  function acctAvatarHtml(acct, idx) {
    const label = String(acct.nickname || acct.email || acct.label || "A").trim();
    const ch = (label[0] || "A").toUpperCase();
    const bg = ACCT_AVATAR_COLORS[idx % ACCT_AVATAR_COLORS.length];
    if (acct.avatarUrl) {
      return `<img class="csg-acct-avatar-img" src="${escHtml(acct.avatarUrl)}" alt="" width="28" height="28" onerror="if(!this.dataset.fb){this.dataset.fb='1';this.src='/ui/accounts/avatar.png';}" />`;
    }
    return `<span class="agy-m3-avatar" style="background:${bg};" aria-hidden="true">${escHtml(ch)}</span>`;
  }

  function collectUnifiedAccountsForSettings() {
    const primary = state.usage && state.usage.primary ? state.usage.primary : {};
    const pool = (state.usage && state.usage.rotationPool && Array.isArray(state.usage.rotationPool.accounts))
      ? state.usage.rotationPool.accounts
      : [];
    const providerAccts = (state.usage && Array.isArray(state.usage.providers)) ? state.usage.providers : [];
    const nicknames = state.accountsNicknames && typeof state.accountsNicknames === "object" ? state.accountsNicknames : {};
    const overrides = state.accountsOverrides && typeof state.accountsOverrides === "object" ? state.accountsOverrides : {};
    const removedSet = state.accountsRemovedIds instanceof Set ? state.accountsRemovedIds : new Set();

    const rawList = [];
    const seenKeys = new Set();
    const pushItem = (item) => {
      if (!item || typeof item !== "object") return;
      const id = String(item.id || item.email || item.label || "").trim();
      const email = String(item.email || "").trim();
      const prov = String(item.provider || "antigravity").trim().toLowerCase();
      const dedup = `${prov}::${(email || id).toLowerCase()}`;
      if (!id || removedSet.has(id) || seenKeys.has(dedup)) return;
      seenKeys.add(dedup);
      const ov = overrides[id] || {};
      const inPool = ov.inPool !== undefined ? Boolean(ov.inPool) : (item.inPool !== false && !item.disabled && !item.paused);
      const suspended = ov.suspended !== undefined ? Boolean(ov.suspended) : Boolean(item.suspended || item.state === "suspended");
      const active = ov.active !== undefined ? Boolean(ov.active) : Boolean(item.active || item.isPrimary);
      const nickname = nicknames[id] !== undefined ? String(nicknames[id]) : String(item.nickname || "");
      rawList.push({
        id,
        email: email || String(item.label || id),
        label: String(item.label || ""),
        nickname,
        provider: prov,
        providerCode: acctProviderCode(prov),
        plan: String(item.plan || item.planTier || ""),
        inPool,
        suspended,
        authExpired: Boolean(item.authExpired || item.state === "auth_expired"),
        reauth: Boolean(item.reauth),
        active: inPool && !suspended && active,
        avatarUrl: item.avatarUrl || (active && prov === "antigravity" ? "/ui/accounts/avatar.png" : ""),
        ringFracs: [
          acctPctToFrac(item.g5h ?? item.fiveHour),
          acctPctToFrac(item.gWk ?? item.weekly),
          acctPctToFrac(item.c5h),
          acctPctToFrac(item.cWk),
        ],
        ringResets: [
          String(item.g5hReset || item.fiveHourReset || ""),
          String(item.gWkReset || item.weeklyReset || ""),
          String(item.c5hReset || ""),
          String(item.cWkReset || ""),
        ],
        ringDisabledMask: Number(item.ringDisabledMask || 0),
      });
    };

    for (const a of pool) pushItem(a);
    if (primary.email || primary.displayName) {
      const mList = Array.isArray(primary.models) ? primary.models : [];
      const findModelPct = (rx) => {
        const hit = mList.find((m) => rx.test(String(m?.modelId || m?.displayName || "")));
        return hit ? hit.remainingPct : null;
      };
      const findModelReset = (rx) => {
        const hit = mList.find((m) => rx.test(String(m?.modelId || m?.displayName || "")));
        return hit ? String(hit.resetIn || "") : "";
      };
      pushItem({
        id: primary.id || primary.email || "primary",
        email: primary.email || primary.displayName || "Account",
        label: primary.displayName || "",
        plan: primary.planTier || "",
        provider: "antigravity",
        active: true,
        inPool: true,
        g5h: findModelPct(/gemini-5h|five hour/i),
        gWk: findModelPct(/gemini-neon|gemini.*weekly/i),
        c5h: findModelPct(/claude.*5h/i),
        cWk: findModelPct(/claude.*wk|claude.*weekly/i),
        g5hReset: findModelReset(/gemini-5h|five hour/i),
        gWkReset: findModelReset(/gemini-neon|gemini.*weekly/i),
        c5hReset: findModelReset(/claude.*5h/i),
        cWkReset: findModelReset(/claude.*wk|claude.*weekly/i),
      });
    }
    for (const pr of providerAccts) pushItem(pr);
    for (const p of state.accountsProfiles) pushItem(p);

    const activeKey = String(state.accountsActiveId || "").trim();
    const hot = typeof window !== "undefined" ? window.CSGHot : null;
    let hotRes = null;
    if (hot && typeof hot.processAccountsPool === "function" && rawList.length > 0) {
      hotRes = hot.processAccountsPool(
        rawList.map((a) => ({
          key: a.id,
          email: a.email,
          nickname: a.nickname,
          plan: a.plan,
          providerCode: a.providerCode,
          flags:
            (a.inPool ? 1 : 0) |
            (a.active ? 2 : 0) |
            (a.suspended ? 4 : 0) |
            (a.authExpired ? 8 : 0) |
            (a.reauth ? 16 : 0),
          ringFracs: a.ringFracs,
          ringDisabledMask: a.ringDisabledMask,
        })),
        { activeKey, hidePii: Boolean(state.accountsHidePii), fallbackFirstInPool: true }
      );
    }

    if (hotRes && Array.isArray(hotRes.sortedIndices) && hotRes.sortedIndices.length === rawList.length) {
      const ordered = [];
      for (let i = 0; i < hotRes.sortedIndices.length; i += 1) {
        const idx = hotRes.sortedIndices[i];
        const a = rawList[idx];
        const hr = hotRes.rows[idx];
        ordered.push({
          ...a,
          active: idx === hotRes.activeIndex,
          planKey: hr.planKey || acctPlanBucketKey(a.plan),
          planLabel: hr.planLabel || a.plan,
          rowSig: hr.sig,
          badgeMask: hr.badges,
        });
      }
      return ordered;
    }

    let resolvedActive = -1;
    if (activeKey) {
      resolvedActive = rawList.findIndex(
        (a) => a.inPool && !a.suspended && (a.id.toLowerCase() === activeKey.toLowerCase() || a.email.toLowerCase() === activeKey.toLowerCase())
      );
    }
    if (resolvedActive < 0) resolvedActive = rawList.findIndex((a) => a.inPool && !a.suspended && a.active);
    if (resolvedActive < 0) resolvedActive = rawList.findIndex((a) => a.inPool && !a.suspended);

    return rawList.map((a, idx) => ({
      ...a,
      active: idx === resolvedActive,
      planKey: acctPlanBucketKey(a.plan),
      planLabel: a.plan,
      rowSig: `${a.id}:${a.email}:${a.nickname}:${a.inPool ? 1 : 0}:${idx === resolvedActive ? 1 : 0}:${a.suspended ? 1 : 0}`,
      badgeMask: (a.suspended ? 1 : 0) | (!a.inPool ? 2 : 0) | (a.authExpired ? 4 : 0) | (a.reauth ? 8 : 0),
    }));
  }

  function renderAccountsPane(_pane) {
    const accounts = collectUnifiedAccountsForSettings();
    const hidePii = Boolean(state.accountsHidePii);
    const autoSwitch = state.accountsAutoSwitch !== false;
    const editingId = String(state.accountsEditingId || "");

    const headerRowHtml = accounts.length > 0
      ? `
        <div class="agy-acct-head" role="presentation">
          <span class="agy-acct-head-lead">Account</span>
          <span class="agy-acct-head-plan">Plan</span>
          <span class="agy-acct-rings">
            <span class="agy-acct-head-group" data-family="gemini">
              <span class="agy-acct-head-title" title="Gemini models">Gemini</span>
              <span class="agy-acct-head-labels"><span title="Gemini 5-hour">5h</span><span title="Gemini weekly">Wk</span></span>
            </span>
            <span class="agy-acct-head-group" data-family="claude">
              <span class="agy-acct-head-title" title="Claude and GPT models">Claude</span>
              <span class="agy-acct-head-labels"><span title="Claude and GPT 5-hour">5h</span><span title="Claude and GPT weekly">Wk</span></span>
            </span>
          </span>
          <span class="agy-acct-head-tail" title="In pool">On</span>
          <span class="agy-acct-col-refresh" aria-hidden="true"></span>
          <span class="agy-acct-head-del"></span>
        </div>`
      : "";

    const rowsHtml = accounts.length > 0
      ? accounts.map((a, idx) => {
          const provLabel = acctProviderLabel(a.provider);
          const displayLabel = a.nickname || a.email || a.label || a.id;
          const visibleLabel = hidePii ? (a.provider === "claude" ? "Claude" : provLabel) : displayLabel;
          const fullTitle = hidePii
            ? visibleLabel
            : (a.nickname && a.email && a.nickname !== a.email ? `${a.nickname} (${a.email})` : displayLabel);
          const planText = a.planLabel ? `&middot; ${escHtml(a.planLabel)}` : "";
          const isEditing = editingId === a.id;

          const badgeParts = [`<span class="agy-acct-badge agy-acct-badge--muted">${escHtml(provLabel)}</span>`];
          if (a.suspended) badgeParts.push('<span class="agy-acct-badge agy-acct-badge--suspended">Suspended</span>');
          if (!a.inPool) badgeParts.push('<span class="agy-acct-badge agy-acct-badge--off">Off</span>');
          if (a.authExpired) badgeParts.push('<span class="agy-acct-badge agy-acct-badge--suspended">Auth expired</span>');
          if (a.reauth) badgeParts.push('<span class="agy-acct-badge agy-acct-badge--cooldown">Re-auth</span>');

          const ringsHtml = ACCT_RING_COLS.map((col, ci) =>
            acctRenderRingHtml(col, a.ringFracs[ci], ((a.ringDisabledMask >> ci) & 1) !== 0, a.ringResets[ci])
          ).join("");

          const nameLineHtml = isEditing
            ? `<input type="text" class="agy-acct-nick-input" value="${escHtml(a.nickname || a.email)}" placeholder="Enter name (empty to reset)" maxlength="64" data-acct-nick-input="${escHtml(a.id)}" />`
            : `<span class="agy-m3-email" title="${escHtml(fullTitle)}" data-acct-email="${escHtml(a.id)}">${escHtml(visibleLabel)}</span><button type="button" class="agy-acct-edit-btn" title="Rename" aria-label="Rename" data-acct-rename="${escHtml(a.id)}">Rename</button>`;

          return `
            <div class="agy-m3-pool-item agy-acct-row"
              data-profile="${escHtml(a.id)}"
              data-provider="${escHtml(a.provider)}"
              data-agy-row-sig="${escHtml(a.rowSig || "")}"
              ${a.active ? 'data-active="true"' : ""}
              ${!a.inPool ? 'data-excluded="true"' : ""}
              ${a.suspended ? 'data-suspended="true"' : ""}
              ${a.inPool ? 'data-clickable="true"' : ""}
              ${isEditing ? 'data-editing="true"' : ""}
              title="${a.inPool ? (autoSwitch ? "Make this the active account" : "Use only this account") : ""}">
              <div class="csg-acct-lead">
                ${acctAvatarHtml(a, idx)}
                <div class="agy-m3-account-meta">
                  <div class="agy-acct-name-line"${isEditing ? ' data-editing="true"' : ""}>${nameLineHtml}</div>
                  <span class="agy-acct-badges">${badgeParts.join("")}</span>
                </div>
              </div>
              <span class="agy-acct-plan" data-plan="${escHtml(a.planKey || "unknown")}" title="${a.planLabel ? `Plan: ${escHtml(a.planLabel)}` : "Plan unknown"}">${planText}</span>
              <span class="agy-acct-rings">${ringsHtml}</span>
              <label class="agy-provider-switch agy-acct-switch" data-acct-switch-wrap="1">
                <input type="checkbox" class="agy-provider-toggle agy-acct-toggle" role="switch"
                  ${a.inPool ? "checked" : ""}
                  aria-checked="${a.inPool ? "true" : "false"}"
                  aria-label="${a.inPool ? "Disable" : "Enable"} ${escHtml(fullTitle)}"
                  title="${a.suspended && !a.inPool ? "Marked suspended; turn on to clear suspension and retry this account." : (a.inPool ? "In pool. Turn off to stop using this account." : "Off. Turn on to use this account.")}"
                  data-acct-pool-toggle="${escHtml(a.id)}" />
                <span class="agy-provider-switch-track"></span>
              </label>
              <button type="button" class="agy-m3-refresh-btn agy-acct-refresh" data-agy-acct-refresh="1" data-acct-row-refresh="${escHtml(a.id)}" title="Refresh ${escHtml(fullTitle)}" aria-label="Refresh ${escHtml(fullTitle)}">${ACCT_REFRESH_SVG}</button>
              <button type="button" class="agy-m3-remove-btn agy-acct-delete" data-acct-remove="${escHtml(a.id)}" title="Delete ${escHtml(fullTitle)} permanently" aria-label="Delete ${escHtml(fullTitle)} permanently">${ACCT_DELETE_SVG}</button>
            </div>`;
        }).join("")
      : '<div class="agy-m3-section-label agy-acct-empty">No accounts in pool yet. Click Add Account to connect one.</div>';

    /* Verbatim Antigravity Add Account OAuth logos (agentic-patches live.js) */
    const OAUTH_GEMINI_LOGO_SVG =
      '<svg xmlns="http://www.w3.org/2000/svg" data-icon="" data-agy-model-logo="gemini" aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" class="shrink-0 select-none agy-gemini-logo" style="display:block;width:14px;height:14px;">' +
      '<defs>' +
      '<linearGradient id="agy-gem-base" x1="0%" y1="0%" x2="100%" y2="100%">' +
      '<stop offset="0%" stop-color="#EA4335"/>' +
      '<stop offset="35%" stop-color="#FBBC04"/>' +
      '<stop offset="68%" stop-color="#34A853"/>' +
      '<stop offset="100%" stop-color="#4285F4"/>' +
      '</linearGradient>' +
      '<radialGradient id="agy-gem-r" cx="50%" cy="6%" r="46%"><stop offset="0%" stop-color="#EA4335"/><stop offset="45%" stop-color="#EA4335" stop-opacity="0.85"/><stop offset="100%" stop-color="#EA4335" stop-opacity="0"/></radialGradient>' +
      '<radialGradient id="agy-gem-y" cx="6%" cy="50%" r="46%"><stop offset="0%" stop-color="#FBBC04"/><stop offset="45%" stop-color="#FBBC04" stop-opacity="0.85"/><stop offset="100%" stop-color="#FBBC04" stop-opacity="0"/></radialGradient>' +
      '<radialGradient id="agy-gem-g" cx="50%" cy="94%" r="46%"><stop offset="0%" stop-color="#34A853"/><stop offset="45%" stop-color="#34A853" stop-opacity="0.85"/><stop offset="100%" stop-color="#34A853" stop-opacity="0"/></radialGradient>' +
      '<radialGradient id="agy-gem-b" cx="94%" cy="50%" r="46%"><stop offset="0%" stop-color="#4285F4"/><stop offset="45%" stop-color="#4285F4" stop-opacity="0.85"/><stop offset="100%" stop-color="#4285F4" stop-opacity="0"/></radialGradient>' +
      '</defs>' +
      '<path d="M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z" fill="url(#agy-gem-base)"/>' +
      '<path d="M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z" fill="url(#agy-gem-r)"/>' +
      '<path d="M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z" fill="url(#agy-gem-y)"/>' +
      '<path d="M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z" fill="url(#agy-gem-g)"/>' +
      '<path d="M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z" fill="url(#agy-gem-b)"/>' +
      '</svg>';

    const OAUTH_CLAUDE_LOGO_SVG =
      '<svg xmlns="http://www.w3.org/2000/svg" data-icon="" data-agy-model-logo="claude" aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="#d97757" class="shrink-0 select-none agy-claude-logo" style="display:block;width:14px;height:14px;color:#d97757;">' +
      '<path d="M4.71 15.96l4.72-2.65.08-.23-.08-.13h-.23l-.79-.05-2.69-.07-2.34-.1-2.26-.12-.57-.12-.53-.71.05-.35.48-.32.69.06 1.52.1 2.28.16 1.65.1 2.45.25h.39l.05-.16-.13-.1-.1-.09L7.2 9.48 4.65 7.79l-1.33-.97-.72-.49-.36-.46-.16-1 .65-.72.88.06.22.06.89.68 1.9 1.47 2.48 1.83.36.3.15-.1-.02-.08-.16-.27-1.35-2.44-1.44-2.48-.64-1.03-.17-.62c-.06-.25-.1-.47-.1-.73l.75-1.01.41-.13.99.13.42.36.62 1.41 1 2.22 1.55 3.02.45.9.24.83.09.25h.16v-.15l.13-1.7.24-2.1.23-2.69.08-.76.37-.9.74-.49.58.28.48.68-.07.44-.28 1.85-.56 2.9-.36 1.94h.21l.24-.24.98-1.3 1.65-2.06.73-.82.85-.9.54-.43h1.03l.76 1.13-.34 1.16-1.06 1.35-.88 1.14-1.26 1.7-.79 1.36.07.11.19-.02 2.85-.61 1.54-.28 1.84-.31.83.39.09.4-.33.81-1.97.48-2.31.46-3.44.81-.04.03.05.06 1.55.15.66.03h1.62l3.02.22.79.52.47.64-.08.48-1.21.62-1.64-.39-3.82-.91-1.31-.33h-.18v.11l1.09 1.07 2 1.81 2.51 2.33.13.58-.32.45-.34-.05-2.2-1.66-.85-.74-1.93-1.62h-.13v.17l.44.65 2.35 3.53.12 1.08-.17.35-.61.21-.67-.12-1.37-1.93-1.42-2.17-1.14-1.95-.14.08-.68 7.26-.32.37-.73.28-.61-.46-.32-.75.32-1.48.39-1.93.32-1.53.28-1.9.17-.63-.01-.04-.14.02-1.44 1.98-2.19 2.96-1.73 1.85-.41.17-.72-.37.07-.66.4-.59 2.4-3.05 1.44-1.89.94-1.09-.01-.16h-.06L6.3 18.23l-1.14.15-.49-.46.06-.75.23-.24 1.92-1.32z"/>' +
      '</svg>';

    const OAUTH_OPENAI_LOGO_SVG =
      '<svg xmlns="http://www.w3.org/2000/svg" data-icon="" data-agy-model-logo="chatgpt" aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="#10a37f" class="shrink-0 select-none agy-openai-logo" style="display:block;width:14px;height:14px;color:#10a37f;">' +
      '<path d="M22.282 9.821a5.985 5.985 0 0 0-.516-4.91 6.046 6.046 0 0 0-6.51-2.9A6.065 6.065 0 0 0 4.981 4.18a5.985 5.985 0 0 0-3.998 2.9 6.046 6.046 0 0 0 .743 7.097 5.98 5.98 0 0 0 .51 4.911 6.051 6.051 0 0 0 6.515 2.9A5.985 5.985 0 0 0 13.26 24a6.056 6.056 0 0 0 5.772-4.206 5.99 5.99 0 0 0 3.997-2.9 6.056 6.056 0 0 0-.747-7.073zM13.26 22.43a4.476 4.476 0 0 1-2.876-1.04l.141-.081 4.779-2.758a.795.795 0 0 0 .392-.681v-6.737l2.02 1.168a.071.071 0 0 1 .038.052v5.583a4.504 4.504 0 0 1-4.494 4.494zM3.6 18.304a4.47 4.47 0 0 1-.535-3.014l.142.085 4.783 2.759a.771.771 0 0 0 .78 0l5.843-3.369v2.332a.08.08 0 0 1-.033.062L9.74 19.95a4.5 4.5 0 0 1-6.14-1.646zM2.34 7.896a4.485 4.485 0 0 1 2.366-1.973V11.6a.766.766 0 0 0 .388.676l5.815 3.355-2.02 1.168a.076.076 0 0 1-.071 0l-4.83-2.786A4.504 4.504 0 0 1 2.34 7.872zm16.597 3.855l-5.833-3.387L15.119 7.2a.076.076 0 0 1 .071 0l4.83 2.791a4.494 4.494 0 0 1-.676 8.105v-5.678a.79.79 0 0 0-.407-.667zm2.01-3.023l-.141-.085-4.774-2.782a.776.776 0 0 0-.785 0L9.409 9.23V6.897a.066.066 0 0 1 .028-.061l4.83-2.787a4.5 4.5 0 0 1 6.68 4.66zm-12.64 4.135l-2.02-1.164a.08.08 0 0 1-.038-.057V6.075a4.5 4.5 0 0 1 7.375-3.453l-.142.08L8.704 5.46a.795.795 0 0 0-.393.681zm1.097-2.365l2.602-1.5 2.607 1.5v2.999l-2.597 1.5-2.607-1.5z" fill="#10a37f"/>' +
      '</svg>';

    const OAUTH_OPENCODE_LOGO_SVG =
      '<svg xmlns="http://www.w3.org/2000/svg" data-icon="" data-agy-model-logo="opencode" aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="#8b5cf6" fill-rule="evenodd" class="shrink-0 select-none agy-opencode-logo" style="display:block;width:14px;height:14px;color:#8b5cf6;"><path d="M16 6H8v12h8V6zm4 16H4V2h16v20z"></path></svg>';

    const OAUTH_FREEBUFF_LOGO_SVG =
      '<svg xmlns="http://www.w3.org/2000/svg" data-icon="" data-agy-model-logo="freebuff" aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#22c55e" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" class="shrink-0 select-none" style="display:block;width:14px;height:14px;"><path d="M13 2 3 14h9l-1 8 10-12h-9l1-8Z"/></svg>';

    const OAUTH_MINIMAX_LOGO_SVG =
      '<svg xmlns="http://www.w3.org/2000/svg" data-icon="" data-agy-model-logo="minimax" aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" class="shrink-0 select-none" style="display:block;width:14px;height:14px;">' +
      '<defs><linearGradient id="agy-mm-g" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0%" stop-color="#ff6b6b"/><stop offset="50%" stop-color="#e23b7c"/><stop offset="100%" stop-color="#7c3aed"/>' +
      '</linearGradient></defs>' +
      '<rect x="0.5" y="0.5" width="23" height="23" rx="5" fill="#000000"/>' +
      '<rect x="3.5" y="9" width="2.4" height="6" rx="1.2" fill="url(#agy-mm-g)"/>' +
      '<rect x="7.1" y="6" width="2.4" height="12" rx="1.2" fill="url(#agy-mm-g)"/>' +
      '<rect x="10.7" y="8" width="2.4" height="8" rx="1.2" fill="url(#agy-mm-g)"/>' +
      '<rect x="14.3" y="4.5" width="2.4" height="15" rx="1.2" fill="url(#agy-mm-g)"/>' +
      '<rect x="17.9" y="8.5" width="2.4" height="7" rx="1.2" fill="url(#agy-mm-g)"/>' +
      '</svg>';

    const OAUTH_TOKENMAXXING_LOGO_SVG =
      '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 2 3 14h9l-1 8 10-12h-9l1-8Z"/></svg>';

    const OAUTH_PUTER_CLOUD_SVG =
      '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/></svg>';

    const OAUTH_RIGHT_CHEVRON_SVG =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -960 960 960" width="14" height="14" fill="currentColor" aria-hidden="true" class="shrink-0 opacity-50"><path d="M504-480 320-664l56-56 240 240-240 240-56-56 184-184Z"/></svg>';

    const uniqueOAuthLogoSvg = (svg) => {
      oauthLogoSeq += 1;
      const suffix = String(oauthLogoSeq);
      return String(svg || "")
        .replace(/agy-mm-g/g, `agy-mm-g-${suffix}`)
        .replace(/agy-gem-(base|[crygb])/g, `agy-gem-$1-${suffix}`);
    };

    const ensureOAuthAddStyles = () => {
      if (typeof document === "undefined" || document.getElementById("csg-oauth-add-styles")) return;
      const st = document.createElement("style");
      st.id = "csg-oauth-add-styles";
      st.textContent = [
        ".agy-btn-primary{height:32px;padding:0 12px;border-radius:var(--radius-lg,8px);border:0;background:var(--primary);color:var(--primary-foreground);box-shadow:0 1px 2px rgba(0,0,0,0.05);font:inherit;font-size:var(--text-base,14px);font-weight:500;cursor:pointer;}",
        ".agy-btn-primary:disabled{opacity:0.6;cursor:default;}",
        ".agy-btn-secondary{height:28px;padding:0 10px;border-radius:var(--radius-md,6px);border:0;background:var(--secondary);color:var(--secondary-foreground);font:inherit;font-size:var(--text-base,14px);font-weight:500;cursor:pointer;}",
        ".agy-btn-secondary:hover{color:var(--foreground);}",
        ".agy-oauth-btn-col{display:flex;flex-direction:column;gap:8px;margin-top:14px;}",
        ".agy-oauth-btn{display:flex !important;align-items:center !important;justify-content:flex-start !important;gap:10px !important;width:100% !important;min-height:40px !important;padding:8px 14px !important;text-align:left !important;border-radius:10px !important;box-sizing:border-box !important;}",
        ".agy-oauth-btn-icon{display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;flex-shrink:0;}",
        ".agy-oauth-btn-icon svg{width:16px;height:16px;display:block;}",
        ".agy-oauth-btn-label{flex:1 1 auto;min-width:0;font-size:var(--text-compact,13px);font-weight:500;line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}",
        ".agy-oauth-btn-chev{display:inline-flex;align-items:center;justify-content:center;opacity:0.6;flex-shrink:0;}",
        ".agy-add-acct-panel{max-width:440px;margin:12px 0 16px;padding:16px;border-radius:12px;border:1px solid var(--card-border,var(--border));background:var(--card,#131317);color:var(--foreground);}",
        ".agy-add-modal-top{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;}",
        ".agy-add-modal-close{width:28px;height:28px;flex-shrink:0;display:inline-flex;align-items:center;justify-content:center;border:0;border-radius:8px;background:rgba(255,255,255,0.08);color:var(--foreground);cursor:pointer;}",
        ".agy-add-modal-close:hover{background:rgba(255,255,255,0.16);}",
        ".agy-add-acct-panel .agy-card-title{font-size:15px;font-weight:600;color:var(--foreground);}",
        ".agy-add-acct-panel .agy-card-sub{margin-top:2px;font-size:12px;color:var(--muted-foreground);}",
        ".agy-oauth-subpanel{display:flex;flex-direction:column;gap:8px;margin-top:10px;padding:10px 12px;border-radius:8px;border:1px solid var(--border);background:rgba(255,255,255,0.025);}",
        ".agy-oauth-input-row{display:flex;gap:6px;align-items:center;}",
        ".agy-oauth-hint{font-size:var(--text-xs,11px);color:var(--muted-foreground);line-height:1.4;}",
        ".agy-oauth-device-box{display:flex;flex-direction:column;gap:8px;margin-top:12px;padding:10px 12px;border-radius:8px;border:1px solid var(--agy-m3-border,rgba(128,128,140,0.28));}",
        ".agy-oauth-device-top{display:flex;align-items:center;gap:8px;flex-wrap:wrap;}",
        ".agy-oauth-device-code{font-size:var(--text-lg,16px);font-weight:700;letter-spacing:0.08em;}",
        ".agy-add-acct-status{margin-top:10px;font-size:12px;color:var(--muted-foreground);}",
        ".agy-add-acct-status[data-error=\"1\"]{color:var(--error,#de5555);}",
        ".agy-geminiweb-login-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;}",
        ".agy-geminiweb-spinner{width:12px;height:12px;border-radius:999px;border:2px solid currentColor;border-top-color:transparent;display:inline-block;animation:agy-acct-spin 700ms linear infinite;}",
      ].join("\n");
      document.head.appendChild(st);
    };
    if (state.accountsAddOpen) ensureOAuthAddStyles();

    const OAUTH_PROVIDERS = [
      { id: "gemini", label: "Sign in with Gemini", logo: OAUTH_GEMINI_LOGO_SVG, primary: true },
      { id: "claude", label: "Sign in with Claude", logo: OAUTH_CLAUDE_LOGO_SVG, primary: false },
      { id: "aistudio", label: "Sign in with AI Studio", logo: OAUTH_GEMINI_LOGO_SVG, primary: false },
      { id: "geminiweb", label: "Sign in with Gemini Web", logo: OAUTH_GEMINI_LOGO_SVG, primary: false },
      { id: "chatgpt", label: "Sign in with ChatGPT Web", logo: OAUTH_OPENAI_LOGO_SVG, primary: false },
      { id: "opencode", label: "Sign in with OpenCode", logo: OAUTH_OPENCODE_LOGO_SVG, primary: false },
      { id: "freebuff", label: "Sign in with Freebuff", logo: OAUTH_FREEBUFF_LOGO_SVG, primary: false },
      { id: "minimax", label: "Sign in with MiniMax", logo: OAUTH_MINIMAX_LOGO_SVG, primary: false },
      { id: "tokenmaxxing", label: "Sign in with Tokenmaxxing", logo: OAUTH_TOKENMAXXING_LOGO_SVG, primary: false },
      { id: "puter", label: "Sign in with Puter", logo: OAUTH_PUTER_CLOUD_SVG, primary: false },
    ];

    const renderOAuthBtn = (p) => `
      <button type="button" class="${p.primary ? "agy-btn-primary" : "agy-btn-secondary"} agy-oauth-btn" data-oauth-provider="${escHtml(p.id)}"${state.accountsAddBusy ? " disabled" : ""}>
        <span class="agy-oauth-btn-icon" aria-hidden="true">${uniqueOAuthLogoSvg(p.logo)}</span>
        <span class="agy-oauth-btn-label">${escHtml(p.label)}</span>
        <span class="agy-oauth-btn-chev" aria-hidden="true">${OAUTH_RIGHT_CHEVRON_SVG}</span>
      </button>`;

    const activePanel = String(state.accountsAddPanel || "");
    const mmRegion = String(state.accountsAddMmRegion || "en");
    const devFlow = state.accountsAddDeviceFlow && typeof state.accountsAddDeviceFlow === "object" ? state.accountsAddDeviceFlow : null;
    const statusText = String(state.accountsAddStatus || "").trim();
    const statusErr = Boolean(state.accountsAddStatusError);

    let subPanelHtml = "";
    if (activePanel === "gemini") {
      const gUrl = String(state.accountsAddGoogleUrl || "");
      subPanelHtml = `
        <div class="agy-oauth-subpanel" data-oauth-panel="gemini">
          ${gUrl ? `<a href="${escHtml(gUrl)}" target="_blank" rel="noopener noreferrer" class="agy-btn-secondary" style="text-align:center;text-decoration:none;padding:8px 12px;line-height:1.2;">Open Google Sign-In</a>` : ""}
          <input type="text" class="csg-settings-input" placeholder="Paste callback URL (if redirect fails on remote host)" data-oauth-google-cb="1" />
          <div class="agy-oauth-input-row">
            <button type="button" class="agy-btn-primary" style="flex:1;" data-oauth-google-complete="1">Complete Sign-In</button>
            <button type="button" class="agy-btn-secondary" data-oauth-sub-cancel="1">Cancel</button>
          </div>
        </div>`;
    } else if (activePanel === "claude") {
      subPanelHtml = `
        <div class="agy-oauth-subpanel" data-oauth-panel="claude">
          <button type="button" class="agy-btn-secondary" style="width:100%;font-size:var(--text-sm,12px);" data-oauth-import="claude">Import ~/.claude/.credentials.json</button>
          <div class="agy-oauth-input-row">
            <input type="text" class="csg-settings-input" placeholder="Label" style="width:100px;flex:0 0 100px;" data-oauth-key-label="claude" />
            <input type="password" class="csg-settings-input" placeholder="sk-ant-..." style="flex:1;" data-oauth-key-value="claude" />
            <button type="button" class="agy-btn-secondary" data-oauth-key-save="claude">Add</button>
          </div>
          <button type="button" class="agy-btn-secondary" style="width:100%;font-size:var(--text-sm,12px);" data-oauth-sub-cancel="1">Cancel</button>
        </div>`;
    } else if (activePanel === "aistudio") {
      subPanelHtml = `
        <div class="agy-oauth-subpanel" data-oauth-panel="aistudio">
          <button type="button" class="agy-btn-primary" style="width:100%;font-size:var(--text-sm,12px);" data-oauth-browser-start="aistudio">Sign in with Google</button>
          <div class="agy-oauth-hint">Signs in through aistudio.google.com in your browser and connects to alkalimakersuite-pa.clients6.google.com using your Google session cookies, or paste an AI Studio API key below.</div>
          <div class="agy-oauth-input-row">
            <input type="text" class="csg-settings-input" placeholder="Label" style="width:100px;flex:0 0 100px;" data-oauth-key-label="aistudio" />
            <input type="password" class="csg-settings-input" placeholder="AIza... or session token" style="flex:1;" data-oauth-key-value="aistudio" />
            <button type="button" class="agy-btn-secondary" data-oauth-key-save="aistudio">Add</button>
          </div>
          <button type="button" class="agy-btn-secondary" style="width:100%;font-size:var(--text-sm,12px);" data-oauth-sub-cancel="1">Cancel</button>
        </div>`;
    } else if (activePanel === "geminiweb") {
      subPanelHtml = `
        <div class="agy-oauth-subpanel" data-oauth-panel="geminiweb">
          <button type="button" class="agy-btn-primary agy-geminiweb-login-btn" style="width:100%;font-size:var(--text-sm,12px);" data-oauth-browser-start="geminiweb" data-headless="1">Sign in with Gemini Web</button>
          <button type="button" class="agy-btn-secondary" style="width:100%;font-size:var(--text-sm,12px);" data-oauth-browser-start="geminiweb" data-headless="0">Open Visible Browser Window</button>
          <button type="button" class="agy-btn-secondary" style="width:100%;font-size:var(--text-sm,12px);" data-oauth-import="geminiweb">Import from Browser Session</button>
          <div class="agy-oauth-hint">Runs a persistent headless browser session for gemini.google.com by default. Click Open Visible Browser Window to sign in with Google interactively.</div>
          <button type="button" class="agy-btn-secondary" style="width:100%;font-size:var(--text-sm,12px);" data-oauth-sub-cancel="1">Cancel</button>
        </div>`;
    } else if (activePanel === "chatgpt") {
      subPanelHtml = `
        <div class="agy-oauth-subpanel" data-oauth-panel="chatgpt">
          <button type="button" class="agy-btn-primary agy-geminiweb-login-btn" style="width:100%;font-size:var(--text-sm,12px);" data-oauth-browser-start="chatgpt" data-headless="1">Sign in with ChatGPT Web</button>
          <button type="button" class="agy-btn-secondary" style="width:100%;font-size:var(--text-sm,12px);" data-oauth-browser-start="chatgpt" data-headless="0">Open Visible Browser Window</button>
          <button type="button" class="agy-btn-secondary" style="width:100%;font-size:var(--text-sm,12px);" data-oauth-import="chatgpt">Import from Browser Session</button>
          <div class="agy-oauth-hint">Runs a persistent headless browser session for chatgpt.com by default. Click Open Visible Browser Window to sign in interactively.</div>
          <details style="font-size:var(--text-sm,12px);">
            <summary style="cursor:pointer;">Fallback: Sync from Chat-on-Steroids or paste session</summary>
            <button type="button" class="agy-btn-secondary" style="width:100%;margin-top:6px;font-size:var(--text-sm,12px);" data-oauth-import="chatgpt-cos">Sync from Chat-on-Steroids</button>
            <div class="agy-oauth-input-row" style="margin-top:6px;">
              <input type="text" class="csg-settings-input" placeholder="Label" style="width:90px;flex:0 0 90px;" data-oauth-key-label="chatgpt" />
              <input type="password" class="csg-settings-input" placeholder="Access token or cookie" style="flex:1;" data-oauth-key-value="chatgpt" />
              <button type="button" class="agy-btn-secondary" data-oauth-key-save="chatgpt">Add</button>
            </div>
          </details>
          <button type="button" class="agy-btn-secondary" style="width:100%;font-size:var(--text-sm,12px);" data-oauth-sub-cancel="1">Cancel</button>
        </div>`;
    } else if (activePanel === "opencode") {
      subPanelHtml = `
        <div class="agy-oauth-subpanel" data-oauth-panel="opencode">
          <button type="button" class="agy-btn-primary" style="width:100%;font-size:var(--text-sm,12px);" data-oauth-browser-start="opencode">Open OpenCode Sign-In</button>
          <button type="button" class="agy-btn-secondary" style="width:100%;font-size:var(--text-sm,12px);" data-oauth-import="opencode">Import OpenCode auth</button>
          <details style="font-size:var(--text-sm,12px);">
            <summary style="cursor:pointer;">Or add OpenCode API Key</summary>
            <div class="agy-oauth-input-row" style="margin-top:6px;">
              <input type="text" class="csg-settings-input" placeholder="Label" style="width:100px;flex:0 0 100px;" data-oauth-key-label="opencode" />
              <input type="password" class="csg-settings-input" placeholder="OpenCode API key" style="flex:1;" data-oauth-key-value="opencode" />
              <button type="button" class="agy-btn-secondary" data-oauth-key-save="opencode">Add</button>
            </div>
          </details>
          <button type="button" class="agy-btn-secondary" style="width:100%;font-size:var(--text-sm,12px);" data-oauth-sub-cancel="1">Cancel</button>
        </div>`;
    } else if (activePanel === "freebuff") {
      subPanelHtml = `
        <div class="agy-oauth-subpanel" data-oauth-panel="freebuff">
          <button type="button" class="agy-btn-secondary" style="width:100%;font-size:var(--text-sm,12px);" data-oauth-import="freebuff">Import ~/.config/manicode/credentials.json</button>
          <div class="agy-oauth-input-row">
            <input type="text" class="csg-settings-input" placeholder="Label" style="width:100px;flex:0 0 100px;" data-oauth-key-label="freebuff" />
            <input type="password" class="csg-settings-input" placeholder="Codebuff / Freebuff token" style="flex:1;" data-oauth-key-value="freebuff" />
            <button type="button" class="agy-btn-secondary" data-oauth-key-save="freebuff">Save</button>
          </div>
          <a href="https://codebuff.com/profile?tab=api-keys" target="_blank" rel="noopener noreferrer" style="font-size:var(--text-xs,11px);text-decoration:underline;color:var(--link,#6a9fcb);">Get a Freebuff / Codebuff token</a>
          <button type="button" class="agy-btn-secondary" style="width:100%;font-size:var(--text-sm,12px);" data-oauth-sub-cancel="1">Cancel</button>
        </div>`;
    } else if (activePanel === "minimax") {
      subPanelHtml = `
        <div class="agy-oauth-subpanel" data-oauth-panel="minimax">
          <div class="agy-oauth-input-row">
            <span style="font-size:var(--text-sm,12px);opacity:0.75;">MiniMax region:</span>
            <select data-oauth-mm-region="1" style="font-size:var(--text-sm,12px);padding:5px 8px;border-radius:8px;border:1px solid var(--agy-m3-border,rgba(128,128,140,0.28));background:var(--agy-m3-input-bg,#28292d);color:var(--agy-m3-text,inherit);">
              <option value="en"${mmRegion === "en" ? " selected" : ""}>Global</option>
              <option value="cn"${mmRegion === "cn" ? " selected" : ""}>China</option>
            </select>
            <button type="button" class="agy-btn-primary" style="margin-left:auto;font-size:var(--text-sm,12px);" data-oauth-device-start="minimax">Start OAuth</button>
          </div>
          <details open style="font-size:var(--text-sm,12px);">
            <summary style="cursor:pointer;">Or add MiniMax API Key</summary>
            <div class="agy-oauth-input-row" style="margin-top:6px;">
              <input type="text" class="csg-settings-input" placeholder="Label" style="width:100px;flex:0 0 100px;" data-oauth-key-label="minimax" />
              <input type="password" class="csg-settings-input" placeholder="MiniMax API key" style="flex:1;" data-oauth-key-value="minimax" />
              <button type="button" class="agy-btn-secondary" data-oauth-key-save="minimax">Add</button>
            </div>
          </details>
          <button type="button" class="agy-btn-secondary" style="width:100%;font-size:var(--text-sm,12px);" data-oauth-sub-cancel="1">Cancel</button>
        </div>`;
    } else if (activePanel === "tokenmaxxing") {
      subPanelHtml = `
        <div class="agy-oauth-subpanel" data-oauth-panel="tokenmaxxing">
          <button type="button" class="agy-btn-primary" style="width:100%;font-size:var(--text-sm,12px);" data-oauth-device-start="tokenmaxxing">Start Tokenmaxxing Sign-In</button>
          <details open style="font-size:var(--text-sm,12px);">
            <summary style="cursor:pointer;">Or add Tokenmaxxing API Key / Token</summary>
            <div class="agy-oauth-input-row" style="margin-top:6px;">
              <input type="text" class="csg-settings-input" placeholder="Label" style="width:100px;flex:0 0 100px;" data-oauth-key-label="tokenmaxxing" />
              <input type="password" class="csg-settings-input" placeholder="Tokenmaxxing API key or token" style="flex:1;" data-oauth-key-value="tokenmaxxing" />
              <button type="button" class="agy-btn-secondary" data-oauth-key-save="tokenmaxxing">Add</button>
            </div>
          </details>
          <button type="button" class="agy-btn-secondary" style="width:100%;font-size:var(--text-sm,12px);" data-oauth-sub-cancel="1">Cancel</button>
        </div>`;
    }

    const deviceBoxHtml = devFlow
      ? `
        <div class="agy-oauth-device-box" data-oauth-device-box="1">
          <div class="agy-oauth-device-top">
            ${devFlow.userCode ? `<code class="agy-oauth-device-code">${escHtml(devFlow.userCode)}</code>` : ""}
            ${devFlow.userCode ? `<button type="button" class="agy-btn-secondary" style="font-size:var(--text-xs,11px);" data-oauth-device-copy="1">Copy Code</button>` : ""}
            ${devFlow.verifyUrl ? `<a href="${escHtml(devFlow.verifyUrl)}" target="_blank" rel="noopener noreferrer" style="font-size:var(--text-sm,12px);text-decoration:underline;color:var(--link,#6a9fcb);">Open Sign-In Page</a>` : ""}
            <button type="button" class="agy-btn-secondary" style="font-size:var(--text-xs,11px);" data-oauth-device-cancel="1">Cancel</button>
          </div>
        </div>`
      : "";

    const addInlineHtml = state.accountsAddOpen
      ? `
        <div class="agy-add-acct-panel" role="dialog" aria-label="Add Account" data-acct-add-panel="1">
          <div class="agy-add-modal-top">
            <div>
              <div class="agy-card-title">Add Account</div>
              <div class="agy-card-sub">Sign in to Gemini, Claude, AI Studio, Gemini Web, ChatGPT Web, OpenCode, Freebuff, MiniMax, Tokenmaxxing, or Puter.</div>
            </div>
            <button type="button" class="agy-add-modal-close" aria-label="Close Add Account dialog" data-acct-add-cancel="1">
              <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 4l8 8M12 4l-8 8"/></svg>
            </button>
          </div>
          <div class="agy-oauth-btn-col">
            ${OAUTH_PROVIDERS.map(renderOAuthBtn).join("")}
          </div>
          ${subPanelHtml}
          ${deviceBoxHtml}
          ${statusText ? `<div class="agy-status-msg agy-add-acct-status" data-error="${statusErr ? "1" : "0"}">${escHtml(statusText)}</div>` : ""}
        </div>`
      : "";

    return `
      <div id="agy-settings-accounts-view">
        <div data-role="settings-fullscreen-breadcrumbs" style="display:none;">Settings / Accounts</div>
        <div class="csg-acct-header">
          <h2 id="csg-pane-title" data-role="settings-title-bar-text" class="m-0 text-xl text-foreground" style="font-size:20px;font-weight:450;line-height:28px;">Accounts</h2>
          <div class="csg-acct-header-actions">
            <button type="button" class="csg-acct-hdr-btn csg-acct-hdr-btn--secondary${state.accountsRefreshing ? " is-spinning" : ""}" data-acct-refresh="1" ${state.accountsRefreshing ? "disabled" : ""}>${ACCT_HDR_REFRESH_SVG}<span>Refresh</span></button>
            <button type="button" class="csg-acct-hdr-btn csg-acct-hdr-btn--primary" data-acct-add="1">Add Account</button>
          </div>
        </div>
        ${addInlineHtml}
        <div class="csg-acct-controls-bar">
          <div class="agy-autoswitch-copy">
            <div class="agy-autoswitch-title">Auto-switch</div>
            <div class="agy-autoswitch-sub">When an account hits a limit, requests move to the next account with quota.</div>
          </div>
          <div class="csg-acct-controls-toggles">
            <label class="agy-hide-pii-control">
              <span class="agy-provider-switch">
                <input type="checkbox" class="agy-provider-toggle" role="switch" ${hidePii ? "checked" : ""} aria-checked="${hidePii ? "true" : "false"}" aria-label="Hide PII in account list" data-acct-hide-pii="1" />
                <span class="agy-provider-switch-track"></span>
              </span>
              <span>Hide PII</span>
            </label>
            <label class="agy-autoswitch" title="On: fail over when an account hits a limit. Off: use only the selected account.">
              <span class="agy-autoswitch-label">Auto-switch</span>
              <span class="agy-provider-switch">
                <input type="checkbox" class="agy-provider-toggle agy-autoswitch-toggle" role="switch" ${autoSwitch ? "checked" : ""} aria-checked="${autoSwitch ? "true" : "false"}" aria-label="Auto-switch accounts" data-acct-autoswitch="1" />
                <span class="agy-provider-switch-track"></span>
              </span>
            </label>
          </div>
        </div>
        <div class="agy-m3-account-list agy-acct-list" data-role="settings-accounts-manager-slot">
          ${headerRowHtml}
          ${rowsHtml}
        </div>
      </div>
    `;
  }

  function renderMultiMonitorPane(pane) {
    const modes = [
      ["active_inactive", "Active / Inactive Split"],
      ["even", "Even Bridge (50/50)"],
      ["focus_dash", "Focus + Dashboard"],
    ];
    const modeBtns = modes.map(([val, lbl]) => `
      <button type="button" class="agy-bg-seg-btn${state.mmWorkflowMode === val ? " is-active" : ""}" data-mm-mode="${val}">${lbl}</button>`).join("");
    const monBtns = ["Monitor 1", "Monitor 2"].map((m) => `
      <button type="button" class="agy-bg-seg-btn${state.mmActiveMonitor === m ? " is-active" : ""}" data-mm-monitor="${m}">${m}</button>`).join("");
    const graceOpts = ["15s", "30s", "60s", "120s"].map((g) => `<option value="${g}" ${state.mmIdleGrace === g ? "selected" : ""}>${g}</option>`).join("");

    return `
      <div id="agy-settings-multimonitor-view">
        <div data-role="settings-fullscreen-breadcrumbs" style="display:none;">Settings / ${escHtml(pane.title)}</div>
        <h2 id="csg-pane-title" data-role="settings-title-bar-text" class="m-0 text-xl text-foreground" style="font-size:20px;font-weight:450;line-height:28px;margin:0 0 4px 0;">${escHtml(pane.title)}</h2>
        <div id="csg-pane-subtitle" style="font-size:14px;line-height:20px;color:var(--muted-foreground);margin-bottom:24px;">${escHtml(pane.subtitle)}</div>

        <div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border" style="margin-bottom:20px;">
          <div class="csg-settings-row">
            <div>
              <div class="text-sm font-medium text-foreground">Enable Multi-Monitor Bridge</div>
              <div class="text-xs text-muted-foreground">Coordinate primary and secondary windows across displays.</div>
            </div>
            <button type="button" role="switch" aria-checked="${Boolean(state.mmEnabled)}" class="csg-switch" data-switch="mmEnabled" data-event-id="${SETTINGS_EVENT_IDS.MM_TOGGLE}">
              <span class="csg-switch-thumb"></span>
            </button>
          </div>
          <div class="csg-settings-row">
            <div>
              <div class="text-sm font-medium text-foreground">Window Actions</div>
              <div class="text-xs text-muted-foreground">Swap display assignments or re-snap windows to monitor bounds.</div>
            </div>
            <div style="display:flex;align-items:center;gap:6px;">
              <button type="button" class="csg-select-pill" data-mm-action="swap">Swap Monitors</button>
              <button type="button" class="csg-select-pill" data-mm-action="resnap">Re-snap Windows</button>
            </div>
          </div>
          <div class="csg-settings-row" style="flex-wrap:wrap;gap:8px;">
            <div>
              <div class="text-sm font-medium text-foreground">Workflow Mode</div>
              <div class="text-xs text-muted-foreground">Choose how conversations are distributed across displays.</div>
            </div>
            <div class="agy-bg-seg" style="flex-wrap:wrap;">${modeBtns}</div>
          </div>
          <div class="csg-settings-row">
            <div>
              <div class="text-sm font-medium text-foreground">Active Monitor</div>
              <div class="text-xs text-muted-foreground">Select which monitor holds active conversations.</div>
            </div>
            <div class="agy-bg-seg">${monBtns}</div>
          </div>
          <div class="csg-settings-row">
            <div>
              <div class="text-sm font-medium text-foreground">Rearrange on chat</div>
              <div class="text-xs text-muted-foreground">Promote a conversation to the active monitor when sending a prompt.</div>
            </div>
            <button type="button" role="switch" aria-checked="${Boolean(state.mmRearrangeOnChat)}" class="csg-switch" data-switch="mmRearrangeOnChat" data-event-id="${SETTINGS_EVENT_IDS.MM_TOGGLE}">
              <span class="csg-switch-thumb"></span>
            </button>
          </div>
          <div class="csg-settings-row">
            <div>
              <div class="text-sm font-medium text-foreground">Auto-move to Inactive when idle</div>
              <div class="text-xs text-muted-foreground">Move finished conversations to the secondary display after the grace delay.</div>
            </div>
            <button type="button" role="switch" aria-checked="${Boolean(state.mmAutoMoveIdle)}" class="csg-switch" data-switch="mmAutoMoveIdle" data-event-id="${SETTINGS_EVENT_IDS.MM_TOGGLE}">
              <span class="csg-switch-thumb"></span>
            </button>
          </div>
          <div class="csg-settings-row">
            <div>
              <div class="text-sm font-medium text-foreground">Idle grace delay</div>
              <div class="text-xs text-muted-foreground">Wait time before moving an idle conversation.</div>
            </div>
            <span class="csg-select-wrap">
              <select class="csg-select-pill" data-select-key="mmIdleGrace" data-event-id="${SETTINGS_EVENT_IDS.MM_TOGGLE}">${graceOpts}</select>
              ${svgIcon("chevron_down", 12, "csg-select-chevron")}
            </span>
          </div>
        </div>
      </div>
    `;
  }

  function renderCosPane(pane) {
    const rootsHtml = state.cosRoots.map((r, i) => `
      <div class="csg-settings-row">
        <span class="text-xs text-foreground" style="font-family:'Google Sans Code',ui-monospace,monospace;">${escHtml(r)}</span>
        <button type="button" class="csg-shortcut-icon-btn" data-cos-remove-root="${i}" aria-label="Remove root" title="Remove root">${svgIcon("close", 13)}</button>
      </div>`).join("");
    const pluginsHtml = state.cosPlugins.map((p) => `
      <div class="csg-settings-row">
        <div class="text-sm font-medium text-foreground">${escHtml(p.label)}</div>
        <button type="button" role="switch" aria-checked="${Boolean(p.enabled)}" class="csg-switch" data-cos-plugin-toggle="${escHtml(p.id)}">
          <span class="csg-switch-thumb"></span>
        </button>
      </div>`).join("");

    return `
      <div id="agy-settings-cos-view">
        <div data-role="settings-fullscreen-breadcrumbs" style="display:none;">Settings / ${escHtml(pane.title)}</div>
        <h2 id="csg-pane-title" data-role="settings-title-bar-text" class="m-0 text-xl text-foreground" style="font-size:20px;font-weight:450;line-height:28px;margin:0 0 4px 0;">${escHtml(pane.title)}</h2>
        <div id="csg-pane-subtitle" style="font-size:14px;line-height:20px;color:var(--muted-foreground);margin-bottom:24px;">Bridge endpoint: /_agy/cos/*</div>

        <div style="display:flex;flex-direction:column;gap:20px;">
          <div>
            <h3 style="font-size:14px;font-weight:450;margin:0 0 8px 0;">Status</h3>
            <div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">
              <div class="csg-settings-row">
                <div style="display:flex;align-items:center;gap:8px;">
                  <span class="text-sm font-medium text-foreground">COS Daemon</span>
                  <span class="csg-settings-status-pill" data-status="${state.cosRunning ? "connected" : "not_configured"}">${state.cosRunning ? `Running (port ${state.cosPort})` : "Stopped"}</span>
                </div>
                <div style="display:flex;align-items:center;gap:6px;">
                  <button type="button" class="csg-select-pill" data-cos-action="toggle">${state.cosRunning ? "Stop" : "Start"}</button>
                  <button type="button" class="csg-select-pill" data-cos-action="restart">Restart</button>
                </div>
              </div>
            </div>
          </div>

          <div>
            <h3 style="font-size:14px;font-weight:450;margin:0 0 8px 0;">Roots</h3>
            <div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">
              ${rootsHtml || '<div class="csg-settings-row"><span class="text-xs text-muted-foreground">No workspace roots configured.</span></div>'}
              <div class="csg-settings-row" style="gap:8px;">
                <input type="text" class="csg-settings-input" placeholder="/path/to/workspace" value="${escHtml(state.cosNewRoot)}" data-cos-root-input="1" />
                <button type="button" class="csg-select-pill" data-cos-add-root="1">Add Root</button>
              </div>
            </div>
          </div>

          <div>
            <h3 style="font-size:14px;font-weight:450;margin:0 0 8px 0;">Capabilities</h3>
            <div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">
              ${[
                ["cosCapFs", "Filesystem Access", "Allow COS bridge to read and write within allowed roots."],
                ["cosCapTerminal", "Terminal Execution", "Allow COS bridge to spawn shell sessions."],
                ["cosCapBrowser", "Browser Control", "Allow COS bridge to automate browser tabs."],
                ["cosCapClipboard", "Clipboard Sync", "Allow COS bridge to read and write system clipboard."],
              ].map(([k, lbl, desc]) => `
                <div class="csg-settings-row">
                  <div>
                    <div class="text-sm font-medium text-foreground">${lbl}</div>
                    <div class="text-xs text-muted-foreground">${desc}</div>
                  </div>
                  <button type="button" role="switch" aria-checked="${Boolean(state[k])}" class="csg-switch" data-switch="${k}" data-event-id="${SETTINGS_EVENT_IDS.COS_TOGGLE}">
                    <span class="csg-switch-thumb"></span>
                  </button>
                </div>`).join("")}
            </div>
          </div>

          <div>
            <h3 style="font-size:14px;font-weight:450;margin:0 0 8px 0;">Plugins</h3>
            <div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">
              ${pluginsHtml}
            </div>
          </div>

          <div>
            <h3 style="font-size:14px;font-weight:450;margin:0 0 8px 0;">UI Automation</h3>
            <div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">
              <div class="csg-settings-row">
                <div>
                  <div class="text-sm font-medium text-foreground">Enable UI Automation</div>
                  <div class="text-xs text-muted-foreground">Permit accessibility tree inspection and scripted clicks.</div>
                </div>
                <button type="button" role="switch" aria-checked="${Boolean(state.cosUiAuto)}" class="csg-switch" data-switch="cosUiAuto" data-event-id="${SETTINGS_EVENT_IDS.COS_TOGGLE}">
                  <span class="csg-switch-thumb"></span>
                </button>
              </div>
              <div class="csg-settings-row">
                <div>
                  <div class="text-sm font-medium text-foreground">Require confirmation before input</div>
                  <div class="text-xs text-muted-foreground">Prompt before sending synthetic keyboard or mouse events.</div>
                </div>
                <button type="button" role="switch" aria-checked="${Boolean(state.cosUiConfirm)}" class="csg-switch" data-switch="cosUiConfirm" data-event-id="${SETTINGS_EVENT_IDS.COS_TOGGLE}">
                  <span class="csg-switch-thumb"></span>
                </button>
              </div>
            </div>
          </div>

          <div>
            <h3 style="font-size:14px;font-weight:450;margin:0 0 8px 0;">Sessions &amp; Compaction</h3>
            <div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">
              <div class="csg-settings-row">
                <div>
                  <div class="text-sm font-medium text-foreground">Auto-compact threshold</div>
                  <div class="text-xs text-muted-foreground">Trigger session compaction when context reaches this level.</div>
                </div>
                <span class="csg-select-wrap">
                  <select class="csg-select-pill" data-select-key="cosCompactThreshold" data-event-id="${SETTINGS_EVENT_IDS.COS_TOGGLE}">
                    ${["60%", "70%", "80%", "90%"].map((v) => `<option value="${v}" ${state.cosCompactThreshold === v ? "selected" : ""}>${v}</option>`).join("")}
                  </select>
                  ${svgIcon("chevron_down", 12, "csg-select-chevron")}
                </span>
              </div>
              <div class="csg-settings-row">
                <div>
                  <div class="text-sm font-medium text-foreground">Max idle sessions</div>
                  <div class="text-xs text-muted-foreground">Maximum number of warm background sessions to keep in memory.</div>
                </div>
                <span class="csg-select-wrap">
                  <select class="csg-select-pill" data-select-key="cosMaxIdleSessions" data-event-id="${SETTINGS_EVENT_IDS.COS_TOGGLE}">
                    ${["3", "5", "10", "20"].map((v) => `<option value="${v}" ${state.cosMaxIdleSessions === v ? "selected" : ""}>${v}</option>`).join("")}
                  </select>
                  ${svgIcon("chevron_down", 12, "csg-select-chevron")}
                </span>
              </div>
            </div>
          </div>

          <div>
            <h3 style="font-size:14px;font-weight:450;margin:0 0 8px 0;">Tunnel &amp; MCP</h3>
            <div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">
              <div class="csg-settings-row">
                <div>
                  <div class="text-sm font-medium text-foreground">UDP / WebTransport primary link</div>
                  <div class="text-xs text-muted-foreground">Prefer CSG1 datagrams for low-latency COS handoffs.</div>
                </div>
                <button type="button" role="switch" aria-checked="${Boolean(state.udpTransportPrimary)}" class="csg-switch" data-switch="udpTransportPrimary" data-event-id="${SETTINGS_EVENT_IDS.SYNC_UDP_PRIMARY}">
                  <span class="csg-switch-thumb"></span>
                </button>
              </div>
              <div class="csg-settings-row">
                <div>
                  <div class="text-sm font-medium text-foreground">Expose COS MCP Bridge</div>
                  <div class="text-xs text-muted-foreground">Allow local and remote agents to connect via MCP.</div>
                </div>
                <button type="button" role="switch" aria-checked="${Boolean(state.cosMcpEnabled)}" class="csg-switch" data-switch="cosMcpEnabled" data-event-id="${SETTINGS_EVENT_IDS.COS_TOGGLE}">
                  <span class="csg-switch-thumb"></span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderPermissionsSubview() {
    if (state.permSubview === "tools") {
      const rows = state.toolPermissions.map((tp) => `
        <div class="csg-settings-row">
          <div>
            <div class="text-sm font-medium text-foreground">${escHtml(tp.label)}</div>
            <div class="text-xs text-muted-foreground">${escHtml(tp.description)}</div>
          </div>
          <span class="csg-select-wrap">
            <select class="csg-select-pill" data-perm-tool-mode="${escHtml(tp.id)}">
              ${["Allow", "Ask", "Deny"].map((m) => `<option value="${m}" ${tp.mode === m ? "selected" : ""}>${m}</option>`).join("")}
            </select>
            ${svgIcon("chevron_down", 12, "csg-select-chevron")}
          </span>
        </div>`).join("");
      return `
        <button type="button" class="csg-subview-back" data-perm-back="1">${svgIcon("arrow_left", 14)} Back to Permissions</button>
        <h2 id="csg-pane-title" class="m-0 text-xl text-foreground" style="font-size:20px;font-weight:450;line-height:28px;margin:0 0 4px 0;">Tool Permissions</h2>
        <div id="csg-pane-subtitle" style="font-size:14px;line-height:20px;color:var(--muted-foreground);margin-bottom:20px;">Configure approval policies for file, terminal, web, and MCP tools.</div>
        <div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">${rows}</div>
      `;
    }
    if (state.permSubview === "outside_sandbox") {
      const cmds = Array.isArray(state.outsideSandboxCommands) ? state.outsideSandboxCommands : [];
      const cmdsHtml = cmds.map((c) => `
        <div class="csg-settings-row">
          <div style="display:flex;align-items:center;gap:8px;min-width:0;flex:1;">
            <span class="csg-settings-status-pill" data-status="connected">Allow</span>
            <span class="text-xs text-foreground truncate" style="font-family:'Google Sans Code',ui-monospace,monospace;">${escHtml(c.command)}</span>
          </div>
          <button type="button" class="csg-shortcut-icon-btn" data-outside-cmd-del="${escHtml(c.id)}" aria-label="Delete command" title="Delete command">${svgIcon("close", 13)}</button>
        </div>`).join("");
      return `
        <button type="button" class="csg-subview-back" data-perm-back="1">${svgIcon("arrow_left", 14)} Back to Permissions</button>
        <h2 id="csg-pane-title" class="m-0 text-xl text-foreground" style="font-size:20px;font-weight:450;line-height:28px;margin:0 0 4px 0;">Commands Outside Sandbox</h2>
        <div id="csg-pane-subtitle" style="font-size:14px;line-height:20px;color:var(--muted-foreground);margin-bottom:20px;">Configure allowed commands that can execute outside the local sandbox.</div>
        <div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">
          ${cmdsHtml || '<div class="csg-settings-row"><span class="text-xs text-muted-foreground">No commands configured outside the sandbox.</span></div>'}
          <div class="csg-settings-row" style="gap:8px;">
            <input type="text" class="csg-settings-input" placeholder="git status" value="${escHtml(state.newOutsideSandboxCmd || "")}" data-outside-cmd-input="1" />
            <button type="button" class="csg-select-pill" data-outside-cmd-add="1">Add Command</button>
          </div>
        </div>
      `;
    }
    if (state.permSubview === "browser_rules") {
      return renderBrowserSubview("permissions");
    }
    const rulesHtml = state.networkRules.map((r) => `
      <div class="csg-settings-row">
        <div style="display:flex;align-items:center;gap:8px;min-width:0;flex:1;">
          <span class="csg-settings-status-pill" data-status="${r.action === "Allow" ? "connected" : "not_configured"}">${escHtml(r.action)}</span>
          <span class="text-xs text-foreground truncate" style="font-family:'Google Sans Code',ui-monospace,monospace;">${escHtml(r.pattern)}</span>
        </div>
        <button type="button" class="csg-shortcut-icon-btn" data-net-rule-del="${escHtml(r.id)}" aria-label="Delete rule" title="Delete rule">${svgIcon("close", 13)}</button>
      </div>`).join("");
    return `
      <button type="button" class="csg-subview-back" data-perm-back="1">${svgIcon("arrow_left", 14)} Back to Permissions</button>
      <h2 id="csg-pane-title" class="m-0 text-xl text-foreground" style="font-size:20px;font-weight:450;line-height:28px;margin:0 0 4px 0;">Network Access Rules</h2>
      <div id="csg-pane-subtitle" style="font-size:14px;line-height:20px;color:var(--muted-foreground);margin-bottom:20px;">Configure allowed and denied URL patterns for reading network resources.</div>
      <div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">
        ${rulesHtml || '<div class="csg-settings-row"><span class="text-xs text-muted-foreground">No network access rules configured.</span></div>'}
        <div class="csg-settings-row" style="gap:8px;">
          <input type="text" class="csg-settings-input" placeholder="https://example.com/*" value="${escHtml(state.newNetworkPattern)}" data-net-rule-input="1" />
          <span class="csg-select-wrap">
            <select class="csg-select-pill" data-net-rule-action="1">
              <option value="Allow" ${state.newNetworkAction === "Allow" ? "selected" : ""}>Allow</option>
              <option value="Deny" ${state.newNetworkAction === "Deny" ? "selected" : ""}>Deny</option>
            </select>
            ${svgIcon("chevron_down", 12, "csg-select-chevron")}
          </span>
          <button type="button" class="csg-select-pill" data-net-rule-add="1">Add Rule</button>
        </div>
      </div>
    `;
  }

  function renderBrowserSubview(returnTo = "browser") {
    const backIsPerm = returnTo === "permissions";
    const backAttr = backIsPerm ? 'data-perm-back="1"' : 'data-browser-back="1"';
    const backLabel = backIsPerm ? "Back to Permissions" : "Back to Browser";
    const rulesHtml = state.browserRules.map((r) => `
      <div class="csg-settings-row">
        <div style="display:flex;align-items:center;gap:8px;min-width:0;flex:1;">
          <span class="csg-settings-status-pill" data-status="${r.action === "Allow" ? "connected" : "not_configured"}">${escHtml(r.action)}</span>
          <span class="text-xs text-foreground truncate" style="font-family:'Google Sans Code',ui-monospace,monospace;">${escHtml(r.pattern)}</span>
        </div>
        <button type="button" class="csg-shortcut-icon-btn" data-browser-rule-del="${escHtml(r.id)}" aria-label="Delete rule" title="Delete rule">${svgIcon("close", 13)}</button>
      </div>`).join("");
    return `
      <button type="button" class="csg-subview-back" ${backAttr}>${svgIcon("arrow_left", 14)} ${backLabel}</button>
      <h2 id="csg-pane-title" class="m-0 text-xl text-foreground" style="font-size:20px;font-weight:450;line-height:28px;margin:0 0 4px 0;">Browser Actuation Rules</h2>
      <div id="csg-pane-subtitle" style="font-size:14px;line-height:20px;color:var(--muted-foreground);margin-bottom:20px;">Configure allowed and denied URLs for the browser subagent (/browser).</div>
      <div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">
        ${rulesHtml || '<div class="csg-settings-row"><span class="text-xs text-muted-foreground">No browser actuation rules configured.</span></div>'}
        <div class="csg-settings-row" style="gap:8px;">
          <input type="text" class="csg-settings-input" placeholder="https://example.com/*" value="${escHtml(state.newBrowserPattern)}" data-browser-rule-input="1" />
          <span class="csg-select-wrap">
            <select class="csg-select-pill" data-browser-rule-action="1">
              <option value="Allow" ${state.newBrowserAction === "Allow" ? "selected" : ""}>Allow</option>
              <option value="Deny" ${state.newBrowserAction === "Deny" ? "selected" : ""}>Deny</option>
            </select>
            ${svgIcon("chevron_down", 12, "csg-select-chevron")}
          </span>
          <button type="button" class="csg-select-pill" data-browser-rule-add="1">Add Rule</button>
        </div>
      </div>
    `;
  }

  function collectSearchResults(rawQuery) {
    const q = String(rawQuery || "").trim().toLowerCase();
    if (!q) return [];
    const out = [];
    const seen = new Set();
    const sectionLabels = new Map(SETTINGS_SECTIONS.map((s) => [s.id, s.label]));
    const pushItem = (paneSlug, paneLabel, label, breadcrumb) => {
      const key = `${paneSlug}::${label}`;
      if (seen.has(key)) return;
      seen.add(key);
      out.push({ paneSlug, paneLabel, label, breadcrumb: breadcrumb || `${paneLabel} > ${label}` });
    };
    for (const p of SETTINGS_PANES) {
      const secLabel = sectionLabels.get(p.section) || p.label;
      if (p.label.toLowerCase().includes(q) || p.title.toLowerCase().includes(q) || (p.subtitle || "").toLowerCase().includes(q)) {
        pushItem(p.slug, p.label, p.title, `${secLabel} > ${p.title}`);
      }
      for (const g of p.groups || []) {
        const grpTitle = g.title || p.label;
        for (const c of g.controls || []) {
          if ((c.label || "").toLowerCase().includes(q) || (c.description || "").toLowerCase().includes(q)) {
            pushItem(p.slug, p.label, c.label, `${p.label} > ${grpTitle}`);
          }
        }
      }
    }
    const extraEntries = [
      ["appearance", "Appearance", "Sidebar & Tab Bar"],
      ["appearance", "Appearance", "Profile Identity"],
      ["appearance", "Appearance", "Theme / Holiday Snow / Christmas Hat"],
      ["appearance", "Appearance", "Theme Presets & Colors"],
      ["appearance", "Appearance", "Background Shaders & Wallpapers"],
      ["browser", "Browser", "Browser Subagent / Actuation Rules"],
      ["firejail", "Firejail", "Sandboxes / Proxychains / Network Isolation / Seccomp"],
      ["sync", "Sync", "Sync Chain / Keychain / Remote SSH / Pull Accounts from Server / SSH Host / Recovery Phrase / 25 Words / QR Code / Devices / Leave Sync Chain / Hide Account PII"],
      ["voice", "Voice", "Nemotron Voice / Wake Phrase / hey agent / green apple / Sensitivity / ASR Engine / Mic Gain / TTS Voice"],
      ["models", "Models", "Persona Base Models"],
      ["models", "Models", "OpenCode Free Models"],
      ["models", "Models", "Freebuff Models"],
      ["models", "Models", "ChatGPT Models"],
      ["models", "Models", "System Prompts"],
      ["account", "Account", "Sign Out / Plan / Email"],
      ["feedback", "Give Feedback", "Bug Report / Feature Request"],
      ["accounts", "Accounts", "Accounts / Quota Rotation / Auto-switch / Hide PII"],
      ["multimonitor", "Multi-Monitor", "Multi-Monitor Bridge / Swap Monitors / Re-snap"],
      ["cos", "COS", "COS Status / Roots / Capabilities / Plugins / Tunnel & MCP"],
    ];
    for (const [slug, plbl, lbl] of extraEntries) {
      if (lbl.toLowerCase().includes(q)) pushItem(slug, plbl, lbl, `${plbl} > ${lbl}`);
    }
    for (const m of SETTINGS_MOD_DEFINITIONS) {
      if (m.title.toLowerCase().includes(q) || m.description.toLowerCase().includes(q)) {
        pushItem("mods", "Mods", m.title, `Mods > ${m.title}`);
      }
    }
    return out.slice(0, 24);
  }

  function destroyFirejailPanel() {
    firejailMountSeq += 1;
    if (firejailPanelHandle && typeof firejailPanelHandle.destroy === "function") {
      try { firejailPanelHandle.destroy(); } catch {}
    }
    firejailPanelHandle = null;
  }

  function destroyVoicePanel() {
    voiceMountSeq += 1;
    if (voicePanelHandle && typeof voicePanelHandle.destroy === "function") {
      try { voicePanelHandle.destroy(); } catch {}
    }
    voicePanelHandle = null;
  }

  function persistSyncSettings() {
    const categories = {
      accounts: Boolean(state.syncCatAccounts),
      conversations: Boolean(state.syncCatConversations),
      settings: Boolean(state.syncCatSettings),
      firejail: Boolean(state.syncCatFirejail),
      plugins: Boolean(state.syncCatPlugins),
    };
    const payload = {
      mode: state.accountsMode === "local" ? "local" : "server",
      chainActive: Boolean(state.syncChainActive),
      serverUrl: String(state.syncServerUrl || ""),
      lastSynced: String(state.syncLastSynced || "Never"),
      syncEverything: Boolean(state.syncEverything),
      categories,
      hideAccountPii: Boolean(state.accountsHidePii),
      devices: Array.isArray(state.syncedDevices) ? state.syncedDevices : [],
      recoveryWords: Array.isArray(state.syncRecoveryWords) && state.syncRecoveryWords.length === 25 ? state.syncRecoveryWords : [],
    };
    if (!opts.disablePersist) {
      saveSyncSettingsToStorage(payload);
      savePersistedSettings(state);
    }
    return payload;
  }

  function getSyncApiBase() {
    let queryApi = "";
    try {
      if (typeof window !== "undefined" && window.location && window.location.search) {
        const q = String(new URLSearchParams(window.location.search).get("api") || "").trim();
        if (q && /^https?:\/\//i.test(q)) queryApi = q;
      }
    } catch {}
    const raw =
      queryApi ||
      (opts && typeof opts.apiBase === "string" && opts.apiBase.trim()) ||
      (typeof window !== "undefined" && typeof window.__CSG_API_BASE__ === "string" && window.__CSG_API_BASE__.trim()) ||
      (typeof window !== "undefined" && window.__APP_CONFIG__ && typeof window.__APP_CONFIG__.apiBase === "string" && window.__APP_CONFIG__.apiBase.trim()) ||
      "";
    return raw ? raw.replace(/\/+$/, "") : "";
  }

  async function postSyncSettingsToDaemon(payload) {
    if (typeof fetch !== "function" || opts.disableFetch) return false;
    try {
      const apiBase = getSyncApiBase();
      const resp = await fetch(`${apiBase}/api/sync/settings`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      return Boolean(resp && resp.ok);
    } catch {
      return false;
    }
  }

  function ensureSyncWordsSync(forceNew = false) {
    if (!forceNew && Array.isArray(state.syncRecoveryWords) && state.syncRecoveryWords.length === 25) {
      if (!state.syncQrSvg) {
        state.syncQrSvg = buildInlineSyncQrSvg(state.syncRecoveryWords);
      }
      return state.syncRecoveryWords;
    }
    state.syncRecoveryWords = generateFallbackSyncWords();
    state.syncQrSvg = buildInlineSyncQrSvg(state.syncRecoveryWords);
    persistSyncSettings();
    return state.syncRecoveryWords;
  }

  async function mintSyncWordsFromDaemon(forceNew = false, allowLocalFallback = true) {
    if (!forceNew && Array.isArray(state.syncRecoveryWords) && state.syncRecoveryWords.length === 25) {
      if (!state.syncQrSvg) state.syncQrSvg = buildInlineSyncQrSvg(state.syncRecoveryWords);
      return false;
    }
    if (typeof fetch === "function" && !opts.disableFetch) {
      try {
        const apiBase = getSyncApiBase();
        let resp = await fetch(`${apiBase}/v1/trust/qr-code`, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ttl_sec: 1800 }),
        });
        if (!resp.ok && (resp.status === 404 || resp.status === 405 || resp.status === 502 || resp.status === 503)) {
          resp = await fetch(`${apiBase}/api/sync/qr-code`, {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ttl_sec: 1800 }),
          });
        }
        if (resp && resp.ok) {
          const data = await resp.json().catch(() => ({}));
          if (Array.isArray(data.words) && data.words.length === 25) {
            state.syncRecoveryWords = data.words.map((w) => String(w || "").trim().toLowerCase());
            if (typeof data.svg === "string" && data.svg.includes("<svg")) {
              state.syncQrSvg = data.svg;
            } else {
              state.syncQrSvg = buildInlineSyncQrSvg(state.syncRecoveryWords);
            }
            state.syncChainActive = true;
            state.syncStatus = "Sync Chain Active";
            persistSyncSettings();
            return true;
          }
        }
      } catch {}
    }
    if (allowLocalFallback) {
      ensureSyncWordsSync(true);
    }
    return false;
  }

  function renderVoicePane(pane) {
    const controlsHtml = (pane.groups && pane.groups[0] && Array.isArray(pane.groups[0].controls))
      ? pane.groups[0].controls.map(renderControl).join("")
      : "";
    return `
      <div data-role="settings-fullscreen-breadcrumbs" style="display:none;">Settings / ${escHtml(pane.title)}</div>
      <h2 id="csg-pane-title" data-role="settings-title-bar-text" class="m-0 text-xl text-foreground" style="font-size:20px;font-weight:450;line-height:28px;letter-spacing:-0.3px;margin:0 0 4px 0;">
        ${escHtml(pane.title)}
      </h2>
      <div id="csg-pane-subtitle" style="font-size:14px;line-height:20px;color:var(--muted-foreground);margin-bottom:24px;">${escHtml(pane.subtitle)}</div>
      <div style="margin-bottom:20px;">
        <h3 style="display:inline-block;font-size:14px;font-weight:450;line-height:20px;margin:0 0 8px 0;">Voice mode</h3>
        <div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">
          ${controlsHtml}
        </div>
      </div>
      <div id="csg-settings-voice-mount" data-role="settings-voice-mount"></div>
      <div aria-live="polite" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0);">${escHtml(pane.title)} settings loaded</div>
    `;
  }

  function mountVoicePane() {
    const mountEl = rootEl.querySelector("#csg-settings-voice-mount");
    if (!mountEl) {
      destroyVoicePanel();
      return;
    }
    destroyVoicePanel();
    const seq = voiceMountSeq;
    const renderFallback = () => {
      if (seq !== voiceMountSeq || !mountEl.isConnected) return;
      mountEl.innerHTML = `
        <div style="margin-bottom:20px;">
          <h3 style="display:inline-block;font-size:14px;font-weight:450;line-height:20px;margin:0 0 8px 0;">Nemotron Voice Agent</h3>
          <div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">
            <div class="csg-settings-row">
              <div class="min-w-0 flex-1">
                <div class="text-sm font-medium text-foreground">Voice agent module unavailable</div>
                <div class="text-xs text-muted-foreground">Start or install the Nemotron voice module (/ui/voice/nemotron_voice_agent.js) to configure the "hey agent" wake phrase, "green apple" end code word, sensitivity, ASR engine, mic gain, and TTS voice.</div>
              </div>
              <span class="csg-settings-status-pill">Offline</span>
            </div>
          </div>
        </div>
      `;
    };
    const tryMount = (mod) => {
      if (seq !== voiceMountSeq || !state.open || state.activeTab !== "voice") return false;
      if (!mountEl.isConnected) return false;
      const voiceApi =
        (typeof window !== "undefined" && window.CSGNemotronVoice) ||
        (mod && mod.CSGNemotronVoice) ||
        (mod && mod.default) ||
        mod ||
        null;
      if (voiceApi && typeof voiceApi.renderSettingsPanel === "function") {
        mountEl.dataset.csgVoiceMounted = "1";
        voicePanelHandle = voiceApi.renderSettingsPanel(mountEl, {
          embeddedInSettings: true,
          apiBase: "",
        }) || null;
        return true;
      }
      return false;
    };
    if (tryMount(null)) return;
    mountEl.innerHTML = `<div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden"><div class="csg-settings-row"><span class="text-sm text-muted-foreground">Loading Nemotron Voice settings...</span></div></div>`;
    import("/ui/voice/nemotron_voice_agent.js")
      .then((mod) => {
        if (!tryMount(mod)) renderFallback();
      })
      .catch(() => {
        renderFallback();
      });
  }

  function getSelectedSyncTarget() {
    const targets = Array.isArray(state.syncRemoteTargets) ? state.syncRemoteTargets : [];
    if (state.syncSelectedTargetId === "__custom__" || state.syncCustomSshOpen) {
      const h = String(state.accountsSshHost || "").trim();
      return {
        id: "__custom__",
        kind: "custom",
        host: h,
        user: String(state.accountsSshUser || "").trim(),
        port: String(state.accountsSshPort || "22").trim(),
        label: h ? `SSH: ${h}` : "Custom SSH Host",
        desc: "Custom SSH Host",
      };
    }
    const found = targets.find((t) => t && (t.id === state.syncSelectedTargetId || t.host === state.syncSelectedTargetId));
    return found || targets[0] || null;
  }

  function refreshSyncRemoteTargets(force = false) {
    if (!force && state.syncRemoteTargetsLoaded) return;
    state.syncRemoteTargetsLoaded = true;
    void discoverRemoteTargets({ disableFetch: Boolean(opts.disableFetch) })
      .then((targets) => {
        if (Array.isArray(targets) && targets.length > 0) {
          state.syncRemoteTargets = targets;
          if (!state.syncCustomSshOpen && !targets.some((t) => t.id === state.syncSelectedTargetId)) {
            state.syncSelectedTargetId = targets[0].id;
          }
          if (state.open && (state.activeTab === "sync" || state.activeTab === "sync_chain")) {
            render();
          }
        }
      })
      .catch(() => {});
  }

  function renderSyncPane(pane) {
    refreshSyncRemoteTargets(false);
    const isServer = state.accountsMode !== "local";
    const statusLabel = isServer
      ? (state.syncChainActive ? "Sync Chain Active" : "Server Sync")
      : "Local Only";
    const selectedTarget = getSelectedSyncTarget();
    const selectedTargetLabel = formatTargetLabel(selectedTarget);
    const remoteTargets = Array.isArray(state.syncRemoteTargets) ? state.syncRemoteTargets : [];
    const keychainAccounts = Array.isArray(state.syncKeychainAccounts) ? state.syncKeychainAccounts : [];
    const sshMenuItemsHtml = (remoteTargets.length > 0
      ? remoteTargets.map((t) => {
          const isSelected = !state.syncCustomSshOpen && selectedTarget && selectedTarget.id === t.id;
          return `
        <button type="button" role="menuitem" class="csg-ssh-picker-item${isSelected ? " is-active" : ""}" data-sync-ssh-select="${escHtml(t.id)}">
          <span class="csg-ssh-picker-item-icon">${targetIconHtml(t)}</span>
          <span class="csg-ssh-picker-item-body">
            <span class="csg-ssh-picker-item-label">${escHtml(formatTargetLabel(t))}</span>
            <span class="csg-ssh-picker-item-desc">${escHtml(t.desc || "SSH Host")}</span>
          </span>
          <span class="csg-ssh-picker-item-check">${isSelected ? SSH_PICKER_ICONS.check : ""}</span>
        </button>`;
        }).join("")
      : `<div class="csg-ssh-picker-empty text-xs text-muted-foreground" role="presentation" style="padding:8px 12px;">No SSH hosts configured</div>`) + `
      <div class="csg-ssh-picker-sep" role="separator"></div>
      <button type="button" role="menuitem" class="csg-ssh-picker-item${state.syncCustomSshOpen ? " is-active" : ""}" data-sync-ssh-select="__custom__">
        <span class="csg-ssh-picker-item-icon">${SSH_PICKER_ICONS.plus}</span>
        <span class="csg-ssh-picker-item-body">
          <span class="csg-ssh-picker-item-label">Custom SSH Host...</span>
          <span class="csg-ssh-picker-item-desc">Enter host, user, and port</span>
        </span>
        <span class="csg-ssh-picker-item-check">${state.syncCustomSshOpen ? SSH_PICKER_ICONS.check : ""}</span>
      </button>`;

    const keychainRowsHtml = keychainAccounts.length > 0
      ? keychainAccounts.map((a) => {
          const emailText = state.accountsHidePii ? "hidden@account" : (a.email || a.label || "Account");
          return `
            <div class="csg-settings-row csg-sync-keychain-acct-row" data-sync-keychain-acct="${escHtml(a.id || emailText)}">
              <div class="min-w-0 flex-1">
                <div class="text-sm font-medium text-foreground truncate">${escHtml(emailText)}</div>
                <div class="text-xs text-muted-foreground">${escHtml(a.provider || "antigravity")}${a.plan ? ` &middot; ${escHtml(a.plan)}` : ""} &middot; Source: ${escHtml(a.sourceHost || "local")}</div>
              </div>
              <span class="csg-sync-neutral-tag">${escHtml(a.sourceHost || "keychain")}</span>
            </div>`;
        }).join("")
      : "";
    const devices = Array.isArray(state.syncedDevices) && state.syncedDevices.length > 0
      ? state.syncedDevices
      : [detectThisDeviceEntry()];
    const words = Array.isArray(state.syncRecoveryWords) ? state.syncRecoveryWords : [];
    const deviceRowsHtml = devices.map((d) => {
      const isThis = Boolean(d.isThisDevice);
      const isMobileDev = /phone|mobile|android|ios|tablet|ipad/i.test(String(d.platform || "") + " " + String(d.name || ""));
      return `
        <div class="csg-settings-row" data-sync-device-row="${escHtml(d.id)}">
          <div class="csg-sync-device-meta">
            <span class="csg-sync-device-icon">${svgIcon(isMobileDev ? "smartphone" : "laptop", 16)}</span>
            <div class="min-w-0 flex-1">
              <div class="csg-sync-device-name-line">
                <span class="text-sm font-medium text-foreground">${escHtml(d.name || "Device")}</span>
                ${isThis ? '<span class="csg-sync-this-badge">This Device</span>' : ""}
              </div>
              <div class="text-xs text-muted-foreground">${escHtml(d.platform || "Desktop")} &middot; ${escHtml(d.lastSeen || "Recently active")}</div>
            </div>
          </div>
          ${!isThis ? `<button type="button" class="csg-select-pill csg-sync-btn-danger" data-sync-remove-device="${escHtml(d.id)}" aria-label="Remove ${escHtml(d.name || "device")}">Remove</button>` : `<span class="csg-sync-neutral-tag">${d.active !== false ? "Online" : "Idle"}</span>`}
        </div>
      `;
    }).join("");

    const phraseGridHtml = words.length === 25
      ? words.map((w, i) => `
          <button type="button" class="csg-sync-word-chip" data-sync-word-copy="${escHtml(w)}" title="Click to copy word ${i + 1}">
            <span class="csg-sync-word-idx">${i + 1}</span>
            <span class="csg-sync-word-text">${escHtml(w)}</span>
          </button>`).join("")
      : `<div class="text-xs text-muted-foreground">Recovery phrase has not been generated yet. Click Regenerate to create a 25-word phrase.</div>`;

    const qrSlotHtml = state.syncQrSvg
      ? state.syncQrSvg
      : `<div style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;padding:8px;color:#18181B;">
           ${svgIcon("key", 28)}
           <span style="font-size:11px;font-weight:500;line-height:14px;">Scannable QR ready in modal</span>
           <button type="button" class="csg-select-pill csg-sync-btn" style="background:#18181B;color:#FFFFFF;height:24px;font-size:11px;padding:0 10px;" data-sync-open-qr-modal="1">Open QR</button>
         </div>`;

    const categoryRowsHtml = SYNC_CATEGORIES_META.map((cat) => {
      const checked = Boolean(state[cat.stateKey]);
      return `
        <div class="csg-settings-row">
          <div class="min-w-0 flex-1">
            <div class="text-sm font-medium text-foreground">${escHtml(cat.label)}</div>
            <div class="text-xs text-muted-foreground">${escHtml(cat.description)}</div>
          </div>
          <button type="button" role="switch" aria-checked="${checked}" aria-label="${escHtml(cat.label)}"
            class="csg-switch" data-switch="${cat.stateKey}" data-sync-category="${cat.id}" data-event-id="${SETTINGS_EVENT_IDS.TAB_SYNC}">
            <span class="csg-switch-thumb"></span>
          </button>
        </div>
      `;
    }).join("");

    return `
      <div class="csg-sync-pane" data-role="settings-sync-pane">
        <div data-role="settings-fullscreen-breadcrumbs" style="display:none;">Settings / ${escHtml(pane.title)}</div>
        <div>
          <h2 id="csg-pane-title" data-role="settings-title-bar-text" class="m-0 text-xl text-foreground" style="font-size:20px;font-weight:450;line-height:28px;letter-spacing:-0.3px;margin:0 0 4px 0;">
            ${escHtml(pane.title)}
          </h2>
          <div id="csg-pane-subtitle" style="font-size:14px;line-height:20px;color:var(--muted-foreground);">${escHtml(pane.subtitle)}</div>
        </div>

        <div>
          <h3 class="csg-sync-section-title">
            <span>Sync Chain Status</span>
            <span class="csg-sync-neutral-tag" data-sync-status-badge="1">${escHtml(statusLabel)}</span>
          </h3>
          <div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">
            <div class="csg-settings-row">
              <div class="min-w-0 flex-1">
                <div class="text-sm font-medium text-foreground">Sync Mode</div>
                <div class="text-xs text-muted-foreground">Choose encrypted Server Sync across devices or run in Local Only mode.</div>
              </div>
              <div class="agy-bg-seg" role="group" aria-label="Sync Mode">
                <button type="button" class="agy-bg-seg-btn${isServer ? " is-active" : ""}" data-sync-mode="server" aria-pressed="${isServer}">Server Sync</button>
                <button type="button" class="agy-bg-seg-btn${!isServer ? " is-active" : ""}" data-sync-mode="local" aria-pressed="${!isServer}">Local Only</button>
              </div>
            </div>
            <div class="csg-settings-row">
              <div class="min-w-0 flex-1">
                <div class="text-sm font-medium text-foreground">Sync Server URL</div>
                <div class="text-xs text-muted-foreground">Endpoint used for zero-knowledge encrypted sync records.</div>
              </div>
              <input type="url" class="csg-settings-input" style="max-width:260px;" value="${escHtml(state.syncServerUrl)}" placeholder="https://sync.example.com" aria-label="Sync Server URL" data-sync-server-url="1" />
            </div>
            <div class="csg-settings-row">
              <div class="min-w-0 flex-1">
                <div class="text-sm font-medium text-foreground">Last Synced</div>
                <div class="text-xs text-muted-foreground">${escHtml(state.syncLastSynced || "Never")}${state.syncLastError ? ` &middot; ${escHtml(state.syncLastError)}` : ""}</div>
              </div>
              <button type="button" class="csg-select-pill csg-sync-btn-primary" data-sync-now="1" ${state.syncBusy ? "disabled" : ""}>${state.syncBusy ? "Syncing..." : "Sync Now"}</button>
            </div>
            ${state.syncFeedback ? `<div class="csg-settings-row"><div class="csg-sync-feedback${state.syncFeedbackKind === "error" ? " is-error" : state.syncFeedbackKind === "success" ? " is-success" : ""}">${escHtml(state.syncFeedback)}</div></div>` : ""}
          </div>
        </div>

        <div>
          <h3 class="csg-sync-section-title">
            <span>Remote SSH &amp; Server Keychain Pull</span>
            <span class="csg-sync-neutral-tag">${keychainAccounts.length} in keychain</span>
          </h3>
          <div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border divide-y divide-border" style="overflow:visible;position:relative;z-index:20;">
            <div class="csg-settings-row" style="gap:12px;flex-wrap:wrap;">
              <div class="min-w-0 flex-1">
                <div class="text-sm font-medium text-foreground">Pull Accounts from SSH Host or Daemon</div>
                <div class="text-xs text-muted-foreground">Pick a connected SSH host, daemon, or custom SSH server to import accounts directly into your local keychain.</div>
              </div>
              <div class="csg-sync-pull-controls">
                <div class="csg-ssh-picker-wrap" data-sync-ssh-picker="1">
                  <button type="button" class="csg-ssh-picker-btn agy-button agy-button-custom inline-flex items-center transition-colors select-none outline-none cursor-pointer justify-center bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary py-1 text-base rounded-full gap-1 pl-2 pr-1.5 max-w-[220px] w-fit min-w-0 font-normal"
                    data-sync-ssh-picker-trigger="1"
                    data-testid="sync-ssh-host-picker"
                    aria-haspopup="menu"
                    aria-expanded="${state.syncSshMenuOpen ? "true" : "false"}"
                    aria-label="Select SSH host: ${escHtml(selectedTargetLabel)}">
                    ${targetIconHtml(selectedTarget)}
                    <span class="truncate flex-1 min-w-0" data-sync-ssh-picker-label="1">${escHtml(selectedTargetLabel)}</span>
                    ${SSH_PICKER_ICONS.chevron}
                  </button>
                  ${state.syncSshMenuOpen ? `
                  <div class="csg-ssh-picker-menu agy-overlay" role="menu" data-sync-ssh-menu="1" data-testid="sync-ssh-host-menu">
                    ${sshMenuItemsHtml}
                  </div>` : ""}
                </div>
                <button type="button" class="csg-select-pill csg-sync-btn-primary" data-sync-pull-accounts="1" data-testid="sync-pull-accounts-btn" ${state.syncPullBusy ? "disabled" : ""}>
                  ${SSH_PICKER_ICONS.pull}
                  <span>${state.syncPullBusy ? "Pulling..." : "Pull Accounts from Server"}</span>
                </button>
              </div>
            </div>
            ${state.syncCustomSshOpen ? `
            <div class="csg-sync-inline-panel" data-sync-custom-ssh-panel="1">
              <div class="csg-sync-ssh-grid">
                <label class="csg-sync-ssh-field">
                  <span class="text-xs font-medium text-foreground">SSH Host</span>
                  <input type="text" class="csg-settings-input" value="${escHtml(state.accountsSshHost)}" placeholder="host.example.com or ssh-alias" data-sync-ssh-field="host" />
                </label>
                <label class="csg-sync-ssh-field">
                  <span class="text-xs font-medium text-foreground">SSH User (optional)</span>
                  <input type="text" class="csg-settings-input" value="${escHtml(state.accountsSshUser)}" placeholder="username" data-sync-ssh-field="user" />
                </label>
                <label class="csg-sync-ssh-field">
                  <span class="text-xs font-medium text-foreground">SSH Port</span>
                  <input type="text" class="csg-settings-input" value="${escHtml(state.accountsSshPort)}" placeholder="22" data-sync-ssh-field="port" />
                </label>
              </div>
            </div>` : ""}
            <div class="csg-settings-row">
              <div class="min-w-0 flex-1">
                <div class="text-xs text-muted-foreground">
                  Last pulled: ${escHtml(state.accountsLastSynced || "Never")}${state.syncPullFeedback ? ` &middot; <span class="csg-sync-feedback${state.syncPullFeedbackKind === "error" ? " is-error" : ""}">${escHtml(state.syncPullFeedback)}</span>` : ""}
                </div>
              </div>
              <button type="button" class="csg-select-pill csg-sync-btn" data-sync-toggle-custom-ssh="1">${state.syncCustomSshOpen ? "Hide SSH Options" : "SSH Options"}</button>
            </div>
            ${keychainRowsHtml}
          </div>
        </div>

        <div>
          <h3 class="csg-sync-section-title">
            <span>Devices on Sync Chain (${devices.length})</span>
          </h3>
          <div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">
            ${deviceRowsHtml}
            <div class="csg-settings-row">
              <div class="csg-sync-actions">
                <button type="button" class="csg-select-pill csg-sync-btn-primary" data-sync-add-device="1">Add New Device</button>
                <button type="button" class="csg-select-pill csg-sync-btn" data-sync-toggle-join="1" aria-expanded="${Boolean(state.syncJoinOpen)}">${state.syncJoinOpen ? "Hide Sync Code Input" : "Enter a Sync Code"}</button>
              </div>
            </div>
            ${state.syncJoinOpen ? `
            <div class="csg-sync-inline-panel" data-sync-join-panel="1">
              <div class="text-xs text-muted-foreground">Paste a 25-word recovery phrase or QR JSON payload from another device on your sync chain.</div>
              <textarea class="csg-settings-textarea" placeholder="word1 word2 ... word25" aria-label="25-word sync code" data-sync-join-input="1">${escHtml(state.syncJoinDraft)}</textarea>
              ${state.syncJoinError ? `<div class="csg-sync-feedback is-error">${escHtml(state.syncJoinError)}</div>` : ""}
              <div class="csg-sync-actions">
                <button type="button" class="csg-select-pill csg-sync-btn-primary" data-sync-join-submit="1" ${state.syncBusy ? "disabled" : ""}>Join</button>
                <button type="button" class="csg-select-pill csg-sync-btn" data-sync-toggle-join="1">Cancel</button>
              </div>
            </div>` : ""}
          </div>
        </div>

        <div>
          <h3 class="csg-sync-section-title">
            <span>Keychain &amp; Recovery Phrase</span>
            <span class="csg-sync-neutral-tag">${state.syncChainActive ? "Zero-Knowledge Encrypted" : "Local Key Only"}</span>
          </h3>
          <div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">
            <div class="csg-settings-row">
              <div class="min-w-0 flex-1">
                <div class="text-sm font-medium text-foreground">25-Word Recovery Phrase &amp; QR</div>
                <div class="text-xs text-muted-foreground">Treat this phrase like a password. It encrypts your keychain end-to-end before leaving this device.</div>
              </div>
              <button type="button" class="csg-select-pill csg-sync-btn" data-sync-toggle-code="1" aria-expanded="${Boolean(state.syncCodeVisible)}">${state.syncCodeVisible ? "Hide Sync Code" : "View Sync Code"}</button>
            </div>
            ${state.syncCodeVisible ? `
            <div class="csg-sync-inline-panel" data-sync-recovery-panel="1">
              <div class="csg-sync-recovery-layout">
                <div class="csg-sync-qr-box" id="csg-sync-inline-qr-slot" aria-label="Sync QR code slot">
                  ${qrSlotHtml}
                </div>
                <div class="csg-sync-words-grid" role="list" aria-label="25-word recovery phrase">
                  ${phraseGridHtml}
                </div>
              </div>
              <div class="csg-sync-actions">
                <button type="button" class="csg-select-pill csg-sync-btn-primary" data-sync-copy-phrase="1">Copy</button>
                <button type="button" class="csg-select-pill csg-sync-btn" data-sync-toggle-code="1">Hide</button>
                <button type="button" class="csg-select-pill csg-sync-btn" data-sync-regenerate-phrase="1">Regenerate</button>
                <button type="button" class="csg-select-pill csg-sync-btn" data-sync-open-qr-modal="1">Full QR View</button>
              </div>
            </div>` : ""}
            <div class="csg-settings-row">
              <div class="min-w-0 flex-1">
                <div class="text-sm font-medium text-foreground">Hide Account PII</div>
                <div class="text-xs text-muted-foreground">Mask email addresses and account identifiers across Sync and Account views.</div>
              </div>
              <button type="button" role="switch" aria-checked="${Boolean(state.accountsHidePii)}" aria-label="Hide Account PII"
                class="csg-switch" data-switch="accountsHidePii" data-event-id="${SETTINGS_EVENT_IDS.ACCOUNT_HIDE_PII}">
                <span class="csg-switch-thumb"></span>
              </button>
            </div>
          </div>
        </div>

        <div>
          <h3 class="csg-sync-section-title">
            <span>Sync Data Categories</span>
          </h3>
          <div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">
            <div class="csg-settings-row">
              <div class="min-w-0 flex-1">
                <div class="text-sm font-medium text-foreground">Sync Everything</div>
                <div class="text-xs text-muted-foreground">Enable all supported categories across your sync chain.</div>
              </div>
              <button type="button" role="switch" aria-checked="${Boolean(state.syncEverything)}" aria-label="Sync Everything"
                class="csg-switch" data-switch="syncEverything" data-sync-master="1" data-event-id="${SETTINGS_EVENT_IDS.TAB_SYNC}">
                <span class="csg-switch-thumb"></span>
              </button>
            </div>
            ${categoryRowsHtml}
          </div>
        </div>

        <div>
          <h3 class="csg-sync-section-title">
            <span>Leave Sync Chain</span>
          </h3>
          <div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">
            <div class="csg-settings-row">
              <div class="min-w-0 flex-1">
                <div class="text-sm font-medium text-foreground">Disconnect this device</div>
                <div class="text-xs text-muted-foreground">Switch back to Local Only mode. Your local conversations, sandboxes, and settings stay preserved.</div>
              </div>
              ${!state.syncLeaveConfirmOpen
                ? `<button type="button" class="csg-select-pill csg-sync-btn-danger" data-sync-leave-open="1">Leave Sync Chain</button>`
                : ""}
            </div>
            ${state.syncLeaveConfirmOpen ? `
            <div class="csg-sync-inline-panel" data-sync-leave-confirm-panel="1">
              <div class="text-xs text-foreground">Switch this device back to Local Only mode? Local chats, accounts, and settings will not be deleted.</div>
              <div class="csg-sync-actions">
                <button type="button" class="csg-select-pill csg-sync-btn-danger" data-sync-leave-confirm="1">Confirm Leave</button>
                <button type="button" class="csg-select-pill csg-sync-btn" data-sync-leave-cancel="1">Cancel</button>
              </div>
            </div>` : ""}
          </div>
        </div>

        <div aria-live="polite" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0);">${escHtml(pane.title)} settings loaded</div>
      </div>
    `;
  }

  let firejailLayerModPromise = null;
  let firejailRefreshSeq = 0;

  function isJailTab(slug) {
    return typeof slug === "string" && slug.startsWith("jail:") && slug.length > 5;
  }

  function getJailNameFromTab(slug) {
    if (!isJailTab(slug)) return "";
    return slug.slice(5);
  }

  function isProjectTab(slug) {
    return typeof slug === "string" && slug.startsWith("project:") && slug.length > 8;
  }

  function getProjectSlugFromTab(slug) {
    if (!isProjectTab(slug)) return "";
    return slug.slice(8);
  }

  function renderProjectDetailPane(projectSlug) {
    const projList = Array.isArray(state.projects) ? state.projects : [];
    const proj = projList.find((p) => p && (p.slug === projectSlug || p.label === projectSlug)) || {
      slug: projectSlug,
      label: projectSlug,
      path: "",
    };
    const label = String(proj.label || proj.slug || projectSlug);
    const pathText = proj.path ? String(proj.path) : "Managed workspace";
    return `
      <div data-role="settings-fullscreen-breadcrumbs" style="display:none;">Settings / Projects / ${escHtml(label)}</div>
      <h2 id="csg-pane-title" data-role="settings-title-bar-text" class="m-0 text-xl text-foreground" style="font-size:20px;font-weight:450;line-height:28px;letter-spacing:-0.3px;margin:0 0 4px 0;">
        ${escHtml(label)}
      </h2>
      <div id="csg-pane-subtitle" style="font-size:14px;line-height:20px;color:var(--muted-foreground);margin-bottom:24px;">Project settings and workspace configuration for ${escHtml(label)}.</div>
      <div style="margin-bottom:24px;">
        <h3 style="display:inline-block;font-size:14px;font-weight:450;line-height:20px;letter-spacing:-0.112px;margin:0 0 8px 0;">Workspace</h3>
        <div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">
          <div class="csg-settings-row">
            <div>
              <div class="text-sm font-medium text-foreground">Project Name</div>
              <div class="text-xs text-muted-foreground">Active project selected in Settings</div>
            </div>
            <span class="text-sm text-foreground">${escHtml(label)}</span>
          </div>
          <div class="csg-settings-row">
            <div>
              <div class="text-sm font-medium text-foreground">Workspace Root</div>
              <div class="text-xs text-muted-foreground">Directory backing conversations in this project</div>
            </div>
            <span class="text-xs text-muted-foreground">${escHtml(pathText)}</span>
          </div>
        </div>
      </div>
      <div style="margin-bottom:24px;">
        <h3 style="display:inline-block;font-size:14px;font-weight:450;line-height:20px;letter-spacing:-0.112px;margin:0 0 8px 0;">Project Controls</h3>
        <div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">
          <div class="csg-settings-row">
            <div>
              <div class="text-sm font-medium text-foreground">Permissions &amp; Tooling</div>
              <div class="text-xs text-muted-foreground">Configure command, file, and network policies for this workspace.</div>
            </div>
            <button type="button" class="csg-select-pill" data-open-subpane="permissions">Open Permissions</button>
          </div>
          <div class="csg-settings-row">
            <div>
              <div class="text-sm font-medium text-foreground">Firejail Sandbox</div>
              <div class="text-xs text-muted-foreground">Assign or configure a Firejail sandbox profile for this project.</div>
            </div>
            <button type="button" class="csg-select-pill" data-open-subpane="firejail">Open Firejail</button>
          </div>
          <div class="csg-settings-row">
            <div>
              <div class="text-sm font-medium text-foreground">Rules &amp; Conversations</div>
              <div class="text-xs text-muted-foreground">Inspect rules, skills, workflows, and MCP breakdowns.</div>
            </div>
            <button type="button" class="csg-select-pill" data-open-subpane="conversations">Open Conversations</button>
          </div>
        </div>
      </div>
      <div aria-live="polite" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0);">${escHtml(label)} project settings loaded</div>
    `;
  }

  function loadFirejailLayerMod() {
    if (typeof window !== "undefined" && window.CSGFirejailLayer) {
      return Promise.resolve(window.CSGFirejailLayer);
    }
    if (!firejailLayerModPromise) {
      firejailLayerModPromise = import("/ui/firejail/firejail_layer.js")
        .then((mod) => (typeof window !== "undefined" && window.CSGFirejailLayer) || mod || null)
        .catch(() => null);
    }
    return firejailLayerModPromise;
  }

  function readLocalFirejailJailsFallback() {
    try {
      if (typeof window === "undefined" || !window.localStorage) return [];
      const raw = window.localStorage.getItem("csg.firejail.profiles.v1");
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed)
        ? parsed.filter((j) => j && typeof j.name === "string" && j.name.trim())
        : [];
    } catch {
      return [];
    }
  }

  function saveLocalFirejailJailsFallback(jails) {
    try {
      if (typeof window === "undefined" || !window.localStorage) return;
      window.localStorage.setItem("csg.firejail.profiles.v1", JSON.stringify(jails));
    } catch {}
  }

  async function refreshFirejailJails(force = false) {
    if (state.firejailLoaded && !force) return;
    const seq = ++firejailRefreshSeq;
    const layer = await loadFirejailLayerMod();
    if (seq !== firejailRefreshSeq) return;
    if (layer && typeof layer.fetchJailsState === "function" && !opts.disableFetch) {
      try {
        const res = await layer.fetchJailsState(getSyncApiBase(), {});
        if (seq !== firejailRefreshSeq) return;
        if (res && res.ok) {
          state.firejailLoaded = true;
          state.firejailSource = res.source || "local";
          state.firejailConfigPath = res.configPath || "";
          state.firejailAvailable = Boolean(res.firejailAvailable);
          state.firejailActiveMode = res.activeMode || "host";
          state.firejailActiveJail = res.activeJail || "";
          state.firejailJails = Array.isArray(res.jails)
            ? res.jails.filter((j) => j && typeof j.name === "string" && j.name.trim())
            : [];
          if (state.open) render();
          return;
        }
      } catch {}
    }
    if (!opts.disableFetch && typeof fetch === "function") {
      try {
        const r = await fetch("/api/firejail/jails", { credentials: "same-origin" });
        if (seq !== firejailRefreshSeq) return;
        if (r.ok) {
          const data = await r.json();
          if (seq !== firejailRefreshSeq) return;
          state.firejailLoaded = true;
          state.firejailSource = "daemon";
          state.firejailConfigPath = typeof data?.configPath === "string" ? data.configPath : "";
          state.firejailAvailable = Boolean(data?.firejailAvailable);
          state.firejailActiveMode = typeof data?.activeMode === "string" ? data.activeMode : "host";
          state.firejailActiveJail = typeof data?.activeJail === "string" ? data.activeJail : "";
          state.firejailJails = Array.isArray(data?.jails)
            ? data.jails.filter((j) => j && typeof j.name === "string" && j.name.trim())
            : [];
          if (state.open) render();
          return;
        }
      } catch {}
    }
    state.firejailLoaded = true;
    state.firejailSource = "local";
    state.firejailConfigPath = "localStorage://csg.firejail.profiles.v1";
    state.firejailAvailable = false;
    state.firejailJails = readLocalFirejailJailsFallback();
    if (state.open) render();
  }

  function renderJailDetailPane(jailName) {
    const isNew = jailName === "__new__";
    const jails = Array.isArray(state.firejailJails) ? state.firejailJails : [];
    const existing = isNew ? null : jails.find((j) => j && j.name === jailName) || null;
    const isRunning = Boolean(existing && existing.running);
    const isActive = Boolean(existing && state.firejailActiveJail === existing.name);
    const cfg = existing || {
      name: "",
      privateDir: "",
      profile: "",
      targetMode: "firejail-host",
      remoteHost: "",
      remoteUser: "",
      remotePort: "",
      net: "",
      privateEtc: "",
      privateTmp: true,
      privateDev: false,
      noprofile: true,
      tab: true,
      nonewprivs: true,
      noroot: true,
      seccomp: false,
      capsDropAll: false,
      extraArgs: [],
    };
    const isNetIsolated = Boolean(cfg.net === "none" || cfg.netNone);
    const titleText = isNew ? "New Jail" : (existing ? existing.name : jailName);
    const statusLabel = isNew
      ? "New profile"
      : (!existing ? "Not found" : (isRunning ? `Running${existing.pid ? ` (PID ${existing.pid})` : ""}` : (isActive ? "Active target" : "Stopped")));
    const statusClass = isRunning ? "is-running" : (isActive ? "is-active" : "");
    const subtitleText = isNew
      ? "Create a Firejail sandbox profile."
      : "Manage this sandbox profile and basic isolation toggles.";
    const bannerHtml = state.firejailError
      ? `<div class="csg-jail-banner is-error" role="alert">${escHtml(state.firejailError)}</div>`
      : (state.firejailStatus
        ? `<div class="csg-jail-banner is-status" role="status">${escHtml(state.firejailStatus)}</div>`
        : "");
    const shellHtml = state.firejailLastShell
      ? `<div class="csg-jail-shell-preview"><code>${escHtml(state.firejailLastShell)}</code></div>`
      : "";
    const missingHtml = !isNew && !existing
      ? `<div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden">
          <div class="csg-settings-row">
            <span class="text-sm text-muted-foreground">No Firejail profile named "${escHtml(jailName)}" was found. Create it with "Add Jail" in the sidebar.</span>
          </div>
        </div>`
      : "";
    const formHtml = (isNew || existing)
      ? `<form id="csg-jail-detail-form" data-jail-is-new="${isNew ? "1" : "0"}" data-jail-original-name="${escHtml(existing ? existing.name : "")}">
          <div style="margin-bottom:20px;">
            <h3 style="display:inline-block;font-size:14px;font-weight:450;line-height:20px;letter-spacing:-0.112px;margin:0 0 8px 0;">Jail</h3>
            <div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">
              <div class="csg-settings-row">
                <div class="min-w-0">
                  <div style="font-size:13px;font-weight:500;">Name</div>
                  <div style="font-size:12px;color:var(--muted-foreground);">Allowed characters: A-Z, a-z, 0-9, -, _.</div>
                </div>
                <input type="text" name="name" value="${escHtml(cfg.name || "")}" placeholder="agent-1" required ${isNew ? "" : "readonly"} class="csg-settings-input csg-jail-input" />
              </div>
              <div class="csg-settings-row">
                <div class="min-w-0">
                  <div style="font-size:13px;font-weight:500;">Directory</div>
                  <div style="font-size:12px;color:var(--muted-foreground);">Private home folder for this jail.</div>
                </div>
                <input type="text" name="privateDir" value="${escHtml(cfg.privateDir || "")}" placeholder="~/jails/agent-1" required class="csg-settings-input csg-jail-input" />
              </div>
            </div>
          </div>

          <div style="margin-bottom:20px;">
            <h3 style="display:inline-block;font-size:14px;font-weight:450;line-height:20px;letter-spacing:-0.112px;margin:0 0 8px 0;">Isolation</h3>
            <div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden">
              <div class="csg-jail-flags-grid">
                <label class="csg-jail-flag-row"><input type="checkbox" name="netNone"${isNetIsolated ? " checked" : ""} /><span>Block network</span></label>
                <label class="csg-jail-flag-row"><input type="checkbox" name="privateTmp"${cfg.privateTmp !== false ? " checked" : ""} /><span>Private /tmp</span></label>
                <label class="csg-jail-flag-row"><input type="checkbox" name="privateDev"${cfg.privateDev ? " checked" : ""} /><span>Private /dev</span></label>
                <label class="csg-jail-flag-row"><input type="checkbox" name="seccomp"${cfg.seccomp ? " checked" : ""} /><span>Seccomp filter</span></label>
                <label class="csg-jail-flag-row"><input type="checkbox" name="nonewprivs"${cfg.nonewprivs !== false ? " checked" : ""} /><span>No new privileges</span></label>
                <label class="csg-jail-flag-row"><input type="checkbox" name="noroot"${cfg.noroot !== false ? " checked" : ""} /><span>No root</span></label>
              </div>
            </div>
          </div>

          <div class="csg-jail-actions-row">
            <button type="submit" class="csg-select-pill" style="background:var(--primary);color:var(--primary-foreground);border-color:var(--primary);padding:4px 14px;" ${state.firejailBusy ? "disabled" : ""}>${isNew ? "Create Jail" : "Save"}</button>
            ${!isNew ? `<button type="button" class="csg-select-pill" data-jail-action="start" data-jail-name="${escHtml(existing.name)}" ${state.firejailBusy ? "disabled" : ""}>${isActive ? "Selected" : "Select"}</button>` : ""}
            ${!isNew && isRunning ? `<button type="button" class="csg-select-pill" data-jail-action="stop" data-jail-name="${escHtml(existing.name)}" ${state.firejailBusy ? "disabled" : ""}>Stop</button>` : ""}
            ${!isNew ? `<button type="button" class="csg-select-pill csg-jail-delete-btn" data-jail-action="delete" data-jail-name="${escHtml(existing.name)}" ${state.firejailBusy ? "disabled" : ""}>Delete</button>` : ""}
          </div>
        </form>`
      : "";
    return `
      <div data-role="settings-fullscreen-breadcrumbs" style="display:none;">Settings / Jails / ${escHtml(titleText)}</div>
      <div style="display:flex;align-items:center;gap:10px;margin:0 0 4px 0;">
        <h2 id="csg-pane-title" data-role="settings-title-bar-text" class="m-0 text-xl text-foreground" style="font-size:20px;font-weight:450;line-height:28px;letter-spacing:-0.3px;margin:0;">
          ${escHtml(titleText)}
        </h2>
        <span class="csg-jail-status-badge ${statusClass}">${escHtml(statusLabel)}</span>
      </div>
      <div id="csg-pane-subtitle" style="font-size:14px;line-height:20px;color:var(--muted-foreground);margin-bottom:20px;">${escHtml(subtitleText)}</div>
      ${bannerHtml}
      ${shellHtml}
      ${missingHtml}
      ${formHtml}
      <div aria-live="polite" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0);">${escHtml(titleText)} jail settings loaded</div>
    `;
  }

  function renderFirejailPane(pane) {
    return `
      <div data-role="settings-fullscreen-breadcrumbs" style="display:none;">Settings / ${escHtml(pane.title)}</div>
      <h2 id="csg-pane-title" data-role="settings-title-bar-text" class="m-0 text-xl text-foreground" style="font-size:20px;font-weight:450;line-height:28px;letter-spacing:-0.3px;margin:0 0 4px 0;">
        ${escHtml(pane.title)}
      </h2>
      <div id="csg-pane-subtitle" style="font-size:14px;line-height:20px;color:var(--muted-foreground);margin-bottom:24px;">${escHtml(pane.subtitle)}</div>
      <div id="csg-settings-firejail-mount" data-role="settings-firejail-mount"></div>
      <div aria-live="polite" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0);">${escHtml(pane.title)} settings loaded</div>
    `;
  }

  function mountFirejailPane() {
    const mountEl = rootEl.querySelector("#csg-settings-firejail-mount");
    if (!mountEl) {
      destroyFirejailPanel();
      return;
    }
    destroyFirejailPanel();
    const seq = firejailMountSeq;
    const tryMount = (mod) => {
      if (seq !== firejailMountSeq || !state.open || state.activeTab !== "firejail") return false;
      if (!mountEl.isConnected) return false;
      const layer = (typeof window !== "undefined" && window.CSGFirejailLayer) || mod || null;
      if (layer && typeof layer.renderFirejailManagerPanel === "function") {
        mountEl.dataset.csgFirejailMounted = "1";
        firejailPanelHandle = layer.renderFirejailManagerPanel(mountEl, {
          embeddedInSettings: true,
          apiBase: "",
        }) || null;
        return true;
      }
      return false;
    };
    if (tryMount(null)) return;
    mountEl.innerHTML = `<div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden"><div class="csg-settings-row"><span class="text-sm text-muted-foreground">Loading Firejail sandboxes...</span></div></div>`;
    import("/ui/firejail/firejail_layer.js")
      .then((mod) => {
        if (!tryMount(mod) && seq === firejailMountSeq && mountEl.isConnected) {
          mountEl.innerHTML = `<div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden"><div class="csg-settings-row"><span class="text-sm text-muted-foreground">Firejail manager is unavailable in this environment.</span></div></div>`;
        }
      })
      .catch(() => {
        if (seq === firejailMountSeq && mountEl.isConnected) {
          mountEl.innerHTML = `<div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden"><div class="csg-settings-row"><span class="text-sm text-muted-foreground">Firejail manager is unavailable in this environment.</span></div></div>`;
        }
      });
  }

  function renderPaneContent(pane) {
    if (pane.slug === "appearance") {
      return renderAppearancePane(pane);
    }
    if (pane.slug === "usage") {
      return renderUsagePane(pane);
    }
    if (pane.slug === "firejail") {
      return renderFirejailPane(pane);
    }
    if (pane.slug === "sync" || pane.slug === "sync_chain") {
      return renderSyncPane(pane);
    }
    if (pane.slug === "voice") {
      return renderVoicePane(pane);
    }
    if (pane.slug === "account") {
      return renderAccountPane(pane);
    }
    if (pane.slug === "feedback") {
      return renderFeedbackPane(pane);
    }
    if (pane.slug === "models") {
      return renderModelsPane(pane);
    }
    if (pane.slug === "mods") {
      return renderModsPane(pane);
    }
    if (pane.slug === "accounts") {
      return renderAccountsPane(pane);
    }
    if (pane.slug === "multimonitor") {
      return renderMultiMonitorPane(pane);
    }
    if (pane.slug === "cos") {
      return renderCosPane(pane);
    }
    if (pane.slug === "permissions" && state.permSubview) {
      return renderPermissionsSubview();
    }
    if (pane.slug === "browser" && state.browserSubview) {
      return renderBrowserSubview();
    }
    if (pane.slug === "environments") {
      if (!state.holywispEnvsLoaded) {
        state.holywispEnvsLoaded = true;
        if (opts.disableFetch || typeof fetch !== "function") {
          state.holywispEnvStatus = "No active holyWisp environments available offline.";
        } else {
          state.holywispEnvStatus = "No holyWisp environments configured on this host.";
          queueMicrotask(() => {
            refreshHolywispEnvs(true);
          });
        }
      }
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
                    <img src="${escHtml(state.identityAvatarUrl || FALLBACK_AVATAR_URL)}" alt="Profile avatar" class="agy-ap-identity-avatar" width="52" height="52" onerror="if(!this.dataset.fb){this.dataset.fb='1';this.src='/ui/accounts/avatar.png';}" />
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
                <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px;">
                  <button type="button" class="csg-select-pill" style="background:var(--primary);color:var(--primary-foreground);border-color:var(--primary);padding:4px 14px;" data-sync-action="start" data-btn-event="${SETTINGS_EVENT_IDS.SYNC_OPEN_QR}">Start Sync Chain</button>
                  <button type="button" class="csg-select-pill" style="padding:4px 14px;" data-sync-action="show" data-btn-event="${SETTINGS_EVENT_IDS.SYNC_OPEN_QR}">Show QR &amp; 25 Words</button>
                  <button type="button" class="csg-select-pill" style="padding:4px 14px;" data-sync-action="join" data-btn-event="${SETTINGS_EVENT_IDS.SYNC_OPEN_QR}">Join Sync Chain</button>
                </div>
                <div style="border-top:1px solid var(--border);padding-top:12px;">
                  <div style="font-size:12px;font-weight:600;color:var(--muted-foreground);margin-bottom:8px;text-transform:uppercase;letter-spacing:0.04em;">Synced Devices</div>
                  <div class="csg-synced-devices">
                    ${state.syncedDevices.length > 0 ? state.syncedDevices.map((d) => `
                      <div class="csg-synced-device-row">
                        <div>
                          <div style="font-size:13px;font-weight:500;color:var(--foreground);">${escHtml(d.name)} <span style="font-size:11px;color:var(--muted-foreground);font-weight:400;">(${escHtml(d.platform)})</span></div>
                          <div style="font-size:11px;color:var(--muted-foreground);">${escHtml(d.lastSeen)}</div>
                        </div>
                        <div style="display:flex;align-items:center;gap:8px;">
                          <button type="button" class="csg-device-unlink-btn" data-unlink-device="${escHtml(d.id)}" aria-label="Unlink ${escHtml(d.name)}">Unlink</button>
                        </div>
                      </div>`).join("") : `<div class="text-xs text-muted-foreground" style="padding:4px 0;">No paired devices yet. Start or join a sync chain above to pair devices.</div>`}
                  </div>
                </div>
              </div>
              <hr class="csg-settings-section-divider" />`
            : `<div ${wrapId ? `id="${wrapId}"` : ""} class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">${controls.map(renderControl).join("")}</div>`;
        const safeLearnMoreUrl = sanitizeExternalHttpUrl(grp.learnMoreUrl);
        const learnMoreHtml = safeLearnMoreUrl
          ? ` <a href="${escHtml(safeLearnMoreUrl)}" target="_blank" rel="noopener noreferrer" style="color:var(--link, #ea7873);text-decoration:none;">Learn more.</a>`
          : "";
        return `
          <div style="margin-bottom:24px;">
            <h3 ${h3Id ? `id="${h3Id}"` : ""} style="display:inline-block;font-size:14px;font-weight:450;line-height:20px;letter-spacing:-0.112px;margin:0 0 8px 0;">${grp.title}</h3>
            ${grp.description ? `<div style="font-size:12px;color:var(--muted-foreground);margin-bottom:10px;">${grp.description}${learnMoreHtml}</div>` : ""}
            ${body}
          </div>`;
      })
      .join("");

    const hasShortcutOverrides = Object.keys(state.shortcutOverrides || {}).length > 0;
    const shortcutSearch =
      pane.slug === "keyboard_shortcuts"
        ? `<div style="display:flex;align-items:center;gap:8px;margin-bottom:18px;">
            <div class="agy-field csg-settings-search-field relative flex items-center rounded-full border border-border" style="flex:1;box-sizing:border-box;">
              ${svgIcon("search", 16, "absolute left-2.5 text-muted-foreground pointer-events-none")}
              <input type="text" aria-label="Search shortcuts" placeholder="Search shortcuts..." value="${escHtml(state.shortcutQuery)}"
                data-shortcut-search="true" class="w-full h-full bg-transparent outline-none no-focus-ring text-foreground placeholder:text-placeholder"
                style="height:32px;padding:0 12px 0 32px;font-size:13px;color:var(--foreground);box-sizing:border-box;" />
            </div>
            ${hasShortcutOverrides ? `<button type="button" class="csg-select-pill" data-sc-reset-all="1">Reset All</button>` : ""}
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
      const hdrPad = secIdx === 0 ? "padding:4px 16px 2px 16px;" : "padding:10px 16px 2px 16px;";
      if (sec.id === "projects") {
        const projList = Array.isArray(state.projects) ? state.projects : [];
        const filteredProjects = q
          ? projList.filter((p) => String(p.label || p.slug || "").toLowerCase().includes(q) || String(p.path || "").toLowerCase().includes(q))
          : projList;
        const visibleProjects = state.projectsExpanded ? filteredProjects : filteredProjects.slice(0, 3);
        const projHdrAction = projList.length > 0
          ? `<button type="button" data-action="settings-add-project" class="csg-settings-section-add-btn" aria-label="Add Project" title="Add Project">Add Project</button>`
          : "";
        const items = visibleProjects.length > 0
          ? visibleProjects.map(
            (p) => {
              const sel = state.selectedProject === p.slug || state.activeTab === `project:${p.slug}`;
              return `
          <div class="relative group/nav-item mx-2">
            <button type="button" class="csg-settings-nav-row flex items-center gap-1.5 w-full px-2 py-1 rounded-lg cursor-pointer border-none text-left outline-none ${sel ? "bg-sidebar-secondary" : "hover:bg-sidebar-muted"}" data-project-row="${escHtml(p.slug)}" data-role="settings-nav-item-${escHtml(p.label)}" aria-current="${sel ? "page" : "false"}" aria-selected="${sel ? "true" : "false"}">
              ${svgIcon("folder", 16, "shrink-0")}
              <span class="truncate flex-1">${escHtml(p.label)}</span>
            </button>
          </div>`;
            }
          ).join("")
          : `<div data-empty-section="settings-projects" class="csg-settings-empty-row">
              <span>${q && projList.length > 0 ? "No matching projects" : "No projects yet"}</span>
              <button type="button" data-action="settings-add-project" class="csg-settings-empty-action">Add Project</button>
            </div>`;
        const showToggleBtn = filteredProjects.length > 3
          ? `<button type="button" id="csg-proj-show-all" class="csg-settings-show-all-btn text-muted-foreground hover:text-foreground cursor-pointer border-none text-left">${state.projectsExpanded ? "Show Less" : "Show All"}</button>`
          : "";
        const jails = Array.isArray(state.firejailJails) ? state.firejailJails : [];
        const filteredJails = q
          ? jails.filter((j) => String(j.name || "").toLowerCase().includes(q) || String(j.privateDir || "").toLowerCase().includes(q))
          : jails;
        const visibleJails = state.jailsExpanded ? filteredJails : filteredJails.slice(0, 3);
        const addJailActive = state.activeTab === "jail:__new__";
        const jailHdrAction = jails.length > 0
          ? `<button type="button" data-csg-action="settings.tab.jail.new" data-role="settings-nav-item-new-jail" data-action="settings-add-jail" data-jail-new="1" data-event-id="${SETTINGS_EVENT_IDS.TAB_FIREJAIL}" aria-current="${addJailActive ? "page" : "false"}" class="csg-settings-section-add-btn" aria-label="Add Jail" title="Add Jail">Add Jail</button>`
          : "";
        const jailItems = visibleJails.length > 0
          ? visibleJails.map((j) => {
              const name = String(j.name || "").trim();
              const tabKey = `jail:${name}`;
              const active = state.activeTab === tabKey;
              const runningDot = j.running
                ? `<span class="csg-jail-running-dot" title="Running" aria-label="Running"></span>`
                : "";
              return `
                <div class="relative group/nav-item mx-2">
                  <button type="button" data-csg-action="settings.tab.jail" data-role="settings-nav-item-jail-${escHtml(name)}" data-tab="${escHtml(tabKey)}" data-jail-name="${escHtml(name)}" data-event-id="${SETTINGS_EVENT_IDS.TAB_FIREJAIL}"
                    aria-current="${active ? "page" : "false"}"
                    aria-selected="${active ? "true" : "false"}"
                    class="csg-settings-nav-row flex items-center gap-1.5 w-full px-2 py-1 rounded-lg cursor-pointer border-none text-left outline-none ${active ? "bg-sidebar-secondary" : "hover:bg-sidebar-muted"}">
                    ${svgIcon("permissions", 16, "shrink-0")}
                    <span class="truncate flex-1">${escHtml(name)}</span>
                    ${runningDot}
                  </button>
                </div>`;
            }).join("")
          : `<div data-empty-section="settings-jails" class="csg-settings-empty-row">
              <span>${q && jails.length > 0 ? "No matching jails" : "No jails yet"}</span>
              <button type="button" data-csg-action="settings.tab.jail.new" data-role="settings-nav-item-new-jail" data-action="settings-add-jail" data-jail-new="1" data-event-id="${SETTINGS_EVENT_IDS.TAB_FIREJAIL}" aria-current="${addJailActive ? "page" : "false"}" class="csg-settings-empty-action">Add Jail</button>
            </div>`;
        const showJailsToggleBtn = filteredJails.length > 3
          ? `<button type="button" id="csg-jails-show-all" class="csg-settings-show-all-btn text-muted-foreground hover:text-foreground cursor-pointer border-none text-left">${state.jailsExpanded ? "Show Less" : "Show All"}</button>`
          : "";
        return `
          <div class="csg-settings-section-hdr" style="${hdrPad}"><h2 id="csg-sec-projects" class="m-0 uppercase text-muted-foreground select-none" style="font-size:11px;font-weight:550;line-height:16px;letter-spacing:-0.165px;">${sec.label}</h2>${projHdrAction}</div>
          <div class="flex flex-col gap-0.5">${items}</div>
          ${showToggleBtn}
          <div class="csg-settings-section-hdr" style="padding:10px 16px 2px 16px;"><h2 id="csg-sec-jails" class="m-0 uppercase text-muted-foreground select-none" style="font-size:11px;font-weight:550;line-height:16px;letter-spacing:-0.165px;">Jails</h2>${jailHdrAction}</div>
          <div class="flex flex-col gap-0.5">${jailItems}</div>
          ${showJailsToggleBtn}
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
        if (slug === "sync" || slug === "sync_chain") return "csg-tab-sync";
        if (slug === "models" || slug === "accounts" || slug === "mods" || slug === "multimonitor" || slug === "cos" || slug === "environments" || slug === "prompts" || slug === "providers") return "";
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
                aria-selected="${active ? "true" : "false"}"
                class="csg-settings-nav-row flex items-center gap-1.5 w-full px-2 py-1 rounded-lg cursor-pointer border-none text-left outline-none ${active ? "bg-sidebar-secondary" : "hover:bg-sidebar-muted"}">
                ${p.icon ? svgIcon(p.icon, 16) : ""}
                <span class="truncate flex-1">${p.label}</span>
              </button>
            </div>`;
        })
        .join("");

      return `
        <div style="${hdrPad}"><h2 ${secDomId ? `id="${secDomId}"` : ""} class="m-0 uppercase text-muted-foreground select-none" style="font-size:11px;font-weight:550;line-height:16px;letter-spacing:-0.165px;">${sec.label}</h2></div>
        <div class="flex flex-col gap-0.5">${items}</div>
      `;
    }).join("");

    const primary = state.usage.primary;
    const ssrAcct = extractSsrAccount();
    const cleanAccountLabel = (v) => {
      const s = String(v || "").replace(/^\?\s*/, "").trim();
      if (!s || s === "?" || /^(default|sign\s+in(\s+guest)?|guest|account)$/i.test(s)) return "";
      return s;
    };
    const domFooterName = (() => {
      if (typeof document === "undefined") return "";
      const nameEl = document.querySelector("#sidebar-account-footer-button #sidebar-account-name, #sidebar-account-footer-button .agy-sidebar-profile-name");
      if (nameEl) return cleanAccountLabel(nameEl.textContent);
      const raw = String(document.querySelector("#sidebar-account-footer-button")?.textContent || "").trim();
      const cleaned = raw.replace(/\s*\u00b7\s*(Ultra|Pro|Free|Guest)\b.*$/i, "").replace(/\s+(Ultra|Pro|Free|Guest)\b.*$/i, "").trim();
      return cleanAccountLabel(cleaned);
    })();
    const resolvedDisplayName =
      cleanAccountLabel(ssrAcct && ssrAcct.displayName) ||
      domFooterName ||
      cleanAccountLabel(state.identityDisplayName) ||
      cleanAccountLabel(primary && primary.displayName) ||
      cleanAccountLabel(primary && primary.email) ||
      "Darcy Reed";
    const footerName = state.hideNameAndEmail
      ? "Account"
      : (state.identityMaskNative && cleanAccountLabel(state.identityDisplayName)
        ? cleanAccountLabel(state.identityDisplayName)
        : resolvedDisplayName);
    const rawFooterEmail = (ssrAcct && ssrAcct.email) || (primary && primary.email) || "";
    const footerEmail = state.hideNameAndEmail
      ? ""
      : (rawFooterEmail && rawFooterEmail.toLowerCase() !== footerName.toLowerCase()
        ? rawFooterEmail
        : (footerName === "Darcy Reed" ? "Guest" : ""));
    const footerInitial = (String(footerName || "D").trim().charAt(0) || "D").toUpperCase();
    const footerAvatar = state.identityHasCustomAvatar
      ? state.identityAvatarUrl
      : ((ssrAcct && ssrAcct.avatarUrl) || state.identityAvatarUrl || FALLBACK_AVATAR_URL);
    const searchMatches = collectSearchResults(state.searchQuery);
    const hasSearchQuery = Boolean(state.searchQuery.trim());
    const searchResultsHtml = hasSearchQuery
      ? (searchMatches.length > 0
          ? searchMatches.map((m) => `
              <li role="option" tabindex="0" class="csg-settings-search-item" data-search-jump="${escHtml(m.paneSlug)}">
                <span class="csg-settings-search-label">${escHtml(m.label)}</span>
                <span class="csg-settings-search-pane-tag">${escHtml(m.breadcrumb)}</span>
              </li>`).join("")
          : `<li role="option" class="csg-settings-search-empty">No matching settings</li>`)
      : "";
    const feedbackActive = state.activeTab === "feedback";
    const accountActive = state.activeTab === "account";
    return `
      <aside id="csg-settings-sidebar" class="csg-settings-sidebar-col settings-sidebar h-full flex flex-col bg-sidebar" data-role="settings-sidebar">
        <div class="csg-settings-sidebar-scroll flex-1 min-h-0 overflow-y-auto">
          <div class="csg-settings-search-sticky sticky top-0">
            <div class="agy-field csg-settings-search-field relative flex items-center rounded-full border border-border" style="height:32px;box-sizing:border-box;">
              ${svgIcon("search", 16, "absolute left-2 text-muted-foreground pointer-events-none")}
              <input type="text" id="csg-settings-search" data-csg-action="settings.search" role="combobox" aria-label="Search settings" aria-expanded="${hasSearchQuery ? "true" : "false"}" aria-controls="csg-settings-search-results" data-role="settings-search-input"
                placeholder="Search settings" value="${escHtml(state.searchQuery)}"
                class="w-full h-full !pl-7 pr-7 text-sm bg-transparent outline-none no-focus-ring text-foreground placeholder:text-placeholder"
                style="height:30px;color:var(--foreground);box-sizing:border-box;" />
            </div>
            <ul id="csg-settings-search-results" role="listbox" aria-label="Settings search results" class="csg-settings-search-results"${hasSearchQuery ? "" : " hidden"}>${searchResultsHtml}</ul>
          </div>
          ${secHtml}
        </div>
        <div class="shrink-0" style="flex-shrink:0;padding:0;position:relative;z-index:2;">
          <div style="padding:4px 8px 6px 8px;">
            <button type="button" id="csg-btn-feedback" data-csg-action="settings.feedback" data-btn-event="${SETTINGS_EVENT_IDS.FEEDBACK}"
              aria-current="${feedbackActive ? "page" : "false"}"
              aria-selected="${feedbackActive ? "true" : "false"}"
              class="csg-settings-nav-row flex items-center w-full rounded-lg cursor-pointer border-none text-left gap-1.5 px-2 py-1 outline-none ${feedbackActive ? "bg-sidebar-secondary" : "hover:bg-sidebar-muted"}"
              style="height:28px;min-height:28px;line-height:20px;box-sizing:border-box;${feedbackActive ? "background:var(--sidebar-secondary, var(--agy-theme-selected-bg, #2b001c));color:var(--foreground);" : ""}">
              ${svgIcon("conversations", 16)}
              <span>Give Feedback</span>
            </button>
          </div>
          <div style="padding:8px;border-top:1px solid var(--border);">
            <button type="button" id="csg-btn-account" data-csg-action="settings.account_footer" data-role="settings-nav-item-Account" data-btn-event="${SETTINGS_EVENT_IDS.ACCOUNT_FOOTER}"
              aria-current="${accountActive ? "page" : "false"}"
              aria-selected="${accountActive ? "true" : "false"}"
              class="csg-settings-nav-row flex items-center w-full rounded-lg cursor-pointer border-none text-left gap-2 group px-2 py-1 outline-none ${accountActive ? "bg-sidebar-secondary" : "hover:bg-sidebar-muted"}"
              style="height:48px;min-height:48px;padding:6px 8px;box-sizing:border-box;${accountActive ? "background:var(--sidebar-secondary, var(--agy-theme-selected-bg, #2b001c));color:var(--foreground);" : ""}">
              ${footerAvatar
                ? `<img src="${escHtml(footerAvatar)}" alt="${escHtml(footerName)}" class="csg-settings-avatar-img" width="28" height="28" onerror="if(!this.dataset.fb){this.dataset.fb='1';this.src='/ui/accounts/avatar.png';}" />`
                : `<span class="csg-settings-avatar-img inline-flex items-center justify-center rounded-full bg-secondary text-foreground" style="width:28px;height:28px;font-size:12px;font-weight:500;">${escHtml(footerInitial)}</span>`}
              <span style="display:flex;flex-direction:column;min-width:0;">
                <span class="truncate" style="font-size:13px;font-weight:500;">${escHtml(footerName)}</span>
                <span class="truncate" style="font-size:11px;color:var(--muted-foreground);">${escHtml(footerEmail)}</span>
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
    setTid("#csg-tab-usage", "settings-nav-item-Usage");
    setTid("#csg-tab-permissions", "settings-nav-item-Permissions");
    setTid("#csg-tab-browser", "settings-nav-item-Browser");
    setTid("#csg-tab-firejail", "settings-nav-item-Firejail");
    setTid("#csg-tab-sync", "settings-nav-item-Sync");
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
    setTid("#csg-settings-search-results", "settings-search-results");
    rootEl.querySelectorAll("button[data-project-row]").forEach((btn) => {
      const lbl = btn.getAttribute("data-project-row");
      if (lbl) btn.setAttribute(tidAttr, "settings-nav-item-" + lbl);
    });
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

  let savedSidebarScrollTop = 0;
  let lastSidebarKey = "";

  function computeSidebarKey() {
    const primary = state.usage && state.usage.primary ? state.usage.primary : null;
    const projSlugs = Array.isArray(state.projects)
      ? state.projects.map((p) => (p && p.slug ? p.slug : "")).join(",")
      : "";
    const jailSnap = Array.isArray(state.firejailJails)
      ? state.firejailJails.map((j) => `${j.name || ""}:${j.running ? 1 : 0}`).join(",")
      : "";
    return JSON.stringify([
      state.searchQuery,
      Boolean(state.projectsExpanded),
      Boolean(state.jailsExpanded),
      projSlugs,
      jailSnap,
      Boolean(state.hideNameAndEmail),
      Boolean(state.identityMaskNative),
      state.identityDisplayName || "",
      Boolean(state.identityHasCustomAvatar),
      state.identityAvatarUrl || "",
      (primary && primary.displayName) || "",
      (primary && primary.email) || "",
    ]);
  }

  function syncSidebarActiveStates(sidebarEl) {
    if (!sidebarEl) return;
    /* Clear inline background/color so CSS [aria-current="page"] and :hover rules apply on every theme */
    sidebarEl.querySelectorAll("[data-tab]").forEach((btn) => {
      const active = btn.dataset.tab === state.activeTab;
      btn.setAttribute("aria-current", active ? "page" : "false");
      btn.setAttribute("aria-selected", active ? "true" : "false");
      btn.classList.toggle("bg-sidebar-secondary", active);
      btn.classList.toggle("hover:bg-sidebar-muted", !active);
      btn.style.background = "";
      btn.style.color = "";
      btn.style.fontWeight = "";
    });
    const feedbackBtn = sidebarEl.querySelector("#csg-btn-feedback");
    if (feedbackBtn) {
      const feedbackActive = state.activeTab === "feedback";
      feedbackBtn.setAttribute("aria-current", feedbackActive ? "page" : "false");
      feedbackBtn.setAttribute("aria-selected", feedbackActive ? "true" : "false");
      feedbackBtn.classList.toggle("bg-sidebar-secondary", feedbackActive);
      feedbackBtn.classList.toggle("hover:bg-sidebar-muted", !feedbackActive);
      feedbackBtn.style.background = "";
      feedbackBtn.style.color = "";
      feedbackBtn.style.fontWeight = "";
    }
    const accountBtn = sidebarEl.querySelector("#csg-btn-account");
    if (accountBtn) {
      const accountActive = state.activeTab === "account";
      accountBtn.setAttribute("aria-current", accountActive ? "page" : "false");
      accountBtn.setAttribute("aria-selected", accountActive ? "true" : "false");
      accountBtn.classList.toggle("bg-sidebar-secondary", accountActive);
      accountBtn.classList.toggle("hover:bg-sidebar-muted", !accountActive);
      accountBtn.style.background = "";
      accountBtn.style.color = "";
      accountBtn.style.fontWeight = "";
    }
    sidebarEl.querySelectorAll("[data-project-row]").forEach((btn) => {
      const sel = state.selectedProject === btn.dataset.projectRow || state.activeTab === `project:${btn.dataset.projectRow}`;
      btn.setAttribute("aria-current", sel ? "page" : "false");
      btn.setAttribute("aria-selected", sel ? "true" : "false");
      btn.classList.toggle("bg-sidebar-secondary", sel);
      btn.classList.toggle("hover:bg-sidebar-muted", !sel);
      btn.style.background = "";
      btn.style.color = "";
      btn.style.fontWeight = "";
    });
    const addJailActive = state.activeTab === "jail:__new__";
    sidebarEl.querySelectorAll('[data-action="settings-add-jail"]').forEach((btn) => {
      btn.setAttribute("aria-current", addJailActive ? "page" : "false");
    });
  }

  function syncMobileHeader(activePane) {
    const dlg = rootEl.querySelector("#csg-settings-dialog");
    if (!dlg) return;
    const view = state.mobileView === "detail" ? "detail" : "list";
    dlg.setAttribute("data-mobile-view", view);
    const titleEl = rootEl.querySelector("#csg-settings-mobile-title");
    if (titleEl) {
      titleEl.textContent = view === "detail" && activePane ? activePane.title : "Settings";
    }
    const backBtn = rootEl.querySelector("#csg-settings-mobile-back");
    if (backBtn) {
      backBtn.setAttribute("aria-hidden", view === "detail" ? "false" : "true");
    }
  }

  let closeAnimTimer = null;

  function cancelCloseAnim() {
    if (closeAnimTimer) {
      clearTimeout(closeAnimTimer);
      closeAnimTimer = null;
    }
    const backdrop = rootEl.querySelector("#csg-settings-backdrop");
    const dlg = rootEl.querySelector("#csg-settings-dialog");
    if (backdrop) backdrop.classList.remove("is-closing");
    if (dlg) {
      dlg.classList.remove("is-closing");
      dlg.setAttribute("data-open", "");
    }
  }

  function closeModal() {
    if (!state.open) return;
    state.open = false;
    if (typeof window !== "undefined" && window.CSGOverlayCoordinator && typeof window.CSGOverlayCoordinator.release === "function") {
      window.CSGOverlayCoordinator.release("settings-modal");
    }
    clearSyncSshOutsideClick();
    if (typeof window !== "undefined" && window.CSGOverlayCoordinator && typeof window.CSGOverlayCoordinator.pop === "function") {
      window.CSGOverlayCoordinator.pop("accounts-add-form");
    }
    destroyFirejailPanel();
    destroyVoicePanel();
    savedSidebarScrollTop = 0;
    lastSidebarKey = "";
    emit(SETTINGS_EVENT_IDS.CLOSE);
    const focusBack = lastFocusedBeforeOpen;
    lastFocusedBeforeOpen = null;
    const backdrop = rootEl.querySelector("#csg-settings-backdrop");
    const dlg = rootEl.querySelector("#csg-settings-dialog");
    const reduceMotion = typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (backdrop && dlg && !reduceMotion) {
      backdrop.classList.add("is-closing");
      backdrop.style.pointerEvents = "none";
      dlg.classList.add("is-closing");
      dlg.removeAttribute("data-open");
      if (closeAnimTimer) clearTimeout(closeAnimTimer);
      closeAnimTimer = setTimeout(() => {
        closeAnimTimer = null;
        if (!state.open) {
          rootEl.innerHTML = "";
        }
      }, 150);
    } else {
      cancelCloseAnim();
      render();
    }
    if (focusBack && focusBack.isConnected && typeof focusBack.focus === "function") {
      try { focusBack.focus(); } catch {}
    }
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
      clearSyncSshOutsideClick();
      destroyFirejailPanel();
      destroyVoicePanel();
      rootEl.innerHTML = "";
      lastSidebarKey = "";
      return;
    }
    const existingSplit = rootEl.querySelector("#csg-settings-split");
    const getSidebarScroller = () => (
      isMobileViewport()
        ? rootEl.querySelector("#csg-settings-sidebar")
        : rootEl.querySelector(".csg-settings-sidebar-scroll")
    );
    const prevSidebarScroll = getSidebarScroller();
    const prevSidebarScrollTop = prevSidebarScroll ? prevSidebarScroll.scrollTop : savedSidebarScrollTop;
    if (prevSidebarScroll) savedSidebarScrollTop = prevSidebarScroll.scrollTop;
    const prevScroller = rootEl.querySelector("#csg-settings-content");
    const prevScrollTop = prevScroller ? prevScroller.scrollTop : 0;
    const prevThemeGrid = rootEl.querySelector(".agy-theme-grid");
    const prevThemeGridTop = prevThemeGrid ? prevThemeGrid.scrollTop : 0;
    const prevBgGrid = rootEl.querySelector("[data-ap-bg-grid]");
    const prevBgGridTop = prevBgGrid ? prevBgGrid.scrollTop : 0;
    const activeJailName = isJailTab(state.activeTab) ? getJailNameFromTab(state.activeTab) : "";
    const activeProjectSlug = isProjectTab(state.activeTab) ? getProjectSlugFromTab(state.activeTab) : "";
    const activePane = activeJailName
      ? { slug: state.activeTab, title: activeJailName === "__new__" ? "New Jail" : activeJailName, subtitle: "" }
      : activeProjectSlug
      ? { slug: state.activeTab, title: activeProjectSlug, subtitle: "" }
      : (SETTINGS_PANES.find((p) => p.slug === state.activeTab) || SETTINGS_PANES[0]);
    const renderActiveHtml = () => (
      activeJailName
        ? renderJailDetailPane(activeJailName)
        : activeProjectSlug
        ? renderProjectDetailPane(activeProjectSlug)
        : renderPaneContent(activePane)
    );
    const sidebarKey = computeSidebarKey();
    let freshlyMounted = false;
    if (existingSplit && rootEl.querySelector("#csg-settings-dialog")) {
      const existingSidebar = existingSplit.querySelector("#csg-settings-sidebar");
      const existingContent = existingSplit.querySelector("#csg-settings-content");
      if (existingSidebar && existingContent && sidebarKey === lastSidebarKey) {
        /* Keep .csg-settings-sidebar-scroll mounted so scrollTop never flashes to 0 on pane switches */
        existingContent.innerHTML = `<div data-role="settings-content">${renderActiveHtml()}</div>`;
        syncSidebarActiveStates(existingSidebar);
      } else {
        const splitHtml = `
          ${renderSidebar()}
          <section id="csg-settings-content" class="csg-settings-content-col" data-role="settings-main-scroller">
            <div data-role="settings-content">${renderActiveHtml()}</div>
          </section>
        `;
        existingSplit.innerHTML = splitHtml;
        const nextSidebarScroll = getSidebarScroller();
        const restoreSidebarTop = prevSidebarScrollTop > 0 ? prevSidebarScrollTop : savedSidebarScrollTop;
        if (nextSidebarScroll && restoreSidebarTop > 0) {
          void nextSidebarScroll.offsetHeight;
          nextSidebarScroll.scrollTop = restoreSidebarTop;
        }
      }
      const nextScroller = rootEl.querySelector("#csg-settings-content");
      if (nextScroller && prevScrollTop > 0) nextScroller.scrollTop = prevScrollTop;
      const nextThemeGrid = rootEl.querySelector(".agy-theme-grid");
      if (nextThemeGrid && prevThemeGridTop > 0) nextThemeGrid.scrollTop = prevThemeGridTop;
      const nextBgGrid = rootEl.querySelector("[data-ap-bg-grid]");
      if (nextBgGrid && prevBgGridTop > 0) nextBgGrid.scrollTop = prevBgGridTop;
    } else {
      freshlyMounted = true;
      const splitHtml = `
        ${renderSidebar()}
        <section id="csg-settings-content" class="csg-settings-content-col" data-role="settings-main-scroller">
          <div data-role="settings-content">${renderActiveHtml()}</div>
        </section>
      `;
      if (typeof document !== "undefined" && document.activeElement && !rootEl.contains(document.activeElement)) {
        lastFocusedBeforeOpen = document.activeElement;
      }
      rootEl.innerHTML = `
        <div id="csg-settings-backdrop" role="presentation" class="csg-settings-backdrop">
          <div id="csg-settings-dialog" role="dialog" aria-modal="true" aria-label="Settings" data-modal-shell=""
            data-mobile-view="${state.mobileView === "detail" ? "detail" : "list"}"
            class="agy-dialog bg-background w-full h-full overflow-hidden flex flex-col relative settings-modal-container outline-none animate-modalScaleIn max-h-[80vh] rounded-2xl shadow-2xl border csg-settings-dialog-frame">
            <button type="button" id="csg-settings-close" data-csg-action="settings.close" aria-label="Close" data-action="close"
              class="agy-button agy-button-icon-lg csg-settings-close-btn rounded-full absolute z-30 top-4 right-4">
              ${svgIcon("close", 20)}
            </button>
            <div id="csg-settings-mobile-bar" class="csg-settings-mobile-bar">
              <button type="button" id="csg-settings-mobile-back" data-testid="settings-mobile-back"
                class="csg-settings-mobile-back" aria-label="Back to Settings">
                ${svgIcon("arrow_left", 18, "shrink-0")}
                <span>Settings</span>
              </button>
              <span id="csg-settings-mobile-title" class="csg-settings-mobile-title truncate"></span>
              <button type="button" id="csg-settings-mobile-close" data-csg-action="settings.close"
                aria-label="Close" data-action="close" class="csg-settings-mobile-close">
                ${svgIcon("close", 20)}
              </button>
            </div>
            <div id="csg-settings-split" style="display:flex;">
              ${splitHtml}
            </div>
          </div>
        </div>
      `;
    }
    lastSidebarKey = sidebarKey;
    syncMobileHeader(activePane);
    const themeGridEl = rootEl.querySelector("#agy-appearance-panel .agy-theme-grid");
    if (themeGridEl && themeGridEl.style && typeof themeGridEl.style.setProperty === "function") {
      themeGridEl.style.setProperty("display", "grid", "important");
      themeGridEl.style.setProperty("grid-template-columns", "repeat(auto-fill, minmax(126px, 1fr))", "important");
      themeGridEl.style.setProperty("gap", "8px", "important");
      themeGridEl.style.setProperty("overflow-x", "visible", "important");
      themeGridEl.style.setProperty("overflow-y", "auto", "important");
      themeGridEl.querySelectorAll(".agy-theme-card").forEach((cardEl) => {
        if (cardEl && cardEl.style && typeof cardEl.style.setProperty === "function") {
          cardEl.style.setProperty("width", "100%", "important");
          cardEl.style.setProperty("min-width", "0", "important");
        }
      });
    }
    if (activePane.slug === "firejail") {
      mountFirejailPane();
    } else {
      destroyFirejailPanel();
    }
    if (activePane.slug === "voice") {
      mountVoicePane();
    } else {
      destroyVoicePanel();
    }
    applyLiveShellTestids();
    const useCustom = shouldUseCustomSettings();
    if (typeof window !== "undefined") {
      window.__csgUseCustomSettings = useCustom;
    }
    const dlgEl = rootEl.querySelector("#csg-settings-dialog");
    if (useCustom) {
      if (dlgEl) dlgEl.setAttribute("data-ab-mode", "custom");
      if (typeof window !== "undefined" && typeof window.CSGVdomApplier?.mountSurface === "function") {
        let vdomSlot = rootEl.querySelector("#csg-settings-vdom-slot");
        if (!vdomSlot && dlgEl && typeof document !== "undefined") {
          vdomSlot = document.createElement("div");
          vdomSlot.id = "csg-settings-vdom-slot";
          vdomSlot.hidden = true;
          vdomSlot.setAttribute("aria-hidden", "true");
          dlgEl.appendChild(vdomSlot);
          Promise.resolve(
            window.CSGVdomApplier.mountSurface(CSG_SURF_ID_SETTINGS, vdomSlot, { bindEvents: false })
          ).catch(() => {});
        }
      }
    } else if (dlgEl && dlgEl.hasAttribute("data-ab-mode")) {
      dlgEl.removeAttribute("data-ab-mode");
    }
    wireDomEvents();
    if (freshlyMounted && typeof document !== "undefined") {
      const initialEl = isMobileViewport()
        ? rootEl.querySelector("#csg-settings-mobile-close") || getFocusableInDialog()[0]
        : rootEl.querySelector("#csg-settings-search") || getFocusableInDialog()[0];
      if (initialEl && typeof initialEl.focus === "function") {
        try { initialEl.focus({ preventScroll: true }); } catch {}
      }
    }
  }

  function wireDomEvents() {
    const sidebarScrollEl = rootEl.querySelector(".csg-settings-sidebar-scroll");
    if (sidebarScrollEl && !sidebarScrollEl.dataset.csgScrollBound) {
      sidebarScrollEl.dataset.csgScrollBound = "1";
      sidebarScrollEl.addEventListener("scroll", () => {
        if (!isMobileViewport()) savedSidebarScrollTop = sidebarScrollEl.scrollTop;
      }, { passive: true });
    }
    const mobileSidebarScrollEl = rootEl.querySelector("#csg-settings-sidebar");
    if (mobileSidebarScrollEl && !mobileSidebarScrollEl.dataset.csgMobileScrollBound) {
      mobileSidebarScrollEl.dataset.csgMobileScrollBound = "1";
      mobileSidebarScrollEl.addEventListener("scroll", () => {
        if (isMobileViewport()) savedSidebarScrollTop = mobileSidebarScrollEl.scrollTop;
      }, { passive: true });
    }

    rootEl.querySelectorAll('[data-action="close"]').forEach((closeBtn) => {
      if (closeBtn.dataset.csgBound) return;
      closeBtn.dataset.csgBound = "1";
      closeBtn.addEventListener("click", () => {
        closeModal();
      });
    });

    const mobileBackBtn = rootEl.querySelector("#csg-settings-mobile-back");
    if (mobileBackBtn && !mobileBackBtn.dataset.csgBound) {
      mobileBackBtn.dataset.csgBound = "1";
      mobileBackBtn.addEventListener("click", () => {
        state.mobileView = "list";
        state.permSubview = "";
        state.browserSubview = "";
        syncMobileHeader(SETTINGS_PANES.find((p) => p.slug === state.activeTab) || SETTINGS_PANES[0]);
        const sb = rootEl.querySelector("#csg-settings-sidebar");
        if (sb && savedSidebarScrollTop > 0) sb.scrollTop = savedSidebarScrollTop;
      });
    }

    const contentSwipeEl = rootEl.querySelector("#csg-settings-content");
    if (contentSwipeEl && !contentSwipeEl.dataset.csgSwipeBound) {
      contentSwipeEl.dataset.csgSwipeBound = "1";
      let swipeStartX = -1;
      let swipeStartY = -1;
      contentSwipeEl.addEventListener("touchstart", (ev) => {
        if (!isMobileViewport() || state.mobileView !== "detail") {
          swipeStartX = -1;
          return;
        }
        const t = ev.touches && ev.touches[0];
        if (t && t.clientX < 28) {
          swipeStartX = t.clientX;
          swipeStartY = t.clientY;
        } else {
          swipeStartX = -1;
        }
      }, { passive: true });
      contentSwipeEl.addEventListener("touchend", (ev) => {
        if (swipeStartX < 0 || !isMobileViewport() || state.mobileView !== "detail") {
          swipeStartX = -1;
          return;
        }
        const t = ev.changedTouches && ev.changedTouches[0];
        if (t) {
          const dx = t.clientX - swipeStartX;
          const dy = t.clientY - swipeStartY;
          if (dx > 60 && Math.abs(dy) < 48) {
            state.mobileView = "list";
            state.permSubview = "";
            state.browserSubview = "";
            syncMobileHeader(SETTINGS_PANES.find((p) => p.slug === state.activeTab) || SETTINGS_PANES[0]);
          }
        }
        swipeStartX = -1;
      }, { passive: true });
      contentSwipeEl.addEventListener("touchcancel", () => {
        swipeStartX = -1;
      }, { passive: true });
    }

    const searchInput = rootEl.querySelector('[data-role="settings-search-input"]');
    if (searchInput && !searchInput.dataset.csgBound) {
      searchInput.dataset.csgBound = "1";
      const commitSearch = (val) => {
        state.searchQuery = val;
        emit(SETTINGS_EVENT_IDS.SEARCH_INPUT, state.searchQuery);
        dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.searchFilter, J2W_EV_INPUT, {
          query: String(val || "").slice(0, 64),
        });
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
      searchInput.addEventListener("keydown", (ev) => {
        const listEl = rootEl.querySelector("#csg-settings-search-results");
        if (!listEl || listEl.hidden) return;
        const items = Array.from(listEl.querySelectorAll("[data-search-jump]"));
        if (!items.length) return;
        if (ev.key === "ArrowDown" || ev.key === "ArrowUp" || ev.key === "Home" || ev.key === "End") {
          ev.preventDefault();
          ev.stopPropagation();
          const idx = ev.key === "ArrowUp" || ev.key === "End" ? items.length - 1 : 0;
          items[idx].focus();
        } else if (ev.key === "Enter" && !ev.isComposing && ev.keyCode !== 229) {
          ev.preventDefault();
          ev.stopPropagation();
          items[0].click();
        }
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

    const sidebarEl = rootEl.querySelector("#csg-settings-sidebar");
    if (sidebarEl && !sidebarEl.dataset.csgNavDelegated) {
      sidebarEl.dataset.csgNavDelegated = "1";
      sidebarEl.addEventListener("click", (ev) => {
        const btn = ev.target && typeof ev.target.closest === "function"
          ? ev.target.closest("button[data-tab]")
          : null;
        if (!btn || !sidebarEl.contains(btn)) return;
        const nextTab = btn.getAttribute("data-tab") || "";
        if (!nextTab) return;
        const scroller = rootEl.querySelector("#csg-settings-content");
        if (scroller) scrollByTab.set(state.activeTab, scroller.scrollTop);
        const prevTab = state.activeTab;
        state.activeTab = nextTab;
        state.selectedProject = "";
        state.permSubview = "";
        state.browserSubview = "";
        state.recordingShortcutId = "";
        state.recordingShortcutIdx = -1;
        if (prevTab !== nextTab) {
          state.firejailError = "";
          state.firejailStatus = "";
          state.firejailLastShell = "";
        }
        const onMobile = isMobileViewport();
        if (onMobile) state.mobileView = "detail";
        emit(Number(btn.dataset.eventId || SETTINGS_EVENT_IDS.TAB_GENERAL));
        dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.paneSwitch, J2W_EV_CLICK, {
          pane: state.activeTab,
        });
        render();
        const nextScroller = rootEl.querySelector("#csg-settings-content");
        if (nextScroller) nextScroller.scrollTop = onMobile ? 0 : (scrollByTab.get(state.activeTab) || 0);
      });
    }

    const jailForm = rootEl.querySelector("#csg-jail-detail-form");
    if (jailForm && !jailForm.dataset.csgBound) {
      jailForm.dataset.csgBound = "1";
      const modeSel = jailForm.querySelector('[data-jail-target-mode="1"]');
      if (modeSel) {
        modeSel.addEventListener("change", () => {
          const isRemote = modeSel.value === "firejail-remote";
          jailForm.querySelectorAll(".csg-jail-remote-row").forEach((row) => {
            row.hidden = !isRemote;
          });
        });
      }
      jailForm.addEventListener("submit", async (ev) => {
        ev.preventDefault();
        if (state.firejailBusy) return;
        const fd = new FormData(jailForm);
        const origName = jailForm.dataset.jailOriginalName || "";
        const prevJail = origName ? (state.firejailJails || []).find((j) => j && j.name === origName) || {} : {};
        const name = String(fd.get("name") || "").trim();
        const privateDir = String(fd.get("privateDir") || "").trim();
        const profile = String(prevJail.profile || "").trim();
        const targetMode = String(prevJail.targetMode || "firejail-host").trim();
        const remoteHost = String(prevJail.remoteHost || "").trim();
        const remoteUser = String(prevJail.remoteUser || "").trim();
        const remotePortRaw = prevJail.remotePort ? String(prevJail.remotePort) : "";
        const net = fd.get("netNone") !== null
          ? "none"
          : (prevJail.net && prevJail.net !== "none" ? String(prevJail.net).trim() : "");
        const privateEtc = String(prevJail.privateEtc || "").trim();
        const extraArgs = Array.isArray(prevJail.extraArgs) ? prevJail.extraArgs : [];
        const cfg = {
          name,
          privateDir,
          ...(profile ? { profile } : {}),
          targetMode,
          ...(remoteHost ? { remoteHost } : {}),
          ...(remoteUser ? { remoteUser } : {}),
          ...(remotePortRaw ? { remotePort: Number(remotePortRaw) } : {}),
          ...(net ? { net } : {}),
          ...(privateEtc ? { privateEtc } : {}),
          seccomp: fd.get("seccomp") !== null,
          nonewprivs: fd.get("nonewprivs") !== null,
          noroot: fd.get("noroot") !== null,
          noprofile: prevJail.noprofile !== undefined ? Boolean(prevJail.noprofile) : true,
          privateTmp: fd.get("privateTmp") !== null,
          privateDev: fd.get("privateDev") !== null,
          capsDropAll: Boolean(prevJail.capsDropAll),
          tab: prevJail.tab !== undefined ? Boolean(prevJail.tab) : true,
          extraArgs,
        };
        state.firejailBusy = true;
        state.firejailError = "";
        state.firejailStatus = "";
        render();
        try {
          const layer = await loadFirejailLayerMod();
          if (layer && typeof layer.saveJailProfile === "function" && !opts.disableFetch) {
            const res = await layer.saveJailProfile(getSyncApiBase(), cfg, {});
            if (!res || !res.ok) {
              state.firejailError = (res && res.error) || "Failed to save Firejail profile.";
              return;
            }
            state.firejailStatus = res.offline ? `Saved "${name}" locally.` : `Saved "${name}" to ${res.configPath || "jails.json"}.`;
            await refreshFirejailJails(true);
            state.activeTab = `jail:${name}`;
            return;
          }
          const list = readLocalFirejailJailsFallback();
          const idx = list.findIndex((j) => j.name === name);
          if (idx >= 0) list[idx] = cfg;
          else list.push(cfg);
          saveLocalFirejailJailsFallback(list);
          state.firejailJails = list;
          state.firejailSource = "local";
          state.firejailStatus = `Saved "${name}" locally.`;
          state.activeTab = `jail:${name}`;
        } catch (err) {
          state.firejailError = (err && err.message) || "Failed to save Firejail profile.";
        } finally {
          state.firejailBusy = false;
          if (state.open) render();
        }
      });

      jailForm.querySelectorAll("[data-jail-action]").forEach((actionBtn) => {
        actionBtn.addEventListener("click", async () => {
          if (state.firejailBusy) return;
          const action = actionBtn.dataset.jailAction || "";
          const name = actionBtn.dataset.jailName || "";
          const existing = (state.firejailJails || []).find((j) => j && j.name === name) || null;
          if (!existing) return;
          state.firejailBusy = true;
          state.firejailError = "";
          state.firejailStatus = "";
          state.firejailLastShell = "";
          render();
          try {
            const layer = await loadFirejailLayerMod();
            if (action === "start") {
              const mode = existing.targetMode === "firejail-remote" ? "firejail-remote" : "firejail-host";
              const sel = {
                mode,
                jail: name,
                remoteHost: existing.remoteHost || "",
                remoteUser: existing.remoteUser || "",
                remotePort: existing.remotePort || 0,
              };
              if (layer && typeof layer.selectExecutionTarget === "function" && !opts.disableFetch) {
                const res = await layer.selectExecutionTarget(getSyncApiBase(), sel, {});
                if (!res || !res.ok) {
                  state.firejailError = (res && res.error) || "Failed to select jail.";
                  return;
                }
                state.firejailActiveJail = name;
                state.firejailActiveMode = mode;
                state.firejailStatus = `Active execution target set to "${name}".`;
              }
              if (layer && typeof layer.previewJailCommand === "function" && !opts.disableFetch) {
                const cmd = await layer.previewJailCommand(getSyncApiBase(), { action: "run", mode, jail: existing });
                if (cmd && cmd.shell) state.firejailLastShell = cmd.shell;
              }
              await refreshFirejailJails(true);
            } else if (action === "stop") {
              if (layer && typeof layer.stopJailSandbox === "function" && !opts.disableFetch) {
                const res = await layer.stopJailSandbox(getSyncApiBase(), {
                  jail: name,
                  targetMode: existing.targetMode || "firejail-host",
                  remoteHost: existing.remoteHost || "",
                  remoteUser: existing.remoteUser || "",
                  remotePort: existing.remotePort || 0,
                });
                if (res && res.shell) state.firejailLastShell = res.shell;
                if (!res || !res.ok) {
                  state.firejailError = (res && res.error) || "Failed to stop jail.";
                  return;
                }
                state.firejailStatus = `Stopped "${name}".`;
              }
              await refreshFirejailJails(true);
            } else if (action === "delete") {
              if (state.firejailSource === "daemon") {
                state.firejailError = "Daemon does not expose profile deletion yet. Use Export/Import jails.json in Firejail settings to remove a saved profile.";
                return;
              }
              const nextList = readLocalFirejailJailsFallback().filter((j) => j.name !== name);
              saveLocalFirejailJailsFallback(nextList);
              state.firejailJails = nextList;
              state.firejailStatus = `Removed "${name}" from local storage.`;
              state.activeTab = "firejail";
            }
          } catch (err) {
            state.firejailError = (err && err.message) || `Jail action "${action}" failed.`;
          } finally {
            state.firejailBusy = false;
            if (state.open) render();
          }
        });
      });
    }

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
        dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.textEditorInput, J2W_EV_INPUT, {
          key: String(inp.dataset.colorKey || ""),
          length: inp.value.length,
        });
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
        dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.selectChange, J2W_EV_CLICK, {
          key: String(btn.dataset.radioGroup || ""),
          value: String(btn.dataset.radioValue || ""),
        });
        render();
      });
    });

    rootEl.querySelectorAll("[data-seg-key]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.segKey;
        const val = btn.dataset.segVal;
        if (key === "theme") {
          applyTheme(val);
          dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.themePick, J2W_EV_CLICK, {
            theme: String(val || ""),
          });
        } else {
          state[key] = val;
          if (key === "queuedMessages") {
            state.queuedMessageBehavior = normalizeQueueBehavior(val);
          }
          if (key === "contrast") applyTypographyPrefsToDocument();
          if (key === "browserTabs" || key === "sidebarPosition") applyLayoutPrefsToDocument();
          dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.selectChange, J2W_EV_CLICK, {
            key: String(key || ""),
            value: String(val || ""),
          });
        }
        emit(Number(btn.dataset.eventId), val);
        render();
      });
    });

    rootEl.querySelectorAll("[data-switch]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.switch;
        const shouldRestoreFocus = typeof document !== "undefined" && document.activeElement === btn;
        state[key] = !state[key];
        if (key === "showBrowserTabBar" || key === "sidebarVisible" || key === "moveActiveSessionFirstOnType") {
          applyLayoutPrefsToDocument();
        } else if (key === "glass") {
          applyTheme(state.theme);
          applyWallpaperToDocument(state.wallpaper);
        } else if (key === "festiveSnow" || key === "festiveFrost" || key === "festiveChristmasHat") {
          applyFestiveEffectsToDocument(true);
        }
        if (key === "syncEverything") {
          const next = Boolean(state.syncEverything);
          for (const cat of SYNC_CATEGORIES_META) state[cat.stateKey] = next;
          const syncPayload = persistSyncSettings();
          postSyncSettingsToDaemon(syncPayload);
        } else if (btn.dataset.syncCategory) {
          state.syncEverything = SYNC_CATEGORIES_META.every((cat) => Boolean(state[cat.stateKey]));
          const syncPayload = persistSyncSettings();
          postSyncSettingsToDaemon(syncPayload);
        } else if (key === "accountsHidePii") {
          const syncPayload = persistSyncSettings();
          postSyncSettingsToDaemon(syncPayload);
        }
        const evId = Number(btn.dataset.eventId);
        if (Number.isFinite(evId)) emit(evId, String(state[key]));
        dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.toggleSwitch, J2W_EV_CLICK, {
          key: String(key || ""),
          value: Boolean(state[key]),
        });
        render();
        if (shouldRestoreFocus) {
          const nextBtn = rootEl.querySelector(`[data-switch="${key.replace(/"/g, '\\"')}"]`);
          if (nextBtn && typeof nextBtn.focus === "function") {
            try { nextBtn.focus({ preventScroll: true }); } catch {}
          }
        }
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
      idNameInp.addEventListener("input", () => {
        state.identityDisplayName = idNameInp.value;
        dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.textEditorInput, J2W_EV_INPUT, {
          key: "identityDisplayName",
          length: idNameInp.value.length,
        });
      });
    }
    const idBadgeInp = rootEl.querySelector("[data-identity-badge]");
    if (idBadgeInp) {
      idBadgeInp.addEventListener("input", () => {
        state.identityPlanBadge = idBadgeInp.value;
        dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.textEditorInput, J2W_EV_INPUT, {
          key: "identityPlanBadge",
          length: idBadgeInp.value.length,
        });
      });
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
        dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.toggleSwitch, J2W_EV_CLICK, {
          key: "identityMaskNative",
          value: Boolean(state.identityMaskNative),
        });
        render();
      });
    }
    rootEl.querySelectorAll("[data-identity-badge-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.identityPlanBadge = btn.dataset.identityBadgePreset || "";
        persistIdentityToDocument();
        render();
      });
    });

    /* Appearance panel controls */
    const colorsToggleBtn = rootEl.querySelector("[data-ap-colors-toggle]");
    if (colorsToggleBtn) {
      colorsToggleBtn.addEventListener("click", () => {
        const shouldRestoreFocus = typeof document !== "undefined" && document.activeElement === colorsToggleBtn;
        state.colorsExpanded = !state.colorsExpanded;
        render();
        if (shouldRestoreFocus) {
          const nextBtn = rootEl.querySelector("[data-ap-colors-toggle]");
          if (nextBtn && typeof nextBtn.focus === "function") {
            try { nextBtn.focus({ preventScroll: true }); } catch {}
          }
        }
      });
    }
    rootEl.querySelectorAll("[data-ap-tb-pos]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.showBrowserTabBar = true;
        state.browserTabs = btn.dataset.apTbPos === "bottom" ? "bottom" : "top";
        applyLayoutPrefsToDocument();
        emit(SETTINGS_EVENT_IDS.DARK_PRESET, state.browserTabs);
        dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.selectChange, J2W_EV_CLICK, {
          key: "browserTabs",
          value: state.browserTabs,
        });
        render();
      });
    });
    rootEl.querySelectorAll("[data-ap-sb-pos]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.sidebarVisible = true;
        state.sidebarPosition = btn.dataset.apSbPos === "right" ? "right" : "left";
        applyLayoutPrefsToDocument();
        emit(SETTINGS_EVENT_IDS.DARK_PRESET, state.sidebarPosition);
        dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.selectChange, J2W_EV_CLICK, {
          key: "sidebarPosition",
          value: state.sidebarPosition,
        });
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
        dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.themePick, J2W_EV_CLICK, {
          theme: CSG_DEFAULT_APPEARANCE.theme,
        });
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
        dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.themePick, J2W_EV_CLICK, {
          theme: String(name || ""),
        });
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
        dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.textEditorInput, J2W_EV_INPUT, {
          key: `colorHex:${role || ""}`,
          length: inp.value.length,
        });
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
        const mime = String(file.type || "").toLowerCase();
        if (VALID_WALLPAPER_VIDEO_MIME_RE.test(mime)) {
          if (file.size > MAX_WALLPAPER_VIDEO_BYTES) {
            showSettingsToast("Wallpaper video must be 16 MiB or smaller", "error");
            apBgFile.value = "";
            return;
          }
          state.bgCustomUrl = URL.createObjectURL(file);
          applyWallpaperToDocument("custom-wallpaper");
          emit(SETTINGS_EVENT_IDS.DARK_PRESET, "custom-wallpaper");
          render();
          return;
        }
        if (!VALID_WALLPAPER_IMAGE_MIME_RE.test(mime)) {
          showSettingsToast("Only PNG, JPEG, WebP, GIF, or MP4/WebM/OGG/MOV wallpapers are supported", "error");
          apBgFile.value = "";
          return;
        }
        if (file.size > MAX_WALLPAPER_IMAGE_BYTES) {
          showSettingsToast("Wallpaper image must be 5 MiB or smaller", "error");
          apBgFile.value = "";
          return;
        }
        const reader = new FileReader();
        reader.onload = () => {
          const safeDataUrl = typeof reader.result === "string"
            ? sanitizeBgCustomUrl(reader.result, { allowData: true, allowBlob: false })
            : "";
          if (!safeDataUrl) {
            showSettingsToast("Invalid wallpaper image data URL", "error");
            return;
          }
          state.bgCustomUrl = safeDataUrl;
          applyWallpaperToDocument("custom-wallpaper");
          emit(SETTINGS_EVENT_IDS.DARK_PRESET, "custom-wallpaper");
          render();
        };
        reader.readAsDataURL(file);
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
        const safeUrl = sanitizeBgCustomUrl(val, { allowData: false, allowBlob: false });
        if (!safeUrl) {
          showSettingsToast("Invalid wallpaper URL. Use https:, http:, or a relative /path.", "error");
          return;
        }
        state.bgCustomUrl = safeUrl;
        applyWallpaperToDocument("custom-wallpaper");
        emit(SETTINGS_EVENT_IDS.DARK_PRESET, "custom-wallpaper");
        dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.textEditorInput, J2W_EV_INPUT, {
          key: "bgCustomUrl",
          length: safeUrl.length,
        });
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
          dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.themePick, J2W_EV_CLICK, {
            theme: String(sel.value || ""),
          });
          render();
        } else {
          state[sel.dataset.selectKey] = sel.value;
          if (sel.dataset.selectKey === "font" || sel.dataset.selectKey === "fontSize" || sel.dataset.selectKey === "language") {
            applyTypographyPrefsToDocument();
          }
          if (sel.dataset.selectKey === "darkPreset") {
            const presetMap = {
              "T-Mobile Card": "tmobile-card",
              "Christmas": "christmas",
              "Default Dark": "stock-dark",
              "Midnight": "midnight",
              "Catppuccin Mocha": "catppuccin-mocha",
              "Tokyo Night": "tokyo-night",
            };
            if (presetMap[sel.value]) {
              applyTheme(presetMap[sel.value]);
              dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.themePick, J2W_EV_CLICK, {
                theme: presetMap[sel.value],
              });
              render();
            }
          }
        }
        emit(Number(sel.dataset.eventId), sel.value);
        dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.selectChange, J2W_EV_CLICK, {
          key: String(sel.dataset.selectKey || ""),
          value: String(sel.value || ""),
        });
      });
    });

    const darkAdvBtn = rootEl.querySelector("[data-dark-advanced-toggle]");
    if (darkAdvBtn) {
      darkAdvBtn.addEventListener("click", () => {
        state.darkThemeAdvancedOpen = !state.darkThemeAdvancedOpen;
        render();
      });
    }

    const showAllProjBtn = rootEl.querySelector("#csg-proj-show-all");
    if (showAllProjBtn && !showAllProjBtn.dataset.csgBound) {
      showAllProjBtn.dataset.csgBound = "1";
      showAllProjBtn.addEventListener("click", () => {
        state.projectsExpanded = !state.projectsExpanded;
        render();
      });
    }

    const showAllJailsBtn = rootEl.querySelector("#csg-jails-show-all");
    if (showAllJailsBtn && !showAllJailsBtn.dataset.csgBound) {
      showAllJailsBtn.dataset.csgBound = "1";
      showAllJailsBtn.addEventListener("click", () => {
        state.jailsExpanded = !state.jailsExpanded;
        render();
      });
    }

    rootEl.querySelectorAll('[data-action="settings-add-project"]').forEach((addProjSettingsBtn) => {
      if (addProjSettingsBtn.dataset.csgBound) return;
      addProjSettingsBtn.dataset.csgBound = "1";
      addProjSettingsBtn.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        closeModal();
        window.setTimeout(() => {
          document.querySelector('[data-testid="sidebar-add-project-button"]')?.click();
        }, 0);
      });
    });

    rootEl.querySelectorAll('[data-action="settings-add-jail"]').forEach((addJailSettingsBtn) => {
      if (addJailSettingsBtn.dataset.csgBound) return;
      addJailSettingsBtn.dataset.csgBound = "1";
      addJailSettingsBtn.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        state.activeTab = "jail:__new__";
        state.selectedProject = "";
        state.permSubview = "";
        state.browserSubview = "";
        state.firejailError = "";
        state.firejailStatus = "";
        const onMobile = isMobileViewport();
        if (onMobile) state.mobileView = "detail";
        dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.paneSwitch, J2W_EV_CLICK, { pane: "jail:__new__" });
        render();
        if (onMobile) {
          const nextScroller = rootEl.querySelector("#csg-settings-content");
          if (nextScroller) nextScroller.scrollTop = 0;
        }
      });
    });

    rootEl.querySelectorAll("[data-search-jump]").forEach((item) => {
      if (item.dataset.csgBound) return;
      item.dataset.csgBound = "1";
      const jump = () => {
        const slug = item.dataset.searchJump;
        if (slug) {
          state.activeTab = slug;
          state.selectedProject = "";
          state.permSubview = "";
          state.browserSubview = "";
          state.searchQuery = "";
          const onMobile = isMobileViewport();
          if (onMobile) state.mobileView = "detail";
          dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.paneSwitch, J2W_EV_CLICK, { pane: slug });
          render();
          if (onMobile) {
            const nextScroller = rootEl.querySelector("#csg-settings-content");
            if (nextScroller) nextScroller.scrollTop = 0;
          }
        }
      };
      item.addEventListener("click", jump);
      item.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          jump();
          return;
        }
        const listEl = rootEl.querySelector("#csg-settings-search-results");
        const items = listEl ? Array.from(listEl.querySelectorAll("[data-search-jump]")) : [];
        const idx = items.indexOf(item);
        if (idx === -1 || !items.length) return;
        if (ev.key === "ArrowDown") {
          ev.preventDefault();
          ev.stopPropagation();
          items[(idx + 1) % items.length].focus();
        } else if (ev.key === "ArrowUp") {
          ev.preventDefault();
          ev.stopPropagation();
          if (idx === 0) {
            const sInput = rootEl.querySelector('[data-role="settings-search-input"]');
            if (sInput) sInput.focus();
            else items[items.length - 1].focus();
          } else {
            items[idx - 1].focus();
          }
        } else if (ev.key === "Home") {
          ev.preventDefault();
          ev.stopPropagation();
          items[0].focus();
        } else if (ev.key === "End") {
          ev.preventDefault();
          ev.stopPropagation();
          items[items.length - 1].focus();
        }
      });
    });

    rootEl.querySelectorAll("[data-open-subpane]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const slug = btn.dataset.openSubpane;
        if (slug) {
          state.activeTab = normalizeTabSlug(slug) || slug;
          state.selectedProject = "";
          const onMobile = isMobileViewport();
          if (onMobile) state.mobileView = "detail";
          dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.paneSwitch, J2W_EV_CLICK, { pane: state.activeTab });
          render();
          if (onMobile) {
            const nextScroller = rootEl.querySelector("#csg-settings-content");
            if (nextScroller) nextScroller.scrollTop = 0;
          }
        }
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
      if (btn.dataset.csgProjBound) return;
      btn.dataset.csgProjBound = "1";
      btn.addEventListener("click", () => {
        const slug = String(btn.dataset.projectRow || "").trim();
        if (!slug) return;
        state.selectedProject = slug;
        state.activeTab = `project:${slug}`;
        state.permSubview = "";
        state.browserSubview = "";
        const onMobile = isMobileViewport();
        if (onMobile) state.mobileView = "detail";
        dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.paneSwitch, J2W_EV_CLICK, { pane: state.activeTab });
        render();
        if (onMobile) {
          const nextScroller = rootEl.querySelector("#csg-settings-content");
          if (nextScroller) nextScroller.scrollTop = 0;
        }
      });
    });

    rootEl.querySelectorAll("[data-unlink-device]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const devId = btn.dataset.unlinkDevice;
        state.syncedDevices = state.syncedDevices.filter((d) => d.id !== devId);
        persistSyncSettings();
        emit(SETTINGS_EVENT_IDS.SYNC_LEAVE, devId);
        render();
      });
    });

    /* Sync pane handlers */
    const syncSshTrigger = rootEl.querySelector("[data-sync-ssh-picker-trigger]");
    if (syncSshTrigger) {
      syncSshTrigger.addEventListener("click", (ev) => {
        ev.stopPropagation();
        state.syncSshMenuOpen = !state.syncSshMenuOpen;
        if (state.syncSshMenuOpen) refreshSyncRemoteTargets(true);
        render();
      });
    }
    rootEl.querySelectorAll("[data-sync-ssh-select]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const id = btn.dataset.syncSshSelect || "";
        state.syncSshMenuOpen = false;
        if (id === "__custom__") {
          state.syncCustomSshOpen = true;
          state.syncSelectedTargetId = "__custom__";
        } else {
          state.syncCustomSshOpen = false;
          state.syncSelectedTargetId = id;
          const chosen = (state.syncRemoteTargets || []).find((t) => t && t.id === id);
          if (chosen && chosen.host) {
            state.accountsSshHost = chosen.host;
            if (chosen.user) state.accountsSshUser = chosen.user;
            if (chosen.port) state.accountsSshPort = chosen.port;
            saveSshSyncPrefs({ host: chosen.host, selectedId: id });
          }
        }
        render();
      });
    });
    const syncToggleCustomSsh = rootEl.querySelector("[data-sync-toggle-custom-ssh]");
    if (syncToggleCustomSsh) {
      syncToggleCustomSsh.addEventListener("click", () => {
        state.syncCustomSshOpen = !state.syncCustomSshOpen;
        state.syncSshMenuOpen = false;
        render();
      });
    }
    rootEl.querySelectorAll("[data-sync-ssh-field]").forEach((inp) => {
      inp.addEventListener("input", () => {
        const f = inp.dataset.syncSshField;
        if (f === "host") state.accountsSshHost = inp.value;
        else if (f === "user") state.accountsSshUser = inp.value;
        else if (f === "port") state.accountsSshPort = inp.value;
        saveSshSyncPrefs({
          host: state.accountsSshHost,
          user: state.accountsSshUser,
          port: state.accountsSshPort,
        });
      });
    });
    const syncPullBtn = rootEl.querySelector("[data-sync-pull-accounts]");
    if (syncPullBtn) {
      syncPullBtn.addEventListener("click", async () => {
        if (state.syncPullBusy) return;
        const target = getSelectedSyncTarget();
        if (!target || (target.kind === "custom" && !String(target.host || "").trim())) {
          state.syncCustomSshOpen = true;
          state.syncPullFeedback = "Enter an SSH host before pulling accounts.";
          state.syncPullFeedbackKind = "error";
          render();
          return;
        }
        state.syncPullBusy = true;
        state.syncSshMenuOpen = false;
        state.syncPullFeedback = `Pulling accounts from ${formatTargetLabel(target)}...`;
        state.syncPullFeedbackKind = "info";
        render();
        const result = await pullAccountsFromTarget(target, {
          disableFetch: Boolean(opts.disableFetch),
          user: state.accountsSshUser,
          port: state.accountsSshPort,
        });
        state.syncPullBusy = false;
        state.accountsLastSynced = result.timestamp || new Date().toLocaleTimeString();
        state.accountsLastError = result.error || "";
        state.syncKeychainAccounts = Array.isArray(result.accounts) ? result.accounts : loadKeychainAccounts();
        const mergedProfiles = mergeImportedAccounts(
          Array.isArray(state.accountsProfiles) ? state.accountsProfiles : [],
          state.syncKeychainAccounts,
          result.sourceLabel
        );
        state.accountsProfiles = mergedProfiles.accounts;
        state.syncPullFeedback = result.message;
        state.syncPullFeedbackKind = result.ok ? "info" : "error";
        persistSyncSettings();
        fetchLiveUsage(true);
        showSettingsToast(result.message, result.ok ? "success" : "info");
        emit(SETTINGS_EVENT_IDS.TAB_SYNC, `pull-accounts:${target.id}`);
        render();
      });
    }
    clearSyncSshOutsideClick();
    if (state.syncSshMenuOpen && state.open && (state.activeTab === "sync" || state.activeTab === "sync_chain")) {
      if (typeof window !== "undefined" && window.CSGOverlayCoordinator && typeof window.CSGOverlayCoordinator.push === "function") {
        window.CSGOverlayCoordinator.push("sync-ssh-menu", () => {
          if (!state.syncSshMenuOpen) return;
          state.syncSshMenuOpen = false;
          clearSyncSshOutsideClick();
          if (state.open && (state.activeTab === "sync" || state.activeTab === "sync_chain")) render();
        });
      }
      syncSshOutsideClickHandler = (ev) => {
        if (!ev.target || !ev.target.closest || !ev.target.closest("[data-sync-ssh-picker]")) {
          state.syncSshMenuOpen = false;
          clearSyncSshOutsideClick();
          if (state.open && (state.activeTab === "sync" || state.activeTab === "sync_chain")) render();
        }
      };
      document.addEventListener("click", syncSshOutsideClickHandler, true);
    }

    rootEl.querySelectorAll("[data-sync-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextMode = btn.dataset.syncMode === "local" ? "local" : "server";
        state.accountsMode = nextMode;
        if (nextMode === "server") {
          state.syncChainActive = true;
          state.syncStatus = "Sync Chain Active";
          state.syncFeedback = "Switched to Server Sync mode.";
          state.syncFeedbackKind = "success";
          state.syncLeaveConfirmOpen = false;
        } else {
          state.syncStatus = "Local Only";
          state.syncFeedback = "Switched to Local Only mode. Local chats and settings stay preserved.";
          state.syncFeedbackKind = "info";
        }
        const syncPayload = persistSyncSettings();
        postSyncSettingsToDaemon(syncPayload);
        emit(nextMode === "server" ? SETTINGS_EVENT_IDS.SYNC_JOIN : SETTINGS_EVENT_IDS.SYNC_LEAVE, nextMode);
        render();
      });
    });
    const syncUrlInp = rootEl.querySelector("[data-sync-server-url]");
    if (syncUrlInp) {
      syncUrlInp.addEventListener("input", () => {
        state.syncServerUrl = syncUrlInp.value;
      });
      syncUrlInp.addEventListener("change", () => {
        state.syncServerUrl = syncUrlInp.value.trim();
        const syncPayload = persistSyncSettings();
        postSyncSettingsToDaemon(syncPayload);
      });
    }
    const syncNowBtn = rootEl.querySelector("[data-sync-now]");
    if (syncNowBtn) {
      syncNowBtn.addEventListener("click", async () => {
        if (state.syncBusy) return;
        state.syncBusy = true;
        state.syncLastError = "";
        state.syncFeedback = "";
        render();
        const nowLabel = new Date().toLocaleTimeString();
        let syncedRemote = false;
        if (typeof fetch === "function" && !opts.disableFetch) {
          const base = String(state.syncServerUrl || "").replace(/\/+$/, "");
          const url = base ? `${base}/v1/sync/health` : "/v1/sync/health";
          try {
            const resp = await fetch(url, { method: "GET", credentials: "include" });
            if (resp && resp.ok) syncedRemote = true;
          } catch {}
        }
        state.syncBusy = false;
        state.syncLastSynced = nowLabel;
        state.accountsLastSynced = nowLabel;
        if (syncedRemote) {
          state.syncChainActive = true;
          state.syncStatus = "Sync Chain Active";
          state.syncFeedback = "Sync completed with daemon.";
          state.syncFeedbackKind = "success";
          showSettingsToast("Sync completed", "success");
        } else {
          state.syncFeedback = "Sync daemon unreachable. Local state saved offline.";
          state.syncFeedbackKind = "info";
          showSettingsToast("Saved sync state locally (offline)", "info");
        }
        persistSyncSettings();
        emit(SETTINGS_EVENT_IDS.TAB_SYNC, "sync-now");
        render();
      });
    }
    const syncAddBtn = rootEl.querySelector("[data-sync-add-device]");
    if (syncAddBtn) {
      syncAddBtn.addEventListener("click", () => {
        openQrSyncModal("start");
        emit(SETTINGS_EVENT_IDS.SYNC_OPEN_QR, "add-device");
      });
    }
    rootEl.querySelectorAll("[data-sync-toggle-join]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.syncJoinOpen = !state.syncJoinOpen;
        state.syncJoinError = "";
        render();
      });
    });
    const syncJoinInp = rootEl.querySelector("[data-sync-join-input]");
    if (syncJoinInp) {
      syncJoinInp.addEventListener("input", () => {
        state.syncJoinDraft = syncJoinInp.value;
        state.syncJoinError = "";
      });
    }
    const syncJoinSubmit = rootEl.querySelector("[data-sync-join-submit]");
    if (syncJoinSubmit) {
      syncJoinSubmit.addEventListener("click", async () => {
        const parsed = parseInlineSyncCode(state.syncJoinDraft);
        if (!parsed.ok) {
          state.syncJoinError = parsed.error;
          render();
          return;
        }
        state.syncBusy = true;
        state.syncJoinError = "";
        render();
        let redeemedOnline = false;
        if (typeof fetch === "function" && !opts.disableFetch) {
          const reqBody = parsed.kind === "words" ? { words: parsed.words } : parsed.payload;
          try {
            let resp = await fetch("/api/sync/qr-redeem", {
              method: "POST",
              credentials: "include",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(reqBody),
            });
            if (!resp.ok && (resp.status === 404 || resp.status === 405 || resp.status === 502 || resp.status === 503)) {
              resp = await fetch("/v1/trust/qr-redeem", {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(reqBody),
              });
            }
            if (resp && resp.ok) redeemedOnline = true;
          } catch {}
        }
        if (parsed.kind === "words") {
          state.syncRecoveryWords = parsed.words.slice();
          state.syncQrSvg = buildInlineSyncQrSvg(state.syncRecoveryWords);
        }
        state.syncBusy = false;
        state.accountsMode = "server";
        state.syncChainActive = true;
        state.syncStatus = "Sync Chain Active";
        state.syncLastSynced = new Date().toLocaleTimeString();
        state.syncJoinOpen = false;
        state.syncJoinDraft = "";
        state.syncLeaveConfirmOpen = false;
        state.syncFeedback = redeemedOnline
          ? "Joined sync chain and linked this device."
          : "Sync code accepted locally. Will complete handshake when daemon is online.";
        state.syncFeedbackKind = "success";
        if (!Array.isArray(state.syncedDevices) || !state.syncedDevices.some((d) => d && d.isThisDevice)) {
          state.syncedDevices = [detectThisDeviceEntry(), ...(Array.isArray(state.syncedDevices) ? state.syncedDevices : [])];
        }
        persistSyncSettings();
        showSettingsToast(state.syncFeedback, "success");
        emit(SETTINGS_EVENT_IDS.SYNC_JOIN, "inline-code");
        render();
      });
    }
    rootEl.querySelectorAll("[data-sync-remove-device]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const devId = btn.dataset.syncRemoveDevice;
        state.syncedDevices = state.syncedDevices.filter((d) => d.id !== devId || d.isThisDevice);
        persistSyncSettings();
        showSettingsToast("Removed device from sync chain", "info");
        emit(SETTINGS_EVENT_IDS.SYNC_LEAVE, devId);
        render();
      });
    });
    rootEl.querySelectorAll("[data-sync-toggle-code]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        state.syncCodeVisible = !state.syncCodeVisible;
        if (state.syncCodeVisible) {
          const hadWords = Array.isArray(state.syncRecoveryWords) && state.syncRecoveryWords.length === 25;
          ensureSyncWordsSync(false);
          render();
          if (!hadWords && (await mintSyncWordsFromDaemon(true, false))) render();
        } else {
          render();
        }
      });
    });
    const syncCopyBtn = rootEl.querySelector("[data-sync-copy-phrase]");
    if (syncCopyBtn) {
      syncCopyBtn.addEventListener("click", () => {
        const phrase = Array.isArray(state.syncRecoveryWords) ? state.syncRecoveryWords.join(" ") : "";
        if (phrase && typeof navigator !== "undefined" && navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
          navigator.clipboard.writeText(phrase).catch(() => {});
        }
        state.syncFeedback = phrase ? "Copied 25-word recovery phrase." : "No recovery phrase to copy.";
        state.syncFeedbackKind = phrase ? "success" : "info";
        showSettingsToast(state.syncFeedback, phrase ? "success" : "info");
        render();
      });
    }
    rootEl.querySelectorAll("[data-sync-word-copy]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const word = btn.dataset.syncWordCopy || "";
        if (word && typeof navigator !== "undefined" && navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
          navigator.clipboard.writeText(word).catch(() => {});
        }
        showSettingsToast(`Copied word "${word}"`, "info");
      });
    });
    const syncRegenBtn = rootEl.querySelector("[data-sync-regenerate-phrase]");
    if (syncRegenBtn) {
      syncRegenBtn.addEventListener("click", async () => {
        await mintSyncWordsFromDaemon(true);
        state.syncFeedback = "Generated a fresh 25-word recovery phrase.";
        state.syncFeedbackKind = "success";
        showSettingsToast(state.syncFeedback, "success");
        render();
      });
    }
    rootEl.querySelectorAll("[data-sync-open-qr-modal]").forEach((btn) => {
      btn.addEventListener("click", () => {
        openQrSyncModal("show");
        emit(SETTINGS_EVENT_IDS.SYNC_OPEN_QR, "show");
      });
    });
    const syncLeaveOpenBtn = rootEl.querySelector("[data-sync-leave-open]");
    if (syncLeaveOpenBtn) {
      syncLeaveOpenBtn.addEventListener("click", () => {
        state.syncLeaveConfirmOpen = true;
        render();
      });
    }
    const syncLeaveCancelBtn = rootEl.querySelector("[data-sync-leave-cancel]");
    if (syncLeaveCancelBtn) {
      syncLeaveCancelBtn.addEventListener("click", () => {
        state.syncLeaveConfirmOpen = false;
        render();
      });
    }
    const syncLeaveConfirmBtn = rootEl.querySelector("[data-sync-leave-confirm]");
    if (syncLeaveConfirmBtn) {
      syncLeaveConfirmBtn.addEventListener("click", () => {
        state.accountsMode = "local";
        state.syncChainActive = false;
        state.syncStatus = "Local Only";
        state.syncLeaveConfirmOpen = false;
        state.syncCodeVisible = false;
        state.syncJoinOpen = false;
        state.syncedDevices = state.syncedDevices.filter((d) => d && d.isThisDevice);
        if (state.syncedDevices.length === 0) state.syncedDevices = [detectThisDeviceEntry()];
        state.syncFeedback = "Left sync chain. Local chats and settings were preserved.";
        state.syncFeedbackKind = "info";
        const syncPayload = persistSyncSettings();
        postSyncSettingsToDaemon(syncPayload);
        showSettingsToast(state.syncFeedback, "info");
        emit(SETTINGS_EVENT_IDS.SYNC_LEAVE, "leave-chain");
        render();
      });
    }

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
      if (btn.dataset.csgBtnBound) return;
      btn.dataset.csgBtnBound = "1";
      btn.addEventListener("click", () => {
        const evId = Number(btn.dataset.btnEvent);
        if (evId === SETTINGS_EVENT_IDS.SYNC_OPEN_QR) {
          openQrSyncModal(btn.dataset.syncAction || "start");
        } else if (evId === SETTINGS_EVENT_IDS.ENV_CONNECT_DEVBOX) {
          if (typeof window !== "undefined") {
            window.dispatchEvent(new CustomEvent("csg:open-remote-hub", { detail: { host: state.accountsSshHost || "" } }));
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
          } else if (typeof fetch === "function" && !opts.disableFetch) {
            const modelsApiBase = (
              (typeof window !== "undefined" && typeof window.__CSG_API_BASE__ === "string" && window.__CSG_API_BASE__.trim()) ||
              (typeof window !== "undefined" && window.__APP_CONFIG__ && typeof window.__APP_CONFIG__.apiBase === "string" && window.__APP_CONFIG__.apiBase.trim()) ||
              ""
            ).replace(/\/+$/, "");
            const modelsUrl = `${modelsApiBase}/api/models`;
            fetch(modelsUrl, { credentials: "include" })
              .then((r) => (r.ok ? r.json() : null))
              .then((data) => {
                const list = Array.isArray(data) ? data : (data && Array.isArray(data.models) ? data.models : []);
                const names = list.map((m) => (typeof m === "string" ? m : (m.displayName || m.name || m.id || ""))).filter(Boolean);
                if (names.length > 0) {
                  state.availableModels = names;
                  showSettingsToast(`Detected ${names.length} model(s)`, "success");
                  render();
                } else {
                  showSettingsToast("No additional custom models detected", "info");
                }
              })
              .catch(() => showSettingsToast("Unable to query /api/models", "error"));
          }
        } else if (evId === SETTINGS_EVENT_IDS.ACCOUNT_FOOTER) {
          state.activeTab = "account";
          state.selectedProject = "";
          const onMobile = isMobileViewport();
          if (onMobile) state.mobileView = "detail";
          dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.paneSwitch, J2W_EV_CLICK, { pane: "account" });
          render();
          if (onMobile) {
            const nextScroller = rootEl.querySelector("#csg-settings-content");
            if (nextScroller) nextScroller.scrollTop = 0;
          }
        } else if (evId === SETTINGS_EVENT_IDS.FEEDBACK) {
          state.activeTab = "feedback";
          state.selectedProject = "";
          state.feedbackStatus = "";
          state.feedbackStatusKind = "";
          const onMobile = isMobileViewport();
          if (onMobile) state.mobileView = "detail";
          dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.paneSwitch, J2W_EV_CLICK, { pane: "feedback" });
          render();
          if (onMobile) {
            const nextScroller = rootEl.querySelector("#csg-settings-content");
            if (nextScroller) nextScroller.scrollTop = 0;
          }
        } else if (evId === SETTINGS_EVENT_IDS.ACCOUNT_SWITCHER) {
          if (typeof opts.onOpenAccountSwitcher === "function") {
            opts.onOpenAccountSwitcher({ ...state });
          } else {
            state.activeTab = "accounts";
            dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.paneSwitch, J2W_EV_CLICK, { pane: "accounts" });
            render();
          }
        } else if (evId === SETTINGS_EVENT_IDS.PERM_TOOLS) {
          state.permSubview = "tools";
          render();
        } else if (evId === SETTINGS_EVENT_IDS.PERM_OUTSIDE_SANDBOX) {
          state.permSubview = "outside_sandbox";
          render();
        } else if (evId === SETTINGS_EVENT_IDS.PERM_NETWORK) {
          state.permSubview = "network";
          render();
        } else if (evId === SETTINGS_EVENT_IDS.PERM_BROWSER_RULES) {
          state.permSubview = "browser_rules";
          render();
        } else if (evId === SETTINGS_EVENT_IDS.BROWSER_RULES) {
          state.browserSubview = "rules";
          render();
        } else if (evId === SETTINGS_EVENT_IDS.CONV_BREAKDOWN) {
          const cid = btn.dataset.ctrlId || "conv_rules";
          state.convExpandedBreakdowns[cid] = !state.convExpandedBreakdowns[cid];
          render();
        } else if (evId === SETTINGS_EVENT_IDS.ACCOUNT_SIGN_OUT) {
          if (typeof fetch === "function" && !opts.disableFetch) {
            fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" }).catch(() => {});
          }
          if (typeof window !== "undefined") {
            window.dispatchEvent(new CustomEvent("csg:sign-out"));
          }
          showSettingsToast("Signed out", "info");
        }
        emit(evId);
      });
    });

    /* Permissions & Browser subview editors */
    const permBackBtn = rootEl.querySelector("[data-perm-back]");
    if (permBackBtn) {
      permBackBtn.addEventListener("click", () => {
        state.permSubview = "";
        render();
      });
    }
    rootEl.querySelectorAll("[data-perm-tool-mode]").forEach((sel) => {
      sel.addEventListener("change", () => {
        const tp = state.toolPermissions.find((x) => x.id === sel.dataset.permToolMode);
        if (tp) {
          tp.mode = sel.value;
          emit(SETTINGS_EVENT_IDS.PERM_TOOLS, `${tp.id}:${tp.mode}`);
          dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.selectChange, J2W_EV_CLICK, {
            key: `permTool:${tp.id}`,
            value: String(tp.mode || ""),
          });
        }
      });
    });
    const netRuleInp = rootEl.querySelector("[data-net-rule-input]");
    if (netRuleInp) {
      netRuleInp.addEventListener("input", () => {
        state.newNetworkPattern = netRuleInp.value;
        dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.textEditorInput, J2W_EV_INPUT, {
          key: "newNetworkPattern",
          length: netRuleInp.value.length,
        });
      });
    }
    const netRuleAct = rootEl.querySelector("[data-net-rule-action]");
    if (netRuleAct) {
      netRuleAct.addEventListener("change", () => {
        state.newNetworkAction = netRuleAct.value;
        dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.selectChange, J2W_EV_CLICK, {
          key: "newNetworkAction",
          value: String(netRuleAct.value || ""),
        });
      });
    }
    const netRuleAdd = rootEl.querySelector("[data-net-rule-add]");
    if (netRuleAdd) {
      netRuleAdd.addEventListener("click", () => {
        const pat = String(state.newNetworkPattern || "").trim();
        if (!pat) return;
        state.networkRules.push({ id: `nr-${Date.now()}`, pattern: pat, action: state.newNetworkAction || "Allow" });
        state.newNetworkPattern = "";
        emit(SETTINGS_EVENT_IDS.PERM_NETWORK, pat);
        render();
      });
    }
    rootEl.querySelectorAll("[data-net-rule-del]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.networkRules = state.networkRules.filter((r) => r.id !== btn.dataset.netRuleDel);
        emit(SETTINGS_EVENT_IDS.PERM_NETWORK, "delete");
        render();
      });
    });

    const outCmdInp = rootEl.querySelector("[data-outside-cmd-input]");
    if (outCmdInp) {
      outCmdInp.addEventListener("input", () => {
        state.newOutsideSandboxCmd = outCmdInp.value;
      });
    }
    const outCmdAdd = rootEl.querySelector("[data-outside-cmd-add]");
    if (outCmdAdd) {
      outCmdAdd.addEventListener("click", () => {
        const cmd = String(state.newOutsideSandboxCmd || "").trim();
        if (!cmd) return;
        if (!Array.isArray(state.outsideSandboxCommands)) state.outsideSandboxCommands = [];
        state.outsideSandboxCommands.push({ id: `oc-${Date.now()}`, command: cmd });
        state.newOutsideSandboxCmd = "";
        emit(SETTINGS_EVENT_IDS.PERM_OUTSIDE_SANDBOX, cmd);
        render();
      });
    }
    rootEl.querySelectorAll("[data-outside-cmd-del]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.outsideSandboxCommands = (state.outsideSandboxCommands || []).filter((c) => c.id !== btn.dataset.outsideCmdDel);
        emit(SETTINGS_EVENT_IDS.PERM_OUTSIDE_SANDBOX, "delete");
        render();
      });
    });

    const browserBackBtn = rootEl.querySelector("[data-browser-back]");
    if (browserBackBtn) {
      browserBackBtn.addEventListener("click", () => {
        state.browserSubview = "";
        render();
      });
    }
    const brRuleInp = rootEl.querySelector("[data-browser-rule-input]");
    if (brRuleInp) {
      brRuleInp.addEventListener("input", () => {
        state.newBrowserPattern = brRuleInp.value;
        dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.textEditorInput, J2W_EV_INPUT, {
          key: "newBrowserPattern",
          length: brRuleInp.value.length,
        });
      });
    }
    const brRuleAct = rootEl.querySelector("[data-browser-rule-action]");
    if (brRuleAct) {
      brRuleAct.addEventListener("change", () => {
        state.newBrowserAction = brRuleAct.value;
        dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.selectChange, J2W_EV_CLICK, {
          key: "newBrowserAction",
          value: String(brRuleAct.value || ""),
        });
      });
    }
    const brRuleAdd = rootEl.querySelector("[data-browser-rule-add]");
    if (brRuleAdd) {
      brRuleAdd.addEventListener("click", () => {
        const pat = String(state.newBrowserPattern || "").trim();
        if (!pat) return;
        state.browserRules.push({ id: `br-${Date.now()}`, pattern: pat, action: state.newBrowserAction || "Allow" });
        state.newBrowserPattern = "";
        emit(SETTINGS_EVENT_IDS.BROWSER_RULES, pat);
        render();
      });
    }
    rootEl.querySelectorAll("[data-browser-rule-del]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.browserRules = state.browserRules.filter((r) => r.id !== btn.dataset.browserRuleDel);
        emit(SETTINGS_EVENT_IDS.BROWSER_RULES, "delete");
        render();
      });
    });

    /* Interactive Keyboard Shortcuts rebind/add/remove/reset */
    const getShortcutBindings = (scId) => {
      if (Object.prototype.hasOwnProperty.call(state.shortcutOverrides, scId)) {
        return Array.isArray(state.shortcutOverrides[scId]) ? state.shortcutOverrides[scId].map((b) => [...b]) : [];
      }
      const scPane = SETTINGS_PANES.find((p) => p.slug === "keyboard_shortcuts");
      for (const g of (scPane ? scPane.groups : [])) {
        const hit = (g.controls || []).find((c) => c.id === scId);
        if (hit) {
          const arr = [];
          if (Array.isArray(hit.keys) && hit.keys.length > 0) arr.push([...hit.keys]);
          if (Array.isArray(hit.altKeys)) {
            for (const ak of hit.altKeys) {
              if (Array.isArray(ak) && ak.length > 0) arr.push([...ak]);
            }
          }
          return arr;
        }
      }
      return [];
    };
    rootEl.querySelectorAll("[data-sc-rebind]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextId = btn.dataset.scRebind;
        const nextIdx = Number(btn.dataset.scIdx) || 0;
        if (state.recordingShortcutId === nextId && state.recordingShortcutIdx === nextIdx) {
          state.recordingShortcutId = "";
          state.recordingShortcutIdx = -1;
        } else {
          state.recordingShortcutId = nextId;
          state.recordingShortcutIdx = nextIdx;
        }
        render();
      });
    });
    rootEl.querySelectorAll("[data-sc-add]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const scId = btn.dataset.scAdd;
        const cur = getShortcutBindings(scId);
        state.recordingShortcutId = scId;
        state.recordingShortcutIdx = cur.length;
        render();
      });
    });
    rootEl.querySelectorAll("[data-sc-remove]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const scId = btn.dataset.scRemove;
        const idx = Number(btn.dataset.scIdx);
        const cur = getShortcutBindings(scId);
        if (idx >= 0 && idx < cur.length) cur.splice(idx, 1);
        state.shortcutOverrides[scId] = cur;
        state.recordingShortcutId = "";
        state.recordingShortcutIdx = -1;
        emit(SETTINGS_EVENT_IDS.TAB_SHORTCUTS, `remove:${scId}`);
        render();
      });
    });
    rootEl.querySelectorAll("[data-sc-reset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        delete state.shortcutOverrides[btn.dataset.scReset];
        state.recordingShortcutId = "";
        state.recordingShortcutIdx = -1;
        emit(SETTINGS_EVENT_IDS.TAB_SHORTCUTS, `reset:${btn.dataset.scReset}`);
        render();
      });
    });
    const scResetAll = rootEl.querySelector("[data-sc-reset-all]");
    if (scResetAll) {
      scResetAll.addEventListener("click", () => {
        state.shortcutOverrides = {};
        state.recordingShortcutId = "";
        state.recordingShortcutIdx = -1;
        emit(SETTINGS_EVENT_IDS.TAB_SHORTCUTS, "reset-all");
        render();
      });
    }

    /* Feedback form handlers */
    rootEl.querySelectorAll("[data-fb-type]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.feedbackType = btn.dataset.fbType || "Bug Report";
        render();
      });
    });
    const fbDesc = rootEl.querySelector("[data-fb-desc]");
    if (fbDesc) {
      fbDesc.addEventListener("input", () => {
        state.feedbackDescription = fbDesc.value;
        dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.textEditorInput, J2W_EV_INPUT, {
          key: "feedbackDescription",
          length: fbDesc.value.length,
        });
      });
    }
    const fbSteps = rootEl.querySelector("[data-fb-steps]");
    if (fbSteps) {
      fbSteps.addEventListener("input", () => {
        state.feedbackSteps = fbSteps.value;
        dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.textEditorInput, J2W_EV_INPUT, {
          key: "feedbackSteps",
          length: fbSteps.value.length,
        });
      });
    }
    const fbDiag = rootEl.querySelector("[data-fb-diag]");
    if (fbDiag) {
      fbDiag.addEventListener("change", () => {
        state.feedbackIncludeDiag = Boolean(fbDiag.checked);
        dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.toggleSwitch, J2W_EV_CLICK, {
          key: "feedbackIncludeDiag",
          value: state.feedbackIncludeDiag,
        });
      });
    }
    const fbFileBtn = rootEl.querySelector("[data-fb-file-btn]");
    const fbFile = rootEl.querySelector("[data-fb-file]");
    if (fbFileBtn && fbFile) {
      fbFileBtn.addEventListener("click", () => fbFile.click());
      fbFile.addEventListener("change", () => {
        state.feedbackAttachmentName = fbFile.files && fbFile.files[0] ? fbFile.files[0].name : "";
        render();
      });
    }
    const fbFileClear = rootEl.querySelector("[data-fb-file-clear]");
    if (fbFileClear) {
      fbFileClear.addEventListener("click", () => {
        state.feedbackAttachmentName = "";
        if (fbFile) fbFile.value = "";
        render();
      });
    }
    const fbSubmit = rootEl.querySelector("[data-fb-submit]");
    if (fbSubmit) {
      fbSubmit.addEventListener("click", async () => {
        if (state.feedbackSubmitting) return;
        if (!String(state.feedbackDescription || "").trim()) {
          state.feedbackStatus = "Please enter a description before submitting.";
          state.feedbackStatusKind = "error";
          showSettingsToast("Please enter a description before submitting", "error");
          render();
          return;
        }
        state.feedbackSubmitting = true;
        state.feedbackStatus = "";
        state.feedbackStatusKind = "";
        render();
        try {
          if (typeof fetch === "function" && !opts.disableFetch) {
            await fetch("/api/feedback", {
              method: "POST",
              credentials: "same-origin",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                type: state.feedbackType,
                description: state.feedbackDescription,
                steps: state.feedbackSteps,
                includeDiagnostics: state.feedbackIncludeDiag,
              }),
            }).catch(() => {});
          }
          state.feedbackDescription = "";
          state.feedbackSteps = "";
          state.feedbackAttachmentName = "";
          state.feedbackStatus = "Feedback submitted. Thank you.";
          state.feedbackStatusKind = "status";
          showSettingsToast("Feedback submitted - thank you!", "success");
        } finally {
          state.feedbackSubmitting = false;
          render();
        }
      });
    }

    /* Models injected cards handlers */
    rootEl.querySelectorAll("[data-persona-model]").forEach((sel) => {
      sel.addEventListener("change", () => {
        state.personaModels[sel.dataset.personaModel] = sel.value;
        emit(SETTINGS_EVENT_IDS.MODEL_ORCHESTRATOR, `${sel.dataset.personaModel}:${sel.value}`);
        dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.selectChange, J2W_EV_CLICK, {
          key: `personaModel:${sel.dataset.personaModel || ""}`,
          value: String(sel.value || ""),
        });
      });
    });
    const modelsSpInp = rootEl.querySelector("[data-models-sp-input]");
    if (modelsSpInp) {
      modelsSpInp.addEventListener("input", () => {
        state.modelsNewPromptLine = modelsSpInp.value;
        dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.textEditorInput, J2W_EV_INPUT, {
          key: "modelsNewPromptLine",
          length: modelsSpInp.value.length,
        });
      });
    }
    rootEl.querySelectorAll("[data-models-sp-remove]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.modelsSpRemove);
        if (Number.isInteger(idx) && idx >= 0 && idx < state.modelsSysPromptLines.length) {
          state.modelsSysPromptLines.splice(idx, 1);
          state.promptsAppend = state.modelsSysPromptLines.join("\n");
          emit(SETTINGS_EVENT_IDS.TAB_MODELS, "sp-remove");
          saveLivePrompts();
          render();
        }
      });
    });
    rootEl.querySelectorAll("[data-models-sp-action]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const act = btn.dataset.modelsSpAction;
        if (act === "add") {
          const line = String(state.modelsNewPromptLine || "").trim();
          if (line) {
            state.modelsSysPromptLines.push(line);
            state.modelsNewPromptLine = "";
            state.promptsAppend = state.modelsSysPromptLines.join("\n");
            emit(SETTINGS_EVENT_IDS.TAB_MODELS, "sp-add");
            saveLivePrompts();
            render();
          }
        } else if (act === "clear") {
          state.modelsSysPromptLines = [];
          state.promptsAppend = "";
          emit(SETTINGS_EVENT_IDS.TAB_MODELS, "sp-clear");
          saveLivePrompts();
          render();
        } else if (act === "reset") {
          emit(SETTINGS_EVENT_IDS.TAB_MODELS, "sp-reset");
          resetLivePrompts(null);
        } else if (act === "refresh") {
          fetchLivePrompts(true);
          showSettingsToast("Refreshed system prompts", "info");
        }
      });
    });

    /* Mod Manager handlers */
    const modsSearch = rootEl.querySelector("[data-mods-search]");
    if (modsSearch) {
      modsSearch.addEventListener("input", () => {
        state.modsQuery = modsSearch.value;
        const pos = modsSearch.selectionStart;
        render();
        const next = rootEl.querySelector("[data-mods-search]");
        if (next) {
          next.focus();
          if (typeof pos === "number") next.setSelectionRange(pos, pos);
        }
      });
    }
    rootEl.querySelectorAll("[data-mod-toggle]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.modToggle;
        state.modsState[id] = !state.modsState[id];
        persistModsState();
        emit(SETTINGS_EVENT_IDS.MODS_TOGGLE, `${id}:${state.modsState[id]}`);
        dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.toggleSwitch, J2W_EV_CLICK, {
          key: `mod:${id || ""}`,
          value: Boolean(state.modsState[id]),
        });
        render();
      });
    });
    rootEl.querySelectorAll("[data-mods-bulk]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const act = btn.dataset.modsBulk;
        for (const m of SETTINGS_MOD_DEFINITIONS) {
          state.modsState[m.id] = act === "enable" ? true : act === "disable" ? false : Boolean(m.defaultEnabled);
        }
        persistModsState();
        emit(SETTINGS_EVENT_IDS.MODS_TOGGLE, act);
        render();
      });
    });

    /* Account Manager handlers */
    syncAccountsAddOverlay();
    const acctRefreshBtn = rootEl.querySelector("[data-acct-refresh]");
    if (acctRefreshBtn) {
      acctRefreshBtn.addEventListener("click", () => {
        if (state.accountsRefreshing) return;
        state.accountsRefreshing = true;
        render();
        Promise.resolve(fetchLiveUsage(true)).finally(() => {
          state.accountsRefreshing = false;
          showSettingsToast("Refreshed accounts", "info");
          render();
        });
      });
    }
    const resolveOAuthApiBase = () => {
      const fromOpts = opts && typeof opts.apiBase === "string" ? opts.apiBase.trim() : "";
      const fromWin = typeof window !== "undefined" && typeof window.__CSG_API_BASE__ === "string" ? window.__CSG_API_BASE__.trim() : "";
      const fromCfg = typeof window !== "undefined" && window.__APP_CONFIG__ && typeof window.__APP_CONFIG__.apiBase === "string" ? window.__APP_CONFIG__.apiBase.trim() : "";
      const chosen = fromOpts || fromWin || fromCfg || "";
      if (chosen) return chosen.replace(/\/+$/, "");
      if (typeof window !== "undefined" && window.location && /^(localhost|127\.0\.0\.1|\[::1\])$/i.test(window.location.hostname || "")) {
        return "";
      }
      return "https://api.kali.best";
    };

    const resolveOAuthWispUrl = () => {
      try {
        if (typeof window !== "undefined" && typeof window.__CSG_WISP_URL__ === "string" && window.__CSG_WISP_URL__.trim()) {
          return window.__CSG_WISP_URL__.trim();
        }
        if (typeof window !== "undefined" && window.localStorage) {
          const ov = window.localStorage.getItem("csg.relay.override");
          if (ov && ov.trim()) return ov.trim();
        }
      } catch {}
      return "https://wisp.baby/wisp/";
    };

    const setAddStatus = (msg, isErr = false) => {
      state.accountsAddStatus = String(msg || "")
        .replace(/^Error invoking remote method '[^']+':\s*(?:Error:\s*)?/i, "")
        .replace(/^Error:\s*/i, "")
        .trim();
      state.accountsAddStatusError = Boolean(isErr);
      render();
    };

    const addAccountProfileToState = (profile) => {
      const id = String(profile.id || `${profile.provider || "acct"}-${Date.now()}`);
      const email = String(profile.email || profile.label || id).trim();
      const label = String(profile.label || email).trim();
      const provider = String(profile.provider || "antigravity").trim().toLowerCase();
      const existingIdx = state.accountsProfiles.findIndex((p) => p && (p.id === id || (p.provider === provider && p.email === email)));
      const entry = {
        id,
        email,
        nickname: String(profile.nickname || ""),
        label,
        provider,
        plan: String(profile.plan || ""),
        inPool: true,
        active: false,
        state: "ready",
        avatarUrl: String(profile.avatarUrl || ""),
      };
      if (existingIdx >= 0) {
        state.accountsProfiles[existingIdx] = { ...state.accountsProfiles[existingIdx], ...entry };
      } else {
        state.accountsProfiles.push(entry);
      }
      if (!opts.disablePersist) savePersistedSettings(state);
    };

    const generateOAuthPkcePair = async () => {
      const bytes = new Uint8Array(32);
      if (typeof crypto !== "undefined" && crypto.getRandomValues) {
        crypto.getRandomValues(bytes);
      } else {
        for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
      }
      const b64url = (arr) =>
        btoa(String.fromCharCode.apply(null, Array.from(arr)))
          .replace(/\+/g, "-")
          .replace(/\//g, "_")
          .replace(/=+$/, "");
      const codeVerifier = b64url(bytes);
      let codeChallenge = codeVerifier;
      let codeChallengeMethod = "plain";
      if (typeof crypto !== "undefined" && crypto.subtle && typeof TextEncoder !== "undefined") {
        const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(codeVerifier));
        codeChallenge = b64url(new Uint8Array(digest));
        codeChallengeMethod = "S256";
      }
      const stateBytes = new Uint8Array(16);
      if (typeof crypto !== "undefined" && crypto.getRandomValues) crypto.getRandomValues(stateBytes);
      return { codeVerifier, codeChallenge, codeChallengeMethod, oauthState: b64url(stateBytes) };
    };

    const oauthTransportFetch = async (path, { method = "POST", body = undefined } = {}) => {
      const apiBase = resolveOAuthApiBase();
      const wispUrl = resolveOAuthWispUrl();
      const headers = { "Content-Type": "application/json", "X-CSG-Wisp-Url": wispUrl };
      const reqInit = {
        method,
        credentials: "include",
        headers,
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      };
      const stompFetch =
        typeof window !== "undefined" && typeof window.__CSG_STOMP_FETCH__ === "function"
          ? window.__CSG_STOMP_FETCH__
          : typeof window !== "undefined" && window.CSGStomp && typeof window.CSGStomp.stompFetch === "function"
            ? window.CSGStomp.stompFetch
            : null;
      const targets = [`${apiBase}${path}`];
      if (apiBase !== "https://api.kali.best") targets.push(`https://api.kali.best${path}`);
      let lastErr = null;
      for (const url of targets) {
        try {
          const resp = await fetch(url, reqInit);
          const data = await resp.json().catch(() => ({}));
          if (resp.ok) return data;
          lastErr = new Error(data?.error || data?.message || `HTTP ${resp.status}`);
        } catch (err) {
          lastErr = err;
          if (stompFetch) {
            try {
              const sResp = await stompFetch(url, { ...reqInit, wispUrl });
              const sData = await sResp.json().catch(() => ({}));
              if (sResp.ok) return sData;
              lastErr = new Error(sData?.error || sData?.message || `STOMP HTTP ${sResp.status}`);
            } catch (sErr) {
              lastErr = sErr;
            }
          }
        }
      }
      throw lastErr || new Error("Unable to reach OAuth endpoint.");
    };

    const openOAuthPopup = (authUrl, name = "csg_oauth") => {
      try {
        const openExt =
          typeof window !== "undefined" && window.agyAccountBridge && typeof window.agyAccountBridge.openExternal === "function"
            ? window.agyAccountBridge.openExternal
            : typeof window !== "undefined" && window.electronNative && typeof window.electronNative.openExternal === "function"
              ? window.electronNative.openExternal
              : null;
        if (openExt) {
          void Promise.resolve(openExt(authUrl)).catch(() => {
            try { window.open(authUrl, name, "width=520,height=700"); } catch {}
          });
        } else if (typeof window !== "undefined" && typeof window.open === "function") {
          window.open(authUrl, name, "width=520,height=700");
        }
      } catch {}
    };

    const startOAuthPkceFlow = async (provider, legacyStartPath, legacyPollPath, label) => {
      stopAccountsOAuthPolls();
      state.accountsAddBusy = true;
      setAddStatus(`Opening ${label} sign-in...`);
      try {
        const pkce = await generateOAuthPkcePair();
        const redirectUri = typeof window !== "undefined" && window.location ? `${window.location.origin}/oauth/callback` : "";
        let started = null;
        try {
          started = await oauthTransportFetch("/api/accounts/oauth/start", {
            method: "POST",
            body: {
              provider,
              redirectUri,
              state: pkce.oauthState,
              codeChallenge: pkce.codeChallenge,
              codeChallengeMethod: pkce.codeChallengeMethod,
              wispUrl: resolveOAuthWispUrl(),
            },
          });
        } catch {
          if (legacyStartPath) {
            started = await oauthTransportFetch(legacyStartPath, { method: "POST" });
          } else {
            throw new Error(`Could not start ${label} OAuth sign-in.`);
          }
        }
        const authUrl = String(started?.authUrl || started?.url || started?.verificationUriComplete || started?.verificationUri || "");
        if (!authUrl) throw new Error(started?.error || `Could not start ${label} OAuth sign-in.`);
        state.accountsAddGoogleSessionId = String(started.sessionId || pkce.oauthState);
        state.accountsAddGoogleUrl = authUrl;
        state.accountsAddBusy = false;
        setAddStatus(`Finish signing in with ${label} in your browser. If the redirect cannot reach this host, paste the callback URL below.`);
        openOAuthPopup(authUrl, `csg_oauth_${provider}`);

        if (typeof window !== "undefined") {
          oauthMessageHandler = async (ev) => {
            const msg = ev && ev.data && typeof ev.data === "object" ? ev.data : null;
            if (!msg || (msg.type !== "csg:oauth-callback" && msg.type !== "oauth-callback")) return;
            if (msg.state && msg.state !== pkce.oauthState && msg.state !== state.accountsAddGoogleSessionId) return;
            try {
              const done = await oauthTransportFetch("/_agy/providers/google/accounts/login-complete", {
                method: "POST",
                body: { sessionId: state.accountsAddGoogleSessionId, callbackUrl: msg.url || msg.callbackUrl || "", code: msg.code || "", codeVerifier: pkce.codeVerifier },
              });
              addAccountProfileToState({
                id: done?.id || `${provider}-${Date.now()}`,
                email: done?.email || label,
                label: done?.label || done?.email || label,
                provider,
                plan: done?.plan || "",
              });
              resetAccountsAddState();
              showSettingsToast(`Connected ${label}`, "success");
              render();
            } catch (cbErr) {
              setAddStatus(String(cbErr?.message || cbErr), true);
            }
          };
          window.addEventListener("message", oauthMessageHandler);
        }

        if (legacyPollPath) {
          const startedAt = Date.now();
          oauthPollTimer = setInterval(async () => {
            if (!state.accountsAddGoogleSessionId || Date.now() - startedAt > 10 * 60_000) {
              stopAccountsOAuthPolls();
              return;
            }
            try {
              const polled = await oauthTransportFetch(legacyPollPath, {
                method: "POST",
                body: { sessionId: state.accountsAddGoogleSessionId },
              });
              if (polled?.status === "complete") {
                addAccountProfileToState({
                  id: polled.id || `${provider}-${Date.now()}`,
                  email: polled.email || label,
                  label: polled.label || polled.email || label,
                  provider,
                  plan: polled.plan || "",
                });
                resetAccountsAddState();
                showSettingsToast(`Connected ${label}`, "success");
                void fetchLiveUsage(true);
                render();
              } else if (polled?.status === "error") {
                stopAccountsOAuthPolls();
                setAddStatus(polled.error || `${label} sign-in failed.`, true);
              }
            } catch {}
          }, 1500);
        }
      } catch (err) {
        state.accountsAddBusy = false;
        setAddStatus(String(err?.message || err), true);
      }
    };

    const startDeviceLoginFlow = async (kind, startPath, statusPath, cancelPath, body, label) => {
      stopAccountsOAuthPolls();
      state.accountsAddBusy = true;
      setAddStatus(`Starting ${label} sign-in...`);
      try {
        let st = null;
        try {
          st = await oauthTransportFetch(startPath, { method: "POST", body });
        } catch {
          st = await oauthTransportFetch("/api/accounts/oauth/start", {
            method: "POST",
            body: { provider: kind, ...(body || {}), wispUrl: resolveOAuthWispUrl() },
          });
        }
        const userCode = String(st?.userCode || "").trim();
        const verifyUrl = String(st?.verificationUriComplete || st?.verificationUri || st?.authUrl || "").trim();
        if (!userCode && !verifyUrl) throw new Error(st?.error || `Did not receive a sign-in URL or code for ${label}.`);
        state.accountsAddDeviceFlow = { kind, label, userCode, verifyUrl, statusPath, cancelPath };
        state.accountsAddBusy = false;
        setAddStatus(userCode ? `Approve ${label} sign-in in the browser with the code above.` : `Complete ${label} sign-in in the browser.`);
        if (verifyUrl) openOAuthPopup(verifyUrl, `csg_oauth_${kind}`);
        const startedAt = Date.now();
        oauthDevicePollTimer = setInterval(async () => {
          if (!state.accountsAddDeviceFlow || Date.now() - startedAt > 10 * 60_000) {
            stopAccountsOAuthPolls();
            return;
          }
          try {
            const polled = await oauthTransportFetch(statusPath, { method: "POST" });
            if (polled?.status === "complete" || polled?.connected) {
              addAccountProfileToState({
                id: polled.id || `${kind}-${Date.now()}`,
                email: polled.email || label,
                label: polled.label || polled.email || label,
                provider: kind,
                plan: polled.plan || "",
              });
              resetAccountsAddState();
              showSettingsToast(`Connected ${label}`, "success");
              void fetchLiveUsage(true);
              render();
            } else if (polled?.status === "error" || polled?.status === "expired" || polled?.status === "cancelled") {
              stopAccountsOAuthPolls();
              state.accountsAddDeviceFlow = null;
              setAddStatus(polled?.error || `${label} sign-in cancelled.`, polled?.status === "error");
            }
          } catch {}
        }, 2000);
      } catch (err) {
        state.accountsAddBusy = false;
        setAddStatus(`${label} sign-in failed: ${String(err?.message || err)}`, true);
      }
    };

    const acctAddBtn = rootEl.querySelector("[data-acct-add]");
    if (acctAddBtn) {
      acctAddBtn.addEventListener("click", () => {
        if (typeof window !== "undefined" && typeof window.openAddAccountModal === "function") {
          window.openAddAccountModal();
          return;
        }
        if (state.accountsAddOpen) {
          resetAccountsAddState();
        } else {
          state.accountsAddOpen = true;
          state.accountsAddPanel = "";
          state.accountsAddStatus = "";
          state.accountsAddStatusError = false;
        }
        emit(SETTINGS_EVENT_IDS.TAB_ACCOUNTS, "add");
        render();
      });
    }
    rootEl.querySelectorAll("[data-acct-add-cancel]").forEach((btn) => {
      btn.addEventListener("click", () => {
        resetAccountsAddState();
        render();
      });
    });
    rootEl.querySelectorAll("[data-oauth-sub-cancel]").forEach((btn) => {
      btn.addEventListener("click", () => {
        stopAccountsOAuthPolls();
        state.accountsAddPanel = "";
        state.accountsAddGoogleUrl = "";
        state.accountsAddGoogleSessionId = "";
        state.accountsAddDeviceFlow = null;
        setAddStatus("");
      });
    });
    rootEl.querySelectorAll("[data-oauth-provider]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const provider = String(btn.dataset.oauthProvider || "");
        if (provider === "gemini") {
          if (typeof window !== "undefined" && window.agyAccountBridge && typeof window.agyAccountBridge.signInAntigravityGoogle === "function") {
            state.accountsAddBusy = true;
            setAddStatus("Opening Gemini sign-in...");
            try {
              await window.agyAccountBridge.signInAntigravityGoogle();
              resetAccountsAddState();
              void fetchLiveUsage(true);
              render();
            } catch (err) {
              state.accountsAddBusy = false;
              setAddStatus(String(err?.message || err), true);
            }
            return;
          }
          state.accountsAddPanel = "gemini";
          await startOAuthPkceFlow(
            "gemini",
            "/_agy/providers/google/accounts/login-start",
            "/_agy/providers/google/accounts/login-poll",
            "Gemini"
          );
          return;
        }
        if (provider === "puter") {
          state.accountsAddBusy = true;
          setAddStatus("Opening Puter sign-in...");
          try {
            const puterApi =
              (typeof window !== "undefined" && window.CSGPuterProvider) ||
              (typeof window !== "undefined" && typeof window.csgEnsurePuter === "function" ? await window.csgEnsurePuter() : null);
            if (puterApi && typeof puterApi.signIn === "function") {
              const user = await puterApi.signIn();
              const rawName = String(user?.username || user?.name || user?.email || "Puter User").trim();
              const email = String(user?.email || `${rawName}@puter`).trim();
              const acct = {
                id: `puter:${String(user?.uuid || user?.id || rawName)}`,
                email,
                label: rawName,
                displayName: rawName,
                provider: "puter",
                plan: "Puter",
                planTier: "Puter",
                inPool: true,
              };
              try { window.localStorage.setItem("csg.puter.account.v1", JSON.stringify(user || acct)); } catch {}
              try { window.dispatchEvent(new CustomEvent("csg:account-changed", { detail: { provider: "puter", account: user || acct } })); } catch {}
              addAccountProfileToState(acct);
              resetAccountsAddState();
              showSettingsToast(`Connected Puter (${rawName})`, "success");
              render();
              return;
            }
            await startOAuthPkceFlow("puter", "", "", "Puter");
          } catch (err) {
            state.accountsAddBusy = false;
            setAddStatus(`Puter sign-in failed: ${String(err?.message || err)}`, true);
          }
          return;
        }
        const nextPanel = state.accountsAddPanel === provider ? "" : provider;
        stopAccountsOAuthPolls();
        state.accountsAddPanel = nextPanel;
        state.accountsAddDeviceFlow = null;
        setAddStatus("");
      });
    });
    const mmRegionSel = rootEl.querySelector("[data-oauth-mm-region]");
    if (mmRegionSel) {
      mmRegionSel.addEventListener("change", () => {
        state.accountsAddMmRegion = mmRegionSel.value === "cn" ? "cn" : "en";
      });
    }
    const gCompleteBtn = rootEl.querySelector("[data-oauth-google-complete]");
    if (gCompleteBtn) {
      gCompleteBtn.addEventListener("click", async () => {
        const cbInp = rootEl.querySelector("[data-oauth-google-cb]");
        const callbackUrl = cbInp ? String(cbInp.value || "").trim() : "";
        if (!callbackUrl) return;
        gCompleteBtn.disabled = true;
        setAddStatus("Completing Google sign-in...");
        try {
          const res = await oauthTransportFetch("/_agy/providers/google/accounts/login-complete", {
            method: "POST",
            body: { sessionId: state.accountsAddGoogleSessionId, callbackUrl },
          });
          addAccountProfileToState({
            id: res?.id || `gemini-${Date.now()}`,
            email: res?.email || "Gemini Account",
            label: res?.label || res?.email || "Gemini Account",
            provider: "antigravity",
            plan: res?.plan || "",
          });
          resetAccountsAddState();
          showSettingsToast("Connected Gemini account", "success");
          void fetchLiveUsage(true);
          render();
        } catch (err) {
          gCompleteBtn.disabled = false;
          setAddStatus(String(err?.message || err), true);
        }
      });
    }
    rootEl.querySelectorAll("[data-oauth-browser-start]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const kind = String(btn.dataset.oauthBrowserStart || "");
        const headless = btn.dataset.headless === "1";
        if (kind === "aistudio") {
          await startOAuthPkceFlow(
            "aistudio",
            "/_agy/providers/aistudio/accounts/login-start",
            "/_agy/providers/aistudio/accounts/login-poll",
            "AI Studio"
          );
          return;
        }
        if (kind === "opencode") {
          await startOAuthPkceFlow(
            "opencode",
            "/_agy/providers/opencode/accounts/login-start",
            "/_agy/providers/opencode/accounts/login-poll",
            "OpenCode"
          );
          return;
        }
        const label = kind === "chatgpt" ? "ChatGPT Web" : "Gemini Web";
        state.accountsAddBusy = true;
        setAddStatus(headless ? `Starting headless ${label} session...` : `Opening visible browser window for ${label}...`);
        try {
          const res = await oauthTransportFetch(`/_agy/providers/${kind}/accounts/login-start`, {
            method: "POST",
            body: { headless, wispUrl: resolveOAuthWispUrl() },
          });
          state.accountsAddBusy = false;
          setAddStatus(String(res?.instructions || res?.message || `Sign in to ${label} in the browser window.`));
          if (res?.authUrl) openOAuthPopup(res.authUrl, `csg_oauth_${kind}`);
        } catch (err) {
          state.accountsAddBusy = false;
          setAddStatus(String(err?.message || err), true);
        }
      });
    });
    rootEl.querySelectorAll("[data-oauth-import]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const kind = String(btn.dataset.oauthImport || "");
        const pathMap = {
          claude: "/_agy/providers/claude/accounts/import",
          geminiweb: "/_agy/providers/geminiweb/accounts/import-session",
          chatgpt: "/_agy/providers/chatgpt/accounts/import-session",
          "chatgpt-cos": "/_agy/providers/chatgpt/accounts/sync-cos",
          opencode: "/_agy/providers/opencode/accounts/import",
          freebuff: "/_agy/providers/freebuff/accounts/import",
        };
        const prov = kind === "chatgpt-cos" ? "chatgpt" : kind;
        const label = acctProviderLabel(prov);
        setAddStatus(`Importing ${label} credentials...`);
        try {
          const res = await oauthTransportFetch(pathMap[kind] || `/_agy/providers/${prov}/accounts/import`, { method: "POST" });
          addAccountProfileToState({
            id: res?.id || `${prov}-${Date.now()}`,
            email: res?.email || label,
            label: res?.label || res?.email || label,
            provider: prov,
            plan: res?.plan || "",
          });
          resetAccountsAddState();
          showSettingsToast(`Imported ${label}`, "success");
          void fetchLiveUsage(true);
          render();
        } catch (err) {
          setAddStatus(`${label} import failed: ${String(err?.message || err)}`, true);
        }
      });
    });
    rootEl.querySelectorAll("[data-oauth-key-save]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const prov = String(btn.dataset.oauthKeySave || "");
        const lblEl = rootEl.querySelector(`[data-oauth-key-label="${prov}"]`);
        const valEl = rootEl.querySelector(`[data-oauth-key-value="${prov}"]`);
        const label = (lblEl ? String(lblEl.value || "").trim() : "") || acctProviderLabel(prov);
        const apiKey = valEl ? String(valEl.value || "").trim() : "";
        if (!apiKey) {
          setAddStatus(`Paste a ${acctProviderLabel(prov)} key or token first.`, true);
          return;
        }
        const keyPathMap = {
          claude: "/_agy/providers/claude/accounts/add-key",
          aistudio: "/_agy/providers/aistudio/accounts/add-key",
          chatgpt: "/_agy/providers/chatgpt/accounts/add-token",
          opencode: "/_agy/providers/opencode/accounts/add-key",
          freebuff: "/_agy/providers/freebuff/accounts/add-key",
          minimax: "/_agy/persona/minimax/accounts/add-key",
          tokenmaxxing: "/_agy/tokenmaxxing/accounts/add-key",
        };
        btn.disabled = true;
        setAddStatus(`Saving ${acctProviderLabel(prov)} credentials...`);
        let savedRemote = false;
        try {
          await oauthTransportFetch(keyPathMap[prov] || "/api/accounts/oauth/key", {
            method: "POST",
            body: { provider: prov, label, apiKey, token: apiKey, region: state.accountsAddMmRegion || "en" },
          });
          savedRemote = true;
        } catch {}
        addAccountProfileToState({
          id: `${prov}-${Date.now()}`,
          email: label,
          nickname: label,
          label,
          provider: prov,
          plan: savedRemote ? "API Key" : "Local Key",
        });
        if (!savedRemote) {
          try {
            window.localStorage.setItem(`csg.provider.key.${prov}`, JSON.stringify({ label, token: apiKey, region: state.accountsAddMmRegion || "en", savedAt: Date.now() }));
          } catch {}
        }
        resetAccountsAddState();
        showSettingsToast(`Added ${label}`, "success");
        emit(SETTINGS_EVENT_IDS.TAB_ACCOUNTS, `add:${prov}`);
        render();
      });
    });
    rootEl.querySelectorAll("[data-oauth-device-start]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const kind = String(btn.dataset.oauthDeviceStart || "");
        if (kind === "tokenmaxxing") {
          await startDeviceLoginFlow(
            "tokenmaxxing",
            "/_agy/tokenmaxxing/login/start",
            "/_agy/tokenmaxxing/login/status",
            "/_agy/tokenmaxxing/login/cancel",
            { wispUrl: resolveOAuthWispUrl() },
            "Tokenmaxxing"
          );
        } else {
          await startDeviceLoginFlow(
            "minimax",
            "/_agy/persona/minimax/login/start",
            "/_agy/persona/minimax/login/status",
            "/_agy/persona/minimax/login/cancel",
            { region: state.accountsAddMmRegion || "en", wispUrl: resolveOAuthWispUrl() },
            "MiniMax"
          );
        }
      });
    });
    const devCopyBtn = rootEl.querySelector("[data-oauth-device-copy]");
    if (devCopyBtn && state.accountsAddDeviceFlow && state.accountsAddDeviceFlow.userCode) {
      devCopyBtn.addEventListener("click", () => {
        try {
          navigator.clipboard.writeText(state.accountsAddDeviceFlow.userCode);
          devCopyBtn.textContent = "Copied";
          setTimeout(() => { devCopyBtn.textContent = "Copy Code"; }, 1200);
        } catch {}
      });
    }
    const devCancelBtn = rootEl.querySelector("[data-oauth-device-cancel]");
    if (devCancelBtn) {
      devCancelBtn.addEventListener("click", async () => {
        const flow = state.accountsAddDeviceFlow;
        stopAccountsOAuthPolls();
        state.accountsAddDeviceFlow = null;
        if (flow && flow.cancelPath) {
          oauthTransportFetch(flow.cancelPath, { method: "POST" }).catch(() => {});
        }
        setAddStatus("");
      });
    }
    const acctHidePii = rootEl.querySelector("[data-acct-hide-pii]");
    if (acctHidePii) {
      acctHidePii.addEventListener("change", () => {
        state.accountsHidePii = Boolean(acctHidePii.checked);
        persistSyncSettings();
        emit(SETTINGS_EVENT_IDS.ACCOUNT_HIDE_PII, state.accountsHidePii ? "1" : "0");
        render();
      });
    }
    const acctAutoSw = rootEl.querySelector("[data-acct-autoswitch]");
    if (acctAutoSw) {
      acctAutoSw.addEventListener("change", () => {
        state.accountsAutoSwitch = Boolean(acctAutoSw.checked);
        if (!opts.disablePersist) savePersistedSettings(state);
        if (window.agyAccountBridge && typeof window.agyAccountBridge.setAutoSwitch === "function") {
          Promise.resolve(window.agyAccountBridge.setAutoSwitch(state.accountsAutoSwitch)).catch(() => {});
        }
        emit(SETTINGS_EVENT_IDS.TAB_ACCOUNTS, `autoswitch:${state.accountsAutoSwitch}`);
        render();
      });
    }
    rootEl.querySelectorAll("[data-acct-switch-wrap]").forEach((el) => {
      el.addEventListener("click", (ev) => ev.stopPropagation());
    });
    rootEl.querySelectorAll("[data-acct-pool-toggle]").forEach((chk) => {
      chk.addEventListener("click", (ev) => ev.stopPropagation());
      chk.addEventListener("change", () => {
        const id = chk.dataset.acctPoolToggle;
        const next = Boolean(chk.checked);
        if (!state.accountsOverrides) state.accountsOverrides = {};
        state.accountsOverrides[id] = {
          ...(state.accountsOverrides[id] || {}),
          inPool: next,
          suspended: next ? false : (state.accountsOverrides[id] && state.accountsOverrides[id].suspended),
          active: next ? (state.accountsOverrides[id] && state.accountsOverrides[id].active) : false,
        };
        if (!opts.disablePersist) savePersistedSettings(state);
        const bridge = window.agyAccountBridge;
        if (bridge) {
          if (next && typeof bridge.enableProfile === "function") {
            Promise.resolve(bridge.enableProfile(id)).catch(() => {});
          } else if (!next && typeof bridge.disableProfile === "function") {
            Promise.resolve(bridge.disableProfile(id)).catch(() => {});
          }
        }
        emit(SETTINGS_EVENT_IDS.TAB_ACCOUNTS, `pool:${id}:${next}`);
        render();
      });
    });
    rootEl.querySelectorAll("[data-acct-row-refresh]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        if (btn.disabled) return;
        btn.disabled = true;
        btn.classList.add("is-spinning");
        const row = btn.closest(".agy-acct-row");
        if (row) row.setAttribute("data-refreshing", "true");
        Promise.resolve(fetchLiveUsage(true)).finally(() => {
          btn.classList.remove("is-spinning");
          btn.disabled = false;
          if (row) row.removeAttribute("data-refreshing");
          render();
        });
      });
    });
    rootEl.querySelectorAll("[data-acct-rename]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        state.accountsEditingId = btn.dataset.acctRename || "";
        render();
        const inp = rootEl.querySelector("[data-acct-nick-input]");
        if (inp) {
          inp.focus();
          if (typeof inp.select === "function") inp.select();
        }
      });
    });
    rootEl.querySelectorAll("[data-acct-email]").forEach((el) => {
      el.addEventListener("dblclick", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        state.accountsEditingId = el.dataset.acctEmail || "";
        render();
        const inp = rootEl.querySelector("[data-acct-nick-input]");
        if (inp) {
          inp.focus();
          if (typeof inp.select === "function") inp.select();
        }
      });
    });
    const nickInp = rootEl.querySelector("[data-acct-nick-input]");
    if (nickInp) {
      let done = false;
      const commitNick = () => {
        if (done) return;
        done = true;
        const id = nickInp.dataset.acctNickInput || "";
        const val = String(nickInp.value || "").trim().slice(0, 64);
        if (!state.accountsNicknames) state.accountsNicknames = {};
        state.accountsNicknames[id] = val;
        state.accountsEditingId = "";
        if (!opts.disablePersist) savePersistedSettings(state);
        if (window.agyAccountBridge && typeof window.agyAccountBridge.setNickname === "function") {
          Promise.resolve(window.agyAccountBridge.setNickname(id, val)).catch(() => {});
        }
        render();
      };
      nickInp.addEventListener("click", (ev) => ev.stopPropagation());
      nickInp.addEventListener("keydown", (ev) => {
        ev.stopPropagation();
        if (ev.key === "Enter") {
          ev.preventDefault();
          commitNick();
        } else if (ev.key === "Escape") {
          ev.preventDefault();
          done = true;
          state.accountsEditingId = "";
          render();
        }
      });
      nickInp.addEventListener("blur", commitNick);
    }
    rootEl.querySelectorAll("[data-acct-remove]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        const id = btn.dataset.acctRemove;
        if (!(state.accountsRemovedIds instanceof Set)) state.accountsRemovedIds = new Set();
        state.accountsRemovedIds.add(id);
        state.accountsProfiles = state.accountsProfiles.filter((p) => p.id !== id);
        if (!opts.disablePersist) savePersistedSettings(state);
        if (window.agyAccountBridge && typeof window.agyAccountBridge.removeProfile === "function") {
          Promise.resolve(window.agyAccountBridge.removeProfile(id)).catch(() => {});
        }
        emit(SETTINGS_EVENT_IDS.TAB_ACCOUNTS, `remove:${id}`);
        render();
      });
    });
    rootEl.querySelectorAll("#agy-settings-accounts-view .agy-acct-row[data-clickable='true']").forEach((row) => {
      row.addEventListener("click", () => {
        if (row.dataset.editing === "true") return;
        const id = row.dataset.profile || "";
        if (!id) return;
        state.accountsActiveId = id;
        if (!opts.disablePersist) savePersistedSettings(state);
        if (window.agyAccountBridge && typeof window.agyAccountBridge.switchProfile === "function") {
          Promise.resolve(window.agyAccountBridge.switchProfile(id)).catch(() => {});
        }
        emit(SETTINGS_EVENT_IDS.ACCOUNT_SET_PRIMARY, id);
        render();
      });
    });

    /* Multi-Monitor handlers */
    rootEl.querySelectorAll("[data-mm-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.mmWorkflowMode = btn.dataset.mmMode || "active_inactive";
        emit(SETTINGS_EVENT_IDS.MM_TOGGLE, state.mmWorkflowMode);
        render();
      });
    });
    rootEl.querySelectorAll("[data-mm-monitor]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.mmActiveMonitor = btn.dataset.mmMonitor || "Monitor 1";
        emit(SETTINGS_EVENT_IDS.MM_TOGGLE, state.mmActiveMonitor);
        render();
      });
    });
    rootEl.querySelectorAll("[data-mm-action]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const act = btn.dataset.mmAction;
        if (act === "swap") {
          state.mmActiveMonitor = state.mmActiveMonitor === "Monitor 1" ? "Monitor 2" : "Monitor 1";
          showSettingsToast(`Swapped active monitor to ${state.mmActiveMonitor}`, "info");
        } else if (act === "resnap") {
          showSettingsToast("Re-snapped windows to monitor bounds", "info");
        }
        emit(SETTINGS_EVENT_IDS.MM_TOGGLE, act);
        render();
      });
    });

    /* COS Settings handlers */
    rootEl.querySelectorAll("[data-cos-action]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const act = btn.dataset.cosAction;
        if (act === "toggle") {
          state.cosRunning = !state.cosRunning;
          showSettingsToast(state.cosRunning ? "COS daemon started" : "COS daemon stopped", "info");
        } else if (act === "restart") {
          state.cosRunning = true;
          showSettingsToast("COS daemon restarted", "success");
        }
        emit(SETTINGS_EVENT_IDS.COS_TOGGLE, act);
        render();
      });
    });
    const cosRootInp = rootEl.querySelector("[data-cos-root-input]");
    if (cosRootInp) {
      cosRootInp.addEventListener("input", () => {
        state.cosNewRoot = cosRootInp.value;
        dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.textEditorInput, J2W_EV_INPUT, {
          key: "cosNewRoot",
          length: cosRootInp.value.length,
        });
      });
    }
    const cosAddRoot = rootEl.querySelector("[data-cos-add-root]");
    if (cosAddRoot) {
      cosAddRoot.addEventListener("click", () => {
        const r = String(state.cosNewRoot || "").trim();
        if (!r) return;
        state.cosRoots.push(r);
        state.cosNewRoot = "";
        emit(SETTINGS_EVENT_IDS.COS_TOGGLE, `root-add:${r}`);
        render();
      });
    }
    rootEl.querySelectorAll("[data-cos-remove-root]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const i = Number(btn.dataset.cosRemoveRoot);
        if (i >= 0 && i < state.cosRoots.length) {
          state.cosRoots.splice(i, 1);
          emit(SETTINGS_EVENT_IDS.COS_TOGGLE, "root-remove");
          render();
        }
      });
    });
    rootEl.querySelectorAll("[data-cos-plugin-toggle]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const p = state.cosPlugins.find((x) => x.id === btn.dataset.cosPluginToggle);
        if (p) {
          p.enabled = !p.enabled;
          emit(SETTINGS_EVENT_IDS.COS_TOGGLE, `plugin:${p.id}:${p.enabled}`);
          dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.toggleSwitch, J2W_EV_CLICK, {
            key: `cosPlugin:${p.id}`,
            value: Boolean(p.enabled),
          });
          render();
        }
      });
    });

    const envInput = rootEl.querySelector("[data-hw-env-input]");
    if (envInput) {
      envInput.addEventListener("input", () => {
        state.holywispNewEnvName = envInput.value;
        dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.textEditorInput, J2W_EV_INPUT, {
          key: "holywispNewEnvName",
          length: envInput.value.length,
        });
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

    rootEl.querySelectorAll("[data-ci-field]").forEach((el) => {
      const evName = el.tagName === "SELECT" ? "change" : "input";
      el.addEventListener(evName, () => {
        const field = el.dataset.ciField;
        if (field === "persona") state.customInstructionsPersona = el.value;
        else if (field === "aboutYou") state.customInstructionsAboutYou = el.value;
        else if (field === "style") state.customInstructionsStyle = el.value;
      });
    });
    const ciSaveBtn = rootEl.querySelector("[data-ci-save]");
    if (ciSaveBtn) {
      ciSaveBtn.addEventListener("click", () => {
        if (!opts.disablePersist) savePersistedSettings(state);
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("csg:custom-instructions-changed", {
            detail: {
              persona: state.customInstructionsPersona || "default",
              aboutYou: state.customInstructionsAboutYou || "",
              style: state.customInstructionsStyle || "",
            },
          }));
        }
        showSettingsToast("Custom instructions saved", "success");
      });
    }

    const promptPresetSel = rootEl.querySelector("[data-prompt-preset]");
    if (promptPresetSel) {
      promptPresetSel.addEventListener("change", () => {
        state.promptsActivePreset = promptPresetSel.value;
        const preset = SETTINGS_PROMPT_PRESETS.find((p) => p.id === state.promptsActivePreset);
        if (preset && preset.id !== "custom" && Number.isFinite(Number(preset.default_section_mask))) {
          const mask = Number(preset.default_section_mask);
          state.promptsSections.forEach((sec, idx) => {
            sec.enabled = Boolean(mask & (1 << idx));
          });
        }
        dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.selectChange, J2W_EV_CLICK, {
          key: "promptsActivePreset",
          value: String(promptPresetSel.value || ""),
        });
        render();
      });
    }
    const promptResetPreset = rootEl.querySelector("[data-prompt-reset-preset]");
    if (promptResetPreset) {
      promptResetPreset.addEventListener("click", () => {
        resetLivePrompts(null, state.promptsActivePreset || "antigravity-gemini");
      });
    }
    const promptProvSel = rootEl.querySelector("[data-prompt-provider-select]");
    if (promptProvSel) {
      promptProvSel.addEventListener("change", () => {
        state.promptsProviderOverride = promptProvSel.value;
        dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.selectChange, J2W_EV_CLICK, {
          key: "promptsProviderOverride",
          value: String(promptProvSel.value || ""),
        });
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
        dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.textEditorInput, J2W_EV_INPUT, {
          key: `promptProvider:${state.promptsProviderOverride || ""}`,
          length: promptProvText.value.length,
        });
      });
    }
    rootEl.querySelectorAll("[data-prompt-sec-toggle]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const sid = btn.dataset.promptSecToggle;
        const sec = state.promptsSections.find((s) => s.id === sid);
        if (sec) {
          sec.enabled = !sec.enabled;
          dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.toggleSwitch, J2W_EV_CLICK, {
            key: `promptSec:${sid || ""}`,
            value: Boolean(sec.enabled),
          });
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
        dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.textEditorInput, J2W_EV_INPUT, {
          key: `promptSec:${sid || ""}`,
          length: ta.value.length,
        });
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
        dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.textEditorInput, J2W_EV_INPUT, {
          key: "promptsCustomOverride",
          length: promptCustomTa.value.length,
        });
      });
    }
    const promptAppendTa = rootEl.querySelector("[data-prompt-append]");
    if (promptAppendTa) {
      promptAppendTa.addEventListener("input", () => {
        state.promptsAppend = promptAppendTa.value;
        const cnt = rootEl.querySelector("[data-prompt-append-count]");
        if (cnt) cnt.textContent = formatCharTokenCount(promptAppendTa.value);
        syncPromptPreviewDom();
        dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.textEditorInput, J2W_EV_INPUT, {
          key: "promptsAppend",
          length: promptAppendTa.value.length,
        });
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
          dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.toggleSwitch, J2W_EV_CLICK, {
            key: `provider:${slug || ""}`,
            value: Boolean(prov.enabled),
          });
          render();
        }
      });
    });
    rootEl.querySelectorAll("[data-prov-url]").forEach((inp) => {
      inp.addEventListener("input", () => {
        const slug = inp.dataset.provUrl;
        const prov = state.providersList.find((p) => p.slug === slug);
        if (prov) prov.custom_base_url = inp.value;
        dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.textEditorInput, J2W_EV_INPUT, {
          key: `providerUrl:${slug || ""}`,
          length: inp.value.length,
        });
      });
    });
    rootEl.querySelectorAll("[data-prov-auth]").forEach((sel) => {
      sel.addEventListener("change", () => {
        const slug = sel.dataset.provAuth;
        const prov = state.providersList.find((p) => p.slug === slug);
        if (prov) prov.auth_mode = sel.value;
        dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.selectChange, J2W_EV_CLICK, {
          key: `providerAuth:${slug || ""}`,
          value: String(sel.value || ""),
        });
      });
    });
    rootEl.querySelectorAll("[data-prov-model]").forEach((el) => {
      const evName = el.tagName === "SELECT" ? "change" : "input";
      el.addEventListener(evName, () => {
        const slug = el.dataset.provModel;
        const prov = state.providersList.find((p) => p.slug === slug);
        if (prov) prov.default_model = el.value;
        if (el.tagName === "SELECT") {
          dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.selectChange, J2W_EV_CLICK, {
            key: `providerModel:${slug || ""}`,
            value: String(el.value || ""),
          });
        } else {
          dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.textEditorInput, J2W_EV_INPUT, {
            key: `providerModel:${slug || ""}`,
            length: el.value.length,
          });
        }
      });
    });
    rootEl.querySelectorAll("[data-prov-key]").forEach((inp) => {
      inp.addEventListener("input", () => {
        const slug = inp.dataset.provKey;
        state.providerDraftKeys[slug] = inp.value;
        dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.textEditorInput, J2W_EV_INPUT, {
          key: `providerKey:${slug || ""}`,
          length: inp.value.length,
        });
      });
    });
    rootEl.querySelectorAll("[data-prov-clear-key]").forEach((btn) => {
      btn.addEventListener("click", () => {
        saveProviderConfig(btn.dataset.provClearKey, { clear_credentials: true });
      });
    });
    rootEl.querySelectorAll("[data-prov-set-default]").forEach((btn) => {
      btn.addEventListener("click", () => {
        saveProviderConfig(btn.dataset.provSetDefault, { active_default: true });
      });
    });
    rootEl.querySelectorAll("[data-prov-reset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        resetProviderConfig(btn.dataset.provReset);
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
    if ((ev.ctrlKey || ev.metaKey) && !ev.shiftKey && !ev.altKey && ev.key === ",") {
      ev.preventDefault();
      ev.stopImmediatePropagation();
      openModal(null, { mobileView: "list" });
      return;
    }
    if (!state.open) return;
    if (state.recordingShortcutId) {
      ev.preventDefault();
      ev.stopPropagation();
      if (typeof ev.stopImmediatePropagation === "function") {
        ev.stopImmediatePropagation();
      }
      if (ev.key === "Escape" || ev.key === "Esc" || ev.code === "Escape" || ev.keyCode === 27) {
        state.recordingShortcutId = "";
        state.recordingShortcutIdx = -1;
        render();
        return;
      }
      const modOnly = ev.key === "Control" || ev.key === "Shift" || ev.key === "Alt" || ev.key === "Meta";
      if (modOnly) return;
      const combo = [];
      if (ev.ctrlKey) combo.push("Ctrl");
      if (ev.metaKey) combo.push("Meta");
      if (ev.altKey) combo.push("Alt");
      if (ev.shiftKey) combo.push("Shift");
      const keyLabel = ev.key.length === 1 ? ev.key.toUpperCase() : ev.key.replace(/^Arrow/, "");
      combo.push(keyLabel);
      const scId = state.recordingShortcutId;
      const idx = state.recordingShortcutIdx;
      const scPane = SETTINGS_PANES.find((p) => p.slug === "keyboard_shortcuts");
      let cur = [];
      if (Object.prototype.hasOwnProperty.call(state.shortcutOverrides, scId)) {
        cur = Array.isArray(state.shortcutOverrides[scId]) ? state.shortcutOverrides[scId].map((b) => [...b]) : [];
      } else {
        for (const g of (scPane ? scPane.groups : [])) {
          const hit = (g.controls || []).find((c) => c.id === scId);
          if (hit) {
            if (Array.isArray(hit.keys) && hit.keys.length > 0) cur.push([...hit.keys]);
            if (Array.isArray(hit.altKeys)) {
              for (const ak of hit.altKeys) {
                if (Array.isArray(ak) && ak.length > 0) cur.push([...ak]);
              }
            }
            break;
          }
        }
      }
      if (idx >= 0 && idx < cur.length) cur[idx] = combo;
      else cur.push(combo);
      state.shortcutOverrides[scId] = cur;
      state.recordingShortcutId = "";
      state.recordingShortcutIdx = -1;
      emit(SETTINGS_EVENT_IDS.TAB_SHORTCUTS, `rebind:${scId}:${combo.join("+")}`);
      render();
      return;
    }
    const isEsc = ev.key === "Escape" || ev.key === "Esc" || ev.code === "Escape" || ev.keyCode === 27;
    if (isEsc) {
      if (ev.defaultPrevented) return;
      if (state.syncSshMenuOpen) {
        ev.preventDefault();
        ev.stopPropagation();
        if (typeof ev.stopImmediatePropagation === "function") ev.stopImmediatePropagation();
        state.syncSshMenuOpen = false;
        clearSyncSshOutsideClick();
        render();
        return;
      }
      if (state.accountsAddOpen && state.activeTab === "accounts") {
        ev.preventDefault();
        ev.stopPropagation();
        if (typeof ev.stopImmediatePropagation === "function") ev.stopImmediatePropagation();
        resetAccountsAddState();
        render();
        return;
      }
      if (typeof document !== "undefined") {
        const settingsDlg = rootEl.querySelector("#csg-settings-dialog");
        const qrCtrl = typeof window !== "undefined" ? window.csgQrSyncModal : null;
        const qrModal = document.querySelector("#qr-sync-modal, #csg-qr-sync-modal");
        const qrOpenByCtrl = Boolean(qrCtrl && typeof qrCtrl.isOpen === "function" && qrCtrl.isOpen());
        const qrOpenByDom = Boolean(
          qrModal &&
          !qrModal.hasAttribute("hidden") &&
          !qrModal.hasAttribute("data-closed") &&
          qrModal.getAttribute("aria-hidden") !== "true" &&
          qrModal.style.display !== "none"
        );
        if (qrOpenByCtrl || qrOpenByDom) {
          ev.preventDefault();
          ev.stopPropagation();
          if (typeof ev.stopImmediatePropagation === "function") {
            ev.stopImmediatePropagation();
          }
          if (qrCtrl && typeof qrCtrl.close === "function") {
            qrCtrl.close();
          } else if (qrModal) {
            qrModal.setAttribute("data-closed", "");
            qrModal.removeAttribute("data-open");
            qrModal.setAttribute("aria-hidden", "true");
            qrModal.hidden = true;
            qrModal.setAttribute("hidden", "");
            qrModal.style.setProperty("display", "none", "important");
            if (qrModal.dataset && qrModal.dataset.csgDynamicRoot === "1" && qrModal.parentNode) {
              qrModal.parentNode.removeChild(qrModal);
            }
          }
          return;
        }
        const topMenuOpen = document.querySelector(
          '#agy-account-menu:not([hidden]), .csg-popover-menu, #csg-model-selector-panel:not([hidden]), [data-testid="permissions-menu"]:not([hidden]), [data-agy-usage-popover="1"]:not([hidden])'
        );
        if (topMenuOpen) {
          const mRect = typeof topMenuOpen.getBoundingClientRect === "function" ? topMenuOpen.getBoundingClientRect() : null;
          if (!mRect || mRect.width > 0 || mRect.height > 0) return;
        }
        const openDialogs = document.querySelectorAll('[role="dialog"]');
        for (const dlg of openDialogs) {
          if (dlg === settingsDlg || (settingsDlg && settingsDlg.contains(dlg))) continue;
          if (dlg.hasAttribute("hidden") || dlg.hasAttribute("data-closed") || dlg.getAttribute("aria-hidden") === "true") continue;
          const host = dlg.closest("#qr-sync-modal, #csg-qr-sync-modal");
          if (host && (host.hasAttribute("hidden") || host.hasAttribute("data-closed") || host.getAttribute("aria-hidden") === "true")) continue;
          if (typeof window !== "undefined" && typeof window.getComputedStyle === "function") {
            const cs = window.getComputedStyle(dlg);
            if (cs.display === "none" || cs.visibility === "hidden") continue;
          }
          if (typeof dlg.getBoundingClientRect === "function") {
            const rect = dlg.getBoundingClientRect();
            if (rect.width === 0 && rect.height === 0) continue;
          }
          return;
        }
      }
      ev.preventDefault();
      ev.stopPropagation();
      if (typeof ev.stopImmediatePropagation === "function") {
        ev.stopImmediatePropagation();
      }
      if (isMobileViewport() && state.mobileView === "detail") {
        state.mobileView = "list";
        state.permSubview = "";
        state.browserSubview = "";
        syncMobileHeader(SETTINGS_PANES.find((p) => p.slug === state.activeTab) || SETTINGS_PANES[0]);
        return;
      }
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
  if (typeof window !== "undefined") {
    window.addEventListener("keydown", onKeyDown, true);
  } else if (typeof document !== "undefined") {
    document.addEventListener("keydown", onKeyDown, true);
  }

  const normalizeTabSlug = (raw) => {
    const trimmed = String(raw || "").trim();
    const s = trimmed.toLowerCase();
    if (!s) return "";
    if (s.startsWith("jail:") && trimmed.length > 5) return `jail:${trimmed.slice(5).trim()}`;
    if (s.startsWith("project:") && trimmed.length > 8) return `project:${trimmed.slice(8).trim()}`;
    if (s === "new-jail" || s === "new_jail") return "jail:__new__";
    if (s === "shortcuts" || s === "keyboard shortcuts" || s === "keyboard_shortcuts") return "keyboard_shortcuts";
    if (s === "account") return "account";
    if (s === "accounts") return "accounts";
    if (s === "feedback" || s === "give feedback" || s === "provide feedback") return "feedback";
    if (s === "sync" || s === "sync_chain") return "sync";
    if (s === "multi-monitor" || s === "multimonitor") return "multimonitor";
    const bySlug = SETTINGS_PANES.find((p) => p.slug.toLowerCase() === s);
    if (bySlug) return bySlug.slug;
    const byLabel = SETTINGS_PANES.find((p) => p.label.toLowerCase() === s || p.title.toLowerCase() === s);
    if (byLabel) return byLabel.slug;
    return "";
  };

  const openModal = (tabSlug, openOpts = {}) => {
    const rawSlug = String(tabSlug || "").trim();
    const normalized = rawSlug ? normalizeTabSlug(rawSlug) : "";
    if (normalized) {
      state.activeTab = normalized;
      state.selectedProject = "";
      state.permSubview = "";
      state.browserSubview = "";
      state.firejailError = "";
      state.firejailStatus = "";
      state.firejailLastShell = "";
    }
    if (isMobileViewport()) {
      if (openOpts && (openOpts.mobileView === "list" || openOpts.mobileView === "detail")) {
        state.mobileView = openOpts.mobileView;
      } else {
        state.mobileView = normalized && normalized !== "general" ? "detail" : "list";
      }
    } else {
      state.mobileView = "list";
    }
    if (typeof window !== "undefined" && window.CSGOverlayCoordinator && typeof window.CSGOverlayCoordinator.claim === "function") {
      window.CSGOverlayCoordinator.claim("settings-modal", closeModal);
    }
    state.open = true;
    cancelCloseAnim();
    render();
    refreshFirejailJails(true);
    if (isMobileViewport() && state.mobileView === "detail") {
      const nextScroller = rootEl.querySelector("#csg-settings-content");
      if (nextScroller) nextScroller.scrollTop = 0;
    }
  };

  let lastWasMobile = isMobileViewport();
  const onResize = () => {
    const nowMobile = isMobileViewport();
    if (nowMobile === lastWasMobile) return;
    lastWasMobile = nowMobile;
    if (!state.open) return;
    if (nowMobile && state.mobileView !== "list" && state.mobileView !== "detail") {
      state.mobileView = "list";
    }
    syncMobileHeader(SETTINGS_PANES.find((p) => p.slug === state.activeTab) || SETTINGS_PANES[0]);
  };

  const csgOpenSettings = (arg) => {
    if (typeof arg === "string") {
      openModal(arg || null);
      return;
    }
    const det = (arg && typeof arg === "object") ? arg : {};
    const targetTab = det.activeTab || det.targetScreen || det.tab || det.pane || "";
    openModal(targetTab || null, det.mobileView ? { mobileView: det.mobileView } : undefined);
  };

  let onOpenSettings = null;
  let onUsageUpdated = null;
  if (typeof window !== "undefined") {
    onOpenSettings = (ev) => {
      const det = (ev && ev.detail) || {};
      csgOpenSettings(det);
    };
    onUsageUpdated = (ev) => {
      const payload = (ev && ev.detail && (ev.detail.data || ev.detail))
        || (window.__CSG_USAGE_CACHE__ && window.__CSG_USAGE_CACHE__.data)
        || null;
      if (payload && typeof payload === "object") {
        applyLiveUsagePayload(payload);
        if (state.open) render();
      }
    };
    const syncProjectsFromRuntime = () => {
      const next = getInitialProjects();
      state.projects = Array.isArray(next) ? next : [];
      if (state.open) render();
    };
    window.addEventListener("csg:project-created", syncProjectsFromRuntime);
    window.addEventListener("csg:projects-updated", syncProjectsFromRuntime);
    window.addEventListener("csg:sidebar-set-data", syncProjectsFromRuntime);
    window.addEventListener("csg:open-settings", onOpenSettings);
    window.addEventListener("csg:accounts:open-settings", onOpenSettings);
    window.addEventListener("csg:usage-updated", onUsageUpdated);
    window.addEventListener("csg:execution-target-changed", (ev) => {
      const d = (ev && ev.detail) || {};
      if (typeof d.mode === "string") state.firejailActiveMode = d.mode;
      if (typeof d.jail === "string") state.firejailActiveJail = d.jail;
      refreshFirejailJails(true);
    });
    window.addEventListener("resize", onResize, { passive: true });
    window.addEventListener("csg:appearance-layout-changed", (ev) => {
      const d = (ev && ev.detail) || {};
      if (typeof d.showBrowserTabBar === "boolean") state.showBrowserTabBar = d.showBrowserTabBar;
      if (d.browserTabs === "top" || d.browserTabs === "bottom") state.browserTabs = d.browserTabs;
      if (typeof d.sidebarVisible === "boolean") state.sidebarVisible = d.sidebarVisible;
      if (d.sidebarPosition === "left" || d.sidebarPosition === "right") state.sidebarPosition = d.sidebarPosition;
    });
  }

  applyTheme(state.theme);
  applyTypographyPrefsToDocument();
  applyLayoutPrefsToDocument();
  applyFestiveEffectsToDocument();
  render();
  fetchLiveProjects();
  fetchLiveUsage(false);
  refreshFirejailJails(false);

  const api = {
    getState: () => ({ ...state }),
    useCustom: () => shouldUseCustomSettings(),
    setTab: (slug) => {
      openModal(slug || "general");
    },
    setTheme: (themeId) => {
      applyTheme(themeId, { syncRecommendedBg: true });
      if (state.open) render();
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
      if (typeof window !== "undefined") {
        window.removeEventListener("keydown", onKeyDown, true);
      }
      if (typeof document !== "undefined") {
        document.removeEventListener("keydown", onKeyDown, true);
      }
      if (typeof window !== "undefined" && onOpenSettings) {
        window.removeEventListener("csg:open-settings", onOpenSettings);
        window.removeEventListener("csg:accounts:open-settings", onOpenSettings);
      }
      if (typeof window !== "undefined" && onUsageUpdated) {
        window.removeEventListener("csg:usage-updated", onUsageUpdated);
      }
      if (typeof window !== "undefined") {
        window.removeEventListener("resize", onResize);
      }
      clearSyncSshOutsideClick();
      destroyFirejailPanel();
      destroyVoicePanel();
      if (typeof window !== "undefined" && window.__csgSettingsCtrl === api) {
        window.__csgSettingsCtrl = null;
      }
      if (typeof window !== "undefined" && window.csgOpenSettings === csgOpenSettings) {
        delete window.csgOpenSettings;
      }
      rootEl.innerHTML = "";
    },
  };
  if (typeof window !== "undefined") {
    window.__csgSettingsCtrl = api;
    window.csgOpenSettings = csgOpenSettings;
  }
  return api;
}
