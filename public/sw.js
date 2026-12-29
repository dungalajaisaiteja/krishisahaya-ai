const STATIC_CACHE = "krishisahaya-static-v1";
const ADVISORY_CACHE = "krishisahaya-advisories-v1";
const PRECACHE_URLS = ["/", "/offline", "/manifest.json", "/icons/icon.svg"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) => cache.addAll(PRECACHE_URLS)).catch(() => undefined),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== STATIC_CACHE && k !== ADVISORY_CACHE)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Network-first cache for last-viewed advisories and plots
  if (url.pathname.startsWith("/api/advisories/") || url.pathname === "/api/plots") {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(ADVISORY_CACHE).then((cache) => cache.put(request, copy)).catch(() => undefined);
          }
          return res;
        })
        .catch(() => caches.match(request).then((hit) => hit || new Response(JSON.stringify({ error: { code: "OFFLINE", message: "Offline and not cached" } }), { status: 503, headers: { "Content-Type": "application/json" } }))),
    );
    return;
  }

  // Skip caching mutating or live health endpoints
  if (url.pathname.startsWith("/api/")) return;

  // Stale-while-revalidate for static pages/assets, offline fallback on navigation
  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(STATIC_CACHE).then((cache) => cache.put(request, copy)).catch(() => undefined);
          }
          return res;
        })
        .catch(() => {
          if (request.mode === "navigate") {
            return caches.match("/offline").then((off) => off || cached);
          }
          return cached;
        });
      return cached || networkFetch;
    }),
  );
});
