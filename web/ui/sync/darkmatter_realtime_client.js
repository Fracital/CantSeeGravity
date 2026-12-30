/*
 * Darkmatter Realtime Sync Client for desktop web, mobile web, and PWA.
 * Connects to darkmatter-daemon (:29415 or configured hub URL) using
 * enrolled bearer token auth via Authorization header ONLY (never ?token=).
 *
 * Streams live Antigravity deltas via fetch() SSE (works cross-origin on
 * Chrome, Safari, iOS, and Android with Authorization headers) and sends
 * bidirectional commands via POST /v1/sync/ag/command.
 */

export const SYNC_TOKEN_STORAGE_KEY = "csg.sync.token.v1";

function resolveStorage(explicit) {
  if (explicit) return explicit;
  try {
    return typeof globalThis !== "undefined" && globalThis.localStorage
      ? globalThis.localStorage
      : null;
  } catch {
    return null;
  }
}

export function getEnrolledToken(opts = {}) {
  if (typeof opts.token === "string" && opts.token.trim()) {
    return opts.token.trim();
  }
  const st = resolveStorage(opts.storage);
  if (!st || typeof st.getItem !== "function") return null;
  try {
    const val = st.getItem(SYNC_TOKEN_STORAGE_KEY);
    return typeof val === "string" && val.trim() ? val.trim() : null;
  } catch {
    return null;
  }
}

function normalizeBaseUrl(rawUrl) {
  const clean = String(rawUrl || "").trim().replace(/\/+$/, "");
  if (!clean) return "";
  if (!/^https?:\/\//i.test(clean)) {
    throw new Error("Darkmatter base URL must use http:// or https://");
  }
  return clean;
}

function emitWindowEvent(name, detail) {
  try {
    if (typeof window !== "undefined" && typeof window.dispatchEvent === "function" && typeof CustomEvent === "function") {
      window.dispatchEvent(new CustomEvent(name, { detail }));
    }
  } catch {}
}

/** Parse incremental SSE frames from arbitrary UTF-8 stream chunks. */
export function createSseParser(onFrame) {
  let buf = "";
  let eventName = "message";
  let lastId = "";
  let dataLines = [];

  const flush = () => {
    if (dataLines.length === 0) {
      eventName = "message";
      return;
    }
    const rawData = dataLines.join("\n");
    let parsed = rawData;
    try {
      parsed = JSON.parse(rawData);
    } catch {}
    const frame = { event: eventName || "message", id: lastId || null, data: parsed, rawData };
    eventName = "message";
    dataLines = [];
    onFrame(frame);
  };

  return {
    push(chunkText) {
      buf += String(chunkText || "");
      for (;;) {
        const nlIdx = buf.indexOf("\n");
        if (nlIdx < 0) break;
        let line = buf.slice(0, nlIdx);
        buf = buf.slice(nlIdx + 1);
        if (line.endsWith("\r")) line = line.slice(0, -1);
        if (line === "") {
          flush();
          continue;
        }
        if (line.startsWith(":")) continue;
        const colon = line.indexOf(":");
        const field = colon >= 0 ? line.slice(0, colon) : line;
        let value = colon >= 0 ? line.slice(colon + 1) : "";
        if (value.startsWith(" ")) value = value.slice(1);
        if (field === "event") {
          eventName = value || "message";
        } else if (field === "id") {
          if (!value.includes("\0")) lastId = value;
        } else if (field === "data") {
          dataLines.push(value);
        }
      }
    },
    reset() {
      buf = "";
      eventName = "message";
      lastId = "";
      dataLines = [];
    },
  };
}

export function createDarkmatterRealtimeClient(options = {}) {
  const defaultOrigin =
    (typeof window !== "undefined" && typeof window.__CSG_DAEMON_URL__ === "string" && window.__CSG_DAEMON_URL__.trim()) ||
    (typeof window !== "undefined" && window.__APP_CONFIG__ && typeof window.__APP_CONFIG__.daemonOrigin === "string" && window.__APP_CONFIG__.daemonOrigin.trim()) ||
    (typeof window !== "undefined" && window.location && /^https?:/i.test(window.location.origin) ? window.location.origin : "");
  const baseUrl = normalizeBaseUrl(options.baseUrl || defaultOrigin);
  const fetchFn = options.fetchImpl || globalThis.fetch;
  const reconnectMinMs = Number.isFinite(options.reconnectMinMs) ? options.reconnectMinMs : 300;
  const reconnectMaxMs = Number.isFinite(options.reconnectMaxMs) ? options.reconnectMaxMs : 10000;
  const onSnapshot = typeof options.onSnapshot === "function" ? options.onSnapshot : null;
  const onDelta = typeof options.onDelta === "function" ? options.onDelta : null;
  const onStatus = typeof options.onStatus === "function" ? options.onStatus : null;

  let stopped = false;
  let started = false;
  let abortCtrl = null;
  let reconnectTimer = null;
  let reconnectAttempt = 0;
  let lastRev = 0;
  let status = "idle";
  let agIpcConnected = false;
  let lastSnapshot = null;

  function setStatus(nextStatus, extra = {}) {
    status = nextStatus;
    const payload = { status: nextStatus, lastRev, agIpcConnected, ...extra };
    if (onStatus) {
      try { onStatus(payload); } catch {}
    }
    emitWindowEvent("csg:ag-status", payload);
  }

  function authHeaders(extra = {}) {
    const token = getEnrolledToken(options);
    if (!token) {
      throw new Error("No enrolled Darkmatter sync token available");
    }
    return {
      Authorization: `Bearer ${token}`,
      ...extra,
    };
  }

  async function fetchSnapshot() {
    if (typeof fetchFn !== "function") throw new Error("fetch unavailable");
    const resp = await fetchFn(`${baseUrl}/v1/sync/snapshot`, {
      method: "GET",
      headers: authHeaders({ Accept: "application/json" }),
      cache: "no-store",
    });
    if (!resp.ok) {
      const err = new Error(`Snapshot fetch failed: HTTP ${resp.status}`);
      err.status = resp.status;
      throw err;
    }
    const json = await resp.json();
    if (Number.isFinite(Number(json?.rev)) && Number(json.rev) > lastRev) {
      lastRev = Number(json.rev);
    }
    if (typeof json?.agIpcConnected === "boolean") {
      agIpcConnected = json.agIpcConnected;
    }
    lastSnapshot = json?.snapshot ?? null;
    if (onSnapshot) {
      try { onSnapshot(json); } catch {}
    }
    emitWindowEvent("csg:ag-snapshot", json);
    return json;
  }

  async function sendCommand(action, payload = {}) {
    if (typeof fetchFn !== "function") throw new Error("fetch unavailable");
    const body = typeof payload === "object" && payload !== null
      ? { action: String(action || ""), ...payload }
      : { action: String(action || "") };
    const resp = await fetchFn(`${baseUrl}/v1/sync/ag/command`, {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(body),
      cache: "no-store",
    });
    const text = await resp.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch {}
    if (!resp.ok) {
      const err = new Error(data?.error || `Command failed: HTTP ${resp.status}`);
      err.status = resp.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  function handleSseFrame(frame) {
    if (frame.id && /^\d+$/.test(frame.id)) {
      const rev = Number(frame.id);
      if (Number.isSafeInteger(rev) && rev > lastRev) lastRev = rev;
    }
    if (frame.event === "sync_ready") {
      if (Number.isFinite(Number(frame.data?.rev)) && Number(frame.data.rev) > lastRev) {
        lastRev = Number(frame.data.rev);
      }
      if (typeof frame.data?.agIpcConnected === "boolean") {
        agIpcConnected = frame.data.agIpcConnected;
      }
      setStatus("connected");
      return;
    }
    if (frame.event === "ag_ipc_status") {
      if (typeof frame.data?.agIpcConnected === "boolean") {
        agIpcConnected = frame.data.agIpcConnected;
      }
      setStatus("connected");
      return;
    }
    if (frame.event === "ag_snapshot") {
      lastSnapshot = frame.data?.snapshot ?? null;
      if (onSnapshot) {
        try { onSnapshot(frame.data); } catch {}
      }
      emitWindowEvent("csg:ag-snapshot", frame.data);
      return;
    }
    if (frame.event === "ag_delta" || frame.event === "device_enrolled") {
      if (onDelta) {
        try { onDelta(frame); } catch {}
      }
      emitWindowEvent("csg:ag-delta", frame);
    }
  }

  function scheduleReconnect() {
    if (stopped || !started || reconnectTimer) return;
    const baseDelay = Math.min(reconnectMaxMs, reconnectMinMs * Math.pow(2, Math.min(reconnectAttempt, 6)));
    const jitter = Math.floor(Math.random() * 120);
    reconnectAttempt += 1;
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      void connectLoop();
    }, baseDelay + jitter);
  }

  async function connectLoop() {
    if (stopped || !started) return;
    if (!getEnrolledToken(options)) {
      setStatus("unpaired");
      return;
    }
    setStatus("connecting");
    try {
      await fetchSnapshot();
    } catch (err) {
      if (stopped) return;
      if (err?.status === 401) {
        setStatus("unauthorized", { error: err.message });
        return;
      }
      setStatus("reconnecting", { error: err.message });
      scheduleReconnect();
      return;
    }

    if (stopped || typeof fetchFn !== "function") return;
    abortCtrl = typeof AbortController === "function" ? new AbortController() : null;
    const decoder = new TextDecoder("utf-8");
    const parser = createSseParser(handleSseFrame);
    const streamUrl = lastRev > 0
      ? `${baseUrl}/v1/sync/events?since=${encodeURIComponent(String(lastRev))}`
      : `${baseUrl}/v1/sync/events`;

    try {
      const resp = await fetchFn(streamUrl, {
        method: "GET",
        headers: authHeaders({
          Accept: "text/event-stream",
          ...(lastRev > 0 ? { "Last-Event-ID": String(lastRev) } : {}),
        }),
        cache: "no-store",
        signal: abortCtrl ? abortCtrl.signal : undefined,
      });
      if (!resp.ok || !resp.body) {
        if (resp.status === 401) {
          setStatus("unauthorized", { error: "HTTP 401" });
          return;
        }
        throw new Error(`SSE stream failed: HTTP ${resp.status}`);
      }
      reconnectAttempt = 0;
      const reader = resp.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done || stopped) break;
        if (value) {
          parser.push(decoder.decode(value, { stream: true }));
        }
      }
      parser.push(decoder.decode());
    } catch (err) {
      if (stopped) return;
      setStatus("reconnecting", { error: err?.message || "stream_error" });
      scheduleReconnect();
      return;
    }

    if (!stopped && started) {
      setStatus("reconnecting");
      scheduleReconnect();
    }
  }

  return {
    start() {
      if (started) return;
      started = true;
      stopped = false;
      reconnectAttempt = 0;
      void connectLoop();
    },
    stop() {
      stopped = true;
      started = false;
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      if (abortCtrl) {
        try { abortCtrl.abort(); } catch {}
        abortCtrl = null;
      }
      setStatus("stopped");
    },
    fetchSnapshot,
    sendCommand,
    getState() {
      return {
        status,
        lastRev,
        agIpcConnected,
        snapshot: lastSnapshot,
      };
    },
  };
}

if (typeof window !== "undefined") {
  window.CSGDarkmatterRealtime = {
    SYNC_TOKEN_STORAGE_KEY,
    createSseParser,
    createDarkmatterRealtimeClient,
    getEnrolledToken,
  };
}

export default createDarkmatterRealtimeClient;
