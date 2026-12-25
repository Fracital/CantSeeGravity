#!/usr/bin/env node
/**
 * Live DOM + Computed Style Diff Verifier.
 *
 * Diffs a live CantSeeGravity URL (default https://cantseegravity.int.eli.gift/)
 * against the verbatim Antigravity surfaces captured in `parity/dom/live_rip/`.
 * Prints every structural (`data-testid`, tag), class-list, and computed-style
 * mismatch, and writes `parity/verify/dom_diff_report.json`.
 *
 * Zero npm dependencies; pure Node.js ESM + native WebSocket.
 */
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { spawn } from "node:child_process";

const ROOT = "/home/dev/src/cantseegravity";
const RIP_DIR = path.join(ROOT, "parity", "dom", "live_rip");
const REPORT_PATH = path.join(ROOT, "parity", "verify", "dom_diff_report.json");
const DEFAULT_URL = "https://cantseegravity.int.eli.gift/";
const DEFAULT_CHAT_ID = "c83b9aa3-e36d-495d-989c-24b829f94229";
const VIEWPORT = { width: 1829, height: 983 };

const CHECKED_STYLES = [
  "display",
  "position",
  "flexDirection",
  "alignItems",
  "justifyContent",
  "borderRadius",
  "borderTop",
  "borderRight",
  "borderBottom",
  "borderLeft",
  "backgroundColor",
  "color",
  "fontSize",
  "fontWeight",
  "lineHeight",
  "backdropFilter",
  "boxShadow",
];

function parseArgs(argv) {
  const args = {
    url: DEFAULT_URL,
    chatId: DEFAULT_CHAT_ID,
    ripDir: RIP_DIR,
    report: REPORT_PATH,
    maxMismatches: 200,
    openSurfaces: true,
    rawChat: false,
  };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--url" && argv[i + 1]) args.url = argv[++i];
    else if (a === "--chat" && argv[i + 1]) args.chatId = argv[++i];
    else if ((a === "--rip-dir" || a === "--ref") && argv[i + 1]) args.ripDir = path.resolve(argv[++i]);
    else if (a === "--report" && argv[i + 1]) args.report = path.resolve(argv[++i]);
    else if (a === "--max" && argv[i + 1]) args.maxMismatches = Number(argv[++i]) || 200;
    else if (a === "--no-open") args.openSurfaces = false;
    else if (a === "--raw-chat") args.rawChat = true;
  }
  return args;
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
  throw new Error("No Chromium/Brave binary found");
}

function httpGetJson(urlStr) {
  return new Promise((resolve, reject) => {
    http
      .get(urlStr, (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => {
          try {
            resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
          } catch (e) {
            reject(e);
          }
        });
      })
      .on("error", reject);
  });
}

async function waitForCdp(port) {
  for (let i = 0; i < 40; i++) {
    try {
      const list = await httpGetJson(`http://127.0.0.1:${port}/json/list`);
      const page = list.find((t) => t.type === "page" && t.webSocketDebuggerUrl);
      if (page) return page.webSocketDebuggerUrl;
    } catch {
      /* retry */
    }
    await new Promise((r) => setTimeout(r, 250));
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
        resolve: (v) => {
          clearTimeout(timer);
          resolve(v);
        },
        reject: (e) => {
          clearTimeout(timer);
          reject(e);
        },
      });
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
  close() {
    try {
      this.ws.close();
    } catch {
      /* ignore */
    }
  }
}

function loadRefNodesByTestId(ripDir) {
  const indexFile = path.join(ripDir, "index.json");
  if (!fs.existsSync(indexFile)) {
    throw new Error(`Missing ${indexFile}; run parity/scripts/dump_live_ag_dom.mjs first`);
  }
  const idx = JSON.parse(fs.readFileSync(indexFile, "utf8"));
  const bySurface = {};
  for (const s of idx.surfaces || []) {
    const fp = path.join(ripDir, `${s.surface}.json`);
    if (!fs.existsSync(fp)) continue;
    const data = JSON.parse(fs.readFileSync(fp, "utf8"));
    const testidMap = new Map();
    for (const item of data.items || []) {
      for (const node of item.nodes || []) {
        if (node.testid && !testidMap.has(node.testid)) {
          testidMap.set(node.testid, node);
        }
      }
    }
    bySurface[s.surface] = {
      matchedRoots: data.matchedRoots,
      testidNodes: Object.fromEntries(testidMap.entries()),
    };
  }
  return { index: idx, bySurface };
}

function diffSurface(surfaceName, refTestidNodes, liveTestidNodes) {
  const missingTestids = [];
  const tagMismatches = [];
  const classMismatches = [];
  const styleMismatches = [];
  let matchedCount = 0;

  for (const [tid, refNode] of Object.entries(refTestidNodes)) {
    const liveNode = liveTestidNodes[tid];
    if (!liveNode) {
      missingTestids.push({
        surface: surfaceName,
        testid: tid,
        refTag: refNode.tag,
        refClasses: refNode.classList || [],
        refRect: refNode.rect,
      });
      continue;
    }
    matchedCount++;
    if (refNode.tag !== liveNode.tag) {
      tagMismatches.push({
        surface: surfaceName,
        testid: tid,
        refTag: refNode.tag,
        liveTag: liveNode.tag,
      });
    }
    const refCls = new Set(refNode.classList || []);
    const liveCls = new Set(liveNode.classList || []);
    const missingClasses = [...refCls].filter((c) => !liveCls.has(c));
    const extraClasses = [...liveCls].filter((c) => !refCls.has(c));
    if (missingClasses.length > 0 || extraClasses.length > 0) {
      classMismatches.push({
        surface: surfaceName,
        testid: tid,
        missingClasses: missingClasses.slice(0, 12),
        extraClasses: extraClasses.slice(0, 12),
      });
    }
    const styleDiffs = {};
    for (const k of CHECKED_STYLES) {
      const rv = (refNode.style || {})[k] ?? "";
      const lv = (liveNode.style || {})[k] ?? "";
      if (rv !== lv) {
        styleDiffs[k] = { ref: rv, live: lv };
      }
    }
    if (Object.keys(styleDiffs).length > 0) {
      styleMismatches.push({
        surface: surfaceName,
        testid: tid,
        diffs: styleDiffs,
      });
    }
  }

  return {
    surface: surfaceName,
    refTestids: Object.keys(refTestidNodes).length,
    matchedCount,
    missingTestids,
    tagMismatches,
    classMismatches,
    styleMismatches,
  };
}

const SNAPSHOT_JS = `
  const styleKeys = ${JSON.stringify(CHECKED_STYLES)};
  function round2(n) { return Math.round(n * 100) / 100; }
  const out = {};
  for (const el of document.querySelectorAll("[data-testid]")) {
    const tid = el.getAttribute("data-testid");
    if (!tid || out[tid]) continue;
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    const style = {};
    for (const k of styleKeys) style[k] = cs[k];
    out[tid] = {
      tag: el.tagName.toLowerCase(),
      id: el.id || null,
      testid: tid,
      classList: typeof el.className === "string" ? el.className.trim().split(/\\s+/).filter(Boolean) : [],
      rect: [round2(r.x), round2(r.y), round2(r.width), round2(r.height)],
      style,
    };
  }
  return out;
`;

function buildChatUrl(baseUrl, chatId) {
  try {
    const u = new URL(baseUrl);
    if (!u.searchParams.get("c") && chatId) u.searchParams.set("c", chatId);
    return u.toString();
  } catch {
    return baseUrl.includes("?") ? `${baseUrl}&c=${chatId}` : `${baseUrl}?c=${chatId}`;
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

async function main() {
  const args = parseArgs(process.argv);
  const { bySurface } = loadRefNodesByTestId(args.ripDir);

  const bin = findBrowserBinary();
  const port = 9350 + (process.pid % 400);
  const userDataDir = `/tmp/csg-dom-diff-${process.pid}`;
  fs.mkdirSync(userDataDir, { recursive: true });
  const browserProc = spawn(
    bin,
    [
      "--headless=new",
      "--disable-gpu",
      "--disable-gpu-sandbox",
      "--disable-webgl",
      "--no-sandbox",
      "--disable-dev-shm-usage",
      "--no-first-run",
      "--no-default-browser-check",
      `--window-size=${VIEWPORT.width},${VIEWPORT.height}`,
      `--remote-debugging-port=${port}`,
      "--remote-allow-origins=*",
      `--user-data-dir=${userDataDir}`,
      "about:blank",
    ],
    { stdio: "ignore" }
  );

  let cdp = null;
  try {
    const wsUrl = await waitForCdp(port);
    cdp = new CdpClient(wsUrl);
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: VIEWPORT.width,
      height: VIEWPORT.height,
      deviceScaleFactor: 1,
      mobile: false,
    });

    const baseUrl = buildBaseUrl(args.url);
    const chatUrl = buildChatUrl(args.url, args.chatId);

    await cdp.send("Page.navigate", { url: baseUrl });
    await new Promise((r) => setTimeout(r, 2500));

    const baseNodes = (await cdp.evalJson(SNAPSHOT_JS)) || {};
    const liveBySurface = {};
    const openDiagnostics = {};

    for (const name of Object.keys(bySurface)) {
      liveBySurface[name] = { ...baseNodes };
    }

    if (args.openSurfaces) {
      // 1. chat_thread: open target conversation ?c=<chatId> and wait for hydration
      await cdp.send("Page.navigate", { url: chatUrl });
      await cdp.evalJson(`
        const deadline = Date.now() + 5000;
        while (Date.now() < deadline) {
          const hasRow = Boolean(document.querySelector("[data-testid='conversation-row-sidebar']"));
          const hasResp = Boolean(document.querySelector("[data-testid='agent-response'], [data-testid='worked-for-collapsible']"));
          if (hasRow && hasResp) break;
          await new Promise((r) => setTimeout(r, 200));
        }
        await new Promise((r) => setTimeout(r, 400));
        return true;
      `);
      const chatNodes = (await cdp.evalJson(SNAPSHOT_JS)) || {};
      liveBySurface.chat_thread = { ...baseNodes, ...chatNodes };
      if (liveBySurface.sidebar) liveBySurface.sidebar = { ...baseNodes, ...chatNodes };
      if (liveBySurface.composer) liveBySurface.composer = { ...baseNodes, ...chatNodes };
      openDiagnostics.chat_thread = {
        url: chatUrl,
        testidsCaptured: Object.keys(chatNodes).length,
      };

      // 2. aux_panel: open right aux panel
      const auxDiag = await cdp.evalJson(`
        const btn = document.getElementById("toggle-aux-sidebar")
          || document.querySelector("[data-testid='toggle-aux-sidebar']");
        if (btn && document.body.dataset.auxOpen !== "true") btn.click();
        await new Promise((r) => setTimeout(r, 700));
        const panel = document.getElementById("aux-side-panel")
          || document.querySelector("[data-testid='aux-pane-split']");
        return {
          clicked: Boolean(btn),
          auxOpen: document.body.dataset.auxOpen || null,
          panelVisible: Boolean(panel && panel.getBoundingClientRect().width > 0),
        };
      `);
      const auxNodes = (await cdp.evalJson(SNAPSHOT_JS)) || {};
      liveBySurface.aux_panel = { ...baseNodes, ...chatNodes, ...auxNodes };
      openDiagnostics.aux_panel = { ...auxDiag, testidsCaptured: Object.keys(auxNodes).length };

      // 3. settings: focus inside aux panel first, test Ctrl+, and fall back to csg:open-settings
      await cdp.evalJson(`
        const auxFocus = document.querySelector("#aux-side-panel button, #aux-side-panel input, #aux-side-panel [tabindex]");
        if (auxFocus) auxFocus.focus();
        return document.activeElement ? (document.activeElement.id || document.activeElement.tagName) : null;
      `);
      await cdp.send("Input.dispatchKeyEvent", {
        type: "keyDown",
        modifiers: 2,
        key: ",",
        code: "Comma",
        windowsVirtualKeyCode: 188,
        nativeVirtualKeyCode: 188,
      });
      await cdp.send("Input.dispatchKeyEvent", {
        type: "keyUp",
        modifiers: 2,
        key: ",",
        code: "Comma",
        windowsVirtualKeyCode: 188,
        nativeVirtualKeyCode: 188,
      });
      await new Promise((r) => setTimeout(r, 900));

      const settingsDiag = await cdp.evalJson(`
        const isDialogOpen = () => {
          const dlg = document.getElementById("csg-settings-dialog");
          if (!dlg) return false;
          const r = dlg.getBoundingClientRect();
          const cs = getComputedStyle(dlg);
          return r.width > 0 && r.height > 0 && cs.display !== "none" && cs.visibility !== "hidden";
        };
        const openedByCtrlComma = isDialogOpen();
        let openedByFallback = false;
        if (!openedByCtrlComma) {
          window.dispatchEvent(new CustomEvent("csg:open-settings", { detail: { tab: "general" } }));
          await new Promise((r) => setTimeout(r, 1200));
          openedByFallback = isDialogOpen();
        }
        const searchInput = document.querySelector("[data-testid='settings-search-input'], #csg-settings-search");
        if (searchInput) {
          searchInput.focus();
          searchInput.value = "a";
          searchInput.dispatchEvent(new Event("input", { bubbles: true }));
          await new Promise((r) => setTimeout(r, 300));
        }
        return {
          openedByCtrlComma,
          openedByFallback,
          open: isDialogOpen(),
          activeTag: document.activeElement ? (document.activeElement.id || document.activeElement.tagName) : null,
        };
      `);
      const settingsNodes = (await cdp.evalJson(SNAPSHOT_JS)) || {};
      liveBySurface.settings = { ...baseNodes, ...settingsNodes };
      openDiagnostics.settings = { ...settingsDiag, testidsCaptured: Object.keys(settingsNodes).length };

      // 3b. usage: click Usage tab inside Settings modal
      const usageDiag = await cdp.evalJson(`
        const tab = document.querySelector("[data-testid='settings-nav-item-Usage'], button[data-tab='usage']");
        if (tab) tab.click();
        await new Promise((r) => setTimeout(r, 700));
        return {
          clicked: Boolean(tab),
          hasQuotaPanel: Boolean(document.querySelector("[data-testid='model-quota-panel'], [data-testid='models-quota-section']")),
        };
      `);
      const usageNodes = (await cdp.evalJson(SNAPSHOT_JS)) || {};
      liveBySurface.usage = { ...baseNodes, ...settingsNodes, ...usageNodes };
      openDiagnostics.usage = { ...usageDiag, testidsCaptured: Object.keys(usageNodes).length };

      // Close settings before dropdowns/context_menus
      await cdp.evalJson(`
        const closeBtn = document.getElementById("csg-settings-close");
        if (closeBtn) closeBtn.click();
        await new Promise((r) => setTimeout(r, 300));
      `);

      // 4. dropdowns: open account popover, model picker, project/branch picker
      const dropdownMerged = { ...baseNodes, ...settingsNodes };
      const ddDiag = { opened: [] };
      const dropdownTriggers = [
        { name: "account", sel: "#sidebar-account-footer-button" },
        { name: "model", sel: "[data-testid='model-selector-trigger'], [aria-label^='Select model']" },
        { name: "project", sel: "[data-testid='project-selector-trigger'], #csg-workspace-picker" },
        { name: "branch", sel: "[data-testid='branch-pill-trigger'], #csg-branch-picker" },
      ];
      for (const trig of dropdownTriggers) {
        const clicked = await cdp.evalJson(`
          const el = document.querySelector(${JSON.stringify(trig.sel)});
          if (!el) return false;
          el.click();
          await new Promise((r) => setTimeout(r, 350));
          return true;
        `);
        if (clicked) {
          ddDiag.opened.push(trig.name);
          const snap = (await cdp.evalJson(SNAPSHOT_JS)) || {};
          Object.assign(dropdownMerged, snap);
          await cdp.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
          await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
          await new Promise((r) => setTimeout(r, 200));
        }
      }
      liveBySurface.dropdowns = dropdownMerged;
      openDiagnostics.dropdowns = ddDiag;

      // 5. context_menus: right-click sidebar conversation row or click kebab
      const ctxDiag = await cdp.evalJson(`
        const row = document.querySelector("[data-testid='conversation-row-sidebar']");
        const kebab = document.querySelector("[data-testid='conversation-kebab']");
        let method = "none";
        if (row) {
          const r = row.getBoundingClientRect();
          row.dispatchEvent(new MouseEvent("contextmenu", {
            bubbles: true,
            cancelable: true,
            button: 2,
            clientX: Math.round(r.x + Math.min(40, r.width / 2)),
            clientY: Math.round(r.y + r.height / 2),
          }));
          method = "contextmenu";
        } else if (kebab) {
          kebab.click();
          method = "kebab";
        }
        await new Promise((r) => setTimeout(r, 450));
        const hasPopup = Boolean(document.querySelector("[data-testid='context-menu-popup'], [role='menu']"));
        if (!hasPopup && kebab && method !== "kebab") {
          kebab.click();
          method = "contextmenu+kebab";
          await new Promise((r) => setTimeout(r, 450));
        }
        return {
          method,
          hasRow: Boolean(row),
          hasKebab: Boolean(kebab),
          hasPopup: Boolean(document.querySelector("[data-testid='context-menu-popup'], [role='menu']")),
        };
      `);
      const ctxNodes = (await cdp.evalJson(SNAPSHOT_JS)) || {};
      liveBySurface.context_menus = { ...baseNodes, ...ctxNodes };
      openDiagnostics.context_menus = { ...ctxDiag, testidsCaptured: Object.keys(ctxNodes).length };

      // Close context menu
      await cdp.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
      await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
      await new Promise((r) => setTimeout(r, 200));

      // 6. titlebar_more_menu: click [data-testid="titlebar-more-actions"]
      const moreDiag = await cdp.evalJson(`
        const btn = document.querySelector("[data-testid='titlebar-more-actions']");
        if (btn) btn.click();
        await new Promise((r) => setTimeout(r, 400));
        return {
          clicked: Boolean(btn),
          hasMarkRead: Boolean(document.querySelector("[data-testid='titlebar-mark-read-menu-item']")),
          hasPluginsTrigger: Boolean(document.querySelector("[data-testid='plugins-submenu-trigger']")),
        };
      `);
      const moreNodes = (await cdp.evalJson(SNAPSHOT_JS)) || {};
      liveBySurface.titlebar_more_menu = { ...baseNodes, ...moreNodes };
      openDiagnostics.titlebar_more_menu = { ...moreDiag, testidsCaptured: Object.keys(moreNodes).length };

      await cdp.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
      await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
      await new Promise((r) => setTimeout(r, 200));

      // 7. plugins: click [data-testid="plugins-button"]
      const pluginsDiag = await cdp.evalJson(`
        const btn = document.querySelector("[data-testid='plugins-button']");
        if (btn) btn.click();
        await new Promise((r) => setTimeout(r, 600));
        return {
          clicked: Boolean(btn),
          hasView: Boolean(document.getElementById("csg-plugins-view")),
        };
      `);
      const pluginsNodes = (await cdp.evalJson(SNAPSHOT_JS)) || {};
      liveBySurface.plugins = { ...baseNodes, ...pluginsNodes };
      openDiagnostics.plugins = { ...pluginsDiag, testidsCaptured: Object.keys(pluginsNodes).length };

      // 8. automations: click [data-testid="automations-button"]
      const autoDiag = await cdp.evalJson(`
        const btn = document.querySelector("[data-testid='automations-button']");
        if (btn) btn.click();
        const deadline = Date.now() + 2500;
        while (Date.now() < deadline) {
          if (document.querySelector("[data-testid='sidecars-view']")) break;
          await new Promise((r) => setTimeout(r, 150));
        }
        await new Promise((r) => setTimeout(r, 300));
        return {
          clicked: Boolean(btn),
          hasSidecarsView: Boolean(document.querySelector("[data-testid='sidecars-view']")),
          hasEmpty: Boolean(document.querySelector("[data-testid='sidecar-list-empty']")),
        };
      `);
      const autoNodes = (await cdp.evalJson(SNAPSHOT_JS)) || {};
      liveBySurface.automations = { ...baseNodes, ...autoNodes };
      openDiagnostics.automations = { ...autoDiag, testidsCaptured: Object.keys(autoNodes).length };
    }

    const surfaceReports = [];
    let totalRef = 0;
    let totalMatched = 0;
    let totalMissing = 0;
    let totalTagDiff = 0;
    let totalClassDiff = 0;
    let totalStyleDiff = 0;

    for (const [surfaceName, refInfo] of Object.entries(bySurface)) {
      const rep = diffSurface(surfaceName, refInfo.testidNodes, liveBySurface[surfaceName] || {});
      surfaceReports.push(rep);
      totalRef += rep.refTestids;
      totalMatched += rep.matchedCount;
      totalMissing += rep.missingTestids.length;
      totalTagDiff += rep.tagMismatches.length;
      totalClassDiff += rep.classMismatches.length;
      totalStyleDiff += rep.styleMismatches.length;
    }

    const report = {
      checkedAt: new Date().toISOString(),
      liveUrl: args.url,
      chatUrl,
      openSurfaces: args.openSurfaces,
      rawChat: args.rawChat,
      openDiagnostics,
      ripDir: path.relative(ROOT, args.ripDir),
      totals: {
        surfaces: surfaceReports.length,
        refTestids: totalRef,
        matchedTestids: totalMatched,
        missingTestids: totalMissing,
        tagMismatches: totalTagDiff,
        classMismatches: totalClassDiff,
        styleMismatches: totalStyleDiff,
      },
      surfaces: surfaceReports,
    };

    if (args.rawChat) {
      const refHtmlPath = path.join(args.ripDir, "chat_thread.html");
      const refJsonPath = path.join(args.ripDir, "chat_thread.json");
      const refHtml = fs.existsSync(refHtmlPath) ? fs.readFileSync(refHtmlPath, "utf8") : "";
      const refJson = fs.existsSync(refJsonPath) ? JSON.parse(fs.readFileSync(refJsonPath, "utf8")) : null;

      await cdp.send("Page.navigate", { url: chatUrl });
      await new Promise((r) => setTimeout(r, 3500));

      const liveRawChat = await cdp.evalJson(`
        const styleKeys = ${JSON.stringify(CHECKED_STYLES)};
        const chatRoot =
          document.querySelector("[data-testid='conversation-view']") ||
          document.querySelector("#csg-slot-chat") ||
          document.querySelector("main") ||
          document.body;
        const html = chatRoot ? chatRoot.outerHTML : "";
        const markers = {
          hasOpenSwarmUi: html.includes("Open the Swarm UI"),
          hasSidecarLink: html.includes("sidecar://") || Boolean(chatRoot.querySelector("[data-sidecar-uri]")),
          hasConversationNavigator: Boolean(document.querySelector("[data-testid='conversation-navigator']")),
          hasWorkedForCollapsible: Boolean(document.querySelector("[data-testid='worked-for-collapsible']")),
          hasOverviewPanel: Boolean(document.querySelector("[data-testid='overview-panel']")),
          hasSubagentNode: Boolean(document.querySelector("[data-testid='subagent-node']")),
          hasLoadOlderBtn: Boolean(document.querySelector("[data-testid='load-older-messages-button']")),
          hasUserMessage: Boolean(document.querySelector("[data-testid='user-message']")),
          hasAgentResponse: Boolean(document.querySelector("[data-testid='agent-response']")),
          hasInlinePill: Boolean(document.querySelector(".inline-pill")),
        };
        const keySelectors = [
          "[data-testid='conversation-view']",
          "[data-testid='conversation-navigator']",
          "[data-testid='worked-for-collapsible']",
          "[data-testid='overview-panel']",
          "[data-testid='subagent-node']",
          "[data-testid='load-older-messages-button']",
          "[data-testid='user-message']",
          "[data-testid='user-message-bubble']",
          "[data-testid='agent-response']",
          ".inline-pill",
        ];
        const liveNodes = {};
        for (const sel of keySelectors) {
          const el = document.querySelector(sel);
          if (!el) continue;
          const r = el.getBoundingClientRect();
          const cs = getComputedStyle(el);
          const style = {};
          for (const k of styleKeys) style[k] = cs[k];
          liveNodes[sel] = {
            tag: el.tagName.toLowerCase(),
            classList: typeof el.className === "string" ? el.className.trim().split(/\\s+/).filter(Boolean) : [],
            rect: [Math.round(r.x * 100) / 100, Math.round(r.y * 100) / 100, Math.round(r.width * 100) / 100, Math.round(r.height * 100) / 100],
            style,
          };
        }
        return { htmlLen: html.length, markers, liveNodes };
      `);

      const refMarkers = {
        hasOpenSwarmUi: refHtml.includes("Open the Swarm UI"),
        hasSidecarLink: refHtml.includes("sidecar://"),
        hasConversationNavigator: refHtml.includes("conversation-navigator"),
        hasWorkedForCollapsible: refHtml.includes("worked-for-collapsible"),
        hasOverviewPanel: refHtml.includes("overview-panel"),
        hasSubagentNode: refHtml.includes("subagent-node"),
        hasLoadOlderBtn: refHtml.includes("load-older-messages-button"),
        hasUserMessage: refHtml.includes("user-message"),
        hasAgentResponse: refHtml.includes("agent-response"),
        hasInlinePill: refHtml.includes("inline-pill"),
      };
      const markerDiffs = [];
      for (const [k, rv] of Object.entries(refMarkers)) {
        const lv = Boolean(liveRawChat && liveRawChat.markers && liveRawChat.markers[k]);
        if (rv !== lv) markerDiffs.push({ marker: k, ref: rv, live: lv });
      }
      const refNodeMap = {};
      if (refJson && Array.isArray(refJson.items)) {
        for (const it of refJson.items) {
          for (const n of it.nodes || []) {
            if (n.testid && !refNodeMap[`[data-testid='${n.testid}']`]) {
              refNodeMap[`[data-testid='${n.testid}']`] = n;
            }
            if ((n.classList || []).includes("inline-pill") && !refNodeMap[".inline-pill"]) {
              refNodeMap[".inline-pill"] = n;
            }
          }
        }
      }
      const rawNodeDiffs = [];
      for (const [sel, refN] of Object.entries(refNodeMap)) {
        if (!liveRawChat || !liveRawChat.liveNodes) continue;
        if (![
          "[data-testid='conversation-view']",
          "[data-testid='conversation-navigator']",
          "[data-testid='worked-for-collapsible']",
          "[data-testid='overview-panel']",
          "[data-testid='subagent-node']",
          "[data-testid='load-older-messages-button']",
          "[data-testid='user-message']",
          "[data-testid='user-message-bubble']",
          "[data-testid='agent-response']",
          ".inline-pill",
        ].includes(sel)) continue;
        const liveN = liveRawChat.liveNodes[sel];
        if (!liveN) {
          rawNodeDiffs.push({ selector: sel, status: "missing", refTag: refN.tag, refClasses: refN.classList || [] });
          continue;
        }
        const refCls = new Set(refN.classList || []);
        const liveCls = new Set(liveN.classList || []);
        const missingClasses = [...refCls].filter((c) => !liveCls.has(c));
        const extraClasses = [...liveCls].filter((c) => !refCls.has(c));
        const styleDiffs = {};
        for (const k of CHECKED_STYLES) {
          const rv = (refN.style || {})[k] ?? "";
          const lv = (liveN.style || {})[k] ?? "";
          if (rv !== lv) styleDiffs[k] = { ref: rv, live: lv };
        }
        if (refN.tag !== liveN.tag || missingClasses.length || extraClasses.length || Object.keys(styleDiffs).length) {
          rawNodeDiffs.push({
            selector: sel,
            status: "diff",
            refTag: refN.tag,
            liveTag: liveN.tag,
            missingClasses: missingClasses.slice(0, 12),
            extraClasses: extraClasses.slice(0, 12),
            styleDiffKeys: Object.keys(styleDiffs),
          });
        }
      }
      report.rawChatDiff = {
        refHtmlBytes: Buffer.byteLength(refHtml, "utf8"),
        liveHtmlBytes: liveRawChat ? liveRawChat.htmlLen : 0,
        refMarkers,
        liveMarkers: liveRawChat ? liveRawChat.markers : {},
        markerDiffs,
        nodeDiffs: rawNodeDiffs,
      };
      console.log(
        `[verify_dom_diff --raw-chat] chatUrl=${chatUrl} refHtmlBytes=${report.rawChatDiff.refHtmlBytes} liveHtmlBytes=${report.rawChatDiff.liveHtmlBytes} markerDiffs=${markerDiffs.length} nodeDiffs=${rawNodeDiffs.length}`
      );
      for (const md of markerDiffs) {
        console.log(`  RAW_MARKER ${md.marker} ref=${md.ref} live=${md.live}`);
      }
      for (const nd of rawNodeDiffs) {
        if (nd.status === "missing") {
          console.log(`  RAW_MISSING ${nd.selector} ref=<${nd.refTag}>`);
        } else {
          console.log(
            `  RAW_DIFF    ${nd.selector} tag=${nd.refTag}->${nd.liveTag} missingCls=${JSON.stringify(nd.missingClasses)} extraCls=${JSON.stringify(nd.extraClasses)} styleKeys=${nd.styleDiffKeys.join(",")}`
          );
        }
      }
    }

    fs.writeFileSync(args.report, JSON.stringify(report, null, 2));

    console.log(
      `[verify_dom_diff] url=${args.url} open=${args.openSurfaces} surfaces=${report.totals.surfaces} ref_testids=${totalRef} matched=${totalMatched} missing=${totalMissing} tag_diff=${totalTagDiff} class_diff=${totalClassDiff} style_diff=${totalStyleDiff}`
    );
    for (const rep of surfaceReports) {
      console.log(
        `  SURFACE ${rep.surface.padEnd(14)} ref=${String(rep.refTestids).padStart(2)} matched=${String(rep.matchedCount).padStart(2)} missing=${String(rep.missingTestids.length).padStart(2)} tag=${rep.tagMismatches.length} cls=${rep.classMismatches.length} sty=${rep.styleMismatches.length}`
      );
    }
    if (args.openSurfaces) {
      console.log(`  OPEN_DIAG ${JSON.stringify(openDiagnostics)}`);
    }
    let printed = 0;
    for (const rep of surfaceReports) {
      for (const m of rep.missingTestids) {
        if (printed++ >= args.maxMismatches) break;
        console.log(`  MISSING [${rep.surface}] data-testid="${m.testid}" ref=<${m.refTag}> rect=${JSON.stringify(m.refRect)}`);
      }
      for (const t of rep.tagMismatches) {
        if (printed++ >= args.maxMismatches) break;
        console.log(`  TAG     [${rep.surface}] data-testid="${t.testid}" ref=<${t.refTag}> live=<${t.liveTag}>`);
      }
      for (const c of rep.classMismatches) {
        if (printed++ >= args.maxMismatches) break;
        console.log(
          `  CLASS   [${rep.surface}] data-testid="${c.testid}" missing=${JSON.stringify(c.missingClasses)} extra=${JSON.stringify(c.extraClasses)}`
        );
      }
      for (const s of rep.styleMismatches) {
        if (printed++ >= args.maxMismatches) break;
        console.log(`  STYLE   [${rep.surface}] data-testid="${s.testid}" keys=${Object.keys(s.diffs).join(",")}`);
      }
    }
    console.log(`[verify_dom_diff] report=${path.relative(ROOT, args.report)}`);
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

main().catch((err) => {
  console.error("[verify_dom_diff] ERROR:", err && err.stack ? err.stack : String(err));
  process.exit(1);
});
