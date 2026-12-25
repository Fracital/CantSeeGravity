/*
 * Antigravity Workbench Grid Layout & Shell Containers (Part A: A-M)
 * Implements the captured fOd SplitPane drag math (main.js:L18857-18868),
 * .agy-layout-vars synchronization (main.js:L23574-23586), virtualized
 * conversation-list-sidebar (main.js:L20251-20259), and all 16 C ABI event
 * bindings (CSG_GRID_A_EV_3101..3116).
 *
 * Strictly data-driven: zero hardcoded projects or conversations.
 * Folder/branch selector (#composer-meta-grid) only renders on the
 * "new-conversation" route.
 */
(function () {
  "use strict";

  var SIDEBAR_DEFAULT_W = 256;
  var SIDEBAR_MIN_W = 180;
  var SIDEBAR_MAX_W = 480;
  var CONTENT_MIN_W = 300;
  var AUX_DEFAULT_W = 360;
  var COLLAPSE_OVERSHOOT_PX = 64;
  var VIRTUAL_ROW_H = 33;
  var VIRTUAL_OVERSCAN = 10;

  /* Exact zoom constants from parity/reverse/asar/dist/hubZoom.js:9-10 and ipcHandlers.js:621-622 */
  var ZOOM_LEVEL_KEY = "zoomLevel";
  var ZOOM_STEP = 0.5;
  var ZOOM_MIN_LEVEL = Math.log(0.25) / Math.log(1.2); /* 25% (-7.6036) */
  var ZOOM_MAX_LEVEL = Math.log(5.0) / Math.log(1.2);  /* 500% (+8.8275) */
  var ZOOM_FACTOR_BASE = 1.2; /* Chromium/Electron zoomFactor = 1.2 ** zoomLevel */
  var BASE_FONT_SIZE_PX = 14; /* parity/reverse/bundles/main.js:16423 */

  var ROTATION_LAYOUTS = [
    { id: "default-left",  sidebarSide: "left",  sidebarOpen: true,  auxOpen: false, sidebarWidth: 256, auxWidth: 0 },
    { id: "docked-aux",    sidebarSide: "left",  sidebarOpen: true,  auxOpen: true,  sidebarWidth: 256, auxWidth: 628.8 },
    { id: "right-sidebar", sidebarSide: "right", sidebarOpen: true,  auxOpen: false, sidebarWidth: 256, auxWidth: 0 },
    { id: "focus-sheet",   sidebarSide: "left",  sidebarOpen: false, auxOpen: false, sidebarWidth: 0,   auxWidth: 0 }
  ];

  var state = {
    route: "home",
    rotationIndex: 0,
    sidebarSide: "left",
    sidebarOpen: true,
    sidebarWidth: SIDEBAR_DEFAULT_W,
    auxOpen: false,
    auxWidth: AUX_DEFAULT_W,
    zoomLevel: 0,
    modalOpen: false,
    activeWorkspace: "",
    activeCheckout: "",
    activeConversationId: null,
    activeProjectId: null,
    lastAction: null,
    projects: [],
    rows: []
  };

  var rootEl = document.getElementById("root");
  var sidebarPaneEl = document.getElementById("sidebar-pane");
  var auxEl = document.getElementById("aux-pane-container");
  var backdropEl = document.getElementById("modal-backdrop");
  var scrollEl = document.getElementById("conversation-list-sidebar");
  var stageEl = document.getElementById("conversation-virtual-stage");
  var workspaceBtnEl = document.getElementById("ctrl-workspace");
  var checkoutBtnEl = document.getElementById("ctrl-local-checkout");

  function dispatchAction(actionName, payload) {
    state.lastAction = actionName;
    if (typeof CustomEvent === "function") {
      window.dispatchEvent(new CustomEvent("csg:grid-a:action", {
        detail: { action: actionName, payload: payload || null }
      }));
    }
  }

  function syncLayoutVars() {
    var vw = window.innerWidth || 1829;
    var sbW = state.sidebarOpen ? Math.min(state.sidebarWidth, Math.max(0, vw - CONTENT_MIN_W - 9)) : 0;
    var auxW = state.auxOpen ? Math.min(state.auxWidth, Math.max(CONTENT_MIN_W, vw - sbW - CONTENT_MIN_W)) : 0;
    var settledW = Math.max(0, vw - sbW - auxW - (state.sidebarOpen ? 1 : 0));

    document.documentElement.setAttribute("data-agy-sidebar-visible", state.sidebarOpen ? "1" : "0");
    document.documentElement.setAttribute("data-agy-sidebar-side", state.sidebarSide);
    if (rootEl) {
      rootEl.setAttribute("data-route", state.route);
      rootEl.style.setProperty("--sidebar-width", sbW + "px");
      rootEl.style.setProperty("--aux-pane-width", auxW + "px");
      rootEl.style.setProperty("--settled-content-width", settledW + "px");
    }
    if (sidebarPaneEl) {
      sidebarPaneEl.style.setProperty("--sidebar-width", sbW + "px");
    }
    if (auxEl) {
      auxEl.setAttribute("data-open", state.auxOpen ? "true" : "false");
    }
    if (backdropEl) {
      backdropEl.setAttribute("data-open", state.modalOpen ? "true" : "false");
    }
    if (workspaceBtnEl) {
      workspaceBtnEl.textContent = state.route === "new-conversation" ? state.activeWorkspace : "";
    }
    if (checkoutBtnEl) {
      checkoutBtnEl.textContent = state.route === "new-conversation" ? state.activeCheckout : "";
    }
  }

  function openConversation(convId) {
    state.activeConversationId = convId;
    state.route = "conversation";
    syncLayoutVars();
    dispatchAction("grid_a.open_conversation", { id: convId });
  }

  function openProject(projectId) {
    state.activeProjectId = projectId;
    state.route = "project";
    syncLayoutVars();
    dispatchAction("grid_a.open_project", { id: projectId });
  }

  function createNewConversation(workspaceName, checkoutLabel) {
    state.activeConversationId = null;
    state.route = "new-conversation";
    if (typeof workspaceName === "string") state.activeWorkspace = workspaceName;
    if (typeof checkoutLabel === "string") state.activeCheckout = checkoutLabel;
    syncLayoutVars();
    dispatchAction("grid_a.new_conversation", {
      workspace: state.activeWorkspace,
      checkout: state.activeCheckout
    });
  }

  function renderVirtualList() {
    if (!scrollEl || !stageEl) return;
    var existing = stageEl.querySelectorAll(".agy-conv-row");
    for (var k = 0; k < existing.length; k++) {
      existing[k].remove();
    }

    var combined = [];
    for (var p = 0; p < state.projects.length; p++) {
      combined.push({ kind: "project", id: state.projects[p].id, title: state.projects[p].name || "", meta: "" });
    }
    for (var c = 0; c < state.rows.length; c++) {
      combined.push({ kind: "conversation", id: state.rows[c].id, title: state.rows[c].title || "", meta: state.rows[c].age || "" });
    }
    if (combined.length === 0) {
      return;
    }

    var scrollTop = scrollEl.scrollTop || 0;
    var viewH = scrollEl.clientHeight || 753;
    var startIdx = Math.max(0, Math.floor(scrollTop / VIRTUAL_ROW_H) - VIRTUAL_OVERSCAN);
    var endIdx = Math.min(combined.length, Math.ceil((scrollTop + viewH) / VIRTUAL_ROW_H) + VIRTUAL_OVERSCAN);
    var frag = document.createDocumentFragment();
    for (var idx = startIdx; idx < endIdx; idx++) {
      (function (entry, rowIndex) {
        var row = document.createElement("div");
        row.className = "agy-conv-row";
        row.style.transform = "translateY(" + (24 + rowIndex * VIRTUAL_ROW_H) + "px)";
        row.textContent = entry.meta ? (entry.title + " " + entry.meta) : entry.title;
        row.addEventListener("click", function () {
          if (entry.kind === "project") {
            openProject(entry.id);
          } else {
            openConversation(entry.id);
          }
        });
        frag.appendChild(row);
      })(combined[idx], idx);
    }
    stageEl.appendChild(frag);
  }

  function bindEvent(domId, domEvent, actionName, handler) {
    var el = document.getElementById(domId);
    if (!el) return;
    el.addEventListener(domEvent, function (ev) {
      dispatchAction(actionName, ev.type);
      if (handler) handler(ev);
    });
  }

  /* Bind all 16 C ABI events (CSG_GRID_A_EV_3101..3116) */
  bindEvent("ctrl-more-options", "click", "grid_a.more_options");
  bindEvent("ctrl-create-new-project", "click", "grid_a.create_new_project");
  bindEvent("sidebar-sash", "click", "grid_a.sidebar_sash_drag");
  bindEvent("titlebar-more-actions", "click", "grid_a.titlebar_more_actions");
  bindEvent("titlebar-extension-shortcut", "click", "grid_a.open_hotbox");
  bindEvent("ctrl-got-it", "click", "grid_a.dismiss_holiday_card");
  bindEvent("ctrl-hide-seasonal", "click", "grid_a.hide_seasonal_touches");
  bindEvent("ctrl-workspace", "click", "grid_a.select_workspace");
  bindEvent("ctrl-local-checkout", "click", "grid_a.select_local_checkout");
  bindEvent("ctrl-message-input", "input", "grid_a.composer_message_input");
  bindEvent("add-context-button", "click", "grid_a.add_context");
  bindEvent("ctrl-hidden-input", "input", "grid_a.hidden_file_input");
  bindEvent("side-panel-sash", "click", "grid_a.aux_sash_drag");
  bindEvent("aux-pane-floating-composer", "click", "grid_a.aux_floating_composer");
  bindEvent("app-logo-menu-trigger", "click", "grid_a.app_logo_menu", function () {
    state.sidebarOpen = !state.sidebarOpen;
    syncLayoutVars();
  });
  bindEvent("modal-backdrop", "click", "grid_a.modal_backdrop_dismiss", function () {
    state.modalOpen = false;
    syncLayoutVars();
  });

  /* Interactive fOd sash drag on sidebar-sash */
  var sashEl = document.getElementById("sidebar-sash");
  if (sashEl) {
    sashEl.addEventListener("dblclick", function () {
      state.sidebarWidth = SIDEBAR_DEFAULT_W;
      syncLayoutVars();
    });
    sashEl.addEventListener("mousedown", function (ev) {
      ev.preventDefault();
      var startX = ev.clientX;
      var startW = state.sidebarWidth;
      sashEl.setAttribute("data-dragging", "true");
      function onMove(e) {
        var next = startW + (e.clientX - startX);
        if (next < SIDEBAR_MIN_W - COLLAPSE_OVERSHOOT_PX) {
          state.sidebarOpen = false;
        } else {
          state.sidebarOpen = true;
          state.sidebarWidth = Math.max(SIDEBAR_MIN_W, Math.min(SIDEBAR_MAX_W, next));
        }
        syncLayoutVars();
      }
      function onUp() {
        sashEl.removeAttribute("data-dragging");
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("mouseup", onUp);
      }
      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", onUp);
    });
  }

  if (scrollEl) {
    scrollEl.addEventListener("scroll", renderVirtualList, { passive: true });
  }
  window.addEventListener("resize", syncLayoutVars);

  function applyRotation(index) {
    var idx = ((index % ROTATION_LAYOUTS.length) + ROTATION_LAYOUTS.length) % ROTATION_LAYOUTS.length;
    var preset = ROTATION_LAYOUTS[idx];
    state.rotationIndex = idx;
    state.sidebarSide = preset.sidebarSide;
    state.sidebarOpen = preset.sidebarOpen;
    state.auxOpen = preset.auxOpen;
    if (preset.sidebarWidth > 0) state.sidebarWidth = preset.sidebarWidth;
    if (preset.auxWidth > 0) state.auxWidth = preset.auxWidth;
    syncLayoutVars();
    dispatchAction("grid_a.layout_rotate", { index: idx, id: preset.id });
    return preset;
  }

  function cycleRotation() {
    return applyRotation(state.rotationIndex + 1);
  }

  function measureRegions() {
    var ids = [
      "agy-shell", "agy-inset-shell", "sidebar-split", "sidebar-pane",
      "sidebar-sash", "agy-sheet", "aux-pane-split", "pane-titlebar",
      "main-content-body", "composer-dock", "aux-pane-container",
      "top-left-cluster", "top-right-cluster"
    ];
    var out = {};
    for (var i = 0; i < ids.length; i++) {
      var el = document.getElementById(ids[i]);
      if (!el) continue;
      var r = el.getBoundingClientRect();
      out[ids[i]] = [
        Math.round(r.x * 10) / 10,
        Math.round(r.y * 10) / 10,
        Math.round(r.width * 10) / 10,
        Math.round(r.height * 10) / 10
      ];
    }
    return out;
  }

  function clampZoomLevel(level) {
    if (typeof level !== "number" || !isFinite(level)) return 0;
    return Math.min(ZOOM_MAX_LEVEL, Math.max(ZOOM_MIN_LEVEL, level));
  }

  function zoomFactorFromLevel(level) {
    return Math.pow(ZOOM_FACTOR_BASE, level);
  }

  function applyZoomLevel(level, persist) {
    var clamped = clampZoomLevel(level);
    state.zoomLevel = clamped;
    var factor = zoomFactorFromLevel(clamped);
    var docStyle = document.documentElement.style;
    if (Math.abs(clamped) < 1e-6) {
      docStyle.removeProperty("--app-font-scale");
      docStyle.removeProperty("--font-size");
      docStyle.removeProperty("--csg-zoom-level");
      docStyle.removeProperty("--csg-zoom-factor");
    } else {
      docStyle.setProperty("--app-font-scale", String(factor));
      docStyle.setProperty("--font-size", (BASE_FONT_SIZE_PX * factor).toFixed(2) + "px");
      docStyle.setProperty("--csg-zoom-level", String(clamped));
      docStyle.setProperty("--csg-zoom-factor", String(factor));
    }
    if (persist !== false) {
      try {
        window.localStorage.setItem(ZOOM_LEVEL_KEY, String(clamped));
      } catch (_e) {}
    }
    syncLayoutVars();
    dispatchAction("grid_a.zoom_change", { level: clamped, factor: factor });
    return { level: clamped, factor: factor };
  }

  function loadStoredZoomLevel() {
    try {
      var raw = window.localStorage.getItem(ZOOM_LEVEL_KEY);
      if (raw !== null) {
        var parsed = parseFloat(raw);
        if (!isNaN(parsed)) {
          applyZoomLevel(parsed, false);
        }
      }
    } catch (_e) {}
  }

  function zoomAction(action) {
    if (action === "reset") return applyZoomLevel(0, true);
    if (action === "in") return applyZoomLevel(state.zoomLevel + ZOOM_STEP, true);
    if (action === "out") return applyZoomLevel(state.zoomLevel - ZOOM_STEP, true);
    return { level: state.zoomLevel, factor: zoomFactorFromLevel(state.zoomLevel) };
  }

  function resolveHubZoomShortcutAction(ev) {
    if (!ev || !(ev.ctrlKey || ev.metaKey) || ev.altKey) return null;
    var keyLower = (ev.key || "").toLowerCase();
    var code = ev.code || "";
    if (keyLower === "+" || keyLower === "=" || code === "NumpadAdd") return "in";
    if (keyLower === "-" || keyLower === "_" || code === "NumpadSubtract") return "out";
    if (!ev.shiftKey && (keyLower === "0" || code === "Digit0" || code === "Numpad0")) return "reset";
    return null;
  }

  window.addEventListener("keydown", function (ev) {
    var action = resolveHubZoomShortcutAction(ev);
    if (!action) return;
    ev.preventDefault();
    zoomAction(action);
  });

  window.CsgGridALayout = {
    ROTATION_LAYOUTS: ROTATION_LAYOUTS,
    ZOOM_LEVEL_KEY: ZOOM_LEVEL_KEY,
    ZOOM_STEP: ZOOM_STEP,
    ZOOM_MIN_LEVEL: ZOOM_MIN_LEVEL,
    ZOOM_MAX_LEVEL: ZOOM_MAX_LEVEL,
    setRoute: function (route) {
      state.route = route || "home";
      syncLayoutVars();
    },
    setProjects: function (projects) {
      state.projects = Array.isArray(projects) ? projects.slice() : [];
      renderVirtualList();
    },
    setConversations: function (rows) {
      state.rows = Array.isArray(rows) ? rows.slice() : [];
      renderVirtualList();
    },
    applyRotation: applyRotation,
    cycleRotation: cycleRotation,
    measureRegions: measureRegions,
    applyZoomLevel: applyZoomLevel,
    zoomIn: function () { return zoomAction("in"); },
    zoomOut: function () { return zoomAction("out"); },
    resetZoom: function () { return zoomAction("reset"); },
    getZoomLevel: function () { return zoomFactorFromLevel(state.zoomLevel); },
    openProject: openProject,
    openConversation: openConversation,
    createNewConversation: createNewConversation
  };

  loadStoredZoomLevel();
  syncLayoutVars();
  renderVirtualList();
})();
