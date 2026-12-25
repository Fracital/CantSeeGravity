#!/usr/bin/env node
/*
 * Frosted Glass Hard Gate (#1304 item 6).
 * Reads computed backdrop-filter, background-color alpha, border alpha, border-width,
 * border-radius, and box-shadow on the live page (or local dist/web) at 1829x983
 * and compares each glass surface against captured parity/css/stylesheets/live.css.
 *
 * Usage:
 *   node parity/verify/verify_glass_surfaces.mjs
 *   node parity/verify/verify_glass_surfaces.mjs --url https://cantseegravity.int.eli.gift/
 *
 * Outputs:
 *   parity/verify/glass_surfaces_report.json
 *   parity/verify/glass_surfaces_summary.md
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
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "csg-glass-verify-"));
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

function parseAlpha(cssColor) {
  const s = String(cssColor || "").trim();
  if (!s || s === "transparent") return 0;
  const slash = s.match(/\/\s*([\d.]+)\s*\)/);
  if (slash) return Number(slash[1]);
  const rgba = s.match(/^rgba\(\s*[\d.]+\s*,\s*[\d.]+\s*,\s*[\d.]+\s*,\s*([\d.]+)\s*\)$/i);
  if (rgba) return Number(rgba[1]);
  if (/^rgb\(/i.test(s) || /^color\(/i.test(s)) return 1;
  return -1;
}

function parseBlurPx(bf) {
  const m = String(bf || "").match(/blur\(\s*([\d.]+)px\s*\)/i);
  return m ? Number(m[1]) : 0;
}

async function clickSel(cdp, sel) {
  const res = await cdp.send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const el = document.querySelector(${JSON.stringify(sel)});
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { cx: Math.round(r.left + r.width / 2), cy: Math.round(r.top + r.height / 2), w: Math.round(r.width), h: Math.round(r.height) };
    })()`,
  });
  const pt = res.result.value;
  if (!pt || pt.w <= 0 || pt.h <= 0) return false;
  await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: pt.cx, y: pt.cy, button: "left", clickCount: 1 });
  await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: pt.cx, y: pt.cy, button: "left", clickCount: 1 });
  await new Promise((r) => setTimeout(r, 150));
  return true;
}

async function pressEsc(cdp) {
  await cdp.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await new Promise((r) => setTimeout(r, 100));
}

async function sampleEl(cdp, sel) {
  const res = await cdp.send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const el = document.querySelector(${JSON.stringify(sel)});
      if (!el) return null;
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return {
        rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)],
        backdrop: cs.backdropFilter || cs.webkitBackdropFilter || "none",
        bg: cs.backgroundColor,
        borderColor: cs.borderTopColor,
        borderWidth: cs.borderTopWidth,
        radius: cs.borderTopLeftRadius,
        shadow: cs.boxShadow,
      };
    })()`,
  });
  return res.result.value;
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

  try {
    const sep = targetUrl.includes("?") ? "&" : "?";
    const lp = browser.cdp.waitForLoad(15000);
    await browser.cdp.send("Page.navigate", { url: `${targetUrl}${sep}_gl=${Date.now()}` });
    await lp;
    await browser.cdp.send("Runtime.evaluate", {
      awaitPromise: true,
      expression: `(async () => { if (document.fonts && document.fonts.ready) await document.fonts.ready; })()`,
    });
    await new Promise((r) => setTimeout(r, 300));

    const specs = [
      {
        name: "frosted_chat_bar_composer_card",
        seat: "@ui-composer @ui-assets @ui-shell",
        sel: "#agent-input-box",
        ref: "parity/css/stylesheets/live.css:2273-2285",
        minBlur: 8,
        maxBlur: 14,
        requireTranslucentBg: true,
        requireBorderPx: "1px",
        requireShadow: true,
      },
      {
        name: "sidebar_frosted_glass",
        seat: "@ui-sidebar @ui-assets @ui-shell",
        sel: "#sidebar-pane",
        ref: "parity/css/stylesheets/live.css:2252-2257",
        minBlur: 10,
        maxBlur: 22,
        requireTranslucentBg: true,
      },
      {
        name: "tabstrip_frosted_glass",
        seat: "@tabstrip-port @ui-assets",
        sel: "#agy-browser-tabstrip",
        ref: "parity/css/stylesheets/live.css:4680-4681",
        minBlur: 18,
        maxBlur: 26,
        requireTranslucentBg: true,
      },
      {
        name: "account_menu_popover_glass",
        seat: "@ui-accounts @ui-menus",
        trigger: "#sidebar-account-footer-button",
        sel: "#agy-account-menu",
        ref: "parity/css/stylesheets/live.css:245-261",
        minBlur: 8,
        maxBlur: 24,
        requireTranslucentBg: true,
        requireBorderPx: "1px",
        requireShadow: true,
      },
      {
        name: "composer_model_picker_glass",
        seat: "@ui-menus @ui-modelpop",
        trigger: 'button[aria-label^="Select model"]',
        sel: '[role="menu"]',
        ref: "parity/css/stylesheets/live.css:245-261",
        minBlur: 8,
        maxBlur: 24,
        requireTranslucentBg: true,
        requireBorderPx: "1px",
        requireShadow: true,
      },
      {
        name: "remote_trust_dialog_glass",
        seat: "@ui-shell @Main Worker",
        openExpr: "window.csgOpenRemoteHub && window.csgOpenRemoteHub()",
        sel: '#csg-remote-hub-dialog, [data-testid="remote-trust-dialog"]',
        ref: "parity/dom/menus/07_search_modal.json + live.css:2273-2285",
        minBlur: 8,
        maxBlur: 24,
        requireTranslucentBg: true,
        requireBorderPx: "1px",
        requireShadow: true,
      },
    ];

    for (const sp of specs) {
      if (sp.openExpr) {
        await pressEsc(browser.cdp);
        await browser.cdp.send("Runtime.evaluate", { expression: sp.openExpr });
        await new Promise((r) => setTimeout(r, 250));
      } else if (sp.trigger) {
        await pressEsc(browser.cdp);
        await clickSel(browser.cdp, sp.trigger);
      }
      const s = await sampleEl(browser.cdp, sp.sel);
      if (sp.trigger || sp.openExpr) await pressEsc(browser.cdp);

      if (!s) {
        checks.push({ name: sp.name, seat: sp.seat, ref: sp.ref, status: "FAIL", detail: `selector not found: ${sp.sel}` });
        continue;
      }
      const blurPx = parseBlurPx(s.backdrop);
      const bgAlpha = parseAlpha(s.bg);
      const bdAlpha = parseAlpha(s.borderColor);
      const errs = [];
      if (blurPx < sp.minBlur || blurPx > sp.maxBlur) errs.push(`blur=${blurPx}px expected=[${sp.minBlur},${sp.maxBlur}]`);
      if (sp.requireTranslucentBg && !(bgAlpha > 0 && bgAlpha < 0.99)) errs.push(`bgAlpha=${bgAlpha} (${s.bg}) expected translucent`);
      if (sp.requireBorderPx && s.borderWidth !== sp.requireBorderPx) errs.push(`borderW=${s.borderWidth} expected=${sp.requireBorderPx}`);
      if (sp.requireShadow && (!s.shadow || s.shadow === "none")) errs.push("boxShadow=none");

      checks.push({
        name: sp.name,
        seat: sp.seat,
        ref: sp.ref,
        status: errs.length === 0 ? "PASS" : "FAIL",
        measured: { ...s, blurPx, bgAlpha, bdAlpha },
        detail: `backdrop=${s.backdrop} bgAlpha=${bgAlpha} bdW=${s.borderWidth} bdAlpha=${bdAlpha} rad=${s.radius} shadow=${s.shadow && s.shadow !== "none"}${errs.length ? " ERR=" + errs.join("; ") : ""}`,
      });
    }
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
    summary: { total: checks.length, pass: passCount, fail: failCount },
    checks,
  };

  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(path.join(OUT_DIR, "glass_surfaces_report.json"), JSON.stringify(report, null, 2) + "\n");
  const lines = [
    `# Frosted Glass Surface Hard Gate (${report.target})`,
    "",
    `Summary: total=${checks.length} pass=${passCount} fail=${failCount}`,
    "",
    "| Surface | Seat | Status | Detail | Ref |",
    "|---|---|---|---|---|",
    ...checks.map((c) => `| ${c.name} | ${c.seat} | ${c.status} | ${c.detail.replace(/\|/g, "/")} | ${c.ref} |`),
    "",
  ];
  fs.writeFileSync(path.join(OUT_DIR, "glass_surfaces_summary.md"), lines.join("\n"));

  console.log(`Frosted Glass Hard Gate @ 1829x983 (${report.target}): total=${checks.length} pass=${passCount} fail=${failCount}`);
  for (const c of checks) {
    console.log(`  [${c.status}] ${c.name.padEnd(34)} (${c.seat}) ${c.detail}`);
  }
  process.exit(failCount > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
