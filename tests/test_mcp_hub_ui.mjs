import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const FILES = {
  js: path.join(ROOT, "web/ui/mcp/mcp_hub_view.js"),
  css: path.join(ROOT, "web/ui/mcp/mcp_hub.css"),
  h: path.join(ROOT, "src/uikit/mcp/csg_uikit_mcp_hub.h"),
  c: path.join(ROOT, "src/uikit/mcp/csg_uikit_mcp_hub.c"),
};

/* ---------- 1. Static invariants ---------- */
for (const [label, filePath] of Object.entries(FILES)) {
  const src = fs.readFileSync(filePath, "utf8");
  for (let i = 0; i < src.length; i++) {
    assert.ok(
      src.charCodeAt(i) <= 127,
      `Non-ASCII character in ${label} (${filePath}) at index ${i}: U+${src.charCodeAt(i).toString(16)}`
    );
  }
  assert.ok(!/antigravity/i.test(src), `Forbidden Antigravity branding in ${label}`);
  assert.ok(!/SSH:\s*devbox/i.test(src), `Forbidden fake SSH: devbox in ${label}`);
}

const jsSrc = fs.readFileSync(FILES.js, "utf8");
assert.ok(!/\.innerHTML\s*=/.test(jsSrc), "mcp_hub_view.js must not assign innerHTML");
assert.ok(!/\.outerHTML\s*=/.test(jsSrc), "mcp_hub_view.js must not assign outerHTML");
assert.ok(!/insertAdjacentHTML/.test(jsSrc), "mcp_hub_view.js must not call insertAdjacentHTML");

const cSrc = fs.readFileSync(FILES.c, "utf8");
const hSrc = fs.readFileSync(FILES.h, "utf8");
assert.ok(!/\b(malloc|calloc|realloc|free)\s*\(/.test(cSrc), "csg_uikit_mcp_hub.c must be zero-malloc");
assert.ok(!/\b(malloc|calloc|realloc|free)\s*\(/.test(hSrc), "csg_uikit_mcp_hub.h must be zero-malloc");
assert.ok(hSrc.includes("CSG_SURF_ID_MCP_HUB = 38"), "header must suggest CSG_SURF_ID_MCP_HUB = 38");

/* ---------- 2. Minimal Mock DOM ---------- */
class MockElement {
  constructor(tag, ns = null) {
    this.tagName = String(tag).toUpperCase();
    this.namespaceURI = ns;
    this.attributes = new Map();
    this.children = [];
    this.parentNode = null;
    this.style = {};
    this._text = "";
    this.value = "";
    this.listeners = new Map();
    this.ownerDocument = null;
  }
  get firstChild() { return this.children[0] || null; }
  get textContent() {
    if (this.children.length === 0) return this._text;
    return this._text + this.children.map((c) => c.textContent).join("");
  }
  set textContent(v) {
    this._text = String(v);
    this.children = [];
  }
  setAttribute(k, v) { this.attributes.set(k, String(v)); }
  getAttribute(k) { return this.attributes.has(k) ? this.attributes.get(k) : null; }
  appendChild(child) {
    if (child.parentNode) child.parentNode.removeChild(child);
    child.parentNode = this;
    this.children.push(child);
    return child;
  }
  removeChild(child) {
    const idx = this.children.indexOf(child);
    if (idx >= 0) {
      this.children.splice(idx, 1);
      child.parentNode = null;
    }
    return child;
  }
  addEventListener(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(fn);
  }
  removeEventListener(type, fn) {
    const arr = this.listeners.get(type);
    if (!arr) return;
    const idx = arr.indexOf(fn);
    if (idx >= 0) arr.splice(idx, 1);
  }
  dispatch(type, ev = {}) {
    const event = Object.assign({
      type,
      target: this,
      stopPropagation() { this._stopped = true; },
      preventDefault() { this._prevented = true; },
    }, ev);
    const arr = this.listeners.get(type) || [];
    for (const fn of arr) fn(event);
    return event;
  }
  querySelectorAll(pred) {
    const out = [];
    const walk = (node) => {
      for (const ch of node.children) {
        if (pred(ch)) out.push(ch);
        walk(ch);
      }
    };
    walk(this);
    return out;
  }
  findByTestId(id) {
    return this.querySelectorAll((el) => el.getAttribute("data-testid") === id)[0] || null;
  }
  findAllByTestId(id) {
    return this.querySelectorAll((el) => el.getAttribute("data-testid") === id);
  }
}

function createEnv() {
  const storage = new Map();
  const docListeners = new Map();
  const winListeners = new Map();
  const doc = {
    body: null,
    createElement(tag) {
      const e = new MockElement(tag);
      e.ownerDocument = doc;
      return e;
    },
    createElementNS(ns, tag) {
      const e = new MockElement(tag, ns);
      e.ownerDocument = doc;
      return e;
    },
    addEventListener(t, fn) {
      if (!docListeners.has(t)) docListeners.set(t, []);
      docListeners.get(t).push(fn);
    },
    removeEventListener(t, fn) {
      const arr = docListeners.get(t);
      if (!arr) return;
      const i = arr.indexOf(fn);
      if (i >= 0) arr.splice(i, 1);
    },
    dispatch(t, ev) {
      for (const fn of docListeners.get(t) || []) fn(ev);
    },
  };
  doc.body = doc.createElement("body");
  const rootContainer = doc.createElement("div");
  doc.body.appendChild(rootContainer);

  const win = {
    document: doc,
    navigator: { platform: "Linux x86_64", userAgent: "Mozilla/5.0 X11; Linux x86_64" },
    localStorage: {
      getItem: (k) => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: (k) => storage.delete(k),
    },
    addEventListener(t, fn) {
      if (!winListeners.has(t)) winListeners.set(t, []);
      winListeners.get(t).push(fn);
    },
    removeEventListener(t, fn) {
      const arr = winListeners.get(t);
      if (!arr) return;
      const i = arr.indexOf(fn);
      if (i >= 0) arr.splice(i, 1);
    },
    URL,
    Date,
    Object,
    Array,
    String,
    JSON,
    Math,
    Boolean,
    RegExp,
    setTimeout,
    clearTimeout,
  };
  win.window = win;
  win.globalThis = win;

  vm.createContext(win);
  vm.runInContext(jsSrc, win, { filename: "mcp_hub_view.js" });
  return { win, doc, rootContainer, storage };
}

/* ---------- 3. Core UI Render & Interaction Tests ---------- */
const { win, doc, rootContainer } = createEnv();
assert.ok(win.CSGMcpHubView, "window.CSGMcpHubView must be exported");
assert.equal(win.CSGMcpHubView.MCP_HUB_SURFACE_ID, 38);

/* URL validation checks */
assert.equal(win.CSGMcpHubView.validateEndpointUrl("https://mcp.example.com/mcp").ok, true);
assert.equal(win.CSGMcpHubView.validateEndpointUrl("http://127.0.0.1:29415/mcp").ok, true);
assert.equal(win.CSGMcpHubView.validateEndpointUrl("http://localhost:8080/mcp").ok, true);
assert.equal(win.CSGMcpHubView.validateEndpointUrl("/api/mcp/holywisp/").ok, true);
assert.equal(win.CSGMcpHubView.validateEndpointUrl("javascript:alert(1)").ok, false);
assert.equal(win.CSGMcpHubView.validateEndpointUrl("http://evil.example.com/mcp").ok, false);
assert.equal(win.CSGMcpHubView.validateEndpointUrl("https://user:pass@mcp.example.com").ok, false);
assert.equal(win.CSGMcpHubView.validateEndpointUrl("/api/mcp/holywisp/?token=x").ok, false);

/* Secret redaction checks */
const redacted = win.CSGMcpHubView.redactValue({
  authorization: "Bearer secret123",
  apiKey: "sk-abc",
  nested: { GITHUB_TOKEN: "ghp_12345", ok: "visible" },
  rawBearer: "Bearer xyz",
});
assert.equal(redacted.authorization, "[REDACTED]");
assert.equal(redacted.apiKey, "[REDACTED]");
assert.equal(redacted.nested.GITHUB_TOKEN, "[REDACTED]");
assert.equal(redacted.nested.ok, "visible");
assert.equal(redacted.rawBearer, "[REDACTED]");

/* Mount with mocked engine */
let lastToolCall = null;
const connectedSet = new Set();
win.CSGMcpHubEngine = {
  getStatus(id) {
    return connectedSet.has(id) ? { status: "connected", latencyMs: 27 } : { status: "disconnected" };
  },
  async connect(id) {
    connectedSet.add(id);
    return { ok: true, latencyMs: 27 };
  },
  async disconnect(id) {
    connectedSet.delete(id);
    return { ok: true };
  },
  async ping() {
    return { ok: true, latencyMs: 19 };
  },
  async callTool(serverId, toolName, args) {
    lastToolCall = { serverId, toolName, args };
    return { ok: true, latencyMs: 15, result: { status: "ok", api_token: "SHOULD_BE_REDACTED" } };
  },
  async probeDaemon() {
    return { online: true };
  },
};

const ctrl = win.CSGMcpHubView.mount(rootContainer);

/* Verify flagship + ecosystem cards */
const flagship = rootContainer.findAllByTestId("mcp-hub-flagship-card");
const eco = rootContainer.findAllByTestId("mcp-hub-eco-card");
assert.equal(flagship.length, 3, "Must render 3 flagship cards");
assert.deepEqual(
  flagship.map((el) => el.getAttribute("data-connector-id")),
  ["ida-pro", "roblox-studio", "holywisp"]
);
assert.equal(eco.length, 4, "Must render 4 ecosystem cards");
assert.deepEqual(
  eco.map((el) => el.getAttribute("data-connector-id")),
  ["github", "cloudflare", "chrome-devtools", "postgres"]
);

/* Verify all 8 filter pills */
const expectedFilters = [
  "all", "connected", "reverse-engineering", "game-dev",
  "infra-ops", "databases", "browser-web", "local",
];
for (const f of expectedFilters) {
  assert.ok(rootContainer.findByTestId("mcp-filter-" + f), `Missing filter pill ${f}`);
}

/* Filter by category & search */
rootContainer.findByTestId("mcp-filter-game-dev").dispatch("click");
assert.equal(rootContainer.findAllByTestId("mcp-hub-flagship-card").length, 1);
assert.equal(rootContainer.findAllByTestId("mcp-hub-flagship-card")[0].getAttribute("data-connector-id"), "roblox-studio");

rootContainer.findByTestId("mcp-filter-all").dispatch("click");
ctrl.setQuery("holywisp");
assert.equal(rootContainer.findAllByTestId("mcp-hub-flagship-card").length, 1);
ctrl.setQuery("");

/* Connect flagship IDA Pro & verify live metrics */
rootContainer.findByTestId("mcp-card-cta-ida-pro").dispatch("click");
await new Promise((r) => setTimeout(r, 15));
assert.equal(rootContainer.findByTestId("mcp-metric-connected").textContent, "1 connected");
assert.equal(rootContainer.findByTestId("mcp-card-cta-ida-pro").getAttribute("aria-label"), "Manage IDA Pro");

/* Open Inspector Drawer & cycle all 6 tabs */
rootContainer.findByTestId("mcp-card-cta-ida-pro").dispatch("click");
assert.ok(rootContainer.findByTestId("mcp-hub-drawer"), "Drawer must open on Manage");

for (const tab of ["overview", "tools", "auth", "setup", "logs", "permissions"]) {
  const btn = rootContainer.findByTestId("mcp-drawer-tab-" + tab);
  assert.ok(btn, `Missing drawer tab ${tab}`);
  btn.dispatch("click");
  assert.equal(rootContainer.findByTestId("mcp-drawer-tab-" + tab).getAttribute("aria-selected"), "true");
}

/* Test Tools tab runner + redaction */
rootContainer.findByTestId("mcp-drawer-tab-tools").dispatch("click");
rootContainer.findByTestId("mcp-tool-run-ida_list_functions").dispatch("click");
await new Promise((r) => setTimeout(r, 15));
assert.equal(lastToolCall.serverId, "ida-pro");
assert.equal(lastToolCall.toolName, "ida_list_functions");
const outText = rootContainer.findByTestId("mcp-tool-output-ida_list_functions").textContent;
assert.ok(outText.includes("[REDACTED]"), "Tool output must redact api_token");
assert.ok(!outText.includes("SHOULD_BE_REDACTED"), "Raw secret must not appear in tool output");

/* Test Setup tab OS switcher */
rootContainer.findByTestId("mcp-drawer-tab-setup").dispatch("click");
rootContainer.findByTestId("mcp-os-pill-windows").dispatch("click");
assert.ok(rootContainer.findByTestId("mcp-setup-plugin-path").textContent.includes("%APPDATA%"));
rootContainer.findByTestId("mcp-os-pill-macos").dispatch("click");
assert.ok(rootContainer.findByTestId("mcp-setup-plugin-path").textContent.includes("Library/Application Support"));
rootContainer.findByTestId("mcp-os-pill-linux").dispatch("click");
assert.ok(rootContainer.findByTestId("mcp-setup-plugin-path").textContent.includes(".idapro/plugins"));

/* Test Permissions tab segmented pills */
rootContainer.findByTestId("mcp-drawer-tab-permissions").dispatch("click");
rootContainer.findByTestId("mcp-perm-ida_decompile-deny").dispatch("click");
assert.equal(rootContainer.findByTestId("mcp-perm-ida_decompile-deny").getAttribute("aria-pressed"), "true");

/* Test Escape closes drawer */
doc.dispatch("keydown", { key: "Escape" });
assert.equal(rootContainer.findByTestId("mcp-hub-drawer"), null, "Escape must close drawer");

/* Test Add Custom MCP Server modal: validation + import */
rootContainer.findByTestId("mcp-hub-add-btn").dispatch("click");
assert.ok(rootContainer.findByTestId("mcp-hub-modal"), "Modal must open");
rootContainer.findByTestId("mcp-custom-name").value = "Bad Server";
rootContainer.findByTestId("mcp-custom-target").value = "javascript:alert(1)";
rootContainer.findByTestId("mcp-modal-submit").dispatch("click");
assert.ok(rootContainer.findByTestId("mcp-modal-error"), "Invalid URL must show error");

rootContainer.findByTestId("mcp-modal-tab-import").dispatch("click");
rootContainer.findByTestId("mcp-import-json-input").value = "{bad json";
rootContainer.findByTestId("mcp-modal-submit").dispatch("click");
assert.ok(rootContainer.findByTestId("mcp-modal-error").textContent.includes("Invalid JSON"));

rootContainer.findByTestId("mcp-import-json-input").value = JSON.stringify({
  mcpServers: {
    "my-custom-api": { url: "https://mcp.example.com/v1" },
  },
});
rootContainer.findByTestId("mcp-modal-submit").dispatch("click");
assert.equal(rootContainer.findByTestId("mcp-hub-modal"), null, "Valid import must close modal");
assert.ok(rootContainer.querySelectorAll((el) => el.getAttribute("data-connector-id") === "my-custom-api").length === 1);

/* ---------- 4. A/B Toggle Test ---------- */
let abMounted = null;
const abEnv = createEnv();
abEnv.win.CSGVdomApplier = {
  shouldUseCustom(name) { return name === "mcp-hub"; },
  mountSurface(surfaceId, el) { abMounted = { surfaceId, el }; },
};
assert.equal(abEnv.win.CSGMcpHubView.shouldUseCustom(), true);
abEnv.win.CSGMcpHubView.mount(abEnv.rootContainer);
assert.equal(abMounted.surfaceId, 38, "A/B custom mode must mount surface ID 38");

ctrl.destroy();
console.log("test_mcp_hub_ui: ALL PASSED");
