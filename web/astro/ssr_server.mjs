import http from "node:http";
import {
  NO_STORE_HEADERS,
  fetchSsrState,
  injectSsrIntoShellHtml,
  parseLastConvCookie,
  verifyRequestAuth,
} from "./src/lib/ssr_state.mjs";

const PORT = Number(process.env.PORT || process.env.CSG_SSR_PORT || 23104);
const HOST = process.env.HOST || process.env.CSG_SSR_HOST || "127.0.0.1";
const ORCH_URL = process.env.CSG_ORCH_URL || "http://127.0.0.1:23103";
const AUTH_VERIFY_URL = process.env.CSG_AUTH_VERIFY_URL || ORCH_URL;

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

    if (
      (req.method === "GET" || req.method === "HEAD") &&
      (url.pathname === "/" || url.pathname === "/index.html" || url.pathname.startsWith("/c/"))
    ) {
      let convId = url.searchParams.get("c") || "";
      if (!convId && url.pathname.startsWith("/c/")) {
        convId = decodeURIComponent(url.pathname.slice(3).split("/")[0] || "");
      }
      const authenticated = await verifyRequestAuth(req, AUTH_VERIFY_URL);
      const lastConvCookie = authenticated ? parseLastConvCookie(req) : "";
      const state = await fetchSsrState(convId, ORCH_URL, {
        authenticated,
        lastConvCookie,
        headers: req.headers,
      });
      const html = injectSsrIntoShellHtml(state);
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
