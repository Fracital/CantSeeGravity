/**
 * Darkmatter MCP Hub Engine.
 *
 * Real JSON-RPC 2.0 MCP protocol client over:
 *   - Streamable HTTP (POST, optional Mcp-Session-Id header, JSON or SSE frame)
 *   - Same-origin /api/mcp/* (including /api/mcp/holywisp/)
 *   - SSE transport endpoint config
 *   - Local darkmatter-daemon :29415 bridge (GET /api/mcp/local/discover,
 *     POST /api/mcp/local/call)
 *
 * Security invariants:
 *   - Strict URL/scheme validation (https:, explicit loopback http:, or
 *     same-origin /api/mcp/* only; rejects javascript:, data:, file:, //,
 *     backslashes, embedded credentials, and control chars).
 *   - Enrolled bearer token (localStorage["csg.sync.token.v1"]) is attached
 *     ONLY to verified loopback or allowlisted HTTPS origins with
 *     redirect: "error".
 *   - Never persists raw bearer tokens or secret env/headers into
 *     localStorage["csg.mcp.servers.v1"], traffic logs, or plain exports.
 *   - Plain ASCII only, zero bundler/npm dependencies.
 */

import {
  MCP_CONNECTORS_CATALOG,
  getConnector,
  detectHostOs,
  getRecoveryCopy,
} from "./mcp_connectors_catalog.js";

export const MCP_SERVERS_STORAGE_KEY = "csg.mcp.servers.v1";
export const MCP_PERMS_STORAGE_KEY = "csg.mcp.perms.v1";
export const SYNC_TOKEN_STORAGE_KEY = "csg.sync.token.v1";
export const SYNC_TOKEN_FALLBACK_KEYS = Object.freeze([
  SYNC_TOKEN_STORAGE_KEY,
  "csg.sync.enrolled.token",
  "csg.chain.token",
]);

export const MCP_HUB_EVENT = "csg:mcp-hub-changed";
export const MCP_PROTOCOL_VERSION = "2025-03-26";
export const MCP_TRAFFIC_MAX_ENTRIES = 200;
export const MCP_DAEMON_DEFAULT_ORIGIN = "http://127.0.0.1:29415";
export const MCP_LOCAL_DISCOVER_PATH = "/api/mcp/local/discover";
export const MCP_LOCAL_CALL_PATH = "/api/mcp/local/call";
export const HOLYWISP_MCP_ENDPOINT = "/api/mcp/holywisp/";

export const VALID_PERMISSIONS = Object.freeze(["allow", "ask", "deny"]);
export const VALID_TRANSPORTS = Object.freeze([
  "streamable-http",
  "same-origin",
  "sse",
  "stdio",
  "daemon",
]);
export const VALID_STATES = Object.freeze([
  "disconnected",
  "probing",
  "connecting",
  "connected",
  "needs-daemon",
  "auth-required",
  "error",
  "reconnecting",
]);

const SERVER_ID_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/;
const TOOL_NAME_RE = /^[a-zA-Z0-9_.:-]{1,128}$/;
const CONTROL_CHAR_RE = /[\x00-\x1f\x7f]/;
const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]", "::1"]);
const BLOCKED_SCHEMES = new Set([
  "javascript:",
  "data:",
  "file:",
  "vbscript:",
  "blob:",
  "ftp:",
  "about:",
  "chrome:",
]);
const SECRET_KEY_RE =
  /(authorization|bearer|token|secret|api[-_]?key|password|passwd|credential|cookie|session[-_]?id|private[-_]?key|x-auth|x-api-key|database_uri)/i;
const REDACTED = "[REDACTED]";
const MAX_BACKOFF_MS = 30000;
const BASE_BACKOFF_MS = 1000;

function isLoopbackHostname(hostname) {
  if (typeof hostname !== "string") return false;
  return LOOPBACK_HOSTS.has(hostname.trim().toLowerCase());
}

/**
 * Strict URL validation for MCP endpoints.
 * Permits only:
 *   - same-origin /api/mcp/... paths (no .., no //, no backslashes)
 *   - https:// absolute URLs without embedded credentials
 *   - explicit loopback http:// (127.0.0.1, localhost, [::1]) without creds
 */
export function validateMcpUrl(rawUrl, opts = {}) {
  if (typeof rawUrl !== "string") {
    return { ok: false, blocked: true, error: "URL must be a string", url: "", kind: "" };
  }
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { ok: false, blocked: true, error: "URL must not be empty", url: "", kind: "" };
  }
  if (CONTROL_CHAR_RE.test(trimmed)) {
    return { ok: false, blocked: true, error: "Control characters are not allowed in URL", url: "", kind: "" };
  }
  if (trimmed.startsWith("//") || trimmed.includes("\\")) {
    return { ok: false, blocked: true, error: "Protocol-relative or backslash URLs are blocked", url: "", kind: "" };
  }

  const compactLower = trimmed.replace(/\s+/g, "").toLowerCase();
  for (const scheme of BLOCKED_SCHEMES) {
    if (compactLower.startsWith(scheme)) {
      return { ok: false, blocked: true, error: "Blocked URL scheme: " + scheme, url: "", kind: "" };
    }
  }

  if (trimmed.startsWith("/")) {
    if (!trimmed.startsWith("/api/mcp/")) {
      return {
        ok: false,
        blocked: true,
        error: "Relative MCP paths must start with /api/mcp/",
        url: "",
        kind: "",
      };
    }
    const normalized = trimmed.replace(/\/{2,}/g, "/");
    if (normalized !== trimmed || trimmed.includes("..")) {
      return { ok: false, blocked: true, error: "Invalid path segments in MCP URL", url: "", kind: "" };
    }
    if (
      (opts.strictHolywisp || trimmed.startsWith(HOLYWISP_MCP_ENDPOINT)) &&
      (trimmed.includes("?") || trimmed.includes("#"))
    ) {
      return {
        ok: false,
        blocked: true,
        error: "holywisp-mcp endpoint must not include query parameters or fragments",
        url: "",
        kind: "",
      };
    }
    return {
      ok: true,
      blocked: false,
      url: trimmed,
      protocol: "same-origin:",
      kind: "same-origin",
      isLoopback: false,
    };
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, blocked: true, error: "Invalid MCP URL", url: "", kind: "" };
  }

  const protocol = parsed.protocol.toLowerCase();
  if (BLOCKED_SCHEMES.has(protocol)) {
    return { ok: false, blocked: true, error: "Blocked URL scheme: " + protocol, url: "", kind: "" };
  }
  if (protocol !== "https:" && protocol !== "http:") {
    return { ok: false, blocked: true, error: "Unsupported URL protocol: " + protocol, url: "", kind: "" };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, blocked: true, error: "Embedded URL credentials are not allowed", url: "", kind: "" };
  }

  const loopback = isLoopbackHostname(parsed.hostname);
  if (protocol === "http:" && !loopback) {
    return {
      ok: false,
      blocked: true,
      error: "Plain HTTP is allowed only for explicit loopback hosts",
      url: "",
      kind: "",
    };
  }

  return {
    ok: true,
    blocked: false,
    url: parsed.href,
    protocol,
    origin: parsed.origin,
    hostname: parsed.hostname,
    isLoopback: loopback,
    kind: loopback ? "loopback" : "https",
  };
}

/**
 * Checks whether an enrolled bearer token may be sent to targetUrl.
 * True ONLY for:
 *   - verified loopback http/https URLs (127.0.0.1, localhost, [::1])
 *   - same-origin /api/mcp/* paths
 *   - https: URLs matching opts.trustedOrigins allowlist or current page origin
 */
export function isTrustedTokenOrigin(rawUrl, opts = {}) {
  const checked = validateMcpUrl(rawUrl);
  if (!checked.ok) return false;
  if (checked.kind === "same-origin") return true;
  if (checked.isLoopback) return true;
  if (checked.protocol !== "https:") return false;

  const pageOrigin =
    opts.pageOrigin ||
    (typeof globalThis.location?.origin === "string" && globalThis.location.origin !== "null"
      ? globalThis.location.origin
      : "");
  if (pageOrigin && checked.origin === pageOrigin) return true;

  if (Array.isArray(opts.trustedOrigins)) {
    for (const allowed of opts.trustedOrigins) {
      if (typeof allowed === "string" && allowed.trim() === checked.origin) return true;
    }
  }
  return false;
}

function redactString(str) {
  if (typeof str !== "string") return str;
  let out = str;
  out = out.replace(/Bearer\s+[A-Za-z0-9._~+/=-]{6,}/gi, "Bearer " + REDACTED);
  out = out.replace(/\b(dm1\.[A-Za-z0-9._-]{8,})\b/g, REDACTED);
  out = out.replace(/\b(ghp_[A-Za-z0-9]{12,}|github_pat_[A-Za-z0-9_]{12,})\b/g, REDACTED);
  out = out.replace(/\b(sk-[A-Za-z0-9_-]{12,})\b/g, REDACTED);
  out = out.replace(/(postgres(?:ql)?:\/\/)([^:@/\s]+):([^@/\s]+)@/gi, `$1$2:${REDACTED}@`);
  return out;
}

export function redactSecrets(value, depth = 0, seen = null) {
  if (depth > 8) return "[TRUNCATED]";
  if (typeof value === "string") return redactString(value);
  if (value === null || value === undefined || typeof value !== "object") return value;

  const tracker = seen || new WeakSet();
  if (tracker.has(value)) return "[CYCLE]";
  tracker.add(value);

  if (Array.isArray(value)) {
    return value.map((item) => redactSecrets(item, depth + 1, tracker));
  }

  const out = {};
  for (const key of Object.keys(value)) {
    if (SECRET_KEY_RE.test(key)) {
      const v = value[key];
      if (v === "" || v === null || v === undefined) {
        out[key] = "";
      } else {
        out[key] = REDACTED;
      }
    } else {
      out[key] = redactSecrets(value[key], depth + 1, tracker);
    }
  }
  return out;
}

function resolveStorage(opts = {}) {
  if (opts.storage) return opts.storage;
  try {
    return globalThis.localStorage || null;
  } catch {
    return null;
  }
}

function getEnrolledBearerToken(storage, explicitToken) {
  if (typeof explicitToken === "string" && explicitToken.trim()) {
    return explicitToken.trim();
  }
  if (!storage || typeof storage.getItem !== "function") return null;
  for (const key of SYNC_TOKEN_FALLBACK_KEYS) {
    try {
      const val = storage.getItem(key);
      if (typeof val === "string" && val.trim()) return val.trim();
    } catch {
      // Ignore storage read errors.
    }
  }
  return null;
}

function sanitizeServerRecordForExport(server) {
  const clean = {
    id: server.id,
    name: server.name,
    shortName: server.shortName || server.name,
    description: server.description || "",
    category: server.category || "Custom",
    iconKey: server.iconKey || "plug",
    accent: server.accent || "#d6006c",
    featured: Boolean(server.featured),
    isCustom: Boolean(server.isCustom),
    fromPlugin: server.fromPlugin || undefined,
    transport: server.transport,
    endpoint: server.endpoint || undefined,
    sseUrl: server.sseUrl || undefined,
    command: server.command || undefined,
    args: Array.isArray(server.args) ? [...server.args] : [],
    state: server.state || "disconnected",
    enabled: server.enabled !== false,
    latencyMs: typeof server.latencyMs === "number" ? server.latencyMs : null,
    lastError: server.lastError ? redactString(String(server.lastError)) : null,
    lastConnectedAt: server.lastConnectedAt || null,
    protocolVersion: server.protocolVersion || null,
    serverInfo: server.serverInfo ? redactSecrets(server.serverInfo) : null,
    tools: Array.isArray(server.tools) ? server.tools.map((t) => ({ ...t })) : [],
    resources: Array.isArray(server.resources) ? server.resources.map((r) => ({ ...r })) : [],
    prompts: Array.isArray(server.prompts) ? server.prompts.map((p) => ({ ...p })) : [],
    envKeys: Array.isArray(server.envKeys) ? [...server.envKeys] : [],
    headerKeys: Array.isArray(server.headerKeys) ? [...server.headerKeys] : [],
    hasSecretEnv: Boolean(server.hasSecretEnv),
    hasAuthHeader: Boolean(server.hasAuthHeader),
    needsDaemon: Boolean(server.needsDaemon),
    authRequired: Boolean(server.authRequired),
    retryAttempts: Number.isFinite(server.retryAttempts) ? server.retryAttempts : 0,
    nextRetryMs: Number.isFinite(server.nextRetryMs) ? server.nextRetryMs : 0,
  };
  return clean;
}

function buildSeedServers() {
  return MCP_CONNECTORS_CATALOG.filter((c) => !c.isTemplate).map((c) => ({
    id: c.id,
    name: c.name,
    shortName: c.shortName,
    description: c.description,
    category: c.category,
    iconKey: c.iconKey,
    accent: c.accent,
    featured: Boolean(c.featured),
    isCustom: false,
    transport: c.defaultTransport,
    endpoint: c.endpoint || c.streamableHttpUrl || null,
    sseUrl: c.sseUrl || null,
    command: c.command || null,
    args: Array.isArray(c.args) ? [...c.args] : [],
    state: "disconnected",
    enabled: c.id === "holywisp-mcp",
    latencyMs: null,
    lastError: null,
    lastConnectedAt: null,
    protocolVersion: null,
    serverInfo: null,
    tools: (c.previewTools || []).map((name) => ({ name, description: "", inputSchema: null, preview: true })),
    resources: [],
    prompts: [],
    envKeys: (c.envVars || []).map((e) => e.name),
    headerKeys: (c.headers || []).map((h) => h.name),
    hasSecretEnv: (c.envVars || []).some((e) => e.secret),
    hasAuthHeader: (c.headers || []).some((h) => h.secret),
    needsDaemon: false,
    authRequired: false,
    retryAttempts: 0,
    nextRetryMs: 0,
  }));
}

function parseSseJsonPayload(rawText) {
  const lines = String(rawText || "").split(/\r?\n/);
  let lastData = "";
  const dataLines = [];
  for (const line of lines) {
    if (line.startsWith("data:")) {
      dataLines.push(line.slice(5).trim());
    } else if (line === "" && dataLines.length > 0) {
      lastData = dataLines.join("\n");
      dataLines.length = 0;
    }
  }
  if (dataLines.length > 0) {
    lastData = dataLines.join("\n");
  }
  if (!lastData) return null;
  try {
    return JSON.parse(lastData);
  } catch {
    return null;
  }
}

function computeBackoffMs(attempts) {
  const n = Math.max(0, Math.min(attempts, 6));
  return Math.min(MAX_BACKOFF_MS, BASE_BACKOFF_MS * Math.pow(2, n));
}

function nowMs() {
  return Date.now();
}

function isPlaceholderValue(v) {
  if (typeof v !== "string") return false;
  return /<YOUR_[A-Z0-9_]+>|<USER>|<DATABASE>|<PATH_TO_[A-Z0-9_]+>|<HOST>/i.test(v);
}

function inferTransportFromEntry(entry) {
  if (typeof entry.type === "string") {
    const t = entry.type.trim().toLowerCase();
    if (t === "http" || t === "streamable-http" || t === "streamablehttp") return "streamable-http";
    if (t === "sse") return "sse";
    if (t === "same-origin") return "same-origin";
    if (t === "stdio") return "stdio";
    if (t === "daemon") return "daemon";
  }
  if (typeof entry.url === "string" && entry.url.trim()) {
    const u = entry.url.trim();
    if (u.startsWith("/api/mcp/")) return "same-origin";
    if (/\/sse(?:[/?#]|$)/i.test(u)) return "sse";
    return "streamable-http";
  }
  if (typeof entry.command === "string" && entry.command.trim()) {
    return "stdio";
  }
  return "";
}

function normalizeToolsList(rawTools) {
  if (!Array.isArray(rawTools)) return [];
  const out = [];
  for (const t of rawTools) {
    if (typeof t === "string" && TOOL_NAME_RE.test(t)) {
      out.push({ name: t, description: "", inputSchema: null, preview: false });
    } else if (t && typeof t === "object" && typeof t.name === "string" && TOOL_NAME_RE.test(t.name)) {
      out.push({
        name: t.name,
        description: typeof t.description === "string" ? t.description : "",
        inputSchema: t.inputSchema && typeof t.inputSchema === "object" ? t.inputSchema : null,
        preview: false,
      });
    }
  }
  return out;
}

export function createMcpHubEngine(opts = {}) {
  const storage = resolveStorage(opts);
  const fetchFn = opts.fetchImpl || globalThis.fetch;
  const runtimeDaemonOrigin =
    (typeof window !== "undefined" && typeof window.__CSG_DAEMON_URL__ === "string" && window.__CSG_DAEMON_URL__.trim()) ||
    (typeof window !== "undefined" && window.__APP_CONFIG__ && typeof window.__APP_CONFIG__.daemonOrigin === "string" && window.__APP_CONFIG__.daemonOrigin.trim()) ||
    "";
  const daemonOriginRaw = opts.daemonOrigin || runtimeDaemonOrigin || MCP_DAEMON_DEFAULT_ORIGIN;
  const daemonOriginCheck = validateMcpUrl(daemonOriginRaw);
  const daemonOrigin = daemonOriginCheck.ok
    ? daemonOriginCheck.url.replace(/\/+$/, "")
    : MCP_DAEMON_DEFAULT_ORIGIN;
  const trustedOrigins = Array.isArray(opts.trustedOrigins) ? [...opts.trustedOrigins] : [];
  const pageOrigin = opts.pageOrigin;
  const timeoutMs = Number.isFinite(opts.timeoutMs) ? opts.timeoutMs : 8000;

  let rpcSeq = 1;
  let trafficSeq = 1;
  let daemonPlatform = null;
  const traffic = [];
  const servers = new Map();
  const perms = new Map();
  const sessionIds = new Map();
  const runtimeAuthHeaders = new Map();
  const listeners = new Set();

  function recordTraffic(entry) {
    const item = {
      id: trafficSeq++,
      ts: nowMs(),
      serverId: entry.serverId || "",
      direction: entry.direction || "req",
      transport: entry.transport || "",
      method: entry.method || "",
      rpcId: entry.rpcId !== undefined ? entry.rpcId : null,
      latencyMs: typeof entry.latencyMs === "number" ? entry.latencyMs : null,
      status: typeof entry.status === "number" ? entry.status : null,
      ok: entry.ok !== false,
      payload: redactSecrets(entry.payload),
    };
    traffic.push(item);
    if (traffic.length > MCP_TRAFFIC_MAX_ENTRIES) {
      traffic.splice(0, traffic.length - MCP_TRAFFIC_MAX_ENTRIES);
    }
    return item;
  }

  function loadPersistedServers() {
    for (const seed of buildSeedServers()) {
      servers.set(seed.id, seed);
    }
    if (!storage || typeof storage.getItem !== "function") return;
    try {
      const raw = storage.getItem(MCP_SERVERS_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      const list = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.servers)
          ? parsed.servers
          : [];
      for (const item of list) {
        if (!item || typeof item !== "object" || !SERVER_ID_RE.test(String(item.id || ""))) continue;
        if (item.endpoint && !validateMcpUrl(String(item.endpoint)).ok) continue;
        const base = servers.get(item.id) || {};
        servers.set(item.id, {
          ...base,
          ...sanitizeServerRecordForExport({
            ...base,
            ...item,
            state: "disconnected",
            headerKeys: Array.isArray(item.headerKeys) ? item.headerKeys : base.headerKeys || [],
            envKeys: Array.isArray(item.envKeys) ? item.envKeys : base.envKeys || [],
          }),
        });
      }
    } catch {
      // Ignore corrupt localStorage payload and stay on clean defaults.
    }
  }

  function savePersistedServers() {
    if (!storage || typeof storage.setItem !== "function") return false;
    try {
      const payload = {
        version: 1,
        updatedAt: nowMs(),
        servers: [...servers.values()].map(sanitizeServerRecordForExport),
      };
      storage.setItem(MCP_SERVERS_STORAGE_KEY, JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  }

  function loadPersistedPerms() {
    if (!storage || typeof storage.getItem !== "function") return;
    try {
      const raw = storage.getItem(MCP_PERMS_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return;
      for (const sid of Object.keys(parsed)) {
        if (!SERVER_ID_RE.test(sid)) continue;
        const map = parsed[sid];
        if (!map || typeof map !== "object" || Array.isArray(map)) continue;
        const inner = new Map();
        for (const tool of Object.keys(map)) {
          const mode = String(map[tool] || "").toLowerCase();
          if (TOOL_NAME_RE.test(tool) && VALID_PERMISSIONS.includes(mode)) {
            inner.set(tool, mode);
          }
        }
        if (inner.size > 0) perms.set(sid, inner);
      }
    } catch {
      // Ignore corrupt permissions payload.
    }
  }

  function savePersistedPerms() {
    if (!storage || typeof storage.setItem !== "function") return false;
    try {
      const obj = {};
      for (const [sid, inner] of perms.entries()) {
        if (inner.size === 0) continue;
        obj[sid] = {};
        for (const [tool, mode] of inner.entries()) {
          obj[sid][tool] = mode;
        }
      }
      storage.setItem(MCP_PERMS_STORAGE_KEY, JSON.stringify(obj));
      return true;
    } catch {
      return false;
    }
  }

  function getStats() {
    const list = [...servers.values()];
    let connected = 0;
    let totalTools = 0;
    let latencySum = 0;
    let latencyCount = 0;
    for (const s of list) {
      if (s.state === "connected") {
        connected++;
        if (typeof s.latencyMs === "number") {
          latencySum += s.latencyMs;
          latencyCount++;
        }
      }
      totalTools += Array.isArray(s.tools) ? s.tools.length : 0;
    }
    return {
      totalServers: list.length,
      connectedCount: connected,
      totalTools,
      avgLatencyMs: latencyCount > 0 ? Math.round(latencySum / latencyCount) : null,
      hostOs: detectHostOs(),
      daemonOrigin,
      daemonPlatform,
      hasEnrolledToken: Boolean(getEnrolledBearerToken(storage, opts.bearerToken)),
    };
  }

  function emitChanged(reason = "update") {
    const snapshot = {
      reason,
      ts: nowMs(),
      stats: getStats(),
      servers: [...servers.values()].map(sanitizeServerRecordForExport),
    };
    for (const fn of listeners) {
      try {
        fn(snapshot);
      } catch {
        // Isolate listener failures.
      }
    }
    const target = opts.eventTarget || (typeof globalThis.dispatchEvent === "function" ? globalThis : null);
    if (target && typeof target.dispatchEvent === "function" && typeof CustomEvent === "function") {
      try {
        target.dispatchEvent(new CustomEvent(MCP_HUB_EVENT, { detail: snapshot }));
      } catch {
        // Ignore event dispatch errors in restricted environments.
      }
    }
    return snapshot;
  }

  function onChange(fn) {
    if (typeof fn !== "function") return () => {};
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  function setServerState(serverId, nextState, patch = {}) {
    const server = servers.get(serverId);
    if (!server) return null;
    if (!VALID_STATES.includes(nextState)) return server;
    server.state = nextState;
    Object.assign(server, patch);
    savePersistedServers();
    emitChanged("state:" + serverId);
    return sanitizeServerRecordForExport(server);
  }

  function mergePluginServers() {
    const runtime = opts.pluginRuntime || (typeof globalThis.window !== "undefined" ? globalThis.window.CSGPluginRuntime : null);
    if (!runtime || typeof runtime.getActiveMcpServers !== "function") return;
    try {
      const active = runtime.getActiveMcpServers();
      if (!Array.isArray(active)) return;
      for (const entry of active) {
        if (!entry || typeof entry !== "object") continue;
        const id = String(entry.id || entry.name || "").trim();
        if (!SERVER_ID_RE.test(id)) continue;
        if (servers.has(id)) continue;
        const transport = VALID_TRANSPORTS.includes(entry.transport) ? entry.transport : "streamable-http";
        if (entry.url && !validateMcpUrl(String(entry.url)).ok) continue;
        servers.set(
          id,
          sanitizeServerRecordForExport({
            id,
            name: entry.displayName || entry.name || id,
            description: entry.description || "Registered by plugin",
            category: entry.category || "Custom",
            fromPlugin: entry.pluginId || entry.pluginSlug || "plugin",
            transport,
            endpoint: entry.url || entry.endpoint || null,
            command: entry.command || null,
            args: Array.isArray(entry.args) ? entry.args : [],
            state: "disconnected",
            enabled: entry.enabled !== false,
            tools: normalizeToolsList(entry.tools),
          }),
        );
      }
    } catch {
      // Never break hub engine on plugin runtime errors.
    }
  }

  async function doFetch(url, init, customTimeoutMs) {
    const fn = opts.fetchImpl || fetchFn || globalThis.fetch;
    if (typeof fn !== "function") {
      throw new Error("fetch is unavailable");
    }
    const ms = Number.isFinite(customTimeoutMs) ? customTimeoutMs : timeoutMs;
    if (!ms || typeof AbortController !== "function") {
      return fn(url, init);
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ms);
    try {
      return await fn(url, { ...init, signal: init.signal || controller.signal });
    } finally {
      clearTimeout(timer);
    }
  }

  function buildAuthHeadersForUrl(url, serverId, baseHeaders = {}) {
    const headers = { ...baseHeaders };
    const runtimeHdrs = serverId ? runtimeAuthHeaders.get(serverId) : null;
    const enrolledToken = getEnrolledBearerToken(storage, opts.bearerToken);
    const trustedOrigin = isTrustedTokenOrigin(url, { trustedOrigins, pageOrigin });
    const checkedUrl = validateMcpUrl(url);
    let hasAuth = false;
    if (runtimeHdrs && typeof runtimeHdrs === "object") {
      for (const [k, v] of Object.entries(runtimeHdrs)) {
        if (!v || isPlaceholderValue(v)) continue;
        if (/^authorization$/i.test(k)) {
          const isEnrolledSecret = enrolledToken && v.includes(enrolledToken);
          if (isEnrolledSecret && !trustedOrigin) continue;
          if (trustedOrigin || checkedUrl.protocol === "https:") {
            headers[k] = v;
            hasAuth = true;
          }
        } else {
          headers[k] = v;
        }
      }
    }
    return { headers, hasAuth };
  }

  async function sendHttpJsonRpc(server, method, params, callOpts = {}) {
    const targetUrl = callOpts.endpoint || server.endpoint;
    const checked = validateMcpUrl(targetUrl, {
      strictHolywisp: server.id === "holywisp-mcp" && server.transport === "same-origin",
    });
    if (!checked.ok) {
      const err = new Error(checked.error);
      err.code = "EURLBLOCKED";
      throw err;
    }

    const rpcId = rpcSeq++;
    const bodyObj = {
      jsonrpc: "2.0",
      id: rpcId,
      method,
      ...(params !== undefined ? { params } : {}),
    };

    const baseHeaders = {
      "Content-Type": "application/json",
      Accept:
        server.transport === "same-origin"
          ? "application/json"
          : "application/json, text/event-stream",
    };

    const sid = sessionIds.get(server.id);
    if (sid && server.transport === "streamable-http") {
      baseHeaders["Mcp-Session-Id"] = sid;
    }

    const { headers, hasAuth } = buildAuthHeadersForUrl(checked.url, server.id, baseHeaders);

    recordTraffic({
      serverId: server.id,
      direction: "req",
      transport: server.transport,
      method,
      rpcId,
      ok: true,
      payload: { url: checked.url, headers, body: bodyObj },
    });

    const start = nowMs();
    const fetchInit = {
      method: "POST",
      headers,
      body: JSON.stringify(bodyObj),
      redirect: "error",
    };
    if (server.transport === "same-origin") {
      fetchInit.credentials = "same-origin";
    } else if (hasAuth) {
      fetchInit.redirect = "error";
    }

    let res;
    try {
      res = await doFetch(checked.url, fetchInit, callOpts.timeoutMs);
    } catch (error) {
      const latencyMs = nowMs() - start;
      recordTraffic({
        serverId: server.id,
        direction: "err",
        transport: server.transport,
        method,
        rpcId,
        latencyMs,
        ok: false,
        payload: { error: error?.message || String(error) },
      });
      return {
        ok: false,
        id: rpcId,
        latencyMs,
        error: { code: -32001, message: error?.message || "Network error" },
      };
    }

    const latencyMs = nowMs() - start;
    const respSessionId = res.headers?.get?.("mcp-session-id") || res.headers?.get?.("Mcp-Session-Id");
    if (respSessionId && !CONTROL_CHAR_RE.test(respSessionId)) {
      sessionIds.set(server.id, respSessionId.trim());
    }

    if (!res.ok) {
      const authRequired = res.status === 401 || res.status === 403;
      recordTraffic({
        serverId: server.id,
        direction: "err",
        transport: server.transport,
        method,
        rpcId,
        latencyMs,
        status: res.status,
        ok: false,
        payload: { status: res.status, authRequired },
      });
      return {
        ok: false,
        id: rpcId,
        status: res.status,
        authRequired,
        latencyMs,
        error: { code: res.status, message: "HTTP " + res.status },
      };
    }

    const contentType = String(res.headers?.get?.("content-type") || "").toLowerCase();
    let payload = null;
    try {
      if (contentType.includes("text/event-stream")) {
        const text = await res.text();
        payload = parseSseJsonPayload(text);
      } else {
        payload = await res.json();
      }
    } catch {
      payload = null;
    }

    if (!payload || typeof payload !== "object") {
      recordTraffic({
        serverId: server.id,
        direction: "err",
        transport: server.transport,
        method,
        rpcId,
        latencyMs,
        status: res.status,
        ok: false,
        payload: { error: "Invalid JSON-RPC response" },
      });
      return {
        ok: false,
        id: rpcId,
        status: res.status,
        latencyMs,
        error: { code: -32700, message: "Invalid JSON-RPC response" },
      };
    }

    if (payload.error) {
      recordTraffic({
        serverId: server.id,
        direction: "res",
        transport: server.transport,
        method,
        rpcId,
        latencyMs,
        status: res.status,
        ok: false,
        payload,
      });
      return {
        ok: false,
        id: rpcId,
        status: res.status,
        latencyMs,
        error: {
          code: Number(payload.error.code) || -32000,
          message: redactString(String(payload.error.message || "JSON-RPC error")),
        },
      };
    }

    recordTraffic({
      serverId: server.id,
      direction: "res",
      transport: server.transport,
      method,
      rpcId,
      latencyMs,
      status: res.status,
      ok: true,
      payload,
    });

    return {
      ok: true,
      id: rpcId,
      status: res.status,
      latencyMs,
      sessionId: respSessionId || sessionIds.get(server.id) || null,
      result: payload.result !== undefined ? payload.result : null,
    };
  }

  async function discoverLocalDaemon(callOpts = {}) {
    const origin = callOpts.daemonOrigin || daemonOrigin;
    const targetUrl = origin.replace(/\/+$/, "") + MCP_LOCAL_DISCOVER_PATH;
    const checked = validateMcpUrl(targetUrl);
    if (!checked.ok) {
      return { ok: false, state: "error", error: checked.error, servers: [] };
    }

    const headers = { Accept: "application/json" };
    const token = getEnrolledBearerToken(storage, callOpts.token || opts.bearerToken);
    const mayAttach = Boolean(token) && isTrustedTokenOrigin(checked.url, { trustedOrigins, pageOrigin });
    if (mayAttach) {
      headers.Authorization = "Bearer " + token;
    }

    recordTraffic({
      serverId: "darkmatter-daemon",
      direction: "req",
      transport: "daemon",
      method: "local/discover",
      ok: true,
      payload: { url: checked.url, headers },
    });

    const start = nowMs();
    let res;
    try {
      res = await doFetch(
        checked.url,
        { method: "GET", headers, redirect: "error" },
        callOpts.timeoutMs || 2500,
      );
    } catch (error) {
      const latencyMs = nowMs() - start;
      recordTraffic({
        serverId: "darkmatter-daemon",
        direction: "err",
        transport: "daemon",
        method: "local/discover",
        latencyMs,
        ok: false,
        payload: { error: error?.message || "Daemon unreachable" },
      });
      return {
        ok: false,
        state: "needs-daemon",
        needsDaemon: true,
        authRequired: false,
        latencyMs,
        error: "Start darkmatter-daemon to link local MCP servers.",
        servers: [],
      };
    }

    const latencyMs = nowMs() - start;
    if (res.status === 401 || res.status === 403) {
      recordTraffic({
        serverId: "darkmatter-daemon",
        direction: "err",
        transport: "daemon",
        method: "local/discover",
        latencyMs,
        status: res.status,
        ok: false,
        payload: { status: res.status, authRequired: true },
      });
      return {
        ok: false,
        state: "auth-required",
        needsDaemon: false,
        authRequired: true,
        status: res.status,
        latencyMs,
        error: "Enroll this browser with darkmatter-daemon to authorize local MCP calls.",
        servers: [],
      };
    }

    if (!res.ok) {
      return {
        ok: false,
        state: "error",
        status: res.status,
        latencyMs,
        error: "HTTP " + res.status,
        servers: [],
      };
    }

    let payload = null;
    try {
      payload = await res.json();
    } catch {
      return {
        ok: false,
        state: "error",
        latencyMs,
        error: "Invalid JSON from darkmatter-daemon",
        servers: [],
      };
    }

    if (typeof payload?.platform === "string" && ["windows", "linux", "macos"].includes(payload.platform.toLowerCase())) {
      daemonPlatform = payload.platform.toLowerCase();
    }

    const rawList = Array.isArray(payload?.servers)
      ? payload.servers
      : Array.isArray(payload?.connectors)
        ? payload.connectors
        : [];
    const discovered = rawList.map((entry) => ({
      id: String(entry.id || entry.name || "").trim(),
      name: String(entry.name || entry.id || "").trim(),
      transport: String(entry.transport || "stdio"),
      available: entry.available !== false,
      state: typeof entry.state === "string" ? entry.state : undefined,
      pluginDirExists: typeof entry.pluginDirExists === "boolean" ? entry.pluginDirExists : undefined,
      command: entry.command ? String(entry.command).split(/[\\/]/).pop() : null,
    }));

    recordTraffic({
      serverId: "darkmatter-daemon",
      direction: "res",
      transport: "daemon",
      method: "local/discover",
      latencyMs,
      status: res.status,
      ok: true,
      payload: { count: discovered.length, servers: discovered },
    });

    for (const d of discovered) {
      if (!SERVER_ID_RE.test(d.id)) continue;
      if (servers.has(d.id)) {
        const s = servers.get(d.id);
        s.needsDaemon = false;
        s.authRequired = false;
      }
    }
    emitChanged("daemon-discover");

    return {
      ok: true,
      state: "connected",
      needsDaemon: false,
      authRequired: false,
      zeroNag: mayAttach,
      latencyMs,
      servers: discovered,
    };
  }

  async function callLocalDaemon(serverName, method, params, callOpts = {}) {
    if (!SERVER_ID_RE.test(String(serverName || ""))) {
      return {
        ok: false,
        error: { code: -32602, message: "Invalid local MCP server name" },
      };
    }
    const origin = callOpts.daemonOrigin || daemonOrigin;
    const targetUrl = origin.replace(/\/+$/, "") + MCP_LOCAL_CALL_PATH;
    const checked = validateMcpUrl(targetUrl);
    if (!checked.ok) {
      return {
        ok: false,
        error: { code: -32602, message: checked.error },
      };
    }

    const rpcId = rpcSeq++;
    const rpcRequest = {
      jsonrpc: "2.0",
      id: rpcId,
      method,
      ...(params !== undefined ? { params } : {}),
    };
    const headers = {
      "Content-Type": "application/json",
      Accept: "application/json",
      "X-CSG-CSRF": "1",
    };
    const token = getEnrolledBearerToken(storage, callOpts.token || opts.bearerToken);
    if (token && isTrustedTokenOrigin(checked.url, { trustedOrigins, pageOrigin })) {
      headers.Authorization = "Bearer " + token;
    }

    const bodyObj = {
      server: serverName,
      request: rpcRequest,
    };

    recordTraffic({
      serverId: serverName,
      direction: "req",
      transport: "daemon",
      method,
      rpcId,
      ok: true,
      payload: { url: checked.url, headers, body: bodyObj },
    });

    const start = nowMs();
    let res;
    try {
      res = await doFetch(
        checked.url,
        {
          method: "POST",
          headers,
          body: JSON.stringify(bodyObj),
          redirect: "error",
        },
        callOpts.timeoutMs,
      );
    } catch (error) {
      const latencyMs = nowMs() - start;
      recordTraffic({
        serverId: serverName,
        direction: "err",
        transport: "daemon",
        method,
        rpcId,
        latencyMs,
        ok: false,
        payload: { error: error?.message || "Daemon unreachable" },
      });
      return {
        ok: false,
        id: rpcId,
        needsDaemon: true,
        latencyMs,
        error: { code: -32001, message: "darkmatter-daemon unreachable on " + origin },
      };
    }

    const latencyMs = nowMs() - start;
    if (res.status === 401 || res.status === 403) {
      recordTraffic({
        serverId: serverName,
        direction: "err",
        transport: "daemon",
        method,
        rpcId,
        latencyMs,
        status: res.status,
        ok: false,
        payload: { status: res.status, authRequired: true },
      });
      return {
        ok: false,
        id: rpcId,
        status: res.status,
        authRequired: true,
        latencyMs,
        error: { code: res.status, message: "Authentication required for darkmatter-daemon" },
      };
    }

    if (!res.ok) {
      return {
        ok: false,
        id: rpcId,
        status: res.status,
        latencyMs,
        error: { code: res.status, message: "HTTP " + res.status },
      };
    }

    let raw = null;
    try {
      raw = await res.json();
    } catch {
      return {
        ok: false,
        id: rpcId,
        latencyMs,
        error: { code: -32700, message: "Invalid JSON-RPC response from daemon" },
      };
    }

    const payload = raw && typeof raw.response === "object" && raw.response !== null ? raw.response : raw;
    if (payload && payload.error) {
      recordTraffic({
        serverId: serverName,
        direction: "res",
        transport: "daemon",
        method,
        rpcId,
        latencyMs,
        status: res.status,
        ok: false,
        payload,
      });
      return {
        ok: false,
        id: rpcId,
        status: res.status,
        latencyMs,
        error: {
          code: Number(payload.error.code) || -32000,
          message: redactString(String(payload.error.message || "JSON-RPC error")),
        },
      };
    }

    recordTraffic({
      serverId: serverName,
      direction: "res",
      transport: "daemon",
      method,
      rpcId,
      latencyMs,
      status: res.status,
      ok: true,
      payload,
    });

    return {
      ok: true,
      id: rpcId,
      status: res.status,
      latencyMs,
      result: payload ? (payload.result !== undefined ? payload.result : null) : null,
    };
  }

  async function rpc(serverId, method, params, callOpts = {}) {
    const server = servers.get(serverId);
    if (!server) {
      return { ok: false, error: { code: -32602, message: "Unknown MCP server: " + serverId } };
    }
    if (server.transport === "stdio" || server.transport === "daemon") {
      return callLocalDaemon(server.id, method, params, callOpts);
    }
    if (server.transport === "sse" && !server.endpoint) {
      return { ok: false, error: { code: -32602, message: "SSE endpoint is not configured" } };
    }
    return sendHttpJsonRpc(server, method, params, callOpts);
  }

  async function connect(serverId, callOpts = {}) {
    const server = servers.get(serverId);
    if (!server) {
      return { ok: false, error: "Unknown MCP server: " + serverId };
    }
    setServerState(serverId, "probing", { lastError: null, needsDaemon: false, authRequired: false });

    if (server.transport === "stdio" || server.transport === "daemon") {
      const disc = await discoverLocalDaemon(callOpts);
      if (!disc.ok) {
        const attempts = (server.retryAttempts || 0) + 1;
        setServerState(serverId, disc.state || "error", {
          needsDaemon: Boolean(disc.needsDaemon),
          authRequired: Boolean(disc.authRequired),
          lastError: disc.error,
          retryAttempts: attempts,
          nextRetryMs: computeBackoffMs(attempts),
        });
        return disc;
      }
    }

    setServerState(serverId, "connecting");
    const initRes = await rpc(
      serverId,
      "initialize",
      {
        protocolVersion: MCP_PROTOCOL_VERSION,
        capabilities: { tools: {}, resources: {}, prompts: {} },
        clientInfo: { name: "darkmatter-mcp-hub", version: "1.0.0" },
      },
      callOpts,
    );

    if (!initRes.ok) {
      const nextState = initRes.needsDaemon
        ? "needs-daemon"
        : initRes.authRequired
          ? "auth-required"
          : "error";
      const attempts = (server.retryAttempts || 0) + 1;
      setServerState(serverId, nextState, {
        needsDaemon: Boolean(initRes.needsDaemon),
        authRequired: Boolean(initRes.authRequired),
        latencyMs: initRes.latencyMs || null,
        lastError: initRes.error?.message || "Connection failed",
        retryAttempts: attempts,
        nextRetryMs: computeBackoffMs(attempts),
      });
      return initRes;
    }

    const toolsRes = await rpc(serverId, "tools/list", {}, callOpts);
    const updatedTools =
      toolsRes.ok && Array.isArray(toolsRes.result?.tools)
        ? normalizeToolsList(toolsRes.result.tools)
        : server.tools;
    const toolsError = toolsRes.ok ? null : (toolsRes.error?.message || "tools/list failed");

    setServerState(serverId, "connected", {
      enabled: true,
      latencyMs: initRes.latencyMs || toolsRes.latencyMs || null,
      lastConnectedAt: nowMs(),
      lastError: toolsError,
      needsDaemon: false,
      authRequired: false,
      protocolVersion: initRes.result?.protocolVersion || MCP_PROTOCOL_VERSION,
      serverInfo: initRes.result?.serverInfo || null,
      tools: updatedTools,
      retryAttempts: 0,
      nextRetryMs: 0,
    });

    return {
      ok: true,
      server: getServer(serverId),
      sessionId: initRes.sessionId || null,
      tools: updatedTools,
      toolsOk: Boolean(toolsRes.ok),
      toolsError,
    };
  }

  function disconnect(serverId) {
    const server = servers.get(serverId);
    if (!server) return null;
    sessionIds.delete(serverId);
    runtimeAuthHeaders.delete(serverId);
    return setServerState(serverId, "disconnected", {
      enabled: false,
      latencyMs: null,
      retryAttempts: 0,
      nextRetryMs: 0,
    });
  }

  async function restart(serverId, callOpts = {}) {
    disconnect(serverId);
    setServerState(serverId, "reconnecting");
    return connect(serverId, callOpts);
  }

  async function ping(serverId, callOpts = {}) {
    const res = await rpc(serverId, "ping", {}, callOpts);
    if (res.ok) {
      setServerState(serverId, "connected", {
        latencyMs: res.latencyMs,
        lastError: null,
        lastConnectedAt: nowMs(),
      });
    } else if (res.authRequired) {
      setServerState(serverId, "auth-required", { authRequired: true, lastError: res.error?.message });
    } else if (res.needsDaemon) {
      setServerState(serverId, "needs-daemon", { needsDaemon: true, lastError: res.error?.message });
    } else {
      setServerState(serverId, "error", { lastError: res.error?.message || "Ping failed" });
    }
    return res;
  }

  async function refreshTools(serverId, callOpts = {}) {
    const res = await rpc(serverId, "tools/list", {}, callOpts);
    if (res.ok) {
      const tools = normalizeToolsList(res.result?.tools);
      const s = servers.get(serverId);
      if (s) {
        s.tools = tools;
        s.latencyMs = res.latencyMs;
        savePersistedServers();
        emitChanged("tools:" + serverId);
      }
      return { ok: true, tools, latencyMs: res.latencyMs };
    }
    return res;
  }

  async function listResources(serverId, callOpts = {}) {
    const res = await rpc(serverId, "resources/list", {}, callOpts);
    if (res.ok && Array.isArray(res.result?.resources)) {
      const s = servers.get(serverId);
      if (s) {
        s.resources = res.result.resources.map((r) => ({ ...r }));
        savePersistedServers();
        emitChanged("resources:" + serverId);
      }
    }
    return res;
  }

  async function listPrompts(serverId, callOpts = {}) {
    const res = await rpc(serverId, "prompts/list", {}, callOpts);
    if (res.ok && Array.isArray(res.result?.prompts)) {
      const s = servers.get(serverId);
      if (s) {
        s.prompts = res.result.prompts.map((p) => ({ ...p }));
        savePersistedServers();
        emitChanged("prompts:" + serverId);
      }
    }
    return res;
  }

  function getToolPermission(serverId, toolName) {
    const inner = perms.get(serverId);
    if (!inner) return "ask";
    return inner.get(toolName) || "ask";
  }

  function setToolPermission(serverId, toolName, mode) {
    if (!SERVER_ID_RE.test(String(serverId || ""))) {
      throw new Error("Invalid server id");
    }
    if (!TOOL_NAME_RE.test(String(toolName || ""))) {
      throw new Error("Invalid tool name");
    }
    const cleanMode = String(mode || "").trim().toLowerCase();
    if (!VALID_PERMISSIONS.includes(cleanMode)) {
      throw new Error("Permission must be one of: allow, ask, deny");
    }
    let inner = perms.get(serverId);
    if (!inner) {
      inner = new Map();
      perms.set(serverId, inner);
    }
    inner.set(toolName, cleanMode);
    savePersistedPerms();
    emitChanged("perm:" + serverId);
    return cleanMode;
  }

  function getServerPermissions(serverId) {
    const inner = perms.get(serverId);
    if (!inner) return {};
    const out = {};
    for (const [tool, mode] of inner.entries()) {
      out[tool] = mode;
    }
    return out;
  }

  function resetServerPermissions(serverId) {
    perms.delete(serverId);
    savePersistedPerms();
    emitChanged("perm-reset:" + serverId);
  }

  async function callTool(serverId, toolName, args = {}, callOpts = {}) {
    if (!TOOL_NAME_RE.test(String(toolName || ""))) {
      return { ok: false, error: { code: -32602, message: "Invalid MCP tool name" } };
    }
    const perm = getToolPermission(serverId, toolName);
    if (perm === "deny") {
      return {
        ok: false,
        denied: true,
        permission: "deny",
        error: { code: 403, message: `Tool "${toolName}" is denied by permission policy` },
      };
    }
    if (perm === "ask" && callOpts.requireApproval === true && callOpts.approved !== true) {
      return {
        ok: false,
        needsApproval: true,
        permission: "ask",
        error: { code: 409, message: `Tool "${toolName}" requires approval before execution` },
      };
    }
    const cleanArgs = args && typeof args === "object" && !Array.isArray(args) ? args : {};
    return rpc(serverId, "tools/call", { name: toolName, arguments: cleanArgs }, callOpts);
  }

  function setRuntimeAuthHeaders(serverId, headersObj) {
    if (!SERVER_ID_RE.test(String(serverId || ""))) {
      throw new Error("Invalid server id");
    }
    if (!headersObj || typeof headersObj !== "object") {
      runtimeAuthHeaders.delete(serverId);
      const s = servers.get(serverId);
      if (s) s.hasAuthHeader = false;
      return;
    }
    const clean = {};
    for (const [k, v] of Object.entries(headersObj)) {
      if (typeof v !== "string" || !v.trim() || CONTROL_CHAR_RE.test(v)) continue;
      if (!/^[a-zA-Z0-9-]+$/.test(k)) continue;
      clean[k] = v.trim();
    }
    runtimeAuthHeaders.set(serverId, clean);
    const s = servers.get(serverId);
    if (s) {
      s.headerKeys = [...new Set([...(s.headerKeys || []), ...Object.keys(clean)])];
      s.hasAuthHeader = Object.keys(clean).some((k) => SECRET_KEY_RE.test(k));
      savePersistedServers();
      emitChanged("auth:" + serverId);
    }
  }

  function addCustomServer(spec, addOpts = {}) {
    if (!spec || typeof spec !== "object") {
      return { ok: false, error: "Server specification must be an object" };
    }
    const id = String(spec.id || "").trim();
    if (!SERVER_ID_RE.test(id)) {
      return { ok: false, error: "Invalid server id (use alphanumeric, ., _, -; max 64 chars)" };
    }
    const transport = VALID_TRANSPORTS.includes(spec.transport) ? spec.transport : inferTransportFromEntry(spec);
    if (!VALID_TRANSPORTS.includes(transport)) {
      return { ok: false, error: "Unsupported or missing transport" };
    }

    let endpoint = null;
    if (transport === "streamable-http" || transport === "same-origin" || transport === "sse") {
      const checked = validateMcpUrl(spec.endpoint || spec.url || "");
      if (!checked.ok) {
        return { ok: false, error: checked.error };
      }
      endpoint = checked.url;
    }

    const command = spec.command ? String(spec.command).trim() : null;
    if (command && CONTROL_CHAR_RE.test(command)) {
      return { ok: false, error: "Invalid characters in command" };
    }
    const args = Array.isArray(spec.args)
      ? spec.args.map((a) => String(a)).filter((a) => !CONTROL_CHAR_RE.test(a))
      : [];

    const existing = servers.get(id);
    const record = sanitizeServerRecordForExport({
      ...(existing || {}),
      id,
      name: String(spec.name || spec.displayName || existing?.name || id).trim(),
      shortName: String(spec.shortName || spec.name || id).trim().slice(0, 24),
      description: String(spec.description || existing?.description || "Custom MCP server").trim(),
      category: String(spec.category || existing?.category || "Custom").trim(),
      iconKey: spec.iconKey || existing?.iconKey || "plug",
      accent: spec.accent || existing?.accent || "#d6006c",
      featured: Boolean(existing?.featured || spec.featured),
      isCustom: !getConnector(id),
      transport,
      endpoint,
      sseUrl: transport === "sse" ? endpoint : spec.sseUrl || null,
      command,
      args,
      state: existing?.state || "disconnected",
      enabled: spec.enabled !== false,
      envKeys: Array.isArray(spec.envKeys) ? spec.envKeys : [],
      headerKeys: Array.isArray(spec.headerKeys) ? spec.headerKeys : [],
      hasSecretEnv: Boolean(spec.hasSecretEnv),
      hasAuthHeader: Boolean(spec.hasAuthHeader),
    });

    servers.set(id, record);
    if (addOpts.headers && typeof addOpts.headers === "object") {
      setRuntimeAuthHeaders(id, addOpts.headers);
    }
    savePersistedServers();
    emitChanged("add:" + id);
    return { ok: true, server: record };
  }

  function removeServer(serverId) {
    if (!servers.has(serverId)) return false;
    sessionIds.delete(serverId);
    runtimeAuthHeaders.delete(serverId);
    perms.delete(serverId);
    servers.delete(serverId);
    savePersistedServers();
    savePersistedPerms();
    emitChanged("remove:" + serverId);
    return true;
  }

  function importMcpConfigJson(textOrObj, importOpts = {}) {
    let parsed = textOrObj;
    if (typeof textOrObj === "string") {
      try {
        parsed = JSON.parse(textOrObj);
      } catch {
        return { ok: false, imported: [], rejected: [], warnings: [], error: "Invalid JSON" };
      }
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { ok: false, imported: [], rejected: [], warnings: [], error: "Config must be a JSON object" };
    }
    const map = parsed.mcpServers;
    if (!map || typeof map !== "object" || Array.isArray(map)) {
      return {
        ok: false,
        imported: [],
        rejected: [],
        warnings: [],
        error: 'Expected {"mcpServers": { ... }} format',
      };
    }

    const imported = [];
    const rejected = [];
    const warnings = [];

    for (const [rawId, entry] of Object.entries(map)) {
      const id = String(rawId || "").trim();
      if (!SERVER_ID_RE.test(id)) {
        rejected.push({ id, error: "Invalid server id" });
        continue;
      }
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
        rejected.push({ id, error: "Entry must be an object" });
        continue;
      }

      const transport = inferTransportFromEntry(entry);
      if (!transport) {
        rejected.push({ id, error: "Cannot determine transport (expected url or command)" });
        continue;
      }

      const envKeys = [];
      let hasSecretEnv = false;
      if (entry.env && typeof entry.env === "object" && !Array.isArray(entry.env)) {
        for (const [k, v] of Object.entries(entry.env)) {
          envKeys.push(k);
          if (SECRET_KEY_RE.test(k) && typeof v === "string" && v && !isPlaceholderValue(v)) {
            hasSecretEnv = true;
            warnings.push(`Redacted secret env "${k}" on "${id}" (not persisted in browser storage).`);
          } else if (SECRET_KEY_RE.test(k)) {
            hasSecretEnv = true;
          }
        }
      }

      const headerKeys = [];
      const nonPlaceholderHeaders = {};
      let hasAuthHeader = false;
      if (entry.headers && typeof entry.headers === "object" && !Array.isArray(entry.headers)) {
        for (const [k, v] of Object.entries(entry.headers)) {
          headerKeys.push(k);
          if (SECRET_KEY_RE.test(k)) {
            hasAuthHeader = true;
            if (typeof v === "string" && v && !isPlaceholderValue(v)) {
              warnings.push(`Redacted secret header "${k}" on "${id}" (not persisted in logs or storage).`);
              if (importOpts.keepRuntimeAuth === true) {
                nonPlaceholderHeaders[k] = v;
              }
            }
          } else if (typeof v === "string" && v && !isPlaceholderValue(v)) {
            nonPlaceholderHeaders[k] = v;
          }
        }
      }

      const res = addCustomServer(
        {
          id,
          name: entry.name || entry.displayName || id,
          description: entry.description || "Imported from mcp_config.json",
          category: getConnector(id)?.category || entry.category || "Custom",
          transport,
          endpoint: entry.url || entry.endpoint || null,
          command: entry.command || null,
          args: Array.isArray(entry.args) ? entry.args : [],
          envKeys,
          headerKeys,
          hasSecretEnv,
          hasAuthHeader,
        },
        {
          headers: Object.keys(nonPlaceholderHeaders).length > 0 ? nonPlaceholderHeaders : undefined,
        },
      );

      if (!res.ok) {
        rejected.push({ id, error: res.error });
        continue;
      }

      recordTraffic({
        serverId: id,
        direction: "event",
        transport,
        method: "config/import",
        ok: true,
        payload: {
          id,
          transport,
          endpoint: res.server.endpoint || undefined,
          command: res.server.command || undefined,
          env: entry.env || undefined,
          headers: entry.headers || undefined,
        },
      });

      imported.push(res.server);
    }

    return {
      ok: rejected.length === 0 || imported.length > 0,
      imported,
      rejected,
      warnings,
    };
  }

  async function refreshAll(callOpts = {}) {
    mergePluginServers();
    const enabled = [...servers.values()].filter((s) => s.enabled);
    const results = await Promise.all(enabled.map((s) => connect(s.id, callOpts)));
    return {
      ok: results.every((r) => r && r.ok),
      stats: getStats(),
      results,
    };
  }

  function listServers() {
    mergePluginServers();
    return [...servers.values()].map(sanitizeServerRecordForExport);
  }

  function getServer(serverId) {
    mergePluginServers();
    const s = servers.get(serverId);
    return s ? sanitizeServerRecordForExport(s) : null;
  }

  function exportServers() {
    return {
      version: 1,
      exportedAt: nowMs(),
      servers: listServers(),
    };
  }

  function getTrafficLog(filter = {}) {
    const f = filter && typeof filter === "object" ? filter : {};
    let list = traffic;
    if (f.serverId) list = list.filter((e) => e.serverId === f.serverId);
    if (f.direction) list = list.filter((e) => e.direction === f.direction);
    const limit = Number.isFinite(f.limit) && f.limit > 0 ? Math.min(f.limit, MCP_TRAFFIC_MAX_ENTRIES) : MCP_TRAFFIC_MAX_ENTRIES;
    return list.slice(-limit).map((e) => ({ ...e }));
  }

  function clearTrafficLog(serverId) {
    if (!serverId) {
      traffic.length = 0;
      return;
    }
    for (let i = traffic.length - 1; i >= 0; i--) {
      if (traffic[i].serverId === serverId) traffic.splice(i, 1);
    }
  }

  loadPersistedServers();
  loadPersistedPerms();
  mergePluginServers();

  return Object.freeze({
    MCP_SERVERS_STORAGE_KEY,
    MCP_PERMS_STORAGE_KEY,
    MCP_HUB_EVENT,
    MCP_PROTOCOL_VERSION,
    MCP_TRAFFIC_MAX_ENTRIES,
    listServers,
    getServer,
    exportServers,
    getStats,
    onChange,
    connect,
    disconnect,
    restart,
    ping,
    refreshTools,
    refreshAll,
    callTool,
    listResources,
    listPrompts,
    rpc,
    discoverLocalDaemon,
    callLocalDaemon,
    addCustomServer,
    removeServer,
    setRuntimeAuthHeaders,
    importMcpConfigJson,
    getToolPermission,
    setToolPermission,
    getServerPermissions,
    resetServerPermissions,
    getTrafficLog,
    clearTrafficLog,
    validateMcpUrl,
    isTrustedTokenOrigin,
    redactSecrets,
    getRecoveryCopy,
  });
}

export const mcpHubEngine = createMcpHubEngine();

export const CSGMcpHubEngine = Object.freeze({
  ...mcpHubEngine,
  createMcpHubEngine,
});

if (typeof window !== "undefined") {
  window.CSGMcpHubEngine = CSGMcpHubEngine;
}

export default CSGMcpHubEngine;
