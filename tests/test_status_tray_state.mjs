import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const ROOT = path.resolve(import.meta.dirname, "..");
const SCRIPT_PATH = path.join(ROOT, "web/ui/chrome/status_tray_state.js");
const SCRIPT_SRC = fs.readFileSync(SCRIPT_PATH, "utf8");

function makeClassList(initial = []) {
  const set = new Set(initial);
  return {
    add: (...names) => names.forEach((n) => set.add(n)),
    remove: (...names) => names.forEach((n) => set.delete(n)),
    contains: (name) => set.has(name),
    toArray: () => Array.from(set)
  };
}

function makeElement({
  id = "",
  attrs = {},
  classes = [],
  hidden = false,
  scrollTop = 0,
  style = {},
  children = []
} = {}) {
  const attrMap = new Map(Object.entries(attrs));
  return {
    id,
    hidden,
    scrollTop,
    style: { ...style },
    children,
    classList: makeClassList(classes),
    getAttribute(name) {
      return attrMap.has(name) ? attrMap.get(name) : null;
    },
    setAttribute(name, value) {
      attrMap.set(name, String(value));
    },
    removeAttribute(name) {
      attrMap.delete(name);
    }
  };
}

function createHarness(initialStorage = new Map()) {
  const sessionMap = initialStorage;
  const sessionStorage = {
    getItem: (k) => (sessionMap.has(k) ? sessionMap.get(k) : null),
    setItem: (k, v) => sessionMap.set(k, String(v)),
    removeItem: (k) => sessionMap.delete(k)
  };

  const docEl = makeElement({
    id: "html",
    attrs: {
      "data-csg-route": "settings",
      "data-csg-view": "settings",
      "data-sidebar-collapsed": "true"
    }
  });
  const sidebarToggle = makeElement({ id: "sidebar-toggle", attrs: { "aria-expanded": "false" } });
  const sidebarPane = makeElement({ id: "sidebar-pane", scrollTop: 142.5 });
  const auxToggle = makeElement({ id: "toggle-aux-sidebar", attrs: { "aria-expanded": "true", "aria-pressed": "true" } });
  const auxWrap = makeElement({ id: "aux-side-panel-wrap", attrs: { "data-open": "true" } });
  const auxStrip = makeElement({ id: "side-panel-strip", attrs: { "data-active-tab-id": "usage" } });
  const auxPanel = makeElement({ id: "aux-side-panel", scrollTop: 88.25 });
  const chatSlot = makeElement({
    id: "csg-slot-chat",
    attrs: { "data-conversation-id": "conv-tray-42" },
    classes: ["hidden"],
    scrollTop: 734.5
  });
  const tabGeneral = makeElement({
    id: "settings-tab-general",
    attrs: { "data-settings-tab": "general", "aria-selected": "false" }
  });
  const tabAppearance = makeElement({
    id: "settings-tab-appearance",
    attrs: { "data-settings-tab": "appearance", "aria-selected": "true" },
    classes: ["active"]
  });
  const accountMenu = makeElement({
    id: "agy-account-menu",
    attrs: { role: "menu", "aria-hidden": "false", "data-open": "true" },
    hidden: false
  });
  const customScroll = makeElement({
    id: "mcp-scroll-list",
    attrs: { "data-csg-scroll-key": "mcp-scroll-list" },
    scrollTop: 215
  });
  const pageScroller = makeElement({ id: "scrolling-element", scrollTop: 311.5 });
  const settingsSlot = makeElement({
    id: "csg-slot-settings",
    attrs: { "data-csg-view": "settings" },
    children: [tabGeneral, tabAppearance]
  });

  const byId = new Map([
    ["sidebar-toggle", sidebarToggle],
    ["sidebar-pane", sidebarPane],
    ["toggle-aux-sidebar", auxToggle],
    ["aux-side-panel-wrap", auxWrap],
    ["side-panel-strip", auxStrip],
    ["aux-side-panel", auxPanel],
    ["csg-slot-chat", chatSlot],
    ["csg-slot-settings", settingsSlot],
    ["settings-tab-general", tabGeneral],
    ["settings-tab-appearance", tabAppearance],
    ["agy-account-menu", accountMenu],
    ["mcp-scroll-list", customScroll]
  ]);

  let createElementCalls = 0;
  const document = {
    documentElement: docEl,
    scrollingElement: pageScroller,
    getElementById: (id) => byId.get(id) || null,
    createElement: () => {
      createElementCalls += 1;
      return makeElement();
    },
    querySelector: (selector) => {
      if (selector.includes("data-settings-tab") && selector.includes("aria-selected=\"true\"")) {
        return tabAppearance.getAttribute("aria-selected") === "true" ? tabAppearance : tabGeneral.getAttribute("aria-selected") === "true" ? tabGeneral : null;
      }
      if (selector.includes('data-csg-scroll-key="mcp-scroll-list"')) {
        return customScroll;
      }
      return null;
    },
    querySelectorAll: (selector) => {
      if (selector.includes('[role="menu"]')) return [accountMenu];
      if (selector.includes("[data-settings-tab]")) return [tabGeneral, tabAppearance];
      if (selector.includes("data-csg-scroll-key")) return [chatSlot, sidebarPane, auxPanel, customScroll];
      return [];
    }
  };

  const events = [];
  const openedConversations = [];
  const rafQueue = [];

  class CustomEvent {
    constructor(type, init = {}) {
      this.type = type;
      this.detail = init.detail;
    }
  }

  const windowObj = {
    document,
    sessionStorage,
    location: { pathname: "/settings" },
    CustomEvent,
    dispatchEvent: (ev) => events.push(ev),
    requestAnimationFrame: (fn) => {
      rafQueue.push(fn);
      return rafQueue.length;
    },
    CSGChatStore: {
      openConversation: (cid) => openedConversations.push(cid)
    }
  };
  windowObj.window = windowObj;

  const ctx = vm.createContext(windowObj);
  vm.runInContext(SCRIPT_SRC, ctx, { filename: SCRIPT_PATH });

  return {
    window: windowObj,
    sessionMap,
    events,
    openedConversations,
    rafQueue,
    getCreateElementCalls: () => createElementCalls,
    els: {
      docEl,
      sidebarToggle,
      sidebarPane,
      auxToggle,
      auxWrap,
      auxStrip,
      auxPanel,
      chatSlot,
      tabGeneral,
      tabAppearance,
      accountMenu,
      customScroll,
      pageScroller
    }
  };
}

async function main() {
  const h = createHarness();
  const api = h.window.csgStatusTray;
  assert.ok(api, "window.csgStatusTray must be defined");
  assert.equal(api.isHidden(), false);
  assert.equal(h.getCreateElementCalls(), 0, "must not invent visible DOM chrome");

  // Capture state on hide.
  const snap = api.hide();
  assert.equal(api.isHidden(), true);
  assert.equal(h.els.docEl.getAttribute("data-csg-tray-hidden"), "1");
  assert.equal(snap.conversationId, "conv-tray-42");
  assert.equal(snap.view, "settings");
  assert.equal(snap.activeTab, "appearance");
  assert.equal(snap.openMenuId, "agy-account-menu");
  assert.equal(snap.sidebarOpen, false);
  assert.equal(snap.auxPanelOpen, true);
  assert.equal(snap.auxTabId, "usage");
  assert.equal(snap.scroll.chat, 734.5);
  assert.equal(snap.scroll.sidebar, 142.5);
  assert.equal(snap.scroll.aux, 88.25);
  assert.equal(snap.scroll.page, 311.5);
  assert.equal(snap.scroll.containers["mcp-scroll-list"], 215);
  assert.ok(h.sessionMap.has(api.STORAGE_KEY), "snapshot persisted to sessionStorage");

  // Mutate DOM and reset every scrollTop to 0.
  h.els.docEl.setAttribute("data-csg-route", "home");
  h.els.docEl.setAttribute("data-csg-view", "home");
  h.els.docEl.setAttribute("data-sidebar-collapsed", "false");
  h.els.sidebarToggle.setAttribute("aria-expanded", "true");
  h.els.auxToggle.setAttribute("aria-expanded", "false");
  h.els.auxWrap.setAttribute("data-open", "false");
  h.els.auxStrip.setAttribute("data-active-tab-id", "newTab__empty");
  h.els.chatSlot.setAttribute("data-conversation-id", "conv-other-0");
  h.els.tabAppearance.setAttribute("aria-selected", "false");
  h.els.tabAppearance.classList.remove("active");
  h.els.tabGeneral.setAttribute("aria-selected", "true");
  h.els.tabGeneral.classList.add("active");
  h.els.accountMenu.hidden = true;
  h.els.accountMenu.setAttribute("data-open", "false");
  h.els.chatSlot.scrollTop = 0;
  h.els.sidebarPane.scrollTop = 0;
  h.els.auxPanel.scrollTop = 0;
  h.els.pageScroller.scrollTop = 0;
  h.els.customScroll.scrollTop = 0;

  // Restore brings everything back immediately.
  const restored = api.restore();
  assert.equal(api.isHidden(), false);
  assert.equal(restored.hidden, false);
  assert.equal(h.els.docEl.getAttribute("data-csg-tray-hidden"), null);
  assert.equal(h.els.docEl.getAttribute("data-csg-view"), "settings");
  assert.equal(h.els.docEl.getAttribute("data-sidebar-collapsed"), "true");
  assert.equal(h.els.sidebarToggle.getAttribute("aria-expanded"), "false");
  assert.equal(h.els.auxToggle.getAttribute("aria-expanded"), "true");
  assert.equal(h.els.auxStrip.getAttribute("data-active-tab-id"), "usage");
  assert.equal(h.els.chatSlot.getAttribute("data-conversation-id"), "conv-tray-42");
  assert.equal(h.openedConversations[0], "conv-tray-42");
  assert.equal(h.els.tabAppearance.getAttribute("aria-selected"), "true");
  assert.equal(h.els.tabGeneral.getAttribute("aria-selected"), "false");
  assert.equal(h.els.accountMenu.hidden, false);
  assert.equal(h.els.accountMenu.getAttribute("data-open"), "true");
  assert.equal(h.els.chatSlot.scrollTop, 734.5);
  assert.equal(h.els.sidebarPane.scrollTop, 142.5);
  assert.equal(h.els.auxPanel.scrollTop, 88.25);
  assert.equal(h.els.pageScroller.scrollTop, 311.5);
  assert.equal(h.els.customScroll.scrollTop, 215);

  // Simulate layout jumping scroll back to 0 before microtask + rAF settle.
  h.els.chatSlot.scrollTop = 0;
  h.els.pageScroller.scrollTop = 0;
  await Promise.resolve();
  assert.equal(h.els.chatSlot.scrollTop, 734.5, "microtask re-applies chat scrollTop");
  assert.equal(h.els.pageScroller.scrollTop, 311.5, "microtask re-applies page scrollTop");

  h.els.chatSlot.scrollTop = 10;
  while (h.rafQueue.length > 0) {
    h.rafQueue.shift()();
  }
  assert.equal(h.els.chatSlot.scrollTop, 734.5, "rAF re-applies chat scrollTop");

  // Toggle + simulated background reload keeps snapshot via sessionStorage.
  api.toggle();
  assert.equal(api.isHidden(), true);
  const reloaded = createHarness(h.sessionMap);
  assert.equal(reloaded.window.csgStatusTray.isHidden(), true);
  const reloadedSnap = reloaded.window.csgStatusTray.getSnapshot();
  assert.equal(reloadedSnap.conversationId, "conv-tray-42");
  assert.equal(reloadedSnap.scroll.chat, 734.5);
  assert.equal(reloaded.events.length, 0);
  assert.equal(h.events.map((e) => e.type).join(","), "csg:tray-hide,csg:tray-restore,csg:tray-hide");

  console.log("test_status_tray_state.mjs: PASS (hide/mutate/restore, microtask+rAF scroll, sessionStorage reload)");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
