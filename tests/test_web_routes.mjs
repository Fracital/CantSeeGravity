#!/usr/bin/env node
// End-to-end headless Chromium verification of all 8 parity routes
// (web-design-system-0001..0008): direct resolution, WASM + view-state
// hydration, /plugins* -> /customizations* redirect, and clean reload.
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { spawn } from "node:child_process";

const ROOT = path.resolve("dist/web");
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".wasm": "application/wasm",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
};

const ROUTE_CASES = [
  { id: "web-design-system-0001", req: "/auth", expectPath: "/auth", expectKind: "auth", expectPanel: "7" },
  { id: "web-design-system-0002", req: "/oauth-callback", expectPath: "/oauth-callback", expectKind: "oauth-callback", expectPanel: "7" },
  { id: "web-design-system-0003", req: "/plugins", expectPath: "/customizations", expectKind: "panel", expectPanel: "2" },
  { id: "web-design-system-0004", req: "/plugins/", expectPath: "/customizations", expectKind: "panel", expectPanel: "2" },
  { id: "web-design-system-0005", req: "/plugins/browse", expectPath: "/customizations", expectKind: "panel", expectPanel: "2" },
  { id: "web-design-system-0006", req: "/plugins/installed", expectPath: "/customizations/installed", expectKind: "panel", expectPanel: "2" },
  { id: "web-design-system-0007", req: "/settings", expectPath: "/settings", expectKind: "modal", expectPanel: "7" },
  { id: "web-design-system-0008", req: "/settings-standalone", expectPath: "/settings-standalone", expectKind: "standalone", expectPanel: "7" },
];

const server = http.createServer((req, res) => {
  const urlPath = (req.url || "/").split("?")[0];
  let rel = urlPath === "/" ? "index.html" : urlPath.replace(/^\/+/, "");
  let full = path.join(ROOT, rel);
  if (fs.existsSync(full) && fs.statSync(full).isDirectory()) {
    full = path.join(full, "index.html");
  }
  if (!fs.existsSync(full)) {
    res.writeHead(404);
    res.end("not found");
    return;
  }
  const ext = path.extname(full);
  res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
  fs.createReadStream(full).pipe(res);
});

await new Promise((r) => server.listen(0, "127.0.0.1", r));
const port = server.address().port;
const base = `http://127.0.0.1:${port}`;

// 1. HTTP 200 check on all 8 route paths directly.
for (const tc of ROUTE_CASES) {
  const r = await fetch(`${base}${tc.req}`);
  assert.equal(r.status, 200, `${tc.id} (${tc.req}) HTTP ${r.status}`);
}

// 2. Headless Chromium CDP check: direct load + WASM hydration + reload.
const chromeBin = [
  "/usr/bin/brave-browser",
  "/usr/bin/chromium",
  "/usr/bin/google-chrome",
].find((p) => fs.existsSync(p));
assert.ok(chromeBin, "headless Chromium binary required");

const dbgPort = 19400 + Math.floor(Math.random() * 400);
const tmpDir = fs.mkdtempSync("/tmp/csg-routes-");
const proc = spawn(
  chromeBin,
  [
    "--headless=new",
    "--no-sandbox",
    "--disable-gpu",
    `--user-data-dir=${tmpDir}`,
    `--remote-debugging-port=${dbgPort}`,
    "about:blank",
  ],
  { stdio: "ignore" }
);

try {
  let wsUrl = null;
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 150));
    try {
      const list = await (await fetch(`http://127.0.0.1:${dbgPort}/json`)).json();
      const page = list.find((t) => t.type === "page");
      if (page?.webSocketDebuggerUrl) {
        wsUrl = page.webSocketDebuggerUrl;
        break;
      }
    } catch (_) {}
  }
  assert.ok(wsUrl, "CDP websocket unavailable");

  const ws = new WebSocket(wsUrl);
  await new Promise((r, j) => {
    ws.onopen = r;
    ws.onerror = j;
  });

  let id = 1;
  const exceptions = [];
  const waiters = new Map();
  ws.addEventListener("message", (ev) => {
    const d = JSON.parse(ev.data);
    if (d.method === "Runtime.exceptionThrown") {
      exceptions.push(d.params?.exceptionDetails?.text || "exception");
    }
    if (d.id && waiters.has(d.id)) {
      const { resolve, reject } = waiters.get(d.id);
      waiters.delete(d.id);
      if (d.error) reject(new Error(d.error.message));
      else resolve(d.result);
    }
  });

  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const myId = id++;
      waiters.set(myId, { resolve, reject });
      ws.send(JSON.stringify({ id: myId, method, params }));
    });

  await send("Page.enable");
  await send("Runtime.enable");

  async function readState() {
    let lastVal = null;
    for (let i = 0; i < 120; i++) {
      const res = await send("Runtime.evaluate", {
        returnByValue: true,
        expression: `(() => ({
          pathname: window.location.pathname,
          route: document.documentElement.dataset.csgRoute || "",
          kind: document.documentElement.dataset.csgRouteKind || "",
          panel: document.documentElement.dataset.csgPanel || "",
          hydrated: document.getElementById("root")?.dataset?.csgHydrated || "",
          theme: document.body?.dataset?.agyTheme || "",
          wasmRoot: window.CSGRuntime?.rootEl?.id || "",
          wasmNodes: window.CSGRuntime?.nodes?.size || 0,
          uiModules: window.CSGUiModules?.count || 0,
          allocs: window.CSGRuntime ? window.CSGRuntime.exports.csg_wasm_alloc_count() : -1
        }))()`,
      });
      const v = res.result?.value;
      lastVal = v;
      if (v && v.hydrated === "1" && v.allocs === 0 && v.wasmNodes > 0) return v;
      await new Promise((r) => setTimeout(r, 100));
    }
    throw new Error(`timed out waiting for route + WASM hydration: ${JSON.stringify(lastVal)} exceptions=${JSON.stringify(exceptions)}`);
  }

  for (const tc of ROUTE_CASES) {
    await send("Page.navigate", { url: `${base}${tc.req}` });
    const first = await readState();
    assert.equal(first.pathname, tc.expectPath, `${tc.id} pathname`);
    assert.equal(first.route, tc.expectPath, `${tc.id} dataset.csgRoute`);
    assert.equal(first.kind, tc.expectKind, `${tc.id} dataset.csgRouteKind`);
    assert.equal(first.panel, tc.expectPanel, `${tc.id} dataset.csgPanel`);
    assert.equal(first.allocs, 0, `${tc.id} wasm allocs`);

    // Reload and verify state persists cleanly.
    await send("Page.reload", { ignoreCache: true });
    const afterReload = await readState();
    assert.equal(afterReload.pathname, tc.expectPath, `${tc.id} reload pathname`);
    assert.equal(afterReload.route, tc.expectPath, `${tc.id} reload route`);
    assert.equal(afterReload.kind, tc.expectKind, `${tc.id} reload kind`);
    assert.equal(afterReload.panel, tc.expectPanel, `${tc.id} reload panel`);
    assert.equal(afterReload.allocs, 0, `${tc.id} reload allocs`);
  }

  assert.equal(exceptions.length, 0, `unexpected page exceptions: ${exceptions.join("; ")}`);
  ws.close();
  console.log(
    `[PASS] test_web_routes.mjs routes=${ROUTE_CASES.length}/${ROUTE_CASES.length} reload=ok allocs=0 exceptions=0`
  );
} finally {
  proc.kill("SIGKILL");
  fs.rmSync(tmpDir, { recursive: true, force: true });
  server.close();
}
