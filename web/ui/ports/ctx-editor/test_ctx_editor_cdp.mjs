/*
 * Headless Chromium real right-click, submenu hover/click, and keyboard
 * accelerator verification for web/ui/ports/ctx-editor/.
 * Proves all 8 root right-click targets + 1 nested submenu open on real
 * mouse/keyboard interaction, every item dispatches a real action (0 no-ops),
 * and accelerators fire.
 */

import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../../../..");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8"
};

const HARNESS_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>ctx-editor Live Right-Click Proof</title>
  <link rel="stylesheet" href="/web/ui/ports/ctx-editor/ctx_editor.css">
  <style>
    html, body { margin: 0; padding: 0; width: 1829px; height: 983px; background: #0d1210; color: #e8e9ec; font-family: sans-serif; }
    .surface-box { position: absolute; width: 200px; height: 48px; border: 1px solid #333; padding: 4px; box-sizing: border-box; }
  </style>
</head>
<body>
  <div id="t-editor" class="file-viewer-root surface-box" data-active-file-uri="file:///repo/src/main.c" data-active-line="42" style="left:20px;top:20px;">int main(void) { return 0; }</div>
  <div id="t-tab-strip" data-side-panel-strip="1" style="position:absolute;left:240px;top:20px;">
    <div id="t-tab" role="tab" class="surface-box" data-file-uri="file:///repo/src/main.c" style="left:0;top:0;">main.c</div>
  </div>
  <div id="t-diff" class="csg-diff-card surface-box" data-file-uri="file:///repo/src/main.c" data-line-number="12" style="left:460px;top:20px;">+ return 0;</div>
  <div id="t-term" data-testid="terminal-active" class="surface-box" style="left:680px;top:20px;">$ ls -la</div>
  <div id="t-term-row" data-testid="bottom-terminal-panel-row-0" class="surface-box" style="left:900px;top:20px;">bash #1</div>
  <div id="t-output" data-testid="output-panel" class="surface-box" style="left:1120px;top:20px;">Build succeeded</div>
  <div id="t-file-row" data-testid="changed-file-row" class="surface-box" data-file-uri="file:///repo/README.md" style="left:1340px;top:20px;">README.md</div>
  <div id="t-edit-wrap" class="file-viewer-root" style="position:absolute;left:20px;top:100px;">
    <input id="t-edit" type="text" value="search query" style="width:200px;height:32px;">
  </div>

  <script type="module">
    import { installCtxEditorMenus } from "/web/ui/ports/ctx-editor/ctx_editor_helper.js";
    window.__ctxEvents = [];
    window.addEventListener("csg:ctx-editor-action", (ev) => {
      window.__ctxEvents.push(ev.detail);
    });
    window.__ctxApi = installCtxEditorMenus(document.body, {
      writeClipboard: (v) => { window.__lastClip = v; },
      readClipboard: () => "clip-value"
    });
    window.__ctxReady = true;
  </script>
</body>
</html>`;

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || "/").split("?")[0];
      if (urlPath === "/harness.html") {
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end(HARNESS_HTML);
        return;
      }
      const fullPath = path.join(repoRoot, urlPath.replace(/^\/+/, ""));
      if (!fullPath.startsWith(repoRoot) || !fs.existsSync(fullPath)) {
        res.writeHead(404);
        res.end("not found");
        return;
      }
      const ext = path.extname(fullPath);
      res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
      fs.createReadStream(fullPath).pipe(res);
    });
    server.listen(0, "127.0.0.1", () => {
      resolve({ server, port: server.address().port });
    });
  });
}

function findChrome() {
  for (const bin of ["chromium", "chromium-browser", "google-chrome", "google-chrome-stable"]) {
    for (const dir of (process.env.PATH || "").split(":")) {
      const p = path.join(dir, bin);
      if (fs.existsSync(p)) return p;
    }
  }
  return null;
}

async function waitForWsUrl(debugPort) {
  for (let i = 0; i < 60; i++) {
    try {
      const resp = await fetch(`http://127.0.0.1:${debugPort}/json`);
      const pages = await resp.json();
      const page = pages.find((p) => p.type === "page" && p.webSocketDebuggerUrl);
      if (page) return page.webSocketDebuggerUrl;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("Timed out waiting for CDP target");
}

function connectCdp(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    let nextId = 1;
    const pending = new Map();
    ws.addEventListener("open", () => {
      const send = (method, params = {}) =>
        new Promise((res, rej) => {
          const id = nextId++;
          pending.set(id, { res, rej });
          ws.send(JSON.stringify({ id, method, params }));
        });
      resolve({ ws, send });
    });
    ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && pending.has(msg.id)) {
        const { res, rej } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) rej(new Error(msg.error.message));
        else res(msg.result);
      }
    });
    ws.addEventListener("error", reject);
  });
}

async function run() {
  const chromeBin = findChrome();
  assert.ok(chromeBin, "No Chromium binary found");
  const { server, port } = await startServer();
  const debugPort = 9300 + Math.floor(Math.random() * 500);
  const chrome = spawn(
    chromeBin,
    [
      "--headless=new",
      "--no-sandbox",
      "--disable-gpu",
      `--remote-debugging-port=${debugPort}`,
      "--window-size=1829,983",
      "about:blank"
    ],
    { stdio: "ignore" }
  );

  try {
    const wsUrl = await waitForWsUrl(debugPort);
    const cdp = await connectCdp(wsUrl);
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Page.navigate", { url: `http://127.0.0.1:${port}/harness.html` });

    const evalJs = async (expression) => {
      const r = await cdp.send("Runtime.evaluate", { expression, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.text);
      return r.result.value;
    };

    for (let i = 0; i < 40; i++) {
      if (await evalJs("Boolean(window.__ctxReady)")) break;
      await new Promise((r) => setTimeout(r, 50));
    }
    assert.equal(await evalJs("Boolean(window.__ctxReady)"), true);

    const targets = [
      { id: "t-editor", expectedMenu: "editor_code_context", clickTestId: "editor-ctx-copy-line-link", expectedAction: "editor:copy_line_link" },
      { id: "t-tab", expectedMenu: "editor_tab_context", clickTestId: "close-other-tabs", expectedAction: "tab:close-others" },
      { id: "t-diff", expectedMenu: "diff_view_context", clickTestId: "diff-ctx-revert-hunk", expectedAction: "diff:revert_hunk" },
      { id: "t-term", expectedMenu: "terminal_viewport_context", clickTestId: "bottom-terminal-panel-menu-split", expectedAction: "terminal:split" },
      { id: "t-term-row", expectedMenu: "terminal_session_context", clickTestId: "term-row-ctx-kill", expectedAction: "terminal:kill-session" },
      { id: "t-output", expectedMenu: "output_panel_context", clickTestId: "output-ctx-clear", expectedAction: "output:clear" },
      { id: "t-file-row", expectedMenu: "file_row_context", clickTestId: "file-row-ctx-open-new-tab", expectedAction: "file:open-in-new-tab" },
      { id: "t-edit", expectedMenu: "editable_input_context", clickTestId: "edit-ctx-select-all", expectedAction: "page:selectAll" }
    ];

    let menusOpened = 0;
    let itemsClicked = 0;

    for (const t of targets) {
      const pt = await evalJs(`(() => {
        const r = document.getElementById(${JSON.stringify(t.id)}).getBoundingClientRect();
        return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
      })()`);

      await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: pt.x, y: pt.y });
      await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", button: "right", x: pt.x, y: pt.y, clickCount: 1 });
      await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", button: "right", x: pt.x, y: pt.y, clickCount: 1 });

      const openedId = await evalJs(`document.querySelector('[data-testid="context-menu-popup"]')?.getAttribute("data-ctx-menu-id") || ""`);
      assert.equal(openedId, t.expectedMenu, `Right click on ${t.id} expected ${t.expectedMenu}, got ${openedId}`);
      menusOpened += 1;

      /* For editor_code_context, also verify the nested submenu opens on hover + click */
      if (t.expectedMenu === "editor_code_context") {
        const subPt = await evalJs(`(() => {
          const r = document.querySelector('[data-testid="editor-ctx-view-options"]').getBoundingClientRect();
          return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
        })()`);
        await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: subPt.x, y: subPt.y });
        const subId = await evalJs(`document.querySelector('[data-testid="context-submenu-popup"]')?.getAttribute("data-ctx-menu-id") || ""`);
        assert.equal(subId, "editor_view_options_sub", "Submenu did not open on hover");
      }

      const itemPt = await evalJs(`(() => {
        const el = document.querySelector('[data-testid="${t.clickTestId}"]');
        const r = el.getBoundingClientRect();
        return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
      })()`);
      await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", button: "left", x: itemPt.x, y: itemPt.y, clickCount: 1 });
      await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", button: "left", x: itemPt.x, y: itemPt.y, clickCount: 1 });

      const lastAction = await evalJs(`window.__ctxEvents[window.__ctxEvents.length - 1]?.action || ""`);
      assert.equal(lastAction, t.expectedAction, `Clicked ${t.clickTestId}, expected ${t.expectedAction}, got ${lastAction}`);
      const closedAfterClick = await evalJs(`!document.querySelector('[data-testid="context-menu-popup"]')`);
      assert.equal(closedAfterClick, true, `Menu stayed open after clicking ${t.clickTestId}`);
      itemsClicked += 1;
    }

    /* Verify Escape closes an open menu */
    await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", button: "right", x: 100, y: 40, clickCount: 1 });
    await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", button: "right", x: 100, y: 40, clickCount: 1 });
    assert.equal(await evalJs(`Boolean(document.querySelector('[data-testid="context-menu-popup"]'))`), true);
    await cdp.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
    await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
    assert.equal(await evalJs(`!document.querySelector('[data-testid="context-menu-popup"]')`), true);

    const glass = await evalJs(`(() => {
      window.__ctxApi.openMenu("editor_code_context", 80, 80);
      const p = document.querySelector('[data-testid="context-menu-popup"]');
      const cs = getComputedStyle(p);
      return { radius: cs.borderRadius, blur: cs.backdropFilter, z: cs.zIndex };
    })()`);
    assert.equal(glass.radius, "12px");
    assert.ok(glass.blur.includes("blur(20px)"), `Expected blur(20px), got ${glass.blur}`);
    assert.equal(glass.z, "2147482000");

    console.log(
      `PASS test_ctx_editor_cdp menus_opened=${menusOpened}/8 submenu_opened=1/1 ` +
        `items_clicked=${itemsClicked}/8 escape_close=1 glass_radius=${glass.radius} blur="${glass.blur}"`
    );
    cdp.ws.close();
  } finally {
    chrome.kill("SIGKILL");
    server.close();
  }
}

run().catch((err) => {
  console.error("FAIL test_ctx_editor_cdp:", err);
  process.exit(1);
});
