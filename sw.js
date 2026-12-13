// SA TV service worker: makes the app installable and opens it from the phone's cache when the internet is slow or off.
const CACHE = 'satv-shell-v3', LIB = 'satv-lib-v1', IMG = 'satv-img-v1';
const SHELL = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png'];

// each file is added on its own, so one missing icon does not stop the rest
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => Promise.allSettled(SHELL.map(u => c.add(new Request(u, { cache: 'reload' })))))); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => ![CACHE, LIB, IMG].includes(x)).map(x => caches.delete(x)))).then(() => self.clients.claim())); });

async function put(name, req, res, max) {
  const c = await caches.open(name); await c.put(req, res);
  if (max) { const k = await c.keys(); for (let i = 0; i < k.length - max; i++) await c.delete(k[i]); }
}
// fetch from the network and keep a copy of good answers
function keep(e, name, req, max) {
  return fetch(req).then(r => { if (r.ok || r.type === 'opaque') e.waitUntil(put(name, req, r.clone(), max).catch(() => {})); return r; });
}

self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.origin === location.origin) {
    const page = req.mode === 'navigate', shell = page || SHELL.some(s => new URL(s, self.registration.scope).pathname === u.pathname);
    const net = keep(e, CACHE, req);
    const saved = () => caches.match(req, { ignoreSearch: page });
    if (shell) { // show the saved copy at once, update it in the background for next time
      e.respondWith(saved().then(hit => { if (hit) { e.waitUntil(net.catch(() => {})); return hit; } return net; }));
    } else e.respondWith(net.catch(saved));
  } else if (/^https:\/\/(www\.gstatic\.com\/firebasejs|cdnjs\.cloudflare\.com)\//.test(req.url)) {
    e.respondWith(caches.match(req).then(hit => hit || keep(e, LIB, req)));
  } else if (u.hostname === 'image.tmdb.org') {
    e.respondWith(caches.match(req).then(hit => hit || keep(e, IMG, req, 60)));
  }
  // streams, playlists and APIs always go straight to the network
});

// notification-ൽ തൊട്ടാൽ ആപ്പ് തുറക്കും
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) if (c.url.startsWith(self.registration.scope) && 'focus' in c) return c.focus();
    return self.clients.openWindow((e.notification.data && e.notification.data.url) || './');
  }));
});
