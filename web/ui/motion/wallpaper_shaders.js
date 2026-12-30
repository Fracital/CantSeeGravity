/*
 * Live WebGL fragment shaders and 2D Canvas physics engines ported from
 * /home/user/.local/share/antigravity-patch/backgrounds.js.
 * Loaded lazily by web/ui/shell/shell_hydrate.js via import("/ui/motion/wallpaper_shaders.js").
 * Staged to /ui/motion/wallpaper_shaders.js by scripts/stage_ui_modules.mjs.
 * Plain ASCII only.
 */

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function hexToRgb01(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || "").trim());
  if (!m) return [0.031, 0.031, 0.039];
  const n = parseInt(m[1], 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function rgbToHsl(r, g, b) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  const l = (max + min) * 0.5;
  if (d === 0) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  h *= 60;
  if (h < 0) h += 360;
  return [h, s, l];
}

function hslToRgb01(h, s, l) {
  const hh = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
  const m = l - c * 0.5;
  let r = 0;
  let g = 0;
  let b = 0;
  if (hh < 60) { r = c; g = x; }
  else if (hh < 120) { r = x; g = c; }
  else if (hh < 180) { g = c; b = x; }
  else if (hh < 240) { g = x; b = c; }
  else if (hh < 300) { r = x; b = c; }
  else { r = c; b = x; }
  return [clamp01(r + m), clamp01(g + m), clamp01(b + m)];
}

function rgbToCss(rgb, alpha) {
  const r = Math.round(clamp01(rgb[0]) * 255);
  const g = Math.round(clamp01(rgb[1]) * 255);
  const b = Math.round(clamp01(rgb[2]) * 255);
  if (alpha === undefined || alpha >= 1) return `rgb(${r}, ${g}, ${b})`;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function computeShaderPalette(accentHex, isLight, bgColorHex = "", ribbonColorHex = "") {
  const hasCustomBg = Boolean(bgColorHex);
  const hasCustomRibbon = Boolean(ribbonColorHex);
  const bg = hasCustomBg
    ? hexToRgb01(bgColorHex)
    : isLight
      ? [0.961, 0.961, 0.957]
      : [0.031, 0.031, 0.039];

  const accentRgb = hexToRgb01(accentHex);

  if (hasCustomRibbon) {
    const [rr, rg, rb] = hexToRgb01(ribbonColorHex);
    const [rh, rs, rl] = rgbToHsl(rr, rg, rb);
    if (rs < 0.12) {
      const warm = [
        clamp01(rr * 0.96 + (rl > 0.5 ? 0.03 : 0.08)),
        clamp01(rg * 0.96 + (rl > 0.5 ? 0.03 : 0.08)),
        clamp01(rb * 0.98 + (rl > 0.5 ? 0.02 : 0.10)),
      ];
      const cool = [
        clamp01(rr * 0.88 + (rl > 0.5 ? 0.04 : 0.14)),
        clamp01(rg * 0.88 + (rl > 0.5 ? 0.04 : 0.14)),
        clamp01(rb * 0.92 + (rl > 0.5 ? 0.04 : 0.16)),
      ];
      return { main: [rr, rg, rb], warm, cool, bg, ribbon: [rr, rg, rb], accent: accentRgb };
    }
    return {
      main: [rr, rg, rb],
      warm: hslToRgb01(rh + 24, clamp01(Math.max(0.25, Math.min(0.95, rs))), clamp01(Math.max(0.2, Math.min(0.92, rl + 0.04)))),
      cool: hslToRgb01(rh - 24, clamp01(Math.max(0.2, Math.min(0.9, rs * 0.9))), clamp01(Math.max(0.15, Math.min(0.85, rl - 0.06)))),
      bg,
      ribbon: [rr, rg, rb],
      accent: accentRgb,
    };
  }

  const [r, g, b] = accentRgb;
  const [h, s] = rgbToHsl(r, g, b);
  if (s < 0.12) {
    const bgLum = 0.299 * bg[0] + 0.587 * bg[1] + 0.114 * bg[2];
    const useDarkForeground = hasCustomBg ? bgLum > 0.72 : isLight;
    if (useDarkForeground) {
      const main = [0.247, 0.247, 0.275];
      return { main, warm: [0.322, 0.322, 0.357], cool: [0.443, 0.443, 0.478], bg, ribbon: main, accent: accentRgb };
    }
    const main = [0.957, 0.961, 0.965];
    return { main, warm: [0.831, 0.831, 0.847], cool: [0.545, 0.553, 0.580], bg, ribbon: main, accent: accentRgb };
  }
  const L = isLight && !hasCustomBg ? 0.42 : 0.62;
  const S = Math.max(0.35, Math.min(0.78, s * 0.85));
  const main = hslToRgb01(h, S, L);
  return {
    main,
    warm: hslToRgb01(h + 32, S, L),
    cool: hslToRgb01(h - 32, S * 0.9, L - 0.06),
    bg,
    ribbon: main,
    accent: accentRgb,
  };
}

export const WALLPAPER_PRESETS = Object.freeze({
  none: { shader: "none", p: [1.0, 0.24, 1.0] },
  "custom-wallpaper": { shader: "wallpaper", p: [1.0, 0.24, 1.0] },
  threads: { shader: "threads", p: [1.05, 0.6, 1.0] },
  "tmobile-velvet": { shader: "tmobile-velvet", p: [1.0, 0.42, 1.0] },
  "acid-squares": { shader: "dither", p: [1.8, 0.22, 1.0] },
  "aero-shards": { shader: "silk", p: [1.5, 0.30, 1.3] },
  antigravity: { shader: "2d-antigravity", p: [1.0, 0.25, 1.0] },
  aurora: { shader: "aurora", p: [1.0, 0.22, 1.0] },
  balatro: { shader: "balatro", p: [1.0, 0.20, 1.0] },
  ballpit: { shader: "2d-antigravity", p: [1.4, 0.25, 1.0] },
  beams: { shader: "beams", p: [1.0, 0.45, 1.0] },
  "color-bends": { shader: "color-bends", p: [1.0, 0.22, 1.0] },
  "crt-warp": { shader: "crt-warp", p: [1.0, 0.35, 1.0] },
  "dark-veil": { shader: "dark-veil", p: [1.0, 0.18, 1.0] },
  dither: { shader: "dither", p: [1.0, 0.16, 1.0] },
  "dot-field": { shader: "2d-dots", p: [1.0, 0.25, 1.0] },
  "dot-grid": { shader: "2d-dots", p: [1.3, 0.35, 1.0] },
  "faulty-terminal": { shader: "crt-warp", p: [1.8, 0.50, 1.2] },
  ferrofluid: { shader: "liquid-chrome", p: [1.5, 0.32, 1.2] },
  "floating-lines": { shader: "waves", p: [1.2, 0.45, 1.0] },
  "flux-lines": { shader: "waves", p: [1.6, 0.60, 1.2] },
  galaxy: { shader: "galaxy", p: [1.0, 0.18, 1.0] },
  "ghost-fibers": { shader: "silk", p: [1.8, 0.20, 0.9] },
  "gradient-ascii": { shader: "dither", p: [1.4, 0.22, 1.1] },
  "gradient-blinds": { shader: "beams", p: [1.6, 0.30, 1.0] },
  "gradient-waves": { shader: "color-bends", p: [1.4, 0.28, 1.1] },
  grainient: { shader: "grainient", p: [1.0, 0.15, 1.0] },
  "grid-distortion": { shader: "dither", p: [0.8, 0.20, 1.2] },
  "grid-motion": { shader: "topography", p: [1.4, 0.20, 1.1] },
  "grid-scan": { shader: "crt-warp", p: [1.3, 0.28, 1.0] },
  hyperspeed: { shader: "galaxy", p: [1.8, 0.55, 1.3] },
  iridescence: { shader: "iridescence", p: [1.0, 0.25, 1.0] },
  "letter-glitch": { shader: "crt-warp", p: [2.0, 0.45, 1.1] },
  lightfall: { shader: "beams", p: [1.4, 0.55, 1.2] },
  lightning: { shader: "waves", p: [2.2, 0.85, 1.3] },
  "light-pillar": { shader: "dark-veil", p: [1.5, 0.28, 1.2] },
  "light-rays": { shader: "beams", p: [0.9, 0.35, 1.1] },
  "light-tunnel": { shader: "balatro", p: [1.5, 0.30, 1.2] },
  "line-waves": { shader: "waves", p: [0.9, 0.40, 1.0] },
  "liquid-chrome": { shader: "liquid-chrome", p: [1.0, 0.26, 1.0] },
  "liquid-ether": { shader: "balatro", p: [1.2, 0.24, 1.1] },
  "magic-rings": { shader: "topography", p: [1.6, 0.28, 1.2] },
  "magnet-lines": { shader: "2d-dots", p: [1.5, 0.30, 1.0] },
  "micro-slats": { shader: "silk", p: [2.0, 0.26, 1.1] },
  "molten-metal": { shader: "plasma", p: [1.4, 0.36, 1.2] },
  orb: { shader: "dark-veil", p: [1.2, 0.24, 1.3] },
  particles: { shader: "galaxy", p: [1.3, 0.25, 1.0] },
  "pattern-waves": { shader: "dither", p: [1.2, 0.20, 1.0] },
  "pixel-blast": { shader: "dither", p: [1.6, 0.28, 1.1] },
  "pixel-snow": { shader: "pixel-snow", p: [1.0, 1.0, 1.0] },
  plasma: { shader: "plasma", p: [1.0, 0.30, 1.0] },
  "plasma-wave": { shader: "plasma", p: [1.5, 0.24, 1.1] },
  prism: { shader: "iridescence", p: [1.4, 0.32, 1.1] },
  "prismatic-burst": { shader: "beams", p: [1.5, 0.40, 1.2] },
  radar: { shader: "topography", p: [1.2, 0.35, 1.1] },
  "ripple-grid": { shader: "topography", p: [1.1, 0.22, 1.0] },
  scanner: { shader: "crt-warp", p: [1.5, 0.30, 1.1] },
  "shape-grid": { shader: "2d-dots", p: [1.2, 0.25, 1.0] },
  "shape-waves": { shader: "color-bends", p: [1.6, 0.25, 1.0] },
  "side-rays": { shader: "beams", p: [1.1, 0.28, 1.0] },
  silk: { shader: "silk", p: [1.0, 0.24, 1.0] },
  "sliced-waves": { shader: "waves", p: [1.4, 0.35, 1.1] },
  "soft-aurora": { shader: "aurora", p: [0.75, 0.16, 1.1] },
  topography: { shader: "topography", p: [1.0, 0.18, 1.0] },
  waves: { shader: "waves", p: [1.0, 0.45, 1.0] },
  "web-threads": { shader: "threads", p: [1.35, 0.45, 1.15] },
});

export function resolveWallpaperPreset(id) {
  const key = String(id || "threads").trim().toLowerCase();
  const entry = WALLPAPER_PRESETS[key];
  if (entry) return { id: key, shader: entry.shader, p: entry.p };
  return { id: "threads", shader: "threads", p: WALLPAPER_PRESETS.threads.p };
}

export function is2DPhysicsShader(shader) {
  return shader === "2d-antigravity" || shader === "2d-dots";
}

export const WALLPAPER_FRAG_HEADER = `
  #ifdef GL_FRAGMENT_PRECISION_HIGH
  precision highp float;
  #else
  precision mediump float;
  #endif
  varying vec2 v_uv;
  uniform vec2 u_res;
  uniform float u_time;
  uniform vec2 u_mouse;
  uniform float u_pointer_strength;
  uniform vec3 u_c1;
  uniform vec3 u_c2;
  uniform vec3 u_c3;
  uniform vec3 u_bg;
  uniform vec3 u_ribbon;
  uniform vec3 u_param;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }
  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 m = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = m * p * 2.02;
      a *= 0.5;
    }
    return v;
  }
`;

export const WALLPAPER_SHADERS = Object.freeze({
  aurora: `${WALLPAPER_FRAG_HEADER}
    void main() {
      vec2 uv = v_uv;
      vec2 m = (u_mouse - 0.5) * (0.45 * u_pointer_strength);
      float t = u_time * u_param.y;
      float sc = u_param.x;
      float n1 = fbm(vec2(uv.x * 2.4 * sc + t + m.x, uv.y * 1.4 - t * 0.6));
      float n2 = fbm(vec2(uv.x * 3.8 * sc - t * 0.7, uv.y * 2.0 + n1 * 1.5 + m.y));
      float band = smoothstep(0.15, 0.85, 1.0 - abs(uv.y - (0.58 + (n2 - 0.5) * 0.45 + m.y * 0.25)));
      float glow = exp(-length(uv - u_mouse) * 3.6) * 0.22 * u_pointer_strength;
      vec3 col = mix(u_bg, u_c3, clamp(band * n1 * 0.85 + glow * 0.5, 0.0, 1.0));
      col = mix(col, u_ribbon, smoothstep(0.35, 0.9, band * n2 + glow * 0.4));
      col = mix(col, u_c2, smoothstep(0.6, 1.0, band * n1 * n2 * 1.6 + glow * 0.35));
      gl_FragColor = vec4(col, 1.0);
    }`,
  balatro: `${WALLPAPER_FRAG_HEADER}
    void main() {
      vec2 p = (v_uv - 0.5) * vec2(u_res.x / max(u_res.y, 1.0), 1.0) * (2.4 * u_param.x);
      vec2 m = (u_mouse - 0.5) * (0.75 * u_pointer_strength);
      p += m * (0.45 * u_pointer_strength) / (length(p - m) + 0.55);
      float len = length(p);
      float ang = atan(p.y, p.x) + u_time * u_param.y - 1.4 * len;
      vec2 q = vec2(cos(ang), sin(ang)) * len;
      float tStep = u_time * (u_param.y * 1.7);
      for (int i = 0; i < 4; i++) {
        q += sin(q.yx * 1.6 + tStep + float(i)) * 0.35;
      }
      float v = 0.5 + 0.5 * sin(q.x * 3.0 + q.y * 2.4);
      vec3 col = mix(u_bg, u_c3, smoothstep(0.0, 0.55, v));
      col = mix(col, u_ribbon, smoothstep(0.35, 0.85, v));
      col = mix(col, u_c2, smoothstep(0.72, 1.0, v));
      gl_FragColor = vec4(col, 1.0);
    }`,
  "dark-veil": `${WALLPAPER_FRAG_HEADER}
    void main() {
      vec2 uv = v_uv;
      float t = u_time * u_param.y;
      vec2 m = (u_mouse - 0.5) * u_pointer_strength;
      float w = fbm(uv * (2.6 * u_param.x) + vec2(t, -t * 0.5) + m * 0.25);
      float d = length(uv - u_mouse);
      float veil = exp(-abs(uv.y - 0.5 - (w - 0.5) * 0.55 - m.y * 0.16) * 5.0);
      veil += 0.32 * u_pointer_strength * exp(-d * 3.5);
      vec3 col = mix(u_bg, u_ribbon, clamp(veil * 0.85, 0.0, 1.0));
      col = mix(col, u_c2, clamp(pow(clamp(veil, 0.0, 1.0), 3.0) * 0.45, 0.0, 1.0));
      gl_FragColor = vec4(col, 1.0);
    }`,
  silk: `${WALLPAPER_FRAG_HEADER}
    void main() {
      vec2 uv = v_uv * (2.2 * u_param.x);
      float t = u_time * u_param.y;
      vec2 m = (u_mouse - 0.5) * u_pointer_strength;
      float f = sin(uv.x * 3.0 + t + m.y * 1.4 + sin(uv.y * 2.5 - t * 0.7)) * 0.5 + 0.5;
      float f2 = sin(uv.y * 4.0 - t * 0.8 + f * 2.4 + m.x * 2.4) * 0.5 + 0.5;
      float sheen = pow(f * f2, 2.2);
      vec3 col = mix(u_bg, u_c3, f * 0.55);
      col = mix(col, u_ribbon, f2 * 0.65);
      col = mix(col, u_c2, clamp(sheen * 0.55 * u_param.z, 0.0, 1.0));
      gl_FragColor = vec4(col, 1.0);
    }`,
  plasma: `${WALLPAPER_FRAG_HEADER}
    void main() {
      vec2 p = (v_uv - 0.5) * (3.5 * u_param.x);
      float t = u_time * u_param.y;
      vec2 pm = (u_mouse - 0.5) * (2.4 * u_pointer_strength);
      float v = sin(p.x + t) + sin(p.y - t * 0.8) + sin((p.x + p.y) * 0.9 + t * 0.6);
      v += sin(length(p - pm) * 2.5 - t * 1.1) * (0.65 + 0.35 * u_pointer_strength);
      v = v * 0.25 + 0.5;
      vec3 col = mix(u_c3, u_ribbon, smoothstep(0.15, 0.65, v));
      col = mix(col, u_c2, smoothstep(0.6, 0.98, v));
      col = mix(u_bg, col, 0.85);
      gl_FragColor = vec4(col, 1.0);
    }`,
  iridescence: `${WALLPAPER_FRAG_HEADER}
    void main() {
      vec2 uv = (v_uv - 0.5) * (2.6 * u_param.x) + (u_mouse - 0.5) * (0.65 * u_pointer_strength);
      float t = u_time * u_param.y * 0.4;
      float a = 0.0;
      float d = 0.0;
      for (int i = 0; i < 4; i++) {
        float fi = float(i);
        a += cos(fi - d - a * uv.x);
        d += sin(uv.y * (fi + 1.0) + a + t);
      }
      vec3 rainbow = 0.5 + 0.5 * cos(vec3(d, a, d + a) + vec3(0.0, 2.0, 4.0));
      vec3 col = mix(u_bg, mix(rainbow, u_ribbon, 0.4), 0.72);
      gl_FragColor = vec4(col, 1.0);
    }`,
  "liquid-chrome": `${WALLPAPER_FRAG_HEADER}
    void main() {
      vec2 p = (v_uv - 0.5) * (2.8 * u_param.x);
      float t = u_time * u_param.y;
      vec2 m = (u_mouse - 0.5) * (2.6 * u_pointer_strength);
      for (int i = 1; i <= 4; i++) {
        float fi = float(i);
        float inv = 0.28 / fi;
        p.x += inv * sin(fi * p.y + t + m.x);
        p.y += inv * cos(fi * p.x - t + m.y);
      }
      float chrome = 0.5 + 0.5 * sin((p.x + p.y) * 2.5);
      float c2 = chrome * chrome;
      float spec = c2 * c2;
      vec3 col = mix(u_bg, u_c3 * 0.9, chrome * 0.65);
      col = mix(col, mix(u_ribbon, vec3(1.0), 0.35), clamp(spec * 0.75, 0.0, 1.0));
      gl_FragColor = vec4(col, 1.0);
    }`,
  dither: `${WALLPAPER_FRAG_HEADER}
    float bayer4(vec2 p) {
      vec2 c = floor(mod(p, 4.0));
      vec2 hi = floor(c * 0.5);
      vec2 lo = c - hi * 2.0;
      float b0 = abs(lo.x - lo.y);
      float b1 = lo.y;
      float b2 = abs(hi.x - hi.y);
      float b3 = hi.y;
      return (b0 * 8.0 + b1 * 4.0 + b2 * 2.0 + b3) * (1.0 / 16.0);
    }
    void main() {
      vec2 uv = v_uv;
      float w = fbm(uv * (3.0 * u_param.x) + vec2(u_time * u_param.y, -u_time * (u_param.y * 0.6)));
      w += 0.28 * u_pointer_strength * exp(-length(uv - u_mouse) * 4.0);
      float thr = bayer4(gl_FragCoord.xy * 0.5);
      float q = step(thr, clamp(w, 0.0, 1.0));
      vec3 col = mix(u_bg, mix(u_c3, u_ribbon, uv.x), q * 0.85);
      gl_FragColor = vec4(col, 1.0);
    }`,
  "color-bends": `${WALLPAPER_FRAG_HEADER}
    void main() {
      vec2 uv = v_uv;
      float t = u_time * u_param.y;
      vec2 m = (u_mouse - 0.5) * u_pointer_strength;
      float bend = sin(uv.x * (4.5 * u_param.x) + t + m.x * 1.1) * 0.22 + cos(uv.y * 3.2 - t * 0.7) * 0.18;
      float d = uv.y + bend + m.y * 0.28;
      vec3 col = mix(u_c3, u_ribbon, smoothstep(0.1, 0.55, d));
      col = mix(col, u_c2, smoothstep(0.5, 0.92, d));
      col = mix(u_bg, col, 0.75);
      gl_FragColor = vec4(col, 1.0);
    }`,
  grainient: `${WALLPAPER_FRAG_HEADER}
    void main() {
      vec2 uv = v_uv;
      float t = u_time * u_param.y;
      float n = fbm(uv * (2.2 * u_param.x) + vec2(t, t * 0.6) + (u_mouse - 0.5) * (0.55 * u_pointer_strength));
      vec3 col = mix(u_c3, u_ribbon, smoothstep(0.2, 0.65, n));
      col = mix(col, u_c2, smoothstep(0.55, 0.95, n));
      float grain = (hash21(gl_FragCoord.xy + fract(u_time)) - 0.5) * 0.08;
      col = mix(u_bg, col, 0.78) + grain;
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }`,
  galaxy: `${WALLPAPER_FRAG_HEADER}
    void main() {
      vec2 uv = (v_uv - 0.5) * vec2(u_res.x / max(u_res.y, 1.0), 1.0);
      vec2 par = (u_mouse - 0.5) * (0.24 * u_pointer_strength);
      vec3 col = u_bg;
      float neb = fbm((uv + par * 0.45) * 2.2 + u_time * 0.03);
      col = mix(col, mix(u_c3, u_ribbon, neb), clamp(neb * 0.32, 0.0, 1.0));
      for (int layer = 0; layer < 3; layer++) {
        float fl = float(layer + 1);
        vec2 g = (uv + par * fl * 0.35 + vec2(0.0, u_time * (0.04 * u_param.y) * fl)) * (14.0 * fl * u_param.x);
        vec2 id = floor(g);
        vec2 f = fract(g) - 0.5;
        float rnd = hash21(id + fl * 31.7);
        if (rnd > 0.86) {
          float tw = 0.6 + 0.4 * sin(u_time * (2.0 + rnd * 4.0) + rnd * 20.0);
          float star = (1.0 - smoothstep(0.0, 0.18, length(f))) * tw;
          col = mix(col, mix(u_ribbon, vec3(1.0), 0.5), clamp(star * (0.9 / fl), 0.0, 1.0));
        }
      }
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }`,
  beams: `${WALLPAPER_FRAG_HEADER}
    void main() {
      vec2 uv = v_uv;
      vec2 m = (u_mouse - 0.5) * u_pointer_strength;
      vec2 src = vec2(0.3 + m.x * 0.45, 1.1 + m.y * 0.15);
      vec2 d = uv - src;
      float ang = atan(d.y, d.x);
      float rays = 0.5 + 0.5 * sin(ang * (14.0 * u_param.x) + u_time * u_param.y + fbm(vec2(ang * 3.0, u_time * 0.2)) * 2.0);
      float fade = exp(-length(d) * 1.15);
      vec3 col = mix(u_bg, u_ribbon, rays * fade * 0.85);
      col = mix(col, u_c2, clamp(rays * rays * rays * fade * 0.5, 0.0, 1.0));
      gl_FragColor = vec4(col, 1.0);
    }`,
  "crt-warp": `${WALLPAPER_FRAG_HEADER}
    void main() {
      vec2 p = v_uv * 2.0 - 1.0;
      p *= 1.0 + 0.08 * dot(p, p);
      vec2 uv = p * 0.5 + 0.5;
      float t = u_time * u_param.y;
      vec2 m = (u_mouse - 0.5) * (0.24 * u_pointer_strength);
      float pl = fbm((uv + m) * (4.0 * u_param.x) + vec2(t * 0.4, -t * 0.3));
      pl += 0.18 * u_pointer_strength * exp(-length(uv - u_mouse) * 4.2);
      float scan = 0.85 + 0.15 * sin(uv.y * u_res.y * 1.1);
      vec3 col = mix(u_bg, mix(u_c3, u_ribbon, clamp(pl, 0.0, 1.0)), 0.8) * scan;
      float vig = 1.0 - smoothstep(0.45, 1.35, length(p));
      gl_FragColor = vec4(col * vig, 1.0);
    }`,
  topography: `${WALLPAPER_FRAG_HEADER}
    void main() {
      vec2 uv = v_uv * (2.4 * u_param.x);
      float h = fbm(uv + vec2(u_time * (u_param.y * 0.35), -u_time * (u_param.y * 0.22)));
      h += 0.32 * u_pointer_strength * exp(-length(v_uv - u_mouse) * 4.0);
      float lines = abs(fract(h * 14.0) - 0.5);
      float contour = 1.0 - smoothstep(0.015, 0.08, lines);
      vec3 col = mix(u_bg, mix(u_c3, u_ribbon, clamp(h, 0.0, 1.0)), contour * 0.85);
      gl_FragColor = vec4(col, 1.0);
    }`,
  "pixel-snow": `${WALLPAPER_FRAG_HEADER}
    void main() {
      float invResY = 1.0 / max(u_res.y, 1.0);
      float aspect = u_res.x * invResY;
      vec2 uv = v_uv;
      vec3 col = u_bg;
      float t = u_time * max(0.25, u_param.y);
      float pushX = 0.0;
      if (u_pointer_strength > 0.01) {
        vec2 dm = (uv - u_mouse) * vec2(aspect, 1.0);
        float d2 = dot(dm, dm);
        if (d2 < 0.035) {
          pushX = dm.x * exp(-d2 * 45.0) * 0.045 * u_pointer_strength;
        }
      }
      for (int layer = 0; layer < 4; layer++) {
        float fl = float(layer + 1);
        float depth = 0.35 + fl * 0.18;
        float cellCount = (18.0 + fl * 12.0) * u_param.x;
        vec2 p = uv;
        p.x -= pushX * depth;
        p.y += t * (0.045 + depth * 0.09);
        p.x += sin(t * (0.7 + fl * 0.25) + p.y * 5.0 + fl * 2.1) * 0.012;
        vec2 grid = p * vec2(cellCount * aspect, cellCount);
        vec2 id = floor(grid);
        vec2 f = fract(grid);
        float rnd = hash21(id + fl * 53.17);
        if (rnd > 0.89) {
          vec2 center = vec2(0.25 + 0.5 * hash21(id + 11.3), 0.25 + 0.5 * hash21(id + 29.7));
          vec2 q = abs(f - center);
          float sz = 0.09 + 0.09 * depth;
          float aa = max(0.015, 0.65 * cellCount * invResY);
          float flake = 1.0 - smoothstep(sz - aa, sz + aa, max(q.x, q.y));
          if (flake > 0.001) {
            float alpha = flake * (0.45 + 0.48 * depth);
            vec3 tint = mix(u_c2, u_ribbon, depth);
            col = mix(col, tint, alpha);
          }
        }
      }
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }`,
  waves: `${WALLPAPER_FRAG_HEADER}
    void main() {
      vec2 uv = v_uv;
      vec3 col = u_bg;
      for (int i = 0; i < 6; i++) {
        float fi = float(i);
        float y = 0.16 + fi * 0.135;
        y += 0.055 * sin(uv.x * (5.0 * u_param.x) + u_time * (u_param.y + fi * 0.08) + fi * 1.1);
        y += (0.045 * u_pointer_strength) * exp(-abs(uv.x - u_mouse.x) * 4.0) * (u_mouse.y - 0.5);
        float line = 1.0 - smoothstep(0.002, 0.014, abs(uv.y - y));
        col = mix(col, mix(u_c3, u_ribbon, fi / 5.0), clamp(line * 0.8, 0.0, 1.0));
      }
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }`,
});

export function createCanvas2DEngine() {
  let antiParticles = [];
  let ballpitSpheres = [];
  let activeKey = "";

  function ensureAntiParticles() {
    if (antiParticles.length > 0) return;
    antiParticles = Array.from({ length: 90 }, (_, i) => ({
      ang: (i / 90) * Math.PI * 2,
      rad: 0.14 + Math.random() * 0.34,
      spd: 0.25 + Math.random() * 0.45,
      size: 1.5 + Math.random() * 2.5,
    }));
  }

  function ensureBallpit() {
    if (ballpitSpheres.length > 0) return;
    ballpitSpheres = Array.from({ length: 28 }, (_, i) => ({
      x: 0.08 + ((i * 0.37) % 0.84),
      y: 0.12 + ((i * 0.61) % 0.76),
      vx: (Math.random() - 0.5) * 0.08,
      vy: (Math.random() - 0.5) * 0.08,
      r: 0.025 + Math.random() * 0.045,
      warm: i % 3 === 0,
    }));
  }

  function init(presetId, shaderKey) {
    activeKey = String(presetId || shaderKey || "");
    if (shaderKey === "2d-antigravity") {
      if (presetId === "ballpit") ensureBallpit();
      else ensureAntiParticles();
    }
  }

  function render(ctx, w, h, dt, timeSec, presetId, shaderKey, mouseX, mouseY, pointerStrength, pal) {
    if (!ctx || w <= 0 || h <= 0) return;
    const strength = Math.max(0, Number(pointerStrength) || 0);
    const bgCss = rgbToCss(pal.bg);
    const main85 = rgbToCss(pal.main, 0.85);
    const main45 = rgbToCss(pal.main, 0.45);
    const warm85 = rgbToCss(pal.warm, 0.85);
    const cool55 = rgbToCss(pal.cool, 0.55);

    ctx.fillStyle = bgCss;
    ctx.fillRect(0, 0, w, h);

    if (shaderKey === "2d-antigravity") {
      if (presetId === "ballpit") {
        ensureBallpit();
        const minDim = Math.min(w, h);
        const mx = mouseX * w;
        const my = mouseY * h;
        const repelDist = minDim * 0.22;
        for (let i = 0; i < ballpitSpheres.length; i++) {
          const s = ballpitSpheres[i];
          s.x += s.vx * dt;
          s.y += s.vy * dt;
          if (s.x < s.r) { s.x = s.r; s.vx = Math.abs(s.vx); }
          else if (s.x > 1 - s.r) { s.x = 1 - s.r; s.vx = -Math.abs(s.vx); }
          if (s.y < s.r) { s.y = s.r; s.vy = Math.abs(s.vy); }
          else if (s.y > 1 - s.r) { s.y = 1 - s.r; s.vy = -Math.abs(s.vy); }
          const px = s.x * w;
          const py = s.y * h;
          if (strength > 0) {
            const dx = px - mx;
            const dy = py - my;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < repelDist && dist > 1) {
              const push = (1 - dist / repelDist) * 0.22 * strength * dt;
              s.vx += (dx / dist) * push;
              s.vy += (dy / dist) * push;
            }
          }
          s.vx *= Math.pow(0.86, dt);
          s.vy *= Math.pow(0.86, dt);
          const rad = Math.max(8, s.r * minDim);
          const grad = ctx.createRadialGradient(px - rad * 0.3, py - rad * 0.3, rad * 0.1, px, py, rad);
          grad.addColorStop(0, s.warm ? warm85 : main85);
          grad.addColorStop(0.65, s.warm ? main45 : cool55);
          grad.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(px, py, rad, 0, Math.PI * 2);
          ctx.fill();
        }
        return;
      }

      ensureAntiParticles();
      const follow = Math.min(1, strength);
      const cx = (0.5 + (mouseX - 0.5) * follow) * w;
      const cy = (0.5 + (mouseY - 0.5) * follow) * h;
      const minDim = Math.min(w, h);
      ctx.fillStyle = main85;
      ctx.beginPath();
      for (let i = 0; i < antiParticles.length; i++) {
        const p = antiParticles[i];
        p.ang += dt * p.spd;
        if (p.size > 2.8) continue;
        const r = p.rad * minDim * (0.85 + 0.15 * Math.sin(timeSec * 1.4 + p.ang * 3));
        const px = cx + Math.cos(p.ang) * r;
        const py = cy + Math.sin(p.ang) * r;
        ctx.moveTo(px + p.size, py);
        ctx.arc(px, py, p.size, 0, Math.PI * 2);
      }
      ctx.fill();

      ctx.fillStyle = warm85;
      ctx.beginPath();
      for (let i = 0; i < antiParticles.length; i++) {
        const p = antiParticles[i];
        if (p.size <= 2.8) continue;
        const r = p.rad * minDim * (0.85 + 0.15 * Math.sin(timeSec * 1.4 + p.ang * 3));
        const px = cx + Math.cos(p.ang) * r;
        const py = cy + Math.sin(p.ang) * r;
        ctx.moveTo(px + p.size, py);
        ctx.arc(px, py, p.size, 0, Math.PI * 2);
      }
      ctx.fill();
      return;
    }

    if (shaderKey === "2d-dots") {
      const step = Math.max(18, Math.round(Math.min(w, h) / 26));
      const mx = mouseX * w;
      const my = mouseY * h;
      const invDecay = 1 / (step * 4.2);

      if (presetId === "magnet-lines") {
        ctx.lineWidth = Math.max(1.2, step * 0.06);
        ctx.lineCap = "round";
        for (let y = step / 2; y < h; y += step) {
          for (let x = step / 2; x < w; x += step) {
            const dx = mx - x;
            const dy = my - y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            const pull = strength > 0 ? Math.exp(-dist * invDecay) * strength : 0;
            const ang = strength > 0 ? Math.atan2(dy, dx) : Math.sin(timeSec * 0.8 + (x + y) * 0.01) * 0.6;
            const halfLen = step * (0.24 + pull * 0.18);
            const ex = Math.cos(ang) * halfLen;
            const ey = Math.sin(ang) * halfLen;
            ctx.strokeStyle = pull > 0.25 ? warm85 : main45;
            ctx.beginPath();
            ctx.moveTo(x - ex, y - ey);
            ctx.lineTo(x + ex, y + ey);
            ctx.stroke();
          }
        }
        return;
      }

      if (presetId === "shape-grid") {
        ctx.lineWidth = 1.25;
        for (let y = step / 2; y < h; y += step) {
          for (let x = step / 2; x < w; x += step) {
            const dx = x - mx;
            const dy = y - my;
            const dist = Math.sqrt(dx * dx + dy * dy);
            const pull = strength > 0 ? Math.exp(-dist * invDecay) * strength : 0;
            const r = Math.max(2, step * (0.14 + pull * 0.16) + 0.8 * Math.sin(timeSec * 1.8 + (x + y) * 0.012));
            const rot = timeSec * 0.4 + (x * 0.01) + pull * 1.2;
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(rot);
            ctx.strokeStyle = pull > 0.22 ? warm85 : main45;
            ctx.strokeRect(-r, -r, r * 2, r * 2);
            ctx.restore();
          }
        }
        return;
      }

      const warmPts = [];
      ctx.fillStyle = main45;
      ctx.beginPath();
      for (let y = step / 2; y < h; y += step) {
        for (let x = step / 2; x < w; x += step) {
          let pull = 0;
          let ox = x;
          let oy = y;
          if (strength > 0) {
            const dx = x - mx;
            const dy = y - my;
            const dist = Math.sqrt(dx * dx + dy * dy);
            pull = Math.exp(-dist * invDecay) * strength;
            ox = x + (dx / (dist + 1)) * pull * step * 0.55;
            oy = y + (dy / (dist + 1)) * pull * step * 0.55;
          }
          const r = Math.max(1, 1.6 + pull * 3.0 + 0.5 * Math.sin(timeSec * 2.0 + (x + y) * 0.01));
          if (pull > 0.25) {
            warmPts.push(ox, oy, r);
          } else {
            ctx.moveTo(ox + r, oy);
            ctx.arc(ox, oy, r, 0, Math.PI * 2);
          }
        }
      }
      ctx.fill();
      if (warmPts.length > 0) {
        ctx.fillStyle = warm85;
        ctx.beginPath();
        for (let i = 0; i < warmPts.length; i += 3) {
          const ox = warmPts[i];
          const oy = warmPts[i + 1];
          const r = warmPts[i + 2];
          ctx.moveTo(ox + r, oy);
          ctx.arc(ox, oy, r, 0, Math.PI * 2);
        }
        ctx.fill();
      }
    }
  }

  return {
    init,
    render,
    getActiveKey: () => activeKey,
  };
}
