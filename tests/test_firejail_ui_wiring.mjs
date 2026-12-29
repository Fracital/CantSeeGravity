#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(String(k), String(v)); },
    removeItem: (k) => { map.delete(String(k)); },
    clear: () => { map.clear(); },
  };
}

function createFakeElement(tag) {
  const attrs = new Map();
  const listeners = new Map();
  const children = [];
  let html = "";
  const el = {
    tagName: String(tag || "div").toUpperCase(),
    className: "",
    textContent: "",
    parentNode: null,
    isConnected: true,
    setAttribute(k, v) { attrs.set(k, String(v)); },
    getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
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
    appendChild(child) {
      child.parentNode = el;
      children.push(child);
      return child;
    },
    remove() {
      el.isConnected = false;
      if (el.parentNode) {
        const idx = el.parentNode._children.indexOf(el);
        if (idx >= 0) el.parentNode._children.splice(idx, 1);
        el.parentNode = null;
      }
    },
    closest(sel) {
      if (sel === "[data-base-ui-portal]" && (attrs.has("data-base-ui-portal") || el.getAttribute("data-base-ui-portal") !== null)) {
        return el;
      }
      return el.parentNode && el.parentNode.closest ? el.parentNode.closest(sel) : null;
    },
    querySelector(sel) {
      if (sel === '[data-testid="firejail-tab-mount"]') {
        if (!el._fjMount && html.includes('data-testid="firejail-tab-mount"')) {
          el._fjMount = createFakeElement("div");
          el._fjMount.setAttribute("data-testid", "firejail-tab-mount");
        }
        return el._fjMount || null;
      }
      if (sel === '[data-testid="ssh-connect-dialog"]') {
        if (html.includes('data-testid="ssh-connect-dialog"')) {
          return { closest: (s) => (s === "[data-base-ui-portal]" ? el.parentNode?.parentNode || el : null) };
        }
        for (const c of children) {
          const hit = c.querySelector(sel);
          if (hit) return hit;
        }
      }
      if (sel === '[data-testid="firejail-command-preview"]') {
        if (html.includes('data-testid="firejail-command-preview"')) {
          el._previewEl = el._previewEl || createFakeElement("pre");
          return el._previewEl;
        }
      }
      if (sel === '[data-testid="ssh-host-label"]') {
        return globalThis.__fakeBadge || null;
      }
      return null;
    },
    querySelectorAll() {
      return [];
    },
    get _children() { return children; },
    get innerHTML() { return html; },
    set innerHTML(v) {
      html = String(v ?? "");
      el._fjMount = null;
      el._previewEl = null;
    },
  };
  return el;
}

class FakeCustomEvent {
  constructor(type, init = {}) {
    this.type = type;
    this.detail = init.detail;
  }
}

const dispatched = [];
const windowListeners = new Map();
const storage = createMemoryStorage();
const fakeBody = createFakeElement("body");
const fakeBadge = createFakeElement("span");
fakeBadge.setAttribute("data-testid", "ssh-host-label");
globalThis.__fakeBadge = fakeBadge;

globalThis.CustomEvent = FakeCustomEvent;
globalThis.window = {
  localStorage: storage,
  location: { hostname: "kali.best" },
  addEventListener(type, fn) {
    if (!windowListeners.has(type)) windowListeners.set(type, []);
    windowListeners.get(type).push(fn);
  },
  dispatchEvent(ev) {
    dispatched.push(ev);
    const list = windowListeners.get(ev.type) || [];
    for (const fn of list) fn(ev);
    return true;
  },
};
globalThis.document = {
  body: fakeBody,
  createElement: (tag) => createFakeElement(tag),
  querySelector(sel) {
    if (sel === '[data-testid="ssh-host-label"]') return fakeBadge;
    return null;
  },
  addEventListener() {},
  removeEventListener() {},
};

// Suppress background probeDevboxModels fetch during import.
globalThis.fetch = async () => ({
  ok: false,
  status: 404,
  text: async () => "not found",
});

const fj = await import("../web/ui/firejail/firejail_layer.js");
const rs = await import("../web/ui/remote/remote_surface.js");

// 1. Browser globals attached cleanly.
assert.ok(globalThis.window.CSGFirejailLayer, "window.CSGFirejailLayer must be attached");
for (const key of [
  "fetchJailsState",
  "selectExecutionTarget",
  "saveJailProfile",
  "stopJailSandbox",
  "previewJailCommand",
  "renderFirejailManagerPanel",
  "buildFirejailArgv",
  "formatShellCommand",
  "createFirejailProfileStore",
]) {
  assert.equal(typeof globalThis.window.CSGFirejailLayer[key], "function", `missing CSGFirejailLayer.${key}`);
}
assert.ok(globalThis.window.CSGRemoteSurface, "window.CSGRemoteSurface must be attached");
assert.equal(typeof globalThis.window.CSGRemoteSurface.openFirejailManager, "function");
assert.equal(typeof globalThis.window.CSGRemoteSurface.renderRemoteTrustDialog, "function");

// 2. fetchJailsState: live daemon path + offline fallback + static HTML fallback.
{
  const liveFetch = async (url, init) => {
    assert.equal(url, "https://orch.local/api/firejail/jails");
    assert.equal(init.credentials, "include");
    return {
      ok: true,
      status: 200,
      text: async () => JSON.stringify({
        ok: true,
        configPath: "/home/dev/.config/Darkmatter/User/globalStorage/e9x.firejail-manager/jails.json",
        firejailAvailable: true,
        activeMode: "firejail-host",
        activeJail: "agent-live",
        activeRemoteHost: "",
        jails: [
          {
            name: "agent-live",
            privateDir: "~/jails/agent-live",
            net: "none",
            noroot: true,
            running: true,
            pid: 4242,
          },
        ],
      }),
    };
  };
  const liveState = await fj.fetchJailsState("https://orch.local/", { fetchFn: liveFetch, storage });
  assert.equal(liveState.ok, true);
  assert.equal(liveState.source, "daemon");
  assert.equal(liveState.offline, false);
  assert.equal(liveState.firejailAvailable, true);
  assert.equal(liveState.activeMode, "firejail-host");
  assert.equal(liveState.jails[0].running, true);
  assert.equal(liveState.jails[0].pid, 4242);

  // Static CF Pages HTML 200 falls back cleanly to localStorage.
  const htmlFetch = async () => ({
    ok: true,
    status: 200,
    text: async () => "<!doctype html><title>Darkmatter</title>",
  });
  const localState = await fj.fetchJailsState("", { fetchFn: htmlFetch, storage });
  assert.equal(localState.ok, true);
  assert.equal(localState.source, "local");
  assert.equal(localState.offline, true);
  assert.deepEqual(localState.jails, []);

  // Network error falls back cleanly too.
  const throwFetch = async () => { throw new Error("ECONNREFUSED"); };
  const errState = await fj.fetchJailsState("https://offline.invalid", { fetchFn: throwFetch, storage });
  assert.equal(errState.source, "local");
  assert.equal(errState.offline, true);
}

// 3. saveJailProfile + jails.json round-trip via offline localStorage fallback.
{
  const throwFetch = async () => { throw new Error("offline"); };
  const savedHost = await fj.saveJailProfile("", {
    name: "work-host",
    privateDir: "~/jails/work-host",
    netNone: true,
    noroot: true,
    capsDropAll: true,
    seccomp: true,
    proxychainsEnabled: true,
    proxychains: "socks5 127.0.0.1 9050\n# comment ignored\nhttp 127.0.0.1 8080",
  }, { fetchFn: throwFetch, storage });
  assert.equal(savedHost.ok, true);
  assert.equal(savedHost.source, "local");
  assert.equal(savedHost.jail.net, "none");
  assert.equal(savedHost.jail.capsDropAll, true);
  assert.equal(savedHost.jail.seccomp, true);
  assert.deepEqual(savedHost.jail.proxychains, ["socks5 127.0.0.1 9050", "http 127.0.0.1 8080"]);

  const savedRemote = await fj.saveJailProfile("", {
    name: "build-rem",
    privateDir: "/srv/jails/build",
    profile: "/etc/firejail/server.profile",
    netNone: false,
    noroot: true,
    targetMode: "firejail-remote",
    remoteHost: "build.example.org",
    remoteUser: "ops",
    remotePort: 2222,
  }, { fetchFn: throwFetch, storage });
  assert.equal(savedRemote.ok, true);

  // Reload from offline store verifies persistence and JSON round-trip.
  const reloaded = await fj.fetchJailsState("", { fetchFn: throwFetch, storage });
  assert.equal(reloaded.jails.length, 2);
  const jsonText = fj.exportJailsJson(reloaded.jails);
  const reparsed = fj.importJailsJson(jsonText);
  assert.equal(reparsed.length, 2);
  assert.equal(reparsed[0].name, "work-host");
  assert.equal(reparsed[1].remoteHost, "build.example.org");
  assert.equal(reparsed[1].remotePort, 2222);

  // Validation blocks injection before fetch or storage.
  let fetchCalled = false;
  const badSave = await fj.saveJailProfile("", {
    name: "bad;id",
    privateDir: "/tmp/../etc",
  }, {
    fetchFn: async () => { fetchCalled = true; throw new Error("should not run"); },
    storage,
  });
  assert.equal(badSave.ok, false);
  assert.equal(badSave.status, 400);
  assert.equal(fetchCalled, false);
}

// 4. selectExecutionTarget: live daemon + offline fallback + CustomEvent + validation + hard 400.
{
  dispatched.length = 0;
  const liveSelect = await fj.selectExecutionTarget("https://orch.local", {
    mode: "firejail-remote",
    jail: "build-rem",
    remoteHost: "build.example.org",
    remoteUser: "ops",
    remotePort: 2222,
  }, {
    storage,
    fetchFn: async (url, init) => {
      assert.equal(url, "https://orch.local/api/firejail/select");
      const body = JSON.parse(init.body);
      assert.equal(body.mode, "firejail-remote");
      assert.equal(body.jail, "build-rem");
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({
          ok: true,
          mode: "firejail-remote",
          jail: "build-rem",
          remoteHost: "build.example.org",
          authority: "firejail-remote+build-rem@build.example.org",
          label: "JAIL: build-rem (build.example.org)",
        }),
      };
    },
  });
  assert.equal(liveSelect.ok, true);
  assert.equal(liveSelect.source, "daemon");
  assert.equal(dispatched.length, 1);
  assert.equal(dispatched[0].type, "csg:execution-target-changed");
  assert.equal(dispatched[0].detail.mode, "firejail-remote");
  assert.ok(fakeBadge.innerHTML.includes("JAIL: build-rem (build.example.org)"));

  // Check formatExecutionTargetLabel orthogonal two-layer output for all 4 modes.
  assert.equal(fj.formatExecutionTargetLabel({ mode: "host" }).label, "This Computer");
  assert.equal(fj.formatExecutionTargetLabel({ mode: "remote", remoteHost: "laptop" }).label, "SSH: laptop");
  assert.equal(fj.formatExecutionTargetLabel({ mode: "firejail-host", jail: "unblocker" }).label, "JAIL: unblocker");
  assert.equal(fj.formatExecutionTargetLabel({ mode: "firejail-remote", jail: "unblocker", remoteHost: "laptop" }).label, "JAIL: unblocker (laptop)");

  // Offline fallback dispatches event and persists selection.
  const offlineSelect = await fj.selectExecutionTarget("", {
    mode: "firejail-host",
    jail: "work-host",
  }, {
    storage,
    fetchFn: async () => { throw new Error("offline"); },
  });
  assert.equal(offlineSelect.ok, true);
  assert.equal(offlineSelect.source, "local");
  assert.equal(offlineSelect.offline, true);
  assert.equal(offlineSelect.label, "JAIL: work-host");
  assert.equal(dispatched[1].detail.authority, "firejail-host+work-host");

  // Hard 400 from daemon is NOT swallowed.
  const hard400 = await fj.selectExecutionTarget("https://orch.local", {
    mode: "host",
  }, {
    storage,
    fetchFn: async () => ({
      ok: false,
      status: 400,
      text: async () => JSON.stringify({ ok: false, error: "bad request" }),
    }),
  });
  assert.equal(hard400.ok, false);
  assert.equal(hard400.status, 400);
  assert.equal(hard400.source, "daemon");

  // Client-side injection rejected without calling fetch.
  let called = false;
  const badMode = await fj.selectExecutionTarget("https://orch.local", {
    mode: "docker",
  }, {
    storage,
    fetchFn: async () => { called = true; },
  });
  assert.equal(badMode.ok, false);
  assert.equal(badMode.status, 400);
  assert.equal(called, false);

  const badHost = await fj.selectExecutionTarget("https://orch.local", {
    mode: "remote",
    remoteHost: "-oProxyCommand=id",
  }, {
    storage,
    fetchFn: async () => { called = true; },
  });
  assert.equal(badHost.ok, false);
  assert.equal(badHost.status, 400);
  assert.equal(called, false);
}

// 5. stopJailSandbox: live daemon vs offline honesty with real shutdown argv.
{
  const okStop = await fj.stopJailSandbox("https://orch.local", {
    jail: "work-host",
    targetMode: "firejail-host",
    fetchFn: async (url, init) => {
      assert.equal(url, "https://orch.local/api/firejail/stop");
      const body = JSON.parse(init.body);
      assert.equal(body.jail, "work-host");
      return { ok: true, status: 200, text: async () => JSON.stringify({ ok: true, exitCode: 0 }) };
    },
  });
  assert.equal(okStop.ok, true);
  assert.equal(okStop.exitCode, 0);
  assert.deepEqual(okStop.argv, ["firejail", "--shutdown=work-host"]);

  const offlineStop = await fj.stopJailSandbox("", {
    jail: "build-rem",
    targetMode: "firejail-remote",
    remoteHost: "build.example.org",
    remoteUser: "ops",
    remotePort: 2222,
    fetchFn: async () => { throw new Error("offline"); },
  });
  assert.equal(offlineStop.ok, false);
  assert.equal(offlineStop.offline, true);
  assert.ok(offlineStop.shell.includes("ssh -o BatchMode=yes -p 2222 ops@build.example.org -- firejail --shutdown=build-rem"));
}

// 6. previewJailCommand: live daemon + local fallback for host, remote, firejail-host, firejail-remote.
{
  const pHost = await fj.previewJailCommand("", {
    targetMode: "firejail-host",
    jail: "work-host",
    privateDir: "~/jails/work-host",
    netNone: true,
    noroot: true,
    capsDropAll: true,
    seccomp: true,
    proxychains: ["socks5 127.0.0.1 9050"],
    cmd: "ls -la",
    offlineOnly: true,
  });
  assert.equal(pHost.ok, true);
  assert.equal(pHost.source, "local");
  assert.ok(pHost.shell.includes("firejail --name=work-host"));
  assert.ok(pHost.shell.includes("--net=none"));
  assert.ok(pHost.shell.includes("--caps.drop=all"));
  assert.ok(pHost.shell.includes("--seccomp"));
  assert.ok(pHost.shell.includes("proxychains4 -f"));

  const pRemote = await fj.previewJailCommand("", {
    action: "join",
    targetMode: "firejail-remote",
    jail: "build-rem",
    privateDir: "/srv/jails/build",
    remoteHost: "build.example.org",
    remoteUser: "ops",
    remotePort: 2222,
    cmd: ["bash", "-lc", "echo hi"],
    fetchFn: async () => { throw new Error("offline"); },
  });
  assert.equal(pRemote.ok, true);
  assert.equal(pRemote.offline, true);
  assert.ok(pRemote.shell.includes("ssh -o BatchMode=yes -p 2222 ops@build.example.org -- firejail --join=build-rem bash -lc 'echo hi'"));

  const pDaemon = await fj.previewJailCommand("https://orch.local", {
    action: "run",
    targetMode: "firejail-host",
    jail: "work-host",
    privateDir: "~/jails/work-host",
    cmd: ["pwd"],
    fetchFn: async (url) => {
      assert.equal(url, "https://orch.local/api/firejail/command");
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({
          ok: true,
          action: "run",
          mode: "firejail-host",
          argv: ["firejail", "--name=work-host", "pwd"],
          shell: "firejail --name=work-host pwd",
        }),
      };
    },
  });
  assert.equal(pDaemon.ok, true);
  assert.equal(pDaemon.source, "daemon");
  assert.equal(pDaemon.shell, "firejail --name=work-host pwd");

  const pBad = await fj.previewJailCommand("", {
    targetMode: "firejail-remote",
    jail: "bad",
    privateDir: "/srv/jails/bad",
    remoteHost: "host;rm -rf /",
    offlineOnly: true,
  });
  assert.equal(pBad.ok, false);
  assert.equal(pBad.status, 400);
}

// 7. renderFirejailManagerPanel renders all required FirejailManager fields & glass tokens.
{
  const panelRoot = createFakeElement("div");
  const ctrl = fj.renderFirejailManagerPanel(panelRoot, {
    storage,
    fetchFn: async () => { throw new Error("offline"); },
  });
  await ctrl.refresh();
  const html = panelRoot.innerHTML;
  assert.ok(html.includes('data-testid="firejail-manager-panel"'));
  assert.ok(html.includes("surface-glass"));
  assert.ok(html.includes("bg-card"));
  assert.ok(html.includes("border-border"));
  for (const mode of ["host", "remote", "firejail-host", "firejail-remote"]) {
    assert.ok(html.includes(`data-testid="firejail-mode-${mode}"`), `missing mode button ${mode}`);
  }
  for (const field of [
    "name",
    "privateDir",
    "profile",
    "netNone",
    "noroot",
    "capsDropAll",
    "seccomp",
    "proxychains",
    "remoteHost",
    "remoteUser",
    "remotePort",
  ]) {
    assert.ok(html.includes(`data-testid="firejail-field-${field}"`), `missing form field ${field}`);
  }
  assert.ok(html.includes('data-testid="firejail-command-preview"'));
  assert.ok(html.includes('data-testid="firejail-import-btn"'));
  assert.ok(html.includes('data-testid="firejail-export-btn"'));
  assert.ok(html.includes('data-testid="firejail-stop-btn"'));
  assert.ok(html.includes("work-host"));
  assert.ok(html.includes("build-rem"));
  ctrl.destroy();
}

// 8. remote_surface.js wiring: tabbed SSH + Firejail dialog and openFirejailManager().
{
  const mount = createFakeElement("div");
  const hub = rs.createRemoteHubController({ apiBase: "https://orch.local" });
  assert.equal(typeof hub.openFirejailManager, "function");
  assert.equal(typeof hub.renderRemoteTrustDialog, "function");
  assert.equal(typeof hub.fetchJailsState, "function");
  assert.equal(typeof hub.selectExecutionTarget, "function");

  const ctx = hub.openPanel(mount);
  assert.ok(ctx, "openPanel should return dialog context");
  const portal = mount._children[0];
  assert.ok(portal, "portal should be appended");
  const dlg = portal._children[1]._children[0];
  assert.ok(dlg.className.includes("surface-glass"));
  assert.ok(dlg.innerHTML.includes('data-testid="remote-tab-ssh"'));
  assert.ok(dlg.innerHTML.includes('data-testid="remote-tab-firejail"'));
  assert.ok(dlg.innerHTML.includes('data-testid="open-firejail-manager-btn"'));

  // Calling openFirejailManager on an already-open SSH dialog switches tab instead of closing.
  hub.openFirejailManager(mount);
  assert.equal(mount._children.length, 1);
  assert.ok(dlg.className.includes("max-w-2xl"));
  assert.ok(dlg.innerHTML.includes('data-testid="firejail-tab-mount"'));
  const fjMount = dlg.querySelector('[data-testid="firejail-tab-mount"]');
  assert.ok(fjMount && fjMount.innerHTML.includes('data-testid="firejail-manager-panel"'));

  // Top-level window.CSGRemoteSurface.openFirejailManager works with fresh mount.
  ctx.close();
  assert.equal(mount._children.length, 0);
  const ctx2 = globalThis.window.CSGRemoteSurface.openFirejailManager(mount);
  assert.ok(ctx2);
  assert.equal(mount._children.length, 1);
  ctx2.close();
}

// 9. Plain ASCII punctuation check across our 3 files.
{
  const nonAsciiBad = /[\u2013\u2014\u2018\u2019\u201c\u201d]/;
  for (const rel of [
    "web/ui/firejail/firejail_layer.js",
    "web/ui/remote/remote_surface.js",
    "tests/test_firejail_ui_wiring.mjs",
  ]) {
    const content = fs.readFileSync(path.join(repoRoot, rel), "utf8");
    assert.ok(!nonAsciiBad.test(content), `disallowed non-ASCII punctuation found in ${rel}`);
  }
}

console.log("[PASS] test_firejail_ui_wiring.mjs: all 9 suites passed");
