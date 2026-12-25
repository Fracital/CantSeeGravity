// Antigravity PWA service worker: versioned precache of shell, runtime, and WASM core.
const CSG_CACHE_NAME = "csg-pwa-v1";
const CSG_PRECACHE_URLS = [
  "/",
  "/index.html",
  "/cantseegravity.wasm",
  "/csg_runtime.js",
  "/shell_hydrate.js",
  "/shell_append.css",
  "/styles.css",
  "/holiday_snow.js",
  "/manifest.webmanifest",
  "/favicon.ico",
  "/apple-touch-icon.png",
  "/brand/icons/antigravity-192x192.png",
  "/brand/icons/antigravity-512x512.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CSG_CACHE_NAME).then(async (cache) => {
      await Promise.all(
        CSG_PRECACHE_URLS.map(async (url) => {
          try {
            const resp = await fetch(url, { cache: "no-cache" });
            if (resp && resp.ok) {
              await cache.put(url, resp);
            }
          } catch (_) {
            // Skip optional assets that are not present in minimal builds.
          }
        })
      );
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key.startsWith("csg-pwa-") && key !== CSG_CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/sandbox/")) return;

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
        .catch(() => caches.match("/") || caches.match("/index.html"))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((cached) => {
      const networkFetch = fetch(req)
        .then((resp) => {
          if (resp && resp.ok && resp.type === "basic") {
            const clone = resp.clone();
            caches.open(CSG_CACHE_NAME).then((c) => c.put(req, clone)).catch(() => {});
          }
          return resp;
        })
        .catch(() => cached);
      return cached || networkFetch;
    })
  );
});
