/*
 * 1:1 port of the Antigravity WebGL "threads" ribbon wallpaper shader.
 *
 * Grounded verbatim in:
 *   - ~/.local/share/antigravity-patch/live.js:L2486 (OPTIONS "threads", p: [1.05, 0.6, 1.0])
 *   - ~/.local/share/antigravity-patch/live.js:L2555-2579 (TIERS, POINTER_STRENGTHS, DEFAULT_CONFIG)
 *   - ~/.local/share/antigravity-patch/live.js:L2872-2925 (VERT_SRC, FRAG_HEADER)
 *   - ~/.local/share/antigravity-patch/live.js:L3176-3279 (SHADERS.threads: 32 Perlin2D threads + starfield dust)
 *   - parity/css/stylesheets/live.css:L2078-2230 (#agy-fx-bg-host, .agy-fx-bg-canvas, #agy-fx-bg-dim)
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
  bg: "#0c1f17",
  ribbon: "#e23a3a",
  c1: "#e23a3a",
  c2: "#ff8a8a",
  c3: "#143326",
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
      dust = smoothstep(0.14, 0.0, length(sf)) * tw * 0.28;
    }

    vec3 col = u_bg * (1.0 - alphaSum) + accum;
    col = mix(col, mix(u_ribbon, u_c2, 0.35), clamp(dust, 0.0, 1.0));
    gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
  }
`;

export function hexToRgb01(hex, fallback = [0.047, 0.122, 0.09]) {
  if (typeof hex !== "string") return fallback;
  const h = hex.trim().replace(/^#/, "");
  if (h.length === 3) {
    return [
      parseInt(h[0] + h[0], 16) / 255,
      parseInt(h[1] + h[1], 16) / 255,
      parseInt(h[2] + h[2], 16) / 255,
    ];
  }
  if (h.length === 6) {
    return [
      parseInt(h.slice(0, 2), 16) / 255,
      parseInt(h.slice(2, 4), 16) / 255,
      parseInt(h.slice(4, 6), 16) / 255,
    ];
  }
  return fallback;
}

export function getThreadsHostHtml() {
  return (
    '<div id="agy-fx-bg-host" data-testid="agy-fx-bg-host" aria-hidden="true">' +
    '<canvas id="agy-fx-bg-canvas" class="agy-fx-bg-canvas" aria-hidden="true"></canvas>' +
    '<div id="agy-fx-bg-dim" style="opacity:0.08"></div>' +
    "</div>"
  );
}

export function getThreadsHostCss() {
  return `/* Verbatim from parity/css/stylesheets/live.css:L2078-2230 */
#agy-fx-bg-host {
  position: fixed !important;
  inset: 0 !important;
  width: 100vw !important;
  height: 100vh !important;
  z-index: 0 !important;
  pointer-events: none !important;
  overflow: hidden !important;
  background-color: var(--agy-bg-fallback, var(--agy-theme-bg, #0c1f17)) !important;
  contain: strict !important;
  isolation: isolate !important;
  will-change: transform !important;
  transform: translateZ(0) !important;
}
.agy-fx-bg-canvas,
#agy-fx-bg-dim {
  position: absolute !important;
  inset: 0 !important;
  width: 100% !important;
  height: 100% !important;
  display: block !important;
  pointer-events: none !important;
}
#agy-fx-bg-dim {
  background: #000000 !important;
  z-index: 2 !important;
}
html.agy-bg-active #root {
  position: relative;
  z-index: 1;
}`;
}

export function mountThreadsRibbon(opts = {}) {
  if (typeof document === "undefined") return null;
  const canvas = opts.canvas || document.getElementById("agy-fx-bg-canvas");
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
  if (!vs || !fs) return null;

  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const aPos = gl.getAttribLocation(prog, "a_pos");
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  const uRes = gl.getUniformLocation(prog, "u_res");
  const uTime = gl.getUniformLocation(prog, "u_time");
  const uMouse = gl.getUniformLocation(prog, "u_mouse");
  const uPtr = gl.getUniformLocation(prog, "u_pointer_strength");
  const uC1 = gl.getUniformLocation(prog, "u_c1");
  const uC2 = gl.getUniformLocation(prog, "u_c2");
  const uC3 = gl.getUniformLocation(prog, "u_c3");
  const uBg = gl.getUniformLocation(prog, "u_bg");
  const uRibbon = gl.getUniformLocation(prog, "u_ribbon");
  const uParam = gl.getUniformLocation(prog, "u_param");

  const cfg = { ...THREADS_DEFAULTS, ...opts };
  const c1 = hexToRgb01(cfg.c1);
  const c2 = hexToRgb01(cfg.c2);
  const c3 = hexToRgb01(cfg.c3);
  const bg = hexToRgb01(cfg.bg);
  const ribbon = hexToRgb01(cfg.ribbon);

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
    const w = Math.max(1, Math.round((window.innerWidth || 1829) * dpr));
    const h = Math.max(1, Math.round((window.innerHeight || 983) * dpr));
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

  const drawFrame = (now) => {
    if (!alive) return;
    if (document.hidden) {
      rafId = 0;
      return;
    }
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
    rafId = requestAnimationFrame(drawFrame);
  };

  const onVis = () => {
    if (!document.hidden && alive && !rafId) {
      rafId = requestAnimationFrame(drawFrame);
    }
  };
  document.addEventListener("visibilitychange", onVis);
  rafId = requestAnimationFrame(drawFrame);

  return {
    destroy() {
      alive = false;
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVis);
    },
  };
}
