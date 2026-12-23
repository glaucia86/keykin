// Only same-origin packaged assets are eligible. Neither GET query strings,
// fragments, files, external lookups nor reader messages become cache keys.
const prefix = 'keykin-static:' + self.registration.scope + ':';
const version = prefix + 'ad949882ac972847';
const shell = new Set(["./", "studio/", "manifest.json", "art/social.jpg", "art/hero.webp", "art/hero-576.webp", "art/book.webp", "art/cap1.webp", "art/cap2.webp", "art/cap3.webp", "art/pal0.webp", "art/pal1.webp", "art/pal2.webp", "art/pal3.webp", "art/pal4.webp", "art/pal5.webp", "static/app.css", "static/engine.js", "static/app.js", "static/export.js", "static/isolate.html", "static/bridge.js", "static/bricolagegrotesque800.woff2", "static/dmsans400.woff2", "static/dmsans700.woff2", "static/spacemono400.woff2", "static/Serif.ttf", "static/Italic.ttf", "icons/apple-touch-icon.png", "icons/favicon.png", "icons/icon-192.png", "icons/icon-512.png", "icons/maskable-512.png"].map(path => new URL(path, self.registration.scope).href));
self.addEventListener('install', event => {
  event.waitUntil(caches.open(version).then(cache => cache.addAll(
    Array.from(shell, url => new Request(url, {cache:'reload', credentials:'same-origin'}))
  )));
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(prefix) && key !== version) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  url.search = '';
  url.hash = '';
  if (url.pathname.endsWith('/index.html')) url.pathname=url.pathname.slice(0,-10);
  if (!shell.has(url.href)) return;
  event.respondWith(caches.open(version).then(async cache =>
    (await cache.match(url.href)) || fetch(event.request)
  ));
});
