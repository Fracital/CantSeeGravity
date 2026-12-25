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
  SECTION_HEADER_H: 24,
  SECTION_GAP_H: 14,
  ROW_STRIDE_H: 33,
  OVERSCAN: 10
});

export const HUB_ZOOM = Object.freeze({
  KEY: "zoomLevel",
  STEP: 0.5,
  BASE: 1.2,
  MIN_LEVEL: Math.log(0.25) / Math.log(1.2),
  MAX_LEVEL: Math.log(5) / Math.log(1.2),
  DEFAULT_LEVEL: 0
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
  const root = typeof document !== "undefined" ? document.documentElement : null;
  if (root) {
    /*
     * Verbatim hubZoom.js + main.js:L16423 (--app-font-scale):
     * Scales workbench content via CSS zoom + --app-font-scale while keeping
     * window chrome / traffic lights unscaled. Never CSS transform:scale on body.
     */
    root.style.setProperty("--csg-zoom-level", String(clamped));
    root.style.setProperty("--csg-zoom-factor", factor.toFixed(4));
    root.style.setProperty("--app-font-scale", factor.toFixed(4));
    const pageEl = document.getElementById("page-container") || document.getElementById("agy-sheet");
    if (pageEl) {
      pageEl.style.zoom = String(factor);
    }
  }
  if (options.persist !== false && typeof localStorage !== "undefined") {
    try { localStorage.setItem(HUB_ZOOM.KEY, String(clamped)); } catch (_e) {}
  }
  return { level: clamped, factor };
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

export const GRID_LAYOUT_MODES = Object.freeze([
  "single",
  "split-horizontal",
  "split-vertical",
  "aux-docked"
]);

export function rotateLayoutMode(current) {
  const idx = GRID_LAYOUT_MODES.indexOf(current);
  return GRID_LAYOUT_MODES[(idx + 1) % GRID_LAYOUT_MODES.length];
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

export function clampTilingPercent(containerPx, axis, requestedPct) {
  const vMin = axis === "vertical" && containerPx > 0
    ? Math.min(50, (80 / containerPx) * 100)
    : 0;
  const minPct = Math.max(5, vMin);
  return Math.max(minPct, Math.min(100 - minPct, requestedPct));
}

export function createMultiMonitorAdapter() {
  const bridge = typeof window !== "undefined" ? window.agyMultiMonitorBridge : null;
  if (bridge) return bridge;
  return {
    getState: async () => ({ enabled: false, panes: [] }),
    setEnabled: async (enabled) => ({ enabled: Boolean(enabled) }),
    updateConfig: async (partial) => ({ ...partial }),
    swapMonitors: async () => ({ swapped: false }),
    resnapWindows: async () => ({ resnapped: false }),
    reportActivity: async () => {},
    reportWindowPanes: async () => {},
    pinConversation: async () => {},
    moveConversation: async () => {},
    rebalanceNow: async () => {},
    onStateChange: () => () => {},
    onApplyPanes: () => () => {}
  };
}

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
          items.push({ type: "row", row: r, h: GRID_CONSTANTS.ROW_STRIDE_H });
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
      const next = rowItems[Math.min(rowItems.length - 1, curIdx + 1)];
      if (next) this.openRow(next.row);
    } else if (ev.key === "ArrowUp") {
      ev.preventDefault();
      const prev = rowItems[Math.max(0, curIdx - 1)];
      if (prev) this.openRow(prev.row);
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
    canvas.className = "agy-virtual-canvas";
    canvas.style.height = `${this.totalHeight}px`;

    const scrollTop = this.scrollEl.scrollTop;
    const viewH = this.scrollEl.clientHeight || 753;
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
        sp.className = "agy-section-gap";
        sp.style.transform = `translateY(${y}px)`;
        canvas.appendChild(sp);
        continue;
      }

      if (it.type === "section-header") {
        const hdr = document.createElement("div");
        hdr.className = "agy-section-header";
        hdr.dataset.title = it.title;
        hdr.dataset.collapsed = String(Boolean(this.collapsed[it.sectionId]));
        hdr.style.transform = `translateY(${y}px)`;

        const inner = document.createElement("div");
        inner.className = "agy-section-header-inner";
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "agy-section-toggle";
        btn.innerHTML = `<span>${it.title}</span><span class="agy-section-chevron" aria-hidden="true">&#9662;</span>`;
        btn.addEventListener("click", () => this.toggleSection(it.sectionId));

        inner.appendChild(btn);
        hdr.appendChild(inner);
        canvas.appendChild(hdr);
      } else if (it.type === "row") {
        const rowEl = document.createElement("div");
        rowEl.className = "agy-tree-item";
        rowEl.dataset.index = String(i);
        rowEl.dataset.sidebarRowId = it.row.id;
        rowEl.dataset.rowKind = it.row.kind || "conversation";
        rowEl.dataset.selected = String(it.row.id === this.selectedId);
        rowEl.dataset.action = "grid.open_row";
        rowEl.setAttribute("role", "treeitem");
        rowEl.setAttribute("aria-selected", String(it.row.id === this.selectedId));
        rowEl.style.transform = `translateY(${y}px)`;
        rowEl.addEventListener("click", () => this.openRow(it.row));

        const titleEl = document.createElement("span");
        titleEl.className = "agy-row-title";
        titleEl.textContent = it.row.title;

        const trailing = document.createElement("div");
        trailing.className = "agy-row-trailing";

        const status = document.createElement("div");
        status.className = "agy-row-status";
        if (it.row.status === "loading") {
          const sp = document.createElement("span");
          sp.className = "agy-status-loading-spinner";
          status.appendChild(sp);
        } else if (it.row.status === "unread") {
          const dot = document.createElement("div");
          dot.className = "agy-status-unread-dot";
          status.appendChild(dot);
        } else if (it.row.age) {
          const age = document.createElement("span");
          age.textContent = it.row.age;
          status.appendChild(age);
        }

        const acts = document.createElement("div");
        acts.className = "agy-row-actions";

        const archBtn = document.createElement("button");
        archBtn.type = "button";
        archBtn.className = "agy-icon-btn";
        archBtn.setAttribute("aria-label", "Archive conversation");
        archBtn.textContent = "x";
        archBtn.addEventListener("click", (ev) => {
          ev.stopPropagation();
          this.archiveRow(it.row.id);
        });

        acts.appendChild(archBtn);
        trailing.appendChild(status);
        trailing.appendChild(acts);
        rowEl.appendChild(titleEl);
        rowEl.appendChild(trailing);
        canvas.appendChild(rowEl);
      }
    }

    this.scrollEl.replaceChildren(canvas);
  }
}

export function attachSidebarSash(sashEl, hairlineEl, sidebarOuterEl) {
  let width = GRID_CONSTANTS.SIDEBAR_DEFAULT_W;
  let collapsed = false;

  const applyWidth = (w) => {
    width = w;
    document.documentElement.style.setProperty("--sidebar-width", `${w}px`);
    sidebarOuterEl.style.width = `${w}px`;
    document.documentElement.dataset.agySidebarVisible = w > 0 ? "1" : "0";
  };

  const resetWidth = () => {
    collapsed = false;
    applyWidth(GRID_CONSTANTS.SIDEBAR_DEFAULT_W);
  };

  sashEl.addEventListener("dblclick", resetWidth);
  if (hairlineEl) hairlineEl.addEventListener("dblclick", resetWidth);

  sashEl.addEventListener("mousedown", (ev) => {
    ev.preventDefault();
    const startX = ev.clientX;
    const startW = width;
    sashEl.dataset.dragging = "true";
    sidebarOuterEl.dataset.dragging = "true";

    const shield = document.createElement("div");
    shield.style.cssText = "position:fixed;inset:0;z-index:9999;cursor:col-resize;";
    document.body.appendChild(shield);

    const onMove = (mEv) => {
      const next = startW + (mEv.clientX - startX);
      if (next < 120) {
        collapsed = true;
        applyWidth(0);
      } else {
        collapsed = false;
        applyWidth(clampSidebarWidth(window.innerWidth, next, false));
      }
    };
    const onUp = () => {
      delete sashEl.dataset.dragging;
      delete sidebarOuterEl.dataset.dragging;
      shield.remove();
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
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  });

  return {
    setSplit: (enabled, nextAxis = "horizontal") => {
      axis = nextAxis;
      splitterEl.dataset.axis = axis;
      splitterEl.dataset.splitOpen = String(Boolean(enabled));
      paneB.dataset.splitOpen = String(Boolean(enabled));
      gridEl.style.flexDirection = axis === "vertical" ? "column" : "row";
      if (enabled) {
        apply();
      } else {
        paneA.style.flex = "1 1 100%";
      }
    }
  };
}

export function bootWorkbenchGrid() {
  const scrollEl = document.getElementById("conversation-list-sidebar");
  const emptyEl = document.getElementById("conversation-list-empty");
  const newConvBtn = document.getElementById("new-conversation-button");
  const sashEl = document.getElementById("sidebar-sash");
  const hairlineEl = document.getElementById("sidebar-sash-hairline");
  const sidebarOuterEl = document.getElementById("sidebar-pane-wrap");
  const tilingGridEl = document.getElementById("tiling-grid");
  const tilingSplitterEl = document.getElementById("tiling-splitter");
  const paneA = document.getElementById("tiling-pane-primary");
  const paneB = document.getElementById("tiling-pane-secondary");
  const moreBtn = document.getElementById("more-actions-button");
  const hotboxBtn = document.getElementById("hotbox-button");
  const auxBtn = document.getElementById("toggle-side-panel-button");
  const auxSashEl = document.getElementById("aux-panel-sash");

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

  const sash = attachSidebarSash(sashEl, hairlineEl, sidebarOuterEl);
  const tiling = attachTilingSplitter(tilingGridEl, tilingSplitterEl, paneA, paneB);
  tiling.setSplit(false, "horizontal");

  if (moreBtn) {
    moreBtn.addEventListener("click", () => {
      moreBtn.dataset.open = String(moreBtn.dataset.open !== "true");
    });
  }

  let layoutMode = "single";
  const applyLayoutMode = (nextMode) => {
    layoutMode = GRID_LAYOUT_MODES.includes(nextMode) ? nextMode : "single";
    if (layoutMode === "single") {
      tiling.setSplit(false, "horizontal");
      document.body.dataset.auxOpen = "false";
    } else if (layoutMode === "split-horizontal") {
      tiling.setSplit(true, "horizontal");
      document.body.dataset.auxOpen = "false";
    } else if (layoutMode === "split-vertical") {
      tiling.setSplit(true, "vertical");
      document.body.dataset.auxOpen = "false";
    } else if (layoutMode === "aux-docked") {
      tiling.setSplit(false, "horizontal");
      document.body.dataset.auxOpen = "true";
    }
    if (auxBtn) {
      auxBtn.setAttribute("aria-expanded", String(document.body.dataset.auxOpen === "true"));
    }
    multiMonitor.reportWindowPanes({ mode: layoutMode });
    return layoutMode;
  };

  if (hotboxBtn) {
    hotboxBtn.addEventListener("click", () => {
      const next = rotateLayoutMode(layoutMode);
      applyLayoutMode(next);
      hotboxBtn.dataset.layoutMode = next;
    });
  }

  if (auxBtn) {
    auxBtn.addEventListener("click", () => {
      const next = document.body.dataset.auxOpen !== "true";
      document.body.dataset.auxOpen = String(next);
      auxBtn.setAttribute("aria-expanded", String(next));
    });
  }

  if (auxSashEl) {
    auxSashEl.addEventListener("mousedown", (ev) => {
      ev.preventDefault();
    });
  }

  const api = {
    tree,
    sash,
    tiling,
    multiMonitor,
    setRows: (rows) => tree.setRows(rows),
    rotateLayout: () => applyLayoutMode(rotateLayoutMode(layoutMode)),
    getLayoutMode: () => layoutMode,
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
