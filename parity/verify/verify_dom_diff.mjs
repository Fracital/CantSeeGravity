#!/usr/bin/env node
/**
 * Live DOM + Computed Style Diff Verifier.
 *
 * Diffs a live CantSeeGravity URL (default https://cantseegravity.int.eli.gift/)
 * against the verbatim Antigravity surfaces captured in `parity/dom/live_rip/`.
 * Prints every structural (`data-testid`, tag), class-list, and computed-style
 * mismatch, and writes `parity/verify/dom_diff_report.json`.
 *
 * Zero npm dependencies; pure Node.js ESM + native WebSocket.
 */
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { spawn } from "node:child_process";

const ROOT = "/home/dev/src/cantseegravity";
const RIP_DIR = path.join(ROOT, "parity", "dom", "live_rip");
const REPORT_PATH = path.join(ROOT, "parity", "verify", "dom_diff_report.json");
const DEFAULT_URL = "https://cantseegravity.int.eli.gift/";
const VIEWPORT = { width: 1829, height: 983 };

const CHECKED_STYLES = [
  "display",
  "position",
  "flexDirection",
  "alignItems",
  "justifyContent",
  "borderRadius",
  "borderTop",
  "borderRight",
  "borderBottom",
  "borderLeft",
  "backgroundColor",
  "color",
  "fontSize",
  "fontWeight",
  "lineHeight",
  "backdropFilter",
  "boxShadow",
];

function parseArgs(argv) {
  const args = { url: DEFAULT_URL, ripDir: RIP_DIR, report: REPORT_PATH, maxMismatches: 200 };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--url" && argv[i + 1]) args.url = argv[++i];
    else if (a === "--rip-dir" && argv[i + 1]) args.ripDir = path.resolve(argv[++i]);
    else if (a === "--report" && argv[i + 1]) args.report = path.resolve(argv[++i]);
    else if (a === "--max" && argv[i + 1]) args.maxMismatches = Number(argv[++i]) || 200;
  }
  return args;
}

function findBrowserBinary() {
  const candidates = [
    "/usr/bin/brave-browser-stable",
    "/opt/brave.com/brave/brave",
    "/home/dev/.cache/ms-playwright/chromium-1243/chrome-linux64/chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  throw new Error("No Chromium/Brave binary found");
}

function httpGetJson(urlStr) {
  return new Promise((resolve, reject) => {
    http
      .get(urlStr, (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => {
          try {
            resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
          } catch (e) {
            reject(e);
          }
        });
      })
      .on("error", reject);
  });
}

async function waitForCdp(port) {
  for (let i = 0; i < 40; i++) {
    try {
      const list = await httpGetJson(`http://127.0.0.1:${port}/json/list`);
      const page = list.find((t) => t.type === "page" && t.webSocketDebuggerUrl);
      if (page) return page.webSocketDebuggerUrl;
    } catch {
      /* retry */
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`CDP on port ${port} did not become ready`);
}

class CdpClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.seq = 0;
    this.pending = new Map();
    this.ready = new Promise((resolve, reject) => {
      this.ws.addEventListener("open", () => resolve());
      this.ws.addEventListener("error", (e) => reject(e));
    });
    this.ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
      }
    });
  }
  async send(method, params = {}) {
    await this.ready;
    const id = ++this.seq;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async evalJson(fnBody) {
    const res = await this.send("Runtime.evaluate", {
      expression: `(async () => { ${fnBody} })()`,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.text || JSON.stringify(res.exceptionDetails));
    }
    return res.result ? res.result.value : null;
  }
  close() {
    try {
      this.ws.close();
    } catch {
      /* ignore */
    }
  }
}

function loadRefNodesByTestId(ripDir) {
  const indexFile = path.join(ripDir, "index.json");
  if (!fs.existsSync(indexFile)) {
    throw new Error(`Missing ${indexFile}; run parity/scripts/dump_live_ag_dom.mjs first`);
  }
  const idx = JSON.parse(fs.readFileSync(indexFile, "utf8"));
  const bySurface = {};
  for (const s of idx.surfaces || []) {
    const fp = path.join(ripDir, `${s.surface}.json`);
    if (!fs.existsSync(fp)) continue;
    const data = JSON.parse(fs.readFileSync(fp, "utf8"));
    const testidMap = new Map();
    for (const item of data.items || []) {
      for (const node of item.nodes || []) {
        if (node.testid && !testidMap.has(node.testid)) {
          testidMap.set(node.testid, node);
        }
      }
    }
    bySurface[s.surface] = {
      matchedRoots: data.matchedRoots,
      testidNodes: Object.fromEntries(testidMap.entries()),
    };
  }
  return { index: idx, bySurface };
}

function diffSurface(surfaceName, refTestidNodes, liveTestidNodes) {
  const missingTestids = [];
  const tagMismatches = [];
  const classMismatches = [];
  const styleMismatches = [];
  let matchedCount = 0;

  for (const [tid, refNode] of Object.entries(refTestidNodes)) {
    const liveNode = liveTestidNodes[tid];
    if (!liveNode) {
      missingTestids.push({
        surface: surfaceName,
        testid: tid,
        refTag: refNode.tag,
        refClasses: refNode.classList || [],
        refRect: refNode.rect,
      });
      continue;
    }
    matchedCount++;
    if (refNode.tag !== liveNode.tag) {
      tagMismatches.push({
        surface: surfaceName,
        testid: tid,
        refTag: refNode.tag,
        liveTag: liveNode.tag,
      });
    }
    const refCls = new Set(refNode.classList || []);
    const liveCls = new Set(liveNode.classList || []);
    const missingClasses = [...refCls].filter((c) => !liveCls.has(c));
    const extraClasses = [...liveCls].filter((c) => !refCls.has(c));
    if (missingClasses.length > 0 || extraClasses.length > 0) {
      classMismatches.push({
        surface: surfaceName,
        testid: tid,
        missingClasses: missingClasses.slice(0, 12),
        extraClasses: extraClasses.slice(0, 12),
      });
    }
    const styleDiffs = {};
    for (const k of CHECKED_STYLES) {
      const rv = (refNode.style || {})[k] ?? "";
      const lv = (liveNode.style || {})[k] ?? "";
      if (rv !== lv) {
        styleDiffs[k] = { ref: rv, live: lv };
      }
    }
    if (Object.keys(styleDiffs).length > 0) {
      styleMismatches.push({
        surface: surfaceName,
        testid: tid,
        diffs: styleDiffs,
      });
    }
  }

  return {
    surface: surfaceName,
    refTestids: Object.keys(refTestidNodes).length,
    matchedCount,
    missingTestids,
    tagMismatches,
    classMismatches,
    styleMismatches,
  };
}

async function main() {
  const args = parseArgs(process.argv);
  const { bySurface } = loadRefNodesByTestId(args.ripDir);

  const bin = findBrowserBinary();
  const port = 9280 + Math.floor(Math.random() * 15);
  const userDataDir = `/tmp/csg-dom-diff-${process.pid}`;
  fs.mkdirSync(userDataDir, { recursive: true });
  const browserProc = spawn(
    bin,
    [
      "--headless=new",
      "--disable-gpu",
      "--no-sandbox",
      "--disable-dev-shm-usage",
      "--no-first-run",
      "--no-default-browser-check",
      `--window-size=${VIEWPORT.width},${VIEWPORT.height}`,
      `--remote-debugging-port=${port}`,
      "--remote-allow-origins=*",
      `--user-data-dir=${userDataDir}`,
      "about:blank",
    ],
    { stdio: "ignore" }
  );

  let cdp = null;
  try {
    const wsUrl = await waitForCdp(port);
    cdp = new CdpClient(wsUrl);
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: VIEWPORT.width,
      height: VIEWPORT.height,
      deviceScaleFactor: 1,
      mobile: false,
    });

    await cdp.send("Page.navigate", { url: args.url });
    await new Promise((r) => setTimeout(r, 2500));

    const liveNodes = await cdp.evalJson(`
      const styleKeys = ${JSON.stringify(CHECKED_STYLES)};
      function round2(n) { return Math.round(n * 100) / 100; }
      const out = {};
      for (const el of document.querySelectorAll("[data-testid]")) {
        const tid = el.getAttribute("data-testid");
        if (!tid || out[tid]) continue;
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        const style = {};
        for (const k of styleKeys) style[k] = cs[k];
        out[tid] = {
          tag: el.tagName.toLowerCase(),
          id: el.id || null,
          testid: tid,
          classList: typeof el.className === "string" ? el.className.trim().split(/\\s+/).filter(Boolean) : [],
          rect: [round2(r.x), round2(r.y), round2(r.width), round2(r.height)],
          style,
        };
      }
      return out;
    `);

    const surfaceReports = [];
    let totalRef = 0;
    let totalMatched = 0;
    let totalMissing = 0;
    let totalTagDiff = 0;
    let totalClassDiff = 0;
    let totalStyleDiff = 0;

    for (const [surfaceName, refInfo] of Object.entries(bySurface)) {
      const rep = diffSurface(surfaceName, refInfo.testidNodes, liveNodes || {});
      surfaceReports.push(rep);
      totalRef += rep.refTestids;
      totalMatched += rep.matchedCount;
      totalMissing += rep.missingTestids.length;
      totalTagDiff += rep.tagMismatches.length;
      totalClassDiff += rep.classMismatches.length;
      totalStyleDiff += rep.styleMismatches.length;
    }

    const report = {
      checkedAt: new Date().toISOString(),
      liveUrl: args.url,
      ripDir: path.relative(ROOT, args.ripDir),
      totals: {
        surfaces: surfaceReports.length,
        refTestids: totalRef,
        matchedTestids: totalMatched,
        missingTestids: totalMissing,
        tagMismatches: totalTagDiff,
        classMismatches: totalClassDiff,
        styleMismatches: totalStyleDiff,
      },
      surfaces: surfaceReports,
    };
    fs.writeFileSync(args.report, JSON.stringify(report, null, 2));

    console.log(
      `[verify_dom_diff] url=${args.url} surfaces=${report.totals.surfaces} ref_testids=${totalRef} matched=${totalMatched} missing=${totalMissing} tag_diff=${totalTagDiff} class_diff=${totalClassDiff} style_diff=${totalStyleDiff}`
    );
    let printed = 0;
    for (const rep of surfaceReports) {
      for (const m of rep.missingTestids) {
        if (printed++ >= args.maxMismatches) break;
        console.log(`  MISSING [${rep.surface}] data-testid="${m.testid}" ref=<${m.refTag}> rect=${JSON.stringify(m.refRect)}`);
      }
      for (const t of rep.tagMismatches) {
        if (printed++ >= args.maxMismatches) break;
        console.log(`  TAG     [${rep.surface}] data-testid="${t.testid}" ref=<${t.refTag}> live=<${t.liveTag}>`);
      }
      for (const c of rep.classMismatches) {
        if (printed++ >= args.maxMismatches) break;
        console.log(
          `  CLASS   [${rep.surface}] data-testid="${c.testid}" missing=${JSON.stringify(c.missingClasses)} extra=${JSON.stringify(c.extraClasses)}`
        );
      }
      for (const s of rep.styleMismatches) {
        if (printed++ >= args.maxMismatches) break;
        console.log(`  STYLE   [${rep.surface}] data-testid="${s.testid}" keys=${Object.keys(s.diffs).join(",")}`);
      }
    }
    console.log(`[verify_dom_diff] report=${path.relative(ROOT, args.report)}`);
  } finally {
    if (cdp) cdp.close();
    try {
      browserProc.kill("SIGKILL");
    } catch {
      /* ignore */
    }
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  }
}

main().catch((err) => {
  console.error("[verify_dom_diff] ERROR:", err && err.stack ? err.stack : String(err));
  process.exit(1);
});
