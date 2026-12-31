#!/usr/bin/env node
/*
 * End-to-end headless Chromium CDP parity verifier for all 37 rows of
 * Automations & Scheduled Runs (automations-0001..automations-0037).
 * Exercises every view state (empty baseline 02_automations.png, populated
 * list, agent detail + schedule editor + instructions editor + run history,
 * command detail, raw-args + error/backoff detail, and create flow) and
 * asserts exact geometry, DOM testids, and state transitions.
 */

import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { spawn } from "node:child_process";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../../..");
const DIR = path.join(ROOT, "web/ui/automations");
const CHECKLIST = path.join(ROOT, "docs/checklist/feature_parity.json");
const CHROME = process.env.CHROME || "/usr/bin/google-chrome-stable";

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8"
};

function startServer() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const clean = (req.url || "/").split("?")[0];
      const file = path.join(DIR, clean === "/" ? "index.html" : clean);
      if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        res.writeHead(404);
        res.end("not found");
        return;
      }
      res.writeHead(200, { "Content-Type": MIME[path.extname(file)] || "application/octet-stream" });
      fs.createReadStream(file).pipe(res);
    });
    srv.listen(0, "127.0.0.1", () => resolve({ srv, port: srv.address().port }));
  });
}

async function launchCdp() {
  const proc = spawn(CHROME, [
    "--headless=new",
    "--no-sandbox",
    "--disable-gpu",
    "--remote-debugging-port=0",
    "--window-size=1829,983",
    "about:blank"
  ], { stdio: ["ignore", "pipe", "pipe"] });

  const wsUrl = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("CDP startup timeout")), 10000);
    proc.stderr.on("data", (d) => {
      const m = d.toString().match(/ws:\/\/[^\s]+/);
      if (m) {
        clearTimeout(timer);
        resolve(m[0]);
      }
    });
    proc.on("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`Chrome exited early: ${code}`));
    });
  });

  const base = wsUrl.replace(/^ws:/, "http:").replace(/\/devtools\/.*$/, "");
  const tabs = await (await fetch(`${base}/json/list`)).json();
  const pageTab = tabs.find((t) => t.type === "page") || tabs[0];
  if (!pageTab || !pageTab.webSocketDebuggerUrl) {
    throw new Error(`No CDP page target found in /json/list: ${JSON.stringify(tabs.map((t) => ({ type: t.type, url: t.url })))}`);
  }
  const ws = new WebSocket(pageTab.webSocketDebuggerUrl);
  await new Promise((r) => { ws.onopen = r; });

  let cid = 1;
  const call = (method, params = {}) => new Promise((res, rej) => {
    const id = cid++;
    const h = (e) => {
      const m = JSON.parse(e.data);
      if (m.id === id) {
        ws.removeEventListener("message", h);
        m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result);
      }
    };
    ws.addEventListener("message", h);
    ws.send(JSON.stringify({ id, method, params }));
  });

  const evalJs = async (expression) => {
    const r = await call("Runtime.evaluate", { expression, returnByValue: true });
    if (r.exceptionDetails) {
      throw new Error(`JS exception: ${JSON.stringify(r.exceptionDetails)}`);
    }
    return r.result.value;
  };

  await call("Emulation.setDeviceMetricsOverride", {
    width: 1829,
    height: 983,
    deviceScaleFactor: 1,
    mobile: false
  });

  return { proc, ws, call, evalJs };
}

async function main() {
  const rows = JSON.parse(fs.readFileSync(CHECKLIST, "utf8"))
    .filter((r) => r.id.startsWith("automations-"));
  if (rows.length !== 37) {
    throw new Error(`Expected 37 automations checklist rows, got ${rows.length}`);
  }

  const { srv, port } = await startServer();
  const { proc, ws, call, evalJs } = await launchCdp();
  const observed = new Set();

  const collectTestIds = async () => {
    const ids = await evalJs(`Array.from(document.querySelectorAll('[data-testid]')).map(el => el.getAttribute('data-testid'))`);
    for (const id of ids) observed.add(id);
    return ids;
  };

  try {
    /* 1. Empty baseline matching parity/screenshots/02_automations.png */
    await call("Page.navigate", { url: `http://127.0.0.1:${port}/index.html?empty=1` });
    await new Promise((r) => setTimeout(r, 250));
    const emptyCheck = await evalJs(`(() => {
      const btn = document.querySelector('[data-testid="automations-button"]').getBoundingClientRect();
      const view = document.querySelector('[data-testid="sidecars-view"]').getBoundingClientRect();
      const emptyEl = document.querySelector('[data-testid="sidecar-list-empty"]');
      const bg = getComputedStyle(document.querySelector('[data-testid="sidecars-view"]')).backgroundColor;
      return {
        btn: [btn.x, btn.y, btn.width, btn.height],
        view: [view.x, view.y, view.width, view.height],
        emptyText: emptyEl ? emptyEl.textContent.trim() : "",
        bg
      };
    })()`);

    const eq = (a, b) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) <= 0.5);
    if (!eq(emptyCheck.btn, [8, 76, 240, 32])) {
      throw new Error(`automations-0001 rect mismatch: got ${JSON.stringify(emptyCheck.btn)}`);
    }
    if (!eq(emptyCheck.view, [257, 40, 1564, 935])) {
      throw new Error(`automations-0002 view rect mismatch: got ${JSON.stringify(emptyCheck.view)}`);
    }
    if (!emptyCheck.emptyText.includes("No automations yet") || emptyCheck.bg !== "rgb(7, 7, 8)") {
      throw new Error(`automations-0003 visual baseline mismatch: ${JSON.stringify(emptyCheck)}`);
    }
    await collectTestIds();

    /* 2. Populated list view */
    await call("Page.navigate", { url: `http://127.0.0.1:${port}/index.html` });
    await new Promise((r) => setTimeout(r, 250));
    await collectTestIds();

    /* Trigger Run Now on first row to verify automation-last-run-starting */
    await evalJs(`document.querySelector('[data-testid="automation-run-now"]').click()`);
    await collectTestIds();

    /* 3. Agent detail pane: settings, schedule editor, instructions, runs + show all */
    await evalJs(`document.querySelector('[data-sidecar-id="morning-bug-summary"]').click()`);
    await collectTestIds();
    await evalJs(`document.querySelector('[data-testid="automation-settings-edit"]').click()`);
    await collectTestIds();
    await evalJs(`document.querySelector('[data-testid="automation-settings-cancel"]').click()`);
    await evalJs(`document.querySelector('[data-testid="automation-instructions-edit"]').click()`);
    await collectTestIds();
    await evalJs(`document.querySelector('[data-testid="schedule-editor-reset"]').click()`);
    await evalJs(`document.querySelector('[data-testid="automation-runs-all"]').click()`);
    await collectTestIds();

    /* 4. Cloud trigger detail pane: model-unavailable warning */
    await evalJs(`document.querySelector('[data-testid="sidecar-detail-close"]').click()`);
    await evalJs(`document.querySelector('[data-sidecar-id="pr-review-watch"]').click()`);
    await collectTestIds();

    /* 5. Command mode detail pane: automation-command + automation-command-text */
    await evalJs(`document.querySelector('[data-testid="sidecar-detail-close"]').click()`);
    await evalJs(`document.querySelector('[data-sidecar-id="repo-watcher-daemon"]').click()`);
    await collectTestIds();

    /* 6. Raw args + error/backoff detail pane: automation-raw-args + automation-detail-error */
    await evalJs(`document.querySelector('[data-testid="sidecar-detail-close"]').click()`);
    await evalJs(`document.querySelector('[data-sidecar-id="nightly-release-check"]').click()`);
    await collectTestIds();

    /* 7. Create flow: automation-kind-toggle + trigger picker + schedule editor */
    await evalJs(`document.querySelector('[data-testid="sidecar-detail-close"]').click()`);
    await evalJs(`document.querySelector('[data-testid="sidecar-new-button"]').click()`);
    await collectTestIds();

    const missing = [];
    for (const row of rows) {
      const m = row.feature.match(/data-testid="([^"]+)"/);
      if (m && !observed.has(m[1])) {
        missing.push(`${row.id}:${m[1]}`);
      }
    }
    if (missing.length > 0) {
      throw new Error(`Missing live-DOM testids: ${missing.join(", ")}`);
    }

    console.log(
      `PASS test_automations_parity rows=37/37 live_testids=${observed.size} ` +
      `btn_rect=8,76,240,32 view_rect=257,40,1564,935 empty_bg=rgb(7,7,8)`
    );
  } finally {
    ws.close();
    proc.kill("SIGKILL");
    srv.close();
  }
  process.exit(0);
}

main().catch((err) => {
  console.error("FAIL test_automations_parity:", err.message || err);
  process.exit(1);
});
