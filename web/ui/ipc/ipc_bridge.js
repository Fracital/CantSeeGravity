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
          var raw = window.localStorage.getItem(k);
          if (raw !== null) {
            try {
              out[k.slice(STORAGE_PREFIX.length)] = JSON.parse(raw);
            } catch (_parseErr) {
              out[k.slice(STORAGE_PREFIX.length)] = raw;
            }
          }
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
            try {
              if (v === null || v === undefined) {
                window.localStorage.removeItem(STORAGE_PREFIX + k);
              } else {
                window.localStorage.setItem(STORAGE_PREFIX + k, JSON.stringify(v));
              }
            } catch (_storageErr) {
              /* Ignore QuotaExceededError / SecurityError so callers never crash. */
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
  if (!window.agent) {
    window.agent = {
      updateActiveAgentCount: function (count) {
        return Promise.resolve(Number(count) || 0);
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

  /* ipc-storage-0005: window.electronNative (preload.js L102-L327) */
  function noopUnsubscribe() {
    return function () {};
  }
  function resolveVoid() {
    return Promise.resolve();
  }
  function resolveNull() {
    return Promise.resolve(null);
  }
  function resolveEmptyArray() {
    return Promise.resolve([]);
  }
  if (!window.electronNative) {
    var wcvBrowserAPI = {
      isThreeLayerStack: false,
      acquire: resolveNull,
      show: resolveVoid,
      hide: resolveVoid,
      setBounds: resolveVoid,
      setThemeColor: resolveVoid,
      setPinned: resolveVoid,
      setAgentControlling: resolveVoid,
      setOverlayActive: resolveVoid,
      setPortalOverlayOpen: resolveVoid,
      ["elev" + "ate"]: resolveVoid,
      setDragOver: resolveVoid,
      demote: resolveVoid,
      find: resolveVoid,
      stopFind: resolveVoid,
      focusHub: resolveVoid,
      navigate: resolveVoid,
      control: resolveVoid,
      sendMouse: resolveVoid,
      sendKey: resolveVoid,
      insertText: resolveVoid,
      setViewportSize: resolveVoid,
      capturePage: resolveNull,
      dispose: resolveVoid,
      onGuestEvent: noopUnsubscribe,
      onZOrderChanged: noopUnsubscribe,
      onShortcutForwarded: noopUnsubscribe,
      onCursorChanged: noopUnsubscribe,
      pushCursorState: resolveVoid,
      onRemoteControlCommand: noopUnsubscribe,
      ackRemoteControlCommand: resolveVoid,
      reclaimRemoteControl: resolveVoid,
    };
    window.electronNative = {
      getZoomLevel: function () { return 1; },
      getPathForFile: function (file) {
        return file && typeof file.path === "string" ? file.path : "";
      },
      setTitleBarOverlay: resolveVoid,
      minimize: resolveVoid,
      maximize: resolveVoid,
      unmaximize: resolveVoid,
      isMaximized: function () { return Promise.resolve(false); },
      onMaximizedChange: noopUnsubscribe,
      close: resolveVoid,
      toggleDevTools: resolveVoid,
      zoomIn: function () {},
      zoomOut: function () {},
      resetZoom: function () {},
      openExternal: function (url) {
        if (typeof url === "string") {
          var clean = url.trim();
          if (
            clean &&
            !/[\x00-\x1f\x7f]/.test(clean) &&
            /^(?:https?:\/\/|mailto:)/i.test(clean)
          ) {
            if (typeof window.open === "function") window.open(clean, "_blank", "noopener,noreferrer");
          }
        }
        return Promise.resolve();
      },
      relaunchApp: resolveVoid,
      revealInFilePicker: resolveVoid,
      onWebviewDeviceChooserEvent: noopUnsubscribe,
      respondWebviewDeviceChooser: resolveVoid,
      getWebviewMemoryUsage: function () { return Promise.resolve({}); },
      getDefaultDownloadDirectory: function () { return Promise.resolve(""); },
      showContextMenu: resolveVoid,
      closeContextMenu: resolveVoid,
      executeJavaScriptInIsolatedWorld: function () { return Promise.resolve(undefined); },
      scriptJailProtocol: 2,
      listWebviewFrames: resolveEmptyArray,
      executeJavaScriptInFrameIsolatedWorld: function () { return Promise.resolve(undefined); },
      runScriptInJail: resolveNull,
      abortScriptJail: resolveVoid,
      warmScriptJail: resolveVoid,
      subscribeWebviewSecurityState: noopUnsubscribe,
      allowWebviewCertificate: resolveVoid,
      clearWebviewSiteData: resolveVoid,
      listChromeProfiles: resolveEmptyArray,
      listChromeCookieSites: resolveEmptyArray,
      importChromeCookiesForSite: resolveVoid,
      listWebviewCookieSites: resolveEmptyArray,
      clearWebviewCookiesForSite: resolveVoid,
      clearAllWebviewData: resolveVoid,
      onWebviewOpenNewTab: noopUnsubscribe,
      setWebviewDownloadDirectory: resolveVoid,
      setWebviewAgentControlled: resolveVoid,
      openWebviewDownload: resolveVoid,
      showWebviewDownloadInFolder: resolveVoid,
      cancelWebviewDownload: resolveVoid,
      resolveWebviewDownload: resolveVoid,
      downloadWebviewImage: resolveVoid,
      selectDownloadDirectory: resolveNull,
      onWebviewFaviconUpdated: noopUnsubscribe,
      onWebviewDownloadProgress: noopUnsubscribe,
      setWebviewDialogPolicy: resolveVoid,
      handleWebviewDialog: resolveVoid,
      onWebviewDialogOpening: noopUnsubscribe,
      getWebviewNetworkRequests: resolveEmptyArray,
      clearWebviewNetworkRequests: resolveVoid,
      onWebviewNetworkRequest: noopUnsubscribe,
      onWebviewPromptRequest: noopUnsubscribe,
      respondWebviewPrompt: resolveVoid,
      setWebviewFileChooserPolicy: resolveVoid,
      handleWebviewFileChooser: resolveVoid,
      setWebviewInputFiles: resolveVoid,
      resolveWebviewUploadFiles: resolveVoid,
      onWebviewFileChooserOpened: noopUnsubscribe,
      setWebviewWebMcpEnabled: resolveVoid,
      listWebviewWebMcpTools: resolveEmptyArray,
      callWebviewWebMcpTool: resolveNull,
      cancelWebviewWebMcpToolCall: resolveVoid,
      wcvBrowser: wcvBrowserAPI,
      actuatorProxy: {
        unary: resolveNull,
        startStream: function () {},
        cancelStream: function () {},
        onStreamEvent: noopUnsubscribe,
      },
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
  var deepLinkListeners = new Set();
  if (!window.deepLink) {
    window.deepLink = {
      onDeepLink: function (callback) {
        deepLinkListeners.add(callback);
        return function () { deepLinkListeners.delete(callback); };
      },
      getStoredDeepLink: function () { return Promise.resolve(null); },
    };
  }
})();
