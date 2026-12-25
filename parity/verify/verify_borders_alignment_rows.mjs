#!/usr/bin/env node
/*
 * Borders, Alignment, and Row Presence Hard Gate (#1367 item 7).
 * Mechanically verifies at 1829x983:
 *   1. Logo + sidebar + titlebar row presence, horizontal alignment, and unblocked elementFromPoint hit-test
 *   2. Download/PWA install button width (compact <= 30px, never wide)
 *   3. Project/Remote switcher presence in the New Conversation UI
 *   4. Sidebar nav row left-edge, width, height, and text-label alignment (<= 1px)
 *   5. Unified UI border width + radius parity across composer, sidebar footer, popovers, menus, dialogs
 *
 * Usage:
 *   node parity/verify/verify_borders_alignment_rows.mjs
 *   node parity/verify/verify_borders_alignment_rows.mjs --url https://cantseegravity.int.eli.gift/
 *
 * Outputs:
 *   parity/verify/borders_alignment_report.json
 *   parity/verify/borders_alignment_summary.md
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
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "csg-bar-verify-"));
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
    const sep = targetUrl.includes("?") ? "&" : "?";
    const lp = browser.cdp.waitForLoad(15000);
    await browser.cdp.send("Page.navigate", { url: `${targetUrl}${sep}_bar=${Date.now()}` });
    await lp;
    await new Promise((r) => setTimeout(r, 350));

    // 1. Logo + sidebar + titlebar row presence, alignment, and elementFromPoint hit-test
    const rowRes = await browser.cdp.send("Runtime.evaluate", {
      returnByValue: true,
      expression: `(() => {
        const ids = [
          "app-logo-menu-trigger",
          "sidebar-toggle",
          "sidebar-search-button",
          "titlebar-more-actions",
          "titlebar-edit-button",
          "toggle-aux-sidebar",
        ];
        return ids.map((id) => {
          const el = document.getElementById(id) || document.querySelector('[data-testid="' + id + '"]');
          if (!el) return { id, found: false };
          const r = el.getBoundingClientRect();
          const cx = Math.round(r.left + r.width / 2);
          const cy = Math.round(r.top + r.height / 2);
          const hit = document.elementFromPoint(cx, cy);
          const unblocked = Boolean(hit && (el === hit || el.contains(hit) || hit.contains(el)));
          return {
            id,
            found: true,
            rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)],
            unblocked,
            hitTag: hit ? (hit.tagName.toLowerCase() + (hit.id ? "#" + hit.id : "")) : "none",
          };
        });
      })()`,
    });
    const rowItems = rowRes.result.value || [];
    const missingRow = rowItems.filter((x) => !x.found || x.rect[2] <= 0 || x.rect[3] <= 0);
    const blockedRow = rowItems.filter((x) => x.found && !x.unblocked);
    const ys = rowItems.filter((x) => x.found).map((x) => x.rect[1]);
    const ySpread = ys.length ? Math.max(...ys) - Math.min(...ys) : 999;
    add(
      "titlebar_logo_row_presence_and_alignment",
      "@ui-brand @ui-shell @ui-header",
      missingRow.length === 0 && blockedRow.length === 0 && ySpread <= 2,
      `present=${rowItems.length - missingRow.length}/6 unblocked=${rowItems.length - blockedRow.length}/6 ySpread=${ySpread}px blocked=${JSON.stringify(blockedRow.map((b) => b.id + "->" + b.hitTag))}`
    );

    // 2. Download / PWA install button width check (compact <= 30px)
    const dlRes = await browser.cdp.send("Runtime.evaluate", {
      returnByValue: true,
      expression: `(() => {
        const el = document.getElementById("csg-pwa-install-btn") || document.querySelector('[data-testid="window-control-install"]');
        if (!el) return { found: false };
        const r = el.getBoundingClientRect();
        return { found: true, id: el.id || "", rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)] };
      })()`,
    });
    const dl = dlRes.result.value || { found: false };
    add(
      "download_install_button_compact_width",
      "@pwa-install @ui-brand @ui-chrome",
      Boolean(dl.found && dl.rect[2] >= 20 && dl.rect[2] <= 28 && dl.rect[3] >= 20 && dl.rect[3] <= 28),
      dl.found ? `id=${dl.id} rect=${JSON.stringify(dl.rect)} (expected width<=28px matching 28x24 winbtns)` : "install button not found"
    );

    // 3. Project / Remote switcher presence in New Conversation UI
    const swRes = await browser.cdp.send("Runtime.evaluate", {
      returnByValue: true,
      expression: `(() => {
        const sel = '[data-testid="workspace-picker-trigger"], [data-testid="project-remote-switcher"], #csg-workspace-picker, #csg-project-switcher, #csg-composer-workspace-btn, button[aria-label*="workspace" i], button[aria-label*="Switch host" i], button[aria-label*="Switch project" i]';
        const el = document.querySelector(sel);
        if (!el) return { found: false };
        const r = el.getBoundingClientRect();
        const cx = Math.round(r.left + r.width / 2);
        const cy = Math.round(r.top + r.height / 2);
        const hit = document.elementFromPoint(cx, cy);
        return {
          found: r.width > 0 && r.height > 0,
          id: el.id || el.getAttribute("data-testid") || "",
          rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)],
          unblocked: Boolean(hit && (el === hit || el.contains(hit))),
        };
      })()`,
    });
    const sw = swRes.result.value || { found: false };
    add(
      "new_conversation_project_remote_switcher",
      "@ui-shell @ui-composer",
      Boolean(sw.found && sw.unblocked),
      sw.found ? `id=${sw.id} rect=${JSON.stringify(sw.rect)} unblocked=${sw.unblocked}` : "project/remote switcher missing from New Conversation UI"
    );

    // 4. Sidebar nav rows alignment (left edge, width, height, and label x <= 1px)
    const navRes = await browser.cdp.send("Runtime.evaluate", {
      returnByValue: true,
      expression: `(() => {
        const ids = ["new-conversation-button", "automations-button", "plugins-button"];
        return ids.map((id) => {
          const el = document.getElementById(id) || document.querySelector('[data-testid="' + id + '"]');
          if (!el) return { id, found: false };
          const r = el.getBoundingClientRect();
          const span = el.querySelector("span");
          const sr = span ? span.getBoundingClientRect() : r;
          return { id, found: true, x: Math.round(r.left * 10) / 10, w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10, textX: Math.round(sr.left * 10) / 10 };
        });
      })()`,
    });
    const navRows = navRes.result.value || [];
    const navOk =
      navRows.every((n) => n.found) &&
      Math.max(...navRows.map((n) => n.x)) - Math.min(...navRows.map((n) => n.x)) <= 1 &&
      Math.max(...navRows.map((n) => n.w)) - Math.min(...navRows.map((n) => n.w)) <= 1 &&
      Math.max(...navRows.map((n) => n.textX)) - Math.min(...navRows.map((n) => n.textX)) <= 1 &&
      navRows.every((n) => Math.abs(n.h - 32) <= 1);
    add(
      "sidebar_nav_rows_alignment",
      "@ui-sidebar @ui-shell",
      navOk,
      navRows.map((n) => `${n.id}(x=${n.x},w=${n.w},h=${n.h},tx=${n.textX})`).join(" ")
    );

    // 5. Unified UI borders & radii across static + opened surfaces
    const borderChecks = [
      { name: "border_composer_card", sel: "#agent-input-box", expW: "1px", expRad: "20px", seat: "@ui-composer @ui-assets" },
      { name: "border_sidebar_footer", sel: "#sidebar-footer", expW: "0px", expRad: "0px", seat: "@ui-footer @ui-assets" },
      { name: "border_account_menu", trigger: "#sidebar-account-footer-button", sel: "#agy-account-menu", expW: "1px", expRad: "12px", seat: "@ui-accounts @ui-assets" },
      { name: "border_model_picker_menu", trigger: 'button[aria-label^="Select model"]', sel: '[role="menu"]', expW: "1px", expRad: "12px", seat: "@ui-menus @ui-assets" },
      { name: "border_remote_trust_dialog", openExpr: "window.csgOpenRemoteHub && window.csgOpenRemoteHub()", sel: '#csg-remote-hub-dialog, [data-testid="remote-trust-dialog"]', expW: "1px", expRad: "12px", seat: "@ui-shell @ui-assets" },
    ];
    for (const bc of borderChecks) {
      if (bc.openExpr) {
        await pressEsc(browser.cdp);
        await browser.cdp.send("Runtime.evaluate", {
          awaitPromise: true,
          expression: `(async () => {
            for (let i = 0; i < 20 && typeof window.csgOpenRemoteHub !== "function"; i++) {
              await new Promise((r) => setTimeout(r, 100));
            }
            if (typeof window.csgOpenRemoteHub === "function") window.csgOpenRemoteHub();
            else { const btn = document.querySelector("#csg-remote-switcher"); if (btn) btn.click(); }
          })()`,
        });
        await new Promise((r) => setTimeout(r, 300));
      } else if (bc.trigger) {
        await pressEsc(browser.cdp);
        await clickSel(browser.cdp, bc.trigger);
      }
      const bRes = await browser.cdp.send("Runtime.evaluate", {
        returnByValue: true,
        expression: `(() => {
          const el = document.querySelector(${JSON.stringify(bc.sel)});
          if (!el) return null;
          const cs = getComputedStyle(el);
          return { bdW: cs.borderTopWidth, bdCol: cs.borderTopColor, rad: cs.borderTopLeftRadius };
        })()`,
      });
      if (bc.trigger || bc.openExpr) await pressEsc(browser.cdp);
      const b = bRes.result.value;
      const ok = Boolean(b && b.bdW === bc.expW && b.rad === bc.expRad);
      add(
        bc.name,
        bc.seat,
        ok,
        b ? `bdW=${b.bdW}(exp ${bc.expW}) rad=${b.rad}(exp ${bc.expRad}) col=${b.bdCol}` : `selector not found: ${bc.sel}`
      );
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
  fs.writeFileSync(path.join(OUT_DIR, "borders_alignment_report.json"), JSON.stringify(report, null, 2) + "\n");
  const lines = [
    `# Borders, Alignment & Row Presence Audit (${report.target})`,
    "",
    `Summary: total=${checks.length} pass=${passCount} fail=${failCount}`,
    "",
    "| Check | Seat | Status | Detail |",
    "|---|---|---|---|",
    ...checks.map((c) => `| ${c.name} | ${c.seat} | ${c.status} | ${c.detail.replace(/\|/g, "/")} |`),
    "",
  ];
  fs.writeFileSync(path.join(OUT_DIR, "borders_alignment_summary.md"), lines.join("\n"));

  console.log(`Borders/Alignment/Rows Audit @ 1829x983 (${report.target}): total=${checks.length} pass=${passCount} fail=${failCount}`);
  for (const c of checks) {
    console.log(`  [${c.status}] ${c.name.padEnd(42)} (${c.seat}) ${c.detail}`);
  }
  process.exit(failCount > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
