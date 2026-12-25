#!/usr/bin/env node
/*
 * CantSeeGravity Remote Path Performance Benchmark (#1183 item 7).
 * Zero npm/npx dependencies; pure Node.js standard library.
 *
 * Measures the 4 live remote-client phases on the real path:
 *  1. Live HTTPS connect breakdown (DNS, TCP, TLS, TTFB, total) to
 *     https://cantseegravity.int.eli.gift/ (strict TLS, NO -k).
 *  2. Live First Paint / FCP / DCL / Load in Headless Chrome (1829x983)
 *     against https://cantseegravity.int.eli.gift/ (strict TLS, no flags).
 *  3. Real holyWisp MCP round trip (/home/dev/.local/bin/holywisp-mcp stdio):
 *     initialize + tools/list + real tools/call (hw_status) latency.
 *  4. Real C11 sync handshake + batch push/pull + conflict resolution latency
 *     via build/csg_test_sync_bind (and csg_sync_bind timing).
 */

import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../..");
const LIVE_URL = process.env.CSG_LIVE_URL || "https://cantseegravity.int.eli.gift/";
const MCP_BIN = "/home/dev/.local/bin/holywisp-mcp";
const SYNC_TEST_BIN = path.join(ROOT, "build/csg_test_sync_bind");

function benchCurlHttps(url, runs = 3) {
  const samples = [];
  for (let i = 0; i < runs; i++) {
    const out = execFileSync(
      "curl",
      [
        "-4",
        "-sS",
        "--max-time", "5",
        "-H", "Accept-Encoding: br",
        "-w", "%{time_namelookup} %{time_connect} %{time_appconnect} %{time_starttransfer} %{time_total} %{size_download} %{http_code}",
        "-o", "/dev/null",
        url
      ],
      { encoding: "utf8" }
    ).trim();
    const [dns, tcp, tls, ttfb, total, bytes, code] = out.split(" ").map(Number);
    samples.push({
      dnsMs: Number((dns * 1000).toFixed(3)),
      tcpMs: Number(((tcp - dns) * 1000).toFixed(3)),
      tlsMs: Number(((tls - tcp) * 1000).toFixed(3)),
      serverTtfbMs: Number(((ttfb - tls) * 1000).toFixed(3)),
      ttfbMs: Number((ttfb * 1000).toFixed(3)),
      totalMs: Number((total * 1000).toFixed(3)),
      wireBytes: bytes,
      httpCode: code
    });
  }
  const med = (k) => {
    const arr = samples.map((s) => s[k]).sort((a, b) => a - b);
    return arr[Math.floor(arr.length / 2)];
  };
  return {
    url,
    runs,
    median: {
      dnsMs: med("dnsMs"),
      tcpMs: med("tcpMs"),
      tlsMs: med("tlsMs"),
      serverTtfbMs: med("serverTtfbMs"),
      ttfbMs: med("ttfbMs"),
      totalMs: med("totalMs"),
      wireBytes: med("wireBytes"),
      httpCode: med("httpCode")
    },
    samples
  };
}

async function benchLiveFirstPaint(url) {
  const chromeBin = "/usr/bin/google-chrome-stable";
  if (!fs.existsSync(chromeBin)) return { skipped: true };

  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "csg-remote-fp-"));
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

  try {
    const wsUrl = await new Promise((resolve, reject) => {
      let errBuf = "";
      const timer = setTimeout(() => reject(new Error("Chrome DevTools timeout")), 10000);
      chrome.stderr.on("data", (d) => {
        errBuf += d.toString("utf8");
        const m = errBuf.match(/DevTools listening on (ws:\/\/[^\s]+)/);
        if (m) {
          clearTimeout(timer);
          resolve(m[1]);
        }
      });
    });

    const cdpPort = Number(wsUrl.match(/:(\d+)\//)[1]);
    let pageTarget = null;
    for (let i = 0; i < 20 && !pageTarget; i++) {
      const list = await new Promise((resolve, reject) => {
        http.get(`http://127.0.0.1:${cdpPort}/json/list`, (res) => {
          let s = "";
          res.on("data", (c) => (s += c));
          res.on("end", () => resolve(JSON.parse(s)));
        }).on("error", reject);
      });
      pageTarget = list.find((p) => p.type === "page") || list[0] || null;
      if (!pageTarget) await new Promise((r) => setTimeout(r, 50));
    }

    const ws = new WebSocket(pageTarget.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      ws.addEventListener("open", resolve, { once: true });
      ws.addEventListener("error", reject, { once: true });
    });

    let msgId = 1;
    const pending = new Map();
    const events = [];
    const failedUrls = [];
    ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && pending.has(msg.id)) {
        const { resolve, reject } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      } else if (msg.method) {
        events.push(msg);
        if (msg.method === "Network.loadingFailed") {
          failedUrls.push({
            type: msg.params.type,
            errorText: msg.params.errorText
          });
        }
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
    await cdp("Network.clearBrowserCache");
    await cdp("Emulation.setDeviceMetricsOverride", {
      width: 1829,
      height: 983,
      deviceScaleFactor: 1,
      mobile: false
    });

    events.length = 0;
    await cdp("Page.navigate", { url });
    for (let i = 0; i < 120; i++) {
      if (events.some((e) => e.method === "Page.loadEventFired")) break;
      await new Promise((r) => setTimeout(r, 25));
    }
    await new Promise((r) => setTimeout(r, 100));

    const evalRes = await cdp("Runtime.evaluate", {
      returnByValue: true,
      expression: `(() => {
        const nav = performance.getEntriesByType("navigation")[0];
        const paints = {};
        for (const p of performance.getEntriesByType("paint")) {
          paints[p.name] = Number(p.startTime.toFixed(2));
        }
        const resources = performance.getEntriesByType("resource").map((r) => ({
          name: r.name.replace(/^https:\\/\\/[^/]+/, ""),
          durationMs: Number(r.duration.toFixed(2)),
          transferSize: r.transferSize
        }));
        return {
          dnsMs: nav ? Number((nav.domainLookupEnd - nav.domainLookupStart).toFixed(2)) : null,
          tcpMs: nav ? Number((nav.connectEnd - nav.connectStart).toFixed(2)) : null,
          tlsMs: nav && nav.secureConnectionStart > 0 ? Number((nav.connectEnd - nav.secureConnectionStart).toFixed(2)) : null,
          ttfbMs: nav ? Number(nav.responseStart.toFixed(2)) : null,
          responseEndMs: nav ? Number(nav.responseEnd.toFixed(2)) : null,
          domInteractiveMs: nav ? Number(nav.domInteractive.toFixed(2)) : null,
          domContentLoadedMs: nav ? Number(nav.domContentLoadedEventEnd.toFixed(2)) : null,
          loadEventMs: nav ? Number(nav.loadEventEnd.toFixed(2)) : null,
          firstPaintMs: paints["first-paint"] ?? null,
          firstContentfulPaintMs: paints["first-contentful-paint"] ?? null,
          resourceCount: resources.length,
          slowestResources: resources.sort((a, b) => b.durationMs - a.durationMs).slice(0, 5)
        };
      })()`
    });

    ws.close();
    return {
      ...evalRes.result.value,
      failedRequests: failedUrls.length,
      failedDetails: failedUrls.slice(0, 5)
    };
  } finally {
    chrome.kill("SIGKILL");
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true });
    } catch {}
  }
}

async function benchHolywispMcp() {
  if (!fs.existsSync(MCP_BIN)) {
    return { skipped: true, reason: `${MCP_BIN} not found` };
  }

  const tSpawn = performance.now();
  const proc = spawn(MCP_BIN, [], { stdio: ["pipe", "pipe", "pipe"] });
  let buf = "";
  const pending = new Map();

  proc.stdout.on("data", (chunk) => {
    buf += chunk.toString("utf8");
    for (;;) {
      const nl = buf.indexOf("\n");
      if (nl === -1) break;
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (!line) continue;
      try {
        const msg = JSON.parse(line);
        if (msg.id != null && pending.has(msg.id)) {
          const { resolve } = pending.get(msg.id);
          pending.delete(msg.id);
          resolve(msg);
        }
      } catch {}
    }
  });

  const rpc = (id, method, params = {}) =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`MCP timeout on ${method}`));
      }, 8000);
      pending.set(id, {
        resolve: (m) => {
          clearTimeout(timer);
          resolve(m);
        }
      });
      proc.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
    });

  try {
    const initRes = await rpc(1, "initialize", {
      protocolVersion: "2024-11-05",
      capabilities: {},
      clientInfo: { name: "csg-perf", version: "1.0" }
    });
    const initMs = performance.now() - tSpawn;
    proc.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");

    const tList = performance.now();
    const listRes = await rpc(2, "tools/list", {});
    const listMs = performance.now() - tList;
    const tools = (listRes.result && listRes.result.tools) || [];

    const targetTool = tools.find((t) => t.name === "hw_status" || t.name === "hw_health" || t.name === "hw_ci_latest") || tools[0];
    let callMs = null;
    let callToolName = null;
    let callOk = false;
    let callBytes = 0;

    if (targetTool) {
      callToolName = targetTool.name;
      const args = callToolName === "hw_ci_latest" ? { repo: "cantseegravity" } : {};
      const tCall = performance.now();
      const callRes = await rpc(3, "tools/call", { name: callToolName, arguments: args });
      callMs = Number((performance.now() - tCall).toFixed(3));
      callOk = !callRes.error && !(callRes.result && callRes.result.isError);
      callBytes = Buffer.byteLength(JSON.stringify(callRes), "utf8");
    }

    return {
      bin: MCP_BIN,
      serverInfo: initRes.result ? initRes.result.serverInfo : null,
      spawnAndInitMs: Number(initMs.toFixed(3)),
      toolsListMs: Number(listMs.toFixed(3)),
      toolCount: tools.length,
      toolCallName: callToolName,
      toolCallMs: callMs,
      toolCallOk: callOk,
      toolCallBytes: callBytes
    };
  } finally {
    proc.kill("SIGKILL");
  }
}

function benchSyncHandshake(runs = 5) {
  if (!fs.existsSync(SYNC_TEST_BIN)) {
    return { skipped: true, reason: `${SYNC_TEST_BIN} not built` };
  }
  const times = [];
  let lastOut = "";
  for (let i = 0; i < runs; i++) {
    const t0 = performance.now();
    lastOut = execFileSync(SYNC_TEST_BIN, [], { cwd: ROOT, encoding: "utf8" }).trim();
    times.push(Number((performance.now() - t0).toFixed(3)));
  }
  times.sort((a, b) => a - b);
  return {
    bin: "build/csg_test_sync_bind",
    runs,
    medianMs: times[Math.floor(times.length / 2)],
    minMs: times[0],
    maxMs: times[times.length - 1],
    output: lastOut.split("\n").slice(-2).join(" | ")
  };
}

async function main() {
  const loadAvg = os.loadavg().map((v) => Number(v.toFixed(2)));
  const httpsConnect = benchCurlHttps(LIVE_URL, 3);
  const httpsWasm = benchCurlHttps(new URL("/cantseegravity.wasm", LIVE_URL).toString(), 3);
  const liveFirstPaint = await benchLiveFirstPaint(LIVE_URL);
  const mcp = await benchHolywispMcp();
  const sync = benchSyncHandshake(5);

  const report = {
    timestamp: new Date().toISOString(),
    hostname: os.hostname(),
    loadAvg,
    budgets_ms: {
      httpsConnectTotal: 150,
      liveFirstPaint: 250,
      mcpToolCall: 500,
      syncHandshakeAndSuite: 50
    },
    httpsConnect,
    httpsWasm,
    liveFirstPaint,
    mcp,
    sync
  };

  console.log(JSON.stringify(report, null, 2));
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
