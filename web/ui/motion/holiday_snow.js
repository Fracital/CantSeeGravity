/**
 * 1:1 port of Antigravity's real holiday-snow-overlay engine.
 * Grounded verbatim in parity/reverse/bundles/main.js:20745-20767
 * (@bytes 10587187-10604600: Sce, Tce, B3, fde, gde, hde, jde, kde, qde)
 * and parity/css/stylesheets/live.css:2107-2150.
 *
 * Zero dependencies, zero npm/bundler, zero fake CSS dots.
 */
(function (root) {
  "use strict";

  /* Dark (fde) and light (gde) palettes verbatim from main.js:20745 */
  var DARK_PALETTE = {
    flakeRgb: "255,255,255",
    flakeAlphaScale: 1,
    puffRgb: "255,255,255",
    puffAlphaScale: 0.85,
    driftTopRgba: "rgba(255,255,255,0.98)",
    driftBottomRgba: "rgba(206,224,246,0.95)",
    driftStrokeRgba: null,
  };

  var LIGHT_PALETTE = {
    flakeRgb: "110,162,218",
    flakeAlphaScale: 0.85,
    puffRgb: "92,152,216",
    puffAlphaScale: 0.78,
    driftTopRgba: "rgba(235,245,255,0.98)",
    driftBottomRgba: "rgba(168,204,240,0.92)",
    driftStrokeRgba: "rgba(92,152,216,0.38)",
  };

  function clamp01(v) {
    return Math.max(0, Math.min(1, v));
  }

  /* B3(): devicePixelRatio helper */
  function getDpr() {
    var d = typeof window !== "undefined" ? window.devicePixelRatio : 1;
    return Number.isFinite(d) && d > 0 ? Math.min(2, d) : 1;
  }

  /* Sce(ctx, dpr): reset transform, clear full backing store, reapply DPR scale */
  function clearCanvasDpr(ctx, dpr) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  /* Tce(canvas, w, h, dpr): resize backing store & CSS size with DPR transform */
  function setupCanvasDpr(canvas, w, h, dpr) {
    w = Math.max(0, w);
    h = Math.max(0, h);
    canvas.width = Math.max(1, Math.round(w * dpr));
    canvas.height = Math.max(1, Math.round(h * dpr));
    canvas.style.width = w + "px";
    canvas.style.height = h + "px";
    var ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return ctx;
  }

  /* kde(): 5px theme offset when body[data-agy-theme] is active */
  function getThemeOffsetPx() {
    return typeof document !== "undefined" &&
      document.body &&
      document.body.hasAttribute("data-agy-theme")
      ? 5
      : 0;
  }

  /* hde(): Mulberry32 deterministic PRNG seeded at 5 (verbatim from main.js:20746) */
  function createPrng() {
    var a = 5;
    return function () {
      a = (a + 1831565813) | 0;
      var b = Math.imul(a ^ (a >>> 15), 1 | a);
      b ^= b + Math.imul(b ^ (b >>> 7), 61 | b);
      return ((b ^ (b >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* jde(): real Antigravity snow particle, ridge drift, and puff simulation */
  function createSnowSim() {
    var rand = createPrng();
    var flakes = [];
    var puffs = [];
    var canvasW = 0;
    var canvasH = 0;
    var ridge = { x: 0, y: 0, w: 0 };
    var contextFraction = 0.25;
    var cornerRadius = 26;
    var edgeMargin = 16;
    var driftH = new Float32Array(0);
    var targetH = new Float32Array(0);
    var cornerY = new Float32Array(0);
    var pathDirty = true;
    var cachedPath = null;
    var cachedGrad = null;
    var gradCtx = null;
    var gradPalette = null;
    var gradRidgeY = -1;

    function rebuildTarget(len) {
      var base = 3.2 + 8.8 * Math.pow(clamp01(contextFraction), 1.8);
      for (var i = 0; i < len; i++) {
        targetH[i] =
          Math.max(
            0.3,
            base *
              (0.72 +
                0.16 * Math.sin(i * 0.045 + 1) +
                0.08 * Math.sin(i * 0.13 + 4) +
                0.04 * Math.sin(i * 0.31))
          ) * clamp01((Math.min(i, len - 1 - i) - edgeMargin) / 22);
      }
    }

    function resetFlake(f, fromTop) {
      f.x = rand() * canvasW;
      f.y = fromTop ? -4 : rand() * Math.max(1, ridge.y);
      f.vy = 13 + rand() * 16;
      f.r = 0.6 + rand();
      f.a = 0.35 + rand() * 0.5;
      f.sw = 0.6 + rand() * 1.2;
      f.ph = rand() * 6.28;
      return f;
    }

    function spawnPuffs(count, keepScale, scaleAll) {
      var len = driftH.length;
      if (len <= 24) return;
      for (var i = 0; i < len; i++) {
        if (scaleAll) {
          driftH[i] *= keepScale;
        } else {
          var t = targetH[i];
          if (driftH[i] > t) {
            driftH[i] = t + (driftH[i] - t) * keepScale;
          }
        }
      }
      pathDirty = true;
      for (var j = 0; j < count; j++) {
        var col = 12 + Math.floor(rand() * (len - 24));
        puffs.push({
          x: ridge.x + col,
          y: ridge.y + cornerY[col] - driftH[col] - 1,
          vx: (rand() - 0.5) * 46,
          vy: -(8 + rand() * 30),
          life: 0,
          max: 0.7 + rand() * 0.6,
          r: 0.7 + rand() * 0.9,
        });
      }
    }

    return {
      resize: function (w, h, nextRidge) {
        canvasW = w;
        canvasH = h;
        ridge = nextRidge;
        var nextCr =
          nextRidge.cornerRadiusPx != null ? nextRidge.cornerRadiusPx : 26;
        var crChanged = nextCr !== cornerRadius;
        cornerRadius = nextCr;
        edgeMargin = Math.min(16, Math.max(8, Math.round(cornerRadius * 0.62)));
        var len = Math.max(2, Math.round(ridge.w));
        if (len !== driftH.length || crChanged) {
          driftH = new Float32Array(len);
          targetH = new Float32Array(len);
          cornerY = new Float32Array(len);
          rebuildTarget(len);
          for (var i = 0; i < len; i++) {
            driftH[i] = targetH[i];
            var d = Math.min(i, len - 1 - i);
            if (d >= cornerRadius) {
              cornerY[i] = 0;
            } else {
              var dx = cornerRadius - d;
              cornerY[i] =
                cornerRadius -
                Math.sqrt(Math.max(0, cornerRadius * cornerRadius - dx * dx));
            }
          }
        }
        pathDirty = true;
        if (flakes.length === 0 && canvasW > 0 && canvasH > 0) {
          for (var k = 0; k < 44; k++) {
            flakes.push(
              resetFlake({ x: 0, y: 0, vy: 0, r: 0, a: 0, sw: 0, ph: 0 }, false)
            );
          }
        }
      },

      setContextFraction: function (frac, opts) {
        frac = clamp01(frac);
        var prev = contextFraction;
        var drop = Boolean(opts && opts.compacted) || prev - frac >= 0.15;
        contextFraction = frac;
        var len = driftH.length;
        if (len > 0) {
          rebuildTarget(len);
          if (opts && opts.snap) {
            for (var i = 0; i < len; i++) driftH[i] = targetH[i];
            pathDirty = true;
          } else if (drop) {
            spawnPuffs(28, 0.15, true);
          }
        }
      },

      puff: function (count, keepScale) {
        spawnPuffs(count, keepScale, false);
      },

      clearPuffs: function () {
        puffs.length = 0;
      },

      hasActivePuffs: function () {
        return puffs.length > 0;
      },

      getFlakeCount: function () {
        return flakes.length;
      },

      stepAndDraw: function (ctx, tSec, dt, palette) {
        var len = driftH.length;
        ctx.clearRect(0, 0, canvasW, canvasH);
        if (canvasW <= 0 || canvasH <= 0 || len <= edgeMargin * 2) return;

        if (dt > 0) {
          var relax = Math.min(1, dt * 4);
          var changed = false;
          for (var i = edgeMargin; i < len - edgeMargin; i++) {
            var baseH = targetH[i];
            var capH =
              baseH +
              2.4 * clamp01((Math.min(i, len - 1 - i) - edgeMargin) / 22);
            if (driftH[i] < baseH - 0.02) {
              driftH[i] += (baseH - driftH[i]) * relax;
              changed = true;
            } else if (driftH[i] > capH + 0.02) {
              driftH[i] += (capH - driftH[i]) * relax;
              changed = true;
            }
          }
          if (changed) pathDirty = true;

          var activeFlakes = Math.min(
            flakes.length,
            Math.round(20 + 24 * Math.pow(clamp01(contextFraction), 1.5))
          );
          ctx.fillStyle = "rgb(" + palette.flakeRgb + ")";
          for (var fIdx = 0; fIdx < activeFlakes; fIdx++) {
            var fl = flakes[fIdx];
            var prevY = fl.y;
            fl.y += fl.vy * dt;
            fl.x += Math.sin(tSec * fl.sw + fl.ph) * 7 * dt;
            var col = Math.round(fl.x - ridge.x);
            if (col > 8 && col < len - 8) {
              var surfaceY = ridge.y + cornerY[col] - driftH[col];
              if (prevY < surfaceY && fl.y >= surfaceY) {
                var landed = false;
                for (var o = -5; o <= 5; o++) {
                  var pCol = col + o;
                  if (pCol >= 0 && pCol < len) {
                    var maxH =
                      targetH[pCol] +
                      2.4 *
                        clamp01(
                          (Math.min(pCol, len - 1 - pCol) - edgeMargin) / 22
                        );
                    var nextH = Math.min(
                      maxH,
                      driftH[pCol] + 0.3 * fl.r * Math.exp((-o * o) / 8)
                    );
                    if (nextH > driftH[pCol]) {
                      driftH[pCol] = nextH;
                      landed = true;
                    }
                  }
                }
                if (landed) pathDirty = true;
                resetFlake(fl, true);
                continue;
              }
            }
            if (fl.y > canvasH + 4) {
              resetFlake(fl, true);
            }
            var alpha =
              fl.a *
              palette.flakeAlphaScale *
              clamp01(fl.y / 22) *
              (fl.y > ridge.y + 4
                ? clamp01(1 - (fl.y - (ridge.y + 4)) / 18)
                : 1);
            if (alpha > 0.01) {
              ctx.globalAlpha = clamp01(alpha);
              ctx.beginPath();
              ctx.arc(fl.x, fl.y, fl.r, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }

        if (dt > 0 && puffs.length > 0) {
          ctx.fillStyle = "rgb(" + palette.puffRgb + ")";
          for (var pi = puffs.length - 1; pi >= 0; pi--) {
            var pf = puffs[pi];
            pf.life += dt;
            if (pf.life > pf.max) {
              puffs.splice(pi, 1);
            } else {
              pf.vy += 70 * dt;
              pf.x += pf.vx * dt;
              pf.y += pf.vy * dt;
              ctx.globalAlpha = clamp01(
                palette.puffAlphaScale * (1 - pf.life / pf.max)
              );
              ctx.beginPath();
              ctx.arc(pf.x, pf.y, pf.r, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }

        ctx.globalAlpha = 1;
        if (pathDirty || !cachedPath) {
          var p2d =
            typeof Path2D !== "undefined" ? new Path2D() : null;
          if (p2d) {
            p2d.moveTo(ridge.x + edgeMargin, ridge.y + cornerY[edgeMargin] + 0.6);
            for (var x1 = edgeMargin; x1 < len - edgeMargin; x1++) {
              p2d.lineTo(ridge.x + x1, ridge.y + cornerY[x1] - driftH[x1]);
            }
            for (var x2 = len - edgeMargin - 1; x2 >= edgeMargin; x2--) {
              p2d.lineTo(ridge.x + x2, ridge.y + cornerY[x2] + 0.6);
            }
            p2d.closePath();
            cachedPath = p2d;
          }
          pathDirty = false;
        }

        if (
          !cachedGrad ||
          gradCtx !== ctx ||
          gradPalette !== palette ||
          gradRidgeY !== ridge.y
        ) {
          var g = ctx.createLinearGradient(
            0,
            ridge.y - 12 - 2.4,
            0,
            ridge.y + 3
          );
          g.addColorStop(0, palette.driftTopRgba);
          g.addColorStop(1, palette.driftBottomRgba);
          cachedGrad = g;
          gradCtx = ctx;
          gradPalette = palette;
          gradRidgeY = ridge.y;
        }

        ctx.fillStyle = cachedGrad;
        if (cachedPath) {
          ctx.fill(cachedPath);
          if (palette.driftStrokeRgba) {
            ctx.strokeStyle = palette.driftStrokeRgba;
            ctx.lineWidth = 0.75;
            ctx.stroke(cachedPath);
          }
        }
      },
    };
  }

  /**
   * Mount the real Antigravity holiday-snow-overlay onto a composer container.
   * Matches main.js:20761-20767 DOM structure, DPR canvas sizing, and 70ms idle
   * / 60fps active-puff frame loop.
   */
  function mountHolidaySnow(hostEl, opts) {
    if (!hostEl || typeof document === "undefined") return null;
    opts = opts || {};

    var overlay =
      hostEl.getAttribute("data-testid") === "holiday-snow-overlay"
        ? hostEl
        : hostEl.querySelector('[data-testid="holiday-snow-overlay"]');
    if (!overlay) {
      overlay = document.createElement("div");
      overlay.setAttribute("data-testid", "holiday-snow-overlay");
      overlay.setAttribute("data-context-fraction", "0.25");
      overlay.className = "pointer-events-none absolute inset-0 z-[2]";
      overlay.style.contain = "layout";
      hostEl.appendChild(overlay);
    }

    var canvas = overlay.querySelector("canvas");
    if (!canvas) {
      canvas = document.createElement("canvas");
      canvas.setAttribute("aria-hidden", "true");
      canvas.className = "pointer-events-none absolute block";
      overlay.appendChild(canvas);
    }

    var sim = createSnowSim();
    sim.setContextFraction(
      opts.contextFraction != null ? opts.contextFraction : 0.25,
      { snap: true }
    );

    var ctx = null;
    var rafId = 0;
    var timerId = null;
    var lastTs = 0;
    var lastW = 0;
    var lastOffset = -1;
    var lastCr = -1;
    var lastDpr = getDpr();
    var destroyed = false;
    var visible = true;
    var reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    function currentPalette() {
      var isLight =
        document.documentElement.classList.contains("light") ||
        document.body.getAttribute("data-agy-theme") === "stock-light";
      return isLight ? LIGHT_PALETTE : DARK_PALETTE;
    }

    function layout(force) {
      var w = overlay.clientWidth || hostEl.clientWidth;
      if (w <= 0) return false;
      var dpr = getDpr();
      var hasTheme = document.body.hasAttribute("data-agy-theme");
      var ea = hasTheme ? 5 : 0;
      if (!force && w === lastW && ea === lastOffset && lastCr >= 0 && dpr === lastDpr) {
        return false;
      }
      var parent = overlay.parentElement;
      var rawRadius = parent
        ? parseFloat(window.getComputedStyle(parent).borderTopLeftRadius)
        : NaN;
      var cr = (Number.isFinite(rawRadius) ? rawRadius : hasTheme ? 21 : 16) + ea;
      lastW = w;
      lastOffset = ea;
      lastCr = cr;
      lastDpr = dpr;

      var cw = w + 32;
      canvas.style.left = "-16px";
      canvas.style.top = -ea - 96 + "px";
      overlay.style.setProperty("--snow-ridge-top", -ea - 3 + "px");
      overlay.style.setProperty("--snow-dismiss-top", -(ea + 96) + 4 + "px");
      ctx = setupCanvasDpr(canvas, cw, 124, dpr);
      sim.resize(cw, 124, {
        x: 16 - ea,
        y: 96,
        w: w + ea * 2,
        cornerRadiusPx: cr,
      });
      return true;
    }

    function drawStatic() {
      if (getDpr() !== lastDpr) layout(true);
      if (ctx) {
        clearCanvasDpr(ctx, lastDpr);
        sim.stepAndDraw(ctx, 0, 0, currentPalette());
      }
    }

    function stop() {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (timerId !== null) {
        window.clearTimeout(timerId);
        timerId = null;
      }
      lastTs = 0;
    }

    function scheduleNext() {
      if (destroyed || reducedMotion || !visible) return;
      if (sim.hasActivePuffs()) {
        if (timerId !== null) {
          window.clearTimeout(timerId);
          timerId = null;
        }
        if (rafId === 0) rafId = window.requestAnimationFrame(tick);
      } else if (rafId === 0 && timerId === null) {
        timerId = window.setTimeout(function () {
          timerId = null;
          if (!destroyed && !reducedMotion && visible && rafId === 0) {
            rafId = window.requestAnimationFrame(tick);
          }
        }, 70);
      }
    }

    function tick(ts) {
      rafId = 0;
      if (destroyed || reducedMotion || !visible) {
        lastTs = 0;
        return;
      }
      var dt = lastTs > 0 ? Math.min(0.1, (ts - lastTs) / 1000) : 0.016;
      lastTs = ts;
      if (getDpr() !== lastDpr) layout(true);
      if (ctx) {
        clearCanvasDpr(ctx, lastDpr);
        sim.stepAndDraw(ctx, ts / 1000, dt, currentPalette());
      }
      scheduleNext();
    }

    function start() {
      if (!destroyed && !reducedMotion && visible && rafId === 0 && timerId === null) {
        lastTs = 0;
        rafId = window.requestAnimationFrame(tick);
      }
    }

    function sync(force) {
      if (layout(force)) {
        drawStatic();
        if (!reducedMotion) {
          if (timerId !== null) {
            window.clearTimeout(timerId);
            timerId = null;
          }
          start();
        }
      }
    }

    sync(true);

    var ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(function () {
            sync(false);
          })
        : null;
    if (ro) ro.observe(overlay);

    var mo =
      typeof MutationObserver !== "undefined"
        ? new MutationObserver(function () {
            sync(false);
          })
        : null;
    if (mo) {
      mo.observe(document.body, {
        attributes: true,
        attributeFilter: ["data-agy-theme", "data-csg-theme"],
      });
    }

    /* Wire typing puff bursts on composer input (verbatim 90ms throttle, 5/0.74 & 22/0.04) */
    var inputEl =
      opts.inputEl ||
      hostEl.querySelector("input, textarea, [contenteditable]");
    var prevLen = inputEl ? (inputEl.value || inputEl.textContent || "").length : 0;
    var lastPuffAt = 0;
    function onInput() {
      if (destroyed || reducedMotion || !visible || !inputEl) return;
      var len = (inputEl.value || inputEl.textContent || "").length;
      var now = performance.now();
      if (len === 0 && prevLen >= 2) {
        sim.puff(22, 0.04);
        scheduleNext();
      } else if (len > 0 && now - lastPuffAt > 90) {
        lastPuffAt = now;
        sim.puff(5, 0.74);
        scheduleNext();
      }
      prevLen = len;
    }
    if (inputEl) inputEl.addEventListener("input", onInput, { passive: true });

    function onVis() {
      visible = !document.hidden;
      if (visible) sync(true);
      else stop();
    }
    document.addEventListener("visibilitychange", onVis);

    return {
      sim: sim,
      overlay: overlay,
      canvas: canvas,
      puff: function (count, scale) {
        sim.puff(count, scale);
        scheduleNext();
      },
      destroy: function () {
        destroyed = true;
        stop();
        if (ro) ro.disconnect();
        if (mo) mo.disconnect();
        if (inputEl) inputEl.removeEventListener("input", onInput);
        document.removeEventListener("visibilitychange", onVis);
      },
    };
  }

  var api = {
    DARK_PALETTE: DARK_PALETTE,
    LIGHT_PALETTE: LIGHT_PALETTE,
    getThemeOffsetPx: getThemeOffsetPx,
    createPrng: createPrng,
    createSnowSim: createSnowSim,
    mountHolidaySnow: mountHolidaySnow,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else {
    root.CSGHolidaySnow = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
