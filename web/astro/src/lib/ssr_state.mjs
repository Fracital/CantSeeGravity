import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { renderWaitingStatusHtml, renderArtifactCardHtml } from "../components/chat_status_card.mjs";
import { renderActiveChatHtmlBridge, encodeChatSsrBinary } from "./ssr_chat_bridge.mjs";
import {
  encodeTabstripHeaderState,
  renderPinnedTabsHtml as renderComponentPinnedTabsHtml,
  renderHeaderHtml,
} from "../components/tabstrip_header.mjs";
import {
  encodeSidebarStateBinary,
  renderProjectsSectionHtml,
  renderConversationsSectionHtml,
  renderSshFooterHtml,
} from "../components/sidebar_shell.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SHELL_HTML_CANDIDATES = [
  process.env.CSG_SHELL_HTML || "",
  path.resolve(__dirname, "./shell.html"),
  path.resolve(__dirname, "../web/index.html"),
  path.resolve(__dirname, "../../../../dist/web/index.html"),
  path.resolve(__dirname, "../../../ui/shell/index.html"),
].filter(Boolean);

export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob: https://js.puter.com https://*.puter.com https://static.cloudflareinsights.com",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  "img-src 'self' data: blob: https:",
  "media-src 'self' data: blob: https:",
  "connect-src 'self' data: blob: https: wss: http://127.0.0.1:* ws://127.0.0.1:* http://localhost:* ws://localhost:*",
  "worker-src 'self' blob:",
  "frame-src 'self' blob: https:",
  "frame-ancestors 'self' https://elektron-389.pages.dev https://*.elektron-389.pages.dev https://elektron-app.pages.dev https://*.elektron-app.pages.dev",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

export const NO_STORE_HEADERS = Object.freeze({
  "Cache-Control": "private, no-store, no-cache, must-revalidate, max-age=0",
  "Pragma": "no-cache",
  "Expires": "0",
  "Vary": "Cookie, Authorization",
  "Surrogate-Control": "no-store",
  "CDN-Cache-Control": "no-store",
  "Content-Security-Policy": CONTENT_SECURITY_POLICY,
  "Cross-Origin-Resource-Policy": "same-origin",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
  "Permissions-Policy": "camera=(), geolocation=()",
});

const SECRET_KEY_RE = /(token|secret|cookie|password|passwd|api[_-]?key|csrf|sync[_-]?words?|oauth|credential|private[_-]?key|session[_-]?id|^authorization$)/i;
const PRIVATE_PATH_INLINE_RE = /(?:file:\/\/)?\/(?:home|Users|root)\/[^\s"'`<>)}\]]+/g;
const SECRET_VALUE_INLINE_RE = /\b(?:Bearer\s+[A-Za-z0-9._~+/=-]{16,}|ya29\.[A-Za-z0-9._-]{16,}|AIza[0-9A-Za-z_-]{20,}|sk-ant-[A-Za-z0-9_-]{16,}|sk-[A-Za-z0-9_-]{20,}|gh[po]_[A-Za-z0-9]{20,}|csgdt_[A-Za-z0-9._-]{12,})/g;

export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function sanitizeSsrValue(val) {
  if (val === null || val === undefined) return val;
  if (typeof val === "string") {
    return val
      .replace(PRIVATE_PATH_INLINE_RE, "[redacted-path]")
      .replace(SECRET_VALUE_INLINE_RE, "[redacted-token]");
  }
  if (Array.isArray(val)) return val.map(sanitizeSsrValue);
  if (typeof val === "object") {
    const out = {};
    for (const [k, v] of Object.entries(val)) {
      if (SECRET_KEY_RE.test(k)) continue;
      if (k === "path" || k === "folder_uri" || k === "workspace" || k === "workspace_uris") continue;
      out[k] = sanitizeSsrValue(v);
    }
    return out;
  }
  return val;
}

const DEFAULT_SSR_HMAC_KEY_PATH = "/var/lib/cantseegravity/ssr_hmac.key";
const SSR_SESSION_TTL_SEC = 30 * 24 * 60 * 60;
let cachedSsrHmacKey = null;

function isPrivateStat(st, uid) {
  if (!st || st.isSymbolicLink()) return false;
  if (typeof uid === "number" && st.uid !== uid) return false;
  return (st.mode & 0o077) === 0;
}

function isPrivateKeyDir(dirPath, uid) {
  const resolved = path.resolve(dirPath);
  if (resolved === "/tmp" || resolved === "/var/tmp") return false;
  try {
    const st = fs.lstatSync(resolved);
    return st.isDirectory() && isPrivateStat(st, uid);
  } catch {
    return false;
  }
}

function readPrivateHmacKey(keyPath, uid) {
  try {
    const st = fs.lstatSync(keyPath);
    if (!st.isFile() || !isPrivateStat(st, uid)) return null;
    const flags = fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0);
    const fd = fs.openSync(keyPath, flags);
    try {
      const fst = fs.fstatSync(fd);
      if (!fst.isFile() || !isPrivateStat(fst, uid)) return null;
      if (fst.dev !== st.dev || fst.ino !== st.ino) return null;
      const buf = fs.readFileSync(fd);
      return buf.length >= 32 ? buf : null;
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    return null;
  }
}

function getSsrHmacKey() {
  if (cachedSsrHmacKey) return cachedSsrHmacKey;
  const envKey = String(process.env.CSG_SSR_HMAC_KEY || "").trim();
  if (envKey) {
    cachedSsrHmacKey = Buffer.from(envKey, "utf8");
    return cachedSsrHmacKey;
  }
  const fresh = crypto.randomBytes(32);
  const keyPath = String(process.env.CSG_SSR_HMAC_KEY_PATH || "").trim() || DEFAULT_SSR_HMAC_KEY_PATH;
  const uid = typeof process.getuid === "function" ? process.getuid() : null;
  if (!path.isAbsolute(keyPath) || !isPrivateKeyDir(path.dirname(keyPath), uid)) {
    /* Refuse /tmp or shared/symlinked dirs; fail closed to ephemeral CSPRNG key in memory. */
    cachedSsrHmacKey = fresh;
    return cachedSsrHmacKey;
  }
  const existing = readPrivateHmacKey(keyPath, uid);
  if (existing) {
    cachedSsrHmacKey = existing;
    return cachedSsrHmacKey;
  }
  try {
    const flags = fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL | (fs.constants.O_NOFOLLOW || 0);
    const fd = fs.openSync(keyPath, flags, 0o600);
    try {
      fs.writeSync(fd, fresh);
    } finally {
      fs.closeSync(fd);
    }
    try { fs.chmodSync(keyPath, 0o600); } catch {}
    cachedSsrHmacKey = fresh;
    return cachedSsrHmacKey;
  } catch (err) {
    if (err && err.code === "EEXIST") {
      const raced = readPrivateHmacKey(keyPath, uid);
      if (raced) {
        cachedSsrHmacKey = raced;
        return cachedSsrHmacKey;
      }
    }
    /* Fail closed on disk: do not fall back to non-exclusive writes or unverified files. */
    cachedSsrHmacKey = fresh;
    return cachedSsrHmacKey;
  }
}

export function mintSsrSessionCookie(nowSec = Math.floor(Date.now() / 1000)) {
  const ts = String(Math.floor(Number(nowSec) || Math.floor(Date.now() / 1000)));
  const sig = crypto.createHmac("sha256", getSsrHmacKey()).update(ts).digest("hex");
  return `${ts}.${sig}`;
}

export function verifySsrSessionCookie(cookieHeader, nowSec = Math.floor(Date.now() / 1000)) {
  if (!cookieHeader || typeof cookieHeader !== "string") return false;
  const m = cookieHeader.match(/(?:^|;\s*)(?:__Host-)?csg_session=(\d{9,12})\.([0-9a-f]{64})(?:$|;\s*)/i);
  if (!m) return false;
  const tsStr = m[1];
  const gotHex = m[2].toLowerCase();
  const ts = Number(tsStr);
  if (!Number.isFinite(ts)) return false;
  if (ts < nowSec - SSR_SESSION_TTL_SEC || ts > nowSec + 300) return false;
  const expHex = crypto.createHmac("sha256", getSsrHmacKey()).update(tsStr).digest("hex");
  const gotBuf = Buffer.from(gotHex, "utf8");
  const expBuf = Buffer.from(expHex, "utf8");
  if (gotBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(gotBuf, expBuf);
}

function extractForwardAuthHeaders(reqOrHeaders) {
  if (!reqOrHeaders) return {};
  let cookie = "";
  let auth = "";
  if (typeof reqOrHeaders.get === "function") {
    cookie = reqOrHeaders.get("cookie") || "";
    auth = reqOrHeaders.get("authorization") || "";
  } else {
    const h = reqOrHeaders.headers || reqOrHeaders;
    cookie = String(h.cookie || h.Cookie || "");
    auth = String(h.authorization || h.Authorization || "");
  }
  const fwdHeaders = {};
  if (cookie) fwdHeaders.Cookie = cookie;
  if (auth) fwdHeaders.Authorization = auth;
  return fwdHeaders;
}

export async function verifyRequestAuth(reqOrHeaders, verifyBaseUrl = process.env.CSG_AUTH_VERIFY_URL || "http://127.0.0.1:23103") {
  if (!reqOrHeaders) return false;
  const fwdHeaders = extractForwardAuthHeaders(reqOrHeaders);
  const cookie = fwdHeaders.Cookie || "";
  const auth = fwdHeaders.Authorization || "";
  if (cookie && verifySsrSessionCookie(cookie)) {
    return true;
  }
  const hasBearer = /^Bearer\s+[A-Za-z0-9._-]{16,}$/i.test(auth.trim());
  if (!hasBearer) return false;

  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 800);
  try {
    const res = await fetch(`${verifyBaseUrl}/api/mcp/holywisp/tools`, {
      method: "GET",
      headers: { Authorization: auth },
      signal: ac.signal,
    });
    try { await res.body?.cancel(); } catch {}
    return res.status === 200;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export function isRequestAuthenticated(reqOrHeaders) {
  if (!reqOrHeaders) return false;
  let cookie = "";
  if (typeof reqOrHeaders.get === "function") {
    cookie = reqOrHeaders.get("cookie") || "";
  } else {
    const h = reqOrHeaders.headers || reqOrHeaders;
    cookie = String(h.cookie || h.Cookie || "");
  }
  return cookie ? verifySsrSessionCookie(cookie) : false;
}

export function parseLastConvCookie(reqOrHeaders) {
  if (!reqOrHeaders) return "";
  let cookie = "";
  if (typeof reqOrHeaders.get === "function") {
    cookie = reqOrHeaders.get("cookie") || "";
  } else {
    const h = reqOrHeaders.headers || reqOrHeaders;
    cookie = String(h.cookie || h.Cookie || "");
  }
  const m =
    cookie.match(/(?:^|;\s*)csg_active_conv=([^;\s]+)/) ||
    cookie.match(/(?:^|;\s*)csg_last_conv=([^;\s]+)/);
  if (!m) return "";
  let val = "";
  try {
    val = decodeURIComponent(m[1]).trim();
  } catch {
    return "";
  }
  return /^[0-9a-f-]{8,64}$/i.test(val) ? val : "";
}

export function anonymousSsrState() {
  return {
    ssr: true,
    authenticated: false,
    fetched_ms: 0,
    active_conversation_id: "",
    activeConversationId: "",
    pinned: [],
    projects: [],
    conversations: [],
    models: [],
    active_chat: { turns: [], status: "idle", last_seq: 0 },
  };
}

export function formatRelativeAge(raw) {
  const ms = parseTimestampMs(raw);
  if (!ms) return "";
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return "now";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h`;
  return `${Math.floor(diffSec / 86400)}d`;
}

export function formatRelativeTime(raw, nowMs = Date.now()) {
  const ms = parseTimestampMs(raw);
  if (!ms) return "";
  const diffSec = Math.max(0, Math.floor((nowMs - ms) / 1000));
  if (diffSec < 60) return "just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;
  const diffMo = Math.floor(diffDay / 30);
  if (diffMo < 12) return `${diffMo}mo ago`;
  return `${Math.floor(diffDay / 365)}y ago`;
}

async function fetchJsonFast(url, timeoutMs = 1200, fwdHeaders = null) {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const fetchOpts = { signal: ac.signal };
    if (fwdHeaders && Object.keys(fwdHeaders).length > 0) {
      fetchOpts.headers = fwdHeaders;
    }
    const res = await fetch(url, fetchOpts);
    if (!res.ok) {
      try { await res.body?.cancel(); } catch {}
      return null;
    }
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchActiveTurns(baseUrl, convId, limit = 60, timeoutMs = 1500, fwdHeaders = null) {
  if (!convId || !/^[a-zA-Z0-9_-]+$/.test(convId)) return { turns: [], status: "idle", last_seq: 0 };
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const fetchOpts = { signal: ac.signal };
    if (fwdHeaders && Object.keys(fwdHeaders).length > 0) {
      fetchOpts.headers = fwdHeaders;
    }
    const res = await fetch(
      `${baseUrl}/api/conversations/stream?id=${encodeURIComponent(convId)}&limit=${limit}`,
      fetchOpts
    );
    if (!res.ok) {
      try { await res.body?.cancel(); } catch {}
      return { turns: [], status: "idle", last_seq: 0 };
    }
    const text = await res.text();
    const turns = [];
    let status = "idle";
    let lastSeq = 0;
    for (const block of text.split(/\r?\n\r?\n+/)) {
      const evM = block.match(/^event:\s*(.+)$/m);
      const dtM = block.match(/^data:\s*(.+)$/m);
      if (!evM || !dtM) continue;
      try {
        const obj = JSON.parse(dtM[1]);
        if (evM[1] === "turn") {
          const sanitized = sanitizeSsrValue(obj);
          turns.push(sanitized);
          const tSeq = Number(sanitized?.seq ?? sanitized?.step_index ?? 0);
          if (tSeq > lastSeq) lastSeq = tSeq;
        }
        if (evM[1] === "done") {
          status = obj.status || status;
          lastSeq = obj.last_seq || lastSeq;
        }
      } catch {}
    }
    return { turns, status, last_seq: lastSeq };
  } catch {
    return { turns: [], status: "idle", last_seq: 0 };
  } finally {
    clearTimeout(timer);
  }
}

const LIL_XAN_ID = "cc2d7e88-3b3b-467b-84ff-d5587c44944c";

function isLilXanTab(p) {
  if (!p) return false;
  const rawId = String(p.conversation_id || p.id || "").trim().toLowerCase();
  if (rawId === LIL_XAN_ID) return true;
  return String(p.title || "").trim().toLowerCase() === "lil xan";
}

function parseTimestampMs(raw) {
  if (!raw) return 0;
  if (typeof raw === "number") {
    if (!Number.isFinite(raw) || raw <= 0) return 0;
    return raw < 1e12 ? raw * 1000 : raw;
  }
  const num = Number(raw);
  if (Number.isFinite(num) && num > 1e8) {
    return num < 1e12 ? num * 1000 : num;
  }
  const normalized = String(raw).trim().replace(" ", "T").replace(/(\.\d{3})\d+/, "$1");
  const parsed = Date.parse(normalized);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function pinnedRecencyMs(p) {
  if (!p) return 0;
  return (
    parseTimestampMs(p.updated_at) ||
    parseTimestampMs(p.last_modified_time) ||
    parseTimestampMs(p.last_user_view_time) ||
    parseTimestampMs(p.updatedAt) ||
    parseTimestampMs(p.lastModifiedTime) ||
    parseTimestampMs(p.lastUserViewTime) ||
    parseTimestampMs(p.created_at) ||
    parseTimestampMs(p.createdTime) ||
    0
  );
}

export function sortPinnedWithLilXanFirst(pinned) {
  if (!Array.isArray(pinned) || pinned.length <= 1) return Array.isArray(pinned) ? pinned : [];
  const head = [];
  const rest = [];
  for (let i = 0; i < pinned.length; i++) {
    const p = pinned[i];
    if (isLilXanTab(p)) head.push(p);
    else rest.push({ p, ts: pinnedRecencyMs(p), idx: i });
  }
  rest.sort((a, b) => {
    const diff = b.ts - a.ts;
    if (diff !== 0) return diff;
    const tCmp = String(a.p?.title || a.p?.name || "").localeCompare(String(b.p?.title || b.p?.name || ""));
    return tCmp !== 0 ? tCmp : a.idx - b.idx;
  });
  const sortedRest = rest.map((r) => r.p);
  return head.length ? [...head, ...sortedRest] : sortedRest;
}

const SSR_AUTH_CACHE_TTL_MS = 30000;
const SSR_AUTH_CACHE_MAX_ENTRIES = 32;
const ssrAuthSnapshotCache = new Map();
let ssrAuthLastGoodSidebar = null;

export function clearAuthSsrCacheForTests() {
  ssrAuthSnapshotCache.clear();
  ssrAuthLastGoodSidebar = null;
}

function isPopulatedSsrState(st) {
  if (!st || st.authenticated !== true) return false;
  return (
    (Array.isArray(st.pinned) && st.pinned.length > 0) ||
    (Array.isArray(st.projects) && st.projects.length > 0) ||
    (Array.isArray(st.conversations) && st.conversations.length > 0) ||
    (Array.isArray(st.active_chat?.turns) && st.active_chat.turns.length > 0)
  );
}

function hasPopulatedTurns(st) {
  return Boolean(st && st.authenticated === true && Array.isArray(st.active_chat?.turns) && st.active_chat.turns.length > 0);
}

function recordAuthSsrCache(cacheKey, sanitizedState, nowMs = Date.now()) {
  if (!isPopulatedSsrState(sanitizedState)) return;
  const key = cacheKey || "__default__";
  const prev = ssrAuthSnapshotCache.get(key);
  if (prev && hasPopulatedTurns(prev.state) && !hasPopulatedTurns(sanitizedState)) {
    /* Never clobber a populated chat snapshot with a timeout-degraded empty-turns state */
    return;
  }
  if (ssrAuthSnapshotCache.has(key)) ssrAuthSnapshotCache.delete(key);
  ssrAuthSnapshotCache.set(key, { ts: nowMs, state: sanitizedState });
  while (ssrAuthSnapshotCache.size > SSR_AUTH_CACHE_MAX_ENTRIES) {
    const oldest = ssrAuthSnapshotCache.keys().next().value;
    if (oldest === undefined) break;
    ssrAuthSnapshotCache.delete(oldest);
  }
  if (
    (Array.isArray(sanitizedState.pinned) && sanitizedState.pinned.length > 0) ||
    (Array.isArray(sanitizedState.projects) && sanitizedState.projects.length > 0) ||
    (Array.isArray(sanitizedState.conversations) && sanitizedState.conversations.length > 0)
  ) {
    ssrAuthLastGoodSidebar = {
      ts: nowMs,
      pinned: sanitizedState.pinned,
      projects: sanitizedState.projects,
      conversations: sanitizedState.conversations,
      models: sanitizedState.models,
    };
  }
}

function readAuthSsrCache(cacheKey, nowMs = Date.now()) {
  const key = cacheKey || "__default__";
  const exact = ssrAuthSnapshotCache.get(key);
  if (exact && nowMs - exact.ts <= SSR_AUTH_CACHE_TTL_MS) {
    return exact.state;
  }
  if (exact) ssrAuthSnapshotCache.delete(key);
  if (ssrAuthLastGoodSidebar && nowMs - ssrAuthLastGoodSidebar.ts <= SSR_AUTH_CACHE_TTL_MS) {
    const fallbackId =
      (key !== "__default__" ? key : "") ||
      (ssrAuthLastGoodSidebar.pinned?.[0]?.conversation_id || ssrAuthLastGoodSidebar.pinned?.[0]?.id || "");
    return {
      ssr: true,
      authenticated: true,
      fetched_ms: 0,
      active_conversation_id: fallbackId,
      activeConversationId: fallbackId,
      pinned: ssrAuthLastGoodSidebar.pinned,
      projects: ssrAuthLastGoodSidebar.projects,
      conversations: ssrAuthLastGoodSidebar.conversations,
      models: ssrAuthLastGoodSidebar.models,
      active_chat: { turns: [], status: "idle", last_seq: 0 },
    };
  }
  return null;
}

export async function fetchSsrState(activeConvId = "", baseUrl = "http://127.0.0.1:3000", opts = {}) {
  if (!opts.authenticated) {
    return anonymousSsrState();
  }
  const t0 = performance.now();
  const fwdHeaders = extractForwardAuthHeaders(opts.headers || opts.req);
  const explicitNew = Boolean(opts.explicitNew) && !activeConvId;
  const lastConvCookie = !explicitNew && opts.lastConvCookie && /^[0-9a-f-]{8,64}$/i.test(opts.lastConvCookie)
    ? opts.lastConvCookie
    : "";
  const knownConvId = explicitNew
    ? ""
    : (activeConvId && /^[0-9a-f-]{8,64}$/i.test(activeConvId) ? activeConvId : "") ||
      lastConvCookie;
  const cacheKey = explicitNew ? "__new__" : (knownConvId || "__default__");

  const snapUrl = `${baseUrl}/api/thread/snapshot?id=${encodeURIComponent(knownConvId)}&limit=60`;
  const snap = await fetchJsonFast(snapUrl, 4500, fwdHeaders);
  if (snap && snap.ok !== false && (Array.isArray(snap.pinned) || Array.isArray(snap.conversations) || Array.isArray(snap.turns))) {
    const pinned = sortPinnedWithLilXanFirst(Array.isArray(snap.pinned) ? snap.pinned : []);
    const projects = Array.isArray(snap.projects) ? snap.projects : [];
    const conversations = Array.isArray(snap.conversations) ? snap.conversations : [];
    const models = Array.isArray(snap.models) ? snap.models : [];
    const snapCid = snap.conversation_id && /^[0-9a-f-]{8,64}$/i.test(String(snap.conversation_id)) ? String(snap.conversation_id) : "";
    const snapCidLower = snapCid.toLowerCase();
    const snapIsTopLevel = Boolean(
      snapCidLower &&
      (pinned.some((p) => String(p?.conversation_id || p?.id || "").trim().toLowerCase() === snapCidLower) ||
       conversations.some((c) => String(c?.conversation_id || c?.id || "").trim().toLowerCase() === snapCidLower))
    );
    const resolvedConvId = explicitNew
      ? ""
      : knownConvId ||
        (pinned[0]?.conversation_id || pinned[0]?.id || "") ||
        (snapIsTopLevel ? snapCid : "") ||
        (conversations[0]?.conversation_id || conversations[0]?.id || "");
    let activeChat = explicitNew
      ? { turns: [], steps: [], status: "idle", last_seq: 0, subagents_running: 0, focus: "" }
      : {
          title: String(snap.title || snap.name || ""),
          project: String(snap.project || snap.project_name || snap.repo || ""),
          project_id: String(snap.project_id || ""),
          turns: Array.isArray(snap.turns) ? snap.turns : [],
          steps: Array.isArray(snap.steps) ? snap.steps : [],
          status: String(snap.status || (snap.is_running ? "running" : "idle")),
          last_seq: Number(snap.last_seq || 0),
          subagents_running: Number(snap.subagents_running ?? snap.subagents?.running ?? 0),
          running_timers_count: Number(snap.running_timers_count || 0),
          status_summary: String(snap.status_summary || ""),
          focus: String(snap.focus || snap.status_message || ""),
          diff: snap.diff && typeof snap.diff === "object" ? snap.diff : null,
          files_changed: snap.files_changed && typeof snap.files_changed === "object" ? snap.files_changed : null,
          changed_files: Array.isArray(snap.changed_files) ? snap.changed_files : null,
        };
    if (!explicitNew && resolvedConvId && (resolvedConvId.toLowerCase() !== snapCidLower || activeChat.turns.length === 0)) {
      if (resolvedConvId.toLowerCase() !== snapCidLower) {
        const targetSnap = await fetchJsonFast(`${baseUrl}/api/thread/snapshot?id=${encodeURIComponent(resolvedConvId)}&limit=60`, 4500, fwdHeaders);
        if (targetSnap && targetSnap.ok !== false && Array.isArray(targetSnap.turns) && targetSnap.turns.length > 0) {
          activeChat = {
            title: String(targetSnap.title || targetSnap.name || ""),
            project: String(targetSnap.project || targetSnap.project_name || targetSnap.repo || ""),
            project_id: String(targetSnap.project_id || ""),
            turns: targetSnap.turns,
            steps: Array.isArray(targetSnap.steps) ? targetSnap.steps : [],
            status: String(targetSnap.status || (targetSnap.is_running ? "running" : "idle")),
            last_seq: Number(targetSnap.last_seq || 0),
            subagents_running: Number(targetSnap.subagents_running ?? targetSnap.subagents?.running ?? 0),
            running_timers_count: Number(targetSnap.running_timers_count || 0),
            status_summary: String(targetSnap.status_summary || ""),
            focus: String(targetSnap.focus || targetSnap.status_message || ""),
            diff: targetSnap.diff && typeof targetSnap.diff === "object" ? targetSnap.diff : null,
            files_changed: targetSnap.files_changed && typeof targetSnap.files_changed === "object" ? targetSnap.files_changed : null,
            changed_files: Array.isArray(targetSnap.changed_files) ? targetSnap.changed_files : null,
          };
        }
      }
      if (activeChat.turns.length === 0) {
        const fetched = await fetchActiveTurns(baseUrl, resolvedConvId, 60, 4500, fwdHeaders);
        if (fetched && Array.isArray(fetched.turns) && fetched.turns.length > 0) {
          activeChat = { ...activeChat, ...fetched };
        }
      }
    }
    const elapsedMs = Number((performance.now() - t0).toFixed(2));
    const fresh = sanitizeSsrValue({
      ssr: true,
      authenticated: true,
      fetched_ms: elapsedMs,
      active_conversation_id: resolvedConvId,
      activeConversationId: resolvedConvId,
      pinned,
      projects,
      conversations,
      models,
      ...(snap.account && typeof snap.account === "object" ? { account: snap.account } : {}),
      active_chat: activeChat,
    });
    if (hasPopulatedTurns(fresh) || explicitNew) {
      recordAuthSsrCache(resolvedConvId || cacheKey, fresh);
      return fresh;
    }
    const cached = readAuthSsrCache(resolvedConvId || cacheKey) || readAuthSsrCache(cacheKey);
    if (cached && hasPopulatedTurns(cached)) {
      return { ...cached, stale_cache: true, fetched_ms: elapsedMs };
    }
    if (isPopulatedSsrState(fresh)) {
      recordAuthSsrCache(resolvedConvId || cacheKey, fresh);
      return fresh;
    }
    if (cached) {
      return { ...cached, stale_cache: true, fetched_ms: elapsedMs };
    }
    return fresh;
  }

  const [pinnedRes, projRes, convRes, modelsRes, parallelActiveRes] = await Promise.all([
    fetchJsonFast(`${baseUrl}/api/pinned`, 4500, fwdHeaders),
    fetchJsonFast(`${baseUrl}/api/projects`, 4500, fwdHeaders),
    fetchJsonFast(`${baseUrl}/api/conversations`, 4500, fwdHeaders),
    fetchJsonFast(`${baseUrl}/api/models`, 4500, fwdHeaders),
    knownConvId ? fetchActiveTurns(baseUrl, knownConvId, 60, 4500, fwdHeaders) : Promise.resolve(null),
  ]);
  const pinned = sortPinnedWithLilXanFirst(Array.isArray(pinnedRes?.pinned) ? pinnedRes.pinned : []);
  const projects = Array.isArray(projRes?.projects) ? projRes.projects : [];
  const conversations = Array.isArray(convRes?.conversations) ? convRes.conversations : [];
  const models = Array.isArray(modelsRes?.models) ? modelsRes.models : [];

  const resolvedConvId = explicitNew
    ? ""
    : knownConvId ||
      (pinned[0]?.conversation_id || pinned[0]?.id || "") ||
      (conversations[0]?.conversation_id || conversations[0]?.id || "");
  const activeRes = explicitNew
    ? null
    : knownConvId
      ? parallelActiveRes
      : (resolvedConvId ? await fetchActiveTurns(baseUrl, resolvedConvId, 60, 4500, fwdHeaders) : null);
  const elapsedMs = Number((performance.now() - t0).toFixed(2));
  const fallbackFresh = sanitizeSsrValue({
    ssr: true,
    authenticated: true,
    fetched_ms: elapsedMs,
    active_conversation_id: resolvedConvId,
    activeConversationId: resolvedConvId,
    pinned,
    projects,
    conversations,
    models,
    active_chat: activeRes || { turns: [], steps: [], status: "idle", last_seq: 0 },
  });
  if (hasPopulatedTurns(fallbackFresh) || explicitNew) {
    recordAuthSsrCache(resolvedConvId || cacheKey, fallbackFresh);
    return fallbackFresh;
  }
  const cached = readAuthSsrCache(resolvedConvId || cacheKey) || readAuthSsrCache(cacheKey);
  if (cached && hasPopulatedTurns(cached)) {
    return { ...cached, stale_cache: true, fetched_ms: elapsedMs };
  }
  if (isPopulatedSsrState(fallbackFresh)) {
    recordAuthSsrCache(resolvedConvId || cacheKey, fallbackFresh);
    return fallbackFresh;
  }
  if (cached) {
    return { ...cached, stale_cache: true, fetched_ms: elapsedMs };
  }
  return fallbackFresh;
}

export function renderPinnedTabsHtml(pinned, activeConvId = "") {
  return renderComponentPinnedTabsHtml(pinned, activeConvId);
}

export function renderProjectsHtml(projects) {
  if (!Array.isArray(projects) || projects.length === 0) return "";
  const folderSvg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 opacity-75"><path d="M160-160q-33 0-56.5-23.5T80-240v-480q0-33 23.5-56.5T160-800h240l80 80h320q33 0 56.5 23.5T880-640v400q0 33-23.5 56.5T800-160H160Zm0-80h640v-400H447l-80-80H160v480Zm0 0v-480 480Z"/></svg>';
  return projects
    .map((p) => {
      const name = escapeHtml(p.name || p.id || "");
      return (
        `<div data-testid="project-row-sidebar" data-project-name="${name}" data-ssr="1" ` +
        `class="relative w-full select-none cursor-pointer flex flex-row justify-between rounded-[7px] agy-sidebar-row group px-2 py-1.5 items-center hover:bg-sidebar-muted">` +
        `<div class="relative flex gap-2 grow min-w-0 items-center text-secondary-foreground group-hover:text-foreground">${folderSvg}<span class="truncate inline-block text-left">${name}</span></div>` +
        `</div>`
      );
    })
    .join("");
}

const SENTINEL_PROJECT_ID_RE = /^(?:outside-of-project|default-cli-project|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

function isUngroupedConversation(c) {
  if (!c || c.pinned === true || c.archived === true) return false;
  const proj = String(c.project || "").trim();
  const ws = String(c.workspace || "").trim();
  if (proj && !SENTINEL_PROJECT_ID_RE.test(proj)) return false;
  if (ws) return false;
  const pid = String(c.project_id || "").trim();
  return !pid || SENTINEL_PROJECT_ID_RE.test(pid);
}

export function renderConversationsHtml(conversations, activeConvId = "") {
  if (!Array.isArray(conversations) || conversations.length === 0) return "";
  const nonProject = conversations
    .filter(isUngroupedConversation)
    .sort((a, b) => pinnedRecencyMs(b) - pinnedRecencyMs(a));
  if (nonProject.length === 0) return "";
  return nonProject
    .map((c) => {
      const id = escapeHtml(c.id || "");
      const title = escapeHtml(c.title || c.id || "Conversation");
      const age = escapeHtml(formatRelativeAge(c.updated_at || c.last_modified_time || c.last_user_view_time));
      const isSelected = Boolean(activeConvId && String(c.id || "").trim().toLowerCase() === String(activeConvId).trim().toLowerCase());
      const activeCls = isSelected ? " bg-sidebar-muted" : "";
      return (
        `<div data-testid="conversation-row-sidebar" data-cascade-id="${id}" data-conv-id="${id}" data-selected="${isSelected ? "true" : "false"}" data-ssr="1" ` +
        `class="relative w-full select-none cursor-pointer flex flex-row justify-between rounded-[7px] agy-sidebar-row group px-2 py-1.5 items-center hover:bg-sidebar-muted${activeCls}">` +
        `<a href="/c/${id}" draggable="false" aria-label="${title}" class="agy-button agy-button-custom absolute inset-0 no-underline rounded-[inherit]"></a>` +
        `<div class="flex flex-col items-start min-w-0 transition-opacity w-full text-secondary-foreground group-hover:text-foreground">` +
        `<div class="flex items-center gap-1.5 min-w-0 w-full"><span class="truncate inline-block text-left w-full">${title}</span></div>` +
        `</div>` +
        (age
          ? `<div class="agy-row-status items-center gap-1.5 flex group-hover:opacity-0 shrink-0 ml-2"><span data-screenshot-volatile="true" class="text-sm text-foreground opacity-60 min-w-4 shrink-0 text-right tabular-nums">${age}</span></div>`
          : "") +
        `</div>`
      );
    })
    .join("");
}

function sanitizeSsrHref(rawUrl) {
  const u = String(rawUrl || "").trim();
  if (!u) return "";
  if (/^(https?:|file:|sidecar:|conversation:)\/\//i.test(u) || u.startsWith("/")) {
    return escapeHtml(u);
  }
  return "";
}

function applySsrInlineEmphasis(s) {
  let out = s;
  out = out.replace(/\*\*\*([^*]+?)\*\*\*/g, "<strong><em>$1</em></strong>");
  out = out.replace(/\*\*([^*]+?)\*\*/g, "<strong>$1</strong>");
  out = out.replace(/~~([^~]+?)~~/g, "<del>$1</del>");
  out = out.replace(/(^|[^*\w])\*([^*\n]+?)\*(?!\*)/g, "$1<em>$2</em>");
  return out;
}

/* Exact 27-entry sticker filename table synced from /home/dev/src/agentic-patches/stickers/manifest.json */
const STICKER_FILES = Object.freeze([
  "file_4486138.gif", "file_4486139.gif", "file_4486136.gif", "file_4486140.gif",
  "file_4486137.gif", "file_4486135.gif", "file_4486142.gif", "file_4486141.gif",
  "file_4486145.gif", "file_4486144.gif", "file_4486143.gif", "file_4486146.gif",
  "file_4486147.gif", "file_4486148.gif", "file_4486149.gif", "file_4486150.gif",
  "file_4486151.gif", "file_4486152.gif", "file_4486153.gif", "file_4486154.gif",
  "file_4486155.gif", "file_4486156.gif", "file_4486157.gif", "file_4486158.gif",
  "file_4486159.gif", "file_4486161.gif", "file_4486160.gif",
]);

const SSR_CHAT_BUBBLE_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="h-3.5 w-3.5 shrink-0"><path d="M240-400h320v-80H240v80Zm0-120h480v-80H240v80Zm0-120h480v-80H240v80ZM80-80v-720q0-33 23.5-56.5T160-880h640q33 0 56.5 23.5T880-800v480q0 33-23.5 56.5T800-240H240L80-80Zm126-240h594v-480H160v525l46-45Zm-46 0v-480 480Z"/></svg>';
const SSR_SIDECAR_DASHBOARD_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="h-3.5 w-3.5 shrink-0"><path d="M520-600v-240h320v240H520ZM120-440v-400h320v400H120Zm400 320v-400h320v400H520Zm-400 0v-240h320v240H120Zm80-400h160v-240H200v240Zm400 320h160v-240H600v240Zm0-480h160v-80H600v80ZM200-200h160v-80H200v80Z"/></svg>';
const SSR_SIDECAR_EXTENSION_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="h-3.5 w-3.5 shrink-0"><path d="M360-120H200q-33 0-56.5-23.5T120-200v-160q48 0 84-30t36-70q0-40-36-70t-84-30v-160q0-33 23.5-56.5T200-800h160q0-48 30-84t70-36q40 0 70 36t30 84h160q33 0 56.5 23.5T800-720v160q48 0 84 30t36 70q0-40-36 70t-84 30v160q0 33-23.5 56.5T720-120H560q0-48-30-84t-70-36q-40 0-70 36t-30 84Z"/></svg>';
const SSR_SWARM_BOARD_ICON_URI =
  "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI2MDAiIGhlaWdodD0iNjAwIiB2aWV3Qm94PSI0IDMuNSAyMCAyMCIgc2hhcGUtcmVuZGVyaW5nPSJjcmlzcEVkZ2VzIj48dGl0bGU+c3dhcm08L3RpdGxlPjxyZWN0IHg9IjkiIHk9IjEwIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjZjhlMDgxIi8+PHJlY3QgeD0iMTAiIHk9IjEwIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjZjhlMDgxIi8+PHJlY3QgeD0iMTEiIHk9IjEwIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjZjhlMDgxIi8+PHJlY3QgeD0iMTIiIHk9IjEwIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjNWM0YTNkIi8+PHJlY3QgeD0iMTMiIHk9IjEwIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjNWM0YTNkIi8+PHJlY3QgeD0iMTQiIHk9IjEwIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjZTljMzQ5Ii8+PHJlY3QgeD0iMTUiIHk9IjEwIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSJyZ2JhKDE0MCwxNjAsMTkyLDAuOSkiLz48cmVjdCB4PSIxNiIgeT0iMTAiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9InJnYmEoMTQwLDE2MCwxOTIsMC45KSIvPjxyZWN0IHg9IjciIHk9IjExIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjZjhlMDgxIi8+PHJlY3QgeD0iOCIgeT0iMTEiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNmOGUwODEiLz48cmVjdCB4PSI5IiB5PSIxMSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2ZlZjVjZCIvPjxyZWN0IHg9IjEwIiB5PSIxMSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2ZlZjVjZCIvPjxyZWN0IHg9IjExIiB5PSIxMSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2ZlZjVjZCIvPjxyZWN0IHg9IjEyIiB5PSIxMSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzVjNGEzZCIvPjxyZWN0IHg9IjEzIiB5PSIxMSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzVjNGEzZCIvPjxyZWN0IHg9IjE0IiB5PSIxMSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2Y4ZTA4MSIvPjxyZWN0IHg9IjE1IiB5PSIxMSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2U5YzM0OSIvPjxyZWN0IHg9IjE2IiB5PSIxMSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzM5MjQyMyIvPjxyZWN0IHg9IjE3IiB5PSIxMSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzM5MjQyMyIvPjxyZWN0IHg9IjE4IiB5PSIxMSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2IxNTAyZiIvPjxyZWN0IHg9IjYiIHk9IjEyIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjZTljMzQ5Ii8+PHJlY3QgeD0iNyIgeT0iMTIiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNmOGUwODEiLz48cmVjdCB4PSI4IiB5PSIxMiIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2Y4ZTA4MSIvPjxyZWN0IHg9IjkiIHk9IjEyIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjZmVmNWNkIi8+PHJlY3QgeD0iMTAiIHk9IjEyIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjZjhlMDgxIi8+PHJlY3QgeD0iMTEiIHk9IjEyIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjZjhlMDgxIi8+PHJlY3QgeD0iMTIiIHk9IjEyIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjNWM0YTNkIi8+PHJlY3QgeD0iMTMiIHk9IjEyIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjNWM0YTNkIi8+PHJlY3QgeD0iMTQiIHk9IjEyIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjZTljMzQ5Ii8+PHJlY3QgeD0iMTUiIHk9IjEyIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjZTljMzQ5Ii8+PHJlY3QgeD0iMTYiIHk9IjEyIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjMzkyNDIzIi8+PHJlY3QgeD0iMTciIHk9IjEyIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjMzkyNDIzIi8+PHJlY3QgeD0iMTgiIHk9IjEyIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjZTljMzQ5Ii8+PHJlY3QgeD0iMTkiIHk9IjEyIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjYjE1MDJmIi8+PHJlY3QgeD0iNiIgeT0iMTMiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNlOWMzNDkiLz48cmVjdCB4PSI3IiB5PSIxMyIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2Y4ZTA4MSIvPjxyZWN0IHg9IjgiIHk9IjEzIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjRkZGRkZGIi8+PHJlY3QgeD0iOSIgeT0iMTMiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiMyMjExMTYiLz48cmVjdCB4PSIxMCIgeT0iMTMiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNmOGUwODEiLz48cmVjdCB4PSIxMSIgeT0iMTMiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNmOGUwODEiLz48cmVjdCB4PSIxMiIgeT0iMTMiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNmOGUwODEiLz48cmVjdCB4PSIxMyIgeT0iMTMiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiMzOTI0MjMiLz48cmVjdCB4PSIxNCIgeT0iMTMiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNlOWMzNDkiLz48cmVjdCB4PSIxNSIgeT0iMTMiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNlOWMzNDkiLz48cmVjdCB4PSIxNiIgeT0iMTMiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiMzOTI0MjMiLz48cmVjdCB4PSIxNyIgeT0iMTMiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiMzOTI0MjMiLz48cmVjdCB4PSIxOCIgeT0iMTMiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNiMTUwMmYiLz48cmVjdCB4PSIxOSIgeT0iMTMiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNiMTUwMmYiLz48cmVjdCB4PSI2IiB5PSIxNCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2U5YzM0OSIvPjxyZWN0IHg9IjciIHk9IjE0IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjZTljMzQ5Ii8+PHJlY3QgeD0iOCIgeT0iMTQiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiMyMjExMTYiLz48cmVjdCB4PSI5IiB5PSIxNCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzIyMTExNiIvPjxyZWN0IHg9IjEwIiB5PSIxNCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2U5YzM0OSIvPjxyZWN0IHg9IjExIiB5PSIxNCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2U5YzM0OSIvPjxyZWN0IHg9IjEyIiB5PSIxNCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2U5YzM0OSIvPjxyZWN0IHg9IjEzIiB5PSIxNCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzM5MjQyMyIvPjxyZWN0IHg9IjE0IiB5PSIxNCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2U5YzM0OSIvPjxyZWN0IHg9IjE1IiB5PSIxNCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2U5YzM0OSIvPjxyZWN0IHg9IjE2IiB5PSIxNCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzM5MjQyMyIvPjxyZWN0IHg9IjE3IiB5PSIxNCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzIyMTExNiIvPjxyZWN0IHg9IjE4IiB5PSIxNCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2IxNTAyZiIvPjxyZWN0IHg9IjE5IiB5PSIxNCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2IxNTAyZiIvPjxyZWN0IHg9IjYiIHk9IjE1IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSJyZ2JhKDI1NSwxMjgsMTUwLDAuMzUpIi8+PHJlY3QgeD0iNyIgeT0iMTUiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9InJnYmEoMjU1LDEyOCwxNTAsMC41NSkiLz48cmVjdCB4PSI4IiB5PSIxNSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2U5YzM0OSIvPjxyZWN0IHg9IjkiIHk9IjE1IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjZTljMzQ5Ii8+PHJlY3QgeD0iMTAiIHk9IjE1IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjZTljMzQ5Ii8+PHJlY3QgeD0iMTEiIHk9IjE1IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjZTljMzQ5Ii8+PHJlY3QgeD0iMTIiIHk9IjE1IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjZTljMzQ5Ii8+PHJlY3QgeD0iMTMiIHk9IjE1IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjMzkyNDIzIi8+PHJlY3QgeD0iMTQiIHk9IjE1IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjZTljMzQ5Ii8+PHJlY3QgeD0iMTUiIHk9IjE1IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjZTljMzQ5Ii8+PHJlY3QgeD0iMTYiIHk9IjE1IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjMjIxMTE2Ii8+PHJlY3QgeD0iMTciIHk9IjE1IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjMjIxMTE2Ii8+PHJlY3QgeD0iMTgiIHk9IjE1IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjYjE1MDJmIi8+PHJlY3QgeD0iMTkiIHk9IjE1IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjYjE1MDJmIi8+PHJlY3QgeD0iNiIgeT0iMTYiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNiMTUwMmYiLz48cmVjdCB4PSI3IiB5PSIxNiIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2U5YzM0OSIvPjxyZWN0IHg9IjgiIHk9IjE2IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjZTljMzQ5Ii8+PHJlY3QgeD0iOSIgeT0iMTYiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNlOWMzNDkiLz48cmVjdCB4PSIxMCIgeT0iMTYiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNlOWMzNDkiLz48cmVjdCB4PSIxMSIgeT0iMTYiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNlOWMzNDkiLz48cmVjdCB4PSIxMiIgeT0iMTYiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiMzOTI0MjMiLz48cmVjdCB4PSIxMyIgeT0iMTYiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiMzOTI0MjMiLz48cmVjdCB4PSIxNCIgeT0iMTYiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNiMTUwMmYiLz48cmVjdCB4PSIxNSIgeT0iMTYiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNiMTUwMmYiLz48cmVjdCB4PSIxNiIgeT0iMTYiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiMyMjExMTYiLz48cmVjdCB4PSIxNyIgeT0iMTYiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiMyMjExMTYiLz48cmVjdCB4PSIxOCIgeT0iMTYiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNiMTUwMmYiLz48cmVjdCB4PSIxOSIgeT0iMTYiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNiMTUwMmYiLz48cmVjdCB4PSI3IiB5PSIxNyIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2IxNTAyZiIvPjxyZWN0IHg9IjgiIHk9IjE3IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjYjE1MDJmIi8+PHJlY3QgeD0iOSIgeT0iMTciIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNiMTUwMmYiLz48cmVjdCB4PSIxMCIgeT0iMTciIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNiMTUwMmYiLz48cmVjdCB4PSIxMSIgeT0iMTciIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNiMTUwMmYiLz48cmVjdCB4PSIxMiIgeT0iMTciIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiMyMjExMTYiLz48cmVjdCB4PSIxMyIgeT0iMTciIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiMyMjExMTYiLz48cmVjdCB4PSIxNCIgeT0iMTciIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNiMTUwMmYiLz48cmVjdCB4PSIxNSIgeT0iMTciIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNiMTUwMmYiLz48cmVjdCB4PSIxNiIgeT0iMTciIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiMyMjExMTYiLz48cmVjdCB4PSIxNyIgeT0iMTciIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiMyMjExMTYiLz48cmVjdCB4PSIxOCIgeT0iMTciIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNiMTUwMmYiLz48cmVjdCB4PSI5IiB5PSIxOCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2IxNTAyZiIvPjxyZWN0IHg9IjEwIiB5PSIxOCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2IxNTAyZiIvPjxyZWN0IHg9IjExIiB5PSIxOCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2IxNTAyZiIvPjxyZWN0IHg9IjEyIiB5PSIxOCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzIyMTExNiIvPjxyZWN0IHg9IjEzIiB5PSIxOCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzIyMTExNiIvPjxyZWN0IHg9IjE0IiB5PSIxOCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2IxNTAyZiIvPjxyZWN0IHg9IjE1IiB5PSIxOCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2IxNTAyZiIvPjxyZWN0IHg9IjE2IiB5PSIxOCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzIyMTExNiIvPjxyZWN0IHg9IjkiIHk9IjkiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNFNDU2NkEiLz48cmVjdCB4PSIxMCIgeT0iOSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI0Y3Q0U1QiIvPjxyZWN0IHg9IjExIiB5PSI5IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjQzk4QTJCIi8+PHJlY3QgeD0iMTIiIHk9IjkiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiM0NTFjMWUiLz48cmVjdCB4PSIxMyIgeT0iOSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzQ1MWMxZSIvPjxyZWN0IHg9IjE0IiB5PSI5IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjYjE1MDJmIi8+PHJlY3QgeD0iMTUiIHk9IjkiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiM0NTFjMWUiLz48cmVjdCB4PSIxNiIgeT0iOSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0icmdiYSgxNDAsMTYwLDE5MiwwLjkpIi8+PHJlY3QgeD0iNyIgeT0iMTAiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNiMTUwMmYiLz48cmVjdCB4PSI4IiB5PSIxMCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2IxNTAyZiIvPjxyZWN0IHg9IjE3IiB5PSIxMCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0icmdiYSgxNDAsMTYwLDE5MiwwLjkpIi8+PHJlY3QgeD0iMTgiIHk9IjEwIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSJyZ2JhKDE0MCwxNjAsMTkyLDAuOSkiLz48cmVjdCB4PSI2IiB5PSIxMSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2IxNTAyZiIvPjxyZWN0IHg9IjE5IiB5PSIxMSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzQ1MWMxZSIvPjxyZWN0IHg9IjUiIHk9IjEyIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjYjE1MDJmIi8+PHJlY3QgeD0iMjAiIHk9IjEyIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjNDUxYzFlIi8+PHJlY3QgeD0iNSIgeT0iMTMiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNiMTUwMmYiLz48cmVjdCB4PSIyMCIgeT0iMTMiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiM0NTFjMWUiLz48cmVjdCB4PSI1IiB5PSIxNCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzQ1MWMxZSIvPjxyZWN0IHg9IjIwIiB5PSIxNCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzQ1MWMxZSIvPjxyZWN0IHg9IjUiIHk9IjE1IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjNDUxYzFlIi8+PHJlY3QgeD0iMjAiIHk9IjE1IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjNDUxYzFlIi8+PHJlY3QgeD0iNSIgeT0iMTYiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiM0NTFjMWUiLz48cmVjdCB4PSIyMCIgeT0iMTYiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiM0NTFjMWUiLz48cmVjdCB4PSI2IiB5PSIxNyIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzQ1MWMxZSIvPjxyZWN0IHg9IjE5IiB5PSIxNyIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzQ1MWMxZSIvPjxyZWN0IHg9IjciIHk9IjE4IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjNDUxYzFlIi8+PHJlY3QgeD0iOCIgeT0iMTgiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiM0NTFjMWUiLz48cmVjdCB4PSIxNyIgeT0iMTgiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiM0NTFjMWUiLz48cmVjdCB4PSIxOCIgeT0iMTgiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiM0NTFjMWUiLz48cmVjdCB4PSI5IiB5PSIxOSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzQ1MWMxZSIvPjxyZWN0IHg9IjEwIiB5PSIxOSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzQ1MWMxZSIvPjxyZWN0IHg9IjExIiB5PSIxOSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzQ1MWMxZSIvPjxyZWN0IHg9IjEyIiB5PSIxOSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzQ1MWMxZSIvPjxyZWN0IHg9IjEzIiB5PSIxOSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzQ1MWMxZSIvPjxyZWN0IHg9IjE0IiB5PSIxOSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzQ1MWMxZSIvPjxyZWN0IHg9IjE1IiB5PSIxOSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzQ1MWMxZSIvPjxyZWN0IHg9IjE2IiB5PSIxOSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzQ1MWMxZSIvPjxyZWN0IHg9IjIxIiB5PSIxNCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzQ1MWMxZSIvPjxyZWN0IHg9IjIyIiB5PSIxNCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzQ1MWMxZSIvPjxyZWN0IHg9IjciIHk9IjkiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNDOThBMkIiLz48cmVjdCB4PSI4IiB5PSI5IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjRjdDRTVCIi8+PHJlY3QgeD0iNyIgeT0iOCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI0ZGRTlBNiIvPjxyZWN0IHg9IjkiIHk9IjgiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNGRkU5QTYiLz48cmVjdCB4PSIxMSIgeT0iOCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI0ZGRTlBNiIvPjxyZWN0IHg9IjkiIHk9IjciIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNGRkU5QTYiLz48cmVjdCB4PSIxNyIgeT0iOSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0icmdiYSgxNDAsMTYwLDE5MiwwLjkpIi8+PHJlY3QgeD0iMTgiIHk9IjkiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9InJnYmEoMTQwLDE2MCwxOTIsMC45KSIvPjxyZWN0IHg9IjE5IiB5PSI5IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSJyZ2JhKDE0MCwxNjAsMTkyLDAuOSkiLz48cmVjdCB4PSIxOSIgeT0iMTAiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9InJnYmEoMTQwLDE2MCwxOTIsMC45KSIvPjxyZWN0IHg9IjIwIiB5PSIxMCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0icmdiYSgxNDAsMTYwLDE5MiwwLjkpIi8+PC9zdmc+Cg==";
const SSR_SIDECAR_SWARM_HTML =
  `<span class="flex w-3.5 h-3.5"><img src="${SSR_SWARM_BOARD_ICON_URI}" alt="" class="w-full h-full rounded-sm object-contain" /></span>`;
const SSR_DIFFERENCE_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="h-3.5 w-3.5 opacity-70"><path d="M500-520h80v-80h80v-80h-80v-80h-80v80h-80v80h80v80Zm-80 160h240v-80H420v80ZM320-200q-33 0-56.5-23.5T240-280v-560q0-33 23.5-56.5T320-920h280l240 240v400q0 33-23.5 56.5T760-200H320Zm0-80h440v-360L560-840H320v560ZM160-40q-33 0-56.5-23.5T80-120v-560h80v560h440v80H160Zm160-240v-560 560Z"></path></svg>';
const SSR_GITHUB_LINK_SVG =
  '<svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8Z"/></svg>';
const SSR_EXTERNAL_LINK_SVG =
  '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="shrink-0 opacity-75"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>';

function renderSsrExternalLinkHtml(safeHref, labelHtml, decodedHref) {
  const isGitHub = /^https?:\/\/(?:www\.)?github\.com(?:\/|$)/i.test(String(decodedHref || ""));
  const ghIcon = isGitHub ? SSR_GITHUB_LINK_SVG : "";
  return `<a href="${safeHref}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 text-blue-400 hover:text-blue-300 no-underline align-baseline">${ghIcon}<span>${labelHtml}</span>${SSR_EXTERNAL_LINK_SVG}</a>`;
}

const SSR_STICKER_EMOJI_TO_ID = {
  "😂": 0, "🤣": 0, "😘": 1, "👍": 2, "😱": 3, "👋": 4, "😢": 5, "🤪": 6, "😮": 7, "😡": 8, "🖕": 9,
  "🤩": 10, "🙃": 11, "🍑": 12, "🤑": 13, "😇": 14, "😵‍💫": 15, "🥰": 16, "😉": 17, "😎": 18, "🥴": 19,
  "😍": 20, "✌️": 21, "✌": 21, "🤭": 22, "🥲": 23, "🥳": 24, "😃": 25, "🥹": 26,
};
const SSR_STICKER_ALIAS_TO_ID = {
  laugh: 0, lol: 0, lmao: 0, kiss: 1,
  ok: 2, okay: 2, yes: 2, done: 2, check: 2, good: 2, nice: 2, thumbsup: 2, thumbs_up: 2, approved: 2, ship: 2, green: 2, pass: 2,
  shock: 3, omg: 3, panic: 3, wave: 4, hi: 4, hello: 4, bye: 4, sad: 5, cry: 5, crazy: 6, silly: 6, goofy: 6,
  wow: 7, surprised: 7, angry: 8, mad: 8, rage: 8, star: 10, excited: 10, sparkle: 10, hype: 10, awesome: 10,
  upside: 11, fine: 11, peach: 12, money: 13, cash: 13, angel: 14, innocent: 14, dizzy: 15, confused: 15,
  love: 16, blush: 16, uwu: 16, cute: 16, aww: 16, hug: 16, wink: 17, flirt: 17, smug: 17, cool: 18, clean: 18, smooth: 18,
  woozy: 19, tired: 19, oof: 19, heart: 20, hearts: 20, heart_eyes: 20, adore: 20, peace: 21, victory: 21, gg: 21,
  giggle: 22, oops: 22, shy: 22, relief: 23, phew: 23, pain: 23, party: 24, celebrate: 24, yay: 24, win: 24, cheers: 24,
  happy: 25, smile: 25, grin: 25, glad: 25, pleading: 26, thanks: 26, thank: 26, grateful: 26,
};
const SSR_STICKER_PLACEHOLDER_WORDS = new Set(["n", "id", "num", "number", "index", "0-26"]);

function resolveSsrStickerTokenId(rawToken) {
  const tok = String(rawToken || "").trim();
  if (!tok || /[<>]/.test(tok) || /\s/.test(tok)) return null;
  if (/^\d+$/.test(tok)) {
    const n = Number(tok);
    if (!Number.isInteger(n) || n < 0) return null;
    return n < STICKER_FILES.length ? n : n % STICKER_FILES.length;
  }
  if (Object.prototype.hasOwnProperty.call(SSR_STICKER_EMOJI_TO_ID, tok)) return SSR_STICKER_EMOJI_TO_ID[tok];
  const lower = tok.toLowerCase();
  if (SSR_STICKER_PLACEHOLDER_WORDS.has(lower)) return null;
  const norm = lower.replace(/-/g, "_");
  if (Object.prototype.hasOwnProperty.call(SSR_STICKER_ALIAS_TO_ID, norm)) return SSR_STICKER_ALIAS_TO_ID[norm];
  if (/^[a-z0-9_-]{2,24}$/i.test(tok)) {
    let hash = 2166136261;
    for (let i = 0; i < lower.length; i += 1) {
      hash ^= lower.charCodeAt(i);
      hash = Math.imul(hash, 16777619) >>> 0;
    }
    return hash % STICKER_FILES.length;
  }
  return null;
}

function renderSsrStickerHtml(index) {
  const n = resolveSsrStickerTokenId(index);
  if (n === null || n < 0 || n >= STICKER_FILES.length) return "";
  const fileName = STICKER_FILES[n];
  return (
    `<span class="csg-sticker-card block my-1.5" data-sticker-index="${n}">` +
    `<img class="csg-sticker-img block" data-agy-sticker="1" src="/api/stickers/${fileName}" alt="Sticker ${n}" decoding="async" />` +
    `<span class="csg-sticker-pill hidden"><span class="csg-sticker-gif-tag">GIF</span><span>Sticker ${n}</span></span>` +
    `</span>`
  );
}

const SSR_STICKER_LINE_RE = /^\s*(?:\[sticker:([^\[\]\s]{1,32})\]|<sticker(?:\s+[^>]*(?:id|index)="(\d{1,2})"[^>]*|:(\d{1,2}))\s*\/?>)\s*$/i;

function renderSsrInlineMarkdown(raw) {
  let out = escapeHtml(String(raw || ""));
  const htmlSlots = [];
  const stashHtml = (snippet) => {
    const idx = htmlSlots.length;
    htmlSlots.push(snippet);
    return `\x00SLOT${idx}\x00`;
  };
  out = out.replace(/`(\[sticker:[^\[\]\s`]{1,32}\])`/gi, "$1");
  /* Protect backtick inline code spans first so bold/italic/links never corrupt code */
  out = out.replace(/(`+)([^`]+?)\1/g, (_, _ticks, inner) =>
    stashHtml(`<code class="csg-inline-code">${inner.trim()}</code>`)
  );
  /* Protect sticker HTML elements before emphasis passes (block layout, zero line-height inflation) */
  out = out.replace(/\[sticker:([^\[\]\s]{1,32})\]/gi, (full, tok) => {
    const html = renderSsrStickerHtml(tok);
    return html ? stashHtml(html) : full;
  });
  out = out.replace(/&lt;sticker(?:\s+[^&]*?(?:id|index)=&quot;(\d{1,2})&quot;[^&]*?|:(\d{1,2}))\s*\/?&gt;/gi, (_, id1, id2) => {
    const numStr = id1 !== undefined ? id1 : id2;
    const html = renderSsrStickerHtml(numStr);
    return html ? stashHtml(html) : "";
  });
  out = out.replace(/&lt;\/?sticker\b[^&]*?&gt;/gi, "");
  /* Protect constructed pill/anchor elements before emphasis passes so hrefs are never corrupted */
  out = out.replace(/(!?)\[([^\]]+)\]\((?:&lt;)?([^)\r\n<>]+?)(?:&gt;)?\)/g, (_, bang, label, rawHref) => {
    const decodedHref = rawHref.replace(/&amp;/g, "&").trim();
    const formattedLabel = applySsrInlineEmphasis(label);
    if (decodedHref === "[redacted-path]") {
      return stashHtml(
        `<span class="csg-file-link csg-file-link-redacted" title="Local path redacted">${formattedLabel}</span>`
      );
    }
    const safeHref = sanitizeSsrHref(decodedHref);
    if (bang === "!") {
      return formattedLabel;
    }
    if (!safeHref) return formattedLabel;
    if (/^sidecar:\/\//i.test(decodedHref)) {
      const target = decodedHref.replace(/^sidecar:\/\//i, "").toLowerCase();
      const isSwarm = target.startsWith("swarm");
      const isDashboard = target.startsWith("dashboard");
      if (isDashboard) {
        return stashHtml(
          `<button type="button" class="csg-sidecar-dashboard-pill select-none inline-flex items-center align-baseline text-sm font-medium inline-pill gap-1 rounded-full border border-border px-2 py-0.5 text-foreground cursor-pointer hover:bg-secondary transition-[background-color,opacity]" ` +
          `title="Dashboard" data-quotable-inline="true" data-sidecar-uri="${safeHref}">` +
          `<span class="inline-flex self-center shrink-0 items-center justify-center">${SSR_SIDECAR_DASHBOARD_SVG}</span>` +
          `<span class="break-all leading-tight text-left">${formattedLabel}</span>` +
          `</button>`
        );
      }
      const iconHtml = isSwarm ? SSR_SIDECAR_SWARM_HTML : SSR_SIDECAR_EXTENSION_SVG;
      const titleStr = isSwarm ? "Swarm" : "Sidecar";
      const tidAttr = isSwarm ? ' data-testid="remote-swarm-board-pill"' : "";
      return stashHtml(
        `<button type="button" class="select-none inline-flex items-baseline align-baseline text-base font-medium inline-pill gap-0.5 rounded-md p-0.5 text-link cursor-pointer hover:bg-secondary data-[popup-open]:bg-secondary transition-[background-color,opacity] bg-transparent border-0" ` +
        `style="color: var(--agy-theme-link, #d8716c); background: transparent; border: 0;" ` +
        `title="${titleStr}"${tidAttr} data-quotable-inline="true" data-sidecar-uri="${safeHref}">` +
        `<span class="inline-flex self-center shrink-0 items-center justify-center">${iconHtml}</span>` +
        `<span class="break-all leading-tight text-left">${formattedLabel}</span>` +
        `</button>`
      );
    }
    if (/^file:\/\//i.test(decodedHref)) {
      const rawWithoutScheme = decodedHref.replace(/^file:\/\//i, "");
      const hashIdx = rawWithoutScheme.indexOf("#");
      const cleanPath = hashIdx >= 0 ? rawWithoutScheme.slice(0, hashIdx) : rawWithoutScheme;
      const hashFrag = hashIdx >= 0 ? rawWithoutScheme.slice(hashIdx + 1) : "";
      const lineMatch = hashFrag.match(/^L(\d+)(?:-L(\d+))?$/i);
      const lineBadge = lineMatch
        ? `<span class="csg-file-lines text-xs text-muted-foreground font-mono">:${lineMatch[1]}${lineMatch[2] ? "-" + lineMatch[2] : ""}</span>`
        : "";
      const badgeSvg = getSsrFileExtensionIconSvg(cleanPath);
      const titleVal = escapeHtml(`${cleanPath}${lineMatch ? "#" + hashFrag : ""}`);
      return stashHtml(
        `<a href="${safeHref}" class="csg-file-link inline-pill select-none inline-flex items-baseline align-baseline gap-1 rounded-md px-1 py-0.5 text-link font-medium no-underline hover:bg-secondary transition-[background-color]" ` +
        `style="text-decoration: none; color: var(--agy-theme-link, #d8716c);" ` +
        `data-quotable-inline="true" data-file-uri="${safeHref}" data-file-url="${safeHref}" title="${titleVal}">` +
        `<span class="inline-flex self-center shrink-0 items-center justify-center">${badgeSvg}</span>` +
        `<bdi class="context-scope-mention break-all leading-tight text-left">${formattedLabel}</bdi>` +
        `${lineBadge}` +
        `</a>`
      );
    }
    if (/^conversation:\/\//i.test(decodedHref)) {
      const convId = escapeHtml(decodedHref.replace(/^conversation:\/\//i, ""));
      return stashHtml(
        `<button type="button" class="select-none inline-flex items-baseline align-baseline text-base font-medium inline-pill gap-0.5 rounded-md p-0.5 text-link cursor-pointer hover:bg-secondary data-[popup-open]:bg-secondary transition-[background-color,opacity] bg-transparent border-0" ` +
        `data-quotable-inline="true" data-conversation-id="${convId}">` +
        `<span class="inline-flex self-center shrink-0 items-center justify-center">${SSR_CHAT_BUBBLE_SVG}</span>` +
        `<span class="break-all leading-tight text-left">${formattedLabel}</span>` +
        `</button>`
      );
    }
    return stashHtml(renderSsrExternalLinkHtml(safeHref, formattedLabel, decodedHref));
  });
  /* Run bold/italic/strikethrough on remaining plain text only */
  out = applySsrInlineEmphasis(out);
  /* Restore protected HTML elements (code, sticker img, pill buttons, anchors) */
  out = out.replace(/\x00SLOT(\d+)\x00/g, (_, idx) => htmlSlots[Number(idx)] || "");
  /* Resolve any nested inline code placeholders inside link labels */
  out = out.replace(/\x00SLOT(\d+)\x00/g, (_, idx) => htmlSlots[Number(idx)] || "");
  return out;
}

const SSR_MD_BADGE_SVG =
  '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="2.5" stroke="#58a6ff" stroke-width="1.7"/><path d="M5.5 15V9l2.5 3 2.5-3v6M16 9v6m0 0-2-2m2 2 2-2" stroke="#58a6ff" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const SSR_CODE_FILE_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="h-3.5 w-3.5 shrink-0"><path d="M320-240h320v-80H320v80Zm0-160h320v-80H320v80ZM240-80q-33 0-56.5-23.5T160-160v-640q0-33 23.5-56.5T240-880h320l240 240v480q0 33-23.5 56.5T720-80H240Zm280-520v-200H240v640h480v-440H520Z"/></svg>';

function makeSsrExtGlyphSvg(color, glyph) {
  return (
    `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true" class="h-3.5 w-3.5 shrink-0">` +
    `<rect x="1" y="2" width="14" height="12" rx="2.5" stroke="${color}" stroke-width="1.35"/>` +
    `<text x="8" y="10.8" text-anchor="middle" fill="${color}" font-family="ui-monospace,monospace" font-size="6.8" font-weight="700">${glyph}</text>` +
    `</svg>`
  );
}

function getSsrFileExtensionIconSvg(filePath) {
  const p = String(filePath || "").toLowerCase();
  if (/\.mdx?$/.test(p)) return SSR_MD_BADGE_SVG;
  if (/\.(?:c|h|cc|cpp|hpp)$/.test(p)) return makeSsrExtGlyphSvg("#60a5fa", p.endsWith(".h") || p.endsWith(".hpp") ? "H" : "C");
  if (/\.(?:mjs|cjs|js|jsx)$/.test(p)) return makeSsrExtGlyphSvg("#eab308", "JS");
  if (/\.tsx?$/.test(p)) return makeSsrExtGlyphSvg("#3b82f6", "TS");
  if (/\.s?css$/.test(p)) return makeSsrExtGlyphSvg("#38bdf8", "#");
  if (/\.jsonc?$/.test(p)) return makeSsrExtGlyphSvg("#f59e0b", "{}");
  if (/\.html?$/.test(p)) return makeSsrExtGlyphSvg("#f97316", "<>");
  if (/\.rs$/.test(p)) return makeSsrExtGlyphSvg("#fb923c", "RS");
  if (/\.py$/.test(p)) return makeSsrExtGlyphSvg("#60a5fa", "PY");
  if (/\.(?:sh|bash|zsh)$/.test(p)) return makeSsrExtGlyphSvg("#4ade80", "$");
  return SSR_CODE_FILE_SVG;
}

const SSR_COPY_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="w-4 h-4"><path d="M360-240q-33 0-56.5-23.5T280-320v-480q0-33 23.5-56.5T360-880h360q33 0 56.5 23.5T800-800v480q0 33-23.5 56.5T720-240H360Zm0-80h360v-480H360v480ZM200-80q-33 0-56.5-23.5T120-160v-560h80v560h440v80H200Zm160-240v-480 480Z"/></svg>';
const SSR_FORK_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="h-4 w-4"><path d="M530-140V-290.77q-18.77-68.62-66-101.81T360.85-425.77q-16.39,0-33.15,1.88t-32.77,4.65l73.39,74l-42.15,42.15L180-449.23L326.15-595.38l42.15,42.15l-73.39,74q14.77-2.77 30.54-4.15t32.92-1.38q49.39,0 93.96,18.69T530-407.54V-704.69l-74,74l-42.15-42.77L560-819.61L706.15-673.46L664-631.31l-74-73.39V-140H530Z"></path></svg>';
const SSR_THUMB_UP_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="h-4 w-4"><path d="M709.23-140H288.46V-620L553.85-883.84L587.69-850q6.23,6.23 10.35,16.5t4.12,19.35V-804L559.69-620h268q28.54,0 50.42,21.88T900-547.69v64.61q0,6.23-1.62,13.46t-3.62,13.46L780.15-185.69q-8.62,19.23-28.85,32.46T709.23-140ZM348.46-200H709.23q4.23,0 8.65-2.31t6.73-7.69L840-480v-67.69q0-5.39-3.46-8.85T827.69-560H483.85L534-779.23L348.46-594.46V-200Zm0-394.46V-560q0,0 0,3.46t0,8.85V-480v270q0,5.39 0,7.69t0,2.31V-594.46Zm-60-25.54v60H160v360H288.46v60H100V-620H288.46Z"/></svg>';
const SSR_THUMB_DOWN_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="h-4 w-4"><path d="M250.77-803.84H671.54v480L406.15-60L372.31-93.85q-6.23-6.23-10.35-16.5t-4.12-19.35v-10.15l42.46-184h-268q-28.54,0-50.42-21.88T60-396.15v-64.61q0-6.23 1.62-13.46t3.62-13.46L179.85-758.15q8.62-19.23 28.85-32.46t42.08-13.23Zm360.77,60H250.77q-4.23,0-8.65,2.31t-6.73,7.69L120-463.84v67.69q0,5.39 3.46,8.85t8.85,3.46H476.15L426-164.61L611.54-349.38V-743.84Zm0,394.46v-34.46q0,0 0-3.46t0-8.85v-67.69v-270q0-5.39 0-7.69t0-2.31v394.46Zm60,25.54v-60H800v-360H671.54v-60H860v480H671.54Z"/></svg>';
const SSR_UNDO_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="w-4 h-4"><path d="M280-200v-80h284q63 0 109.5-40T720-420q0-60-46.5-100T564-560H312l104 104-56 56-200-200 200-200 56 56-104 104h252q97 0 166.5 63T800-420q0 94-69.5 157T564-200H280Z"/></svg>';

export function renderSsrMarkdown(rawText) {
  let src = String(rawText || "")
    .replace(/\r\n?/g, "\n")
    .replace(/<!--\s*GOAL_(?:COMPLETE|CANCELLED)\s*-->/gi, "")
    .trim();
  if (!src) return "";

  const lines = src.split("\n");
  const blocks = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    /* Blank line */
    if (!line.trim()) {
      i++;
      continue;
    }

    /* Fenced code block */
    const fenceM = line.match(/^\s*```([a-zA-Z0-9_+-]*)\s*$/);
    if (fenceM) {
      const lang = escapeHtml(fenceM[1] || "text");
      const codeLines = [];
      i++;
      while (i < lines.length && !/^\s*```\s*$/.test(lines[i])) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      blocks.push(
        `<div dir="ltr" class="csg-codeblock md-code-surface relative whitespace-pre-wrap word-break-all my-2 rounded-xl bg-muted border border-border">` +
        `<div class="csg-codeblock-header min-h-7 relative box-border flex flex-row items-center justify-between rounded-t border-b border-border px-2 py-0.5">` +
        `<div class="csg-code-lang font-sans text-base text-muted-foreground">${lang}</div>` +
        `<div class="flex flex-row items-center gap-2 justify-end">` +
        `<button type="button" class="csg-code-copy appearance-none bg-transparent border-0 p-0 cursor-pointer text-secondary-foreground hover:text-foreground transition-colors" data-csg-action="chat.code.copy" aria-label="Copy" title="Copy">${SSR_COPY_SVG}</button>` +
        `</div></div>` +
        `<div class="p-3"><pre dir="ltr" class="csg-code-pre m-0 whitespace-pre-wrap break-words font-mono text-sm"><code dir="ltr" class="language-${lang}">${escapeHtml(codeLines.join("\n"))}</code></pre></div>` +
        `</div>`
      );
      continue;
    }

    /* Heading */
    const headM = line.match(/^\s*(#{1,6})\s+(.+?)\s*#*$/);
    if (headM) {
      const lvl = headM[1].length;
      blocks.push(`<h${lvl} class="csg-md-h${lvl}">${renderSsrInlineMarkdown(headM[2])}</h${lvl}>`);
      i++;
      continue;
    }

    /* Horizontal rule */
    if (/^\s*(?:---+|\*\*\*+|___+)\s*$/.test(line)) {
      blocks.push('<hr class="csg-md-hr" />');
      i++;
      continue;
    }

    /* Table */
    if (
      line.includes("|") &&
      i + 1 < lines.length &&
      /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/.test(lines[i + 1])
    ) {
      const splitRow = (r) =>
        r.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
      const headers = splitRow(line);
      i += 2;
      const bodyRows = [];
      while (i < lines.length && lines[i].includes("|") && lines[i].trim()) {
        bodyRows.push(splitRow(lines[i]));
        i++;
      }
      const thead = `<thead><tr>${headers.map((h) => `<th>${renderSsrInlineMarkdown(h)}</th>`).join("")}</tr></thead>`;
      const tbody = `<tbody>${bodyRows.map((r) => `<tr>${r.map((c) => `<td>${renderSsrInlineMarkdown(c)}</td>`).join("")}</tr>`).join("")}</tbody>`;
      blocks.push(`<div class="md-table-bleed"><div class="md-table-host"><div class="md-table-scroll"><table>${thead}${tbody}</table></div></div></div>`);
      continue;
    }

    /* Blockquote or GitHub alert */
    if (/^\s*>\s?/.test(line)) {
      const qLines = [];
      while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
        qLines.push(lines[i].replace(/^\s*>\s?/, ""));
        i++;
      }
      const alertMatch = qLines[0] && qLines[0].match(/^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*(.*)$/i);
      if (alertMatch) {
        const kind = alertMatch[1].toLowerCase();
        const bodyLines = [];
        if (alertMatch[2]) bodyLines.push(alertMatch[2]);
        for (let k = 1; k < qLines.length; k++) bodyLines.push(qLines[k]);
        blocks.push(
          `<div class="markdown-alert markdown-alert-${kind}">` +
          `<p class="markdown-alert-title">${alertMatch[1].toUpperCase()}</p>` +
          `<p>${bodyLines.map((ln) => renderSsrInlineMarkdown(ln)).join("<br />")}</p>` +
          `</div>`
        );
      } else {
        blocks.push(`<blockquote class="csg-md-quote">${renderSsrInlineMarkdown(qLines.join("\n")).replace(/\n/g, "<br />")}</blockquote>`);
      }
      continue;
    }

    /* Unordered / task list */
    if (/^\s*[-*+]\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
        const rawItem = lines[i].replace(/^\s*[-*+]\s+/, "");
        const taskMatch = rawItem.match(/^\[( |x|X)\]\s+(.*)$/);
        if (taskMatch) {
          const checked = taskMatch[1].toLowerCase() === "x";
          items.push(
            `<li class="csg-task-item"><input type="checkbox" class="csg-task-box" disabled${checked ? " checked" : ""} /> ` +
            `<span>${renderSsrInlineMarkdown(taskMatch[2])}</span></li>`
          );
        } else {
          items.push(`<li>${renderSsrInlineMarkdown(rawItem)}</li>`);
        }
        i++;
      }
      blocks.push(`<ul class="csg-md-ul">${items.join("")}</ul>`);
      continue;
    }

    /* Ordered list (Wave 66: merge loose blank-line / indented-subline items into single <ol> + preserve start) */
    const olStartMatch = line.match(/^\s*(\d+)\.\s+/);
    if (olStartMatch) {
      const startNum = Number(olStartMatch[1]);
      const startAttr = Number.isInteger(startNum) && startNum !== 1 ? ` start="${startNum}"` : "";
      const items = [];
      while (i < lines.length) {
        if (/^\s*\d+\.\s+/.test(lines[i])) {
          items.push(renderSsrInlineMarkdown(lines[i].replace(/^\s*\d+\.\s+/, "")));
          i++;
          continue;
        }
        if (items.length > 0 && /^\s{2,}[-*+]\s+/.test(lines[i])) {
          const subItems = [];
          while (i < lines.length && /^\s{2,}[-*+]\s+/.test(lines[i])) {
            const subLine = lines[i].trim().replace(/^[-*+]\s+/, "");
            subItems.push(`<li>${renderSsrInlineMarkdown(subLine)}</li>`);
            i++;
          }
          items[items.length - 1] += `<ul class="list-disc pl-5 mt-1 space-y-1">${subItems.join("")}</ul>`;
          continue;
        }
        if (items.length > 0 && /^\s{2,}\S/.test(lines[i]) && !/^\s*```/.test(lines[i])) {
          const subLine = lines[i].trim();
          items[items.length - 1] += `<br />${renderSsrInlineMarkdown(subLine)}`;
          i++;
          continue;
        }
        if (!lines[i].trim()) {
          let look = i;
          while (look < lines.length && !lines[look].trim()) look++;
          if (look < lines.length && /^\s*\d+\.\s+/.test(lines[look])) {
            i = look;
            continue;
          }
        }
        break;
      }
      blocks.push(`<ol class="csg-md-ol"${startAttr}>${items.map((x) => `<li>${x}</li>`).join("")}</ol>`);
      continue;
    }

    /* Standalone sticker line: render as block element outside <p> so line-height never inflates */
    const stickerLineM = line.match(SSR_STICKER_LINE_RE);
    if (stickerLineM) {
      const idx = stickerLineM[1] ?? stickerLineM[2] ?? stickerLineM[3];
      const stickerHtml = renderSsrStickerHtml(idx);
      if (stickerHtml) blocks.push(stickerHtml);
      i++;
      continue;
    }

    /* Paragraph */
    const pLines = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^\s*```/.test(lines[i]) &&
      !/^\s*#{1,6}\s+/.test(lines[i]) &&
      !/^\s*(?:---+|\*\*\*+|___+)\s*$/.test(lines[i]) &&
      !/^\s*>\s?/.test(lines[i]) &&
      !/^\s*[-*+]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i]) &&
      !SSR_STICKER_LINE_RE.test(lines[i]) &&
      !(lines[i].includes("|") && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/.test(lines[i + 1]))
    ) {
      pLines.push(lines[i]);
      i++;
    }
    blocks.push(`<p>${renderSsrInlineMarkdown(pLines.join("\n")).replace(/\n/g, "<br />")}</p>`);
  }

  return blocks.join("");
}

const SSR_CHEVRON_RIGHT_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="h-3.5 w-3.5 shrink-0 transition-all duration-200 text-muted-foreground group-hover:text-secondary-foreground"><path d="M517.85-480 354.92-642.92q-8.3-8.31-8.5-20.89-.19-12.57 8.5-21.27 8.7-8.69 21.08-8.69 12.38 0 21.08 8.69l179.77 179.77q5.61 5.62 7.92 11.85 2.31 6.23 2.31 13.46t-2.31 13.46q-2.31 6.23-7.92 11.85L397.08-274.92q-8.31 8.3-20.89 8.5-12.57.19-21.27-8.5-8.69-8.7-8.69-21.08 0-12.38 8.69-21.08L517.85-480Z"></path></svg>';

const SSR_CI_FIREHOSE_RE = /(?:^|\n)\s*(?:###\s*`Fracital\/|\|\s*Verdict\s*\|\s*Risk\s*\|\s*Safe to Ship\s*\||\[CI (?:RED|GREEN)\])/i;
const SSR_SYSTEM_MSG_RE = /\[Cross-project message\]|\[board\]|<SYSTEM_MESSAGE>/i;
const SSR_GENERIC_TITLE_RE = /^(?:ci\s+watchdog|ci\s+firehose|system|status|message|notification|agent\s+message|message\s+from\s+system)$/i;

function buildConvTitleMap(state) {
  const map = new Map();
  if (!state || typeof state !== "object") return map;
  const addList = (arr) => {
    if (!Array.isArray(arr)) return;
    for (const c of arr) {
      if (!c || typeof c !== "object") continue;
      const id = String(c.conversation_id || c.id || "").trim().toLowerCase();
      const title = String(c.title || "").trim();
      if (id && title) map.set(id, title);
    }
  };
  addList(state.pinned);
  addList(state.conversations);
  return map;
}

function lookupSsrConvTitle(rawUuid, convTitleMap) {
  const uuid = String(rawUuid || "").toLowerCase().replace(/-+$/, "");
  if (!uuid || !convTitleMap || typeof convTitleMap.get !== "function") return "";
  const exact = convTitleMap.get(uuid);
  if (exact) return exact;
  if (typeof convTitleMap.entries === "function") {
    for (const [k, v] of convTitleMap.entries()) {
      if (v && String(k).toLowerCase().startsWith(uuid)) return v;
    }
  }
  return "";
}

function resolveSsrSenderUuidLabel(label, convTitleMap) {
  const s = String(label || "").trim();
  const m = s.match(/^(Message from\s+)([0-9a-f]{8}(?:-[0-9a-f-]{4,27})?)(?:\/[a-z0-9_-]+)?(?:\.{3})?$/i);
  if (!m) return s;
  const uuid = m[2].toLowerCase();
  const resolved = lookupSsrConvTitle(uuid, convTitleMap);
  if (resolved) return `${m[1]}${resolved}`;
  return `${m[1]}${uuid.slice(0, 8)}`;
}

function extractSsrTriggerHeader(t, raw, convTitleMap) {
  const explicit = [
    t.trigger_title,
    t.subagent_name,
    t.sender_name,
    t.sender_title,
    t.agent_name,
    t.header,
  ]
    .map((v) => String(v || "").trim())
    .find((v) => v && !SSR_GENERIC_TITLE_RE.test(v));
  if (explicit) return resolveSsrSenderUuidLabel(explicit, convTitleMap);

  const rawText = String(raw || "");
  const senderAttrM = rawText.match(/sender=([0-9a-f]{8}(?:-[0-9a-f-]{4,27})?|[a-zA-Z0-9._-]+)/i);
  if (senderAttrM) {
    const rawSender = senderAttrM[1].trim();
    const resolved = lookupSsrConvTitle(rawSender, convTitleMap);
    return `Message from ${resolved || (/^[0-9a-f-]{12,}$/i.test(rawSender) ? rawSender.slice(0, 8) : rawSender)}`;
  }
  const crossM = rawText.match(/\[Cross-project message\]\s*(?:from\s+)?([^\n:]+)/i);
  if (crossM) {
    return resolveSsrSenderUuidLabel(`Message from ${crossM[1].trim()}`, convTitleMap);
  }
  const subM = rawText.match(/(?:^|\n)\s*(Subagent\s+[^\n:]{1,64})/i);
  if (subM) return subM[1].trim();
  const repoM = rawText.match(/(?:^|\n)\s*###\s*`?(Fracital\/[^\s`]+)`?/i);
  if (repoM) return repoM[1].trim();
  return "";
}

function getSsrCollapsedLabel(t, raw, convTitleMap = null) {
  const role = String(t.role || "").toLowerCase();
  const kind = String(t.kind || "").toLowerCase();
  /* Never collapse genuine assistant or user replies into CI Firehose / system disclosures */
  if ((role === "assistant" || role === "user") && kind !== "system" && kind !== "status" && kind !== "agent_message" && t.collapsible !== true) {
    return "";
  }
  const rawTitle = String(t.title || "").trim();
  const specificTitle = rawTitle && !SSR_GENERIC_TITLE_RE.test(rawTitle) ? rawTitle : "";
  if (SSR_CI_FIREHOSE_RE.test(raw)) {
    return resolveSsrSenderUuidLabel(
      specificTitle || extractSsrTriggerHeader(t, raw, convTitleMap) || rawTitle || "CI Firehose",
      convTitleMap
    );
  }
  if (SSR_SYSTEM_MSG_RE.test(raw) || role === "system" || kind === "system") {
    return resolveSsrSenderUuidLabel(
      specificTitle || extractSsrTriggerHeader(t, raw, convTitleMap) || rawTitle || "Message from system",
      convTitleMap
    );
  }
  const isCollapsibleStatus =
    role === "status" ||
    role === "agent_message" ||
    kind === "status" ||
    kind === "agent_message" ||
    t.collapsible === true;
  if (isCollapsibleStatus) {
    const base = specificTitle || extractSsrTriggerHeader(t, raw, convTitleMap) || rawTitle || (kind === "agent_message" ? "Agent message" : "Status");
    return resolveSsrSenderUuidLabel(base, convTitleMap);
  }
  return "";
}

const SSR_ACTION_BTN_CLS =
  "agy-button agy-button-icon inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-transparent text-secondary-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary h-6 w-6 shrink-0 rounded-md";

const SSR_WORKED_BTN_CLS =
  "group flex items-center gap-1 text-left text-base px-2 min-h-8 py-1 rounded-lg tabular-nums select-none cursor-pointer w-full text-foreground hover:bg-muted transition-[opacity,background-color] bg-transparent border-0";

function isSsrToolOnlyTurn(t, raw) {
  if (!t || raw) return false;
  const role = String(t.role || "").toLowerCase();
  if (role === "user") return false;
  const kind = String(t.kind || "").toLowerCase();
  const title = String(t.title || "").trim().toLowerCase();
  const hasTools = Array.isArray(t.tool_calls) && t.tool_calls.length > 0;
  return kind === "tool" || hasTools || title === "tool execution" || title === "tool" || title === "worked";
}

function formatSsrWorkedLabel(groupTurns, nextTurn = null) {
  let explicitGroupSec = 0;
  let sumStepSec = 0;
  let totalTools = 0;
  let minMs = Infinity;
  let maxMs = -Infinity;
  for (const gt of groupTurns) {
    const wf = Number(gt.worked_for_sec ?? 0);
    if (Number.isFinite(wf) && wf > explicitGroupSec) explicitGroupSec = wf;
    const d = Number(gt.duration_sec ?? gt.duration_seconds ?? gt.elapsed_seconds ?? 0);
    if (Number.isFinite(d) && d > 0) sumStepSec += d;
    if (Array.isArray(gt.tool_calls)) totalTools += gt.tool_calls.length;
    else totalTools += 1;
    const sMs = Number(gt.started_at_ms) > 0 ? Number(gt.started_at_ms) : parseTimestampMs(gt.created_at);
    const eMs = Number(gt.ended_at_ms) > 0 ? Number(gt.ended_at_ms) : sMs;
    if (sMs > 0) {
      if (sMs < minMs) minMs = sMs;
      if (sMs > maxMs) maxMs = sMs;
    }
    if (eMs > 0 && eMs > maxMs) maxMs = eMs;
  }
  if (nextTurn && String(nextTurn.role || "").toLowerCase() === "assistant") {
    const nextMs = Number(nextTurn.started_at_ms) > 0 ? Number(nextTurn.started_at_ms) : parseTimestampMs(nextTurn.created_at);
    if (nextMs > 0 && Number.isFinite(minMs) && nextMs >= minMs && (nextMs - minMs) < 86400000) {
      if (nextMs > maxMs) maxMs = nextMs;
    }
  }
  let totalSec = 0;
  if (Number.isFinite(minMs) && Number.isFinite(maxMs) && maxMs > minMs) {
    totalSec = Math.max(1, Math.round((maxMs - minMs) / 1000));
  } else if (explicitGroupSec > 0) {
    totalSec = Math.round(explicitGroupSec);
  } else if (sumStepSec > 0) {
    totalSec = Math.round(sumStepSec);
  }
  const sec = Math.max(1, totalSec > 0 ? totalSec : totalTools);
  if (sec >= 3600) {
    const hrs = Math.floor(sec / 3600);
    const mins = Math.floor((sec % 3600) / 60);
    return mins > 0 ? `Worked for ${hrs}h ${mins}m` : `Worked for ${hrs}h`;
  }
  if (sec < 60) return `Worked for ${sec}s`;
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return rem > 0 ? `Worked for ${mins}m ${rem}s` : `Worked for ${mins}m`;
}

function unquoteSsrArg(v) {
  if (v === null || v === undefined) return "";
  let s = String(v).trim();
  for (let pass = 0; pass < 4; pass++) {
    const prev = s;
    if (s.length >= 2 && s.startsWith('"') && s.endsWith('"')) {
      try {
        const p = JSON.parse(s);
        if (typeof p === "string") {
          s = p.trim();
          continue;
        }
      } catch {}
      s = s.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, "\\").trim();
    } else if (s.length >= 2 && s.startsWith("'") && s.endsWith("'")) {
      s = s.slice(1, -1).replace(/\\'/g, "'").trim();
    } else {
      if (s.startsWith('\\"')) s = s.slice(2).trim();
      if (s.endsWith('\\"')) s = s.slice(0, -2).trim();
      while (s.startsWith('"')) s = s.slice(1).trim();
      while (s.endsWith('"')) s = s.slice(0, -1).trim();
    }
    if (s === prev) break;
  }
  return s.replace(/\\"/g, '"').replace(/^"+|"+$/g, "").trim();
}

function ssrFileExtBadge(basename) {
  const m = String(basename || "").match(/\.([a-z0-9]+)$/i);
  if (!m) return "";
  const ext = m[1].toUpperCase();
  if (ext === "JSON") return "{}";
  return ext.length <= 4 ? ext : "";
}

const SSR_CMD_ERROR_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="h-3.5 w-3.5 shrink-0"><path d="M480-280q17 0 28.5-11.5T520-320q0-17-11.5-28.5T480-360q-17 0-28.5 11.5T440-320q0 17 11.5 28.5T480-280Zm-40-160h80v-240h-80v240Zm40 360q-83 0-156-31.5T197-197q-54-54-85.5-127T80-480q0-83 31.5-156T197-763q54-54 127-85.5T480-880q83 0 156 31.5T763-763q54 54 85.5 127T880-480q0 83-31.5 156T763-197q-54 54-127 85.5T480-80Zm0-80q134 0 227-93t93-227q0-134-93-227t-227-93q-134 0-227 93t-93 227q0 134 93 227t227 93Zm0-320Z"/></svg>';

function formatSsrShortCwdBreadcrumb(cwd) {
  const raw = String(cwd || "").trim();
  if (!raw) return "";
  const homeNorm = raw.replace(/^\/home\/[^/]+(?=\/|$)/, "~").replace(/^\/Users\/[^/]+(?=\/|$)/, "~");
  if (homeNorm.length <= 24) return homeNorm;
  const parts = homeNorm.split("/").filter(Boolean);
  if (parts.length <= 2) return homeNorm;
  return `.../${parts.slice(-2).join("/")}`;
}

function renderSsrRunCommandRowHtml(obj, args) {
  const summary = unquoteSsrArg(obj.toolSummary || args.toolSummary || obj.summary || obj.label || "");
  const explicitCmd = unquoteSsrArg(obj.commandLine || obj.command || args.CommandLine || args.commandLine || args.command || args.cmd || "");
  const commandLine = explicitCmd || summary;
  const cwd = unquoteSsrArg(obj.cwd || args.Cwd || args.cwd || args.workdir || args.workingDirectory || "");
  const shortCwd = formatSsrShortCwdBreadcrumb(cwd);
  const rawOut = obj.output ?? obj.result ?? obj.combinedOutput?.full ?? obj.combinedOutput?.truncated ?? obj.stdout ?? obj.stderr ?? "";
  const output = String(rawOut || "").trim().slice(0, 4000);
  const rawExit = obj.exitCode ?? obj.exit_code ?? obj.returnCode ?? obj.return_code ?? args.exitCode;
  const exitCode = (rawExit !== null && rawExit !== undefined && rawExit !== "" && Number.isFinite(Number(rawExit)))
    ? Number(rawExit)
    : null;
  const hasCardBody = Boolean(explicitCmd || cwd || output || exitCode !== null);

  const verb = (summary || commandLine) ? "Ran" : "Ran command";
  const detailText = summary && summary !== commandLine
    ? summary
    : (commandLine.length > 72 ? `${commandLine.slice(0, 69)}...` : commandLine);
  const isMonoDetail = !summary || summary === commandLine;
  const tooltip = summary && commandLine && summary !== commandLine
    ? `${summary} - ${commandLine}`
    : (commandLine || summary || "Ran command");
  const detailCls = isMonoDetail
    ? "truncate min-w-0 font-mono text-compact mt-px ml-px text-muted-foreground"
    : "truncate min-w-0";

  const headInner =
    `<span class="shrink-0">${escapeHtml(verb)}</span>` +
    (detailText ? `<span class="${detailCls}">${escapeHtml(detailText)}</span>` : "") +
    (hasCardBody ? `<span class="inline-flex shrink-0 items-center">${SSR_CHEVRON_RIGHT_SVG}</span>` : "");

  if (!hasCardBody) {
    return (
      `<div class="csg-worked-for-tool-row csg-run-command-step flex flex-col" data-testid="run-command-step">` +
      `<div class="csg-worked-for-tool-head flex items-center gap-1.5 text-muted-foreground min-w-0 w-full text-left bg-transparent border-0" title="${escapeHtml(tooltip)}">${headInner}</div>` +
      `</div>`
    );
  }

  const isErr = exitCode !== null && exitCode !== 0;
  const cwdHtml = shortCwd
    ? `<span class="csg-command-cwd min-w-0 overflow-hidden text-ellipsis whitespace-nowrap font-mono text-muted-foreground" title="${escapeHtml(cwd)}">${escapeHtml(shortCwd)}</span>`
    : "";
  const promptText = shortCwd ? " $ " : "$ ";
  const copyBtnHtml = commandLine
    ? `<button type="button" class="csg-command-copy cursor-pointer inline-flex items-center justify-center rounded-md p-1 text-secondary-foreground hover:text-foreground pointer-events-auto bg-transparent border-0" data-csg-action="chat.command.copy" data-command="${escapeHtml(commandLine)}" aria-label="Copy command" title="Copy command">${SSR_COPY_SVG}</button>`
    : "";
  const exitHtml = exitCode !== null
    ? `<span class="${isErr ? "csg-command-exit is-error inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-xs text-error" : "csg-command-exit inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-xs text-muted-foreground"}" data-exit-code="${exitCode}" title="Exit code ${exitCode}">${isErr ? SSR_CMD_ERROR_SVG : ""}<span>exit ${exitCode}</span></span>`
    : "";
  const outputHtml = output
    ? `<div class="csg-command-output-wrap pt-1 border-t border-border"><pre class="csg-command-output relative max-h-[200px] overflow-y-auto whitespace-pre-wrap break-all px-2 py-1 font-mono text-sm text-muted-foreground m-0">${escapeHtml(output)}</pre></div>`
    : "";

  return (
    `<div class="csg-worked-for-tool-row csg-run-command-step flex flex-col" data-testid="run-command-step">` +
    `<button type="button" class="csg-worked-for-tool-head flex items-center gap-1.5 text-muted-foreground min-w-0 w-full text-left bg-transparent border-0 cursor-pointer hover:text-foreground" aria-expanded="false" data-state="closed" data-csg-cmd-toggle="1" data-ssr-collapsible-btn="1" title="${escapeHtml(tooltip)}">${headInner}</button>` +
    `<div class="csg-collapsible-body grid grid-rows-[0fr] opacity-0 pointer-events-none transition-[grid-template-rows,opacity] duration-150 ease-out hidden" data-open="false" hidden>` +
    `<div class="csg-collapsible-inner overflow-hidden min-h-0 flex flex-col py-0.5">` +
    `<div class="csg-command-card flex flex-col overflow-hidden rounded-lg border border-border shadow-sm group/run-command bg-background mt-0.5" data-testid="run-command-card">` +
    `<div class="csg-command-header flex grow items-start justify-between px-2 py-1 relative cursor-default">` +
    `<pre class="csg-command-line max-h-[120px] flex-1 overflow-y-auto whitespace-pre-wrap break-all font-mono text-sm m-0">${cwdHtml}<span class="csg-command-prompt text-muted-foreground">${promptText}</span><span class="csg-command-text text-foreground">${escapeHtml(commandLine)}</span></pre>` +
    `<div class="csg-command-actions absolute top-[3px] right-[3px] flex items-center gap-1 pl-6 transition-all duration-150"${isErr ? ' data-has-error="1"' : ""}>${copyBtnHtml}${exitHtml}</div>` +
    `</div>` +
    outputHtml +
    `</div></div></div></div>`
  );
}

function formatSsrToolActionRowHtml(tc) {
  const obj = typeof tc === "object" && tc ? tc : { name: String(tc || "tool") };
  const rawName = unquoteSsrArg(obj.name || obj.tool || "tool") || "tool";
  const lower = rawName.toLowerCase();
  if (/^(?:thinking|thought)$/i.test(lower)) return "";
  const args = (obj.args && typeof obj.args === "object")
    ? obj.args
    : ((obj.arguments && typeof obj.arguments === "object")
      ? obj.arguments
      : ((obj.input && typeof obj.input === "object") ? obj.input : {}));

  if (lower === "run_command" || lower === "bash" || lower.includes("terminal") || lower === "command") {
    return renderSsrRunCommandRowHtml(obj, args);
  }
  const targetPath = unquoteSsrArg(obj.path || args.Path || args.path || args.TargetFile || args.AbsolutePath || args.file || "");
  const targetBase = targetPath ? targetPath.split("/").pop() : "";
  const startLine = Number(obj.startLine || args.StartLine || 0) || 0;
  const endLine = Number(obj.endLine || args.EndLine || 0) || 0;
  const lineRange = startLine > 0 ? (endLine > startLine ? ` #L${startLine}-${endLine}` : ` #L${startLine}`) : "";
  const extBadge = ssrFileExtBadge(targetBase);
  const summary = unquoteSsrArg(obj.toolSummary || args.toolSummary || obj.summary || obj.label || "");
  const cmd = unquoteSsrArg(summary || obj.command || args.CommandLine || args.command || args.cmd || "");
  const query = unquoteSsrArg(args.Query || args.query || args.Pattern || args.pattern || summary);

  let verb = "";
  let detail = "";
  let linkPath = "";

  if (lower === "run_command" || lower === "bash" || lower.includes("terminal") || lower === "command") {
    verb = cmd ? "Ran" : "Ran command";
    detail = cmd.length > 72 ? `${cmd.slice(0, 69)}...` : cmd;
  } else if (lower === "read_file" || lower === "view_file" || lower.startsWith("view_file") || lower === "read") {
    verb = targetBase ? "Analyzed" : "Analyzed file";
    detail = targetBase ? `${extBadge ? `${extBadge} ` : ""}${targetBase}${lineRange}` : "";
    linkPath = targetPath;
  } else if (lower === "edit_file" || lower === "write_file" || lower.includes("replace_file") || lower.includes("edit") || lower.includes("write")) {
    verb = targetBase ? "Edited" : "Edited file";
    detail = targetBase ? `${extBadge ? `${extBadge} ` : ""}${targetBase}` : "";
    linkPath = targetPath;
  } else if (lower.includes("grep") || lower.includes("search") || lower.includes("find") || lower.includes("list_dir")) {
    verb = "Searched";
    detail = query ? (query.length > 56 ? `${query.slice(0, 53)}...` : query) : "workspace";
  } else if (lower === "enter_plan_mode") {
    verb = "Entered plan mode";
    detail = summary;
  } else if (lower === "exit_plan_mode" || lower === "update_plan") {
    verb = "Updated plan";
    detail = summary;
  } else if (lower === "update_steps" || lower === "update_focus") {
    verb = "Updated steps";
    detail = summary;
  } else if (lower === "read_board") {
    verb = "Read board";
  } else if (lower === "post_message") {
    verb = "Posted to board";
  } else if (lower === "swarm" || lower.startsWith("swarm_")) {
    verb = "Swarm";
    detail = summary || "action";
  } else if (lower.includes("browser") || lower.includes("open_url") || lower.includes("read_url")) {
    verb = "Browsed";
    detail = summary || "page";
  } else if (lower === "schedule" || lower === "manage_task") {
    verb = "Managed task";
    detail = summary;
  } else {
    verb = rawName.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
    detail = targetBase || summary.slice(0, 64);
    linkPath = targetPath;
  }

  let bodyHtml = `<span class="shrink-0">${escapeHtml(verb)}</span>`;
  if (detail) {
    if (linkPath) {
      const href = linkPath.startsWith("file://") ? linkPath : `file://${linkPath}`;
      bodyHtml +=
        `<a href="${escapeHtml(href)}" data-file-uri="${escapeHtml(href)}" class="csg-file-link inline-pill inline-flex items-center gap-1 rounded px-1 text-link no-underline hover:bg-secondary truncate min-w-0" title="${escapeHtml(linkPath)}">` +
        `<bdi class="context-scope-mention truncate">${escapeHtml(detail)}</bdi></a>`;
    } else {
      bodyHtml += `<span class="truncate min-w-0 opacity-85">${escapeHtml(detail)}</span>`;
    }
  }
  return `<div class="csg-worked-for-tool-head flex items-center gap-1.5 text-muted-foreground min-w-0">${bodyHtml}</div>`;
}

function renderSsrCollapsibleRow(label, bodyHtml, stepIndex, extraAttrs = "", turnSeq = 0) {
  const resolvedLabel = String(label || "").trim() || "Worked for 1s";
  const safeLabel = escapeHtml(resolvedLabel);
  const resolvedSeq = Number(turnSeq || stepIndex) || 0;
  const inner = bodyHtml || `<div class="text-xs text-muted-foreground px-2 py-1">${safeLabel}</div>`;
  return (
    `<div class="relative" data-step-index="${Number(stepIndex) || 0}" data-turn-seq="${resolvedSeq}" data-ssr="1"${extraAttrs}>` +
    `<button type="button" class="${SSR_WORKED_BTN_CLS}" data-testid="worked-for-collapsible" data-ssr-collapsible-btn="1" aria-expanded="false">` +
    `<span class="text-muted-foreground truncate min-w-0">${safeLabel}</span>` +
    `${SSR_CHEVRON_RIGHT_SVG}` +
    `</button>` +
    `<div class="overflow-y-auto outline-none focus-visible:ring-1 focus-visible:ring-ring rounded bleed-contain pl-3 pt-0.5 csg-collapsible-body" data-open="false" hidden>` +
    `<div class="flex flex-col gap-0.5">${inner}</div>` +
    `</div>` +
    `</div>`
  );
}

const SSR_STEP_CHECK_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 text-green-500"><path d="m424-296 282-282-56-56-226 226-114-114-56 56 170 170Zm56 216q-83 0-156-31.5T197-197q-54-54-85.5-127T80-480q0-83 31.5-156T197-763q54-54 127-85.5T480-880q83 0 156 31.5T763-763q54 54 85.5 127T880-480q0 83-31.5 156T763-197q-54 54-127 85.5T480-80Zm0-80q134 0 227-93t93-227q0-134-93-227t-227-93q-134 0-227 93t-93 227q0 134 93 227t227 93Zm0-320Z"/></svg>';
const SSR_STEP_PROGRESS_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" class="shrink-0 text-foreground"><circle cx="5.5" cy="5.5" r="1.45"/><circle cx="10.5" cy="5.5" r="1.45" opacity="0.55"/><circle cx="5.5" cy="10.5" r="1.45" opacity="0.55"/><circle cx="10.5" cy="10.5" r="1.45"/></svg>';
const SSR_STEP_PENDING_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true" class="shrink-0 text-muted-foreground"><circle cx="12" cy="12" r="8.5"/></svg>';
const SSR_STEP_CANCEL_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 text-muted-foreground"><path d="m336-280 144-144 144 144 56-56-144-144 144-144-56-56-144 144-144-144-56 56 144 144-144 144 56 56ZM480-80q-83 0-156-31.5T197-197q-54-54-85.5-127T80-480q0-83 31.5-156T197-763q54-54 127-85.5T480-880q83 0 156 31.5T763-763q54 54 85.5 127T880-480q0 83-31.5 156T763-197q-54 54-127 85.5T480-80Zm0-80q134 0 227-93t93-227q0-134-93-227t-227-93q-134 0-227 93t-93 227q0 134 93 227t227 93Zm0-320Z"/></svg>';

function renderSsrStepsChecklistHtml(steps) {
  if (!Array.isArray(steps) || steps.length === 0) return "";
  const hasActiveStep = steps.some((s) => {
    const raw = String(typeof s === "string" ? "pending" : (s?.status ?? s?.state ?? "pending")).trim().toLowerCase();
    return raw === "in_progress" || raw === "running" || raw === "active" || raw === "pending" || raw === "failed" || raw === "error";
  });
  if (!hasActiveStep) return "";
  const rows = [];
  for (const s of steps) {
    if (!s) continue;
    const title = String(typeof s === "string" ? s : (s.title ?? s.step ?? s.label ?? s.text ?? "")).trim();
    if (!title) continue;
    const raw = String(typeof s === "string" ? "pending" : (s.status ?? s.state ?? "pending")).trim().toLowerCase();
    const status = raw === "done" || raw === "completed" || raw === "complete"
      ? "done"
      : raw === "in_progress" || raw === "running" || raw === "active"
        ? "in_progress"
        : raw === "failed" || raw === "error"
          ? "failed"
          : raw === "skipped" || raw === "cancelled" || raw === "canceled"
            ? "skipped"
            : "pending";
    const iconSvg = status === "done"
      ? SSR_STEP_CHECK_SVG
      : status === "in_progress"
        ? SSR_STEP_PROGRESS_SVG
        : (status === "failed" || status === "skipped")
          ? SSR_STEP_CANCEL_SVG
          : SSR_STEP_PENDING_SVG;
    const iconColorCls = status === "failed"
      ? "text-error"
      : status === "done"
        ? "text-secondary-foreground"
        : status === "in_progress"
          ? "text-foreground"
          : "text-muted-foreground";
    const titleCls = status === "skipped"
      ? "min-w-0 text-muted-foreground line-through opacity-70"
      : status === "done" || status === "pending"
        ? "min-w-0 text-muted-foreground"
        : "min-w-0 text-foreground";
    rows.push(
      `<li data-testid="step-plan-item" class="flex min-w-0 items-center gap-3 text-base" data-status="${status}" data-step-status="${status}">` +
      `<span class="inline-flex shrink-0 items-center justify-center ${iconColorCls}">${iconSvg}</span>` +
      `<span class="${titleCls}">${escapeHtml(title)}</span></li>`
    );
  }
  if (!rows.length) return "";
  return `<div data-testid="step-plan" data-csg-steps-card="1" class="rounded-xl border border-border px-3 py-2 my-1.5"><ol class="m-0 flex list-none flex-col gap-2 p-0">${rows.join("")}</ol></div>`;
}

function extractSsrDiffPayload(obj) {
  if (!obj || typeof obj !== "object") return null;
  if (obj.diff && typeof obj.diff === "object") return obj.diff;
  if (obj.files_changed && typeof obj.files_changed === "object") return obj.files_changed;
  if (Array.isArray(obj.changed_files) && obj.changed_files.length > 0) {
    return { file_count: obj.changed_files.length, files: obj.changed_files };
  }
  return null;
}

function renderSsrChangedFilesCardHtml(diffObj) {
  if (!diffObj || typeof diffObj !== "object") return "";
  const rev = diffObj.review && typeof diffObj.review === "object" ? diffObj.review : null;
  const files = Array.isArray(diffObj.files)
    ? diffObj.files
    : (Array.isArray(diffObj.changed_files)
      ? diffObj.changed_files
      : (rev && Array.isArray(rev.files)
        ? rev.files
        : (rev && Array.isArray(rev.changed_files) ? rev.changed_files : [])));
  const fileCount = Number(
    diffObj.file_count ??
    diffObj.changed_files_count ??
    diffObj.count ??
    rev?.files_changed ??
    rev?.file_count ??
    files.length
  ) || 0;
  if (fileCount <= 0) return "";
  const totalAdditions = Number(
    diffObj.total_additions ??
    diffObj.review_added ??
    diffObj.added ??
    diffObj.additions ??
    rev?.added ??
    rev?.additions ??
    files.reduce((acc, f) => acc + (Number(f?.additions) || 0), 0)
  ) || 0;
  const totalDeletions = Number(
    diffObj.total_deletions ??
    diffObj.review_removed ??
    diffObj.removed ??
    diffObj.deletions ??
    rev?.removed ??
    rev?.deletions ??
    files.reduce((acc, f) => acc + (Number(f?.deletions) || 0), 0)
  ) || 0;
  const label = `${fileCount} ${fileCount === 1 ? "file" : "files"} changed`;
  return (
    `<div data-testid="changed-files-card" class="flex flex-col w-full select-none csg-changed-files-card" data-ssr="1">` +
    `<div data-testid="changed-files-card-header" class="flex flex-nowrap items-center justify-between pl-3 p-2 border border-border files-changed-header gap-1 transition-colors duration-200 cursor-pointer hover:bg-muted active:bg-secondary/80 rounded-xl">` +
    `<div class="flex items-center gap-1.5 overflow-hidden">` +
    `<span class="text-secondary-foreground truncate">${escapeHtml(label)}</span>` +
    `<div class="flex items-center gap-0.5">` +
    `<span class="text-green-500">+${totalAdditions}</span>` +
    `<span class="text-red-500">-${totalDeletions}</span>` +
    `</div>` +
    `${SSR_CHEVRON_RIGHT_SVG}` +
    `</div>` +
    `<button type="button" data-testid="changed-files-card-review" class="shrink-0 flex items-center gap-1 px-1.5 py-0.5 rounded-md cursor-pointer select-none border bg-muted hover:bg-secondary transition-colors text-secondary-foreground hover:text-foreground review-button">` +
    `${SSR_DIFFERENCE_SVG}<span>Review</span>` +
    `</button>` +
    `</div>` +
    `</div>`
  );
}

function buildSsrActionBarHtml(rawTimestamp, suppressInProgress = false) {
  const epochMs = parseTimestampMs(rawTimestamp);
  const relAge = rawTimestamp ? formatRelativeTime(rawTimestamp) : "";
  const ageHtml = relAge
    ? `<span data-screenshot-volatile="true" class="text-sm text-muted-foreground select-none px-1 whitespace-nowrap"${
        epochMs ? ` data-csg-ts="${epochMs}" title="${escapeHtml(new Date(epochMs).toISOString())}"` : ` title="${escapeHtml(String(rawTimestamp))}"`
      }>${escapeHtml(relAge)}</span>`
    : "";
  const hiddenAttrs = suppressInProgress ? ' hidden data-csg-inprogress-hidden="1"' : "";
  return (
    `<fieldset aria-label="Response actions" class="min-w-0 border-0 p-0 m-0"${hiddenAttrs}>` +
    `<div class="flex flex-col px-2" data-testid="cascade-system-message-toolbar" data-ssr="1">` +
    `<div class="-mx-1 flex flex-wrap items-center gap-x-1 gap-y-0.5 pt-3">` +
    `<div class="flex shrink-0 items-center">` +
    `<button type="button" class="${SSR_ACTION_BTN_CLS}" data-csg-action="chat.msg.copy" aria-label="Copy" title="Copy">${SSR_COPY_SVG}</button>` +
    `<button type="button" class="${SSR_ACTION_BTN_CLS}" data-csg-action="chat.msg.fork" aria-label="Fork Conversation" title="Fork Conversation">${SSR_FORK_SVG}</button>` +
    `<button type="button" class="${SSR_ACTION_BTN_CLS}" data-csg-action="chat.msg.thumb_up" aria-label="Good response" title="Good response">${SSR_THUMB_UP_SVG}</button>` +
    `<button type="button" class="${SSR_ACTION_BTN_CLS}" data-csg-action="chat.msg.thumb_down" aria-label="Bad response" title="Bad response">${SSR_THUMB_DOWN_SVG}</button>` +
    `</div>${ageHtml}</div></div></fieldset>`
  );
}

export function renderActiveChatHtml(activeChat, convTitleMap = null, activeConvId = "") {
  return renderActiveChatHtmlBridge(activeChat, convTitleMap, activeConvId);
}

function _legacyRenderActiveChatHtmlUnused(activeChat, convTitleMap = null, activeConvId = "") {
  if (!activeChat || !Array.isArray(activeChat.turns) || activeChat.turns.length === 0) return "";
  const turns = activeChat.turns;
  const out = [];
  let hasTurnDiffCard = false;
  let lastAssistantToolbarOutIdx = -1;
  let lastAssistantTimestamp = "";
  for (let i = 0; i < turns.length; i++) {
    const t = turns[i];
    if (!t) continue;
    const role = String(t.role || "").toLowerCase();
    const kind = String(t.kind || "").toLowerCase();
    if (role === "thinking" || kind === "thinking" || t.title === "Thinking") {
      continue;
    }
    const raw = String(t.text ?? t.content ?? t.message ?? t.response ?? "").replace(/<!--\s*GOAL_(?:COMPLETE|CANCELLED)\s*-->/gi, "").trim();

    /* Wave 64 + Wave 66b: group consecutive tool-only turns into ONE verbatim "Worked for Xs" button with human tool-action rows */
    if (isSsrToolOnlyTurn(t, raw)) {
      const group = [t];
      while (i + 1 < turns.length) {
        const next = turns[i + 1];
        if (!next) { i++; continue; }
        const nRole = String(next.role || "").toLowerCase();
        const nKind = String(next.kind || "").toLowerCase();
        if (nRole === "thinking" || nKind === "thinking" || next.title === "Thinking") { i++; continue; }
        const nRaw = String(next.text ?? next.content ?? next.message ?? next.response ?? "").replace(/<!--\s*GOAL_(?:COMPLETE|CANCELLED)\s*-->/gi, "").trim();
        if (!isSsrToolOnlyTurn(next, nRaw)) break;
        group.push(next);
        i++;
      }
      const nextTurn = i + 1 < turns.length ? turns[i + 1] : null;
      const label = formatSsrWorkedLabel(group, nextTurn);
      const toolRows = [];
      const groupArtifacts = [];
      const seenArtPaths = new Set();
      for (const gt of group) {
        const calls = Array.isArray(gt.tool_calls) ? gt.tool_calls : [];
        for (const tc of calls) {
          const rowHtml = formatSsrToolActionRowHtml(tc);
          if (rowHtml) toolRows.push(rowHtml);
        }
        if (Array.isArray(gt.artifacts)) {
          for (const art of gt.artifacts) {
            if (!art || typeof art !== "object") continue;
            const key = String(art.path || art.title || "");
            if (key && seenArtPaths.has(key)) continue;
            if (key) seenArtPaths.add(key);
            const cardHtml = renderArtifactCardHtml(art);
            if (cardHtml) groupArtifacts.push(cardHtml);
          }
        }
      }
      const groupMaxSeq = group.reduce((m, g) => Math.max(m, Number(g?.seq ?? g?.step_index ?? 0)), 0);
      out.push(renderSsrCollapsibleRow(label, toolRows.join(""), t.step_index, ' data-csg-worked-only="1"', groupMaxSeq));
      if (groupArtifacts.length > 0) {
        out.push(`<div data-testid="turn-cards-container" class="flex flex-col py-1 gap-1.5 [&:not(:empty)]:pb-2">${groupArtifacts.join("")}</div>`);
      }
      continue;
    }

    const collapsedLabel = getSsrCollapsedLabel(t, raw, convTitleMap);
    if (collapsedLabel) {
      const statusKind = SSR_CI_FIREHOSE_RE.test(raw)
        ? "ci"
        : (SSR_SYSTEM_MSG_RE.test(raw) || role === "system" || kind === "system" ? "system" : (kind || role || "status"));
      const bodyHtml = raw
        ? `<div class="text-xs text-muted-foreground whitespace-pre-wrap px-2 py-1" data-step-rows="true">${escapeHtml(raw.slice(0, 1200))}</div>`
        : "";
      const extraStatusAttrs =
        ` data-csg-status-row="1" data-csg-status-kind="${escapeHtml(statusKind)}" data-csg-status-title="${escapeHtml(collapsedLabel)}"`;
      out.push(renderSsrCollapsibleRow(collapsedLabel, bodyHtml, t.step_index, extraStatusAttrs, Number(t.seq ?? t.step_index) || 0));
      continue;
    }

    const rawAttList = [
      ...(Array.isArray(t.attachments) ? t.attachments : []),
      ...(Array.isArray(t.media) ? t.media : []),
    ];
    const hasAtts = rawAttList.length > 0;
    if (!raw && !hasAtts) continue;

    if (role === "user") {
      lastAssistantToolbarOutIdx = -1;
      lastAssistantTimestamp = "";
      const userHtml = raw ? renderSsrInlineMarkdown(raw).replace(/\n/g, "<br />") : "";
      const seenAtt = new Set();
      const attItems = hasAtts
        ? rawAttList
            .map((a) => {
              if (!a) return "";
              let rawPath = String(a.path || "").trim();
              let rawUrl = String(a.url || a.uri || a.src || "").trim();
              const brainRe = /^(?:file:\/\/)?\/home\/[^/\s]+\/\.gemini\/antigravity\/brain\/(.+)$/;
              const bm = (rawUrl || rawPath).match(brainRe);
              if (bm) {
                rawPath = `brain/${bm[1]}`;
                rawUrl = `/api/attachments?path=${encodeURIComponent(rawPath)}`;
              }
              const dedupKey = rawPath || rawUrl;
              if (!dedupKey || seenAtt.has(dedupKey)) return "";
              seenAtt.add(dedupKey);
              const filename = String(a.filename || a.name || (rawPath ? rawPath.split("/").pop() : "Attachment"));
              const mime = String(a.mime || a.mimeType || a.mime_type || "").toLowerCase();
              const isImg = mime.startsWith("image/") || /\.(png|jpe?g|webp|gif|avif)$/i.test(filename);
              let src = rawUrl;
              if (!src && rawPath) {
                src = `/api/attachments?path=${encodeURIComponent(rawPath)}`;
              }
              if (src && rawPath && /\/api\/attachments\?path=/i.test(src) && !/%2F/i.test(src)) {
                const basePrefix = src.split("/api/attachments?")[0];
                src = `${basePrefix}/api/attachments?path=${encodeURIComponent(rawPath)}`;
              }
              if (!isImg || !src || !/^(?:https?:\/\/|\/)/i.test(src)) {
                return `<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-border bg-secondary text-foreground text-xs" data-testid="user-message-document-chip">${escapeHtml(filename)}</span>`;
              }
              const fbUrl = rawPath ? `/api/attachments?path=${encodeURIComponent(rawPath)}` : "";
              const fbAttr = fbUrl && fbUrl !== src ? ` data-att-fb-src="${escapeHtml(fbUrl)}"` : "";
              return (
                `<button type="button" class="csg-att-thumb-btn flex shrink-0 h-16 w-16 cursor-pointer items-center justify-center overflow-hidden rounded-xl border border-gray-500/25 transition-opacity hover:opacity-80" data-no-scroll-jump="true" aria-label="Preview ${escapeHtml(filename)}">` +
                `<img class="csg-att-thumb h-16 w-16 object-cover" src="${escapeHtml(src)}" alt="${escapeHtml(filename)}" decoding="async" ` +
                `data-csg-att-fallback="1" data-att-label="${escapeHtml(filename)}"${fbAttr} />` +
                `</button>`
              );
            })
            .filter(Boolean)
            .join("")
        : "";
      const attHtml = attItems
        ? `<div class="csg-attachments-strip flex flex-wrap items-center justify-end gap-1.5" data-testid="user-message-media-scroll">${attItems}</div>`
        : "";
      const userTsRaw = t.created_at || t.timestamp || t.updated_at || t.ts || "";
      const userTsMs = parseTimestampMs(userTsRaw);
      const userRelAge = userTsRaw ? formatRelativeTime(userTsRaw) : "";
      const userAgeHtml = userRelAge
        ? `<span data-screenshot-volatile="true" class="text-sm me-1 self-center text-muted-foreground select-none whitespace-nowrap"${
            userTsMs ? ` data-csg-ts="${userTsMs}" title="${escapeHtml(new Date(userTsMs).toISOString())}"` : ` title="${escapeHtml(String(userTsRaw))}"`
          }>${escapeHtml(userRelAge)}</span>`
        : "";
      const userActionsHtml =
        `<div data-testid="user-message-actions" data-no-scroll-jump="true" class="flex flex-row items-center justify-end gap-0.5 px-1 select-none shrink-0 opacity-0 pointer-events-none can-hover:absolute can-hover:end-full can-hover:top-1/2 can-hover:-translate-y-1/2 can-hover:ps-0 can-hover:pe-1.5 group-hover/user-input-step:opacity-100 group-hover/user-input-step:pointer-events-auto group-focus-within/user-input-step:opacity-100 group-focus-within/user-input-step:pointer-events-auto transition-opacity">` +
        `${userAgeHtml}` +
        `<button type="button" data-csg-action="chat.user.copy" aria-label="Copy" title="Copy" class="text-muted-foreground transition-opacity p-1 hover:text-secondary-foreground pointer-events-auto cursor-pointer bg-transparent border-0">${SSR_COPY_SVG}</button>` +
        `<button type="button" data-testid="revert-button" data-csg-action="chat.user.revert" aria-label="Undo to this point" title="Undo to this point" class="text-muted-foreground transition-opacity p-1 hover:text-secondary-foreground pointer-events-auto cursor-pointer bg-transparent border-0">${SSR_UNDO_SVG}</button>` +
        `</div>`;
      const bubbleHtml = userHtml
        ? `<div class="flex items-center justify-end gap-1.5 w-full"><div class="flex flex-col items-end gap-1 min-w-0 max-w-[80%] relative"><div class="agy-user-bubble-frame relative p-px rounded-xl bg-card-border min-w-0 max-w-full"><div class="agy-user-bubble relative flex flex-col gap-2 p-1.5 rounded-[calc(theme(borderRadius.xl)-1px)] bg-card overflow-hidden" data-testid="user-message-bubble"><div data-testid="user-message-content" class="relative min-w-0 p-0.5">${userHtml}</div></div>${userActionsHtml}</div></div></div>`
        : "";
      out.push(
        `<div class="mb-1 w-full" data-testid="user-message" data-step-index="${Number(t.step_index) || 0}" data-turn-seq="${Number(t.seq ?? t.step_index) || 0}" data-ssr="1">` +
        `<div class="flex flex-col w-full group/user-input-step items-end gap-1 pt-6" data-testid="user-input-step">` +
        attHtml +
        bubbleHtml +
        `</div></div>`
      );
      continue;
    }

    const mdHtml = renderSsrMarkdown(raw);
    const turnArtifactsHtml = Array.isArray(t.artifacts) && t.artifacts.length > 0
      ? t.artifacts.map((art) => renderArtifactCardHtml(art)).filter(Boolean).join("")
      : "";
    if (!mdHtml && !turnArtifactsHtml) continue;
    const visibleText = mdHtml ? mdHtml.replace(/<[^>]+>/g, "").replace(/&nbsp;/gi, " ").trim() : "";
    const hasVisibleRich = mdHtml ? /<(?:img|svg|pre|table|button|a|hr)\b/i.test(mdHtml) : false;
    if (!visibleText && !hasVisibleRich && !turnArtifactsHtml) continue;

    const turnDiffHtml = renderSsrChangedFilesCardHtml(extractSsrDiffPayload(t));
    if (turnDiffHtml) hasTurnDiffCard = true;
    const combinedTurnCards = turnArtifactsHtml + turnDiffHtml;
    const turnCardsHtml = combinedTurnCards
      ? `<div data-testid="turn-cards-container" class="flex flex-col py-1 gap-1.5 [&:not(:empty)]:pb-2">${combinedTurnCards}</div>`
      : "";

    const turnTs = t.created_at || t.timestamp || t.updated_at || t.ts || "";
    const proseBlockHtml = (visibleText || hasVisibleRich)
      ? `<div data-testid="agent-response" data-quotable="true"><div class="px-2 py-1"><div class="prose markdown text-base leading-relaxed select-text flex flex-col text-left w-full [&_code:not(pre>code)]:bg-muted [&_code:not(pre>code)]:text-code [&_code:not(pre>code)]:rounded [&_code:not(pre>code)]:px-1 [&_code:not(pre>code)]:py-0.5 [&_code:not(pre>code)]:text-[0.9em]" data-markdown-root="">${mdHtml}</div></div></div>`
      : "";
    out.push(
      `<div class="flex flex-col gap-0.5 w-full scroll-mt-4 text-left" data-step-index="${Number(t.step_index) || 0}" data-turn-seq="${Number(t.seq ?? t.step_index) || 0}" data-ssr="1">` +
      proseBlockHtml +
      turnCardsHtml +
      `</div>`
    );
    if (visibleText || hasVisibleRich) {
      out.push(buildSsrActionBarHtml(turnTs, false));
      lastAssistantToolbarOutIdx = out.length - 1;
      lastAssistantTimestamp = turnTs;
    }
  }
  if (!hasTurnDiffCard) {
    const convDiffHtml = renderSsrChangedFilesCardHtml(extractSsrDiffPayload(activeChat));
    if (convDiffHtml) {
      out.push(`<div data-testid="turn-cards-container" class="flex flex-col py-1 gap-1.5 [&:not(:empty)]:pb-2">${convDiffHtml}</div>`);
    }
  }
  const stepsHtml = renderSsrStepsChecklistHtml(activeChat?.steps);
  if (stepsHtml) out.push(stepsHtml);
  const isChatRunning =
    activeChat?.is_running === true ||
    /^(?:running|streaming)$/i.test(String(activeChat?.status || "").trim());
  const idleStatusSummary = String(activeChat?.status_summary || "").trim();
  const runningTimersCount = Number(activeChat?.running_timers_count || 0);
  if (!isChatRunning && (idleStatusSummary || runningTimersCount > 0)) {
    const statusRowHtml = renderWaitingStatusHtml({
      isRunning: false,
      running_timers_count: runningTimersCount,
      status_summary: idleStatusSummary,
      subagents_running: Number(activeChat?.subagents_running || 0),
    });
    if (statusRowHtml) out.push(statusRowHtml);
  }
  if (isChatRunning && lastAssistantToolbarOutIdx >= 0) {
    out[lastAssistantToolbarOutIdx] = buildSsrActionBarHtml(lastAssistantTimestamp, true);
  }
  const items = out.join("");
  const cidAttrs = activeConvId
    ? ` data-conversation-id="${escapeHtml(activeConvId)}" data-cascade-id="${escapeHtml(activeConvId)}"`
    : "";
  return `<div class="csg-live-chat-thread w-full mx-auto py-6" style="max-width: max(30vw, var(--max-conversation-width, 48rem));" data-ssr-chat="1"${cidAttrs}>${items}</div>`;
}

let cachedShellHtml = null;

function loadShellTemplate() {
  if (cachedShellHtml !== null) return cachedShellHtml;
  for (const p of SHELL_HTML_CANDIDATES) {
    if (fs.existsSync(p)) {
      cachedShellHtml = fs.readFileSync(p, "utf8");
      return cachedShellHtml;
    }
  }
  return "<!DOCTYPE html><html><head><title>Darkmatter</title></head><body><div id=\"root\"></div></body></html>";
}

export function injectSsrIntoShellHtml(state) {
  let html = loadShellTemplate();
  const safeState = state && state.authenticated === true
    ? sanitizeSsrValue(state)
    : anonymousSsrState();
  const activeId = safeState.authenticated ? (safeState.active_conversation_id || "") : "";

  if (html.includes("</head>") && !html.includes('data-csg-chat-css="1"')) {
    html = html.replace(
      "</head>",
      '<link rel="stylesheet" href="/ui/chat/chat_append.css?v=63" data-csg-chat-css="1" />\n' +
      '<link rel="stylesheet" href="/ui/sidebar/sidebar_append.css?v=61" data-csg-sidebar-css="1" />\n' +
      '<link rel="stylesheet" href="/ui/composer/composer_append.css?v=61" data-csg-composer-css="1" />\n' +
      '</head>'
    );
  }

  const nowMs = Date.now();
  const activeIdLower = String(activeId || "").trim().toLowerCase();
  const orderedPinned = safeState.authenticated
    ? sortPinnedWithLilXanFirst(safeState.pinned || [])
    : [];
  const activeMeta = safeState.authenticated && activeId
    ? orderedPinned.find((p) => String(p.conversation_id || p.id || "").trim().toLowerCase() === activeIdLower) ||
      (safeState.conversations || []).find((c) => String(c.conversation_id || c.id || "").trim().toLowerCase() === activeIdLower) ||
      ((safeState.active_chat && (safeState.active_chat.title || safeState.active_chat.project || safeState.active_chat.project_id))
        ? {
            title: safeState.active_chat.title || "",
            project: safeState.active_chat.project || "",
            project_id: safeState.active_chat.project_id || "",
          }
        : null)
    : null;
  let headerProjName = "";
  let headerTitle = "";
  if (activeMeta) {
    const rawProj = String(activeMeta.project || activeMeta.project_name || activeMeta.repo || "").trim();
    headerProjName = rawProj && !SENTINEL_PROJECT_ID_RE.test(rawProj) ? rawProj : "";
    if (!headerProjName && activeMeta.project_id) {
      const matchedProj = (safeState.projects || []).find(
        (pr) => pr && (pr.id === activeMeta.project_id || pr.name === activeMeta.project_id)
      );
      if (matchedProj && matchedProj.name) headerProjName = String(matchedProj.name).trim();
    }
    headerTitle = String(activeMeta.title || activeMeta.name || activeId.slice(0, 8)).trim();
  }

  const tabstripHeaderBuf = encodeTabstripHeaderState({
    authenticated: Boolean(safeState.authenticated),
    activeConversationId: activeId,
    project: headerProjName,
    title: headerTitle,
    canGoBack: false,
    canGoForward: false,
    sidebarOpen: true,
    usageOpen: false,
    overviewOpen: false,
    auxOpen: false,
    nowMs,
    pinned: orderedPinned,
  });

  const acctObj = safeState.authenticated && safeState.account && typeof safeState.account === "object"
    ? safeState.account
    : {};
  const acctNameRaw = safeState.authenticated
    ? String(acctObj.name || acctObj.display_name || "Darcy Reed").trim()
    : "";
  const acctTierRaw = safeState.authenticated
    ? String(acctObj.tier || acctObj.plan || "Ultra").trim()
    : "";
  const acctAvatarRaw = safeState.authenticated
    ? (sanitizeSsrHref(String(acctObj.avatar_url || acctObj.avatar || "").trim()) || "/assets/images/darcy-avatar.8e9769ba.png")
    : "";
  const sshHostRaw = safeState.authenticated
    ? String(safeState.ssh_host || safeState.sshHost || acctObj.ssh_host || "").trim()
    : "";
  const sidebarConvs = safeState.authenticated && Array.isArray(safeState.conversations)
    ? safeState.conversations
        .filter(Boolean)
        .slice()
        .sort((a, b) => pinnedRecencyMs(b) - pinnedRecencyMs(a))
        .map((c) => {
          const proj = String(c.project || "").trim();
          const ws = String(c.workspace || "").trim();
          const pid = String(c.project_id || "").trim();
          const effectiveProjectId =
            (proj && !SENTINEL_PROJECT_ID_RE.test(proj) ? proj : "") ||
            (ws ? ws : "") ||
            (pid && !SENTINEL_PROJECT_ID_RE.test(pid) ? pid : "");
          return {
            id: String(c.id || c.conversation_id || "").trim(),
            title: String(c.title || c.id || "Conversation"),
            projectId: effectiveProjectId,
            age: c.age || formatRelativeAge(c.updated_at || c.last_modified_time || c.last_user_view_time),
            pinned: c.pinned === true,
            archived: c.archived === true,
            unread: c.unread === true,
            status: c.status,
            selected: Boolean(
              activeId &&
              String(c.id || c.conversation_id || "").trim().toLowerCase() === activeIdLower
            ),
          };
        })
    : [];
  const sidebarBinBuf = encodeSidebarStateBinary({
    authenticated: Boolean(safeState.authenticated),
    tabstripVisible: true,
    projectsSectionExpanded: true,
    conversationsSectionExpanded: true,
    pinnedSectionExpanded: true,
    accountMenuOpen: false,
    sshMenuOpen: false,
    activeConversationId: activeId,
    sshHost: sshHostRaw,
    account: {
      name: acctNameRaw,
      tier: acctTierRaw,
      avatarUrl: acctAvatarRaw,
    },
    projects: safeState.authenticated && Array.isArray(safeState.projects) ? safeState.projects : [],
    pinned: orderedPinned.map((p) => ({
      id: String(p.conversation_id || p.id || "").trim(),
      title: String(p.title || p.name || p.id || "Chat"),
      age: p.age || formatRelativeAge(p.last_user_view_time || p.updated_at || p.last_modified_time),
      pinned: true,
      status: p.is_running === true || p.status === "running" ? "running" : "idle",
    })),
    conversations: sidebarConvs,
  });

  if (safeState.authenticated) {
    /* Render signed-in SSH/account footer from sidebar_shell binary state so byte-1 never flashes "? Sign in Guest" */
    const footerHtml = renderSshFooterHtml(sidebarBinBuf);
    html = html.replace(
      /<div id="sidebar-footer"[\s\S]*?(?=\s*<\/aside>)/,
      () => footerHtml
    );

    const tabsHtml = renderComponentPinnedTabsHtml(orderedPinned, activeId, nowMs);
    if (tabsHtml) {
      html = html.replace(
        '<div class="agy-tabstrip-tabs">',
        () => `<div class="agy-tabstrip-tabs">${tabsHtml}`
      );
    }

    const projectsSectionHtml = renderProjectsSectionHtml(sidebarBinBuf);
    if (projectsSectionHtml) {
      html = html.replace(
        /<div class="group\/section-header flex items-center justify-between select-none pl-2 py-1 pr-1 z-10">\s*<div class="flex min-w-0 flex-1 items-center gap-1\.5">\s*<h2 id="projects-section-header"[\s\S]*?<div id="csg-projects-list" data-state-driven="1" class="relative z-\[1\] flex flex-col gap-0\.5(?: mt-1\.5)? mb-3"><\/div>/,
        () => projectsSectionHtml
      );
    }

    const conversationsSectionHtml = renderConversationsSectionHtml(sidebarBinBuf);
    if (conversationsSectionHtml) {
      html = html.replace(
        /<div class="group\/section-header flex items-center justify-between select-none pl-2 py-1 pr-1">\s*<div class="flex min-w-0 flex-1 items-center gap-1\.5">\s*<h2 id="conversations-section-header"[\s\S]*?<div id="csg-conversations-list" data-state-driven="1" class="relative z-\[1\] flex flex-col gap-0\.5"><\/div>/,
        () => conversationsSectionHtml
      );
    }

    const modelsList = Array.isArray(safeState.models) ? safeState.models : [];
    const convModelHint = String(
      safeState.active_chat?.model_label ||
      safeState.active_chat?.model ||
      safeState.active_chat?.active_model ||
      safeState.active_chat?.selected_model ||
      safeState.active_model ||
      ""
    ).trim();
    const matchedConvModel = convModelHint
      ? modelsList.find((m) => {
          if (!m) return false;
          const hintLow = convModelHint.toLowerCase();
          return [m.id, m.model_id, m.name, m.label, m.display_name]
            .some((v) => v && String(v).trim().toLowerCase() === hintLow);
        }) || null
      : null;
    const activeModel =
      matchedConvModel ||
      (convModelHint ? { label: convModelHint } : null) ||
      modelsList.find((m) => m && (m.default === true || m.selected === true || m.active === true)) ||
      modelsList.find((m) => m && /orchestrator|neon/i.test(String(m.label || m.name || m.id || ""))) ||
      modelsList[0] ||
      null;
    const rawModelLabel = String(
      activeModel?.label || activeModel?.display_name || activeModel?.name || "Orchestrator"
    )
      .replace(/^(?:antigravity)\s+/i, "")
      .trim();
    const isOrchestrator = !rawModelLabel || /^orchestrator(?:\b|\s)/i.test(rawModelLabel);
    let primaryRaw = rawModelLabel || "Orchestrator";
    let subRaw = String(activeModel?.sublabel || activeModel?.subtitle || "")
      .replace(/^(?:antigravity)\s+/i, "")
      .trim();
    if (isOrchestrator) {
      primaryRaw = "Orchestrator";
      const rest = rawModelLabel.replace(/^orchestrator\s*/i, "").trim();
      subRaw = rest || subRaw || "Gemini Neon Medium";
    } else if (!subRaw) {
      const mEffort = primaryRaw.match(/^(.+?)\s+(Low|Medium|High|Max|Flash|Pro)$/i);
      if (mEffort) {
        primaryRaw = mEffort[1].trim();
        subRaw = mEffort[2].trim();
      }
    }
    const modelPrimary = escapeHtml(primaryRaw);
    const modelSub = escapeHtml(subRaw);
    html = html.replace(
      /(<span data-testid="model-selector-trigger-label"[^>]*>)[^<]*((?:\s*<\/span>)?\s*<span class="opacity-70">)[^<]*(<\/span>)/,
      (m, a, b, c) => a + modelPrimary + b + (modelSub ? (b.trimStart().startsWith("</") ? modelSub : ` ${modelSub}`) : "") + c
    );
    const fullModelAria = modelSub ? `${modelPrimary} ${modelSub}` : modelPrimary;
    html = html.replace(
      /aria-label="Select model, current: [^"]*"/,
      `aria-label="Select model, current: ${fullModelAria}" data-model-selected="true" data-model-label="${fullModelAria}"`
    );

    const convTitleMap = buildConvTitleMap(safeState);
    const chatHtml = renderActiveChatHtml(safeState.active_chat, convTitleMap, activeId);
    const ssrTurnCount = Array.isArray(safeState.active_chat?.turns) ? safeState.active_chat.turns.length : 0;
    if (activeId) {
      const safeActiveId = escapeHtml(activeId);
      html = html.replace('data-csg-destination="NewRun"', 'data-csg-destination="Conversation"');
      html = html.replace(
        '<div id="home-scroll" class="relative z-[1] w-full flex-1 min-h-0 overflow-y-auto flex flex-col items-center justify-center px-4 gap-6 pt-6 pb-4">',
        '<div id="home-scroll" hidden class="hidden relative z-[1] w-full flex-1 min-h-0 overflow-y-auto flex flex-col items-center justify-center px-4 gap-6 pt-6 pb-4">'
      );
      html = html.replace(
        '<div id="home-greeting" data-testid="home-greeting"',
        '<div id="home-greeting" hidden data-testid="home-greeting"'
      );
      if (chatHtml) {
        const scrollBottomScript =
          `<script>(function(){` +
          `var u=false,inGo=false,ro=null;` +
          `var sels=["#csg-slot-chat","#csg-chat-scroller",".csg-chat-scroller",".csg-chat-scroll",".csg-chat-thread",".csg-live-chat-thread","#main-sheet","#agy-home"];` +
          `function go(){if(u)return;inGo=true;try{for(var i=0;i<sels.length;i++){var els=document.querySelectorAll(sels[i]);for(var j=0;j<els.length;j++){var el=els[j];if(el&&el.scrollHeight>el.clientHeight){el.scrollTop=el.scrollHeight;}}}}finally{inGo=false;}}` +
          `function stop(){u=true;if(ro){try{ro.disconnect();}catch(e){}}}` +
          `window.addEventListener("wheel",stop,{passive:true,once:true});` +
          `window.addEventListener("touchstart",stop,{passive:true,once:true});` +
          `window.addEventListener("pointerdown",stop,{passive:true,once:true});` +
          `go();` +
          `var sc0=document.getElementById("csg-slot-chat");` +
          `if(sc0){sc0.addEventListener("scroll",function(){if(!inGo&&sc0.scrollHeight-sc0.clientHeight-sc0.scrollTop>48){stop();}},{passive:true});}` +
          `if(typeof requestAnimationFrame==="function"){requestAnimationFrame(function(){go();requestAnimationFrame(go);});}` +
          `document.addEventListener("DOMContentLoaded",function(){go();if(typeof requestAnimationFrame==="function")requestAnimationFrame(go);});` +
          `window.addEventListener("load",function(){go();setTimeout(go,50);});` +
          `if(document.fonts&&document.fonts.ready){document.fonts.ready.then(function(){go();}).catch(function(){});}` +
          `if(typeof ResizeObserver==="function"){try{ro=new ResizeObserver(function(){go();});var sc=document.getElementById("csg-slot-chat");if(sc)ro.observe(sc);var th=document.querySelector(".csg-live-chat-thread");if(th)ro.observe(th);setTimeout(function(){if(ro)try{ro.disconnect();}catch(e){}},4000);}catch(e){}}` +
          `})();</script>`;
        html = html.replace(
          '<div id="csg-slot-chat" class="hidden relative z-[1] w-full flex-1 min-h-0"></div>',
          () => `<div id="csg-slot-chat" data-ssr-chat="1" data-ssr-conv-id="${safeActiveId}" data-ssr-turn-count="${ssrTurnCount}" class="relative z-[1] w-full flex-1 min-h-0 overflow-y-auto">${chatHtml}</div>${scrollBottomScript}`
        );
      } else {
        html = html.replace(
          '<div id="csg-slot-chat" class="hidden relative z-[1] w-full flex-1 min-h-0"></div>',
          () => `<div id="csg-slot-chat" data-ssr-conv-id="${safeActiveId}" data-ssr-turn-count="0" class="relative z-[1] w-full flex-1 min-h-0 overflow-y-auto"></div>`
        );
      }
      if (activeMeta) {
        const renderedHeader = renderHeaderHtml(tabstripHeaderBuf);
        const slotStart = renderedHeader.indexOf('<div id="titlebar-service-announcement-slot"');
        const toolbarStart = slotStart >= 0 ? renderedHeader.indexOf('<div class="agy-layout-vars', slotStart) : -1;
        if (slotStart >= 0 && toolbarStart > slotStart) {
          const slotHtml = renderedHeader.slice(slotStart, toolbarStart);
          html = html.replace(
            '<div id="titlebar-service-announcement-slot" data-testid="titlebar-service-announcement-slot" class="flex-1 min-w-0 py-0.5"><section aria-label="Announcements and tips" class="contents"></section></div>',
            () => slotHtml
          );
        }
      }
    }
  }

  if (!safeState.authenticated) {
    /* Zero-leak anonymous SSR: strip personal account, host, and workspace metadata from unauthenticated HTML (#1981, #2043, #2305) */
    const anonFooterHtml = renderSshFooterHtml(sidebarBinBuf);
    html = html
      .replace(/<div id="sidebar-footer"[\s\S]*?(?=\s*<\/aside>)/, () => anonFooterHtml)
      .replace(/tickletickets@outlook\.com/g, "")
      .replace(/Welcome back, Darcy\./g, "Welcome back.")
      .replace(/Account menu: Darcy Reed, Ultra/g, "Darcy Reed &middot; Guest account menu")
      .replace(/aria-label="Darcy Reed[^"]*"/g, 'aria-label="Darcy Reed &middot; Guest account menu"')
      .replace(/title="Darcy Reed[^"]*"/g, 'title="Darcy Reed &middot; Guest"')
      .replace(/alt="Darcy Reed"/g, 'alt="Darcy Reed"')
      .replace(/Darcy Reed Ultra Footer/g, "Account Footer")
      .replace(/>&middot; Ultra</g, ">&middot; Guest<")
      .replace(/<img[^>]*darcy-avatar[^>]*>/gi, '<span class="bg-secondary text-foreground" style="display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:9999px;line-height:1;font-size:12px;font-weight:500;">D</span>')
      .replace(
        /<button([^>]*\bid="csg-ssh-footer-btn"[^>]*?)style="([^"]*)"/i,
        '<button$1hidden style="display:none;$2"'
      )
      .replace(/Remote host switcher: SSH: [^"]+/g, "Remote host switcher")
      .replace(/SSH: [a-zA-Z0-9._:-]+/g, "")
      .replace(/\s*data-active-account="acct-primary"/g, "")
      .replace(/(<span id="csg-workspace-label"[^>]*>)cantseegravity(<\/span>)/g, "$1No Project$2")
      .replace(
        /(<button\s+id="csg-branch-picker"\b[^>]*?)(>)/i,
        '$1 hidden style="display:none;" aria-hidden="true"$2'
      )
      .replace(/aria-label="Select model, current: [^"]*"/g, 'aria-label="Select model"')
      .replace(
        /(<span data-testid="model-selector-trigger-label"[^>]*>)[^<]*((?:\s*<\/span>)?\s*<span class="opacity-70">)[^<]*(<\/span>)/,
        "$1Select model$2$3"
      );
  }

  const tabstripBinB64 = Buffer.from(tabstripHeaderBuf).toString("base64");
  const sidebarBinB64 = Buffer.from(sidebarBinBuf).toString("base64");
  const chatBinBundle = safeState.authenticated
    ? encodeChatSsrBinary(safeState.active_chat || null, safeState.active_chat || null, null)
    : encodeChatSsrBinary(null, null, null);
  const chatBinB64 = Buffer.from(chatBinBundle.bundleBuffer).toString("base64");
  const binTags =
    `<script id="__CSG_SSR_TABSTRIP_BIN__" type="application/octet-stream" data-encoding="base64" data-magic="CSGT">${tabstripBinB64}</script>\n` +
    `<script id="__CSG_SSR_SIDEBAR_BIN__" type="application/octet-stream" data-encoding="base64" data-magic="CSGS">${sidebarBinB64}</script>\n` +
    `<script id="__CSG_SSR_CHAT_BIN__" type="application/octet-stream" data-encoding="base64" data-magic="CSGB">${chatBinB64}</script>\n`;

  const safeJson = JSON.stringify(safeState)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
  const stateTag = `${binTags}<script id="__CSG_SSR_STATE__" type="application/json">${safeJson}</script>`;
  if (html.includes("</body>")) {
    html = html.replace("</body>", () => `${stateTag}\n</body>`);
  } else {
    html += stateTag;
  }
  return html;
}
