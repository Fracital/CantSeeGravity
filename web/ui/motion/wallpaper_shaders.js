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

// Native WebGPU WGSL shaders ported from patches/antigravity/backgrounds.js.
export const WGSL_HEADER = `
  struct Uniforms {
    res: vec2<f32>,
    time: f32,
    pointerStrength: f32,
    mouse: vec2<f32>,
    _pad0: vec2<f32>,
    c1: vec4<f32>,
    c2: vec4<f32>,
    c3: vec4<f32>,
    bg: vec4<f32>,
    ribbon: vec4<f32>,
    param: vec4<f32>,
  };
  @group(0) @binding(0) var<uniform> u: Uniforms;

  struct VsOut {
    @builtin(position) pos: vec4<f32>,
    @location(0) uv: vec2<f32>,
  };

  @vertex
  fn vs_main(@builtin(vertex_index) vid: u32) -> VsOut {
    var positions = array<vec2<f32>, 3>(
      vec2<f32>(-1.0, -1.0),
      vec2<f32>(3.0, -1.0),
      vec2<f32>(-1.0, 3.0)
    );
    let p = positions[vid];
    var out: VsOut;
    out.pos = vec4<f32>(p, 0.0, 1.0);
    out.uv = p * 0.5 + vec2<f32>(0.5, 0.5);
    return out;
  }

  fn hash21(p_in: vec2<f32>) -> f32 {
    var p = fract(p_in * vec2<f32>(123.34, 456.21));
    p = p + vec2<f32>(dot(p, p + vec2<f32>(45.32, 45.32)));
    return fract(p.x * p.y);
  }

  fn noise2(p: vec2<f32>) -> f32 {
    let i = floor(p);
    var f = fract(p);
    f = f * f * (vec2<f32>(3.0) - 2.0 * f);
    let a = hash21(i);
    let b = hash21(i + vec2<f32>(1.0, 0.0));
    let c = hash21(i + vec2<f32>(0.0, 1.0));
    let d = hash21(i + vec2<f32>(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  fn fbm(p_in: vec2<f32>) -> f32 {
    var p = p_in;
    var v = 0.0;
    var a = 0.5;
    let m = mat2x2<f32>(0.8, -0.6, 0.6, 0.8);
    for (var i = 0; i < 4; i = i + 1) {
      v = v + a * noise2(p);
      p = (m * p) * 2.02;
      a = a * 0.5;
    }
    return v;
  }
`;

export const WGSL_SHADERS = Object.freeze({
  threads: `${WGSL_HEADER}
    fn perlin2d(P: vec2<f32>) -> f32 {
      let Pi = floor(P);
      let Pf_Pfmin1 = vec4<f32>(P - Pi, P - (Pi + vec2<f32>(1.0)));
      var Pt = vec4<f32>(Pi, Pi + vec2<f32>(1.0));
      Pt = Pt - floor(Pt * (1.0 / 71.0)) * 71.0;
      Pt = Pt + vec4<f32>(26.0, 161.0, 26.0, 161.0);
      Pt = Pt * Pt;
      Pt = Pt.xzxz * Pt.yyww;
      let hash_x = fract(Pt * (1.0 / 951.135664));
      let hash_y = fract(Pt * (1.0 / 642.949883));
      let grad_x = hash_x - vec4<f32>(0.49999);
      let grad_y = hash_y - vec4<f32>(0.49999);
      var grad_results = inverseSqrt(grad_x * grad_x + grad_y * grad_y) * (grad_x * Pf_Pfmin1.xzxz + grad_y * Pf_Pfmin1.yyww);
      grad_results = grad_results * 1.4142135623730950;
      let pxy = Pf_Pfmin1.xy;
      let blend = pxy * pxy * pxy * (pxy * (pxy * 6.0 - vec2<f32>(15.0)) + vec2<f32>(10.0));
      let blend2 = vec4<f32>(blend, vec2<f32>(1.0) - blend);
      return dot(grad_results, blend2.zxzx * blend2.wwyy);
    }

    @fragment
    fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
      let aspect = u.res.x / max(u.res.y, 1.0);
      let invAspect = 1.0 / max(aspect, 1.0);
      let centered = (in.uv - vec2<f32>(0.5)) * vec2<f32>(aspect, 1.0);
      let cA = 0.90630779;
      let sA = 0.42261826;
      let rot = vec2<f32>(centered.x * cA + centered.y * sA, -centered.x * sA + centered.y * cA);
      let uv = vec2<f32>(rot.x * invAspect + 0.5, rot.y + 0.5);

      let mCent = (u.mouse - vec2<f32>(0.5)) * vec2<f32>(aspect, 1.0);
      let mRot = vec2<f32>(mCent.x * cA + mCent.y * sA, -mCent.x * sA + mCent.y * cA);
      let mUv = vec2<f32>(mRot.x * invAspect + 0.5, mRot.y + 0.5);

      let waves = max(0.5, u.param.x);
      let speed = u.param.y;
      let timeScaled = u.time * speed * 0.1 + (u.mouse.x - 0.5) * (0.45 * u.pointerStrength);
      let mouseAmp = 1.0 + (u.mouse.y - 0.5) * (0.25 * u.pointerStrength);

      let uvxWaves = uv.x * waves;
      let t25 = timeScaled * 2.5;
      let mixW = clamp(uv.x, 0.0, 1.0) * 0.3;
      let n2 = perlin2d(vec2<f32>(timeScaled * 3.5, (uvxWaves + timeScaled) * 3.5)) * 0.6666667;
      let dxM = uv.x - mUv.x;
      let dxM2 = dxM * dxM;
      let nearMouse = (u.pointerStrength > 0.01) && (dxM2 < 0.14);
      let mousePad = select(0.0, 0.18 * u.pointerStrength, nearMouse);

      var accum = vec3<f32>(0.0);
      var alphaSum = 0.0;
      let invCount = 1.0 / 32.0;

      for (var i = 0; i < 32; i = i + 1) {
        let perc = f32(i) * invCount;
        let splitPoint = 0.04 + perc * 0.5;
        let ampNorm = smoothstep(splitPoint, max(0.7, splitPoint + 0.2), uv.x);
        let finalAmp = ampNorm * 0.42 * mouseAmp;
        let yBase = 0.5 + (perc - 0.5) * 0.38;
        let maxReach = finalAmp * 0.72 + mousePad + 0.02;
        if (abs(uv.y - yBase) > maxReach) { continue; }

        let n1 = perlin2d(vec2<f32>(t25, (uvxWaves + perc) * 2.5));
        let xnoise = mix(n1, n2, mixW);
        var y = yBase + xnoise * 0.5 * finalAmp;
        if (nearMouse) {
          let dyM = y - mUv.y;
          let d2 = dxM2 + dyM * dyM;
          if (d2 < 0.14) {
            let pull = exp(-d2 * 40.0);
            y = y + dyM * pull * 0.16 * u.pointerStrength;
          }
        }
        let blur = smoothstep(splitPoint, splitPoint + 0.05, uv.x) * perc;
        let thickness = mix(0.0042, 0.0012, perc) + 0.0085 * blur;
        let d = abs(uv.y - y);
        if (d >= thickness) { continue; }

        let lineCov = 1.0 - smoothstep(0.0, thickness, d);
        let taper = 1.0 - smoothstep(0.0, 1.0, pow(max(perc, 0.0001), 0.3)) * 0.82;
        let cov = lineCov * taper * 0.58 * u.param.z;
        let lineCol = mix(u.ribbon.rgb, u.c2.rgb, perc * 0.35);
        let w = cov * (1.0 - alphaSum);
        accum = accum + lineCol * w;
        alphaSum = min(1.0, alphaSum + w);
        if (alphaSum > 0.995) { break; }
      }

      let starGrid = in.uv * vec2<f32>(aspect * 38.0, 38.0);
      let sid = floor(starGrid);
      let sf = fract(starGrid) - vec2<f32>(0.5);
      let sr = hash21(sid + vec2<f32>(17.3));
      var dust = 0.0;
      if (sr > 0.945) {
        let tw = 0.45 + 0.55 * sin(u.time * (0.9 + sr * 2.0) + sr * 40.0);
        dust = (1.0 - smoothstep(0.0, 0.14, length(sf))) * tw * 0.28;
      }

      var col = u.bg.rgb * (1.0 - alphaSum) + accum;
      col = mix(col, mix(u.ribbon.rgb, u.c2.rgb, 0.35), clamp(dust, 0.0, 1.0));
      return vec4<f32>(clamp(col, vec3<f32>(0.0), vec3<f32>(1.0)), 1.0);
    }`,
  "pixel-snow": `${WGSL_HEADER}
    @fragment
    fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
      let invResY = 1.0 / max(u.res.y, 1.0);
      let aspect = u.res.x * invResY;
      let uv = in.uv;
      var col = u.bg.rgb;
      let t = u.time * max(0.25, u.param.y);
      var pushX = 0.0;
      if (u.pointerStrength > 0.01) {
        let dm = (uv - u.mouse) * vec2<f32>(aspect, 1.0);
        let d2 = dot(dm, dm);
        if (d2 < 0.035) {
          pushX = dm.x * exp(-d2 * 45.0) * 0.045 * u.pointerStrength;
        }
      }
      for (var layer = 0; layer < 4; layer = layer + 1) {
        let fl = f32(layer + 1);
        let depth = 0.35 + fl * 0.18;
        let cellCount = (18.0 + fl * 12.0) * u.param.x;
        var p = uv;
        p.x = p.x - pushX * depth;
        p.y = p.y + t * (0.045 + depth * 0.09);
        p.x = p.x + sin(t * (0.7 + fl * 0.25) + p.y * 5.0 + fl * 2.1) * 0.012;
        let grid = p * vec2<f32>(cellCount * aspect, cellCount);
        let id = floor(grid);
        let f = fract(grid);
        let rnd = hash21(id + vec2<f32>(fl * 53.17));
        if (rnd > 0.89) {
          let center = vec2<f32>(0.25 + 0.5 * hash21(id + vec2<f32>(11.3)), 0.25 + 0.5 * hash21(id + vec2<f32>(29.7)));
          let q = abs(f - center);
          let sz = 0.09 + 0.09 * depth;
          let aa = max(0.015, 0.65 * cellCount * invResY);
          let flake = 1.0 - smoothstep(sz - aa, sz + aa, max(q.x, q.y));
          if (flake > 0.001) {
            let alpha = flake * (0.45 + 0.48 * depth);
            let tint = mix(u.c2.rgb, u.ribbon.rgb, depth);
            col = mix(col, tint, alpha);
          }
        }
      }
      return vec4<f32>(clamp(col, vec3<f32>(0.0), vec3<f32>(1.0)), 1.0);
    }`,
  aurora: `${WGSL_HEADER}
    @fragment
    fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
      let uv = in.uv;
      let m = (u.mouse - vec2<f32>(0.5)) * (0.45 * u.pointerStrength);
      let t = u.time * u.param.y;
      let sc = u.param.x;
      let n1 = fbm(vec2<f32>(uv.x * 2.4 * sc + t + m.x, uv.y * 1.4 - t * 0.6));
      let n2 = fbm(vec2<f32>(uv.x * 3.8 * sc - t * 0.7, uv.y * 2.0 + n1 * 1.5 + m.y));
      let band = smoothstep(0.15, 0.85, 1.0 - abs(uv.y - (0.58 + (n2 - 0.5) * 0.45 + m.y * 0.25)));
      let glow = exp(-length(uv - u.mouse) * 3.6) * 0.22 * u.pointerStrength;
      var col = mix(u.bg.rgb, u.c3.rgb, clamp(band * n1 * 0.85 + glow * 0.5, 0.0, 1.0));
      col = mix(col, u.ribbon.rgb, smoothstep(0.35, 0.9, band * n2 + glow * 0.4));
      col = mix(col, u.c2.rgb, smoothstep(0.6, 1.0, band * n1 * n2 * 1.6 + glow * 0.35));
      return vec4<f32>(col, 1.0);
    }`,
  balatro: `${WGSL_HEADER}
    @fragment
    fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
      var p = (in.uv - vec2<f32>(0.5)) * vec2<f32>(u.res.x / max(u.res.y, 1.0), 1.0) * (2.4 * u.param.x);
      let m = (u.mouse - vec2<f32>(0.5)) * (0.75 * u.pointerStrength);
      p = p + m * (0.45 * u.pointerStrength) / (length(p - m) + 0.55);
      let len = length(p);
      let ang = atan2(p.y, p.x) + u.time * u.param.y - 1.4 * len;
      var q = vec2<f32>(cos(ang), sin(ang)) * len;
      let tStep = u.time * (u.param.y * 1.7);
      for (var i = 0; i < 4; i = i + 1) {
        q = q + sin(q.yx * 1.6 + vec2<f32>(tStep + f32(i))) * 0.35;
      }
      let v = 0.5 + 0.5 * sin(q.x * 3.0 + q.y * 2.4);
      var col = mix(u.bg.rgb, u.c3.rgb, smoothstep(0.0, 0.55, v));
      col = mix(col, u.ribbon.rgb, smoothstep(0.35, 0.85, v));
      col = mix(col, u.c2.rgb, smoothstep(0.72, 1.0, v));
      return vec4<f32>(col, 1.0);
    }`,
  "dark-veil": `${WGSL_HEADER}
    @fragment
    fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
      let uv = in.uv;
      let t = u.time * u.param.y;
      let m = (u.mouse - vec2<f32>(0.5)) * u.pointerStrength;
      let w = fbm(uv * (2.6 * u.param.x) + vec2<f32>(t, -t * 0.5) + m * 0.25);
      let d = length(uv - u.mouse);
      var veil = exp(-abs(uv.y - 0.5 - (w - 0.5) * 0.55 - m.y * 0.16) * 5.0);
      veil = veil + 0.32 * u.pointerStrength * exp(-d * 3.5);
      var col = mix(u.bg.rgb, u.ribbon.rgb, clamp(veil * 0.85, 0.0, 1.0));
      col = mix(col, u.c2.rgb, clamp(pow(clamp(veil, 0.0, 1.0), 3.0) * 0.45, 0.0, 1.0));
      return vec4<f32>(col, 1.0);
    }`,
  silk: `${WGSL_HEADER}
    @fragment
    fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
      let uv = in.uv * (2.2 * u.param.x);
      let t = u.time * u.param.y;
      let m = (u.mouse - vec2<f32>(0.5)) * u.pointerStrength;
      let f = sin(uv.x * 3.0 + t + m.y * 1.4 + sin(uv.y * 2.5 - t * 0.7)) * 0.5 + 0.5;
      let f2 = sin(uv.y * 4.0 - t * 0.8 + f * 2.4 + m.x * 2.4) * 0.5 + 0.5;
      let sheen = pow(f * f2, 2.2);
      var col = mix(u.bg.rgb, u.c3.rgb, f * 0.55);
      col = mix(col, u.ribbon.rgb, f2 * 0.65);
      col = mix(col, u.c2.rgb, clamp(sheen * 0.55 * u.param.z, 0.0, 1.0));
      return vec4<f32>(col, 1.0);
    }`,
  "tmobile-velvet": `${WGSL_HEADER}
    fn sq(x: f32) -> f32 { return x * x; }
    @fragment
    fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
      let uv = vec2<f32>(in.uv.x, 1.0 - in.uv.y);
      let t = u.time * (0.45 + 0.85 * u.param.y);
      let m = (u.mouse - vec2<f32>(0.5)) * u.pointerStrength;

      let grain = sin(uv.y * 540.0 + sin(uv.x * 16.0 + t * 0.2) * 1.3) * 0.5 + 0.5;
      let grain2 = sin(uv.y * 1120.0 - uv.x * 9.0) * 0.5 + 0.5;
      let metal = (grain * 0.65 + grain2 * 0.35 - 0.5) * 0.014;
      let base = max(u.bg.rgb, vec3<f32>(0.014, 0.0, 0.022)) + vec3<f32>(metal * 0.85, metal * 0.3, metal * 0.65);

      let trCenter = vec2<f32>(0.96, 0.04) + m * vec2<f32>(-0.08, 0.06);
      let tlCenter = vec2<f32>(0.06, 0.08) + m * vec2<f32>(0.06, 0.05);
      let trD = (uv - trCenter) * vec2<f32>(1.05, 1.45);
      let tlD = (uv - tlCenter) * vec2<f32>(1.15, 1.5);
      let trGlow = exp(-dot(trD, trD) * 2.6);
      let tlGlow = exp(-dot(tlD, tlD) * 3.4);
      let breathe = 0.88 + 0.12 * sin(t * 0.75);
      let plumDeep = mix(vec3<f32>(0.086, 0.0, 0.063), u.ribbon.rgb * 0.22, 0.28);
      let plumMid = mix(vec3<f32>(0.176, 0.0, 0.098), u.ribbon.rgb * 0.36, 0.36);
      var col = base + plumDeep * (trGlow * 0.58 + tlGlow * 0.42) * breathe;

      let arcOrigin = vec2<f32>(0.95, 0.06) + m * vec2<f32>(-0.06, 0.05);
      let d = (uv - arcOrigin) * vec2<f32>(0.86, 1.12);
      let r = length(d);
      let ang = atan2(d.y, d.x);
      let wave = 0.016 * sin(ang * 3.2 - t * 1.15) + 0.008 * cos(ang * 5.0 + t * 0.72);
      let rw = r + wave;

      let pDist = rw - 0.88;
      let pTrough = exp(-sq((pDist - 0.085) / 0.095)) * 0.82 + exp(-sq((pDist + 0.115) / 0.095)) * 0.85;
      let pFlank = exp(-sq(pDist / 0.105));
      let pCore = exp(-sq((pDist - 0.005) / 0.046));
      let pGlint = pow(max(0.0, 0.5 + 0.5 * sin(ang * 2.4 - t * 1.35 + m.x * 2.4)), 3.0);

      let sDist = rw - 1.07;
      let sFlank = exp(-sq(sDist / 0.052));
      let sCore = exp(-sq(sDist / 0.022));
      let sGlint = pow(max(0.0, 0.5 + 0.5 * sin(ang * 3.0 + t * 1.05 - m.y * 2.0)), 3.0);

      let uDist = rw - 0.43;
      let uFold = exp(-sq(uDist / 0.16)) * smoothstep(-0.3, 0.8, uv.x - uv.y * 0.45);
      let uCrest = exp(-sq((uDist - 0.015) / 0.06)) * smoothstep(0.1, 0.9, uv.x);

      col = mix(col, vec3<f32>(0.0, 0.0, 0.006), clamp(pTrough, 0.0, 0.92));
      let magentaBody = mix(vec3<f32>(0.43, 0.0, 0.22), u.ribbon.rgb * 0.48, 0.45);
      let magentaBright = mix(vec3<f32>(0.62, 0.0, 0.32), mix(u.ribbon.rgb, u.c2.rgb, 0.25) * 0.65, 0.42);

      col = col + plumMid * (uFold * 0.26 * breathe) + magentaBody * (uCrest * 0.12 * (0.75 + 0.25 * sin(t * 0.9 + ang * 2.0)));
      col = col + plumMid * (pFlank * 0.40) + magentaBody * (pCore * (0.48 + 0.22 * pGlint));
      col = col + magentaBright * (pow(max(0.0, pCore), 2.0) * (0.14 + 0.20 * pGlint));
      col = col + plumMid * (sFlank * 0.26) + magentaBody * (sCore * (0.32 + 0.18 * sGlint));

      let sweepPos = 0.5 + 0.58 * sin(t * 0.55) + m.x * 0.35;
      let diag = uv.x * 0.72 + uv.y * 0.45;
      let sheenBand = exp(-sq((diag - sweepPos) / 0.16));
      let platinum = vec3<f32>(0.90, 0.84, 0.89);
      let sheenMask = 0.04 + 0.48 * (pCore + sCore * 0.6 + uCrest * 0.45);
      col = col + platinum * (sheenBand * sheenMask * 0.14);

      let vig = 1.0 - smoothstep(0.22, 1.05, length((uv - vec2<f32>(0.5, 0.45)) * vec2<f32>(1.05, 1.15)));
      col = col * (0.82 + 0.16 * vig);
      return vec4<f32>(clamp(col, vec3<f32>(0.0), vec3<f32>(1.0)), 1.0);
    }`,
  plasma: `${WGSL_HEADER}
    @fragment
    fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
      let p = (in.uv - vec2<f32>(0.5)) * (3.5 * u.param.x);
      let t = u.time * u.param.y;
      let pm = (u.mouse - vec2<f32>(0.5)) * (2.4 * u.pointerStrength);
      var v = sin(p.x + t) + sin(p.y - t * 0.8) + sin((p.x + p.y) * 0.9 + t * 0.6);
      v = v + sin(length(p - pm) * 2.5 - t * 1.1) * (0.65 + 0.35 * u.pointerStrength);
      v = v * 0.25 + 0.5;
      var col = mix(u.c3.rgb, u.ribbon.rgb, smoothstep(0.15, 0.65, v));
      col = mix(col, u.c2.rgb, smoothstep(0.6, 0.98, v));
      col = mix(u.bg.rgb, col, 0.85);
      return vec4<f32>(col, 1.0);
    }`,
  iridescence: `${WGSL_HEADER}
    @fragment
    fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
      let uv = (in.uv - vec2<f32>(0.5)) * (2.6 * u.param.x) + (u.mouse - vec2<f32>(0.5)) * (0.65 * u.pointerStrength);
      let t = u.time * u.param.y * 0.4;
      var a = 0.0;
      var d = 0.0;
      for (var i = 0; i < 4; i = i + 1) {
        let fi = f32(i);
        a = a + cos(fi - d - a * uv.x);
        d = d + sin(uv.y * (fi + 1.0) + a + t);
      }
      let rainbow = vec3<f32>(0.5) + 0.5 * cos(vec3<f32>(d, a, d + a) + vec3<f32>(0.0, 2.0, 4.0));
      let col = mix(u.bg.rgb, mix(rainbow, u.ribbon.rgb, 0.4), 0.72);
      return vec4<f32>(col, 1.0);
    }`,
  "liquid-chrome": `${WGSL_HEADER}
    @fragment
    fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
      var p = (in.uv - vec2<f32>(0.5)) * (2.8 * u.param.x);
      let t = u.time * u.param.y;
      let m = (u.mouse - vec2<f32>(0.5)) * (2.6 * u.pointerStrength);
      for (var i = 1; i <= 4; i = i + 1) {
        let fi = f32(i);
        let inv = 0.28 / fi;
        p.x = p.x + inv * sin(fi * p.y + t + m.x);
        p.y = p.y + inv * cos(fi * p.x - t + m.y);
      }
      let chrome = 0.5 + 0.5 * sin((p.x + p.y) * 2.5);
      let c2 = chrome * chrome;
      let spec = c2 * c2;
      var col = mix(u.bg.rgb, u.c3.rgb * 0.9, chrome * 0.65);
      col = mix(col, mix(u.ribbon.rgb, vec3<f32>(1.0), 0.35), clamp(spec * 0.75, 0.0, 1.0));
      return vec4<f32>(col, 1.0);
    }`,
  dither: `${WGSL_HEADER}
    fn bayer4(p: vec2<f32>) -> f32 {
      let c = floor(p - floor(p * 0.25) * 4.0);
      let hi = floor(c * 0.5);
      let lo = c - hi * 2.0;
      let b0 = abs(lo.x - lo.y);
      let b1 = lo.y;
      let b2 = abs(hi.x - hi.y);
      let b3 = hi.y;
      return (b0 * 8.0 + b1 * 4.0 + b2 * 2.0 + b3) * (1.0 / 16.0);
    }
    @fragment
    fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
      let uv = in.uv;
      var w = fbm(uv * (3.0 * u.param.x) + vec2<f32>(u.time * u.param.y, -u.time * (u.param.y * 0.6)));
      w = w + 0.28 * u.pointerStrength * exp(-length(uv - u.mouse) * 4.0);
      let thr = bayer4(in.pos.xy * 0.5);
      let q = select(0.0, 1.0, clamp(w, 0.0, 1.0) >= thr);
      let col = mix(u.bg.rgb, mix(u.c3.rgb, u.ribbon.rgb, uv.x), q * 0.85);
      return vec4<f32>(col, 1.0);
    }`,
  "color-bends": `${WGSL_HEADER}
    @fragment
    fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
      let uv = in.uv;
      let t = u.time * u.param.y;
      let m = (u.mouse - vec2<f32>(0.5)) * u.pointerStrength;
      let bend = sin(uv.x * (4.5 * u.param.x) + t + m.x * 1.1) * 0.22 + cos(uv.y * 3.2 - t * 0.7) * 0.18;
      let d = uv.y + bend + m.y * 0.28;
      var col = mix(u.c3.rgb, u.ribbon.rgb, smoothstep(0.1, 0.55, d));
      col = mix(col, u.c2.rgb, smoothstep(0.5, 0.92, d));
      col = mix(u.bg.rgb, col, 0.75);
      return vec4<f32>(col, 1.0);
    }`,
  grainient: `${WGSL_HEADER}
    @fragment
    fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
      let uv = in.uv;
      let t = u.time * u.param.y;
      let n = fbm(uv * (2.2 * u.param.x) + vec2<f32>(t, t * 0.6) + (u.mouse - vec2<f32>(0.5)) * (0.55 * u.pointerStrength));
      var col = mix(u.c3.rgb, u.ribbon.rgb, smoothstep(0.2, 0.65, n));
      col = mix(col, u.c2.rgb, smoothstep(0.55, 0.95, n));
      let grain = (hash21(in.pos.xy + vec2<f32>(fract(u.time))) - 0.5) * 0.08;
      col = mix(u.bg.rgb, col, 0.78) + vec3<f32>(grain);
      return vec4<f32>(clamp(col, vec3<f32>(0.0), vec3<f32>(1.0)), 1.0);
    }`,
  galaxy: `${WGSL_HEADER}
    @fragment
    fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
      let uv = (in.uv - vec2<f32>(0.5)) * vec2<f32>(u.res.x / max(u.res.y, 1.0), 1.0);
      let par = (u.mouse - vec2<f32>(0.5)) * (0.24 * u.pointerStrength);
      var col = u.bg.rgb;
      let neb = fbm((uv + par * 0.45) * 2.2 + vec2<f32>(u.time * 0.03));
      col = mix(col, mix(u.c3.rgb, u.ribbon.rgb, neb), clamp(neb * 0.32, 0.0, 1.0));
      for (var layer = 0; layer < 3; layer = layer + 1) {
        let fl = f32(layer + 1);
        let g = (uv + par * fl * 0.35 + vec2<f32>(0.0, u.time * (0.04 * u.param.y) * fl)) * (14.0 * fl * u.param.x);
        let id = floor(g);
        let f = fract(g) - vec2<f32>(0.5);
        let rnd = hash21(id + vec2<f32>(fl * 31.7));
        if (rnd > 0.86) {
          let tw = 0.6 + 0.4 * sin(u.time * (2.0 + rnd * 4.0) + rnd * 20.0);
          let star = (1.0 - smoothstep(0.0, 0.18, length(f))) * tw;
          col = mix(col, mix(u.ribbon.rgb, vec3<f32>(1.0), 0.5), clamp(star * (0.9 / fl), 0.0, 1.0));
        }
      }
      return vec4<f32>(clamp(col, vec3<f32>(0.0), vec3<f32>(1.0)), 1.0);
    }`,
  beams: `${WGSL_HEADER}
    @fragment
    fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
      let uv = in.uv;
      let m = (u.mouse - vec2<f32>(0.5)) * u.pointerStrength;
      let src = vec2<f32>(0.3 + m.x * 0.45, 1.1 + m.y * 0.15);
      let d = uv - src;
      let ang = atan2(d.y, d.x);
      let rays = 0.5 + 0.5 * sin(ang * (14.0 * u.param.x) + u.time * u.param.y + fbm(vec2<f32>(ang * 3.0, u.time * 0.2)) * 2.0);
      let fade = exp(-length(d) * 1.15);
      var col = mix(u.bg.rgb, u.ribbon.rgb, rays * fade * 0.85);
      col = mix(col, u.c2.rgb, clamp(rays * rays * rays * fade * 0.5, 0.0, 1.0));
      return vec4<f32>(col, 1.0);
    }`,
  "crt-warp": `${WGSL_HEADER}
    @fragment
    fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
      var p = in.uv * 2.0 - vec2<f32>(1.0);
      p = p * (1.0 + 0.08 * dot(p, p));
      let uv = p * 0.5 + vec2<f32>(0.5);
      let t = u.time * u.param.y;
      let m = (u.mouse - vec2<f32>(0.5)) * (0.24 * u.pointerStrength);
      var pl = fbm((uv + m) * (4.0 * u.param.x) + vec2<f32>(t * 0.4, -t * 0.3));
      pl = pl + 0.18 * u.pointerStrength * exp(-length(uv - u.mouse) * 4.2);
      let scan = 0.85 + 0.15 * sin(uv.y * u.res.y * 1.1);
      let col = mix(u.bg.rgb, mix(u.c3.rgb, u.ribbon.rgb, clamp(pl, 0.0, 1.0)), 0.8) * scan;
      let vig = 1.0 - smoothstep(0.45, 1.35, length(p));
      return vec4<f32>(col * vig, 1.0);
    }`,
  topography: `${WGSL_HEADER}
    @fragment
    fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
      let uv = in.uv * (2.4 * u.param.x);
      var h = fbm(uv + vec2<f32>(u.time * (u.param.y * 0.35), -u.time * (u.param.y * 0.22)));
      h = h + 0.32 * u.pointerStrength * exp(-length(in.uv - u.mouse) * 4.0);
      let lines = abs(fract(h * 14.0) - 0.5);
      let contour = 1.0 - smoothstep(0.015, 0.08, lines);
      let col = mix(u.bg.rgb, mix(u.c3.rgb, u.ribbon.rgb, clamp(h, 0.0, 1.0)), contour * 0.85);
      return vec4<f32>(col, 1.0);
    }`,
  waves: `${WGSL_HEADER}
    @fragment
    fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
      let uv = in.uv;
      var col = u.bg.rgb;
      for (var i = 0; i < 6; i = i + 1) {
        let fi = f32(i);
        var y = 0.16 + fi * 0.135;
        y = y + 0.055 * sin(uv.x * (5.0 * u.param.x) + u.time * (u.param.y + fi * 0.08) + fi * 1.1);
        y = y + (0.045 * u.pointerStrength) * exp(-abs(uv.x - u.mouse.x) * 4.0) * (u.mouse.y - 0.5);
        let line = 1.0 - smoothstep(0.002, 0.014, abs(uv.y - y));
        col = mix(col, mix(u.c3.rgb, u.ribbon.rgb, fi / 5.0), clamp(line * 0.8, 0.0, 1.0));
      }
      return vec4<f32>(clamp(col, vec3<f32>(0.0), vec3<f32>(1.0)), 1.0);
    }`,
});

const WEBGL_VERT_SRC = `
  attribute vec2 a_pos;
  varying vec2 v_uv;
  void main() {
    v_uv = a_pos * 0.5 + 0.5;
    gl_Position = vec4(a_pos, 0.0, 1.0);
  }
`;

export function hasWebGPU() {
  return typeof navigator !== "undefined" && Boolean(navigator.gpu) && typeof navigator.gpu.requestAdapter === "function";
}

// Initializes WebGPU when supported and falls back cleanly to WebGL without
// preserveDrawingBuffer stalls unless opts.preserveDrawingBuffer is explicitly true.
export async function createWallpaperRenderer(canvas, opts = {}) {
  const initialPreset = resolveWallpaperPreset(opts.preset || opts.shader || "aurora");
  let activeShader = String(opts.shader || initialPreset.shader || "aurora").trim().toLowerCase();
  const disableWebGPU = Boolean(opts.disableWebGPU);
  const powerPreference = opts.powerPreference || "default";
  const preserveDrawingBuffer = opts.preserveDrawingBuffer === true;
  const glslShaders = opts.glslShaders || WALLPAPER_SHADERS;
  const onDeviceLost = typeof opts.onDeviceLost === "function" ? opts.onDeviceLost : null;

  let disposed = false;
  let backend = "none";

  let wgpuDevice = null;
  let wgpuCtx = null;
  let wgpuFormat = "bgra8unorm";
  let wgpuUniformBuf = null;
  let wgpuBindGroupLayout = null;
  let wgpuBindGroup = null;
  const wgpuPipelines = new Map();
  const wgpuUniformData = new Float32Array(32);

  let gl = null;
  let glBuf = null;
  const glPrograms = new Map();

  async function ensureWebGPUPipeline(key) {
    if (!wgpuDevice || !wgpuBindGroupLayout) return null;
    const cached = wgpuPipelines.get(key);
    if (cached) return cached;
    const code = WGSL_SHADERS[key];
    if (!code) return null;
    try {
      const hasErrorScope =
        typeof wgpuDevice.pushErrorScope === "function" &&
        typeof wgpuDevice.popErrorScope === "function";
      if (hasErrorScope) wgpuDevice.pushErrorScope("validation");
      const mod = wgpuDevice.createShaderModule({ code });
      if (typeof mod.getCompilationInfo === "function") {
        const info = await mod.getCompilationInfo();
        if (Array.isArray(info?.messages) && info.messages.some((m) => m?.type === "error")) {
          if (hasErrorScope) {
            try { await wgpuDevice.popErrorScope(); } catch {}
          }
          return null;
        }
      }
      const layout = wgpuDevice.createPipelineLayout({ bindGroupLayouts: [wgpuBindGroupLayout] });
      const pipeline = wgpuDevice.createRenderPipeline({
        layout,
        vertex: { module: mod, entryPoint: "vs_main" },
        fragment: {
          module: mod,
          entryPoint: "fs_main",
          targets: [{ format: wgpuFormat }],
        },
        primitive: { topology: "triangle-list" },
      });
      if (hasErrorScope) {
        const valErr = await wgpuDevice.popErrorScope();
        if (valErr) return null;
      }
      wgpuPipelines.set(key, pipeline);
      return pipeline;
    } catch {
      return null;
    }
  }

  async function initWebGPU() {
    if (disableWebGPU || !canvas || !hasWebGPU()) return false;
    if (!WGSL_SHADERS[activeShader]) return false;
    try {
      // Request adapter and device before calling getContext("webgpu") so a
      // missing or failed GPU leaves the canvas free for WebGL fallback.
      const adapter = await navigator.gpu.requestAdapter({ powerPreference });
      if (!adapter || disposed) return false;
      const device = await adapter.requestDevice();
      if (!device || disposed) return false;
      const ctx = canvas.getContext("webgpu");
      if (!ctx || disposed) return false;
      const format = typeof navigator.gpu.getPreferredCanvasFormat === "function"
        ? navigator.gpu.getPreferredCanvasFormat()
        : "bgra8unorm";
      ctx.configure({ device, format, alphaMode: "opaque" });

      const uniformBuf = device.createBuffer({
        size: 128,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
      });
      const bgl = device.createBindGroupLayout({
        entries: [
          {
            binding: 0,
            visibility: GPUShaderStage.FRAGMENT,
            buffer: { type: "uniform" },
          },
        ],
      });
      const bg = device.createBindGroup({
        layout: bgl,
        entries: [{ binding: 0, resource: { buffer: uniformBuf } }],
      });

      wgpuDevice = device;
      wgpuCtx = ctx;
      wgpuFormat = format;
      wgpuUniformBuf = uniformBuf;
      wgpuBindGroupLayout = bgl;
      wgpuBindGroup = bg;

      const pipeline = await ensureWebGPUPipeline(activeShader);
      if (!pipeline || disposed) {
        try { uniformBuf.destroy(); } catch {}
        wgpuDevice = null;
        wgpuCtx = null;
        wgpuUniformBuf = null;
        wgpuBindGroupLayout = null;
        wgpuBindGroup = null;
        wgpuPipelines.clear();
        return false;
      }

      if (device.lost && typeof device.lost.then === "function") {
        device.lost.then((info) => {
          if (disposed) return;
          wgpuDevice = null;
          wgpuCtx = null;
          wgpuUniformBuf = null;
          wgpuBindGroupLayout = null;
          wgpuBindGroup = null;
          wgpuPipelines.clear();
          backend = "none";
          if (onDeviceLost) onDeviceLost(info);
        });
      }

      backend = "webgpu";
      return true;
    } catch {
      wgpuDevice = null;
      wgpuCtx = null;
      wgpuUniformBuf = null;
      wgpuBindGroupLayout = null;
      wgpuBindGroup = null;
      wgpuPipelines.clear();
      return false;
    }
  }

  function compileGlShader(type, src) {
    const s = gl.createShader(type);
    if (!s) return null;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      gl.deleteShader(s);
      return null;
    }
    return s;
  }

  function ensureWebGLProgram(key) {
    if (!gl) return null;
    if (glPrograms.has(key)) return glPrograms.get(key);
    const fragSrc = glslShaders[key] || WALLPAPER_SHADERS[key] || WALLPAPER_SHADERS.aurora;
    const vs = compileGlShader(gl.VERTEX_SHADER, WEBGL_VERT_SRC);
    const fs = compileGlShader(gl.FRAGMENT_SHADER, fragSrc);
    if (!vs || !fs) {
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
      glPrograms.set(key, null);
      return null;
    }
    const program = gl.createProgram();
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      glPrograms.set(key, null);
      return null;
    }
    const entry = {
      program,
      aPos: gl.getAttribLocation(program, "a_pos"),
      uRes: gl.getUniformLocation(program, "u_res"),
      uTime: gl.getUniformLocation(program, "u_time"),
      uMouse: gl.getUniformLocation(program, "u_mouse"),
      uPointerStrength: gl.getUniformLocation(program, "u_pointer_strength"),
      uC1: gl.getUniformLocation(program, "u_c1"),
      uC2: gl.getUniformLocation(program, "u_c2"),
      uC3: gl.getUniformLocation(program, "u_c3"),
      uBg: gl.getUniformLocation(program, "u_bg"),
      uRibbon: gl.getUniformLocation(program, "u_ribbon"),
      uParam: gl.getUniformLocation(program, "u_param"),
    };
    glPrograms.set(key, entry);
    return entry;
  }

  function initWebGL() {
    if (!canvas) return false;
    const glOpts = {
      alpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer,
      powerPreference,
    };
    gl = canvas.getContext("webgl2", glOpts);
    if (gl) {
      backend = "webgl2";
    } else {
      gl = canvas.getContext("webgl", glOpts) || canvas.getContext("experimental-webgl", glOpts) || null;
      if (gl) backend = "webgl";
    }
    if (!gl) return false;
    glBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, glBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    if (!ensureWebGLProgram(activeShader)) {
      gl = null;
      backend = "none";
      return false;
    }
    return true;
  }

  if (!(await initWebGPU())) {
    initWebGL();
  }

  async function setShader(nextShader) {
    const key = String(nextShader || activeShader).trim().toLowerCase();
    const resolved = resolveWallpaperPreset(key);
    const target = WGSL_SHADERS[key] || glslShaders[key] ? key : resolved.shader;
    if (backend === "webgpu") {
      if (!WGSL_SHADERS[target]) return false;
      const pipeline = await ensureWebGPUPipeline(target);
      if (!pipeline) return false;
      activeShader = target;
      return true;
    }
    if (backend === "webgl2" || backend === "webgl") {
      const prog = ensureWebGLProgram(target);
      if (!prog) return false;
      activeShader = target;
      return true;
    }
    activeShader = target;
    return false;
  }

  function render(frame = {}) {
    if (disposed || !canvas || backend === "none") return false;
    let width = Math.max(1, Math.round(frame.width ?? canvas.width ?? 1));
    let height = Math.max(1, Math.round(frame.height ?? canvas.height ?? 1));
    if (!opts.uncapped && (width > 960 || height > 540)) {
      const clamp = Math.min(960 / width, 540 / height);
      width = Math.max(1, Math.round(width * clamp));
      height = Math.max(1, Math.round(height * clamp));
    }
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;

    const time = Number.isFinite(Number(frame.time)) ? Number(frame.time) : 0;
    const mouseX = Number.isFinite(Number(frame.mouseX)) ? Number(frame.mouseX) : 0.5;
    const mouseY = Number.isFinite(Number(frame.mouseY)) ? Number(frame.mouseY) : 0.5;
    const pointerStrength = Number.isFinite(Number(frame.pointerStrength)) ? Number(frame.pointerStrength) : 0.35;
    const pal = frame.palette || computeShaderPalette("#f4f5f6", false);
    const rib = pal.ribbon || pal.main;
    const param = Array.isArray(frame.param) ? frame.param : initialPreset.p;

    if (backend === "webgpu" && wgpuDevice && wgpuCtx) {
      const pipeline = wgpuPipelines.get(activeShader);
      if (!pipeline) return false;
      const d = wgpuUniformData;
      d[0] = width;
      d[1] = height;
      d[2] = time;
      d[3] = pointerStrength;
      d[4] = mouseX;
      d[5] = 1.0 - mouseY;
      d[6] = 0;
      d[7] = 0;
      d[8] = pal.main[0];
      d[9] = pal.main[1];
      d[10] = pal.main[2];
      d[11] = 1.0;
      d[12] = pal.warm[0];
      d[13] = pal.warm[1];
      d[14] = pal.warm[2];
      d[15] = 1.0;
      d[16] = pal.cool[0];
      d[17] = pal.cool[1];
      d[18] = pal.cool[2];
      d[19] = 1.0;
      d[20] = pal.bg[0];
      d[21] = pal.bg[1];
      d[22] = pal.bg[2];
      d[23] = 1.0;
      d[24] = rib[0];
      d[25] = rib[1];
      d[26] = rib[2];
      d[27] = 1.0;
      d[28] = param[0];
      d[29] = param[1];
      d[30] = param[2];
      d[31] = 0;

      wgpuDevice.queue.writeBuffer(wgpuUniformBuf, 0, d);
      const encoder = wgpuDevice.createCommandEncoder();
      const view = wgpuCtx.getCurrentTexture().createView();
      const pass = encoder.beginRenderPass({
        colorAttachments: [
          {
            view,
            loadOp: "clear",
            storeOp: "store",
            clearValue: { r: pal.bg[0], g: pal.bg[1], b: pal.bg[2], a: 1 },
          },
        ],
      });
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, wgpuBindGroup);
      pass.draw(3, 1, 0, 0);
      pass.end();
      wgpuDevice.queue.submit([encoder.finish()]);
      return true;
    }

    if ((backend === "webgl2" || backend === "webgl") && gl && !gl.isContextLost()) {
      const entry = ensureWebGLProgram(activeShader);
      if (!entry) return false;
      gl.viewport(0, 0, width, height);
      gl.useProgram(entry.program);
      gl.bindBuffer(gl.ARRAY_BUFFER, glBuf);
      if (entry.aPos >= 0) {
        gl.enableVertexAttribArray(entry.aPos);
        gl.vertexAttribPointer(entry.aPos, 2, gl.FLOAT, false, 0, 0);
      }
      if (entry.uRes) gl.uniform2f(entry.uRes, width, height);
      if (entry.uTime) gl.uniform1f(entry.uTime, time);
      if (entry.uMouse) gl.uniform2f(entry.uMouse, mouseX, 1.0 - mouseY);
      if (entry.uPointerStrength) gl.uniform1f(entry.uPointerStrength, pointerStrength);
      if (entry.uC1) gl.uniform3f(entry.uC1, pal.main[0], pal.main[1], pal.main[2]);
      if (entry.uC2) gl.uniform3f(entry.uC2, pal.warm[0], pal.warm[1], pal.warm[2]);
      if (entry.uC3) gl.uniform3f(entry.uC3, pal.cool[0], pal.cool[1], pal.cool[2]);
      if (entry.uBg) gl.uniform3f(entry.uBg, pal.bg[0], pal.bg[1], pal.bg[2]);
      if (entry.uRibbon) gl.uniform3f(entry.uRibbon, rib[0], rib[1], rib[2]);
      if (entry.uParam) gl.uniform3f(entry.uParam, param[0], param[1], param[2]);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      return true;
    }

    return false;
  }

  function destroy() {
    disposed = true;
    if (wgpuUniformBuf) {
      try { wgpuUniformBuf.destroy(); } catch {}
      wgpuUniformBuf = null;
    }
    wgpuPipelines.clear();
    wgpuDevice = null;
    wgpuCtx = null;
    wgpuBindGroupLayout = null;
    wgpuBindGroup = null;
    if (gl) {
      for (const entry of glPrograms.values()) {
        if (entry && entry.program) {
          try { gl.deleteProgram(entry.program); } catch {}
        }
      }
      glPrograms.clear();
      if (glBuf) {
        try { gl.deleteBuffer(glBuf); } catch {}
        glBuf = null;
      }
      gl = null;
    }
    backend = "none";
  }

  return {
    get backend() { return backend; },
    get shader() { return activeShader; },
    setShader,
    render,
    destroy,
  };
}
