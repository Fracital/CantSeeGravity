/*
 * Drop-in JS shortcut runtime helper for cantseegravity.
 *
 * Surface ID: CSG_SURF_ID_SHORTCUT_RT (16), events 2700..2899.
 * Grounded 1:1 in parity/reverse/bundles/main.js (jra@2114629, sk@2119197,
 * ygf@15030962, Jud@8835130, FastPick@10019484), parity/assets/fetched/i18n/en.json,
 * parity/reverse/asar/dist/menu.js, parity/reverse/asar/dist/keybindings.js,
 * parity/reverse/asar/dist/computer/computerTray.js, parity/dom/live_dom.json,
 * and parity/reverse/js_analysis/routes.json.
 *
 * Zero external dependencies, zero npm/npx, zero idle timers.
 * Intercepts and dispatches every reference shortcut (including disableInWeb)
 * to its reference route, IPC channel, FastPick palette prefix, overlay, or action.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.CSGShortcutRuntime = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var SURFACE_ID = 16;
  var EVENT_BASE = 2700;
  var EVENT_MAX = 2899;

  var SIDEBAR_SELECT_ACTIONS = [
    "sidebar.selectItem1",
    "sidebar.selectItem2",
    "sidebar.selectItem3",
    "sidebar.selectItem4",
    "sidebar.selectItem5",
    "sidebar.selectItem6",
    "sidebar.selectItem7",
    "sidebar.selectItem8",
    "sidebar.selectItem9"
  ];

  var MOD_NONE = 0x00;
  var MOD_CTRL = 0x01;
  var MOD_ALT = 0x02;
  var MOD_SHIFT = 0x04;
  var MOD_META = 0x08;

  var SCOPE_PRIORITY = {
    global: 1,
    window: 2
  };

  function collectTabs(doc) {
    if (!doc || typeof doc.querySelectorAll !== "function") return [];
    var tabs = doc.querySelectorAll("#agy-browser-tabstrip .agy-tab");
    if (tabs && tabs.length > 0) return Array.prototype.slice.call(tabs);
    return [];
  }

  function collectSidebarRows(doc) {
    if (!doc || typeof doc.querySelectorAll !== "function") return [];
    var rows = doc.querySelectorAll("[data-testid=\"conversation-row-sidebar\"]");
    if (rows && rows.length > 0) return Array.prototype.slice.call(rows);
    return [];
  }

  function switchTabByDigit(digit, sourceEvent) {
    var doc = typeof document !== "undefined" ? document : null;
    var win = typeof window !== "undefined" ? window : null;
    var tabs = collectTabs(doc);
    var count = tabs.length;
    var targetIndex = -1;

    if (digit >= 1 && digit <= 8) {
      targetIndex = digit - 1;
    } else if (digit === 9) {
      targetIndex = count > 9 ? count - 1 : 8;
    }

    var activatedEl = null;
    var label = "";
    if (targetIndex >= 0 && targetIndex < count) {
      activatedEl = tabs[targetIndex];
      for (var i = 0; i < count; i++) {
        var isActive = (i === targetIndex);
        var el = tabs[i];
        if (el.setAttribute) {
          el.setAttribute("data-active", isActive ? "1" : "0");
        }
      }
      if (activatedEl) {
        var titleEl = activatedEl.querySelector ? activatedEl.querySelector(".agy-tab-title") : null;
        label = (titleEl && titleEl.textContent) ? titleEl.textContent.trim() : ((activatedEl.textContent || "").trim());
        if (typeof activatedEl.focus === "function") {
          try { activatedEl.focus({ preventScroll: true }); } catch (_e) {}
        }
      }
    }

    var detail = {
      surfaceId: SURFACE_ID,
      digit: digit,
      index: targetIndex,
      mode: "tab",
      totalTabs: count,
      label: label,
      switched: Boolean(activatedEl)
    };

    if (win && typeof win.dispatchEvent === "function" && typeof CustomEvent === "function") {
      win.dispatchEvent(new CustomEvent("csg:tab-switched", { detail: detail }));
    }
    if (sourceEvent && typeof sourceEvent.preventDefault === "function") {
      sourceEvent.preventDefault();
    }
    return detail;
  }

  function selectSidebarItemByDigit(digit, sourceEvent) {
    var doc = typeof document !== "undefined" ? document : null;
    var win = typeof window !== "undefined" ? window : null;
    var rows = collectSidebarRows(doc);
    var count = rows.length;
    var targetIndex = (digit >= 1 && digit <= 9) ? (digit - 1) : -1;
    var activatedEl = null;
    var cascadeId = "";
    var label = "";

    if (targetIndex >= 0 && targetIndex < count) {
      activatedEl = rows[targetIndex];
      for (var i = 0; i < count; i++) {
        var isSelected = (i === targetIndex);
        var rowEl = rows[i];
        if (rowEl.setAttribute) {
          rowEl.setAttribute("data-selected", isSelected ? "true" : "false");
        }
      }
      if (activatedEl) {
        cascadeId = activatedEl.getAttribute ? (activatedEl.getAttribute("data-cascade-id") || "") : "";
        label = (activatedEl.textContent || "").trim();
        if (typeof activatedEl.focus === "function") {
          try { activatedEl.focus({ preventScroll: true }); } catch (_e) {}
        }
      }
    }

    var detail = {
      surfaceId: SURFACE_ID,
      digit: digit,
      index: targetIndex,
      totalRows: count,
      cascadeId: cascadeId,
      label: label,
      selected: Boolean(activatedEl)
    };

    if (win && typeof win.dispatchEvent === "function" && typeof CustomEvent === "function") {
      win.dispatchEvent(new CustomEvent("csg:sidebar-item-selected", { detail: detail }));
    }
    if (sourceEvent && typeof sourceEvent.preventDefault === "function") {
      sourceEvent.preventDefault();
    }
    return detail;
  }

  var ZOOM_STEP = 0.5;
  var ZOOM_MIN = -3.0;
  var ZOOM_MAX = 3.0;
  var ZOOM_STORAGE_KEY = "zoomLevel";

  function readStoredZoomLevel() {
    try {
      if (typeof localStorage !== "undefined") {
        var raw = localStorage.getItem(ZOOM_STORAGE_KEY);
        if (raw !== null) {
          var parsed = parseFloat(raw);
          if (Number.isFinite(parsed)) {
            return Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, parsed));
          }
        }
      }
    } catch (_err) {
      /* ignore storage errors */
    }
    return 0;
  }

  function applyHubZoomAction(action) {
    var cur = readStoredZoomLevel();
    var next = 0;
    if (action === "in") {
      next = Math.min(ZOOM_MAX, cur + ZOOM_STEP);
    } else if (action === "out") {
      next = Math.max(ZOOM_MIN, cur - ZOOM_STEP);
    } else {
      next = 0;
    }
    var factor = Math.pow(1.2, next);
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(ZOOM_STORAGE_KEY, String(next));
      }
    } catch (_err) {
      /* ignore storage errors */
    }
    if (typeof window !== "undefined") {
      if (window.electronNative) {
        if (action === "in" && typeof window.electronNative.zoomIn === "function") {
          window.electronNative.zoomIn();
        } else if (action === "out" && typeof window.electronNative.zoomOut === "function") {
          window.electronNative.zoomOut();
        } else if (action === "reset" && typeof window.electronNative.resetZoom === "function") {
          window.electronNative.resetZoom();
        }
      }
      if (typeof window.dispatchEvent === "function" && typeof CustomEvent === "function") {
        window.dispatchEvent(new CustomEvent("csg:zoom-change", {
          detail: { action: action, zoomLevel: next, zoomFactor: factor }
        }));
      }
    }
    return { action: action, zoomLevel: next, zoomFactor: factor };
  }

  function detectMacOS() {
    if (typeof navigator === "undefined") return false;
    var p = (navigator.platform || navigator.userAgent || "");
    return /Mac|iPhone|iPad|iPod/i.test(p);
  }

  function modsFromKeyboardEvent(ev) {
    var m = MOD_NONE;
    if (ev.ctrlKey) m |= MOD_CTRL;
    if (ev.altKey) m |= MOD_ALT;
    if (ev.shiftKey) m |= MOD_SHIFT;
    if (ev.metaKey) m |= MOD_META;
    return m;
  }

  function normalizeEventKey(k) {
    if (!k) return "";
    return String(k).toLowerCase();
  }

  function bindingMatchesEvent(row, ev, opts) {
    if (!row || !ev || !row.hasKeybinding) return false;
    var bindWebDisabled = opts.bindWebDisabled !== false;
    if (row.disableInWeb && !bindWebDisabled) return false;

    var evType = ev.type || "keydown";
    if (row.eventType !== evType) return false;

    var isHold = Boolean(opts.isHold);
    if (Boolean(row.isHold) !== isHold) return false;

    var isMac = Boolean(opts.isMacOS);
    var bMods = isMac ? row.macMods : row.winMods;
    var bKey = isMac ? row.macKey : row.winKey;
    var bCode = isMac ? row.macCode : row.winCode;

    if (!row.looseMatch) {
      var evMods = typeof ev.mods === "number" ? ev.mods : modsFromKeyboardEvent(ev);
      /* On Shift+Equal (= -> +), accept Ctrl+Shift++ as Ctrl++ matching Electron/hubZoom.js:37 */
      var shiftPlusAlias = (bKey === "+" && (evMods === (bMods | MOD_SHIFT)) && ev.key === "+");
      if (bMods !== evMods && !shiftPlusAlias) return false;
    }

    var codeMatch = Boolean(bCode && ev.code && bCode === ev.code);
    var keyMatch = Boolean(bKey && ev.key && normalizeEventKey(bKey) === normalizeEventKey(ev.key));
    if (!codeMatch && !keyMatch) {
      if (bKey === "+" && ev.code === "NumpadAdd") codeMatch = true;
      else if (bKey === "-" && (ev.key === "_" || ev.code === "NumpadSubtract")) codeMatch = true;
      else if (bKey === "0" && (ev.code === "Digit0" || ev.code === "Numpad0")) codeMatch = true;
      else if (bKey === "," && (ev.code === "Comma" || ev.keyCode === 188)) codeMatch = true;
    }
    return codeMatch || keyMatch;
  }

  function scopeRank(bindingScope, activeScope) {
    if (bindingScope === activeScope) return 3;
    return SCOPE_PRIORITY[bindingScope] || 0;
  }

  function detectActiveDomScope(ev) {
    if (typeof document === "undefined") return "global";
    var el = (ev && ev.target && typeof ev.target.closest === "function")
      ? ev.target
      : (document.activeElement && typeof document.activeElement.closest === "function" ? document.activeElement : null);
    if (el) {
      if (el.closest("[data-testid='fastpick'], .agy-fastpick")) return "palette";
      if (el.closest("[role='dialog'][aria-label='Settings'][data-open], #csg-settings-dialog, #csg-settings-backdrop, .settings-modal-container, [aria-label='Settings']")) return "settings";
      if (el.closest("#csg-terminal-panel, .csg-terminal-panel, .xterm, [data-csg-surface='terminal']")) return "terminal";
      if (el.closest("#csg-editor-panel, .csg-editor-surface, .monaco-editor, [data-csg-surface='editor']")) return "editor";
      if (el.closest("[data-testid='agent-input-box'], #antigravity\\.agentSidePanelInputBox, .surface-composer")) return "composer";
      if (el.closest("[data-testid='conversation-view'], #csg-slot-chat, .csg-chat-scroller, [data-csg-surface='chat']")) return "conversation";
    }
    if (typeof document.querySelector === "function") {
      var settingsOpen = document.querySelector("[role='dialog'][aria-label='Settings'][data-open], #csg-settings-dialog:not([hidden])");
      if (settingsOpen && settingsOpen.offsetParent !== null) return "settings";
      var chatVisible = document.querySelector("[data-testid='conversation-view'], #csg-slot-chat:not(.hidden)");
      if (chatVisible) return "conversation";
    }
    return "window";
  }

  function createShortcutRuntime(registry, options) {
    var opts = options || {};
    var rows = Array.isArray(registry) ? registry : (registry && registry.rows ? registry.rows : []);
    var isMacOS = typeof opts.isMacOS === "boolean" ? opts.isMacOS : detectMacOS();
    var bindWebDisabled = opts.bindWebDisabled !== false;
    var getActiveScope = typeof opts.getActiveScope === "function"
      ? opts.getActiveScope
      : function () { return opts.defaultScope || "global"; };

    var firedById = Object.create(null);
    var totalDispatches = 0;
    var dispatchLog = [];

    function dispatchTarget(row, sourceEvent) {
      var target = row.dispatchTarget || ("action:" + row.actionId);
      var result = {
        surfaceId: SURFACE_ID,
        eventId: row.eventId,
        id: row.id,
        actionId: row.actionId,
        label: row.label,
        scope: row.scope,
        dispatchTarget: target,
        kind: "action",
        delivered: false
      };

      if (target.indexOf("route:") === 0) {
        result.kind = "route";
        var routePath = target.slice("route:".length);
        if (typeof opts.onRoute === "function") {
          opts.onRoute(routePath, row, sourceEvent);
          result.delivered = true;
        } else if (typeof window !== "undefined" && window.history && typeof window.history.pushState === "function") {
          try {
            window.history.pushState({ csgShortcutAction: row.actionId }, "", routePath);
            if (typeof window.dispatchEvent === "function" && typeof PopStateEvent === "function") {
              window.dispatchEvent(new PopStateEvent("popstate"));
            }
            result.delivered = true;
          } catch (_err) {
            result.delivered = false;
          }
        }
        if ((row.actionId === "settings.open" || row.actionId === "settings.search" || routePath.indexOf("/settings") === 0) &&
            typeof window !== "undefined" && typeof window.dispatchEvent === "function" && typeof CustomEvent === "function") {
          window.dispatchEvent(new CustomEvent("csg:open-settings", {
            detail: { actionId: row.actionId, route: routePath, search: row.actionId === "settings.search" }
          }));
          result.delivered = true;
        }
      } else if (target.indexOf("ipc:") === 0) {
        result.kind = "ipc";
        var channel = target.slice("ipc:".length);
        if (channel === "menu:hub-zoom-in") {
          result.zoom = applyHubZoomAction("in");
          result.delivered = true;
        } else if (channel === "menu:hub-zoom-out") {
          result.zoom = applyHubZoomAction("out");
          result.delivered = true;
        } else if (channel === "menu:hub-reset-zoom") {
          result.zoom = applyHubZoomAction("reset");
          result.delivered = true;
        }
        if (typeof opts.onIpc === "function") {
          opts.onIpc(channel, row, sourceEvent);
          result.delivered = true;
        } else if (typeof window !== "undefined") {
          if (window.CSGIpcBridge && typeof window.CSGIpcBridge.invoke === "function") {
            window.CSGIpcBridge.invoke(channel, { actionId: row.actionId });
            result.delivered = true;
          }
        }
      } else if (target.indexOf("palette:") === 0) {
        result.kind = "palette";
        var prefix = target.slice("palette:".length);
        if (typeof opts.onPalette === "function") {
          opts.onPalette(prefix, row, sourceEvent);
          result.delivered = true;
        }
        if (typeof window !== "undefined" && typeof window.dispatchEvent === "function" && typeof CustomEvent === "function") {
          var modeName = prefix === ">" || prefix === "commands:" ? "Commands"
            : prefix === "conversations:" ? "Conversations"
            : prefix === "files:" ? "Files"
            : prefix === "projects:" ? "Projects"
            : prefix === "search:" ? "Code Search"
            : prefix === "settings:" ? "Settings" : "Commands";
          window.dispatchEvent(new CustomEvent("csg:open-command-palette", {
            detail: { actionId: row.actionId, prefix: prefix, mode: modeName }
          }));
          result.delivered = true;
        }
      } else if (target.indexOf("overlay:") === 0) {
        result.kind = "overlay";
        var overlayName = target.slice("overlay:".length);
        if (typeof opts.onOverlay === "function") {
          opts.onOverlay(overlayName, row, sourceEvent);
          result.delivered = true;
        }
        if (typeof window !== "undefined" && typeof window.dispatchEvent === "function" && typeof CustomEvent === "function") {
          window.dispatchEvent(new CustomEvent("csg:open-shortcuts-overlay", {
            detail: { actionId: row.actionId, overlay: overlayName }
          }));
          result.delivered = true;
        }
      } else {
        result.kind = "action";
        var sidebarIdx = SIDEBAR_SELECT_ACTIONS.indexOf(row.actionId);
        if (sidebarIdx !== -1) {
          result.sidebarItem = selectSidebarItemByDigit(sidebarIdx + 1, sourceEvent);
          result.delivered = true;
        }
        if (row.actionId === "openNewConversation") {
          if (typeof window !== "undefined" && typeof window.dispatchEvent === "function" && typeof CustomEvent === "function") {
            window.dispatchEvent(new CustomEvent("csg:new-conversation", { detail: { action: row.actionId, source: "shortcut" } }));
            result.delivered = true;
          }
        }
        if (row.actionId === "toggleBottomPane" || row.actionId === "openNewTerminalTab" || row.actionId === "createSplitTerminal") {
          if (typeof window !== "undefined" && typeof window.dispatchEvent === "function" && typeof CustomEvent === "function") {
            window.dispatchEvent(new CustomEvent("csg:toggle-terminal-pane", { detail: { action: row.actionId } }));
            result.delivered = true;
          }
        }
        if (typeof opts.onAction === "function") {
          opts.onAction(row.actionId, row, sourceEvent);
          result.delivered = true;
        }
      }

      if (typeof opts.onDispatch === "function") {
        opts.onDispatch(result, row, sourceEvent);
        result.delivered = true;
      }

      if (typeof window !== "undefined" && typeof window.dispatchEvent === "function" && typeof CustomEvent === "function") {
        var shortcutCombo = isMacOS ? (row.macCombo || row.winCombo || "") : (row.winCombo || row.macCombo || "");
        window.dispatchEvent(new CustomEvent("csg:shortcut", {
          detail: { actionId: row.actionId, shortcut: shortcutCombo, target: target, scope: row.scope }
        }));
        window.dispatchEvent(new CustomEvent("csg:shortcut-dispatch", { detail: result }));
        result.delivered = true;
      }

      firedById[row.id] = (firedById[row.id] || 0) + 1;
      totalDispatches++;
      if (opts.recordLog) {
        dispatchLog.push(result);
      }
      return result;
    }

    function matchAll(ev, matchOpts) {
      var mOpts = matchOpts || {};
      var activeScope = mOpts.scope || getActiveScope(ev);
      var effective = {
        isMacOS: typeof mOpts.isMacOS === "boolean" ? mOpts.isMacOS : isMacOS,
        bindWebDisabled: typeof mOpts.bindWebDisabled === "boolean" ? mOpts.bindWebDisabled : bindWebDisabled,
        isHold: Boolean(mOpts.isHold)
      };
      var hits = [];
      for (var i = 0; i < rows.length; i++) {
        var r = rows[i];
        if (!bindingMatchesEvent(r, ev, effective)) continue;
        var rank = scopeRank(r.scope, activeScope);
        if (rank === 0) continue;
        hits.push({ row: r, rank: rank });
      }
      hits.sort(function (a, b) { return b.rank - a.rank; });
      return hits.map(function (h) { return h.row; });
    }

    function matchEvent(ev, matchOpts) {
      var hits = matchAll(ev, matchOpts);
      return hits.length > 0 ? hits[0] : null;
    }

    function isBrowserReservedKey(ev) {
      if (!ev) return false;
      if (typeof window !== "undefined" && window.electron) return false;
      var k = normalizeEventKey(ev.key);
      var c = ev.code || "";
      var mod = Boolean(ev.ctrlKey || ev.metaKey);
      /* Never block browser reload (Ctrl/Cmd+R, Ctrl/Cmd+Shift+R, F5, Ctrl/Shift+F5) or DevTools (F12, Ctrl/Cmd+Shift+I/J) in web mode */
      if (k === "f5" || c === "F5" || k === "f12" || c === "F12") return true;
      if (mod && !ev.altKey && (k === "r" || c === "KeyR")) return true;
      if (mod && ev.shiftKey && !ev.altKey && (k === "i" || c === "KeyI" || k === "j" || c === "KeyJ")) return true;
      return false;
    }

    function dispatchEvent(ev, matchOpts) {
      if (isBrowserReservedKey(ev)) return null;
      var hit = matchEvent(ev, matchOpts);
      if (!hit) return null;
      if (ev && typeof ev.preventDefault === "function") ev.preventDefault();
      if (ev && typeof ev.stopImmediatePropagation === "function") ev.stopImmediatePropagation();
      return dispatchTarget(hit, ev);
    }

    function dispatchAction(actionId, sourceEvent) {
      for (var i = 0; i < rows.length; i++) {
        if (rows[i].actionId === actionId) {
          return dispatchTarget(rows[i], sourceEvent || null);
        }
      }
      return null;
    }

    function dispatchRowById(id, sourceEvent) {
      for (var i = 0; i < rows.length; i++) {
        if (rows[i].id === id) {
          return dispatchTarget(rows[i], sourceEvent || null);
        }
      }
      return null;
    }

    function install(targetWindow) {
      var win = targetWindow || (typeof window !== "undefined" ? window : null);
      if (!win || typeof win.addEventListener !== "function") {
        return function noop() {};
      }
      var onKeyDown = function (ev) {
        if (ev && ev.defaultPrevented) {
          return;
        }
        if (isBrowserReservedKey(ev)) {
          return;
        }
        dispatchEvent(ev);
      };
      var onKeyUp = function (ev) {
        if (ev && ev.defaultPrevented) {
          return;
        }
        dispatchEvent(ev, { isHold: true });
      };
      /* Bubble phase on window lets document capture-phase listeners (e.g. shell_hydrate.js Ctrl+,) run first */
      win.addEventListener("keydown", onKeyDown, false);
      win.addEventListener("keyup", onKeyUp, false);
      return function uninstall() {
        win.removeEventListener("keydown", onKeyDown, false);
        win.removeEventListener("keyup", onKeyUp, false);
      };
    }

    function getStats() {
      return {
        surfaceId: SURFACE_ID,
        eventRange: [EVENT_BASE, EVENT_MAX],
        totalRows: rows.length,
        uniqueRowsFired: Object.keys(firedById).length,
        totalDispatches: totalDispatches,
        dispatchLog: dispatchLog
      };
    }

    return {
      surfaceId: SURFACE_ID,
      eventRange: [EVENT_BASE, EVENT_MAX],
      rows: rows,
      matchAll: matchAll,
      matchEvent: matchEvent,
      dispatchEvent: dispatchEvent,
      dispatchAction: dispatchAction,
      dispatchRowById: dispatchRowById,
      install: install,
      getStats: getStats
    };
  }

  var exported = {
    SURFACE_ID: SURFACE_ID,
    EVENT_BASE: EVENT_BASE,
    EVENT_MAX: EVENT_MAX,
    SIDEBAR_SELECT_ACTIONS: SIDEBAR_SELECT_ACTIONS,
    collectTabs: collectTabs,
    collectSidebarRows: collectSidebarRows,
    switchTabByDigit: switchTabByDigit,
    selectSidebarItemByDigit: selectSidebarItemByDigit,
    MOD_NONE: MOD_NONE,
    MOD_CTRL: MOD_CTRL,
    MOD_ALT: MOD_ALT,
    MOD_SHIFT: MOD_SHIFT,
    MOD_META: MOD_META,
    ZOOM_STEP: ZOOM_STEP,
    ZOOM_MIN: ZOOM_MIN,
    ZOOM_MAX: ZOOM_MAX,
    ZOOM_STORAGE_KEY: ZOOM_STORAGE_KEY,
    readStoredZoomLevel: readStoredZoomLevel,
    applyHubZoomAction: applyHubZoomAction,
    detectActiveDomScope: detectActiveDomScope,
    createShortcutRuntime: createShortcutRuntime
  };

  /* Auto-install in browser environments when not already installed by the host shell */
  if (typeof window !== "undefined" && typeof document !== "undefined" && !window.__csgShortcutRuntimeAutoInstalled) {
    window.__csgShortcutRuntimeAutoInstalled = true;
    var autoBoot = function () {
      if (window.__csgShortcutRuntimeInstance) return;
      var activeRt = createShortcutRuntime([], { bindWebDisabled: true, getActiveScope: detectActiveDomScope });
      var activeUninstall = activeRt.install(window);
      window.__csgShortcutRuntimeInstance = activeRt;
      if (typeof fetch === "function") {
        fetch("/ui/ports/shortcut-runtime/shortcut_registry.json", { credentials: "same-origin" })
          .then(function (resp) { return resp && resp.ok ? resp.json() : null; })
          .then(function (reg) {
            if (!reg || !Array.isArray(reg.rows)) return;
            if (typeof activeUninstall === "function") activeUninstall();
            var hydrated = createShortcutRuntime(reg, { bindWebDisabled: true, getActiveScope: detectActiveDomScope });
            hydrated.install(window);
            window.__csgShortcutRuntimeInstance = hydrated;
          })
          .catch(function () {});
      }
    };
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", autoBoot, { once: true });
    } else {
      autoBoot();
    }
  }

  return exported;
});
