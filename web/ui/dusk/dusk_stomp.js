/*
 * STOMP browser proxy and Wisp relay transport for Darkmatter / CantSeeGravity.
 * Ported from vibeOS src/dom/stompFetch.ts, src/desktop/stomp.ts, and src/dom/relayEndpoints.ts.
 *
 * Security invariants:
 *   - Blocks dangerous navigation schemes (javascript:, data:, vbscript:, file:)
 *     even when obfuscated with leading/embedded ASCII control chars or whitespace.
 *   - Applies AbortSignal strictly to transport acquisition, headers, and streamed body.
 *   - Loads real STOMP assets from /stomp/ with clean offline fallback when assets
 *     or relay are unreachable (never rejects unhandled).
 */

export const STOMP_DEFAULT_DIRECTORY = "/stomp/";

export const STOMP_REQUIRED_ASSETS = Object.freeze([
  "controller.mjs",
  "holywisp.mjs",
  "serviceWorker.js",
  "rewriteWorker.js",
  "siteFrame.js",
]);

export const RELAY_ENDPOINTS = Object.freeze([
  "wss://vibeos.fracit.al/wisp/",
  "wss://wisp.baby/",
  "wss://holywisp.fracit.al/",
]);
export const PRIMARY_RELAY = RELAY_ENDPOINTS[0];
export const RELAY_PROBE_TIMEOUT_MS = 1500;
export const RELAY_OVERRIDE_KEY = "csg.relay.override";

const BLOCKED_SCHEMES = new Set([
  "javascript:",
  "data:",
  "vbscript:",
  "file:",
  "filesystem:",
  "about:",
]);

const ALLOWED_SCHEMES = new Set(["https:", "http:"]);

const relayListeners = new Set();
let selectedRelay = PRIMARY_RELAY;
let relayProbing = null;

/*
 * Remove ASCII whitespace and control characters before checking for a scheme
 * prefix so inputs like " java\tscript:alert(1)" cannot bypass URL validation.
 */
function stripSchemeObfuscation(raw) {
  let out = "";
  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i);
    if (code <= 0x20 || code === 0x7f) continue;
    out += raw[i];
  }
  return out;
}

export function hasAsciiControlChars(raw) {
  if (typeof raw !== "string") return true;
  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i);
    if (code < 0x20 || code === 0x7f) return true;
  }
  return false;
}

export function isProtocolRelative(raw) {
  if (typeof raw !== "string") return false;
  return (
    raw.startsWith("//") ||
    raw.startsWith("/\\") ||
    raw.startsWith("\\/") ||
    raw.startsWith("\\\\")
  );
}

export function isLoopbackHostname(hostname) {
  if (typeof hostname !== "string") return false;
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  return host === "localhost" || host === "127.0.0.1" || host === "::1";
}

export function isBlockedScheme(rawUrl) {
  if (typeof rawUrl !== "string") return true;
  const cleaned = stripSchemeObfuscation(rawUrl).toLowerCase();
  for (const scheme of BLOCKED_SCHEMES) {
    if (cleaned.startsWith(scheme)) return true;
  }
  return false;
}

export function validateNavigationUrl(rawUrl, opts = {}) {
  if (typeof rawUrl !== "string") {
    return { ok: false, blocked: true, error: "URL must be a string", url: "", protocol: "" };
  }
  if (hasAsciiControlChars(rawUrl)) {
    return {
      ok: false,
      blocked: true,
      error: "Blocked URL: contains control characters",
      url: "",
      protocol: "",
    };
  }
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { ok: false, blocked: true, error: "URL must not be empty", url: "", protocol: "" };
  }
  if (isProtocolRelative(trimmed)) {
    return {
      ok: false,
      blocked: true,
      error: "Blocked protocol-relative URL",
      url: "",
      protocol: "",
    };
  }
  const compact = stripSchemeObfuscation(trimmed).toLowerCase();
  for (const scheme of BLOCKED_SCHEMES) {
    if (compact.startsWith(scheme)) {
      return {
        ok: false,
        blocked: true,
        error: "Blocked navigation scheme: " + scheme,
        url: "",
        protocol: scheme,
      };
    }
  }
  if (opts.allowBlob && compact.startsWith("blob:")) {
    return { ok: true, blocked: false, url: trimmed, protocol: "blob:" };
  }
  if (compact.startsWith("blob:")) {
    return {
      ok: false,
      blocked: true,
      error: "Blocked navigation scheme: blob:",
      url: "",
      protocol: "blob:",
    };
  }
  let candidate = trimmed;
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(candidate)) {
    if (opts.allowRelative && (candidate.startsWith("/") || candidate.startsWith("./"))) {
      const base = opts.baseUrl || (typeof location !== "undefined" ? location.origin : "http://localhost");
      try {
        candidate = new URL(candidate, base).href;
      } catch {
        return { ok: false, blocked: true, error: "Invalid URL", url: "", protocol: "" };
      }
    } else if (/^localhost(?::\d+)?(?:\/|$)/i.test(candidate) || /^127\.0\.0\.1(?::\d+)?(?:\/|$)/.test(candidate)) {
      candidate = "http://" + candidate;
    } else {
      candidate = "https://" + candidate;
    }
  }
  let parsed;
  try {
    parsed = new URL(candidate);
  } catch {
    return { ok: false, blocked: true, error: "Invalid URL", url: "", protocol: "" };
  }
  const protocol = parsed.protocol.toLowerCase();
  if (BLOCKED_SCHEMES.has(protocol) || !ALLOWED_SCHEMES.has(protocol)) {
    return {
      ok: false,
      blocked: true,
      error: "Disallowed URL protocol: " + protocol,
      url: "",
      protocol,
    };
  }
  if (opts.requireHttps && protocol !== "https:") {
    return {
      ok: false,
      blocked: true,
      error: "HTTPS required for navigation",
      url: "",
      protocol,
    };
  }
  return { ok: true, blocked: false, url: parsed.href, protocol };
}

export function assertSafeNavigationUrl(rawUrl, opts = {}) {
  const result = validateNavigationUrl(rawUrl, opts);
  if (!result.ok) {
    const err = new Error(result.error || "Blocked navigation URL");
    err.code = "EURLBLOCKED";
    err.blocked = true;
    throw err;
  }
  return result.url;
}

export function isKnownRelay(url) {
  return url != null && RELAY_ENDPOINTS.includes(url);
}

function validateRelayUrl(raw) {
  if (typeof raw !== "string") return null;
  if (hasAsciiControlChars(raw)) return null;
  const trimmed = raw.trim();
  if (!trimmed || /\s/.test(trimmed)) return null;
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  const protocol = parsed.protocol.toLowerCase();
  if (protocol !== "wss:" && protocol !== "ws:") return null;
  // Require TLS for any non-loopback relay override.
  if (protocol === "ws:" && !isLoopbackHostname(parsed.hostname)) return null;
  return parsed.href;
}

export function getRelayOverride() {
  try {
    const store = globalThis.localStorage;
    const value = validateRelayUrl(store?.getItem(RELAY_OVERRIDE_KEY));
    if (value) return value;
  } catch {
    // Private browsing or sandboxed iframes can throw on localStorage.
  }
  return validateRelayUrl(globalThis.__CSG_DEV_RELAY__);
}

export function supportsWebTransport() {
  try {
    return typeof globalThis.WebTransport === "function";
  } catch {
    return false;
  }
}

export function getRelayUrl() {
  return getRelayOverride() ?? selectedRelay;
}

export function onRelayChange(listener) {
  relayListeners.add(listener);
  return () => relayListeners.delete(listener);
}

function selectRelay(url) {
  if (url === selectedRelay) return;
  selectedRelay = url;
  for (const listener of relayListeners) {
    try {
      listener(url);
    } catch {
      // Isolate listener errors.
    }
  }
}

export function probeRelay(url, timeoutMs = RELAY_PROBE_TIMEOUT_MS) {
  return new Promise((resolve) => {
    if (typeof globalThis.WebSocket !== "function") {
      resolve(false);
      return;
    }
    let ws;
    try {
      ws = new globalThis.WebSocket(url);
    } catch {
      resolve(false);
      return;
    }
    let done = false;
    const timer = setTimeout(() => finish(false), timeoutMs);
    const finish = (ok) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      ws.onopen = null;
      ws.onerror = null;
      ws.onclose = null;
      try {
        ws.close();
      } catch {
        // Ignore close errors on unopened sockets.
      }
      resolve(ok);
    };
    ws.onopen = () => finish(true);
    ws.onerror = () => finish(false);
    ws.onclose = () => finish(false);
  });
}

export function resolveRelayUrl(timeoutMs = RELAY_PROBE_TIMEOUT_MS) {
  const override = getRelayOverride();
  if (override) return Promise.resolve(override);
  if (relayProbing) return relayProbing;
  relayProbing = (async () => {
    const results = await Promise.all(
      RELAY_ENDPOINTS.map((url) => probeRelay(url, timeoutMs)),
    );
    const winner = RELAY_ENDPOINTS.find((_, i) => results[i]);
    if (winner) selectRelay(winner);
    return getRelayUrl();
  })().finally(() => {
    relayProbing = null;
  });
  return relayProbing;
}

const makeAbortError = (signal) => {
  if (signal?.reason !== undefined) return signal.reason;
  if (typeof DOMException === "function") return new DOMException("Aborted", "AbortError");
  const err = new Error("Aborted");
  err.name = "AbortError";
  return err;
};

/*
 * Return WORK, or reject with signal.reason once SIGNAL aborts; any late value
 * arriving after abort is handed to DROP so streams never leak.
 */
const whileOpen = (work, signal, drop) => {
  if (!signal) return work;
  if (signal.aborted) {
    work.then((value) => drop?.(value), () => {});
    return Promise.reject(makeAbortError(signal));
  }
  return new Promise((resolve, reject) => {
    const abort = () => reject(makeAbortError(signal));
    signal.addEventListener("abort", abort, { once: true });
    work.then(
      (value) => {
        signal.removeEventListener("abort", abort);
        if (signal.aborted) drop?.(value);
        else resolve(value);
      },
      (error) => {
        signal.removeEventListener("abort", abort);
        reject(error);
      },
    );
  });
};

const discard = (body, reason) => {
  if (body && typeof body.cancel === "function") {
    void body.cancel(reason).catch(() => {});
  }
};

const abortableStream = (source, signal) => {
  const reader = source.getReader();
  let sink = null;
  let open = true;
  const finish = () => {
    open = false;
    signal.removeEventListener("abort", abort);
  };
  const abort = () => {
    if (!open) return;
    finish();
    sink?.error(makeAbortError(signal));
    void reader.cancel(makeAbortError(signal)).catch(() => {});
  };
  return new ReadableStream({
    start(controller) {
      sink = controller;
      signal.addEventListener("abort", abort, { once: true });
    },
    async pull(controller) {
      let part;
      try {
        part = await reader.read();
      } catch (error) {
        if (open) {
          finish();
          controller.error(error);
        }
        return;
      }
      if (!open) return;
      if (part.done) {
        finish();
        controller.close();
      } else {
        controller.enqueue(part.value);
      }
    },
    cancel(reason) {
      finish();
      return reader.cancel(reason);
    },
  });
};

const pendingInit = new WeakMap();

const ensureTransportReady = (link) => {
  if (link.ready || typeof link.init !== "function") return Promise.resolve();
  let promise = pendingInit.get(link);
  if (!promise) {
    promise = Promise.resolve(link.init()).finally(() => {
      if (pendingInit.get(link) === promise) pendingInit.delete(link);
    });
    pendingInit.set(link, promise);
  }
  return promise;
};

/*
 * 1:1 port of vibeOS src/dom/stompFetch.ts transportFetch().
 */
export async function transportFetch(transport, url, init = {}) {
  const safeUrl = assertSafeNavigationUrl(url, { allowRelative: false });
  const signal = init.signal;
  if (signal?.aborted) throw makeAbortError(signal);
  const link = await whileOpen(Promise.resolve().then(transport), signal);
  if (!link || typeof link.request !== "function") {
    throw new TypeError("stompFetch: transport does not implement request()");
  }
  if (!link.ready && typeof link.init === "function") {
    await whileOpen(ensureTransportReady(link), signal);
  }
  const method = (init.method ?? "GET").toUpperCase();
  const headers =
    init.headers instanceof Headers
      ? [...init.headers.entries()]
      : Array.isArray(init.headers)
        ? init.headers
        : Object.entries(init.headers ?? {});
  const answer = await whileOpen(
    link.request(new URL(safeUrl), method, init.body ?? null, headers, undefined),
    signal,
    (late) => discard(late?.body, signal?.reason),
  );
  if (signal?.aborted) {
    discard(answer?.body, signal.reason);
    throw makeAbortError(signal);
  }
  if (!answer || answer.status < 200 || answer.status > 599) {
    discard(answer?.body);
    throw new TypeError(
      "stompFetch: " + safeUrl + " answered " + String(answer?.status) + ", which fetch() never returns",
    );
  }
  const nullBody = answer.status === 204 || answer.status === 205 || answer.status === 304;
  if (nullBody) discard(answer.body);
  const body =
    nullBody || !answer.body
      ? null
      : signal
        ? abortableStream(answer.body, signal)
        : answer.body;
  return new Response(body, {
    status: answer.status,
    statusText: answer.statusText || "",
    headers: answer.headers || {},
  });
}

function normalizeDirectory(dir) {
  const raw = typeof dir === "string" && dir.trim() ? dir.trim() : STOMP_DEFAULT_DIRECTORY;
  return raw.endsWith("/") ? raw : raw + "/";
}

export function createStompClient(options = {}) {
  const directory = normalizeDirectory(options.directory);
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const allowDirectFallback = options.allowDirectFallback !== false;
  const importModule = options.importModule || ((specifier) => import(specifier));
  const onOpen = typeof options.onOpen === "function" ? options.onOpen : null;

  const client = {
    directory,
    assets: STOMP_REQUIRED_ASSETS.map((name) => directory + name),
    status: "idle", // idle | loading | ready | offline | failed
    message: "",
    controller: null,
    holywisp: null,
    ready: null,
    lastAssetCheck: null,

    validateUrl: (rawUrl, urlOpts) => validateNavigationUrl(rawUrl, urlOpts),

    getAssetUrls() {
      return {
        controller: directory + "controller.mjs",
        holywisp: directory + "holywisp.mjs",
        serviceWorker: directory + "serviceWorker.js",
        rewriteWorker: directory + "rewriteWorker.js",
        siteFrame: directory + "siteFrame.js",
      };
    },

    async probeAssets(opts = {}) {
      const fn = opts.fetchImpl || fetchImpl;
      const urls = client.getAssetUrls();
      const result = { available: {}, missing: [], allPresent: false };
      if (typeof fn !== "function") {
        result.missing = Object.keys(urls);
        client.lastAssetCheck = result;
        return result;
      }
      await Promise.all(
        Object.entries(urls).map(async ([key, assetUrl]) => {
          try {
            const res = await fn(assetUrl, { method: "HEAD" });
            if (res && res.ok) {
              result.available[key] = assetUrl;
            } else {
              result.missing.push(key);
            }
          } catch {
            result.missing.push(key);
          }
        }),
      );
      result.allPresent = result.missing.length === 0;
      client.lastAssetCheck = result;
      return result;
    },

    async registerServiceWorker(opts = {}) {
      const nav = globalThis.navigator;
      const win = globalThis.window;
      const loc = globalThis.location;
      if (
        !win?.isSecureContext ||
        !nav?.serviceWorker ||
        typeof nav.serviceWorker.register !== "function" ||
        !loc ||
        !/^https?:$/.test(loc.protocol)
      ) {
        return null;
      }
      const swUrl = opts.serviceWorkerUrl || directory + "serviceWorker.js";
      try {
        return await nav.serviceWorker.register(swUrl, { scope: directory });
      } catch {
        return null;
      }
    },

    load(opts = {}) {
      if (client.ready !== null) return client.ready;
      client.status = "loading";
      client.message = "Starting the web proxy...";

      client.ready = (async () => {
        const assetCheck = await client.probeAssets(opts);
        const urls = client.getAssetUrls();
        if (!assetCheck.available.controller && !opts.controllerClass) {
          client.status = "offline";
          client.message =
            "STOMP assets unavailable at " + directory + "; using graceful offline fallback.";
          return null;
        }
        let ControllerClass = opts.controllerClass || globalThis.StompController || null;
        if (!ControllerClass && assetCheck.available.controller) {
          try {
            const mod = await importModule(urls.controller);
            ControllerClass = mod.StompController || mod.default || null;
          } catch {
            ControllerClass = null;
          }
        }
        if (assetCheck.available.holywisp) {
          try {
            client.holywisp = await importModule(urls.holywisp);
          } catch {
            client.holywisp = null;
          }
        }
        if (typeof ControllerClass !== "function") {
          client.status = "offline";
          client.message = "STOMP controller unavailable; running in offline fallback mode.";
          return null;
        }
        const registration = opts.registration || (await client.registerServiceWorker(opts));
        if (!registration && !opts.allowWithoutServiceWorker) {
          client.status = "offline";
          client.message = "Service worker unavailable; using offline fallback.";
          return null;
        }
        const relayUrl = opts.relayUrl || (await resolveRelayUrl());
        client.controller = new ControllerClass({
          serviceworker: registration,
          transport: {
            module: urls.holywisp,
            options: [{ wisp: relayUrl }],
          },
          directory,
          codec: opts.codec || "xor",
          onOpen: (targetUrl) => {
            const check = validateNavigationUrl(targetUrl);
            if (check.ok && onOpen) onOpen(check.url);
          },
        });
        if (typeof client.controller.wait === "function") {
          await client.controller.wait();
        }
        client.status = "ready";
        client.message = "";
        return client.controller;
      })().catch((error) => {
        client.status = "offline";
        client.message = "Web proxy unavailable: " + (error?.message || String(error));
        client.ready = null;
        return null;
      });

      return client.ready;
    },

    async fetch(url, init = {}) {
      const safeUrl = assertSafeNavigationUrl(url, { allowRelative: false });
      const activeTransport = client.controller?.transport;
      if (activeTransport && typeof activeTransport.request === "function") {
        return transportFetch(() => Promise.resolve(activeTransport), safeUrl, init);
      }
      if (!allowDirectFallback || typeof fetchImpl !== "function") {
        return new Response(
          JSON.stringify({
            ok: false,
            offline: true,
            error: "STOMP relay unreachable and direct fallback unavailable",
            url: safeUrl,
          }),
          {
            status: 503,
            statusText: "Service Unavailable",
            headers: { "content-type": "application/json" },
          },
        );
      }
      try {
        return await fetchImpl(safeUrl, init);
      } catch (error) {
        return new Response(
          JSON.stringify({
            ok: false,
            offline: true,
            error: error?.message || "Network unavailable",
            url: safeUrl,
          }),
          {
            status: 503,
            statusText: "Service Unavailable",
            headers: { "content-type": "application/json" },
          },
        );
      }
    },

    createSiteFrameConfig(url, opts = {}) {
      const safeUrl = assertSafeNavigationUrl(url, { allowRelative: false });
      const urls = client.getAssetUrls();
      return Object.freeze({
        url: safeUrl,
        directory,
        siteFrameScript: urls.siteFrame,
        rewriteWorkerScript: urls.rewriteWorker,
        serviceWorkerScript: urls.serviceWorker,
        codec: opts.codec || "xor",
        sandbox: "allow-scripts allow-forms allow-popups",
        referrerPolicy: "no-referrer",
        offline: client.status !== "ready",
      });
    },

    reset() {
      client.status = "idle";
      client.message = "";
      client.controller = null;
      client.holywisp = null;
      client.ready = null;
      client.lastAssetCheck = null;
    },
  };

  return client;
}

export const stomp = createStompClient();
