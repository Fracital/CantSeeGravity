#!/usr/bin/env node
/*
 * Responsive Scaling & True Layout-Reflowing Zoom Audit (Wave 19 #1561 item 1).
 * Verifies against live https://cantseegravity.int.eli.gift/ across:
 *   - Viewports: 1280x720, 1440x900, 1829x983
 *   - Zoom levels: -2, 0, +1, +2 (via Ctrl+- / Ctrl+0 / Ctrl+=)
 * Checks:
 *   1. Zero horizontal overflow (scrollWidth <= clientWidth + 2) at every viewport
 *   2. Zero button overlap in titlebar/tabstrip and sidebar nav at every viewport
 *   3. True layout-reflowing zoom via document.documentElement.style.zoom (not font-size only)
 *   4. Zero uncaught exceptions across all resizes and zoom steps
 *
 * Usage:
 *   node parity/verify/verify_responsive_scaling.mjs [--url https://cantseegravity.int.eli.gift/]
 *
 * Outputs:
 *   parity/verify/responsive_scaling_report.json
 *   parity/verify/responsive_scaling_summary.md
 */

import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawn } from "node:child_process";

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, "parity", "verify");
const VIEWPORTS = [
  { name: "1280x720", width: 1280, height: 720 },
  { name: "1440x900", width: 1440, height: 900 },
  { name: "1829x983", width: 1829, height: 983 },
];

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

class CDPClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.id = 0;
    this.pending = new Map();
    this.loadResolver = null;
    this.exceptions = [];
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
      } else if (msg.method === "Runtime.exceptionThrown") {
        this.exceptions.push(msg.params?.exceptionDetails?.text || "exception");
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
  waitForLoad(timeoutMs = 20000) {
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
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "csg-resp-scale-"));
  const proc = spawn(
    chromeBin,
    [
      "--headless=new",
      "--no-sandbox",
      "--disable-gpu",
      "--disable-dev-shm-usage",
      "--remote-debugging-port=0",
      `--user-data-dir=${userDataDir}`,
      "--window-size=1829,983",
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
    await new Promise((r) => setTimeout(r, 150));
  }
  const cdp = new CDPClient(pageTarget.webSocketDebuggerUrl);
  await cdp.connect();
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  return {
    cdp,
    cleanup() {
      cdp.close();
      try { proc.kill("SIGKILL"); } catch {}
      try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
    },
  };
}

async function sendCtrlKey(cdp, key, code, vk) {
  await cdp.send("Input.dispatchKeyEvent", {
    type: "keyDown",
    modifiers: 2,
    key,
    code,
    text: key,
    unmodifiedText: key,
    windowsVirtualKeyCode: vk,
  });
  await cdp.send("Input.dispatchKeyEvent", {
    type: "keyUp",
    modifiers: 2,
    key,
    code,
    windowsVirtualKeyCode: vk,
  });
  await new Promise((r) => setTimeout(r, 200));
}

async function measureLayout(cdp) {
  const ev = await cdp.send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const docEl = document.documentElement;
      const zoomStyle = docEl.style.zoom || "";
      const zoomLevel = docEl.getAttribute("data-zoom-level") || "0";
      const fontScale = getComputedStyle(docEl).getPropertyValue("--app-font-scale").trim() || "1";
      const overflowX = Math.max(0, Math.round((docEl.scrollWidth - docEl.clientWidth) * 10) / 10);

      const checkGroupOverlap = (selector) => {
        const els = Array.from(document.querySelectorAll(selector)).filter((el) => {
          const cs = getComputedStyle(el);
          const r = el.getBoundingClientRect();
          return cs.display !== "none" && cs.visibility !== "hidden" && r.width > 1 && r.height > 1;
        });
        const overlaps = [];
        for (let i = 0; i < els.length; i++) {
          const a = els[i].getBoundingClientRect();
          for (let j = i + 1; j < els.length; j++) {
            const b = els[j].getBoundingClientRect();
            const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
            const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
            if (ox > 1.5 && oy > 1.5) {
              overlaps.push([els[i].id || els[i].getAttribute("aria-label") || i, els[j].id || els[j].getAttribute("aria-label") || j]);
            }
          }
        }
        return overlaps;
      };

      const headerOverlaps = checkGroupOverlap("#agy-browser-tabstrip button, #titlebar-pane button");
      const sidebarOverlaps = checkGroupOverlap("#sidebar-pane > div button[data-testid]");
      const composer = document.querySelector("#agent-input-box");
      const cr = composer ? composer.getBoundingClientRect() : null;
      const sb = document.querySelector("#sidebar-pane");
      const sr = sb ? sb.getBoundingClientRect() : null;
      return {
        clientW: docEl.clientWidth,
        scrollW: docEl.scrollWidth,
        overflowX,
        zoomStyle,
        zoomLevel,
        fontScale,
        headerOverlaps,
        sidebarOverlaps,
        composerRect: cr ? [Math.round(cr.left), Math.round(cr.top), Math.round(cr.width), Math.round(cr.height)] : null,
        sidebarW: sr ? Math.round(sr.width) : 0,
      };
    })()`,
  });
  return ev.result?.value || {};
}

async function main() {
  const urlFlagIdx = process.argv.indexOf("--url");
  const targetUrl =
    urlFlagIdx !== -1 && process.argv[urlFlagIdx + 1]
      ? process.argv[urlFlagIdx + 1]
      : "https://cantseegravity.int.eli.gift/";

  const browser = await launchChrome();
  const checks = [];
  const add = (name, seat, pass, detail) =>
    checks.push({ name, seat, status: pass ? "PASS" : "FAIL", detail });

  try {
    const navUrl = `${targetUrl}${targetUrl.includes("?") ? "&" : "?"}_resp=${Date.now()}`;
    await browser.cdp.send("Emulation.setDeviceMetricsOverride", {
      width: 1829,
      height: 983,
      deviceScaleFactor: 1,
      mobile: false,
    });
    const lp = browser.cdp.waitForLoad(20000);
    await browser.cdp.send("Page.navigate", { url: navUrl });
    await lp;
    await new Promise((r) => setTimeout(r, 1200));

    // 1. Check 3 viewports: 1280x720, 1440x900, 1829x983
    for (const vp of VIEWPORTS) {
      await browser.cdp.send("Emulation.setDeviceMetricsOverride", {
        width: vp.width,
        height: vp.height,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await new Promise((r) => setTimeout(r, 250));
      const m = await measureLayout(browser.cdp);
      const ok =
        m.overflowX <= 2 &&
        (m.headerOverlaps || []).length === 0 &&
        (m.sidebarOverlaps || []).length === 0 &&
        Boolean(m.composerRect && m.composerRect[2] > 200);
      add(
        `viewport_${vp.name}_zero_overflow_overlap`,
        "@ui-shell @ui-composer",
        ok,
        `clientW=${m.clientW} scrollW=${m.scrollW} overflowX=${m.overflowX} headerOverlaps=${JSON.stringify(m.headerOverlaps)} sidebarOverlaps=${JSON.stringify(m.sidebarOverlaps)} composer=${JSON.stringify(m.composerRect)}`
      );
    }

    // 2. True layout-reflowing zoom sweep at 1829x983: -2, 0, +1, +2
    await sendCtrlKey(browser.cdp, "0", "Digit0", 48);
    await sendCtrlKey(browser.cdp, "-", "Minus", 189);
    await sendCtrlKey(browser.cdp, "-", "Minus", 189);
    const zMinus2 = await measureLayout(browser.cdp);

    await sendCtrlKey(browser.cdp, "0", "Digit0", 48);
    const z0 = await measureLayout(browser.cdp);

    await sendCtrlKey(browser.cdp, "=", "Equal", 187);
    const zPlus1 = await measureLayout(browser.cdp);

    await sendCtrlKey(browser.cdp, "=", "Equal", 187);
    const zPlus2 = await measureLayout(browser.cdp);

    // Reset zoom back to 0
    await sendCtrlKey(browser.cdp, "0", "Digit0", 48);

    const zM2Num = parseFloat(zMinus2.zoomStyle || "1");
    const zP1Num = parseFloat(zPlus1.zoomStyle || "1");
    const zP2Num = parseFloat(zPlus2.zoomStyle || "1");

    const zoomReflowOk =
      zM2Num < 0.99 &&
      (z0.zoomStyle === "" || z0.zoomStyle === "1") &&
      zP1Num > 1.01 &&
      zP2Num > zP1Num &&
      zMinus2.fontScale === "1" &&
      zPlus2.fontScale === "1";
    add(
      "true_layout_reflow_style_zoom",
      "@ui-shell @shortcut-runtime @web",
      zoomReflowOk,
      `z(-2)=${zMinus2.zoomStyle} z(0)="${z0.zoomStyle}" z(+1)=${zPlus1.zoomStyle} z(+2)=${zPlus2.zoomStyle} fontScale=${zPlus2.fontScale}`
    );

    const zoomOverflowOk =
      zMinus2.overflowX <= 2 &&
      z0.overflowX <= 2 &&
      zPlus1.overflowX <= 2 &&
      zPlus2.overflowX <= 2 &&
      browser.cdp.exceptions.length === 0;
    add(
      "zoom_sweep_zero_overflow_and_exceptions",
      "@ui-shell @shortcut-runtime",
      zoomOverflowOk,
      `overflowX=[${zMinus2.overflowX},${z0.overflowX},${zPlus1.overflowX},${zPlus2.overflowX}] exc=${browser.cdp.exceptions.length}`
    );
  } finally {
    browser.cleanup();
  }

  const passCount = checks.filter((c) => c.status === "PASS").length;
  const failCount = checks.filter((c) => c.status === "FAIL").length;
  const report = {
    generated_at: new Date().toISOString(),
    target_url: targetUrl,
    summary: { total: checks.length, pass: passCount, fail: failCount },
    checks,
  };
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(
    path.join(OUT_DIR, "responsive_scaling_report.json"),
    JSON.stringify(report, null, 2) + "\n"
  );
  const md = [
    "# Responsive Scaling & Zoom Audit",
    "",
    `Summary: total=${checks.length} pass=${passCount} fail=${failCount}`,
    "",
    "| Check | Seat | Status | Detail |",
    "|---|---|---|---|",
    ...checks.map((c) => `| ${c.name} | ${c.seat} | ${c.status} | ${c.detail.replace(/\|/g, "/")} |`),
    "",
  ];
  fs.writeFileSync(path.join(OUT_DIR, "responsive_scaling_summary.md"), md.join("\n"));

  console.log(`Responsive Scaling Audit (${targetUrl}): total=${checks.length} pass=${passCount} fail=${failCount}`);
  for (const c of checks) {
    console.log(`  [${c.status}] ${c.name.padEnd(42)} (${c.seat}) ${c.detail}`);
  }
  process.exit(failCount > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
