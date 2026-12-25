/*
 * CantSeeGravity PWA Service Worker.
 * Versioned precache for shell + WASM + brand icons so the app boots from cache.
 */

const CACHE_VERSION = "csg-pwa-v3";
const NETWORK_FIRST_PATHS = new Set([
  "/",
  "/index.html",
  "/shell_hydrate.js",
  "/shell_append.css",
  "/csg_runtime.js",
  "/profile_dropdown.js",
  "/manifest.webmanifest"
]);
const PRECACHE_URLS = [
  "/",
  "/index.html",
  "/cantseegravity.wasm",
  "/csg_runtime.js",
  "/shell_append.css",
  "/shell_hydrate.js",
  "/manifest.webmanifest",
  "/favicon.ico",
  "/brand/icons/antigravity-192x192.png",
  "/brand/icons/antigravity-512x512.png",
  "/brand/icons/antigravity-maskable-512x512.png",
  "/brand/icons/apple-touch-icon.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) =>
        Promise.all(
          PRECACHE_URLS.map((url) =>
            cache.add(new Request(url, { cache: "reload" })).catch(() => {})
          )
        )
      )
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
            .filter((k) => k.startsWith("csg-pwa-") && k !== CACHE_VERSION)
            .map((k) => caches.delete(k))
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

  if (NETWORK_FIRST_PATHS.has(url.pathname) || req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((resp) => {
          if (resp && resp.status === 200 && resp.type === "basic") {
            const copy = resp.clone();
            caches.open(CACHE_VERSION).then((c) => c.put(req, copy)).catch(() => {});
          }
          return resp;
        })
        .catch(() => caches.match(req).then((c) => c || caches.match("/") || caches.match("/index.html")))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) {
        return cached;
      }
      return fetch(req)
        .then((resp) => {
          if (resp && resp.status === 200 && resp.type === "basic") {
            const copy = resp.clone();
            caches.open(CACHE_VERSION).then((c) => c.put(req, copy)).catch(() => {});
          }
          return resp;
        })
        .catch(() => {
          if (req.mode === "navigate") {
            return caches.match("/") || caches.match("/index.html");
          }
          return new Response("", { status: 503, statusText: "Offline" });
        });
    })
  );
});
