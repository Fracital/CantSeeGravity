#!/usr/bin/env node
/**
 * Computed-style atom parity harness comparing Darkmatter against
 * real Antigravity snapshots in parity/dom/live_rip/*.json (1829x983).
 *
 * Modes:
 *   --hist / --offline   Compare CSS tokens (shell_append.css, bundle.css)
 *                        against live_rip computed-style histograms.
 *   (default)            Launch headless Chromium/Chrome via CDP against
 *                        --url <url> or an ephemeral static server for dist/web/
 *                        at 1829x983 and diff computed styles per surface.
 *
 * Zero external dependencies. Plain ASCII output. Exits non-zero if diffs > 0.
 */

import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import http from "node:http";
import { spawn, execFileSync } from "node:child_process";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const LIVE_RIP_INDEX = path.join(ROOT, "parity/dom/live_rip/index.json");
const SHELL_APPEND_CSS = path.join(ROOT, "web/ui/shell/shell_append.css");
const BUNDLE_CSS = path.join(ROOT, "dist/web/assets/css/bundle.css");
const DIST_WEB = path.join(ROOT, "dist/web");

const DEFAULT_VIEWPORT = { width: 1829, height: 983 };

const ATOM_PROPS = [
  "fontFamily",
  "fontWeight",
  "fontSize",
  "lineHeight",
  "letterSpacing",
  "padding",
  "margin",
  "gap",
  "borderRadius",
  "color",
  "height",
  "alignItems",
];

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".wasm": "application/wasm",
  ".webmanifest": "application/manifest+json",
};

function parseArgs(argv) {
  const opts = {
    mode: "cdp",
    url: null,
    chrome: null,
    surfaces: null,
    json: false,
    help: false,
    maxOffenders: 20,
    timeoutMs: 30000,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--hist" || a === "--offline") {
      opts.mode = "hist";
    } else if (a === "--url" && i + 1 < argv.length) {
      opts.url = argv[++i];
    } else if (a.startsWith("--url=")) {
      opts.url = a.slice("--url=".length);
    } else if (a === "--chrome" && i + 1 < argv.length) {
      opts.chrome = argv[++i];
    } else if (a.startsWith("--chrome=")) {
      opts.chrome = a.slice("--chrome=".length);
    } else if (a === "--surface" && i + 1 < argv.length) {
      opts.surfaces = argv[++i].split(",").map((s) => s.trim()).filter(Boolean);
    } else if (a.startsWith("--surface=")) {
      opts.surfaces = a.slice("--surface=".length).split(",").map((s) => s.trim()).filter(Boolean);
    } else if (a === "--max-offenders" && i + 1 < argv.length) {
      opts.maxOffenders = Math.max(1, Number(argv[++i]) || 20);
    } else if (a === "--timeout" && i + 1 < argv.length) {
      opts.timeoutMs = Math.max(1000, Number(argv[++i]) || 30000);
    } else if (a === "--json") {
      opts.json = true;
    } else if (a === "--help" || a === "-h") {
      opts.help = true;
    }
  }
  return opts;
}

function printUsage() {
  console.log(
    [
      "Usage: node tests/test_atom_parity.mjs [options]",
      "",
      "Options:",
      "  --hist, --offline        Compare CSS tokens vs live_rip histograms (no browser)",
      "  --url <url>              Target URL for CDP mode (default: serve dist/web/)",
      "  --chrome <path>          Path to Chrome/Chromium binary",
      "  --surface <a,b>          Filter to named surfaces",
      "  --max-offenders <n>      Limit offender rows printed (default: 20)",
      "  --timeout <ms>           CDP/page timeout in ms (default: 30000)",
      "  --json                   Output JSON summary instead of text tables",
      "  --help, -h               Show this help",
    ].join("\n")
  );
}

function normalizeFontFirst(ff) {
  if (!ff) return "";
  return String(ff).split(",")[0].replace(/["']/g, "").trim();
}

function normalizeValue(prop, val) {
  if (val === undefined || val === null) return "";
  const s = String(val).trim();
  if (prop === "fontFamily") {
    return s
      .split(",")
      .map((part) => part.replace(/["']/g, "").trim().toLowerCase())
      .filter(Boolean)
      .join(", ");
  }
  if (prop === "height" || prop === "padding" || prop === "margin" || prop === "gap" || prop === "borderRadius" || prop === "fontSize" || prop === "lineHeight" || prop === "letterSpacing") {
    return s.replace(/(-?\d+(?:\.\d+)?)px/g, (_, num) => {
      const n = Number(num);
      return `${Number.isInteger(n) ? n : Number(n.toFixed(1))}px`;
    });
  }
  return s.replace(/\s+/g, " ");
}

function loadLiveRip(surfaceFilter) {
  if (!fs.existsSync(LIVE_RIP_INDEX)) {
    throw new Error(`Missing live_rip index: ${LIVE_RIP_INDEX}`);
  }
  const index = JSON.parse(fs.readFileSync(LIVE_RIP_INDEX, "utf8"));
  const viewport = index.viewport || DEFAULT_VIEWPORT;
  const lsVersion = index.source?.lsVersion || "unknown";
  const surfaces = [];
  for (const entry of index.surfaces || []) {
    if (surfaceFilter && !surfaceFilter.includes(entry.surface)) continue;
    const jsonPath = path.join(ROOT, entry.jsonPath);
    if (!fs.existsSync(jsonPath)) {
      surfaces.push({
        surface: entry.surface,
        jsonPath: entry.jsonPath,
        missing: true,
        matchedRoots: 0,
        items: [],
      });
      continue;
    }
    const data = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
    surfaces.push({
      surface: entry.surface,
      jsonPath: entry.jsonPath,
      missing: false,
      matchedRoots: data.matchedRoots ?? (data.items ? data.items.length : 0),
      items: data.items || [],
    });
  }
  return { index, viewport, lsVersion, surfaces };
}

function extractCssTokens(cssText) {
  const tokens = new Map();
  const re = /--([a-zA-Z0-9_-]+)\s*:\s*([^;{}]+);/g;
  let m;
  while ((m = re.exec(cssText)) !== null) {
    const key = `--${m[1]}`;
    const val = m[2].replace(/\/\*[\s\S]*?\*\//g, "").trim();
    if (!tokens.has(key)) tokens.set(key, []);
    const arr = tokens.get(key);
    if (!arr.includes(val)) arr.push(val);
  }
  return tokens;
}

function resolvePxToken(raw, tokens) {
  if (!raw) return null;
  const pxMatch = /^(\d+(?:\.\d+)?)px$/.exec(raw.trim());
  if (pxMatch) return Number(pxMatch[1]);
  const remMatch = /(\d+(?:\.\d+)?)rem/.exec(raw);
  if (remMatch) return Number((Number(remMatch[1]) * 16).toFixed(2));
  const varMatch = /var\(\s*(--[a-zA-Z0-9_-]+)/.exec(raw);
  if (varMatch && tokens.has(varMatch[1])) {
    const vals = tokens.get(varMatch[1]);
    return resolvePxToken(vals[vals.length - 1], tokens);
  }
  return null;
}

function buildHistogram(surfaces) {
  const global = {
    fontWeight: new Map(),
    fontSize: new Map(),
    fontFamily: new Map(),
  };
  const perSurface = [];

  for (const s of surfaces) {
    const fw = new Map();
    const fsMap = new Map();
    const ff = new Map();
    let nodes = 0;

    for (const item of s.items) {
      for (const n of item.nodes || []) {
        if (!n.style) continue;
        nodes++;
        const w = String(n.style.fontWeight || "").trim();
        const z = normalizeValue("fontSize", n.style.fontSize || "");
        const f = normalizeFontFirst(n.style.fontFamily || "");
        if (w) {
          fw.set(w, (fw.get(w) || 0) + 1);
          global.fontWeight.set(w, (global.fontWeight.get(w) || 0) + 1);
        }
        if (z) {
          fsMap.set(z, (fsMap.get(z) || 0) + 1);
          global.fontSize.set(z, (global.fontSize.get(z) || 0) + 1);
        }
        if (f) {
          ff.set(f, (ff.get(f) || 0) + 1);
          global.fontFamily.set(f, (global.fontFamily.get(f) || 0) + 1);
        }
      }
    }

    perSurface.push({
      surface: s.surface,
      matchedRoots: s.matchedRoots,
      nodes,
      fontWeight: fw,
      fontSize: fsMap,
      fontFamily: ff,
    });
  }

  return { global, perSurface };
}

function topEntries(map, limit = 4) {
  return [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit);
}

function fmtTop(map, limit = 3) {
  return topEntries(map, limit)
    .map(([v, c]) => `${v}:${c}`)
    .join(", ");
}

function dominant(map) {
  const top = topEntries(map, 1);
  return top.length ? top[0][0] : null;
}

function padRight(str, width) {
  const s = String(str);
  return s.length >= width ? s : s + " ".repeat(width - s.length);
}

function padLeft(str, width) {
  const s = String(str);
  return s.length >= width ? s : " ".repeat(width - s.length) + s;
}

function runHistMode(opts) {
  const rip = loadLiveRip(opts.surfaces);
  const hist = buildHistogram(rip.surfaces);

  const shellText = fs.existsSync(SHELL_APPEND_CSS)
    ? fs.readFileSync(SHELL_APPEND_CSS, "utf8")
    : "";
  const bundleText = fs.existsSync(BUNDLE_CSS)
    ? fs.readFileSync(BUNDLE_CSS, "utf8")
    : "";

  const shellTokens = extractCssTokens(shellText);
  const bundleTokens = extractCssTokens(bundleText);

  const offenders = [];
  const tokenChecks = [];

  const getShellLast = (k) => {
    const arr = shellTokens.get(k);
    return arr ? arr[arr.length - 1] : null;
  };
  const getBundleAll = (k) => bundleTokens.get(k) || [];

  // 1. Check font-weight tokens in shell_append.css vs live_rip & bundle.css
  const realPrimaryWeight = dominant(hist.global.fontWeight) || "350";
  const weightTokenMap = [
    { token: "--font-weight-light", real: "250", label: "light" },
    { token: "--font-weight-normal", real: realPrimaryWeight, label: "normal" },
    { token: "--font-weight-medium", real: "450", label: "medium" },
    { token: "--font-weight-semibold", real: "550", label: "semibold" },
    { token: "--font-weight-bold", real: "650", label: "bold" },
    { token: "--font-weight-black", real: "850", label: "black" },
  ];

  for (const wt of weightTokenMap) {
    const shellVal = getShellLast(wt.token);
    const bundleVals = getBundleAll(wt.token);
    const bundleHasReal = bundleVals.includes(wt.real);
    const realCount = hist.global.fontWeight.get(wt.real) || 0;
    const shellCount = shellVal ? hist.global.fontWeight.get(shellVal) || 0 : 0;
    const ok = shellVal === wt.real;

    tokenChecks.push({
      scope: "shell_append.css",
      token: wt.token,
      actual: shellVal ?? "(unset)",
      expected: wt.real,
      bundleValues: bundleVals.join(" | ") || "(unset)",
      ok,
      detail: bundleHasReal
        ? `live_rip ${wt.real}:${realCount} vs ${shellVal}:${shellCount}`
        : `bundle=${bundleVals.join("|") || "unset"}`,
    });

    if (!ok && shellVal !== null) {
      offenders.push({
        surface: "tokens:global",
        selector: ":root",
        prop: wt.token,
        expected: `${wt.real} (bundle has ${wt.real}, live_rip count=${realCount})`,
        actual: `${shellVal} (shell_append.css overrides bundle, live_rip count=${shellCount})`,
        severity: realCount >= 100 ? "HIGH" : "MED",
      });
    }
  }

  // 2. Check typography scale tokens (--dm-text-*, --text-*) vs live_rip & bundle.css
  const realBaseSize = dominant(hist.global.fontSize) || "14px";
  const sizeChecks = [
    { token: "--dm-text-xs", compareBundle: "--text-xs", expectedBundlePx: 11, liveKey: "11px" },
    { token: "--dm-text-sm", compareBundle: "--text-sm", expectedBundlePx: 12, liveKey: "12px" },
    { token: "--dm-text-base", compareBundle: "--text-base", expectedBundlePx: 14, liveKey: realBaseSize },
  ];

  for (const sc of sizeChecks) {
    const shellRaw = getShellLast(sc.token);
    const shellPx = resolvePxToken(shellRaw, shellTokens);
    const bundleVals = getBundleAll(sc.compareBundle);
    const bundlePx = bundleVals.length
      ? resolvePxToken(bundleVals[bundleVals.length - 1], bundleTokens)
      : sc.expectedBundlePx;
    const expectedPx = bundlePx ?? sc.expectedBundlePx;
    const ok = shellPx === expectedPx;

    const live12 = hist.global.fontSize.get("12px") || 0;
    const live13 = hist.global.fontSize.get("13px") || 0;
    const live14 = hist.global.fontSize.get("14px") || 0;
    const live11 = hist.global.fontSize.get("11px") || 0;

    tokenChecks.push({
      scope: "shell_append.css",
      token: sc.token,
      actual: shellRaw ?? "(unset)",
      expected: `${expectedPx}px`,
      bundleValues: bundleVals.join(" | ") || "(unset)",
      ok,
      detail: `live_rip 11px:${live11}, 12px:${live12}, 13px:${live13}, 14px:${live14}`,
    });

    if (!ok && shellRaw !== null) {
      offenders.push({
        surface: "tokens:global",
        selector: ":root",
        prop: sc.token,
        expected: `${expectedPx}px (matches bundle ${sc.compareBundle})`,
        actual: `${shellRaw} (live_rip 14px:${live14}, 12px:${live12}, 13px:${live13}, 11px:${live11})`,
        severity: "HIGH",
      });
    }
  }

  // 3. Check --font-sans first family vs dominant live_rip fontFamily
  const shellSans = getShellLast("--font-sans");
  const shellFirstFont = normalizeFontFirst(shellSans || "");
  const realTopFont = dominant(hist.global.fontFamily) || "Google Sans Flex";
  const sansOk = shellFirstFont === realTopFont;
  tokenChecks.push({
    scope: "shell_append.css",
    token: "--font-sans[0]",
    actual: shellFirstFont || "(unset)",
    expected: realTopFont,
    bundleValues: getBundleAll("--font-sans").map(normalizeFontFirst).join(" | ") || "(unset)",
    ok: sansOk,
    detail: `live_rip ${fmtTop(hist.global.fontFamily, 3)}`,
  });
  if (!sansOk) {
    offenders.push({
      surface: "tokens:global",
      selector: ":root",
      prop: "--font-sans[0]",
      expected: realTopFont,
      actual: shellFirstFont || "(unset)",
      severity: "HIGH",
    });
  }

  // 4. Per-surface checks against shell tokens (highlights e.g. profile_dropdown
  //    using Google Sans 13px/400 vs Google Sans Flex 14px/350, menu surfaces using 13px/350, etc.)
  const surfaceRows = [];
  let surfaceDiffCount = 0;

  for (const s of hist.perSurface) {
    if (s.nodes === 0) {
      surfaceRows.push({
        surface: s.surface,
        nodes: 0,
        diffs: 0,
        status: "SKIP",
        topWeight: "-",
        topSize: "-",
        topFamily: "-",
      });
      continue;
    }

    const diffs = [];
    const topW = dominant(s.fontWeight);
    const topS = dominant(s.fontSize);
    const topF = dominant(s.fontFamily);
    const shellNormalW = getShellLast("--font-weight-normal") || "400";
    const shellBaseS = getShellLast("--dm-text-base") || "14px";
    const shellSmS = getShellLast("--dm-text-sm") || "13px";

    if (topW && topW !== shellNormalW) {
      diffs.push({
        surface: s.surface,
        selector: `[surface:${s.surface}]`,
        prop: "fontWeight(dom)",
        expected: `${topW} (${s.fontWeight.get(topW)}/${s.nodes} nodes)`,
        actual: `--font-weight-normal=${shellNormalW}`,
        severity: s.fontWeight.get(topW) >= 100 ? "HIGH" : "MED",
      });
    }

    if (topF && topF !== shellFirstFont) {
      diffs.push({
        surface: s.surface,
        selector: `[surface:${s.surface}]`,
        prop: "fontFamily(dom)",
        expected: `${topF} (${s.fontFamily.get(topF)}/${s.nodes} nodes)`,
        actual: `--font-sans[0]=${shellFirstFont}`,
        severity: "MED",
      });
    }

    if (topS && topS !== shellBaseS) {
      const note =
        topS === shellSmS
          ? `matches --dm-text-sm=${shellSmS}, differs from --dm-text-base=${shellBaseS}`
          : `differs from --dm-text-base=${shellBaseS} and --dm-text-sm=${shellSmS}`;
      diffs.push({
        surface: s.surface,
        selector: `[surface:${s.surface}]`,
        prop: "fontSize(dom)",
        expected: `${topS} (${s.fontSize.get(topS)}/${s.nodes} nodes)`,
        actual: note,
        severity: s.surface === "profile_dropdown" ? "HIGH" : "LOW",
      });
    }

    // Specific check: profile_dropdown carries 13px/400 Google Sans (not 350 Google Sans Flex)
    if (s.surface === "profile_dropdown") {
      const c400 = s.fontWeight.get("400") || 0;
      const c350 = s.fontWeight.get("350") || 0;
      const c13 = s.fontSize.get("13px") || 0;
      const cGS = s.fontFamily.get("Google Sans") || 0;
      if (cGS > 0 || c400 > c350 || c13 > 0) {
        offenders.push({
          surface: "profile_dropdown",
          selector: "#agy-account-menu",
          prop: "fontFamily/size/weight",
          expected: `Google Sans:${cGS}, 13px:${c13}, 400:${c400} (350:${c350})`,
          actual: `token defaults: ${shellFirstFont}, ${shellBaseS}/${shellSmS}, ${shellNormalW}`,
          severity: "INFO",
        });
      }
    }

    surfaceDiffCount += diffs.length;
    for (const d of diffs) offenders.push(d);

    surfaceRows.push({
      surface: s.surface,
      nodes: s.nodes,
      diffs: diffs.length,
      status: diffs.length === 0 ? "PASS" : "DIFF",
      topWeight: fmtTop(s.fontWeight, 3),
      topSize: fmtTop(s.fontSize, 3),
      topFamily: fmtTop(s.fontFamily, 2),
    });
  }

  const tokenDiffs = tokenChecks.filter((c) => !c.ok).length;
  const totalDiffs = tokenDiffs + surfaceDiffCount;

  if (opts.json) {
    console.log(
      JSON.stringify(
        {
          mode: "hist",
          lsVersion: rip.lsVersion,
          viewport: rip.viewport,
          totalDiffs,
          tokenDiffs,
          surfaceDiffs: surfaceDiffCount,
          tokenChecks,
          surfaces: surfaceRows,
          offenders: offenders.slice(0, opts.maxOffenders),
        },
        null,
        2
      )
    );
    return totalDiffs > 0 ? 1 : 0;
  }

  console.log(
    `[atom-parity] mode=hist lsVersion=${rip.lsVersion} viewport=${rip.viewport.width}x${rip.viewport.height}`
  );
  console.log(
    `[atom-parity] sources: web/ui/shell/shell_append.css, dist/web/assets/css/bundle.css, parity/dom/live_rip/*.json`
  );
  console.log("");
  console.log("Token checks:");
  console.log(
    `  ${padRight("TOKEN", 24)} ${padRight("SHELL", 18)} ${padRight("EXPECTED", 18)} ${padRight("STATUS", 6)} DETAIL`
  );
  for (const c of tokenChecks) {
    console.log(
      `  ${padRight(c.token, 24)} ${padRight(c.actual, 18)} ${padRight(c.expected, 18)} ${padRight(
        c.ok ? "PASS" : "DIFF",
        6
      )} ${c.detail}`
    );
  }

  console.log("");
  console.log("Per-surface histograms:");
  console.log(
    `  ${padRight("SURFACE", 20)} ${padLeft("NODES", 5)} ${padLeft("DIFFS", 5)} ${padRight("STATUS", 6)} ${padRight("FONT_WEIGHT", 30)} ${padRight("FONT_SIZE", 26)} FONT_FAMILY`
  );
  for (const r of surfaceRows) {
    console.log(
      `  ${padRight(r.surface, 20)} ${padLeft(r.nodes, 5)} ${padLeft(r.diffs, 5)} ${padRight(
        r.status,
        6
      )} ${padRight(r.topWeight, 30)} ${padRight(r.topSize, 26)} ${r.topFamily}`
    );
  }

  console.log("");
  console.log(`Top offenders (showing ${Math.min(offenders.length, opts.maxOffenders)} of ${offenders.length}):`);
  for (const o of offenders.slice(0, opts.maxOffenders)) {
    console.log(
      `  [${padRight(o.severity, 4)}] ${o.surface} ${o.selector} ${o.prop}: expected=${o.expected} | actual=${o.actual}`
    );
  }

  console.log("");
  console.log(
    `[atom-parity] result=${totalDiffs === 0 ? "PASS" : "FAIL"} totalDiffs=${totalDiffs} tokenDiffs=${tokenDiffs} surfaceDiffs=${surfaceDiffCount}`
  );
  return totalDiffs > 0 ? 1 : 0;
}

function detectChromeBinary(explicit) {
  if (explicit) {
    if (fs.existsSync(explicit)) return explicit;
    throw new Error(`Chrome binary not found: ${explicit}`);
  }
  const candidates = [
    "chromium",
    "chromium-browser",
    "google-chrome",
    "google-chrome-stable",
    "brave-browser",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/usr/bin/google-chrome",
    "/usr/bin/brave-browser",
  ];
  for (const c of candidates) {
    if (c.startsWith("/")) {
      if (fs.existsSync(c)) return c;
      continue;
    }
    try {
      const found = execFileSync("which", [c], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
      if (found) return found.split("\n")[0];
    } catch {
      // ignore missing binary
    }
  }
  return null;
}

function startStaticServer(dir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || "/").split("?")[0];
      let filePath = path.join(dir, decodeURIComponent(urlPath === "/" ? "/index.html" : urlPath));
      if (!filePath.startsWith(dir)) {
        res.writeHead(403);
        res.end("Forbidden");
        return;
      }
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(dir, "index.html");
      }
      try {
        const data = fs.readFileSync(filePath);
        const ext = path.extname(filePath).toLowerCase();
        res.writeHead(200, { "Content-Type": MIME_TYPES[ext] || "application/octet-stream" });
        res.end(data);
      } catch (err) {
        res.writeHead(404);
        res.end(String(err.message));
      }
    });
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({ server, url: `http://127.0.0.1:${addr.port}/` });
    });
  });
}

async function fetchJson(url, timeoutMs = 5000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function waitForDevTools(port, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const targets = await fetchJson(`http://127.0.0.1:${port}/json/list`, 2000);
      const page = targets.find((t) => t.type === "page" && t.webSocketDebuggerUrl);
      if (page) return page.webSocketDebuggerUrl;
    } catch {
      // retry until Chrome binds debugging port
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Timed out waiting for CDP endpoint on port ${port}`);
}

class CdpClient {
  constructor(wsUrl, timeoutMs = 15000) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.timeoutMs = timeoutMs;
  }

  open() {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("CDP WebSocket open timeout")), this.timeoutMs);
      this.ws.addEventListener("open", () => {
        clearTimeout(timer);
        resolve();
      });
      this.ws.addEventListener("error", (err) => {
        clearTimeout(timer);
        reject(new Error(`CDP WebSocket error: ${err.message || err}`));
      });
      this.ws.addEventListener("message", (event) => {
        try {
          const msg = JSON.parse(String(event.data));
          if (msg.id && this.pending.has(msg.id)) {
            const p = this.pending.get(msg.id);
            this.pending.delete(msg.id);
            clearTimeout(p.timer);
            if (msg.error) p.reject(new Error(msg.error.message || JSON.stringify(msg.error)));
            else p.resolve(msg.result);
          }
        } catch {
          // ignore malformed message
        }
      });
    });
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP timeout after ${this.timeoutMs}ms: ${method}`));
      }, this.timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  close() {
    try {
      this.ws.close();
    } catch {
      // ignore
    }
  }
}

function buildSelectorCandidates(item) {
  const candidates = [];
  const root = item.root;
  const ms = item.matchedSelector || "";
  const isBroadAttr = ms.includes("*=") || ms.includes("^=") || ms.includes("$=");
  if (root) {
    if (root.id) candidates.push(`#${root.id}`);
    if (root.testid) candidates.push(`[data-testid='${root.testid}']`);
  }
  if (ms && !(isBroadAttr && root && (root.id || root.testid))) {
    candidates.push(ms);
  }
  return [...new Set(candidates)];
}

async function runCdpMode(opts) {
  const chromeBin = detectChromeBinary(opts.chrome);
  if (!chromeBin) {
    console.error("[atom-parity] No local Chrome/Chromium binary found. Pass --chrome <path> or use --hist.");
    return 1;
  }

  const rip = loadLiveRip(opts.surfaces);
  const viewport = rip.viewport || DEFAULT_VIEWPORT;

  let staticSrv = null;
  let targetUrl = opts.url;
  if (!targetUrl) {
    if (!fs.existsSync(DIST_WEB)) {
      throw new Error(`dist/web not found at ${DIST_WEB}; pass --url <url> or use --hist`);
    }
    staticSrv = await startStaticServer(DIST_WEB);
    targetUrl = staticSrv.url;
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "csg-atom-parity-"));
  let proc = null;
  let cdp = null;

  try {
    proc = spawn(
      chromeBin,
      [
        "--headless=new",
        "--disable-gpu",
        "--no-sandbox",
        "--disable-dev-shm-usage",
        `--window-size=${viewport.width},${viewport.height}`,
        "--remote-debugging-port=0",
        `--user-data-dir=${tmpDir}`,
        "about:blank",
      ],
      { stdio: ["ignore", "ignore", "pipe"] }
    );

    const debugPort = await new Promise((resolve, reject) => {
      let buf = "";
      const timer = setTimeout(() => reject(new Error("Timed out waiting for DevTools port")), 15000);
      proc.stderr.on("data", (chunk) => {
        buf += chunk.toString("utf8");
        const m = /DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//.exec(buf);
        if (m) {
          clearTimeout(timer);
          resolve(Number(m[1]));
        }
      });
      proc.on("exit", (code) => {
        clearTimeout(timer);
        reject(new Error(`Browser exited early with code ${code}: ${buf.slice(-400)}`));
      });
    });

    const wsUrl = await waitForDevTools(debugPort, opts.timeoutMs);
    cdp = new CdpClient(wsUrl, opts.timeoutMs);
    await cdp.open();

    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: viewport.width,
      height: viewport.height,
      deviceScaleFactor: 1,
      mobile: false,
    });

    await cdp.send("Page.navigate", { url: targetUrl });
    await new Promise((r) => setTimeout(r, 1500));

    const surfaceRows = [];
    const offenders = [];
    let totalDiffs = 0;
    let totalMissing = 0;
    let totalChecked = 0;

    for (const s of rip.surfaces) {
      if (s.missing || s.items.length === 0) {
        surfaceRows.push({
          surface: s.surface,
          matched: 0,
          missing: 0,
          checked: 0,
          diffs: 0,
          status: "SKIP",
        });
        continue;
      }

      const probes = s.items.map((item) => ({
        selectors: buildSelectorCandidates(item),
        expectedStyle: item.root?.style || {},
        matchedSelector: item.matchedSelector || "(root)",
      }));

      const evalExpr = `(function() {
        const props = ${JSON.stringify(ATOM_PROPS)};
        const probes = ${JSON.stringify(probes)};
        return probes.map((p) => {
          let el = null;
          let hit = null;
          for (const sel of p.selectors) {
            try {
              const found = document.querySelector(sel);
              if (found) { el = found; hit = sel; break; }
            } catch {}
          }
          if (!el) return { found: false, selector: p.matchedSelector };
          const cs = getComputedStyle(el);
          const actual = {};
          for (const prop of props) actual[prop] = cs[prop];
          return { found: true, selector: hit, actual };
        });
      })()`;

      const res = await cdp.send("Runtime.evaluate", {
        expression: evalExpr,
        returnByValue: true,
      });

      const results = res?.result?.value || [];
      let matched = 0;
      let missing = 0;
      let checked = 0;
      let diffs = 0;

      for (let i = 0; i < probes.length; i++) {
        const probe = probes[i];
        const live = results[i];
        if (!live || !live.found) {
          missing++;
          continue;
        }
        matched++;
        for (const prop of ATOM_PROPS) {
          if (!(prop in probe.expectedStyle)) continue;
          const expNorm = normalizeValue(prop, probe.expectedStyle[prop]);
          const actNorm = normalizeValue(prop, live.actual[prop]);
          checked++;
          if (expNorm !== actNorm) {
            diffs++;
            offenders.push({
              surface: s.surface,
              selector: live.selector,
              prop,
              expected: expNorm,
              actual: actNorm,
              severity: prop === "fontWeight" || prop === "fontSize" || prop === "fontFamily" ? "HIGH" : "MED",
            });
          }
        }
      }

      totalDiffs += diffs;
      totalMissing += missing;
      totalChecked += checked;

      surfaceRows.push({
        surface: s.surface,
        matched,
        missing,
        checked,
        diffs,
        status: diffs > 0 ? "DIFF" : matched === 0 ? "MISS" : "PASS",
      });
    }

    if (opts.json) {
      console.log(
        JSON.stringify(
          {
            mode: "cdp",
            chrome: chromeBin,
            url: targetUrl,
            lsVersion: rip.lsVersion,
            viewport,
            totalDiffs,
            totalChecked,
            totalMissing,
            surfaces: surfaceRows,
            offenders: offenders.slice(0, opts.maxOffenders),
          },
          null,
          2
        )
      );
      return totalDiffs > 0 ? 1 : 0;
    }

    console.log(
      `[atom-parity] mode=cdp chrome=${chromeBin} url=${targetUrl} lsVersion=${rip.lsVersion} viewport=${viewport.width}x${viewport.height}`
    );
    console.log("");
    console.log("Per-surface CDP computed-style diff:");
    console.log(
      `  ${padRight("SURFACE", 20)} ${padLeft("MATCHED", 7)} ${padLeft("MISSING", 7)} ${padLeft("CHECKS", 6)} ${padLeft("DIFFS", 5)} STATUS`
    );
    for (const r of surfaceRows) {
      console.log(
        `  ${padRight(r.surface, 20)} ${padLeft(r.matched, 7)} ${padLeft(r.missing, 7)} ${padLeft(
          r.checked,
          6
        )} ${padLeft(r.diffs, 5)} ${r.status}`
      );
    }

    if (offenders.length > 0) {
      console.log("");
      console.log(`Top offenders (showing ${Math.min(offenders.length, opts.maxOffenders)} of ${offenders.length}):`);
      for (const o of offenders.slice(0, opts.maxOffenders)) {
        console.log(
          `  [${padRight(o.severity, 4)}] ${o.surface} ${o.selector} ${o.prop}: expected=${o.expected} | actual=${o.actual}`
        );
      }
    }

    console.log("");
    console.log(
      `[atom-parity] result=${totalDiffs === 0 ? "PASS" : "FAIL"} totalDiffs=${totalDiffs} checked=${totalChecked} missing=${totalMissing}`
    );
    return totalDiffs > 0 ? 1 : 0;
  } finally {
    if (cdp) cdp.close();
    if (proc) {
      try {
        proc.kill("SIGKILL");
      } catch {
        // ignore
      }
    }
    if (staticSrv) {
      try {
        staticSrv.server.close();
      } catch {
        // ignore
      }
    }
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // ignore
    }
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    printUsage();
    return 0;
  }
  if (opts.mode === "hist") {
    return runHistMode(opts);
  }
  return await runCdpMode(opts);
}

main()
  .then((code) => process.exit(code))
  .catch((err) => {
    console.error(`[atom-parity] error: ${err?.stack || err}`);
    process.exit(1);
  });
