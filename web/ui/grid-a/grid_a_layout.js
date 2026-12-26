/*
 * Antigravity Workbench Grid Layout & Shell Containers (Part A: A-M)
 * Implements the captured fOd/dOd SplitPane drag math (main.js:L18857-18868),
 * .agy-layout-vars stylesheet synchronization (main.js:L23574-23587), and
 * virtualized conversation-list-sidebar (main.js:L20251-20266).
 */
(function () {
  "use strict";

  var SIDEBAR_DEFAULT_W = 256;
  var SIDEBAR_MIN_W = 256;
  var SIDEBAR_MAX_W = 456;
  var CONTENT_MIN_W = 300;
  var INSET_GUTTER_PX = 8;
  var AUX_DEFAULT_W_PERCENT = 50;
  var AUX_PANE_WIDTH_UNIT = "%";
  var COLLAPSE_OVERSHOOT_PX = 64;
  var COLLAPSE_HOLD_MS = 220;
  var FLING_MIN_PX = 48;
  var FLING_MIN_VELOCITY = 0.5;
  var FLING_WINDOW_MS = 120;
  var VIRTUAL_ROW_H = 33;
  var VIRTUAL_OVERSCAN = 10;
  var BASE_FONT_SIZE_PX = 14; /* parity/reverse/bundles/main.js:16423 */

  var state = {
    sidebarSide: "left",
    sidebarOpen: true,
    sidebarIsOverlay: false,
    sidebarPeek: false,
    sidebarWidth: SIDEBAR_DEFAULT_W,
    auxOpen: false,
    auxMaximized: false,
    auxPaneWidth: AUX_DEFAULT_W_PERCENT,
    auxPaneWidthUnit: AUX_PANE_WIDTH_UNIT,
    fontSize: BASE_FONT_SIZE_PX,
    modalOpen: false,
    activeConversationId: null,
    activeProjectId: null,
    lastAction: null,
    projects: [],
    rows: []
  };

  var SVG_NS = "http://www.w3.org/2000/svg";

  function qs(sel) {
    return document.querySelector(sel);
  }

  function getBackdropEl() {
    return qs('[data-testid="modal-backdrop"]');
  }

  function getSidebarScrollEl() {
    return qs('[data-testid="conversation-list-sidebar"]');
  }

  function getSidebarStageEl() {
    var scrollEl = getSidebarScrollEl();
    return scrollEl ? scrollEl.firstElementChild : null;
  }

  function dispatchAction(actionName, payload) {
    state.lastAction = actionName;
    if (typeof CustomEvent === "function") {
      window.dispatchEvent(new CustomEvent("csg:grid-a:action", {
        detail: { action: actionName, payload: payload || null }
      }));
    }
  }

  function setRuleProp(style, prop, val) {
    if (style.getPropertyValue(prop) !== val) {
      style.setProperty(prop, val);
    }
  }

  function ensureLayoutVarRules() {
    var layoutRule = null;
    var portaledRule = null;
    for (var i = 0; i < document.styleSheets.length; i++) {
      var rules;
      try {
        rules = document.styleSheets[i].cssRules;
      } catch (_e) {
        continue;
      }
      if (!rules) continue;
      for (var j = 0; j < rules.length; j++) {
        var r = rules[j];
        if (typeof CSSStyleRule !== "undefined" && r instanceof CSSStyleRule) {
          if (r.selectorText === ".agy-layout-vars") layoutRule = r;
          else if (r.selectorText === ".agy-portaled-layout-vars") portaledRule = r;
        }
      }
    }
    if (!layoutRule || !portaledRule) {
      var styleEl = qs("style[data-agy-layout-vars]");
      if (!styleEl) {
        styleEl = document.createElement("style");
        styleEl.setAttribute("data-agy-layout-vars", "true");
        styleEl.textContent = ".agy-layout-vars {} .agy-portaled-layout-vars {}";
        document.head.appendChild(styleEl);
      }
      var sheetRules = styleEl.sheet && styleEl.sheet.cssRules;
      if (sheetRules) {
        if (!layoutRule && sheetRules[0]) layoutRule = sheetRules[0];
        if (!portaledRule && sheetRules[1]) portaledRule = sheetRules[1];
      }
    }
    return { layoutRule: layoutRule, portaledRule: portaledRule };
  }

  function syncLayoutVars() {
    var vw = window.innerWidth || 1829;
    var inset = !state.sidebarIsOverlay;
    var sc = inset ? INSET_GUTTER_PX : 0;
    var ja = state.auxOpen;
    var fa = state.auxMaximized;
    var yb = state.sidebarPeek;
    var contentMinWidthPx = (!ja || fa || yb ? CONTENT_MIN_W : CONTENT_MIN_W * 2 + 1) + sc + 1;

    var sbPx = state.sidebarOpen ? state.sidebarWidth : 0;
    var sbExpr = state.sidebarIsOverlay || sbPx <= 0
      ? sbPx + "px"
      : "min(" + sbPx + "px, max(0px, 100vw - " + contentMinWidthPx + "px))";

    var auxExpr = "0px";
    if (ja) {
      auxExpr = state.auxPaneWidthUnit === "%"
        ? "calc((100vw - var(--sidebar-width)) * " + (state.auxPaneWidth / 100) + ")"
        : state.auxPaneWidth + "px";
    }
    var settledExpr = state.sidebarIsOverlay
      ? "calc(100vw - var(--aux-pane-width))"
      : "calc(100vw - var(--sidebar-width) - var(--aux-pane-width))";
    var portaledAuxExpr = fa ? "0px" : auxExpr;

    var rules = ensureLayoutVarRules();
    if (rules.layoutRule) {
      setRuleProp(rules.layoutRule.style, "--sidebar-width", sbExpr);
      setRuleProp(rules.layoutRule.style, "--aux-pane-width", auxExpr);
      setRuleProp(rules.layoutRule.style, "--settled-content-width", settledExpr);
    }
    if (rules.portaledRule) {
      setRuleProp(rules.portaledRule.style, "--sidebar-width", sbExpr);
      setRuleProp(rules.portaledRule.style, "--aux-pane-width", portaledAuxExpr);
    }

    document.documentElement.setAttribute("data-agy-sidebar-visible", state.sidebarOpen ? "1" : "0");
    document.documentElement.setAttribute("data-agy-sidebar-side", state.sidebarSide);

    var sheetEl = qs(".agy-sheet");
    if (sheetEl) {
      if (inset) sheetEl.setAttribute("data-sheet-inset", "true");
      else sheetEl.removeAttribute("data-sheet-inset");

      if (inset && ja && !fa) sheetEl.setAttribute("data-side-panel-docked", "true");
      else sheetEl.removeAttribute("data-side-panel-docked");

      if (inset && fa) sheetEl.setAttribute("data-side-panel-maximized", "true");
      else sheetEl.removeAttribute("data-side-panel-maximized");

      if (inset && !state.sidebarOpen) sheetEl.setAttribute("data-sidebar-closed", "true");
      else sheetEl.removeAttribute("data-sidebar-closed");
    }

    var backdropEl = getBackdropEl();
    if (backdropEl) {
      if (state.modalOpen) backdropEl.removeAttribute("data-closed");
      else backdropEl.setAttribute("data-closed", "");
    }

    var clampedSb = state.sidebarIsOverlay ? sbPx : Math.min(sbPx, Math.max(0, vw - contentMinWidthPx));
    var auxPx = ja
      ? (state.auxPaneWidthUnit === "%" ? (vw - clampedSb) * (state.auxPaneWidth / 100) : state.auxPaneWidth)
      : 0;
    return state.sidebarIsOverlay ? vw - auxPx : vw - clampedSb - auxPx;
  }

  function createSvgIcon(dPath, size) {
    var svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("xmlns", SVG_NS);
    svg.setAttribute("width", String(size));
    svg.setAttribute("height", String(size));
    svg.setAttribute("viewBox", "0 -960 960 960");
    svg.setAttribute("fill", "currentColor");
    svg.setAttribute("aria-hidden", "true");
    var path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("d", dPath);
    svg.appendChild(path);
    return svg;
  }

  var FOLDER_PATH = "M160-160q-33,0-56.5-23.5T80-240v-480q0-33,23.5-56.5T160-800h240l80,80h320q33,0,56.5,23.5T880-640v400q0,33-23.5,56.5T800-160H160Z";
  var ARCHIVE_PATH = "M480-256.16L626.15-402.31L584-444.46l-74,74v-178H450v178l-74-74l-42.15,42.15L480-256.16ZM200-643.85v431.54q0,5.39 3.46,8.85t8.85,3.46H747.69q5.39,0 8.85-3.46t3.46-8.85V-643.85H200ZM215.39-140q-29.92,0-52.65-22.73T140-215.39V-679.77q0-12.85 4.12-24.5t12.35-21.5l56.15-67.92q9.85-12.85 24.62-19.58T268.46-820h422.3q16.46,0 31.42,6.73T747-793.69L803.54-725q8.23,9.85 12.35,21.69T820-678.61v463.23q0,29.92-22.73,52.65T744.61-140H215.39Zm0.23-563.84H744l-43.62-51.92q-1.92-1.92-4.42-3.08T690.77-760H268.85q-2.69,0-5.19,1.15t-4.42,3.08l-43.62,51.92ZM480-421.92Z";
  var KEBAB_PATH = "M480-189.23q-24.75,0-42.37-17.62T420-249.23t17.62-42.37T480-309.23t42.37,17.62T540-249.23t-17.62,42.37T480-189.23ZM480-420q-24.75,0-42.37-17.62T420-480t17.62-42.37T480-540t42.37,17.62T540-480t-17.62,42.37T480-420Zm0-230.77q-24.75,0-42.37-17.62T420-710.77t17.62-42.37T480-770.77t42.37,17.62T540-710.77t-17.62,42.37T480-650.77Z";

  function openConversation(convId) {
    state.activeConversationId = convId;
    syncLayoutVars();
    dispatchAction("grid_a.open_conversation", { id: convId });
  }

  function openProject(projectId) {
    state.activeProjectId = projectId;
    syncLayoutVars();
    dispatchAction("grid_a.open_project", { id: projectId });
  }

  function buildVirtualRowElement(entry, rowIndex) {
    var wrapper = document.createElement("div");
    wrapper.setAttribute("data-index", String(rowIndex));
    wrapper.style.position = "absolute";
    wrapper.style.top = "0px";
    wrapper.style.left = "0px";
    wrapper.style.width = "100%";
    wrapper.style.transform = "translateY(" + (rowIndex * VIRTUAL_ROW_H) + "px)";
    wrapper.style.zIndex = "1";

    if (entry.kind === "project") {
      wrapper.className = "bg-sidebar pt-1 pb-[1px]";
      var header = document.createElement("div");
      header.className = "flex items-center gap-2 px-2 py-1 text-muted-foreground hover:text-secondary-foreground cursor-pointer select-none bg-sidebar";
      var icon = createSvgIcon(FOLDER_PATH, 18);
      icon.setAttribute("class", "shrink-0");
      var label = document.createElement("span");
      label.className = "truncate flex-1";
      label.textContent = entry.title;
      header.appendChild(icon);
      header.appendChild(label);
      header.addEventListener("click", function () {
        openProject(entry.id);
      });
      wrapper.appendChild(header);
      return wrapper;
    }

    wrapper.setAttribute("data-sidebar-section-id", entry.sectionId || "main-section-header");
    wrapper.setAttribute("data-sidebar-row-id", entry.id);
    wrapper.className = "pb-[1px]";

    var row = document.createElement("div");
    row.setAttribute("data-testid", "conversation-row-sidebar");
    row.setAttribute("data-cascade-id", entry.id);
    row.setAttribute("data-pinned", entry.pinned ? "true" : "false");
    row.setAttribute("data-subtext", "");
    row.setAttribute("data-selected", entry.id === state.activeConversationId ? "true" : "false");
    row.className = "relative w-full select-none [-webkit-touch-callout:none] cursor-pointer flex flex-row justify-between rounded-lg agy-sidebar-row group rounded-[7px] px-2 py-1.5 items-center hover:bg-sidebar-muted hover:![--row-bg:var(--sidebar-muted)]";
    row.style.setProperty("--row-bg", "var(--sidebar)");

    var link = document.createElement("a");
    link.href = "/c/" + encodeURIComponent(entry.id);
    link.className = "agy-button agy-button-custom inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 absolute inset-0 no-underline focus-visible:![--tw-ring-inset:inset] rounded-lg";
    link.setAttribute("aria-label", entry.title);
    link.setAttribute("draggable", "false");
    link.addEventListener("click", function (ev) {
      ev.preventDefault();
      openConversation(entry.id);
    });

    var leftWrap = document.createElement("div");
    leftWrap.className = "relative flex gap-2 grow min-w-0 items-center pointer-events-none";
    var leftCol = document.createElement("div");
    leftCol.className = "flex flex-col items-start min-w-0 transition-opacity w-full text-secondary-foreground group-hover:text-foreground";
    var titleRow = document.createElement("div");
    titleRow.className = "flex items-center gap-1.5 min-w-0 w-full";
    var titleSpan = document.createElement("span");
    titleSpan.className = "truncate inline-block truncate text-left w-full";
    titleSpan.textContent = entry.title;
    titleRow.appendChild(titleSpan);
    leftCol.appendChild(titleRow);
    leftWrap.appendChild(leftCol);

    var rightWrap = document.createElement("div");
    rightWrap.className = "relative flex items-center shrink-0 ml-2 pointer-events-none";
    var statusHost = document.createElement("div");
    statusHost.className = "relative flex items-center min-h-[1lh]";

    var actions = document.createElement("div");
    actions.className = "agy-row-actions flex items-center justify-end gap-0.5 z-10 absolute top-0 bottom-0 -right-1 pl-6 [&>*]:pointer-events-auto can-hover:opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 group-has-[:focus-visible]:opacity-100 has-[:focus-visible]:opacity-100";
    actions.style.background = "linear-gradient(to right, transparent 0%, var(--row-bg) 25%)";

    var archiveBtn = document.createElement("button");
    archiveBtn.type = "button";
    archiveBtn.className = "agy-button agy-button-icon inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary h-6 w-6 shrink-0 flex items-center justify-center rounded-md";
    archiveBtn.setAttribute("aria-label", "Archive conversation");
    archiveBtn.setAttribute("data-testid", "conversation-archive-button");
    archiveBtn.appendChild(createSvgIcon(ARCHIVE_PATH, 16));

    var kebabBtn = document.createElement("button");
    kebabBtn.type = "button";
    kebabBtn.className = "agy-button agy-button-icon inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary h-6 w-6 shrink-0 flex items-center justify-center rounded-md";
    kebabBtn.setAttribute("aria-label", "More options");
    kebabBtn.setAttribute("data-testid", "conversation-kebab");
    kebabBtn.setAttribute("aria-haspopup", "menu");
    kebabBtn.setAttribute("aria-expanded", "false");
    kebabBtn.appendChild(createSvgIcon(KEBAB_PATH, 16));

    actions.appendChild(archiveBtn);
    actions.appendChild(kebabBtn);

    var status = document.createElement("div");
    status.className = "agy-row-status items-center gap-1.5 flex group-hover:opacity-0 group-has-[:focus-visible]:opacity-0 has-[:focus-visible]:opacity-0";
    var ageSpan = document.createElement("span");
    ageSpan.setAttribute("data-screenshot-volatile", "true");
    ageSpan.className = "text-sm text-foreground opacity-60 min-w-4 shrink-0 text-right tabular-nums";
    ageSpan.textContent = entry.meta || "";
    status.appendChild(ageSpan);

    statusHost.appendChild(actions);
    statusHost.appendChild(status);
    rightWrap.appendChild(statusHost);

    row.appendChild(link);
    row.appendChild(leftWrap);
    row.appendChild(rightWrap);
    wrapper.appendChild(row);
    return wrapper;
  }

  function renderVirtualList() {
    var scrollEl = getSidebarScrollEl();
    var stageEl = getSidebarStageEl();
    if (!scrollEl || !stageEl) return;

    var existing = stageEl.querySelectorAll("[data-index]");
    for (var k = 0; k < existing.length; k++) {
      existing[k].remove();
    }

    var combined = [];
    for (var p = 0; p < state.projects.length; p++) {
      combined.push({ kind: "project", id: state.projects[p].id, title: state.projects[p].name || "", meta: "" });
    }
    for (var c = 0; c < state.rows.length; c++) {
      combined.push({
        kind: "conversation",
        id: state.rows[c].id,
        title: state.rows[c].title || "",
        meta: state.rows[c].age || "",
        pinned: !!state.rows[c].pinned,
        sectionId: state.rows[c].sectionId || "main-section-header"
      });
    }

    stageEl.style.height = (combined.length * VIRTUAL_ROW_H) + "px";
    if (combined.length === 0) return;

    var scrollTop = scrollEl.scrollTop || 0;
    var viewH = scrollEl.clientHeight || 800;
    var startIdx = Math.max(0, Math.floor(scrollTop / VIRTUAL_ROW_H) - VIRTUAL_OVERSCAN);
    var endIdx = Math.min(combined.length, Math.ceil((scrollTop + viewH) / VIRTUAL_ROW_H) + VIRTUAL_OVERSCAN);
    var frag = document.createDocumentFragment();
    for (var idx = startIdx; idx < endIdx; idx++) {
      frag.appendChild(buildVirtualRowElement(combined[idx], idx));
    }
    stageEl.appendChild(frag);
  }

  function bindTestId(testId, domEvent, actionName, handler) {
    var el = qs('[data-testid="' + testId + '"]');
    if (!el) return;
    el.addEventListener(domEvent, function (ev) {
      dispatchAction(actionName, ev.type);
      if (handler) handler(ev);
    });
  }

  /* Bind real upstream [data-testid] controls */
  bindTestId("titlebar-more-actions", "click", "grid_a.titlebar_more_actions");
  bindTestId("titlebar-extension-shortcut", "click", "grid_a.open_hotbox");
  bindTestId("add-context-button", "click", "grid_a.add_context");
  bindTestId("aux-pane-floating-composer", "click", "grid_a.aux_floating_composer");
  bindTestId("app-logo-menu-trigger", "click", "grid_a.app_logo_menu", function () {
    var menuEl = qs('[data-testid="app-logo-menu"]');
    if (menuEl) {
      var isHidden = menuEl.hasAttribute("hidden");
      if (isHidden) menuEl.removeAttribute("hidden");
      else menuEl.setAttribute("hidden", "");
    }
  });
  bindTestId("modal-backdrop", "click", "grid_a.modal_backdrop_dismiss", function () {
    state.modalOpen = false;
    syncLayoutVars();
  });

  /* Upstream dOd/fOd sash drag handler for horizontal sashes */
  function attachSashDrag(sashTestId, opts) {
    var sashEl = qs('[data-testid="' + sashTestId + '"]');
    if (!sashEl) return;

    sashEl.addEventListener("dblclick", function () {
      opts.onReset();
      syncLayoutVars();
    });

    function beginDrag(inputType, startPoint) {
      var prevCursor = document.body.style.cursor;
      var prevUserSelect = document.body.style.userSelect;
      document.body.style.cursor = "col-resize";
      document.body.style.userSelect = "none";

      var shield = document.createElement("div");
      shield.dataset.testid = "sash-drag-shield";
      shield.style.position = "fixed";
      shield.style.inset = "0";
      shield.style.zIndex = "9999";
      shield.style.cursor = "col-resize";
      shield.style.touchAction = "none";
      document.body.appendChild(shield);
      sashEl.setAttribute("data-dragging", "true");

      var startX = startPoint.clientX;
      var lastX = startX;
      var lastDir = 0;
      var overshootPx = 0;
      var samples = [{ pos: startX, time: performance.now() }];
      var holdTimer = null;
      var finished = false;
      var cleanupListeners = null;

      function clearHold() {
        if (holdTimer !== null) {
          clearTimeout(holdTimer);
          holdTimer = null;
        }
      }

      function finishDrag(reason) {
        if (finished) return;
        finished = true;
        clearHold();
        if (cleanupListeners) cleanupListeners();
        sashEl.removeAttribute("data-dragging");
        document.body.style.cursor = prevCursor;
        document.body.style.userSelect = prevUserSelect;
        shield.remove();

        var collapseDir = opts.getCollapseDir();
        if (reason === "hold") {
          opts.onCollapse("hold");
        } else if (reason === "release") {
          var shouldCollapse = false;
          var trigger = null;
          if (overshootPx >= COLLAPSE_OVERSHOOT_PX) {
            shouldCollapse = true;
            trigger = "overshoot";
          } else if (overshootPx > 0 && lastDir === collapseDir) {
            var now = performance.now();
            while (samples.length > 1 && now - samples[0].time > FLING_WINDOW_MS) {
              samples.shift();
            }
            var first = samples[0];
            var dt = now - first.time;
            var recentDelta = (lastX - first.pos) * collapseDir;
            var totalDelta = (lastX - startX) * collapseDir;
            if (totalDelta >= FLING_MIN_PX && recentDelta >= FLING_MIN_PX && dt >= 16 && recentDelta / dt >= FLING_MIN_VELOCITY) {
              shouldCollapse = true;
              trigger = "fling";
            }
          }
          if (shouldCollapse) {
            opts.onCollapse(trigger);
          } else {
            opts.onEndResize();
          }
        }
        syncLayoutVars();
      }

      function moveDrag(point) {
        var now = performance.now();
        var x = point.clientX;
        var dx = x - lastX;
        if (dx !== 0) lastDir = dx > 0 ? 1 : -1;
        lastX = x;
        samples.push({ pos: x, time: now });
        while (samples.length > 2 && now - samples[0].time > FLING_WINDOW_MS) {
          samples.shift();
        }
        overshootPx = opts.onMove(x - startX, dx);
        syncLayoutVars();
        if (overshootPx >= COLLAPSE_OVERSHOOT_PX) {
          if (holdTimer === null) {
            holdTimer = setTimeout(function () {
              holdTimer = null;
              finishDrag("hold");
            }, COLLAPSE_HOLD_MS);
          }
        } else {
          clearHold();
        }
      }

      return { finishDrag: finishDrag, moveDrag: moveDrag, setCleanup: function (fn) { cleanupListeners = fn; } };
    }

    sashEl.addEventListener("mousedown", function (ev) {
      if (ev.button !== 0) return;
      ev.preventDefault();
      opts.onStart();
      var drag = beginDrag("mouse", ev);
      function onMove(e) {
        if (e.isTrusted && e.buttons === 0) {
          drag.finishDrag("interrupted");
          return;
        }
        e.preventDefault();
        drag.moveDrag(e);
      }
      function onUp() {
        drag.finishDrag("release");
      }
      drag.setCleanup(function () {
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("mouseup", onUp);
      });
      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", onUp);
    });

    sashEl.addEventListener("touchstart", function (ev) {
      var touches = ev.targetTouches && ev.targetTouches.length > 0 ? ev.targetTouches : ev.touches;
      if (!touches || touches.length !== 1) return;
      var touch = touches[0];
      var touchId = touch.identifier;
      opts.onStart();
      var drag = beginDrag("touch", touch);
      function findTouch(list) {
        for (var i = 0; i < list.length; i++) {
          if (list[i].identifier === touchId) return list[i];
        }
        return null;
      }
      function onTouchMove(e) {
        var pt = findTouch(e.touches);
        if (pt) {
          if (e.cancelable) e.preventDefault();
          drag.moveDrag(pt);
        }
      }
      function onTouchEnd(reason) {
        return function (e) {
          if (!findTouch(e.touches)) {
            if (e.cancelable) e.preventDefault();
            drag.finishDrag(reason);
          }
        };
      }
      var endFn = onTouchEnd("release");
      var cancelFn = onTouchEnd("interrupted");
      drag.setCleanup(function () {
        window.removeEventListener("touchmove", onTouchMove);
        window.removeEventListener("touchend", endFn);
        window.removeEventListener("touchcancel", cancelFn);
      });
      window.addEventListener("touchmove", onTouchMove, { passive: false });
      window.addEventListener("touchend", endFn);
      window.addEventListener("touchcancel", cancelFn);
    });
  }

  (function initSidebarSash() {
    var startW = SIDEBAR_DEFAULT_W;
    var sideSign = 1;
    attachSashDrag("sidebar-sash", {
      onStart: function () {
        startW = state.sidebarWidth;
        sideSign = state.sidebarSide === "right" ? -1 : 1;
        dispatchAction("grid_a.sidebar_sash_drag", "start");
      },
      getCollapseDir: function () {
        return state.sidebarSide === "right" ? 1 : -1;
      },
      onMove: function (totalDx) {
        var raw = startW + totalDx * sideSign;
        var clamped = Math.max(SIDEBAR_MIN_W, Math.min(SIDEBAR_MAX_W, raw));
        state.sidebarWidth = clamped;
        return raw < SIDEBAR_MIN_W ? SIDEBAR_MIN_W - raw : 0;
      },
      onCollapse: function (trigger) {
        state.sidebarOpen = false;
        dispatchAction("grid_a.sidebar_sash_drag", { action: "collapse", trigger: trigger });
      },
      onEndResize: function () {
        dispatchAction("grid_a.sidebar_sash_drag", { action: "resize", width: state.sidebarWidth });
      },
      onReset: function () {
        state.sidebarWidth = SIDEBAR_DEFAULT_W;
        dispatchAction("grid_a.sidebar_sash_drag", { action: "reset", width: state.sidebarWidth });
      }
    });
  })();

  (function initSidePanelSash() {
    var startAuxPx = 0;
    var containerW = 1;
    attachSashDrag("side-panel-sash", {
      onStart: function () {
        var splitEl = qs('[data-testid="aux-pane-split"]');
        containerW = (splitEl && splitEl.offsetWidth) || window.innerWidth || 1;
        startAuxPx = state.auxPaneWidthUnit === "%"
          ? (state.auxPaneWidth / 100) * containerW
          : state.auxPaneWidth;
        dispatchAction("grid_a.aux_sash_drag", "start");
      },
      getCollapseDir: function () {
        return 1;
      },
      onMove: function (totalDx) {
        var maxAux = Math.max(CONTENT_MIN_W, containerW - CONTENT_MIN_W - 1);
        var raw = startAuxPx - totalDx;
        var clamped = Math.max(CONTENT_MIN_W, Math.min(maxAux, raw));
        state.auxPaneWidth = state.auxPaneWidthUnit === "%"
          ? (clamped / containerW) * 100
          : clamped;
        return raw < CONTENT_MIN_W ? CONTENT_MIN_W - raw : 0;
      },
      onCollapse: function (trigger) {
        state.auxOpen = false;
        dispatchAction("grid_a.aux_sash_drag", { action: "collapse", trigger: trigger });
      },
      onEndResize: function () {
        dispatchAction("grid_a.aux_sash_drag", { action: "resize", width: state.auxPaneWidth });
      },
      onReset: function () {
        state.auxPaneWidth = AUX_DEFAULT_W_PERCENT;
        state.auxPaneWidthUnit = AUX_PANE_WIDTH_UNIT;
        dispatchAction("grid_a.aux_sash_drag", { action: "reset", width: state.auxPaneWidth });
      }
    });
  })();

  var initialScrollEl = getSidebarScrollEl();
  if (initialScrollEl) {
    initialScrollEl.addEventListener("scroll", renderVirtualList, { passive: true });
  }
  window.addEventListener("resize", syncLayoutVars);

  function measureRegions() {
    var selectors = [
      ".agy-shell",
      ".agy-inset-shell",
      '[data-testid="sidebar-split"]',
      '[data-testid="conversation-list-sidebar"]',
      '[data-testid="sidebar-sash"]',
      ".agy-sheet",
      '[data-testid="aux-pane-split"]',
      '[data-testid="pane-title-bar"]',
      "[data-main-content-body]",
      '[data-testid="agent-input-box"]',
      "[data-side-panel-body]",
      '[data-testid="side-panel-sash"]',
      '[data-testid="app-logo-menu-trigger"]'
    ];
    var out = {};
    for (var i = 0; i < selectors.length; i++) {
      var el = qs(selectors[i]);
      if (!el) continue;
      var r = el.getBoundingClientRect();
      out[selectors[i]] = [
        Math.round(r.x * 10) / 10,
        Math.round(r.y * 10) / 10,
        Math.round(r.width * 10) / 10,
        Math.round(r.height * 10) / 10
      ];
    }
    return out;
  }

  /* Font size scale (F$c at main.js:16423); window zoom uses Electron hubContents.setZoomLevel */
  function applyFontSize(fontSizePx) {
    var size = typeof fontSizePx === "number" && isFinite(fontSizePx) && fontSizePx > 0
      ? fontSizePx
      : BASE_FONT_SIZE_PX;
    state.fontSize = size;
    var docStyle = document.documentElement.style;
    if (size === BASE_FONT_SIZE_PX) {
      docStyle.removeProperty("--app-font-scale");
      docStyle.removeProperty("--font-size");
    } else {
      docStyle.setProperty("--app-font-scale", String(size / BASE_FONT_SIZE_PX));
      docStyle.setProperty("--font-size", size + "px");
    }
    syncLayoutVars();
    return size;
  }

  applyFontSize(state.fontSize);
  syncLayoutVars();
  renderVirtualList();
})();
