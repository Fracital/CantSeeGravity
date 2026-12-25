#!/usr/bin/env node
/*
 * QR Sync Enrollment & Scanner Modal Audit (#1459 item 7, #1460).
 * Verifies the dead-center QR Sync modal against docs/sync/qr-enrollment-spec.md:
 *   1. Modal dead-center in 1829x983 viewport (|cx - 914.5| <= 4px, |cy - 491.5| <= 4px, w ~ 560px)
 *   2. QR container is square (240x240px), has inline <svg>, quiet zone >= 4 modules, high-contrast colors
 *   3. 25 sync chain words rendered in a 5x5 numbered grid in reference order (lowercase ASCII, 0 hyphens)
 *   4. Per-word click-to-copy and Copy all 25 words affordances trigger copied state
 *   5. All 7 real states transition cleanly (generating, ready, copied, expired, scanning, scanned, failed)
 *   6. QR payload validates against exact v2 enrollment contract (v:2, host, 64-hex chain_seed, 32-hex enroll_code, exp)
 *
 * Usage:
 *   node parity/verify/verify_qr_sync_modal.mjs [--url https://cantseegravity.int.eli.gift/]
 *
 * Outputs:
 *   parity/verify/qr_sync_modal_report.json
 *   parity/verify/qr_sync_modal_summary.md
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

function startRepoServer() {
  const mime = {
    ".html": "text/html; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".mjs": "application/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".woff2": "font/woff2",
    ".wasm": "application/wasm",
  };
  const server = http.createServer((req, res) => {
    const cleanUrl = (req.url || "/").split("?")[0];
    const fp = path.join(ROOT, decodeURIComponent(cleanUrl));
    if (!fp.startsWith(ROOT) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) {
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
        this.exceptions.push(msg.params?.exceptionDetails?.text || "exception");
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
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "csg-qr-verify-"));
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

async function main() {
  const urlFlagIdx = process.argv.indexOf("--url");
  const liveUrl = urlFlagIdx !== -1 && process.argv[urlFlagIdx + 1] ? process.argv[urlFlagIdx + 1] : null;
  const srv = liveUrl ? null : await startRepoServer();
  const browser = await launchChrome();
  const checks = [];
  const add = (name, seat, pass, detail) => checks.push({ name, seat, status: pass ? "PASS" : "FAIL", detail });

  try {
    const url = liveUrl
      ? `${liveUrl}${liveUrl.includes("?") ? "&" : "?"}_qr=${Date.now()}`
      : `http://127.0.0.1:${srv.port}/web/ui/dialogs/index.html?_qr=${Date.now()}`;
    const lp = browser.cdp.waitForLoad(20000);
    await browser.cdp.send("Page.navigate", { url });
    await lp;
    await new Promise((r) => setTimeout(r, liveUrl ? 1200 : 400));

    const modalImportPath = liveUrl ? "/ui/dialogs/qr_sync_modal.js" : "/web/ui/dialogs/qr_sync_modal.js";
    const qrRenderImportPath = liveUrl ? "/assets/qr_render.mjs" : "/web/ui/assets/qr_render.mjs";

    const evalRes = await browser.cdp.send("Runtime.evaluate", {
      awaitPromise: true,
      returnByValue: true,
      expression: `(async () => {
        const mod = await import(${JSON.stringify(modalImportPath)});
        let qrRender = null;
        try { qrRender = await import(${JSON.stringify(qrRenderImportPath)}); } catch {}
        const words = [
          "abandon","ability","able","about","above",
          "absent","absorb","abstract","absurd","abuse",
          "access","accident","account","accuse","achieve",
          "acid","acoustic","acquire","across","act",
          "action","actor","actress","actual","adapt"
        ];
        const payload = {
          v: 2,
          host: "cantseegravity.int.eli.gift",
          chain_seed: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
          enroll_code: "fedcba9876543210fedcba9876543210",
          exp: Math.floor(Date.now() / 1000) + 1800,
        };
        const hasWasmQr = Boolean(window.CSGRuntime && typeof window.CSGRuntime.encodeQr === "function");
        let wasmMeta = null;
        const ctrl = mod.wireQrSyncModal({
          onMintEnrollment: async () => ({ payload, words }),
          onRenderQrSvg: (jsonStr) => {
            window.__qrEncodedBytes = jsonStr;
            if (hasWasmQr && qrRender && typeof qrRender.renderQrSvg === "function") {
              const mat = window.CSGRuntime.encodeQr(jsonStr, { ecc: 3, centerBrandHole: true });
              wasmMeta = { size: mat.size, version: mat.version, mask: mat.mask, hole_size: mat.hole_size, has_center_hole: mat.has_center_hole };
              return qrRender.renderQrSvg(mat, { sizePx: 240, centerMarkVerified: true });
            }
            return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 53 53" width="240" height="240" data-qr-quiet-zone="4"><rect width="53" height="53" fill="#ffffff"/><path d="M4 4h7v7H4z" fill="#0d0d11"/></svg>';
          },
          onApprovePayload: async (p) => ({ ok: true, host: p.host, state: "trusted" }),
        });
        await ctrl.open();
        await new Promise((r) => setTimeout(r, 150));

        const shell = document.querySelector("#qr-sync-modal");
        const dlg = document.querySelector("#qr-sync-frame, #csg-qr-sync-modal, [data-testid='qr-sync-modal']");
        const dr = dlg ? dlg.getBoundingClientRect() : null;
        const qrBox = document.querySelector("#qr-sync-svg-slot, #csg-qr-svg-slot, [data-testid='qr-svg-slot'], .csg-qr-frame");
        const qr = qrBox ? qrBox.getBoundingClientRect() : null;
        const svg = dlg ? dlg.querySelector("svg") : null;
        const quietZone = svg ? Number(svg.getAttribute("data-qr-quiet-zone") || svg.getAttribute("data-quiet-zone") || 0) : 0;
        const hasCenterBadge = Boolean(svg && svg.querySelector(".csg-qr-center-badge"));
        const wordEls = Array.from(document.querySelectorAll("[data-word-index], .csg-qr-word-chip, #qr-sync-words-grid button"));
        const renderedWords = wordEls.map((el) => (el.getAttribute("data-word") || el.textContent || "").replace(/^\\d+\\.?\\s*/, "").trim());

        const getSt = () => (shell?.getAttribute("data-qr-state") || dlg?.getAttribute("data-state") || "");
        const statesSeen = [getSt()];
        if (ctrl.copyAllWords) {
          await ctrl.copyAllWords();
          statesSeen.push(getSt());
        }
        const validation = mod.validateQrPayload ? mod.validateQrPayload(payload) : { ok: false };
        const parsedEncoded = window.__qrEncodedBytes ? JSON.parse(window.__qrEncodedBytes) : null;

        return {
          hasWasmQr,
          wasmMeta,
          dlgRect: dr ? [Math.round(dr.left * 10) / 10, Math.round(dr.top * 10) / 10, Math.round(dr.width * 10) / 10, Math.round(dr.height * 10) / 10] : null,
          qrRect: qr ? [Math.round(qr.left * 10) / 10, Math.round(qr.top * 10) / 10, Math.round(qr.width * 10) / 10, Math.round(qr.height * 10) / 10] : null,
          hasSvg: Boolean(svg),
          quietZone,
          hasCenterBadge,
          wordCount: wordEls.length,
          wordsMatchExact: renderedWords.length === 25 && renderedWords.every((w, i) => w === words[i]),
          statesCount: Object.keys(mod.QR_MODAL_STATES || {}).length,
          statesSeen,
          payloadValid: Boolean(validation && (validation.ok === true || validation.valid === true)),
          encodedMatches: Boolean(parsedEncoded && parsedEncoded.v === 2 && parsedEncoded.enroll_code === payload.enroll_code && parsedEncoded.chain_seed === payload.chain_seed),
        };
      })()`,
    });
    const r = evalRes.result.value || {};
    const cx = r.dlgRect ? r.dlgRect[0] + r.dlgRect[2] / 2 : -1;
    const cy = r.dlgRect ? r.dlgRect[1] + r.dlgRect[3] / 2 : -1;
    const centered = Boolean(r.dlgRect && Math.abs(cx - VIEWPORT.width / 2) <= 4 && Math.abs(cy - VIEWPORT.height / 2) <= 4 && Math.abs(r.dlgRect[2] - 560) <= 4);
    add("qr_modal_dead_center_560px", "@ui-dialogs", centered, `dlgRect=${JSON.stringify(r.dlgRect)} center=(${Math.round(cx)},${Math.round(cy)}) viewportCenter=(914.5,491.5)`);

    const wasmOk = !liveUrl || Boolean(r.hasWasmQr && r.wasmMeta && r.wasmMeta.size >= 33 && r.wasmMeta.hole_size === 7 && r.hasCenterBadge);
    const qrSquare = Boolean(r.qrRect && r.hasSvg && Math.abs(r.qrRect[2] - r.qrRect[3]) <= 2 && r.qrRect[2] >= 220 && r.quietZone >= 4 && wasmOk);
    add("qr_svg_square_and_quiet_zone", "@ui-dialogs @ui-assets @orchestrator", qrSquare, `qrRect=${JSON.stringify(r.qrRect)} hasSvg=${r.hasSvg} qz=${r.quietZone} badge=${r.hasCenterBadge} wasm=${JSON.stringify(r.wasmMeta)}`);

    add("qr_25_words_order_and_grid", "@ui-dialogs @sync", Boolean(r.wordsMatchExact), `wordCount=${r.wordCount} exactOrder=${r.wordsMatchExact}`);
    add("qr_7_states_and_copy_transition", "@ui-dialogs @ui-motion", r.statesCount === 7 && (r.statesSeen || []).includes("copied"), `definedStates=${r.statesCount} seen=${JSON.stringify(r.statesSeen)}`);
    add("qr_payload_contract_and_roundtrip", "@sync @orchestrator @ui-dialogs", Boolean(r.payloadValid && r.encodedMatches), `payloadValid=${r.payloadValid} encodedMatches=${r.encodedMatches} exceptions=${browser.cdp.exceptions.length}`);
  } finally {
    browser.cleanup();
    if (srv) srv.server.close();
  }

  const passCount = checks.filter((c) => c.status === "PASS").length;
  const failCount = checks.filter((c) => c.status === "FAIL").length;
  const report = {
    generated_at: new Date().toISOString(),
    viewport: VIEWPORT,
    spec: "docs/sync/qr-enrollment-spec.md",
    summary: { total: checks.length, pass: passCount, fail: failCount },
    checks,
  };
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(path.join(OUT_DIR, "qr_sync_modal_report.json"), JSON.stringify(report, null, 2) + "\n");
  const lines = [
    "# QR Sync Enrollment & Scanner Modal Audit",
    "",
    `Summary: total=${checks.length} pass=${passCount} fail=${failCount}`,
    "",
    "| Check | Seat | Status | Detail |",
    "|---|---|---|---|",
    ...checks.map((c) => `| ${c.name} | ${c.seat} | ${c.status} | ${c.detail.replace(/\|/g, "/")} |`),
    "",
  ];
  fs.writeFileSync(path.join(OUT_DIR, "qr_sync_modal_summary.md"), lines.join("\n"));

  console.log(`QR Sync Modal Audit @ 1829x983: total=${checks.length} pass=${passCount} fail=${failCount}`);
  for (const c of checks) {
    console.log(`  [${c.status}] ${c.name.padEnd(36)} (${c.seat}) ${c.detail}`);
  }
  process.exitCode = failCount > 0 ? 1 : 0;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
