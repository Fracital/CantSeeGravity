#!/usr/bin/env node
/*
 * Automated headless-Chrome A/B component diff harness for Darkmatter.
 * Compares ?ab=<component>&mode=js against ?ab=<component>&mode=custom
 * at desktop (1440x900) and mobile (390x844), verifying:
 *   1) Full-page and component-cropped pixel diff (PSNR dB, RMSE, mismatch count & %)
 *      plus a 3-panel PNG (JS | Custom C/WASM | 4x amplified diff) in --out-dir.
 *   2) Bounding-box geometry diff (delta > 0.5px flagged) for root, [data-testid],
 *      [id], and interactive nodes inside the component.
 *   3) Computed CSS diff across 10 properties: color, backgroundColor, borderColor,
 *      fontSize, fontWeight, padding, gap, borderRadius, width, height.
 *   4) Normalized SHA-256 hash diff for every <svg> (viewBox, paths, fills, strokes,
 *      gradient stop-colors) inside the component.
 *   5) Console error and uncaught exception check (must be 0).
 *
 * Exits 0 when zero discrepancies exist, 1 on discrepancies, 2 on fatal/arg errors.
 */

import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import os from "node:os";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { execFileSync, spawn } from "node:child_process";

export const COMPONENT_SELECTORS = Object.freeze({
  header: {
    selectors: ["#agy-header", "#pane-titlebar-toolbar", "header"],
    liveRip: "header.html",
    abKey: "csg.ab.header",
  },
  sidebar: {
    selectors: ["#sidebar-pane", "#conversation-list-sidebar", "aside"],
    liveRip: "sidebar.html",
    abKey: "csg.ab.sidebar",
  },
  footer: {
    selectors: ["#sidebar-footer", "#csg-jail-switcher", "#remote-host-switcher"],
    liveRip: "ssh_footer.html",
    abKey: "csg.ab.footer",
  },
  composer: {
    selectors: ["#agent-input-box", "#csg-slot-composer", "#antigravity\\.agentSidePanelInputBox"],
    liveRip: "composer.html",
    abKey: "csg.ab.composer",
  },
  chat: {
    selectors: ["#csg-slot-chat", "#home-scroll", "#main-sheet"],
    liveRip: "chat_thread.html",
    abKey: "csg.ab.chat",
  },
  aux: {
    selectors: ["#aux-side-panel", "#aux-side-panel-wrap", "#csg-slot-aux"],
    liveRip: "aux_panel.html",
    abKey: "csg.ab.aux",
  },
  menus: {
    selectors: ["#csg-slot-menus", ".agy-overlay", "[role=\"menu\"]"],
    liveRip: "context_menus.html",
    abKey: "csg.ab.menus",
  },
  modelpop: {
    selectors: ["[data-testid=\"model-selector-trigger\"]", "#model-selector-trigger"],
    liveRip: "composer.html",
    abKey: "csg.ab.modelpop",
  },
  settings: {
    selectors: ["#csg-settings-dialog", "#csg-slot-settings", "[data-testid=\"settings-button\"]"],
    liveRip: "settings.html",
    abKey: "csg.ab.settings",
  },
  firejail: {
    selectors: ["#csg-jail-switcher", "#csg-jail-footer-btn", "[data-testid=\"jail-selector-trigger\"]"],
    liveRip: "ssh_footer.html",
    abKey: "csg.ab.firejail",
  },
  remote: {
    selectors: ["#remote-host-switcher", "#csg-ssh-footer-btn", "[data-testid=\"ssh-machine-switcher-status\"]"],
    liveRip: "ssh_footer.html",
    abKey: "csg.ab.remote",
  },
  accounts: {
    selectors: ["#sidebar-account-footer-button", "[data-testid=\"sidebar-account-footer-button\"]", "#agy-sidebar-profile-bar"],
    liveRip: "profile_dropdown.html",
    abKey: "csg.ab.accounts",
  },
  "plugins-auto": {
    selectors: ["#sidebar-navigation-items", "#automations-button", "#plugins-button"],
    liveRip: "automations.html",
    abKey: "csg.ab.plugins_auto",
  },
  brand: {
    selectors: ["#home-greeting-mark", "#app-logo-menu-trigger", "#sidebar-header-wordmark"],
    liveRip: "settings.html",
    abKey: "csg.ab.brand",
  },
  shell: {
    selectors: ["#agy-shell", "#root"],
    liveRip: "header.html",
    abKey: "csg.ab.shell",
  },
});

const VIEWPORTS = Object.freeze({
  desktop: { name: "desktop", width: 1440, height: 900, mobile: false, dpr: 1 },
  mobile: { name: "mobile", width: 390, height: 844, mobile: true, dpr: 1 },
});

const CSS_PROPS = Object.freeze([
  "color",
  "backgroundColor",
  "borderColor",
  "fontSize",
  "fontWeight",
  "padding",
  "gap",
  "borderRadius",
  "width",
  "height",
]);

const MIME_TYPES = Object.freeze({
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".wasm": "application/wasm",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
});

function parseArgs(argv) {
  const opts = {
    distDir: path.join(process.cwd(), "dist", "web"),
    components: [],
    all: false,
    refHtml: null,
    outDir: path.join(process.cwd(), "parity", "verify", "ab_diff_out"),
    viewports: ["desktop", "mobile"],
    geomTol: 0.5,
    pixelTol: 0,
    settleMs: 250,
    help: false,
  };

  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--dist" || a === "--dist-dir") {
      opts.distDir = path.resolve(argv[++i] || "");
    } else if (a === "--component") {
      const raw = argv[++i] || "";
      for (const part of raw.split(",").map((s) => s.trim()).filter(Boolean)) {
        const norm = part === "plugins_auto" ? "plugins-auto" : part;
        opts.components.push(norm);
      }
    } else if (a === "--all") {
      opts.all = true;
    } else if (a === "--ref") {
      opts.refHtml = path.resolve(argv[++i] || "");
    } else if (a === "--out-dir") {
      opts.outDir = path.resolve(argv[++i] || "");
    } else if (a === "--viewports") {
      opts.viewports = (argv[++i] || "")
        .split(",")
        .map((s) => s.trim())
        .filter((s) => Boolean(VIEWPORTS[s]));
    } else if (a === "--geom-tol") {
      opts.geomTol = Number(argv[++i]);
    } else if (a === "--pixel-tol") {
      opts.pixelTol = Number(argv[++i]);
    } else if (a === "--settle-ms") {
      opts.settleMs = Number(argv[++i]);
    } else if (a === "--help" || a === "-h") {
      opts.help = true;
    } else {
      throw new Error(`Unknown argument: ${a}`);
    }
  }

  if (opts.all) {
    opts.components = Object.keys(COMPONENT_SELECTORS);
  }
  return opts;
}

function printUsage() {
  console.log(
    [
      "Usage: node parity/verify/ab_component_diff.mjs [options]",
      "  --dist, --dist-dir <dir>   Served dist/web directory (default: dist/web)",
      "  --component <name[,name]>  Component(s) to diff",
      "  --all                      Run all 15 registered components",
      "  --ref <live_rip.html>      Optional live_rip HTML file for SVG hash cross-check",
      "  --out-dir <dir>            Output directory for PNGs and reports",
      "  --viewports <list>         Comma list of desktop,mobile (default: desktop,mobile)",
      "  --geom-tol <px>            Bounding-box tolerance in px (default: 0.5)",
      "  --pixel-tol <0..255>       Per-channel pixel tolerance (default: 0)",
      "  --settle-ms <ms>           Post-RAF settle wait in ms (default: 250)",
    ].join("\n")
  );
}

function findChromeBinary() {
  const candidates = [
    process.env.CHROME_BIN,
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/opt/google/chrome/chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/home/dev/.cache/ms-playwright/chromium-1243/chrome-linux64/chrome",
  ].filter(Boolean);
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  throw new Error("No Chromium/Chrome binary found");
}

function startStaticServer(distDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const urlObj = new URL(req.url || "/", "http://127.0.0.1");
      let rel = decodeURIComponent(urlObj.pathname);
      if (rel === "/") rel = "/index.html";
      const safeRel = path.normalize(rel).replace(/^(\.\.(\/|\\|$))+/, "");
      let filePath = path.join(distDir, safeRel);
      if (!filePath.startsWith(distDir)) {
        res.writeHead(403);
        res.end("Forbidden");
        return;
      }
      if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
        filePath = path.join(filePath, "index.html");
      }
      if (rel.startsWith("/api/")) {
        res.writeHead(404, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
        res.end("{}");
        return;
      }
      if (!fs.existsSync(filePath)) {
        if (!path.extname(safeRel)) {
          filePath = path.join(distDir, "index.html");
        } else {
          res.writeHead(404);
          res.end("Not found");
          return;
        }
      }
      try {
        const ext = path.extname(filePath).toLowerCase();
        res.writeHead(200, {
          "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
          "Cache-Control": "no-store",
        });
        fs.createReadStream(filePath).pipe(res);
      } catch (err) {
        res.writeHead(500);
        res.end(String(err));
      }
    });
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({ server, port: addr.port, origin: `http://127.0.0.1:${addr.port}` });
    });
  });
}

function launchChrome(chromeBin) {
  return new Promise((resolve, reject) => {
    const tmpProfile = fs.mkdtempSync(path.join(os.tmpdir(), "csg-ab-chrome-"));
    const args = [
      "--headless=new",
      "--no-sandbox",
      "--disable-gpu",
      "--disable-dev-shm-usage",
      "--disable-background-timer-throttling",
      "--disable-renderer-backgrounding",
      "--disable-backgrounding-occluded-windows",
      "--hide-scrollbars",
      "--remote-debugging-port=0",
      `--user-data-dir=${tmpProfile}`,
      "about:blank",
    ];
    const proc = spawn(chromeBin, args, { stdio: ["ignore", "ignore", "pipe"] });
    let stderrBuf = "";
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        try { proc.kill("SIGKILL"); } catch (_) {}
        reject(new Error(`Timed out waiting for Chrome DevTools WS URL. stderr=${stderrBuf}`));
      }
    }, 15000);

    proc.stderr.on("data", (chunk) => {
      stderrBuf += chunk.toString("utf8");
      const m = stderrBuf.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (m && !settled) {
        settled = true;
        clearTimeout(timer);
        resolve({ proc, wsUrl: m[1], tmpProfile });
      }
    });
    proc.on("exit", (code) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(new Error(`Chrome exited early with code ${code}. stderr=${stderrBuf}`));
      }
    });
  });
}

class CdpClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
    this.ready = new Promise((resolve, reject) => {
      this.ws.addEventListener("open", () => resolve());
      this.ws.addEventListener("error", (err) => reject(err));
    });
    this.ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id) {
        const p = this.pending.get(msg.id);
        if (p) {
          this.pending.delete(msg.id);
          if (msg.error) p.reject(new Error(`CDP ${p.method} failed: ${JSON.stringify(msg.error)}`));
          else p.resolve(msg.result);
        }
      } else if (msg.method) {
        const fns = this.listeners.get(msg.method);
        if (fns) {
          for (const fn of fns) fn(msg.params, msg.sessionId);
        }
      }
    });
  }

  on(method, fn) {
    if (!this.listeners.has(method)) this.listeners.set(method, []);
    this.listeners.get(method).push(fn);
  }

  off(method, fn) {
    const fns = this.listeners.get(method);
    if (!fns) return;
    const idx = fns.indexOf(fn);
    if (idx !== -1) fns.splice(idx, 1);
  }

  send(method, params = {}, sessionId = undefined) {
    const id = this.nextId++;
    const payload = { id, method, params };
    if (sessionId) payload.sessionId = sessionId;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { method, resolve, reject });
      this.ws.send(JSON.stringify(payload));
    });
  }

  close() {
    try { this.ws.close(); } catch (_) {}
  }
}

function sha256(str) {
  return crypto.createHash("sha256").update(String(str), "utf8").digest("hex");
}

function extractRefSvgHashes(refHtmlPath) {
  const py = `
import hashlib, json, re, sys
from html.parser import HTMLParser

class SvgExtractor(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.depth = 0
        self.stack = []
        self.svgs = []
    def handle_starttag(self, tag, attrs):
        t = tag.lower()
        if t == "svg":
            self.depth += 1
        if self.depth > 0:
            self.stack.append((t, dict((k.lower(), "" if v is None else v) for k, v in attrs), []))
    def handle_endtag(self, tag):
        t = tag.lower()
        if self.depth == 0 or not self.stack:
            return
        node = self.stack.pop()
        if self.stack:
            self.stack[-1][2].append(node)
        elif t == "svg":
            self.svgs.append(node)
            self.depth -= 1
    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        self.handle_endtag(tag)

def canonicalize(node):
    id_map = {}
    def remap_url(val):
        def repl(m):
            ref = m.group(1)
            if ref not in id_map:
                id_map[ref] = f"g{len(id_map)}"
            return f"url(#{id_map[ref]})"
        return re.sub(r"url\\(#([^)]+)\\)", repl, val)
    def walk(n):
        tag, attrs, kids = n
        keep = {}
        for k, v in sorted(attrs.items()):
            if k in ("class", "style", "data-csg-id", "aria-hidden", "focusable", "role"):
                continue
            if k == "id":
                if v not in id_map:
                    id_map[v] = f"g{len(id_map)}"
                continue
            if k in ("href", "xlink:href") and v.startswith("#"):
                ref = v[1:]
                if ref not in id_map:
                    id_map[ref] = f"g{len(id_map)}"
                keep[k] = "#" + id_map[ref]
                continue
            keep[k] = re.sub(r"\\s+", " ", remap_url(v)).strip()
        return {"tag": tag, "attrs": keep, "children": [walk(c) for c in kids]}
    return walk(node)

text = open(sys.argv[1], "r", encoding="utf-8", errors="replace").read()
p = SvgExtractor()
p.feed(text)
out = []
for idx, s in enumerate(p.svgs):
    canon = json.dumps(canonicalize(s), sort_keys=True, separators=(",", ":"))
    out.append({
        "index": idx,
        "viewBox": s[1].get("viewbox", ""),
        "hash": hashlib.sha256(canon.encode("utf-8")).hexdigest(),
    })
print(json.dumps(out))
`;
  const stdout = execFileSync("python3", ["-c", py, refHtmlPath], {
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
  });
  return JSON.parse(stdout);
}

function runPythonImageDiff(jsPngPath, customPngPath, diffPngPath, cropRect, pixelTol) {
  const py = `
import json, math, sys
from PIL import Image, ImageChops, ImageDraw, ImageFont

js_path, cust_path, diff_path, crop_json, tol_s = sys.argv[1:6]
tol = int(tol_s)
crop = json.loads(crop_json) if crop_json else None

def compute_metrics(im_a, im_b):
    w = max(im_a.width, im_b.width)
    h = max(im_a.height, im_b.height)
    ca = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    cb = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ca.paste(im_a, (0, 0))
    cb.paste(im_b, (0, 0))

    raw_a = ca.tobytes()
    raw_b = cb.tobytes()
    total_px = w * h
    sq_sum = 0.0
    mismatched = 0
    diff_buf = bytearray(total_px * 4)

    for i in range(0, len(raw_a), 4):
        dr = abs(raw_a[i] - raw_b[i])
        dg = abs(raw_a[i + 1] - raw_b[i + 1])
        db = abs(raw_a[i + 2] - raw_b[i + 2])
        da = abs(raw_a[i + 3] - raw_b[i + 3])
        if dr > tol or dg > tol or db > tol or da > tol:
            mismatched += 1
        sq_sum += dr * dr + dg * dg + db * db
        # 4x amplified RGB diff on dark backdrop
        diff_buf[i] = min(255, dr * 4)
        diff_buf[i + 1] = min(255, dg * 4)
        diff_buf[i + 2] = min(255, db * 4)
        diff_buf[i + 3] = 255

    mse = sq_sum / max(1, total_px * 3)
    rmse = math.sqrt(mse)
    psnr = None if rmse == 0.0 else (20.0 * math.log10(255.0 / rmse))
    pct = (mismatched / max(1, total_px)) * 100.0
    diff_im = Image.frombytes("RGBA", (w, h), bytes(diff_buf))
    return {
        "width": w,
        "height": h,
        "totalPixels": total_px,
        "mismatchedPixels": mismatched,
        "mismatchedPct": round(pct, 6),
        "rmse": round(rmse, 6),
        "psnrDb": None if psnr is None else round(psnr, 4),
    }, ca, cb, diff_im

im_js = Image.open(js_path).convert("RGBA")
im_cu = Image.open(cust_path).convert("RGBA")
full_metrics, full_a, full_b, full_diff = compute_metrics(im_js, im_cu)

if crop and crop.get("width", 0) > 0 and crop.get("height", 0) > 0:
    x0 = max(0, int(math.floor(crop["x"])))
    y0 = max(0, int(math.floor(crop["y"])))
    x1 = min(full_a.width, int(math.ceil(crop["x"] + crop["width"])))
    y1 = min(full_a.height, int(math.ceil(crop["y"] + crop["height"])))
    if x1 > x0 and y1 > y0:
        crop_a = full_a.crop((x0, y0, x1, y1))
        crop_b = full_b.crop((x0, y0, x1, y1))
        crop_metrics, panel_a, panel_b, panel_d = compute_metrics(crop_a, crop_b)
    else:
        crop_metrics, panel_a, panel_b, panel_d = full_metrics, full_a, full_b, full_diff
else:
    crop_metrics, panel_a, panel_b, panel_d = full_metrics, full_a, full_b, full_diff

# Emit 3-panel PNG: JS | Custom C/WASM | 4x amplified diff
pad = 12
header_h = 28
pw, ph = panel_a.width, panel_a.height
canvas_w = pw * 3 + pad * 4
canvas_h = ph + header_h + pad * 2
canvas = Image.new("RGBA", (canvas_w, canvas_h), (24, 24, 28, 255))
draw = ImageDraw.Draw(canvas)
labels = ["JS Reference", "Custom C/WASM", "4x Amplified Diff"]
panels = [panel_a, panel_b, panel_d]
for idx, (label, pim) in enumerate(zip(labels, panels)):
    ox = pad + idx * (pw + pad)
    oy = header_h + pad
    draw.text((ox + 2, 8), label, fill=(235, 235, 240, 255))
    canvas.paste(pim, (ox, oy))
canvas.save(diff_path, "PNG")

print(json.dumps({
    "fullPage": full_metrics,
    "componentCrop": crop_metrics,
    "diffPng": diff_path,
}))
`;
  const stdout = execFileSync(
    "python3",
    ["-c", py, jsPngPath, customPngPath, diffPngPath, JSON.stringify(cropRect || null), String(pixelTol)],
    { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 }
  );
  return JSON.parse(stdout);
}

async function captureModeState(cdp, origin, componentName, selectors, mode, viewport, settleMs) {
  const { targetId } = await cdp.send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await cdp.send("Target.attachToTarget", { targetId, flatten: true });
  const consoleErrors = [];
  const exceptions = [];

  const onConsole = (params, sid) => {
    if (sid !== sessionId) return;
    if (params.type === "error") {
      const text = (params.args || [])
        .map((a) => (a.value !== undefined ? String(a.value) : a.description || a.type))
        .join(" ");
      consoleErrors.push(text);
    }
  };
  const onException = (params, sid) => {
    if (sid !== sessionId) return;
    const detail = params.exceptionDetails || {};
    exceptions.push(detail.text || detail.exception?.description || "Uncaught exception");
  };

  cdp.on("Runtime.consoleAPICalled", onConsole);
  cdp.on("Runtime.exceptionThrown", onException);

  try {
    await cdp.send("Page.enable", {}, sessionId);
    await cdp.send("Runtime.enable", {}, sessionId);
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: viewport.width,
      height: viewport.height,
      deviceScaleFactor: viewport.dpr,
      mobile: viewport.mobile,
    }, sessionId);

    const initScript = `window.CSG_RENDER_MODE = Object.assign({}, window.CSG_RENDER_MODE || {}, { ${JSON.stringify(componentName)}: ${JSON.stringify(mode)} });`;
    await cdp.send("Page.addScriptToEvaluateOnNewDocument", { source: initScript }, sessionId);

    const loadDone = new Promise((resolve) => {
      let done = false;
      const listener = (_params, sid) => {
        if (sid === sessionId && !done) {
          done = true;
          clearTimeout(timer);
          cdp.off("Page.loadEventFired", listener);
          resolve();
        }
      };
      const timer = setTimeout(() => {
        if (!done) {
          done = true;
          cdp.off("Page.loadEventFired", listener);
          resolve();
        }
      }, 12000);
      cdp.on("Page.loadEventFired", listener);
    });

    const targetUrl = `${origin}/?ab=${encodeURIComponent(componentName)}&mode=${encodeURIComponent(mode)}`;
    await cdp.send("Page.navigate", { url: targetUrl }, sessionId);
    await loadDone;

    const inspectExpr = `
      (async () => {
        const selectors = ${JSON.stringify(selectors)};
        const cssProps = ${JSON.stringify(CSS_PROPS)};
        const settleMs = ${Number(settleMs) || 250};

        if (document.fonts && document.fonts.ready) {
          try { await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 3000))]); } catch (_) {}
        }
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        if (settleMs > 0) await new Promise((r) => setTimeout(r, settleMs));
        await new Promise((r) => requestAnimationFrame(r));

        let root = null;
        let matchedSelector = null;
        for (const sel of selectors) {
          try {
            const found = document.querySelector(sel);
            if (found) {
              root = found;
              matchedSelector = sel;
              break;
            }
          } catch (_) {}
        }

        if (!root) {
          return { found: false, matchedSelector: null, rootRect: null, nodes: {}, svgs: [] };
        }

        const r = root.getBoundingClientRect();
        const rootRect = { x: r.x, y: r.y, width: r.width, height: r.height };

        const interactiveSel = "[data-testid], [id], button, a, input, select, textarea, [role='button'], [role='menuitem'], [role='switch'], [role='tab']";
        const rawList = [root, ...root.querySelectorAll(interactiveSel)];
        const seen = new Set();
        const nodes = {};
        const tagCounts = {};

        for (const el of rawList) {
          if (seen.has(el)) continue;
          seen.add(el);
          let key = "";
          if (el === root) {
            key = "__root__";
          } else if (el.getAttribute("data-testid")) {
            key = "testid:" + el.getAttribute("data-testid");
          } else if (el.id) {
            key = "id:" + el.id;
          } else {
            const base = el.tagName.toLowerCase() + (el.getAttribute("role") ? "[" + el.getAttribute("role") + "]" : "");
            const idx = tagCounts[base] || 0;
            tagCounts[base] = idx + 1;
            key = base + "#" + idx;
          }
          const er = el.getBoundingClientRect();
          const cs = window.getComputedStyle(el);
          const css = {};
          for (const prop of cssProps) {
            css[prop] = cs[prop];
          }
          nodes[key] = {
            rect: { x: er.x, y: er.y, width: er.width, height: er.height },
            css,
          };
        }

        function canonicalizeSvg(svgEl) {
          const idMap = new Map();
          const remapUrl = (val) => String(val).replace(/url\\(#([^)]+)\\)/g, (_m, ref) => {
            if (!idMap.has(ref)) idMap.set(ref, "g" + idMap.size);
            return "url(#" + idMap.get(ref) + ")";
          });
          const walk = (el) => {
            const attrs = {};
            const names = [];
            for (let i = 0; i < el.attributes.length; i++) names.push(el.attributes[i].name);
            names.sort();
            for (const name of names) {
              const lower = name.toLowerCase();
              if (lower === "class" || lower === "style" || lower === "data-csg-id" || lower === "aria-hidden" || lower === "focusable" || lower === "role") {
                continue;
              }
              const val = el.getAttribute(name) || "";
              if (lower === "id") {
                if (!idMap.has(val)) idMap.set(val, "g" + idMap.size);
                continue;
              }
              if ((lower === "href" || lower === "xlink:href") && val.startsWith("#")) {
                const ref = val.slice(1);
                if (!idMap.has(ref)) idMap.set(ref, "g" + idMap.size);
                attrs[lower] = "#" + idMap.get(ref);
                continue;
              }
              attrs[lower] = remapUrl(val).replace(/\\s+/g, " ").trim();
            }
            const children = [];
            for (const c of el.children) children.push(walk(c));
            return { tag: el.tagName.toLowerCase(), attrs, children };
          };
          return JSON.stringify(walk(svgEl));
        }

        const svgEls = [...root.querySelectorAll("svg")];
        if (root.tagName && root.tagName.toLowerCase() === "svg") svgEls.unshift(root);
        const svgs = svgEls.map((s, idx) => {
          const sr = s.getBoundingClientRect();
          const owner = s.closest("[data-testid], [id]");
          const ownerKey = owner
            ? (owner.getAttribute("data-testid") ? "testid:" + owner.getAttribute("data-testid") : "id:" + owner.id)
            : "__root__";
          return {
            index: idx,
            ownerKey,
            viewBox: s.getAttribute("viewBox") || "",
            width: sr.width,
            height: sr.height,
            canonical: canonicalizeSvg(s),
          };
        });

        const applierMode = window.CSGVdomApplier ? window.CSGVdomApplier.getMode(${JSON.stringify(componentName)}) : null;
        return { found: true, matchedSelector, rootRect, nodes, svgs, applierMode };
      })()
    `;

    let evalRes;
    try {
      evalRes = await cdp.send("Runtime.evaluate", {
        expression: inspectExpr,
        awaitPromise: true,
        returnByValue: true,
      }, sessionId);
    } catch (err) {
      throw new Error(`inspectExpr failed for ${componentName}/${mode}/${viewport.name}: ${err.message}`);
    }

    const snapshot = evalRes.result.value || { found: false, nodes: {}, svgs: [] };
    for (const s of snapshot.svgs || []) {
      s.hash = sha256(s.canonical);
      delete s.canonical;
    }

    const shot = await cdp.send("Page.captureScreenshot", { format: "png" }, sessionId);
    const pngBuffer = Buffer.from(shot.data, "base64");

    return {
      mode,
      viewport: viewport.name,
      snapshot,
      pngBuffer,
      consoleErrors,
      exceptions,
    };
  } finally {
    cdp.off("Runtime.consoleAPICalled", onConsole);
    cdp.off("Runtime.exceptionThrown", onException);
    try { await cdp.send("Target.closeTarget", { targetId }); } catch (_) {}
  }
}

function diffSnapshots(jsSnap, customSnap, geomTol) {
  const geomDiffs = [];
  const cssDiffs = [];
  const svgDiffs = [];
  const missingInCustom = [];
  const extraInCustom = [];

  const jsNodes = jsSnap.nodes || {};
  const cuNodes = customSnap.nodes || {};
  const allKeys = new Set([...Object.keys(jsNodes), ...Object.keys(cuNodes)]);

  for (const key of allKeys) {
    const jn = jsNodes[key];
    const cn = cuNodes[key];
    if (jn && !cn) {
      missingInCustom.push(key);
      continue;
    }
    if (!jn && cn) {
      extraInCustom.push(key);
      continue;
    }
    const jr = jn.rect;
    const cr = cn.rect;
    const dx = Math.abs(jr.x - cr.x);
    const dy = Math.abs(jr.y - cr.y);
    const dw = Math.abs(jr.width - cr.width);
    const dh = Math.abs(jr.height - cr.height);
    if (dx > geomTol || dy > geomTol || dw > geomTol || dh > geomTol) {
      geomDiffs.push({
        key,
        jsRect: jr,
        customRect: cr,
        delta: {
          dx: Number(dx.toFixed(3)),
          dy: Number(dy.toFixed(3)),
          dw: Number(dw.toFixed(3)),
          dh: Number(dh.toFixed(3)),
        },
      });
    }
    for (const prop of CSS_PROPS) {
      if (jn.css[prop] !== cn.css[prop]) {
        cssDiffs.push({
          key,
          prop,
          jsVal: jn.css[prop],
          customVal: cn.css[prop],
        });
      }
    }
  }

  const jsSvgs = jsSnap.svgs || [];
  const cuSvgs = customSnap.svgs || [];
  const maxSvgs = Math.max(jsSvgs.length, cuSvgs.length);
  for (let i = 0; i < maxSvgs; i++) {
    const jsS = jsSvgs[i];
    const cuS = cuSvgs[i];
    if (!jsS || !cuS) {
      svgDiffs.push({
        index: i,
        reason: !jsS ? "extra_in_custom" : "missing_in_custom",
        jsHash: jsS ? jsS.hash : null,
        customHash: cuS ? cuS.hash : null,
        ownerKey: (jsS || cuS).ownerKey,
      });
    } else if (jsS.hash !== cuS.hash) {
      svgDiffs.push({
        index: i,
        reason: "hash_mismatch",
        ownerKey: jsS.ownerKey,
        jsViewBox: jsS.viewBox,
        customViewBox: cuS.viewBox,
        jsHash: jsS.hash,
        customHash: cuS.hash,
      });
    }
  }

  return { geomDiffs, cssDiffs, svgDiffs, missingInCustom, extraInCustom };
}

function unionRect(a, b) {
  if (!a && !b) return null;
  if (!a) return b;
  if (!b) return a;
  const x0 = Math.min(a.x, b.x);
  const y0 = Math.min(a.y, b.y);
  const x1 = Math.max(a.x + a.width, b.x + b.width);
  const y1 = Math.max(a.y + a.height, b.y + b.height);
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}

function renderComponentMarkdown(report) {
  const lines = [];
  lines.push(`# A/B Component Diff: ${report.component}`);
  lines.push("");
  lines.push(`- Status: ${report.pass ? "PASS" : "FAIL"}`);
  lines.push(`- Selector list: \`${report.selectors.join("`, `")}\``);
  lines.push(`- Geometry tolerance: ${report.geomTol}px`);
  lines.push(`- Pixel tolerance: ${report.pixelTol}`);
  lines.push("");
  lines.push("| Viewport | Found | Crop RMSE | Crop PSNR (dB) | Crop Mismatch | Geom Diffs | CSS Diffs | SVG Diffs | Console Errors |");
  lines.push("| :--- | :---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |");
  for (const vp of report.viewports) {
    const px = vp.pixelDiff ? vp.pixelDiff.componentCrop : null;
    const psnr = px ? (px.psnrDb === null ? "inf" : px.psnrDb) : "n/a";
    const mm = px ? `${px.mismatchedPixels} (${px.mismatchedPct}%)` : "n/a";
    lines.push(
      `| ${vp.viewport} | ${vp.jsFound && vp.customFound ? "yes" : "no"} | ${px ? px.rmse : "n/a"} | ${psnr} | ${mm} | ${vp.structDiff.geomDiffs.length} | ${vp.structDiff.cssDiffs.length} | ${vp.structDiff.svgDiffs.length} | ${vp.consoleErrors.length + vp.exceptions.length} |`
    );
  }
  lines.push("");
  for (const vp of report.viewports) {
    if (vp.diffPng) lines.push(`- ${vp.viewport} 3-panel diff PNG: \`${vp.diffPng}\``);
    if (vp.structDiff.svgDiffs.length > 0) {
      lines.push(`- ${vp.viewport} SVG mismatches:`);
      for (const sd of vp.structDiff.svgDiffs) {
        lines.push(`  - [${sd.index}] ${sd.ownerKey}: ${sd.reason} (js=${sd.jsHash || "none"} custom=${sd.customHash || "none"})`);
      }
    }
    if (vp.structDiff.geomDiffs.length > 0) {
      lines.push(`- ${vp.viewport} geometry mismatches (top 10):`);
      for (const gd of vp.structDiff.geomDiffs.slice(0, 10)) {
        lines.push(`  - ${gd.key}: dx=${gd.delta.dx} dy=${gd.delta.dy} dw=${gd.delta.dw} dh=${gd.delta.dh}`);
      }
    }
    if (vp.structDiff.cssDiffs.length > 0) {
      lines.push(`- ${vp.viewport} CSS mismatches (top 10):`);
      for (const cd of vp.structDiff.cssDiffs.slice(0, 10)) {
        lines.push(`  - ${cd.key}.${cd.prop}: js=${JSON.stringify(cd.jsVal)} custom=${JSON.stringify(cd.customVal)}`);
      }
    }
    if (vp.consoleErrors.length > 0 || vp.exceptions.length > 0) {
      lines.push(`- ${vp.viewport} errors: ${JSON.stringify([...vp.consoleErrors, ...vp.exceptions])}`);
    }
  }
  if (report.refSvgCheck) {
    lines.push("");
    lines.push("## Reference `live_rip` SVG Cross-Check");
    lines.push(`- Reference file: \`${report.refSvgCheck.refHtml}\``);
    lines.push(`- Reference SVGs: ${report.refSvgCheck.refCount}`);
    lines.push(`- Component SVGs matching ref hash: ${report.refSvgCheck.matchedCount}/${report.refSvgCheck.componentSvgCount}`);
  }
  lines.push("");
  return lines.join("\n");
}

async function main() {
  let opts;
  try {
    opts = parseArgs(process.argv);
  } catch (err) {
    console.error(err.message);
    printUsage();
    process.exit(2);
  }
  if (opts.help) {
    printUsage();
    process.exit(0);
  }
  if (opts.components.length === 0) {
    console.error("Specify --component <name> or --all");
    printUsage();
    process.exit(2);
  }
  for (const name of opts.components) {
    if (!COMPONENT_SELECTORS[name]) {
      console.error(`Unknown component: ${name}. Valid: ${Object.keys(COMPONENT_SELECTORS).join(", ")}`);
      process.exit(2);
    }
  }
  if (!fs.existsSync(opts.distDir)) {
    console.error(`Dist directory not found: ${opts.distDir}`);
    process.exit(2);
  }
  if (opts.viewports.length === 0) {
    console.error("No valid viewports selected (use desktop,mobile)");
    process.exit(2);
  }

  fs.mkdirSync(opts.outDir, { recursive: true });
  const refSvgs = opts.refHtml ? extractRefSvgHashes(opts.refHtml) : null;
  const refHashSet = refSvgs ? new Set(refSvgs.map((s) => s.hash)) : null;

  const chromeBin = findChromeBinary();
  const { server, origin } = await startStaticServer(opts.distDir);
  const chrome = await launchChrome(chromeBin);
  const cdp = new CdpClient(chrome.wsUrl);
  await cdp.ready;

  const allReports = [];
  let anyFail = false;

  try {
    for (const compName of opts.components) {
      const spec = COMPONENT_SELECTORS[compName];
      const vpReports = [];
      let compPass = true;

      for (const vpName of opts.viewports) {
        const vp = VIEWPORTS[vpName];
        const jsRes = await captureModeState(cdp, origin, compName, spec.selectors, "js", vp, opts.settleMs);
        const cuRes = await captureModeState(cdp, origin, compName, spec.selectors, "custom", vp, opts.settleMs);

        const jsPngPath = path.join(opts.outDir, `${compName}_${vpName}_js.png`);
        const cuPngPath = path.join(opts.outDir, `${compName}_${vpName}_custom.png`);
        const diffPngPath = path.join(opts.outDir, `${compName}_${vpName}_diff.png`);
        fs.writeFileSync(jsPngPath, jsRes.pngBuffer);
        fs.writeFileSync(cuPngPath, cuRes.pngBuffer);

        const crop = unionRect(jsRes.snapshot.rootRect, cuRes.snapshot.rootRect);
        const pixelDiff = runPythonImageDiff(jsPngPath, cuPngPath, diffPngPath, crop, opts.pixelTol);
        const structDiff = diffSnapshots(jsRes.snapshot, cuRes.snapshot, opts.geomTol);
        const consoleErrors = [...jsRes.consoleErrors, ...cuRes.consoleErrors];
        const exceptions = [...jsRes.exceptions, ...cuRes.exceptions];

        const vpPass =
          jsRes.snapshot.found &&
          cuRes.snapshot.found &&
          pixelDiff.fullPage.mismatchedPixels === 0 &&
          pixelDiff.componentCrop.mismatchedPixels === 0 &&
          structDiff.geomDiffs.length === 0 &&
          structDiff.cssDiffs.length === 0 &&
          structDiff.svgDiffs.length === 0 &&
          structDiff.missingInCustom.length === 0 &&
          structDiff.extraInCustom.length === 0 &&
          consoleErrors.length === 0 &&
          exceptions.length === 0;

        if (!vpPass) compPass = false;

        vpReports.push({
          viewport: vpName,
          width: vp.width,
          height: vp.height,
          pass: vpPass,
          jsFound: Boolean(jsRes.snapshot.found),
          customFound: Boolean(cuRes.snapshot.found),
          matchedSelector: jsRes.snapshot.matchedSelector || cuRes.snapshot.matchedSelector,
          jsApplierMode: jsRes.snapshot.applierMode,
          customApplierMode: cuRes.snapshot.applierMode,
          cropRect: crop,
          diffPng: diffPngPath,
          pixelDiff,
          structDiff,
          jsSvgCount: (jsRes.snapshot.svgs || []).length,
          customSvgCount: (cuRes.snapshot.svgs || []).length,
          customSvgHashes: (cuRes.snapshot.svgs || []).map((s) => s.hash),
          consoleErrors,
          exceptions,
        });
      }

      let refSvgCheck = null;
      if (refHashSet && vpReports.length > 0) {
        const compHashes = vpReports[0].customSvgHashes;
        const matchedCount = compHashes.filter((h) => refHashSet.has(h)).length;
        refSvgCheck = {
          refHtml: opts.refHtml,
          refCount: refSvgs.length,
          componentSvgCount: compHashes.length,
          matchedCount,
        };
      }

      const report = {
        component: compName,
        abKey: spec.abKey,
        selectors: spec.selectors,
        liveRip: spec.liveRip,
        geomTol: opts.geomTol,
        pixelTol: opts.pixelTol,
        pass: compPass,
        viewports: vpReports,
        refSvgCheck,
      };
      if (!compPass) anyFail = true;
      allReports.push(report);

      fs.writeFileSync(
        path.join(opts.outDir, `${compName}_report.json`),
        JSON.stringify(report, null, 2) + "\n"
      );
      fs.writeFileSync(
        path.join(opts.outDir, `${compName}_report.md`),
        renderComponentMarkdown(report)
      );

      const statusTag = compPass ? "PASS" : "FAIL";
      const summaryVp = vpReports
        .map((v) => {
          const mm = v.pixelDiff.componentCrop.mismatchedPixels;
          const psnr = v.pixelDiff.componentCrop.psnrDb === null ? "inf" : v.pixelDiff.componentCrop.psnrDb;
          return `${v.viewport}: mm=${mm} psnr=${psnr}dB geom=${v.structDiff.geomDiffs.length} css=${v.structDiff.cssDiffs.length} svg=${v.structDiff.svgDiffs.length} err=${v.consoleErrors.length + v.exceptions.length}`;
        })
        .join(" | ");
      console.log(`[${statusTag}] ${compName} (${summaryVp})`);
    }

    const summary = {
      distDir: opts.distDir,
      outDir: opts.outDir,
      totalComponents: allReports.length,
      passedComponents: allReports.filter((r) => r.pass).length,
      failedComponents: allReports.filter((r) => !r.pass).length,
      pass: !anyFail,
      components: allReports.map((r) => ({
        component: r.component,
        pass: r.pass,
        viewports: r.viewports.map((v) => ({
          viewport: v.viewport,
          pass: v.pass,
          jsFound: v.jsFound,
          customFound: v.customFound,
          cropMismatchedPixels: v.pixelDiff.componentCrop.mismatchedPixels,
          cropPsnrDb: v.pixelDiff.componentCrop.psnrDb,
          cropRmse: v.pixelDiff.componentCrop.rmse,
          geomDiffs: v.structDiff.geomDiffs.length,
          cssDiffs: v.structDiff.cssDiffs.length,
          svgDiffs: v.structDiff.svgDiffs.length,
          errors: v.consoleErrors.length + v.exceptions.length,
        })),
      })),
    };
    fs.writeFileSync(path.join(opts.outDir, "ab_summary.json"), JSON.stringify(summary, null, 2) + "\n");

    const mdLines = [
      "# A/B Component Diff Summary",
      "",
      `- Passed: ${summary.passedComponents}/${summary.totalComponents}`,
      `- Dist: \`${opts.distDir}\``,
      "",
      "| Component | Viewport | Found | Crop Mismatch | Crop PSNR (dB) | Geom | CSS | SVG | Errors | Status |",
      "| :--- | :--- | :---: | ---: | ---: | ---: | ---: | ---: | ---: | :---: |",
    ];
    for (const c of summary.components) {
      for (const v of c.viewports) {
        mdLines.push(
          `| ${c.component} | ${v.viewport} | ${v.jsFound && v.customFound ? "yes" : "no"} | ${v.cropMismatchedPixels} | ${v.cropPsnrDb === null ? "inf" : v.cropPsnrDb} | ${v.geomDiffs} | ${v.cssDiffs} | ${v.svgDiffs} | ${v.errors} | ${v.pass ? "PASS" : "FAIL"} |`
        );
      }
    }
    mdLines.push("");
    fs.writeFileSync(path.join(opts.outDir, "ab_summary.md"), mdLines.join("\n"));
  } finally {
    cdp.close();
    try { chrome.proc.kill("SIGKILL"); } catch (_) {}
    server.close();
    try { fs.rmSync(chrome.tmpProfile, { recursive: true, force: true }); } catch (_) {}
  }

  process.exit(anyFail ? 1 : 0);
}

const IS_MAIN =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (IS_MAIN) {
  main().catch((err) => {
    console.error("FATAL:", err && err.stack ? err.stack : String(err));
    process.exit(2);
  });
}
