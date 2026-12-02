// Minimal installability service worker: never caches APIs, Supabase, auth callbacks, or media streams.
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});
