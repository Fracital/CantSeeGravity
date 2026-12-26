/*
 * State-driven workbench grid, split sash, tiling grid, and virtualized
 * conversation/project tree controller for web/ui/grid/.
 *
 * Zero hardcoded projects or conversations. Starts in the real empty state
 * (parity/reverse/bundles/main.js L20257) and renders rows only when supplied
 * by live application state via setRows() / setState() / csg:grid:state.
 */

export const GRID_CONSTANTS = Object.freeze({
  SIDEBAR_DEFAULT_W: 256,
  SIDEBAR_MIN_W: 256,
  SIDEBAR_MAX_W: 456,
  SIDEBAR_MIN_FILL_W: 309,
  CONTENT_MIN_W: 300,
  CONTENT_COMPACT_MIN_W: 180,
  SECTION_HEADER_H: 24,
  SECTION_GAP_H: 14,
  ROW_STRIDE_H: 33,
  OVERSCAN: 10,
  INITIAL_VIEW_H: 800
});

export const HUB_ZOOM = Object.freeze({
  KEY: "zoomLevel",
  STEP: 0.5,
  BASE: 1.2,
  MIN_LEVEL: Math.log(0.25) / Math.log(1.2),
  MAX_LEVEL: Math.log(5) / Math.log(1.2),
  DEFAULT_LEVEL: 0,
  DEFAULT_FONT_SIZE: 14
});

export function clampZoomLevel(level) {
  const n = Number(level);
  if (!Number.isFinite(n)) return HUB_ZOOM.DEFAULT_LEVEL;
  return Math.min(HUB_ZOOM.MAX_LEVEL, Math.max(HUB_ZOOM.MIN_LEVEL, n));
}

export function zoomFactorFromLevel(level) {
  return Math.pow(HUB_ZOOM.BASE, clampZoomLevel(level));
}

export function applyWorkbenchZoom(level, options = {}) {
  const clamped = clampZoomLevel(level);
  const factor = zoomFactorFromLevel(clamped);
  const fontSize = Math.round(HUB_ZOOM.DEFAULT_FONT_SIZE * factor * 100) / 100;
  const root = typeof document !== "undefined" ? document.documentElement : null;
  if (root) {
    /*
     * Matches main.js F$c(a=G$c): set only --app-font-scale and --font-size
     * on document.documentElement.style, removing both at default 14px.
     */
    if (fontSize === HUB_ZOOM.DEFAULT_FONT_SIZE) {
      root.style.removeProperty("--app-font-scale");
      root.style.removeProperty("--font-size");
    } else {
      root.style.setProperty("--app-font-scale", String(fontSize / HUB_ZOOM.DEFAULT_FONT_SIZE));
      root.style.setProperty("--font-size", `${fontSize}px`);
    }
  }
  if (options.persist !== false && typeof localStorage !== "undefined") {
    try { localStorage.setItem(HUB_ZOOM.KEY, String(clamped)); } catch (_e) {}
  }
  return { level: clamped, factor, fontSize };
}

export function stepWorkbenchZoom(action) {
  let cur = HUB_ZOOM.DEFAULT_LEVEL;
  if (typeof localStorage !== "undefined") {
    try {
      const saved = parseFloat(localStorage.getItem(HUB_ZOOM.KEY));
      if (Number.isFinite(saved)) cur = saved;
    } catch (_e) {}
  }
  const next = action === "reset"
    ? HUB_ZOOM.DEFAULT_LEVEL
    : cur + (action === "in" ? HUB_ZOOM.STEP : -HUB_ZOOM.STEP);
  return applyWorkbenchZoom(next, { persist: true });
}

export function clampSidebarWidth(viewportW, requestedW, collapsed) {
  if (collapsed) return 0;
  const fillLimit = Math.max(0, viewportW - GRID_CONSTANTS.SIDEBAR_MIN_FILL_W);
  const maxW = Math.min(GRID_CONSTANTS.SIDEBAR_MAX_W, fillLimit);
  let w = requestedW;
  if (w < GRID_CONSTANTS.SIDEBAR_MIN_W && maxW >= GRID_CONSTANTS.SIDEBAR_MIN_W) {
    w = GRID_CONSTANTS.SIDEBAR_MIN_W;
  }
  return Math.max(0, Math.min(w, maxW));
}

export function clampTilingPercent(containerPx, _axis, requestedPct, compact = false) {
  const minPx = compact ? GRID_CONSTANTS.CONTENT_COMPACT_MIN_W : GRID_CONSTANTS.CONTENT_MIN_W;
  const minPct = containerPx > 0 ? Math.min(50, (minPx / containerPx) * 100) : 0;
  return Math.max(minPct, Math.min(100 - minPct, requestedPct));
}

export function createMultiMonitorAdapter() {
  const listeners = new Set();
  const paneListeners = new Set();
  let state = { enabled: false, panes: [] };

  const post = (type, payload) => {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent(`csg:grid:${type}`, { detail: payload }));
      if (window.parent && window.parent !== window && typeof window.parent.postMessage === "function") {
        try {
          window.parent.postMessage({ type: `csg:grid:${type}`, payload }, window.location.origin);
        } catch (_e) {}
      }
    }
  };

  return {
    getState: async () => ({ ...state, panes: [...state.panes] }),
    setEnabled: async (enabled) => {
      state = { ...state, enabled: Boolean(enabled) };
      for (const fn of listeners) fn(state);
      return { enabled: state.enabled };
    },
    updateConfig: async (partial) => {
      state = { ...state, ...partial };
      for (const fn of listeners) fn(state);
      return { ...state };
    },
    swapMonitors: async () => ({ swapped: false }),
    resnapWindows: async () => ({ resnapped: false }),
    reportActivity: async (payload) => { post("activity", payload); },
    reportWindowPanes: async (payload) => {
      if (payload && Array.isArray(payload.panes)) {
        state = { ...state, panes: [...payload.panes] };
      }
      for (const fn of paneListeners) fn(payload);
      post("window-panes", payload);
    },
    pinConversation: async (payload) => { post("pin-conversation", payload); },
    moveConversation: async (payload) => { post("move-conversation", payload); },
    rebalanceNow: async () => { post("rebalance", {}); },
    onStateChange: (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    onApplyPanes: (fn) => {
      paneListeners.add(fn);
      return () => paneListeners.delete(fn);
    }
  };
}

function getLayoutVarsRules() {
  if (typeof document === "undefined") return [];
  let styleEl = document.getElementById("agy-layout-vars-style");
  if (!styleEl) {
    styleEl = document.createElement("style");
    styleEl.id = "agy-layout-vars-style";
    styleEl.textContent =
      ".agy-layout-vars { --sidebar-width: 256px; --aux-pane-width: 0px; --settled-content-width: 100%; }\n" +
      ".agy-portaled-layout-vars { --sidebar-width: 256px; --aux-pane-width: 0px; }";
    document.head.appendChild(styleEl);
  }
  const sheet = styleEl.sheet;
  if (!sheet || !sheet.cssRules) return [];
  return Array.from(sheet.cssRules).filter((r) => typeof CSSStyleRule !== "undefined" && r instanceof CSSStyleRule);
}

function createSvgIcon(width, height, pathD) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("xmlns", ns);
  svg.setAttribute("width", String(width));
  svg.setAttribute("height", String(height));
  svg.setAttribute("viewBox", "0 -960 960 960");
  svg.setAttribute("fill", "currentColor");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(ns, "path");
  path.setAttribute("d", pathD);
  svg.appendChild(path);
  return svg;
}

const CHEVRON_DOWN_PATH =
  "M466.54-375.23q-6.23-2.31-11.85-7.92L274.92-562.92q-8.31-8.31-8.5-20.88t8.5-21.27T296-613.77t21.08,8.69L480-442.15L642.92-605.08q8.31-8.31 20.88-8.5t21.27,8.5T693.77-584t-8.69,21.08L505.31-383.15q-5.62,5.62-11.85,7.92T480-372.92t-13.46-2.31Z";

const ARCHIVE_ICON_PATH =
  "M480-256.16L626.15-402.31L584-444.46l-74,74v-178H450v178l-74-74l-42.15,42.15L480-256.16ZM200-643.85v431.54q0,5.39 3.46,8.85t8.85,3.46H747.69q5.39,0 8.85-3.46t3.46-8.85V-643.85H200ZM215.39-140q-29.92,0-52.65-22.73T140-215.39V-679.77q0-12.85 4.12-24.5t12.35-21.5l56.15-67.92q9.85-12.85 24.62-19.58T268.46-820h422.3q16.46,0 31.42,6.73T747-793.69L803.54-725q8.23,9.85 12.35,21.69T820-678.61v463.23q0,29.92-22.73,52.65T744.61-140H215.39Zm0.23-563.84H744l-43.62-51.92q-1.92-1.92-4.42-3.08T690.77-760H268.85q-2.69,0-5.19,1.15t-4.42,3.08l-43.62,51.92ZM480-421.92Z";

const LOADING_DOT_DELAYS = ["0s", "-1.05s", "-0.35s", "-0.7s"];

export class ConversationTreeController {
  constructor(scrollEl, emptyEl, options = {}) {
    this.scrollEl = scrollEl;
    this.emptyEl = emptyEl;
    this.onOpenConversation = options.onOpenConversation || null;
    this.onOpenProject = options.onOpenProject || null;
    this.rows = [];
    this.collapsed = {};
    this.selectedId = null;
    this.items = [];
    this.offsets = [];
    this.totalHeight = 0;

    this._onScroll = () => this.renderWindow();
    this._onKeyDown = (ev) => this.handleKeyDown(ev);
    this.scrollEl.addEventListener("scroll", this._onScroll, { passive: true });
    this.scrollEl.addEventListener("keydown", this._onKeyDown);

    if (this.emptyEl) {
      this.emptyEl.addEventListener("click", () => {
        this.scrollEl.focus();
      });
    }

    this.renderWindow();
  }

  setRows(rows) {
    this.rows = Array.isArray(rows) ? rows.map((r) => ({ ...r })) : [];
    if (this.selectedId && !this.rows.some((r) => r.id === this.selectedId)) {
      this.selectedId = null;
    }
    this.rebuildModel();
    this.renderWindow();
  }

  rebuildModel() {
    const items = [];
    const groups = new Map();
    for (const r of this.rows) {
      const sec = r.section || "conversations";
      if (!groups.has(sec)) groups.set(sec, []);
      groups.get(sec).push(r);
    }

    let firstGroup = true;
    for (const [sectionId, groupRows] of groups.entries()) {
      if (!firstGroup) {
        items.push({ type: "spacer", h: GRID_CONSTANTS.SECTION_GAP_H });
      }
      firstGroup = false;
      const title = sectionId.charAt(0).toUpperCase() + sectionId.slice(1);
      items.push({ type: "section-header", sectionId, title, h: GRID_CONSTANTS.SECTION_HEADER_H });
      if (!this.collapsed[sectionId]) {
        for (const r of groupRows) {
          items.push({ type: "row", sectionId, row: r, h: GRID_CONSTANTS.ROW_STRIDE_H });
        }
      }
    }

    let y = 0;
    const offsets = new Array(items.length);
    for (let i = 0; i < items.length; i++) {
      offsets[i] = y;
      y += items[i].h;
    }
    this.items = items;
    this.offsets = offsets;
    this.totalHeight = y;
  }

  toggleSection(sectionId) {
    this.collapsed[sectionId] = !this.collapsed[sectionId];
    this.rebuildModel();
    this.renderWindow();
  }

  openRow(row) {
    if (!row) return;
    this.selectedId = row.id;
    this.renderWindow();
    if (row.kind === "project") {
      if (this.onOpenProject) this.onOpenProject(row);
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("csg:grid:open-project", { detail: { project: row } }));
      }
    } else {
      if (this.onOpenConversation) this.onOpenConversation(row);
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("csg:grid:open-conversation", { detail: { conversation: row } }));
      }
    }
  }

  archiveRow(id) {
    this.rows = this.rows.filter((r) => r.id !== id);
    if (this.selectedId === id) this.selectedId = null;
    this.rebuildModel();
    this.renderWindow();
  }

  scrollToIndex(index) {
    if (index < 0 || index >= this.items.length) return;
    const top = this.offsets[index];
    const bottom = top + this.items[index].h;
    const viewTop = this.scrollEl.scrollTop;
    const viewBottom = viewTop + this.scrollEl.clientHeight;
    if (top < viewTop) {
      this.scrollEl.scrollTop = top;
    } else if (bottom > viewBottom) {
      this.scrollEl.scrollTop = Math.max(0, bottom - this.scrollEl.clientHeight);
    }
  }

  handleKeyDown(ev) {
    const rowItems = this.items.filter((it) => it.type === "row");
    if (rowItems.length === 0) return;
    const curIdx = rowItems.findIndex((it) => it.row.id === this.selectedId);
    if (ev.key === "ArrowDown") {
      ev.preventDefault();
      const next = rowItems[curIdx < 0 ? 0 : Math.min(rowItems.length - 1, curIdx + 1)];
      if (next) this.openRow(next.row);
    } else if (ev.key === "ArrowUp") {
      ev.preventDefault();
      const prev = rowItems[curIdx < 0 ? rowItems.length - 1 : Math.max(0, curIdx - 1)];
      if (prev) this.openRow(prev.row);
    } else if (ev.key === "Home") {
      ev.preventDefault();
      this.openRow(rowItems[0].row);
    } else if (ev.key === "End") {
      ev.preventDefault();
      this.openRow(rowItems[rowItems.length - 1].row);
    }
  }

  renderWindow() {
    if (this.items.length === 0) {
      if (this.emptyEl) {
        this.scrollEl.replaceChildren(this.emptyEl);
      } else {
        this.scrollEl.replaceChildren();
      }
      return;
    }

    const canvas = document.createElement("div");
    canvas.className = "w-full relative";
    canvas.style.height = `${this.totalHeight}px`;

    const scrollTop = this.scrollEl.scrollTop;
    const viewH = this.scrollEl.clientHeight || GRID_CONSTANTS.INITIAL_VIEW_H;
    let first = 0;
    while (first < this.items.length && this.offsets[first] + this.items[first].h < scrollTop) {
      first++;
    }
    let last = first;
    while (last < this.items.length && this.offsets[last] < scrollTop + viewH) {
      last++;
    }
    const start = Math.max(0, first - GRID_CONSTANTS.OVERSCAN);
    const end = Math.min(this.items.length, last + GRID_CONSTANTS.OVERSCAN);

    for (let i = start; i < end; i++) {
      const it = this.items[i];
      const y = this.offsets[i];

      if (it.type === "spacer") {
        const sp = document.createElement("div");
        sp.dataset.index = String(i);
        sp.style.position = "absolute";
        sp.style.top = "0px";
        sp.style.left = "0px";
        sp.style.width = "100%";
        sp.style.height = `${it.h}px`;
        sp.style.transform = `translateY(${y}px)`;
        canvas.appendChild(sp);
        continue;
      }

      if (it.type === "section-header") {
        const isCollapsed = Boolean(this.collapsed[it.sectionId]);
        const outerHdr = document.createElement("div");
        outerHdr.dataset.index = String(i);
        outerHdr.dataset.sidebarSectionDropId = it.sectionId;
        outerHdr.className = "bg-sidebar";
        outerHdr.style.position = "absolute";
        outerHdr.style.top = "0px";
        outerHdr.style.left = "0px";
        outerHdr.style.width = "100%";
        outerHdr.style.transform = `translateY(${y}px)`;
        outerHdr.style.zIndex = "10";

        const secHdr = document.createElement("div");
        secHdr.dataset.testid = "section-header";
        secHdr.dataset.title = it.title;
        secHdr.dataset.collapsed = String(isCollapsed);

        const innerHdr = document.createElement("div");
        innerHdr.dataset.testid = `${it.sectionId}-section-header`;
        innerHdr.className = "group/section-header flex items-center justify-between select-none pl-2 py-1 pr-1 bg-sidebar";

        const h2 = document.createElement("h2");
        h2.className = "text-sm select-none m-0 min-w-0 flex items-center text-foreground/50 font-medium";

        const btn = document.createElement("button");
        btn.type = "button";
        btn.setAttribute("aria-expanded", String(!isCollapsed));
        btn.className =
          "flex min-w-0 items-center border-none bg-transparent p-0 text-left cursor-pointer font-inherit text-inherit rounded focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring gap-1.5";
        btn.addEventListener("click", () => this.toggleSection(it.sectionId));

        const titleSpan = document.createElement("span");
        titleSpan.className = "truncate";
        titleSpan.textContent = it.title;

        const chevron = createSvgIcon(12, 12, CHEVRON_DOWN_PATH);
        chevron.setAttribute(
          "class",
          "shrink-0 transition-[opacity,transform] duration-150 opacity-0 group-hover/section-header:opacity-100 group-focus-within/section-header:opacity-100"
        );
        if (isCollapsed) {
          chevron.style.transform = "rotate(-90deg)";
        }

        btn.appendChild(titleSpan);
        btn.appendChild(chevron);
        h2.appendChild(btn);
        innerHdr.appendChild(h2);
        secHdr.appendChild(innerHdr);
        outerHdr.appendChild(secHdr);
        canvas.appendChild(outerHdr);
      } else if (it.type === "row") {
        const isSelected = it.row.id === this.selectedId;
        const rowWrap = document.createElement("div");
        rowWrap.dataset.index = String(i);
        rowWrap.dataset.sidebarSectionId = it.sectionId || it.row.section || "conversations";
        rowWrap.dataset.sidebarRowId = it.row.id;
        rowWrap.className = "pb-[1px]";
        rowWrap.style.position = "absolute";
        rowWrap.style.top = "0px";
        rowWrap.style.left = "0px";
        rowWrap.style.width = "100%";
        rowWrap.style.transform = `translateY(${y}px)`;
        rowWrap.style.zIndex = "1";

        const rowEl = document.createElement("div");
        rowEl.dataset.testid = "conversation-row-sidebar";
        rowEl.dataset.cascadeId = it.row.cascadeId || it.row.id;
        rowEl.dataset.pinned = String(Boolean(it.row.pinned || it.sectionId === "pinned"));
        rowEl.dataset.subtext = it.row.subtext || "";
        rowEl.dataset.selected = String(isSelected);
        rowEl.className =
          "relative w-full select-none [-webkit-touch-callout:none] cursor-pointer flex flex-row justify-between rounded-lg agy-sidebar-row group rounded-[7px] px-2 py-1.5 items-center hover:bg-sidebar-muted hover:![--row-bg:var(--sidebar-muted)]";
        rowEl.style.setProperty("--row-bg", "var(--sidebar)");

        const overlayLink = document.createElement("a");
        overlayLink.href = `/c/${encodeURIComponent(it.row.id)}`;
        overlayLink.className =
          "agy-button agy-button-custom inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 absolute inset-0 no-underline focus-visible:![--tw-ring-inset:inset] rounded-lg";
        overlayLink.setAttribute("aria-label", it.row.title || "");
        overlayLink.setAttribute("draggable", "false");
        overlayLink.addEventListener("click", (ev) => {
          ev.preventDefault();
          this.openRow(it.row);
        });

        const titleWrap = document.createElement("div");
        titleWrap.className = "relative flex gap-2 grow min-w-0 items-center pointer-events-none";
        const titleInner = document.createElement("div");
        titleInner.className = "flex flex-col items-start min-w-0 transition-opacity w-full text-secondary-foreground group-hover:text-foreground";
        const titleRow = document.createElement("div");
        titleRow.className = "flex items-center gap-1.5 min-w-0 w-full";
        const titleSpan = document.createElement("span");
        titleSpan.className = "truncate inline-block truncate text-left w-full";
        titleSpan.textContent = it.row.title || "";
        titleRow.appendChild(titleSpan);
        titleInner.appendChild(titleRow);
        titleWrap.appendChild(titleInner);

        const trailing = document.createElement("div");
        trailing.className = "relative flex items-center shrink-0 ml-2 pointer-events-none";
        const trailingInner = document.createElement("div");
        trailingInner.className = "relative flex items-center min-h-[1lh]";

        const acts = document.createElement("div");
        acts.className =
          "agy-row-actions flex items-center justify-end gap-0.5 z-10 absolute top-0 bottom-0 -right-1 pl-6 [&>*]:pointer-events-auto can-hover:opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 group-has-[:focus-visible]:opacity-100 has-[:focus-visible]:opacity-100";
        acts.style.background = "linear-gradient(to right, transparent 0%, var(--row-bg) 25%)";

        const archBtn = document.createElement("button");
        archBtn.type = "button";
        archBtn.className =
          "agy-button agy-button-icon inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary h-6 w-6 shrink-0 flex items-center justify-center rounded-md";
        archBtn.setAttribute("aria-label", "Archive conversation");
        archBtn.dataset.testid = "conversation-archive-button";
        archBtn.appendChild(createSvgIcon(16, 16, ARCHIVE_ICON_PATH));
        archBtn.addEventListener("click", (ev) => {
          ev.stopPropagation();
          this.archiveRow(it.row.id);
        });
        acts.appendChild(archBtn);

        const status = document.createElement("div");
        status.className =
          "agy-row-status items-center gap-1.5 flex group-hover:opacity-0 group-has-[:focus-visible]:opacity-0 has-[:focus-visible]:opacity-0";
        if (it.row.status === "loading") {
          const sp = document.createElement("span");
          sp.setAttribute("aria-hidden", "true");
          sp.className = "grid place-content-center shrink-0 opacity-70";
          sp.dataset.testid = "status-loading-spinner";
          sp.style.width = "16px";
          sp.style.height = "16px";
          sp.style.gridTemplateColumns = "repeat(2, 4px)";
          sp.style.gap = "2px";
          for (const delay of LOADING_DOT_DELAYS) {
            const dot = document.createElement("span");
            dot.setAttribute("data-agent-state-dot", "");
            dot.className = "rounded-full bg-current";
            dot.style.width = "4px";
            dot.style.height = "4px";
            dot.style.animation = `agentStateDot 1.4s ease-in-out ${delay} infinite`;
            sp.appendChild(dot);
          }
          status.appendChild(sp);
        } else if (it.row.status === "unread") {
          const dotWrap = document.createElement("div");
          dotWrap.dataset.testid = "status-unread-dot";
          dotWrap.dataset.tone = "primary";
          dotWrap.className = "relative flex items-center justify-center";
          dotWrap.style.width = "16px";
          dotWrap.style.height = "16px";
          const ring = document.createElement("div");
          ring.className = "absolute h-3.5 w-3.5 bg-primary rounded-full opacity-10";
          const core = document.createElement("div");
          core.className = "h-1.5 w-1.5 bg-primary rounded-full";
          dotWrap.appendChild(ring);
          dotWrap.appendChild(core);
          status.appendChild(dotWrap);
        } else if (it.row.age) {
          const age = document.createElement("span");
          age.dataset.screenshotVolatile = "true";
          age.className = "text-sm text-foreground opacity-60 min-w-4 shrink-0 text-right tabular-nums";
          age.textContent = it.row.age;
          status.appendChild(age);
        }

        trailingInner.appendChild(acts);
        trailingInner.appendChild(status);
        trailing.appendChild(trailingInner);

        rowEl.appendChild(overlayLink);
        rowEl.appendChild(titleWrap);
        rowEl.appendChild(trailing);
        rowWrap.appendChild(rowEl);
        canvas.appendChild(rowWrap);
      }
    }

    this.scrollEl.replaceChildren(canvas);
  }
}

export function attachSidebarSash(sashEl, _hairlineEl, _sidebarOuterEl, sheetEl = null) {
  let width = GRID_CONSTANTS.SIDEBAR_DEFAULT_W;
  let collapsed = false;
  const resolvedSheet = sheetEl || (typeof document !== "undefined" ? document.querySelector(".agy-sheet") : null);
  const handleEl = sashEl.matches("[data-sash-handle]")
    ? sashEl
    : sashEl.querySelector("[data-sash-handle]") || sashEl;

  const applyWidth = (w) => {
    width = w;
    for (const rule of getLayoutVarsRules()) {
      rule.style.setProperty("--sidebar-width", `${w}px`);
    }
    if (resolvedSheet) {
      if (w <= 0) {
        resolvedSheet.dataset.sidebarClosed = "true";
      } else {
        delete resolvedSheet.dataset.sidebarClosed;
      }
    }
    if (typeof document !== "undefined") {
      document.documentElement.dataset.agySidebarVisible = w > 0 ? "1" : "0";
    }
  };

  const resetWidth = () => {
    collapsed = false;
    applyWidth(GRID_CONSTANTS.SIDEBAR_DEFAULT_W);
  };

  handleEl.addEventListener("dblclick", resetWidth);

  handleEl.addEventListener("mousedown", (ev) => {
    ev.preventDefault();
    const startX = ev.clientX;
    const startW = width;
    handleEl.dataset.dragging = "true";

    const onMove = (mEv) => {
      const next = startW + (mEv.clientX - startX);
      collapsed = false;
      applyWidth(clampSidebarWidth(window.innerWidth, next, false));
    };
    const onUp = () => {
      delete handleEl.dataset.dragging;
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  });

  return {
    toggle: () => {
      collapsed = !collapsed;
      applyWidth(collapsed ? 0 : GRID_CONSTANTS.SIDEBAR_DEFAULT_W);
    }
  };
}

export function attachTilingSplitter(gridEl, splitterEl, paneA, paneB) {
  let ratio = 50;
  let axis = "horizontal";

  const apply = () => {
    paneA.style.flex = `0 0 ${ratio}%`;
    paneB.style.flex = `1 1 ${100 - ratio}%`;
  };

  splitterEl.addEventListener("mousedown", (ev) => {
    ev.preventDefault();
    splitterEl.dataset.dragging = "";
    const rect = gridEl.getBoundingClientRect();
    const onMove = (mEv) => {
      const rawPct = axis === "vertical"
        ? ((mEv.clientY - rect.top) / rect.height) * 100
        : ((mEv.clientX - rect.left) / rect.width) * 100;
      const containerPx = axis === "vertical" ? rect.height : rect.width;
      ratio = clampTilingPercent(containerPx, axis, rawPct);
      apply();
    };
    const onUp = () => {
      delete splitterEl.dataset.dragging;
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  });

  return {
    setSplit: (enabled, nextAxis = "horizontal") => {
      axis = nextAxis;
      const isSplit = Boolean(enabled);
      splitterEl.setAttribute("data-testid", "tiling-splitter");
      splitterEl.dataset.axis = axis;
      if (axis === "horizontal") {
        splitterEl.dataset.top = "";
      } else {
        delete splitterEl.dataset.top;
      }

      if (isSplit) {
        gridEl.dataset.splitPanes = "true";
      } else {
        delete gridEl.dataset.splitPanes;
      }

      paneA.dataset.tilingPane = "top";
      paneA.dataset.edgeLeft = "";
      if (axis === "vertical") {
        paneA.dataset.edgeRight = "";
        delete paneA.dataset.edgeBottom;
      } else {
        paneA.dataset.edgeBottom = "";
        delete paneA.dataset.edgeRight;
      }

      paneB.dataset.tilingPane = axis === "vertical" ? "" : "top";
      paneB.dataset.edgeRight = "";
      paneB.dataset.edgeBottom = "";
      if (axis === "vertical") {
        paneB.dataset.edgeLeft = "";
      } else {
        delete paneB.dataset.edgeLeft;
      }

      gridEl.style.flexDirection = axis === "vertical" ? "column" : "row";
      if (isSplit) {
        apply();
      } else {
        paneA.style.flex = "1 1 100%";
      }
    }
  };
}

export function bootWorkbenchGrid() {
  const scrollEl = document.querySelector('[data-testid="conversation-list-sidebar"]') ||
    document.querySelector('[data-sidebar-scroll-container="true"]');
  const emptyEl = scrollEl ? scrollEl.querySelector('[data-testid="conversation-list-empty"]') : null;
  const newConvBtn = document.querySelector('[data-testid="new-conversation-button"]');
  const sashContainer = document.querySelector('[data-split-sash="true"]');
  const sashEl = document.querySelector('[data-testid="sidebar-sash"]') ||
    (sashContainer && (sashContainer.querySelector("[data-sash-handle]") || sashContainer));
  const sidebarOuterEl = document.querySelector('[data-split-root="true"] > :first-child');
  const sheetEl = document.querySelector(".agy-sheet");
  const tilingGridEl = document.querySelector("[data-split-panes]") ||
    (sheetEl && sheetEl.querySelector("[data-main-content-body]"));
  const tilingSplitterEl = document.querySelector('[data-testid="tiling-splitter"]');
  const tilingPanes = document.querySelectorAll("[data-tiling-pane]");
  const paneA = tilingPanes[0] || null;
  const paneB = tilingPanes[1] || null;
  const auxBtn = document.querySelector('[data-testid="toggle-side-panel-button"]') ||
    document.querySelector('[aria-label="Toggle Side Panel"]');

  const multiMonitor = createMultiMonitorAdapter();

  /* Safe no-throw guard when imported into a host shell without standalone grid DOM */
  if (!scrollEl || !tilingGridEl || !tilingSplitterEl || !paneA || !paneB || !sashEl || !sidebarOuterEl) {
    const api = {
      tree: null,
      sash: null,
      tiling: null,
      multiMonitor,
      setRows: () => {}
    };
    if (typeof window !== "undefined") {
      window.CSGGrid = api;
    }
    return api;
  }

  const tree = new ConversationTreeController(scrollEl, emptyEl, {
    onOpenConversation: (row) => {
      multiMonitor.reportActivity({ conversationId: row.id });
    }
  });

  if (newConvBtn) {
    newConvBtn.addEventListener("click", () => {
      tree.selectedId = null;
      tree.renderWindow();
      window.dispatchEvent(new CustomEvent("csg:grid:new-conversation"));
    });
  }

  window.addEventListener("csg:grid:state", (ev) => {
    const detail = ev && ev.detail ? ev.detail : {};
    if (Array.isArray(detail.rows)) {
      tree.setRows(detail.rows);
    }
  });

  const sash = attachSidebarSash(sashEl, null, sidebarOuterEl, sheetEl);
  const tiling = attachTilingSplitter(tilingGridEl, tilingSplitterEl, paneA, paneB);
  tiling.setSplit(false, "horizontal");

  let sidePanelPresentation = "closed";
  const setSidePanelPresentation = (next) => {
    sidePanelPresentation = next === "docked" || next === "maximized" ? next : "closed";
    if (sheetEl) {
      if (sidePanelPresentation === "docked") {
        sheetEl.dataset.sidePanelDocked = "true";
        delete sheetEl.dataset.sidePanelMaximized;
      } else if (sidePanelPresentation === "maximized") {
        sheetEl.dataset.sidePanelMaximized = "true";
        delete sheetEl.dataset.sidePanelDocked;
      } else {
        delete sheetEl.dataset.sidePanelDocked;
        delete sheetEl.dataset.sidePanelMaximized;
      }
    }
    if (auxBtn) {
      auxBtn.setAttribute("aria-expanded", String(sidePanelPresentation !== "closed"));
    }
    multiMonitor.reportWindowPanes({ sidePanelPresentation });
    return sidePanelPresentation;
  };

  if (auxBtn) {
    auxBtn.addEventListener("click", () => {
      setSidePanelPresentation(sidePanelPresentation === "closed" ? "docked" : "closed");
    });
  }

  const api = {
    tree,
    sash,
    tiling,
    multiMonitor,
    setRows: (rows) => tree.setRows(rows),
    setSidePanelPresentation,
    getSidePanelPresentation: () => sidePanelPresentation,
    zoomIn: () => stepWorkbenchZoom("in"),
    zoomOut: () => stepWorkbenchZoom("out"),
    resetZoom: () => stepWorkbenchZoom("reset"),
    applyZoom: (level) => applyWorkbenchZoom(level)
  };
  if (typeof window !== "undefined") {
    window.CSGGrid = api;
  }
  return api;
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootWorkbenchGrid, { once: true });
  } else {
    bootWorkbenchGrid();
  }
}
