/*
 * Darkmatter PWA Service Worker (web/ui/pwa/sw.js)
 * - Strictly zero caching for HTML navigations (/, /index.html, /c/*, /?c=*),
 *   document requests, /api/*, /_ssr/*, /v1/*, /sandbox/*, or any response
 *   marked Cache-Control: no-store / private, Set-Cookie, or
 *   Vary: Cookie / Authorization.
 * - Cache-first ONLY for static immutable content-hashed assets
 *   (/assets/...<sha8>..., /assets/fonts/*, /pwa/icons/*, /favicon.ico,
 *   /apple-touch-icon.png).
 * - Network-first (cache: "no-store") for ALL unhashed .js, .mjs, .css, and
 *   .wasm routes (/cantseegravity.wasm, /shell_hydrate.js, /shell_append.css,
 *   /csg_runtime.js, /ui/ JS and CSS) so deploys take effect immediately with
 *   zero stale UI.
 */

const CSG_CACHE_NAME = "csg-pwa-v8";

const CSG_PRECACHE_URLS = [
  "/cantseegravity.wasm",
  "/csg_hot.wasm",
  "/brand/svg/darkmatter-logo.svg",
  "/manifest.webmanifest",
  "/favicon.ico",
  "/apple-touch-icon.png",
  "/pwa/icons/icon-192x192.png",
  "/pwa/icons/icon-512x512.png",
  "/pwa/icons/icon-maskable-192x192.png",
  "/pwa/icons/icon-maskable-512x512.png",
  "/pwa/icons/favicon-32x32.png",
  "/pwa/icons/install-glyph.svg"
];

const CSG_HASHED_ASSET_RE = /\.[0-9a-f]{8}\.(css|js|svg|png|woff2|wasm)$/i;
const CSG_MUTABLE_ASSET_RE = /\.(js|mjs|css|wasm)$/i;

function normalizePathname(rawPathname) {
  let p = String(rawPathname || "/");
  try {
    p = decodeURIComponent(p);
  } catch (_) {
    /* Keep raw pathname if percent-encoding is malformed. */
  }
  return p.replace(/^\/+/, "/").replace(/\/{2,}/g, "/");
}

function isImmutableAsset(pathname) {
  const p = normalizePathname(pathname);
  if (p.startsWith("/ui/")) return false;
  if (CSG_HASHED_ASSET_RE.test(p)) return true;
  if (p.startsWith("/assets/fonts/")) return true;
  if (p.startsWith("/pwa/icons/")) return true;
  if (p === "/favicon.ico" || p === "/apple-touch-icon.png") return true;
  return false;
}

function isSensitiveOrDocumentRequest(req, url) {
  if (req.mode === "navigate" || req.destination === "document") return true;
  const p = normalizePathname(url.pathname);
  if (p === "/" || p === "/index.html" || p.startsWith("/c/") || p.endsWith(".html")) return true;
  if (
    p.startsWith("/api/") ||
    p.startsWith("/_ssr/") ||
    p === "/_ssr" ||
    p.startsWith("/v1/") ||
    p.startsWith("/sandbox/")
  ) return true;
  const accept = (req.headers.get("accept") || "").toLowerCase();
  if (accept.includes("text/html")) return true;
  return false;
}

function isResponseCacheable(resp) {
  if (!resp || !resp.ok || resp.type !== "basic") return false;
  const cc = (resp.headers.get("cache-control") || "").toLowerCase();
  if (cc.includes("no-store") || cc.includes("private")) return false;
  if (resp.headers.has("set-cookie")) return false;
  const vary = (resp.headers.get("vary") || "").toLowerCase();
  if (/\b(cookie|authorization)\b/.test(vary)) return false;
  const ct = (resp.headers.get("content-type") || "").toLowerCase();
  if (ct.includes("text/html")) return false;
  return true;
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CSG_CACHE_NAME)
      .then(async (cache) => {
        await Promise.all(
          CSG_PRECACHE_URLS.map(async (url) => {
            try {
              const resp = await fetch(url, { cache: "no-store" });
              if (isResponseCacheable(resp)) {
                await cache.put(url, resp);
              }
            } catch (_) {
              /* Skip optional assets not present in minimal builds. */
            }
          })
        );
      })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CSG_CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const normalizedPath = normalizePathname(url.pathname);

  /* Strictly network-only for HTML navigations, documents, /api/*, /_ssr/*, /v1/*, /sandbox/*. */
  if (isSensitiveOrDocumentRequest(req, url)) return;

  /* Cache-first ONLY for static immutable content-hashed assets, fonts, and icons. */
  if (isImmutableAsset(normalizedPath)) {
    event.respondWith(
      caches.open(CSG_CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(req, { ignoreSearch: false });
        if (cached) return cached;
        try {
          const resp = await fetch(req);
          if (isResponseCacheable(resp)) {
            cache.put(req, resp.clone()).catch(() => {});
          }
          return resp;
        } catch (_) {
          return new Response("", {
            status: 503,
            statusText: "Offline"
          });
        }
      })
    );
    return;
  }

  /* Network-first (no-store revalidation) for all unhashed .js/.mjs/.css/.wasm routes. */
  if (CSG_MUTABLE_ASSET_RE.test(normalizedPath)) {
    event.respondWith(
      fetch(req, { cache: "no-store" })
        .then((resp) => {
          if (isResponseCacheable(resp)) {
            const copy = resp.clone();
            caches.open(CSG_CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return resp;
        })
        .catch(async () => {
          const cache = await caches.open(CSG_CACHE_NAME);
          const cached = await cache.match(req, { ignoreSearch: false });
          if (cached) return cached;
          return new Response("", {
            status: 503,
            statusText: "Offline"
          });
        })
    );
    return;
  }

  /* Network-only for all other routes. */
});
