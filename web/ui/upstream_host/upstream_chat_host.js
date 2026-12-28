/*
 * Opt-in upstream Antigravity main.js conversation host.
 *
 * Mounts the real upstream bundle (main.js + compiled_tailwind.css + live.css
 * + jetbox.css) inside an isolated same-origin iframe container wired to the
 * local ConnectRPC shim (/api/connectrpc -> csg_orch_daemon.c).
 *
 * Unmounting or switching conversations aborts all pending ConnectRPC fetches,
 * clears tracked timers, observers, and listeners, navigates the frame to
 * about:blank to release the JS realm, and removes the iframe node.
 */

import { decodeVdomPatchHex, applyVdomPatchOps } from "../chat/js2wasm_client.js";

const DEFAULT_CONFIG = Object.freeze({
  rpcBase: "/api/connectrpc",
  js2wasmBase: "/api/js2wasm",
  js2wasmEnabled: true,
  js2wasmScript: "",
  bundleUrl: "/parity/reverse/bundles/main.js",
  prismUrl: "/parity/reverse/bundles/prism_bundle.js",
  stylesheets: Object.freeze([
    "/assets/css/jetbox.css",
    "/assets/css/compiled_tailwind.css",
    "/assets/css/live.css",
  ]),
  productName: "antigravity",
  appVersion: "2.43.1",
  releaseChannel: "stable",
  devMode: false,
  csrfToken: "",
  maxMemoryBytes: 256 * 1024 * 1024,
  getMemoryBytes: null,
  onBeforeMount: null,
  onMount: null,
  onBeforeUnmount: null,
  onUnmount: null,
  onBudgetExceeded: null,
});

const CONNECTRPC_PREFIXES = Object.freeze([
  "/exa.language_server_pb.LanguageServerService/",
  "/exa.seat_management_pb.SeatManagementService/",
]);

function normalizeRpcBase(rawBase) {
  const s = String(rawBase || DEFAULT_CONFIG.rpcBase).trim();
  if (!s || s === "/") return "";
  return s.endsWith("/") ? s.slice(0, -1) : s;
}

function normalizeJs2WasmBase(rawBase) {
  const s = String(rawBase || DEFAULT_CONFIG.js2wasmBase).trim();
  if (!s) return DEFAULT_CONFIG.js2wasmBase;
  return s.endsWith("/") ? s.slice(0, -1) : s;
}

function buildSameOriginJs2WasmUrl(rawBase, endpoint) {
  const base = normalizeJs2WasmBase(rawBase);
  const path = `${base}/${String(endpoint || "").replace(/^\/+/, "")}`;
  if (typeof window !== "undefined" && window.location && window.location.origin) {
    try {
      const u = new URL(path, window.location.origin);
      if (u.origin !== window.location.origin) return null;
      return u.pathname + u.search;
    } catch {
      return null;
    }
  }
  return path.startsWith("/") ? path : null;
}

async function parseJsonSafe(res) {
  try {
    return await res.json();
  } catch {
    return null;
  }
}

function resolveHostTheme(requested) {
  if (requested === "dark" || requested === "light") return requested;
  if (
    typeof window !== "undefined" &&
    window.matchMedia &&
    window.matchMedia("(prefers-color-scheme: dark)").matches
  ) {
    return "dark";
  }
  return "light";
}

function isConnectRpcPath(pathname) {
  for (let i = 0; i < CONNECTRPC_PREFIXES.length; i++) {
    if (pathname.startsWith(CONNECTRPC_PREFIXES[i])) return true;
  }
  return false;
}

function rewriteConnectRpcUrl(rawUrl, rpcBase, origin) {
  try {
    const u = new URL(String(rawUrl), origin);
    if (u.origin !== origin) return null;
    if (rpcBase && u.pathname.startsWith(`${rpcBase}/`)) {
      return u.toString();
    }
    if (!isConnectRpcPath(u.pathname)) return null;
    if (!rpcBase) return u.toString();
    u.pathname = `${rpcBase}${u.pathname}`;
    return u.toString();
  } catch {
    return null;
  }
}

function linkSignals(parentSignal, childSignal) {
  if (!childSignal) return parentSignal;
  if (typeof AbortSignal !== "undefined" && typeof AbortSignal.any === "function") {
    return AbortSignal.any([parentSignal, childSignal]);
  }
  const merged = new AbortController();
  const onAbort = () => {
    try {
      merged.abort();
    } catch {
      // Ignore already-aborted controller.
    }
  };
  if (parentSignal.aborted || childSignal.aborted) {
    onAbort();
    return merged.signal;
  }
  parentSignal.addEventListener("abort", onAbort, { once: true });
  childSignal.addEventListener("abort", onAbort, { once: true });
  return merged.signal;
}

function installFrameLifecycleAndRpcShim(frameWin, options) {
  const abortController = new AbortController();
  const timeouts = new Set();
  const intervals = new Set();
  const rafIds = new Set();
  const listeners = [];
  const observers = new Set();
  const sockets = new Set();
  const eventSources = new Set();
  const rpcBase = normalizeRpcBase(options.rpcBase);
  const origin = frameWin.location.origin || window.location.origin;
  const csrfToken = String(options.csrfToken || "");
  const conversationId = String(options.conversationId || "");

  const origSetTimeout = frameWin.setTimeout.bind(frameWin);
  const origClearTimeout = frameWin.clearTimeout.bind(frameWin);
  const origSetInterval = frameWin.setInterval.bind(frameWin);
  const origClearInterval = frameWin.clearInterval.bind(frameWin);
  const origRaf = frameWin.requestAnimationFrame
    ? frameWin.requestAnimationFrame.bind(frameWin)
    : null;
  const origCancelRaf = frameWin.cancelAnimationFrame
    ? frameWin.cancelAnimationFrame.bind(frameWin)
    : null;
  const origFetch = frameWin.fetch.bind(frameWin);

  frameWin.setTimeout = function wrappedSetTimeout(fn, delay, ...args) {
    if (abortController.signal.aborted) return 0;
    let id = 0;
    id = origSetTimeout(() => {
      timeouts.delete(id);
      if (abortController.signal.aborted) return;
      if (typeof fn === "function") fn(...args);
    }, delay);
    timeouts.add(id);
    return id;
  };

  frameWin.clearTimeout = function wrappedClearTimeout(id) {
    timeouts.delete(id);
    return origClearTimeout(id);
  };

  frameWin.setInterval = function wrappedSetInterval(fn, delay, ...args) {
    if (abortController.signal.aborted) return 0;
    const id = origSetInterval(() => {
      if (abortController.signal.aborted) return;
      if (typeof fn === "function") fn(...args);
    }, delay);
    intervals.add(id);
    return id;
  };

  frameWin.clearInterval = function wrappedClearInterval(id) {
    intervals.delete(id);
    return origClearInterval(id);
  };

  if (origRaf && origCancelRaf) {
    frameWin.requestAnimationFrame = function wrappedRaf(cb) {
      if (abortController.signal.aborted) return 0;
      let id = 0;
      id = origRaf((ts) => {
        rafIds.delete(id);
        if (abortController.signal.aborted) return;
        cb(ts);
      });
      rafIds.add(id);
      return id;
    };
    frameWin.cancelAnimationFrame = function wrappedCancelRaf(id) {
      rafIds.delete(id);
      return origCancelRaf(id);
    };
  }

  function wrapEventTarget(target) {
    if (!target || typeof target.addEventListener !== "function") return;
    const origAdd = target.addEventListener.bind(target);
    const origRemove = target.removeEventListener.bind(target);
    target.addEventListener = function wrappedAdd(type, listener, opts) {
      if (abortController.signal.aborted) return;
      listeners.push({ target, origRemove, type, listener, opts });
      return origAdd(type, listener, opts);
    };
  }

  wrapEventTarget(frameWin);
  wrapEventTarget(frameWin.document);

  for (const obsName of ["MutationObserver", "ResizeObserver", "IntersectionObserver"]) {
    const OrigObs = frameWin[obsName];
    if (typeof OrigObs !== "function") continue;
    frameWin[obsName] = function WrappedObserver(...args) {
      const inst = new OrigObs(...args);
      observers.add(inst);
      return inst;
    };
    frameWin[obsName].prototype = OrigObs.prototype;
  }

  if (typeof frameWin.EventSource === "function") {
    const OrigEventSource = frameWin.EventSource;
    frameWin.EventSource = function WrappedEventSource(url, init) {
      const rewritten = rewriteConnectRpcUrl(url, rpcBase, origin) || url;
      const es = new OrigEventSource(rewritten, init);
      eventSources.add(es);
      return es;
    };
    frameWin.EventSource.prototype = OrigEventSource.prototype;
  }

  if (typeof frameWin.WebSocket === "function") {
    const OrigWebSocket = frameWin.WebSocket;
    frameWin.WebSocket = function WrappedWebSocket(url, protocols) {
      const ws = protocols !== undefined
        ? new OrigWebSocket(url, protocols)
        : new OrigWebSocket(url);
      sockets.add(ws);
      return ws;
    };
    frameWin.WebSocket.prototype = OrigWebSocket.prototype;
  }

  frameWin.fetch = function wrappedFetch(input, init) {
    const rawUrl = typeof input === "string"
      ? input
      : (input && typeof input.url === "string" ? input.url : "");
    const rewritten = rewriteConnectRpcUrl(rawUrl, rpcBase, origin);
    const nextInit = init ? { ...init } : {};
    nextInit.signal = linkSignals(abortController.signal, nextInit.signal);

    if (rewritten) {
      const headers = new frameWin.Headers(
        nextInit.headers || (input instanceof frameWin.Request ? input.headers : undefined)
      );
      if (csrfToken && !headers.has("x-codeium-csrf-token")) {
        headers.set("x-codeium-csrf-token", csrfToken);
      }
      if (conversationId && !headers.has("x-csg-conversation-id")) {
        headers.set("x-csg-conversation-id", conversationId);
      }
      nextInit.headers = headers;
      if (input instanceof frameWin.Request) {
        const cloned = new frameWin.Request(rewritten, input);
        return origFetch(cloned, nextInit);
      }
      return origFetch(rewritten, nextInit);
    }

    return origFetch(input, nextInit);
  };

  /* Expose the exact upstream boot globals before main.js evaluates. */
  frameWin.__APP_CONFIG__ = {
    productName: options.productName,
    csrfToken,
    appVersion: options.appVersion,
    releaseChannel: options.releaseChannel,
    devMode: Boolean(options.devMode),
    conversationId,
    connectRpcBase: rpcBase || "/",
  };

  frameWin.process = frameWin.process || {};
  frameWin.process.env = frameWin.process.env || {};
  if (!frameWin.process.env.NODE_ENV) {
    frameWin.process.env.NODE_ENV = options.devMode ? "development" : "production";
  }
  if (!frameWin.process.platform) {
    const ua = (frameWin.navigator && frameWin.navigator.userAgent) || "";
    frameWin.process.platform =
      ua.indexOf("Windows") >= 0
        ? "win32"
        : ua.indexOf("Macintosh") >= 0 || ua.indexOf("Mac OS") >= 0
          ? "darwin"
          : "linux";
  }

  if (frameWin.customElements && typeof frameWin.customElements.define === "function") {
    const origDefine = frameWin.customElements.define.bind(frameWin.customElements);
    frameWin.customElements.define = function safeDefine(name, ctor, opts) {
      if (!frameWin.customElements.get(name)) {
        origDefine(name, ctor, opts);
      }
    };
  }

  function teardown() {
    try {
      abortController.abort();
    } catch {
      // Ignore abort errors during teardown.
    }

    for (const id of timeouts) {
      try {
        origClearTimeout(id);
      } catch {
        // Ignore cross-realm teardown error.
      }
    }
    timeouts.clear();

    for (const id of intervals) {
      try {
        origClearInterval(id);
      } catch {
        // Ignore cross-realm teardown error.
      }
    }
    intervals.clear();

    if (origCancelRaf) {
      for (const id of rafIds) {
        try {
          origCancelRaf(id);
        } catch {
          // Ignore cross-realm teardown error.
        }
      }
    }
    rafIds.clear();

    for (const obs of observers) {
      try {
        if (typeof obs.disconnect === "function") obs.disconnect();
      } catch {
        // Ignore observer disconnect failure.
      }
    }
    observers.clear();

    for (const es of eventSources) {
      try {
        es.close();
      } catch {
        // Ignore EventSource close failure.
      }
    }
    eventSources.clear();

    for (const ws of sockets) {
      try {
        ws.close();
      } catch {
        // Ignore WebSocket close failure.
      }
    }
    sockets.clear();

    for (let i = listeners.length - 1; i >= 0; i--) {
      const entry = listeners[i];
      try {
        entry.origRemove(entry.type, entry.listener, entry.opts);
      } catch {
        // Ignore detached target listener removal failure.
      }
    }
    listeners.length = 0;

    try {
      const rootEl = frameWin.document && frameWin.document.getElementById("root");
      if (rootEl) rootEl.textContent = "";
    } catch {
      // Ignore if frame document is already unloaded.
    }
  }

  return {
    teardown,
    getStats() {
      return {
        aborted: abortController.signal.aborted,
        timeouts: timeouts.size,
        intervals: intervals.size,
        rafIds: rafIds.size,
        listeners: listeners.length,
        observers: observers.size,
        eventSources: eventSources.size,
        sockets: sockets.size,
      };
    },
  };
}

function populateFrameDocument(frameDoc, options) {
  const theme = resolveHostTheme(options.hostTheme);
  frameDoc.open();
  frameDoc.write("<!doctype html><html lang=\"en\"><head><meta charset=\"UTF-8\" /></head><body><div id=\"root\"></div></body></html>");
  frameDoc.close();

  frameDoc.documentElement.style.colorScheme = theme;
  if (theme === "dark") {
    frameDoc.documentElement.classList.add("dark");
  }

  const styleEl = frameDoc.createElement("style");
  styleEl.textContent =
    "html,body,#root{height:100%;margin:0;overflow:hidden;background-color:transparent;overscroll-behavior:none;}";
  frameDoc.head.appendChild(styleEl);

  const sheets = Array.isArray(options.stylesheets)
    ? options.stylesheets
    : DEFAULT_CONFIG.stylesheets;
  for (let i = 0; i < sheets.length; i++) {
    const link = frameDoc.createElement("link");
    link.rel = "stylesheet";
    link.href = sheets[i];
    frameDoc.head.appendChild(link);
  }
}

function appendUpstreamScripts(frameDoc, options) {
  if (options.prismUrl) {
    const prism = frameDoc.createElement("script");
    prism.defer = true;
    prism.src = options.prismUrl;
    frameDoc.body.appendChild(prism);
  }

  const main = frameDoc.createElement("script");
  main.src = options.bundleUrl;
  frameDoc.body.appendChild(main);
}

export function createUpstreamChatHost(containerEl, baseOptions = {}) {
  if (!containerEl) {
    throw new Error("createUpstreamChatHost requires a container element");
  }

  let activeSession = null;
  let destroyed = false;
  let js2wasmAvailable = null;
  let js2wasmStatusPromise = null;
  const lifecycleListeners = new Set();

  const resolvedJs2WasmBase = normalizeJs2WasmBase(
    baseOptions && baseOptions.js2wasmBase
  );
  const resolvedJs2WasmEnabled =
    baseOptions && baseOptions.js2wasmEnabled !== undefined
      ? Boolean(baseOptions.js2wasmEnabled)
      : DEFAULT_CONFIG.js2wasmEnabled;

  function makeJs2WasmFallback(status, extra) {
    return {
      ok: false,
      enabled: false,
      fallback: true,
      status: Number(status || 0),
      ...(extra || {}),
    };
  }

  async function requestJs2Wasm(method, endpoint, body, fetchOpts) {
    if (typeof fetch !== "function") {
      js2wasmAvailable = false;
      return makeJs2WasmFallback(0);
    }
    const url = buildSameOriginJs2WasmUrl(resolvedJs2WasmBase, endpoint);
    if (!url) {
      js2wasmAvailable = false;
      return makeJs2WasmFallback(0);
    }

    const headers = {
      "X-CSG-CSRF": "1",
    };
    const init = {
      method,
      credentials: "include",
      headers,
    };
    if (fetchOpts && fetchOpts.keepalive) {
      init.keepalive = true;
    }
    if (method !== "GET" && body !== undefined) {
      headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(body);
    }

    try {
      const res = await fetch(url, init);
      const data = await parseJsonSafe(res);
      if (res.status === 404 || !res.ok) {
        if (res.status === 404 || (data && data.enabled === false)) {
          js2wasmAvailable = false;
        }
        return makeJs2WasmFallback(res.status, data && typeof data === "object" ? data : null);
      }
      if (!data || typeof data !== "object") {
        return {
          ok: true,
          enabled: true,
          fallback: false,
          status: res.status,
        };
      }
      if (data.enabled === false) {
        js2wasmAvailable = false;
        return makeJs2WasmFallback(res.status, data);
      }
      js2wasmAvailable = true;
      return {
        ...data,
        ok: data.ok !== false,
        enabled: data.enabled !== false,
        fallback: false,
        status: res.status,
      };
    } catch {
      js2wasmAvailable = false;
      return makeJs2WasmFallback(0);
    }
  }

  async function getJs2WasmStatus() {
    const res = await requestJs2Wasm("GET", "status");
    return {
      ok: Boolean(res.ok),
      enabled: Boolean(res.enabled),
      fallback: Boolean(res.fallback),
      status: Number(res.status || 0),
      warm_count: Number(res.warm_count || 0),
      active_bytes: Number(res.active_bytes || 0),
      max_warm: Number(res.max_warm || 0),
      runner: Boolean(res.runner),
    };
  }

  async function switchJs2WasmChat(convId, script) {
    if (js2wasmAvailable === false) {
      return makeJs2WasmFallback(0);
    }
    const payload = { id: String(convId || "") };
    if (typeof script === "string" && script.length > 0) {
      payload.script = script;
    }
    return requestJs2Wasm("POST", "switch", payload);
  }

  async function dispatchJs2WasmEvent(nodeId, eventMask, payload) {
    if (js2wasmAvailable === false) {
      return makeJs2WasmFallback(0);
    }
    return requestJs2Wasm("POST", "dispatch", {
      node_id: Number(nodeId) || 0,
      event_mask: Number(eventMask) || 0,
      payload: payload == null ? "" : String(payload),
    });
  }

  async function evictJs2WasmIdle(opts) {
    if (js2wasmAvailable === false) {
      return makeJs2WasmFallback(0);
    }
    return requestJs2Wasm("POST", "evict", {}, opts);
  }

  async function getSnapshot() {
    if (!resolvedJs2WasmEnabled || js2wasmAvailable === false) {
      return makeJs2WasmFallback(0, { nodes: [], patch_hex: "" });
    }
    const res = await requestJs2Wasm("GET", "snapshot");
    if (!res || res.fallback) {
      return makeJs2WasmFallback(res ? res.status : 0, {
        ...(res && typeof res === "object" ? res : null),
        nodes: Array.isArray(res && res.nodes) ? res.nodes : [],
        patch_hex: res && typeof res.patch_hex === "string" ? res.patch_hex : "",
      });
    }
    return {
      ...res,
      nodes: Array.isArray(res.nodes) ? res.nodes : [],
      patch_hex: typeof res.patch_hex === "string" ? res.patch_hex : "",
    };
  }

  async function renderJs2WasmSnapshot() {
    if (destroyed || !activeSession || !resolvedJs2WasmEnabled || js2wasmAvailable === false) {
      return { ok: false, enabled: false, fallback: true, opsCount: 0, applied: 0 };
    }
    const targetSession = activeSession;
    const snap = await getSnapshot();
    if (destroyed || activeSession !== targetSession) {
      return { ok: false, enabled: Boolean(snap && snap.enabled), fallback: true, opsCount: 0, applied: 0 };
    }
    if (!snap || snap.fallback || !snap.ok || typeof snap.patch_hex !== "string" || !snap.patch_hex.trim()) {
      return {
        ok: false,
        enabled: Boolean(snap && snap.enabled),
        fallback: true,
        opsCount: 0,
        applied: 0,
        snapshot: snap,
      };
    }
    const ops = decodeVdomPatchHex(snap.patch_hex);
    if (ops.length === 0) {
      return { ok: true, enabled: true, fallback: true, opsCount: 0, applied: 0, snapshot: snap };
    }
    const result = applyVdomPatchOps(targetSession.vdomContainer, ops, targetSession.vdomNodeMap);
    targetSession.lastVdomPatch = {
      opsCount: ops.length,
      applied: result.applied,
      patchBytes: Math.floor(snap.patch_hex.length / 2),
    };
    return {
      ok: true,
      enabled: true,
      fallback: false,
      opsCount: ops.length,
      applied: result.applied,
      snapshot: snap,
    };
  }

  function syncJs2WasmOnMount(convId, script, enabled) {
    if (!enabled || !convId || js2wasmAvailable === false) return;
    const switchAndRender = () =>
      switchJs2WasmChat(convId, script).then((res) => {
        if (destroyed || !res || !res.ok || res.fallback) return res;
        if (!activeSession || activeSession.conversationId !== convId) return res;
        return renderJs2WasmSnapshot();
      });
    if (js2wasmAvailable === true) {
      void switchAndRender().catch(() => {});
      return;
    }
    if (!js2wasmStatusPromise) {
      js2wasmStatusPromise = getJs2WasmStatus()
        .catch(() => makeJs2WasmFallback(0))
        .finally(() => {
          js2wasmStatusPromise = null;
        });
    }
    void js2wasmStatusPromise
      .then((st) => {
        if (destroyed || !st || !st.enabled) return;
        if (!activeSession || activeSession.conversationId !== convId) return;
        return switchAndRender();
      })
      .catch(() => {});
  }

  function invokeHook(fn, detail) {
    if (typeof fn !== "function") return;
    try {
      fn(detail);
    } catch {
      // Keep host lifecycle transitions deterministic if a hook throws.
    }
  }

  function emitLifecycle(phase, detail) {
    for (const listener of lifecycleListeners) {
      invokeHook(listener, { phase, ...detail });
    }
  }

  function readMemoryBytes(opts) {
    if (opts && typeof opts.getMemoryBytes === "function") {
      try {
        const reported = Number(opts.getMemoryBytes());
        return Number.isFinite(reported) && reported >= 0 ? reported : 0;
      } catch {
        return 0;
      }
    }
    if (
      typeof performance !== "undefined" &&
      performance &&
      performance.memory &&
      typeof performance.memory.usedJSHeapSize === "number"
    ) {
      return performance.memory.usedJSHeapSize;
    }
    return 0;
  }

  function unmount(reason = "unmount") {
    if (!activeSession) return false;
    const sess = activeSession;
    const detail = {
      conversationId: sess.conversationId,
      reason: String(reason || "unmount"),
      mountedAtMs: sess.mountedAtMs,
    };

    invokeHook(sess.options.onBeforeUnmount, detail);
    emitLifecycle("beforeUnmount", detail);

    activeSession = null;

    if (sess.vdomNodeMap) {
      sess.vdomNodeMap.clear();
    }

    try {
      sess.shim.teardown();
    } catch {
      // Continue frame release even if teardown threw.
    }

    try {
      sess.iframe.src = "about:blank";
    } catch {
      // Ignore navigation error on detached frame.
    }

    if (sess.iframe.parentNode) {
      sess.iframe.parentNode.removeChild(sess.iframe);
    }

    invokeHook(sess.options.onUnmount, detail);
    emitLifecycle("unmount", detail);
    return true;
  }

  function checkBudget() {
    if (!activeSession) {
      return { ok: true, evicted: false, memoryBytes: 0, maxMemoryBytes: 0 };
    }
    const opts = activeSession.options;
    const maxBytes = Number(opts.maxMemoryBytes || DEFAULT_CONFIG.maxMemoryBytes);
    const usedBytes = readMemoryBytes(opts);
    if (maxBytes > 0 && usedBytes > maxBytes) {
      const detail = {
        conversationId: activeSession.conversationId,
        memoryBytes: usedBytes,
        maxMemoryBytes: maxBytes,
      };
      invokeHook(opts.onBudgetExceeded, detail);
      emitLifecycle("budgetExceeded", detail);
      unmount("budget-exceeded");
      return { ok: false, evicted: true, memoryBytes: usedBytes, maxMemoryBytes: maxBytes };
    }
    return { ok: true, evicted: false, memoryBytes: usedBytes, maxMemoryBytes: maxBytes };
  }

  function mount(conversationId, overrideOptions = {}) {
    if (destroyed) {
      throw new Error("Cannot mount on a destroyed upstream chat host");
    }
    unmount("remount");

    const opts = {
      ...DEFAULT_CONFIG,
      ...baseOptions,
      ...overrideOptions,
      conversationId: String(conversationId || ""),
    };

    const mountDetail = { conversationId: opts.conversationId };
    invokeHook(opts.onBeforeMount, mountDetail);
    emitLifecycle("beforeMount", mountDetail);

    const iframe = document.createElement("iframe");
    iframe.setAttribute("title", "Antigravity");
    iframe.setAttribute("data-csg-upstream-conversation", opts.conversationId);
    iframe.setAttribute("referrerpolicy", "no-referrer");
    containerEl.appendChild(iframe);

    const frameWin = iframe.contentWindow;
    const frameDoc = iframe.contentDocument;
    if (!frameWin || !frameDoc) {
      containerEl.removeChild(iframe);
      throw new Error("Failed to initialize isolated conversation iframe realm");
    }

    populateFrameDocument(frameDoc, opts);
    const shim = installFrameLifecycleAndRpcShim(frameWin, opts);

    if (opts.conversationId) {
      try {
        const targetPath = `/c/${encodeURIComponent(opts.conversationId)}?hostTheme=${encodeURIComponent(resolveHostTheme(opts.hostTheme))}`;
        frameWin.history.replaceState(null, "", targetPath);
      } catch {
        // Ignore history restriction on opaque origins.
      }
    }

    appendUpstreamScripts(frameDoc, opts);

    const vdomContainer = frameDoc.createElement("div");
    vdomContainer.setAttribute("data-csg-vdom-root", "1");
    frameDoc.body.appendChild(vdomContainer);

    activeSession = {
      conversationId: opts.conversationId,
      iframe,
      shim,
      vdomContainer,
      vdomNodeMap: new Map(),
      lastVdomPatch: null,
      mountedAtMs: Date.now(),
      options: opts,
    };

    const state = getState();
    invokeHook(opts.onMount, state);
    emitLifecycle("mount", state);

    syncJs2WasmOnMount(
      opts.conversationId,
      opts.js2wasmScript,
      Boolean(opts.js2wasmEnabled)
    );

    return state;
  }

  function switchConversation(nextConversationId, overrideOptions = {}) {
    return mount(nextConversationId, overrideOptions);
  }

  function onLifecycle(listener) {
    if (typeof listener !== "function") return () => {};
    lifecycleListeners.add(listener);
    return () => {
      lifecycleListeners.delete(listener);
    };
  }

  function destroy() {
    if (destroyed) return false;
    unmount("destroy");
    destroyed = true;
    lifecycleListeners.clear();
    if (resolvedJs2WasmEnabled && js2wasmAvailable !== false) {
      void evictJs2WasmIdle({ keepalive: true }).catch(() => {});
    }
    return true;
  }

  function getState() {
    if (!activeSession) {
      return {
        mounted: false,
        destroyed,
        conversationId: "",
        mountedAtMs: 0,
        memoryBytes: 0,
        resources: null,
      };
    }
    return {
      mounted: true,
      destroyed,
      conversationId: activeSession.conversationId,
      mountedAtMs: activeSession.mountedAtMs,
      memoryBytes: readMemoryBytes(activeSession.options),
      resources: activeSession.shim.getStats(),
    };
  }

  return Object.freeze({
    mount,
    switchConversation,
    unmount,
    checkBudget,
    onLifecycle,
    destroy,
    getState,
    getJs2WasmStatus,
    switchJs2WasmChat,
    dispatchJs2WasmEvent,
    evictJs2WasmIdle,
    getSnapshot,
    renderJs2WasmSnapshot,
    mountUpstreamChatSurface,
  });
}

export function mountUpstreamChatSurface(containerEl, opts = {}) {
  if (!containerEl || typeof window === "undefined") return null;
  const client = window.CSGJs2WasmClient;
  if (!client || typeof client.mountVdomSurface !== "function") return null;
  return client.mountVdomSurface(containerEl, opts);
}

function bootFromLocation() {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  const hostRoot = document.getElementById("csg-upstream-host-root");
  if (!hostRoot) return;

  const params = new URLSearchParams(window.location.search);
  const initialOptions = {
    rpcBase: params.get("rpcBase") || DEFAULT_CONFIG.rpcBase,
    js2wasmBase: params.get("js2wasmBase") || DEFAULT_CONFIG.js2wasmBase,
    js2wasmEnabled: params.get("js2wasm") !== "0",
    bundleUrl: params.get("bundleUrl") || DEFAULT_CONFIG.bundleUrl,
    prismUrl: params.get("prismUrl") || DEFAULT_CONFIG.prismUrl,
    hostTheme: params.get("hostTheme") || undefined,
    csrfToken: params.get("csrfToken") || "",
  };

  const host = createUpstreamChatHost(hostRoot, initialOptions);
  window.CSGUpstreamChatHost = host;

  const onTeardown = () => {
    host.destroy();
    window.removeEventListener("pagehide", onTeardown);
    window.removeEventListener("beforeunload", onTeardown);
  };
  window.addEventListener("pagehide", onTeardown);
  window.addEventListener("beforeunload", onTeardown);

  const initialConv = params.get("c") || params.get("conversation") || "";
  if (params.get("automount") !== "0") {
    host.mount(initialConv);
  }
}

bootFromLocation();
