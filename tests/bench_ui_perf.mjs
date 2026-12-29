#!/usr/bin/env node
/*
 * Headless Chrome CDP UI runtime and frame performance benchmark.
 * Measures desktop (1440x900) and mobile (390x844) load timings, Long Tasks,
 * and CDP Performance.getMetrics across a realistic stress scenario:
 *   - inject 50 chat turns
 *   - scroll top-to-bottom and back
 *   - type 40 characters into the composer
 *   - open and close the Settings dialog
 * Asserts zero console errors and zero uncaught exceptions.
 * Zero npm dependencies.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

const args = process.argv.slice(2);
const useDistFlag = args.includes("--dist");
const distIdx = args.indexOf("--dist-dir");
const DIST_ROOT = distIdx >= 0 && args[distIdx + 1]
  ? path.resolve(args[distIdx + 1])
  : path.resolve("dist/web");
const SHELL_ROOT = path.resolve("web/ui/shell");
const UI_ROOT = path.resolve("web/ui");
const PREFER_DIST = useDistFlag || fs.existsSync(path.join(DIST_ROOT, "shell_hydrate.js"));

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".wasm": "application/wasm",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
};

function resolveStaticFile(urlPath) {
  const clean = (urlPath || "/").split("?")[0];
  if (clean.startsWith("/api/")) return null;
  const rel = clean === "/" ? "index.html" : clean.replace(/^\/+/, "");

  const candidates = PREFER_DIST
    ? [
        path.join(DIST_ROOT, rel),
        rel.startsWith("ui/") ? path.join(UI_ROOT, rel.slice(3)) : null,
        path.join(SHELL_ROOT, rel),
      ]
    : [
        rel.startsWith("ui/") ? path.join(UI_ROOT, rel.slice(3)) : null,
        path.join(SHELL_ROOT, rel),
        path.join(DIST_ROOT, rel),
      ];

  for (const c of candidates) {
    if (!c) continue;
    if (fs.existsSync(c)) {
      const st = fs.statSync(c);
      if (st.isDirectory()) {
        const idx = path.join(c, "index.html");
        if (fs.existsSync(idx)) return idx;
      } else if (st.isFile()) {
        return c;
      }
    }
  }
  return null;
}

function startStaticServer() {
  const server = http.createServer((req, res) => {
    const clean = (req.url || "/").split("?")[0];
    if (clean === "/api/ssr/session") {
      res.writeHead(401, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ ok: false, authenticated: false }));
      return;
    }
    if (clean === "/api/firejail/jails") {
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ jails: [] }));
      return;
    }
    if (clean.startsWith("/api/")) {
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ ok: true, items: [], hosts: [], envs: [], pinned: [], conversations: [], projects: [] }));
      return;
    }
    const full = resolveStaticFile(clean);
    if (!full) {
      res.writeHead(404);
      res.end("not found");
      return;
    }
    const ext = path.extname(full);
    res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
    fs.createReadStream(full).pipe(res);
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      resolve({ server, port: server.address().port });
    });
  });
}

function findChromeBinary() {
  const candidates = [
    process.env.CHROME_BIN,
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/usr/bin/google-chrome",
    "/usr/bin/brave-browser",
  ].filter(Boolean);
  return candidates.find((p) => fs.existsSync(p)) || null;
}

function metricsMap(metricsList) {
  const out = {};
  for (const m of metricsList || []) {
    out[m.name] = m.value;
  }
  return out;
}

function pickMetrics(map) {
  return {
    LayoutCount: Math.round(map.LayoutCount || 0),
    RecalcStyleCount: Math.round(map.RecalcStyleCount || 0),
    ScriptDurationMs: Number(((map.ScriptDuration || 0) * 1000).toFixed(2)),
    LayoutDurationMs: Number(((map.LayoutDuration || 0) * 1000).toFixed(2)),
    JSHeapUsedMB: Number(((map.JSHeapUsedSize || 0) / (1024 * 1024)).toFixed(2)),
  };
}

function diffMetrics(before, after) {
  return {
    LayoutCount: after.LayoutCount - before.LayoutCount,
    RecalcStyleCount: after.RecalcStyleCount - before.RecalcStyleCount,
    ScriptDurationMs: Number((after.ScriptDurationMs - before.ScriptDurationMs).toFixed(2)),
    LayoutDurationMs: Number((after.LayoutDurationMs - before.LayoutDurationMs).toFixed(2)),
    JSHeapUsedDeltaMB: Number((after.JSHeapUsedMB - before.JSHeapUsedMB).toFixed(2)),
  };
}

async function createCdpSession(dbgPort) {
  let wsUrl = null;
  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, 150));
    try {
      const list = await (await fetch(`http://127.0.0.1:${dbgPort}/json`)).json();
      const page = list.find((t) => t.type === "page");
      if (page?.webSocketDebuggerUrl) {
        wsUrl = page.webSocketDebuggerUrl;
        break;
      }
    } catch (_) {}
  }
  assert.ok(wsUrl, "CDP websocket unavailable");

  const ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });

  let nextId = 1;
  const waiters = new Map();
  const consoleErrors = [];
  const uncaughtExceptions = [];
  const loadWaiters = [];

  ws.addEventListener("message", (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.method === "Runtime.exceptionThrown") {
      const desc =
        msg.params?.exceptionDetails?.exception?.description ||
        msg.params?.exceptionDetails?.text ||
        "exception";
      uncaughtExceptions.push(desc);
    } else if (msg.method === "Runtime.consoleAPICalled" && msg.params?.type === "error") {
      const text = (msg.params.args || [])
        .map((a) => (a.value !== undefined ? String(a.value) : (a.description || a.type || "")))
        .join(" ");
      consoleErrors.push(text || "console.error");
    } else if (msg.method === "Page.loadEventFired") {
      while (loadWaiters.length) loadWaiters.shift()();
    }
    if (msg.id && waiters.has(msg.id)) {
      const { resolve, reject } = waiters.get(msg.id);
      waiters.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message));
      else resolve(msg.result);
    }
  });

  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = nextId++;
      waiters.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });

  const waitForLoad = (timeoutMs = 15000) =>
    new Promise((resolve) => {
      const timer = setTimeout(resolve, timeoutMs);
      loadWaiters.push(() => {
        clearTimeout(timer);
        resolve();
      });
    });

  const evalJs = async (expression) => {
    const res = await send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      const desc = res.exceptionDetails.exception?.description || res.exceptionDetails.text || "eval error";
      throw new Error(desc);
    }
    return res.result?.value;
  };

  return { ws, send, waitForLoad, evalJs, consoleErrors, uncaughtExceptions };
}

async function runProfile(cdp, baseUrl, profile) {
  cdp.consoleErrors.length = 0;
  cdp.uncaughtExceptions.length = 0;

  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: profile.width,
    height: profile.height,
    deviceScaleFactor: profile.dpr,
    mobile: profile.mobile,
  });
  await cdp.send("Emulation.setTouchEmulationEnabled", {
    enabled: profile.mobile,
  });

  await cdp.send("Page.addScriptToEvaluateOnNewDocument", {
    source: `
      window.__csgLongTasks = [];
      try {
        if (typeof PerformanceObserver === "function") {
          const po = new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) {
              window.__csgLongTasks.push({
                name: entry.name,
                duration: entry.duration,
                startTime: entry.startTime,
              });
            }
          });
          po.observe({ type: "longtask", buffered: true });
        }
      } catch (_) {}
    `,
  });

  const navStartWall = Date.now();
  const loadDone = cdp.waitForLoad(15000);
  await cdp.send("Page.navigate", { url: `${baseUrl}/` });
  await loadDone;
  await cdp.evalJs(`new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 400))))`);
  const bootWallMs = Date.now() - navStartWall;

  const navTimings = await cdp.evalJs(`(() => {
    const n = performance.getEntriesByType("navigation")[0];
    if (!n) return { dclMs: 0, loadMs: 0 };
    return {
      dclMs: Number((n.domContentLoadedEventEnd - n.startTime).toFixed(2)),
      loadMs: Number((n.loadEventEnd - n.startTime).toFixed(2)),
    };
  })()`);

  const baseMetrics = pickMetrics(metricsMap((await cdp.send("Performance.getMetrics")).metrics));

  const stressResult = await cdp.evalJs(`(async () => {
    const nextFrames = (n = 2) => new Promise((resolve) => {
      let left = n;
      const step = () => {
        if (--left <= 0) resolve();
        else requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });

    const t0 = performance.now();
    const homeScroll = document.getElementById("home-scroll");
    const chatSlot = document.getElementById("csg-slot-chat");
    if (homeScroll) homeScroll.classList.add("hidden");
    let turnsInjected = 0;
    if (chatSlot) {
      chatSlot.classList.remove("hidden");
      chatSlot.style.overflowY = "auto";
      document.body.dataset.csgDestination = "Conversation";
      let thread = chatSlot.querySelector(".csg-live-chat-thread");
      if (!thread) {
        thread = document.createElement("div");
        thread.className = "csg-live-chat-thread";
        chatSlot.appendChild(thread);
      }
      const frag = document.createDocumentFragment();
      for (let i = 0; i < 50; i++) {
        const isUser = i % 2 === 0;
        const el = document.createElement("div");
        el.className = isUser ? "csg-msg csg-msg-user" : "csg-msg csg-msg-assistant";
        el.setAttribute("data-turn-seq", String(i));
        el.textContent = isUser
          ? "User turn #" + (i + 1) + ": Check runtime layout and frame budgets across sidebar and chat scroll paths."
          : "Assistant turn #" + (i + 1) + ": Measured style recalc, layout count, and long task duration with containment enabled across off-screen rows and batched scroll reads.";
        frag.appendChild(el);
        turnsInjected++;
      }
      thread.appendChild(frag);
      await nextFrames(3);

      const maxScroll = Math.max(0, chatSlot.scrollHeight - chatSlot.clientHeight);
      const steps = 10;
      for (let s = 0; s <= steps; s++) {
        chatSlot.scrollTop = Math.round((maxScroll * s) / steps);
        await nextFrames(1);
      }
      for (let s = steps; s >= 0; s--) {
        chatSlot.scrollTop = Math.round((maxScroll * s) / steps);
        await nextFrames(1);
      }
    }

    const promptEl = document.getElementById("csg-shell-prompt");
    let charsTyped = 0;
    if (promptEl) {
      promptEl.focus();
      const sample = "Benchmarking composer typing perf 123456";
      for (let i = 0; i < sample.length; i++) {
        const ch = sample[i];
        if (promptEl.tagName === "TEXTAREA" || promptEl.tagName === "INPUT") {
          promptEl.value = (promptEl.value || "") + ch;
        } else {
          promptEl.textContent = (promptEl.textContent || "") + ch;
        }
        promptEl.dispatchEvent(new Event("input", { bubbles: true }));
        charsTyped++;
        if (i % 4 === 3) await nextFrames(1);
      }
      await nextFrames(2);
    }

    const settingsBtn = document.getElementById("settings-button");
    let settingsOpened = false;
    let settingsClosed = false;
    if (settingsBtn) {
      settingsBtn.click();
      await nextFrames(3);
      await new Promise((r) => setTimeout(r, 150));
      const dlg = document.getElementById("csg-settings-dialog");
      settingsOpened = Boolean(dlg && !dlg.classList.contains("hidden") && dlg.style.display !== "none");
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      const closeBtn = dlg?.querySelector('[data-testid="settings-close"], button[aria-label*="Close" i]');
      if (closeBtn && !dlg.classList.contains("hidden") && dlg.style.display !== "none") {
        closeBtn.click();
      }
      await nextFrames(2);
      const afterDlg = document.getElementById("csg-settings-dialog");
      settingsClosed = !afterDlg || afterDlg.classList.contains("hidden") || afterDlg.style.display === "none";
    }

    const longTasks = Array.isArray(window.__csgLongTasks) ? window.__csgLongTasks : [];
    const maxLongTaskMs = longTasks.reduce((m, t) => Math.max(m, t.duration || 0), 0);
    return {
      stressMs: Number((performance.now() - t0).toFixed(2)),
      turnsInjected,
      charsTyped,
      settingsOpened,
      settingsClosed,
      longTaskCount: longTasks.length,
      maxLongTaskMs: Number(maxLongTaskMs.toFixed(2)),
    };
  })()`);

  const afterMetrics = pickMetrics(metricsMap((await cdp.send("Performance.getMetrics")).metrics));
  const deltaMetrics = diffMetrics(baseMetrics, afterMetrics);

  return {
    profile: profile.name,
    viewport: `${profile.width}x${profile.height}`,
    dclMs: navTimings.dclMs,
    loadMs: navTimings.loadMs,
    bootWallMs,
    stressMs: stressResult.stressMs,
    longTaskCount: stressResult.longTaskCount,
    maxLongTaskMs: stressResult.maxLongTaskMs,
    turnsInjected: stressResult.turnsInjected,
    charsTyped: stressResult.charsTyped,
    settingsOpened: stressResult.settingsOpened,
    settingsClosed: stressResult.settingsClosed,
    baseline: baseMetrics,
    after: afterMetrics,
    delta: deltaMetrics,
    consoleErrors: [...cdp.consoleErrors],
    uncaughtExceptions: [...cdp.uncaughtExceptions],
  };
}

function formatTable(results) {
  const cols = [
    ["Profile", (r) => r.profile],
    ["Viewport", (r) => r.viewport],
    ["DCL(ms)", (r) => String(r.dclMs)],
    ["Load(ms)", (r) => String(r.loadMs)],
    ["Boot(ms)", (r) => String(r.bootWallMs)],
    ["Stress(ms)", (r) => String(r.stressMs)],
    ["LongTasks", (r) => `${r.longTaskCount} (max ${r.maxLongTaskMs}ms)`],
    ["Layouts(+d)", (r) => `${r.after.LayoutCount} (+${r.delta.LayoutCount})`],
    ["Recalcs(+d)", (r) => `${r.after.RecalcStyleCount} (+${r.delta.RecalcStyleCount})`],
    ["ScriptMs(+d)", (r) => `${r.after.ScriptDurationMs} (+${r.delta.ScriptDurationMs})`],
    ["LayoutMs(+d)", (r) => `${r.after.LayoutDurationMs} (+${r.delta.LayoutDurationMs})`],
    ["HeapMB", (r) => String(r.after.JSHeapUsedMB)],
  ];
  const widths = cols.map(([h, fn]) => Math.max(h.length, ...results.map((r) => fn(r).length)));
  const sep = "+" + widths.map((w) => "-".repeat(w + 2)).join("+") + "+";
  const fmtRow = (vals) => "| " + vals.map((v, i) => v.padEnd(widths[i])).join(" | ") + " |";
  const lines = [
    sep,
    fmtRow(cols.map(([h]) => h)),
    sep,
    ...results.map((r) => fmtRow(cols.map(([, fn]) => fn(r)))),
    sep,
  ];
  return lines.join("\n");
}

const chromeBin = findChromeBinary();
assert.ok(chromeBin, "headless Chrome binary required");

const { server, port } = await startStaticServer();
const baseUrl = `http://127.0.0.1:${port}`;
const dbgPort = 19200 + Math.floor(Math.random() * 700);
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "csg-perf-"));

const proc = spawn(
  chromeBin,
  [
    "--headless=new",
    "--no-sandbox",
    "--disable-gpu",
    "--disable-extensions",
    "--disable-background-timer-throttling",
    "--disable-renderer-backgrounding",
    `--user-data-dir=${tmpDir}`,
    `--remote-debugging-port=${dbgPort}`,
    "about:blank",
  ],
  { stdio: "ignore" }
);

let cdp = null;
let exitCode = 0;

try {
  cdp = await createCdpSession(dbgPort);
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Performance.enable");

  const profiles = [
    { name: "desktop", width: 1440, height: 900, dpr: 1, mobile: false },
    { name: "mobile", width: 390, height: 844, dpr: 2, mobile: true },
  ];

  const results = [];
  for (const profile of profiles) {
    results.push(await runProfile(cdp, baseUrl, profile));
  }

  console.log(formatTable(results));
  console.log("\nJSON_REPORT=" + JSON.stringify({
    preferDist: PREFER_DIST,
    distRoot: DIST_ROOT,
    results,
  }, null, 2));

  for (const r of results) {
    assert.equal(r.consoleErrors.length, 0, `${r.profile} console errors: ${r.consoleErrors.join(" | ")}`);
    assert.equal(r.uncaughtExceptions.length, 0, `${r.profile} uncaught exceptions: ${r.uncaughtExceptions.join(" | ")}`);
  }
} catch (err) {
  console.error("BENCH_FAIL:", err?.stack || err?.message || err);
  exitCode = 1;
} finally {
  if (cdp?.ws) {
    try { cdp.ws.close(); } catch (_) {}
  }
  try { proc.kill("SIGTERM"); } catch (_) {}
  await new Promise((r) => setTimeout(r, 150));
  try { proc.kill("SIGKILL"); } catch (_) {}
  try { server.close(); } catch (_) {}
  try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch (_) {}
}

process.exit(exitCode);
