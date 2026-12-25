#!/usr/bin/env node
/*
 * CantSeeGravity Parity Debug Server (parity/engine/server.mjs).
 * Zero-dependency Node.js HTTP + SSE server on 127.0.0.1:4319.
 *
 * Features:
 *  - Watches web/ui/ via fs.watch with debounced re-diff trigger
 *  - GET  /api/report                       -> parity/engine/latest_report.json
 *  - GET  /api/state/:name                  -> state diff + ref/live snapshot summary
 *  - GET  /api/element?state=...&selector=. -> ref vs live element computed styles & outerHTML
 *  - POST /api/rerun?state=...              -> triggers diff_engine.mjs (non-blocking) and broadcasts SSE
 *  - GET  /api/events                       -> SSE live discrepancy & rerun stream
 *  - GET  /                                 -> interactive HTML inspector (scores, filters, computed styles, outerHTML)
 */

import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "../..");
const ENGINE_DIR = __dirname;
const REPORT_PATH = path.join(ENGINE_DIR, "latest_report.json");
const SNAP_REF_DIR = path.join(ENGINE_DIR, "snapshots/ref");
const SNAP_LIVE_DIR = path.join(ENGINE_DIR, "snapshots/live");
const DIFF_ENGINE_PATH = path.join(ENGINE_DIR, "diff_engine.mjs");
const WATCH_DIR = path.join(ROOT, "web/ui");

function safeReadJson(filePath) {
  try {
    if (!fs.existsSync(filePath)) return null;
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch (_) {
    return null;
  }
}

function sanitizeStateName(raw) {
  const s = String(raw || "").trim();
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(s)) return "";
  return s;
}

function getElementsList(snap) {
  if (!snap || typeof snap !== "object") return [];
  if (Array.isArray(snap.elements)) return snap.elements;
  if (Array.isArray(snap.nodes)) return snap.nodes;
  if (Array.isArray(snap.tree)) return snap.tree;
  return [];
}

function findElementInSnap(snap, selector) {
  const list = getElementsList(snap);
  const q = String(selector || "").trim();
  if (!q) return null;
  for (let i = 0; i < list.length; i++) {
    const el = list[i];
    if (!el || typeof el !== "object") continue;
    if (el.selector === q || el.path === q || el.dataTestId === q || el.id === q) return el;
    if (q.startsWith("#") && el.id === q.slice(1)) return el;
    if (q.startsWith("[data-testid=") && el.dataTestId && q.includes(el.dataTestId)) return el;
  }
  return null;
}

function loadReport() {
  const rep = safeReadJson(REPORT_PATH);
  if (rep) return rep;
  return {
    generatedAt: null,
    states: {},
    discrepancies: [],
    summary: { totalStates: 0, totalDiscrepancies: 0, bySeverity: {}, byOwner: {} },
    note: "No latest_report.json yet. Run POST /api/rerun or node parity/engine/diff_engine.mjs --run."
  };
}

function getStatePayload(stateName) {
  const report = loadReport();
  const refSnap = safeReadJson(path.join(SNAP_REF_DIR, `${stateName}.json`));
  const liveSnap = safeReadJson(path.join(SNAP_LIVE_DIR, `${stateName}.json`));
  const stateReport =
    (report.states && !Array.isArray(report.states) ? report.states[stateName] : null) ||
    (Array.isArray(report.states) ? report.states.find((s) => s && s.state === stateName) : null) ||
    null;
  const discrepancies = Array.isArray(report.discrepancies)
    ? report.discrepancies.filter((d) => d && d.state === stateName)
    : (stateReport && Array.isArray(stateReport.discrepancies) ? stateReport.discrepancies : []);

  return {
    state: stateName,
    report: stateReport,
    discrepancies,
    refElementCount: getElementsList(refSnap).length,
    liveElementCount: getElementsList(liveSnap).length,
    hasRefSnapshot: Boolean(refSnap),
    hasLiveSnapshot: Boolean(liveSnap)
  };
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store, no-cache, must-revalidate",
    "Content-Length": Buffer.byteLength(body, "utf8")
  });
  res.end(body);
}

const INSPECTOR_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>CantSeeGravity Parity Engine Inspector</title>
<style>
  :root { color-scheme: dark; --bg:#0c1110; --panel:#131a18; --border:rgba(255,255,255,0.1); --fg:#f3f5f4; --muted:#97a29e; --accent:#e23a3a; --ok:#4ade80; --warn:#facc15; }
  * { box-sizing: border-box; }
  body { margin:0; font:13px/1.45 ui-sans-serif,system-ui,sans-serif; background:var(--bg); color:var(--fg); }
  header { display:flex; align-items:center; justify-content:space-between; gap:12px; padding:12px 16px; border-bottom:1px solid var(--border); background:var(--panel); position:sticky; top:0; z-index:10; }
  header h1 { margin:0; font-size:15px; font-weight:600; }
  .controls { display:flex; align-items:center; gap:8px; flex-wrap:wrap; }
  select, input, button { background:#1b2421; color:var(--fg); border:1px solid var(--border); border-radius:6px; padding:5px 9px; font:inherit; }
  button { cursor:pointer; }
  button.primary { background:var(--accent); border-color:var(--accent); color:#fff; font-weight:600; }
  main { display:grid; grid-template-columns:260px 1fr 440px; height:calc(100vh - 51px); }
  aside, section { overflow:auto; padding:12px; border-right:1px solid var(--border); }
  section:last-child { border-right:none; }
  .state-card { display:flex; justify-content:space-between; align-items:center; padding:7px 9px; margin-bottom:6px; border-radius:6px; border:1px solid var(--border); background:var(--panel); cursor:pointer; }
  .state-card.active { border-color:var(--accent); background:#231819; }
  .badge { font-size:11px; padding:1px 6px; border-radius:999px; font-weight:600; }
  .b-p0 { background:rgba(226,58,58,0.25); color:#ff8080; }
  .b-p1 { background:rgba(250,204,21,0.2); color:#fde047; }
  .b-p2 { background:rgba(96,165,250,0.2); color:#93c5fd; }
  .b-ok { background:rgba(74,222,128,0.2); color:#86efac; }
  table { width:100%; border-collapse:collapse; font-size:12px; }
  th, td { text-align:left; padding:6px 8px; border-bottom:1px solid var(--border); vertical-align:top; }
  th { position:sticky; top:0; background:var(--bg); color:var(--muted); font-weight:600; }
  tr.row-item { cursor:pointer; }
  tr.row-item:hover { background:rgba(255,255,255,0.04); }
  pre { margin:6px 0; padding:8px; background:#090d0c; border:1px solid var(--border); border-radius:6px; overflow:auto; font:11px/1.4 ui-monospace,monospace; white-space:pre-wrap; word-break:break-word; }
  .muted { color:var(--muted); }
  .diff-val { font-family:ui-monospace,monospace; font-size:11px; }
</style>
</head>
<body>
<header>
  <h1>Parity Engine Inspector <span id="sse-status" class="badge b-ok">live</span></h1>
  <div class="controls">
    <select id="f-sev"><option value="">All severities</option><option value="P0">P0</option><option value="P1">P1</option><option value="P2">P2</option></select>
    <input id="f-owner" placeholder="Filter owner (@ui-...)" size="18" />
    <input id="f-prop" placeholder="Filter property / selector" size="22" />
    <button id="btn-rerun" class="primary">Rerun Diff</button>
  </div>
</header>
<main>
  <aside>
    <div class="muted" style="margin-bottom:8px">States (<span id="state-count">0</span>)</div>
    <div id="state-list"></div>
  </aside>
  <section>
    <div class="muted" style="margin-bottom:8px">Discrepancies (<span id="disc-count">0</span>)</div>
    <table>
      <thead><tr><th>Sev</th><th>State</th><th>Owner</th><th>Target / Property</th><th>Ref vs Live</th></tr></thead>
      <tbody id="disc-body"></tbody>
    </table>
  </section>
  <section>
    <div class="muted" style="margin-bottom:8px">Element Inspector</div>
    <div id="el-detail" class="muted">Select a discrepancy row to inspect computed styles, box model, and outerHTML.</div>
  </section>
</main>
<script>
let report = null;
let selectedState = "";

function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;" }[c]));
}

function allDiscrepancies(rep) {
  if (!rep) return [];
  if (Array.isArray(rep.discrepancies) && rep.discrepancies.length) return rep.discrepancies;
  const out = [];
  const states = rep.states || {};
  if (Array.isArray(states)) {
    for (const s of states) {
      for (const d of (s.discrepancies || [])) out.push({ state: s.state || s.name, ...d });
    }
  } else {
    for (const [name, s] of Object.entries(states)) {
      for (const d of (s.discrepancies || [])) out.push({ state: name, ...d });
    }
  }
  return out;
}

function renderStates() {
  const el = document.getElementById("state-list");
  const states = (report && report.states) ? report.states : {};
  const list = Array.isArray(states)
    ? states.map((s) => [s.state || s.name, s])
    : Object.entries(states);
  document.getElementById("state-count").textContent = String(list.length);
  el.innerHTML = "";
  const allCard = document.createElement("div");
  allCard.className = "state-card" + (selectedState === "" ? " active" : "");
  allCard.innerHTML = "<span>All states</span><span class='badge b-ok'>" + allDiscrepancies(report).length + "</span>";
  allCard.onclick = () => { selectedState = ""; renderStates(); renderTable(); };
  el.appendChild(allCard);
  for (const [name, info] of list) {
    const count = Array.isArray(info.discrepancies) ? info.discrepancies.length : (info.discrepancyCount || 0);
    const score = info.score != null ? info.score + "%" : (count === 0 ? "100%" : count + " diffs");
    const card = document.createElement("div");
    card.className = "state-card" + (selectedState === name ? " active" : "");
    card.innerHTML = "<span>" + esc(name) + "</span><span class='badge " + (count === 0 ? "b-ok" : "b-p1") + "'>" + esc(score) + "</span>";
    card.onclick = () => { selectedState = name; renderStates(); renderTable(); };
    el.appendChild(card);
  }
}

function renderTable() {
  const sev = document.getElementById("f-sev").value;
  const owner = document.getElementById("f-owner").value.trim().toLowerCase();
  const prop = document.getElementById("f-prop").value.trim().toLowerCase();
  const rows = allDiscrepancies(report).filter((d) => {
    if (selectedState && d.state !== selectedState) return false;
    if (sev && !String(d.severity || d.type || "").startsWith(sev)) return false;
    if (owner && !String(d.owner || "").toLowerCase().includes(owner)) return false;
    if (prop) {
      const hay = (String(d.property || "") + " " + String(d.element || "") + " " + String(d.selector || "") + " " + String(d.target || "")).toLowerCase();
      if (!hay.includes(prop)) return false;
    }
    return true;
  });
  document.getElementById("disc-count").textContent = String(rows.length);
  const tbody = document.getElementById("disc-body");
  tbody.innerHTML = "";
  for (const d of rows.slice(0, 500)) {
    const tr = document.createElement("tr");
    tr.className = "row-item";
    const s = String(d.severity || d.type || "P2");
    const cls = s.startsWith("P0") ? "b-p0" : s.startsWith("P1") ? "b-p1" : "b-p2";
    const target = d.element || d.selector || d.target || d.dataTestId || "";
    tr.innerHTML =
      "<td><span class='badge " + cls + "'>" + esc(s) + "</span></td>" +
      "<td>" + esc(d.state || "") + "</td>" +
      "<td>" + esc(d.owner || "") + "</td>" +
      "<td><div>" + esc(target) + "</div><div class='muted'>" + esc(d.property || "") + (d.delta != null ? " (" + esc(d.delta) + ")" : "") + "</div></td>" +
      "<td class='diff-val'><div>ref: " + esc(JSON.stringify(d.ref)) + "</div><div>live: " + esc(JSON.stringify(d.live)) + "</div></td>";
    tr.onclick = () => inspectElement(d.state || selectedState, target);
    tbody.appendChild(tr);
  }
}

async function inspectElement(state, selector) {
  const box = document.getElementById("el-detail");
  if (!state || !selector) { box.textContent = "Missing state or selector."; return; }
  box.textContent = "Loading element...";
  const res = await fetch("/api/element?state=" + encodeURIComponent(state) + "&selector=" + encodeURIComponent(selector));
  const data = await res.json();
  const refStyles = (data.ref && data.ref.styles) || {};
  const liveStyles = (data.live && data.live.styles) || {};
  const keys = Array.from(new Set([...Object.keys(refStyles), ...Object.keys(liveStyles)])).sort();
  let rowsHtml = "";
  for (const k of keys) {
    const rv = refStyles[k]; const lv = liveStyles[k];
    const diff = rv !== lv ? " style='background:rgba(226,58,58,0.16)'" : "";
    rowsHtml += "<tr" + diff + "><td>" + esc(k) + "</td><td class='diff-val'>" + esc(rv) + "</td><td class='diff-val'>" + esc(lv) + "</td></tr>";
  }
  box.innerHTML =
    "<div><b>State:</b> " + esc(state) + " | <b>Selector:</b> <code>" + esc(selector) + "</code></div>" +
    "<div class='muted' style='margin-top:6px'>Box model</div>" +
    "<pre>ref : " + esc(JSON.stringify(data.ref && data.ref.rect)) + "\\nlive: " + esc(JSON.stringify(data.live && data.live.rect)) + "</pre>" +
    "<div class='muted'>Computed Styles</div>" +
    "<table><thead><tr><th>Prop</th><th>Ref</th><th>Live</th></tr></thead><tbody>" + rowsHtml + "</tbody></table>" +
    "<div class='muted' style='margin-top:8px'>outerHTML (Ref)</div><pre>" + esc(data.ref && (data.ref.outerHtmlSnippet || data.ref.outerHTML || "")) + "</pre>" +
    "<div class='muted'>outerHTML (Live)</div><pre>" + esc(data.live && (data.live.outerHtmlSnippet || data.live.outerHTML || "")) + "</pre>";
}

async function loadAll() {
  const res = await fetch("/api/report");
  report = await res.json();
  renderStates();
  renderTable();
}

document.getElementById("f-sev").onchange = renderTable;
document.getElementById("f-owner").oninput = renderTable;
document.getElementById("f-prop").oninput = renderTable;
document.getElementById("btn-rerun").onclick = async () => {
  const q = selectedState ? "?state=" + encodeURIComponent(selectedState) : "";
  await fetch("/api/rerun" + q, { method: "POST" });
};

const es = new EventSource("/api/events");
es.addEventListener("report", () => loadAll());
es.addEventListener("rerun", (ev) => {
  document.getElementById("sse-status").textContent = "rerun: " + (JSON.parse(ev.data).status || "ok");
  loadAll();
});
es.onerror = () => { document.getElementById("sse-status").textContent = "reconnecting"; };

loadAll();
</script>
</body>
</html>`;

export function createParityServer(options = {}) {
  const host = options.host || "127.0.0.1";
  const port = options.port != null ? Number(options.port) : 4319;
  const enableWatch = options.watch !== false;

  const sseClients = new Set();
  let rerunChild = null;
  let watchTimer = null;
  let watcher = null;

  function broadcastSse(eventName, payload) {
    const frame = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const res of sseClients) {
      try {
        res.write(frame);
      } catch (_) {
        sseClients.delete(res);
      }
    }
  }

  function triggerRerun(stateName = "", reason = "api") {
    if (!fs.existsSync(DIFF_ENGINE_PATH)) {
      const info = { ok: false, status: "diff_engine_missing", state: stateName || "all", reason };
      broadcastSse("rerun", info);
      return info;
    }
    if (rerunChild) {
      return { ok: true, status: "already_running", state: stateName || "all", reason };
    }
    const args = [DIFF_ENGINE_PATH, "--run"];
    if (stateName) args.push("--states", stateName);
    broadcastSse("rerun", { status: "started", state: stateName || "all", reason });

    const child = spawn(process.execPath, args, { cwd: ROOT, stdio: ["ignore", "pipe", "pipe"] });
    rerunChild = child;
    let errTail = "";
    child.stderr.on("data", (d) => {
      errTail = (errTail + d.toString("utf8")).slice(-512);
    });
    child.on("close", (code) => {
      rerunChild = null;
      const info = {
        ok: code === 0,
        status: code === 0 ? "done" : `exit_${code}`,
        state: stateName || "all",
        reason,
        error: code === 0 ? "" : errTail.trim()
      };
      const rep = loadReport();
      broadcastSse("rerun", info);
      broadcastSse("report", {
        generatedAt: rep.generatedAt || new Date().toISOString(),
        overallScore: rep.overallScore ?? null,
        totalDiscrepancies: rep.totalDiscrepancies ?? 0,
        countsBySeverity: rep.countsBySeverity || null
      });
    });
    return { ok: true, status: "started", state: stateName || "all", reason };
  }

  const server = http.createServer((req, res) => {
    const parsed = new URL(req.url || "/", `http://${host}:${port}`);
    const pathname = parsed.pathname;

    if (req.method === "GET" && pathname === "/") {
      const buf = Buffer.from(INSPECTOR_HTML, "utf8");
      res.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "Content-Length": buf.length
      });
      res.end(buf);
      return;
    }

    if (req.method === "GET" && pathname === "/api/report") {
      sendJson(res, 200, loadReport());
      return;
    }

    if (req.method === "GET" && pathname.startsWith("/api/state/")) {
      const stateName = sanitizeStateName(decodeURIComponent(pathname.slice("/api/state/".length)));
      if (!stateName) {
        sendJson(res, 400, { ok: false, error: "invalid_state_name" });
        return;
      }
      sendJson(res, 200, getStatePayload(stateName));
      return;
    }

    if (req.method === "GET" && pathname === "/api/element") {
      const stateName = sanitizeStateName(parsed.searchParams.get("state") || "");
      const selector = parsed.searchParams.get("selector") || "";
      if (!stateName || !selector) {
        sendJson(res, 400, { ok: false, error: "missing_state_or_selector" });
        return;
      }
      const refSnap = safeReadJson(path.join(SNAP_REF_DIR, `${stateName}.json`));
      const liveSnap = safeReadJson(path.join(SNAP_LIVE_DIR, `${stateName}.json`));
      sendJson(res, 200, {
        ok: true,
        state: stateName,
        selector,
        ref: findElementInSnap(refSnap, selector),
        live: findElementInSnap(liveSnap, selector)
      });
      return;
    }

    if (req.method === "POST" && pathname === "/api/rerun") {
      const rawState = parsed.searchParams.get("state") || "";
      const stateName = rawState ? sanitizeStateName(rawState) : "";
      if (rawState && !stateName) {
        sendJson(res, 400, { ok: false, error: "invalid_state_name" });
        return;
      }
      const result = triggerRerun(stateName, "http_api");
      sendJson(res, 202, result);
      return;
    }

    if (req.method === "GET" && pathname === "/api/events") {
      res.writeHead(200, {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-store, no-cache",
        "Connection": "keep-alive",
        "X-Accel-Buffering": "no"
      });
      res.write(`event: hello\ndata: ${JSON.stringify({ ok: true, server: "parity-engine", ts: Date.now() })}\n\n`);
      sseClients.add(res);
      req.on("close", () => sseClients.delete(res));
      return;
    }

    sendJson(res, 404, { ok: false, error: "not_found" });
  });

  if (enableWatch && fs.existsSync(WATCH_DIR)) {
    try {
      watcher = fs.watch(WATCH_DIR, { recursive: true }, (_eventType, filename) => {
        if (!filename) return;
        if (watchTimer) clearTimeout(watchTimer);
        watchTimer = setTimeout(() => {
          watchTimer = null;
          broadcastSse("change", { file: String(filename), ts: Date.now() });
          triggerRerun("", `fs.watch:${filename}`);
        }, 400);
      });
    } catch (_) {
      watcher = null;
    }
  }

  return {
    server,
    start: () =>
      new Promise((resolve, reject) => {
        server.once("error", reject);
        server.listen(port, host, () => {
          const addr = server.address();
          resolve({ host, port: addr.port, url: `http://${host}:${addr.port}` });
        });
      }),
    stop: () =>
      new Promise((resolve) => {
        if (watchTimer) clearTimeout(watchTimer);
        if (watcher) {
          try { watcher.close(); } catch (_) {}
          watcher = null;
        }
        if (rerunChild) {
          try { rerunChild.kill("SIGTERM"); } catch (_) {}
          rerunChild = null;
        }
        for (const res of sseClients) {
          try { res.end(); } catch (_) {}
        }
        sseClients.clear();
        if (typeof server.closeAllConnections === "function") server.closeAllConnections();
        server.close(() => resolve());
      })
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isMain) {
  const portArgIdx = process.argv.indexOf("--port");
  const port = portArgIdx !== -1 && process.argv[portArgIdx + 1]
    ? Number(process.argv[portArgIdx + 1])
    : 4319;
  const app = createParityServer({ host: "127.0.0.1", port, watch: !process.argv.includes("--no-watch") });
  app.start().then((info) => {
    console.log(`Parity Engine Inspector listening on ${info.url}`);
  }).catch((err) => {
    console.error("Failed to start parity server:", err.message);
    process.exit(1);
  });
}
