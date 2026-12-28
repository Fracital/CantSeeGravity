#!/usr/bin/env node
/**
 * Wave 144: Live daily-driver tab-switch, composer, and SSE E2E verifier.
 *
 * Runs against https://cantseegravity.int.eli.gift/ at 1829x983 using headless
 * Chrome via raw CDP (no Playwright/npm/npx).
 *
 * Usage:
 *   flock -x -w 180 /tmp/csg-chrome.lock timeout 160 node parity/verify/verify_live_send_stream.mjs
 */

import fs from "node:fs";
import path from "node:path";
import https from "node:https";
import http from "node:http";
import { spawn } from "node:child_process";

const LIVE_URL = process.env.CSG_LIVE_URL || "https://cantseegravity.int.eli.gift";
const ENV_API_BASE = process.env.CSG_ENV_API_BASE || "https://cantseegravity.env.int.eli.gift";
const VIEWPORT = { width: 1829, height: 983 };
const STARTUP_TIMEOUT_MS = 45000;
const GLOBAL_TIMEOUT_MS = 145000;
const TARGET_TABS = ["cantseegravity", "lil xan", "powerMouse", "vibeos", "kewl"];
const MAX_DOM_TURNS = 160;

function findChromeBinary() {
  const candidates = [
    "/home/dev/.cache/ms-playwright/chromium-1243/chrome-linux64/chrome",
    "/usr/bin/google-chrome-stable",
    "/opt/google/chrome/chrome",
    "/usr/bin/chromium",
    "/usr/bin/brave-browser-stable",
    "/opt/brave.com/brave/brave",
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  throw new Error("No Chromium/Chrome binary found");
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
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

function probeSseEndpoint(urlStr, cookieHeader, maxWaitMs = 12000) {
  return new Promise((resolve, reject) => {
    const u = new URL(urlStr);
    const mod = u.protocol === "https:" ? https : http;
    const startedAt = Date.now();
    let settled = false;
    let buffer = "";
    const events = [];
    let firstEventMs = null;

    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        req.destroy();
      } catch {}
      resolve(result);
    };

    const req = mod.request(
      {
        hostname: u.hostname,
        port: u.port || (u.protocol === "https:" ? 443 : 80),
        path: u.pathname + u.search,
        method: "GET",
        headers: {
          Accept: "text/event-stream",
          Cookie: cookieHeader,
        },
        rejectUnauthorized: false,
      },
      (res) => {
        const status = res.statusCode || 0;
        const headers = {
          contentType: String(res.headers["content-type"] || ""),
          cacheControl: String(res.headers["cache-control"] || ""),
          vary: String(res.headers["vary"] || ""),
        };

        res.setEncoding("utf8");
        res.on("data", (chunk) => {
          buffer += chunk;
          const frames = buffer.split(/\r?\n\r?\n/);
          buffer = frames.pop() || "";
          for (const frame of frames) {
            if (!frame.trim()) continue;
            let evName = "message";
            const dataLines = [];
            for (const line of frame.split(/\r?\n/)) {
              if (line.startsWith("event:")) evName = line.slice(6).trim();
              else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
            }
            if (firstEventMs === null) firstEventMs = Date.now() - startedAt;
            events.push({ event: evName, dataBytes: dataLines.join("\n").length });
            if (evName === "done" || events.length >= 6) {
              finish({
                url: urlStr,
                status,
                headers,
                eventCount: events.length,
                eventNames: events.map((e) => e.event),
                firstEventMs,
                elapsedMs: Date.now() - startedAt,
              });
              return;
            }
          }
        });
        res.on("end", () => {
          finish({
            url: urlStr,
            status,
            headers,
            eventCount: events.length,
            eventNames: events.map((e) => e.event),
            firstEventMs,
            elapsedMs: Date.now() - startedAt,
          });
        });
        res.on("error", (err) => {
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            reject(err);
          }
        });
      }
    );

    const timer = setTimeout(() => {
      finish({
        url: urlStr,
        status: 0,
        headers: {},
        eventCount: events.length,
        eventNames: events.map((e) => e.event),
        firstEventMs,
        elapsedMs: Date.now() - startedAt,
        timedOut: true,
      });
    }, maxWaitMs);

    req.on("error", (err) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(err);
      }
    });
    req.end();
  });
}

async function mintAuthCookie() {
  const res = await requestRaw(`${LIVE_URL}/api/ssr/session`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: LIVE_URL,
      "X-CSG-CSRF": "1",
    },
    body: "{}",
  });
  const setCookie = res.headers["set-cookie"] || [];
  const list = Array.isArray(setCookie) ? setCookie : [setCookie];
  const cookieHeader = list.map((c) => String(c).split(";")[0]).filter(Boolean).join("; ");
  return { status: res.status, cookieHeader };
}

async function launchCdp() {
  const bin = findChromeBinary();
  const profileDir = fs.mkdtempSync(path.join("/tmp", "csg-live-e2e-"));
  const proc = spawn(
    bin,
    [
      "--headless=new",
      "--disable-gpu",
      "--no-sandbox",
      "--disable-dev-shm-usage",
      "--disable-background-networking",
      "--ignore-certificate-errors",
      "--remote-debugging-port=0",
      `--user-data-dir=${profileDir}`,
      `--window-size=${VIEWPORT.width},${VIEWPORT.height}`,
      "about:blank",
    ],
    { stdio: ["ignore", "pipe", "pipe"], detached: true }
  );

  const cleanup = () => {
    if (proc && proc.pid) {
      try {
        process.kill(-proc.pid, "SIGKILL");
      } catch {}
    }
    try {
      proc.kill("SIGKILL");
    } catch {}
    try {
      fs.rmSync(profileDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    } catch {}
  };

  let browserWsUrl = "";
  try {
    browserWsUrl = await new Promise((resolve, reject) => {
      let stderrBuf = "";
      const timer = setTimeout(() => {
        cleanup();
        reject(new Error(`Chrome DevTools startup timeout (${STARTUP_TIMEOUT_MS}ms)`));
      }, STARTUP_TIMEOUT_MS);

      proc.stderr.on("data", (chunk) => {
        stderrBuf += chunk.toString("utf8");
        const m = stderrBuf.match(/DevTools listening on (ws:\/\/[^\s]+)/);
        if (m) {
          clearTimeout(timer);
          resolve(m[1]);
        }
      });
      proc.on("error", (err) => {
        clearTimeout(timer);
        cleanup();
        reject(err);
      });
      proc.on("exit", (code) => {
        clearTimeout(timer);
        cleanup();
        reject(new Error(`Chrome exited prematurely with code ${code}`));
      });
    });
  } catch (err) {
    cleanup();
    throw err;
  }

  const httpBase = browserWsUrl
    .replace(/^ws:\/\//, "http://")
    .replace(/\/devtools\/browser\/.*$/, "");

  let pageWsUrl = "";
  for (let i = 0; i < 40; i++) {
    try {
      const r = await requestRaw(`${httpBase}/json/list`, { timeout: 2000 });
      const list = JSON.parse(r.body);
      const page = list.find((t) => t.type === "page" && t.webSocketDebuggerUrl) || list[0];
      if (page && page.webSocketDebuggerUrl) {
        pageWsUrl = page.webSocketDebuggerUrl;
        break;
      }
    } catch {}
    await sleep(150);
  }
  if (!pageWsUrl) {
    cleanup();
    throw new Error("Failed to locate CDP page target");
  }

  const ws = new WebSocket(pageWsUrl);
  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("CDP WebSocket open timeout")), 15000);
    ws.addEventListener("open", () => { clearTimeout(t); resolve(); }, { once: true });
    ws.addEventListener("error", (e) => { clearTimeout(t); reject(e); }, { once: true });
  });

  let seq = 1;
  const pending = new Map();
  const consoleErrors = [];
  const pageErrors = [];
  const sendPostRequests = [];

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
      const d = msg.params?.exceptionDetails;
      pageErrors.push(d?.exception?.description || d?.text || "Runtime.exceptionThrown");
    } else if (msg.method === "Runtime.consoleAPICalled" && msg.params?.type === "error") {
      const txt = (msg.params.args || []).map((a) => a.value || a.description || "").join(" ");
      consoleErrors.push(txt);
    } else if (msg.method === "Network.requestWillBeSent") {
      const req = msg.params?.request;
      if (req && req.method === "POST" && /\/api\/(send|messages|conversations\/send|chat\/send)/i.test(req.url || "")) {
        sendPostRequests.push(req.url);
      }
    }
  });

  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = seq++;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`CDP timeout on ${method}`));
      }, 20000);
      pending.set(id, {
        resolve: (v) => { clearTimeout(timer); resolve(v); },
        reject: (e) => { clearTimeout(timer); reject(e); },
      });
      ws.send(JSON.stringify({ id, method, params }));
    });

  await send("Page.enable");
  await send("Runtime.enable");
  await send("Network.enable");
  await send("Emulation.setDeviceMetricsOverride", {
    width: VIEWPORT.width,
    height: VIEWPORT.height,
    deviceScaleFactor: 1,
    mobile: false,
  });

  const evalJs = async (expression) => {
    const res = await send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text || "Eval error");
    }
    return res.result?.value;
  };

  const close = () => {
    try { ws.close(); } catch {}
    cleanup();
  };

  return {
    send,
    evalJs,
    close,
    proc,
    profileDir,
    consoleErrors,
    pageErrors,
    sendPostRequests,
  };
}

async function run() {
  const report = {
    liveUrl: LIVE_URL,
    viewport: VIEWPORT,
    timestamp: new Date().toISOString(),
    pinnedTabsFound: [],
    switches: [],
    composer: {},
    js2wasm: {},
    sse: {},
    consoleErrors: [],
    pageErrors: [],
    sendPostRequests: [],
    failures: [],
  };

  const fail = (name, detail) => {
    report.failures.push({ name, detail });
    console.error(`FAIL [${name}]: ${JSON.stringify(detail)}`);
  };

  let cdp = null;
  const globalTimer = setTimeout(() => {
    console.error(`FATAL: Global timeout (${GLOBAL_TIMEOUT_MS}ms) exceeded`);
    if (cdp) cdp.close();
    process.exit(1);
  }, GLOBAL_TIMEOUT_MS);

  try {
    /* 1. Mint auth cookie for SSE verification */
    const auth = await mintAuthCookie();
    if (auth.status !== 200 || !auth.cookieHeader) {
      fail("auth_session_mint", auth);
    }

    /* 2. Launch headless Chrome via CDP */
    cdp = await launchCdp();

    /* Authenticate inside browser context */
    await cdp.send("Page.navigate", { url: `${LIVE_URL}/` });
    await sleep(1500);
    const browserAuthStatus = await cdp.evalJs(`
      fetch("/api/ssr/session", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", "X-CSG-CSRF": "1" },
        body: "{}"
      }).then((r) => r.status)
    `);
    if (browserAuthStatus !== 200) {
      fail("browser_auth_session", { status: browserAuthStatus });
    }

    /* Reload authenticated root and wait for hydration */
    await cdp.send("Page.navigate", { url: `${LIVE_URL}/` });
    await sleep(4000);

    /* Install CLS observer in page */
    await cdp.evalJs(`(() => {
      window.__csgCls = 0;
      window.__csgClsEntries = [];
      if (typeof PerformanceObserver === "function") {
        const obs = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            if (!entry.hadRecentInput) {
              window.__csgCls += entry.value || 0;
              window.__csgClsEntries.push(entry.value || 0);
            }
          }
        });
        obs.observe({ type: "layout-shift", buffered: false });
      }
      return true;
    })()`);

    /* Discover pinned tabs in #agy-browser-tabstrip */
    const discoveredTabs = await cdp.evalJs(`(() => {
      return Array.from(document.querySelectorAll("#agy-browser-tabstrip .agy-tab")).map((el, idx) => ({
        idx,
        id: el.getAttribute("data-conversation-id") || "",
        title: (el.querySelector(".agy-tab-title")?.textContent || el.getAttribute("title") || el.textContent || "").trim(),
        pinned: el.getAttribute("data-pinned"),
        active: el.getAttribute("data-active"),
      }));
    })()`);
    report.pinnedTabsFound = discoveredTabs;

    const resolvedTargets = [];
    for (const targetName of TARGET_TABS) {
      const lower = targetName.toLowerCase();
      const match = discoveredTabs.find((t) => t.title.toLowerCase() === lower) ||
        discoveredTabs.find((t) => t.title.toLowerCase().includes(lower));
      if (!match || !match.id) {
        fail("pinned_tab_missing", { targetName, discoveredTabs });
      } else {
        resolvedTargets.push({ targetName, ...match });
      }
    }

    /* 3. Rapidly switch across 5 pinned tabs twice each (10 switches total) */
    const fingerprintsByChat = new Map();
    const switchPlan = [...resolvedTargets, ...resolvedTargets];

    for (let i = 0; i < switchPlan.length; i++) {
      const target = switchPlan[i];
      const round = i < resolvedTargets.length ? 1 : 2;
      const switchNum = i + 1;

      await cdp.evalJs(`(() => { window.__csgCls = 0; window.__csgClsEntries = []; return true; })()`);

      const t0 = Date.now();
      const clicked = await cdp.evalJs(`(() => {
        const el = document.querySelector('#agy-browser-tabstrip .agy-tab[data-conversation-id="${target.id}"]');
        if (!el) return false;
        el.click();
        return true;
      })()`);
      if (!clicked) {
        fail("tab_click_failed", { switchNum, target });
        continue;
      }

      /* Poll until thread cascade-id matches target and turns settle (max 6000ms) */
      let settledState = null;
      let latencyMs = null;
      const pollDeadline = t0 + 6000;
      while (Date.now() < pollDeadline) {
        const snap = await cdp.evalJs(`(() => {
          const thread = document.querySelector("#csg-slot-chat .csg-live-chat-thread");
          const threadCid = thread ? (thread.getAttribute("data-cascade-id") || "") : "";
          const activeTab = document.querySelector('#agy-browser-tabstrip .agy-tab[data-active="1"]');
          const activeTabId = activeTab ? (activeTab.getAttribute("data-conversation-id") || "") : "";
          const sp = new URLSearchParams(location.search || "");
          const urlCid = sp.getAttribute ? "" : (sp.get("c") || "");
          const userBubbles = document.querySelectorAll('#csg-slot-chat [data-testid="user-message-bubble"]').length;
          const agentResps = document.querySelectorAll('#csg-slot-chat [data-testid="agent-response"]').length;
          const domTurns = userBubbles + agentResps;
          const loading = Boolean(document.querySelector('#csg-slot-chat [data-csg-loading="1"]'));
          return { threadCid, activeTabId, urlCid, domTurns, userBubbles, agentResps, loading };
        })()`);

        const cidMatched =
          snap.activeTabId === target.id &&
          (snap.threadCid === target.id || snap.urlCid === target.id) &&
          !snap.loading &&
          snap.domTurns > 0;

        if (cidMatched) {
          latencyMs = Date.now() - t0;
          settledState = snap;
          break;
        }
        await sleep(50);
      }

      /* Brief settle window (250ms) to catch any late CLS or duplicate status banners */
      await sleep(250);

      const post = await cdp.evalJs(`(() => {
        const thread = document.querySelector("#csg-slot-chat .csg-live-chat-thread");
        const threadCid = thread ? (thread.getAttribute("data-cascade-id") || "") : "";
        const activeTab = document.querySelector('#agy-browser-tabstrip .agy-tab[data-active="1"]');
        const activeTabId = activeTab ? (activeTab.getAttribute("data-conversation-id") || "") : "";
        const activeTabTitle = activeTab ? (activeTab.querySelector(".agy-tab-title")?.textContent || "").trim() : "";
        const sp = new URLSearchParams(location.search || "");
        const urlCid = sp.get("c") || "";
        const breadcrumb = Array.from(document.querySelectorAll('[data-testid="breadcrumb-segment"]'))
          .map((e) => (e.textContent || "").trim())
          .filter(Boolean);
        const userBubbles = document.querySelectorAll('#csg-slot-chat [data-testid="user-message-bubble"]').length;
        const agentResps = document.querySelectorAll('#csg-slot-chat [data-testid="agent-response"]').length;
        const domTurns = userBubbles + agentResps;
        const liveStatusRows = Array.from(
          document.querySelectorAll('[data-csg-live-status="1"]:not([data-csg-subagents-btn="1"])')
        );
        const workingGlimmers = Array.from(document.querySelectorAll('[data-csg-working-glimmer="1"]'));
        const duplicateLiveBanners = Math.max(0, liveStatusRows.length - 1) + Math.max(0, workingGlimmers.length - 1);
        const threadCount = document.querySelectorAll("#csg-slot-chat .csg-live-chat-thread").length;
        const turnNodes = Array.from(
          document.querySelectorAll('#csg-slot-chat [data-testid="user-message-bubble"], #csg-slot-chat [data-testid="agent-response"]')
        );
        const firstSnippet = turnNodes[0] ? (turnNodes[0].textContent || "").trim().slice(0, 80) : "";
        const lastSnippet = turnNodes.length > 0 ? (turnNodes[turnNodes.length - 1].textContent || "").trim().slice(0, 80) : "";
        const fingerprint = firstSnippet + " || " + lastSnippet;
        return {
          threadCid,
          activeTabId,
          activeTabTitle,
          urlCid,
          breadcrumb,
          userBubbles,
          agentResps,
          domTurns,
          liveStatusCount: liveStatusRows.length,
          workingGlimmerCount: workingGlimmers.length,
          duplicateLiveBanners,
          threadCount,
          fingerprint,
          cls: Number((window.__csgCls || 0).toFixed(6)),
        };
      })()`);

      if (latencyMs === null) {
        latencyMs = Date.now() - t0;
      }

      /* Check cross-chat bleed */
      let bleedDetected = false;
      const bleedReasons = [];
      if (post.activeTabId !== target.id) bleedReasons.push(`activeTabId=${post.activeTabId} != ${target.id}`);
      if (post.threadCid && post.threadCid !== target.id) bleedReasons.push(`threadCid=${post.threadCid} != ${target.id}`);
      if (post.urlCid && post.urlCid !== target.id) bleedReasons.push(`urlCid=${post.urlCid} != ${target.id}`);
      if (post.threadCount !== 1) bleedReasons.push(`threadCount=${post.threadCount}`);
      if (post.fingerprint && post.fingerprint !== " || ") {
        for (const [otherCid, otherFp] of fingerprintsByChat.entries()) {
          if (otherCid !== target.id && otherFp === post.fingerprint) {
            bleedReasons.push(`fingerprint_matches_${otherCid}`);
          }
        }
        fingerprintsByChat.set(target.id, post.fingerprint);
      }
      if (bleedReasons.length > 0) bleedDetected = true;

      const row = {
        switchNum,
        round,
        tab: target.targetName,
        id: target.id,
        latencyMs,
        cls: post.cls,
        domTurns: post.domTurns,
        userBubbles: post.userBubbles,
        agentResps: post.agentResps,
        liveStatusCount: post.liveStatusCount,
        workingGlimmerCount: post.workingGlimmerCount,
        duplicateLiveBanners: post.duplicateLiveBanners,
        threadCount: post.threadCount,
        bleedDetected,
        bleedReasons,
        settled: Boolean(settledState),
      };
      report.switches.push(row);

      if (post.domTurns > MAX_DOM_TURNS) {
        fail(`dom_turns_exceeded_switch_${switchNum}`, row);
      }
      if (post.duplicateLiveBanners > 0) {
        fail(`duplicate_live_status_switch_${switchNum}`, row);
      }
      if (bleedDetected) {
        fail(`cross_chat_bleed_switch_${switchNum}`, row);
      }
    }

    /* 4. Composer interaction checks (WITHOUT sending any message!) */
    const composerFocus = await cdp.evalJs(`(() => {
      const input = document.querySelector('#csg-shell-prompt, #agent-input-box [contenteditable="true"], #agent-input-box textarea');
      const sendBtn = document.querySelector('#csg-shell-send, #csg-composer-send-btn, [data-testid="send-button"], button[aria-label="Send message"]');
      if (!input) return { found: false };
      input.focus();
      input.textContent = "";
      input.dispatchEvent(new Event("input", { bubbles: true }));
      return {
        found: true,
        inputId: input.id || "",
        tag: input.tagName,
        contentEditable: input.isContentEditable,
        sendBtnFound: Boolean(sendBtn),
        sendBtnDisabledWhenEmpty: sendBtn ? Boolean(sendBtn.disabled || sendBtn.getAttribute("aria-disabled") === "true" || sendBtn.getAttribute("data-empty") === "1") : null,
      };
    })()`);

    if (!composerFocus.found) {
      fail("composer_input_missing", composerFocus);
    } else {
      /* 4a. Draft typing via CDP Input.insertText */
      await cdp.send("Input.insertText", { text: "draft line one" });
      await sleep(150);
      const afterDraft = await cdp.evalJs(`(() => {
        const input = document.querySelector('#csg-shell-prompt, #agent-input-box [contenteditable="true"], #agent-input-box textarea');
        const sendBtn = document.querySelector('#csg-shell-send, #csg-composer-send-btn, [data-testid="send-button"], button[aria-label="Send message"]');
        const text = input ? (input.value !== undefined ? input.value : input.innerText || input.textContent || "") : "";
        const sendEnabled = sendBtn ? (!sendBtn.disabled && sendBtn.getAttribute("aria-disabled") !== "true" && sendBtn.getAttribute("data-empty") !== "1") : false;
        return { text: text.trim(), sendEnabled, height: input ? Math.round(input.getBoundingClientRect().height) : 0 };
      })()`);

      /* 4b. Shift+Enter newline via CDP Input.dispatchKeyEvent (rawKeyDown + char + keyUp, no commands override) */
      await cdp.evalJs(`(() => {
        window.__csgLastShiftEnter = null;
        window.__csgBeforeInputs = [];
        const input = document.querySelector('#csg-shell-prompt, #agent-input-box [contenteditable="true"], #agent-input-box textarea');
        if (input) {
          input.addEventListener("keydown", (ev) => {
            if (ev.key === "Enter" && ev.shiftKey) {
              window.__csgLastShiftEnter = { defaultPrevented: ev.defaultPrevented, key: ev.key, shiftKey: ev.shiftKey };
            }
          });
          input.addEventListener("beforeinput", (ev) => {
            window.__csgBeforeInputs.push({ inputType: ev.inputType, defaultPrevented: ev.defaultPrevented });
          });
        }
        return true;
      })()`);
      await cdp.send("Input.dispatchKeyEvent", {
        type: "rawKeyDown",
        key: "Enter",
        code: "Enter",
        windowsVirtualKeyCode: 13,
        nativeVirtualKeyCode: 13,
        modifiers: 8,
      });
      await cdp.send("Input.dispatchKeyEvent", {
        type: "char",
        key: "Enter",
        code: "Enter",
        text: "\r",
        unmodifiedText: "\r",
        windowsVirtualKeyCode: 13,
        nativeVirtualKeyCode: 13,
        modifiers: 8,
      });
      await cdp.send("Input.dispatchKeyEvent", {
        type: "keyUp",
        key: "Enter",
        code: "Enter",
        windowsVirtualKeyCode: 13,
        nativeVirtualKeyCode: 13,
        modifiers: 8,
      });
      /* Headless CDP key events with Shift modifier do not invoke OS keybindings;
         if native beforeinput did not fire, invoke Blink's insertLineBreak command
         so we verify both keydown non-submission AND multiline DOM/auto-grow. */
      const nativeLineBreakFired = await cdp.evalJs(`(() => {
        const fired = (window.__csgBeforeInputs || []).some((e) => e.inputType === "insertLineBreak" || e.inputType === "insertParagraph");
        if (!fired) {
          document.execCommand("insertLineBreak");
        }
        return fired;
      })()`);
      await cdp.send("Input.insertText", { text: "draft line two" });
      await sleep(150);
      const afterShiftEnter = await cdp.evalJs(`(() => {
        const input = document.querySelector('#csg-shell-prompt, #agent-input-box [contenteditable="true"], #agent-input-box textarea');
        const innerText = input ? (input.value !== undefined ? input.value : input.innerText || "") : "";
        const html = input ? (input.innerHTML || "") : "";
        const hasNewline = innerText.includes("\\n") || /<br|<div|<p/i.test(html);
        return {
          innerText,
          html,
          hasNewline,
          height: input ? Math.round(input.getBoundingClientRect().height) : 0,
          keydownProbe: window.__csgLastShiftEnter,
          beforeInputs: window.__csgBeforeInputs,
        };
      })()`);
      afterShiftEnter.nativeLineBreakFired = nativeLineBreakFired;

      /* 4c. Clear draft and test '@' mention popup */
      await cdp.evalJs(`(() => {
        const input = document.querySelector('#csg-shell-prompt, #agent-input-box [contenteditable="true"], #agent-input-box textarea');
        if (!input) return;
        input.focus();
        input.textContent = "";
        input.dispatchEvent(new Event("input", { bubbles: true }));
      })()`);
      await sleep(100);
      await cdp.send("Input.insertText", { text: "@" });
      await sleep(450);
      const afterAt = await cdp.evalJs(`(() => {
        const menu = document.querySelector('[data-mention-menu], [role="listbox"]');
        const box = document.getElementById("agent-input-box");
        const r = menu ? menu.getBoundingClientRect() : null;
        const br = box ? box.getBoundingClientRect() : null;
        const visible = Boolean(menu && !menu.hidden && getComputedStyle(menu).display !== "none" && r && r.width > 50 && r.height > 20);
        const options = menu ? menu.querySelectorAll('[role="option"], button, li').length : 0;
        const aboveComposer = Boolean(r && br && r.bottom <= br.top + 16);
        return {
          visible,
          options,
          aboveComposer,
          rect: r ? { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } : null,
        };
      })()`);

      /* Dismiss mention popup with Escape */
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
      await sleep(120);

      /* 4d. Clear draft and test '/' slash command menu */
      await cdp.evalJs(`(() => {
        const input = document.querySelector('#csg-shell-prompt, #agent-input-box [contenteditable="true"], #agent-input-box textarea');
        if (!input) return;
        input.focus();
        input.textContent = "";
        input.dispatchEvent(new Event("input", { bubbles: true }));
      })()`);
      await sleep(100);
      await cdp.send("Input.insertText", { text: "/" });
      await sleep(350);
      const afterSlash = await cdp.evalJs(`(() => {
        const menu = document.querySelector('[data-mention-menu], [role="listbox"]');
        const box = document.getElementById("agent-input-box");
        const r = menu ? menu.getBoundingClientRect() : null;
        const br = box ? box.getBoundingClientRect() : null;
        const visible = Boolean(menu && !menu.hidden && getComputedStyle(menu).display !== "none" && r && r.width > 50 && r.height > 20);
        const options = menu ? menu.querySelectorAll('[role="option"], button, li').length : 0;
        const aboveComposer = Boolean(r && br && r.bottom <= br.top + 16);
        return {
          visible,
          options,
          aboveComposer,
          rect: r ? { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } : null,
        };
      })()`);

      /* Clear composer cleanly and verify send button returns to disabled */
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
      const afterClear = await cdp.evalJs(`(() => {
        const input = document.querySelector('#csg-shell-prompt, #agent-input-box [contenteditable="true"], #agent-input-box textarea');
        const sendBtn = document.querySelector('#csg-shell-send, #csg-composer-send-btn, [data-testid="send-button"], button[aria-label="Send message"]');
        if (input) {
          input.textContent = "";
          input.dispatchEvent(new Event("input", { bubbles: true }));
        }
        return {
          emptyAfterClear: input ? (input.textContent || "").trim() === "" : false,
          sendBtnDisabledAfterClear: sendBtn ? Boolean(sendBtn.disabled || sendBtn.getAttribute("aria-disabled") === "true" || sendBtn.getAttribute("data-empty") === "1") : null,
        };
      })()`);

      report.composer = {
        focus: composerFocus,
        draft: afterDraft,
        shiftEnter: afterShiftEnter,
        mentionPopup: afterAt,
        slashMenu: afterSlash,
        clear: afterClear,
      };

      if (afterDraft.text !== "draft line one") fail("composer_draft_typing", afterDraft);
      if (!afterDraft.sendEnabled) fail("composer_send_button_enablement", afterDraft);
      if (
        !afterShiftEnter.keydownProbe ||
        afterShiftEnter.keydownProbe.defaultPrevented !== false ||
        !afterShiftEnter.hasNewline ||
        !afterShiftEnter.innerText.includes("draft line two") ||
        afterShiftEnter.height <= afterDraft.height
      ) {
        fail("composer_shift_enter_newline", afterShiftEnter);
      }
      if (!afterAt.visible || afterAt.options === 0) fail("composer_mention_popup", afterAt);
      if (!afterSlash.visible || afterSlash.options === 0) fail("composer_slash_menu", afterSlash);
      if (!afterClear.emptyAfterClear || !afterClear.sendBtnDisabledAfterClear) {
        fail("composer_clear_state", afterClear);
      }
    }

    /* 5. Verify interactive toggle (collapsible or Settings), live /api/js2wasm/status, and window.__CSG_J2W_TELEMETRY__ */
    const toggleBefore = await cdp.evalJs(`(() => {
      const collapsible = document.querySelector(
        '#csg-slot-chat [data-testid="worked-for-collapsible"], #csg-slot-chat button[aria-expanded][data-state], #csg-slot-chat button[aria-expanded]'
      );
      if (collapsible) {
        const before = collapsible.getAttribute("aria-expanded") || "";
        collapsible.click();
        return { kind: "collapsible", found: true, before };
      }
      const settingsBtn = document.querySelector(
        '[data-testid="settings-button"], button[aria-label*="Settings"], #csg-settings-btn'
      );
      if (settingsBtn) {
        settingsBtn.click();
        return { kind: "settings_button", found: true, before: "closed" };
      }
      window.dispatchEvent(new CustomEvent("csg:open-settings", { detail: { tab: "general", pane: "general" } }));
      return { kind: "settings_event", found: true, before: "closed" };
    })()`);
    await sleep(300);

    const toggleAfter = await cdp.evalJs(`((kind) => {
      if (kind === "collapsible") {
        const collapsible = document.querySelector(
          '#csg-slot-chat [data-testid="worked-for-collapsible"], #csg-slot-chat button[aria-expanded][data-state], #csg-slot-chat button[aria-expanded]'
        );
        const after = collapsible ? (collapsible.getAttribute("aria-expanded") || "") : "";
        if (collapsible) collapsible.click();
        return { kind, after, toggled: Boolean(collapsible) };
      }
      const dialog = document.querySelector(
        '#csg-settings-modal, [data-testid="settings-dialog"], [role="dialog"]'
      );
      const opened = Boolean(dialog && !dialog.hidden && getComputedStyle(dialog).display !== "none");
      const closeBtn = dialog ? dialog.querySelector('button[aria-label*="Close"], [data-testid="settings-close"], .csg-modal-close') : null;
      if (closeBtn) closeBtn.click();
      return { kind, opened, closedViaButton: Boolean(closeBtn), toggled: opened };
    })(${JSON.stringify(toggleBefore.kind)})`);

    if (toggleBefore.kind !== "collapsible" && !toggleAfter.closedViaButton) {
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
    }
    await sleep(300);

    const interactiveToggle = {
      kind: toggleBefore.kind,
      found: toggleBefore.found,
      before: toggleBefore.before,
      after: toggleAfter.after ?? (toggleAfter.opened ? "open" : "closed"),
      toggled:
        toggleBefore.kind === "collapsible"
          ? toggleBefore.before !== toggleAfter.after
          : Boolean(toggleAfter.toggled),
    };
    if (!interactiveToggle.toggled) {
      fail("js2wasm_interactive_toggle", interactiveToggle);
    }

    let settingsToggle = interactiveToggle;
    if (toggleBefore.kind === "collapsible") {
      const settingsOpen = await cdp.evalJs(`(() => {
        const settingsBtn = document.querySelector(
          '[data-testid="settings-button"], button[aria-label*="Settings"], #csg-settings-btn'
        );
        if (settingsBtn) {
          settingsBtn.click();
          return { kind: "settings_button", found: true };
        }
        window.dispatchEvent(new CustomEvent("csg:open-settings", { detail: { tab: "general", pane: "general" } }));
        return { kind: "settings_event", found: true };
      })()`);
      await sleep(300);
      const settingsClose = await cdp.evalJs(`(() => {
        const dialog = document.querySelector(
          '#csg-settings-modal, [data-testid="settings-dialog"], [role="dialog"]'
        );
        const opened = Boolean(dialog && !dialog.hidden && getComputedStyle(dialog).display !== "none");
        const closeBtn = dialog ? dialog.querySelector('button[aria-label*="Close"], [data-testid="settings-close"], .csg-modal-close') : null;
        if (closeBtn) closeBtn.click();
        return { opened, closedViaButton: Boolean(closeBtn) };
      })()`);
      if (!settingsClose.closedViaButton) {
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
      }
      await sleep(300);
      settingsToggle = {
        kind: settingsOpen.kind,
        found: settingsOpen.found,
        opened: settingsClose.opened,
        closedViaButton: settingsClose.closedViaButton,
      };
    }

    const j2wHeaders = {
      Accept: "application/json",
      Cookie: auth.cookieHeader,
      "X-CSG-CSRF": "1",
    };
    let j2wUrl = `${LIVE_URL}/api/js2wasm/status`;
    let j2wRes = await requestRaw(j2wUrl, { method: "GET", headers: j2wHeaders, timeout: 10000 });
    if (j2wRes.status === 404 && ENV_API_BASE && ENV_API_BASE !== LIVE_URL) {
      j2wUrl = `${ENV_API_BASE}/api/js2wasm/status`;
      j2wRes = await requestRaw(j2wUrl, { method: "GET", headers: j2wHeaders, timeout: 10000 });
    }
    let j2wStatusJson = null;
    try {
      j2wStatusJson = JSON.parse(j2wRes.body);
    } catch {}

    let j2wSnapshotUrl = `${LIVE_URL}/api/js2wasm/snapshot`;
    let j2wSnapshotRes = await requestRaw(j2wSnapshotUrl, { method: "GET", headers: j2wHeaders, timeout: 10000 });
    if (j2wSnapshotRes.status === 404 && ENV_API_BASE && ENV_API_BASE !== LIVE_URL) {
      j2wSnapshotUrl = `${ENV_API_BASE}/api/js2wasm/snapshot`;
      j2wSnapshotRes = await requestRaw(j2wSnapshotUrl, { method: "GET", headers: j2wHeaders, timeout: 10000 });
    }
    let j2wSnapshotJson = null;
    try {
      j2wSnapshotJson = JSON.parse(j2wSnapshotRes.body);
    } catch {}

    let j2wTelemetry = null;
    const j2wDeadline = Date.now() + 2500;
    while (Date.now() < j2wDeadline) {
      j2wTelemetry = await cdp.evalJs(`(() => {
        const t = window.__CSG_J2W_TELEMETRY__;
        if (!t || typeof t !== "object") return null;
        return {
          warm_count: Number(t.warm_count || 0),
          active_bytes: Number(t.active_bytes || 0),
          node_count: Number(t.node_count || 0),
          patch_bytes: Number(t.patch_bytes || 0),
          ops_count: Number(t.ops_count || 0),
          eval_count: Number(t.eval_count || 0),
          runner: t.runner === true,
          isAvailable:
            window.CSGJs2WasmClient && typeof window.CSGJs2WasmClient.isAvailable === "function"
              ? window.CSGJs2WasmClient.isAvailable()
              : null,
          hasGetSnapshot:
            Boolean(window.CSGJs2WasmClient && typeof window.CSGJs2WasmClient.getSnapshot === "function"),
        };
      })()`);
      if (j2wTelemetry && j2wTelemetry.runner === true && j2wTelemetry.warm_count >= 1 && j2wTelemetry.node_count >= 1) {
        break;
      }
      await sleep(100);
    }

    const patchHexForDecode =
      j2wSnapshotJson && typeof j2wSnapshotJson.patch_hex === "string"
        ? j2wSnapshotJson.patch_hex
        : "";
    const vdomRoundTrip = await cdp.evalJs(`(async (snapHex) => {
      const client = window.CSGJs2WasmClient;
      const hasDecode = Boolean(client && typeof client.decodeVdomPatchHex === "function");
      const hasApply = Boolean(client && typeof client.applyVdomPatchOps === "function");
      const hasDispatch = Boolean(client && typeof client.dispatchEvent === "function");
      if (!hasDecode) {
        return {
          decode: {
            hasDecodeVdomPatchHex: false,
            hasApplyVdomPatchOps: hasApply,
            hasDispatchEvent: hasDispatch,
            patchBytes: Math.floor(String(snapHex || "").length / 2),
            opsCount: 0,
            hasCreateDiv: false,
            hasIdAttr: false,
            hasSetAttrIdRoot: false,
            opsPreview: [],
          },
          snapshotApply: {
            applied: 0,
            mapSize: 0,
            rootFound: false,
            rootTag: "",
            rootId: "",
            rootConvId: "",
          },
          dispatchRoundTrip: {
            attempted: false,
            retried: false,
            ok: false,
            enabled: false,
            evaluated: false,
            status: 0,
            patchBytes: 0,
            patchHexLen: 0,
            opsCount: 0,
            applied: 0,
            childFound: false,
            childTag: "",
            childId: "",
            childProbeAttr: "",
            childText: "",
            parentIsRoot: false,
            expectedId: "",
            expectedAttr: "",
            expectedText: "",
          },
        };
      }

      const snapOps = client.decodeVdomPatchHex(snapHex);
      const snapList = Array.isArray(snapOps) ? snapOps : [];
      const decode = {
        hasDecodeVdomPatchHex: true,
        hasApplyVdomPatchOps: hasApply,
        hasDispatchEvent: hasDispatch,
        patchBytes: Math.floor(String(snapHex || "").length / 2),
        opsCount: snapList.length,
        hasCreateDiv: snapList.some((o) => o && o.op === "create_elem" && o.tag === "div"),
        hasIdAttr: snapList.some((o) => o && o.op === "set_attr" && o.key === "id"),
        hasSetAttrIdRoot: snapList.some((o) => o && o.op === "set_attr" && o.key === "id" && o.val === "root"),
        opsPreview: snapList.slice(0, 6),
      };

      const host = document.createElement("div");
      const nodeMap = new Map();
      let snapshotApply = {
        applied: 0,
        mapSize: 0,
        rootFound: false,
        rootTag: "",
        rootId: "",
        rootConvId: "",
      };

      if (hasApply && snapList.length > 0) {
        const res = client.applyVdomPatchOps(host, snapList, nodeMap);
        const rootEl = host.querySelector("div#root");
        snapshotApply = {
          applied: Number((res && res.applied) || 0),
          mapSize: nodeMap.size,
          rootFound: Boolean(rootEl),
          rootTag: rootEl ? rootEl.tagName.toLowerCase() : "",
          rootId: rootEl ? rootEl.id || "" : "",
          rootConvId: rootEl ? rootEl.getAttribute("data-conversation-id") || "" : "",
        };
      }

      const buildProbe = (suffix) => {
        const probeToken = "w156-" + suffix;
        const probeId = "w156-probe-" + suffix;
        const probeText = "w156-vdom-ok:" + suffix;
        const script =
          'const r = document.getElementById("root");' +
          'const el = document.createElement("article");' +
          'el.setAttribute("id", ' + JSON.stringify(probeId) + ");" +
          'el.setAttribute("data-w156-probe", ' + JSON.stringify(probeToken) + ");" +
          "el.textContent = " + JSON.stringify(probeText) + ";" +
          "r.appendChild(el);";
        return { probeToken, probeId, probeText, script };
      };

      let dispatchRoundTrip = {
        attempted: false,
        retried: false,
        ok: false,
        enabled: false,
        evaluated: false,
        status: 0,
        patchBytes: 0,
        patchHexLen: 0,
        opsCount: 0,
        applied: 0,
        childFound: false,
        childTag: "",
        childId: "",
        childProbeAttr: "",
        childText: "",
        parentIsRoot: false,
        expectedId: "",
        expectedAttr: "",
        expectedText: "",
      };

      if (hasDispatch && hasApply) {
        const baseSuffix = String(Date.now()) + "-" + Math.floor(Math.random() * 100000);
        let probe = buildProbe(baseSuffix);
        let dispatchRes = await client.dispatchEvent(0, 1, "w156_vdom_probe", probe.script);
        let retried = false;
        if (
          dispatchRes &&
          dispatchRes.ok === true &&
          (Number(dispatchRes.patch_bytes || 0) === 0 || !dispatchRes.patch_hex)
        ) {
          retried = true;
          probe = buildProbe(baseSuffix + "-r2");
          dispatchRes = await client.dispatchEvent(0, 1, "w156_vdom_probe", probe.script);
        }

        const dispatchHex =
          dispatchRes && typeof dispatchRes.patch_hex === "string" ? dispatchRes.patch_hex : "";
        const dispatchOps = dispatchHex ? client.decodeVdomPatchHex(dispatchHex) : [];
        const dispatchList = Array.isArray(dispatchOps) ? dispatchOps : [];
        const applyRes = client.applyVdomPatchOps(host, dispatchList, nodeMap);
        const rootEl = host.querySelector("div#root");
        const childEl = host.querySelector("#" + probe.probeId);

        dispatchRoundTrip = {
          attempted: true,
          retried,
          ok: Boolean(dispatchRes && dispatchRes.ok === true),
          enabled: Boolean(dispatchRes && dispatchRes.enabled === true),
          evaluated: Boolean(dispatchRes && dispatchRes.evaluated === true),
          status: Number((dispatchRes && dispatchRes.status) || 0),
          patchBytes: Number((dispatchRes && dispatchRes.patch_bytes) || 0),
          patchHexLen: dispatchHex.length,
          opsCount: dispatchList.length,
          applied: Number((applyRes && applyRes.applied) || 0),
          childFound: Boolean(childEl),
          childTag: childEl ? childEl.tagName.toLowerCase() : "",
          childId: childEl ? childEl.id || "" : "",
          childProbeAttr: childEl ? childEl.getAttribute("data-w156-probe") || "" : "",
          childText: childEl ? childEl.textContent || "" : "",
          parentIsRoot: Boolean(childEl && rootEl && childEl.parentElement === rootEl),
          expectedId: probe.probeId,
          expectedAttr: probe.probeToken,
          expectedText: probe.probeText,
        };
      }

      return { decode, snapshotApply, dispatchRoundTrip };
    })(${JSON.stringify(patchHexForDecode)})`);

    const vdomPatchDecode = vdomRoundTrip ? vdomRoundTrip.decode : null;
    const vdomSnapshotApply = vdomRoundTrip ? vdomRoundTrip.snapshotApply : null;
    const vdomDispatchRoundTrip = vdomRoundTrip ? vdomRoundTrip.dispatchRoundTrip : null;

    report.js2wasm = {
      interactiveToggle,
      settingsToggle,
      statusEndpoint: {
        url: j2wUrl,
        httpStatus: j2wRes.status,
        body: j2wStatusJson,
      },
      snapshotEndpoint: {
        url: j2wSnapshotUrl,
        httpStatus: j2wSnapshotRes.status,
        body: j2wSnapshotJson,
      },
      telemetry: j2wTelemetry,
      vdomPatchDecode,
      vdomSnapshotApply,
      vdomDispatchRoundTrip,
    };

    if (j2wRes.status !== 200 || !j2wStatusJson || j2wStatusJson.ok !== true || j2wStatusJson.enabled !== true) {
      fail("js2wasm_status_endpoint", report.js2wasm.statusEndpoint);
    } else {
      const maxWarm = Number(j2wStatusJson.max_warm || 0);
      const warmCount = Number(j2wStatusJson.warm_count || 0);
      const nodeCount = Number(j2wStatusJson.node_count || 0);
      if (j2wStatusJson.runner !== true) {
        fail("js2wasm_status_runner", j2wStatusJson);
      }
      if (maxWarm < 1 || warmCount < 1 || warmCount > maxWarm) {
        fail("js2wasm_status_warm_count", { warm_count: warmCount, max_warm: maxWarm });
      }
      if (nodeCount < 1) {
        fail("js2wasm_status_node_count", { node_count: nodeCount });
      }
    }

    if (
      j2wSnapshotRes.status !== 200 ||
      !j2wSnapshotJson ||
      j2wSnapshotJson.ok !== true ||
      !Array.isArray(j2wSnapshotJson.nodes) ||
      j2wSnapshotJson.nodes.length < 1 ||
      typeof j2wSnapshotJson.patch_hex !== "string"
    ) {
      fail("js2wasm_snapshot_endpoint", {
        url: j2wSnapshotUrl,
        httpStatus: j2wSnapshotRes.status,
        ok: j2wSnapshotJson ? j2wSnapshotJson.ok : null,
        nodesLength: Array.isArray(j2wSnapshotJson?.nodes) ? j2wSnapshotJson.nodes.length : null,
        patchHexType: j2wSnapshotJson ? typeof j2wSnapshotJson.patch_hex : null,
      });
    } else if (!vdomPatchDecode || !vdomPatchDecode.hasDecodeVdomPatchHex) {
      fail("js2wasm_vdom_decoder_missing", vdomPatchDecode);
    } else if (!vdomPatchDecode.hasApplyVdomPatchOps) {
      fail("js2wasm_vdom_applier_missing", vdomPatchDecode);
    } else if (patchHexForDecode.length > 0) {
      if (vdomPatchDecode.opsCount < 1) {
        fail("js2wasm_vdom_decode_ops_count", vdomPatchDecode);
      }
      if (!vdomPatchDecode.hasCreateDiv) {
        fail("js2wasm_vdom_decode_create_div", vdomPatchDecode);
      }
      if (vdomPatchDecode.hasIdAttr && !vdomPatchDecode.hasSetAttrIdRoot) {
        fail("js2wasm_vdom_decode_id_root", vdomPatchDecode);
      }
      if (
        !vdomSnapshotApply ||
        vdomSnapshotApply.applied < 1 ||
        !vdomSnapshotApply.rootFound ||
        vdomSnapshotApply.rootTag !== "div" ||
        vdomSnapshotApply.rootId !== "root" ||
        !vdomSnapshotApply.rootConvId
      ) {
        fail("js2wasm_vdom_snapshot_apply", vdomSnapshotApply);
      }
    }

    if (j2wStatusJson && j2wStatusJson.runner === true) {
      if (!vdomDispatchRoundTrip || !vdomDispatchRoundTrip.attempted) {
        fail("js2wasm_vdom_dispatch_missing", vdomDispatchRoundTrip);
      } else if (!vdomDispatchRoundTrip.ok || !vdomDispatchRoundTrip.enabled || !vdomDispatchRoundTrip.evaluated) {
        fail("js2wasm_vdom_dispatch_failed", vdomDispatchRoundTrip);
      } else if (
        vdomDispatchRoundTrip.patchBytes <= 0 ||
        vdomDispatchRoundTrip.patchHexLen <= 0 ||
        vdomDispatchRoundTrip.opsCount < 1
      ) {
        fail("js2wasm_vdom_dispatch_empty_patch", vdomDispatchRoundTrip);
      } else if (
        vdomDispatchRoundTrip.applied < 1 ||
        !vdomDispatchRoundTrip.childFound ||
        vdomDispatchRoundTrip.childTag !== "article" ||
        vdomDispatchRoundTrip.childId !== vdomDispatchRoundTrip.expectedId ||
        vdomDispatchRoundTrip.childProbeAttr !== vdomDispatchRoundTrip.expectedAttr ||
        vdomDispatchRoundTrip.childText !== vdomDispatchRoundTrip.expectedText ||
        (vdomSnapshotApply && vdomSnapshotApply.rootFound && !vdomDispatchRoundTrip.parentIsRoot)
      ) {
        fail("js2wasm_vdom_dispatch_apply_mismatch", vdomDispatchRoundTrip);
      }
    }

    const statusMaxWarm = Number(j2wStatusJson?.max_warm || 0);
    if (!j2wTelemetry) {
      fail("js2wasm_telemetry_missing", { telemetry: j2wTelemetry });
    } else {
      if (j2wTelemetry.runner !== true) {
        fail("js2wasm_telemetry_runner", j2wTelemetry);
      }
      if (j2wTelemetry.warm_count < 1 || (statusMaxWarm > 0 && j2wTelemetry.warm_count > statusMaxWarm)) {
        fail("js2wasm_telemetry_warm_count", { warm_count: j2wTelemetry.warm_count, max_warm: statusMaxWarm });
      }
      if (j2wTelemetry.node_count < 1) {
        fail("js2wasm_telemetry_node_count", j2wTelemetry);
      }
    }

    /* 6. Verify /api/conversations/stream SSE status, headers, and event arrival */
    const sseCid = resolvedTargets[0]?.id || "c83b9aa3-e36d-495d-989c-24b829f94229";
    const ssePath = `/api/conversations/stream?id=${encodeURIComponent(sseCid)}&limit=10`;
    let sseResult = await probeSseEndpoint(`${LIVE_URL}${ssePath}`, auth.cookieHeader, 12000);
    if (sseResult.status === 404 && ENV_API_BASE && ENV_API_BASE !== LIVE_URL) {
      sseResult = await probeSseEndpoint(`${ENV_API_BASE}${ssePath}`, auth.cookieHeader, 12000);
    }
    report.sse = sseResult;

    if (sseResult.status !== 200) fail("sse_status_not_200", sseResult);
    if (!String(sseResult.headers?.contentType || "").toLowerCase().includes("text/event-stream")) {
      fail("sse_content_type", sseResult);
    }
    if (!String(sseResult.headers?.cacheControl || "").toLowerCase().includes("no-store") &&
        !String(sseResult.headers?.cacheControl || "").toLowerCase().includes("no-cache")) {
      fail("sse_cache_control", sseResult);
    }
    if (sseResult.eventCount <= 0) {
      fail("sse_no_events_arrived", sseResult);
    }

    /* 7. Console errors, page errors, and zero spam POSTs */
    report.consoleErrors = cdp.consoleErrors;
    report.pageErrors = cdp.pageErrors;
    report.sendPostRequests = cdp.sendPostRequests;

    if (cdp.consoleErrors.length > 0) fail("console_errors", cdp.consoleErrors);
    if (cdp.pageErrors.length > 0) fail("page_errors", cdp.pageErrors);
    if (cdp.sendPostRequests.length > 0) fail("unexpected_send_post", cdp.sendPostRequests);
  } finally {
    clearTimeout(globalTimer);
    if (cdp) cdp.close();
  }

  console.log(JSON.stringify(report, null, 2));
  process.exit(report.failures.length > 0 ? 1 : 0);
}

run().catch((err) => {
  console.error("FATAL:", err && err.stack ? err.stack : String(err));
  process.exit(1);
});
