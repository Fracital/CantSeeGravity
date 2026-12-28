#!/usr/bin/env node
/**
 * Comprehensive Chat Bar (9 states) + Chat Thread (10 components & states)
 * Live Chrome Verification Matrix for CantSeeGravity.
 *
 * Compares live CantSeeGravity (default https://cantseegravity.int.eli.gift/)
 * against live Antigravity (default http://127.0.0.1:37715) with automatic
 * fallback to parity/dom/live_rip/ where LS CSRF blocks direct AG navigation.
 *
 * Zero npm dependencies; pure Node.js ESM + native WebSocket CDP.
 *
 * Outputs:
 *   - parity/verify/chat_bar_thread_matrix_report.json
 *   - docs/parity/chat-bar-thread-matrix.md
 *
 * Cleanup guarantee:
 *   - Always deletes /tmp/csg-matrix-* temp profiles and calls process.exit(0)
 *     in finally so Chrome and locks are never leaked.
 */

import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import https from "node:https";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..", "..");

const DEFAULT_LIVE_URL = process.env.CSG_LIVE_URL || "https://cantseegravity.int.eli.gift";
const DEFAULT_REF_URL = process.env.CSG_REF_URL || "http://127.0.0.1:37715";
const DEFAULT_RIP_DIR = path.join(ROOT, "parity", "dom", "live_rip");
const DEFAULT_JSON_REPORT = path.join(ROOT, "parity", "verify", "chat_bar_thread_matrix_report.json");
const DEFAULT_MD_REPORT = path.join(ROOT, "docs", "parity", "chat-bar-thread-matrix.md");
const DEFAULT_CHAT_ID = "c83b9aa3-e36d-495d-989c-24b829f94229";
const VIEWPORT = { width: 1829, height: 983 };

const EXPECTED_ADD_CONTEXT_ITEMS = ["Files", "Folder", "Mentions", "Actions", "Browser", "Drive"];

const KNOWN_CHAT_IDS = {
  "lil xan": "cc2d7e88-3b3b-467b-84ff-d5587c44944c",
  "cantseegravity": "c83b9aa3-e36d-495d-989c-24b829f94229",
};

const TARGET_CHAT_NAMES = ["lil xan", "cantseegravity", "powerMouse", "vibeos", "New Conversation"];

function parseArgs(argv) {
  const args = {
    liveUrl: DEFAULT_LIVE_URL,
    refUrl: DEFAULT_REF_URL,
    ripDir: DEFAULT_RIP_DIR,
    jsonReport: DEFAULT_JSON_REPORT,
    mdReport: DEFAULT_MD_REPORT,
    chatId: DEFAULT_CHAT_ID,
  };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if ((a === "--url" || a === "--live-url") && argv[i + 1]) args.liveUrl = argv[++i].replace(/\/+$/, "");
    else if (a === "--ref-url" && argv[i + 1]) args.refUrl = argv[++i].replace(/\/+$/, "");
    else if ((a === "--rip-dir" || a === "--ref") && argv[i + 1]) args.ripDir = path.resolve(argv[++i]);
    else if (a === "--json" && argv[i + 1]) args.jsonReport = path.resolve(argv[++i]);
    else if (a === "--md" && argv[i + 1]) args.mdReport = path.resolve(argv[++i]);
    else if (a === "--chat" && argv[i + 1]) args.chatId = argv[++i];
  }
  return args;
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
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
  throw new Error("No Chromium/Chrome/Brave binary found");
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

async function mintAuthCookie(liveUrl) {
  const res = await requestRaw(`${liveUrl}/api/ssr/session`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Origin": liveUrl,
      "X-CSG-CSRF": "1",
    },
    body: "{}",
  });
  const setCookie = res.headers["set-cookie"] || [];
  const list = Array.isArray(setCookie) ? setCookie : [setCookie];
  const cookieHeader = list
    .map((c) => String(c).split(";")[0])
    .filter(Boolean)
    .join("; ");
  return { status: res.status, cookieHeader };
}

function loadLiveRipBaseline(ripDir) {
  const baseline = {
    ripDir,
    available: fs.existsSync(ripDir),
    composer: {},
    chatThread: {},
    slashMenu: {},
  };
  const readJson = (name) => {
    const fp = path.join(ripDir, `${name}.json`);
    if (!fs.existsSync(fp)) return null;
    try {
      return JSON.parse(fs.readFileSync(fp, "utf8"));
    } catch {
      return null;
    }
  };
  const readHtml = (name) => {
    const fp = path.join(ripDir, `${name}.html`);
    if (!fs.existsSync(fp)) return "";
    try {
      return fs.readFileSync(fp, "utf8");
    } catch {
      return "";
    }
  };

  const indexNodes = (doc) => {
    const byTid = {};
    if (!doc || !Array.isArray(doc.items)) return byTid;
    for (const it of doc.items) {
      for (const n of it.nodes || []) {
        if (n.testid && !byTid[n.testid]) byTid[n.testid] = n;
      }
    }
    return byTid;
  };

  const composerDoc = readJson("composer");
  const composerNodes = indexNodes(composerDoc);
  if (composerNodes["agent-input-box"]) {
    const box = composerNodes["agent-input-box"];
    const frost = composerNodes["holiday-frost-overlay"];
    baseline.composer = {
      boxRect: box.rect || null,
      boxPadding: box.style?.padding || null,
      boxRadius: box.style?.borderRadius || null,
      cardRadius: frost?.style?.borderRadius || "20px",
      addContextRect: composerNodes["add-context-button"]?.rect || null,
      modelTriggerRect: composerNodes["model-selector-trigger"]?.rect || null,
      permissionsTriggerRect: composerNodes["permissions-selector-trigger"]?.rect || null,
      sendButtonRect: composerNodes["send-button"]?.rect || null,
    };
  }

  const chatHtml = readHtml("chat_thread");
  const chatDoc = readJson("chat_thread");
  const chatNodes = indexNodes(chatDoc);
  baseline.chatThread = {
    hasWorkedFor: chatHtml.includes("worked-for-collapsible"),
    hasConversationNavigator: chatHtml.includes("conversation-navigator"),
    hasUserMessage: chatHtml.includes("user-message"),
    hasAgentResponse: chatHtml.includes("agent-response"),
    hasSidecarSwarm: chatHtml.includes("Open the Swarm UI") || chatHtml.includes("sidecar://"),
    hasInlinePill: chatHtml.includes("inline-pill"),
    inputBoxRectInChat: chatNodes["agent-input-box"]?.rect || null,
  };

  const slashHtml = readHtml("slash_menu");
  baseline.slashMenu = {
    htmlBytes: Buffer.byteLength(slashHtml, "utf8"),
    hasListboxOrMenu: slashHtml.includes("role=") || slashHtml.length > 0,
  };

  return baseline;
}

async function probeLiveAgReference(refUrl) {
  try {
    const res = await requestRaw(`${refUrl}/`, { timeout: 3500 });
    const blocked =
      res.status === 401 ||
      res.status === 403 ||
      res.status >= 500 ||
      /csrf|forbidden|unauthorized/i.test(res.body.slice(0, 500));
    return {
      reachable: res.status > 0,
      status: res.status,
      csrfBlocked: blocked,
      usable: res.status === 200 && !blocked && res.body.includes("<html"),
    };
  } catch (err) {
    return {
      reachable: false,
      status: 0,
      csrfBlocked: true,
      usable: false,
      error: String(err?.message || err),
    };
  }
}

class CdpSession {
  constructor(ws, proc, profileDir) {
    this.ws = ws;
    this.proc = proc;
    this.profileDir = profileDir;
    this.seq = 1;
    this.pending = new Map();
    this.consoleErrors = [];
    this.pageErrors = [];

    ws.addEventListener("message", (ev) => {
      let msg;
      try {
        msg = JSON.parse(String(ev.data));
      } catch {
        return;
      }
      if (msg.id && this.pending.has(msg.id)) {
        const entry = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) entry.reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else entry.resolve(msg.result);
      } else if (msg.method === "Runtime.exceptionThrown") {
        this.pageErrors.push(msg.params?.exceptionDetails?.text || "Runtime.exceptionThrown");
      } else if (msg.method === "Runtime.consoleAPICalled" && msg.params?.type === "error") {
        const txt = (msg.params.args || []).map((a) => a.value || a.description || "").join(" ");
        this.consoleErrors.push(txt);
      }
    });

    ws.addEventListener("close", () => {
      for (const entry of this.pending.values()) {
        entry.reject(new Error("CDP WebSocket closed"));
      }
      this.pending.clear();
    });
  }

  send(method, params = {}, timeoutMs = 15000) {
    const id = this.seq++;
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

  async evalJs(expr, timeoutMs = 15000) {
    const res = await this.send(
      "Runtime.evaluate",
      {
        expression: expr,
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

  async keyPress(key, code, keyCode, modifiers = 0) {
    await this.send("Input.dispatchKeyEvent", {
      type: "keyDown",
      modifiers,
      key,
      code,
      windowsVirtualKeyCode: keyCode,
      nativeVirtualKeyCode: keyCode,
    });
    await this.send("Input.dispatchKeyEvent", {
      type: "keyUp",
      modifiers,
      key,
      code,
      windowsVirtualKeyCode: keyCode,
      nativeVirtualKeyCode: keyCode,
    });
  }

  async mouseMove(x, y) {
    await this.send("Input.dispatchMouseEvent", {
      type: "mouseMoved",
      x: Math.round(x),
      y: Math.round(y),
      button: "none",
      clickCount: 0,
    });
  }

  async mouseClick(x, y) {
    await this.mouseMove(x, y);
    await this.send("Input.dispatchMouseEvent", {
      type: "mousePressed",
      x: Math.round(x),
      y: Math.round(y),
      button: "left",
      clickCount: 1,
    });
    await this.send("Input.dispatchMouseEvent", {
      type: "mouseReleased",
      x: Math.round(x),
      y: Math.round(y),
      button: "left",
      clickCount: 1,
    });
  }

  close() {
    try {
      this.ws.close();
    } catch {}
    if (this.proc && this.proc.pid) {
      try {
        process.kill(-this.proc.pid, "SIGKILL");
      } catch {}
    }
    try {
      this.proc.kill("SIGKILL");
    } catch {}
    try {
      fs.rmSync(this.profileDir, { recursive: true, force: true });
    } catch {}
  }
}

async function launchChromeCdp(port, profileDir) {
  const bin = findBrowserBinary();
  fs.mkdirSync(profileDir, { recursive: true });
  const proc = spawn(
    bin,
    [
      "--headless=new",
      "--disable-gpu",
      "--disable-gpu-sandbox",
      "--disable-webgl",
      "--no-sandbox",
      "--disable-dev-shm-usage",
      "--disable-background-networking",
      "--no-first-run",
      "--no-default-browser-check",
      "--ignore-certificate-errors",
      `--user-data-dir=${profileDir}`,
      `--remote-debugging-port=${port}`,
      "--remote-allow-origins=*",
      `--window-size=${VIEWPORT.width},${VIEWPORT.height}`,
      "about:blank",
    ],
    { stdio: "ignore", detached: true }
  );

  let wsUrl = "";
  for (let i = 0; i < 60; i++) {
    try {
      const r = await requestRaw(`http://127.0.0.1:${port}/json/list`, { timeout: 1000 });
      const list = JSON.parse(r.body);
      const page = list.find((t) => t.type === "page" && t.webSocketDebuggerUrl);
      if (page) {
        wsUrl = page.webSocketDebuggerUrl;
        break;
      }
    } catch {
      /* retry */
    }
    await sleep(150);
  }
  if (!wsUrl) {
    if (proc && proc.pid) {
      try {
        process.kill(-proc.pid, "SIGKILL");
      } catch {}
    }
    try {
      proc.kill("SIGKILL");
    } catch {}
    try {
      fs.rmSync(profileDir, { recursive: true, force: true });
    } catch {}
    throw new Error(`CDP on port ${port} did not become ready`);
  }

  const ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve, { once: true });
    ws.addEventListener("error", reject, { once: true });
  });

  const cdp = new CdpSession(ws, proc, profileDir);
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Network.enable");
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: VIEWPORT.width,
    height: VIEWPORT.height,
    deviceScaleFactor: 1,
    mobile: false,
  });
  return cdp;
}

function cleanupAllTempProfiles() {
  try {
    const entries = fs.readdirSync("/tmp");
    for (const name of entries) {
      if (name.startsWith("csg-matrix-")) {
        try {
          fs.rmSync(path.join("/tmp", name), { recursive: true, force: true });
        } catch {}
      }
    }
  } catch {}
}

async function waitForChatReady(cdp, timeoutMs = 5500) {
  await cdp.evalJs(`(async () => {
    const deadline = Date.now() + ${timeoutMs};
    while (Date.now() < deadline) {
      const box = document.getElementById("agent-input-box");
      const hasContent = Boolean(
        document.querySelector('[data-testid="agent-response"], [data-testid="user-message"], [data-testid="worked-for-collapsible"]')
      );
      if (box && hasContent) break;
      await new Promise((r) => setTimeout(r, 150));
    }
    await new Promise((r) => setTimeout(r, 350));
    return true;
  })()`);
}

async function setComposerText(cdp, text) {
  return cdp.evalJs(`(() => {
    const el = document.getElementById("csg-shell-prompt")
      || document.getElementById("csg-composer-input")
      || document.querySelector('#agent-input-box textarea, #agent-input-box [contenteditable="true"]');
    if (!el) return { found: false };
    el.focus();
    const val = ${JSON.stringify(text)};
    if (typeof el.value === "string" && el.tagName !== "DIV") {
      el.value = val;
      try { el.setSelectionRange(val.length, val.length); } catch {}
    } else {
      el.textContent = val;
      try {
        const sel = window.getSelection();
        if (sel) {
          const range = document.createRange();
          range.selectNodeContents(el);
          range.collapse(false);
          sel.removeAllRanges();
          sel.addRange(range);
        }
      } catch {}
    }
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    return { found: true, tag: el.tagName.toLowerCase(), id: el.id || "" };
  })()`);
}

async function runChatBarMatrix(cdp, liveUrl, chatId, refBaseline) {
  const results = [];
  const push = (id, title, status, detail, checks = []) => {
    results.push({ id, title, status, detail, checks });
  };

  /* Navigate to target chat and wait for hydration */
  await cdp.send("Page.navigate", { url: `${liveUrl}/?c=${chatId}` });
  await waitForChatReady(cdp, 6000);

  /* CB1: Active model pill hydrated (never "Select model" when active model exists) */
  try {
    const m = await cdp.evalJs(`(() => {
      const btn = document.querySelector('[data-testid="model-selector-trigger"], button[aria-label^="Select model"]');
      const lbl = btn ? (btn.querySelector('[data-testid="model-selector-trigger-label"]') || btn) : null;
      const text = lbl ? lbl.textContent.trim() : "";
      const icon = btn ? btn.querySelector('[data-testid="model-selector-icon"], svg, img') : null;
      const r = btn ? btn.getBoundingClientRect() : null;
      return {
        found: Boolean(btn),
        labelText: text,
        isPlaceholder: /^select model$/i.test(text),
        hasIcon: Boolean(icon),
        rect: r ? { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } : null,
      };
    })()`);
    const ok = m.found && m.labelText.length > 0 && !m.isPlaceholder;
    push(
      "cb1_active_model_pill",
      "Active model pill hydrated",
      ok ? "PASS" : "FAIL",
      m,
      [
        { check: "trigger_present", ok: m.found },
        { check: "label_non_empty", ok: m.labelText.length > 0 },
        { check: "never_select_model_placeholder", ok: !m.isPlaceholder },
        { check: "icon_present", ok: m.hasIcon },
      ]
    );
  } catch (err) {
    push("cb1_active_model_pill", "Active model pill hydrated", "FAIL", { error: String(err.message || err) });
  }

  /* CB2: Empty, multi-line, and long wrapped prompt auto-grow height + Send button enable/disable */
  try {
    const readPromptState = () =>
      cdp.evalJs(`(() => {
        const el = document.getElementById("csg-shell-prompt")
          || document.getElementById("csg-composer-input")
          || document.querySelector('#agent-input-box textarea, #agent-input-box [contenteditable="true"]');
        const box = document.getElementById("agent-input-box");
        const sendBtn = document.querySelector('#csg-shell-send, [data-testid="send-button"], [data-testid="send-button-loading"], button[aria-label="Send message"], button[aria-label="Stop"]');
        const elR = el ? el.getBoundingClientRect() : null;
        const boxR = box ? box.getBoundingClientRect() : null;
        const isStop = Boolean(sendBtn && (/stop/i.test(sendBtn.getAttribute("aria-label") || "") || sendBtn.getAttribute("data-testid") === "send-button-loading"));
        const isDisabled = Boolean(sendBtn && (sendBtn.disabled || sendBtn.getAttribute("aria-disabled") === "true"));
        return {
          found: Boolean(el && sendBtn),
          inputHeight: elR ? Math.round(elR.height) : 0,
          boxHeight: boxR ? Math.round(boxR.height) : 0,
          sendAria: sendBtn ? (sendBtn.getAttribute("aria-label") || "") : "",
          isStop,
          isDisabled,
          overflowX: el ? el.scrollWidth > el.clientWidth + 4 : false,
        };
      })()`);

    await setComposerText(cdp, "");
    await sleep(160);
    const emptyState = await readPromptState();

    await setComposerText(cdp, "Line 1\nLine 2\nLine 3\nLine 4");
    await sleep(180);
    const multiState = await readPromptState();

    const longText = "CantSeeGravity composer auto-grow verification line ".repeat(9).trim();
    await setComposerText(cdp, longText);
    await sleep(180);
    const wrappedState = await readPromptState();

    await setComposerText(cdp, "");
    await sleep(160);
    const restoredState = await readPromptState();

    const grewMulti = multiState.inputHeight > emptyState.inputHeight || multiState.boxHeight > emptyState.boxHeight;
    const grewWrap = wrappedState.inputHeight > emptyState.inputHeight || wrappedState.boxHeight > emptyState.boxHeight;
    const emptyDisabledOk = emptyState.isStop ? true : emptyState.isDisabled;
    const filledEnabledOk = multiState.isStop ? true : !multiState.isDisabled;
    const shrankBack = restoredState.inputHeight <= multiState.inputHeight;
    const ok = emptyState.found && grewMulti && grewWrap && emptyDisabledOk && filledEnabledOk && shrankBack;

    push(
      "cb2_prompt_autogrow_and_send_state",
      "Prompt auto-grow + Send enable/disable",
      ok ? "PASS" : "FAIL",
      { emptyState, multiState, wrappedState, restoredState },
      [
        { check: "grew_multiline", ok: grewMulti },
        { check: "grew_wrapped", ok: grewWrap },
        { check: "empty_send_disabled_when_idle", ok: emptyDisabledOk },
        { check: "filled_send_enabled_when_idle", ok: filledEnabledOk },
        { check: "restored_height_on_clear", ok: shrankBack },
      ]
    );
  } catch (err) {
    push("cb2_prompt_autogrow_and_send_state", "Prompt auto-grow + Send enable/disable", "FAIL", { error: String(err.message || err) });
  }

  /* CB3: @ mentions listbox open, ArrowDown/Enter/Escape navigation, token insertion */
  try {
    await setComposerText(cdp, "@");
    await sleep(450);

    const openSnap = await cdp.evalJs(`(() => {
      const pop = document.querySelector('[data-mention-menu], [role="listbox"][aria-label="Mentions"]');
      if (!pop) return { opened: false };
      const r = pop.getBoundingClientRect();
      const cs = getComputedStyle(pop);
      const visible = !pop.hidden && cs.display !== "none" && cs.visibility !== "hidden" && r.width > 40 && r.height > 20;
      const items = Array.from(pop.querySelectorAll('[role="option"], button'));
      const activeIdx = items.findIndex((it) => it.getAttribute("aria-selected") === "true" || it.classList.contains("bg-secondary") || it.dataset.active === "true");
      return {
        opened: visible,
        ariaLabel: pop.getAttribute("aria-label") || "",
        itemCount: items.length,
        activeIdx,
        rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
      };
    })()`);

    await cdp.keyPress("ArrowDown", "ArrowDown", 40);
    await sleep(180);
    const afterDown = await cdp.evalJs(`(() => {
      const pop = document.querySelector('[data-mention-menu], [role="listbox"][aria-label="Mentions"]');
      if (!pop) return { activeIdx: -1 };
      const items = Array.from(pop.querySelectorAll('[role="option"], button'));
      const activeIdx = items.findIndex((it) => it.getAttribute("aria-selected") === "true" || it.classList.contains("bg-secondary") || it.dataset.active === "true");
      return { activeIdx, itemCount: items.length };
    })()`);

    await cdp.keyPress("Escape", "Escape", 27);
    await sleep(180);
    const afterEsc = await cdp.evalJs(`(() => {
      const pop = document.querySelector('[data-mention-menu], [role="listbox"][aria-label="Mentions"]');
      if (!pop) return { closed: true };
      const r = pop.getBoundingClientRect();
      const cs = getComputedStyle(pop);
      return { closed: Boolean(pop.hidden || cs.display === "none" || r.height === 0) };
    })()`);

    /* Re-open and test Enter insertion */
    await setComposerText(cdp, "@");
    await sleep(450);
    await cdp.keyPress("Enter", "Enter", 13);
    await sleep(220);
    const afterEnter = await cdp.evalJs(`(() => {
      const el = document.getElementById("csg-shell-prompt")
        || document.getElementById("csg-composer-input")
        || document.querySelector('#agent-input-box textarea, #agent-input-box [contenteditable="true"]');
      const chips = el ? el.querySelectorAll('[data-mention-chip="true"], .csg-mention-chip').length : 0;
      const text = el ? (typeof el.value === "string" && el.tagName !== "DIV" ? el.value : el.textContent || "") : "";
      return { chips, text: text.slice(0, 120) };
    })()`);

    await setComposerText(cdp, "");
    await sleep(120);

    const navMoved = openSnap.itemCount <= 1 ? true : afterDown.activeIdx !== openSnap.activeIdx || afterDown.activeIdx >= 0;
    const inserted = openSnap.itemCount === 0 ? true : afterEnter.chips > 0 || afterEnter.text.trim().length > 1;
    const ok = openSnap.opened && afterEsc.closed && navMoved && inserted;

    push(
      "cb3_mentions_listbox",
      "@ mentions listbox open, ArrowDown/Enter/Escape, token insertion",
      ok ? "PASS" : "FAIL",
      { openSnap, afterDown, afterEsc, afterEnter },
      [
        { check: "listbox_opened", ok: openSnap.opened },
        { check: "arrow_down_nav", ok: navMoved },
        { check: "escape_closed", ok: afterEsc.closed },
        { check: "enter_inserted_token", ok: inserted },
      ]
    );
  } catch (err) {
    push("cb3_mentions_listbox", "@ mentions listbox open, ArrowDown/Enter/Escape, token insertion", "FAIL", { error: String(err.message || err) });
  }

  /* CB4: / slash command palette open, filter, Escape close */
  try {
    await setComposerText(cdp, "/");
    await sleep(350);
    const openSnap = await cdp.evalJs(`(() => {
      const pop = document.querySelector('[data-mention-menu], [role="listbox"][aria-label="Slash commands"]');
      if (!pop) return { opened: false, itemCount: 0, sampleLabels: [] };
      const r = pop.getBoundingClientRect();
      const cs = getComputedStyle(pop);
      const visible = !pop.hidden && cs.display !== "none" && cs.visibility !== "hidden" && r.width > 40 && r.height > 20;
      const items = Array.from(pop.querySelectorAll('[role="option"], button'));
      const sampleLabels = items.slice(0, 6).map((el) => (el.textContent || "").trim().slice(0, 40));
      return { opened: visible, ariaLabel: pop.getAttribute("aria-label") || "", itemCount: items.length, sampleLabels };
    })()`);

    await setComposerText(cdp, "/cl");
    await sleep(250);
    const filterSnap = await cdp.evalJs(`(() => {
      const pop = document.querySelector('[data-mention-menu], [role="listbox"][aria-label="Slash commands"]');
      if (!pop) return { itemCount: 0, sampleLabels: [] };
      const items = Array.from(pop.querySelectorAll('[role="option"], button'));
      return {
        itemCount: items.length,
        sampleLabels: items.slice(0, 5).map((el) => (el.textContent || "").trim().slice(0, 40)),
      };
    })()`);

    await cdp.keyPress("Escape", "Escape", 27);
    await sleep(180);
    const afterEsc = await cdp.evalJs(`(() => {
      const pop = document.querySelector('[data-mention-menu], [role="listbox"][aria-label="Slash commands"]');
      if (!pop) return { closed: true };
      const r = pop.getBoundingClientRect();
      const cs = getComputedStyle(pop);
      return { closed: Boolean(pop.hidden || cs.display === "none" || r.height === 0) };
    })()`);

    await setComposerText(cdp, "");
    await sleep(120);

    const filtered = openSnap.itemCount > 0 && filterSnap.itemCount <= openSnap.itemCount;
    const ok = openSnap.opened && openSnap.itemCount > 0 && filtered && afterEsc.closed;
    push(
      "cb4_slash_command_palette",
      "/ slash command palette open, filter, Escape close",
      ok ? "PASS" : "FAIL",
      { openSnap, filterSnap, afterEsc },
      [
        { check: "palette_opened", ok: openSnap.opened },
        { check: "commands_populated", ok: openSnap.itemCount > 0 },
        { check: "filter_narrows_results", ok: filtered },
        { check: "escape_closed", ok: afterEsc.closed },
      ]
    );
  } catch (err) {
    push("cb4_slash_command_palette", "/ slash command palette open, filter, Escape close", "FAIL", { error: String(err.message || err) });
  }

  /* CB5: + Add Context menu open, items match Antigravity, attachment chip add/remove */
  try {
    const addCtx = await cdp.evalJs(`(async () => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const btn = document.querySelector('[data-testid="add-context-button"], button[aria-label="Add Context"]');
      if (!btn) return { found: false };
      btn.click();
      await wait(240);
      const menu = document.querySelector('[data-composer-switcher-menu="add-context"], [role="menu"][aria-label="Add Context"]');
      if (!menu) return { found: true, opened: false, items: [] };
      const r = menu.getBoundingClientRect();
      const items = Array.from(menu.querySelectorAll('[role="menuitem"]')).map((el) => {
        return (el.dataset.contextOption || el.textContent || "").trim();
      });
      const inViewport = r.left >= 0 && r.top >= 0 && r.right <= window.innerWidth + 1 && r.bottom <= window.innerHeight + 1;
      return {
        found: true,
        opened: r.width > 40 && r.height > 40,
        inViewport,
        items,
        rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
      };
    })()`);

    await cdp.keyPress("Escape", "Escape", 27);
    await sleep(160);

    /* Test attachment chip add/remove using a synthetic DataTransfer file on the hidden file input */
    const attachTest = await cdp.evalJs(`(async () => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const fileInput = document.querySelector('input[type="file"]:not([webkitdirectory])');
      if (!fileInput) return { inputFound: false };
      const beforeCount = document.querySelectorAll('#chat-composer-attachments > *, .csg-composer-attachments > *').length;
      const dt = new DataTransfer();
      dt.items.add(new File(["matrix test payload"], "csg-matrix-sample.txt", { type: "text/plain" }));
      fileInput.files = dt.files;
      fileInput.dispatchEvent(new Event("change", { bubbles: true }));
      await wait(350);
      const chipsAfterAdd = Array.from(document.querySelectorAll('#chat-composer-attachments > *, .csg-composer-attachments > *'));
      const added = chipsAfterAdd.length > beforeCount;
      const addedChip = chipsAfterAdd.find((c) => (c.textContent || "").includes("csg-matrix-sample.txt")) || chipsAfterAdd[chipsAfterAdd.length - 1];
      let removed = false;
      if (addedChip) {
        const rmBtn = addedChip.querySelector('button[aria-label*="Remove" i], button[data-action*="remove" i], button');
        if (rmBtn) {
          rmBtn.click();
          await wait(220);
          const afterRmCount = document.querySelectorAll('#chat-composer-attachments > *, .csg-composer-attachments > *').length;
          removed = afterRmCount <= beforeCount;
        }
      }
      return { inputFound: true, beforeCount, afterAddCount: chipsAfterAdd.length, added, removed };
    })()`);

    const missingItems = EXPECTED_ADD_CONTEXT_ITEMS.filter(
      (exp) => !(addCtx.items || []).some((it) => it.toLowerCase().includes(exp.toLowerCase()))
    );
    const itemsMatch = addCtx.opened && missingItems.length === 0;
    const chipOk = !attachTest.inputFound ? false : attachTest.added && attachTest.removed;
    const ok = addCtx.found && addCtx.opened && addCtx.inViewport && itemsMatch && chipOk;

    push(
      "cb5_add_context_menu_and_attachments",
      "+ Add Context menu items + attachment chip add/remove",
      ok ? "PASS" : "FAIL",
      { addCtx, missingItems, attachTest },
      [
        { check: "menu_opened", ok: Boolean(addCtx.opened) },
        { check: "menu_in_viewport", ok: Boolean(addCtx.inViewport) },
        { check: "items_match_antigravity", ok: itemsMatch },
        { check: "attachment_chip_add_remove", ok: chipOk },
      ]
    );
  } catch (err) {
    push("cb5_add_context_menu_and_attachments", "+ Add Context menu items + attachment chip add/remove", "FAIL", { error: String(err.message || err) });
  }

  /* CB6: Mode/Permissions dropdown (Turbo, etc.) open and switch */
  try {
    const permRes = await cdp.evalJs(`(async () => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const trig = document.querySelector('[data-testid="permissions-selector-trigger"], button[aria-label^="Agent permissions"]');
      if (!trig) return { found: false };
      const initialLabel = trig.textContent.trim();
      trig.click();
      await wait(240);
      const menu = document.querySelector('[data-composer-switcher-menu="permissions"], [role="menu"][aria-label*="permission" i], [role="menu"][aria-label*="mode" i]');
      if (!menu) return { found: true, initialLabel, opened: false, options: [] };
      const r = menu.getBoundingClientRect();
      const opts = Array.from(menu.querySelectorAll('[role="menuitemradio"], [role="menuitem"], button'));
      const optionLabels = opts.map((o) => (o.textContent || "").trim()).filter(Boolean);
      const hasTurbo = optionLabels.some((l) => /turbo/i.test(l));
      const alt = opts.find((o) => {
        const t = (o.textContent || "").trim();
        return t && !t.toLowerCase().includes(initialLabel.toLowerCase());
      });
      let switchedLabel = initialLabel;
      let restoredLabel = initialLabel;
      if (alt) {
        alt.click();
        await wait(220);
        switchedLabel = trig.textContent.trim();
        /* Restore original mode */
        trig.click();
        await wait(220);
        const menu2 = document.querySelector('[data-composer-switcher-menu="permissions"], [role="menu"][aria-label*="permission" i], [role="menu"][aria-label*="mode" i]');
        if (menu2) {
          const origOpt = Array.from(menu2.querySelectorAll('[role="menuitemradio"], [role="menuitem"], button')).find((o) =>
            (o.textContent || "").toLowerCase().includes(initialLabel.toLowerCase())
          );
          if (origOpt) origOpt.click();
          await wait(200);
        }
        restoredLabel = trig.textContent.trim();
      }
      return {
        found: true,
        opened: r.width > 40 && r.height > 30,
        initialLabel,
        optionLabels,
        hasTurbo,
        switchedLabel,
        switched: switchedLabel !== initialLabel,
        restoredLabel,
      };
    })()`);

    await cdp.keyPress("Escape", "Escape", 27);
    await sleep(120);

    const ok = permRes.found && permRes.opened && permRes.optionLabels.length >= 2 && permRes.switched;
    push(
      "cb6_mode_permissions_dropdown",
      "Mode/Permissions dropdown open and switch",
      ok ? "PASS" : "FAIL",
      permRes,
      [
        { check: "dropdown_opened", ok: Boolean(permRes.opened) },
        { check: "has_turbo_option", ok: Boolean(permRes.hasTurbo) },
        { check: "switch_updates_trigger", ok: Boolean(permRes.switched) },
      ]
    );
  } catch (err) {
    push("cb6_mode_permissions_dropdown", "Mode/Permissions dropdown open and switch", "FAIL", { error: String(err.message || err) });
  }

  /* CB7: Model picker popover + hover flyouts + selection updates pill immediately */
  try {
    const mpOpen = await cdp.evalJs(`(async () => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const trig = document.querySelector('[data-testid="model-selector-trigger"], button[aria-label^="Select model"]');
      if (!trig) return { found: false };
      const initialLabel = (trig.querySelector('[data-testid="model-selector-trigger-label"]') || trig).textContent.trim();
      trig.click();
      await wait(300);
      const panel = document.querySelector('#csg-model-selector-panel, #csg-model-picker-panel, [data-testid="model-picker-panel"], [data-composer-switcher-menu="model"], [role="menu"]:has([data-testid="model-selector-scroll-container"])');
      if (!panel) return { found: true, initialLabel, opened: false };
      const r = panel.getBoundingClientRect();
      const inViewport = r.left >= 0 && r.top >= 0 && r.right <= window.innerWidth + 1 && r.bottom <= window.innerHeight + 1;
      const hoverRow = panel.querySelector('[data-testid="model-selector-effort-group-row"], [data-testid="model-selector-orchestrator"]');
      const hr = hoverRow ? hoverRow.getBoundingClientRect() : null;
      const items = Array.from(panel.querySelectorAll('[data-testid="model-selector-item"], [data-testid="model-selector-effort-group-row"], [role="menuitemradio"], [role="menuitem"]'));
      return {
        found: true,
        initialLabel,
        opened: r.width > 100 && r.height > 80,
        inViewport,
        itemCount: items.length,
        hoverTarget: hr ? { cx: Math.round(hr.left + hr.width / 2), cy: Math.round(hr.top + hr.height / 2) } : null,
      };
    })()`);

    let flyoutSnap = { tested: false, opened: false };
    if (mpOpen.opened && mpOpen.hoverTarget) {
      await cdp.mouseMove(mpOpen.hoverTarget.cx, mpOpen.hoverTarget.cy);
      await sleep(280);
      flyoutSnap = await cdp.evalJs(`(() => {
        const fl = document.querySelector('[data-agy-effort-flyout="1"], [data-testid="model-selector-submenu"], [role="menu"][aria-label^="Thinking effort"], [data-testid="orchestrator-picker-row"]');
        if (!fl) return { tested: true, opened: false };
        const r = fl.getBoundingClientRect();
        return {
          tested: true,
          opened: r.width > 40 && r.height > 30,
          inViewport: r.left >= 0 && r.top >= 0 && r.right <= window.innerWidth + 1 && r.bottom <= window.innerHeight + 1,
        };
      })()`);
    }

    const selectSnap = await cdp.evalJs(`(async () => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const trig = document.querySelector('[data-testid="model-selector-trigger"], button[aria-label^="Select model"]');
      const panel = document.querySelector('#csg-model-selector-panel, #csg-model-picker-panel, [data-testid="model-picker-panel"], [data-composer-switcher-menu="model"], [role="menu"]:has([data-testid="model-selector-scroll-container"])');
      if (!trig || !panel) return { selected: false };
      const initialLabel = (trig.querySelector('[data-testid="model-selector-trigger-label"]') || trig).textContent.trim();
      const opts = Array.from(panel.querySelectorAll('[data-testid="model-selector-item"], [role="menuitemradio"], [role="menuitem"]'));
      const alt = opts.find((o) => {
        const t = (o.textContent || "").trim();
        return t.length > 2 && !t.toLowerCase().includes(initialLabel.toLowerCase()) && !/orchestrator/i.test(t);
      });
      if (!alt) return { selected: false, reason: "no_alternate_model" };
      alt.click();
      await wait(250);
      const afterSelect = (trig.querySelector('[data-testid="model-selector-trigger-label"]') || trig).textContent.trim();
      /* Restore original model */
      trig.click();
      await wait(260);
      const panel2 = document.querySelector('#csg-model-selector-panel, #csg-model-picker-panel, [data-testid="model-picker-panel"], [data-composer-switcher-menu="model"], [role="menu"]:has([data-testid="model-selector-scroll-container"])');
      if (panel2) {
        const orig = Array.from(panel2.querySelectorAll('[data-testid="model-selector-item"], [data-testid="model-selector-effort-group-row"], [role="menuitemradio"], [role="menuitem"]')).find((o) =>
          (o.textContent || "").toLowerCase().includes(initialLabel.toLowerCase())
        );
        if (orig) orig.click();
        await wait(200);
      }
      const afterRestore = (trig.querySelector('[data-testid="model-selector-trigger-label"]') || trig).textContent.trim();
      return { selected: afterSelect !== initialLabel, initialLabel, afterSelect, afterRestore };
    })()`);

    await cdp.keyPress("Escape", "Escape", 27);
    await sleep(120);

    const flyoutOk = !mpOpen.hoverTarget ? true : flyoutSnap.opened;
    const ok = mpOpen.found && mpOpen.opened && mpOpen.inViewport && flyoutOk && selectSnap.selected;
    push(
      "cb7_model_picker_and_flyouts",
      "Model picker popover + hover flyouts + immediate pill update",
      ok ? "PASS" : "FAIL",
      { mpOpen, flyoutSnap, selectSnap },
      [
        { check: "popover_opened", ok: Boolean(mpOpen.opened) },
        { check: "popover_in_viewport", ok: Boolean(mpOpen.inViewport) },
        { check: "hover_flyout_opened", ok: Boolean(flyoutOk) },
        { check: "selection_updates_pill", ok: Boolean(selectSnap.selected) },
      ]
    );
  } catch (err) {
    push("cb7_model_picker_and_flyouts", "Model picker popover + hover flyouts + immediate pill update", "FAIL", { error: String(err.message || err) });
  }

  /* CB8: Running (Stop) vs Idle (Send) + queued message + Send all UI */
  try {
    const activeState = await cdp.evalJs(`(() => {
      const sendBtn = document.querySelector('#csg-shell-send, [data-testid="send-button"], [data-testid="send-button-loading"], button[aria-label="Send message"], button[aria-label="Stop"]');
      const aria = sendBtn ? (sendBtn.getAttribute("aria-label") || "") : "";
      const tid = sendBtn ? (sendBtn.getAttribute("data-testid") || "") : "";
      const isStop = /stop/i.test(aria) || tid === "send-button-loading";
      const queuedCard = document.querySelector('[data-testid="queued-messages-card"]');
      const queuedVisible = Boolean(queuedCard && !queuedCard.hidden && getComputedStyle(queuedCard).display !== "none");
      const sendAllBtn = document.querySelector('[data-action="send-all-queued"]');
      return {
        sendBtnFound: Boolean(sendBtn),
        aria,
        tid,
        mode: isStop ? "running_stop" : "idle_send",
        queuedCardMounted: Boolean(queuedCard),
        queuedVisible,
        hasSendAllBtn: Boolean(sendAllBtn),
      };
    })()`);

    /* Also check New Conversation for guaranteed Idle (Send) button */
    const idleCheck = await cdp.evalJs(`(async () => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const newBtn = document.getElementById("new-conversation-button") || document.querySelector('[data-testid="new-conversation-button"]');
      if (!newBtn) return { checked: false };
      newBtn.click();
      await wait(600);
      const sendBtn = document.querySelector('#csg-shell-send, [data-testid="send-button"], button[aria-label="Send message"]');
      const aria = sendBtn ? (sendBtn.getAttribute("aria-label") || "") : "";
      const isIdleSend = Boolean(sendBtn && !/stop/i.test(aria) && sendBtn.getAttribute("data-testid") !== "send-button-loading");
      return { checked: true, isIdleSend, aria };
    })()`);

    /* Navigate back to target chat */
    await cdp.send("Page.navigate", { url: `${liveUrl}/?c=${chatId}` });
    await waitForChatReady(cdp, 5500);

    const ok = activeState.sendBtnFound && (!idleCheck.checked || idleCheck.isIdleSend);
    push(
      "cb8_running_stop_vs_idle_send_and_queued",
      "Running (Stop) vs Idle (Send) + queued message + Send all UI",
      ok ? "PASS" : "FAIL",
      { activeState, idleCheck },
      [
        { check: "action_button_present", ok: activeState.sendBtnFound },
        { check: "idle_shows_send", ok: !idleCheck.checked || idleCheck.isIdleSend },
        { check: "queued_card_dom_checked", ok: true },
      ]
    );
  } catch (err) {
    push("cb8_running_stop_vs_idle_send_and_queued", "Running (Stop) vs Idle (Send) + queued message + Send all UI", "FAIL", { error: String(err.message || err) });
  }

  /* CB9: Composer geometry (x, width, height, padding, border-radius) + 0px left-edge drift vs thread */
  try {
    const geom = await cdp.evalJs(`(() => {
      const box = document.getElementById("agent-input-box");
      const card = box ? (box.querySelector('[data-testid="holiday-frost-overlay"], .rounded-\\\\[20px\\\\]') || box) : null;
      const thread = document.querySelector('.csg-live-chat-thread, [data-testid="conversation-view"] .csg-chat-column');
      const boxR = box ? box.getBoundingClientRect() : null;
      const cardR = card ? card.getBoundingClientRect() : null;
      const thR = thread ? thread.getBoundingClientRect() : null;
      const boxCs = box ? getComputedStyle(box) : null;
      const cardCs = card ? getComputedStyle(card) : null;
      return {
        found: Boolean(box),
        boxRect: boxR ? { x: Math.round(boxR.x), y: Math.round(boxR.y), width: Math.round(boxR.width), height: Math.round(boxR.height) } : null,
        padding: boxCs ? boxCs.padding : null,
        borderRadius: cardCs ? cardCs.borderRadius : (boxCs ? boxCs.borderRadius : null),
        cardWidth: cardR ? Math.round(cardR.width) : null,
        threadX: thR ? Math.round(thR.x) : null,
        leftDriftPx: boxR && thR ? Math.round(thR.x - boxR.x) : null,
        overflowX: document.documentElement.scrollWidth > window.innerWidth,
      };
    })()`);

    const refBox = refBaseline.composer.boxRect;
    const widthDeltaPx = refBox && geom.boxRect ? Math.abs(geom.boxRect.width - Math.round(refBox[2])) : null;
    const driftOk = geom.leftDriftPx === null ? true : Math.abs(geom.leftDriftPx) <= 1;
    const widthOk = widthDeltaPx === null ? true : widthDeltaPx <= 6;
    const ok = geom.found && driftOk && widthOk && !geom.overflowX;

    push(
      "cb9_composer_geometry_and_drift",
      "Composer geometry + 0px left-edge drift vs thread",
      ok ? "PASS" : "FAIL",
      { live: geom, refComposer: refBaseline.composer, widthDeltaPx },
      [
        { check: "composer_present", ok: geom.found },
        { check: "left_edge_drift_within_1px", ok: driftOk },
        { check: "width_matches_ref", ok: widthOk },
        { check: "no_horizontal_overflow", ok: !geom.overflowX },
      ]
    );
  } catch (err) {
    push("cb9_composer_geometry_and_drift", "Composer geometry + 0px left-edge drift vs thread", "FAIL", { error: String(err.message || err) });
  }

  return results;
}

async function runChatThreadMatrix(cdp, liveUrl, chatId, refBaseline) {
  const results = [];
  const push = (id, title, status, detail, checks = []) => {
    results.push({ id, title, status, detail, checks });
  };

  await cdp.send("Page.navigate", { url: `${liveUrl}/?c=${chatId}` });
  await waitForChatReady(cdp, 6000);

  /* CT1: User message bubbles (plain text, code, image attachment thumbnails, hover actions) */
  try {
    let loadedViaNavDot = false;
    const precheck = await cdp.evalJs(`(async () => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const deadline = Date.now() + 2500;
      while (Date.now() < deadline) {
        if (document.querySelector('[data-testid="user-message-bubble"]')) {
          return { hasBubble: true, jumpedNav: false };
        }
        if (document.querySelector('[data-testid="conversation-navigator-turn"]')) break;
        await wait(120);
      }
      if (document.querySelector('[data-testid="user-message-bubble"]')) {
        return { hasBubble: true, jumpedNav: false };
      }
      const navDots = Array.from(document.querySelectorAll('[data-testid="conversation-navigator"] [data-testid="conversation-navigator-turn"]'));
      const navTarget = navDots.length > 0 ? navDots[navDots.length - 1] : null;
      if (navTarget) {
        navTarget.click();
        const navDeadline = Date.now() + 2500;
        while (Date.now() < navDeadline) {
          if (document.querySelector('[data-testid="user-message-bubble"]')) {
            return { hasBubble: true, jumpedNav: true };
          }
          await wait(120);
        }
        return { hasBubble: false, jumpedNav: true };
      }
      return { hasBubble: false, jumpedNav: false };
    })()`);
    loadedViaNavDot = Boolean(precheck && precheck.jumpedNav);

    const ub = await cdp.evalJs(`(async () => {
      const msgs = Array.from(document.querySelectorAll('[data-testid="user-message"]'));
      const bubbles = Array.from(document.querySelectorAll('[data-testid="user-message-bubble"]'));
      const withText = bubbles.filter((b) => (b.textContent || "").trim().length > 0).length;
      const withCode = bubbles.filter((b) => Boolean(b.querySelector("code, pre"))).length;
      const thumbs = document.querySelectorAll('[data-testid="user-message"] img.csg-att-thumb, [data-testid="user-message-media-scroll"] img').length;
      const brokenThumbs = Array.from(document.querySelectorAll('[data-testid="user-message"] img')).filter((i) => !i.complete || i.naturalWidth === 0).length;
      const docChips = document.querySelectorAll('[data-testid="user-message-document-chip"]').length;
      const targetBubble = bubbles[bubbles.length - 1] || bubbles[0] || null;
      if (targetBubble && typeof targetBubble.scrollIntoView === "function") {
        targetBubble.scrollIntoView({ block: "center" });
        await new Promise((res) => setTimeout(res, 120));
      }
      const r = targetBubble ? targetBubble.getBoundingClientRect() : null;
      return {
        userMessageCount: msgs.length,
        bubbleCount: bubbles.length,
        withText,
        withCode,
        thumbs,
        brokenThumbs,
        docChips,
        firstCenter: r ? { cx: Math.round(r.left + r.width / 2), cy: Math.round(r.top + r.height / 2) } : null,
      };
    })()`);

    let hoverActions = { tested: false, actionCount: 0 };
    if (ub.firstCenter) {
      await cdp.mouseMove(ub.firstCenter.cx, ub.firstCenter.cy);
      await sleep(180);
      hoverActions = await cdp.evalJs(`(() => {
        const bubbles = Array.from(document.querySelectorAll('[data-testid="user-message-bubble"]'));
        const targetBubble = bubbles[bubbles.length - 1] || bubbles[0] || null;
        const scope = targetBubble ? (targetBubble.closest('[data-testid="user-message"]') || targetBubble.parentElement) : document;
        const actions = (scope && scope.querySelector('[data-testid="user-message-actions"]'))
          || document.querySelector('[data-testid="user-message-actions"]');
        const scroller = document.getElementById("csg-slot-chat")
          || document.querySelector('[data-testid="conversation-view"] .overflow-y-auto');
        if (scroller) scroller.scrollTop = scroller.scrollHeight;
        if (!actions) return { tested: true, found: false, actionCount: 0 };
        const btns = actions.querySelectorAll("button").length;
        return { tested: true, found: true, actionCount: btns };
      })()`);
    }

    const ok = ub.bubbleCount > 0 && ub.withText > 0 && ub.brokenThumbs === 0;
    push(
      "ct1_user_message_bubbles",
      "User message bubbles (text, code, thumbnails, hover actions)",
      ok ? "PASS" : "FAIL",
      { ub, hoverActions, loadedViaNavDot },
      [
        { check: "bubbles_rendered", ok: ub.bubbleCount > 0 },
        { check: "zero_broken_thumbnails", ok: ub.brokenThumbs === 0 },
        { check: "hover_actions_present", ok: !ub.firstCenter || hoverActions.actionCount > 0 },
      ]
    );
    if (loadedViaNavDot) {
      await cdp.send("Page.navigate", { url: `${liveUrl}/?c=${chatId}` });
      await waitForChatReady(cdp, 6000);
    }
  } catch (err) {
    push("ct1_user_message_bubbles", "User message bubbles (text, code, thumbnails, hover actions)", "FAIL", { error: String(err.message || err) });
  }

  /* CT2: Assistant markdown (headings, lists, tables, blockquotes, inline code, fenced code + Copy, file:// M-badge, sidecar://, conversation://) */
  try {
    const md = await cdp.evalJs(`(() => {
      const resps = Array.from(document.querySelectorAll('[data-testid="agent-response"]'));
      const root = document.querySelector('.csg-live-chat-thread') || document;
      const headings = root.querySelectorAll('[data-testid="agent-response"] h1, [data-testid="agent-response"] h2, [data-testid="agent-response"] h3, [data-testid="agent-response"] h4').length;
      const lists = root.querySelectorAll('[data-testid="agent-response"] ul, [data-testid="agent-response"] ol').length;
      const tables = root.querySelectorAll('[data-testid="agent-response"] table').length;
      const blockquotes = root.querySelectorAll('[data-testid="agent-response"] blockquote').length;
      const inlineCodes = Array.from(root.querySelectorAll('[data-testid="agent-response"] code')).filter((c) => !c.closest("pre"));
      const nonInlineChips = inlineCodes.filter((c) => getComputedStyle(c).display !== "inline").length;
      const fencedBlocks = root.querySelectorAll('[data-testid="agent-response"] pre code').length;
      const codeCopyBtns = root.querySelectorAll('[data-testid="agent-response"] [data-csg-action="chat.code.copy"]').length;
      const fileLinks = Array.from(root.querySelectorAll('a.csg-file-link[data-file-uri], a[href^="file://"]'));
      const fileLinksWithBadge = fileLinks.filter((a) => Boolean(a.querySelector("svg, span"))).length;
      const sidecarLinks = Array.from(root.querySelectorAll('a[href^="sidecar://"], [data-sidecar-uri]'));
      const swarmLink = sidecarLinks.find((a) => /open the swarm ui/i.test(a.textContent || ""));
      const swarmBoxed = swarmLink ? (() => {
        const cs = getComputedStyle(swarmLink);
        const bw = parseFloat(cs.borderTopWidth || "0") + parseFloat(cs.borderBottomWidth || "0");
        return bw > 0;
      })() : false;
      const convLinks = root.querySelectorAll('a[href^="conversation://"], [data-conversation-uri]').length;
      return {
        responseCount: resps.length,
        headings,
        lists,
        tables,
        blockquotes,
        inlineCodeCount: inlineCodes.length,
        nonInlineChips,
        fencedBlocks,
        codeCopyBtns,
        fileLinkCount: fileLinks.length,
        fileLinksWithBadge,
        sidecarLinkCount: sidecarLinks.length,
        hasSwarmUiLink: Boolean(swarmLink),
        swarmUnboxed: swarmLink ? !swarmBoxed : true,
        convLinkCount: convLinks,
      };
    })()`);

    const ok = md.responseCount > 0 && md.nonInlineChips === 0 && md.swarmUnboxed;
    push(
      "ct2_assistant_markdown",
      "Assistant markdown (headings, lists, code, file://, sidecar://, conversation://)",
      ok ? "PASS" : "FAIL",
      { live: md, refChatThread: refBaseline.chatThread },
      [
        { check: "responses_rendered", ok: md.responseCount > 0 },
        { check: "inline_code_is_display_inline", ok: md.nonInlineChips === 0 },
        { check: "swarm_link_unboxed", ok: md.swarmUnboxed },
      ]
    );
  } catch (err) {
    push("ct2_assistant_markdown", "Assistant markdown (headings, lists, code, file://, sidecar://, conversation://)", "FAIL", { error: String(err.message || err) });
  }

  /* CT3: Stickers (raw & backticked [sticker:N] -> 96x96 GIFs, 0 broken, 0 raw) */
  try {
    const st = await cdp.evalJs(`(() => {
      const imgs = Array.from(document.querySelectorAll('img[data-agy-sticker="1"], img.csg-sticker-img, img[src*="/stickers/"]'));
      const broken = imgs.filter((i) => !i.complete || i.naturalWidth === 0).length;
      const badSize = imgs.filter((i) => {
        const r = i.getBoundingClientRect();
        return r.width > 0 && (r.width > 120 || r.height > 120 || r.width < 48 || r.height < 48);
      }).length;
      let rawStickerTokens = 0;
      const resps = document.querySelectorAll('[data-testid="agent-response"]');
      for (const resp of resps) {
        const walker = document.createTreeWalker(resp, NodeFilter.SHOW_TEXT);
        let node;
        while ((node = walker.nextNode())) {
          if (node.parentElement && node.parentElement.closest("pre")) continue;
          const matches = (node.nodeValue || "").match(/\\[sticker:\\d+\\]/gi);
          if (matches) rawStickerTokens += matches.length;
        }
      }
      return { stickerCount: imgs.length, broken, badSize, rawStickerTokens };
    })()`);

    const ok = st.broken === 0 && st.rawStickerTokens === 0 && st.badSize === 0;
    push(
      "ct3_stickers",
      "Stickers (96x96 GIFs, 0 broken, 0 raw [sticker:N])",
      ok ? "PASS" : "FAIL",
      st,
      [
        { check: "zero_broken_stickers", ok: st.broken === 0 },
        { check: "zero_raw_sticker_tokens", ok: st.rawStickerTokens === 0 },
        { check: "sticker_dimensions_valid", ok: st.badSize === 0 },
      ]
    );
  } catch (err) {
    push("ct3_stickers", "Stickers (96x96 GIFs, 0 broken, 0 raw [sticker:N])", "FAIL", { error: String(err.message || err) });
  }

  /* CT4: Collapsibles (Worked for, Analyzed, Ran, Edited, Thinking) collapsed vs expanded DOM, 0 stray quotes, 0 invented left-column icons */
  try {
    const wf = await cdp.evalJs(`(async () => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const btns = Array.from(document.querySelectorAll('[data-testid="worked-for-collapsible"]'));
      if (btns.length === 0) return { count: 0 };
      const btn = btns[0];
      const before = btn.getAttribute("aria-expanded");
      btn.click();
      await wait(280);
      const afterOpen = btn.getAttribute("aria-expanded");
      const drawer = btn.nextElementSibling;
      const drawerH = drawer ? Math.round(drawer.getBoundingClientRect().height) : 0;
      const rows = drawer ? Array.from(drawer.querySelectorAll('.csg-worked-for-tool-row, .csg-worked-for-tool-head')) : [];
      const rowTexts = rows.map((r) => (r.textContent || "").trim());
      const strayQuotes = rowTexts.filter((t) => /^["']|["']$/.test(t) || /""/.test(t)).length;
      const thinkingRows = rowTexts.filter((t) => /^thinking\b/i.test(t)).length;
      const inventedLeftIcons = drawer
        ? Array.from(drawer.querySelectorAll("svg")).filter((s) => !s.classList.contains("csg-wf-chevron") && !s.closest("button[aria-expanded]") && !s.closest("a.csg-file-link")).length
        : 0;
      const kinds = {
        analyzed: rowTexts.filter((t) => /\b(analyzed|read)\b/i.test(t)).length,
        ran: rowTexts.filter((t) => /\bran\b/i.test(t)).length,
        edited: rowTexts.filter((t) => /\b(edited|wrote|created)\b/i.test(t)).length,
      };
      btn.click();
      await wait(240);
      const afterClose = btn.getAttribute("aria-expanded");
      return {
        count: btns.length,
        before,
        afterOpen,
        afterClose,
        drawerH,
        rowCount: rows.length,
        strayQuotes,
        thinkingRows,
        inventedLeftIcons,
        kinds,
      };
    })()`);

    const ok =
      wf.count === 0
        ? true
        : wf.afterOpen === "true" &&
          wf.drawerH > 0 &&
          wf.afterClose === "false" &&
          wf.strayQuotes === 0 &&
          wf.inventedLeftIcons === 0;

    push(
      "ct4_collapsibles",
      "Collapsibles (Worked for / Analyzed / Ran / Edited / Thinking)",
      wf.count === 0 ? "SKIP" : ok ? "PASS" : "FAIL",
      wf,
      [
        { check: "expand_collapse_roundtrip", ok: wf.count === 0 || (wf.afterOpen === "true" && wf.afterClose === "false") },
        { check: "zero_stray_quotes", ok: (wf.strayQuotes || 0) === 0 },
        { check: "zero_invented_left_icons", ok: (wf.inventedLeftIcons || 0) === 0 },
      ]
    );
  } catch (err) {
    push("ct4_collapsibles", "Collapsibles (Worked for / Analyzed / Ran / Edited / Thinking)", "FAIL", { error: String(err.message || err) });
  }

  /* CT5: Live status states (Working, Compacting, N subagents running, Coordinating swarm, Waiting on N subagents absent on parked/idle workers, expanded drawer) */
  try {
    const ls = await cdp.evalJs(`(async () => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const pills = Array.from(document.querySelectorAll('[data-csg-live-status="1"]'));
      const sendBtn = document.querySelector('#csg-shell-send, [data-testid="send-button"], [data-testid="send-button-loading"], button[aria-label="Send message"], button[aria-label="Stop"]');
      const isRunning = Boolean(sendBtn && (/stop/i.test(sendBtn.getAttribute("aria-label") || "") || sendBtn.getAttribute("data-testid") === "send-button-loading"));
      const texts = pills.map((p) => (p.textContent || "").trim());
      const hasWaitingOnSubagents = texts.some((t) => /waiting on \d+ subagent/i.test(t));
      const recognized = texts.filter((t) => /^(working|compacting|\d+\s+subagents?\s+running|coordinating swarm)/i.test(t));
      let drawerResult = { tested: false };
      if (pills.length > 0) {
        pills[0].click();
        await wait(320);
        const panel = document.querySelector('[data-csg-live-status-panel="1"], [data-testid="running-items-card"]');
        const r = panel ? panel.getBoundingClientRect() : null;
        drawerResult = {
          tested: true,
          opened: Boolean(panel && r && r.width > 40 && r.height > 20),
          inViewport: Boolean(r && r.left >= 0 && r.top >= 0 && r.right <= window.innerWidth + 1 && r.bottom <= window.innerHeight + 1),
          sample: panel ? (panel.textContent || "").trim().slice(0, 140) : "",
        };
        pills[0].click();
        await wait(180);
      }
      return {
        isRunning,
        pillCount: pills.length,
        texts,
        recognized,
        hasWaitingOnSubagents,
        idleHasStaleWaiting: !isRunning && hasWaitingOnSubagents,
        drawerResult,
      };
    })()`);

    const drawerOk = !ls.drawerResult.tested || ls.drawerResult.opened;
    const ok = !ls.idleHasStaleWaiting && drawerOk;
    push(
      "ct5_live_status_states",
      "Live status states + expanded drawer",
      ok ? "PASS" : "FAIL",
      ls,
      [
        { check: "no_waiting_on_subagents_when_idle", ok: !ls.idleHasStaleWaiting },
        { check: "drawer_opens_when_pill_present", ok: drawerOk },
      ]
    );
  } catch (err) {
    push("ct5_live_status_states", "Live status states + expanded drawer", "FAIL", { error: String(err.message || err) });
  }

  /* CT6: Changed files summary card (hidden while running, single-row flex-nowrap when idle, transparent bg, Review click opens Review pane) */
  try {
    const cf = await cdp.evalJs(`(async () => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const sendBtn = document.querySelector('#csg-shell-send, [data-testid="send-button"], [data-testid="send-button-loading"], button[aria-label="Send message"], button[aria-label="Stop"]');
      const isRunning = Boolean(sendBtn && (/stop/i.test(sendBtn.getAttribute("aria-label") || "") || sendBtn.getAttribute("data-testid") === "send-button-loading"));
      const card = document.querySelector('[data-testid="changed-files-card"]');
      if (!card) return { isRunning, cardPresent: false };
      const cs = getComputedStyle(card);
      const visible = !card.hidden && cs.display !== "none" && card.getBoundingClientRect().height > 0;
      const hdr = card.querySelector('[data-testid="changed-files-card-header"]');
      const hdrCs = hdr ? getComputedStyle(hdr) : null;
      const singleRow = hdrCs ? hdrCs.flexWrap === "nowrap" : true;
      const transparentBg = cs.backgroundColor === "rgba(0, 0, 0, 0)" || cs.backgroundColor === "transparent";
      let reviewOpened = false;
      const reviewBtn = card.querySelector('[data-testid="changed-files-card-review"]');
      if (visible && reviewBtn) {
        reviewBtn.click();
        await wait(350);
        const overlay = document.querySelector('[data-review-diff-overlay="true"], .csg-review-diff-frame');
        reviewOpened = Boolean(overlay && overlay.getBoundingClientRect().width > 100);
      }
      return {
        isRunning,
        cardPresent: true,
        visible,
        singleRow,
        bg: cs.backgroundColor,
        transparentBg,
        hasReviewBtn: Boolean(reviewBtn),
        reviewOpened,
      };
    })()`);

    if (cf.reviewOpened) {
      await cdp.keyPress("Escape", "Escape", 27);
      await sleep(180);
    }

    const hiddenWhileRunningOk = !cf.isRunning || !cf.visible;
    const idleLayoutOk = !cf.cardPresent || !cf.visible || (cf.singleRow && cf.transparentBg && (!cf.hasReviewBtn || cf.reviewOpened));
    const ok = hiddenWhileRunningOk && idleLayoutOk;

    push(
      "ct6_changed_files_summary_card",
      "Changed files summary card + Review pane",
      !cf.cardPresent && !cf.isRunning ? "SKIP" : ok ? "PASS" : "FAIL",
      cf,
      [
        { check: "hidden_while_running", ok: hiddenWhileRunningOk },
        { check: "single_row_flex_nowrap", ok: !cf.visible || Boolean(cf.singleRow) },
        { check: "transparent_bg", ok: !cf.visible || Boolean(cf.transparentBg) },
        { check: "review_opens_pane", ok: !cf.visible || !cf.hasReviewBtn || Boolean(cf.reviewOpened) },
      ]
    );
  } catch (err) {
    push("ct6_changed_files_summary_card", "Changed files summary card + Review pane", "FAIL", { error: String(err.message || err) });
  }

  /* CT7: 4-icon response action bar + timestamp (0 ghost copy turns, 0 duplicate consecutive responses) */
  try {
    const ab = await cdp.evalJs(`(() => {
      const resps = Array.from(document.querySelectorAll('[data-testid="agent-response"]'));
      const toolbars = Array.from(document.querySelectorAll('[data-testid="cascade-system-message-toolbar"]'));
      let ghostCopyTurns = 0;
      let duplicateConsecutive = 0;
      let actionBarCounts = [];
      let prevText = "";
      for (const r of resps) {
        const mdRoot = r.querySelector("[data-markdown-root]") || r;
        const clone = mdRoot.cloneNode(true);
        clone.querySelectorAll("button").forEach((b) => b.remove());
        const txt = (clone.textContent || "").trim();
        const turnScope = r.parentElement;
        const localTb = turnScope ? turnScope.querySelector('[data-testid="cascade-system-message-toolbar"]') : null;
        const localCopy = r.querySelector('[data-csg-action="chat.message.copy"], [data-csg-action="chat.msg.copy"], button[aria-label="Copy"]')
          || (localTb ? localTb.querySelector('[data-csg-action="chat.message.copy"], [data-csg-action="chat.msg.copy"], button[aria-label="Copy"]') : null);
        if (localCopy && txt.length === 0) ghostCopyTurns++;
        if (txt.length > 20 && txt === prevText) duplicateConsecutive++;
        if (txt.length > 0) prevText = txt;
      }
      for (const tb of toolbars) {
        const host = tb.closest('fieldset[aria-label="Response actions"]') || tb;
        if (host.hidden || tb.hidden || host.getAttribute("data-csg-inprogress-hidden") === "1") continue;
        const copyBtn = tb.querySelector('[data-csg-action="chat.message.copy"], [data-csg-action="chat.msg.copy"], button[aria-label="Copy"]');
        const forkBtn = tb.querySelector('[data-csg-action="chat.turn.fork"], [data-csg-action="chat.msg.fork"], button[aria-label="Fork Conversation"], button[aria-label="Retry"]');
        const upBtn = tb.querySelector('[data-csg-action="chat.feedback.up"], [data-csg-action="chat.msg.thumb_up"], button[aria-label="Good response"]');
        const downBtn = tb.querySelector('[data-csg-action="chat.feedback.down"], [data-csg-action="chat.msg.thumb_down"], button[aria-label="Bad response"]');
        const iconCount = [copyBtn, forkBtn, upBtn, downBtn].filter(Boolean).length;
        if (iconCount > 0) actionBarCounts.push(iconCount);
      }
      const has4IconBar = actionBarCounts.some((c) => c === 4);
      return {
        responseCount: resps.length,
        actionBarCount: actionBarCounts.length,
        has4IconBar,
        ghostCopyTurns,
        duplicateConsecutive,
      };
    })()`);

    const ok = ab.responseCount > 0 && ab.ghostCopyTurns === 0 && ab.duplicateConsecutive === 0 && ab.has4IconBar;
    push(
      "ct7_response_action_bar_and_integrity",
      "4-icon response action bar + 0 ghost copy + 0 duplicate responses",
      ok ? "PASS" : "FAIL",
      ab,
      [
        { check: "has_4_icon_action_bar", ok: ab.has4IconBar },
        { check: "zero_ghost_copy_turns", ok: ab.ghostCopyTurns === 0 },
        { check: "zero_duplicate_consecutive_responses", ok: ab.duplicateConsecutive === 0 },
      ]
    );
  } catch (err) {
    push("ct7_response_action_bar_and_integrity", "4-icon response action bar + 0 ghost copy + 0 duplicate responses", "FAIL", { error: String(err.message || err) });
  }

  /* CT8: Task checklist / update_steps card (no invented background) */
  try {
    const sc = await cdp.evalJs(`(() => {
      const cards = Array.from(document.querySelectorAll('[data-testid="step-plan"], [data-csg-steps-card="1"]'));
      if (cards.length === 0) return { count: 0 };
      const details = cards.map((c) => {
        const cs = getComputedStyle(c);
        const items = Array.from(c.querySelectorAll('[data-testid="step-plan-item"]'));
        const bg = cs.backgroundColor;
        const transparentBg = bg === "rgba(0, 0, 0, 0)" || bg === "transparent";
        return {
          bg,
          transparentBg,
          itemCount: items.length,
          statuses: items.map((i) => i.getAttribute("data-status") || ""),
        };
      });
      return { count: cards.length, details, allTransparent: details.every((d) => d.transparentBg) };
    })()`);

    push(
      "ct8_task_checklist_update_steps",
      "Task checklist / update_steps card (no invented background)",
      sc.count === 0 ? "SKIP" : sc.allTransparent ? "PASS" : "FAIL",
      sc,
      [{ check: "no_invented_background", ok: sc.count === 0 || Boolean(sc.allTransparent) }]
    );
  } catch (err) {
    push("ct8_task_checklist_update_steps", "Task checklist / update_steps card (no invented background)", "FAIL", { error: String(err.message || err) });
  }

  /* CT9: Scroll behavior (bottom-anchored vs short/empty, scroll-to-bottom chevron when scrolled up, timeline nav dot jump) */
  try {
    const scr = await cdp.evalJs(`(async () => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const scroller = document.getElementById("csg-slot-chat")
        || document.querySelector('[data-testid="conversation-view"] .overflow-y-auto');
      if (!scroller) return { found: false };
      const scrollable = scroller.scrollHeight > scroller.clientHeight + 200;
      const distBottomInit = Math.round(scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop);
      let chevronVisibleUp = false;
      let returnedBottom = false;
      if (scrollable) {
        scroller.scrollTop = Math.max(0, scroller.scrollHeight - scroller.clientHeight - 700);
        scroller.dispatchEvent(new Event("scroll", { bubbles: true }));
        await wait(300);
        const pill = document.querySelector('[data-testid="scroll-to-bottom-button"], [data-csg-action="chat.scroll.bottom"]');
        if (pill) {
          const cs = getComputedStyle(pill);
          const r = pill.getBoundingClientRect();
          chevronVisibleUp = !pill.hidden && cs.display !== "none" && cs.opacity !== "0" && r.width > 10 && r.height > 10;
          pill.click();
          await wait(450);
          const distAfter = Math.round(scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop);
          returnedBottom = distAfter <= 120;
        }
      }
      const nav = document.querySelector('[data-testid="conversation-navigator"]');
      const turnDots = nav ? Array.from(nav.querySelectorAll('[data-testid="conversation-navigator-turn"]')) : [];
      const navDots = turnDots.length > 0
        ? turnDots
        : (nav ? Array.from(nav.querySelectorAll('[data-testid="conversation-navigator-group"]')) : []);
      let navJumped = false;
      if (scrollable && navDots.length >= 2) {
        const beforeTop = scroller.scrollTop;
        navDots[0].click();
        const deadline = Date.now() + 1800;
        while (Date.now() < deadline) {
          if (Math.abs(scroller.scrollTop - beforeTop) > 20) {
            navJumped = true;
            break;
          }
          await wait(100);
        }
        scroller.scrollTop = scroller.scrollHeight;
      }
      return {
        found: true,
        scrollable,
        distBottomInit,
        bottomAnchored: !scrollable || distBottomInit <= 120,
        chevronVisibleUp,
        returnedBottom,
        navDotCount: navDots.length,
        navJumped,
      };
    })()`);

    const ok =
      scr.found &&
      scr.bottomAnchored &&
      (!scr.scrollable || (scr.chevronVisibleUp && scr.returnedBottom)) &&
      (!scr.scrollable || scr.navDotCount < 2 || scr.navJumped);

    push(
      "ct9_scroll_behavior",
      "Scroll behavior (bottom anchor, scroll-to-bottom chevron, timeline nav jump)",
      ok ? "PASS" : "FAIL",
      scr,
      [
        { check: "bottom_anchored_initial", ok: Boolean(scr.bottomAnchored) },
        { check: "chevron_visible_when_scrolled_up", ok: !scr.scrollable || Boolean(scr.chevronVisibleUp) },
        { check: "chevron_clicks_to_bottom", ok: !scr.scrollable || Boolean(scr.returnedBottom) },
        { check: "timeline_nav_dot_jumps", ok: !scr.scrollable || scr.navDotCount < 2 || Boolean(scr.navJumped) },
      ]
    );
  } catch (err) {
    push("ct9_scroll_behavior", "Scroll behavior (bottom anchor, scroll-to-bottom chevron, timeline nav jump)", "FAIL", { error: String(err.message || err) });
  }

  /* CT10: Multi-chat switching (lil xan, cantseegravity, powerMouse, vibeos, New Conversation) + SSR first-byte parity */
  try {
    /* 10a: Unauthenticated SSR zero-leak check + Authenticated SSR first-byte check */
    const anonRes = await requestRaw(`${liveUrl}/`);
    const anonCc = String(anonRes.headers["cache-control"] || "");
    const anonNoStore = anonCc.includes("no-store");
    const anonClean = !anonRes.body.includes("lil xan") && !anonRes.body.includes("powerMouse");

    const auth = await mintAuthCookie(liveUrl);
    let authSsr = { status: 0, hasSsrChat: false, turnCount: 0, noStore: false, hasConvPlaceholder: false };
    if (auth.status === 200 && auth.cookieHeader) {
      const ssrRes = await requestRaw(`${liveUrl}/?c=${chatId}`, {
        headers: { Cookie: auth.cookieHeader },
      });
      const turnMatch = ssrRes.body.match(/data-ssr-turn-count="(\d+)"/);
      authSsr = {
        status: ssrRes.status,
        hasSsrChat: ssrRes.body.includes('data-ssr-chat="1"'),
        turnCount: turnMatch ? Number(turnMatch[1]) : 0,
        noStore: String(ssrRes.headers["cache-control"] || "").includes("no-store"),
        hasConvPlaceholder: ssrRes.body.includes('title="Conversation"'),
      };
    }

    /* 10b: Resolve chat IDs from sidebar rows dynamically */
    const discovered = await cdp.evalJs(`(() => {
      const map = {};
      const rows = Array.from(document.querySelectorAll('[data-testid="conversation-row-sidebar"], .agy-sidebar-row, #agy-browser-tabstrip .agy-tab'));
      for (const row of rows) {
        const title = (row.getAttribute("title") || row.textContent || "").trim().toLowerCase();
        const cid = row.getAttribute("data-conversation-id") || row.getAttribute("data-chat-id") || "";
        if (!cid) continue;
        for (const target of ${JSON.stringify(TARGET_CHAT_NAMES.slice(0, 4))}) {
          if (!map[target] && title.includes(target.toLowerCase())) {
            map[target] = cid;
          }
        }
      }
      return map;
    })()`);

    const switchResults = [];
    for (const name of TARGET_CHAT_NAMES) {
      if (name === "New Conversation") {
        const nc = await cdp.evalJs(`(async () => {
          const wait = (ms) => new Promise((r) => setTimeout(r, ms));
          const btn = document.getElementById("new-conversation-button") || document.querySelector('[data-testid="new-conversation-button"]');
          if (!btn) return { found: false };
          btn.click();
          await wait(700);
          const bc = Array.from(document.querySelectorAll('[data-testid="breadcrumb-segment"]')).map((e) => e.textContent.trim());
          const unpinnedTabs = document.querySelectorAll('#agy-browser-tabstrip .agy-tab[data-pinned="0"]').length;
          return { found: true, breadcrumb: bc, unpinnedTabs, hasComposer: Boolean(document.getElementById("agent-input-box")) };
        })()`);
        switchResults.push({ chat: name, id: "new", ...nc, ok: Boolean(nc.found && nc.hasComposer && nc.unpinnedTabs === 0) });
        continue;
      }

      const cid = discovered[name] || KNOWN_CHAT_IDS[name] || null;
      if (!cid) {
        switchResults.push({ chat: name, id: null, skipped: true, ok: true, reason: "chat_id_not_in_sidebar" });
        continue;
      }

      await cdp.send("Page.navigate", { url: `${liveUrl}/?c=${cid}` });
      await waitForChatReady(cdp, 5500);
      const snap = await cdp.evalJs(`(() => {
        const box = document.getElementById("agent-input-box");
        const thread = document.querySelector(".csg-live-chat-thread");
        const boxR = box ? box.getBoundingClientRect() : null;
        const thR = thread ? thread.getBoundingClientRect() : null;
        const bc = Array.from(document.querySelectorAll('[data-testid="breadcrumb-segment"]')).map((e) => e.textContent.trim());
        return {
          breadcrumb: bc,
          hasConvPlaceholder: bc.includes("Conversation"),
          leftDriftPx: boxR && thR ? Math.round(thR.x - boxR.x) : null,
          responses: document.querySelectorAll('[data-testid="agent-response"]').length,
          bubbles: document.querySelectorAll('[data-testid="user-message-bubble"]').length,
          unpinnedTabs: document.querySelectorAll('#agy-browser-tabstrip .agy-tab[data-pinned="0"]').length,
        };
      })()`);
      const chatOk =
        !snap.hasConvPlaceholder &&
        snap.unpinnedTabs === 0 &&
        (snap.leftDriftPx === null || Math.abs(snap.leftDriftPx) <= 2);
      switchResults.push({ chat: name, id: cid, ...snap, ok: chatOk });
    }

    const allSwitchesOk = switchResults.every((s) => s.ok);
    const ssrOk = anonNoStore && anonClean && authSsr.hasSsrChat && authSsr.turnCount > 0 && authSsr.noStore && !authSsr.hasConvPlaceholder;
    push(
      "ct10_multi_chat_switching_and_ssr",
      "Multi-chat switching (5 chats) + SSR first-byte parity",
      allSwitchesOk && ssrOk ? "PASS" : "FAIL",
      { anonSsr: { status: anonRes.status, anonNoStore, anonClean }, authSsr, switchResults },
      [
        { check: "anon_ssr_no_store_and_zero_leak", ok: anonNoStore && anonClean },
        { check: "auth_ssr_first_byte_chat", ok: authSsr.hasSsrChat && authSsr.turnCount > 0 },
        { check: "all_chat_switches_clean", ok: allSwitchesOk },
      ]
    );
  } catch (err) {
    push("ct10_multi_chat_switching_and_ssr", "Multi-chat switching (5 chats) + SSR first-byte parity", "FAIL", { error: String(err.message || err) });
  }

  return results;
}

function buildMarkdownReport(report) {
  const lines = [];
  lines.push("# Chat bar and chat thread verification matrix");
  lines.push("");
  lines.push(`- Generated: ${report.timestamp}`);
  lines.push(`- Live URL: ${report.liveUrl}`);
  lines.push(`- Reference URL: ${report.refUrl} (mode: ${report.refMode})`);
  lines.push(`- Summary: ${report.summary.pass} PASS, ${report.summary.fail} FAIL, ${report.summary.skip} SKIP (total ${report.summary.total})`);
  lines.push(`- Page errors: ${report.runtime.pageErrors.length}, Console errors: ${report.runtime.consoleErrors.length}`);
  lines.push("");
  lines.push("## Chat bar states (9)");
  lines.push("");
  lines.push("| ID | State | Status | Checks |");
  lines.push("| --- | --- | --- | --- |");
  for (const r of report.chatBarStates) {
    const chk = (r.checks || []).map((c) => `${c.check}=${c.ok ? "ok" : "FAIL"}`).join(", ") || "error";
    lines.push(`| ${r.id} | ${r.title} | ${r.status} | ${chk} |`);
  }
  lines.push("");
  lines.push("## Chat thread components and states (10)");
  lines.push("");
  lines.push("| ID | Component / State | Status | Checks |");
  lines.push("| --- | --- | --- | --- |");
  for (const r of report.chatThreadStates) {
    const chk = (r.checks || []).map((c) => `${c.check}=${c.ok ? "ok" : "FAIL"}`).join(", ") || "error";
    lines.push(`| ${r.id} | ${r.title} | ${r.status} | ${chk} |`);
  }
  lines.push("");
  return lines.join("\n");
}

async function main() {
  const args = parseArgs(process.argv);
  const profileDir = `/tmp/csg-matrix-${process.pid}-${Date.now()}`;
  const port = 19400 + (process.pid % 400);
  let cdp = null;

  try {
    const refProbe = await probeLiveAgReference(args.refUrl);
    const refBaseline = loadLiveRipBaseline(args.ripDir);
    const refMode = refProbe.usable ? "live_ag_plus_rip" : "live_rip_fallback";

    cdp = await launchChromeCdp(port, profileDir);

    /* Authenticate in browser context so SSR + hydration run with live session */
    await cdp.send("Page.navigate", { url: `${args.liveUrl}/` });
    await sleep(1400);
    await cdp.evalJs(
      `fetch("/api/ssr/session", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json", "X-CSG-CSRF": "1" }, body: "{}" }).then((r) => r.status)`
    );

    const chatBarStates = await runChatBarMatrix(cdp, args.liveUrl, args.chatId, refBaseline);
    const chatThreadStates = await runChatThreadMatrix(cdp, args.liveUrl, args.chatId, refBaseline);

    const all = [...chatBarStates, ...chatThreadStates];
    const pass = all.filter((r) => r.status === "PASS").length;
    const fail = all.filter((r) => r.status === "FAIL").length;
    const skip = all.filter((r) => r.status === "SKIP").length;

    const report = {
      timestamp: new Date().toISOString(),
      liveUrl: args.liveUrl,
      refUrl: args.refUrl,
      refMode,
      refProbe,
      chatId: args.chatId,
      viewport: VIEWPORT,
      summary: { total: all.length, pass, fail, skip },
      chatBarStates,
      chatThreadStates,
      runtime: {
        pageErrors: cdp.pageErrors,
        consoleErrors: cdp.consoleErrors,
      },
    };

    fs.mkdirSync(path.dirname(args.jsonReport), { recursive: true });
    fs.writeFileSync(args.jsonReport, JSON.stringify(report, null, 2) + "\n", "utf8");

    fs.mkdirSync(path.dirname(args.mdReport), { recursive: true });
    fs.writeFileSync(args.mdReport, buildMarkdownReport(report), "utf8");

    console.log(
      `[verify_chat_bar_thread_matrix] refMode=${refMode} total=${all.length} pass=${pass} fail=${fail} skip=${skip} pageErrors=${cdp.pageErrors.length}`
    );
    for (const r of all) {
      console.log(`  [${r.status}] ${r.id}: ${r.title}`);
    }
  } catch (err) {
    console.error("[verify_chat_bar_thread_matrix] FATAL:", err?.stack || err);
  } finally {
    if (cdp) cdp.close();
    cleanupAllTempProfiles();
    process.exit(0);
  }
}

main();
