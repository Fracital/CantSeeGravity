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

  // 2. Verify #agy-account-menu is visible in elementsFromPoint and lists 5 accounts
  const menuInfo = await evalJs(`(() => {
    const menuCount = document.querySelectorAll("#agy-account-menu").length;
    const menu = document.getElementById("agy-account-menu");
    if (!menu || menu.hidden) return { open: false, menuCount };
    const r = menu.getBoundingClientRect();
    const hits = document.elementsFromPoint(r.left + r.width / 2, r.top + r.height / 2).map(e => e.id);
    const items = Array.from(menu.querySelectorAll('[role="menuitemradio"]')).map(el => {
      const ir = el.getBoundingClientRect();
      return { id: el.dataset.accountId, x: ir.left + ir.width / 2, y: ir.top + ir.height / 2, checked: el.getAttribute("aria-checked") };
    });
    return { open: true, menuCount, inElementsFromPoint: hits.includes("agy-account-menu"), rect: { x: r.left, y: r.top, w: r.width, h: r.height }, items };
  })()`);

  if (!menuInfo.open || menuInfo.menuCount !== 1 || !menuInfo.inElementsFromPoint || menuInfo.items.length !== 5) {
    throw new Error("Menu failed open check: " + JSON.stringify(menuInfo));
  }

  // 3. CDP click on Ding Allen (acct-rot-1)
  const ding = menuInfo.items.find((i) => i.id === "acct-rot-1");
  await cdpClick(ding.x, ding.y);
  await new Promise((r) => setTimeout(r, 150));

  // 4. Verify trigger pfp and name updated to Ding Allen and menu closed
  const after = await evalJs(`(() => ({
    name: document.getElementById("sidebar-account-name").textContent,
    alt: document.querySelector(".agy-sidebar-profile-avatar").alt,
    srcPrefix: document.querySelector(".agy-sidebar-profile-avatar").src.slice(0, 24),
    menuHidden: document.getElementById("agy-account-menu").hidden,
    expanded: document.getElementById("sidebar-account-footer-button").getAttribute("aria-expanded")
  }))()`);

  if (after.name !== "Ding Allen" || after.alt !== "Ding Allen" || !after.menuHidden || after.expanded !== "false") {
    throw new Error("Account switch failed: " + JSON.stringify(after));
  }

  if (exceptions.length > 0) {
    throw new Error("Uncaught runtime exceptions: " + JSON.stringify(exceptions));
  }

  console.log(
    `PASS test_profile_dropdown_cdp items=${menuInfo.items.length} menu_rect=(${Math.round(menuInfo.rect.x)},${Math.round(menuInfo.rect.y)},${Math.round(menuInfo.rect.w)}x${Math.round(menuInfo.rect.h)}) in_elementsFromPoint=${menuInfo.inElementsFromPoint} switched="${pfpRect.name} -> ${after.name}" pfp_alt="${after.alt}" exceptions=0`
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
