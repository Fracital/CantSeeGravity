/*
 * Puter.js v2 browser provider for CantSeeGravity / Darkmatter.
 * Enables zero-key, client-side Puter sign-in, model listing, LLM chat,
 * streaming chat, and optional KV helpers directly in the browser.
 *
 * Dual-mode: safe to import in both browsers and Node ESM unit tests.
 * Exposes named ESM exports, default export, and window.CSGPuterProvider.
 */

export const PUTER_SDK_URL = "https://js.puter.com/v2/";
export const PUTER_STORAGE_KEY = "csg.puter.account.v1";
export const PUTER_ACCOUNTS_EVENT = "csg:accounts-changed";

const DEFAULT_SDK_TIMEOUT_MS = 10000;

export const PUTER_DEFAULT_MODELS = Object.freeze([
  Object.freeze({
    id: "gpt-5-nano",
    name: "GPT-5 Nano",
    provider: "puter",
    family: "openai",
    free: true,
  }),
  Object.freeze({
    id: "gpt-4o",
    name: "GPT-4o",
    provider: "puter",
    family: "openai",
    free: true,
  }),
  Object.freeze({
    id: "gpt-4o-mini",
    name: "GPT-4o Mini",
    provider: "puter",
    family: "openai",
    free: true,
  }),
  Object.freeze({
    id: "claude-sonnet-4-5",
    name: "Claude Sonnet 4.5",
    provider: "puter",
    family: "anthropic",
    free: true,
  }),
  Object.freeze({
    id: "gemini-2.5-flash",
    name: "Gemini 2.5 Flash",
    provider: "puter",
    family: "google",
    free: true,
  }),
  Object.freeze({
    id: "deepseek-chat",
    name: "DeepSeek Chat",
    provider: "puter",
    family: "deepseek",
    free: true,
  }),
  Object.freeze({
    id: "o3-mini",
    name: "o3-mini",
    provider: "puter",
    family: "openai",
    free: true,
  }),
]);

const DEFAULT_MODEL_ID = PUTER_DEFAULT_MODELS[0].id;

let _sdkPromise = null;
let _injectedSdk = null;
let _lastError = null;

function makeError(code, message, offline = false) {
  const err = {
    code: String(code || "unknown_error"),
    message: String(message || "Unknown Puter provider error"),
  };
  if (offline) err.offline = true;
  return err;
}

function normalizeError(err, fallbackCode = "puter_error", offline = false) {
  if (!err) return makeError(fallbackCode, "Unknown error", offline);
  if (typeof err === "string") return makeError(fallbackCode, err, offline);
  const code = err.code || err.name || fallbackCode;
  const msg = err.message || err.error?.message || String(err);
  const isOffline =
    offline ||
    /offline|network|failed to fetch|load failed|timeout|enotfound|econnrefused/i.test(msg);
  return makeError(code, msg, isOffline);
}

function getStorage() {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      return window.localStorage;
    }
    if (typeof globalThis !== "undefined" && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function readCachedAccount() {
  const storage = getStorage();
  if (!storage || typeof storage.getItem !== "function") return null;
  try {
    const raw = storage.getItem(PUTER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return normalizeAccount(parsed);
  } catch {
    return null;
  }
}

function writeCachedAccount(account) {
  const storage = getStorage();
  if (!storage || typeof storage.setItem !== "function") return false;
  try {
    storage.setItem(PUTER_STORAGE_KEY, JSON.stringify(account));
    return true;
  } catch {
    return false;
  }
}

function clearCachedAccount() {
  const storage = getStorage();
  if (!storage || typeof storage.removeItem !== "function") return false;
  try {
    storage.removeItem(PUTER_STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}

function dispatchAccountsChanged(action, account) {
  const detail = {
    provider: "puter",
    action: String(action || "update"),
    account: account || null,
  };
  const win = typeof window !== "undefined" ? window : null;
  const target =
    win && typeof win.dispatchEvent === "function"
      ? win
      : typeof globalThis !== "undefined" && typeof globalThis.dispatchEvent === "function"
        ? globalThis
        : null;
  if (!target) return false;
  const EventCtor =
    (win && typeof win.CustomEvent === "function" && win.CustomEvent) ||
    (typeof CustomEvent === "function" ? CustomEvent : null);
  try {
    if (EventCtor) {
      target.dispatchEvent(new EventCtor(PUTER_ACCOUNTS_EVENT, { detail }));
    } else {
      target.dispatchEvent({ type: PUTER_ACCOUNTS_EVENT, detail });
    }
    return true;
  } catch {
    return false;
  }
}

function isValidSdk(candidate) {
  return Boolean(
    candidate &&
      typeof candidate === "object" &&
      (candidate.auth || candidate.ai || candidate.kv),
  );
}

function getGlobalPuter() {
  try {
    if (typeof window !== "undefined" && isValidSdk(window.puter)) {
      try { window.puter.quiet = true; } catch (_) {}
      return window.puter;
    }
    if (typeof globalThis !== "undefined" && isValidSdk(globalThis.puter)) {
      try { globalThis.puter.quiet = true; } catch (_) {}
      return globalThis.puter;
    }
  } catch {
    return null;
  }
  return null;
}

function resolveCurrentSdk(opts) {
  if (opts && opts.sdk !== undefined) {
    return isValidSdk(opts.sdk) ? opts.sdk : null;
  }
  return getGlobalPuter() || _injectedSdk || null;
}

function isAllowedSdkUrl(rawUrl) {
  if (typeof rawUrl !== "string") return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return (
      parsed.protocol === "https:" &&
      parsed.origin === "https://js.puter.com" &&
      parsed.username === "" &&
      parsed.password === "" &&
      (parsed.port === "" || parsed.port === "443")
    );
  } catch {
    return false;
  }
}

function sanitizeAvatarUrl(rawUrl) {
  if (typeof rawUrl !== "string") return "";
  const clean = rawUrl.replace(/[\u0000-\u001f\u007f]+/g, "").trim();
  if (!clean) return "";
  if (clean.startsWith("//") || clean.startsWith("/\\")) return "";
  if (clean.startsWith("/")) return clean;
  if (/^data:image\/(?:png|jpeg|webp|gif)(?:;charset=[a-z0-9_-]+)?;base64,[A-Za-z0-9+/=\s]*$/i.test(clean)) {
    return clean;
  }
  try {
    const parsed = new URL(clean);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return clean;
    }
  } catch {
    return "";
  }
  return "";
}

function normalizeAccount(raw) {
  if (!raw || typeof raw !== "object") return null;
  if (raw.signedIn === false) return null;
  const email = typeof raw.email === "string" ? raw.email.trim() : "";
  const rawName =
    (typeof raw.username === "string" && raw.username.trim()) ||
    (typeof raw.user_name === "string" && raw.user_name.trim()) ||
    (typeof raw.name === "string" && raw.name.trim()) ||
    "";
  const id = typeof raw.uuid === "string" ? raw.uuid : typeof raw.id === "string" ? raw.id : "";
  if (!rawName && !email && !id) return null;
  const username = rawName || (email ? email.split("@")[0] : id);
  const rawAvatarUrl =
    (typeof raw.avatarUrl === "string" && raw.avatarUrl) ||
    (typeof raw.avatar_url === "string" && raw.avatar_url) ||
    (typeof raw.avatar === "string" && raw.avatar) ||
    (typeof raw.picture === "string" && raw.picture) ||
    "";
  const avatarUrl = sanitizeAvatarUrl(rawAvatarUrl);
  return {
    provider: "puter",
    username,
    email,
    avatarUrl,
    signedIn: true,
    plan: "Puter",
  };
}

function inferModelFamily(modelId) {
  const id = String(modelId || "").toLowerCase();
  if (/^(gpt|o1|o3|o4|chatgpt|openai)/.test(id)) return "openai";
  if (/^(claude|anthropic)/.test(id)) return "anthropic";
  if (/^(gemini|gemma|google)/.test(id)) return "google";
  if (/^deepseek/.test(id)) return "deepseek";
  if (/^(llama|meta)/.test(id)) return "meta";
  if (/^(mistral|mixtral|codestral)/.test(id)) return "mistral";
  if (/^(qwen|qwq)/.test(id)) return "qwen";
  if (/^grok/.test(id)) return "xai";
  return "puter";
}

function formatModelName(modelId) {
  return String(modelId || "")
    .split("/")
    .pop()
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => {
      if (/^(gpt|ai|xl|oss)$/i.test(part)) return part.toUpperCase();
      return part.charAt(0).toUpperCase() + part.slice(1);
    })
    .join(" ");
}

function normalizeModel(entry, fallback) {
  if (typeof entry === "string") {
    const id = entry.trim();
    if (!id) return null;
    if (fallback) return { ...fallback };
    return {
      id,
      name: formatModelName(id),
      provider: "puter",
      family: inferModelFamily(id),
      free: true,
    };
  }
  if (!entry || typeof entry !== "object") return null;
  const rawId = entry.id || entry.model || entry.slug || "";
  const id = typeof rawId === "string" ? rawId.trim() : "";
  if (!id) return null;
  const name =
    (typeof entry.name === "string" && entry.name.trim()) ||
    (typeof entry.displayName === "string" && entry.displayName.trim()) ||
    (typeof entry.label === "string" && entry.label.trim()) ||
    (fallback ? fallback.name : formatModelName(id));
  const rawFamily =
    (typeof entry.family === "string" && entry.family.trim()) ||
    (typeof entry.owned_by === "string" && entry.owned_by.trim()) ||
    (typeof entry.vendor === "string" && entry.vendor.trim()) ||
    "";
  const family = (rawFamily || (fallback ? fallback.family : inferModelFamily(id))).toLowerCase();
  return {
    id,
    name,
    provider: "puter",
    family,
    free: true,
  };
}

function normalizeMessages(messages, system) {
  const out = [];
  if (typeof system === "string" && system.trim()) {
    out.push({ role: "system", content: system.trim() });
  }
  if (typeof messages === "string") {
    if (!messages.trim()) return null;
    out.push({ role: "user", content: messages });
    return out;
  }
  if (!Array.isArray(messages) || messages.length === 0) return null;
  for (let i = 0; i < messages.length; i++) {
    const item = messages[i];
    if (typeof item === "string") {
      out.push({ role: "user", content: item });
      continue;
    }
    if (!item || typeof item !== "object") continue;
    const role = typeof item.role === "string" && item.role.trim() ? item.role.trim() : "user";
    const content = item.content !== undefined ? item.content : item.text;
    if (content === undefined || content === null) continue;
    if (i === 0 && role === "system" && out.length === 1 && out[0].role === "system") {
      out[0] = { role: "system", content };
      continue;
    }
    out.push({ role, content });
  }
  if (out.length === 0) return null;
  if (out.length === 1 && out[0].role === "system" && system) return null;
  return out;
}

function extractContentText(content) {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    let out = "";
    for (const block of content) {
      if (typeof block === "string") out += block;
      else if (block && typeof block.text === "string") out += block.text;
    }
    return out;
  }
  return "";
}

function extractTextFromResponse(resp) {
  if (resp === null || resp === undefined) return "";
  if (typeof resp === "string") return resp;
  if (typeof resp !== "object") return "";
  if (typeof resp.text === "string") return resp.text;
  if (typeof resp.delta === "string") return resp.delta;
  if (resp.delta && typeof resp.delta.text === "string") return resp.delta.text;
  if (resp.delta && typeof resp.delta.content === "string") return resp.delta.content;
  if (resp.message) {
    const fromMsg = extractContentText(resp.message.content);
    if (fromMsg) return fromMsg;
    if (typeof resp.message.text === "string") return resp.message.text;
  }
  if (Array.isArray(resp.choices) && resp.choices.length > 0) {
    const choice = resp.choices[0];
    if (choice && choice.delta && typeof choice.delta.content === "string") {
      return choice.delta.content;
    }
    if (choice && choice.message) {
      const fromChoice = extractContentText(choice.message.content);
      if (fromChoice) return fromChoice;
    }
    if (choice && typeof choice.text === "string") return choice.text;
  }
  if (Array.isArray(resp.content)) {
    return extractContentText(resp.content);
  }
  if (typeof resp.content === "string") return resp.content;
  return "";
}

function buildSdkChatOptions(opts, model, stream) {
  const sdkOpts = { model, stream: Boolean(stream) };
  if (!opts || typeof opts !== "object") return sdkOpts;
  const reserved = new Set([
    "sdk",
    "url",
    "timeoutMs",
    "force",
    "reset",
    "signal",
    "system",
    "model",
    "stream",
    "load",
    "sdkOptions",
    "authOptions",
  ]);
  for (const [key, value] of Object.entries(opts)) {
    if (!reserved.has(key) && value !== undefined) {
      sdkOpts[key] = value;
    }
  }
  if (opts.sdkOptions && typeof opts.sdkOptions === "object") {
    Object.assign(sdkOpts, opts.sdkOptions);
    sdkOpts.model = model;
    sdkOpts.stream = Boolean(stream);
  }
  return sdkOpts;
}

function raceWithAbort(promise, signal) {
  if (!signal) return promise;
  if (signal.aborted) {
    promise.catch(() => {});
    const err = makeError("aborted", "Request aborted");
    return Promise.reject(Object.assign(new Error(err.message), { code: err.code }));
  }
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      promise.catch(() => {});
      const err = makeError("aborted", "Request aborted");
      reject(Object.assign(new Error(err.message), { code: err.code }));
    };
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (val) => {
        signal.removeEventListener("abort", onAbort);
        resolve(val);
      },
      (err) => {
        signal.removeEventListener("abort", onAbort);
        reject(err);
      },
    );
  });
}

function isAbortedError(err, signal) {
  return Boolean(
    (signal && signal.aborted) ||
      (err && (err.code === "aborted" || err.name === "AbortError")),
  );
}

/**
 * Returns the most recent structured error recorded by loadSdk(), or null.
 */
export function getLastError() {
  return _lastError ? { ..._lastError } : null;
}

/**
 * Injects Puter.js v2 script on demand with an idempotent promise cache and
 * timeout guard. Returns the SDK object or null if offline / unavailable.
 */
export function loadSdk(opts = {}) {
  const options = opts && typeof opts === "object" ? opts : {};

  if (options.reset === true || options.sdk === null) {
    _injectedSdk = null;
    _sdkPromise = null;
    _lastError = null;
    if (options.sdk === null) return Promise.resolve(null);
  }

  if (options.sdk !== undefined) {
    if (isValidSdk(options.sdk)) {
      _injectedSdk = options.sdk;
      _lastError = null;
      return Promise.resolve(options.sdk);
    }
    _lastError = makeError("invalid_sdk", "Provided mock SDK object is invalid");
    return Promise.resolve(null);
  }

  const existing = getGlobalPuter() || _injectedSdk;
  if (existing && !options.force) {
    _lastError = null;
    return Promise.resolve(existing);
  }

  if (_sdkPromise && !options.force) {
    return _sdkPromise;
  }

  const doc = typeof document !== "undefined" ? document : null;
  if (!doc || typeof doc.createElement !== "function") {
    _lastError = makeError("no_dom", "DOM is unavailable for loading Puter SDK", true);
    return Promise.resolve(null);
  }

  const targetUrl = typeof options.url === "string" && options.url.trim()
    ? options.url.trim()
    : PUTER_SDK_URL;
  if (!isAllowedSdkUrl(targetUrl)) {
    _lastError = makeError("invalid_sdk_url", "Puter SDK URL must be under https://js.puter.com/");
    return Promise.resolve(null);
  }
  const timeoutMs =
    typeof options.timeoutMs === "number" && options.timeoutMs > 0
      ? options.timeoutMs
      : DEFAULT_SDK_TIMEOUT_MS;

  _sdkPromise = new Promise((resolve) => {
    let settled = false;
    let timer = null;

    const finish = (sdk, err) => {
      if (settled) return;
      settled = true;
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
      if (sdk) {
        _lastError = null;
        resolve(sdk);
      } else {
        _sdkPromise = null;
        _lastError = err || makeError("sdk_unavailable", "Puter SDK unavailable", true);
        resolve(null);
      }
    };

    timer = setTimeout(() => {
      finish(
        null,
        makeError("sdk_timeout", `Timed out loading Puter SDK after ${timeoutMs}ms`, true),
      );
    }, timeoutMs);

    const onLoad = () => {
      const loaded = getGlobalPuter();
      if (loaded) {
        try { loaded.quiet = true; } catch (_) {}
        finish(loaded, null);
      } else {
        finish(
          null,
          makeError("sdk_unavailable", "Puter script loaded but window.puter is missing", true),
        );
      }
    };

    const onError = () => {
      finish(
        null,
        makeError("sdk_load_failed", `Failed to load Puter SDK from ${targetUrl}`, true),
      );
    };

    try {
      let existingScript =
        typeof doc.querySelector === "function"
          ? doc.querySelector('script[data-csg-puter-sdk="1"]')
          : null;
      if (!existingScript && doc.scripts) {
        for (let i = 0; i < doc.scripts.length; i++) {
          const candidate = doc.scripts[i];
          if (candidate && candidate.src === targetUrl) {
            existingScript = candidate;
            break;
          }
        }
      }

      if (existingScript && !options.force) {
        if (typeof existingScript.addEventListener === "function") {
          existingScript.addEventListener("load", onLoad, { once: true });
          existingScript.addEventListener("error", onError, { once: true });
        }
        const already = getGlobalPuter();
        if (already) finish(already, null);
        return;
      }

      const parent = doc.head || doc.documentElement || doc.body;
      if (!parent || typeof parent.appendChild !== "function") {
        finish(null, makeError("no_dom_parent", "No DOM element available to mount script", true));
        return;
      }

      try {
        if (typeof window !== "undefined") {
          if (window.puter && typeof window.puter === "object") {
            window.puter.quiet = true;
          } else if (window.puter === undefined) {
            window.puter = { quiet: true };
          }
        }
      } catch (_) {}

      const script = doc.createElement("script");
      script.src = targetUrl;
      script.async = true;
      if (typeof script.setAttribute === "function") {
        script.setAttribute("data-csg-puter-sdk", "1");
      }
      if (typeof script.addEventListener === "function") {
        script.addEventListener("load", onLoad, { once: true });
        script.addEventListener("error", onError, { once: true });
      } else {
        script.onload = onLoad;
        script.onerror = onError;
      }
      parent.appendChild(script);
    } catch (err) {
      finish(null, normalizeError(err, "sdk_inject_failed", true));
    }
  });

  return _sdkPromise;
}

/**
 * Checks live puter.auth.isSignedIn(), falling back to cached localStorage account.
 */
export function isSignedIn(opts) {
  const sdk = resolveCurrentSdk(opts);
  if (sdk && sdk.auth && typeof sdk.auth.isSignedIn === "function") {
    try {
      return Boolean(sdk.auth.isSignedIn());
    } catch {
      // Fall through to cached account below.
    }
  }
  return Boolean(readCachedAccount());
}

/**
 * Returns normalized Puter account object or null.
 */
export async function getUser(opts = {}) {
  const options = opts && typeof opts === "object" ? opts : {};
  const sdk = options.load ? await loadSdk(options) : resolveCurrentSdk(options);

  if (sdk && sdk.auth && typeof sdk.auth.getUser === "function") {
    let liveSignedIn = true;
    if (!options.force && typeof sdk.auth.isSignedIn === "function") {
      try {
        liveSignedIn = Boolean(sdk.auth.isSignedIn());
      } catch {
        liveSignedIn = false;
      }
    }
    if (!liveSignedIn) {
      return null;
    }
    try {
      const raw = await sdk.auth.getUser();
      const account = normalizeAccount(raw);
      if (account) return account;
    } catch {
      // Fall through to cached account when offline or RPC fails.
    }
  }

  return readCachedAccount();
}

/**
 * Loads the Puter SDK, runs puter.auth.signIn(), persists the normalized
 * account in localStorage, and dispatches csg:accounts-changed.
 */
export async function signIn(opts = {}) {
  const options = opts && typeof opts === "object" ? opts : {};
  const sdk = await loadSdk(options);
  if (!sdk || !sdk.auth || typeof sdk.auth.signIn !== "function") {
    return {
      ok: false,
      account: null,
      provider: "puter",
      error: getLastError() || makeError("sdk_unavailable", "Puter SDK unavailable", true),
    };
  }

  let signInResult = null;
  try {
    signInResult =
      options.authOptions !== undefined
        ? await sdk.auth.signIn(options.authOptions)
        : await sdk.auth.signIn();
  } catch (err) {
    return {
      ok: false,
      account: null,
      provider: "puter",
      error: normalizeError(err, "signin_failed"),
    };
  }

  let account = await getUser({ sdk, force: true });
  if (!account && signInResult) {
    account = normalizeAccount(signInResult.user || signInResult);
  }
  if (!account && typeof sdk.auth.isSignedIn === "function") {
    try {
      if (sdk.auth.isSignedIn()) {
        account = {
          provider: "puter",
          username: "puter-user",
          email: "",
          avatarUrl: "",
          signedIn: true,
          plan: "Puter",
        };
      }
    } catch {
      // Ignore auth state error and report cancelled sign-in.
    }
  }

  if (!account) {
    return {
      ok: false,
      account: null,
      provider: "puter",
      error: makeError("signin_incomplete", "Puter sign-in did not return an account"),
    };
  }

  writeCachedAccount(account);
  dispatchAccountsChanged("signin", account);
  return {
    ok: true,
    account,
    provider: "puter",
  };
}

/**
 * Signs out from Puter, clears localStorage cache, and dispatches csg:accounts-changed.
 */
export async function signOut(opts = {}) {
  const options = opts && typeof opts === "object" ? opts : {};
  const sdk = resolveCurrentSdk(options);
  let remoteError = null;

  if (sdk && sdk.auth && typeof sdk.auth.signOut === "function") {
    try {
      await sdk.auth.signOut();
    } catch (err) {
      remoteError = normalizeError(err, "signout_failed");
    }
  }

  clearCachedAccount();
  dispatchAccountsChanged("signout", null);

  if (remoteError) {
    return {
      ok: false,
      clearedLocal: true,
      provider: "puter",
      error: remoteError,
    };
  }

  return {
    ok: true,
    clearedLocal: true,
    provider: "puter",
  };
}

/**
 * Returns normalized Puter models, merging live puter.ai.listModels() with
 * PUTER_DEFAULT_MODELS.
 */
export async function listModels(opts = {}) {
  const options = opts && typeof opts === "object" ? opts : {};
  const byId = new Map();
  for (const model of PUTER_DEFAULT_MODELS) {
    byId.set(model.id, { ...model });
  }

  const sdk = options.load ? await loadSdk(options) : resolveCurrentSdk(options);
  if (sdk && sdk.ai && typeof sdk.ai.listModels === "function") {
    try {
      const resp = await sdk.ai.listModels();
      const rawList = Array.isArray(resp)
        ? resp
        : Array.isArray(resp?.models)
          ? resp.models
          : Array.isArray(resp?.data)
            ? resp.data
            : [];
      for (const entry of rawList) {
        const key =
          typeof entry === "string"
            ? entry.trim()
            : typeof entry?.id === "string"
              ? entry.id.trim()
              : typeof entry?.model === "string"
                ? entry.model.trim()
                : "";
        const normalized = normalizeModel(entry, key ? byId.get(key) : null);
        if (normalized) {
          byId.set(normalized.id, normalized);
        }
      }
    } catch {
      // Offline or unsupported listModels: fall back to PUTER_DEFAULT_MODELS.
    }
  }

  return Array.from(byId.values());
}

/**
 * Sends a non-streaming chat completion request via puter.ai.chat().
 */
export async function chat(messages, opts = {}) {
  const options = opts && typeof opts === "object" ? opts : {};
  const model =
    typeof options.model === "string" && options.model.trim()
      ? options.model.trim()
      : DEFAULT_MODEL_ID;
  const signal = options.signal || null;

  if (signal && signal.aborted) {
    return {
      ok: false,
      text: "",
      model,
      provider: "puter",
      aborted: true,
      error: makeError("aborted", "Request aborted"),
    };
  }

  const normalizedMessages = normalizeMessages(messages, options.system);
  if (!normalizedMessages) {
    return {
      ok: false,
      text: "",
      model,
      provider: "puter",
      aborted: false,
      error: makeError("invalid_messages", "Chat messages must be a non-empty string or array"),
    };
  }

  const sdk = await loadSdk(options);
  if (!sdk || !sdk.ai || typeof sdk.ai.chat !== "function") {
    return {
      ok: false,
      text: "",
      model,
      provider: "puter",
      aborted: false,
      error: getLastError() || makeError("sdk_unavailable", "Puter AI SDK unavailable", true),
    };
  }

  const sdkOpts = buildSdkChatOptions(options, model, false);
  try {
    const raw = await raceWithAbort(Promise.resolve(sdk.ai.chat(normalizedMessages, sdkOpts)), signal);
    const text = extractTextFromResponse(raw);
    return {
      ok: true,
      text,
      model,
      provider: "puter",
      aborted: false,
      raw,
    };
  } catch (err) {
    const aborted = isAbortedError(err, signal);
    return {
      ok: false,
      text: "",
      model,
      provider: "puter",
      aborted,
      error: aborted ? makeError("aborted", "Request aborted") : normalizeError(err, "chat_failed"),
    };
  }
}

/**
 * Streams a chat completion via puter.ai.chat(..., { stream: true }).
 * Calls onChunk({ delta, text, done: false }) for each chunk and a final
 * onChunk({ delta: "", text, done: true }) on completion. Falls back cleanly
 * when the SDK returns a plain string or non-iterable object.
 */
export async function streamChat(messages, opts = {}, onChunk) {
  const options = opts && typeof opts === "object" ? opts : {};
  const emit = typeof onChunk === "function" ? onChunk : () => {};
  const model =
    typeof options.model === "string" && options.model.trim()
      ? options.model.trim()
      : DEFAULT_MODEL_ID;
  const signal = options.signal || null;

  if (signal && signal.aborted) {
    return {
      ok: false,
      text: "",
      model,
      provider: "puter",
      streamed: false,
      aborted: true,
      error: makeError("aborted", "Request aborted"),
    };
  }

  const normalizedMessages = normalizeMessages(messages, options.system);
  if (!normalizedMessages) {
    return {
      ok: false,
      text: "",
      model,
      provider: "puter",
      streamed: false,
      aborted: false,
      error: makeError("invalid_messages", "Chat messages must be a non-empty string or array"),
    };
  }

  const sdk = await loadSdk(options);
  if (!sdk || !sdk.ai || typeof sdk.ai.chat !== "function") {
    return {
      ok: false,
      text: "",
      model,
      provider: "puter",
      streamed: false,
      aborted: false,
      error: getLastError() || makeError("sdk_unavailable", "Puter AI SDK unavailable", true),
    };
  }

  const sdkOpts = buildSdkChatOptions(options, model, true);
  let resp;
  try {
    resp = await raceWithAbort(Promise.resolve(sdk.ai.chat(normalizedMessages, sdkOpts)), signal);
  } catch (err) {
    const aborted = isAbortedError(err, signal);
    return {
      ok: false,
      text: "",
      model,
      provider: "puter",
      streamed: false,
      aborted,
      error: aborted ? makeError("aborted", "Request aborted") : normalizeError(err, "stream_failed"),
    };
  }

  if (signal && signal.aborted) {
    return {
      ok: false,
      text: "",
      model,
      provider: "puter",
      streamed: false,
      aborted: true,
      error: makeError("aborted", "Request aborted"),
    };
  }

  let text = "";
  const isAsyncIterable = Boolean(resp && typeof resp[Symbol.asyncIterator] === "function");

  if (isAsyncIterable) {
    try {
      for await (const part of resp) {
        if (signal && signal.aborted) {
          return {
            ok: false,
            text,
            model,
            provider: "puter",
            streamed: true,
            aborted: true,
            error: makeError("aborted", "Request aborted"),
          };
        }
        if (part && typeof part === "object" && part.error) {
          return {
            ok: false,
            text,
            model,
            provider: "puter",
            streamed: true,
            aborted: false,
            error: normalizeError(part.error, "stream_chunk_error"),
          };
        }
        const delta = extractTextFromResponse(part);
        if (delta) {
          text += delta;
          emit({ delta, text, done: false });
        }
      }
      if (signal && signal.aborted) {
        return {
          ok: false,
          text,
          model,
          provider: "puter",
          streamed: true,
          aborted: true,
          error: makeError("aborted", "Request aborted"),
        };
      }
      emit({ delta: "", text, done: true });
      return {
        ok: true,
        text,
        model,
        provider: "puter",
        streamed: true,
        aborted: false,
      };
    } catch (err) {
      const aborted = isAbortedError(err, signal);
      return {
        ok: false,
        text,
        model,
        provider: "puter",
        streamed: true,
        aborted,
        error: aborted ? makeError("aborted", "Request aborted") : normalizeError(err, "stream_failed"),
      };
    }
  }

  text = extractTextFromResponse(resp);
  if (text) {
    emit({ delta: text, text, done: false });
  }
  emit({ delta: "", text, done: true });
  return {
    ok: true,
    text,
    model,
    provider: "puter",
    streamed: false,
    aborted: false,
    raw: resp,
  };
}

/**
 * Reads a key from puter.kv when signed in.
 */
export async function kvGet(key, opts = {}) {
  const options = opts && typeof opts === "object" ? opts : {};
  const cleanKey = typeof key === "string" ? key.trim() : "";
  if (!cleanKey) {
    return {
      ok: false,
      key: cleanKey,
      value: null,
      error: makeError("invalid_key", "KV key must be a non-empty string"),
    };
  }

  const sdk = options.load ? await loadSdk(options) : resolveCurrentSdk(options);
  if (!sdk || !sdk.kv || typeof sdk.kv.get !== "function") {
    return {
      ok: false,
      key: cleanKey,
      value: null,
      error: makeError("kv_unavailable", "Puter KV is unavailable", true),
    };
  }
  if (!isSignedIn({ sdk })) {
    return {
      ok: false,
      key: cleanKey,
      value: null,
      error: makeError("not_signed_in", "Sign in with Puter to read KV storage"),
    };
  }

  try {
    const value = await sdk.kv.get(cleanKey);
    return {
      ok: true,
      key: cleanKey,
      value: value === undefined ? null : value,
    };
  } catch (err) {
    return {
      ok: false,
      key: cleanKey,
      value: null,
      error: normalizeError(err, "kv_get_failed"),
    };
  }
}

/**
 * Writes a key/value pair to puter.kv when signed in.
 */
export async function kvSet(key, value, opts = {}) {
  const options = opts && typeof opts === "object" ? opts : {};
  const cleanKey = typeof key === "string" ? key.trim() : "";
  if (!cleanKey) {
    return {
      ok: false,
      key: cleanKey,
      error: makeError("invalid_key", "KV key must be a non-empty string"),
    };
  }

  const sdk = options.load ? await loadSdk(options) : resolveCurrentSdk(options);
  if (!sdk || !sdk.kv || typeof sdk.kv.set !== "function") {
    return {
      ok: false,
      key: cleanKey,
      error: makeError("kv_unavailable", "Puter KV is unavailable", true),
    };
  }
  if (!isSignedIn({ sdk })) {
    return {
      ok: false,
      key: cleanKey,
      error: makeError("not_signed_in", "Sign in with Puter to write KV storage"),
    };
  }

  try {
    await sdk.kv.set(cleanKey, value);
    return {
      ok: true,
      key: cleanKey,
      value,
    };
  } catch (err) {
    return {
      ok: false,
      key: cleanKey,
      error: normalizeError(err, "kv_set_failed"),
    };
  }
}

const api = {
  PUTER_SDK_URL,
  PUTER_STORAGE_KEY,
  PUTER_ACCOUNTS_EVENT,
  PUTER_DEFAULT_MODELS,
  loadSdk,
  isSignedIn,
  getUser,
  signIn,
  signOut,
  listModels,
  chat,
  streamChat,
  kvGet,
  kvSet,
  getLastError,
};

if (typeof window !== "undefined") {
  window.CSGPuterProvider = api;
}

export default api;
