/*
 * Antigravity PWA Service Worker (web/ui/pwa/sw.js)
 * - Strictly zero caching for HTML navigations (/, /index.html, /c/*, /?c=*),
 *   document requests, /api/*, /v1/*, /sandbox/*, or any response marked
 *   Cache-Control: no-store / private.
 * - Cache-first ONLY for static immutable versioned assets
 *   (/assets/...<sha8>..., /assets/fonts/*, /pwa/icons/*, /favicon.ico,
 *   /apple-touch-icon.png).
 */

const CSG_CACHE_NAME = "csg-pwa-v3";

const CSG_PRECACHE_URLS = [
  "/cantseegravity.wasm",
  "/holiday_snow.js",
  "/pwa/pwa_install.js",
  "/pwa/pwa_install.css",
  "/assets/css/first-paint.css",
  "/assets/css/jetbox.css",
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

const CSG_HASHED_ASSET_RE = /\.[0-9a-f]{8}\.(css|js|svg|png|woff2)$/i;

function isImmutableAsset(pathname) {
  if (CSG_HASHED_ASSET_RE.test(pathname)) return true;
  if (pathname.startsWith("/assets/fonts/")) return true;
  if (pathname.startsWith("/pwa/icons/")) return true;
  if (pathname === "/favicon.ico" || pathname === "/apple-touch-icon.png") return true;
  return false;
}

function isSensitiveOrDocumentRequest(req, url) {
  if (req.mode === "navigate" || req.destination === "document") return true;
  const p = url.pathname;
  if (p === "/" || p === "/index.html" || p.startsWith("/c/") || p.endsWith(".html")) return true;
  if (p.startsWith("/api/") || p.startsWith("/v1/") || p.startsWith("/sandbox/")) return true;
  const accept = (req.headers.get("accept") || "").toLowerCase();
  if (accept.includes("text/html")) return true;
  return false;
}

function isResponseCacheable(resp) {
  if (!resp || !resp.ok || resp.type !== "basic") return false;
  const cc = (resp.headers.get("cache-control") || "").toLowerCase();
  if (cc.includes("no-store") || cc.includes("private")) return false;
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
              const resp = await fetch(url, { cache: "no-cache" });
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
            .filter((key) => key.startsWith("csg-pwa-") && key !== CSG_CACHE_NAME)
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

  /* Strictly network-only for HTML navigations, documents, /api/*, /v1/*, /sandbox/*. */
  if (isSensitiveOrDocumentRequest(req, url)) return;

  /* Cache-first ONLY for static immutable content-hashed assets, fonts, and PWA icons. */
  if (isImmutableAsset(url.pathname)) {
    event.respondWith(
      caches.open(CSG_CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(req, { ignoreSearch: false });
        if (cached) return cached;
        const resp = await fetch(req);
        if (isResponseCacheable(resp)) {
          cache.put(req, resp.clone()).catch(() => {});
        }
        return resp;
      })
    );
    return;
  }

  /* Network-only for all other unhashed/mutable routes. */
});
