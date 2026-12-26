#!/usr/bin/env node
/**
 * Parity Engine - View State Driver (22 states).
 *
 * Drives a single headless Chromium instance (--disable-webgl, <200MB RAM,
 * <50MB disk, auto-cleaned /tmp/csg-eng-* profile) against either Antigravity
 * (`target: "ref"`, injecting real mods via `parity/scripts/inject_ag_mods.mjs`)
 * or CantSeeGravity (`target: "live"`), capturing full DOM + computed CSS
 * snapshots via `extractDomTree` from `parity/engine/dom_probe.mjs`.
 *
 * Writes JSON snapshots under `parity/engine/snapshots/{ref,live}/<state>.json`.
 * Zero external package dependencies; plain ASCII only.
 */
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { spawn } from "node:child_process";
import { pathToFileURL } from "node:url";
import { injectAntigravityMods } from "../scripts/inject_ag_mods.mjs";
import { extractDomTree } from "./dom_probe.mjs";

export const ROOT = "/home/dev/src/cantseegravity";
export const SNAPSHOT_ROOT = path.join(ROOT, "parity", "engine", "snapshots");
export const DAEMON_DIR = "/home/dev/.gemini/antigravity/daemon";
export const DEFAULT_REF_URL = "http://127.0.0.1:36279";
export const DEFAULT_LIVE_URL = "https://cantseegravity.int.eli.gift/";
export const DEFAULT_CHAT_ID = "c83b9aa3-e36d-495d-989c-24b829f94229";
export const DEFAULT_VIEWPORT = { width: 1829, height: 983 };
export const NARROW_VIEWPORT = { width: 1024, height: 983 };

export const VIEW_STATES = [
  "home",
  "chat_thread",
  "chat_narrow",
  "sidebar",
  "browser_tabstrip",
  "plugins_marketplace",
  "plugins_installed",
  "automations",
  "settings_general",
  "settings_appearance",
  "settings_usage",
  "aux_panel_launcher",
  "aux_panel_files",
  "aux_panel_review",
  "aux_panel_terminal",
  "overview_card",
  "search_palette",
  "profile_dropdown",
  "logo_dropdown",
  "titlebar_more_menu",
  "tabstrip_context_menu",
  "dot_hover_preview",
];

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function findBrowserBinary() {
  const candidates = [
    "/usr/bin/google-chrome-stable",
    "/home/dev/.cache/ms-playwright/chromium-1243/chrome-linux64/chrome",
    "/usr/bin/chromium",
    "/usr/bin/brave-browser-stable",
    "/opt/brave.com/brave/brave",
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  throw new Error("No Chromium/Chrome binary found");
}

function httpGetJson(urlStr, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    const req = http.get(urlStr, (res) => {
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => {
        try {
          resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
        } catch (err) {
          reject(err);
        }
      });
    });
    req.setTimeout(timeoutMs, () => {
      req.destroy(new Error(`HTTP timeout on ${urlStr}`));
    });
    req.on("error", reject);
  });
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

function findLiveLanguageServer(preferredPort = null) {
  if (!fs.existsSync(DAEMON_DIR)) return null;
  const files = fs
    .readdirSync(DAEMON_DIR)
    .filter((f) => /^ls_[0-9a-f]+\.json$/.test(f))
    .map((f) => path.join(DAEMON_DIR, f))
    .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
  const candidates = [];
  for (const fp of files) {
    try {
      const d = JSON.parse(fs.readFileSync(fp, "utf8"));
      if (d.httpPort && d.csrfToken) {
        candidates.push({
          file: fp,
          pid: d.pid,
          httpPort: Number(d.httpPort),
          csrfToken: d.csrfToken,
          lsVersion: d.lsVersion || "",
        });
      }
    } catch {
      /* ignore malformed */
    }
  }
  if (preferredPort) {
    const exact = candidates.find((c) => c.httpPort === Number(preferredPort));
    if (exact) return exact;
  }
  return candidates[0] || null;
}

async function mintBootstrapToken(port, csrfToken) {
  try {
    const res = await httpRequest(`http://127.0.0.1:${port}/auth/mint`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-codeium-csrf-token": csrfToken,
        "Content-Length": "2",
      },
      body: "{}",
    });
    if (res.status !== 200) return null;
    const j = JSON.parse(res.body.toString("utf8"));
    return j.token || j.bootstrapToken || j.bootstrap_token || null;
  } catch {
    return null;
  }
}

async function resolveRefNavigationUrl(inputUrl) {
  const base = buildBaseUrl(inputUrl);
  try {
    const u = new URL(base);
    if (u.hash && u.hash.includes("t=")) return base;
    if (u.hostname !== "127.0.0.1" && u.hostname !== "localhost") return base;
    const reqPort = u.port ? Number(u.port) : null;
    const ls = findLiveLanguageServer(reqPort);
    if (!ls) return base;
    const port = ls.httpPort || reqPort;
    const token = await mintBootstrapToken(port, ls.csrfToken);
    return token
      ? `http://127.0.0.1:${port}/?hostTheme=dark#t=${encodeURIComponent(token)}`
      : `http://127.0.0.1:${port}/?hostTheme=dark`;
  } catch {
    return base;
  }
}

async function waitForCdp(port) {
  for (let i = 0; i < 40; i++) {
    try {
      const list = await httpGetJson(`http://127.0.0.1:${port}/json/list`, 2000);
      const page = list.find((t) => t.type === "page" && t.webSocketDebuggerUrl);
      if (page) return page.webSocketDebuggerUrl;
    } catch {
      /* retry */
    }
    await sleep(250);
  }
  throw new Error(`CDP on port ${port} did not become ready`);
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
    this.ws.addEventListener("close", () => {
      for (const { reject } of this.pending.values()) {
        reject(new Error("CDP WebSocket closed"));
      }
      this.pending.clear();
    });
  }

  async send(method, params = {}, timeoutMs = 15000) {
    await this.ready;
    const id = ++this.seq;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          reject(new Error(`CDP timeout (${timeoutMs}ms) on ${method}`));
        }
      }, timeoutMs);
      this.pending.set(id, {
        resolve: (val) => {
          clearTimeout(timer);
          resolve(val);
        },
        reject: (err) => {
          clearTimeout(timer);
          reject(err);
        },
      });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async evalJson(fnBody, timeoutMs = 15000) {
    const res = await this.send(
      "Runtime.evaluate",
      {
        expression: `(async () => { ${fnBody} })()`,
        awaitPromise: true,
        returnByValue: true,
      },
      timeoutMs
    );
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.text || JSON.stringify(res.exceptionDetails));
    }
    return res.result ? res.result.value : null;
  }

  async pressKey(key, code, vk, modifiers = 0) {
    await this.send("Input.dispatchKeyEvent", {
      type: "keyDown",
      modifiers,
      key,
      code,
      windowsVirtualKeyCode: vk,
      nativeVirtualKeyCode: vk,
    });
    await this.send("Input.dispatchKeyEvent", {
      type: "keyUp",
      modifiers,
      key,
      code,
      windowsVirtualKeyCode: vk,
      nativeVirtualKeyCode: vk,
    });
  }

  async hoverPoint(x, y) {
    await this.send("Input.dispatchMouseEvent", {
      type: "mouseMoved",
      x: Math.round(x),
      y: Math.round(y),
      button: "none",
    });
  }

  async contextClickPoint(x, y) {
    const rx = Math.round(x);
    const ry = Math.round(y);
    await this.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: rx, y: ry });
    await this.send("Input.dispatchMouseEvent", {
      type: "mousePressed",
      x: rx,
      y: ry,
      button: "right",
      clickCount: 1,
    });
    await this.send("Input.dispatchMouseEvent", {
      type: "mouseReleased",
      x: rx,
      y: ry,
      button: "right",
      clickCount: 1,
    });
  }

  close() {
    try {
      this.ws.close();
    } catch {
      /* ignore */
    }
  }
}

export function sanitizeSnapshotUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return "";
  const sensitiveKeys = new Set([
    "t",
    "token",
    "access_token",
    "auth_token",
    "bootstrap_token",
    "csrf",
    "csrf_token",
    "session_token",
    "secret",
    "api_key",
  ]);
  try {
    const u = new URL(rawUrl);
    for (const key of [...u.searchParams.keys()]) {
      const lower = key.toLowerCase();
      if (sensitiveKeys.has(lower) || lower.includes("token") || lower.includes("secret") || lower.includes("csrf")) {
        u.searchParams.delete(key);
      }
    }
    if (u.hash) {
      if (/(?:^|[#&?])(t|token|access_token|auth_token|bootstrap_token|csrf|csrf_token|secret)=/i.test(u.hash)) {
        u.hash = "";
      }
    }
    return u.toString();
  } catch {
    return rawUrl
      .replace(/#(?:.*(?:^|[&?])(?:t|token|access_token|auth_token|bootstrap_token|csrf|csrf_token|secret)=.*|t=.*)$/i, "")
      .replace(/([?&])(t|token|access_token|auth_token|bootstrap_token|csrf|csrf_token|secret)=[^&#]*/gi, "$1")
      .replace(/[?&]+(?=#|$)/g, "")
      .replace(/\?&/g, "?")
      .replace(/&&+/g, "&");
  }
}

function buildBaseUrl(inputUrl) {
  try {
    const u = new URL(inputUrl);
    u.searchParams.delete("c");
    return u.toString();
  } catch {
    return inputUrl;
  }
}

function buildChatUrl(inputUrl, chatId, target) {
  if (target === "ref") return buildBaseUrl(inputUrl);
  try {
    const u = new URL(inputUrl);
    if (chatId) u.searchParams.set("c", chatId);
    return u.toString();
  } catch {
    return inputUrl.includes("?") ? `${inputUrl}&c=${chatId}` : `${inputUrl}?c=${chatId}`;
  }
}

async function setViewport(cdp, vp) {
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: vp.width,
    height: vp.height,
    deviceScaleFactor: 1,
    mobile: false,
  });
}

async function dismissTransientOverlays(cdp) {
  await cdp.pressKey("Escape", "Escape", 27);
  await sleep(120);
  await cdp.pressKey("Escape", "Escape", 27);
  await cdp.evalJson(`
    const closeBtn = document.getElementById("csg-settings-close")
      || document.querySelector("[data-testid='settings-close-button']");
    if (closeBtn) closeBtn.click();
    return true;
  `);
  await sleep(200);
}

async function ensureModsIfRef(cdp, target) {
  if (target !== "ref") return null;
  const res = await injectAntigravityMods(cdp, { includeJs: true });
  await sleep(600);
  return res;
}

async function waitForAppMount(cdp) {
  let last = { count: 0, buttons: 0 };
  for (let i = 0; i < 40; i++) {
    await sleep(400);
    const st = await cdp.evalJson(`
      const root = document.getElementById("root");
      return {
        count: root ? root.querySelectorAll("*").length : 0,
        buttons: document.querySelectorAll("button").length,
      };
    `);
    if (st) last = st;
    if (st && st.count > 80 && st.buttons > 5) break;
  }
  await sleep(1200);
  return last;
}

async function waitForShellHydration(cdp, wantChat = false) {
  await cdp.evalJson(`
    const wantChat = ${JSON.stringify(Boolean(wantChat))};
    const deadline = Date.now() + 5000;
    while (Date.now() < deadline) {
      const hasRow = Boolean(document.querySelector("[data-testid='conversation-row-sidebar']"));
      const hasResp = !wantChat || Boolean(
        document.querySelector("[data-testid='agent-response'], [data-testid='worked-for-collapsible'], [data-testid='user-message']")
      );
      if (hasRow && hasResp) break;
      await new Promise((r) => setTimeout(r, 200));
    }
    await new Promise((r) => setTimeout(r, 350));
    return true;
  `);
}

async function openChatThread(cdp, ctx) {
  if (ctx.target === "ref") {
    const clicked = await cdp.evalJson(`
      const wantId = ${JSON.stringify(ctx.chatId || null)};
      const rows = [...document.querySelectorAll("[data-testid='conversation-row-sidebar']")];
      let target = null;
      if (wantId) {
        target = rows.find((el) => (el.innerHTML || "").includes(wantId) || (el.getAttribute("data-conversation-id") || "") === wantId) || null;
      }
      if (!target) {
        target = rows.find((el) => {
          const r = el.getBoundingClientRect();
          const t = (el.innerText || "").trim();
          return r.width > 40 && r.height > 16 && /cantseegravity/i.test(t);
        }) || rows.find((el) => {
          const r = el.getBoundingClientRect();
          const t = (el.innerText || "").trim();
          return r.width > 40 && r.height > 16 && t.length > 0 && !/new conversation/i.test(t);
        }) || null;
      }
      if (target) {
        const innerBtn = target.querySelector("button:not([data-testid='conversation-archive-button']):not([data-testid='conversation-kebab']), a");
        const clickEl = innerBtn || target;
        clickEl.click();
        return { clicked: true, rowCount: rows.length };
      }
      return { clicked: false, rowCount: rows.length };
    `);
    if (clicked && clicked.clicked) {
      for (let i = 0; i < 20; i++) {
        await sleep(400);
        const turnCount = await cdp.evalJson(`
          return document.querySelectorAll("[data-testid='worked-for-collapsible'], [data-testid='user-message'], [data-testid='agent-response'], .inline-pill, [data-quotable-inline], .prose, .markdown-body").length;
        `);
        if (turnCount > 2) break;
      }
      await sleep(600);
    }
    await waitForShellHydration(cdp, true);
  } else {
    const chatUrl = buildChatUrl(ctx.url, ctx.chatId, ctx.target);
    await cdp.send("Page.navigate", { url: chatUrl });
    await waitForShellHydration(cdp, true);
  }
  ctx.inChat = true;
}

async function ensureHome(cdp, ctx) {
  await dismissTransientOverlays(cdp);
  await setViewport(cdp, ctx.viewport);
  const clicked = await cdp.evalJson(`
    const btn = document.querySelector("[data-testid='new-conversation-button'], #new-conversation-button");
    if (btn) {
      btn.click();
      return true;
    }
    return false;
  `);
  if (!clicked) {
    await cdp.send("Page.navigate", { url: ctx.navUrl || buildBaseUrl(ctx.url) });
    if (ctx.target === "ref") {
      await waitForAppMount(cdp);
    } else {
      await sleep(2000);
    }
    await ensureModsIfRef(cdp, ctx.target);
  }
  await waitForShellHydration(cdp, false);
  ctx.inChat = false;
}

async function openSettingsTab(cdp, tabName) {
  await dismissTransientOverlays(cdp);
  await cdp.pressKey(",", "Comma", 188, 2);
  await sleep(600);
  const opened = await cdp.evalJson(`
    const isDlgOpen = () => {
      const dlg = document.getElementById("csg-settings-dialog")
        || document.querySelector("[data-testid='settings-sidebar']");
      if (!dlg) return false;
      const r = dlg.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    };
    if (!isDlgOpen()) {
      const btn = document.getElementById("settings-button")
        || document.querySelector("[data-testid='settings-button']");
      if (btn) btn.click();
      else window.dispatchEvent(new CustomEvent("csg:open-settings", { detail: { tab: ${JSON.stringify(tabName.toLowerCase())} } }));
      await new Promise((r) => setTimeout(r, 900));
    }
    const lower = ${JSON.stringify(tabName.toLowerCase())};
    const exact = document.querySelector("[data-testid='settings-nav-item-" + ${JSON.stringify(tabName)} + "']")
      || document.querySelector("button[data-tab='" + lower + "']")
      || [...document.querySelectorAll("button")].find((b) => (b.textContent || "").trim().toLowerCase() === lower);
    if (exact) exact.click();
    await new Promise((r) => setTimeout(r, 450));
    return { open: isDlgOpen(), clickedTab: Boolean(exact) };
  `);
  return opened;
}

async function openAuxPanelTab(cdp, tabLabel) {
  await dismissTransientOverlays(cdp);
  return cdp.evalJson(`
    const toggle = document.getElementById("toggle-aux-sidebar")
      || document.querySelector("[data-testid='toggle-aux-sidebar']");
    const panel = document.getElementById("aux-side-panel")
      || document.querySelector("[data-testid='aux-pane-split']");
    const isOpen = document.body.dataset.auxOpen === "true"
      || Boolean(panel && panel.getBoundingClientRect().width > 120 && document.querySelector("[data-testid='side-panel-tab-strip-scroller']"));
    if (toggle && !isOpen) {
      toggle.click();
      await new Promise((r) => setTimeout(r, 450));
    }
    const wanted = ${JSON.stringify(tabLabel.toLowerCase())};
    let clickedTab = false;
    if (wanted !== "launcher") {
      const btns = [...document.querySelectorAll("#aux-side-panel button, [data-testid='aux-pane-split'] button, [data-testid^='overview-panel-row-']")];
      const match = btns.find((b) => {
        const tid = (b.getAttribute("data-testid") || "").toLowerCase();
        const txt = (b.textContent || "").trim().toLowerCase();
        return tid.includes(wanted) || txt === wanted || txt.startsWith(wanted + " ");
      });
      if (match) {
        match.click();
        clickedTab = true;
        await new Promise((r) => setTimeout(r, 400));
      }
    }
    return { auxOpen: document.body.dataset.auxOpen || null, clickedTab };
  `);
}

async function enterState(cdp, stateName, ctx) {
  let activeViewport = ctx.viewport;
  let diag = { state: stateName };

  switch (stateName) {
    case "home":
      await ensureHome(cdp, ctx);
      break;

    case "chat_thread":
      await dismissTransientOverlays(cdp);
      await setViewport(cdp, ctx.viewport);
      if (!ctx.inChat) await openChatThread(cdp, ctx);
      break;

    case "chat_narrow":
      await dismissTransientOverlays(cdp);
      if (!ctx.inChat) await openChatThread(cdp, ctx);
      activeViewport = NARROW_VIEWPORT;
      await setViewport(cdp, activeViewport);
      await sleep(400);
      break;

    case "sidebar":
      await setViewport(cdp, ctx.viewport);
      await dismissTransientOverlays(cdp);
      await waitForShellHydration(cdp, false);
      break;

    case "browser_tabstrip":
      await setViewport(cdp, ctx.viewport);
      await dismissTransientOverlays(cdp);
      diag = await cdp.evalJson(`
        const tabs = document.querySelectorAll("#agy-browser-tabstrip .agy-tab, [data-testid='side-panel-tab-strip-scroller'] [role='tab']");
        return { tabCount: tabs.length };
      `);
      break;

    case "plugins_marketplace":
      await setViewport(cdp, ctx.viewport);
      await dismissTransientOverlays(cdp);
      diag = await cdp.evalJson(`
        const btn = document.querySelector("[data-testid='plugins-button'], #plugins-button");
        if (btn) btn.click();
        await new Promise((r) => setTimeout(r, 600));
        const tab = document.querySelector("[data-testid='plugins-tab-browse']");
        if (tab) {
          tab.click();
          await new Promise((r) => setTimeout(r, 350));
        }
        return { clicked: Boolean(btn), browseTab: Boolean(tab) };
      `);
      ctx.inChat = false;
      break;

    case "plugins_installed":
      await setViewport(cdp, ctx.viewport);
      await dismissTransientOverlays(cdp);
      diag = await cdp.evalJson(`
        const btn = document.querySelector("[data-testid='plugins-button'], #plugins-button");
        if (btn && !document.querySelector("[data-testid='plugins-tab-installed']")) {
          btn.click();
          await new Promise((r) => setTimeout(r, 600));
        }
        const tab = document.querySelector("[data-testid='plugins-tab-installed']");
        if (tab) {
          tab.click();
          await new Promise((r) => setTimeout(r, 350));
        }
        return { installedTab: Boolean(tab) };
      `);
      ctx.inChat = false;
      break;

    case "automations":
      await setViewport(cdp, ctx.viewport);
      await dismissTransientOverlays(cdp);
      diag = await cdp.evalJson(`
        const btn = document.querySelector("[data-testid='automations-button'], #automations-button");
        if (btn) btn.click();
        const deadline = Date.now() + 2500;
        while (Date.now() < deadline) {
          if (document.querySelector("[data-testid='sidecars-view'], [data-testid='sidecar-list-empty']")) break;
          await new Promise((r) => setTimeout(r, 150));
        }
        await new Promise((r) => setTimeout(r, 300));
        return { clicked: Boolean(btn) };
      `);
      ctx.inChat = false;
      break;

    case "settings_general":
      await setViewport(cdp, ctx.viewport);
      diag = await openSettingsTab(cdp, "General");
      break;

    case "settings_appearance":
      await setViewport(cdp, ctx.viewport);
      diag = await openSettingsTab(cdp, "Appearance");
      break;

    case "settings_usage":
      await setViewport(cdp, ctx.viewport);
      diag = await openSettingsTab(cdp, "Usage");
      break;

    case "aux_panel_launcher":
      await setViewport(cdp, ctx.viewport);
      await ensureHome(cdp, ctx);
      diag = await openAuxPanelTab(cdp, "launcher");
      break;

    case "aux_panel_files":
      await setViewport(cdp, ctx.viewport);
      diag = await openAuxPanelTab(cdp, "files");
      break;

    case "aux_panel_review":
      await setViewport(cdp, ctx.viewport);
      diag = await openAuxPanelTab(cdp, "review");
      break;

    case "aux_panel_terminal":
      await setViewport(cdp, ctx.viewport);
      diag = await openAuxPanelTab(cdp, "terminal");
      break;

    case "overview_card":
      await setViewport(cdp, ctx.viewport);
      await dismissTransientOverlays(cdp);
      if (!ctx.inChat) await openChatThread(cdp, ctx);
      diag = await cdp.evalJson(`
        const host = document.getElementById("csg-floating-overview-host")
          || document.querySelector("[data-testid='overview-panel'], [data-testid='overview-panel-host-gutter']");
        if (!host || host.getBoundingClientRect().width === 0) {
          const tog = document.querySelector("[data-testid='toggle-overview-panel']");
          if (tog) {
            tog.click();
            await new Promise((r) => setTimeout(r, 400));
          }
        }
        const h2 = document.getElementById("csg-floating-overview-host")
          || document.querySelector("[data-testid='overview-panel'], [data-testid='overview-panel-host-gutter']");
        return { visible: Boolean(h2 && h2.getBoundingClientRect().width > 0) };
      `);
      break;

    case "search_palette":
      await setViewport(cdp, ctx.viewport);
      await dismissTransientOverlays(cdp);
      diag = await cdp.evalJson(`
        const btn = document.getElementById("sidebar-search-button")
          || document.querySelector("[data-testid='sidebar-search-button']");
        if (btn) {
          btn.click();
          await new Promise((r) => setTimeout(r, 400));
          return { method: "button" };
        }
        return { method: "shortcut" };
      `);
      if (diag && diag.method === "shortcut") {
        await cdp.pressKey("k", "KeyK", 75, 2);
        await sleep(400);
      }
      break;

    case "profile_dropdown":
      await setViewport(cdp, ctx.viewport);
      await dismissTransientOverlays(cdp);
      diag = await cdp.evalJson(`
        const btn = document.getElementById("sidebar-account-footer-button")
          || document.querySelector("[data-agy-account-anchor='1'], [data-testid='sidebar-profile-button']");
        if (btn) btn.click();
        await new Promise((r) => setTimeout(r, 400));
        return { clicked: Boolean(btn), open: Boolean(document.getElementById("agy-account-menu")) };
      `);
      break;

    case "logo_dropdown":
      await setViewport(cdp, ctx.viewport);
      await dismissTransientOverlays(cdp);
      diag = await cdp.evalJson(`
        const btn = document.getElementById("app-logo-menu-trigger")
          || document.getElementById("header-logo-button")
          || document.querySelector("[data-testid='app-logo-menu-trigger']");
        if (btn) btn.click();
        await new Promise((r) => setTimeout(r, 400));
        return { clicked: Boolean(btn) };
      `);
      break;

    case "titlebar_more_menu":
      await setViewport(cdp, ctx.viewport);
      await dismissTransientOverlays(cdp);
      if (!ctx.inChat) await openChatThread(cdp, ctx);
      diag = await cdp.evalJson(`
        const btn = document.querySelector("[data-testid='titlebar-more-actions'], #titlebar-more-actions");
        if (btn) btn.click();
        await new Promise((r) => setTimeout(r, 400));
        return { clicked: Boolean(btn) };
      `);
      break;

    case "tabstrip_context_menu":
      await setViewport(cdp, ctx.viewport);
      await dismissTransientOverlays(cdp);
      const pt = await cdp.evalJson(`
        const el = document.querySelector("#agy-browser-tabstrip .agy-tab")
          || document.querySelector("[data-testid='conversation-row-sidebar']");
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { x: r.x + Math.min(36, r.width / 2), y: r.y + r.height / 2, tag: el.tagName.toLowerCase() };
      `);
      if (pt) {
        await cdp.contextClickPoint(pt.x, pt.y);
        await sleep(450);
      }
      diag = { target: pt };
      break;

    case "dot_hover_preview":
      await setViewport(cdp, ctx.viewport);
      await dismissTransientOverlays(cdp);
      if (!ctx.inChat) await openChatThread(cdp, ctx);
      const dotPt = await cdp.evalJson(`
        const dot = document.querySelector("[data-testid='conversation-navigator-turn'], .csg-chat-timeline-dot");
        if (!dot) return null;
        const r = dot.getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
      `);
      if (dotPt) {
        await cdp.hoverPoint(dotPt.x, dotPt.y);
        await sleep(350);
      }
      diag = { dot: dotPt };
      break;

    default:
      throw new Error(`Unknown view state: ${stateName}`);
  }

  return { viewport: activeViewport, diag };
}

export async function captureAllStates({
  target = "live",
  url,
  chatId = DEFAULT_CHAT_ID,
  states = VIEW_STATES,
  viewport = DEFAULT_VIEWPORT,
  snapshotsDir,
  snapshotRoot = SNAPSHOT_ROOT,
} = {}) {
  const normalizedTarget = target === "ref" ? "ref" : "live";
  const resolvedUrl = url || (normalizedTarget === "ref" ? DEFAULT_REF_URL : DEFAULT_LIVE_URL);
  const selectedStates = Array.isArray(states) && states.length > 0 ? states : VIEW_STATES;
  for (const s of selectedStates) {
    if (!VIEW_STATES.includes(s)) {
      throw new Error(`Invalid state "${s}". Valid states: ${VIEW_STATES.join(", ")}`);
    }
  }

  const outDir = path.join(snapshotsDir || snapshotRoot, normalizedTarget);
  fs.mkdirSync(outDir, { recursive: true });

  const bin = findBrowserBinary();
  const port = 9450 + ((process.pid + Math.floor(Math.random() * 200)) % 350);
  const userDataDir = `/tmp/csg-eng-${process.pid}-${Date.now()}`;
  fs.mkdirSync(userDataDir, { recursive: true });

  const chromeFlags = [
    "--headless=new",
    "--disable-gpu",
    "--no-sandbox",
    "--disable-dev-shm-usage",
    "--no-first-run",
    "--no-default-browser-check",
    `--window-size=${viewport.width},${viewport.height}`,
    `--remote-debugging-port=${port}`,
    "--remote-allow-origins=*",
    `--user-data-dir=${userDataDir}`,
  ];
  if (normalizedTarget !== "ref") {
    chromeFlags.push("--disable-gpu-sandbox", "--disable-webgl");
  }
  chromeFlags.push("about:blank");

  const browserProc = spawn(bin, chromeFlags, { stdio: "ignore" });

  let cdp = null;
  const results = {};
  const navUrl = normalizedTarget === "ref"
    ? await resolveRefNavigationUrl(resolvedUrl)
    : buildBaseUrl(resolvedUrl);
  const ctx = {
    target: normalizedTarget,
    url: sanitizeSnapshotUrl(buildBaseUrl(resolvedUrl)),
    navUrl,
    chatId,
    viewport,
    inChat: false,
  };

  try {
    const wsUrl = await waitForCdp(port);
    cdp = new CdpClient(wsUrl);
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await setViewport(cdp, viewport);

    await cdp.send("Page.navigate", { url: navUrl });
    await waitForAppMount(cdp);
    await ensureModsIfRef(cdp, normalizedTarget);
    await waitForShellHydration(cdp, false);

    for (const stateName of selectedStates) {
      const startedAt = Date.now();
      try {
        const { viewport: activeVp, diag } = await enterState(cdp, stateName, ctx);
        const tree = await extractDomTree(cdp, {
          state: stateName,
          target: normalizedTarget,
          viewport: activeVp,
        });
        const treePayload = tree && typeof tree === "object" && !Array.isArray(tree) ? { ...tree } : { elements: tree || [] };
        const safeSnapshotUrl = sanitizeSnapshotUrl(treePayload.url || ctx.url);
        delete treePayload.url;
        const capturedCount = Array.isArray(treePayload.elements) ? treePayload.elements.length : 0;
        const captureComplete = capturedCount >= 25;
        const snapshot = {
          capturedAt: new Date().toISOString(),
          target: normalizedTarget,
          chatId,
          state: stateName,
          viewport: activeVp,
          durationMs: Date.now() - startedAt,
          captureComplete,
          diag,
          ...treePayload,
          url: safeSnapshotUrl,
        };
        const outPath = path.join(outDir, `${stateName}.json`);
        fs.writeFileSync(outPath, JSON.stringify(snapshot, null, 2));
        results[stateName] = {
          ok: true,
          captureComplete,
          path: outPath,
          elementCount: capturedCount,
          durationMs: snapshot.durationMs,
        };
      } catch (err) {
        results[stateName] = {
          ok: false,
          error: err && err.message ? err.message : String(err),
          durationMs: Date.now() - startedAt,
        };
      }
    }

    return {
      target: normalizedTarget,
      url: resolvedUrl,
      chatId,
      outDir,
      captured: Object.values(results).filter((r) => r.ok).length,
      failed: Object.values(results).filter((r) => !r.ok).length,
      results,
    };
  } finally {
    if (cdp) cdp.close();
    try {
      browserProc.kill("SIGKILL");
    } catch {
      /* ignore */
    }
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  }
}

function parseCliArgs(argv) {
  const args = {
    target: "live",
    url: null,
    chatId: DEFAULT_CHAT_ID,
    states: VIEW_STATES,
  };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--target" && argv[i + 1]) args.target = argv[++i];
    else if (a === "--url" && argv[i + 1]) args.url = argv[++i];
    else if (a === "--chat" && argv[i + 1]) args.chatId = argv[++i];
    else if (a === "--states" && argv[i + 1]) {
      args.states = argv[++i].split(",").map((s) => s.trim()).filter(Boolean);
    }
  }
  return args;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const cli = parseCliArgs(process.argv);
  const targets = cli.target === "both" ? ["ref", "live"] : [cli.target];
  (async () => {
    for (const t of targets) {
      const summary = await captureAllStates({
        target: t,
        url: cli.target === "both" ? undefined : cli.url,
        chatId: cli.chatId,
        states: cli.states,
      });
      console.log(
        `[view_states] target=${summary.target} captured=${summary.captured} failed=${summary.failed} outDir=${path.relative(ROOT, summary.outDir)}`
      );
    }
  })().catch((err) => {
    console.error("[view_states] ERROR:", err && err.stack ? err.stack : String(err));
    process.exit(1);
  });
}
