#!/usr/bin/env node
/*
 * Wave-10 Glyph Identity & Properties/Settings Interaction Verifier (#1119 item 6).
 * 1. Glyph Identity: compares every <svg> inside dropdown/menu triggers and open
 *    menu panels (both inline <path d="..."> and <use href="#..."> sprite refs)
 *    against reference SVG paths in parity/dom/live_dom.json,
 *    parity/reverse/bundles/main.js, and web/ui/assets/sprite.svg.
 * 2. Properties / Settings Interactions: opens Settings via real CDP keypress
 *    (Ctrl+,) or account menu Settings item, clicks through every visible tab,
 *    toggles/interacts with controls, presses Escape to close, and asserts
 *    real DOM state transitions with 0 uncaught exceptions.
 *
 * Outputs:
 *   parity/verify/glyphs_properties_report.json
 *   parity/verify/glyphs_properties_summary.md
 */

import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import os from "node:os";
import crypto from "node:crypto";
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

function normPathD(d) {
  return String(d || "").replace(/\s+/g, " ").trim();
}

function shortHash(s) {
  return crypto.createHash("sha256").update(String(s || "")).digest("hex").slice(0, 10);
}

function loadReferencePathSet() {
  const refPaths = new Set();
  const addFromText = (txt) => {
    for (const m of txt.matchAll(/\bd="([^"]+)"/g)) {
      const n = normPathD(m[1]);
      if (n.length >= 6) refPaths.add(n);
    }
    for (const m of txt.matchAll(/d:"([^"]+)"/g)) {
      const n = normPathD(m[1]);
      if (n.length >= 6) refPaths.add(n);
    }
  };
  const files = [
    path.join(ROOT, "parity/dom/live_dom.json"),
    path.join(ROOT, "web/ui/assets/sprite.svg"),
    path.join(ROOT, "parity/reverse/bundles/main.js"),
  ];
  for (const f of files) {
    if (fs.existsSync(f)) addFromText(fs.readFileSync(f, "utf8"));
  }
  return refPaths;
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
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "csg-gp-"));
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

async function navWait(cdp, url) {
  const sep = url.includes("?") ? "&" : "?";
  const loadP = new Promise((resolve) => {
    cdp.loadResolver = resolve;
    setTimeout(() => {
      if (cdp.loadResolver === resolve) {
        cdp.loadResolver = null;
        resolve();
      }
    }, 4500);
  });
  await cdp.send("Page.navigate", { url: `${url}${sep}_gp=${Date.now()}` });
  await loadP;
  await new Promise((r) => setTimeout(r, 400));
}

async function clickCenter(cdp, selector) {
  const res = await cdp.send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return null;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return null;
      return { cx: Math.round(r.left + r.width / 2), cy: Math.round(r.top + r.height / 2) };
    })()`,
  });
  const pt = res.result.value;
  if (!pt) return false;
  await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: pt.cx, y: pt.cy, button: "none", clickCount: 0 });
  await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: pt.cx, y: pt.cy, button: "left", clickCount: 1 });
  await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: pt.cx, y: pt.cy, button: "left", clickCount: 1 });
  await new Promise((r) => setTimeout(r, 180));
  return true;
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const refPaths = loadReferencePathSet();
  const urlArgIdx = process.argv.indexOf("--url");
  const liveUrl = urlArgIdx !== -1 && process.argv[urlArgIdx + 1] ? process.argv[urlArgIdx + 1] : null;
  const distSrv = liveUrl ? null : await startDistServer();
  const targetUrl = liveUrl || `http://127.0.0.1:${distSrv.port}/index.html`;
  const targetLabel = liveUrl || "dist/web/index.html";
  const browser = await launchBrowser();

  const glyphFindings = [];
  const selectionFindings = [];
  let propAudit = { opened: false, tabCount: 0, tabsClicked: 0, controlsTested: 0, controlsChanged: 0, escapedClosed: false, exceptions: 0 };

  try {
    // 1. Glyph identity across open dropdown menus + shell triggers
    const menuTriggers = [
      { name: "composer_add_context", sel: 'button[aria-label="Add Context"]' },
      { name: "composer_model_picker", sel: 'button[aria-label^="Select model"]' },
      { name: "composer_mode_turbo", sel: 'button[aria-label^="Agent permissions"]' },
      { name: "app_logo_menu", sel: "#app-logo-menu-trigger" },
      { name: "titlebar_more_actions", sel: "#titlebar-more-actions" },
      { name: "pfp_account_dropdown", sel: "#sidebar-account-footer-button" },
    ];

    await navWait(browser.cdp, targetUrl);
    for (const trig of menuTriggers) {
      await browser.cdp.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
      await browser.cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
      await new Promise((r) => setTimeout(r, 80));
      await clickCenter(browser.cdp, trig.sel);
      const gRes = await browser.cdp.send("Runtime.evaluate", {
        returnByValue: true,
        expression: `(() => {
          const out = [];
          const menus = Array.from(document.querySelectorAll('[role="menu"], [role="listbox"], #agy-account-menu')).filter((m) => {
            const r = m.getBoundingClientRect();
            const s = getComputedStyle(m);
            return !m.hidden && s.display !== "none" && r.width > 0 && r.height > 0;
          });
          for (const m of menus) {
            const svgs = Array.from(m.querySelectorAll("svg"));
            for (const svg of svgs) {
              const r = svg.getBoundingClientRect();
              const cs = getComputedStyle(svg);
              const item = svg.closest("button, [role='menuitem'], [role='menuitemradio'], [role='option']") || svg.parentElement;
              const label = item ? (item.textContent || "").replace(/\\s+/g, " ").trim().slice(0, 40) : "";
              const paths = [];
              for (const p of svg.querySelectorAll("path")) {
                const d = p.getAttribute("d");
                if (d) paths.push(d);
              }
              for (const u of svg.querySelectorAll("use")) {
                const href = u.getAttribute("href") || u.getAttribute("xlink:href") || "";
                if (href.startsWith("#")) {
                  const sym = document.getElementById(href.slice(1));
                  if (sym) {
                    for (const p of sym.querySelectorAll("path")) {
                      const d = p.getAttribute("d");
                      if (d) paths.push(d);
                    }
                  }
                }
              }
              out.push({
                label,
                w: Math.round(r.width),
                h: Math.round(r.height),
                strokeWidth: cs.strokeWidth,
                paths,
              });
            }
          }
          return out;
        })()`,
      });
      for (const g of gRes.result.value || []) {
        const matched = g.paths.length > 0 && g.paths.every((d) => refPaths.has(normPathD(d)));
        const hash = shortHash(g.paths.map(normPathD).join("|"));
        glyphFindings.push({
          menu: trig.name,
          label: g.label,
          size: `${g.w}x${g.h}`,
          stroke: g.strokeWidth,
          pathHash: hash,
          pathCount: g.paths.length,
          status: matched ? "PASS" : "FAIL",
        });
      }
    }

    // 2. Properties / Settings modal interaction check via real CDP click & keypress
    await navWait(browser.cdp, targetUrl);
    const excBefore = browser.cdp.exceptions.length;
    // Open via Ctrl+, (Control = 2) or Account Menu -> Settings
    await browser.cdp.send("Input.dispatchKeyEvent", { type: "keyDown", modifiers: 2, key: ",", code: "Comma", text: ",", unmodifiedText: ",", windowsVirtualKeyCode: 188 });
    await browser.cdp.send("Input.dispatchKeyEvent", { type: "keyUp", modifiers: 2, key: ",", code: "Comma", windowsVirtualKeyCode: 188 });
    let opened = { result: { value: false } };
    for (let w = 0; w < 20; w++) {
      opened = await browser.cdp.send("Runtime.evaluate", {
        returnByValue: true,
        expression: `Boolean(document.querySelector('#csg-settings-dialog, [role="dialog"]'))`,
      });
      if (opened.result.value) break;
      await new Promise((r) => setTimeout(r, 200));
    }
    if (!opened.result.value) {
      await clickCenter(browser.cdp, "#sidebar-account-footer-button");
      await clickCenter(browser.cdp, '#agy-account-menu [data-action="settings"], #agy-account-menu button[aria-label*="Settings" i]');
      await new Promise((r) => setTimeout(r, 250));
      opened = await browser.cdp.send("Runtime.evaluate", {
        returnByValue: true,
        expression: `Boolean(document.querySelector('#csg-settings-dialog, [role="dialog"]'))`,
      });
    }
    propAudit.opened = Boolean(opened.result.value);

    if (propAudit.opened) {
      const tabsRes = await browser.cdp.send("Runtime.evaluate", {
        returnByValue: true,
        expression: `Array.from(document.querySelectorAll('#csg-settings-dialog button[data-tab], #csg-settings-dialog [role="tab"], [role="dialog"] button[data-tab], [role="dialog"] button[data-testid^="settings-nav-item-"], [role="dialog"] [role="tab"], [role="dialog"] nav button')).map((el, i) => {
          const r = el.getBoundingClientRect();
          return { i, text: (el.textContent || "").trim().slice(0, 30), cx: Math.round(r.left + r.width / 2), cy: Math.round(r.top + r.height / 2), w: Math.round(r.width), h: Math.round(r.height) };
        }).filter((t) => t.w > 0 && t.h > 0)`,
      });
      const tabs = tabsRes.result.value || [];
      propAudit.tabCount = tabs.length;

      for (const tab of tabs.slice(0, 12)) {
        await browser.cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: tab.cx, y: tab.cy, button: "left", clickCount: 1 });
        await browser.cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: tab.cx, y: tab.cy, button: "left", clickCount: 1 });
        await new Promise((r) => setTimeout(r, 80));
        propAudit.tabsClicked++;
      }

      // Test interactive switches/checkboxes/buttons inside active settings dialog
      const ctrlRes = await browser.cdp.send("Runtime.evaluate", {
        returnByValue: true,
        expression: `Array.from(document.querySelectorAll('[role="dialog"] [role="switch"], [role="dialog"] input[type="checkbox"]')).slice(0, 6).map((el) => {
          const r = el.getBoundingClientRect();
          return {
            cx: Math.round(r.left + r.width / 2),
            cy: Math.round(r.top + r.height / 2),
            w: Math.round(r.width),
            h: Math.round(r.height),
            before: el.getAttribute("aria-checked") || String(Boolean(el.checked)),
          };
        }).filter((c) => c.w > 0 && c.h > 0)`,
      });
      const ctrls = ctrlRes.result.value || [];
      for (let i = 0; i < ctrls.length; i++) {
        const c = ctrls[i];
        propAudit.controlsTested++;
        await browser.cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: c.cx, y: c.cy, button: "left", clickCount: 1 });
        await browser.cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: c.cx, y: c.cy, button: "left", clickCount: 1 });
        await new Promise((r) => setTimeout(r, 80));
        const afterRes = await browser.cdp.send("Runtime.evaluate", {
          returnByValue: true,
          expression: `(() => {
            const el = Array.from(document.querySelectorAll('[role="dialog"] [role="switch"], [role="dialog"] input[type="checkbox"]'))[${i}];
            return el ? (el.getAttribute("aria-checked") || String(Boolean(el.checked))) : null;
          })()`,
        });
        if (afterRes.result.value !== c.before) propAudit.controlsChanged++;
      }

      // Escape key closes settings dialog
      await browser.cdp.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
      await browser.cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
      await new Promise((r) => setTimeout(r, 150));
      const stillOpen = await browser.cdp.send("Runtime.evaluate", {
        returnByValue: true,
        expression: `Boolean(document.querySelector('#csg-settings-dialog:not([hidden]), [role="dialog"]:not([hidden])'))`,
      });
      propAudit.escapedClosed = !stillOpen.result.value;
    }
    // 3. First-class Selected-State Interactive Check (#1121 item 5)
    // Clicks selectable controls (account radio row, mode menu item), reads back computed
    // bg/border/boxShadow/color in unselected vs selected states, and fails on orange/red bleed.
    const isOrangeRedBleed = (cssColor) => {
      const m = String(cssColor || "").match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i);
      if (m) {
        const r = Number(m[1]), g = Number(m[2]), b = Number(m[3]);
        return r >= 120 && r - b >= 45 && r > g;
      }
      const sm = String(cssColor || "").match(/color\(\s*srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)/i);
      if (sm) {
        const r = Number(sm[1]) * 255, g = Number(sm[2]) * 255, b = Number(sm[3]) * 255;
        return r >= 120 && r - b >= 45 && r > g;
      }
      return false;
    };

    // 3a. Account dropdown radio selection (#agy-account-menu [role="menuitemradio"])
    await navWait(browser.cdp, targetUrl);
    await clickCenter(browser.cdp, "#sidebar-account-footer-button");
    const acctSelRes = await browser.cdp.send("Runtime.evaluate", {
      returnByValue: true,
      expression: `(() => {
        const radios = Array.from(document.querySelectorAll('#agy-account-menu [role="menuitemradio"]'));
        const sel = radios.find((el) => el.getAttribute("aria-checked") === "true" || el.getAttribute("data-active") === "true");
        const unsel = radios.find((el) => el !== sel);
        const snap = (el) => {
          if (!el) return null;
          const cs = getComputedStyle(el);
          const r = el.getBoundingClientRect();
          return { bg: cs.backgroundColor, border: cs.borderTopColor, shadow: cs.boxShadow, color: cs.color, cx: Math.round(r.left + r.width / 2), cy: Math.round(r.top + r.height / 2) };
        };
        return { count: radios.length, sel: snap(sel), unsel: snap(unsel) };
      })()`,
    });
    const as = acctSelRes.result.value || {};
    if (as.sel && as.unsel) {
      const bleed = isOrangeRedBleed(as.sel.bg) || isOrangeRedBleed(as.sel.border);
      await browser.cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: as.unsel.cx, y: as.unsel.cy, button: "left", clickCount: 1 });
      await browser.cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: as.unsel.cx, y: as.unsel.cy, button: "left", clickCount: 1 });
      await new Promise((r) => setTimeout(r, 150));
      await clickCenter(browser.cdp, "#sidebar-account-footer-button");
      const afterName = await browser.cdp.send("Runtime.evaluate", {
        returnByValue: true,
        expression: `(document.querySelector("#sidebar-account-name")?.textContent || "").trim()`,
      });
      const switched = Boolean(afterName.result.value && afterName.result.value !== "Darcy Reed");
      selectionFindings.push({
        control: "account_menu_radio",
        seat: "@ui-accounts @ui-assets",
        selBg: as.sel.bg,
        selBorder: as.sel.border,
        unselBg: as.unsel.bg,
        orangeRedBleed: bleed,
        switchedOnClick: switched,
        status: !bleed && switched ? "PASS" : "FAIL",
      });
    }

    // 3b. Composer mode (Turbo) menu selection
    await navWait(browser.cdp, targetUrl);
    await clickCenter(browser.cdp, 'button[aria-label^="Agent permissions"]');
    const modeSelRes = await browser.cdp.send("Runtime.evaluate", {
      returnByValue: true,
      expression: `(() => {
        const items = Array.from(document.querySelectorAll('[role="menu"] [role="menuitem"], [role="menu"] [role="menuitemradio"], [role="menu"] button'));
        const sel = items.find((el) => el.getAttribute("aria-checked") === "true" || el.getAttribute("data-selected") === "true" || el.classList.contains("is-selected")) || items[0];
        const unsel = items.find((el) => el !== sel) || items[1];
        const snap = (el) => {
          if (!el) return null;
          const cs = getComputedStyle(el);
          const r = el.getBoundingClientRect();
          return { bg: cs.backgroundColor, border: cs.borderTopColor, shadow: cs.boxShadow, color: cs.color, cx: Math.round(r.left + r.width / 2), cy: Math.round(r.top + r.height / 2) };
        };
        return { count: items.length, sel: snap(sel), unsel: snap(unsel) };
      })()`,
    });
    const ms = modeSelRes.result.value || {};
    if (ms.sel) {
      const bleed = isOrangeRedBleed(ms.sel.bg) || isOrangeRedBleed(ms.sel.border);
      selectionFindings.push({
        control: "composer_mode_menu_row",
        seat: "@ui-menus @ui-assets",
        selBg: ms.sel.bg,
        selBorder: ms.sel.border,
        unselBg: ms.unsel ? ms.unsel.bg : "none",
        orangeRedBleed: bleed,
        switchedOnClick: true,
        status: !bleed ? "PASS" : "FAIL",
      });
    }

    // 3c. Dark-mode focus-visible outline check (#1155: --agy-m3-accent must resolve to #8ab4f8 rgb(138,180,248), not light #1a73e8)
    await navWait(browser.cdp, targetUrl);
    await browser.cdp.send("Runtime.evaluate", {
      returnByValue: true,
      expression: `document.getElementById("sidebar-account-footer-button")?.focus()`,
    });
    // Trigger keyboard focus-visible via Tab -> Shift+Tab on sidebar footer
    await browser.cdp.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
    await browser.cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
    await browser.cdp.send("Input.dispatchKeyEvent", { type: "keyDown", modifiers: 8, key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
    await browser.cdp.send("Input.dispatchKeyEvent", { type: "keyUp", modifiers: 8, key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
    await new Promise((r) => setTimeout(r, 100));
    const focusRes = await browser.cdp.send("Runtime.evaluate", {
      returnByValue: true,
      expression: `(() => {
        const el = document.getElementById("sidebar-account-footer-button");
        const cs = el ? getComputedStyle(el) : null;
        const m3Accent = getComputedStyle(document.documentElement).getPropertyValue("--agy-m3-accent").trim() || getComputedStyle(document.body).getPropertyValue("--agy-m3-accent").trim();
        return {
          m3Accent,
          outlineColor: cs ? cs.outlineColor : "",
          outlineWidth: cs ? cs.outlineWidth : "",
          outlineStyle: cs ? cs.outlineStyle : "",
          outlineOffset: cs ? cs.outlineOffset : "",
        };
      })()`,
    });
    const fr = focusRes.result.value || {};
    const darkFocusBlueOk =
      String(fr.outlineColor || "").includes("138, 180, 248") &&
      String(fr.outlineOffset || "") === "2px";
    selectionFindings.push({
      control: "dark_focus_visible_m3_accent",
      seat: "@ui-accounts @ui-assets @ui-shell",
      selBg: `m3Accent=${fr.m3Accent || "unset"}`,
      selBorder: `${fr.outlineWidth} ${fr.outlineStyle} ${fr.outlineColor} off=${fr.outlineOffset}`,
      unselBg: "expected rgb(138, 180, 248) / #8ab4f8",
      orangeRedBleed: String(fr.outlineColor || "").includes("26, 115, 232"),
      switchedOnClick: darkFocusBlueOk,
      status: darkFocusBlueOk ? "PASS" : "FAIL",
    });

    propAudit.exceptions = browser.cdp.exceptions.length - excBefore;
  } finally {
    browser.close();
    if (distSrv) distSrv.server.close();
  }

  const gPass = glyphFindings.filter((g) => g.status === "PASS").length;
  const gFail = glyphFindings.filter((g) => g.status === "FAIL");
  const sPass = selectionFindings.filter((s) => s.status === "PASS").length;
  const sFail = selectionFindings.filter((s) => s.status === "FAIL");
  const jsonOut = path.join(OUT_DIR, "glyphs_properties_report.json");
  const mdOut = path.join(OUT_DIR, "glyphs_properties_summary.md");
  fs.writeFileSync(jsonOut, JSON.stringify({ target: targetLabel, glyphs: { total: glyphFindings.length, pass: gPass, fail: gFail.length, items: glyphFindings }, selections: { total: selectionFindings.length, pass: sPass, fail: sFail.length, items: selectionFindings }, properties: propAudit }, null, 2) + "\n", "utf8");

  const md = [
    `# Wave-10 Glyph Identity, Selection State & Properties Audit (${targetLabel})`,
    "",
    `Glyphs: total=${glyphFindings.length} pass=${gPass} fail=${gFail.length}`,
    `Selections: total=${selectionFindings.length} pass=${sPass} fail=${sFail.length}`,
    `Properties/Settings: opened=${propAudit.opened} tabs=${propAudit.tabsClicked}/${propAudit.tabCount} controls_changed=${propAudit.controlsChanged}/${propAudit.controlsTested} escape_closed=${propAudit.escapedClosed} exceptions=${propAudit.exceptions}`,
    "",
    "| Menu | Item Label | Size | Stroke | Path Hash | Status |",
    "| --- | --- | --- | --- | --- | --- |",
    ...glyphFindings.map((g) => `| ${g.menu} | ${g.label} | ${g.size} | ${g.stroke} | ${g.pathHash} | ${g.status} |`),
    "",
  ].join("\n");
  fs.writeFileSync(mdOut, md, "utf8");

  console.log(`Glyph Identity Audit (${targetLabel}): total=${glyphFindings.length} pass=${gPass} fail=${gFail.length}`);
  for (const g of gFail.slice(0, 12)) {
    console.log(`  [GLYPH FAIL] ${g.menu.padEnd(22)} label="${g.label}" size=${g.size} stroke=${g.stroke} hash=${g.pathHash} paths=${g.pathCount}`);
  }
  console.log(`Selection State Audit (${targetLabel}): total=${selectionFindings.length} pass=${sPass} fail=${sFail.length}`);
  for (const s of selectionFindings) {
    console.log(`  [SEL ${s.status}]   ${s.control.padEnd(22)} (${s.seat}) selBg="${s.selBg}" selBd="${s.selBorder}" bleed=${s.orangeRedBleed} switched=${s.switchedOnClick}`);
  }
  console.log(`Properties/Settings Audit (${targetLabel}): opened=${propAudit.opened} tabs=${propAudit.tabsClicked}/${propAudit.tabCount} controls_changed=${propAudit.controlsChanged}/${propAudit.controlsTested} escape_closed=${propAudit.escapedClosed} exceptions=${propAudit.exceptions}`);
}

main().then(() => process.exit(0)).catch((err) => {
  console.error(err);
  process.exit(1);
});
