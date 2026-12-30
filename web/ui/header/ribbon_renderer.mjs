/*
 * Verbatim 1:1 WebGL "threads" ribbon wallpaper renderer.
 * Ported directly from ~/.local/share/antigravity-patch/backgrounds.js:
 *   - FRAG_HEADER (L415-455)
 *   - threads fragment shader (L709-812)
 *   - default params p = [1.05, 0.6, 1.0] (L19)
 *
 * Consumed by @ui-shell / @ui-motion / @web so the live page renders the real
 * 32-strand Perlin2D flowing ribbons and 38x38 twinkling starfield specks
 * instead of fake static SVG curves.
 */

export const THREADS_DEFAULT_PARAMS = [1.05, 0.6, 1.0];

export const THREADS_VERT_GLSL = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

export const THREADS_FRAG_GLSL = `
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

export function hexToRgb01(hex) {
  const clean = String(hex || '#000000').replace('#', '');
  const n = parseInt(clean.length === 3
    ? clean.split('').map((c) => c + c).join('')
    : clean, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export function mountThreadsRibbonCanvas(canvas, opts = {}) {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, preserveDrawingBuffer: false });
  if (!gl) return null;

  const compile = (type, src) => {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(sh) || 'shader compile error');
    }
    return sh;
  };

  const bg = hexToRgb01(opts.bgHex || '#0c1f17');
  const ribbon = hexToRgb01(opts.ribbonHex || '#e23a3a');
  const warm = [Math.min(1, ribbon[0] * 1.15 + 0.08), Math.min(1, ribbon[1] * 0.9 + 0.06), Math.min(1, ribbon[2] * 0.8 + 0.04)];
  const cool = [bg[0] * 1.4, bg[1] * 1.4, bg[2] * 1.4];
  const param = opts.param || THREADS_DEFAULT_PARAMS;
  const pointerStrength = opts.pointerStrength !== undefined ? opts.pointerStrength : 0.35;

  let uRes = null;
  let uTime = null;
  let uMouse = null;

  const initResources = () => {
    const prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, THREADS_VERT_GLSL));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, THREADS_FRAG_GLSL));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(prog) || 'program link error');
    }
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const posLoc = gl.getAttribLocation(prog, 'a_pos');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    uRes = gl.getUniformLocation(prog, 'u_res');
    uTime = gl.getUniformLocation(prog, 'u_time');
    uMouse = gl.getUniformLocation(prog, 'u_mouse');
    const uPtr = gl.getUniformLocation(prog, 'u_pointer_strength');
    const uC1 = gl.getUniformLocation(prog, 'u_c1');
    const uC2 = gl.getUniformLocation(prog, 'u_c2');
    const uC3 = gl.getUniformLocation(prog, 'u_c3');
    const uBg = gl.getUniformLocation(prog, 'u_bg');
    const uRibbon = gl.getUniformLocation(prog, 'u_ribbon');
    const uParam = gl.getUniformLocation(prog, 'u_param');

    gl.uniform3fv(uC1, ribbon);
    gl.uniform3fv(uC2, warm);
    gl.uniform3fv(uC3, cool);
    gl.uniform3fv(uBg, bg);
    gl.uniform3fv(uRibbon, ribbon);
    gl.uniform3fv(uParam, param);
    gl.uniform1f(uPtr, pointerStrength);
  };

  initResources();

  const motionMq =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null;
  let reducedMotion = Boolean(motionMq && motionMq.matches);
  let contextLost = false;
  let alive = true;
  let mx = 0.5;
  let my = 0.5;
  let rafId = 0;
  const start = performance.now();

  const isPaused = () => Boolean(opts.staticFrame || reducedMotion || contextLost || document.hidden);

  const stopLoop = () => {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  };

  const onMove = (e) => {
    const r = canvas.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      mx = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
      my = 1 - Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
    }
  };
  window.addEventListener('pointermove', onMove, { passive: true });

  const renderOnce = (now) => {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const w = Math.max(1, Math.floor(canvas.clientWidth * dpr));
    const h = Math.max(1, Math.floor(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
    gl.uniform2f(uRes, w, h);
    gl.uniform1f(uTime, (now - start) * 0.001);
    gl.uniform2f(uMouse, mx, my);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };

  const renderFrame = (now) => {
    if (!alive || isPaused()) {
      rafId = 0;
      return;
    }
    renderOnce(now);
    rafId = requestAnimationFrame(renderFrame);
  };

  const onVis = () => {
    if (!alive) return;
    if (document.hidden) {
      stopLoop();
      return;
    }
    if (!isPaused() && !rafId) {
      rafId = requestAnimationFrame(renderFrame);
    }
  };

  const onMotionChange = (e) => {
    if (!alive) return;
    reducedMotion = Boolean(e && e.matches);
    if (reducedMotion) {
      stopLoop();
      if (!contextLost && !document.hidden) {
        renderOnce(start);
      }
    } else if (!isPaused() && !rafId) {
      rafId = requestAnimationFrame(renderFrame);
    }
  };

  const onContextLost = (e) => {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    contextLost = true;
    stopLoop();
  };

  const onContextRestored = () => {
    if (!alive) return;
    contextLost = false;
    try {
      initResources();
    } catch (_) {
      return;
    }
    if (!document.hidden) {
      renderOnce(opts.staticFrame || reducedMotion ? start : performance.now());
    }
    if (!isPaused() && !rafId) {
      rafId = requestAnimationFrame(renderFrame);
    }
  };

  document.addEventListener('visibilitychange', onVis);
  canvas.addEventListener('webglcontextlost', onContextLost);
  canvas.addEventListener('webglcontextrestored', onContextRestored);
  if (motionMq) {
    if (typeof motionMq.addEventListener === 'function') {
      motionMq.addEventListener('change', onMotionChange);
    } else if (typeof motionMq.addListener === 'function') {
      motionMq.addListener(onMotionChange);
    }
  }

  if (!document.hidden) {
    renderOnce(start);
    if (!opts.staticFrame && !reducedMotion) {
      rafId = requestAnimationFrame(renderFrame);
    }
  }

  return {
    destroy() {
      alive = false;
      stopLoop();
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('visibilitychange', onVis);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      if (motionMq) {
        if (typeof motionMq.removeEventListener === 'function') {
          motionMq.removeEventListener('change', onMotionChange);
        } else if (typeof motionMq.removeListener === 'function') {
          motionMq.removeListener(onMotionChange);
        }
      }
    }
  };
}
