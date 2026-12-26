/*
 * Data-driven Workbench Grid Layout & Shell Containers Runtime (Part B: N-Z).
 * Grounded in parity/reverse/bundles/main.js and parity/reverse/asar/dist/hubZoom.js.
 * Plain ASCII only.
 */
(function () {
  "use strict";

  var SIDEBAR_MIN = 256;
  var SIDEBAR_MAX = 456;
  var SIDEBAR_DEFAULT = 256;
  var AUX_DEFAULT_PERCENT = 50;
  var MOBILE_BREAKPOINT = 768;
  var SIDE_Q_DEFAULT_HEIGHT = 400;
  var SIDE_Q_MIN_HEIGHT = 64;
  var SIDE_Q_MAX_HEIGHT = 1200;

  var PRESET_KEYS = ["request_review", "default", "auto", "turbo"];
  var PRESET_LABELS = {
    request_review: "Request Review",
    "default": "Default",
    auto: "Auto",
    turbo: "Turbo"
  };

  /* hubZoom.js L9-10 + ipcHandlers.js L621-622 constants */
  var ZOOM_LEVEL_KEY = "zoomLevel";
  var ZOOM_STEP = 0.5;
  var MIN_ZOOM_LEVEL = Math.log(0.25) / Math.log(1.2);
  var MAX_ZOOM_LEVEL = Math.log(5.0) / Math.log(1.2);

  /* main.js L17115 zoomable-media-viewport constants [$md, z0, and] */
  var MEDIA_ZOOM_MIN = 0.25;
  var MEDIA_ZOOM_MAX = 4.0;

  function clampZoomLevel(level) {
    if (typeof level !== "number" || !isFinite(level)) return 0;
    return Math.min(MAX_ZOOM_LEVEL, Math.max(MIN_ZOOM_LEVEL, level));
  }

  function zoomLevelToFactor(level) {
    return Math.pow(1.2, clampZoomLevel(level));
  }

  function clampSideQHeight(val) {
    return Math.round(Math.min(Math.max(val, SIDE_Q_MIN_HEIGHT), SIDE_Q_MAX_HEIGHT));
  }

  function getViewportWidth() {
    return window.innerWidth || (document.documentElement ? document.documentElement.clientWidth : 0) || 0;
  }

  function isMobileViewport(vpW) {
    return vpW > 0 && vpW < MOBILE_BREAKPOINT;
  }

  /* main.js:23578, 23584-23585 (XIe): cc = (!ja || fa || yb ? y : y * 2 + 1) + sc */
  function computeContentMinWidth(vpW, auxDocked, auxMaximized, isPeek, isInset) {
    var y = isMobileViewport(vpW) ? 180 : 300;
    var sc = isInset ? 8 : 0;
    var Fb = (!auxDocked || auxMaximized || isPeek ? y : y * 2 + 1) + sc;
    return vpW > 0 && vpW < Fb + 1 ? Math.max(0, vpW - 1) : Fb;
  }

  function clampSidebar(vpW, desired, contentMin) {
    var maxByVp = Math.max(0, vpW - contentMin - 1);
    var cap = Math.min(SIDEBAR_MAX, maxByVp);
    return Math.min(Math.max(SIDEBAR_MIN, desired), cap);
  }

  /* main.js:23584-23585 (mc, fd, Sc, bd, Nb) */
  function computeAuxBounds(sheetW, vpW, sidebarOpen, auxDocked, auxMaximized, isInset) {
    var y = isMobileViewport(vpW) ? 180 : 300;
    var sc = isInset ? 8 : 0;
    var mc = y + sc;
    var fd = y + (sidebarOpen ? 0 : sc);
    var Yc = sheetW > 0 ? sheetW : Infinity;
    var Sc = auxDocked && !auxMaximized && sheetW > 0 && sheetW < mc + fd + 1
      ? Math.max(0, Math.floor((sheetW - 1) / 2))
      : Yc;
    return {
      minSize: Math.min(mc, Sc),
      minFillSize: Math.min(fd, Sc)
    };
  }

  function clampAuxPx(sheetW, desiredPx, bounds) {
    var maxBySheet = Math.max(0, sheetW - bounds.minFillSize - 1);
    return Math.min(Math.max(bounds.minSize, desiredPx), maxBySheet);
  }

  function resolveHubZoomShortcutAction(ev) {
    var keyLower = (ev.key || "").toLowerCase();
    var code = ev.code || "";
    if (keyLower === "+" || keyLower === "=" || code === "NumpadAdd") return "in";
    if (keyLower === "-" || keyLower === "_" || code === "NumpadSubtract") return "out";
    if (!ev.shiftKey && (keyLower === "0" || code === "Digit0" || code === "Numpad0")) return "reset";
    return null;
  }

  function normalizeWheelDelta(delta, deltaMode) {
    var scale = deltaMode === 1 ? 16 : deltaMode === 2 ? 100 : 1;
    return isFinite(delta) ? delta * scale || 0 : 0;
  }

  function initGridB() {
    var cleanups = [];
    function listen(target, type, fn, opts) {
      if (!target) return;
      target.addEventListener(type, fn, opts);
      cleanups.push(function () {
        target.removeEventListener(type, fn, opts);
      });
    }

    var insetShell = document.querySelector(".agy-inset-shell");
    var sheet = document.querySelector(".agy-sheet");
    var sidebarSplit = document.querySelector('[data-testid="sidebar-split"]');
    var auxSplit = document.querySelector('[data-testid="aux-pane-split"]');
    var sidebarSlot = sidebarSplit ? sidebarSplit.querySelector("[data-split-sized]") : document.querySelector("[data-split-sized]");
    var auxPane = auxSplit ? auxSplit.querySelector("[data-split-sized]") : null;
    var sidebarSash = document.querySelector('[data-testid="sidebar-sash"]');
    var auxSash = document.querySelector('[data-testid="side-panel-sash"]');
    var sashDragHandle = document.querySelector('[data-testid="sash-drag-handle"]');
    var toggleSidebarBtn = document.querySelector('[data-testid="sidebar-toggle"]');
    var toggleAuxBtn = document.querySelector('[data-testid="toggle-aux-sidebar"]');
    var permissionsTrigger = document.querySelector('[data-testid="permissions-selector-trigger"]');
    var tilingSplitter = document.querySelector('[data-testid="tiling-splitter"]');
    var sideQAnswer = document.querySelector('[data-testid="side-question-answer"]');
    var sideQResize = document.querySelector('[data-testid="side-question-resize-handle"]');
    var popover = document.querySelector('[data-testid="side-panel-popover"]');
    var overlayScrollbar = document.querySelector('[data-testid="overlay-scrollbar"]');
    var verticalScrollbar = document.querySelector('[data-testid="vertical-scrollbar"]');
    var queuedList = document.querySelector('[data-testid="queued-messages-list"]');
    var zoomViewport = document.querySelector('[data-testid="zoomable-media-viewport"]');

    var savedZoomLevel = 0;
    try {
      var rawZoom = window.localStorage && window.localStorage.getItem(ZOOM_LEVEL_KEY);
      if (rawZoom !== null && rawZoom !== "") {
        savedZoomLevel = clampZoomLevel(parseFloat(rawZoom));
      }
    } catch (_e) {}

    var state = {
      sidebarOpen: true,
      sidebarW: SIDEBAR_DEFAULT,
      auxOpen: false,
      auxMaximized: false,
      auxPaneWidth: AUX_DEFAULT_PERCENT,
      auxPaneWidthUnit: "%",
      preset: "turbo",
      zoomLevel: savedZoomLevel,
      mediaZoom: 1.0,
      mediaPanX: 0,
      mediaPanY: 0,
      sideQHeight: SIDE_Q_DEFAULT_HEIGHT
    };

    function applyHubZoom(action, skipStorage) {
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
          docEl.style.zoom = "";
          docEl.style.removeProperty("--app-font-scale");
          docEl.style.removeProperty("--font-size");
        } else {
          var roundedFactor = String(Math.round(factor * 10000) / 10000);
          docEl.style.zoom = roundedFactor;
          docEl.style.setProperty("--app-font-scale", roundedFactor);
          docEl.style.setProperty("--font-size", (Math.round(14 * factor * 100) / 100) + "px");
        }
      }
      if (!skipStorage) {
        try {
          if (window.localStorage) window.localStorage.setItem(ZOOM_LEVEL_KEY, String(nextLevel));
        } catch (_e) {}
      }
    }

    function applyLayout() {
      var vpW = getViewportWidth();
      var isInset = !!(insetShell || (sheet && sheet.hasAttribute("data-sheet-inset")));
      var auxDocked = state.auxOpen && !state.auxMaximized;
      var cc = computeContentMinWidth(vpW, auxDocked, state.auxMaximized, false, isInset);
      var effectiveSidebar = state.sidebarOpen ? clampSidebar(vpW, state.sidebarW, cc) : 0;

      /* main.js:23585-23586 (XIe): --sidebar-width, --aux-pane-width, --settled-content-width on .agy-layout-vars */
      var sidebarVar = effectiveSidebar <= 0
        ? "0px"
        : "min(" + effectiveSidebar + "px, max(0px, 100vw - " + (cc + 1) + "px))";
      var auxVar = state.auxOpen
        ? (state.auxPaneWidthUnit === "%"
          ? "calc((100vw - var(--sidebar-width)) * " + (state.auxPaneWidth / 100) + ")"
          : state.auxPaneWidth + "px")
        : "0px";
      var settledVar = "calc(100vw - var(--sidebar-width) - var(--aux-pane-width))";

      var layoutVarsNodes = document.querySelectorAll(".agy-layout-vars");
      for (var i = 0; i < layoutVarsNodes.length; i++) {
        var lv = layoutVarsNodes[i];
        lv.style.setProperty("--sidebar-width", sidebarVar);
        lv.style.setProperty("--aux-pane-width", auxVar);
        lv.style.setProperty("--settled-content-width", settledVar);
      }

      /* main.js:15817-15818 (h1c, n1c): --split-root-size per [data-split-root] */
      var splitRoots = document.querySelectorAll("[data-split-root]");
      for (var j = 0; j < splitRoots.length; j++) {
        var rootEl = splitRoots[j];
        var cw = rootEl.clientWidth;
        var bw = rootEl.getBoundingClientRect().width;
        var rootW = cw > 0 && Math.abs(bw - cw) < 1 ? bw : (cw > 0 ? cw : bw);
        if (rootW > 0) {
          rootEl.style.setProperty("--split-root-size", rootW + "px");
        }
      }

      /* main.js:15822-15823 (j1c): collapse split panes via width: 0 + visibility: hidden */
      if (sidebarSlot) {
        if (state.sidebarOpen) {
          sidebarSlot.style.width = effectiveSidebar + "px";
          sidebarSlot.style.visibility = "";
        } else {
          sidebarSlot.style.width = "0px";
          sidebarSlot.style.visibility = "hidden";
        }
      }
      if (auxPane) {
        if (state.auxOpen) {
          var auxSizeExpr = state.auxPaneWidthUnit === "%"
            ? state.auxPaneWidth + "%"
            : state.auxPaneWidth + "px";
          auxPane.style.width = state.auxMaximized ? "100%" : auxSizeExpr;
          auxPane.style.visibility = "";
        } else {
          auxPane.style.width = "0px";
          auxPane.style.visibility = "hidden";
        }
      }

      if (sheet) {
        if (state.sidebarOpen) {
          sheet.removeAttribute("data-sidebar-closed");
        } else {
          sheet.setAttribute("data-sidebar-closed", "true");
        }
        if (auxDocked) {
          sheet.setAttribute("data-side-panel-docked", "true");
        } else {
          sheet.removeAttribute("data-side-panel-docked");
        }
        if (state.auxMaximized && state.auxOpen) {
          sheet.setAttribute("data-side-panel-maximized", "true");
        } else {
          sheet.removeAttribute("data-side-panel-maximized");
        }
      }

      if (toggleSidebarBtn) toggleSidebarBtn.setAttribute("aria-expanded", String(state.sidebarOpen));
      if (toggleAuxBtn) toggleAuxBtn.setAttribute("aria-expanded", String(state.auxOpen));
    }

    /* main.js:20552-20559 (Fae): Popover menu for permissions-selector-trigger */
    var activePermissionsMenu = null;
    function closePermissionsMenu() {
      if (activePermissionsMenu) {
        activePermissionsMenu.remove();
        activePermissionsMenu = null;
      }
      if (permissionsTrigger) {
        permissionsTrigger.setAttribute("aria-expanded", "false");
      }
    }
    cleanups.push(closePermissionsMenu);

    if (permissionsTrigger) {
      listen(permissionsTrigger, "click", function (ev) {
        ev.stopPropagation();
        var existing = document.querySelector('[data-testid="permissions-menu"]');
        if (existing) {
          closePermissionsMenu();
          return;
        }
        var menu = document.createElement("div");
        menu.setAttribute("data-testid", "permissions-menu");
        menu.setAttribute("role", "menu");
        var rect = permissionsTrigger.getBoundingClientRect();
        menu.style.position = "fixed";
        menu.style.zIndex = "9999";
        menu.style.right = Math.max(8, window.innerWidth - rect.right) + "px";
        menu.style.bottom = Math.max(8, window.innerHeight - rect.top + 6) + "px";
        menu.className = "rounded-lg border border-border bg-popover p-1 shadow-lg max-w-[calc(100vw-16px)]";

        PRESET_KEYS.forEach(function (key) {
          var item = document.createElement("button");
          item.type = "button";
          item.setAttribute("role", "menuitem");
          item.setAttribute("data-testid", "permissions-preset-option-" + key);
          item.setAttribute("aria-checked", String(state.preset === key));
          item.className = "flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-sm text-foreground hover:bg-secondary cursor-pointer";
          item.textContent = PRESET_LABELS[key];
          item.addEventListener("click", function (itemEv) {
            itemEv.stopPropagation();
            state.preset = key;
            var label = PRESET_LABELS[key];
            permissionsTrigger.setAttribute("aria-label", "Agent permissions preset selector, current: " + label);
            var span = permissionsTrigger.querySelector("span");
            if (span) span.textContent = label;
            closePermissionsMenu();
          });
          menu.appendChild(item);
        });

        document.body.appendChild(menu);
        activePermissionsMenu = menu;
        permissionsTrigger.setAttribute("aria-expanded", "true");
      });

      listen(document, "click", function (ev) {
        if (!activePermissionsMenu) return;
        if (ev.target instanceof Node && !activePermissionsMenu.contains(ev.target) && !permissionsTrigger.contains(ev.target)) {
          closePermissionsMenu();
        }
      });
    }

    if (toggleAuxBtn) {
      listen(toggleAuxBtn, "click", function () {
        state.auxOpen = !state.auxOpen;
        applyLayout();
      });
    }
    if (toggleSidebarBtn) {
      listen(toggleSidebarBtn, "click", function () {
        state.sidebarOpen = !state.sidebarOpen;
        applyLayout();
      });
    }

    /* main.js:18862-18869 (dOd, eOd): Sash drag with dynamic sash-drag-shield and data-dragging on [data-sash-handle] */
    function bindSashDrag(sashEl, opts) {
      if (!sashEl) return;
      var handleEl = sashEl.hasAttribute("data-sash-handle")
        ? sashEl
        : (sashEl.querySelector("[data-sash-handle]") || sashEl);

      listen(sashEl, "pointerdown", function (ev) {
        if (ev.pointerType === "mouse" && ev.button !== 0) return;
        if (opts.canStart && !opts.canStart()) return;
        ev.preventDefault();

        var startX = ev.clientX;
        var startY = ev.clientY;
        var startTime = performance.now();
        var maxTravel = 0;
        var isHandleTap = !!(sashDragHandle && ev.target instanceof Node && sashDragHandle.contains(ev.target));

        var prevCursor = document.body.style.cursor;
        var prevUserSelect = document.body.style.userSelect;
        document.body.style.cursor = "col-resize";
        document.body.style.userSelect = "none";

        var shield = document.createElement("div");
        shield.setAttribute("data-testid", "sash-drag-shield");
        shield.style.position = "fixed";
        shield.style.inset = "0";
        shield.style.zIndex = "9999";
        shield.style.cursor = "col-resize";
        shield.style.touchAction = "none";
        document.body.appendChild(shield);

        handleEl.setAttribute("data-dragging", "true");

        function onMove(moveEv) {
          maxTravel = Math.max(maxTravel, Math.hypot(moveEv.clientX - startX, moveEv.clientY - startY));
          opts.onMove(moveEv);
        }

        function cleanupDrag() {
          handleEl.removeAttribute("data-dragging");
          document.body.style.cursor = prevCursor;
          document.body.style.userSelect = prevUserSelect;
          if (shield.parentNode) shield.parentNode.removeChild(shield);
          window.removeEventListener("pointermove", onMove);
          window.removeEventListener("pointerup", onUp);
          window.removeEventListener("pointercancel", onCancel);
        }

        function onUp() {
          var elapsed = performance.now() - startTime;
          cleanupDrag();
          if (isHandleTap && maxTravel <= 8 && elapsed <= 300 && opts.onReset) {
            opts.onReset();
          }
        }

        function onCancel() {
          cleanupDrag();
        }

        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
        window.addEventListener("pointercancel", onCancel);
      });

      listen(sashEl, "dblclick", function () {
        if (opts.onReset) opts.onReset();
      });
    }

    bindSashDrag(sidebarSash, {
      onMove: function (moveEv) {
        var vpW = getViewportWidth();
        var isInset = !!(insetShell || (sheet && sheet.hasAttribute("data-sheet-inset")));
        var auxDocked = state.auxOpen && !state.auxMaximized;
        var cc = computeContentMinWidth(vpW, auxDocked, state.auxMaximized, false, isInset);
        state.sidebarOpen = true;
        state.sidebarW = clampSidebar(vpW, moveEv.clientX, cc);
        applyLayout();
      },
      onReset: function () {
        state.sidebarOpen = true;
        state.sidebarW = SIDEBAR_DEFAULT;
        applyLayout();
      }
    });

    bindSashDrag(auxSash, {
      canStart: function () { return state.auxOpen && !state.auxMaximized; },
      onMove: function (moveEv) {
        var vpW = getViewportWidth();
        var isInset = !!(insetShell || (sheet && sheet.hasAttribute("data-sheet-inset")));
        var effectiveSidebar = state.sidebarOpen ? state.sidebarW : 0;
        var sheetW = (sheet ? sheet.getBoundingClientRect().width : 0) || Math.max(0, vpW - effectiveSidebar);
        var bounds = computeAuxBounds(sheetW, vpW, state.sidebarOpen, true, state.auxMaximized, isInset);
        var clampedPx = clampAuxPx(sheetW, vpW - moveEv.clientX, bounds);
        if (state.auxPaneWidthUnit === "%" && sheetW > 0) {
          state.auxPaneWidth = Math.round((clampedPx / sheetW) * 10000) / 100;
        } else {
          state.auxPaneWidth = clampedPx;
        }
        applyLayout();
      },
      onReset: function () {
        state.auxPaneWidth = AUX_DEFAULT_PERCENT;
        state.auxPaneWidthUnit = "%";
        applyLayout();
      }
    });

    /* main.js:23630-23636 (rJe): Tiling splitter drag */
    if (tilingSplitter) {
      listen(tilingSplitter, "pointerdown", function (ev) {
        if (ev.pointerType === "mouse" && ev.button !== 0) return;
        ev.preventDefault();
        var container = tilingSplitter.parentElement;
        if (!container) return;
        var axis = tilingSplitter.getAttribute("data-axis") === "vertical" ? "vertical" : "horizontal";
        tilingSplitter.setAttribute("data-dragging", "");

        var iframes = document.querySelectorAll("iframe, webview");
        var savedPE = [];
        for (var i = 0; i < iframes.length; i++) {
          savedPE.push([iframes[i], iframes[i].style.pointerEvents]);
          iframes[i].style.pointerEvents = "none";
        }

        var rafId = null;
        function onMove(moveEv) {
          if (rafId !== null) return;
          rafId = window.requestAnimationFrame(function () {
            rafId = null;
            var rect = container.getBoundingClientRect();
            if (rect.width <= 0 || rect.height <= 0) return;
            var rawPct = axis === "vertical"
              ? ((moveEv.clientY - rect.top) / rect.height) * 100
              : ((moveEv.clientX - rect.left) / rect.width) * 100;
            var minEdge = axis === "vertical" && rect.height > 0 ? Math.min(50, (80 / rect.height) * 100) : 0;
            var pct = Math.max(Math.max(5, minEdge), Math.min(Math.min(95, 100 - minEdge), rawPct));
            var panes = container.querySelectorAll("[data-pane-id]");
            if (panes.length >= 2) {
              if (axis === "vertical") {
                panes[0].style.height = pct + "%";
                panes[1].style.top = pct + "%";
                panes[1].style.height = (100 - pct) + "%";
                tilingSplitter.style.top = "calc(" + pct + "% - 0.25%)";
              } else {
                panes[0].style.width = pct + "%";
                panes[1].style.left = pct + "%";
                panes[1].style.width = (100 - pct) + "%";
                tilingSplitter.style.left = "calc(" + pct + "% - 0.25%)";
              }
            }
          });
        }

        function onUp() {
          tilingSplitter.removeAttribute("data-dragging");
          for (var k = 0; k < savedPE.length; k++) {
            savedPE[k][0].style.pointerEvents = savedPE[k][1] || "";
          }
          if (rafId !== null) window.cancelAnimationFrame(rafId);
          window.removeEventListener("pointermove", onMove);
          window.removeEventListener("pointerup", onUp);
        }

        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
      });
    }

    /* main.js:20402, 20416 (u9d): Side-question resize handle (maxHeight on side-question-answer) */
    if (sideQResize) {
      function applySideQHeight(h) {
        state.sideQHeight = clampSideQHeight(h);
        if (sideQAnswer) {
          sideQAnswer.style.maxHeight = state.sideQHeight + "px";
        }
      }

      listen(sideQResize, "pointerdown", function (ev) {
        ev.preventDefault();
        var startY = ev.clientY;
        var startH = state.sideQHeight;
        function onMove(moveEv) {
          applySideQHeight(startH + (startY - moveEv.clientY));
        }
        function onUp() {
          window.removeEventListener("pointermove", onMove);
          window.removeEventListener("pointerup", onUp);
        }
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
      });

      listen(sideQResize, "keydown", function (ev) {
        var delta = ev.key === "ArrowUp" ? 32 : ev.key === "ArrowDown" ? -32 : 0;
        if (delta) {
          ev.preventDefault();
          applySideQHeight(state.sideQHeight + delta);
        }
      });

      listen(sideQResize, "dblclick", function () {
        applySideQHeight(SIDE_Q_DEFAULT_HEIGHT);
      });
    }

    /* main.js:23601-23602 (YIe): Side-panel popover backdrop close without data-visible */
    if (popover) {
      var backdrop = popover.firstElementChild;
      var drawer = backdrop ? backdrop.nextElementSibling : null;
      if (backdrop) {
        listen(backdrop, "click", function () {
          backdrop.style.opacity = "0";
          backdrop.style.pointerEvents = "none";
          if (drawer) {
            drawer.style.transform = "translateX(100%)";
            drawer.style.visibility = "hidden";
            drawer.style.pointerEvents = "none";
          }
        });
      }
    }

    /* main.js:15632, 31079: Overlay scrollbar drag */
    if (overlayScrollbar) {
      listen(overlayScrollbar, "pointerdown", function (ev) {
        if (ev.pointerType === "mouse" && ev.button !== 0) return;
        ev.preventDefault();
        var viewport = overlayScrollbar.parentElement;
        if (!viewport) return;
        var isHoriz = overlayScrollbar.getAttribute("data-orientation") === "horizontal";
        overlayScrollbar.setAttribute("data-dragging", "true");
        viewport.setAttribute("data-overlay-scrollbar-dragging", "true");

        function scrollFromPointer(clientPos) {
          var rect = overlayScrollbar.getBoundingClientRect();
          if (isHoriz) {
            if (rect.width <= 0) return;
            var rx = Math.max(0, Math.min(1, (clientPos.clientX - rect.left) / rect.width));
            viewport.scrollLeft = rx * Math.max(0, viewport.scrollWidth - viewport.clientWidth);
          } else {
            if (rect.height <= 0) return;
            var ry = Math.max(0, Math.min(1, (clientPos.clientY - rect.top) / rect.height));
            viewport.scrollTop = ry * Math.max(0, viewport.scrollHeight - viewport.clientHeight);
          }
        }

        scrollFromPointer(ev);
        function onMove(moveEv) { scrollFromPointer(moveEv); }
        function onUp() {
          overlayScrollbar.setAttribute("data-dragging", "false");
          viewport.removeAttribute("data-overlay-scrollbar-dragging");
          window.removeEventListener("pointermove", onMove);
          window.removeEventListener("pointerup", onUp);
        }
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
      });
    }

    /* main.js:31111-31112, 31142-31143 (iCf, QCf): Vertical scrollbar drag & track click */
    if (verticalScrollbar) {
      listen(verticalScrollbar, "pointerdown", function (ev) {
        if (ev.pointerType === "mouse" && ev.button !== 0) return;
        ev.preventDefault();
        var viewport = document.querySelector('[data-testid="pdf-viewport"]') || verticalScrollbar.parentElement;
        if (!viewport) return;
        var thumb = verticalScrollbar.querySelector('[data-testid="vertical-scrollbar-thumb"]');
        var trackRect = verticalScrollbar.getBoundingClientRect();
        var thumbRect = thumb ? thumb.getBoundingClientRect() : null;
        var isThumb = !!(thumb && ev.target instanceof Node && thumb.contains(ev.target));
        var grabOffset = isThumb && thumbRect ? ev.clientY - thumbRect.top : (thumbRect ? thumbRect.height / 2 : 15);
        var maxThumbTop = Math.max(0, trackRect.height - (thumbRect ? thumbRect.height : 30));
        var maxScroll = Math.max(0, viewport.scrollHeight - viewport.clientHeight);

        function updateScroll(clientY) {
          var top = Math.max(0, Math.min(maxThumbTop, clientY - trackRect.top - grabOffset));
          viewport.scrollTop = maxThumbTop > 0 ? (top / maxThumbTop) * maxScroll : 0;
        }

        updateScroll(ev.clientY);
        function onMove(moveEv) { updateScroll(moveEv.clientY); }
        function onUp() {
          window.removeEventListener("pointermove", onMove);
          window.removeEventListener("pointerup", onUp);
        }
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
      });
    }

    /* main.js:20950-20954 (Gfe): Queued messages drag-reorder and Alt+ArrowUp/Down */
    if (queuedList) {
      listen(queuedList, "pointerdown", function (ev) {
        if (ev.pointerType === "mouse" && ev.button !== 0) return;
        var targetEl = ev.target instanceof Element ? ev.target : null;
        if (!targetEl || targetEl.closest("[data-no-drag]")) return;
        var row = targetEl.closest("[data-queued-msg-id]");
        if (!row || !queuedList.contains(row)) return;
        ev.preventDefault();

        function onMove(moveEv) {
          var children = Array.prototype.slice.call(queuedList.querySelectorAll("[data-queued-msg-id]"));
          for (var i = 0; i < children.length; i++) {
            var cand = children[i];
            if (cand === row) continue;
            var r = cand.getBoundingClientRect();
            var mid = r.top + r.height / 2;
            if (moveEv.clientY < mid && row.compareDocumentPosition(cand) & Node.DOCUMENT_POSITION_PRECEDING) {
              queuedList.insertBefore(row, cand);
              break;
            }
            if (moveEv.clientY > mid && row.compareDocumentPosition(cand) & Node.DOCUMENT_POSITION_FOLLOWING) {
              queuedList.insertBefore(row, cand.nextSibling);
              break;
            }
          }
        }

        function onUp() {
          window.removeEventListener("pointermove", onMove);
          window.removeEventListener("pointerup", onUp);
        }
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
      });

      listen(queuedList, "keydown", function (ev) {
        if (!ev.altKey || (ev.key !== "ArrowUp" && ev.key !== "ArrowDown")) return;
        var targetEl = ev.target instanceof Element ? ev.target : null;
        var row = targetEl ? targetEl.closest("[data-queued-msg-id]") : null;
        if (!row || !queuedList.contains(row)) return;
        ev.preventDefault();
        if (ev.key === "ArrowUp" && row.previousElementSibling) {
          queuedList.insertBefore(row, row.previousElementSibling);
          row.focus();
        } else if (ev.key === "ArrowDown" && row.nextElementSibling) {
          queuedList.insertBefore(row.nextElementSibling, row);
          row.focus();
        }
      });
    }

    /* main.js:6239 (FEb) and 17124, 17133 (gnd): Media zoom/pan on media-transform-layer */
    if (zoomViewport) {
      var transformLayer = zoomViewport.querySelector('[data-testid="media-transform-layer"]');
      function applyMediaTransform() {
        var target = transformLayer || zoomViewport;
        target.style.transformOrigin = "center center";
        if (state.mediaZoom === 1.0 && state.mediaPanX === 0 && state.mediaPanY === 0) {
          target.style.transform = "";
        } else {
          target.style.transform = "translate(" + state.mediaPanX + "px, " + state.mediaPanY + "px) scale(" + state.mediaZoom + ")";
        }
      }

      listen(zoomViewport, "wheel", function (ev) {
        var isZoom = ev.ctrlKey || ev.metaKey;
        var isStage = !!zoomViewport.querySelector('[data-testid="media-viewport-stage"]');
        var isZoomedOrPanned = state.mediaZoom !== 1.0 || state.mediaPanX !== 0 || state.mediaPanY !== 0;

        if (isZoom) {
          ev.preventDefault();
          var deltaY = Math.max(-25, Math.min(25, normalizeWheelDelta(ev.deltaY, ev.deltaMode)));
          var nextZoom = Math.min(MEDIA_ZOOM_MAX, Math.max(MEDIA_ZOOM_MIN, state.mediaZoom * Math.exp(-deltaY * 0.01)));
          if (nextZoom !== state.mediaZoom) {
            var rect = zoomViewport.getBoundingClientRect();
            var cx = ev.clientX - rect.left - rect.width / 2;
            var cy = ev.clientY - rect.top - rect.height / 2;
            var ratio = state.mediaZoom > 0 ? nextZoom / state.mediaZoom : 1;
            state.mediaPanX = cx - (cx - state.mediaPanX) * ratio || 0;
            state.mediaPanY = cy - (cy - state.mediaPanY) * ratio || 0;
            state.mediaZoom = nextZoom;
            applyMediaTransform();
          }
        } else if (!ev.altKey && (isStage || isZoomedOrPanned)) {
          ev.preventDefault();
          var hx = normalizeWheelDelta(ev.deltaX, ev.deltaMode);
          var ky = normalizeWheelDelta(ev.deltaY, ev.deltaMode);
          var dx = ev.shiftKey && hx === 0 && ky !== 0 ? -ky : -hx;
          var dy = ev.shiftKey && hx === 0 && ky !== 0 ? 0 : -ky;
          if (dx !== 0 || dy !== 0) {
            state.mediaPanX += dx;
            state.mediaPanY += dy;
            applyMediaTransform();
          }
        }
      }, { passive: false });
    }

    /* hubZoom.js Ctrl+=/Ctrl+-/Ctrl+0 keyboard bindings & cross-tab storage sync */
    listen(window, "keydown", function (ev) {
      if (!(ev.ctrlKey || ev.metaKey) || ev.altKey) return;
      var action = resolveHubZoomShortcutAction(ev);
      if (action) {
        ev.preventDefault();
        applyHubZoom(action, false);
      }
    });

    listen(window, "storage", function (ev) {
      if (ev.key === ZOOM_LEVEL_KEY) {
        var parsed = ev.newValue !== null && ev.newValue !== "" ? parseFloat(ev.newValue) : 0;
        applyHubZoom(clampZoomLevel(parsed), true);
      }
    });

    listen(window, "resize", applyLayout);

    function teardown() {
      for (var i = 0; i < cleanups.length; i++) {
        cleanups[i]();
      }
      cleanups.length = 0;
    }

    window.addEventListener("pagehide", teardown, { once: true });

    if (Math.abs(state.zoomLevel) >= 1e-6) applyHubZoom(state.zoomLevel, true);
    applyLayout();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initGridB);
  } else {
    initGridB();
  }
})();
