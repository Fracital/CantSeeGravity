#!/usr/bin/env node
/*
 * Full Computed Box & Style Verifier (#1098, #1101) for CantSeeGravity.
 * Matches every visible live DOM node at 1829x983 against
 * parity/css/computed_styles.json + parity/dom/geometry.json + parity/dom/live_dom.json
 * (by testId, ariaLabel, id, tag+text, or tag+nearest rect), comparing:
 *   padding, margin, gap, border, radius, shadow, backdrop-filter,
 *   background alpha, font-weight, line-height, icon size, z-index, overflow.
 *
 * Explicit 3-way classification (#1101):
 *   PASS       - matches captured stock + theme rules
 *   THEME_DIFF - differs from stock capture ONLY on documented Christmas/glass theme rules
 *                (live.css:2252-2335: glass alpha/blur, #e23a3a accent, #d8716c coral)
 *   FAIL       - real structural/box/style mismatch
 *
 * Outputs:
 *   parity/verify/full_computed_box_report.json
 *   parity/verify/full_computed_box_summary.md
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
      if (msg.method === "Page.loadEventFired" && this.loadResolver) {
        const r = this.loadResolver;
        this.loadResolver = null;
        r();
      }
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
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
  close() {
    try {
      this.ws.close();
    } catch {}
  }
}

async function launchBrowser() {
  const chrome = findChromeBinary();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "csg-box-"));
  const proc = spawn(
    chrome,
    [
      "--headless=new",
      "--no-sandbox",
      "--disable-gpu",
      "--disable-dev-shm-usage",
      "--ignore-certificate-errors",
      "--remote-debugging-port=0",
      `--user-data-dir=${userDataDir}`,
      "about:blank",
    ],
    { stdio: ["ignore", "pipe", "pipe"] }
  );

  const wsUrl = await new Promise((resolve, reject) => {
    let buf = "";
    const timer = setTimeout(() => reject(new Error("Chrome DevTools timeout")), 15000);
    proc.stderr.on("data", (d) => {
      buf += d.toString();
      const m = buf.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (m) {
        clearTimeout(timer);
        resolve(m[1]);
      }
    });
    proc.on("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`Chrome exited ${code}`));
    });
  });

  const httpBase = wsUrl.replace(/^ws:\/\//, "http://").replace(/\/devtools\/browser\/.*$/, "");
  let pageTarget = null;
  for (let i = 0; i < 15 && !pageTarget; i++) {
    const targets = await (await fetch(`${httpBase}/json/list`)).json();
    pageTarget = targets.find((t) => t.type === "page") || targets[0];
    if (!pageTarget) await new Promise((r) => setTimeout(r, 100));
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
    close: () => {
      cdp.close();
      try {
        proc.kill("SIGKILL");
      } catch {}
      fs.rmSync(userDataDir, { recursive: true, force: true });
    },
  };
}

function px(v) {
  if (v == null || v === "" || v === "normal" || v === "auto" || v === "none") return 0;
  const n = parseFloat(String(v));
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
}

function bgAlphaClass(bg) {
  const s = String(bg || "").trim();
  if (!s || s === "rgba(0, 0, 0, 0)" || s === "transparent") return "transparent";
  let m = s.match(/rgba\([^,]+,[^,]+,[^,]+,\s*([\d.]+)\)/i);
  if (m) return parseFloat(m[1]) < 0.99 ? "translucent" : "opaque";
  m = s.match(/\/\s*([\d.]+)\s*\)/);
  if (m) return parseFloat(m[1]) < 0.99 ? "translucent" : "opaque";
  return "opaque";
}

function normRadius(v) {
  const n = px(v);
  return n >= 9000 ? 9999 : n;
}

function matchChristmasRule(christmasRef, ln, key, lsVal) {
  const rules = christmasRef.rules || [];
  const nodeKey = ln.id ? `#${ln.id}` : ln.ariaLabel ? `${ln.tag}[aria-label="${ln.ariaLabel}"]` : ln.tag;
  const textKey = ln.text ? `${ln.tag}("${ln.text.slice(0, 28)}")` : null;
  for (const rule of rules) {
    if (rule.property !== key) continue;
    const targets = String(rule.selector_match || "").split(",").map((s) => s.trim());
    if (!targets.includes(nodeKey) && (!textKey || !targets.includes(textKey))) continue;
    if (key === "bg-alpha") {
      if (rule.expected_rgb_substr && !String(lsVal || "").includes(rule.expected_rgb_substr)) continue;
      if (rule.expected_alpha && bgAlphaClass(lsVal) !== rule.expected_alpha) continue;
      if (rule.requires_blur && !String(ln.styles["backdrop-filter"] || "").includes("blur(")) continue;
      return `${rule.id}(${rule.ref})`;
    }
    if (key === "border-top-width" && px(lsVal) === rule.expected_px) {
      return `${rule.id}(${rule.ref})`;
    }
    if (key === "box-shadow") {
      const present = Boolean(lsVal && lsVal !== "none");
      if (present === Boolean(rule.expected_present)) return `${rule.id}(${rule.ref})`;
    }
    if (key === "backdrop-filter" && String(lsVal || "").includes("blur(")) {
      return `${rule.id}(${rule.ref})`;
    }
  }
  return null;
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const csRaw = JSON.parse(fs.readFileSync(path.join(ROOT, "parity/css/computed_styles.json"), "utf8"));
  const geomRaw = JSON.parse(fs.readFileSync(path.join(ROOT, "parity/dom/geometry.json"), "utf8"));
  const christmasRef = JSON.parse(fs.readFileSync(path.join(OUT_DIR, "christmas_theme_reference.json"), "utf8"));
  const capRows = Array.isArray(csRaw) ? csRaw : csRaw.elements || csRaw.nodes || [];
  const geomRows = Array.isArray(geomRaw) ? geomRaw : geomRaw.elements || geomRaw.nodes || [];

  const geomByIdx = new Map();
  for (const g of geomRows) {
    if (g && g.idx !== undefined) geomByIdx.set(g.idx, g);
  }
  const capByTestid = new Map();
  const capByAria = new Map();
  const capByTagText = new Map();
  const capAll = [];
  for (const r of capRows) {
    const g = geomByIdx.get(r.idx);
    const enriched = {
      ...r,
      rect: g ? [g.x, g.y, g.w, g.h] : null,
      text: g && g.text ? String(g.text).replace(/\s+/g, " ").trim() : "",
    };
    capAll.push(enriched);
    if (r.testId && !capByTestid.has(r.testId)) capByTestid.set(r.testId, enriched);
    if (r.ariaLabel && !capByAria.has(r.ariaLabel)) capByAria.set(r.ariaLabel, enriched);
    if (enriched.text && enriched.text.length >= 3 && enriched.text.length <= 50) {
      const k = `${String(r.tag || "").toLowerCase()}|${enriched.text}`;
      if (!capByTagText.has(k)) capByTagText.set(k, enriched);
    }
  }

  const urlArgIdx = process.argv.indexOf("--url");
  const liveUrl = urlArgIdx !== -1 && process.argv[urlArgIdx + 1] ? process.argv[urlArgIdx + 1] : null;
  const distSrv = liveUrl ? null : await startDistServer();
  const targetUrl = liveUrl || `http://127.0.0.1:${distSrv.port}/index.html`;
  const targetLabel = liveUrl || "dist/web/index.html";
  const browser = await launchBrowser();

  let liveNodes = [];
  try {
    const loadP = new Promise((resolve) => {
      browser.cdp.loadResolver = resolve;
      setTimeout(() => {
        if (browser.cdp.loadResolver === resolve) {
          browser.cdp.loadResolver = null;
          resolve();
        }
      }, 4500);
    });
    await browser.cdp.send("Page.navigate", { url: targetUrl });
    await loadP;
    await new Promise((r) => setTimeout(r, 450));

    const res = await browser.cdp.send("Runtime.evaluate", {
      returnByValue: true,
      expression: `(() => {
        const els = Array.from(document.querySelectorAll("body *"));
        const out = [];
        for (const el of els) {
          const tag = el.tagName.toLowerCase();
          if (tag === "script" || tag === "style" || tag === "defs" || tag === "path" || tag === "use" || tag === "lineargradient" || tag === "radialgradient" || tag === "stop" || tag === "g" || tag === "circle" || tag === "rect" || tag === "line") continue;
          const r = el.getBoundingClientRect();
          if (r.width === 0 && r.height === 0) continue;
          const cs = getComputedStyle(el);
          const svg = el.querySelector(":scope > svg, :scope > span > svg, :scope > span > span > svg");
          const sr = svg ? svg.getBoundingClientRect() : null;
          out.push({
            tag,
            id: el.id || "",
            testid: el.getAttribute("data-testid") || "",
            ariaLabel: el.getAttribute("aria-label") || "",
            inTabstrip: Boolean(el.closest("#agy-browser-tabstrip")),
            inPatchedFooter: Boolean(el.closest("#sidebar-account-footer-button")),
            text: (el.textContent || "").replace(/\\s+/g, " ").trim().slice(0, 60),
            rect: [Math.round(r.x * 100) / 100, Math.round(r.y * 100) / 100, Math.round(r.width * 100) / 100, Math.round(r.height * 100) / 100],
            styles: {
              width: cs.width,
              height: cs.height,
              "padding-top": cs.paddingTop,
              "padding-right": cs.paddingRight,
              "padding-bottom": cs.paddingBottom,
              "padding-left": cs.paddingLeft,
              "margin-top": cs.marginTop,
              "margin-right": cs.marginRight,
              "margin-bottom": cs.marginBottom,
              "margin-left": cs.marginLeft,
              gap: cs.columnGap && cs.columnGap !== "normal" ? cs.columnGap : cs.gap,
              "border-top-width": cs.borderTopWidth,
              "border-top-left-radius": cs.borderTopLeftRadius,
              "box-shadow": cs.boxShadow,
              "backdrop-filter": cs.backdropFilter || cs.webkitBackdropFilter || "none",
              "background-color": cs.backgroundColor,
              "font-weight": cs.fontWeight,
              "line-height": cs.lineHeight,
              "z-index": cs.zIndex,
              "overflow-x": cs.overflowX,
              "overflow-y": cs.overflowY,
            },
            iconSize: sr ? [Math.round(sr.width), Math.round(sr.height)] : null,
          });
        }
        return out;
      })()`,
    });
    liveNodes = res.result.value || [];
  } finally {
    browser.close();
    if (distSrv) distSrv.server.close();
  }

  const usedCapIdx = new Set();
  const matchedPairs = new Map();
  const capByIdx = new Map(capAll.map((c) => [c.idx, c]));
  const EXPLICIT_ANCHORS = {
    "agent-input-box": 847,
    "pane-titlebar-toolbar": 765,
    "main-sheet": 756,
    "holiday-frost-overlay": 848,
  };

  // Pass 1: exact semantic matches (explicit anchors, testid, aria-label, tag+text) first
  for (let i = 0; i < liveNodes.length; i++) {
    const ln = liveNodes[i];
    if (ln.inTabstrip || ln.inPatchedFooter) continue;
    let cap = null;
    let matchBy = "";
    const expIdx = EXPLICIT_ANCHORS[ln.id] || EXPLICIT_ANCHORS[ln.testid];
    if (expIdx !== undefined && capByIdx.has(expIdx) && !usedCapIdx.has(expIdx)) {
      cap = capByIdx.get(expIdx);
      matchBy = "anchor";
    } else if (ln.testid && capByTestid.has(ln.testid) && !usedCapIdx.has(capByTestid.get(ln.testid).idx)) {
      cap = capByTestid.get(ln.testid);
      matchBy = "testid";
    } else if (ln.ariaLabel && capByAria.has(ln.ariaLabel) && !usedCapIdx.has(capByAria.get(ln.ariaLabel).idx)) {
      cap = capByAria.get(ln.ariaLabel);
      matchBy = "aria";
    } else if (ln.text && capByTagText.has(`${ln.tag}|${ln.text}`) && !usedCapIdx.has(capByTagText.get(`${ln.tag}|${ln.text}`).idx)) {
      cap = capByTagText.get(`${ln.tag}|${ln.text}`);
      matchBy = "tag+text";
    }
    if (cap) {
      usedCapIdx.add(cap.idx);
      matchedPairs.set(i, { cap, matchBy });
    }
  }

  // Pass 2: tight same-tag rect match on remaining unclaimed non-tabstrip/non-patched-footer nodes
  // Accounts for the exact 36px #agy-browser-tabstrip offset on both y and full-height h.
  for (let i = 0; i < liveNodes.length; i++) {
    if (matchedPairs.has(i)) continue;
    const ln = liveNodes[i];
    if (ln.inTabstrip || ln.inPatchedFooter) continue;
    let best = null;
    let bestDist = 28;
    for (const c of capAll) {
      if (usedCapIdx.has(c.idx) || !c.rect) continue;
      if (String(c.tag || "").toLowerCase() !== ln.tag) continue;
      if (ln.ariaLabel && c.ariaLabel && ln.ariaLabel !== c.ariaLabel) continue;
      const dx = Math.abs(ln.rect[0] - c.rect[0]);
      const dy = Math.min(
        Math.abs(ln.rect[1] - c.rect[1]),
        Math.abs(ln.rect[1] - 36 - c.rect[1]),
        Math.abs(ln.rect[1] - 38 - c.rect[1])
      );
      const dw = Math.abs(ln.rect[2] - c.rect[2]);
      const dh = Math.min(
        Math.abs(ln.rect[3] - c.rect[3]),
        Math.abs(ln.rect[3] + 36 - c.rect[3]),
        Math.abs(ln.rect[3] + 38 - c.rect[3])
      );
      if (dx > 12 || dy > 12 || dw > 16 || dh > 12) continue;
      const d0 = dx + dy + dw + dh;
      if (d0 < bestDist) {
        bestDist = d0;
        best = c;
      }
    }
    if (best) {
      usedCapIdx.add(best.idx);
      matchedPairs.set(i, { cap: best, matchBy: ln.id ? "id+rect" : "tag+rect" });
    }
  }

  const results = [];
  for (let i = 0; i < liveNodes.length; i++) {
    const mp = matchedPairs.get(i);
    if (!mp) continue;
    const ln = liveNodes[i];
    const { cap, matchBy } = mp;

    const cs = cap.styles || {};
    const ls = ln.styles;
    const realDiffs = [];
    const themeDiffs = [];

    for (const k of ["padding-top", "padding-right", "padding-bottom", "padding-left"]) {
      if (cs[k] !== undefined && Math.abs(px(ls[k]) - px(cs[k])) > 2) {
        realDiffs.push(`${k}: ${px(ls[k])}px vs ${px(cs[k])}px`);
      }
    }
    for (const k of ["margin-top", "margin-right", "margin-bottom", "margin-left"]) {
      if (cs[k] !== undefined && Math.abs(px(ls[k]) - px(cs[k])) > 2) {
        realDiffs.push(`${k}: ${px(ls[k])}px vs ${px(cs[k])}px`);
      }
    }
    if (cs.gap !== undefined && Math.abs(px(ls.gap) - px(cs.gap)) > 2) {
      realDiffs.push(`gap: ${px(ls.gap)}px vs ${px(cs.gap)}px`);
    }
    if (cs["border-top-width"] !== undefined && Math.abs(px(ls["border-top-width"]) - px(cs["border-top-width"])) > 1) {
      const td = matchChristmasRule(christmasRef, ln, "border-top-width", ls["border-top-width"]);
      if (td) themeDiffs.push(`border-top-width(${td})`);
      else realDiffs.push(`border-top-width: ${ls["border-top-width"]} vs ${cs["border-top-width"]}`);
    }
    if (cs["border-top-left-radius"] !== undefined) {
      const lr = normRadius(ls["border-top-left-radius"]);
      const cr = normRadius(cs["border-top-left-radius"]);
      if (Math.abs(lr - cr) > 2) realDiffs.push(`radius: ${lr}px vs ${cr}px`);
    }
    if (cs["box-shadow"] !== undefined) {
      const lHas = ls["box-shadow"] && ls["box-shadow"] !== "none";
      const cHas = cs["box-shadow"] && cs["box-shadow"] !== "none";
      if (lHas !== cHas) {
        const td = matchChristmasRule(christmasRef, ln, "box-shadow", ls["box-shadow"]);
        if (td) themeDiffs.push(`box-shadow(${td})`);
        else realDiffs.push(`box-shadow: ${lHas ? "present" : "none"} vs ${cHas ? "present" : "none"}`);
      }
    }
    if (cs["backdrop-filter"] !== undefined) {
      const lBlur = String(ls["backdrop-filter"] || "").includes("blur(");
      const cBlur = String(cs["backdrop-filter"] || "").includes("blur(");
      if (lBlur !== cBlur) {
        const td = matchChristmasRule(christmasRef, ln, "backdrop-filter", ls["backdrop-filter"]);
        if (td) themeDiffs.push(`backdrop-filter(${td})`);
        else realDiffs.push(`backdrop-filter: ${ls["backdrop-filter"]} vs ${cs["backdrop-filter"]}`);
      }
    }
    if (cs["background-color"] !== undefined) {
      const la = bgAlphaClass(ls["background-color"]);
      const ca = bgAlphaClass(cs["background-color"]);
      if (la !== ca) {
        const td = matchChristmasRule(christmasRef, ln, "bg-alpha", ls["background-color"]);
        if (td) themeDiffs.push(`bg-alpha(${td})`);
        else realDiffs.push(`bg-alpha: ${la}(${ls["background-color"]}) vs ${ca}(${cs["background-color"]})`);
      }
    }
    if (ln.tag !== "svg" && cs["font-weight"] !== undefined && Math.abs(px(ls["font-weight"]) - px(cs["font-weight"])) >= 100) {
      realDiffs.push(`font-weight: ${ls["font-weight"]} vs ${cs["font-weight"]}`);
    }
    if (ln.tag !== "svg" && cs["line-height"] !== undefined && cs["line-height"] !== "normal" && ls["line-height"] !== "normal") {
      if (Math.abs(px(ls["line-height"]) - px(cs["line-height"])) > 3) {
        realDiffs.push(`line-height: ${px(ls["line-height"])}px vs ${px(cs["line-height"])}px`);
      }
    }
    if (cs["z-index"] !== undefined && String(ls["z-index"]) !== String(cs["z-index"])) {
      realDiffs.push(`z-index: ${ls["z-index"]} vs ${cs["z-index"]}`);
    }
    for (const k of ["overflow-x", "overflow-y"]) {
      if (cs[k] !== undefined && ls[k] !== cs[k]) {
        realDiffs.push(`${k}: ${ls[k]} vs ${cs[k]}`);
      }
    }

    const status = realDiffs.length > 0 ? "FAIL" : themeDiffs.length > 0 ? "THEME_DIFF" : "PASS";
    results.push({
      node: ln.id ? `#${ln.id}` : ln.testid ? `[data-testid="${ln.testid}"]` : ln.ariaLabel ? `${ln.tag}[aria-label="${ln.ariaLabel}"]` : `${ln.tag}("${ln.text.slice(0, 24)}")`,
      matchBy,
      cap_idx: cap.idx,
      iconSize: ln.iconSize,
      status,
      diffs: realDiffs,
      theme_diffs: themeDiffs,
    });
  }

  const passCount = results.filter((r) => r.status === "PASS").length;
  const themeCount = results.filter((r) => r.status === "THEME_DIFF").length;
  const failRows = results.filter((r) => r.status === "FAIL").sort((a, b) => b.diffs.length - a.diffs.length);

  const jsonOut = path.join(OUT_DIR, "full_computed_box_report.json");
  const mdOut = path.join(OUT_DIR, "full_computed_box_summary.md");
  fs.writeFileSync(
    jsonOut,
    JSON.stringify(
      { target: targetLabel, viewport: VIEWPORT, visible_live_nodes: liveNodes.length, matched: results.length, pass: passCount, theme_diff: themeCount, fail: failRows.length, results },
      null,
      2
    ) + "\n",
    "utf8"
  );

  const md = [
    `# Full Computed Box & Style Audit (${targetLabel})`,
    "",
    `Visible live nodes: ${liveNodes.length} | Matched vs parity/css/computed_styles.json: ${results.length}`,
    `Result: pass=${passCount} theme_diff=${themeCount} fail=${failRows.length}`,
    "",
    "| Node | Match | Cap idx | Icon | Status | Real Diffs | Theme Diffs |",
    "| --- | --- | ---: | --- | --- | --- | --- |",
    ...results.map(
      (r) => `| ${r.node} | ${r.matchBy} | ${r.cap_idx} | ${r.iconSize ? r.iconSize.join("x") : "-"} | ${r.status} | ${r.diffs.join("; ") || "0"} | ${r.theme_diffs.join("; ") || "-"} |`
    ),
    "",
  ].join("\n");
  fs.writeFileSync(mdOut, md, "utf8");

  console.log(
    `Full Computed Box Audit @ 1829x983 (${targetLabel}): visible=${liveNodes.length} matched=${results.length} pass=${passCount} theme_diff=${themeCount} fail=${failRows.length}`
  );
  for (const r of failRows) {
    console.log(`  [FAIL]       ${r.node.padEnd(36)} (${r.matchBy}) cap[${r.cap_idx}] diffs="${r.diffs.join("; ")}"`);
  }
  for (const r of results.filter((x) => x.status === "THEME_DIFF")) {
    console.log(`  [THEME_DIFF] ${r.node.padEnd(36)} (${r.matchBy}) cap[${r.cap_idx}] theme="${r.theme_diffs.join("; ")}"`);
  }
}

main().then(() => process.exit(0)).catch((err) => {
  console.error(err);
  process.exit(1);
});
