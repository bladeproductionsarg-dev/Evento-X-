const CACHE = "evento-x-v11";
const ASSETS = [
  "./",
  "./index.html",
  "./styles.css",
  "./streak.css",
  "./v5.css",
  "./v6.css",
  "./v7.css",
  "./assets/vendor/leaflet.css",
  "./app.js",
  "./model.js",
  "./streak.js",
  "./library.js",
  "./manifest.webmanifest",
  "./assets/icon.svg",
  "./assets/icon-192.png",
  "./assets/icon-512.png",
  "./assets/fonts/manrope-latin.woff2",
];
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting()),
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith("evento-x-") && key !== CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  const root = new URL("./", self.location.href);
  const allowed = ASSETS.map((path) => new URL(path, root).pathname);
  if (
    event.request.method !== "GET" ||
    url.origin !== root.origin ||
    !allowed.includes(url.pathname)
  )
    return;
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          event.waitUntil(
            caches.open(CACHE).then((cache) => cache.put(event.request, copy)),
          );
        }
        return response;
      })
      .catch(() => caches.match(event.request)),
  );
});
