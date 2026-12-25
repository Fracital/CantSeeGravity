#!/usr/bin/env node
/*
 * CantSeeGravity Headless Performance & E2E Conversation Harness.
 * Zero npm/npx dependencies; pure Node.js standard library.
 *
 * Drives the full stack without a human:
 *  1. Spawns the real C11 UDP daemon (build/perf/csg_perf_daemon).
 *  2. Loads dist/web/cantseegravity.wasm and bridges CSG1 UDP datagrams over
 *     real OS loopback UDP to run a scripted 5-turn conversation via VDOM events.
 *  3. Serves dist/web/ + dist/web/assets/delivery.mjs over local HTTP and
 *     measures TTFB, brotli/gzip sizes, and inline SVG sprite duplication.
 *  4. Optionally drives headless google-chrome-stable via CDP to capture real
 *     First Byte, First Paint, First Contentful Paint, and byte-1 greeting check.
 */

import { spawn, execFileSync } from "node:child_process";
import dgram from "node:dgram";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";

import { createWasiImports, decodePatchStream } from "../../web/csg_runtime.js";
import { getAssetManifest, serveAsset } from "../../dist/web/assets/delivery.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "../..");
const DIST_WEB = path.join(ROOT, "dist/web");
const DAEMON_BIN = path.join(ROOT, "build/perf/csg_perf_daemon");
const WASM_PATH = path.join(DIST_WEB, "cantseegravity.wasm");

const SKIP_CHROME = process.argv.includes("--no-chrome");

function mimeFor(filePath) {
  if (filePath.endsWith(".html")) return "text/html; charset=utf-8";
  if (filePath.endsWith(".css")) return "text/css; charset=utf-8";
  if (filePath.endsWith(".js") || filePath.endsWith(".mjs")) return "application/javascript; charset=utf-8";
  if (filePath.endsWith(".wasm")) return "application/wasm";
  if (filePath.endsWith(".svg")) return "image/svg+xml; charset=utf-8";
  if (filePath.endsWith(".json")) return "application/json; charset=utf-8";
  return "application/octet-stream";
}

function startStaticServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      if (serveAsset(req, res)) return;
      const urlPath = (req.url || "/").split("?")[0];
      const rel = urlPath === "/" ? "index.html" : urlPath.replace(/^\/+/, "");
      const full = path.join(DIST_WEB, rel);
      if (!full.startsWith(DIST_WEB) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
        res.writeHead(404);
        res.end("not found");
        return;
      }
      const raw = fs.readFileSync(full);
      const ae = String(req.headers["accept-encoding"] || "");
      let body = raw;
      const headers = {
        "Content-Type": mimeFor(full),
        "Cache-Control": "no-cache"
      };
      if (ae.includes("br") && raw.length >= 1024 && !full.endsWith(".woff2")) {
        const brSidecar = `${full}.br`;
        body = fs.existsSync(brSidecar)
          ? fs.readFileSync(brSidecar)
          : zlib.brotliCompressSync(raw, {
              params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 }
            });
        headers["Content-Encoding"] = "br";
      } else if (ae.includes("gzip") && raw.length >= 1024 && !full.endsWith(".woff2")) {
        const gzSidecar = `${full}.gz`;
        body = fs.existsSync(gzSidecar)
          ? fs.readFileSync(gzSidecar)
          : zlib.gzipSync(raw, { level: 6 });
        headers["Content-Encoding"] = "gzip";
      }
      headers["Content-Length"] = String(body.length);
      res.writeHead(200, headers);
      res.end(body);
    });
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({ server, port: addr.port, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

function httpFetch(url, acceptEncoding = "br") {
  return new Promise((resolve, reject) => {
    const t0 = performance.now();
    let ttfb = 0;
    const req = http.get(url, { headers: { "Accept-Encoding": acceptEncoding } }, (res) => {
      const chunks = [];
      res.on("data", (c) => {
        if (!ttfb) ttfb = performance.now() - t0;
        chunks.push(c);
      });
      res.on("end", () => {
        const totalMs = performance.now() - t0;
        const wireBuf = Buffer.concat(chunks);
        const enc = res.headers["content-encoding"] || "identity";
        let rawLen = wireBuf.length;
        if (enc === "br") rawLen = zlib.brotliDecompressSync(wireBuf).length;
        else if (enc === "gzip") rawLen = zlib.gunzipSync(wireBuf).length;
        resolve({
          status: res.statusCode,
          encoding: enc,
          ttfbMs: Number(ttfb.toFixed(3)),
          totalMs: Number(totalMs.toFixed(3)),
          wireBytes: wireBuf.length,
          rawBytes: rawLen
        });
      });
    });
    req.on("error", reject);
  });
}

async function benchAssets(baseUrl) {
  const manifest = getAssetManifest();
  const fp = manifest.assets.find((a) => a.assetClass === "css-bundle-first-paint");
  const jb = manifest.assets.find((a) => a.path === "css/jetbox.css");

  const targets = [
    { name: "index.html", path: "/" },
    { name: "shell_append.css", path: "/shell_append.css" },
    { name: fp ? path.basename(fp.hashedUrl) : "first-paint.css", path: fp ? fp.hashedUrl : "/assets/css/first-paint.css" },
    { name: jb ? path.basename(jb.hashedUrl) : "jetbox.css", path: jb ? jb.hashedUrl : "/assets/css/jetbox.css" },
    { name: "cantseegravity.wasm", path: "/cantseegravity.wasm" }
  ];

  const results = {};
  for (const t of targets) {
    const br = await httpFetch(`${baseUrl}${t.path}`, "br");
    const gz = await httpFetch(`${baseUrl}${t.path}`, "gzip");
    results[t.name] = {
      url: t.path,
      rawBytes: br.rawBytes,
      brBytes: br.wireBytes,
      brTtfbMs: br.ttfbMs,
      brTotalMs: br.totalMs,
      gzBytes: gz.wireBytes,
      gzTtfbMs: gz.ttfbMs,
      gzTotalMs: gz.totalMs
    };
  }

  /* Analyze inline SVG sprite in dist/web/index.html */
  const html = fs.readFileSync(path.join(DIST_WEB, "index.html"), "utf8");
  const svgMatch = html.match(/<svg[^>]*csg-svg-sprite[\s\S]*?<\/svg>/);
  const spriteMarkup = svgMatch ? svgMatch[0] : "";
  const symbols = [...spriteMarkup.matchAll(/<symbol\b[^>]*>([\s\S]*?)<\/symbol>/g)];
  const uniquePaths = new Set(symbols.map((m) => m[1].trim()));

  return {
    requests: results,
    firstPaintCriticalBrBytes:
      results["index.html"].brBytes +
      results["shell_append.css"].brBytes +
      results[targets[2].name].brBytes,
    inlineSprite: {
      rawBytes: Buffer.byteLength(spriteMarkup, "utf8"),
      brBytes: zlib.brotliCompressSync(Buffer.from(spriteMarkup, "utf8")).length,
      totalSymbols: symbols.length,
      uniqueSymbols: uniquePaths.size,
      duplicateSymbols: symbols.length - uniquePaths.size
    }
  };
}

async function benchWasm(wasmFilePath) {
  const t0 = performance.now();
  const bytes = fs.readFileSync(wasmFilePath);
  const readMs = performance.now() - t0;

  const t1 = performance.now();
  const mod = await WebAssembly.compile(bytes);
  const compileMs = performance.now() - t1;

  const t2 = performance.now();
  const instance = await WebAssembly.instantiate(mod, createWasiImports());
  const instantiateMs = performance.now() - t2;

  const t3 = performance.now();
  if (typeof instance.exports._initialize === "function") instance.exports._initialize();
  const reactorInitMs = performance.now() - t3;

  const ex = instance.exports;
  const t4 = performance.now();
  const patchLen = ex.csg_wasm_init(1829, 983);
  const vdomMountMs = performance.now() - t4;

  const t5 = performance.now();
  const ptr = ex.csg_wasm_patch_ptr();
  const ops = decodePatchStream(new Uint8Array(ex.memory.buffer, ptr, patchLen));
  const decodeMs = performance.now() - t5;

  return {
    instance,
    metrics: {
      wasmBytes: bytes.byteLength,
      readMs: Number(readMs.toFixed(3)),
      compileMs: Number(compileMs.toFixed(3)),
      instantiateMs: Number(instantiateMs.toFixed(3)),
      reactorInitMs: Number(reactorInitMs.toFixed(3)),
      vdomMountMs: Number(vdomMountMs.toFixed(3)),
      decodePatchMs: Number(decodeMs.toFixed(3)),
      totalWasmReadyMs: Number((readMs + compileMs + instantiateMs + reactorInitMs + vdomMountMs + decodeMs).toFixed(3)),
      initPatchBytes: patchLen,
      initOps: ops.length,
      domNodes: ex.csg_wasm_dom_node_count(),
      allocs: ex.csg_wasm_alloc_count()
    }
  };
}

async function runHeadlessConversation(instance) {
  if (!fs.existsSync(DAEMON_BIN)) {
    throw new Error(`Missing daemon binary at ${DAEMON_BIN}`);
  }
  const ex = instance.exports;
  const mem = ex.memory;
  const enc = new TextEncoder();

  const tSpawn = performance.now();
  const daemon = spawn(DAEMON_BIN, ["0"], { stdio: ["ignore", "pipe", "pipe"] });
  let daemonPort = 0;
  let daemonStartRssKib = 0;
  let daemonDoneLine = "";

  await new Promise((resolve, reject) => {
    let buf = "";
    const onData = (chunk) => {
      buf += chunk.toString("utf8");
      const nl = buf.indexOf("\n");
      if (nl !== -1) {
        const line = buf.slice(0, nl).trim();
        const m = line.match(/READY port=(\d+) rss_kib=(-?\d+)/);
        if (m) {
          daemonPort = Number(m[1]);
          daemonStartRssKib = Number(m[2]);
          daemon.stdout.off("data", onData);
          resolve();
        } else {
          reject(new Error(`Unexpected daemon line: ${line}`));
        }
      }
    };
    daemon.stdout.on("data", onData);
    daemon.once("error", reject);
    daemon.once("exit", (code) => {
      if (!daemonPort) reject(new Error(`Daemon exited early with code ${code}`));
    });
  });
  const daemonReadyMs = performance.now() - tSpawn;

  daemon.stdout.on("data", (chunk) => {
    const s = chunk.toString("utf8").trim();
    if (s.includes("DONE")) daemonDoneLine = s;
  });

  const udp = dgram.createSocket("udp4");
  const rxQueue = [];
  let rxWaiter = null;

  udp.on("message", (msg) => {
    rxQueue.push(new Uint8Array(msg));
    if (rxWaiter) {
      const w = rxWaiter;
      rxWaiter = null;
      w();
    }
  });

  await new Promise((resolve) => udp.bind(0, "127.0.0.1", resolve));

  let simNowMs = 10;
  const flushTx = () => {
    let count = 0;
    for (;;) {
      const len = ex.csg_wasm_net_tx_poll();
      if (!len) break;
      const ptr = ex.csg_wasm_scratch_ptr();
      const pkt = Buffer.from(new Uint8Array(mem.buffer, ptr, len));
      udp.send(pkt, daemonPort, "127.0.0.1");
      count++;
    }
    return count;
  };

  const pumpRx = () => {
    let count = 0;
    while (rxQueue.length > 0) {
      const pkt = rxQueue.shift();
      const ptr = ex.csg_wasm_scratch_ptr();
      new Uint8Array(mem.buffer, ptr, pkt.byteLength).set(pkt);
      ex.csg_wasm_net_rx(pkt.byteLength);
      count++;
    }
    if (count > 0) {
      simNowMs += 1;
      ex.csg_wasm_tick(simNowMs, 0.001);
      flushTx();
    }
    return count;
  };

  const waitRx = (timeoutMs = 1000) =>
    new Promise((resolve, reject) => {
      if (rxQueue.length > 0) return resolve();
      const timer = setTimeout(() => {
        rxWaiter = null;
        reject(new Error("Timed out waiting for UDP reply from daemon"));
      }, timeoutMs);
      rxWaiter = () => {
        clearTimeout(timer);
        resolve();
      };
    });

  /* 1. CSG1 Handshake: HELLO -> HELLO_ACK */
  const tHs = performance.now();
  ex.csg_wasm_net_connect(1);
  const helloPkts = flushTx();
  await waitRx();
  pumpRx();
  const handshakeMs = performance.now() - tHs;

  /* 2. Scripted 5-turn conversation via real VDOM input + submit events */
  const prompts = [
    "Summarize startup phases for CantSeeGravity",
    "Check VDOM zero-alloc invariant under rapid edits",
    "Inspect snow vertex buffer bounds at context=1.0",
    "Verify CSG1 reliable-ordered UDP round-trip",
    "Confirm headless driving without browser or human"
  ];

  const turns = [];
  for (let i = 0; i < prompts.length; i++) {
    const prompt = prompts[i];
    const tTurn = performance.now();

    /* Dispatch EV_INPUT (2) to NODE_INPUT_PROMPT (26) */
    const pBytes = enc.encode(prompt);
    const scratchPtr = ex.csg_wasm_scratch_ptr();
    new Uint8Array(mem.buffer, scratchPtr, pBytes.byteLength).set(pBytes);
    const inputPatch = ex.csg_wasm_dispatch_event(26, 2, pBytes.byteLength);

    /* Dispatch EV_CLICK (1) to NODE_BTN_SEND (27) -> triggers csg_transport_send() */
    const submitPatch = ex.csg_wasm_dispatch_event(27, 1, 0);
    const txPkts = flushTx();

    /* Wait for daemon reliable-ordered DATA reply (skip pure ACK if arrived first) */
    let gotData = false;
    let replyBytes = 0;
    for (let attempt = 0; attempt < 6 && !gotData; attempt++) {
      await waitRx();
      for (const pkt of rxQueue) {
        if (pkt.length >= 28 && pkt[5] === 0x03) {
          gotData = true;
          replyBytes = pkt.length - 28;
        }
      }
      pumpRx();
    }
    const turnMs = performance.now() - tTurn;
    turns.push({
      turn: i + 1,
      promptBytes: pBytes.byteLength,
      inputPatchBytes: inputPatch,
      submitPatchBytes: submitPatch,
      txPkts,
      replyBytes,
      rttMs: Number(turnMs.toFixed(3))
    });
  }

  /* 3. Graceful quit */
  const qBytes = enc.encode("__QUIT__");
  new Uint8Array(mem.buffer, ex.csg_wasm_scratch_ptr(), qBytes.byteLength).set(qBytes);
  ex.csg_wasm_dispatch_event(26, 2, qBytes.byteLength);
  ex.csg_wasm_dispatch_event(27, 1, 0);
  flushTx();

  await new Promise((resolve) => {
    const timer = setTimeout(() => {
      daemon.kill("SIGTERM");
      resolve();
    }, 500);
    daemon.once("exit", () => {
      clearTimeout(timer);
      resolve();
    });
  });
  udp.close();

  const avgTurnMs = turns.reduce((s, t) => s + t.rttMs, 0) / turns.length;
  return {
    daemonPort,
    daemonReadyMs: Number(daemonReadyMs.toFixed(3)),
    daemonStartRssKib,
    daemonDoneLine,
    handshakeMs: Number(handshakeMs.toFixed(3)),
    helloPkts,
    turns,
    avgTurnRttMs: Number(avgTurnMs.toFixed(3)),
    wasmAllocsAfterConversation: ex.csg_wasm_alloc_count()
  };
}

async function benchHeadlessChrome(baseUrl) {
  const chromeBin = "/usr/bin/google-chrome-stable";
  if (!fs.existsSync(chromeBin)) {
    return { skipped: true, reason: "google-chrome-stable not found" };
  }

  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "csg-perf-chrome-"));
  const chrome = spawn(
    chromeBin,
    [
      "--headless=new",
      "--no-sandbox",
      "--disable-gpu",
      "--disable-dev-shm-usage",
      "--remote-debugging-port=0",
      `--user-data-dir=${userDataDir}`,
      "about:blank"
    ],
    { stdio: ["ignore", "pipe", "pipe"] }
  );

  let wsUrl = "";
  try {
    await new Promise((resolve, reject) => {
      let errBuf = "";
      const timer = setTimeout(() => reject(new Error("Chrome DevTools startup timeout")), 10000);
      chrome.stderr.on("data", (d) => {
        errBuf += d.toString("utf8");
        const m = errBuf.match(/DevTools listening on (ws:\/\/[^\s]+)/);
        if (m) {
          wsUrl = m[1];
          clearTimeout(timer);
          resolve();
        }
      });
      chrome.once("exit", (code) => {
        clearTimeout(timer);
        if (!wsUrl) reject(new Error(`Chrome exited ${code}: ${errBuf.slice(0, 300)}`));
      });
    });

    const portMatch = wsUrl.match(/:(\d+)\//);
    const cdpPort = Number(portMatch[1]);
    let pageTarget = null;
    for (let attempt = 0; attempt < 20 && !pageTarget; attempt++) {
      const pagesJson = await new Promise((resolve, reject) => {
        http.get(`http://127.0.0.1:${cdpPort}/json/list`, (res) => {
          let s = "";
          res.on("data", (c) => (s += c));
          res.on("end", () => resolve(JSON.parse(s)));
        }).on("error", reject);
      });
      pageTarget = pagesJson.find((p) => p.type === "page") || pagesJson[0] || null;
      if (!pageTarget) await new Promise((r) => setTimeout(r, 50));
    }
    if (!pageTarget) throw new Error("No Chrome page target found");

    /* Use Node 24 native WebSocket to speak CDP */
    const ws = new WebSocket(pageTarget.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      ws.addEventListener("open", resolve, { once: true });
      ws.addEventListener("error", reject, { once: true });
    });

    let msgId = 1;
    const pending = new Map();
    const events = [];
    ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && pending.has(msg.id)) {
        const { resolve, reject } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      } else if (msg.method) {
        events.push(msg);
      }
    });

    const cdp = (method, params = {}) =>
      new Promise((resolve, reject) => {
        const id = msgId++;
        pending.set(id, { resolve, reject });
        ws.send(JSON.stringify({ id, method, params }));
      });

    await cdp("Page.enable");
    await cdp("Runtime.enable");
    await cdp("Network.enable");
    await cdp("Emulation.setDeviceMetricsOverride", {
      width: 1829,
      height: 983,
      deviceScaleFactor: 1,
      mobile: false
    });

    async function measureLoad(disableJs) {
      await cdp("Emulation.setScriptExecutionDisabled", { value: disableJs });
      await cdp("Network.clearBrowserCache");
      events.length = 0;
      await cdp("Page.navigate", { url: `${baseUrl}/` });
      for (let i = 0; i < 60; i++) {
        if (events.some((e) => e.method === "Page.loadEventFired")) break;
        await new Promise((r) => setTimeout(r, 25));
      }
      /* Allow paint entry to flush */
      await new Promise((r) => setTimeout(r, 80));
      if (disableJs) {
        await cdp("Emulation.setScriptExecutionDisabled", { value: false });
      }

      const evalRes = await cdp("Runtime.evaluate", {
        returnByValue: true,
        expression: `(() => {
          const nav = performance.getEntriesByType("navigation")[0];
          const paints = {};
          for (const p of performance.getEntriesByType("paint")) {
            paints[p.name] = Number(p.startTime.toFixed(3));
          }
          const bodyText = (document.body && document.body.innerText) || "";
          const spinner = document.querySelector(".spinner, .loading-spinner, [data-loading='true'], [aria-busy='true']");
          const prompt = document.getElementById("csg-shell-prompt");
          return {
            responseStartMs: nav ? Number(nav.responseStart.toFixed(3)) : null,
            responseEndMs: nav ? Number(nav.responseEnd.toFixed(3)) : null,
            domInteractiveMs: nav ? Number(nav.domInteractive.toFixed(3)) : null,
            domContentLoadedMs: nav ? Number(nav.domContentLoadedEventEnd.toFixed(3)) : null,
            loadEventMs: nav ? Number(nav.loadEventEnd.toFixed(3)) : null,
            firstPaintMs: paints["first-paint"] ?? null,
            firstContentfulPaintMs: paints["first-contentful-paint"] ?? null,
            hasGreetingText: bodyText.includes("Welcome back") || bodyText.includes("Good ") || bodyText.includes("Antigravity") || bodyText.includes("Ask anything"),
            hasSpinner: Boolean(spinner),
            hasPromptInput: Boolean(prompt),
            shellHydrated: document.body ? document.body.dataset.csgShellHydrated === "true" : false,
            domNodeCount: document.getElementsByTagName("*").length
          };
        })()`
      });
      return evalRes.result.value;
    }

    const withJs = await measureLoad(false);
    const noJs = await measureLoad(true);
    ws.close();
    return { withJs, noJs };
  } finally {
    chrome.kill("SIGKILL");
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true });
    } catch {}
  }
}

async function main() {
  const loadAvg = os.loadavg().map((v) => Number(v.toFixed(2)));
  const { server, port, baseUrl } = await startStaticServer();
  try {
    const assets = await benchAssets(baseUrl);
    const wasm = await benchWasm(WASM_PATH);
    const conversation = await runHeadlessConversation(wasm.instance);
    const browser = SKIP_CHROME ? { skipped: true } : await benchHeadlessChrome(baseUrl);

    /* Map to Antigravity main.js:20696-20700 startup phase names */
    const phases = {
      phaseElectronToLsMs: 0,
      phaseLsProcessToInitMs: conversation.daemonReadyMs,
      phaseLsInitMs: conversation.handshakeMs,
      phaseLsServingToIndexMs: assets.requests["index.html"].brTtfbMs,
      phaseIndexToHtmlMs: browser.withJs ? browser.withJs.responseEndMs : assets.requests["index.html"].brTotalMs,
      phaseHtmlToDomReadyMs: browser.withJs ? Number((browser.withJs.domContentLoadedMs - browser.withJs.responseEndMs).toFixed(3)) : null,
      phaseDomReadyToInputMs: browser.withJs ? Number((browser.withJs.firstContentfulPaintMs - browser.withJs.domContentLoadedMs).toFixed(3)) : null,
      iframeLocalTtirMs: browser.withJs ? browser.withJs.firstContentfulPaintMs : null,
      endToEndTtirMs: browser.withJs
        ? Number((conversation.daemonReadyMs + browser.withJs.firstContentfulPaintMs).toFixed(3))
        : null
    };

    const report = {
      timestamp: new Date().toISOString(),
      hostname: os.hostname(),
      loadAvg,
      httpPort: port,
      phases,
      assets,
      wasm: wasm.metrics,
      conversation,
      browser
    };

    console.log(JSON.stringify(report, null, 2));
  } finally {
    if (typeof server.closeAllConnections === "function") server.closeAllConnections();
    server.close();
  }
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
