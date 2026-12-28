import crypto from "node:crypto";
import http from "node:http";
import {
  NO_STORE_HEADERS,
  fetchSsrState,
  injectSsrIntoShellHtml,
  mintSsrSessionCookie,
  parseLastConvCookie,
  verifyRequestAuth,
} from "./src/lib/ssr_state.mjs";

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

    const isWriteApiProxy =
      (req.method === "GET" || req.method === "PUT" || req.method === "POST") &&
      (url.pathname === "/api/providers" ||
        url.pathname.startsWith("/api/providers/") ||
        url.pathname === "/api/prompts" ||
        url.pathname.startsWith("/api/prompts/"));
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
        url.pathname === "/api/overview");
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

server.listen(PORT, HOST, () => {
  process.stderr.write(`csg_astro_ssr listening on http://${HOST}:${PORT} (orch=${ORCH_URL})\n`);
});
