#!/usr/bin/env node
/**
 * Continuous side-by-side visual review pipeline for CantSeeGravity vs real Antigravity 2.43.1.
 *
 * Captures 1829x983 PNGs for each requested surface from:
 *   - Left:  Real Antigravity 2.43.1 Web UI (--ref-url http://127.0.0.1:36279, auth via /auth/mint)
 *   - Right: CantSeeGravity (--live-url https://cantseegravity.int.eli.gift/, fresh profile / no SW)
 * Stitches each pair horizontally into <out>/<surface>.png with top banner labels and writes
 * <out>/summary.json.
 *
 * Zero npm dependencies; single headless Chrome instance at a time; deletes /tmp/csg-sbs-* on exit.
 */
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { injectAntigravityMods } from "./inject_ag_mods.mjs";

const ROOT = "/home/dev/src/cantseegravity";
const DEFAULT_OUT = path.join(ROOT, "parity", "screenshots", "sbs");
const DAEMON_DIR = "/home/dev/.gemini/antigravity/daemon";
const LIVE_CSS_PATH = "/home/dev/.local/share/antigravity-patch/live.css";
const ALL_SURFACES = [
  "home",
  "chat_thread",
  "plugins",
  "automations",
  "profile_dropdown",
  "settings",
  "aux_panel",
  "context_menu",
];

function parseArgs(argv) {
  const args = {
    refUrl: "http://127.0.0.1:36279",
    liveUrl: "https://cantseegravity.int.eli.gift/",
    chat: "c83b9aa3-e36d-495d-989c-24b829f94229",
    out: DEFAULT_OUT,
    surfaces: ALL_SURFACES.slice(),
    width: 1829,
    height: 983,
    injectLiveCss: true,
    reuseRef: false,
  };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--ref-url" && argv[i + 1]) args.refUrl = argv[++i];
    else if (a === "--live-url" && argv[i + 1]) args.liveUrl = argv[++i];
    else if (a === "--chat" && argv[i + 1]) args.chat = argv[++i];
    else if (a === "--out" && argv[i + 1]) args.out = path.resolve(argv[++i]);
    else if (a === "--surfaces" && argv[i + 1]) {
      args.surfaces = argv[++i]
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    } else if (a === "--width" && argv[i + 1]) args.width = Number(argv[++i]) || 1829;
    else if (a === "--height" && argv[i + 1]) args.height = Number(argv[++i]) || 983;
    else if (a === "--no-live-css") args.injectLiveCss = false;
    else if (a === "--reuse-ref") args.reuseRef = true;
  }
  return args;
}

function findBrowserBinary() {
  const candidates = [
    "/usr/bin/brave-browser-stable",
    "/opt/brave.com/brave/brave",
    "/home/dev/.cache/ms-playwright/chromium-1243/chrome-linux64/chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  throw new Error("No Chromium/Brave binary found");
}

function findLiveLanguageServer(targetPort) {
  if (!fs.existsSync(DAEMON_DIR)) return null;
  const files = fs
    .readdirSync(DAEMON_DIR)
    .filter((f) => /^ls_[0-9a-f]+\.json$/.test(f))
    .map((f) => path.join(DAEMON_DIR, f))
    .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
  let fallback = null;
  for (const fp of files) {
    try {
      const d = JSON.parse(fs.readFileSync(fp, "utf8"));
      if (d.httpPort && d.csrfToken) {
        if (!fallback) fallback = d;
        if (targetPort && Number(d.httpPort) === Number(targetPort)) return d;
      }
    } catch {
      /* ignore */
    }
  }
  return fallback;
}

function httpRequest(urlStr, opts = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(urlStr);
    const req = http.request(
      {
        hostname: u.hostname,
        port: u.port,
        path: u.pathname + u.search,
        method: opts.method || "GET",
        headers: opts.headers || {},
        timeout: opts.timeout || 10000,
      },
      (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
      }
    );
    req.on("error", reject);
    req.on("timeout", () => req.destroy(new Error("timeout")));
    if (opts.body) req.write(opts.body);
    req.end();
  });
}

async function mintBootstrapToken(refUrl, csrfToken) {
  const u = new URL(refUrl);
  const res = await httpRequest(`${u.origin}/auth/mint`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-codeium-csrf-token": csrfToken,
      "Content-Length": "2",
    },
    body: "{}",
  });
  if (res.status !== 200) return null;
  try {
    const j = JSON.parse(res.body.toString("utf8"));
    return j.token || j.bootstrapToken || j.bootstrap_token || null;
  } catch {
    return null;
  }
}

async function resolveCdpWs(cdpEndpoint) {
  const base = cdpEndpoint.replace(/\/+$/, "");
  for (let i = 0; i < 40; i++) {
    try {
      const res = await httpRequest(`${base}/json/list`, { timeout: 2000 });
      const list = JSON.parse(res.body.toString("utf8"));
      const page =
        list.find((t) => t.type === "page" && t.webSocketDebuggerUrl && !String(t.url || "").startsWith("devtools://")) ||
        list.find((t) => t.webSocketDebuggerUrl);
      if (page && page.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
    } catch {
      /* retry */
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out connecting to CDP at ${cdpEndpoint}`);
}

class CdpClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.seq = 0;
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
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
      }
    });
  }
  async send(method, params = {}) {
    await this.ready;
    const id = ++this.seq;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async evalJson(fnBody) {
    const res = await this.send("Runtime.evaluate", {
      expression: `(async () => { ${fnBody} })()`,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.text || JSON.stringify(res.exceptionDetails));
    }
    return res.result ? res.result.value : null;
  }
  async screenshotPng(outPath) {
    const res = await this.send("Page.captureScreenshot", {
      format: "png",
      fromSurface: true,
    });
    fs.writeFileSync(outPath, Buffer.from(res.data, "base64"));
  }
  close() {
    try {
      this.ws.close();
    } catch {
      /* ignore */
    }
  }
}

async function launchBrowser(width, height) {
  const bin = findBrowserBinary();
  const port = 9420 + (process.pid % 400);
  const userDataDir = `/tmp/csg-sbs-${process.pid}-${Date.now()}`;
  fs.mkdirSync(userDataDir, { recursive: true });
  const proc = spawn(
    bin,
    [
      "--headless=new",
      "--no-sandbox",
      "--disable-gpu-sandbox",
      "--disable-dev-shm-usage",
      "--disable-extensions",
      "--disable-background-networking",
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${userDataDir}`,
      `--window-size=${width},${height}`,
      "about:blank",
    ],
    { stdio: "ignore", detached: true }
  );
  const wsUrl = await resolveCdpWs(`http://127.0.0.1:${port}`);
  const cdp = new CdpClient(wsUrl);
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: false,
  });
  return {
    cdp,
    cleanup() {
      try {
        cdp.close();
      } catch {
        /* ignore */
      }
      if (proc && proc.pid) {
        try {
          process.kill(-proc.pid, "SIGKILL");
        } catch {
          /* ignore */
        }
      }
      try {
        proc.kill("SIGKILL");
      } catch {
        /* ignore */
      }
      try {
        fs.rmSync(userDataDir, { recursive: true, force: true });
      } catch {
        /* ignore */
      }
    },
  };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function pressEscape(cdp) {
  await cdp.send("Input.dispatchKeyEvent", {
    type: "keyDown",
    key: "Escape",
    code: "Escape",
    windowsVirtualKeyCode: 27,
  });
  await cdp.send("Input.dispatchKeyEvent", {
    type: "keyUp",
    key: "Escape",
    code: "Escape",
    windowsVirtualKeyCode: 27,
  });
  await sleep(250);
}

async function clickSelector(cdp, selector) {
  const pos = await cdp.evalJson(`
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return null;
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return null;
    return [r.x + r.width / 2, r.y + r.height / 2];
  `);
  if (!pos) return false;
  await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: pos[0], y: pos[1] });
  await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: pos[0], y: pos[1], button: "left", clickCount: 1 });
  await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: pos[0], y: pos[1], button: "left", clickCount: 1 });
  return true;
}

async function ensureSettingsClosed(cdp, mode) {
  const isOpen = () =>
    cdp.evalJson(`
      const sel = ${JSON.stringify(
        mode === "live"
          ? "#csg-settings-dialog, [role='dialog'][data-testid*='settings']"
          : "[role='dialog']"
      )};
      const d = document.querySelector(sel);
      if (!d || d.hidden) return false;
      const r = d.getBoundingClientRect();
      return r.width > 120 && r.height > 120 && getComputedStyle(d).display !== "none" && getComputedStyle(d).visibility !== "hidden";
    `);
  if (!(await isOpen())) return false;
  await pressEscape(cdp);
  if (!(await isOpen())) return true;
  await cdp.evalJson(`
    const d = document.querySelector("#csg-settings-dialog, [role='dialog'][data-testid*='settings'], [role='dialog']");
    if (d) {
      const closeBtn = d.querySelector("button[aria-label*='Close'], button[title*='Close'], [data-testid*='close'], [data-settings-close]");
      if (closeBtn) closeBtn.click();
    }
    window.dispatchEvent(new CustomEvent("csg:close-settings"));
    return true;
  `);
  await sleep(300);
  if (await isOpen()) {
    await pressEscape(cdp);
    await sleep(200);
  }
  return true;
}

async function focusAuxSearchPill(cdp, mode) {
  const selector =
    mode === "live"
      ? '[data-testid="aux-pane-overview"] [data-aux-search="1"]'
      : 'input[placeholder*="Search"]';
  const clicked = await clickSelector(cdp, selector);
  await cdp.evalJson(`
    const inp = document.querySelector(${JSON.stringify(selector)});
    if (!inp) return false;
    inp.focus();
    return document.activeElement === inp;
  `);
  await sleep(150);
  return clicked;
}

async function ensureAuxPanelClosed(cdp, mode) {
  if (mode === "live") {
    const wasOpen = await cdp.evalJson(`
      const open =
        document.body.dataset.auxOpen === "true" ||
        Boolean(document.querySelector('[data-aux-pane-open="true"]')) ||
        Boolean(document.querySelector('#toggle-aux-sidebar[aria-expanded="true"]'));
      if (!open) return false;
      const btn = document.querySelector("#toggle-aux-sidebar");
      if (btn) {
        const r = btn.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) btn.click();
      }
      if (document.body.dataset.auxOpen === "true") {
        document.body.dataset.auxOpen = "false";
        if (btn) btn.setAttribute("aria-expanded", "false");
      }
      return true;
    `);
    if (wasOpen) await sleep(550);
    return wasOpen;
  }
  const wasOpen = await cdp.evalJson(`
    const btn = document.querySelector("[data-testid='toggle-aux-sidebar'], [data-testid='toggle-overview-panel'], [aria-label='Toggle Side Panel']");
    const open =
      Boolean(document.querySelector('[data-aux-pane-open="true"], [data-side-panel-open="true"]')) ||
      (btn && btn.getAttribute("aria-expanded") === "true");
    if (!open) return false;
    if (btn) btn.click();
    return true;
  `);
  if (wasOpen) await sleep(550);
  return wasOpen;
}

async function captureRefSurfaces(cdp, args, tmpDir) {
  const u = new URL(args.refUrl);
  const ls = findLiveLanguageServer(u.port || 36279);
  if (!ls) throw new Error("No live Antigravity language_server descriptor found under " + DAEMON_DIR);
  const token = await mintBootstrapToken(args.refUrl, ls.csrfToken);
  if (!token) throw new Error("Failed to mint bootstrapToken from " + args.refUrl);

  const bootUrl = `${u.origin}/?hostTheme=dark#t=${encodeURIComponent(token)}`;
  await cdp.send("Page.navigate", { url: bootUrl });

  for (let i = 0; i < 30; i++) {
    await sleep(400);
    const ready = await cdp.evalJson(`
      return document.querySelectorAll("[data-testid='new-conversation-button'], [data-testid='agent-input-box']").length >= 2;
    `);
    if (ready) break;
  }
  await sleep(1000);

  let modReport = null;
  if (args.injectLiveCss) {
    modReport = await injectAntigravityMods(cdp, { includeJs: true });
    await sleep(600);
  }

  const captured = {};
  for (const surf of args.surfaces) {
    const outPng = path.join(tmpDir, `ref_${surf}.png`);
    await pressEscape(cdp);
    if (surf !== "settings") {
      await ensureSettingsClosed(cdp, "ref");
    }
    if (surf === "home" || surf === "chat_thread" || surf === "settings") {
      await ensureAuxPanelClosed(cdp, "ref");
    }

    if (surf === "home") {
      await cdp.evalJson(`
        const btn = document.querySelector("[data-testid='new-conversation-button']");
        if (btn) btn.click();
        return Boolean(btn);
      `);
      await sleep(700);
    } else if (surf === "chat_thread") {
      await cdp.evalJson(`
        const rows = [...document.querySelectorAll("[data-testid='conversation-row-sidebar']")];
        let target = rows.find((r) => /cantseegravity/i.test(r.innerText || "")) || rows[0];
        if (target) {
          const inner = target.querySelector("button:not([data-testid='conversation-archive-button']):not([data-testid='conversation-kebab']), a") || target;
          inner.click();
        }
        return Boolean(target);
      `);
      for (let i = 0; i < 15; i++) {
        await sleep(350);
        const cnt = await cdp.evalJson(`return document.querySelectorAll("[data-testid='agent-response'], [data-testid='worked-for-collapsible']").length;`);
        if (cnt > 2) break;
      }
      await sleep(800);
    } else if (surf === "plugins") {
      await cdp.evalJson(`
        const btn = document.querySelector("[data-testid='plugins-button']");
        if (btn) btn.click();
        return Boolean(btn);
      `);
      await sleep(1000);
    } else if (surf === "automations") {
      await cdp.evalJson(`
        const btn = document.querySelector("[data-testid='automations-button']");
        if (btn) btn.click();
        return Boolean(btn);
      `);
      await sleep(1000);
    } else if (surf === "profile_dropdown") {
      await cdp.evalJson(`
        const btn = document.querySelector("[data-testid='new-conversation-button']");
        if (btn) btn.click();
        return true;
      `);
      await sleep(400);
      const clicked =
        (await clickSelector(cdp, "#agy-sidebar-profile-bar")) ||
        (await clickSelector(cdp, "[data-testid='sidebar-footer'] button")) ||
        (await clickSelector(cdp, "[data-testid='settings-button']"));
      await sleep(500);
      captured._profileClicked = clicked;
    } else if (surf === "settings") {
      await cdp.evalJson(`
        const btn = document.querySelector("[data-testid='settings-button']");
        if (btn) btn.click();
        else window.dispatchEvent(new KeyboardEvent("keydown", { key: ",", code: "Comma", ctrlKey: true, bubbles: true }));
        return true;
      `);
      await sleep(700);
    } else if (surf === "aux_panel") {
      await ensureSettingsClosed(cdp, "ref");
      await cdp.evalJson(`
        const homeBtn = document.querySelector("[data-testid='new-conversation-button']");
        if (homeBtn) homeBtn.click();
        return Boolean(homeBtn);
      `);
      await sleep(450);
      await cdp.evalJson(`
        const btn = document.querySelector("[data-testid='toggle-aux-sidebar'], [aria-label='Toggle Side Panel'], [data-testid='toggle-overview-panel']");
        if (btn) btn.click();
        return Boolean(btn);
      `);
      await sleep(650);
      await focusAuxSearchPill(cdp, "ref");
    } else if (surf === "context_menu") {
      await cdp.evalJson(`
        const row = document.querySelector("[data-testid='conversation-row-sidebar']");
        if (row) {
          const r = row.getBoundingClientRect();
          row.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: r.x + 24, clientY: r.y + 12, button: 2 }));
        }
        return Boolean(row);
      `);
      await sleep(500);
    }

    await cdp.screenshotPng(outPng);
    captured[surf] = outPng;
    if (surf === "aux_panel") {
      await ensureAuxPanelClosed(cdp, "ref");
    }
    await pressEscape(cdp);
  }
  return { lsVersion: ls.lsVersion || "2.43.1", captured, modReport };
}

async function captureLiveSurfaces(cdp, args, tmpDir) {
  const liveOrigin = new URL(args.liveUrl).origin;
  const captured = {};

  // Navigate to home first and wait for full devbox hydration
  await cdp.send("Page.navigate", { url: `${liveOrigin}/` });
  for (let i = 0; i < 25; i++) {
    await sleep(400);
    const ready = await cdp.evalJson(`
      return document.querySelectorAll("#csg-conversations-list [data-testid='conversation-row-sidebar']").length > 0 && Boolean(window.CSGChatRenderer);
    `);
    if (ready) break;
  }
  await sleep(1000);

  for (const surf of args.surfaces) {
    const outPng = path.join(tmpDir, `live_${surf}.png`);
    await pressEscape(cdp);
    if (surf !== "settings") {
      await ensureSettingsClosed(cdp, "live");
    }
    if (surf === "home" || surf === "chat_thread" || surf === "settings") {
      await ensureAuxPanelClosed(cdp, "live");
    }

    if (surf === "home") {
      await cdp.evalJson(`
        const btn = document.querySelector("#new-conversation-button");
        if (btn) btn.click();
        return Boolean(btn);
      `);
      await sleep(600);
    } else if (surf === "chat_thread") {
      await cdp.evalJson(`
        window.dispatchEvent(new CustomEvent("csg:open-conversation", { detail: { id: ${JSON.stringify(args.chat)} } }));
        return true;
      `);
      for (let i = 0; i < 20; i++) {
        await sleep(350);
        const cnt = await cdp.evalJson(`
          const slot = document.querySelector("#csg-slot-chat");
          return slot && !slot.classList.contains("hidden") ? slot.querySelectorAll("[data-testid='worked-for-collapsible'], [data-testid='agent-response'], .csg-live-chat-thread > *").length : 0;
        `);
        if (cnt > 4) break;
      }
      await sleep(900);
    } else if (surf === "plugins") {
      await cdp.evalJson(`
        const btn = document.querySelector("#plugins-button, [data-testid='plugins-button']");
        if (btn) btn.click();
        return Boolean(btn);
      `);
      await sleep(800);
    } else if (surf === "automations") {
      await cdp.evalJson(`
        const btn = document.querySelector("#automations-button, [data-testid='automations-button']");
        if (btn) btn.click();
        return Boolean(btn);
      `);
      await sleep(900);
    } else if (surf === "profile_dropdown") {
      await cdp.evalJson(`
        const btn = document.querySelector("#new-conversation-button");
        if (btn) btn.click();
        return true;
      `);
      await sleep(400);
      await cdp.evalJson(`
        const existing = document.getElementById("agy-account-menu");
        if (existing) existing.remove();
        const trigger = document.querySelector("#sidebar-account-footer-button, #agy-sidebar-profile-bar");
        if (trigger) trigger.scrollIntoView({ block: "nearest" });
        return Boolean(trigger);
      `);
      await sleep(150);
      const clicked =
        (await clickSelector(cdp, "#sidebar-account-footer-button")) ||
        (await clickSelector(cdp, "#agy-sidebar-profile-bar"));
      await sleep(300);
      let open = await cdp.evalJson(`
        const m = document.getElementById("agy-account-menu");
        if (!m || m.hidden) return false;
        const r = m.getBoundingClientRect();
        return r.width > 40 && r.height > 40 && getComputedStyle(m).display !== "none";
      `);
      if (!open) {
        await cdp.evalJson(`
          const trigger = document.querySelector("#sidebar-account-footer-button, #agy-sidebar-profile-bar");
          if (trigger) trigger.click();
          return Boolean(trigger);
        `);
        await sleep(350);
        open = await cdp.evalJson(`
          const m = document.getElementById("agy-account-menu");
          if (!m || m.hidden) return false;
          const r = m.getBoundingClientRect();
          return r.width > 40 && r.height > 40 && getComputedStyle(m).display !== "none";
        `);
      }
      captured._liveProfileOpen = { clicked, open };
      await sleep(250);
    } else if (surf === "settings") {
      await cdp.send("Input.dispatchKeyEvent", {
        type: "keyDown",
        modifiers: 2,
        key: ",",
        code: "Comma",
        windowsVirtualKeyCode: 188,
      });
      await cdp.send("Input.dispatchKeyEvent", {
        type: "keyUp",
        modifiers: 2,
        key: ",",
        code: "Comma",
        windowsVirtualKeyCode: 188,
      });
      await sleep(500);
      let settingsOpen = await cdp.evalJson(`
        const d = document.getElementById("csg-settings-dialog") || document.querySelector("[role='dialog'][data-testid*='settings']");
        if (!d || d.hidden) return false;
        const r = d.getBoundingClientRect();
        return r.width > 200 && r.height > 200 && getComputedStyle(d).display !== "none";
      `);
      if (!settingsOpen) {
        await cdp.evalJson(`
          window.dispatchEvent(new CustomEvent("csg:open-settings", { detail: { pane: "general", tab: "general" } }));
          return true;
        `);
        for (let i = 0; i < 12; i++) {
          await sleep(250);
          settingsOpen = await cdp.evalJson(`
            const d = document.getElementById("csg-settings-dialog") || document.querySelector("[role='dialog']");
            if (!d || d.hidden) return false;
            const r = d.getBoundingClientRect();
            return r.width > 200 && r.height > 200 && getComputedStyle(d).display !== "none";
          `);
          if (settingsOpen) break;
        }
      }
      captured._liveSettingsOpen = settingsOpen;
      await sleep(300);
    } else if (surf === "aux_panel") {
      await ensureSettingsClosed(cdp, "live");
      await cdp.evalJson(`
        if (document.body.dataset.csgDestination !== "NewRun") {
          const homeBtn = document.querySelector("#new-conversation-button");
          if (homeBtn) homeBtn.click();
        }
        return document.body.dataset.csgDestination || "";
      `);
      await sleep(450);
      const clicked = await clickSelector(cdp, "#toggle-aux-sidebar");
      if (!clicked) {
        await cdp.evalJson(`
          const btn = document.querySelector("#toggle-aux-sidebar");
          if (btn) btn.click();
          return Boolean(btn);
        `);
      }
      await sleep(650);
      await focusAuxSearchPill(cdp, "live");
    } else if (surf === "context_menu") {
      await cdp.evalJson(`
        const row = document.querySelector("#csg-conversations-list [data-testid='conversation-row-sidebar']");
        if (row) {
          const r = row.getBoundingClientRect();
          row.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: r.x + 24, clientY: r.y + 12, button: 2 }));
        }
        return Boolean(row);
      `);
      await sleep(500);
    }

    await cdp.screenshotPng(outPng);
    captured[surf] = outPng;
    if (surf === "aux_panel") {
      await ensureAuxPanelClosed(cdp, "live");
    }
    await pressEscape(cdp);
  }
  return captured;
}

function stitchPair(leftPng, rightPng, outPng, leftLabel, rightLabel) {
  const py = `
import sys, json
from PIL import Image, ImageDraw, ImageFont

left_p, right_p, out_p, left_lbl, right_lbl = sys.argv[1:6]
im_l = Image.open(left_p).convert("RGB")
im_r = Image.open(right_p).convert("RGB")
banner_h = 38
gap = 4
w = im_l.width + gap + im_r.width
h = banner_h + max(im_l.height, im_r.height)
canvas = Image.new("RGB", (w, h), (12, 16, 14))
draw = ImageDraw.Draw(canvas)

# Top label bars
draw.rectangle([0, 0, im_l.width, banner_h], fill=(24, 34, 29))
draw.rectangle([im_l.width + gap, 0, w, banner_h], fill=(38, 22, 22))
draw.rectangle([im_l.width, 0, im_l.width + gap, h], fill=(70, 82, 76))

try:
    font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 18)
except Exception:
    font = ImageFont.load_default()

draw.text((16, 9), left_lbl, fill=(235, 245, 238), font=font)
draw.text((im_l.width + gap + 16, 9), right_lbl, fill=(255, 232, 228), font=font)

canvas.paste(im_l, (0, banner_h))
canvas.paste(im_r, (im_l.width + gap, banner_h))
canvas.save(out_p, "PNG")

# Compute simple pixel MAE on overlapping dimensions for telemetry
cw = min(im_l.width, im_r.width)
ch = min(im_l.height, im_r.height)
small_l = im_l.crop((0, 0, cw, ch)).resize((360, 196))
small_r = im_r.crop((0, 0, cw, ch)).resize((360, 196))
pl = small_l.tobytes()
pr = small_r.tobytes()
diff = sum(abs(a - b) for a, b in zip(pl, pr)) / len(pl)
print(json.dumps({"width": w, "height": h, "mae_rgb": round(diff, 2)}))
`;
  const r = spawnSync("python3", ["-c", py, leftPng, rightPng, outPng, leftLabel, rightLabel], {
    encoding: "utf8",
  });
  if (r.status !== 0) {
    throw new Error(`Stitch failed for ${outPng}: ${r.stderr || r.stdout}`);
  }
  return JSON.parse(r.stdout.trim());
}

async function main() {
  const args = parseArgs(process.argv);
  fs.mkdirSync(args.out, { recursive: true });
  const tmpDir = `/tmp/csg-sbs-work-${process.pid}-${Date.now()}`;
  fs.mkdirSync(tmpDir, { recursive: true });

  const t0 = Date.now();
  const mark = (msg) => console.error(`[sbs +${((Date.now() - t0) / 1000).toFixed(1)}s] ${msg}`);
  const results = [];
  let lsVersion = "2.43.1";

  try {
    // 1. Capture real Antigravity (or reuse cached <surface>_ref.png)
    let refCaptured = {};
    let modReport = null;
    const missingRef = args.surfaces.filter((s) => !args.reuseRef || !fs.existsSync(path.join(args.out, `${s}_ref.png`)));
    if (missingRef.length === 0) {
      mark(`reusing cached ref PNGs for ${args.surfaces.join(",")}`);
      for (const surf of args.surfaces) {
        refCaptured[surf] = path.join(args.out, `${surf}_ref.png`);
      }
    } else {
      mark(`launching ref browser for ${missingRef.join(",")}`);
      const browser = await launchBrowser(args.width, args.height);
      try {
        const refRes = await captureRefSurfaces(browser.cdp, { ...args, surfaces: missingRef }, tmpDir);
        lsVersion = refRes.lsVersion;
        refCaptured = refRes.captured;
        modReport = refRes.modReport || null;
        for (const surf of args.surfaces) {
          if (!refCaptured[surf]) {
            const cached = path.join(args.out, `${surf}_ref.png`);
            if (fs.existsSync(cached)) refCaptured[surf] = cached;
          }
        }
        mark("ref capture done");
      } finally {
        browser.cleanup();
      }
    }

    // 2. Capture CantSeeGravity (fresh single browser instance, clean profile)
    let liveCaptured = {};
    {
      mark(`launching live browser for ${args.surfaces.join(",")}`);
      const browser = await launchBrowser(args.width, args.height);
      try {
        liveCaptured = await captureLiveSurfaces(browser.cdp, args, tmpDir);
        mark("live capture done");
      } finally {
        browser.cleanup();
      }
    }

    // 3. Save full-resolution per-side PNGs + stitch each surface horizontally
    for (const surf of args.surfaces) {
      const outPng = path.join(args.out, `${surf}.png`);
      const refFullPng = path.join(args.out, `${surf}_ref.png`);
      const liveFullPng = path.join(args.out, `${surf}_live.png`);
      if (refCaptured[surf] && fs.existsSync(refCaptured[surf]) && path.resolve(refCaptured[surf]) !== path.resolve(refFullPng)) {
        fs.copyFileSync(refCaptured[surf], refFullPng);
      }
      if (liveCaptured[surf] && fs.existsSync(liveCaptured[surf])) {
        fs.copyFileSync(liveCaptured[surf], liveFullPng);
      }
      const stats = stitchPair(
        refCaptured[surf],
        liveCaptured[surf],
        outPng,
        `REAL ANTIGRAVITY ${lsVersion} (${surf})`,
        `CANTSEEGRAVITY (${surf})`
      );
      results.push({
        surface: surf,
        path: path.relative(ROOT, outPng),
        refPath: path.relative(ROOT, refFullPng),
        livePath: path.relative(ROOT, liveFullPng),
        absPath: outPng,
        bytes: fs.statSync(outPng).size,
        width: stats.width,
        height: stats.height,
        maeRgb: stats.mae_rgb,
      });
    }

    const summary = {
      timestamp: new Date().toISOString(),
      refUrl: args.refUrl,
      liveUrl: args.liveUrl,
      chat: args.chat,
      viewport: { width: args.width, height: args.height },
      lsVersion,
      modReport,
      surfaces: results,
    };
    const summaryPath = path.join(args.out, "summary.json");
    fs.writeFileSync(summaryPath, JSON.stringify(summary, null, 2));
    console.log(
      `[side_by_side_review] surfaces=${results.length} out=${path.relative(ROOT, args.out)} summary=${path.relative(ROOT, summaryPath)}`
    );
    for (const r of results) {
      console.log(`  SBS ${r.surface.padEnd(18)} ${r.width}x${r.height} ${(r.bytes / 1024).toFixed(1)}KiB mae_rgb=${r.maeRgb} -> ${r.path}`);
    }
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  }
}

main().catch((err) => {
  console.error("[side_by_side_review] ERROR:", err && err.stack ? err.stack : err);
  process.exit(1);
});
