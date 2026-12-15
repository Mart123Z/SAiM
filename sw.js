/* SAiM : marche aussi hors ligne pour relire l'historique et chercher dans les cours.
   Réseau d'abord (mises à jour prises tout de suite) ; sans réseau, la copie en cache.
   Les appels aux IA et à Firebase ne sont jamais mis en cache. */
const CACHE = "saim-v19";
const SHELL = ["./", "index.html", "app.css?v=10", "config.js?v=1", "js/main.js?v=11", "js/connexion.js?v=1", "js/sam.js?v=2", "js/providers.js", "js/store.js", "js/kb.js",
  "js/prompt.js", "js/render.js", "js/voice.js?v=2", "js/cloud.js", "js/attach.js", "manifest.webmanifest", "icons/icon.svg", "icons/icon-192.png",
  "vendor/katex/katex.min.css", "vendor/katex/katex.min.js", "vendor/marked.min.js", "vendor/purify.min.js", "vendor/world.json", "data/catalog.json"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const same = url.origin === self.location.origin;
  const fb = url.hostname === "www.gstatic.com" && url.pathname.startsWith("/firebasejs/");
  if (!same && !fb) return;
  e.respondWith(fetch(req).then(res => {
    if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match(req).then(r => r || (req.mode === "navigate" ? caches.match("index.html") : Response.error()))));
});
