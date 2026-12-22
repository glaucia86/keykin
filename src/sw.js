// Only same-origin packaged assets are eligible. Neither GET query strings,
// fragments, files, external lookups nor reader messages become cache keys.
const prefix = 'keykin-static:' + self.registration.scope + ':';
const version = prefix + '__VERSION__';
const shell = new Set(__SHELL__.map(path => new URL(path, self.registration.scope).href));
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
