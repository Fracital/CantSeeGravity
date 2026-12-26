#!/usr/bin/env node
/**
 * Interactive Click-Everything DOM & Visual Comparator (Real Antigravity vs CantSeeGravity)
 *
 * Drives both real Antigravity (http://127.0.0.1:37019) and CantSeeGravity
 * (https://cantseegravity.int.eli.gift) through the exact same sequence of UI interactions
 * (hovers, clicks, popovers, submenus, collapsibles, tabs, views, dialogs, context menus),
 * compares DOM structure, computed styles, bounding geometry, click outcomes, and pixel
 * diffs, stitches side-by-side PNGs, and writes a structured mismatch report.
 *
 * Usage:
 *   flock -x /tmp/csg-chrome.lock node parity/scripts/interactive_ui_crawler.mjs \
 *     --ref-url http://127.0.0.1:37019 \
 *     --live-url https://cantseegravity.int.eli.gift \
 *     --chat cc2d7e88-3b3b-467b-84ff-d5587c44944c
 */
import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { injectAntigravityMods } from "./inject_ag_mods.mjs";

const ROOT = "/home/dev/src/cantseegravity";
const DAEMON_DIR = "/home/dev/.gemini/antigravity/daemon";
const DEFAULT_OUT = path.join(ROOT, "parity", "screenshots", "crawl");
const REPORT_MD = path.join(ROOT, "docs", "parity", "interactive-crawl-report.md");

function parseArgs(argv) {
  const args = {
    refUrl: "http://127.0.0.1:37019",
    liveUrl: "https://cantseegravity.int.eli.gift",
    chat: "cc2d7e88-3b3b-467b-84ff-d5587c44944c",
    out: DEFAULT_OUT,
    width: 1829,
    height: 983,
    scenarios: null,
  };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--ref-url" && argv[i + 1]) args.refUrl = argv[++i].replace(/\/+$/, "");
    else if (a === "--live-url" && argv[i + 1]) args.liveUrl = argv[++i].replace(/\/+$/, "");
    else if (a === "--chat" && argv[i + 1]) args.chat = argv[++i];
    else if (a === "--out" && argv[i + 1]) args.out = path.resolve(argv[++i]);
    else if (a === "--width" && argv[i + 1]) args.width = Number(argv[++i]) || 1829;
    else if (a === "--height" && argv[i + 1]) args.height = Number(argv[++i]) || 983;
    else if (a === "--scenarios" && argv[i + 1]) {
      args.scenarios = new Set(argv[++i].split(",").map((s) => s.trim()).filter(Boolean));
    }
  }
  return args;
}

function findBrowserBinary() {
  const candidates = [
    "/usr/bin/brave-browser-stable",
    "/opt/brave.com/brave/brave",
    "/home/dev/.cache/ms-playwright/chromium-1243/chrome-linux64/chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  throw new Error("No Chromium/Brave binary found");
}

function findLiveLanguageServer(targetPort) {
  if (!fs.existsSync(DAEMON_DIR)) return null;
  const files = fs
    .readdirSync(DAEMON_DIR)
    .filter((f) => /^ls_[0-9a-f]+\.json$/.test(f))
    .map((f) => path.join(DAEMON_DIR, f))
    .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
  let fallback = null;
  for (const fp of files) {
    try {
      const d = JSON.parse(fs.readFileSync(fp, "utf8"));
      if (d.httpPort && d.csrfToken) {
        if (!fallback) fallback = d;
        if (targetPort && Number(d.httpPort) === Number(targetPort)) return d;
      }
    } catch {}
  }
  return fallback;
}

function requestRaw(urlStr, opts = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(urlStr);
    const mod = u.protocol === "https:" ? https : http;
    const req = mod.request(
      {
        hostname: u.hostname,
        port: u.port || (u.protocol === "https:" ? 443 : 80),
        path: u.pathname + u.search,
        method: opts.method || "GET",
        headers: opts.headers || {},
        rejectUnauthorized: false,
        timeout: opts.timeout || 15000,
      },
      (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () =>
          resolve({ status: res.statusCode || 0, headers: res.headers, body: Buffer.concat(chunks).toString("utf8") })
        );
      }
    );
    req.on("error", reject);
    req.on("timeout", () => req.destroy(new Error("Request timeout")));
    if (opts.body) req.write(opts.body);
    req.end();
  });
}

async function launchCdp(port, profileDir, width, height) {
  const bin = findBrowserBinary();
  fs.mkdirSync(profileDir, { recursive: true });
  const proc = spawn(
    bin,
    [
      "--headless=new",
      "--disable-gpu",
      "--no-sandbox",
      "--disable-dev-shm-usage",
      "--disable-background-networking",
      "--ignore-certificate-errors",
      `--user-data-dir=${profileDir}`,
      `--remote-debugging-port=${port}`,
      `--window-size=${width},${height}`,
      "about:blank",
    ],
    { stdio: "ignore" }
  );
  let wsUrl = "";
  for (let i = 0; i < 60; i++) {
    try {
      const r = await requestRaw(`http://127.0.0.1:${port}/json`, { timeout: 1000 });
      const list = JSON.parse(r.body);
      const page = list.find((t) => t.type === "page" && t.webSocketDebuggerUrl);
      if (page) {
        wsUrl = page.webSocketDebuggerUrl;
        break;
      }
    } catch {}
    await new Promise((r) => setTimeout(r, 150));
  }
  if (!wsUrl) {
    proc.kill("SIGKILL");
    throw new Error("Failed to connect to CDP");
  }
  const ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve, { once: true });
    ws.addEventListener("error", reject, { once: true });
  });
  let seq = 1;
  const pending = new Map();
  const consoleErrors = [];
  const pageErrors = [];
  ws.addEventListener("message", (ev) => {
    let msg;
    try {
      msg = JSON.parse(String(ev.data));
    } catch {
      return;
    }
    if (msg.id && pending.has(msg.id)) {
      const p = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) p.reject(new Error(msg.error.message || JSON.stringify(msg.error)));
      else p.resolve(msg.result);
    } else if (msg.method === "Runtime.exceptionThrown") {
      pageErrors.push(msg.params?.exceptionDetails?.text || "exception");
    } else if (msg.method === "Runtime.consoleAPICalled" && msg.params?.type === "error") {
      const txt = (msg.params.args || []).map((a) => a.value || a.description || "").join(" ");
      consoleErrors.push(txt);
    }
  });
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = seq++;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Network.enable");
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
  const evalJs = async (expr) => {
    const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text || JSON.stringify(r.exceptionDetails));
    return r.result?.value;
  };
  const screenshot = async (filePath) => {
    const res = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(filePath, Buffer.from(res.data, "base64"));
  };
  const moveMouse = async (x, y) => {
    await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: Math.round(x), y: Math.round(y), button: "none" });
  };
  const clickAt = async (x, y, button = "left") => {
    const rx = Math.round(x);
    const ry = Math.round(y);
    await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: rx, y: ry, button: "none" });
    await send("Input.dispatchMouseEvent", { type: "mousePressed", x: rx, y: ry, button, clickCount: 1 });
    await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: rx, y: ry, button, clickCount: 1 });
  };
  const pressEscape = async () => {
    await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  };
  const close = () => {
    try { ws.close(); } catch {}
    try { proc.kill("SIGKILL"); } catch {}
    try { fs.rmSync(profileDir, { recursive: true, force: true }); } catch {}
  };
  return { send, evalJs, screenshot, moveMouse, clickAt, pressEscape, close, consoleErrors, pageErrors };
}

const SNAPSHOT_PROBE_JS = `(() => {
  const rectOf = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return {
      x: Math.round(r.x),
      y: Math.round(r.y),
      w: Math.round(r.width),
      h: Math.round(r.height),
      inViewport: r.width > 0 && r.height > 0 && r.left >= -1 && r.top >= -1 && r.right <= window.innerWidth + 1 && r.bottom <= window.innerHeight + 1,
      bg: cs.backgroundColor,
      color: cs.color,
      fontSize: cs.fontSize,
      fontWeight: cs.fontWeight,
      borderRadius: cs.borderRadius,
      borderLeftWidth: cs.borderLeftWidth,
      backdropFilter: cs.backdropFilter || cs.webkitBackdropFilter || "none",
      opacity: cs.opacity,
    };
  };
  const composer = document.querySelector('#agent-input-box, [data-testid="composer-box"]');
  const thread = document.querySelector('.csg-live-chat-thread, [data-testid="autoscroll-viewport"] .mx-auto');
  const sidebar = document.querySelector('#sidebar-pane, aside');
  const tabstrip = document.querySelector('#agy-browser-tabstrip');
  const tabs = Array.from(document.querySelectorAll('#agy-browser-tabstrip .agy-tab'));
  const bc = Array.from(document.querySelectorAll('[data-testid="breadcrumb-segment"]')).map(e => e.textContent.trim());
  const openMenus = Array.from(document.querySelectorAll('[role="menu"], [role="listbox"], [role="dialog"], [data-testid="model-picker-panel"], #csg-model-picker-panel, #agy-account-menu, [data-testid="running-items-card"]'))
    .filter(el => {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return r.width > 20 && r.height > 20 && cs.display !== "none" && cs.visibility !== "hidden" && cs.opacity !== "0";
    })
    .map(el => ({
      tag: el.tagName.toLowerCase(),
      id: el.id || "",
      role: el.getAttribute("role") || "",
      testid: el.getAttribute("data-testid") || "",
      rect: rectOf(el),
      itemCount: el.querySelectorAll('[role="menuitem"], [role="menuitemradio"], [role="option"], button').length,
      textHead: (el.textContent || "").replace(/\\s+/g, " ").trim().slice(0, 140),
    }));
  const wfBtns = Array.from(document.querySelectorAll('[data-testid="worked-for-collapsible"]'));
  const expandedWf = wfBtns.filter(b => b.getAttribute("aria-expanded") === "true").length;
  return {
    url: location.pathname + location.search,
    breadcrumb: bc,
    tabCount: tabs.length,
    unpinnedTabs: tabs.filter(t => t.getAttribute("data-pinned") === "0").length,
    composer: rectOf(composer),
    thread: rectOf(thread),
    sidebar: rectOf(sidebar),
    tabstrip: rectOf(tabstrip),
    leftDriftPx: (composer && thread) ? Math.round(thread.getBoundingClientRect().x - composer.getBoundingClientRect().x) : null,
    workedForCount: wfBtns.length,
    expandedWf,
    responseCount: document.querySelectorAll('[data-testid="agent-response"]').length,
    userBubbleCount: document.querySelectorAll('[data-testid="user-message-bubble"]').length,
    openMenus,
    overflowX: document.documentElement.scrollWidth > window.innerWidth,
  };
})()`;

const SCENARIOS = [
  {
    id: "01_initial_chat",
    desc: "Initial loaded chat state",
    run: async () => ({ action: "none" }),
  },
  {
    id: "02_hover_new_conv",
    desc: "Hover New Conversation button",
    run: async (cdp) => {
      const pt = await cdp.evalJs(`(() => { const el = document.querySelector('#new-conversation-button, [data-testid="new-conversation-button"]'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
      if (!pt) return { skipped: "missing #new-conversation-button" };
      await cdp.moveMouse(pt.x, pt.y);
      await new Promise((r) => setTimeout(r, 200));
      const style = await cdp.evalJs(`(() => { const el = document.querySelector('#new-conversation-button, [data-testid="new-conversation-button"]'); const cs = getComputedStyle(el); return { bg: cs.backgroundColor, color: cs.color, border: cs.border, textDecoration: cs.textDecorationLine }; })()`);
      return { hovered: pt, style };
    },
    cleanup: async (cdp) => { await cdp.moveMouse(10, 10); },
  },
  {
    id: "03_hover_tab",
    desc: "Hover first pinned tab and check 0px width jump",
    run: async (cdp) => {
      const before = await cdp.evalJs(`(() => { const el = document.querySelector('#agy-browser-tabstrip .agy-tab'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2, w: Math.round(r.width) }; })()`);
      if (!before) return { skipped: "no .agy-tab" };
      await cdp.moveMouse(before.x, before.y);
      await new Promise((r) => setTimeout(r, 200));
      const after = await cdp.evalJs(`(() => { const el = document.querySelector('#agy-browser-tabstrip .agy-tab'); return el ? Math.round(el.getBoundingClientRect().width) : null; })()`);
      return { widthBefore: before.w, widthAfter: after, widthDeltaPx: after !== null ? Math.abs(after - before.w) : null };
    },
    cleanup: async (cdp) => { await cdp.moveMouse(10, 10); },
  },
  {
    id: "04_model_picker_open",
    desc: "Click model selector pill and inspect popover + viewport clamping",
    run: async (cdp) => {
      const pt = await cdp.evalJs(`(() => { const el = document.querySelector('[data-testid="model-selector-trigger"]'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
      if (!pt) return { skipped: "missing model-selector-trigger" };
      await cdp.clickAt(pt.x, pt.y);
      await new Promise((r) => setTimeout(r, 300));
      return { clicked: pt };
    },
    cleanup: async (cdp) => { await cdp.pressEscape(); await new Promise((r) => setTimeout(r, 150)); },
  },
  {
    id: "05_add_context_menu",
    desc: "Click composer + Add Context button",
    run: async (cdp) => {
      const pt = await cdp.evalJs(`(() => { const el = document.querySelector('#csg-composer-plus-btn, [data-testid="add-context-button"], #agent-input-box button[aria-label*="Add"]'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
      if (!pt) return { skipped: "missing add-context button" };
      await cdp.clickAt(pt.x, pt.y);
      await new Promise((r) => setTimeout(r, 250));
      return { clicked: pt };
    },
    cleanup: async (cdp) => { await cdp.pressEscape(); await new Promise((r) => setTimeout(r, 150)); },
  },
  {
    id: "06_profile_dropdown",
    desc: "Click Darcy Reed account footer dropdown",
    run: async (cdp) => {
      const pt = await cdp.evalJs(`(() => { const el = document.querySelector('#sidebar-account-footer-button, [data-testid="account-menu-trigger"]'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
      if (!pt) return { skipped: "missing account footer button" };
      await cdp.clickAt(pt.x, pt.y);
      await new Promise((r) => setTimeout(r, 300));
      return { clicked: pt };
    },
    cleanup: async (cdp) => { await cdp.pressEscape(); await new Promise((r) => setTimeout(r, 150)); },
  },
  {
    id: "07_worked_for_expand",
    desc: "Click Worked-for collapsible and inspect expanded drawer",
    run: async (cdp) => {
      const info = await cdp.evalJs(`(() => { const els = Array.from(document.querySelectorAll('[data-testid="worked-for-collapsible"]')).filter(e => e.getBoundingClientRect().height > 0); const el = els[els.length - 1] || els[0]; if (!el) return null; document.querySelectorAll('[data-csg-crawl-wf]').forEach(x => x.removeAttribute('data-csg-crawl-wf')); el.setAttribute('data-csg-crawl-wf', '1'); el.scrollIntoView({ block: "center" }); const r = el.getBoundingClientRect(); return { x: r.x + Math.min(40, r.width/2), y: r.y + r.height/2, before: el.getAttribute("aria-expanded"), label: (el.textContent || "").trim().slice(0, 60) }; })()`);
      if (!info) return { skipped: "no worked-for-collapsible" };
      await cdp.clickAt(info.x, info.y);
      await new Promise((r) => setTimeout(r, 350));
      const after = await cdp.evalJs(`(() => { const el = document.querySelector('[data-csg-crawl-wf="1"]') || document.querySelector('[data-testid="worked-for-collapsible"]'); const d = el ? el.nextElementSibling : null; return { expanded: el ? el.getAttribute("aria-expanded") : null, drawerH: d ? Math.round(d.getBoundingClientRect().height) : 0, rows: d ? d.children.length : 0, labelAfter: el ? (el.textContent || "").trim().slice(0, 60) : null }; })()`);
      return { ...info, ...after };
    },
    cleanup: async (cdp) => {
      await cdp.evalJs(`(() => { const el = document.querySelector('[data-csg-crawl-wf="1"][aria-expanded="true"]') || document.querySelector('[data-testid="worked-for-collapsible"][aria-expanded="true"]'); if (el) el.click(); document.querySelectorAll('[data-csg-crawl-wf]').forEach(x => x.removeAttribute('data-csg-crawl-wf')); })()`);
      await new Promise((r) => setTimeout(r, 200));
    },
  },
  {
    id: "08_aux_panel_toggle",
    desc: "Toggle right aux / overview pane",
    run: async (cdp) => {
      const pt = await cdp.evalJs(`(() => { const el = document.querySelector('#toggle-aux-sidebar, [data-testid="toggle-aux-sidebar"], button[aria-label*="Overview"], button[aria-label*="Toggle right"], button[aria-label*="Auxiliary"], button[aria-label*="aux"]'); if (!el) return null; const r = el.getBoundingClientRect(); if (r.width === 0 || r.height === 0) return null; document.querySelectorAll('[data-csg-crawl-aux]').forEach(x => x.removeAttribute('data-csg-crawl-aux')); el.setAttribute('data-csg-crawl-aux', '1'); return { x: r.x + r.width/2, y: r.y + r.height/2, label: el.getAttribute("aria-label") || el.id || "" }; })()`);
      if (!pt) return { skipped: "missing aux toggle button" };
      await cdp.clickAt(pt.x, pt.y);
      await new Promise((r) => setTimeout(r, 350));
      return { clicked: pt };
    },
    cleanup: async (cdp) => {
      const pt = await cdp.evalJs(`(() => { const el = document.querySelector('[data-csg-crawl-aux="1"]') || document.querySelector('#toggle-aux-sidebar, [data-testid="toggle-aux-sidebar"]'); if (!el) return null; const r = el.getBoundingClientRect(); if (r.width === 0 || r.height === 0) return null; return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
      if (pt) { await cdp.clickAt(pt.x, pt.y); await new Promise((r) => setTimeout(r, 250)); }
      await cdp.evalJs(`document.querySelectorAll('[data-csg-crawl-aux]').forEach(x => x.removeAttribute('data-csg-crawl-aux'));`);
    },
  },
  {
    id: "11_sidebar_collapse",
    desc: "Collapse left sidebar on chat view and check breadcrumb does not overlap toolbar icons",
    run: async (cdp) => {
      const info = await cdp.evalJs(`(() => {
        const btn = document.querySelector('#toggle-sidebar, [data-testid="toggle-sidebar"], button[aria-label="Toggle Sidebar"], button[aria-label*="Toggle left"]');
        if (!btn) return null;
        const r = btn.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) return null;
        btn.setAttribute('data-csg-crawl-sb', '1');
        return { x: r.x + r.width/2, y: r.y + r.height/2 };
      })()`);
      if (!info) return { skipped: "missing sidebar toggle button" };
      await cdp.clickAt(info.x, info.y);
      await new Promise((r) => setTimeout(r, 350));
      const check = await cdp.evalJs(`(() => {
        const bc = document.querySelector('[data-testid="breadcrumb-segment"]') || document.querySelector('#titlebar-service-announcement-slot');
        const bcR = bc ? bc.getBoundingClientRect() : null;
        let maxLeftIconRight = 0;
        if (bcR) {
          for (const el of document.querySelectorAll('header button, [role="banner"] button, #titlebar button, #agy-titlebar button, #sidebar-toggle, #nav-back-button, #nav-forward-button, #sidebar-search-button')) {
            const r = el.getBoundingClientRect();
            if (r.width > 0 && r.height > 0 && r.top < 80 && r.left < bcR.left + 120 && r.right < 260) {
              maxLeftIconRight = Math.max(maxLeftIconRight, Math.round(r.right));
            }
          }
        }
        const overlap = (bcR && maxLeftIconRight > 0) ? Math.max(0, Math.round(maxLeftIconRight - bcR.left)) : 0;
        return { collapsed: document.body.getAttribute('data-sidebar-collapsed'), bcLeft: bcR ? Math.round(bcR.left) : null, maxLeftIconRight, overlapPx: overlap };
      })()`);
      return { clicked: info, ...check };
    },
    cleanup: async (cdp) => {
      const pt = await cdp.evalJs(`(() => { const el = document.querySelector('[data-csg-crawl-sb="1"]'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
      if (pt) { await cdp.clickAt(pt.x, pt.y); await new Promise((r) => setTimeout(r, 250)); }
      await cdp.evalJs(`document.querySelectorAll('[data-csg-crawl-sb]').forEach(x => x.removeAttribute('data-csg-crawl-sb'));`);
    },
  },
  {
    id: "09_plugins_view",
    desc: "Click Plugins in sidebar",
    run: async (cdp) => {
      const pt = await cdp.evalJs(`(() => { const el = document.querySelector('[data-testid="sidebar-plugins-button"], #sidebar-plugins-button, button[aria-label="Plugins"]') || Array.from(document.querySelectorAll('#sidebar-pane button, #sidebar-pane a, aside button, aside a, [role="button"]')).find(e => e.getBoundingClientRect().width > 0 && (e.textContent || "").trim() === "Plugins"); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
      if (!pt) return { skipped: "missing Plugins button" };
      await cdp.clickAt(pt.x, pt.y);
      await new Promise((r) => setTimeout(r, 500));
      return { clicked: pt };
    },
  },
  {
    id: "10_automations_view",
    desc: "Click Automations in sidebar",
    run: async (cdp) => {
      const pt = await cdp.evalJs(`(() => { const el = document.querySelector('[data-testid="sidebar-automations-button"], #sidebar-automations-button, button[aria-label="Automations"]') || Array.from(document.querySelectorAll('#sidebar-pane button, #sidebar-pane a, aside button, aside a, [role="button"]')).find(e => e.getBoundingClientRect().width > 0 && (e.textContent || "").trim() === "Automations"); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
      if (!pt) return { skipped: "missing Automations button" };
      await cdp.clickAt(pt.x, pt.y);
      await new Promise((r) => setTimeout(r, 500));
      return { clicked: pt };
    },
  },
];

function computePixelDiffAndStitch(refPng, livePng, sbsPng) {
  const py = `
import sys
from PIL import Image, ImageChops, ImageStat
a = Image.open(sys.argv[1]).convert("RGB")
b = Image.open(sys.argv[2]).convert("RGB")
if a.size != b.size:
    b_cmp = b.resize(a.size)
else:
    b_cmp = b
diff = ImageChops.difference(a, b_cmp)
stat = ImageStat.Stat(diff)
mean_diff = sum(stat.mean) / (3.0 * 255.0) * 100.0
out = Image.new("RGB", (a.width + b.width, max(a.height, b.height)), (0, 0, 0))
out.paste(a, (0, 0))
out.paste(b, (a.width, 0))
out.save(sys.argv[3])
print(f"{mean_diff:.2f}")
`;
  const r = spawnSync("python3", ["-c", py, refPng, livePng, sbsPng], { encoding: "utf8" });
  if (r.status !== 0) return null;
  const v = Number(String(r.stdout || "").trim());
  return Number.isFinite(v) ? v : null;
}

async function captureTarget(kind, url, args, scenarios) {
  const port = 19800 + Math.floor(Math.random() * 500);
  const profileDir = `/tmp/csg-crawl-${kind}-${Date.now()}`;
  const cdp = await launchCdp(port, profileDir, args.width, args.height);
  const results = {};
  try {
    if (kind === "ref") {
      const u = new URL(url);
      const isLoopback = u.hostname === "127.0.0.1" || u.hostname === "localhost" || u.hostname === "::1" || u.hostname === "[::1]";
      const ls = isLoopback ? findLiveLanguageServer(Number(u.port)) : null;
      if (isLoopback && ls && ls.csrfToken) {
        const mint = await requestRaw(`${url}/auth/mint`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-codeium-csrf-token": ls.csrfToken, "Content-Length": "2" },
          body: "{}",
        });
        let token = null;
        if (mint.status === 200) {
          try {
            const j = JSON.parse(mint.body || "{}");
            token = j.token || j.bootstrapToken || j.bootstrap_token || null;
          } catch {}
        }
        const bootUrl = token ? `${url}/?hostTheme=dark#t=${encodeURIComponent(token)}` : `${url}/?hostTheme=dark`;
        await cdp.send("Page.navigate", { url: bootUrl });
        for (let i = 0; i < 30; i++) {
          await new Promise((r) => setTimeout(r, 400));
          const ready = await cdp.evalJs(`document.querySelectorAll('[data-testid="new-conversation-button"], [data-testid="agent-input-box"], #agent-input-box').length >= 1`);
          if (ready) break;
        }
        await new Promise((r) => setTimeout(r, 1000));
      } else {
        await cdp.send("Page.navigate", { url: `${url}/?hostTheme=dark` });
        await new Promise((r) => setTimeout(r, 4000));
      }
      await cdp.evalJs(`(() => {
        const chatId = ${JSON.stringify(args.chat)};
        const byId = document.querySelector('[data-conversation-id="' + chatId + '"], [data-id="' + chatId + '"], a[href*="' + chatId + '"]');
        if (byId) { byId.click(); return true; }
        const rows = Array.from(document.querySelectorAll('[data-testid="conversation-row-sidebar"]'));
        const row = rows.find(r => (r.getAttribute('href') || '').includes(chatId) || (r.dataset && r.dataset.conversationId === chatId)) || rows[0];
        if (row) {
          const inner = row.querySelector("button:not([data-testid='conversation-archive-button']):not([data-testid='conversation-kebab']), a") || row;
          inner.click();
          return true;
        }
        return false;
      })()`);
      await new Promise((r) => setTimeout(r, 2500));
      try {
        await injectAntigravityMods(cdp, { includeJs: true });
      } catch {}
      await new Promise((r) => setTimeout(r, 800));
    } else {
      await cdp.send("Page.navigate", { url: `${url}/` });
      await new Promise((r) => setTimeout(r, 1500));
      await cdp.evalJs(`fetch("/api/ssr/session", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json", "X-CSG-CSRF": "1" }, body: "{}" }).then(r => r.status)`);
      await cdp.send("Page.navigate", { url: `${url}/?c=${args.chat}` });
      await new Promise((r) => setTimeout(r, 4000));
    }

    for (const sc of scenarios) {
      const actionRes = await sc.run(cdp);
      const snap = await cdp.evalJs(SNAPSHOT_PROBE_JS);
      const pngPath = path.join(args.out, `${sc.id}_${kind}.png`);
      await cdp.screenshot(pngPath);
      if (sc.cleanup) await sc.cleanup(cdp);
      results[sc.id] = { actionRes, snap, pngPath };
    }
    results._errors = { consoleErrors: cdp.consoleErrors, pageErrors: cdp.pageErrors };
  } finally {
    cdp.close();
  }
  return results;
}

function compareScenario(id, ref, live, sbsPng) {
  const diffs = [];
  const rSnap = ref.snap || {};
  const lSnap = live.snap || {};
  const pixelDiffPct = computePixelDiffAndStitch(ref.pngPath, live.pngPath, sbsPng);

  if (lSnap.unpinnedTabs > 0) {
    diffs.push({ sev: "P0", kind: "unpinned_tabs", detail: `live has ${lSnap.unpinnedTabs} unpinned tabs` });
  }
  if (lSnap.overflowX) {
    diffs.push({ sev: "P0", kind: "horizontal_overflow", detail: "live has horizontal overflow" });
  }
  if (lSnap.leftDriftPx !== null && Math.abs(lSnap.leftDriftPx) > 2) {
    diffs.push({ sev: "P0", kind: "chat_left_drift", detail: `live leftDriftPx=${lSnap.leftDriftPx}` });
  }
  if (rSnap.composer && lSnap.composer) {
    const dx = Math.abs(rSnap.composer.x - lSnap.composer.x);
    const dw = Math.abs(rSnap.composer.w - lSnap.composer.w);
    if (dx > 8 || dw > 16) {
      diffs.push({ sev: "P1", kind: "composer_geometry", detail: `ref=${JSON.stringify(rSnap.composer)} live=${JSON.stringify(lSnap.composer)}` });
    }
  }
  const rMenus = rSnap.openMenus || [];
  const lMenus = lSnap.openMenus || [];
  if (rMenus.length > 0 && lMenus.length === 0) {
    diffs.push({ sev: "P0", kind: "menu_did_not_open", detail: `ref opened ${rMenus.length} menu(s), live opened 0` });
  }
  for (const m of lMenus) {
    if (m.rect && !m.rect.inViewport) {
      diffs.push({ sev: "P0", kind: "menu_clipped_offscreen", detail: `${m.id || m.testid || m.role} rect=${JSON.stringify(m.rect)}` });
    }
    if (m.role === "menu" && m.rect && m.rect.backdropFilter && m.rect.backdropFilter !== "none") {
      diffs.push({ sev: "P1", kind: "menu_backdrop_blur", detail: `${m.id || m.role} backdropFilter=${m.rect.backdropFilter} (upstream is none)` });
    }
  }
  if (id === "03_hover_tab" && live.actionRes && typeof live.actionRes.widthDeltaPx === "number" && live.actionRes.widthDeltaPx > 1) {
    diffs.push({ sev: "P0", kind: "tab_hover_width_jump", detail: `widthDeltaPx=${live.actionRes.widthDeltaPx}` });
  }
  if (id === "07_worked_for_expand" && live.actionRes && !live.actionRes.skipped && live.actionRes.expanded !== "true") {
    diffs.push({ sev: "P0", kind: "worked_for_not_expanded", detail: JSON.stringify(live.actionRes) });
  }
  if (typeof pixelDiffPct === "number" && pixelDiffPct > 15.0) {
    diffs.push({ sev: "P1", kind: "visual_pixel_diff", detail: `pixelDiffPct=${pixelDiffPct}% (>15%)` });
  }
  return { id, pixelDiffPct, diffs, refAction: ref.actionRes, liveAction: live.actionRes, sbsPng };
}

async function main() {
  const args = parseArgs(process.argv);
  fs.mkdirSync(args.out, { recursive: true });
  const selected = args.scenarios ? SCENARIOS.filter((s) => args.scenarios.has(s.id)) : SCENARIOS;

  const refRes = await captureTarget("ref", args.refUrl, args, selected);
  const liveRes = await captureTarget("live", args.liveUrl, args, selected);

  const comparisons = [];
  for (const sc of selected) {
    const sbsPng = path.join(args.out, `${sc.id}_sbs.png`);
    comparisons.push(compareScenario(sc.id, refRes[sc.id], liveRes[sc.id], sbsPng));
  }

  const p0Count = comparisons.reduce((n, c) => n + c.diffs.filter((d) => d.sev === "P0").length, 0);
  const p1Count = comparisons.reduce((n, c) => n + c.diffs.filter((d) => d.sev === "P1").length, 0);

  const summary = {
    timestamp: new Date().toISOString(),
    refUrl: args.refUrl,
    liveUrl: args.liveUrl,
    chat: args.chat,
    p0Count,
    p1Count,
    livePageErrors: liveRes._errors?.pageErrors || [],
    liveConsoleErrors: liveRes._errors?.consoleErrors || [],
    comparisons,
  };
  fs.writeFileSync(path.join(args.out, "report.json"), JSON.stringify(summary, null, 2));

  const lines = [
    `# Interactive UI Crawl Report`,
    ``,
    `- Timestamp: ${summary.timestamp}`,
    `- Reference: ${args.refUrl}`,
    `- Live: ${args.liveUrl}`,
    `- Chat: ${args.chat}`,
    `- Mismatches: P0=${p0Count}, P1=${p1Count}, pageErrors=${summary.livePageErrors.length}`,
    ``,
    `| Scenario | Pixel Diff % | P0 | P1 | Details |`,
    `| --- | ---: | ---: | ---: | --- |`,
  ];
  for (const c of comparisons) {
    const p0 = c.diffs.filter((d) => d.sev === "P0").length;
    const p1 = c.diffs.filter((d) => d.sev === "P1").length;
    const det = c.diffs.map((d) => `${d.sev}:${d.kind}(${d.detail})`).join("; ") || "OK";
    lines.push(`| ${c.id} | ${c.pixelDiffPct ?? "n/a"} | ${p0} | ${p1} | ${det.slice(0, 180)} |`);
  }
  fs.writeFileSync(REPORT_MD, lines.join("\n") + "\n");

  console.log(JSON.stringify({ p0Count, p1Count, pageErrors: summary.livePageErrors.length, report: path.join(args.out, "report.json"), markdown: REPORT_MD }, null, 2));
  process.exit(p0Count > 0 || p1Count > 0 || summary.livePageErrors.length > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error("FATAL:", err);
  process.exit(2);
});
