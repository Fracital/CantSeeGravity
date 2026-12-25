#!/usr/bin/env node
/*
 * Headless Chromium E2E proof for web/ui/browser/ (Browser, Webview & Computer Actuator).
 * Verifies real click, wheel scroll, text insert, key dispatch, synthetic paste block,
 * PNG capturePage, script-jail Web Worker execution, dangerous-scheme block, and honest
 * DESIGN response for native OS ComputerSurfaceDriver verbs.
 */
import { spawn } from "node:child_process";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname));
const mime = { ".html": "text/html", ".css": "text/css", ".js": "application/javascript" };
const server = http.createServer((req, res) => {
  const p = path.join(root, req.url === "/" ? "index.html" : req.url.split("?")[0]);
  if (!fs.existsSync(p)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "Content-Type": mime[path.extname(p)] || "text/plain" });
  fs.createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const port = server.address().port;

const chromePath = [
  "/home/dev/.cache/ms-playwright/chromium-1243/chrome-linux64/chrome",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
].find((p) => fs.existsSync(p));
if (!chromePath) {
  console.error("FAIL: no headless Chromium binary found");
  server.close();
  process.exit(1);
}

const chrome = spawn(chromePath, [
  "--headless=new", "--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage",
  "--remote-debugging-port=0", "--window-size=1829,983", "about:blank",
], { stdio: ["ignore", "pipe", "pipe"] });

const wsUrl = await new Promise((resolve, reject) => {
  let buf = "";
  chrome.stderr.on("data", (d) => {
    buf += d.toString();
    const m = buf.match(/DevTools listening on (ws:\/\/[^\s]+)/);
    if (m) resolve(m[1]);
  });
  setTimeout(() => reject(new Error("Chrome DevTools timeout")), 8000);
});

const dbgPort = new URL(wsUrl).port;
const targets = await (await fetch(`http://127.0.0.1:${dbgPort}/json/list`)).json();
const pageWs = targets.find((t) => t.type === "page").webSocketDebuggerUrl;
const ws = new WebSocket(pageWs);
await new Promise((r) => ws.addEventListener("open", r));
let id = 1;
const send = (method, params = {}) => new Promise((resolve) => {
  const myId = id++;
  const h = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id === myId) { ws.removeEventListener("message", h); resolve(m.result); }
  };
  ws.addEventListener("message", h);
  ws.send(JSON.stringify({ id: myId, method, params }));
});

await send("Emulation.setDeviceMetricsOverride", { width: 1829, height: 983, deviceScaleFactor: 1, mobile: false });
await send("Page.enable");
await send("Page.navigate", { url: `http://127.0.0.1:${port}/index.html` });
await new Promise((r) => setTimeout(r, 500));

const evalRes = await send("Runtime.evaluate", {
  awaitPromise: true,
  returnByValue: true,
  expression: `(async () => {
    const iframe = document.getElementById('browser-webview-frame');
    const doc = iframe.contentDocument;
    const btn = doc.querySelector('[data-demo-btn]');
    const r = btn.getBoundingClientRect();
    const clickRes = await window.agyWcvBrowser.sendMouse('tab-1', { type: 'click', x: r.left + r.width/2, y: r.top + r.height/2 });
    const clickText = doc.querySelector('[data-click-status]').textContent;
    const scrollRes = await window.agyWcvBrowser.sendMouse('tab-1', { type: 'mouseWheel', x: 200, y: 200, deltaY: 220 });
    const typeRes = await window.agyWcvBrowser.insertText('tab-1', 'antigravity-e2e');
    const keyRes = await window.agyWcvBrowser.sendKey('tab-1', { key: 'Enter', code: 'Enter' });
    const blockedPaste = await window.agyWcvBrowser.sendKey('tab-1', { key: 'v', code: 'KeyV', metaKey: true });
    const shotRes = await window.agyWcvBrowser.capturePage('tab-1');
    const jailRes = await window.agyWcvBrowser.runScriptInJail('return 21 * 2;');
    const navBad = await window.agyWcvBrowser.navigate('tab-1', 'javascript:alert(1)');
    const compRes = window.agyComputerPreview.getPermissions();
    const panelEl = document.getElementById('browser-panel-root');
    const preRect = panelEl.getBoundingClientRect();
    window.agyWcvBrowser.resizePane(720);
    const resizedRect = panelEl.getBoundingClientRect();
    window.agyWcvBrowser.setPaneOpen(false);
    const closedHidden = panelEl.hidden === true;
    window.agyWcvBrowser.setPaneOpen(true);
    const reopenedVisible = panelEl.hidden === false;
    window.agyWcvBrowser.setTabStripScroll(48);
    const savedState = JSON.parse(localStorage.getItem('csg.browser.paneState') || '{}');
    window.agyWcvBrowser.resizePane(628.8);
    return {
      clickOk: clickRes.ok && clickText === 'Clicks: 1',
      scrollOk: scrollRes.ok,
      typeOk: typeRes.ok && typeRes.value === 'antigravity-e2e',
      keyOk: keyRes.ok,
      blockedPasteOk: !blockedPaste.ok && blockedPaste.blocked === true,
      shotOk: shotRes.ok && shotRes.dataUrl.startsWith('data:image/png;base64,') && shotRes.dataUrl.length > 500,
      shotBytes: shotRes.dataUrl ? shotRes.dataUrl.length : 0,
      jailOk: jailRes.ok && jailRes.result === 42,
      navBadBlocked: !navBad.ok && navBad.blocked === true,
      compDesignHonest: compRes.impl === 'DESIGN' && compRes.outcome === 'not_found',
      paneLifecycleOk: Math.abs(preRect.width - 628.8) < 0.5 && Math.abs(resizedRect.width - 720) < 0.5 &&
        closedHidden && reopenedVisible && savedState.widthPx === 720 && savedState.tabStripScrollLeft === 48,
      preRect: [Math.round(preRect.x * 10)/10, Math.round(preRect.y * 10)/10, Math.round(preRect.width * 10)/10, Math.round(preRect.height * 10)/10],
      resizedWidth: Math.round(resizedRect.width * 10)/10,
    };
  })()`,
});

const v = evalRes.result.value;
ws.close();
chrome.kill("SIGKILL");
server.close();

const checks = [
  "clickOk", "scrollOk", "typeOk", "keyOk", "blockedPasteOk",
  "shotOk", "jailOk", "navBadBlocked", "compDesignHonest", "paneLifecycleOk",
];
const failed = checks.filter((k) => !v || !v[k]);
if (failed.length) {
  console.error("FAIL test_browser_actuator:", JSON.stringify(v), "failed=", failed);
  process.exit(1);
}
console.log(`PASS test_browser_actuator click=1 scroll=ok type=ok key=ok paste_blocked=ok png_bytes=${v.shotBytes} jail=42 dangerous_scheme_blocked=ok computer_design=honest pane_rect=${JSON.stringify(v.preRect)} resize_w=${v.resizedWidth} persist=ok`);
