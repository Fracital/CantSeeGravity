#!/usr/bin/env node
/*
 * End-to-end PWA & Install Button Proof Script (web/ui/pwa/verify_pwa.mjs)
 * Zero npm dependencies; pure Node.js + Chrome CDP over WebSocket.
 *
 * Usage:
 *   node web/ui/pwa/verify_pwa.mjs           (overlays web/ui/pwa onto temp copy of dist/web)
 *   node web/ui/pwa/verify_pwa.mjs --dist    (serves dist/web directly as shipped)
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { getPwaHeadTags, getPwaScriptTag, getPwaDistCopies } from "./head_snippet.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "../../..");

const USE_DIST_DIRECT = process.argv.includes("--dist");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".wasm": "application/wasm",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".svg": "image/svg+xml; charset=utf-8",
  ".woff2": "font/woff2",
};

function findBrowser() {
  const candidates = [
    process.env.CHROME_BIN,
    "/home/dev/.cache/ms-playwright/chromium-1243/chrome-linux64/chrome",
    "/usr/local/bin/brave-browser",
    "/usr/bin/brave-browser",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ].filter(Boolean);
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  throw new Error("No Chromium/Chrome/Brave binary found");
}

function buildServeRoot() {
  const distDir = path.join(REPO_ROOT, "dist/web");
  if (USE_DIST_DIRECT) {
    return { root: distDir, cleanup: () => {} };
  }
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "csg-pwa-verify-"));
  fs.cpSync(distDir, tmpDir, { recursive: true });
  for (const item of getPwaDistCopies()) {
    const src = path.join(REPO_ROOT, item.src);
    const relDst = item.dst.replace(/^dist\/web\//, "");
    const dst = path.join(tmpDir, relDst);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(src, dst);
  }
  const indexPath = path.join(tmpDir, "index.html");
  let html = fs.readFileSync(indexPath, "utf8");
  if (!html.includes('rel="manifest"')) {
    html = html.replace("</head>", `${getPwaHeadTags()}\n</head>`);
  } else if (!html.includes("/pwa/pwa_install.css")) {
    html = html.replace("</head>", '  <link rel="stylesheet" href="/pwa/pwa_install.css" />\n</head>');
  }
  if (!html.includes("/pwa/pwa_install.js")) {
    html = html.replace("</body>", `${getPwaScriptTag()}\n</body>`);
  }
  fs.writeFileSync(indexPath, html, "utf8");
  return {
    root: tmpDir,
    cleanup: () => fs.rmSync(tmpDir, { recursive: true, force: true }),
  };
}

function startStaticServer(rootDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const reqUrl = new URL(req.url || "/", "http://127.0.0.1");
      let pathname = decodeURIComponent(reqUrl.pathname);
      if (pathname === "/") pathname = "/index.html";
      const filePath = path.join(rootDir, pathname);
      if (!filePath.startsWith(rootDir) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        res.writeHead(404, { "Content-Type": "text/plain" });
        res.end("Not Found");
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      const ct = MIME[ext] || "application/octet-stream";
      const headers = { "Content-Type": ct, "Cache-Control": "no-cache" };
      if (pathname === "/sw.js") headers["Service-Worker-Allowed"] = "/";
      res.writeHead(200, headers);
      fs.createReadStream(filePath).pipe(res);
    });
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({ server, port: addr.port, origin: `http://127.0.0.1:${addr.port}` });
    });
  });
}

async function httpGet(url) {
  const resp = await fetch(url);
  const buf = Buffer.from(await resp.arrayBuffer());
  return {
    status: resp.status,
    contentType: resp.headers.get("content-type") || "",
    bytes: buf.length,
    buf,
  };
}

class CdpClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.ready = new Promise((resolve, reject) => {
      this.ws.addEventListener("open", resolve);
      this.ws.addEventListener("error", reject);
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
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expression) {
    const res = await this.send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.text || JSON.stringify(res.exceptionDetails));
    }
    return res.result ? res.result.value : undefined;
  }
  close() {
    try { this.ws.close(); } catch (_) {}
  }
}

async function launchChrome(port) {
  const bin = findBrowser();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "csg-pwa-chrome-"));
  const proc = spawn(
    bin,
    [
      "--headless=new",
      "--no-sandbox",
      "--disable-gpu",
      "--disable-dev-shm-usage",
      "--window-size=1829,983",
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${userDataDir}`,
      "about:blank",
    ],
    { stdio: ["ignore", "pipe", "pipe"] }
  );
  const deadline = Date.now() + 15000;
  let targets = null;
  while (Date.now() < deadline) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/json/list`);
      if (r.ok) {
        const list = await r.json();
        const page = list.find((t) => t.type === "page" && t.webSocketDebuggerUrl);
        if (page) {
          targets = page;
          break;
        }
      }
    } catch (_) {}
    await new Promise((r) => setTimeout(r, 150));
  }
  if (!targets) {
    proc.kill("SIGKILL");
    throw new Error("Timed out waiting for headless Chrome CDP");
  }
  return {
    proc,
    wsUrl: targets.webSocketDebuggerUrl,
    cleanup: () => {
      try { proc.kill("SIGKILL"); } catch (_) {}
      fs.rmSync(userDataDir, { recursive: true, force: true });
    },
  };
}

function assert(cond, msg) {
  if (!cond) throw new Error(`ASSERT FAIL: ${msg}`);
}

async function main() {
  const { root, cleanup: cleanupRoot } = buildServeRoot();
  const { server, origin } = await startStaticServer(root);
  const cdpPort = 9222 + Math.floor(Math.random() * 500);
  let chrome = null;
  let cdp = null;

  try {
    /* 1. HTTP verification of manifest.webmanifest */
    const manResp = await httpGet(`${origin}/manifest.webmanifest`);
    assert(manResp.status === 200, `manifest status ${manResp.status}`);
    assert(manResp.contentType.includes("json"), `manifest content-type ${manResp.contentType}`);
    const manifest = JSON.parse(manResp.buf.toString("utf8"));
    for (const k of ["name", "short_name", "start_url", "display", "theme_color", "background_color", "orientation", "icons"]) {
      assert(manifest[k] !== undefined && manifest[k] !== "", `manifest missing ${k}`);
    }
    assert(manifest.display === "standalone", `display=${manifest.display}`);
    const has192 = manifest.icons.some((i) => i.sizes === "192x192");
    const has512 = manifest.icons.some((i) => i.sizes === "512x512");
    const hasMaskable = manifest.icons.some((i) => String(i.purpose || "").includes("maskable"));
    assert(has192 && has512 && hasMaskable, "manifest must have 192, 512, and maskable icons");

    /* 2. HTTP verification of every icon URL + favicon + apple-touch-icon + install glyph + sw.js */
    const iconUrls = [
      ...manifest.icons.map((i) => ({ url: i.src, expectType: i.type })),
      { url: "/favicon.ico", expectType: "image/x-icon" },
      { url: "/apple-touch-icon.png", expectType: "image/png" },
      { url: "/pwa/icons/favicon-32x32.png", expectType: "image/png" },
      { url: "/pwa/icons/install-glyph.svg", expectType: "image/svg+xml" },
    ];
    const iconResults = [];
    for (const item of iconUrls) {
      const r = await httpGet(`${origin}${item.url}`);
      assert(r.status === 200, `icon ${item.url} status=${r.status}`);
      assert(r.contentType.startsWith(item.expectType), `icon ${item.url} type=${r.contentType}`);
      assert(r.bytes > 100, `icon ${item.url} too small (${r.bytes}B)`);
      if (item.expectType === "image/png") {
        assert(r.buf.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47])), `${item.url} not valid PNG`);
      }
      iconResults.push({ url: item.url, status: r.status, contentType: r.contentType, bytes: r.bytes });
    }

    const swResp = await httpGet(`${origin}/sw.js`);
    assert(swResp.status === 200 && swResp.contentType.includes("javascript"), `sw.js status=${swResp.status}`);

    /* 3. Headless Chrome CDP: SW registration, cache population, offline boot with WASM, install button click */
    chrome = await launchChrome(cdpPort);
    cdp = new CdpClient(chrome.wsUrl);
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Network.enable");
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: 1829,
      height: 983,
      deviceScaleFactor: 1,
      mobile: false,
    });

    await cdp.send("Page.navigate", { url: `${origin}/` });
    await new Promise((r) => setTimeout(r, 1500));

    const swInfo = await cdp.eval(`(async () => {
      const manifestHref = document.querySelector('link[rel="manifest"]')?.getAttribute('href') || null;
      await navigator.serviceWorker.ready;
      const regs = await navigator.serviceWorker.getRegistrations();
      const cacheNames = await caches.keys();
      const cache = cacheNames.length ? await caches.open(cacheNames[0]) : null;
      const cachedKeys = cache ? (await cache.keys()).map((r) => new URL(r.url).pathname) : [];
      return {
        manifestHref,
        regCount: regs.length,
        activeState: regs[0]?.active?.state || null,
        hasController: Boolean(navigator.serviceWorker.controller),
        cacheNames,
        cachedCount: cachedKeys.length,
        hasWasmCached: cachedKeys.includes('/cantseegravity.wasm'),
        hasManifestCached: cachedKeys.includes('/manifest.webmanifest'),
        hasIcon192Cached: cachedKeys.includes('/pwa/icons/icon-192x192.png'),
        hasHtmlCached: cachedKeys.some((k) => k === '/' || k === '/index.html' || k.endsWith('.html')),
      };
    })()`);

    assert(swInfo.manifestHref === "/manifest.webmanifest", `manifest link=${swInfo.manifestHref}`);
    assert(swInfo.regCount === 1, `SW registrations=${swInfo.regCount}`);
    assert(swInfo.cacheNames.includes("csg-pwa-v6"), `expected csg-pwa-v6 cache, got ${JSON.stringify(swInfo.cacheNames)}`);
    assert(swInfo.hasWasmCached && swInfo.hasManifestCached && swInfo.hasIcon192Cached, `precache missing immutable assets: ${JSON.stringify(swInfo)}`);
    assert(!swInfo.hasHtmlCached, `zero-leak SSR violation: HTML navigation was cached: ${JSON.stringify(swInfo)}`);

    /* 3b. Prove network-first for mutable /shell_hydrate.js (never serves stale cached copy when online) */
    const hydratePath = path.join(root, "shell_hydrate.js");
    const origHydrate = fs.readFileSync(hydratePath, "utf8");
    const marker = "\n/* csg-sw-fresh-marker-v4 */\n";
    fs.writeFileSync(hydratePath, origHydrate + marker, "utf8");
    const freshHydrate = await cdp.eval(`(async () => {
      const r = await fetch('/shell_hydrate.js');
      const txt = await r.text();
      return { status: r.status, hasFreshMarker: txt.includes('csg-sw-fresh-marker-v4'), len: txt.length };
    })()`);
    fs.writeFileSync(hydratePath, origHydrate, "utf8");
    assert(freshHydrate.status === 200 && freshHydrate.hasFreshMarker, `SW served stale /shell_hydrate.js: ${JSON.stringify(freshHydrate)}`);

    /* 4. Prove immutable WASM serves from SW cache even offline (without caching HTML navigations) */
    await cdp.send("Network.emulateNetworkConditions", {
      offline: true,
      latency: 0,
      downloadThroughput: 0,
      uploadThroughput: 0,
    });

    const offlineBoot = await cdp.eval(`(async () => {
      const title = document.title;
      const hasController = Boolean(navigator.serviceWorker.controller);
      const wasmResp = await fetch('/cantseegravity.wasm');
      const wasmBuf = new Uint8Array(await wasmResp.arrayBuffer());
      const magic = Array.from(wasmBuf.slice(0, 4));
      return {
        title,
        hasController,
        wasmStatus: wasmResp.status,
        wasmBytes: wasmBuf.length,
        wasmMagicValid: magic[0] === 0 && magic[1] === 97 && magic[2] === 115 && magic[3] === 109,
      };
    })()`);

    assert(offlineBoot.hasController, "page must be controlled by SW");
    assert(offlineBoot.wasmStatus === 200 && offlineBoot.wasmMagicValid, `offline WASM cache fetch failed: ${JSON.stringify(offlineBoot)}`);

    await cdp.send("Network.emulateNetworkConditions", {
      offline: false,
      latency: 0,
      downloadThroughput: -1,
      uploadThroughput: -1,
    });

    /* 5. Geometry + real CDP click on install button (both unavailable fallback & beforeinstallprompt prompt path) */
    const geom = await cdp.eval(`(() => {
      const btn = document.querySelector('[data-testid="window-control-install"]');
      const min = document.querySelector('[data-testid="window-control-minimize"]');
      if (!btn || !min) return null;
      const br = btn.getBoundingClientRect();
      const mr = min.getBoundingClientRect();
      const cs = getComputedStyle(btn);
      return {
        btn: { x: Math.round(br.x), y: Math.round(br.y), w: Math.round(br.width), h: Math.round(br.height), right: Math.round(br.right) },
        min: { x: Math.round(mr.x), y: Math.round(mr.y), w: Math.round(mr.width), h: Math.round(mr.height) },
        borderRadius: cs.borderRadius,
        cx: Math.round(br.x + br.width / 2),
        cy: Math.round(br.y + br.height / 2),
      };
    })()`);

    assert(geom !== null, "install button missing");
    assert(geom.btn.w === 24 && geom.btn.h === 24, `install button size=${geom.btn.w}x${geom.btn.h} (expected 24x24)`);
    if (geom.min.w > 0) {
      assert(geom.btn.w <= geom.min.w, `install button wider than window control (${geom.btn.w} > ${geom.min.w})`);
      assert(geom.btn.right < geom.min.x, `install button overlaps minimize (${geom.btn.right} >= ${geom.min.x})`);
    }

    /* Real CDP click #1: clicking #csg-pwa-install-btn opens #csg-install-modal (or directly invokes CSGPwa) */
    await cdp.send("Page.bringToFront");
    const hadNativePrompt = await cdp.eval(`window.CSGPwa.canInstall()`);
    await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: geom.cx, y: geom.cy });
    await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: geom.cx, y: geom.cy, button: "left", buttons: 1, clickCount: 1 });
    await new Promise((r) => setTimeout(r, 40));
    await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: geom.cx, y: geom.cy, button: "left", buttons: 0, clickCount: 1 });
    await new Promise((r) => setTimeout(r, 200));

    const clickNoPrompt = await cdp.eval(`({
      hadNativePrompt: ${JSON.stringify(hadNativePrompt)},
      modalOpened: Boolean(document.getElementById("csg-install-modal")),
      last: window.CSGPwa ? window.CSGPwa.getLastResult() : "NO_CSGPWA",
    })`);
    assert(
      clickNoPrompt.modalOpened ||
        (clickNoPrompt.last &&
          ((clickNoPrompt.last.prompted === true && clickNoPrompt.last.outcome === "prompted") ||
            (clickNoPrompt.last.prompted === false && clickNoPrompt.last.outcome === "unavailable"))),
      `unexpected click #1 result: ${JSON.stringify(clickNoPrompt)} geom=${JSON.stringify(geom)}`
    );

    /* Real CDP click #2: capture beforeinstallprompt -> click triggers prompt() cleanly without throwing */
    await cdp.eval(`(() => {
      window.__csgPromptSpy = { called: 0 };
      const ev = new Event('beforeinstallprompt', { cancelable: true });
      ev.prompt = async () => { window.__csgPromptSpy.called += 1; };
      ev.userChoice = Promise.resolve({ outcome: 'accepted', platform: 'web' });
      window.dispatchEvent(ev);
    })()`);
    const targetPos = (await cdp.eval(`(() => {
      const m = document.getElementById("csg-install-modal");
      const b = m ? m.querySelector('[data-install-pwa="1"]') : document.querySelector('[data-testid="window-control-install"]');
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return { cx: Math.round(r.x + r.width / 2), cy: Math.round(r.y + r.height / 2) };
    })()`)) || { cx: geom.cx, cy: geom.cy };
    await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: targetPos.cx, y: targetPos.cy });
    await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: targetPos.cx, y: targetPos.cy, button: "left", buttons: 1, clickCount: 1 });
    await new Promise((r) => setTimeout(r, 40));
    await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: targetPos.cx, y: targetPos.cy, button: "left", buttons: 0, clickCount: 1 });
    await new Promise((r) => setTimeout(r, 150));
    const clickWithPrompt = await cdp.eval(`({
      promptCalls: window.__csgPromptSpy.called,
      lastResult: window.CSGPwa.getLastResult(),
      installed: window.CSGPwa.isInstalled(),
      btnInstalledAttr: document.querySelector('[data-testid="window-control-install"]')?.dataset?.pwaInstalled,
    })`);
    assert(clickWithPrompt.promptCalls === 1, `prompt path failed: ${JSON.stringify(clickWithPrompt)}`);

    console.log(JSON.stringify({
      status: "PASS",
      mode: USE_DIST_DIRECT ? "dist/web" : "staged-overlay",
      origin,
      manifest: {
        status: manResp.status,
        contentType: manResp.contentType,
        name: manifest.name,
        short_name: manifest.short_name,
        display: manifest.display,
        orientation: manifest.orientation,
        theme_color: manifest.theme_color,
        background_color: manifest.background_color,
        iconCount: manifest.icons.length,
      },
      icons: iconResults,
      serviceWorker: swInfo,
      freshHydrate,
      offlineBoot,
      installButton: {
        geom,
        clickNoPrompt,
        clickWithPrompt,
      },
    }, null, 2));
  } finally {
    if (cdp) cdp.close();
    if (chrome) chrome.cleanup();
    server.closeAllConnections?.();
    server.close();
    cleanupRoot();
  }
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
