#!/usr/bin/env node
/**
 * Side-by-side HTML, computed-style, and pixel visual comparator.
 * Renders BOTH Antigravity's captured parity/dom/live_rip/*.html AND
 * Darkmatter's live dist/web/ at exact matching viewports in headless Chrome,
 * computes structural DOM + computed-style + pixel diff metrics, and generates
 * side-by-side 3-panel PNG contact sheets plus an HTML gallery in
 * /tmp/darkmatter-parity-shots/side_by_side/.
 *
 * Zero npm dependencies: uses Node built-ins + headless Chrome CDP + Canvas.
 *
 * Usage:
 *   node tools/html_visual_diff.mjs [--surface <name|list|all>] [--viewport <WxH|list>]
 *                                   [--out <dir>] [--threshold <0-255>] [--json] [--no-sheets]
 */
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");
const DIST_WEB = path.join(REPO_ROOT, "dist", "web");
const LIVE_RIP_DIR = path.join(REPO_ROOT, "parity", "dom", "live_rip");
const PARITY_CSS_DIR = path.join(REPO_ROOT, "parity", "css", "stylesheets");
const LIVE_CSS_PATCH = "/home/user/.local/share/antigravity-patch/live.css";
const DEFAULT_OUT_DIR = "/tmp/darkmatter-parity-shots/side_by_side";

const ALL_SURFACES = [
  "sidebar",
  "header",
  "tabstrip",
  "composer",
  "aux_panel",
  "chat_thread",
  "profile_dropdown",
  "settings",
  "plugins",
  "automations",
  "dropdowns",
  "context_menus",
  "titlebar_more_menu",
  "ssh_footer",
  "slash_menu",
  "usage",
];

const SURFACE_CONFIG = {
  header: {
    dmSelectors: ["#agy-header", '[data-testid="pane-titlebar-toolbar"]', "#top-right-cluster", "header"],
    agClipWidth: 1440,
    agMaxHeight: 160,
    agWrapperStyle: "display:flex;justify-content:flex-end;align-items:center;min-height:44px;padding:8px 12px;background:#0e1014;",
  },
  tabstrip: {
    dmSelectors: ["#agy-browser-tabstrip", '[data-testid="side-panel-tab-strip-scroller"]', ".agy-tabstrip"],
    agClipWidth: 1440,
    agMaxHeight: 120,
    agWrapperStyle: "display:flex;align-items:center;min-height:40px;padding:6px 12px;background:#0e1014;",
  },
  sidebar: {
    dmSelectors: ["#sidebar-pane", "#conversation-list-sidebar", '[data-testid="conversation-list-sidebar"]', "#sidebar-pane-wrap"],
    agClipWidth: 320,
    agMaxHeight: 900,
    agWrapperStyle: "display:block;width:256px;min-height:600px;background:#0e1014;",
  },
  composer: {
    dmSelectors: ['[data-testid="agent-input-box"]', "#agent-input-box"],
    agClipWidth: 820,
    agMaxHeight: 420,
    agWrapperStyle: "display:block;width:720px;padding:48px 24px 20px;background:#0e1014;",
    agClipStage: true,
  },
  aux_panel: {
    openClick: '[data-testid="toggle-aux-sidebar"], #toggle-aux-sidebar',
    closeEscape: false,
    closeClick: '[data-testid="toggle-aux-sidebar"], #toggle-aux-sidebar',
    waitMs: 320,
    dmSelectors: ["#aux-side-panel-wrap", "#aux-side-panel", '[data-testid="aux-side-panel"]'],
    agClipWidth: 420,
    agMaxHeight: 900,
    agWrapperStyle: "display:block;width:360px;min-height:600px;background:#0e1014;",
  },
  chat_thread: {
    dmSelectors: [".csg-live-chat-thread", "#csg-slot-chat", '[data-testid="chat-thread"]'],
    agClipWidth: 960,
    agMaxHeight: 1100,
    agWrapperStyle: "display:block;width:820px;padding:16px 24px;background:#0e1014;",
  },
  profile_dropdown: {
    openClick: '[data-testid="sidebar-account-footer-button"], #sidebar-account-footer-button',
    closeEscape: true,
    waitMs: 260,
    dmSelectors: ["#agy-account-menu", '[data-testid="account-menu"]', "#csg-profile-dropdown", '[role="menu"]'],
    agClipWidth: 420,
    agMaxHeight: 620,
    agWrapperStyle: "display:inline-block;padding:16px;background:#0e1014;",
  },
  settings: {
    openClick: '[data-testid="settings-button"], #settings-button',
    closeEscape: true,
    waitMs: 420,
    dmSelectors: ["#csg-settings-dialog", "#csg-settings-modal", ".csg-settings-modal", '[data-testid="settings-dialog"]', '[role="dialog"]'],
    agClipWidth: 1100,
    agMaxHeight: 820,
    agWrapperStyle: "display:block;width:960px;padding:16px;background:#0e1014;",
  },
  usage: {
    openClick: '#agy-sidebar-usage-toggle-btn, [data-testid="usage-toggle-button"]',
    closeEscape: true,
    waitMs: 360,
    dmSelectors: ["#agy-sidebar-usage-section", "#aux-side-panel-wrap", '[role="dialog"]'],
    agClipWidth: 1100,
    agMaxHeight: 820,
    agWrapperStyle: "display:block;width:960px;padding:16px;background:#0e1014;",
  },
  plugins: {
    openClick: '[data-testid="plugins-button"]',
    closeEscape: true,
    waitMs: 380,
    dmSelectors: ['[data-testid="plugins-marketplace"]', "#plugins-view", "#csg-plugins-modal", "main"],
    agClipWidth: 1200,
    agMaxHeight: 900,
    agWrapperStyle: "display:block;width:1080px;padding:16px;background:#0e1014;",
  },
  automations: {
    openClick: '[data-testid="automations-button"]',
    closeEscape: true,
    waitMs: 320,
    dmSelectors: ['[data-testid="automations-view"]', "#automations-view", ".agy-automations-page", "main"],
    agClipWidth: 1100,
    agMaxHeight: 800,
    agWrapperStyle: "display:block;width:960px;padding:16px;background:#0e1014;",
  },
  dropdowns: {
    openClick: '[data-testid="permissions-selector-trigger"]',
    closeEscape: true,
    waitMs: 260,
    dmSelectors: ["#csg-exec-mode-menu", '[data-testid="permissions-menu"]', '[role="menu"]', '[role="listbox"]'],
    agClipWidth: 520,
    agMaxHeight: 620,
    agWrapperStyle: "display:flex;flex-wrap:wrap;gap:12px;padding:16px;background:#0e1014;",
  },
  context_menus: {
    dmSelectors: ['[role="menu"]', '[data-testid*="context-menu"]'],
    agClipWidth: 520,
    agMaxHeight: 720,
    agWrapperStyle: "display:flex;flex-wrap:wrap;gap:12px;padding:16px;background:#0e1014;",
  },
  titlebar_more_menu: {
    openClick: '[data-testid="titlebar-more-actions"]',
    closeEscape: true,
    waitMs: 260,
    dmSelectors: ['[role="menu"]', "#titlebar-more-menu"],
    agClipWidth: 420,
    agMaxHeight: 620,
    agWrapperStyle: "display:inline-block;padding:16px;background:#0e1014;",
  },
  ssh_footer: {
    openClick: '[data-testid="remote-host-switcher"], #csg-ssh-footer-btn',
    closeEscape: true,
    waitMs: 280,
    dmSelectors: ['[data-testid="remote-host-switcher"]', "#csg-ssh-footer-btn", "#csg-ssh-host-menu", '[role="dialog"]'],
    agClipWidth: 520,
    agMaxHeight: 520,
    agWrapperStyle: "display:block;width:360px;padding:16px;background:#0e1014;",
  },
  slash_menu: {
    dmSelectors: ['[role="listbox"]', "#csg-slash-menu"],
    agClipWidth: 460,
    agMaxHeight: 460,
    agWrapperStyle: "display:inline-block;padding:16px;background:#0e1014;",
  },
};

const COMPARE_STYLE_PROPS = [
  "fontFamily",
  "fontSize",
  "fontWeight",
  "lineHeight",
  "color",
  "backgroundColor",
  "padding",
  "gap",
  "borderRadius",
  "height",
];

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".wasm": "application/wasm",
  ".webmanifest": "application/manifest+json",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
  ".txt": "text/plain; charset=utf-8",
};

function parseArgs(argv) {
  const opts = {
    surfaces: [...ALL_SURFACES],
    viewports: [{ width: 1440, height: 900, label: "1440x900" }],
    outDir: DEFAULT_OUT_DIR,
    threshold: 16,
    jsonOnly: false,
    sheets: true,
    help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--help" || a === "-h") {
      opts.help = true;
    } else if (a === "--surface" && argv[i + 1]) {
      const val = argv[++i].trim();
      const parts = val.split(",").map((s) => s.trim()).filter(Boolean);
      opts.surfaces = parts.includes("all") ? [...ALL_SURFACES] : parts;
    } else if (a.startsWith("--surface=")) {
      const val = a.slice("--surface=".length).trim();
      const parts = val.split(",").map((s) => s.trim()).filter(Boolean);
      opts.surfaces = parts.includes("all") ? [...ALL_SURFACES] : parts;
    } else if (a === "--viewport" && argv[i + 1]) {
      opts.viewports = parseViewports(argv[++i].trim());
    } else if (a.startsWith("--viewport=")) {
      opts.viewports = parseViewports(a.slice("--viewport=".length).trim());
    } else if (a === "--out" && argv[i + 1]) {
      opts.outDir = path.resolve(argv[++i]);
    } else if (a.startsWith("--out=")) {
      opts.outDir = path.resolve(a.slice("--out=".length));
    } else if (a === "--threshold" && argv[i + 1]) {
      opts.threshold = Math.max(0, Math.min(255, Number(argv[++i])));
    } else if (a === "--json") {
      opts.jsonOnly = true;
    } else if (a === "--no-sheets") {
      opts.sheets = false;
    } else {
      throw new Error(`Unknown argument: ${a}`);
    }
  }
  return opts;
}

function parseViewports(val) {
  return val.split(",").map((s) => s.trim()).filter(Boolean).map((part) => {
    const m = /^(\d+)x(\d+)$/.exec(part);
    if (!m) throw new Error(`Invalid viewport: ${part} (expected WxH)`);
    return { width: Number(m[1]), height: Number(m[2]), label: part };
  });
}

function printHelp() {
  console.log(`Usage: node tools/html_visual_diff.mjs [options]

Options:
  --surface <name|list|all>  Surface(s) to compare (comma-separated).
                             Available: ${ALL_SURFACES.join(", ")}
  --viewport <WxH|list>      Viewport(s), default: 1440x900 (also supports 1829x983)
  --out <dir>                Output dir (default: ${DEFAULT_OUT_DIR})
  --threshold <0-255>        Per-channel pixel diff threshold (default: 16)
  --no-sheets                Skip generating 3-panel contact sheet PNGs
  --json                     Print summary JSON only
  --help                     Show this help
`);
}

function findChromeBinary() {
  const candidates = [
    process.env.CHROME_BIN,
    "/usr/bin/google-chrome",
    "/opt/google/chrome/chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/usr/bin/brave-browser",
  ].filter(Boolean);
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error("No Chrome/Chromium binary found. Set CHROME_BIN.");
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitForBody(cdp, expectedPrefix = "http", timeoutMs = 8000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const ok = await cdp.eval(`
        return Boolean(
          document &&
          document.body &&
          document.readyState !== "loading" &&
          (!${JSON.stringify(expectedPrefix)} || location.href.startsWith(${JSON.stringify(expectedPrefix)}))
        );
      `);
      if (ok) return true;
    } catch {}
    await sleep(60);
  }
  return false;
}

function startStaticServer(handlers) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      try {
        const rawUrl = (req.url || "/").split("?")[0].split("#")[0];
        const rel = decodeURIComponent(rawUrl);
        if (handlers(rel, req, res)) return;
        res.writeHead(404);
        res.end("Not found");
      } catch (err) {
        res.writeHead(500);
        res.end(String(err));
      }
    });
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({ server, port: addr.port, url: `http://127.0.0.1:${addr.port}` });
    });
  });
}

function serveFile(res, filePath) {
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, {
    "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
    "Cache-Control": "no-store",
  });
  fs.createReadStream(filePath).pipe(res);
}

function createCombinedServer(renderedPages) {
  return startStaticServer((rel, _req, res) => {
    // 0. Prevent bootstrapSsrSessionOnce() self-reload loop on static dist/web/ servers
    if (rel === "/api/ssr/session") {
      res.writeHead(401, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      res.end('{"ok":false,"authenticated":false}');
      return true;
    }
    // 1. Virtual Antigravity live_rip HTML wrapper pages
    if (rel.startsWith("/__ag_surface__/")) {
      const key = rel.slice("/__ag_surface__/".length);
      const html = renderedPages.get(key);
      if (html !== undefined) {
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
        res.end(html);
        return true;
      }
      return false;
    }
    // 2. Parity stylesheets
    if (rel.startsWith("/__ag_css__/")) {
      const name = path.basename(rel);
      if (name === "live_patch.css" && fs.existsSync(LIVE_CSS_PATCH)) {
        serveFile(res, LIVE_CSS_PATCH);
        return true;
      }
      const p = path.join(PARITY_CSS_DIR, name);
      if (p.startsWith(PARITY_CSS_DIR) && fs.existsSync(p) && fs.statSync(p).isFile()) {
        serveFile(res, p);
        return true;
      }
      return false;
    }
    // 3. Darkmatter dist/web/ static assets + SPA fallback
    const cleanRel = rel === "/" || rel === "" ? "/index.html" : rel;
    const filePath = path.resolve(DIST_WEB, "." + cleanRel);
    if (!filePath.startsWith(DIST_WEB)) {
      res.writeHead(403);
      res.end("Forbidden");
      return true;
    }
    let target = filePath;
    if (fs.existsSync(target) && fs.statSync(target).isDirectory()) {
      target = path.join(target, "index.html");
    }
    if (fs.existsSync(target) && fs.statSync(target).isFile()) {
      serveFile(res, target);
      return true;
    }
    const fallback = path.join(DIST_WEB, "index.html");
    if (!path.extname(cleanRel) && fs.existsSync(fallback)) {
      serveFile(res, fallback);
      return true;
    }
    return false;
  });
}

async function launchChrome(chromeBin) {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "csg-hvdiff-"));
  const args = [
    "--headless=new",
    "--no-sandbox",
    "--disable-gpu-sandbox",
    "--disable-dev-shm-usage",
    "--disable-background-networking",
    "--disable-default-apps",
    "--disable-extensions",
    "--disable-sync",
    "--metrics-recording-only",
    "--no-first-run",
    "--mute-audio",
    "--hide-scrollbars",
    "--disable-background-timer-throttling",
    "--disable-renderer-backgrounding",
    "--disable-backgrounding-occluded-windows",
    "--disable-gpu",
    "--remote-debugging-port=0",
    `--user-data-dir=${userDataDir}`,
    "about:blank",
  ];
  const proc = spawn(chromeBin, args, { stdio: ["ignore", "pipe", "pipe"] });
  const wsUrl = await new Promise((resolve, reject) => {
    let stderr = "";
    const timer = setTimeout(() => {
      reject(new Error(`Timed out waiting for Chrome DevTools URL. stderr=${stderr}`));
    }, 15000);
    proc.stderr.on("data", (chunk) => {
      stderr += chunk.toString("utf8");
      const m = /DevTools listening on (ws:\/\/[^\s]+)/.exec(stderr);
      if (m) {
        clearTimeout(timer);
        resolve(m[1]);
      }
    });
    proc.on("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`Chrome exited early with code ${code}. stderr=${stderr}`));
    });
  });

  const u = new URL(wsUrl);
  const httpBase = `http://${u.hostname}:${u.port}`;
  return {
    proc,
    userDataDir,
    httpBase,
    async close() {
      try {
        proc.kill("SIGTERM");
      } catch {}
      await sleep(150);
      try {
        if (!proc.killed) proc.kill("SIGKILL");
      } catch {}
      try {
        fs.rmSync(userDataDir, { recursive: true, force: true });
      } catch {}
    },
  };
}

class CdpSession {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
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
        if (msg.error) reject(new Error(JSON.stringify(msg.error)));
        else resolve(msg.result);
      }
    });
  }
  async send(method, params = {}) {
    await this.ready;
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP timeout on ${method}`));
      }, 25000);
      this.pending.set(id, {
        resolve: (v) => {
          clearTimeout(timer);
          resolve(v);
        },
        reject: (e) => {
          clearTimeout(timer);
          reject(e);
        },
      });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(body) {
    const res = await this.send("Runtime.evaluate", {
      expression: `JSON.stringify((() => { ${body} })())`,
      returnByValue: true,
      awaitPromise: true,
    });
    if (res.exceptionDetails) {
      throw new Error(
        `Runtime eval error: ${res.exceptionDetails.text || ""} ${res.exceptionDetails.exception?.description || ""}`
      );
    }
    return res.result?.value === undefined ? undefined : JSON.parse(res.result.value);
  }
  async evalAsync(body) {
    const res = await this.send("Runtime.evaluate", {
      expression: `(async () => { ${body} })().then(v => JSON.stringify(v))`,
      returnByValue: true,
      awaitPromise: true,
    });
    if (res.exceptionDetails) {
      throw new Error(
        `Runtime async eval error: ${res.exceptionDetails.text || ""} ${res.exceptionDetails.exception?.description || ""}`
      );
    }
    return res.result?.value === undefined ? undefined : JSON.parse(res.result.value);
  }
  close() {
    try {
      this.ws.close();
    } catch {}
  }
}

async function openPage(httpBase) {
  const res = await fetch(`${httpBase}/json/new?about:blank`, { method: "PUT" });
  const target = await res.json();
  const cdp = new CdpSession(target.webSocketDebuggerUrl);
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  return cdp;
}

async function pressEscape(cdp) {
  await cdp.send("Input.dispatchKeyEvent", {
    type: "keyDown",
    key: "Escape",
    code: "Escape",
    windowsVirtualKeyCode: 27,
    nativeVirtualKeyCode: 27,
  });
  await cdp.send("Input.dispatchKeyEvent", {
    type: "keyUp",
    key: "Escape",
    code: "Escape",
    windowsVirtualKeyCode: 27,
    nativeVirtualKeyCode: 27,
  });
}

function buildAgHtmlDocument(surface, rawHtml) {
  const cfg = SURFACE_CONFIG[surface] || {};
  const wrapperStyle = cfg.agWrapperStyle || "display:block;padding:16px;background:#0e1014;";
  const liveCssHref = fs.existsSync(LIVE_CSS_PATCH)
    ? "/__ag_css__/live_patch.css"
    : "/__ag_css__/live.css";

  // Keep only the single best fragment for multi-fragment captures to avoid duplicates
  let bodyHtml = rawHtml;
  if (surface === "settings" || surface === "usage" || surface === "plugins" || surface === "composer") {
    const parts = rawHtml.split(/<!-- selector:/);
    if (parts.length > 2) {
      let best = "";
      for (let i = 1; i < parts.length; i++) {
        const candidate = "<!-- selector:" + parts[i];
        if (candidate.length > best.length) best = candidate;
      }
      if (best) bodyHtml = best;
    }
  }

  return `<!doctype html>
<html lang="en" class="overlay-scrollbars dark agy-bg-active agy-bg-glass agy-custom-theme-active">
<head>
<meta charset="utf-8">
<title>AG ${surface}</title>
<link rel="stylesheet" href="/__ag_css__/compiled_tailwind.css">
<link rel="stylesheet" href="/__ag_css__/jetbox.css">
<link rel="stylesheet" href="${liveCssHref}">
<style>
  html, body {
    margin: 0;
    padding: 0;
    background: #0e1014;
    color: #fff;
    font-family: "Google Sans Flex", "Google Sans", system-ui, -apple-system, sans-serif;
    overflow: hidden;
  }
  #ag-stage {
    box-sizing: border-box;
    ${wrapperStyle}
  }
</style>
</head>
<body>
<div id="ag-stage">${bodyHtml}</div>
</body>
</html>`;
}

const DOM_STATS_EXPR = (rootSelList) => `
  const sels = ${JSON.stringify(rootSelList)};
  let root = null;
  for (const s of sels) {
    try {
      const el = document.querySelector(s);
      if (el) {
        const r = el.getBoundingClientRect();
        if (r.width > 12 && r.height > 12) { root = el; break; }
      }
    } catch {}
  }
  if (!root) {
    return {
      foundSelector: "none",
      rect: { x: 0, y: 0, w: 1, h: 1 },
      elementCount: 0,
      tags: {},
      testids: [],
      roles: {},
      ariaLabelCount: 0,
      svgCount: 0,
      svgSignatures: [],
      textNodes: 0,
      rootStyle: {},
      byTestId: {},
    };
  }
  const all = Array.from(root.querySelectorAll("*"));
  const tags = {};
  const testids = [];
  const roles = {};
  const ariaLabels = [];
  const svgs = [];
  let textNodes = 0;
  for (const el of all) {
    const t = el.tagName.toLowerCase();
    tags[t] = (tags[t] || 0) + 1;
    const tid = el.getAttribute("data-testid");
    if (tid) testids.push(tid);
    const role = el.getAttribute("role");
    if (role) roles[role] = (roles[role] || 0) + 1;
    const aria = el.getAttribute("aria-label");
    if (aria) ariaLabels.push(aria);
    if (t === "svg") {
      const pathD = Array.from(el.querySelectorAll("path")).map(p => (p.getAttribute("d") || "").slice(0, 48)).join("|");
      svgs.push({ vb: el.getAttribute("viewBox") || "", d: pathD });
    }
  }
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    if (walker.currentNode.nodeValue && walker.currentNode.nodeValue.trim()) textNodes++;
  }
  const rect = root.getBoundingClientRect();
  const cs = getComputedStyle(root);
  const rootStyle = {};
  for (const p of ${JSON.stringify(COMPARE_STYLE_PROPS)}) {
    rootStyle[p] = cs[p];
  }
  const byTestId = {};
  for (const el of root.querySelectorAll("[data-testid]")) {
    const id = el.getAttribute("data-testid");
    if (!id || byTestId[id]) continue;
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    const st = {};
    for (const p of ${JSON.stringify(COMPARE_STYLE_PROPS)}) st[p] = s[p];
    byTestId[id] = {
      tag: el.tagName.toLowerCase(),
      rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
      style: st,
    };
  }
  return {
    foundSelector: root === document.body ? "body" : sels.find(s => { try { return document.querySelector(s) === root; } catch { return false; } }) || "matched",
    rect: { x: Math.max(0, Math.round(rect.x)), y: Math.max(0, Math.round(rect.y)), w: Math.max(1, Math.round(rect.width)), h: Math.max(1, Math.round(rect.height)) },
    elementCount: all.length,
    tags,
    testids: Array.from(new Set(testids)).sort(),
    roles,
    ariaLabelCount: ariaLabels.length,
    svgCount: svgs.length,
    svgSignatures: svgs.slice(0, 40),
    textNodes,
    rootStyle,
    byTestId,
  };
`;

async function captureClippedPng(cdp, rect, vp, maxW, maxH) {
  await cdp.send("Page.bringToFront");
  const x = Math.max(0, Math.floor(rect.x));
  const y = Math.max(0, Math.floor(rect.y));
  const w = Math.max(1, Math.min(vp.width - x, Math.ceil(Math.min(rect.w || vp.width, maxW || vp.width))));
  const h = Math.max(1, Math.min(vp.height - y, Math.ceil(Math.min(rect.h || vp.height, maxH || vp.height))));
  const { data } = await cdp.send("Page.captureScreenshot", {
    format: "png",
    fromSurface: true,
    clip: { x, y, width: w, height: h, scale: 1 },
  });
  return { base64: data, width: w, height: h };
}

function normVal(prop, v) {
  if (v === undefined || v === null) return "";
  let s = String(v).trim().replace(/\s+/g, " ");
  if (prop === "backgroundColor" || prop === "color") {
    if (s === "transparent" || s === "rgba(0, 0, 0, 0)") return "rgba(0,0,0,0)";
    s = s.replace(/\s*,\s*/g, ",");
  }
  if (prop === "fontFamily") {
    s = s.split(",")[0].trim().replace(/^["']|["']$/g, "").toLowerCase();
  }
  if (prop === "gap" && (s === "normal" || s === "0")) s = "0px";
  return s;
}

function compareDomStats(ag, dm, surfaceJson) {
  const agTidSet = new Set(ag.testids);
  const dmTidSet = new Set(dm.testids);
  const missingTestids = ag.testids.filter((t) => !dmTidSet.has(t));
  const extraTestids = dm.testids.filter((t) => !agTidSet.has(t));
  const sharedTestids = ag.testids.filter((t) => dmTidSet.has(t));

  const domMatchPct = ag.testids.length > 0
    ? Math.round((sharedTestids.length / ag.testids.length) * 1000) / 10
    : (ag.elementCount > 0 ? Math.round((Math.min(ag.elementCount, dm.elementCount) / Math.max(ag.elementCount, dm.elementCount)) * 1000) / 10 : 100);

  const styleDiffs = [];
  // Compare shared testid nodes first
  for (const tid of sharedTestids) {
    const aNode = ag.byTestId[tid];
    const dNode = dm.byTestId[tid];
    if (!aNode || !dNode) continue;
    for (const p of COMPARE_STYLE_PROPS) {
      const av = normVal(p, aNode.style[p]);
      const dv = normVal(p, dNode.style[p]);
      if (av !== dv) {
        styleDiffs.push({ target: `[data-testid="${tid}"]`, prop: p, ag: av, dm: dv });
      }
    }
  }
  // Fallback: compare root styles against live_rip JSON first item if available
  if (surfaceJson && Array.isArray(surfaceJson.items) && surfaceJson.items[0]?.root?.style) {
    const refStyle = surfaceJson.items[0].root.style;
    for (const p of COMPARE_STYLE_PROPS) {
      if (refStyle[p] === undefined) continue;
      const av = normVal(p, refStyle[p]);
      const dv = normVal(p, dm.rootStyle[p]);
      if (av !== dv) {
        styleDiffs.push({ target: "(root)", prop: p, ag: av, dm: dv });
      }
    }
  }

  // SVG mismatch count
  const agSvgSet = new Set(ag.svgSignatures.map((s) => s.d).filter(Boolean));
  const dmSvgSet = new Set(dm.svgSignatures.map((s) => s.d).filter(Boolean));
  let matchedSvgs = 0;
  for (const d of agSvgSet) {
    if (dmSvgSet.has(d)) matchedSvgs++;
  }

  return {
    agElements: ag.elementCount,
    dmElements: dm.elementCount,
    agTestids: ag.testids.length,
    dmTestids: dm.testids.length,
    sharedTestids: sharedTestids.length,
    missingTestids: missingTestids.slice(0, 30),
    extraTestids: extraTestids.slice(0, 30),
    domMatchPct,
    agSvgs: ag.svgCount,
    dmSvgs: dm.svgCount,
    matchedSvgPaths: matchedSvgs,
    uniqueAgSvgPaths: agSvgSet.size,
    styleDiffCount: styleDiffs.length,
    styleDiffs: styleDiffs.slice(0, 60),
    dmMatchedSelector: dm.foundSelector,
  };
}

function formatTextDiff(surface, vpLabel, domDiff, pxDiff, agShot, dmShot) {
  const lines = [];
  lines.push(`=== HTML & Visual Parity Diff: ${surface} (${vpLabel}) ===`);
  lines.push(`AG shot: ${agShot.width}x${agShot.height} | DM shot: ${dmShot.width}x${dmShot.height} | DM selector: ${domDiff.dmMatchedSelector}`);
  lines.push(`Pixel diff: ${pxDiff.pixelDiffPct}% (MAE=${pxDiff.meanAbsError}/255, threshold=${pxDiff.threshold}, match=${pxDiff.pixelMatchPct}%)`);
  lines.push(`DOM elements: AG=${domDiff.agElements} vs DM=${domDiff.dmElements} | testids match: ${domDiff.sharedTestids}/${domDiff.agTestids} (${domDiff.domMatchPct}%)`);
  lines.push(`SVGs: AG=${domDiff.agSvgs} vs DM=${domDiff.dmSvgs} | matching path signatures: ${domDiff.matchedSvgPaths}/${domDiff.uniqueAgSvgPaths}`);
  lines.push("");
  if (domDiff.missingTestids.length > 0) {
    lines.push(`Missing data-testid in DM (${domDiff.missingTestids.length}):`);
    for (const t of domDiff.missingTestids) lines.push(`  - ${t}`);
    lines.push("");
  }
  if (domDiff.extraTestids.length > 0) {
    lines.push(`Extra data-testid in DM (${domDiff.extraTestids.length}):`);
    for (const t of domDiff.extraTestids) lines.push(`  + ${t}`);
    lines.push("");
  }
  lines.push(`Computed-style diffs (${domDiff.styleDiffCount}):`);
  if (domDiff.styleDiffs.length === 0) {
    lines.push("  (none)");
  } else {
    for (const d of domDiff.styleDiffs) {
      lines.push(`  ${d.target} :: ${d.prop}: AG=${JSON.stringify(d.ag)} | DM=${JSON.stringify(d.dm)}`);
    }
  }
  lines.push("");
  return lines.join("\n");
}

async function computeDiffAndSheet(compCdp, opts) {
  const { agBase64, dmBase64, threshold, title, subtitle, makeSheet } = opts;
  return compCdp.evalAsync(`
    const loadImg = (b64) => new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => res(img);
      img.onerror = rej;
      img.src = "data:image/png;base64," + b64;
    });
    const agImg = await loadImg(${JSON.stringify(agBase64)});
    const dmImg = await loadImg(${JSON.stringify(dmBase64)});

    const w = Math.max(agImg.width, dmImg.width, 1);
    const h = Math.max(agImg.height, dmImg.height, 1);

    const cAg = document.createElement("canvas");
    cAg.width = w; cAg.height = h;
    const xAg = cAg.getContext("2d");
    xAg.fillStyle = "#0e1014";
    xAg.fillRect(0, 0, w, h);
    xAg.drawImage(agImg, 0, 0);

    const cDm = document.createElement("canvas");
    cDm.width = w; cDm.height = h;
    const xDm = cDm.getContext("2d");
    xDm.fillStyle = "#0e1014";
    xDm.fillRect(0, 0, w, h);
    xDm.drawImage(dmImg, 0, 0);

    const dAg = xAg.getImageData(0, 0, w, h).data;
    const dDm = xDm.getImageData(0, 0, w, h).data;

    const cDiff = document.createElement("canvas");
    cDiff.width = w; cDiff.height = h;
    const xDiff = cDiff.getContext("2d");
    const outImg = xDiff.createImageData(w, h);
    const dOut = outImg.data;

    const thr = ${Number(threshold)};
    const totalPx = w * h;
    let diffPx = 0;
    let sumErr = 0;

    for (let i = 0; i < dAg.length; i += 4) {
      const dr = Math.abs(dAg[i] - dDm[i]);
      const dg = Math.abs(dAg[i + 1] - dDm[i + 1]);
      const db = Math.abs(dAg[i + 2] - dDm[i + 2]);
      const mx = Math.max(dr, dg, db);
      sumErr += (dr + dg + db) / 3;
      if (mx > thr) {
        diffPx++;
        // Bright magenta heatmap scaled by delta intensity
        const intensity = Math.min(255, 110 + mx);
        dOut[i] = intensity;
        dOut[i + 1] = 24;
        dOut[i + 2] = Math.min(255, 150 + Math.floor(mx * 0.4));
        dOut[i + 3] = 255;
      } else {
        // Dimmed baseline for spatial context
        dOut[i] = Math.floor(dAg[i] * 0.25);
        dOut[i + 1] = Math.floor(dAg[i + 1] * 0.25);
        dOut[i + 2] = Math.floor(dAg[i + 2] * 0.25);
        dOut[i + 3] = 255;
      }
    }
    xDiff.putImageData(outImg, 0, 0);

    const pixelDiffPct = Math.round((diffPx / totalPx) * 10000) / 100;
    const pixelMatchPct = Math.round((100 - pixelDiffPct) * 100) / 100;
    const meanAbsError = Math.round((sumErr / totalPx) * 100) / 100;

    const diffBase64 = cDiff.toDataURL("image/png").split(",")[1];
    let sheetBase64 = null;

    if (${Boolean(makeSheet)}) {
      const pad = 16;
      const gap = 14;
      const headerH = 58;
      const labelH = 26;
      const maxPanelW = 540;
      const minPanelW = 320;
      const scale = Math.min(1, maxPanelW / w);
      const drawW = Math.max(1, Math.round(w * scale));
      const drawH = Math.max(1, Math.round(h * scale));
      const pw = Math.max(minPanelW, drawW);
      const ph = Math.max(96, drawH);
      const sw = pad * 2 + pw * 3 + gap * 2;
      const sh = headerH + labelH + ph + pad;

      const cSheet = document.createElement("canvas");
      cSheet.width = sw; cSheet.height = sh;
      const ctx = cSheet.getContext("2d");
      ctx.fillStyle = "#090b0f";
      ctx.fillRect(0, 0, sw, sh);

      // Header bar
      ctx.fillStyle = "#12151c";
      ctx.fillRect(0, 0, sw, headerH);
      ctx.fillStyle = "#262c38";
      ctx.fillRect(0, headerH - 1, sw, 1);

      ctx.fillStyle = "#f1f5f9";
      ctx.font = "600 16px system-ui, -apple-system, sans-serif";
      ctx.fillText(${JSON.stringify(title)}, pad, 26);

      ctx.fillStyle = "#94a3b8";
      ctx.font = "400 12px monospace";
      const sub = ${JSON.stringify(subtitle)} + "  |  pxDiff=" + pixelDiffPct.toFixed(2) + "%  MAE=" + meanAbsError.toFixed(2);
      ctx.fillText(sub, pad, 46);

      const labels = [
        "AG live_rip (" + agImg.width + "x" + agImg.height + ")",
        "DM dist/web (" + dmImg.width + "x" + dmImg.height + ")",
        "DIFF (" + pixelDiffPct.toFixed(2) + "% changed)",
      ];
      const panels = [cAg, cDm, cDiff];
      for (let i = 0; i < 3; i++) {
        const px = pad + i * (pw + gap);
        ctx.fillStyle = i === 2 ? "#f472b6" : "#cbd5e1";
        ctx.font = "600 11px monospace";
        ctx.fillText(labels[i], px, headerH + 17);

        ctx.strokeStyle = "#2a3140";
        ctx.lineWidth = 1;
        ctx.fillStyle = "#0e1014";
        ctx.fillRect(px, headerH + labelH, pw, ph);
        const offX = px + Math.round((pw - drawW) / 2);
        const offY = headerH + labelH + Math.round((ph - drawH) / 2);
        ctx.drawImage(panels[i], offX, offY, drawW, drawH);
        ctx.strokeRect(px + 0.5, headerH + labelH + 0.5, pw - 1, ph - 1);
      }
      sheetBase64 = cSheet.toDataURL("image/png").split(",")[1];
    }

    return {
      width: w,
      height: h,
      agWidth: agImg.width,
      agHeight: agImg.height,
      dmWidth: dmImg.width,
      dmHeight: dmImg.height,
      diffPixels: diffPx,
      totalPixels: totalPx,
      pixelDiffPct,
      pixelMatchPct,
      meanAbsError,
      threshold: thr,
      diffBase64,
      sheetBase64,
    };
  `);
}

function buildHtmlGallery(summary) {
  const rows = summary.results.map((r) => {
    const badgeColor = r.pixelDiffPct <= 5 ? "#16a34a" : (r.pixelDiffPct <= 25 ? "#ca8a04" : "#dc2626");
    return `<div class="card">
      <div class="card-head">
        <span class="name">${r.surface} <small>${r.viewport}</small></span>
        <span class="badges">
          <span class="badge" style="background:${badgeColor}">px diff ${r.pixelDiffPct.toFixed(2)}%</span>
          <span class="badge slate">DOM ${r.dom.domMatchPct}%</span>
          <span class="badge slate">style diffs ${r.dom.styleDiffCount}</span>
          <span class="badge slate">SVG ${r.dom.matchedSvgPaths}/${r.dom.uniqueAgSvgPaths}</span>
        </span>
      </div>
      ${r.files.sheet ? `<a href="${path.basename(r.files.sheet)}" target="_blank"><img src="${path.basename(r.files.sheet)}" alt="${r.surface} side-by-side"></a>` : ""}
      <div class="links">
        <a href="${path.basename(r.files.ag)}" target="_blank">AG PNG</a>
        <a href="${path.basename(r.files.dm)}" target="_blank">DM PNG</a>
        <a href="${path.basename(r.files.diff)}" target="_blank">Diff PNG</a>
        <a href="${path.basename(r.files.textDiff)}" target="_blank">HTML &amp; Style Diff</a>
      </div>
    </div>`;
  }).join("\n");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Darkmatter vs Antigravity Side-by-Side Parity Gallery</title>
<style>
  body { margin:0; padding:24px; background:#090b0f; color:#e2e8f0; font-family:system-ui,-apple-system,sans-serif; }
  h1 { margin:0 0 6px; font-size:20px; }
  .meta { color:#94a3b8; font-size:13px; margin-bottom:20px; font-family:monospace; }
  .card { background:#11151d; border:1px solid #232a38; border-radius:10px; padding:14px; margin-bottom:18px; }
  .card-head { display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px; }
  .name { font-weight:600; font-size:15px; }
  .name small { color:#94a3b8; font-weight:400; margin-left:6px; font-family:monospace; }
  .badges { display:flex; gap:6px; flex-wrap:wrap; }
  .badge { font-family:monospace; font-size:11px; padding:3px 8px; border-radius:999px; color:#fff; }
  .badge.slate { background:#1f2937; color:#cbd5e1; }
  .card img { width:100%; height:auto; display:block; border-radius:6px; border:1px solid #1e2430; }
  .links { margin-top:8px; display:flex; gap:14px; font-size:12px; font-family:monospace; }
  .links a { color:#60a5fa; text-decoration:none; }
  .links a:hover { text-decoration:underline; }
</style>
</head>
<body>
<h1>Darkmatter vs Antigravity Side-by-Side Parity</h1>
<div class="meta">Generated ${summary.generatedAt} | Surfaces: ${summary.results.length} | Threshold: ${summary.threshold} | Avg Pixel Diff: ${summary.avgPixelDiffPct}% | Avg DOM Match: ${summary.avgDomMatchPct}%</div>
${rows}
</body>
</html>`;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    printHelp();
    return;
  }

  fs.mkdirSync(opts.outDir, { recursive: true });
  const chromeBin = findChromeBinary();

  // Prepare Antigravity wrapped HTML documents in memory
  const renderedPages = new Map();
  const validSurfaces = [];
  for (const surface of opts.surfaces) {
    const htmlPath = path.join(LIVE_RIP_DIR, `${surface}.html`);
    if (!fs.existsSync(htmlPath)) continue;
    const rawHtml = fs.readFileSync(htmlPath, "utf8").trim();
    if (!rawHtml) continue;
    renderedPages.set(`${surface}.html`, buildAgHtmlDocument(surface, rawHtml));
    validSurfaces.push(surface);
  }

  if (validSurfaces.length === 0) {
    throw new Error(`No non-empty live_rip HTML files matched surfaces: ${opts.surfaces.join(", ")}`);
  }

  const server = await createCombinedServer(renderedPages);
  const chrome = await launchChrome(chromeBin);
  const results = [];

  try {
    const agCdp = await openPage(chrome.httpBase);
    const dmCdp = await openPage(chrome.httpBase);
    const compCdp = await openPage(chrome.httpBase);

    for (const vp of opts.viewports) {
      await agCdp.send("Emulation.setDeviceMetricsOverride", {
        width: vp.width,
        height: vp.height,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await dmCdp.send("Emulation.setDeviceMetricsOverride", {
        width: vp.width,
        height: vp.height,
        deviceScaleFactor: 1,
        mobile: false,
      });

      // Load Darkmatter once per viewport and let it hydrate past any boot redirect
      await dmCdp.send("Page.bringToFront");
      await dmCdp.send("Page.navigate", { url: `${server.url}/?new=1&legacy=1` });
      await sleep(800);
      await waitForBody(dmCdp, `${server.url}/`, 8000);
      // Wait for real shell nodes + hydration + CSS to settle (avoid Times New Roman / 0px HTML shell)
      const hydStart = Date.now();
      while (Date.now() - hydStart < 10000) {
        const ready = await dmCdp.eval(`
          const sb = document.querySelector("#sidebar-pane");
          const ab = document.querySelector("#agent-input-box");
          const btn = document.querySelector('[data-testid="settings-button"]');
          if (!sb || !ab || !btn || !document.body) return false;
          const r = ab.getBoundingClientRect();
          const ff = (getComputedStyle(document.body).fontFamily || "").toLowerCase();
          return r.width > 200 && r.height > 40 && !ff.includes("times new roman") && document.readyState !== "loading";
        `).catch(() => false);
        if (ready) break;
        await sleep(220);
      }
      await sleep(900);

      for (const surface of validSurfaces) {
        try {
        const cfg = SURFACE_CONFIG[surface] || {};
        const jsonPath = path.join(LIVE_RIP_DIR, `${surface}.json`);
        const surfaceJson = fs.existsSync(jsonPath)
          ? JSON.parse(fs.readFileSync(jsonPath, "utf8"))
          : null;

        // 1. Render Antigravity captured HTML
        const agUrl = `${server.url}/__ag_surface__/${surface}.html`;
        await agCdp.send("Page.bringToFront");
        await agCdp.send("Page.navigate", { url: agUrl });
        await sleep(120);
        await waitForBody(agCdp, agUrl, 5000);
        await sleep(160);
        const agDom = await agCdp.eval(DOM_STATS_EXPR([cfg.agClipStage ? "#ag-stage" : "#ag-stage > *"]));
        const agShot = await captureClippedPng(
          agCdp,
          agDom.rect,
          vp,
          cfg.agClipWidth || vp.width,
          cfg.agMaxHeight || vp.height
        );

        // 2. Activate matching surface in Darkmatter (if it has an opener)
        await dmCdp.send("Page.bringToFront");
        const dmSelectors = cfg.dmSelectors || ["body"];
        if (cfg.openClick) {
          for (let attempt = 0; attempt < 3; attempt++) {
            await dmCdp.eval(`
              const sels = ${JSON.stringify(cfg.openClick)}.split(",").map(s => s.trim());
              for (const s of sels) {
                const el = document.querySelector(s);
                if (el) { el.click(); return true; }
              }
              return false;
            `);
            await sleep(cfg.waitMs || 350);
            const opened = await dmCdp.eval(`
              const sels = ${JSON.stringify(dmSelectors)};
              return sels.some(s => {
                try {
                  const el = document.querySelector(s);
                  if (!el) return false;
                  const r = el.getBoundingClientRect();
                  const cs = getComputedStyle(el);
                  return r.width > 8 && r.height > 8 && cs.display !== "none" && cs.visibility !== "hidden";
                } catch { return false; }
              });
            `).catch(() => false);
            if (opened) break;
          }
        }

        // Wait up to 4s for the exact Darkmatter surface selector to mount with non-zero rect
        let dmDom = await dmCdp.eval(DOM_STATS_EXPR(dmSelectors));
        if (dmDom.foundSelector === "body" || dmDom.foundSelector === "none") {
          const waitStart = Date.now();
          while (Date.now() - waitStart < 4000) {
            await sleep(180);
            dmDom = await dmCdp.eval(DOM_STATS_EXPR(dmSelectors));
            if (dmDom.foundSelector !== "body" && dmDom.foundSelector !== "none") break;
          }
        }
        // Extra 8px margin around composer so snow ridge and card border are cleanly visible
        const dmClipRect = surface === "composer" && dmDom.foundSelector !== "body"
          ? {
              x: Math.max(0, dmDom.rect.x - 8),
              y: Math.max(0, dmDom.rect.y - 40),
              w: dmDom.rect.w + 16,
              h: dmDom.rect.h + 48,
            }
          : dmDom.rect;
        const dmShot = await captureClippedPng(
          dmCdp,
          dmClipRect,
          vp,
          cfg.agClipWidth || vp.width,
          cfg.agMaxHeight || vp.height
        );

        // Close opened overlay/panel before moving to next surface
        if (cfg.closeEscape) {
          await pressEscape(dmCdp);
          await sleep(160);
        } else if (cfg.closeClick) {
          await dmCdp.eval(`
            const sels = ${JSON.stringify(cfg.closeClick)}.split(",").map(s => s.trim());
            for (const s of sels) {
              const el = document.querySelector(s);
              if (el) { el.click(); return true; }
            }
            return false;
          `);
          await sleep(160);
        }

        // 3. Structural HTML + computed-style diff
        const domDiff = compareDomStats(agDom, dmDom, surfaceJson);

        // 4. Pixel diff + 3-panel contact sheet inside Chrome Canvas
        const pxRes = await computeDiffAndSheet(compCdp, {
          agBase64: agShot.base64,
          dmBase64: dmShot.base64,
          threshold: opts.threshold,
          title: `${surface}  [${vp.label}]  Antigravity vs Darkmatter`,
          subtitle: `DOM ${domDiff.domMatchPct}% (${domDiff.sharedTestids}/${domDiff.agTestids} testids)  |  styleDiffs=${domDiff.styleDiffCount}  |  SVG=${domDiff.matchedSvgPaths}/${domDiff.uniqueAgSvgPaths}`,
          makeSheet: opts.sheets,
        });

        // 5. Write artifacts
        const agFile = path.join(opts.outDir, `ag_${surface}_${vp.label}.png`);
        const dmFile = path.join(opts.outDir, `dm_${surface}_${vp.label}.png`);
        const diffFile = path.join(opts.outDir, `diff_${surface}_${vp.label}.png`);
        const sheetFile = opts.sheets ? path.join(opts.outDir, `sbs_${surface}_${vp.label}.png`) : null;
        const textDiffFile = path.join(opts.outDir, `${surface}_${vp.label}.html_diff.txt`);

        fs.writeFileSync(agFile, Buffer.from(agShot.base64, "base64"));
        fs.writeFileSync(dmFile, Buffer.from(dmShot.base64, "base64"));
        fs.writeFileSync(diffFile, Buffer.from(pxRes.diffBase64, "base64"));
        if (sheetFile && pxRes.sheetBase64) {
          fs.writeFileSync(sheetFile, Buffer.from(pxRes.sheetBase64, "base64"));
        }
        const textDiff = formatTextDiff(surface, vp.label, domDiff, pxRes, agShot, dmShot);
        fs.writeFileSync(textDiffFile, textDiff, "utf8");

        results.push({
          surface,
          viewport: vp.label,
          pixelDiffPct: pxRes.pixelDiffPct,
          pixelMatchPct: pxRes.pixelMatchPct,
          meanAbsError: pxRes.meanAbsError,
          dimensions: {
            ag: `${agShot.width}x${agShot.height}`,
            dm: `${dmShot.width}x${dmShot.height}`,
            canvas: `${pxRes.width}x${pxRes.height}`,
          },
          dom: domDiff,
          files: {
            ag: agFile,
            dm: dmFile,
            diff: diffFile,
            sheet: sheetFile,
            textDiff: textDiffFile,
          },
        });
        } catch (err) {
          console.error(`[html_visual_diff] surface=${surface} vp=${vp.label} error:`, err.message);
        }
      }
    }

    agCdp.close();
    dmCdp.close();
    compCdp.close();
  } finally {
    await chrome.close();
    server.server.close();
  }

  const avgPixelDiffPct = results.length
    ? Math.round((results.reduce((s, r) => s + r.pixelDiffPct, 0) / results.length) * 100) / 100
    : 0;
  const avgDomMatchPct = results.length
    ? Math.round((results.reduce((s, r) => s + r.dom.domMatchPct, 0) / results.length) * 10) / 10
    : 0;

  const summary = {
    generatedAt: new Date().toISOString(),
    distWeb: DIST_WEB,
    liveRipDir: LIVE_RIP_DIR,
    outDir: opts.outDir,
    threshold: opts.threshold,
    avgPixelDiffPct,
    avgDomMatchPct,
    results,
  };

  const summaryPath = path.join(opts.outDir, "summary.json");
  fs.writeFileSync(summaryPath, JSON.stringify(summary, null, 2), "utf8");
  const galleryPath = path.join(opts.outDir, "index.html");
  fs.writeFileSync(galleryPath, buildHtmlGallery(summary), "utf8");

  if (opts.jsonOnly) {
    console.log(JSON.stringify(summary, null, 2));
  } else {
    console.log(`Side-by-side HTML & visual parity report (${results.length} comparisons)`);
    console.log(`Output: ${opts.outDir}`);
    console.log(`Gallery: ${galleryPath}`);
    console.log(`Summary: ${summaryPath}`);
    console.log("");
    for (const r of results) {
      const sheetName = r.files.sheet ? path.basename(r.files.sheet) : "(no sheet)";
      console.log(
        `  ${r.surface.padEnd(20)} ${r.viewport}  pxDiff=${r.pixelDiffPct.toFixed(2).padStart(6)}%  DOM=${String(r.dom.domMatchPct).padStart(5)}% (${r.dom.sharedTestids}/${r.dom.agTestids})  styleDiffs=${String(r.dom.styleDiffCount).padStart(3)}  sheet=${sheetName}`
      );
    }
    console.log("");
    console.log(`Avg pixel diff: ${avgPixelDiffPct}% | Avg DOM match: ${avgDomMatchPct}%`);
  }

  process.exit(0);
}

main().catch((err) => {
  console.error("[html_visual_diff] FATAL:", err);
  process.exit(1);
});
