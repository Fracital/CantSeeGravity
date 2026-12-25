#!/usr/bin/env node
/**
 * Live Antigravity parity dumper.
 * Connects to the running local language_server via POST /auth/mint,
 * loads the live Hub UI in headless Brave at 1829x983 (matching the live X11 window),
 * dumps complete DOM tree, computed CSS, custom properties, fonts, icons/SVGs,
 * asset manifest with SHA-256 hashes, per-element geometry, and screenshots of
 * main view + every accessible panel/menu/submenu.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { spawn } from "node:child_process";

const PARITY_DIR = "/home/dev/src/cantseegravity/parity";
const DAEMON_JSON = "/home/dev/.gemini/antigravity/daemon/ls_14b5b8b4e06bc747.json";
const LIVE_CSS_PATH = "/home/dev/.local/share/antigravity-patch/live.css";
const CDP_PORT = 9239;
const VIEWPORT = { width: 1829, height: 983 };

function ensureDirs() {
  for (const sub of [
    "dom",
    "dom/menus",
    "css",
    "css/stylesheets",
    "assets",
    "screenshots",
  ]) {
    fs.mkdirSync(path.join(PARITY_DIR, sub), { recursive: true });
  }
}

function httpRequest(urlStr, opts = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(urlStr);
    const req = http.request(
      {
        hostname: u.hostname,
        port: u.port,
        path: u.pathname + u.search,
        method: opts.method || "GET",
        headers: opts.headers || {},
        timeout: 10000,
      },
      (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => {
          resolve({
            status: res.statusCode,
            headers: res.headers,
            body: Buffer.concat(chunks),
          });
        });
      }
    );
    req.on("error", reject);
    req.on("timeout", () => req.destroy(new Error("timeout")));
    if (opts.body) req.write(opts.body);
    req.end();
  });
}

async function mintBootstrapToken(port, csrfToken) {
  const res = await httpRequest(`http://127.0.0.1:${port}/auth/mint`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-codeium-csrf-token": csrfToken,
      "Content-Length": "2",
    },
    body: "{}",
  });
  if (res.status !== 200) {
    console.warn(`[mint] HTTP ${res.status}, falling back to direct load`);
    return null;
  }
  try {
    const j = JSON.parse(res.body.toString("utf8"));
    return j.token || j.bootstrapToken || j.bootstrap_token || null;
  } catch {
    return null;
  }
}

class CdpClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.events = [];
    this.ready = new Promise((resolve, reject) => {
      this.ws.addEventListener("open", () => resolve());
      this.ws.addEventListener("error", (e) => reject(e));
    });
    this.ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(JSON.stringify(msg.error)));
        else resolve(msg.result);
      } else if (msg.method) {
        this.events.push(msg);
      }
    });
  }
  async send(method, params = {}) {
    await this.ready;
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async evalJson(expr) {
    const res = await this.send("Runtime.evaluate", {
      expression: `JSON.stringify((() => { ${expr} })())`,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      throw new Error(
        "Eval exception: " +
          (res.exceptionDetails.exception?.description ||
            res.exceptionDetails.text)
      );
    }
    return JSON.parse(res.result.value);
  }
  async screenshot(outFile) {
    const res = await this.send("Page.captureScreenshot", {
      format: "png",
      fromSurface: true,
    });
    fs.writeFileSync(outFile, Buffer.from(res.data, "base64"));
  }
  close() {
    try {
      this.ws.close();
    } catch {}
  }
}

async function waitForCdp(port, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await httpRequest(`http://127.0.0.1:${port}/json/list`);
      if (res.status === 200) {
        const list = JSON.parse(res.body.toString("utf8"));
        const page = list.find((t) => t.type === "page" && t.webSocketDebuggerUrl);
        if (page) return page.webSocketDebuggerUrl;
      }
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("Timed out waiting for Brave CDP on port " + port);
}

async function main() {
  ensureDirs();
  const daemon = JSON.parse(fs.readFileSync(DAEMON_JSON, "utf8"));
  const lsPort = daemon.httpPort;
  const token = await mintBootstrapToken(lsPort, daemon.csrfToken);
  const targetUrl = token
    ? `http://127.0.0.1:${lsPort}/?hostTheme=dark#t=${encodeURIComponent(token)}`
    : `http://127.0.0.1:${lsPort}/?hostTheme=dark`;
  console.log(`[parity] Target LS port=${lsPort}, mintedToken=${Boolean(token)}`);

  const userDataDir = `/tmp/csg-parity-cdp-${process.pid}`;
  fs.mkdirSync(userDataDir, { recursive: true });
  const brave = spawn(
    "/usr/bin/brave-browser-stable",
    [
      "--headless=new",
      "--disable-gpu",
      "--no-sandbox",
      "--disable-dev-shm-usage",
      "--no-first-run",
      "--no-default-browser-check",
      `--window-size=${VIEWPORT.width},${VIEWPORT.height}`,
      `--remote-debugging-port=${CDP_PORT}`,
      "--remote-allow-origins=*",
      `--user-data-dir=${userDataDir}`,
      "about:blank",
    ],
    { stdio: "ignore" }
  );

  let cdp;
  try {
    const wsUrl = await waitForCdp(CDP_PORT);
    cdp = new CdpClient(wsUrl);
    await cdp.send("Page.enable");
    await cdp.send("Network.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: VIEWPORT.width,
      height: VIEWPORT.height,
      deviceScaleFactor: 1,
      mobile: false,
    });

    const loadedAssets = new Map();
    cdp.ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.method === "Network.responseReceived") {
        const r = msg.params.response;
        if (r.url && r.url.startsWith(`http://127.0.0.1:${lsPort}/`)) {
          loadedAssets.set(r.url, {
            url: r.url,
            mimeType: r.mimeType,
            status: r.status,
          });
        }
      }
    });

    await cdp.send("Page.navigate", { url: targetUrl });
    // Wait for React root to render meaningful DOM
    let readyInfo = null;
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 500));
      readyInfo = await cdp.evalJson(`
        const root = document.getElementById("root");
        const count = root ? root.querySelectorAll("*").length : 0;
        const buttons = document.querySelectorAll("button").length;
        return { count, buttons, title: document.title, textLen: (document.body.innerText || "").length };
      `);
      if (readyInfo.count > 80 && readyInfo.buttons > 5) break;
    }
    await new Promise((r) => setTimeout(r, 1500));
    console.log("[parity] Hydrated:", JSON.stringify(readyInfo));

    // Screenshot 01: stock dark mode
    await cdp.screenshot(path.join(PARITY_DIR, "screenshots/01_hub_stock_dark.png"));

    // Dump stock DOM, geometry, CSS custom properties, stylesheets, computed styles, fonts, SVGs
    const dump = await cdp.evalJson(`
      function dumpNode(el, depth = 0) {
        if (depth > 28) return { truncated: true };
        const rect = el.getBoundingClientRect ? el.getBoundingClientRect() : null;
        const attrs = {};
        if (el.attributes) {
          for (const a of el.attributes) {
            if (a.name === "d" && a.value.length > 200) {
              attrs[a.name] = a.value.slice(0, 200) + "...(" + a.value.length + ")";
            } else {
              attrs[a.name] = a.value;
            }
          }
        }
        const directText = Array.from(el.childNodes)
          .filter(n => n.nodeType === 3)
          .map(n => n.textContent.trim())
          .filter(Boolean)
          .join(" ");
        const children = [];
        for (const ch of el.children || []) {
          children.push(dumpNode(ch, depth + 1));
        }
        return {
          tag: el.tagName ? el.tagName.toLowerCase() : "#unknown",
          id: el.id || undefined,
          cls: typeof el.className === "string" && el.className ? el.className : undefined,
          role: el.getAttribute ? (el.getAttribute("role") || undefined) : undefined,
          ariaLabel: el.getAttribute ? (el.getAttribute("aria-label") || undefined) : undefined,
          text: directText ? directText.slice(0, 240) : undefined,
          attrs: Object.keys(attrs).length ? attrs : undefined,
          rect: rect ? {
            x: Math.round(rect.x * 10) / 10,
            y: Math.round(rect.y * 10) / 10,
            w: Math.round(rect.width * 10) / 10,
            h: Math.round(rect.height * 10) / 10
          } : undefined,
          children: children.length ? children : undefined,
        };
      }

      // CSS custom properties on :root and body
      const customProps = {};
      for (const sheet of Array.from(document.styleSheets)) {
        try {
          for (const rule of Array.from(sheet.cssRules || [])) {
            if (rule.style) {
              for (let i = 0; i < rule.style.length; i++) {
                const prop = rule.style[i];
                if (prop.startsWith("--")) {
                  if (!customProps[prop]) customProps[prop] = [];
                  customProps[prop].push({
                    selector: rule.selectorText || "",
                    value: rule.style.getPropertyValue(prop).trim()
                  });
                }
              }
            }
          }
        } catch {}
      }
      const rootCS = getComputedStyle(document.documentElement);
      const resolvedVars = {};
      for (const prop of Object.keys(customProps)) {
        resolvedVars[prop] = rootCS.getPropertyValue(prop).trim();
      }

      // Computed styles + geometry for all visible elements (key layout/visual props)
      const KEY_PROPS = [
        "display","position","flex-direction","align-items","justify-content","gap",
        "width","height","min-width","max-width","min-height","max-height",
        "padding-top","padding-right","padding-bottom","padding-left",
        "margin-top","margin-right","margin-bottom","margin-left",
        "border-top-width","border-top-color","border-radius",
        "background-color","color","opacity","box-shadow","backdrop-filter",
        "font-family","font-size","font-weight","line-height","letter-spacing",
        "overflow-x","overflow-y","z-index","cursor"
      ];
      const geometry = [];
      const computedStyles = [];
      const allEls = Array.from(document.querySelectorAll("#root *"));
      let idx = 0;
      for (const el of allEls) {
        const r = el.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) continue;
        const cs = getComputedStyle(el);
        const tag = el.tagName.toLowerCase();
        const item = {
          idx: idx++,
          tag,
          id: el.id || undefined,
          cls: typeof el.className === "string" && el.className ? el.className : undefined,
          role: el.getAttribute("role") || undefined,
          ariaLabel: el.getAttribute("aria-label") || undefined,
          text: (el.innerText || "").trim().slice(0, 80) || undefined,
          x: Math.round(r.x * 10) / 10,
          y: Math.round(r.y * 10) / 10,
          w: Math.round(r.width * 10) / 10,
          h: Math.round(r.height * 10) / 10,
        };
        geometry.push(item);
        const styleObj = {};
        for (const p of KEY_PROPS) {
          const v = cs.getPropertyValue(p);
          if (v && v !== "none" && v !== "normal" && v !== "0px" && v !== "auto" && v !== "rgba(0, 0, 0, 0)") {
            styleObj[p] = v;
          }
        }
        computedStyles.push({
          idx: item.idx,
          tag,
          cls: item.cls,
          role: item.role,
          ariaLabel: item.ariaLabel,
          styles: styleObj,
        });
      }

      // Fonts
      const fonts = Array.from(document.fonts || []).map(f => ({
        family: f.family,
        weight: f.weight,
        style: f.style,
        status: f.status,
      }));

      // SVGs / Icons
      const svgs = Array.from(document.querySelectorAll("svg")).map((s, i) => ({
        idx: i,
        cls: typeof s.className?.baseVal === "string" ? s.className.baseVal : undefined,
        viewBox: s.getAttribute("viewBox"),
        w: Math.round(s.getBoundingClientRect().width),
        h: Math.round(s.getBoundingClientRect().height),
        parentLabel: s.closest("button,a,[role=button]")?.getAttribute("aria-label")
          || s.closest("button,a,[role=button]")?.innerText?.trim()?.slice(0, 40)
          || undefined,
        outerHTML: s.outerHTML.slice(0, 1200),
      }));

      // Interactive controls catalog (buttons, inputs, tabs, menus)
      const controls = Array.from(document.querySelectorAll("button, [role=button], [role=tab], [role=menuitem], input, textarea, [contenteditable]")).map((el, i) => {
        const r = el.getBoundingClientRect();
        return {
          idx: i,
          tag: el.tagName.toLowerCase(),
          role: el.getAttribute("role") || undefined,
          ariaLabel: el.getAttribute("aria-label") || undefined,
          title: el.getAttribute("title") || undefined,
          text: (el.innerText || el.getAttribute("placeholder") || "").trim().slice(0, 80),
          x: Math.round(r.x + r.width / 2),
          y: Math.round(r.y + r.height / 2),
          w: Math.round(r.width),
          h: Math.round(r.height),
          visible: r.width > 0 && r.height > 0,
        };
      });

      return {
        url: location.href.split("#")[0],
        viewport: { w: window.innerWidth, h: window.innerHeight },
        dom: dumpNode(document.getElementById("root") || document.body),
        customPropsCount: Object.keys(customProps).length,
        customProps,
        resolvedVars,
        geometry,
        computedStyles,
        fonts,
        svgs,
        controls,
      };
    `);

    fs.writeFileSync(path.join(PARITY_DIR, "dom/live_dom.json"), JSON.stringify(dump.dom, null, 2));
    fs.writeFileSync(path.join(PARITY_DIR, "dom/geometry.json"), JSON.stringify({ viewport: dump.viewport, count: dump.geometry.length, elements: dump.geometry }, null, 2));
    fs.writeFileSync(path.join(PARITY_DIR, "dom/controls.json"), JSON.stringify(dump.controls, null, 2));
    fs.writeFileSync(path.join(PARITY_DIR, "css/custom_properties.json"), JSON.stringify({ count: dump.customPropsCount, resolved: dump.resolvedVars, rules: dump.customProps }, null, 2));
    fs.writeFileSync(path.join(PARITY_DIR, "css/computed_styles.json"), JSON.stringify({ count: dump.computedStyles.length, elements: dump.computedStyles }, null, 2));
    fs.writeFileSync(path.join(PARITY_DIR, "assets/fonts.json"), JSON.stringify(dump.fonts, null, 2));
    fs.writeFileSync(path.join(PARITY_DIR, "assets/svg_icons.json"), JSON.stringify({ count: dump.svgs.length, svgs: dump.svgs }, null, 2));

    console.log(
      `[parity] Dumped DOM, ${dump.geometry.length} visible elements, ${dump.customPropsCount} CSS vars, ${dump.fonts.length} fonts, ${dump.svgs.length} SVGs, ${dump.controls.length} controls`
    );

    // Click through key menus / panels and capture screenshots + menu DOM
    const menuTargets = [
      { name: "02_automations", match: (c) => c.visible && c.text === "Automations" },
      { name: "03_plugins", match: (c) => c.visible && c.text === "Plugins" },
      { name: "04_new_conversation", match: (c) => c.visible && c.text.includes("New Conversation") },
      { name: "05_model_picker", match: (c) => c.visible && /Gemini|Claude|Orchestrator|Model/i.test(c.text) && c.y > 700 },
      { name: "06_profile_menu", match: (c) => c.visible && c.y > 900 && c.x < 260 },
      { name: "07_search_modal", match: (c) => c.visible && /search/i.test(c.ariaLabel || c.title || "") && c.y < 120 },
    ];

    const capturedMenus = [];
    for (const t of menuTargets) {
      // Re-query live controls
      const liveControls = await cdp.evalJson(`
        return Array.from(document.querySelectorAll("button, [role=button], [role=tab], a")).map((el, i) => {
          const r = el.getBoundingClientRect();
          return {
            idx: i,
            ariaLabel: el.getAttribute("aria-label") || "",
            title: el.getAttribute("title") || "",
            text: (el.innerText || "").trim().slice(0, 80),
            x: Math.round(r.x + r.width / 2),
            y: Math.round(r.y + r.height / 2),
            w: Math.round(r.width),
            h: Math.round(r.height),
            visible: r.width > 0 && r.height > 0,
          };
        });
      `);
      const hit = liveControls.find(t.match);
      if (!hit) {
        capturedMenus.push({ name: t.name, status: "not_found" });
        continue;
      }
      await cdp.send("Input.dispatchMouseEvent", {
        type: "mousePressed",
        x: hit.x,
        y: hit.y,
        button: "left",
        clickCount: 1,
      });
      await cdp.send("Input.dispatchMouseEvent", {
        type: "mouseReleased",
        x: hit.x,
        y: hit.y,
        button: "left",
        clickCount: 1,
      });
      await new Promise((r) => setTimeout(r, 700));
      const shotPath = path.join(PARITY_DIR, `screenshots/${t.name}.png`);
      await cdp.screenshot(shotPath);

      // Dump any newly opened dialog/menu/popover/panel
      const overlay = await cdp.evalJson(`
        const sels = "[role=menu],[role=listbox],[role=dialog],[data-radix-popper-content-wrapper],.popover,[aria-modal=true]";
        const nodes = Array.from(document.querySelectorAll(sels)).map(el => {
          const r = el.getBoundingClientRect();
          return {
            tag: el.tagName.toLowerCase(),
            role: el.getAttribute("role"),
            cls: typeof el.className === "string" ? el.className : "",
            rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
            items: Array.from(el.querySelectorAll("button,[role=menuitem],[role=option],a")).map(b => ({
              text: (b.innerText || "").trim().slice(0, 80),
              ariaLabel: b.getAttribute("aria-label") || undefined,
            })),
            text: (el.innerText || "").trim().slice(0, 1000),
          };
        });
        return { count: nodes.length, nodes };
      `);
      fs.writeFileSync(path.join(PARITY_DIR, `dom/menus/${t.name}.json`), JSON.stringify({ trigger: hit, overlay }, null, 2));
      capturedMenus.push({ name: t.name, status: "captured", trigger: hit.text || hit.ariaLabel, overlays: overlay.count });

      // Press Escape to dismiss popovers
      await cdp.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
      await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
      await new Promise((r) => setTimeout(r, 300));
    }

    // Build asset manifest with SHA-256 hashes for all downloaded local assets
    const assetManifest = [];
    const assetFiles = [
      "reverse/bundles/index.html",
      "reverse/bundles/main.js",
      "reverse/bundles/prism_bundle.js",
      "css/stylesheets/jetbox.css",
      "css/stylesheets/compiled_tailwind.css",
      "css/stylesheets/live.css",
    ];
    for (const rel of assetFiles) {
      const full = path.join(PARITY_DIR, rel);
      if (fs.existsSync(full)) {
        const buf = fs.readFileSync(full);
        assetManifest.push({
          path: rel,
          bytes: buf.length,
          sha256: crypto.createHash("sha256").update(buf).digest("hex"),
        });
      }
    }
    // Also fetch any extra assets seen on the network
    for (const [url, meta] of loadedAssets.entries()) {
      const pathname = new URL(url).pathname;
      if (pathname === "/" || pathname.startsWith("/exa.")) continue;
      if (!/\.(png|jpg|svg|woff2?|ttf|css|js|json|wasm)$/i.test(pathname)) continue;
      try {
        const res = await httpRequest(url);
        if (res.status === 200) {
          const safe = pathname.replace(/^\//, "").replace(/[^a-zA-Z0-9._\-/]/g, "_");
          const dest = path.join(PARITY_DIR, "assets/fetched", safe);
          fs.mkdirSync(path.dirname(dest), { recursive: true });
          fs.writeFileSync(dest, res.body);
          assetManifest.push({
            path: "assets/fetched/" + safe,
            url: pathname,
            mimeType: meta.mimeType,
            bytes: res.body.length,
            sha256: crypto.createHash("sha256").update(res.body).digest("hex"),
          });
        }
      } catch {}
    }
    fs.writeFileSync(
      path.join(PARITY_DIR, "assets/manifest.json"),
      JSON.stringify({ generatedAt: new Date().toISOString(), count: assetManifest.length, assets: assetManifest }, null, 2)
    );
    fs.writeFileSync(
      path.join(PARITY_DIR, "screenshots/manifest.json"),
      JSON.stringify({ viewport: VIEWPORT, menus: capturedMenus }, null, 2)
    );
    console.log("[parity] Captured menus:", JSON.stringify(capturedMenus));
  } finally {
    if (cdp) cdp.close();
    try {
      brave.kill("SIGTERM");
    } catch {}
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true });
    } catch {}
  }
}

main().catch((err) => {
  console.error("[parity] FATAL:", err);
  process.exit(1);
});
