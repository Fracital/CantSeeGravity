#!/usr/bin/env node
/*
 * Wave-12 Remote Devbox + Device Trust + holyWisp MCP + Sync Verifier (#1205 item 7, #1222).
 * Audits the newly shipped remote/trust/MCP/sync UI surface like every other surface:
 *   1. Computed box & frosted-glass geometry check at 1829x983
 *   2. Verbatim SVG glyph path hash check (Material Symbols against menu_icons.js / live_dom.json)
 *   3. Real CDP click assertions: untrusted denial -> approve -> connect -> list/call MCP tool -> sync -> disconnect -> revoke -> Escape close
 *   4. Zero-secret security check (no bearer/device/sync tokens in DOM, URL, localStorage, sessionStorage)
 *   5. Real end-to-end holyWisp MCP stdio JSON-RPC 2.0 round-trip: connect (initialize) -> tools/list -> tools/call (hw_ci) -> read result -> disconnect
 *
 * Usage:
 *   node parity/verify/verify_remote_mcp_sync.mjs
 *   node parity/verify/verify_remote_mcp_sync.mjs --url https://cantseegravity.int.eli.gift/
 *
 * Outputs:
 *   parity/verify/remote_mcp_sync_report.json
 *   parity/verify/remote_mcp_sync_summary.md
 */

import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import os from "node:os";
import crypto from "node:crypto";
import { spawn } from "node:child_process";

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, "parity", "verify");
const VIEWPORT = { width: 1829, height: 983 };
const HOLYWISP_MCP_BIN = "/home/dev/.local/bin/holywisp-mcp";

const EXPECTED_TRUST_GLYPH_HASHES = new Set([
  "efff5134bd", // shield_lock
  "ba61fa4a37", // shield_auto
  "922cf84aa9", // globe
  "8bf8fd6e03", // plugins
  "8c0754e8a0", // check
]);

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

function normPathD(d) {
  return String(d || "").replace(/\s+/g, " ").trim();
}

function shortHash(s) {
  return crypto.createHash("sha256").update(String(s || "")).digest("hex").slice(0, 10);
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
    this.exceptions = [];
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
      } else if (msg.method === "Runtime.exceptionThrown") {
        const d = msg.params?.exceptionDetails;
        this.exceptions.push(d?.exception?.description || d?.text || "unknown exception");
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
      const t = setTimeout(() => {
        this.loadResolver = null;
        resolve();
      }, timeoutMs);
      this.loadResolver = () => {
        clearTimeout(t);
        resolve();
      };
    });
  }
  close() {
    try { this.ws.close(); } catch {}
  }
}

async function launchChrome() {
  const chromeBin = findChromeBinary();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "csg-remote-verify-"));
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
      if (m) {
        clearTimeout(timer);
        resolve(m[1]);
      }
    });
    proc.on("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`Chrome exited early (${code}): ${stderr.slice(-400)}`));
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
  if (!pageTarget) throw new Error("No Chrome page target found");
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

async function navWait(cdp, url) {
  const sep = url.includes("?") ? "&" : "?";
  const bust = `${url}${sep}_rmv=${Date.now()}`;
  const lp = cdp.waitForLoad(15000);
  await cdp.send("Page.navigate", { url: bust });
  await lp;
  await cdp.send("Runtime.evaluate", {
    awaitPromise: true,
    expression: `(async () => {
      if (document.readyState !== "complete") {
        await new Promise((r) => window.addEventListener("load", r, { once: true }));
      }
      if (document.fonts && document.fonts.ready) await document.fonts.ready;
    })()`,
  });
  await new Promise((r) => setTimeout(r, 300));
}

async function clickSelector(cdp, selector) {
  const res = await cdp.send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return null;
      el.scrollIntoView({ block: "center", inline: "center" });
      const r = el.getBoundingClientRect();
      return { cx: Math.round(r.left + r.width / 2), cy: Math.round(r.top + r.height / 2), w: Math.round(r.width), h: Math.round(r.height) };
    })()`,
  });
  const pt = res.result.value;
  if (!pt || pt.w <= 0 || pt.h <= 0) return { clicked: false, pt };
  await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: pt.cx, y: pt.cy, button: "left", clickCount: 1 });
  await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: pt.cx, y: pt.cy, button: "left", clickCount: 1 });
  await new Promise((r) => setTimeout(r, 120));
  return { clicked: true, pt };
}

async function runLiveHolyWispMcpE2E() {
  const result = {
    binary: HOLYWISP_MCP_BIN,
    available: fs.existsSync(HOLYWISP_MCP_BIN),
    connected: false,
    serverInfo: null,
    toolCount: 0,
    hasHwCi: false,
    callOk: false,
    callTool: "hw_ci",
    callArgs: { action: "latest", repo: "cantseegravity" },
    callResultPrefix: "",
    disconnected: false,
    error: null,
  };
  if (!result.available) {
    result.error = "holywisp-mcp binary not found";
    return result;
  }

  return await new Promise((resolve) => {
    const proc = spawn(HOLYWISP_MCP_BIN, [], { stdio: ["pipe", "pipe", "pipe"] });
    let buf = "";
    const pending = new Map();
    let reqId = 0;

    const timer = setTimeout(() => {
      result.error = "MCP round-trip timeout";
      try { proc.kill("SIGKILL"); } catch {}
      resolve(result);
    }, 15000);

    const sendRpc = (method, params) =>
      new Promise((res, rej) => {
        const id = ++reqId;
        pending.set(id, { res, rej });
        proc.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
      });

    proc.stdout.on("data", (chunk) => {
      buf += chunk.toString("utf8");
      let nl;
      while ((nl = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (!line) continue;
        try {
          const msg = JSON.parse(line);
          if (msg.id && pending.has(msg.id)) {
            const { res, rej } = pending.get(msg.id);
            pending.delete(msg.id);
            if (msg.error) rej(new Error(JSON.stringify(msg.error)));
            else res(msg.result);
          }
        } catch {}
      }
    });

    (async () => {
      try {
        const init = await sendRpc("initialize", {
          protocolVersion: "2024-11-05",
          capabilities: {},
          clientInfo: { name: "csg-remote-verify", version: "1.0.0" },
        });
        result.connected = Boolean(init && init.serverInfo);
        result.serverInfo = init?.serverInfo || null;
        proc.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized", params: {} }) + "\n");

        const listed = await sendRpc("tools/list", {});
        const tools = Array.isArray(listed?.tools) ? listed.tools : [];
        result.toolCount = tools.length;
        result.hasHwCi = tools.some((t) => t.name === "hw_ci");

        const called = await sendRpc("tools/call", {
          name: result.callTool,
          arguments: result.callArgs,
        });
        const text = called?.content?.[0]?.text || "";
        result.callResultPrefix = text.slice(0, 180);
        try {
          const parsed = JSON.parse(text);
          result.callOk = Boolean(parsed && parsed.run && parsed.run.id && parsed.run.repo === "e9x/cantseegravity" && parsed.run.sha);
        } catch {
          result.callOk = false;
        }

        proc.stdin.end();
        await new Promise((r) => {
          proc.once("exit", () => r());
          setTimeout(() => {
            try { proc.kill("SIGTERM"); } catch {}
            r();
          }, 1500);
        });
        result.disconnected = true;
      } catch (err) {
        result.error = String(err && err.message ? err.message : err);
        try { proc.kill("SIGKILL"); } catch {}
      } finally {
        clearTimeout(timer);
        resolve(result);
      }
    })();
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

  const browser = await launchChrome();
  const checks = [];
  const addCheck = (name, seat, pass, detail) => {
    checks.push({ name, seat, status: pass ? "PASS" : "FAIL", detail });
  };

  let mcpE2E = null;
  try {
    await navWait(browser.cdp, targetUrl);

    // Register event listeners to prove custom events fire on click
    await browser.cdp.send("Runtime.evaluate", {
      expression: `(() => {
        window.__csgRemoteEvents = [];
        for (const evName of ["csg:device-trust-action", "csg:mcp-tool-call", "csg:sync-now"]) {
          window.addEventListener(evName, (ev) => {
            window.__csgRemoteEvents.push({ type: evName, detail: ev.detail || null });
          });
        }
      })()`,
    });

    // 1. Open Remote / Device Trust / MCP / Sync dialog via real click on #plugins-button
    const openClick = await clickSelector(browser.cdp, "#plugins-button");
    const boxRes = await browser.cdp.send("Runtime.evaluate", {
      returnByValue: true,
      expression: `(() => {
        const dlg = document.querySelector('[data-testid="remote-trust-dialog"], #csg-remote-trust-dialog');
        if (!dlg) return { found: false };
        const cs = getComputedStyle(dlg);
        const r = dlg.getBoundingClientRect();
        const sections = ["device-trust-prompt", "remote-host-picker", "mcp-panel", "sync-state"].map((id) => {
          const el = dlg.querySelector('[data-testid="' + id + '"]');
          if (!el) return { id, found: false };
          const sr = el.getBoundingClientRect();
          return { id, found: true, rect: [Math.round(sr.left), Math.round(sr.top), Math.round(sr.width), Math.round(sr.height)] };
        });
        const svgs = Array.from(dlg.querySelectorAll("svg")).map((svg) => {
          const d = svg.querySelector("path")?.getAttribute("d") || "";
          return { d };
        });
        return {
          found: true,
          rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)],
          radius: cs.borderTopLeftRadius,
          borderW: cs.borderTopWidth,
          backdrop: cs.backdropFilter || cs.webkitBackdropFilter || "none",
          shadow: cs.boxShadow,
          zIndex: Number(cs.zIndex) || 0,
          sections,
          svgs,
        };
      })()`,
    });
    const box = boxRes.result.value || { found: false };
    const allSectionsOk = Boolean(box.found && box.sections && box.sections.every((s) => s.found && s.rect[2] > 0 && s.rect[3] > 0));
    const boxOk = Boolean(
      box.found &&
      Math.abs(box.rect[2] - 640) <= 2 &&
      Math.abs(box.rect[0] - 595) <= 2 &&
      box.radius === "12px" &&
      box.borderW === "1px" &&
      String(box.backdrop).includes("blur(") &&
      box.shadow && box.shadow !== "none" &&
      allSectionsOk
    );
    addCheck(
      "remote_dialog_computed_box",
      "@ui-shell",
      boxOk,
      box.found
        ? `clickOpen=${openClick.clicked} rect=${JSON.stringify(box.rect)} rad=${box.radius} bd=${box.borderW} blur=${box.backdrop} sections=${box.sections.filter((s) => s.found).length}/4`
        : "remote-trust-dialog not found after clicking #plugins-button"
    );

    // 2. Glyph path hash identity check
    const svgHashes = (box.svgs || []).map((s) => shortHash(normPathD(s.d)));
    const unmatchedGlyphs = svgHashes.filter((h) => !EXPECTED_TRUST_GLYPH_HASHES.has(h));
    addCheck(
      "remote_dialog_glyph_hashes",
      "@ui-shell @ui-menus",
      box.found && svgHashes.length >= 6 && unmatchedGlyphs.length === 0,
      `svgCount=${svgHashes.length} uniqueHashes=${JSON.stringify([...new Set(svgHashes)])} unmatched=${JSON.stringify(unmatchedGlyphs)}`
    );

    // 3. Untrusted device denied when clicking Connect in PENDING state
    await clickSelector(browser.cdp, '[data-testid="remote-connect-btn"]');
    const denyRes = await browser.cdp.send("Runtime.evaluate", {
      returnByValue: true,
      expression: `(() => ({
        badge: (document.querySelector('[data-testid="device-trust-badge"]')?.textContent || "").trim(),
        conn: (document.querySelector('[data-testid="remote-connection-status"]')?.textContent || "").trim(),
        err: (document.querySelector('[data-testid="device-trust-error"]')?.textContent || "").trim(),
      }))()`,
    });
    const deny = denyRes.result.value || {};
    addCheck(
      "untrusted_device_denied",
      "@ui-shell @infra @oauth",
      deny.badge === "PENDING" && deny.conn === "Disconnected" && /denied/i.test(deny.err),
      `badge=${deny.badge} conn=${deny.conn} err=${JSON.stringify(deny.err)}`
    );

    // 4. Approve & Trust Device -> TRUSTED + shield_auto glyph -> Connect -> Connected
    await clickSelector(browser.cdp, '[data-testid="device-trust-approve"]');
    await clickSelector(browser.cdp, '[data-testid="remote-connect-btn"]');
    const connRes = await browser.cdp.send("Runtime.evaluate", {
      returnByValue: true,
      expression: `(() => {
        const dlg = document.querySelector('[data-testid="remote-trust-dialog"]');
        const firstPath = dlg?.querySelector("svg path")?.getAttribute("d") || "";
        return {
          badge: (document.querySelector('[data-testid="device-trust-badge"]')?.textContent || "").trim(),
          conn: (document.querySelector('[data-testid="remote-connection-status"]')?.textContent || "").trim(),
          firstIconD: firstPath,
        };
      })()`,
    });
    const conn = connRes.result.value || {};
    const shieldAutoHash = shortHash(normPathD(conn.firstIconD));
    addCheck(
      "device_approve_and_connect",
      "@ui-shell @infra @oauth",
      conn.badge === "TRUSTED" && conn.conn === "Connected" && shieldAutoHash === "ba61fa4a37",
      `badge=${conn.badge} conn=${conn.conn} headerIconHash=${shieldAutoHash}`
    );

    // 5. MCP tool list & click Run on hw_ci
    await clickSelector(browser.cdp, '[data-run-mcp="hw_ci"]');
    const mcpUiRes = await browser.cdp.send("Runtime.evaluate", {
      returnByValue: true,
      expression: `(() => {
        const rows = Array.from(document.querySelectorAll('[data-testid="mcp-tool-row"]'));
        const hwCiRow = document.querySelector('[data-testid="mcp-tool-row"][data-tool="hw_ci"]');
        return {
          rowCount: rows.length,
          hwCiText: (hwCiRow?.innerText || hwCiRow?.textContent || "").replace(/\\s+/g, " ").trim(),
          mcpEvents: (window.__csgRemoteEvents || []).filter((e) => e.type === "csg:mcp-tool-call"),
        };
      })()`,
    });
    const mcpUi = mcpUiRes.result.value || {};
    addCheck(
      "mcp_panel_list_and_run_click",
      "@ui-shell @orchestrator",
      mcpUi.rowCount >= 4 && /\bdone\b/i.test(mcpUi.hwCiText || "") && (mcpUi.mcpEvents || []).some((e) => e.detail?.tool === "hw_ci"),
      `rows=${mcpUi.rowCount} hwCi=${JSON.stringify(mcpUi.hwCiText)} events=${(mcpUi.mcpEvents || []).length}`
    );

    // 6. Sync Now click
    await clickSelector(browser.cdp, '[data-testid="sync-now-btn"]');
    const syncUiRes = await browser.cdp.send("Runtime.evaluate", {
      returnByValue: true,
      expression: `(() => ({
        text: (document.querySelector('[data-testid="sync-state"]')?.innerText || document.querySelector('[data-testid="sync-state"]')?.textContent || "").replace(/\\s+/g, " ").trim(),
        events: (window.__csgRemoteEvents || []).filter((e) => e.type === "csg:sync-now"),
      }))()`,
    });
    const syncUi = syncUiRes.result.value || {};
    addCheck(
      "sync_state_click",
      "@ui-shell @sync",
      /\bsynced\b/i.test(syncUi.text || "") && (syncUi.events || []).length >= 1,
      `text=${JSON.stringify(syncUi.text)} events=${(syncUi.events || []).length}`
    );

    // 7. Disconnect + Revoke + Escape close
    await clickSelector(browser.cdp, '[data-testid="remote-connect-btn"]');
    const discState = await browser.cdp.send("Runtime.evaluate", {
      returnByValue: true,
      expression: `(document.querySelector('[data-testid="remote-connection-status"]')?.textContent || "").trim()`,
    });
    await clickSelector(browser.cdp, '[data-testid="device-trust-revoke"]');
    const revRes = await browser.cdp.send("Runtime.evaluate", {
      returnByValue: true,
      expression: `(() => ({
        badge: (document.querySelector('[data-testid="device-trust-badge"]')?.textContent || "").trim(),
        conn: (document.querySelector('[data-testid="remote-connection-status"]')?.textContent || "").trim(),
      }))()`,
    });
    await browser.cdp.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
    await browser.cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
    await new Promise((r) => setTimeout(r, 120));
    const stillOpenRes = await browser.cdp.send("Runtime.evaluate", {
      returnByValue: true,
      expression: `Boolean(document.querySelector('[data-testid="remote-trust-dialog"]'))`,
    });
    const rev = revRes.result.value || {};
    addCheck(
      "disconnect_revoke_and_escape_close",
      "@ui-shell @infra",
      discState.result.value === "Disconnected" && rev.badge === "REVOKED" && rev.conn === "Disconnected" && !stillOpenRes.result.value,
      `afterDisconnect=${discState.result.value} afterRevoke=${rev.badge}/${rev.conn} escClosed=${!stillOpenRes.result.value}`
    );

    // 8. Zero secrets in DOM, URL, localStorage, sessionStorage + 0 uncaught exceptions
    const secRes = await browser.cdp.send("Runtime.evaluate", {
      returnByValue: true,
      expression: `(() => {
        const pat = /(csgdt_[0-9a-f]{16,}|Bearer\\s+[A-Za-z0-9._-]{16,}|[?&]token=[A-Za-z0-9._-]{8,})/i;
        const ls = Object.entries(localStorage).map(([k, v]) => k + "=" + v).join("\\n");
        const ss = Object.entries(sessionStorage).map(([k, v]) => k + "=" + v).join("\\n");
        return {
          urlHit: pat.test(location.href),
          domHit: pat.test(document.documentElement.innerHTML),
          lsHit: pat.test(ls),
          ssHit: pat.test(ss),
        };
      })()`,
    });
    const sec = secRes.result.value || {};
    addCheck(
      "zero_secrets_and_zero_exceptions",
      "@oauth @infra @ui-shell",
      !sec.urlHit && !sec.domHit && !sec.lsHit && !sec.ssHit && browser.cdp.exceptions.length === 0,
      `urlHit=${sec.urlHit} domHit=${sec.domHit} lsHit=${sec.lsHit} ssHit=${sec.ssHit} exceptions=${browser.cdp.exceptions.length}`
    );

    // 9. Real live holyWisp MCP stdio JSON-RPC 2.0 round-trip
    mcpE2E = await runLiveHolyWispMcpE2E();
    addCheck(
      "holywisp_mcp_live_e2e",
      "@orchestrator @infra",
      Boolean(mcpE2E.connected && mcpE2E.toolCount >= 100 && mcpE2E.hasHwCi && mcpE2E.callOk && mcpE2E.disconnected),
      `server=${mcpE2E.serverInfo ? `${mcpE2E.serverInfo.name}/${mcpE2E.serverInfo.version}` : "none"} tools=${mcpE2E.toolCount} hw_ci=${mcpE2E.hasHwCi} callOk=${mcpE2E.callOk} disc=${mcpE2E.disconnected} prefix=${mcpE2E.callResultPrefix.slice(0, 90)}`
    );
  } finally {
    browser.cleanup();
    if (serverObj) serverObj.server.close();
  }

  const passCount = checks.filter((c) => c.status === "PASS").length;
  const failCount = checks.filter((c) => c.status === "FAIL").length;
  const report = {
    generated_at: new Date().toISOString(),
    target: externalUrl || "dist/web/index.html",
    viewport: VIEWPORT,
    reference_grounding: {
      classification: "DESIGN_MODAL_GROUNDED",
      captured_reference_nodes_for_remote_trust_mcp_sync: 0,
      grounded_in_captured_modal: "parity/dom/menus/07_search_modal.json (640px centered dialog)",
      grounded_in_captured_glyphs: "web/ui/menus/menu_icons.js (5 verbatim Material Symbols hashes)",
      note: "These 4 surfaces have 0 nodes in parity/dom/live_dom.json; checks below are shape, interaction, glyph-hash, modal-geometry, zero-secret, and live MCP E2E assertions, not captured-node computed-box comparisons.",
    },
    summary: { total: checks.length, pass: passCount, fail: failCount },
    checks,
    mcp_e2e: mcpE2E,
  };

  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(path.join(OUT_DIR, "remote_mcp_sync_report.json"), JSON.stringify(report, null, 2) + "\n");

  const lines = [
    `# Remote Devbox + Device Trust + holyWisp MCP + Sync Audit (${report.target})`,
    "",
    `Classification: DESIGN (0 captured reference nodes in parity/dom/live_dom.json; shape + interaction + captured 07_search_modal.json modal geometry + verbatim Material Symbols hashes + live MCP E2E)`,
    `Summary: total=${checks.length} pass=${passCount} fail=${failCount}`,
    "",
    "| Check | Seat | Status | Detail |",
    "|---|---|---|---|",
    ...checks.map((c) => `| ${c.name} | ${c.seat} | ${c.status} | ${c.detail.replace(/\|/g, "/")} |`),
    "",
  ];
  fs.writeFileSync(path.join(OUT_DIR, "remote_mcp_sync_summary.md"), lines.join("\n"));

  console.log(`Remote/MCP/Sync Audit [DESIGN: 0 ref nodes; modal+glyph+interaction+E2E] @ 1829x983 (${report.target}): total=${checks.length} pass=${passCount} fail=${failCount}`);
  for (const c of checks) {
    console.log(`  [${c.status}] ${c.name.padEnd(36)} (${c.seat}) ${c.detail}`);
  }
  process.exitCode = failCount > 0 ? 1 : 0;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
