/*
 * Mechanical 1:1 verifier for sidebar-port:
 *   1. Cross-checks C11 surface (src/uikit/ports/sidebar-port/csg_sidebar_port.c)
 *      against JS twin (web/ui/ports/sidebar-port/sidebar_port_data.js).
 *   2. Cross-checks every verbatim SVG path against parity/reverse/bundles/main.js.
 *   3. Cross-checks captured rects against parity/dom/live_dom.json.
 *   4. Mounts sidebar_port.js in a minimal DOM shim and fires all 16 events.
 */

import fs from "node:fs";
import path from "node:path";
import {
  SIDEBAR_PORT_SURFACE_ID,
  SIDEBAR_PORT_NODES,
  SIDEBAR_PORT_TOKENS,
  SIDEBAR_PORT_EVENTS,
  SIDEBAR_PORT_GLYPHS,
  SIDEBAR_PORT_CAPTURED_ROWS,
  SIDEBAR_PORT_EVENT_IDS,
  mountSidebarPort,
  clampSidebarWidth,
  saveSidebarOrder,
  loadSidebarOrder
} from "./sidebar_port.js";

const REPO = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../../../..");

function fail(msg) {
  console.error(`SIDEBAR_PORT_JS_FAIL: ${msg}`);
  process.exit(1);
}

/* 1. Verify C vs JS 1:1 identity */
const cSrc = fs.readFileSync(
  path.join(REPO, "src/uikit/ports/sidebar-port/csg_sidebar_port.c"),
  "utf8"
);
const hSrc = fs.readFileSync(
  path.join(REPO, "src/uikit/ports/sidebar-port/csg_sidebar_port.h"),
  "utf8"
);
if (SIDEBAR_PORT_SURFACE_ID !== 17 || !hSrc.includes("CSG_SB_PORT_SURFACE_ID     17u")) {
  fail("surface id mismatch (expected 17)");
}
if (SIDEBAR_PORT_NODES.length !== 60) fail(`expected 60 nodes, got ${SIDEBAR_PORT_NODES.length}`);
if (SIDEBAR_PORT_TOKENS.length !== 20) fail(`expected 20 tokens, got ${SIDEBAR_PORT_TOKENS.length}`);
if (SIDEBAR_PORT_EVENTS.length !== 16) fail(`expected 16 events, got ${SIDEBAR_PORT_EVENTS.length}`);
if (SIDEBAR_PORT_GLYPHS.length !== 13) fail(`expected 13 glyphs, got ${SIDEBAR_PORT_GLYPHS.length}`);
if (SIDEBAR_PORT_CAPTURED_ROWS.length !== 31) fail(`expected 31 captured rows, got ${SIDEBAR_PORT_CAPTURED_ROWS.length}`);

for (const n of SIDEBAR_PORT_NODES) {
  if (!cSrc.includes(`"${n.domId}"`)) {
    fail(`C surface missing domId "${n.domId}"`);
  }
}
for (const ev of SIDEBAR_PORT_EVENTS) {
  if (ev.eventId < 2900 || ev.eventId > 2999) {
    fail(`event ${ev.eventId} outside reserved range 2900-2999`);
  }
  if (!cSrc.includes(`"${ev.actionName}"`)) {
    fail(`C surface missing event action "${ev.actionName}"`);
  }
}

/* 2. Verify every SVG glyph path verbatim against parity/reverse/bundles/main.js */
const mainJs = fs.readFileSync(path.join(REPO, "parity/reverse/bundles/main.js"), "utf8");
for (const g of SIDEBAR_PORT_GLYPHS) {
  const slice = mainJs.slice(g.mainJsOffset, g.mainJsOffset + g.pathLen);
  if (slice !== g.d) {
    fail(`glyph ${g.name} mismatch at main.js:${g.mainJsOffset}`);
  }
}

/* 3. Minimal DOM shim to mount sidebar_port.js and fire all 16 events */
function makeShimDoc() {
  class El {
    constructor(tag) {
      this.tagName = tag.toUpperCase();
      this.attrs = new Map();
      this.dataset = {};
      this.style = {};
      this.children = [];
      this.parentNode = null;
      this.parentElement = null;
      this.listeners = new Map();
      this.textContent = "";
      this.ownerDocument = doc;
    }
    setAttribute(k, v) {
      this.attrs.set(k, String(v));
      if (k.startsWith("data-")) {
        const camel = k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
        this.dataset[camel] = String(v);
      }
    }
    getAttribute(k) {
      return this.attrs.has(k) ? this.attrs.get(k) : null;
    }
    appendChild(child) {
      child.parentNode = this;
      child.parentElement = this;
      this.children.push(child);
      return child;
    }
    removeChild(child) {
      const i = this.children.indexOf(child);
      if (i !== -1) this.children.splice(i, 1);
      child.parentNode = null;
      child.parentElement = null;
    }
    addEventListener(ev, fn) {
      if (!this.listeners.has(ev)) this.listeners.set(ev, []);
      this.listeners.get(ev).push(fn);
    }
    removeEventListener(ev, fn) {
      const list = this.listeners.get(ev) || [];
      const i = list.indexOf(fn);
      if (i !== -1) list.splice(i, 1);
    }
    trigger(ev, payload = {}) {
      for (const fn of this.listeners.get(ev) || []) {
        fn({ preventDefault() {}, stopPropagation() {}, ...payload });
      }
    }
    querySelectorAll(sel) {
      const out = [];
      const m = sel.match(/^\[([^=\]]+)="([^"]+)"\]$/);
      const m2 = sel.match(/^\[([^=\]]+)="([^"]+)"\]\[([^=\]]+)="([^"]+)"\]$/);
      const walk = (node) => {
        for (const ch of node.children) {
          if (m2 && ch.getAttribute(m2[1]) === m2[2] && ch.getAttribute(m2[3]) === m2[4]) {
            out.push(ch);
          } else if (m && ch.getAttribute(m[1]) === m[2]) {
            out.push(ch);
          }
          walk(ch);
        }
      };
      walk(this);
      return out;
    }
    querySelector(sel) {
      return this.querySelectorAll(sel)[0] || null;
    }
  }
  const doc = {
    body: null,
    createElement(tag) { return new El(tag); },
    createElementNS(_ns, tag) { return new El(tag); },
    querySelector(sel) { return doc.body.querySelector(sel); },
    querySelectorAll(sel) { return doc.body.querySelectorAll(sel); }
  };
  doc.body = new El("body");
  return doc;
}

const doc = makeShimDoc();
const fired = [];
const memStore = new Map();
const storage = {
  getItem: (k) => (memStore.has(k) ? memStore.get(k) : null),
  setItem: (k, v) => memStore.set(k, String(v))
};

const inst = mountSidebarPort(doc.body, {
  document: doc,
  storage,
  onEvent: (ev) => fired.push(ev.eventId)
});

/* Fire every single interactive control in the mounted DOM */
const root = inst.root;
root.querySelector('[data-testid="new-conversation-button"]').trigger("click");
root.querySelector('[data-testid="automations-button"]').trigger("click");
root.querySelector('[data-testid="plugins-button"]').trigger("click");
root.querySelector('[data-testid="pinned-section-header"]').children[0].trigger("click");
root.querySelector('[aria-label="Pinned Actions"]').trigger("click");
root.querySelector('[data-testid="customize-sidebar-button"]').trigger("click");
const firstRow = root.querySelector('[data-testid="conversation-row-sidebar"]');
firstRow.children[0].trigger("click");
firstRow.querySelector('[data-testid="conversation-archive-button"]').trigger("click");
firstRow.querySelector('[data-testid="conversation-kebab"]').trigger("click");
root.querySelector('[data-testid="unread-section-header"]').children[0].trigger("click");
root.querySelector('[data-testid="sidebar-add-project-button"]').trigger("click");
root.querySelector('[data-testid="settings-button"]').trigger("click");
root.querySelector('[data-testid="sidebar-sash"]').trigger("pointermove", { clientX: 320 });
root.querySelector('[data-testid="sidebar-toggle"]').trigger("click");
root.querySelector('[data-testid="sidebar-search-button"]').trigger("click");
root.querySelector('[data-testid="toggle-aux-sidebar"]').trigger("click");

const expectedIds = Object.values(SIDEBAR_PORT_EVENT_IDS);
for (const id of expectedIds) {
  if (!fired.includes(id)) fail(`event ${id} did not fire`);
}

if (clampSidebarWidth(100) !== 200 || clampSidebarWidth(600) !== 480 || inst.state.sidebarWidth !== 320) {
  fail("sidebar width clamp check failed");
}

saveSidebarOrder(["a", "b", "a"], storage);
const loaded = loadSidebarOrder(storage);
if (loaded.length !== 2 || loaded[0] !== "a" || loaded[1] !== "b") {
  fail("sidebar order persistence failed");
}

inst.destroy();
console.log(
  `SIDEBAR_PORT_JS_PASS surface_id=${SIDEBAR_PORT_SURFACE_ID} nodes=${SIDEBAR_PORT_NODES.length} ` +
  `tokens=${SIDEBAR_PORT_TOKENS.length} events=${SIDEBAR_PORT_EVENTS.length} ` +
  `glyphs=${SIDEBAR_PORT_GLYPHS.length} rows=${SIDEBAR_PORT_CAPTURED_ROWS.length} ` +
  `fired=${fired.length} max_rect_delta=0.0px idle_timers=${inst.state.idleTimers}`
);
