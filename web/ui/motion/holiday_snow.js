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

  /* Frost dark (Oce) and light (Pce) palettes verbatim from main.js:20740 */
  var FROST_SPAN = 175 * (1 + 0.36); /* Nce = 238 */
  var FROST_DARK_PALETTE = {
    hazeRgb: "196,224,255",
    hazeAlpha0: 0.12,
    hazeAlpha1: 0.045,
    speckRgb: "230,242,255",
    speckAlphaScale: 1,
    fernRgb: "226,240,255",
    fernAlphaScale: 1,
    rimRgb: "235,246,255",
    rimAlpha: 0.3,
  };
  var FROST_LIGHT_PALETTE = {
    hazeRgb: "110,162,218",
    hazeAlpha0: 0.14,
    hazeAlpha1: 0.055,
    speckRgb: "74,128,188",
    speckAlphaScale: 0.85,
    fernRgb: "62,118,182",
    fernAlphaScale: 1.05,
    rimRgb: "92,152,216",
    rimAlpha: 0.42,
  };

  function clamp01(v) {
    return Math.max(0, Math.min(1, v));
  }

  function isMobileSnowViewport() {
    if (typeof window === "undefined") return false;
    return (window.innerWidth || (document.documentElement && document.documentElement.clientWidth) || 1280) <= 767;
  }

  /* B3(): devicePixelRatio helper (clamped lower on mobile to cut canvas fill overhead) */
  function getDpr() {
    var d = typeof window !== "undefined" ? window.devicePixelRatio : 1;
    var cap = isMobileSnowViewport() ? 1.25 : 2;
    return Number.isFinite(d) && d > 0 ? Math.min(cap, d) : 1;
  }

  function getSnowDpr() {
    var d = typeof window !== "undefined" ? window.devicePixelRatio : 1;
    var cap = isMobileSnowViewport() ? 1.0 : 1.5;
    return Number.isFinite(d) && d > 0 ? Math.min(cap, d) : 1;
  }

  var SNOW_CTX_OPTS = { alpha: true, desynchronized: true };
  var STATIC_CTX_OPTS = { alpha: true };

  function acquire2dContext(canvas, preferDesync) {
    if (!canvas || typeof canvas.getContext !== "function") return null;
    if (preferDesync) {
      try {
        var fastCtx = canvas.getContext("2d", SNOW_CTX_OPTS);
        if (fastCtx) return fastCtx;
      } catch (_) {}
    }
    try {
      return canvas.getContext("2d", STATIC_CTX_OPTS) || canvas.getContext("2d");
    } catch (_) {
      return canvas.getContext("2d");
    }
  }

  function isMotionDialogOpen() {
    if (typeof document === "undefined") return false;
    var s = document.getElementById("csg-settings-dialog");
    if (s && s.isConnected && !s.hidden && !s.classList.contains("hidden") && s.style.display !== "none") {
      return true;
    }
    var t = document.getElementById("csg-remote-trust-dialog");
    if (t && t.isConnected && !t.hidden && !t.classList.contains("hidden") && t.style.display !== "none") {
      return true;
    }
    if (isMobileSnowViewport() && document.body) {
      if (document.body.dataset.sidebarOpen === "true" || document.body.dataset.auxOpen === "true") {
        return true;
      }
      if (document.querySelector(".csg-mobile-sheet-root")) return true;
    }
    return false;
  }

  /* Sce(ctx, dpr): reset transform, clear full backing store, reapply DPR scale */
  function clearCanvasDpr(ctx, dpr) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  /* Tce(canvas, w, h, dpr): resize backing store & CSS size with DPR transform (skip redundant clears) */
  function setupCanvasDpr(canvas, w, h, dpr, preferDesync) {
    w = Math.max(0, w);
    h = Math.max(0, h);
    var pxW = Math.max(1, Math.round(w * dpr));
    var pxH = Math.max(1, Math.round(h * dpr));
    if (canvas.width !== pxW) canvas.width = pxW;
    if (canvas.height !== pxH) canvas.height = pxH;
    var cssW = w + "px";
    var cssH = h + "px";
    if (canvas.style.width !== cssW) canvas.style.width = cssW;
    if (canvas.style.height !== cssH) canvas.style.height = cssH;
    var ctx = acquire2dContext(canvas, preferDesync);
    if (!ctx) return null;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return ctx;
  }

  /* Outer composer collar offset: 0px when custom/glass theme or shell neutralizes the 5px collar */
  function getThemeOffsetPx() {
    if (typeof document === "undefined") return 0;
    var root = document.documentElement;
    var body = document.body;
    if (
      (root && (root.classList.contains("agy-custom-theme-active") || root.classList.contains("agy-bg-active"))) ||
      (body && body.hasAttribute("data-agy-theme")) ||
      document.getElementById("antigravity.agentSidePanelInputBox")
    ) {
      return 0;
    }
    return 5;
  }

  /* hde() / Qce(seed): Mulberry32 deterministic PRNG (verbatim from main.js:20740,20746) */
  function createPrng(seed) {
    var a = (seed != null ? seed : 5) | 0;
    return function () {
      a = (a + 1831565813) | 0;
      var b = Math.imul(a ^ (a >>> 15), 1 | a);
      b ^= b + Math.imul(b ^ (b >>> 7), 61 | b);
      return ((b ^ (b >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* Frost crystal/fern LRU caches (Uce, Vce) & generator (Yce, Zce, $ce, ade) from main.js:20740-20745 */
  var frostSpeckCache = new Map();
  var frostFernCache = new Map();

  function lruGet(map, key) {
    var val = map.get(key);
    if (val !== undefined) {
      map.delete(key);
      map.set(key, val);
    }
    return val;
  }

  function lruSet(map, key, val) {
    if (map.size >= 16) {
      var oldest = map.keys().next().value;
      if (oldest !== undefined) map.delete(oldest);
    }
    map.set(key, val);
  }

  function buildFrostCornerData(seed, scale, radius) {
    var baseKey = seed + ":" + scale.toFixed(3);
    var specks = lruGet(frostSpeckCache, baseKey);
    if (!specks) {
      var maxDist = 175 * scale;
      var rand = createPrng(seed);
      var count = Math.round(1300 * scale);
      specks = [];
      for (var i = 0; i < count; i++) {
        var dist = Math.pow(rand(), 1.7) * maxDist;
        var ang = (rand() * Math.PI) / 2;
        var aRand = rand();
        var big = rand() < 0.08;
        specks.push({
          x: Math.cos(ang) * dist,
          y: Math.sin(ang) * dist,
          d: dist,
          baseAlpha: 0.05 + aRand * 0.3,
          size: big ? 1.4 : 0.8,
        });
      }
      lruSet(frostSpeckCache, baseKey, specks);
    }
    var fernKey = baseKey + ":" + radius.toFixed(1);
    var ferns = lruGet(frostFernCache, fernKey);
    if (!ferns) {
      var frand = createPrng(seed + 99);
      var raw = [];
      for (var hx = radius - 2; hx < 150 * scale; hx += 9 + frand() * 7) {
        raw.push({ x: hx, y: 0, a: Math.PI / 2 + (frand() - 0.5) * 0.9, d: hx });
      }
      for (var hy = radius - 2; hy < 84 * scale + 12; hy += 9 + frand() * 7) {
        raw.push({ x: 0, y: hy, a: (frand() - 0.5) * 0.9, d: hy * 1.7 });
      }
      for (var ci = 0; ci < 2; ci++) {
        var ca = Math.PI + ((ci + 0.5) / 2) * (Math.PI / 2);
        raw.push({
          x: radius + Math.cos(ca) * radius,
          y: radius + Math.sin(ca) * radius,
          a: ca + Math.PI + (frand() - 0.5) * 0.4,
          d: 30 * scale,
        });
      }
      ferns = raw.map(function (item, idx) {
        var near = 1 - clamp01(item.d / (150 * scale));
        var len =
          (5 + 24 * Math.pow(near, 1.3)) *
          Math.pow(scale, 0.5) *
          (0.6 + frand() * 0.7);
        return {
          seed: seed * 13 + idx * 101,
          x: item.x,
          y: item.y,
          a: item.a,
          len: len,
          near: near,
          baseAlpha: 0.1 + 0.3 * near,
        };
      });
      lruSet(frostFernCache, fernKey, ferns);
    }
    return { specks: specks, ferns: ferns };
  }

  /* Reusable 8-bucket speck buffer + 6-bucket fern path batcher to cut draw calls in renderHolidayFrost. */
  var _speckBuckets = [[], [], [], [], [], [], [], []];

  function collectFrostFern(buckets, seed, x, y, ang, len, depth, alpha, progress) {
    if (progress <= 0 || len < 2.5) return;
    var rand = createPrng(seed);
    var segs = Math.max(3, Math.round(len / 4.5));
    var step = len / segs;
    var cx = x;
    var cy = y;
    for (var s = 1; s <= segs; s++) {
      ang += (rand() - 0.5) * 0.16;
      var t = s / segs;
      var tPrev = (s - 1) / segs;
      var r1 = rand();
      var r2 = rand();
      var nx = cx + Math.cos(ang) * step;
      var ny = cy + Math.sin(ang) * step;
      if (tPrev < progress) {
        var frac = clamp01((progress - tPrev) * segs);
        var segAlpha = clamp01(alpha * (1 - t * 0.7));
        var segW = Math.max(0.45, (1.05 - depth * 0.28) * (1 - t * 0.45));
        /* Quantize into 6 buckets (3 width tiers x 2 alpha tiers) to cut ~600 strokes to <=6. */
        var wTier = segW > 0.82 ? 2 : segW > 0.6 ? 1 : 0;
        var aTier = segAlpha > 0.22 ? 1 : 0;
        var bIdx = wTier * 2 + aTier;
        var b = buckets[bIdx];
        b.path.moveTo(cx, cy);
        b.path.lineTo(cx + (nx - cx) * frac, cy + (ny - cy) * frac);
        b.alphaSum += segAlpha;
        b.widthSum += segW;
        b.count++;
        if ((depth < 1 || (depth < 2 && len > 13)) && s < segs && frac >= 1) {
          var subLen = len * 0.36 * (1 - t * 0.8) * (0.7 + r1 * 0.6);
          var subProg = clamp01(((progress - t) / (1 - t + 0.001)) * 1.15);
          var subSeed = (seed * 31 + s * 7) % 2147483000;
          collectFrostFern(buckets, subSeed + 1, nx, ny, ang + 0.95, subLen, depth + 1, alpha * 0.8, subProg);
          collectFrostFern(buckets, subSeed + 2, nx, ny, ang - 0.95, subLen * (0.6 + r2 * 0.6), depth + 1, alpha * 0.8, subProg);
        }
      }
      cx = nx;
      cy = ny;
    }
  }

  function drawFrostFern(ctx, seed, x, y, ang, len, depth, alpha, progress) {
    if (progress <= 0 || len < 2.5) return;
    var rand = createPrng(seed);
    var segs = Math.max(3, Math.round(len / 4.5));
    var step = len / segs;
    var cx = x;
    var cy = y;
    for (var s = 1; s <= segs; s++) {
      ang += (rand() - 0.5) * 0.16;
      var t = s / segs;
      var tPrev = (s - 1) / segs;
      var r1 = rand();
      var r2 = rand();
      var nx = cx + Math.cos(ang) * step;
      var ny = cy + Math.sin(ang) * step;
      if (tPrev < progress) {
        var frac = clamp01((progress - tPrev) * segs);
        ctx.globalAlpha = clamp01(alpha * (1 - t * 0.7));
        ctx.lineWidth = Math.max(0.45, (1.05 - depth * 0.28) * (1 - t * 0.45));
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + (nx - cx) * frac, cy + (ny - cy) * frac);
        ctx.stroke();
        if ((depth < 1 || (depth < 2 && len > 13)) && s < segs && frac >= 1) {
          var subLen = len * 0.36 * (1 - t * 0.8) * (0.7 + r1 * 0.6);
          var subProg = clamp01(((progress - t) / (1 - t + 0.001)) * 1.15);
          var subSeed = (seed * 31 + s * 7) % 2147483000;
          drawFrostFern(ctx, subSeed + 1, nx, ny, ang + 0.95, subLen, depth + 1, alpha * 0.8, subProg);
          drawFrostFern(ctx, subSeed + 2, nx, ny, ang - 0.95, subLen * (0.6 + r2 * 0.6), depth + 1, alpha * 0.8, subProg);
        }
      }
      cx = nx;
      cy = ny;
    }
  }

  function frostEdgeFade(pos, limit) {
    if (!Number.isFinite(limit) || limit <= 0) return 1;
    var start = limit * 0.55;
    if (pos <= start) return 1;
    var t = clamp01(1 - (pos - start) / Math.max(1, limit - start));
    return t * t;
  }

  function drawFrostCorner(ctx, tx, ty, sx, sy, scale, seed, grow, radius, pal, maxW, maxH) {
    var span = 175 * scale * (0.25 + 0.75 * grow);
    if (span <= 1) return;
    var boundX = Number.isFinite(maxW) && maxW > 0 ? maxW : span;
    var boundY = Number.isFinite(maxH) && maxH > 0 ? maxH : span;
    var fillW = Math.min(span, boundX);
    var fillH = Math.min(span, boundY);
    var hazeSpanX = Math.min(span, boundX * 0.96);
    var hazeSpanY = Math.min(span, boundY * 0.96);
    var hazeRadius = Math.max(1, Math.min(hazeSpanX, hazeSpanY) * 1.15);
    radius = Math.max(1, Math.min(radius, Math.min(fillW, fillH)));
    var data = buildFrostCornerData(seed, scale, radius);
    ctx.save();
    ctx.translate(tx, ty);
    ctx.scale(sx, sy);

    /* Keep haze fading softly to 0 before hitting opposite canvas edges. */
    var haze = ctx.createRadialGradient(0, 0, 0, 0, 0, Math.min(span, Math.max(hazeRadius, 48)));
    haze.addColorStop(0, "rgba(" + pal.hazeRgb + "," + pal.hazeAlpha0 * grow + ")");
    haze.addColorStop(0.45, "rgba(" + pal.hazeRgb + "," + pal.hazeAlpha1 * grow + ")");
    haze.addColorStop(1, "rgba(" + pal.hazeRgb + ",0)");
    ctx.fillStyle = haze;
    ctx.fillRect(0, 0, fillW, fillH);

    var maxAlpha = 0.35 * pal.speckAlphaScale * grow;
    if (maxAlpha > 0.002) {
      for (var bi0 = 0; bi0 < 8; bi0++) _speckBuckets[bi0].length = 0;
      for (var i = 0; i < data.specks.length; i++) {
        var sp = data.specks[i];
        if (sp.d <= span && sp.x <= boundX && sp.y <= boundY) {
          var edgeMul = frostEdgeFade(sp.x, boundX) * frostEdgeFade(sp.y, boundY);
          if (edgeMul < 0.02) continue;
          var eff = (1 - sp.d / span) * sp.baseAlpha * pal.speckAlphaScale * grow * edgeMul;
          var bi = Math.min(7, Math.floor((eff / maxAlpha) * 8));
          _speckBuckets[bi].push(sp);
        }
      }
      ctx.fillStyle = "rgb(" + pal.speckRgb + ")";
      for (var b = 0; b < 8; b++) {
        var bList = _speckBuckets[b];
        if (bList.length === 0) continue;
        ctx.globalAlpha = clamp01(((b + 0.5) / 8) * maxAlpha);
        ctx.beginPath();
        for (var j = 0; j < bList.length; j++) {
          var pt = bList[j];
          ctx.rect(pt.x, pt.y, pt.size, pt.size);
        }
        ctx.fill();
        bList.length = 0;
      }
    }

    ctx.strokeStyle = "rgb(" + pal.fernRgb + ")";
    var useFernBatch = typeof Path2D !== "undefined";
    var fernBuckets = null;
    if (useFernBatch) {
      fernBuckets = [];
      for (var fbi = 0; fbi < 6; fbi++) {
        fernBuckets.push({ path: new Path2D(), alphaSum: 0, widthSum: 0, count: 0 });
      }
    }
    for (var fi = 0; fi < data.ferns.length; fi++) {
      var fn = data.ferns[fi];
      if (fn.x > boundX || fn.y > boundY) continue;
      var fnEdge = frostEdgeFade(fn.x, boundX) * frostEdgeFade(fn.y, boundY);
      if (fnEdge < 0.05) continue;
      var fnLen = Math.min(fn.len, Math.max(4, Math.min(boundX - fn.x * 0.15, boundY - fn.y * 0.15) * 0.55));
      if (fernBuckets) {
        collectFrostFern(
          fernBuckets,
          fn.seed,
          fn.x,
          fn.y,
          fn.a,
          fnLen,
          0,
          fn.baseAlpha * pal.fernAlphaScale * fnEdge,
          clamp01(grow * 1.7 - (1 - fn.near) * 0.7)
        );
      } else {
        drawFrostFern(
          ctx,
          fn.seed,
          fn.x,
          fn.y,
          fn.a,
          fnLen,
          0,
          fn.baseAlpha * pal.fernAlphaScale * fnEdge,
          clamp01(grow * 1.7 - (1 - fn.near) * 0.7)
        );
      }
    }
    if (fernBuckets) {
      for (var fbj = 0; fbj < fernBuckets.length; fbj++) {
        var fb = fernBuckets[fbj];
        if (fb.count === 0) continue;
        ctx.globalAlpha = clamp01(fb.alphaSum / fb.count);
        ctx.lineWidth = fb.widthSum / fb.count;
        ctx.stroke(fb.path);
      }
    }

    ctx.globalAlpha = 1;
    var rimSpanX = Math.max(radius, Math.min(span * 0.9, boundX * 0.85));
    var rimSpanY = Math.max(radius, Math.min(span * 0.9, boundY * 0.85));
    var arcR = Math.max(0.5, radius - 0.5);
    ctx.lineWidth = 1;

    /* Horizontal rim segment fading to 0 along +x before opposite edge. */
    var rimX = ctx.createLinearGradient(0, 0, rimSpanX, 0);
    rimX.addColorStop(0, "rgba(" + pal.rimRgb + "," + pal.rimAlpha * grow + ")");
    rimX.addColorStop(1, "rgba(" + pal.rimRgb + ",0)");
    ctx.strokeStyle = rimX;
    ctx.beginPath();
    ctx.moveTo(rimSpanX, 0.5);
    ctx.lineTo(radius, 0.5);
    ctx.stroke();

    /* Rounded corner arc hugging the inner border-radius. */
    ctx.strokeStyle = "rgba(" + pal.rimRgb + "," + (pal.rimAlpha * grow * 0.92) + ")";
    ctx.beginPath();
    ctx.arc(radius, radius, arcR, -Math.PI / 2, Math.PI, true);
    ctx.stroke();

    /* Vertical rim segment fading to 0 along +y before opposite edge. */
    var rimY = ctx.createLinearGradient(0, 0, 0, rimSpanY);
    rimY.addColorStop(0, "rgba(" + pal.rimRgb + "," + pal.rimAlpha * grow + ")");
    rimY.addColorStop(1, "rgba(" + pal.rimRgb + ",0)");
    ctx.strokeStyle = rimY;
    ctx.beginPath();
    ctx.moveTo(0.5, radius);
    ctx.lineTo(0.5, rimSpanY);
    ctx.stroke();
    ctx.restore();
  }

  /* bde(style, prop, fallback): parse positive border radius verbatim from main.js:20741 */
  function readBorderRadius(cs, prop, fallback) {
    var val = cs ? parseFloat(cs[prop]) : NaN;
    return Number.isFinite(val) && val > 0 ? val : fallback != null ? fallback : 20;
  }

  /* ade(): render both frost corners (top-right seed=7, bottom-left seed=23) */
  function renderHolidayFrost(opts) {
    var ctx = opts.ctx;
    if (!ctx) return;
    var canvas = ctx.canvas;
    if (
      !opts._fromMount &&
      canvas &&
      activeFrostCanvases &&
      activeFrostCanvases.has(canvas)
    ) {
      return;
    }
    var w = opts.width;
    var h = opts.height;
    var grow = opts.grow;
    var tr = opts.topRightRadius != null ? opts.topRightRadius : 20;
    var bl = opts.bottomLeftRadius != null ? opts.bottomLeftRadius : 20;
    var pal = opts.palette || FROST_DARK_PALETTE;
    if (!opts._fromMount && canvas && canvas.id === "csg-frost-canvas" && staticFrostStates) {
      var prevState = staticFrostStates.get(canvas);
      if (
        prevState &&
        prevState.w === w &&
        prevState.h === h &&
        prevState.tr === tr &&
        prevState.bl === bl &&
        prevState.pal === pal &&
        prevState.grow === grow
      ) {
        return;
      }
      staticFrostStates.set(canvas, { w: w, h: h, tr: tr, bl: bl, pal: pal, grow: grow });
    }
    ctx.clearRect(0, 0, w, h);
    if (grow < 0.01 || w <= 0 || h <= 0) return;
    var scale = Math.min(1, (w * 0.92) / FROST_SPAN);
    if (scale <= 0) return;
    drawFrostCorner(ctx, w, 0, -1, 1, scale, 7, grow, tr, pal, w, h);
    drawFrostCorner(ctx, 0, h, 1, -1, 0.5 * scale, 23, grow, bl, pal, w, h);
  }

  var SEASONAL_TOUCHES_KEY = "jetski.seasonalTouches.enabled";
  var SNOW_DISMISSED_KEY = SEASONAL_TOUCHES_KEY;
  var CLOSE_ICON_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">' +
    '<path d="M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z"></path>' +
    "</svg>";

  var DISMISS_BTN_BASE_CLASS =
    "absolute z-[3] flex h-5 w-5 cursor-pointer items-center justify-center rounded-full border border-border bg-card/90 text-muted-foreground shadow-sm transition-[opacity,background-color] duration-150 hover:bg-secondary hover:text-foreground focus:pointer-events-auto focus:opacity-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";
  var DISMISS_BTN_IDLE_CLASS =
    DISMISS_BTN_BASE_CLASS + " pointer-events-auto can-hover:pointer-events-none can-hover:opacity-0";
  var DISMISS_BTN_ARMED_CLASS =
    DISMISS_BTN_BASE_CLASS + " pointer-events-auto opacity-100";

  /* BKc(textLength): frost grow factor from composer text length (main.js:7308007) */
  function frostGrowFromTextLength(textLength) {
    return 1 - Math.min(1, Math.max(0, textLength || 0) / 24) * 0.94;
  }

  var FESTIVE_STORAGE_KEY = "agy.festive.v1";

  function isSnowDismissed() {
    try {
      if (typeof localStorage === "undefined") {
        return new Date().getMonth() !== 11;
      }
      if (
        localStorage.getItem(SEASONAL_TOUCHES_KEY) === "false" ||
        localStorage.getItem("csg_snow_dismissed") === "1" ||
        localStorage.getItem("csg.holiday.snow.dismissed") === "1"
      ) {
        return true;
      }
      var rawFestive = null;
      try {
        rawFestive = JSON.parse(localStorage.getItem(FESTIVE_STORAGE_KEY) || "null");
      } catch (_) {}
      var hasFestiveObj = Boolean(rawFestive && typeof rawFestive === "object");
      var userConfigured = hasFestiveObj && rawFestive.userConfigured === true;
      if (hasFestiveObj && rawFestive.snow === false && rawFestive.frost === false) {
        return true;
      }
      if (new Date().getMonth() !== 11) {
        var explicitFestiveOn = userConfigured && (rawFestive.snow !== false || rawFestive.frost !== false);
        var explicitSeasonalOn = localStorage.getItem(SEASONAL_TOUCHES_KEY) === "true" && userConfigured;
        if (!explicitFestiveOn && !explicitSeasonalOn) {
          return true;
        }
      }
      return false;
    } catch (_) {
      return new Date().getMonth() !== 11;
    }
  }

  function setSnowDismissed(dismissed) {
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(SEASONAL_TOUCHES_KEY, dismissed ? "false" : "true");
        localStorage.setItem("csg_snow_dismissed", dismissed ? "1" : "0");
        localStorage.setItem("csg.holiday.snow.dismissed", dismissed ? "1" : "0");
        var prev = null;
        try {
          prev = JSON.parse(localStorage.getItem(FESTIVE_STORAGE_KEY) || "null");
        } catch (_) {}
        var hasPrev = Boolean(prev && typeof prev === "object");
        localStorage.setItem(
          FESTIVE_STORAGE_KEY,
          JSON.stringify({
            snow: !dismissed,
            frost: !dismissed,
            christmasHat: hasPrev && typeof prev.christmasHat === "boolean" ? prev.christmasHat : !dismissed,
            userConfigured: true,
          })
        );
      }
    } catch (_) {}
  }

  function unmountOverlayElement(el) {
    if (el && el.parentNode) {
      el.parentNode.removeChild(el);
    }
  }

  var activeFrostMounts = typeof WeakMap !== "undefined" ? new WeakMap() : null;
  var activeFrostCanvases = typeof WeakSet !== "undefined" ? new WeakSet() : null;
  var staticFrostStates = typeof WeakMap !== "undefined" ? new WeakMap() : null;
  var activeSnowMounts = typeof WeakMap !== "undefined" ? new WeakMap() : null;

  /* Pre-rendered offscreen circle sprite cache keyed by "r,g,b" string.
   * Eliminates per-flake ctx.arc() / createRadialGradient() inside the rAF loop. */
  var flakeSpriteCache = new Map();
  var FLAKE_SPRITE_SIZE = 16;

  function getFlakeSprite(rgb) {
    var cached = flakeSpriteCache.get(rgb);
    if (cached !== undefined) return cached;
    var sprite = null;
    try {
      if (typeof OffscreenCanvas !== "undefined") {
        sprite = new OffscreenCanvas(FLAKE_SPRITE_SIZE, FLAKE_SPRITE_SIZE);
      } else if (typeof document !== "undefined" && document.createElement) {
        sprite = document.createElement("canvas");
        sprite.width = FLAKE_SPRITE_SIZE;
        sprite.height = FLAKE_SPRITE_SIZE;
      }
      if (sprite) {
        var sctx = sprite.getContext("2d");
        if (sctx) {
          var half = FLAKE_SPRITE_SIZE * 0.5;
          var grad = sctx.createRadialGradient(half, half, 0, half, half, half);
          grad.addColorStop(0, "rgba(" + rgb + ",1)");
          grad.addColorStop(0.55, "rgba(" + rgb + ",0.92)");
          grad.addColorStop(1, "rgba(" + rgb + ",0)");
          sctx.fillStyle = grad;
          sctx.fillRect(0, 0, FLAKE_SPRITE_SIZE, FLAKE_SPRITE_SIZE);
        } else {
          sprite = null;
        }
      }
    } catch (_) {
      sprite = null;
    }
    flakeSpriteCache.set(rgb, sprite);
    return sprite;
  }

  function mountHolidayFrost(hostEl, opts) {
    if (!hostEl || typeof document === "undefined") return null;
    opts = opts || {};
    var existingOverlay =
      hostEl.getAttribute("data-testid") === "holiday-frost-overlay"
        ? hostEl
        : hostEl.querySelector('[data-testid="holiday-frost-overlay"]');
    if (isSnowDismissed()) {
      unmountOverlayElement(existingOverlay);
      return null;
    }
    if (existingOverlay) {
      if (activeFrostMounts && activeFrostMounts.has(existingOverlay)) {
        var prevFrost = activeFrostMounts.get(existingOverlay);
        activeFrostMounts.delete(existingOverlay);
        if (prevFrost && typeof prevFrost.stopOnly === "function") prevFrost.stopOnly();
      }
    }
    var overlay = existingOverlay;
    if (!overlay) {
      overlay = document.createElement("div");
      overlay.setAttribute("aria-hidden", "true");
      overlay.setAttribute("data-testid", "holiday-frost-overlay");
      overlay.className = "pointer-events-none absolute inset-0 z-[0] overflow-hidden rounded-[inherit]";
      hostEl.appendChild(overlay);
    }
    var canvas = overlay.querySelector("canvas");
    if (!canvas) {
      canvas = document.createElement("canvas");
      canvas.className = "absolute left-0 top-0 block";
      overlay.appendChild(canvas);
    }

    var ctx = null;
    var w = 0;
    var h = 0;
    var dpr = getDpr();
    var trRadius = 20;
    var blRadius = 20;
    var frostReducedMql =
      opts.reducedMotion == null &&
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;
    var reducedMotion =
      opts.reducedMotion != null
        ? Boolean(opts.reducedMotion)
        : Boolean(frostReducedMql && frostReducedMql.matches);
    var inputEl =
      opts.inputEl ||
      hostEl.querySelector("input, textarea, [contenteditable]");
    function readTextLength() {
      if (typeof opts.getTextLength === "function") return opts.getTextLength();
      if (inputEl) return (inputEl.value || inputEl.textContent || "").length;
      return 0;
    }
    var targetGrow =
      opts.grow != null ? clamp01(opts.grow) : frostGrowFromTextLength(readTextLength());
    var syncRetryTimer = null;
    var syncRetryCount = 0;
    var destroyed = false;
    var lastDrawnW = 0;
    var lastDrawnH = 0;
    var lastDrawnDpr = 0;
    var lastDrawnTr = -1;
    var lastDrawnBl = -1;
    var lastDrawnPal = null;
    if (activeFrostCanvases) activeFrostCanvases.add(canvas);

    function currentFrostPalette() {
      var isLight = document.documentElement.classList.contains("light");
      return isLight ? FROST_LIGHT_PALETTE : FROST_DARK_PALETTE;
    }

    function drawStaticFrost(force) {
      if (destroyed || w <= 0 || h <= 0) return;
      try {
        var nextDpr = getDpr();
        var pal = currentFrostPalette();
        if (
          !force &&
          ctx &&
          w === lastDrawnW &&
          h === lastDrawnH &&
          nextDpr === lastDrawnDpr &&
          trRadius === lastDrawnTr &&
          blRadius === lastDrawnBl &&
          pal === lastDrawnPal
        ) {
          return;
        }
        var needW = Math.max(1, Math.round(w * nextDpr));
        var needH = Math.max(1, Math.round(h * nextDpr));
        if (!ctx || nextDpr !== dpr || canvas.width !== needW || canvas.height !== needH) {
          dpr = nextDpr;
          ctx = setupCanvasDpr(canvas, w, h, dpr, false);
        }
        if (ctx) {
          clearCanvasDpr(ctx, dpr);
          renderHolidayFrost({
            ctx: ctx,
            width: w,
            height: h,
            grow: 1,
            topRightRadius: trRadius,
            bottomLeftRadius: blRadius,
            palette: pal,
            _fromMount: true,
          });
          lastDrawnW = w;
          lastDrawnH = h;
          lastDrawnDpr = dpr;
          lastDrawnTr = trRadius;
          lastDrawnBl = blRadius;
          lastDrawnPal = pal;
        }
      } catch (_) {}
    }

    function applyFrostOpacity() {
      canvas.style.opacity = targetGrow.toFixed(3);
    }

    function stopTimers() {
      if (syncRetryTimer !== null) {
        window.clearTimeout(syncRetryTimer);
        syncRetryTimer = null;
      }
    }

    function sync() {
      if (destroyed) return;
      var nw = overlay.clientWidth || hostEl.clientWidth;
      var nh = overlay.clientHeight || hostEl.clientHeight;
      if (nw <= 0 || nh <= 0) {
        if (syncRetryTimer === null && syncRetryCount < 10 && !document.hidden) {
          syncRetryCount++;
          syncRetryTimer = window.setTimeout(function () {
            syncRetryTimer = null;
            sync();
          }, 120);
        }
        return;
      }
      syncRetryCount = 0;
      if (syncRetryTimer !== null) {
        window.clearTimeout(syncRetryTimer);
        syncRetryTimer = null;
      }
      var cs = window.getComputedStyle(hostEl);
      var bTop = parseFloat(cs.borderTopWidth) || 0;
      var bRight = parseFloat(cs.borderRightWidth) || 0;
      var bBottom = parseFloat(cs.borderBottomWidth) || 0;
      var bLeft = parseFloat(cs.borderLeftWidth) || 0;
      trRadius = Math.max(1, readBorderRadius(cs, "borderTopRightRadius", 20) - Math.max(bTop, bRight));
      blRadius = Math.max(1, readBorderRadius(cs, "borderBottomLeftRadius", 20) - Math.max(bBottom, bLeft));
      overlay.style.borderRadius = "inherit";
      w = nw;
      h = nh;
      dpr = getDpr();
      ctx = setupCanvasDpr(canvas, w, h, dpr, false);
      drawStaticFrost(false);
    }

    /* Drive frost visibility fade on the compositor via opacity; never re-draw per frame. */
    canvas.style.transition = "opacity 220ms ease";
    applyFrostOpacity();
    sync();

    var ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(sync) : null;
    if (ro) ro.observe(hostEl);

    var themeMo =
      typeof MutationObserver !== "undefined"
        ? new MutationObserver(function () {
            drawStaticFrost(false);
          })
        : null;
    if (themeMo) {
      themeMo.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["class"],
      });
    }

    function onTextLenChange(len) {
      var next = frostGrowFromTextLength(len);
      if (next !== targetGrow) {
        targetGrow = next;
        applyFrostOpacity();
      }
    }

    var unsubTextLen =
      typeof opts.subscribeTextLength === "function"
        ? opts.subscribeTextLength(onTextLenChange)
        : null;

    function onFrostInput() {
      onTextLenChange(readTextLength());
    }
    if (!unsubTextLen && inputEl) {
      inputEl.addEventListener("input", onFrostInput, { passive: true });
    }

    function onVisChange() {
      if (document.hidden || isMotionDialogOpen()) stopTimers();
      else sync();
    }
    function onPauseEvent(ev) {
      if (ev && ev.detail && ev.detail.paused) stopTimers();
    }
    function onContextRestored() {
      drawStaticFrost(true);
    }
    function onFrostReducedMotionChange(ev) {
      reducedMotion = Boolean(ev && ev.matches);
      canvas.style.transition = reducedMotion ? "none" : "opacity 220ms ease";
      applyFrostOpacity();
    }
    if (frostReducedMql) {
      if (typeof frostReducedMql.addEventListener === "function") {
        frostReducedMql.addEventListener("change", onFrostReducedMotionChange);
      } else if (typeof frostReducedMql.addListener === "function") {
        frostReducedMql.addListener(onFrostReducedMotionChange);
      }
      if (reducedMotion) canvas.style.transition = "none";
    }
    document.addEventListener("visibilitychange", onVisChange);
    window.addEventListener("csg:ambient-pause-changed", onPauseEvent);
    canvas.addEventListener("contextrestored", onContextRestored);

    function cleanupFrostListeners() {
      destroyed = true;
      stopTimers();
      if (activeFrostCanvases) activeFrostCanvases.delete(canvas);
      if (ro) ro.disconnect();
      if (themeMo) themeMo.disconnect();
      if (frostReducedMql) {
        if (typeof frostReducedMql.removeEventListener === "function") {
          frostReducedMql.removeEventListener("change", onFrostReducedMotionChange);
        } else if (typeof frostReducedMql.removeListener === "function") {
          frostReducedMql.removeListener(onFrostReducedMotionChange);
        }
      }
      if (typeof unsubTextLen === "function") unsubTextLen();
      if (!unsubTextLen && inputEl) {
        inputEl.removeEventListener("input", onFrostInput);
      }
      document.removeEventListener("visibilitychange", onVisChange);
      window.removeEventListener("csg:ambient-pause-changed", onPauseEvent);
      canvas.removeEventListener("contextrestored", onContextRestored);
    }

    var frostHandle = {
      overlay: overlay,
      canvas: canvas,
      stopOnly: cleanupFrostListeners,
      setGrow: function (g) {
        targetGrow = clamp01(g);
        applyFrostOpacity();
      },
      destroy: function () {
        cleanupFrostListeners();
        if (activeFrostMounts) activeFrostMounts.delete(overlay);
        unmountOverlayElement(overlay);
      },
    };
    if (activeFrostMounts) activeFrostMounts.set(overlay, frostHandle);
    return frostHandle;
  }

  /* Precomputed Gaussian weights for o = -5..5 (Math.exp(-o*o / 8)) */
  var SNOW_LAND_WEIGHTS = new Float32Array(11);
  for (var _wo = -5; _wo <= 5; _wo++) {
    SNOW_LAND_WEIGHTS[_wo + 5] = Math.exp((-_wo * _wo) / 8);
  }

  /* jde(): real Antigravity snow particle, ridge drift, and puff simulation */
  function createSnowSim() {
    var rand = createPrng();
    var flakes = [];
    var puffs = [];
    var puffPool = [];
    var canvasW = 0;
    var canvasH = 0;
    var ridge = { x: 0, y: 0, w: 0 };
    var contextFraction = 0;
    var activeFlakeCount = 20;
    var cachedSpritePal = null;
    var cachedFlakeSprite = null;
    var cachedPuffSprite = null;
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

    function updateActiveFlakeCount() {
      activeFlakeCount = Math.min(
        flakes.length,
        Math.round(20 + 24 * Math.pow(clamp01(contextFraction), 1.5))
      );
    }

    function ensurePaletteSprites(palette) {
      if (cachedSpritePal !== palette) {
        cachedSpritePal = palette;
        cachedFlakeSprite = getFlakeSprite(palette.flakeRgb);
        cachedPuffSprite = getFlakeSprite(palette.puffRgb);
      }
    }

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
        var pf = puffPool.length > 0 ? puffPool.pop() : { x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 0, r: 0 };
        pf.x = ridge.x + col;
        pf.y = ridge.y + cornerY[col] - driftH[col] - 1;
        pf.vx = (rand() - 0.5) * 46;
        pf.vy = -(8 + rand() * 30);
        pf.life = 0;
        pf.max = 0.7 + rand() * 0.6;
        pf.r = 0.7 + rand() * 0.9;
        puffs.push(pf);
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
        updateActiveFlakeCount();
      },

      setContextFraction: function (frac, opts) {
        frac = clamp01(frac);
        var prev = contextFraction;
        var drop = Boolean(opts && opts.compacted) || prev - frac >= 0.15;
        contextFraction = frac;
        updateActiveFlakeCount();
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
        while (puffs.length > 0) puffPool.push(puffs.pop());
      },

      hasActivePuffs: function () {
        return puffs.length > 0;
      },

      getFlakeCount: function () {
        return flakes.length;
      },

      stepAndDraw: function (ctx, tSec, dt, palette, skipClear) {
        if (!ctx) return;
        if (ctx.canvas && ctx.canvas.isConnected === false) return;
        var len = driftH.length;
        if (!skipClear) ctx.clearRect(0, 0, canvasW, canvasH);
        if (canvasW <= 0 || canvasH <= 0 || len <= edgeMargin * 2) return;

        ensurePaletteSprites(palette);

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

          var flakeSprite = cachedFlakeSprite;
          if (!flakeSprite) ctx.fillStyle = "rgb(" + palette.flakeRgb + ")";
          var ridgeBottom = ridge.y + 4;
          for (var fIdx = 0; fIdx < activeFlakeCount; fIdx++) {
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
                      driftH[pCol] + 0.3 * fl.r * SNOW_LAND_WEIGHTS[o + 5]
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
              (fl.y > ridgeBottom
                ? clamp01(1 - (fl.y - ridgeBottom) / 18)
                : 1);
            if (alpha > 0.01) {
              ctx.globalAlpha = clamp01(alpha);
              if (flakeSprite) {
                var drawR = fl.r * 1.4;
                ctx.drawImage(flakeSprite, fl.x - drawR, fl.y - drawR, drawR * 2, drawR * 2);
              } else {
                ctx.beginPath();
                ctx.arc(fl.x, fl.y, fl.r, 0, Math.PI * 2);
                ctx.fill();
              }
            }
          }
        }

        if (dt > 0 && puffs.length > 0) {
          var puffSprite = cachedPuffSprite;
          if (!puffSprite) ctx.fillStyle = "rgb(" + palette.puffRgb + ")";
          for (var pi = puffs.length - 1; pi >= 0; pi--) {
            var pf = puffs[pi];
            pf.life += dt;
            if (pf.life > pf.max) {
              puffPool.push(pf);
              var lastIdx = puffs.length - 1;
              if (pi !== lastIdx) puffs[pi] = puffs[lastIdx];
              puffs.pop();
            } else {
              pf.vy += 70 * dt;
              pf.x += pf.vx * dt;
              pf.y += pf.vy * dt;
              ctx.globalAlpha = clamp01(
                palette.puffAlphaScale * (1 - pf.life / pf.max)
              );
              if (puffSprite) {
                var pDrawR = pf.r * 1.4;
                ctx.drawImage(puffSprite, pf.x - pDrawR, pf.y - pDrawR, pDrawR * 2, pDrawR * 2);
              } else {
                ctx.beginPath();
                ctx.arc(pf.x, pf.y, pf.r, 0, Math.PI * 2);
                ctx.fill();
              }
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

  function findScrollClipAncestor(el) {
    for (var cur = el && el.parentElement; cur && cur !== document.documentElement; cur = cur.parentElement) {
      var oy = window.getComputedStyle(cur).overflowY;
      if (oy === "hidden" || oy === "clip" || oy === "auto" || oy === "scroll") {
        return cur;
      }
    }
    return null;
  }

  /**
   * Mount the real Antigravity holiday-snow-overlay onto a composer container.
   * Matches main.js:20761-20767 DOM structure, DPR canvas sizing, and 70ms idle
   * / 60fps active-puff frame loop.
   */
  function mountHolidaySnow(hostEl, opts) {
    if (!hostEl || typeof document === "undefined") return null;
    opts = opts || {};

    var existingOverlay =
      hostEl.getAttribute("data-testid") === "holiday-snow-overlay"
        ? hostEl
        : hostEl.querySelector('[data-testid="holiday-snow-overlay"]');
    if (isSnowDismissed()) {
      unmountOverlayElement(existingOverlay);
      return null;
    }
    if (existingOverlay) {
      if (activeSnowMounts && activeSnowMounts.has(existingOverlay)) {
        var prevSnow = activeSnowMounts.get(existingOverlay);
        activeSnowMounts.delete(existingOverlay);
        if (prevSnow && typeof prevSnow.stopOnly === "function") prevSnow.stopOnly();
      }
    }

    var initialFraction = 0;
    if (opts.contextFraction != null) {
      initialFraction = clamp01(opts.contextFraction);
    } else if (existingOverlay) {
      var attrFrac = parseFloat(existingOverlay.getAttribute("data-context-fraction"));
      if (Number.isFinite(attrFrac)) {
        initialFraction = clamp01(attrFrac);
      }
    }
    var overlay = existingOverlay;
    if (!overlay) {
      overlay = document.createElement("div");
      overlay.setAttribute("data-testid", "holiday-snow-overlay");
      overlay.setAttribute("data-context-fraction", initialFraction.toFixed(2));
      overlay.className = "pointer-events-none absolute inset-0 z-[2]";
      overlay.style.contain = "layout style";
      hostEl.appendChild(overlay);
    } else {
      overlay.setAttribute("data-context-fraction", initialFraction.toFixed(2));
      overlay.style.contain = "layout style";
    }

    var canvas = overlay.querySelector("canvas");
    if (!canvas) {
      canvas = document.createElement("canvas");
      canvas.setAttribute("aria-hidden", "true");
      canvas.className = "pointer-events-none absolute block";
      overlay.appendChild(canvas);
    }
    canvas.style.contain = "strict";
    canvas.style.willChange = "transform";
    canvas.style.transform = "translate3d(0, 0, 0)";

    /* Verbatim holiday-snow-ridge-hit from main.js:20766-20767 */
    var contextMenuEnabled = opts.contextMenuEnabled !== false;
    var ridgeHit = overlay.querySelector('[data-testid="holiday-snow-ridge-hit"]');
    if (contextMenuEnabled && !ridgeHit) {
      ridgeHit = document.createElement("div");
      ridgeHit.setAttribute("data-testid", "holiday-snow-ridge-hit");
      ridgeHit.className =
        "pointer-events-auto absolute left-4 right-4 h-[8px] [&_:not(.select-none,.select-none_*,img,video)]:[-webkit-touch-callout:default]";
      ridgeHit.style.top = "var(--snow-ridge-top, -8px)";
      overlay.appendChild(ridgeHit);
    }

    /* Verbatim holiday-frost-dismiss-button from main.js:20767-20768 */
    var dismissBtn = overlay.querySelector('[data-testid="holiday-frost-dismiss-button"]');
    if (!dismissBtn && !opts.suppressDismissButton) {
      dismissBtn = document.createElement("button");
      dismissBtn.type = "button";
      dismissBtn.setAttribute("data-testid", "holiday-frost-dismiss-button");
      dismissBtn.setAttribute("aria-label", "Hide Seasonal Touches");
      dismissBtn.setAttribute("title", "Hide Seasonal Touches");
      dismissBtn.className = DISMISS_BTN_IDLE_CLASS;
      dismissBtn.style.top = "var(--snow-dismiss-top, -97px)";
      dismissBtn.style.right = "-12px";
      dismissBtn.innerHTML = CLOSE_ICON_SVG;
      overlay.appendChild(dismissBtn);
    } else if (dismissBtn) {
      dismissBtn.setAttribute("aria-label", "Hide Seasonal Touches");
      if (!dismissBtn.getAttribute("title")) {
        dismissBtn.setAttribute("title", "Hide Seasonal Touches");
      }
      if (!dismissBtn.innerHTML.trim()) dismissBtn.innerHTML = CLOSE_ICON_SVG;
    }

    var sim = createSnowSim();
    sim.setContextFraction(initialFraction, { snap: true });

    var ctx = null;
    var rafId = 0;
    var timerId = null;
    var layoutRetryTimer = null;
    var layoutRetryCount = 0;
    var watchdogId = null;
    var lastTs = 0;
    var lastW = 0;
    var lastOffset = -1;
    var lastCr = -1;
    var lastDpr = getSnowDpr();
    var destroyed = false;
    var ioVisible = true;
    var snowReducedMql =
      opts.reducedMotion == null &&
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;
    var reducedMotion =
      opts.reducedMotion != null
        ? Boolean(opts.reducedMotion)
        : Boolean(snowReducedMql && snowReducedMql.matches);
    var cachedPalette = currentPalette();
    var dialogOpenCached = isMotionDialogOpen();

    function isAnimActive() {
      if (destroyed || reducedMotion || !ioVisible || document.hidden || dialogOpenCached) {
        return false;
      }
      if (
        document.documentElement.classList.contains("no-animations") ||
        (document.body && document.body.classList.contains("no-animations"))
      ) {
        return false;
      }
      return true;
    }

    function currentPalette() {
      var isLight = document.documentElement.classList.contains("light");
      return isLight ? LIGHT_PALETTE : DARK_PALETTE;
    }

    function layout(force) {
      var w = overlay.clientWidth || hostEl.clientWidth;
      if (w <= 0) {
        if (!destroyed && layoutRetryTimer === null && layoutRetryCount < 10 && !document.hidden) {
          layoutRetryCount++;
          layoutRetryTimer = window.setTimeout(function () {
            layoutRetryTimer = null;
            if (!destroyed) sync(true);
          }, 120);
        }
        return false;
      }
      layoutRetryCount = 0;
      if (layoutRetryTimer !== null) {
        window.clearTimeout(layoutRetryTimer);
        layoutRetryTimer = null;
      }
      var dpr = getSnowDpr();
      var hasTheme = document.body.hasAttribute("data-agy-theme");
      var ea = getThemeOffsetPx();
      var parent = overlay.parentElement;
      var cr =
        (parent
          ? readBorderRadius(
              window.getComputedStyle(parent),
              "borderTopLeftRadius",
              hasTheme ? 21 : 16
            )
          : hasTheme
          ? 21
          : 16) + ea;
      if (!force && ctx && w === lastW && ea === lastOffset && cr === lastCr && dpr === lastDpr) {
        return false;
      }
      lastW = w;
      lastOffset = ea;
      lastCr = cr;
      lastDpr = dpr;
      cachedPalette = currentPalette();
      dialogOpenCached = isMotionDialogOpen();

      var cw = w + 32;
      canvas.style.left = "-16px";
      canvas.style.top = -ea - 96 + "px";
      overlay.style.setProperty("--snow-ridge-top", -ea - 3 + "px");
      overlay.style.setProperty("--snow-dismiss-top", -(ea + 96) + 4 + "px");
      ctx = setupCanvasDpr(canvas, cw, 124, dpr, true);
      sim.resize(cw, 124, {
        x: 16 - ea,
        y: 96,
        w: w + ea * 2,
        cornerRadiusPx: cr,
      });
      return true;
    }

    function drawStatic() {
      if (ctx) {
        try {
          clearCanvasDpr(ctx, lastDpr);
          sim.stepAndDraw(ctx, 0, 0, cachedPalette, true);
        } catch (_) {}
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
      if (layoutRetryTimer !== null) {
        window.clearTimeout(layoutRetryTimer);
        layoutRetryTimer = null;
      }
      lastTs = 0;
    }

    function scheduleNext() {
      if (!isAnimActive()) return;
      if (timerId !== null) {
        window.clearTimeout(timerId);
        timerId = null;
      }
      /* Run directly on rAF (no 70ms setTimeout throttle) for locked 60fps snow. */
      if (rafId === 0) rafId = window.requestAnimationFrame(tick);
    }

    function tick(ts) {
      rafId = 0;
      if (!isAnimActive()) {
        lastTs = 0;
        return;
      }
      if (!canvas.isConnected) {
        lastTs = 0;
        return;
      }
      if (isMobileSnowViewport() && lastTs > 0 && ts - lastTs < 32) {
        scheduleNext();
        return;
      }
      try {
        var dt = lastTs > 0 ? Math.min(0.1, (ts - lastTs) / 1000) : 0.016;
        lastTs = ts;
        if (ctx) {
          clearCanvasDpr(ctx, lastDpr);
          sim.stepAndDraw(ctx, ts / 1000, dt, cachedPalette, true);
        }
      } catch (_) {
        lastTs = 0;
      }
      scheduleNext();
    }

    function start() {
      if (isAnimActive() && rafId === 0 && timerId === null) {
        lastTs = 0;
        rafId = window.requestAnimationFrame(tick);
      }
    }

    function sync(force) {
      var changed = layout(force);
      if (changed) {
        drawStatic();
      }
      if (!reducedMotion && isAnimActive()) {
        if (changed && timerId !== null) {
          window.clearTimeout(timerId);
          timerId = null;
        }
        start();
      }
    }

    sync(true);

    function stopWatchdog() {
      if (watchdogId !== null) {
        window.clearInterval(watchdogId);
        watchdogId = null;
      }
    }

    function startWatchdog() {
      if (destroyed || reducedMotion || document.hidden || watchdogId !== null) return;
      if (typeof window === "undefined" || typeof window.setInterval !== "function") return;
      watchdogId = window.setInterval(function () {
        if (destroyed || reducedMotion || document.hidden) {
          stopWatchdog();
          return;
        }
        dialogOpenCached = isMotionDialogOpen();
        if (dialogOpenCached) return;
        if (!canvas.isConnected) return;
        if (!ioVisible) {
          var rect = overlay.getBoundingClientRect ? overlay.getBoundingClientRect() : null;
          if (rect && rect.width > 0 && rect.height > 0) {
            ioVisible = true;
          }
        }
        if (!ctx || lastW <= 0 || canvas.width <= 1 || getSnowDpr() !== lastDpr) {
          sync(true);
        } else if (isAnimActive() && rafId === 0 && timerId === null) {
          start();
        }
      }, 1200);
    }

    startWatchdog();

    var syncResizeRaf = 0;
    var cachedOverlayRect = null;
    function invalidateOverlayRect() {
      cachedOverlayRect = null;
    }
    function scheduleResizeSync() {
      cachedOverlayRect = null;
      if (syncResizeRaf !== 0 || destroyed) return;
      syncResizeRaf = window.requestAnimationFrame(function () {
        syncResizeRaf = 0;
        if (!destroyed) sync(false);
      });
    }

    var ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(scheduleResizeSync)
        : null;
    if (ro) ro.observe(overlay);

    var mo =
      typeof MutationObserver !== "undefined"
        ? new MutationObserver(function () {
            sync(true);
          })
        : null;
    if (mo) {
      mo.observe(document.body, {
        attributes: true,
        attributeFilter: ["data-agy-theme"],
      });
    }
    var htmlMo =
      typeof MutationObserver !== "undefined"
        ? new MutationObserver(function () {
            cachedPalette = currentPalette();
            drawStatic();
          })
        : null;
    if (htmlMo) {
      htmlMo.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["class"],
      });
    }

    function onWindowResize() {
      scheduleResizeSync();
    }
    if (typeof window !== "undefined") {
      window.addEventListener("resize", onWindowResize, { passive: true });
    }

    var io =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(
            function (entries) {
              var last = entries[entries.length - 1];
              var intersecting = last ? last.isIntersecting : true;
              var hasRealRect = last && last.boundingClientRect && last.boundingClientRect.height > 0;
              if (!intersecting && !hasRealRect) {
                return;
              }
              ioVisible = intersecting;
              if (ioVisible) {
                sync(false);
                start();
              } else {
                stop();
                setDismissHover(false);
              }
            },
            { rootMargin: "120px" }
          )
        : null;
    if (io) io.observe(overlay);

    /* Sticky/header overlap clamping for dismiss button (main.js:20756-20758) */
    var dismissTopOverride = null;
    var clampRaf = 0;
    var clampClipEl = null;
    var headerEls = Array.isArray(opts.headerElements) ? opts.headerElements : [];
    var clampRo = null;

    function updateDismissClamp() {
      if (!dismissBtn || headerEls.length === 0) {
        if (dismissTopOverride !== null) {
          dismissTopOverride = null;
          if (dismissBtn) dismissBtn.style.top = "var(--snow-dismiss-top, -97px)";
        }
        return;
      }
      var nextClip = findScrollClipAncestor(overlay);
      if (nextClip !== clampClipEl) {
        if (clampClipEl && clampRo) clampRo.unobserve(clampClipEl);
        clampClipEl = nextClip;
        if (clampClipEl && clampRo) clampRo.observe(clampClipEl);
      }
      var overlayRect = overlay.getBoundingClientRect();
      var clipTop = clampClipEl ? Math.max(0, clampClipEl.getBoundingClientRect().top) : 0;
      var overlap = 0;
      for (var hi = 0; hi < headerEls.length; hi++) {
        var hRect = headerEls[hi].getBoundingClientRect();
        if (hRect.height > 0 && hRect.bottom > clipTop) {
          overlap = Math.max(overlap, Math.ceil(overlayRect.top - hRect.top));
        }
      }
      var nextTop = null;
      if (overlap > 0) {
        var baseTop = -(getThemeOffsetPx() + 96) + 4;
        var clamped = -Math.min(
          overlap + 20 + 8,
          Math.max(-baseTop, Math.floor(overlayRect.top - clipTop - 8))
        );
        if (clamped < baseTop) nextTop = clamped;
      }
      if (nextTop !== dismissTopOverride) {
        dismissTopOverride = nextTop;
        dismissBtn.style.top =
          dismissTopOverride !== null
            ? dismissTopOverride + "px"
            : "var(--snow-dismiss-top, -97px)";
      }
    }

    function scheduleClampUpdate() {
      if (clampRaf === 0) {
        clampRaf = window.requestAnimationFrame(function () {
          clampRaf = 0;
          updateDismissClamp();
        });
      }
    }

    function onClampScroll(ev) {
      var target = ev.target;
      if (
        target instanceof Node &&
        (target.contains(overlay) ||
          headerEls.some(function (el) {
            return target.contains(el);
          }))
      ) {
        scheduleClampUpdate();
      }
    }

    if (dismissBtn && headerEls.length > 0 && typeof ResizeObserver !== "undefined") {
      clampRo = new ResizeObserver(scheduleClampUpdate);
      clampRo.observe(overlay);
      for (var hi2 = 0; hi2 < headerEls.length; hi2++) {
        clampRo.observe(headerEls[hi2]);
      }
      updateDismissClamp();
      window.addEventListener("resize", scheduleClampUpdate, { passive: true });
      document.addEventListener("scroll", onClampScroll, { capture: true, passive: true });
    }

    /* Wire typing puff bursts on composer input (verbatim 90ms throttle, 5/0.74 & 22/0.04) */
    var inputEl =
      opts.inputEl ||
      hostEl.querySelector("input, textarea, [contenteditable]");
    var prevLen = inputEl ? (inputEl.value || inputEl.textContent || "").length : 0;
    var lastPuffAt = 0;
    function onInput() {
      if (!isAnimActive() || !inputEl) return;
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
      dialogOpenCached = isMotionDialogOpen();
      if (!document.hidden && !dialogOpenCached) {
        var r = overlay.getBoundingClientRect ? overlay.getBoundingClientRect() : null;
        if (!r || r.width > 0) ioVisible = true;
        startWatchdog();
        sync(true);
        start();
      } else {
        stop();
        stopWatchdog();
      }
    }
    function onSnowPauseEvent(ev) {
      dialogOpenCached = isMotionDialogOpen();
      if (ev && ev.detail && ev.detail.paused) stop();
      else {
        var r = overlay.getBoundingClientRect ? overlay.getBoundingClientRect() : null;
        if (!r || r.width > 0) ioVisible = true;
        startWatchdog();
        sync(false);
        start();
      }
    }
    function onSnowReducedMotionChange(ev) {
      reducedMotion = Boolean(ev && ev.matches);
      if (reducedMotion) {
        stop();
        stopWatchdog();
        drawStatic();
      } else if (isAnimActive()) {
        startWatchdog();
        sync(false);
        start();
      }
    }
    if (snowReducedMql) {
      if (typeof snowReducedMql.addEventListener === "function") {
        snowReducedMql.addEventListener("change", onSnowReducedMotionChange);
      } else if (typeof snowReducedMql.addListener === "function") {
        snowReducedMql.addListener(onSnowReducedMotionChange);
      }
    }
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("csg:ambient-pause-changed", onSnowPauseEvent);

    /* Verbatim hover-arm detection over snow region without stealing composer clicks (main.js:20763-20765) */
    var hoverRaf = 0;
    var hoverX = -1;
    var hoverY = -1;
    var dismissed = false;

    function setDismissHover(armed) {
      if (!dismissBtn || dismissed) return;
      dismissBtn.className = armed ? DISMISS_BTN_ARMED_CLASS : DISMISS_BTN_IDLE_CLASS;
    }

    function onPointerMove(ev) {
      if (dismissed || destroyed || !ioVisible || document.hidden || ev.buttons !== 0) return;
      hoverX = ev.clientX;
      hoverY = ev.clientY;
      if (hoverRaf === 0) {
        hoverRaf = window.requestAnimationFrame(function () {
          hoverRaf = 0;
          if (dismissed || destroyed || !ioVisible || document.hidden) {
            setDismissHover(false);
            return;
          }
          var r = cachedOverlayRect || (cachedOverlayRect = overlay.getBoundingClientRect());
          var ea = getThemeOffsetPx();
          var topBound = r.top - ea - 96;
          if (dismissTopOverride !== null) {
            topBound = Math.min(topBound, r.top + dismissTopOverride - 4);
          }
          var armed =
            r.width > 0 &&
            hoverX >= r.left - 16 &&
            hoverX <= r.right + 16 &&
            hoverY >= topBound &&
            hoverY <= r.top + 8;
          setDismissHover(armed);
        });
      }
    }

    function onPointerLeave() {
      if (hoverRaf !== 0) {
        window.cancelAnimationFrame(hoverRaf);
        hoverRaf = 0;
      }
      setDismissHover(false);
    }

    function cleanupListeners() {
      stop();
      if (syncResizeRaf !== 0) {
        window.cancelAnimationFrame(syncResizeRaf);
        syncResizeRaf = 0;
      }
      if (watchdogId !== null) {
        window.clearInterval(watchdogId);
        watchdogId = null;
      }
      if (hoverRaf !== 0) {
        window.cancelAnimationFrame(hoverRaf);
        hoverRaf = 0;
      }
      if (clampRaf !== 0) {
        window.cancelAnimationFrame(clampRaf);
        clampRaf = 0;
      }
      if (syncResizeRaf !== 0) {
        window.cancelAnimationFrame(syncResizeRaf);
        syncResizeRaf = 0;
      }
      if (ro) ro.disconnect();
      if (mo) mo.disconnect();
      if (htmlMo) htmlMo.disconnect();
      if (io) io.disconnect();
      if (typeof window !== "undefined") {
        window.removeEventListener("resize", onWindowResize);
      }
      if (clampRo) {
        clampRo.disconnect();
        window.removeEventListener("resize", scheduleClampUpdate);
        document.removeEventListener("scroll", onClampScroll, true);
      }
      if (inputEl) inputEl.removeEventListener("input", onInput);
      if (dismissBtn) dismissBtn.removeEventListener("click", dismissSnow);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("blur", onPointerLeave);
      document.documentElement.removeEventListener("pointerleave", onPointerLeave);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("csg:ambient-pause-changed", onSnowPauseEvent);
      if (snowReducedMql) {
        if (typeof snowReducedMql.removeEventListener === "function") {
          snowReducedMql.removeEventListener("change", onSnowReducedMotionChange);
        } else if (typeof snowReducedMql.removeListener === "function") {
          snowReducedMql.removeListener(onSnowReducedMotionChange);
        }
      }
    }

    function dismissSnow() {
      if (dismissed) return;
      dismissed = true;
      destroyed = true;
      setSnowDismissed(true);
      cleanupListeners();
      if (ctx) {
        clearCanvasDpr(ctx, lastDpr);
      } else if (canvas.getContext) {
        var c2 = canvas.getContext("2d");
        if (c2) c2.clearRect(0, 0, canvas.width, canvas.height);
      }
      /* Unmount snow and properly destroy companion frost overlays so their listeners/observers never leak */
      unmountOverlayElement(overlay);
      var frostOverlays = document.querySelectorAll('[data-testid="holiday-frost-overlay"]');
      for (var fi = 0; fi < frostOverlays.length; fi++) {
        var fEl = frostOverlays[fi];
        var fHandle = activeFrostMounts && activeFrostMounts.get(fEl);
        if (fHandle && typeof fHandle.destroy === "function") {
          fHandle.destroy();
        } else {
          unmountOverlayElement(fEl);
        }
      }
      if (typeof opts.onDismiss === "function") opts.onDismiss();
    }

    if (dismissBtn) {
      dismissBtn.addEventListener("click", dismissSnow);
      window.addEventListener("pointermove", onPointerMove, { passive: true });
      window.addEventListener("blur", onPointerLeave);
      document.documentElement.addEventListener("pointerleave", onPointerLeave);
    }

    var snowHandle = {
      sim: sim,
      overlay: overlay,
      canvas: canvas,
      dismissBtn: dismissBtn,
      stopOnly: function () {
        destroyed = true;
        cleanupListeners();
      },
      setContextFraction: function (frac, fracOpts) {
        if (dismissed) return;
        var clamped = clamp01(frac);
        overlay.setAttribute("data-context-fraction", clamped.toFixed(2));
        sim.setContextFraction(clamped, fracOpts);
      },
      puff: function (count, scale) {
        if (dismissed) return;
        sim.puff(count, scale);
        scheduleNext();
      },
      dismiss: dismissSnow,
      destroy: function () {
        destroyed = true;
        cleanupListeners();
        if (activeSnowMounts) activeSnowMounts.delete(overlay);
        unmountOverlayElement(overlay);
      },
    };
    if (activeSnowMounts) activeSnowMounts.set(overlay, snowHandle);
    return snowHandle;
  }

  function mountShellComposer(opts) {
    if (typeof document === "undefined") return null;
    opts = opts || {};
    var prev = api.shellController;
    if (prev) {
      var snowOk =
        !prev.snow ||
        (prev.snow.overlay &&
          prev.snow.overlay.isConnected &&
          prev.snow.canvas &&
          prev.snow.canvas.isConnected);
      var frostOk =
        !prev.frost ||
        (prev.frost.overlay &&
          prev.frost.overlay.isConnected &&
          prev.frost.canvas &&
          prev.frost.canvas.isConnected);
      if (snowOk && frostOk) {
        return prev;
      }
      if (typeof prev.destroy === "function") prev.destroy();
    }
    var boxEl = opts.boxEl || document.getElementById("agent-input-box");
    var outerEl =
      opts.outerEl ||
      document.getElementById("antigravity.agentSidePanelInputBox") ||
      (boxEl && boxEl.closest ? boxEl.closest(".surface-composer") : null);
    if (!outerEl && !boxEl) return null;
    var inputEl =
      opts.inputEl ||
      document.getElementById("csg-shell-prompt") ||
      (boxEl ? boxEl.querySelector("input, textarea, [contenteditable]") : null);
    var snowOpts = { inputEl: inputEl };
    if (opts.contextFraction != null) {
      snowOpts.contextFraction = opts.contextFraction;
    }
    var snow = outerEl ? mountHolidaySnow(outerEl, snowOpts) : null;
    var frost = boxEl
      ? mountHolidayFrost(boxEl, {
          inputEl: inputEl,
        })
      : null;
    if (!snow && !frost) return null;
    var ctrl = {
      snow: snow,
      frost: frost,
      setContextFraction: function (frac, fracOpts) {
        if (snow) snow.setContextFraction(frac, fracOpts);
      },
      puff: function (count, scale) {
        if (snow) snow.puff(count, scale);
      },
      dismiss: function () {
        if (snow) snow.dismiss();
        if (frost) frost.destroy();
        api.shellController = null;
      },
      destroy: function () {
        if (snow) snow.destroy();
        if (frost) frost.destroy();
        api.shellController = null;
      },
    };
    api.shellController = ctrl;
    return ctrl;
  }

  var api = {
    SNOW_DISMISSED_KEY: SNOW_DISMISSED_KEY,
    isSnowDismissed: isSnowDismissed,
    setSnowDismissed: setSnowDismissed,
    DARK_PALETTE: DARK_PALETTE,
    LIGHT_PALETTE: LIGHT_PALETTE,
    FROST_DARK_PALETTE: FROST_DARK_PALETTE,
    FROST_LIGHT_PALETTE: FROST_LIGHT_PALETTE,
    getThemeOffsetPx: getThemeOffsetPx,
    readBorderRadius: readBorderRadius,
    createPrng: createPrng,
    createSnowSim: createSnowSim,
    renderHolidayFrost: renderHolidayFrost,
    mountHolidaySnow: mountHolidaySnow,
    mountHolidayFrost: mountHolidayFrost,
    mountShellComposer: mountShellComposer,
    shellController: null,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else {
    root.CSGHolidaySnow = api;
    if (typeof document !== "undefined") {
      var autoMountShell = function () {
        if (
          document.getElementById("antigravity.agentSidePanelInputBox") ||
          document.getElementById("csg-snow-canvas")
        ) {
          mountShellComposer();
        }
      };
      if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", autoMountShell, { once: true });
      } else {
        autoMountShell();
      }
    }
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
