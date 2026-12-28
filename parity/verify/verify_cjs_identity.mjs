#!/usr/bin/env node
/*
 * Mechanical C-vs-JS identity verifier for CantSeeGravity UI surfaces.
 * Compares every C surface under src/uikit/ against its JS twin under web/ui/
 * and against captured ground truth under parity/ at viewport 1829x983.
 *
 * Outputs:
 *   parity/verify/cjs_identity_report.json
 *   parity/verify/cjs_identity_summary.md
 */

import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import os from "node:os";
import { execFileSync, spawn } from "node:child_process";

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, "parity", "verify");
const VIEWPORT = { width: 1829, height: 983 };

const SEAT_MAP = {
  accounts: "@ui-accounts",
  agents: "@ui-agents",
  assets: "@ui-assets",
  automations: "@ui-automations",
  brand: "@ui-brand",
  browser: "@ui-browser",
  chat: "@ui-chat",
  chrome: "@ui-chrome",
  composer: "@ui-composer",
  dialogs: "@ui-dialogs",
  editor: "@ui-editor",
  footer: "@ui-footer",
  grid: "@ui-grid",
  "grid-a": "@ui-grid-a",
  "grid-b": "@ui-grid-b",
  header: "@ui-header",
  ipc: "@ui-ipc",
  kali: "@ui-kali",
  mcp: "@ui-mcp",
  menus: "@ui-menus",
  modelpop: "@ui-modelpop",
  mods: "@ui-mods",
  motion: "@ui-motion",
  onboarding: "@ui-onboarding",
  orchestrator: "@orchestrator",
  pwa: "@pwa-install",
  qr: "@orchestrator",
  remote: "@Main Worker",
  settings: "@ui-settings",
  shell: "@ui-shell",
  shortcuts: "@ui-shortcuts",
  sidebar: "@ui-sidebar",
  terminal: "@ui-terminal",
  "tabstrip-port": "@tabstrip-port",
  "mods-port": "@mods-port",
  "ctx-app": "@ctx-app",
  "ctx-chat": "@ctx-chat",
  "ctx-editor": "@ctx-editor",
  "ctx-files": "@ctx-files",
  "shortcut-runtime": "@shortcut-runtime",
  "sidebar-port": "@sidebar-port",
  "chat-runtime": "@chat-runtime",
  hmr: "@hmr",
};

function findChromeBinary() {
  const candidates = [
    "/home/dev/.cache/ms-playwright/chromium-1243/chrome-linux64/chrome",
    "/usr/bin/google-chrome-stable",
    "/opt/google/chrome/chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  throw new Error("No Chromium binary found");
}

function normCssVal(v) {
  if (v == null) return "";
  let s = String(v).trim().replace(/\s+/g, " ");
  if (/^#[0-9a-fA-F]{3,8}$/.test(s)) s = s.toLowerCase();
  s = s.replace(/\(\s+/g, "(").replace(/\s+\)/g, ")");
  s = s.replace(/\s*,\s*/g, ", ");
  return s;
}

function loadGroundTruth() {
  const geomRaw = JSON.parse(
    fs.readFileSync(path.join(ROOT, "parity/dom/geometry.json"), "utf8")
  );
  const controlsRaw = JSON.parse(
    fs.readFileSync(path.join(ROOT, "parity/dom/controls.json"), "utf8")
  );
  const customPropsRaw = JSON.parse(
    fs.readFileSync(path.join(ROOT, "parity/css/custom_properties.json"), "utf8")
  );
  const liveCssRaw = fs.readFileSync(
    path.join(ROOT, "parity/css/stylesheets/live.css"),
    "utf8"
  );

  // Build ground-truth token map: css_var -> Set of valid values from resolved, rules, and live.css
  const tokenMap = new Map();
  const addTok = (k, v) => {
    const nv = normCssVal(v);
    if (!nv) return;
    if (!tokenMap.has(k)) tokenMap.set(k, new Set());
    tokenMap.get(k).add(nv);
  };

  for (const [k, v] of Object.entries(customPropsRaw.resolved || {})) {
    addTok(k, v);
  }
  for (const [k, arr] of Object.entries(customPropsRaw.rules || {})) {
    for (const r of arr) {
      addTok(k, r.value);
    }
  }
  const cssDeclRe = /(--[a-zA-Z0-9_-]+)\s*:\s*([^;{}]+);/g;
  let m;
  while ((m = cssDeclRe.exec(liveCssRaw)) !== null) {
    addTok(m[1], m[2]);
  }

  // Index geometry.json by id/testid and by text+tag
  const geomById = new Map();
  const geomElements = geomRaw.elements || [];
  for (const el of geomElements) {
    if (el.id) geomById.set(el.id, el);
    if (el.testid) geomById.set(el.testid, el);
  }

  return {
    viewport: geomRaw.viewport,
    geomElements,
    geomById,
    controls: controlsRaw,
    tokenMap,
  };
}

function discoverPairs() {
  const cMap = new Map(); // pairName -> { cFile, hFile, incFiles }
  const uikitRoot = path.join(ROOT, "src/uikit");

  function scanUikitDir(dir, prefix = "") {
    if (!fs.existsSync(dir)) return;
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!ent.isDirectory()) continue;
      const full = path.join(dir, ent.name);
      if (ent.name === "ports") {
        scanUikitDir(full, "ports/");
        continue;
      }
      const files = fs.readdirSync(full);
      const cFiles = files.filter(
        (f) =>
          (f.startsWith("csg_uikit_") || (prefix === "ports/" && f.startsWith("csg_") && !f.startsWith("csg_hmr_wasm"))) &&
          f.endsWith(".c")
      );
      for (const cf of cFiles) {
        const cFull = path.join(full, cf);
        if (!fs.readFileSync(cFull, "utf8").includes("csg_uikit_surface_t")) {
          continue;
        }
        const stem = cf.replace(/^csg_uikit_/, "").replace(/\.c$/, "");
        const pairName =
          prefix === "ports/"
            ? ent.name
            : stem.replace(/_/g, "-");
        const hf = cf.replace(/\.c$/, ".h");
        const incFiles = files
          .filter((f) => f.endsWith(".inc"))
          .map((f) => path.join(full, f));
        cMap.set(pairName, {
          cFile: path.join(full, cf),
          hFile: files.includes(hf) ? path.join(full, hf) : null,
          incFiles,
        });
      }
    }
  }
  scanUikitDir(uikitRoot);

  // Remote surface C state-machine twin lives at src/web/csg_remote_surface.c (#1299 item 2)
  const remoteC = path.join(ROOT, "src/web/csg_remote_surface.c");
  const remoteH = path.join(ROOT, "src/web/csg_remote_surface.h");
  if (fs.existsSync(remoteC) && !cMap.has("remote")) {
    cMap.set("remote", {
      cFile: remoteC,
      hFile: fs.existsSync(remoteH) ? remoteH : null,
      incFiles: [],
      stateMachineTwin: true,
    });
  }

  const jsMap = new Map(); // pairName -> { dir, htmlEntry, htmlFiles, jsFiles, cssFiles }
  const webUiRoot = path.join(ROOT, "web/ui");

  function scanWebDir(dir, isPorts = false) {
    if (!fs.existsSync(dir)) return;
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!ent.isDirectory()) continue;
      /* Opt-in upstream js2wasm conversation host (docs/architecture/upstream-js2wasm-chat-host.md), not a C-UIKit surface. */
      if (!isPorts && ent.name === "upstream_host") continue;
      const full = path.join(dir, ent.name);
      if (ent.name === "ports" && !isPorts) {
        scanWebDir(full, true);
        continue;
      }
      const files = fs.readdirSync(full);
      const htmlFiles = files
        .filter((f) => f.endsWith(".html"))
        .filter((f) => !(ent.name === "assets" && f === "qr_surface.html"))
        .map((f) => path.join(full, f));
      const jsFiles = files
        .filter((f) => f.endsWith(".js") || f.endsWith(".mjs"))
        .filter((f) => !f.startsWith("test_") && !f.startsWith("build_") && !f.startsWith("fetch_") && !f.startsWith("capture_") && !f.startsWith("export_"))
        .filter((f) => !(ent.name === "assets" && (f === "qr_render.mjs" || /^qr_render\.[0-9a-f]+\.mjs$/.test(f))))
        .map((f) => path.join(full, f));
      const cssFiles = files
        .filter((f) => f.endsWith(".css"))
        .filter((f) => f !== "compiled_tailwind.css" && f !== "jetbox.css" && f !== "live.css")
        .map((f) => path.join(full, f));

      let htmlEntry = null;
      for (const cand of ["index.html", `${ent.name}.html`, "surfaces.html"]) {
        if (files.includes(cand)) {
          htmlEntry = path.join(full, cand);
          break;
        }
      }
      if (!htmlEntry && htmlFiles.length > 0) htmlEntry = htmlFiles[0];

      jsMap.set(ent.name, {
        dir: full,
        htmlEntry,
        htmlFiles,
        jsFiles,
        cssFiles,
      });
    }
  }
  scanWebDir(webUiRoot);

  // QR surface JS twin lives at web/ui/assets/qr_render.mjs + qr_surface.html + tokens.css (#1487, #1490, #1493)
  const qrJs = path.join(ROOT, "web/ui/assets/qr_render.mjs");
  const qrCss = path.join(ROOT, "web/ui/assets/tokens.css");
  const qrHtml = path.join(ROOT, "web/ui/assets/qr_surface.html");
  if (fs.existsSync(qrJs) && !jsMap.has("qr")) {
    const hasHtml = fs.existsSync(qrHtml);
    jsMap.set("qr", {
      dir: path.dirname(qrJs),
      htmlEntry: hasHtml ? qrHtml : null,
      htmlFiles: hasHtml ? [qrHtml] : [],
      jsFiles: [qrJs],
      cssFiles: fs.existsSync(qrCss) ? [qrCss] : [],
    });
  }

  const allNames = Array.from(new Set([...cMap.keys(), ...jsMap.keys()])).sort();
  return allNames.map((name) => ({
    name,
    seat: SEAT_MAP[name] || `@ui-${name}`,
    c: cMap.get(name) || null,
    js: jsMap.get(name) || null,
  }));
}

function findLineInFiles(files, needle) {
  if (!needle) return null;
  for (const fp of files) {
    if (!fp || !fs.existsSync(fp)) continue;
    const lines = fs.readFileSync(fp, "utf8").split("\n");
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].includes(needle)) {
        return `${path.relative(ROOT, fp)}:${i + 1}`;
      }
    }
  }
  return null;
}

function dumpCSurface(pair) {
  const cFile = pair.c.cFile;
  const src = fs.readFileSync(cFile, "utf8");
  const fnMatches = [
    ...src.matchAll(/const\s+csg_uikit_surface_t\s*\*\s*(\w+)\s*\(\s*void\s*\)/g),
  ].map((m) => m[1]);
  if (fnMatches.length === 0) {
    return { error: `No csg_uikit_surface_t getter in ${path.relative(ROOT, cFile)}` };
  }
  const expectedFn = path.basename(cFile, ".c") + "_surface";
  const fnName = fnMatches.includes(expectedFn) ? expectedFn : fnMatches[0];

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "csg-dump-"));
  const stubPath = path.join(tmpDir, "dump.c");
  const binPath = path.join(tmpDir, "dump.bin");

  const stub = `
#include <stdio.h>
#include "web/csg_uikit.h"
extern const csg_uikit_surface_t *${fnName}(void);

static void print_json_str(const char *s) {
    if (!s) { printf("null"); return; }
    putchar('"');
    for (const unsigned char *p = (const unsigned char *)s; *p; p++) {
        if (*p == '"') printf("\\\\\\"");
        else if (*p == '\\\\') printf("\\\\\\\\");
        else if (*p == '\\n') printf("\\\\n");
        else if (*p == '\\r') printf("\\\\r");
        else if (*p == '\\t') printf("\\\\t");
        else if (*p < 0x20) printf("\\\\u%04x", *p);
        else putchar(*p);
    }
    putchar('"');
}

int main(void) {
    const csg_uikit_surface_t *s = ${fnName}();
    printf("{\\"name\\":"); print_json_str(s->name);
    printf(",\\"node_count\\":%zu,\\"token_count\\":%zu,\\"event_count\\":%zu",
           s->node_count, s->token_count, s->event_count);
    printf(",\\"nodes\\":[");
    for (size_t i = 0; i < s->node_count; i++) {
        const csg_uikit_node_t *n = &s->nodes[i];
        if (i) putchar(',');
        printf("{\\"id\\":%u,\\"parent_id\\":%u,\\"tag\\":", n->id, n->parent_id);
        print_json_str(n->tag);
        printf(",\\"dom_id\\":"); print_json_str(n->dom_id);
        printf(",\\"classes\\":"); print_json_str(n->classes);
        printf(",\\"text\\":"); print_json_str(n->text);
        printf(",\\"x\\":%.2f,\\"y\\":%.2f,\\"w\\":%.2f,\\"h\\":%.2f,\\"event_id\\":%u,\\"event_mask\\":%u}",
               n->x, n->y, n->w, n->h, n->event_id, n->event_mask);
    }
    printf("],\\"tokens\\":[");
    for (size_t i = 0; i < s->token_count; i++) {
        const csg_uikit_token_t *t = &s->tokens[i];
        if (i) putchar(',');
        printf("{\\"css_var\\":"); print_json_str(t->css_var);
        printf(",\\"value\\":"); print_json_str(t->value);
        putchar('}');
    }
    printf("],\\"events\\":[");
    for (size_t i = 0; i < s->event_count; i++) {
        const csg_uikit_event_binding_t *e = &s->events[i];
        if (i) putchar(',');
        printf("{\\"event_id\\":%u,\\"dom_event\\":", e->event_id);
        print_json_str(e->dom_event);
        printf(",\\"action_name\\":"); print_json_str(e->action_name);
        putchar('}');
    }
    printf("]}\\n");
    return 0;
}
`;
  fs.writeFileSync(stubPath, stub, "utf8");

  const extraSrcs = [];
  if (pair.name === "composer") {
    const snowC = path.join(ROOT, "src/snow/csg_snow.c");
    if (fs.existsSync(snowC)) extraSrcs.push(snowC);
  }

  try {
    execFileSync(
      "cc",
      [
        "-std=c11",
        "-ffunction-sections",
        "-fdata-sections",
        "-Wl,--gc-sections",
        `-I${path.join(ROOT, "src")}`,
        `-I${path.join(ROOT, "src/web")}`,
        cFile,
        ...extraSrcs,
        stubPath,
        "-lm",
        "-o",
        binPath,
      ],
      { stdio: ["ignore", "pipe", "pipe"], detached: true }
    );
    const out = execFileSync(binPath, { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
    const data = JSON.parse(out);
    const searchFiles = [cFile, ...pair.c.incFiles];
    for (const n of data.nodes) {
      n.loc = findLineInFiles(searchFiles, `"${n.dom_id}"`) || `${path.relative(ROOT, cFile)}:1`;
    }
    for (const t of data.tokens) {
      t.loc = findLineInFiles(searchFiles, `"${t.css_var}"`) || `${path.relative(ROOT, cFile)}:1`;
    }
    for (const e of data.events) {
      e.loc = findLineInFiles(searchFiles, `"${e.action_name}"`) || `${path.relative(ROOT, cFile)}:1`;
    }
    return data;
  } catch (err) {
    return {
      error: `Compile/run failed for ${path.relative(ROOT, cFile)}: ${String(err.stderr || err.message).slice(0, 300)}`,
    };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

function parseStaticJsTwin(jsInfo) {
  const htmlIds = new Map(); // id -> loc
  const jsIds = new Map(); // id -> loc
  const cssTokens = new Map(); // css_var -> { value, loc }
  const jsEvents = {
    listeners: [], // { target, event, loc }
    rawText: "",
  };

  const jsTexts = [];
  for (const hf of jsInfo.htmlFiles) {
    const rel = path.relative(ROOT, hf);
    const content = fs.readFileSync(hf, "utf8");
    const lines = content.split("\n");
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      for (const m of line.matchAll(/\b(?:id|data-testid)\s*=\s*["']([^"']+)["']/g)) {
        if (!htmlIds.has(m[1])) htmlIds.set(m[1], `${rel}:${i + 1}`);
      }
      for (const m of line.matchAll(/\bon(click|input|change|keydown|submit)\s*=/gi)) {
        jsEvents.listeners.push({ target: "inline", event: m[1].toLowerCase(), loc: `${rel}:${i + 1}` });
      }
      for (const m of line.matchAll(/addEventListener\(\s*["']([a-zA-Z0-9_:-]+)["']/g)) {
        jsEvents.listeners.push({ target: "html-script", event: m[1].toLowerCase(), loc: `${rel}:${i + 1}` });
      }
    }
    for (const sm of content.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) {
      if (sm[1] && sm[1].trim()) jsTexts.push(sm[1]);
    }
  }

  for (const cf of jsInfo.cssFiles) {
    const rel = path.relative(ROOT, cf);
    const lines = fs.readFileSync(cf, "utf8").split("\n");
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      for (const m of line.matchAll(/(--[a-zA-Z0-9_-]+)\s*:\s*([^;{}]+);/g)) {
        if (!cssTokens.has(m[1])) {
          cssTokens.set(m[1], { value: normCssVal(m[2]), loc: `${rel}:${i + 1}` });
        }
      }
    }
  }

  for (const jf of jsInfo.jsFiles) {
    const rel = path.relative(ROOT, jf);
    const content = fs.readFileSync(jf, "utf8");
    jsTexts.push(content);
    const lines = content.split("\n");
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      for (const m of line.matchAll(/\b(?:id|data-testid)\s*=\s*["'`]([a-zA-Z0-9_.:-]+)["'`]/g)) {
        if (!jsIds.has(m[1])) jsIds.set(m[1], `${rel}:${i + 1}`);
      }
      for (const m of line.matchAll(/\.id\s*=\s*["']([a-zA-Z0-9_.:-]+)["']/g)) {
        if (!jsIds.has(m[1])) jsIds.set(m[1], `${rel}:${i + 1}`);
      }
      for (const m of line.matchAll(/setAttribute\(\s*["'](?:id|data-testid)["']\s*,\s*["']([a-zA-Z0-9_.:-]+)["']\s*\)/g)) {
        if (!jsIds.has(m[1])) jsIds.set(m[1], `${rel}:${i + 1}`);
      }
      for (const m of line.matchAll(/addEventListener\(\s*["']([a-zA-Z0-9_:-]+)["']/g)) {
        jsEvents.listeners.push({ target: "js", event: m[1].toLowerCase(), loc: `${rel}:${i + 1}` });
      }
    }
  }
  jsEvents.rawText = jsTexts.join("\n");

  return { htmlIds, jsIds, cssTokens, jsEvents };
}

function startStaticServer() {
  const mime = {
    ".html": "text/html; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".mjs": "application/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".woff2": "font/woff2",
    ".wasm": "application/wasm",
  };
  const server = http.createServer((req, res) => {
    const cleanUrl = (req.url || "/").split("?")[0];
    let fp = path.join(ROOT, decodeURIComponent(cleanUrl));
    if (!fp.startsWith(ROOT) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) {
      const distFp = path.join(ROOT, "dist/web", decodeURIComponent(cleanUrl));
      if (distFp.startsWith(path.join(ROOT, "dist/web")) && fs.existsSync(distFp) && !fs.statSync(distFp).isDirectory()) {
        fp = distFp;
      } else {
        res.writeHead(404);
        res.end("Not found");
        return;
      }
    }
    const ext = path.extname(fp).toLowerCase();
    res.writeHead(200, { "Content-Type": mime[ext] || "application/octet-stream" });
    fs.createReadStream(fp).pipe(res);
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      resolve({ server, port: server.address().port });
    });
  });
}

class CDPClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.id = 0;
    this.pending = new Map();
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
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "csg-cdp-"));
  const proc = spawn(
    chrome,
    [
      "--headless=new",
      "--no-sandbox",
      "--disable-gpu",
      "--disable-dev-shm-usage",
      "--remote-debugging-port=0",
      `--user-data-dir=${userDataDir}`,
      "about:blank",
    ],
    { stdio: ["ignore", "pipe", "pipe"], detached: true }
  );

  const wsUrl = await new Promise((resolve, reject) => {
    let buf = "";
    const timer = setTimeout(() => {
      if (proc && proc.pid) {
        try { process.kill(-proc.pid, "SIGKILL"); } catch {}
      }
      try { proc.kill("SIGKILL"); } catch {}
      try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
      reject(new Error("Timed out waiting for Chrome DevTools"));
    }, 45000);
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
      reject(new Error(`Chrome exited early with code ${code}: ${buf.slice(0, 300)}`));
    });
  });

  // Get first page target (retry briefly under high box load)
  const httpBase = wsUrl.replace(/^ws:\/\//, "http://").replace(/\/devtools\/browser\/.*$/, "");
  let pageTarget = null;
  for (let i = 0; i < 15 && !pageTarget; i++) {
    try {
      const targets = await (await fetch(`${httpBase}/json/list`)).json();
      pageTarget = targets.find((t) => t.type === "page") || targets[0] || null;
    } catch {}
    if (!pageTarget) await new Promise((r) => setTimeout(r, 150));
  }
  if (!pageTarget || !pageTarget.webSocketDebuggerUrl) {
    throw new Error("No Chrome page target found");
  }
  const cdp = new CDPClient(pageTarget.webSocketDebuggerUrl);
  await cdp.connect();
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Network.enable");
  await cdp.send("Network.setBlockedURLs", {
    urls: [
      "*://cantseegravity.env.int.eli.gift/*",
      "*://cantseegravity.int.eli.gift/*",
    ],
  });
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
      if (proc && proc.pid) {
        try {
          process.kill(-proc.pid, "SIGKILL");
        } catch {}
      }
      try {
        proc.kill("SIGKILL");
      } catch {}
      try {
        fs.rmSync(userDataDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 50 });
      } catch {}
    },
  };
}

async function measureJsPage(cdp, url) {
  await cdp.send("Page.navigate", { url });
  await new Promise((r) => setTimeout(r, 350));
  await cdp.send("Runtime.evaluate", {
    awaitPromise: true,
    returnByValue: true,
    expression: `(async () => {
      const deadline = Date.now() + 2500;
      while (document.readyState !== "complete" && Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 50));
      }
      if (location.pathname.includes("/chat/")) {
        while (!document.getElementById("csg-chat-thread") && Date.now() < deadline) {
          await new Promise((r) => setTimeout(r, 50));
        }
      }
      await Promise.race([document.fonts ? document.fonts.ready : Promise.resolve(), new Promise((r) => setTimeout(r, 1200))]);
    })()`,
  });

  const evalRes = await cdp.send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const nodes = {};
      const all = document.querySelectorAll("[id], [data-testid]");
      for (const el of all) {
        const rect = el.getBoundingClientRect();
        const rec = {
          tag: el.tagName.toLowerCase(),
          id: el.id || null,
          testid: el.getAttribute("data-testid") || null,
          classes: typeof el.className === "string" ? el.className : "",
          text: (el.textContent || "").trim().slice(0, 80),
          x: Math.round(rect.x * 100) / 100,
          y: Math.round(rect.y * 100) / 100,
          w: Math.round(rect.width * 100) / 100,
          h: Math.round(rect.height * 100) / 100,
        };
        if (el.id && !nodes[el.id]) nodes[el.id] = rec;
        const tid = el.getAttribute("data-testid");
        if (tid && !nodes[tid]) nodes[tid] = rec;
      }
      const rootStyle = getComputedStyle(document.documentElement);
      const computedTokens = {};
      for (let i = 0; i < rootStyle.length; i++) {
        const prop = rootStyle[i];
        if (prop.startsWith("--")) {
          computedTokens[prop] = rootStyle.getPropertyValue(prop).trim();
        }
      }
      const sheetTokens = {};
      for (const sheet of document.styleSheets) {
        let rules;
        try { rules = sheet.cssRules; } catch { continue; }
        for (const r of rules) {
          if (r.style) {
            for (let i = 0; i < r.style.length; i++) {
              const prop = r.style[i];
              if (prop.startsWith("--") && !sheetTokens[prop]) {
                sheetTokens[prop] = r.style.getPropertyValue(prop).trim();
              }
            }
          }
        }
      }
      return {
        nodeCount: Object.keys(nodes).length,
        nodes,
        computedTokens,
        sheetTokens,
      };
    })()`,
  });

  if (evalRes.exceptionDetails) {
    return { error: evalRes.exceptionDetails.text, nodes: {}, computedTokens: {}, sheetTokens: {} };
  }
  return evalRes.result.value;
}

function comparePair(pair, cData, jsStatic, jsLive, gt) {
  const result = {
    pair: pair.name,
    seat: pair.seat,
    c_file: pair.c ? path.relative(ROOT, pair.c.cFile) : null,
    js_dir: pair.js ? path.relative(ROOT, pair.js.dir) : null,
    js_entry: pair.js && pair.js.htmlEntry ? path.relative(ROOT, pair.js.htmlEntry) : null,
    c_node_count: cData && !cData.error ? cData.node_count : 0,
    js_node_count: 0,
    c_token_count: cData && !cData.error ? cData.token_count : 0,
    js_token_count: 0,
    c_event_count: cData && !cData.error ? cData.event_count : 0,
    node_diff: { c_only: [], js_only: [], matched: 0 },
    event_diff: { c_unmatched: [], js_listener_count: 0, matched: 0 },
    token_diff: { c_only_vs_js: [], value_mismatch_vs_js: [], gt_mismatch: [] },
    geometry_diff: { matched_nodes: 0, worst_delta: null, worst_node: null, top_deltas: [], capture_deltas: [] },
    verdict: "missing",
    errors: [],
  };

  if (!pair.c) {
    result.errors.push("Missing C surface under src/uikit/");
    result.verdict = "missing";
    if (jsLive) result.js_node_count = Object.keys(jsLive.nodes || {}).length;
    return result;
  }
  if (!pair.js) {
    result.errors.push("Missing JS twin under web/ui/");
    result.verdict = "missing";
    return result;
  }
  if (pair.c.stateMachineTwin) {
    const cSrc = fs.readFileSync(pair.c.cFile, "utf8");
    const jsSrc = (pair.js.jsFiles || [])
      .map((f) => fs.readFileSync(f, "utf8"))
      .join("\n");
    const requiredSymbols = [
      "This Computer",
      "devbox",
      "dev-web-current",
      "pending",
      "trusted",
      "revoked",
      "connected",
      "disconnected",
      "connecting",
      "holywisp-mcp",
      "unpaired",
      "hw_list",
      "hw_stats",
      "hw_edge_status",
      "hw_verify",
      "hw_deploy",
      "hw_logs",
      "hw_config_read",
      "hw_ci",
    ];
    let matched = 0;
    for (const sym of requiredSymbols) {
      const inC = cSrc.includes(`"${sym}"`);
      const inJs = jsSrc.includes(`"${sym}"`) || jsSrc.includes(`'${sym}'`);
      if (inC && inJs) {
        matched++;
      } else if (inC && !inJs) {
        result.node_diff.c_only.push({ dom_id: sym, c_loc: path.relative(ROOT, pair.c.cFile), tag: "symbol" });
      } else if (!inC && inJs) {
        result.node_diff.js_only.push({ dom_id: sym, js_loc: path.relative(ROOT, pair.js.jsFiles[0] || pair.js.dir) });
      }
    }
    result.c_node_count = matched + result.node_diff.c_only.length;
    result.js_node_count = matched + result.node_diff.js_only.length;
    result.node_diff.matched = matched;
    result.verdict =
      result.node_diff.c_only.length === 0 && result.node_diff.js_only.length === 0
        ? "identical"
        : "differing";
    return result;
  }
  if (cData.error) {
    result.errors.push(cData.error);
    result.verdict = "differing";
    return result;
  }

  // 1. Node set comparison
  const cNodeByDomId = new Map();
  for (const n of cData.nodes) {
    if (n.dom_id) cNodeByDomId.set(n.dom_id, n);
  }
  const liveNodes = (jsLive && jsLive.nodes) || {};
  const jsAllNodeIds = new Set([
    ...Object.keys(liveNodes),
    ...jsStatic.htmlIds.keys(),
    ...jsStatic.jsIds.keys(),
  ]);
  result.js_node_count = jsAllNodeIds.size;

  for (const [domId, cn] of cNodeByDomId.entries()) {
    if (jsAllNodeIds.has(domId)) {
      result.node_diff.matched++;
    } else {
      result.node_diff.c_only.push({ dom_id: domId, c_loc: cn.loc, tag: cn.tag });
    }
  }
  // For js_only, check live DOM + static HTML ids (exclude SVG gradient internal ids like agy-gem-base)
  const svgInternalRe = /^(agy-gem-|agy-ais-|agy-mm-|clip|grad|paint|mask|filter)/i;
  for (const jid of jsAllNodeIds) {
    if (svgInternalRe.test(jid)) continue;
    if (!cNodeByDomId.has(jid)) {
      const loc = jsStatic.htmlIds.get(jid) || jsStatic.jsIds.get(jid) || result.js_entry || result.js_dir;
      result.node_diff.js_only.push({ dom_id: jid, js_loc: loc });
    }
  }

  // 2. Event comparison
  // Map event_id -> list of C nodes using it
  const nodesByEvId = new Map();
  for (const n of cData.nodes) {
    if (n.event_id) {
      if (!nodesByEvId.has(n.event_id)) nodesByEvId.set(n.event_id, []);
      nodesByEvId.get(n.event_id).push(n.dom_id);
    }
  }
  const jsRaw = jsStatic.jsEvents.rawText || "";
  result.event_diff.js_listener_count = jsStatic.jsEvents.listeners.length;
  for (const ev of cData.events) {
    const targetDomIds = nodesByEvId.get(ev.event_id) || [];
    const actionRef = ev.action_name && jsRaw.includes(ev.action_name);
    const idRef = targetDomIds.some((d) => d && jsRaw.includes(d));
    const eventTypePresent =
      !ev.dom_event ||
      jsStatic.jsEvents.listeners.some((l) => l.event === ev.dom_event.toLowerCase()) ||
      jsRaw.includes(`"${ev.dom_event}"`) ||
      jsRaw.includes(`'${ev.dom_event}'`);
    if ((actionRef || idRef) && eventTypePresent) {
      result.event_diff.matched++;
    } else {
      result.event_diff.c_unmatched.push({
        event_id: ev.event_id,
        dom_event: ev.dom_event,
        action_name: ev.action_name,
        target_dom_ids: targetDomIds,
        c_loc: ev.loc,
        reason: !actionRef && !idRef ? "no_target_or_action_in_js" : "no_dom_event_listener_in_js",
      });
    }
  }

  // 3. Token comparison (C vs JS CSS vs parity/ ground truth)
  const jsTokMap = new Map();
  for (const [k, obj] of jsStatic.cssTokens.entries()) {
    jsTokMap.set(k, obj);
  }
  if (jsLive) {
    for (const [k, v] of Object.entries(jsLive.sheetTokens || {})) {
      if (!jsTokMap.has(k)) jsTokMap.set(k, { value: normCssVal(v), loc: result.js_entry || result.js_dir });
    }
    for (const [k, v] of Object.entries(jsLive.computedTokens || {})) {
      if (!jsTokMap.has(k)) jsTokMap.set(k, { value: normCssVal(v), loc: result.js_entry || result.js_dir });
    }
  }
  result.js_token_count = jsTokMap.size;

  for (const tok of cData.tokens) {
    const cVal = normCssVal(tok.value);
    const jsEntry = jsTokMap.get(tok.css_var);
    if (!jsEntry) {
      result.token_diff.c_only_vs_js.push({ css_var: tok.css_var, c_val: cVal, c_loc: tok.loc });
    } else if (normCssVal(jsEntry.value) !== cVal) {
      result.token_diff.value_mismatch_vs_js.push({
        css_var: tok.css_var,
        c_val: cVal,
        js_val: normCssVal(jsEntry.value),
        c_loc: tok.loc,
        js_loc: jsEntry.loc,
      });
    }
    const gtVals = gt.tokenMap.get(tok.css_var);
    if (gtVals && gtVals.size > 0 && !gtVals.has(cVal)) {
      result.token_diff.gt_mismatch.push({
        css_var: tok.css_var,
        c_val: cVal,
        gt_vals: Array.from(gtVals).slice(0, 4),
        c_loc: tok.loc,
      });
    }
  }

  // 4. Geometry comparison (C rect vs JS rendered rect at 1829x983, and C rect vs capture)
  const deltas = [];
  for (const cn of cData.nodes) {
    if (!cn.dom_id) continue;
    const jn = liveNodes[cn.dom_id];
    if (jn) {
      result.geometry_diff.matched_nodes++;
      const dx = Math.round((jn.x - cn.x) * 100) / 100;
      const dy = Math.round((jn.y - cn.y) * 100) / 100;
      const dw = Math.round((jn.w - cn.w) * 100) / 100;
      const dh = Math.round((jn.h - cn.h) * 100) / 100;
      const maxD = Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dw), Math.abs(dh));
      deltas.push({
        dom_id: cn.dom_id,
        c_loc: cn.loc,
        c_rect: [cn.x, cn.y, cn.w, cn.h],
        js_rect: [jn.x, jn.y, jn.w, jn.h],
        delta: [dx, dy, dw, dh],
        max_delta: Math.round(maxD * 100) / 100,
      });
    }
    // Check against capture geometry.json if exact id/testid match exists
    const cap = gt.geomById.get(cn.dom_id);
    if (cap) {
      const cdx = Math.round((cn.x - cap.x) * 100) / 100;
      const cdy = Math.round((cn.y - cap.y) * 100) / 100;
      const cdw = Math.round((cn.w - cap.w) * 100) / 100;
      const cdh = Math.round((cn.h - cap.h) * 100) / 100;
      const cMax = Math.max(Math.abs(cdx), Math.abs(cdy), Math.abs(cdw), Math.abs(cdh));
      if (cMax > 1.0) {
        result.geometry_diff.capture_deltas.push({
          dom_id: cn.dom_id,
          c_loc: cn.loc,
          c_rect: [cn.x, cn.y, cn.w, cn.h],
          cap_rect: [cap.x, cap.y, cap.w, cap.h],
          cap_idx: cap.idx,
          max_delta: Math.round(cMax * 100) / 100,
        });
      }
    }
  }
  deltas.sort((a, b) => b.max_delta - a.max_delta);
  if (deltas.length > 0) {
    result.geometry_diff.worst_delta = deltas[0].max_delta;
    result.geometry_diff.worst_node = deltas[0];
    result.geometry_diff.top_deltas = deltas.slice(0, 8);
  }

  // Verdict
  const hasNodeDiff =
    result.node_diff.c_only.length > 0 || result.node_diff.js_only.length > 0;
  const hasEventDiff = result.event_diff.c_unmatched.length > 0;
  const hasTokenDiff =
    result.token_diff.c_only_vs_js.length > 0 ||
    result.token_diff.value_mismatch_vs_js.length > 0 ||
    result.token_diff.gt_mismatch.length > 0;
  const hasGeomDiff =
    (result.geometry_diff.worst_delta !== null && result.geometry_diff.worst_delta > 1.0) ||
    (result.c_node_count > 0 && result.geometry_diff.matched_nodes === 0);

  if (!hasNodeDiff && !hasEventDiff && !hasTokenDiff && !hasGeomDiff) {
    result.verdict = "identical";
  } else {
    result.verdict = "differing";
  }

  return result;
}

function buildMarkdownSummary(report) {
  const lines = [];
  lines.push("# C vs JS Mechanical Identity Verification Report");
  lines.push("");
  lines.push(`Viewport: ${VIEWPORT.width}x${VIEWPORT.height}`);
  lines.push(`Pairs checked: ${report.summary.total_pairs}`);
  lines.push(
    `Verdicts: identical=${report.summary.identical}, differing=${report.summary.differing}, missing=${report.summary.missing}`
  );
  lines.push("");
  lines.push("## Summary Table");
  lines.push("");
  lines.push(
    "| Pair | Seat | C Nodes | JS Nodes | Node Diff (C-only / JS-only) | Event Diff (unmatched/C) | Token Diff (missing/val/gt) | Worst Geom Delta (px) | Verdict |"
  );
  lines.push("| --- | --- | ---: | ---: | --- | --- | --- | ---: | --- |");

  for (const r of report.pairs) {
    const nd = `${r.node_diff.c_only.length} / ${r.node_diff.js_only.length}`;
    const ed = `${r.event_diff.c_unmatched.length} / ${r.c_event_count}`;
    const td = `${r.token_diff.c_only_vs_js.length} / ${r.token_diff.value_mismatch_vs_js.length} / ${r.token_diff.gt_mismatch.length}`;
    const gd =
      r.geometry_diff.worst_delta === null
        ? r.c_node_count === 0
          ? "n/a"
          : "no-match"
        : `${r.geometry_diff.worst_delta}`;
    lines.push(
      `| ${r.pair} | ${r.seat} | ${r.c_node_count} | ${r.js_node_count} | ${nd} | ${ed} | ${td} | ${gd} | ${r.verdict} |`
    );
  }

  lines.push("");
  lines.push("## Per-Pair Mismatch Details");
  lines.push("");
  for (const r of report.pairs) {
    if (r.verdict === "identical") continue;
    lines.push(`### ${r.pair} (${r.seat}) - ${r.verdict}`);
    if (r.errors.length) {
      for (const e of r.errors) lines.push(`- Error: ${e}`);
    }
    if (r.node_diff.c_only.length) {
      const sample = r.node_diff.c_only
        .slice(0, 6)
        .map((x) => `${x.dom_id} (${x.c_loc})`)
        .join(", ");
      lines.push(
        `- C-only nodes (${r.node_diff.c_only.length}): ${sample}${r.node_diff.c_only.length > 6 ? " ..." : ""}`
      );
    }
    if (r.node_diff.js_only.length) {
      const sample = r.node_diff.js_only
        .slice(0, 6)
        .map((x) => `${x.dom_id} (${x.js_loc})`)
        .join(", ");
      lines.push(
        `- JS-only nodes (${r.node_diff.js_only.length}): ${sample}${r.node_diff.js_only.length > 6 ? " ..." : ""}`
      );
    }
    if (r.event_diff.c_unmatched.length) {
      const sample = r.event_diff.c_unmatched
        .slice(0, 6)
        .map((x) => `${x.action_name}[${x.dom_event}] (${x.c_loc}, ${x.reason})`)
        .join(", ");
      lines.push(
        `- Unmatched C events (${r.event_diff.c_unmatched.length}/${r.c_event_count}): ${sample}${r.event_diff.c_unmatched.length > 6 ? " ..." : ""}`
      );
    }
    if (r.token_diff.c_only_vs_js.length) {
      const sample = r.token_diff.c_only_vs_js
        .slice(0, 6)
        .map((x) => `${x.css_var} (${x.c_loc})`)
        .join(", ");
      lines.push(
        `- Tokens in C missing from JS CSS (${r.token_diff.c_only_vs_js.length}): ${sample}${r.token_diff.c_only_vs_js.length > 6 ? " ..." : ""}`
      );
    }
    if (r.token_diff.value_mismatch_vs_js.length) {
      const sample = r.token_diff.value_mismatch_vs_js
        .slice(0, 5)
        .map((x) => `${x.css_var}: C=${x.c_val} (${x.c_loc}) vs JS=${x.js_val} (${x.js_loc})`)
        .join("; ");
      lines.push(
        `- Token value mismatches vs JS (${r.token_diff.value_mismatch_vs_js.length}): ${sample}`
      );
    }
    if (r.token_diff.gt_mismatch.length) {
      const sample = r.token_diff.gt_mismatch
        .slice(0, 5)
        .map((x) => `${x.css_var}: C=${x.c_val} (${x.c_loc}) vs GT=${x.gt_vals.join("|")}`)
        .join("; ");
      lines.push(
        `- Token mismatches vs parity/ ground truth (${r.token_diff.gt_mismatch.length}): ${sample}`
      );
    }
    if (r.geometry_diff.worst_node) {
      const w = r.geometry_diff.worst_node;
      lines.push(
        `- Worst geometry delta (${r.geometry_diff.matched_nodes}/${r.c_node_count} nodes matched in live DOM): ${w.dom_id} (${w.c_loc}) C=[${w.c_rect.join(",")}] JS=[${w.js_rect.join(",")}] max_delta=${w.max_delta}px`
      );
    } else if (r.c_node_count > 0) {
      lines.push(
        `- Geometry: 0/${r.c_node_count} C dom_ids found in live JS DOM (${r.js_entry || "no html entry"})`
      );
    }
    if (r.geometry_diff.capture_deltas.length) {
      const sample = r.geometry_diff.capture_deltas
        .slice(0, 4)
        .map((x) => `${x.dom_id} (${x.c_loc}) C=[${x.c_rect.join(",")}] cap[${x.cap_idx}]=[${x.cap_rect.join(",")}] delta=${x.max_delta}px`)
        .join("; ");
      lines.push(`- Capture geometry deltas (${r.geometry_diff.capture_deltas.length}): ${sample}`);
    }
    lines.push("");
  }

  return lines.join("\n") + "\n";
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const gt = loadGroundTruth();
  const pairs = discoverPairs();
  const { server, port } = await startStaticServer();
  const browser = await launchBrowser();

  const results = [];
  try {
    for (const pair of pairs) {
      const cData = pair.c
        ? pair.c.stateMachineTwin
          ? { node_count: 0, token_count: 0, event_count: 0 }
          : dumpCSurface(pair)
        : null;
      const jsStatic = pair.js ? parseStaticJsTwin(pair.js) : null;
      let jsLive = null;
      if (pair.js && pair.js.htmlEntry) {
        const relUrl = "/" + path.relative(ROOT, pair.js.htmlEntry).split(path.sep).join("/");
        jsLive = await measureJsPage(browser.cdp, `http://127.0.0.1:${port}${relUrl}`);
      }
      const res = comparePair(pair, cData, jsStatic, jsLive, gt);
      results.push(res);
    }
  } finally {
    browser.close();
    server.close();
  }

  const summary = {
    total_pairs: results.length,
    identical: results.filter((r) => r.verdict === "identical").length,
    differing: results.filter((r) => r.verdict === "differing").length,
    missing: results.filter((r) => r.verdict === "missing").length,
  };

  const report = {
    viewport: VIEWPORT,
    summary,
    pairs: results,
  };

  const jsonPath = path.join(OUT_DIR, "cjs_identity_report.json");
  const mdPath = path.join(OUT_DIR, "cjs_identity_summary.md");
  fs.writeFileSync(jsonPath, JSON.stringify(report, null, 2) + "\n", "utf8");
  fs.writeFileSync(mdPath, buildMarkdownSummary(report), "utf8");

  console.log(
    `C-vs-JS Identity Audit @ ${VIEWPORT.width}x${VIEWPORT.height}: total=${summary.total_pairs} identical=${summary.identical} differing=${summary.differing} missing=${summary.missing}`
  );
  console.log(
    "PAIR                 SEAT               C_N  JS_N  N_DIFF(C/J)  EV_DIFF  TOK_DIFF(m/v/g)  WORST_PX  VERDICT"
  );
  for (const r of results) {
    const gd =
      r.geometry_diff.worst_delta === null
        ? r.c_node_count === 0
          ? "n/a"
          : "no-match"
        : String(r.geometry_diff.worst_delta);
    console.log(
      `${r.pair.padEnd(20)} ${r.seat.padEnd(18)} ${String(r.c_node_count).padStart(3)}  ${String(r.js_node_count).padStart(4)}  ${(`${r.node_diff.c_only.length}/${r.node_diff.js_only.length}`).padEnd(12)} ${(`${r.event_diff.c_unmatched.length}/${r.c_event_count}`).padEnd(8)} ${(`${r.token_diff.c_only_vs_js.length}/${r.token_diff.value_mismatch_vs_js.length}/${r.token_diff.gt_mismatch.length}`).padEnd(16)} ${gd.padStart(8)}  ${r.verdict}`
    );
  }
  console.log(`Artifacts written: ${path.relative(ROOT, jsonPath)}, ${path.relative(ROOT, mdPath)}`);
}

main().then(() => process.exit(0)).catch((err) => {
  console.error(err);
  process.exit(1);
});
