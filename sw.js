const CACHE_NAME = "humonexus-shell-v3";
const STATIC_ASSETS = [
  "./",
  "index.html",
  "staff.html",
  "respond.html",
  "manifest.webmanifest",
  "static/logo.jpg",
  "static/icon-192.png",
  "static/icon-512.png",
  "static/apple-touch-icon.png",
  "static/humonexus-static-api.js"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.includes("/api/")) {
    return;
  }

  // Network-first so emergency pages and static assets stay fresh across Android, iOS, Windows, and Linux
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(() => caches.match(request))
  );
});
