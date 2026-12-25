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

    /* Snow dismiss button */
    if (this.snowDismissBtn) {
      this.snowDismissBtn.addEventListener("click", () => this.setSnowEnabled(false));
    }

    /* Message input + Enter to submit */
    if (this.inputEl) {
      this.inputEl.addEventListener("input", () => this._syncInputState());
      this.inputEl.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter" && !ev.shiftKey) {
          ev.preventDefault();
          this.submit();
        }
      });
    }

    if (this.micBtn) {
      this.micBtn.addEventListener("click", () => {
        const next = this.micBtn.dataset.recording !== "true";
        this.micBtn.dataset.recording = String(next);
        this.micBtn.setAttribute("aria-pressed", String(next));
      });
    }

    if (this.sendBtn) {
      this.sendBtn.addEventListener("click", () => this.submit());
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

  addAttachment(kind, name) {
    const id = `${kind}:${name}:${Date.now()}`;
    this.attachments.push({ id, kind, name });
    this._renderAttachments();
    this._syncInputState();
  }

  _renderAttachments() {
    if (!this.attachmentsEl) return;
    this.attachmentsEl.textContent = "";
    for (const att of this.attachments) {
      const chip = document.createElement("span");
      chip.className = "csg-attachment-chip";
      const label = document.createElement("span");
      label.textContent = att.name;
      const rm = document.createElement("button");
      rm.type = "button";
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
      this.sendBtn.dataset.ready = hasContent ? "true" : "false";
    }
  }

  submit() {
    const text = (this.inputEl?.textContent || "").trim();
    if (!text && this.attachments.length === 0) return;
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

if (typeof window !== "undefined" && typeof document !== "undefined") {
  window.addEventListener("DOMContentLoaded", () => {
    const root = document.getElementById("csg-composer-root");
    if (!root) return;
    const ctrl = new CsgComposerController(root);
    window.__csgComposer = ctrl;
    const theme = document.documentElement.dataset.theme || "snow";
    ctrl.initSnow(theme).catch((err) => console.error("[csg-composer-snow]", err));
  });
}
