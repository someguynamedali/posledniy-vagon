// Игра открывается и без интернета, и пока бесплатный сервер просыпается. Свежая страница всегда важнее сохранённой:
// сохранённая берётся, только если сеть молчит дольше четырёх секунд или её нет.
const BOX = 'last-wagon';
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(BOX).then(c => Promise.all(['/', '/manifest.webmanifest', '/icon-180.png', '/icon-512.png'].map(u => fetch(u, { cache: 'no-cache' }).then(r => { if (!r.ok) throw Error(u); return c.put(u, r); }))))); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const q = e.request, u = new URL(q.url); if (q.method !== 'GET' || u.origin !== location.origin || !/^\/(index\.html|manifest\.webmanifest|icon-\d+\.png|r\/[0-9a-f]+)?$/.test(u.pathname)) return; const key = u.pathname === '/index.html' || u.pathname.startsWith('/r/') ? '/' : u.pathname;
  const net = fetch(q.mode === 'navigate' ? new Request(key, { cache: 'no-cache' }) : q).then(async r => { if (r.ok) await (await caches.open(BOX)).put(key, r.clone()); return r; }); e.waitUntil(net.catch(() => { }));
  e.respondWith((async () => { const old = await caches.match(key); if (!old) return net; const slow = new Promise(r => setTimeout(r, 4000)); return await Promise.race([net.then(r => r.ok ? r : old, () => old), slow.then(() => old)]); })());
});
