/*
 * Plain-JS client for /api/js2wasm/* LRU chat pool endpoints.
 * Zero frameworks, zero DOM mutations, single-flight probe and short-circuit
 * fallback on disabled or 401/404/501 responses.
 */

const ENV_ORIGIN = "https://cantseegravity.env.int.eli.gift";

function resolveApiBase() {
  if (typeof window === "undefined") return "";
  if (typeof window.__CSG_API_BASE__ === "string" && window.__CSG_API_BASE__.trim()) {
    return window.__CSG_API_BASE__.trim().replace(/\/+$/, "");
  }
  const host = String(window.location?.hostname || "");
  return host === "cantseegravity.int.eli.gift" ? ENV_ORIGIN : "";
}

function makeFallback(status, extra) {
  return {
    ...(extra && typeof extra === "object" ? extra : null),
    ok: false,
    enabled: false,
    fallback: true,
    status: Number(status || 0),
  };
}

export function createJs2WasmClient() {
  let available = null;
  let disabledStatus = 0;
  let probePromise = null;
  let switchSeq = 0;
  const telemetry = {
    warm_count: 0,
    active_bytes: 0,
    node_count: 0,
    patch_bytes: 0,
    ops_count: 0,
    eval_count: 0,
    runner: false,
  };

  function telemetrySnapshot() {
    return Object.freeze({
      warm_count: telemetry.warm_count,
      active_bytes: telemetry.active_bytes,
      node_count: telemetry.node_count,
      patch_bytes: telemetry.patch_bytes,
      ops_count: telemetry.ops_count,
      eval_count: telemetry.eval_count,
      runner: telemetry.runner,
    });
  }

  function publishTelemetry() {
    if (typeof window === "undefined") return;
    try {
      Object.defineProperty(window, "__CSG_J2W_TELEMETRY__", {
        value: telemetrySnapshot(),
        writable: false,
        enumerable: true,
        configurable: true,
      });
    } catch {}
  }

  function recordTelemetry(data) {
    if (!data || typeof data !== "object") return;
    if (data.warm_count != null) telemetry.warm_count = Number(data.warm_count) || 0;
    if (data.active_bytes != null) telemetry.active_bytes = Number(data.active_bytes) || 0;
    if (data.node_count != null) telemetry.node_count = Number(data.node_count) || 0;
    else if (Array.isArray(data.nodes)) telemetry.node_count = data.nodes.length;
    if (data.patch_bytes != null) telemetry.patch_bytes = Number(data.patch_bytes) || 0;
    else if (typeof data.patch_hex === "string") telemetry.patch_bytes = Math.floor(data.patch_hex.length / 2);
    if (data.ops_count != null) telemetry.ops_count = Number(data.ops_count) || 0;
    if (data.eval_count != null) telemetry.eval_count = Number(data.eval_count) || 0;
    if (typeof data.runner === "boolean") telemetry.runner = data.runner;
    publishTelemetry();
  }

  function lastTelemetry() {
    return { ...telemetry };
  }

  function isAvailable() {
    return available === true;
  }

  publishTelemetry();

  async function request(method, name, body, opts) {
    if (available === false) return makeFallback(disabledStatus);
    if (typeof fetch !== "function") {
      available = false;
      return makeFallback(0);
    }
    const headers = { Accept: "application/json", "X-CSG-CSRF": "1" };
    const init = { method, credentials: "include", headers };
    if (opts && opts.keepalive) init.keepalive = true;
    if (body !== undefined) {
      headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(body);
    }
    try {
      const res = await fetch(`${resolveApiBase()}/api/js2wasm/${name}`, init);
      const data = await res.json().catch(() => null);
      recordTelemetry(data);
      if (res.status === 401 || res.status === 404 || res.status === 501 || (data && data.enabled === false)) {
        available = false;
        disabledStatus = res.status;
        return makeFallback(res.status, data);
      }
      if (!res.ok) return makeFallback(res.status, data);
      available = true;
      return {
        ...(data && typeof data === "object" ? data : null),
        ok: !(data && data.ok === false),
        enabled: true,
        fallback: false,
        status: res.status,
      };
    } catch {
      available = false;
      disabledStatus = 0;
      return makeFallback(0);
    }
  }

  async function probeStatus() {
    if (available === false) return makeFallback(disabledStatus);
    if (probePromise) return probePromise;
    probePromise = request("GET", "status")
      .then((res) => ({
        ok: Boolean(res.ok),
        enabled: Boolean(res.enabled),
        fallback: Boolean(res.fallback),
        status: Number(res.status || 0),
        warm_count: Number(res.warm_count || 0),
        active_bytes: Number(res.active_bytes || 0),
        max_warm: Number(res.max_warm || 0),
        runner: Boolean(res.runner),
      }))
      .finally(() => {
        probePromise = null;
      });
    return probePromise;
  }

  async function switchChat(convId, script) {
    const id = String(convId || "").trim();
    if (!id || available === false) return makeFallback(disabledStatus);
    const seq = ++switchSeq;
    if (available === null) {
      const st = await probeStatus();
      if (!st || !st.enabled) return st || makeFallback(disabledStatus);
      if (seq !== switchSeq) return { ok: true, enabled: true, fallback: false, superseded: true, status: 200 };
    }
    const payload = typeof script === "string" && script.length > 0 ? { id, script } : { id };
    return request("POST", "switch", payload);
  }

  async function dispatchEvent(nodeId, eventMask, payload, script) {
    if (available === false) return makeFallback(disabledStatus);
    if (available === null) {
      const st = await probeStatus();
      if (!st || !st.enabled) return st || makeFallback(disabledStatus);
    }
    const body = {
      node_id: Number(nodeId) || 0,
      event_mask: Number(eventMask) || 0,
      payload: payload == null ? "" : String(payload),
    };
    if (typeof script === "string" && script.length > 0) {
      body.script = script;
    }
    const res = await request("POST", "dispatch", body);
    recordTelemetry(res);
    return res;
  }

  async function dispatchBatch(actions) {
    if (available === false) return makeFallback(disabledStatus);
    const list = Array.isArray(actions) ? actions.slice(0, 8) : [];
    if (list.length === 0) return { ok: true, enabled: available !== false, fallback: false, status: 200, results: [] };
    if (available === null) {
      const st = await probeStatus();
      if (!st || !st.enabled) return st || makeFallback(disabledStatus);
    }
    const normalized = list.map((a) => {
      const item = a && typeof a === "object" ? a : {};
      const entry = {
        node_id: Number(item.node_id ?? item.nodeId) || 0,
        event_mask: Number(item.event_mask ?? item.eventMask) || 0,
        payload: item.payload == null ? "" : String(item.payload),
      };
      if (typeof item.script === "string" && item.script.length > 0) entry.script = item.script;
      return entry;
    });
    return request("POST", "batch", { actions: normalized });
  }

  async function evictIdle(opts = {}) {
    if (available === false) return makeFallback(disabledStatus);
    if (opts && opts.keepalive && available !== true) return makeFallback(disabledStatus);
    return request("POST", "evict", {}, opts);
  }

  async function getSnapshot() {
    if (available === false) return makeFallback(disabledStatus, { nodes: [], patch_hex: "" });
    const res = await request("GET", "snapshot");
    if (!res || res.fallback) {
      return makeFallback(res ? res.status : disabledStatus, {
        ...(res && typeof res === "object" ? res : null),
        nodes: Array.isArray(res?.nodes) ? res.nodes : [],
        patch_hex: typeof res?.patch_hex === "string" ? res.patch_hex : "",
      });
    }
    const nodes = Array.isArray(res.nodes) ? res.nodes : [];
    const patchHex = typeof res.patch_hex === "string" ? res.patch_hex : "";
    recordTelemetry({
      ...res,
      node_count: res.node_count != null ? res.node_count : nodes.length,
      patch_bytes: res.patch_bytes != null ? res.patch_bytes : Math.floor(patchHex.length / 2),
    });
    return {
      ...res,
      ok: Boolean(res.ok),
      enabled: Boolean(res.enabled),
      fallback: false,
      status: Number(res.status || 200),
      nodes,
      patch_hex: patchHex,
    };
  }

  return { isAvailable, probeStatus, switchChat, dispatchEvent, dispatchBatch, evictIdle, getSnapshot, lastTelemetry };
}

export const CSGJs2WasmClient =
  typeof window !== "undefined" && window.CSGJs2WasmClient
    ? window.CSGJs2WasmClient
    : createJs2WasmClient();

if (typeof window !== "undefined" && !window.CSGJs2WasmClient) {
  window.CSGJs2WasmClient = CSGJs2WasmClient;
}

export default CSGJs2WasmClient;
