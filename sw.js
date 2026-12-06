// Guarda la app para que abra aunque no haya cobertura (el mapa y las búsquedas sí necesitan datos).
// Con conexión siempre se descarga la versión más reciente (sin caché del navegador).
const V = 'guiapt-v4';
const SHELL = ['./', 'index.html', 'app.js?v=4', 'data.js?v=4', 'explore.js?v=4', 'search.js?v=4', 'icon-192.png', 'manifest.webmanifest', 'icon.svg',
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css', 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V && k !== V + '-tiles' && !k.endsWith('-tiles')).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  // Teselas del mapa ya vistas: se reutilizan sin conexión.
  if (u.hostname === 'tile.openstreetmap.org') {
    e.respondWith(caches.open('guiapt-tiles').then(async c => {
      const hit = await c.match(e.request);
      if (hit) return hit;
      try { const r = await fetch(e.request); if (r.ok) c.put(e.request, r.clone()); return r; } catch (err) { return Response.error(); }
    }));
    return;
  }
  if (u.origin === location.origin) {
    // Red primero, saltándose la caché HTTP; si no hay cobertura, la copia guardada.
    e.respondWith(fetch(e.request, { cache: 'no-store' })
      .then(r => { const cl = r.clone(); caches.open(V).then(c => c.put(e.request, cl)); return r; })
      .catch(() => caches.match(e.request, { ignoreSearch: false }).then(r => r || caches.match('./'))));
    return;
  }
  if (u.hostname === 'unpkg.com') {
    e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(res => { const cl = res.clone(); caches.open(V).then(c => c.put(e.request, cl)); return res; })));
  }
});
