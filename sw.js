// Guarda la app para que abra aunque no haya cobertura (el mapa y las búsquedas sí necesitan datos).
const V = 'guiapt-v1';
const SHELL = ['./', 'index.html', 'app.js', 'data.js', 'manifest.webmanifest', 'icon.svg',
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css', 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'];

self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  // Teselas del mapa ya vistas: se reutilizan sin conexión.
  if (u.hostname === 'tile.openstreetmap.org') {
    e.respondWith(caches.open(V + '-tiles').then(async c => {
      const hit = await c.match(e.request);
      if (hit) return hit;
      try { const r = await fetch(e.request); if (r.ok) c.put(e.request, r.clone()); return r; } catch (err) { return Response.error(); }
    }));
    return;
  }
  const isShell = u.origin === location.origin || u.hostname === 'unpkg.com';
  if (!isShell) return; // búsquedas y APIs: siempre en red
  // Red primero (para recibir actualizaciones), caché si no hay cobertura.
  e.respondWith(fetch(e.request).then(r => { const cl = r.clone(); caches.open(V).then(c => c.put(e.request, cl)); return r; })
    .catch(() => caches.match(e.request)));
});
