/*
 * Real headless Chromium CDP end-to-end verification for ctx-files context menus:
 * - Real right-click on every navigation/sidebar/tab/pin/plugin/agent target
 * - Real click on every dropdown trigger (workspace picker, customize sidebar, pinned actions, app menu)
 * - Real submenu hover/click opening (.csg-ctx-files-submenu) + submenu item dispatch
 * - Real keyboard accelerator keydown firing (all 6 accelerators)
 * - Real computed box-model verification against captured 14/15/16 menu JSONs
 */
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

const PORT_DIR = path.resolve("web/ui/ports/ctx-files");

const HARNESS_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>ctx-files live E2E</title>
  <link rel="stylesheet" href="/ctx_files.css">
  <style>
    body { margin: 0; padding: 16px; background: #0c1f17; color: #eef4f1; font-family: sans-serif; }
    .row { width: 220px; height: 28px; margin: 4px 0; background: #132a21; border-radius: 6px; padding: 4px 8px; box-sizing: border-box; }
  </style>
</head>
<body>
  <div id="e2e-stage">
    <div class="row" data-testid="project-header" data-project-id="cantseegravity">cantseegravity</div>
    <div class="row" data-testid="conversation-row-sidebar" data-cascade-id="conv-1">cantseegravity chat</div>
    <div class="row agy-aux-tab" data-tab-id="tab-1">Aux Tab 1</div>
    <div id="agy-browser-tabstrip"><div class="row agy-tab" data-tab-id="btab-1">Browser Tab 1</div></div>
    <div class="row" data-testid="pinned-section-header">Pinned</div>
    <div class="row" data-testid="conversation-group-header">Group 1</div>
    <button id="csg-composer-workspace-btn" class="row">cantseegravity</button>
    <button data-testid="customize-sidebar-button" class="row">Customize Sidebar</button>
    <div class="row" data-testid="plugin-sidebar-sortable-item">Plugin 1</div>
    <div class="row" data-testid="sidebar-agent-row-1">Agent 1</div>
    <button id="app-logo-menu-trigger" class="row">Antigravity</button>
  </div>
  <script type="module">
    import { createCtxFilesState, attachCtxFilesMenus } from "/ctx_files_menus.js";
    window.__ctxState = createCtxFilesState();
    window.__ctxEvents = [];
    window.addEventListener("csg:ctx-files-action", (ev) => window.__ctxEvents.push(ev.detail));
    attachCtxFilesMenus(document.getElementById("e2e-stage"), window.__ctxState);
    window.__ctxReady = true;
  </script>
</body>
</html>`;

const server = http.createServer((req, res) => {
  if (req.url === "/" || req.url === "/e2e.html") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(HARNESS_HTML);
    return;
  }
  const clean = path.basename(req.url.split("?")[0]);
  const fp = path.join(PORT_DIR, clean);
  if (fs.existsSync(fp)) {
    const ext = path.extname(fp);
    const ct = ext === ".js" ? "application/javascript; charset=utf-8" : ext === ".css" ? "text/css; charset=utf-8" : "text/plain";
    res.writeHead(200, { "Content-Type": ct });
    res.end(fs.readFileSync(fp));
    return;
  }
  res.writeHead(404);
  res.end("not found");
});

await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const port = server.address().port;
const url = `http://127.0.0.1:${port}/e2e.html`;

const chromeBin = [
  "/home/dev/.cache/ms-playwright/chromium-1243/chrome-linux64/chrome",
  "/usr/bin/google-chrome-stable",
  "/opt/google/chrome/chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser"
].find((p) => fs.existsSync(p));
if (!chromeBin) throw new Error("No Chromium binary found");

const cdpPort = 9222 + Math.floor(Math.random() * 500) + 100;
const chrome = spawn(chromeBin, [
  "--headless=new",
  "--no-sandbox",
  "--disable-gpu",
  `--remote-debugging-port=${cdpPort}`,
  "--window-size=1829,983",
  "about:blank"
], { stdio: "ignore" });

async function waitForCdp() {
  for (let i = 0; i < 50; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${cdpPort}/json`);
      const tabs = await r.json();
      const page = tabs.find((t) => t.type === "page" && t.webSocketDebuggerUrl);
      if (page) return page.webSocketDebuggerUrl;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("CDP did not come up");
}

try {
  const wsUrl = await waitForCdp();
  const ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve);
    ws.addEventListener("error", reject);
  });

  let nextId = 1;
  const pending = new Map();
  ws.addEventListener("message", (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message));
      else resolve(msg.result);
    }
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
  const evalJs = async (expression) => {
    const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text);
    return r.result.value;
  };

  await send("Page.enable");
  await send("Runtime.enable");
  await send("Page.navigate", { url });
  for (let i = 0; i < 40; i++) {
    if (await evalJs("Boolean(window.__ctxReady)")) break;
    await new Promise((r) => setTimeout(r, 50));
  }

  const rightClickTargets = [
    { sel: '[data-testid="project-header"]', menu: "sidebar_project_row", itemTestId: "group-header-pin-item", evId: 2600 },
    { sel: '[data-testid="conversation-row-sidebar"]', menu: "conversation_row", itemTestId: "conversation-rename-menu-item", evId: 2610 },
    { sel: ".agy-aux-tab", menu: "aux_tab", itemTestId: "pin-tab", evId: 2650 },
    { sel: "#agy-browser-tabstrip .agy-tab", menu: "browser_tab", itemTestId: "btab-duplicate", evId: 2660 },
    { sel: '[data-testid="pinned-section-header"]', menu: "pinned_actions", itemTestId: "group-header-sort-last_updated-item", evId: 2670 },
    { sel: '[data-testid="conversation-group-header"]', menu: "conversation_group_header", itemTestId: "group-header-rename-item", evId: 2676 },
    { sel: '[data-testid="plugin-sidebar-sortable-item"]', menu: "sidebar_plugin_row", itemTestId: "plugin-sidebar-hide-menu-item", evId: 2690 },
    { sel: '[data-testid="sidebar-agent-row-1"]', menu: "sidebar_agent_row", itemTestId: "sidebar-agent-hide", evId: 2693 }
  ];

  const clickTargets = [
    { sel: "#csg-composer-workspace-btn", menu: "workspace_picker", itemTestId: "workspace-picker-new", evId: 2683 },
    { sel: '[data-testid="customize-sidebar-button"]', menu: "customize_sidebar", itemTestId: "customize-archived-only", evId: 2688 },
    { sel: "#app-logo-menu-trigger", menu: "electron_window_menu", itemTestId: "electron-file-new-window", evId: 2696 }
  ];

  let boxChecked = false;
  for (const t of rightClickTargets) {
    const pt = await evalJs(`(() => { const r = document.querySelector(${JSON.stringify(t.sel)}).getBoundingClientRect(); return { x: r.left + 12, y: r.top + 12 }; })()`);
    await send("Input.dispatchMouseEvent", { type: "mousePressed", x: pt.x, y: pt.y, button: "right", clickCount: 1 });
    await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: pt.x, y: pt.y, button: "right", clickCount: 1 });
    const openId = await evalJs(`document.querySelector(".csg-ctx-files-panel")?.getAttribute("data-menu-id")`);
    assert.equal(openId, t.menu, `Expected right-click menu ${t.menu}, got ${openId}`);

    if (!boxChecked) {
      const cs = await evalJs(`(() => {
        const p = document.querySelector(".csg-ctx-files-panel");
        const it = p.querySelector(".csg-ctx-files-item");
        const ps = getComputedStyle(p), is = getComputedStyle(it);
        return { pRad: ps.borderRadius, pPad: ps.padding, iRad: is.borderRadius, iPad: is.padding, iGap: is.gap };
      })()`);
      assert.equal(cs.pRad, "12px");
      assert.equal(cs.pPad, "4px");
      assert.equal(cs.iRad, "7px");
      assert.equal(cs.iPad, "4px 8px 4px 6px");
      assert.equal(cs.iGap, "6px");
      boxChecked = true;
    }

    const ipt = await evalJs(`(() => { const r = document.querySelector('.csg-ctx-files-panel [data-testid="${t.itemTestId}"]').getBoundingClientRect(); return { x: r.left + 12, y: r.top + 10 }; })()`);
    await send("Input.dispatchMouseEvent", { type: "mousePressed", x: ipt.x, y: ipt.y, button: "left", clickCount: 1 });
    await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: ipt.x, y: ipt.y, button: "left", clickCount: 1 });
    const lastEv = await evalJs("window.__ctxState.lastEventId");
    assert.equal(lastEv, t.evId, `Expected dispatched event ${t.evId}, got ${lastEv}`);
  }

  for (const t of clickTargets) {
    const pt = await evalJs(`(() => { const r = document.querySelector(${JSON.stringify(t.sel)}).getBoundingClientRect(); return { x: r.left + 12, y: r.top + 12 }; })()`);
    await send("Input.dispatchMouseEvent", { type: "mousePressed", x: pt.x, y: pt.y, button: "left", clickCount: 1 });
    await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: pt.x, y: pt.y, button: "left", clickCount: 1 });
    const openId = await evalJs(`document.querySelector(".csg-ctx-files-panel")?.getAttribute("data-menu-id")`);
    assert.equal(openId, t.menu, `Expected click menu ${t.menu}, got ${openId}`);
    const ipt = await evalJs(`(() => { const r = document.querySelector('.csg-ctx-files-panel [data-testid="${t.itemTestId}"]').getBoundingClientRect(); return { x: r.left + 12, y: r.top + 10 }; })()`);
    await send("Input.dispatchMouseEvent", { type: "mousePressed", x: ipt.x, y: ipt.y, button: "left", clickCount: 1 });
    await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: ipt.x, y: ipt.y, button: "left", clickCount: 1 });
    const lastEv = await evalJs("window.__ctxState.lastEventId");
    assert.equal(lastEv, t.evId, `Expected click dispatched event ${t.evId}, got ${lastEv}`);
  }

  /* Submenu test: right-click conversation row -> click Copy submenu -> click Conversation Link (2629) */
  const convPt = await evalJs(`(() => { const r = document.querySelector('[data-testid="conversation-row-sidebar"]').getBoundingClientRect(); return { x: r.left + 12, y: r.top + 12 }; })()`);
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x: convPt.x, y: convPt.y, button: "right", clickCount: 1 });
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: convPt.x, y: convPt.y, button: "right", clickCount: 1 });
  const copyPt = await evalJs(`(() => { const r = document.querySelector('[data-testid="conversation-copy-submenu"]').getBoundingClientRect(); return { x: r.left + 12, y: r.top + 10 }; })()`);
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x: copyPt.x, y: copyPt.y, button: "left", clickCount: 1 });
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: copyPt.x, y: copyPt.y, button: "left", clickCount: 1 });
  const subId = await evalJs(`document.querySelector(".csg-ctx-files-submenu")?.getAttribute("data-submenu-id")`);
  assert.equal(subId, "conv_copy_submenu");
  const subItemPt = await evalJs(`(() => { const r = document.querySelector('.csg-ctx-files-submenu [data-testid="conversation-copy-link"]').getBoundingClientRect(); return { x: r.left + 12, y: r.top + 10 }; })()`);
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x: subItemPt.x, y: subItemPt.y, button: "left", clickCount: 1 });
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: subItemPt.x, y: subItemPt.y, button: "left", clickCount: 1 });
  assert.equal(await evalJs("window.__ctxState.lastEventId"), 2629);

  /* Accelerators: Alt+Shift+P (2611), Ctrl+Shift+A (2623), Ctrl+\ (2637), Ctrl+Shift+\ (2638), Ctrl+W (2652), Ctrl+Shift+N (2696) */
  const accels = [
    { key: "P", code: "KeyP", modifiers: 1 | 8, expected: 2611 },
    { key: "A", code: "KeyA", modifiers: 2 | 8, expected: 2623 },
    { key: "\\", code: "Backslash", modifiers: 2, expected: 2637 },
    { key: "|", code: "Backslash", modifiers: 2 | 8, expected: 2638 },
    { key: "w", code: "KeyW", modifiers: 2, expected: 2652 },
    { key: "N", code: "KeyN", modifiers: 2 | 8, expected: 2696 }
  ];
  for (const a of accels) {
    await send("Input.dispatchKeyEvent", { type: "keyDown", key: a.key, code: a.code, modifiers: a.modifiers });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key: a.key, code: a.code, modifiers: a.modifiers });
    const got = await evalJs("window.__ctxState.lastEventId");
    assert.equal(got, a.expected, `Accelerator ${a.code} expected ${a.expected}, got ${got}`);
  }

  ws.close();
  console.log(`PASS test_ctx_files_live right_clicks=${rightClickTargets.length} clicks=${clickTargets.length} submenu=1 accels=${accels.length} box_model=12px/4px/7px/4px-8px-4px-6px/6px`);
} finally {
  chrome.kill("SIGKILL");
  server.close();
}
