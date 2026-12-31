#!/usr/bin/env node
/*
 * Pure Node.js + headless Chrome CDP layout, overflow, interaction,
 * and visual screenshot test for desktop, tablet, and mobile viewports.
 * Zero npm dependencies.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const useDistFlag = args.includes("--dist");
const outDirIdx = args.indexOf("--out-dir");
const OUT_DIR = outDirIdx >= 0 && args[outDirIdx + 1]
  ? path.resolve(args[outDirIdx + 1])
  : "/home/user/.gemini/antigravity/brain/700e0b21-3a73-45f2-af83-05d466b11d1e";

const DIST_ROOT = path.join(REPO_ROOT, "dist/web");
const SHELL_ROOT = path.join(REPO_ROOT, "web/ui/shell");
const UI_ROOT = path.join(REPO_ROOT, "web/ui");
const PREFER_DIST = useDistFlag || fs.existsSync(path.join(DIST_ROOT, "ui/mobile/responsive_mobile.js"));

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".wasm": "application/wasm",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
};

function resolveStaticFile(urlPath) {
  const clean = (urlPath || "/").split("?")[0];
  if (clean.startsWith("/api/")) return null;
  const rel = clean === "/" ? "index.html" : clean.replace(/^\/+/, "");

  // Always check explicit fallback locations so test works both with and without --dist
  const candidates = PREFER_DIST
    ? [
        path.join(DIST_ROOT, rel),
        rel.startsWith("ui/") ? path.join(UI_ROOT, rel.slice(3)) : null,
        path.join(SHELL_ROOT, rel),
      ]
    : [
        rel.startsWith("ui/") ? path.join(UI_ROOT, rel.slice(3)) : null,
        path.join(SHELL_ROOT, rel),
        path.join(DIST_ROOT, rel),
      ];

  for (const c of candidates) {
    if (!c) continue;
    if (fs.existsSync(c) && fs.statSync(c).isDirectory()) {
      const idx = path.join(c, "index.html");
      if (fs.existsSync(idx)) return idx;
    } else if (fs.existsSync(c) && fs.statSync(c).isFile()) {
      return c;
    }
  }
  return null;
}

fs.mkdirSync(OUT_DIR, { recursive: true });

const server = http.createServer((req, res) => {
  const clean = (req.url || "/").split("?")[0];
  if (clean === "/api/ssr/session") {
    res.writeHead(401, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ ok: false, authenticated: false }));
    return;
  }
  if (clean === "/api/firejail/jails") {
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ jails: [] }));
    return;
  }
  if (clean === "/api/firejail/select") {
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ ok: true }));
    return;
  }
  if (clean.startsWith("/api/")) {
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ ok: true, items: [], hosts: [], envs: [], pinned: [], conversations: [], projects: [] }));
    return;
  }
  const full = resolveStaticFile(clean);
  if (!full) {
    res.writeHead(404);
    res.end("not found");
    return;
  }
  const ext = path.extname(full);
  res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
  fs.createReadStream(full).pipe(res);
});

await new Promise((r) => server.listen(0, "127.0.0.1", r));
const port = server.address().port;
const base = `http://127.0.0.1:${port}`;

const chromeBin = [
  "/usr/bin/google-chrome-stable",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
  "/usr/bin/google-chrome",
  "/usr/bin/brave-browser",
].find((p) => fs.existsSync(p));
assert.ok(chromeBin, "headless Chrome binary required");

const dbgPort = 19800 + Math.floor(Math.random() * 400);
const tmpDir = fs.mkdtempSync("/tmp/csg-mobile-");
const proc = spawn(
  chromeBin,
  [
    "--headless=new",
    "--no-sandbox",
    "--disable-gpu",
    "--disable-extensions",
    `--user-data-dir=${tmpDir}`,
    `--remote-debugging-port=${dbgPort}`,
    "about:blank",
  ],
  { stdio: "ignore" }
);

const screenshots = [];
let exitCode = 0;
let step = "init";

try {
  let wsUrl = null;
  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, 150));
    try {
      const list = await (await fetch(`http://127.0.0.1:${dbgPort}/json`)).json();
      const page = list.find((t) => t.type === "page");
      if (page?.webSocketDebuggerUrl) {
        wsUrl = page.webSocketDebuggerUrl;
        break;
      }
    } catch (_) {}
  }
  assert.ok(wsUrl, "CDP websocket unavailable");

  const ws = new WebSocket(wsUrl);
  await new Promise((r, j) => {
    ws.onopen = r;
    ws.onerror = j;
  });

  let nextId = 1;
  const exceptions = [];
  const waiters = new Map();
  ws.addEventListener("message", (ev) => {
    const d = JSON.parse(ev.data);
    if (d.method === "Runtime.exceptionThrown") {
      const desc = d.params?.exceptionDetails?.exception?.description || d.params?.exceptionDetails?.text || "exception";
      exceptions.push(desc);
    }
    if (d.id && waiters.has(d.id)) {
      const { resolve, reject } = waiters.get(d.id);
      waiters.delete(d.id);
      if (d.error) reject(new Error(d.error.message));
      else resolve(d.result);
    }
  });

  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = nextId++;
      waiters.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });

  const evalJs = async (expression) => {
    const res = await send("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (res.exceptionDetails) {
      throw new Error(`eval error: ${res.exceptionDetails.text || JSON.stringify(res.exceptionDetails)}`);
    }
    return res.result?.value;
  };

  const setViewport = async (width, height, mobile = false) => {
    await send("Emulation.setDeviceMetricsOverride", {
      width,
      height,
      deviceScaleFactor: mobile ? 2 : 1,
      mobile,
    });
    await send("Emulation.setTouchEmulationEnabled", mobile ? { enabled: true, maxTouchPoints: 5 } : { enabled: false });
    await evalJs("new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 220))))");
  };

  const capture = async (fileName, caption) => {
    const shot = await send("Page.captureScreenshot", { format: "png" });
    const full = path.join(OUT_DIR, fileName);
    fs.writeFileSync(full, Buffer.from(shot.data, "base64"));
    screenshots.push({ path: full, caption });
  };

  await send("Page.enable");
  await send("Runtime.enable");

  // 1. Desktop 1440x900
  step = "desktop-viewport";
  await send("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });
  step = "navigate";
  await send("Page.navigate", { url: `${base}/` });
  step = "wait-hydrate";
  let ready = false;
  for (let i = 0; i < 80; i++) {
    await new Promise((r) => setTimeout(r, 120));
    try {
      const st = await evalJs(`Boolean(document.body && document.body.dataset.csgShellHydrated === "true" && window.CSGMobileUI && window.CSGMobileHooks)`);
      if (st) { ready = true; break; }
    } catch (_) {}
  }
  assert.ok(ready, `shell + mobile module did not hydrate (exceptions=${JSON.stringify(exceptions)})`);
  step = "desktop-settle";
  await new Promise((r) => setTimeout(r, 700));

  const desk = await evalJs(`(() => {
    const dock = document.getElementById("csg-mobile-dock");
    const top = document.getElementById("csg-mobile-topbar");
    const auxHdr = document.getElementById("csg-mobile-aux-header");
    const sb = document.getElementById("sidebar-pane-wrap");
    const dockCs = dock ? getComputedStyle(dock) : null;
    const topCs = top ? getComputedStyle(top) : null;
    const auxHdrCs = auxHdr ? getComputedStyle(auxHdr) : null;
    const sbRect = sb ? sb.getBoundingClientRect() : null;
    return {
      vpMode: document.documentElement.getAttribute("data-csg-viewport"),
      scrollW: document.documentElement.scrollWidth,
      clientW: document.documentElement.clientWidth,
      dockDisplay: dockCs?.display || "missing",
      topDisplay: topCs?.display || "missing",
      auxHeaderDisplay: auxHdrCs?.display || "missing",
      sidebarWidth: sbRect ? Math.round(sbRect.width) : 0,
      hasViewportMetaMaxScale: (document.querySelector('meta[name="viewport"]')?.content || "").includes("maximum-scale"),
      hasContainerFooter: Boolean(document.querySelector('[data-testid="input-box-bottom-toolbar"]')?.className?.includes("@container/input-footer")),
      hasContainerChat: Boolean(document.getElementById("csg-slot-chat")?.className?.includes("@container/session-chat")),
      hasContainerTitlebar: Boolean(document.getElementById("agy-header")?.className?.includes("@container/titlebar")),
    };
  })()`);

  assert.equal(desk.vpMode, "desktop", "desktop viewport attr");
  assert.equal(desk.dockDisplay, "none", "desktop dock must be hidden");
  assert.equal(desk.topDisplay, "none", "desktop topbar must be hidden");
  assert.equal(desk.auxHeaderDisplay, "none", "desktop mobile aux header must be hidden");
  assert.ok(desk.sidebarWidth >= 200, `desktop sidebar should be visible, got ${desk.sidebarWidth}`);
  assert.ok(desk.scrollW <= desk.clientW + 1, `desktop overflow: ${desk.scrollW} > ${desk.clientW}`);
  assert.equal(desk.hasViewportMetaMaxScale, false, "maximum-scale must be removed from viewport meta");
  assert.equal(desk.hasContainerFooter, true, "@container/input-footer missing");
  assert.equal(desk.hasContainerChat, true, "@container/session-chat missing");
  assert.equal(desk.hasContainerTitlebar, true, "@container/titlebar missing");
  await capture("desktop_1440x900.png", "Desktop 1440x900 baseline (zero mobile chrome)");

  // 2. Tablet 768x1024
  step = "tablet";
  await setViewport(768, 1024, true);
  const tablet = await evalJs(`(() => ({
    vpMode: document.documentElement.getAttribute("data-csg-viewport"),
    scrollW: document.documentElement.scrollWidth,
    clientW: document.documentElement.clientWidth,
    dockDisplay: getComputedStyle(document.getElementById("csg-mobile-dock")).display,
  }))()`);
  assert.equal(tablet.vpMode, "tablet", "tablet viewport attr");
  assert.equal(tablet.dockDisplay, "none", "tablet dock should stay hidden");
  assert.ok(tablet.scrollW <= tablet.clientW + 1, `tablet overflow: ${tablet.scrollW} > ${tablet.clientW}`);

  // 3. Mobile 390x844 (iPhone 15)
  step = "mobile-390";
  await setViewport(390, 844, true);
  const mHome = await evalJs(`(() => {
    const dock = document.getElementById("csg-mobile-dock");
    const top = document.getElementById("csg-mobile-topbar");
    const dockBtns = Array.from(dock.querySelectorAll("[data-m-dock-tab]"));
    const topBtns = Array.from(top.querySelectorAll("button"));
    const minTouchTarget = [...dockBtns, ...topBtns].reduce((acc, el) => {
      const r = el.getBoundingClientRect();
      return {
        minW: Math.min(acc.minW, Math.round(r.width)),
        minH: Math.min(acc.minH, Math.round(r.height)),
      };
    }, { minW: 999, minH: 999 });
    return {
      vpMode: document.documentElement.getAttribute("data-csg-viewport"),
      scrollW: document.documentElement.scrollWidth,
      clientW: document.documentElement.clientWidth,
      dockDisplay: getComputedStyle(dock).display,
      dockTabCount: dockBtns.length,
      topDisplay: getComputedStyle(top).display,
      minTouchTarget,
    };
  })()`);
  assert.equal(mHome.vpMode, "mobile", "mobile 390 viewport attr");
  assert.equal(mHome.dockDisplay, "grid", "mobile dock must be visible");
  assert.equal(mHome.dockTabCount, 5, "mobile dock must have 5 tabs");
  assert.equal(mHome.topDisplay, "flex", "mobile topbar must be visible");
  assert.ok(mHome.minTouchTarget.minW >= 44 && mHome.minTouchTarget.minH >= 44, `touch target < 44px: ${JSON.stringify(mHome.minTouchTarget)}`);
  assert.ok(mHome.scrollW <= mHome.clientW + 1, `mobile 390 overflow: ${mHome.scrollW} > ${mHome.clientW}`);
  await capture("mobile_390x844_home.png", "Mobile 390x844 home with live shader, top bar, quick bar, and 5-tab dock");

  // Drawer open + screenshot + close
  await evalJs(`document.querySelector('[data-m-drawer="1"]').click()`);
  await evalJs("new Promise((r) => setTimeout(r, 320))");
  const drawerOpen = await evalJs(`(() => ({
    openAttr: document.body.dataset.sidebarOpen,
    wrapLeft: Math.round(document.getElementById("sidebar-pane-wrap").getBoundingClientRect().left),
    backdropVis: document.getElementById("csg-mobile-backdrop").getAttribute("data-visible"),
  }))()`);
  assert.equal(drawerOpen.openAttr, "true", "drawer should open");
  assert.equal(drawerOpen.backdropVis, "1", "backdrop should be visible");
  assert.ok(drawerOpen.wrapLeft >= -2 && drawerOpen.wrapLeft <= 2, `drawer left unexpected: ${drawerOpen.wrapLeft}`);
  await capture("mobile_390x844_drawer.png", "Mobile 390x844 slide-over frosted sidebar drawer");
  await evalJs(`document.getElementById("csg-mobile-backdrop").click()`);
  await evalJs("new Promise((r) => setTimeout(r, 260))");
  assert.equal(await evalJs(`document.body.dataset.sidebarOpen`), "false", "drawer should close on backdrop tap");

  // Horizontal wheel scroll on #csg-mobile-quick-bar
  step = "mobile-390-hwheel";
  const hwheel = await evalJs(`(() => {
    const qb = document.getElementById("csg-mobile-quick-bar");
    if (!qb) return { missing: true };
    const added = [];
    while (qb.scrollWidth <= qb.clientWidth + 40 && added.length < 8) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "csg-m-qchip";
      b.textContent = "Extra " + (added.length + 1);
      qb.appendChild(b);
      added.push(b);
    }
    qb.scrollLeft = 0;
    window.CSGMobileUI?.syncHScrollFades?.();
    const fadeRightBefore = qb.getAttribute("data-scroll-right");
    const before = qb.scrollLeft;
    const ev = new WheelEvent("wheel", { deltaY: 120, bubbles: true, cancelable: true });
    qb.dispatchEvent(ev);
    const after = qb.scrollLeft;
    const fadeLeftAfter = qb.getAttribute("data-scroll-left");
    for (const b of added) b.remove();
    qb.scrollLeft = 0;
    window.CSGMobileUI?.syncHScrollFades?.();
    return {
      missing: false,
      before,
      after,
      defaultPrevented: ev.defaultPrevented,
      fadeRightBefore,
      fadeLeftAfter,
    };
  })()`);
  assert.equal(hwheel.missing, false, "quick bar must exist");
  assert.equal(hwheel.fadeRightBefore, "1", "quick bar should show right overflow fade");
  assert.ok(hwheel.after > hwheel.before, `vertical wheel should increase scrollLeft (${hwheel.before} -> ${hwheel.after})`);
  assert.equal(hwheel.defaultPrevented, true, "wheel event should call preventDefault when scrolled");
  assert.equal(hwheel.fadeLeftAfter, "1", "quick bar should show left overflow fade after scroll");

  // Aux bottom sheet open on Swarm and Terminal + sticky header check
  step = "mobile-390-aux";
  await evalJs(`document.querySelector('[data-m-dock-tab="swarm"]').click()`);
  await evalJs("new Promise((r) => setTimeout(r, 300))");
  const auxSwarm = await evalJs(`(() => {
    const hdr = document.getElementById("csg-mobile-aux-header");
    const cls = document.getElementById("csg-mobile-aux-close");
    const hdrCs = hdr ? getComputedStyle(hdr) : null;
    const clsCs = cls ? getComputedStyle(cls) : null;
    const clsRect = cls ? cls.getBoundingClientRect() : null;
    return {
      auxOpen: document.body.dataset.auxOpen,
      title: document.querySelector('[data-m-aux-title="1"]')?.textContent || "",
      rectH: Math.round(document.getElementById("aux-side-panel-wrap").getBoundingClientRect().height),
      hdrDisplay: hdrCs?.display || "missing",
      hdrVis: hdrCs?.visibility || "missing",
      clsDisplay: clsCs?.display || "missing",
      clsTestId: cls?.getAttribute("data-testid") || "",
      clsW: clsRect ? Math.round(clsRect.width) : 0,
      clsH: clsRect ? Math.round(clsRect.height) : 0,
    };
  })()`);
  assert.equal(auxSwarm.auxOpen, "true", "swarm aux sheet should open");
  assert.equal(auxSwarm.title, "Swarm", "aux title should be Swarm");
  assert.ok(auxSwarm.rectH > 400, `aux bottom sheet height too small: ${auxSwarm.rectH}`);
  assert.notEqual(auxSwarm.hdrDisplay, "none", "mobile aux header must be visible");
  assert.equal(auxSwarm.hdrVis, "visible", "mobile aux header visibility must be visible");
  assert.notEqual(auxSwarm.clsDisplay, "none", "mobile aux close button must be visible");
  assert.equal(auxSwarm.clsTestId, "mobile-aux-close", "mobile aux close data-testid mismatch");
  assert.ok(auxSwarm.clsW >= 44 && auxSwarm.clsH >= 44, `mobile aux close < 44px: ${auxSwarm.clsW}x${auxSwarm.clsH}`);

  await evalJs(`document.querySelector('[data-m-dock-tab="terminal"]').click()`);
  await evalJs("new Promise((r) => setTimeout(r, 240))");
  assert.equal(await evalJs(`document.querySelector('[data-m-aux-title="1"]')?.textContent`), "Terminal", "aux title should switch to Terminal");
  await evalJs(`document.getElementById("csg-mobile-aux-close").click()`);
  await evalJs("new Promise((r) => setTimeout(r, 280))");
  assert.equal(await evalJs(`document.body.dataset.auxOpen`), "false", "aux sheet should close");

  // More sheet open + screenshot + verify 10 cards
  await evalJs(`document.querySelector('[data-m-dock-tab="more"]').click()`);
  await evalJs("new Promise((r) => setTimeout(r, 320))");
  const moreState = await evalJs(`({
    present: Boolean(document.getElementById("csg-mobile-more-sheet")),
    cardCount: document.querySelectorAll("[data-m-more-item]").length,
  })`);
  assert.equal(moreState.present, true, "more sheet should open");
  assert.ok(moreState.cardCount >= 10, `expected >= 10 more sheet items, got ${moreState.cardCount}`);
  await capture("mobile_390x844_more.png", "Mobile 390x844 frosted More bottom action sheet");

  // Quick Switcher open from More sheet + fuzzy search
  await evalJs(`document.querySelector('[data-m-more-item="palette"]').click()`);
  await evalJs("new Promise((r) => setTimeout(r, 220))");
  const qsState = await evalJs(`(() => {
    const dlg = document.getElementById("csg-mobile-quick-switcher");
    const inp = dlg?.querySelector('[data-m-qs-input="1"]');
    if (inp) {
      inp.value = "firejail";
      inp.dispatchEvent(new Event("input", { bubbles: true }));
    }
    return {
      present: Boolean(dlg),
      hits: dlg ? dlg.querySelectorAll('[role="option"]').length : 0,
    };
  })()`);
  assert.equal(qsState.present, true, "quick switcher should open");
  assert.ok(qsState.hits >= 1, "quick switcher should match firejail");
  await evalJs(`window.CSGMobileUI.closeSheet()`);

  // Settings master-detail mobile flow at 390x844
  step = "mobile-390-settings";
  await evalJs(`document.querySelector('[data-m-dock-tab="more"]').click()`);
  await evalJs("new Promise((r) => setTimeout(r, 240))");
  await evalJs(`document.querySelector('[data-m-more-item="settings"]').click()`);
  let settingsReady = false;
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 120));
    settingsReady = await evalJs(`Boolean(document.getElementById("csg-settings-dialog") && document.getElementById("csg-settings-mobile-bar"))`);
    if (settingsReady) break;
  }
  assert.equal(settingsReady, true, "settings modal + #csg-settings-mobile-bar did not open");

  const sList = await evalJs(`(() => {
    const dlg = document.getElementById("csg-settings-dialog");
    const bar = document.getElementById("csg-settings-mobile-bar");
    const closeBtn = bar.querySelector('button[aria-label*="Close" i], #csg-settings-mobile-close');
    const titleEl = bar.querySelector('[data-mobile-bar-title], #csg-settings-mobile-title, h1, h2, span');
    const cRect = closeBtn ? closeBtn.getBoundingClientRect() : null;
    const tRect = titleEl ? titleEl.getBoundingClientRect() : null;
    const overlapsClose = Boolean(cRect && tRect && tRect.right > cRect.left + 1 && tRect.bottom > cRect.top + 1 && tRect.top < cRect.bottom - 1);
    return {
      view: dlg.getAttribute("data-mobile-view"),
      barDisplay: getComputedStyle(bar).display,
      hasClose: Boolean(closeBtn),
      overlapsClose,
    };
  })()`);
  assert.equal(sList.view, "list", "generic settings open at 390px must land in data-mobile-view=list");
  assert.notEqual(sList.barDisplay, "none", "#csg-settings-mobile-bar must be visible at 390px");
  assert.equal(sList.hasClose, true, "settings mobile bar close button missing");
  assert.equal(sList.overlapsClose, false, "settings mobile bar title overlaps close button");

  await evalJs(`document.querySelector('#csg-settings-dialog button[data-tab="voice"]')?.click()`);
  await evalJs("new Promise((r) => setTimeout(r, 200))");
  assert.equal(await evalJs(`document.getElementById("csg-settings-dialog")?.getAttribute("data-mobile-view")`), "detail", "tapping Voice must switch to detail");

  await evalJs(`(document.getElementById("csg-settings-mobile-back") || document.querySelector('[data-testid="settings-mobile-back"]'))?.click()`);
  await evalJs("new Promise((r) => setTimeout(r, 200))");
  assert.equal(await evalJs(`document.getElementById("csg-settings-dialog")?.getAttribute("data-mobile-view")`), "list", "tapping back must return to list");

  await evalJs(`document.querySelector('#csg-settings-dialog button[data-tab="firejail"]')?.click()`);
  let fjRendered = false;
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 120));
    fjRendered = await evalJs(`(() => {
      const c = document.getElementById("csg-settings-content");
      return Boolean(c && c.querySelector(".csg-settings-card") && c.querySelector(".csg-switch"));
    })()`);
    if (fjRendered) break;
  }
  assert.equal(await evalJs(`document.getElementById("csg-settings-dialog")?.getAttribute("data-mobile-view")`), "detail", "tapping Firejail must switch to detail");
  assert.equal(fjRendered, true, "Firejail settings pane must render .csg-settings-card and .csg-switch");

  await evalJs(`document.querySelector('#csg-settings-mobile-bar button[aria-label*="Close" i], #csg-settings-mobile-close')?.click()`);
  await evalJs("new Promise((r) => setTimeout(r, 220))");
  const settingsGone = await evalJs(`(() => {
    const dlg = document.getElementById("csg-settings-dialog");
    return !dlg || getComputedStyle(dlg).display === "none";
  })()`);
  assert.equal(settingsGone, true, "mobile settings close button must close modal");

  // Chats dock tab hides #csg-plugins-view and #csg-automations-view
  step = "mobile-390-chats-clears-views";
  const chatsClear = await evalJs(`(() => {
    const home = document.getElementById("agy-home");
    let pv = document.getElementById("csg-plugins-view");
    let created = false;
    if (!pv && home) {
      pv = document.createElement("div");
      pv.id = "csg-plugins-view";
      home.appendChild(pv);
      created = true;
    }
    if (pv) {
      pv.classList.remove("hidden");
      pv.style.display = "flex";
    }
    document.body.dataset.csgDestination = "Plugins";
    document.querySelector('[data-m-dock-tab="chats"]').click();
    const hiddenNow = !pv || pv.classList.contains("hidden") || pv.style.display === "none";
    const destAfter = document.body.dataset.csgDestination;
    if (created && pv) pv.remove();
    return { hiddenNow, destAfter };
  })()`);
  assert.equal(chatsClear.hiddenNow, true, "Chats dock tap must hide #csg-plugins-view");
  assert.ok(chatsClear.destAfter === "NewRun" || chatsClear.destAfter === "Conversation", `expected NewRun/Conversation after Chats tap, got ${chatsClear.destAfter}`);

  // 4. Mobile 412x915 (Pixel)
  step = "mobile-412";
  await setViewport(412, 915, true);
  const pixel = await evalJs(`(() => ({
    vpMode: document.documentElement.getAttribute("data-csg-viewport"),
    scrollW: document.documentElement.scrollWidth,
    clientW: document.documentElement.clientWidth,
    dockTabCount: document.querySelectorAll("#csg-mobile-dock [data-m-dock-tab]").length,
  }))()`);
  assert.equal(pixel.vpMode, "mobile", "pixel viewport attr");
  assert.equal(pixel.dockTabCount, 5, "pixel dock tab count");
  assert.ok(pixel.scrollW <= pixel.clientW + 1, `pixel 412 overflow: ${pixel.scrollW} > ${pixel.clientW}`);

  assert.equal(exceptions.length, 0, `unexpected page exceptions: ${exceptions.join(" | ")}`);
  ws.close();

  console.log(
    `[PASS] test_responsive_mobile.mjs desktop=1440x900 tablet=768x1024 mobile=390x844,412x915 ` +
      `dock=5 drawer=ok aux=swarm,terminal,header=ok hwheel=ok settings=list->voice->back->firejail->close more=10 quickswitcher=ok touch>=${mHome.minTouchTarget.minW}x${mHome.minTouchTarget.minH} exceptions=0`
  );
  for (const s of screenshots) {
    console.log(`Screenshot: ${s.path} | ${s.caption}`);
  }
} catch (err) {
  exitCode = 1;
  console.error("[FAIL] test_responsive_mobile.mjs at step=", step, err);
} finally {
  try { proc.kill("SIGKILL"); } catch (_) {}
  try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch (_) {}
  try { server.close(); } catch (_) {}
  process.exit(exitCode);
}
