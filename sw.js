/* Offline cache. build.py stamps VERSION in dist/sw.js on every build. */
const VERSION = "2026-12-07.211305";
const CACHE = "jt-" + VERSION;
const FILES = [
  "./", "index.html", "app.css", "boot.js", "data.enc", "key.json", "print.html", "print.css",
  "vendor/qrcode.js", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png", "icons/maskable-512.png",
  "fonts/karla-latin-400-normal.woff2", "fonts/karla-latin-500-normal.woff2", "fonts/karla-latin-600-normal.woff2",
  "fonts/karla-latin-700-normal.woff2", "fonts/shippori-mincho-latin-500-normal.woff2", "fonts/shippori-mincho-latin-700-normal.woff2",
  "fonts/jetbrains-mono-latin-400-normal.woff2", "fonts/jetbrains-mono-latin-600-normal.woff2"
];

self.addEventListener("install", e => {
  self.skipWaiting(); /* new versions take over at once; app.js reloads on controllerchange */
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, {cache: "reload"})))));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith("jt-") && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("message", e => { if (e.data === "skip") self.skipWaiting(); });
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    caches.match(req, {ignoreSearch: true}).then(hit => {
      if (hit) return hit;
      if (req.mode === "navigate") return caches.match("index.html");
      return fetch(req);
    })
  );
});
