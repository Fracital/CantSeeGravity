import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SHELL_HTML_CANDIDATES = [
  process.env.CSG_SHELL_HTML || "",
  path.resolve(__dirname, "./shell.html"),
  path.resolve(__dirname, "../web/index.html"),
  path.resolve(__dirname, "../../../../dist/web/index.html"),
  path.resolve(__dirname, "../../../ui/shell/index.html"),
].filter(Boolean);

export const NO_STORE_HEADERS = Object.freeze({
  "Cache-Control": "private, no-store, no-cache, must-revalidate, max-age=0",
  "Pragma": "no-cache",
  "Expires": "0",
  "Vary": "Cookie, Authorization",
  "Surrogate-Control": "no-store",
  "CDN-Cache-Control": "no-store",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
});

const SECRET_KEY_RE = /(token|secret|cookie|password|passwd|api[_-]?key|csrf|sync[_-]?words?|oauth|credential|private[_-]?key|session[_-]?id|^authorization$)/i;
const PRIVATE_PATH_INLINE_RE = /(?:file:\/\/)?\/(?:home|Users|root)\/[^\s"'`<>)}\]]+/g;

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
    return val.replace(PRIVATE_PATH_INLINE_RE, "[redacted-path]");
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

const SSR_HMAC_KEY_PATH = process.env.CSG_SSR_HMAC_KEY_PATH || "/tmp/csg_ssr_hmac.key";
const SSR_SESSION_TTL_SEC = 30 * 24 * 60 * 60;
let cachedSsrHmacKey = null;

function getSsrHmacKey() {
  if (cachedSsrHmacKey) return cachedSsrHmacKey;
  const envKey = String(process.env.CSG_SSR_HMAC_KEY || "").trim();
  if (envKey) {
    cachedSsrHmacKey = Buffer.from(envKey, "utf8");
    return cachedSsrHmacKey;
  }
  try {
    const existing = fs.readFileSync(SSR_HMAC_KEY_PATH);
    if (existing.length >= 32) {
      cachedSsrHmacKey = existing;
      return cachedSsrHmacKey;
    }
  } catch {}
  const fresh = crypto.randomBytes(32);
  try {
    const fd = fs.openSync(SSR_HMAC_KEY_PATH, "wx", 0o600);
    try {
      fs.writeSync(fd, fresh);
    } finally {
      fs.closeSync(fd);
    }
    try { fs.chmodSync(SSR_HMAC_KEY_PATH, 0o600); } catch {}
    cachedSsrHmacKey = fresh;
    return cachedSsrHmacKey;
  } catch (err) {
    if (err && err.code === "EEXIST") {
      try {
        const raced = fs.readFileSync(SSR_HMAC_KEY_PATH);
        if (raced.length >= 32) {
          cachedSsrHmacKey = raced;
          return cachedSsrHmacKey;
        }
      } catch {}
    }
    try {
      fs.writeFileSync(SSR_HMAC_KEY_PATH, fresh, { mode: 0o600 });
      fs.chmodSync(SSR_HMAC_KEY_PATH, 0o600);
    } catch {}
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
  let auth = "";
  if (typeof reqOrHeaders.get === "function") {
    cookie = reqOrHeaders.get("cookie") || "";
    auth = reqOrHeaders.get("authorization") || "";
  } else {
    const h = reqOrHeaders.headers || reqOrHeaders;
    cookie = String(h.cookie || h.Cookie || "");
    auth = String(h.authorization || h.Authorization || "");
  }
  if (/\b(csg_session|csg_device_trust|__Host-csg_session)=[A-Za-z0-9._-]{16,}/.test(cookie)) {
    return true;
  }
  if (/^Bearer\s+[A-Za-z0-9._-]{16,}$/i.test(auth.trim())) {
    return true;
  }
  return false;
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
  const m = cookie.match(/(?:^|;\s*)csg_last_conv=([^;\s]+)/);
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
  if (!raw) return "";
  let ms = 0;
  if (typeof raw === "number") {
    ms = raw < 1e12 ? raw * 1000 : raw;
  } else {
    const num = Number(raw);
    if (Number.isFinite(num) && num > 1e8) {
      ms = num < 1e12 ? num * 1000 : num;
    } else {
      const parsed = Date.parse(String(raw));
      if (!Number.isNaN(parsed)) ms = parsed;
    }
  }
  if (!ms) return "";
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return "now";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h`;
  return `${Math.floor(diffSec / 86400)}d`;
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
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchActiveTurns(baseUrl, convId, limit = 120, timeoutMs = 1500, fwdHeaders = null) {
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
    if (!res.ok) return { turns: [], status: "idle", last_seq: 0 };
    const text = await res.text();
    const turns = [];
    let status = "idle";
    let lastSeq = 0;
    for (const block of text.split(/\n\n+/)) {
      const evM = block.match(/^event:\s*(.+)$/m);
      const dtM = block.match(/^data:\s*(.+)$/m);
      if (!evM || !dtM) continue;
      try {
        const obj = JSON.parse(dtM[1]);
        if (evM[1] === "turn") turns.push(sanitizeSsrValue(obj));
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

function sortPinnedWithLilXanFirst(pinned) {
  if (!Array.isArray(pinned) || pinned.length <= 1) return Array.isArray(pinned) ? pinned : [];
  const head = [];
  const rest = [];
  for (const p of pinned) {
    if (isLilXanTab(p)) head.push(p);
    else rest.push(p);
  }
  return head.length ? [...head, ...rest] : pinned;
}

export async function fetchSsrState(activeConvId = "", baseUrl = "http://127.0.0.1:3000", opts = {}) {
  if (!opts.authenticated) {
    return anonymousSsrState();
  }
  const t0 = performance.now();
  const fwdHeaders = extractForwardAuthHeaders(opts.headers || opts.req);
  const lastConvCookie = opts.lastConvCookie && /^[0-9a-f-]{8,64}$/i.test(opts.lastConvCookie)
    ? opts.lastConvCookie
    : "";
  const knownConvId =
    (activeConvId && /^[0-9a-f-]{8,64}$/i.test(activeConvId) ? activeConvId : "") ||
    lastConvCookie;

  const snapUrl = `${baseUrl}/api/thread/snapshot?id=${encodeURIComponent(knownConvId)}&limit=60`;
  const snap = await fetchJsonFast(snapUrl, 1500, fwdHeaders);
  if (snap && snap.ok !== false && (Array.isArray(snap.pinned) || Array.isArray(snap.conversations) || Array.isArray(snap.turns))) {
    const pinned = sortPinnedWithLilXanFirst(Array.isArray(snap.pinned) ? snap.pinned : []);
    const projects = Array.isArray(snap.projects) ? snap.projects : [];
    const conversations = Array.isArray(snap.conversations) ? snap.conversations : [];
    const models = Array.isArray(snap.models) ? snap.models : [];
    const resolvedConvId =
      knownConvId ||
      (snap.conversation_id && /^[0-9a-f-]{8,64}$/i.test(String(snap.conversation_id)) ? String(snap.conversation_id) : "") ||
      (pinned[0]?.conversation_id || pinned[0]?.id || "");
    let activeChat = {
      turns: Array.isArray(snap.turns) ? snap.turns : [],
      status: String(snap.status || (snap.is_running ? "running" : "idle")),
      last_seq: Number(snap.last_seq || 0),
      subagents_running: Number(snap.subagents_running ?? snap.subagents?.running ?? 0),
      focus: String(snap.focus || snap.status_message || ""),
    };
    if (!knownConvId && resolvedConvId && activeChat.turns.length === 0) {
      const fetched = await fetchActiveTurns(baseUrl, resolvedConvId, 60, 1500, fwdHeaders);
      if (fetched && Array.isArray(fetched.turns) && fetched.turns.length > 0) {
        activeChat = { ...activeChat, ...fetched };
      }
    }
    const elapsedMs = Number((performance.now() - t0).toFixed(2));
    return sanitizeSsrValue({
      ssr: true,
      authenticated: true,
      fetched_ms: elapsedMs,
      active_conversation_id: resolvedConvId,
      activeConversationId: resolvedConvId,
      pinned,
      projects,
      conversations,
      models,
      active_chat: activeChat,
    });
  }

  const [pinnedRes, projRes, convRes, modelsRes, parallelActiveRes] = await Promise.all([
    fetchJsonFast(`${baseUrl}/api/pinned`, 1200, fwdHeaders),
    fetchJsonFast(`${baseUrl}/api/projects`, 1200, fwdHeaders),
    fetchJsonFast(`${baseUrl}/api/conversations`, 1200, fwdHeaders),
    fetchJsonFast(`${baseUrl}/api/models`, 1200, fwdHeaders),
    knownConvId ? fetchActiveTurns(baseUrl, knownConvId, 120, 1500, fwdHeaders) : Promise.resolve(null),
  ]);
  const pinned = sortPinnedWithLilXanFirst(Array.isArray(pinnedRes?.pinned) ? pinnedRes.pinned : []);
  const projects = Array.isArray(projRes?.projects) ? projRes.projects : [];
  const conversations = Array.isArray(convRes?.conversations) ? convRes.conversations : [];
  const models = Array.isArray(modelsRes?.models) ? modelsRes.models : [];

  const resolvedConvId = knownConvId || (pinned[0]?.conversation_id || pinned[0]?.id || "");
  const activeRes = knownConvId
    ? parallelActiveRes
    : (resolvedConvId ? await fetchActiveTurns(baseUrl, resolvedConvId, 120, 1500, fwdHeaders) : null);
  const elapsedMs = Number((performance.now() - t0).toFixed(2));
  return sanitizeSsrValue({
    ssr: true,
    authenticated: true,
    fetched_ms: elapsedMs,
    active_conversation_id: resolvedConvId,
    activeConversationId: resolvedConvId,
    pinned,
    projects,
    conversations,
    models,
    active_chat: activeRes || { turns: [], status: "idle", last_seq: 0 },
  });
}

export function renderPinnedTabsHtml(pinned, activeConvId = "") {
  if (!Array.isArray(pinned) || pinned.length === 0) return "";
  const ordered = sortPinnedWithLilXanFirst(pinned);
  const closeSvg =
    '<svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" aria-hidden="true"><path d="M2.75 2.75l6.5 6.5M9.25 2.75l-6.5 6.5" /></svg>';
  const workingSvg =
    '<span class="agy-tab-status agy-tab-status--working" aria-label="Working"><svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="8" cy="8" r="5.5" opacity="0.25" /><path d="M8 2.5a5.5 5.5 0 0 1 5.5 5.5" /></svg></span>';
  return ordered
    .map((p) => {
      const rawId = String(p.conversation_id || p.id || "").trim();
      const id = escapeHtml(rawId);
      const title = escapeHtml(p.title || rawId || "Chat");
      const age = escapeHtml(formatRelativeAge(p.last_user_view_time || p.updated_at || p.last_modified_time));
      const isActive = activeConvId && rawId === activeConvId ? "1" : "0";
      const isRunning = Boolean(p.is_running === true || p.status === "running" || /running/i.test(String(p.status || "")));
      const statusHtml = isRunning
        ? workingSvg
        : age
          ? `<span class="agy-tab-age" data-screenshot-volatile="true">${age}</span>`
          : "";
      return (
        `<div id="pinned-tab-${id}" class="agy-tab" role="tab" tabindex="0" data-tab-id="pinned-tab-${id}" ` +
        `data-conversation-id="${id}" data-conv-id="${id}" data-running="${isRunning ? "1" : "0"}" ` +
        `data-active="${isActive}" aria-selected="${isActive === "1" ? "true" : "false"}" title="${title}" data-ssr="1">` +
        `<span class="agy-tab-title">${title}</span>` +
        statusHtml +
        `<button type="button" class="agy-tab-close" aria-label="Close tab" title="Close tab">${closeSvg}</button>` +
        `</div>`
      );
    })
    .join("");
}

export function renderProjectsHtml(projects) {
  if (!Array.isArray(projects) || projects.length === 0) return "";
  const folderSvg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" class="shrink-0 opacity-75"><path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/></svg>';
  return projects
    .map((p) => {
      const name = escapeHtml(p.name || p.id || "");
      return (
        `<div data-testid="project-row-sidebar" data-project-name="${name}" data-ssr="1" ` +
        `class="relative w-full select-none cursor-pointer flex flex-row justify-between rounded-[7px] agy-sidebar-row group px-2 py-1.5 items-center hover:bg-sidebar-muted">` +
        `<div class="relative flex gap-2 grow min-w-0 items-center">${folderSvg}<span class="truncate text-[13px]">${name}</span></div>` +
        `</div>`
      );
    })
    .join("");
}

export function renderConversationsHtml(conversations, activeConvId = "") {
  if (!Array.isArray(conversations) || conversations.length === 0) return "";
  const nonProject = conversations.filter((c) => {
    if (!c || c.pinned === true) return false;
    const proj = String(c.project || "").trim();
    const ws = String(c.workspace || "").trim();
    return !proj && !ws;
  });
  if (nonProject.length === 0) return "";
  return nonProject
    .map((c) => {
      const id = escapeHtml(c.id || "");
      const title = escapeHtml(c.title || c.id || "Conversation");
      const age = escapeHtml(formatRelativeAge(c.updated_at || c.last_modified_time));
      const activeCls = activeConvId && c.id === activeConvId ? " bg-sidebar-muted" : "";
      return (
        `<div data-testid="conversation-row-sidebar" data-conv-id="${id}" data-ssr="1" ` +
        `class="relative w-full select-none cursor-pointer flex flex-row justify-between rounded-[7px] agy-sidebar-row group px-2 py-1.5 items-center hover:bg-sidebar-muted${activeCls}">` +
        `<div class="relative flex gap-2 grow min-w-0 items-center"><span class="truncate text-[13px]">${title}</span></div>` +
        (age
          ? `<div class="relative flex items-center shrink-0 ml-2 text-[11px] text-muted-foreground">${age}</div>`
          : "") +
        `</div>`
      );
    })
    .join("");
}

export function renderActiveChatHtml(activeChat) {
  if (!activeChat || !Array.isArray(activeChat.turns) || activeChat.turns.length === 0) return "";
  const items = activeChat.turns
    .map((t) => {
      const text = escapeHtml(t.text || "");
      if (!text) return "";
      if (t.role === "user") {
        return (
          `<div class="flex flex-col items-end gap-1.5 w-full py-2" data-testid="user-message" data-step-index="${Number(t.step_index) || 0}" data-ssr="1">` +
          `<div class="rounded-xl px-3 py-2 bg-card border border-border text-sm text-foreground max-w-[85%] whitespace-pre-wrap" data-testid="user-message-bubble">${text}</div>` +
          `</div>`
        );
      }
      return (
        `<div class="flex flex-col gap-1 px-2 py-1 w-full text-left text-sm text-foreground whitespace-pre-wrap" data-testid="agent-response" data-step-index="${Number(t.step_index) || 0}" data-ssr="1">${text}</div>`
      );
    })
    .filter(Boolean)
    .join("");
  return `<div class="csg-live-chat-thread max-w-[768px] w-full mx-auto px-4 py-6" data-ssr-chat="1">${items}</div>`;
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
  return "<!DOCTYPE html><html><head><title>CantSeeGravity</title></head><body><div id=\"root\"></div></body></html>";
}

export function injectSsrIntoShellHtml(state) {
  let html = loadShellTemplate();
  const safeState = sanitizeSsrValue(state || anonymousSsrState());
  const activeId = safeState.authenticated ? (safeState.active_conversation_id || "") : "";

  if (safeState.authenticated) {
    const tabsHtml = renderPinnedTabsHtml(safeState.pinned, activeId);
    if (tabsHtml) {
      html = html.replace(
        '<div class="agy-tabstrip-tabs">',
        `<div class="agy-tabstrip-tabs">${tabsHtml}`
      );
    }

    const projHtml = renderProjectsHtml(safeState.projects);
    if (projHtml) {
      html = html.replace(
        '<div id="csg-projects-list" data-state-driven="1" class="relative z-[1] flex flex-col gap-0.5 mb-3"></div>',
        `<div id="csg-projects-list" data-state-driven="1" class="relative z-[1] flex flex-col gap-0.5 mb-3">${projHtml}</div>`
      );
    }

    const convHtml = renderConversationsHtml(safeState.conversations, activeId);
    if (convHtml) {
      html = html.replace(
        '<div id="csg-conversations-list" data-state-driven="1" class="relative z-[1] flex flex-col gap-0.5"></div>',
        `<div id="csg-conversations-list" data-state-driven="1" class="relative z-[1] flex flex-col gap-0.5">${convHtml}</div>`
      );
    }

    const modelsList = Array.isArray(safeState.models) ? safeState.models : [];
    const activeModel =
      modelsList.find((m) => m && (m.default === true || m.selected === true || m.active === true)) ||
      modelsList.find((m) => m && /orchestrator|neon/i.test(String(m.label || m.name || m.id || ""))) ||
      modelsList[0] ||
      null;
    const modelPrimary = escapeHtml(
      String(activeModel?.group || activeModel?.family || (activeModel?.name ? "Orchestrator" : "") || "Orchestrator")
    );
    const modelSub = escapeHtml(
      String(activeModel?.label || activeModel?.display_name || activeModel?.name || "Gemini Neon Medium")
    );
    html = html.replace(
      /(<span data-testid="model-selector-trigger-label"[^>]*>)[^<]*(<\/span>\s*<span class="opacity-70">)[^<]*(<\/span>)/,
      `$1${modelPrimary}$2${modelSub}$3`
    );

    const chatHtml = renderActiveChatHtml(safeState.active_chat);
    if (activeId && chatHtml) {
      html = html.replace('data-csg-destination="NewRun"', 'data-csg-destination="Conversation"');
      html = html.replace(
        '<div id="home-scroll" class="relative z-[1] w-full flex-1 min-h-0 overflow-y-auto flex flex-col items-center justify-center px-4 gap-6 pt-6 pb-4">',
        '<div id="home-scroll" class="hidden relative z-[1] w-full flex-1 min-h-0 overflow-y-auto flex flex-col items-center justify-center px-4 gap-6 pt-6 pb-4">'
      );
      html = html.replace(
        '<div id="csg-slot-chat" class="hidden relative z-[1] w-full flex-1 min-h-0"></div>',
        `<div id="csg-slot-chat" class="relative z-[1] w-full flex-1 min-h-0 overflow-y-auto">${chatHtml}</div>`
      );
      const activeMeta =
        (safeState.pinned || []).find((p) => p.id === activeId) ||
        (safeState.conversations || []).find((c) => c.id === activeId);
      if (activeMeta && activeMeta.title) {
        const safeTitle = escapeHtml(activeMeta.title);
        html = html.replace(
          'id="csg-top-breadcrumb"></span>',
          `id="csg-top-breadcrumb">${safeTitle}</span>`
        );
      }
    }
  }

  if (!safeState.authenticated) {
    /* Zero-leak anonymous SSR: strip personal account, host, and workspace metadata from unauthenticated HTML (#1981, #2043, #2305) */
    html = html
      .replace(/tickletickets@outlook\.com/g, "")
      .replace(/Welcome back, Darcy\./g, "Welcome back.")
      .replace(/Account menu: Darcy Reed, Ultra/g, "Sign in")
      .replace(/title="Darcy Reed[^"]*"/g, 'title="Sign in"')
      .replace(/alt="Darcy Reed"/g, 'alt="Guest"')
      .replace(/Darcy Reed Ultra Footer/g, "Account Footer")
      .replace(/>Darcy Reed</g, ">Sign in<")
      .replace(/>&middot; Ultra</g, ">Guest<")
      .replace(/<img[^>]*darcy-avatar[^>]*>/gi, '<span class="agy-sidebar-profile-avatar h-full w-full flex items-center justify-center text-[11px] font-medium text-muted-foreground">?</span>')
      .replace(/SSH: devbox/g, "Connect Remote")
      .replace(/\s*data-active-account="acct-primary"/g, "")
      .replace(/(<span id="csg-workspace-label"[^>]*>)cantseegravity(<\/span>)/g, "$1No Project$2");
  }

  const safeJson = JSON.stringify(safeState).replace(/</g, "\\u003c").replace(/>/g, "\\u003e");
  const stateTag = `<script id="__CSG_SSR_STATE__" type="application/json">${safeJson}</script>`;
  if (html.includes("</body>")) {
    html = html.replace("</body>", `${stateTag}\n</body>`);
  } else {
    html += stateTag;
  }
  return html;
}
