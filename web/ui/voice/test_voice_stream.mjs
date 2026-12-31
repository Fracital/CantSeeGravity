/*
 * Unit tests for Nemotron Voice Agent stream hardening.
 * Covers defaults, ?api= resolution, graceful offline handling, and reconnect/status lifecycle.
 */
import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_CONFIG,
  STREAM_STATES,
  VOICE_STATES,
  normalizeApiBase,
  resolveApiBase,
  buildVoiceStreamUrl,
  createVoiceAgent,
} from "./nemotron_voice_agent.js";

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
  };
}

function createFakeWebSocketClass(instances) {
  return class FakeWebSocket {
    constructor(url) {
      this.url = url;
      this.readyState = 0;
      this.binaryType = "";
      this.sent = [];
      this.closed = false;
      this.onopen = null;
      this.onmessage = null;
      this.onerror = null;
      this.onclose = null;
      instances.push(this);
    }
    send(data) {
      this.sent.push(data);
    }
    close() {
      this.closed = true;
      this.readyState = 3;
    }
    triggerOpen() {
      this.readyState = 1;
      if (this.onopen) this.onopen({ type: "open" });
    }
    triggerError() {
      if (this.onerror) this.onerror({ type: "error" });
    }
    triggerClose() {
      this.readyState = 3;
      if (this.onclose) this.onclose({ type: "close" });
    }
  };
}

test("defaults keep enabled and wakeEnabled false", () => {
  assert.equal(DEFAULT_CONFIG.enabled, false);
  assert.equal(DEFAULT_CONFIG.wakeEnabled, false);
  const agent = createVoiceAgent({ storage: createMemoryStorage() });
  const snap = agent.getState();
  assert.equal(snap.config.enabled, false);
  assert.equal(snap.config.wakeEnabled, false);
  assert.equal(snap.streamStatus, STREAM_STATES.DISABLED);
  agent.destroy();
});

test("resolveApiBase respects ?api= query param and rejects invalid schemes", () => {
  assert.equal(normalizeApiBase("https://api.example.com/csg/"), "https://api.example.com/csg");
  assert.equal(normalizeApiBase("http://127.0.0.1:3000/"), "http://127.0.0.1:3000");
  assert.equal(normalizeApiBase("javascript:alert(1)"), "");
  assert.equal(normalizeApiBase("file:///etc/passwd"), "");

  assert.equal(
    resolveApiBase({}, { location: { search: "?api=https%3A%2F%2Fvoice.example.com%2Fbase%2F" } }),
    "https://voice.example.com/base"
  );
  assert.equal(
    resolveApiBase(
      { apiBase: "http://127.0.0.1:4100/" },
      { location: { search: "?api=https://other.example.com" } }
    ),
    "http://127.0.0.1:4100"
  );
  assert.equal(
    resolveApiBase({}, { __CSG_API_BASE__: "https://fallback.example.com/" }),
    "https://fallback.example.com"
  );
  assert.equal(
    resolveApiBase({}, { __APP_CONFIG__: { apiBase: "https://appcfg.example.com/" } }),
    "https://appcfg.example.com"
  );
  assert.equal(resolveApiBase({}, { location: { search: "" } }), "");
});

test("buildVoiceStreamUrl converts HTTP(S) bases and status endpoints to WS(S)", () => {
  assert.equal(
    buildVoiceStreamUrl("/api/voice/status", "https://voice.example.com/csg"),
    "wss://voice.example.com/csg/api/voice/stream"
  );
  assert.equal(
    buildVoiceStreamUrl("/api/voice/status", "http://127.0.0.1:3000"),
    "ws://127.0.0.1:3000/api/voice/stream"
  );
  assert.equal(
    buildVoiceStreamUrl("https://voice.example.com/csg/api/voice/status"),
    "wss://voice.example.com/csg/api/voice/stream"
  );
  assert.equal(
    buildVoiceStreamUrl("http://127.0.0.1:18765/healthz"),
    "ws://127.0.0.1:18765/v1/stream"
  );
  assert.equal(
    buildVoiceStreamUrl("/api/voice/status", "", { location: { protocol: "https:", host: "ui.example.com" } }),
    "wss://ui.example.com/api/voice/stream"
  );
  // Non-loopback plain http compute URLs are rejected
  assert.equal(buildVoiceStreamUrl("http://remote.example.com:18765/healthz"), "");
});

test("disabled agent does not probe or open WebSocket", async () => {
  const fetches = [];
  const sockets = [];
  const agent = createVoiceAgent({
    storage: createMemoryStorage(),
    window: {
      location: { protocol: "https:", host: "ui.example.com", search: "?api=https://voice.example.com" },
      WebSocket: createFakeWebSocketClass(sockets),
    },
    fetch: async (url) => {
      fetches.push(url);
      return { ok: true, json: async () => ({ ok: true, available: true, engine: "endpoint" }) };
    },
  });

  const started = await agent.start({ withMic: false });
  assert.equal(started, false);
  assert.equal(fetches.length, 0);
  assert.equal(sockets.length, 0);
  assert.equal(agent.getState().streamStatus, STREAM_STATES.DISABLED);
  agent.destroy();
});

test("offline backend status skips /api/voice/stream without noisy console errors", async () => {
  const fetches = [];
  const sockets = [];
  const errors = [];
  const origError = console.error;
  const origWarn = console.warn;
  console.error = (...args) => errors.push(["error", ...args]);
  console.warn = (...args) => errors.push(["warn", ...args]);
  try {
    const agent = createVoiceAgent({
      storage: createMemoryStorage(),
      initialConfig: { enabled: true, asrEngine: "nemotron" },
      window: {
        location: { protocol: "http:", host: "127.0.0.1:3000", search: "?api=http://127.0.0.1:3000" },
        WebSocket: createFakeWebSocketClass(sockets),
      },
      fetch: async (url) => {
        fetches.push(url);
        return {
          ok: true,
          json: async () => ({
            ok: true,
            available: false,
            engine: "none",
            has_dev_snd: false,
            endpoint_configured: false,
          }),
        };
      },
    });

    const started = await agent.start({ withMic: false });
    assert.equal(started, false);
    assert.deepEqual(fetches, ["http://127.0.0.1:3000/api/voice/status"]);
    assert.equal(sockets.length, 0);
    assert.equal(agent.getState().nemotronHealthy, false);
    assert.equal(agent.getState().streamStatus, STREAM_STATES.OFFLINE);
    assert.equal(agent.getState().activeEngine, "none");
    assert.equal(errors.length, 0);
    agent.destroy();
  } finally {
    console.error = origError;
    console.warn = origWarn;
  }
});

test("enabled backend respects ?api=, tracks stream status, reconnects, and stops cleanly", async () => {
  const fetches = [];
  const sockets = [];
  const statuses = [];
  const agent = createVoiceAgent({
    storage: createMemoryStorage(),
    initialConfig: { enabled: true, asrEngine: "nemotron" },
    reconnectBaseMs: 15,
    maxReconnectMs: 40,
    maxReconnectAttempts: 2,
    window: {
      location: { protocol: "https:", host: "ui.example.com", search: "?api=https://voice.example.com/csg" },
      WebSocket: createFakeWebSocketClass(sockets),
    },
    fetch: async (url) => {
      fetches.push(url);
      return {
        ok: true,
        json: async () => ({
          ok: true,
          available: true,
          engine: "endpoint",
        }),
      };
    },
  });

  const unsub = agent.subscribe((snap) => statuses.push(snap.streamStatus));
  const started = await agent.start({ withMic: false });
  assert.equal(started, true);
  assert.equal(fetches[0], "https://voice.example.com/csg/api/voice/status");
  assert.equal(sockets.length, 1);
  assert.equal(sockets[0].url, "wss://voice.example.com/csg/api/voice/stream");
  assert.equal(agent.getState().streamStatus, STREAM_STATES.CONNECTING);
  assert.equal(agent.getState().activeEngine, "none");

  sockets[0].triggerOpen();
  assert.equal(agent.getState().streamStatus, STREAM_STATES.CONNECTED);
  assert.equal(agent.getState().activeEngine, "nemotron");
  assert.equal(agent.getState().reconnectAttempts, 0);

  // Unexpected close triggers reconnect with status update
  sockets[0].triggerClose();
  assert.equal(agent.getState().streamStatus, STREAM_STATES.RECONNECTING);
  assert.equal(agent.getState().reconnectAttempts, 1);
  assert.equal(agent.getState().activeEngine, "none");

  await new Promise((r) => setTimeout(r, 60));
  assert.equal(sockets.length, 2);
  assert.equal(sockets[1].url, "wss://voice.example.com/csg/api/voice/stream");
  sockets[1].triggerOpen();
  assert.equal(agent.getState().streamStatus, STREAM_STATES.CONNECTED);
  assert.equal(agent.getState().reconnectAttempts, 0);

  // Intentional stop detaches handlers and does not reconnect
  agent.stop();
  assert.equal(agent.getState().state, VOICE_STATES.IDLE);
  assert.equal(agent.getState().streamStatus, STREAM_STATES.DISCONNECTED);
  assert.equal(sockets[1].closed, true);
  assert.equal(sockets[1].onclose, null);

  assert.ok(statuses.includes(STREAM_STATES.CONNECTING));
  assert.ok(statuses.includes(STREAM_STATES.CONNECTED));
  assert.ok(statuses.includes(STREAM_STATES.RECONNECTING));
  assert.ok(statuses.includes(STREAM_STATES.DISCONNECTED));

  unsub();
  agent.destroy();
});

test("stream exhausts reconnect attempts and transitions to offline", async () => {
  const sockets = [];
  const agent = createVoiceAgent({
    storage: createMemoryStorage(),
    initialConfig: { enabled: true, asrEngine: "nemotron" },
    reconnectBaseMs: 10,
    maxReconnectMs: 20,
    maxReconnectAttempts: 1,
    window: {
      location: { protocol: "http:", host: "127.0.0.1:3000", search: "" },
      WebSocket: createFakeWebSocketClass(sockets),
    },
    fetch: async () => ({
      ok: true,
      json: async () => ({ ok: true, available: true, engine: "endpoint" }),
    }),
  });

  await agent.start({ withMic: false });
  assert.equal(sockets.length, 1);
  sockets[0].triggerClose();
  assert.equal(agent.getState().streamStatus, STREAM_STATES.RECONNECTING);
  assert.equal(agent.getState().reconnectAttempts, 1);

  await new Promise((r) => setTimeout(r, 40));
  assert.equal(sockets.length, 2);
  sockets[1].triggerError();
  sockets[1].triggerClose();
  assert.equal(agent.getState().streamStatus, STREAM_STATES.OFFLINE);
  assert.equal(agent.getState().nemotronHealthy, false);
  agent.destroy();
});
