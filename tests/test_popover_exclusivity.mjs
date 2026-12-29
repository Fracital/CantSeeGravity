#!/usr/bin/env node
/*
 * Popover exclusivity verification for window.CSGOverlayCoordinator.
 * Default mode runs unit tests in a VM sandbox (classic script compatibility,
 * claim/release/closeAll, re-entrancy, error isolation, Escape/popstate, and
 * simulated stopImmediatePropagation handoff across 6 popover managers).
 * Pass --dist to run headless Chrome pairwise dropdown checks against dist/web/.
 * Pure Node.js standard library (zero npm/npx).
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import vm from "node:vm";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const COORD_PATH = path.join(ROOT, "web/ui/menus/overlay_coordinator.js");

function createFakeWindow() {
  const listeners = new Map();
  const dispatched = [];

  class FakeCustomEvent {
    constructor(type, init = {}) {
      this.type = type;
      this.detail = init.detail;
      this.defaultPrevented = false;
      this.propagationStopped = false;
      this.immediateStopped = false;
    }
    preventDefault() {
      this.defaultPrevented = true;
    }
    stopPropagation() {
      this.propagationStopped = true;
    }
    stopImmediatePropagation() {
      this.propagationStopped = true;
      this.immediateStopped = true;
    }
  }

  const win = {
    CustomEvent: FakeCustomEvent,
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      const list = listeners.get(type);
      if (!list) return;
      const idx = list.indexOf(fn);
      if (idx >= 0) list.splice(idx, 1);
    },
    dispatchEvent(ev) {
      dispatched.push({ type: ev.type, detail: ev.detail });
      const list = (listeners.get(ev.type) || []).slice();
      for (const fn of list) {
        if (ev.immediateStopped) break;
        fn(ev);
      }
      return !ev.defaultPrevented;
    },
    __listeners: listeners,
    __dispatched: dispatched
  };

  return win;
}

function loadCoordinator(win) {
  const src = fs.readFileSync(COORD_PATH, "utf8");
  assert.ok(!/^\s*export\s/m.test(src), "overlay_coordinator.js must not use ES export syntax");
  const ctx = vm.createContext({
    window: win,
    CustomEvent: win.CustomEvent,
    Map,
    Array,
    String
  });
  vm.runInContext(src, ctx, { filename: COORD_PATH });
  return win.CSGOverlayCoordinator;
}

function runUnitTests() {
  const win = createFakeWindow();
  const coord = loadCoordinator(win);

  assert.ok(coord, "CSGOverlayCoordinator must attach to window");
  assert.equal(coord.hasActive(), false);
  assert.deepEqual(coord.getActiveIds(), []);

  // Double-load guard preserves instance and does not duplicate listeners.
  const keyCountBefore = (win.__listeners.get("keydown") || []).length;
  const popCountBefore = (win.__listeners.get("popstate") || []).length;
  const coord2 = loadCoordinator(win);
  assert.equal(coord2, coord, "double-load must preserve CSGOverlayCoordinator reference");
  assert.equal((win.__listeners.get("keydown") || []).length, keyCountBefore);
  assert.equal((win.__listeners.get("popstate") || []).length, popCountBefore);

  // Basic claim, release, and close event dispatch.
  const closed = [];
  const events = [];
  win.addEventListener("csg:close-all-popovers", (ev) => {
    events.push(ev.detail?.except ?? null);
  });

  coord.claim("a", () => closed.push("a"));
  assert.equal(coord.hasActive(), true);
  assert.deepEqual(coord.getActiveIds(), ["a"]);
  assert.deepEqual(events, ["a"]);

  coord.claim("b", () => closed.push("b"));
  assert.deepEqual(closed, ["a"]);
  assert.deepEqual(coord.getActiveIds(), ["b"]);
  assert.deepEqual(events, ["a", "b"]);

  // Re-claiming same id does not invoke its own previous closeFn.
  coord.claim("b", () => closed.push("b2"));
  assert.deepEqual(closed, ["a"]);
  assert.deepEqual(coord.getActiveIds(), ["b"]);

  coord.release("b");
  assert.equal(coord.hasActive(), false);
  assert.deepEqual(coord.getActiveIds(), []);

  // closeAll(exceptId) keeps only exceptId open.
  const closed2 = [];
  coord.claim("p1", () => closed2.push("p1"));
  assert.equal(coord.hasActive(), true);
  coord.closeAll("p1");
  assert.deepEqual(closed2, []);
  assert.deepEqual(coord.getActiveIds(), ["p1"]);
  assert.equal(events[events.length - 1], "p1");

  coord.closeAll("");
  assert.deepEqual(closed2, ["p1"]);
  assert.equal(coord.hasActive(), false);
  assert.equal(events[events.length - 1], "");

  // Re-entrancy: closeFn calling release/claim/closeAll must not recurse infinitely.
  let reentryHits = 0;
  coord.claim("re-a", () => {
    reentryHits++;
    coord.release("re-a");
    coord.closeAll("");
  });
  coord.claim("re-b", () => {
    reentryHits++;
  });
  assert.equal(reentryHits, 1, "re-entrant closeFn must run exactly once");
  assert.deepEqual(coord.getActiveIds(), ["re-b"]);

  // Re-entrant event listener calling closeAll must not loop.
  let loopGuardCount = 0;
  const loopListener = () => {
    loopGuardCount++;
    if (loopGuardCount < 5) coord.closeAll("");
  };
  win.addEventListener("csg:close-all-popovers", loopListener);
  coord.closeAll("");
  assert.equal(loopGuardCount, 1, "csg:close-all-popovers must not re-enter recursively");
  win.removeEventListener("csg:close-all-popovers", loopListener);

  // Error isolation: throwing closeFn must not break claim or other teardowns.
  const errEvents = [];
  const errWin = createFakeWindow();
  const errCoord = loadCoordinator(errWin);
  errCoord.claim("boom", () => {
    errEvents.push("boom");
    throw new Error("boom teardown");
  });
  errWin.addEventListener("csg:close-all-popovers", (ev) => {
    errEvents.push(`ev:${ev.detail?.except}`);
  });
  assert.doesNotThrow(() => {
    errCoord.claim("safe", () => errEvents.push("safe"));
  });
  assert.deepEqual(errCoord.getActiveIds(), ["safe"]);
  assert.deepEqual(errEvents, ["boom", "ev:safe"]);

  // Escape closes active overlays unless defaultPrevented is true.
  const escEvPrevented = new errWin.CustomEvent("keydown");
  escEvPrevented.key = "Escape";
  escEvPrevented.preventDefault();
  errWin.dispatchEvent(escEvPrevented);
  assert.deepEqual(errCoord.getActiveIds(), ["safe"], "defaultPrevented Escape must not close");

  const escEv = new errWin.CustomEvent("keydown");
  escEv.key = "Escape";
  errWin.dispatchEvent(escEv);
  assert.deepEqual(errCoord.getActiveIds(), [], "Escape must close active overlay");
  assert.deepEqual(errEvents, ["boom", "ev:safe", "safe", "ev:"]);

  // popstate closes active overlays.
  const popClosed = [];
  errCoord.claim("route-pop", () => popClosed.push("route-pop"));
  errWin.dispatchEvent(new errWin.CustomEvent("popstate"));
  assert.deepEqual(popClosed, ["route-pop"]);
  assert.deepEqual(errCoord.getActiveIds(), []);

  // Simulated stopImmediatePropagation() click handoff across 6 popover managers.
  const handoffWin = createFakeWindow();
  const handoffCoord = loadCoordinator(handoffWin);
  const managerNames = [
    "shell-popover",
    "composer-popover",
    "modelpop",
    "profile-dropdown",
    "menus-runtime",
    "context-menus"
  ];
  const openState = new Map();
  const triggers = new Map();

  for (const name of managerNames) {
    openState.set(name, false);
    const closeSelf = () => {
      openState.set(name, false);
      handoffCoord.release(name);
    };
    handoffWin.addEventListener("csg:close-all-popovers", (ev) => {
      if (ev?.detail?.except !== name) closeSelf();
    });
    const openSelf = () => {
      openState.set(name, true);
      handoffCoord.claim(name, closeSelf);
    };
    // Simulate each manager calling ev.stopImmediatePropagation() on trigger click.
    triggers.set(name, () => {
      const clickEv = new handoffWin.CustomEvent("click");
      clickEv.stopImmediatePropagation();
      if (openState.get(name)) closeSelf();
      else openSelf();
    });
  }

  // Pairwise transitions across all 6 managers.
  let transitions = 0;
  for (const from of managerNames) {
    for (const to of managerNames) {
      if (from === to) continue;
      handoffCoord.closeAll("");
      triggers.get(from)();
      assert.equal(countOpen(openState), 1, `expected 1 open after opening ${from}`);
      triggers.get(to)();
      transitions++;
      assert.ok(
        countOpen(openState) <= 1,
        `expected <= 1 open after ${from} -> ${to}, got ${countOpen(openState)}`
      );
      assert.equal(openState.get(from), false, `${from} must close when ${to} opens`);
      assert.equal(openState.get(to), true, `${to} must open after clicking from ${from}`);
      assert.deepEqual(handoffCoord.getActiveIds(), [to]);
    }
  }

  handoffCoord.closeAll("");
  assert.equal(countOpen(openState), 0);
  assert.equal(handoffCoord.hasActive(), false);

  console.log(
    `[PASS] test_popover_exclusivity.mjs mode=unit managers=${managerNames.length} transitions=${transitions} reentry=ok errors=isolated`
  );
}

function countOpen(map) {
  let n = 0;
  for (const v of map.values()) {
    if (v) n++;
  }
  return n;
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".wasm": "application/wasm",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2"
};

async function runDistTests() {
  const distDir = path.join(ROOT, "dist/web");
  assert.ok(fs.existsSync(path.join(distDir, "index.html")), "dist/web/index.html missing");

  const server = http.createServer((req, res) => {
    const urlPath = (req.url || "/").split("?")[0];
    const rel = urlPath === "/" ? "index.html" : urlPath.replace(/^\/+/, "");
    let full = path.join(distDir, rel);
    if (fs.existsSync(full) && fs.statSync(full).isDirectory()) {
      full = path.join(full, "index.html");
    }
    if (!fs.existsSync(full)) {
      res.writeHead(404);
      res.end("not found");
      return;
    }
    const ext = path.extname(full);
    res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
    fs.createReadStream(full).pipe(res);
  });

  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const port = server.address().port;
  const base = `http://127.0.0.1:${port}`;

  const chromeBin = [
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/usr/bin/google-chrome",
    "/usr/bin/brave-browser"
  ].find((p) => fs.existsSync(p));
  assert.ok(chromeBin, "headless Chrome binary required for --dist");

  const dbgPort = 19600 + Math.floor(Math.random() * 300);
  const tmpDir = fs.mkdtempSync("/tmp/csg-popovers-");
  const proc = spawn(
    chromeBin,
    [
      "--headless=new",
      "--no-sandbox",
      "--disable-gpu",
      `--user-data-dir=${tmpDir}`,
      `--remote-debugging-port=${dbgPort}`,
      "--window-size=1440,900",
      "about:blank"
    ],
    { stdio: "ignore" }
  );

  try {
    let wsUrl = null;
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 150));
      try {
        const list = await (await fetch(`http://127.0.0.1:${dbgPort}/json`)).json();
        const page = list.find((t) => t.type === "page");
        if (page?.webSocketDebuggerUrl) {
          wsUrl = page.webSocketDebuggerUrl;
          break;
        }
      } catch (_err) {}
    }
    assert.ok(wsUrl, "CDP websocket unavailable");

    const ws = new WebSocket(wsUrl);
    await new Promise((r, j) => {
      ws.onopen = r;
      ws.onerror = j;
    });

    let id = 1;
    const waiters = new Map();
    ws.addEventListener("message", (ev) => {
      const d = JSON.parse(ev.data);
      if (d.id && waiters.has(d.id)) {
        const { resolve, reject } = waiters.get(d.id);
        waiters.delete(d.id);
        if (d.error) reject(new Error(d.error.message));
        else resolve(d.result);
      }
    });

    const send = (method, params = {}) =>
      new Promise((resolve, reject) => {
        const myId = id++;
        waiters.set(myId, { resolve, reject });
        ws.send(JSON.stringify({ id: myId, method, params }));
      });

    await send("Page.enable");
    await send("Runtime.enable");
    await send("Page.navigate", { url: `${base}/` });

    // Wait for shell hydration.
    for (let i = 0; i < 100; i++) {
      const res = await send("Runtime.evaluate", {
        returnByValue: true,
        expression: `(() => ({
          ready: document.readyState === "complete",
          hasCoord: !!window.CSGOverlayCoordinator,
          hasShell: !!document.getElementById("csg-jail-switcher")
        }))()`
      });
      const v = res.result?.value;
      if (v && v.ready && v.hasShell) break;
      await new Promise((r) => setTimeout(r, 100));
    }

    // Give deferred scripts a brief settle window.
    await new Promise((r) => setTimeout(r, 300));

    const triggers = [
      { name: "remote", selectors: ["#csg-remote-switcher", "#remote-host-switcher"] },
      { name: "jail", selectors: ["#csg-jail-switcher", "#jail-selector-trigger"] },
      { name: "project", selectors: ["#csg-workspace-picker", "#project-selector-trigger", "[aria-label^='Select project']"] },
      { name: "branch", selectors: ["#csg-branch-picker", "#branch-pill-trigger", "[aria-label='Select branch']"] },
      { name: "plus", selectors: ["#add-context-button", "[aria-label='Add Context']"] },
      { name: "model", selectors: ["#model-selector-trigger", "[aria-label^='Select model']"] },
      { name: "permissions", selectors: ["#permissions-selector-trigger", "[aria-label^='Agent permissions']"] },
      { name: "profile", selectors: ["#sidebar-account-footer-button"] },
      { name: "downloads", selectors: ["#tabstrip-downloads-btn", "#tabstrip-downloads-button"] },
      { name: "more", selectors: ["#titlebar-more-actions"] },
      { name: "usage", selectors: ["#agy-sidebar-usage-toggle-btn", "#titlebar-usage-toggle"] }
    ];

    const available = [];
    for (const t of triggers) {
      const res = await send("Runtime.evaluate", {
        returnByValue: true,
        expression: `(() => {
          const sels = ${JSON.stringify(t.selectors)};
          for (const s of sels) {
            const el = document.querySelector(s);
            if (!el) continue;
            const r = el.getBoundingClientRect();
            const cs = getComputedStyle(el);
            if (r.width > 0 && r.height > 0 && cs.display !== "none" && cs.visibility !== "hidden") {
              return s;
            }
          }
          return null;
        })()`
      });
      if (res.result?.value) {
        available.push({ name: t.name, selector: res.result.value });
      }
    }
    assert.ok(available.length >= 2, `expected visible triggers, found ${JSON.stringify(available)}`);

    const countPopupsExpr = `(() => {
      const cands = Array.from(document.querySelectorAll([
        ".csg-popover-menu",
        ".csg-menu-surface",
        ".csg-shell-popover",
        ".csg-composer-popover",
        "#agy-account-menu",
        "#csg-downloads-dropdown",
        "#csg-usage-popover",
        "#agy-usage-popover",
        "#ssh-machine-switcher-menu",
        "[data-testid='context-menu-popup']",
        "[data-testid='jj-worktree-menu']",
        "[role='menu']",
        "[role='listbox']"
      ].join(",")));
      const isVisible = (el) => {
        if (!el || el.hidden || el.getAttribute("aria-hidden") === "true") return false;
        if (el.hasAttribute("data-closed") && !el.hasAttribute("data-open")) return false;
        const cs = getComputedStyle(el);
        if (cs.display === "none" || cs.visibility === "hidden" || parseFloat(cs.opacity || "1") === 0) return false;
        const r = el.getBoundingClientRect();
        return r.width > 4 && r.height > 4;
      };
      const vis = cands.filter(isVisible);
      // Collapse descendants so a menu inside its own popover wrapper counts as 1.
      const roots = vis.filter((el) => !vis.some((other) => other !== el && other.contains(el)));
      return {
        count: roots.length,
        ids: roots.map((el) => el.id || el.getAttribute("data-menu-id") || el.getAttribute("data-testid") || el.className.toString().slice(0, 48))
      };
    })()`;

    let checked = 0;
    const failures = [];
    for (let i = 0; i < available.length; i++) {
      for (let j = 0; j < available.length; j++) {
        if (i === j) continue;
        const a = available[i];
        const b = available[j];

        await send("Runtime.evaluate", {
          expression: `document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); window.CSGOverlayCoordinator?.closeAll?.("");`
        });
        await new Promise((r) => setTimeout(r, 40));

        await send("Runtime.evaluate", {
          expression: `document.querySelector(${JSON.stringify(a.selector)})?.click();`
        });
        await new Promise((r) => setTimeout(r, 60));
        const afterA = (await send("Runtime.evaluate", { returnByValue: true, expression: countPopupsExpr })).result?.value;
        checked++;
        if (!afterA || afterA.count > 1) {
          failures.push(`after ${a.name}: count=${afterA?.count} (${JSON.stringify(afterA?.ids)})`);
        }

        await send("Runtime.evaluate", {
          expression: `document.querySelector(${JSON.stringify(b.selector)})?.click();`
        });
        await new Promise((r) => setTimeout(r, 60));
        const afterB = (await send("Runtime.evaluate", { returnByValue: true, expression: countPopupsExpr })).result?.value;
        checked++;
        if (!afterB || afterB.count > 1) {
          failures.push(`transition ${a.name} -> ${b.name}: count=${afterB?.count} (${JSON.stringify(afterB?.ids)})`);
        }
      }
    }

    assert.equal(failures.length, 0, `popover exclusivity violations: ${failures.join("; ")}`);
    ws.close();
    console.log(
      `[PASS] test_popover_exclusivity.mjs mode=dist triggers=${available.length} checks=${checked} maxOpen=1`
    );
  } finally {
    proc.kill("SIGKILL");
    fs.rmSync(tmpDir, { recursive: true, force: true });
    server.close();
  }
}

if (process.argv.includes("--dist")) {
  await runDistTests();
} else {
  runUnitTests();
}
