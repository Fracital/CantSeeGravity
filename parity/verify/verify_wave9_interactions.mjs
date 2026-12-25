#!/usr/bin/env node
/*
 * Wave-9 Mechanical Interaction & Box-Model Verifier for CantSeeGravity.
 * Catches:
 *   1. Dead buttons & dead menu triggers (real CDP mouse click must produce
 *      a visible menu/dialog/route/state mutation with 0 uncaught exceptions).
 *   2. Wrong margins, paddings, gaps, widths, heights, and excessive send-button
 *      glow against parity/css/computed_styles.json and parity/css/stylesheets/live.css.
 *
 * Outputs:
 *   parity/verify/wave9_interactions_report.json
 *   parity/verify/wave9_interactions_summary.md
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
    ".webmanifest": "application/manifest+json; charset=utf-8",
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
      if (msg.method === "Runtime.exceptionThrown") {
        this.exceptions.push(msg.params?.exceptionDetails?.text || "exception");
      }
      if (msg.method === "Page.loadEventFired" && this.loadResolver) {
        const r = this.loadResolver;
        this.loadResolver = null;
        r();
      }
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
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
  close() {
    try {
      this.ws.close();
    } catch {}
  }
}

async function launchBrowser() {
  const chrome = findChromeBinary();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "csg-w9-"));
  const proc = spawn(
    chrome,
    [
      "--headless=new",
      "--no-sandbox",
      "--disable-gpu",
      "--disable-dev-shm-usage",
      "--ignore-certificate-errors",
      "--remote-debugging-port=0",
      `--user-data-dir=${userDataDir}`,
      "about:blank",
    ],
    { stdio: ["ignore", "pipe", "pipe"] }
  );

  const wsUrl = await new Promise((resolve, reject) => {
    let buf = "";
    const timer = setTimeout(() => reject(new Error("Chrome DevTools timeout")), 15000);
    proc.stderr.on("data", (d) => {
      buf += d.toString();
      const m = buf.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (m) {
        clearTimeout(timer);
        resolve(m[1]);
      }
    });
    proc.on("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`Chrome exited ${code}`));
    });
  });

  const httpBase = wsUrl.replace(/^ws:\/\//, "http://").replace(/\/devtools\/browser\/.*$/, "");
  let pageTarget = null;
  for (let i = 0; i < 15 && !pageTarget; i++) {
    const targets = await (await fetch(`${httpBase}/json/list`)).json();
    pageTarget = targets.find((t) => t.type === "page") || targets[0];
    if (!pageTarget) await new Promise((r) => setTimeout(r, 100));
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
    close: () => {
      cdp.close();
      try {
        proc.kill("SIGKILL");
      } catch {}
      fs.rmSync(userDataDir, { recursive: true, force: true });
    },
  };
}

async function navigateAndWait(cdp, url) {
  const sep = url.includes("?") ? "&" : "?";
  const bustUrl = `${url}${sep}_w9=${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const loadP = new Promise((resolve) => {
    cdp.loadResolver = resolve;
    setTimeout(() => {
      if (cdp.loadResolver === resolve) {
        cdp.loadResolver = null;
        resolve();
      }
    }, 4500);
  });
  await cdp.send("Page.navigate", { url: bustUrl });
  await loadP;
  await new Promise((r) => setTimeout(r, 350));
}

const CLICK_TARGETS = [
  { name: "create_new_project", seat: "@ui-sidebar @ui-shell", selector: '#sidebar-add-project-button, [data-testid="sidebar-add-project-button"]' },
  { name: "composer_add_context", seat: "@ui-composer @ui-menus @ui-shell", selector: 'button[aria-label="Add Context"]' },
  { name: "composer_model_picker", seat: "@ui-menus @ui-modelpop @ui-shell", selector: 'button[aria-label^="Select model"]' },
  { name: "composer_mode_turbo", seat: "@ui-menus @ui-composer @ui-shell", selector: 'button[aria-label^="Agent permissions"]' },
  { name: "app_logo_menu", seat: "@ui-menus @ctx-app @ui-shell", selector: "#app-logo-menu-trigger" },
  { name: "titlebar_more_actions", seat: "@ui-menus @ui-header @ui-shell", selector: "#titlebar-more-actions" },
  { name: "sidebar_search", seat: "@ui-shortcuts @ui-shell", selector: "#sidebar-search-button" },
  { name: "sidebar_toggle", seat: "@ui-sidebar @ui-shell", selector: "#sidebar-toggle" },
  { name: "aux_panel_toggle", seat: "@ui-grid @ui-shell", selector: "#toggle-aux-sidebar" },
  { name: "pfp_account_dropdown", seat: "@ui-accounts @ui-sidebar", selector: "#sidebar-account-footer-button" },
];

const BOX_CHECKS = [
  { name: "nav_new_conversation", seat: "@ui-sidebar @ui-shell", selector: "#new-conversation-button", ref: "computed_styles[14]", exp: { w: 240, h: 32, pad: [6, 10, 6, 10], gap: 8 } },
  { name: "nav_automations", seat: "@ui-sidebar @ui-shell", selector: "#automations-button", ref: "computed_styles[20]", exp: { w: 240, h: 32, pad: [6, 10, 6, 10], gap: 8 } },
  { name: "nav_plugins", seat: "@ui-sidebar @ui-shell", selector: "#plugins-button", ref: "computed_styles[27]", exp: { w: 240, h: 32, pad: [6, 10, 6, 10], gap: 8 } },
  { name: "sidebar_account_footer", seat: "@ui-accounts @ui-shell", selector: "#sidebar-account-footer-button", ref: "live.css:3962-4090", exp: { w: 240, h: 36, pad: [6, 10, 6, 10], gap: 8 } },
  { name: "composer_card", seat: "@ui-composer @ui-shell", selector: "#agent-input-box", ref: "computed_styles[847] + live.css:2273-2285", exp: { w: 766, h: 80, pad: [4, 4, 4, 4], requireGlass: true } },
  { name: "composer_input", seat: "@ui-composer @ui-shell", selector: "#csg-shell-prompt", ref: "computed_styles[854]", exp: { w: 758, h: 40, pad: [8, 8, 8, 8] } },
  { name: "composer_add_context", seat: "@ui-composer @ui-shell", selector: 'button[aria-label="Add Context"]', ref: "computed_styles[858] + live.css:2321", exp: { w: 28, h: 28, pad: [6, 6, 6, 6] } },
  { name: "composer_model_btn", seat: "@ui-composer @ui-shell", selector: 'button[aria-label^="Select model"]', ref: "computed_styles[865]", exp: { h: 28, pad: [0, 4, 0, 8], gap: 4 } },
  { name: "composer_turbo_btn", seat: "@ui-composer @ui-shell", selector: 'button[aria-label^="Agent permissions"]', ref: "computed_styles[871]", exp: { h: 28, pad: [0, 4, 0, 6], gap: 4 } },
  { name: "composer_send_btn", seat: "@ui-composer @ui-motion", selector: "#csg-shell-send", ref: "computed_styles[879] + live.css:2319-2360", exp: { w: 28, h: 28, pad: [6, 6, 6, 6], noGlow: true } },
  { name: "sidebar_glass", seat: "@ui-assets @ui-shell", selector: "#sidebar-pane", ref: "live.css:2252-2257", exp: { requireGlass: true } },
  { name: "tabstrip_glass", seat: "@ui-assets @tabstrip-port", selector: "#agy-browser-tabstrip", ref: "live.css:4680-4681", exp: { requireGlass: true } },
  { name: "active_tab_underline_border", seat: "@tabstrip-port @ui-header", selector: "#agy-browser-tabstrip .agy-tab[data-active='1'], #agy-browser-tabstrip .agy-tab--active", ref: "live.css:5331-5336", exp: { requireBorderBottom: true } },
];

async function probeClick(cdp, url, target) {
  await navigateAndWait(cdp, url);
  const excBefore = cdp.exceptions.length;

  const preRes = await cdp.send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const el = document.querySelector(${JSON.stringify(target.selector)});
      if (!el) return { found: false };
      const r = el.getBoundingClientRect();
      const visiblePopups = Array.from(document.querySelectorAll('[role="menu"], [role="listbox"], [role="dialog"], [role="alertdialog"], #agy-account-menu, .agy-overlay, .csg-popover, .csg-modal')).filter((n) => {
        const s = getComputedStyle(n);
        const br = n.getBoundingClientRect();
        return !n.hidden && s.display !== "none" && s.visibility !== "hidden" && br.width > 0 && br.height > 0;
      }).map((n) => n.id || n.getAttribute("role") || n.className.slice(0, 30));
      const sb = document.querySelector("#sidebar-pane-wrap, #sidebar-pane");
      const aux = document.querySelector("#aux-side-panel-wrap, #aux-side-panel");
      return {
        found: true,
        rect: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)],
        cx: Math.round(r.left + r.width / 2),
        cy: Math.round(r.top + r.height / 2),
        expanded: el.getAttribute("aria-expanded"),
        href: location.href,
        hash: location.hash,
        bodyLen: document.body.innerHTML.length,
        visiblePopups,
        sbW: sb ? Math.round(sb.getBoundingClientRect().width) : -1,
        auxW: aux ? Math.round(aux.getBoundingClientRect().width) : -1,
      };
    })()`,
  });
  const pre = preRes.result.value;
  if (!pre || !pre.found || pre.rect[2] === 0 || pre.rect[3] === 0) {
    return { ...target, status: "FAIL", reason: "not_found_or_zero_rect", pre, exceptions: 0 };
  }

  await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: pre.cx, y: pre.cy, button: "none", clickCount: 0 });
  await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: pre.cx, y: pre.cy, button: "left", clickCount: 1 });
  await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: pre.cx, y: pre.cy, button: "left", clickCount: 1 });
  await new Promise((r) => setTimeout(r, 200));

  const postRes = await cdp.send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const el = document.querySelector(${JSON.stringify(target.selector)});
      const visiblePopups = Array.from(document.querySelectorAll('[role="menu"], [role="listbox"], [role="dialog"], [role="alertdialog"], #agy-account-menu, .agy-overlay, .csg-popover, .csg-modal')).filter((n) => {
        const s = getComputedStyle(n);
        const br = n.getBoundingClientRect();
        return !n.hidden && s.display !== "none" && s.visibility !== "hidden" && br.width > 0 && br.height > 0;
      }).map((n) => n.id || n.getAttribute("role") || n.className.slice(0, 30));
      const sb = document.querySelector("#sidebar-pane-wrap, #sidebar-pane");
      const aux = document.querySelector("#aux-side-panel-wrap, #aux-side-panel");
      return {
        expanded: el ? el.getAttribute("aria-expanded") : null,
        href: location.href,
        hash: location.hash,
        bodyLen: document.body.innerHTML.length,
        visiblePopups,
        sbW: sb ? Math.round(sb.getBoundingClientRect().width) : -1,
        auxW: aux ? Math.round(aux.getBoundingClientRect().width) : -1,
        activeId: document.activeElement ? (document.activeElement.id || document.activeElement.tagName.toLowerCase()) : "",
      };
    })()`,
  });
  const post = postRes.result.value;
  const excDelta = cdp.exceptions.length - excBefore;
  const popupOpened = post.visiblePopups.length > pre.visiblePopups.length;
  const expandedChanged = post.expanded !== pre.expanded;
  const navChanged = post.href !== pre.href || post.hash !== pre.hash;
  const layoutChanged = Math.abs(post.sbW - pre.sbW) >= 20 || Math.abs(post.auxW - pre.auxW) >= 20;
  const domMutated = Math.abs(post.bodyLen - pre.bodyLen) >= 40;
  const alive = popupOpened || expandedChanged || navChanged || layoutChanged || domMutated;

  return {
    name: target.name,
    seat: target.seat,
    selector: target.selector,
    status: alive && excDelta === 0 ? "PASS" : "FAIL",
    reason: !alive ? "DEAD_CLICK_NO_EFFECT" : excDelta > 0 ? `EXCEPTIONS_${excDelta}` : "OK",
    pt: [pre.cx, pre.cy],
    popupsAfter: post.visiblePopups,
    expanded: `${pre.expanded}->${post.expanded}`,
    sbW: `${pre.sbW}->${post.sbW}`,
    auxW: `${pre.auxW}->${post.auxW}`,
    domDelta: post.bodyLen - pre.bodyLen,
    exceptions: excDelta,
  };
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const urlArgIdx = process.argv.indexOf("--url");
  const liveUrl = urlArgIdx !== -1 && process.argv[urlArgIdx + 1] ? process.argv[urlArgIdx + 1] : null;
  const distSrv = liveUrl ? null : await startDistServer();
  const targetUrl = liveUrl || `http://127.0.0.1:${distSrv.port}/index.html`;
  const targetLabel = liveUrl || "dist/web/index.html";
  const browser = await launchBrowser();

  const clickResults = [];
  const boxResults = [];

  try {
    // 1. Box-model audit on fresh page
    await navigateAndWait(browser.cdp, targetUrl);
    const boxSnapRes = await browser.cdp.send("Runtime.evaluate", {
      returnByValue: true,
      expression: `(() => {
        const checks = ${JSON.stringify(BOX_CHECKS)};
        return checks.map((c) => {
          const el = document.querySelector(c.selector);
          if (!el) return { ...c, found: false };
          const r = el.getBoundingClientRect();
          const cs = getComputedStyle(el);
          const p = (v) => Math.round(parseFloat(v || "0") * 100) / 100;
          return {
            ...c,
            found: true,
            w: Math.round(r.width * 100) / 100,
            h: Math.round(r.height * 100) / 100,
            pad: [p(cs.paddingTop), p(cs.paddingRight), p(cs.paddingBottom), p(cs.paddingLeft)],
            gap: p(cs.columnGap || cs.gap),
            bg: cs.backgroundColor,
            borderBottom: cs.borderBottomWidth + " " + cs.borderBottomStyle + " " + cs.borderBottomColor,
            backdrop: cs.backdropFilter || cs.webkitBackdropFilter || "none",
            shadow: cs.boxShadow,
            radius: cs.borderTopLeftRadius,
          };
        });
      })()`,
    });

    for (const item of boxSnapRes.result.value) {
      if (!item.found) {
        boxResults.push({ name: item.name, seat: item.seat, ref: item.ref, status: "FAIL", diffs: ["missing"] });
        continue;
      }
      const diffs = [];
      const e = item.exp;
      if (e.w !== undefined && Math.abs(item.w - e.w) > 2) diffs.push(`w=${item.w} vs ${e.w}`);
      if (e.h !== undefined && Math.abs(item.h - e.h) > 2) diffs.push(`h=${item.h} vs ${e.h}`);
      if (e.pad) {
        const pd = item.pad.map((v, i) => Math.abs(v - e.pad[i]));
        if (Math.max(...pd) > 1.5) diffs.push(`pad=[${item.pad.join(",")}] vs [${e.pad.join(",")}]`);
      }
      if (e.gap !== undefined && Math.abs(item.gap - e.gap) > 1.5) diffs.push(`gap=${item.gap} vs ${e.gap}`);
      if (e.noGlow && item.shadow && item.shadow !== "none") diffs.push(`glow_shadow=${item.shadow}`);
      if (e.requireGlass) {
        if (!item.backdrop || !item.backdrop.includes("blur(")) diffs.push(`backdrop=${item.backdrop}`);
        const bgStr = String(item.bg || "");
        const hasAlpha = bgStr.includes("rgba(") || bgStr.includes("/ ");
        if (!hasAlpha) diffs.push(`opaque_bg=${bgStr}`);
      }
      if (e.requireBorderBottom && (!item.borderBottom || item.borderBottom.startsWith("0px"))) {
        diffs.push(`borderBottom=${item.borderBottom}`);
      }
      boxResults.push({
        name: item.name,
        seat: item.seat,
        ref: item.ref,
        status: diffs.length === 0 ? "PASS" : "FAIL",
        diffs,
        actual: { w: item.w, h: item.h, pad: item.pad, gap: item.gap, bg: item.bg, borderBottom: item.borderBottom, backdrop: item.backdrop, shadow: item.shadow, radius: item.radius },
      });
    }

    // 2. Real CDP click audit for every action button & menu trigger
    for (const t of CLICK_TARGETS) {
      clickResults.push(await probeClick(browser.cdp, targetUrl, t));
    }
  } finally {
    browser.close();
    if (distSrv) distSrv.server.close();
  }

  const clickPass = clickResults.filter((r) => r.status === "PASS").length;
  const clickFail = clickResults.filter((r) => r.status === "FAIL").length;
  const boxPass = boxResults.filter((r) => r.status === "PASS").length;
  const boxFail = boxResults.filter((r) => r.status === "FAIL").length;

  const report = {
    viewport: VIEWPORT,
    target: targetLabel,
    summary: {
      clicks: { total: clickResults.length, pass: clickPass, fail: clickFail },
      box_model: { total: boxResults.length, pass: boxPass, fail: boxFail },
    },
    clicks: clickResults,
    box_model: boxResults,
  };

  const jsonPath = path.join(OUT_DIR, "wave9_interactions_report.json");
  const mdPath = path.join(OUT_DIR, "wave9_interactions_summary.md");
  fs.writeFileSync(jsonPath, JSON.stringify(report, null, 2) + "\n", "utf8");

  const md = [
    `# Wave-9 Interaction & Box-Model Audit (${targetLabel})`,
    "",
    `Clicks: total=${clickResults.length} pass=${clickPass} fail=${clickFail}`,
    `Box Model: total=${boxResults.length} pass=${boxPass} fail=${boxFail}`,
    "",
    "## Click Audit",
    "| Trigger | Seat | Status | Reason | Details |",
    "| --- | --- | --- | --- | --- |",
    ...clickResults.map((r) => `| ${r.name} | ${r.seat} | ${r.status} | ${r.reason} | popups=[${(r.popupsAfter || []).join(",")}] exp=${r.expanded || ""} sbW=${r.sbW || ""} auxW=${r.auxW || ""} domDelta=${r.domDelta || 0} exc=${r.exceptions} |`),
    "",
    "## Box-Model Audit",
    "| Element | Seat | Ref | Status | Diffs |",
    "| --- | --- | --- | --- | --- |",
    ...boxResults.map((r) => `| ${r.name} | ${r.seat} | ${r.ref} | ${r.status} | ${r.diffs.join("; ") || "0"} |`),
    "",
  ].join("\n");
  fs.writeFileSync(mdPath, md, "utf8");

  console.log(`Wave-9 Audit @ 1829x983 (${targetLabel}): clicks=${clickPass}/${clickResults.length} (fail=${clickFail}) box_model=${boxPass}/${boxResults.length} (fail=${boxFail})`);
  for (const r of clickResults) {
    console.log(`  [CLICK ${r.status}] ${r.name.padEnd(22)} (${r.seat}) reason=${r.reason} popups=[${(r.popupsAfter || []).join(",")}] domDelta=${r.domDelta || 0} exc=${r.exceptions}`);
  }
  for (const r of boxResults) {
    console.log(`  [BOX   ${r.status}] ${r.name.padEnd(22)} (${r.seat}) ref=${r.ref} diffs="${r.diffs.join("; ") || "none"}"`);
  }
}

main().then(() => process.exit(0)).catch((err) => {
  console.error(err);
  process.exit(1);
});
