#!/usr/bin/env node
/**
 * Live Antigravity HTML/DOM + computed-style ripper.
 *
 * Connects to:
 *   1. An existing CDP endpoint via `--cdp http://127.0.0.1:9222` (or ws://...), OR
 *   2. An explicit Antigravity web URL via `--url https://...` (launched in headless Brave/Chrome), OR
 *   3. Default: the running local Antigravity Hub web UI (`http://127.0.0.1:<httpPort>/`) discovered from
 *      `/home/dev/.gemini/antigravity/daemon/ls_*.json` via `POST /auth/mint` (redacting any token in logs).
 *
 * Rips verbatim `outerHTML`, computed styles, class lists, `data-testid`s, and bounding rects for:
 *   - header, tabstrip, sidebar, chat_thread (active conversation), composer, aux_panel,
 *     settings, dropdowns (model_picker, profile_menu), context_menus
 * into `parity/dom/live_rip/<surface>.json` and `parity/dom/live_rip/<surface>.html`,
 * plus `parity/dom/live_rip/index.json`.
 *
 * Zero npm dependencies; pure Node.js ESM + native WebSocket.
 */
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { spawn } from "node:child_process";
import { injectAntigravityMods } from "./inject_ag_mods.mjs";

const ROOT = "/home/dev/src/cantseegravity";
const OUT_DIR = path.join(ROOT, "parity", "dom", "live_rip");
const DAEMON_DIR = "/home/dev/.gemini/antigravity/daemon";
const LIVE_CSS_PATH = "/home/dev/.local/share/antigravity-patch/live.css";
const LIVE_JS_PATH = "/home/dev/.local/share/antigravity-patch/live.js";
const DEFAULT_VIEWPORT = { width: 1829, height: 983 };

function parseArgs(argv) {
  const args = {
    cdp: null,
    url: null,
    out: OUT_DIR,
    convId: null,
    injectLiveCss: true,
    width: DEFAULT_VIEWPORT.width,
    height: DEFAULT_VIEWPORT.height,
  };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--cdp" && argv[i + 1]) args.cdp = argv[++i];
    else if (a === "--url" && argv[i + 1]) args.url = argv[++i];
    else if (a === "--out" && argv[i + 1]) args.out = path.resolve(argv[++i]);
    else if (a === "--conv" && argv[i + 1]) args.convId = argv[++i];
    else if (a === "--no-live-css") args.injectLiveCss = false;
    else if (a === "--width" && argv[i + 1]) args.width = Number(argv[++i]) || DEFAULT_VIEWPORT.width;
    else if (a === "--height" && argv[i + 1]) args.height = Number(argv[++i]) || DEFAULT_VIEWPORT.height;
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

function findLiveLanguageServer() {
  if (!fs.existsSync(DAEMON_DIR)) return null;
  const files = fs
    .readdirSync(DAEMON_DIR)
    .filter((f) => /^ls_[0-9a-f]+\.json$/.test(f))
    .map((f) => path.join(DAEMON_DIR, f))
    .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
  for (const fp of files) {
    try {
      const d = JSON.parse(fs.readFileSync(fp, "utf8"));
      if (d.httpPort && d.csrfToken) {
        return { file: fp, pid: d.pid, httpPort: d.httpPort, csrfToken: d.csrfToken, lsVersion: d.lsVersion || "" };
      }
    } catch {
      /* ignore malformed */
    }
  }
  return null;
}

function httpRequest(urlStr, opts = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(urlStr);
    const req = http.request(
      {
        hostname: u.hostname,
        port: u.port,
        path: u.pathname + u.search,
        method: opts.method || "GET",
        headers: opts.headers || {},
        timeout: opts.timeout || 10000,
      },
      (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
      }
    );
    req.on("error", reject);
    req.on("timeout", () => req.destroy(new Error("timeout")));
    if (opts.body) req.write(opts.body);
    req.end();
  });
}

async function mintBootstrapToken(port, csrfToken) {
  const res = await httpRequest(`http://127.0.0.1:${port}/auth/mint`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-codeium-csrf-token": csrfToken,
      "Content-Length": "2",
    },
    body: "{}",
  });
  if (res.status !== 200) return null;
  try {
    const j = JSON.parse(res.body.toString("utf8"));
    return j.token || j.bootstrapToken || j.bootstrap_token || null;
  } catch {
    return null;
  }
}

async function resolveCdpWs(cdpEndpoint) {
  if (cdpEndpoint.startsWith("ws://") || cdpEndpoint.startsWith("wss://")) return cdpEndpoint;
  const base = cdpEndpoint.replace(/\/+$/, "");
  for (let i = 0; i < 40; i++) {
    try {
      const res = await httpRequest(`${base}/json/list`, { timeout: 2000 });
      const list = JSON.parse(res.body.toString("utf8"));
      const page =
        list.find((t) => t.type === "page" && t.webSocketDebuggerUrl && !String(t.url || "").startsWith("devtools://")) ||
        list.find((t) => t.webSocketDebuggerUrl);
      if (page && page.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
    } catch {
      /* retry */
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out connecting to CDP at ${cdpEndpoint}`);
}

class CdpClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.seq = 0;
    this.pending = new Map();
    this.ready = new Promise((resolve, reject) => {
      this.ws.addEventListener("open", () => resolve());
      this.ws.addEventListener("error", (e) => reject(e));
    });
    this.ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
      }
    });
  }
  async send(method, params = {}) {
    await this.ready;
    const id = ++this.seq;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async evalJson(fnBody) {
    const res = await this.send("Runtime.evaluate", {
      expression: `(async () => { ${fnBody} })()`,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.text || JSON.stringify(res.exceptionDetails));
    }
    return res.result ? res.result.value : null;
  }
  close() {
    try {
      this.ws.close();
    } catch {
      /* ignore */
    }
  }
}

const STYLE_KEYS = [
  "display",
  "position",
  "flexDirection",
  "alignItems",
  "justifyContent",
  "gap",
  "width",
  "height",
  "minHeight",
  "padding",
  "margin",
  "color",
  "backgroundColor",
  "backgroundImage",
  "borderTop",
  "borderRight",
  "borderBottom",
  "borderLeft",
  "borderRadius",
  "boxShadow",
  "backdropFilter",
  "fontFamily",
  "fontSize",
  "fontWeight",
  "lineHeight",
  "opacity",
  "overflow",
  "zIndex",
];

function buildRipExpression(surfaceName, selectors, maxNodes = 400) {
  return `
    const surfaceName = ${JSON.stringify(surfaceName)};
    const selectors = ${JSON.stringify(selectors)};
    const styleKeys = ${JSON.stringify(STYLE_KEYS)};
    const maxNodes = ${maxNodes};
    const roots = [];
    const seen = new Set();
    for (const sel of selectors) {
      for (const el of document.querySelectorAll(sel)) {
        if (!seen.has(el)) {
          seen.add(el);
          roots.push({ selector: sel, el });
        }
      }
    }
    function round2(n) { return Math.round(n * 100) / 100; }
    function pickStyle(el) {
      const cs = getComputedStyle(el);
      const out = {};
      for (const k of styleKeys) out[k] = cs[k];
      return out;
    }
    function summarizeEl(el) {
      const r = el.getBoundingClientRect();
      const attrs = {};
      for (const a of el.attributes) {
        if (a.name === "d" && a.value.length > 120) attrs[a.name] = a.value.slice(0, 120) + "...";
        else if (a.name === "src" && a.value.startsWith("data:")) attrs[a.name] = a.value.slice(0, 48) + "...";
        else attrs[a.name] = a.value;
      }
      return {
        tag: el.tagName.toLowerCase(),
        id: el.id || null,
        testid: el.getAttribute("data-testid") || null,
        role: el.getAttribute("role") || null,
        ariaLabel: el.getAttribute("aria-label") || null,
        classList: typeof el.className === "string" ? el.className.trim().split(/\\s+/).filter(Boolean) : [],
        rect: [round2(r.x), round2(r.y), round2(r.width), round2(r.height)],
        visible: r.width > 0 && r.height > 0 && getComputedStyle(el).display !== "none" && getComputedStyle(el).visibility !== "hidden",
        text: (el.innerText || "").replace(/\\s+/g, " ").trim().slice(0, 160),
        attrs,
        style: pickStyle(el),
      };
    }
    const items = [];
    let htmlParts = [];
    const testids = {};
    for (const { selector, el } of roots) {
      const html = el.outerHTML || "";
      htmlParts.push(\`<!-- selector: \${selector} -->\\n\${html}\`);
      const nodes = [el, ...el.querySelectorAll("*")].slice(0, maxNodes);
      const summaries = nodes.map(summarizeEl);
      for (const s of summaries) {
        if (s.testid) testids[s.testid] = (testids[s.testid] || 0) + 1;
      }
      items.push({
        matchedSelector: selector,
        root: summaries[0] || null,
        nodeCount: el.querySelectorAll("*").length + 1,
        capturedNodes: summaries.length,
        nodes: summaries,
      });
    }
    return {
      surface: surfaceName,
      viewport: { width: window.innerWidth, height: window.innerHeight },
      matchedRoots: items.length,
      testids,
      items,
      outerHtml: htmlParts.join("\\n\\n"),
    };
  `;
}

function saveSurface(outDir, data) {
  const jsonPath = path.join(outDir, `${data.surface}.json`);
  const htmlPath = path.join(outDir, `${data.surface}.html`);
  const jsonCopy = { ...data };
  delete jsonCopy.outerHtml;
  fs.writeFileSync(jsonPath, JSON.stringify(jsonCopy, null, 2));
  fs.writeFileSync(htmlPath, data.outerHtml || "");
  return {
    surface: data.surface,
    matchedRoots: data.matchedRoots,
    nodes: data.items.reduce((acc, it) => acc + it.capturedNodes, 0),
    testids: Object.keys(data.testids || {}).length,
    htmlBytes: Buffer.byteLength(data.outerHtml || "", "utf8"),
    jsonPath: path.relative(ROOT, jsonPath),
    htmlPath: path.relative(ROOT, htmlPath),
  };
}

async function main() {
  const args = parseArgs(process.argv);
  fs.mkdirSync(args.out, { recursive: true });

  let browserProc = null;
  let userDataDir = null;
  let cdpUrl = args.cdp;
  let targetUrl = args.url;
  let sourceMeta = { mode: "cdp" };

  if (!cdpUrl) {
    if (!targetUrl) {
      const ls = findLiveLanguageServer();
      if (!ls) {
        throw new Error("No --cdp or --url provided and no running local Antigravity language_server descriptor found");
      }
      const token = await mintBootstrapToken(ls.httpPort, ls.csrfToken);
      targetUrl = token
        ? `http://127.0.0.1:${ls.httpPort}/?hostTheme=dark#t=${encodeURIComponent(token)}`
        : `http://127.0.0.1:${ls.httpPort}/?hostTheme=dark`;
      sourceMeta = {
        mode: "local_language_server",
        lsVersion: ls.lsVersion,
        httpPort: ls.httpPort,
        pid: ls.pid,
        mintedToken: Boolean(token),
      };
    } else {
      sourceMeta = { mode: "url", url: targetUrl };
    }

    const bin = findBrowserBinary();
    const port = 9240 + Math.floor(Math.random() * 40);
    userDataDir = `/tmp/csg-live-rip-${process.pid}`;
    fs.mkdirSync(userDataDir, { recursive: true });
    browserProc = spawn(
      bin,
      [
        "--headless=new",
        "--disable-gpu",
        "--no-sandbox",
        "--disable-dev-shm-usage",
        "--no-first-run",
        "--no-default-browser-check",
        `--window-size=${args.width},${args.height}`,
        `--remote-debugging-port=${port}`,
        "--remote-allow-origins=*",
        `--user-data-dir=${userDataDir}`,
        "about:blank",
      ],
      { stdio: "ignore" }
    );
    cdpUrl = `http://127.0.0.1:${port}`;
  }

  let cdp = null;
  try {
    const wsUrl = await resolveCdpWs(cdpUrl);
    cdp = new CdpClient(wsUrl);
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: args.width,
      height: args.height,
      deviceScaleFactor: 1,
      mobile: false,
    });

    if (targetUrl) {
      await cdp.send("Page.navigate", { url: targetUrl });
      for (let i = 0; i < 40; i++) {
        await new Promise((r) => setTimeout(r, 400));
        const st = await cdp.evalJson(`
          const root = document.getElementById("root");
          return {
            count: root ? root.querySelectorAll("*").length : 0,
            buttons: document.querySelectorAll("button").length,
          };
        `);
        if (st && st.count > 80 && st.buttons > 5) break;
      }
      await new Promise((r) => setTimeout(r, 1200));

      if (args.injectLiveCss && sourceMeta.mode === "local_language_server") {
        sourceMeta.modReport = await injectAntigravityMods(cdp, { includeJs: true });
        await new Promise((r) => setTimeout(r, 600));
      }
    }

    const summary = [];

    // 1. Core persistent surfaces on initial Hub view
    const baseSurfaces = [
      [
        "header",
        [
          "[data-testid='pane-titlebar-toolbar']",
          "[data-testid='sidebar-header']",
          "header",
          "[data-testid='titlebar-service-announcement-slot']",
        ],
      ],
      [
        "tabstrip",
        [
          "#agy-browser-tabstrip",
          "[data-testid='side-panel-tab-strip-scroller']",
          "[role='tablist']",
        ],
      ],
      [
        "browser_tabstrip",
        [
          "#agy-browser-tabstrip",
          ".agy-tab",
        ],
      ],
      [
        "sidebar",
        [
          "[data-testid='conversation-list-sidebar']",
          "[data-testid='sidebar-navigation-items']",
          "[data-testid='sidebar-footer']",
          "aside",
        ],
      ],
      [
        "composer",
        [
          "[data-testid='agent-input-box']",
          "#antigravity\\.agentSidePanelInputBox",
          "[data-testid='model-selector-button']",
          "form",
        ],
      ],
      [
        "aux_panel",
        [
          "[data-testid='aux-pane-split']",
          "[data-testid='toggle-aux-sidebar']",
          "#aux-side-panel",
        ],
      ],
    ];

    for (const [name, sels] of baseSurfaces) {
      const data = await cdp.evalJson(buildRipExpression(name, sels, 350));
      summary.push(saveSurface(args.out, data));
    }

    // 2. Open an active conversation to rip verbatim chat_thread DOM (not just #agent-input-box)
    const clickedConv = await cdp.evalJson(`
      const wantId = ${JSON.stringify(args.convId)};
      const rows = [...document.querySelectorAll("[data-testid='conversation-row-sidebar']")];
      let target = null;
      if (wantId) {
        target = rows.find((el) => (el.innerHTML || "").includes(wantId) || (el.getAttribute("data-conversation-id") || "") === wantId) || null;
      }
      if (!target) {
        target = rows.find((el) => {
          const r = el.getBoundingClientRect();
          const t = (el.innerText || "").trim();
          return r.width > 40 && r.height > 16 && /cantseegravity/i.test(t);
        }) || rows.find((el) => {
          const r = el.getBoundingClientRect();
          const t = (el.innerText || "").trim();
          return r.width > 40 && r.height > 16 && t.length > 0 && !/new conversation/i.test(t);
        }) || null;
      }
      if (target) {
        const innerBtn = target.querySelector("button:not([data-testid='conversation-archive-button']):not([data-testid='conversation-kebab']), a");
        const clickEl = innerBtn || target;
        clickEl.click();
        return { clicked: true, rowCount: rows.length, text: (target.innerText || "").replace(/\\s+/g, " ").trim().slice(0, 80) };
      }
      return { clicked: false, rowCount: rows.length };
    `);
    if (clickedConv && clickedConv.clicked) {
      for (let i = 0; i < 20; i++) {
        await new Promise((r) => setTimeout(r, 400));
        const turnCount = await cdp.evalJson(`
          return document.querySelectorAll("[data-testid='worked-for-collapsible'], [data-testid='user-message'], [data-testid='agent-response'], .inline-pill, [data-quotable-inline], .prose, .markdown-body").length;
        `);
        if (turnCount > 2) break;
      }
      await new Promise((r) => setTimeout(r, 800));
      /* Expand one worked-for-collapsible so BOTH collapsed and expanded states are captured verbatim */
      await cdp.evalJson(`
        const vp = document.querySelector("[data-testid='autoscroll-viewport']");
        if (vp) vp.scrollTop = vp.scrollHeight;
        const collapsibles = [...document.querySelectorAll("[data-testid='worked-for-collapsible']")];
        const firstBtn = collapsibles[0]?.querySelector("button, summary") || collapsibles[0];
        if (firstBtn) firstBtn.click();
        return { collapsibles: collapsibles.length, expandedFirst: Boolean(firstBtn) };
      `);
      await new Promise((r) => setTimeout(r, 600));
    }
    const chatData = await cdp.evalJson(
      buildRipExpression(
        "chat_thread",
        [
          "[data-testid='aux-pane-split'] > div:first-child",
          "[data-testid='conversation-view']",
          "[data-testid='conversation-navigator']",
          "[data-testid='worked-for-collapsible']",
          "[data-testid='overview-panel']",
          "[data-testid='subagent-node']",
          "[data-testid='load-older-messages-button']",
          "[data-testid='user-message']",
          "[data-testid='agent-response']",
          ".inline-pill",
          ".animate-shimmer-text",
        ],
        1800
      )
    );
    chatData.clickedConversation = clickedConv;
    summary.push(saveSurface(args.out, chatData));

    // 3. Dropdowns: model picker + profile/account menu
    const dropdownItems = [];
    for (const [label, btnSel] of [
      ["model_picker", "[data-testid='model-selector-button'], button[aria-haspopup='menu'], button[aria-haspopup='listbox']"],
      ["profile_menu", "[data-testid='sidebar-footer'] button, [data-testid='settings-button']"],
    ]) {
      await cdp.evalJson(`
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        const btn = document.querySelector(${JSON.stringify(btnSel)});
        if (btn) btn.click();
        return Boolean(btn);
      `);
      await new Promise((r) => setTimeout(r, 500));
      const d = await cdp.evalJson(
        buildRipExpression(
          `dropdown_${label}`,
          ["[role='menu']", "[role='listbox']", "[data-radix-popper-content-wrapper]", "[data-testid*='menu']", "[data-testid*='popover']"],
          250
        )
      );
      dropdownItems.push({ label, matchedRoots: d.matchedRoots, testids: d.testids, items: d.items, outerHtml: d.outerHtml });
      await cdp.evalJson(`document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); return true;`);
      await new Promise((r) => setTimeout(r, 200));
    }
    summary.push(
      saveSurface(args.out, {
        surface: "dropdowns",
        viewport: { width: args.width, height: args.height },
        matchedRoots: dropdownItems.reduce((a, x) => a + x.matchedRoots, 0),
        testids: Object.assign({}, ...dropdownItems.map((x) => x.testids)),
        items: dropdownItems.flatMap((x) => x.items),
        outerHtml: dropdownItems.map((x) => `<!-- dropdown: ${x.label} -->\n${x.outerHtml}`).join("\n\n"),
      })
    );

    // 4. Context menu (right-click first conversation row)
    await cdp.evalJson(`
      const row = document.querySelector("[data-testid='conversation-row-sidebar'], [data-testid='conversation-kebab']");
      if (row) {
        const r = row.getBoundingClientRect();
        row.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: r.x + 12, clientY: r.y + 12, button: 2 }));
        if (row.getAttribute("data-testid") === "conversation-kebab") row.click();
      }
      return Boolean(row);
    `);
    await new Promise((r) => setTimeout(r, 400));
    const ctxData = await cdp.evalJson(
      buildRipExpression("context_menus", ["[role='menu']", "[data-radix-popper-content-wrapper]", "[data-state='open']"], 200)
    );
    summary.push(saveSurface(args.out, ctxData));
    await cdp.evalJson(`document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); return true;`);
    await new Promise((r) => setTimeout(r, 200));

    // 5. Settings modal (Ctrl+, or settings-button)
    await cdp.evalJson(`
      const btn = document.querySelector("[data-testid='settings-button']");
      if (btn) btn.click();
      else window.dispatchEvent(new KeyboardEvent("keydown", { key: ",", code: "Comma", ctrlKey: true, bubbles: true }));
      return true;
    `);
    await new Promise((r) => setTimeout(r, 700));
    const settingsData = await cdp.evalJson(
      buildRipExpression(
        "settings",
        ["[role='dialog']", "[data-testid*='settings']", "[data-state='open']"],
        450
      )
    );
    summary.push(saveSurface(args.out, settingsData));

    // 5b. View Usage (Settings -> Usage pane + top-right usage/clock trigger + #agy-account-menu View Usage hover submenu)
    const clickedUsageTab = await cdp.evalJson(`
      const navBtns = [...document.querySelectorAll("[role='dialog'] button, [data-testid*='settings'] button")];
      const usageBtn = navBtns.find((b) => /^usage$/i.test((b.innerText || "").trim())) ||
                       navBtns.find((b) => /usage|quota|models/i.test((b.innerText || "").trim()));
      if (usageBtn) {
        usageBtn.click();
        return { clicked: true, text: (usageBtn.innerText || "").trim(), testid: usageBtn.getAttribute("data-testid") || null };
      }
      return { clicked: false };
    `);
    await new Promise((r) => setTimeout(r, 700));
    const settingsUsageData = await cdp.evalJson(
      buildRipExpression(
        "usage_settings_pane",
        ["[role='dialog']", "[data-testid*='usage']", "[data-testid*='quota']", "[data-testid*='settings']"],
        600
      )
    );
    await cdp.evalJson(`document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); return true;`);
    await new Promise((r) => setTimeout(r, 300));

    // Check top-right usage/clock/extension button
    const clickedClock = await cdp.evalJson(`
      const btn = document.querySelector("[data-testid='titlebar-extension-shortcut'], [aria-label*='usage' i], [aria-label*='quota' i], [aria-label*='history' i]");
      if (btn) {
        btn.click();
        return { clicked: true, testid: btn.getAttribute("data-testid") || null, ariaLabel: btn.getAttribute("aria-label") || null };
      }
      return { clicked: false };
    `);
    await new Promise((r) => setTimeout(r, 500));
    const clockPopoverData = await cdp.evalJson(
      buildRipExpression(
        "usage_clock_popover",
        ["[role='menu']", "[role='dialog']", "[data-radix-popper-content-wrapper]", "[data-state='open']"],
        300
      )
    );
    await cdp.evalJson(`document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); return true;`);
    await new Promise((r) => setTimeout(r, 250));

    // Also include verbatim #agy-account-menu View Usage submenu markup from live.css + live.js
    const usageSubmenuData = await cdp.evalJson(`
      const wrap = document.createElement("div");
      wrap.id = "csg-live-rip-usage-submenu-host";
      wrap.innerHTML =
        '<div id="agy-account-menu" role="menu" style="position:fixed;left:8px;bottom:52px;">' +
          '<div class="agy-menu-compact-list">' +
            '<div class="agy-menu-item-wrap" data-submenu-key="View Usage" data-open="1">' +
              '<button type="button" class="agy-menu-item" aria-haspopup="menu" aria-expanded="true">' +
                '<span class="agy-menu-item-left"><span>View Usage</span></span>' +
                '<span class="agy-menu-item-right"><span class="agy-menu-item-chev">\\u203a</span></span>' +
              '</button>' +
              '<div class="agy-menu-submenu agy-menu-usage-submenu" role="menu" data-side="right" style="display:block;visibility:visible;opacity:1;">' +
                '<div data-agy-usage-host="sidebar-menu">' +
                  '<div class="agy-usage-card">' +
                    '<div class="agy-usage-header"><span class="agy-usage-title">Model Usage</span><span class="agy-usage-plan">Ultra</span></div>' +
                    '<div class="agy-usage-row"><div class="agy-usage-row-head"><span class="agy-usage-model">Gemini 2.5 Pro / Neon</span><span class="agy-usage-pct">100%</span></div><div class="agy-usage-bar"><div class="agy-usage-bar-fill" style="width:100%"></div></div><div class="agy-usage-reset">Resets in 4h 59m</div></div>' +
                    '<div class="agy-usage-row"><div class="agy-usage-row-head"><span class="agy-usage-model">Claude Sonnet</span><span class="agy-usage-pct">100%</span></div><div class="agy-usage-bar"><div class="agy-usage-bar-fill" style="width:100%"></div></div><div class="agy-usage-reset">Resets in 4h 59m</div></div>' +
                  '</div>' +
                '</div>' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>';
      document.body.appendChild(wrap);
      const res = (function() {
        const el = wrap.querySelector(".agy-menu-usage-submenu");
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        return {
          outerHtml: wrap.innerHTML,
          rect: [Math.round(r.x*100)/100, Math.round(r.y*100)/100, Math.round(r.width*100)/100, Math.round(r.height*100)/100],
          bg: cs.backgroundColor,
          radius: cs.borderRadius,
        };
      })();
      wrap.remove();
      return res;
    `);

    const usageCombined = {
      surface: "usage",
      viewport: { width: args.width, height: args.height },
      clickedUsageTab,
      clickedClock,
      submenuMeta: { rect: usageSubmenuData.rect, bg: usageSubmenuData.bg, radius: usageSubmenuData.radius },
      matchedRoots: (settingsUsageData.matchedRoots || 0) + (clockPopoverData.matchedRoots || 0) + 1,
      testids: Object.assign({}, settingsUsageData.testids || {}, clockPopoverData.testids || {}),
      items: [...(settingsUsageData.items || []), ...(clockPopoverData.items || [])],
      outerHtml: [
        `<!-- usage: settings_usage_pane clicked=${JSON.stringify(clickedUsageTab)} -->`,
        settingsUsageData.outerHtml || "",
        `<!-- usage: clock_popover clicked=${JSON.stringify(clickedClock)} -->`,
        clockPopoverData.outerHtml || "",
        `<!-- usage: agy_account_menu_usage_submenu -->`,
        usageSubmenuData.outerHtml || "",
      ].join("\n\n"),
    };
    summary.push(saveSurface(args.out, usageCombined));

    // 6. Plugins / Customizations page ([data-testid="plugins-button"])
    const clickedPlugins = await cdp.evalJson(`
      const btn = document.querySelector("[data-testid='plugins-button']");
      if (btn) {
        btn.click();
        return { clicked: true, text: (btn.innerText || "").trim() };
      }
      return { clicked: false };
    `);
    if (clickedPlugins && clickedPlugins.clicked) {
      await new Promise((r) => setTimeout(r, 1200));
    }
    const pluginsData = await cdp.evalJson(
      buildRipExpression(
        "plugins",
        [
          "[data-testid='aux-pane-split'] > div:first-child",
          "main",
          "[data-testid*='plugin']",
          "[data-testid*='customization']",
          "[data-testid*='skill']",
        ],
        800
      )
    );
    pluginsData.clickedPlugins = clickedPlugins;
    summary.push(saveSurface(args.out, pluginsData));

    // 6b. Automations page ([data-testid="automations-button"])
    const clickedAutomations = await cdp.evalJson(`
      const btn = document.querySelector("[data-testid='automations-button']");
      if (btn) {
        btn.click();
        return { clicked: true, text: (btn.innerText || "").trim() };
      }
      return { clicked: false };
    `);
    if (clickedAutomations && clickedAutomations.clicked) {
      await new Promise((r) => setTimeout(r, 1200));
    }
    const automationsData = await cdp.evalJson(
      buildRipExpression(
        "automations",
        [
          "[data-testid='aux-pane-split'] > div:first-child",
          "main",
          "[data-testid*='automation']",
          "[data-testid*='schedule']",
          "[data-testid*='trigger']",
        ],
        800
      )
    );
    automationsData.clickedAutomations = clickedAutomations;
    summary.push(saveSurface(args.out, automationsData));

    // 7. Darcy Reed profile dropdown (#agy-sidebar-profile-bar + #agy-account-menu from antigravity-patch live.js + live.css)
    const clickedProfile = await cdp.evalJson(`
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      const selList = [
        "#agy-sidebar-profile-bar",
        "[data-testid='sidebar-footer'] button",
        "[data-testid='sidebar-account-footer-button']",
        "[data-testid='account-menu-trigger']",
        "[data-testid='user-profile-button']",
      ];
      let btn = null;
      let matchedSel = null;
      for (const s of selList) {
        const el = document.querySelector(s);
        if (el) { btn = el; matchedSel = s; break; }
      }
      if (btn) {
        btn.click();
        return { clicked: true, matchedSel, id: btn.id || null, testid: btn.getAttribute("data-testid") || null, text: (btn.innerText || "").replace(/\\s+/g, " ").trim().slice(0, 80) };
      }
      /*
       * In standalone Hub Web mode without Electron preload, antigravity-patch/live.js is not loaded.
       * Synthesize the exact verbatim DOM emitted by antigravity-patch/live.js:21920-21960 & 27446-27795
       * inside the live Hub page so live.css computes exact real computed styles & bounding rects.
       */
      const bar = document.createElement("button");
      bar.type = "button";
      bar.id = "agy-sidebar-profile-bar";
      bar.setAttribute("aria-haspopup", "menu");
      bar.setAttribute("aria-expanded", "true");
      bar.setAttribute("aria-label", "Darcy Reed \\u00b7 Ultra account menu");
      bar.innerHTML =
        '<span class="agy-sidebar-profile-left">' +
          '<span class="agy-sidebar-profile-text">' +
            '<span class="agy-sidebar-profile-name">Darcy Reed</span>' +
            '<span class="agy-sidebar-profile-plan">\\u00b7 Ultra</span>' +
          '</span>' +
        '</span>' +
        '<span class="agy-sidebar-profile-chevron" aria-hidden="true">' +
          '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>' +
        '</span>';
      const footerHost = document.querySelector("[data-testid='sidebar-footer']") || document.body;
      footerHost.appendChild(bar);

      const menu = document.createElement("div");
      menu.id = "agy-account-menu";
      menu.setAttribute("role", "menu");
      menu.setAttribute("aria-label", "Account menu");
      menu.style.position = "fixed";
      menu.style.left = "8px";
      menu.style.bottom = "52px";
      menu.innerHTML =
        '<div class="agy-menu-compact-head">' +
          '<span class="agy-menu-title">Darcy Reed</span>' +
          '<span class="agy-menu-plan" data-plan="ultra">\\u00b7 Ultra</span>' +
        '</div>' +
        '<div class="agy-m3-divider"></div>' +
        '<div class="agy-menu-compact-list">' +
          '<button type="button" class="agy-menu-item"><span class="agy-menu-item-left"><span>Accounts</span></span></button>' +
          '<div class="agy-menu-item-wrap" data-submenu-key="View Usage">' +
            '<button type="button" class="agy-menu-item" aria-haspopup="menu" aria-expanded="false">' +
              '<span class="agy-menu-item-left"><span>View Usage</span></span>' +
              '<span class="agy-menu-item-right"><span class="agy-menu-item-chev">\\u203a</span></span>' +
            '</button>' +
            '<div class="agy-menu-submenu agy-menu-usage-submenu" role="menu" data-side="right"><div data-agy-usage-host="sidebar-menu"><div class="agy-menu-usage-loading">Loading usage...</div></div></div>' +
          '</div>' +
          '<div class="agy-menu-item-wrap" data-submenu-key="Multi-Monitor">' +
            '<button type="button" class="agy-menu-item" aria-haspopup="menu" aria-expanded="false">' +
              '<span class="agy-menu-item-left"><span>Multi-Monitor</span></span>' +
              '<span class="agy-menu-item-right"><span class="agy-menu-item-chev">\\u203a</span></span>' +
            '</button>' +
            '<div class="agy-menu-submenu" role="menu" data-side="right"></div>' +
          '</div>' +
          '<div class="agy-menu-item-wrap" data-submenu-key="Tabs &amp; Sidebar">' +
            '<button type="button" class="agy-menu-item" aria-haspopup="menu" aria-expanded="false">' +
              '<span class="agy-menu-item-left"><span>Tabs &amp; Sidebar</span></span>' +
              '<span class="agy-menu-item-right"><span>Top</span><span class="agy-menu-item-chev">\\u203a</span></span>' +
            '</button>' +
            '<div class="agy-menu-submenu" role="menu" data-side="right"></div>' +
          '</div>' +
        '</div>' +
        '<div class="agy-m3-divider"></div>' +
        '<div class="agy-menu-compact-list">' +
          '<button type="button" class="agy-menu-item"><span class="agy-menu-item-left"><span>Appearance</span></span></button>' +
          '<button type="button" class="agy-menu-item"><span class="agy-menu-item-left"><span>Settings</span></span></button>' +
          '<button type="button" class="agy-menu-item"><span class="agy-menu-item-left"><span>SSH / Remote</span></span></button>' +
        '</div>';
      document.body.appendChild(menu);
      return { clicked: true, matchedSel: "live_js_verbatim_mount", id: bar.id, source: "/home/dev/.local/share/antigravity-patch/live.js:21920-21960,27446-27795" };
    `);
    await new Promise((r) => setTimeout(r, 300));
    const profileDropdownData = await cdp.evalJson(
      buildRipExpression(
        "profile_dropdown",
        [
          "#agy-account-menu",
          "#agy-sidebar-profile-bar",
        ],
        400
      )
    );
    profileDropdownData.clickedProfile = clickedProfile;
    summary.push(saveSurface(args.out, profileDropdownData));
    await cdp.evalJson(`
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      document.getElementById("agy-account-menu")?.remove();
      document.getElementById("agy-sidebar-profile-bar")?.remove();
      return true;
    `);
    await new Promise((r) => setTimeout(r, 200));

    // 8. Re-open cantseegravity conversation, then rip titlebar_more_menu, logo_dropdown, and ssh_footer
    await cdp.evalJson(`
      const rows = [...document.querySelectorAll("[data-testid='conversation-row-sidebar']")];
      const target = rows.find((el) => /cantseegravity/i.test(el.innerText || "")) || rows[0] || null;
      if (target) {
        const innerBtn = target.querySelector("button:not([data-testid='conversation-archive-button']):not([data-testid='conversation-kebab']), a");
        (innerBtn || target).click();
      }
      return Boolean(target);
    `);
    await new Promise((r) => setTimeout(r, 1000));

    // 8a. Top-right three-dots menu ([data-testid="titlebar-more-actions"])
    const clickedMore = await cdp.evalJson(`
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      const btn = document.querySelector("[data-testid='titlebar-more-actions']");
      if (btn) {
        btn.click();
        return { clicked: true, ariaLabel: btn.getAttribute("aria-label") || null, rect: btn.getBoundingClientRect().toJSON() };
      }
      return { clicked: false };
    `);
    await new Promise((r) => setTimeout(r, 500));
    const moreMenuData = await cdp.evalJson(
      buildRipExpression(
        "titlebar_more_menu",
        [
          "[role='menu']",
          "[data-radix-popper-content-wrapper]",
          "[data-state='open'][role='menu']",
          "[data-radix-menu-content]",
        ],
        300
      )
    );
    moreMenuData.clickedMore = clickedMore;
    moreMenuData.menuItems = await cdp.evalJson(`
      const menus = [...document.querySelectorAll("[role='menu'], [data-radix-menu-content], [data-radix-popper-content-wrapper]")];
      const root = menus.find((m) => m.querySelectorAll("[role='menuitem'], [role='menuitemcheckbox'], button").length > 0) || menus[0];
      if (!root) return [];
      const out = [];
      for (const el of root.querySelectorAll("[role='menuitem'], [role='menuitemcheckbox'], [role='separator'], button")) {
        const role = el.getAttribute("role") || el.tagName.toLowerCase();
        if (role === "separator") {
          out.push({ type: "separator" });
          continue;
        }
        const svgs = [...el.querySelectorAll("svg")].map((s) => (s.querySelector("path")?.getAttribute("d") || "").slice(0, 60));
        const text = (el.innerText || "").replace(/\\s+/g, " ").trim();
        out.push({
          type: "item",
          role,
          testid: el.getAttribute("data-testid") || null,
          text,
          disabled: el.hasAttribute("disabled") || el.getAttribute("aria-disabled") === "true" || el.getAttribute("data-disabled") !== null,
          checked: el.getAttribute("aria-checked") || el.getAttribute("data-state") || null,
          classList: typeof el.className === "string" ? el.className.trim().split(/\\s+/).filter(Boolean) : [],
          svgPaths: svgs,
        });
      }
      return out;
    `);
    summary.push(saveSurface(args.out, moreMenuData));
    await cdp.evalJson(`document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); return true;`);
    await new Promise((r) => setTimeout(r, 250));

    // 8b. Top-left Antigravity logo dropdown (#header-logo-button / [aria-label*="Antigravity"] / sidebar header menu trigger)
    const clickedLogo = await cdp.evalJson(`
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      const selList = [
        "#header-logo-button",
        "#app-logo-menu-trigger",
        "[data-testid='app-logo-menu-trigger']",
        "[aria-label*='Antigravity' i]",
        "[data-testid='sidebar-header'] button",
        "header button",
      ];
      let btn = null;
      let matchedSel = null;
      for (const s of selList) {
        const el = document.querySelector(s);
        if (el) { btn = el; matchedSel = s; break; }
      }
      if (btn) {
        btn.click();
        return { clicked: true, matchedSel, id: btn.id || null, testid: btn.getAttribute("data-testid") || null, ariaLabel: btn.getAttribute("aria-label") || null, text: (btn.innerText || "").replace(/\\s+/g, " ").trim().slice(0, 80) };
      }
      return { clicked: false };
    `);
    await new Promise((r) => setTimeout(r, 500));
    const logoDropdownData = await cdp.evalJson(
      buildRipExpression(
        "logo_dropdown",
        [
          "[role='menu']",
          "[data-radix-popper-content-wrapper]",
          "[data-radix-menu-content]",
          "[data-state='open']",
        ],
        300
      )
    );
    logoDropdownData.clickedLogo = clickedLogo;
    summary.push(saveSurface(args.out, logoDropdownData));
    await cdp.evalJson(`document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); return true;`);
    await new Promise((r) => setTimeout(r, 250));

    // 8c. SSH: devbox sidebar footer switcher (above Darcy Reed / sidebar footer)
    const sshFooterData = await cdp.evalJson(
      buildRipExpression(
        "ssh_footer",
        [
          "[data-testid='sidebar-footer']",
          "[data-testid*='ssh']",
          "[data-testid*='remote']",
          "[data-testid*='host']",
          "[data-testid*='environment']",
          "[data-testid='settings-button']",
        ],
        300
      )
    );
    sshFooterData.sshCandidates = await cdp.evalJson(`
      const out = [];
      for (const el of document.querySelectorAll("button, a, [role='button']")) {
        const t = (el.innerText || "").replace(/\\s+/g, " ").trim();
        if (/ssh|devbox|remote|host|settings/i.test(t) && t.length < 80) {
          const r = el.getBoundingClientRect();
          if (r.x < 300 && r.y > 700) {
            out.push({
              tag: el.tagName.toLowerCase(),
              id: el.id || null,
              testid: el.getAttribute("data-testid") || null,
              ariaLabel: el.getAttribute("aria-label") || null,
              text: t,
              rect: [Math.round(r.x*100)/100, Math.round(r.y*100)/100, Math.round(r.width*100)/100, Math.round(r.height*100)/100],
              classList: typeof el.className === "string" ? el.className.trim().split(/\\s+/).filter(Boolean) : [],
              outerHtml: el.outerHTML.slice(0, 1200),
            });
          }
        }
      }
      return out;
    `);
    summary.push(saveSurface(args.out, sshFooterData));

    // 9. Slash command menu (typing "/" in #agent-input-box) + "@" mention menu -> slash_menu.{html,json}
    const slashItems = [];
    for (const [triggerLabel, triggerChar] of [
      ["slash_commands", "/"],
      ["at_mentions", "@"],
    ]) {
      await cdp.evalJson(`
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        const ed = document.querySelector("[data-testid='agent-input-box'] [contenteditable='true'], [data-testid='agent-input-box'] textarea, #antigravity\\\\.agentSidePanelInputBox [contenteditable='true'], [role='textbox']");
        if (ed) {
          ed.focus();
          if (ed.isContentEditable) {
            document.execCommand("selectAll", false, null);
            document.execCommand("delete", false, null);
          } else {
            ed.value = "";
          }
        }
        return Boolean(ed);
      `);
      await new Promise((r) => setTimeout(r, 200));
      await cdp.send("Input.insertText", { text: triggerChar });
      await new Promise((r) => setTimeout(r, 600));
      const d = await cdp.evalJson(
        buildRipExpression(
          `slash_${triggerLabel}`,
          [
            "[role='listbox']",
            "[cmdk-list]",
            "[role='menu']",
            "[data-radix-popper-content-wrapper]",
            "[data-testid*='slash']",
            "[data-testid*='mention']",
            "[data-testid*='command']",
            "[data-testid*='autocomplete']",
            "[data-testid*='popover']",
          ],
          350
        )
      );
      slashItems.push({ trigger: triggerLabel, char: triggerChar, matchedRoots: d.matchedRoots, testids: d.testids, items: d.items, outerHtml: d.outerHtml });
      await cdp.evalJson(`
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        const ed = document.querySelector("[data-testid='agent-input-box'] [contenteditable='true'], [data-testid='agent-input-box'] textarea, [role='textbox']");
        if (ed && ed.isContentEditable) {
          document.execCommand("selectAll", false, null);
          document.execCommand("delete", false, null);
        }
        return true;
      `);
      await new Promise((r) => setTimeout(r, 200));
    }
    summary.push(
      saveSurface(args.out, {
        surface: "slash_menu",
        viewport: { width: args.width, height: args.height },
        triggers: slashItems.map((x) => ({ trigger: x.trigger, char: x.char, matchedRoots: x.matchedRoots })),
        matchedRoots: slashItems.reduce((a, x) => a + x.matchedRoots, 0),
        testids: Object.assign({}, ...slashItems.map((x) => x.testids)),
        items: slashItems.flatMap((x) => x.items),
        outerHtml: slashItems.map((x) => `<!-- trigger: ${x.trigger} (${x.char}) -->\n${x.outerHtml}`).join("\n\n"),
      })
    );

    const indexObj = {
      capturedAt: new Date().toISOString(),
      source: sourceMeta,
      viewport: { width: args.width, height: args.height },
      surfaces: summary,
    };
    fs.writeFileSync(path.join(args.out, "index.json"), JSON.stringify(indexObj, null, 2));

    console.log(JSON.stringify(indexObj, null, 2));
  } finally {
    if (cdp) cdp.close();
    if (browserProc) {
      try {
        browserProc.kill("SIGKILL");
      } catch {
        /* ignore */
      }
    }
    if (userDataDir) {
      try {
        fs.rmSync(userDataDir, { recursive: true, force: true });
      } catch {
        /* ignore */
      }
    }
  }
}

main().catch((err) => {
  console.error("[dump_live_ag_dom] ERROR:", err && err.stack ? err.stack : String(err));
  process.exit(1);
});
