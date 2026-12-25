/*
 * Data-driven Workbench Grid Layout & Shell Containers Runtime (Part B: N-Z).
 * Grounded in parity/dom/live_dom.json, parity/dom/geometry.json,
 * parity/dom/controls.json[81,85], and parity/reverse/bundles/main.js.
 * Renders zero hardcoded projects/conversations and zero debug markup on load.
 */
(function () {
  "use strict";

  var SIDEBAR_MIN = 256;
  var SIDEBAR_MAX = 456;
  var MAIN_MIN = 308;
  var AUX_MIN = 308;
  var AUX_MAIN_MIN = 300;
  var PRESETS = ["Turbo", "Auto", "Ask", "Safe"];
  /* Verbatim hubZoom.js L9-10 + ipcHandlers.js L621-622 constants */
  var ZOOM_LEVEL_KEY = "zoomLevel";
  var ZOOM_STEP = 0.5;
  var MIN_ZOOM_LEVEL = Math.log(0.25) / Math.log(1.2);
  var MAX_ZOOM_LEVEL = Math.log(5.0) / Math.log(1.2);
  /* Verbatim main.js L17115 zoomable-media-viewport constants [$md, z0, and] */
  var MEDIA_ZOOM_MIN = 0.25;
  var MEDIA_ZOOM_MAX = 4.0;
  var MEDIA_ZOOM_STEP = 0.25;
  var LAYOUT_ROTATIONS = [
    { id: "default", sidebarOpen: true, auxOpen: false, sidebarW: 256, auxW: 628.8 },
    { id: "aux-docked", sidebarOpen: true, auxOpen: true, sidebarW: 256, auxW: 628.8 },
    { id: "aux-focus", sidebarOpen: false, auxOpen: true, sidebarW: 256, auxW: 731.6 },
    { id: "zen", sidebarOpen: false, auxOpen: false, sidebarW: 256, auxW: 628.8 }
  ];

  function clampZoomLevel(level) {
    if (typeof level !== "number" || !isFinite(level)) return 0;
    return Math.min(MAX_ZOOM_LEVEL, Math.max(MIN_ZOOM_LEVEL, level));
  }

  function zoomLevelToFactor(level) {
    return Math.pow(1.2, clampZoomLevel(level));
  }

  function stepMediaZoom(current, dir) {
    var next = dir === "in"
      ? (Math.floor(current / MEDIA_ZOOM_STEP + 0.001) + 1) * MEDIA_ZOOM_STEP
      : (Math.ceil(current / MEDIA_ZOOM_STEP - 0.001) - 1) * MEDIA_ZOOM_STEP;
    next = Math.round(next * 100) / 100;
    return Math.min(MEDIA_ZOOM_MAX, Math.max(MEDIA_ZOOM_MIN, next));
  }

  function clampSidebar(viewportW, desired) {
    var maxByVp = Math.max(0, viewportW - MAIN_MIN - 1);
    var cap = Math.min(SIDEBAR_MAX, maxByVp);
    return Math.min(Math.max(SIDEBAR_MIN, desired), cap);
  }

  function clampAux(sheetW, desired) {
    var maxBySheet = Math.max(0, sheetW - AUX_MAIN_MIN - 1);
    return Math.min(Math.max(AUX_MIN, desired), maxBySheet);
  }

  function emitGridEvent(name, detail) {
    window.dispatchEvent(new CustomEvent(name, { detail: detail || {} }));
  }

  function initGridB() {
    var insetShell = document.getElementById("agy-inset-shell");
    var sidebarSlot = document.getElementById("sidebar-sized");
    var sidebarSash = document.getElementById("sidebar-sash");
    var sashDragHandle = document.getElementById("sash-drag-handle");
    var sheet = document.getElementById("agy-sheet");
    var auxPane = document.getElementById("aux-pane-sized");
    var auxSash = document.getElementById("aux-pane-sash");
    var dragShield = document.getElementById("sash-drag-shield");
    var toggleSidebarBtn = document.getElementById("sidebar-toggle");
    var toggleAuxBtn = document.getElementById("toggle-aux-sidebar");
    var newConvBtn = document.getElementById("new-conversation-button");
    var turboBtn = document.getElementById("permissions-preset-turbo");
    var tilingSplitter = document.getElementById("tiling-splitter");
    var sideQPanel = document.getElementById("side-question-panel");
    var sideQResize = document.getElementById("side-question-resize-handle");
    var dropZone = document.getElementById("side-panel-link-drop-zone");
    var popover = document.getElementById("side-panel-popover");
    var sidecarsView = document.getElementById("sidecars-view");
    var sidecarIframeSlot = document.getElementById("sidecar-iframe-slot");
    var overlayScrollbar = document.getElementById("overlay-scrollbar");
    var verticalScrollbar = document.getElementById("vertical-scrollbar");
    var queuedList = document.getElementById("queued-messages-list");
    var titleMenuBar = document.getElementById("title-menu-bar");
    var rcModal = document.getElementById("rc-pairing-modal");
    var wsTrustModal = document.getElementById("workspace-trust-modal");
    var zoomViewport = document.getElementById("zoomable-media-viewport");

    var savedZoomLevel = 0;
    try {
      var rawZoom = window.localStorage && window.localStorage.getItem(ZOOM_LEVEL_KEY);
      if (rawZoom !== null && rawZoom !== "") {
        savedZoomLevel = clampZoomLevel(parseFloat(rawZoom));
      }
    } catch (_e) {}

    var state = {
      sidebarOpen: true,
      sidebarW: 256,
      auxOpen: false,
      auxW: 628.8,
      rotationIdx: 0,
      presetIdx: 0,
      zoomLevel: savedZoomLevel,
      zoomScale: 1.0,
      sideQHeight: 132,
      activeProjectId: null,
      activeConversationId: null,
      projects: [],
      conversations: []
    };

    function applyHubZoom(action) {
      var nextLevel = 0;
      if (action === "in") {
        nextLevel = clampZoomLevel(state.zoomLevel + ZOOM_STEP);
      } else if (action === "out") {
        nextLevel = clampZoomLevel(state.zoomLevel - ZOOM_STEP);
      } else if (action === "reset") {
        nextLevel = 0;
      } else if (typeof action === "number") {
        nextLevel = clampZoomLevel(action);
      }
      state.zoomLevel = nextLevel;
      var factor = zoomLevelToFactor(nextLevel);
      var docEl = document.documentElement;
      if (docEl) {
        if (Math.abs(nextLevel) < 1e-6) {
          docEl.style.removeProperty("--app-font-scale");
          docEl.style.removeProperty("--font-size");
        } else {
          docEl.style.setProperty("--app-font-scale", String(Math.round(factor * 10000) / 10000));
          docEl.style.setProperty("--font-size", (Math.round(14 * factor * 100) / 100) + "px");
        }
      }
      try {
        if (window.localStorage) window.localStorage.setItem(ZOOM_LEVEL_KEY, String(nextLevel));
      } catch (_e) {}
      emitGridEvent("csg:grid-b:hub-zoom", { zoomLevel: nextLevel, zoomFactor: factor });
      return { zoomLevel: nextLevel, zoomFactor: factor };
    }

    function applyLayout() {
      var vpW = window.innerWidth || 1829;
      var effectiveSidebar = state.sidebarOpen ? clampSidebar(vpW, state.sidebarW) : 0;
      var sheetW = Math.max(MAIN_MIN, vpW - effectiveSidebar - (state.sidebarOpen ? 1 : 0));
      var effectiveAux = state.auxOpen ? clampAux(sheetW, state.auxW) : 0;

      insetShell.style.setProperty("--sidebar-width", effectiveSidebar + "px");
      insetShell.style.setProperty("--aux-pane-width", effectiveAux + "px");
      insetShell.style.setProperty("--split-root-size", vpW + "px");

      sidebarSlot.setAttribute("data-closed", state.sidebarOpen ? "false" : "true");
      if (state.sidebarOpen) {
        sheet.removeAttribute("data-sidebar-closed");
      } else {
        sheet.setAttribute("data-sidebar-closed", "true");
      }

      auxPane.setAttribute("data-open", state.auxOpen ? "true" : "false");
      if (state.auxOpen) {
        sheet.setAttribute("data-side-panel-docked", "true");
      } else {
        sheet.removeAttribute("data-side-panel-docked");
      }

      if (toggleSidebarBtn) toggleSidebarBtn.setAttribute("aria-expanded", String(state.sidebarOpen));
      if (toggleAuxBtn) toggleAuxBtn.setAttribute("aria-expanded", String(state.auxOpen));
    }

    /* Wire all 20 C-descriptor events (3201..3220) */
    if (turboBtn) {
      turboBtn.addEventListener("click", function () {
        state.presetIdx = (state.presetIdx + 1) % PRESETS.length;
        var label = PRESETS[state.presetIdx];
        turboBtn.setAttribute("aria-label", "Agent permissions preset selector, current: " + label);
        var span = turboBtn.querySelector("span");
        if (span) span.textContent = label;
        applyLayout();
        emitGridEvent("csg:grid-b:preset-change", { preset: label });
      });
    }
    if (toggleAuxBtn) {
      toggleAuxBtn.addEventListener("click", function () {
        state.auxOpen = !state.auxOpen;
        applyLayout();
        emitGridEvent("csg:grid-b:aux-toggle", { open: state.auxOpen });
      });
    }
    if (toggleSidebarBtn) {
      toggleSidebarBtn.addEventListener("click", function () {
        state.sidebarOpen = !state.sidebarOpen;
        applyLayout();
        emitGridEvent("csg:grid-b:sidebar-toggle", { open: state.sidebarOpen });
      });
    }
    if (newConvBtn) {
      newConvBtn.addEventListener("click", function (ev) {
        ev.preventDefault();
        state.activeConversationId = null;
        emitGridEvent("csg:grid-b:new-conversation", { projectId: state.activeProjectId });
      });
    }
    if (sidebarSash) {
      sidebarSash.addEventListener("pointerdown", function (ev) {
        ev.preventDefault();
        sidebarSash.setAttribute("data-dragging", "true");
        sidebarSlot.setAttribute("data-dragging", "true");
        if (dragShield) dragShield.setAttribute("data-visible", "true");
        function onMove(moveEv) {
          state.sidebarOpen = true;
          state.sidebarW = clampSidebar(window.innerWidth || 1829, moveEv.clientX);
          applyLayout();
        }
        function onUp() {
          sidebarSash.removeAttribute("data-dragging");
          sidebarSlot.removeAttribute("data-dragging");
          if (dragShield) dragShield.removeAttribute("data-visible");
          window.removeEventListener("pointermove", onMove);
          window.removeEventListener("pointerup", onUp);
        }
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
      });
    }
    if (auxSash) {
      auxSash.addEventListener("pointerdown", function (ev) {
        if (!state.auxOpen) return;
        ev.preventDefault();
        function onMove(moveEv) {
          var vpW = window.innerWidth || 1829;
          var sheetW = sheet.getBoundingClientRect().width || 1572;
          state.auxW = clampAux(sheetW, vpW - moveEv.clientX);
          applyLayout();
        }
        function onUp() {
          window.removeEventListener("pointermove", onMove);
          window.removeEventListener("pointerup", onUp);
        }
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
      });
    }
    if (tilingSplitter) {
      tilingSplitter.addEventListener("pointerdown", function (ev) {
        ev.preventDefault();
      });
    }
    if (sashDragHandle) {
      sashDragHandle.addEventListener("pointerdown", function (ev) {
        ev.preventDefault();
      });
    }
    if (sideQResize) {
      sideQResize.addEventListener("pointerdown", function (ev) {
        ev.preventDefault();
        var startY = ev.clientY;
        var startH = state.sideQHeight;
        function onMove(moveEv) {
          state.sideQHeight = Math.min(360, Math.max(72, startH + (startY - moveEv.clientY)));
          if (sideQPanel) sideQPanel.style.height = state.sideQHeight + "px";
        }
        function onUp() {
          window.removeEventListener("pointermove", onMove);
          window.removeEventListener("pointerup", onUp);
        }
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
      });
    }
    if (dropZone) {
      dropZone.addEventListener("dragover", function (ev) { ev.preventDefault(); });
      dropZone.addEventListener("drop", function (ev) {
        ev.preventDefault();
        emitGridEvent("csg:grid-b:side-panel-drop", {});
      });
    }
    if (popover) {
      popover.addEventListener("click", function () {
        popover.removeAttribute("data-visible");
      });
    }
    if (sidecarsView) {
      sidecarsView.addEventListener("click", function () {
        emitGridEvent("csg:grid-b:sidecar-select", {});
      });
    }
    if (sidecarIframeSlot) {
      sidecarIframeSlot.addEventListener("click", function () {
        emitGridEvent("csg:grid-b:sidecar-toggle", {});
      });
    }
    if (overlayScrollbar) {
      overlayScrollbar.addEventListener("pointerdown", function (ev) { ev.preventDefault(); });
    }
    if (verticalScrollbar) {
      verticalScrollbar.addEventListener("pointerdown", function (ev) { ev.preventDefault(); });
    }
    if (queuedList) {
      queuedList.addEventListener("pointerdown", function (ev) { ev.preventDefault(); });
    }
    if (titleMenuBar) {
      titleMenuBar.addEventListener("click", function () {
        emitGridEvent("csg:grid-b:title-menu-select", {});
      });
    }
    if (rcModal) {
      rcModal.addEventListener("click", function () {
        emitGridEvent("csg:grid-b:rc-pairing-action", {});
      });
    }
    if (wsTrustModal) {
      wsTrustModal.addEventListener("click", function () {
        emitGridEvent("csg:grid-b:workspace-trust-decide", {});
      });
    }
    if (zoomViewport) {
      zoomViewport.addEventListener("wheel", function (ev) {
        if (ev.ctrlKey || ev.metaKey || !ev.altKey) {
          ev.preventDefault();
          var dir = ev.deltaY < 0 ? "in" : "out";
          state.zoomScale = stepMediaZoom(state.zoomScale, dir);
          zoomViewport.style.transformOrigin = "center center";
          zoomViewport.style.transform = state.zoomScale === 1.0 ? "" : ("scale(" + state.zoomScale + ")");
          emitGridEvent("csg:grid-b:media-zoom", { zoom: state.zoomScale });
        }
      }, { passive: false });
    }

    window.CSGGridB = {
      getState: function () { return Object.assign({}, state); },
      setState: function (patch) {
        if (!patch || typeof patch !== "object") return;
        if (Array.isArray(patch.projects)) state.projects = patch.projects.slice();
        if (Array.isArray(patch.conversations)) state.conversations = patch.conversations.slice();
        if (typeof patch.sidebarOpen === "boolean") state.sidebarOpen = patch.sidebarOpen;
        if (typeof patch.auxOpen === "boolean") state.auxOpen = patch.auxOpen;
        applyLayout();
      },
      openProject: function (id) {
        state.activeProjectId = id;
        emitGridEvent("csg:grid-b:open-project", { projectId: id });
      },
      openConversation: function (id) {
        state.activeConversationId = id;
        emitGridEvent("csg:grid-b:open-conversation", { conversationId: id });
      },
      newConversation: function () {
        state.activeConversationId = null;
        emitGridEvent("csg:grid-b:new-conversation", { projectId: state.activeProjectId });
      },
      rotateLayout: function (step) {
        var delta = typeof step === "number" ? step : 1;
        state.rotationIdx = (state.rotationIdx + delta + LAYOUT_ROTATIONS.length) % LAYOUT_ROTATIONS.length;
        var rot = LAYOUT_ROTATIONS[state.rotationIdx];
        state.sidebarOpen = rot.sidebarOpen;
        state.auxOpen = rot.auxOpen;
        state.sidebarW = rot.sidebarW;
        state.auxW = rot.auxW;
        applyLayout();
        var rects = {};
        ["sidebar-sized", "agy-sheet", "main-content-body", "aux-pane-sized", "side-panel-body"].forEach(function (id) {
          var el = document.getElementById(id);
          if (el) {
            var r = el.getBoundingClientRect();
            rects[id] = { x: Math.round(r.x * 10) / 10, y: Math.round(r.y * 10) / 10, w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10 };
          }
        });
        emitGridEvent("csg:grid-b:layout-rotate", { rotation: rot.id, index: state.rotationIdx, rects: rects });
        return { rotation: rot.id, index: state.rotationIdx, rects: rects };
      },
      getRotations: function () {
        return LAYOUT_ROTATIONS.map(function (r) { return Object.assign({}, r); });
      },
      applyHubZoom: applyHubZoom,
      getHubZoom: function () {
        return { zoomLevel: state.zoomLevel, zoomFactor: zoomLevelToFactor(state.zoomLevel), key: ZOOM_LEVEL_KEY, step: ZOOM_STEP };
      },
      stepMediaZoom: function (dir) {
        state.zoomScale = dir === "reset" ? 1.0 : stepMediaZoom(state.zoomScale, dir);
        if (zoomViewport) {
          zoomViewport.style.transformOrigin = "center center";
          zoomViewport.style.transform = state.zoomScale === 1.0 ? "" : ("scale(" + state.zoomScale + ")");
        }
        return state.zoomScale;
      }
    };

    window.addEventListener("resize", applyLayout);
    if (Math.abs(state.zoomLevel) >= 1e-6) applyHubZoom(state.zoomLevel);
    applyLayout();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initGridB);
  } else {
    initGridB();
  }
})();
