/**
 * Unit tests for Darkmatter MCP Hub Engine & Cross-Platform Connector Catalog.
 * Run with: node tests/test_mcp_hub_engine.mjs
 * Zero npm/npx dependencies, plain ASCII only.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  HOST_OS_IDS,
  OS_OVERRIDE_KEY,
  MCP_CONNECTORS_CATALOG,
  detectClientOs,
  detectHostOs,
  setClientOsOverride,
  normalizeOs,
  getConnector,
  listConnectors,
  getPluginPath,
  getConfigPath,
  buildSetupCommand,
  buildConfigJson,
  buildInstallerScript,
  buildDeepLink,
  parseDeepLink,
  parseMcpConnectUri,
  getRecoveryCopy,
} from "../web/ui/mcp/mcp_connectors_catalog.js";

import {
  MCP_SERVERS_STORAGE_KEY,
  MCP_PERMS_STORAGE_KEY,
  SYNC_TOKEN_STORAGE_KEY,
  MCP_HUB_EVENT,
  MCP_TRAFFIC_MAX_ENTRIES,
  createMcpHubEngine,
  validateMcpUrl,
  isTrustedTokenOrigin,
  redactSecrets,
} from "../web/ui/mcp/mcp_hub_engine.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function createMemoryStorage(seed = {}) {
  const data = new Map(Object.entries(seed));
  return {
    getItem(k) {
      return data.has(k) ? data.get(k) : null;
    },
    setItem(k, v) {
      data.set(String(k), String(v));
    },
    removeItem(k) {
      data.delete(k);
    },
    dump() {
      return Object.fromEntries(data.entries());
    },
  };
}

function createFakeResponse({ ok = true, status = 200, headers = {}, body = {} }) {
  const lower = new Map();
  for (const [k, v] of Object.entries(headers)) lower.set(k.toLowerCase(), v);
  return {
    ok,
    status,
    headers: {
      get(k) {
        return lower.get(String(k).toLowerCase()) || null;
      },
    },
    async json() {
      if (typeof body === "string") return JSON.parse(body);
      return body;
    },
    async text() {
      return typeof body === "string" ? body : JSON.stringify(body);
    },
  };
}

function createFakeEventTarget() {
  const events = [];
  return {
    events,
    dispatchEvent(ev) {
      events.push(ev);
      return true;
    },
  };
}

let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log("PASS " + name);
  } catch (err) {
    failed++;
    console.error("FAIL " + name + ": " + (err?.stack || err?.message || err));
  }
}

await test("catalog includes 3 flagship + 4 ecosystem + custom template with zero secrets", () => {
  const flagship = listConnectors({ featured: true });
  assert.deepEqual(
    flagship.map((c) => c.id),
    ["ida-pro-mcp", "roblox-studio", "holywisp-mcp"],
  );
  const all = listConnectors();
  assert.equal(all.length, 7);
  const withTpl = listConnectors({ includeTemplate: true });
  assert.equal(withTpl.length, 8);
  assert.equal(getConnector("ida").id, "ida-pro-mcp");
  assert.equal(getConnector("roblox").id, "roblox-studio");
  assert.equal(getConnector("holywisp").id, "holywisp-mcp");
  assert.ok(getConnector("github"));
  assert.ok(getConnector("cloudflare"));
  assert.ok(getConnector("chrome-devtools"));
  assert.ok(getConnector("postgres"));

  const serialized = JSON.stringify(MCP_CONNECTORS_CATALOG);
  assert.equal(/\bdm1\.[a-f0-9]{16}/i.test(serialized), false);
  assert.equal(/\bghp_[A-Za-z0-9]{12,}/.test(serialized), false);
  assert.equal(/\bsk-[A-Za-z0-9_-]{12,}/.test(serialized), false);
});

await test("OS auto-detection heuristic and manual override", () => {
  const emptyStore = createMemoryStorage();
  assert.equal(detectHostOs({ userAgentData: { platform: "Windows" } }, emptyStore), "windows");
  assert.equal(detectHostOs({ userAgentData: { platform: "macOS" } }, emptyStore), "macos");
  assert.equal(detectHostOs({ userAgentData: { platform: "Linux" } }, emptyStore), "linux");
  assert.equal(detectHostOs({ platform: "Win32" }, emptyStore), "windows");
  assert.equal(detectHostOs({ platform: "MacIntel" }, emptyStore), "macos");
  assert.equal(detectHostOs({ platform: "Linux x86_64" }, emptyStore), "linux");
  assert.equal(detectHostOs({ userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)" }, emptyStore), "windows");
  assert.equal(detectHostOs({ userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X)" }, emptyStore), "macos");
  assert.equal(detectHostOs({}, emptyStore), "linux");
  assert.equal(detectClientOs({}, emptyStore).source, "fallback");

  assert.equal(normalizeOs("win32"), "windows");
  assert.equal(normalizeOs("darwin"), "macos");
  assert.equal(normalizeOs("posix"), "linux");

  setClientOsOverride("macos", emptyStore);
  assert.equal(emptyStore.getItem(OS_OVERRIDE_KEY), "macos");
  const manual = detectClientOs({ platform: "Win32" }, emptyStore);
  assert.equal(manual.os, "macos");
  assert.equal(manual.source, "manual");
  assert.throws(() => setClientOsOverride("solaris", emptyStore));
});

await test("all 3 flagship connectors x 3 OSes generate exact paths, commands, configs, scripts", () => {
  const expectedPaths = {
    "ida-pro-mcp": {
      windows: "%APPDATA%\\Hex-Rays\\IDA Pro\\plugins",
      linux: "~/.idapro/plugins",
      macos: "~/Library/Application Support/Hex-Rays/IDA Pro/plugins",
    },
    "roblox-studio": {
      windows: "%LOCALAPPDATA%\\Roblox\\Plugins",
      linux: "vinegar/prefixes/studio",
      macos: "~/Documents/Roblox/Plugins",
    },
    "holywisp-mcp": {
      windows: "%LOCALAPPDATA%\\holyWisp\\bin",
      linux: "~/.local/bin",
      macos: "~/.local/bin",
    },
  };

  for (const id of ["ida-pro-mcp", "roblox-studio", "holywisp-mcp"]) {
    for (const os of HOST_OS_IDS) {
      const p = getPluginPath(id, os);
      assert.ok(p.includes(expectedPaths[id][os]), `${id}/${os} path mismatch: ${p}`);

      const cfgPath = getConfigPath(os);
      assert.ok(cfgPath.includes("mcp_config.json"));

      const cmd = buildSetupCommand(id, os);
      assert.ok(cmd.length > 10);
      assert.equal(/\b(npm|npx)\b/i.test(cmd), false, `${id}/${os} must not use npm/npx: ${cmd}`);

      const jsonStr = buildConfigJson(id, os);
      const parsed = JSON.parse(jsonStr);
      assert.ok(parsed.mcpServers && parsed.mcpServers[id]);

      const script = buildInstallerScript(id, os);
      assert.equal(script.os, os);
      if (os === "windows") {
        assert.ok(script.filename.endsWith(".ps1"));
        assert.ok(script.content.includes("\r\n"));
        assert.equal(script.shell, "powershell");
      } else if (os === "linux") {
        assert.ok(script.filename.endsWith(".sh"));
        assert.ok(script.content.includes("umask 077"));
        assert.ok(script.content.includes("chmod 0600"));
        assert.equal(script.shell, "bash");
      } else {
        assert.ok(script.filename.endsWith(".command"));
        assert.ok(script.content.includes("umask 077"));
        assert.ok(script.content.includes("chmod 0600"));
        assert.equal(script.shell, "zsh");
      }
      assert.equal(/\b(npm|npx)\b/i.test(script.content), false);
    }
  }

  // Spot check exact flagship commands
  const idaCfg = JSON.parse(buildConfigJson("ida-pro-mcp", "linux"));
  assert.equal(idaCfg.mcpServers["ida-pro-mcp"].command, "idalib-mcp");
  assert.deepEqual(idaCfg.mcpServers["ida-pro-mcp"].args, ["--stdio", "--max-workers", "4"]);

  const robloxLinux = JSON.parse(buildConfigJson("roblox-studio", "linux"));
  assert.equal(robloxLinux.mcpServers["roblox-studio"].command, "roblox-studio-mcp-vinegar");

  const hwSameOrigin = JSON.parse(buildConfigJson("holywisp-mcp", "linux", { transport: "same-origin" }));
  assert.equal(hwSameOrigin.mcpServers["holywisp-mcp"].url, "/api/mcp/holywisp/");
  const hwHttp = JSON.parse(buildConfigJson("holywisp-mcp", "linux", { transport: "streamable-http" }));
  assert.equal(hwHttp.mcpServers["holywisp-mcp"].url, "https://holywisp-mcp.int.eli.gift/mcp");
  assert.equal(hwHttp.mcpServers["holywisp-mcp"].headers.Authorization, "Bearer <YOUR_TOKEN>");
});

await test("deep link builder and strict Section 4 validator", () => {
  const validExamples = [
    "darkmatter://mcp/connect?v=1&connector=ida-pro&transport=stdio&mode=headless&workers=4&os=linux",
    "darkmatter://mcp/connect?v=1&connector=roblox-studio&transport=stdio&mode=vinegar&os=linux",
    "darkmatter://mcp/connect?v=1&connector=holywisp&transport=same-origin&endpoint=%2Fapi%2Fmcp%2Fholywisp%2F",
    "darkmatter://mcp/connect?v=1&connector=holywisp&transport=streamable-http&endpoint=https%3A%2F%2Fholywisp-mcp.int.eli.gift%2Fmcp",
  ];
  for (const uri of validExamples) {
    const res = parseMcpConnectUri(uri);
    assert.equal(res.ok, true, `Expected valid URI: ${uri} -> ${res.error}`);
  }

  const built = buildDeepLink("ida-pro-mcp", {
    transport: "stdio",
    mode: "headless",
    workers: 6,
    os: "windows",
  });
  const roundtrip = parseDeepLink(built);
  assert.equal(roundtrip.ok, true);
  assert.equal(roundtrip.data.connector, "ida-pro");
  assert.equal(roundtrip.data.workers, 6);
  assert.equal(roundtrip.data.os, "windows");

  // Rejections
  const badUris = [
    "darkmatter://mcp/connect?v=1&connector=ida-pro&transport=stdio&token=secret",
    "darkmatter://mcp/connect?v=1&connector=ida-pro&transport=stdio&cmd=sh",
    "darkmatter://mcp/connect?v=1&connector=ida-pro&transport=stdio&unknown=1",
    "darkmatter://mcp/connect?v=1&connector=ida-pro&transport=stdio&os=linux&os=macos",
    "darkmatter://mcp/connect?v=1&connector=ida-pro&transport=stdio&mode=headless&workers=99",
    "darkmatter://mcp/connect?v=1&connector=ida-pro&transport=streamable-http",
    "darkmatter://mcp/connect?v=1&connector=roblox-studio&transport=stdio&workers=2",
    "darkmatter://mcp/connect?v=1&connector=holywisp&transport=streamable-http&endpoint=https%3A%2F%2Fevil.example%2Fmcp",
    "darkmatter://mcp/connect?v=1&connector=holywisp&transport=same-origin&endpoint=%252Fapi%252Fmcp%252Fholywisp%252F",
    "darkmatter://mcp/connect?v=2&connector=ida-pro&transport=stdio",
    "darkmatter://mcp/connect?v=1&connector=ida-pro&transport=stdio#frag",
    "darkmatter://mcp/connect?v=1&connector=ida-pro&transport=stdio&daemon_port=80",
    "javascript:alert(1)",
  ];
  for (const uri of badUris) {
    const res = parseMcpConnectUri(uri);
    assert.equal(res.ok, false, `Expected rejected URI: ${uri}`);
  }
  assert.throws(() => buildDeepLink("ida-pro", { token: "nope" }));
  assert.throws(() => buildDeepLink("github-mcp", { transport: "streamable-http" }));
});

await test("URL/scheme validation and trusted token origin checks", () => {
  assert.equal(validateMcpUrl("https://holywisp-mcp.int.eli.gift/mcp").ok, true);
  assert.equal(validateMcpUrl("http://127.0.0.1:29415/api/mcp/local/discover").ok, true);
  assert.equal(validateMcpUrl("http://localhost:8080/mcp").ok, true);
  assert.equal(validateMcpUrl("http://[::1]:29415/api/health").ok, true);
  assert.equal(validateMcpUrl("/api/mcp/holywisp/").ok, true);

  const blocked = [
    "",
    "javascript:alert(1)",
    "data:text/html,<script>",
    "file:///etc/passwd",
    "vbscript:msgbox(1)",
    "//evil.example/mcp",
    "/\\evil.example/mcp",
    "https://user:pass@example.com/mcp",
    "http://evil.example/mcp",
    "/api/mcp/holywisp/?token=abc",
    "/api/mcp/holywisp/#frag",
    "/api/mcp/../secrets",
    "/other/path",
    "https://example.com/mcp\nX-Injected: 1",
  ];
  for (const u of blocked) {
    assert.equal(validateMcpUrl(u).ok, false, `Expected blocked URL: ${JSON.stringify(u)}`);
  }

  assert.equal(isTrustedTokenOrigin("http://127.0.0.1:29415/api/mcp/local/discover"), true);
  assert.equal(isTrustedTokenOrigin("/api/mcp/holywisp/"), true);
  assert.equal(
    isTrustedTokenOrigin("https://kali.best/api/mcp/custom", { pageOrigin: "https://kali.best" }),
    true,
  );
  assert.equal(
    isTrustedTokenOrigin("https://evil.example/mcp", { pageOrigin: "https://kali.best" }),
    false,
  );
  assert.equal(
    isTrustedTokenOrigin("http://192.168.1.50:29415/api/mcp/local/discover"),
    false,
  );
});

await test("Streamable HTTP session header, SSE response, same-origin holyWisp, and JSON-RPC error", async () => {
  const storage = createMemoryStorage();
  const evTarget = createFakeEventTarget();
  const seenCalls = [];

  const mockFetch = async (url, init) => {
    seenCalls.push({ url, init });
    if (url === "/api/mcp/holywisp/") {
      const body = JSON.parse(init.body);
      assert.equal(init.credentials, "same-origin");
      assert.equal(init.redirect, "error");
      if (body.method === "initialize") {
        return createFakeResponse({
          body: {
            jsonrpc: "2.0",
            id: body.id,
            result: { protocolVersion: "2025-03-26", serverInfo: { name: "holywisp" } },
          },
        });
      }
      if (body.method === "tools/list") {
        return createFakeResponse({
          body: {
            jsonrpc: "2.0",
            id: body.id,
            result: { tools: [{ name: "hw_env_list", description: "List envs" }] },
          },
        });
      }
      if (body.method === "tools/call") {
        return createFakeResponse({
          body: {
            jsonrpc: "2.0",
            id: body.id,
            result: { content: [{ type: "text", text: "ok" }] },
          },
        });
      }
    }

    if (url === "https://api.example.test/mcp") {
      const body = JSON.parse(init.body);
      if (body.method === "initialize") {
        return createFakeResponse({
          headers: { "Mcp-Session-Id": "sess-xyz-123" },
          body: {
            jsonrpc: "2.0",
            id: body.id,
            result: { protocolVersion: "2025-03-26", serverInfo: { name: "example" } },
          },
        });
      }
      if (body.method === "tools/list") {
        assert.equal(init.headers["Mcp-Session-Id"], "sess-xyz-123");
        return createFakeResponse({
          headers: { "Content-Type": "text/event-stream" },
          body: `event: message\ndata: ${JSON.stringify({
            jsonrpc: "2.0",
            id: body.id,
            result: { tools: [{ name: "sse_tool", description: "From SSE" }] },
          })}\n\n`,
        });
      }
      if (body.method === "ping") {
        return createFakeResponse({
          body: { jsonrpc: "2.0", id: body.id, error: { code: -32004, message: "boom" } },
        });
      }
    }

    return createFakeResponse({ ok: false, status: 404, body: {} });
  };

  const engine = createMcpHubEngine({ storage, fetchImpl: mockFetch, eventTarget: evTarget });
  const hwConn = await engine.connect("holywisp-mcp");
  assert.equal(hwConn.ok, true);
  assert.equal(hwConn.tools[0].name, "hw_env_list");
  assert.equal(engine.getServer("holywisp-mcp").state, "connected");
  assert.ok(evTarget.events.some((e) => e.type === MCP_HUB_EVENT));

  const callRes = await engine.callTool("holywisp-mcp", "hw_env_list", {});
  assert.equal(callRes.ok, true);

  engine.addCustomServer({
    id: "example-http",
    name: "Example HTTP",
    transport: "streamable-http",
    endpoint: "https://api.example.test/mcp",
  });
  const exConn = await engine.connect("example-http");
  assert.equal(exConn.ok, true);
  assert.equal(exConn.sessionId, "sess-xyz-123");
  assert.equal(exConn.tools[0].name, "sse_tool");

  const pingErr = await engine.ping("example-http");
  assert.equal(pingErr.ok, false);
  assert.equal(pingErr.error.code, -32004);
  assert.equal(engine.getServer("example-http").state, "error");
});

await test("local darkmatter-daemon discover/call with enrolled token, 401, and offline states", async () => {
  const token = "dm1.0123456789abcdef.0123456789abcdef0123456789abcdef.deadbeef";
  const storage = createMemoryStorage({ [SYNC_TOKEN_STORAGE_KEY]: token });
  const recorded = [];

  const engine = createMcpHubEngine({
    storage,
    fetchImpl: async (url, init) => {
      recorded.push({ url, init });
      if (url === "http://127.0.0.1:29415/api/mcp/local/discover") {
        assert.equal(init.headers.Authorization, "Bearer " + token);
        assert.equal(init.redirect, "error");
        return createFakeResponse({
          body: {
            ok: true,
            platform: "linux",
            connectors: [
              { id: "ida-pro-mcp", name: "IDA Pro", transport: "stdio", available: true },
            ],
          },
        });
      }
      if (url === "http://127.0.0.1:29415/api/mcp/local/call") {
        assert.equal(init.headers.Authorization, "Bearer " + token);
        assert.equal(init.headers["X-CSG-CSRF"], "1");
        assert.equal(init.redirect, "error");
        const parsed = JSON.parse(init.body);
        assert.equal(parsed.server, "ida-pro-mcp");
        return createFakeResponse({
          body: {
            response: {
              jsonrpc: "2.0",
              id: parsed.request.id,
              result: { tools: [{ name: "list_functions" }] },
            },
          },
        });
      }
      return createFakeResponse({ ok: false, status: 404, body: {} });
    },
  });

  const disc = await engine.discoverLocalDaemon();
  assert.equal(disc.ok, true);
  assert.equal(disc.zeroNag, true);
  assert.equal(engine.getStats().daemonPlatform, "linux");

  const rpcRes = await engine.callLocalDaemon("ida-pro-mcp", "tools/list", {});
  assert.equal(rpcRes.ok, true);
  assert.equal(rpcRes.result.tools[0].name, "list_functions");

  // Unauthenticated / 401 -> auth-required
  const engine401 = createMcpHubEngine({
    storage: createMemoryStorage(),
    fetchImpl: async () => createFakeResponse({ ok: false, status: 401, body: { error: "unauthorized" } }),
  });
  const d401 = await engine401.discoverLocalDaemon();
  assert.equal(d401.ok, false);
  assert.equal(d401.state, "auth-required");
  assert.equal(d401.authRequired, true);

  // Offline -> needs-daemon
  const engineOffline = createMcpHubEngine({
    storage: createMemoryStorage(),
    fetchImpl: async () => {
      throw new Error("ECONNREFUSED");
    },
  });
  const dOff = await engineOffline.discoverLocalDaemon();
  assert.equal(dOff.ok, false);
  assert.equal(dOff.state, "needs-daemon");
  assert.equal(dOff.needsDaemon, true);
});

await test("importMcpConfigJson validates entries and redacts secrets from logs and storage", () => {
  const storage = createMemoryStorage();
  const engine = createMcpHubEngine({ storage });
  const secretToken = "ghp_superSecretTokenValue1234567890";
  const dbPass = "UltraSecretDbPassword99";

  const configText = JSON.stringify({
    mcpServers: {
      "my-github": {
        url: "https://api.githubcopilot.com/mcp/",
        headers: { Authorization: "Bearer " + secretToken },
      },
      "my-pg": {
        command: "postgres-mcp",
        args: ["--access-mode=restricted"],
        env: { DATABASE_URI: `postgresql://admin:${dbPass}@127.0.0.1:5432/app` },
      },
      "bad-scheme": {
        url: "javascript:alert(1)",
      },
      "bad..id/oops": {
        url: "https://example.com/mcp",
      },
    },
  });

  const res = engine.importMcpConfigJson(configText);
  assert.equal(res.imported.length, 2);
  assert.equal(res.rejected.length, 2);
  assert.ok(res.warnings.length >= 2);

  const persisted = storage.getItem(MCP_SERVERS_STORAGE_KEY) || "";
  assert.equal(persisted.includes(secretToken), false);
  assert.equal(persisted.includes(dbPass), false);

  const exported = JSON.stringify(engine.exportServers());
  assert.equal(exported.includes(secretToken), false);
  assert.equal(exported.includes(dbPass), false);

  const logs = JSON.stringify(engine.getTrafficLog());
  assert.equal(logs.includes(secretToken), false);
  assert.equal(logs.includes(dbPass), false);
});

await test("per-tool permissions persist and enforce allow/ask/deny", async () => {
  const storage = createMemoryStorage();
  let networkCalls = 0;
  const engine = createMcpHubEngine({
    storage,
    fetchImpl: async (_url, init) => {
      networkCalls++;
      const body = JSON.parse(init.body);
      return createFakeResponse({ body: { jsonrpc: "2.0", id: body.id, result: { ok: true } } });
    },
  });

  assert.equal(engine.getToolPermission("holywisp-mcp", "hw_env_exec"), "ask");
  engine.setToolPermission("holywisp-mcp", "hw_env_exec", "deny");
  assert.equal(engine.getToolPermission("holywisp-mcp", "hw_env_exec"), "deny");

  const denied = await engine.callTool("holywisp-mcp", "hw_env_exec", { cmd: "id" });
  assert.equal(denied.ok, false);
  assert.equal(denied.denied, true);
  assert.equal(networkCalls, 0);

  engine.setToolPermission("holywisp-mcp", "hw_env_list", "ask");
  const needsApproval = await engine.callTool(
    "holywisp-mcp",
    "hw_env_list",
    {},
    { requireApproval: true },
  );
  assert.equal(needsApproval.ok, false);
  assert.equal(needsApproval.needsApproval, true);
  assert.equal(networkCalls, 0);

  engine.setToolPermission("holywisp-mcp", "hw_env_list", "allow");
  const allowed = await engine.callTool("holywisp-mcp", "hw_env_list", {}, { requireApproval: true });
  assert.equal(allowed.ok, true);
  assert.equal(networkCalls, 1);

  const permsJson = JSON.parse(storage.getItem(MCP_PERMS_STORAGE_KEY));
  assert.equal(permsJson["holywisp-mcp"].hw_env_exec, "deny");
  assert.equal(permsJson["holywisp-mcp"].hw_env_list, "allow");

  engine.resetServerPermissions("holywisp-mcp");
  assert.equal(engine.getToolPermission("holywisp-mcp", "hw_env_exec"), "ask");
});

await test("traffic ring buffer caps at 200 entries and redacts secrets", async () => {
  const token = "dm1.abcdef0123456789.secretpart9999999999";
  const storage = createMemoryStorage({ [SYNC_TOKEN_STORAGE_KEY]: token });
  const engine = createMcpHubEngine({
    storage,
    fetchImpl: async (_url, init) => {
      const body = JSON.parse(init.body);
      return createFakeResponse({ body: { jsonrpc: "2.0", id: body.id, result: { pong: true } } });
    },
  });

  for (let i = 0; i < 120; i++) {
    await engine.ping("holywisp-mcp");
  }
  const log = engine.getTrafficLog();
  assert.equal(log.length, MCP_TRAFFIC_MAX_ENTRIES);
  assert.equal(JSON.stringify(log).includes(token), false);

  const redacted = redactSecrets({
    Authorization: "Bearer sk-1234567890abcdef",
    apiKey: "top-secret-key",
    nested: { note: "token dm1.0123456789abcdef.secretvalue12345" },
    safe: "hello",
  });
  assert.equal(redacted.Authorization, "[REDACTED]");
  assert.equal(redacted.apiKey, "[REDACTED]");
  assert.equal(redacted.nested.note.includes("secretvalue12345"), false);
  assert.equal(redacted.safe, "hello");
});

await test("recovery copy helper returns plain ASCII strings", () => {
  const rec = getRecoveryCopy("connected", { count: 12, ms: 42 });
  assert.equal(rec.label, "Connected");
  assert.equal(rec.copy, "12 tools ready (42 ms).");
  assert.equal(getRecoveryCopy("needs-daemon").primaryCta, "Retry");
  assert.equal(getRecoveryCopy("rate_limited", { sec: 60 }).copy.includes("60s"), true);
});

await test("all 3 owned files are strictly plain ASCII", () => {
  const files = [
    path.join(__dirname, "../web/ui/mcp/mcp_connectors_catalog.js"),
    path.join(__dirname, "../web/ui/mcp/mcp_hub_engine.js"),
    path.join(__dirname, "./test_mcp_hub_engine.mjs"),
  ];
  for (const f of files) {
    const content = fs.readFileSync(f, "utf8");
    const nonAscii = [...content].filter((ch) => ch.charCodeAt(0) > 127);
    assert.equal(nonAscii.length, 0, `Non-ASCII character found in ${f}`);
  }
});

console.log(`\nMCP_HUB_ENGINE_TESTS=${failed === 0 ? "OK" : "FAIL"} passed=${passed} failed=${failed}`);
if (failed > 0) process.exit(1);
