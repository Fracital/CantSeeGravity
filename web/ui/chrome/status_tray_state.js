/*
 * Status tray snapshot and restore controller.
 *
 * Preserves active conversation ID, route/view, open Settings/Plugins/MCP/
 * Automations tab, sidebar/aux panel states, open menu/popover ID, and exact
 * pixel scrollTop values across tray hide/show cycles and background reloads.
 * Renders no visible DOM chrome.
 */
(function (root) {
  "use strict";

  if (!root || root.csgStatusTray) {
    return;
  }

  var STORAGE_KEY = "csg.status_tray.snapshot.v1";
  var KNOWN_VIEWS = ["home", "chat", "settings", "plugins", "mcp", "automations"];

  var memorySnapshot = null;
  var hiddenFlag = false;

  function safeDoc() {
    return typeof root.document !== "undefined" ? root.document : null;
  }

  function safeSessionStorage() {
    try {
      return root.sessionStorage || null;
    } catch (_) {
      return null;
    }
  }

  function cloneValue(val) {
    if (val === null || val === undefined) {
      return val;
    }
    try {
      return JSON.parse(JSON.stringify(val));
    } catch (_) {
      return val;
    }
  }

  function readPersistedSnapshot() {
    var store = safeSessionStorage();
    if (!store) {
      return null;
    }
    try {
      var raw = store.getItem(STORAGE_KEY);
      if (!raw) {
        return null;
      }
      var parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : null;
    } catch (_) {
      return null;
    }
  }

  function writePersistedSnapshot(snap) {
    var store = safeSessionStorage();
    if (!store) {
      return;
    }
    try {
      store.setItem(STORAGE_KEY, JSON.stringify(snap));
    } catch (_) {}
  }

  function isElementVisible(el) {
    if (!el) {
      return false;
    }
    if (el.hidden === true) {
      return false;
    }
    if (typeof el.getAttribute === "function") {
      if (el.getAttribute("aria-hidden") === "true") {
        return false;
      }
      if (el.getAttribute("data-open") === "false") {
        return false;
      }
    }
    if (el.style && (el.style.display === "none" || el.style.visibility === "hidden")) {
      return false;
    }
    return true;
  }

  function detectView(doc) {
    if (!doc) {
      return "home";
    }
    var docEl = doc.documentElement;
    if (docEl && typeof docEl.getAttribute === "function") {
      var attrView = String(
        docEl.getAttribute("data-csg-route") ||
          docEl.getAttribute("data-csg-view") ||
          docEl.getAttribute("data-view") ||
          ""
      )
        .trim()
        .toLowerCase();
      if (KNOWN_VIEWS.indexOf(attrView) !== -1) {
        return attrView;
      }
    }

    var loc = root.location;
    if (loc && typeof loc.pathname === "string") {
      var p = loc.pathname.toLowerCase();
      if (p.indexOf("/settings") !== -1) return "settings";
      if (p.indexOf("/plugins") !== -1) return "plugins";
      if (p.indexOf("/mcp") !== -1) return "mcp";
      if (p.indexOf("/automations") !== -1) return "automations";
      if (p.indexOf("/chat") !== -1 || p.indexOf("/c/") !== -1) return "chat";
    }

    var settingsSlot = doc.getElementById("csg-slot-settings");
    if (settingsSlot && isElementVisible(settingsSlot)) {
      var settingsView = String(
        (settingsSlot.getAttribute && settingsSlot.getAttribute("data-csg-view")) || ""
      ).toLowerCase();
      if (KNOWN_VIEWS.indexOf(settingsView) !== -1) {
        return settingsView;
      }
      if (settingsSlot.children && settingsSlot.children.length > 0) {
        return "settings";
      }
    }

    var chatSlot = doc.getElementById("csg-slot-chat");
    if (chatSlot && isElementVisible(chatSlot) && !(chatSlot.classList && chatSlot.classList.contains("hidden"))) {
      return "chat";
    }

    return "home";
  }

  function detectConversationId(doc) {
    if (!doc) {
      return "";
    }
    var chatSlot = doc.getElementById("csg-slot-chat");
    if (chatSlot && typeof chatSlot.getAttribute === "function") {
      var cid = String(
        chatSlot.getAttribute("data-conversation-id") ||
          chatSlot.getAttribute("data-conv-id") ||
          ""
      ).trim();
      if (cid) {
        return cid;
      }
    }
    if (typeof doc.querySelector === "function") {
      var activeTab = doc.querySelector(
        '#agy-browser-tabstrip .agy-tab[aria-selected="true"], #agy-browser-tabstrip .agy-tab.active'
      );
      if (activeTab && typeof activeTab.getAttribute === "function") {
        var tabCid = String(activeTab.getAttribute("data-conversation-id") || "").trim();
        if (tabCid) {
          return tabCid;
        }
      }
    }
    return "";
  }

  function detectActiveTab(doc) {
    if (!doc || typeof doc.querySelector !== "function") {
      return "";
    }
    var selectors = [
      '#csg-slot-settings [data-settings-tab][aria-selected="true"]',
      '#csg-slot-settings [data-settings-tab].active',
      '#csg-slot-settings [data-tab][aria-selected="true"]',
      '#csg-slot-settings [data-tab].active',
      '[data-csg-active-tab][aria-selected="true"]',
      '[role="tab"][aria-selected="true"][data-settings-tab]',
      '[role="tab"][aria-selected="true"][data-tab]'
    ];
    for (var i = 0; i < selectors.length; i += 1) {
      var el = doc.querySelector(selectors[i]);
      if (el && typeof el.getAttribute === "function") {
        var id = String(
          el.getAttribute("data-settings-tab") ||
            el.getAttribute("data-tab") ||
            el.getAttribute("data-csg-active-tab") ||
            el.id ||
            ""
        ).trim();
        if (id) {
          return id;
        }
      }
    }
    return "";
  }

  function detectOpenMenuId(doc) {
    if (!doc || typeof doc.querySelectorAll !== "function") {
      return "";
    }
    var nodes = doc.querySelectorAll(
      '[role="menu"], [role="dialog"], [data-popover-id], [data-csg-menu], #agy-account-menu, #ssh-machine-switcher-menu'
    );
    for (var i = 0; i < nodes.length; i += 1) {
      var el = nodes[i];
      if (!el || !el.id) {
        continue;
      }
      if (isElementVisible(el)) {
        return String(el.id);
      }
    }
    return "";
  }

  function detectSidebarOpen(doc) {
    if (!doc) {
      return true;
    }
    var docEl = doc.documentElement;
    if (docEl && typeof docEl.getAttribute === "function") {
      var collapsed = docEl.getAttribute("data-sidebar-collapsed");
      if (collapsed === "true" || collapsed === "1") {
        return false;
      }
    }
    var toggle = doc.getElementById("sidebar-toggle");
    if (toggle && typeof toggle.getAttribute === "function") {
      var exp = toggle.getAttribute("aria-expanded");
      if (exp === "false") {
        return false;
      }
    }
    return true;
  }

  function detectAuxState(doc) {
    var result = { open: false, tabId: "" };
    if (!doc) {
      return result;
    }
    var toggle = doc.getElementById("toggle-aux-sidebar");
    if (toggle && typeof toggle.getAttribute === "function") {
      result.open = toggle.getAttribute("aria-expanded") === "true";
    }
    var wrap = doc.getElementById("aux-side-panel-wrap");
    if (wrap && typeof wrap.getAttribute === "function") {
      var wrapOpen = wrap.getAttribute("data-open");
      if (wrapOpen === "true" || wrapOpen === "1") {
        result.open = true;
      } else if (wrapOpen === "false" || wrapOpen === "0") {
        result.open = false;
      }
    }
    var strip = doc.getElementById("side-panel-strip");
    if (strip && typeof strip.getAttribute === "function") {
      result.tabId = String(strip.getAttribute("data-active-tab-id") || "").trim();
    }
    return result;
  }

  function getScrollTopOf(el) {
    if (!el || typeof el.scrollTop !== "number" || !isFinite(el.scrollTop)) {
      return 0;
    }
    return el.scrollTop < 0 ? 0 : el.scrollTop;
  }

  function captureScrollMap(doc) {
    var map = {
      chat: 0,
      sidebar: 0,
      aux: 0,
      page: 0,
      containers: {}
    };
    if (!doc) {
      return map;
    }

    var chatEl = doc.getElementById("csg-slot-chat");
    var sidebarEl = doc.getElementById("sidebar-scroll") || doc.getElementById("sidebar-pane");
    var auxEl = doc.getElementById("aux-side-panel");
    var pageEl = doc.scrollingElement || doc.documentElement;

    map.chat = getScrollTopOf(chatEl);
    map.sidebar = getScrollTopOf(sidebarEl);
    map.aux = getScrollTopOf(auxEl);
    map.page = getScrollTopOf(pageEl);

    if (typeof doc.querySelectorAll === "function") {
      var all = doc.querySelectorAll("[data-csg-scroll-key], [data-scrollable], [id]");
      for (var i = 0; i < all.length; i += 1) {
        var el = all[i];
        var st = getScrollTopOf(el);
        if (st > 0) {
          var key =
            (typeof el.getAttribute === "function" && el.getAttribute("data-csg-scroll-key")) ||
            el.id ||
            "";
          if (key) {
            map.containers[key] = st;
          }
        }
      }
    }
    return map;
  }

  function applyScrollMap(doc, scrollMap) {
    if (!doc || !scrollMap || typeof scrollMap !== "object") {
      return;
    }
    var chatEl = doc.getElementById("csg-slot-chat");
    if (chatEl && typeof scrollMap.chat === "number") {
      chatEl.scrollTop = scrollMap.chat;
    }
    var sidebarEl = doc.getElementById("sidebar-scroll") || doc.getElementById("sidebar-pane");
    if (sidebarEl && typeof scrollMap.sidebar === "number") {
      sidebarEl.scrollTop = scrollMap.sidebar;
    }
    var auxEl = doc.getElementById("aux-side-panel");
    if (auxEl && typeof scrollMap.aux === "number") {
      auxEl.scrollTop = scrollMap.aux;
    }
    var pageEl = doc.scrollingElement || doc.documentElement;
    if (pageEl && typeof scrollMap.page === "number") {
      pageEl.scrollTop = scrollMap.page;
    }

    var containers = scrollMap.containers;
    if (containers && typeof containers === "object") {
      var keys = Object.keys(containers);
      for (var i = 0; i < keys.length; i += 1) {
        var k = keys[i];
        var v = containers[k];
        if (typeof v !== "number") {
          continue;
        }
        var target = doc.getElementById(k);
        if (!target && typeof doc.querySelector === "function") {
          target = doc.querySelector('[data-csg-scroll-key="' + String(k).replace(/"/g, '\\"') + '"]');
        }
        if (target) {
          target.scrollTop = v;
        }
      }
    }
  }

  function scheduleScrollRestore(doc, scrollMap) {
    applyScrollMap(doc, scrollMap);
    if (typeof Promise === "function" && typeof Promise.resolve === "function") {
      Promise.resolve().then(function () {
        applyScrollMap(doc, scrollMap);
      });
    }
    if (typeof root.requestAnimationFrame === "function") {
      root.requestAnimationFrame(function () {
        applyScrollMap(doc, scrollMap);
      });
    }
  }

  function dispatchTrayEvent(name, detail) {
    if (typeof root.dispatchEvent !== "function") {
      return;
    }
    try {
      if (typeof root.CustomEvent === "function") {
        root.dispatchEvent(new root.CustomEvent(name, { detail: detail }));
      }
    } catch (_) {}
  }

  function captureSnapshot() {
    var doc = safeDoc();
    var aux = detectAuxState(doc);
    return {
      hidden: true,
      timestamp: Date.now(),
      conversationId: detectConversationId(doc),
      view: detectView(doc),
      activeTab: detectActiveTab(doc),
      openMenuId: detectOpenMenuId(doc),
      sidebarOpen: detectSidebarOpen(doc),
      auxPanelOpen: aux.open,
      auxTabId: aux.tabId,
      scroll: captureScrollMap(doc)
    };
  }

  function applySnapshot(snap) {
    var doc = safeDoc();
    if (!doc || !snap) {
      return;
    }
    var docEl = doc.documentElement;
    if (docEl && typeof docEl.setAttribute === "function") {
      docEl.setAttribute("data-csg-route", snap.view || "home");
      docEl.setAttribute("data-csg-view", snap.view || "home");
      if (root.CSGSidebarController && typeof root.CSGSidebarController.setCollapsed === "function") {
        root.CSGSidebarController.setCollapsed(!snap.sidebarOpen, { persist: false, notify: false });
      } else {
        docEl.setAttribute("data-sidebar-collapsed", snap.sidebarOpen ? "false" : "true");
        if (doc.body && doc.body.dataset) {
          doc.body.dataset.sidebarCollapsed = snap.sidebarOpen ? "false" : "true";
        }
      }
      if (typeof docEl.removeAttribute === "function") {
        docEl.removeAttribute("data-csg-tray-hidden");
      }
    }

    var sidebarToggle = doc.getElementById("sidebar-toggle");
    if (sidebarToggle && typeof sidebarToggle.setAttribute === "function") {
      sidebarToggle.setAttribute("aria-expanded", snap.sidebarOpen ? "true" : "false");
    }

    var auxToggle = doc.getElementById("toggle-aux-sidebar");
    if (auxToggle && typeof auxToggle.setAttribute === "function") {
      auxToggle.setAttribute("aria-expanded", snap.auxPanelOpen ? "true" : "false");
      auxToggle.setAttribute("aria-pressed", snap.auxPanelOpen ? "true" : "false");
    }
    var auxWrap = doc.getElementById("aux-side-panel-wrap");
    if (auxWrap && typeof auxWrap.setAttribute === "function") {
      auxWrap.setAttribute("data-open", snap.auxPanelOpen ? "true" : "false");
    }
    var strip = doc.getElementById("side-panel-strip");
    if (strip && snap.auxTabId && typeof strip.setAttribute === "function") {
      strip.setAttribute("data-active-tab-id", snap.auxTabId);
    }

    var chatSlot = doc.getElementById("csg-slot-chat");
    if (chatSlot && snap.conversationId && typeof chatSlot.setAttribute === "function") {
      chatSlot.setAttribute("data-conversation-id", snap.conversationId);
      if (snap.view === "chat" && chatSlot.classList && typeof chatSlot.classList.remove === "function") {
        chatSlot.classList.remove("hidden");
      }
    }

    if (snap.conversationId) {
      if (root.CSGChatStore && typeof root.CSGChatStore.openConversation === "function") {
        try {
          root.CSGChatStore.openConversation(snap.conversationId);
        } catch (_) {}
      } else if (typeof root.csgSelectConversation === "function") {
        try {
          root.csgSelectConversation(snap.conversationId);
        } catch (_) {}
      }
    }

    if (snap.activeTab && typeof doc.querySelectorAll === "function") {
      var tabNodes = doc.querySelectorAll("[data-settings-tab], [data-tab]");
      for (var i = 0; i < tabNodes.length; i += 1) {
        var tn = tabNodes[i];
        var tid = String(
          (typeof tn.getAttribute === "function" &&
            (tn.getAttribute("data-settings-tab") || tn.getAttribute("data-tab"))) ||
            tn.id ||
            ""
        ).trim();
        var match = tid === snap.activeTab;
        if (typeof tn.setAttribute === "function") {
          tn.setAttribute("aria-selected", match ? "true" : "false");
        }
        if (tn.classList) {
          if (match && typeof tn.classList.add === "function") {
            tn.classList.add("active");
          } else if (!match && typeof tn.classList.remove === "function") {
            tn.classList.remove("active");
          }
        }
      }
    }

    if (snap.openMenuId) {
      var menuEl = doc.getElementById(snap.openMenuId);
      if (menuEl) {
        menuEl.hidden = false;
        if (typeof menuEl.setAttribute === "function") {
          menuEl.setAttribute("aria-hidden", "false");
          menuEl.setAttribute("data-open", "true");
        }
        if (menuEl.style && menuEl.style.display === "none") {
          menuEl.style.display = "";
        }
      }
    }

    scheduleScrollRestore(doc, snap.scroll);
  }

  function hide() {
    var snap = captureSnapshot();
    memorySnapshot = snap;
    hiddenFlag = true;
    writePersistedSnapshot(snap);

    var doc = safeDoc();
    if (doc && doc.documentElement && typeof doc.documentElement.setAttribute === "function") {
      doc.documentElement.setAttribute("data-csg-tray-hidden", "1");
    }

    dispatchTrayEvent("csg:tray-hide", cloneValue(snap));
    return cloneValue(snap);
  }

  function restore() {
    var snap = memorySnapshot || readPersistedSnapshot();
    hiddenFlag = false;

    if (!snap) {
      var doc = safeDoc();
      if (doc && doc.documentElement && typeof doc.documentElement.removeAttribute === "function") {
        doc.documentElement.removeAttribute("data-csg-tray-hidden");
      }
      return null;
    }

    var restored = cloneValue(snap);
    restored.hidden = false;
    memorySnapshot = restored;
    writePersistedSnapshot(restored);

    applySnapshot(restored);
    dispatchTrayEvent("csg:tray-restore", cloneValue(restored));
    return cloneValue(restored);
  }

  function toggle() {
    return isHidden() ? restore() : hide();
  }

  function getSnapshot() {
    var snap = memorySnapshot || readPersistedSnapshot();
    return snap ? cloneValue(snap) : null;
  }

  function isHidden() {
    if (hiddenFlag) {
      return true;
    }
    var persisted = readPersistedSnapshot();
    return Boolean(persisted && persisted.hidden === true);
  }

  // Hydrate hidden state on reload so a backgrounded window preserves its snapshot.
  var bootSnap = readPersistedSnapshot();
  if (bootSnap) {
    memorySnapshot = bootSnap;
    hiddenFlag = bootSnap.hidden === true;
  }

  root.csgStatusTray = {
    STORAGE_KEY: STORAGE_KEY,
    hide: hide,
    restore: restore,
    toggle: toggle,
    getSnapshot: getSnapshot,
    isHidden: isHidden
  };
})(typeof window !== "undefined" ? window : globalThis);
