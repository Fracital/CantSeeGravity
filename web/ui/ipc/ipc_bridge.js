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
  if (btnStorageRefresh && kvList && quotaBadge) {
    btnStorageRefresh.addEventListener("click", function () {
      window.nativeStorage.getItems().then(function (items) {
        var keys = Object.keys(items);
        var bytes = JSON.stringify(items).length;
        quotaBadge.textContent = "app_storage.json \u00b7 " + bytes + " B (" + keys.length + " keys)";
      });
    });
  }
})();
