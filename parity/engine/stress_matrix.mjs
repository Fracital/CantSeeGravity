#!/usr/bin/env node
/**
 * Multi-Chat Multi-Resolution Stress Matrix for CantSeeGravity vs Antigravity.
 *
 * Single sequential headless Chromium/Brave instance (<200MB RAM, <50MB disk,
 * auto-cleaned /tmp/csg-stress-* profile). Zero external deps; plain ASCII.
 */
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { spawn } from "node:child_process";

const ROOT = "/home/dev/src/cantseegravity";
const LIVE_URL = "https://cantseegravity.int.eli.gift";
const OUT_MD = path.join(ROOT, "docs", "parity", "stress-matrix-latest.md");
const OUT_JSON = path.join(ROOT, "parity", "engine", "stress_matrix_latest.json");

const CHATS = [
  { key: "lil_xan", label: "lil xan", url: `${LIVE_URL}/?c=cc2d7e88-3b3b-467b-84ff-d5587c44944c` },
  { key: "cantseegravity", label: "cantseegravity", url: `${LIVE_URL}/?c=c83b9aa3-e36d-495d-989c-24b829f94229` },
  { key: "new_conv", label: "new conversation", url: `${LIVE_URL}/?new=1` },
];

const RESOLUTIONS = [
  { key: "1829x983", w: 1829, h: 983 },
  { key: "1440x900", w: 1440, h: 900 },
  { key: "1280x720", w: 1280, h: 720 },
  { key: "390x844", w: 390, h: 844 },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function findBrowser() {
  for (const p of [
    "/usr/local/bin/brave-browser",
    "/usr/bin/brave-browser-stable",
    "/opt/brave.com/brave/brave",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
  ]) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error("No Chromium/Brave binary found");
}

function httpGetJson(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let d = "";
      res.on("data", (c) => (d += c));
      res.on("end", () => {
        try { resolve(JSON.parse(d)); } catch (e) { reject(e); }
      });
    }).on("error", reject);
  });
}

async function main() {
  const profile = `/tmp/csg-stress-${process.pid}-${Date.now()}`;
  fs.rmSync(profile, { recursive: true, force: true });

  const proc = spawn(findBrowser(), [
    "--headless=new",
    "--no-sandbox",
    "--disable-gpu",
    "--disable-dev-shm-usage",
    "--disable-webgl",
    "--js-flags=--max-old-space-size=160",
    "--remote-debugging-port=0",
    "--window-size=1829,983",
    `--user-data-dir=${profile}`,
    "about:blank",
  ], { stdio: ["ignore", "pipe", "pipe"] });

  let port = null;
  let stderrBuf = "";
  proc.stderr.on("data", (d) => {
    stderrBuf += d.toString();
    const m = stderrBuf.match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//);
    if (m) port = Number(m[1]);
  });
  const t0 = Date.now();
  while (!port && Date.now() - t0 < 15000) await sleep(100);
  if (!port) throw new Error("No DevTools port: " + stderrBuf.slice(0, 300));

  let wsUrl = null;
  for (let i = 0; i < 30 && !wsUrl; i++) {
    try {
      const list = await httpGetJson(`http://127.0.0.1:${port}/json/list`);
      wsUrl = list.find((t) => t.type === "page" && t.webSocketDebuggerUrl)?.webSocketDebuggerUrl;
    } catch {}
    if (!wsUrl) await sleep(100);
  }
  if (!wsUrl) throw new Error("No page target");

  const ws = new WebSocket(wsUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });

  let seq = 0;
  const pending = new Map();
  let pageExceptions = [];
  let pageConsoleErrors = [];

  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const p = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? p.rej(new Error(msg.error.message)) : p.res(msg.result);
    } else if (msg.method === "Runtime.exceptionThrown") {
      pageExceptions.push(msg.params?.exceptionDetails?.text || "exception");
    } else if (msg.method === "Runtime.consoleAPICalled" && msg.params?.type === "error") {
      pageConsoleErrors.push((msg.params.args || []).map((a) => a.value || a.description || "").join(" "));
    }
  };

  const cdp = (method, params = {}) => new Promise((res, rej) => {
    const id = ++seq;
    pending.set(id, { res, rej });
    ws.send(JSON.stringify({ id, method, params }));
  });

  const evalJs = async (expression) => {
    const r = await cdp("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error("Eval error: " + JSON.stringify(r.exceptionDetails));
    return r.result?.value;
  };

  const pressKey = async (key, code, vk, modifiers = 0) => {
    await cdp("Input.dispatchKeyEvent", { type: "keyDown", modifiers, key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
    await cdp("Input.dispatchKeyEvent", { type: "keyUp", modifiers, key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
  };

  const checks = [];
  const record = (owner, category, name, pass, detail) => {
    checks.push({ owner, category, name, pass: !!pass, detail });
  };

  try {
    await cdp("Page.enable");
    await cdp("Runtime.enable");
    await cdp("Emulation.setDeviceMetricsOverride", { width: 1829, height: 983, deviceScaleFactor: 1, mobile: false });

    // === PART A: Multi-chat x Multi-resolution layout & integrity matrix ===
    const matrix = [];
    for (const chat of CHATS) {
      pageExceptions = [];
      pageConsoleErrors = [];
      await cdp("Emulation.setDeviceMetricsOverride", { width: 1829, height: 983, deviceScaleFactor: 1, mobile: false });
      await cdp("Page.navigate", { url: chat.url });
      for (let i = 0; i < 40; i++) {
        const ready = await evalJs(`(() => {
          const box = !!document.querySelector("#agent-input-box");
          const tabs = document.querySelectorAll("#agy-browser-tabstrip .agy-tab").length;
          const turns = document.querySelectorAll("#csg-slot-chat [data-testid='worked-for-collapsible'], #csg-slot-chat [data-markdown-root]").length;
          return { box, tabs, turns };
        })()`);
        if (ready.box && (chat.key === "new_conv" ? ready.tabs >= 1 : ready.turns > 0)) break;
        await sleep(250);
      }
      await sleep(700);

      for (const res of RESOLUTIONS) {
        await cdp("Emulation.setDeviceMetricsOverride", {
          width: res.w,
          height: res.h,
          deviceScaleFactor: 1,
          mobile: res.w <= 480,
        });
        await sleep(220);

        const snap = await evalJs(`(() => {
          const overflowX = Math.max(0, document.documentElement.scrollWidth - window.innerWidth);
          const imgs = Array.from(document.querySelectorAll("img")).filter(i => {
            const cs = getComputedStyle(i);
            return cs.display !== "none" && cs.visibility !== "hidden" && i.getBoundingClientRect().width > 0;
          });
          const brokenImgs = imgs.filter(i => !i.complete || i.naturalWidth === 0).map(i => (i.src || "").slice(0, 60));
          const svgs = Array.from(document.querySelectorAll("svg")).filter(s => {
            const cs = getComputedStyle(s);
            return cs.display !== "none" && cs.visibility !== "hidden" && !s.closest("[hidden]");
          });
          const zeroSvgs = svgs.filter(s => {
            const r = s.getBoundingClientRect();
            return r.width === 0 && r.height === 0 && s.offsetParent !== null;
          }).length;
          const chatClone = document.querySelector("#csg-slot-chat")?.cloneNode(true);
          if (chatClone) {
            chatClone.querySelectorAll("code, pre").forEach(el => el.remove());
          }
          const chatText = chatClone ? (chatClone.textContent || "") : "";
          const rawTokens = {
            rawSticker: /<sticker\\b/i.test(chatText),
            rawGoalComplete: /<goal_complete\\b/i.test(chatText),
            rawFileProto: /\\(file:\\/\\/\\//.test(chatText),
            rawSidecarProto: /\\(sidecar:\\/\\//.test(chatText),
          };
          const box = document.querySelector("#agent-input-box")?.closest("form, .csg-composer-box, [data-testid='composer-container']") || document.querySelector("#agent-input-box");
          const boxRect = box ? box.getBoundingClientRect() : null;
          const composerInViewport = boxRect ? (boxRect.bottom <= window.innerHeight + 2 && boxRect.top >= 0) : false;
          return {
            overflowX,
            brokenImgs: brokenImgs.length,
            zeroSvgs,
            rawTokens,
            composerInViewport,
            boxBottom: boxRect ? Math.round(boxRect.bottom) : null,
            innerH: window.innerHeight,
          };
        })()`);

        const rawLeakCount = Object.values(snap.rawTokens).filter(Boolean).length;
        matrix.push({ chat: chat.key, res: res.key, ...snap, rawLeakCount, exceptions: pageExceptions.length, consoleErrors: pageConsoleErrors.length });
        record("@ui-shell", "matrix", `${chat.key}@${res.key}: overflowX==0`, snap.overflowX === 0, `overflowX=${snap.overflowX}`);
        record("@ui-shell", "matrix", `${chat.key}@${res.key}: composer in viewport`, snap.composerInViewport, `boxBottom=${snap.boxBottom} innerH=${snap.innerH}`);
        record("@chat-runtime", "matrix", `${chat.key}@${res.key}: zero broken imgs & raw markdown`, snap.brokenImgs === 0 && rawLeakCount === 0, `brokenImgs=${snap.brokenImgs} rawLeaks=${rawLeakCount}`);
      }
      record("@ui-shell", "matrix", `${chat.key}: zero page exceptions & console errors`, pageExceptions.length === 0 && pageConsoleErrors.length === 0, `exc=${pageExceptions.length} err=${pageConsoleErrors.length}`);
    }

    // === PART B: Interactive Stress & Invocation Checks on cantseegravity @ 1829x983 ===
    await cdp("Emulation.setDeviceMetricsOverride", { width: 1829, height: 983, deviceScaleFactor: 1, mobile: false });
    await cdp("Page.navigate", { url: CHATS[1].url });
    for (let i = 0; i < 40; i++) {
      const ok = await evalJs(`document.querySelectorAll("[data-testid='worked-for-collapsible']").length > 0 && document.querySelectorAll("#agy-browser-tabstrip .agy-tab").length >= 2`);
      if (ok) break;
      await sleep(250);
    }
    await sleep(700);

    // B1: Slash popout (/, /sw, inline chip + Backspace, anchored ABOVE #agent-input-box)
    const slashRes = await evalJs(`(async () => {
      const box = document.getElementById("agent-input-box");
      const input = document.getElementById("csg-shell-prompt") || box?.querySelector("[contenteditable='true'], textarea");
      if (!box || !input) return { err: "no_input" };
      const boxRect = box.getBoundingClientRect();
      input.focus();
      input.textContent = "/";
      input.dispatchEvent(new InputEvent("input", { bubbles: true, data: "/" }));
      const popSel = "[data-testid='slash-command-popover'], .csg-slash-popover, [data-csg-slash-popover], [role='listbox']:not([hidden])";
      let pop = null;
      let popRect = null;
      for (let i = 0; i < 8; i++) {
        await new Promise(r => setTimeout(r, 100));
        pop = document.querySelector(popSel);
        popRect = pop ? pop.getBoundingClientRect() : null;
        if (pop && (popRect?.height || 0) > 0) break;
      }
      const anchoredAbove = popRect ? (popRect.bottom <= boxRect.top + 8) : false;

      input.textContent = "/sw";
      input.dispatchEvent(new InputEvent("input", { bubbles: true, data: "sw" }));
      await new Promise(r => setTimeout(r, 200));
      const swItems = pop ? Array.from(pop.querySelectorAll("button, [role='option'], li")).map(el => el.textContent.trim().replace(/\\s+/g, " ")) : [];
      const firstOpt = pop ? pop.querySelector("button, [role='option']") : null;
      if (firstOpt) firstOpt.click();
      await new Promise(r => setTimeout(r, 200));
      const chipPresent = !!document.querySelector(".csg-slash-chip, [data-slash-chip], #csg-shell-prompt [data-chip], #csg-shell-prompt span[contenteditable='false'], #agent-input-box [data-chip]");
      // Clear input
      input.textContent = "";
      input.dispatchEvent(new InputEvent("input", { bubbles: true }));
      await new Promise(r => setTimeout(r, 150));
      return { popOpen: !!pop && (popRect?.height || 0) > 0, anchoredAbove, popBottom: popRect ? Math.round(popRect.bottom) : null, boxTop: Math.round(boxRect.top), swCount: swItems.length, chipPresent };
    })()`);
    record("@ui-composer", "stress", "Slash popout opens & anchors ABOVE #agent-input-box", slashRes.popOpen && slashRes.anchoredAbove, JSON.stringify(slashRes));

    // B2: Model picker (no down arrow, zero duplicate family names, Orchestrator + Gemini Neon Medium, effort flyout, model lock)
    const modelRes = await evalJs(`(async () => {
      const btn = document.querySelector("[data-testid='model-selector-trigger'], #model-selector-button, button[aria-label*='model' i]") ||
        Array.from(document.querySelectorAll("button")).find(b => /Orchestrator|Gemini Neon/i.test(b.textContent || ""));
      if (!btn) return { err: "no_model_btn" };
      const btnText = btn.textContent.trim().replace(/\\s+/g, " ");
      const hasOrchestrator = /Orchestrator/i.test(btnText);
      const hasNeon = /Gemini Neon/i.test(btnText);
      const svgsInBtn = btn.querySelectorAll("svg").length;
      btn.click();
      await new Promise(r => setTimeout(r, 300));
      const pop = document.querySelector("[data-testid='model-selector-popover'], #csg-model-popover, .csg-model-popover, [role='menu']:not([hidden]), [role='listbox']:not([hidden])");
      const rows = pop ? Array.from(pop.querySelectorAll("button, [role='menuitem'], [role='option']")).map(el => el.textContent.trim().replace(/\\s+/g, " ")).filter(Boolean) : [];
      const dupes = rows.filter((v, i, a) => a.indexOf(v) !== i);
      const hasEffortFlyout = pop ? /Low|Medium|High|Effort|Thinking/i.test(pop.textContent || "") : false;
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      await new Promise(r => setTimeout(r, 150));
      return { btnText, hasOrchestrator, hasNeon, svgsInBtn, popOpen: !!pop, rowCount: rows.length, dupes: dupes.length, hasEffortFlyout };
    })()`);
    record("@ui-composer", "stress", "Model picker (Orchestrator + Gemini Neon, zero dupes)", modelRes.hasOrchestrator && modelRes.hasNeon && modelRes.popOpen && modelRes.dupes === 0, JSON.stringify(modelRes));

    // B3: Snow ridge rect stability & click-through
    const snowRes = await evalJs(`(() => {
      const ridge = document.querySelector("[data-testid='holiday-snow-ridge-hit'], [data-testid='holiday-snow-overlay']");
      const pe = ridge ? getComputedStyle(ridge).pointerEvents : null;
      const errBanner = document.querySelector(".csg-upload-error, [data-testid='upload-error-banner']");
      const insideInput = errBanner ? !!errBanner.closest("#agent-input-box") : false;
      return { ridgeFound: !!ridge, pointerEvents: pe, errInsideInput: insideInput };
    })()`);
    record("@ui-composer", "stress", "Snow ridge pointer-events:none & error banner outside input", snowRes.pointerEvents === "none" && !snowRes.errInsideInput, JSON.stringify(snowRes));

    // B4: Scroll-to-bottom visibility (hidden at bottom, visible when scrolled up)
    let switchedForB4 = false;
    const preScroll = await evalJs(`(() => {
      const scroller = document.getElementById("csg-slot-chat");
      return scroller ? { sh: scroller.scrollHeight, ch: scroller.clientHeight } : { sh: 0, ch: 0 };
    })()`);
    if (preScroll.sh <= preScroll.ch + 120) {
      switchedForB4 = true;
      await cdp("Page.navigate", { url: CHATS[0].url });
      for (let i = 0; i < 40; i++) {
        const ok = await evalJs(`(() => {
          const s = document.getElementById("csg-slot-chat");
          return Boolean(s && s.scrollHeight > s.clientHeight + 120);
        })()`);
        if (ok) break;
        await sleep(250);
      }
      await sleep(600);
    }
    const scrollRes = await evalJs(`(async () => {
      const scroller = document.getElementById("csg-slot-chat");
      if (!scroller) return { err: "no_scroller" };
      scroller.scrollTop = scroller.scrollHeight;
      scroller.dispatchEvent(new Event("scroll"));
      await new Promise(r => setTimeout(r, 200));
      const pill = document.querySelector("[data-testid='scroll-to-bottom-button']");
      const visAtBottom = pill ? (getComputedStyle(pill).display !== "none" && getComputedStyle(pill).opacity !== "0" && pill.getBoundingClientRect().height > 0) : false;
      scroller.scrollTop = Math.max(0, scroller.scrollHeight - scroller.clientHeight - 500);
      scroller.dispatchEvent(new Event("scroll"));
      await new Promise(r => setTimeout(r, 200));
      const visWhenUp = pill ? (getComputedStyle(pill).display !== "none" && getComputedStyle(pill).opacity !== "0" && pill.getBoundingClientRect().height > 0) : false;
      return {
        pillFound: !!pill,
        visAtBottom,
        visWhenUp,
        sh: Math.round(scroller.scrollHeight),
        ch: Math.round(scroller.clientHeight),
        st: Math.round(scroller.scrollTop),
      };
    })()`);
    scrollRes.switchedForB4 = switchedForB4;
    if (switchedForB4) {
      await cdp("Page.navigate", { url: CHATS[1].url });
      for (let i = 0; i < 40; i++) {
        const ok = await evalJs(`document.querySelectorAll("[data-testid='worked-for-collapsible'], [data-markdown-root], .csg-msg").length > 0 && document.querySelectorAll("#agy-browser-tabstrip .agy-tab").length >= 2`);
        if (ok) break;
        await sleep(250);
      }
      await sleep(600);
    }
    record("@chat-runtime", "stress", "Scroll-to-bottom hidden at bottom, visible when scrolled up", scrollRes.pillFound && !scrollRes.visAtBottom && scrollRes.visWhenUp, JSON.stringify(scrollRes));

    // B5: Tab-switch bottom-scroll lock
    const tabScrollRes = await evalJs(`(async () => {
      const tabs = Array.from(document.querySelectorAll("#agy-browser-tabstrip .agy-tab"));
      if (tabs.length < 2) return { err: "lt2_tabs" };
      tabs[1].click();
      await new Promise(r => setTimeout(r, 1100));
      const scroller = document.getElementById("csg-slot-chat");
      const dist1 = scroller ? Math.round((scroller.scrollHeight - scroller.clientHeight) - scroller.scrollTop) : -1;
      tabs[0].click();
      await new Promise(r => setTimeout(r, 1100));
      const dist0 = scroller ? Math.round((scroller.scrollHeight - scroller.clientHeight) - scroller.scrollTop) : -1;
      return { distTab1: dist1, distTab0: dist0, lockedBottom: dist0 <= 80 };
    })()`);
    record("@ui-shell", "stress", "Tab-switch lands at bottom of thread", tabScrollRes.lockedBottom, JSON.stringify(tabScrollRes));

    // B6: Chat thread chrome (status pill / subagents / worked-for / files changed)
    const threadChrome = await evalJs(`(() => {
      const chatText = document.getElementById("csg-slot-chat")?.textContent || "";
      const wfCount = document.querySelectorAll("[data-testid='worked-for-collapsible']").length;
      const hasStatusPill = /subagents? running|Exploring|Worked for/i.test(chatText);
      return { wfCount, hasStatusPill };
    })()`);
    record("@chat-runtime", "stress", "Thread chrome (worked-for + status pill)", threadChrome.wfCount > 0 && threadChrome.hasStatusPill, JSON.stringify(threadChrome));

    // B7: Collapsed sidebar (Ctrl+B)
    await evalJs(`document.activeElement?.blur?.()`);
    const sb0 = await evalJs(`Math.round((document.getElementById("sidebar-pane") || document.getElementById("agy-sidebar"))?.getBoundingClientRect()?.width || 0)`);
    await pressKey("b", "KeyB", 66, 2);
    let sb1 = sb0;
    for (let i = 0; i < 12; i++) {
      await sleep(60);
      sb1 = await evalJs(`Math.round((document.getElementById("sidebar-pane") || document.getElementById("agy-sidebar"))?.getBoundingClientRect()?.width || 0)`);
      if (sb1 === 0) break;
    }
    await pressKey("b", "KeyB", 66, 2);
    let sb2 = sb1;
    for (let i = 0; i < 12; i++) {
      await sleep(60);
      sb2 = await evalJs(`Math.round((document.getElementById("sidebar-pane") || document.getElementById("agy-sidebar"))?.getBoundingClientRect()?.width || 0)`);
      if (sb2 > 200) break;
    }
    record("@ui-sidebar", "stress", "Ctrl+B collapses & restores sidebar", sb0 > 200 && sb1 === 0 && sb2 > 200, `sb0=${sb0} sb1=${sb1} sb2=${sb2}`);

    // B8: Aux panel tabs (Overview/Review/Files/Terminal) + Plugins
    const auxRes = await evalJs(`(async () => {
      const aux = document.getElementById("aux-side-panel");
      if (aux && aux.getBoundingClientRect().width < 50) {
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "B", code: "KeyB", ctrlKey: true, shiftKey: true, bubbles: true }));
        await new Promise(r => setTimeout(r, 300));
      }
      const tabs = aux ? Array.from(aux.querySelectorAll("button, [role='tab']")).map(b => b.textContent.trim()).filter(Boolean) : [];
      const w = aux ? Math.round(aux.getBoundingClientRect().width) : 0;
      return { auxWidth: w, tabLabels: tabs.slice(0, 10) };
    })()`);
    record("@ui-shell", "stress", "Aux panel opens with tabs", auxRes.auxWidth > 100 && auxRes.tabLabels.length > 0, JSON.stringify(auxRes));

    // B9: Settings modal (Ctrl+,) + Appearance Browser Tabs
    await pressKey(",", "Comma", 188, 2);
    await sleep(350);
    const settingsRes = await evalJs(`(async () => {
      const dlg = document.querySelector("[role='dialog']:not([hidden]), #csg-settings-modal, .csg-settings-modal");
      if (!dlg) return { opened: false };
      const appBtn = Array.from(dlg.querySelectorAll("button")).find(b => /^Appearance$/i.test((b.textContent || "").trim()));
      if (appBtn) appBtn.click();
      await new Promise(r => setTimeout(r, 200));
      const t = dlg.textContent || "";
      const hasShowTab = /Show Browser Tab Bar/i.test(t);
      const hasMoveFirst = /Move Active Session First on Type/i.test(t);
      return { opened: true, hasShowTab, hasMoveFirst };
    })()`);
    await pressKey("Escape", "Escape", 27, 0);
    await sleep(200);
    record("@ui-settings", "stress", "Ctrl+, opens Settings & Appearance Browser Tabs", settingsRes.opened && settingsRes.hasShowTab && settingsRes.hasMoveFirst, JSON.stringify(settingsRes));

    // B10: Profile dropdown + View Usage hover submenu
    const profileRes = await evalJs(`(async () => {
      const btn = document.getElementById("sidebar-account-footer-button");
      if (!btn) return { err: "no_btn" };
      btn.click();
      await new Promise(r => setTimeout(r, 250));
      const wrap = document.querySelector("[data-submenu-key='View Usage']");
      const host = document.querySelector("[data-agy-usage-host='sidebar-menu']");
      if (wrap) wrap.dispatchEvent(new MouseEvent("mouseenter", { bubbles: false }));
      for (let i = 0; i < 15; i++) {
        if (host && host.querySelectorAll(".agy-usage-row").length > 0) break;
        await new Promise(r => setTimeout(r, 150));
      }
      const rows = host ? host.querySelectorAll(".agy-usage-row").length : 0;
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      await new Promise(r => setTimeout(r, 150));
      return { menuOpen: !!document.querySelector("#agy-account-menu") || !!wrap, usageRows: rows };
    })()`);
    record("@ui-accounts", "stress", "Profile dropdown + View Usage live rows", profileRes.usageRows > 0, JSON.stringify(profileRes));

    // B11: Search palette (Ctrl+P)
    await pressKey("p", "KeyP", 80, 2);
    await sleep(300);
    const searchRes = await evalJs(`(() => {
      const el = document.activeElement;
      return { tag: el?.tagName || null, placeholder: el?.placeholder || null };
    })()`);
    await pressKey("Escape", "Escape", 27, 0);
    await sleep(200);
    record("@ui-menus", "stress", "Ctrl+P opens & focuses search palette", searchRes.tag === "INPUT" && /Search/i.test(searchRes.placeholder || ""), JSON.stringify(searchRes));

    // B12: Tabstrip context menu (all 10 items including Move Active Session First on Type)
    const ctxRes = await evalJs(`(async () => {
      const tab = document.querySelector("#agy-browser-tabstrip .agy-tab");
      if (!tab) return { err: "no_tab" };
      const r = tab.getBoundingClientRect();
      tab.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: r.left + 20, clientY: r.top + 10, button: 2 }));
      await new Promise(r => setTimeout(r, 250));
      const menu = document.querySelector("[data-menu-id='tabstrip_context_menu'], [data-testid='context-menu-popup'][data-open]");
      const items = menu ? Array.from(menu.querySelectorAll("button, [role='menuitem'], [role='menuitemcheckbox']")).filter(el => !el.closest(".agy-menu-submenu")).map(el => el.textContent.trim().replace(/\\s+/g, " ")) : [];
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      return { count: items.length, hasMoveFirst: items.some(x => /Move Active Session First on Type/i.test(x)), items };
    })()`);
    record("@ui-menus", "stress", "Tabstrip context menu has Move Active Session First on Type", ctxRes.count >= 9 && ctxRes.hasMoveFirst, JSON.stringify({ count: ctxRes.count, hasMoveFirst: ctxRes.hasMoveFirst }));

    // B13: Live Swarm UI (re-select cantseegravity c83b9aa3-... then click Open the Swarm UI or dispatch csg:open-sidecar)
    const swarmRes = await evalJs(`(async () => {
      const csgTab = document.querySelector("#agy-browser-tabstrip .agy-tab[data-conversation-id='c83b9aa3-e36d-495d-989c-24b829f94229'], #agy-browser-tabstrip .agy-tab[data-conv-id='c83b9aa3-e36d-495d-989c-24b829f94229']");
      if (csgTab && csgTab.getAttribute("data-active") !== "1") {
        csgTab.click();
        await new Promise(r => setTimeout(r, 700));
      }
      const link = Array.from(document.querySelectorAll("#csg-slot-chat a, #csg-slot-chat button")).find(el => /Open the Swarm UI/i.test(el.textContent || "") || /sidecar:\\/\\/swarm/i.test(el.getAttribute("href") || ""));
      let trigger = "link";
      if (link) {
        link.click();
      } else {
        trigger = "csg:open-sidecar";
        window.dispatchEvent(new CustomEvent("csg:open-sidecar", { detail: { uri: "sidecar://swarm/swarm_board/" } }));
      }
      for (let i = 0; i < 25; i++) {
        const aux = document.getElementById("aux-side-panel");
        const txt = aux ? aux.textContent || "" : "";
        if (/Overview/i.test(txt) && /Board\\s*\\d+/i.test(txt) && /Members\\s*\\d+/i.test(txt) && /Graph/i.test(txt)) break;
        await new Promise(r => setTimeout(r, 200));
      }
      const aux = document.getElementById("aux-side-panel");
      const txt = aux ? aux.textContent || "" : "";
      const auxW = aux ? Math.round(aux.getBoundingClientRect().width) : 0;
      const hasTabs = /Overview/i.test(txt) && /Board/i.test(txt) && /Members/i.test(txt) && /Graph/i.test(txt);
      const boardMatch = txt.match(/Board\\s*(\\d+)/i);
      const membersMatch = txt.match(/Members\\s*(\\d+)/i);
      const boardCount = boardMatch ? Number(boardMatch[1]) : 0;
      const membersCount = membersMatch ? Number(membersMatch[1]) : 0;
      return { trigger, auxW, hasTabs, boardCount, membersCount };
    })()`);
    record("@ui-terminal", "stress", "Open the Swarm UI renders live Swarm tab (Overview/Board/Members/Graph + counts)", swarmRes.auxW > 100 && swarmRes.hasTabs && swarmRes.boardCount > 0 && swarmRes.membersCount > 0, JSON.stringify(swarmRes));

    // B14: Projects header hover background is non-transparent (wait for layout + 140ms transition settle)
    await evalJs(`(() => {
      const btn = document.querySelector("#projects-section-header button[data-sidebar-section-toggle='projects'], #projects-section-header button, [data-testid='projects-section-header'] button");
      if (btn) btn.scrollIntoView({ block: "center" });
    })()`);
    await sleep(150);
    const projHoverPos = await evalJs(`(() => {
      const btn = document.querySelector("#projects-section-header button[data-sidebar-section-toggle='projects'], #projects-section-header button, [data-testid='projects-section-header'] button");
      if (!btn) return null;
      const r = btn.getBoundingClientRect();
      return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
    })()`);
    let projHoverRes = { err: "no_projects_header" };
    if (projHoverPos) {
      await cdp("Input.dispatchMouseEvent", { type: "mouseMoved", x: 1, y: 1 });
      await sleep(50);
      await cdp("Input.dispatchMouseEvent", { type: "mouseMoved", x: projHoverPos.x, y: projHoverPos.y });
      await sleep(150);
      projHoverRes = await evalJs(`(async () => {
        const btn = document.querySelector("#projects-section-header button[data-sidebar-section-toggle='projects'], #projects-section-header button, [data-testid='projects-section-header'] button");
        const hdr = document.getElementById("projects-section-header");
        if (!btn) return { err: "no_btn" };
        if (hdr) {
          hdr.dispatchEvent(new PointerEvent("pointerenter", { bubbles: false }));
          hdr.dispatchEvent(new MouseEvent("mouseenter", { bubbles: false }));
        }
        btn.dispatchEvent(new PointerEvent("pointerenter", { bubbles: false }));
        btn.dispatchEvent(new MouseEvent("mouseenter", { bubbles: false }));
        const t0 = Date.now();
        let bg = getComputedStyle(btn).backgroundColor;
        let nonTransparent = !!bg && bg !== "rgba(0, 0, 0, 0)" && bg !== "transparent";
        for (let i = 0; i < 12 && !nonTransparent; i++) {
          await new Promise(r => setTimeout(r, 50));
          bg = getComputedStyle(btn).backgroundColor;
          nonTransparent = !!bg && bg !== "rgba(0, 0, 0, 0)" && bg !== "transparent";
        }
        return {
          bg,
          nonTransparent,
          hoverMatch: btn.matches(":hover"),
          dataAgyHover: btn.getAttribute("data-agy-hover"),
          transition: getComputedStyle(btn).transition,
          waitedMs: Date.now() - t0,
          bound: btn.dataset.csgToggleBound || null,
        };
      })()`);
    }
    record("@ui-sidebar", "stress", "Projects header hover background is non-transparent", !!projHoverRes.nonTransparent, JSON.stringify(projHoverRes));

    const passCount = checks.filter((c) => c.pass).length;
    const failCount = checks.length - passCount;
    const report = {
      generatedAt: new Date().toISOString(),
      totalChecks: checks.length,
      passCount,
      failCount,
      matrix,
      checks,
    };

    fs.mkdirSync(path.dirname(OUT_JSON), { recursive: true });
    fs.writeFileSync(OUT_JSON, JSON.stringify(report, null, 2) + "\n");

    // Group checks by owner for Markdown output
    const byOwner = new Map();
    for (const c of checks) {
      if (!byOwner.has(c.owner)) byOwner.set(c.owner, []);
      byOwner.get(c.owner).push(c);
    }

    const lines = [
      "# CantSeeGravity Multi-Chat Multi-Res Stress Matrix",
      "",
      `- Generated: ${report.generatedAt}`,
      `- Target: ${LIVE_URL}`,
      `- Total checks: ${checks.length} (PASS: ${passCount}, FAIL: ${failCount})`,
      "",
      "## Resolution x Chat Matrix",
      "",
      "| Chat | Viewport | overflowX | Composer Fit | Broken Imgs | Zero SVGs | Raw Leaks | Exceptions | Console Errors |",
      "| --- | --- | ---: | --- | ---: | ---: | ---: | ---: | ---: |",
    ];
    for (const m of matrix) {
      lines.push(`| ${m.chat} | ${m.res} | ${m.overflowX} | ${m.composerInViewport ? "PASS" : "FAIL"} (${m.boxBottom}/${m.innerH}) | ${m.brokenImgs} | ${m.zeroSvgs} | ${m.rawLeakCount} | ${m.exceptions} | ${m.consoleErrors} |`);
    }
    lines.push("", "## Results Grouped by Owning Worker", "");
    for (const [owner, list] of byOwner.entries()) {
      const p = list.filter((x) => x.pass).length;
      const f = list.length - p;
      lines.push(`### ${owner} (${p}/${list.length} PASS, ${f} FAIL)`, "");
      lines.push("| Status | Category | Check | Detail |", "| --- | --- | --- | --- |");
      for (const item of list) {
        lines.push(`| ${item.pass ? "PASS" : "FAIL"} | ${item.category} | ${item.name} | \`${String(item.detail).replace(/\|/g, "/")}\` |`);
      }
      lines.push("");
    }
    fs.mkdirSync(path.dirname(OUT_MD), { recursive: true });
    fs.writeFileSync(OUT_MD, lines.join("\n") + "\n");

    console.log(`STRESS_MATRIX_DONE total=${checks.length} pass=${passCount} fail=${failCount}`);
    for (const f of checks.filter((c) => !c.pass)) {
      console.log(`FAIL ${f.owner} [${f.category}] ${f.name}: ${f.detail}`);
    }
  } finally {
    try { ws.close(); } catch {}
    try { proc.kill("SIGKILL"); } catch {}
    await sleep(200);
    fs.rmSync(profile, { recursive: true, force: true });
    process.exit(0);
  }
}

main().catch((e) => {
  console.error("FATAL:", e);
  process.exit(1);
});
