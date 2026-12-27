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

function prefersReducedMotion() {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  try { return window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; }
}

function setStyleIfChanged(el, prop, val) {
  if (el && el.style[prop] !== val) el.style[prop] = val;
}

function renderAdaptiveFrostCanvas(canvas, cssW, cssH, dpr, timeSec, cacheState = null) {
  if (!canvas || cssW <= 0 || cssH <= 0) return;
  const pxW = Math.max(1, Math.round(cssW * dpr));
  const pxH = Math.max(1, Math.round(cssH * dpr));
  if (canvas.width !== pxW) canvas.width = pxW;
  if (canvas.height !== pxH) canvas.height = pxH;
  setStyleIfChanged(canvas, "width", `${cssW}px`);
  setStyleIfChanged(canvas, "height", `${cssH}px`);
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);

  const topDepth = Math.min(34, Math.max(18, cssH * 0.34));
  const isLight =
    typeof document !== "undefined" &&
    (document.documentElement.classList.contains("light") ||
      document.body?.getAttribute("data-agy-theme") === "stock-light");
  const snowLib = typeof window !== "undefined" ? window.CSGHolidaySnow : null;

  if (cacheState && typeof document !== "undefined") {
    const key = `${pxW}x${pxH}:${isLight ? "L" : "D"}:${snowLib && typeof snowLib.renderHolidayFrost === "function" ? "1" : "0"}`;
    if (cacheState.key !== key || !cacheState.canvas) {
      const off = cacheState.canvas || document.createElement("canvas");
      off.width = pxW;
      off.height = pxH;
      const octx = off.getContext("2d");
      if (octx) {
        octx.setTransform(dpr, 0, 0, dpr, 0, 0);
        octx.clearRect(0, 0, cssW, cssH);
        if (snowLib && typeof snowLib.renderHolidayFrost === "function") {
          snowLib.renderHolidayFrost({
            ctx: octx,
            width: cssW,
            height: cssH,
            grow: 1,
            topRightRadius: 21,
            bottomLeftRadius: 21,
            palette: isLight ? snowLib.FROST_LIGHT_PALETTE : snowLib.FROST_DARK_PALETTE,
            _fromComposer: true
          });
        }
        const topGrad = octx.createLinearGradient(0, 0, 0, topDepth);
        topGrad.addColorStop(0, "rgba(226, 240, 255, 0.14)");
        topGrad.addColorStop(0.55, "rgba(206, 224, 246, 0.05)");
        topGrad.addColorStop(1, "rgba(206, 224, 246, 0)");
        octx.fillStyle = topGrad;
        octx.fillRect(0, 0, cssW, topDepth);
      }
      cacheState.canvas = off;
      cacheState.key = key;
    }
    if (cacheState.canvas) {
      ctx.globalAlpha = 1;
      ctx.drawImage(cacheState.canvas, 0, 0, cssW, cssH);
    }
  } else {
    /* Top crystalline frost rim + corner frost blooms */
    const topGrad = ctx.createLinearGradient(0, 0, 0, topDepth);
    topGrad.addColorStop(0, "rgba(226, 240, 255, 0.16)");
    topGrad.addColorStop(0.55, "rgba(206, 224, 246, 0.06)");
    topGrad.addColorStop(1, "rgba(206, 224, 246, 0)");
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, cssW, topDepth);

    const cornerR = Math.min(84, cssW * 0.14);
    const pulse = 0.92 + 0.08 * Math.sin(timeSec * 0.9);
    const drawCorner = (cx, cy, r, a) => {
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, `rgba(235, 245, 255, ${(a * pulse).toFixed(4)})`);
      g.addColorStop(1, "rgba(235, 245, 255, 0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, cssW, cssH);
    };
    drawCorner(0, 0, cornerR, 0.14);
    drawCorner(cssW, 0, cornerR, 0.14);
  }

  /* Subtle drifting frost crystal glint dots */
  const count = Math.max(8, Math.min(28, Math.floor(cssW / 32)));
  ctx.fillStyle = "rgba(248, 252, 255, 1)";
  for (let i = 0; i < count; i++) {
    const seed = (i * 2654435761) >>> 0;
    const u = ((seed % 1000) / 1000);
    const v = (((seed >>> 10) % 1000) / 1000);
    const x = 10 + u * Math.max(1, cssW - 20);
    const y = 2 + v * (topDepth * 0.72);
    const twinkle = 0.5 + 0.5 * Math.sin(timeSec * (1.1 + (i % 5) * 0.28) + i * 1.7);
    const alpha = 0.06 + 0.14 * twinkle;
    const radius = 0.7 + (i % 3) * 0.35;
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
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
      empty.className = "csg-menu-header";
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
    this.lastTs = performance.now();
    const frame = (ts) => {
      this.rafId = 0;
      if (!this.snowEnabled || document.hidden || !this.wasm || prefersReducedMotion()) return;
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

  _syncSnowCanvasDpr() {
    if (!this.snowCanvas || !this.snowOverlay) return;
    const hostW = this.snowOverlay.clientWidth || 768;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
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
      const cardEl = this.rootEl?.querySelector("#csg-composer-card") || this.frostCanvas.parentElement;
      this._cardCssW = cardEl ? (cardEl.offsetWidth || cardEl.clientWidth || 766) : 766;
      this._cardCssH = cardEl ? (cardEl.offsetHeight || cardEl.clientHeight || 80) : 80;
    }
    this._snowSized = true;
  }

  _renderSnowFromC(timeSec = 0) {
    if (!this.wasm || !this.snowCanvas) return;
    const curDpr = Math.min(window.devicePixelRatio || 1, 2);
    if (!this._snowSized || curDpr !== this.snowDpr) {
      this._syncSnowCanvasDpr();
    }
    if (this.frostCanvas) {
      renderAdaptiveFrostCanvas(this.frostCanvas, this._cardCssW, this._cardCssH, this.snowDpr, timeSec, this._frostCache);
    }
    const ctx = this.snowCanvas.getContext("2d");
    if (!ctx) return;

    const dpr = this.snowDpr;
    const ridgeY = 96;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, this.snowCssW, this.snowCssH);

    /* 1. Falling flakes packed by C engine csg_snow_pack_vertices() */
    const count = this.wasm.csg_composer_snow_pack_vertices();
    const ptr = this.wasm.csg_composer_snow_vertices_ptr();
    const xyra = new Float32Array(this.wasm.memory.buffer, ptr, count * 4);

    ctx.fillStyle = "rgb(248, 250, 252)";
    for (let i = 0; i < count; i++) {
      const x = xyra[i * 4 + 0] - SNOW_CANVAS_X;
      const y = xyra[i * 4 + 1] - SNOW_CANVAS_Y;
      const r = xyra[i * 4 + 2];
      const baseA = xyra[i * 4 + 3];
      const topFade = Math.max(0, Math.min(1, y / 22));
      const botFade = y > ridgeY + 4 ? Math.max(0, Math.min(1, 1 - (y - (ridgeY + 4)) / 18)) : 1;
      const a = baseA * topFade * botFade;
      if (a > 0.01) {
        ctx.globalAlpha = a;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    /* 2. Typing/clear puff particles from C engine csg_snow_pack_puffs() */
    if (typeof this.wasm.csg_composer_snow_pack_puffs === "function") {
      const pCount = this.wasm.csg_composer_snow_pack_puffs();
      if (pCount > 0) {
        const pPtr = this.wasm.csg_composer_snow_puffs_ptr();
        const pXyra = new Float32Array(this.wasm.memory.buffer, pPtr, pCount * 4);
        ctx.fillStyle = "rgb(240, 249, 255)";
        for (let i = 0; i < pCount; i++) {
          const px = pXyra[i * 4 + 0] - SNOW_CANVAS_X;
          const py = pXyra[i * 4 + 1] - SNOW_CANVAS_Y;
          const pr = pXyra[i * 4 + 2];
          const pa = pXyra[i * 4 + 3];
          if (pa > 0.01) {
            ctx.globalAlpha = Math.max(0, Math.min(1, pa));
            ctx.beginPath();
            ctx.arc(px, py, pr, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }

    /* 3. Snowdrift ridge with corner_profile + main.js linear gradient + 0.75px highlight */
    ctx.globalAlpha = 1;
    const bins = this.wasm.csg_composer_snow_drift_bins();
    const driftPtr = this.wasm.csg_composer_snow_drift_ptr();
    const drift = new Float32Array(this.wasm.memory.buffer, driftPtr, bins);
    const profPtr = typeof this.wasm.csg_composer_snow_corner_profile_ptr === "function"
      ? this.wasm.csg_composer_snow_corner_profile_ptr()
      : 0;
    const prof = profPtr ? new Float32Array(this.wasm.memory.buffer, profPtr, bins) : null;

    const startX = 16;
    const spanW = this.snowCssW - 32;
    const grad = ctx.createLinearGradient(0, ridgeY - 14.4, 0, ridgeY + 3);
    grad.addColorStop(0, "rgba(248, 252, 255, 0.94)");
    grad.addColorStop(1, "rgba(218, 232, 246, 0.76)");

    ctx.beginPath();
    const p0 = prof ? prof[0] : 0;
    ctx.moveTo(startX, ridgeY + p0 + 0.6);
    for (let i = 0; i < bins; i++) {
      const u = i / (bins - 1);
      const px = startX + u * spanW;
      const py = ridgeY + (prof ? prof[i] : 0) - Math.max(0.8, drift[i]);
      ctx.lineTo(px, py);
    }
    for (let i = bins - 1; i >= 0; i--) {
      const u = i / (bins - 1);
      const px = startX + u * spanW;
      const py = ridgeY + (prof ? prof[i] : 0) + 0.6;
      ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.52)";
    ctx.lineWidth = 0.75;
    ctx.stroke();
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

    /* Pause C snow engine on tab hide (zero idle timers) */
    document.addEventListener("visibilitychange", () => {
      if (this.wasm) {
        this.wasm.csg_composer_snow_set_idle(document.hidden ? 1 : 0);
      }
      if (document.hidden) {
        this._stopSnowLoop();
      } else if (this.snowEnabled) {
        this._startSnowLoop();
      }
    });

    /* Adaptive ResizeObserver for snow ridge + frost canvas */
    if (typeof ResizeObserver === "function") {
      const target = this.rootEl?.querySelector("#csg-composer-card") || this.snowOverlay;
      if (target) {
        this._resizeObserver = new ResizeObserver(() => {
          this._syncSnowCanvasDpr();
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
        if (ev.target.closest("button, a, input, [role='menu'], [role='listbox']")) return;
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
      });
    }

    if (this.sendBtn) {
      this.sendBtn.addEventListener("click", () => {
        if (this.streaming) {
          this.stopStreaming();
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
          if (this.onViewUsage) this.onViewUsage();
          return;
        }
        const item = ev.target.closest("[data-model-name]");
        if (!item) return;
        const name = item.dataset.modelName;
        const sub = item.dataset.modelSub || "";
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
          lbl.textContent = `${name} `;
          const span = document.createElement("span");
          span.id = "csg-composer-model-sublabel";
          span.className = "opacity-70";
          span.textContent = sub;
          lbl.appendChild(span);
        }
        if (btn) btn.setAttribute("aria-label", `Select model, current: ${name} ${sub}`.trim());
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
      const enabled = this.streaming || hasContent;
      this.sendBtn.dataset.ready = enabled ? "true" : "false";
      this.sendBtn.setAttribute("data-empty", hasContent ? "0" : "1");
      this.sendBtn.disabled = !enabled;
      this.sendBtn.setAttribute("aria-disabled", String(!enabled));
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
    this.popoverEl.setAttribute("data-mention-menu", "");
    this.popoverEl.style.position = "absolute";
    this.popoverEl.style.bottom = "calc(100% + 8px)";
    this.popoverEl.style.left = "0";
    this.popoverEl.style.right = "0";
    this.popoverEl.style.zIndex = "2147482000";
    this.popoverEl.style.borderRadius = "16px";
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
    this.inputEl.addEventListener("keydown", (ev) => this._onKeyDown(ev), true);
    this.hostEl.addEventListener("click", (ev) => {
      if (ev.target.closest("button, a, input, [role='menu'], [role='listbox']")) return;
      if (this.inputEl) this.inputEl.focus();
    });
    this.inputEl.addEventListener("paste", (ev) => {
      const items = ev.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.kind === "file") {
          const file = item.getAsFile();
          if (file) {
            ev.preventDefault();
            this.uploadAttachment(file).catch(() => {});
          }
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
    return this;
  }

  _autoGrow() {
    if (!this.inputEl || this.inputEl.tagName === "INPUT") return;
    this.inputEl.style.height = "auto";
    const nextH = Math.min(this.inputEl.scrollHeight || 40, 300);
    this.inputEl.style.height = `${Math.max(40, nextH)}px`;
    this.inputEl.style.overflowY = (this.inputEl.scrollHeight || 0) > 300 ? "auto" : "hidden";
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
    const sendBtn = this.hostEl?.querySelector('#csg-shell-send, #csg-composer-send-btn, button[aria-label="Send message"], button[aria-label="Stop"]');
    if (sendBtn) {
      sendBtn.dataset.streaming = this.streaming ? "true" : "false";
      sendBtn.setAttribute("aria-label", this.streaming ? "Stop" : "Send message");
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
      const uploadBase = this.apiBase || "https://cantseegravity.env.int.eli.gift";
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
    try {
      const res = await fetch(`${this.apiBase}/api/slash-commands`, { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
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
    try {
      const url = `${this.apiBase}/api/mentions${q ? `?q=${encodeURIComponent(q)}` : ""}`;
      const res = await fetch(url, { credentials: "include" });
      if (!res.ok) return this.mentionCache;
      const data = await res.json();
      const rows = Array.isArray(data.mentions) ? data.mentions : (Array.isArray(data) ? data : []);
      this.mentionCache = rows.map((r) => {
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
    } catch {}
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
    this.mode = "slash";
    this.query = query.toLowerCase();
    this.items = this.slashCommands.filter((c) => {
      if (!this.query) return true;
      return c.name.toLowerCase().includes(this.query) || c.description.toLowerCase().includes(this.query);
    });
    this.selectedIndex = 0;
    this._renderPopover();
  }

  openMentions(query = "") {
    this.mode = "mention";
    this.query = query.toLowerCase();
    this._renderMentionsFiltered();
    this.fetchMentions(query).then(() => {
      if (this.mode === "mention") this._renderMentionsFiltered();
    });
  }

  _renderMentionsFiltered() {
    this.items = this.mentionCache.filter((m) => {
      if (!this.query) return true;
      return m.label.toLowerCase().includes(this.query) || m.kind.toLowerCase().includes(this.query);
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
      empty.className = "flex gap-1 text-sm py-1.5 px-2.5 text-muted-foreground";
      const emptyText = document.createElement("span");
      emptyText.textContent = this.mode === "slash" ? "No matching commands" : "No matching mentions";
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
    escKbd.className = "border border-border rounded px-1 text-[11px] leading-4 text-muted-foreground";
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
 * Wave 26c: Agent Permissions / Execution Mode Selector (5 modes, Turbo default)
 * Works with verbatim Antigravity dropdown classes on both standalone composer
 * (#csg-composer-mode-btn) and live shell permissions trigger without colliding
 * with shell_hydrate.js.
 * ============================================================================ */

export const PERMISSION_STORAGE_KEY = "csg.permission.mode";

export const PERMISSION_MODES = Object.freeze([
  Object.freeze({
    id: "Turbo",
    label: "Turbo",
    description: "Auto-run everything without restrictions.",
    isDefault: true,
    iconPath: "M502.92-344.77q9.38-9.38 9.38-22.92t-9.38-22.92T480-400t-22.92,9.38t-9.38,22.92t9.38,22.92T480-335.39t22.92-9.38ZM450-471.54h60V-664.61H450v193.08Zm30,370.77Q350.23-136.16 265.12-253.54T180-516V-746.15L480-858.46L780-746.15V-516q0,145.08-85.11,262.46T480-100.77ZM480-164q104-33 172-132t68-220V-705L480-794.62L240-705v189q0,121 68,220T480-164Zm0-315.62Z"
  }),
  Object.freeze({
    id: "Auto",
    label: "Auto",
    description: "Auto-run safe actions automatically.",
    isDefault: false,
    iconPath: "M438-336l226-226-43-43-183 183-85-85-43 43 128 128Zm42 236q-130-35-215-153T180-516v-230l300-112 300 112v230q0 145-85 263T480-100Zm0-63q104-33 172-132t68-221v-189l-240-90-240 90v189q0 122 68 221t172 132Z"
  }),
  Object.freeze({
    id: "Ask",
    label: "Ask",
    description: "Ask before running commands or edits.",
    isDefault: false,
    iconPath: "M478-240q21 0 35.5-14.5T528-290q0-21-14.5-35.5T478-340q-21 0-35.5 14.5T428-290q0 21 14.5 35.5T478-240Zm-36-154h74q0-33 7.5-52t42.5-52q26-26 41-49.5t15-56.5q0-56-41-86t-97-30q-57 0-92.5 30T342-618l66 26q5-18 22.5-39t53.5-21q32 0 48 17.5t16 38.5q0 20-12 37.5T506-526q-44 39-54 59t-10 73Zm38 294q-130-35-215-153T180-516v-230l300-112 300 112v230q0 145-85 263T480-100Zm0-63q104-33 172-132t68-221v-189l-240-90-240 90v189q0 122 68 221t172 132Z"
  }),
  Object.freeze({
    id: "Plan",
    label: "Plan",
    description: "Plan only, read-only exploration.",
    isDefault: false,
    iconPath: "M320-240h320v-60H320v60Zm0-160h320v-60H320v60ZM240-80q-33 0-56.5-23.5T160-160v-640q0-33 23.5-56.5T240-880h320l240 240v480q0 33-23.5 56.5T720-80H240Zm280-520v-200H240v640h480v-440H520Z"
  }),
  Object.freeze({
    id: "Review",
    label: "Review",
    description: "Require review before applying changes.",
    isDefault: false,
    iconPath: "M480-320q75 0 127.5-52.5T660-500q0-75-52.5-127.5T480-680q-75 0-127.5 52.5T300-500q0 75 52.5 127.5T480-320Zm0-60q-50 0-85-35t-35-85q0-50 35-85t85-35q50 0 85 35t35 85q0 50-35 85t-85 35Zm0 180q-146 0-266-81.5T40-500q54-137 174-218.5T480-800q146 0 266 81.5T920-500q-54 137-174 218.5T480-200Zm0-60q119 0 218.5-64.5T854-500q-56-111-155.5-175.5T480-740q-119 0-218.5 64.5T106-500q56 111 155.5 175.5T480-260Z"
  })
]);

const PERM_TESTID_ATTR = "data-" + "testid";
const PERM_TESTID_VALUE = "permissions-selector-trigger";
const AGY_PERMISSION_MENU_CLASS =
  "agy-overlay surface-glass bg-card text-foreground rounded-[10px] border border-border shadow-md outline-none no-focus-ring min-w-[240px] scrollbar-none flex flex-col overflow-y-auto p-1 gap-px";
const AGY_PERMISSION_ITEM_CLASS =
  "agy-overlay-item flex items-center justify-between gap-2 w-full rounded-md px-2 py-1.5 text-left text-sm cursor-pointer transition-colors hover:bg-secondary";

export function normalizePermissionMode(raw) {
  const s = String(raw || "").trim().toLowerCase();
  if (!s) return "Turbo";
  if (s === "turbo") return "Turbo";
  if (s === "auto" || s === "fast") return "Auto";
  if (s === "ask") return "Ask";
  if (s === "plan" || s === "planning") return "Plan";
  if (s === "review" || s === "request review" || s === "manual review") return "Review";
  return "Turbo";
}

function findPermissionModeEntry(mode) {
  const norm = normalizePermissionMode(mode);
  return PERMISSION_MODES.find((m) => m.id === norm) || PERMISSION_MODES[0];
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

function createPermissionIconSvg(entry) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("width", "14");
  svg.setAttribute("height", "14");
  svg.setAttribute("viewBox", "0 -960 960 960");
  svg.setAttribute("fill", "currentColor");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", "shrink-0");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", entry.iconPath);
  svg.appendChild(path);
  return svg;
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
        const chk = el.querySelector(".csg-check");
        if (chk) chk.textContent = checked ? "\u2713" : "";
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
    }
    return entry.id;
  }

  openMenu(triggerEl) {
    if (!triggerEl || typeof document === "undefined") return;
    this.closeMenu();
    document.querySelectorAll(".csg-popover-menu").forEach((el) => el.remove());

    const menu = document.createElement("div");
    menu.className = AGY_PERMISSION_MENU_CLASS;
    menu.setAttribute("role", "menu");
    menu.setAttribute("aria-orientation", "vertical");
    menu.setAttribute("aria-label", "Agent permissions");
    menu.dataset.permissionMenu = "true";
    menu.style.position = "fixed";
    menu.style.zIndex = "9999";

    const hdr = document.createElement("div");
    hdr.className = "text-sm px-2 pb-1 text-muted-foreground font-medium select-none";
    hdr.setAttribute("role", "presentation");
    hdr.textContent = "Local Permissions";
    menu.appendChild(hdr);

    const active = findPermissionModeEntry(this.mode);
    for (const entry of PERMISSION_MODES) {
      const checked = entry.id === active.id;
      const item = document.createElement("button");
      item.type = "button";
      item.className = AGY_PERMISSION_ITEM_CLASS;
      item.setAttribute("role", "menuitemradio");
      item.setAttribute("aria-checked", String(checked));
      item.dataset.permissionMode = entry.id;

      const left = document.createElement("div");
      left.className = "flex items-start gap-2 min-w-0";

      const iconWrap = document.createElement("span");
      iconWrap.className = "mt-0.5 text-secondary-foreground shrink-0";
      iconWrap.appendChild(createPermissionIconSvg(entry));

      const textCol = document.createElement("div");
      textCol.className = "flex flex-col min-w-0";

      const titleRow = document.createElement("span");
      titleRow.className = "font-medium text-foreground inline-flex items-center gap-1.5";
      titleRow.textContent = entry.label;
      if (entry.isDefault) {
        const badge = document.createElement("span");
        badge.className = "text-xs text-muted-foreground font-normal";
        badge.textContent = "Default";
        titleRow.appendChild(badge);
      }

      const desc = document.createElement("span");
      desc.className = "text-xs text-muted-foreground";
      desc.textContent = entry.description;

      textCol.append(titleRow, desc);
      left.append(iconWrap, textCol);

      const check = document.createElement("span");
      check.className = "shrink-0 text-foreground font-medium w-4 text-right";
      check.setAttribute("aria-hidden", "true");
      check.textContent = checked ? "\u2713" : "";

      item.append(left, check);
      item.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        this.setMode(entry.id, { persist: true, notify: true });
        this.closeMenu();
        triggerEl.focus();
      });
      menu.appendChild(item);
    }

    document.body.appendChild(menu);
    const rect = triggerEl.getBoundingClientRect();
    const boxEl = triggerEl.closest("#agent-input-box") || document.getElementById("agent-input-box");
    const boxRect = boxEl ? boxEl.getBoundingClientRect() : null;
    const anchorTop = boxRect && boxRect.height > 0 ? Math.min(rect.top, boxRect.top) : rect.top;
    const menuRect = menu.getBoundingClientRect();
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 720;
    let leftPos = Math.max(8, Math.min(rect.right - menuRect.width, vw - menuRect.width - 8));
    let topPos = anchorTop - menuRect.height - 6;
    if (topPos < 8) {
      topPos = Math.min(vh - menuRect.height - 8, rect.bottom + 6);
    }
    menu.style.left = `${Math.round(leftPos)}px`;
    menu.style.top = `${Math.round(Math.max(8, topPos))}px`;

    triggerEl.setAttribute("aria-expanded", "true");
    this.menuEl = menu;
    this.activeTrigger = triggerEl;
  }

  closeMenu() {
    if (this.menuEl) {
      this.menuEl.remove();
      this.menuEl = null;
    }
    if (this.activeTrigger) {
      this.activeTrigger.setAttribute("aria-expanded", "false");
      this.activeTrigger = null;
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
    { gradId: ids.r, cx: "50%", cy: "6%", color: "#EA4335" },
    { gradId: ids.y, cx: "6%", cy: "50%", color: "#FBBC04" },
    { gradId: ids.g, cx: "50%", cy: "94%", color: "#34A853" },
    { gradId: ids.b, cx: "94%", cy: "50%", color: "#4285F4" }
  ];
  for (const r of radials) {
    const rg = document.createElementNS(SVG_NS, "radialGradient");
    rg.setAttribute("id", r.gradId);
    rg.setAttribute("cx", r.cx);
    rg.setAttribute("cy", r.cy);
    rg.setAttribute("r", "46%");
    rg.append(
      mkStop("0%", r.color),
      mkStop("45%", r.color, 0.85),
      mkStop("100%", r.color, 0)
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

/* Verbatim Antigravity Material Symbols paths from parity/dom/live_rip/{composer,usage}.html */
const SWITCHER_ICONS = Object.freeze({
  folder: "M172.31-180Q142-180 121-201t-21-51.31V-707.69Q100-738 121-759t51.31-21H362q14.46,0 27.81,5.62T413-758.92L471.92-700H787.69Q818-700 839-679t21,51.31v375.38Q860-222 839-201t-51.31,21H172.31Zm0-60H787.69q5.39,0 8.85-3.46t3.46-8.85V-627.69q0-5.39-3.46-8.85T787.69-640H447.38l-76.54-76.54q-1.92-1.92-4.04-2.69T362.38-720H172.31q-5.39,0-8.85,3.46T160-707.69v455.38q0,5.39 3.46,8.85t8.85,3.46ZM160-240q0,0 0-3.46t0-8.85V-707.69q0-5.39 0-8.85t0-3.46t0,0.77t0,2.69V-640q0,0 0,3.46t0,8.85v375.38q0,5.39 0,8.85t0,3.46Z",
  noProject: "M480-80q-83 0-156-31.5T197-197q-54-54-85.5-127T80-480q0-83 31.5-156T197-763q54-54 127-85.5T480-880q83 0 156 31.5T763-763q54 54 85.5 127T880-480q0 83-31.5 156T763-197q-54 54-127 85.5T480-80Zm0-80q54 0 104-17.5t92-50.5L228-676q-33 42-50.5 92T160-480q0 134 93 227t227 93Zm252-124q33-42 50.5-92T800-480q0-134-93-227t-227-93q-54 0-104 17.5T284-732l448 448Z",
  branch: "M85.39-150.77q-12.77,0-21.38-8.62t-8.62-21.38T64-202.15t21.38-8.62H874.61q12.77,0 21.38,8.62t8.62,21.38T896-159.39t-21.38,8.62H85.39Zm86.92-100q-30.31,0-51.31-21t-21-51.31V-738.46q0-30.31 21-51.31t51.31-21H787.69q30.31,0 51.31,21t21,51.31v415.38q0,30.31-21,51.31t-51.31,21H172.31Zm0-60H787.69q4.62,0 8.46-3.85t3.85-8.46V-738.46q0-4.62-3.85-8.46t-8.46-3.85H172.31q-4.62,0-8.46,3.85T160-738.46v415.38q0,4.62 3.85,8.46t8.46,3.85Zm-12.31,0q0,0 0-3.85t0-8.46V-738.46q0-4.62 0-8.46t0-3.85t0,3.85t0,8.46v415.38q0,4.62 0,8.46t0,3.85Z",
  attach: "M450-450H250q-12.75,0-21.37-8.63T220-480.01t8.62-21.37T250-510H450V-710q0-12.75 8.63-21.37T480.01-740t21.37,8.62T510-710v200H710q12.75,0 21.37,8.63T740-479.99t-8.62,21.37T710-450H510v200q0,12.75-8.63,21.37T479.99-220t-21.37-8.62T450-250V-450Z",
  terminal: "M160-160q-33 0-56.5-23.5T80-240v-480q0-33 23.5-56.5T160-800h640q33 0 56.5 23.5T880-720v480q0 33-23.5 56.5T800-160H160Zm0-80h640v-400H160v400Zm140-40-56-56 103-104-104-104 57-56 160 160-160 160Zm180 0v-80h240v80H480Z",
  usage: "M100-140v-60H860v60H100Zm40-115.38V-500H240v244.61H140Zm193.08,0V-700h100v444.61h-100Zm193.46,0V-580h100v324.61h-100Zm193.46,0V-820H820v564.61H720Z",
  lock: "M240-80q-33 0-56.5-23.5T160-160v-400q0-33 23.5-56.5T240-640h40v-80q0-83 58.5-141.5T480-920q83 0 141.5 58.5T680-720v80h40q33 0 56.5 23.5T800-560v400q0 33-23.5 56.5T720-80H240Zm0-80h480v-400H240v400Zm240-120q33 0 56.5-23.5T560-360q0-33-23.5-56.5T480-440q-33 0-56.5 23.5T400-360q0 33 23.5 56.5T480-280ZM360-640h240v-80q0-50-35-85t-85-35q-50 0-85 35t-35 85v80ZM240-160v-400 400Z",
  lockOpen: "M240-640h360v-80q0-50-35-85t-85-35q-50 0-85 35t-35 85h-80q0-83 58.5-141.5T480-920q83 0 141.5 58.5T680-720v80h40q33 0 56.5 23.5T800-560v400q0 33-23.5 56.5T720-80H240q-33 0-56.5-23.5T160-160v-400q0-33 23.5-56.5T240-640Zm0 480h480v-400H240v400Zm240-120q33 0 56.5-23.5T560-360q0-33-23.5-56.5T480-440q-33 0-56.5 23.5T400-360q0 33 23.5 56.5T480-280ZM240-160v-400 400Z",
  chevronRight: "M517.85-480L354.92-642.92q-8.31-8.31-8.5-20.88t8.5-21.27T376-693.77t21.08,8.69L576.85-505.31q5.62,5.62 7.92,11.85T587.08-480t-2.31,13.46t-7.92,11.85L397.08-274.92q-8.31,8.31-20.88,8.5t-21.27-8.5T346.23-296t8.69-21.08L517.85-480Z"
});

function createBranchIconSvg(size = 14) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.35");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", "shrink-0");
  for (const [cx, cy] of [["4.5", "3.5"], ["4.5", "12.5"], ["11.5", "5.5"]]) {
    const c = document.createElementNS(ns, "circle");
    c.setAttribute("cx", cx);
    c.setAttribute("cy", cy);
    c.setAttribute("r", "1.5");
    svg.appendChild(c);
  }
  const p = document.createElementNS(ns, "path");
  p.setAttribute("d", "M4.5 5v6M11.5 7c0 2.5-1.8 3.5-7 3.5");
  svg.appendChild(p);
  return svg;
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

function normalizeModelRecord(m) {
  if (!m) return null;
  if (typeof m === "string") {
    const clean = cleanModelDisplayLabel(m);
    if (!clean) return null;
    const isOrch = /^orchestrator\b/i.test(clean);
    return {
      family: isOrch ? "Orchestrator" : (clean.split(/\s+/)[0] || "Model"),
      variant: isOrch ? clean.replace(/^orchestrator\s*/i, "").trim() : clean,
      primary: isOrch ? "Orchestrator" : clean,
      sub: isOrch ? clean.replace(/^orchestrator\s*/i, "").trim() : "",
      id: m.trim(),
      label: clean,
      full: clean,
      thinkingEfforts: DEFAULT_THINKING_EFFORTS.slice()
    };
  }
  const rawBase = String(m.label || m.name || m.variant || m.id || "").trim();
  if (!rawBase) return null;
  const clean = cleanModelDisplayLabel(rawBase);
  const family = String(m.family || m.provider || (clean.startsWith("Orchestrator") ? "Orchestrator" : clean.split(/\s+/)[0] || "Model")).trim();
  const isOrchExact = /^orchestrator$/i.test(clean);
  const isOrch = /^orchestrator\s+/i.test(clean);
  const primary = (isOrch || isOrchExact) ? "Orchestrator" : clean;
  const sub = isOrch
    ? clean.replace(/^orchestrator\s+/i, "").trim()
    : (isOrchExact ? "Gemini Neon Medium" : "");
  const rawEfforts = Array.isArray(m.thinkingEfforts)
    ? m.thinkingEfforts.map((e) => (typeof e === "string" ? e : String(e?.label || e?.id || ""))).filter(Boolean)
    : [];
  const supportsEffort = rawEfforts.length > 0 || /orchestrator|neon|claude|gpt|codex|deepseek|o[134]/i.test(clean);
  return {
    family,
    variant: sub || clean,
    primary,
    sub,
    id: String(m.id || clean),
    label: clean,
    full: clean,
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
    this.branches = ["Local Checkout", "main"];
    this.models = SWITCHER_FALLBACK_MODELS.map(normalizeModelRecord).filter(Boolean);
    this.activeProject = "";
    this.activeBranch = "main";
    this.activeModel = "";
    this.activeEffort = "Medium";
    this.modelLocked = false;
    this.effortFlyout = null;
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

  _collectKnownProjects() {
    const names = [];
    const seen = new Set();
    const pushName = (raw) => {
      const name = String(raw || "").trim();
      if (!name || name === "No Project") return;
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
    if (typeof document !== "undefined") {
      document.querySelectorAll(this._sel("project-row-sidebar")).forEach((row) => {
        pushName(row.getAttribute("data-project-name") || row.getAttribute("data-project") || row.textContent);
      });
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

  async refreshBranches() {
    const list = ["Local Checkout"];
    const seen = new Set(["local checkout"]);
    const add = (b) => {
      const s = String(b || "").trim();
      if (!s) return;
      const k = s.toLowerCase();
      if (seen.has(k)) return;
      seen.add(k);
      list.push(s);
    };
    if (this.activeBranch) add(this.activeBranch);
    if (typeof fetch === "function") {
      const qs = this.activeProject && this.activeProject !== "No Project"
        ? `?project=${encodeURIComponent(this.activeProject)}`
        : "";
      for (const ep of [`${this.apiBase}/api/git/branches${qs}`, `${this.apiBase}/api/branches${qs}`]) {
        try {
          const r = await fetch(ep, { credentials: "include" });
          if (r.ok) {
            const data = await r.json().catch(() => null);
            const raw = Array.isArray(data?.branches) ? data.branches : (Array.isArray(data) ? data : []);
            if (data?.current) add(data.current);
            for (const b of raw) add(typeof b === "string" ? b : (b?.name || b?.branch || b?.ref));
            break;
          }
        } catch {}
      }
    }
    add("main");
    this.branches = list;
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
    if (typeof fetch === "function") {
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

  closeEffortFlyout() {
    if (this.effortFlyout) {
      this.effortFlyout.remove();
      this.effortFlyout = null;
    }
  }

  closePopover() {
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
  }

  _positionPopover(menu, triggerEl) {
    document.body.appendChild(menu);
    const rect = triggerEl.getBoundingClientRect();
    const boxEl = triggerEl.closest("#agent-input-box");
    const boxRect = boxEl ? boxEl.getBoundingClientRect() : null;
    const anchorTop = boxRect && boxRect.height > 0 ? Math.min(rect.top, boxRect.top) : rect.top;
    const menuRect = menu.getBoundingClientRect();
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 720;
    let leftPos = Math.max(8, Math.min(rect.left, vw - menuRect.width - 8));
    let topPos = anchorTop - menuRect.height - 6;
    if (topPos < 8) {
      topPos = Math.min(vh - menuRect.height - 8, rect.bottom + 6);
    }
    menu.style.left = `${Math.round(leftPos)}px`;
    menu.style.top = `${Math.round(Math.max(8, topPos))}px`;
  }

  setProject(name, { persist = true, notify = true } = {}) {
    const val = String(name || "").trim() || "No Project";
    const cleared = val === "No Project";
    this.activeProject = cleared ? "" : val;
    if (typeof window !== "undefined") {
      window.__csgActiveProject = this.activeProject;
    }
    const labelEl = document.getElementById("csg-workspace-label") || document.getElementById("csg-composer-workspace-label");
    if (labelEl) labelEl.textContent = val;
    const triggers = document.querySelectorAll(`${this._sel("project-selector-trigger")}, #csg-workspace-picker, #csg-project-picker`);
    triggers.forEach((btn) => {
      btn.dataset.activeProject = this.activeProject;
      btn.setAttribute("aria-label", `Select project, current: ${val}`);
      const sp = btn.querySelector("span");
      if (sp && sp !== labelEl) sp.textContent = val;
    });
    if (persist) {
      try {
        if (window.localStorage) {
          window.localStorage.setItem(SWITCHER_PROJECT_KEY, val);
        }
      } catch {}
    }
    if (notify && typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("csg:project-selected", {
        detail: { name: val, project: this.activeProject, id: this.activeProject, cleared }
      }));
      window.dispatchEvent(new CustomEvent("csg:project-switch", {
        detail: { project: val, cleared }
      }));
    }
  }

  setBranch(branch, { persist = true, notify = true } = {}) {
    const val = String(branch || "").trim() || "Local Checkout";
    this.activeBranch = val;
    if (typeof window !== "undefined") {
      window.__csgActiveBranch = val;
    }
    const labelEl = document.getElementById("csg-branch-label") || document.getElementById("csg-composer-env-label");
    if (labelEl) labelEl.textContent = val;
    const triggers = document.querySelectorAll(`#csg-branch-picker, ${this._sel("branch-pill-trigger")}, ${this._sel("environment-selector-trigger")}`);
    triggers.forEach((btn) => {
      btn.dataset.activeBranch = val;
      btn.setAttribute("aria-label", `Select branch, current: ${val}`);
      const sp = btn.querySelector("span");
      if (sp && sp !== labelEl) sp.textContent = val;
    });
    if (persist) {
      try {
        if (window.localStorage) {
          window.localStorage.setItem(SWITCHER_BRANCH_KEY, val);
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
    const triggers = document.querySelectorAll(`${this._sel("model-selector-trigger")}, button[aria-label^="Select model"]`);
    triggers.forEach((btn) => {
      btn.dataset.selectedModel = norm.full;
      btn.setAttribute("aria-label", `Select model, current: ${norm.full}`);
      const leadingIcon = btn.querySelector("[data-agy-model-logo], svg");
      const nextIcon = createModelFamilyBadgeSvg(norm.family, norm.full);
      if (leadingIcon && nextIcon) leadingIcon.replaceWith(nextIcon);
      const labelById = document.getElementById("model-selector-trigger-label");
      const labelByAttr = btn.querySelector(this._sel("model-selector-trigger-label"));
      const primary = labelByAttr || labelById || btn.querySelectorAll("span")[0];
      const spans = btn.querySelectorAll("span");
      if (primary) {
        primary.textContent = norm.primary || norm.label;
      }
      if (spans.length > 1 && spans[1] !== primary) {
        spans[1].textContent = norm.sub || "";
      } else if (primary) {
        primary.textContent = norm.label;
      }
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
    }
  }

  _createOverlayShell(kind, ariaLabel) {
    this.closePopover();
    document.querySelectorAll(".csg-popover-menu").forEach((el) => el.remove());
    const menu = document.createElement("div");
    menu.className = AGY_PERMISSION_MENU_CLASS;
    menu.setAttribute("role", "menu");
    menu.setAttribute("aria-orientation", "vertical");
    menu.setAttribute("aria-label", ariaLabel);
    menu.dataset.composerSwitcherMenu = kind;
    menu.style.position = "fixed";
    menu.style.zIndex = "9999";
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
    const search = document.createElement("input");
    search.type = "search";
    search.placeholder = "Search Projects";
    search.setAttribute("aria-label", "Search Projects");
    search.className = "w-full rounded-md border border-border bg-secondary/40 px-2 py-1 text-sm text-foreground outline-none mb-1";
    menu.appendChild(search);

    const listWrap = document.createElement("div");
    listWrap.className = "flex flex-col gap-px max-h-[240px] overflow-y-auto";
    menu.appendChild(listWrap);

    const renderList = (projNames) => {
      const q = search.value.trim().toLowerCase();
      listWrap.textContent = "";
      const activeName = this.activeProject || "No Project";
      const allEntries = ["No Project", ...projNames];
      for (const name of allEntries) {
        if (q && !name.toLowerCase().includes(q)) continue;
        const isNone = name === "No Project";
        const row = this._buildMenuItem({
          label: name,
          iconSvg: createSwitcherIconSvg(isNone ? SWITCHER_ICONS.noProject : SWITCHER_ICONS.folder, 14),
          checked: activeName.toLowerCase() === name.toLowerCase(),
          dataAttrs: { projectOption: name },
          onSelect: () => {
            this.setProject(name, { persist: true, notify: true });
            this.closePopover();
            triggerEl.focus();
          }
        });
        listWrap.appendChild(row);
      }
      if (!listWrap.children.length) {
        const empty = document.createElement("div");
        empty.className = "px-2 py-1.5 text-xs text-muted-foreground";
        empty.textContent = "No matching projects";
        listWrap.appendChild(empty);
      }
    };

    let currentNames = this._collectKnownProjects();
    renderList(currentNames);
    search.addEventListener("input", () => renderList(currentNames));

    this._positionPopover(menu, triggerEl);
    triggerEl.setAttribute("aria-expanded", "true");
    this.activePopover = menu;
    this.activeTrigger = triggerEl;
    this.activeKind = "project";
    search.focus();

    this.refreshProjects().then((fresh) => {
      if (this.activePopover !== menu) return;
      currentNames = fresh;
      renderList(currentNames);
    }).catch(() => {});
  }

  openBranchPicker(triggerEl) {
    const menu = this._createOverlayShell("branch", "Select branch or environment");
    const hdr = document.createElement("div");
    hdr.className = "text-xs px-2 pb-1 text-muted-foreground font-medium select-none";
    hdr.textContent = "Branch / Environment";
    menu.appendChild(hdr);

    const listWrap = document.createElement("div");
    listWrap.className = "flex flex-col gap-px max-h-[220px] overflow-y-auto";
    menu.appendChild(listWrap);

    const renderList = (branches) => {
      listWrap.textContent = "";
      for (const br of branches) {
        const row = this._buildMenuItem({
          label: br,
          iconSvg: createBranchIconSvg(14),
          checked: this.activeBranch.toLowerCase() === br.toLowerCase(),
          dataAttrs: { branchOption: br },
          onSelect: () => {
            this.setBranch(br, { persist: true, notify: true });
            this.closePopover();
            triggerEl.focus();
          }
        });
        listWrap.appendChild(row);
      }
    };

    renderList(this.branches);
    this._positionPopover(menu, triggerEl);
    triggerEl.setAttribute("aria-expanded", "true");
    this.activePopover = menu;
    this.activeTrigger = triggerEl;
    this.activeKind = "branch";

    this.refreshBranches().then((fresh) => {
      if (this.activePopover !== menu) return;
      renderList(fresh);
    }).catch(() => {});
  }

  openAddContextPicker(triggerEl) {
    this._ensureHiddenInputs();
    const menu = this._createOverlayShell("add-context", "Add Context");
    menu.style.width = "160px";
    menu.style.minWidth = "160px";
    menu.style.maxWidth = "160px";
    menu.style.padding = "4px";

    const hdr = document.createElement("div");
    hdr.className = "text-xs text-muted-foreground font-medium select-none";
    hdr.setAttribute("role", "presentation");
    hdr.style.padding = "4px 8px 4px 6px";
    hdr.style.lineHeight = "16px";
    hdr.textContent = "Add Context";
    menu.appendChild(hdr);

    const promptEl = document.getElementById("csg-shell-prompt") || document.getElementById("csg-composer-input");
    const insertAndTrigger = (prefix) => {
      this.closePopover();
      if (!promptEl) return;
      const cur = "value" in promptEl && promptEl.tagName !== "DIV"
        ? String(promptEl.value || "")
        : String(promptEl.textContent || "");
      const sep = cur && !/\s$/.test(cur) ? " " : "";
      const next = `${cur}${sep}${prefix}`;
      if ("value" in promptEl && promptEl.tagName !== "DIV") promptEl.value = next;
      else promptEl.textContent = next;
      promptEl.focus();
      promptEl.dispatchEvent(new Event("input", { bubbles: true }));
    };

    const driveIconPath = "M260-160q-91 0-155.5-63T40-377q0-78 47-139t123-78q25-92 100-149t170-57q117 0 198.5 81.5T760-520q69 8 114.5 59.5T920-340q0 75-52.5 127.5T740-160H260Zm0-80h480q42 0 71-29t29-71q0-42-29-71t-71-29h-60v-80q0-83-58.5-141.5T480-720q-83 0-141.5 58.5T280-520h-20q-58 0-99 41t-41 99q0 58 41 99t99 41Z";
    const items = [
      {
        label: "Files",
        icon: AGY_TYPEAHEAD_ICON_PATHS.file,
        action: () => {
          this.closePopover();
          if (this.fileInput) this.fileInput.click();
        }
      },
      {
        label: "Folder",
        icon: SWITCHER_ICONS.folder,
        action: () => {
          this.closePopover();
          if (this.folderInput) this.folderInput.click();
        }
      },
      {
        label: "Mentions",
        icon: AGY_TYPEAHEAD_ICON_PATHS.symbol,
        action: () => insertAndTrigger("@")
      },
      {
        label: "Actions",
        icon: AGY_TYPEAHEAD_ICON_PATHS.slash,
        action: () => insertAndTrigger("/")
      },
      {
        label: "Browser",
        icon: AGY_TYPEAHEAD_ICON_PATHS.cmd_browser,
        action: () => insertAndTrigger("/browser ")
      },
      {
        label: "Drive",
        badge: "Log in",
        icon: driveIconPath,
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
      btn.className = "flex w-full items-center gap-2 rounded-md text-left text-foreground hover:bg-secondary cursor-pointer border-0 bg-transparent outline-none";
      btn.style.height = "26.6px";
      btn.style.minHeight = "26.6px";
      btn.style.padding = "4px 8px 4px 6px";
      btn.style.fontSize = "13px";
      btn.style.lineHeight = "18px";
      btn.style.fontWeight = "400";
      btn.dataset.contextOption = it.label;

      const iconWrap = document.createElement("span");
      iconWrap.className = "inline-flex items-center justify-center shrink-0 text-muted-foreground";
      iconWrap.appendChild(createSwitcherIconSvg(it.icon, 14));
      btn.appendChild(iconWrap);

      const lbl = document.createElement("span");
      lbl.className = "truncate";
      lbl.textContent = it.label;
      btn.appendChild(lbl);

      if (it.badge) {
        const badge = document.createElement("span");
        badge.className = "ml-auto shrink-0";
        badge.style.color = "#f59e0b";
        badge.style.fontSize = "12px";
        badge.style.lineHeight = "16px";
        badge.textContent = it.badge;
        btn.appendChild(badge);
      }

      btn.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        it.action();
      });
      menu.appendChild(btn);
    }

    this._positionPopover(menu, triggerEl);
    triggerEl.setAttribute("aria-expanded", "true");
    this.activePopover = menu;
    this.activeTrigger = triggerEl;
    this.activeKind = "add-context";
  }

  stripModelTriggerChevron(btn) {
    if (!btn) return;
    const svgs = Array.from(btn.querySelectorAll("svg"));
    if (svgs.length > 1) {
      const last = svgs[svgs.length - 1];
      if (!last.dataset.agyModelLogo) last.remove();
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

  openEffortFlyout(model, rowEl, triggerEl) {
    this.closeEffortFlyout();
    const efforts = Array.isArray(model?.thinkingEfforts) && model.thinkingEfforts.length
      ? model.thinkingEfforts
      : [];
    if (!efforts.length || !rowEl) return;

    const flyout = document.createElement("div");
    flyout.className = AGY_PERMISSION_MENU_CLASS;
    flyout.setAttribute("role", "menu");
    flyout.setAttribute("aria-label", `Thinking effort for ${model.label}`);
    flyout.dataset.agyEffortFlyout = "1";
    flyout.style.position = "fixed";
    flyout.style.zIndex = "10000";
    flyout.style.minWidth = "150px";
    flyout.style.background = "var(--popover, var(--agy-theme-card, var(--card, #131317)))";
    flyout.style.backdropFilter = "none";
    flyout.style.webkitBackdropFilter = "none";

    const hdr = document.createElement("div");
    hdr.className = "text-xs px-2 pb-1 text-muted-foreground font-medium select-none";
    hdr.textContent = "Thinking effort";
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
    const rr = rowEl.getBoundingClientRect();
    const fr = flyout.getBoundingClientRect();
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 720;
    let leftPos = rr.right + 4;
    if (leftPos + fr.width > vw - 8) leftPos = Math.max(8, rr.left - fr.width - 4);
    const topPos = Math.max(8, Math.min(rr.top, vh - fr.height - 8));
    flyout.style.left = `${Math.round(leftPos)}px`;
    flyout.style.top = `${Math.round(topPos)}px`;
    this.effortFlyout = flyout;
  }

  openModelPicker(triggerEl) {
    const menu = this._createOverlayShell("model", "Select model");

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
            this.openEffortFlyout(m, row, triggerEl);
          });
          row.appendChild(effBtn);
          row.addEventListener("mouseenter", () => {
            this.openEffortFlyout(m, row, triggerEl);
          });
        } else {
          row.addEventListener("mouseenter", () => this.closeEffortFlyout());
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
        window.dispatchEvent(new CustomEvent("csg:open-settings", { detail: { tab: "usage" } }));
      }
    }));

    this._positionPopover(menu, triggerEl);
    triggerEl.setAttribute("aria-expanded", "true");
    this.activePopover = menu;
    this.activeTrigger = triggerEl;
    this.activeKind = "model";

    this.refreshModels().then((fresh) => {
      if (this.activePopover !== menu) return;
      renderList(fresh);
    }).catch(() => {});
  }

  _showMicTooltip(anchorEl, text) {
    if (this.tooltipEl) this.tooltipEl.remove();
    if (this._tooltipTimer) {
      clearTimeout(this._tooltipTimer);
      this._tooltipTimer = null;
    }
    const tip = document.createElement("div");
    tip.setAttribute("role", "status");
    tip.className = "agy-overlay surface-glass bg-card text-foreground border border-border rounded-lg px-2.5 py-1.5 text-xs shadow-md";
    tip.style.position = "fixed";
    tip.style.zIndex = "9999";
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
      anchorEl.removeEventListener("mouseleave", dismiss);
      anchorEl.removeEventListener("blur", dismiss);
    };
    anchorEl.addEventListener("mouseleave", dismiss, { once: true });
    anchorEl.addEventListener("blur", dismiss, { once: true });
    this._tooltipTimer = window.setTimeout(dismiss, 2600);
  }

  toggleVoiceMic(micBtn) {
    const SR = typeof window !== "undefined" ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;
    if (!SR) {
      micBtn.dataset.recording = "false";
      micBtn.setAttribute("aria-pressed", "false");
      this._showMicTooltip(micBtn, "Voice dictation is unavailable in this browser.");
      return false;
    }
    if (this.recording && this.speechRec) {
      try { this.speechRec.stop(); } catch {}
      this.recording = false;
      micBtn.dataset.recording = "false";
      micBtn.setAttribute("aria-pressed", "false");
      micBtn.classList.remove("text-primary", "bg-secondary");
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
    sendBtn.setAttribute("aria-label", "Send message");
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
      this.handleStopIfStreaming(sendBtn, ev);
    }
  }

  _openModelPopOrFallback(modelBtn) {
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
      `#agent-input-box, #agent-input-box [${t}="input-box-bottom-toolbar"], #agent-input-box [${t}="permissions-selector-trigger"], [${t}="holiday-snow-overlay"], [${t}="holiday-frost-overlay"], [${t}="holiday-snow-ridge-hit"] { font-weight: 350; }`,
      `#agent-input-box [${t}="model-selector-trigger"] { height: 28px; min-height: 28px; font-size: 12px; line-height: 16px; font-weight: 350; padding: 0 4px 0 8px; border-color: transparent; }`,
      `#agent-input-box [${t}="model-selector-trigger"]:focus:not(:focus-visible), #agent-input-box [${t}="model-selector-trigger"]:hover { border-color: transparent; outline: none; box-shadow: none; }`,
      `#agent-input-box [${t}="permissions-selector-trigger"] { height: 28px; min-height: 28px; font-size: 12px; line-height: 16px; font-weight: 350; border-radius: 9999px; border-color: transparent; }`,
      `#agent-input-box [${t}="add-context-button"] { background-color: transparent; color: var(--secondary-foreground); border-radius: 9999px; width: 28px; height: 28px; display: inline-flex; align-items: center; justify-content: center; padding: 6px; font-size: 14px; line-height: 20px; font-weight: 350; }`,
      `#agent-input-box [${t}="add-context-button"]:hover { background-color: var(--secondary); color: var(--foreground); }`,
      `#agent-input-box [${t}="send-button"] { font-size: 14px; line-height: 20px; font-weight: 350; }`,
      `#agent-input-box [${t}="send-button"][data-empty="1"]:not(.is-running):not([data-running="true"]):not([data-streaming="true"]), #agent-input-box [${t}="send-button"]:disabled:not(.is-running):not([data-running="true"]):not([data-streaming="true"]) { background-color: color-mix(in srgb, var(--agy-theme-accent, var(--primary)) 45%, var(--agy-theme-card, var(--card))); opacity: 0.72; cursor: not-allowed; }`,
      `#agent-input-box [${t}="send-button"].is-running, #agent-input-box [${t}="send-button"][data-running="true"], #agent-input-box [${t}="send-button"][data-streaming="true"] { background-color: var(--primary, var(--agy-theme-accent)); color: var(--primary-foreground, #ffffff); opacity: 1; cursor: pointer; border-radius: 9999px; }`,
      `#agent-input-box [${t}="send-button"].is-running:hover, #agent-input-box [${t}="send-button"][data-running="true"]:hover, #agent-input-box [${t}="send-button"][data-streaming="true"]:hover { opacity: 0.92; }`,
      `[${t}="project-selector-trigger"] { font-size: 14px; line-height: 20px; }`,
      `button[${t}="holiday-frost-dismiss-button"] > svg { color: var(--muted-foreground); width: 12px; height: 12px; font-size: 14px; line-height: 20px; font-weight: 350; }`,
      `button[${t}="holiday-hat-close-button"] { font-weight: 450; }`,
      `button[${t}="holiday-hat-close-button"] > svg { color: var(--muted-foreground); width: 14px; height: 14px; font-size: 14px; line-height: 20px; font-weight: 450; }`,
      /* 1:1 36x36 square image thumbnails with 14x14 corner close button and no filename pill in live shell */
      `#agent-input-box .csg-composer-attachments { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding: 6px 8px 2px; }`,
      `#agent-input-box .csg-composer-att-chip:has(.csg-composer-att-thumb) { position: relative; display: inline-block; width: 36px; height: 36px; padding: 0; border-radius: 6px; overflow: visible; border: none; background: transparent; max-width: 36px; }`,
      `#agent-input-box .csg-composer-att-chip:has(.csg-composer-att-thumb) .csg-composer-att-thumb { display: block; width: 36px; height: 36px; object-fit: cover; border-radius: 6px; overflow: hidden; }`,
      `#agent-input-box .csg-composer-att-chip:has(.csg-composer-att-thumb) .csg-composer-att-name { display: none; }`,
      `#agent-input-box .csg-composer-att-chip:has(.csg-composer-att-thumb) .csg-composer-att-remove { position: absolute; top: -4px; right: -4px; width: 14px; height: 14px; padding: 0; border-radius: 9999px; display: inline-flex; align-items: center; justify-content: center; background: var(--card); color: var(--foreground); border: 1px solid var(--border); cursor: pointer; font-size: 0; }`,
      `[data-mention-menu] { z-index: 2147482000; }`,
      `[data-mention-menu] > div:first-child { max-height: 200px; overflow-y: auto; }`,
      `[data-mention-menu] [role="option"] > div { height: 28px; min-height: 28px; outline: none; box-shadow: none; border: 0; }`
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
      if (savedProj) this.setProject(savedProj, { persist: false, notify: false });
      const savedBranch = window.localStorage?.getItem(SWITCHER_BRANCH_KEY);
      if (savedBranch) this.setBranch(savedBranch, { persist: false, notify: false });
      const savedModelRaw = window.localStorage?.getItem(SWITCHER_MODEL_KEY);
      if (savedModelRaw) {
        let parsed = savedModelRaw;
        try { parsed = JSON.parse(savedModelRaw); } catch {}
        this.setModel(parsed, { persist: false, notify: false });
      }
      const savedEffort = window.localStorage?.getItem(SWITCHER_EFFORT_KEY);
      if (savedEffort) this.setThinkingEffort(savedEffort, { persist: false, notify: false });
      else window.__csgThinkingEffort = this.activeEffort;
      const savedLock = window.localStorage?.getItem(SWITCHER_MODEL_LOCK_KEY);
      if (savedLock === "1") this.setModelLocked(true, { persist: false, notify: false });
      document.querySelectorAll(`${this._sel("model-selector-trigger")}, #csg-model-btn, button[aria-label^="Select model"]`).forEach((btn) => {
        this.stripModelTriggerChevron(btn);
        if (btn.closest("#csg-composer-root")) return;
        const leading = btn.querySelector("svg");
        if (leading && (leading.getAttribute("data-agy-model-logo") === "gemini" || leading.classList.contains("agy-gemini-logo"))) {
          leading.replaceWith(createFourColorGeminiSparkleSvg(14));
        }
      });
    } catch {}

    if (!this._bound) {
      document.addEventListener("click", this._onCaptureClick, true);
      document.addEventListener("click", this._onDocOutsideClick);
      document.addEventListener("keydown", this._onDocKeydown);
      window.addEventListener("csg:open-conversation", () => {
        if (this.modelLocked && this.activeModel) {
          this.setModel(this.activeModel, { persist: false, notify: false });
        }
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

export class CsgShellSnowController {
  constructor(opts = {}) {
    this.wasmUrl = opts.wasmUrl || "/ui/composer/csg_composer_snow.wasm";
    this.boxEl = opts.boxEl || document.getElementById("agent-input-box");
    this.outerEl = opts.outerEl || this.boxEl?.closest(".surface-composer") || this.boxEl;
    this.snowOverlay = this.outerEl?.querySelector(`[${PERM_TESTID_ATTR}="holiday-snow-overlay"]`) || null;
    this.snowCanvas = document.getElementById("csg-snow-canvas") || this.snowOverlay?.querySelector("canvas") || null;
    this.frostCanvas = document.getElementById("csg-frost-canvas") || this.boxEl?.querySelector(`[${PERM_TESTID_ATTR}="holiday-frost-overlay"] canvas`) || null;
    this.promptEl = document.getElementById("csg-shell-prompt");
    this.wasm = null;
    this.enabled = true;
    this.rafId = 0;
    this.lastTs = 0;
    this.lastLen = 0;
    this.lastPuffTs = 0;
    this.dpr = 1;
    this.snowCssW = 800;
    this.snowCssH = 124;
    this.boxCssW = 768;
    this.boxCssH = 80;
    this._ro = null;
    this._mo = null;
    this._started = false;
    this._destroyed = false;
    this._claimedCanvases = false;
    this._fallbackSim = null;
    this._frostCache = { canvas: null, key: "" };
    this._onVis = this._handleVisibility.bind(this);
    this._onInput = this._handlePromptInput.bind(this);
  }

  _isDismissed() {
    try {
      return window.localStorage?.getItem("csg.holiday.snow.dismissed") === "1" ||
        window.localStorage?.getItem("csg_snow_dismissed") === "1" ||
        window.localStorage?.getItem("jetski.seasonalTouches.enabled") === "false";
    } catch {
      return false;
    }
  }

  /* Replace canvas elements so any legacy rAF loop from shell_hydrate.js
   * draws harmlessly into its detached off-DOM canvas instead of flickering. */
  _claimExclusiveCanvases(force = false, { snowOnly = false, frostOnly = false } = {}) {
    if (!force && this._claimedCanvases) return;
    this._claimedCanvases = true;
    const claimSnow = !frostOnly;
    const claimFrost = !snowOnly;
    if (claimSnow && this.snowCanvas && this.snowCanvas.parentNode && (force || this.snowCanvas.dataset.csgSnowOwner !== "composer")) {
      const freshSnow = this.snowCanvas.cloneNode(false);
      freshSnow.dataset.csgSnowOwner = "composer";
      this.snowCanvas.replaceWith(freshSnow);
      this.snowCanvas = freshSnow;
    }
    if (claimFrost && this.frostCanvas && this.frostCanvas.parentNode && (force || this.frostCanvas.dataset.csgFrostOwner !== "composer")) {
      const freshFrost = this.frostCanvas.cloneNode(false);
      freshFrost.dataset.csgFrostOwner = "composer";
      this.frostCanvas.replaceWith(freshFrost);
      this.frostCanvas = freshFrost;
    }
  }

  reclaimExclusiveCanvases(opts = {}) {
    if (this._destroyed) return;
    this._claimExclusiveCanvases(true, opts);
    this.resize();
    if (this.enabled) {
      this._drawFrame(performance.now() * 0.001, 0);
    }
  }

  resize() {
    if (!this.boxEl) return false;
    const rect = this.boxEl.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return false;
    const w = Math.max(120, Math.round(rect.width));
    const h = Math.max(48, Math.round(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const ea = document.body.hasAttribute("data-agy-theme") ? 5 : 0;
    const snowW = w + 32;
    const snowH = 124;
    const pxW = Math.round(snowW * dpr);
    const pxH = Math.round(snowH * dpr);
    const fpxW = Math.round(w * dpr);
    const fpxH = Math.round(h * dpr);
    let changed = w !== this.boxCssW || h !== this.boxCssH || dpr !== this.dpr || snowW !== this.snowCssW;
    this.boxCssW = w;
    this.boxCssH = h;
    this.dpr = dpr;
    this.snowCssW = snowW;
    this.snowCssH = snowH;

    if (this.snowOverlay) {
      const ridgeTop = `${-ea - 3}px`;
      const dismissTop = `${-(ea + 96) + 4}px`;
      if (this.snowOverlay.style.getPropertyValue("--snow-ridge-top") !== ridgeTop) {
        this.snowOverlay.style.setProperty("--snow-ridge-top", ridgeTop);
      }
      if (this.snowOverlay.style.getPropertyValue("--snow-dismiss-top") !== dismissTop) {
        this.snowOverlay.style.setProperty("--snow-dismiss-top", dismissTop);
      }
    }
    if (this.snowCanvas) {
      setStyleIfChanged(this.snowCanvas, "left", "-16px");
      setStyleIfChanged(this.snowCanvas, "top", `${-ea - 96}px`);
      setStyleIfChanged(this.snowCanvas, "width", `${snowW}px`);
      setStyleIfChanged(this.snowCanvas, "height", `${snowH}px`);
      if (this.snowCanvas.width !== pxW || this.snowCanvas.height !== pxH) {
        this.snowCanvas.width = pxW;
        this.snowCanvas.height = pxH;
        changed = true;
      }
    }
    if (this.frostCanvas) {
      setStyleIfChanged(this.frostCanvas, "width", `${w}px`);
      setStyleIfChanged(this.frostCanvas, "height", `${h}px`);
      if (this.frostCanvas.width !== fpxW || this.frostCanvas.height !== fpxH) {
        this.frostCanvas.width = fpxW;
        this.frostCanvas.height = fpxH;
        changed = true;
      }
    }
    if (this._fallbackSim && changed) {
      this._fallbackSim.resize(snowW, snowH, {
        x: 16 - ea,
        y: 96,
        w: w + ea * 2,
        cornerRadiusPx: 21 + ea
      });
    }
    return changed;
  }

  _drawFrame(timeSec, dt = 0) {
    if (!this.enabled || this._destroyed) return;
    if (this.frostCanvas) {
      renderAdaptiveFrostCanvas(this.frostCanvas, this.boxCssW, this.boxCssH, this.dpr, timeSec, this._frostCache);
    }
    if (!this.snowCanvas) return;
    const ctx = this.snowCanvas.getContext("2d");
    if (!ctx) return;

    const dpr = this.dpr;
    const ridgeY = 96;
    const startX = 16;
    const spanW = Math.max(1, this.snowCssW - 32);
    const scaleX = spanW / 768.0;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (!this.wasm && this._fallbackSim) {
      const snowLib = typeof window !== "undefined" ? window.CSGHolidaySnow : null;
      const isLight =
        document.documentElement.classList.contains("light") ||
        document.body?.getAttribute("data-agy-theme") === "stock-light";
      const pal = snowLib
        ? (isLight ? snowLib.LIGHT_PALETTE : snowLib.DARK_PALETTE)
        : {
            flakeRgb: "255,255,255",
            flakeAlphaScale: 1,
            puffRgb: "255,255,255",
            puffAlphaScale: 0.85,
            driftTopRgba: "rgba(255,255,255,0.98)",
            driftBottomRgba: "rgba(206,224,246,0.95)",
            driftStrokeRgba: null
          };
      this._fallbackSim.stepAndDraw(ctx, timeSec, dt, pal);
      return;
    }
    if (!this.wasm) return;

    ctx.clearRect(0, 0, this.snowCssW, this.snowCssH);

    if (this.wasm) {
      const count = this.wasm.csg_composer_snow_pack_vertices();
      const ptr = this.wasm.csg_composer_snow_vertices_ptr();
      const xyra = new Float32Array(this.wasm.memory.buffer, ptr, count * 4);
      ctx.fillStyle = "rgb(248, 250, 252)";
      for (let i = 0; i < count; i++) {
        const rawX = xyra[i * 4 + 0] - SNOW_CANVAS_X;
        const x = startX + (rawX - 16) * scaleX;
        const y = xyra[i * 4 + 1] - SNOW_CANVAS_Y;
        const r = xyra[i * 4 + 2];
        const baseA = xyra[i * 4 + 3];
        const topFade = Math.max(0, Math.min(1, y / 22));
        const botFade = y > ridgeY + 4 ? Math.max(0, Math.min(1, 1 - (y - (ridgeY + 4)) / 18)) : 1;
        const a = baseA * topFade * botFade;
        if (a > 0.01) {
          ctx.globalAlpha = a;
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (typeof this.wasm.csg_composer_snow_pack_puffs === "function") {
        const pCount = this.wasm.csg_composer_snow_pack_puffs();
        if (pCount > 0) {
          const pPtr = this.wasm.csg_composer_snow_puffs_ptr();
          const pXyra = new Float32Array(this.wasm.memory.buffer, pPtr, pCount * 4);
          ctx.fillStyle = "rgb(240, 249, 255)";
          for (let i = 0; i < pCount; i++) {
            const px = startX + ((pXyra[i * 4 + 0] - SNOW_CANVAS_X) - 16) * scaleX;
            const py = pXyra[i * 4 + 1] - SNOW_CANVAS_Y;
            const pr = pXyra[i * 4 + 2];
            const pa = pXyra[i * 4 + 3];
            if (pa > 0.01) {
              ctx.globalAlpha = Math.max(0, Math.min(1, pa));
              ctx.beginPath();
              ctx.arc(px, py, pr, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
      }

      ctx.globalAlpha = 1;
      const bins = this.wasm.csg_composer_snow_drift_bins();
      const driftPtr = this.wasm.csg_composer_snow_drift_ptr();
      const drift = new Float32Array(this.wasm.memory.buffer, driftPtr, bins);
      const profPtr = typeof this.wasm.csg_composer_snow_corner_profile_ptr === "function"
        ? this.wasm.csg_composer_snow_corner_profile_ptr()
        : 0;
      const prof = profPtr ? new Float32Array(this.wasm.memory.buffer, profPtr, bins) : null;

      const grad = ctx.createLinearGradient(0, ridgeY - 14.4, 0, ridgeY + 3);
      grad.addColorStop(0, "rgba(248, 252, 255, 0.94)");
      grad.addColorStop(1, "rgba(218, 232, 246, 0.76)");
      ctx.beginPath();
      ctx.moveTo(startX, ridgeY + (prof ? prof[0] : 0) + 0.6);
      for (let i = 0; i < bins; i++) {
        const u = i / (bins - 1);
        const px = startX + u * spanW;
        const py = ridgeY + (prof ? prof[i] : 0) - Math.max(0.8, drift[i]);
        ctx.lineTo(px, py);
      }
      for (let i = bins - 1; i >= 0; i--) {
        const u = i / (bins - 1);
        const px = startX + u * spanW;
        const py = ridgeY + (prof ? prof[i] : 0) + 0.6;
        ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.52)";
      ctx.lineWidth = 0.75;
      ctx.stroke();
    }
  }

  _startLoop() {
    if (this.rafId || !this.enabled || document.hidden) return;
    if (prefersReducedMotion()) {
      this._drawFrame(0, 0);
      return;
    }
    this.lastTs = performance.now();
    const tick = (ts) => {
      this.rafId = 0;
      if (!this.enabled || document.hidden || prefersReducedMotion()) return;
      const dt = Math.min(0.1, Math.max(0.001, (ts - this.lastTs) / 1000));
      this.lastTs = ts;
      if (this.wasm) this.wasm.csg_composer_snow_step(dt);
      this._drawFrame(ts * 0.001, dt);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  _stopLoop() {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  _clear() {
    for (const c of [this.snowCanvas, this.frostCanvas]) {
      if (!c) continue;
      const ctx = c.getContext("2d");
      if (ctx) ctx.clearRect(0, 0, c.width, c.height);
    }
  }

  setEnabled(next) {
    this.enabled = Boolean(next);
    if (this.wasm) this.wasm.csg_composer_snow_set_enabled(this.enabled ? 1 : 0);
    if (this.snowOverlay) this.snowOverlay.style.display = this.enabled ? "" : "none";
    if (this.enabled && !document.hidden) {
      this.resize();
      this._startLoop();
    } else {
      this._stopLoop();
      this._clear();
    }
  }

  _handleVisibility() {
    if (this.wasm) this.wasm.csg_composer_snow_set_idle(document.hidden ? 1 : 0);
    if (document.hidden) this._stopLoop();
    else if (this.enabled) this._startLoop();
  }

  _handlePromptInput() {
    if (!this.enabled) return;
    const hasWasmPuff = Boolean(this.wasm && typeof this.wasm.csg_composer_snow_puff === "function");
    if (!hasWasmPuff && !this._fallbackSim) return;
    const len = serializeComposerPrompt(this.promptEl).trim().length;
    const now = performance.now();
    if (len === 0 && this.lastLen >= 2) {
      if (hasWasmPuff) this.wasm.csg_composer_snow_puff(22, 0.04);
      else if (this._fallbackSim) this._fallbackSim.puff(22, 0.04);
    } else if (len > 0 && len !== this.lastLen && now - this.lastPuffTs > 90) {
      this.lastPuffTs = now;
      if (hasWasmPuff) this.wasm.csg_composer_snow_puff(5, 0.74);
      else if (this._fallbackSim) this._fallbackSim.puff(5, 0.74);
    }
    this.lastLen = len;
  }

  async start() {
    if (this._started || this._destroyed) return this.enabled;
    this._started = true;
    if (!this.boxEl || (!this.snowCanvas && !this.frostCanvas)) return false;
    if (this._isDismissed()) {
      this.setEnabled(false);
      return false;
    }
    document.addEventListener("visibilitychange", this._onVis);
    if (this.promptEl) this.promptEl.addEventListener("input", this._onInput);

    const dismissBtn = this.outerEl?.querySelector(`[${PERM_TESTID_ATTR}="holiday-frost-dismiss-button"]`);
    if (dismissBtn && dismissBtn.dataset.csgSnowDismissBound !== "1") {
      dismissBtn.dataset.csgSnowDismissBound = "1";
      dismissBtn.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        try {
          window.localStorage?.setItem("csg.holiday.snow.dismissed", "1");
          window.localStorage?.setItem("csg_snow_dismissed", "1");
        } catch {}
        this.setEnabled(false);
      });
    }

    try {
      const resp = await fetch(this.wasmUrl);
      if (resp.ok) {
        const bytes = await resp.arrayBuffer();
        const { instance } = await WebAssembly.instantiate(bytes, createWasiStubs());
        if (typeof instance.exports._initialize === "function") instance.exports._initialize();
        this.wasm = instance.exports;
        const themeName = document.body.getAttribute("data-agy-theme") || document.documentElement.dataset.theme || "christmas";
        const themeId = THEME_IDS[themeName] ?? THEME_IDS.snow;
        const active = this.wasm.csg_composer_snow_init(themeId, 0x20261225 >>> 0) !== 0;
        this.enabled = active;
      }
    } catch {}

    if (this._destroyed) return false;
    if (!this.wasm) {
      const snowLib = typeof window !== "undefined" ? window.CSGHolidaySnow : null;
      if (snowLib && typeof snowLib.createSnowSim === "function") {
        this._fallbackSim = snowLib.createSnowSim({ owner: "composer" });
        this._fallbackSim.setContextFraction(0.25, { snap: true });
      } else {
        this.enabled = false;
        return false;
      }
    }
    this._claimExclusiveCanvases();
    this.resize();
    if (this._fallbackSim) {
      const ea = document.body.hasAttribute("data-agy-theme") ? 5 : 0;
      this._fallbackSim.resize(this.snowCssW, this.snowCssH, {
        x: 16 - ea,
        y: 96,
        w: this.boxCssW + ea * 2,
        cornerRadiusPx: 21 + ea
      });
    }
    if (typeof ResizeObserver === "function" && !this._ro) {
      this._ro = new ResizeObserver(() => {
        if (!this._destroyed && this.resize() && this.enabled) {
          this._drawFrame(performance.now() * 0.001, 0);
        }
      });
      this._ro.observe(this.boxEl);
    }
    if (typeof MutationObserver === "function" && !this._mo) {
      this._mo = new MutationObserver(() => {
        if (this._destroyed || !this.enabled) return;
        this.resize();
        this._drawFrame(performance.now() * 0.001, 0);
      });
      if (document.body) {
        this._mo.observe(document.body, { attributes: true, attributeFilter: ["data-agy-theme"] });
      }
      if (document.documentElement) {
        this._mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme"] });
      }
    }

    if (this.enabled) {
      this._drawFrame(performance.now() * 0.001, 0);
      this._startLoop();
    }
    return this.enabled;
  }

  destroy() {
    this._destroyed = true;
    this._stopLoop();
    if (this._ro) { this._ro.disconnect(); this._ro = null; }
    if (this._mo) { this._mo.disconnect(); this._mo = null; }
    document.removeEventListener("visibilitychange", this._onVis);
    if (this.promptEl) this.promptEl.removeEventListener("input", this._onInput);
  }
}

if (typeof window !== "undefined" && typeof document !== "undefined") {
  const bootComposerAndPalette = () => {
    const apiBase = window.location.hostname === "cantseegravity.int.eli.gift"
      ? "https://cantseegravity.env.int.eli.gift"
      : "";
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
      if (boxEl && (document.getElementById("csg-snow-canvas") || document.getElementById("csg-frost-canvas"))) {
        if (window.csgShellSnow && typeof window.csgShellSnow.destroy === "function") {
          window.csgShellSnow.destroy();
        }
        const shellSnow = new CsgShellSnowController({ boxEl });
        window.csgShellSnow = shellSnow;
        shellSnow.start().catch(() => {});
      }
    }
  };
  if (document.readyState === "loading") {
    window.addEventListener("DOMContentLoaded", bootComposerAndPalette, { once: true });
  } else {
    bootComposerAndPalette();
  }
}
