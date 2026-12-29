#!/usr/bin/env node
/*
 * End-to-end Darkmatter PWA zero-leak verification script (web/ui/pwa/test_pwa.mjs).
 * Zero npm dependencies; pure Node.js + Chrome CDP over WebSocket.
 *
 * Usage:
 *   node web/ui/pwa/test_pwa.mjs           (overlays web/ui/pwa onto temp copy of dist/web)
 *   node web/ui/pwa/test_pwa.mjs --dist    (serves dist/web directly as shipped)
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

const EXPECTED_MANIFEST = {
  name: "Darkmatter",
  short_name: "Darkmatter",
  theme_color: "#05000a",
  background_color: "#05000a",
  start_url: "/",
  display: "standalone",
  orientation: "any",
};

const EXPECTED_PRECACHE_URLS = [
  "/cantseegravity.wasm",
  "/manifest.webmanifest",
  "/favicon.ico",
  "/apple-touch-icon.png",
  "/pwa/icons/icon-192x192.png",
  "/pwa/icons/icon-512x512.png",
  "/pwa/icons/icon-maskable-192x192.png",
  "/pwa/icons/icon-maskable-512x512.png",
  "/pwa/icons/favicon-32x32.png",
  "/pwa/icons/install-glyph.svg",
];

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

function findPlaywrightChromiumPaths() {
  const homes = [process.env.HOME, os.homedir(), "/home/user", "/home/dev"].filter(Boolean);
  const out = [];
  for (const h of new Set(homes)) {
    const cacheDir = path.join(h, ".cache", "ms-playwright");
    if (!fs.existsSync(cacheDir)) continue;
    let entries = [];
    try {
      entries = fs.readdirSync(cacheDir);
    } catch (_) {
      continue;
    }
    const chromiumDirs = entries
      .filter((name) => name.startsWith("chromium-"))
      .sort()
      .reverse();
    for (const d of chromiumDirs) {
      out.push(path.join(cacheDir, d, "chrome-linux64", "chrome"));
      out.push(path.join(cacheDir, d, "chrome-linux", "chrome"));
    }
  }
  return out;
}

function findBrowser() {
  const candidates = [
    process.env.CHROME_BIN,
    "/usr/bin/google-chrome-stable",
    "/usr/bin/google-chrome",
    ...findPlaywrightChromiumPaths(),
    "/home/dev/.cache/ms-playwright/chromium-1243/chrome-linux64/chrome",
    "/usr/local/bin/brave-browser",
    "/usr/bin/brave-browser",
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
    cleanup: () => fs.rmSync(tmpDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }),
  };
}

function startStaticServer(rootDir) {
  const state = {
    mutableVersion: 1,
    rootHits: 0,
    apiHits: 0,
    forceOffline: false,
  };
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      if (state.forceOffline) {
        req.socket.destroy();
        return;
      }
      const reqUrl = new URL(req.url || "/", "http://127.0.0.1");
      let pathname = decodeURIComponent(reqUrl.pathname);

      if (pathname === "/__pwa_mutable_probe.js") {
        res.writeHead(200, {
          "Content-Type": "application/javascript; charset=utf-8",
          "Cache-Control": "no-cache",
        });
        res.end(`/* csg-sw-mutable-v${state.mutableVersion} */\n`);
        return;
      }
      if (pathname === "/__pwa_offline_only.js") {
        res.writeHead(200, {
          "Content-Type": "application/javascript; charset=utf-8",
          "Cache-Control": "no-store",
        });
        res.end("/* should-never-be-cached */\n");
        return;
      }
      if (pathname === "/api/pwa-zero-leak-probe") {
        state.apiHits += 1;
        res.writeHead(200, {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "no-store",
        });
        res.end(JSON.stringify({ ok: true, hit: state.apiHits }));
        return;
      }

      if (pathname === "/") {
        state.rootHits += 1;
        pathname = "/index.html";
      }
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
      resolve({ server, port: addr.port, origin: `http://127.0.0.1:${addr.port}`, state });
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
    this.exceptions = [];
    this.ready = new Promise((resolve, reject) => {
      this.ws.addEventListener("open", resolve);
      this.ws.addEventListener("error", reject);
    });
    this.ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.method === "Runtime.exceptionThrown") {
        this.exceptions.push(msg.params?.exceptionDetails?.text || "Runtime.exceptionThrown");
      }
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
    try { proc.kill("SIGKILL"); } catch (_) {}
    fs.rmSync(userDataDir, { recursive: true, force: true });
    throw new Error("Timed out waiting for headless Chrome CDP");
  }
  return {
    bin,
    proc,
    userDataDir,
    wsUrl: targets.webSocketDebuggerUrl,
    cleanup: async () => {
      try {
        if (proc.exitCode === null) {
          const exited = new Promise((resolve) => proc.once("exit", resolve));
          proc.kill("SIGKILL");
          await Promise.race([exited, new Promise((r) => setTimeout(r, 1500))]);
        }
      } catch (_) {}
      try {
        fs.rmSync(userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
      } catch (_) {}
    },
  };
}

function assert(cond, msg) {
  if (!cond) throw new Error(`ASSERT FAIL: ${msg}`);
}

async function cdpClick(cdp, cx, cy) {
  await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: cx, y: cy });
  await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: cx, y: cy, button: "left", buttons: 1, clickCount: 1 });
  await new Promise((r) => setTimeout(r, 40));
  await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: cx, y: cy, button: "left", buttons: 0, clickCount: 1 });
}

async function main() {
  const { root, cleanup: cleanupRoot } = buildServeRoot();
  const { server, origin, state } = await startStaticServer(root);
  const cdpPort = 9222 + Math.floor(Math.random() * 500);
  let chrome = null;
  let cdp = null;

  try {
    /* 1. HTTP verification of manifest.webmanifest against shipped Darkmatter contract */
    const manResp = await httpGet(`${origin}/manifest.webmanifest`);
    assert(manResp.status === 200, `manifest status ${manResp.status}`);
    assert(manResp.contentType.includes("json"), `manifest content-type ${manResp.contentType}`);
    const manifest = JSON.parse(manResp.buf.toString("utf8"));
    for (const [k, expected] of Object.entries(EXPECTED_MANIFEST)) {
      assert(manifest[k] === expected, `manifest.${k}=${JSON.stringify(manifest[k])} (expected ${JSON.stringify(expected)})`);
    }
    assert(Array.isArray(manifest.icons) && manifest.icons.length === 4, `manifest icons length=${manifest.icons?.length}`);
    const has192 = manifest.icons.some((i) => i.sizes === "192x192" && i.purpose === "any");
    const has512 = manifest.icons.some((i) => i.sizes === "512x512" && i.purpose === "any");
    const hasMaskable192 = manifest.icons.some((i) => i.sizes === "192x192" && String(i.purpose || "").includes("maskable"));
    const hasMaskable512 = manifest.icons.some((i) => i.sizes === "512x512" && String(i.purpose || "").includes("maskable"));
    assert(has192 && has512 && hasMaskable192 && hasMaskable512, "manifest must have 192/512 any and maskable icons");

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
    const swSource = swResp.buf.toString("utf8");
    const cacheMatch = swSource.match(/const CSG_CACHE_NAME = "(csg-pwa-[^"]+)";/);
    assert(cacheMatch !== null, "sw.js missing CSG_CACHE_NAME declaration");
    const declaredCacheName = cacheMatch[1];
    if (USE_DIST_DIRECT) {
      /* scripts/emit_dist_manifest.mjs stamps csg-pwa-<sha12> onto dist/web/sw.js. */
      assert(
        declaredCacheName === "csg-pwa-v8" || /^csg-pwa-[0-9a-f]{12}$/.test(declaredCacheName),
        `unexpected dist CSG_CACHE_NAME=${declaredCacheName}`
      );
    } else {
      assert(declaredCacheName === "csg-pwa-v8", `expected csg-pwa-v8 in web/ui/pwa/sw.js, got ${declaredCacheName}`);
    }

    /* 3. Headless Chrome CDP: SW registration, cache population, zero-leak checks, offline fallback, install flow */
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

    /* Record real browser beforeinstallprompt without opening a native OS dialog that steals CDP mouse input. */
    await cdp.send("Page.addScriptToEvaluateOnNewDocument", {
      source: `
        window.__nativeBeforeInstallPromptFired = false;
        window.addEventListener("beforeinstallprompt", function (ev) {
          if (ev.isTrusted) {
            window.__nativeBeforeInstallPromptFired = true;
            ev.preventDefault();
            ev.stopImmediatePropagation();
          }
        }, true);
      `,
    });

    await cdp.send("Page.navigate", { url: `${origin}/` });
    await new Promise((r) => setTimeout(r, 1500));

    const headInfo = await cdp.eval(`(() => ({
      title: document.title,
      manifestHref: document.querySelector('link[rel="manifest"]')?.getAttribute('href') || null,
      themeColor: document.querySelector('meta[name="theme-color"]')?.getAttribute('content') || null,
      appleTitle: document.querySelector('meta[name="apple-mobile-web-app-title"]')?.getAttribute('content') || null,
      hasCSGPwa: Boolean(
        window.CSGPwa &&
        (typeof window.CSGPwa.canPrompt === "function" || typeof window.CSGPwa.canInstall === "function") &&
        typeof window.CSGPwa.promptInstall === "function" &&
        (typeof window.CSGPwa.isStandalone === "function" || typeof window.CSGPwa.isInstalled === "function") &&
        typeof window.CSGPwa.getRegistration === "function"
      ),
      hasCanonicalCanPrompt: Boolean(window.CSGPwa && typeof window.CSGPwa.canPrompt === "function"),
      overwrittenByRuntime: Boolean(window.CSGPwa && window.CSGPwa._initialized === true),
    }))()`);
    assert(headInfo.title === "Darkmatter", `document.title=${headInfo.title}`);
    assert(headInfo.manifestHref === "/manifest.webmanifest", `manifest link=${headInfo.manifestHref}`);
    assert(headInfo.themeColor === "#05000a", `theme-color=${headInfo.themeColor}`);
    assert(headInfo.appleTitle === "Darkmatter", `apple-mobile-web-app-title=${headInfo.appleTitle}`);
    assert(headInfo.hasCSGPwa, "window.CSGPwa API missing");

    /* Verify single SW registration and immutable precache contents */
    const swInfo = await cdp.eval(`(async () => {
      await navigator.serviceWorker.ready;
      const regs = await navigator.serviceWorker.getRegistrations();
      const cacheNames = await caches.keys();
      const activeCacheName = cacheNames.includes(${JSON.stringify(declaredCacheName)})
        ? ${JSON.stringify(declaredCacheName)}
        : (cacheNames[0] || null);
      const cache = activeCacheName ? await caches.open(activeCacheName) : null;
      const cachedKeys = cache ? (await cache.keys()).map((r) => new URL(r.url).pathname) : [];
      return {
        regCount: regs.length,
        activeState: regs[0]?.active?.state || null,
        hasController: Boolean(navigator.serviceWorker.controller),
        cacheNames,
        activeCacheName,
        cachedCount: cachedKeys.length,
        cachedKeys,
        hasHtmlCached: cachedKeys.some((k) => k === "/" || k === "/index.html" || k.endsWith(".html") || k.startsWith("/c/")),
        hasApiCached: cachedKeys.some((k) => k.startsWith("/api/") || k.startsWith("/_ssr") || k.startsWith("/v1/") || k.startsWith("/sandbox/")),
      };
    })()`);

    assert(swInfo.regCount === 1, `SW registrations=${swInfo.regCount} (expected 1)`);
    assert(swInfo.activeState === "activated", `SW activeState=${swInfo.activeState}`);
    assert(swInfo.hasController, "page must be controlled by SW");
    assert(swInfo.cacheNames.includes(declaredCacheName), `expected cache ${declaredCacheName}, got ${JSON.stringify(swInfo.cacheNames)}`);
    for (const expectedUrl of EXPECTED_PRECACHE_URLS) {
      assert(swInfo.cachedKeys.includes(expectedUrl), `precache missing ${expectedUrl}`);
    }
    assert(!swInfo.hasHtmlCached, `zero-leak SSR violation: HTML cached: ${JSON.stringify(swInfo.cachedKeys)}`);
    assert(!swInfo.hasApiCached, `zero-leak SSR violation: API cached: ${JSON.stringify(swInfo.cachedKeys)}`);

    /* 3b. Prove network-only / (hits server, zero HTML cached) and /api/* (zero API cached) */
    const rootHitsBefore = state.rootHits;
    const apiHitsBefore = state.apiHits;
    const zeroLeakProbe = await cdp.eval(`(async () => {
      const rootResp = await fetch('/');
      const rootText = await rootResp.text();
      const apiResp = await fetch('/api/pwa-zero-leak-probe');
      const apiJson = await apiResp.json();
      const cache = await caches.open(${JSON.stringify(declaredCacheName)});
      const keys = (await cache.keys()).map((r) => new URL(r.url).pathname);
      return {
        rootStatus: rootResp.status,
        rootIsHtml: rootText.toLowerCase().includes('<!doctype html'),
        apiStatus: apiResp.status,
        apiOk: Boolean(apiJson.ok),
        rootCached: keys.includes('/') || keys.includes('/index.html'),
        apiCached: keys.some((k) => k.startsWith('/api/')),
      };
    })()`);
    assert(zeroLeakProbe.rootStatus === 200 && zeroLeakProbe.rootIsHtml, `root probe failed: ${JSON.stringify(zeroLeakProbe)}`);
    assert(state.rootHits > rootHitsBefore, "fetch('/') did not hit network");
    assert(!zeroLeakProbe.rootCached, "fetch('/') must never populate CacheStorage");
    assert(zeroLeakProbe.apiStatus === 200 && zeroLeakProbe.apiOk, `api probe failed: ${JSON.stringify(zeroLeakProbe)}`);
    assert(state.apiHits > apiHitsBefore, "fetch('/api/pwa-zero-leak-probe') did not hit network");
    assert(!zeroLeakProbe.apiCached, "fetch('/api/...') must never populate CacheStorage");

    /* 3c. Prove network-first for mutable .js routes without modifying dist/web on disk */
    const mutableV1 = await cdp.eval(`(async () => {
      const r = await fetch('/__pwa_mutable_probe.js');
      return { status: r.status, text: await r.text() };
    })()`);
    state.mutableVersion = 2;
    const mutableV2 = await cdp.eval(`(async () => {
      const r = await fetch('/__pwa_mutable_probe.js');
      return { status: r.status, text: await r.text() };
    })()`);
    assert(mutableV1.status === 200 && mutableV1.text.includes("csg-sw-mutable-v1"), `mutable v1 failed: ${JSON.stringify(mutableV1)}`);
    assert(mutableV2.status === 200 && mutableV2.text.includes("csg-sw-mutable-v2"), `SW served stale mutable asset: ${JSON.stringify(mutableV2)}`);

    /* 4. Offline checks: immutable precache hit + 503 offline fallback for uncached mutable assets */
    state.forceOffline = true;
    await cdp.send("Network.emulateNetworkConditions", {
      offline: true,
      latency: 0,
      downloadThroughput: 0,
      uploadThroughput: 0,
    });

    const offlineProbe = await cdp.eval(`(async () => {
      const wasmResp = await fetch('/cantseegravity.wasm');
      const wasmBuf = new Uint8Array(await wasmResp.arrayBuffer());
      const wasmMagic = Array.from(wasmBuf.slice(0, 4));

      const iconResp = await fetch('/pwa/icons/icon-192x192.png');
      const iconBuf = new Uint8Array(await iconResp.arrayBuffer());
      const iconMagic = Array.from(iconBuf.slice(0, 4));

      const missingMutable = await fetch('/__pwa_offline_only.js');
      const missingText = await missingMutable.text();

      return {
        hasController: Boolean(navigator.serviceWorker.controller),
        wasmStatus: wasmResp.status,
        wasmBytes: wasmBuf.length,
        wasmMagicValid: wasmMagic[0] === 0 && wasmMagic[1] === 97 && wasmMagic[2] === 115 && wasmMagic[3] === 109,
        iconStatus: iconResp.status,
        iconBytes: iconBuf.length,
        iconMagicValid: iconMagic[0] === 0x89 && iconMagic[1] === 0x50 && iconMagic[2] === 0x4e && iconMagic[3] === 0x47,
        mutableOfflineStatus: missingMutable.status,
        mutableOfflineTextLen: missingText.length,
      };
    })()`);

    assert(offlineProbe.hasController, "page must remain controlled by SW offline");
    assert(offlineProbe.wasmStatus === 200 && offlineProbe.wasmMagicValid, `offline WASM precache hit failed: ${JSON.stringify(offlineProbe)}`);
    assert(offlineProbe.iconStatus === 200 && offlineProbe.iconMagicValid, `offline icon precache hit failed: ${JSON.stringify(offlineProbe)}`);
    assert(offlineProbe.mutableOfflineStatus === 503, `expected 503 offline fallback for uncached mutable asset, got ${JSON.stringify(offlineProbe)}`);

    state.forceOffline = false;
    await cdp.send("Network.emulateNetworkConditions", {
      offline: false,
      latency: 0,
      downloadThroughput: -1,
      uploadThroughput: -1,
    });

    /* 5. Real CDP install flow: open modal via #tabstrip-downloads-btn (or #csg-pwa-install-btn), fallback hint, and beforeinstallprompt spy */
    await cdp.send("Page.bringToFront");
    const entryBtn = await cdp.eval(`(() => {
      const legacy = document.querySelector('#csg-pwa-install-btn, [data-testid="window-control-install"]');
      const dl = document.querySelector('#tabstrip-downloads-btn, [data-testid="tabstrip-downloads-button"]');
      const el = legacy || dl;
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return {
        id: el.id || el.getAttribute('data-testid'),
        isLegacy: Boolean(legacy),
        cx: Math.round(r.x + r.width / 2),
        cy: Math.round(r.y + r.height / 2),
        w: Math.round(r.width),
        h: Math.round(r.height),
      };
    })()`);
    assert(entryBtn !== null && entryBtn.w > 0 && entryBtn.h > 0, `install/downloads button missing: ${JSON.stringify(entryBtn)}`);

    await cdpClick(cdp, entryBtn.cx, entryBtn.cy);
    await new Promise((r) => setTimeout(r, 150));

    let openedFromMenu = false;
    if (!entryBtn.isLegacy) {
      const menuItemPos = await cdp.eval(`(() => {
        const items = Array.from(document.querySelectorAll('button, [role="menuitem"]'));
        const item = items.find((el) => (el.textContent || "").includes("Install Web App (PWA)"));
        if (!item) return null;
        const r = item.getBoundingClientRect();
        return { cx: Math.round(r.x + r.width / 2), cy: Math.round(r.y + r.height / 2) };
      })()`);
      assert(menuItemPos !== null, "Install Web App (PWA) item missing in #tabstrip-downloads-btn popover");
      await cdpClick(cdp, menuItemPos.cx, menuItemPos.cy);
      await new Promise((r) => setTimeout(r, 150));
      openedFromMenu = true;
    }

    const modalState = await cdp.eval(`(() => {
      const m = document.getElementById("csg-install-modal");
      const btn = m?.querySelector('[data-install-pwa="1"]');
      const hint = m?.querySelector('[data-install-pwa-hint="1"]');
      if (!m || !btn) return null;
      const r = btn.getBoundingClientRect();
      return {
        heading: m.querySelector("h2")?.textContent?.trim() || "",
        cx: Math.round(r.x + r.width / 2),
        cy: Math.round(r.y + r.height / 2),
        hintVisibleBefore: hint ? getComputedStyle(hint).display !== "none" : false,
      };
    })()`);
    assert(modalState !== null && modalState.heading === "Install Darkmatter", `install modal invalid: ${JSON.stringify(modalState)}`);

    /* Click Install PWA without beforeinstallprompt -> fallback guidance visible */
    await cdpClick(cdp, modalState.cx, modalState.cy);
    await new Promise((r) => setTimeout(r, 150));
    const fallbackState = await cdp.eval(`(() => {
      const m = document.getElementById("csg-install-modal");
      const hint = m?.querySelector('[data-install-pwa-hint="1"]');
      const canP = typeof window.CSGPwa.canPrompt === "function"
        ? window.CSGPwa.canPrompt()
        : window.CSGPwa.canInstall();
      return {
        nativeBeforeInstallPromptFired: Boolean(window.__nativeBeforeInstallPromptFired),
        canPrompt: canP,
        hintVisibleAfter: hint ? getComputedStyle(hint).display !== "none" : false,
      };
    })()`);
    assert(
      !fallbackState.canPrompt && fallbackState.hintVisibleAfter,
      `fallback guidance failed: ${JSON.stringify(fallbackState)}`
    );

    /* Dispatch synthetic beforeinstallprompt -> window.CSGPwa marks installable -> click triggers prompt() */
    const beforePromptState = await cdp.eval(`(() => {
      window.__csgPromptSpy = { called: 0 };
      const ev = new Event("beforeinstallprompt", { cancelable: true });
      ev.prompt = async () => { window.__csgPromptSpy.called += 1; };
      ev.userChoice = Promise.resolve({ outcome: "accepted", platform: "web" });
      window.dispatchEvent(ev);
      const modalBtn = document.querySelector('#csg-install-modal [data-install-pwa="1"]');
      const dlBtn = document.querySelector('#tabstrip-downloads-btn, #csg-pwa-install-btn');
      const canP = typeof window.CSGPwa.canPrompt === "function"
        ? window.CSGPwa.canPrompt()
        : window.CSGPwa.canInstall();
      return {
        canPrompt: canP,
        modalBtnInstallable: modalBtn?.getAttribute("data-pwa-installable") || null,
        entryBtnInstallable: dlBtn?.getAttribute("data-pwa-installable") || null,
      };
    })()`);
    assert(beforePromptState.canPrompt, "window.CSGPwa promptable flag must be true after beforeinstallprompt");
    assert(beforePromptState.modalBtnInstallable === "1", `modal install button missing data-pwa-installable=1: ${JSON.stringify(beforePromptState)}`);

    const click2Pos = await cdp.eval(`(() => {
      const m = document.getElementById("csg-install-modal");
      const b = m?.querySelector('[data-install-pwa="1"]');
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return { cx: Math.round(r.x + r.width / 2), cy: Math.round(r.y + r.height / 2) };
    })()`);
    assert(click2Pos !== null, "Install PWA button missing before click #2");
    await cdpClick(cdp, click2Pos.cx, click2Pos.cy);
    await new Promise((r) => setTimeout(r, 200));

    const afterPromptState = await cdp.eval(`(() => {
      const canP = typeof window.CSGPwa.canPrompt === "function"
        ? window.CSGPwa.canPrompt()
        : window.CSGPwa.canInstall();
      return {
        promptCalls: window.__csgPromptSpy.called,
        canPromptAfter: canP,
        modalStillOpen: Boolean(document.getElementById("csg-install-modal")),
      };
    })()`);
    assert(afterPromptState.promptCalls === 1, `beforeinstallprompt prompt() failed: ${JSON.stringify(afterPromptState)}`);
    assert(!afterPromptState.canPromptAfter, "deferred prompt must be consumed after promptInstall()");
    assert(!afterPromptState.modalStillOpen, "install modal should close after accepted prompt");

    assert(cdp.exceptions.length === 0, `unexpected browser exceptions: ${JSON.stringify(cdp.exceptions)}`);

    console.log(JSON.stringify({
      status: "PASS",
      mode: USE_DIST_DIRECT ? "dist/web" : "staged-overlay",
      browser: chrome.bin,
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
      headInfo,
      icons: iconResults,
      serviceWorker: {
        declaredCacheName,
        regCount: swInfo.regCount,
        activeState: swInfo.activeState,
        hasController: swInfo.hasController,
        cacheNames: swInfo.cacheNames,
        cachedCount: swInfo.cachedCount,
        hasHtmlCached: swInfo.hasHtmlCached,
        hasApiCached: swInfo.hasApiCached,
      },
      zeroLeakProbe,
      mutableProbe: {
        v1Status: mutableV1.status,
        v2Status: mutableV2.status,
        v2Fresh: mutableV2.text.includes("csg-sw-mutable-v2"),
      },
      offlineProbe,
      installFlow: {
        entryBtn,
        openedFromMenu,
        fallbackState,
        beforePromptState,
        afterPromptState,
      },
      exceptions: cdp.exceptions.length,
    }, null, 2));
  } finally {
    if (cdp) cdp.close();
    if (chrome) await chrome.cleanup();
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
