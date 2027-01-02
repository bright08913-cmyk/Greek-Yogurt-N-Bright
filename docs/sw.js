const CACHE = 'bright-greek-v3';
self.addEventListener('install', e => { self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(['./', 'index.html', 'manifest.webmanifest', 'icon-192.png']))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
  .then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); return r; })
    .catch(() => caches.match(e.request)));
});
// "the shop is open": every push must show something, whatever arrives
self.addEventListener('push', e => { let m = {}; try { m = e.data ? e.data.json() : {}; } catch (x) {}
  e.waitUntil(self.registration.showNotification(String(m && m.title || 'Greek Nong Bright'), { body: String(m && m.body || 'ร้านมีข่าวมาบอก แตะดูได้เลย'), icon: 'icon-192.png', badge: 'badge-96.png', tag: 'shop-open', renotify: true, lang: 'th' })); });
// a tap opens the shop, or brings the open one to the front (not the shop's own Live page or the UAT pages next to it)
self.addEventListener('notificationclick', e => { e.notification.close(); const home = new URL(self.registration.scope).pathname;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(l => { const w = l.find(c => { const p = new URL(c.url).pathname; return p === home || p === home + 'index.html'; }); return w && w.focus ? w.focus() : self.clients.openWindow(self.registration.scope); })); });
