import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import {
  createSseParser,
  createDarkmatterRealtimeClient,
} from "../web/ui/sync/darkmatter_realtime_client.js";

const require = createRequire(import.meta.url);
const {
  DarkmatterIpcBridge,
  DM_IPC_ROLE,
} = require("/home/user/src/agentic-patches/patches/antigravity/darkmatterIpcBridge.js");

const DAEMON_BIN = path.resolve(import.meta.dirname, "../build/darkmatter-daemon");

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitFor(fn, timeoutMs = 4000, stepMs = 40) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await fn()) return true;
    await sleep(stepMs);
  }
  return false;
}

function httpJson(port, method, reqPath, headers = {}, body = null) {
  return new Promise((resolve, reject) => {
    const rawBody = body ? JSON.stringify(body) : "";
    const req = http.request(
      {
        host: "127.0.0.1",
        port,
        method,
        path: reqPath,
        headers: {
          Host: `127.0.0.1:${port}`,
          ...(rawBody ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(rawBody) } : {}),
          ...headers,
        },
      },
      (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => {
          const text = Buffer.concat(chunks).toString("utf8");
          let json = null;
          try { json = text ? JSON.parse(text) : null; } catch {}
          resolve({ status: res.statusCode, text, json });
        });
      }
    );
    req.on("error", reject);
    if (rawBody) req.write(rawBody);
    req.end();
  });
}

test("createSseParser handles split UTF-8 chunks, id, event, and comments", () => {
  const frames = [];
  const parser = createSseParser((f) => frames.push(f));
  parser.push(": keepalive\n\nid: 7\nevent: ag_");
  parser.push("delta\ndata: {\"hello\":\"world\"}\n\n");
  assert.equal(frames.length, 1);
  assert.equal(frames[0].id, "7");
  assert.equal(frames[0].event, "ag_delta");
  assert.deepEqual(frames[0].data, { hello: "world" });
});

test("createDarkmatterRealtimeClient syncs snapshot, SSE deltas, and commands against real C11 darkmatter-daemon", async (t) => {
  if (!fs.existsSync(DAEMON_BIN)) {
    t.skip(`darkmatter-daemon missing at ${DAEMON_BIN}`);
    return;
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "dm-web-rt-"));
  const stateDir = path.join(tmpDir, "state");
  fs.mkdirSync(stateDir, { mode: 0o700, recursive: true });
  const ipcSock = path.join(stateDir, "ipc.sock");
  const ipcKeyPath = path.join(stateDir, "ipc.key");
  const port = 41000 + Math.floor(Math.random() * 10000);

  const child = spawn(
    DAEMON_BIN,
    [
      "--listen", `127.0.0.1:${port}`,
      "--ag-hub", "127.0.0.1:29414",
      "--state-dir", stateDir,
      "--ipc-sock", ipcSock,
      "--ipc-key", ipcKeyPath,
      "--name", "web-rt-test",
    ],
    { stdio: ["ignore", "pipe", "pipe"] }
  );

  let bridge = null;
  let client = null;
  try {
    const ready = await waitFor(async () => {
      try {
        const res = await httpJson(port, "GET", "/v1/sync/health");
        return res.status === 200 && fs.existsSync(ipcSock) && fs.existsSync(ipcKeyPath);
      } catch {
        return false;
      }
    }, 5000);
    assert.equal(ready, true);

    bridge = new DarkmatterIpcBridge({
      socketPath: ipcSock,
      keyPath: ipcKeyPath,
      role: DM_IPC_ROLE.AG_BRIDGE,
      onConnect: () => {
        bridge.pushSnapshot({ hostName: "laptop-test", rev: 10, drafts: { c1: { text: "initial" } } });
      },
      onCommand: (cmd) => ({ status: 200, body: { ok: true, handled: cmd.action, text: cmd.text || "" } }),
    });
    bridge.start();
    assert.equal(await waitFor(() => bridge.isConnected(), 3000), true);

    const mint = await httpJson(port, "POST", "/api/sync/qr-code", { "X-CSG-CSRF": "1" }, {});
    const redeem = await httpJson(port, "POST", "/api/sync/qr-redeem", {}, { enroll_code: mint.json.enroll_code });
    const token = redeem.json.token;

    const snapshots = [];
    const deltas = [];
    const seenUrls = [];
    const wrappedFetch = (url, init) => {
      seenUrls.push(String(url));
      assert.equal(String(url).includes("token="), false, "token must never appear in URL query string");
      return fetch(url, init);
    };

    client = createDarkmatterRealtimeClient({
      baseUrl: `http://127.0.0.1:${port}`,
      token,
      fetchImpl: wrappedFetch,
      onSnapshot: (s) => snapshots.push(s),
      onDelta: (d) => deltas.push(d),
    });
    client.start();

    assert.equal(await waitFor(() => snapshots.length > 0 && client.getState().status === "connected", 3000), true);
    assert.equal(snapshots[0].snapshot.hostName, "laptop-test");
    assert.equal(client.getState().agIpcConnected, true);

    bridge.pushDelta("conversation-delta", { conversationId: "c1", text: "live mobile update" });
    assert.equal(await waitFor(() => deltas.length > 0, 3000), true);
    assert.equal(deltas[0].event, "ag_delta");
    assert.equal(deltas[0].data.data.text, "live mobile update");

    const reply = await client.sendCommand("draft", { conversationId: "c1", text: "from-phone" });
    assert.equal(reply.ok, true);
    assert.equal(reply.handled, "draft");
    assert.equal(reply.text, "from-phone");
    assert.ok(seenUrls.length >= 2);
  } finally {
    try { client?.stop(); } catch {}
    try { bridge?.stop(); } catch {}
    child.kill("SIGTERM");
    await new Promise((r) => child.once("exit", r));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
