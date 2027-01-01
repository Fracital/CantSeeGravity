/**
 * 1:1 port of the real Antigravity theme engine (37 presets + WCAG contrast
 * surface derivation + CSS variable builder + 65 wallpapers + layout options).
 * Source of truth: /home/dev/.local/share/antigravity-patch/themePresets.js
 * and /home/dev/.local/share/antigravity-patch/backgrounds.js.
 * Single source of truth consumed by @ui-settings, @ui-shell, and @web.
 */

const HEX_RE = /^#?([0-9a-f]{6})$/i;

export function normalizeHex(hex, fallback) {
  const m = HEX_RE.exec(String(hex || "").trim());
  return m ? `#${m[1].toLowerCase()}` : fallback;
}

export function hexToRgb(hex) {
  const clean = normalizeHex(hex, "#000000");
  const v = parseInt(clean.slice(1), 16);
  return { r: (v >> 16) & 255, g: (v >> 8) & 255, b: v & 255 };
}

export function rgbToHex(r, g, b) {
  const clamp = (n) => Math.max(0, Math.min(255, Math.round(n)));
  return "#" + [clamp(r), clamp(g), clamp(b)].map((c) => c.toString(16).padStart(2, "0")).join("");
}

export function hexToRgba(hex, alpha) {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function mixHex(hexA, hexB, weightA) {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const w = Math.max(0, Math.min(1, weightA));
  return rgbToHex(a.r * w + b.r * (1 - w), a.g * w + b.g * (1 - w), a.b * w + b.b * (1 - w));
}

export function relativeLuminance(hex) {
  const { r, g, b } = hexToRgb(hex);
  const ch = (c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
}

export function contrastRatio(hexA, hexB) {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

export function isLightHex(hex) {
  return relativeLuminance(hex) > 0.5;
}

function pickLightModeInk(bgHex) {
  const { r, g, b } = hexToRgb(bgHex);
  const chroma = (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
  if (chroma < 0.08) return "#141418";
  return rgbToHex(Math.round(r * 0.24), Math.round(g * 0.14), Math.round(b * 0.22));
}

function pickContrastFg(bgHex, darkCandidate, lightCandidate) {
  const dark = darkCandidate || "#0a0a0c";
  const light = lightCandidate || "#ffffff";
  return contrastRatio(dark, bgHex) >= contrastRatio(light, bgHex) ? dark : light;
}

function pickAccentFg(accentHex) {
  const light = "#ffffff";
  if (contrastRatio(light, accentHex) >= 4.5) return light;
  if (contrastRatio("#141418", accentHex) >= 4.5) return "#141418";
  return contrastRatio("#0a0a0c", accentHex) >= contrastRatio(light, accentHex) ? "#0a0a0c" : light;
}

function ensureContrast(fgHex, bgHex, minRatio, targetFg) {
  if (contrastRatio(fgHex, bgHex) >= minRatio) return fgHex;
  const target = targetFg || (isLightHex(bgHex) ? "#0a0a0c" : "#f4f5f6");
  for (let step = 1; step <= 12; step++) {
    const candidate = mixHex(target, fgHex, step / 12);
    if (contrastRatio(candidate, bgHex) >= minRatio) return candidate;
  }
  return target;
}

function ensureSurfaceContrast(surfaceHex, fgHex, minRatio, fallbackTarget) {
  if (contrastRatio(fgHex, surfaceHex) >= minRatio) return surfaceHex;
  const fgIsLight = relativeLuminance(fgHex) > 0.5;
  const { r, g, b } = hexToRgb(surfaceHex);
  const target =
    fallbackTarget ||
    (fgIsLight ? rgbToHex(Math.round(r * 0.28), Math.round(g * 0.08), Math.round(b * 0.22)) : "#ffffff");
  for (let step = 1; step <= 16; step++) {
    const candidate = mixHex(target, surfaceHex, step / 16);
    if (contrastRatio(fgHex, candidate) >= minRatio) return candidate;
  }
  if (contrastRatio(fgHex, target) >= minRatio) return target;
  return fgIsLight ? "#140812" : "#ffffff";
}

export const CSG_DEFAULT_APPEARANCE = Object.freeze({
  theme: "tmobile-card",
  wallpaper: "tmobile-velvet",
  accent: "#d6006c",
  bg: "#05000a",
  fg: "#ececef",
  ribbon: "#7a003f",
  pointer: "subtle",
  glass: true,
  browserTabs: "top",
  sidebar: "left",
});

export function isFestiveSeason(now = new Date()) {
  const date = now instanceof Date ? now : new Date(now);
  return date.getMonth() === 11;
}

export function resolveDefaultFestiveState(now = new Date()) {
  const hatOn = isFestiveSeason(now);
  return { snow: true, frost: true, christmasHat: hatOn };
}

export function resolveFestivePrefs(storage, now = new Date()) {
  try {
    if (storage && typeof storage.getItem === "function") {
      const raw = JSON.parse(storage.getItem("agy.festive.v1") || "null");
      if (raw && typeof raw === "object") {
        if (raw.userConfigured === true) {
          return {
            snow: raw.snow !== false,
            frost: raw.frost !== false,
            christmasHat: raw.christmasHat !== false,
            userConfigured: true,
          };
        }
        if (raw.snow === false || raw.frost === false || raw.christmasHat === false) {
          return {
            snow: raw.snow !== false,
            frost: raw.frost !== false,
            christmasHat: raw.christmasHat !== false,
            userConfigured: true,
          };
        }
      }
    }
  } catch {}
  return { ...resolveDefaultFestiveState(now), userConfigured: false };
}

export const ACCENT_SWATCHES = Object.freeze([
  Object.freeze({ name: "Abstract White", hex: "#f4f5f6" }),
  Object.freeze({ name: "Blue", hex: "#5b8cff" }),
  Object.freeze({ name: "Cyan", hex: "#4cc9f0" }),
  Object.freeze({ name: "Violet", hex: "#a855f7" }),
  Object.freeze({ name: "Pink", hex: "#ff2a6d" }),
  Object.freeze({ name: "T-Mobile Magenta", hex: "#e20074" }),
  Object.freeze({ name: "Emerald", hex: "#7bd389" }),
  Object.freeze({ name: "Amber", hex: "#fabd2f" }),
  Object.freeze({ name: "Coral", hex: "#ff7a45" }),
]);

export const BG_SWATCHES = Object.freeze([
  Object.freeze({ name: "Obsidian", hex: "#08080a" }),
  Object.freeze({ name: "Obsidian Plum", hex: "#05000a" }),
  Object.freeze({ name: "Midnight Navy", hex: "#0a1026" }),
  Object.freeze({ name: "Deep Plum", hex: "#1a0e24" }),
  Object.freeze({ name: "Dark Rose", hex: "#2b1020" }),
  Object.freeze({ name: "Hot Pink", hex: "#d9468f" }),
  Object.freeze({ name: "Rose Pink", hex: "#f4a9c8" }),
  Object.freeze({ name: "Blush Pink", hex: "#ffd6e7" }),
  Object.freeze({ name: "Warm Cream", hex: "#f7f1e5" }),
]);

export const RIBBON_SWATCHES = Object.freeze([
  Object.freeze({ name: "Crisp White", hex: "#ffffff" }),
  Object.freeze({ name: "Soft Pink", hex: "#ff7eb6" }),
  Object.freeze({ name: "Hot Pink", hex: "#ff2a6d" }),
  Object.freeze({ name: "T-Mobile Magenta", hex: "#e20074" }),
  Object.freeze({ name: "Cyan", hex: "#4cc9f0" }),
  Object.freeze({ name: "Violet", hex: "#a855f7" }),
  Object.freeze({ name: "Blue", hex: "#5b8cff" }),
  Object.freeze({ name: "Gold", hex: "#fbbf24" }),
  Object.freeze({ name: "Mint", hex: "#7bd389" }),
]);

/* All 38 real Antigravity theme presets verbatim from themePresets.js */
export const RAW_THEME_PRESETS = Object.freeze([
  { name: "abstract", label: "Abstract", description: "Abstract homepage obsidian and crisp white.", background: "#08080a", accent: "#f4f5f6", fg: "#f4f5f6", sidebar: "#0c0c0f", card: "#111114", secondary: "#18181d", muted: "#141418", composerBg: "#111114", inputBg: "#0d0d10", inputFocusBg: "#16161b", border: "#26262e" },
  { name: "tmobile-card", label: "T-Mobile Card", description: "Brushed obsidian metal, animated sweeping magenta velvet ribbons, and brushed platinum silver.", background: "#05000a", accent: "#d6006c", fg: "#ececef", sidebar: "#09000c", card: "#0f0011", secondary: "#170013", muted: "#120010", composerBg: "#0c000e", inputBg: "#08000a", inputFocusBg: "#150013", border: "#260019", ribbon: "#7a003f", recommendedBg: "tmobile-velvet" },
  { name: "default", label: "Default", description: "Native Antigravity theme.", native: true, background: "#141418", accent: "#f4f5f6", fg: "#f3f3f7" },
  { name: "pink", label: "Hot Pink", description: "Luminous bright pink with crisp white text and hot-pink accents.", background: "#cb3380", accent: "#ff2e93", ribbon: "#ffffff", fg: "#ffffff", sidebar: "#c2317a", sidebarActive: "#85134d", hoverBg: "#8e1854", selectedBg: "#7a1046", card: "#bc2e75", secondary: "#a82466", muted: "#b22a6e", composerBg: "#b82d72", inputBg: "#9f1e5f", inputFocusBg: "#8d1753", border: "#f39bc5" },
  { name: "dark", label: "Dark", description: "Black and white.", background: "#000000", accent: "#ffffff", fg: "#f2f2f2" },
  { name: "light", label: "Light", description: "Paper white, ink black.", background: "#f5f5f4", accent: "#111111", fg: "#111111" },
  { name: "blue", label: "Blue", description: "Deep navy, electric accent.", background: "#070b16", accent: "#5b8cff", fg: "#f2f2f2" },
  { name: "amoled-blue", label: "AMOLED Blue", description: "True black, blue accent.", background: "#000000", accent: "#3b82f6", fg: "#f2f2f2" },
  { name: "slate", label: "Slate", description: "Cool grey, steel accent.", background: "#0f172a", accent: "#94a3b8", fg: "#e2e8f0" },
  { name: "midnight", label: "Midnight", description: "Ink blue, soft white.", background: "#0a0f1e", accent: "#c7d2fe", fg: "#e6e9f5" },
  { name: "ocean", label: "Ocean", description: "Deep sea, cyan accent.", background: "#06141d", accent: "#4cc9f0", fg: "#e3f4fb" },
  { name: "nord", label: "Nord", description: "Arctic blues.", background: "#2e3440", accent: "#88c0d0", fg: "#eceff4" },
  { name: "tokyo", label: "Tokyo Night", description: "Night city blues.", background: "#1a1b26", accent: "#7aa2f7", fg: "#c0caf5" },
  { name: "onedark", label: "One Dark", description: "Atom classic.", background: "#282c34", accent: "#61afef", fg: "#abb2bf" },
  { name: "palenight", label: "Palenight", description: "Material purple.", background: "#292d3e", accent: "#c792ea", fg: "#a6accd" },
  { name: "dracula", label: "Dracula", description: "Purple on charcoal.", background: "#282a36", accent: "#bd93f9", fg: "#f8f8f2" },
  { name: "mocha", label: "Mocha", description: "Catppuccin mocha.", background: "#1e1e2e", accent: "#cba6f7", fg: "#cdd6f4" },
  { name: "kanagawa", label: "Kanagawa", description: "Wave ink, wisteria.", background: "#1f1f28", accent: "#957fb8", fg: "#dcd7ba" },
  { name: "everforest", label: "Everforest", description: "Soft woodland greens.", background: "#2d353b", accent: "#a7c080", fg: "#d3c6aa" },
  { name: "gruvbox", label: "Gruvbox", description: "Warm retro.", background: "#282828", accent: "#fabd2f", fg: "#ebdbb2" },
  { name: "ayu", label: "Ayu Mirage", description: "Dusk with amber.", background: "#1f2430", accent: "#ffcc66", fg: "#cccac2" },
  { name: "rosepine", label: "Rose Pine", description: "Soft rose on pine.", background: "#191724", accent: "#ebbcba", fg: "#e0def4" },
  { name: "solarized", label: "Solarized", description: "Classic dark teal.", background: "#002b36", accent: "#2aa198", fg: "#93a1a1" },
  { name: "monokai", label: "Monokai", description: "Green on olive.", background: "#272822", accent: "#a6e22e", fg: "#f8f8f2" },
  { name: "forest", label: "Forest", description: "Deep green, moss accent.", background: "#0b1410", accent: "#7bd389", fg: "#e3efe6" },
  { name: "terminal", label: "Terminal", description: "Phosphor green on black.", background: "#000000", accent: "#33ff33", fg: "#c8ffc8" },
  { name: "ember", label: "Ember", description: "Near-black, orange accent.", background: "#120c0a", accent: "#ff7a45", fg: "#f3ece8" },
  { name: "crimson", label: "Crimson", description: "Dark wine, red accent.", background: "#120508", accent: "#e63946", fg: "#f7e8ea" },
  { name: "cyberpunk", label: "Cyberpunk", description: "Neon pink on void.", background: "#0b0b14", accent: "#ff2a6d", fg: "#e8e8ff" },
  { name: "synthwave", label: "Synthwave", description: "Retro violet, hot pink.", background: "#241b3a", accent: "#ff7edb", fg: "#f4ecff" },
  { name: "coffee", label: "Coffee", description: "Espresso brown, caramel.", background: "#1b1512", accent: "#d4a373", fg: "#f1e9e2" },
  { name: "sepia", label: "Sepia", description: "Warm paper.", background: "#f3ead8", accent: "#8a5a2b", fg: "#2b2118" },
  { name: "lavender", label: "Lavender", description: "Light lilac, violet accent.", background: "#f3f0fa", accent: "#6b4fbb", fg: "#221a33" },
  { name: "mint", label: "Mint", description: "Light mint, green accent.", background: "#eef7f2", accent: "#1f8a5b", fg: "#10261b" },
  { name: "peach", label: "Peach", description: "Light cream, coral accent.", background: "#fff4ec", accent: "#d9532b", fg: "#33201a" },
  { name: "nordlight", label: "Nord Light", description: "Snow storm, frost blue.", background: "#eceff4", accent: "#5e81ac", fg: "#2e3440" },
  { name: "christmas", label: "Christmas", description: "Pine green, berry red, falling snow.", background: "#0c1f17", accent: "#e23a3a", fg: "#fbf3e4" },
  { name: "custom", label: "Custom", description: "Pick your own colours.", background: "#0b0b10", accent: "#f4f5f6", fg: "#f2f2f2" },
]);

export const PRESET_ALIASES = Object.freeze({
  "nord-light": "nordlight",
  "tokyo-night": "tokyo",
  catppuccin: "mocha",
  "rose-pine": "rosepine",
  "stock-dark": "default",
  "stock-light": "light",
  "darcy-pink": "pink",
  snow: "christmas",
});

/* All 65 real backgrounds/wallpapers verbatim from backgrounds.js */
export const SETTINGS_WALLPAPERS = Object.freeze([
  { id: "none", title: "None", shader: "none" },
  { id: "custom-wallpaper", title: "Custom Wallpaper (Image / GIF / Video)", shader: "wallpaper" },
  { id: "threads", title: "Threads", shader: "threads" },
  { id: "tmobile-velvet", title: "T-Mobile Velvet", shader: "tmobile-velvet" },
  { id: "acid-squares", title: "Acid Squares", shader: "dither" },
  { id: "aero-shards", title: "Aero Shards", shader: "silk" },
  { id: "antigravity", title: "Antigravity", shader: "2d-antigravity" },
  { id: "aurora", title: "Aurora", shader: "aurora" },
  { id: "balatro", title: "Balatro", shader: "balatro" },
  { id: "ballpit", title: "Ballpit", shader: "2d-antigravity" },
  { id: "beams", title: "Beams", shader: "beams" },
  { id: "color-bends", title: "Color Bends", shader: "color-bends" },
  { id: "crt-warp", title: "CRT Warp", shader: "crt-warp" },
  { id: "dark-veil", title: "Dark Veil", shader: "dark-veil" },
  { id: "dither", title: "Dither", shader: "dither" },
  { id: "dot-field", title: "Dot Field", shader: "2d-dots" },
  { id: "dot-grid", title: "Dot Grid", shader: "2d-dots" },
  { id: "faulty-terminal", title: "Faulty Terminal", shader: "crt-warp" },
  { id: "ferrofluid", title: "Ferrofluid", shader: "liquid-chrome" },
  { id: "floating-lines", title: "Floating Lines", shader: "waves" },
  { id: "flux-lines", title: "Flux Lines", shader: "waves" },
  { id: "galaxy", title: "Galaxy", shader: "galaxy" },
  { id: "ghost-fibers", title: "Ghost Fibers", shader: "silk" },
  { id: "gradient-ascii", title: "Gradient ASCII", shader: "dither" },
  { id: "gradient-blinds", title: "Gradient Blinds", shader: "beams" },
  { id: "gradient-waves", title: "Gradient Waves", shader: "color-bends" },
  { id: "grainient", title: "Grainient", shader: "grainient" },
  { id: "grid-distortion", title: "Grid Distortion", shader: "dither" },
  { id: "grid-motion", title: "Grid Motion", shader: "topography" },
  { id: "grid-scan", title: "Grid Scan", shader: "crt-warp" },
  { id: "hyperspeed", title: "Hyperspeed", shader: "galaxy" },
  { id: "iridescence", title: "Iridescence", shader: "iridescence" },
  { id: "letter-glitch", title: "Letter Glitch", shader: "crt-warp" },
  { id: "lightfall", title: "Lightfall", shader: "beams" },
  { id: "lightning", title: "Lightning", shader: "waves" },
  { id: "light-pillar", title: "Light Pillar", shader: "dark-veil" },
  { id: "light-rays", title: "Light Rays", shader: "beams" },
  { id: "light-tunnel", title: "Light Tunnel", shader: "balatro" },
  { id: "line-waves", title: "Line Waves", shader: "waves" },
  { id: "liquid-chrome", title: "Liquid Chrome", shader: "liquid-chrome" },
  { id: "liquid-ether", title: "Liquid Ether", shader: "balatro" },
  { id: "magic-rings", title: "Magic Rings", shader: "topography" },
  { id: "magnet-lines", title: "Magnet Lines", shader: "2d-dots" },
  { id: "micro-slats", title: "Micro Slats", shader: "silk" },
  { id: "molten-metal", title: "Molten Metal", shader: "plasma" },
  { id: "orb", title: "Orb", shader: "dark-veil" },
  { id: "particles", title: "Particles", shader: "galaxy" },
  { id: "pattern-waves", title: "Pattern Waves", shader: "dither" },
  { id: "pixel-blast", title: "Pixel Blast", shader: "dither" },
  { id: "pixel-snow", title: "Pixel Snow", shader: "pixel-snow" },
  { id: "plasma", title: "Plasma", shader: "plasma" },
  { id: "plasma-wave", title: "Plasma Wave", shader: "plasma" },
  { id: "prism", title: "Prism", shader: "iridescence" },
  { id: "prismatic-burst", title: "Prismatic Burst", shader: "beams" },
  { id: "radar", title: "Radar", shader: "topography" },
  { id: "ripple-grid", title: "Ripple Grid", shader: "topography" },
  { id: "scanner", title: "Scanner", shader: "crt-warp" },
  { id: "shape-grid", title: "Shape Grid", shader: "2d-dots" },
  { id: "shape-waves", title: "Shape Waves", shader: "color-bends" },
  { id: "side-rays", title: "Side Rays", shader: "beams" },
  { id: "silk", title: "Silk", shader: "silk" },
  { id: "sliced-waves", title: "Sliced Waves", shader: "waves" },
  { id: "soft-aurora", title: "Soft Aurora", shader: "aurora" },
  { id: "topography", title: "Topography", shader: "topography" },
  { id: "waves", title: "Waves", shader: "waves" },
  { id: "web-threads", title: "Web Threads", shader: "threads" },
]);

export const POINTER_MODES = Object.freeze(["off", "subtle", "normal", "reactive"]);
export const BROWSER_TAB_POSITIONS = Object.freeze(["top", "left"]);
export const SIDEBAR_SIDES = Object.freeze(["left", "right"]);

export function derivePresetTokens(raw, overrides) {
  const ov = overrides && typeof overrides === "object" ? overrides : {};
  const bgOverrideRaw = ov.background || ov.bg || ov.bgOverride || "";
  const hasBgOverride = Boolean(bgOverrideRaw && HEX_RE.test(String(bgOverrideRaw).trim()));
  const bg = normalizeHex(bgOverrideRaw || raw.background || raw.bg, "#08080a");
  const accent = normalizeHex(ov.accent || ov.accentOverride || raw.accent, "#f4f5f6");
  const ribbon = normalizeHex(ov.ribbon || ov.ribbonColor || ov.ribbonOverride || raw.ribbon, accent);
  const light = isLightHex(bg);
  const lightInk = pickLightModeInk(bg);
  const baseFg = hasBgOverride && !ov.fg
    ? (light ? lightInk : "#ffffff")
    : normalizeHex(ov.fg || raw.fg, light ? lightInk : "#ffffff");

  const sidebar = raw.sidebar && !hasBgOverride ? raw.sidebar : mixHex(bg, baseFg, light ? 0.95 : 0.96);
  const card = raw.card && !hasBgOverride ? raw.card : (light ? mixHex(bg, "#ffffff", 0.35) : mixHex(bg, baseFg, 0.93));
  const secondary = raw.secondary && !hasBgOverride ? raw.secondary : mixHex(bg, baseFg, light ? 0.92 : 0.89);
  const muted = raw.muted && !hasBgOverride ? raw.muted : mixHex(bg, baseFg, light ? 0.94 : 0.92);
  const composerBg = raw.composerBg && !hasBgOverride ? raw.composerBg : (light ? mixHex(bg, "#ffffff", 0.28) : mixHex(bg, baseFg, 0.93));
  const inputBg = raw.inputBg && !hasBgOverride ? raw.inputBg : mixHex(bg, baseFg, light ? 0.96 : 0.95);
  const inputFocusBg = raw.inputFocusBg && !hasBgOverride ? raw.inputFocusBg : (light ? "#ffffff" : mixHex(bg, baseFg, 0.90));
  const border = raw.border && !hasBgOverride ? raw.border : mixHex(baseFg, bg, light ? 0.18 : 0.15);
  const inputBorder = mixHex(baseFg, bg, light ? 0.24 : 0.22);
  const composerBorder = mixHex(baseFg, bg, light ? 0.22 : 0.20);

  const contrastTarget = light ? lightInk : "#ffffff";
  let fg = ensureContrast(baseFg, card, light ? 5.5 : 4.5, contrastTarget);
  fg = ensureContrast(fg, bg, light ? 5.5 : 4.5, contrastTarget);
  let fgMuted = ensureContrast(mixHex(fg, bg, light ? 0.72 : 0.80), card, 4.5, fg);
  fgMuted = ensureContrast(fgMuted, bg, 4.5, fg);
  const placeholder = ensureContrast(mixHex(fg, inputBg, 0.70), inputBg, 4.5, fg);

  const sidebarActive = ensureSurfaceContrast(
    raw.sidebarActive && !hasBgOverride ? raw.sidebarActive : mixHex(accent, bg, light ? 0.14 : 0.18),
    fg,
    6.0
  );
  const hoverBg = ensureSurfaceContrast(
    raw.hoverBg && !hasBgOverride ? raw.hoverBg : mixHex(accent, bg, light ? 0.12 : 0.20),
    fg,
    6.0
  );
  const hoverFg = ensureContrast(fg, hoverBg, 6.0, pickContrastFg(hoverBg, lightInk, "#ffffff"));
  const selectedBg = ensureSurfaceContrast(raw.selectedBg && !hasBgOverride ? raw.selectedBg : sidebarActive, fg, 6.0);
  const selectedFg = ensureContrast(fg, selectedBg, 6.0, pickContrastFg(selectedBg, lightInk, "#ffffff"));
  const accentHover = ensureSurfaceContrast(mixHex(accent, bg, light ? 0.16 : 0.24), fg, 5.0);
  let linkColor = contrastRatio(accent, bg) >= 4.5 && contrastRatio(accent, card) >= 4.5 ? accent : ensureContrast(accent, card, 4.5, fg);
  linkColor = ensureContrast(linkColor, bg, 4.5, fg);
  const newChatBg = ensureSurfaceContrast(light ? mixHex(accent, "#ffffff", 0.12) : mixHex(accent, bg, 0.16), fg, 4.5);
  const newChatBorder = mixHex(accent, bg, 0.34);
  const newChatFg = pickContrastFg(newChatBg, lightInk, "#ffffff");
  const sshPillBg = ensureSurfaceContrast(light ? mixHex(accent, bg, 0.12) : mixHex(accent, bg, 0.14), fg, 4.5);
  const sshPillBorder = mixHex(accent, bg, 0.30);
  const sshPillFg = pickContrastFg(sshPillBg, lightInk, "#ffffff");
  const accentFg = pickAccentFg(accent);

  return {
    name: raw.name,
    label: raw.label,
    description: raw.description || "",
    native: Boolean(raw.native),
    light,
    bg,
    background: bg,
    sidebar,
    sidebarActive,
    hoverBg,
    hoverFg,
    selectedBg,
    selectedFg,
    accentHover,
    linkColor,
    newChatBg,
    newChatBorder,
    newChatFg,
    composerBg,
    composerBorder,
    sshPillBg,
    sshPillBorder,
    sshPillFg,
    inputBg,
    inputFocusBg,
    inputBorder,
    placeholder,
    card,
    secondary,
    muted,
    border,
    fg,
    fgMuted,
    accent,
    accentFg,
    ribbon,
    recommendedBg: raw.recommendedBg || null,
    wallpaper: raw.recommendedBg || "threads",
    pointer: "subtle",
    glass: true,
    browserTabs: "top",
    sidebarSide: "left",
  };
}

export const THEME_PRESETS = Object.freeze(RAW_THEME_PRESETS.map((raw) => Object.freeze(derivePresetTokens(raw))));

export function resolvePreset(nameOrPreset) {
  if (nameOrPreset && typeof nameOrPreset === "object" && nameOrPreset.name) {
    const canonical = PRESET_ALIASES[nameOrPreset.name] || nameOrPreset.name;
    return THEME_PRESETS.find((t) => t.name === canonical) || nameOrPreset;
  }
  const key = String(nameOrPreset || CSG_DEFAULT_APPEARANCE.theme).trim().toLowerCase();
  const canonical = PRESET_ALIASES[key] || key;
  return THEME_PRESETS.find((t) => t.name === canonical) || THEME_PRESETS[0];
}

export function resolveThemeTokens(presetOrName, customOpts) {
  const opts = customOpts && typeof customOpts === "object" ? customOpts : {};
  const ov = {};
  const bgOv = opts.bgOverride || opts.bg || opts.background;
  const accentOv = opts.accentOverride || opts.accent;
  const ribbonOv = opts.ribbonOverride || opts.ribbon;
  if (bgOv && HEX_RE.test(String(bgOv).trim())) ov.bg = bgOv;
  if (accentOv && HEX_RE.test(String(accentOv).trim())) ov.accent = accentOv;
  if (ribbonOv && HEX_RE.test(String(ribbonOv).trim())) ov.ribbon = ribbonOv;
  if (
    Object.keys(ov).length === 0 &&
    presetOrName &&
    typeof presetOrName === "object" &&
    presetOrName.bg &&
    presetOrName.accent &&
    presetOrName.sidebar
  ) {
    return presetOrName;
  }
  const preset = resolvePreset(presetOrName);
  if (Object.keys(ov).length === 0) return preset;
  const raw = RAW_THEME_PRESETS.find((p) => p.name === preset.name) || preset;
  return derivePresetTokens(raw, ov);
}

export function buildThemeCss(presetOrName, customOpts) {
  const t = resolveThemeTokens(presetOrName, customOpts);
  const codeFg = t.name === "tmobile-card"
    ? "#f472b6"
    : (t.light ? t.accent : `color-mix(in srgb, ${t.accent} 55%, #ffffff)`);
  const glassHighlight = t.light ? "rgba(255, 255, 255, 0.85)" : "rgba(255, 255, 255, 0.09)";
  const selBlue = t.native ? "#2f71e3" : t.accent;
  const hoverBg = t.hoverBg || t.selectedBg;
  const hoverFg = t.hoverFg || t.fg;
  const selectedBg = t.selectedBg || t.sidebarActive;
  const selectedFg = t.selectedFg || t.fg;
  const accentHover = t.accentHover || hoverBg;
  const linkColor = t.linkColor || t.accent;
  const dividerBg = t.light ? "rgba(0, 0, 0, 0.08)" : "rgba(255, 255, 255, 0.08)";
  const trackBg = t.light ? "rgba(0, 0, 0, 0.14)" : "rgba(255, 255, 255, 0.14)";
  return `:root, html.agy-custom-theme-active, html.agy-custom-theme-active body, html.agy-custom-theme-active body.dark, body[data-agy-theme], body[data-agy-theme].dark, body[data-csg-theme="${t.name}"], [data-csg-theme="${t.name}"] {
  --agy-theme-bg: ${t.bg};
  --agy-theme-sidebar: ${t.sidebar};
  --agy-theme-sidebar-active: ${selectedBg};
  --agy-theme-hover-bg: ${hoverBg};
  --agy-theme-hover-fg: ${hoverFg};
  --agy-theme-selected-bg: ${selectedBg};
  --agy-theme-selected-fg: ${selectedFg};
  --agy-theme-new-chat-bg: ${t.newChatBg};
  --agy-theme-new-chat-border: ${t.newChatBorder};
  --agy-theme-new-chat-fg: ${t.newChatFg};
  --agy-theme-composer-bg: ${t.composerBg};
  --agy-theme-composer-border: ${t.composerBorder};
  --agy-theme-ssh-pill-bg: ${t.sshPillBg};
  --agy-theme-ssh-pill-border: ${t.sshPillBorder};
  --agy-theme-ssh-pill-fg: ${t.sshPillFg};
  --agy-theme-input-bg: ${t.inputBg};
  --agy-theme-input-focus-bg: ${t.inputFocusBg};
  --agy-theme-input-border: ${t.inputBorder};
  --agy-theme-placeholder: ${t.placeholder};
  --agy-theme-card: ${t.card};
  --agy-theme-surface: ${t.card};
  --agy-theme-raised: ${t.secondary};
  --agy-theme-secondary: ${t.secondary};
  --agy-theme-muted: ${t.muted};
  --agy-theme-border: ${t.border};
  --agy-theme-fg: ${t.fg};
  --agy-theme-fg-muted: ${t.fgMuted};
  --agy-theme-accent: ${t.accent};
  --agy-theme-accent-fg: ${t.accentFg};
  --agy-theme-link: ${linkColor};
  --agy-theme-ribbon: ${t.ribbon};
  --agy-theme-code: ${codeFg};
  --code-foreground: ${codeFg};
  --agy-hover-bg: ${hoverBg};
  --agy-hover-fg: ${hoverFg};
  --agy-text: ${t.fg};
  --agy-accent: ${t.accent};
  --body-background: ${t.bg} !important;
  --background: ${t.bg} !important;
  --color-background: ${t.bg} !important;
  --shell: ${t.bg} !important;
  --shell-canvas: ${t.bg} !important;
  --bg-primary: ${t.bg} !important;
  --bg-secondary: ${t.card} !important;
  --bg-tertiary: ${t.secondary} !important;
  --sidebar: ${t.sidebar} !important;
  --color-sidebar: ${t.sidebar} !important;
  --sidebar-secondary: ${selectedBg} !important;
  --color-sidebar-secondary: ${selectedBg} !important;
  --sidebar-accent: ${hoverBg} !important;
  --sidebar-accent-foreground: ${hoverFg} !important;
  --color-sidebar-accent: ${hoverBg} !important;
  --color-sidebar-accent-foreground: ${hoverFg} !important;
  --sidebar-muted: ${t.fgMuted} !important;
  --color-sidebar-muted: ${t.fgMuted} !important;
  --sidebar-foreground: ${t.fg} !important;
  --sidebar-border: ${t.border} !important;
  --card: ${t.card} !important;
  --color-card: ${t.card} !important;
  --card-border: ${t.border} !important;
  --color-card-border: ${t.border} !important;
  --card-foreground: ${t.fg} !important;
  --popover: ${t.card} !important;
  --popover-foreground: ${t.fg} !important;
  --glass: ${t.composerBg} !important;
  --glass-border: ${t.composerBorder} !important;
  --glass-highlight: ${glassHighlight} !important;
  --onyx-raised: ${t.composerBg} !important;
  --onyx-selected: ${selectedBg} !important;
  --onyx-frame: ${t.bg} !important;
  --secondary: ${t.secondary} !important;
  --color-secondary: ${t.secondary} !important;
  --secondary-foreground: ${t.fg} !important;
  --color-secondary-foreground: ${t.fg} !important;
  --muted: ${t.muted} !important;
  --color-muted: ${t.muted} !important;
  --muted-foreground: ${t.fgMuted} !important;
  --color-muted-foreground: ${t.fgMuted} !important;
  --placeholder: ${t.placeholder} !important;
  --color-placeholder: ${t.placeholder} !important;
  --foreground: ${t.fg} !important;
  --color-foreground: ${t.fg} !important;
  --text-primary: ${t.fg} !important;
  --text-secondary: ${t.fgMuted} !important;
  --text-muted: ${t.fgMuted} !important;
  --border: ${t.border} !important;
  --color-border: ${t.border} !important;
  --input: ${t.inputBg} !important;
  --bg-input: ${t.inputBg} !important;
  --bg-hover: ${hoverBg} !important;
  --hover-bg: ${hoverBg} !important;
  --hover-fg: ${hoverFg} !important;
  --surface-hover: ${hoverBg} !important;
  --focus-ring-color: ${t.accent} !important;
  --ring: ${t.accent} !important;
  --primary: ${t.accent} !important;
  --color-primary: ${t.accent} !important;
  --primary-foreground: ${t.accentFg} !important;
  --color-primary-foreground: ${t.accentFg} !important;
  --cta: ${t.accent} !important;
  --cta-foreground: ${t.accentFg} !important;
  --accent: ${hoverBg} !important;
  --color-accent: ${hoverBg} !important;
  --accent-foreground: ${hoverFg} !important;
  --color-accent-foreground: ${hoverFg} !important;
  --accent-hover: ${accentHover} !important;
  --link: ${linkColor} !important;
  --color-link: ${linkColor} !important;
  --ribbon: ${t.ribbon};
  --agy-m3-accent: ${t.accent} !important;
  --agy-m3-accent-fg: ${t.accentFg} !important;
  --agy-m3-text: ${t.fg} !important;
  --agy-m3-text-muted: ${t.fgMuted} !important;
  --agy-m3-surface: ${t.card} !important;
  --agy-m3-surface-subtle: ${t.secondary} !important;
  --agy-m3-surface-hover: ${hoverBg} !important;
  --agy-m3-surface-active: ${selectedBg} !important;
  --agy-m3-input-bg: ${t.inputBg} !important;
  --agy-m3-border: ${t.border} !important;
  --agy-m3-divider: ${dividerBg} !important;
  --agy-m3-track: ${trackBg} !important;
  --csg-selection-blue: ${selBlue} !important;
  --csg-selection-ring: color-mix(in srgb, ${selBlue} 35%, transparent) !important;
  --csg-selection-tint: color-mix(in srgb, ${selBlue} 10%, transparent) !important;
  color-scheme: ${t.light ? "light" : "dark"};
}
html.agy-custom-theme-active.agy-bg-active,
html.agy-custom-theme-active.agy-bg-active body,
html.agy-custom-theme-active.agy-bg-active body[data-agy-theme],
html.agy-custom-theme-active.agy-bg-active [data-theme] {
  --body-background: transparent !important;
  --background: transparent !important;
  --color-background: transparent !important;
  --shell: transparent !important;
  --shell-canvas: transparent !important;
  --bg-primary: transparent !important;
}
html.agy-custom-theme-active.agy-bg-active.agy-bg-glass,
html.agy-custom-theme-active.agy-bg-active.agy-bg-glass body,
html.agy-custom-theme-active.agy-bg-active.agy-bg-glass body[data-agy-theme] {
  --sidebar: color-mix(in srgb, ${t.sidebar} ${t.light ? "92%" : "60%"}, transparent) !important;
  --color-sidebar: color-mix(in srgb, ${t.sidebar} ${t.light ? "92%" : "60%"}, transparent) !important;
  --sidebar-secondary: color-mix(in srgb, ${selectedBg} ${t.light ? "92%" : "82%"}, transparent) !important;
  --color-sidebar-secondary: color-mix(in srgb, ${selectedBg} ${t.light ? "92%" : "82%"}, transparent) !important;
  --onyx-selected: color-mix(in srgb, ${selectedBg} ${t.light ? "92%" : "82%"}, transparent) !important;
  --card: color-mix(in srgb, ${t.card} ${t.light ? "94%" : "66%"}, transparent) !important;
  --color-card: color-mix(in srgb, ${t.card} ${t.light ? "94%" : "66%"}, transparent) !important;
  --secondary: color-mix(in srgb, ${t.secondary} ${t.light ? "92%" : "64%"}, transparent) !important;
  --color-secondary: color-mix(in srgb, ${t.secondary} ${t.light ? "92%" : "64%"}, transparent) !important;
}
html.agy-custom-theme-active [role="dialog"],
html.agy-custom-theme-active [role="alertdialog"],
html.agy-custom-theme-active [role="menu"],
html.agy-custom-theme-active [role="listbox"] {
  background-color: ${t.bg} !important;
  color: ${t.fg} !important;
  border-color: ${t.border} !important;
  --background: ${t.bg} !important;
  --color-background: ${t.bg} !important;
  --shell: ${t.bg} !important;
  --bg-primary: ${t.bg} !important;
  --bg-secondary: ${t.card} !important;
  --bg-tertiary: ${t.secondary} !important;
  --sidebar: ${t.sidebar} !important;
  --color-sidebar: ${t.sidebar} !important;
  --card: ${t.card} !important;
  --color-card: ${t.card} !important;
  --popover: ${t.card} !important;
  --secondary: ${t.secondary} !important;
  --muted: ${t.muted} !important;
  --border: ${t.border} !important;
  --foreground: ${t.fg} !important;
  --text-primary: ${t.fg} !important;
  --muted-foreground: ${t.fgMuted} !important;
  --text-muted: ${t.fgMuted} !important;
  --primary: ${t.accent} !important;
}
html.agy-custom-theme-active.agy-bg-active.agy-bg-glass [role="dialog"],
html.agy-custom-theme-active.agy-bg-active.agy-bg-glass [role="alertdialog"] {
  background-color: color-mix(in srgb, ${t.bg} ${t.light ? "95%" : "74%"}, transparent) !important;
  backdrop-filter: blur(min(var(--agy-panel-blur, 12px), 12px)) !important;
  -webkit-backdrop-filter: blur(min(var(--agy-panel-blur, 12px), 12px)) !important;
  border: 1px solid ${t.border} !important;
}
html.agy-custom-theme-active.agy-bg-active.agy-bg-glass [role="menu"],
html.agy-custom-theme-active.agy-bg-active.agy-bg-glass [role="listbox"],
html.agy-custom-theme-active.agy-bg-active.agy-bg-glass #agy-account-menu {
  background-color: color-mix(in srgb, ${t.card} 94%, transparent) !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
  border: 1px solid ${t.border} !important;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.32) !important;
}
html.agy-custom-theme-active [role="dialog"] button[aria-selected="true"],
html.agy-custom-theme-active [role="dialog"] button[data-state="active"],
html.agy-custom-theme-active [role="dialog"] button[aria-current="page"],
html.agy-custom-theme-active [role="dialog"] .settings-nav button.is-active,
html.agy-custom-theme-active [role="dialog"] [role="tab"][aria-selected="true"] {
  background-color: ${selectedBg} !important;
  color: ${selectedFg} !important;
}
html.agy-custom-theme-active [role="dialog"] button[aria-selected="true"] *,
html.agy-custom-theme-active [role="dialog"] button[data-state="active"] *,
html.agy-custom-theme-active [role="dialog"] button[aria-current="page"] *,
html.agy-custom-theme-active [role="dialog"] .settings-nav button.is-active *,
html.agy-custom-theme-active [role="dialog"] [role="tab"][aria-selected="true"] * {
  color: ${selectedFg} !important;
}
html.agy-custom-theme-active [role="dialog"] [role="switch"][aria-checked="true"],
html.agy-custom-theme-active [role="dialog"] [role="switch"][data-state="checked"] {
  background-color: ${t.accent} !important;
}
html.agy-custom-theme-active a:not(.agy-tabstrip-action):not([role="tab"]):not(.text-foreground):not([data-testid="plugins-tabs"] > a):not([data-testid="mcp-hub-tabs"] > a):not([data-testid="customization-card"] a) {
  color: ${linkColor} !important;
}
html.agy-custom-theme-active a:not(.agy-tabstrip-action):not([role="tab"]):not(.text-foreground):not([data-testid="plugins-tabs"] > a):not([data-testid="mcp-hub-tabs"] > a):not([data-testid="customization-card"] a):hover,
html.agy-custom-theme-active a:not(.agy-tabstrip-action):not([role="tab"]):not(.text-foreground):not([data-testid="plugins-tabs"] > a):not([data-testid="mcp-hub-tabs"] > a):not([data-testid="customization-card"] a):focus-visible {
  color: ${hoverFg} !important;
  text-decoration: underline;
  text-underline-offset: 2px;
}
html.agy-custom-theme-active aside button:not(.agy-btn-primary):not([role="switch"]):hover,
html.agy-custom-theme-active aside a:hover,
html.agy-custom-theme-active aside [role="button"]:hover,
html.agy-custom-theme-active nav button:not(.agy-btn-primary):not([role="switch"]):hover,
html.agy-custom-theme-active nav a:hover,
html.agy-custom-theme-active nav [role="button"]:hover,
html.agy-custom-theme-active .sidebar button:not(.agy-btn-primary):not([role="switch"]):hover,
html.agy-custom-theme-active .agy-sidebar-row:hover,
html.agy-custom-theme-active .agy-sidebar-row:focus-visible,
html.agy-custom-theme-active [data-testid="conversation-row-history"]:hover,
html.agy-custom-theme-active [data-testid="conversation-row-history"]:focus-visible,
html.agy-custom-theme-active [role="dialog"] .settings-sidebar button:not([role="switch"]):hover,
html.agy-custom-theme-active [role="dialog"] > aside button:not([role="switch"]):hover,
html.agy-custom-theme-active [role="dialog"] > nav button:not([role="switch"]):hover,
html.agy-custom-theme-active [role="dialog"] [role="tab"]:hover,
html.agy-custom-theme-active [role="dialog"] [role="tab"]:focus-visible,
html.agy-custom-theme-active [role="dialog"] button:not(.agy-btn-primary):not(.agy-theme-card):not(.agy-bg-card):not(.agy-color-swatch):not(.agy-accent-swatch):not(.agy-color-swatch-btn):not(.agy-bg-color):not(.agy-m3-remove-btn):not([role="switch"]):not([data-ap-bg-upload]):not([class*="bg-red-"]):hover,
html.agy-custom-theme-active [role="dialog"] button:not(.agy-btn-primary):not(.agy-theme-card):not(.agy-bg-card):not(.agy-color-swatch):not(.agy-accent-swatch):not(.agy-color-swatch-btn):not(.agy-bg-color):not(.agy-m3-remove-btn):not([role="switch"]):not([data-ap-bg-upload]):not([class*="bg-red-"]):focus-visible,
html.agy-custom-theme-active [role="menu"] [role="menuitem"]:hover,
html.agy-custom-theme-active [role="menu"] [role="menuitem"][data-highlighted],
html.agy-custom-theme-active [role="menu"] [role="menuitem"][aria-expanded="true"],
html.agy-custom-theme-active [role="menu"] [role="menuitem"]:focus-visible,
html.agy-custom-theme-active [role="menu"] button:not(.agy-m3-remove-btn):not([class*="bg-red-"]):hover,
html.agy-custom-theme-active [role="listbox"] [role="option"]:hover,
html.agy-custom-theme-active [role="listbox"] [role="option"][data-highlighted],
html.agy-custom-theme-active [role="listbox"] [role="option"]:focus-visible,
html.agy-custom-theme-active [role="menuitem"]:hover,
html.agy-custom-theme-active [role="menuitem"][data-highlighted],
html.agy-custom-theme-active [role="option"]:hover,
html.agy-custom-theme-active [role="option"][data-highlighted],
html.agy-custom-theme-active li[role="option"]:hover,
html.agy-custom-theme-active li[role="menuitem"]:hover {
  background: ${hoverBg} !important;
  background-color: ${hoverBg} !important;
  color: ${hoverFg} !important;
}
html.agy-custom-theme-active aside button:not(.agy-btn-primary):not([role="switch"]):hover *,
html.agy-custom-theme-active aside a:hover *,
html.agy-custom-theme-active aside [role="button"]:hover *,
html.agy-custom-theme-active nav button:not(.agy-btn-primary):not([role="switch"]):hover *,
html.agy-custom-theme-active nav a:hover *,
html.agy-custom-theme-active nav [role="button"]:hover *,
html.agy-custom-theme-active .agy-sidebar-row:hover *,
html.agy-custom-theme-active [data-testid="conversation-row-history"]:hover *,
html.agy-custom-theme-active [role="dialog"] .settings-sidebar button:not([role="switch"]):hover *,
html.agy-custom-theme-active [role="dialog"] [role="tab"]:hover *,
html.agy-custom-theme-active [role="menu"] [role="menuitem"]:hover *,
html.agy-custom-theme-active [role="menu"] [role="menuitem"][data-highlighted] *,
html.agy-custom-theme-active [role="listbox"] [role="option"]:hover *,
html.agy-custom-theme-active [role="listbox"] [role="option"][data-highlighted] * {
  color: ${hoverFg} !important;
}
html.agy-custom-theme-active aside a:hover,
html.agy-custom-theme-active aside a:focus-visible {
  text-decoration: underline;
  text-underline-offset: 2px;
}
html.agy-custom-theme-active .agy-sidebar-row[data-selected="true"],
html.agy-custom-theme-active .agy-sidebar-row[aria-selected="true"],
html.agy-custom-theme-active [data-testid="conversation-row-history"][data-selected="true"],
html.agy-custom-theme-active [data-testid="conversation-row-history"][aria-selected="true"],
html.agy-custom-theme-active [role="option"][aria-selected="true"],
html.agy-custom-theme-active [role="menuitem"][aria-selected="true"],
html.agy-custom-theme-active [role="tab"][aria-selected="true"] {
  background-color: ${selectedBg} !important;
  color: ${selectedFg} !important;
}
html.agy-custom-theme-active .agy-sidebar-row[data-selected="true"] *,
html.agy-custom-theme-active .agy-sidebar-row[aria-selected="true"] *,
html.agy-custom-theme-active [data-testid="conversation-row-history"][data-selected="true"] *,
html.agy-custom-theme-active [data-testid="conversation-row-history"][aria-selected="true"] *,
html.agy-custom-theme-active [role="option"][aria-selected="true"] *,
html.agy-custom-theme-active [role="menuitem"][aria-selected="true"] *,
html.agy-custom-theme-active [role="tab"][aria-selected="true"] * {
  color: ${selectedFg} !important;
}
html.agy-custom-theme-active .agy-btn-primary:hover,
html.agy-custom-theme-active .agy-btn-primary:focus-visible {
  background-color: ${t.accent} !important;
  color: ${t.accentFg} !important;
  filter: brightness(1.06);
}`;
}

export function applyThemeToDocument(presetOrName, customOpts) {
  if (typeof document === "undefined") return null;
  const opts = customOpts && typeof customOpts === "object" ? customOpts : {};
  const t = resolveThemeTokens(presetOrName, opts);
  let styleEl = document.getElementById("agy-theme-style") || document.querySelector('style[data-role="agy-theme-style"]');
  if (!styleEl) {
    styleEl = document.createElement("style");
    styleEl.id = "agy-theme-style";
    styleEl.setAttribute("data-role", "agy-theme-style");
    document.head.appendChild(styleEl);
  }
  const cssText = buildThemeCss(t, opts);
  if (styleEl.textContent !== cssText) {
    styleEl.textContent = cssText;
  }
  const useGlass = opts.glass !== undefined ? Boolean(opts.glass) : true;
  document.documentElement.classList.add("agy-custom-theme-active", "agy-bg-active");
  document.documentElement.classList.toggle("agy-bg-glass", useGlass);
  document.documentElement.classList.toggle("dark", !t.light);
  document.documentElement.classList.toggle("agy-theme-dark", !t.light);
  document.documentElement.classList.toggle("agy-theme-light", t.light);
  document.documentElement.style.colorScheme = t.light ? "light" : "dark";
  document.documentElement.setAttribute("data-csg-theme", t.name);
  document.documentElement.setAttribute("data-agy-theme", t.name);
  document.documentElement.style.setProperty("--agy-panel-blur", useGlass ? "10px" : "0px");
  if (document.body) {
    document.body.classList.toggle("dark", !t.light);
    document.body.classList.toggle("light", Boolean(t.light));
    document.body.setAttribute("data-agy-theme", t.name);
    document.body.setAttribute("data-csg-theme", t.name);
  }
  const themeRoot = document.getElementById("csg-theme-root");
  if (themeRoot) {
    themeRoot.classList.toggle("dark", !t.light);
  }
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      const bootPayload = JSON.stringify({
        theme: t.name,
        rawTheme: typeof presetOrName === "string" ? presetOrName : t.name,
        light: Boolean(t.light),
        glass: useGlass,
        bg: t.bg,
        css: cssText,
      });
      window.localStorage.setItem("csg.theme.boot.v1", bootPayload);
    }
  } catch {}
  return t;
}

export function applySavedAppearanceFromStorage() {
  if (typeof window === "undefined" || typeof document === "undefined") return null;
  let saved = {};
  try {
    if (window.localStorage) {
      const raw = window.localStorage.getItem("csg.settings.state.v1");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") saved = parsed;
      }
    }
  } catch {}

  const themeName = saved.theme || CSG_DEFAULT_APPEARANCE.theme;
  const customOpts = {
    bgOverride: saved.bgOverride || "",
    accentOverride: saved.accentOverride || "",
    ribbonOverride: saved.ribbonOverride || "",
    glass: saved.glass !== undefined ? Boolean(saved.glass) : CSG_DEFAULT_APPEARANCE.glass,
  };
  const resolved = applyThemeToDocument(themeName, customOpts);
  const defaultWp = resolved && resolved.recommendedBg
    ? resolved.recommendedBg
    : (resolved && (resolved.native || resolved.light) ? "none" : CSG_DEFAULT_APPEARANCE.wallpaper);
  const wallpaper = saved.wallpaper || defaultWp;
  if (wallpaper) {
    document.documentElement.setAttribute("data-agy-wallpaper", String(wallpaper));
  }
  const tabPos = String(saved.browserTabs || CSG_DEFAULT_APPEARANCE.browserTabs || "top");
  const tabbarEnabled = (saved.showBrowserTabBar !== undefined ? Boolean(saved.showBrowserTabBar) : true) && tabPos !== "off";
  const sidebarPos = String(saved.sidebarPosition || CSG_DEFAULT_APPEARANCE.sidebar || "left");
  const sidebarVisible = saved.sidebarVisible !== undefined ? Boolean(saved.sidebarVisible) : true;
  document.documentElement.setAttribute("data-agy-tabbar-enabled", tabbarEnabled ? "1" : "0");
  document.documentElement.setAttribute("data-agy-tabbar-pos", tabPos);
  document.documentElement.setAttribute("data-agy-browser-tabs", tabPos);
  document.documentElement.setAttribute("data-agy-sidebar", sidebarPos);
  document.documentElement.setAttribute("data-agy-sidebar-visible", sidebarVisible ? "1" : "0");

  try {
    let storage = null;
    try {
      storage = window.localStorage;
    } catch {}
    const festive = resolveFestivePrefs(storage);
    let festiveStyle = document.querySelector('style[data-role="agy-festive-style"]');
    if (!festiveStyle) {
      festiveStyle = document.createElement("style");
      festiveStyle.setAttribute("data-role", "agy-festive-style");
      document.head.appendChild(festiveStyle);
    }
    const rules = [];
    const tidAttr = "data-" + "testid";
    if (festive.snow === false) {
      rules.push(`html body [${tidAttr}="holiday-snow-overlay"] { display: none; }`);
    }
    if (festive.frost === false) {
      rules.push(`html body [${tidAttr}="holiday-frost-overlay"], html body [${tidAttr}="holiday-frost-dismiss-button"] { display: none; }`);
    }
    if (festive.christmasHat === false) {
      rules.push(`html body [${tidAttr}^="holiday-hat-"] { display: none; }`);
    }
    festiveStyle.textContent = rules.join("\n");
  } catch {}

  try {
    if (resolved) {
      window.dispatchEvent(new CustomEvent("csg:theme-changed", {
        detail: {
          theme: resolved.name,
          wallpaper,
          recommendedBg: resolved.recommendedBg || null,
          bgColor: resolved.bg,
          ribbonColor: resolved.ribbon,
          accent: resolved.accent,
          glass: customOpts.glass,
          pointer: saved.pointer || CSG_DEFAULT_APPEARANCE.pointer,
        },
      }));
      window.dispatchEvent(new CustomEvent("csg:wallpaper-changed", {
        detail: { id: wallpaper, wallpaper },
      }));
    }
  } catch {}
  return resolved;
}

if (typeof window !== "undefined" && typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      applySavedAppearanceFromStorage();
    }, { once: true });
  } else {
    applySavedAppearanceFromStorage();
  }
}
