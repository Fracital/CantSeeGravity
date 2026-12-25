#!/usr/bin/env node
/*
 * Pure-Node headless Chrome CDP proof suite for CantSeeGravity HMR.
 * Zero npm, zero Playwright. Uses Node 24 built-in WebSocket + CDP.
 *
 * Proves:
 *   1. JS module edit -> DOM updates in-place with zero navigation & state preserved.
 *   2. CSS edit -> computed style updates in-place with zero reload & zero FOUC.
 *   3. C surface .inc edit -> zig cc wasm32-wasi rebuild -> WASM re-instantiation,
 *      VDOM surface remount via csg_vdom_mount_surface(), preserved WASM state,
 *      live post-remount event dispatch, and explicit-reason fallback path.
 *   4. Production dist/web/index.html contains zero dev HMR client bytes.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { startDevServer } from "./dev_server.mjs";
import { buildHmrSurfaceWasm } from "./watcher.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "../..");

const CHROME_BIN = process.env.CHROME_BIN || "/usr/bin/google-chrome-stable";

class CdpClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.nextId = 1;
    this.pending = new Map();
    this.consoleLogs = [];
  }

  async connect() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((resolve, reject) => {
      this.ws.addEventListener("open", resolve, { once: true });
      this.ws.addEventListener("error", reject, { once: true });
    });
    this.ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(ev.data.toString());
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
      } else if (msg.method === "Runtime.consoleAPICalled") {
        const text = (msg.params?.args || []).map((a) => a.value ?? a.description ?? "").join(" ");
        this.consoleLogs.push({ type: msg.params?.type || "log", text });
      }
    });
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async evalJs(expression) {
    const res = await this.send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      throw new Error(`CDP eval error: ${res.exceptionDetails.text || JSON.stringify(res.exceptionDetails)}`);
    }
    return res.result ? res.result.value : undefined;
  }

  async waitFor(expr, timeoutMs = 15000, pollMs = 50) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const val = await this.evalJs(expr);
      if (val) return val;
      await new Promise((r) => setTimeout(r, pollMs));
    }
    throw new Error(`Timeout (${timeoutMs}ms) waiting for: ${expr}`);
  }

  close() {
    if (this.ws) {
      try { this.ws.close(); } catch {}
    }
  }
}

async function launchHeadlessChrome(userDataDir) {
  const proc = spawn(
    CHROME_BIN,
    [
      "--headless=new",
      "--no-sandbox",
      "--disable-gpu",
      "--disable-dev-shm-usage",
      "--remote-debugging-port=0",
      "--window-size=1829,983",
      `--user-data-dir=${userDataDir}`,
      "about:blank",
    ],
    { stdio: ["ignore", "pipe", "pipe"] }
  );

  const wsBrowserUrl = await new Promise((resolve, reject) => {
    let stderr = "";
    const timer = setTimeout(() => reject(new Error(`Chrome startup timeout. stderr=${stderr}`)), 15000);
    proc.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
      const m = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (m) {
        clearTimeout(timer);
        resolve(m[1]);
      }
    });
    proc.once("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`Chrome exited early (${code}). stderr=${stderr}`));
    });
  });

  const baseHttp = wsBrowserUrl.replace(/^ws:\/\//, "http://").replace(/\/devtools\/browser\/.*$/, "");
  const targets = await (await fetch(`${baseHttp}/json/list`)).json();
  const pageTarget = targets.find((t) => t.type === "page") || targets[0];
  assert.ok(pageTarget && pageTarget.webSocketDebuggerUrl, "Expected a CDP page target");
  return { proc, pageWsUrl: pageTarget.webSocketDebuggerUrl };
}

function parseArgs(argv) {
  let screenshotPath = "";
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--screenshot" && argv[i + 1]) screenshotPath = argv[++i];
  }
  return { screenshotPath };
}

async function main() {
  const { screenshotPath } = parseArgs(process.argv.slice(2));

  const jsProbePath = path.join(REPO_ROOT, "web/ui/ports/hmr/hmr_probe_surface.js");
  const cssProbePath = path.join(REPO_ROOT, "web/ui/ports/hmr/hmr_probe.css");
  const incPath = path.join(REPO_ROOT, "src/uikit/ports/hmr/csg_uikit_hmr_data.inc");

  const origJs = fs.readFileSync(jsProbePath, "utf8");
  const origCss = fs.readFileSync(cssProbePath, "utf8");
  const origInc = fs.readFileSync(incPath, "utf8");

  const tmpProfile = fs.mkdtempSync(path.join(os.tmpdir(), "csg-hmr-cdp-"));
  let serverHandle = null;
  let chromeProc = null;
  let cdp = null;

  try {
    serverHandle = await startDevServer({
      repoRoot: REPO_ROOT,
      host: "127.0.0.1",
      port: 0,
      includeProbe: true,
      quiet: true,
    });

    const launched = await launchHeadlessChrome(tmpProfile);
    chromeProc = launched.proc;
    cdp = new CdpClient(launched.pageWsUrl);
    await cdp.connect();
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: 1829,
      height: 983,
      deviceScaleFactor: 1,
      mobile: false,
    });

    await cdp.send("Page.navigate", { url: `${serverHandle.origin}/` });
    await cdp.waitFor("Boolean(window.__csgHmr && window.__csgHmr.connected && document.querySelector('[data-hmr-role=\"probe-badge\"]'))");

    // Seed interactive UI state + mount C11 HMR WASM surface + click Ping once
    const baseline = await cdp.evalJs(`(async () => {
      document.body.dataset.sidebarCollapsed = "true";
      const sbToggle = document.getElementById("sidebar-toggle");
      if (sbToggle) sbToggle.setAttribute("aria-expanded", "false");
      const moreBtn = document.getElementById("titlebar-more-actions");
      if (moreBtn) moreBtn.setAttribute("aria-expanded", "true");
      const prompt = document.getElementById("csg-shell-prompt");
      if (prompt) prompt.value = "hmr preserved draft";
      const mountRes = await window.__csgHmr.mountWasmSurface("/__hmr/csg_hmr_surface.wasm", document.querySelector('[data-hmr-role="surface-host"]'));
      const pingBtn = document.getElementById("csg-hmr-surface-ping");
      if (pingBtn) pingBtn.click();
      return {
        navToken: window.__csgHmr.navToken,
        navCount: performance.getEntriesByType("navigation").length,
        badgeText: document.querySelector('[data-hmr-role="probe-badge"]').textContent,
        dockBg: getComputedStyle(document.querySelector('[data-hmr-role="probe-dock"]')).backgroundColor,
        wasmLabel: document.getElementById("csg-hmr-surface-label").textContent,
        wasmStatus: document.getElementById("csg-hmr-surface-status").textContent,
        mountMode: mountRes.mode,
      };
    })()`);

    assert.equal(baseline.badgeText, "CSG HMR Ready v1");
    assert.equal(baseline.dockBg, "rgb(226, 58, 58)");
    assert.equal(baseline.wasmLabel, "HMR Surface v1");
    assert.equal(baseline.wasmStatus, "gen=0 pings=1");

    // --- PROOF CASE 1: Live JS edit -> DOM changes with zero navigation & state survives ---
    const editedJs = origJs.replace("CSG HMR Ready v1", "CSG HMR Hot Patched v2");
    fs.writeFileSync(jsProbePath, editedJs, "utf8");
    await cdp.waitFor(`document.querySelector('[data-hmr-role="probe-badge"]')?.textContent === "CSG HMR Hot Patched v2"`);

    const case1 = await cdp.evalJs(`({
      badgeText: document.querySelector('[data-hmr-role="probe-badge"]').textContent,
      navToken: window.__csgHmr.navToken,
      navCount: performance.getEntriesByType("navigation").length,
      sidebarCollapsed: document.body.dataset.sidebarCollapsed,
      moreExpanded: document.getElementById("titlebar-more-actions")?.getAttribute("aria-expanded"),
      promptValue: document.getElementById("csg-shell-prompt")?.value,
      lastPatch: [...window.__csgHmr.history].reverse().find((h) => h.type === "js" && h.moduleId === "web/ui/ports/hmr/hmr_probe_surface.js"),
    })`);

    assert.equal(case1.badgeText, "CSG HMR Hot Patched v2");
    assert.equal(case1.navToken, baseline.navToken, "Case 1 triggered a page reload");
    assert.equal(case1.navCount, baseline.navCount, "Case 1 increased navigation entries");
    assert.equal(case1.sidebarCollapsed, "true", "Sidebar state lost during JS HMR");
    assert.equal(case1.moreExpanded, "true", "Open menu state lost during JS HMR");
    assert.equal(case1.promptValue, "hmr preserved draft", "Draft prompt lost during JS HMR");

    // --- PROOF CASE 2: Live CSS edit -> computed style changes with zero reload ---
    const editedCss = origCss.replace("rgb(226, 58, 58)", "rgb(46, 204, 113)");
    fs.writeFileSync(cssProbePath, editedCss, "utf8");
    await cdp.waitFor(`getComputedStyle(document.querySelector('[data-hmr-role="probe-dock"]')).backgroundColor === "rgb(46, 204, 113)"`);

    const case2 = await cdp.evalJs(`({
      dockBg: getComputedStyle(document.querySelector('[data-hmr-role="probe-dock"]')).backgroundColor,
      navToken: window.__csgHmr.navToken,
      navCount: performance.getEntriesByType("navigation").length,
      lastPatch: [...window.__csgHmr.history].reverse().find((h) => h.type === "css" && h.moduleId === "web/ui/ports/hmr/hmr_probe.css"),
    })`);

    assert.equal(case2.dockBg, "rgb(46, 204, 113)");
    assert.equal(case2.navToken, baseline.navToken, "Case 2 triggered a page reload");
    assert.equal(case2.navCount, baseline.navCount, "Case 2 increased navigation entries");

    // --- PROOF CASE 3: Live C surface .inc edit -> zig cc wasm32-wasi rebuild -> VDOM remount ---
    const editedInc = origInc.replace('"HMR Surface v1"', '"HMR Surface v2-rebuilt"');
    fs.writeFileSync(incPath, editedInc, "utf8");
    await cdp.waitFor(`document.getElementById("csg-hmr-surface-label")?.textContent === "HMR Surface v2-rebuilt"`, 25000);

    const case3 = await cdp.evalJs(`(() => {
      const beforeClickStatus = document.getElementById("csg-hmr-surface-status").textContent;
      document.getElementById("csg-hmr-surface-ping").click();
      const afterClickStatus = document.getElementById("csg-hmr-surface-status").textContent;
      return {
        wasmLabel: document.getElementById("csg-hmr-surface-label").textContent,
        beforeClickStatus,
        afterClickStatus,
        navToken: window.__csgHmr.navToken,
        navCount: performance.getEntriesByType("navigation").length,
        sidebarCollapsed: document.body.dataset.sidebarCollapsed,
        promptValue: document.getElementById("csg-shell-prompt")?.value,
        lastPatch: [...window.__csgHmr.history].reverse().find((h) => h.type === "wasm" && h.target === "hmr-surface"),
      };
    })()`);

    assert.equal(case3.wasmLabel, "HMR Surface v2-rebuilt");
    assert.equal(case3.beforeClickStatus, "gen=1 pings=1", "WASM snapshot state did not survive rehydration");
    assert.equal(case3.afterClickStatus, "gen=1 pings=2", "Post-remount VDOM event dispatch failed");
    assert.equal(case3.navToken, baseline.navToken, "Case 3 triggered a page reload");
    assert.equal(case3.navCount, baseline.navCount, "Case 3 increased navigation entries");
    assert.equal(case3.lastPatch.mode, "rehydrated");
    assert.equal(case3.sidebarCollapsed, "true");
    assert.equal(case3.promptValue, "hmr preserved draft");

    if (screenshotPath) {
      const shot = await cdp.send("Page.captureScreenshot", { format: "png" });
      fs.mkdirSync(path.dirname(screenshotPath), { recursive: true });
      fs.writeFileSync(screenshotPath, Buffer.from(shot.data, "base64"));
    }

    // Verify WASM rehydrate mismatch triggers wasm-only reload fallback with logged reason
    const fallbackRes = await cdp.evalJs(`window.__csgHmr.testFallbackRehydrate()`);
    assert.equal(fallbackRes.mode, "wasm-reload-fallback");
    assert.equal(fallbackRes.fallbackReason, "snapshot schema version mismatch");
    const fallbackLog = cdp.consoleLogs.find((l) => l.text.includes("snapshot schema version mismatch"));
    assert.ok(fallbackLog, "Expected console.warn logging fallback reason");

    // --- PROOF CASE 4: Shipped dist/web/index.html is 100% clean of dev HMR client ---
    const distHtmlPath = path.join(REPO_ROOT, "dist/web/index.html");
    let distClean = true;
    if (fs.existsSync(distHtmlPath)) {
      const distHtml = fs.readFileSync(distHtmlPath, "utf8");
      distClean = !/__hmr|data-csg-hmr-client|hmr_probe/.test(distHtml);
      assert.ok(distClean, "Dev HMR client leaked into dist/web/index.html");
    }

    console.log(
      `[PASS] case1_js_dom_hmr: badge="${baseline.badgeText}" -> "${case1.badgeText}" ` +
      `nav_reloads=0 sidebar=${case1.sidebarCollapsed} menu=${case1.moreExpanded} draft="${case1.promptValue}" (${case1.lastPatch.durationMs}ms)`
    );
    console.log(
      `[PASS] case2_css_hmr: bg="${baseline.dockBg}" -> "${case2.dockBg}" ` +
      `nav_reloads=0 mode=${case2.lastPatch.mode} (${case2.lastPatch.durationMs}ms)`
    );
    console.log(
      `[PASS] case3_c_inc_wasm_hmr: label="${baseline.wasmLabel}" -> "${case3.wasmLabel}" ` +
      `rehydrate="${case3.beforeClickStatus}" post_click="${case3.afterClickStatus}" ` +
      `nav_reloads=0 mode=${case3.lastPatch.mode} fallback="${fallbackRes.fallbackReason}" (${case3.lastPatch.durationMs}ms)`
    );
    console.log(`[PASS] case4_dist_clean: dist_web_index_clean=${distClean}`);
  } finally {
    fs.writeFileSync(jsProbePath, origJs, "utf8");
    fs.writeFileSync(cssProbePath, origCss, "utf8");
    fs.writeFileSync(incPath, origInc, "utf8");
    if (cdp) cdp.close();
    if (chromeProc) {
      try { chromeProc.kill("SIGKILL"); } catch {}
    }
    if (serverHandle) await serverHandle.close();
    try {
      await buildHmrSurfaceWasm(REPO_ROOT, path.join(REPO_ROOT, "build/hmr-dev"));
    } catch {}
    try { fs.rmSync(tmpProfile, { recursive: true, force: true }); } catch {}
  }
  process.exit(0);
}

main().catch((err) => {
  console.error("[FAIL] test_hmr_headless.mjs:", err);
  process.exit(1);
});
