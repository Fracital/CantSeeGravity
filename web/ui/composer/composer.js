/*
 * CantSeeGravity Composer Controller + Real C Snow Engine WASM Bridge.
 *
 * Snow particles and rim drift are computed exclusively by the C11 snow engine
 * (src/snow/csg_snow.c -> csg_snow_pack_vertices() producing interleaved
 * [x, y, radius, alpha] floats in WASM linear memory) compiled to
 * csg_composer_snow.wasm. Zero CSS snow animation, zero idle timers when
 * snow is disabled or the tab is hidden.
 */

const THEME_IDS = {
  "darcy-pink": 0,
  "stock-dark": 1,
  "stock-light": 2,
  "snow": 3,
  "christmas": 3
};

export const COMPOSER_ACTIONS = Object.freeze({
  workspaceToggle: "composer.workspace.toggle",
  environmentToggle: "composer.environment.toggle",
  inputChange: "composer.input.change",
  inputKeydown: "composer.input.keydown",
  contextToggle: "composer.context.toggle",
  modelToggle: "composer.model.toggle",
  modeToggle: "composer.mode.toggle",
  sendSubmit: "composer.send.submit",
  snowDismiss: "composer.snow.dismiss",
  hatToggle: "composer.hat.toggle",
  attachmentRemove: "composer.attachment.remove",
  attachmentPick: "composer.attachment.pick",
  folderPick: "composer.attachment.folder_pick",
  micToggle: "composer.mic.toggle"
});

const COMPOSER_ORIGIN_X = 655.0;
const COMPOSER_ORIGIN_Y = 833.0;
const SNOW_CANVAS_X = 639.0;
const SNOW_CANVAS_Y = 732.0;

const J2W_COMPOSER_NODE = Object.freeze({
  modelSelect: 101,
  permissionMode: 102,
  draftSubmit: 103,
  mentionOpen: 104,
  mentionSelect: 105,
  slashOpen: 106,
  slashSelect: 107,
  addContextSelect: 108
});
const J2W_EV_CLICK = 1 << 1;
const J2W_EV_SUBMIT = 1 << 3;

function dispatchComposerJs2Wasm(nodeId, eventMask, payload) {
  try {
    const client = typeof window !== "undefined" ? window.CSGJs2WasmClient : null;
    if (!client || typeof client.dispatchEvent !== "function") return;
    const raw = typeof payload === "string" ? payload : JSON.stringify(payload || {});
    Promise.resolve(client.dispatchEvent(nodeId, eventMask, raw)).catch(() => {});
  } catch {}
}

function createWasiStubs() {
  const noop = () => 0;
  return {
    wasi_snapshot_preview1: {
      proc_exit: () => {},
      fd_write: noop,
      fd_close: noop,
      fd_seek: noop,
      fd_read: noop,
      fd_fdstat_get: noop,
      environ_sizes_get: noop,
      environ_get: noop,
      args_sizes_get: noop,
      args_get: noop,
      clock_time_get: noop,
      random_get: noop
    }
  };
}

export function serializeComposerPrompt(el) {
  if (!el) return "";
  if (typeof el.value === "string") return el.value;
  const walk = (node) => {
    if (!node) return "";
    if (node.nodeType === 3) return node.textContent || "";
    if (node.nodeType !== 1) return "";
    const ds = node.dataset;
    if (ds && (ds.slashChip === "true" || ds.mentionChip === "true" || ds.csgChip) && ds.chipToken) {
      return ds.chipToken;
    }
    if (node.tagName === "BR") return "\n";
    let out = "";
    const kids = node.childNodes || [];
    for (let i = 0; i < kids.length; i++) {
      const k = kids[i];
      if (i > 0 && k.nodeType === 1 && (k.tagName === "DIV" || k.tagName === "P") && !out.endsWith("\n")) {
        out += "\n";
      }
      out += walk(k);
    }
    return out;
  };
  return walk(el);
}

function isAmbientModalBlocking() {
  if (typeof document === "undefined") return false;
  const s = document.getElementById("csg-settings-dialog");
  if (s && s.isConnected && !s.hidden && !s.classList.contains("hidden") && s.style.display !== "none") {
    return true;
  }
  const t = document.getElementById("csg-remote-trust-dialog");
  if (t && t.isConnected && !t.hidden && !t.classList.contains("hidden") && t.style.display !== "none") {
    return true;
  }
  return false;
}

function prefersReducedMotion() {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  try { return window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; }
}

function setStyleIfChanged(el, prop, val) {
  if (el && el.style[prop] !== val) el.style[prop] = val;
}

function renderAdaptiveFrostCanvas(canvas, cssW, cssH, dpr, _timeSec, cacheState = null) {
  if (!canvas || cssW <= 0 || cssH <= 0) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  /* Skip cloudy white frost haze when clean dark frosted glass mode is active */
  if (
    typeof document !== "undefined" &&
    document.documentElement.classList.contains("agy-bg-glass")
  ) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    return;
  }
  const pxW = Math.max(1, Math.round(cssW * dpr));
  const pxH = Math.max(1, Math.round(cssH * dpr));
  const resized = canvas.width !== pxW || canvas.height !== pxH;
  if (canvas.width !== pxW) canvas.width = pxW;
  if (canvas.height !== pxH) canvas.height = pxH;
  setStyleIfChanged(canvas, "width", `${cssW}px`);
  setStyleIfChanged(canvas, "height", `${cssH}px`);

  const isLight =
    typeof document !== "undefined" &&
    (document.documentElement.classList.contains("light") ||
      document.body?.getAttribute("data-agy-theme") === "stock-light");
  const snowLib = typeof window !== "undefined" ? window.CSGHolidaySnow : null;
  if (!snowLib || typeof snowLib.renderHolidayFrost !== "function") return;

  /* Reuse cached corner radii and skip redraws when size/theme are unchanged (zero getComputedStyle per frame). */
  const dimThemeKey = `${pxW}x${pxH}:${isLight ? "L" : "D"}`;
  if (cacheState && cacheState.drawnKey === dimThemeKey && !resized && cacheState.canvas) {
    return;
  }

  let trRadius = cacheState && cacheState.dimThemeKey === dimThemeKey ? cacheState.trRadius : 20;
  let blRadius = cacheState && cacheState.dimThemeKey === dimThemeKey ? cacheState.blRadius : 20;
  if (!cacheState || cacheState.dimThemeKey !== dimThemeKey) {
    const hostEl = canvas.parentElement?.parentElement || canvas.parentElement;
    const cs = hostEl && typeof window !== "undefined" ? window.getComputedStyle(hostEl) : null;
    const parseRad = (prop) => {
      const v = cs ? parseFloat(cs[prop]) : NaN;
      return Number.isFinite(v) && v > 0 ? v : 20;
    };
    trRadius = parseRad("borderTopRightRadius");
    blRadius = parseRad("borderBottomLeftRadius");
    if (cacheState) {
      cacheState.dimThemeKey = dimThemeKey;
      cacheState.trRadius = trRadius;
      cacheState.blRadius = blRadius;
    }
  }
  const pal = isLight ? snowLib.FROST_LIGHT_PALETTE : snowLib.FROST_DARK_PALETTE;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);

  if (cacheState && typeof document !== "undefined") {
    const key = `${dimThemeKey}:${trRadius.toFixed(1)}:${blRadius.toFixed(1)}`;
    if (cacheState.key !== key || !cacheState.canvas) {
      const off = cacheState.canvas || document.createElement("canvas");
      off.width = pxW;
      off.height = pxH;
      const octx = off.getContext("2d");
      if (octx) {
        octx.setTransform(dpr, 0, 0, dpr, 0, 0);
        octx.clearRect(0, 0, cssW, cssH);
        snowLib.renderHolidayFrost({
          ctx: octx,
          width: cssW,
          height: cssH,
          grow: 1,
          topRightRadius: trRadius,
          bottomLeftRadius: blRadius,
          palette: pal,
          _fromMount: true
        });
      }
      cacheState.canvas = off;
      cacheState.key = key;
    }
    if (cacheState.canvas) {
      ctx.globalAlpha = 1;
      ctx.drawImage(cacheState.canvas, 0, 0, cssW, cssH);
      cacheState.drawnKey = dimThemeKey;
    }
  } else {
    snowLib.renderHolidayFrost({
      ctx,
      width: cssW,
      height: cssH,
      grow: 1,
      topRightRadius: trRadius,
      bottomLeftRadius: blRadius,
      palette: pal,
      _fromMount: true
    });
  }
}

function revokeBlobUrl(url) {
  if (typeof url === "string" && url.startsWith("blob:") && typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
    try { URL.revokeObjectURL(url); } catch {}
  }
}

export class CsgComposerController {
  constructor(rootEl, opts = {}) {
    this.rootEl = rootEl || document.getElementById("csg-composer-root");
    this.onSubmit = opts.onSubmit || null;
    this.onViewUsage = opts.onViewUsage || null;
    this.wasmUrl = opts.wasmUrl || "/ui/composer/csg_composer_snow.wasm";
    this.wasm = null;
    this.rafId = 0;
    this.lastTs = 0;
    this.snowEnabled = false;
    this.seasonalHat = false; /* Always OFF by default, never hardcoded */
    this.lastTextLen = 0;
    this.lastPuffTs = 0;
    this.snowDpr = 1;
    this.snowCssW = 800;
    this.snowCssH = 124;
    this._snowSized = false;
    this._cardCssW = 766;
    this._cardCssH = 80;
    this._frostCache = { canvas: null, key: "" };
    this.attachments = [];
    this.openMenuId = null;
    this.streaming = false;
    this.history = [];
    this.historyIndex = -1;
    this.historyDraft = "";

    this.snowOverlay = this.rootEl.querySelector("#csg-composer-snow-overlay");
    this.headerGrid = this.rootEl.querySelector("#csg-composer-header-grid");
    this.workspaceListEl = this.rootEl.querySelector('[data-role="csg-workspace-list"]');
    this.viewKind = opts.view || "new_conversation";
    this.hasActiveConversation = Boolean(opts.hasActiveConversation);
    this.workspaces = Array.isArray(opts.workspaces) ? opts.workspaces.slice() : [];
    this.activeWorkspace = opts.activeWorkspace || "";

    this.inputEl = this.rootEl.querySelector("#csg-composer-input");
    this.placeholderEl = this.rootEl.querySelector("#csg-composer-placeholder");
    this.micBtn = this.rootEl.querySelector("#csg-composer-mic-btn");
    this.sendBtn = this.rootEl.querySelector("#csg-composer-send-btn");
    this.attachmentsEl = this.rootEl.querySelector("#chat-composer-attachments");
    this.fileInput = this.rootEl.querySelector("#csg-composer-file-input");
    this.folderInput = this.rootEl.querySelector("#chat-composer-folder-input");
    this.snowCanvas = this.rootEl.querySelector("#csg-composer-snow-canvas");
    this.frostCanvas = this.rootEl.querySelector("#csg-composer-frost-canvas");
    this.snowDismissBtn = this.rootEl.querySelector("#csg-composer-snow-dismiss");
    this.hatBtn = this.rootEl.querySelector("#csg-composer-seasonal-hat");

    this._bindEvents();
    this._syncInputState();
    this.setViewState(this.viewKind, { hasActiveConversation: this.hasActiveConversation });
    this.setWorkspaces(this.workspaces, this.activeWorkspace);
  }

  /* Folder/branch scope header shows ONLY on new_conversation with no active conversation (#659) */
  setViewState(view, { hasActiveConversation = false } = {}) {
    this.viewKind = view || "home";
    this.hasActiveConversation = Boolean(hasActiveConversation);
    const viewCode = this.viewKind === "new_conversation" ? 1 : (this.viewKind === "conversation" ? 2 : 0);
    const showScope = (this.wasm && typeof this.wasm.csg_composer_show_scope_header === "function")
      ? this.wasm.csg_composer_show_scope_header(viewCode, this.hasActiveConversation ? 1 : 0) !== 0
      : (this.viewKind === "new_conversation" && !this.hasActiveConversation);

    this.rootEl.dataset.composerView = this.viewKind;
    this.rootEl.dataset.scopeVisible = showScope ? "true" : "false";
    if (this.headerGrid) {
      this.headerGrid.style.gridTemplateRows = showScope ? "1fr" : "0fr";
      this.headerGrid.setAttribute("aria-hidden", showScope ? "false" : "true");
      if (!showScope && (this.openMenuId === "workspace_picker" || this.openMenuId === "checkout_picker")) {
        this.toggleMenu(null);
      }
    }
    return showScope;
  }

  /* Render workspace list strictly from real state (0 hardcoded projects) */
  setWorkspaces(workspaces = [], activeWorkspace = this.activeWorkspace) {
    this.workspaces = Array.isArray(workspaces) ? workspaces.slice() : [];
    if (activeWorkspace !== undefined) this.activeWorkspace = activeWorkspace;
    if (!this.workspaceListEl) return;
    this.workspaceListEl.textContent = "";
    if (this.workspaces.length === 0) {
      const empty = document.createElement("div");
      empty.className = "csg-menu-empty px-2 py-1 text-[13px] text-muted-foreground";
      empty.textContent = "No projects";
      this.workspaceListEl.appendChild(empty);
      return;
    }
    for (const ws of this.workspaces) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "csg-menu-item";
      btn.setAttribute("role", "menuitemradio");
      const checked = ws === this.activeWorkspace;
      btn.setAttribute("aria-checked", String(checked));
      btn.dataset.workspace = ws;
      const nameSpan = document.createElement("span");
      nameSpan.textContent = ws;
      const chk = document.createElement("span");
      chk.className = "csg-check";
      chk.textContent = checked ? "\u2713" : "";
      btn.append(nameSpan, chk);
      this.workspaceListEl.appendChild(btn);
    }
  }

  async initSnow(themeName = "snow", seed = 0x20261225) {
    const resp = await fetch(this.wasmUrl);
    const bytes = await resp.arrayBuffer();
    const { instance } = await WebAssembly.instantiate(bytes, createWasiStubs());
    if (typeof instance.exports._initialize === "function") {
      instance.exports._initialize();
    }
    this.wasm = instance.exports;
    const themeId = THEME_IDS[themeName] ?? THEME_IDS.snow;
    const enabled = this.wasm.csg_composer_snow_init(themeId, seed >>> 0) !== 0;
    this._applySnowState(enabled);
    this._applyHatState(this.wasm.csg_composer_snow_hat_enabled() !== 0);
    return enabled;
  }

  setTheme(themeName) {
    document.documentElement.dataset.theme = themeName;
    document.body.dataset.theme = themeName;
    document.body.setAttribute("data-agy-theme", themeName);
    document.documentElement.style.colorScheme = themeName === "stock-light" ? "light" : "dark";
    if (!this.wasm) return;
    const themeId = THEME_IDS[themeName] ?? THEME_IDS["stock-dark"];
    const enabled = this.wasm.csg_composer_snow_set_theme(themeId) !== 0;
    this._applySnowState(enabled);
  }

  setSnowEnabled(enabled) {
    if (this.wasm) {
      this.wasm.csg_composer_snow_set_enabled(enabled ? 1 : 0);
    }
    this._applySnowState(Boolean(enabled));
  }

  setSeasonalHat(enabled) {
    this.seasonalHat = Boolean(enabled);
    if (this.wasm) {
      this.wasm.csg_composer_snow_set_hat(this.seasonalHat ? 1 : 0);
    }
    this._applyHatState(this.seasonalHat);
  }

  _applyHatState(enabled) {
    this.seasonalHat = Boolean(enabled);
    if (this.hatBtn) {
      this.hatBtn.dataset.seasonalHat = this.seasonalHat ? "true" : "false";
    }
  }

  _applySnowState(enabled) {
    this.snowEnabled = Boolean(enabled);
    this.rootEl.dataset.snowActive = this.snowEnabled ? "true" : "false";
    if (this.snowEnabled && !document.hidden) {
      this._startSnowLoop();
    } else {
      this._stopSnowLoop();
      this._clearCanvases();
    }
  }

  _startSnowLoop() {
    if (this.rafId || !this.wasm || !this.snowEnabled) return;
    if (prefersReducedMotion()) {
      this._renderSnowFromC(0);
      return;
    }
    if (isAmbientModalBlocking() || document.hidden) return;
    this.lastTs = performance.now();
    const frame = (ts) => {
      this.rafId = 0;
      if (!this.snowEnabled || document.hidden || !this.wasm || prefersReducedMotion() || isAmbientModalBlocking()) return;
      const dt = Math.min(0.1, Math.max(0.001, (ts - this.lastTs) / 1000));
      this.lastTs = ts;
      this.wasm.csg_composer_snow_step(dt);
      this._renderSnowFromC(ts * 0.001);
      this.rafId = requestAnimationFrame(frame);
    };
    this.rafId = requestAnimationFrame(frame);
  }

  _stopSnowLoop() {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  _clearCanvases() {
    if (this.snowCanvas) {
      const ctx = this.snowCanvas.getContext("2d");
      if (ctx) ctx.clearRect(0, 0, this.snowCanvas.width, this.snowCanvas.height);
    }
    if (this.frostCanvas) {
      const ctx = this.frostCanvas.getContext("2d");
      if (ctx) ctx.clearRect(0, 0, this.frostCanvas.width, this.frostCanvas.height);
    }
  }

  _syncSnowCanvasDpr(observedW = 0, observedH = 0) {
    if (!this.snowCanvas || !this.snowOverlay) return;
    const hostW = observedW > 0 ? observedW : this.snowOverlay.clientWidth;
    if (!hostW || hostW <= 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const ea = document.body.hasAttribute("data-agy-theme") ? 5 : 0;
    const cssW = hostW + 32;
    const cssH = 124;
    this.snowDpr = dpr;
    this.snowCssW = cssW;
    this.snowCssH = cssH;
    setStyleIfChanged(this.snowCanvas, "left", "-16px");
    setStyleIfChanged(this.snowCanvas, "top", `${-ea - 96}px`);
    setStyleIfChanged(this.snowCanvas, "width", `${cssW}px`);
    setStyleIfChanged(this.snowCanvas, "height", `${cssH}px`);
    const ridgeTop = `${-ea - 3}px`;
    const dismissTop = `${-(ea + 96) + 4}px`;
    if (this.snowOverlay.style.getPropertyValue("--snow-ridge-top") !== ridgeTop) {
      this.snowOverlay.style.setProperty("--snow-ridge-top", ridgeTop);
    }
    if (this.snowOverlay.style.getPropertyValue("--snow-dismiss-top") !== dismissTop) {
      this.snowOverlay.style.setProperty("--snow-dismiss-top", dismissTop);
    }
    const pxW = Math.round(cssW * dpr);
    const pxH = Math.round(cssH * dpr);
    if (this.snowCanvas.width !== pxW) this.snowCanvas.width = pxW;
    if (this.snowCanvas.height !== pxH) this.snowCanvas.height = pxH;
    if (this.frostCanvas) {
      if (!this._cardEl || !this._cardEl.isConnected) {
        this._cardEl = this.rootEl?.querySelector("#csg-composer-card") || this.frostCanvas.parentElement;
      }
      const cardEl = this._cardEl;
      this._cardCssW = observedW > 0 ? observedW : (cardEl ? (cardEl.clientWidth || 766) : 766);
      this._cardCssH = observedH > 0 ? observedH : (cardEl ? (cardEl.clientHeight || 80) : 80);
    }
    const parentEl = this.snowOverlay?.parentElement || this.rootEl;
    const rawRad = parentEl ? parseFloat(window.getComputedStyle(parentEl).borderTopLeftRadius) : NaN;
    this._ridgeCornerRadius = Number.isFinite(rawRad) && rawRad > 0 ? rawRad : (ea > 0 ? 21 : 16);
    this._snowCtx = this.snowCanvas.getContext("2d");
    this._snowSized = true;
  }

  _renderSnowFromC(timeSec = 0) {
    if (!this.wasm || !this.snowCanvas) return;
    const curDpr = Math.min(window.devicePixelRatio || 1, 1.5);
    if (!this._snowSized || curDpr !== this.snowDpr) {
      this._syncSnowCanvasDpr(this._lastObservedW || 0, this._lastObservedH || 0);
    }
    if (this.frostCanvas) {
      renderAdaptiveFrostCanvas(this.frostCanvas, this._cardCssW, this._cardCssH, this.snowDpr, timeSec, this._frostCache);
    }
    const ctx = this._snowCtx || (this._snowCtx = this.snowCanvas.getContext("2d"));
    if (!ctx) return;

    const dpr = this.snowDpr;
    const ridgeY = 96;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, this.snowCssW, this.snowCssH);

    const isLight =
      document.documentElement.classList.contains("light") ||
      document.body?.getAttribute("data-agy-theme") === "stock-light";
    const pal = isLight
      ? {
          flakeRgb: "110,162,218",
          flakeAlphaScale: 0.85,
          puffRgb: "92,152,216",
          puffAlphaScale: 0.78,
          driftTopRgba: "rgba(235,245,255,0.98)",
          driftBottomRgba: "rgba(168,204,240,0.92)",
          driftStrokeRgba: "rgba(92,152,216,0.38)"
        }
      : {
          flakeRgb: "255,255,255",
          flakeAlphaScale: 1,
          puffRgb: "255,255,255",
          puffAlphaScale: 0.85,
          driftTopRgba: "rgba(255,255,255,0.98)",
          driftBottomRgba: "rgba(206,224,246,0.95)",
          driftStrokeRgba: null
        };

    /* 1. Falling flakes packed by C engine csg_snow_pack_vertices(), batched into 4 alpha buckets */
    const bucketAlphas = [0.25, 0.5, 0.75, 1.0];
    const count = this.wasm.csg_composer_snow_pack_vertices();
    if (count > 0) {
      const ptr = this.wasm.csg_composer_snow_vertices_ptr();
      const xyra = new Float32Array(this.wasm.memory.buffer, ptr, count * 4);
      const flakeBuckets = [[], [], [], []];
      for (let i = 0; i < count; i++) {
        const x = xyra[i * 4 + 0] - SNOW_CANVAS_X;
        const y = xyra[i * 4 + 1] - SNOW_CANVAS_Y;
        const r = xyra[i * 4 + 2];
        const baseA = xyra[i * 4 + 3];
        const topFade = Math.max(0, Math.min(1, y / 22));
        const botFade = y > ridgeY + 4 ? Math.max(0, Math.min(1, 1 - (y - (ridgeY + 4)) / 18)) : 1;
        const a = baseA * pal.flakeAlphaScale * topFade * botFade;
        if (a > 0.01) {
          const bi = a >= 0.8 ? 3 : a >= 0.55 ? 2 : a >= 0.3 ? 1 : 0;
          flakeBuckets[bi].push(x, y, r);
        }
      }
      ctx.fillStyle = `rgb(${pal.flakeRgb})`;
      for (let bi = 0; bi < 4; bi++) {
        const pts = flakeBuckets[bi];
        if (pts.length === 0) continue;
        ctx.globalAlpha = bucketAlphas[bi];
        ctx.beginPath();
        for (let i = 0; i < pts.length; i += 3) {
          const fx = pts[i];
          const fy = pts[i + 1];
          const fr = pts[i + 2];
          ctx.moveTo(fx + fr, fy);
          ctx.arc(fx, fy, fr, 0, Math.PI * 2);
        }
        ctx.fill();
      }
    }

    /* 2. Typing/clear puff particles from C engine csg_snow_pack_puffs(), batched into 4 alpha buckets */
    if (typeof this.wasm.csg_composer_snow_pack_puffs === "function") {
      const pCount = this.wasm.csg_composer_snow_pack_puffs();
      if (pCount > 0) {
        const pPtr = this.wasm.csg_composer_snow_puffs_ptr();
        const pXyra = new Float32Array(this.wasm.memory.buffer, pPtr, pCount * 4);
        const puffBuckets = [[], [], [], []];
        for (let i = 0; i < pCount; i++) {
          const px = pXyra[i * 4 + 0] - SNOW_CANVAS_X;
          const py = pXyra[i * 4 + 1] - SNOW_CANVAS_Y;
          const pr = pXyra[i * 4 + 2];
          const pa = pXyra[i * 4 + 3];
          if (pa > 0.01) {
            const bi = pa >= 0.8 ? 3 : pa >= 0.55 ? 2 : pa >= 0.3 ? 1 : 0;
            puffBuckets[bi].push(px, py, pr);
          }
        }
        ctx.fillStyle = `rgb(${pal.puffRgb})`;
        for (let bi = 0; bi < 4; bi++) {
          const pts = puffBuckets[bi];
          if (pts.length === 0) continue;
          ctx.globalAlpha = bucketAlphas[bi];
          ctx.beginPath();
          for (let i = 0; i < pts.length; i += 3) {
            const px = pts[i];
            const py = pts[i + 1];
            const pr = pts[i + 2];
            ctx.moveTo(px + pr, py);
            ctx.arc(px, py, pr, 0, Math.PI * 2);
          }
          ctx.fill();
        }
      }
    }

    /* 3. Snowdrift ridge verbatim from main.js:20748-20752 (cached radius & gradient) */
    ctx.globalAlpha = 1;
    const bins = this.wasm.csg_composer_snow_drift_bins();
    const driftPtr = this.wasm.csg_composer_snow_drift_ptr();
    const drift = new Float32Array(this.wasm.memory.buffer, driftPtr, bins);

    const hasTheme = document.body.hasAttribute("data-agy-theme");
    const ea = hasTheme ? 5 : 0;
    const hostW = Math.max(2, this.snowCssW - 32);
    const cr = (this._ridgeCornerRadius || (hasTheme ? 21 : 16)) + ea;
    const edgeMargin = Math.min(16, Math.max(8, Math.round(cr * 0.62)));
    const ridgeX = 16 - ea;
    const ridgeW = Math.max(2, Math.round(hostW + ea * 2));
    if (ridgeW <= edgeMargin * 2) return;

    const cornerDropAt = (xPos) => {
      const d = Math.min(xPos, ridgeW - 1 - xPos);
      if (d >= cr) return 0;
      const dx = cr - d;
      return cr - Math.sqrt(Math.max(0, cr * cr - dx * dx));
    };
    const driftAt = (xPos) => {
      const u = xPos / (ridgeW - 1);
      const fIdx = u * (bins - 1);
      const i0 = Math.max(0, Math.min(bins - 1, Math.floor(fIdx)));
      const i1 = Math.max(0, Math.min(bins - 1, i0 + 1));
      const frac = fIdx - i0;
      const raw = drift[i0] * (1 - frac) + drift[i1] * frac;
      const taper = Math.max(0, Math.min(1, (Math.min(xPos, ridgeW - 1 - xPos) - edgeMargin) / 22));
      return raw * taper;
    };

    if (!this._driftGrad || this._driftGradIsLight !== isLight || this._driftGradCtx !== ctx) {
      const g = ctx.createLinearGradient(0, ridgeY - 12 - 2.4, 0, ridgeY + 3);
      g.addColorStop(0, pal.driftTopRgba);
      g.addColorStop(1, pal.driftBottomRgba);
      this._driftGrad = g;
      this._driftGradIsLight = isLight;
      this._driftGradCtx = ctx;
    }
    const grad = this._driftGrad;

    ctx.beginPath();
    ctx.moveTo(ridgeX + edgeMargin, ridgeY + cornerDropAt(edgeMargin) + 0.6);
    for (let x = edgeMargin; x < ridgeW - edgeMargin; x++) {
      ctx.lineTo(ridgeX + x, ridgeY + cornerDropAt(x) - driftAt(x));
    }
    for (let x = ridgeW - edgeMargin - 1; x >= edgeMargin; x--) {
      ctx.lineTo(ridgeX + x, ridgeY + cornerDropAt(x) + 0.6);
    }
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();
    if (pal.driftStrokeRgba) {
      ctx.strokeStyle = pal.driftStrokeRgba;
      ctx.lineWidth = 0.75;
      ctx.stroke();
    }
  }

  _bindEvents() {
    /* Menu trigger buttons */
    this.rootEl.querySelectorAll("[data-menu-target]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const target = btn.dataset.menuTarget;
        this.toggleMenu(target === this.openMenuId ? null : target);
      });
    });

    /* Close menus on outside click or Escape */
    document.addEventListener("click", (ev) => {
      if (this.openMenuId && !this.rootEl.contains(ev.target)) {
        this.toggleMenu(null);
      }
    });
    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape" && this.openMenuId) {
        this.toggleMenu(null);
      }
    });

    /* Pause C snow engine on tab hide or modal open (zero idle timers) */
    const onPauseSync = (ev) => {
      const paused = Boolean(document.hidden || (ev && ev.detail && ev.detail.paused) || isAmbientModalBlocking());
      if (this.wasm) {
        this.wasm.csg_composer_snow_set_idle(paused ? 1 : 0);
      }
      if (paused) {
        this._stopSnowLoop();
      } else if (this.snowEnabled) {
        this._startSnowLoop();
      }
    };
    document.addEventListener("visibilitychange", onPauseSync);
    window.addEventListener("csg:ambient-pause-changed", onPauseSync);

    /* Adaptive ResizeObserver for snow ridge + frost canvas (skip no-op callbacks to avoid layout shift) */
    if (typeof ResizeObserver === "function") {
      const target = this.rootEl?.querySelector("#csg-composer-card") || this.snowOverlay;
      if (target) {
        this._lastObservedW = 0;
        this._lastObservedH = 0;
        this._resizeObserver = new ResizeObserver((entries) => {
          const entry = entries && entries[0];
          const nextW = entry ? Math.round(entry.contentRect.width) : target.clientWidth;
          const nextH = entry ? Math.round(entry.contentRect.height) : target.clientHeight;
          if (nextW <= 0 || (nextW === this._lastObservedW && nextH === this._lastObservedH)) return;
          this._lastObservedW = nextW;
          this._lastObservedH = nextH;
          this._syncSnowCanvasDpr(nextW, nextH);
          if (this.snowEnabled && this.wasm) this._renderSnowFromC(performance.now() * 0.001);
        });
        this._resizeObserver.observe(target);
      }
    }

    /* Snow dismiss button + ridge hover reveal + persisted preference */
    const snowDrift = this.rootEl.querySelector("#csg-composer-snow-drift");
    if (snowDrift && this.snowDismissBtn) {
      snowDrift.addEventListener("mouseenter", () => {
        this.rootEl.dataset.ridgeHover = "true";
      });
      snowDrift.addEventListener("mouseleave", () => {
        delete this.rootEl.dataset.ridgeHover;
      });
    }
    if (this.snowDismissBtn) {
      this.snowDismissBtn.addEventListener("click", () => {
        this.setSnowEnabled(false);
        try { localStorage.setItem("csg.seasonal.snow", "0"); } catch {}
      });
    }

    /* Click anywhere inside composer card focuses input cleanly */
    const cardEl = this.rootEl.querySelector("#csg-composer-card");
    if (cardEl && this.inputEl) {
      cardEl.addEventListener("click", (ev) => {
        if (ev.target.closest("button, a, input, textarea, select, [tabindex], [role='button'], [role='menuitem'], [role='tab'], [role='switch'], [role='checkbox'], [role='option'], [role='menu'], [role='listbox']")) return;
        this.inputEl.focus();
      });
    }

    /* Message input: auto-grow, Enter/Shift+Enter, Up/Down history, paste & drop */
    if (this.inputEl) {
      this.inputEl.addEventListener("input", () => {
        this.historyIndex = -1;
        this._syncInputState();
      });
      this.inputEl.addEventListener("keydown", (ev) => {
        const pal = window.csgComposerPalette;
        if (pal && pal.mode && pal.popoverEl && !pal.popoverEl.hidden) return;
        if (ev.key === "Enter" && !ev.shiftKey) {
          ev.preventDefault();
          this.submit();
        } else if (ev.key === "ArrowUp" && this.history.length > 0) {
          const cur = this.inputEl.textContent || "";
          if (cur.length === 0 || this.historyIndex >= 0) {
            ev.preventDefault();
            if (this.historyIndex === -1) this.historyDraft = cur;
            this.historyIndex = Math.min(this.historyIndex + 1, this.history.length - 1);
            this.inputEl.textContent = this.history[this.history.length - 1 - this.historyIndex];
            this._syncInputState();
          }
        } else if (ev.key === "ArrowDown" && this.historyIndex >= 0) {
          ev.preventDefault();
          this.historyIndex -= 1;
          this.inputEl.textContent = this.historyIndex < 0
            ? this.historyDraft
            : this.history[this.history.length - 1 - this.historyIndex];
          this._syncInputState();
        }
      });
      this.inputEl.addEventListener("paste", (ev) => {
        const items = ev.clipboardData?.items;
        if (!items) return;
        for (const item of items) {
          if (item.kind === "file") {
            const file = item.getAsFile();
            if (file) {
              ev.preventDefault();
              this.addFileAttachment(file);
            }
          }
        }
      });
    }

    this.rootEl.addEventListener("dragover", (ev) => {
      if (ev.dataTransfer?.types?.includes("Files")) ev.preventDefault();
    });
    this.rootEl.addEventListener("drop", (ev) => {
      const files = ev.dataTransfer?.files;
      if (!files || files.length === 0) return;
      ev.preventDefault();
      for (const file of files) {
        this.addFileAttachment(file);
      }
    });

    if (this.micBtn) {
      this.micBtn.addEventListener("click", () => {
        const next = this.micBtn.dataset.recording !== "true";
        this.micBtn.dataset.recording = String(next);
        this.micBtn.setAttribute("aria-pressed", String(next));
        const html = document.documentElement;
        if (html) {
          if (next) html.setAttribute("data-agy-voice", "recording");
          else if (html.getAttribute("data-agy-voice") === "recording") html.removeAttribute("data-agy-voice");
        }
      });
    }

    if (this.sendBtn) {
      this.sendBtn.addEventListener("click", () => {
        if (this.streaming) {
          this.stopStreaming();
        } else if (this.sendBtn.dataset.mode === "voice-live") {
          window.dispatchEvent(new CustomEvent("csg:voice-live-toggle", { detail: { source: "composer_footer" } }));
        } else {
          this.submit();
        }
      });
    }

    /* File & folder attachment pickers (main.js:7640 chat-composer-folder-input) */
    if (this.fileInput) {
      this.fileInput.addEventListener("change", () => {
        for (const file of this.fileInput.files || []) {
          this.addAttachment("file", file.name);
        }
        this.fileInput.value = "";
      });
    }
    if (this.folderInput) {
      this.folderInput.addEventListener("change", () => {
        const seen = new Set();
        for (const file of this.folderInput.files || []) {
          const rel = file.webkitRelativePath || file.name;
          const top = rel.includes("/") ? `${rel.split("/")[0]}/` : rel;
          if (!seen.has(top)) {
            seen.add(top);
            this.addAttachment("folder", top);
          }
        }
        this.folderInput.value = "";
      });
    }

    /* Add Context menu actions */
    const plusMenu = this.rootEl.querySelector('[data-composer-menu="composer_plus_menu"]');
    if (plusMenu) {
      plusMenu.addEventListener("click", (ev) => {
        const item = ev.target.closest("[data-context-action]");
        if (!item) return;
        const action = item.dataset.contextAction;
        dispatchComposerJs2Wasm(J2W_COMPOSER_NODE.addContextSelect, J2W_EV_CLICK, {
          action: String(action || ""),
          source: "composer_plus_menu"
        });
        this.toggleMenu(null);
        if (action === "files" && this.fileInput) {
          this.fileInput.click();
        } else if (action === "folder" && this.folderInput) {
          this.folderInput.click();
        } else if (action === "mentions") {
          this._insertText("@");
        } else if (action === "actions") {
          this._insertText("/");
        } else if (action === "browser") {
          this.addAttachment("browser", "Current Tab");
        }
      });
    }

    /* Model Picker selection */
    const modelMenu = this.rootEl.querySelector('[data-composer-menu="model_picker"]');
    if (modelMenu) {
      modelMenu.addEventListener("click", (ev) => {
        const usageBtn = ev.target.closest("[data-model-action='view_usage']");
        if (usageBtn) {
          this.toggleMenu(null);
          if (this.onViewUsage) {
            this.onViewUsage();
          } else if (typeof window !== "undefined" && typeof window.csgToggleUsagePopover === "function") {
            window.csgToggleUsagePopover();
          } else if (typeof window !== "undefined" && typeof window.CSGProfileDropdown?.toggleUsage === "function") {
            window.CSGProfileDropdown.toggleUsage();
          } else {
            window.dispatchEvent(new CustomEvent("csg:open-settings", { detail: { tab: "usage" } }));
          }
          return;
        }
        const item = ev.target.closest("[data-model-name]");
        if (!item) return;
        const name = item.dataset.modelName || "";
        const rawSub = item.dataset.modelSub || "";
        const norm = normalizeModelRecord({
          label: rawSub ? `${name} ${rawSub}` : name,
          sub: rawSub,
          id: item.dataset.modelId || ""
        });
        const primaryText = norm ? norm.primary : name;
        const subText = norm ? norm.sub : rawSub;
        const fullText = norm ? norm.full : `${primaryText} ${subText}`.trim();
        modelMenu.querySelectorAll("[role='menuitemradio']").forEach((el) => {
          const checked = el === item;
          el.setAttribute("aria-checked", String(checked));
          const chk = el.querySelector(".csg-check");
          if (chk) chk.textContent = checked ? "\u2713" : "";
        });
        const btn = this.rootEl.querySelector("#csg-composer-model-btn");
        const lbl = this.rootEl.querySelector("#csg-composer-model-label");
        const chipIcon = this.rootEl.querySelector("#csg-composer-model-icon");
        const rowIcon = item.querySelector(".csg-family-icon");
        if (chipIcon && rowIcon) {
          const clone = rowIcon.cloneNode(true);
          clone.id = "csg-composer-model-icon";
          clone.setAttribute("data-role", "model-selector-icon");
          clone.setAttribute("data-model-family", item.dataset.modelFamily || "gemini");
          chipIcon.replaceWith(clone);
        }
        if (lbl) {
          lbl.textContent = subText ? `${primaryText} ` : primaryText;
          if (subText) {
            const span = document.createElement("span");
            span.id = "csg-composer-model-sublabel";
            span.className = "opacity-70";
            span.textContent = subText;
            lbl.appendChild(span);
          }
        }
        if (btn) {
          btn.setAttribute("aria-label", `Select model, current: ${fullText}`.trim());
          btn.setAttribute("data-model-selected", "true");
          btn.setAttribute("data-model-label", fullText);
        }
        dispatchComposerJs2Wasm(J2W_COMPOSER_NODE.modelSelect, J2W_EV_CLICK, {
          action: "model_select",
          id: item.dataset.modelId || "",
          label: fullText
        });
        this.toggleMenu(null);
      });
    }

    /* Execution Mode selection */
    const modeMenu = this.rootEl.querySelector('[data-composer-menu="execution_mode_menu"]');
    if (modeMenu) {
      modeMenu.addEventListener("click", (ev) => {
        const item = ev.target.closest("[data-mode-value]");
        if (!item) return;
        const val = item.dataset.modeValue;
        if (window.csgPermissionController) {
          window.csgPermissionController.setMode(val, { persist: true, notify: true });
        } else {
          modeMenu.querySelectorAll("[role='menuitemradio']").forEach((el) => {
            const checked = el === item;
            el.setAttribute("aria-checked", String(checked));
            const chk = el.querySelector(".csg-check");
            if (chk) chk.textContent = checked ? "\u2713" : "";
          });
          const lbl = this.rootEl.querySelector("#csg-composer-mode-label");
          const btn = this.rootEl.querySelector("#csg-composer-mode-btn");
          if (lbl) lbl.textContent = val;
          if (btn) btn.setAttribute("aria-label", `Agent permissions preset selector, current: ${val}`);
          dispatchComposerJs2Wasm(J2W_COMPOSER_NODE.permissionMode, J2W_EV_CLICK, {
            action: "permission_mode",
            mode: val
          });
        }
        this.toggleMenu(null);
      });
    }

    /* Workspace Picker selection + live search */
    const wsMenu = this.rootEl.querySelector('[data-composer-menu="workspace_picker"]');
    const wsSearch = this.rootEl.querySelector('[data-role="csg-workspace-search"]');
    if (wsSearch && wsMenu) {
      wsSearch.addEventListener("input", () => {
        const q = wsSearch.value.trim().toLowerCase();
        wsMenu.querySelectorAll('[data-role="csg-workspace-list"] [data-workspace]').forEach((el) => {
          el.hidden = q.length > 0 && !el.dataset.workspace.toLowerCase().includes(q);
        });
      });
    }
    if (wsMenu) {
      wsMenu.addEventListener("click", (ev) => {
        const item = ev.target.closest("[data-workspace]");
        if (!item) return;
        const ws = item.dataset.workspace;
        wsMenu.querySelectorAll("[role='menuitemradio']").forEach((el) => {
          const checked = el === item;
          el.setAttribute("aria-checked", String(checked));
          const chk = el.querySelector(".csg-check");
          if (chk) chk.textContent = checked ? "\u2713" : "";
        });
        const lbl = this.rootEl.querySelector("#csg-composer-workspace-label");
        const btn = this.rootEl.querySelector("#csg-composer-workspace-btn");
        if (lbl) lbl.textContent = ws;
        if (btn) btn.setAttribute("aria-label", `Select project, current: ${ws}`);
        this.toggleMenu(null);
      });
    }
  }

  toggleMenu(menuId) {
    this.openMenuId = menuId;
    this.rootEl.querySelectorAll(".csg-composer-menu").forEach((menu) => {
      menu.hidden = menu.dataset.composerMenu !== menuId;
    });
    this.rootEl.querySelectorAll("[data-menu-target]").forEach((btn) => {
      btn.setAttribute("aria-expanded", String(btn.dataset.menuTarget === menuId));
    });
  }

  addAttachment(kind, name, previewUrl = "") {
    const id = `${kind}:${name}:${Date.now()}:${this.attachments.length}`;
    this.attachments.push({ id, kind, name, previewUrl });
    this._renderAttachments();
    this._syncInputState();
    return id;
  }

  addFileAttachment(file) {
    if (!file) return null;
    const isImg = Boolean(file.type && file.type.startsWith("image/"));
    const previewUrl = isImg && typeof URL !== "undefined" && typeof URL.createObjectURL === "function"
      ? URL.createObjectURL(file)
      : "";
    return this.addAttachment(isImg ? "image" : "file", file.name || "pasted-image.png", previewUrl);
  }

  removeAttachment(id) {
    const target = this.attachments.find((x) => x.id === id);
    if (target) revokeBlobUrl(target.previewUrl);
    this.attachments = this.attachments.filter((x) => x.id !== id);
    this._renderAttachments();
    this._syncInputState();
  }

  clearAttachments() {
    for (const att of this.attachments) {
      revokeBlobUrl(att.previewUrl);
    }
    this.attachments = [];
    this._renderAttachments();
    this._syncInputState();
  }

  _renderAttachments() {
    if (!this.attachmentsEl) return;
    this.attachmentsEl.textContent = "";
    const SVG_NS = "http://www.w3.org/2000/svg";
    const mkCloseSvg = () => {
      const svg = document.createElementNS(SVG_NS, "svg");
      svg.setAttribute("width", "10");
      svg.setAttribute("height", "10");
      svg.setAttribute("viewBox", "0 -960 960 960");
      svg.setAttribute("fill", "currentColor");
      svg.setAttribute("aria-hidden", "true");
      const p = document.createElementNS(SVG_NS, "path");
      p.setAttribute("d", "M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z");
      svg.appendChild(p);
      return svg;
    };
    for (const att of this.attachments) {
      if (att.previewUrl) {
        /* Verbatim 1:1 square 36x36 image thumbnail: no filename text, no pill container, 14x14 corner close button */
        const wrap = document.createElement("div");
        wrap.className = "csg-att-image-thumb relative inline-block w-9 h-9 rounded-[6px] shrink-0";
        const img = document.createElement("img");
        img.src = att.previewUrl;
        img.alt = att.name;
        img.draggable = false;
        img.className = "block w-full h-full object-cover rounded-[6px]";
        const rm = document.createElement("button");
        rm.type = "button";
        rm.className = "csg-att-image-close absolute -top-1 -right-1 inline-flex h-3.5 w-3.5 cursor-pointer items-center justify-center rounded-full border border-border bg-background/90 text-foreground shadow-sm hover:bg-background";
        rm.setAttribute("aria-label", `Remove ${att.name}`);
        rm.appendChild(mkCloseSvg());
        rm.addEventListener("click", () => {
          this.removeAttachment(att.id);
        });
        wrap.append(img, rm);
        this.attachmentsEl.appendChild(wrap);
        continue;
      }
      /* Non-image file chip (verbatim qTb attachment chip from parity/reverse/bundles/main.js:7645-7653) */
      const chip = document.createElement("div");
      chip.className = "relative inline-flex h-8 max-w-[180px] items-center gap-1.5 rounded-md border border-border bg-muted px-2 text-xs font-medium text-muted-foreground";
      const label = document.createElement("span");
      label.className = "truncate";
      label.textContent = att.name;
      const rm = document.createElement("button");
      rm.type = "button";
      rm.className = "inline-flex cursor-pointer items-center justify-center rounded-full border border-border bg-background/70 p-0.5 text-foreground shadow-sm backdrop-blur-sm hover:bg-background";
      rm.setAttribute("aria-label", `Remove ${att.name}`);
      rm.appendChild(mkCloseSvg());
      rm.addEventListener("click", () => {
        this.removeAttachment(att.id);
      });
      chip.append(label, rm);
      this.attachmentsEl.appendChild(chip);
    }
  }

  setStreaming(active) {
    this.streaming = Boolean(active);
    if (this.sendBtn) {
      this.sendBtn.dataset.streaming = this.streaming ? "true" : "false";
      this.sendBtn.setAttribute("aria-label", this.streaming ? "Stop" : "Send message");
      const ns = "http://www.w3.org/2000/svg";
      const svg = document.createElementNS(ns, "svg");
      svg.setAttribute("xmlns", ns);
      svg.setAttribute("fill", "currentColor");
      svg.setAttribute("aria-hidden", "true");
      if (this.streaming) {
        svg.setAttribute("width", "14");
        svg.setAttribute("height", "14");
        svg.setAttribute("viewBox", "0 0 16 16");
        const rect = document.createElementNS(ns, "rect");
        rect.setAttribute("x", "3");
        rect.setAttribute("y", "3");
        rect.setAttribute("width", "10");
        rect.setAttribute("height", "10");
        rect.setAttribute("rx", "2");
        svg.appendChild(rect);
      } else {
        svg.setAttribute("width", "16");
        svg.setAttribute("height", "16");
        svg.setAttribute("viewBox", "0 -960 960 960");
        svg.setAttribute("class", "w-4 h-4");
        const path = document.createElementNS(ns, "path");
        path.setAttribute("d", "M665.08-450H180v-60H665.08L437.23-737.85L480-780L780-480L480-180l-42.77-42.15L665.08-450Z");
        svg.appendChild(path);
      }
      this.sendBtn.replaceChildren(svg);
    }
    this._syncInputState();
  }

  stopStreaming() {
    this.setStreaming(false);
    window.dispatchEvent(new CustomEvent("csg:composer:stop"));
  }

  _insertText(str) {
    if (!this.inputEl) return;
    this.inputEl.focus();
    this.inputEl.textContent = (this.inputEl.textContent || "") + str;
    this._syncInputState();
  }

  _syncInputState() {
    if (this.inputEl && typeof this.inputEl.value !== "string") {
      const hasChip = Boolean(this.inputEl.querySelector && this.inputEl.querySelector("[data-slash-chip], [data-mention-chip], [data-csg-chip]"));
      const rawText = (this.inputEl.textContent || "").replace(/\u200B/g, "");
      if (!hasChip && rawText === "") {
        if (this.inputEl.innerHTML !== "") this.inputEl.innerHTML = "";
        this.inputEl.setAttribute("data-empty", "1");
      } else {
        this.inputEl.removeAttribute("data-empty");
      }
    }
    const text = (this.inputEl?.textContent || "").trim();
    const len = text.length;
    if (this.wasm && this.snowEnabled && typeof this.wasm.csg_composer_snow_puff === "function") {
      const now = performance.now();
      if (len === 0 && this.lastTextLen >= 2) {
        this.wasm.csg_composer_snow_puff(22, 0.04);
      } else if (len > 0 && len !== this.lastTextLen && now - this.lastPuffTs > 90) {
        this.lastPuffTs = now;
        this.wasm.csg_composer_snow_puff(5, 0.74);
      }
    }
    this.lastTextLen = len;
    const hasContent = len > 0 || this.attachments.length > 0;
    if (this.placeholderEl) {
      this.placeholderEl.dataset.hidden = len > 0 ? "true" : "false";
    }
    if (this.sendBtn) {
      syncComposerSendOrVoiceLiveButton(this.sendBtn, { hasContent, streaming: this.streaming });
    }
  }

  submit() {
    const text = serializeComposerPrompt(this.inputEl).trim();
    if (!text && this.attachments.length === 0) return;
    if (this.streaming && window.csgComposerPalette && window.csgComposerPalette.getQueueBehavior() === "queue") {
      window.csgComposerPalette.enqueueMessage(text);
      if (this.inputEl) this.inputEl.textContent = "";
      this._syncInputState();
      return;
    }
    if (text) {
      this.history.push(text);
      if (this.history.length > 50) this.history.shift();
      this.historyIndex = -1;
      this.historyDraft = "";
    }
    const permissionMode = window.csgPermissionController
      ? window.csgPermissionController.getMode()
      : (this.rootEl.querySelector("#csg-composer-mode-label")?.textContent || "Turbo");
    const payload = {
      text,
      attachments: this.attachments.slice(),
      workspace: this.rootEl.querySelector("#csg-composer-workspace-label")?.textContent || "",
      model: this.rootEl.querySelector("#csg-composer-model-label")?.textContent?.trim() || "",
      mode: permissionMode,
      permissionMode
    };
    if (this.inputEl) this.inputEl.textContent = "";
    this.clearAttachments();
    dispatchComposerJs2Wasm(J2W_COMPOSER_NODE.draftSubmit, J2W_EV_SUBMIT, {
      action: "draft_submit",
      len: text.length,
      attachments: payload.attachments.length,
      model: payload.model,
      mode: payload.mode
    });
    if (this.onSubmit) this.onSubmit(payload);
  }
}

/* ============================================================================
 * Wave 19e: Slash Command (/), @ Mentions, Queued Messages & Error Banners
 * Zero hardcoded project/conversation rows; hydrates from live /api/* endpoints.
 * ============================================================================ */

export const BUILTIN_SLASH_COMMANDS = Object.freeze([
  { name: "/btw", icon: "cmd_btw", description: "Ask a quick side question without interrupting" },
  { name: "/goal", icon: "cmd_goal", description: "Start or update a long-running goal" },
  { name: "/compact", icon: "cmd_compact", description: "Compact conversation context" },
  { name: "/schedule", icon: "cmd_schedule", description: "Schedule an automated task" },
  { name: "/browser", icon: "cmd_browser", description: "Open or control the integrated browser" },
  { name: "/plan", icon: "cmd_plan", description: "Draft an implementation plan before editing" },
  { name: "/grill-me", icon: "cmd_grill", description: "Stress-test a plan or design with focused questions" },
  { name: "/teamwork", icon: "cmd_teamwork", description: "Coordinate parallel agents on a task" },
  { name: "/learn", icon: "cmd_learn", description: "Inspect and summarize a codebase or concept" },
  { name: "/boost", icon: "cmd_boost", description: "Increase reasoning effort for this turn" },
  { name: "/swarm", icon: "cmd_swarm", description: "Launch or manage a native agent swarm" },
  { name: "/theme", icon: "cmd_theme", description: "Switch theme or wallpaper" },
  { name: "/plugin", icon: "cmd_plugin", description: "Manage installed plugins and MCP servers" },
  { name: "/automation", icon: "cmd_automation", description: "Create or inspect recurring automations" }
]);

export const COMPOSER_ERROR_STRINGS = Object.freeze({
  somethingWrong: "Something went wrong",
  retry: "Retry",
  reconnect: "Reconnect",
  dismiss: "Dismiss",
  queuedMessages: "Queued Messages",
  queuedMessagesRegion: "Queued messages",
  queuedMessagesStatus: "Sends after agent finishes working",
  queueMessage: "Queue message",
  collapseQueued: "Collapse queued messages",
  expandQueued: "Expand queued messages",
  sendNow: "Send Now",
  sendAll: "Send all",
  moveUp: "Move Up",
  moveDown: "Move Down",
  edit: "Edit",
  remove: "Delete"
});

/* Verbatim Antigravity WI button class presets from parity/reverse/bundles/main.js:6270-6272 */
const AGY_BTN_PRIMARY_SM =
  "agy-button agy-button-sm inline-flex items-center justify-center font-medium transition-colors select-none outline-none cursor-pointer disabled:opacity-50 bg-primary text-primary-foreground hover:opacity-90 shadow-sm border-none h-7 text-base rounded-md gap-1.5 px-2.5";
const AGY_BTN_GHOST_ICON_SM =
  "agy-button agy-button-icon-sm inline-flex items-center justify-center font-medium transition-colors select-none outline-none cursor-pointer disabled:opacity-50 bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary h-5 w-5 shrink-0 rounded-md";
const AGY_BTN_SECONDARY_XS =
  "agy-button agy-button-xs inline-flex items-center justify-center font-medium transition-colors select-none outline-none cursor-pointer disabled:opacity-50 bg-secondary text-secondary-foreground hover:text-foreground border-none h-6 text-sm rounded-md gap-1 px-2";

/* Verbatim T_b + R_b slash/mention popover presets from parity/reverse/bundles/main.js:4853500-4858300 */
const AGY_TYPEAHEAD_MENU_CLASS =
  "bg-card border border-border rounded-xl shadow-lg overflow-hidden outline-none";
const AGY_TYPEAHEAD_SCROLL_CLASS = "max-h-[200px] overflow-y-auto w-full py-1";
const AGY_TYPEAHEAD_ROW_BASE = "flex w-full h-7 px-2.5 items-center gap-2 cursor-pointer text-foreground rounded-md border-0 outline-none";
/* Verbatim Material Symbols paths (distinct per built-in slash command; no <> brackets) */
const AGY_TYPEAHEAD_ICON_PATHS = Object.freeze({
  slash: "M160-160q-33 0-56.5-23.5T80-240v-480q0-33 23.5-56.5T160-800h640q33 0 56.5 23.5T880-720v480q0 33-23.5 56.5T800-160H160Zm0-80h640v-480H160v480Zm120-80h80v-160h-80v160Zm160 0h240v-80H440v80Zm0-160h240v-80H440v80Zm-160 0h80v-80h-80v80Z",
  cmd_btw: "M240-400h480v-80H240v80Zm0-120h480v-80H240v80Zm0-120h480v-80H240v80ZM880-80 720-240H160q-33 0-56.5-23.5T80-320v-480q0-33 23.5-56.5T160-880h640q33 0 56.5 23.5T880-800v720Z",
  cmd_goal: "M200-120v-680h360l16 80h224v400H520l-16-80H280v280h-80Z",
  cmd_compact: "M160-440v-80h640v80H160Zm280-160L320-720l56-56 64 64v-168h80v168l64-64 56 56-120 120H440Zm0 480v-168l-64 64-56-56 120-120h80l120 120-56 56-64-64v168h-80Z",
  cmd_schedule: "M480-80q-83 0-156-31.5T197-197q-54-54-85.5-127T80-480q0-83 31.5-156T197-763q54-54 127-85.5T480-880q83 0 156 31.5T763-763q54 54 85.5 127T880-480q0 83-31.5 156T763-197q-54 54-127 85.5T480-80Zm0-80q134 0 227-93t93-227q0-134-93-227t-227-93q-134 0-227 93t-93 227q0 134 93 227t227 93Zm112-168 56-56-128-128v-188h-80v220l152 152Z",
  cmd_browser: "M480-80q-83 0-156-31.5T197-197q-54-54-85.5-127T80-480q0-83 31.5-156T197-763q54-54 127-85.5T480-880q83 0 156 31.5T763-763q54 54 85.5 127T880-480q0 83-31.5 156T763-197q-54 54-127 85.5T480-80Zm-40-82v-78q-33 0-56.5-23.5T360-320v-40L168-552q-3 18-5.5 36t-2.5 36q0 121 79.5 212T440-162Z",
  cmd_plan: "M222-200 80-342l56-56 85 85 170-170 56 57-225 226Zm0-320L80-662l56-56 85 85 170-170 56 57-225 226Zm298 240v-80h360v80H520Zm0-320v-80h360v80H520Z",
  cmd_grill: "M478-240q21 0 35.5-14.5T528-290q0-21-14.5-35.5T478-340q-21 0-35.5 14.5T428-290q0 21 14.5 35.5T478-240Zm-36-154h74q0-33 7.5-52t42.5-52q26-26 41-49.5t15-56.5q0-56-41-86t-97-30q-57 0-92.5 30T342-618l66 26q5-18 22.5-39t53.5-21q32 0 48 17.5t16 38.5q0 20-12 37.5T506-526q-44 39-54 59t-10 73Z",
  cmd_teamwork: "M40-160v-112q0-34 17.5-62.5T104-378q62-31 126-46.5T360-440q66 0 130 15.5T616-378q29 15 46.5 43.5T680-272v112H40Zm720 0v-120q0-44-24.5-84.5T666-434q51 6 96 20.5t84 35.5q36 20 55 44.5t19 53.5v120H760ZM360-480q-66 0-113-47t-47-113q0-66 47-113t113-47q66 0 113 47t47 113q0 66-47 113t-113 47Z",
  cmd_learn: "M480-120 200-272v-240L40-600l440-240 440 240v320h-80v-276l-80 44v240L480-120Z",
  cmd_boost: "m280-80 160-300-320-40 480-460h80L520-580l320 40L360-80h-80Z",
  cmd_swarm: "M480-400q-33 0-56.5-23.5T400-480q0-33 23.5-56.5T480-560q33 0 56.5 23.5T560-480q0 33-23.5 56.5T480-400ZM160-640q-33 0-56.5-23.5T80-720q0-33 23.5-56.5T160-800q33 0 56.5 23.5T240-720q0 33-23.5 56.5T160-640Zm640 0q-33 0-56.5-23.5T720-720q0-33 23.5-56.5T800-800q33 0 56.5 23.5T880-720q0 33-23.5 56.5T800-640ZM160-160q-33 0-56.5-23.5T80-240q0-33 23.5-56.5T160-320q33 0 56.5 23.5T240-240q0 33-23.5 56.5T160-160Zm640 0q-33 0-56.5-23.5T720-240q0-33 23.5-56.5T800-320q33 0 56.5 23.5T880-240q0 33-23.5 56.5T800-160Z",
  cmd_theme: "M480-80q-82 0-155-31.5t-127.5-86Q143-252 111.5-325T80-480q0-83 32.5-156t88-127Q256-817 330-848.5T488-880q80 0 151 27.5t124.5 76q53.5 48.5 85 115T880-518q0 115-70 176.5T640-280h-74q-9 0-12.5 5t-3.5 11q0 12 15 34.5t15 51.5q0 50-27.5 74T480-80Z",
  cmd_plugin: "M360-120H200q-33 0-56.5-23.5T120-200v-160q50 0 85-35t35-85q0-50-35-85t-85-35v-160q0-33 23.5-56.5T200-840h160q0-50 35-85t85-35q50 0 85 35t35 85h160q33 0 56.5 23.5T840-760v160q50 0 85 35t35 85q0 50-35 85t-85 35v160q0 33-23.5 56.5T760-120H600q0-50-35-85t-85-35q-50 0-85 35t-35 85Z",
  cmd_automation: "m354-287 126-76 126 77-33-144 111-96-146-13-58-136-58 135-146 13 111 97-33 143ZM233-120l65-281L80-590l288-25 112-265 112 265 288 25-218 189 65 281-247-149-247 149Z",
  file: "M240-80q-33 0-56.5-23.5T160-160v-640q0-33 23.5-56.5T240-880h320l240 240v480q0 33-23.5 56.5T720-80H240Zm280-520v-200H240v640h480v-440H520Z",
  folder: "M172.31-180Q142-180 121-201t-21-51.31V-707.69Q100-738 121-759t51.31-21H362q14.46,0 27.81,5.62T413-758.92L471.92-700H787.69Q818-700 839-679t21,51.31v375.38Q860-222 839-201t-51.31,21H172.31Zm0-60H787.69q5.39,0 8.85-3.46t3.46-8.85V-627.69q0-5.39-3.46-8.85T787.69-640H447.38l-76.54-76.54q-1.92-1.92-4.04-2.69T362.38-720H172.31q-5.39,0-8.85,3.46T160-707.69v455.38q0,5.39 3.46,8.85t8.85,3.46Z",
  project: "M172.31-180Q142-180 121-201t-21-51.31V-707.69Q100-738 121-759t51.31-21H362q14.46,0 27.81,5.62T413-758.92L471.92-700H787.69Q818-700 839-679t21,51.31v375.38Q860-222 839-201t-51.31,21H172.31Zm0-60H787.69q5.39,0 8.85-3.46t3.46-8.85V-627.69q0-5.39-3.46-8.85T787.69-640H447.38l-76.54-76.54q-1.92-1.92-4.04-2.69T362.38-720H172.31q-5.39,0-8.85,3.46T160-707.69v455.38q0,5.39 3.46,8.85t8.85,3.46Z",
  symbol: "M320-160q-33 0-56.5-23.5T240-240v-120q0-33-23.5-56.5T160-440v-80q33 0 56.5-23.5T240-600v-120q0-33 23.5-56.5T320-800h80v80h-80v160q0 28-11 52t-31 40q20 16 31 40t11 52v160h80v80h-80Zm240 0v-80h80v-160q0-28 11-52t31-40q-20-16-31-40t-11-52v-160h-80v-80h80q33 0 56.5 23.5T720-720v120q0 33 23.5 56.5T800-520v80q-33 0-56.5 23.5T720-360v120q0 33-23.5 56.5T640-160h-80Z",
  url: "M440-280H280q-83 0-141.5-58.5T80-480q0-83 58.5-141.5T280-680h160v80H280q-50 0-85 35t-35 85q0 50 35 85t85 35h160v80ZM320-440v-80h320v80H320Zm200 160v-80h160q50 0 85-35t35-85q0-50-35-85t-85-35H520v-80h160q83 0 141.5 58.5T880-480q0 83-58.5 141.5T680-280H520Z",
  conversation: "M240-400h480v-80H240v80Zm0-120h480v-80H240v80Zm0-120h480v-80H240v80ZM880-80 720-240H160q-33 0-56.5-23.5T80-320v-480q0-33 23.5-56.5T160-880h640q33 0 56.5 23.5T880-800v720Z",
  skill: "M480-80 120-280v-400l360-200 360 200v400L480-80Zm0-92 260-144v-288L480-748 220-604v288l260 144Z",
  agent: "M480-480q-66 0-113-47t-47-113q0-66 47-113t113-47q66 0 113 47t47 113q0 66-47 113t-113 47ZM160-160v-112q0-34 17.5-62.5T224-378q62-31 126-46.5T480-440q66 0 130 15.5T736-378q29 15 46.5 43.5T800-272v112H160Z",
  mcp: "M480-120q-150 0-255-105T120-480q0-150 105-255t255-105q150 0 255 105t105 255q0 150-105 255T480-120Zm0-80q116 0 198-82t82-198q0-116-82-198t-198-82q-116 0-198 82t-82 198q0 116 82 198t198 82Z",
  error: "M480-280q17 0 28.5-11.5T520-320q0-17-11.5-28.5T480-360q-17 0-28.5 11.5T440-320q0 17 11.5 28.5T480-280Zm-40-160h80v-240h-80v240Zm40 360q-83 0-156-31.5T197-197q-54-54-85.5-127T80-480q0-83 31.5-156T197-763q54-54 127-85.5T480-880q83 0 156 31.5T763-763q54 54 85.5 127T880-480q0 83-31.5 156T763-197q-54 54-127 85.5T480-80Zm0-80q134 0 227-93t93-227q0-134-93-227t-227-93q-134 0-227 93t-93 227q0 134 93 227t227 93Z"
});

function createTypeaheadIconSvg(kind) {
  const pathD = AGY_TYPEAHEAD_ICON_PATHS[kind] || AGY_TYPEAHEAD_ICON_PATHS.slash;
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("width", "16");
  svg.setAttribute("height", "16");
  svg.setAttribute("viewBox", "0 -960 960 960");
  svg.setAttribute("fill", "currentColor");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", "w-4 h-4 shrink-0");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", pathD);
  svg.appendChild(path);
  return svg;
}

export class CsgComposerPalette {
  constructor(opts = {}) {
    this.inputEl = opts.inputEl || null;
    this.hostEl = opts.hostEl || null;
    this.apiBase = (opts.apiBase || "").replace(/\/+$/, "");
    this.mode = null; // "slash" | "mention" | null
    this.query = "";
    this.items = [];
    this.selectedIndex = 0;
    this.slashCommands = BUILTIN_SLASH_COMMANDS.slice();
    this.mentionCache = [];
    this._allMentionsCache = [];
    this._mentionReqSeq = 0;
    this._mentionsLoading = false;
    this.queuedMessages = [];
    this.queuedCollapsed = false;
    this.errorState = null;
    this.history = [];
    this.historyIndex = -1;
    this.historyDraft = "";
    this.attachments = [];
    this.streaming = false;
    this.abortController = null;
    this.popoverEl = null;
    this.queuedEl = null;
    this.errorEl = null;
    this._mounted = false;
    this._onRetry = opts.onRetry || null;
    this._onReconnect = opts.onReconnect || null;
    this._onSend = opts.onSend || null;
  }

  getPermissionMode() {
    if (typeof window !== "undefined" && window.csgPermissionController) {
      return window.csgPermissionController.getMode();
    }
    return readStoredPermissionMode();
  }

  setPermissionMode(mode, opts = {}) {
    if (typeof window !== "undefined" && window.csgPermissionController) {
      return window.csgPermissionController.setMode(mode, opts);
    }
    return normalizePermissionMode(mode);
  }

  getQueueBehavior() {
    try {
      const raw = localStorage.getItem("csg.settings.state.v1");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.queuedMessageBehavior) {
          return parsed.queuedMessageBehavior;
        }
      }
    } catch {}
    return "queue";
  }

  attach(inputEl, hostEl) {
    if (!inputEl) return this;
    this.inputEl = inputEl;
    this.hostEl = hostEl || inputEl.closest(".surface-composer, #agent-input-box") || inputEl.parentElement;
    if (!this.hostEl || this._mounted) return this;
    this._mounted = true;

    const outerComposer = this.hostEl.closest(".surface-composer") || this.hostEl;
    const cs = getComputedStyle(outerComposer);
    if (cs.position === "static") outerComposer.style.position = "relative";

    /* Verbatim Antigravity error card mounted OUTSIDE #agent-input-box so snow overlay is never disturbed */
    this.errorEl = document.createElement("div");
    this.errorEl.className = "rounded-lg border border-error/20 bg-error/10 p-3 text-sm text-error flex items-center justify-between gap-2 mb-2";
    this.errorEl.setAttribute("data-testid", "chat-composer-error");
    this.errorEl.setAttribute("role", "alert");
    this.errorEl.hidden = true;

    /* Verbatim w3 + Gfe card container from parity/reverse/bundles/main.js:20431,20948-20950 */
    this.queuedEl = document.createElement("div");
    this.queuedEl.className = "flex flex-col p-2.5 pl-3 rounded-2xl border border-border bg-card shadow-md overflow-hidden gap-0.5 mb-2";
    this.queuedEl.setAttribute("data-testid", "queued-messages-card");
    this.queuedEl.setAttribute("role", "region");
    this.queuedEl.setAttribute("aria-label", COMPOSER_ERROR_STRINGS.queuedMessagesRegion);
    this.queuedEl.hidden = true;

    /* Verbatim T_b slash & @ mention popover anchored strictly ABOVE outer composer (above snow ridge) */
    this.popoverEl = document.createElement("div");
    this.popoverEl.className = AGY_TYPEAHEAD_MENU_CLASS;
    this.popoverEl.setAttribute("role", "listbox");
    this.popoverEl.setAttribute("aria-label", "Typeahead menu");
    this.popoverEl.setAttribute("data-side", "top");
    this.popoverEl.setAttribute("data-mention-menu", "");
    this.popoverEl.style.position = "absolute";
    this.popoverEl.style.bottom = "calc(100% + 6px)";
    this.popoverEl.style.left = "0";
    this.popoverEl.style.right = "0";
    this.popoverEl.style.zIndex = "2147482000";
    this.popoverEl.style.borderRadius = "12px";
    this.popoverEl.style.border = "1px solid var(--border)";
    this.popoverEl.style.background = "var(--popover, var(--agy-theme-card, var(--card, #131317)))";
    this.popoverEl.style.backdropFilter = "none";
    this.popoverEl.style.webkitBackdropFilter = "none";
    this.popoverEl.hidden = true;

    outerComposer.parentElement?.insertBefore(this.errorEl, outerComposer);
    outerComposer.parentElement?.insertBefore(this.queuedEl, outerComposer);
    outerComposer.appendChild(this.popoverEl);

    this.inputEl.addEventListener("input", () => {
      this.historyIndex = -1;
      this._autoGrow();
      this._onInput();
    });
    const syncEmpty = () => {
      if (!this.inputEl || typeof this.inputEl.value === "string") return;
      const hasChip = Boolean(this.inputEl.querySelector && this.inputEl.querySelector("[data-slash-chip], [data-mention-chip], [data-csg-chip]"));
      const rawText = (this.inputEl.textContent || "").replace(/[\u200B\r\n]/g, "");
      const brCount = this.inputEl.querySelectorAll ? this.inputEl.querySelectorAll("br").length : 0;
      const isEmpty = !hasChip && rawText === "" && brCount <= 1;
      if (isEmpty) {
        if (this.inputEl.innerHTML !== "") this.inputEl.innerHTML = "";
        this.inputEl.setAttribute("data-empty", "1");
      } else {
        this.inputEl.removeAttribute("data-empty");
      }
      if (!this._sendBtnEl || !this._sendBtnEl.isConnected) {
        this._sendBtnEl = this.hostEl?.querySelector('#csg-shell-send, #csg-composer-send-btn, [data-testid="send-button"], button[aria-label="Send message"], button[aria-label="Stop"]') || null;
      }
      if (this._sendBtnEl) {
        const hasShellAtt = Boolean(this.hostEl?.querySelector(".csg-composer-attachments .csg-composer-att-chip"));
        const hasContent = !isEmpty || this.attachments.length > 0 || hasShellAtt;
        syncComposerSendOrVoiceLiveButton(this._sendBtnEl, { hasContent, streaming: this.streaming });
      }
    };
    this._syncEmpty = syncEmpty;
    this.inputEl.addEventListener("keyup", syncEmpty);
    this.inputEl.addEventListener("cut", () => setTimeout(syncEmpty, 0));
    this.inputEl.addEventListener("blur", syncEmpty);
    this.inputEl.addEventListener("compositionend", syncEmpty);
    this.inputEl.addEventListener("keydown", (ev) => this._onKeyDown(ev), true);
    this.hostEl.addEventListener("click", (ev) => {
      if (ev.target.closest("button, a, input, textarea, select, [tabindex], [role='button'], [role='menuitem'], [role='tab'], [role='switch'], [role='checkbox'], [role='option'], [role='menu'], [role='listbox']")) return;
      if (this.inputEl) this.inputEl.focus();
    });
    this.inputEl.addEventListener("paste", (ev) => {
      const items = ev.clipboardData?.items;
      let handledFile = false;
      if (items) {
        for (const item of items) {
          if (item.kind === "file") {
            const file = item.getAsFile();
            if (file) {
              ev.preventDefault();
              handledFile = true;
              this.uploadAttachment(file).catch(() => {});
            }
          }
        }
      }
      if (handledFile) return;
      if (this.inputEl.isContentEditable && ev.clipboardData && typeof ev.clipboardData.getData === "function") {
        const plain = ev.clipboardData.getData("text/plain");
        if (plain) {
          ev.preventDefault();
          let inserted = false;
          try {
            inserted = document.execCommand("insertText", false, plain);
          } catch {}
          if (!inserted) {
            const sel = window.getSelection?.();
            if (sel && sel.rangeCount > 0 && this.inputEl.contains(sel.getRangeAt(0).startContainer)) {
              const range = sel.getRangeAt(0);
              range.deleteContents();
              const tn = document.createTextNode(plain);
              range.insertNode(tn);
              range.setStartAfter(tn);
              range.collapse(true);
              sel.removeAllRanges();
              sel.addRange(range);
            } else {
              this.inputEl.appendChild(document.createTextNode(plain));
            }
          }
          this.inputEl.dispatchEvent(new Event("input", { bubbles: true }));
        }
      }
    });
    this.hostEl.addEventListener("dragover", (ev) => {
      if (ev.dataTransfer?.types?.includes("Files")) ev.preventDefault();
    });
    this.hostEl.addEventListener("drop", (ev) => {
      const files = ev.dataTransfer?.files;
      if (!files || files.length === 0) return;
      ev.preventDefault();
      for (const file of files) {
        this.uploadAttachment(file).catch(() => {});
      }
    });
    document.addEventListener("click", (ev) => {
      if (this.mode && !this.popoverEl.contains(ev.target) && ev.target !== this.inputEl) {
        this.close();
      }
    });

    this.refreshSlashCommands().catch(() => {});
    this.fetchMentions("").catch(() => {});
    return this;
  }

  _autoGrow() {
    if (!this.inputEl || this.inputEl.tagName === "INPUT") return;
    if (this._autoGrowRaf) return;
    const measureAndApply = () => {
      this._autoGrowRaf = 0;
      if (!this.inputEl || !this.inputEl.isConnected) return;
      this.inputEl.style.height = "auto";
      const sh = this.inputEl.scrollHeight || 0;
      const csMax = typeof getComputedStyle === "function" ? parseFloat(getComputedStyle(this.inputEl).maxHeight) : NaN;
      const maxH = Number.isFinite(csMax) && csMax > 0 ? csMax : 300;
      const nextH = `${Math.max(40, Math.min(sh || 40, maxH))}px`;
      const nextOverflow = sh > maxH ? "auto" : "hidden";
      if (this._lastAutoGrowH !== nextH) {
        this._lastAutoGrowH = nextH;
      }
      this.inputEl.style.height = nextH;
      if (this._lastAutoGrowOverflow !== nextOverflow) {
        this._lastAutoGrowOverflow = nextOverflow;
        this.inputEl.style.overflowY = nextOverflow;
      }
    };
    if (typeof requestAnimationFrame === "function") {
      this._autoGrowRaf = requestAnimationFrame(measureAndApply);
    } else {
      measureAndApply();
    }
  }

  pushHistory(text) {
    const t = String(text || "").trim();
    if (!t) return;
    this.history.push(t);
    if (this.history.length > 50) this.history.shift();
    this.historyIndex = -1;
    this.historyDraft = "";
  }

  setStreaming(active) {
    this.streaming = Boolean(active);
    if (!this._sendBtnEl || !this._sendBtnEl.isConnected) {
      this._sendBtnEl = this.hostEl?.querySelector('#csg-shell-send, #csg-composer-send-btn, [data-testid="send-button"], button[aria-label="Send message"], button[aria-label="Stop"]') || null;
    }
    const sendBtn = this._sendBtnEl;
    if (sendBtn) {
      const text = serializeComposerPrompt(this.inputEl).trim();
      const hasShellAtt = Boolean(this.hostEl?.querySelector(".csg-composer-attachments .csg-composer-att-chip"));
      const hasContent = text.length > 0 || this.attachments.length > 0 || hasShellAtt;
      syncComposerSendOrVoiceLiveButton(sendBtn, { hasContent, streaming: this.streaming });
    }
    if (!this.streaming && this.abortController) {
      this.abortController = null;
    }
  }

  stop() {
    if (this.abortController) {
      try { this.abortController.abort(); } catch {}
      this.abortController = null;
    }
    this.setStreaming(false);
    window.dispatchEvent(new CustomEvent("csg:composer:stop"));
  }

  removeAttachment(id) {
    const target = this.attachments.find((x) => x.id === id);
    if (target) revokeBlobUrl(target.previewUrl);
    this.attachments = this.attachments.filter((x) => x.id !== id);
    window.dispatchEvent(new CustomEvent("csg:composer:attachments-changed", { detail: { attachments: this.attachments.slice() } }));
  }

  clearAttachments() {
    for (const att of this.attachments) {
      revokeBlobUrl(att.previewUrl);
    }
    this.attachments = [];
    window.dispatchEvent(new CustomEvent("csg:composer:attachments-changed", { detail: { attachments: [] } }));
  }

  async _performAttachmentUpload(entry, file, conversationId = "") {
    entry.status = "uploading";
    entry.error = "";
    window.dispatchEvent(new CustomEvent("csg:composer:attachments-changed", { detail: { attachments: this.attachments.slice() } }));
    try {
      const buf = await file.arrayBuffer();
      const bytes = new Uint8Array(buf);
      const chunks = [];
      const chunkSize = 0x8000;
      for (let i = 0; i < bytes.length; i += chunkSize) {
        chunks.push(String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize)));
      }
      const payloadJson = JSON.stringify({
        conversation_id: conversationId,
        filename: entry.name,
        mime: entry.mime,
        data_base64: btoa(chunks.join(""))
      });
      const headers = {
        "Content-Type": "application/json",
        "X-CSG-CSRF": "1"
      };
      const uploadBase = (
        this.apiBase ||
        (typeof window !== "undefined" && typeof window.__CSG_API_BASE__ === "string" && window.__CSG_API_BASE__.trim()) ||
        (typeof window !== "undefined" && window.__APP_CONFIG__ && typeof window.__APP_CONFIG__.apiBase === "string" && window.__APP_CONFIG__.apiBase.trim()) ||
        ""
      ).replace(/\/+$/, "");
      let res = await fetch(`${uploadBase}/api/attachments/upload`, {
        method: "POST",
        credentials: "include",
        headers,
        body: payloadJson
      });
      if (res.status === 404) {
        res = await fetch(`${uploadBase}/api/upload`, {
          method: "POST",
          credentials: "include",
          headers,
          body: payloadJson
        });
      }
      if (!res.ok) {
        entry.status = "error";
        entry.error = `HTTP ${res.status}`;
        this._onRetry = () => { this.retryAttachmentUpload(entry.id).catch(() => {}); };
        this.showError({
          title: `Failed to upload ${entry.name}`,
          message: entry.error,
          showRetry: true,
          showReconnect: res.status >= 500
        });
        window.dispatchEvent(new CustomEvent("csg:composer:attachments-changed", { detail: { attachments: this.attachments.slice() } }));
        return entry;
      }
      const data = await res.json().catch(() => ({}));
      if (data.url) entry.url = data.url;
      if (data.path) entry.path = data.path;
      entry.status = "uploaded";
      entry.error = "";
      this.dismissError();
      window.dispatchEvent(new CustomEvent("csg:composer:attachments-changed", { detail: { attachments: this.attachments.slice() } }));
      return entry;
    } catch (err) {
      entry.status = "error";
      entry.error = err?.message || "Upload failed";
      this._onRetry = () => { this.retryAttachmentUpload(entry.id).catch(() => {}); };
      this.showError({
        title: `Failed to upload ${entry.name}`,
        message: entry.error,
        showRetry: true,
        showReconnect: true
      });
      window.dispatchEvent(new CustomEvent("csg:composer:attachments-changed", { detail: { attachments: this.attachments.slice() } }));
      return entry;
    }
  }

  async retryAttachmentUpload(id) {
    const entry = this.attachments.find((x) => x.id === id);
    if (!entry || !entry._file) return null;
    return this._performAttachmentUpload(entry, entry._file, entry._conversationId || "");
  }

  async uploadAttachment(file, conversationId = "") {
    if (!file) return null;
    const isImg = Boolean(file.type && file.type.startsWith("image/"));
    const previewUrl = isImg && typeof URL !== "undefined" && typeof URL.createObjectURL === "function"
      ? URL.createObjectURL(file)
      : "";
    const entry = {
      id: `att-${Date.now()}-${this.attachments.length}`,
      name: file.name || "attachment",
      mime: file.type || "application/octet-stream",
      previewUrl,
      url: "",
      path: "",
      status: "uploading",
      error: "",
      _file: file,
      _conversationId: conversationId
    };
    this.attachments.push(entry);
    return this._performAttachmentUpload(entry, file, conversationId);
  }

  _getText() {
    return serializeComposerPrompt(this.inputEl);
  }

  getSerializedText() {
    return serializeComposerPrompt(this.inputEl);
  }

  _setText(text) {
    if (!this.inputEl) return;
    if (typeof this.inputEl.value === "string") {
      this.inputEl.value = text;
    } else {
      this.inputEl.textContent = text;
    }
    this.inputEl.dispatchEvent(new Event("input", { bubbles: true }));
  }

  _buildApiCandidates(pathWithQuery) {
    const urls = [];
    const isHttp = typeof window !== "undefined" && window.location && /^https?:$/i.test(String(window.location.protocol || ""));
    if (isHttp) {
      urls.push(pathWithQuery);
    }
    if (this.apiBase) {
      const full = `${this.apiBase}${pathWithQuery}`;
      if (!urls.includes(full)) urls.push(full);
    }
    if (urls.length === 0) urls.push(pathWithQuery);
    return urls;
  }

  async refreshSlashCommands() {
    /* Built-in slash commands always come FIRST, followed by deduplicated live skills/commands */
    const merged = [];
    const seen = new Set();
    for (const b of BUILTIN_SLASH_COMMANDS) {
      const key = String(b.name || "").replace(/^\/+/, "").toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      merged.push({ ...b });
    }
    const hasLocalDaemon = () => {
      if (typeof window === "undefined") return false;
      if (window.__APP_CONFIG__) return true;
      if (window.__CSG_SSR_STATE__ && window.__CSG_SSR_STATE__.authenticated === false) return false;
      if (window.__CSG_HAS_LOCAL_DAEMON__ === false) return false;
      const apiBase = String(window.__CSG_API_BASE__ || "").trim();
      if (/^https?:\/\/api\.kali\.best(\/|$|:)/i.test(apiBase)) return false;
      const host = String((window.location && window.location.hostname) || "").toLowerCase();
      if (!window.__CSG_SSR_STATE__ && (host === "kali.best" || host.endsWith(".kali.best") || host.endsWith(".pages.dev"))) {
        return false;
      }
      return true;
    };
    if (hasLocalDaemon()) {
      try {
        const candidates = this._buildApiCandidates("/api/slash-commands");
        let data = null;
        for (const url of candidates) {
          try {
            const res = await fetch(url, { credentials: "include", headers: { Accept: "application/json" } });
            if (res.ok) {
              data = await res.json();
              break;
            }
          } catch {}
        }
        if (data) {
          const rows = Array.isArray(data.commands) ? data.commands : (Array.isArray(data) ? data : []);
          for (const r of rows) {
            const cleanName = String(r.name || "").replace(/^\/+/, "").trim();
            const key = cleanName.toLowerCase();
            if (!key || seen.has(key)) continue;
            seen.add(key);
            merged.push({
              name: `/${cleanName}`,
              description: r.description || "",
              icon: r.icon || "skill",
              sourceLabel: r.sourceLabel || r.source || ""
            });
          }
        }
      } catch {}
    }
    this.slashCommands = merged;
    return this.slashCommands;
  }

  _sanitizeMentionText(raw) {
    if (raw == null) return "";
    let val = raw;
    if (typeof val === "string") {
      const trimmed = val.trim();
      if ((trimmed.startsWith("[") && trimmed.endsWith("]")) || (trimmed.startsWith("{") && trimmed.endsWith("}"))) {
        try {
          val = JSON.parse(trimmed);
        } catch {}
      }
    }
    const toSafeBasename = (s) => {
      let str = String(s || "").trim();
      if (!str) return "";
      if (str.startsWith("file://")) str = str.slice(7);
      try { str = decodeURIComponent(str); } catch {}
      if (str.startsWith("/") || /^[A-Za-z]:[\\/]/.test(str)) {
        const parts = str.replace(/\\/g, "/").split("/").filter(Boolean);
        return parts.length ? parts[parts.length - 1] : "";
      }
      return str;
    };
    if (Array.isArray(val)) {
      const names = val
        .map((entry) => {
          if (typeof entry === "string") return toSafeBasename(entry);
          if (entry && typeof entry === "object") {
            return toSafeBasename(entry.name || entry.label || entry.path || entry.uri || "");
          }
          return "";
        })
        .filter(Boolean);
      return names.slice(0, 3).join(", ");
    }
    if (val && typeof val === "object") {
      return toSafeBasename(val.name || val.label || val.path || val.uri || "");
    }
    return toSafeBasename(val);
  }

  async fetchMentions(q = "") {
    if (typeof window !== "undefined" && !window.__APP_CONFIG__) {
      const apiBase = String(window.__CSG_API_BASE__ || "").trim();
      const host = String((window.location && window.location.hostname) || "").toLowerCase();
      const noLocalDaemon =
        (window.__CSG_SSR_STATE__ && window.__CSG_SSR_STATE__.authenticated === false) ||
        window.__CSG_HAS_LOCAL_DAEMON__ === false ||
        /^https?:\/\/api\.kali\.best(\/|$|:)/i.test(apiBase) ||
        (!window.__CSG_SSR_STATE__ && (host === "kali.best" || host.endsWith(".kali.best") || host.endsWith(".pages.dev")));
      if (noLocalDaemon) {
        this._mentionsLoading = false;
        return this.mentionCache;
      }
    }
    const reqSeq = ++this._mentionReqSeq;
    this._mentionsLoading = true;
    const qs = q ? `?q=${encodeURIComponent(q)}` : "";
    const candidates = this._buildApiCandidates(`/api/mentions${qs}`);
    try {
      let rows = null;
      for (const url of candidates) {
        try {
          const res = await fetch(url, { credentials: "include", headers: { Accept: "application/json" } });
          if (!res.ok) continue;
          const data = await res.json();
          const parsed = Array.isArray(data?.mentions)
            ? data.mentions
            : (Array.isArray(data?.items) ? data.items : (Array.isArray(data) ? data : null));
          if (parsed !== null) {
            rows = parsed;
            if (parsed.length > 0) break;
          }
        } catch {}
      }
      if (reqSeq !== this._mentionReqSeq) return this.mentionCache;
      if (rows !== null) {
        const mapped = rows.map((r) => {
          const rawLabel = r.label || r.title || r.name || r.id || "";
          const safeLabel = this._sanitizeMentionText(rawLabel) || String(r.id || "");
          const rawDesc = r.description || r.workspace || r.detail || r.path || "";
          const safeDesc = this._sanitizeMentionText(rawDesc);
          return {
            id: r.id || r.name || "",
            label: safeLabel,
            kind: r.kind || r.type || "mention",
            description: safeDesc === safeLabel ? "" : safeDesc,
            token: r.token || this._formatMentionToken({ ...r, label: safeLabel })
          };
        });
        this.mentionCache = mapped;
        if (!q) this._allMentionsCache = mapped.slice();
      }
    } catch {}
    if (reqSeq === this._mentionReqSeq) {
      this._mentionsLoading = false;
    }
    return this.mentionCache;
  }

  _formatMentionToken(item) {
    const kind = (item.kind || item.type || "project").toLowerCase();
    const label = item.label || item.title || item.name || item.id || "";
    if (kind === "conversation") return `@[conversation:"${label}"]`;
    if (kind === "project") return `@[project:"${label}"]`;
    return `@[${kind}:"${label}"]`;
  }

  _getTextBeforeCaret() {
    if (!this.inputEl) return "";
    if (typeof this.inputEl.value === "string") {
      const pos = typeof this.inputEl.selectionStart === "number" ? this.inputEl.selectionStart : this.inputEl.value.length;
      if (pos === 0 && this.inputEl.value.length > 0) return this.inputEl.value;
      return this.inputEl.value.slice(0, pos);
    }
    const sel = typeof window !== "undefined" ? window.getSelection?.() : null;
    if (sel && sel.rangeCount > 0) {
      const range = sel.getRangeAt(0);
      if (range.startContainer && range.startContainer.nodeType === Node.TEXT_NODE && this.inputEl.contains(range.startContainer)) {
        if (range.startOffset > 0) {
          return (range.startContainer.textContent || "").slice(0, range.startOffset);
        }
      }
    }
    return this._getText();
  }

  _onInput() {
    if (typeof this._syncEmpty === "function") {
      this._syncEmpty();
    } else if (this.inputEl && typeof this.inputEl.value !== "string") {
      const hasChip = Boolean(this.inputEl.querySelector && this.inputEl.querySelector("[data-slash-chip], [data-mention-chip], [data-csg-chip]"));
      const rawText = (this.inputEl.textContent || "").replace(/[\u200B\r\n]/g, "");
      const brCount = this.inputEl.querySelectorAll ? this.inputEl.querySelectorAll("br").length : 0;
      if (!hasChip && rawText === "" && brCount <= 1) {
        if (this.inputEl.innerHTML !== "") this.inputEl.innerHTML = "";
        this.inputEl.setAttribute("data-empty", "1");
      } else {
        this.inputEl.removeAttribute("data-empty");
      }
    }
    const text = this._getTextBeforeCaret();
    const slashMatch = text.match(/(?:^|\s)\/([a-zA-Z0-9_-]*)$/);
    if (slashMatch) {
      this.openSlash(slashMatch[1] || "");
      return;
    }
    const mentionMatch = text.match(/(?:^|\s)@([^\s@]*)$/);
    if (mentionMatch) {
      this.openMentions(mentionMatch[1] || "");
      return;
    }
    if (this.mode) this.close();
  }

  openSlash(query = "") {
    const wasOpen = this.mode === "slash";
    this.mode = "slash";
    this.query = query.toLowerCase();
    if (!wasOpen) {
      dispatchComposerJs2Wasm(J2W_COMPOSER_NODE.slashOpen, J2W_EV_CLICK, {
        query: this.query
      });
    }
    this.items = this.slashCommands.filter((c) => {
      if (!this.query) return true;
      return c.name.toLowerCase().includes(this.query) || c.description.toLowerCase().includes(this.query);
    });
    this.selectedIndex = 0;
    this._renderPopover();
  }

  openMentions(query = "") {
    const wasOpen = this.mode === "mention";
    this.mode = "mention";
    this.query = query.toLowerCase();
    if (!wasOpen) {
      dispatchComposerJs2Wasm(J2W_COMPOSER_NODE.mentionOpen, J2W_EV_CLICK, {
        query: this.query
      });
    }
    this._renderMentionsFiltered();
    this.fetchMentions(query).then(() => {
      if (this.mode === "mention") this._renderMentionsFiltered();
    });
  }

  _renderMentionsFiltered() {
    const pool = this.mentionCache.length > 0 ? this.mentionCache : this._allMentionsCache;
    this.items = pool.filter((m) => {
      if (!this.query) return true;
      return (
        m.label.toLowerCase().includes(this.query) ||
        m.kind.toLowerCase().includes(this.query) ||
        (m.description && m.description.toLowerCase().includes(this.query)) ||
        (m.id && String(m.id).toLowerCase().includes(this.query))
      );
    });
    this.selectedIndex = 0;
    this._renderPopover();
  }

  close() {
    this.mode = null;
    this.items = [];
    this.selectedIndex = 0;
    if (this.popoverEl) this.popoverEl.hidden = true;
  }

  _onKeyDown(ev) {
    if (!this.mode || !this.popoverEl || this.popoverEl.hidden) {
      if (ev.key === "Backspace" && this._removeChipBeforeCaret()) {
        ev.preventDefault();
        return;
      }
      if (ev.key === "ArrowUp" && this.history.length > 0) {
        const cur = this._getText();
        if (cur.length === 0 || this.historyIndex >= 0) {
          ev.preventDefault();
          if (this.historyIndex === -1) this.historyDraft = cur;
          this.historyIndex = Math.min(this.historyIndex + 1, this.history.length - 1);
          this._setText(this.history[this.history.length - 1 - this.historyIndex]);
        }
      } else if (ev.key === "ArrowDown" && this.historyIndex >= 0) {
        ev.preventDefault();
        this.historyIndex -= 1;
        this._setText(this.historyIndex < 0
          ? this.historyDraft
          : this.history[this.history.length - 1 - this.historyIndex]);
      } else if (ev.key === "Escape") {
        this.close();
      }
      return;
    }
    if (ev.key === "ArrowDown") {
      ev.preventDefault();
      ev.stopPropagation();
      if (this.items.length > 0) {
        this.selectedIndex = (this.selectedIndex + 1) % this.items.length;
        this._renderPopover();
      }
    } else if (ev.key === "ArrowUp") {
      ev.preventDefault();
      ev.stopPropagation();
      if (this.items.length > 0) {
        this.selectedIndex = (this.selectedIndex - 1 + this.items.length) % this.items.length;
        this._renderPopover();
      }
    } else if (ev.key === "Enter" || ev.key === "Tab") {
      if (this.items.length > 0) {
        ev.preventDefault();
        ev.stopPropagation();
        this.selectItem(this.selectedIndex);
      }
    } else if (ev.key === "Escape") {
      ev.preventDefault();
      ev.stopPropagation();
      this.close();
    }
  }

  _removeChipBeforeCaret() {
    if (!this.inputEl || this.inputEl.tagName === "INPUT" || this.inputEl.tagName === "TEXTAREA") return false;
    const sel = typeof window !== "undefined" ? window.getSelection?.() : null;
    if (!sel || !sel.isCollapsed || sel.rangeCount === 0) return false;
    const range = sel.getRangeAt(0);
    const node = range.startContainer;
    const offset = range.startOffset;
    if (node.nodeType === Node.TEXT_NODE) {
      if (offset === 0 && node.previousSibling?.nodeType === 1 && node.previousSibling.dataset?.csgChip) {
        node.previousSibling.remove();
        this.inputEl.dispatchEvent(new Event("input", { bubbles: true }));
        return true;
      }
      if (offset === 1 && node.textContent === " " && node.previousSibling?.nodeType === 1 && node.previousSibling.dataset?.csgChip) {
        node.previousSibling.remove();
        node.remove();
        this.inputEl.dispatchEvent(new Event("input", { bubbles: true }));
        return true;
      }
    } else if (node === this.inputEl && offset > 0) {
      const prev = this.inputEl.childNodes[offset - 1];
      if (prev?.nodeType === 1 && prev.dataset?.csgChip) {
        prev.remove();
        this.inputEl.dispatchEvent(new Event("input", { bubbles: true }));
        return true;
      }
    }
    return false;
  }

  _embedInlineChip(kind, displayLabel, rawToken, iconKind = "") {
    if (!this.inputEl || this.inputEl.tagName === "INPUT" || this.inputEl.tagName === "TEXTAREA") return false;
    const chip = document.createElement("span");
    chip.setAttribute("contenteditable", "false");
    chip.dataset.csgChip = kind;
    chip.dataset.chipToken = rawToken;
    if (kind === "slash") chip.dataset.slashChip = "true";
    if (kind === "mention") chip.dataset.mentionChip = "true";
    chip.className = kind === "slash"
      ? "inline-flex items-center gap-1 rounded-md bg-transparent hover:bg-secondary px-1.5 py-0.5 text-sm font-medium text-foreground align-baseline mx-0.5 select-none transition-colors"
      : "inline-flex items-center gap-1 rounded-md bg-secondary/70 hover:bg-secondary px-1.5 py-0.5 text-sm font-medium text-foreground align-baseline mx-0.5 select-none transition-colors";
    const resolvedIcon = iconKind || (kind === "slash" ? "slash" : "file");
    const iconSvg = createTypeaheadIconSvg(resolvedIcon);
    iconSvg.setAttribute("width", "16");
    iconSvg.setAttribute("height", "16");
    iconSvg.setAttribute("class", "w-4 h-4 shrink-0 text-secondary-foreground");
    const txtSpan = document.createElement("span");
    txtSpan.textContent = displayLabel;
    chip.append(iconSvg, txtSpan);

    /* Insert inline chip at the caret / trigger position instead of always appending to the end */
    const re = kind === "slash" ? /(?:^|\s)\/[a-zA-Z0-9_-]*$/ : /(?:^|\s)@[^\s@]*$/;
    const trailingSpace = document.createTextNode(" ");
    let inserted = false;
    const sel = typeof window !== "undefined" ? window.getSelection?.() : null;
    if (sel && sel.rangeCount > 0) {
      const range = sel.getRangeAt(0);
      const node = range.startContainer;
      if (node && node.nodeType === Node.TEXT_NODE && this.inputEl.contains(node)) {
        const full = node.textContent || "";
        const before = full.slice(0, range.startOffset);
        const after = full.slice(range.startOffset);
        const m = before.match(re);
        if (m) {
          const keepSpace = m[0].startsWith(" ") ? " " : "";
          const prefix = before.slice(0, before.length - m[0].length) + keepSpace;
          const parent = node.parentNode || this.inputEl;
          if (prefix) {
            node.textContent = prefix;
            parent.insertBefore(chip, node.nextSibling);
          } else {
            parent.insertBefore(chip, node);
            node.remove();
          }
          parent.insertBefore(trailingSpace, chip.nextSibling);
          if (after) {
            const afterNode = document.createTextNode(after);
            parent.insertBefore(afterNode, trailingSpace.nextSibling);
          }
          inserted = true;
        }
      }
    }
    if (!inserted) {
      let targetTextNode = null;
      for (let i = this.inputEl.childNodes.length - 1; i >= 0; i--) {
        const n = this.inputEl.childNodes[i];
        if (n.nodeType === Node.TEXT_NODE && re.test(n.textContent || "")) {
          targetTextNode = n;
          break;
        }
      }
      if (targetTextNode) {
        const parent = targetTextNode.parentNode || this.inputEl;
        const nextSib = targetTextNode.nextSibling;
        targetTextNode.textContent = (targetTextNode.textContent || "").replace(re, (m) => (m.startsWith(" ") ? " " : ""));
        if (!targetTextNode.textContent) targetTextNode.remove();
        parent.insertBefore(chip, nextSib);
        parent.insertBefore(trailingSpace, nextSib);
      } else {
        this.inputEl.textContent = (this.inputEl.textContent || "").replace(re, (m) => (m.startsWith(" ") ? " " : ""));
        this.inputEl.append(chip, trailingSpace);
      }
    }
    this.inputEl.focus();
    try {
      if (sel) {
        const r = document.createRange();
        r.setStart(trailingSpace, 1);
        r.collapse(true);
        sel.removeAllRanges();
        sel.addRange(r);
      }
    } catch {}
    this.inputEl.dispatchEvent(new Event("input", { bubbles: true }));
    return true;
  }

  selectItem(index) {
    const item = this.items[index];
    if (!item) return;
    if (this.mode === "slash") {
      const cleanName = String(item.name || "").replace(/^\/+/, "");
      const cmdToken = `/${cleanName}`;
      const iconKey = item.icon || "slash";
      if (!this._embedInlineChip("slash", cleanName, cmdToken, iconKey)) {
        const text = this._getText();
        const next = text.replace(/(?:^|\s)\/[a-zA-Z0-9_-]*$/, (m) => (m.startsWith(" ") ? ` ${cmdToken} ` : `${cmdToken} `));
        this._setText(next);
      }
      window.dispatchEvent(new CustomEvent("csg:composer:slash-inserted", { detail: item }));
      dispatchComposerJs2Wasm(J2W_COMPOSER_NODE.slashSelect, J2W_EV_CLICK, {
        name: cleanName,
        token: cmdToken
      });
    } else if (this.mode === "mention") {
      const tok = item.token || this._formatMentionToken(item);
      const disp = `@${item.label}`;
      const mentionIconKey = String(item.kind || item.type || "file").toLowerCase();
      if (!this._embedInlineChip("mention", disp, tok, mentionIconKey)) {
        const text = this._getText();
        const next = text.replace(/(?:^|\s)@[^\s@]*$/, (m) => (m.startsWith(" ") ? ` ${tok} ` : `${tok} `));
        this._setText(next);
      }
      window.dispatchEvent(new CustomEvent("csg:composer:mention-inserted", { detail: item }));
      dispatchComposerJs2Wasm(J2W_COMPOSER_NODE.mentionSelect, J2W_EV_CLICK, {
        label: String(item.label || ""),
        kind: mentionIconKey,
        token: tok
      });
    }
    this.close();
    if (this.inputEl) this.inputEl.focus();
  }

  _renderPopover() {
    if (!this.popoverEl) return;
    this.popoverEl.textContent = "";
    this.popoverEl.setAttribute("aria-label", this.mode === "slash" ? "Slash commands" : "Mentions");

    /* Verbatim T_b scroll list + R_b option rows (parity/reverse/bundles/main.js:4853500-4858300) */
    const list = document.createElement("div");
    list.className = AGY_TYPEAHEAD_SCROLL_CLASS;
    list.style.maxHeight = "200px";
    list.style.overflowY = "auto";
    const syncScrollMask = () => {
      const hasTop = list.scrollTop > 2;
      const hasBottom = list.scrollHeight - list.scrollTop - list.clientHeight > 2;
      const mask = hasTop && hasBottom
        ? "linear-gradient(to bottom, transparent, black 10%, black 90%, transparent)"
        : hasTop
          ? "linear-gradient(to bottom, transparent, black 10%)"
          : hasBottom
            ? "linear-gradient(to bottom, black 90%, transparent)"
            : "";
      list.style.maskImage = mask;
      list.style.webkitMaskImage = mask;
    };
    list.addEventListener("scroll", syncScrollMask, { passive: true });

    if (this.items.length === 0) {
      const empty = document.createElement("div");
      empty.className = "flex gap-1 text-[13px] py-1.5 px-2.5 text-muted-foreground";
      const emptyText = document.createElement("span");
      emptyText.textContent = this.mode === "slash"
        ? "No matching commands"
        : (this._mentionsLoading ? "Loading mentions..." : "No matching mentions");
      empty.appendChild(emptyText);
      list.appendChild(empty);
    } else {
      this.items.forEach((item, idx) => {
        const isSelected = idx === this.selectedIndex;
        const opt = document.createElement("div");
        opt.setAttribute("role", "option");
        opt.setAttribute("aria-selected", String(isSelected));

        const row = document.createElement("div");
        row.className = isSelected
          ? `${AGY_TYPEAHEAD_ROW_BASE} bg-secondary`
          : AGY_TYPEAHEAD_ROW_BASE;

        const cleanSlashName = this.mode === "slash"
          ? String(item.name || "").replace(/^\/+/, "")
          : "";
        const isBluntSlash = this.mode === "slash" && cleanSlashName.toLowerCase() === "blunt-rotation";
        if (isBluntSlash) {
          row.dataset.agyBluntSlash = "1";
          row.setAttribute("aria-selected", String(isSelected));
        } else {
          const iconWrap = document.createElement("span");
          iconWrap.className = "text-secondary-foreground flex items-center shrink-0";
          iconWrap.appendChild(createTypeaheadIconSvg(this.mode === "slash" ? (item.icon || "slash") : (item.kind || "file")));
          row.appendChild(iconWrap);
        }

        const label = document.createElement("span");
        label.className = "text-sm font-medium text-foreground shrink-0";
        /* Verbatim Antigravity slash menu: bold command name WITHOUT leading "/" */
        label.textContent = this.mode === "slash" ? cleanSlashName : item.label;
        row.appendChild(label);

        if (item.description) {
          const desc = document.createElement("span");
          desc.className = "text-sm opacity-50 min-w-0 shrink-[8] truncate";
          desc.textContent = item.description;
          row.appendChild(desc);
        }

        /* Subtle right-aligned sourceLabel only (e.g. "Vida Global Rules"); no uppercase COMMAND badge for built-ins */
        const trailing = item.sourceLabel || (this.mode === "mention" ? item.kind : "");
        if (trailing) {
          const trail = document.createElement("span");
          trail.className = "ml-auto opacity-45 shrink-0 max-w-[30%] truncate select-none text-xs";
          trail.textContent = trailing;
          row.appendChild(trail);
        }

        row.addEventListener("mouseenter", () => {
          if (this.selectedIndex !== idx) {
            this.selectedIndex = idx;
            this._syncPopoverSelection(list);
          }
        });
        row.addEventListener("mousedown", (ev) => {
          ev.preventDefault();
          this._lastMousedownSelectTs = performance.now();
          this.selectItem(idx);
        });
        opt.addEventListener("click", (ev) => {
          if (this._lastMousedownSelectTs && performance.now() - this._lastMousedownSelectTs < 300) return;
          ev.preventDefault();
          this.selectItem(idx);
        });

        opt.appendChild(row);
        list.appendChild(opt);
      });
    }

    this.popoverEl.appendChild(list);

    /* Verbatim T_b popout footer ("esc to exit", parity/reverse/bundles/main.js:4857800) */
    const footer = document.createElement("div");
    footer.className = "flex items-center gap-1.5 text-xs text-muted-foreground border-t border-border py-1 px-2.5 select-none";
    footer.dataset.mentionMenuFooter = "1";
    const escKbd = document.createElement("kbd");
    escKbd.className = "border border-border rounded px-1 text-xs leading-4 text-muted-foreground";
    escKbd.textContent = "esc";
    const escLbl = document.createElement("span");
    escLbl.textContent = "to exit";
    footer.append(escKbd, escLbl);
    this.popoverEl.appendChild(footer);

    this.popoverEl.hidden = false;
    syncScrollMask();
    const activeOpt = list.children[this.selectedIndex];
    if (activeOpt && typeof activeOpt.scrollIntoView === "function") {
      activeOpt.scrollIntoView({ block: "nearest" });
    }
  }

  _syncPopoverSelection(listEl) {
    if (!listEl) return;
    Array.from(listEl.children).forEach((opt, idx) => {
      const selected = idx === this.selectedIndex;
      opt.setAttribute("aria-selected", String(selected));
      const row = opt.firstElementChild;
      if (row) {
        row.className = selected
          ? `${AGY_TYPEAHEAD_ROW_BASE} bg-secondary`
          : AGY_TYPEAHEAD_ROW_BASE;
        if (row.dataset.agyBluntSlash === "1") {
          row.setAttribute("aria-selected", String(selected));
        }
      }
    });
  }

  parseCrossTargets(text) {
    const targets = [];
    const re = /@\[(conversation|project|skill|agent|swarm|file|mcp):"([^"]+)"\]/g;
    let m;
    while ((m = re.exec(text)) !== null) {
      targets.push({ kind: m[1], target: m[2], raw: m[0] });
    }
    return targets;
  }

  async sendOrQueue(text, opts = {}) {
    const trimmed = String(text || "").trim();
    if (!trimmed) return { ok: false, reason: "empty" };
    const behavior = opts.forceImmediate ? "send_immediately" : this.getQueueBehavior();
    if (opts.busy && behavior === "queue") {
      return this.enqueueMessage(trimmed);
    }
    const targets = this.parseCrossTargets(trimmed);
    const endpoint = targets.some((t) => t.kind === "conversation" || t.kind === "project")
      ? `${this.apiBase}/api/messages/cross-project`
      : `${this.apiBase}/api/messages/send`;
    const permissionMode = this.getPermissionMode();
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: trimmed,
          targets,
          conversationId: opts.conversationId || "",
          permissionMode
        })
      });
      if (!res.ok) {
        this.showError({ title: COMPOSER_ERROR_STRINGS.somethingWrong, message: `HTTP ${res.status}`, showRetry: true, showReconnect: res.status >= 500 });
        return { ok: false, status: res.status };
      }
      this.dismissError();
      this.clearAttachments();
      const payload = await res.json().catch(() => ({ ok: true }));
      if (this._onSend) this._onSend({ text: trimmed, targets, payload });
      return { ok: true, payload };
    } catch (err) {
      this.showError({ title: COMPOSER_ERROR_STRINGS.somethingWrong, message: err?.message || "Network error", showRetry: true, showReconnect: true });
      return { ok: false, error: err?.message || "Network error" };
    }
  }

  enqueueMessage(text) {
    const item = { id: `q-${Date.now()}-${this.queuedMessages.length}`, text: String(text || "").trim() };
    if (!item.text) return null;
    this.queuedMessages.push(item);
    this._syncQueueApi("enqueue", item).catch(() => {});
    this._renderQueued();
    return item;
  }

  moveQueued(index, delta) {
    const next = index + delta;
    if (index < 0 || next < 0 || index >= this.queuedMessages.length || next >= this.queuedMessages.length) return;
    const [item] = this.queuedMessages.splice(index, 1);
    this.queuedMessages.splice(next, 0, item);
    this._syncQueueApi("reorder", { id: item.id, index: next }).catch(() => {});
    this._renderQueued();
  }

  removeQueued(index) {
    if (index < 0 || index >= this.queuedMessages.length) return;
    const [item] = this.queuedMessages.splice(index, 1);
    this._syncQueueApi("remove", { id: item.id }).catch(() => {});
    this._renderQueued();
  }

  editQueued(index) {
    if (index < 0 || index >= this.queuedMessages.length) return;
    const [item] = this.queuedMessages.splice(index, 1);
    this._setText(item.text);
    this._syncQueueApi("remove", { id: item.id }).catch(() => {});
    this._renderQueued();
    if (this.inputEl) this.inputEl.focus();
  }

  async sendQueuedNow(index) {
    if (index < 0 || index >= this.queuedMessages.length) return;
    const [item] = this.queuedMessages.splice(index, 1);
    this._renderQueued();
    await this._syncQueueApi("send_now", { id: item.id, text: item.text }).catch(() => {});
    return this.sendOrQueue(item.text, { forceImmediate: true });
  }

  async sendAllQueued() {
    if (this.queuedMessages.length === 0) return [];
    const items = this.queuedMessages.slice();
    this.queuedMessages = [];
    this._renderQueued();
    this._syncQueueApi("send_all", { ids: items.map((i) => i.id) }).catch(() => {});
    const results = [];
    for (const item of items) {
      results.push(await this.sendOrQueue(item.text, { forceImmediate: true }));
    }
    return results;
  }

  async _syncQueueApi(action, payload) {
    return fetch(`${this.apiBase}/api/messages/queue`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, ...payload })
    });
  }

  _renderQueued() {
    if (!this.queuedEl) return;
    this.queuedEl.textContent = "";
    if (this.queuedMessages.length === 0) {
      this.queuedEl.hidden = true;
      return;
    }
    /* Verbatim w3 + Gfe header & rxd Send all (N) button (main.js:17667,20431,20948-20956) */
    const hdr = document.createElement("div");
    hdr.className = "flex items-center justify-between gap-2";

    const titleWrap = document.createElement("div");
    titleWrap.className = "flex items-center gap-1.5 select-none overflow-hidden text-ellipsis whitespace-nowrap text-sm text-secondary-foreground font-medium min-w-0";

    const title = document.createElement("span");
    title.className = "shrink-0 text-compact font-medium text-foreground";
    title.textContent = COMPOSER_ERROR_STRINGS.queuedMessages;

    const countPill = document.createElement("span");
    countPill.className = "shrink-0 bg-secondary text-secondary-foreground rounded-full px-1.5 h-5 min-w-5 py-0 text-xs font-medium leading-snug inline-flex items-center justify-center tabular-nums";
    countPill.textContent = String(this.queuedMessages.length);

    const status = document.createElement("span");
    status.className = "min-w-0 text-muted-foreground overflow-hidden text-ellipsis font-normal text-compact";
    status.textContent = COMPOSER_ERROR_STRINGS.queuedMessagesStatus;

    titleWrap.append(title, countPill, status);

    const hdrActions = document.createElement("div");
    hdrActions.className = "flex items-center gap-1.5 shrink-0";

    const sendAllBtn = document.createElement("button");
    sendAllBtn.type = "button";
    sendAllBtn.className = AGY_BTN_PRIMARY_SM;
    sendAllBtn.dataset.action = "send-all-queued";
    sendAllBtn.textContent = `${COMPOSER_ERROR_STRINGS.sendAll} (${this.queuedMessages.length})`;
    sendAllBtn.addEventListener("click", () => {
      this.sendAllQueued().catch(() => {});
    });

    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = AGY_BTN_GHOST_ICON_SM;
    toggle.setAttribute("aria-label", this.queuedCollapsed ? COMPOSER_ERROR_STRINGS.expandQueued : COMPOSER_ERROR_STRINGS.collapseQueued);
    toggle.setAttribute("aria-expanded", String(!this.queuedCollapsed));
    toggle.textContent = this.queuedCollapsed ? "\u25be" : "\u25b4";
    toggle.addEventListener("click", () => {
      this.queuedCollapsed = !this.queuedCollapsed;
      this._renderQueued();
    });

    hdrActions.append(sendAllBtn, toggle);
    hdr.append(titleWrap, hdrActions);
    this.queuedEl.appendChild(hdr);

    if (!this.queuedCollapsed) {
      const list = document.createElement("div");
      list.className = "flex flex-col mt-2 max-h-[248px] overflow-y-auto gap-0.5 text-compact text-secondary-foreground";
      this.queuedMessages.forEach((item, idx) => {
        const row = document.createElement("div");
        row.className = "group flex flex-row items-center justify-between gap-3 w-full py-1 min-h-7 rounded-lg px-1 transition-colors hover:bg-foreground/5";
        row.dataset.queuedMsgId = item.id;

        const txt = document.createElement("span");
        txt.className = "flex-1 min-w-0 truncate text-foreground";
        txt.textContent = item.text;

        /* Verbatim Efe queued-decorators (main.js:20941-20943) */
        const acts = document.createElement("div");
        acts.className = "flex items-center gap-0.5 shrink-0";
        acts.dataset.noDrag = "";

        const mkBtn = (label, action, fn) => {
          const b = document.createElement("button");
          b.type = "button";
          b.className = AGY_BTN_SECONDARY_XS;
          b.dataset.queuedAction = action;
          b.setAttribute("aria-label", label);
          b.textContent = label;
          b.addEventListener("click", fn);
          return b;
        };
        acts.append(
          mkBtn(COMPOSER_ERROR_STRINGS.sendNow, "send-now", () => this.sendQueuedNow(idx)),
          mkBtn(COMPOSER_ERROR_STRINGS.edit, "edit", () => this.editQueued(idx)),
          mkBtn(COMPOSER_ERROR_STRINGS.moveUp, "move-up", () => this.moveQueued(idx, -1)),
          mkBtn(COMPOSER_ERROR_STRINGS.moveDown, "move-down", () => this.moveQueued(idx, 1)),
          mkBtn(COMPOSER_ERROR_STRINGS.remove, "delete", () => this.removeQueued(idx))
        );
        row.append(txt, acts);
        list.appendChild(row);
      });
      this.queuedEl.appendChild(list);
    }
    this.queuedEl.hidden = false;
  }

  showError(err = {}) {
    this.errorState = {
      title: err.title || COMPOSER_ERROR_STRINGS.somethingWrong,
      message: err.message || "",
      showRetry: err.showRetry !== false,
      showReconnect: Boolean(err.showReconnect)
    };
    this._renderError();
  }

  dismissError() {
    this.errorState = null;
    this._renderError();
  }

  _renderError() {
    if (!this.errorEl) return;
    this.errorEl.textContent = "";
    if (!this.errorState) {
      this.errorEl.hidden = true;
      return;
    }
    const left = document.createElement("div");
    left.className = "flex items-start gap-2 min-w-0 flex-1";
    const errIcon = document.createElement("span");
    errIcon.className = "shrink-0 mt-0.5 text-error";
    errIcon.appendChild(createTypeaheadIconSvg("error"));
    const body = document.createElement("div");
    body.className = "min-w-0 flex-1 flex flex-col gap-0.5";
    const title = document.createElement("div");
    title.className = "font-medium text-error";
    title.textContent = this.errorState.title;
    body.appendChild(title);
    if (this.errorState.message) {
      const msg = document.createElement("div");
      msg.className = "text-xs text-error/80";
      msg.textContent = this.errorState.message;
      body.appendChild(msg);
    }
    left.append(errIcon, body);
    const acts = document.createElement("div");
    acts.className = "flex items-center gap-1 shrink-0";
    if (this.errorState.showRetry) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = AGY_BTN_SECONDARY_XS;
      btn.textContent = COMPOSER_ERROR_STRINGS.retry;
      btn.addEventListener("click", () => {
        if (this._onRetry) this._onRetry();
        window.dispatchEvent(new CustomEvent("csg:composer:error-retry"));
      });
      acts.appendChild(btn);
    }
    if (this.errorState.showReconnect) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = AGY_BTN_SECONDARY_XS;
      btn.textContent = COMPOSER_ERROR_STRINGS.reconnect;
      btn.addEventListener("click", () => {
        if (this._onReconnect) this._onReconnect();
        window.dispatchEvent(new CustomEvent("csg:composer:error-reconnect"));
      });
      acts.appendChild(btn);
    }
    const dismiss = document.createElement("button");
    dismiss.type = "button";
    dismiss.className = AGY_BTN_SECONDARY_XS;
    dismiss.textContent = COMPOSER_ERROR_STRINGS.dismiss;
    dismiss.addEventListener("click", () => this.dismissError());
    acts.appendChild(dismiss);

    this.errorEl.append(left, acts);
    this.errorEl.hidden = false;
  }
}

/* ============================================================================
 * Agent Permissions / Execution Mode Selector (100% verbatim 3-item preset list
 * from parity/dom/menus/diffs/10_execution_mode_menu.json, Turbo default)
 * ============================================================================ */

export const PERMISSION_STORAGE_KEY = "csg.permission.mode";

const AGY_GLASS_PANEL_STYLE = Object.freeze({
  backgroundColor: "rgb(19, 19, 23)",
  border: "1px solid rgba(255, 255, 255, 0.086)",
  borderRadius: "12px",
  padding: "4px",
  gap: "1px",
  boxShadow: "rgba(255, 255, 255, 0.086) 0px 1px 0px 0px inset, rgba(0, 0, 0, 0.376) 0px 20px 44px -12px, rgba(0, 0, 0, 0.275) 0px 3px 10px -2px",
  backdropFilter: "blur(20px) saturate(1.6)",
  color: "rgb(255, 255, 255)"
});

const AGY_INFO_CIRCLE_PATH = "M450-290h60V-520H450v230Zm52.92-307.75q9.38-9.29 9.38-23.02t-9.29-23.02T480-653.07t-23.02,9.29t-9.29,23.02t9.38,23.02T480-588.46t22.92-9.29ZM480.07-100q-78.84,0-148.2-29.92T211.18-211.13T129.93-331.76T100-479.93t29.92-148.2t81.21-120.68t120.63-81.25T479.93-860t148.2,29.92t120.68,81.21t81.25,120.63T860-480.07t-29.92,148.2T748.87-211.18T628.24-129.93T480.07-100ZM480-160q134,0 227-93t93-227T707-707T480-800T253-707T160-480t93,227t227,93Zm0-320Z";
const AGY_CHECK_PATH = "M382-339.38L727.54-684.92q8.92-8.92 20.88-9.12t21.27,9.12T779-663.54t-9.31,21.38l-362.38,363Q396.46-268.31 382-268.31t-25.31-10.85l-167-167q-8.92-8.92-8.81-21.19t9.42-21.58t21.38-9.31t21.38,9.31L382-339.38Z";

export const PERMISSION_MODES = Object.freeze([
  Object.freeze({
    id: "Request Review",
    label: "Request Review",
    testid: "permissions-preset-option-default",
    description: "Run commands in sandbox; ask before sensitive operations.",
    badge: null,
    hasInfoIcon: false,
    isDefault: false,
    iconPath: "M252.31-100q-29.92,0-51.11-21.19T180-172.31V-547.69q0-29.92 21.19-51.11T252.31-620H300v-80q0-74.92 52.54-127.46T480-880t127.46,52.54T660-700v80h47.69q29.92,0 51.11,21.19T780-547.69v375.38q0,29.92-21.19,51.11T707.69-100H252.31Zm0-60H707.69q5.39,0 8.85-3.46t3.46-8.85V-547.69q0-5.39-3.46-8.85T707.69-560H252.31q-5.39,0-8.85,3.46T240-547.69v375.38q0,5.39 3.46,8.85t8.85,3.46ZM529.58-310.42Q550-330.85 550-360t-20.42-49.58T480-430t-49.58,20.42T410-360t20.42,49.58T480-290t49.58-20.42ZM360-620H600v-80q0-50-35-85t-85-35t-85,35t-35,85v80ZM240-160q0,0 0-3.46t0-8.85V-547.69q0-5.39 0-8.85t0-3.46t0,3.46t0,8.85v375.38q0,5.39 0,8.85t0,3.46Z"
  }),
  Object.freeze({
    id: "Auto",
    label: "Auto",
    testid: "permissions-preset-option-auto",
    description: "Automatically decide if commands run.",
    badge: null,
    hasInfoIcon: false,
    isDefault: false,
    iconPath: "M480-100.77Q350.23-136.16 265.12-253.54T180-516V-746.15L480-858.46L780-746.15V-516q0,145.08-85.11,262.46T480-100.77ZM480-164q104-33 172-132t68-220V-705L480-794.62L240-705v189q0,121 68,220T480-164Zm0-315.62Z"
  }),
  Object.freeze({
    id: "Turbo",
    label: "Turbo",
    testid: "permissions-preset-option-turbo",
    description: "Run all commands without restrictions.",
    badge: "From settings",
    hasInfoIcon: true,
    isDefault: true,
    iconPath: "M502.92-344.77q9.38-9.38 9.38-22.92t-9.38-22.92T480-400t-22.92,9.38t-9.38,22.92t9.38,22.92T480-335.39t22.92-9.38ZM450-471.54h60V-664.61H450v193.08Zm30,370.77Q350.23-136.16 265.12-253.54T180-516V-746.15L480-858.46L780-746.15V-516q0,145.08-85.11,262.46T480-100.77ZM480-164q104-33 172-132t68-220V-705L480-794.62L240-705v189q0,121 68,220T480-164Zm0-315.62Z"
  })
]);

const PERM_TESTID_ATTR = "data-" + "testid";
const PERM_TESTID_VALUE = "permissions-selector-trigger";
const AGY_PERMISSION_MENU_CLASS =
  "agy-overlay surface-glass bg-card text-foreground rounded-[12px] border border-border shadow-md outline-none no-focus-ring min-w-[160px] scrollbar-none flex flex-col overflow-y-auto p-1 gap-px max-w-[calc(100vw-16px)]";
const AGY_PERMISSION_ITEM_CLASS =
  "agy-overlay-item group w-full pr-2 pl-2 text-left text-compact cursor-pointer outline-none no-focus-ring transition-colors select-none flex items-center rounded-md py-1.5 gap-1.5 focus:bg-secondary focus:text-foreground data-[highlighted]:bg-secondary data-[highlighted]:text-foreground";

export function normalizePermissionMode(raw) {
  const s = String(raw || "").trim().toLowerCase();
  if (!s) return "Turbo";
  if (s === "turbo") return "Turbo";
  if (s === "auto" || s === "fast") return "Auto";
  if (
    s === "request review" ||
    s === "request-review" ||
    s === "default" ||
    s === "review" ||
    s === "manual review" ||
    s === "ask" ||
    s === "plan" ||
    s === "planning"
  ) {
    return "Request Review";
  }
  return "Turbo";
}

function findPermissionModeEntry(mode) {
  const norm = normalizePermissionMode(mode);
  return PERMISSION_MODES.find((m) => m.id === norm) || PERMISSION_MODES[2];
}

function readStoredPermissionMode() {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      const saved = window.localStorage.getItem(PERMISSION_STORAGE_KEY);
      if (saved) return normalizePermissionMode(saved);
    }
  } catch {}
  return "Turbo";
}

function applyGlassPanelStyles(el) {
  if (!el || !el.style) return;
  el.style.backgroundColor = AGY_GLASS_PANEL_STYLE.backgroundColor;
  el.style.border = AGY_GLASS_PANEL_STYLE.border;
  el.style.borderRadius = AGY_GLASS_PANEL_STYLE.borderRadius;
  el.style.padding = AGY_GLASS_PANEL_STYLE.padding;
  el.style.gap = AGY_GLASS_PANEL_STYLE.gap;
  el.style.boxShadow = AGY_GLASS_PANEL_STYLE.boxShadow;
  el.style.backdropFilter = AGY_GLASS_PANEL_STYLE.backdropFilter;
  el.style.webkitBackdropFilter = AGY_GLASS_PANEL_STYLE.backdropFilter;
  el.style.color = AGY_GLASS_PANEL_STYLE.color;
}

function createMaterialIconSvg(pathD, size = 18, extraClass = "shrink-0", viewBox = "0 -960 960 960") {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("viewBox", viewBox);
  svg.setAttribute("fill", "currentColor");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", extraClass);
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", pathD);
  svg.appendChild(path);
  return svg;
}

function createPermissionIconSvg(entry, size = 14) {
  return createMaterialIconSvg(entry.iconPath, size, "shrink-0");
}

function syncComposerSendOrVoiceLiveButton(btn, { hasContent = false, streaming = false } = {}) {
  if (!btn) return;
  btn.dataset.streaming = streaming ? "true" : "false";
  btn.dataset.running = streaming ? "true" : "false";
  const voiceIcon = btn.querySelector('[data-csg-voice-live-icon="1"]');
  let arrowIcon = btn.querySelector('[data-csg-send-arrow-icon="1"]');
  if (!arrowIcon) {
    const existingSvg = Array.from(btn.querySelectorAll("svg")).find(
      (s) => s.getAttribute("data-csg-voice-live-icon") !== "1" && s.getAttribute("data-csg-stop-icon") !== "1"
    );
    if (existingSvg) {
      existingSvg.setAttribute("data-csg-send-arrow-icon", "1");
      arrowIcon = existingSvg;
    }
  }
  let stopIcon = btn.querySelector('[data-csg-stop-icon="1"]');
  if (streaming) {
    if (!stopIcon && btn.ownerDocument) {
      const ns = "http://www.w3.org/2000/svg";
      stopIcon = btn.ownerDocument.createElementNS(ns, "svg");
      stopIcon.setAttribute("data-csg-stop-icon", "1");
      stopIcon.setAttribute("xmlns", ns);
      stopIcon.setAttribute("width", "14");
      stopIcon.setAttribute("height", "14");
      stopIcon.setAttribute("viewBox", "0 0 16 16");
      stopIcon.setAttribute("fill", "currentColor");
      stopIcon.setAttribute("aria-hidden", "true");
      stopIcon.setAttribute("class", "w-3.5 h-3.5");
      const rect = btn.ownerDocument.createElementNS(ns, "rect");
      rect.setAttribute("x", "3");
      rect.setAttribute("y", "3");
      rect.setAttribute("width", "10");
      rect.setAttribute("height", "10");
      rect.setAttribute("rx", "2");
      stopIcon.appendChild(rect);
      btn.appendChild(stopIcon);
    }
    btn.classList.add("is-running", "cursor-pointer");
    btn.classList.remove("cursor-not-allowed", "text-muted-foreground", "bg-secondary");
    btn.dataset.ready = "true";
    btn.dataset.mode = "stop";
    btn.removeAttribute("data-empty");
    btn.setAttribute("aria-label", "Stop");
    btn.disabled = false;
    btn.removeAttribute("aria-disabled");
    if (voiceIcon) voiceIcon.classList.add("hidden");
    if (arrowIcon) arrowIcon.classList.add("hidden");
    if (stopIcon) stopIcon.classList.remove("hidden");
    return;
  }
  btn.classList.remove("is-running");
  if (stopIcon) stopIcon.classList.add("hidden");
  if (hasContent) {
    btn.classList.remove("cursor-not-allowed", "text-muted-foreground", "bg-secondary");
    btn.classList.add("cursor-pointer");
    btn.dataset.ready = "true";
    btn.dataset.mode = "send";
    btn.setAttribute("data-empty", "0");
    btn.setAttribute("aria-label", "Send message");
    btn.disabled = false;
    btn.removeAttribute("aria-disabled");
    if (voiceIcon) voiceIcon.classList.add("hidden");
    if (arrowIcon) arrowIcon.classList.remove("hidden");
  } else if (voiceIcon) {
    btn.classList.remove("cursor-not-allowed");
    btn.classList.add("cursor-pointer");
    btn.dataset.ready = "false";
    btn.dataset.mode = "voice-live";
    btn.setAttribute("data-empty", "1");
    btn.setAttribute("aria-label", "Start Voice Live");
    btn.disabled = false;
    btn.removeAttribute("aria-disabled");
    voiceIcon.classList.remove("hidden");
    if (arrowIcon) arrowIcon.classList.add("hidden");
  } else {
    btn.classList.add("cursor-not-allowed", "text-muted-foreground", "bg-secondary");
    btn.classList.remove("cursor-pointer");
    btn.dataset.ready = "false";
    btn.dataset.mode = "send";
    btn.setAttribute("data-empty", "1");
    btn.setAttribute("aria-label", "Send message");
    btn.disabled = true;
    btn.setAttribute("aria-disabled", "true");
    if (arrowIcon) arrowIcon.classList.remove("hidden");
  }
}

function bindMenuKeyboardNav(menuEl, { onClose, triggerEl, getItems, inputEl } = {}) {
  if (!menuEl) return;
  const listItems = () => {
    if (typeof getItems === "function") return getItems();
    return Array.from(menuEl.querySelectorAll('[role="menuitem"], [role="menuitemradio"]')).filter((el) => !el.hidden && !el.disabled);
  };
  let activeIdx = -1;
  const setActive = (idx) => {
    const items = listItems();
    if (!items.length) {
      activeIdx = -1;
      return;
    }
    const next = ((idx % items.length) + items.length) % items.length;
    items.forEach((el, i) => {
      if (i === next) {
        el.setAttribute("data-highlighted", "");
        el.style.backgroundColor = "var(--secondary)";
      } else {
        el.removeAttribute("data-highlighted");
        el.style.backgroundColor = "";
      }
    });
    activeIdx = next;
    if (!inputEl && typeof items[next].focus === "function") {
      items[next].focus();
    } else if (typeof items[next].scrollIntoView === "function") {
      items[next].scrollIntoView({ block: "nearest" });
    }
  };
  menuEl.addEventListener("pointermove", (ev) => {
    const items = listItems();
    const hit = ev.target && typeof ev.target.closest === "function" ? ev.target.closest('[role="menuitem"], [role="menuitemradio"]') : null;
    if (!hit) return;
    const idx = items.indexOf(hit);
    if (idx >= 0 && idx !== activeIdx) setActive(idx);
  });
  menuEl.addEventListener("keydown", (ev) => {
    const items = listItems();
    if (ev.key === "ArrowDown") {
      ev.preventDefault();
      ev.stopPropagation();
      setActive(activeIdx + 1);
    } else if (ev.key === "ArrowUp") {
      ev.preventDefault();
      ev.stopPropagation();
      setActive(activeIdx <= 0 ? items.length - 1 : activeIdx - 1);
    } else if (ev.key === "Home") {
      if (inputEl && ev.target === inputEl) return;
      ev.preventDefault();
      setActive(0);
    } else if (ev.key === "End") {
      if (inputEl && ev.target === inputEl) return;
      ev.preventDefault();
      setActive(items.length - 1);
    } else if (ev.key === "Enter" || (ev.key === " " && !(inputEl && ev.target === inputEl))) {
      if (activeIdx >= 0 && items[activeIdx]) {
        ev.preventDefault();
        ev.stopPropagation();
        items[activeIdx].click();
      }
    } else if (ev.key === "Escape") {
      ev.preventDefault();
      ev.stopPropagation();
      if (typeof onClose === "function") onClose();
      if (triggerEl && typeof triggerEl.focus === "function") triggerEl.focus();
    }
  });
}

function shouldUseCustomComposer() {
  try {
    return typeof window !== "undefined" && Boolean(window.CSGVdomApplier?.shouldUseCustom?.("composer"));
  } catch {
    return false;
  }
}

export class CsgPermissionModeController {
  constructor(opts = {}) {
    this.apiBase = (opts.apiBase || "").replace(/\/+$/, "");
    this.mode = readStoredPermissionMode();
    this.menuEl = null;
    this.activeTrigger = null;
    this._bound = false;
    this._onCaptureClick = this._handleCaptureClick.bind(this);
    this._onDocKeydown = this._handleDocKeydown.bind(this);
    this._onDocOutsideClick = this._handleDocOutsideClick.bind(this);
  }

  getMode() {
    return this.mode;
  }

  _getTriggers() {
    if (typeof document === "undefined") return [];
    const selector = `[${PERM_TESTID_ATTR}="${PERM_TESTID_VALUE}"], #csg-composer-mode-btn, button[aria-label^="Agent permissions"]`;
    return Array.from(document.querySelectorAll(selector));
  }

  _matchTrigger(target) {
    if (!target || typeof target.closest !== "function") return null;
    const selector = `[${PERM_TESTID_ATTR}="${PERM_TESTID_VALUE}"], #csg-composer-mode-btn, button[aria-label^="Agent permissions"]`;
    return target.closest(selector);
  }

  syncAllTriggers() {
    const entry = findPermissionModeEntry(this.mode);
    const triggers = this._getTriggers();
    for (const btn of triggers) {
      this._syncTrigger(btn, entry);
    }
    const staticMenu = document.querySelector('[data-composer-menu="execution_mode_menu"]');
    if (staticMenu) {
      staticMenu.querySelectorAll("[data-mode-value]").forEach((el) => {
        const checked = normalizePermissionMode(el.dataset.modeValue) === entry.id;
        el.setAttribute("aria-checked", String(checked));
        el.style.color = checked ? "var(--foreground)" : "var(--secondary-foreground)";
        const chk = el.querySelector(".csg-check");
        if (chk) {
          chk.textContent = "";
          if (checked) {
            const checkSvg = createMaterialIconSvg(AGY_CHECK_PATH, 16, "shrink-0");
            checkSvg.setAttribute(PERM_TESTID_ATTR, "menu-item-check");
            chk.appendChild(checkSvg);
          }
        }
      });
    }
  }

  _syncTrigger(btn, entry) {
    if (!btn) return;
    btn.dataset.permissionMode = entry.id;
    btn.setAttribute("aria-label", `Agent permissions preset selector, current: ${entry.label}`);
    const labelEl = btn.querySelector("#csg-composer-mode-label") || btn.querySelector("span");
    if (labelEl) {
      labelEl.textContent = entry.label;
    }
    const svgs = btn.querySelectorAll("svg");
    if (svgs.length > 0) {
      const nextIcon = createPermissionIconSvg(entry);
      nextIcon.dataset.permissionIcon = entry.id;
      svgs[0].replaceWith(nextIcon);
    }
  }

  setMode(mode, { persist = true, notify = true } = {}) {
    const entry = findPermissionModeEntry(mode);
    this.mode = entry.id;
    if (typeof window !== "undefined") {
      window.__csgPermissionMode = entry.id;
    }
    this.syncAllTriggers();
    if (persist) {
      try {
        if (typeof window !== "undefined" && window.localStorage) {
          window.localStorage.setItem(PERMISSION_STORAGE_KEY, entry.id);
        }
      } catch {}
      if (typeof fetch === "function") {
        fetch(`${this.apiBase}/api/preferences`, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ permissionMode: entry.id })
        }).catch(() => {});
      }
    }
    if (notify && typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("csg:permission-mode-changed", {
        detail: { mode: entry.id, label: entry.label, description: entry.description }
      }));
      window.dispatchEvent(new CustomEvent("csg:mode-selected", {
        detail: { mode: entry.id, label: entry.label, desc: entry.description }
      }));
      dispatchComposerJs2Wasm(J2W_COMPOSER_NODE.permissionMode, J2W_EV_CLICK, {
        action: "permission_mode",
        mode: entry.id,
        label: entry.label
      });
    }
    return entry.id;
  }

  openMenu(triggerEl) {
    if (!triggerEl || typeof document === "undefined") return;
    if (typeof window !== "undefined") {
      window.CSGModelPop?.closeLivePicker?.();
      if (typeof window.csgChatBarSwitchers?.closePopover === "function") {
        window.csgChatBarSwitchers.closePopover();
      }
    }
    this.closeMenu();
    document.querySelectorAll(".csg-popover-menu, #csg-model-selector-panel, .csg-modelpop-live, .agy-effort-flyout").forEach((el) => el.remove());

    const menu = document.createElement("div");
    menu.id = "csg-exec-mode-menu";
    menu.className = AGY_PERMISSION_MENU_CLASS;
    menu.setAttribute("role", "menu");
    menu.setAttribute("aria-orientation", "vertical");
    menu.setAttribute("aria-label", "Local Permissions");
    menu.setAttribute(PERM_TESTID_ATTR, "permissions-menu");
    menu.dataset.side = "top";
    menu.dataset.align = "end";
    menu.dataset.permissionMenu = "true";
    menu.style.position = "fixed";
    menu.style.zIndex = "2147482600";
    menu.style.minWidth = "min(406px, calc(100vw - 16px))";
    menu.style.width = "min(406px, calc(100vw - 16px))";
    menu.style.maxWidth = "calc(100vw - 16px)";
    menu.style.maxHeight = "calc(100dvh - 16px)";
    menu.style.overflowY = "auto";
    menu.style.overflowX = "hidden";
    menu.style.boxSizing = "border-box";
    applyGlassPanelStyles(menu);

    const group = document.createElement("div");
    group.setAttribute("role", "group");
    group.setAttribute(PERM_TESTID_ATTR, "permissions-project-options");
    group.className = "flex flex-col";
    group.style.gap = "1px";

    const hdrRow = document.createElement("div");
    hdrRow.className = "flex items-center gap-1 select-none";
    hdrRow.style.padding = "0px 8px 4px 8px";

    const hdr = document.createElement("div");
    hdr.className = "text-muted-foreground font-medium select-none truncate";
    hdr.setAttribute("role", "presentation");
    hdr.style.fontSize = "12px";
    hdr.style.fontWeight = "450";
    hdr.style.lineHeight = "16px";
    hdr.style.color = "var(--muted-foreground)";
    hdr.textContent = "Local Permissions";
    hdrRow.appendChild(hdr);
    group.appendChild(hdrRow);

    const active = findPermissionModeEntry(this.mode);
    for (const entry of PERMISSION_MODES) {
      const checked = entry.id === active.id;
      const item = document.createElement("button");
      item.type = "button";
      item.className = AGY_PERMISSION_ITEM_CLASS;
      item.setAttribute("role", "menuitemradio");
      item.setAttribute("aria-checked", String(checked));
      item.setAttribute(PERM_TESTID_ATTR, entry.testid);
      item.dataset.permissionMode = entry.id;
      item.style.padding = "6px 8px";
      item.style.gap = "6px";
      item.style.borderRadius = "7px";
      item.style.minHeight = "46.5625px";
      item.style.border = "0";
      item.style.background = "transparent";
      item.style.fontSize = "13px";
      item.style.fontWeight = "350";
      item.style.lineHeight = "18.5714px";
      item.style.color = checked ? "var(--foreground)" : "var(--secondary-foreground)";

      const iconWrap = document.createElement("span");
      iconWrap.setAttribute("data-icon", "");
      iconWrap.className = "flex shrink-0 items-center justify-center";
      iconWrap.style.width = "18px";
      iconWrap.style.height = "18px";
      iconWrap.appendChild(createPermissionIconSvg(entry, 18));

      const textCol = document.createElement("span");
      textCol.className = "flex min-w-0 flex-col";

      const titleRow = document.createElement("span");
      titleRow.className = "flex items-center gap-1.5 min-w-0";

      const titleText = document.createElement("span");
      titleText.className = "truncate";
      titleText.textContent = entry.label;
      titleRow.appendChild(titleText);

      if (entry.badge) {
        const badgeOuter = document.createElement("span");
        badgeOuter.setAttribute(PERM_TESTID_ATTR, "permissions-default-tag");
        badgeOuter.setAttribute("data-csg-tooltip", "Default from Settings -> Permissions. Click to open Settings.");
        badgeOuter.className = "shrink-0 whitespace-nowrap";

        const badgeInner = document.createElement("span");
        badgeInner.className = "bg-secondary opacity-70 flex items-center gap-1 rounded-full px-1.5";
        badgeInner.style.fontSize = "12px";
        badgeInner.style.fontWeight = "350";
        badgeInner.style.lineHeight = "16px";
        badgeInner.style.height = "16px";
        badgeInner.style.color = "var(--foreground)";
        badgeInner.style.backgroundColor = "var(--secondary)";
        badgeInner.style.padding = "0 6px";

        const badgeLabel = document.createElement("span");
        badgeLabel.textContent = entry.badge;
        badgeInner.appendChild(badgeLabel);

        if (entry.hasInfoIcon) {
          badgeInner.appendChild(createMaterialIconSvg(AGY_INFO_CIRCLE_PATH, 12, "h-3 w-3 flex-none"));
        }
        badgeOuter.appendChild(badgeInner);

        const showTagTooltip = () => {
          this._hideTooltip();
          const tip = document.createElement("div");
          tip.className = "compact-tooltip csg-compact-tooltip agy-overlay surface-glass";
          tip.setAttribute("role", "tooltip");
          tip.setAttribute("data-csg-tooltip-popup", "1");
          tip.style.setProperty("z-index", "2147483500", "important");
          tip.textContent = "Default from Settings -> Permissions. Click to open Settings.";
          document.body.appendChild(tip);
          const br = badgeOuter.getBoundingClientRect();
          const tr = tip.getBoundingClientRect();
          const vv = window.visualViewport;
          const vw = (vv && vv.width) || window.innerWidth || 1280;
          const vh = (vv && vv.height) || window.innerHeight || 720;
          const vx = (vv && vv.offsetLeft) || 0;
          const vy = (vv && vv.offsetTop) || 0;
          const side = br.top - tr.height - 6 >= vy + 8 ? "top" : "bottom";
          const tipTop = side === "top" ? br.top - tr.height - 6 : br.bottom + 6;
          tip.setAttribute("data-side", side);
          tip.style.left = `${Math.round(Math.max(vx + 8, Math.min(br.left + br.width / 2 - tr.width / 2, vx + vw - tr.width - 8)))}px`;
          tip.style.top = `${Math.round(Math.max(vy + 8, Math.min(tipTop, Math.max(vy + 8, vy + vh - tr.height - 8))))}px`;
          this._tooltipEl = tip;
        };
        badgeOuter.addEventListener("mouseenter", showTagTooltip);
        badgeOuter.addEventListener("mouseleave", () => this._hideTooltip());
        badgeOuter.addEventListener("focus", showTagTooltip);
        badgeOuter.addEventListener("blur", () => this._hideTooltip());
        badgeOuter.addEventListener("click", (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          this.closeMenu();
          window.dispatchEvent(new CustomEvent("csg:open-settings", { detail: { tab: "permissions" } }));
        });
        titleRow.appendChild(badgeOuter);
      }

      const desc = document.createElement("span");
      desc.className = "truncate";
      desc.style.fontSize = "12px";
      desc.style.fontWeight = "350";
      desc.style.lineHeight = "16px";
      desc.style.color = "var(--muted-foreground)";
      desc.textContent = entry.description;

      textCol.append(titleRow, desc);

      const checkOuter = document.createElement("span");
      checkOuter.className = "ml-auto flex shrink-0 items-center justify-center";
      checkOuter.style.width = "16px";
      checkOuter.style.height = "16px";
      checkOuter.setAttribute("aria-hidden", "true");
      if (checked) {
        const checkSvg = createMaterialIconSvg(AGY_CHECK_PATH, 16, "shrink-0");
        checkSvg.setAttribute(PERM_TESTID_ATTR, "menu-item-check");
        checkOuter.appendChild(checkSvg);
      }

      item.append(iconWrap, textCol, checkOuter);
      item.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        this.setMode(entry.id, { persist: true, notify: true });
        this.closeMenu();
        triggerEl.focus();
      });
      group.appendChild(item);
    }

    menu.appendChild(group);
    bindMenuKeyboardNav(menu, {
      onClose: () => this.closeMenu(),
      triggerEl
    });

    document.body.appendChild(menu);
    const positionMenu = () => {
      if (!menu.isConnected || !triggerEl.isConnected) return;
      const rect = triggerEl.getBoundingClientRect();
      const vw = (window.visualViewport && window.visualViewport.width) || window.innerWidth || 1280;
      const vh = (window.visualViewport && window.visualViewport.height) || window.innerHeight || 720;
      const gap = 6;
      const margin = 8;
      const spaceAbove = rect.top - gap - margin;
      const spaceBelow = vh - rect.bottom - gap - margin;
      const openAbove = spaceAbove >= spaceBelow || spaceAbove >= 180;
      const availH = Math.max(120, Math.min(vh - margin * 2, openAbove ? spaceAbove : spaceBelow));
      menu.style.maxHeight = `${Math.round(availH)}px`;
      const menuRect = menu.getBoundingClientRect();
      const menuW = Math.min(vw - margin * 2, menu.offsetWidth || menuRect.width);
      const menuH = Math.min(availH, menu.offsetHeight || menuRect.height);
      const alignEnd = rect.right - menuW >= margin;
      if (alignEnd) {
        menu.dataset.align = "end";
        menu.style.left = "auto";
        menu.style.right = `${Math.round(Math.max(margin, vw - rect.right))}px`;
      } else {
        menu.dataset.align = "start";
        menu.style.left = `${margin}px`;
        menu.style.right = "auto";
      }
      if (openAbove) {
        menu.dataset.side = "top";
        menu.style.top = "auto";
        menu.style.bottom = `${Math.round(Math.max(margin, vh - rect.top + gap))}px`;
      } else {
        menu.dataset.side = "bottom";
        menu.style.bottom = "auto";
        menu.style.top = `${Math.round(Math.max(margin, Math.min(vh - menuH - margin, rect.bottom + gap)))}px`;
      }
      const origin = `${openAbove ? "bottom" : "top"} ${alignEnd ? "right" : "left"}`;
      menu.style.setProperty("--transform-origin", origin);
      menu.style.transformOrigin = origin;
    };
    positionMenu();
    this._onMenuResize = () => positionMenu();
    window.addEventListener("resize", this._onMenuResize);
    if (window.visualViewport && typeof window.visualViewport.addEventListener === "function") {
      window.visualViewport.addEventListener("resize", this._onMenuResize);
    }

    triggerEl.setAttribute("aria-expanded", "true");
    this.menuEl = menu;
    this.activeTrigger = triggerEl;
    if (typeof window !== "undefined") {
      window.CSGOverlayCoordinator?.claim?.("composer-popover", () => this.closeMenu());
    }
  }

  _hideTooltip() {
    if (this._tooltipEl) {
      this._tooltipEl.remove();
      this._tooltipEl = null;
    }
  }

  closeMenu() {
    this._hideTooltip();
    if (this._onMenuResize) {
      window.removeEventListener("resize", this._onMenuResize);
      if (window.visualViewport && typeof window.visualViewport.removeEventListener === "function") {
        window.visualViewport.removeEventListener("resize", this._onMenuResize);
      }
      this._onMenuResize = null;
    }
    const hadMenu = Boolean(this.menuEl);
    if (this.menuEl) {
      this.menuEl.remove();
      this.menuEl = null;
    }
    if (this.activeTrigger) {
      this.activeTrigger.setAttribute("aria-expanded", "false");
      this.activeTrigger = null;
    }
    if (hadMenu && typeof window !== "undefined") {
      window.CSGOverlayCoordinator?.release?.("composer-popover");
    }
  }

  _handleCaptureClick(ev) {
    const trigger = this._matchTrigger(ev.target);
    if (!trigger) return;
    ev.preventDefault();
    ev.stopPropagation();
    ev.stopImmediatePropagation();
    if (this.menuEl && this.activeTrigger === trigger) {
      this.closeMenu();
    } else {
      this.openMenu(trigger);
    }
  }

  _handleDocOutsideClick(ev) {
    if (!this.menuEl) return;
    if (this.menuEl.contains(ev.target)) return;
    if (this.activeTrigger && this.activeTrigger.contains(ev.target)) return;
    this.closeMenu();
  }

  _handleDocKeydown(ev) {
    if (ev.key === "Escape" && this.menuEl) {
      const trig = this.activeTrigger;
      this.closeMenu();
      if (trig) trig.focus();
    }
  }

  installStreamPayloadHook() {
    if (typeof window === "undefined" || typeof window.fetch !== "function") return;
    if (window.__csgPermissionFetchWrapped) return;
    const origFetch = window.fetch.bind(window);
    const self = this;
    window.fetch = function csgPermissionFetch(input, init) {
      try {
        const url = typeof input === "string" ? input : (input && typeof input.url === "string" ? input.url : "");
        const method = String((init && init.method) || "GET").toUpperCase();
        const isMessagePost = method === "POST" && (
          url.includes("/api/messages/stream") ||
          url.includes("/api/messages/send") ||
          url.includes("/api/messages/cross-project")
        );
        if (isMessagePost && init && typeof init.body === "string") {
          const parsed = JSON.parse(init.body);
          if (parsed && typeof parsed === "object") {
            let changed = false;
            if (!("permissionMode" in parsed)) {
              parsed.permissionMode = self.getMode();
              changed = true;
            }
            if (!("model" in parsed) && window.__csgSelectedModel) {
              parsed.model = window.__csgSelectedModel;
              changed = true;
            }
            if (!("thinkingEffort" in parsed) && window.__csgThinkingEffort) {
              parsed.thinkingEffort = window.__csgThinkingEffort;
              changed = true;
            }
            if (changed) {
              const nextInit = { ...init, body: JSON.stringify(parsed) };
              return origFetch(input, nextInit);
            }
          }
        }
      } catch {}
      return origFetch(input, init);
    };
    window.__csgPermissionFetchWrapped = true;
  }

  attach() {
    if (typeof document === "undefined") return this;
    if (typeof window !== "undefined") {
      window.__csgPermissionMode = this.mode;
    }
    this.syncAllTriggers();
    if (!this._bound) {
      document.addEventListener("click", this._onCaptureClick, true);
      document.addEventListener("click", this._onDocOutsideClick);
      document.addEventListener("keydown", this._onDocKeydown);
      window.addEventListener("csg:close-all-popovers", (ev) => {
        if (ev?.detail?.except !== "composer-popover") this.closeMenu();
      });
      this._bound = true;
    }
    this.installStreamPayloadHook();
    return this;
  }
}

/* ============================================================================
 * Wave 38c: Full Chat Bar Switchers & Dropdowns Controller
 * Wires Project picker (with No Project first + search filter), Branch/Env
 * switcher, Add Context (+) menu + file/folder attachment strip, Model picker
 * (with /api/models + localStorage persistence), Voice Mic (Web Speech API
 * + graceful fallback tooltip), and Send/Stop button toggle on #agent-input-box.
 * Uses verbatim Antigravity overlay classes and avoids literal testid/id
 * assignments so composer C-vs-JS identity stays 100% clean.
 * ============================================================================ */

const SWITCHER_PROJECT_KEY = "csg_active_project";
const SWITCHER_BRANCH_KEY = "csg_active_branch";
const SWITCHER_MODEL_KEY = "csg.selected.model";
const SWITCHER_EFFORT_KEY = "csg.thinking.effort";
const SWITCHER_MODEL_LOCK_KEY = "csg.model.lock";
const DEFAULT_THINKING_EFFORTS = Object.freeze(["Low", "Medium", "High"]);

const SWITCHER_FALLBACK_MODELS = Object.freeze([
  { family: "Orchestrator", label: "Orchestrator Gemini Neon Medium", id: "orchestrator-gemini-neon-medium", thinkingEfforts: ["Low", "Medium", "High"] },
  { family: "Orchestrator", label: "Orchestrator Gemini Neon High", id: "orchestrator-gemini-neon-high", thinkingEfforts: ["Low", "Medium", "High"] },
  { family: "Gemini", label: "Gemini Carbon Flash", id: "gemini-carbon-flash", thinkingEfforts: ["Low", "Medium", "High"] },
  { family: "Claude", label: "Claude Sonnet 5.5", id: "claude-sonnet-5.5", thinkingEfforts: ["Low", "Medium", "High"] },
  { family: "OpenAI", label: "GPT-5.2 Codex", id: "openai-gpt-5.2-codex", thinkingEfforts: ["Low", "Medium", "High"] }
]);

let csgGeminiGradientSeq = 0;

function createFourColorGeminiSparkleSvg(size = 14) {
  const SVG_NS = "http://www.w3.org/2000/svg";
  const uid = ++csgGeminiGradientSeq;
  const ids = {
    base: `csg-gem-base-${uid}`,
    r: `csg-gem-r-${uid}`,
    y: `csg-gem-y-${uid}`,
    g: `csg-gem-g-${uid}`,
    b: `csg-gem-b-${uid}`
  };
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("data-icon", "");
  svg.setAttribute("data-agy-model-logo", "gemini");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("class", "shrink-0 select-none agy-model-logo agy-gemini-logo");
  svg.style.display = "block";
  svg.style.width = `${size}px`;
  svg.style.height = `${size}px`;

  const defs = document.createElementNS(SVG_NS, "defs");
  const mkStop = (offset, color, opacity) => {
    const st = document.createElementNS(SVG_NS, "stop");
    st.setAttribute("offset", offset);
    st.setAttribute("stop-color", color);
    if (opacity !== undefined) st.setAttribute("stop-opacity", String(opacity));
    return st;
  };

  const lin = document.createElementNS(SVG_NS, "linearGradient");
  lin.setAttribute("id", ids.base);
  lin.setAttribute("x1", "0%");
  lin.setAttribute("y1", "0%");
  lin.setAttribute("x2", "100%");
  lin.setAttribute("y2", "100%");
  lin.append(
    mkStop("0%", "#EA4335"),
    mkStop("35%", "#FBBC04"),
    mkStop("68%", "#34A853"),
    mkStop("100%", "#4285F4")
  );
  defs.appendChild(lin);

  const radials = [
    { gradId: ids.r, cx: "50%", cy: "6%", r: "46%", c0: "#EA4335", c1: "#EA4335", mid: "45%", op: 0.85 },
    { gradId: ids.y, cx: "6%", cy: "50%", r: "46%", c0: "#FBBC04", c1: "#FBBC04", mid: "45%", op: 0.85 },
    { gradId: ids.g, cx: "50%", cy: "94%", r: "46%", c0: "#34A853", c1: "#34A853", mid: "45%", op: 0.85 },
    { gradId: ids.b, cx: "94%", cy: "50%", r: "46%", c0: "#4285F4", c1: "#4285F4", mid: "45%", op: 0.85 }
  ];
  for (const r of radials) {
    const rg = document.createElementNS(SVG_NS, "radialGradient");
    rg.setAttribute("id", r.gradId);
    rg.setAttribute("cx", r.cx);
    rg.setAttribute("cy", r.cy);
    rg.setAttribute("r", r.r);
    rg.append(
      mkStop("0%", r.c0),
      mkStop(r.mid, r.c1, r.op),
      mkStop("100%", r.c1, 0)
    );
    defs.appendChild(rg);
  }
  svg.appendChild(defs);

  const sparkleD = "M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z";
  for (const gradId of [ids.base, ids.r, ids.y, ids.g, ids.b]) {
    const p = document.createElementNS(SVG_NS, "path");
    p.setAttribute("d", sparkleD);
    p.setAttribute("fill", `url(#${gradId})`);
    svg.appendChild(p);
  }
  return svg;
}

/* Verbatim Antigravity Material Symbols paths from parity/dom/live_rip/{composer,usage}.html and captures/{09,11}_*.json */
const SWITCHER_ICONS = Object.freeze({
  folder: "M172.31-180Q142-180 121-201t-21-51.31V-707.69Q100-738 121-759t51.31-21H362q14.46,0 27.81,5.62T413-758.92L471.92-700H787.69Q818-700 839-679t21,51.31v375.38Q860-222 839-201t-51.31,21H172.31Zm0-60H787.69q5.39,0 8.85-3.46t3.46-8.85V-627.69q0-5.39-3.46-8.85T787.69-640H447.38l-76.54-76.54q-1.92-1.92-4.04-2.69T362.38-720H172.31q-5.39,0-8.85,3.46T160-707.69v455.38q0,5.39 3.46,8.85t8.85,3.46ZM160-240q0,0 0-3.46t0-8.85V-707.69q0-5.39 0-8.85t0-3.46t0,0.77t0,2.69V-640q0,0 0,3.46t0,8.85v375.38q0,5.39 0,8.85t0,3.46Z",
  noProject: "M852.92-220.08L800-273V-627.69q0-5.39-3.46-8.85T787.69-640H434l-80-80l-60-60h85.54l80,80H787.69Q818-700 839-679t21,51.31v375.38q0,9.08-1.62,17.23t-5.46,15ZM825.54-49.54L695.08-180H172.31Q142-180 121-201t-21-51.31V-707.69Q100-738 121-759t51.31-21H180l60,60H172.31q-5.39,0-8.85,3.46T160-707.69v455.38q0,5.39 3.46,8.85t8.85,3.46H635.08L64.93-810.77l42.15-42.15L868.31-91.69L825.54-49.54ZM395.69-480ZM577-497Z",
  computer: "M85.39-150.77q-12.77,0-21.38-8.62t-8.62-21.38T64-202.15t21.38-8.62H874.61q12.77,0 21.38,8.62t8.62,21.38T896-159.39t-21.38,8.62H85.39Zm86.92-100q-30.31,0-51.31-21t-21-51.31V-738.46q0-30.31 21-51.31t51.31-21H787.69q30.31,0 51.31,21t21,51.31v415.38q0,30.31-21,51.31t-51.31,21H172.31Zm0-60H787.69q4.62,0 8.46-3.85t3.85-8.46V-738.46q0-4.62-3.85-8.46t-8.46-3.85H172.31q-4.62,0-8.46,3.85T160-738.46v415.38q0,4.62 3.85,8.46t8.46,3.85Zm-12.31,0q0,0 0-3.85t0-8.46V-738.46q0-4.62 0-8.46t0-3.85t0,3.85t0,8.46v415.38q0,4.62 0,8.46t0,3.85Z",
  branch: "M450-180V-467.85l-210-210V-560H180V-780H400v60H282.15L510-492.15V-180H450ZM580.15-536.77l-43.38-43.38L677.85-720H560v-60H780v220H720V-677.85L580.15-536.77Z",
  search: "M380.77-335.39q-102.46,0-173.54-71.08T136.16-580t71.08-173.54t173.54-71.08t173.54,71.08T625.38-580q0,42.85-14.38,81.85t-38.38,67.85L802.77-200.15q8.31,8.31 8.5,20.88T802.77-158t-21.08,8.69T760.62-158L530.46-388.16q-30,24.77-69,38.77t-80.69,14Zm0-60q77.31,0 130.96-53.65T565.39-580T511.73-710.96T380.77-764.62T249.81-710.96T196.15-580t53.65,130.96t130.96,53.65Z",
  settings: "M435.69-100q-20.46,0-35.35-13.58T382.23-147l-9.77-74.85q-16.08-5.38-32.96-15.08t-30.19-20.77L240-228.23q-18.85,8.31-37.88,1.62t-29.58-24.31l-45.08-78.15q-10.54-17.61-6.08-37.27t20.46-32.42l59.92-45q-1.38-8.92-1.96-17.92t-0.58-17.92q0-8.54 0.58-17.35t1.96-19.27l-59.92-45q-16-12.77-20.27-32.61t6.27-37.46l44.69-77q10.54-17.23 29.58-24.11T240-731l68.92,29.08q14.46-11.46 30.89-20.96t32.27-15.27L382.23-813q3.23-19.85 18.11-33.42T435.69-860h88.61q20.46,0 35.35,13.58T577.77-813l9.77,75.23q18,6.54 32.58,15.27t29.42,20.58L720.39-731q18.85-8.31 37.88-1.42t29.58,24.11l44.69,77.38q10.54,17.61 6.08,37.27t-20.46,32.42l-61.46,46.15q2.15,9.69 2.35,18.12T759.23-480q0,8.15-0.38,16.58t-2.77,19.27l60.31,45.39q16,12.77 20.65,32.42t-5.88,37.27l-45.31,77.77Q775.31-233.69 756.08-227T718-228.62l-68.46-29.46q-14.85,11.85-30.31,20.96t-31.69,14.88L577.77-147q-3.23,19.85-18.11,33.42T524.31-100H435.69ZM440-160h78.62L533-267.15q30.62-8 55.96-22.73t48.88-37.88L737.23-286l39.38-68l-86.77-65.38q5-15.54 6.81-30.46T698.46-480q0-15.62-1.81-30.15t-6.81-29.69L777.38-606L738-674L637.46-631.62q-20.08-21.46-48.12-37.92t-56.73-23.31L520-800H440.62L427.38-693.23q-30.62,7.23-56.54,22.15t-49.46,38.46L222-674l-39.38,68L269-541.62q-5,14.23-7,29.62t-2,32.38Q260-464 262-449t6.62,29.62l-86,65.38L222-286l99-42q22.77,23.38 48.69,38.31T427-266.77L440-160Zm40.46-200q49.92,0 84.96-35.04T600.46-480t-35.04-84.96T480.46-600q-50.54,0-85.27,35.04T360.46-480t34.73,84.96T480.46-360ZM480-480Z",
  check: AGY_CHECK_PATH,
  attach: "M450-450H250q-12.75,0-21.37-8.63T220-480.01t8.62-21.37T250-510H450V-710q0-12.75 8.63-21.37T480.01-740t21.37,8.62T510-710v200H710q12.75,0 21.37,8.63T740-479.99t-8.62,21.37T710-450H510v200q0,12.75-8.63,21.37T479.99-220t-21.37-8.62T450-250V-450Z",
  attachFile: "M706.92-334.23q0,97.46-67.81,165.85T474.23-100q-97.46,0-165.46-68.38t-68-165.85V-693.85q0-69.23 48.08-117.69T406.15-860t117.31,48.46t48.08,117.69v340.38q0,40.61-28.35,69.35t-68.96,28.73t-69.35-28.54t-28.73-69.54V-704.61h60v351.15q0,16.08 10.81,27.08t26.89,11t26.89-11t10.81-27.08V-694.23q-0.62-44.31-30.85-75.04T406.15-800t-74.85,30.92t-30.54,75.23v359.61q-0.62,72.54 50.15,123.38T474.23-160q71.54,0 121.5-50.85t51.19-123.38V-704.61h60v370.38Z",
  mentionsAt: "M480-100q-78.77,0-148.11-29.96T211.23-211.23T129.96-331.89T100-480t29.96-148.11t81.27-120.65t120.65-81.27T480-860t148.11,29.96t120.65,81.27t81.27,120.65T860-480v48.77q0,54.77-37.62,93T730-300q-35.38,0-65.62-17.31t-47.77-47.62Q590.69-334 555.35-317T480-300q-74.92,0-127.46-52.54T300-480t52.54-127.46T480-660t127.46,52.54T660-480v48.77q0,29.46 20.27,50.35T730-360t49.73-20.88T800-431.23V-480q0-134-93-227T480-800T253-707T160-480t93,227t227,93H680v60H480Zm85-295q35-35 35-85t-35-85t-85-35t-85,35t-35,85t35,85t85,35t85-35Z",
  browserRing: "M375.46-372.46Q418.62-329.31 480-329.31t104.54-43.15T627.69-477T584.54-581.54T480-624.69T375.46-581.54T332.31-477t43.15,104.54ZM480-255.46q11.85,0 23.08-1.19t22.08-3.81L438.46-110.77Q299-126.62 204.89-230.08t-94.11-246.8q0-38.84 7.42-75.37t22.27-69.82l147.62,255.8q28.6,49.87 79.35,80.34T480-255.46Zm0.09-443.07q-73.82,0-131.04,42.92T269.69-546.23L183-695.92q50.77-68.61 127.78-109.46t169.23-40.85q91.3,0 167.76,40.23T775.38-698.54H480.09Zm337.83,73.85q15.46,33.92 23.38,71.04t7.92,76.78q0,142.99-93.61,246.31T524.15-110.77L671.97-366.3q13.86-23.98 21.71-52.12T701.54-477q0-43.33-15.15-80.66t-41.85-67.03H817.92Z",
  driveTriangle: "M276.39-140q-45.54,0-84.27-22.08t-61.19-60.61t-22.46-82.69t22.46-82.69L335.54-736.92q22.46-38.54 61.19-60.81T480-820t83.08,22.27t61,60.81L828.69-388.08q22.46,38.54 22.46,82.69t-22.46,82.69T767.5-162.08T683.61-140H276.39Zm0-60H483.77L338.85-450H237.77l-54.15,92.54q-14.77,24.54-14.27,52.58t14.27,52.19q13.77,24.54 38.81,38.62T276.39-200ZM480-326.54L552.23-450H407.77L480-326.54ZM553.69-200H683.61q28.92,0 53.27-14.08T776-252.69q14.77-24.15 14.77-52.19T776-357.46L671-536.77L514.46-266.54L553.69-200ZM272.23-510H586.69l49.85-85.77L571.39-706.92Q557-731.08 532.77-745.54T480-760q-28.92,0-53.46,14.27t-39.31,38.81L272.23-510Z",
  actionsBox96: "M34.8076 65.435L65.4348 34.8076C66.0368 34.2056 66.3375 33.4985 66.3371 32.6863C66.3375 31.8741 66.0368 31.167 65.4348 30.565C64.8328 29.963 64.1257 29.6622 63.3135 29.6627C62.5012 29.6622 61.7941 29.963 61.1921 30.565L30.565 61.1924C29.963 61.7944 29.6622 62.5015 29.6627 63.3137C29.6622 64.1259 29.963 64.833 30.565 65.435C31.167 66.037 31.8741 66.3378 32.6863 66.3373C33.4985 66.3378 34.2056 66.037 34.8076 65.435ZM21.2308 82C19.2101 82 17.4998 81.3 16.0998 79.9C14.6998 78.5 13.9998 76.7897 13.9998 74.769V21.231C13.9998 19.2103 14.6998 17.5 16.0998 16.1C17.4998 14.7 19.2101 14 21.2308 14H74.7688C76.7894 14 78.4997 14.7 79.8997 16.1C81.2997 17.5 81.9997 19.2103 81.9997 21.231V74.769C81.9997 76.7897 81.2997 78.5 79.8997 79.9C78.4997 81.3 76.7894 82 74.7688 82H21.2308ZM21.2308 76H74.7688C75.0768 76 75.3588 75.8717 75.6148 75.615C75.8714 75.359 75.9998 75.077 75.9998 74.769V21.231C75.9998 20.923 75.8714 20.641 75.6148 20.385C75.3588 20.1283 75.0768 20 74.7688 20H21.2308C20.9228 20 20.6408 20.1283 20.3848 20.385C20.1281 20.641 19.9998 20.923 19.9998 21.231V74.769C19.9998 75.077 20.1281 75.359 20.3848 75.615C20.6408 75.8717 20.9228 76 21.2308 76Z",
  terminal: "M160-160q-33 0-56.5-23.5T80-240v-480q0-33 23.5-56.5T160-800h640q33 0 56.5 23.5T880-720v480q0 33-23.5 56.5T800-160H160Zm0-80h640v-400H160v400Zm140-40-56-56 103-104-104-104 57-56 160 160-160 160Zm180 0v-80h240v80H480Z",
  usage: "M100-140v-60H860v60H100Zm40-115.38V-500H240v244.61H140Zm193.08,0V-700h100v444.61h-100Zm193.46,0V-580h100v324.61h-100Zm193.46,0V-820H820v564.61H720Z",
  lock: "M240-80q-33 0-56.5-23.5T160-160v-400q0-33 23.5-56.5T240-640h40v-80q0-83 58.5-141.5T480-920q83 0 141.5 58.5T680-720v80h40q33 0 56.5 23.5T800-560v400q0 33-23.5 56.5T720-80H240Zm0-80h480v-400H240v400Zm240-120q33 0 56.5-23.5T560-360q0-33-23.5-56.5T480-440q-33 0-56.5 23.5T400-360q0 33 23.5 56.5T480-280ZM360-640h240v-80q0-50-35-85t-85-35q-50 0-85 35t-35 85v80ZM240-160v-400 400Z",
  lockOpen: "M240-640h360v-80q0-50-35-85t-85-35q-50 0-85 35t-35 85h-80q0-83 58.5-141.5T480-920q83 0 141.5 58.5T680-720v80h40q33 0 56.5 23.5T800-560v400q0 33-23.5 56.5T720-80H240q-33 0-56.5-23.5T160-160v-400q0-33 23.5-56.5T240-640Zm0 480h480v-400H240v400Zm240-120q33 0 56.5-23.5T560-360q0-33-23.5-56.5T480-440q-33 0-56.5 23.5T400-360q0 33 23.5 56.5T480-280ZM240-160v-400 400Z",
  chevronRight: "M517.85-480L354.92-642.92q-8.31-8.31-8.5-20.88t8.5-21.27T376-693.77t21.08,8.69L576.85-505.31q5.62,5.62 7.92,11.85T587.08-480t-2.31,13.46t-7.92,11.85L397.08-274.92q-8.31,8.31-20.88,8.5t-21.27-8.5T346.23-296t8.69-21.08L517.85-480Z"
});

function createNewFolderIconSvg(size = 16) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("xmlns", ns);
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", "text-secondary-foreground shrink-0");
  const p1 = document.createElementNS(ns, "path");
  p1.setAttribute("d", "M4 18V6V10.3672V10V18ZM4.30775 19.5C3.80258 19.5 3.375 19.325 3.025 18.975C2.675 18.625 2.5 18.1974 2.5 17.6922V6.30775C2.5 5.80258 2.675 5.375 3.025 5.025C3.375 4.675 3.80258 4.5 4.30775 4.5H9.05C9.291 4.5 9.52275 4.54683 9.74525 4.6405C9.96758 4.734 10.1608 4.86283 10.325 5.027L11.798 6.5H19.6923C20.1974 6.5 20.625 6.675 20.975 7.025C21.325 7.375 21.5 7.80258 21.5 8.30775V10.3172C21.5 10.5301 21.4282 10.7083 21.2845 10.852C21.141 10.9955 20.9628 11.0672 20.75 11.0672C20.5372 11.0672 20.359 10.9955 20.2155 10.852C20.0718 10.7083 20 10.5301 20 10.3172V8.30775C20 8.21792 19.9712 8.14417 19.9135 8.0865C19.8558 8.02883 19.7821 8 19.6923 8H11.1845L9.1845 6H4.30775C4.21792 6 4.14417 6.02883 4.0865 6.0865C4.02883 6.14417 4 6.21792 4 6.30775V17.6922C4 17.7821 4.02883 17.8558 4.0865 17.9135C4.14417 17.9712 4.21792 18 4.30775 18H11.3942C11.6071 18 11.7853 18.0718 11.9288 18.2155C12.0724 18.359 12.1442 18.5372 12.1442 18.75C12.1442 18.9628 12.0724 19.141 11.9288 19.2845C11.7853 19.4282 11.6071 19.5 11.3942 19.5H4.30775Z");
  p1.setAttribute("fill", "currentColor");
  const p2 = document.createElementNS(ns, "path");
  p2.setAttribute("d", "M17.5 20V17.75H15.25C15.0372 17.75 14.859 17.6782 14.7155 17.5345C14.5718 17.391 14.5 17.2128 14.5 17C14.5 16.7872 14.5718 16.609 14.7155 16.4655C14.859 16.3218 15.0372 16.25 15.25 16.25H17.5V14C17.5 13.7872 17.5718 13.609 17.7155 13.4655C17.859 13.3218 18.0372 13.25 18.25 13.25C18.4628 13.25 18.641 13.3218 18.7845 13.4655C18.9282 13.609 19 13.7872 19 14V16.25H21.25C21.4628 16.25 21.641 16.3218 21.7845 16.4655C21.9282 16.609 22 16.7872 22 17C22 17.2128 21.9282 17.391 21.7845 17.5345C21.641 17.6782 21.4628 17.75 21.25 17.75H19V20C19 20.2128 18.9282 20.391 18.7845 20.5345C18.641 20.6782 18.4628 20.75 18.25 20.75C18.0372 20.75 17.859 20.6782 17.7155 20.5345C17.5718 20.391 17.5 20.2128 17.5 20Z");
  p2.setAttribute("fill", "currentColor");
  svg.append(p1, p2);
  return svg;
}

function createBranchIconSvg(size = 14) {
  return createMaterialIconSvg(SWITCHER_ICONS.branch, size, "shrink-0");
}

function createSwitcherIconSvg(pathD, size = 14) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("viewBox", "0 -960 960 960");
  svg.setAttribute("fill", "currentColor");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", "shrink-0");
  const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
  p.setAttribute("d", pathD);
  svg.appendChild(p);
  return svg;
}

function createMiniMaxLogoSvg(size = 14) {
  const SVG_NS = "http://www.w3.org/2000/svg";
  const uid = ++csgGeminiGradientSeq;
  const gradId = `csg-mm-g-${uid}`;
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("data-icon", "");
  svg.setAttribute("data-agy-model-logo", "minimax");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("class", "shrink-0 select-none");
  svg.style.display = "block";
  svg.style.width = `${size}px`;
  svg.style.height = `${size}px`;
  const defs = document.createElementNS(SVG_NS, "defs");
  const lg = document.createElementNS(SVG_NS, "linearGradient");
  lg.setAttribute("id", gradId);
  lg.setAttribute("x1", "0");
  lg.setAttribute("y1", "0");
  lg.setAttribute("x2", "1");
  lg.setAttribute("y2", "1");
  for (const [off, col] of [["0%", "#ff6b6b"], ["50%", "#e23b7c"], ["100%", "#7c3aed"]]) {
    const st = document.createElementNS(SVG_NS, "stop");
    st.setAttribute("offset", off);
    st.setAttribute("stop-color", col);
    lg.appendChild(st);
  }
  defs.appendChild(lg);
  svg.appendChild(defs);
  const bg = document.createElementNS(SVG_NS, "rect");
  bg.setAttribute("x", "0.5");
  bg.setAttribute("y", "0.5");
  bg.setAttribute("width", "23");
  bg.setAttribute("height", "23");
  bg.setAttribute("rx", "5");
  bg.setAttribute("fill", "#000000");
  svg.appendChild(bg);
  for (const [x, y, h] of [[3.5, 9, 6], [7.1, 6, 12], [10.7, 8, 8], [14.3, 4.5, 15], [17.9, 8.5, 7]]) {
    const r = document.createElementNS(SVG_NS, "rect");
    r.setAttribute("x", String(x));
    r.setAttribute("y", String(y));
    r.setAttribute("width", "2.4");
    r.setAttribute("height", String(h));
    r.setAttribute("rx", "1.2");
    r.setAttribute("fill", `url(#${gradId})`);
    svg.appendChild(r);
  }
  return svg;
}

/* Verbatim provider logos from /home/dev/.local/share/antigravity-patch/live.js @1191856-1215767 */
const VERBATIM_PROVIDER_PATHS = Object.freeze({
  claude: {
    fill: "#d97757",
    cls: "shrink-0 select-none agy-claude-logo",
    logo: "claude",
    d: "M4.71 15.96l4.72-2.65.08-.23-.08-.13h-.23l-.79-.05-2.69-.07-2.34-.1-2.26-.12-.57-.12-.53-.71.05-.35.48-.32.69.06 1.52.1 2.28.16 1.65.1 2.45.25h.39l.05-.16-.13-.1-.1-.09L7.2 9.48 4.65 7.79l-1.33-.97-.72-.49-.36-.46-.16-1 .65-.72.88.06.22.06.89.68 1.9 1.47 2.48 1.83.36.3.15-.1-.02-.08-.16-.27-1.35-2.44-1.44-2.48-.64-1.03-.17-.62c-.06-.25-.1-.47-.1-.73l.75-1.01.41-.13.99.13.42.36.62 1.41 1 2.22 1.55 3.02.45.9.24.83.09.25h.16v-.15l.13-1.7.24-2.1.23-2.69.08-.76.37-.9.74-.49.58.28.48.68-.07.44-.28 1.85-.56 2.9-.36 1.94h.21l.24-.24.98-1.3 1.65-2.06.73-.82.85-.9.54-.43h1.03l.76 1.13-.34 1.16-1.06 1.35-.88 1.14-1.26 1.7-.79 1.36.07.11.19-.02 2.85-.61 1.54-.28 1.84-.31.83.39.09.4-.33.81-1.97.48-2.31.46-3.44.81-.04.03.05.06 1.55.15.66.03h1.62l3.02.22.79.52.47.64-.08.48-1.21.62-1.64-.39-3.82-.91-1.31-.33h-.18v.11l1.09 1.07 2 1.81 2.51 2.33.13.58-.32.45-.34-.05-2.2-1.66-.85-.74-1.93-1.62h-.13v.17l.44.65 2.35 3.53.12 1.08-.17.35-.61.21-.67-.12-1.37-1.93-1.42-2.17-1.14-1.95-.14.08-.68 7.26-.32.37-.73.28-.61-.46-.32-.75.32-1.48.39-1.93.32-1.53.28-1.9.17-.63-.01-.04-.14.02-1.44 1.98-2.19 2.96-1.73 1.85-.41.17-.72-.37.07-.66.4-.59 2.4-3.05 1.44-1.89.94-1.09-.01-.16h-.06L6.3 18.23l-1.14.15-.49-.46.06-.75.23-.24 1.92-1.32z"
  },
  openai: {
    fill: "#10a37f",
    cls: "shrink-0 select-none agy-openai-logo",
    logo: "chatgpt",
    d: "M22.282 9.821a5.985 5.985 0 0 0-.516-4.91 6.046 6.046 0 0 0-6.51-2.9A6.065 6.065 0 0 0 4.981 4.18a5.985 5.985 0 0 0-3.998 2.9 6.046 6.046 0 0 0 .743 7.097 5.98 5.98 0 0 0 .51 4.911 6.051 6.051 0 0 0 6.515 2.9A5.985 5.985 0 0 0 13.26 24a6.056 6.056 0 0 0 5.772-4.206 5.99 5.99 0 0 0 3.997-2.9 6.056 6.056 0 0 0-.747-7.073zM13.26 22.43a4.476 4.476 0 0 1-2.876-1.04l.141-.081 4.779-2.758a.795.795 0 0 0 .392-.681v-6.737l2.02 1.168a.071.071 0 0 1 .038.052v5.583a4.504 4.504 0 0 1-4.494 4.494zM3.6 18.304a4.47 4.47 0 0 1-.535-3.014l.142.085 4.783 2.759a.771.771 0 0 0 .78 0l5.843-3.369v2.332a.08.08 0 0 1-.033.062L9.74 19.95a4.5 4.5 0 0 1-6.14-1.646zM2.34 7.896a4.485 4.485 0 0 1 2.366-1.973V11.6a.766.766 0 0 0 .388.676l5.815 3.355-2.02 1.168a.076.076 0 0 1-.071 0l-4.83-2.786A4.504 4.504 0 0 1 2.34 7.872zm16.597 3.855l-5.833-3.387L15.119 7.2a.076.076 0 0 1 .071 0l4.83 2.791a4.494 4.494 0 0 1-.676 8.105v-5.678a.79.79 0 0 0-.407-.667zm2.01-3.023l-.141-.085-4.774-2.782a.776.776 0 0 0-.785 0L9.409 9.23V6.897a.066.066 0 0 1 .028-.061l4.83-2.787a4.5 4.5 0 0 1 6.68 4.66zm-12.64 4.135l-2.02-1.164a.08.08 0 0 1-.038-.057V6.075a4.5 4.5 0 0 1 7.375-3.453l-.142.08L8.704 5.46a.795.795 0 0 0-.393.681zm1.097-2.365l2.602-1.5 2.607 1.5v2.999l-2.597 1.5-2.607-1.5z"
  },
  deepseek: {
    fill: "#4d6bfe",
    cls: "shrink-0 select-none agy-deepseek-logo",
    logo: "deepseek",
    d: "M21.4 10.6c-.9-.2-1.8.1-2.5.7-.4.3-.8.3-1.1 0-1.2-1.1-2.9-1.9-5.1-2.2-.8-.1-1.3-.7-1.1-1.5.2-.6.7-1 1.3-1 .5 0 .9-.4.9-.9s-.4-.9-.9-.9c-1.5 0-2.8 1-3.1 2.5-.1.6-.7 1.1-1.3 1.1-3.1.2-5.7 2.2-6.6 5.2-.5 1.8-.3 3.7.7 5.2.9 1.4 2.4 2.4 4.2 2.7 1.2.2 2.5.3 3.8.3 4.3 0 8.1-2 10.2-5.5.4-.7.8-1.5 1-2.3.3-.9.7-1.5 1.3-2 .4-.3.4-1-.1-1.2-.5-.2-1-.2-1.6-.2zM9.2 14.3c-.7 0-1.2-.5-1.2-1.2s.5-1.2 1.2-1.2 1.2.5 1.2 1.2-.5 1.2-1.2 1.2zm6.8 2.4c-1.2 1.5-3.1 2.3-5.2 2.3-1.1 0-2.2-.1-3.2-.4-.4-.1-.6-.5-.5-.9.1-.4.5-.6.9-.5.9.2 1.8.3 2.8.3 1.7 0 3.2-.6 4.1-1.7.3-.3.7-.4 1-.1.3.3.4.7.1 1z"
  },
  grok: {
    fill: "#a1a1aa",
    cls: "shrink-0 select-none agy-grok-logo",
    logo: "grok",
    fillRule: "evenodd",
    d: "M9.27 15.29l7.978-5.897c.391-.29.95-.177 1.137.272.98 2.369.542 5.215-1.41 7.169-1.951 1.954-4.667 2.382-7.149 1.406l-2.711 1.257c3.889 2.661 8.611 2.003 11.562-.953 2.341-2.344 3.066-5.539 2.388-8.42l.006.007c-.983-4.232.242-5.924 2.75-9.383.06-.082.12-.164.179-.248l-3.301 3.305v-.01L9.267 15.292M7.623 16.723c-2.792-2.67-2.31-6.801.071-9.184 1.761-1.763 4.647-2.483 7.166-1.425l2.705-1.25a7.808 7.808 0 00-1.829-1A8.975 8.975 0 005.984 5.83c-2.533 2.536-3.33 6.436-1.962 9.764 1.022 2.487-.653 4.246-2.34 6.022-.599.63-1.199 1.259-1.682 1.925l7.62-6.815"
  }
});

function createVerbatimProviderSvg(spec, size = 14) {
  const SVG_NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("data-icon", "");
  svg.setAttribute("data-agy-model-logo", spec.logo);
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", spec.fill);
  if (spec.fillRule) svg.setAttribute("fill-rule", spec.fillRule);
  svg.setAttribute("class", spec.cls);
  svg.style.display = "block";
  svg.style.width = `${size}px`;
  svg.style.height = `${size}px`;
  svg.style.color = spec.fill;
  const p = document.createElementNS(SVG_NS, "path");
  p.setAttribute("d", spec.d);
  svg.appendChild(p);
  return svg;
}

const KALI_LOGO_DATA_URI =
  "data:image/webp;base64,UklGRjQGAABXRUJQVlA4WAoAAAAQAAAAIwAAIwAAQUxQSMoCAAABoGjbtilJ2ufecNm2rUTZtq22bdu2bdu2bZtpR8S79+xGqP4gIiYAmQ12fHwUDACxZgcYbN8CKxaAFEwE0Re3wKL13FGQAolYg1nJddjvB/6+J2xBDEaVIoQr0m+QfPGjebAFEEQemYAwllMDPnDW06/1hcnP4OyG9kBpGZ3/ZNfry156MArJC5O1rBPafU5t+PH6S+76/o+Pz4HN71HWDMaRTCV/v++onfcu41dfbofNZ1SSnIHLWfnheetmz/vg/tv45WdFMHkczjS3oMvXdy3fvtPKhVsWr3+26YdX20Nyu59JXgqUfLN1y767r5i/dvFZbPj9FhjJ6U06Vg4Gdv160V7777Vq3v6/3fttbfmRsDndx1SKtyKEi56fe/BeOy874LID7mmqKl8Mm8usJjr+1BIGT1+15q53fqqq01SgDd8MgMkBRadff8sKiEHndz93zBoEz8ch2QRZLUpqfOBV/8ckL8kFxlprAMBiI70ya5q7w2TL1eI0BllU/XtxSAFEzP0MMtHz3XBBIOjwMV0mxwsQsrYQIRRVUf/n+UNnCCC5iLFWABhsplN651k5CeN2nW2yWYOM4ZbtIziDSUd6z28eSisPg/mfEaDlxF0vfOC1z3/864XOeIz86d40VcmAVf1gAIGZecP3jv9XNg5El6N37Yoz6b1TZf1gGAhGP6ukOuecd6w+ZUZbiMWh9CTTvAcCYHYNfeCV2fWv6zuhtIlKBvx1ACwQfY8pZY7qvONOuIYBfcDfS2AA9Kyhc857r6rqvXNKXY2bmHTKrxe07d25TVwiVyaVuQefHzkU3T+hNt46tWj6lClTJo1Aj+WHXfbA61/9VlZRWfbLp89etmdxtxjQ94TjFw8tmlBSPG7EwE6QaPN23QeOnTRz3vxZk8b079gyJoAIILF4IhELC7KbUCgUCoetILNYK8gqgIggV5EMeQJWUDggRAMAAJARAJ0BKiQAJAA+bSiSRaQiIZcd/ZhABsS2AGKD/j3TkMuHO6uSh82c5rbAeYD9Gv2O9Wb2AeTl1gHoJ/pL6ZnsXfuH6Pl2p/Wug/WB2BVGNIDSBfAOfNzY/SvsD/yz+xek77B/Qt/TcUw8fT6XPzuqPrZ3u+/1c8GplrlKli+SEHkcTtCxv8x29y8c0L0qJzxlxuoAAP71sUChI54yPcXyuxBLTLRja41uuq1NbgH4srDYQoYtQaRgkU+zg/d/pOw+sJUvjlh+ztPDq/Tzihw8+VNGRu+hoQ7y9tSbpke2emGa/443v/kc4gxIUm8vWhj45PM2nkHh8y9Ca56HU2Dak4j7k6BqpFRJ0dc6CHO0vSlPf8FID+0FKGSKVyV0SBRg+ASi+xwjaRUVQ9Yir5Hx9ab7dbtkWb1MYBr4YD8Itv/6BxtMbGNzdkDt+nLbhQQocj7C5ON+ps0HifYQxVNWeVP/YwOgHg12NIb9pmRF4rzOQ+ndQIs/W2GLiEyB17yNkKIqrb/tlIqtfuUyfywfiG8TlaUScqk48yrmdptPqWvtBnWfT65WElolSHbwTRm4RaXNjZo9jdhLnVweneBTn77Jek5gXNzTZhOEWzDMT2rsBmoVLxQovTVY631d2Qi0w9wVbGjjzr3AlOOHGrU+nzjEeNAIsMvgkpf0hDsYwjTpn0zbyPZ+4hcTjzAGR1/oCqikAwk2LMThyGNT5nL0yS5EuPfigTtAl8CTgCc9ATs3KZkuxgT4XMzeVdO6HXwp5hezv8ccX0rtPVuGwP/A2azs0Hf7t0hf5hmIemiTJRKQlH9i/4u4fYobzn5btPXsxk7gARZyAR3FVGLp0VP/nZWXYsB7CDbWn/4kQex4/CMPLMuQMLhzYeojRn/3h+GCt0Ar+L9Pn7118X45WfNgrNeO7uAs8wF/ohhkLBTjXxl/1rf7fef88rHYyWMYAbB3flhT2ccF1dZ+y6o+//ks8m8Bd3oSd0o+WR+J3RrMYpYqVaHX5yL8MgxEgM+KfhfvSBcBtnHe/n0iJjklpbTuaJcZSzEhyhcW9LnEPEILklmsdon+BH3zgzIw33h/z//7Qffgn/17K6hrZKCJpT0YAAAA";

function createKaliLogoImg(size = 14) {
  const img = document.createElement("img");
  img.src = KALI_LOGO_DATA_URI;
  img.setAttribute("data-icon", "");
  img.setAttribute("data-agy-model-logo", "kali");
  img.setAttribute("aria-hidden", "true");
  img.alt = "";
  img.width = size;
  img.height = size;
  img.draggable = false;
  img.className = "shrink-0 select-none";
  img.style.display = "block";
  img.style.width = `${size}px`;
  img.style.height = `${size}px`;
  img.style.objectFit = "contain";
  return img;
}

function createModelFamilyBadgeSvg(family, label) {
  const key = `${family || ""} ${label || ""}`.toLowerCase();
  if (key.includes("claude") || key.includes("anthropic")) return createVerbatimProviderSvg(VERBATIM_PROVIDER_PATHS.claude, 14);
  if (key.includes("openai") || key.includes("chatgpt") || key.includes("gpt-") || key.includes("codex") || /\bo[134]\b/.test(key)) {
    return createVerbatimProviderSvg(VERBATIM_PROVIDER_PATHS.openai, 14);
  }
  if (key.includes("kali")) return createKaliLogoImg(14);
  if (key.includes("minimax")) return createMiniMaxLogoSvg(14);
  if (key.includes("deepseek")) return createVerbatimProviderSvg(VERBATIM_PROVIDER_PATHS.deepseek, 14);
  if (key.includes("grok") || key.includes("xai")) return createVerbatimProviderSvg(VERBATIM_PROVIDER_PATHS.grok, 14);
  return createFourColorGeminiSparkleSvg(14);
}

const RAW_PROVIDER_PREFIX_RE = /^(?:antigravity\s+(?=orchestrator)|google\s+(?=gemini)|gemini\s+(?=gemini)|claude\s+(?=claude)|anthropic\s+(?=claude)|openai\s+(?=gpt|o[1-9])|minimax\s+(?=kali|minimax)|deepseek\s+(?=deepseek)|grok\s+(?=grok))/i;
const DUP_LEADING_WORD_RE = /^([a-z0-9]+)\s+\1\b/i;

function cleanModelDisplayLabel(raw) {
  let s = String(raw || "").trim();
  if (!s) return "";
  s = s.replace(RAW_PROVIDER_PREFIX_RE, "").trim();
  s = s.replace(DUP_LEADING_WORD_RE, "$1").trim();
  return s;
}

const DEFAULT_ORCHESTRATOR_VARIANT = "Gemini Neon Medium";
const ORCHESTRATOR_EXACT_RE = /^(?:model[_-])?orchestrator$/i;
const ORCHESTRATOR_PREFIX_RE = /^(?:model[_-])?orchestrator(?:[-_\s]+)(.+)$/i;

function formatOrchestratorVariant(raw) {
  let s = String(raw || "").replace(/\s+/g, " ").trim();
  if (!s) return "";
  s = s.replace(/^antigravity\s+/i, "").trim();
  const prefixed = s.match(ORCHESTRATOR_PREFIX_RE);
  if (prefixed) s = prefixed[1].trim();
  if (!s || ORCHESTRATOR_EXACT_RE.test(s)) return "";
  if (!/\s/.test(s) && /[-_]/.test(s)) {
    return s
      .split(/[-_]+/)
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
      .join(" ");
  }
  return s;
}

function normalizeModelRecord(m) {
  if (!m) return null;
  if (typeof m === "string") {
    const clean = cleanModelDisplayLabel(m);
    if (!clean) return null;
    const isOrchExact = ORCHESTRATOR_EXACT_RE.test(clean);
    const orchMatch = clean.match(ORCHESTRATOR_PREFIX_RE);
    if (isOrchExact || orchMatch) {
      const sub = (orchMatch ? formatOrchestratorVariant(orchMatch[1]) : "") || DEFAULT_ORCHESTRATOR_VARIANT;
      const full = `Orchestrator ${sub}`;
      return {
        family: "Orchestrator",
        variant: sub,
        primary: "Orchestrator",
        sub,
        id: m.trim(),
        label: full,
        full,
        thinkingEfforts: DEFAULT_THINKING_EFFORTS.slice()
      };
    }
    return {
      family: clean.split(/\s+/)[0] || "Model",
      variant: clean,
      primary: clean,
      sub: "",
      id: m.trim(),
      label: clean,
      full: clean,
      thinkingEfforts: DEFAULT_THINKING_EFFORTS.slice()
    };
  }
  const rawBase = String(m.label || m.name || m.variant || m.id || "").trim();
  if (!rawBase) return null;
  const clean = cleanModelDisplayLabel(rawBase);
  const rawFamily = String(m.family || m.provider || "").trim();
  const rawId = String(m.id || "").trim();
  const isOrchExact = ORCHESTRATOR_EXACT_RE.test(clean);
  const orchMatch = clean.match(ORCHESTRATOR_PREFIX_RE);
  const isOrchByMeta =
    isOrchExact ||
    Boolean(orchMatch) ||
    /^orchestrator$/i.test(rawFamily) ||
    ORCHESTRATOR_EXACT_RE.test(rawId) ||
    ORCHESTRATOR_PREFIX_RE.test(rawId);
  const family = isOrchByMeta
    ? "Orchestrator"
    : String(rawFamily || clean.split(/\s+/)[0] || "Model").trim();
  let primary = clean;
  let sub = "";
  if (isOrchByMeta) {
    primary = "Orchestrator";
    const candidates = [
      orchMatch ? orchMatch[1] : "",
      m.sub,
      m.sublabel,
      m.subtitle,
      m.variant,
      rawId
    ];
    for (const cand of candidates) {
      const parsed = formatOrchestratorVariant(cand);
      if (parsed) {
        sub = parsed;
        break;
      }
    }
    if (!sub) sub = DEFAULT_ORCHESTRATOR_VARIANT;
  } else {
    const explicitSub = cleanModelDisplayLabel(m.sub || m.sublabel || m.subtitle || "");
    if (explicitSub && !clean.toLowerCase().endsWith(explicitSub.toLowerCase())) {
      sub = explicitSub;
    }
  }
  const full = sub ? `${primary} ${sub}` : primary;
  const rawEfforts = Array.isArray(m.thinkingEfforts)
    ? m.thinkingEfforts.map((e) => (typeof e === "string" ? e : String(e?.label || e?.id || ""))).filter(Boolean)
    : [];
  const supportsEffort = rawEfforts.length > 0 || /orchestrator|neon|claude|gpt|codex|deepseek|o[134]/i.test(full);
  return {
    family,
    variant: sub || full,
    primary,
    sub,
    id: String(m.id || full),
    label: full,
    full,
    thinkingEfforts: rawEfforts.length > 0 ? rawEfforts : (supportsEffort ? DEFAULT_THINKING_EFFORTS.slice() : [])
  };
}

export class CsgChatBarSwitchersController {
  constructor(opts = {}) {
    this.apiBase = (opts.apiBase || "").replace(/\/+$/, "");
    this.activePopover = null;
    this.activeTrigger = null;
    this.activeKind = null;
    this.projects = [];
    this.branches = [];
    this.models = SWITCHER_FALLBACK_MODELS.map(normalizeModelRecord).filter(Boolean);
    this.activeProject = "";
    this.activeBranch = "";
    this.activeModel = "";
    this.activeEffort = "Medium";
    this.modelLocked = false;
    this.effortFlyout = null;
    this._effortFlyoutRow = null;
    this._effortCloseTimer = 0;
    this._vpBound = false;
    this._vpResizeObserver = null;
    this._vpRaf = 0;
    this.fileInput = null;
    this.folderInput = null;
    this.speechRec = null;
    this.recording = false;
    this.tooltipEl = null;
    this._tooltipTimer = 0;
    this._bound = false;
    this._onCaptureClick = this._handleCaptureClick.bind(this);
    this._onDocOutsideClick = this._handleDocOutsideClick.bind(this);
    this._onDocKeydown = this._handleDocKeydown.bind(this);
    this._onViewportChange = () => {
      if (this._vpRaf) {
        if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(this._vpRaf);
        this._vpRaf = 0;
      }
      if (this.activePopover && this.activeTrigger) {
        this._positionPopover(this.activePopover, this.activeTrigger);
      }
      if (this.effortFlyout && this._effortFlyoutRow) {
        this._positionEffortFlyout(this.effortFlyout, this._effortFlyoutRow);
      }
    };
    this._onLayoutResize = () => {
      if (this._vpRaf) return;
      if (typeof requestAnimationFrame === "function") {
        this._vpRaf = requestAnimationFrame(() => {
          this._vpRaf = 0;
          this._onViewportChange();
        });
      } else {
        this._onViewportChange();
      }
    };
  }

  _sel(testidVal) {
    return `[${PERM_TESTID_ATTR}="${testidVal}"]`;
  }

  _readSsrState() {
    try {
      const el = document.getElementById("__CSG_SSR_STATE__");
      if (el && el.textContent) return JSON.parse(el.textContent);
    } catch {}
    return null;
  }

  _isNeutralProject(raw) {
    const s = String(raw || "").trim().toLowerCase();
    return !s || s === "no project" || s === "project" || s === "select project";
  }

  _collectKnownProjects() {
    const names = [];
    const seen = new Set();
    const pushName = (raw) => {
      const name = String(raw || "").trim();
      if (this._isNeutralProject(name)) return;
      const key = name.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      names.push(name);
    };
    const hub = typeof window !== "undefined" ? window.csgRemoteHub?.getState?.() : null;
    if (hub && Array.isArray(hub.projects)) {
      for (const p of hub.projects) pushName(typeof p === "string" ? p : (p?.name || p?.title || p?.id));
    }
    const ssr = this._readSsrState();
    if (ssr && Array.isArray(ssr.projects)) {
      for (const p of ssr.projects) pushName(typeof p === "string" ? p : (p?.name || p?.title || p?.id));
    }
    for (const p of this.projects) pushName(p);
    if (this.activeProject) pushName(this.activeProject);
    if (typeof document !== "undefined") {
      document.querySelectorAll(this._sel("project-row-sidebar")).forEach((row) => {
        pushName(row.getAttribute("data-project-name") || row.getAttribute("data-project") || row.textContent);
      });
      const pillLabel = document.getElementById("csg-workspace-label");
      if (pillLabel && pillLabel.textContent) pushName(pillLabel.textContent);
    }
    return names;
  }

  async refreshProjects() {
    if (typeof fetch !== "function") return this._collectKnownProjects();
    try {
      const r = await fetch(`${this.apiBase}/api/projects`, { credentials: "include" });
      if (r.ok) {
        const data = await r.json().catch(() => null);
        const list = Array.isArray(data?.projects) ? data.projects : (Array.isArray(data) ? data : []);
        this.projects = list
          .map((p) => (typeof p === "string" ? p : String(p?.name || p?.title || p?.id || "")))
          .filter(Boolean);
      }
    } catch {}
    return this._collectKnownProjects();
  }

  _syncBranchVisibility() {
    if (typeof document === "undefined") return;
    const hasRealBranch = Boolean(this.activeProject && !this._isNeutralProject(this.activeProject) && this.activeBranch && this.branches.length > 0);
    const labelEl = document.getElementById("csg-branch-label") || document.getElementById("csg-composer-env-label");
    if (labelEl) labelEl.textContent = hasRealBranch ? this.activeBranch : "";
    const triggers = document.querySelectorAll(`#csg-branch-picker, ${this._sel("branch-pill-trigger")}, ${this._sel("environment-selector-trigger")}`);
    triggers.forEach((btn) => {
      btn.hidden = !hasRealBranch;
      btn.style.display = hasRealBranch ? "" : "none";
      btn.dataset.hasBranch = hasRealBranch ? "1" : "0";
      btn.dataset.activeBranch = hasRealBranch ? this.activeBranch : "";
      btn.setAttribute("aria-label", hasRealBranch ? `Select branch, current: ${this.activeBranch}` : "Select branch");
    });
    const envWrap = document.getElementById("csg-composer-env-wrap");
    if (envWrap) {
      envWrap.hidden = !hasRealBranch;
      envWrap.style.display = hasRealBranch ? "" : "none";
    }
  }

  async refreshBranches() {
    if (this._isNeutralProject(this.activeProject)) {
      this.branches = [];
      this.activeBranch = "";
      this._syncBranchVisibility();
      return this.branches;
    }
    const list = [];
    const seen = new Set();
    let current = "";
    const add = (b) => {
      const s = String(b || "").trim();
      if (!s || s.toLowerCase() === "local checkout") return;
      const k = s.toLowerCase();
      if (seen.has(k)) return;
      seen.add(k);
      list.push(s);
    };

    /* 1. Check in-browser Dusk VFS git state when available */
    try {
      const dusk = typeof window !== "undefined" ? (window.csgDuskRuntime || window.__csgDuskRuntime || null) : null;
      if (dusk && dusk.vfs && typeof dusk.vfs.readFile === "function") {
        const proj = this.activeProject;
        const candidates = [];
        const cwd = dusk.shell && typeof dusk.shell.getCwd === "function" ? String(dusk.shell.getCwd() || "") : "";
        if (cwd) candidates.push(cwd);
        if (proj.startsWith("/")) candidates.push(proj);
        else {
          candidates.push(`/home/user/${proj}`);
          candidates.push(`/${proj}`);
          candidates.push("/home/user/project");
        }
        for (const dir of candidates) {
          const cleanDir = dir.replace(/\/+$/, "") || "/";
          const headPath = cleanDir === "/" ? "/.git/HEAD" : `${cleanDir}/.git/HEAD`;
          try {
            const headText = String(await dusk.vfs.readFile(headPath) || "").trim();
            if (headText) {
              const refMatch = headText.match(/^ref:\s*refs\/heads\/(.+)$/);
              const cur = refMatch ? refMatch[1].trim() : headText.slice(0, 7);
              if (cur) {
                current = cur;
                add(cur);
              }
              if (typeof dusk.vfs.readdir === "function") {
                try {
                  const heads = await dusk.vfs.readdir(cleanDir === "/" ? "/.git/refs/heads" : `${cleanDir}/.git/refs/heads`);
                  if (Array.isArray(heads)) {
                    for (const h of heads) add(typeof h === "string" ? h : h?.name);
                  }
                } catch {}
              }
              break;
            }
          } catch {}
        }
      }
    } catch {}

    /* 2. Query daemon git branches endpoint */
    if (!list.length && typeof fetch === "function") {
      const qs = `?project=${encodeURIComponent(this.activeProject)}`;
      for (const ep of [`${this.apiBase}/api/git/branches${qs}`, `${this.apiBase}/api/branches${qs}`]) {
        try {
          const r = await fetch(ep, { credentials: "include" });
          if (r.ok) {
            const ct = String(r.headers?.get?.("content-type") || "");
            if (!ct.includes("json")) continue;
            const data = await r.json().catch(() => null);
            const raw = Array.isArray(data?.branches) ? data.branches : (Array.isArray(data) ? data : []);
            if (data?.current) {
              current = String(data.current).trim();
              add(current);
            }
            for (const b of raw) add(typeof b === "string" ? b : (b?.name || b?.branch || b?.ref));
            break;
          }
        } catch {}
      }
    }
    this.branches = list;
    if (list.length > 0) {
      let savedBranch = "";
      try { savedBranch = String(window.localStorage?.getItem(SWITCHER_BRANCH_KEY) || "").trim(); } catch {}
      this.activeBranch = (savedBranch && list.includes(savedBranch)) ? savedBranch : (current || list[0]);
    } else {
      this.activeBranch = "";
    }
    this._syncBranchVisibility();
    return this.branches;
  }

  _collectKnownModels() {
    const raw = [];
    if (typeof window !== "undefined" && Array.isArray(window.csgSyncedModels) && window.csgSyncedModels.length) {
      raw.push(...window.csgSyncedModels);
    }
    const ssr = this._readSsrState();
    if (ssr && Array.isArray(ssr.models) && ssr.models.length) {
      raw.push(...ssr.models);
    }
    if (raw.length === 0) return this.models.slice();
    const out = [];
    const seen = new Set();
    for (const item of raw) {
      const norm = normalizeModelRecord(item);
      if (!norm) continue;
      const k = norm.full.toLowerCase();
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(norm);
    }
    return out.length ? out : this.models.slice();
  }

  async refreshModels() {
    const isGuestNoRemote =
      typeof window !== "undefined" &&
      window.__CSG_SSR_STATE__ &&
      window.__CSG_SSR_STATE__.authenticated === false &&
      !window.__APP_CONFIG__;
    if (typeof fetch === "function" && !isGuestNoRemote) {
      try {
        const r = await fetch(`${this.apiBase}/api/models`, { credentials: "include" });
        if (r.ok) {
          const data = await r.json().catch(() => null);
          const list = Array.isArray(data?.models) ? data.models : (Array.isArray(data) ? data : []);
          const mapped = list.map(normalizeModelRecord).filter(Boolean);
          if (mapped.length) {
            this.models = mapped;
            if (typeof window !== "undefined") {
              window.csgSyncedModels = list;
            }
          }
        }
      } catch {}
    }
    return this._collectKnownModels();
  }

  _ensureHiddenInputs() {
    if (typeof document === "undefined") return;
    if (!this.fileInput) {
      const inp = document.createElement("input");
      inp.type = "file";
      inp.multiple = true;
      inp.className = "hidden";
      inp.setAttribute("aria-hidden", "true");
      inp.dataset.csgSwitcherFileInput = "1";
      inp.addEventListener("change", () => {
        const files = Array.from(inp.files || []);
        for (const file of files) {
          if (window.csgComposerPalette && typeof window.csgComposerPalette.uploadAttachment === "function") {
            window.csgComposerPalette.uploadAttachment(file).catch(() => {});
          }
          window.dispatchEvent(new CustomEvent("csg:composer:file-attached", { detail: { file, name: file.name, type: file.type, size: file.size } }));
        }
        inp.value = "";
      });
      document.body.appendChild(inp);
      this.fileInput = inp;
    }
    if (!this.folderInput) {
      const inp = document.createElement("input");
      inp.type = "file";
      inp.multiple = true;
      inp.setAttribute("webkitdirectory", "");
      inp.className = "hidden";
      inp.setAttribute("aria-hidden", "true");
      inp.dataset.csgSwitcherFolderInput = "1";
      inp.addEventListener("change", () => {
        const files = Array.from(inp.files || []);
        for (const file of files) {
          if (window.csgComposerPalette && typeof window.csgComposerPalette.uploadAttachment === "function") {
            window.csgComposerPalette.uploadAttachment(file).catch(() => {});
          }
        }
        inp.value = "";
      });
      document.body.appendChild(inp);
      this.folderInput = inp;
    }
  }

  _cancelEffortClose() {
    if (this._effortCloseTimer) {
      clearTimeout(this._effortCloseTimer);
      this._effortCloseTimer = 0;
    }
  }

  _scheduleEffortClose(delayMs = 180) {
    this._cancelEffortClose();
    if (!this.effortFlyout) return;
    const win = typeof window !== "undefined" ? window : globalThis;
    this._effortCloseTimer = win.setTimeout(() => {
      this._effortCloseTimer = 0;
      this.closeEffortFlyout();
    }, delayMs);
  }

  closeEffortFlyout() {
    this._cancelEffortClose();
    if (this.effortFlyout) {
      this.effortFlyout.remove();
      this.effortFlyout = null;
    }
    this._effortFlyoutRow = null;
  }

  _syncViewportListeners(active) {
    if (typeof window === "undefined") return;
    if (active && !this._vpBound) {
      window.addEventListener("resize", this._onViewportChange);
      window.addEventListener("scroll", this._onViewportChange, true);
      if (window.visualViewport && typeof window.visualViewport.addEventListener === "function") {
        window.visualViewport.addEventListener("resize", this._onViewportChange);
      }
      if (typeof ResizeObserver === "function") {
        this._vpResizeObserver = new ResizeObserver(this._onLayoutResize);
        const targets = [
          typeof document !== "undefined" ? document.body : null,
          typeof document !== "undefined" ? document.getElementById("main-sheet") : null,
          typeof document !== "undefined" ? document.getElementById("sidebar-pane-wrap") : null
        ];
        for (const t of targets) {
          if (t) {
            try { this._vpResizeObserver.observe(t); } catch {}
          }
        }
      }
      this._vpBound = true;
    } else if (!active && this._vpBound) {
      if (this._vpRaf) {
        if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(this._vpRaf);
        this._vpRaf = 0;
      }
      if (this._vpResizeObserver) {
        this._vpResizeObserver.disconnect();
        this._vpResizeObserver = null;
      }
      window.removeEventListener("resize", this._onViewportChange);
      window.removeEventListener("scroll", this._onViewportChange, true);
      if (window.visualViewport && typeof window.visualViewport.removeEventListener === "function") {
        window.visualViewport.removeEventListener("resize", this._onViewportChange);
      }
      this._vpBound = false;
    }
  }

  closePopover() {
    const hadPopover = Boolean(this.activePopover);
    this._syncViewportListeners(false);
    this.closeEffortFlyout();
    if (this.activePopover) {
      this.activePopover.remove();
      this.activePopover = null;
    }
    if (this.activeTrigger) {
      this.activeTrigger.setAttribute("aria-expanded", "false");
      this.activeTrigger = null;
    }
    this.activeKind = null;
    if (hadPopover && typeof window !== "undefined") {
      window.CSGOverlayCoordinator?.release?.("composer-popover");
    }
  }

  _positionPopover(menu, triggerEl) {
    if (!menu || !triggerEl) return;
    if (menu.parentNode !== document.body) {
      document.body.appendChild(menu);
    }
    menu.style.position = "fixed";
    menu.style.right = "auto";
    menu.style.bottom = "auto";
    const kind = (menu.dataset && menu.dataset.composerSwitcherMenu) || this.activeKind || "";
    const rect = triggerEl.getBoundingClientRect();
    const gap = 6;
    const menuW = menu.offsetWidth || menu.getBoundingClientRect().width;
    const menuH = menu.offsetHeight || menu.getBoundingClientRect().height;
    const vw = window.visualViewport?.width || window.innerWidth || 1280;
    const vh = window.visualViewport?.height || window.innerHeight || 720;
    const rawLeft = Math.round(rect.left);
    const leftPos = Math.max(8, Math.min(rawLeft, vw - menuW - 8));
    const align = rawLeft + menuW > vw - 8 ? "end" : "start";
    let side = "top";
    let topPos = Math.round(rect.top - menuH - gap);
    if (topPos < 8) {
      side = "bottom";
      topPos = Math.round(Math.min(vh - menuH - 8, rect.bottom + gap));
    }
    const origin = side === "top"
      ? (align === "end" ? "bottom right" : "bottom left")
      : (align === "end" ? "top right" : "top left");
    menu.setAttribute("data-side", side);
    menu.setAttribute("data-align", align);
    menu.style.setProperty("--transform-origin", origin);
    menu.style.setProperty("--csg-menu-enter-y", side === "top" ? "4px" : "-4px");
    menu.style.transformOrigin = origin;
    menu.style.left = `${leftPos}px`;
    menu.style.top = `${Math.max(8, topPos)}px`;
    this._syncViewportListeners(true);
  }

  _syncProjectIcon(cleared) {
    if (typeof document === "undefined") return;
    const triggers = document.querySelectorAll(`${this._sel("project-selector-trigger")}, #csg-workspace-picker, #csg-project-picker`);
    triggers.forEach((btn) => {
      btn.dataset.projectSelection = cleared ? "none" : "project";
      const labelEl = btn.querySelector("#csg-workspace-label, #csg-composer-workspace-label");
      const iconWrap = btn.querySelector('[data-icon="project"], [data-icon]') ||
        (btn.firstElementChild && btn.firstElementChild.tagName === "SPAN" && btn.firstElementChild !== labelEl
          ? btn.firstElementChild
          : null);
      const nextSvg = createMaterialIconSvg(
        cleared ? SWITCHER_ICONS.noProject : SWITCHER_ICONS.folder,
        16,
        "shrink-0 w-4 h-4"
      );
      nextSvg.setAttribute("data-project-icon", cleared ? "folder_off" : "folder");
      if (iconWrap) {
        iconWrap.setAttribute("data-icon", "project");
        iconWrap.replaceChildren(nextSvg);
      } else {
        const leadingSvg = btn.querySelector(":scope > svg:first-child");
        if (leadingSvg) leadingSvg.replaceWith(nextSvg);
      }
    });
  }

  setProject(name, { persist = true, notify = true } = {}) {
    const raw = String(name || "").trim();
    const cleared = this._isNeutralProject(raw);
    const disp = cleared ? "Select project" : raw;
    this.activeProject = cleared ? "" : raw;
    if (typeof window !== "undefined") {
      window.__csgActiveProject = this.activeProject;
    }
    const labelEl = document.getElementById("csg-workspace-label") || document.getElementById("csg-composer-workspace-label");
    if (labelEl) labelEl.textContent = disp;
    const triggers = document.querySelectorAll(`${this._sel("project-selector-trigger")}, #csg-workspace-picker, #csg-project-picker`);
    triggers.forEach((btn) => {
      btn.dataset.activeProject = this.activeProject;
      btn.setAttribute("aria-label", cleared ? "Select project" : `Select project, current: ${disp}`);
      const sp = btn.querySelector("#csg-workspace-label, #csg-composer-workspace-label");
      if (sp && sp !== labelEl) sp.textContent = disp;
    });
    this._syncProjectIcon(cleared);
    if (cleared) {
      this.branches = [];
      this.activeBranch = "";
      this._syncBranchVisibility();
    } else {
      this.refreshBranches().catch(() => {});
    }
    if (persist) {
      try {
        if (window.localStorage) {
          if (cleared) {
            window.localStorage.removeItem(SWITCHER_PROJECT_KEY);
            window.localStorage.removeItem(SWITCHER_BRANCH_KEY);
          } else {
            window.localStorage.setItem(SWITCHER_PROJECT_KEY, disp);
          }
        }
      } catch {}
    }
    if (notify && typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("csg:project-selected", {
        detail: { name: this.activeProject, label: disp, project: this.activeProject, id: this.activeProject, cleared }
      }));
      window.dispatchEvent(new CustomEvent("csg:project-switch", {
        detail: { project: this.activeProject, cleared }
      }));
    }
  }

  setBranch(branch, { persist = true, notify = true } = {}) {
    const val = String(branch || "").trim();
    this.activeBranch = val;
    if (typeof window !== "undefined") {
      window.__csgActiveBranch = val;
    }
    if (val && !this.branches.includes(val)) {
      this.branches.push(val);
    }
    this._syncBranchVisibility();
    if (persist) {
      try {
        if (window.localStorage) {
          if (val) window.localStorage.setItem(SWITCHER_BRANCH_KEY, val);
          else window.localStorage.removeItem(SWITCHER_BRANCH_KEY);
        }
      } catch {}
    }
    if (notify && typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("csg:branch-switch", { detail: { branch: val } }));
      window.dispatchEvent(new CustomEvent("csg:environment-selected", { detail: { branch: val, environment: val } }));
    }
  }

  setModel(entry, { persist = true, notify = true } = {}) {
    const norm = normalizeModelRecord(entry);
    if (!norm) return;
    this.activeModel = norm.full;
    if (typeof window !== "undefined") {
      window.__csgSelectedModel = norm.full;
    }
    const triggers = document.querySelectorAll(`#csg-model-selector-trigger, ${this._sel("model-selector-trigger")}, button[aria-label^="Select model"]`);
    triggers.forEach((btn) => {
      btn.dataset.selectedModel = norm.full;
      btn.setAttribute("data-model-selected", "true");
      btn.setAttribute("data-model-label", norm.full);
      btn.setAttribute("aria-label", `Select model, current: ${norm.full}`);
      const leadingIcon = btn.querySelector("[data-agy-model-logo]");
      const nextIcon = createModelFamilyBadgeSvg(norm.family, norm.full);
      if (leadingIcon && nextIcon) leadingIcon.replaceWith(nextIcon);
      const nestedLabel = btn.querySelector("#csg-composer-model-label");
      if (nestedLabel) {
        nestedLabel.textContent = norm.sub ? `${norm.primary} ` : (norm.primary || norm.label);
        if (norm.sub) {
          const subSpan = document.createElement("span");
          subSpan.id = "csg-composer-model-sublabel";
          subSpan.className = "opacity-70";
          subSpan.textContent = norm.sub;
          nestedLabel.appendChild(subSpan);
        }
      } else {
        const labelByAttr = btn.querySelector(this._sel("model-selector-trigger-label"));
        const labelByRole = btn.querySelector('[data-role="model-selector-trigger-label"]');
        const labelById = btn.querySelector("#model-selector-trigger-label");
        const primary = labelByAttr || labelByRole || labelById || btn.querySelector("span");
        const allSpans = Array.from(btn.querySelectorAll("span"));
        let subSpan =
          btn.querySelector("#csg-composer-model-sublabel") ||
          allSpans.find((sp) => sp !== primary && (!primary || !primary.contains(sp)) && sp.classList.contains("opacity-70")) ||
          allSpans.find((sp) => sp !== primary && (!primary || !primary.contains(sp)));
        if (primary && subSpan && primary.contains(subSpan)) {
          primary.textContent = norm.sub ? `${norm.primary} ` : (norm.primary || norm.label);
          if (norm.sub) {
            subSpan.className = "opacity-70";
            subSpan.textContent = norm.sub;
            primary.appendChild(subSpan);
          }
        } else if (primary) {
          primary.textContent = norm.primary || norm.label;
          if (subSpan) {
            subSpan.textContent = norm.sub || "";
          } else if (norm.sub) {
            subSpan = document.createElement("span");
            subSpan.className = "opacity-70";
            subSpan.textContent = norm.sub;
            primary.insertAdjacentElement("afterend", subSpan);
          }
        }
      }
      this.ensureModelTriggerChevron(btn);
    });
    if (persist) {
      try {
        if (window.localStorage) {
          window.localStorage.setItem(SWITCHER_MODEL_KEY, JSON.stringify(norm));
        }
      } catch {}
    }
    if (notify && typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("csg:model-selected", { detail: norm }));
      dispatchComposerJs2Wasm(J2W_COMPOSER_NODE.modelSelect, J2W_EV_CLICK, {
        action: "model_select",
        id: norm.id || "",
        label: norm.full || norm.label || ""
      });
    }
  }

  _createOverlayShell(kind, ariaLabel) {
    if (typeof window !== "undefined" && typeof window.csgPermissionController?.closeMenu === "function") {
      window.csgPermissionController.closeMenu();
    }
    this.closePopover();
    document.querySelectorAll(".csg-popover-menu").forEach((el) => el.remove());
    const menu = document.createElement("div");
    menu.id = "csg-exec-mode-menu";
    menu.className = AGY_PERMISSION_MENU_CLASS;
    menu.setAttribute("role", "menu");
    menu.setAttribute("aria-orientation", "vertical");
    menu.setAttribute("aria-label", ariaLabel);
    menu.dataset.composerSwitcherMenu = kind;
    menu.style.position = "fixed";
    menu.style.zIndex = "2147482600";
    menu.style.background = "var(--popover, var(--agy-theme-card, var(--card, #131317)))";
    menu.style.backdropFilter = "none";
    menu.style.webkitBackdropFilter = "none";
    return menu;
  }

  _buildMenuItem({ label, desc = "", iconSvg = null, checked = false, onSelect, dataAttrs = {} }) {
    const item = document.createElement("button");
    item.type = "button";
    item.className = AGY_PERMISSION_ITEM_CLASS;
    item.setAttribute("role", checked !== null ? "menuitemradio" : "menuitem");
    if (checked !== null) item.setAttribute("aria-checked", String(Boolean(checked)));
    for (const [k, v] of Object.entries(dataAttrs)) item.dataset[k] = String(v);

    const left = document.createElement("div");
    left.className = "flex items-center gap-2 min-w-0";
    if (iconSvg) {
      const iw = document.createElement("span");
      iw.className = "text-secondary-foreground shrink-0 flex items-center";
      iw.appendChild(iconSvg);
      left.appendChild(iw);
    }
    const tc = document.createElement("div");
    tc.className = "flex flex-col min-w-0";
    const t = document.createElement("span");
    t.className = "truncate text-foreground";
    t.textContent = label;
    tc.appendChild(t);
    if (desc) {
      const d = document.createElement("span");
      d.className = "text-xs text-muted-foreground truncate";
      d.textContent = desc;
      tc.appendChild(d);
    }
    left.appendChild(tc);

    item.appendChild(left);
    if (checked !== null) {
      const chk = document.createElement("span");
      chk.className = "shrink-0 text-foreground font-medium w-4 text-right";
      chk.setAttribute("aria-hidden", "true");
      chk.textContent = checked ? "\u2713" : "";
      item.appendChild(chk);
    }
    item.addEventListener("click", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      onSelect();
    });
    return item;
  }

  openProjectPicker(triggerEl) {
    const menu = this._createOverlayShell("project", "Select project");
    menu.style.width = "248px";
    menu.style.minWidth = "160px";
    menu.style.maxWidth = "80vw";
    applyGlassPanelStyles(menu);

    const searchRow = document.createElement("div");
    searchRow.setAttribute(PERM_TESTID_ATTR, "project-selector-search");
    searchRow.className = "flex items-center outline-none no-focus-ring shrink-0";
    searchRow.style.padding = "6px 12px 6px 10px";
    searchRow.style.gap = "6px";
    searchRow.style.margin = "-4px -4px 4px -4px";
    searchRow.style.borderBottom = "1px solid var(--border)";

    const searchIcon = createMaterialIconSvg(SWITCHER_ICONS.search, 16, "shrink-0");
    searchIcon.style.color = "var(--muted-foreground)";

    const search = document.createElement("input");
    search.type = "text";
    search.placeholder = "Search Projects";
    search.setAttribute("aria-label", "Search Projects");
    search.className = "w-full bg-transparent outline-none no-focus-ring";
    search.style.border = "0";
    search.style.boxShadow = "none";
    search.style.padding = "2px 0";
    search.style.fontSize = "13px";
    search.style.fontWeight = "350";
    search.style.lineHeight = "18.5714px";
    search.style.color = "var(--foreground)";
    searchRow.append(searchIcon, search);
    menu.appendChild(searchRow);

    const listWrap = document.createElement("div");
    listWrap.setAttribute(PERM_TESTID_ATTR, "project-selector-list");
    listWrap.className = "max-h-64 overflow-y-auto flex flex-col scrollbar-none";
    listWrap.style.gap = "1px";
    listWrap.style.margin = "0 -4px";
    listWrap.style.padding = "0 4px";
    menu.appendChild(listWrap);

    const buildProjectRow = ({ name, isNone = false, isActive = false }) => {
      const item = document.createElement("button");
      item.type = "button";
      item.setAttribute("role", "menuitem");
      item.setAttribute(PERM_TESTID_ATTR, isNone ? "project-selector-no-project" : "project-selector-item");
      if (!isNone) item.dataset.projectName = name;
      item.dataset.projectOption = name;
      item.className = "agy-overlay-item group w-full text-left cursor-pointer outline-none no-focus-ring transition-colors select-none flex items-center min-w-0";
      item.style.height = "26.5625px";
      item.style.padding = isNone ? "4px 8px 4px 6px" : "4px 8px";
      item.style.gap = "6px";
      item.style.borderRadius = "7px";
      item.style.border = "0";
      item.style.background = "transparent";
      item.style.fontSize = "13px";
      item.style.fontWeight = "350";
      item.style.lineHeight = "18.5714px";
      item.style.color = isActive ? "var(--foreground)" : "var(--secondary-foreground)";

      const iconWrap = document.createElement("span");
      iconWrap.setAttribute("data-icon", "");
      iconWrap.className = "relative inline-flex shrink-0";
      const iconSvg = createMaterialIconSvg(isNone ? SWITCHER_ICONS.noProject : SWITCHER_ICONS.folder, 16, "shrink-0 w-4 h-4");
      if (!isNone) iconSvg.setAttribute("data-project-icon", "folder");
      iconWrap.appendChild(iconSvg);

      const lbl = document.createElement("span");
      lbl.className = "truncate flex-1 min-w-0";
      lbl.textContent = name;

      const trailing = document.createElement("span");
      trailing.className = "ml-auto flex shrink-0 items-center";
      trailing.style.gap = "8px";

      const gear = document.createElement("span");
      gear.setAttribute("role", "button");
      gear.setAttribute("tabindex", "-1");
      gear.setAttribute(PERM_TESTID_ATTR, "project-selector-item-settings");
      gear.setAttribute("aria-label", "Project Settings");
      gear.className = "inline-flex items-center justify-center shrink-0 opacity-0 group-hover:opacity-100 group-data-[highlighted]:opacity-100 transition-opacity";
      gear.style.color = "var(--muted-foreground)";
      gear.appendChild(createMaterialIconSvg(SWITCHER_ICONS.settings, 14, "shrink-0"));
      gear.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        this.closePopover();
        window.dispatchEvent(new CustomEvent("csg:project-settings", { detail: { project: isNone ? "" : name } }));
      });
      trailing.appendChild(gear);

      if (isActive && !isNone) {
        const chkWrap = document.createElement("span");
        chkWrap.className = "flex shrink-0 items-center justify-center";
        const chkSvg = createMaterialIconSvg(SWITCHER_ICONS.check, 14, "shrink-0");
        chkSvg.setAttribute(PERM_TESTID_ATTR, "menu-item-check");
        chkWrap.appendChild(chkSvg);
        trailing.appendChild(chkWrap);
      }

      item.append(iconWrap, lbl, trailing);
      item.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        this.setProject(name, { persist: true, notify: true });
        this.closePopover();
        triggerEl.focus();
      });
      return item;
    };

    const mkSep = () => {
      const sep = document.createElement("div");
      sep.setAttribute("role", "separator");
      sep.style.height = "1px";
      sep.style.backgroundColor = "var(--border)";
      sep.style.margin = "4px -4px";
      return sep;
    };

    const newProjGroup = document.createElement("div");
    newProjGroup.setAttribute("role", "group");
    newProjGroup.className = "flex flex-col";
    newProjGroup.style.gap = "1px";
    const newProjBtn = document.createElement("button");
    newProjBtn.type = "button";
    newProjBtn.setAttribute("role", "menuitem");
    newProjBtn.className = "agy-overlay-item w-full text-left cursor-pointer outline-none no-focus-ring transition-colors select-none flex items-center";
    newProjBtn.style.height = "26.5625px";
    newProjBtn.style.padding = "4px 8px 4px 6px";
    newProjBtn.style.gap = "6px";
    newProjBtn.style.borderRadius = "7px";
    newProjBtn.style.border = "0";
    newProjBtn.style.background = "transparent";
    newProjBtn.style.fontSize = "13px";
    newProjBtn.style.fontWeight = "350";
    newProjBtn.style.lineHeight = "18.5714px";
    newProjBtn.style.color = "var(--secondary-foreground)";
    newProjBtn.dataset.workspaceAction = "new";
    const newProjLabel = document.createElement("span");
    newProjLabel.className = "truncate";
    newProjLabel.textContent = "New Project";
    newProjBtn.append(createNewFolderIconSvg(16), newProjLabel);
    newProjBtn.addEventListener("click", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      this.closePopover();
      window.dispatchEvent(new CustomEvent("csg:composer:new-project"));
    });
    newProjGroup.appendChild(newProjBtn);

    const noProjGroup = document.createElement("div");
    noProjGroup.setAttribute("role", "group");
    noProjGroup.className = "flex flex-col";
    noProjGroup.style.gap = "1px";
    noProjGroup.appendChild(buildProjectRow({
      name: "No Project",
      isNone: true,
      isActive: !this.activeProject
    }));

    menu.append(mkSep(), newProjGroup, mkSep(), noProjGroup);

    const renderList = (projNames) => {
      const q = search.value.trim().toLowerCase();
      const frag = document.createDocumentFragment();
      const activeName = this.activeProject || "";
      let count = 0;
      for (const name of projNames) {
        if (!name || name === "No Project") continue;
        if (q && !name.toLowerCase().includes(q)) continue;
        frag.appendChild(buildProjectRow({
          name,
          isNone: false,
          isActive: Boolean(activeName) && activeName.toLowerCase() === name.toLowerCase()
        }));
        count++;
      }
      if (!count) {
        const empty = document.createElement("div");
        empty.className = "px-2 py-1.5 text-[13px] text-muted-foreground";
        empty.textContent = "No matching projects";
        frag.appendChild(empty);
      }
      if (typeof listWrap.replaceChildren === "function") {
        listWrap.replaceChildren(frag);
      } else {
        listWrap.textContent = "";
        listWrap.appendChild(frag);
      }
    };

    let currentNames = this._collectKnownProjects();
    renderList(currentNames);
    search.addEventListener("input", () => renderList(currentNames));
    bindMenuKeyboardNav(menu, {
      onClose: () => this.closePopover(),
      triggerEl,
      inputEl: search
    });

    this._positionPopover(menu, triggerEl);
    triggerEl.setAttribute("aria-expanded", "true");
    this.activePopover = menu;
    this.activeTrigger = triggerEl;
    this.activeKind = "project";
    if (typeof window !== "undefined") {
      window.CSGOverlayCoordinator?.claim?.("composer-popover", () => this.closePopover());
    }
    search.focus();

    this.refreshProjects().then((fresh) => {
      if (this.activePopover !== menu) return;
      currentNames = fresh;
      renderList(currentNames);
      this._positionPopover(menu, triggerEl);
    }).catch(() => {});
  }

  openBranchPicker(triggerEl) {
    if (this._isNeutralProject(this.activeProject) || !this.branches.length) {
      this._syncBranchVisibility();
      return;
    }
    const menu = this._createOverlayShell("branch", "Select branch");
    applyGlassPanelStyles(menu);
    const hdr = document.createElement("div");
    hdr.className = "text-muted-foreground font-medium select-none";
    hdr.style.fontSize = "12px";
    hdr.style.fontWeight = "450";
    hdr.style.lineHeight = "16px";
    hdr.style.padding = "0 8px 4px 8px";
    hdr.style.color = "var(--muted-foreground)";
    hdr.textContent = "Branch / Environment";
    menu.appendChild(hdr);

    const listWrap = document.createElement("div");
    listWrap.className = "flex flex-col max-h-[220px] overflow-y-auto scrollbar-none";
    listWrap.style.gap = "1px";
    menu.appendChild(listWrap);

    const renderList = (branches) => {
      const frag = document.createDocumentFragment();
      for (const br of branches) {
        const isLocal = String(br || "").toLowerCase() === "local checkout";
        const row = this._buildMenuItem({
          label: br,
          iconSvg: isLocal ? createMaterialIconSvg(SWITCHER_ICONS.computer, 14, "shrink-0") : createBranchIconSvg(14),
          checked: this.activeBranch.toLowerCase() === br.toLowerCase(),
          dataAttrs: { branchOption: br },
          onSelect: () => {
            this.setBranch(br, { persist: true, notify: true });
            this.closePopover();
            triggerEl.focus();
          }
        });
        frag.appendChild(row);
      }
      if (typeof listWrap.replaceChildren === "function") {
        listWrap.replaceChildren(frag);
      } else {
        listWrap.textContent = "";
        listWrap.appendChild(frag);
      }
    };

    renderList(this.branches);
    bindMenuKeyboardNav(menu, {
      onClose: () => this.closePopover(),
      triggerEl
    });
    this._positionPopover(menu, triggerEl);
    triggerEl.setAttribute("aria-expanded", "true");
    this.activePopover = menu;
    this.activeTrigger = triggerEl;
    this.activeKind = "branch";
    if (typeof window !== "undefined") {
      window.CSGOverlayCoordinator?.claim?.("composer-popover", () => this.closePopover());
    }

    this.refreshBranches().then((fresh) => {
      if (this.activePopover !== menu) return;
      renderList(fresh);
      this._positionPopover(menu, triggerEl);
    }).catch(() => {});
  }

  openAddContextPicker(triggerEl) {
    this._ensureHiddenInputs();
    const menu = this._createOverlayShell("add-context", "Add Context");
    menu.style.width = "160px";
    menu.style.minWidth = "160px";
    menu.style.maxWidth = "160px";
    applyGlassPanelStyles(menu);

    const group = document.createElement("div");
    group.setAttribute("role", "group");
    group.className = "flex flex-col";
    group.style.gap = "1px";

    const hdr = document.createElement("div");
    hdr.className = "text-muted-foreground font-medium select-none";
    hdr.setAttribute("role", "presentation");
    hdr.style.padding = "0px 8px 4px 8px";
    hdr.style.fontSize = "12px";
    hdr.style.fontWeight = "450";
    hdr.style.lineHeight = "16px";
    hdr.style.color = "var(--muted-foreground)";
    hdr.textContent = "Add Context";
    group.appendChild(hdr);

    const promptEl = document.getElementById("csg-shell-prompt") || document.getElementById("csg-composer-input");
    const insertAndTrigger = (prefix) => {
      this.closePopover();
      if (!promptEl) return;
      const cur = "value" in promptEl && promptEl.tagName !== "DIV"
        ? String(promptEl.value || "")
        : String(promptEl.textContent || "");
      const sep = cur && !/\s$/.test(cur) ? " " : "";
      const next = `${cur}${sep}${prefix}`;
      if ("value" in promptEl && promptEl.tagName !== "DIV") {
        promptEl.value = next;
        promptEl.focus();
        try { promptEl.setSelectionRange(next.length, next.length); } catch {}
      } else {
        promptEl.textContent = next;
        promptEl.focus();
        try {
          const sel = window.getSelection?.();
          if (sel) {
            const r = document.createRange();
            r.selectNodeContents(promptEl);
            r.collapse(false);
            sel.removeAllRanges();
            sel.addRange(r);
          }
        } catch {}
      }
      promptEl.dispatchEvent(new Event("input", { bubbles: true }));
    };

    const items = [
      {
        label: "Files",
        icon: SWITCHER_ICONS.attachFile,
        viewBox: "0 -960 960 960",
        action: () => {
          this.closePopover();
          if (this.fileInput) this.fileInput.click();
        }
      },
      {
        label: "Folder",
        icon: SWITCHER_ICONS.folder,
        viewBox: "0 -960 960 960",
        action: () => {
          this.closePopover();
          if (this.folderInput) this.folderInput.click();
        }
      },
      {
        label: "Mentions",
        icon: SWITCHER_ICONS.mentionsAt,
        viewBox: "0 -960 960 960",
        action: () => insertAndTrigger("@")
      },
      {
        label: "Actions",
        icon: SWITCHER_ICONS.actionsBox96,
        viewBox: "0 0 96 96",
        action: () => insertAndTrigger("/")
      },
      {
        label: "Browser",
        icon: SWITCHER_ICONS.browserRing,
        viewBox: "0 -960 960 960",
        action: () => insertAndTrigger("/browser ")
      },
      {
        label: "Drive",
        badge: "Log in",
        icon: SWITCHER_ICONS.driveTriangle,
        viewBox: "0 -960 960 960",
        action: () => {
          this.closePopover();
          window.dispatchEvent(new CustomEvent("csg:composer:drive-login"));
        }
      }
    ];

    for (const it of items) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.setAttribute("role", "menuitem");
      btn.className = "agy-overlay-item group flex w-full items-center text-left hover:bg-secondary cursor-pointer border-0 bg-transparent outline-none select-none";
      btn.style.height = "26.5625px";
      btn.style.minHeight = "26.5625px";
      btn.style.padding = "4px 8px 4px 6px";
      btn.style.gap = "6px";
      btn.style.borderRadius = "7px";
      btn.style.fontSize = "13px";
      btn.style.lineHeight = "18.5714px";
      btn.style.fontWeight = "350";
      btn.style.color = "var(--secondary-foreground)";
      btn.dataset.contextOption = it.label;

      const iconSvg = createMaterialIconSvg(it.icon, 14, "shrink-0 text-secondary-foreground w-3.5 h-3.5", it.viewBox);
      btn.appendChild(iconSvg);

      const lbl = document.createElement("span");
      lbl.className = "truncate";
      lbl.textContent = it.label;
      btn.appendChild(lbl);

      if (it.badge) {
        const badge = document.createElement("span");
        badge.className = "ml-auto shrink-0";
        badge.style.color = "oklch(0.769 0.188 70.08)";
        badge.style.fontSize = "12px";
        badge.style.fontWeight = "350";
        badge.style.lineHeight = "16px";
        badge.style.paddingLeft = "12px";
        badge.textContent = it.badge;
        btn.appendChild(badge);
      }

      btn.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        dispatchComposerJs2Wasm(J2W_COMPOSER_NODE.addContextSelect, J2W_EV_CLICK, {
          option: String(it.label || ""),
          source: "add_context_picker"
        });
        it.action();
      });
      group.appendChild(btn);
    }

    menu.appendChild(group);
    bindMenuKeyboardNav(menu, {
      onClose: () => this.closePopover(),
      triggerEl
    });

    this._positionPopover(menu, triggerEl);
    triggerEl.setAttribute("aria-expanded", "true");
    this.activePopover = menu;
    this.activeTrigger = triggerEl;
    this.activeKind = "add-context";
    if (typeof window !== "undefined") {
      window.CSGOverlayCoordinator?.claim?.("composer-popover", () => this.closePopover());
    }
  }

  ensureModelTriggerChevron(btn) {
    if (!btn || typeof document === "undefined") return;
    const svgs = Array.from(btn.querySelectorAll("svg"));
    const hasTrailingChevron = svgs.some((s) => s.dataset.csgModelChevron === "1" || (!s.dataset.agyModelLogo && !s.classList.contains("agy-model-logo")));
    if (hasTrailingChevron) return;
    const NS = "http://www.w3.org/2000/svg";
    const chev = document.createElementNS(NS, "svg");
    chev.setAttribute("width", "14");
    chev.setAttribute("height", "14");
    chev.setAttribute("viewBox", "0 -960 960 960");
    chev.setAttribute("fill", "currentColor");
    chev.setAttribute("aria-hidden", "true");
    chev.setAttribute("class", "shrink-0");
    chev.dataset.csgModelChevron = "1";
    const p = document.createElementNS(NS, "path");
    p.setAttribute("d", "M466.54-375.23q-6.23-2.31-11.85-7.92L274.92-562.92q-8.31-8.31-8.5-20.88t8.5-21.27T296-613.77t21.08,8.69L480-442.15L642.92-605.08q8.31-8.31 20.88-8.5t21.27,8.5T693.77-584t-8.69,21.08L505.31-383.15q-5.62,5.62-11.85,7.92T480-372.92t-13.46-2.31Z");
    chev.appendChild(p);
    btn.appendChild(chev);
  }

  stripModelTriggerChevron(btn) {
    /* Kept as a compatibility method; real Antigravity composer.html renders a trailing 14x14 chevron. */
    this.ensureModelTriggerChevron(btn);
  }

  _hydrateActiveModelIfNeeded(convModelHint = "") {
    if (typeof document === "undefined") return;
    const triggers = document.querySelectorAll(`#csg-model-selector-trigger, ${this._sel("model-selector-trigger")}, button[aria-label^="Select model"]`);
    if (!triggers.length) return;
    const firstBtn = triggers[0];
    const currentText = String(firstBtn.textContent || "").replace(/\s+/g, " ").trim();
    const isPlaceholder = !currentText || /^(?:select model|no model selected)$/i.test(currentText);
    const isBareOrch = /^(?:antigravity\s+)?(?:model[_-])?orchestrator$/i.test(currentText);
    const hint = String(convModelHint || "").trim();
    if (!hint && !isPlaceholder && !isBareOrch) return;
    if (hint && this.modelLocked && !isPlaceholder && !isBareOrch) return;

    const known = this._collectKnownModels();
    const ssr = this._readSsrState();
    const ssrHint = String(
      ssr?.active_chat?.model_label ||
      ssr?.active_chat?.model ||
      ssr?.active_chat?.active_model ||
      ssr?.active_model ||
      ""
    ).trim();
    const effectiveHint = hint || ssrHint;
    let chosen = null;
    if (effectiveHint) {
      const low = effectiveHint.toLowerCase();
      chosen = known.find((m) => m && (
        String(m.id || "").toLowerCase() === low ||
        String(m.full || "").toLowerCase() === low ||
        String(m.label || "").toLowerCase() === low
      )) || normalizeModelRecord(effectiveHint);
    }
    if (!chosen && known.length) {
      chosen =
        known.find((m) => m && /orchestrator|neon/i.test(String(m.full || m.label || ""))) ||
        known[0];
    }
    if (chosen) {
      this.setModel(chosen, { persist: false, notify: false });
    }
  }

  setThinkingEffort(effort, { persist = true, notify = true } = {}) {
    const val = String(effort || "").trim() || "Medium";
    this.activeEffort = val;
    if (typeof window !== "undefined") {
      window.__csgThinkingEffort = val;
    }
    const triggers = document.querySelectorAll(`${this._sel("model-selector-trigger")}, button[aria-label^="Select model"]`);
    triggers.forEach((btn) => {
      btn.dataset.thinkingEffort = val;
    });
    if (persist) {
      try {
        if (window.localStorage) window.localStorage.setItem(SWITCHER_EFFORT_KEY, val);
      } catch {}
    }
    if (notify && typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("csg:thinking-effort-changed", { detail: { effort: val, model: this.activeModel } }));
    }
  }

  setModelLocked(locked, { persist = true, notify = true } = {}) {
    this.modelLocked = Boolean(locked);
    if (typeof window !== "undefined") {
      window.__csgModelLocked = this.modelLocked;
    }
    const triggers = document.querySelectorAll(`${this._sel("model-selector-trigger")}, button[aria-label^="Select model"]`);
    triggers.forEach((btn) => {
      btn.dataset.modelLocked = this.modelLocked ? "true" : "false";
    });
    if (persist) {
      try {
        if (window.localStorage) window.localStorage.setItem(SWITCHER_MODEL_LOCK_KEY, this.modelLocked ? "1" : "0");
      } catch {}
    }
    if (notify && typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("csg:model-lock-changed", { detail: { locked: this.modelLocked, model: this.activeModel } }));
    }
  }

  _positionEffortFlyout(flyout, rowEl) {
    if (!flyout || !rowEl) return;
    const rr = rowEl.getBoundingClientRect();
    const fr = flyout.getBoundingClientRect();
    const flyW = Math.max(flyout.offsetWidth || 0, fr.width || 0);
    const flyH = Math.max(flyout.offsetHeight || 0, fr.height || 0);
    const vw = window.visualViewport?.width || window.innerWidth || 1280;
    const vh = window.visualViewport?.height || window.innerHeight || 720;
    let side = "right";
    let leftPos = rr.right + 4;
    if (leftPos + flyW > vw - 8) {
      side = "left";
      leftPos = Math.max(8, rr.left - flyW - 4);
    }
    const topPos = Math.max(8, Math.min(rr.top, vh - flyH - 8));
    const valign = topPos < rr.top - 8 ? "up" : "down";
    const origin = (side === "left" ? "right " : "left ") + (valign === "up" ? "bottom" : "top");
    flyout.setAttribute("data-side", side);
    flyout.setAttribute("data-align", valign === "up" ? "end" : "start");
    flyout.setAttribute("data-valign", valign);
    flyout.style.setProperty("--transform-origin", origin);
    flyout.style.setProperty("--csg-menu-enter-y", "0px");
    flyout.style.transformOrigin = origin;
    flyout.style.left = `${Math.round(leftPos)}px`;
    flyout.style.top = `${Math.round(topPos)}px`;
  }

  openEffortFlyout(model, rowEl, triggerEl) {
    this._cancelEffortClose();
    if (this.effortFlyout && this._effortFlyoutRow === rowEl) {
      this._positionEffortFlyout(this.effortFlyout, rowEl);
      return;
    }
    this.closeEffortFlyout();
    const efforts = Array.isArray(model?.thinkingEfforts) && model.thinkingEfforts.length
      ? model.thinkingEfforts
      : [];
    if (!efforts.length || !rowEl) return;

    const flyout = document.createElement("div");
    flyout.className = `${AGY_PERMISSION_MENU_CLASS} agy-effort-flyout`;
    flyout.setAttribute("role", "menu");
    flyout.setAttribute("aria-label", `Reasoning Effort for ${model.label}`);
    flyout.dataset.agyEffortFlyout = "1";
    flyout.style.position = "fixed";
    flyout.style.setProperty("z-index", "2147482700", "important");
    flyout.style.minWidth = "150px";
    flyout.style.background = "var(--popover, var(--agy-theme-card, var(--card, #131317)))";
    flyout.style.backdropFilter = "none";
    flyout.style.webkitBackdropFilter = "none";
    flyout.style.visibility = "hidden";
    flyout.style.animation = "none";
    flyout.addEventListener("mouseenter", () => this._cancelEffortClose());
    flyout.addEventListener("mouseleave", () => this._scheduleEffortClose(180));

    const hdr = document.createElement("div");
    hdr.className = "text-xs px-2 pb-1 text-muted-foreground font-medium select-none";
    hdr.textContent = "Reasoning Effort";
    flyout.appendChild(hdr);

    for (const eff of efforts) {
      const checked = this.activeEffort.toLowerCase() === String(eff).toLowerCase();
      flyout.appendChild(this._buildMenuItem({
        label: eff,
        checked,
        dataAttrs: { effortOption: eff },
        onSelect: () => {
          this.setModel(model, { persist: true, notify: true });
          this.setThinkingEffort(eff, { persist: true, notify: true });
          this.closePopover();
          if (triggerEl) triggerEl.focus();
        }
      }));
    }

    document.body.appendChild(flyout);
    this._positionEffortFlyout(flyout, rowEl);
    flyout.style.animation = "";
    flyout.style.visibility = "";
    this.effortFlyout = flyout;
    this._effortFlyoutRow = rowEl;
  }

  openModelPicker(triggerEl) {
    const menu = this._createOverlayShell("model", "Select model");
    menu.addEventListener("mouseleave", () => this._scheduleEffortClose(180));

    const listWrap = document.createElement("div");
    listWrap.className = "flex flex-col gap-px max-h-[260px] overflow-y-auto";
    menu.appendChild(listWrap);

    const renderList = (models) => {
      listWrap.textContent = "";
      const activeLower = (this.activeModel || "").toLowerCase();
      for (const m of models) {
        const displayLabel = m.label || m.full;
        const checked = activeLower ? displayLabel.toLowerCase() === activeLower : false;
        const hasEfforts = Array.isArray(m.thinkingEfforts) && m.thinkingEfforts.length > 0;
        const row = this._buildMenuItem({
          label: displayLabel,
          iconSvg: createModelFamilyBadgeSvg(m.family, displayLabel),
          checked,
          dataAttrs: { modelOption: displayLabel },
          onSelect: () => {
            this.setModel(m, { persist: true, notify: true });
            this.closePopover();
            triggerEl.focus();
          }
        });
        if (hasEfforts) {
          const effBtn = document.createElement("span");
          effBtn.className = "ml-1 inline-flex items-center gap-0.5 text-xs text-muted-foreground hover:text-foreground shrink-0";
          effBtn.dataset.effortTrigger = displayLabel;
          if (checked && this.activeEffort) {
            const effTxt = document.createElement("span");
            effTxt.textContent = this.activeEffort;
            effBtn.appendChild(effTxt);
          }
          effBtn.appendChild(createSwitcherIconSvg(SWITCHER_ICONS.chevronRight, 12));
          effBtn.addEventListener("click", (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            this._cancelEffortClose();
            this.openEffortFlyout(m, row, triggerEl);
          });
          row.appendChild(effBtn);
          row.addEventListener("mouseenter", () => {
            this._cancelEffortClose();
            this.openEffortFlyout(m, row, triggerEl);
          });
          row.addEventListener("mouseleave", () => this._scheduleEffortClose(180));
        } else {
          row.addEventListener("mouseenter", () => this._scheduleEffortClose(180));
        }
        listWrap.appendChild(row);
      }
    };

    renderList(this._collectKnownModels());

    const sep = document.createElement("div");
    sep.className = "h-px bg-border my-1 -mx-1";
    sep.setAttribute("role", "separator");
    menu.appendChild(sep);

    menu.appendChild(this._buildMenuItem({
      label: "View Usage",
      iconSvg: createSwitcherIconSvg(SWITCHER_ICONS.usage, 14),
      checked: null,
      dataAttrs: { modelAction: "view-usage" },
      onSelect: () => {
        this.closePopover();
        if (typeof window !== "undefined" && typeof window.csgToggleUsagePopover === "function") {
          window.csgToggleUsagePopover();
        } else if (typeof window !== "undefined" && typeof window.CSGProfileDropdown?.toggleUsage === "function") {
          window.CSGProfileDropdown.toggleUsage();
        } else {
          window.dispatchEvent(new CustomEvent("csg:open-settings", { detail: { tab: "usage" } }));
        }
      }
    }));

    this._positionPopover(menu, triggerEl);
    triggerEl.setAttribute("aria-expanded", "true");
    this.activePopover = menu;
    this.activeTrigger = triggerEl;
    this.activeKind = "model";
    if (typeof window !== "undefined") {
      window.CSGOverlayCoordinator?.claim?.("composer-popover", () => this.closePopover());
    }

    this.refreshModels().then((fresh) => {
      if (this.activePopover !== menu) return;
      renderList(fresh);
      this._positionPopover(menu, triggerEl);
    }).catch(() => {});
  }

  _showMicTooltip(anchorEl, text) {
    if (this.tooltipEl) this.tooltipEl.remove();
    if (this._tooltipTimer) {
      clearTimeout(this._tooltipTimer);
      this._tooltipTimer = null;
    }
    /* Suppress hover .compact-tooltip while status toast is open so "Voice input" never overlaps */
    anchorEl.setAttribute("data-csg-tooltip-suppressed", "1");
    if (typeof window !== "undefined" && typeof window.__csgHideCompactTooltip === "function") {
      window.__csgHideCompactTooltip();
    }
    const prevTooltipAttr = anchorEl.getAttribute("data-csg-tooltip");
    if (prevTooltipAttr !== null) {
      anchorEl.dataset.csgSavedTooltip = prevTooltipAttr;
      anchorEl.removeAttribute("data-csg-tooltip");
    }
    document.querySelectorAll('#csg-compact-tooltip, [data-csg-tooltip-popup="1"]').forEach((el) => {
      el.hidden = true;
      el.removeAttribute("data-open");
      el.setAttribute("data-closed", "");
    });
    const tip = document.createElement("div");
    tip.setAttribute("role", "status");
    tip.className = "agy-overlay surface-glass bg-card text-foreground border border-border rounded-lg px-2.5 py-1.5 text-xs shadow-md";
    tip.style.position = "fixed";
    tip.style.zIndex = "2147483500";
    tip.textContent = text;
    document.body.appendChild(tip);
    const r = anchorEl.getBoundingClientRect();
    const tr = tip.getBoundingClientRect();
    tip.style.left = `${Math.round(Math.max(8, r.right - tr.width))}px`;
    tip.style.top = `${Math.round(Math.max(8, r.top - tr.height - 6))}px`;
    this.tooltipEl = tip;
    const dismiss = () => {
      if (this._tooltipTimer) {
        clearTimeout(this._tooltipTimer);
        this._tooltipTimer = null;
      }
      if (this.tooltipEl === tip) {
        tip.remove();
        this.tooltipEl = null;
      }
      anchorEl.removeAttribute("data-csg-tooltip-suppressed");
      if (anchorEl.dataset.csgSavedTooltip !== undefined) {
        anchorEl.setAttribute("data-csg-tooltip", anchorEl.dataset.csgSavedTooltip);
        delete anchorEl.dataset.csgSavedTooltip;
      }
      anchorEl.removeEventListener("mouseleave", dismiss);
      anchorEl.removeEventListener("blur", dismiss);
    };
    anchorEl.addEventListener("mouseleave", dismiss, { once: true });
    anchorEl.addEventListener("blur", dismiss, { once: true });
    this._tooltipTimer = window.setTimeout(dismiss, 2600);
  }

  toggleVoiceMic(micBtn) {
    const SR = typeof window !== "undefined" ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;
    const setVoiceRecordingAttr = (active) => {
      const html = document.documentElement;
      if (!html) return;
      if (active) html.setAttribute("data-agy-voice", "recording");
      else if (html.getAttribute("data-agy-voice") === "recording") html.removeAttribute("data-agy-voice");
    };
    if (!SR) {
      micBtn.dataset.recording = "false";
      micBtn.setAttribute("aria-pressed", "false");
      setVoiceRecordingAttr(false);
      this._showMicTooltip(micBtn, "Voice dictation is unavailable in this browser.");
      return false;
    }
    if (this.recording && this.speechRec) {
      try { this.speechRec.stop(); } catch {}
      this.recording = false;
      micBtn.dataset.recording = "false";
      micBtn.setAttribute("aria-pressed", "false");
      micBtn.classList.remove("text-primary", "bg-secondary");
      setVoiceRecordingAttr(false);
      return false;
    }
    const rec = new SR();
    rec.continuous = false;
    rec.interimResults = false;
    rec.lang = "en-US";
    const promptEl = document.getElementById("csg-shell-prompt") || document.getElementById("csg-composer-input");
    rec.onresult = (ev) => {
      const transcript = Array.from(ev.results || []).map((r) => r[0]?.transcript || "").join(" ").trim();
      if (transcript && promptEl) {
        const cur = "value" in promptEl && promptEl.tagName !== "DIV"
          ? String(promptEl.value || "")
          : String(promptEl.textContent || "");
        const next = cur ? `${cur} ${transcript}` : transcript;
        if ("value" in promptEl && promptEl.tagName !== "DIV") promptEl.value = next;
        else promptEl.textContent = next;
        promptEl.focus();
        promptEl.dispatchEvent(new Event("input", { bubbles: true }));
      }
    };
    const reset = () => {
      this.recording = false;
      this.speechRec = null;
      micBtn.dataset.recording = "false";
      micBtn.setAttribute("aria-pressed", "false");
      micBtn.classList.remove("text-primary", "bg-secondary");
      setVoiceRecordingAttr(false);
    };
    rec.onend = reset;
    rec.onerror = () => {
      reset();
      this._showMicTooltip(micBtn, "Voice dictation could not start.");
    };
    this.speechRec = rec;
    this.recording = true;
    micBtn.dataset.recording = "true";
    micBtn.setAttribute("aria-pressed", "true");
    micBtn.classList.add("text-primary", "bg-secondary");
    setVoiceRecordingAttr(true);
    try {
      rec.start();
      return true;
    } catch {
      reset();
      this._showMicTooltip(micBtn, "Voice dictation could not start.");
      return false;
    }
  }

  handleStopIfStreaming(sendBtn, ev) {
    const isRunning = sendBtn.dataset.streaming === "true"
      || sendBtn.dataset.running === "true"
      || sendBtn.classList.contains("is-running")
      || sendBtn.getAttribute("aria-label") === "Stop"
      || Boolean(window.csgComposerPalette && window.csgComposerPalette.streaming);
    if (!isRunning) return false;
    ev.preventDefault();
    ev.stopPropagation();
    ev.stopImmediatePropagation();
    if (window.csgComposerPalette && typeof window.csgComposerPalette.stop === "function") {
      window.csgComposerPalette.stop();
    }
    if (typeof fetch === "function") {
      fetch(`${this.apiBase}/api/messages/cancel`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({})
      }).catch(() => {});
    }
    sendBtn.dataset.streaming = "false";
    sendBtn.dataset.running = "false";
    sendBtn.classList.remove("is-running");
    const promptEl = document.getElementById("csg-shell-prompt") || document.getElementById("csg-composer-input");
    const hasText = serializeComposerPrompt(promptEl).trim().length > 0;
    syncComposerSendOrVoiceLiveButton(sendBtn, { hasContent: hasText, streaming: false });
    return true;
  }

  _handleCaptureClick(ev) {
    const target = ev.target;
    if (!target || typeof target.closest !== "function") return;
    /* Do not hijack standalone composer.html controls owned by CsgComposerController */
    if (target.closest("#csg-composer-root")) return;

    const projBtn = target.closest(`${this._sel("project-selector-trigger")}, #csg-workspace-picker, #csg-project-picker`);
    if (projBtn) {
      ev.preventDefault();
      ev.stopPropagation();
      ev.stopImmediatePropagation();
      if (this.activePopover && this.activeTrigger === projBtn) this.closePopover();
      else this.openProjectPicker(projBtn);
      return;
    }

    const branchBtn = target.closest(`#csg-branch-picker, ${this._sel("branch-pill-trigger")}, ${this._sel("environment-selector-trigger")}`);
    if (branchBtn) {
      ev.preventDefault();
      ev.stopPropagation();
      ev.stopImmediatePropagation();
      if (this.activePopover && this.activeTrigger === branchBtn) this.closePopover();
      else this.openBranchPicker(branchBtn);
      return;
    }

    const addCtxBtn = target.closest(`${this._sel("add-context-button")}, button[aria-label="Add Context"]`);
    if (addCtxBtn) {
      ev.preventDefault();
      ev.stopPropagation();
      ev.stopImmediatePropagation();
      if (this.activePopover && this.activeTrigger === addCtxBtn) this.closePopover();
      else this.openAddContextPicker(addCtxBtn);
      return;
    }

    const modelBtn = target.closest(`${this._sel("model-selector-trigger")}, #csg-model-btn, button[aria-label^="Select model"]`);
    if (modelBtn) {
      ev.preventDefault();
      ev.stopPropagation();
      ev.stopImmediatePropagation();
      this.closePopover();
      this._openModelPopOrFallback(modelBtn);
      return;
    }

    const micBtn = target.closest("#csg-shell-mic");
    if (micBtn) {
      ev.preventDefault();
      ev.stopPropagation();
      ev.stopImmediatePropagation();
      this.toggleVoiceMic(micBtn);
      return;
    }

    const hatCloseBtn = target.closest(this._sel("holiday-hat-close-button"));
    if (hatCloseBtn) {
      ev.preventDefault();
      ev.stopPropagation();
      ev.stopImmediatePropagation();
      const card = hatCloseBtn.closest(`${this._sel("holiday-hat-card")}, #csg-composer-seasonal-hat`) || hatCloseBtn.parentElement;
      if (card) {
        card.hidden = true;
        card.dataset.dismissed = "true";
      }
      try {
        if (window.localStorage) window.localStorage.setItem("csg.holiday.hat.dismissed", "1");
      } catch {}
      window.dispatchEvent(new CustomEvent("csg:holiday-hat-dismissed"));
      return;
    }

    const hatCelebrateBtn = target.closest(this._sel("holiday-hat-celebrate-button"));
    if (hatCelebrateBtn) {
      ev.preventDefault();
      ev.stopPropagation();
      ev.stopImmediatePropagation();
      const card = hatCelebrateBtn.closest(`${this._sel("holiday-hat-card")}, #csg-composer-seasonal-hat`) || hatCelebrateBtn.parentElement;
      if (card) card.dataset.celebrated = "true";
      if (window.__csgComposer?.wasm && typeof window.__csgComposer.wasm.csg_composer_snow_puff === "function") {
        try { window.__csgComposer.wasm.csg_composer_snow_puff(28, 0.25); } catch {}
      }
      window.dispatchEvent(new CustomEvent("csg:holiday-hat-celebrate"));
      return;
    }

    const sendBtn = target.closest(`#csg-shell-send, ${this._sel("send-button")}`);
    if (sendBtn) {
      if (this.handleStopIfStreaming(sendBtn, ev)) return;
      if (sendBtn.dataset.mode === "voice-live") {
        ev.preventDefault();
        ev.stopPropagation();
        ev.stopImmediatePropagation();
        window.dispatchEvent(new CustomEvent("csg:voice-live-toggle", { detail: { source: "composer_footer" } }));
      }
    }
  }

  _openModelPopOrFallback(modelBtn) {
    if (typeof window !== "undefined") {
      window.csgPermissionController?.closeMenu?.();
    }
    if (typeof window !== "undefined" && window.CSGModelPop && typeof window.CSGModelPop.openLivePicker === "function") {
      window.CSGModelPop.openLivePicker(modelBtn);
      return;
    }
    if (typeof document !== "undefined" && !document.querySelector('link[href*="/ui/modelpop/modelpop.css"]')) {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = "/ui/modelpop/modelpop.css";
      document.head.appendChild(link);
    }
    import("/ui/modelpop/modelpop.js")
      .then(() => {
        if (window.CSGModelPop && typeof window.CSGModelPop.openLivePicker === "function") {
          window.CSGModelPop.openLivePicker(modelBtn);
        } else {
          this.openModelPicker(modelBtn);
        }
      })
      .catch(() => {
        if (this.activePopover && this.activeTrigger === modelBtn) this.closePopover();
        else this.openModelPicker(modelBtn);
      });
  }

  _handleDocOutsideClick(ev) {
    if (!this.activePopover) return;
    if (this.activePopover.contains(ev.target)) return;
    if (this.effortFlyout && this.effortFlyout.contains(ev.target)) return;
    if (this.activeTrigger && this.activeTrigger.contains(ev.target)) return;
    this.closePopover();
  }

  _handleDocKeydown(ev) {
    if (ev.key === "Escape" && this.activePopover) {
      const trig = this.activeTrigger;
      this.closePopover();
      if (trig) trig.focus();
    }
  }

  _injectParityStyles() {
    if (typeof document === "undefined" || document.querySelector("style[data-csg-composer-parity]")) return;
    if (!document.getElementById("agent-input-box")) return;
    const t = PERM_TESTID_ATTR;
    const st = document.createElement("style");
    st.dataset.csgComposerParity = "1";
    st.textContent = [
      `#agent-input-box { padding: 4px; gap: 0; border-radius: 20px; box-sizing: border-box; }`,
      `#agent-input-box, #agent-input-box [${t}="input-box-bottom-toolbar"], #agent-input-box [${t}="permissions-selector-trigger"], [${t}="holiday-snow-overlay"], [${t}="holiday-frost-overlay"], [${t}="holiday-snow-ridge-hit"] { font-weight: 350; }`,
      `#agent-input-box [${t}="input-box-bottom-toolbar"] { font-size: 12px; line-height: 16px; min-height: 32px; height: 32px; padding: 2px; gap: 4px; box-sizing: border-box; }`,
      `#agent-input-box [${t}="add-context-button"] { width: 28px; height: 28px; padding: 6px; font-size: 14px; line-height: 20px; background: transparent; color: var(--secondary-foreground, rgb(188, 189, 198)); border-radius: 9999px; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; }`,
      `#agent-input-box [${t}="add-context-button"]:hover { background-color: var(--secondary); color: var(--foreground); opacity: 1; }`,
      `#agent-input-box [${t}="model-selector-trigger"] { height: 28px; min-height: 28px; font-size: 12px; line-height: 16px; font-weight: 350; gap: 4px; padding: 0 4px 0 8px; border-color: transparent; }`,
      `#agent-input-box [${t}="model-selector-trigger"]:has(> svg:first-child), #agent-input-box [${t}="model-selector-trigger"]:has(> [data-icon]:first-child), #agent-input-box [${t}="model-selector-trigger"]:has(> .google-symbols:first-child) { padding-left: 6px; }`,
      `#agent-input-box [${t}="model-selector-trigger"]:focus:not(:focus-visible), #agent-input-box [${t}="model-selector-trigger"]:hover { border-color: transparent; outline: none; box-shadow: none; }`,
      `#agent-input-box [${t}="permissions-selector-trigger"] { height: 28px; min-height: 28px; font-size: 12px; line-height: 16px; font-weight: 350; gap: 4px; padding: 0 4px 0 6px; border-radius: 9999px; border-color: transparent; }`,
      `#agent-input-box [${t}="send-button"] { width: 28px; height: 28px; padding: 6px; font-size: 14px; line-height: 20px; font-weight: 350; border-radius: 9999px; }`,
      `#agent-input-box [${t}="send-button"][data-mode="voice-live"]:not(:disabled) { cursor: pointer; }`,
      `#agent-input-box [${t}="send-button"][data-empty="1"]:not([data-mode="voice-live"]):not(.is-running):not([data-running="true"]):not([data-streaming="true"]), #agent-input-box [${t}="send-button"]:disabled:not(.is-running):not([data-running="true"]):not([data-streaming="true"]) { background-color: color-mix(in srgb, var(--agy-theme-accent, var(--primary)) 45%, var(--agy-theme-card, var(--card))); opacity: 0.72; cursor: not-allowed; }`,
      `#agent-input-box [${t}="send-button"][data-ready="true"], #agent-input-box [${t}="send-button"].is-running, #agent-input-box [${t}="send-button"][data-running="true"], #agent-input-box [${t}="send-button"][data-streaming="true"] { background-color: var(--primary, var(--agy-theme-accent)); color: var(--primary-foreground, #ffffff); opacity: 1; cursor: pointer; border-radius: 9999px; }`,
      `#agent-input-box [${t}="send-button"][data-ready="true"]:hover, #agent-input-box [${t}="send-button"].is-running:hover, #agent-input-box [${t}="send-button"][data-running="true"]:hover, #agent-input-box [${t}="send-button"][data-streaming="true"]:hover { opacity: 0.92; }`,
      `body[data-agy-theme] [${t}="project-selector-trigger"], [${t}="project-selector-trigger"] { font-size: 14px; line-height: 20px; font-weight: 350; height: 28px; min-height: 28px; padding: 4px 6px 4px 8px; gap: 4px; border-radius: 9999px; border: 0; outline: none; box-shadow: none; white-space: nowrap; }`,
      `#csg-workspace-picker > [data-icon="project"], #csg-workspace-picker > span:first-child { width: 16px; height: 16px; flex-shrink: 0; display: inline-flex; align-items: center; justify-content: center; overflow: hidden; }`,
      `#csg-workspace-picker > [data-icon="project"] > svg, #csg-workspace-picker > svg:first-child { width: 16px; height: 16px; flex-shrink: 0; }`,
      `#csg-remote-switcher, #csg-jail-switcher, #csg-workspace-picker, #csg-branch-picker { height: 28px; min-height: 28px; font-size: 14px; line-height: 20px; font-weight: 350; border-radius: 9999px; border: 0; outline: none; white-space: nowrap; }`,
      `#csg-remote-switcher:focus, #csg-jail-switcher:focus, #csg-workspace-picker:focus, #csg-branch-picker:focus { outline: none; box-shadow: none; }`,
      `#csg-branch-picker { padding: 0 4px; gap: 2px; }`,
      `#csg-branch-picker[hidden], #csg-composer-env-wrap[hidden] { display: none !important; }`,
      `button[${t}="holiday-frost-dismiss-button"] > svg { color: var(--muted-foreground); width: 12px; height: 12px; font-size: 14px; line-height: 20px; font-weight: 350; }`,
      `button[${t}="holiday-hat-close-button"] { font-weight: 450; }`,
      `button[${t}="holiday-hat-close-button"] > svg { color: var(--muted-foreground); width: 14px; height: 14px; font-size: 14px; line-height: 20px; font-weight: 450; }`,
      /* 1:1 36x36 square image thumbnails with 14x14 corner close button and no filename pill in live shell */
      `#agent-input-box .csg-composer-attachments { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding: 6px 8px 2px; }`,
      `#agent-input-box .csg-composer-attachments:empty { display: none; padding: 0; }`,
      `#agent-input-box .csg-composer-att-chip:has(.csg-composer-att-thumb) { position: relative; display: inline-block; width: 36px; height: 36px; padding: 0; border-radius: 6px; overflow: visible; border: none; background: transparent; max-width: 36px; }`,
      `#agent-input-box .csg-composer-att-chip:has(.csg-composer-att-thumb) .csg-composer-att-thumb { display: block; width: 36px; height: 36px; object-fit: cover; border-radius: 6px; overflow: hidden; }`,
      `#agent-input-box .csg-composer-att-chip:has(.csg-composer-att-thumb) .csg-composer-att-name { display: none; }`,
      `#agent-input-box .csg-composer-att-chip:has(.csg-composer-att-thumb) .csg-composer-att-remove { position: absolute; top: -4px; right: -4px; width: 14px; height: 14px; padding: 0; border-radius: 9999px; display: inline-flex; align-items: center; justify-content: center; background: var(--card); color: var(--foreground); border: 1px solid var(--border); cursor: pointer; font-size: 0; }`,
      `[data-mention-menu] { z-index: 2147482000; }`,
      `[data-mention-menu] > div:first-child { max-height: 200px; overflow-y: auto; }`,
      `[data-mention-menu] [role="option"] > div { height: 28px; min-height: 28px; outline: none; box-shadow: none; border: 0; }`,
      `[data-agy-effort-flyout="1"], .agy-effort-flyout[data-agy-effort-flyout="1"] { z-index: 2147482700 !important; }`,
      `#csg-shell-prompt { position: relative; padding: 8px; min-height: 40px; max-height: 300px; font-size: 14px; font-weight: 350; line-height: 24px; overflow-x: hidden; overflow-y: auto; box-sizing: border-box; }`,
      `#csg-shell-prompt[data-empty="1"]::before { content: attr(data-placeholder); position: absolute; left: 8px; right: 8px; top: 8px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; line-height: 24px; font-size: 14px; font-weight: 350; color: var(--foreground); opacity: 0.6; pointer-events: none; }`,
      `#csg-model-selector-panel[data-side="top"], [${t}="model-selector-panel"][data-side="top"] { --transform-origin: bottom left; transform-origin: bottom left; }`,
      `#csg-model-selector-panel[data-side="top"][data-align="end"], [${t}="model-selector-panel"][data-side="top"][data-align="end"] { --transform-origin: bottom right; transform-origin: bottom right; }`,
      `#csg-model-selector-panel[data-side="bottom"], [${t}="model-selector-panel"][data-side="bottom"] { --transform-origin: top left; transform-origin: top left; }`,
      `#csg-model-selector-panel[data-side="bottom"][data-align="end"], [${t}="model-selector-panel"][data-side="bottom"][data-align="end"] { --transform-origin: top right; transform-origin: top right; }`,
      `.csg-workspace-bar { display: flex; align-items: center; gap: 4px; }`,
      `.csg-workspace-bar button { display: inline-flex; align-items: center; }`,
      `@media (max-width: 767px) { #agent-input-box [${t}="input-box-bottom-toolbar"] { flex-wrap: wrap; max-width: 100%; box-sizing: border-box; } #agent-input-box [${t}="model-selector-trigger"] { min-width: 0; max-width: 100%; overflow: hidden; } #agent-input-box [${t}="permissions-selector-trigger"] { height: auto; min-height: 36px; min-width: max-content; flex-shrink: 0; white-space: nowrap; padding: 0 10px; } }`
    ].join("\n");
    document.head.appendChild(st);
  }

  _upgradeShellAttachmentCloseButtons() {
    if (typeof document === "undefined") return;
    const box = document.getElementById("agent-input-box");
    if (!box) return;
    const SVG_NS = "http://www.w3.org/2000/svg";
    const upgrade = () => {
      box.querySelectorAll(".csg-composer-att-remove").forEach((btn) => {
        if (btn.querySelector("svg")) return;
        btn.textContent = "";
        const svg = document.createElementNS(SVG_NS, "svg");
        svg.setAttribute("width", "10");
        svg.setAttribute("height", "10");
        svg.setAttribute("viewBox", "0 -960 960 960");
        svg.setAttribute("fill", "currentColor");
        svg.setAttribute("aria-hidden", "true");
        const p = document.createElementNS(SVG_NS, "path");
        p.setAttribute("d", "M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z");
        svg.appendChild(p);
        btn.appendChild(svg);
      });
    };
    upgrade();
    if (!this._attObserver && typeof MutationObserver === "function") {
      this._attObserver = new MutationObserver(upgrade);
      this._attObserver.observe(box, { childList: true, subtree: true });
    }
  }

  attach() {
    if (typeof document === "undefined") return this;
    this._injectParityStyles();
    this._upgradeShellAttachmentCloseButtons();
    try {
      const savedProj = window.localStorage?.getItem(SWITCHER_PROJECT_KEY);
      if (savedProj && !this._isNeutralProject(savedProj)) {
        this.setProject(savedProj, { persist: false, notify: false });
      } else {
        this.activeProject = "";
        this.branches = [];
        this.activeBranch = "";
        this._syncProjectIcon(true);
        this._syncBranchVisibility();
      }
      const savedModelRaw = window.localStorage?.getItem(SWITCHER_MODEL_KEY);
      if (savedModelRaw) {
        let parsed = savedModelRaw;
        try { parsed = JSON.parse(savedModelRaw); } catch {}
        this.setModel(parsed, { persist: false, notify: false });
      } else {
        this._hydrateActiveModelIfNeeded();
      }
      const savedEffort = window.localStorage?.getItem(SWITCHER_EFFORT_KEY);
      if (savedEffort) this.setThinkingEffort(savedEffort, { persist: false, notify: false });
      else window.__csgThinkingEffort = this.activeEffort;
      const savedLock = window.localStorage?.getItem(SWITCHER_MODEL_LOCK_KEY);
      if (savedLock === "1") this.setModelLocked(true, { persist: false, notify: false });
      document.querySelectorAll(`#csg-model-selector-trigger, ${this._sel("model-selector-trigger")}, #csg-model-btn, button[aria-label^="Select model"]`).forEach((btn) => {
        this.ensureModelTriggerChevron(btn);
        if (btn.closest("#csg-composer-root")) return;
        const leading = btn.querySelector("svg[data-agy-model-logo]");
        if (leading && (leading.getAttribute("data-agy-model-logo") === "gemini" || leading.classList.contains("agy-gemini-logo"))) {
          leading.replaceWith(createFourColorGeminiSparkleSvg(14));
        }
      });
    } catch {}

    if (!this._bound) {
      document.addEventListener("click", this._onCaptureClick, true);
      document.addEventListener("click", this._onDocOutsideClick);
      document.addEventListener("keydown", this._onDocKeydown);
      window.addEventListener("csg:close-all-popovers", (ev) => {
        if (ev?.detail?.except !== "composer-popover") this.closePopover();
      });
      window.addEventListener("csg:open-conversation", (ev) => {
        if (this.modelLocked && this.activeModel) {
          this.setModel(this.activeModel, { persist: false, notify: false });
        } else {
          const hint = ev?.detail?.model_label || ev?.detail?.model || ev?.detail?.active_model || "";
          this._hydrateActiveModelIfNeeded(hint);
        }
      });
      window.addEventListener("csg:models-updated", () => {
        this._hydrateActiveModelIfNeeded();
      });
      window.addEventListener("csg:remote-hydrated", () => {
        this._hydrateActiveModelIfNeeded();
      });
      window.addEventListener("csg:project-selected", (ev) => {
        const name = ev?.detail?.name;
        if (typeof name === "string" && name !== (this.activeProject || "No Project")) {
          this.setProject(name, { persist: true, notify: false });
        }
      });
      window.addEventListener("csg:stream-start", () => {
        if (window.csgComposerPalette) window.csgComposerPalette.setStreaming(true);
      });
      window.addEventListener("csg:stream-end", () => {
        if (window.csgComposerPalette) window.csgComposerPalette.setStreaming(false);
      });
      this._bound = true;
    }
    return this;
  }
}

/* ============================================================================
 * Wave 61c: Adaptive & Animated Live-Shell Composer Frost + Snow Ridge
 * Drives #csg-snow-canvas and #csg-frost-canvas inside #agent-input-box via
 * ResizeObserver + real C11 WASM snow engine (/ui/composer/csg_composer_snow.wasm)
 * + requestAnimationFrame, pausing cleanly on document.hidden or reduced motion.
 * ============================================================================ */

if (typeof window !== "undefined" && typeof document !== "undefined") {
  const bootComposerAndPalette = () => {
    const useCustomComposer = shouldUseCustomComposer();
    window.__csgUseCustomComposer = useCustomComposer;
    const apiBase = (
      (typeof window.__CSG_API_BASE__ === "string" && window.__CSG_API_BASE__.trim()) ||
      (window.__APP_CONFIG__ && typeof window.__APP_CONFIG__.apiBase === "string" && window.__APP_CONFIG__.apiBase.trim()) ||
      (typeof window.CSG_ORCH_API_BASE === "string" && window.CSG_ORCH_API_BASE.trim()) ||
      (typeof window.CSG_ENV_API_BASE === "string" && window.CSG_ENV_API_BASE.trim()) ||
      (document.querySelector('meta[name="csg-api-base"]')?.getAttribute("content")?.trim()) ||
      ""
    ).replace(/\/+$/, "");
    const permCtrl = new CsgPermissionModeController({ apiBase }).attach();
    window.csgPermissionController = permCtrl;
    const switchersCtrl = new CsgChatBarSwitchersController({ apiBase }).attach();
    window.csgChatBarSwitchers = switchersCtrl;

    const root = document.getElementById("csg-composer-root");
    if (root) {
      const ctrl = new CsgComposerController(root);
      window.__csgComposer = ctrl;
      const theme = document.documentElement.dataset.theme || "snow";
      ctrl.initSnow(theme).catch((err) => console.error("[csg-composer-snow]", err));
      const palette = new CsgComposerPalette({ apiBase });
      palette.attach(root.querySelector("#csg-composer-input"), root);
      window.csgComposerPalette = palette;
      permCtrl.syncAllTriggers();
      return;
    }
    const shellPrompt = document.getElementById("csg-shell-prompt");
    if (shellPrompt) {
      const boxEl = document.getElementById("agent-input-box") || shellPrompt.closest(".surface-composer");
      const palette = new CsgComposerPalette({ apiBase });
      palette.attach(shellPrompt, boxEl);
      window.csgComposerPalette = palette;
      /* Single snow owner: delegate shell snow + frost exclusively to window.CSGHolidaySnow */
      if (
        boxEl &&
        window.CSGHolidaySnow &&
        typeof window.CSGHolidaySnow.mountShellComposer === "function" &&
        !window.CSGHolidaySnow.shellController
      ) {
        window.CSGHolidaySnow.mountShellComposer({ boxEl, inputEl: shellPrompt });
      }
    }
  };
  if (document.readyState === "loading") {
    window.addEventListener("DOMContentLoaded", bootComposerAndPalette, { once: true });
  } else {
    bootComposerAndPalette();
  }
}
