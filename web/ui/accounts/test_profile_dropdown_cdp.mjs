import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

const ROOT = process.cwd();
const FOOTER_HTML = fs.readFileSync(path.join(ROOT, "web/ui/accounts/sidebar_footer.html"), "utf8");
const DROPDOWN_JS = fs.readFileSync(path.join(ROOT, "web/ui/accounts/profile_dropdown.js"), "utf8");
const AVATAR_PNG = fs.readFileSync(path.join(ROOT, "web/ui/accounts/avatar.png"));

const TEST_PAGE = `<!DOCTYPE html>
<html lang="en" class="dark">
<head><meta charset="utf-8"><style>
html,body{margin:0;padding:0;width:1829px;height:983px;background:#0c1f17;color:#fff;font-family:system-ui,sans-serif;}
#sidebar-footer{position:fixed;left:8px;top:907px;width:240px;height:68px;display:flex;flex-direction:column;gap:2px;}
</style></head>
<body>
  <button id="agy-sidebar-usage-toggle-btn" data-testid="titlebar-usage-toggle" type="button" style="position:fixed;top:12px;right:12px;width:28px;height:28px;">U</button>
  <div id="sidebar-footer">${FOOTER_HTML}</div>
  <script src="/profile_dropdown.js"></script>
</body>
</html>`;

const server = http.createServer((req, res) => {
  if (req.url === "/profile_dropdown.js") {
    res.writeHead(200, { "Content-Type": "application/javascript; charset=utf-8" });
    res.end(DROPDOWN_JS);
    return;
  }
  if (req.url && req.url.includes("darcy-avatar")) {
    res.writeHead(200, { "Content-Type": "image/png" });
    res.end(AVATAR_PNG);
    return;
  }
  res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
  res.end(TEST_PAGE);
});

await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const port = server.address().port;
const url = `http://127.0.0.1:${port}/`;

function findChrome() {
  for (const bin of ["google-chrome", "chromium", "chromium-browser", "brave-browser"]) {
    try {
      const p = `/usr/bin/${bin}`;
      if (fs.existsSync(p)) return p;
    } catch {}
  }
  return "google-chrome";
}

const chrome = spawn(findChrome(), [
  "--headless=new",
  "--no-sandbox",
  "--disable-gpu",
  "--remote-debugging-port=0",
  "--window-size=1829,983",
  url
], { stdio: ["ignore", "pipe", "pipe"] });

const wsUrl = await new Promise((resolve, reject) => {
  let buf = "";
  const timer = setTimeout(() => reject(new Error("Timed out waiting for DevTools wsUrl: " + buf)), 10000);
  chrome.stderr.on("data", (d) => {
    buf += d.toString();
    const m = buf.match(/DevTools listening on (ws:\/\/[^\s]+)/);
    if (m) {
      clearTimeout(timer);
      resolve(m[1]);
    }
  });
});

const targets = await (await fetch(wsUrl.replace(/^ws:/, "http:").replace(/\/devtools\/browser\/.*$/, "/json/list"))).json();
const pageTarget = targets.find((t) => t.type === "page");
if (!pageTarget) throw new Error("No page target");

const ws = new WebSocket(pageTarget.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r));
let seq = 1;
const pending = new Map();
const exceptions = [];
ws.addEventListener("message", (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.method === "Runtime.exceptionThrown") {
    exceptions.push(msg.params?.exceptionDetails?.text || "exception");
  }
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(msg.error.message));
    else resolve(msg.result);
  }
});
function send(method, params = {}) {
  const id = seq++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}
async function evalJs(expr) {
  const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
  return r.result.value;
}
async function cdpClick(x, y) {
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y, button: "none" });
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
}

try {
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1829, height: 983, deviceScaleFactor: 1, mobile: false });
  await new Promise((r) => setTimeout(r, 400));

  // 1. Click PFP trigger via real CDP mouse
  const pfpRect = await evalJs(`(() => {
    const el = document.getElementById("sidebar-account-footer-button");
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, name: document.getElementById("sidebar-account-name").textContent };
  })()`);
  if (pfpRect.name !== "Darcy Reed") throw new Error("Expected initial Darcy Reed, got " + pfpRect.name);

  await cdpClick(pfpRect.x, pfpRect.y);
  await new Promise((r) => setTimeout(r, 150));

  // 2. Verify #agy-account-menu matches verbatim live_rip/profile_dropdown.html structure
  const menuInfo = await evalJs(`(() => {
    const menuCount = document.querySelectorAll("#agy-account-menu").length;
    const menu = document.getElementById("agy-account-menu");
    if (!menu || menu.hidden) return { open: false, menuCount };
    const r = menu.getBoundingClientRect();
    const hits = document.elementsFromPoint(r.left + r.width / 2, r.top + r.height / 2).map(e => e.id);
    const head = menu.querySelector(".agy-menu-compact-head");
    const plan = menu.querySelector(".agy-menu-plan");
    const dividers = menu.querySelectorAll(":scope > .agy-m3-divider").length;
    const lists = menu.querySelectorAll(":scope > .agy-menu-compact-list").length;
    const items = Array.from(menu.querySelectorAll(":scope > .agy-menu-compact-list > button.agy-menu-item, :scope > .agy-menu-compact-list > .agy-menu-item-wrap > button.agy-menu-item")).map(el => {
      const ir = el.getBoundingClientRect();
      return { testid: el.dataset.testid || "", text: el.textContent.trim(), x: ir.left + ir.width / 2, y: ir.top + ir.height / 2 };
    });
    const submenuItems = menu.querySelectorAll(".agy-menu-submenu button.agy-menu-item").length;
    return {
      open: true,
      menuCount,
      inElementsFromPoint: hits.includes("agy-account-menu"),
      hasHead: Boolean(head),
      planAttr: plan ? plan.getAttribute("data-plan") : "",
      dividers,
      lists,
      rect: { x: r.left, y: r.top, w: r.width, h: r.height },
      items
    };
  })()`);

  if (!menuInfo.open || menuInfo.menuCount !== 1 || !menuInfo.inElementsFromPoint ||
      !menuInfo.hasHead || menuInfo.planAttr !== "guest" ||
      menuInfo.dividers !== 2 || menuInfo.lists !== 2 || menuInfo.items.length !== 8) {
    throw new Error("Menu failed open check: " + JSON.stringify(menuInfo));
  }

  // 3. CDP click on Sync action button and verify csg:open-qr-sync fires and menu closes
  await evalJs(`window.__w26cEvents = []; window.addEventListener("csg:open-qr-sync", () => window.__w26cEvents.push("sync"));`);
  const syncItem = menuInfo.items.find((i) => i.testid === "account-menu-sync-button");
  if (!syncItem) throw new Error("Missing account-menu-sync-button");
  await cdpClick(syncItem.x, syncItem.y);
  await new Promise((r) => setTimeout(r, 150));

  const after = await evalJs(`(() => ({
    events: window.__w26cEvents,
    menuHidden: document.getElementById("agy-account-menu").hidden,
    expanded: document.getElementById("sidebar-account-footer-button").getAttribute("aria-expanded")
  }))()`);

  if (!after.menuHidden || after.expanded !== "false" || after.events[0] !== "sync") {
    throw new Error("Sync action failed: " + JSON.stringify(after));
  }

  // 4. Regression: simulate another menu/popover detaching #agy-account-menu, then re-open via trigger
  await evalJs(`(() => {
    const m = document.getElementById("agy-account-menu");
    if (m) m.remove();
  })()`);
  await cdpClick(pfpRect.x, pfpRect.y);
  await new Promise((r) => setTimeout(r, 150));
  const reopened = await evalJs(`(() => {
    const m = document.getElementById("agy-account-menu");
    if (!m) return { exists: false };
    const r = m.getBoundingClientRect();
    return {
      exists: true,
      menuCount: document.querySelectorAll("#agy-account-menu").length,
      isConnected: m.isConnected,
      hidden: m.hidden,
      expanded: document.getElementById("sidebar-account-footer-button").getAttribute("aria-expanded"),
      height: r.height
    };
  })()`);
  if (!reopened.exists || reopened.menuCount !== 1 || !reopened.isConnected ||
      reopened.hidden || reopened.expanded !== "true" || !(reopened.height > 100)) {
    throw new Error("Reopen after detach failed: " + JSON.stringify(reopened));
  }

  // 4b. Open Tabs & Sidebar submenu via click and verify non-overlap + dynamic resize clamping
  const tabsWrap = await evalJs(`(() => {
    const w = document.querySelector('#agy-account-menu .agy-menu-item-wrap[data-submenu-key="Tabs & Sidebar"] > button.agy-menu-item');
    if (!w) return null;
    const r = w.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  })()`);
  if (!tabsWrap) throw new Error("Missing Tabs & Sidebar submenu trigger");
  await cdpClick(tabsWrap.x, tabsWrap.y);
  await new Promise((r) => setTimeout(r, 200));

  for (const [rw, rh] of [[1440, 900], [520, 440], [1829, 983]]) {
    await send("Emulation.setDeviceMetricsOverride", { width: rw, height: rh, deviceScaleFactor: 1, mobile: false });
    await new Promise((r) => setTimeout(r, 150));
    const subCheck = await evalJs(`(() => {
      const m = document.getElementById("agy-account-menu");
      const wrap = m && m.querySelector('.agy-menu-item-wrap[data-submenu-key="Tabs & Sidebar"]');
      const sub = wrap && wrap.querySelector(".agy-menu-submenu");
      if (!m || !wrap || !sub || wrap.dataset.open !== "1") return { ok: false };
      const mr = m.getBoundingClientRect();
      const sr = sub.getBoundingClientRect();
      return {
        ok: true,
        vw: window.innerWidth,
        vh: window.innerHeight,
        side: sub.getAttribute("data-side"),
        mr: { l: Math.round(mr.left), t: Math.round(mr.top), r: Math.round(mr.right), b: Math.round(mr.bottom) },
        sr: { l: Math.round(sr.left), t: Math.round(sr.top), r: Math.round(sr.right), b: Math.round(sr.bottom), w: Math.round(sr.width), h: Math.round(sr.height) },
        overlapsMenu: sub.getAttribute("data-side") === "right" ? sr.left < mr.right : sr.right > mr.left,
        clipsViewport: sr.left < 0 || sr.top < 0 || sr.right > window.innerWidth || sr.bottom > window.innerHeight
      };
    })()`);
    if (!subCheck.ok || subCheck.overlapsMenu || subCheck.clipsViewport) {
      throw new Error(`Submenu resize/overlap check failed at ${rw}x${rh}: ` + JSON.stringify(subCheck));
    }
  }

  // 5. Clicking View Usage inside profile dropdown opens visible usage popover (even without CSGOverviewPanel)
  const usageItem = await evalJs(`(() => {
    const el = document.querySelector('[data-testid="account-menu-usage-button"]');
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  })()`);
  if (!usageItem) throw new Error("Missing account-menu-usage-button");
  await cdpClick(usageItem.x, usageItem.y);
  await new Promise((r) => setTimeout(r, 200));
  const usagePopFromMenu = await evalJs(`(() => {
    const p = document.querySelector('[data-agy-usage-popover="1"]');
    if (!p) return { exists: false };
    const r = p.getBoundingClientRect();
    return { exists: true, hidden: p.hidden, w: r.width, h: r.height, text: p.textContent.trim() };
  })()`);
  if (!usagePopFromMenu.exists || usagePopFromMenu.hidden || !(usagePopFromMenu.w > 100 && usagePopFromMenu.h > 20)) {
    throw new Error("View Usage popover failed to open from menu: " + JSON.stringify(usagePopFromMenu));
  }

  // Close usage popover via Escape, then test #agy-sidebar-usage-toggle-btn clock button
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape" });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape" });
  await new Promise((r) => setTimeout(r, 100));
  const clockRect = await evalJs(`(() => {
    const el = document.getElementById("agy-sidebar-usage-toggle-btn");
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, bound: el.dataset.csgUsagePopoverBound || "" };
  })()`);
  if (clockRect.bound !== "1") throw new Error("Clock button was not bound: " + JSON.stringify(clockRect));
  await cdpClick(clockRect.x, clockRect.y);
  await new Promise((r) => setTimeout(r, 200));
  const usagePopFromClock = await evalJs(`(() => {
    const p = document.querySelector('[data-agy-usage-popover="1"]');
    if (!p) return { exists: false };
    const r = p.getBoundingClientRect();
    return { exists: true, hidden: p.hidden, w: r.width, h: r.height, top: r.top, right: r.right, expanded: document.getElementById("agy-sidebar-usage-toggle-btn").getAttribute("aria-expanded") };
  })()`);
  if (!usagePopFromClock.exists || usagePopFromClock.hidden || usagePopFromClock.expanded !== "true" ||
      !(usagePopFromClock.w > 100 && usagePopFromClock.h > 20)) {
    throw new Error("View Usage popover failed to open from clock button: " + JSON.stringify(usagePopFromClock));
  }

  if (exceptions.length > 0) {
    throw new Error("Uncaught runtime exceptions: " + JSON.stringify(exceptions));
  }

  console.log(
    `PASS test_profile_dropdown_cdp items=${menuInfo.items.length} dividers=${menuInfo.dividers} lists=${menuInfo.lists} plan=${menuInfo.planAttr} menu_rect=(${Math.round(menuInfo.rect.x)},${Math.round(menuInfo.rect.y)},${Math.round(menuInfo.rect.w)}x${Math.round(menuInfo.rect.h)}) in_elementsFromPoint=${menuInfo.inElementsFromPoint} sync_fired=true reopen_after_detach=true reopen_h=${Math.round(reopened.height)} usage_menu_h=${Math.round(usagePopFromMenu.h)} usage_clock_h=${Math.round(usagePopFromClock.h)} exceptions=0`
  );
  ws.close();
  chrome.kill("SIGKILL");
  server.close();
  process.exit(0);
} catch (err) {
  console.error(err);
  ws.close();
  chrome.kill("SIGKILL");
  server.close();
  process.exit(1);
}
