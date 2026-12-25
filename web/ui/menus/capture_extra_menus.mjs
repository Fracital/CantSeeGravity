#!/usr/bin/env node
/**
 * Captures full menu & submenu DOM trees (tag, role, classes, aria-*, data-*,
 * rect, computed styles, inline SVGs) + PNG screenshots from the live
 * Antigravity daemon into web/ui/menus/captures/.
 * Read-only with respect to parity/.
 */
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { spawn } from "node:child_process";

const OUT_DIR = "/home/dev/src/cantseegravity/web/ui/menus/captures";
const DAEMON_JSON = "/home/dev/.gemini/antigravity/daemon/ls_14b5b8b4e06bc747.json";
const CDP_PORT = 9249;
const VIEWPORT = { width: 1829, height: 983 };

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
        res.on("end", () =>
          resolve({ status: res.statusCode, body: Buffer.concat(chunks) })
        );
      }
    );
    req.on("error", reject);
    req.on("timeout", () => req.destroy(new Error("timeout")));
    if (opts.body) req.write(opts.body);
    req.end();
  });
}

async function mintToken(port, csrfToken) {
  const res = await httpRequest(`http://127.0.0.1:${port}/auth/mint`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-codeium-csrf-token": csrfToken,
      "Content-Length": "2",
    },
    body: "{}",
  });
  if (res.status !== 200) return null;
  try {
    const j = JSON.parse(res.body.toString("utf8"));
    return j.token || j.bootstrapToken || j.bootstrap_token || null;
  } catch {
    return null;
  }
}

class Cdp {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 1;
    this.pending = new Map();
    this.ready = new Promise((res, rej) => {
      this.ws.addEventListener("open", res);
      this.ws.addEventListener("error", rej);
    });
    this.ws.addEventListener("message", (ev) => {
      const m = JSON.parse(String(ev.data));
      if (m.id && this.pending.has(m.id)) {
        const { res, rej } = this.pending.get(m.id);
        this.pending.delete(m.id);
        if (m.error) rej(new Error(JSON.stringify(m.error)));
        else res(m.result);
      }
    });
  }
  async send(method, params = {}) {
    await this.ready;
    const id = this.id++;
    return new Promise((res, rej) => {
      this.pending.set(id, { res, rej });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async evalJson(fnBody) {
    const r = await this.send("Runtime.evaluate", {
      expression: `JSON.stringify((() => { ${fnBody} })())`,
      awaitPromise: true,
      returnByValue: true,
    });
    if (r.exceptionDetails) {
      throw new Error(r.exceptionDetails.text || "eval error");
    }
    return JSON.parse(r.result.value);
  }
  async move(x, y) {
    await this.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
  }
  async click(x, y) {
    await this.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
    await this.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
  }
  async escape() {
    await this.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
    await this.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  }
  async screenshot(outPath) {
    const r = await this.send("Page.captureScreenshot", { format: "png", fromSurface: true });
    fs.writeFileSync(outPath, Buffer.from(r.data, "base64"));
  }
  close() {
    try { this.ws.close(); } catch {}
  }
}

async function waitCdp(port) {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await httpRequest(`http://127.0.0.1:${port}/json/list`);
      const list = JSON.parse(r.body.toString("utf8"));
      const p = list.find((t) => t.type === "page" && t.webSocketDebuggerUrl);
      if (p) return p.webSocketDebuggerUrl;
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("CDP timeout");
}

const CAPTURE_OVERLAYS_FN = `
  const PROPS = [
    "display", "position", "flex-direction", "align-items", "justify-content", "gap",
    "width", "height", "min-width", "max-width", "max-height",
    "padding-top", "padding-right", "padding-bottom", "padding-left",
    "border-top-width", "border-top-color", "border-radius",
    "background-color", "color", "opacity", "box-shadow", "backdrop-filter",
    "font-family", "font-size", "font-weight", "line-height",
    "z-index", "cursor", "overflow-y"
  ];
  function pickStyles(el) {
    const cs = getComputedStyle(el);
    const out = {};
    for (const p of PROPS) {
      const v = cs.getPropertyValue(p);
      if (v) out[p] = v;
    }
    return out;
  }
  function dumpNode(el, depth) {
    if (depth > 8) return null;
    const r = el.getBoundingClientRect();
    const tag = el.tagName.toLowerCase();
    const attrs = {};
    for (const a of el.attributes) {
      if (a.name === "class" || a.name === "role" || a.name === "type" ||
          a.name === "placeholder" || a.name.startsWith("aria-") || a.name.startsWith("data-")) {
        attrs[a.name] = a.value;
      }
    }
    const ownText = Array.from(el.childNodes)
      .filter(n => n.nodeType === 3)
      .map(n => n.textContent.trim())
      .filter(Boolean)
      .join(" ");
    const node = {
      tag,
      attrs,
      text: ownText || undefined,
      rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
      styles: (depth <= 3 || attrs.role || tag === "button" || tag === "input" || tag === "span" || tag === "svg")
        ? pickStyles(el) : undefined,
    };
    if (tag === "svg") {
      node.svgHtml = el.outerHTML;
      return node;
    }
    const children = [];
    for (const ch of el.children) {
      const d = dumpNode(ch, depth + 1);
      if (d) children.push(d);
    }
    if (children.length) node.children = children;
    return node;
  }
  const selectors = [
    '[role="menu"]',
    '[role="dialog"]',
    '[data-radix-popper-content-wrapper]',
    '[data-floating-ui-portal]',
    '.agy-overlay'
  ];
  const seen = new Set();
  const roots = [];
  for (const sel of selectors) {
    for (const el of document.querySelectorAll(sel)) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      // Skip if ancestor already in seen
      let p = el.parentElement;
      let dup = false;
      while (p) { if (seen.has(p)) { dup = true; break; } p = p.parentElement; }
      if (dup) continue;
      seen.add(el);
      roots.push(dumpNode(el, 0));
    }
  }
  return roots;
`;

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const daemon = JSON.parse(fs.readFileSync(DAEMON_JSON, "utf8"));
  const token = await mintToken(daemon.httpPort, daemon.csrfToken);
  const url = token
    ? `http://127.0.0.1:${daemon.httpPort}/?hostTheme=dark#t=${encodeURIComponent(token)}`
    : `http://127.0.0.1:${daemon.httpPort}/?hostTheme=dark`;

  const userDataDir = `/tmp/csg-menus-cap-${process.pid}`;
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
    cdp = new Cdp(await waitCdp(CDP_PORT));
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: VIEWPORT.width,
      height: VIEWPORT.height,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await cdp.send("Page.navigate", { url });
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 400));
      const n = await cdp.evalJson(`return document.querySelectorAll("button").length;`);
      if (n > 15) break;
    }
    await new Promise((r) => setTimeout(r, 1200));

    // Also capture body data attributes
    const bodyAttrs = await cdp.evalJson(`
      const out = {};
      for (const a of document.body.attributes) out[a.name] = a.value;
      return { body: out, html: document.documentElement.className };
    `);

    const targets = [
      { id: "05_model_picker", find: (c) => c.label.startsWith("Select model") },
      { id: "09_composer_plus_menu", find: (c) => c.label === "Add Context" },
      { id: "10_execution_mode_menu", find: (c) => c.label.startsWith("Agent permissions preset") },
      { id: "11_workspace_picker", find: (c) => c.label.startsWith("Select project") },
      { id: "12_checkout_picker", find: (c) => c.label === "Select Environment" || (c.y > 800 && c.y < 890 && /main|Checkout|Worktree|Branch/i.test(c.text)) },
      { id: "13_header_more_menu", find: (c) => c.label === "More actions" },
      { id: "14_customize_sidebar", find: (c) => c.label === "Customize Sidebar" },
      { id: "15_pinned_actions", find: (c) => c.label === "Pinned Actions" },
      { id: "16_conversation_more", find: (c) => c.label === "More options" && c.y > 190 && c.y < 300 },
      { id: "17_hotbox", find: (c) => c.label === "Hotbox" },
    ];

    const summary = [];
    for (const t of targets) {
      await cdp.escape();
      await new Promise((r) => setTimeout(r, 300));
      const controls = await cdp.evalJson(`
        return Array.from(document.querySelectorAll("button, [role=button]")).map(el => {
          const r = el.getBoundingClientRect();
          return {
            text: (el.innerText || "").trim().slice(0, 80),
            label: el.getAttribute("aria-label") || el.getAttribute("title") || "",
            x: Math.round(r.x + r.width / 2),
            y: Math.round(r.y + r.height / 2),
            rx: Math.round(r.x),
            ry: Math.round(r.y),
            w: Math.round(r.width),
            h: Math.round(r.height),
          };
        }).filter(c => c.w > 0 && c.h > 0);
      `);
      const hit = controls.find(t.find);
      if (!hit) {
        summary.push({ id: t.id, status: "not_found" });
        continue;
      }
      await cdp.click(hit.x, hit.y);
      await new Promise((r) => setTimeout(r, 600));
      const overlays = await cdp.evalJson(CAPTURE_OVERLAYS_FN);
      await cdp.screenshot(path.join(OUT_DIR, `${t.id}.png`));
      fs.writeFileSync(
        path.join(OUT_DIR, `${t.id}.json`),
        JSON.stringify({ id: t.id, trigger: hit, overlayCount: overlays.length, overlays }, null, 2)
      );
      summary.push({ id: t.id, status: "captured", trigger: hit.label || hit.text, overlays: overlays.length });

      // Submenu probe for 05_model_picker (hover first model item) and 13_header_more_menu (hover Plugins)
      if (t.id === "05_model_picker" && overlays.length > 0) {
        await cdp.move(820, 770);
        await new Promise((r) => setTimeout(r, 500));
        const subOverlays = await cdp.evalJson(CAPTURE_OVERLAYS_FN);
        await cdp.screenshot(path.join(OUT_DIR, `05_model_picker_submenu.png`));
        fs.writeFileSync(
          path.join(OUT_DIR, `05_model_picker_submenu.json`),
          JSON.stringify({ id: "05_model_picker_submenu", trigger: "hover Gemini Neon", overlayCount: subOverlays.length, overlays: subOverlays }, null, 2)
        );
        summary.push({ id: "05_model_picker_submenu", status: "captured", overlays: subOverlays.length });
      }
      if (t.id === "13_header_more_menu" && overlays.length > 0) {
        await cdp.move(1640, 56);
        await new Promise((r) => setTimeout(r, 500));
        const subOverlays = await cdp.evalJson(CAPTURE_OVERLAYS_FN);
        await cdp.screenshot(path.join(OUT_DIR, `13_header_more_submenu.png`));
        fs.writeFileSync(
          path.join(OUT_DIR, `13_header_more_submenu.json`),
          JSON.stringify({ id: "13_header_more_submenu", trigger: "hover Plugins", overlayCount: subOverlays.length, overlays: subOverlays }, null, 2)
        );
        summary.push({ id: "13_header_more_submenu", status: "captured", overlays: subOverlays.length });
      }

      await cdp.escape();
      await new Promise((r) => setTimeout(r, 250));
    }

    fs.writeFileSync(
      path.join(OUT_DIR, "summary.json"),
      JSON.stringify({ generatedAt: new Date().toISOString(), bodyAttrs, menus: summary }, null, 2)
    );
    console.log("[menus-capture]", JSON.stringify(summary, null, 2));
  } finally {
    if (cdp) cdp.close();
    try { brave.kill("SIGTERM"); } catch {}
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
  }
}

main().catch((err) => {
  console.error("[menus-capture] FATAL:", err);
  process.exit(1);
});
