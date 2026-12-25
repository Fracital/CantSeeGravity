import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import {
  CSG_SURF_ID_CTX_CHAT,
  CTX_CHAT_MENUS,
  CTX_CHAT_SURFACE_DESC,
  CTX_CHAT_TOKENS,
  installChatContextMenus,
  openChatContextMenu,
  closeChatContextMenu,
  dispatchChatContextAction,
  getChatContextState,
} from "./ctx_chat_menus.js";

/* Minimal DOM mock for headless verification (no npm, no external deps) */
class MockElement {
  constructor(tag) {
    this.tagName = tag.toUpperCase();
    this.id = "";
    this.className = "";
    this.textContent = "";
    this.style = {};
    this.attrs = new Map();
    this.children = [];
    this.listeners = new Map();
    this.parentNode = null;
    this.disabled = false;
  }
  setAttribute(k, v) { this.attrs.set(k, String(v)); }
  getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : null; }
  appendChild(child) {
    child.parentNode = this;
    this.children.push(child);
    return child;
  }
  removeChild(child) {
    const idx = this.children.indexOf(child);
    if (idx >= 0) this.children.splice(idx, 1);
    child.parentNode = null;
    return child;
  }
  remove() {
    if (this.parentNode) this.parentNode.removeChild(this);
  }
  addEventListener(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(fn);
  }
  click() {
    const fns = this.listeners.get("click") || [];
    for (const fn of fns) fn({ stopPropagation() {}, preventDefault() {} });
  }
  getBoundingClientRect() { return { left: 662, top: 320, right: 872, bottom: 348, width: 210, height: 28 }; }
  querySelectorAll(pred) {
    const out = [];
    const walk = (n) => {
      for (const c of n.children) {
        if (pred(c)) out.push(c);
        walk(c);
      }
    };
    walk(this);
    return out;
  }
}

const mockDoc = {
  body: new MockElement("body"),
  createElement: (tag) => new MockElement(tag),
};

/* 1. Verify C <-> JS 1:1 identity against src/uikit/ports/ctx-chat/csg_uikit_ctx_chat.c */
const cSrc = fs.readFileSync(
  path.resolve("src/uikit/ports/ctx-chat/csg_uikit_ctx_chat.c"),
  "utf8"
);

assert.equal(CSG_SURF_ID_CTX_CHAT, 13);
assert.equal(CTX_CHAT_MENUS.length, 12);
assert.equal(CTX_CHAT_TOKENS.length, 25);
assert.equal(CTX_CHAT_SURFACE_DESC.nodes.length, 25);

/* Verify every C node ID exists identically in JS surface descriptor */
const cNodeIds = [...cSrc.matchAll(/\{\s*(13\d\d)\s*,/g)].map((m) => Number(m[1]));
const jsNodeIds = CTX_CHAT_SURFACE_DESC.nodes.map((n) => n.id);
assert.deepEqual(jsNodeIds, cNodeIds, "C and JS node IDs must match 1:1");

/* Verify every C token var exists identically in JS tokens */
const cTokenVars = [...cSrc.matchAll(/\{\s*"(--[a-z0-9-]+)"\s*,/g)].map((m) => m[1]);
const jsTokenVars = CTX_CHAT_TOKENS.map(([k]) => k);
assert.deepEqual(jsTokenVars, cTokenVars, "C and JS token lists must match 1:1");

/* Verify every C event action exists identically in JS menus */
const cEvents = [...cSrc.matchAll(/\{\s*CSG_CTX_CHAT_EV_[A-Z0-9_]+\s*,\s*"click"\s*,\s*"([^"]+)"\s*\}/g)].map((m) => m[1]);
const jsEvents = [];
function collectActions(items) {
  for (const it of items) {
    if (it.kind === "submenu") collectActions(it.items);
    else if (it.eventId && it.action) jsEvents.push(it.action);
  }
}
for (const m of CTX_CHAT_MENUS) collectActions(m.items);
assert.equal(jsEvents.length, 97);
assert.deepEqual(jsEvents, cEvents, "C and JS event action tables must match 1:1");

/* 2. Open every menu, click every item & submenu item, verify every action fires */
let firedCount = 0;
let submenuCount = 0;
for (const menu of CTX_CHAT_MENUS) {
  const opened = openChatContextMenu(menu.name, 662, 320, {
    document: mockDoc,
    preserveDom: true,
    meta: { text: "sample chat text", cascadeId: "conv-test-1", agentId: "subagent-1", command: "make test" },
  });
  assert.ok(opened && opened.panel, `Failed to open menu ${menu.name}`);

  for (const item of menu.items) {
    if (item.kind === "separator" || item.kind === "label") continue;
    if (item.kind === "submenu") {
      submenuCount++;
      for (const sub of item.items) {
        if (sub.kind === "separator" || sub.kind === "label") continue;
        const res = dispatchChatContextAction(sub.eventId, { preserveDom: true });
        assert.equal(res.handled, true, `Submenu item ${sub.id} failed`);
        assert.equal(res.action, sub.action);
        assert.ok(res.effect && res.effect !== "unknown" && res.effect !== "unhandled");
        firedCount++;
      }
      continue;
    }
    const res = dispatchChatContextAction(item.eventId, { preserveDom: true });
    assert.equal(res.handled, true, `Menu item ${item.id} failed`);
    assert.equal(res.action, item.action);
    assert.ok(res.effect && res.effect !== "unknown" && res.effect !== "unhandled");
    firedCount++;
  }
  closeChatContextMenu();
}

assert.equal(firedCount, 97);
assert.equal(submenuCount, 8);
assert.equal(getChatContextState().dispatchLog.length, 97);

/* 3. Verify real contextmenu -> submenu click -> accelerator keydown dispatch */
const rootListeners = new Map();
const mockRoot = {
  addEventListener(type, fn) {
    if (!rootListeners.has(type)) rootListeners.set(type, []);
    rootListeners.get(type).push(fn);
  },
  removeEventListener(type, fn) {
    const arr = rootListeners.get(type) || [];
    const idx = arr.indexOf(fn);
    if (idx >= 0) arr.splice(idx, 1);
  },
};
const handle = installChatContextMenus(mockRoot);

let submenusOpened = 0;
let acceleratorsFired = 0;
for (const menu of CTX_CHAT_MENUS) {
  const opened = openChatContextMenu(menu.name, 662, 320, {
    document: mockDoc,
    preserveDom: true,
    meta: { text: "live test", cascadeId: "conv-live-1", agentId: "agent-live-1", command: "make test" },
  });
  assert.ok(opened && opened.panel);

  /* Click every submenu trigger button and verify submenu mounts in portal */
  const subBtns = opened.panel.querySelectorAll((el) => el.getAttribute("aria-haspopup") === "menu");
  for (const sb of subBtns) {
    sb.click();
    const subs = opened.portal.querySelectorAll((el) => el.getAttribute("data-testid") === "context-submenu");
    assert.ok(subs.length >= 1, `Submenu failed to open on ${menu.name}`);
    submenusOpened++;
  }

  /* Fire every keyboard accelerator bound in this menu via keydown */
  const accItems = [];
  const walkAcc = (items) => {
    for (const it of items) {
      if (it.kind === "submenu" && it.items) walkAcc(it.items);
      else if (it.shortcut && it.eventId && !/^\d+[hm]$|AM|PM/.test(it.shortcut)) accItems.push(it);
    }
  };
  walkAcc(menu.items);
  for (const it of accItems) {
    openChatContextMenu(menu.name, 662, 320, { document: mockDoc, preserveDom: true });
    const parts = it.shortcut.split("+");
    const ev = {
      key: parts[parts.length - 1],
      ctrlKey: parts.includes("Ctrl"),
      shiftKey: parts.includes("Shift"),
      altKey: parts.includes("Alt"),
      preventDefault() {},
      stopPropagation() {},
    };
    for (const fn of rootListeners.get("keydown") || []) fn(ev);
    assert.equal(getChatContextState().lastDispatched.action, it.action, `Accelerator ${it.shortcut} failed for ${it.action}`);
    acceleratorsFired++;
  }
  closeChatContextMenu();
}
handle.uninstall();

console.log(
  `PASS test_ctx_chat_js menus=${CTX_CHAT_MENUS.length} submenus=${submenuCount} submenus_opened=${submenusOpened} accelerators_fired=${acceleratorsFired} nodes=${jsNodeIds.length} tokens=${jsTokenVars.length} events=${jsEvents.length} fired=${firedCount} c_js_identity=EXACT`
);
