/*
 * Unit and integration tests for Darkmatter Plugin Runtime:
 *   web/ui/mcp/plugins_runtime.js
 *
 * Run with: node tests/test_plugins_runtime.mjs
 * Zero external deps, zero npm/npx, pure ASCII.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  PLUGINS_STORAGE_KEY,
  PLUGINS_VFS_ROOT,
  PLUGINS_EVENT_NAME,
  DEFAULT_CATALOG,
  createPluginRuntime,
  validatePluginId,
  validateRemoteUrl,
  validateIconUrl,
  validateAndNormalizeManifest,
} from "../web/ui/mcp/plugins_runtime.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..");

function createMemoryStorage() {
  const map = new Map();
  return {
    map,
    getItem(k) {
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) {
      map.set(String(k), String(v));
    },
    removeItem(k) {
      map.delete(String(k));
    },
    clear() {
      map.clear();
    },
  };
}

function createMemoryVfs() {
  const files = new Map();
  const dirs = new Set();
  return {
    files,
    dirs,
    async mkdir(dir) {
      dirs.add(String(dir).replace(/\/+$/, ""));
    },
    async writeFile(filePath, content) {
      files.set(String(filePath), String(content));
    },
    async readFile(filePath) {
      const k = String(filePath);
      if (!files.has(k)) throw new Error("ENOENT: " + k);
      return files.get(k);
    },
    async unlink(filePath) {
      const k = String(filePath);
      if (!files.has(k)) throw new Error("ENOENT: " + k);
      files.delete(k);
    },
    async rm(dirPath, opts = {}) {
      const prefix = String(dirPath).replace(/\/+$/, "");
      if (opts.recursive) {
        for (const k of Array.from(files.keys())) {
          if (k === prefix || k.startsWith(prefix + "/")) files.delete(k);
        }
        for (const d of Array.from(dirs.values())) {
          if (d === prefix || d.startsWith(prefix + "/")) dirs.delete(d);
        }
      } else {
        files.delete(prefix);
        dirs.delete(prefix);
      }
    },
    async rmdir(dirPath) {
      dirs.delete(String(dirPath).replace(/\/+$/, ""));
    },
    async readdir(dirPath) {
      const prefix = String(dirPath).replace(/\/+$/, "") + "/";
      const out = new Set();
      for (const d of dirs) {
        if (d.startsWith(prefix)) {
          const rest = d.slice(prefix.length).split("/")[0];
          if (rest) out.add(rest);
        }
      }
      for (const f of files.keys()) {
        if (f.startsWith(prefix)) {
          const rest = f.slice(prefix.length).split("/")[0];
          if (rest) out.add(rest);
        }
      }
      return Array.from(out);
    },
  };
}

function jsonResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get(name) {
        return name.toLowerCase() === "content-type" ? "application/json; charset=utf-8" : null;
      },
    },
    async json() {
      return body;
    },
    async text() {
      return JSON.stringify(body);
    },
  };
}

function htmlResponse(html = "<!doctype html><html></html>", status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get(name) {
        return name.toLowerCase() === "content-type" ? "text/html; charset=utf-8" : null;
      },
    },
    async json() {
      throw new Error("not json");
    },
    async text() {
      return html;
    },
  };
}

let passed = 0;
async function test(name, fn) {
  await fn();
  passed++;
  console.log("  PASS:", name);
}

async function main() {
  console.log("Running Darkmatter Plugin Runtime tests...");

  await test("source file is pure ASCII, zero eval/innerHTML, zero Antigravity branding", () => {
    const src = fs.readFileSync(path.join(REPO_ROOT, "web/ui/mcp/plugins_runtime.js"), "utf8");
    for (let i = 0; i < src.length; i++) {
      assert.ok(src.charCodeAt(i) <= 0x7f, `Non-ASCII char at index ${i}`);
    }
    const codeOnly = src
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/^\s*\/\/.*$/gm, "");
    assert.ok(!/\beval\s*\(/.test(codeOnly), "must not use eval");
    assert.ok(!/new\s+Function\b/.test(codeOnly), "must not use new Function");
    assert.ok(!/\.innerHTML\b/.test(codeOnly), "must not assign innerHTML");
    assert.ok(!/antigravity/i.test(src), "must not contain Antigravity branding");
  });

  await test("validatePluginId enforces strict allowlist and rejects traversal/reserved IDs", () => {
    assert.equal(validatePluginId("ida-pro").ok, true);
    assert.equal(validatePluginId("my_plugin_2").ok, true);
    assert.equal(validatePluginId("a").ok, true);

    const badIds = [
      "",
      " ",
      "../evil",
      "foo/bar",
      "foo\\bar",
      ".hidden",
      "-leading-dash",
      "_leading_under",
      "UpperCase",
      "bad id",
      "bad.id",
      "ctrl\x00id",
      "__proto__",
      "constructor",
      "prototype",
      "builtin",
      "all",
      "default",
      "a".repeat(65),
    ];
    for (const bad of badIds) {
      assert.equal(validatePluginId(bad).ok, false, `expected reject for ${JSON.stringify(bad)}`);
    }
  });

  await test("validateRemoteUrl allows HTTPS + loopback HTTP only, blocks unsafe schemes/SSRF", () => {
    assert.equal(validateRemoteUrl("https://example.com/plugin.json").ok, true);
    assert.equal(validateRemoteUrl("http://127.0.0.1:8080/mcp").ok, true);
    assert.equal(validateRemoteUrl("http://localhost:3000/manifest.json").ok, true);
    assert.equal(validateRemoteUrl("http://[::1]:9000/mcp").ok, true);
    assert.equal(validateRemoteUrl("/api/mcp/holywisp/", { allowSameOriginPath: true }).ok, true);

    const badUrls = [
      "http://example.com/plugin.json",
      "javascript:alert(1)",
      "vbscript:msgbox(1)",
      "data:text/html,<script>alert(1)</script>",
      "file:///etc/passwd",
      "//evil.example/plugin.json",
      "/\\evil.example/plugin.json",
      "https://user:pass@example.com/plugin.json",
      "https://169.254.169.254/latest/meta-data/",
      "https://10.0.0.5/manifest.json",
      "https://192.168.1.10/manifest.json",
      "https://172.16.0.1/manifest.json",
      "https://example.com/bad\r\nheader",
    ];
    for (const bad of badUrls) {
      assert.equal(
        validateRemoteUrl(bad, { allowSameOriginPath: true }).ok,
        false,
        `expected reject for ${JSON.stringify(bad)}`
      );
    }
    assert.equal(validateRemoteUrl("/api/../etc/passwd", { allowSameOriginPath: true }).ok, false);
  });

  await test("validateIconUrl blocks SVG data URIs and unsafe schemes", () => {
    assert.equal(validateIconUrl("/assets/plugins/github-d01c2b8fc5.svg"), "/assets/plugins/github-d01c2b8fc5.svg");
    assert.equal(validateIconUrl("https://cdn.example.com/icon.png"), "https://cdn.example.com/icon.png");
    assert.ok(validateIconUrl("data:image/png;base64,iVBORw0KGgo=").startsWith("data:image/png;base64,"));
    assert.equal(validateIconUrl("data:image/svg+xml;base64,PHN2Zz4="), "");
    assert.equal(validateIconUrl("javascript:alert(1)"), "");
    assert.equal(validateIconUrl("http://example.com/icon.png"), "");
    assert.equal(validateIconUrl("/assets/../secret.png"), "");
  });

  await test("install -> active skills/rules/commands/MCP -> toggle off -> gone -> uninstall cleans storage & VFS", async () => {
    const storage = createMemoryStorage();
    const vfs = createMemoryVfs();
    const target = new EventTarget();
    const events = [];
    target.addEventListener(PLUGINS_EVENT_NAME, (ev) => events.push(ev.detail));

    const rt = createPluginRuntime({
      storage,
      vfs,
      eventTarget: target,
      fetchImpl: async () => htmlResponse("SPA fallback", 200),
    });

    assert.ok(DEFAULT_CATALOG.length >= 8);
    assert.equal(rt.getSlashCommands().length, 0);

    const inst = await rt.install("ida-pro");
    assert.equal(inst.ok, true);
    assert.equal(inst.vfsSynced, true);
    assert.equal(inst.backendSynced, false);
    assert.equal(rt.getBackendMode(), "static");
    assert.equal(rt.isInstalled("ida-pro"), true);
    assert.equal(rt.isEnabled("ida-pro"), true);

    // Active surfaces populated immediately.
    const cmds = rt.getSlashCommands();
    assert.ok(cmds.some((c) => c.trigger === "/ida-analyze" && c.pluginId === "ida-pro"));
    assert.ok(cmds.some((c) => c.trigger === "/ida-xrefs" && c.pluginId === "ida-pro"));
    assert.ok(rt.getActiveSkills().some((s) => s.pluginId === "ida-pro"));
    assert.ok(rt.getActiveRules().some((r) => r.pluginId === "ida-pro"));
    assert.ok(rt.getActiveMcpServers().some((m) => m.id === "ida-pro-mcp" && m.pluginId === "ida-pro"));

    // Persisted in localStorage and Dusk VFS.
    const saved = JSON.parse(storage.getItem(PLUGINS_STORAGE_KEY));
    assert.ok(saved.plugins["ida-pro"]);
    const vfsManifest = await vfs.readFile(`${PLUGINS_VFS_ROOT}/ida-pro/manifest.json`);
    assert.equal(JSON.parse(vfsManifest).id, "ida-pro");
    const vfsSkill = await vfs.readFile(`${PLUGINS_VFS_ROOT}/ida-pro/skills/ida-triage/SKILL.md`);
    assert.ok(vfsSkill.length > 0);
    const vfsRule = await vfs.readFile(`${PLUGINS_VFS_ROOT}/ida-pro/rules/ida-readonly-first.md`);
    assert.ok(vfsRule.length > 0);

    // Event dispatched with sanitized snapshot.
    assert.ok(events.length >= 1);
    const lastEv = events[events.length - 1];
    assert.equal(lastEv.action, "install");
    assert.equal(lastEv.pluginId, "ida-pro");
    assert.equal(lastEv.counts.installed, 1);
    assert.equal(lastEv.counts.enabled, 1);

    // Toggle off -> active commands/skills/rules/MCP disappear immediately.
    const off = await rt.toggle("ida-pro", false);
    assert.equal(off.ok, true);
    assert.equal(rt.isEnabled("ida-pro"), false);
    assert.equal(rt.getSlashCommands().length, 0);
    assert.equal(rt.getActiveSkills().length, 0);
    assert.equal(rt.getActiveRules().length, 0);
    assert.equal(rt.getActiveMcpServers().length, 0);

    // Toggle back on -> active again.
    const on = await rt.toggle("ida-pro", true);
    assert.equal(on.ok, true);
    assert.equal(rt.getSlashCommands().length, 2);
    assert.equal(rt.getActiveMcpServers().length, 1);

    // Uninstall -> active gone, localStorage cleaned, VFS removed.
    const un = await rt.uninstall("ida-pro");
    assert.equal(un.ok, true);
    assert.equal(un.removed, true);
    assert.equal(un.vfsSynced, true);
    assert.equal(rt.isInstalled("ida-pro"), false);
    assert.equal(rt.getSlashCommands().length, 0);
    assert.equal(rt.getActiveMcpServers().length, 0);
    const afterSaved = JSON.parse(storage.getItem(PLUGINS_STORAGE_KEY));
    assert.equal(afterSaved.plugins["ida-pro"], undefined);
    assert.equal(vfs.files.has(`${PLUGINS_VFS_ROOT}/ida-pro/manifest.json`), false);
    assert.equal(vfs.files.has(`${PLUGINS_VFS_ROOT}/ida-pro/skills/ida-triage/SKILL.md`), false);

    rt.dispose();
  });

  await test("update patches version and metadata while preserving enabled state", async () => {
    const storage = createMemoryStorage();
    const vfs = createMemoryVfs();
    const rt = createPluginRuntime({ storage, vfs, eventTarget: new EventTarget(), fetchImpl: null });

    await rt.install("holywisp", { enabled: false });
    const upd = await rt.update("holywisp", {
      version: "2.0.0",
      description: "Updated holyWisp sandbox manager",
      slashCommands: [{ command: "hw-url", name: "Preview URL", description: "Show preview URL" }],
    });
    assert.equal(upd.ok, true);
    assert.equal(upd.plugin.version, "2.0.0");
    assert.equal(upd.plugin.enabled, false);
    assert.equal(rt.getSlashCommands().length, 0);

    await rt.toggle("holywisp", true);
    assert.ok(rt.getSlashCommands().some((c) => c.trigger === "/hw-url"));

    const badUpd = await rt.update("holywisp", { id: "other-id" });
    assert.equal(badUpd.ok, false);
    assert.equal(badUpd.error, "cannot_change_plugin_id");
    rt.dispose();
  });

  await test("installCustom supports object, JSON, HTTPS URL, loopback URL, VFS import, and strips secrets", async () => {
    const storage = createMemoryStorage();
    const vfs = createMemoryVfs();
    const rt = createPluginRuntime({
      storage,
      vfs,
      eventTarget: new EventTarget(),
      fetchImpl: async (url) => {
        if (url === "https://plugins.example.com/demo/manifest.json") {
          return jsonResponse({
            id: "remote-demo",
            name: "Remote Demo",
            version: "1.0.0",
            description: "Loaded from HTTPS manifest",
            token: "SECRET_SHOULD_BE_STRIPPED",
            slashCommands: [{ command: "demo-run", description: "Run remote demo" }],
            mcpServers: [
              { id: "remote-demo-mcp", transport: "streamable-http", url: "https://plugins.example.com/mcp" },
            ],
          });
        }
        if (url === "http://127.0.0.1:9999/manifest.json") {
          return jsonResponse({
            id: "loopback-demo",
            name: "Loopback Demo",
            version: "0.1.0",
            description: "Local dev plugin",
          });
        }
        return htmlResponse("SPA fallback", 200);
      },
    });

    // JSON string
    const jRes = await rt.installCustom(
      JSON.stringify({
        id: "json-tool",
        name: "JSON Tool",
        version: "1.0.0",
        description: "Custom JSON plugin",
        apiKey: "MUST_NOT_PERSIST",
        slashCommands: [{ command: "jtool", description: "Run json tool" }],
      })
    );
    assert.equal(jRes.ok, true);
    assert.ok(rt.getSlashCommands().some((c) => c.trigger === "/jtool"));
    assert.equal(storage.getItem(PLUGINS_STORAGE_KEY).includes("MUST_NOT_PERSIST"), false);

    // HTTPS URL
    const uRes = await rt.installCustom("https://plugins.example.com/demo/manifest.json");
    assert.equal(uRes.ok, true);
    assert.equal(uRes.plugin.source, "url");
    assert.ok(rt.getSlashCommands().some((c) => c.trigger === "/demo-run"));
    assert.ok(rt.getActiveMcpServers().some((s) => s.id === "remote-demo-mcp"));
    assert.equal(storage.getItem(PLUGINS_STORAGE_KEY).includes("SECRET_SHOULD_BE_STRIPPED"), false);

    // Loopback HTTP URL
    const lRes = await rt.installCustom("http://127.0.0.1:9999/manifest.json");
    assert.equal(lRes.ok, true);
    assert.equal(lRes.plugin.id, "loopback-demo");

    // VFS import
    await vfs.mkdir(`${PLUGINS_VFS_ROOT}/vfs-demo`, { recursive: true });
    await vfs.writeFile(
      `${PLUGINS_VFS_ROOT}/vfs-demo/plugin.json`,
      JSON.stringify({ id: "vfs-demo", name: "VFS Demo", version: "1.2.3", description: "From VFS" })
    );
    const vRes = await rt.installCustom({ type: "vfs", path: `${PLUGINS_VFS_ROOT}/vfs-demo` });
    assert.equal(vRes.ok, true);
    assert.equal(vRes.plugin.source, "vfs");
    assert.equal(vRes.plugin.id, "vfs-demo");

    // Negative cases
    assert.equal((await rt.installCustom("http://insecure.example.com/m.json")).ok, false);
    assert.equal((await rt.installCustom("javascript:alert(1)")).ok, false);
    assert.equal((await rt.installCustom("https://html-spa.example.com/m.json")).ok, false);
    assert.equal((await rt.installCustom({ id: "../escape", name: "Bad" })).ok, false);
    assert.equal(
      (await rt.installCustom('{"id":"evil","__proto__":{"polluted":true}}')).ok,
      false
    );
    assert.equal(
      (await rt.installCustom({
        id: "bad-mcp",
        name: "Bad MCP",
        mcpServers: [{ id: "m1", transport: "http", url: "javascript:alert(1)" }],
      })).ok,
      false
    );
    assert.equal(
      (await rt.installCustom({
        id: "bad-cmd",
        name: "Bad Cmd",
        mcpServers: [{ id: "m2", transport: "stdio", command: "sh;rm" }],
      })).ok,
      false
    );
    assert.equal(
      (await rt.installCustom({ type: "vfs", path: "/home/user/.darkmatter/plugins/../secret.json" })).ok,
      false
    );

    const protoCheck = validateAndNormalizeManifest(JSON.parse('{"id":"ok","constructor":{"x":1}}'));
    assert.equal(protoCheck.ok, false);
    assert.equal(protoCheck.error, "manifest_forbidden_keys");

    rt.dispose();
  });

  await test("permissions get/set persists and reports elevated scopes", async () => {
    const storage = createMemoryStorage();
    const vfs = createMemoryVfs();
    const rt = createPluginRuntime({ storage, vfs, eventTarget: new EventTarget(), fetchImpl: null });

    await rt.install("github");
    const p1 = rt.getPermissions("github");
    assert.equal(p1.ok, true);
    assert.ok(p1.elevated.includes("network"));
    assert.ok(p1.elevated.includes("credentials"));

    const setRes = await rt.setPermission("github", "credentials", "deny");
    assert.equal(setRes.ok, true);
    assert.equal(setRes.value, "deny");
    assert.equal(rt.getPermissions("github").permissions.credentials, "deny");
    assert.equal(rt.getPermissions("github").elevated.includes("credentials"), false);

    assert.equal((await rt.setPermission("github", "bad key!", "allow")).ok, false);
    assert.equal((await rt.setPermission("github", "network", "maybe")).ok, false);
    rt.dispose();
  });

  await test("live backend sync mock handles GET/POST/toggle/uninstall and graceful HTML fallback", async () => {
    const calls = [];
    const serverState = new Map([
      ["stripe", { id: "stripe", displayName: "Stripe", description: "Payments", installed: true, enabled: true }],
    ]);

    const fetchMock = async (url, init = {}) => {
      const method = init.method || "GET";
      calls.push({ url, method, body: init.body ? JSON.parse(init.body) : null });
      if (method === "GET" && url === "/api/plugins") {
        return jsonResponse({ ok: true, plugins: Array.from(serverState.values()), count: serverState.size });
      }
      if (method === "GET" && url === "/assets/plugins/catalog.json") {
        return jsonResponse({
          sections: [
            {
              id: "developer-tools",
              title: "Developer Tools",
              cards: [{ id: "clerk", name: "Clerk", description: "Auth toolkit", icon: "/assets/plugins/clerk-2ffe3265db.svg" }],
            },
          ],
        });
      }
      if (method === "POST" && url === "/api/plugins/install") {
        const b = JSON.parse(init.body);
        serverState.set(b.id, { id: b.id, displayName: b.displayName, description: b.description, installed: true, enabled: true });
        return jsonResponse({ ok: true, id: b.id, installed: true, enabled: true });
      }
      if (method === "POST" && url === "/api/plugins/toggle") {
        const b = JSON.parse(init.body);
        const cur = serverState.get(b.id);
        if (cur) cur.enabled = b.enabled;
        return jsonResponse({ ok: true, id: b.id, enabled: b.enabled, installed: true });
      }
      if (method === "POST" && url === "/api/plugins/uninstall") {
        const b = JSON.parse(init.body);
        serverState.delete(b.id);
        return jsonResponse({ ok: true, id: b.id, installed: false, enabled: false });
      }
      return jsonResponse({ ok: false }, 404);
    };

    const storage = createMemoryStorage();
    const rt = createPluginRuntime({
      storage,
      vfs: null,
      eventTarget: new EventTarget(),
      fetchImpl: fetchMock,
    });

    await rt.init();
    assert.equal(rt.getBackendMode(), "live");
    assert.equal(rt.isInstalled("stripe"), true);
    assert.ok(rt.getSlashCommands().some((c) => c.trigger === "/stripe-check"));
    assert.ok(rt.listCatalog().some((c) => c.id === "clerk"));

    const instRes = await rt.install("github");
    assert.equal(instRes.backendSynced, true);
    const togRes = await rt.toggle("github", false);
    assert.equal(togRes.backendSynced, true);
    const unRes = await rt.uninstall("github");
    assert.equal(unRes.backendSynced, true);

    assert.ok(calls.some((c) => c.url === "/api/plugins/install" && c.body.id === "github"));
    assert.ok(calls.some((c) => c.url === "/api/plugins/toggle" && c.body.id === "github" && c.body.enabled === false));
    assert.ok(calls.some((c) => c.url === "/api/plugins/uninstall" && c.body.id === "github"));

    rt.dispose();

    // Timeout / network error fallback keeps local state intact.
    const storage2 = createMemoryStorage();
    const rtOffline = createPluginRuntime({
      storage: storage2,
      vfs: null,
      eventTarget: new EventTarget(),
      fetchImpl: async () => {
        throw new Error("timeout");
      },
    });
    await rtOffline.init();
    assert.equal(rtOffline.getBackendMode(), "static");
    const offlineInst = await rtOffline.install("cloudflare");
    assert.equal(offlineInst.ok, true);
    assert.equal(offlineInst.backendSynced, false);
    assert.equal(rtOffline.isEnabled("cloudflare"), true);
    rtOffline.dispose();
  });

  await test("cross-tab storage event syncs state and emits csg:plugins-changed", async () => {
    const storage = createMemoryStorage();
    const target = new EventTarget();
    const events = [];
    target.addEventListener(PLUGINS_EVENT_NAME, (ev) => events.push(ev.detail));

    const rt = createPluginRuntime({ storage, vfs: null, eventTarget: target, fetchImpl: null });
    assert.equal(rt.isInstalled("postgres"), false);

    // Simulate another tab writing to localStorage.
    storage.setItem(
      PLUGINS_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        updatedAt: new Date().toISOString(),
        plugins: {
          postgres: {
            id: "postgres",
            name: "Postgres",
            version: "1.1.0",
            installed: true,
            enabled: true,
            slashCommands: [{ command: "sql-explain", description: "Explain SQL" }],
          },
        },
      })
    );
    const ev = new Event("storage");
    ev.key = PLUGINS_STORAGE_KEY;
    target.dispatchEvent(ev);

    assert.equal(rt.isInstalled("postgres"), true);
    assert.ok(rt.getSlashCommands().some((c) => c.trigger === "/sql-explain"));
    assert.equal(events[events.length - 1].source, "storage-sync");

    rt.dispose();
  });

  console.log(`PLUGINS_RUNTIME_TESTS=OK passed=${passed} failed=0`);
}

main().catch((err) => {
  console.error("PLUGINS_RUNTIME_TESTS=FAIL", err);
  process.exit(1);
});
