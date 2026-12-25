/*
 * Post-paint progressive hydration bridge for web/ui/shell/.
 * First paint is 100% static HTML + verbatim CSS (zero spinner, zero C round-trip).
 * This script attaches event handlers after paint, upgrades greeting metrics when
 * Google Sans Flex finishes swapping in, and bridges to window.csgRuntime once
 * the C11 WASM core initializes. Zero idle timers.
 */

const SHELL_EVENTS = {
  newConversation: 1001,
  navAutomations: 1002,
  navPlugins: 1003,
  togglePinned: 1004,
  toggleUnread: 1005,
  openSettings: 1006,
  moreActions: 1007,
  toggleSidebar: 1008,
  openSearch: 1009,
  toggleAuxPanel: 1010,
};

function notifyCore(eventId, detail = "") {
  const rt = window.csgRuntime;
  if (rt && typeof rt.dispatchEvent === "function") {
    rt.dispatchEvent(eventId, 1, detail);
  }
  window.dispatchEvent(new CustomEvent("csg:shell-action", { detail: { eventId, detail } }));
}

function trackGoogleSansFlex() {
  if (typeof document === "undefined" || !document.fonts || !document.fonts.load) return;
  document.fonts
    .load('350 24px "Google Sans Flex"')
    .then((faces) => {
      if (faces && faces.length > 0) {
        document.body.dataset.fontLoaded = "google-sans-flex";
      }
    })
    .catch(() => {});
}

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

/* Mulberry32 PRNG matching parity/reverse/bundles/main.js Qce */
function mulberry32(seedInit) {
  let s = seedInit >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* 1:1 port of frost crystal ferns (Yce/Zce/$ce/ade) from parity/reverse/bundles/main.js:20735-20745 */
function drawFrostFern(ctx, seed, x0, y0, angle, len, depth, alpha, progress) {
  if (progress <= 0 || len < 2.5) return;
  const rng = mulberry32(seed);
  const steps = Math.max(3, Math.round(len / 4.5));
  const stepLen = len / steps;
  let x = x0;
  let y = y0;
  let a = angle;
  for (let i = 1; i <= steps; i++) {
    a += (rng() - 0.5) * 0.16;
    const t = i / steps;
    const prevT = (i - 1) / steps;
    const r1 = rng();
    const r2 = rng();
    const nx = x + Math.cos(a) * stepLen;
    const ny = y + Math.sin(a) * stepLen;
    if (prevT < progress) {
      const seg = clamp01((progress - prevT) * steps);
      ctx.globalAlpha = clamp01(alpha * (1 - t * 0.7));
      ctx.lineWidth = Math.max(0.45, (1.05 - depth * 0.28) * (1 - t * 0.45));
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (nx - x) * seg, y + (ny - y) * seg);
      ctx.stroke();
      if ((depth < 1 || (depth < 2 && len > 13)) && i < steps && seg >= 1) {
        const subLen = len * 0.36 * (1 - t * 0.8) * (0.7 + r1 * 0.6);
        const subProg = clamp01(((progress - t) / (1 - t + 0.001)) * 1.15);
        const subSeed = (seed * 31 + i * 7) % 2147483000;
        drawFrostFern(ctx, subSeed + 1, nx, ny, a + 0.95, subLen, depth + 1, alpha * 0.8, subProg);
        drawFrostFern(ctx, subSeed + 2, nx, ny, a - 0.95, subLen * (0.6 + r2 * 0.6), depth + 1, alpha * 0.8, subProg);
      }
    }
    x = nx;
    y = ny;
  }
}

function drawFrostCorner(ctx, ox, oy, sx, sy, scale, seed, grow, radius) {
  const reach = 175 * scale * (0.25 + 0.75 * grow);
  if (reach <= 1) return;
  const r = Math.max(1, Math.min(radius, reach));
  const rng = mulberry32(seed);
  const speckCount = Math.round(1300 * scale);
  const specks = [];
  for (let i = 0; i < speckCount; i++) {
    const d = Math.pow(rng(), 1.7) * (175 * scale);
    const th = (rng() * Math.PI) / 2;
    const p = rng();
    specks.push({ x: Math.cos(th) * d, y: Math.sin(th) * d, d, baseAlpha: 0.05 + p * 0.3, size: rng() < 0.08 ? 1.4 : 0.8 });
  }
  const frng = mulberry32(seed + 99);
  const ferns = [];
  for (let h = r - 2; h < 150 * scale; h += 9 + frng() * 7) {
    ferns.push({ x: h, y: 0, a: Math.PI / 2 + (frng() - 0.5) * 0.9, d: h });
  }
  for (let h = r - 2; h < 84 * scale + 12; h += 9 + frng() * 7) {
    ferns.push({ x: 0, y: h, a: (frng() - 0.5) * 0.9, d: h * 1.7 });
  }
  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(sx, sy);
  const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, reach);
  grad.addColorStop(0, `rgba(218,236,255,${(0.2 * grow).toFixed(3)})`);
  grad.addColorStop(0.45, `rgba(218,236,255,${(0.06 * grow).toFixed(3)})`);
  grad.addColorStop(1, "rgba(218,236,255,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, reach, reach);
  ctx.fillStyle = "rgb(236,246,255)";
  for (const sp of specks) {
    if (sp.d > reach) continue;
    ctx.globalAlpha = clamp01((1 - sp.d / reach) * sp.baseAlpha * 0.35 * grow);
    ctx.fillRect(sp.x, sp.y, sp.size, sp.size);
  }
  ctx.strokeStyle = "rgb(232,244,255)";
  ferns.forEach((f, idx) => {
    const near = 1 - clamp01(f.d / (150 * scale));
    const flen = (5 + 24 * Math.pow(near, 1.3)) * Math.pow(scale, 0.5) * (0.6 + frng() * 0.7);
    drawFrostFern(ctx, seed * 13 + idx * 101, f.x, f.y, f.a, flen, 0, 0.1 + 0.3 * near, clamp01(grow * 1.7 - (1 - near) * 0.7));
  });
  ctx.globalAlpha = 1;
  ctx.restore();
}

function renderComposerFrost() {
  const canvas = document.getElementById("csg-frost-canvas");
  if (!canvas || !canvas.getContext) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(1, Math.round(rect.width || 768));
  const h = Math.max(1, Math.round(rect.height || 118));
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const scale = Math.min(1, (w * 0.92) / 680);
  drawFrostCorner(ctx, w, 0, -1, 1, scale, 7, 0.9, 21);
  drawFrostCorner(ctx, 0, h, 1, -1, 0.36 * scale, 23, 0.9, 21);
}

/* 1:1 port of snow + per-pixel Float32Array snowdrift from parity/reverse/bundles/main.js:20745-20767 */
function startChristmasSnow() {
  renderComposerFrost();
  const canvas = document.getElementById("csg-snow-canvas");
  if (!canvas || !canvas.getContext) return;
  const reducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const rect = canvas.getBoundingClientRect();
  const W = Math.max(320, Math.round(rect.width || 800));
  const H = 124;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const driftX = 16;
  const driftY = 96;
  const driftW = Math.max(64, W - 32);
  const margin = 10;
  const cornerR = 26;
  const contextFraction = 0.5;
  const rng = mulberry32(5);

  /* Per-pixel corner curve p[i] and 3-harmonic sine target n[i] + live height m[i] */
  const p = new Float32Array(driftW);
  const n = new Float32Array(driftW);
  const m = new Float32Array(driftW);
  for (let i = 0; i < driftW; i++) {
    const edge = Math.min(i, driftW - 1 - i);
    if (edge < cornerR) {
      const dx = cornerR - edge;
      p[i] = cornerR - Math.sqrt(Math.max(0, cornerR * cornerR - dx * dx));
    } else {
      p[i] = 0;
    }
    const taper = clamp01((edge - margin) / 22);
    const wave =
      2.6 +
      0.95 * Math.sin((i / driftW) * Math.PI * 3.0 + 0.4) +
      0.55 * Math.sin((i / driftW) * Math.PI * 7.0 + 1.2) +
      0.3 * Math.sin((i / driftW) * Math.PI * 13.0 + 2.1);
    n[i] = Math.max(0, wave * taper);
    m[i] = n[i];
  }

  const maxFlakes = 44;
  const activeFlakes = Math.min(maxFlakes, Math.round(20 + 24 * Math.pow(clamp01(contextFraction), 1.5)));
  const resetFlake = (f, fromTop) => {
    f.x = rng() * W;
    f.y = fromTop ? -4 - rng() * 18 : rng() * driftY;
    f.r = 0.8 + rng() * 1.45;
    f.vy = 16 + rng() * 18;
    f.sw = 1.1 + rng() * 1.3;
    f.ph = rng() * Math.PI * 2;
    f.a = 0.35 + rng() * 0.55;
  };
  const flakes = Array.from({ length: maxFlakes }, () => {
    const f = { x: 0, y: 0, r: 1, vy: 20, sw: 1.5, ph: 0, a: 0.6 };
    resetFlake(f, false);
    return f;
  });

  const driftGrad = ctx.createLinearGradient(0, driftY - 14.4, 0, driftY + 3);
  driftGrad.addColorStop(0, "rgba(255,255,255,0.98)");
  driftGrad.addColorStop(1, "rgba(206,224,246,0.95)");

  let driftPath = null;
  let dirtyPath = true;
  let elapsed = 0;
  let lastTs = 0;
  let rafId = 0;

  const drawFrame = (dt) => {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    elapsed += dt;

    if (dt > 0) {
      const relax = Math.min(1, dt * 4);
      for (let i = margin; i < driftW - margin; i++) {
        const cap = n[i] + 2.4 * clamp01((Math.min(i, driftW - 1 - i) - margin) / 22);
        if (m[i] < n[i] - 0.02) {
          m[i] += (n[i] - m[i]) * relax;
          dirtyPath = true;
        } else if (m[i] > cap + 0.02) {
          m[i] += (cap - m[i]) * relax;
          dirtyPath = true;
        }
      }
      ctx.fillStyle = "rgb(255,255,255)";
      for (let i = 0; i < activeFlakes; i++) {
        const f = flakes[i];
        const prevY = f.y;
        f.y += f.vy * dt;
        f.x += Math.sin(elapsed * f.sw + f.ph) * 7 * dt;
        const idx = Math.round(f.x - driftX);
        if (idx > 8 && idx < driftW - 8) {
          const surfaceY = driftY + p[idx] - m[idx];
          if (prevY < surfaceY && f.y >= surfaceY) {
            for (let off = -5; off <= 5; off++) {
              const j = idx + off;
              if (j >= 0 && j < driftW) {
                const cap = n[j] + 2.4 * clamp01((Math.min(j, driftW - 1 - j) - margin) / 22);
                const nextH = Math.min(cap, m[j] + 0.3 * f.r * Math.exp((-off * off) / 8));
                if (nextH > m[j]) {
                  m[j] = nextH;
                  dirtyPath = true;
                }
              }
            }
            resetFlake(f, true);
            continue;
          }
        }
        if (f.y > H + 4) resetFlake(f, true);
        const alpha =
          f.a *
          clamp01(f.y / 22) *
          (f.y > driftY + 4 ? clamp01(1 - (f.y - (driftY + 4)) / 18) : 1);
        if (alpha > 0.01) {
          ctx.globalAlpha = clamp01(alpha);
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    ctx.globalAlpha = 1;
    if (dirtyPath || !driftPath) {
      const path = new Path2D();
      path.moveTo(driftX + margin, driftY + p[margin] + 0.6);
      for (let i = margin; i < driftW - margin; i++) {
        path.lineTo(driftX + i, driftY + p[i] - m[i]);
      }
      for (let i = driftW - margin - 1; i >= margin; i--) {
        path.lineTo(driftX + i, driftY + p[i] + 0.6);
      }
      path.closePath();
      driftPath = path;
      dirtyPath = false;
    }
    ctx.fillStyle = driftGrad;
    ctx.fill(driftPath);
  };

  drawFrame(0);
  if (reducedMotion) return;

  const step = (ts) => {
    if (document.hidden) {
      rafId = 0;
      lastTs = 0;
      return;
    }
    const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
    lastTs = ts;
    drawFrame(dt);
    rafId = window.requestAnimationFrame(step);
  };

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && !rafId) {
      lastTs = 0;
      rafId = window.requestAnimationFrame(step);
    }
  });
  rafId = window.requestAnimationFrame(step);
}

/* 1:1 port of the real Antigravity WebGL threads ribbon shader from backgrounds.js:709-815 */
function startThreadsWallpaper() {
  const canvas = document.getElementById("agy-bg-canvas");
  if (!canvas) return;
  const gl = canvas.getContext("webgl", { alpha: false, antialias: false, depth: false, stencil: false });
  if (!gl) return;

  const vertSrc = `
    attribute vec2 a_pos;
    varying vec2 v_uv;
    void main() {
      v_uv = a_pos * 0.5 + 0.5;
      gl_Position = vec4(a_pos, 0.0, 1.0);
    }
  `;

  const fragSrc = `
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
    uniform vec3 u_c2;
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

  const compile = (type, src) => {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    return sh;
  };
  const prog = gl.createProgram();
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, vertSrc));
  gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fragSrc));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
  gl.useProgram(prog);

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const locPos = gl.getAttribLocation(prog, "a_pos");
  gl.enableVertexAttribArray(locPos);
  gl.vertexAttribPointer(locPos, 2, gl.FLOAT, false, 0, 0);

  const uRes = gl.getUniformLocation(prog, "u_res");
  const uTime = gl.getUniformLocation(prog, "u_time");
  const uMouse = gl.getUniformLocation(prog, "u_mouse");
  const uPtr = gl.getUniformLocation(prog, "u_pointer_strength");
  const uC2 = gl.getUniformLocation(prog, "u_c2");
  const uBg = gl.getUniformLocation(prog, "u_bg");
  const uRib = gl.getUniformLocation(prog, "u_ribbon");
  const uParam = gl.getUniformLocation(prog, "u_param");

  /* Christmas palette: bg #0c1f17, ribbon #e23a3a, warm secondary #f57c51 */
  gl.uniform3f(uBg, 12 / 255, 31 / 255, 23 / 255);
  gl.uniform3f(uRib, 226 / 255, 58 / 255, 58 / 255);
  gl.uniform3f(uC2, 245 / 255, 124 / 255, 81 / 255);
  gl.uniform3f(uParam, 1.05, 0.6, 1.0);
  gl.uniform1f(uPtr, 0.35);

  let mx = 0.5;
  let my = 0.5;
  window.addEventListener("pointermove", (ev) => {
    mx = ev.clientX / Math.max(1, window.innerWidth);
    my = 1.0 - ev.clientY / Math.max(1, window.innerHeight);
  }, { passive: true });

  const resize = () => {
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(window.innerWidth * dpr));
    const h = Math.max(1, Math.round(window.innerHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
    gl.uniform2f(uRes, w, h);
  };
  resize();
  window.addEventListener("resize", resize);

  const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const startMs = performance.now();
  let rafId = 0;
  const draw = (now) => {
    if (document.hidden) {
      rafId = 0;
      return;
    }
    gl.uniform1f(uTime, (now - startMs) * 0.001);
    gl.uniform2f(uMouse, mx, my);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (!reduced) rafId = window.requestAnimationFrame(draw);
  };
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && !reduced && !rafId) rafId = window.requestAnimationFrame(draw);
  });
  draw(startMs);
}

export function hydrateShell() {
  const body = document.body;
  trackGoogleSansFlex();
  startThreadsWallpaper();
  startChristmasSnow();

  const sidebarToggle = document.getElementById("sidebar-toggle");
  if (sidebarToggle) {
    sidebarToggle.addEventListener("click", () => {
      const collapsed = body.dataset.sidebarCollapsed === "true";
      body.dataset.sidebarCollapsed = collapsed ? "false" : "true";
      sidebarToggle.setAttribute("aria-expanded", collapsed ? "true" : "false");
      notifyCore(SHELL_EVENTS.toggleSidebar, body.dataset.sidebarCollapsed);
    });
  }

  const auxToggle = document.getElementById("toggle-aux-sidebar");
  if (auxToggle) {
    auxToggle.addEventListener("click", () => {
      const open = body.dataset.auxOpen === "true";
      body.dataset.auxOpen = open ? "false" : "true";
      auxToggle.setAttribute("aria-expanded", open ? "false" : "true");
      notifyCore(SHELL_EVENTS.toggleAuxPanel, body.dataset.auxOpen);
    });
  }

  const newConvBtn = document.getElementById("new-conversation-button");
  if (newConvBtn) {
    newConvBtn.addEventListener("click", (ev) => {
      ev.preventDefault();
      body.dataset.csgDestination = "NewRun";
      const homeScroll = document.getElementById("home-scroll");
      const chatSlot = document.getElementById("csg-slot-chat");
      if (homeScroll) homeScroll.classList.remove("hidden");
      if (chatSlot) chatSlot.classList.add("hidden");
      const input = document.getElementById("csg-shell-prompt");
      if (input) input.focus();
      notifyCore(SHELL_EVENTS.newConversation, "NewRun");
    });
  }

  const bindClick = (id, eventId, label) => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener("click", (ev) => {
        if (el.tagName === "A") ev.preventDefault();
        notifyCore(eventId, label);
      });
    }
  };

  bindClick("automations-button", SHELL_EVENTS.navAutomations, "Automations");
  bindClick("plugins-button", SHELL_EVENTS.navPlugins, "Plugins");
  bindClick("projects-section-header", SHELL_EVENTS.togglePinned, "Projects");
  bindClick("conversations-section-header", SHELL_EVENTS.toggleUnread, "Conversations");
  bindClick("settings-button", SHELL_EVENTS.openSettings, "Settings");
  bindClick("sidebar-account-footer-button", SHELL_EVENTS.openSettings, "Profile");
  bindClick("sidebar-search-button", SHELL_EVENTS.openSearch, "Search");
  bindClick("titlebar-more-actions", SHELL_EVENTS.moreActions, "MoreActions");

  window.addEventListener("keydown", (ev) => {
    if (ev.ctrlKey && ev.shiftKey && (ev.key === "O" || ev.key === "o")) {
      ev.preventDefault();
      if (newConvBtn) newConvBtn.click();
    }
  });

  body.dataset.csgShellHydrated = "true";
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", hydrateShell, { once: true });
  } else {
    hydrateShell();
  }
}
