// Raseed service worker: the app, its model and libraries work with no data connection once loaded.
const CACHE = "raseed-v98";
const SHELL = ["/app/", "/app/app.js", "/app/voice.js", "/app/manifest.webmanifest", "/app/icon.svg", "/app/icon-192.png", "/shared/core.js", "/shared/xrf.js",
  "/shared/raseed.css", "/vendor/ort.wasm.min.js", "/vendor/ort-wasm-simd-threaded.wasm", "/vendor/ort-wasm-simd-threaded.mjs",
  "/vendor/qrcode.js", "/vendor/jsQR.js", "/app/model/reader_int8.onnx"];   // jsQR: scanning a release code offline (7 Dec)
// cache: "reload" fetches every file fresh from the server, so a new version never stores a copy the browser kept
self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting())));
// only Raseed's own older caches go: on GitHub Pages other sites share this address, and theirs aren't ours to clear
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("raseed-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  if (u.pathname.startsWith("/api/")) return;   // the app handles offline API calls itself
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request).then((r) => {
    if (r.ok && (u.origin === location.origin || u.hostname.endsWith("gstatic.com") || u.hostname.endsWith("googleapis.com"))) {
      const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy));
    }
    return r;
  })));
});
