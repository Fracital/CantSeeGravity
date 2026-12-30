/*
 * Plain-JS client for /api/js2wasm/* LRU chat pool endpoints plus
 * binary VDOM patch decoder and safe DOM patch applier (zero frameworks).
 */

const SAFE_VDOM_TAGS = new Set(
  "div,span,p,a,button,ul,ol,li,section,article,header,footer,main,nav,aside,h1,h2,h3,h4,h5,h6,pre,code,strong,em,small,br,hr,label,input,textarea,form,table,thead,tbody,tr,th,td,img".split(",")
);
const SAFE_VDOM_ATTRS = new Set(
  "id,class,title,role,name,type,value,placeholder,href,src,alt,target,rel,disabled,hidden,tabindex,dir,lang".split(",")
);
const SAFE_ATTR_RE = /^[a-z][a-z0-9-]*$/;
const SAFE_STYLE_PROP_RE = /^[a-z-][a-z0-9-]*$/i;
const UNSAFE_STYLE_VAL_RE = /(?:expression\s*\(|javascript:|url\s*\(|@import|behavior\s*:)/i;
const SAFE_URL_RE = /^(?:https?:\/\/|\/(?!\/)|#|\?|\.\.?\/)/i;
const utf8Decoder = typeof TextDecoder === "function" ? new TextDecoder("utf-8") : null;

function decodeUtf8(buf, start, end) {
  const s = buf.subarray(start, end);
  if (utf8Decoder) return utf8Decoder.decode(s);
  let out = "";
  for (let i = 0; i < s.length; i++) out += String.fromCharCode(s[i]);
  return out;
}

function isSafeAttrName(rawKey) {
  const k = String(rawKey || "").toLowerCase();
  if (!SAFE_ATTR_RE.test(k) || k.startsWith("on") || k === "style" || k === "srcdoc") return false;
  return SAFE_VDOM_ATTRS.has(k) || k.startsWith("data-") || k.startsWith("aria-");
}

function isSafeAttrValue(rawKey, rawVal) {
  const k = String(rawKey || "").toLowerCase();
  const v = String(rawVal == null ? "" : rawVal).trim();
  return k !== "href" && k !== "src" ? true : v === "" || SAFE_URL_RE.test(v);
}

export function decodeVdomPatchHex(hex) {
  if (typeof hex !== "string") return [];
  const clean = hex.trim();
  if (!clean || (clean.length & 1) !== 0 || !/^[0-9a-fA-F]+$/.test(clean)) return [];
  const len = clean.length >>> 1;
  const buf = new Uint8Array(len);
  for (let i = 0; i < len; i++) buf[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  const ops = [];
  let off = 0;
  const readU16 = () => { const v = (buf[off] << 8) | buf[off + 1]; off += 2; return v; };
  const readStr = (n) => { const s = decodeUtf8(buf, off, off + n); off += n; return s; };
  while (off < len) {
    const code = buf[off++];
    if (code === 0x01) {
      if (off + 5 > len) break;
      const id = readU16(), parent_id = readU16(), tlen = buf[off++];
      if (off + tlen > len) break;
      ops.push({ op: "create_elem", code, id, parent_id, tag: readStr(tlen) });
    } else if (code === 0x02) {
      if (off + 4 > len) break;
      const id = readU16(), slen = readU16();
      if (off + slen > len) break;
      ops.push({ op: "set_text", code, id, text: readStr(slen) });
    } else if (code === 0x03) {
      if (off + 3 > len) break;
      const id = readU16(), klen = buf[off++];
      if (off + klen + 2 > len) break;
      const key = readStr(klen), vlen = readU16();
      if (off + vlen > len) break;
      ops.push({ op: "set_attr", code, id, key, val: readStr(vlen) });
    } else if (code === 0x04) {
      if (off + 3 > len) break;
      const id = readU16(), klen = buf[off++];
      if (off + klen > len) break;
      ops.push({ op: "remove_attr", code, id, key: readStr(klen) });
    } else if (code === 0x05) {
      if (off + 3 > len) break;
      const id = readU16(), plen = buf[off++];
      if (off + plen + 1 > len) break;
      const prop = readStr(plen), vlen = buf[off++];
      if (off + vlen > len) break;
      ops.push({ op: "set_style", code, id, prop, val: readStr(vlen) });
    } else if (code === 0x06) {
      if (off + 2 > len) break;
      ops.push({ op: "remove_node", code, id: readU16() });
    } else if (code === 0x07) {
      ops.push({ op: "clear_root", code });
    } else {
      break;
    }
  }
  return ops;
}

export function applyVdomPatchOps(rootEl, ops, nodeMap) {
  const map = nodeMap instanceof Map ? nodeMap : new Map();
  if (!rootEl || !Array.isArray(ops) || ops.length === 0) return { applied: 0, nodeMap: map };
  const doc = rootEl.ownerDocument || (typeof document !== "undefined" ? document : null);
  if (!doc) return { applied: 0, nodeMap: map };
  let applied = 0;
  for (let i = 0; i < ops.length; i++) {
    const o = ops[i];
    if (!o || typeof o !== "object") continue;
    if (o.op === "create_elem") {
      const tag = String(o.tag || "").toLowerCase();
      if (!SAFE_VDOM_TAGS.has(tag)) continue;
      const el = doc.createElement(tag);
      map.set(o.id, el);
      (o.parent_id === 0 ? rootEl : map.get(o.parent_id) || rootEl).appendChild(el);
      applied++;
    } else if (o.op === "set_text") {
      const el = map.get(o.id);
      if (!el) continue;
      el.textContent = String(o.text == null ? "" : o.text);
      applied++;
    } else if (o.op === "set_attr") {
      const el = map.get(o.id);
      if (!el || !isSafeAttrName(o.key) || !isSafeAttrValue(o.key, o.val)) continue;
      el.setAttribute(String(o.key).toLowerCase(), String(o.val == null ? "" : o.val));
      applied++;
    } else if (o.op === "remove_attr") {
      const el = map.get(o.id);
      if (!el || !isSafeAttrName(o.key)) continue;
      el.removeAttribute(String(o.key).toLowerCase());
      applied++;
    } else if (o.op === "set_style") {
      const el = map.get(o.id);
      const prop = String(o.prop || "").trim();
      const val = String(o.val == null ? "" : o.val).trim();
      if (!el || !el.style || !SAFE_STYLE_PROP_RE.test(prop) || UNSAFE_STYLE_VAL_RE.test(val)) continue;
      if (val === "") el.style.removeProperty(prop);
      else el.style.setProperty(prop, val);
      applied++;
    } else if (o.op === "remove_node") {
      const el = map.get(o.id);
      if (el && el.parentNode) el.parentNode.removeChild(el);
      map.delete(o.id);
      applied++;
    } else if (o.op === "clear_root") {
      while (rootEl.firstChild) rootEl.removeChild(rootEl.firstChild);
      map.clear();
      applied++;
    }
  }
  return { applied, nodeMap: map };
}

function resolveApiBase() {
  if (typeof window === "undefined") return "";
  const configured =
    (typeof window.__CSG_API_BASE__ === "string" && window.__CSG_API_BASE__.trim()) ||
    (window.__APP_CONFIG__ && typeof window.__APP_CONFIG__.apiBase === "string" && window.__APP_CONFIG__.apiBase.trim()) ||
    (typeof window.CSG_ORCH_API_BASE === "string" && window.CSG_ORCH_API_BASE.trim()) ||
    (typeof window.CSG_ENV_API_BASE === "string" && window.CSG_ENV_API_BASE.trim()) ||
    "";
  return configured ? configured.replace(/\/+$/, "") : "";
}

function makeFallback(status, extra) {
  return { ...(extra && typeof extra === "object" ? extra : null), ok: false, enabled: false, fallback: true, status: Number(status || 0) };
}

export function createJs2WasmClient() {
  let available = null, disabledStatus = 0, probePromise = null, switchSeq = 0;
  const telemetry = { warm_count: 0, active_bytes: 0, node_count: 0, patch_bytes: 0, ops_count: 0, eval_count: 0, runner: false };

  function publishTelemetry() {
    if (typeof window === "undefined") return;
    try {
      Object.defineProperty(window, "__CSG_J2W_TELEMETRY__", {
        value: Object.freeze({ ...telemetry }), writable: false, enumerable: true, configurable: true,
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

  const lastTelemetry = () => ({ ...telemetry });
  const isAvailable = () => available === true;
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
        ok: Boolean(res.ok), enabled: Boolean(res.enabled), fallback: Boolean(res.fallback),
        status: Number(res.status || 0), warm_count: Number(res.warm_count || 0),
        active_bytes: Number(res.active_bytes || 0), max_warm: Number(res.max_warm || 0), runner: Boolean(res.runner),
      }))
      .finally(() => { probePromise = null; });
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

  const clientApi = {
    isAvailable, probeStatus, switchChat, dispatchEvent, dispatchBatch,
    evictIdle, getSnapshot, lastTelemetry, decodeVdomPatchHex, applyVdomPatchOps,
  };
  clientApi.mountVdomSurface = createMountVdomSurface(clientApi);
  return clientApi;
}

const VDOM_EV_CLICK = 1 << 1;
const VDOM_EV_INPUT = 1 << 2;

function createMountVdomSurface(defaultClient) {
  return function mountVdomSurface(containerEl, opts = {}) {
    const cfg = opts && typeof opts === "object" ? opts : {};
    const client = cfg.client || defaultClient || (typeof window !== "undefined" ? window.CSGJs2WasmClient : null);
    const nodeMap = cfg.nodeMap instanceof Map ? cfg.nodeMap : new Map();
    let destroyed = false;

    const applyResponse = (res) => {
      if (destroyed || !containerEl || !res || typeof res !== "object") {
        return { ok: false, applied: 0, ops: 0, res: res || null };
      }
      const patchHex = typeof res.patch_hex === "string" ? res.patch_hex : "";
      if (!patchHex) return { ok: Boolean(res.ok), applied: 0, ops: 0, res };
      const ops = decodeVdomPatchHex(patchHex);
      const applied = applyVdomPatchOps(containerEl, ops, nodeMap).applied;
      return { ok: res.ok !== false, applied, ops: ops.length, res };
    };

    const findNodeId = (target) => {
      for (let cur = target; cur && cur !== containerEl; cur = cur.parentNode || null) {
        for (const [id, el] of nodeMap) if (el === cur) return id;
      }
      return 0;
    };

    const delegateEvent = (ev, mask, type) => {
      if (destroyed || !client || typeof client.dispatchEvent !== "function") return;
      const target = ev && ev.target ? ev.target : null;
      const nodeId = findNodeId(target);
      if (!nodeId) return;
      const detail = { type, tag: String(target.tagName || "").toLowerCase() };
      if (type === "input" && "value" in target) detail.value = String(target.value ?? "");
      try {
        Promise.resolve(client.dispatchEvent(nodeId, mask, JSON.stringify(detail)))
          .then((res) => { if (!destroyed && res && res.patch_hex) applyResponse(res); })
          .catch(() => {});
      } catch {}
    };

    const onClick = (ev) => delegateEvent(ev, VDOM_EV_CLICK, "click");
    const onInput = (ev) => delegateEvent(ev, VDOM_EV_INPUT, "input");
    if (containerEl && typeof containerEl.addEventListener === "function") {
      containerEl.addEventListener("click", onClick);
      containerEl.addEventListener("input", onInput);
    }

    async function refresh() {
      if (destroyed || !containerEl || !client || typeof client.getSnapshot !== "function") {
        return { ok: false, applied: 0, ops: 0, res: null };
      }
      try { return applyResponse(await client.getSnapshot()); }
      catch { return { ok: false, applied: 0, ops: 0, res: null }; }
    }

    async function evalScript(script, nodeId = 0, eventMask = 1, payload = "") {
      if (destroyed || !containerEl || typeof script !== "string" || !script || !client || typeof client.dispatchEvent !== "function") {
        return { ok: false, applied: 0, ops: 0, res: null };
      }
      try { return applyResponse(await client.dispatchEvent(nodeId, eventMask, payload, script)); }
      catch { return { ok: false, applied: 0, ops: 0, res: null }; }
    }

    function destroy() {
      if (destroyed) return;
      destroyed = true;
      if (containerEl && typeof containerEl.removeEventListener === "function") {
        containerEl.removeEventListener("click", onClick);
        containerEl.removeEventListener("input", onInput);
      }
      nodeMap.clear();
    }

    if (typeof cfg.patchHex === "string" && cfg.patchHex) applyResponse({ ok: true, patch_hex: cfg.patchHex });
    else if (typeof cfg.script === "string" && cfg.script) evalScript(cfg.script).catch(() => {});
    else if (cfg.autoRefresh === true) refresh().catch(() => {});

    return { refresh, evalScript, destroy, getNodeMap: () => nodeMap };
  };
}

export const CSGJs2WasmClient =
  typeof window !== "undefined" && window.CSGJs2WasmClient
    ? window.CSGJs2WasmClient
    : createJs2WasmClient();

export function mountVdomSurface(containerEl, opts) {
  return CSGJs2WasmClient.mountVdomSurface(containerEl, opts);
}

if (typeof window !== "undefined") {
  window.CSGJs2WasmClient = window.CSGJs2WasmClient || CSGJs2WasmClient;
  window.CSGJs2WasmClient.decodeVdomPatchHex = window.CSGJs2WasmClient.decodeVdomPatchHex || decodeVdomPatchHex;
  window.CSGJs2WasmClient.applyVdomPatchOps = window.CSGJs2WasmClient.applyVdomPatchOps || applyVdomPatchOps;
  window.CSGJs2WasmClient.mountVdomSurface = window.CSGJs2WasmClient.mountVdomSurface || mountVdomSurface;
}

export default CSGJs2WasmClient;
