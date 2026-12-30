/*
 * 1:1 port of the Antigravity WebGL "threads" ribbon wallpaper shader.
 *
 * Grounded verbatim in:
 *   - ~/.local/share/antigravity-patch/live.js:L2486 (OPTIONS "threads", p: [1.05, 0.6, 1.0])
 *   - ~/.local/share/antigravity-patch/live.js:L2574-2603 (TIERS, POINTER_STRENGTHS, DEFAULT_CONFIG)
 *   - ~/.local/share/antigravity-patch/live.js:L2780-2893 (hexToRgb01, rgbToHsl, hslToRgb01, computePalette)
 *   - ~/.local/share/antigravity-patch/live.js:L2895-2945 (VERT_SRC, FRAG_HEADER)
 *   - ~/.local/share/antigravity-patch/live.js:L3275-3375 (SHADERS.threads: 32 Perlin2D threads + starfield dust)
 *   - ~/.local/share/antigravity-patch/live.js:L4943-4968, L5256-5271, L5598-5663 (DOM host, WebGL program, resize)
 *   - parity/css/stylesheets/live.css:L2078-2228 (#agy-fx-bg-host, .agy-fx-bg-canvas, #agy-fx-bg-dim, transparency)
 *
 * Zero bundler, zero npm, zero idle timers when document is hidden.
 */

export const THREADS_DEFAULTS = Object.freeze({
  id: "threads",
  param: Object.freeze([1.05, 0.6, 1.0]),
  pointerStrength: 0.35, /* subtle */
  opacity: 1.0,
  dim: 0.08,
  dprCap: 1.5,           /* balanced tier */
  accent: "#f4f5f6",
  bgColor: "",
  ribbonColor: "",
  isLight: false,
  bg: "#08080a",
});

export const THREADS_VERT_SRC = `
  attribute vec2 a_pos;
  varying vec2 v_uv;
  void main() {
    v_uv = a_pos * 0.5 + 0.5;
    gl_Position = vec4(a_pos, 0.0, 1.0);
  }
`;

export const THREADS_FRAG_SRC = `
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

  float Perlin2D(vec2 P) {
    vec2 Pi = floor(P);
    vec4 Pf_Pfmin1 = P.xyxy - vec4(Pi, Pi + 1.0);
    vec4 Pt = vec4(Pi.xy, Pi.xy + 1.0);
    Pt = Pt - floor(Pt * (1.0 / 71.0)) * 71.0;
    Pt += vec2(26.0, 161.0).xyxy;
    Pt *= Pt;
    Pt = Pt.xzxz * Pt.yyww;
    vec4 hash_x = fract(Pt * (1.0 / 951.135664));
    vec4 hash_y = fract(Pt * (1.0 / 642.949883));
    vec4 grad_x = hash_x - 0.49999;
    vec4 grad_y = hash_y - 0.49999;
    vec4 grad_results = inversesqrt(grad_x * grad_x + grad_y * grad_y) * (grad_x * Pf_Pfmin1.xzxz + grad_y * Pf_Pfmin1.yyww);
    grad_results *= 1.4142135623730950;
    vec2 blend = Pf_Pfmin1.xy * Pf_Pfmin1.xy * Pf_Pfmin1.xy * (Pf_Pfmin1.xy * (Pf_Pfmin1.xy * 6.0 - 15.0) + 10.0);
    vec4 blend2 = vec4(blend, vec2(1.0 - blend));
    return dot(grad_results, blend2.zxzx * blend2.wwyy);
  }

  void main() {
    float aspect = u_res.x / max(u_res.y, 1.0);
    float invAspect = 1.0 / max(aspect, 1.0);
    vec2 centered = (v_uv - 0.5) * vec2(aspect, 1.0);
    const float cA = 0.90630779;
    const float sA = 0.42261826;
    vec2 rot = vec2(centered.x * cA + centered.y * sA, -centered.x * sA + centered.y * cA);
    vec2 uv = vec2(rot.x * invAspect + 0.5, rot.y + 0.5);

    vec2 mCent = (u_mouse - 0.5) * vec2(aspect, 1.0);
    vec2 mRot = vec2(mCent.x * cA + mCent.y * sA, -mCent.x * sA + mCent.y * cA);
    vec2 mUv = vec2(mRot.x * invAspect + 0.5, mRot.y + 0.5);

    float waves = max(0.5, u_param.x);
    float speed = u_param.y;
    float timeScaled = u_time * speed * 0.1 + (u_mouse.x - 0.5) * (0.45 * u_pointer_strength);
    float mouseAmp = 1.0 + (u_mouse.y - 0.5) * (0.25 * u_pointer_strength);

    float uvxWaves = uv.x * waves;
    float t25 = timeScaled * 2.5;
    float mixW = clamp(uv.x, 0.0, 1.0) * 0.3;
    float n2 = Perlin2D(vec2(timeScaled * 3.5, (uvxWaves + timeScaled) * 3.5)) * 0.6666667;
    float dxM = uv.x - mUv.x;
    float dxM2 = dxM * dxM;
    bool nearMouse = (u_pointer_strength > 0.01) && (dxM2 < 0.14);
    float mousePad = nearMouse ? (0.18 * u_pointer_strength) : 0.0;

    vec3 accum = vec3(0.0);
    float alphaSum = 0.0;
    const float INV_COUNT = 1.0 / 32.0;

    for (int i = 0; i < 32; i++) {
      float perc = float(i) * INV_COUNT;
      float splitPoint = 0.04 + perc * 0.5;
      float ampNorm = smoothstep(splitPoint, max(0.7, splitPoint + 0.2), uv.x);
      float finalAmp = ampNorm * 0.42 * mouseAmp;
      float yBase = 0.5 + (perc - 0.5) * 0.38;

      float maxReach = finalAmp * 0.72 + mousePad + 0.02;
      if (abs(uv.y - yBase) > maxReach) continue;

      float n1 = Perlin2D(vec2(t25, (uvxWaves + perc) * 2.5));
      float xnoise = mix(n1, n2, mixW);
      float y = yBase + xnoise * 0.5 * finalAmp;
      if (nearMouse) {
        float dyM = y - mUv.y;
        float d2 = dxM2 + dyM * dyM;
        if (d2 < 0.14) {
          float pull = exp(-d2 * 40.0);
          y += dyM * pull * 0.16 * u_pointer_strength;
        }
      }
      float blur = smoothstep(splitPoint, splitPoint + 0.05, uv.x) * perc;
      float thickness = mix(0.0042, 0.0012, perc) + 0.0085 * blur;
      float d = abs(uv.y - y);
      if (d >= thickness) continue;

      float lineCov = 1.0 - smoothstep(0.0, thickness, d);
      float taper = 1.0 - smoothstep(0.0, 1.0, pow(max(perc, 0.0001), 0.3)) * 0.82;
      float cov = lineCov * taper * 0.58 * u_param.z;
      vec3 lineCol = mix(u_ribbon, u_c2, perc * 0.35);
      float w = cov * (1.0 - alphaSum);
      accum += lineCol * w;
      alphaSum = min(1.0, alphaSum + w);
      if (alphaSum > 0.995) break;
    }

    vec2 starGrid = v_uv * vec2(aspect * 38.0, 38.0);
    vec2 sid = floor(starGrid);
    vec2 sf = fract(starGrid) - 0.5;
    float sr = hash21(sid + 17.3);
    float dust = 0.0;
    if (sr > 0.945) {
      float tw = 0.45 + 0.55 * sin(u_time * (0.9 + sr * 2.0) + sr * 40.0);
      dust = (1.0 - smoothstep(0.0, 0.14, length(sf))) * tw * 0.28;
    }

    vec3 col = u_bg * (1.0 - alphaSum) + accum;
    col = mix(col, mix(u_ribbon, u_c2, 0.35), clamp(dust, 0.0, 1.0));
    gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
  }
`;

function clamp01(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}

export function hexToRgb01(hex, fallback = [0.66, 0.33, 0.97]) {
  if (typeof hex !== "string") return fallback;
  const h = hex.trim().replace(/^#/, "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h.length === 6 ? h : "";
  if (full.length !== 6) return fallback;
  const n = parseInt(full, 16);
  if (!Number.isFinite(n)) return fallback;
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function rgbToHsl(r, g, b) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h * 60, s, l];
}

function hslToRgb01(h, s, l) {
  const hh = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (hh < 60) [r, g, b] = [c, x, 0];
  else if (hh < 120) [r, g, b] = [x, c, 0];
  else if (hh < 180) [r, g, b] = [0, c, x];
  else if (hh < 240) [r, g, b] = [0, x, c];
  else if (hh < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return [clamp01(r + m, 0, 1), clamp01(g + m, 0, 1), clamp01(b + m, 0, 1)];
}

export function computePalette(accentHex, isLight = false, bgColorHex = "", ribbonColorHex = "") {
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
        clamp01(rr * 0.96 + (rl > 0.5 ? 0.03 : 0.08), 0, 1),
        clamp01(rg * 0.96 + (rl > 0.5 ? 0.03 : 0.08), 0, 1),
        clamp01(rb * 0.98 + (rl > 0.5 ? 0.02 : 0.10), 0, 1),
      ];
      const cool = [
        clamp01(rr * 0.88 + (rl > 0.5 ? 0.04 : 0.14), 0, 1),
        clamp01(rg * 0.88 + (rl > 0.5 ? 0.04 : 0.14), 0, 1),
        clamp01(rb * 0.92 + (rl > 0.5 ? 0.04 : 0.16), 0, 1),
      ];
      return { main: [rr, rg, rb], warm, cool, bg, ribbon: [rr, rg, rb], accent: accentRgb };
    }
    return {
      main: [rr, rg, rb],
      warm: hslToRgb01(rh + 24, clamp01(rs, 0.25, 0.95), clamp01(rl + 0.04, 0.2, 0.92)),
      cool: hslToRgb01(rh - 24, clamp01(rs * 0.9, 0.2, 0.9), clamp01(rl - 0.06, 0.15, 0.85)),
      bg,
      ribbon: [rr, rg, rb],
      accent: accentRgb,
    };
  }

  const [r, g, b] = accentRgb;
  const [h, s] = rgbToHsl(r, g, b);
  const grey = s < 0.12;
  if (grey) {
    const bgLum = 0.299 * bg[0] + 0.587 * bg[1] + 0.114 * bg[2];
    const useDarkForeground = hasCustomBg ? bgLum > 0.72 : isLight;
    if (useDarkForeground) {
      const main = [0.247, 0.247, 0.275];
      return {
        main,
        warm: [0.322, 0.322, 0.357],
        cool: [0.443, 0.443, 0.478],
        bg,
        ribbon: main,
        accent: accentRgb,
      };
    }
    const main = [0.957, 0.961, 0.965];
    return {
      main,
      warm: [0.831, 0.831, 0.847],
      cool: [0.545, 0.553, 0.580],
      bg,
      ribbon: main,
      accent: accentRgb,
    };
  }
  const L = isLight && !hasCustomBg ? 0.42 : 0.62;
  const S = clamp01(s * 0.85, 0.35, 0.78);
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

export function getThreadsHostHtml() {
  return (
    '<div id="agy-fx-bg-host" aria-hidden="true" style="display: block; visibility: visible; opacity: 1;">' +
    '<canvas class="agy-fx-bg-canvas" style="z-index: 0; opacity: 1;"></canvas>' +
    '<div id="agy-fx-bg-dim" style="opacity:0.08"></div>' +
    "</div>"
  );
}

export function getThreadsHostCss() {
  return `/* Verbatim from parity/css/stylesheets/live.css:L2078-2228 */
#agy-fx-bg-host {
  position: fixed !important;
  inset: 0 !important;
  width: 100vw !important;
  height: 100vh !important;
  z-index: 0 !important;
  pointer-events: none !important;
  overflow: hidden !important;
  background-color: var(--agy-bg-fallback, var(--agy-theme-bg, #08080a)) !important;
  contain: strict !important;
  isolation: isolate !important;
  will-change: transform !important;
  transform: translateZ(0) !important;
  transition: none !important;
}
.agy-fx-bg-canvas {
  will-change: transform !important;
  transform: translateZ(0) !important;
  backface-visibility: hidden !important;
}
.agy-fx-bg-canvas,
#agy-fx-bg-dim {
  position: absolute !important;
  inset: 0 !important;
  width: 100% !important;
  height: 100% !important;
  display: block !important;
  pointer-events: none !important;
  transition: none !important;
}
#agy-fx-bg-dim {
  background: #000000 !important;
  z-index: 2 !important;
}
html.agy-bg-active #root {
  position: relative;
  z-index: 1;
}
html.agy-bg-active,
html.agy-bg-active body,
html.agy-bg-active #root,
html.agy-bg-active #root > div {
  background: transparent !important;
  background-color: transparent !important;
}
html.agy-bg-active.agy-bg-active,
html.agy-bg-active.agy-bg-active body,
html.agy-bg-active.agy-custom-theme-active,
html.agy-bg-active.agy-custom-theme-active body,
html.agy-bg-active[data-agy-theme],
html.agy-bg-active[data-agy-theme] body,
html.agy-bg-active.agy-bg-active [data-theme] {
  --body-background: transparent !important;
  --background: transparent !important;
  --color-background: transparent !important;
  --shell: transparent !important;
  --shell-canvas: transparent !important;
  --bg-primary: transparent !important;
}
html.agy-bg-active .agy-shell,
html.agy-bg-active .agy-inset-shell,
html.agy-bg-active .agy-sheet,
html.agy-bg-active .bg-background,
html.agy-bg-active .bg-shell,
html.agy-bg-active .bg-shell-canvas,
html.agy-bg-active[data-agy-theme] .agy-shell,
html.agy-bg-active[data-agy-theme] .agy-inset-shell,
html.agy-bg-active[data-agy-theme] .agy-sheet,
html.agy-bg-active[data-agy-theme] .bg-background,
html.agy-bg-active[data-agy-theme] .bg-shell,
html.agy-bg-active[data-agy-theme] .bg-shell-canvas {
  background-color: transparent !important;
  --shell: transparent !important;
  --shell-canvas: transparent !important;
  --background: transparent !important;
  --color-background: transparent !important;
}`;
}

export function mountThreadsRibbon(opts = {}) {
  if (typeof document === "undefined") return null;
  const canvas = opts.canvas || document.querySelector("#agy-fx-bg-host > .agy-fx-bg-canvas");
  if (!canvas) return null;
  const gl = canvas.getContext("webgl", { alpha: false, antialias: false, preserveDrawingBuffer: false });
  if (!gl) return null;

  const compile = (type, src) => {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  };

  const vs = compile(gl.VERTEX_SHADER, THREADS_VERT_SRC);
  const fs = compile(gl.FRAGMENT_SHADER, THREADS_FRAG_SRC);
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }

  let uRes = null;
  let uTime = null;
  let uMouse = null;
  let uPtr = null;
  let uC1 = null;
  let uC2 = null;
  let uC3 = null;
  let uBg = null;
  let uRibbon = null;
  let uParam = null;

  const initResources = () => {
    const vs = compile(gl.VERTEX_SHADER, THREADS_VERT_SRC);
    const fs = compile(gl.FRAGMENT_SHADER, THREADS_FRAG_SRC);
    if (!vs || !fs) {
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
      return false;
    }

    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      gl.deleteProgram(prog);
      return false;
    }
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const aPos = gl.getAttribLocation(prog, "a_pos");
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    uRes = gl.getUniformLocation(prog, "u_res");
    uTime = gl.getUniformLocation(prog, "u_time");
    uMouse = gl.getUniformLocation(prog, "u_mouse");
    uPtr = gl.getUniformLocation(prog, "u_pointer_strength");
    uC1 = gl.getUniformLocation(prog, "u_c1");
    uC2 = gl.getUniformLocation(prog, "u_c2");
    uC3 = gl.getUniformLocation(prog, "u_c3");
    uBg = gl.getUniformLocation(prog, "u_bg");
    uRibbon = gl.getUniformLocation(prog, "u_ribbon");
    uParam = gl.getUniformLocation(prog, "u_param");
    return true;
  };

  if (!initResources()) return null;

  const cfg = { ...THREADS_DEFAULTS, ...opts };
  const palette = computePalette(
    cfg.accent,
    Boolean(cfg.isLight),
    cfg.bgColor || (opts.bg ?? ""),
    cfg.ribbonColor || (opts.ribbon ?? "")
  );
  const c1 = opts.c1 ? hexToRgb01(opts.c1) : palette.main;
  const c2 = opts.c2 ? hexToRgb01(opts.c2) : palette.warm;
  const c3 = opts.c3 ? hexToRgb01(opts.c3) : palette.cool;
  const bg = palette.bg;
  const ribbon = palette.ribbon;

  const motionMq =
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)")
      : null;
  let reducedMotion = Boolean(motionMq && motionMq.matches);
  let contextLost = false;

  let mouseX = 0.5;
  let mouseY = 0.5;
  const onPointerMove = (e) => {
    const w = window.innerWidth || 1;
    const h = window.innerHeight || 1;
    mouseX = Math.max(0, Math.min(1, e.clientX / w));
    mouseY = Math.max(0, Math.min(1, 1 - e.clientY / h));
  };
  window.addEventListener("pointermove", onPointerMove, { passive: true });

  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, cfg.dprCap);
    const w = Math.max(64, Math.floor((window.innerWidth || 1) * dpr));
    const h = Math.max(64, Math.floor((window.innerHeight || 1) * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
  };
  resize();
  window.addEventListener("resize", resize, { passive: true });

  let rafId = 0;
  let alive = true;
  const t0 = performance.now();

  const renderOnce = (now) => {
    const elapsed = (now - t0) * 0.001;
    gl.uniform2f(uRes, canvas.width, canvas.height);
    gl.uniform1f(uTime, elapsed);
    gl.uniform2f(uMouse, mouseX, mouseY);
    gl.uniform1f(uPtr, cfg.pointerStrength);
    gl.uniform3fv(uC1, c1);
    gl.uniform3fv(uC2, c2);
    gl.uniform3fv(uC3, c3);
    gl.uniform3fv(uBg, bg);
    gl.uniform3fv(uRibbon, ribbon);
    gl.uniform3fv(uParam, cfg.param);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };

  const stopLoop = () => {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  };

  const drawFrame = (now) => {
    if (!alive || contextLost || reducedMotion || document.hidden) {
      rafId = 0;
      return;
    }
    renderOnce(now);
    rafId = requestAnimationFrame(drawFrame);
  };

  const onVis = () => {
    if (!alive) return;
    if (document.hidden) {
      stopLoop();
      return;
    }
    if (!reducedMotion && !contextLost && !rafId) {
      rafId = requestAnimationFrame(drawFrame);
    }
  };

  const onMotionChange = (e) => {
    if (!alive) return;
    reducedMotion = Boolean(e && e.matches);
    if (reducedMotion) {
      stopLoop();
      if (!contextLost && !document.hidden) {
        renderOnce(t0);
      }
    } else if (!document.hidden && !contextLost && !rafId) {
      rafId = requestAnimationFrame(drawFrame);
    }
  };

  const onContextLost = (e) => {
    if (e && typeof e.preventDefault === "function") e.preventDefault();
    contextLost = true;
    stopLoop();
  };

  const onContextRestored = () => {
    if (!alive) return;
    contextLost = false;
    if (!initResources()) return;
    resize();
    if (!document.hidden) {
      renderOnce(reducedMotion ? t0 : performance.now());
    }
    if (!reducedMotion && !document.hidden && !rafId) {
      rafId = requestAnimationFrame(drawFrame);
    }
  };

  document.addEventListener("visibilitychange", onVis);
  canvas.addEventListener("webglcontextlost", onContextLost);
  canvas.addEventListener("webglcontextrestored", onContextRestored);
  if (motionMq) {
    if (typeof motionMq.addEventListener === "function") {
      motionMq.addEventListener("change", onMotionChange);
    } else if (typeof motionMq.addListener === "function") {
      motionMq.addListener(onMotionChange);
    }
  }

  if (!document.hidden) {
    renderOnce(t0);
    if (!reducedMotion) {
      rafId = requestAnimationFrame(drawFrame);
    }
  }

  return {
    destroy() {
      alive = false;
      stopLoop();
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVis);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      canvas.removeEventListener("webglcontextrestored", onContextRestored);
      if (motionMq) {
        if (typeof motionMq.removeEventListener === "function") {
          motionMq.removeEventListener("change", onMotionChange);
        } else if (typeof motionMq.removeListener === "function") {
          motionMq.removeListener(onMotionChange);
        }
      }
    },
  };
}
