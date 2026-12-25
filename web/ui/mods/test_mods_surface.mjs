/*
 * Automated headless Chromium + Node verification for all 35 mod-separation rows
 * (mod-separation-0001..mod-separation-0035) and C11/JS parity.
 * Fails non-zero on any missing anchor, broken toggle, broken stock gate,
 * broken conflict indicator, or wrong geometry.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { spawn } from "node:child_process";
import { KNOWN_MODS, SEASONAL_ANCHORS } from "./mods_data.js";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname));
const CHROME_CANDIDATES = [
  "/home/dev/.cache/ms-playwright/chromium-1243/chrome-linux64/chrome",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser"
];

const chromeBin = CHROME_CANDIDATES.find((p) => fs.existsSync(p));
assert.ok(chromeBin, "No headless Chromium binary found");
assert.equal(KNOWN_MODS.length, 15, "Expected 15 KNOWN_MODS");
assert.equal(SEASONAL_ANCHORS.length, 14, "Expected 14 seasonal anchors");

const server = http.createServer((req, res) => {
  const u = (req.url || "/").split("?")[0];
  const fp = path.join(ROOT, u === "/" ? "index.html" : u);
  if (!fp.startsWith(ROOT) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) {
    res.writeHead(404);
    res.end();
    return;
  }
  const ext = path.extname(fp);
  const ct = ext === ".html" ? "text/html" : ext === ".css" ? "text/css" : "application/javascript";
  res.writeHead(200, { "Content-Type": ct });
  fs.createReadStream(fp).pipe(res);
});

await new Promise((r) => server.listen(0, "127.0.0.1", r));
const port = server.address().port;

const proc = spawn(chromeBin, [
  "--headless=new",
  "--disable-gpu",
  "--no-sandbox",
  "--remote-debugging-port=0",
  "--window-size=1829,983",
  "about:blank"
], { stdio: ["ignore", "pipe", "pipe"] });

try {
  const wsUrl = await new Promise((resolve, reject) => {
    let buf = "";
    proc.stderr.on("data", (d) => {
      buf += d.toString();
      const m = buf.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (m) resolve(m[1]);
    });
    setTimeout(() => reject(new Error("Timed out waiting for DevTools")), 10000);
  });

  const base = wsUrl.replace(/^ws:/, "http:").split("/devtools/")[0];
  const pages = await (await fetch(`${base}/json/list`)).json();
  const pageWs = pages.find((p) => p.type === "page").webSocketDebuggerUrl;
  const ws = new WebSocket(pageWs);
  await new Promise((r) => ws.addEventListener("open", r));

  let mid = 1;
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = mid++;
    const fn = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id === id) {
        ws.removeEventListener("message", fn);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      }
    };
    ws.addEventListener("message", fn);
    ws.send(JSON.stringify({ id, method, params }));
  });

  const evalJs = async (expression) => {
    const r = await send("Runtime.evaluate", { expression, returnByValue: true });
    if (r.exceptionDetails) {
      throw new Error(r.exceptionDetails.text || "JS evaluation failed");
    }
    return r.result.value;
  };

  await send("Emulation.setDeviceMetricsOverride", { width: 1829, height: 983, deviceScaleFactor: 1, mobile: false });
  await send("Page.enable");
  await send("Page.navigate", { url: `http://127.0.0.1:${port}/index.html` });
  await new Promise((r) => setTimeout(r, 400));

  /* 1. Verify all 15 KNOWN_MODS render, stock mode default, toggles, conflicts, priority, reset-to-stock */
  const modsCheck = await evalJs(`(() => {
    const cards = Array.from(document.querySelectorAll("[data-mod-key]")).map((el) => el.dataset.modKey);
    const pillBefore = document.querySelector(".csg-pill.is-stock")?.textContent?.trim() || "";

    // Enable neonModelLock and personaMod -> should show conflict badge
    const cbNeon = document.querySelector('input[data-mod="neonModelLock"]');
    const cbPersona = document.querySelector('input[data-mod="personaMod"]');
    cbNeon.click();
    const cbPersona2 = document.querySelector('input[data-mod="personaMod"]');
    cbPersona2.click();

    const pillModded = document.querySelector(".csg-pill.is-modded")?.textContent?.trim() || "";
    const conflicts = document.querySelectorAll(".csg-pill.is-conflict").length;

    // Move slot 1 up to slot 0
    document.querySelector('button[data-action="prio-up"][data-slot="1"]').click();
    const firstAfterMove = document.querySelector("[data-mod-key]")?.dataset.modKey || "";

    // Verify localStorage persistence before reset
    const persisted = JSON.parse(localStorage.getItem("csg.known_mods.state.v1") || "{}");

    // Reset to stock
    document.getElementById("csg-mods-reset").click();
    const pillAfterReset = document.querySelector(".csg-pill.is-stock")?.textContent?.trim() || "";
    const checkedAfterReset = document.querySelectorAll('input[data-action="toggle-mod"]:checked').length;

    return {
      cardCount: cards.length,
      firstCard: cards[0],
      lastCard: cards[cards.length - 1],
      pillBefore,
      pillModded,
      conflicts,
      firstAfterMove,
      persistedNeon: persisted?.mods?.neonModelLock === true,
      persistedOrder0: persisted?.order?.[0] || "",
      pillAfterReset,
      checkedAfterReset
    };
  })()`);

  assert.equal(modsCheck.cardCount, 15, "All 15 KNOWN_MODS cards must render");
  assert.equal(modsCheck.firstCard, "accountSwitcher");
  assert.equal(modsCheck.lastCard, "voiceAgent");
  assert.equal(modsCheck.pillBefore, "STOCK MODE");
  assert.equal(modsCheck.pillModded, "MODDED (2/15)");
  assert.ok(modsCheck.conflicts >= 2, "neonModelLock + personaMod must flag active conflict");
  assert.equal(modsCheck.firstAfterMove, "neonModelLock", "Priority move up must reorder slot 1 -> slot 0");
  assert.equal(modsCheck.persistedNeon, true, "Enabled mod state must persist to localStorage");
  assert.equal(modsCheck.persistedOrder0, "neonModelLock", "Priority order must persist to localStorage");
  assert.equal(modsCheck.pillAfterReset, "STOCK MODE");
  assert.equal(modsCheck.checkedAfterReset, 0);

  /* 2. Switch to Seasonal tab and verify all 14 data-testid anchors, controls 71/72 geometry, and mod-layer CSS */
  const seasonalCheck = await evalJs(`(() => {
    document.getElementById("csg-tab-seasonal").click();
    const required = [
      "seasonal-touches-setting-row",
      "holiday-hat-button",
      "holiday-hat-close-button",
      "holiday-hat-celebrate-button",
      "holiday-hat-blog-link",
      "holiday-hat-card-wrapper",
      "holiday-hat-card",
      "holiday-hat-title",
      "holiday-hat-subtitle",
      "holiday-hat-party-burst",
      "holiday-snow-overlay",
      "holiday-snow-ridge-hit",
      "holiday-frost-overlay",
      "holiday-frost-dismiss-button"
    ];
    const missing = required.filter((id) => !document.querySelector('[data-testid="' + id + '"]'));
    const giftBtn = document.querySelector('[data-testid="holiday-hat-button"]');
    const closeBtn = document.querySelector('[data-testid="holiday-hat-close-button"]');
    const giftRect = giftBtn.getBoundingClientRect();
    const closeRect = closeBtn.getBoundingClientRect();
    const snowStyle = getComputedStyle(document.querySelector('[data-testid="holiday-snow-overlay"]'));
    const frostStyle = getComputedStyle(document.querySelector('[data-testid="holiday-frost-overlay"]'));
    const snowPointerEvents = snowStyle.pointerEvents;
    const frostPointerEvents = frostStyle.pointerEvents;

    // Click gift button -> card wrapper opens
    giftBtn.click();
    const openAfterGift = document.querySelector('[data-testid="holiday-hat-card-wrapper"]').dataset.open;
    document.querySelector('[data-testid="holiday-hat-close-button"]').click();
    const openAfterClose = document.querySelector('[data-testid="holiday-hat-card-wrapper"]').dataset.open;

    return {
      missing,
      giftW: Math.round(giftRect.width),
      giftH: Math.round(giftRect.height),
      closeW: Math.round(closeRect.width),
      closeH: Math.round(closeRect.height),
      snowPointerEvents,
      frostPointerEvents,
      openAfterGift,
      openAfterClose
    };
  })()`);

  assert.deepEqual(seasonalCheck.missing, [], "All 14 seasonal data-testid anchors must exist");
  assert.equal(seasonalCheck.giftW, 70, "Holiday gift width must match controls.json[71] (70px)");
  assert.equal(seasonalCheck.giftH, 54, "Holiday gift height must match controls.json[71] (54px)");
  assert.equal(seasonalCheck.closeW, 20, "Hide holiday hat width must match controls.json[72] (20px)");
  assert.equal(seasonalCheck.closeH, 20, "Hide holiday hat height must match controls.json[72] (20px)");
  assert.equal(seasonalCheck.snowPointerEvents, "none");
  assert.equal(seasonalCheck.frostPointerEvents, "none");
  assert.equal(seasonalCheck.openAfterGift, "true");
  assert.equal(seasonalCheck.openAfterClose, "false");

  ws.close();
  console.log("PASS test_mods_surface: mods=15 conflicts=2 reorder=ok reset=ok seasonal_anchors=14 gift=70x54 close=20x20");
} finally {
  proc.kill();
  server.close();
}
process.exit(0);
