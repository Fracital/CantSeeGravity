/*
 * Browser/WASM preview shim for Antigravity preload IPC globals.
 * Mirrors the exact contextBridge.exposeInMainWorld contracts in
 * parity/reverse/asar/dist/preload.js (ipc-storage-0001..0009).
 *
 * Zero dependencies, zero idle timers.
 */
(function () {
  "use strict";

  var STORAGE_PREFIX = "csg.nativeStorage.";
  var storageListeners = new Set();
  var notificationClickListeners = new Set();

  function readAllLocalStorage() {
    var out = {};
    try {
      for (var i = 0; i < window.localStorage.length; i++) {
        var k = window.localStorage.key(i);
        if (k && k.indexOf(STORAGE_PREFIX) === 0) {
          out[k.slice(STORAGE_PREFIX.length)] = window.localStorage.getItem(k);
        }
      }
    } catch (_e) {}
    return out;
  }

  /* ipc-storage-0001: window.nativeNotifications (preload.js L33-L45, L1965) */
  if (!window.nativeNotifications) {
    window.nativeNotifications = {
      send: function (options) {
        if (typeof Notification === "function" && Notification.permission === "granted") {
          var n = new Notification(options && options.title ? options.title : "Antigravity", {
            body: options && options.body ? options.body : "",
            silent: Boolean(options && options.silent),
          });
          n.onclick = function () {
            if (options && options.payload !== undefined) {
              notificationClickListeners.forEach(function (cb) { cb(options.payload); });
            }
          };
        }
        return Promise.resolve();
      },
      openSystemPreferences: function () {
        return Promise.resolve();
      },
      onClicked: function (callback) {
        notificationClickListeners.add(callback);
        return function () { notificationClickListeners.delete(callback); };
      },
    };
  }

  /* ipc-storage-0002: window.nativeStorage (preload.js L46-L56, L1966) */
  if (!window.nativeStorage) {
    window.nativeStorage = {
      getItems: function () {
        return Promise.resolve(readAllLocalStorage());
      },
      updateItems: function (changes) {
        if (changes && typeof changes === "object") {
          Object.keys(changes).forEach(function (k) {
            var v = changes[k];
            if (v === null || v === undefined) {
              window.localStorage.removeItem(STORAGE_PREFIX + k);
            } else {
              window.localStorage.setItem(STORAGE_PREFIX + k, String(v));
            }
          });
          storageListeners.forEach(function (cb) { cb(changes); });
        }
        return Promise.resolve();
      },
      onChanged: function (callback) {
        storageListeners.add(callback);
        return function () { storageListeners.delete(callback); };
      },
    };
  }

  /* ipc-storage-0006: window.desktopMic (preload.js L350-L354, L1997/L2015) */
  if (!window.desktopMic) {
    window.desktopMic = {
      getAccessStatus: function () {
        if (navigator.permissions && typeof navigator.permissions.query === "function") {
          return navigator.permissions.query({ name: "microphone" }).then(
            function (res) { return res.state === "prompt" ? "not-determined" : res.state; },
            function () { return "unknown"; }
          );
        }
        return Promise.resolve("unknown");
      },
      requestAccess: function () {
        if (navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === "function") {
          return navigator.mediaDevices.getUserMedia({ audio: true }).then(
            function (stream) {
              stream.getTracks().forEach(function (t) { t.stop(); });
              return "granted";
            },
            function () { return "denied"; }
          );
        }
        return Promise.resolve("unknown");
      },
      openSystemPreferences: function () {
        return Promise.resolve();
      },
    };
  }

  /* ipc-storage-0003: window.agent (preload.js L77-L79, L1967) */
  var activeAgentCount = 0;
  if (!window.agent) {
    window.agent = {
      updateActiveAgentCount: function (count) {
        activeAgentCount = Number(count) || 0;
        return Promise.resolve(activeAgentCount);
      },
      getActiveAgentCount: function () {
        return activeAgentCount;
      },
    };
  }

  /* ipc-storage-0004: window.extensions (preload.js L62-L64, L1971) */
  var extensionAuthorities = {};
  if (!window.extensions) {
    window.extensions = {
      sendAuthorities: function (authoritiesMap) {
        extensionAuthorities = authoritiesMap && typeof authoritiesMap === "object"
          ? Object.assign({}, authoritiesMap)
          : {};
        return Promise.resolve();
      },
    };
  }

  /* ipc-storage-0005: window.electronNative (preload.js L152-L328) */
  if (!window.electronNative) {
    window.electronNative = {
      getZoomLevel: function () { return 1; },
      openExternal: function (url) {
        if (typeof url === "string" && /^https?:\/\//i.test(url)) {
          if (typeof window.open === "function") window.open(url, "_blank", "noopener,noreferrer");
        }
        return Promise.resolve();
      },
      revealInFilePicker: function () { return Promise.resolve(); },
      minimize: function () { return Promise.resolve(); },
      maximize: function () { return Promise.resolve(); },
      unmaximize: function () { return Promise.resolve(); },
      isMaximized: function () { return Promise.resolve(false); },
      close: function () { return Promise.resolve(); },
      zoomIn: function () {},
      zoomOut: function () {},
      resetZoom: function () {},
      onMaximizedChange: function () { return function () {}; },
    };
  }

  /* ipc-storage-0007: window.dialog (preload.js L29-L32, L2009) */
  if (!window.dialog) {
    window.dialog = {
      showOpenDialog: function () { return Promise.resolve(null); },
      showOpenMultipleFolderDialog: function () { return Promise.resolve([]); },
    };
  }

  /* ipc-storage-0008: window.logs (preload.js L59-L61, L2010) */
  var logBuffer = ["[csg-ipc] web preload bridge initialized"];
  if (!window.logs) {
    window.logs = {
      getElectronLogs: function () { return Promise.resolve(logBuffer.join("\n")); },
    };
  }

  /* ipc-storage-0009: window.deepLink (preload.js L65-L76, L2011) */
  var storedDeepLink = null;
  var deepLinkListeners = new Set();
  if (!window.deepLink) {
    window.deepLink = {
      onDeepLink: function (callback) {
        deepLinkListeners.add(callback);
        return function () { deepLinkListeners.delete(callback); };
      },
      getStoredDeepLink: function () { return Promise.resolve(storedDeepLink); },
      _deliver: function (url) {
        storedDeepLink = url;
        deepLinkListeners.forEach(function (cb) { cb(url); });
      },
    };
  }

  /* Wire preview controls when loaded as standalone HTML */
  var viewport = document.getElementById("toast-viewport");
  if (viewport) {
    viewport.addEventListener("mouseenter", function () {
      viewport.querySelectorAll(".toast-root").forEach(function (el) {
        el.setAttribute("data-expanded", "");
        var c = el.querySelector(".toast-content");
        if (c) c.setAttribute("data-expanded", "");
      });
    });
    viewport.addEventListener("mouseleave", function () {
      viewport.querySelectorAll(".toast-root").forEach(function (el) {
        el.removeAttribute("data-expanded");
        var c = el.querySelector(".toast-content");
        if (c) c.removeAttribute("data-expanded");
      });
    });
    viewport.addEventListener("click", function (ev) {
      var target = ev.target;
      if (!target || typeof target.closest !== "function") return;
      var dismiss = target.closest('[data-testid="toast-notification-dismiss"]');
      if (dismiss) {
        var root = dismiss.closest(".toast-root");
        if (root) root.setAttribute("data-ending-style", "");
        return;
      }
      var action = target.closest('[data-testid="toast-notification-action"]');
      if (action) {
        window.nativeNotifications.send({ title: "Opened", body: "ipc.toast.action" });
        return;
      }
      var action2 = target.closest('[data-testid="toast-notification-secondary-action"]');
      if (action2) {
        window.nativeNotifications.send({ title: "View Diff", body: "ipc.toast.secondary_action" });
        return;
      }
      var permAllow = target.closest('[data-testid="toast-permission-allow"]');
      if (permAllow) {
        var permRoot = permAllow.closest(".toast-root");
        if (permRoot) permRoot.setAttribute("data-ending-style", "");
        window.desktopMic.requestAccess();
        return;
      }
      var permDeny = target.closest('[data-testid="toast-permission-deny"]');
      if (permDeny) {
        var denyRoot = permDeny.closest(".toast-root");
        if (denyRoot) denyRoot.setAttribute("data-ending-style", "");
      }
    });
  }

  var btnToastDemo = document.getElementById("btn-toast-demo");
  if (btnToastDemo) {
    btnToastDemo.addEventListener("click", function () {
      window.nativeNotifications.send({
        title: "Agent finished running checks",
        body: "All parity checks completed with 0 errors.",
        silent: false,
      });
    });
  }

  var btnMicReq = document.getElementById("btn-mic-request");
  var micBadge = document.getElementById("mic-status-badge");
  if (btnMicReq && micBadge) {
    btnMicReq.addEventListener("click", function () {
      window.desktopMic.requestAccess().then(function (status) {
        micBadge.textContent = status;
        micBadge.className = "ipc-badge ipc-badge--" + (status === "granted" ? "granted" : status === "denied" ? "denied" : "unknown");
      });
    });
  }

  var btnMicPrefs = document.getElementById("btn-mic-prefs");
  if (btnMicPrefs) {
    btnMicPrefs.addEventListener("click", function () {
      window.desktopMic.openSystemPreferences();
    });
  }

  var btnNotifPrefs = document.getElementById("btn-notif-prefs");
  if (btnNotifPrefs) {
    btnNotifPrefs.addEventListener("click", function () {
      window.nativeNotifications.openSystemPreferences();
    });
  }

  var btnStorageRefresh = document.getElementById("btn-storage-refresh");
  var kvList = document.getElementById("storage-kv-list");
  var quotaBadge = document.getElementById("storage-quota-badge");
  function renderStorageRows(items) {
    if (!kvList || !quotaBadge) return;
    var keys = Object.keys(items).sort();
    var bytes = JSON.stringify(items).length;
    quotaBadge.textContent = "app_storage.json \u00b7 " + bytes + " B (" + keys.length + " keys)";
    if (keys.length === 0) return;
    kvList.innerHTML = keys.map(function (k) {
      return '<div class="ipc-kv-row"><span class="ipc-kv-key">' +
        String(k).replace(/&/g, "&amp;").replace(/</g, "&lt;") +
        '</span><span class="ipc-kv-val">' +
        String(items[k]).replace(/&/g, "&amp;").replace(/</g, "&lt;") +
        '</span></div>';
    }).join("");
  }
  if (btnStorageRefresh && kvList && quotaBadge) {
    btnStorageRefresh.addEventListener("click", function () {
      window.nativeStorage.getItems().then(renderStorageRows);
    });
  }

  /* Side-pane geometry & scroll persistence helper backed by window.nativeStorage */
  var PANE_STATE_KEY = "csg.sidePane.state";
  function readPaneState() {
    return window.nativeStorage.getItems().then(function (items) {
      try {
        var raw = items[PANE_STATE_KEY];
        var parsed = raw ? JSON.parse(raw) : null;
        if (parsed && typeof parsed === "object") return parsed;
      } catch (_e) {}
      return { open: false, width: 628.8, scrollTop: 0, tabScrollLeft: 0, activeTab: "ipc" };
    });
  }
  function savePaneState(partial) {
    return readPaneState().then(function (cur) {
      var next = Object.assign({}, cur, partial);
      if (typeof next.width === "number") {
        next.width = Math.max(280, Math.min(960, next.width));
      }
      var patch = {};
      patch[PANE_STATE_KEY] = JSON.stringify(next);
      return window.nativeStorage.updateItems(patch).then(function () { return next; });
    });
  }

  window.CsgIpcBridge = {
    readPaneState: readPaneState,
    savePaneState: savePaneState,
    openPane: function () { return savePaneState({ open: true }); },
    closePane: function () { return savePaneState({ open: false }); },
    resizePane: function (width) { return savePaneState({ width: Number(width) }); },
    setScroll: function (scrollTop, tabScrollLeft) {
      return savePaneState({
        scrollTop: Math.max(0, Number(scrollTop) || 0),
        tabScrollLeft: Math.max(0, Number(tabScrollLeft) || 0),
      });
    },
    selectTab: function (tabId) { return savePaneState({ activeTab: String(tabId || "ipc") }); },
  };
})();
