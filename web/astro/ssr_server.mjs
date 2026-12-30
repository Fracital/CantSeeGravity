import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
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
  normalizeCosConfigRoots,
  normalizeSshHostsPayload,
  resolveBucketResetIso,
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

/* Use node:http with immediate body draining and no socket pooling to avoid
   undici 7.30.2 (Node 24.22.3) Parser.finish assert(!this.paused) crashes when
   Connection: close responses hit backpressure before body consumption. */
function orchHttpRequest(urlStr, opts = {}) {
  return new Promise((resolve, reject) => {
    let settled = false;
    let onAbort = null;
    const done = (fn, val) => {
      if (settled) return;
      settled = true;
      if (opts.signal && onAbort) {
        opts.signal.removeEventListener("abort", onAbort);
      }
      fn(val);
    };
    const u = new URL(urlStr);
    const headers = { ...(opts.headers || {}) };
    const bodyBuf =
      opts.body === undefined || opts.body === null
        ? null
        : Buffer.isBuffer(opts.body)
          ? opts.body
          : Buffer.from(String(opts.body), "utf8");
    if (bodyBuf !== null && headers["Content-Length"] === undefined && headers["content-length"] === undefined) {
      headers["Content-Length"] = String(bodyBuf.length);
    }
    const req = http.request(
      {
        hostname: u.hostname,
        port: Number(u.port || 80),
        path: `${u.pathname}${u.search}`,
        method: opts.method || "GET",
        headers,
        agent: false,
      },
      (res) => {
        const chunks = [];
        res.on("data", (chunk) => chunks.push(chunk));
        res.on("end", () => {
          const buf = Buffer.concat(chunks);
          const status = res.statusCode || 0;
          done(resolve, {
            status,
            ok: status >= 200 && status < 300,
            headers: res.headers,
            buf,
            text: () => buf.toString("utf8"),
            json: () => JSON.parse(buf.toString("utf8")),
          });
        });
        res.on("error", (err) => done(reject, err));
      }
    );
    onAbort = () => {
      try { req.destroy(); } catch {}
      done(reject, new Error("aborted"));
    };
    if (opts.signal) {
      if (opts.signal.aborted) {
        onAbort();
        return;
      }
      opts.signal.addEventListener("abort", onAbort, { once: true });
    }
    req.on("error", (err) => done(reject, err));
    if (bodyBuf !== null && bodyBuf.length > 0) {
      req.write(bodyBuf);
    }
    req.end();
  });
}

function triggerBgOrchHealthProbe() {
  if (orchBgProbeInFlight) return;
  orchBgProbeInFlight = true;
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 2500);
  orchHttpRequest(`${ORCH_URL}/health`, { method: "GET", signal: ac.signal })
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
    return isLoopbackHost(reqHost);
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

function constTimeEqStr(a, b) {
  const ha = crypto.createHash("sha256").update(String(a || "")).digest();
  const hb = crypto.createHash("sha256").update(String(b || "")).digest();
  return crypto.timingSafeEqual(ha, hb);
}

const qrRedeemRateMap = new Map();
const QR_REDEEM_MAX_FAILS = 5;
const QR_REDEEM_LOCKOUT_MS = 60000;

function checkQrRedeemRateLimit(req) {
  const ip = String(req.socket?.remoteAddress || "unknown");
  const now = Date.now();
  const entry = qrRedeemRateMap.get(ip);
  if (entry && entry.lockedUntil > now) {
    return { allowed: false, retryAfter: Math.ceil((entry.lockedUntil - now) / 1000) };
  }
  if (entry && entry.lockedUntil && entry.lockedUntil <= now) {
    qrRedeemRateMap.delete(ip);
  }
  return { allowed: true, ip };
}

function recordQrRedeemFailure(ip) {
  const now = Date.now();
  if (qrRedeemRateMap.size >= 1024) {
    for (const [k, v] of qrRedeemRateMap) {
      if (v.lockedUntil <= now && now - v.lastFail > QR_REDEEM_LOCKOUT_MS) qrRedeemRateMap.delete(k);
    }
  }
  const entry = qrRedeemRateMap.get(ip) || { fails: 0, lockedUntil: 0, lastFail: now };
  entry.fails += 1;
  entry.lastFail = now;
  if (entry.fails >= QR_REDEEM_MAX_FAILS) {
    entry.lockedUntil = now + QR_REDEEM_LOCKOUT_MS;
    entry.fails = 0;
  }
  qrRedeemRateMap.set(ip, entry);
}

function hasValidBootstrapProof(req) {
  const expected = String(process.env.CSG_SSR_SESSION_SECRET || process.env.CSG_SESSION_BOOTSTRAP_TOKEN || "").trim();
  if (!expected) return false;
  const auth = String(req.headers.authorization || "").trim();
  const m = auth.match(/^Bearer\s+(.+)$/i);
  const presented = m ? m[1].trim() : String(req.headers["x-csg-bootstrap-token"] || "").trim();
  if (!presented) return false;
  return constTimeEqStr(presented, expected);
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
      const hasAuthProof = hasValidBootstrapProof(req) || (await verifyRequestAuthCached(req));
      if (!hasAuthProof) {
        sendJson(res, 401, { ok: false, error: "unauthorized" });
        return;
      }
      const nowMs = Date.now();
      let orchOk = nowMs < orchHealthyUntilMs;
      const probePaths = ["/api/remote/info", "/health", "/api/remote/info"];
      for (let attempt = 0; attempt < 3 && !orchOk; attempt++) {
        const ac = new AbortController();
        const timer = setTimeout(() => ac.abort(), 2500);
        try {
          const r = await orchHttpRequest(`${ORCH_URL}${probePaths[attempt]}`, { method: "GET", signal: ac.signal });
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
      const isPlainLoopback = isLoopbackHost(reqHost) && !req.socket?.encrypted;
      const cookieName = isPlainLoopback ? "csg_session" : "__Host-csg_session";
      const cookieAttrs = [
        `${cookieName}=${cookieVal}`,
        "Path=/",
        "HttpOnly",
        ...(isPlainLoopback ? [] : ["Secure"]),
        "SameSite=Strict",
        "Max-Age=86400",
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
        const upstream = await orchHttpRequest(`${ORCH_URL}/api/conversations${url.search || ""}`, {
          method: "GET",
          signal: ac.signal,
        });
        if (upstream.status === 200) markOrchHealthy();
        const bodyBuf = upstream.buf;
        res.writeHead(upstream.status, {
          ...NO_STORE_HEADERS,
          "Content-Type": upstream.headers["content-type"] || "application/json; charset=utf-8",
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
        const upstream = await orchHttpRequest(`${ORCH_URL}/api/terminal/exec`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(bodyRes.data || {}),
          signal: ac.signal,
        });
        if (upstream.status === 200) markOrchHealthy();
        const bodyBuf = upstream.buf;
        res.writeHead(upstream.status, {
          ...NO_STORE_HEADERS,
          "Content-Type": upstream.headers["content-type"] || "application/json; charset=utf-8",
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
      const rl = checkQrRedeemRateLimit(req);
      if (!rl.allowed) {
        res.writeHead(429, {
          ...NO_STORE_HEADERS,
          "Content-Type": "application/json; charset=utf-8",
          "Retry-After": String(rl.retryAfter),
        });
        res.end(JSON.stringify({ ok: false, error: "rate_limited" }));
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
        for (const [code, entry] of pendingQrEnrollments) {
          if (constTimeEqStr(code, enrollCode)) {
            if (entry.exp <= nowSec) {
              pendingQrEnrollments.delete(code);
              sendJson(res, 400, { ok: false, error: "enrollment_expired" });
              return;
            }
            matchedKey = code;
          }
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
            if (constTimeEqStr(entry.wordsKey, wordsKey)) {
              if (entry.exp <= nowSec) {
                pendingQrEnrollments.delete(code);
                sendJson(res, 400, { ok: false, error: "enrollment_expired" });
                return;
              }
              matchedKey = code;
            }
          }
        }
      }

      if (!matchedKey) {
        recordQrRedeemFailure(rl.ip);
        sendJson(res, 400, { ok: false, error: "invalid_or_expired_enrollment" });
        return;
      }
      qrRedeemRateMap.delete(rl.ip);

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
        const up = await orchHttpRequest(`${ORCH_URL}${url.pathname}`, { method: "GET", signal: ac.signal });
        const buf = up.buf;
        res.writeHead(up.status, {
          "Content-Type": up.headers["content-type"] || "image/gif",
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
        const up = await orchHttpRequest(`${ORCH_URL}${url.pathname}${url.search}`, { signal: ac.signal });
        const buf = up.buf;
        res.writeHead(up.status, {
          ...NO_STORE_HEADERS,
          "Content-Type": up.headers["content-type"] || "application/octet-stream",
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
    if (/^(apiKey|api_key|token|enrolledToken|bearerToken|accessToken|access_token|refreshToken|refresh_token|idToken|id_token|secret|privateKey|private_key|passphrase|phrase|wordsKey|chain_seed|chainSeed|enroll_code|enrollCode|cookie|cookies|csrf|csrfToken|password|authorization|credential|credentials|syncWord)$/i.test(k)) {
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
  const tabsHtml = Array.isArray(pinnedTabs)
    ? pinnedTabs
        .map((t) => {
          const id = escapeHtmlAttr(t.id);
          const title = escapeHtmlAttr(t.title || "Conversation");
          const active = activeConvId && t.id === activeConvId;
          const cls = active ? "agy-tab agy-tab-active" : "agy-tab";
          return `<div class="${cls}" data-conv-id="${id}" data-ssr-tab="1" role="tab" aria-selected="${active ? "true" : "false"}" title="${title}"><span class="agy-tab-title">${title}</span></div>`;
        })
        .join("")
    : "";
  const downloadsBtnHtml =
    '<button id="tabstrip-downloads-btn" type="button" data-testid="tabstrip-downloads-button" aria-label="Install Darkmatter" aria-haspopup="dialog" aria-expanded="false" title="Install Darkmatter" style="margin-left:auto;display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;border:0;border-radius:6px;background:transparent;color:rgba(236,236,239,0.78);cursor:pointer;flex-shrink:0;">' +
    '<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor"><path d="M480-320 280-520l56-58 104 104v-326h80v326l104-104 56 58-200 200ZM240-160q-33 0-56.5-23.5T160-240v-120h80v120h480v-120h80v120q0 33-23.5 56.5T720-160H240Z"/></svg>' +
    "</button>";
  return `<div id="agy-browser-tabstrip" data-ssr-tabstrip="1" role="tablist" style="position:fixed;top:0;left:0;right:0;height:36px;display:flex;align-items:center;gap:4px;padding:0 8px;background:#09000c;border-bottom:1px solid #260019;z-index:9990;overflow-x:hidden;overflow-y:hidden;scrollbar-width:none;font-family:'Google Sans Flex',system-ui,sans-serif;font-size:12px;color:#ececef;box-sizing:border-box;">${tabsHtml}${downloadsBtnHtml}</div>`;
}

function buildAgRealBootScript(token, preload) {
  const safeTok = JSON.stringify(String(token || "")).replace(/</g, "\\u003c");
  const safePreload = JSON.stringify(preload || {}).replace(/</g, "\\u003c");
  return `<script id="__CSG_SSR_PRELOAD_SCRIPT__">
window.__CSG_SSR_PRELOAD__ = ${safePreload};
(() => {
  const html = document.documentElement;
  html.classList.add("dark", "agy-custom-theme-dark", "agy-theme-dark");
  const detectIsMac = () => {
    try {
      const sp = new URLSearchParams(location.search);
      const p = String(sp.get("platform") || "").toLowerCase();
      if (p === "mac" || p === "darwin" || p === "macos") return true;
      if (p === "linux" || p === "win" || p === "windows") return false;
    } catch {}
    try {
      const plat = String(navigator.platform || "").toLowerCase();
      const ua = String(navigator.userAgent || "").toLowerCase();
      return /mac|darwin/.test(plat) || /macintosh|mac os x/.test(ua);
    } catch {
      return false;
    }
  };
  const isMacPlatform = detectIsMac();
  if (isMacPlatform) html.classList.add("csg-platform-mac");
  const tok = ${safeTok};
  try {
    const sp = new URLSearchParams(location.search);
    if (!sp.has("hostTheme")) sp.set("hostTheme", "dark");
    const cid = sp.get("c");
    const nextHash = tok && !String(location.hash || "").includes("t=")
      ? "#t=" + encodeURIComponent(tok)
      : String(location.hash || "");
    if (location.pathname === "/automations" || location.pathname.startsWith("/automations/")) {
      const qs = sp.toString();
      history.replaceState(null, "", "/sidecars" + (qs ? "?" + qs : "") + nextHash);
    } else if (location.pathname === "/plugins" || location.pathname.startsWith("/plugins/")) {
      const qs = sp.toString();
      history.replaceState(null, "", "/customizations" + (qs ? "?" + qs : "") + nextHash);
    } else if (location.pathname === "/" && cid && /^[0-9a-f-]{8,64}$/i.test(cid)) {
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
  } catch {}
  try {
    const isDecember = new Date().getMonth() === 11;
    let festiveState = { snow: isDecember, frost: isDecember, christmasHat: isDecember };
    try {
      const rawFestive = localStorage.getItem("agy.festive.v1");
      if (rawFestive) {
        const pf = JSON.parse(rawFestive);
        if (pf && typeof pf === "object" && !Array.isArray(pf)) {
          const explicitOff = pf.snow === false || pf.frost === false || pf.christmasHat === false;
          if (pf.userConfigured === true || explicitOff) {
            festiveState = {
              snow: pf.snow !== false,
              frost: pf.frost !== false,
              christmasHat: pf.christmasHat !== false,
            };
          }
        }
      }
    } catch {}
    html.dataset.csgFestiveSnow = festiveState.snow ? "1" : "0";
    html.dataset.csgFestiveFrost = festiveState.frost ? "1" : "0";
    html.dataset.csgFestiveHat = festiveState.christmasHat ? "1" : "0";
    const festiveRules = [];
    if (!festiveState.snow) festiveRules.push('[data-testid="holiday-snow-overlay"], #csg-snow-canvas { display: none !important; }');
    if (!festiveState.frost) festiveRules.push('[data-testid="holiday-frost-overlay"], [data-testid="holiday-frost-dismiss-button"], #csg-frost-canvas { display: none !important; }');
    if (!festiveState.christmasHat) festiveRules.push('[data-testid="holiday-hat-button"], [data-testid="holiday-hat-card"], [data-testid="holiday-hat-card-wrapper"], [data-testid="holiday-hat-party-burst"], [data-testid^="holiday-hat-"] { display: none !important; }');
    let festiveStyleEl = document.querySelector('style[data-csg-festive-style="1"]');
    if (festiveRules.length === 0) {
      if (festiveStyleEl) festiveStyleEl.remove();
    } else {
      if (!festiveStyleEl) {
        festiveStyleEl = document.createElement("style");
        festiveStyleEl.setAttribute("data-csg-festive-style", "1");
        document.head.appendChild(festiveStyleEl);
      }
      festiveStyleEl.textContent = festiveRules.join("\\n");
    }
  } catch {}
  try {
    if (window.isSecureContext && typeof navigator !== "undefined" && navigator.serviceWorker && typeof navigator.serviceWorker.register === "function") {
      navigator.serviceWorker.getRegistration?.("/").then((existing) => {
        if (!existing) navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
      }).catch(() => {
        navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
      });
    }
  } catch {}
  try {
    const SIDEBAR_INBOX_KEYS = ${JSON.stringify(SIDEBAR_INBOX_KEYS)};
    if (localStorage.getItem("csg_sidebar_projects_migrated_v1") !== "1") {
      localStorage.setItem("projectsGroupBy", "project");
      localStorage.setItem("projectsGroupByInternal", "project");
      localStorage.setItem("sidebar_inbox_mode", "false");
      localStorage.setItem("csg_sidebar_projects_migrated_v1", "1");
    }
    (${applyDefaultSidebarInboxMode.toString()})(localStorage);
  } catch {}
  if (!window.__csgNavHistory) {
    window.__csgNavHistory = (${createNavigationHistoryTracker.toString()})(window);
  }
  const preload = window.__CSG_SSR_PRELOAD__ || {};
  const normalizeCosConfigRoots = ${normalizeCosConfigRoots.toString()};
  const resolveBucketResetIso = ${resolveBucketResetIso.toString()};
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
        if (/\\/_agy\\/cos\\/(?:config|status)(?:\\?|$)/.test(nextUrl)) {
          const nextInit = m ? (init ? { ...init, credentials: "include" } : { credentials: "include" }) : init;
          return origFetch(m ? nextUrl : input, nextInit).then(async (res) => {
            try {
              const ct = String(res.headers.get("content-type") || "");
              if (!res.ok || !ct.includes("json")) return res;
              const data = await res.clone().json();
              const normalized = normalizeCosConfigRoots(data);
              const headers = new Headers(res.headers);
              headers.delete("content-length");
              return new Response(JSON.stringify(normalized), {
                status: res.status,
                statusText: res.statusText,
                headers,
              });
            } catch {
              return res;
            }
          });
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
      const nowMs = Date.now();
      const mkBucket = (bucketId, winLabel, pct, resetLabel, resetIso) => {
        const lbl = String(resetLabel || "");
        const iso = resolveBucketResetIso(lbl, resetIso, nowMs);
        const out = {
          bucketId,
          window: winLabel,
          remainingFraction: Math.max(0, Math.min(1, pct / 100)),
          resetLabel: lbl,
        };
        if (iso) out.resetTime = iso;
        return out;
      };
      const list = Array.isArray(raw?.antigravity) ? raw.antigravity : [];
      const accounts = list.map((a, idx) => {
        const email = String(a?.email || ("account-" + idx));
        const gBuckets = [];
        if (typeof a?.g_5h === "number") gBuckets.push(mkBucket("gemini-5h", "5h", a.g_5h, a.g_5h_reset, a.g_5h_reset_iso));
        if (typeof a?.g_wk === "number") gBuckets.push(mkBucket("gemini-weekly", "weekly", a.g_wk, a.g_wk_reset, a.g_wk_reset_iso));
        const cBuckets = [];
        if (typeof a?.c_5h === "number") cBuckets.push(mkBucket("claude-5h", "5h", a.c_5h, a.c_5h_reset, a.c_5h_reset_iso));
        if (typeof a?.c_wk === "number") cBuckets.push(mkBucket("claude-weekly", "weekly", a.c_wk, a.c_wk_reset, a.c_wk_reset_iso));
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
      try {
        window.__csgUsageResetCache = accounts;
      } catch {}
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
        openExternal: (u) => {
          try {
            if (!u) return;
            const parsed = new URL(String(u), window.location.origin);
            if (parsed.protocol === "https:" || parsed.protocol === "http:") {
              window.open(parsed.href, "_blank", "noopener,noreferrer");
            }
          } catch {}
        },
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
      window.electron = {
        ipcRenderer: ipcStub,
        platform: isMacPlatform ? "darwin" : "linux",
        isMac: isMacPlatform,
        isLinux: !isMacPlatform,
        isWindows: false,
        getAppVersion: () => "2.43.1",
        openExternal: (u) => {
          try {
            if (!u) return;
            const parsed = new URL(String(u), window.location.origin);
            if (parsed.protocol === "https:" || parsed.protocol === "http:") {
              window.open(parsed.href, "_blank", "noopener,noreferrer");
            }
          } catch {}
        },
      };
    } else {
      window.electron.isMac = isMacPlatform;
      window.electron.platform = isMacPlatform ? "darwin" : "linux";
      window.electron.isLinux = !isMacPlatform;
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
    const CHROME_ICON_14_SVG = '<svg xmlns="http://www.w3.org/2000/svg" data-chrome-icon="/brand/svg/chrome-product-icon.svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M375.46-372.46Q418.62-329.31 480-329.31t104.54-43.15T627.69-477T584.54-581.54T480-624.69T375.46-581.54T332.31-477t43.15,104.54ZM480-255.46q11.85,0 23.08-1.19t22.08-3.81L438.46-110.77Q299-126.62 204.89-230.08t-94.11-246.8q0-38.84 7.42-75.37t22.27-69.82l147.62,255.8q28.6,49.87 79.35,80.34T480-255.46Zm0.09-443.07q-73.82,0-131.04,42.92T269.69-546.23L183-695.92q50.77-68.61 127.78-109.46t169.23-40.85q91.3,0 167.76,40.23T775.38-698.54H480.09Zm337.83,73.85q15.46,33.92 23.38,71.04t7.92,76.78q0,142.99-93.61,246.31T524.15-110.77L671.97-366.3q13.86-23.98 21.71-52.12T701.54-477q0-43.33-15.15-80.66t-41.85-67.03H817.92Z"/></svg>';
    const SSH_ICON_14_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="text-secondary-foreground shrink-0" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="M6 9l3 3-3 3M11 15h5"/></svg>';
    const getActiveHost = () => {
      if (window.__csgActiveSshHost) return window.__csgActiveSshHost;
      if (sshState.currentHost && sshState.currentHost !== "edge") return sshState.currentHost;
      try {
        const saved = localStorage.getItem("csg.activeSshHost");
        if (saved && saved !== "browser" && /^[a-zA-Z0-9._:-]{1,128}$/.test(saved)) return saved;
      } catch {}
      return "";
    };
    const refreshSshHosts = async () => {
      try {
        const r = await fetch("/api/ssh/hosts", { credentials: "include" });
        if (!r.ok) return sshState;
        const data = await r.json();
        sshState = normalizeSshHostsPayload(data);
        if (sshState.currentHost && sshState.currentHost !== "edge") window.__csgActiveSshHost = sshState.currentHost;
        return sshState;
      } catch {
        return sshState;
      }
    };
    const syncComposerHost = (host) => {
      if (!host || host === "browser" || host === "local") return;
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
        empty.className = "px-2 py-2 text-sm text-muted-foreground";
        empty.textContent = hosts.length === 0 ? "No SSH hosts found in ~/.ssh/config or ~/.ssh/known_hosts" : "No matching SSH hosts";
        listEl.appendChild(empty);
        return;
      }
      for (const item of filtered) {
        const h = item.host;
        const isCurrent = h === active;
        const wrap = document.createElement("div");
        wrap.className = "group relative flex items-center rounded-md hover:bg-secondary has-[:focus-visible]:bg-secondary";
        const row = document.createElement("button");
        row.type = "button";
        row.setAttribute("role", "menuitemradio");
        row.setAttribute("aria-checked", isCurrent ? "true" : "false");
        row.setAttribute("data-testid", "ssh-connect-host-option");
        row.setAttribute("data-ssh-host", h);
        row.setAttribute("data-ssh-host-option", h);
        if (isCurrent) row.setAttribute("data-ssh-connected", "true");
        row.className = "w-full flex items-center gap-2 justify-start rounded-md px-2 min-h-7 py-1 text-sm text-foreground bg-transparent border-0 cursor-pointer";
        const icon = document.createElement("span");
        icon.setAttribute("data-testid", "ssh-connect-host-option-icon");
        icon.className = "text-secondary-foreground shrink-0 inline-flex items-center";
        icon.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="M6 9l3 3-3 3M11 15h5"/></svg>';
        const labelCol = document.createElement("span");
        labelCol.className = "flex flex-col flex-1 min-w-0 text-left";
        const nameSpan = document.createElement("span");
        nameSpan.className = "truncate";
        nameSpan.textContent = "SSH: " + h;
        labelCol.appendChild(nameSpan);
        const subSpan = document.createElement("span");
        subSpan.className = "truncate text-xs text-muted-foreground";
        subSpan.textContent = item.source === "local" ? "local" : (item.source === "known_hosts" ? "~/.ssh/known_hosts" : "~/.ssh/config");
        labelCol.appendChild(subSpan);
        row.appendChild(icon);
        row.appendChild(labelCol);
        if (isCurrent) {
          const chk = document.createElement("span");
          chk.setAttribute("data-ssh-active-mark", "1");
          chk.className = "shrink-0 text-xs font-medium text-muted-foreground";
          chk.textContent = "Connected";
          row.appendChild(chk);
        }
        row.onclick = (e) => { e.stopPropagation(); void setActiveHost(h); };
        wrap.appendChild(row);
        listEl.appendChild(wrap);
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
      menu.setAttribute("data-testid", "ssh-connect-dialog");
      menu.className = "flex flex-col gap-2 w-72 max-h-96 rounded-lg border border-border bg-card p-2 shadow-lg text-foreground";
      menu.style.cssText = "position:fixed;left:" + Math.max(8, Math.round(rect.left)) + "px;bottom:" + Math.max(48, Math.round(window.innerHeight - rect.top + 6)) + "px;z-index:10020;";
      const hdr = document.createElement("div");
      hdr.className = "px-2 py-1 text-xs font-medium text-muted-foreground";
      hdr.textContent = "SSH Hosts (" + latest.hosts.length + ")";
      menu.appendChild(hdr);
      const searchWrap = document.createElement("div");
      searchWrap.className = "flex items-center gap-2";
      const search = document.createElement("input");
      search.type = "text";
      search.placeholder = "user@host:port";
      search.setAttribute("aria-label", "Filter SSH hosts");
      search.setAttribute("data-testid", "ssh-connect-host-input");
      search.className = "flex-1 min-w-0 rounded-md border border-border bg-background px-2 py-1 text-base text-foreground outline-none focus:border-foreground/40";
      searchWrap.appendChild(search);
      menu.appendChild(searchWrap);
      const listEl = document.createElement("div");
      listEl.className = "-mx-2 px-2 flex flex-col gap-0.5 max-h-64 overflow-y-auto";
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
            brandBtn.title = "Darkmatter menu";
            brandBtn.setAttribute("aria-label", "Darkmatter menu");
            brandBtn.setAttribute("aria-haspopup", "menu");
            brandBtn.setAttribute("aria-expanded", "false");
            brandBtn.setAttribute("data-testid", "app-logo-menu-trigger");
            brandBtn.style.cssText = "display:inline-flex;align-items:center;gap:4px;padding:3px 6px;border:0;border-radius:6px;background:transparent;color:#ececef;cursor:pointer;flex-shrink:0;";
            brandBtn.onmouseenter = () => { brandBtn.style.background = "rgba(255,255,255,0.08)"; };
            brandBtn.onmouseleave = () => { brandBtn.style.background = "transparent"; };
            brandBtn.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" fill="none" width="18" height="18" aria-hidden="true"><defs><linearGradient id="csg-ssr-plG" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#a7afd5"/><stop offset="100%" stop-color="#898eb9"/></linearGradient><linearGradient id="csg-ssr-capLipG" x1="-51.2" y1="0" x2="56.1" y2="0" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#505467" stop-opacity="0.79"/><stop offset="52%" stop-color="#505467" stop-opacity="0.91"/><stop offset="100%" stop-color="#505467" stop-opacity="0.34"/></linearGradient><linearGradient id="csg-ssr-liqG" x1="0" y1="-14.8" x2="0" y2="133.3" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#e98602"/><stop offset="52%" stop-color="#e25b02"/><stop offset="100%" stop-color="#971d02"/></linearGradient><linearGradient id="csg-ssr-nbG" x1="0" y1="-78" x2="0" y2="115" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#6e70aa" stop-opacity="0.49"/><stop offset="30%" stop-color="#000062" stop-opacity="0.98"/><stop offset="68%" stop-color="#000062" stop-opacity="0.98"/><stop offset="100%" stop-color="#363b8a" stop-opacity="1"/></linearGradient><linearGradient id="csg-ssr-drG" x1="0.2" y1="0" x2="0.8" y2="1"><stop offset="0%" stop-color="#f27c00"/><stop offset="100%" stop-color="#e05a00"/></linearGradient><linearGradient id="csg-ssr-pdG" x1="0.2" y1="0" x2="0.5" y2="1"><stop offset="0%" stop-color="#f98300"/><stop offset="100%" stop-color="#e45a00"/></linearGradient><radialGradient id="csg-ssr-drGlow" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#ffd580" stop-opacity="0.49"/><stop offset="100%" stop-color="#ff9900" stop-opacity="0"/></radialGradient><clipPath id="csg-ssr-brClip"><path d="M-56.4,-98.2A55.6,18.4 0 0 1 54.8,-98.2L54.8,105.5Q54.8,133.3 27.3,133.3L-28.9,133.3Q-56.4,133.3 -56.4,105.5Z"/></clipPath><clipPath id="csg-ssr-drClip"><path d="M47.6,56.8C34,75.9 4.3,105.5 2.6,151.8C2.8,176.9 20.6,186.5 47.8,185.2C67.7,183.8 70.7,166.7 53.3,146.4C46,125.4 40.5,89.9 47.6,56.8Z"/></clipPath><clipPath id="csg-ssr-pdClip"><path d="M11.5,335.8C13.9,298.9 89.8,279.4 155.6,278.8C173.7,274.8 180.7,282.1 177.8,298.3C175.4,302.8 178.5,306 189.4,308C209.6,311.7 229.6,315.6 225.8,332.3C226.4,356.2 171.4,366.8 115.2,365.5C51.4,366 9.4,356.1 11.5,335.8Z"/></clipPath></defs><ellipse cx="116.9" cy="356.8" rx="109.4" ry="20.8" fill="#191919" fill-opacity="0.26"/><ellipse cx="328.1" cy="352.5" rx="72.5" ry="16" fill="#191919" fill-opacity="0.23"/><g transform="translate(181.5,159.5) rotate(-38.55)"><rect x="-55.5" y="169" width="111.8" height="52" rx="31" ry="22.5" fill="#505467" stroke="#505467" stroke-width="9.1" stroke-linejoin="round"/><rect x="-17.4" y="128" width="34.8" height="60" fill="#505467" stroke="#505467" stroke-width="9.1" stroke-linejoin="round"/><rect x="-55.5" y="169" width="111.8" height="52" rx="31" ry="22.5" fill="url(#csg-ssr-plG)"/><rect x="-17.4" y="128" width="34.8" height="60" fill="url(#csg-ssr-plG)"/><path d="M-56.4,-98.2A55.6,18.4 0 0 1 54.8,-98.2L54.8,105.5Q54.8,133.3 27.3,133.3L-28.9,133.3Q-56.4,133.3 -56.4,105.5Z" fill="#99cccc" fill-opacity="0.32"/><g clip-path="url(#csg-ssr-brClip)"><path d="M-62.4,-14.8C-12.8,-4.6 10.3,20.1 60.8,39.8L60.8,139.3L-62.4,139.3Z" fill="url(#csg-ssr-liqG)"/><path d="M-58.4,-14.8C-12.8,-4.6 10.3,20.1 56.8,39.8" stroke="#ffc066" stroke-width="2" stroke-opacity="0.36" fill="none"/><rect x="-40.3" y="-86" width="22.8" height="214" fill="#474781" fill-opacity="0.33"/><path d="M12.5,128Q48.7,124 48.7,87.7" stroke="#fff4f0" stroke-width="12.3" stroke-linecap="round" stroke-opacity="0.72" fill="none"/><rect x="27.5" y="-82" width="8.4" height="206" fill="#ffffff" fill-opacity="0.75"/><rect x="40.6" y="-82" width="7.1" height="202" fill="#ffffff" fill-opacity="0.88"/><rect x="36.2" y="-78" width="5.3" height="193" fill="url(#csg-ssr-nbG)"/><rect x="8.6" y="-72.5" width="36.8" height="9.7" fill="#ffffff" fill-opacity="0.63"/><rect x="8.6" y="-51" width="36.8" height="11.4" fill="#ffffff"/><rect x="8.6" y="-4.6" width="36.8" height="11.4" fill="#ffffff"/><rect x="8.6" y="41.6" width="36.8" height="11.4" fill="#ffffff"/><rect x="8.6" y="88" width="36.8" height="11.4" fill="#ffffff"/></g><ellipse cx="-0.8" cy="-98.2" rx="54.7" ry="17.5" fill="#d1e7ee"/><path d="M-54.4,-98.2A53.6,18.4 0 0 0 52.8,-98.2" fill="none" stroke="url(#csg-ssr-capLipG)" stroke-width="8.9" stroke-linecap="round"/><ellipse cx="-24" cy="-91.7" rx="13.6" ry="6.5" transform="rotate(2 -24 -91.7)" fill="#ffffff" fill-opacity="0.96"/><path d="M-56.4,-98.2A55.6,18.4 0 0 1 54.8,-98.2L54.8,105.5Q54.8,133.3 27.3,133.3L-28.9,133.3Q-56.4,133.3 -56.4,105.5Z" fill="none" stroke="#505467" stroke-width="9.1" stroke-linejoin="round"/><ellipse cx="-37.8" cy="116.8" rx="7.3" ry="11.2" transform="rotate(-31.3 -37.8 116.8)" fill="#ffffff" fill-opacity="0.87"/><path d="M0,-185.3L-12.4,-99Q0,-93 12.4,-99Z" fill="#2b5050"/><path d="M0.6,-182.3L1.4,-100L8.2,-101Z" fill="#d7e0e0" fill-opacity="0.87"/></g><g><path d="M47.6,56.8C34,75.9 4.3,105.5 2.6,151.8C2.8,176.9 20.6,186.5 47.8,185.2C67.7,183.8 70.7,166.7 53.3,146.4C46,125.4 40.5,89.9 47.6,56.8Z" fill="url(#csg-ssr-drG)"/><g clip-path="url(#csg-ssr-drClip)"><path d="M16.6,129.8C10.6,157.8 12.6,169.2 41.8,175.2" stroke="#ffc870" stroke-width="4.8" stroke-linecap="round" stroke-opacity="0.37" fill="none"/><ellipse cx="26" cy="164" rx="18" ry="11" fill="url(#csg-ssr-drGlow)"/><path d="M47.6,56.8C34,75.9 4.3,105.5 2.6,151.8C2.8,176.9 20.6,186.5 47.8,185.2C67.7,183.8 70.7,166.7 53.3,146.4C46,125.4 40.5,89.9 47.6,56.8Z" fill="none" stroke="#a73c00" stroke-width="14" stroke-linejoin="round"/><ellipse cx="27" cy="163" rx="11.3" ry="6.3" transform="rotate(15.3 27 163)" fill="#ffffff" fill-opacity="0.96"/></g></g><g><path d="M11.5,335.8C13.9,298.9 89.8,279.4 155.6,278.8C173.7,274.8 180.7,282.1 177.8,298.3C175.4,302.8 178.5,306 189.4,308C209.6,311.7 229.6,315.6 225.8,332.3C226.4,356.2 171.4,366.8 115.2,365.5C51.4,366 9.4,356.1 11.5,335.8Z" fill="url(#csg-ssr-pdG)"/><g clip-path="url(#csg-ssr-pdClip)"><path d="M34,323C45,306 88,294 135,289" stroke="#ffc978" stroke-width="4.9" stroke-linecap="round" stroke-opacity="0.21" fill="none"/><path d="M33.4,326.3C43.3,340.5 123.3,346.3 175.9,340C198.9,336.1 207.3,327.5 210,319.5" stroke="#ffce88" stroke-width="10" stroke-linecap="round" stroke-opacity="0.8" fill="none"/><path d="M160.7,296.7C157.1,312.7 152.9,312.1 163.3,313.1" stroke="#ffce88" stroke-width="11.1" stroke-linecap="round" stroke-opacity="0.84" fill="none"/><path d="M11.5,335.8C13.9,298.9 89.8,279.4 155.6,278.8C173.7,274.8 180.7,282.1 177.8,298.3C175.4,302.8 178.5,306 189.4,308C209.6,311.7 229.6,315.6 225.8,332.3C226.4,356.2 171.4,366.8 115.2,365.5C51.4,366 9.4,356.1 11.5,335.8Z" fill="none" stroke="#a73800" stroke-width="16.3" stroke-linejoin="round"/><ellipse cx="54.3" cy="335.6" rx="10.7" ry="6.9" transform="rotate(25 54.3 335.6)" fill="#ffffff" fill-opacity="0.96"/></g></g></svg><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" style="opacity:0.65"><path d="M6 9l6 6 6-6"/></svg>';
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
          const hasRealHost = Boolean(activeHost && activeHost !== "browser" && activeHost !== "local");
          const targetLabel = hasRealHost ? ("SSH: " + activeHost) : "Browser";
          const targetAttr = hasRealHost ? activeHost : "browser";
          const targetAria = hasRealHost ? ("Remote host switcher: SSH: " + activeHost) : "Workspace switcher: Browser";
          const targetIcon = hasRealHost ? SSH_ICON_14_SVG : CHROME_ICON_14_SVG;
          const sshBar = document.createElement("button");
          sshBar.id = "csg-ssh-host-bar";
          sshBar.type = "button";
          sshBar.setAttribute("data-testid", "sidebar-ssh-host-button");
          sshBar.setAttribute("data-ssh-host", targetAttr);
          sshBar.setAttribute("aria-label", targetAria);
          sshBar.setAttribute("aria-haspopup", "menu");
          sshBar.setAttribute("aria-expanded", "false");
          sshBar.className = "group w-full flex items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-sm text-foreground hover:bg-secondary bg-transparent border-0 text-left cursor-pointer";
          sshBar.innerHTML = '<span class="flex items-center gap-2 min-w-0 flex-1">' + targetIcon + '<span id="csg-ssh-host-label" class="truncate" data-testid="ssh-host-label">' + targetLabel + '</span></span><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="text-muted-foreground shrink-0" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
          sshBar.onclick = (e) => { e.stopPropagation(); void toggleSshMenu(); };
          profBar.parentElement.insertBefore(sshBar, profBar);
        }
        if (profBar) {
          profBar.style.alignItems = "center";
          profBar.style.padding = "7px 10px";
          profBar.style.boxSizing = "border-box";
          let node = profBar.parentElement;
          for (let i = 0; i < 6 && node && node !== document.body; i++) {
            const r = node.getBoundingClientRect();
            if (r.width >= 180 && r.width <= 420 && r.height >= window.innerHeight * 0.55) {
              node.setAttribute("data-csg-sidebar-shell", "1");
              break;
            }
            node = node.parentElement;
          }
        }
        const brandEl = document.getElementById("csg-brand-menu-btn");
        if (brandEl && brandEl.parentElement) {
          brandEl.parentElement.style.display = "flex";
          brandEl.parentElement.style.alignItems = "center";
        }
        const navBackEl = document.getElementById("csg-nav-back");
        if (navBackEl && navBackEl.parentElement) {
          navBackEl.parentElement.style.display = "flex";
          navBackEl.parentElement.style.alignItems = "center";
        }
        const tabstrip = document.getElementById("agy-browser-tabstrip");
        if (tabstrip) {
          let dlBtn = document.getElementById("tabstrip-downloads-btn");
          if (!dlBtn) {
            dlBtn = document.createElement("button");
            dlBtn.id = "tabstrip-downloads-btn";
            dlBtn.type = "button";
            dlBtn.setAttribute("data-testid", "tabstrip-downloads-button");
            dlBtn.setAttribute("aria-label", "Install Darkmatter");
            dlBtn.setAttribute("aria-haspopup", "dialog");
            dlBtn.setAttribute("aria-expanded", "false");
            dlBtn.title = "Install Darkmatter";
            dlBtn.style.cssText = "margin-left:auto;display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;border:0;border-radius:6px;background:transparent;color:rgba(236,236,239,0.78);cursor:pointer;flex-shrink:0;";
            dlBtn.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor"><path d="M480-320 280-520l56-58 104 104v-326h80v326l104-104 56 58-200 200ZM240-160q-33 0-56.5-23.5T160-240v-120h80v120h480v-120h80v120q0 33-23.5 56.5T720-160H240Z"/></svg>';
            tabstrip.appendChild(dlBtn);
          } else if (dlBtn.parentElement !== tabstrip || tabstrip.lastElementChild !== dlBtn) {
            const winControls = tabstrip.querySelector(".agy-tabstrip-wincontrols, [data-window-controls]");
            if (winControls && winControls.parentElement === tabstrip) {
              tabstrip.insertBefore(dlBtn, winControls);
            } else {
              tabstrip.appendChild(dlBtn);
            }
          }
          if (!dlBtn.__csgDlBound) {
            dlBtn.__csgDlBound = true;
            dlBtn.onmouseenter = () => { dlBtn.style.background = "rgba(255,255,255,0.08)"; dlBtn.style.color = "#fff"; };
            dlBtn.onmouseleave = () => { dlBtn.style.background = "transparent"; dlBtn.style.color = "rgba(236,236,239,0.78)"; };
            dlBtn.onclick = (e) => { e.preventDefault(); e.stopPropagation(); openInstallModal(); };
          }
        }
        syncComposerHost(activeHost);
      } catch {}
    };
    let deferredInstallPrompt = null;
    if (!window.__csgBeforeInstallBound) {
      window.__csgBeforeInstallBound = true;
      window.addEventListener("beforeinstallprompt", (ev) => {
        ev.preventDefault();
        deferredInstallPrompt = ev;
      });
    }
    const INSTALL_CMD = "curl -fsSL https://raw.githubusercontent.com/Fracital/Darkmatter/main/install.sh | sh";
    const INSTALL_REPO = "https://github.com/Fracital/Darkmatter";
    const INSTALL_MODAL_ID = "csg-install-modal";
    const openInstallModal = () => {
      const dlBtn = document.getElementById("tabstrip-downloads-btn");
      const existing = document.getElementById(INSTALL_MODAL_ID);
      if (existing) {
        if (typeof existing.__csgClose === "function") {
          existing.__csgClose();
        } else {
          existing.remove();
          if (dlBtn) dlBtn.setAttribute("aria-expanded", "false");
        }
        return;
      }
      const backdrop = document.createElement("div");
      backdrop.id = INSTALL_MODAL_ID;
      backdrop.className = "animate-backdropFadeIn";
      backdrop.setAttribute("role", "dialog");
      backdrop.setAttribute("aria-modal", "true");
      backdrop.setAttribute("aria-label", "Install Darkmatter");
      backdrop.style.cssText =
        "position:fixed;inset:0;z-index:2147482200;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,0.55);padding:16px;";
      const card = document.createElement("div");
      card.className = "agy-overlay csg-modal animate-modalScaleIn rounded-2xl border border-border bg-card/95 backdrop-blur-xl shadow-2xl";
      card.style.cssText =
        "position:relative;width:min(540px,92vw);color:var(--foreground,#f3f4f6);padding:22px;display:flex;flex-direction:column;gap:16px;background:var(--popover,var(--card,#131317));backdrop-filter:none;-webkit-backdrop-filter:none;";
      const COPY_ICON_SVG =
        '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">' +
        '<path d="M362.31-260Q332-260 311-281t-21-51.31V-787.69Q290-818 311-839t51.31-21H697.69Q728-860 749-839t21,51.31v455.38Q770-302 749-281t-51.31,21H362.31Zm0-60H697.69q4.62,0 8.46-3.85t3.85-8.46V-787.69q0-4.62-3.85-8.46T697.69-800H362.31q-4.62,0-8.46,3.85T350-787.69v455.38q0,4.62 3.85,8.46t8.46,3.85Zm-140,200Q192-120 171-141t-21-51.31V-677.69q0-12.77 8.62-21.38T180-707.69t21.38,8.62T210-677.69v485.38q0,4.62 3.85,8.46t8.46,3.85H587.69q12.77,0 21.38,8.62T617.69-150t-8.62,21.38T587.69-120H222.31Z"></path>' +
        "</svg>";
      const CHECK_ICON_SVG =
        '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">' +
        '<path d="M382-339.38L727.54-684.92q8.92-8.92 20.88-9.12t21.27,9.12T779-663.54t-9.31,21.38l-362.38,363Q396.46-268.31 382-268.31t-25.31-10.85l-167-167q-8.92-8.92-8.81-21.19t9.42-21.58t21.38-9.31t21.38,9.31L382-339.38Z"></path>' +
        "</svg>";
      const CLOSE_ICON_SVG =
        '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">' +
        '<path d="M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z"></path>' +
        "</svg>";
      card.innerHTML =
        '<div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px;">' +
        '<div style="display:flex;flex-direction:column;gap:4px;">' +
        '<h2 style="margin:0;font-size:16px;font-weight:600;line-height:22px;letter-spacing:-0.01em;">Install Darkmatter</h2>' +
        '<span style="font-size:12.5px;line-height:18px;color:var(--muted-foreground,#87888f);">Run as a standalone Web App (PWA) or install the native CLI and desktop shell.</span>' +
        "</div>" +
        '<button type="button" data-install-close="1" aria-label="Close Install Modal" class="h-8 w-8 rounded-full border border-border bg-muted/60 hover:bg-secondary flex items-center justify-center shrink-0 cursor-pointer transition-colors" style="color:inherit;">' + CLOSE_ICON_SVG + "</button>" +
        "</div>" +
        '<section class="rounded-xl border border-border bg-muted/30" style="display:flex;flex-direction:column;gap:8px;padding:14px;">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;">' +
        '<div style="display:flex;flex-direction:column;gap:2px;"><span style="font-size:13.5px;font-weight:500;line-height:19px;">1. Install as Web App (PWA)</span><span style="font-size:12px;line-height:17px;color:var(--muted-foreground,#87888f);">Instant offline-capable app window directly from your browser.</span></div>' +
        '<button type="button" data-install-pwa="1" class="rounded-lg shrink-0 cursor-pointer transition-colors" style="height:32px;padding:0 14px;border:0;background:var(--primary,#e23a3a);color:#ffffff;font-size:13px;font-weight:500;">Install PWA</button>' +
        "</div>" +
        '<div data-install-pwa-hint="1" style="display:none;font-size:12px;line-height:17px;color:var(--muted-foreground,#87888f);padding-top:4px;">Use your browser address bar or menu -&gt; &quot;Install Darkmatter&quot; / &quot;Add to Home Screen&quot;.</div>' +
        "</section>" +
        '<section class="rounded-xl border border-border bg-muted/30" style="display:flex;flex-direction:column;gap:10px;padding:14px;">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;">' +
        '<span style="font-size:13.5px;font-weight:500;line-height:19px;">2. Install Native CLI &amp; Desktop (.sh)</span>' +
        '<a href="' + INSTALL_REPO + '" target="_blank" rel="noopener noreferrer" style="font-size:12px;color:var(--link,#6a9fcb);text-decoration:none;">GitHub Repo</a>' +
        "</div>" +
        '<div class="relative rounded-lg border border-border" style="position:relative;padding:10px 12px;background:rgba(0,0,0,0.34);overflow:hidden;">' +
        '<code style="display:block;white-space:pre-wrap;word-break:break-all;padding-right:40px;font-family:var(--font-mono,monospace);font-size:12px;line-height:1.5;color:var(--foreground,#fbf3e4);">' + INSTALL_CMD + "</code>" +
        '<button type="button" data-install-copy="1" aria-label="Copy install command" title="Copy command" class="absolute top-2 right-2 h-7 w-7 rounded-md border border-border bg-muted/60 hover:bg-secondary flex items-center justify-center cursor-pointer transition-colors" style="color:inherit;">' + COPY_ICON_SVG + "</button>" +
        "</div>" +
        "</section>";
      let closing = false;
      const closeModal = () => {
        if (closing) return;
        closing = true;
        document.removeEventListener("keydown", onEsc, true);
        if (dlBtn) dlBtn.setAttribute("aria-expanded", "false");
        const reduceMotion =
          typeof window !== "undefined" &&
          window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
        if (!reduceMotion && backdrop.isConnected) {
          backdrop.classList.add("is-closing");
          card.classList.add("is-closing");
          backdrop.style.pointerEvents = "none";
          window.setTimeout(() => {
            backdrop.remove();
          }, 140);
        } else {
          backdrop.remove();
        }
      };
      backdrop.__csgClose = closeModal;
      const onEsc = (ev) => {
        if (ev.key === "Escape") {
          ev.preventDefault();
          closeModal();
        }
      };
      backdrop.addEventListener("click", (ev) => {
        if (ev.target === backdrop) closeModal();
      });
      card.querySelector('[data-install-close="1"]')?.addEventListener("click", closeModal);
      card.querySelector('[data-install-pwa="1"]')?.addEventListener("click", () => {
        if (deferredInstallPrompt && typeof deferredInstallPrompt.prompt === "function") {
          deferredInstallPrompt.prompt();
          deferredInstallPrompt = null;
          return;
        }
        if (window.CSGPwa && typeof window.CSGPwa.promptInstall === "function") {
          window.CSGPwa.promptInstall();
        } else if (typeof window.csgTriggerPwaInstall === "function") {
          window.csgTriggerPwaInstall();
        }
        const hint = card.querySelector('[data-install-pwa-hint="1"]');
        if (hint) hint.style.display = "block";
        window.dispatchEvent(new CustomEvent("csg:pwa-install-request"));
      });
      const copyBtn = card.querySelector('[data-install-copy="1"]');
      copyBtn?.addEventListener("click", () => {
        const done = () => {
          copyBtn.innerHTML = CHECK_ICON_SVG;
          copyBtn.setAttribute("aria-label", "Copied install command");
          copyBtn.setAttribute("title", "Copied");
          copyBtn.dataset.copied = "1";
          window.setTimeout(() => {
            copyBtn.innerHTML = COPY_ICON_SVG;
            copyBtn.setAttribute("aria-label", "Copy install command");
            copyBtn.setAttribute("title", "Copy command");
            delete copyBtn.dataset.copied;
          }, 1600);
        };
        if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
          navigator.clipboard.writeText(INSTALL_CMD).then(done).catch(done);
        } else {
          done();
        }
      });
      backdrop.appendChild(card);
      document.body.appendChild(backdrop);
      if (dlBtn) dlBtn.setAttribute("aria-expanded", "true");
      document.addEventListener("keydown", onEsc, true);
    };
    window.csgOpenInstallModal = openInstallModal;
    const closeContextMenu = () => {
      const m = document.getElementById("csg-context-menu");
      if (m) m.remove();
    };
    const openContextMenu = (x, y, items) => {
      closeContextMenu();
      if (!Array.isArray(items) || items.length === 0) return;
      const menu = document.createElement("div");
      menu.id = "csg-context-menu";
      menu.setAttribute("role", "menu");
      menu.setAttribute("data-testid", "csg-context-menu");
      menu.style.cssText = "position:fixed;left:0px;top:0px;min-width:196px;max-width:260px;background:rgba(15,0,17,0.97);border:1px solid #260019;border-radius:10px;padding:6px;box-shadow:0 12px 32px rgba(0,0,0,0.52);z-index:2147483000;color:#ececef;font-family:'Google Sans Flex',system-ui,sans-serif;font-size:12.5px;";
      for (const it of items) {
        if (it.sep) {
          const sep = document.createElement("div");
          sep.style.cssText = "height:1px;background:#260019;margin:4px 4px;";
          menu.appendChild(sep);
          continue;
        }
        const row = document.createElement("button");
        row.type = "button";
        row.setAttribute("role", "menuitem");
        if (it.id) row.setAttribute("data-testid", it.id);
        row.textContent = it.label;
        row.style.cssText = "width:100%;display:flex;align-items:center;justify-content:space-between;padding:6px 8px;border:0;border-radius:6px;background:transparent;color:" + (it.danger ? "#ff6b9d" : "#ececef") + ";cursor:pointer;text-align:left;font-size:12.5px;";
        row.onclick = (e) => {
          e.stopPropagation();
          closeContextMenu();
          try { it.run(); } catch {}
        };
        menu.appendChild(row);
      }
      document.body.appendChild(menu);
      const mr = menu.getBoundingClientRect();
      const clampedX = Math.max(8, Math.min(window.innerWidth - mr.width - 8, Math.round(x)));
      const clampedY = Math.max(8, Math.min(window.innerHeight - mr.height - 8, Math.round(y)));
      menu.style.left = clampedX + "px";
      menu.style.top = clampedY + "px";
    };
    const copyTextSafe = (txt) => {
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
          void navigator.clipboard.writeText(String(txt || ""));
        }
      } catch {}
    };
    if (!window.__csgContextMenuInstalled) {
      window.__csgContextMenuInstalled = true;
      document.addEventListener("pointerdown", (ev) => {
        const m = document.getElementById("csg-context-menu");
        if (m && !m.contains(ev.target)) closeContextMenu();
      });
      document.addEventListener("keydown", (ev) => {
        if (ev.key === "Escape") {
          closeContextMenu();
        }
      });
      window.addEventListener("blur", closeContextMenu);
      window.addEventListener("scroll", closeContextMenu, true);
      const hasVisibleNativeMenu = () => {
        const nodes = document.querySelectorAll('[role="menu"], [data-agy-tab-menu], #agy-tab-context-menu');
        for (const n of nodes) {
          if (n.id === "csg-context-menu") continue;
          const r = n.getBoundingClientRect();
          if (r.width > 0 && r.height > 0 && getComputedStyle(n).display !== "none" && getComputedStyle(n).visibility !== "hidden") {
            return true;
          }
        }
        return false;
      };
      document.addEventListener("contextmenu", (ev) => {
        const target = ev.target && ev.target.nodeType === 1 ? ev.target : (ev.target && ev.target.parentElement);
        if (!target || typeof target.closest !== "function") return;
        if (target.closest('input, textarea, select, [contenteditable="true"], [contenteditable=""]')) return;
        const tabEl = target.closest(".agy-tab");
        const convRow = target.closest('[data-testid*="conversation-row"], .agy-sidebar-row, a[href*="/c/"]');
        const projRow = target.closest('[data-testid*="project-row"], [data-project-id]');
        const inSidebar = Boolean(target.closest('[data-csg-sidebar-shell="1"], #agy-browser-tabstrip'));
        if (!tabEl && !convRow && !projRow && !inSidebar) return;
        const openOurMenu = () => {
          const extractConvId = (el) => {
            if (!el) return "";
            const direct = el.getAttribute("data-conv-id") || el.getAttribute("data-conversation-id") || "";
            if (direct) return direct;
            const href = el.getAttribute("href") || (el.querySelector && el.querySelector('a[href*="/c/"]')?.getAttribute("href")) || "";
            const m = String(href).match(/\\/c\\/([^/?#]+)/);
            return m ? decodeURIComponent(m[1]) : "";
          };
          if (tabEl || convRow) {
            const el = tabEl || convRow;
            const convId = extractConvId(el);
            const convUrl = convId ? (location.origin + "/c/" + encodeURIComponent(convId)) : location.href;
            const items = [
              {
                id: "ctx-open",
                label: "Open",
                run: () => {
                  if (convId) navigateSpa("/c/" + encodeURIComponent(convId));
                  else el.click();
                },
              },
              {
                id: "ctx-open-new-tab",
                label: "Open in new tab",
                run: () => window.open(convUrl, "_blank", "noopener,noreferrer"),
              },
              {
                id: "ctx-copy-link",
                label: "Copy link",
                run: () => copyTextSafe(convUrl),
              },
            ];
            if (convId) {
              items.push({
                id: "ctx-copy-id",
                label: "Copy conversation ID",
                run: () => copyTextSafe(convId),
              });
            }
            if (tabEl) {
              items.push({ sep: true });
              items.push({
                id: "ctx-close-tab",
                label: "Close tab",
                danger: true,
                run: () => {
                  const closeBtn = tabEl.querySelector('.agy-tab-close, [data-testid*="close"], button[aria-label*="Close" i]');
                  if (closeBtn) closeBtn.click();
                  else tabEl.dispatchEvent(new CustomEvent("csg:close-tab", { bubbles: true, detail: { convId } }));
                },
              });
            }
            const menuY = tabEl ? Math.max(ev.clientY, Math.round(tabEl.getBoundingClientRect().bottom) + 2) : ev.clientY;
            openContextMenu(ev.clientX, menuY, items);
            return;
          }
          openContextMenu(ev.clientX, ev.clientY, [
            {
              id: "ctx-new-conv",
              label: "New Conversation",
              run: () => {
                const btnNew = document.querySelector('[data-testid="new-conversation-button"]') ||
                  Array.from(document.querySelectorAll("button,a")).find((b) => /^New Conversation$/i.test((b.textContent || "").trim()));
                if (btnNew) btnNew.click();
                else navigateSpa("/");
              },
            },
            {
              id: "ctx-reload",
              label: "Reload",
              run: () => location.reload(),
            },
          ]);
        };
        if (ev.defaultPrevented) {
          // live.js calls preventDefault() on .agy-tab contextmenu without always mounting a menu.
          setTimeout(() => {
            if (!hasVisibleNativeMenu()) openOurMenu();
          }, 0);
          return;
        }
        ev.preventDefault();
        setTimeout(() => {
          if (!hasVisibleNativeMenu()) openOurMenu();
        }, 0);
      }, true);
    }
    if (!window.__csgUsageCountdownInstalled) {
      window.__csgUsageCountdownInstalled = true;
      let activeTimer = 0;
      let activeEl = null;
      const formatLiveReset = (iso) => {
        const target = Date.parse(String(iso || ""));
        if (!Number.isFinite(target)) return "";
        const diffSec = Math.max(0, Math.floor((target - Date.now()) / 1000));
        if (diffSec <= 0) return "now";
        const d = Math.floor(diffSec / 86400);
        const h = Math.floor((diffSec % 86400) / 3600);
        const m = Math.floor((diffSec % 3600) / 60);
        const s = diffSec % 60;
        if (d > 0) return d + "d " + h + "h " + m + "m";
        if (h > 0) return h + "h " + m + "m " + s + "s";
        if (m > 0) return m + "m " + s + "s";
        return s + "s";
      };
      const findResetIsoForEl = (el) => {
        const existing = el.getAttribute("data-csg-reset-iso");
        if (existing) return existing;
        const title = String(el.getAttribute("title") || el.getAttribute("aria-label") || "");
        const accounts = Array.isArray(window.__csgUsageResetCache) ? window.__csgUsageResetCache : [];
        if (!title || accounts.length === 0) return "";
        const pctMatch = title.match(/(\\d{1,3})%/);
        const pctNum = pctMatch ? Number(pctMatch[1]) : null;
        const isWeekly = /week|wk/i.test(title);
        const is5h = /5h|hour/i.test(title);
        const isClaude = /claude/i.test(title);
        const isGemini = /gemini/i.test(title);
        const row = el.closest("[data-account-email], [data-email], tr, li, div");
        const rowTxt = String(row?.getAttribute?.("data-account-email") || row?.getAttribute?.("data-email") || row?.textContent || "").toLowerCase();
        const acct = accounts.find((a) => a.email && rowTxt.includes(String(a.email).toLowerCase())) || accounts.find((a) => a.active) || accounts[0];
        if (!acct || !Array.isArray(acct.groups)) return "";
        for (const g of acct.groups) {
          const gName = String(g.displayName || "");
          if (isClaude && !/claude/i.test(gName)) continue;
          if (isGemini && !/gemini/i.test(gName)) continue;
          for (const b of g.buckets || []) {
            if (!b.resetTime) continue;
            if (isWeekly && b.window !== "weekly") continue;
            if (is5h && b.window !== "5h") continue;
            if (pctNum !== null && Math.round(b.remainingFraction * 100) === pctNum) {
              el.setAttribute("data-csg-reset-iso", b.resetTime);
              return b.resetTime;
            }
          }
        }
        const m = title.match(/resets?\\s+in\\s+([^,;)]+)/i);
        if (m) {
          const iso = resolveBucketResetIso(m[1], "", Date.now());
          if (iso) {
            el.setAttribute("data-csg-reset-iso", iso);
            return iso;
          }
        }
        return "";
      };
      const tickEl = (el) => {
        if (!el || !el.isConnected) {
          if (activeTimer) { clearInterval(activeTimer); activeTimer = 0; }
          activeEl = null;
          return;
        }
        const iso = el.getAttribute("data-csg-reset-iso");
        if (!iso) return;
        const formatted = formatLiveReset(iso);
        if (!formatted) return;
        let prefix = el.getAttribute("data-csg-title-prefix");
        if (prefix === null) {
          const cur = String(el.getAttribute("title") || "");
          prefix = cur.replace(/,?\\s*resets?\\s+in\\s+[^,;)]*/i, "").trim();
          el.setAttribute("data-csg-title-prefix", prefix);
        }
        const nextTitle = prefix ? (prefix + ", resets in " + formatted) : ("Resets in " + formatted);
        if (el.getAttribute("title") !== nextTitle) el.setAttribute("title", nextTitle);
        if (el.hasAttribute("aria-label") && /resets?\\s+in/i.test(String(el.getAttribute("aria-label") || ""))) {
          el.setAttribute("aria-label", nextTitle);
        }
      };
      document.addEventListener("pointerover", (ev) => {
        const t = ev.target && ev.target.nodeType === 1 ? ev.target : (ev.target && ev.target.parentElement);
        if (!t || typeof t.closest !== "function") return;
        const cell = t.closest(".agy-usage-cell, .agy-usage-ring, [data-agy-usage-host] [title]");
        if (!cell) return;
        const iso = findResetIsoForEl(cell);
        if (!iso) return;
        if (activeEl === cell && activeTimer) return;
        if (activeTimer) { clearInterval(activeTimer); activeTimer = 0; }
        activeEl = cell;
        tickEl(cell);
        activeTimer = setInterval(() => tickEl(cell), 1000);
      }, { passive: true });
      document.addEventListener("pointerout", (ev) => {
        if (!activeEl) return;
        const rel = ev.relatedTarget;
        if (rel && activeEl.contains && activeEl.contains(rel)) return;
        if (activeTimer) { clearInterval(activeTimer); activeTimer = 0; }
        activeEl = null;
      }, { passive: true });
    }
    let enhTimer = 0;
    let enhMo = null;
    const runEnh = () => {
      try {
        enhanceHeaderAndSsh();
      } finally {
        if (enhMo) {
          try { enhMo.takeRecords(); } catch {}
        }
      }
    };
    const sched = () => {
      if (enhTimer) return;
      enhTimer = setTimeout(() => {
        enhTimer = 0;
        requestAnimationFrame(runEnh);
      }, 200);
    };
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", () => { runEnh(); setTimeout(runEnh, 800); setTimeout(runEnh, 2200); }, { once: true });
    } else {
      setTimeout(runEnh, 300);
      setTimeout(runEnh, 1500);
    }
    const startObs = () => {
      if (!document.body || typeof MutationObserver !== "function") return;
      enhMo = new MutationObserver(() => {
        enhMo.takeRecords();
        sched();
      });
      enhMo.observe(document.body, { childList: true, subtree: true });
    };
    if (document.body) startObs();
    else document.addEventListener("DOMContentLoaded", startObs, { once: true });
  }
})();
</script>`;
}

function injectAgRealShell(rawHtml, token, preload, activeConvId) {
  let html = String(rawHtml || "");
  const initCss = '<style id="csg-ssr-init-style">html,body{background:#05000a;color:#ececef;}</style>\n' +
    '<style id="csg-chrome-ux-style">' +
    'html.csg-platform-mac #agy-browser-tabstrip{padding-left:78px !important;}' +
    '#agy-browser-tabstrip,#agy-browser-tabstrip .agy-tabstrip-tabs{overflow-x:hidden !important;scrollbar-width:none !important;}' +
    '#agy-browser-tabstrip::-webkit-scrollbar,#agy-browser-tabstrip .agy-tabstrip-tabs::-webkit-scrollbar{display:none !important;width:0 !important;height:0 !important;}' +
    'html.csg-platform-mac .agy-tabstrip-wincontrols,html.csg-platform-mac [data-window-controls],html.csg-platform-mac [data-testid^="window-control-"]{display:none !important;}' +
    '[data-csg-sidebar-shell="1"]{padding-left:10px;padding-right:10px;box-sizing:border-box;}' +
    '#csg-ssh-host-bar,#agy-sidebar-profile-bar{align-items:center;padding:7px 10px;box-sizing:border-box;}' +
    '#tabstrip-downloads-btn:hover{background:rgba(255,255,255,0.08) !important;color:#fff !important;}' +
    '@keyframes csgBackdropFadeIn{from{opacity:0;}to{opacity:1;}}' +
    '@keyframes csgBackdropFadeOut{from{opacity:1;}to{opacity:0;}}' +
    '@keyframes csgModalScaleIn{from{opacity:0;transform:translate3d(0,6px,0) scale(0.97);}to{opacity:1;transform:none;}}' +
    '@keyframes csgModalScaleOut{from{opacity:1;transform:none;}to{opacity:0;transform:translate3d(0,4px,0) scale(0.97);}}' +
    '@keyframes csgCtxMenuIn{from{opacity:0;transform:translate3d(0,-4px,0) scale(0.97);}to{opacity:1;transform:none;}}' +
    '#csg-install-modal.animate-backdropFadeIn{animation:csgBackdropFadeIn 160ms cubic-bezier(0.16,1,0.3,1) forwards;}' +
    '#csg-install-modal.is-closing{animation:csgBackdropFadeOut 140ms cubic-bezier(0.16,1,0.3,1) forwards;pointer-events:none;}' +
    '#csg-install-modal .animate-modalScaleIn{animation:csgModalScaleIn 160ms cubic-bezier(0.16,1,0.3,1) forwards;}' +
    '#csg-install-modal .is-closing{animation:csgModalScaleOut 140ms cubic-bezier(0.16,1,0.3,1) forwards;pointer-events:none;}' +
    '#csg-context-menu{transform-origin:top left;animation:csgCtxMenuIn 130ms cubic-bezier(0.16,1,0.3,1) forwards;}' +
    '#csg-context-menu button[role="menuitem"]{transition:background-color 110ms ease,color 110ms ease;}' +
    '#csg-context-menu button[role="menuitem"]:hover,#csg-context-menu button[role="menuitem"]:focus-visible{background:rgba(255,255,255,0.08) !important;outline:none;}' +
    '@media (prefers-reduced-motion:reduce){#csg-install-modal,#csg-install-modal .csg-modal,#csg-context-menu{animation:none !important;}#csg-context-menu button[role="menuitem"]{transition:none !important;}}' +
    '</style>\n';
  const pwaHead =
    (!html.includes('rel="manifest"') ? '<link rel="manifest" href="/manifest.webmanifest" />\n' : "") +
    (!html.includes('name="theme-color"') ? '<meta name="theme-color" content="#05000a" />\n' : "") +
    (!html.includes('name="mobile-web-app-capable"') ? '<meta name="mobile-web-app-capable" content="yes" />\n' : "") +
    (!html.includes('name="apple-mobile-web-app-capable"') ? '<meta name="apple-mobile-web-app-capable" content="yes" />\n' : "") +
    (!html.includes('name="apple-mobile-web-app-title"') ? '<meta name="apple-mobile-web-app-title" content="Darkmatter" />\n' : "") +
    (!html.includes('name="apple-mobile-web-app-status-bar-style"') ? '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />\n' : "") +
    (!html.includes('rel="icon"') ? '<link rel="icon" href="/favicon.ico" sizes="any" />\n' : "") +
    (!html.includes('rel="apple-touch-icon"') ? '<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />\n' : "");
  const headInject =
    pwaHead +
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
  const prewarmTag = buildTabPrewarmInlineTag(activeConvId);
  if (html.includes("</body>")) {
    html = html.replace("</body>", `${prewarmTag}${modTags}\n</body>`);
  } else {
    html = `${html}\n${prewarmTag}${modTags}`;
  }
  return html;
}

const __csgServerDir = path.dirname(fileURLToPath(import.meta.url));
let __csgTabPrewarmSrc = "";
for (const candidate of [
  path.join(__csgServerDir, "src/lib/tab_prewarm.mjs"),
  path.join(__csgServerDir, "../ui/tabs/tab_prewarm.mjs"),
]) {
  try {
    if (fs.existsSync(candidate)) {
      __csgTabPrewarmSrc = fs.readFileSync(candidate, "utf8").replace(/<\/script/gi, "<\\/script");
      break;
    }
  } catch {}
}

function buildTabPrewarmInlineTag(activeConvId) {
  if (!__csgTabPrewarmSrc) return "";
  const safeActive = JSON.stringify(String(activeConvId || "")).replace(/</g, "\\u003c");
  return (
    `<script type="module" id="csg-tab-prewarm-script">\n` +
    `${__csgTabPrewarmSrc}\n` +
    `try {\n` +
    `  const preload = window.__CSG_SSR_PRELOAD__ || {};\n` +
    `  const api = installTabPrewarm(window, { activeConvId: ${safeActive}, pinnedTabs: Array.isArray(preload.pinnedTabs) ? preload.pinnedTabs : [] });\n` +
    `  window.__csgTabPrewarm = api;\n` +
    `  if (api && typeof api.prewarmGlobals === "function") api.prewarmGlobals();\n` +
    `  const syncActiveFromLoc = () => {\n` +
    `    const m = /^\\/c\\/([0-9a-f-]{8,64})$/i.exec(location.pathname || "");\n` +
    `    const cid = m ? m[1] : (new URLSearchParams(location.search || "").get("c") || "");\n` +
    `    if (cid && api && typeof api.setActiveConvId === "function") api.setActiveConvId(cid);\n` +
    `  };\n` +
    `  window.addEventListener("popstate", syncActiveFromLoc, { passive: true });\n` +
    `  if (!window.__csgPrewarmPushWrapped && typeof history.pushState === "function") {\n` +
    `    window.__csgPrewarmPushWrapped = true;\n` +
    `    const origPush = history.pushState.bind(history);\n` +
    `    history.pushState = function (...args) {\n` +
    `      const ret = origPush(...args);\n` +
    `      try { syncActiveFromLoc(); } catch {}\n` +
    `      return ret;\n` +
    `    };\n` +
    `  }\n` +
    `} catch {}\n` +
    `</script>\n`
  );
}

async function fetchAgRealBootHtml(convId = "") {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 5000);
  try {
    const personaUrl = convId
      ? `${ORCH_URL}/_agy/persona/state?conversationId=${encodeURIComponent(convId)}`
      : `${ORCH_URL}/_agy/persona/state`;
    const [mintRes, htmlRes, listRes, personaRes, provRes, sshRes] = await Promise.allSettled([
      orchHttpRequest(`${ORCH_URL}/api/ag/mint`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
        signal: ac.signal,
      }),
      orchHttpRequest(`${ORCH_URL}/__ag/`, {
        method: "GET",
        signal: ac.signal,
      }),
      orchHttpRequest(`${ORCH_URL}/product.v1.ConversationService/ListConversations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
        signal: ac.signal,
      }),
      orchHttpRequest(personaUrl, { method: "GET", signal: ac.signal }),
      orchHttpRequest(`${ORCH_URL}/_agy/providers/state`, { method: "GET", signal: ac.signal }),
      orchHttpRequest(`${ORCH_URL}/api/ssh/hosts`, { method: "GET", signal: ac.signal }),
    ]);
    if (mintRes.status !== "fulfilled" || !mintRes.value.ok) return null;
    if (htmlRes.status !== "fulfilled" || !htmlRes.value.ok) return null;
    const mintJson = mintRes.value.json();
    const token = String(mintJson?.token || "");
    if (!token) return null;
    const rawHtml = htmlRes.value.text();
    if (!rawHtml || !rawHtml.includes("main.js")) return null;

    let conversations = null;
    if (listRes.status === "fulfilled" && listRes.value.ok) {
      try { conversations = scrubPreloadSecrets(listRes.value.json()); } catch {}
    }
    let persona = null;
    if (personaRes.status === "fulfilled" && personaRes.value.ok) {
      try { persona = scrubPreloadSecrets(personaRes.value.json()); } catch {}
    }
    let providers = null;
    if (provRes.status === "fulfilled" && provRes.value.ok) {
      try { providers = scrubPreloadSecrets(provRes.value.json()); } catch {}
    }
    let sshHosts = null;
    if (sshRes.status === "fulfilled" && sshRes.value.ok) {
      try { sshHosts = scrubPreloadSecrets(sshRes.value.json()); } catch {}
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
    const up = await orchHttpRequest(`${ORCH_URL}${url.pathname}${url.search}`, {
      method: req.method,
      headers: fwdHeaders,
      body: reqBody && reqBody.length > 0 ? reqBody : undefined,
      signal: ac.signal,
    });
    const buf = up.buf;
    const outHeaders = {
      ...NO_STORE_HEADERS,
      "Content-Type": up.headers["content-type"] || "application/octet-stream",
      "Content-Length": String(buf.length),
    };
    const setCookies = up.headers["set-cookie"];
    if (Array.isArray(setCookies) && setCookies.length > 0) outHeaders["Set-Cookie"] = setCookies;
    else if (setCookies) outHeaders["Set-Cookie"] = setCookies;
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
        const upstream = await orchHttpRequest(`${ORCH_URL}${url.pathname}${url.search}`, {
          method: req.method,
          headers: fwdHeaders,
          body: reqBody && reqBody.length > 0 ? reqBody : undefined,
          signal: ac.signal,
        });
        if (upstream.status === 200) markOrchHealthy();
        const upstreamBuf = upstream.buf;
        res.writeHead(upstream.status, {
          ...NO_STORE_HEADERS,
          "Content-Type": upstream.headers["content-type"] || "application/json; charset=utf-8",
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
  } catch (_err) {
    if (!res.headersSent) {
      res.writeHead(500, {
        ...NO_STORE_HEADERS,
        "Content-Type": "application/json; charset=utf-8",
      });
      res.end(JSON.stringify({ ok: false, error: "internal_error" }));
    } else {
      try { res.end(); } catch {}
    }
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
    if (!isOriginAllowedForSession(req)) {
      socket.write("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
      socket.destroy();
      return;
    }
    const authenticated = await verifyRequestAuthCached(req);
    if (!authenticated) {
      socket.write("HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n");
      socket.destroy();
      return;
    }
    try { socket.setKeepAlive(true, 15000); socket.setNoDelay(true); socket.setTimeout(0); } catch {}
    const orchU = new URL(ORCH_URL);
    const up = net.connect(Number(orchU.port || 80), orchU.hostname, () => {
      try { up.setKeepAlive(true, 15000); up.setNoDelay(true); up.setTimeout(0); } catch {}
      const cleanHdr = (s) => String(s).replace(/[\r\n]/g, "");
      const lines = [`GET ${cleanHdr(url.pathname + url.search)} HTTP/1.1`];
      lines.push(`Host: ${cleanHdr(orchU.host)}`);
      lines.push(`Origin: http://${cleanHdr(orchU.host)}`);
      for (const [k, v] of Object.entries(req.headers)) {
        const kl = k.toLowerCase();
        if (kl === "host" || kl === "origin") continue;
        const ck = cleanHdr(k);
        if (Array.isArray(v)) {
          for (const item of v) lines.push(`${ck}: ${cleanHdr(item)}`);
        } else if (v !== undefined) {
          lines.push(`${ck}: ${cleanHdr(v)}`);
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
