import crypto from "node:crypto";
import http from "node:http";
import net from "node:net";
import {
  NO_STORE_HEADERS,
  fetchSsrState,
  injectSsrIntoShellHtml,
  mintSsrSessionCookie,
  parseLastConvCookie,
  verifyRequestAuth,
} from "./src/lib/ssr_state.mjs";
import {
  CLAIM_BANKED_QUOTA_RPC,
  SIDEBAR_INBOX_KEYS,
  applyDefaultSidebarInboxMode,
  createClaimBankedQuotaReset,
  createNavigationHistoryTracker,
  filterSshHosts,
  normalizeSshHostsPayload,
} from "./src/lib/ag_wrapper_helpers.mjs";

const PORT = Number(process.env.PORT || process.env.CSG_SSR_PORT || 23104);
const HOST = process.env.HOST || process.env.CSG_SSR_HOST || "127.0.0.1";
const ORCH_URL = process.env.CSG_ORCH_URL || "http://127.0.0.1:23103";
const AUTH_VERIFY_URL = process.env.CSG_AUTH_VERIFY_URL || ORCH_URL;

const AUTH_CACHE_TTL_MS = 5000;
const AUTH_CACHE_MAX_ENTRIES = 64;
const verifiedAuthCache = new Map();
const ORCH_HEALTHY_TTL_MS = 60000;
const ORCH_STALE_GRACE_MS = 300000;
let orchHealthyUntilMs = 0;
let orchLastHealthyMs = 0;
let orchBgProbeInFlight = false;

function markOrchHealthy(nowMs = Date.now()) {
  orchLastHealthyMs = nowMs;
  orchHealthyUntilMs = nowMs + ORCH_HEALTHY_TTL_MS;
}

function triggerBgOrchHealthProbe() {
  if (orchBgProbeInFlight) return;
  orchBgProbeInFlight = true;
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 2500);
  fetch(`${ORCH_URL}/health`, { method: "GET", signal: ac.signal })
    .then((r) => {
      if (r && r.status === 200) markOrchHealthy();
    })
    .catch(() => {})
    .finally(() => {
      clearTimeout(timer);
      orchBgProbeInFlight = false;
    });
}

const QR_ENROLL_HOST = process.env.CSG_PUBLIC_HOST || "cantseegravity.int.eli.gift";
const QR_ENROLL_DEFAULT_TTL_SEC = 1800;
const QR_ENROLL_MIN_TTL_SEC = 60;
const QR_ENROLL_MAX_TTL_SEC = 3600;
const QR_ENROLL_MAX_PENDING = 256;
const pendingQrEnrollments = new Map();

const SYNC_WORD_LIST = [
  "able", "about", "above", "absent", "absorb", "abstract", "absurd", "abuse",
  "access", "accident", "account", "accuse", "achieve", "acid", "acoustic", "acquire",
  "across", "act", "action", "actor", "actress", "actual", "adapt", "add",
  "addict", "address", "adjust", "admit", "adult", "advance", "advice", "aerobic",
  "affair", "afford", "afraid", "again", "age", "agent", "agree", "ahead",
  "aim", "air", "airport", "aisle", "alarm", "album", "alcohol", "alert",
  "alien", "all", "alley", "allow", "almost", "alone", "alpha", "already",
  "also", "alter", "always", "amateur", "amazing", "among", "amount", "amused",
  "analyst", "anchor", "ancient", "anger", "angle", "angry", "animal", "ankle",
  "announce", "annual", "another", "answer", "antenna", "antique", "anxiety", "any",
  "apart", "apology", "appear", "apple", "approve", "april", "arch", "arctic",
  "area", "arena", "argue", "arm", "armed", "armor", "army", "around",
  "arrange", "arrest", "arrive", "arrow", "art", "artefact", "artist", "artwork",
  "ask", "aspect", "assault", "asset", "assist", "assume", "asthma", "athlete",
  "atom", "attack", "attend", "attitude", "attract", "auction", "audit", "august",
  "aunt", "author", "auto", "autumn", "average", "avocado", "avoid", "awake",
  "aware", "away", "awesome", "awful", "awkward", "axis", "baby", "bachelor",
  "bacon", "badge", "bag", "balance", "balcony", "ball", "bamboo", "banana",
  "banner", "bar", "barely", "bargain", "barrel", "base", "basic", "basket",
  "battle", "beach", "bean", "beauty", "because", "become", "beef", "before",
  "begin", "behave", "behind", "believe", "below", "belt", "bench", "benefit",
  "best", "betray", "better", "between", "beyond", "bicycle", "bid", "bike",
  "bind", "biology", "bird", "birth", "bitter", "black", "blade", "blame",
  "blanket", "blast", "bleak", "bless", "blind", "blood", "blossom", "blouse",
  "blue", "blur", "blush", "board", "boat", "body", "boil", "bomb",
  "bone", "bonus", "book", "boost", "border", "boring", "borrow", "boss",
  "bottom", "bounce", "box", "boy", "bracket", "brain", "brand", "brass",
  "brave", "bread", "breeze", "brick", "bridge", "brief", "bright", "bring",
  "brisk", "broccoli", "broken", "bronze", "broom", "brother", "brown", "brush",
  "bubble", "buddy", "budget", "buffalo", "build", "bulb", "bulk", "bullet",
  "bundle", "bunker", "burden", "burger", "burst", "bus", "business", "busy",
  "butter", "buyer", "buzz", "cabbage", "cabin", "cable", "cactus", "cage",
];

function purgeExpiredQrEnrollments(nowSec = Math.floor(Date.now() / 1000)) {
  for (const [code, entry] of pendingQrEnrollments) {
    if (!entry || entry.exp <= nowSec) {
      pendingQrEnrollments.delete(code);
    }
  }
}

function deriveSyncWords(chainSeed, enrollCode) {
  const digest = crypto.createHash("sha256").update(`${chainSeed}:${enrollCode}`).digest();
  const words = [];
  for (let i = 0; i < 25; i++) {
    words.push(SYNC_WORD_LIST[digest[i] % SYNC_WORD_LIST.length]);
  }
  return words;
}

async function readJsonBody(req, maxBytes = 65536) {
  const chunks = [];
  let totalBytes = 0;
  for await (const chunk of req) {
    totalBytes += chunk.length;
    if (totalBytes > maxBytes) {
      return { ok: false, status: 413, error: "payload_too_large" };
    }
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) return { ok: true, data: {} };
  try {
    const parsed = JSON.parse(raw);
    return { ok: true, data: parsed && typeof parsed === "object" ? parsed : {} };
  } catch {
    return { ok: false, status: 400, error: "invalid_json" };
  }
}

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    ...NO_STORE_HEADERS,
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": String(Buffer.byteLength(body)),
  });
  res.end(body);
}

function getAuthCacheKey(req) {
  const cookie = String(req?.headers?.cookie || "");
  const auth = String(req?.headers?.authorization || "").trim();
  const m = cookie.match(/(?:^|;\s*)(?:__Host-)?csg_session=(\d{9,12}\.[0-9a-f]{64})(?:$|;\s*)/i);
  const raw = m ? `s:${m[1]}` : (auth ? `a:${auth}` : "");
  if (!raw) return "";
  return crypto.createHash("sha256").update(raw).digest("hex");
}

async function verifyRequestAuthCached(req) {
  const key = getAuthCacheKey(req);
  if (!key) return false;
  const now = Date.now();
  const exp = verifiedAuthCache.get(key);
  if (typeof exp === "number" && exp > now) {
    return true;
  }
  if (exp !== undefined) {
    verifiedAuthCache.delete(key);
  }
  const ok = await verifyRequestAuth(req, AUTH_VERIFY_URL);
  if (!ok) return false;
  if (verifiedAuthCache.size >= AUTH_CACHE_MAX_ENTRIES) {
    for (const [k, v] of verifiedAuthCache) {
      if (v <= now) verifiedAuthCache.delete(k);
    }
    if (verifiedAuthCache.size >= AUTH_CACHE_MAX_ENTRIES) {
      const oldest = verifiedAuthCache.keys().next().value;
      if (oldest !== undefined) verifiedAuthCache.delete(oldest);
    }
  }
  verifiedAuthCache.set(key, now + AUTH_CACHE_TTL_MS);
  return true;
}

function isLoopbackHost(hostHeader) {
  const h = String(hostHeader || "").toLowerCase().trim();
  return h.startsWith("127.0.0.1") || h.startsWith("localhost") || h.startsWith("[::1]");
}

function isOriginAllowedForSession(req) {
  const reqHost = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0].trim().toLowerCase();
  const origin = String(req.headers.origin || "").trim();
  if (!origin) {
    return isLoopbackHost(reqHost) || Boolean(req.headers["x-forwarded-proto"]);
  }
  try {
    const u = new URL(origin);
    const originHost = u.host.toLowerCase();
    if (reqHost && originHost === reqHost) return true;
    if (isLoopbackHost(originHost) && isLoopbackHost(reqHost)) return true;
    return false;
  } catch {
    return false;
  }
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", `http://${HOST}:${PORT}`);
    if (url.searchParams.has("token")) {
      res.writeHead(401, {
        ...NO_STORE_HEADERS,
        "Content-Type": "application/json; charset=utf-8",
      });
      res.end(JSON.stringify({ ok: false, error: "query_token_rejected" }));
      return;
    }

    if (req.method === "POST" && (url.pathname === "/api/ssr/session" || url.pathname === "/_ssr/session")) {
      const csrfHdr = String(req.headers["x-csg-csrf"] || "").trim();
      if (csrfHdr !== "1") {
        const errBody = JSON.stringify({ ok: false, error: "csrf_header_required" });
        res.writeHead(403, {
          ...NO_STORE_HEADERS,
          "Content-Type": "application/json; charset=utf-8",
          "Content-Length": String(Buffer.byteLength(errBody)),
        });
        res.end(errBody);
        return;
      }
      const secFetchSite = String(req.headers["sec-fetch-site"] || "").trim().toLowerCase();
      if (secFetchSite === "cross-site") {
        const errBody = JSON.stringify({ ok: false, error: "cross_site_rejected" });
        res.writeHead(403, {
          ...NO_STORE_HEADERS,
          "Content-Type": "application/json; charset=utf-8",
          "Content-Length": String(Buffer.byteLength(errBody)),
        });
        res.end(errBody);
        return;
      }
      if (!isOriginAllowedForSession(req)) {
        const errBody = JSON.stringify({ ok: false, error: "origin_mismatch" });
        res.writeHead(403, {
          ...NO_STORE_HEADERS,
          "Content-Type": "application/json; charset=utf-8",
          "Content-Length": String(Buffer.byteLength(errBody)),
        });
        res.end(errBody);
        return;
      }
      const nowMs = Date.now();
      let orchOk = nowMs < orchHealthyUntilMs;
      const probePaths = ["/api/remote/info", "/health", "/api/remote/info"];
      for (let attempt = 0; attempt < 3 && !orchOk; attempt++) {
        const ac = new AbortController();
        const timer = setTimeout(() => ac.abort(), 2500);
        try {
          const r = await fetch(`${ORCH_URL}${probePaths[attempt]}`, { method: "GET", signal: ac.signal });
          orchOk = r.status === 200;
          if (orchOk) markOrchHealthy();
        } catch (err) {
          orchOk = false;
        } finally {
          clearTimeout(timer);
        }
        if (!orchOk && attempt < 2) {
          await new Promise((r) => setTimeout(r, 150 * (attempt + 1)));
        }
      }
      if (!orchOk && orchLastHealthyMs > 0 && (Date.now() - orchLastHealthyMs) < ORCH_STALE_GRACE_MS) {
        orchOk = true;
        triggerBgOrchHealthProbe();
      }
      if (!orchOk) {
        const errBody = JSON.stringify({ ok: false, error: "orchestrator_unavailable" });
        res.writeHead(503, {
          ...NO_STORE_HEADERS,
          "Content-Type": "application/json; charset=utf-8",
          "Content-Length": String(Buffer.byteLength(errBody)),
        });
        res.end(errBody);
        return;
      }
      const cookieVal = mintSsrSessionCookie();
      const reqHost = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0].trim();
      const fwdProto = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim().toLowerCase();
      const isPlainLoopback = isLoopbackHost(reqHost) && fwdProto !== "https" && !req.socket?.encrypted;
      const cookieAttrs = [
        `csg_session=${cookieVal}`,
        "Path=/",
        "HttpOnly",
        ...(isPlainLoopback ? [] : ["Secure"]),
        "SameSite=Strict",
        "Max-Age=2592000",
      ].join("; ");
      const okBody = JSON.stringify({ ok: true });
      res.writeHead(200, {
        ...NO_STORE_HEADERS,
        "Content-Type": "application/json; charset=utf-8",
        "Content-Length": String(Buffer.byteLength(okBody)),
        "Set-Cookie": cookieAttrs,
      });
      res.end(okBody);
      return;
    }

    if (req.method === "GET" && url.pathname === "/api/conversations") {
      const authenticated = await verifyRequestAuthCached(req);
      if (!authenticated) {
        sendJson(res, 401, { ok: false, error: "unauthorized" });
        return;
      }
      const ac = new AbortController();
      const timer = setTimeout(() => ac.abort(), 8000);
      try {
        const upstream = await fetch(`${ORCH_URL}/api/conversations${url.search || ""}`, {
          method: "GET",
          signal: ac.signal,
        });
        if (upstream.status === 200) markOrchHealthy();
        const bodyBuf = Buffer.from(await upstream.arrayBuffer());
        res.writeHead(upstream.status, {
          ...NO_STORE_HEADERS,
          "Content-Type": upstream.headers.get("content-type") || "application/json; charset=utf-8",
          "Content-Length": String(bodyBuf.length),
        });
        res.end(bodyBuf);
      } catch {
        sendJson(res, 502, { ok: false, error: "orchestrator_unavailable" });
      } finally {
        clearTimeout(timer);
      }
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/terminal/exec") {
      const authenticated = await verifyRequestAuthCached(req);
      if (!authenticated) {
        sendJson(res, 401, { ok: false, error: "unauthorized" });
        return;
      }
      const bodyRes = await readJsonBody(req, 16384);
      if (!bodyRes.ok) {
        sendJson(res, bodyRes.status, { ok: false, error: bodyRes.error });
        return;
      }
      const ac = new AbortController();
      const timer = setTimeout(() => ac.abort(), 12000);
      try {
        const upstream = await fetch(`${ORCH_URL}/api/terminal/exec`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(bodyRes.data || {}),
          signal: ac.signal,
        });
        if (upstream.status === 200) markOrchHealthy();
        const bodyBuf = Buffer.from(await upstream.arrayBuffer());
        res.writeHead(upstream.status, {
          ...NO_STORE_HEADERS,
          "Content-Type": upstream.headers.get("content-type") || "application/json; charset=utf-8",
          "Content-Length": String(bodyBuf.length),
        });
        res.end(bodyBuf);
      } catch {
        sendJson(res, 502, { ok: false, error: "orchestrator_unavailable" });
      } finally {
        clearTimeout(timer);
      }
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/sync/qr-code") {
      const authenticated = await verifyRequestAuthCached(req);
      if (!authenticated) {
        sendJson(res, 401, { ok: false, error: "unauthorized" });
        return;
      }
      const bodyRes = await readJsonBody(req, 16384);
      if (!bodyRes.ok) {
        sendJson(res, bodyRes.status, { ok: false, error: bodyRes.error });
        return;
      }
      const reqData = bodyRes.data || {};
      const nowSec = Math.floor(Date.now() / 1000);
      purgeExpiredQrEnrollments(nowSec);
      const rawTtl = Number(reqData.ttl_sec);
      const ttlSec = Number.isFinite(rawTtl)
        ? Math.min(QR_ENROLL_MAX_TTL_SEC, Math.max(QR_ENROLL_MIN_TTL_SEC, Math.floor(rawTtl)))
        : QR_ENROLL_DEFAULT_TTL_SEC;
      const chainSeed = crypto.randomBytes(32).toString("hex");
      const enrollCode = crypto.randomBytes(16).toString("hex");
      const exp = nowSec + ttlSec;
      const payload = {
        v: 2,
        host: QR_ENROLL_HOST,
        chain_seed: chainSeed,
        enroll_code: enrollCode,
        exp,
      };
      const words = deriveSyncWords(chainSeed, enrollCode);
      if (pendingQrEnrollments.size >= QR_ENROLL_MAX_PENDING) {
        const oldestKey = pendingQrEnrollments.keys().next().value;
        if (oldestKey !== undefined) pendingQrEnrollments.delete(oldestKey);
      }
      pendingQrEnrollments.set(enrollCode, {
        enroll_code: enrollCode,
        wordsKey: words.join(" "),
        exp,
        created_at: nowSec,
      });
      sendJson(res, 200, { ok: true, payload, words });
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/sync/qr-redeem") {
      const authenticated = await verifyRequestAuthCached(req);
      if (!authenticated) {
        sendJson(res, 401, { ok: false, error: "unauthorized" });
        return;
      }
      const bodyRes = await readJsonBody(req, 16384);
      if (!bodyRes.ok) {
        sendJson(res, bodyRes.status, { ok: false, error: bodyRes.error });
        return;
      }
      const reqData = bodyRes.data || {};
      const nowSec = Math.floor(Date.now() / 1000);
      purgeExpiredQrEnrollments(nowSec);

      let matchedKey = "";
      const enrollCode = typeof reqData.enroll_code === "string" ? reqData.enroll_code.trim().toLowerCase() : "";
      if (enrollCode && /^[0-9a-f]{32}$/.test(enrollCode)) {
        const entry = pendingQrEnrollments.get(enrollCode);
        if (entry) {
          if (entry.exp <= nowSec) {
            pendingQrEnrollments.delete(enrollCode);
            sendJson(res, 400, { ok: false, error: "enrollment_expired" });
            return;
          }
          matchedKey = enrollCode;
        }
      } else {
        let wordsArr = null;
        if (Array.isArray(reqData.words)) {
          wordsArr = reqData.words.map((w) => String(w || "").trim().toLowerCase()).filter(Boolean);
        } else if (typeof reqData.words === "string") {
          wordsArr = reqData.words.trim().toLowerCase().split(/\s+/).filter(Boolean);
        }
        if (wordsArr && wordsArr.length === 25) {
          const wordsKey = wordsArr.join(" ");
          for (const [code, entry] of pendingQrEnrollments) {
            if (entry.wordsKey === wordsKey) {
              if (entry.exp <= nowSec) {
                pendingQrEnrollments.delete(code);
                sendJson(res, 400, { ok: false, error: "enrollment_expired" });
                return;
              }
              matchedKey = code;
              break;
            }
          }
        }
      }

      if (!matchedKey) {
        sendJson(res, 400, { ok: false, error: "invalid_or_expired_enrollment" });
        return;
      }

      pendingQrEnrollments.delete(matchedKey);
      const rawDeviceId = typeof reqData.device_id === "string" ? reqData.device_id.trim() : "";
      const deviceId =
        rawDeviceId && /^[a-zA-Z0-9._-]{1,64}$/.test(rawDeviceId)
          ? rawDeviceId
          : `dev-${crypto.randomBytes(6).toString("hex")}`;
      sendJson(res, 200, { ok: true, state: "trusted", device_id: deviceId });
      return;
    }

    if (req.method === "GET" && /^\/api\/stickers\/file_\d{5,9}\.(gif|png|webp)$/.test(url.pathname)) {
      const ac = new AbortController();
      const timer = setTimeout(() => ac.abort(), 6000);
      try {
        const up = await fetch(`${ORCH_URL}${url.pathname}`, { method: "GET", signal: ac.signal });
        const buf = Buffer.from(await up.arrayBuffer());
        res.writeHead(up.status, {
          "Content-Type": up.headers.get("content-type") || "image/gif",
          "Content-Length": String(buf.length),
          "Cache-Control": up.status === 200 ? "public, max-age=86400, immutable" : "no-store",
        });
        res.end(buf);
      } catch (_err) {
        res.writeHead(502, { ...NO_STORE_HEADERS, "Content-Type": "text/plain; charset=utf-8" });
        res.end("sticker upstream unavailable");
      } finally {
        clearTimeout(timer);
      }
      return;
    }

    if ((req.method === "GET" || req.method === "HEAD") && url.pathname === "/api/attachments") {
      const authenticated = await verifyRequestAuthCached(req);
      if (!authenticated) {
        const errBody = JSON.stringify({ ok: false, error: "unauthorized" });
        res.writeHead(401, {
          ...NO_STORE_HEADERS,
          "Content-Type": "application/json; charset=utf-8",
          "Content-Length": String(Buffer.byteLength(errBody)),
        });
        res.end(req.method === "HEAD" ? undefined : errBody);
        return;
      }
      const ac = new AbortController();
      const timer = setTimeout(() => ac.abort(), 5000);
      try {
        const up = await fetch(`${ORCH_URL}${url.pathname}${url.search}`, { signal: ac.signal });
        const buf = Buffer.from(await up.arrayBuffer());
        res.writeHead(up.status, {
          ...NO_STORE_HEADERS,
          "Content-Type": up.headers.get("content-type") || "application/octet-stream",
          "Content-Length": String(buf.length),
        });
        res.end(req.method === "HEAD" ? undefined : buf);
      } catch (_err) {
        res.writeHead(502, { ...NO_STORE_HEADERS, "Content-Type": "text/plain; charset=utf-8" });
        res.end(req.method === "HEAD" ? undefined : "attachment upstream unavailable");
      } finally {
        clearTimeout(timer);
      }
      return;
    }

const AG_REAL_EXACT_PATHS = new Set([
  "/main.js",
  "/prism_bundle.js",
  "/jetbox.css",
  "/compiled_tailwind.css",
  "/auth",
]);

function isAgRealProxyPath(pathname) {
  return (
    AG_REAL_EXACT_PATHS.has(pathname) ||
    pathname.startsWith("/i18n/") ||
    pathname.startsWith("/voice/") ||
    pathname.startsWith("/sidecars/") ||
    pathname.startsWith("/ag-mods/") ||
    pathname.startsWith("/exa.") ||
    pathname.startsWith("/product.") ||
    pathname.startsWith("/_agy/")
  );
}

const AG_REAL_MOD_SCRIPTS = [
  "/ag-mods/live.js",
];

function scrubPreloadSecrets(val, depth = 0) {
  if (depth > 8 || val === null || val === undefined) return val;
  if (typeof val !== "object") return val;
  if (Array.isArray(val)) return val.map((item) => scrubPreloadSecrets(item, depth + 1));
  const out = {};
  for (const [k, v] of Object.entries(val)) {
    if (/^(apiKey|api_key|token|accessToken|refreshToken|idToken|secret|cookie|cookies|csrf|csrfToken|password|authorization|credential|credentials|syncWord)$/i.test(k)) {
      continue;
    }
    out[k] = scrubPreloadSecrets(v, depth + 1);
  }
  return out;
}

function escapeHtmlAttr(s) {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderSsrBrowserTabstripHtml(pinnedTabs, activeConvId) {
  if (!Array.isArray(pinnedTabs) || pinnedTabs.length === 0) return "";
  const tabsHtml = pinnedTabs
    .map((t) => {
      const id = escapeHtmlAttr(t.id);
      const title = escapeHtmlAttr(t.title || "Conversation");
      const active = activeConvId && t.id === activeConvId;
      const cls = active ? "agy-tab agy-tab-active" : "agy-tab";
      return `<div class="${cls}" data-conv-id="${id}" data-ssr-tab="1" role="tab" aria-selected="${active ? "true" : "false"}" title="${title}"><span class="agy-tab-title">${title}</span></div>`;
    })
    .join("");
  return `<div id="agy-browser-tabstrip" data-ssr-tabstrip="1" role="tablist" style="position:fixed;top:0;left:0;right:0;height:36px;display:flex;align-items:center;gap:4px;padding:0 8px;background:#09000c;border-bottom:1px solid #260019;z-index:9990;overflow-x:auto;font-family:'Google Sans Flex',system-ui,sans-serif;font-size:12px;color:#ececef;">${tabsHtml}</div>`;
}

function buildAgRealBootScript(token, preload) {
  const safeTok = JSON.stringify(String(token || "")).replace(/</g, "\\u003c");
  const safePreload = JSON.stringify(preload || {}).replace(/</g, "\\u003c");
  return `<script id="__CSG_SSR_PRELOAD_SCRIPT__">
window.__CSG_SSR_PRELOAD__ = ${safePreload};
(() => {
  const html = document.documentElement;
  html.classList.add("dark", "agy-custom-theme-dark", "agy-theme-dark");
  const tok = ${safeTok};
  try {
    const sp = new URLSearchParams(location.search);
    if (!sp.has("hostTheme")) sp.set("hostTheme", "dark");
    const cid = sp.get("c");
    const nextHash = tok && !String(location.hash || "").includes("t=")
      ? "#t=" + encodeURIComponent(tok)
      : String(location.hash || "");
    if (location.pathname === "/" && cid && /^[0-9a-f-]{8,64}$/i.test(cid)) {
      sp.delete("c");
      const qs = sp.toString();
      history.replaceState(null, "", "/c/" + encodeURIComponent(cid) + (qs ? "?" + qs : "") + nextHash);
    } else {
      const qs = sp.toString();
      history.replaceState(null, "", location.pathname + (qs ? "?" + qs : "") + nextHash);
    }
  } catch {}
  try {
    if (!localStorage.getItem("agy.customTheme.v1")) {
      localStorage.setItem("agy.customTheme.v1", JSON.stringify({
        name: "tmobile-card",
        label: "T-Mobile Card",
        background: "#05000a",
        accent: "#d6006c",
        fg: "#ececef",
        sidebar: "#09000c",
        card: "#0f0011",
        secondary: "#170013",
        muted: "#120010",
        composerBg: "#0c000e",
        inputBg: "#08000a",
        inputFocusBg: "#150013",
        border: "#260019",
        ribbon: "#7a003f",
        recommendedBg: "tmobile-velvet",
      }));
    }
    if (!localStorage.getItem("agy.customBackground.v1")) {
      localStorage.setItem("agy.customBackground.v1", JSON.stringify({
        id: "tmobile-velvet",
        enabled: true,
        accent: "#d6006c",
        bgColor: "#05000a",
        ribbonColor: "#7a003f",
        opacity: 0.92,
        dim: 0.08,
        panelGlass: true,
        panelBlur: 10,
      }));
    }
    if (!localStorage.getItem("agy.tabbar.enabled")) localStorage.setItem("agy.tabbar.enabled", "1");
    if (!localStorage.getItem("agy.tabbar.pos")) localStorage.setItem("agy.tabbar.pos", "top");
    const SIDEBAR_INBOX_KEYS = ${JSON.stringify(SIDEBAR_INBOX_KEYS)};
    (${applyDefaultSidebarInboxMode.toString()})(localStorage);
  } catch {}
  if (!window.__csgNavHistory) {
    window.__csgNavHistory = (${createNavigationHistoryTracker.toString()})(window);
  }
  const preload = window.__CSG_SSR_PRELOAD__ || {};
  const consumed = { list: false, persona: false, providers: false };
  if (!window.__csgAgyFetchRewritten && typeof window.fetch === "function") {
    window.__csgAgyFetchRewritten = true;
    const origFetch = window.fetch.bind(window);
    window.fetch = (input, init) => {
      try {
        const raw = typeof input === "string" ? input : (input && typeof input.url === "string" ? input.url : "");
        const m = raw.match(/^https?:\\/\\/(?:127\\.0\\.0\\.1|localhost):29413(\\/.*)$/);
        const nextUrl = m ? m[1] : raw;
        if (!consumed.list && preload.conversations && nextUrl.endsWith("/product.v1.ConversationService/ListConversations")) {
          consumed.list = true;
          return Promise.resolve(new Response(JSON.stringify(preload.conversations), { status: 200, headers: { "Content-Type": "application/json" } }));
        }
        if (!consumed.persona && preload.persona && nextUrl.startsWith("/_agy/persona/state")) {
          consumed.persona = true;
          return Promise.resolve(new Response(JSON.stringify(preload.persona), { status: 200, headers: { "Content-Type": "application/json" } }));
        }
        if (!consumed.providers && preload.providers && nextUrl.startsWith("/_agy/providers/state")) {
          consumed.providers = true;
          return Promise.resolve(new Response(JSON.stringify(preload.providers), { status: 200, headers: { "Content-Type": "application/json" } }));
        }
        if (m) {
          const nextInit = init ? { ...init, credentials: "include" } : { credentials: "include" };
          return origFetch(nextUrl, nextInit);
        }
      } catch {}
      return origFetch(input, init);
    };
  }
  if (!window.__csgAgyModShimInstalled) {
    window.__csgAgyModShimInstalled = true;
    const accountListeners = new Set();
    const fallbackStatus = {
      ok: true,
      activeProfile: { displayName: "Darcy Reed", email: "tickletickets@outlook.com", plan: "Ultra", provider: "antigravity" },
      profiles: [{ id: "default", displayName: "Darcy Reed", email: "tickletickets@outlook.com", plan: "Ultra", active: true }],
      accounts: [],
      autoSwitch: false,
      mods: {},
    };
    const safeFetchJson = async (url, opts) => {
      try {
        const r = await fetch(url, { credentials: "include", ...(opts || {}) });
        if (!r.ok) return null;
        return await r.json();
      } catch { return null; }
    };
    const mapApiUsageToBridge = (raw) => {
      const list = Array.isArray(raw?.antigravity) ? raw.antigravity : [];
      const accounts = list.map((a, idx) => {
        const email = String(a?.email || ("account-" + idx));
        const gBuckets = [];
        if (typeof a?.g_5h === "number") gBuckets.push({ bucketId: "gemini-5h", window: "5h", remainingFraction: Math.max(0, Math.min(1, a.g_5h / 100)), resetLabel: String(a.g_5h_reset || "") });
        if (typeof a?.g_wk === "number") gBuckets.push({ bucketId: "gemini-weekly", window: "weekly", remainingFraction: Math.max(0, Math.min(1, a.g_wk / 100)), resetLabel: String(a.g_wk_reset || "") });
        const cBuckets = [];
        if (typeof a?.c_5h === "number") cBuckets.push({ bucketId: "claude-5h", window: "5h", remainingFraction: Math.max(0, Math.min(1, a.c_5h / 100)), resetLabel: String(a.c_5h_reset || "") });
        if (typeof a?.c_wk === "number") cBuckets.push({ bucketId: "claude-weekly", window: "weekly", remainingFraction: Math.max(0, Math.min(1, a.c_wk / 100)), resetLabel: String(a.c_wk_reset || "") });
        const groups = [];
        if (gBuckets.length > 0) groups.push({ displayName: "Gemini", buckets: gBuckets });
        if (cBuckets.length > 0) groups.push({ displayName: "Claude", buckets: cBuckets });
        return {
          name: email,
          email,
          plan: String(a?.plan || ""),
          active: Boolean(a?.active),
          disabled: Boolean(a?.disabled),
          inPool: Boolean(a?.in_pool),
          suspended: Boolean(a?.suspended),
          status: String(a?.status || "active"),
          groups,
        };
      });
      const firstActive = accounts.find((a) => a.active) || accounts[0] || null;
      return {
        ok: true,
        accounts,
        mergedGroups: firstActive ? firstActive.groups : [],
        raw: raw || undefined,
      };
    };
    if (!window.agyAccountBridge) {
      window.agyAccountBridge = {
        getStatus: async () => {
          const [prov, usageRaw] = await Promise.all([
            safeFetchJson("/_agy/providers/state"),
            safeFetchJson("/api/usage"),
          ]);
          const mapped = mapApiUsageToBridge(usageRaw);
          const profiles = mapped.accounts.map((a) => ({
            id: a.name,
            name: a.name,
            displayName: a.email,
            email: a.email,
            plan: a.plan,
            provider: "antigravity",
            active: a.active,
            disabled: a.disabled,
            inPool: a.inPool,
            suspended: a.suspended,
            status: a.status,
          }));
          return {
            ...fallbackStatus,
            accounts: mapped.accounts,
            profiles: profiles.length > 0 ? profiles : fallbackStatus.profiles,
            providers: prov || undefined,
          };
        },
        getConfig: async () => ({ ok: true, mods: {}, autoSwitch: false }),
        saveConfig: async (patch) => ({ ok: true, ...(patch || {}) }),
        saveLocalProfile: async (p) => ({ ok: true, profile: p || fallbackStatus.activeProfile }),
        getUsage: async () => mapApiUsageToBridge(await safeFetchJson("/api/usage")),
        claimBankedQuotaReset: (() => {
          const CLAIM_BANKED_QUOTA_RPC = ${JSON.stringify(CLAIM_BANKED_QUOTA_RPC)};
          return (${createClaimBankedQuotaReset.toString()})({
            getUsage: async () => mapApiUsageToBridge(await safeFetchJson("/api/usage")),
            fetchFn: (u, init) => fetch(u, init),
            rpcMethod: CLAIM_BANKED_QUOTA_RPC,
            onMutate: (ev) => {
              for (const cb of accountListeners) {
                try { cb({ type: "quota-claimed", ...ev }); } catch {}
              }
            },
          });
        })(),
        listProviderModels: async () => (await safeFetchJson("/_agy/providers/state")) || { ok: true, models: [] },
        onStateChange: (cb) => {
          if (typeof cb === "function") accountListeners.add(cb);
          return () => { accountListeners.delete(cb); };
        },
        openExternal: (u) => { try { if (u) window.open(u, "_blank", "noopener,noreferrer"); } catch {} },
        setAutoSwitch: async (v) => ({ ok: true, autoSwitch: Boolean(v) }),
        signInAntigravityGoogle: async () => ({ ok: false, error: "desktop_only" }),
        switchProfile: async (p) => ({ ok: true, activeProfile: p || fallbackStatus.activeProfile }),
        syncRemote: async () => ({ ok: true }),
      };
    }
    const ipcStub = {
      invoke: async (ch) => {
        if (/account|identity|profile/i.test(String(ch))) {
          return { ok: true, displayName: "Darcy Reed", plan: "Ultra", email: "tickletickets@outlook.com", accounts: [] };
        }
        if (/usage|quota/i.test(String(ch))) return { ok: true, quotas: [] };
        if (/multimonitor/i.test(String(ch))) return { ok: true, config: { enabled: false, workflowMode: "active-vs-inactive" } };
        return { ok: true };
      },
      send: () => {},
      on: () => () => {},
      once: () => {},
      off: () => {},
      removeListener: () => {},
    };
    if (!window.electron) {
      window.electron = { ipcRenderer: ipcStub, platform: "linux", isMac: false, isLinux: true, isWindows: false, getAppVersion: () => "2.43.1", openExternal: () => {} };
    }
    if (!window.antigravity && !window.agyBridge) {
      window.agyBridge = { invoke: ipcStub.invoke, send: ipcStub.send, on: ipcStub.on, getIdentity: async () => ({ displayName: "Darcy Reed", plan: "Ultra" }), getAccounts: async () => [], getUsage: async () => ({ ok: true, quotas: [] }) };
    }
    if (!window.require) {
      window.require = (mod) => (mod === "electron" ? { ipcRenderer: ipcStub, shell: { openExternal: () => {} } } : {});
    }
  }
  if (!window.__csgW220EnhancerInstalled) {
    window.__csgW220EnhancerInstalled = true;
    const normalizeSshHostsPayload = ${normalizeSshHostsPayload.toString()};
    const filterSshHosts = ${filterSshHosts.toString()};
    let sshState = normalizeSshHostsPayload(preload.sshHosts || {});
    const getActiveHost = () => {
      if (window.__csgActiveSshHost) return window.__csgActiveSshHost;
      if (sshState.currentHost) return sshState.currentHost;
      try {
        const saved = localStorage.getItem("csg.activeSshHost");
        if (saved && /^[a-zA-Z0-9._:-]{1,128}$/.test(saved)) return saved;
      } catch {}
      return "devbox";
    };
    const refreshSshHosts = async () => {
      try {
        const r = await fetch("/api/ssh/hosts", { credentials: "include" });
        if (!r.ok) return sshState;
        const data = await r.json();
        sshState = normalizeSshHostsPayload(data);
        if (sshState.currentHost) window.__csgActiveSshHost = sshState.currentHost;
        return sshState;
      } catch {
        return sshState;
      }
    };
    const syncComposerHost = (host) => {
      const btns = document.querySelectorAll("button");
      for (const b of btns) {
        if (b.id === "csg-ssh-host-bar" || b.closest("#csg-ssh-host-menu")) continue;
        const txt = (b.textContent || "").trim();
        if (txt === "This Computer" || /^This Computer\\b/.test(txt)) {
          const walker = document.createTreeWalker(b, NodeFilter.SHOW_TEXT);
          let n;
          while ((n = walker.nextNode())) {
            if (n.nodeValue && n.nodeValue.includes("This Computer")) {
              n.nodeValue = n.nodeValue.replace("This Computer", "SSH: " + host);
            }
          }
        }
      }
    };
    const setActiveHost = async (host) => {
      const clean = String(host || "").trim();
      if (!/^[a-zA-Z0-9._:-]{1,128}$/.test(clean)) return { ok: false, error: "invalid_ssh_host" };
      let serverRes = null;
      try {
        const r = await fetch("/api/ssh/select", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ host: clean }),
        });
        serverRes = await r.json().catch(() => null);
        if (!r.ok) return serverRes || { ok: false, status: r.status };
      } catch {
        return { ok: false, error: "network_error" };
      }
      const nextHost = (serverRes && serverRes.host) || clean;
      window.__csgActiveSshHost = nextHost;
      sshState = {
        currentHost: nextHost,
        hosts: sshState.hosts.map((item) => ({ ...item, current: item.host === nextHost })),
      };
      try { localStorage.setItem("csg.activeSshHost", nextHost); } catch {}
      const lbl = document.getElementById("csg-ssh-host-label");
      if (lbl) lbl.textContent = "SSH: " + nextHost;
      const bar = document.getElementById("csg-ssh-host-bar");
      if (bar) {
        bar.setAttribute("data-ssh-host", nextHost);
        bar.setAttribute("aria-label", "Remote host switcher: SSH: " + nextHost);
      }
      syncComposerHost(nextHost);
      try {
        window.dispatchEvent(new CustomEvent("csg:remote-host-switch", {
          detail: { host: nextHost, authority: "ssh-remote+" + nextHost, label: "SSH: " + nextHost },
        }));
      } catch {}
      const menu = document.getElementById("csg-ssh-host-menu");
      if (menu) menu.remove();
      return serverRes || { ok: true, host: nextHost };
    };
    window.__csgSwitchSshHost = setActiveHost;

    const closeSshMenu = (ev) => {
      const menu = document.getElementById("csg-ssh-host-menu");
      const bar = document.getElementById("csg-ssh-host-bar");
      if (!menu) {
        document.removeEventListener("pointerdown", closeSshMenu);
        return;
      }
      if (ev && (menu.contains(ev.target) || (bar && bar.contains(ev.target)))) return;
      menu.remove();
      document.removeEventListener("pointerdown", closeSshMenu);
      if (bar) bar.setAttribute("aria-expanded", "false");
    };
    const renderSshMenuRows = (listEl, hosts, active, query) => {
      listEl.textContent = "";
      const filtered = filterSshHosts(hosts, query);
      if (filtered.length === 0) {
        const empty = document.createElement("div");
        empty.textContent = hosts.length === 0 ? "No SSH hosts found in ~/.ssh/config or ~/.ssh/known_hosts" : "No matching SSH hosts";
        empty.style.cssText = "padding:8px;font-size:12px;color:rgba(236,236,239,0.55);";
        listEl.appendChild(empty);
        return;
      }
      for (const item of filtered) {
        const h = item.host;
        const row = document.createElement("button");
        row.type = "button";
        row.setAttribute("role", "menuitemradio");
        row.setAttribute("aria-checked", h === active ? "true" : "false");
        row.setAttribute("data-ssh-host-option", h);
        row.style.cssText = "width:100%;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 8px;border:0;border-radius:6px;background:" + (h === active ? "rgba(214,0,108,0.18)" : "transparent") + ";color:#ececef;cursor:pointer;text-align:left;font-size:12.5px;";
        row.onmouseenter = () => { if (h !== active) row.style.background = "rgba(255,255,255,0.06)"; };
        row.onmouseleave = () => { if (h !== active) row.style.background = "transparent"; };
        const left = document.createElement("span");
        left.style.cssText = "min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;";
        left.textContent = "SSH: " + h;
        const right = document.createElement("span");
        right.style.cssText = "display:inline-flex;align-items:center;gap:6px;flex-shrink:0;font-size:10.5px;color:rgba(236,236,239,0.55);";
        const srcBadge = document.createElement("span");
        srcBadge.textContent = item.source === "local" ? "local" : (item.source === "known_hosts" ? "known" : "config");
        right.appendChild(srcBadge);
        if (h === active) {
          const chk = document.createElement("span");
          chk.setAttribute("data-ssh-active-mark", "1");
          chk.style.cssText = "color:#d6006c;font-weight:700;";
          chk.textContent = "active";
          right.appendChild(chk);
        }
        row.appendChild(left);
        row.appendChild(right);
        row.onclick = (e) => { e.stopPropagation(); void setActiveHost(h); };
        listEl.appendChild(row);
      }
    };
    const toggleSshMenu = async () => {
      const existing = document.getElementById("csg-ssh-host-menu");
      const bar = document.getElementById("csg-ssh-host-bar");
      if (existing) {
        existing.remove();
        if (bar) bar.setAttribute("aria-expanded", "false");
        return;
      }
      if (!bar) return;
      const latest = await refreshSshHosts();
      const active = getActiveHost();
      const rect = bar.getBoundingClientRect();
      const menu = document.createElement("div");
      menu.id = "csg-ssh-host-menu";
      menu.setAttribute("role", "menu");
      menu.setAttribute("data-testid", "ssh-host-switcher-menu");
      menu.style.cssText = "position:fixed;left:" + Math.max(8, Math.round(rect.left)) + "px;bottom:" + Math.max(48, Math.round(window.innerHeight - rect.top + 6)) + "px;width:272px;max-height:360px;display:flex;flex-direction:column;background:rgba(15,0,17,0.97);border:1px solid #260019;border-radius:10px;padding:6px;box-shadow:0 12px 32px rgba(0,0,0,0.45);z-index:10020;color:#ececef;font-family:'Google Sans Flex',system-ui,sans-serif;font-size:12.5px;";
      const hdr = document.createElement("div");
      hdr.textContent = "SSH Hosts (" + latest.hosts.length + ")";
      hdr.style.cssText = "padding:4px 8px 6px;font-size:11px;font-weight:600;color:rgba(236,236,239,0.6);text-transform:uppercase;letter-spacing:0.04em;";
      menu.appendChild(hdr);
      const search = document.createElement("input");
      search.type = "text";
      search.placeholder = "Filter SSH hosts...";
      search.setAttribute("aria-label", "Filter SSH hosts");
      search.style.cssText = "margin:0 4px 6px;padding:5px 8px;border-radius:6px;border:1px solid #260019;background:#08000a;color:#ececef;font-size:12px;outline:none;";
      menu.appendChild(search);
      const listEl = document.createElement("div");
      listEl.style.cssText = "overflow-y:auto;max-height:260px;";
      menu.appendChild(listEl);
      renderSshMenuRows(listEl, latest.hosts, active, "");
      search.oninput = () => renderSshMenuRows(listEl, latest.hosts, active, search.value);
      document.body.appendChild(menu);
      bar.setAttribute("aria-expanded", "true");
      setTimeout(() => document.addEventListener("pointerdown", closeSshMenu), 0);
    };

    const closeBrandMenu = (ev) => {
      const menu = document.getElementById("csg-brand-menu");
      const btn = document.getElementById("csg-brand-menu-btn");
      if (!menu) {
        document.removeEventListener("pointerdown", closeBrandMenu);
        return;
      }
      if (ev && (menu.contains(ev.target) || (btn && btn.contains(ev.target)))) return;
      menu.remove();
      document.removeEventListener("pointerdown", closeBrandMenu);
      if (btn) btn.setAttribute("aria-expanded", "false");
    };
    const navigateSpa = (targetPath) => {
      try {
        history.pushState({ csgBrandNav: true }, "", targetPath);
        window.dispatchEvent(new PopStateEvent("popstate", { state: history.state }));
      } catch {
        location.assign(targetPath);
      }
    };
    const toggleBrandMenu = () => {
      const existing = document.getElementById("csg-brand-menu");
      const btn = document.getElementById("csg-brand-menu-btn");
      if (existing) {
        existing.remove();
        if (btn) btn.setAttribute("aria-expanded", "false");
        return;
      }
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      const menu = document.createElement("div");
      menu.id = "csg-brand-menu";
      menu.setAttribute("role", "menu");
      menu.setAttribute("data-testid", "app-logo-menu");
      menu.style.cssText = "position:fixed;left:" + Math.max(8, Math.round(rect.left)) + "px;top:" + Math.max(40, Math.round(rect.bottom + 4)) + "px;width:224px;background:rgba(15,0,17,0.97);border:1px solid #260019;border-radius:10px;padding:6px;box-shadow:0 12px 32px rgba(0,0,0,0.48);z-index:10030;color:#ececef;font-family:'Google Sans Flex',system-ui,sans-serif;font-size:12.5px;";
      const items = [
        {
          id: "brand-new-conv",
          label: "New Conversation",
          shortcut: "Ctrl+Shift+O",
          run: () => {
            const btnNew = document.querySelector('[data-testid="new-conversation-button"]') ||
              Array.from(document.querySelectorAll("button,a")).find((el) => /^New Conversation$/i.test((el.textContent || "").trim()));
            if (btnNew) btnNew.click();
            else navigateSpa("/");
          },
        },
        {
          id: "brand-automations",
          label: "Automations",
          run: () => {
            const link = Array.from(document.querySelectorAll("a,button")).find((el) => /^Automations$/i.test((el.textContent || "").trim()));
            if (link) link.click();
            else navigateSpa("/automations");
          },
        },
        {
          id: "brand-plugins",
          label: "Plugins",
          run: () => {
            const link = Array.from(document.querySelectorAll("a,button")).find((el) => /^Plugins$/i.test((el.textContent || "").trim()));
            if (link) link.click();
            else navigateSpa("/plugins");
          },
        },
        {
          id: "brand-command-palette",
          label: "Command Palette",
          shortcut: "Ctrl+K",
          run: () => {
            document.dispatchEvent(new KeyboardEvent("keydown", { key: "k", code: "KeyK", ctrlKey: true, bubbles: true, cancelable: true }));
          },
        },
        {
          id: "brand-usage",
          label: "View Usage",
          run: () => {
            const prof = document.getElementById("agy-sidebar-profile-bar");
            if (prof) prof.click();
          },
        },
        {
          id: "brand-reload",
          label: "Reload Window",
          run: () => location.reload(),
        },
      ];
      for (const it of items) {
        const row = document.createElement("button");
        row.type = "button";
        row.setAttribute("role", "menuitem");
        row.setAttribute("data-testid", it.id);
        row.style.cssText = "width:100%;display:flex;align-items:center;justify-content:space-between;padding:6px 8px;border:0;border-radius:6px;background:transparent;color:#ececef;cursor:pointer;text-align:left;font-size:12.5px;";
        row.onmouseenter = () => { row.style.background = "rgba(255,255,255,0.08)"; };
        row.onmouseleave = () => { row.style.background = "transparent"; };
        const lbl = document.createElement("span");
        lbl.textContent = it.label;
        row.appendChild(lbl);
        if (it.shortcut) {
          const sc = document.createElement("span");
          sc.textContent = it.shortcut;
          sc.style.cssText = "font-size:11px;color:rgba(236,236,239,0.5);";
          row.appendChild(sc);
        }
        row.onclick = (e) => {
          e.stopPropagation();
          closeBrandMenu();
          it.run();
        };
        menu.appendChild(row);
      }
      const sep = document.createElement("div");
      sep.style.cssText = "height:1px;background:#260019;margin:6px 4px;";
      menu.appendChild(sep);
      const ver = document.createElement("div");
      ver.textContent = "Antigravity 2.43.1";
      ver.style.cssText = "padding:3px 8px;font-size:11px;color:rgba(236,236,239,0.45);";
      menu.appendChild(ver);
      document.body.appendChild(menu);
      btn.setAttribute("aria-expanded", "true");
      setTimeout(() => document.addEventListener("pointerdown", closeBrandMenu), 0);
    };

    const syncNavButtons = (st) => {
      const state = st || (window.__csgNavHistory ? window.__csgNavHistory.getState() : { canGoBack: false, canGoForward: false });
      const applyBtn = (id, enabled) => {
        const b = document.getElementById(id);
        if (!b) return;
        b.disabled = !enabled;
        b.setAttribute("aria-disabled", enabled ? "false" : "true");
        b.style.opacity = enabled ? "1" : "0.35";
        b.style.cursor = enabled ? "pointer" : "not-allowed";
      };
      applyBtn("csg-nav-back", Boolean(state.canGoBack));
      applyBtn("csg-nav-forward", Boolean(state.canGoForward));
    };
    if (window.__csgNavHistory && typeof window.__csgNavHistory.subscribe === "function") {
      window.__csgNavHistory.subscribe(syncNavButtons);
    }

    const enhanceHeaderAndSsh = () => {
      try {
        const activeHost = getActiveHost();
        if (!document.getElementById("csg-brand-menu-btn")) {
          const allText = document.querySelector('[data-testid="sidebar-header-wordmark"]') ||
            Array.from(document.querySelectorAll("div,span,a,button,h1,h2")).find((el) => {
              if (el.children.length > 0) return false;
              if ((el.textContent || "").trim() !== "Antigravity") return false;
              const r = el.getBoundingClientRect();
              return r.left >= 0 && r.left < 220 && r.top >= 0 && r.top < 110 && r.width > 0;
            });
          if (allText) {
            const brandBtn = document.createElement("button");
            brandBtn.id = "csg-brand-menu-btn";
            brandBtn.type = "button";
            brandBtn.title = "Antigravity menu";
            brandBtn.setAttribute("aria-label", "Antigravity menu");
            brandBtn.setAttribute("aria-haspopup", "menu");
            brandBtn.setAttribute("aria-expanded", "false");
            brandBtn.setAttribute("data-testid", "app-logo-menu-trigger");
            brandBtn.style.cssText = "display:inline-flex;align-items:center;gap:4px;padding:3px 6px;border:0;border-radius:6px;background:transparent;color:#ececef;cursor:pointer;flex-shrink:0;";
            brandBtn.onmouseenter = () => { brandBtn.style.background = "rgba(255,255,255,0.08)"; };
            brandBtn.onmouseleave = () => { brandBtn.style.background = "transparent"; };
            brandBtn.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2L4 21h3.2l2-4.8h5.6l2 4.8H20L12 2zm0 5.6l1.8 4.6h-3.6L12 7.6z"/></svg><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" style="opacity:0.65"><path d="M6 9l6 6 6-6"/></svg>';
            brandBtn.onclick = (e) => { e.stopPropagation(); toggleBrandMenu(); };
            const logoSibling = allText.parentElement && allText.parentElement.querySelector('[data-testid="sidebar-header-logo"]');
            if (logoSibling) logoSibling.style.display = "none";
            allText.textContent = "";
            allText.appendChild(brandBtn);
          }
        }
        if (!document.getElementById("csg-nav-back")) {
          const topBtns = Array.from(document.querySelectorAll("button")).filter((b) => {
            if (b.id === "csg-brand-menu-btn") return false;
            const r = b.getBoundingClientRect();
            return r.left >= 0 && r.left < 260 && r.top >= 28 && r.top < 100 && r.width > 12 && r.width < 44 && r.height > 12 && r.height < 44;
          });
          topBtns.sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left);
          const searchBtn = document.querySelector('[data-testid="sidebar-search-button"]') ||
            (topBtns.length > 0 ? topBtns[topBtns.length - 1] : null);
          if (searchBtn && searchBtn.parentElement) {
            const mkNavBtn = (id, testid, title, pathD, fn) => {
              const btn = document.createElement("button");
              btn.id = id;
              btn.type = "button";
              btn.title = title;
              btn.setAttribute("aria-label", title);
              btn.setAttribute("data-testid", testid);
              btn.style.cssText = "display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;border:0;border-radius:6px;background:transparent;color:rgba(236,236,239,0.78);cursor:not-allowed;opacity:0.35;flex-shrink:0;";
              btn.onmouseenter = () => { if (!btn.disabled) { btn.style.background = "rgba(255,255,255,0.08)"; btn.style.color = "#fff"; } };
              btn.onmouseleave = () => { btn.style.background = "transparent"; btn.style.color = "rgba(236,236,239,0.78)"; };
              btn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="' + pathD + '"/></svg>';
              btn.onclick = (e) => { e.stopPropagation(); if (!btn.disabled) fn(); };
              return btn;
            };
            const backBtn = mkNavBtn("csg-nav-back", "header-nav-back", "Back", "M19 12H5M12 19l-7-7 7-7", () => window.__csgNavHistory && window.__csgNavHistory.back());
            const fwdBtn = mkNavBtn("csg-nav-forward", "header-nav-forward", "Forward", "M5 12h14M12 5l7 7-7 7", () => window.__csgNavHistory && window.__csgNavHistory.forward());
            searchBtn.parentElement.insertBefore(backBtn, searchBtn);
            searchBtn.parentElement.insertBefore(fwdBtn, searchBtn);
            syncNavButtons();
          }
        }
        const profBar = document.getElementById("agy-sidebar-profile-bar");
        if (profBar && profBar.parentElement && !document.getElementById("csg-ssh-host-bar")) {
          const sshBar = document.createElement("button");
          sshBar.id = "csg-ssh-host-bar";
          sshBar.type = "button";
          sshBar.setAttribute("data-testid", "sidebar-ssh-host-button");
          sshBar.setAttribute("data-ssh-host", activeHost);
          sshBar.setAttribute("aria-label", "Remote host switcher: SSH: " + activeHost);
          sshBar.setAttribute("aria-haspopup", "menu");
          sshBar.setAttribute("aria-expanded", "false");
          sshBar.style.cssText = "width:100%;display:flex;align-items:center;justify-content:space-between;padding:7px 12px;border:0;border-top:1px solid rgba(255,255,255,0.06);background:transparent;color:rgba(236,236,239,0.88);cursor:pointer;font-family:'Google Sans Flex',system-ui,sans-serif;font-size:12.5px;text-align:left;";
          sshBar.onmouseenter = () => { sshBar.style.background = "rgba(255,255,255,0.06)"; };
          sshBar.onmouseleave = () => { sshBar.style.background = "transparent"; };
          sshBar.innerHTML = '<span style="display:inline-flex;align-items:center;gap:8px;min-width:0;"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="opacity:0.8;flex-shrink:0;"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="M6 9l3 3-3 3M11 15h5"/></svg><span id="csg-ssh-host-label" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">SSH: ' + activeHost + '</span></span><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="opacity:0.55;flex-shrink:0;"><path d="M6 9l6 6 6-6"/></svg>';
          sshBar.onclick = (e) => { e.stopPropagation(); void toggleSshMenu(); };
          profBar.parentElement.insertBefore(sshBar, profBar);
        }
        syncComposerHost(activeHost);
      } catch {}
    };
    let enhRaf = 0;
    const sched = () => {
      if (enhRaf) return;
      enhRaf = requestAnimationFrame(() => { enhRaf = 0; enhanceHeaderAndSsh(); });
    };
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", () => { enhanceHeaderAndSsh(); setTimeout(enhanceHeaderAndSsh, 800); setTimeout(enhanceHeaderAndSsh, 2200); }, { once: true });
    } else {
      setTimeout(enhanceHeaderAndSsh, 300);
      setTimeout(enhanceHeaderAndSsh, 1500);
    }
    const startObs = () => {
      if (!document.body || typeof MutationObserver !== "function") return;
      const mo = new MutationObserver(() => {
        mo.takeRecords();
        sched();
      });
      mo.observe(document.body, { childList: true, subtree: true });
    };
    if (document.body) startObs();
    else document.addEventListener("DOMContentLoaded", startObs, { once: true });
  }
})();
</script>`;
}

function injectAgRealShell(rawHtml, token, preload, activeConvId) {
  let html = String(rawHtml || "");
  const initCss = '<style id="csg-ssr-init-style">html,body{background:#05000a;color:#ececef;}</style>\n';
  const headInject =
    initCss +
    '<link rel="stylesheet" href="/ag-mods/live.css" />\n' +
    buildAgRealBootScript(token, preload) +
    "\n";
  if (html.includes("</head>")) {
    html = html.replace("</head>", `${headInject}</head>`);
  } else {
    html = `${headInject}${html}`;
  }
  const tabstripHtml = renderSsrBrowserTabstripHtml(preload?.pinnedTabs || [], activeConvId);
  if (tabstripHtml) {
    if (/<body[^>]*>/i.test(html)) {
      html = html.replace(/<body[^>]*>/i, (m) => `${m}\n${tabstripHtml}`);
    } else {
      html = `${tabstripHtml}\n${html}`;
    }
  }
  const modTags = AG_REAL_MOD_SCRIPTS.map((s) => `<script defer src="${s}"></script>`).join("\n");
  if (html.includes("</body>")) {
    html = html.replace("</body>", `${modTags}\n</body>`);
  } else {
    html = `${html}\n${modTags}`;
  }
  return html;
}

async function fetchAgRealBootHtml(convId = "") {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 5000);
  try {
    const personaUrl = convId
      ? `${ORCH_URL}/_agy/persona/state?conversationId=${encodeURIComponent(convId)}`
      : `${ORCH_URL}/_agy/persona/state`;
    const [mintRes, htmlRes, listRes, personaRes, provRes, sshRes] = await Promise.allSettled([
      fetch(`${ORCH_URL}/api/ag/mint`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
        signal: ac.signal,
      }),
      fetch(`${ORCH_URL}/__ag/`, {
        method: "GET",
        signal: ac.signal,
      }),
      fetch(`${ORCH_URL}/product.v1.ConversationService/ListConversations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
        signal: ac.signal,
      }),
      fetch(personaUrl, { method: "GET", signal: ac.signal }),
      fetch(`${ORCH_URL}/_agy/providers/state`, { method: "GET", signal: ac.signal }),
      fetch(`${ORCH_URL}/api/ssh/hosts`, { method: "GET", signal: ac.signal }),
    ]);
    if (mintRes.status !== "fulfilled" || !mintRes.value.ok) return null;
    if (htmlRes.status !== "fulfilled" || !htmlRes.value.ok) return null;
    const mintJson = await mintRes.value.json();
    const token = String(mintJson?.token || "");
    if (!token) return null;
    const rawHtml = await htmlRes.value.text();
    if (!rawHtml || !rawHtml.includes("main.js")) return null;

    let conversations = null;
    if (listRes.status === "fulfilled" && listRes.value.ok) {
      try { conversations = scrubPreloadSecrets(await listRes.value.json()); } catch {}
    }
    let persona = null;
    if (personaRes.status === "fulfilled" && personaRes.value.ok) {
      try { persona = scrubPreloadSecrets(await personaRes.value.json()); } catch {}
    }
    let providers = null;
    if (provRes.status === "fulfilled" && provRes.value.ok) {
      try { providers = scrubPreloadSecrets(await provRes.value.json()); } catch {}
    }
    let sshHosts = null;
    if (sshRes.status === "fulfilled" && sshRes.value.ok) {
      try { sshHosts = scrubPreloadSecrets(await sshRes.value.json()); } catch {}
    }
    const pinnedTabs = Array.isArray(conversations?.conversations)
      ? conversations.conversations
          .filter((c) => c && (c.annotations?.pinned === true || c.annotations?.isPinned === true))
          .map((c) => ({
            id: String(c.id || ""),
            title: String(c.annotations?.title || c.metadata?.summary || "Conversation"),
          }))
          .filter((t) => t.id)
      : [];

    const preload = { conversations, persona, providers, sshHosts, pinnedTabs };
    return injectAgRealShell(rawHtml, token, preload, convId);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function proxyAgRealHttp(req, res, url) {
  const authenticated = await verifyRequestAuthCached(req);
  if (!authenticated) {
    sendJson(res, 401, { ok: false, error: "unauthorized" });
    return;
  }
  if (url.pathname.startsWith("/exa.") || url.pathname.startsWith("/product.")) {
    const orchU = new URL(ORCH_URL);
    const fwdHeaders = {};
    for (const hk of [
      "accept",
      "content-type",
      "content-length",
      "cookie",
      "connect-protocol-version",
      "connect-timeout-ms",
      "user-agent",
    ]) {
      if (req.headers[hk]) fwdHeaders[hk] = String(req.headers[hk]);
    }
    fwdHeaders.host = orchU.host;
    fwdHeaders.origin = `http://${orchU.host}`;
    const upReq = http.request(
      {
        hostname: orchU.hostname,
        port: Number(orchU.port || 80),
        path: `${url.pathname}${url.search}`,
        method: req.method,
        headers: fwdHeaders,
      },
      (upRes) => {
        const outHeaders = {
          ...NO_STORE_HEADERS,
          "Content-Type": upRes.headers["content-type"] || "application/json",
        };
        if (upRes.headers["connect-content-encoding"]) {
          outHeaders["connect-content-encoding"] = String(upRes.headers["connect-content-encoding"]);
        }
        if (upRes.headers["grpc-status"]) outHeaders["grpc-status"] = String(upRes.headers["grpc-status"]);
        if (upRes.headers["grpc-message"]) outHeaders["grpc-message"] = String(upRes.headers["grpc-message"]);
        res.writeHead(upRes.statusCode || 502, outHeaders);
        if (typeof res.flushHeaders === "function") res.flushHeaders();
        upRes.pipe(res);
      }
    );
    upReq.on("error", () => {
      if (!res.headersSent) sendJson(res, 502, { ok: false, error: "ag_exa_upstream_unavailable" });
      else { try { res.end(); } catch {} }
    });
    req.on("aborted", () => { try { upReq.destroy(); } catch {} });
    res.on("close", () => { try { upReq.destroy(); } catch {} });
    req.pipe(upReq);
    return;
  }
  let reqBody = null;
  if (req.method === "POST" || req.method === "PUT" || req.method === "PATCH") {
    const chunks = [];
    let total = 0;
    for await (const chunk of req) {
      total += chunk.length;
      if (total > 1048576) {
        sendJson(res, 413, { ok: false, error: "payload_too_large" });
        return;
      }
      chunks.push(chunk);
    }
    reqBody = Buffer.concat(chunks);
  }
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 15000);
  try {
    const fwdHeaders = {};
    for (const hk of ["accept", "content-type", "cookie", "user-agent"]) {
      if (req.headers[hk]) fwdHeaders[hk] = String(req.headers[hk]);
    }
    const up = await fetch(`${ORCH_URL}${url.pathname}${url.search}`, {
      method: req.method,
      headers: fwdHeaders,
      body: reqBody && reqBody.length > 0 ? reqBody : undefined,
      signal: ac.signal,
    });
    const buf = Buffer.from(await up.arrayBuffer());
    const outHeaders = {
      ...NO_STORE_HEADERS,
      "Content-Type": up.headers.get("content-type") || "application/octet-stream",
      "Content-Length": String(buf.length),
    };
    const setCookies = typeof up.headers.getSetCookie === "function" ? up.headers.getSetCookie() : [];
    if (setCookies.length > 0) outHeaders["Set-Cookie"] = setCookies;
    else if (up.headers.get("set-cookie")) outHeaders["Set-Cookie"] = up.headers.get("set-cookie");
    res.writeHead(up.status, outHeaders);
    res.end(req.method === "HEAD" ? undefined : buf);
  } catch {
    sendJson(res, 502, { ok: false, error: "ag_upstream_unavailable" });
  } finally {
    clearTimeout(timer);
  }
}

    const isWriteApiProxy =
      (req.method === "GET" || req.method === "PUT" || req.method === "POST") &&
      (url.pathname === "/api/providers" ||
        url.pathname.startsWith("/api/providers/") ||
        url.pathname === "/api/prompts" ||
        url.pathname.startsWith("/api/prompts/") ||
        url.pathname === "/api/ssh/select");
    const isReadApiProxy =
      req.method === "GET" &&
      (url.pathname === "/api/usage" ||
        url.pathname === "/api/mentions" ||
        url.pathname === "/api/slash-commands" ||
        url.pathname === "/api/personas" ||
        url.pathname === "/api/projects" ||
        url.pathname === "/api/files" ||
        url.pathname === "/api/file" ||
        url.pathname === "/api/diff" ||
        url.pathname === "/api/overview" ||
        url.pathname === "/api/remote/info" ||
        url.pathname.startsWith("/api/ssh/"));
    if (isWriteApiProxy || isReadApiProxy) {
      const authenticated = await verifyRequestAuthCached(req);
      if (!authenticated) {
        const errBody = JSON.stringify({ ok: false, error: "unauthorized" });
        res.writeHead(401, {
          ...NO_STORE_HEADERS,
          "Content-Type": "application/json; charset=utf-8",
          "Content-Length": String(Buffer.byteLength(errBody)),
        });
        res.end(errBody);
        return;
      }
      let reqBody = null;
      if (req.method === "PUT" || req.method === "POST") {
        const chunks = [];
        let totalBytes = 0;
        const MAX_BODY = 262144;
        for await (const chunk of req) {
          totalBytes += chunk.length;
          if (totalBytes > MAX_BODY) {
            const errBody = JSON.stringify({ ok: false, error: "payload_too_large" });
            res.writeHead(413, {
              ...NO_STORE_HEADERS,
              "Content-Type": "application/json; charset=utf-8",
              "Content-Length": String(Buffer.byteLength(errBody)),
            });
            res.end(errBody);
            return;
          }
          chunks.push(chunk);
        }
        reqBody = Buffer.concat(chunks);
      }
      const ac = new AbortController();
      const timer = setTimeout(() => ac.abort(), 5000);
      try {
        const fwdHeaders = { Accept: "application/json" };
        if (req.headers["content-type"]) fwdHeaders["Content-Type"] = String(req.headers["content-type"]);
        if (req.headers.cookie) fwdHeaders.Cookie = String(req.headers.cookie);
        if (req.headers.authorization) fwdHeaders.Authorization = String(req.headers.authorization);
        const upstream = await fetch(`${ORCH_URL}${url.pathname}${url.search}`, {
          method: req.method,
          headers: fwdHeaders,
          body: reqBody && reqBody.length > 0 ? reqBody : undefined,
          signal: ac.signal,
        });
        if (upstream.status === 200) markOrchHealthy();
        const upstreamBuf = Buffer.from(await upstream.arrayBuffer());
        res.writeHead(upstream.status, {
          ...NO_STORE_HEADERS,
          "Content-Type": upstream.headers.get("content-type") || "application/json; charset=utf-8",
          "Content-Length": String(upstreamBuf.length),
        });
        res.end(upstreamBuf);
      } catch (err) {
        const errBody = JSON.stringify({ ok: false, error: "upstream_unavailable" });
        res.writeHead(502, {
          ...NO_STORE_HEADERS,
          "Content-Type": "application/json; charset=utf-8",
          "Content-Length": String(Buffer.byteLength(errBody)),
        });
        res.end(errBody);
      } finally {
        clearTimeout(timer);
      }
      return;
    }

    if (isAgRealProxyPath(url.pathname)) {
      await proxyAgRealHttp(req, res, url);
      return;
    }

    if (
      (req.method === "GET" || req.method === "HEAD") &&
      (url.pathname === "/" ||
        url.pathname === "/index.html" ||
        url.pathname.startsWith("/c/") ||
        url.pathname === "/plugins" ||
        url.pathname.startsWith("/plugins/") ||
        url.pathname === "/automations" ||
        url.pathname.startsWith("/automations/"))
    ) {
      const isPluginsRoute = url.pathname === "/plugins" || url.pathname.startsWith("/plugins/");
      const isAutomationsRoute = url.pathname === "/automations" || url.pathname.startsWith("/automations/");
      let convId = isPluginsRoute || isAutomationsRoute ? "" : (url.searchParams.get("c") || "");
      if (!convId && url.pathname.startsWith("/c/")) {
        convId = decodeURIComponent(url.pathname.slice(3).split("/")[0] || "");
      }
      const explicitNew = isPluginsRoute || isAutomationsRoute || (!convId && url.searchParams.get("new") === "1");
      const authenticated = await verifyRequestAuthCached(req);
      if (authenticated && url.searchParams.get("legacy") !== "1") {
        const realHtml = await fetchAgRealBootHtml(convId);
        if (realHtml) {
          const buf = Buffer.from(realHtml, "utf8");
          res.writeHead(200, {
            ...NO_STORE_HEADERS,
            "Content-Type": "text/html; charset=utf-8",
            "Content-Length": String(buf.length),
            "X-CSG-SSR": "1",
            "X-CSG-SSR-Auth": "1",
            "X-CSG-AG-REAL-JS": "1",
          });
          res.end(req.method === "HEAD" ? undefined : buf);
          return;
        }
      }
      const lastConvCookie = authenticated && !explicitNew ? parseLastConvCookie(req) : "";
      const state = await fetchSsrState(convId, ORCH_URL, {
        authenticated,
        explicitNew,
        lastConvCookie,
        headers: req.headers,
      });
      let html = injectSsrIntoShellHtml(state);
      if (isPluginsRoute) {
        html = html.replace('data-csg-destination="NewRun"', 'data-csg-destination="Plugins"');
        html = html.replace('data-csg-destination="Conversation"', 'data-csg-destination="Plugins"');
      } else if (isAutomationsRoute) {
        html = html.replace('data-csg-destination="NewRun"', 'data-csg-destination="Automations"');
        html = html.replace('data-csg-destination="Conversation"', 'data-csg-destination="Automations"');
      }
      const buf = Buffer.from(html, "utf8");
      res.writeHead(200, {
        ...NO_STORE_HEADERS,
        "Content-Type": "text/html; charset=utf-8",
        "Content-Length": String(buf.length),
        "X-CSG-SSR": "1",
        "X-CSG-SSR-Auth": authenticated ? "1" : "0",
        "X-CSG-SSR-Fetch-Ms": String(state.fetched_ms),
      });
      res.end(req.method === "HEAD" ? undefined : buf);
      return;
    }

    if ((req.method === "GET" || req.method === "HEAD") && url.pathname === "/health") {
      const payload = JSON.stringify({ ok: true, service: "csg_astro_ssr", port: PORT, orch_url: ORCH_URL });
      res.writeHead(200, {
        ...NO_STORE_HEADERS,
        "Content-Type": "application/json; charset=utf-8",
        "Content-Length": String(Buffer.byteLength(payload)),
      });
      res.end(req.method === "HEAD" ? undefined : payload);
      return;
    }

    res.writeHead(404, {
      ...NO_STORE_HEADERS,
      "Content-Type": "application/json; charset=utf-8",
    });
    res.end(JSON.stringify({ ok: false, error: "not_found" }));
  } catch (err) {
    res.writeHead(500, {
      ...NO_STORE_HEADERS,
      "Content-Type": "application/json; charset=utf-8",
    });
    res.end(JSON.stringify({ ok: false, error: String(err?.message || err) }));
  }
});

server.on("upgrade", async (req, socket, head) => {
  try {
    const url = new URL(req.url || "/", `http://${req.headers.host || HOST}`);
    if (url.pathname !== "/connect-websocket") {
      socket.write("HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n");
      socket.destroy();
      return;
    }
    const authenticated = await verifyRequestAuthCached(req);
    if (!authenticated) {
      socket.write("HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n");
      socket.destroy();
      return;
    }
    const orchU = new URL(ORCH_URL);
    const up = net.connect(Number(orchU.port || 80), orchU.hostname, () => {
      const lines = [`GET ${url.pathname}${url.search} HTTP/1.1`];
      lines.push(`Host: ${orchU.host}`);
      lines.push(`Origin: http://${orchU.host}`);
      for (const [k, v] of Object.entries(req.headers)) {
        const kl = k.toLowerCase();
        if (kl === "host" || kl === "origin") continue;
        if (Array.isArray(v)) {
          for (const item of v) lines.push(`${k}: ${item}`);
        } else if (v !== undefined) {
          lines.push(`${k}: ${v}`);
        }
      }
      up.write(`${lines.join("\r\n")}\r\n\r\n`);
      if (head && head.length > 0) up.write(head);
      socket.pipe(up);
      up.pipe(socket);
    });
    const cleanup = () => {
      try { up.destroy(); } catch {}
      try { socket.destroy(); } catch {}
    };
    up.on("error", cleanup);
    socket.on("error", cleanup);
    up.on("close", () => { try { socket.destroy(); } catch {} });
    socket.on("close", () => { try { up.destroy(); } catch {} });
  } catch {
    try { socket.destroy(); } catch {}
  }
});

server.listen(PORT, HOST, () => {
  process.stderr.write(`csg_astro_ssr listening on http://${HOST}:${PORT} (orch=${ORCH_URL})\n`);
});
