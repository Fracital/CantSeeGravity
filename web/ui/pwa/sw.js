/*
 * Antigravity PWA Service Worker (web/ui/pwa/sw.js)
 * - Versioned precache of the shell, runtime, WASM core, snow/frost engine, and PWA icons.
 * - Network-first (with cache fallback offline) for navigations and mutable unhashed shell
 *   assets (/shell_hydrate.js, /csg_runtime.js, /shell_append.css, /profile_dropdown.js,
 *   /holiday_snow.js, /cantseegravity.wasm, /manifest.webmanifest) so deploys take effect
 *   immediately without serving stale pre-deploy scripts.
 * - Cache-first for immutable content-hashed assets (/assets/...<hash>..., /assets/fonts/...)
 *   and static PWA icons (/pwa/icons/*, /favicon.ico, /apple-touch-icon.png).
 */

const CSG_CACHE_NAME = "csg-pwa-v3";

const CSG_PRECACHE_URLS = [
  "/",
  "/index.html",
  "/shell_append.css",
  "/shell_hydrate.js",
  "/styles.css",
  "/csg_runtime.js",
  "/cantseegravity.wasm",
  "/holiday_snow.js",
  "/profile_dropdown.js",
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

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CSG_CACHE_NAME)
      .then(async (cache) => {
        await Promise.all(
          CSG_PRECACHE_URLS.map(async (url) => {
            try {
              const resp = await fetch(url, { cache: "no-cache" });
              if (resp && resp.ok) {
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
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/sandbox/")) return;

  /* Network-first for document navigations, with cached shell fallback offline. */
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((resp) => {
          if (resp && resp.ok) {
            const clone = resp.clone();
            caches.open(CSG_CACHE_NAME).then((c) => c.put("/", clone)).catch(() => {});
          }
          return resp;
        })
        .catch(async () => {
          const cache = await caches.open(CSG_CACHE_NAME);
          return (await cache.match("/")) || (await cache.match("/index.html"));
        })
    );
    return;
  }

  /* Cache-first only for immutable content-hashed assets, fonts, and static PWA icons. */
  if (isImmutableAsset(url.pathname)) {
    event.respondWith(
      caches.open(CSG_CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(req, { ignoreSearch: false });
        if (cached) return cached;
        const resp = await fetch(req);
        if (resp && resp.ok && resp.type === "basic") {
          cache.put(req, resp.clone()).catch(() => {});
        }
        return resp;
      })
    );
    return;
  }

  /* Network-first (with cache fallback offline) for mutable unhashed app shell scripts/CSS/WASM. */
  event.respondWith(
    fetch(req, { cache: "no-cache" })
      .then((resp) => {
        if (resp && resp.ok && resp.type === "basic") {
          const clone = resp.clone();
          caches.open(CSG_CACHE_NAME).then((c) => c.put(req, clone)).catch(() => {});
        }
        return resp;
      })
      .catch(async () => {
        const cache = await caches.open(CSG_CACHE_NAME);
        return cache.match(req, { ignoreSearch: false });
      })
  );
});
