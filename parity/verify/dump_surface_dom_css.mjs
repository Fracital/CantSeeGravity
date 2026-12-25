#!/usr/bin/env node
/*
 * Per-surface DOM + Computed CSS Dumper for CantSeeGravity Wave 8 Proofs.
 * Captures one JSON per surface under parity/verify/dumps/<surface>.json
 * at 1829x983 in headless Chromium, plus:
 *   parity/verify/dumps/_dist_shell.json  (local dist/web/index.html)
 *   parity/verify/dumps/_live_shell.json  (https://cantseegravity.int.eli.gift/)
 *   parity/verify/dumps/index.json        (master index for checklist proofs)
 */

import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import os from "node:os";
import { spawn } from "node:child_process";

const ROOT = process.cwd();
const DUMPS_DIR = path.join(ROOT, "parity", "verify", "dumps");
const VIEWPORT = { width: 1829, height: 983 };
const LIVE_URL = "https://cantseegravity.int.eli.gift/";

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

function listFilesRecursive(dir, exts) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name === "node_modules" || ent.name.startsWith(".")) continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      out.push(...listFilesRecursive(full, exts));
    } else if (!exts || exts.some((e) => ent.name.endsWith(e))) {
      out.push(full);
    }
  }
  return out.sort();
}

function indexSourceLocs(files) {
  const idLoc = new Map();
  const testidLoc = new Map();
  const varLoc = new Map();
  for (const fp of files) {
    const rel = path.relative(ROOT, fp);
    const lines = fs.readFileSync(fp, "utf8").split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const ln = i + 1;
      for (const m of line.matchAll(/\bid\s*=\s*["']([^"']+)["']/g)) {
        if (!idLoc.has(m[1])) idLoc.set(m[1], `${rel}:${ln}`);
      }
      for (const m of line.matchAll(/\bdata-testid\s*=\s*["']([^"']+)["']/g)) {
        if (!testidLoc.has(m[1])) testidLoc.set(m[1], `${rel}:${ln}`);
      }
      if (fp.endsWith(".css")) {
        for (const m of line.matchAll(/(--[a-zA-Z0-9_-]+)\s*:/g)) {
          if (!varLoc.has(m[1])) varLoc.set(m[1], `${rel}:${ln}`);
        }
      }
    }
  }
  return { idLoc, testidLoc, varLoc };
}

function discoverSurfaces() {
  const surfaces = new Map();
  const addC = (name, cFile) => {
    if (!surfaces.has(name)) surfaces.set(name, { name, cFile: null, jsDir: null });
    surfaces.get(name).cFile = cFile;
  };
  const addJs = (name, jsDir) => {
    if (!surfaces.has(name)) surfaces.set(name, { name, cFile: null, jsDir: null });
    surfaces.get(name).jsDir = jsDir;
  };

  const uikitDir = path.join(ROOT, "src", "uikit");
  for (const ent of fs.readdirSync(uikitDir, { withFileTypes: true })) {
    if (!ent.isDirectory()) continue;
    const sub = path.join(uikitDir, ent.name);
    if (ent.name === "ports") {
      for (const pent of fs.readdirSync(sub, { withFileTypes: true })) {
        if (!pent.isDirectory()) continue;
        const pdir = path.join(sub, pent.name);
        const cFiles = fs.readdirSync(pdir).filter((f) => f.endsWith(".c") && !f.startsWith("test_"));
        if (cFiles.length) addC(pent.name, path.relative(ROOT, path.join(pdir, cFiles[0])));
      }
    } else if (ent.name === "grid") {
      if (fs.existsSync(path.join(sub, "csg_uikit_grid.c"))) addC("grid", "src/uikit/grid/csg_uikit_grid.c");
      if (fs.existsSync(path.join(sub, "csg_uikit_grid_a.c"))) addC("grid-a", "src/uikit/grid/csg_uikit_grid_a.c");
      if (fs.existsSync(path.join(sub, "csg_uikit_grid_b.c"))) addC("grid-b", "src/uikit/grid/csg_uikit_grid_b.c");
    } else {
      const cFiles = fs.readdirSync(sub).filter((f) => f.startsWith("csg_uikit_") && f.endsWith(".c") && !f.includes("context_menus"));
      if (cFiles.length) addC(ent.name, path.relative(ROOT, path.join(sub, cFiles[0])));
    }
  }

  const webUiDir = path.join(ROOT, "web", "ui");
  for (const ent of fs.readdirSync(webUiDir, { withFileTypes: true })) {
    if (!ent.isDirectory()) continue;
    const sub = path.join(webUiDir, ent.name);
    if (ent.name === "ports") {
      for (const pent of fs.readdirSync(sub, { withFileTypes: true })) {
        if (!pent.isDirectory()) continue;
        addJs(pent.name, path.relative(ROOT, path.join(sub, pent.name)));
      }
    } else {
      addJs(ent.name, path.relative(ROOT, sub));
    }
  }

  return Array.from(surfaces.values()).sort((a, b) => a.name.localeCompare(b.name));
}

function findHtmlEntry(jsDirRel) {
  if (!jsDirRel) return null;
  const full = path.join(ROOT, jsDirRel);
  if (!fs.existsSync(full)) return null;
  const files = fs.readdirSync(full).filter((f) => f.endsWith(".html")).sort();
  if (files.includes("index.html")) return path.join(jsDirRel, "index.html");
  return files.length ? path.join(jsDirRel, files[0]) : null;
}

function startStaticServer() {
  const mime = {
    ".html": "text/html; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".mjs": "application/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".webmanifest": "application/manifest+json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".ico": "image/x-icon",
    ".woff2": "font/woff2",
    ".wasm": "application/wasm",
  };
  const server = http.createServer((req, res) => {
    const cleanUrl = decodeURIComponent((req.url || "/").split("?")[0]);
    const tryPaths = [
      path.join(ROOT, cleanUrl.replace(/^\/+/, "")),
      path.join(ROOT, "dist", "web", cleanUrl.replace(/^\/+/, "")),
      path.join(ROOT, "web", "ui", "assets", cleanUrl.replace(/^\/+assets\//, "")),
    ];
    for (const fp of tryPaths) {
      if (fp.startsWith(ROOT) && fs.existsSync(fp) && !fs.statSync(fp).isDirectory()) {
        const ext = path.extname(fp).toLowerCase();
        res.writeHead(200, { "Content-Type": mime[ext] || "application/octet-stream" });
        fs.createReadStream(fp).pipe(res);
        return;
      }
    }
    res.writeHead(404);
    res.end("Not found");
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
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "csg-dump-"));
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
  const targets = await (await fetch(`${httpBase}/json/list`)).json();
  const pageTarget = targets.find((t) => t.type === "page") || targets[0];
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

async function dumpPage(cdp, url, waitMs = 350) {
  await cdp.send("Page.navigate", { url });
  await new Promise((r) => setTimeout(r, waitMs));
  await cdp.send("Runtime.evaluate", {
    awaitPromise: true,
    returnByValue: true,
    expression: `Promise.race([document.fonts ? document.fonts.ready : Promise.resolve(), new Promise((r) => setTimeout(r, 900))])`,
  });

  const evalRes = await cdp.send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const round2 = (n) => Math.round(n * 100) / 100;
      const sel = "[id], [data-testid], [role], [aria-label], button, a, input, textarea, select, nav, aside, header, main, dialog";
      const nodes = Array.from(document.querySelectorAll(sel));
      const elements = [];
      for (const el of nodes) {
        const tag = el.tagName.toLowerCase();
        const id = el.id || "";
        const testid = el.getAttribute("data-testid") || "";
        const role = el.getAttribute("role") || "";
        const ariaLabel = el.getAttribute("aria-label") || "";
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        const selector = id
          ? ("#" + id)
          : (testid ? ('[data-testid="' + testid + '"]') : (tag + (role ? ('[role="' + role + '"]') : "")));
        const rawText = (el.textContent || "").replace(/\\s+/g, " ").trim();
        elements.push({
          selector,
          tag,
          id,
          testid,
          role,
          aria_label: ariaLabel,
          text: rawText.slice(0, 80),
          rect: [round2(r.x), round2(r.y), round2(r.width), round2(r.height)],
          computed: {
            display: cs.display,
            position: cs.position,
            color: cs.color,
            backgroundColor: cs.backgroundColor,
            borderTopWidth: cs.borderTopWidth,
            borderTopColor: cs.borderTopColor,
            borderTopLeftRadius: cs.borderTopLeftRadius,
            paddingTop: cs.paddingTop,
            paddingRight: cs.paddingRight,
            paddingBottom: cs.paddingBottom,
            paddingLeft: cs.paddingLeft,
            fontSize: cs.fontSize,
            fontWeight: cs.fontWeight,
            opacity: cs.opacity,
            pointerEvents: cs.pointerEvents,
            zIndex: cs.zIndex,
            boxShadow: cs.boxShadow,
            outlineStyle: cs.outlineStyle,
            outlineWidth: cs.outlineWidth,
            backdropFilter: cs.backdropFilter || cs.webkitBackdropFilter || "none",
            scrollbarWidth: cs.scrollbarWidth || "auto",
          },
        });
      }

      const cssVars = {};
      let cssRulesCount = 0;
      const htmlCs = getComputedStyle(document.documentElement);
      const bodyCs = getComputedStyle(document.body);
      for (const sheet of document.styleSheets) {
        let rules;
        try { rules = sheet.cssRules; } catch { continue; }
        cssRulesCount += rules.length;
        for (const rule of rules) {
          if (!rule.style) continue;
          for (let i = 0; i < rule.style.length; i++) {
            const prop = rule.style[i];
            if (prop && prop.startsWith("--") && !(prop in cssVars)) {
              const v = bodyCs.getPropertyValue(prop).trim() || htmlCs.getPropertyValue(prop).trim() || rule.style.getPropertyValue(prop).trim();
              if (v) cssVars[prop] = v;
            }
          }
        }
      }

      return {
        url: location.href,
        element_count: elements.length,
        css_rules_count: cssRulesCount,
        css_custom_properties: cssVars,
        elements,
      };
    })()`,
  });
  if (evalRes.exceptionDetails) {
    throw new Error(evalRes.exceptionDetails.text || "Runtime.evaluate error");
  }
  return evalRes.result.value;
}

function attachSourceLocs(dump, locIdx) {
  for (const el of dump.elements) {
    el.source_loc = (el.id && locIdx.idLoc.get(el.id)) || (el.testid && locIdx.testidLoc.get(el.testid)) || null;
  }
  const varSources = {};
  for (const k of Object.keys(dump.css_custom_properties || {})) {
    if (locIdx.varLoc.has(k)) varSources[k] = locIdx.varLoc.get(k);
  }
  dump.css_var_sources = varSources;
  return dump;
}

async function main() {
  fs.mkdirSync(DUMPS_DIR, { recursive: true });
  const surfaces = discoverSurfaces();
  const { server, port } = await startStaticServer();
  const browser = await launchBrowser();

  const indexEntries = [];
  let totalElements = 0;
  let totalTestids = 0;

  try {
    // 1. All 41 discovered surfaces
    for (const surf of surfaces) {
      const htmlEntry = findHtmlEntry(surf.jsDir);
      const srcFiles = surf.jsDir ? listFilesRecursive(path.join(ROOT, surf.jsDir), [".html", ".js", ".mjs", ".css"]) : [];
      const locIdx = indexSourceLocs(srcFiles);
      const outPath = path.join(DUMPS_DIR, `${surf.name}.json`);

      let dump = {
        surface: surf.name,
        viewport: VIEWPORT,
        source: {
          c_file: surf.cFile,
          js_dir: surf.jsDir,
          js_entry: htmlEntry,
        },
        element_count: 0,
        testid_count: 0,
        css_rules_count: 0,
        css_custom_properties: {},
        css_var_sources: {},
        elements: [],
      };

      if (htmlEntry) {
        const raw = await dumpPage(browser.cdp, `http://127.0.0.1:${port}/${htmlEntry}`, 300);
        attachSourceLocs(raw, locIdx);
        const testids = new Set(raw.elements.map((e) => e.testid).filter(Boolean));
        dump = {
          surface: surf.name,
          viewport: VIEWPORT,
          source: {
            c_file: surf.cFile,
            js_dir: surf.jsDir,
            js_entry: htmlEntry,
          },
          element_count: raw.element_count,
          testid_count: testids.size,
          css_rules_count: raw.css_rules_count,
          css_custom_properties: raw.css_custom_properties,
          css_var_sources: raw.css_var_sources,
          elements: raw.elements,
        };
      }

      fs.writeFileSync(outPath, JSON.stringify(dump, null, 2) + "\n", "utf8");
      totalElements += dump.element_count;
      totalTestids += dump.testid_count;
      indexEntries.push({
        surface: surf.name,
        dump_file: path.relative(ROOT, outPath),
        c_file: surf.cFile,
        js_entry: htmlEntry,
        element_count: dump.element_count,
        testid_count: dump.testid_count,
        css_var_count: Object.keys(dump.css_custom_properties).length,
      });
    }

    // 2. Local dist/web/index.html shell dump
    const shellFiles = listFilesRecursive(path.join(ROOT, "web", "ui", "shell"), [".html", ".js", ".mjs", ".css"]).concat(
      listFilesRecursive(path.join(ROOT, "web", "ui", "assets", "css"), [".css"])
    );
    const shellLocIdx = indexSourceLocs(shellFiles);
    const distRaw = await dumpPage(browser.cdp, `http://127.0.0.1:${port}/dist/web/index.html`, 450);
    attachSourceLocs(distRaw, shellLocIdx);
    const distTestids = new Set(distRaw.elements.map((e) => e.testid).filter(Boolean));
    const distOut = path.join(DUMPS_DIR, "_dist_shell.json");
    fs.writeFileSync(
      distOut,
      JSON.stringify(
        {
          surface: "_dist_shell",
          viewport: VIEWPORT,
          source: { c_file: "src/uikit/shell/csg_uikit_shell.c", js_entry: "dist/web/index.html" },
          element_count: distRaw.element_count,
          testid_count: distTestids.size,
          css_rules_count: distRaw.css_rules_count,
          css_custom_properties: distRaw.css_custom_properties,
          css_var_sources: distRaw.css_var_sources,
          elements: distRaw.elements,
        },
        null,
        2
      ) + "\n",
      "utf8"
    );
    indexEntries.push({
      surface: "_dist_shell",
      dump_file: path.relative(ROOT, distOut),
      c_file: "src/uikit/shell/csg_uikit_shell.c",
      js_entry: "dist/web/index.html",
      element_count: distRaw.element_count,
      testid_count: distTestids.size,
      css_var_count: Object.keys(distRaw.css_custom_properties).length,
    });

    // 3. Live https://cantseegravity.int.eli.gift/ shell dump
    const liveRaw = await dumpPage(browser.cdp, LIVE_URL, 900);
    attachSourceLocs(liveRaw, shellLocIdx);
    const liveTestids = new Set(liveRaw.elements.map((e) => e.testid).filter(Boolean));
    const liveOut = path.join(DUMPS_DIR, "_live_shell.json");
    fs.writeFileSync(
      liveOut,
      JSON.stringify(
        {
          surface: "_live_shell",
          viewport: VIEWPORT,
          source: { c_file: "src/uikit/shell/csg_uikit_shell.c", js_entry: LIVE_URL },
          element_count: liveRaw.element_count,
          testid_count: liveTestids.size,
          css_rules_count: liveRaw.css_rules_count,
          css_custom_properties: liveRaw.css_custom_properties,
          css_var_sources: liveRaw.css_var_sources,
          elements: liveRaw.elements,
        },
        null,
        2
      ) + "\n",
      "utf8"
    );
    indexEntries.push({
      surface: "_live_shell",
      dump_file: path.relative(ROOT, liveOut),
      c_file: "src/uikit/shell/csg_uikit_shell.c",
      js_entry: LIVE_URL,
      element_count: liveRaw.element_count,
      testid_count: liveTestids.size,
      css_var_count: Object.keys(liveRaw.css_custom_properties).length,
    });
  } finally {
    browser.close();
    server.close();
  }

  const indexOut = path.join(DUMPS_DIR, "index.json");
  fs.writeFileSync(
    indexOut,
    JSON.stringify(
      {
        viewport: VIEWPORT,
        surface_count: surfaces.length,
        dump_count: indexEntries.length,
        total_surface_elements: totalElements,
        total_surface_testids: totalTestids,
        dumps: indexEntries,
      },
      null,
      2
    ) + "\n",
    "utf8"
  );

  console.log(
    `Surface DOM+CSS Dump @ 1829x983: surfaces=${surfaces.length} dumps=${indexEntries.length} (incl _dist_shell + _live_shell) total_elements=${totalElements} total_testids=${totalTestids}`
  );
  console.log(`Index written: ${path.relative(ROOT, indexOut)}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
