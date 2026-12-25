#!/usr/bin/env node
/**
 * Live Antigravity menu & submenu DOM diff dumper.
 * Opens the live Hub UI at 1829x983, captures a baseline DOM node signature set,
 * then opens each menu/submenu (Settings + tabs, Composer +, Execution Mode,
 * Model Picker, Header More ..., Search, Automations, Plugins), diffs the
 * added/removed/resized DOM nodes, and saves structured diffs + screenshots
 * under parity/dom/menus/diffs/ and parity/screenshots/.
 */
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { spawn } from "node:child_process";

const PARITY_DIR = "/home/dev/src/cantseegravity/parity";
const DIFF_DIR = path.join(PARITY_DIR, "dom/menus/diffs");
const SHOT_DIR = path.join(PARITY_DIR, "screenshots");
const DAEMON_JSON = "/home/dev/.gemini/antigravity/daemon/ls_14b5b8b4e06bc747.json";
const CDP_PORT = 9241;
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

const SNAPSHOT_FN = `
  const els = Array.from(document.querySelectorAll("body *"));
  const out = [];
  for (const el of els) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    const tag = el.tagName.toLowerCase();
    const role = el.getAttribute("role") || "";
    const label = el.getAttribute("aria-label") || el.getAttribute("title") || "";
    const text = Array.from(el.childNodes)
      .filter(n => n.nodeType === 3)
      .map(n => n.textContent.trim())
      .filter(Boolean)
      .join(" ")
      .slice(0, 80);
    if (!role && !label && !text && !["button","a","input","textarea","dialog","menu"].includes(tag)) continue;
    const sig = tag + "|" + role + "|" + label + "|" + text;
    out.push({
      sig,
      tag,
      role: role || undefined,
      label: label || undefined,
      text: text || undefined,
      x: Math.round(r.x),
      y: Math.round(r.y),
      w: Math.round(r.width),
      h: Math.round(r.height),
    });
  }
  return out;
`;

function diffSnapshots(before, after) {
  const beforeMap = new Map(before.map((n) => [n.sig, n]));
  const afterMap = new Map(after.map((n) => [n.sig, n]));
  const added = [];
  const removed = [];
  const moved = [];
  for (const [sig, n] of afterMap) {
    if (!beforeMap.has(sig)) added.push(n);
    else {
      const b = beforeMap.get(sig);
      if (Math.abs(b.x - n.x) > 4 || Math.abs(b.y - n.y) > 4 || Math.abs(b.w - n.w) > 4 || Math.abs(b.h - n.h) > 4) {
        moved.push({ sig, before: { x: b.x, y: b.y, w: b.w, h: b.h }, after: { x: n.x, y: n.y, w: n.w, h: n.h } });
      }
    }
  }
  for (const [sig, n] of beforeMap) {
    if (!afterMap.has(sig)) removed.push(n);
  }
  return { addedCount: added.length, removedCount: removed.length, movedCount: moved.length, added, removed, moved: moved.slice(0, 40) };
}

async function main() {
  fs.mkdirSync(DIFF_DIR, { recursive: true });
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  const daemon = JSON.parse(fs.readFileSync(DAEMON_JSON, "utf8"));
  const token = await mintToken(daemon.httpPort, daemon.csrfToken);
  const url = token
    ? `http://127.0.0.1:${daemon.httpPort}/?hostTheme=dark#t=${encodeURIComponent(token)}`
    : `http://127.0.0.1:${daemon.httpPort}/?hostTheme=dark`;

  const userDataDir = `/tmp/csg-menudiff-${process.pid}`;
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

    const menus = [
      { id: "08_settings_modal", find: (c) => c.text === "Settings" },
      { id: "09_composer_plus_menu", find: (c) => c.y > 850 && c.x > 600 && c.x < 800 && (c.label.includes("Add") || c.label.includes("Attach") || c.text === "+") },
      { id: "10_execution_mode_menu", find: (c) => c.y > 850 && /Turbo|Auto|Fast|Plan/i.test(c.text) },
      { id: "11_workspace_picker", find: (c) => c.y > 800 && c.y < 890 && c.text.includes("cantseegravity") },
      { id: "12_checkout_picker", find: (c) => c.y > 800 && c.y < 890 && /Checkout|Worktree|Branch/i.test(c.text) },
      { id: "13_header_more_menu", find: (c) => c.y < 60 && c.x > 1700 && /More|Options|Menu/i.test(c.label) },
    ];

    const summary = [];
    for (const m of menus) {
      await cdp.escape();
      await new Promise((r) => setTimeout(r, 300));
      const before = await cdp.evalJson(SNAPSHOT_FN);
      const controls = await cdp.evalJson(`
        return Array.from(document.querySelectorAll("button, [role=button]")).map(el => {
          const r = el.getBoundingClientRect();
          return {
            text: (el.innerText || "").trim().slice(0, 80),
            label: el.getAttribute("aria-label") || el.getAttribute("title") || "",
            x: Math.round(r.x + r.width / 2),
            y: Math.round(r.y + r.height / 2),
            w: Math.round(r.width),
            h: Math.round(r.height),
          };
        }).filter(c => c.w > 0 && c.h > 0);
      `);
      const hit = controls.find(m.find);
      if (!hit) {
        summary.push({ id: m.id, status: "not_found" });
        continue;
      }
      await cdp.click(hit.x, hit.y);
      await new Promise((r) => setTimeout(r, 700));
      const after = await cdp.evalJson(SNAPSHOT_FN);
      const diff = diffSnapshots(before, after);
      await cdp.screenshot(path.join(SHOT_DIR, `${m.id}.png`));
      fs.writeFileSync(
        path.join(DIFF_DIR, `${m.id}.json`),
        JSON.stringify({ id: m.id, trigger: hit, diff }, null, 2)
      );
      summary.push({
        id: m.id,
        status: "captured",
        trigger: hit.text || hit.label,
        added: diff.addedCount,
        removed: diff.removedCount,
        moved: diff.movedCount,
      });
      await cdp.escape();
      await new Promise((r) => setTimeout(r, 300));
    }

    fs.writeFileSync(path.join(DIFF_DIR, "summary.json"), JSON.stringify({ generatedAt: new Date().toISOString(), menus: summary }, null, 2));
    console.log("[menu-diffs]", JSON.stringify(summary));
  } finally {
    if (cdp) cdp.close();
    try { brave.kill("SIGTERM"); } catch {}
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
  }
}

main().catch((err) => {
  console.error("[menu-diffs] FATAL:", err);
  process.exit(1);
});
