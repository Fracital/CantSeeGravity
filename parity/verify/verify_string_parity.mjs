#!/usr/bin/env node
/*
 * Literal String Parity Audit (#1347 item 9).
 * Walks the captured reference DOM (parity/dom/live_dom.json + parity/dom/controls.json)
 * and the live rendered DOM at 1829x983, pulling every text node, placeholder, and
 * aria-label with ZERO normalization (exact byte-for-byte comparison).
 * Also verifies literal chat UI templates against parity/reverse/bundles/main.js.
 *
 * Usage:
 *   node parity/verify/verify_string_parity.mjs
 *   node parity/verify/verify_string_parity.mjs --url https://cantseegravity.int.eli.gift/
 *
 * Outputs:
 *   parity/verify/string_parity_report.json
 *   parity/verify/string_parity_summary.md
 */

import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import os from "node:os";
import { spawn } from "node:child_process";

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, "parity", "verify");
const VIEWPORT = { width: 1829, height: 983 };

function findChromeBinary() {
  const candidates = [
    "/home/dev/.cache/ms-playwright/chromium-1243/chrome-linux64/chrome",
    "/usr/bin/google-chrome-stable",
    "/opt/google/chrome/chrome",
    "/usr/bin/chromium",
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  throw new Error("No Chromium binary found");
}

function startDistServer() {
  const distRoot = path.join(ROOT, "dist", "web");
  const mime = {
    ".html": "text/html; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".mjs": "application/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".ico": "image/x-icon",
    ".woff2": "font/woff2",
    ".wasm": "application/wasm",
  };
  const server = http.createServer((req, res) => {
    let cleanUrl = (req.url || "/").split("?")[0];
    if (cleanUrl === "/") cleanUrl = "/index.html";
    const fp = path.join(distRoot, decodeURIComponent(cleanUrl));
    if (!fp.startsWith(distRoot) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }
    const ext = path.extname(fp).toLowerCase();
    res.writeHead(200, { "Content-Type": mime[ext] || "application/octet-stream" });
    fs.createReadStream(fp).pipe(res);
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve({ server, port: server.address().port }));
  });
}

class CDPClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.id = 0;
    this.pending = new Map();
    this.loadResolver = null;
  }
  async connect() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((resolve, reject) => {
      this.ws.addEventListener("open", resolve, { once: true });
      this.ws.addEventListener("error", reject, { once: true });
    });
    this.ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
      } else if (msg.method === "Page.loadEventFired" && this.loadResolver) {
        const fn = this.loadResolver;
        this.loadResolver = null;
        fn();
      }
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  waitForLoad(timeoutMs = 15000) {
    return new Promise((resolve) => {
      const t = setTimeout(() => { this.loadResolver = null; resolve(); }, timeoutMs);
      this.loadResolver = () => { clearTimeout(t); resolve(); };
    });
  }
  close() {
    try { this.ws.close(); } catch {}
  }
}

async function launchChrome() {
  const chromeBin = findChromeBinary();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "csg-str-verify-"));
  const proc = spawn(
    chromeBin,
    [
      "--headless=new",
      "--no-sandbox",
      "--disable-gpu",
      "--disable-dev-shm-usage",
      "--remote-debugging-port=0",
      `--user-data-dir=${userDataDir}`,
      `--window-size=${VIEWPORT.width},${VIEWPORT.height}`,
      "about:blank",
    ],
    { stdio: ["ignore", "pipe", "pipe"] }
  );
  let stderr = "";
  const wsUrl = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Chrome startup timeout: " + stderr.slice(-400))), 20000);
    proc.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
      const m = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (m) { clearTimeout(timer); resolve(m[1]); }
    });
  });
  const httpBase = wsUrl.replace(/^ws:\/\//, "http://").replace(/\/devtools\/browser\/.*$/, "");
  let pageTarget = null;
  for (let i = 0; i < 15; i++) {
    try {
      const targets = await (await fetch(`${httpBase}/json/list`)).json();
      pageTarget = targets.find((t) => t.type === "page");
      if (pageTarget && pageTarget.webSocketDebuggerUrl) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  const cdp = new CDPClient(pageTarget.webSocketDebuggerUrl);
  await cdp.connect();
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: VIEWPORT.width,
    height: VIEWPORT.height,
    deviceScaleFactor: 1,
    mobile: false,
  });
  return {
    cdp,
    cleanup() {
      cdp.close();
      try { proc.kill("SIGKILL"); } catch {}
      try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
    },
  };
}

function asciiSafe(s) {
  return String(s || "").replace(/[^\x20-\x7e]/g, (ch) => `\\u${ch.charCodeAt(0).toString(16).padStart(4, "0")}`);
}

function collectCapturedStrings() {
  const dom = JSON.parse(fs.readFileSync(path.join(ROOT, "parity/dom/live_dom.json"), "utf8"));
  const items = [];
  function walk(n, inConv = false) {
    if (!n || typeof n !== "object") return;
    const a = n.attrs || {};
    const tid = a["data-testid"] || "";
    const isConv = inConv || tid === "conversation-row-sidebar";
    const tag = String(n.tag || "").toLowerCase();
    if (tag !== "style" && tag !== "script") {
      if (typeof n.text === "string" && n.text.length > 0) {
        const isUserGreeting = tag === "h1" && n.text.startsWith("Hey ");
        items.push({
          kind: "text",
          tag,
          id: a.id || tid || "",
          value: n.text,
          dynamic: isConv || isUserGreeting,
          dynamicReason: isConv ? "captured_user_conversation_row(#659)" : isUserGreeting ? "captured_user_greeting" : null,
        });
      }
      if (typeof a["aria-label"] === "string" && a["aria-label"].length > 0 && !isConv) {
        const isDynamicAria = /^Open conversation:/i.test(a["aria-label"]) || a["aria-label"] === "Archive conversation" || a["aria-label"] === "More options";
        items.push({
          kind: "aria-label",
          tag,
          id: a.id || tid || "",
          value: a["aria-label"],
          dynamic: isDynamicAria,
          dynamicReason: isDynamicAria ? "captured_user_conversation_action(#659)" : null,
        });
      }
      const ph = a["data-placeholder"] || a.placeholder;
      if (typeof ph === "string" && ph.length > 0) {
        items.push({
          kind: "placeholder",
          tag,
          id: a.id || tid || "",
          value: ph,
          dynamic: false,
          dynamicReason: null,
        });
      }
    }
    for (const c of n.children || []) walk(c, isConv);
  }
  walk(dom);
  return items;
}

function auditChatTemplates() {
  const bundlePath = path.join(ROOT, "parity/reverse/bundles/main.js");
  const bundle = fs.existsSync(bundlePath) ? fs.readFileSync(bundlePath, "utf8") : "";
  const ourFiles = [
    "web/ui/shell/build_shell.mjs",
    "web/ui/shell/shell_hydrate.js",
    "web/ui/composer/composer.html",
    "web/ui/composer/composer.js",
    "web/ui/chat/chat_i18n.js",
    "web/ui/chat/chat_renderer.js",
    "web/ui/ports/chat-runtime/chat_runtime_strings.js",
    "web/ui/ports/chat-runtime/chat_runtime.js",
  ];
  const ourTexts = ourFiles
    .filter((f) => fs.existsSync(path.join(ROOT, f)))
    .map((f) => ({ file: f, text: fs.readFileSync(path.join(ROOT, f), "utf8") }));

  const templates = [
    { name: "composer_placeholder", literal: "Ask anything, @ to mention, / for actions", seat: "@ui-composer @ui-shell" },
    { name: "nav_new_conversation", literal: "New Conversation", seat: "@ui-sidebar @ui-shell" },
    { name: "nav_automations", literal: "Automations", seat: "@ui-sidebar @ui-shell" },
    { name: "nav_plugins", literal: "Plugins", seat: "@ui-sidebar @ui-shell" },
    { name: "thinking_for_label", literal: "Thought for", seat: "@chat-runtime @ui-chat" },
    { name: "thinking_active_label", literal: "Thinking", seat: "@chat-runtime @ui-chat" },
    { name: "copy_action", literal: "Copy", seat: "@ui-editor @ui-chat" },
  ];

  return templates.map((t) => {
    const inRef = bundle.includes(t.literal);
    const hit = ourTexts.find((o) => o.text.includes(t.literal));
    let hitLoc = null;
    if (hit) {
      const idx = hit.text.indexOf(t.literal);
      const line = hit.text.slice(0, idx).split("\n").length;
      hitLoc = `${hit.file}:${line}`;
    }
    return {
      name: t.name,
      literal: t.literal,
      seat: t.seat,
      inRefBundle: inRef,
      inOurCode: Boolean(hit),
      ourLoc: hitLoc,
      status: hit ? "PASS" : "FAIL",
    };
  });
}

async function main() {
  const urlFlagIdx = process.argv.indexOf("--url");
  const externalUrl = urlFlagIdx >= 0 ? process.argv[urlFlagIdx + 1] : null;
  let serverObj = null;
  let targetUrl = externalUrl;
  if (!targetUrl) {
    serverObj = await startDistServer();
    targetUrl = `http://127.0.0.1:${serverObj.port}/index.html`;
  }

  const captured = collectCapturedStrings();
  const browser = await launchChrome();
  let liveSnap = { texts: [], arias: [], placeholders: [] };

  try {
    const sep = targetUrl.includes("?") ? "&" : "?";
    const lp = browser.cdp.waitForLoad(15000);
    await browser.cdp.send("Page.navigate", { url: `${targetUrl}${sep}_str=${Date.now()}` });
    await lp;
    await new Promise((r) => setTimeout(r, 350));

    const res = await browser.cdp.send("Runtime.evaluate", {
      returnByValue: true,
      expression: `(() => {
        const texts = [];
        const arias = [];
        const placeholders = [];
        const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        let n;
        while ((n = tw.nextNode())) {
          const p = n.parentElement;
          if (!p) continue;
          const tag = p.tagName.toLowerCase();
          if (tag === "script" || tag === "style") continue;
          if (n.nodeValue && n.nodeValue.length > 0) texts.push(n.nodeValue);
        }
        for (const el of document.querySelectorAll("body *")) {
          const al = el.getAttribute("aria-label");
          if (al) arias.push(al);
          const ph = el.getAttribute("data-placeholder") || el.getAttribute("placeholder");
          if (ph) placeholders.push(ph);
        }
        return { texts, arias, placeholders };
      })()`,
    });
    liveSnap = res.result.value || liveSnap;
  } finally {
    browser.cleanup();
    if (serverObj) serverObj.server.close();
  }

  const liveTextSet = new Set(liveSnap.texts);
  const liveAriaSet = new Set(liveSnap.arias);
  const livePhSet = new Set(liveSnap.placeholders);

  const staticItems = captured.filter((c) => !c.dynamic);
  const dynamicItems = captured.filter((c) => c.dynamic);

  const matched = [];
  const mismatched = [];
  for (const item of staticItems) {
    const set = item.kind === "text" ? liveTextSet : item.kind === "aria-label" ? liveAriaSet : livePhSet;
    if (set.has(item.value)) {
      matched.push(item);
    } else {
      mismatched.push(item);
    }
  }

  const templateAudit = auditChatTemplates();
  const tmplPass = templateAudit.filter((t) => t.status === "PASS").length;
  const tmplFail = templateAudit.filter((t) => t.status === "FAIL").length;

  const report = {
    generated_at: new Date().toISOString(),
    target: externalUrl || "dist/web/index.html",
    viewport: VIEWPORT,
    summary: {
      captured_total: captured.length,
      captured_static: staticItems.length,
      captured_dynamic_excluded: dynamicItems.length,
      static_exact_match: matched.length,
      static_mismatch: mismatched.length,
      live_text_nodes: liveSnap.texts.length,
      chat_templates_total: templateAudit.length,
      chat_templates_pass: tmplPass,
      chat_templates_fail: tmplFail,
    },
    mismatched: mismatched.map((m) => ({ ...m, value: asciiSafe(m.value) })),
    matched_count: matched.length,
    chat_templates: templateAudit,
  };

  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(path.join(OUT_DIR, "string_parity_report.json"), JSON.stringify(report, null, 2) + "\n");

  const lines = [
    `# Literal String Parity Audit (${report.target})`,
    "",
    `Captured: total=${captured.length} static=${staticItems.length} dynamic_excluded=${dynamicItems.length}`,
    `Static Literal Match (zero normalization): match=${matched.length}/${staticItems.length} mismatch=${mismatched.length}`,
    `Chat UI Templates: pass=${tmplPass}/${templateAudit.length} fail=${tmplFail}`,
    "",
    "## Static DOM Literal Mismatches",
    ...(mismatched.length === 0
      ? ["None (0 mismatches)."]
      : mismatched.map((m) => `- [${m.kind}] <${m.tag}> id=${m.id || "(none)"} expected=${JSON.stringify(asciiSafe(m.value))}`)),
    "",
    "## Chat UI Literal Templates",
    "| Template | Literal | Seat | In Ref Bundle | Our Location | Status |",
    "|---|---|---|---|---|---|",
    ...templateAudit.map((t) => `| ${t.name} | ${asciiSafe(t.literal)} | ${t.seat} | ${t.inRefBundle} | ${t.ourLoc || "MISSING"} | ${t.status} |`),
    "",
  ];
  fs.writeFileSync(path.join(OUT_DIR, "string_parity_summary.md"), lines.join("\n"));

  console.log(
    `String Parity Audit @ 1829x983 (${report.target}): static_match=${matched.length}/${staticItems.length} static_mismatch=${mismatched.length} dynamic_excluded=${dynamicItems.length} chat_templates=${tmplPass}/${templateAudit.length}`
  );
  for (const m of mismatched) {
    console.log(`  [MISMATCH] [${m.kind}] <${m.tag}> id=${m.id || "(none)"} expected=${JSON.stringify(asciiSafe(m.value))}`);
  }
  for (const t of templateAudit) {
    console.log(`  [TMPL ${t.status}] ${t.name.padEnd(24)} (${t.seat}) literal=${JSON.stringify(t.literal)} loc=${t.ourLoc || "MISSING"}`);
  }
}

main().then(() => process.exit(0)).catch((err) => {
  console.error(err);
  process.exit(1);
});
