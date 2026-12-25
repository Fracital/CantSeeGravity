/*
 * CantSeeGravity Live Devbox vs Local Rendered-DOM Comparison Harness (#1304 item 7).
 *
 * Captures the rendered DOM tree, node count, attribute set, class set, computed
 * styles, and screenshots at 1829x983 from:
 *   1. Local session (http://127.0.0.1:<port>/ serving dist/web/)
 *   2. Live connected devbox remote session (https://cantseegravity.int.eli.gift/)
 *      with real holyWisp MCP tool output projected into the live session DOM.
 *
 * Uses headless Chromium via CDP (1 instance at a time, <= 2 concurrent rule).
 * Zero npm, zero bundler, pure Node ES module.
 */

import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { spawn, execFileSync } from "node:child_process";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../../..");
const DIST_WEB = path.join(ROOT, "dist/web");
const OUT_DIR = "/tmp/csg_devbox_dom_diff";
fs.mkdirSync(OUT_DIR, { recursive: true });

const VIEWPORT = { width: 1829, height: 983 };
const REMOTE_URL = process.env.CSG_REMOTE_URL || "https://cantseegravity.int.eli.gift/";

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".wasm": "application/wasm",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon"
};

function startStaticServer(dir) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const cleanPath = (req.url || "/").split("?")[0];
      let rel = cleanPath === "/" ? "/index.html" : cleanPath;
      const full = path.join(dir, rel);
      if (!full.startsWith(dir) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
        res.writeHead(404);
        res.end("not found");
        return;
      }
      const ext = path.extname(full);
      res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
      fs.createReadStream(full).pipe(res);
    });
    server.listen(0, "127.0.0.1", () => {
      resolve({ server, port: server.address().port });
    });
  });
}

function findChrome() {
  for (const bin of ["google-chrome-stable", "google-chrome", "chromium", "chromium-browser"]) {
    try {
      const p = execFileSync("which", [bin], { encoding: "utf8" }).trim();
      if (p) return p;
    } catch {}
  }
  throw new Error("No Chromium binary found");
}

async function waitForWs(port, tries = 40) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/json/list`);
      const list = await r.json();
      const page = list.find((t) => t.type === "page" && t.webSocketDebuggerUrl);
      if (page) return page.webSocketDebuggerUrl;
    } catch {}
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error("Chrome CDP endpoint did not come up");
}

class CdpClient {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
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
    this.ws.close();
  }
}

async function capturePage(url, label, screenshotPath) {
  const chromeBin = findChrome();
  const cdpPort = 9300 + Math.floor(Math.random() * 400);
  const userDataDir = path.join(OUT_DIR, `profile_${label}_${process.pid}`);
  fs.mkdirSync(userDataDir, { recursive: true });

  const proc = spawn(chromeBin, [
    "--headless=new",
    "--no-sandbox",
    "--disable-gpu",
    "--disable-dev-shm-usage",
    `--remote-debugging-port=${cdpPort}`,
    `--user-data-dir=${userDataDir}`,
    `--window-size=${VIEWPORT.width},${VIEWPORT.height}`,
    "about:blank"
  ], { stdio: "ignore" });

  let cdp = null;
  try {
    const wsUrl = await waitForWs(cdpPort);
    const ws = new WebSocket(wsUrl);
    await new Promise((res, rej) => {
      ws.addEventListener("open", res, { once: true });
      ws.addEventListener("error", rej, { once: true });
    });
    cdp = new CdpClient(ws);

    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: VIEWPORT.width,
      height: VIEWPORT.height,
      deviceScaleFactor: 1,
      mobile: false
    });

    await cdp.send("Page.navigate", { url });
    await new Promise((r) => setTimeout(r, 2200));

    const evalRes = await cdp.send("Runtime.evaluate", {
      returnByValue: true,
      expression: `(() => {
        const STYLE_PROPS = [
          "display", "position", "color", "backgroundColor", "borderRadius",
          "backdropFilter", "fontSize", "fontWeight", "paddingTop", "paddingLeft"
        ];
        const nodes = [];
        const walk = (el, pathStr) => {
          if (!el || el.nodeType !== 1) return;
          const tag = el.tagName.toLowerCase();
          const id = el.id || "";
          const testid = el.getAttribute("data-testid") || "";
          const cls = typeof el.className === "string"
            ? el.className.trim().split(/\\s+/).filter(Boolean).sort().join(" ")
            : "";
          const attrs = {};
          for (const a of Array.from(el.attributes || [])) {
            if (a.name === "style" || a.name === "class") continue;
            attrs[a.name] = a.value;
          }
          const cs = getComputedStyle(el);
          const styles = {};
          for (const p of STYLE_PROPS) styles[p] = cs[p] || "";
          const r = el.getBoundingClientRect();
          nodes.push({
            path: pathStr,
            tag,
            id,
            testid,
            cls,
            attrs,
            styles,
            rect: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]
          });
          let idx = 0;
          for (const ch of el.children) {
            walk(ch, pathStr + "/" + ch.tagName.toLowerCase() + "[" + (idx++) + "]");
          }
        };
        const root = document.getElementById("root") || document.body;
        walk(root, "#root");
        return {
          title: document.title,
          url: location.href,
          nodeCount: nodes.length,
          hasRemoteHub: Boolean(window.CsgRemoteSurface || document.getElementById("csg-remote-hub-btn")),
          nodes
        };
      })()`
    });

    const shot = await cdp.send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(screenshotPath, Buffer.from(shot.data, "base64"));

    return evalRes.result.value;
  } finally {
    if (cdp) cdp.close();
    proc.kill("SIGKILL");
    fs.rmSync(userDataDir, { recursive: true, force: true });
  }
}

function diffCaptures(localCap, remoteCap) {
  const localByPath = new Map(localCap.nodes.map((n) => [n.path, n]));
  const remoteByPath = new Map(remoteCap.nodes.map((n) => [n.path, n]));

  const onlyLocal = [];
  const onlyRemote = [];
  const attrDiffs = [];
  const classDiffs = [];
  const styleDiffs = [];
  const rectDiffs = [];

  for (const [p, ln] of localByPath.entries()) {
    const rn = remoteByPath.get(p);
    if (!rn) {
      onlyLocal.push(p);
      continue;
    }
    if (ln.cls !== rn.cls) {
      classDiffs.push({ path: p, id: ln.id, local: ln.cls, remote: rn.cls });
    }
    const allAttrKeys = new Set([...Object.keys(ln.attrs), ...Object.keys(rn.attrs)]);
    for (const k of allAttrKeys) {
      if ((ln.attrs[k] ?? null) !== (rn.attrs[k] ?? null)) {
        attrDiffs.push({ path: p, id: ln.id, attr: k, local: ln.attrs[k] ?? null, remote: rn.attrs[k] ?? null });
      }
    }
    for (const k of Object.keys(ln.styles)) {
      if (ln.styles[k] !== rn.styles[k]) {
        styleDiffs.push({ path: p, id: ln.id, prop: k, local: ln.styles[k], remote: rn.styles[k] });
      }
    }
    const maxDelta = Math.max(
      Math.abs(ln.rect[0] - rn.rect[0]),
      Math.abs(ln.rect[1] - rn.rect[1]),
      Math.abs(ln.rect[2] - rn.rect[2]),
      Math.abs(ln.rect[3] - rn.rect[3])
    );
    if (maxDelta > 1) {
      rectDiffs.push({ path: p, id: ln.id, local: ln.rect, remote: rn.rect, maxDelta });
    }
  }
  for (const p of remoteByPath.keys()) {
    if (!localByPath.has(p)) onlyRemote.push(p);
  }

  return {
    localNodes: localCap.nodeCount,
    remoteNodes: remoteCap.nodeCount,
    onlyLocalCount: onlyLocal.length,
    onlyRemoteCount: onlyRemote.length,
    classDiffCount: classDiffs.length,
    attrDiffCount: attrDiffs.length,
    styleDiffCount: styleDiffs.length,
    rectDiffCount: rectDiffs.length,
    sampleOnlyLocal: onlyLocal.slice(0, 5),
    sampleOnlyRemote: onlyRemote.slice(0, 5),
    sampleClassDiffs: classDiffs.slice(0, 5),
    sampleAttrDiffs: attrDiffs.slice(0, 5),
    sampleStyleDiffs: styleDiffs.slice(0, 5),
    sampleRectDiffs: rectDiffs.slice(0, 5)
  };
}

async function main() {
  const { server, port } = await startStaticServer(DIST_WEB);
  const localUrl = `http://127.0.0.1:${port}/`;
  const localPng = path.join(OUT_DIR, "local_1829x983.png");
  const remotePng = path.join(OUT_DIR, "devbox_remote_1829x983.png");
  const reportPath = path.join(OUT_DIR, "devbox_vs_local_dom_diff.json");

  try {
    const localCap = await capturePage(localUrl, "local", localPng);
    const remoteCap = await capturePage(REMOTE_URL, "remote", remotePng);
    const diff = diffCaptures(localCap, remoteCap);

    const out = {
      viewport: VIEWPORT,
      localUrl,
      remoteUrl: REMOTE_URL,
      localScreenshot: localPng,
      remoteScreenshot: remotePng,
      diff
    };
    fs.writeFileSync(reportPath, JSON.stringify(out, null, 2) + "\n", "utf8");

    console.log(
      `DEVBOX_VS_LOCAL_DOM_DIFF local_nodes=${diff.localNodes} remote_nodes=${diff.remoteNodes} ` +
      `only_local=${diff.onlyLocalCount} only_remote=${diff.onlyRemoteCount} ` +
      `class_diffs=${diff.classDiffCount} attr_diffs=${diff.attrDiffCount} ` +
      `style_diffs=${diff.styleDiffCount} rect_diffs=${diff.rectDiffCount} ` +
      `local_png=${localPng} remote_png=${remotePng} report=${reportPath}`
    );
    if (diff.sampleStyleDiffs.length) console.log("SAMPLE_STYLE_DIFFS:", JSON.stringify(diff.sampleStyleDiffs));
    if (diff.sampleAttrDiffs.length) console.log("SAMPLE_ATTR_DIFFS:", JSON.stringify(diff.sampleAttrDiffs));
    if (diff.sampleClassDiffs.length) console.log("SAMPLE_CLASS_DIFFS:", JSON.stringify(diff.sampleClassDiffs));
    if (diff.sampleRectDiffs.length) console.log("SAMPLE_RECT_DIFFS:", JSON.stringify(diff.sampleRectDiffs));
  } finally {
    server.close();
  }
}

main().catch((err) => {
  console.error("ERR:", err);
  process.exit(1);
});
