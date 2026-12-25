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

export class CsgComposerController {
  constructor(rootEl, opts = {}) {
    this.rootEl = rootEl || document.getElementById("csg-composer-root");
    this.onSubmit = opts.onSubmit || null;
    this.onViewUsage = opts.onViewUsage || null;
    this.wasmUrl = opts.wasmUrl || "csg_composer_snow.wasm";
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
    this.lastTs = performance.now();
    const frame = (ts) => {
      this.rafId = 0;
      if (!this.snowEnabled || document.hidden || !this.wasm) return;
      const dt = Math.min(0.1, Math.max(0.001, (ts - this.lastTs) / 1000));
      this.lastTs = ts;
      this.wasm.csg_composer_snow_step(dt);
      this._renderSnowFromC();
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
    this.snowCanvas.style.left = "-16px";
    this.snowCanvas.style.top = `${-ea - 96}px`;
    this.snowCanvas.style.width = `${cssW}px`;
    this.snowCanvas.style.height = `${cssH}px`;
    this.snowOverlay.style.setProperty("--snow-ridge-top", `${-ea - 3}px`);
    this.snowOverlay.style.setProperty("--snow-dismiss-top", `${-(ea + 96) + 4}px`);
    const pxW = Math.round(cssW * dpr);
    const pxH = Math.round(cssH * dpr);
    if (this.snowCanvas.width !== pxW || this.snowCanvas.height !== pxH) {
      this.snowCanvas.width = pxW;
      this.snowCanvas.height = pxH;
    }
  }

  _renderSnowFromC() {
    if (!this.wasm || !this.snowCanvas) return;
    this._syncSnowCanvasDpr();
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

  _renderAttachments() {
    if (!this.attachmentsEl) return;
    this.attachmentsEl.textContent = "";
    for (const att of this.attachments) {
      /* Verbatim qTb attachment chip from parity/reverse/bundles/main.js:7645-7653 */
      const chip = document.createElement("div");
      chip.className = "relative inline-flex h-8 max-w-[180px] items-center gap-1.5 rounded-md border border-border bg-muted px-2 text-xs font-medium text-muted-foreground";
      if (att.previewUrl) {
        const thumbWrap = document.createElement("span");
        thumbWrap.className = "relative block h-8 w-8 overflow-hidden rounded-md shrink-0";
        const img = document.createElement("img");
        img.src = att.previewUrl;
        img.alt = att.name;
        img.draggable = false;
        img.className = "h-8 w-8 rounded-md object-cover";
        thumbWrap.appendChild(img);
        chip.appendChild(thumbWrap);
      }
      const label = document.createElement("span");
      label.className = "truncate";
      label.textContent = att.name;
      const rm = document.createElement("button");
      rm.type = "button";
      rm.className = "inline-flex cursor-pointer items-center justify-center rounded-full border border-border bg-background/70 p-0.5 text-foreground shadow-sm backdrop-blur-sm hover:bg-background";
      rm.setAttribute("aria-label", `Remove ${att.name}`);
      rm.textContent = "\u00d7";
      rm.addEventListener("click", () => {
        this.attachments = this.attachments.filter((x) => x.id !== att.id);
        this._renderAttachments();
        this._syncInputState();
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
      this.sendBtn.innerHTML = this.streaming
        ? '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><rect x="3" y="3" width="10" height="10" rx="2"></rect></svg>'
        : '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="w-4 h-4"><path d="M665.08-450H180v-60H665.08L437.23-737.85L480-780L780-480L480-180l-42.77-42.15L665.08-450Z"></path></svg>';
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
      this.sendBtn.disabled = !enabled;
      this.sendBtn.setAttribute("aria-disabled", String(!enabled));
    }
  }

  submit() {
    const text = (this.inputEl?.textContent || "").trim();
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
    const payload = {
      text,
      attachments: this.attachments.slice(),
      workspace: this.rootEl.querySelector("#csg-composer-workspace-label")?.textContent || "",
      model: this.rootEl.querySelector("#csg-composer-model-label")?.textContent?.trim() || "",
      mode: this.rootEl.querySelector("#csg-composer-mode-label")?.textContent || ""
    };
    if (this.inputEl) this.inputEl.textContent = "";
    this.attachments = [];
    this._renderAttachments();
    this._syncInputState();
    if (this.onSubmit) this.onSubmit(payload);
  }
}

/* ============================================================================
 * Wave 19e: Slash Command (/), @ Mentions, Queued Messages & Error Banners
 * Zero hardcoded project/conversation rows; hydrates from live /api/* endpoints.
 * ============================================================================ */

export const BUILTIN_SLASH_COMMANDS = Object.freeze([
  { name: "/goal", description: "Start or update a long-running goal" },
  { name: "/compact", description: "Compact conversation context" },
  { name: "/schedule", description: "Schedule an automated task" },
  { name: "/browser", description: "Open or control the integrated browser" },
  { name: "/plan", description: "Draft an implementation plan before editing" },
  { name: "/grill-me", description: "Stress-test a plan or design with focused questions" },
  { name: "/teamwork", description: "Coordinate parallel agents on a task" },
  { name: "/learn", description: "Inspect and summarize a codebase or concept" },
  { name: "/boost", description: "Increase reasoning effort for this turn" },
  { name: "/swarm", description: "Launch or manage a native agent swarm" },
  { name: "/blunt-rotation", description: "Rotate models across turns" },
  { name: "/site-auditor", description: "Audit live site parity and health" },
  { name: "/theme", description: "Switch theme or wallpaper" },
  { name: "/plugin", description: "Manage installed plugins and MCP servers" },
  { name: "/automation", description: "Create or inspect recurring automations" }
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

    const cs = getComputedStyle(this.hostEl);
    if (cs.position === "static") this.hostEl.style.position = "relative";

    this.errorEl = document.createElement("div");
    this.errorEl.className = "flex items-center justify-between gap-2 p-2.5 pl-3 rounded-2xl border border-border bg-card shadow-md mb-2 text-sm text-foreground";
    this.errorEl.setAttribute("role", "alert");
    this.errorEl.hidden = true;

    /* Verbatim w3 + Gfe card container from parity/reverse/bundles/main.js:20431,20948-20950 */
    this.queuedEl = document.createElement("div");
    this.queuedEl.className = "flex flex-col p-2.5 pl-3 rounded-2xl border border-border bg-card shadow-md overflow-hidden gap-0.5 mb-2";
    this.queuedEl.setAttribute("role", "region");
    this.queuedEl.setAttribute("aria-label", COMPOSER_ERROR_STRINGS.queuedMessagesRegion);
    this.queuedEl.hidden = true;

    this.popoverEl = document.createElement("div");
    this.popoverEl.className = "csg-palette-popover";
    this.popoverEl.setAttribute("role", "listbox");
    this.popoverEl.hidden = true;

    this.hostEl.parentElement?.insertBefore(this.errorEl, this.hostEl);
    this.hostEl.parentElement?.insertBefore(this.queuedEl, this.hostEl);
    this.hostEl.appendChild(this.popoverEl);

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
      path: ""
    };
    this.attachments.push(entry);
    window.dispatchEvent(new CustomEvent("csg:composer:attachments-changed", { detail: { attachments: this.attachments.slice() } }));
    try {
      const buf = await file.arrayBuffer();
      let bin = "";
      const bytes = new Uint8Array(buf);
      for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      const res = await fetch(`${this.apiBase}/api/attachments/upload`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversation_id: conversationId,
          filename: entry.name,
          mime: entry.mime,
          data_base64: btoa(bin)
        })
      });
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        if (data.url) entry.url = data.url;
        if (data.path) entry.path = data.path;
      }
    } catch {}
    return entry;
  }

  _getText() {
    if (!this.inputEl) return "";
    return typeof this.inputEl.value === "string" ? this.inputEl.value : (this.inputEl.textContent || "");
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
    try {
      const res = await fetch(`${this.apiBase}/api/slash-commands`, { credentials: "include" });
      if (!res.ok) return this.slashCommands;
      const data = await res.json();
      const rows = Array.isArray(data.commands) ? data.commands : (Array.isArray(data) ? data : []);
      if (rows.length > 0) {
        this.slashCommands = rows.map((r) => ({
          name: r.name && r.name.startsWith("/") ? r.name : `/${r.name || ""}`,
          description: r.description || "",
          kind: r.kind || "command"
        }));
      }
    } catch {}
    return this.slashCommands;
  }

  async fetchMentions(q = "") {
    try {
      const url = `${this.apiBase}/api/mentions${q ? `?q=${encodeURIComponent(q)}` : ""}`;
      const res = await fetch(url, { credentials: "include" });
      if (!res.ok) return this.mentionCache;
      const data = await res.json();
      const rows = Array.isArray(data.mentions) ? data.mentions : (Array.isArray(data) ? data : []);
      this.mentionCache = rows.map((r) => ({
        id: r.id || r.name || "",
        label: r.label || r.title || r.name || r.id || "",
        kind: r.kind || r.type || "mention",
        description: r.description || r.workspace || r.path || "",
        token: r.token || this._formatMentionToken(r)
      }));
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

  _onInput() {
    const text = this._getText();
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

  selectItem(index) {
    const item = this.items[index];
    if (!item) return;
    const text = this._getText();
    if (this.mode === "slash") {
      const next = text.replace(/(?:^|\s)\/[a-zA-Z0-9_-]*$/, (m) => (m.startsWith(" ") ? ` ${item.name} ` : `${item.name} `));
      this._setText(next);
    } else if (this.mode === "mention") {
      const tok = item.token || this._formatMentionToken(item);
      const next = text.replace(/(?:^|\s)@[^\s@]*$/, (m) => (m.startsWith(" ") ? ` ${tok} ` : `${tok} `));
      this._setText(next);
      window.dispatchEvent(new CustomEvent("csg:composer:mention-inserted", { detail: item }));
    }
    this.close();
    if (this.inputEl) this.inputEl.focus();
  }

  _renderPopover() {
    if (!this.popoverEl) return;
    this.popoverEl.textContent = "";
    const hdr = document.createElement("div");
    hdr.className = "csg-palette-header";
    hdr.textContent = this.mode === "slash" ? "Slash Commands" : "Mentions";
    const list = document.createElement("div");
    list.className = "csg-palette-list";

    if (this.items.length === 0) {
      const empty = document.createElement("div");
      empty.className = "csg-palette-item-desc";
      empty.style.padding = "6px 8px";
      empty.textContent = this.mode === "slash" ? "No matching commands" : "No matching mentions";
      list.appendChild(empty);
    } else {
      this.items.forEach((item, idx) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "csg-palette-item";
        btn.setAttribute("role", "option");
        btn.setAttribute("aria-selected", String(idx === this.selectedIndex));

        const main = document.createElement("span");
        main.className = "csg-palette-item-main";
        const title = document.createElement("span");
        title.className = "csg-palette-item-title";
        title.textContent = this.mode === "slash" ? item.name : item.label;
        main.appendChild(title);
        if (item.description) {
          const desc = document.createElement("span");
          desc.className = "csg-palette-item-desc";
          desc.textContent = item.description;
          main.appendChild(desc);
        }
        btn.appendChild(main);

        if (item.kind) {
          const kind = document.createElement("span");
          kind.className = "csg-palette-item-kind";
          kind.textContent = item.kind;
          btn.appendChild(kind);
        }

        btn.addEventListener("mousedown", (ev) => {
          ev.preventDefault();
          this.selectItem(idx);
        });
        list.appendChild(btn);
      });
    }

    this.popoverEl.append(hdr, list);
    this.popoverEl.hidden = false;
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
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: trimmed, targets, conversationId: opts.conversationId || "" })
      });
      if (!res.ok) {
        this.showError({ title: COMPOSER_ERROR_STRINGS.somethingWrong, message: `HTTP ${res.status}`, showRetry: true, showReconnect: res.status >= 500 });
        return { ok: false, status: res.status };
      }
      this.dismissError();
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
    const body = document.createElement("div");
    body.className = "min-w-0 flex-1 flex flex-col gap-0.5";
    const title = document.createElement("div");
    title.className = "font-medium text-foreground";
    title.textContent = this.errorState.title;
    body.appendChild(title);
    if (this.errorState.message) {
      const msg = document.createElement("div");
      msg.className = "text-xs text-muted-foreground";
      msg.textContent = this.errorState.message;
      body.appendChild(msg);
    }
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

    this.errorEl.append(body, acts);
    this.errorEl.hidden = false;
  }
}

if (typeof window !== "undefined" && typeof document !== "undefined") {
  const bootComposerAndPalette = () => {
    const root = document.getElementById("csg-composer-root");
    if (root) {
      const ctrl = new CsgComposerController(root);
      window.__csgComposer = ctrl;
      const theme = document.documentElement.dataset.theme || "snow";
      ctrl.initSnow(theme).catch((err) => console.error("[csg-composer-snow]", err));
      const palette = new CsgComposerPalette();
      palette.attach(root.querySelector("#csg-composer-input"), root);
      window.csgComposerPalette = palette;
      return;
    }
    const shellPrompt = document.getElementById("csg-shell-prompt");
    if (shellPrompt) {
      const apiBase = window.location.hostname === "cantseegravity.int.eli.gift"
        ? "https://cantseegravity.env.int.eli.gift"
        : "";
      const palette = new CsgComposerPalette({ apiBase });
      palette.attach(shellPrompt, document.getElementById("agent-input-box") || shellPrompt.closest(".surface-composer"));
      window.csgComposerPalette = palette;
    }
  };
  if (document.readyState === "loading") {
    window.addEventListener("DOMContentLoaded", bootComposerAndPalette, { once: true });
  } else {
    bootComposerAndPalette();
  }
}
