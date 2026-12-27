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
      let orchOk = false;
      for (let attempt = 0; attempt < 2 && !orchOk; attempt++) {
        const ac = new AbortController();
        const timer = setTimeout(() => ac.abort(), 5000);
        try {
          const r = await fetch(`${ORCH_URL}/api/remote/info`, { method: "GET", signal: ac.signal });
          orchOk = r.status === 200;
        } catch (err) {
          orchOk = false;
          const code = String(err?.cause?.code || err?.code || "");
          if (attempt === 0 && (code === "ECONNREFUSED" || code === "ECONNRESET" || /ECONNREFUSED|ECONNRESET/i.test(String(err?.message || "")))) {
            clearTimeout(timer);
            await new Promise((r) => setTimeout(r, 50));
            continue;
          }
        } finally {
          clearTimeout(timer);
        }
        if (!orchOk && attempt === 0) {
          await new Promise((r) => setTimeout(r, 50));
        }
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
        url.pathname === "/api/projects");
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
