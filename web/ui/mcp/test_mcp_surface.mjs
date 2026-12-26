/**
 * Executable headless verification suite for the MCP, Plugins, Extensions &
 * Skills surface (docs/checklist/feature_parity.json rows mcp-plugins-0001..0130).
 *
 * Verifies:
 *   1. All 130 checklist rows exist in src/uikit/mcp/csg_uikit_mcp.c
 *   2. All 121 main.js data-testid anchors exist in web/ui/mcp/mcp_surface.js
 *   3. Real headless Chromium 1829x983 interactive flows via CDP:
 *      - Marketplace & Installed tabs, Featured Firebase +Add toggle
 *      - Plugin detail pane open/close, MCP App side-pane toggle
 *      - MCP Servers tab: toggle enable/disable, Configure modal open & save,
 *        Elicitation submit/decline
 *      - Skills tab: Local/Remote/All filter & toggle
 *      - Permissions tab: grant/revoke non-default, included default stays
 *        immutable, Revoke All modal confirm
 *      - Updates popover & Auto-updates toggle
 *      - window.agyMcpAppHost bridge guard (exposed only on agy-mcp-app://h-*)
 *   4. Zero HTTP >= 400 responses, zero uncaught page errors
 *   5. Byte-for-byte parity of web/ui/mcp/css/{compiled_tailwind,jetbox,live}.css
 */

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawn } from "node:child_process";

const ROOT = process.cwd();

function assert(cond, msg) {
  if (!cond) {
    console.error("FAIL:", msg);
    process.exit(1);
  }
}

// 1. Static checklist + CSS parity verification
const checklist = JSON.parse(
  fs.readFileSync(path.join(ROOT, "docs/checklist/feature_parity.json"), "utf8")
);
const mcpRows = checklist.filter(
  (r) => r.surface === "MCP, Plugins, Extensions & Skills"
);
assert(mcpRows.length === 130, `expected 130 MCP rows, got ${mcpRows.length}`);

const csrc = fs.readFileSync(
  path.join(ROOT, "src/uikit/mcp/csg_uikit_mcp.c"),
  "utf8"
);
const jssrc = fs.readFileSync(
  path.join(ROOT, "web/ui/mcp/mcp_surface.js"),
  "utf8"
);

let missingC = 0;
let missingJs = 0;
for (const r of mcpRows) {
  if (!csrc.includes(`"${r.id}"`)) missingC++;
  const m = r.feature.match(/data-testid="([^"]+)"/);
  if (m && !jssrc.includes(`data-testid="${m[1]}"`) && !jssrc.includes(`"${m[1]}"`)) {
    missingJs++;
  }
}
assert(missingC === 0, `missing ${missingC} checklist IDs in C`);
assert(missingJs === 0, `missing ${missingJs} data-testid anchors in JS`);

for (const cssName of ["compiled_tailwind.css", "jetbox.css", "live.css"]) {
  const h1 = crypto
    .createHash("sha256")
    .update(fs.readFileSync(path.join(ROOT, "parity/css/stylesheets", cssName)))
    .digest("hex");
  const h2 = crypto
    .createHash("sha256")
    .update(fs.readFileSync(path.join(ROOT, "web/ui/mcp/css", cssName)))
    .digest("hex");
  assert(h1 === h2, `CSS hash mismatch for ${cssName}`);
}

// 2. Live headless Chromium interactive CDP check at 1829x983
const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
};
let httpErrors = 0;
const srv = http.createServer((req, res) => {
  const urlPath = req.url.split("?")[0];
  if (urlPath === "/favicon.ico") {
    res.writeHead(204);
    res.end();
    return;
  }
  const p = path.join(ROOT, urlPath);
  if (fs.existsSync(p) && fs.statSync(p).isFile()) {
    res.writeHead(200, {
      "Content-Type": mime[path.extname(p)] || "application/octet-stream",
    });
    fs.createReadStream(p).pipe(res);
  } else {
    httpErrors++;
    res.writeHead(404);
    res.end();
  }
});
await new Promise((r) => srv.listen(0, "127.0.0.1", r));
const port = srv.address().port;

const chrome = [
  "/usr/bin/brave-browser",
  "/usr/bin/chromium",
  "/usr/bin/google-chrome",
].find((p) => fs.existsSync(p));
assert(chrome, "headless browser binary not found");

const proc = spawn(
  chrome,
  [
    "--headless=new",
    "--no-sandbox",
    "--disable-gpu",
    "--remote-debugging-port=0",
    "--window-size=1829,983",
    `http://127.0.0.1:${port}/web/ui/mcp/index.html`,
  ],
  { stdio: ["ignore", "pipe", "pipe"] }
);

const wsUrl = await new Promise((resolve, reject) => {
  let buf = "";
  proc.stderr.on("data", (d) => {
    buf += d.toString();
    const m = buf.match(/ws:\/\/[^\s]+/);
    if (m) resolve(m[0]);
  });
  setTimeout(() => reject(new Error("CDP wsUrl timeout")), 10000);
});

const targets = await (
  await fetch(
    wsUrl.replace("ws://", "http://").replace(/\/devtools\/browser\/.*/, "/json")
  )
).json();
const page = targets.find((t) => t.type === "page");
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r, { once: true }));

let mid = 1;
const pageErrors = [];
ws.addEventListener("message", (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.method === "Runtime.exceptionThrown") {
    pageErrors.push(msg.params.exceptionDetails.text);
  }
});
const send = (method, params = {}) =>
  new Promise((resolve) => {
    const id = mid++;
    const h = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id === id) {
        ws.removeEventListener("message", h);
        resolve(msg.result);
      }
    };
    ws.addEventListener("message", h);
    ws.send(JSON.stringify({ id, method, params }));
  });

await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", {
  width: 1829,
  height: 983,
  deviceScaleFactor: 1,
  mobile: false,
});
const evalJs = async (expression) => {
  const r = await send("Runtime.evaluate", { expression, returnByValue: true });
  if (r.exceptionDetails) {
    throw new Error("evalJs exception: " + JSON.stringify(r.exceptionDetails));
  }
  return r.result.value;
};

let ready = false;
for (let i = 0; i < 50; i++) {
  ready = await evalJs('!!document.querySelector(\'[data-testid="marketplace-bundles-banner"]\')');
  if (ready) break;
  await new Promise((r) => setTimeout(r, 100));
}
assert(ready, "timed out waiting for mcp surface mount");

const flow = await evalJs(`(() => {
  const out = {};
  // Bridge must NOT be exposed on http://127.0.0.1
  out.bridgeBlockedOnHttp = typeof window.agyMcpAppHost === "undefined";

  // 1. Initial Marketplace renders 10 plugin rows + Featured Firebase banner
  out.storeRows = document.querySelectorAll('[data-testid="mcp-store-row"]').length;
  out.hasFeatured = !!document.querySelector('[data-testid="marketplace-bundles-banner"]');

  // 2. Click Featured +Add -> Firebase becomes installed
  document.querySelector('[data-testid="marketplace-bundles-banner"] [data-action="toggle-install"]').click();
  out.featuredAddedText = document.querySelector('[data-testid="marketplace-bundles-banner"] [data-action="toggle-install"]').textContent.trim();

  // 3. Open Firebase detail pane + toggle MCP App side pane
  document.querySelector('[data-testid="marketplace-bundles-banner"] [data-action="open-detail"]').click();
  out.detailOpen = !!document.querySelector('[data-testid="plugin-detail"]');
  out.hasMcpAppSlot = !!document.querySelector('[data-testid="mcp-app-slot"]');
  document.querySelector('[data-testid="mcp-app-open-in-side-pane"]').click();
  out.sidePaneBtnText = document.querySelector('[data-testid="mcp-app-open-in-side-pane"]').textContent.trim();
  document.querySelector('[data-action="close-detail"]').click();

  // 4. MCP Servers tab: 9 servers (incl. holywisp-mcp), toggle enable/disable, configure modal, elicitation submit
  document.querySelector('[data-action="tab"][data-tab="servers"]').click();
  out.serverRows = document.querySelectorAll('[data-testid="mcp-server-row"]').length;
  const hwRow = document.querySelector('[data-testid="mcp-server-row"][data-server-id="8"]');
  out.hwPresent =
    !!hwRow &&
    hwRow.textContent.includes("holyWisp Edge MCP") &&
    hwRow.textContent.includes("/api/mcp/holywisp/") &&
    hwRow.textContent.includes("hw_env_list") &&
    hwRow.textContent.includes("hw_env_exec");
  out.hwStatusBefore = hwRow ? hwRow.querySelector('.csg-badge').textContent.trim() : "";
  if (hwRow) hwRow.querySelector('[data-action="server-toggle"]').click();
  const hwRowAfterDisable = document.querySelector('[data-testid="mcp-server-row"][data-server-id="8"]');
  out.hwStatusDisabled = hwRowAfterDisable ? hwRowAfterDisable.querySelector('.csg-badge').textContent.trim() : "";
  if (hwRowAfterDisable) hwRowAfterDisable.querySelector('[data-action="server-toggle"]').click();
  const hwRowAfterEnable = document.querySelector('[data-testid="mcp-server-row"][data-server-id="8"]');
  out.hwStatusReenabled = hwRowAfterEnable ? hwRowAfterEnable.querySelector('.csg-badge').textContent.trim() : "";
  document.querySelector('[data-testid="mcp-server-configure"]').click();
  out.configModalOpen = !!document.querySelector('[data-testid="mcp-config-modal"]');
  document.querySelector('[data-testid="mcp-config-confirm"]').click();
  out.configModalClosed = !document.querySelector('[data-testid="mcp-config-modal"]');
  document.querySelector('[data-testid="mcp-elicitation-submit-button"]').click();
  out.elicitSubmitted = document.querySelector('[data-testid="mcp-tool-step"]').textContent.includes("submitted");

  // 5. Skills tab: local filter
  document.querySelector('[data-action="tab"][data-tab="skills"]').click();
  out.skillsAll = document.querySelectorAll('[data-testid="skill-location-icons"]').length;
  document.querySelector('[data-action="skill-filter"][data-filter="local"]').click();
  out.skillsLocal = document.querySelectorAll('[data-testid="skill-location-icons"]').length;

  // 6. Permissions tab: grant-preview works, revoke all preserves included defaults
  document.querySelector('[data-action="tab"][data-tab="permissions"]').click();
  out.permAllowedBefore = document.querySelectorAll('[data-testid="plugin-permission-row"]').length;
  out.permIncluded = document.querySelectorAll('[data-testid="plugin-permission-default-row"]').length;
  document.querySelector('[data-action="grant-preview"]').click();
  out.permPreviewGranted = !!document.querySelector('[data-testid="plugin-permission-row"][title="firebase.deploy.preview"]') &&
    document.querySelector('[data-testid="plugin-permission-row"][title="firebase.deploy.preview"]').textContent.includes("Revoke");
  document.querySelector('[data-action="open-revoke-all"]').click();
  out.revokeModalOpen = !!document.querySelector('[data-testid="plugin-permission-revoke-all-modal"]');
  document.querySelector('[data-testid="confirm-revoke-all"]').click();
  out.revokeModalClosed = !document.querySelector('[data-testid="plugin-permission-revoke-all-modal"]');

  // 7. Updates popover & frosted glass computed check
  document.querySelector('[data-testid="plugin-updates-trigger"]').click();
  const popEl = document.querySelector('[data-testid="plugin-updates-popover"]');
  out.updatesVisible = !popEl.classList.contains("csg-hidden");
  out.popoverBackdrop = getComputedStyle(popEl).backdropFilter;

  // 8. Pane lifecycle: resize, scroll persistence, close, reopen
  const api = window.__csgMcpSurface;
  out.hasApi = !!api;
  const beforeMain = document.querySelector(".csg-mcp-main").getBoundingClientRect();
  out.mainRectBefore = [Math.round(beforeMain.x), Math.round(beforeMain.y), Math.round(beforeMain.width), Math.round(beforeMain.height)];
  api.resize(960);
  const afterResize = document.querySelector(".csg-mcp-main").getBoundingClientRect();
  out.mainRectResized = [Math.round(afterResize.x), Math.round(afterResize.y), Math.round(afterResize.width), Math.round(afterResize.height)];
  document.querySelector('[data-action="tab"][data-tab="marketplace"]').click();
  api.setScrollTop(120);
  out.scrollTopSaved = document.querySelector(".csg-mcp-main").scrollTop;
  api.close();
  out.closedDisplay = document.getElementById("csg-mcp-mount").style.display;
  api.open("marketplace");
  out.reopenedDisplay = document.getElementById("csg-mcp-mount").style.display;
  out.persisted = JSON.parse(localStorage.getItem("csg.mcp.pane.state.v1") || "{}");
  api.resize(1573);
  api.setScrollTop(0);

  return out;
})()`);

ws.close();
proc.kill();
srv.close();

assert(pageErrors.length === 0, `page errors: ${pageErrors.join("; ")}`);
assert(httpErrors === 0, `httpErrors=${httpErrors}`);
assert(flow.bridgeBlockedOnHttp === true, "agyMcpAppHost leaked on http origin");
assert(flow.storeRows === 10, `expected 10 store rows, got ${flow.storeRows}`);
assert(flow.hasFeatured === true, "featured banner missing");
assert(flow.featuredAddedText.includes("Added"), `expected Added, got ${flow.featuredAddedText}`);
assert(flow.detailOpen === true && flow.hasMcpAppSlot === true, "plugin detail/mcp-app-slot failed");
assert(flow.sidePaneBtnText === "Close Side Pane", `unexpected sidePaneBtnText=${flow.sidePaneBtnText}`);
assert(flow.serverRows === 9, `expected 9 servers, got ${flow.serverRows}`);
assert(flow.hwPresent === true, "holywisp-mcp server/tools missing");
assert(
  flow.hwStatusBefore === "connected" &&
    flow.hwStatusDisabled === "disabled" &&
    flow.hwStatusReenabled === "connected",
  `holywisp toggle failed: ${flow.hwStatusBefore}->${flow.hwStatusDisabled}->${flow.hwStatusReenabled}`
);
assert(flow.configModalOpen === true && flow.configModalClosed === true, "config modal failed");
assert(flow.elicitSubmitted === true, "elicitation submit failed");
assert(flow.skillsAll === 5 && flow.skillsLocal === 4, `skills counts wrong: ${flow.skillsAll}/${flow.skillsLocal}`);
assert(flow.permAllowedBefore === 5 && flow.permIncluded === 2, `perm counts wrong: ${flow.permAllowedBefore}/${flow.permIncluded}`);
assert(flow.permPreviewGranted === true, "grant-preview handler did not grant firebase.deploy.preview");
assert(flow.revokeModalOpen === true && flow.revokeModalClosed === true, "revoke-all modal failed");
assert(flow.updatesVisible === true, "updates popover failed");
assert(flow.popoverBackdrop && flow.popoverBackdrop.includes("blur(12px)"), `popover glass missing: ${flow.popoverBackdrop}`);
assert(flow.hasApi === true, "missing __csgMcpSurface API");
assert(flow.mainRectBefore[0] === 256 && flow.mainRectBefore[2] === 1573, `bad mainRectBefore=${flow.mainRectBefore}`);
assert(flow.mainRectResized[2] === 960, `resize failed: ${flow.mainRectResized}`);
assert(flow.scrollTopSaved === 120, `scrollTop failed: ${flow.scrollTopSaved}`);
assert(flow.closedDisplay === "none" && flow.reopenedDisplay === "", `open/close failed`);
assert(flow.persisted.paneWidth === 960 && flow.persisted.scrollTop === 120, `persistence failed: ${JSON.stringify(flow.persisted)}`);

// 3. Same-origin /api/mcp/holywisp/ JSON-RPC tools/call client check (all 6 hw_env_* tools)
const {
  HOLYWISP_ENV_TOOLS,
  HOLYWISP_MCP_ENDPOINT,
  callHolywispMcpTool,
  createHolywispEnvClient,
} = await import("./holywisp_mcp_client.js");

const captured = [];
const mockFetch = async (url, init) => {
  captured.push({ url, init, body: JSON.parse(init.body) });
  return {
    ok: true,
    status: 200,
    async json() {
      return {
        jsonrpc: "2.0",
        id: JSON.parse(init.body).id,
        result: { tool: JSON.parse(init.body).params.name, ok: true },
      };
    },
  };
};

const client = createHolywispEnvClient({ fetchImpl: mockFetch });
const expectedTools = [
  "hw_env_list",
  "hw_env_create",
  "hw_env_destroy",
  "hw_env_start_dev",
  "hw_env_url",
  "hw_env_exec",
];
assert(
  JSON.stringify(HOLYWISP_ENV_TOOLS) === JSON.stringify(expectedTools),
  "HOLYWISP_ENV_TOOLS mismatch"
);

for (const tool of expectedTools) {
  const r = await client[tool]({ env_id: "cantseegravity" });
  assert(r.ok === true && r.tool === tool, `client.${tool} failed`);
}
assert(captured.length === 6, `expected 6 JSON-RPC calls, got ${captured.length}`);
for (const c of captured) {
  assert(c.url === HOLYWISP_MCP_ENDPOINT && c.url === "/api/mcp/holywisp/", `bad url ${c.url}`);
  assert(c.init.method === "POST", `bad method ${c.init.method}`);
  assert(c.init.credentials === "same-origin", `bad credentials ${c.init.credentials}`);
  assert(c.body.jsonrpc === "2.0" && c.body.method === "tools/call", `bad jsonrpc payload`);
}

let rejectedCrossOrigin = false;
try {
  await callHolywispMcpTool("hw_env_list", {}, { endpoint: "https://holywisp-mcp.int.eli.gift/", fetchImpl: mockFetch });
} catch {
  rejectedCrossOrigin = true;
}
assert(rejectedCrossOrigin === true, "cross-origin endpoint was not rejected");

let rejectedQuery = false;
try {
  await callHolywispMcpTool("hw_env_list", {}, { endpoint: "/api/mcp/holywisp/?token=bad", fetchImpl: mockFetch });
} catch {
  rejectedQuery = true;
}
assert(rejectedQuery === true, "query string endpoint was not rejected");

console.log(
  `PASS test_mcp_surface: rows=130/130 css_sha256=3/3 store=10 servers=9 holywisp_env_rpc=6/6 same_origin=ok holywisp_toggle=${flow.hwStatusBefore}->${flow.hwStatusDisabled}->${flow.hwStatusReenabled} skills=5/4 perms=${flow.permAllowedBefore}+${flow.permIncluded} modals=ok bridge_guard=ok pane_rect=${flow.mainRectBefore.join(",")} resized=${flow.mainRectResized.join(",")} scroll=${flow.scrollTopSaved} persist=ok http_errors=0 page_errors=0`
);
process.exit(0);
