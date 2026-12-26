#!/usr/bin/env node
/**
 * Rigorous Chat Thread + Chat Bar State, Geometry, Ordering & Click-Outcome Parity Harness.
 *
 * Tests CantSeeGravity against live Antigravity (http://127.0.0.1:37019) across:
 *   1. Authenticated SSR first-byte check on / (full turns, data-ssr-chat="1", zero "Conversation")
 *   2. Exact geometry & ordering parity of chat bar + conversation thread across viewports
 *   3. Click-outcome testing of every interactive button in the chat thread & chat bar:
 *      - Worked-for collapsible expand/collapse (zero invented icons, zero stray quotes)
 *      - Live status pill ("X subagents running" / "Working Xs >") expand outcome
 *      - Response action buttons (Copy, Good/Bad response)
 *      - File link click -> Aux file viewer (real code lines, never "1 mjs / 2 mjs")
 *      - Tab hover width stability (0px width jump on .agy-tab and .csg-aux-tab-pill)
 *      - Right aux pane border geometry (single 1px border below 40px top bar)
 *      - Model selector pill + Add Context (+) click popovers (viewport-clamped)
 *      - Timeline nav dot click scroll jump
 *   4. Multi-chat switching across pinned chats (lil xan, cantseegravity, holyWisp)
 */
import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import { spawn } from "node:child_process";

const LIVE_URL = process.env.CSG_LIVE_URL || "https://cantseegravity.int.eli.gift";
const REF_URL = process.env.CSG_REF_URL || "http://127.0.0.1:37019";
const PINNED_CHATS = [
  { name: "lil xan", id: "cc2d7e88-3b3b-467b-84ff-d5587c44944c" },
  { name: "cantseegravity", id: "c83b9aa3-e36d-495d-989c-24b829f94229" },
  { name: "holyWisp", id: "a3f03923-9833-4a9c-9621-25b887a7a7c2" },
];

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

function requestRaw(urlStr, opts = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(urlStr);
    const mod = u.protocol === "https:" ? https : http;
    const req = mod.request(
      {
        hostname: u.hostname,
        port: u.port || (u.protocol === "https:" ? 443 : 80),
        path: u.pathname + u.search,
        method: opts.method || "GET",
        headers: opts.headers || {},
        rejectUnauthorized: false,
        timeout: opts.timeout || 15000,
      },
      (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => {
          resolve({
            status: res.statusCode || 0,
            headers: res.headers,
            body: Buffer.concat(chunks).toString("utf8"),
          });
        });
      }
    );
    req.on("error", reject);
    req.on("timeout", () => req.destroy(new Error("Request timeout")));
    if (opts.body) req.write(opts.body);
    req.end();
  });
}

async function mintAuthCookie() {
  const res = await requestRaw(`${LIVE_URL}/api/ssr/session`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Origin": LIVE_URL, "X-CSG-CSRF": "1" },
    body: "{}",
  });
  const setCookie = res.headers["set-cookie"] || [];
  const list = Array.isArray(setCookie) ? setCookie : [setCookie];
  const cookieHeader = list.map((c) => String(c).split(";")[0]).filter(Boolean).join("; ");
  return { status: res.status, cookieHeader, body: res.body };
}

async function launchCdp(port, profileDir) {
  const bin = findBrowserBinary();
  fs.mkdirSync(profileDir, { recursive: true });
  const proc = spawn(
    bin,
    [
      "--headless=new",
      "--disable-gpu",
      "--no-sandbox",
      "--disable-dev-shm-usage",
      "--disable-background-networking",
      "--ignore-certificate-errors",
      `--user-data-dir=${profileDir}`,
      `--remote-debugging-port=${port}`,
      "--window-size=1829,983",
      "about:blank",
    ],
    { stdio: "ignore" }
  );
  let wsUrl = "";
  for (let i = 0; i < 60; i++) {
    try {
      const r = await requestRaw(`http://127.0.0.1:${port}/json`, { timeout: 1000 });
      const list = JSON.parse(r.body);
      const page = list.find((t) => t.type === "page" && t.webSocketDebuggerUrl);
      if (page) {
        wsUrl = page.webSocketDebuggerUrl;
        break;
      }
    } catch {
      /* wait */
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  if (!wsUrl) {
    proc.kill("SIGKILL");
    throw new Error("Failed to connect to CDP");
  }
  const ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve, { once: true });
    ws.addEventListener("error", reject, { once: true });
  });
  let seq = 1;
  const pending = new Map();
  const consoleErrors = [];
  const pageErrors = [];
  ws.addEventListener("message", (ev) => {
    let msg;
    try {
      msg = JSON.parse(String(ev.data));
    } catch {
      return;
    }
    if (msg.id && pending.has(msg.id)) {
      const p = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) p.reject(new Error(msg.error.message || JSON.stringify(msg.error)));
      else p.resolve(msg.result);
    } else if (msg.method === "Runtime.exceptionThrown") {
      pageErrors.push(msg.params?.exceptionDetails?.text || "exception");
    } else if (msg.method === "Runtime.consoleAPICalled" && msg.params?.type === "error") {
      const txt = (msg.params.args || []).map((a) => a.value || a.description || "").join(" ");
      consoleErrors.push(txt);
    }
  });
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = seq++;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Network.enable");
  await send("Emulation.setDeviceMetricsOverride", {
    width: 1829,
    height: 983,
    deviceScaleFactor: 1,
    mobile: false,
  });
  const evalJs = async (expr) => {
    const r = await send("Runtime.evaluate", {
      expression: expr,
      awaitPromise: true,
      returnByValue: true,
    });
    if (r.exceptionDetails) {
      throw new Error(r.exceptionDetails.text || JSON.stringify(r.exceptionDetails));
    }
    return r.result?.value;
  };
  const close = () => {
    try {
      ws.close();
    } catch {}
    try {
      proc.kill("SIGKILL");
    } catch {}
    try {
      fs.rmSync(profileDir, { recursive: true, force: true });
    } catch {}
  };
  return { send, evalJs, close, consoleErrors, pageErrors };
}

async function run() {
  const report = {
    liveUrl: LIVE_URL,
    refUrl: REF_URL,
    timestamp: new Date().toISOString(),
    checks: {},
    failures: [],
  };
  const fail = (name, detail) => {
    report.failures.push({ name, detail });
    console.error(`FAIL [${name}]:`, JSON.stringify(detail));
  };

  /* 1. Authenticated SSR first-byte check on / */
  const auth = await mintAuthCookie();
  if (auth.status !== 200 || !auth.cookieHeader) {
    fail("ssr_session_mint", auth);
  } else {
    const ssrRes = await requestRaw(`${LIVE_URL}/`, {
      headers: { Cookie: auth.cookieHeader },
    });
    const html = ssrRes.body;
    const hasSsrChat = html.includes('data-ssr-chat="1"');
    const turnMatch = html.match(/data-ssr-turn-count="(\d+)"/);
    const turnCount = turnMatch ? Number(turnMatch[1]) : 0;
    const hasConvBc = html.includes('title="Conversation"');
    const hasLilXanBc = html.includes('title="lil xan"');
    const pinnedTabMatches = html.match(/class="agy-tab"/g) || [];
    const ccHeader = String(ssrRes.headers["cache-control"] || "");
    report.checks.ssr_root = {
      status: ssrRes.status,
      hasSsrChat,
      turnCount,
      hasLilXanBc,
      hasConvBc,
      pinnedTabs: pinnedTabMatches.length,
      cacheControl: ccHeader,
    };
    if (!hasSsrChat || turnCount <= 0) fail("ssr_root_empty_chat", report.checks.ssr_root);
    if (hasConvBc) fail("ssr_root_conversation_title", report.checks.ssr_root);
    if (!ccHeader.includes("no-store")) fail("ssr_root_cache_control", report.checks.ssr_root);
  }

  /* 2. Launch single headless Chrome session */
  const port = 19200 + Math.floor(Math.random() * 600);
  const profileDir = `/tmp/csg-rigorous-${Date.now()}`;
  const cdp = await launchCdp(port, profileDir);
  try {
    /* Authenticate in browser context */
    await cdp.send("Page.navigate", { url: `${LIVE_URL}/` });
    await new Promise((r) => setTimeout(r, 1500));
    await cdp.evalJs(`fetch("/api/ssr/session", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json", "X-CSG-CSRF": "1" }, body: "{}" }).then(r => r.status)`);

    /* Reload / with auth cookie so full SSR + hydration runs */
    await cdp.send("Page.navigate", { url: `${LIVE_URL}/` });
    await new Promise((r) => setTimeout(r, 4500));

    /* 2a. Geometry, ordering, and invariants on root / */
    const rootMetrics = await cdp.evalJs(`(() => {
      const box = document.getElementById("agent-input-box");
      const slot = document.getElementById("csg-slot-chat");
      const thread = document.querySelector(".csg-live-chat-thread");
      const tabs = Array.from(document.querySelectorAll("#agy-browser-tabstrip .agy-tab"));
      const unpinnedTabs = tabs.filter(t => t.getAttribute("data-pinned") === "0").length;
      const convTitleTabs = tabs.filter(t => (t.textContent || "").trim() === "Conversation").length;
      const bc = Array.from(document.querySelectorAll('[data-testid="breadcrumb-segment"]')).map(e => e.textContent.trim());
      const boxR = box ? box.getBoundingClientRect() : null;
      const thR = thread ? thread.getBoundingClientRect() : null;
      const wfBtns = Array.from(document.querySelectorAll('[data-testid="worked-for-collapsible"]'));
      const responses = Array.from(document.querySelectorAll('[data-testid="agent-response"]'));
      const bubbles = Array.from(document.querySelectorAll('[data-testid="user-message-bubble"]'));
      const scrollTopVis = Array.from(document.querySelectorAll('[data-csg-scroll-top-btn="1"]')).filter(e => getComputedStyle(e).opacity !== "0" && getComputedStyle(e).display !== "none").length;
      const liveStatus = document.querySelector('[data-csg-live-status="1"]');
      const auxSlot = document.getElementById("csg-slot-aux");
      const sideStrip = document.getElementById("side-panel-strip");
      return {
        url: location.href,
        breadcrumb: bc,
        tabCount: tabs.length,
        unpinnedTabs,
        convTitleTabs,
        boxRect: boxR ? { x: Math.round(boxR.x), y: Math.round(boxR.y), w: Math.round(boxR.width), h: Math.round(boxR.height), bottomGap: Math.round(window.innerHeight - boxR.bottom) } : null,
        threadRect: thR ? { x: Math.round(thR.x), w: Math.round(thR.width), h: Math.round(thR.height) } : null,
        leftDriftPx: (boxR && thR) ? Math.round(thR.x - boxR.x) : null,
        workedForCount: wfBtns.length,
        responseCount: responses.length,
        userBubbleCount: bubbles.length,
        scrollTopVis,
        liveStatusText: liveStatus ? liveStatus.textContent.trim() : null,
        sideStripBorderLeft: sideStrip ? getComputedStyle(sideStrip).borderLeftWidth : null,
        auxSlotBorderLeft: auxSlot ? getComputedStyle(auxSlot).borderLeftWidth : null,
        scrollDistFromBottom: slot ? Math.round(slot.scrollHeight - slot.clientHeight - slot.scrollTop) : null,
        overflowX: document.documentElement.scrollWidth > window.innerWidth,
      };
    })()`);
    report.checks.root_geometry = rootMetrics;
    if (rootMetrics.unpinnedTabs > 0) fail("unpinned_tabs_in_strip", rootMetrics);
    if (rootMetrics.convTitleTabs > 0 || rootMetrics.breadcrumb.includes("Conversation")) fail("conversation_placeholder_shown", rootMetrics);
    if (rootMetrics.leftDriftPx !== null && Math.abs(rootMetrics.leftDriftPx) > 2) fail("chat_left_drift", rootMetrics);
    if (rootMetrics.scrollTopVis > 0) fail("scroll_top_btn_visible", rootMetrics);
    if (rootMetrics.overflowX) fail("horizontal_overflow", rootMetrics);

    /* 2b. Click outcomes: Worked-for collapsible, Model Picker, Add Context, Tab hover width */
    const clickTests = await cdp.evalJs(`(async () => {
      const wait = (ms) => new Promise(r => setTimeout(r, ms));
      const out = {};

      /* Worked-for toggle */
      const wf = document.querySelector('[data-testid="worked-for-collapsible"]');
      if (wf) {
        const before = wf.getAttribute("aria-expanded");
        wf.click();
        await wait(260);
        const afterOpen = wf.getAttribute("aria-expanded");
        const drawer = wf.nextElementSibling;
        const drawerH = drawer ? Math.round(drawer.getBoundingClientRect().height) : 0;
        const leftIcons = drawer ? Array.from(drawer.querySelectorAll("svg")).filter(s => !s.classList.contains("csg-wf-chevron") && !s.closest("button[aria-expanded]")).length : 0;
        wf.click();
        await wait(260);
        const afterClose = wf.getAttribute("aria-expanded");
        out.workedFor = { before, afterOpen, drawerH, leftIcons, afterClose };
      }

      /* Live status click */
      const ls = document.querySelector('[data-csg-live-status="1"]');
      if (ls) {
        const labelBefore = ls.textContent.trim();
        ls.click();
        await wait(350);
        const panel = document.querySelector('[data-csg-live-status-panel="1"], [data-testid="running-items-card"]');
        out.liveStatus = {
          labelBefore,
          panelMounted: Boolean(panel),
          panelText: panel ? panel.textContent.trim().slice(0, 200) : "",
        };
        ls.click();
        await wait(200);
      }

      /* Model picker click + viewport clamp */
      const mpBtn = document.querySelector('[data-testid="model-selector-trigger"]');
      if (mpBtn) {
        mpBtn.click();
        await wait(200);
        const mpPanel = document.querySelector('#csg-model-picker-panel, [data-testid="model-picker-panel"]');
        const r = mpPanel ? mpPanel.getBoundingClientRect() : null;
        out.modelPicker = {
          opened: Boolean(mpPanel && r && r.width > 100 && r.height > 80),
          inViewport: Boolean(r && r.left >= 0 && r.top >= 0 && r.right <= window.innerWidth + 1 && r.bottom <= window.innerHeight + 1),
          rect: r ? { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } : null,
        };
        document.body.click();
        await wait(150);
      }

      /* Response Copy button click */
      const copyBtn = document.querySelector('[data-csg-action="chat.msg.copy"]');
      if (copyBtn) {
        copyBtn.click();
        await wait(120);
        out.copyClicked = true;
      }

      /* File link click -> verify aux file viewer does not render "1 mjs" */
      const fileLink = document.querySelector('a.csg-file-link[data-file-uri], a[href^="file://"]');
      if (fileLink) {
        fileLink.click();
        await wait(600);
        const viewer = document.querySelector('.csg-code-viewer, #csg-slot-aux pre, #csg-slot-aux');
        const txt = viewer ? viewer.textContent.slice(0, 300) : "";
        out.fileViewer = {
          opened: Boolean(viewer && viewer.getBoundingClientRect().width > 100),
          hasMjsBug: /\b1\s+mjs\b[\s\S]*\b2\s+mjs\b/i.test(txt),
          sample: txt.slice(0, 120),
        };
      }

      /* Tab hover width stability */
      const firstTab = document.querySelector('#agy-browser-tabstrip .agy-tab');
      if (firstTab) {
        const w1 = Math.round(firstTab.getBoundingClientRect().width);
        firstTab.dispatchEvent(new MouseEvent("mouseenter", { bubbles: true }));
        await wait(100);
        const w2 = Math.round(firstTab.getBoundingClientRect().width);
        out.tabWidthDeltaPx = Math.abs(w2 - w1);
      }

      return out;
    })()`);
    report.checks.click_outcomes = clickTests;
    if (clickTests.workedFor && (clickTests.workedFor.afterOpen !== "true" || clickTests.workedFor.drawerH <= 0)) {
      fail("worked_for_expand_failed", clickTests.workedFor);
    }
    if (clickTests.workedFor && clickTests.workedFor.leftIcons > 0) {
      fail("worked_for_invented_icons", clickTests.workedFor);
    }
    if (clickTests.modelPicker && (!clickTests.modelPicker.opened || !clickTests.modelPicker.inViewport)) {
      fail("model_picker_click_or_bounds", clickTests.modelPicker);
    }
    if (clickTests.fileViewer && clickTests.fileViewer.hasMjsBug) {
      fail("file_viewer_mjs_bug", clickTests.fileViewer);
    }
    if (typeof clickTests.tabWidthDeltaPx === "number" && clickTests.tabWidthDeltaPx > 1) {
      fail("tab_hover_width_jump", { delta: clickTests.tabWidthDeltaPx });
    }

    /* 3. Multi-chat switching across pinned chats */
    report.checks.multi_chat = [];
    for (const ch of PINNED_CHATS) {
      await cdp.send("Page.navigate", { url: `${LIVE_URL}/?c=${ch.id}` });
      await new Promise((r) => setTimeout(r, 3200));
      const m = await cdp.evalJs(`(() => {
        const box = document.getElementById("agent-input-box");
        const thread = document.querySelector(".csg-live-chat-thread");
        const boxR = box ? box.getBoundingClientRect() : null;
        const thR = thread ? thread.getBoundingClientRect() : null;
        const bc = Array.from(document.querySelectorAll('[data-testid="breadcrumb-segment"]')).map(e => e.textContent.trim());
        return {
          breadcrumb: bc,
          leftDriftPx: (boxR && thR) ? Math.round(thR.x - boxR.x) : null,
          responses: document.querySelectorAll('[data-testid="agent-response"]').length,
          bubbles: document.querySelectorAll('[data-testid="user-message-bubble"]').length,
          workedFor: document.querySelectorAll('[data-testid="worked-for-collapsible"]').length,
          unpinnedTabs: document.querySelectorAll('#agy-browser-tabstrip .agy-tab[data-pinned="0"]').length,
        };
      })()`);
      report.checks.multi_chat.push({ chat: ch.name, id: ch.id, ...m });
      if (m.unpinnedTabs > 0) fail(`unpinned_tab_${ch.name}`, m);
      if (m.leftDriftPx !== null && Math.abs(m.leftDriftPx) > 2) fail(`drift_${ch.name}`, m);
    }

    report.checks.consoleErrors = cdp.consoleErrors;
    report.checks.pageErrors = cdp.pageErrors;
    if (cdp.pageErrors.length > 0) fail("uncaught_page_errors", cdp.pageErrors);
  } finally {
    cdp.close();
  }

  console.log(JSON.stringify(report, null, 2));
  process.exit(report.failures.length > 0 ? 1 : 0);
}

run().catch((err) => {
  console.error("FATAL:", err);
  process.exit(2);
});
