/*
 * Unified Dusk Runtime for Darkmatter's default "Browser" workspace.
 * Wires guest_vfs.js, dusk_git.js, dusk_shell.js, dusk_stomp.js, and
 * Sync Chain session discovery (/v1/sync/sessions, /api/sync/sessions).
 *
 * Exposes named ESM exports, default export, and window.CSGDusk.
 * Zero external deps, zero npm/npx, plain ASCII, zero fake SSH hosts.
 */

import {
  ERRNO,
  HOME,
  PROJECT,
  createGuestFsBackend,
  createGuestVfs,
  fsError,
  normalizePath,
  resolveGuestPath,
} from "./guest_vfs.js";
import { GIT_SUBCOMMANDS, createGitClient, sha1Hex } from "./dusk_git.js";
import {
  SHELL_BUILTINS,
  TerminalPtyPort,
  completeShell,
  completionWord,
  createDuskShell,
  launchForeground,
  registerTerminalPort,
  setForegroundLauncher,
  terminalPort,
} from "./dusk_shell.js";
import {
  CSG_SB_ACCESS_EXEC,
  CSG_SB_ACCESS_NET,
  CSG_SB_ACCESS_READ,
  CSG_SB_ACCESS_WRITE,
  CSG_SB_DECISIONS,
  createDuskWasmBridgeFromInstance,
  loadDuskWasm,
} from "./dusk_wasm_bridge.js";
import {
  PRIMARY_RELAY,
  RELAY_ENDPOINTS,
  STOMP_DEFAULT_DIRECTORY,
  STOMP_REQUIRED_ASSETS,
  assertSafeNavigationUrl,
  createStompClient,
  getRelayUrl,
  hasAsciiControlChars,
  isBlockedScheme,
  isLoopbackHostname,
  isProtocolRelative,
  resolveRelayUrl,
  stomp,
  transportFetch,
  validateNavigationUrl,
} from "./dusk_stomp.js";

export const SYNC_SESSIONS_STORAGE_KEY = "csg.sync.sessions.v1";
export const SYNC_TOKEN_STORAGE_KEY = "csg.sync.token.v1";
export const SYNC_TOKEN_FALLBACK_KEYS = Object.freeze([
  SYNC_TOKEN_STORAGE_KEY,
  "csg.sync.enrolled.token",
  "csg.chain.token",
]);
export const SYNC_SESSION_PATHS = Object.freeze([
  "/v1/sync/sessions",
  "/api/sync/sessions",
]);

export const DEFAULT_BROWSER_WORKSPACE = Object.freeze({
  id: "browser",
  kind: "browser",
  label: "Browser",
  icon: "chrome",
  iconSrc: "/brand/svg/chrome-product-icon.svg",
  isDefault: true,
  online: true,
  capabilities: Object.freeze(["vfs", "git", "shell", "stomp", "offline"]),
});

function resolveStorage(opts = {}) {
  if (opts.storage) return opts.storage;
  try {
    return globalThis.localStorage || null;
  } catch {
    return null;
  }
}

export function getEnrolledBearerToken(opts = {}) {
  if (typeof opts.token === "string" && opts.token.trim()) {
    return opts.token.trim();
  }
  const storage = resolveStorage(opts);
  if (!storage || typeof storage.getItem !== "function") return null;
  for (const key of SYNC_TOKEN_FALLBACK_KEYS) {
    try {
      const val = storage.getItem(key);
      if (typeof val === "string" && val.trim()) return val.trim();
    } catch {
      // Ignore storage access errors.
    }
  }
  return null;
}

export function setEnrolledBearerToken(token, opts = {}) {
  const storage = resolveStorage(opts);
  if (!storage) return false;
  try {
    const trimmed = typeof token === "string" ? token.trim() : token ? String(token).trim() : "";
    if (!trimmed) {
      if (typeof storage.removeItem !== "function") return false;
      for (const key of SYNC_TOKEN_FALLBACK_KEYS) {
        storage.removeItem(key);
      }
      return true;
    }
    if (typeof storage.setItem !== "function" || hasAsciiControlChars(trimmed)) return false;
    storage.setItem(SYNC_TOKEN_STORAGE_KEY, trimmed);
    return true;
  } catch {
    return false;
  }
}

/*
 * Validate a sync hub endpoint URL before storing or sending credentials:
 * require https: (or explicit loopback http://localhost, http://127.0.0.1,
 * http://[::1]), reject control chars, protocol-relative forms, embedded
 * credentials, query strings, and fragments.
 */
function parseSafeSyncEndpointUrl(raw) {
  if (typeof raw !== "string" || hasAsciiControlChars(raw)) return null;
  const trimmed = raw.trim();
  if (!trimmed || isProtocolRelative(trimmed) || isBlockedScheme(trimmed)) return null;
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (parsed.username || parsed.password) return null;
  if (parsed.search || parsed.hash) return null;
  const protocol = parsed.protocol.toLowerCase();
  const loopback = isLoopbackHostname(parsed.hostname);
  if (protocol !== "https:" && !(protocol === "http:" && loopback)) return null;
  const pathname = parsed.pathname.replace(/\/+$/, "");
  return {
    url: parsed.origin + pathname,
    origin: parsed.origin,
    isLoopback: loopback,
  };
}

function sanitizeIconSrc(raw) {
  if (typeof raw !== "string" || hasAsciiControlChars(raw)) return undefined;
  const trimmed = raw.trim();
  if (!trimmed || isProtocolRelative(trimmed) || isBlockedScheme(trimmed)) return undefined;
  if (trimmed.startsWith("/")) return trimmed;
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return undefined;
  }
  if (parsed.username || parsed.password) return undefined;
  const protocol = parsed.protocol.toLowerCase();
  if (protocol === "https:" || (protocol === "http:" && isLoopbackHostname(parsed.hostname))) {
    return parsed.href;
  }
  return undefined;
}

/*
 * Sanitize a session record before caching or exposing it to UI so bearer
 * tokens, secrets, or unsafe fields are never persisted into session storage.
 */
function sanitizeSession(raw) {
  if (!raw || typeof raw !== "object") return null;
  const kind = String(raw.kind || raw.type || "unknown").trim().toLowerCase();
  const id = String(raw.id || "").trim();
  const safeEndpoint = raw.endpoint ? parseSafeSyncEndpointUrl(String(raw.endpoint))?.url : undefined;
  const name = String(raw.name || raw.label || id || kind).trim();
  if (!id && !safeEndpoint && !raw.host) return null;
  const safeIconSrc =
    kind === "browser"
      ? "/brand/svg/chrome-product-icon.svg"
      : raw.iconSrc
        ? sanitizeIconSrc(String(raw.iconSrc))
        : undefined;

  const normalized = {
    id: id || kind + ":" + String(safeEndpoint || raw.host || name),
    kind,
    label: String(raw.label || name),
    name,
    host: raw.host ? String(raw.host) : undefined,
    endpoint: safeEndpoint,
    version: raw.version ? String(raw.version) : undefined,
    chainId: raw.chainId || raw.syncChainId ? String(raw.chainId || raw.syncChainId) : undefined,
    icon: kind === "browser" ? "chrome" : raw.icon ? String(raw.icon) : undefined,
    iconSrc: safeIconSrc,
    isDefault: kind === "browser",
    online: raw.online !== false,
    capabilities: Array.isArray(raw.capabilities)
      ? [...new Set(raw.capabilities.map(String))]
      : [],
    ts: Number.isFinite(Number(raw.ts)) ? Number(raw.ts) : undefined,
  };
  return normalized;
}

function sessionDedupKey(session) {
  if (session.kind === "browser" || session.id === "browser") return "browser";
  if (session.id) return session.kind + "::" + session.id;
  if (session.endpoint) return session.kind + "::" + session.endpoint;
  return session.kind + "::" + (session.host || session.name);
}

export function loadCachedSyncSessions(opts = {}) {
  const storage = resolveStorage(opts);
  if (!storage || typeof storage.getItem !== "function") return [];
  try {
    const raw = storage.getItem(SYNC_SESSIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    const arr = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.sessions) ? parsed.sessions : [];
    return arr.map(sanitizeSession).filter(Boolean);
  } catch {
    return [];
  }
}

export function saveCachedSyncSessions(sessions, opts = {}) {
  const storage = resolveStorage(opts);
  if (!storage || typeof storage.setItem !== "function") return false;
  try {
    const clean = (Array.isArray(sessions) ? sessions : [])
      .map(sanitizeSession)
      .filter((s) => s && s.kind !== "browser");
    storage.setItem(SYNC_SESSIONS_STORAGE_KEY, JSON.stringify(clean));
    return true;
  } catch {
    return false;
  }
}

/*
 * Deterministically merge Browser default workspace + live antigravity +
 * darkmatter-daemon + real SSH sessions, deduplicating by stable key while
 * keeping Browser pinned as the default workspace.
 */
export function mergeSyncSessions(...sources) {
  const merged = new Map();
  merged.set("browser", {
    ...DEFAULT_BROWSER_WORKSPACE,
    capabilities: [...DEFAULT_BROWSER_WORKSPACE.capabilities],
  });

  for (const source of sources) {
    if (!Array.isArray(source)) continue;
    for (const raw of source) {
      const item = sanitizeSession(raw);
      if (!item) continue;
      const key = sessionDedupKey(item);
      if (key === "browser") continue;
      const prev = merged.get(key);
      if (!prev) {
        merged.set(key, item);
        continue;
      }
      const caps = [...new Set([...(prev.capabilities || []), ...(item.capabilities || [])])];
      merged.set(key, {
        ...prev,
        ...item,
        capabilities: caps,
        online: item.online !== false || prev.online !== false,
        ts: Math.max(prev.ts || 0, item.ts || 0) || undefined,
      });
    }
  }

  const ordered = [merged.get("browser")];
  const rest = [...merged.entries()]
    .filter(([k]) => k !== "browser")
    .map(([, v]) => v);
  const rank = (kind) =>
    kind === "antigravity" ? 1 : kind === "darkmatter-daemon" ? 2 : kind === "ssh" ? 3 : 4;
  rest.sort((a, b) => {
    const dr = rank(a.kind) - rank(b.kind);
    if (dr !== 0) return dr;
    return a.name.localeCompare(b.name);
  });
  return [...ordered, ...rest];
}

function extractSessionsFromPayload(payload, endpointUrl) {
  const rawList = Array.isArray(payload)
    ? payload
    : Array.isArray(payload?.sessions)
      ? payload.sessions
      : payload && typeof payload === "object" && (payload.id || payload.kind)
        ? [payload]
        : [];
  return rawList
    .map((entry) =>
      sanitizeSession({
        ...entry,
        endpoint: entry?.endpoint || endpointUrl,
      }),
    )
    .filter(Boolean);
}

function collectAllowedSyncOrigins(opts = {}) {
  const allowed = new Set();
  const locOrigin = globalThis.location?.origin;
  if (typeof locOrigin === "string" && locOrigin && locOrigin !== "null") {
    const parsed = parseSafeSyncEndpointUrl(locOrigin);
    if (parsed) allowed.add(parsed.origin);
  }
  for (const list of [opts.allowedOrigins, opts.enrolledOrigins]) {
    if (!list || typeof list === "string" || typeof list[Symbol.iterator] !== "function") continue;
    for (const entry of list) {
      const parsed = parseSafeSyncEndpointUrl(entry);
      if (parsed) allowed.add(parsed.origin);
    }
  }
  return allowed;
}

function stripAuthorizationHeader(headers) {
  const out = {};
  if (!headers || typeof headers !== "object") return out;
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === "authorization") continue;
    out[key] = value;
  }
  return out;
}

function normalizeEndpoint(entry) {
  if (typeof entry === "string") {
    const parsed = parseSafeSyncEndpointUrl(entry);
    if (!parsed) return { blocked: true, rawUrl: entry.trim() };
    return { url: parsed.url, origin: parsed.origin, token: null, headers: {}, blocked: false };
  }
  if (entry && typeof entry === "object" && typeof entry.url === "string") {
    const parsed = parseSafeSyncEndpointUrl(entry.url);
    if (!parsed) return { blocked: true, rawUrl: entry.url.trim() };
    const token =
      typeof entry.token === "string" && entry.token.trim() && !hasAsciiControlChars(entry.token)
        ? entry.token.trim()
        : null;
    return {
      url: parsed.url,
      origin: parsed.origin,
      token,
      headers: stripAuthorizationHeader(entry.headers),
      blocked: false,
    };
  }
  return null;
}

async function fetchWithTimeout(fetchFn, url, init, timeoutMs) {
  if (!timeoutMs || typeof AbortController !== "function") {
    return fetchFn(url, init);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchFn(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/*
 * Poll configured Sync Chain endpoints (/v1/sync/sessions, /api/sync/sessions)
 * with the enrolled bearer token (silent zero-nag once enrolled), combine with
 * cached linked sessions in localStorage["csg.sync.sessions.v1"], and merge
 * with DEFAULT_BROWSER_WORKSPACE.
 *
 * The default enrolled token is attached only to validated https: (or explicit
 * loopback http:) endpoints whose origin is same-origin or explicitly listed in
 * opts.allowedOrigins / opts.enrolledOrigins, and authenticated requests set
 * redirect: "error" so redirects cannot forward bearer tokens cross-origin.
 */
export async function discoverSyncSessions(endpoints = [], opts = {}) {
  const fetchFn = opts.fetchImpl || globalThis.fetch;
  const timeoutMs = Number.isFinite(opts.timeoutMs) ? opts.timeoutMs : 2500;
  const defaultToken = getEnrolledBearerToken(opts);
  const allowedOrigins = collectAllowedSyncOrigins(opts);
  const cached = loadCachedSyncSessions(opts);
  const live = [];
  const errors = [];

  const list = (Array.isArray(endpoints) ? endpoints : [])
    .map(normalizeEndpoint)
    .filter(Boolean);

  if (typeof fetchFn === "function" && list.length > 0) {
    await Promise.all(
      list.map(async (ep) => {
        if (ep.blocked) {
          errors.push({
            endpoint: ep.rawUrl,
            error: "Unsafe sync endpoint URL",
            blocked: true,
            authenticated: false,
          });
          return;
        }
        const canUseDefaultToken = Boolean(defaultToken) && allowedOrigins.has(ep.origin);
        const token = ep.token || (canUseDefaultToken ? defaultToken : null);
        const headers = {
          Accept: "application/json",
          ...ep.headers,
        };
        const authenticated = Boolean(token);
        if (authenticated) headers.Authorization = "Bearer " + token;

        let gotOk = false;
        let lastErr = null;
        for (const path of SYNC_SESSION_PATHS) {
          const targetUrl = ep.url + path;
          const reqInit = authenticated
            ? { method: "GET", headers, redirect: "error" }
            : { method: "GET", headers };
          try {
            const res = await fetchWithTimeout(fetchFn, targetUrl, reqInit, timeoutMs);
            if (!res) continue;
            if (res.status === 404 || res.status === 405) {
              continue;
            }
            if (!res.ok) {
              const authRequired = res.status === 401 || res.status === 403;
              lastErr = {
                endpoint: ep.url,
                path,
                status: res.status,
                authRequired,
                authenticated,
              };
              if (authRequired) break;
              continue;
            }
            const data = await res.json();
            const parsed = extractSessionsFromPayload(data, ep.url);
            live.push(...parsed);
            gotOk = true;
            break;
          } catch (error) {
            lastErr = {
              endpoint: ep.url,
              path,
              error: error?.message || String(error),
              authenticated,
            };
          }
        }
        if (!gotOk && lastErr) errors.push(lastErr);
      }),
    );
  }

  const merged = mergeSyncSessions(cached, opts.sshSessions || [], live);
  if (live.length > 0 && opts.persist !== false) {
    saveCachedSyncSessions(
      merged.filter((s) => s.kind !== "browser"),
      opts,
    );
  }

  const enrolled = Boolean(defaultToken);
  const tokenInvalid = errors.some((e) => e.authenticated && e.authRequired);
  const needsEnrollment = (!enrolled && errors.some((e) => e.authRequired)) || tokenInvalid;

  return {
    sessions: merged,
    defaultWorkspace: merged[0],
    enrolled,
    tokenInvalid,
    needsEnrollment,
    errors,
    updatedAt: Date.now(),
  };
}

export async function createDuskRuntime(options = {}) {
  const vfs = options.vfs || (await createGuestVfs(options.vfsOptions || {}));
  const stompClient = options.stomp || createStompClient(options.stompOptions || {});
  const git = options.git || createGitClient(vfs, stompClient);
  if (options.useWasm !== false && !options.shell) {
    const wasmSource = options.wasmSource || options.wasmBytes || options.wasmUrl || null;
    if (wasmSource) {
      try {
        const wasmBridge = await loadDuskWasm(wasmSource);
        if (options.cwd) wasmBridge.setCwd(options.cwd);
        const wasmShell = {
          isWasm: true,
          wasm: wasmBridge,
          exec: (cmd) => Promise.resolve(wasmBridge.execLine(cmd)),
          getCwd: () => wasmBridge.getCwd(),
          setCwd: (cwd) => wasmBridge.setCwd(cwd),
          clear: () => {},
          complete: null,
        };
        return {
          defaultWorkspace: DEFAULT_BROWSER_WORKSPACE,
          vfs,
          git,
          shell: wasmShell,
          wasm: wasmBridge,
          stomp: stompClient,
          sandbox: wasmBridge.sandbox,
          getWorkspaceDescriptor: () => ({
            ...DEFAULT_BROWSER_WORKSPACE,
            capabilities: [...DEFAULT_BROWSER_WORKSPACE.capabilities],
            cwd: wasmBridge.getCwd(),
            stompStatus: stompClient.status,
            persistenceKind: vfs.persistenceKind,
            engine: "wasm",
          }),
          discoverSyncSessions: (endpoints, opts) => discoverSyncSessions(endpoints, opts),
          mergeSyncSessions,
          getEnrolledBearerToken,
          setEnrolledBearerToken,
          loadCachedSyncSessions,
          saveCachedSyncSessions,
          validateNavigationUrl,
          assertSafeNavigationUrl,
          isBlockedScheme,
        };
      } catch {
        // Fall through to JS runtime when WASM artifact is unavailable.
      }
    }
  }

  const shell =
    options.shell ||
    createDuskShell({
      vfs,
      git,
      stomp: stompClient,
      cwd: options.cwd || HOME,
      env: options.env,
    });

  return {
    defaultWorkspace: DEFAULT_BROWSER_WORKSPACE,
    vfs,
    git,
    shell,
    stomp: stompClient,
    getWorkspaceDescriptor: () => ({
      ...DEFAULT_BROWSER_WORKSPACE,
      capabilities: [...DEFAULT_BROWSER_WORKSPACE.capabilities],
      cwd: shell.getCwd(),
      stompStatus: stompClient.status,
      persistenceKind: vfs.persistenceKind,
    }),
    discoverSyncSessions: (endpoints, opts) => discoverSyncSessions(endpoints, opts),
    mergeSyncSessions,
    getEnrolledBearerToken,
    setEnrolledBearerToken,
    loadCachedSyncSessions,
    saveCachedSyncSessions,
    validateNavigationUrl,
    assertSafeNavigationUrl,
    isBlockedScheme,
  };
}

export const CSGDusk = Object.freeze({
  version: "1.0.0",
  HOME,
  PROJECT,
  ERRNO,
  SYNC_SESSIONS_STORAGE_KEY,
  SYNC_TOKEN_STORAGE_KEY,
  SYNC_SESSION_PATHS,
  DEFAULT_BROWSER_WORKSPACE,
  STOMP_DEFAULT_DIRECTORY,
  STOMP_REQUIRED_ASSETS,
  RELAY_ENDPOINTS,
  PRIMARY_RELAY,
  SHELL_BUILTINS,
  GIT_SUBCOMMANDS,
  createGuestFsBackend,
  createGuestVfs,
  createGitClient,
  createDuskShell,
  createStompClient,
  createDuskRuntime,
  loadDuskWasm,
  createDuskWasmBridgeFromInstance,
  CSG_SB_ACCESS_READ,
  CSG_SB_ACCESS_WRITE,
  CSG_SB_ACCESS_EXEC,
  CSG_SB_ACCESS_NET,
  CSG_SB_DECISIONS,
  stomp,
  sha1Hex,
  fsError,
  normalizePath,
  resolveGuestPath,
  completionWord,
  completeShell,
  TerminalPtyPort,
  registerTerminalPort,
  terminalPort,
  setForegroundLauncher,
  launchForeground,
  transportFetch,
  getRelayUrl,
  resolveRelayUrl,
  isBlockedScheme,
  validateNavigationUrl,
  assertSafeNavigationUrl,
  getEnrolledBearerToken,
  setEnrolledBearerToken,
  loadCachedSyncSessions,
  saveCachedSyncSessions,
  mergeSyncSessions,
  discoverSyncSessions,
});

if (typeof globalThis.window !== "undefined" && globalThis.window) {
  globalThis.window.CSGDusk = CSGDusk;
}

export default CSGDusk;
