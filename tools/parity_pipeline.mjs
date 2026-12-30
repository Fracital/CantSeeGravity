#!/usr/bin/env node
/**
 * Automated, zero-dep Node.js + Headless Chrome CDP parity verification pipeline.
 * Compares dist/web/ against parity/dom/live_rip/*.{html,json} and
 * /home/user/.local/share/antigravity-patch/live.css.
 *
 * Usage:
 *   node tools/parity_pipeline.mjs [--surface <name>] [--viewport <WxH>] [--out <dir>] [--json] [--no-shots] [--soft]
 */
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");
const DIST_WEB = path.join(REPO_ROOT, "dist", "web");
const LIVE_RIP_DIR = path.join(REPO_ROOT, "parity", "dom", "live_rip");
const LIVE_CSS_PATH = "/home/user/.local/share/antigravity-patch/live.css";
const DEFAULT_OUT_DIR = "/tmp/darkmatter-parity-shots";

const ALL_SURFACES = [
  "sidebar",
  "header",
  "composer",
  "aux_panel",
  "profile_dropdown",
  "settings",
  "plugins",
  "chat_thread",
  "automations",
  "dropdowns",
  "context_menus",
];

const STYLE_PROPS = [
  "fontFamily",
  "fontWeight",
  "fontSize",
  "color",
  "backgroundColor",
  "padding",
  "margin",
  "gap",
  "borderRadius",
  "height",
];

const DEFAULT_VIEWPORTS = [
  { width: 1440, height: 900, label: "1440x900" },
  { width: 1829, height: 983, label: "1829x983" },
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

const POPUP_CHECKS = [
  {
    name: "permissions",
    label: "Turbo v (Permissions)",
    triggerSelectors: [
      '[data-testid="permissions-selector-trigger"]',
      'button[aria-label*="permissions" i]',
    ],
    popupSelectors: [
      '[data-testid="permissions-menu"]',
      "#csg-exec-mode-menu",
      "#csg-permissions-menu",
      '[role="menu"]',
      '[role="listbox"]',
    ],
    expectedSide: "above",
    gapMin: 4,
    gapMax: 8,
  },
  {
    name: "model_picker",
    label: "Model Picker",
    triggerSelectors: [
      '[data-testid="model-selector-trigger"]',
      'button[aria-label*="Select model" i]',
    ],
    popupSelectors: [
      "#csg-model-selector-panel",
      '[data-testid="model-selector-panel"]',
      '[role="menu"]',
      '[role="listbox"]',
    ],
    expectedSide: "above",
    gapMin: 4,
    gapMax: 8,
  },
  {
    name: "add_context",
    label: "+ button (Add Context)",
    triggerSelectors: [
      '[data-testid="add-context-button"]',
      'button[aria-label*="Add Context" i]',
    ],
    popupSelectors: [
      "#csg-add-context-menu",
      '[data-testid="add-context-menu"]',
      '[role="menu"]',
      '[role="listbox"]',
    ],
    expectedSide: "above",
    gapMin: 4,
    gapMax: 8,
  },
  {
    name: "jail",
    label: "Jail v",
    triggerSelectors: [
      '[data-testid="jail-selector-trigger"]',
      "#csg-jail-switcher",
      '[data-testid="sidebar-jail-button"]',
    ],
    popupSelectors: [
      "#csg-jail-menu",
      '[data-testid="jail-menu"]',
      '[role="menu"]',
      '[role="listbox"]',
    ],
    expectedSide: "any",
    gapMin: 4,
    gapMax: 8,
  },
  {
    name: "branch",
    label: "main v (Branch)",
    triggerSelectors: [
      '[data-testid="branch-pill-trigger"]',
      "#csg-branch-picker",
    ],
    popupSelectors: [
      "#csg-branch-menu",
      '[data-testid="branch-menu"]',
      '[role="menu"]',
      '[role="listbox"]',
    ],
    expectedSide: "any",
    gapMin: 4,
    gapMax: 8,
  },
  {
    name: "profile_footer",
    label: "Profile Footer",
    triggerSelectors: [
      '[data-testid="sidebar-account-footer-button"]',
      "#sidebar-account-footer-button",
    ],
    popupSelectors: [
      "#agy-account-menu",
      '[data-testid="account-menu"]',
      "#csg-profile-dropdown",
      '[role="menu"]',
      '[role="dialog"]',
    ],
    expectedSide: "above",
    gapMin: 4,
    gapMax: 8,
  },
];

const SURFACE_OPENERS = {
  aux_panel: {
    click: '[data-testid="toggle-aux-sidebar"], #toggle-aux-sidebar',
    close: '[data-testid="toggle-aux-sidebar"], #toggle-aux-sidebar',
    waitMs: 280,
  },
  profile_dropdown: {
    click: '[data-testid="sidebar-account-footer-button"], #sidebar-account-footer-button',
    escape: true,
    waitMs: 220,
  },
  settings: {
    click: '[data-testid="settings-button"]',
    escape: true,
    waitMs: 320,
  },
  plugins: {
    click: '[data-testid="plugins-button"]',
    backClick: '#sidebar-navigation-items button, [data-testid="new-conversation-button"]',
    escape: true,
    waitMs: 320,
  },
  automations: {
    click: '[data-testid="automations-button"]',
    escape: true,
    waitMs: 280,
  },
  dropdowns: {
    click: '[data-testid="permissions-selector-trigger"]',
    escape: true,
    waitMs: 220,
  },
};

function parseArgs(argv) {
  const opts = {
    surfaces: [...ALL_SURFACES],
    viewports: [...DEFAULT_VIEWPORTS],
    outDir: DEFAULT_OUT_DIR,
    jsonOnly: false,
    shots: true,
    soft: false,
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
      const val = argv[++i].trim();
      const m = /^(\d+)x(\d+)$/.exec(val);
      if (!m) throw new Error(`Invalid --viewport value: ${val} (expected WxH)`);
      opts.viewports = [{ width: Number(m[1]), height: Number(m[2]), label: val }];
    } else if (a === "--out" && argv[i + 1]) {
      opts.outDir = path.resolve(argv[++i]);
    } else if (a === "--json") {
      opts.jsonOnly = true;
    } else if (a === "--no-shots") {
      opts.shots = false;
    } else if (a === "--soft") {
      opts.soft = true;
    } else {
      throw new Error(`Unknown argument: ${a}`);
    }
  }
  return opts;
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

function startStaticServer(rootDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const rawUrl = (req.url || "/").split("?")[0].split("#")[0];
      let rel = decodeURIComponent(rawUrl);
      if (rel === "/" || rel === "") rel = "/index.html";
      if (rel === "/sw.js") {
        // Prevent service worker controllerchange reload mid-measurement
        res.writeHead(200, { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "no-store" });
        res.end("// parity_pipeline: sw disabled during verification\n");
        return;
      }
      const filePath = path.resolve(rootDir, "." + rel);
      if (!filePath.startsWith(rootDir)) {
        res.writeHead(403);
        res.end("Forbidden");
        return;
      }
      let target = filePath;
      if (fs.existsSync(target) && fs.statSync(target).isDirectory()) {
        target = path.join(target, "index.html");
      }
      if (!fs.existsSync(target)) {
        // Only SPA-fallback for browser HTML navigation requests (never API/fetch),
        // because shell_hydrate.js reloads if an auth API call returns 200 HTML.
        const accept = String(req.headers.accept || "");
        const isNav = !rel.startsWith("/api/") && accept.includes("text/html") && !path.extname(rel);
        const fallback = path.join(rootDir, "index.html");
        if (isNav && fs.existsSync(fallback)) {
          target = fallback;
        } else {
          res.writeHead(404, { "Content-Type": "application/json; charset=utf-8" });
          res.end('{"error":"not_found"}');
          return;
        }
      }
      const ext = path.extname(target).toLowerCase();
      res.writeHead(200, {
        "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
        "Cache-Control": "no-store",
      });
      fs.createReadStream(target).pipe(res);
    });
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({ server, port: addr.port, url: `http://127.0.0.1:${addr.port}` });
    });
  });
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function launchChrome(chromeBin) {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "csg-parity-chrome-"));
  const args = [
    "--headless=new",
    "--no-sandbox",
    "--disable-dev-shm-usage",
    "--disable-background-networking",
    "--disable-default-apps",
    "--disable-extensions",
    "--disable-sync",
    "--no-first-run",
    "--mute-audio",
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
      const s = chunk.toString("utf8");
      stderr += s;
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
    browserWsUrl: wsUrl,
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
    this.events = [];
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
      } else if (msg.method) {
        this.events.push(msg);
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
      }, 20000);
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
  async eval(fnOrExpr) {
    const res = await this.send("Runtime.evaluate", {
      expression: `(async () => JSON.stringify(await (async () => { ${fnOrExpr} })()))()`,
      returnByValue: true,
      awaitPromise: true,
    });
    if (res.exceptionDetails) {
      throw new Error(
        `Runtime eval error: ${res.exceptionDetails.text || ""} ${res.exceptionDetails.exception?.description || ""}`
      );
    }
    const val = res.result?.value;
    return val === undefined ? undefined : JSON.parse(val);
  }
  async close() {
    try {
      this.ws.close();
    } catch {}
  }
}

async function openPageSession(httpBase) {
  let target = null;
  try {
    const listRes = await fetch(`${httpBase}/json/list`);
    const list = await listRes.json();
    target = list.find((t) => t.type === "page" && t.webSocketDebuggerUrl);
  } catch {}
  if (!target) {
    const res = await fetch(`${httpBase}/json/new?about:blank`, { method: "PUT" });
    target = await res.json();
  }
  const cdp = new CdpSession(target.webSocketDebuggerUrl);
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("DOM.enable");
  try {
    await cdp.send("Page.bringToFront");
  } catch {}
  return cdp;
}

async function capturePng(cdp, outPath) {
  const { data } = await cdp.send("Page.captureScreenshot", { format: "png" });
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, Buffer.from(data, "base64"));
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

function normalizeCssValue(prop, val) {
  if (val === undefined || val === null) return "";
  let s = String(val).trim().replace(/\s+/g, " ");
  if (prop === "backgroundColor" || prop === "color") {
    if (s === "transparent" || s === "rgba(0, 0, 0, 0)") return "rgba(0,0,0,0)";
    s = s.replace(/\s*,\s*/g, ",");
  }
  if (prop === "fontFamily") {
    s = s.split(",")[0].trim().replace(/^["']|["']$/g, "").toLowerCase();
  }
  if (prop === "padding" || prop === "margin" || prop === "borderRadius") {
    const parts = s.split(" ");
    if (parts.length === 4 && parts[0] === parts[1] && parts[1] === parts[2] && parts[2] === parts[3]) {
      s = parts[0];
    }
    if (s === "0") s = "0px";
  }
  if (prop === "gap" && (s === "normal" || s === "0")) {
    s = "0px";
  }
  if (prop === "height" && s === "auto") return "auto";
  return s;
}

function valuesMatch(prop, expected, actual) {
  const e = normalizeCssValue(prop, expected);
  const a = normalizeCssValue(prop, actual);
  if (e === a) return true;
  if (prop === "height") {
    const en = parseFloat(e);
    const an = parseFloat(a);
    if (Number.isFinite(en) && Number.isFinite(an) && Math.abs(en - an) <= 1.0) {
      return true;
    }
  }
  if (prop === "fontWeight") {
    const en = parseFloat(e);
    const an = parseFloat(a);
    if (Number.isFinite(en) && Number.isFinite(an) && en === an) return true;
  }
  return false;
}

function collectCssFiles() {
  const files = [];
  const walk = (dir) => {
    if (!fs.existsSync(dir)) return;
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(full);
      else if (ent.isFile() && ent.name.endsWith(".css")) files.push(full);
    }
  };
  walk(path.join(REPO_ROOT, "web", "ui"));
  if (fs.existsSync(LIVE_CSS_PATH)) files.push(LIVE_CSS_PATH);
  return files;
}

function buildHintIndex(cssFiles) {
  const contents = [];
  for (const file of cssFiles) {
    try {
      const rel = file.startsWith(REPO_ROOT) ? path.relative(REPO_ROOT, file) : file;
      const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
      contents.push({ file: rel, lines });
    } catch {}
  }
  return contents;
}

function findCssHint(hintIndex, selector, prop) {
  const tokens = [];
  const tid = /data-testid=["']?([^"'\]]+)/.exec(selector);
  if (tid) tokens.push(tid[1]);
  const idm = /#([A-Za-z0-9_-]+)/.exec(selector);
  if (idm) tokens.push("#" + idm[1]);
  if (tokens.length === 0) tokens.push(selector.replace(/['"]/g, ""));

  const cssProp = prop.replace(/[A-Z]/g, (m) => "-" + m.toLowerCase());
  const hits = [];
  for (const { file, lines } of hintIndex) {
    if (file === LIVE_CSS_PATH) continue;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (tokens.some((t) => t && line.includes(t))) {
        hits.push(`${file}:${i + 1}`);
        if (hits.length >= 2) break;
      }
    }
    if (hits.length >= 2) break;
  }
  if (hits.length > 0) return hits.join(", ");
  // Fallback: check live.css for reference line
  for (const { file, lines } of hintIndex) {
    if (file !== LIVE_CSS_PATH) continue;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (tokens.some((t) => t && line.includes(t)) && (line.includes(cssProp) || hits.length === 0)) {
        return `live.css:${i + 1}`;
      }
    }
  }
  return "web/ui/ (no exact selector line match)";
}

function auditAnimationsAndCss() {
  const result = {
    liveCssPresent: fs.existsSync(LIVE_CSS_PATH),
    liveCssBytes: 0,
    liveKeyframes: 0,
    liveReducedMotion: false,
    darkmatterCssFiles: 0,
    darkmatterKeyframes: 0,
    darkmatterTransitions: 0,
    darkmatterReducedMotion: false,
  };
  if (result.liveCssPresent) {
    const txt = fs.readFileSync(LIVE_CSS_PATH, "utf8");
    result.liveCssBytes = Buffer.byteLength(txt, "utf8");
    result.liveKeyframes = (txt.match(/@keyframes\b/g) || []).length;
    result.liveReducedMotion = /prefers-reduced-motion/.test(txt);
  }
  const walk = (dir) => {
    if (!fs.existsSync(dir)) return;
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(full);
      else if (ent.isFile() && ent.name.endsWith(".css")) {
        result.darkmatterCssFiles++;
        const txt = fs.readFileSync(full, "utf8");
        result.darkmatterKeyframes += (txt.match(/@keyframes\b/g) || []).length;
        result.darkmatterTransitions += (txt.match(/\btransition(-property)?\s*:/g) || []).length;
        if (/prefers-reduced-motion/.test(txt)) result.darkmatterReducedMotion = true;
      }
    }
  };
  walk(path.join(REPO_ROOT, "web", "ui"));
  return result;
}

const BOOT_PROBE_SCRIPT = `
(() => {
  window.__csgParity = {
    clsEntries: [],
    clsScore: 0,
    snapshots: [],
    startTs: performance.now(),
  };
  try {
    const po = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        if (!entry.hadRecentInput) {
          window.__csgParity.clsScore += entry.value || 0;
        }
        window.__csgParity.clsEntries.push({
          value: entry.value || 0,
          startTime: entry.startTime,
          hadRecentInput: !!entry.hadRecentInput,
          sources: (entry.sources || []).slice(0, 3).map((s) => {
            const n = s.node;
            if (!n) return "null";
            return n.id ? "#" + n.id : (n.getAttribute && n.getAttribute("data-testid")) || n.tagName;
          }),
        });
      }
    });
    po.observe({ type: "layout-shift", buffered: true });
  } catch {}

  function rectObj(el) {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height, top: r.top, bottom: r.bottom };
  }
  function findNoConv() {
    const byAttr = document.querySelector('[data-empty-section="conversations"]');
    if (byAttr) return byAttr;
    const list = document.querySelector('#csg-conversations-list');
    if (list && list.textContent && list.textContent.includes('No conversations')) {
      return list.firstElementChild || list;
    }
    return null;
  }
  function snap(label) {
    const sb = document.querySelector('#sidebar-pane') || document.querySelector('#sidebar-pane-wrap');
    const nc = findNoConv();
    const ab = document.querySelector('#agent-input-box');
    window.__csgParity.snapshots.push({
      label,
      t: Math.round(performance.now() - window.__csgParity.startTs),
      sidebar: rectObj(sb),
      noConversations: rectObj(nc),
      composer: rectObj(ab),
    });
  }
  for (const ms of [0, 50, 200, 800]) {
    setTimeout(() => snap(ms + "ms"), ms);
  }
  window.__csgParity.snap = snap;
})();
`;

async function runClsCheck(cdp, vpLabel) {
  // Wait for 800ms probe + hydration to complete
  await sleep(1600);
  const data = await cdp.eval(`
    return {
      clsScore: window.__csgParity?.clsScore || 0,
      clsEntries: window.__csgParity?.clsEntries || [],
      snapshots: window.__csgParity?.snapshots || [],
    };
  `);
  const snaps = data.snapshots || [];
  let maxSidebarShift = 0;
  let maxNoConvShift = 0;
  let maxComposerShift = 0;

  function maxDelta(key, fields) {
    const vals = snaps.map((s) => s[key]).filter(Boolean);
    if (vals.length < 2) return 0;
    let mx = 0;
    const base = vals[0];
    for (let i = 1; i < vals.length; i++) {
      for (const f of fields) {
        const d = Math.abs(vals[i][f] - base[f]);
        if (d > mx) mx = d;
      }
    }
    return Math.round(mx * 100) / 100;
  }

  maxSidebarShift = maxDelta("sidebar", ["x", "y", "w", "h"]);
  maxNoConvShift = maxDelta("noConversations", ["x", "y", "w", "h"]);
  maxComposerShift = maxDelta("composer", ["x", "y", "w", "h"]);

  const maxShift = Math.max(maxSidebarShift, maxNoConvShift);
  const pass = maxShift <= 0.5 && data.clsScore <= 0.001;
  return {
    viewport: vpLabel,
    status: pass ? "PASS" : "FAIL",
    clsScore: Math.round(data.clsScore * 100000) / 100000,
    clsEntryCount: data.clsEntries.length,
    maxSidebarShiftPx: maxSidebarShift,
    maxNoConversationsShiftPx: maxNoConvShift,
    maxComposerShiftPx: maxComposerShift,
    snapshots: snaps,
    clsEntries: data.clsEntries.slice(0, 10),
  };
}

async function runPopupChecks(cdp, vp, outDir, shots) {
  const results = [];
  for (const check of POPUP_CHECKS) {
    const info = await cdp.eval(`
      const trigSels = ${JSON.stringify(check.triggerSelectors)};
      let trigger = null;
      let matchedTriggerSel = null;
      for (const sel of trigSels) {
        const el = document.querySelector(sel);
        if (el) {
          const r = el.getBoundingClientRect();
          const cs = getComputedStyle(el);
          if (r.width > 0 && r.height > 0 && cs.display !== "none" && cs.visibility !== "hidden" && !el.hidden) {
            trigger = el;
            matchedTriggerSel = sel;
            break;
          }
        }
      }
      if (!trigger) return { found: false };

      function rectObj(el) {
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { x: r.x, y: r.y, w: r.width, h: r.height, top: r.top, bottom: r.bottom, left: r.left, right: r.right };
      }
      const beforeClsCount = (window.__csgParity?.clsEntries || []).length;
      const beforeClsScore = window.__csgParity?.clsScore || 0;
      const beforeAnchors = {
        sidebar: rectObj(document.querySelector("#sidebar-pane")),
        composer: rectObj(document.querySelector("#agent-input-box")),
        home: rectObj(document.querySelector("#agy-home")),
      };
      const POPUP_SCAN_SEL = '[role="menu"],[role="listbox"],[role="dialog"],[data-popover],[data-menu],[data-state="open"],[id*="menu"],[id*="popover"],[id*="panel"],[id*="popup"],[id*="dropdown"],[class*="menu"],[class*="popover"],[class*="dropdown"],body > div[style*="fixed"],body > div[style*="position: fixed"]';
      const existingPopups = new Set();
      for (const el of document.querySelectorAll(POPUP_SCAN_SEL)) {
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        if ((cs.position === "fixed" || cs.position === "absolute") && r.width > 40 && r.height > 20 && cs.display !== "none" && cs.visibility !== "hidden" && parseFloat(cs.opacity || "1") > 0.01) {
          existingPopups.add(el);
        }
      }
      window.__csgExistingPopups = existingPopups;
      trigger.click();
      return {
        found: true,
        matchedTriggerSel,
        triggerRect: rectObj(trigger),
        beforeClsCount,
        beforeClsScore,
        beforeAnchors,
      };
    `);

    if (!info.found) {
      results.push({
        viewport: vp.label,
        popup: check.name,
        label: check.label,
        status: "SKIP",
        reason: "trigger not visible on page",
      });
      continue;
    }

    await sleep(240);

    const after = await cdp.eval(`
      const popupSels = ${JSON.stringify(check.popupSelectors)};
      const existing = window.__csgExistingPopups || new Set();
      function isVis(el) {
        if (!el) return false;
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        return r.width > 12 && r.height > 12 && cs.display !== "none" && cs.visibility !== "hidden" && parseFloat(cs.opacity || "1") > 0.01;
      }
      function rectObj(el) {
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { x: r.x, y: r.y, w: r.width, h: r.height, top: r.top, bottom: r.bottom, left: r.left, right: r.right };
      }
      let popup = null;
      let matchedPopupSel = null;
      for (const sel of popupSels) {
        const els = document.querySelectorAll(sel);
        for (const el of els) {
          if (isVis(el) && !existing.has(el)) {
            popup = el;
            matchedPopupSel = sel;
            break;
          }
        }
        if (popup) break;
      }
      if (!popup) {
        const POPUP_SCAN_SEL = '[role="menu"],[role="listbox"],[role="dialog"],[data-popover],[data-menu],[data-state="open"],[id*="menu"],[id*="popover"],[id*="panel"],[id*="popup"],[id*="dropdown"],[class*="menu"],[class*="popover"],[class*="dropdown"],body > div[style*="fixed"],body > div[style*="position: fixed"]';
        for (const el of document.querySelectorAll(POPUP_SCAN_SEL)) {
          if (existing.has(el)) continue;
          const r = el.getBoundingClientRect();
          const cs = getComputedStyle(el);
          if ((cs.position === "fixed" || cs.position === "absolute") && r.width > 60 && r.height > 28 && cs.display !== "none" && cs.visibility !== "hidden" && parseFloat(cs.opacity || "1") > 0.01) {
            popup = el;
            matchedPopupSel = el.id ? "#" + el.id : (el.getAttribute("data-testid") ? '[data-testid="' + el.getAttribute("data-testid") + '"]' : (el.getAttribute("role") ? '[role="' + el.getAttribute("role") + '"]' : el.tagName.toLowerCase()));
            break;
          }
        }
      }
      if (!popup) {
        for (const sel of popupSels) {
          const el = document.querySelector(sel);
          if (isVis(el) && !el.contains(document.querySelector(${JSON.stringify(info.matchedTriggerSel)}))) {
            popup = el;
            matchedPopupSel = sel;
            break;
          }
        }
      }
      const afterClsCount = (window.__csgParity?.clsEntries || []).length;
      const afterClsScore = window.__csgParity?.clsScore || 0;
      const afterAnchors = {
        sidebar: rectObj(document.querySelector("#sidebar-pane")),
        composer: rectObj(document.querySelector("#agent-input-box")),
        home: rectObj(document.querySelector("#agy-home")),
      };
      if (!popup) {
        return { opened: false, afterClsCount, afterClsScore, afterAnchors };
      }
      const cs = getComputedStyle(popup);
      const triggerEl = document.querySelector(${JSON.stringify(info.matchedTriggerSel)});
      // Wait briefly for enter animation to settle so transform: translate3d does not skew measured gap
      const activeAnims = popup.getAnimations ? popup.getAnimations({ subtree: false }) : [];
      const hadActiveAnim = activeAnims.length > 0;
      const settled = (async () => {
        if (activeAnims.length > 0) {
          await Promise.race([
            Promise.allSettled(activeAnims.map((a) => a.finished)),
            new Promise((r) => setTimeout(r, 450)),
          ]);
        }
        return {
          opened: true,
          matchedPopupSel,
          popupId: popup.id || null,
          popupTestId: popup.getAttribute("data-testid") || null,
          popupRect: rectObj(popup),
          triggerRect: rectObj(triggerEl),
          afterClsCount,
          afterClsScore,
          afterAnchors,
          hadActiveAnim,
          transition: {
            property: cs.transitionProperty,
            duration: cs.transitionDuration,
            timing: cs.transitionTimingFunction,
            animationName: cs.animationName,
            animationDuration: cs.animationDuration,
          },
        };
      })();
      return settled;
    `);

    if (shots) {
      await capturePng(cdp, path.join(outDir, `${vp.label}_popup_${check.name}.png`));
    }

    await pressEscape(cdp);
    await sleep(160);

    if (!after.opened) {
      results.push({
        viewport: vp.label,
        popup: check.name,
        label: check.label,
        status: "FAIL",
        reason: "popup did not open after clicking trigger",
        triggerSelector: info.matchedTriggerSel,
      });
      continue;
    }

    const tr = after.triggerRect || info.triggerRect;
    const pr = after.popupRect;
    const aboveGap = Math.round(Math.abs(tr.top - pr.bottom) * 100) / 100;
    const belowGap = Math.round(Math.abs(pr.top - tr.bottom) * 100) / 100;
    const openedAbove = pr.bottom <= tr.top + 2;
    const measuredGap = check.expectedSide === "above"
      ? aboveGap
      : (openedAbove ? aboveGap : belowGap);

    let maxAnchorShift = 0;
    for (const k of ["sidebar", "composer", "home"]) {
      const b = info.beforeAnchors[k];
      const a = after.afterAnchors[k];
      if (!b || !a) continue;
      for (const f of ["x", "y", "w", "h"]) {
        const d = Math.abs(a[f] - b[f]);
        if (d > maxAnchorShift) maxAnchorShift = d;
      }
    }
    maxAnchorShift = Math.round(maxAnchorShift * 100) / 100;
    const clsDelta = Math.round((after.afterClsScore - info.beforeClsScore) * 100000) / 100000;
    const gapOk = measuredGap >= check.gapMin && measuredGap <= check.gapMax;
    const shiftOk = maxAnchorShift <= 0.5 && clsDelta <= 0.001;
    const hasGpuAnim = !!after.hadActiveAnim ||
      /opacity|transform/.test(after.transition.property || "") ||
      (after.transition.animationName && after.transition.animationName !== "none");

    results.push({
      viewport: vp.label,
      popup: check.name,
      label: check.label,
      status: gapOk && shiftOk ? "PASS" : "FAIL",
      openedSide: openedAbove ? "above" : "below",
      measuredGapPx: measuredGap,
      absTriggerTopMinusPopupBottomPx: aboveGap,
      belowGapPx: belowGap,
      gapInRange: gapOk,
      expectedGapRange: `${check.gapMin}..${check.gapMax}px`,
      maxAnchorShiftPx: maxAnchorShift,
      clsDelta,
      triggerSelector: info.matchedTriggerSel,
      popupSelector: after.popupId ? `#${after.popupId}` : (after.popupTestId ? `[data-testid="${after.popupTestId}"]` : after.matchedPopupSel),
      hasGpuAnimation: hasGpuAnim,
      transition: after.transition,
    });
  }
  return results;
}

function extractLiveRipTargets(surfaceName) {
  const filePath = path.join(LIVE_RIP_DIR, `${surfaceName}.json`);
  if (!fs.existsSync(filePath)) return [];
  const data = JSON.parse(fs.readFileSync(filePath, "utf8"));
  const targets = [];
  const seen = new Set();

  for (const item of (data.items || [])) {
    const nodes = item.nodes && item.nodes.length ? item.nodes : (item.root ? [item.root] : []);
    for (const node of nodes) {
      if (!node || !node.style || !node.visible) continue;
      let selector = null;
      if (node.testid) {
        selector = `[data-testid="${node.testid}"]`;
      } else if (node.id) {
        selector = `#${CSS_ESCAPE_SIMPLE(node.id)}`;
      }
      if (!selector || seen.has(selector)) continue;
      seen.add(selector);
      targets.push({
        selector,
        tag: node.tag,
        text: (node.text || "").slice(0, 40),
        style: node.style,
      });
      if (targets.length >= 25) return targets;
    }
  }
  return targets;
}

function CSS_ESCAPE_SIMPLE(id) {
  return String(id).replace(/[^a-zA-Z0-9_-]/g, (c) => "\\" + c);
}

async function runSurfaceDiff(cdp, surfaceName, vp, outDir, shots, hintIndex) {
  const opener = SURFACE_OPENERS[surfaceName];
  if (opener && opener.click) {
    await cdp.eval(`
      const el = document.querySelector(${JSON.stringify(opener.click)});
      if (el) el.click();
      return !!el;
    `);
    await sleep(opener.waitMs || 240);
  }

  if (shots) {
    await capturePng(cdp, path.join(outDir, `${vp.label}_surface_${surfaceName}.png`));
  }

  const targets = extractLiveRipTargets(surfaceName);
  const queryResult = await cdp.eval(`
    const targets = ${JSON.stringify(targets.map((t) => ({ selector: t.selector, tag: t.tag, text: t.text })))};
    const props = ${JSON.stringify(STYLE_PROPS)};
    const out = [];
    for (const t of targets) {
      let el = null;
      try { el = document.querySelector(t.selector); } catch {}
      if (!el) continue;
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      const styles = {};
      for (const p of props) {
        styles[p] = cs[p];
      }
      out.push({
        selector: t.selector,
        found: true,
        visible: r.width > 0 && r.height > 0 && cs.display !== "none" && cs.visibility !== "hidden",
        styles,
      });
    }
    return out;
  `);

  if (opener) {
    if (opener.close) {
      await cdp.eval(`
        const el = document.querySelector(${JSON.stringify(opener.close)});
        if (el) el.click();
        return !!el;
      `);
    } else if (opener.backClick) {
      await cdp.eval(`
        const el = document.querySelector(${JSON.stringify(opener.backClick)});
        if (el) el.click();
        return !!el;
      `);
    }
    if (opener.escape) await pressEscape(cdp);
    await sleep(180);
  }

  const actualBySel = new Map(queryResult.map((r) => [r.selector, r]));
  const diffs = [];
  let matchedNodes = 0;
  let missingNodes = 0;

  for (const t of targets) {
    const actual = actualBySel.get(t.selector);
    if (!actual || !actual.visible) {
      missingNodes++;
      continue;
    }
    matchedNodes++;
    for (const prop of STYLE_PROPS) {
      const exp = t.style[prop];
      const act = actual.styles[prop];
      if (exp === undefined || exp === null) continue;
      if (!valuesMatch(prop, exp, act)) {
        diffs.push({
          selector: t.selector,
          prop,
          expected: exp,
          actual: act,
          hint: findCssHint(hintIndex, t.selector, prop),
        });
      }
    }
  }

  return {
    viewport: vp.label,
    surface: surfaceName,
    status: diffs.length === 0 ? (matchedNodes > 0 ? "PASS" : "SKIP") : "FAIL",
    ripTargets: targets.length,
    matchedNodes,
    missingNodes,
    diffCount: diffs.length,
    diffs,
  };
}

function printUsage() {
  console.log(`Usage: node tools/parity_pipeline.mjs [options]

Options:
  --surface <name>    Check one or more comma-separated surfaces (default: all)
                      Valid: ${ALL_SURFACES.join(", ")}
  --viewport <WxH>    Run a single viewport (default: 1440x900 and 1829x983)
  --out <dir>         Screenshot and report output dir (default: ${DEFAULT_OUT_DIR})
  --json              Print JSON report only to stdout
  --no-shots          Skip PNG screenshot capture
  --soft              Exit 0 even when FAIL checks exist
  -h, --help          Show this help
`);
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    printUsage();
    return;
  }

  const invalid = opts.surfaces.filter((s) => !ALL_SURFACES.includes(s));
  if (invalid.length > 0) {
    throw new Error(`Unknown surface(s): ${invalid.join(", ")}. Valid: ${ALL_SURFACES.join(", ")}`);
  }

  fs.mkdirSync(opts.outDir, { recursive: true });
  const chromeBin = findChromeBinary();
  const hintIndex = buildHintIndex(collectCssFiles());
  const cssAudit = auditAnimationsAndCss();
  const { server, url } = await startStaticServer(DIST_WEB);
  const chrome = await launchChrome(chromeBin);

  const report = {
    generatedAt: new Date().toISOString(),
    distWeb: DIST_WEB,
    liveRipDir: LIVE_RIP_DIR,
    liveCssPath: LIVE_CSS_PATH,
    outDir: opts.outDir,
    viewports: opts.viewports.map((v) => v.label),
    surfaces: opts.surfaces,
    cssAudit,
    cls: [],
    popups: [],
    surfaceDiffs: [],
    summary: { pass: 0, fail: 0, skip: 0, totalDiffs: 0 },
  };

  try {
    for (const vp of opts.viewports) {
      const cdp = await openPageSession(chrome.httpBase);
      let stage = `${vp.label}:init`;
      try {
        await cdp.send("Emulation.setDeviceMetricsOverride", {
          width: vp.width,
          height: vp.height,
          deviceScaleFactor: 1,
          mobile: false,
        });
        await cdp.send("Page.addScriptToEvaluateOnNewDocument", {
          source: BOOT_PROBE_SCRIPT,
        });
        stage = `${vp.label}:navigate`;
        await cdp.send("Page.navigate", { url });

        stage = `${vp.label}:cls`;
        const clsResult = await runClsCheck(cdp, vp.label);
        report.cls.push(clsResult);

        if (opts.shots) {
          stage = `${vp.label}:shot_initial`;
          await capturePng(cdp, path.join(opts.outDir, `${vp.label}_initial.png`));
        }

        stage = `${vp.label}:popups`;
        try {
          const popupResults = await runPopupChecks(cdp, vp, opts.outDir, opts.shots);
          report.popups.push(...popupResults);
        } catch (err) {
          report.popups.push({
            viewport: vp.label,
            popup: "suite",
            label: "Popup suite",
            status: "FAIL",
            reason: err.message || String(err),
          });
        }

        for (const surfaceName of opts.surfaces) {
          stage = `${vp.label}:surface:${surfaceName}`;
          try {
            const sres = await runSurfaceDiff(cdp, surfaceName, vp, opts.outDir, opts.shots, hintIndex);
            report.surfaceDiffs.push(sres);
          } catch (err) {
            report.surfaceDiffs.push({
              viewport: vp.label,
              surface: surfaceName,
              status: "FAIL",
              ripTargets: 0,
              matchedNodes: 0,
              missingNodes: 0,
              diffCount: 1,
              diffs: [{ selector: "(surface)", prop: "runtime", expected: "ok", actual: err.message || String(err), hint: "tools/parity_pipeline.mjs" }],
            });
          }
        }
      } catch (err) {
        throw new Error(`Stage ${stage} failed: ${err.message || err}`);
      } finally {
        await cdp.close();
      }
    }
  } finally {
    await chrome.close();
    try { server.closeAllConnections?.(); } catch {}
    server.close();
  }

  for (const r of [...report.cls, ...report.popups, ...report.surfaceDiffs]) {
    if (r.status === "PASS") report.summary.pass++;
    else if (r.status === "FAIL") report.summary.fail++;
    else report.summary.skip++;
  }
  for (const s of report.surfaceDiffs) {
    report.summary.totalDiffs += s.diffCount;
  }

  const reportPath = path.join(opts.outDir, "report.json");
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));

  if (opts.jsonOnly) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(`=== Darkmatter Parity Pipeline ===`);
    console.log(`Report: ${reportPath}`);
    console.log(`Shots:  ${opts.outDir}`);
    console.log(`CSS:    live.css=${cssAudit.liveCssPresent ? cssAudit.liveCssBytes + "B" : "MISSING"} (${cssAudit.liveKeyframes} keyframes, reduced-motion=${cssAudit.liveReducedMotion}) | darkmatter=${cssAudit.darkmatterCssFiles} files (${cssAudit.darkmatterKeyframes} keyframes, ${cssAudit.darkmatterTransitions} transitions, reduced-motion=${cssAudit.darkmatterReducedMotion})`);
    console.log("");
    console.log(`[CLS on load]`);
    for (const c of report.cls) {
      console.log(`  ${c.status} ${c.viewport} cls=${c.clsScore} sidebarShift=${c.maxSidebarShiftPx}px noConvShift=${c.maxNoConversationsShiftPx}px composerShift=${c.maxComposerShiftPx}px`);
    }
    console.log("");
    console.log(`[Popup gaps (target 4..8px, shift <= 0.5px)]`);
    for (const p of report.popups) {
      if (p.status === "SKIP") {
        console.log(`  SKIP ${p.viewport} ${p.popup} (${p.reason})`);
      } else if (p.reason) {
        console.log(`  FAIL ${p.viewport} ${p.popup} (${p.reason})`);
      } else {
        console.log(`  ${p.status} ${p.viewport} ${p.popup} side=${p.openedSide} gap=${p.measuredGapPx}px abs(t.top-p.bot)=${p.absTriggerTopMinusPopupBottomPx}px shift=${p.maxAnchorShiftPx}px gpuAnim=${p.hasGpuAnimation} sel=${p.popupSelector}`);
      }
    }
    console.log("");
    console.log(`[Surface computed-style diffs]`);
    for (const s of report.surfaceDiffs) {
      console.log(`  ${s.status} ${s.viewport} ${s.surface} matched=${s.matchedNodes}/${s.ripTargets} diffs=${s.diffCount}`);
      for (const d of s.diffs.slice(0, 6)) {
        console.log(`      - ${d.selector} [${d.prop}] expected="${d.expected}" actual="${d.actual}" (${d.hint})`);
      }
      if (s.diffs.length > 6) {
        console.log(`      ... +${s.diffs.length - 6} more (see ${reportPath})`);
      }
    }
    console.log("");
    console.log(`Summary: PASS=${report.summary.pass} FAIL=${report.summary.fail} SKIP=${report.summary.skip} totalStyleDiffs=${report.summary.totalDiffs}`);
  }

  if (!opts.soft && report.summary.fail > 0) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(`[parity_pipeline] ERROR: ${err && err.stack ? err.stack : err}`);
  process.exit(1);
});
