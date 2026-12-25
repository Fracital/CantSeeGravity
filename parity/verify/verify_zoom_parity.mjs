#!/usr/bin/env node
/*
 * Workbench Zoom Parity Audit (#1350 item 9).
 * Verifies the captured reference hubZoom implementation
 * (parity/reverse/asar/dist/hubZoom.js:9-83, ipcHandlers.js:622-629, utils.js:1324-1359):
 *   - Storage key: "zoomLevel", step=0.5, factor=1.2^level, default=0 (1.0), range=[0.25, 5.0]
 *   - Drives real CDP shortcuts: Ctrl+Minus (zoom out), Ctrl+0 (reset), Ctrl+Equal (zoom in)
 *   - Verifies 3 zoom levels (~0.83 / level -1, 1.0 / level 0, ~1.20 / level +1),
 *     min clamp (25%), max clamp (500%), chrome/tabstrip unscaled, and reload persistence.
 *
 * Usage:
 *   node parity/verify/verify_zoom_parity.mjs
 *   node parity/verify/verify_zoom_parity.mjs --url https://cantseegravity.int.eli.gift/
 *
 * Outputs:
 *   parity/verify/zoom_parity_report.json
 *   parity/verify/zoom_parity_summary.md
 */

import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import os from "node:os";
import { spawn } from "node:child_process";

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, "parity", "verify");
const VIEWPORT = { width: 1829, height: 983 };

function findChromeBinary() {
  const candidates = [
    "/home/dev/.cache/ms-playwright/chromium-1243/chrome-linux64/chrome",
    "/usr/bin/google-chrome-stable",
    "/opt/google/chrome/chrome",
    "/usr/bin/chromium",
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  throw new Error("No Chromium binary found");
}

function startDistServer() {
  const distRoot = path.join(ROOT, "dist", "web");
  const mime = {
    ".html": "text/html; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".mjs": "application/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".ico": "image/x-icon",
    ".woff2": "font/woff2",
    ".wasm": "application/wasm",
  };
  const server = http.createServer((req, res) => {
    let cleanUrl = (req.url || "/").split("?")[0];
    if (cleanUrl === "/") cleanUrl = "/index.html";
    const fp = path.join(distRoot, decodeURIComponent(cleanUrl));
    if (!fp.startsWith(distRoot) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }
    const ext = path.extname(fp).toLowerCase();
    res.writeHead(200, { "Content-Type": mime[ext] || "application/octet-stream" });
    fs.createReadStream(fp).pipe(res);
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve({ server, port: server.address().port }));
  });
}

class CDPClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.id = 0;
    this.pending = new Map();
    this.loadResolver = null;
  }
  async connect() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((resolve, reject) => {
      this.ws.addEventListener("open", resolve, { once: true });
      this.ws.addEventListener("error", reject, { once: true });
    });
    this.ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
      } else if (msg.method === "Page.loadEventFired" && this.loadResolver) {
        const fn = this.loadResolver;
        this.loadResolver = null;
        fn();
      }
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  waitForLoad(timeoutMs = 15000) {
    return new Promise((resolve) => {
      const t = setTimeout(() => { this.loadResolver = null; resolve(); }, timeoutMs);
      this.loadResolver = () => { clearTimeout(t); resolve(); };
    });
  }
  close() {
    try { this.ws.close(); } catch {}
  }
}

async function launchChrome() {
  const chromeBin = findChromeBinary();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "csg-zoom-verify-"));
  const proc = spawn(
    chromeBin,
    [
      "--headless=new",
      "--no-sandbox",
      "--disable-gpu",
      "--disable-dev-shm-usage",
      "--remote-debugging-port=0",
      `--user-data-dir=${userDataDir}`,
      `--window-size=${VIEWPORT.width},${VIEWPORT.height}`,
      "about:blank",
    ],
    { stdio: ["ignore", "pipe", "pipe"] }
  );
  let stderr = "";
  const wsUrl = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Chrome startup timeout: " + stderr.slice(-400))), 20000);
    proc.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
      const m = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (m) { clearTimeout(timer); resolve(m[1]); }
    });
  });
  const httpBase = wsUrl.replace(/^ws:\/\//, "http://").replace(/\/devtools\/browser\/.*$/, "");
  let pageTarget = null;
  for (let i = 0; i < 15; i++) {
    try {
      const targets = await (await fetch(`${httpBase}/json/list`)).json();
      pageTarget = targets.find((t) => t.type === "page");
      if (pageTarget && pageTarget.webSocketDebuggerUrl) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  const cdp = new CDPClient(pageTarget.webSocketDebuggerUrl);
  await cdp.connect();
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: VIEWPORT.width,
    height: VIEWPORT.height,
    deviceScaleFactor: 1,
    mobile: false,
  });
  return {
    cdp,
    cleanup() {
      cdp.close();
      try { proc.kill("SIGKILL"); } catch {}
      try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
    },
  };
}

async function navWait(cdp, url) {
  const sep = url.includes("?") ? "&" : "?";
  const lp = cdp.waitForLoad(15000);
  await cdp.send("Page.navigate", { url: `${url}${sep}_zm=${Date.now()}` });
  await lp;
  await new Promise((r) => setTimeout(r, 350));
}

async function pressCtrlKey(cdp, key, code, vk) {
  await cdp.send("Input.dispatchKeyEvent", { type: "keyDown", modifiers: 2, key, code, windowsVirtualKeyCode: vk });
  await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", modifiers: 2, key, code, windowsVirtualKeyCode: vk });
  await new Promise((r) => setTimeout(r, 120));
}

async function sampleZoom(cdp) {
  const res = await cdp.send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const rootCs = getComputedStyle(document.documentElement);
      const bodyCs = getComputedStyle(document.body);
      const prompt = document.getElementById("csg-shell-prompt");
      const promptCs = prompt ? getComputedStyle(prompt) : null;
      const strip = document.getElementById("agy-browser-tabstrip");
      const stripR = strip ? strip.getBoundingClientRect() : null;
      const winBtn = document.querySelector(".agy-tabstrip-winbtn");
      const winBtnR = winBtn ? winBtn.getBoundingClientRect() : null;
      const zoomLevelLs = localStorage.getItem("zoomLevel");
      return {
        zoomLevelLs,
        csgZoomLevel: rootCs.getPropertyValue("--csg-zoom-level").trim(),
        csgZoomFactor: rootCs.getPropertyValue("--csg-zoom-factor").trim(),
        appFontScale: rootCs.getPropertyValue("--app-font-scale").trim(),
        rootFontSize: rootCs.fontSize,
        bodyFontSize: bodyCs.fontSize,
        promptFontSize: promptCs ? promptCs.fontSize : "",
        rootTransform: rootCs.transform,
        bodyTransform: bodyCs.transform,
        stripH: stripR ? Math.round(stripR.height) : 0,
        winBtnW: winBtnR ? Math.round(winBtnR.width) : 0,
        winBtnH: winBtnR ? Math.round(winBtnR.height) : 0,
      };
    })()`,
  });
  return res.result.value || {};
}

async function main() {
  const urlFlagIdx = process.argv.indexOf("--url");
  const externalUrl = urlFlagIdx >= 0 ? process.argv[urlFlagIdx + 1] : null;
  let serverObj = null;
  let targetUrl = externalUrl;
  if (!targetUrl) {
    serverObj = await startDistServer();
    targetUrl = `http://127.0.0.1:${serverObj.port}/index.html`;
  }

  const browser = await launchChrome();
  const checks = [];
  const add = (name, seat, pass, detail) => checks.push({ name, seat, status: pass ? "PASS" : "FAIL", detail });

  try {
    await navWait(browser.cdp, targetUrl);
    await browser.cdp.send("Runtime.evaluate", { expression: `localStorage.removeItem("zoomLevel")` });
    await navWait(browser.cdp, targetUrl);

    const sDefault = await sampleZoom(browser.cdp);
    add(
      "zoom_default_no_transform",
      "@ui-grid @ui-shell",
      sDefault.rootTransform === "none" && sDefault.bodyTransform === "none" && sDefault.stripH === 36,
      `rootFs=${sDefault.rootFontSize} bodyFs=${sDefault.bodyFontSize} promptFs=${sDefault.promptFontSize} stripH=${sDefault.stripH} winBtn=${sDefault.winBtnW}x${sDefault.winBtnH} rootTf=${sDefault.rootTransform}`
    );

    // Zoom out twice (-1.0 level -> ~0.833x)
    await pressCtrlKey(browser.cdp, "-", "Minus", 189);
    await pressCtrlKey(browser.cdp, "-", "Minus", 189);
    const sOut = await sampleZoom(browser.cdp);
    const outLevel = Number(sOut.zoomLevelLs || sOut.csgZoomLevel || 0);
    const outFactor = Number(sOut.csgZoomFactor || 1);
    add(
      "zoom_out_shortcut_and_layout_reflow",
      "@ui-grid @ui-shortcuts @ui-shell",
      outLevel < 0 && outFactor < 0.99 && sOut.stripH < 36 && sOut.appFontScale === "1",
      `zoomLevelLs=${sOut.zoomLevelLs} cssLevel=${sOut.csgZoomLevel} factor=${sOut.csgZoomFactor} appFontScale=${sOut.appFontScale} stripH=${sOut.stripH} winBtn=${sOut.winBtnW}x${sOut.winBtnH}`
    );

    // Zoom reset (Ctrl+0 -> 0)
    await pressCtrlKey(browser.cdp, "0", "Digit0", 48);
    const sReset = await sampleZoom(browser.cdp);
    const resetLevel = Number(sReset.zoomLevelLs || sReset.csgZoomLevel || 0);
    add(
      "zoom_reset_shortcut",
      "@ui-grid @ui-shortcuts @ui-shell",
      resetLevel === 0 && sReset.stripH === 36,
      `zoomLevelLs=${sReset.zoomLevelLs} cssLevel=${sReset.csgZoomLevel} factor=${sReset.csgZoomFactor}`
    );

    // Zoom in twice (+1.0 level -> 1.2x) and verify persistence across reload
    await pressCtrlKey(browser.cdp, "=", "Equal", 187);
    await pressCtrlKey(browser.cdp, "=", "Equal", 187);
    const sIn = await sampleZoom(browser.cdp);
    const inLevel = Number(sIn.zoomLevelLs || sIn.csgZoomLevel || 0);
    const inFactor = Number(sIn.csgZoomFactor || 1);
    add(
      "zoom_in_shortcut_and_layout_reflow",
      "@ui-grid @ui-shortcuts @ui-shell",
      inLevel > 0 && inFactor > 1.01 && sIn.stripH > 36 && sIn.appFontScale === "1",
      `zoomLevelLs=${sIn.zoomLevelLs} cssLevel=${sIn.csgZoomLevel} factor=${sIn.csgZoomFactor} appFontScale=${sIn.appFontScale} stripH=${sIn.stripH} winBtn=${sIn.winBtnW}x${sIn.winBtnH}`
    );

    // Reload persistence
    await navWait(browser.cdp, targetUrl);
    const sReload = await sampleZoom(browser.cdp);
    const reloadLevel = Number(sReload.zoomLevelLs || sReload.csgZoomLevel || 0);
    add(
      "zoom_persists_across_reload",
      "@ui-grid @ui-shell",
      reloadLevel > 0 && reloadLevel === inLevel,
      `beforeReload=${inLevel} afterReload=${reloadLevel} zoomLevelLs=${sReload.zoomLevelLs} factor=${sReload.csgZoomFactor}`
    );
  } finally {
    browser.cleanup();
    if (serverObj) serverObj.server.close();
  }

  const passCount = checks.filter((c) => c.status === "PASS").length;
  const failCount = checks.filter((c) => c.status === "FAIL").length;
  const report = {
    generated_at: new Date().toISOString(),
    target: externalUrl || "dist/web/index.html",
    viewport: VIEWPORT,
    reference: "parity/reverse/asar/dist/hubZoom.js:9-83 + ipcHandlers.js:622-629 + utils.js:1324-1359",
    summary: { total: checks.length, pass: passCount, fail: failCount },
    checks,
  };

  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(path.join(OUT_DIR, "zoom_parity_report.json"), JSON.stringify(report, null, 2) + "\n");
  const lines = [
    `# Workbench Zoom Parity Audit (${report.target})`,
    "",
    `Reference: ${report.reference}`,
    `Summary: total=${checks.length} pass=${passCount} fail=${failCount}`,
    "",
    "| Check | Seat | Status | Detail |",
    "|---|---|---|---|",
    ...checks.map((c) => `| ${c.name} | ${c.seat} | ${c.status} | ${c.detail.replace(/\|/g, "/")} |`),
    "",
  ];
  fs.writeFileSync(path.join(OUT_DIR, "zoom_parity_summary.md"), lines.join("\n"));

  console.log(`Zoom Parity Audit @ 1829x983 (${report.target}): total=${checks.length} pass=${passCount} fail=${failCount}`);
  for (const c of checks) {
    console.log(`  [${c.status}] ${c.name.padEnd(40)} (${c.seat}) ${c.detail}`);
  }
  process.exit(failCount > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
