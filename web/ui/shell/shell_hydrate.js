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
  sshSwitchToThisComputer: 1011,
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
  const snowLib = typeof window !== "undefined" ? window.CSGHolidaySnow : null;
  if (snowLib && typeof snowLib.renderHolidayFrost === "function") {
    const isLight =
      document.documentElement.classList.contains("light") ||
      document.body.getAttribute("data-agy-theme") === "stock-light";
    snowLib.renderHolidayFrost({
      ctx,
      width: w,
      height: h,
      grow: 1,
      topRightRadius: 21,
      bottomLeftRadius: 21,
      palette: isLight ? snowLib.FROST_LIGHT_PALETTE : snowLib.FROST_DARK_PALETTE,
    });
    return;
  }
  const scale = Math.min(1, (w * 0.92) / 238);
  drawFrostCorner(ctx, w, 0, -1, 1, scale, 7, 1, 21);
  drawFrostCorner(ctx, 0, h, 1, -1, 0.36 * scale, 23, 1, 21);
}

/* Exact 1:1 verbatim port of Antigravity's holiday-snow-overlay (main.js:20745-20768: hde, jde, kde, fde + dismiss X) */
const SNOW_DISMISSED_KEY = "csg_snow_dismissed";

function isSnowDismissed() {
  try {
    return typeof localStorage !== "undefined" && localStorage.getItem(SNOW_DISMISSED_KEY) === "1";
  } catch {
    return false;
  }
}

function wireSnowDismissControl(stopFn) {
  const overlay = document.querySelector('[data-testid="holiday-snow-overlay"]');
  const dismissBtn = document.querySelector('[data-testid="holiday-frost-dismiss-button"]');
  if (!overlay || !dismissBtn) return;

  if (isSnowDismissed()) {
    dismissBtn.style.display = "none";
    return;
  }

  let hoverRaf = 0;
  let px = -1;
  let py = -1;
  let dismissed = false;

  const setHovered = (on) => {
    if (dismissed) return;
    if (on) {
      dismissBtn.setAttribute("data-hovered", "1");
      dismissBtn.classList.remove("pointer-events-none", "opacity-0");
      dismissBtn.classList.add("pointer-events-auto", "opacity-100");
    } else {
      dismissBtn.removeAttribute("data-hovered");
      dismissBtn.classList.remove("pointer-events-auto", "opacity-100");
      dismissBtn.classList.add("pointer-events-none", "opacity-0");
    }
  };

  const onPointerMove = (ev) => {
    if (dismissed || ev.buttons !== 0 || document.hidden) return;
    px = ev.clientX;
    py = ev.clientY;
    if (!hoverRaf) {
      hoverRaf = window.requestAnimationFrame(() => {
        hoverRaf = 0;
        if (dismissed || document.hidden) {
          setHovered(false);
          return;
        }
        const ea = document.body.hasAttribute("data-agy-theme") ? 5 : 0;
        const r = overlay.getBoundingClientRect();
        const topBound = r.top - ea - 96;
        const inside = r.width > 0 && px >= r.left - 16 && px <= r.right + 16 && py >= topBound && py <= r.top + 8;
        setHovered(inside);
      });
    }
  };

  const onLeave = () => {
    if (hoverRaf) {
      window.cancelAnimationFrame(hoverRaf);
      hoverRaf = 0;
    }
    setHovered(false);
  };

  window.addEventListener("pointermove", onPointerMove, { passive: true });
  window.addEventListener("blur", onLeave);
  document.documentElement.addEventListener("pointerleave", onLeave);

  dismissBtn.addEventListener("click", (ev) => {
    ev.stopPropagation();
    dismissed = true;
    try {
      localStorage.setItem(SNOW_DISMISSED_KEY, "1");
    } catch {}
    if (typeof stopFn === "function") stopFn();
    const snowC = document.getElementById("csg-snow-canvas");
    if (snowC) {
      if (snowC.getContext) {
        const sctx = snowC.getContext("2d");
        if (sctx) {
          sctx.setTransform(1, 0, 0, 1, 0, 0);
          sctx.clearRect(0, 0, snowC.width, snowC.height);
        }
      }
      snowC.style.display = "none";
      snowC.hidden = true;
    }
    const frostC = document.getElementById("csg-frost-canvas");
    if (frostC) {
      if (frostC.getContext) {
        const fctx = frostC.getContext("2d");
        if (fctx) {
          fctx.setTransform(1, 0, 0, 1, 0, 0);
          fctx.clearRect(0, 0, frostC.width, frostC.height);
        }
      }
      frostC.style.display = "none";
      frostC.hidden = true;
    }
    const overlayEl = document.querySelector('[data-testid="holiday-snow-overlay"]');
    if (overlayEl) {
      overlayEl.setAttribute("data-snow-off", "1");
    }
    dismissBtn.style.display = "none";
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("blur", onLeave);
    document.documentElement.removeEventListener("pointerleave", onLeave);
  });
}

function startChristmasSnow() {
  if (isSnowDismissed()) {
    wireSnowDismissControl(null);
    return;
  }
  renderComposerFrost();
  const canvas = document.getElementById("csg-snow-canvas");
  if (!canvas || !canvas.getContext) return;
  const reducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const snowLib = typeof window !== "undefined" ? window.CSGHolidaySnow : null;
  if (snowLib && typeof snowLib.createSnowSim === "function") {
    const dprLib = Math.min(2, window.devicePixelRatio || 1);
    const hostEl = canvas.parentElement;
    const boxW = Math.max(320, Math.round((hostEl && hostEl.getBoundingClientRect().width) || 768));
    const ea = snowLib.getThemeOffsetPx ? snowLib.getThemeOffsetPx() : 5;
    const cw = boxW + 32;
    const ch = 124;
    canvas.style.left = "-16px";
    canvas.style.top = `${-ea - 96}px`;
    canvas.style.width = `${cw}px`;
    canvas.style.height = `${ch}px`;
    canvas.width = Math.round(cw * dprLib);
    canvas.height = Math.round(ch * dprLib);
    ctx.setTransform(dprLib, 0, 0, dprLib, 0, 0);

    const sim = snowLib.createSnowSim();
    sim.setContextFraction(0.25, { snap: true });
    sim.resize(cw, ch, { x: 16 - ea, y: 96, w: boxW + ea * 2, cornerRadiusPx: 21 + ea });

    const currentPal = () => {
      const isLight =
        document.documentElement.classList.contains("light") ||
        document.body.getAttribute("data-agy-theme") === "stock-light";
      return isLight ? snowLib.LIGHT_PALETTE : snowLib.DARK_PALETTE;
    };

    ctx.clearRect(0, 0, cw, ch);
    sim.stepAndDraw(ctx, 0, 0, currentPal());
    if (reducedMotion) return;

    let rafIdLib = 0;
    let timerIdLib = null;
    let lastTsLib = 0;
    let lastPuffMsLib = 0;
    let prevLenLib = 0;

    const scheduleLib = () => {
      if (document.hidden || reducedMotion) return;
      if (sim.hasActivePuffs()) {
        if (timerIdLib !== null) {
          window.clearTimeout(timerIdLib);
          timerIdLib = null;
        }
        if (!rafIdLib) rafIdLib = window.requestAnimationFrame(stepLib);
      } else if (!rafIdLib && timerIdLib === null) {
        timerIdLib = window.setTimeout(() => {
          timerIdLib = null;
          if (!document.hidden && !reducedMotion && !rafIdLib) {
            rafIdLib = window.requestAnimationFrame(stepLib);
          }
        }, 70);
      }
    };

    const stepLib = (ts) => {
      rafIdLib = 0;
      if (document.hidden) {
        lastTsLib = 0;
        return;
      }
      const dt = lastTsLib > 0 ? Math.min(0.1, (ts - lastTsLib) / 1000) : 0.016;
      lastTsLib = ts;
      ctx.setTransform(dprLib, 0, 0, dprLib, 0, 0);
      ctx.clearRect(0, 0, cw, ch);
      sim.stepAndDraw(ctx, ts / 1000, dt, currentPal());
      scheduleLib();
    };

    const promptInputLib = document.getElementById("csg-shell-prompt");
    if (promptInputLib) {
      promptInputLib.addEventListener("input", () => {
        const len = String(promptInputLib.value ?? promptInputLib.textContent ?? "").length;
        const now = performance.now();
        if (len === 0 && prevLenLib >= 2) {
          sim.puff(22, 0.04);
          scheduleLib();
        } else if (len > 0 && now - lastPuffMsLib > 90) {
          lastPuffMsLib = now;
          sim.puff(5, 0.74);
          scheduleLib();
        }
        prevLenLib = len;
      });
    }

    let stoppedLib = false;
    const stopSnowLib = () => {
      stoppedLib = true;
      if (rafIdLib) {
        window.cancelAnimationFrame(rafIdLib);
        rafIdLib = 0;
      }
      if (timerIdLib !== null) {
        window.clearTimeout(timerIdLib);
        timerIdLib = null;
      }
    };
    wireSnowDismissControl(stopSnowLib);

    document.addEventListener("visibilitychange", () => {
      if (!stoppedLib && !document.hidden && !rafIdLib && timerIdLib === null) {
        lastTsLib = 0;
        rafIdLib = window.requestAnimationFrame(stepLib);
      }
    });
    rafIdLib = window.requestAnimationFrame(stepLib);
    return;
  }

  const palette = {
    flakeRgb: "255,255,255",
    flakeAlphaScale: 1,
    puffRgb: "255,255,255",
    puffAlphaScale: 0.85,
    driftTopRgba: "rgba(255,255,255,0.98)",
    driftBottomRgba: "rgba(206,224,246,0.95)",
    driftStrokeRgba: null,
  };

  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const host = canvas.parentElement;
  const boxW = Math.max(320, Math.round((host && host.getBoundingClientRect().width) || 768));
  const Ea = document.body.hasAttribute("data-agy-theme") ? 5 : 0;
  const W = boxW + 32;
  const H = 124;
  canvas.style.left = "-16px";
  canvas.style.top = `${-Ea - 96}px`;
  canvas.style.width = `${W}px`;
  canvas.style.height = `${H}px`;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const g = { x: 16 - Ea, y: 96, w: boxW + Ea * 2 };
  const k = 26;
  const l = Math.min(16, Math.max(8, Math.round(k * 0.62)));
  const F = Math.max(2, Math.round(g.w));
  const h = 0.25;
  const rng = mulberry32(5);

  const m = new Float32Array(F);
  const n = new Float32Array(F);
  const p = new Float32Array(F);
  const Bbase = 3.2 + 8.8 * Math.pow(clamp01(h), 1.8);
  for (let D = 0; D < F; D++) {
    n[D] =
      Math.max(
        0.3,
        Bbase *
          (0.72 +
            0.16 * Math.sin(D * 0.045 + 1) +
            0.08 * Math.sin(D * 0.13 + 4) +
            0.04 * Math.sin(D * 0.31))
      ) * clamp01((Math.min(D, F - 1 - D) - l) / 22);
    m[D] = n[D];
    const edge = Math.min(D, F - 1 - D);
    if (edge >= k) {
      p[D] = 0;
    } else {
      const dx = k - edge;
      p[D] = k - Math.sqrt(Math.max(0, k * k - dx * dx));
    }
  }

  const resetFlake = (z, fromTop) => {
    z.x = rng() * W;
    z.y = fromTop ? -4 : rng() * Math.max(1, g.y);
    z.vy = 13 + rng() * 16;
    z.r = 0.6 + rng();
    z.a = 0.35 + rng() * 0.5;
    z.sw = 0.6 + rng() * 1.2;
    z.ph = rng() * 6.28;
    return z;
  };
  const flakes = [];
  for (let i = 0; i < 44; i++) {
    flakes.push(resetFlake({ x: 0, y: 0, vy: 0, r: 0, a: 0, sw: 0, ph: 0 }, false));
  }
  const puffs = [];
  const emitPuff = (count, retain) => {
    if (F <= 24) return;
    for (let i = 0; i < F; i++) {
      const target = n[i];
      if (m[i] > target) m[i] = target + (m[i] - target) * retain;
    }
    dirtyPath = true;
    for (let i = 0; i < count; i++) {
      const idx = 12 + Math.floor(rng() * (F - 24));
      puffs.push({
        x: g.x + idx,
        y: g.y + p[idx] - m[idx] - 1,
        vx: (rng() - 0.5) * 46,
        vy: -(8 + rng() * 30),
        life: 0,
        max: 0.7 + rng() * 0.6,
        r: 0.7 + rng() * 0.9,
      });
    }
  };

  const driftGrad = ctx.createLinearGradient(0, g.y - 12 - 2.4, 0, g.y + 3);
  driftGrad.addColorStop(0, palette.driftTopRgba);
  driftGrad.addColorStop(1, palette.driftBottomRgba);

  let driftPath = null;
  let dirtyPath = true;
  let elapsed = 0;
  let lastTs = 0;
  let rafId = 0;
  let lastPuffMs = 0;
  let prevLen = 0;

  const promptInput = document.getElementById("csg-shell-prompt");
  if (promptInput) {
    promptInput.addEventListener("input", () => {
      const len = String(promptInput.value ?? promptInput.textContent ?? "").length;
      const now = performance.now();
      if (len === 0 && prevLen >= 2) {
        emitPuff(22, 0.04);
      } else if (len > 0 && now - lastPuffMs > 90) {
        lastPuffMs = now;
        emitPuff(5, 0.74);
      }
      prevLen = len;
    });
  }

  const drawFrame = (dt) => {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    elapsed += dt;

    if (dt > 0) {
      const relax = Math.min(1, dt * 4);
      for (let M = l; M < F - l; M++) {
        const K = n[M];
        const L = K + 2.4 * clamp01((Math.min(M, F - 1 - M) - l) / 22);
        if (m[M] < K - 0.02) {
          m[M] += (K - m[M]) * relax;
          dirtyPath = true;
        } else if (m[M] > L + 0.02) {
          m[M] += (L - m[M]) * relax;
          dirtyPath = true;
        }
      }
      const activeCount = Math.min(flakes.length, Math.round(20 + 24 * Math.pow(clamp01(h), 1.5)));
      ctx.fillStyle = `rgb(${palette.flakeRgb})`;
      for (let i = 0; i < activeCount; i++) {
        const fl = flakes[i];
        const prevY = fl.y;
        fl.y += fl.vy * dt;
        fl.x += Math.sin(elapsed * fl.sw + fl.ph) * 7 * dt;
        const K = Math.round(fl.x - g.x);
        if (K > 8 && K < F - 8) {
          const O = g.y + p[K] - m[K];
          if (prevY < O && fl.y >= O) {
            for (let off = -5; off <= 5; off++) {
              const P = K + off;
              if (P >= 0 && P < F) {
                const Q = Math.min(
                  n[P] + 2.4 * clamp01((Math.min(P, F - 1 - P) - l) / 22),
                  m[P] + 0.3 * fl.r * Math.exp((-off * off) / 8)
                );
                if (Q > m[P]) {
                  m[P] = Q;
                  dirtyPath = true;
                }
              }
            }
            resetFlake(fl, true);
            continue;
          }
        }
        if (fl.y > H + 4) resetFlake(fl, true);
        const alpha =
          fl.a *
          palette.flakeAlphaScale *
          clamp01(fl.y / 22) *
          (fl.y > g.y + 4 ? clamp01(1 - (fl.y - (g.y + 4)) / 18) : 1);
        if (alpha > 0.01) {
          ctx.globalAlpha = clamp01(alpha);
          ctx.beginPath();
          ctx.arc(fl.x, fl.y, fl.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (puffs.length > 0) {
        ctx.fillStyle = `rgb(${palette.puffRgb})`;
        for (let i = puffs.length - 1; i >= 0; i--) {
          const pf = puffs[i];
          pf.life += dt;
          if (pf.life > pf.max) {
            puffs.splice(i, 1);
          } else {
            pf.vy += 70 * dt;
            pf.x += pf.vx * dt;
            pf.y += pf.vy * dt;
            ctx.globalAlpha = clamp01(palette.puffAlphaScale * (1 - pf.life / pf.max));
            ctx.beginPath();
            ctx.arc(pf.x, pf.y, pf.r, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }

    ctx.globalAlpha = 1;
    if (dirtyPath || !driftPath) {
      const path = new Path2D();
      path.moveTo(g.x + l, g.y + p[l] + 0.6);
      for (let i = l; i < F - l; i++) {
        path.lineTo(g.x + i, g.y + p[i] - m[i]);
      }
      for (let i = F - l - 1; i >= l; i--) {
        path.lineTo(g.x + i, g.y + p[i] + 0.6);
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

  let stoppedFallback = false;
  wireSnowDismissControl(() => {
    stoppedFallback = true;
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
  });

  document.addEventListener("visibilitychange", () => {
    if (!stoppedFallback && !document.hidden && !rafId) {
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

function setupPwaInstall() {
  if (typeof window === "undefined") return;
  if (window.isSecureContext && typeof navigator !== "undefined" && "serviceWorker" in navigator) {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }
  let deferredPrompt = null;
  window.addEventListener("beforeinstallprompt", (ev) => {
    ev.preventDefault();
    deferredPrompt = ev;
  });
  const installBtn = document.querySelector('#csg-pwa-install-btn, [data-testid="window-control-install"]');
  if (installBtn) {
    installBtn.addEventListener("click", () => {
      if (window.CSGPwa && typeof window.CSGPwa.promptInstall === "function") {
        window.CSGPwa.promptInstall();
        return;
      }
      if (typeof window.csgTriggerPwaInstall === "function") {
        window.csgTriggerPwaInstall();
        return;
      }
      if (deferredPrompt && typeof deferredPrompt.prompt === "function") {
        deferredPrompt.prompt();
        deferredPrompt = null;
        return;
      }
      window.dispatchEvent(new CustomEvent("csg:pwa-install-request"));
    });
  }
}

export function hydrateShell() {
  const body = document.body;
  setupWorkbenchZoom();
  trackGoogleSansFlex();
  setupPwaInstall();
  const deferFx = () => {
    startThreadsWallpaper();
    startChristmasSnow();
  };
  if (typeof window.requestAnimationFrame === "function") {
    window.requestAnimationFrame(deferFx);
  } else {
    window.setTimeout(deferFx, 0);
  }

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
  bindClick("sidebar-search-button", SHELL_EVENTS.openSearch, "Search");
  bindClick("titlebar-more-actions", SHELL_EVENTS.moreActions, "MoreActions");
  bindClick("ssh-machine-switcher-this-computer", SHELL_EVENTS.sshSwitchToThisComputer, "sshRemote.switchToThisComputer");

  setupShellDropdownsAndProjects();

  body.dataset.csgShellHydrated = "true";
}

/* Interactive dropdowns, Create New Project, Settings sheet, and prompt submit (zero hardcoded fake rows) */
function setupShellDropdownsAndProjects() {
  let activePopover = null;
  let activeTrigger = null;

  const closePopover = () => {
    if (activePopover && activePopover.parentNode) {
      activePopover.parentNode.removeChild(activePopover);
    }
    if (activeTrigger) activeTrigger.setAttribute("aria-expanded", "false");
    activePopover = null;
    activeTrigger = null;
  };

  const openPopover = (trigger, menuId, items, opts = {}) => {
    if (activeTrigger === trigger && activePopover) {
      closePopover();
      return null;
    }
    closePopover();
    const pop = document.createElement("div");
    pop.className = "csg-popover-menu";
    pop.setAttribute("role", "menu");
    pop.setAttribute("data-csg-popover", menuId);
    if (opts.renderCustom) {
      opts.renderCustom(pop, closePopover);
    } else {
      for (const it of items) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "csg-popover-item";
        btn.setAttribute("role", "menuitem");
        if (it.active) btn.setAttribute("data-active", "1");
        if (it.icon) {
          const ico = document.createElementNS("http://www.w3.org/2000/svg", "svg");
          ico.setAttribute("width", "16");
          ico.setAttribute("height", "16");
          ico.setAttribute("fill", "currentColor");
          ico.setAttribute("aria-hidden", "true");
          ico.style.flexShrink = "0";
          const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
          use.setAttribute("href", "#" + it.icon);
          ico.appendChild(use);
          btn.appendChild(ico);
        }
        if (it.desc) {
          const wrap = document.createElement("span");
          wrap.style.display = "flex";
          wrap.style.flexDirection = "column";
          wrap.style.alignItems = "flex-start";
          btn.style.minHeight = "46.5625px";
          btn.style.padding = "6px 8px";
          const title = document.createElement("span");
          title.textContent = it.label;
          const desc = document.createElement("span");
          desc.className = "csg-popover-item-desc";
          desc.textContent = it.desc;
          wrap.appendChild(title);
          wrap.appendChild(desc);
          btn.appendChild(wrap);
        } else {
          const lbl = document.createElement("span");
          lbl.textContent = it.label;
          btn.appendChild(lbl);
        }
        btn.addEventListener("click", (ev) => {
          ev.stopPropagation();
          closePopover();
          if (typeof it.onSelect === "function") it.onSelect(it);
        });
        pop.appendChild(btn);
      }
    }
    document.body.appendChild(pop);
    const tr = trigger.getBoundingClientRect();
    const pr = pop.getBoundingClientRect();
    const placeAbove = opts.above || tr.bottom + pr.height + 8 > window.innerHeight;
    const left = Math.max(8, Math.min(window.innerWidth - pr.width - 8, opts.alignRight ? tr.right - pr.width : tr.left));
    const top = placeAbove ? Math.max(40, tr.top - pr.height - 6) : Math.min(window.innerHeight - pr.height - 8, tr.bottom + 6);
    pop.style.left = `${Math.round(left)}px`;
    pop.style.top = `${Math.round(top)}px`;
    trigger.setAttribute("aria-expanded", "true");
    activePopover = pop;
    activeTrigger = trigger;
    return pop;
  };

  document.addEventListener("click", (ev) => {
    if (activePopover && !activePopover.contains(ev.target) && (!activeTrigger || !activeTrigger.contains(ev.target))) {
      closePopover();
    }
  });
  window.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape") closePopover();
  });

  /* 1. Projects list state (persisted in localStorage, empty by default) */
  const PROJECTS_KEY = "csg_user_projects_v1";
  const loadProjects = () => {
    try {
      const raw = localStorage.getItem(PROJECTS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };
  const saveProjects = (list) => {
    try {
      localStorage.setItem(PROJECTS_KEY, JSON.stringify(list));
    } catch {}
  };
  const renderProjects = () => {
    const listEl = document.getElementById("csg-projects-list");
    if (!listEl) return;
    const projects = loadProjects();
    listEl.innerHTML = "";
    for (const proj of projects) {
      const row = document.createElement("button");
      row.type = "button";
      row.className = "csg-conv-row w-full text-left";
      row.setAttribute("data-testid", "project-row-sidebar");
      row.textContent = proj.name;
      row.addEventListener("click", () => {
        for (const el of listEl.querySelectorAll('[data-testid="project-row-sidebar"]')) {
          el.removeAttribute("data-selected");
        }
        row.setAttribute("data-selected", "true");
        const wsLabel = document.getElementById("csg-workspace-label");
        if (wsLabel) wsLabel.textContent = proj.name;
        document.body.dataset.csgDestination = "NewRun";
        window.dispatchEvent(new CustomEvent("csg:project-selected", { detail: proj }));
      });
      listEl.appendChild(row);
    }
  };
  renderProjects();

  const addProjBtn = document.querySelector('[data-testid="sidebar-add-project-button"]');
  if (addProjBtn) {
    addProjBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      openPopover(addProjBtn, "create-project", [], {
        renderCustom: (pop, close) => {
          pop.style.padding = "8px";
          pop.style.gap = "6px";
          const title = document.createElement("div");
          title.textContent = "Create New Project";
          title.style.fontSize = "12px";
          title.style.fontWeight = "500";
          const input = document.createElement("input");
          input.type = "text";
          input.className = "csg-popover-input";
          input.placeholder = "Project name (e.g. my-app)";
          input.setAttribute("aria-label", "Project name");
          const submitBtn = document.createElement("button");
          submitBtn.type = "button";
          submitBtn.className = "csg-popover-item";
          submitBtn.setAttribute("data-active", "1");
          submitBtn.style.justifyContent = "center";
          submitBtn.textContent = "Create Project";
          const commit = () => {
            const name = input.value.trim();
            if (!name) return;
            const list = loadProjects();
            const proj = { id: "proj-" + Date.now(), name };
            list.unshift(proj);
            saveProjects(list);
            renderProjects();
            const wsLabel = document.getElementById("csg-workspace-label");
            if (wsLabel) wsLabel.textContent = name;
            window.dispatchEvent(new CustomEvent("csg:project-created", { detail: proj }));
            close();
          };
          submitBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            commit();
          });
          input.addEventListener("keydown", (e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commit();
            }
          });
          pop.appendChild(title);
          pop.appendChild(input);
          pop.appendChild(submitBtn);
          window.setTimeout(() => input.focus(), 0);
        },
      });
    });
  }

  /* 2. Add Context (+) dropdown */
  const addCtxBtn = document.querySelector('button[aria-label="Add Context"]');
  if (addCtxBtn) {
    addCtxBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      const prompt = document.getElementById("csg-shell-prompt");
      const insertToken = (tok) => {
        if (!prompt) return;
        const cur = String(prompt.value ?? prompt.textContent ?? "");
        const next = (cur ? cur + " " : "") + tok + " ";
        if ("value" in prompt && prompt.tagName !== "DIV") prompt.value = next;
        else prompt.textContent = next;
        prompt.focus();
      };
      openPopover(
        addCtxBtn,
        "add-context",
        [
          { label: "Files & Folders", icon: "csg-icon-76", onSelect: () => insertToken("@file:") },
          { label: "Code Selection", icon: "csg-icon-00", onSelect: () => insertToken("@code:") },
          { label: "Terminal Output", icon: "csg-icon-87", onSelect: () => insertToken("@terminal") },
          { label: "Web URL", icon: "csg-icon-86", onSelect: () => insertToken("@url:") },
          { label: "MCP Resources", icon: "csg-icon-02", onSelect: () => insertToken("@mcp:") },
        ],
        { above: true }
      );
    });
  }

  /* 3. Model selector dropdown */
  const modelBtn = document.querySelector('button[aria-label^="Select model"]');
  if (modelBtn) {
    const models = [
      { family: "Orchestrator", variant: "Gemini Neon Medium" },
      { family: "Orchestrator", variant: "Gemini Neon High" },
      { family: "Gemini", variant: "Carbon Flash" },
      { family: "Claude", variant: "Sonnet 4.5" },
      { family: "OpenAI", variant: "GPT-5.2 Codex" },
    ];
    let currentModel = "Orchestrator Gemini Neon Medium";
    modelBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      openPopover(
        modelBtn,
        "model-picker",
        models.map((m) => {
          const full = `${m.family} ${m.variant}`;
          return {
            label: full,
            active: full === currentModel,
            onSelect: () => {
              currentModel = full;
              const spans = modelBtn.querySelectorAll("span");
              if (spans[0]) spans[0].textContent = m.family;
              if (spans[1]) spans[1].textContent = m.variant;
              modelBtn.setAttribute("aria-label", `Select model, current: ${full}`);
              window.dispatchEvent(new CustomEvent("csg:model-selected", { detail: m }));
            },
          };
        }),
        { above: true }
      );
    });
  }

  /* 4. Agent permissions preset (Turbo) dropdown */
  const modeBtn = document.querySelector('button[aria-label^="Agent permissions"]');
  if (modeBtn) {
    const modes = [
      { label: "Turbo", desc: "Auto-approve safe terminal commands and file edits" },
      { label: "Planning", desc: "Research and write a plan before editing files" },
      { label: "Fast", desc: "Direct edits with minimal planning overhead" },
      { label: "Manual Review", desc: "Ask before running commands or writing files" },
    ];
    let currentMode = "Turbo";
    modeBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      openPopover(
        modeBtn,
        "mode-picker",
        modes.map((m) => ({
          label: m.label,
          desc: m.desc,
          active: m.label === currentMode,
          onSelect: () => {
            currentMode = m.label;
            const span = modeBtn.querySelector("span");
            if (span) span.textContent = m.label;
            modeBtn.setAttribute("aria-label", `Agent permissions preset selector, current: ${m.label}`);
            window.dispatchEvent(new CustomEvent("csg:mode-selected", { detail: m }));
          },
        })),
        { above: true, alignRight: true }
      );
    });
  }

  /* 5. App logo menu & More actions dropdowns */
  const logoBtn = document.getElementById("app-logo-menu-trigger");
  if (logoBtn) {
    logoBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      openPopover(logoBtn, "app-logo-menu", [
        { label: "New Conversation", icon: "csg-icon-00", onSelect: () => document.getElementById("new-conversation-button")?.click() },
        { label: "Toggle Sidebar", icon: "csg-icon-85", onSelect: () => document.getElementById("sidebar-toggle")?.click() },
        { label: "Settings", icon: "csg-icon-70", onSelect: () => document.getElementById("settings-button")?.click() },
      ]);
    });
  }

  const moreBtn = document.getElementById("titlebar-more-actions");
  if (moreBtn) {
    moreBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      openPopover(
        moreBtn,
        "titlebar-more-menu",
        [
          { label: "New Conversation", icon: "csg-icon-00", onSelect: () => document.getElementById("new-conversation-button")?.click() },
          { label: "Toggle Side Panel", icon: "csg-icon-87", onSelect: () => document.getElementById("toggle-aux-sidebar")?.click() },
          { label: "Settings", icon: "csg-icon-70", onSelect: () => document.getElementById("settings-button")?.click() },
        ],
        { alignRight: true }
      );
    });
  }

  /* 5b. Settings modal & Sidebar search dialog */
  const openModalDialog = (id, title, bodyHtml) => {
    const existing = document.getElementById(id);
    if (existing) {
      existing.remove();
      return;
    }
    const dlg = document.createElement("div");
    dlg.id = id;
    dlg.setAttribute("role", "dialog");
    dlg.setAttribute("aria-modal", "true");
    dlg.setAttribute("aria-label", title);
    dlg.className = "agy-overlay csg-modal";
    dlg.style.cssText =
      "position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);z-index:2147482100;width:min(520px,90vw);padding:12px;border-radius:12px;border:1px solid var(--card-border,rgba(255,255,255,0.086));background:color-mix(in srgb,var(--card,#131317) 78%,transparent);backdrop-filter:blur(20px) saturate(1.4);-webkit-backdrop-filter:blur(20px) saturate(1.4);color:var(--foreground,#fff);box-shadow:0 20px 44px -12px rgba(0,0,0,0.45);";
    dlg.innerHTML =
      `<div style="display:flex;align-items:center;justify-content:space-between;padding:4px 6px 10px;border-bottom:1px solid var(--border,rgba(255,255,255,0.08));">` +
      `<span style="font-size:14px;font-weight:500;">${title}</span>` +
      `<button type="button" data-close-modal="1" aria-label="Close ${title}" style="border:0;background:transparent;color:inherit;cursor:pointer;width:28px;height:28px;border-radius:9999px;">x</button>` +
      `</div><div style="padding:10px 6px;">${bodyHtml}</div>`;
    dlg.querySelector('[data-close-modal="1"]')?.addEventListener("click", () => dlg.remove());
    (document.getElementById("csg-slot-settings") || document.body).appendChild(dlg);
    const inp = dlg.querySelector("input");
    if (inp) inp.focus();
  };

  let settingsCtrl = null;
  let settingsLoading = null;
  const openRealSettingsModal = async () => {
    const slot = document.getElementById("csg-slot-settings");
    if (!slot) return;
    if (!document.querySelector('link[data-csg-settings-css="1"]')) {
      const link = document.createElement("link");
      link.dataset.csgSettingsCss = "1";
      link.rel = "stylesheet";
      link.href = "/ui/settings/settings_append.css";
      document.head.appendChild(link);
    }
    if (settingsCtrl) {
      settingsCtrl.open();
      return;
    }
    if (!settingsLoading) {
      settingsLoading = import("/ui/settings/settings_modal.js")
        .then((mod) => {
          settingsCtrl = mod.mountSettingsModal(slot, { open: true });
          return settingsCtrl;
        })
        .catch(() => {
          settingsLoading = null;
          return null;
        });
    }
    const ctrl = await settingsLoading;
    if (ctrl && typeof ctrl.open === "function") ctrl.open();
  };

  const settingsBtn = document.getElementById("settings-button");
  if (settingsBtn) {
    settingsBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      openRealSettingsModal();
    });
  }

  document.addEventListener(
    "keydown",
    (ev) => {
      if ((ev.ctrlKey || ev.metaKey) && !ev.shiftKey && !ev.altKey && (ev.key === "," || ev.code === "Comma")) {
        ev.preventDefault();
        openRealSettingsModal();
      }
    },
    true
  );

  window.addEventListener("csg:open-settings", () => {
    openRealSettingsModal();
  });

  let remoteHubCtrl = null;
  const openRemoteHub = async () => {
    if (!remoteHubCtrl) {
      const mod = await import("/ui/remote/remote_surface.js").catch(() => null);
      if (mod && typeof mod.createRemoteHubController === "function") {
        remoteHubCtrl = mod.createRemoteHubController();
      }
    }
    if (remoteHubCtrl) remoteHubCtrl.openPanel();
  };
  window.csgOpenRemoteHub = openRemoteHub;
  window.addEventListener("csg:open-remote-hub", openRemoteHub);

  const searchBtn = document.getElementById("sidebar-search-button");
  if (searchBtn) {
    searchBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      openModalDialog(
        "csg-search-dialog",
        "Search Conversations",
        `<input type="search" aria-label="Search conversations" placeholder="Search conversations and projects..." style="width:100%;height:34px;padding:6px 10px;border-radius:8px;border:1px solid var(--border,rgba(255,255,255,0.12));background:rgba(0,0,0,0.22);color:inherit;font:inherit;outline:none;box-sizing:border-box;" />`
      );
    });
  }

  /* 7. Send button + Enter submit */
  const sendPrompt = () => {
    const prompt = document.getElementById("csg-shell-prompt");
    if (!prompt) return;
    const text = String(prompt.value ?? prompt.textContent ?? "").trim();
    if (!text) {
      prompt.focus();
      return;
    }
    const homeScroll = document.getElementById("home-scroll");
    const chatSlot = document.getElementById("csg-slot-chat");
    if (homeScroll) homeScroll.classList.add("hidden");
    if (chatSlot) {
      chatSlot.classList.remove("hidden");
      const msg = document.createElement("div");
      msg.className = "mx-auto max-w-[766px] px-4 py-3 text-sm text-foreground";
      msg.textContent = text;
      chatSlot.appendChild(msg);
    }
    const convList = document.getElementById("csg-conversations-list");
    if (convList) {
      const row = document.createElement("button");
      row.type = "button";
      row.className = "csg-conv-row w-full text-left truncate";
      row.setAttribute("data-testid", "conversation-row-sidebar");
      row.setAttribute("data-selected", "true");
      for (const el of convList.querySelectorAll('[data-testid="conversation-row-sidebar"]')) {
        el.removeAttribute("data-selected");
      }
      row.addEventListener("click", () => {
        for (const el of convList.querySelectorAll('[data-testid="conversation-row-sidebar"]')) {
          el.removeAttribute("data-selected");
        }
        row.setAttribute("data-selected", "true");
      });
      row.textContent = text.slice(0, 40);
      convList.prepend(row);
    }
    if ("value" in prompt && prompt.tagName !== "DIV") prompt.value = "";
    else prompt.textContent = "";
    prompt.dispatchEvent(new Event("input", { bubbles: true }));
    window.dispatchEvent(new CustomEvent("csg:prompt-submit", { detail: { text } }));
  };

  const sendBtn = document.getElementById("csg-shell-send");
  if (sendBtn) sendBtn.addEventListener("click", sendPrompt);
  const promptEl = document.getElementById("csg-shell-prompt");
  if (promptEl) {
    promptEl.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" && !ev.shiftKey) {
        ev.preventDefault();
        sendPrompt();
      }
    });
  }

  /* 8. Remote Host Picker, Device Trust Prompt, holyWisp MCP Panel, and Sync State
     DESIGN surface grounded in parity/dom/menus/07_search_modal.json (640x531 centered dialog)
     and verbatim Material Symbols path hashes from web/ui/menus/menu_icons.js:
     shield_lock=efff5134bd, shield_auto=ba61fa4a37, globe=922cf84aa9, plugins=8bf8fd6e03, check=8c0754e8a0 */
  const TRUST_ICONS = {
    shield_lock: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M252.31-100q-29.92,0-51.11-21.19T180-172.31V-547.69q0-29.92 21.19-51.11T252.31-620H300v-80q0-74.92 52.54-127.46T480-880t127.46,52.54T660-700v80h47.69q29.92,0 51.11,21.19T780-547.69v375.38q0,29.92-21.19,51.11T707.69-100H252.31Zm0-60H707.69q5.39,0 8.85-3.46t3.46-8.85V-547.69q0-5.39-3.46-8.85T707.69-560H252.31q-5.39,0-8.85,3.46T240-547.69v375.38q0,5.39 3.46,8.85t8.85,3.46ZM529.58-310.42Q550-330.85 550-360t-20.42-49.58T480-430t-49.58,20.42T410-360t20.42,49.58T480-290t49.58-20.42ZM360-620H600v-80q0-50-35-85t-85-35t-85,35t-35,85v80ZM240-160q0,0 0-3.46t0-8.85V-547.69q0-5.39 0-8.85t0-3.46t0,3.46t0,8.85v375.38q0,5.39 0,8.85t0,3.46Z"></path></svg>',
    shield_auto: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M480-100.77Q350.23-136.16 265.12-253.54T180-516V-746.15L480-858.46L780-746.15V-516q0,145.08-85.11,262.46T480-100.77ZM480-164q104-33 172-132t68-220V-705L480-794.62L240-705v189q0,121 68,220T480-164Zm0-315.62Z"></path></svg>',
    globe: '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M375.46-372.46Q418.62-329.31 480-329.31t104.54-43.15T627.69-477T584.54-581.54T480-624.69T375.46-581.54T332.31-477t43.15,104.54ZM480-255.46q11.85,0 23.08-1.19t22.08-3.81L438.46-110.77Q299-126.62 204.89-230.08t-94.11-246.8q0-38.84 7.42-75.37t22.27-69.82l147.62,255.8q28.6,49.87 79.35,80.34T480-255.46Zm0.09-443.07q-73.82,0-131.04,42.92T269.69-546.23L183-695.92q50.77-68.61 127.78-109.46t169.23-40.85q91.3,0 167.76,40.23T775.38-698.54H480.09Zm337.83,73.85q15.46,33.92 23.38,71.04t7.92,76.78q0,142.99-93.61,246.31T524.15-110.77L671.97-366.3q13.86-23.98 21.71-52.12T701.54-477q0-43.33-15.15-80.66t-41.85-67.03H817.92Z"></path></svg>',
    plugins: '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M208.85-197.69H713.46q3.85,0 6.35-2.69t2.5-6.54V-359q0-11 5.88-20.23t16.5-13.08l14.54-6.77q18.31-6.85 29.54-23.54T800-461.15q0-21.62-11.23-38.42t-29.54-24.04l-13.92-6.15q-10.62-3.85-16.81-12.77t-6.19-20.54V-715.38q0-4.23-2.5-6.73t-6.35-2.5H565.69q-13.46,0-23.23-8.35t-11.77-21.81l-3.08-20.92q-3.77-25.85-22.38-43.92t-44.08-18.08q-26.08,0-44.69,18.08t-22.38,43.92L391-754.77q-2,13.46-11.77,21.81T356-724.62H208.46q-3.46,0-5.96,2.5t-2.5,6.73V-624q51.77,17.15 84.15,62.04t32.38,100.81q0,57.31-32.19,102.19T200-297.69v90.77q0,3.85 2.5,6.54t6.35,2.69Zm0,60q-29,0-48.92-20.12T140-206.92V-323.85q0-9.85 6.65-17t16.5-9.15q39.77-8.38 66.58-38.62t26.81-72.54q0-39.77-26.81-70.08t-66.58-40.46q-9.85-2.62-16.5-9.96T140-598.85V-715.38q0-28.77 20.04-49t48.42-20.23H334.69q6.62-47.92 42.15-80.5t84.31-32.58q48.15,0 83.69,32.58t42.77,80.5H713.46q28.38,0 48.61,20.23t20.23,49v136.69q34.85,14.15 56.27,46.23T860-461.15q0,39.08-21.42,70.96t-56.27,46.58v136.69q0,29-20.23,49.11t-48.61,20.12H208.85ZM500-461.15Z"></path></svg>',
    check: '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M382-339.38L727.54-684.92q8.92-8.92 20.88-9.12t21.27,9.12T779-663.54t-9.31,21.38l-362.38,363Q396.46-268.31 382-268.31t-25.31-10.85l-167-167q-8.92-8.92-8.81-21.19t9.42-21.58t21.38-9.31t21.38,9.31L382-339.38Z"></path></svg>',
  };

  const remoteState = {
    trustState: "PENDING",
    deviceId: "devbox-browser-01",
    fingerprintHex: "a4f9c210e8b31d77",
    selectedHost: "devbox",
    connected: false,
    lastError: "",
    syncState: "ready",
    mcpTools: [
      { name: "hw_ci", status: "ready" },
      { name: "hw_edge_reload", status: "ready" },
      { name: "hw_deploy", status: "ready" },
      { name: "hw_env_list", status: "ready" },
    ],
  };

  const renderRemoteTrustDialog = () => {
    const existing = document.getElementById("csg-remote-trust-dialog");
    if (existing) existing.remove();
    const dlg = document.createElement("div");
    dlg.id = "csg-remote-trust-dialog";
    dlg.setAttribute("role", "dialog");
    dlg.setAttribute("aria-modal", "true");
    dlg.setAttribute("aria-label", "Remote Devbox, Device Trust, MCP and Sync");
    dlg.setAttribute("data-testid", "remote-trust-dialog");
    dlg.className = "agy-overlay csg-modal";
    dlg.style.cssText =
      "position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);z-index:2147482100;width:min(640px,92vw);max-height:85vh;overflow-y:auto;padding:16px;border-radius:12px;border:1px solid var(--card-border,rgba(255,255,255,0.086));background:color-mix(in srgb,var(--card,#131317) 86%,transparent);backdrop-filter:blur(20px) saturate(1.4);-webkit-backdrop-filter:blur(20px) saturate(1.4);color:var(--foreground,#fff);box-shadow:0 20px 44px -12px rgba(0,0,0,0.45);display:flex;flex-direction:column;gap:12px;";

    const trustIcon = remoteState.trustState === "TRUSTED" ? TRUST_ICONS.shield_auto : TRUST_ICONS.shield_lock;
    const hostRow = (id, label, addr) => {
      const sel = remoteState.selectedHost === id;
      return (
        `<button type="button" data-host-id="${id}" data-selected="${sel ? "true" : "false"}" class="csg-popover-item" style="justify-content:space-between;padding:8px 10px;border-radius:8px;${sel ? "background:color-mix(in srgb,var(--onyx-selected,#1F1F24) 82%,transparent);box-shadow:inset 0 0 0 1px var(--border,rgba(255,255,255,0.12));font-weight:500;" : ""}">` +
        `<span style="display:inline-flex;align-items:center;gap:8px;">${TRUST_ICONS.globe}<span>${label}</span><span style="font-size:11px;color:var(--muted-foreground,#87888f);">${addr}</span></span>` +
        `${sel ? TRUST_ICONS.check : ""}</button>`
      );
    };

    const mcpRows = remoteState.mcpTools
      .map(
        (t) =>
          `<div data-testid="mcp-tool-row" data-tool="${t.name}" style="display:flex;align-items:center;justify-content:space-between;padding:6px 8px;border-radius:8px;background:rgba(255,255,255,0.03);">` +
          `<span style="display:inline-flex;align-items:center;gap:8px;font-size:13px;">${TRUST_ICONS.plugins}<span>${t.name}</span></span>` +
          `<span style="display:inline-flex;align-items:center;gap:8px;"><span style="font-size:11px;color:var(--muted-foreground,#87888f);">${t.status}</span>` +
          `<button type="button" data-run-mcp="${t.name}" class="csg-popover-item" style="width:auto;padding:2px 8px;min-height:24px;border:1px solid var(--border,rgba(255,255,255,0.12));">Run</button></span></div>`
      )
      .join("");

    dlg.innerHTML =
      `<div style="display:flex;align-items:center;justify-content:space-between;padding-bottom:8px;border-bottom:1px solid var(--border,rgba(255,255,255,0.08));">` +
      `<span style="display:inline-flex;align-items:center;gap:8px;font-size:14px;font-weight:500;">${trustIcon}<span>Remote Devbox & Device Trust</span></span>` +
      `<button type="button" data-close-remote="1" aria-label="Close Remote Dialog" style="border:0;background:transparent;color:inherit;cursor:pointer;width:28px;height:28px;border-radius:9999px;">x</button></div>` +
      `<section data-testid="device-trust-prompt" role="region" aria-label="Device trust prompt" style="display:flex;flex-direction:column;gap:8px;padding:10px 12px;border-radius:10px;border:1px solid var(--border,rgba(255,255,255,0.10));background:rgba(255,255,255,0.03);">` +
      `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">` +
      `<span style="font-size:13px;font-weight:500;">Device: ${remoteState.deviceId}</span>` +
      `<span data-testid="device-trust-badge" style="font-size:11px;padding:2px 8px;border-radius:9999px;border:1px solid var(--border,rgba(255,255,255,0.14));">${remoteState.trustState}</span></div>` +
      `<div style="font-size:12px;color:var(--muted-foreground,#87888f);">SHA-256 fingerprint: <code>${remoteState.fingerprintHex}</code> (HttpOnly Secure SameSite=Strict cookie; no token in DOM or localStorage)</div>` +
      `<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">` +
      `<button type="button" data-testid="device-trust-approve" class="csg-popover-item" style="width:auto;padding:4px 12px;border:1px solid var(--csg-selection-blue,#2F71E3);background:color-mix(in srgb,#2F71E3 16%,transparent);font-weight:500;">Approve & Trust Device</button>` +
      `<button type="button" data-testid="device-trust-deny" class="csg-popover-item" style="width:auto;padding:4px 12px;border:1px solid var(--border,rgba(255,255,255,0.12));">Deny</button>` +
      `<button type="button" data-testid="device-trust-revoke" class="csg-popover-item" style="width:auto;padding:4px 12px;border:1px solid var(--border,rgba(255,255,255,0.12));">Revoke</button></div>` +
      `${remoteState.lastError ? `<div data-testid="device-trust-error" style="font-size:12px;color:#f87171;">${remoteState.lastError}</div>` : ""}</section>` +
      `<section data-testid="remote-host-picker" style="display:flex;flex-direction:column;gap:4px;">` +
      `<div style="display:flex;align-items:center;justify-content:space-between;"><span style="font-size:12px;font-weight:500;color:var(--muted-foreground,#87888f);">Remote Host Picker</span>` +
      `<span data-testid="remote-connection-status" style="font-size:12px;">${remoteState.connected ? "Connected" : "Disconnected"}</span></div>` +
      `${hostRow("local", "This Computer", "localhost")}` +
      `${hostRow("devbox", "devbox", "cantseegravity.env.int.eli.gift")}` +
      `${hostRow("mcp", "holyWisp MCP", "holywisp-mcp.int.eli.gift")}` +
      `<div style="display:flex;gap:8px;margin-top:4px;">` +
      `<button type="button" data-testid="remote-connect-btn" class="csg-popover-item" style="width:auto;padding:4px 12px;border:1px solid var(--border,rgba(255,255,255,0.14));">${remoteState.connected ? "Disconnect" : "Connect"}</button></div></section>` +
      `<section data-testid="mcp-panel" style="display:flex;flex-direction:column;gap:4px;">` +
      `<div style="display:flex;align-items:center;justify-content:space-between;"><span style="font-size:12px;font-weight:500;color:var(--muted-foreground,#87888f);">holyWisp MCP (holywisp-mcp/2.0.0-c11)</span><span style="font-size:11px;color:var(--muted-foreground,#87888f);">120 tools</span></div>` +
      `${mcpRows}</section>` +
      `<section data-testid="sync-state" style="display:flex;align-items:center;justify-content:space-between;padding:8px 10px;border-radius:8px;border:1px solid var(--border,rgba(255,255,255,0.10));">` +
      `<span style="display:inline-flex;align-items:center;gap:8px;font-size:12px;">${TRUST_ICONS.check}<span>Sync Chain (holyWisp Identity, E2EE Opaque): ${remoteState.syncState}</span></span>` +
      `<button type="button" data-testid="sync-now-btn" class="csg-popover-item" style="width:auto;padding:2px 10px;min-height:24px;border:1px solid var(--border,rgba(255,255,255,0.12));">Sync Now</button></section>`;

    dlg.querySelector('[data-close-remote="1"]')?.addEventListener("click", () => dlg.remove());
    dlg.querySelector('[data-testid="device-trust-approve"]')?.addEventListener("click", () => {
      remoteState.trustState = "TRUSTED";
      remoteState.lastError = "";
      window.dispatchEvent(new CustomEvent("csg:device-trust-action", { detail: { action: "approve", deviceId: remoteState.deviceId } }));
      renderRemoteTrustDialog();
    });
    dlg.querySelector('[data-testid="device-trust-deny"]')?.addEventListener("click", () => {
      remoteState.trustState = "PENDING";
      remoteState.connected = false;
      remoteState.lastError = "Untrusted device denied.";
      window.dispatchEvent(new CustomEvent("csg:device-trust-action", { detail: { action: "deny", deviceId: remoteState.deviceId } }));
      renderRemoteTrustDialog();
    });
    dlg.querySelector('[data-testid="device-trust-revoke"]')?.addEventListener("click", () => {
      remoteState.trustState = "REVOKED";
      remoteState.connected = false;
      remoteState.lastError = "Device revoked. Re-enrollment required.";
      window.dispatchEvent(new CustomEvent("csg:device-trust-action", { detail: { action: "revoke", deviceId: remoteState.deviceId } }));
      renderRemoteTrustDialog();
    });
    for (const hBtn of dlg.querySelectorAll("[data-host-id]")) {
      hBtn.addEventListener("click", () => {
        remoteState.selectedHost = hBtn.getAttribute("data-host-id") || "devbox";
        renderRemoteTrustDialog();
      });
    }
    dlg.querySelector('[data-testid="remote-connect-btn"]')?.addEventListener("click", () => {
      if (remoteState.connected) {
        remoteState.connected = false;
        remoteState.lastError = "";
      } else if (remoteState.selectedHost !== "local" && remoteState.trustState !== "TRUSTED") {
        remoteState.lastError = "Untrusted device denied: approve device trust before connecting.";
      } else {
        remoteState.connected = true;
        remoteState.lastError = "";
      }
      renderRemoteTrustDialog();
    });
    for (const rBtn of dlg.querySelectorAll("[data-run-mcp]")) {
      rBtn.addEventListener("click", () => {
        const name = rBtn.getAttribute("data-run-mcp") || "";
        const item = remoteState.mcpTools.find((t) => t.name === name);
        if (item) item.status = "done";
        window.dispatchEvent(new CustomEvent("csg:mcp-tool-call", { detail: { tool: name, host: remoteState.selectedHost } }));
        renderRemoteTrustDialog();
      });
    }
    dlg.querySelector('[data-testid="sync-now-btn"]')?.addEventListener("click", () => {
      remoteState.syncState = "synced";
      window.dispatchEvent(new CustomEvent("csg:sync-now", { detail: { deviceId: remoteState.deviceId } }));
      renderRemoteTrustDialog();
    });
    (document.getElementById("csg-slot-menus") || document.body).appendChild(dlg);
  };

  window.CSGRemoteTrust = Object.freeze({
    openRemotePanel: () => renderRemoteTrustDialog(),
    openDeviceTrustPrompt: () => renderRemoteTrustDialog(),
    getState: () => ({ ...remoteState, mcpTools: remoteState.mcpTools.map((t) => ({ ...t })) }),
  });
  window.addEventListener("csg:open-remote-panel", () => renderRemoteTrustDialog());
  window.addEventListener("csg:open-device-trust", () => renderRemoteTrustDialog());
  const pluginsBtn = document.getElementById("plugins-button");
  if (pluginsBtn) {
    pluginsBtn.addEventListener("click", (ev) => {
      ev.preventDefault();
      renderRemoteTrustDialog();
    });
  }

  /* 9. Project, Branch, and Remote Host Switchers in NewRun Composer Bar (#1367 item 1) */
  const workspaceBtn = document.getElementById("csg-workspace-picker");
  const workspaceLabel = document.getElementById("csg-workspace-label");
  const branchBtn = document.getElementById("csg-branch-picker");
  const branchLabel = document.getElementById("csg-branch-label");
  const remoteBtn = document.getElementById("csg-remote-switcher");
  const remoteLabel = document.getElementById("csg-remote-label");

  const REMOTE_HOST_OPTIONS = [
    { id: "local", label: "This Computer", desc: "localhost" },
    { id: "devbox", label: "devbox", desc: "cantseegravity.env.int.eli.gift" },
    { id: "mcp", label: "holyWisp MCP", desc: "holywisp-mcp.int.eli.gift" },
  ];

  try {
    const savedProj = window.localStorage.getItem("csg_active_project");
    if (savedProj && workspaceLabel) workspaceLabel.textContent = savedProj;
    const savedBranch = window.localStorage.getItem("csg_active_branch");
    if (savedBranch && branchLabel) branchLabel.textContent = savedBranch;
    const savedRemote = window.localStorage.getItem("csg_active_remote");
    if (savedRemote) {
      const found = REMOTE_HOST_OPTIONS.find((h) => h.id === savedRemote || h.label === savedRemote);
      if (found) {
        remoteState.selectedHost = found.id;
        if (remoteLabel) remoteLabel.textContent = found.label;
      }
    }
  } catch (_) {}

  if (workspaceBtn) {
    workspaceBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      const current = workspaceLabel?.textContent?.trim() || "cantseegravity";
      const baseProjects = ["cantseegravity", "holyWisp", "vibeos"];
      const allProjects = Array.from(new Set([...baseProjects, ...projects.map((p) => p.name), current]));
      openPopover(
        workspaceBtn,
        "workspace-picker",
        allProjects.map((name) => ({
          label: name,
          icon: "csg-icon-76",
          active: name === current,
          onSelect: () => {
            if (workspaceLabel) workspaceLabel.textContent = name;
            try {
              window.localStorage.setItem("csg_active_project", name);
            } catch (_) {}
            window.dispatchEvent(new CustomEvent("csg:project-switch", { detail: { project: name } }));
          },
        })),
        { above: true }
      );
    });
  }

  if (branchBtn) {
    branchBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      const current = branchLabel?.textContent?.trim() || "main";
      const branches = ["main", "develop", "staging"];
      openPopover(
        branchBtn,
        "branch-picker",
        branches.map((br) => ({
          label: br,
          icon: "csg-icon-79",
          active: br === current,
          onSelect: () => {
            if (branchLabel) branchLabel.textContent = br;
            try {
              window.localStorage.setItem("csg_active_branch", br);
            } catch (_) {}
            window.dispatchEvent(new CustomEvent("csg:branch-switch", { detail: { branch: br } }));
          },
        })),
        { above: true }
      );
    });
  }

  if (remoteBtn) {
    remoteBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      const current = remoteState.selectedHost || "local";
      openPopover(
        remoteBtn,
        "remote-host-switcher",
        [
          ...REMOTE_HOST_OPTIONS.map((h) => ({
            label: h.label,
            desc: h.desc,
            icon: "csg-icon-86",
            active: h.id === current,
            onSelect: () => {
              remoteState.selectedHost = h.id;
              if (remoteLabel) remoteLabel.textContent = h.label;
              try {
                window.localStorage.setItem("csg_active_remote", h.id);
              } catch (_) {}
              window.dispatchEvent(new CustomEvent("csg:remote-host-switch", { detail: { host: h.id, label: h.label, address: h.desc } }));
            },
          })),
          {
            label: "Device Trust & MCP Settings...",
            icon: "csg-icon-02",
            onSelect: () => renderRemoteTrustDialog(),
          },
        ],
        { above: true }
      );
    });
  }

  window.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape") {
      document.getElementById("csg-remote-trust-dialog")?.remove();
    }
  });
}

function setupWorkbenchZoom() {
  /* Verbatim hubZoom.js:9-52 + main.js:16423 + compiled_tailwind.css:94-155,14913 */
  const ZOOM_KEY = "zoomLevel";
  const ZOOM_STEP = 0.5;
  const ZOOM_MIN = Math.log(0.25) / Math.log(1.2);
  const ZOOM_MAX = Math.log(5) / Math.log(1.2);
  let level = 0;

  const clampLevel = (v) => Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, Number.isFinite(v) ? v : 0));

  const applyZoomLevel = (nextLevel, persist = true) => {
    level = Math.round(clampLevel(nextLevel) * 10000) / 10000;
    const factor = Math.pow(1.2, level);
    const root = document.documentElement;
    if (Math.abs(level) < 1e-6) {
      level = 0;
      root.style.removeProperty("--app-font-scale");
      root.style.removeProperty("--font-size");
    } else {
      root.style.setProperty("--app-font-scale", String(factor));
      root.style.setProperty("--font-size", `${(14 * factor).toFixed(4)}px`);
    }
    root.dataset.csgZoomLevel = String(level);
    root.dataset.csgZoomFactor = String(Math.round(factor * 10000) / 10000);
    if (persist) {
      try {
        window.localStorage.setItem(ZOOM_KEY, String(level));
      } catch (_) {}
    }
    return { level, factor };
  };

  try {
    const saved = window.localStorage.getItem(ZOOM_KEY);
    if (saved !== null && saved !== "") {
      applyZoomLevel(parseFloat(saved), false);
    } else {
      applyZoomLevel(0, false);
    }
  } catch (_) {
    applyZoomLevel(0, false);
  }

  document.addEventListener(
    "keydown",
    (ev) => {
      if (!(ev.ctrlKey || ev.metaKey) || ev.altKey) return;
      if (ev.key === "=" || ev.key === "+" || ev.code === "Equal" || ev.code === "NumpadAdd") {
        ev.preventDefault();
        ev.stopImmediatePropagation();
        applyZoomLevel(level + ZOOM_STEP, true);
      } else if (ev.key === "-" || ev.key === "_" || ev.code === "Minus" || ev.code === "NumpadSubtract") {
        ev.preventDefault();
        ev.stopImmediatePropagation();
        applyZoomLevel(level - ZOOM_STEP, true);
      } else if (!ev.shiftKey && (ev.key === "0" || ev.code === "Digit0" || ev.code === "Numpad0")) {
        ev.preventDefault();
        ev.stopImmediatePropagation();
        applyZoomLevel(0, true);
      }
    },
    true
  );

  window.addEventListener("csg:zoom-change", (ev) => {
    const next = ev?.detail?.zoomLevel;
    if (typeof next === "number" && Math.abs(next - level) > 1e-6) {
      applyZoomLevel(next, true);
    }
  });

  window.CSGZoom = Object.freeze({
    getZoomLevel: () => level,
    getZoomFactor: () => Math.pow(1.2, level),
    applyZoomLevel: (v) => applyZoomLevel(v, true),
    zoomIn: () => applyZoomLevel(level + ZOOM_STEP, true),
    zoomOut: () => applyZoomLevel(level - ZOOM_STEP, true),
    resetZoom: () => applyZoomLevel(0, true),
  });
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", hydrateShell, { once: true });
  } else {
    hydrateShell();
  }
}
