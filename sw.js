// Keeps the app on the phone, so it opens at once and still opens on a bad connection. The page itself is always checked
// for a newer version first; the other files carry a fingerprint in their names, so a kept copy is never out of date.
const KEEP = 'light-card-eed2f4d9', FILES = ["./","app-33UMZ4AQ.js","office-HXJZ4MPD.js","chunk-FZUBUGDR.js","geist-2b6ba283.woff2"];
self.addEventListener('install', (e) => e.waitUntil(caches.open(KEEP).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith('light-card-') && n !== KEEP).map((n) => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const r = e.request, u = new URL(r.url); if (r.method !== 'GET' || u.origin !== location.origin) return;
  if (r.mode === 'navigate') {
    const kept = () => caches.match('./', { ignoreSearch: true });
    e.respondWith((async () => { const net = fetch(r.url, { cache: 'no-cache' }); net.catch(() => {}); const slow = new Promise((ok) => setTimeout(ok, 2500)); try { const a = await Promise.race([net, slow]); if (a && a.ok) return a; } catch {} return (await kept()) || net; })());
  } else e.respondWith(caches.match(r).then((a) => a || fetch(r)));
});
