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
    avatarUrl: String(acct.avatarUrl || acct.avatar_url || ""),
  };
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
      models: [
        { modelId: "gemini-neon", displayName: "Gemini Models - Weekly Limit Remaining", tier: planTier, remainingPct: 100.0, resetIn: "23h 34m", bankedReset: false, isNew: true },
        { modelId: "gemini-5h", displayName: "Gemini Models - Five Hour Limit Remaining", tier: planTier, remainingPct: 100.0, resetIn: "2h 48m", bankedReset: true, isNew: false },
        { modelId: "claude-gpt-wk", displayName: "Claude and GPT models - Weekly Limit Remaining", tier: "Partner", remainingPct: 100.0, resetIn: "3d 4h", bankedReset: false, isNew: false },
        { modelId: "claude-gpt-5h", displayName: "Claude and GPT models - Five Hour Limit Remaining", tier: "Partner", remainingPct: 100.0, resetIn: "Ready", bankedReset: false, isNew: false },
      ],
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
  try {
    const ssr = typeof window !== "undefined" ? window.__CSG_SSR_STATE__ : null;
    const ssrList = ssr && Array.isArray(ssr.projects) ? ssr.projects : null;
    if (ssrList && ssrList.length > 0) {
      const mapped = ssrList.map((p) => {
        const name = typeof p === "string" ? p : ((p && (p.name || p.label || p.slug || p.title)) || "");
        return { slug: name, label: name };
      }).filter((p) => p.label);
      if (mapped.length > 0) return mapped;
    }
    if (typeof document !== "undefined") {
      const domRows = document.querySelectorAll("[data-project-slug], [data-project-name]");
      if (domRows.length > 0) {
        const seen = new Set();
        const fromDom = [];
        domRows.forEach((el) => {
          const name = (el.getAttribute("data-project-name") || el.getAttribute("data-project-slug") || "").trim();
          if (name && !seen.has(name.toLowerCase())) {
            seen.add(name.toLowerCase());
            fromDom.push({ slug: name, label: name });
          }
        });
        if (fromDom.length > 0) return fromDom;
      }
    }
  } catch {}
  return SETTINGS_PROJECTS;
}

const SETTINGS_STORAGE_KEY = "csg.settings.state.v1";
const FESTIVE_STORAGE_KEY = "agy.festive.v1";
const IDENTITY_STORAGE_KEY = "agy.identity.v1";
const FALLBACK_AVATAR_URL = "/assets/images/darcy-avatar.8e9769ba.png";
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
        projectsExpanded,
        permSubview,
        browserSubview,
        recordingShortcutId,
        recordingShortcutIdx,
        modsQuery,
        feedbackSubmitting,
        feedbackAttachmentName,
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
  const savedFestive = opts.disablePersist
    ? { ...resolveDefaultFestiveState(), userConfigured: false }
    : resolveFestivePrefs(getLocalStorageSafe());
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
    browserStreamMode: saved.browserStreamMode || "SSH Stream (devbox)",
    lowIdleMemoryMode: saved.lowIdleMemoryMode !== undefined ? saved.lowIdleMemoryMode : true,
    udpTransportPrimary: saved.udpTransportPrimary !== undefined ? saved.udpTransportPrimary : true,
    projects: getInitialProjects(opts.projects),
    projectsLoaded: false,
    projectsExpanded: false,
    telemetryEnabled: saved.telemetryEnabled !== undefined ? saved.telemetryEnabled : false,
    marketingEmails: Boolean(saved.marketingEmails),
    hideNameAndEmail: Boolean(saved.hideNameAndEmail),
    themeCodePreview: Boolean(saved.themeCodePreview),
    darkThemeAdvancedOpen: false,
    holywispEnvs: [],
    holywispEnvsLoaded: false,
    holywispEnvStatus: "",
    holywispNewEnvName: "",
    syncStatus: "Ready",
    syncedDevices: Array.isArray(opts.syncedDevices) ? opts.syncedDevices : [],
    feedbackType: "Bug Report",
    feedbackDescription: "",
    feedbackSteps: "",
    feedbackIncludeDiag: true,
    feedbackAttachmentName: "",
    feedbackSubmitting: false,
    shortcutOverrides: saved.shortcutOverrides && typeof saved.shortcutOverrides === "object" ? saved.shortcutOverrides : {},
    recordingShortcutId: "",
    recordingShortcutIdx: -1,
    permSubview: "",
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
    accountsMode: saved.accountsMode || "server",
    accountsSshHost: saved.accountsSshHost || "devbox",
    accountsSshUser: saved.accountsSshUser || "dev",
    accountsSshPort: saved.accountsSshPort || "22",
    accountsLastSynced: saved.accountsLastSynced || "Never",
    accountsLastError: "",
    accountsLocalLabel: "",
    accountsHidePii: Boolean(saved.accountsHidePii),
    accountsProfiles: Array.isArray(saved.accountsProfiles) ? saved.accountsProfiles : [],
    mmEnabled: Boolean(saved.mmEnabled),
    mmWorkflowMode: saved.mmWorkflowMode || "active_inactive",
    mmActiveMonitor: saved.mmActiveMonitor || "Monitor 1",
    mmRearrangeOnChat: saved.mmRearrangeOnChat !== false,
    mmAutoMoveIdle: Boolean(saved.mmAutoMoveIdle),
    mmIdleGrace: saved.mmIdleGrace || "30s",
    cosRunning: true,
    cosPort: 38291,
    cosRoots: Array.isArray(saved.cosRoots) ? saved.cosRoots : ["/home/dev/src"],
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
    if (data && (data.conversations_total !== undefined || data.steps_total !== undefined || data.reset_in_seconds !== undefined)) {
      state.usageLiveStats = {
        conversationsTotal: Number(data.conversations_total) || 0,
        conversationsRunning: Number(data.conversations_running) || 0,
        stepsTotal: Number(data.steps_total) || 0,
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
    try {
      const resp = await fetch(resolveUsageApiUrl(), { credentials: "include", cache: "no-store" }).catch(() => null);
      if (resp && resp.ok) {
        const data = await resp.json();
        if (data && typeof data === "object") {
          if (typeof window !== "undefined") {
            window.__CSG_USAGE_CACHE__ = { data, at: Date.now() };
          }
          applyLiveUsagePayload(data);
        }
      }
    } catch {}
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
      ["festiveSnow", "Holiday Snow"],
      ["festiveFrost", "Composer Frost"],
      ["festiveChristmasHat", "Christmas Hat"],
    ].map(([key, lbl]) => `
      <div class="agy-ap-sidebar-row">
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

      <div class="csg-native-appearance-sections">
        ${pane.groups.map((grp) => {
          const controls = grp.controls.filter((c) => {
            if (!q) return true;
            return c.label.toLowerCase().includes(q) || (c.description || "").toLowerCase().includes(q) || grp.title.toLowerCase().includes(q);
          });
          if (controls.length === 0) return "";
          if (grp.title === "Dark Theme") {
            const baseControls = controls.filter((c) => c.kind !== "color");
            const colorControls = controls.filter((c) => c.kind === "color");
            const codePreviewHtml = state.themeCodePreview
              ? `<div class="csg-settings-row" style="flex-direction:column;align-items:stretch;gap:6px;">
                   <div class="text-xs font-medium text-muted-foreground">Live Code Preview</div>
                   <pre style="margin:0;padding:10px;border-radius:8px;background:var(--background);border:1px solid var(--border);font-family:'Google Sans Code',ui-monospace,monospace;font-size:12px;line-height:18px;color:var(--foreground);overflow-x:auto;">const theme = { name: "${escHtml(canonicalTheme)}", accent: "${escHtml(activeAccent)}" };</pre>
                 </div>`
              : "";
            const advHtml = colorControls.length > 0
              ? `<div class="csg-settings-row">
                   <div>
                     <div class="text-sm font-medium text-foreground">Advanced Settings</div>
                     <div class="text-xs text-muted-foreground">Fine-tune background, foreground, and accent hex values.</div>
                   </div>
                   <button type="button" class="csg-select-pill" data-dark-advanced-toggle="1">${state.darkThemeAdvancedOpen ? "Hide" : "Show"}</button>
                 </div>
                 ${state.darkThemeAdvancedOpen ? colorControls.map(renderControl).join("") : ""}`
              : "";
            return `
              <div style="margin-bottom:24px;">
                <h3 style="display:inline-block;font-size:14px;font-weight:450;line-height:20px;letter-spacing:-0.112px;margin:0 0 8px 0;">${escHtml(grp.title)}</h3>
                <div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">
                  ${baseControls.map(renderControl).join("")}
                  ${codePreviewHtml}
                  ${advHtml}
                </div>
              </div>`;
          }
          return `
            <div style="margin-bottom:24px;">
              <h3 style="display:inline-block;font-size:14px;font-weight:450;line-height:20px;letter-spacing:-0.112px;margin:0 0 8px 0;">${escHtml(grp.title)}</h3>
              <div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">
                ${controls.map(renderControl).join("")}
              </div>
            </div>`;
        }).join("")}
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
            <button type="button" class="csg-shortcut-icon-btn" data-sc-remove="${escHtml(ctrl.id)}" data-sc-idx="${idx}" aria-label="Remove shortcut" title="Remove shortcut">&times;</button>
          </span>`;
      }).join("");
      const isAdding = state.recordingShortcutId === ctrl.id && state.recordingShortcutIdx === bindings.length;
      const addPill = isAdding
        ? `<button type="button" class="csg-shortcut-pill is-recording" data-sc-rebind="${escHtml(ctrl.id)}" data-sc-idx="${bindings.length}"><span style="color:var(--primary);font-weight:500;">Press keys...</span></button>`
        : `<button type="button" class="csg-shortcut-icon-btn" data-sc-add="${escHtml(ctrl.id)}" aria-label="Add shortcut for ${escHtml(ctrl.label)}" title="Add shortcut">+</button>`;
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
    return `
      <div data-role="settings-fullscreen-breadcrumbs" style="display:none;">Settings / ${escHtml(pane.title)}</div>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:4px;flex-wrap:wrap;">
        <div style="display:flex;align-items:center;gap:8px;">
          <button type="button" class="csg-select-pill whitespace-nowrap shrink-0" data-open-subpane="models">&larr; Models</button>
          <h2 id="csg-pane-title" data-role="settings-title-bar-text" class="m-0 text-xl text-foreground" style="font-size:20px;font-weight:450;line-height:28px;letter-spacing:-0.3px;">${escHtml(pane.title)}</h2>
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-shrink:0;flex-wrap:wrap;">
          <button type="button" class="csg-select-pill whitespace-nowrap shrink-0" data-prompt-reset-preset="1">Apply Preset Defaults</button>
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
          <button type="button" class="csg-select-pill whitespace-nowrap shrink-0" data-open-subpane="models">&larr; Models</button>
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
    const planLabel = primary.planTier || "Google AI Ultra";
    const emailVal = state.hideNameAndEmail ? "Hidden" : (primary.email || "Not signed in");
    const controlsHtml = pane.groups[0].controls.map(renderControl).join("");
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

      <div style="margin-bottom:24px;">
        <h3 style="display:inline-block;font-size:14px;font-weight:450;line-height:20px;margin:0 0 8px 0;">Account</h3>
        <div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">
          <div class="csg-settings-row">
            <div>
              <div class="text-sm font-medium text-foreground">Your plan: ${escHtml(planLabel)}</div>
              <div class="text-xs text-muted-foreground">You are subscribed to the best Google AI plan.</div>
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
          By using this app, you agree to its <a href="https://antigravity.google/terms" target="_blank" rel="noopener noreferrer" style="color:var(--link, var(--primary));text-decoration:none;">Terms of Service</a>.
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
    return `
      <div data-role="settings-fullscreen-breadcrumbs" style="display:none;">Settings / ${escHtml(pane.title)}</div>
      <h2 id="csg-pane-title" data-role="settings-title-bar-text" class="m-0 text-xl text-foreground" style="font-size:20px;font-weight:450;line-height:28px;letter-spacing:-0.3px;margin:0 0 4px 0;">${escHtml(pane.title)}</h2>
      <div id="csg-pane-subtitle" style="font-size:14px;line-height:20px;color:var(--muted-foreground);margin-bottom:24px;">${escHtml(pane.subtitle)}</div>

      <div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden" style="gap:16px;">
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
          <div>
            <input type="file" accept="image/*" style="display:none;" data-fb-file="1" />
            <button type="button" class="csg-select-pill" data-fb-file-btn="1">Choose File</button>
          </div>
        </div>
        <div class="csg-settings-row" style="padding:4px 0;border-bottom:none;">
          <label class="agy-bg-check" style="color:var(--foreground);">
            <input type="checkbox" data-fb-diag="1" ${state.feedbackIncludeDiag ? "checked" : ""} />
            Include diagnostic logs and app version info
          </label>
          <button type="button" class="csg-select-pill" style="background:var(--primary);color:var(--primary-foreground);" data-fb-submit="1" data-btn-event="${SETTINGS_EVENT_IDS.FEEDBACK_SUBMIT}">${state.feedbackSubmitting ? "Submitting..." : "Submit"}</button>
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
      return `
        <div class="csg-settings-row">
          <div>
            <div class="text-sm font-medium text-foreground">${escHtml(lbl)}</div>
            <div class="text-xs text-muted-foreground">Underlying model for ${escHtml(lbl.toLowerCase())} persona</div>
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
            <button type="button" class="csg-shortcut-icon-btn" data-models-sp-remove="${i}" aria-label="Remove line">&times;</button>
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
              <button type="button" class="csg-select-pill" data-models-sp-action="add">+ Add Line</button>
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

  function renderAccountsPane(pane) {
    const primary = state.usage && state.usage.primary ? state.usage.primary : {};
    const pool = (state.usage && state.usage.rotationPool && Array.isArray(state.usage.rotationPool.accounts))
      ? state.usage.rotationPool.accounts
      : [];
    const providerAccts = (state.usage && Array.isArray(state.usage.providers)) ? state.usage.providers : [];
    const allAccts = [];
    const seenKeys = new Set();
    const pushAcct = (item) => {
      const key = String(item.email || item.id || "").trim().toLowerCase();
      if (!key || seenKeys.has(key)) return;
      seenKeys.add(key);
      allAccts.push(item);
    };
    if (primary.email || primary.displayName) {
      pushAcct({
        id: primary.id || "primary",
        email: primary.email || primary.displayName || "Primary Account",
        label: primary.displayName || "primary",
        isPrimary: true,
        state: primary.state || "active",
      });
    }
    for (const a of pool) {
      pushAcct({ ...a, isPrimary: Boolean(a.isPrimary) && allAccts.length === 0 });
    }
    for (const pr of providerAccts) {
      pushAcct({ ...pr, isPrimary: false });
    }
    for (const p of state.accountsProfiles) {
      pushAcct(p);
    }
    const acctRows = allAccts.length > 0
      ? allAccts.map((a) => {
          const displayEmail = state.accountsHidePii ? "hidden@account" : (a.email || a.label || "Account");
          return `
            <div class="csg-settings-row">
              <div class="min-w-0 flex-1">
                <div class="text-sm font-medium text-foreground">
                  ${escHtml(displayEmail)}
                  ${a.isPrimary ? '<span class="csg-settings-status-pill" data-status="connected" style="margin-left:6px;">Primary</span>' : ""}
                </div>
                <div class="text-xs text-muted-foreground">Profile: ${escHtml(a.label || "default")} &middot; Status: ${escHtml(a.state || "ready")}</div>
              </div>
              <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
                ${!a.isPrimary ? `<button type="button" class="csg-select-pill" data-acct-set-primary="${escHtml(a.id)}">Set Primary</button>` : ""}
                ${!a.isPrimary ? `<button type="button" class="csg-select-pill" style="color:var(--error,#de5555);" data-acct-remove="${escHtml(a.id)}">Remove</button>` : ""}
              </div>
            </div>`;
        }).join("")
      : `<div class="csg-settings-row"><div class="text-xs text-muted-foreground">No saved accounts yet. Save a local profile or sync with a remote server below.</div></div>`;

    return `
      <div id="agy-settings-accounts-view">
        <div data-role="settings-fullscreen-breadcrumbs" style="display:none;">Settings / ${escHtml(pane.title)}</div>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px;">
          <h2 id="csg-pane-title" data-role="settings-title-bar-text" class="m-0 text-xl text-foreground" style="font-size:20px;font-weight:450;line-height:28px;">${escHtml(pane.title)}</h2>
          <div style="display:flex;align-items:center;gap:6px;">
            <button type="button" class="csg-select-pill" data-acct-refresh="1">Refresh</button>
            <button type="button" class="csg-select-pill" data-open-subpane="providers">Providers</button>
          </div>
        </div>
        <div id="csg-pane-subtitle" style="font-size:14px;line-height:20px;color:var(--muted-foreground);margin-bottom:20px;">Choose remote server sync or local accounts. Chats stay preserved when switching backends.</div>

        <div style="margin-bottom:20px;">
          <div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">
            <div class="csg-settings-row">
              <div>
                <div class="text-sm font-medium text-foreground">Account Backend Mode</div>
                <div class="text-xs text-muted-foreground">Switch between remote SSH server sync and local profile snapshots.</div>
              </div>
              <div class="agy-bg-seg">
                <button type="button" class="agy-bg-seg-btn${state.accountsMode === "server" ? " is-active" : ""}" data-acct-mode="server">Sync with server</button>
                <button type="button" class="agy-bg-seg-btn${state.accountsMode === "local" ? " is-active" : ""}" data-acct-mode="local">Run locally</button>
              </div>
            </div>
            <div class="csg-settings-row">
              <div>
                <div class="text-sm font-medium text-foreground">Hide Account PII</div>
                <div class="text-xs text-muted-foreground">Mask email addresses in the Account Manager list.</div>
              </div>
              <button type="button" role="switch" aria-checked="${Boolean(state.accountsHidePii)}" class="csg-switch" data-switch="accountsHidePii" data-event-id="${SETTINGS_EVENT_IDS.ACCOUNT_HIDE_PII}">
                <span class="csg-switch-thumb"></span>
              </button>
            </div>
          </div>
        </div>

        ${state.accountsMode === "server" ? `
        <div style="margin-bottom:20px;">
          <h3 style="font-size:14px;font-weight:450;margin:0 0 8px 0;">Remote SSH Sync</h3>
          <div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">
            <div class="csg-settings-row">
              <div class="text-xs font-medium text-foreground" style="min-width:110px;">SSH Host</div>
              <input type="text" class="csg-settings-input" style="max-width:300px;" value="${escHtml(state.accountsSshHost)}" placeholder="devbox" data-acct-ssh="host" />
            </div>
            <div class="csg-settings-row">
              <div class="text-xs font-medium text-foreground" style="min-width:110px;">SSH User (optional)</div>
              <input type="text" class="csg-settings-input" style="max-width:300px;" value="${escHtml(state.accountsSshUser)}" placeholder="dev" data-acct-ssh="user" />
            </div>
            <div class="csg-settings-row">
              <div class="text-xs font-medium text-foreground" style="min-width:110px;">SSH Port</div>
              <input type="text" class="csg-settings-input" style="max-width:300px;" value="${escHtml(state.accountsSshPort)}" placeholder="22" data-acct-ssh="port" />
            </div>
            <div class="csg-settings-row">
              <div class="text-xs text-muted-foreground">Last synced: ${escHtml(state.accountsLastSynced)}${state.accountsLastError ? ` &middot; Error: ${escHtml(state.accountsLastError)}` : ""}</div>
              <button type="button" class="csg-select-pill" style="background:var(--primary);color:var(--primary-foreground);" data-acct-sync-now="1">Connect &amp; Sync now</button>
            </div>
          </div>
        </div>` : `
        <div style="margin-bottom:20px;">
          <h3 style="font-size:14px;font-weight:450;margin:0 0 8px 0;">Local Profile Snapshot</h3>
          <div class="csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border">
            <div class="csg-settings-row" style="gap:8px;">
              <input type="text" class="csg-settings-input" placeholder="Profile label (e.g. default, work, secondary)" value="${escHtml(state.accountsLocalLabel)}" data-acct-local-label="1" />
              <button type="button" class="csg-select-pill" style="background:var(--primary);color:var(--primary-foreground);" data-acct-save-local="1">Save current account</button>
            </div>
          </div>
        </div>`}

        <div style="margin-bottom:20px;">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
            <h3 style="font-size:14px;font-weight:450;margin:0;">Accounts (${allAccts.length})</h3>
            <button type="button" class="csg-select-pill" data-acct-add="1">Add Account</button>
          </div>
          <div class="agy-acct-list csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border" data-role="settings-accounts-manager-slot">
            ${acctRows}
          </div>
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
        <button type="button" class="csg-shortcut-icon-btn" data-cos-remove-root="${i}" aria-label="Remove root">&times;</button>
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
    const rulesHtml = state.networkRules.map((r) => `
      <div class="csg-settings-row">
        <div style="display:flex;align-items:center;gap:8px;min-width:0;flex:1;">
          <span class="csg-settings-status-pill" data-status="${r.action === "Allow" ? "connected" : "not_configured"}">${escHtml(r.action)}</span>
          <span class="text-xs text-foreground truncate" style="font-family:'Google Sans Code',ui-monospace,monospace;">${escHtml(r.pattern)}</span>
        </div>
        <button type="button" class="csg-shortcut-icon-btn" data-net-rule-del="${escHtml(r.id)}" aria-label="Delete rule">&times;</button>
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

  function renderBrowserSubview() {
    const rulesHtml = state.browserRules.map((r) => `
      <div class="csg-settings-row">
        <div style="display:flex;align-items:center;gap:8px;min-width:0;flex:1;">
          <span class="csg-settings-status-pill" data-status="${r.action === "Allow" ? "connected" : "not_configured"}">${escHtml(r.action)}</span>
          <span class="text-xs text-foreground truncate" style="font-family:'Google Sans Code',ui-monospace,monospace;">${escHtml(r.pattern)}</span>
        </div>
        <button type="button" class="csg-shortcut-icon-btn" data-browser-rule-del="${escHtml(r.id)}" aria-label="Delete rule">&times;</button>
      </div>`).join("");
    return `
      <button type="button" class="csg-subview-back" data-browser-back="1">${svgIcon("arrow_left", 14)} Back to Browser</button>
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
      ["appearance", "Appearance", "Festive Effects / Holiday Snow / Christmas Hat"],
      ["appearance", "Appearance", "Theme Presets & Colors"],
      ["appearance", "Appearance", "Background Shaders & Wallpapers"],
      ["models", "Models", "Persona Base Models"],
      ["models", "Models", "OpenCode Free Models"],
      ["models", "Models", "Freebuff Models"],
      ["models", "Models", "ChatGPT Models"],
      ["models", "Models", "System Prompts"],
      ["account", "Account", "Sign Out / Plan / Email"],
      ["feedback", "Give Feedback", "Bug Report / Feature Request"],
      ["accounts", "Accounts", "Remote SSH Sync / Local Profile Snapshot"],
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

  function renderPaneContent(pane) {
    if (pane.slug === "appearance") {
      return renderAppearancePane(pane);
    }
    if (pane.slug === "usage") {
      return renderUsagePane(pane);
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
                          <span class="inline-block h-2 w-2 rounded-full ${d.active ? "bg-green-500" : "bg-muted-foreground"}"></span>
                          <button type="button" class="csg-device-unlink-btn" data-unlink-device="${escHtml(d.id)}" aria-label="Unlink ${escHtml(d.name)}">Unlink</button>
                        </div>
                      </div>`).join("") : `<div class="text-xs text-muted-foreground" style="padding:4px 0;">No paired devices yet. Start or join a sync chain above to pair devices.</div>`}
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

    const hasShortcutOverrides = Object.keys(state.shortcutOverrides || {}).length > 0;
    const shortcutSearch =
      pane.slug === "keyboard_shortcuts"
        ? `<div style="display:flex;align-items:center;gap:8px;margin-bottom:18px;">
            <div class="agy-field relative flex items-center rounded-full border border-border" style="flex:1;height:32px;border-radius:9999px;background:color-mix(in srgb, var(--agy-theme-sidebar, var(--sidebar-muted)) 58%, transparent);border-color:var(--agy-theme-border, var(--border));box-sizing:border-box;">
              ${svgIcon("search", 16, "absolute left-2.5 text-muted-foreground pointer-events-none")}
              <input type="text" aria-label="Search shortcuts" placeholder="Search shortcuts..." value="${escHtml(state.shortcutQuery)}"
                data-shortcut-search="true" class="w-full h-full bg-transparent outline-none no-focus-ring text-foreground placeholder:text-placeholder"
                style="height:30px;padding:0 12px 0 32px;font-size:13px;color:var(--foreground);box-sizing:border-box;" />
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
      const hdrPad = secIdx === 0 ? "padding:4px 16px 2px 16px;" : "padding:16px 16px 2px 16px;";
      if (sec.id === "projects") {
        const projList = Array.isArray(state.projects) ? state.projects : [];
        const visibleProjects = state.projectsExpanded ? projList : projList.slice(0, 3);
        const items = visibleProjects.length > 0
          ? visibleProjects.map(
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
        const showToggleBtn = projList.length > 3
          ? `<button type="button" id="csg-proj-show-all" class="text-muted-foreground hover:text-foreground cursor-pointer border-none text-left" style="background:transparent;font-size:12px;line-height:16px;height:24px;margin:0 16px;padding:4px 0;">${state.projectsExpanded ? "Show Less" : "Show All"}</button>`
          : "";
        return `
          <div style="${hdrPad}"><h2 id="csg-sec-projects" class="m-0 uppercase text-muted-foreground select-none" style="font-size:11px;font-weight:550;line-height:16px;letter-spacing:-0.165px;">${sec.label}</h2></div>
          <div class="flex flex-col" style="gap:2px;">${items}</div>
          ${showToggleBtn}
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
                class="flex items-center gap-1.5 w-full px-2 py-1 rounded-lg cursor-pointer border-none text-left transition-all outline-none ${active ? "bg-sidebar-secondary" : "hover:bg-sidebar-muted"}"
                style="background:${active ? "var(--secondary, #262629)" : "transparent"};color:${active ? "var(--foreground)" : "var(--secondary-foreground)"};font-size:14px;font-weight:350;">
                ${p.icon ? svgIcon(p.icon, 16) : ""}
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
    const ssrAcct = extractSsrAccount();
    const isGenericLabel = (v) => !v || /^default$/i.test(String(v).trim());
    const domFooterName = (() => {
      if (typeof document === "undefined") return "";
      const raw = String(document.querySelector("#sidebar-account-footer-button")?.textContent || "").trim();
      const cleaned = raw.replace(/\s*\u00b7\s*(Ultra|Pro|Free|Guest)\b.*$/i, "").replace(/\s+(Ultra|Pro|Free|Guest)\b.*$/i, "").trim();
      return cleaned && !/^sign in$/i.test(cleaned) ? cleaned : "";
    })();
    const resolvedDisplayName = !isGenericLabel(ssrAcct && ssrAcct.displayName)
      ? ssrAcct.displayName
      : (domFooterName || (!isGenericLabel(state.identityDisplayName) ? state.identityDisplayName : (!isGenericLabel(primary && primary.displayName) ? primary.displayName : ((primary && primary.email) || "Account"))));
    const footerName = state.hideNameAndEmail
      ? "Account"
      : (state.identityMaskNative && state.identityDisplayName
        ? state.identityDisplayName
        : resolvedDisplayName);
    const footerEmail = state.hideNameAndEmail
      ? ""
      : ((ssrAcct && ssrAcct.email) || (primary && primary.email) || "");
    const footerAvatar = state.identityHasCustomAvatar
      ? state.identityAvatarUrl
      : ((ssrAcct && ssrAcct.avatarUrl) || state.identityAvatarUrl || FALLBACK_AVATAR_URL);
    const searchMatches = collectSearchResults(state.searchQuery);
    const hasSearchQuery = Boolean(state.searchQuery.trim());
    const searchResultsHtml = hasSearchQuery
      ? (searchMatches.length > 0
          ? searchMatches.map((m) => `
              <li role="option" tabindex="0" class="csg-settings-search-item" data-search-jump="${escHtml(m.paneSlug)}">
                <span class="truncate font-medium">${escHtml(m.label)}</span>
                <span class="csg-settings-search-pane-tag truncate">${escHtml(m.breadcrumb)}</span>
              </li>`).join("")
          : `<li role="option" class="text-xs text-muted-foreground" style="padding:6px 8px;">No matching settings</li>`)
      : "";
    const feedbackActive = state.activeTab === "feedback";
    const accountActive = state.activeTab === "account";
    return `
      <aside id="csg-settings-sidebar" class="csg-settings-sidebar-col settings-sidebar h-full flex flex-col bg-sidebar" data-role="settings-sidebar">
        <div class="csg-settings-sidebar-scroll flex-1 min-h-0 overflow-y-auto">
          <div class="sticky top-0" style="padding:12px 8px 4px 8px;background:color-mix(in srgb, var(--agy-theme-sidebar, var(--sidebar, #0a0a0c)) 68%, transparent);z-index:6;box-sizing:border-box;">
            <div class="agy-field relative flex items-center rounded-lg bg-sidebar-muted border border-border" style="height:32px;background-color:rgba(255,255,255,0.043);border:1px solid rgba(255,255,255,0.14);box-sizing:border-box;">
              ${svgIcon("search", 16, "absolute left-2 text-muted-foreground pointer-events-none")}
              <input type="text" id="csg-settings-search" data-csg-action="settings.search" role="combobox" aria-label="Search settings" aria-expanded="${hasSearchQuery ? "true" : "false"}" aria-controls="csg-settings-search-results" data-role="settings-search-input"
                placeholder="Search settings" value="${escHtml(state.searchQuery)}"
                class="w-full h-full !pl-7 pr-7 text-sm bg-transparent outline-none no-focus-ring text-foreground placeholder:text-placeholder"
                style="height:30px;color:var(--foreground);box-sizing:border-box;" />
            </div>
            <ul id="csg-settings-search-results" role="listbox" aria-label="Settings search results" class="m-0 p-0 list-none flex flex-col gap-0.5 csg-settings-search-results"${hasSearchQuery ? "" : " hidden"}>${searchResultsHtml}</ul>
          </div>
          ${secHtml}
        </div>
        <div class="shrink-0" style="flex-shrink:0;padding:0;position:relative;z-index:2;">
          <div style="padding:8px 8px 12px 8px;">
            <button type="button" id="csg-btn-feedback" data-csg-action="settings.feedback" data-btn-event="${SETTINGS_EVENT_IDS.FEEDBACK}"
              aria-current="${feedbackActive ? "page" : "false"}"
              class="flex items-center w-full rounded-lg cursor-pointer border-none text-left gap-1.5 px-2 py-1 transition-all outline-none ${feedbackActive ? "bg-sidebar-secondary text-foreground" : "bg-transparent text-secondary-foreground hover:bg-sidebar-muted"}"
              style="height:28px;font-size:14px;line-height:20px;box-sizing:border-box;">
              ${svgIcon("conversations", 16)}
              <span>Give Feedback</span>
            </button>
          </div>
          <div style="padding:8px;border-top:1px solid var(--border);">
            <button type="button" id="csg-btn-account" data-csg-action="settings.account_footer" data-role="settings-nav-item-Account" data-btn-event="${SETTINGS_EVENT_IDS.ACCOUNT_FOOTER}"
              aria-current="${accountActive ? "page" : "false"}"
              class="flex items-center w-full rounded-lg cursor-pointer border-none text-left gap-2 group px-2 py-1.5 transition-all outline-none text-foreground ${accountActive ? "bg-sidebar-secondary" : "bg-transparent hover:bg-sidebar-muted"}"
              style="height:48px;min-height:48px;box-sizing:border-box;">
              ${footerAvatar
                ? `<img src="${escHtml(footerAvatar)}" alt="${escHtml(footerName)}" class="csg-settings-avatar-img" width="28" height="28" />`
                : `<span class="csg-settings-avatar-img inline-flex items-center justify-center rounded-full bg-secondary text-foreground" style="width:28px;height:28px;font-size:12px;font-weight:500;">?</span>`}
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
    return JSON.stringify([
      state.searchQuery,
      Boolean(state.projectsExpanded),
      projSlugs,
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
    sidebarEl.querySelectorAll("[data-tab]").forEach((btn) => {
      const active = btn.dataset.tab === state.activeTab;
      btn.setAttribute("aria-current", active ? "page" : "false");
      btn.classList.toggle("bg-sidebar-secondary", active);
      btn.classList.toggle("hover:bg-sidebar-muted", !active);
      btn.style.background = active ? "var(--secondary, #262629)" : "transparent";
      btn.style.color = active ? "var(--foreground)" : "var(--secondary-foreground)";
    });
    const feedbackBtn = sidebarEl.querySelector("#csg-btn-feedback");
    if (feedbackBtn) {
      const feedbackActive = state.activeTab === "feedback";
      feedbackBtn.setAttribute("aria-current", feedbackActive ? "page" : "false");
      feedbackBtn.style.background = feedbackActive ? "var(--secondary, #262629)" : "transparent";
      feedbackBtn.style.color = feedbackActive ? "var(--foreground)" : "var(--secondary-foreground)";
    }
    const accountBtn = sidebarEl.querySelector("#csg-btn-account");
    if (accountBtn) {
      const accountActive = state.activeTab === "account";
      accountBtn.setAttribute("aria-current", accountActive ? "page" : "false");
      accountBtn.style.background = accountActive ? "var(--secondary, #262629)" : "transparent";
    }
    sidebarEl.querySelectorAll("[data-project-row]").forEach((btn) => {
      const sel = state.selectedProject === btn.dataset.projectRow;
      btn.setAttribute("aria-selected", sel ? "true" : "false");
    });
  }

  function closeModal() {
    if (!state.open) return;
    state.open = false;
    savedSidebarScrollTop = 0;
    lastSidebarKey = "";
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
      lastSidebarKey = "";
      return;
    }
    const existingSplit = rootEl.querySelector("#csg-settings-split");
    const prevSidebarScroll = rootEl.querySelector(".csg-settings-sidebar-scroll");
    const prevSidebarScrollTop = prevSidebarScroll ? prevSidebarScroll.scrollTop : savedSidebarScrollTop;
    if (prevSidebarScroll) savedSidebarScrollTop = prevSidebarScroll.scrollTop;
    const prevScroller = rootEl.querySelector("#csg-settings-content");
    const prevScrollTop = prevScroller ? prevScroller.scrollTop : 0;
    const prevThemeGrid = rootEl.querySelector(".agy-theme-grid");
    const prevThemeGridTop = prevThemeGrid ? prevThemeGrid.scrollTop : 0;
    const prevBgGrid = rootEl.querySelector("[data-ap-bg-grid]");
    const prevBgGridTop = prevBgGrid ? prevBgGrid.scrollTop : 0;
    const activePane = SETTINGS_PANES.find((p) => p.slug === state.activeTab) || SETTINGS_PANES[0];
    const sidebarKey = computeSidebarKey();
    let freshlyMounted = false;
    if (existingSplit && rootEl.querySelector("#csg-settings-dialog")) {
      const existingSidebar = existingSplit.querySelector("#csg-settings-sidebar");
      const existingContent = existingSplit.querySelector("#csg-settings-content");
      if (existingSidebar && existingContent && sidebarKey === lastSidebarKey) {
        /* Keep .csg-settings-sidebar-scroll mounted so scrollTop never flashes to 0 on pane switches */
        existingContent.innerHTML = `<div data-role="settings-content">${renderPaneContent(activePane)}</div>`;
        syncSidebarActiveStates(existingSidebar);
      } else {
        const splitHtml = `
          ${renderSidebar()}
          <section id="csg-settings-content" class="csg-settings-content-col" data-role="settings-main-scroller">
            <div data-role="settings-content">${renderPaneContent(activePane)}</div>
          </section>
        `;
        existingSplit.innerHTML = splitHtml;
        const nextSidebarScroll = rootEl.querySelector(".csg-settings-sidebar-scroll");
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
          <div data-role="settings-content">${renderPaneContent(activePane)}</div>
        </section>
      `;
      if (typeof document !== "undefined" && document.activeElement && !rootEl.contains(document.activeElement)) {
        lastFocusedBeforeOpen = document.activeElement;
      }
      rootEl.innerHTML = `
        <div id="csg-settings-backdrop" role="presentation" class="csg-settings-backdrop">
          <div id="csg-settings-dialog" role="dialog" aria-modal="true" aria-label="Settings" data-modal-shell=""
            class="agy-dialog bg-background w-full h-full overflow-hidden flex flex-col relative settings-modal-container outline-none animate-modalScaleIn max-h-[80vh] rounded-2xl shadow-2xl border csg-settings-dialog-frame">
            <button type="button" id="csg-settings-close" data-csg-action="settings.close" aria-label="Close" data-action="close"
              class="agy-button agy-button-icon-lg csg-settings-close-btn rounded-lg absolute z-30 top-4 right-4">
              ${svgIcon("close", 20)}
            </button>
            <div id="csg-settings-split" style="display:flex;">
              ${splitHtml}
            </div>
          </div>
        </div>
      `;
    }
    lastSidebarKey = sidebarKey;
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
    const sidebarScrollEl = rootEl.querySelector(".csg-settings-sidebar-scroll");
    if (sidebarScrollEl && !sidebarScrollEl.dataset.csgScrollBound) {
      sidebarScrollEl.dataset.csgScrollBound = "1";
      sidebarScrollEl.addEventListener("scroll", () => {
        savedSidebarScrollTop = sidebarScrollEl.scrollTop;
      }, { passive: true });
    }

    const closeBtn = rootEl.querySelector('[data-action="close"]');
    if (closeBtn && !closeBtn.dataset.csgBound) {
      closeBtn.dataset.csgBound = "1";
      closeBtn.addEventListener("click", () => {
        closeModal();
      });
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
      if (btn.dataset.csgTabBound) return;
      btn.dataset.csgTabBound = "1";
      btn.addEventListener("click", () => {
        const scroller = rootEl.querySelector("#csg-settings-content");
        if (scroller) scrollByTab.set(state.activeTab, scroller.scrollTop);
        state.activeTab = btn.dataset.tab;
        state.permSubview = "";
        state.browserSubview = "";
        state.recordingShortcutId = "";
        state.recordingShortcutIdx = -1;
        emit(Number(btn.dataset.eventId));
        dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.paneSwitch, J2W_EV_CLICK, {
          pane: state.activeTab,
        });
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
        state[key] = !state[key];
        if (key === "showBrowserTabBar" || key === "moveActiveSessionFirstOnType") applyLayoutPrefsToDocument();
        if (key === "festiveSnow" || key === "festiveFrost" || key === "festiveChristmasHat") applyFestiveEffectsToDocument(true);
        emit(Number(btn.dataset.eventId), String(state[key]));
        dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.toggleSwitch, J2W_EV_CLICK, {
          key: String(key || ""),
          value: Boolean(state[key]),
        });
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
    rootEl.querySelectorAll("[data-identity-mask-val]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.identityMaskNative = btn.dataset.identityMaskVal === "1";
        persistIdentityToDocument();
        dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.toggleSwitch, J2W_EV_CLICK, {
          key: "identityMaskNative",
          value: Boolean(state.identityMaskNative),
        });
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
        dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.toggleSwitch, J2W_EV_CLICK, {
          key: "showBrowserTabBar",
          value: Boolean(state.showBrowserTabBar),
        });
        render();
      });
    });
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
    rootEl.querySelectorAll("[data-ap-sb-visible]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.sidebarVisible = btn.dataset.apSbVisible === "1";
        applyLayoutPrefsToDocument();
        emit(SETTINGS_EVENT_IDS.DARK_PRESET, String(state.sidebarVisible));
        dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.toggleSwitch, J2W_EV_CLICK, {
          key: "sidebarVisible",
          value: Boolean(state.sidebarVisible),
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
    rootEl.querySelectorAll("[data-ap-festive-key]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.apFestiveKey;
        state[key] = btn.dataset.apFestiveVal === "1";
        applyFestiveEffectsToDocument(true);
        emit(SETTINGS_EVENT_IDS.SNOW_TOGGLE, `${key}:${state[key]}`);
        dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.toggleSwitch, J2W_EV_CLICK, {
          key: String(key || ""),
          value: Boolean(state[key]),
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
        dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.toggleSwitch, J2W_EV_CLICK, {
          key: "glass",
          value: state.glass,
        });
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
        dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.textEditorInput, J2W_EV_INPUT, {
          key: "bgCustomUrl",
          length: val.length,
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

    rootEl.querySelectorAll("[data-search-jump]").forEach((item) => {
      if (item.dataset.csgBound) return;
      item.dataset.csgBound = "1";
      const jump = () => {
        const slug = item.dataset.searchJump;
        if (slug) {
          state.activeTab = slug;
          state.permSubview = "";
          state.browserSubview = "";
          state.searchQuery = "";
          dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.paneSwitch, J2W_EV_CLICK, { pane: slug });
          render();
        }
      };
      item.addEventListener("click", jump);
      item.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          jump();
        }
      });
    });

    rootEl.querySelectorAll("[data-open-subpane]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const slug = btn.dataset.openSubpane;
        if (slug) {
          state.activeTab = slug;
          dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.paneSwitch, J2W_EV_CLICK, { pane: slug });
          render();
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
      if (btn.dataset.csgBtnBound) return;
      btn.dataset.csgBtnBound = "1";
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
          } else if (typeof fetch === "function" && !opts.disableFetch) {
            const modelsUrl =
              typeof window !== "undefined" &&
              window.location &&
              /(?:^|\.)cantseegravity\.int\.eli\.gift$/i.test(String(window.location.hostname || ""))
                ? "https://cantseegravity.env.int.eli.gift/api/models"
                : "/api/models";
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
          dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.paneSwitch, J2W_EV_CLICK, { pane: "account" });
          render();
        } else if (evId === SETTINGS_EVENT_IDS.FEEDBACK) {
          state.activeTab = "feedback";
          dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.paneSwitch, J2W_EV_CLICK, { pane: "feedback" });
          render();
        } else if (evId === SETTINGS_EVENT_IDS.ACCOUNT_SWITCHER) {
          if (typeof opts.onOpenAccountSwitcher === "function") {
            opts.onOpenAccountSwitcher({ ...state });
          } else {
            state.activeTab = "accounts";
            dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.paneSwitch, J2W_EV_CLICK, { pane: "accounts" });
            render();
          }
        } else if (evId === SETTINGS_EVENT_IDS.PERM_TOOLS || evId === SETTINGS_EVENT_IDS.PERM_OUTSIDE_SANDBOX) {
          state.permSubview = "tools";
          render();
        } else if (evId === SETTINGS_EVENT_IDS.PERM_NETWORK) {
          state.permSubview = "network";
          render();
        } else if (evId === SETTINGS_EVENT_IDS.PERM_BROWSER_RULES) {
          state.activeTab = "browser";
          state.browserSubview = "rules";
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
        state.recordingShortcutId = btn.dataset.scRebind;
        state.recordingShortcutIdx = Number(btn.dataset.scIdx) || 0;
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
    const fbSubmit = rootEl.querySelector("[data-fb-submit]");
    if (fbSubmit) {
      fbSubmit.addEventListener("click", async () => {
        if (!String(state.feedbackDescription || "").trim()) {
          showSettingsToast("Please enter a description before submitting", "error");
          return;
        }
        state.feedbackSubmitting = true;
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
    rootEl.querySelectorAll("[data-acct-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.accountsMode = btn.dataset.acctMode === "local" ? "local" : "server";
        emit(SETTINGS_EVENT_IDS.TAB_ACCOUNTS, state.accountsMode);
        render();
      });
    });
    rootEl.querySelectorAll("[data-acct-ssh]").forEach((inp) => {
      inp.addEventListener("input", () => {
        const f = inp.dataset.acctSsh;
        if (f === "host") state.accountsSshHost = inp.value;
        else if (f === "user") state.accountsSshUser = inp.value;
        else if (f === "port") state.accountsSshPort = inp.value;
        dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.textEditorInput, J2W_EV_INPUT, {
          key: `acctSsh:${f || ""}`,
          length: inp.value.length,
        });
      });
    });
    const acctSyncBtn = rootEl.querySelector("[data-acct-sync-now]");
    if (acctSyncBtn) {
      acctSyncBtn.addEventListener("click", () => {
        state.accountsLastSynced = new Date().toLocaleTimeString();
        state.accountsLastError = "";
        fetchLiveUsage(true);
        showSettingsToast(`Synced accounts with ${state.accountsSshHost || "server"}`, "success");
        emit(SETTINGS_EVENT_IDS.TAB_ACCOUNTS, "sync-now");
        render();
      });
    }
    const acctLocalInp = rootEl.querySelector("[data-acct-local-label]");
    if (acctLocalInp) {
      acctLocalInp.addEventListener("input", () => {
        state.accountsLocalLabel = acctLocalInp.value;
        dispatchSettingsJs2Wasm(J2W_SETTINGS_NODE.textEditorInput, J2W_EV_INPUT, {
          key: "accountsLocalLabel",
          length: acctLocalInp.value.length,
        });
      });
    }
    const acctSaveLocal = rootEl.querySelector("[data-acct-save-local]");
    if (acctSaveLocal) {
      acctSaveLocal.addEventListener("click", () => {
        const lbl = String(state.accountsLocalLabel || "").trim() || `profile-${state.accountsProfiles.length + 1}`;
        state.accountsProfiles.push({
          id: `prof-${Date.now()}`,
          email: (state.usage && state.usage.primary && state.usage.primary.email) || `${lbl}@local`,
          label: lbl,
          state: "saved",
          isPrimary: false,
        });
        state.accountsLocalLabel = "";
        showSettingsToast(`Saved local profile "${lbl}"`, "success");
        emit(SETTINGS_EVENT_IDS.TAB_ACCOUNTS, `save:${lbl}`);
        render();
      });
    }
    const acctAddBtn = rootEl.querySelector("[data-acct-add]");
    if (acctAddBtn) {
      acctAddBtn.addEventListener("click", () => {
        const idx = state.accountsProfiles.length + 1;
        state.accountsProfiles.push({
          id: `acct-${Date.now()}`,
          email: `account${idx}@local`,
          label: `account-${idx}`,
          state: "ready",
          isPrimary: false,
        });
        showSettingsToast("Added account profile", "success");
        emit(SETTINGS_EVENT_IDS.TAB_ACCOUNTS, "add");
        render();
      });
    }
    const acctRefreshBtn = rootEl.querySelector("[data-acct-refresh]");
    if (acctRefreshBtn) {
      acctRefreshBtn.addEventListener("click", () => {
        fetchLiveUsage(true);
        showSettingsToast("Refreshed accounts", "info");
      });
    }
    rootEl.querySelectorAll("[data-acct-set-primary]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.acctSetPrimary;
        const prof = state.accountsProfiles.find((p) => p.id === id);
        if (prof && state.usage && state.usage.primary) {
          state.usage.primary.email = prof.email;
          state.usage.primary.displayName = prof.label;
          showSettingsToast(`Switched primary account to ${prof.label}`, "success");
          emit(SETTINGS_EVENT_IDS.ACCOUNT_SET_PRIMARY, id);
          render();
        }
      });
    });
    rootEl.querySelectorAll("[data-acct-remove]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.acctRemove;
        state.accountsProfiles = state.accountsProfiles.filter((p) => p.id !== id);
        emit(SETTINGS_EVENT_IDS.TAB_ACCOUNTS, `remove:${id}`);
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
      openModal("general");
      return;
    }
    if (!state.open) return;
    if (state.recordingShortcutId) {
      ev.preventDefault();
      ev.stopPropagation();
      if (ev.key === "Escape") {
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
    const s = String(raw || "").trim().toLowerCase();
    if (!s) return "";
    if (s === "shortcuts" || s === "keyboard shortcuts" || s === "keyboard_shortcuts") return "keyboard_shortcuts";
    if (s === "account") return "account";
    if (s === "accounts") return "accounts";
    if (s === "feedback" || s === "give feedback" || s === "provide feedback") return "feedback";
    if (s === "sync" || s === "sync_chain") return "sync_chain";
    if (s === "multi-monitor" || s === "multimonitor") return "multimonitor";
    const bySlug = SETTINGS_PANES.find((p) => p.slug.toLowerCase() === s);
    if (bySlug) return bySlug.slug;
    const byLabel = SETTINGS_PANES.find((p) => p.label.toLowerCase() === s || p.title.toLowerCase() === s);
    if (byLabel) return byLabel.slug;
    return "";
  };

  const openModal = (tabSlug) => {
    if (tabSlug) {
      const normalized = normalizeTabSlug(tabSlug);
      if (normalized) {
        state.activeTab = normalized;
        state.permSubview = "";
        state.browserSubview = "";
      }
    }
    state.open = true;
    render();
  };

  let onOpenSettings = null;
  let onUsageUpdated = null;
  if (typeof window !== "undefined") {
    onOpenSettings = (ev) => {
      const det = (ev && ev.detail) || {};
      const targetTab = det.targetScreen || det.tab || det.pane || "";
      openModal(targetTab || "general");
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
    window.addEventListener("csg:open-settings", onOpenSettings);
    window.addEventListener("csg:accounts:open-settings", onOpenSettings);
    window.addEventListener("csg:usage-updated", onUsageUpdated);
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
