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

  async function dispatchEvent(nodeId, eventMask, payload) {
    if (available === false) return makeFallback(disabledStatus);
    if (available === null) {
      const st = await probeStatus();
      if (!st || !st.enabled) return st || makeFallback(disabledStatus);
    }
    return request("POST", "dispatch", {
      node_id: Number(nodeId) || 0,
      event_mask: Number(eventMask) || 0,
      payload: payload == null ? "" : String(payload),
    });
  }

  async function evictIdle(opts = {}) {
    if (available === false) return makeFallback(disabledStatus);
    if (opts && opts.keepalive && available !== true) return makeFallback(disabledStatus);
    return request("POST", "evict", {}, opts);
  }

  return { probeStatus, switchChat, dispatchEvent, evictIdle };
}

export const CSGJs2WasmClient =
  typeof window !== "undefined" && window.CSGJs2WasmClient
    ? window.CSGJs2WasmClient
    : createJs2WasmClient();

if (typeof window !== "undefined" && !window.CSGJs2WasmClient) {
  window.CSGJs2WasmClient = CSGJs2WasmClient;
}

export default CSGJs2WasmClient;
