'use strict';
/* Guía Portugal: mapa, ruta, sitios cercanos y transporte. Todo se guarda en el propio móvil (localStorage). */

const KEY = 'guiaPT.v1';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const enc = encodeURIComponent;
const CM_ZONES = ['lisboa', 'belem', 'sintra', 'cascais']; // zonas donde Citymapper es útil (área de Lisboa)

/* ---------- Estado ---------- */
let state = load();
let pos = state.lastPos || null; // {lat,lng,acc,t}
let gpsLive = false;

function load() {
  let s;
  try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) { s = null; }
  s = s || { items: {}, order: [], zone: 'all', mode: 'walk' };
  for (const [id, name, zone, cat, lat, lng, tip, min] of SEED) {
    const cur = s.items[id];
    s.items[id] = Object.assign({ inRoute: false, visited: false, note: '' }, cur || {}, { id, name, zone, cat, lat, lng, tip, min, custom: false });
  }
  for (const it of Object.values(s.items)) if (it.custom && !ZONES[it.zone]) ensureOtros();
  s.order = (s.order || []).filter(id => s.items[id] && s.items[id].inRoute);
  return s;
}
function save() { localStorage.setItem(KEY, JSON.stringify(state)); }
function ensureOtros() { if (!ZONES.otros) ZONES.otros = { name: 'Otros sitios', c: [39.5, -8.8], z: 8, car: true, how: 'Sitios que has añadido fuera de las zonas de la guía.' }; }

/* ---------- Utilidades ---------- */
function km(a, b) {
  const R = 6371, r = x => x * Math.PI / 180;
  const dLa = r(b.lat - a.lat), dLo = r(b.lng - a.lng);
  const h = Math.sin(dLa / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLo / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
function fmtKm(d) { return d < 1 ? Math.round(d * 1000 / 10) * 10 + ' m' : d.toFixed(d < 10 ? 1 : 0).replace('.', ',') + ' km'; }
function fmtMin(m) { m = Math.round(m); return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0'); }
function legText(d) {
  if (state.mode === 'car') { const road = d * 1.35; return `≈ ${fmtKm(road)} · ${fmtMin(road / (road < 6 ? 22 : 70) * 60)} en coche`; }
  const walk = d * 1.3, mins = walk / 4.5 * 60;
  return walk > 1.8 ? `≈ ${fmtKm(walk)} · mejor en transporte (a pie ${fmtMin(mins)})` : `≈ ${fmtKm(walk)} · ${fmtMin(mins)} a pie`;
}
function nearestZone(p) {
  let best = null, bd = 1e9;
  for (const [k, z] of Object.entries(ZONES)) { if (k === 'otros') continue; const d = km(p, { lat: z.c[0], lng: z.c[1] }); if (d < bd) { bd = d; best = k; } }
  if (bd > 25) { ensureOtros(); return 'otros'; }
  return best;
}
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), 2200); }
const inZone = it => state.zone === 'all' || it.zone === state.zone;
const here = () => pos || (map ? { lat: map.getCenter().lat, lng: map.getCenter().lng } : null);

/* ---------- Enlaces de navegación ---------- */
function linksFor(p, name, zone) {
  const L = [];
  const car = state.mode === 'car';
  if (!car && (!zone || CM_ZONES.includes(zone))) {
    let u = `https://citymapper.com/directions?endcoord=${p.lat},${p.lng}&endname=${enc(name)}`;
    if (pos) u += `&startcoord=${pos.lat},${pos.lng}`;
    L.push(`<a class="b cm" href="${u}" target="_blank" rel="noopener">🟢 Citymapper</a>`);
  }
  if (car) {
    L.push(`<a class="b p" href="https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}&travelmode=driving" target="_blank" rel="noopener">🚗 Google Maps</a>`);
    L.push(`<a class="b" href="https://waze.com/ul?ll=${p.lat},${p.lng}&navigate=yes" target="_blank" rel="noopener">Waze</a>`);
  } else {
    L.push(`<a class="b" href="https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}&travelmode=transit" target="_blank" rel="noopener">🚇 Maps</a>`);
    L.push(`<a class="b" href="https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}&travelmode=walking" target="_blank" rel="noopener">🚶 A pie</a>`);
  }
  return L.join('');
}

// Opiniones de otros viajeros: búsqueda del sitio en Google Maps (muestra puntuación y reseñas).
function reviewsLink(name, p) {
  return `<a class="b" href="https://www.google.com/maps/search/?api=1&query=${enc(name)}" target="_blank" rel="noopener">⭐ Opiniones</a>`;
}
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/* ---------- Ruta ---------- */
function routeList(zone = state.zone) {
  return state.order.map(id => state.items[id]).filter(it => it && it.inRoute && (zone === 'all' || it.zone === zone));
}
function optimizeGroup(list, start) {
  // vecino más cercano + mejora 2-opt (ruta abierta)
  const rest = list.slice(), out = [];
  let cur = start || rest[0];
  while (rest.length) {
    let bi = 0, bd = 1e9;
    rest.forEach((it, i) => { const d = km(cur, it); if (d < bd) { bd = d; bi = i; } });
    cur = rest.splice(bi, 1)[0]; out.push(cur);
  }
  const pts = start ? [start, ...out] : out;
  const off = start ? 1 : 0;
  let improved = true, guard = 0;
  while (improved && guard++ < 50) {
    improved = false;
    for (let i = off; i < pts.length - 1; i++) for (let k = i + 1; k < pts.length; k++) {
      const a = pts[i - 1], b = pts[i], c = pts[k], d = pts[k + 1];
      const before = (a ? km(a, b) : 0) + (d ? km(c, d) : 0);
      const after = (a ? km(a, c) : 0) + (d ? km(b, d) : 0);
      if (after + 1e-9 < before) { pts.splice(i, k - i + 1, ...pts.slice(i, k + 1).reverse()); improved = true; }
    }
  }
  return pts.slice(off);
}
function optimize(zone = state.zone) {
  const sel = routeList(zone);
  if (!sel.length) return;
  const pend = sel.filter(i => !i.visited), done = sel.filter(i => i.visited);
  const start = pos || null;
  let ordered = [];
  if (zone === 'all') {
    const groups = {};
    pend.forEach(it => (groups[it.zone] = groups[it.zone] || []).push(it));
    let cur = start;
    const keys = Object.keys(groups);
    while (keys.length) {
      let bk = 0, bd = 1e9;
      keys.forEach((k, i) => { const d = cur ? Math.min(...groups[k].map(it => km(cur, it))) : i; if (d < bd) { bd = d; bk = i; } });
      const k = keys.splice(bk, 1)[0];
      const g = optimizeGroup(groups[k], cur);
      ordered.push(...g); cur = g[g.length - 1];
    }
  } else ordered = optimizeGroup(pend, start);
  const ids = new Set(sel.map(i => i.id));
  state.order = state.order.filter(id => !ids.has(id)).concat(ordered.map(i => i.id), done.map(i => i.id));
  save();
}
function addToRoute(id) {
  const it = state.items[id]; if (!it) return;
  it.inRoute = true; it.visited = false;
  if (!state.order.includes(id)) state.order.push(id);
  optimize(state.zone === 'all' ? 'all' : it.zone);
  save(); renderAll(); toast('Añadido a tu ruta');
}
/* Comenzar ruta: ordena tus sitios por el camino más corto desde donde estás, los numera y te lleva al primero. */
function startRoute() {
  if (!routeList().some(i => !i.visited)) return toast('Añade primero sitios a tu ruta (botón ➕ en cada sitio)');
  optimize(state.zone);
  state.routeOn = true; save();
  const pend = routeList().filter(i => !i.visited);
  show('map'); renderMap();
  const b = L.latLngBounds(pend.map(i => [i.lat, i.lng])); if (pos) b.extend([pos.lat, pos.lng]);
  setTimeout(() => { map.fitBounds(b, { padding: [50, 50], maxZoom: 16 }); openSheet(pend[0].id); }, 80);
  toast(`▶️ ${pend.length} paradas en orden${pos ? ' desde tu posición' : ''}. Empieza por: ${pend[0].name}`);
}
// Con la ruta en marcha, al llegar (a menos de 40 m) a la siguiente parada se marca como visitada.
function routeCheck() {
  if (!state.routeOn || !pos) return;
  const nx = routeList().find(i => !i.visited); if (!nx) { state.routeOn = false; save(); return; }
  if (km(pos, nx) < 0.04) {
    nx.visited = true; save(); renderAll(); navigator.vibrate?.(200);
    const after = routeList().find(i => !i.visited);
    toast(after ? `✅ ${nx.name}. Siguiente: ${after.name}` : '🎉 ¡Ruta terminada!');
    if (after) openSheet(after.id); else state.routeOn = false;
  }
}
function removeFromRoute(id) { const it = state.items[id]; it.inRoute = false; state.order = state.order.filter(x => x !== id); save(); renderAll(); }
function toggleVisited(id) { const it = state.items[id]; it.visited = !it.visited; if (it.visited) optimize(state.zone === 'all' ? 'all' : it.zone); save(); renderAll(); }

function addCustom(p, name, cat = 'mio', extra = {}) {
  const id = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  state.items[id] = Object.assign({ id, name, zone: nearestZone(p), cat, lat: +p.lat, lng: +p.lng, tip: '', min: 30, custom: true, inRoute: false, visited: false, note: '' }, extra);
  save(); fillZones(); return id;
}

/* ---------- Mapa ---------- */
let map, layer, meMarker, meCircle, line;
function initMap() {
  map = L.map('map', { zoomControl: false }).setView([38.95, -9.15], 8);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
  L.control.zoom({ position: 'bottomleft' }).addTo(map);
  layer = L.layerGroup().addTo(map);
  map.on('click', () => { closeSheet(); closeMapSearch(); }); // tocar el mapa cierra la ficha
  map.on('contextmenu', e => openHere(e.latlng)); // pulsación larga: ¿qué hay aquí? / poner marcador
}
function icon(cls, txt) { return L.divIcon({ className: '', html: `<div class="mk ${cls}">${txt}</div>`, iconSize: [26, 26], iconAnchor: [13, 13] }); }
function renderMap() {
  if (!map) return;
  layer.clearLayers();
  const rl = routeList().filter(i => !i.visited);
  const idx = new Map(rl.map((it, i) => [it.id, i + 1]));
  for (const it of Object.values(state.items)) {
    if (!inZone(it)) continue;
    let ic;
    if (it.inRoute && !it.visited) ic = icon('r', idx.get(it.id));
    else if (it.visited) ic = icon('v', '✓');
    else if (it.custom) ic = icon('m', '⭐');
    else ic = icon('s', CATS[it.cat]?.icon || '•');
    L.marker([it.lat, it.lng], { icon: ic, zIndexOffset: it.inRoute ? 500 : 0 }).on('click', () => openSheet(it.id)).addTo(layer);
  }
  const pts = rl.map(i => [i.lat, i.lng]);
  if (pts.length) {
    if (pos) L.polyline([[pos.lat, pos.lng], pts[0]], { color: '#0f4c5c', weight: 3, dashArray: '4 8', opacity: .6 }).addTo(layer);
    L.polyline(pts, { color: '#0f4c5c', weight: 4, opacity: .75 }).addTo(layer);
  }
  drawTour(layer); drawRef();
}
function updateMe() {
  if (!map || !pos) return;
  const ll = [pos.lat, pos.lng];
  if (!meMarker) {
    meMarker = L.marker(ll, { icon: L.divIcon({ className: '', html: '<div class="me"></div>', iconSize: [16, 16], iconAnchor: [8, 8] }), zIndexOffset: 1000 }).addTo(map);
    meCircle = L.circle(ll, { radius: pos.acc || 30, color: '#2563eb', weight: 1, fillOpacity: .08 }).addTo(map);
  } else { meMarker.setLatLng(ll); meCircle.setLatLng(ll).setRadius(pos.acc || 30); }
}
function fitZone() {
  if (state.zone === 'all') {
    const b = L.latLngBounds(Object.values(state.items).map(i => [i.lat, i.lng]));
    map.fitBounds(b, { padding: [30, 30] });
  } else { const z = ZONES[state.zone]; map.setView(z.c, z.z); }
}

/* ---------- Ficha (hoja inferior) ---------- */
function openSheet(id) {
  const it = state.items[id]; if (!it) return;
  const d = pos ? `<div class="s">A ${fmtKm(km(pos, it))} de ti</div>` : '';
  const pend = routeList().filter(i => !i.visited), k = pend.findIndex(i => i.id === id);
  const stop = it.inRoute && !it.visited && k >= 0 ? `<span class="num" style="display:inline-flex;vertical-align:middle;margin-right:6px">${k + 1}</span>` : '';
  const next = k >= 0 && pend[k + 1] ? `<button class="b" onclick="openSheet('${pend[k + 1].id}')">➡️ Siguiente: ${k + 2}. ${esc(pend[k + 1].name)}</button>` : '';
  $('#sheet').innerHTML = `
    <div class="grab" onclick="closeSheet()"></div>
    <button class="x" onclick="closeSheet()" aria-label="Cerrar">✕</button>
    <div class="t">${stop}${CATS[it.cat]?.icon || ''} ${esc(it.name)}${stop ? ` <small style="font-weight:400;opacity:.7">parada ${k + 1} de ${pend.length}</small>` : ''}</div>
    ${next ? `<div class="btns">${next}</div>` : ''}
    <div class="s">${esc(ZONES[it.zone]?.name || '')}${it.min ? ' · visita ≈ ' + fmtMin(it.min) : ''}</div>${d}
    <div class="btns">${linksFor(it, it.name, it.zone)}${reviewsLink(it.name + ' ' + (ZONES[it.zone]?.name || ''), it)}${ticketBtn(TICKETS[it.id] || it.web)}</div>
    ${it.tip ? `<div class="tip">${esc(it.tip)}</div>` : ''}
    ${it.note ? `<div class="tip">📝 ${esc(it.note)}</div>` : ''}
    <div class="btns">
      ${it.inRoute ? `<button class="b" onclick="removeFromRoute('${it.id}');openSheet('${it.id}')">➖ Quitar de la ruta</button>`
                   : `<button class="b a" onclick="addToRoute('${it.id}');openSheet('${it.id}')">➕ Añadir a mi ruta</button>`}
      ${it.inRoute ? `<button class="b" onclick="toggleVisited('${it.id}');openSheet('${it.id}')">${it.visited ? '↩️ Pendiente' : '✅ Visitado'}</button>` : ''}
      <button class="b" onclick="editNote('${it.id}')">📝 Nota</button>
      ${it.custom ? `<button class="b" onclick="delItem('${it.id}')">🗑️ Borrar</button>` : ''}
    </div>
    <div class="note" style="margin-top:8px">${esc(ZONES[it.zone]?.how || '')}</div>`;
  $('#sheet').scrollTop = 0;
  $('#sheet').classList.add('open');
}
function closeSheet() { $('#sheet').classList.remove('open'); }
function editNote(id) { const it = state.items[id]; const n = prompt('Nota (p. ej. "planta -2, plaza 45"):', it.note || ''); if (n !== null) { it.note = n.trim(); save(); renderAll(); openSheet(id); } }
function delItem(id) { if (!confirm('¿Borrar este sitio guardado?')) return; delete state.items[id]; state.order = state.order.filter(x => x !== id); save(); closeSheet(); renderAll(); }

/* ---------- Vista Ruta ---------- */
function renderRoute() {
  const rl = routeList();
  let prev = pos, html = '', n = 0;
  if (!rl.length) html = `<div class="empty">Todavía no hay nada en tu ruta${state.zone !== 'all' ? ' para ' + esc(ZONES[state.zone]?.name) : ''}.<br>Añade sugerencias de abajo, busca un sitio o mantén pulsado el mapa.</div>`;
  let total = 0;
  for (const it of rl) {
    if (!it.visited) {
      n++;
      if (prev) { const d = km(prev, it); total += d; html += `<div class="leg">↓ ${legText(d)}${prev === pos ? ' (desde ti)' : ''}</div>`; }
      prev = it;
    }
    html += `<div class="card"><div class="row">
      <div class="num ${it.visited ? 'done' : ''}">${it.visited ? '✓' : n}</div>
      <div style="flex:1;min-width:0" onclick="openSheet('${it.id}')">
        <div class="t">${esc(it.name)}</div>
        <div class="s">${CATS[it.cat]?.icon || ''} ${esc(ZONES[it.zone]?.name || '')}${it.min ? ' · ≈ ' + fmtMin(it.min) : ''}</div>
        ${it.note ? `<div class="tip">📝 ${esc(it.note)}</div>` : ''}
      </div></div>
      ${it.visited ? '' : `<div class="btns">${linksFor(it, it.name, it.zone)}<button class="b" onclick="toggleVisited('${it.id}')">✅</button><button class="b" onclick="removeFromRoute('${it.id}')">➖</button></div>`}
    </div>`;
  }
  if (n > 1) {
    const vis = rl.filter(i => !i.visited).reduce((a, i) => a + (i.min || 0), 0);
    html = `<div class="note" style="margin-bottom:8px">${n} paradas · recorrido ≈ ${fmtKm(total * (state.mode === 'car' ? 1.35 : 1.3))} · visitas ≈ ${fmtMin(vis)} (estimaciones en línea recta corregida, no son tiempos reales)</div>` + html;
  }
  $('#route').innerHTML = html;

  // sugerencias de la zona no incluidas en la ruta, por cercanía
  const ref = here();
  const sug = Object.values(state.items).filter(it => inZone(it) && !it.inRoute && it.cat !== 'trans')
    .sort((a, b) => ref ? km(ref, a) - km(ref, b) : 0).slice(0, 25);
  $('#sugg').innerHTML = sug.map(it => `<div class="card"><div class="row"><div style="flex:1" onclick="openSheet('${it.id}')">
      <div class="t">${CATS[it.cat]?.icon || ''} ${esc(it.name)}</div>
      <div class="s">${esc(ZONES[it.zone]?.name || '')}${ref ? ' · ' + fmtKm(km(ref, it)) : ''}</div>
      ${it.tip ? `<div class="tip">${esc(it.tip)}</div>` : ''}</div>
      <button class="b a" onclick="addToRoute('${it.id}')">➕</button></div></div>`).join('') || '<div class="empty">Ya tienes todo en la ruta.</div>';
}

/* ---------- Búsqueda (OpenStreetMap / Nominatim) ---------- */
let lastResults = [];
async function search(q) {
  $('#qres').innerHTML = '<div class="note">Buscando…</div>';
  const ref = here();
  let u = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=8&countrycodes=pt&accept-language=es&q=${enc(q)}`;
  if (ref) u += `&viewbox=${ref.lng - .3},${ref.lat + .3},${ref.lng + .3},${ref.lat - .3}`;
  try {
    const r = await fetch(u); lastResults = await r.json();
    $('#qres').innerHTML = lastResults.length ? lastResults.map((x, i) => `<div class="card"><div class="row"><div style="flex:1">
      <div class="t">${esc(x.name || x.display_name.split(',')[0])}</div>
      <div class="s">${esc(x.display_name.split(',').slice(1, 4).join(','))}${ref ? ' · ' + fmtKm(km(ref, { lat: +x.lat, lng: +x.lon })) : ''}</div></div>
      <button class="b a" onclick="addResult(${i})">➕</button></div></div>`).join('') : '<div class="note">Sin resultados. Prueba con otro nombre o mantén pulsado el mapa.</div>';
  } catch (e) { $('#qres').innerHTML = '<div class="note">No se pudo buscar (¿sin conexión?).</div>'; }
}
function addResult(i) {
  const x = lastResults[i];
  const id = addCustom({ lat: x.lat, lng: x.lon }, x.name || x.display_name.split(',')[0], 'mio');
  $('#qres').innerHTML = ''; $('#q').value = '';
  addToRoute(id);
}

/* ---------- Qué ver cerca: artículos de Wikipedia con coordenadas ---------- */
async function wikiNear(ref) {
  const one = async lang => {
    const u = `https://${lang}.wikipedia.org/w/api.php?action=query&format=json&origin=*&generator=geosearch&ggscoord=${ref.lat}|${ref.lng}&ggsradius=2500&ggslimit=30&prop=coordinates|pageimages|description|extracts&colimit=max&pilimit=max&exintro=1&explaintext=1&exsentences=2&exlimit=max&piprop=thumbnail&pithumbsize=160`;
    const j = await (await fetch(u)).json();
    return Object.values(j.query?.pages || {}).filter(p => p.coordinates).map(p => ({
      name: p.title, lat: p.coordinates[0].lat, lng: p.coordinates[0].lon, desc: p.description || '', text: p.extract || '',
      img: p.thumbnail?.source || '', url: `https://${lang}.wikipedia.org/wiki/${enc(p.title.replace(/ /g, '_'))}`, lang }));
  };
  const [es, pt] = await Promise.all([one('es').catch(() => []), one('pt').catch(() => [])]);
  const out = es.slice();
  for (const p of pt) if (!out.some(e => km(e, p) < 0.06 || norm(e.name) === norm(p.name))) out.push(p);
  // descarta calles, barrios y municipios genéricos sin interés turístico claro
  const skip = /^(rua|avenida|travessa|calçada|largo do? |estrada|freguesia|bairro)\b|\(freguesia\)|\(lisboa\)$/i;
  const skipDesc = /freguesia|parroquia|municipio|município|concelho|distrito|localidade|pueblo de|aldea|capital de|regi[oó]n|subregi|área metropolitana|ciudad de/i;
  return out.filter(p => !skip.test(p.name) && !skipDesc.test(p.desc)).map(p => ({ ...p, d: km(ref, p) })).sort((a, b) => a.d - b.d);
}

/* ---------- Cerca de mí (OpenStreetMap / Overpass) ---------- */
const NEAR_CATS = {
  guia: { name: '⭐ Recomendados' },
  wiki: { name: '📖 Qué ver (Wikipedia)' },
  ver: { name: '🏛️ Ver', r: 900, q: '["tourism"~"attraction|viewpoint|museum|gallery|artwork"]["name"];nwr(around:R,LAT,LNG)["historic"~"monument|castle|church|memorial|ruins"]["name"]' },
  comer: { name: '🍽️ Comer', r: 600, q: '["amenity"="restaurant"]["name"]' },
  cafe: { name: '☕ Café/dulce', r: 500, q: '["amenity"~"cafe|ice_cream"]["name"];nwr(around:R,LAT,LNG)["shop"~"pastry|bakery"]["name"]' },
  trans: { name: '🚇 Transporte', r: 700, q: '["railway"~"station|halt|tram_stop"]["name"];nwr(around:R,LAT,LNG)["highway"="bus_stop"]["name"];nwr(around:R,LAT,LNG)["aerialway"]["name"]' },
  park: { name: '🅿️ Aparcar', r: 1200, q: '["amenity"="parking"]["access"!="private"]' },
};
const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter'];
let nearCat = 'guia', nearTok = 0;
const nearCache = {};
function kindOf(t) {
  const cl = classifyPOI(t); if (cl) return cl.label;
  if (t.amenity === 'restaurant') return (t.cuisine ? 'Restaurante · ' + t.cuisine.replace(/_/g, ' ') : 'Restaurante');
  if (t.amenity === 'cafe') return 'Café'; if (t.amenity === 'ice_cream') return 'Heladería';
  if (t.shop === 'pastry') return 'Pastelería'; if (t.shop === 'bakery') return 'Panadería';
  if (t.station === 'subway' || t.subway === 'yes') return 'Metro';
  if (t.railway === 'tram_stop') return 'Parada de tranvía'; if (t.railway) return 'Estación';
  if (t.highway === 'bus_stop') return 'Parada de autobús'; if (t.aerialway) return 'Teleférico/ascensor';
  if (t.amenity === 'parking') return 'Aparcamiento' + (t.fee === 'no' ? ' · gratis' : t.fee === 'yes' ? ' · de pago' : '');
  if (t.tourism === 'viewpoint') return 'Mirador'; if (t.tourism === 'museum') return 'Museo';
  if (t.historic) return 'Histórico'; return 'Lugar de interés';
}
async function renderNear() {
  $('#nchips').innerHTML = Object.entries(NEAR_CATS).map(([k, c]) => `<button class="chip ${k === nearCat ? 'act' : ''}" onclick="nearCat='${k}';renderNear()">${c.name}</button>`).join('');
  const ref = nearRef();
  if (!ref) { $('#near').innerHTML = '<div class="empty">Activa la ubicación para ver qué tienes cerca.</div>'; return; }
  $('#nfrom').innerHTML = state.refPt ? `📌 Alrededor de <b>${esc(state.refPt.name)}</b> · <a href="#" onclick="clearRef();return false">usar mi posición</a>`
    : pos ? `Desde tu posición (±${Math.round(pos.acc || 0)} m) · mantén pulsado el mapa para mirar en otro sitio` : 'Sin GPS: desde el centro del mapa';
  if (nearCat === 'guia') {
    nearTok++;
    const list = Object.values(state.items).map(it => ({ it, d: km(ref, it) })).filter(x => x.d < 8).sort((a, b) => a.d - b.d).slice(0, 30);
    $('#near').innerHTML = list.map(({ it, d }) => `<div class="card"><div class="row"><div style="flex:1" onclick="openSheet('${it.id}')">
        <div class="t">${CATS[it.cat]?.icon || ''} ${esc(it.name)} ${it.inRoute ? (it.visited ? '✓' : '🧭') : ''}</div>
        <div class="s">${fmtKm(d)} · ${legText(d)}</div>${it.tip ? `<div class="tip">${esc(it.tip)}</div>` : ''}</div>
        ${it.inRoute ? '' : `<button class="b a" onclick="addToRoute('${it.id}');renderNear()">➕</button>`}</div>
        <div class="btns">${linksFor(it, it.name, it.zone)}</div></div>`).join('') || '<div class="empty">No hay sitios de la guía a menos de 8 km. Prueba las otras categorías.</div>';
    return;
  }
  if (nearCat === 'wiki') {
    const tok = ++nearTok;
    $('#near').innerHTML = '<div class="note">Buscando lugares con artículo en Wikipedia…</div>';
    const key = 'wiki:' + ref.lat.toFixed(3) + ',' + ref.lng.toFixed(3);
    let list = nearCache[key];
    if (!list) { try { list = await wikiNear(ref); nearCache[key] = list; } catch (e) { list = null; } }
    if (tok !== nearTok) return;
    if (!list) { $('#near').innerHTML = '<div class="empty">No se pudo consultar Wikipedia (¿sin conexión?).</div>'; return; }
    window._wiki = list;
    $('#near').innerHTML = list.map((x, i) => `<div class="card"><div class="row">
        ${x.img ? `<img class="thumb" src="${esc(x.img)}" alt="" loading="lazy">` : ''}
        <div style="flex:1;min-width:0"><div class="t">${esc(x.name)}</div>
        <div class="s">${fmtKm(x.d)}${x.desc ? ' · ' + esc(x.desc) : ''}</div></div></div>
        ${x.text ? `<div class="tip">${esc(x.text.slice(0, 260))}${x.text.length > 260 ? '…' : ''}</div>` : ''}
        <div class="btns">${linksFor(x, x.name, nearestZone(x))}<button class="b a" onclick="wikiAdd(${i},true)">➕ Ruta</button><button class="b" onclick="wikiAdd(${i},false)">⭐</button>
        ${reviewsLink(x.name, x)}<a class="b" href="${esc(x.url)}" target="_blank" rel="noopener">📖 Leer</a></div></div>`).join('')
      || '<div class="empty">No hay artículos de Wikipedia a menos de 2,5 km.</div>';
    return;
  }
  const c = NEAR_CATS[nearCat];
  const key = nearCat + ':' + c.r + ':' + ref.lat.toFixed(3) + ',' + ref.lng.toFixed(3);
  const tok = ++nearTok;
  $('#near').innerHTML = '<div class="note">Buscando en OpenStreetMap… (puede tardar unos segundos)</div>';
  let els = nearCache[key];
  if (!els) {
    const q = `[out:json][timeout:20];(nwr(around:R,LAT,LNG)${c.q};);out center ${nearCat === 'ver' ? 500 : 80};`.replace(/R/g, c.r).replace(/LAT/g, ref.lat.toFixed(5)).replace(/LNG/g, ref.lng.toFixed(5));
    // Se consulta a varios servidores públicos a la vez y se usa la primera respuesta válida.
    const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 30000);
    const ask = ep => fetch(ep, { method: 'POST', body: 'data=' + enc(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal: ctl.signal })
      .then(r => r.ok ? r.json() : Promise.reject(r.status)).then(j => Array.isArray(j.elements) ? j.elements : Promise.reject('no json'));
    try { els = await Promise.any(OVERPASS.map(ask)); } catch (e) { els = null; }
    clearTimeout(timer); ctl.abort();
    if (tok !== nearTok) return; // el usuario cambió de categoría mientras tanto
    if (!els) { $('#near').innerHTML = '<div class="empty">No se pudo consultar (¿sin conexión o servidor saturado?). Prueba en un momento.</div>'; return; }
    nearCache[key] = els;
  }
  if (nearCat === 'ver') { // monumentos y más: los más relevantes primero, con ficha completa
    const seenN = new Set();
    const pl = els.map(toPoi).filter(p => p && !seenN.has(norm(p.name)) && seenN.add(norm(p.name)))
      .map(p => ({ p, d: km(ref, p) })).sort((a, b) => (b.p.c.score - b.d * 1.2) - (a.p.c.score - a.d * 1.2)).slice(0, 80);
    $('#near').innerHTML = pl.map(({ p, d }) => `<div class="card"><div class="row"><div style="flex:1;min-width:0" onclick="openPoi('${p.id}')">
        <div class="t">${p.c.icon} ${esc(p.name)}</div><div class="s">${esc(p.c.label)} · ${fmtKm(d)}${p.c.score >= 3 ? ' · ⭐ destacado' : ''}</div></div>
        <button class="b" onclick="openPoi('${p.id}')">ℹ️</button></div>
        <div class="btns">${linksFor(p, p.name, nearestZone(p))}${ticketBtn(poiWeb(p.t), '🎟️ Web')}<button class="b a" onclick="poiSave('${p.id}',true)">➕</button><button class="b" onclick="poiSave('${p.id}',false)">⭐</button></div></div>`).join('')
      || '<div class="empty">No hay monumentos registrados cerca.</div>';
    return;
  }
  const seen = new Set();
  const list = els.map(e => {
    const lat = e.lat ?? e.center?.lat, lng = e.lon ?? e.center?.lon, t = e.tags || {};
    return { lat, lng, t, name: t.name || (t.amenity === 'parking' ? 'Aparcamiento' : ''), d: km(ref, { lat, lng }) };
  }).filter(x => x.lat && x.name && !seen.has(x.name + x.t.highway) && seen.add(x.name + x.t.highway)).sort((a, b) => a.d - b.d).slice(0, 40);
  window._near = list;
  $('#near').innerHTML = list.map((x, i) => `<div class="card"><div class="t">${esc(x.name)}</div>
      <div class="s">${esc(kindOf(x.t))} · ${fmtKm(x.d)}${x.t.opening_hours ? ' · 🕒 ' + esc(x.t.opening_hours) : ''}</div>
      <div class="btns">${linksFor(x, x.name, nearestZone(x))}<button class="b a" onclick="addNear(${i})">➕ Ruta</button><button class="b" onclick="saveNear(${i})">⭐</button></div></div>`).join('')
    || '<div class="empty">Nada en esta categoría por aquí cerca.</div>';
}
function wikiAdd(i, toRoute) {
  const x = window._wiki[i];
  const id = addCustom(x, x.name, 'ver', { tip: x.text.slice(0, 200) });
  if (toRoute) addToRoute(id); else { renderAll(); toast('Guardado ⭐'); }
  renderNear();
}
function catFromTags(t) { return t.amenity === 'restaurant' ? 'comer' : (t.amenity === 'cafe' || t.shop) ? 'cafe' : (t.highway || t.railway || t.aerialway || t.amenity === 'parking') ? 'trans' : t.tourism === 'viewpoint' ? 'mirador' : 'ver'; }
function addNear(i) { const x = window._near[i]; const id = addCustom(x, x.name, catFromTags(x.t), { tip: kindOf(x.t) }); addToRoute(id); renderNear(); }
function saveNear(i) { const x = window._near[i]; addCustom(x, x.name, 'mio', { tip: kindOf(x.t) }); renderAll(); toast('Guardado ⭐'); }

/* ---------- Info ---------- */
function renderInfo() {
  $('#v-info').innerHTML = `
  <h2>Qué comprar o preparar</h2>
  <div class="card"><h3>🚇 Dentro de Lisboa</h3>
    <table style="width:100%;font-size:13px;border-collapse:collapse">
      <tr><th align="left">Viaje</th><th align="right">Tarjeta bancaria</th><th align="right">Pase 24 h</th></tr>
      <tr><td>Metro</td><td align="right">1,92 €</td><td align="right" rowspan="5" style="vertical-align:middle"><b>7,25 €</b><br>todo incluido</td></tr>
      <tr><td>Autobús Carris</td><td align="right">2,30 €</td></tr>
      <tr><td>Tranvía (incl. 28 y 15E)</td><td align="right">3,30 €</td></tr>
      <tr><td>Elevadores Glória/Bica/Lavra</td><td align="right">4,30 €</td></tr>
      <tr><td>Elevador de Santa Justa</td><td align="right">6,20 €</td></tr>
    </table>
    <ul>
      <li><b>Días de tranvía, elevadores o muchos trayectos:</b> comprad la tarjeta <b>navegante ocasional</b> (0,50 €, una por persona, en las máquinas del metro) y cargad el <b>pase de 24 h Carris/Metro (7,25 €)</b>. Con dos tranvías ya compensa.</li>
      <li><b>Días de pocos trayectos en metro:</b> pagad directamente con <b>tarjeta bancaria o móvil</b> (1,92 €). En el metro hay que validar la <b>misma tarjeta al entrar y al salir</b>. Cada persona, su tarjeta.</li>
      <li><b>Saldo «zapping»</b> en la navegante: 1,72 € por viaje de metro/Carris.</li>
    </ul></div>
  <div class="card"><h3>🚆 Sintra y Cascais en tren</h3><ul>
    <li><b>Pase de 24 h Carris/Metro/CP: 11,40 €.</b> Incluye los trenes a Sintra (desde Rossio) y a Cascais (desde Cais do Sodré), además de metro y Carris.</li>
    <li>Solo el tren, ida y vuelta: <b>5,10 €</b> a Sintra o a Cascais.</li>
    <li>En Sintra, el <b>bus 434</b> (palacios) es aparte: billete de 24 h ≈ 13,50 €. No lo cubre ni el pase ni la Lisboa Card.</li>
  </ul></div>
  <div class="card"><h3>🎫 ¿Lisboa Card?</h3><ul>
    <li>31 € (24 h), 51 € (48 h), 62 € (72 h). Incluye transporte (también trenes a Sintra y Cascais) y entrada a museos y monumentos.</li>
    <li>Solo compensa si en esas horas vais a entrar en varios sitios de pago (Jerónimos, Torre de Belém, Santa Justa…). Si no, el pase de 24 h sale mucho más barato.</li>
  </ul></div>
  <div class="card"><h3>🎟️ Reservar con antelación</h3><ul>
    <li><b>Palácio da Pena:</b> entrada con <b>hora fija</b>, sin tolerancia de retraso. Visita esencial (palacio y parque) 20 € adulto; solo parque 12 €. Comprad en <a href="https://bilheteira.parquesdesintra.pt/" target="_blank" rel="noopener">bilheteira.parquesdesintra.pt</a>.</li>
    <li><b>Jerónimos y Torre de Belém:</b> mejor con entrada comprada para evitar colas.</li>
    <li><b>Buddha Eden:</b> 7 € (tren interior 8 €). Invierno 9:00–18:00, última entrada 17:30. <b>Cerrado el 25 de diciembre y el 1 de enero.</b></li>
  </ul></div>
  <div class="card"><h3>🚗 Coche</h3><ul>
    <li><b>Usadlo para:</b> Óbidos + Buddha Eden, Nazaré (y Alcobaça/Batalha), Águeda (y Aveiro), y opcionalmente Cascais–Guincho–Cabo da Roca.</li>
    <li><b>No lo uséis para:</b> el centro de Lisboa (aparcar es caro y difícil) ni para subir a Pena: no se permite el tráfico particular. Sintra tiene control de accesos en la Vila desde julio de 2026. Si vais en coche, dejadlo en el parque de Lourel (gratis) y moveos en el 434.</li>
    <li><b>Peajes:</b> la <b>A8</b> (Óbidos, Nazaré) y la <b>A1</b> (Águeda) son de pago y muchos tramos son solo electrónicos.
      <ul>
        <li><b>Coche español con telepeaje</b> (Via-T de BBVA, Santander, CaixaBank, Bip&Drive, Pagatelia, Solred…): funciona en Portugal si vuestro emisor está en la <a href="https://www.pttolls.com/sites/default/files/Lista%20emissores%20estrangeiros_jul2026.pdf" target="_blank" rel="noopener">lista oficial</a>. Confirmadlo con vuestro banco.</li>
        <li><b>Sin telepeaje:</b> <b>EasyToll</b> en la frontera (asocia la matrícula a vuestra tarjeta durante 30 días; 1 € + 0,32 € por viaje). Info en <a href="https://www.pttolls.com/" target="_blank" rel="noopener">pttolls.com</a>.</li>
        <li><b>Coche de alquiler:</b> confirmad que lleva dispositivo de peaje.</li>
      </ul></li>
  </ul></div>
  <div class="card"><h3>📱 Apps útiles</h3><ul>
    <li><b>Citymapper:</b> Lisboa, Belém, Sintra y Cascais.</li>
    <li><b>Google Maps / Waze:</b> en coche y fuera del área de Lisboa.</li>
    <li><b>CP:</b> horarios de trenes a Sintra y Cascais.</li>
  </ul></div>
  <p class="note">Comprobado el 5/12/2026 en webs oficiales (Metro de Lisboa, Carris, CP, Parques de Sintra, Câmara de Sintra, Infraestruturas de Portugal, Bacalhôa). Precios de la Lisboa Card y del bus 434 tomados de sus webs, pero sin poder confirmar la página completa. Las restricciones de Sintra pueden cambiar: hay un recurso judicial pendiente.</p>

  <h2>Cómo moverse por zona</h2>
  ${Object.entries(ZONES).map(([k, z]) => `<div class="card"><div class="t">${esc(z.name)}</div><div class="tip">${esc(z.how)}</div></div>`).join('')}

  <h2>Uso de la guía</h2>
  <div class="card"><ul>
    <li><b>Añadir sitios:</b> desde las sugerencias, con el buscador de «Mi ruta», con ➕ en «Cerca», o <b>manteniendo pulsado el mapa</b>.</li>
    <li><b>⭐ Guardar aquí:</b> guarda tu posición actual (el coche, el hotel…). Añade una nota con la planta o la plaza.</li>
    <li>La ruta se reordena sola al añadir o marcar visitado. Pulsa 🔀 para recalcular desde donde estés.</li>
    <li>Los datos se guardan <b>en este móvil</b>. Para pasarlos al otro móvil, usa la copia de seguridad.</li>
  </ul></div>

  <h2>Copia de seguridad / pasar al otro móvil</h2>
  <div class="card">
    <div class="btns"><button class="b p" onclick="exportData()">📤 Exportar mis datos</button></div>
    <textarea id="imp" rows="3" placeholder="Pega aquí un código exportado…" style="margin-top:10px"></textarea>
    <div class="btns"><button class="b" onclick="importData()">📥 Importar</button><button class="b" onclick="resetAll()">♻️ Borrar todo</button></div>
  </div>
  <p class="note">Mapa y búsquedas: © colaboradores de OpenStreetMap. Las rutas abren en Citymapper, Google Maps o Waze.</p>`;
}
function exportData() {
  const custom = Object.values(state.items).filter(i => i.custom);
  const flags = Object.values(state.items).filter(i => !i.custom && (i.inRoute || i.visited || i.note)).map(i => [i.id, i.inRoute, i.visited, i.note]);
  const code = 'GPT1:' + btoa(unescape(encodeURIComponent(JSON.stringify({ custom, flags, order: state.order }))));
  if (navigator.share) navigator.share({ title: 'Guía Portugal', text: code }).catch(() => {});
  else if (navigator.clipboard) navigator.clipboard.writeText(code).then(() => toast('Copiado al portapapeles'));
  else prompt('Copia este código:', code);
}
function importData() {
  const raw = $('#imp').value.trim();
  try {
    const d = JSON.parse(decodeURIComponent(escape(atob(raw.replace(/^GPT1:/, '')))));
    for (const c of d.custom || []) { if (!ZONES[c.zone]) ensureOtros(); state.items[c.id] = c; }
    for (const [id, r, v, n] of d.flags || []) if (state.items[id]) Object.assign(state.items[id], { inRoute: r, visited: v, note: n || '' });
    for (const id of d.order || []) if (state.items[id] && !state.order.includes(id)) state.order.push(id);
    save(); fillZones(); renderAll(); toast('Datos importados'); $('#imp').value = '';
  } catch (e) { toast('Código no válido'); }
}
function resetAll() { if (confirm('¿Borrar tu ruta y tus sitios guardados de este móvil?')) { localStorage.removeItem(KEY); location.reload(); } }

/* ---------- GPS ---------- */
function startGPS() {
  if (!navigator.geolocation) { toast('Este navegador no da ubicación'); return; }
  let first = true;
  navigator.geolocation.watchPosition(p => {
    pos = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy, t: Date.now() };
    gpsLive = true; $('#gps').classList.add('on');
    state.lastPos = pos; if (first) { save(); first = false; }
    updateMe(); tourCheck(); routeCheck();
    if (document.querySelector('#v-route.act')) renderRoute();
  }, e => {
    gpsLive = false; $('#gps').classList.remove('on');
    toast(e.code === 1 ? 'Permiso de ubicación denegado' : 'Sin señal GPS');
  }, { enableHighAccuracy: true, maximumAge: 15000, timeout: 30000 });
}

/* ---------- Navegación entre vistas ---------- */
function show(v) {
  document.querySelectorAll('.view').forEach(e => e.classList.toggle('act', e.id === 'v-' + v));
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('act', b.dataset.v === v));
  closeSheet();
  if (v === 'map') setTimeout(() => map.invalidateSize(), 50);
  if (v === 'route') renderRoute();
  if (v === 'near') renderNear();
  if (v === 'tour') renderTour();
}
function fillZones() {
  const sel = $('#zone');
  sel.innerHTML = `<option value="all">Todas las zonas</option>` + Object.entries(ZONES).map(([k, z]) => `<option value="${k}">${esc(z.name)}</option>`).join('');
  sel.value = ZONES[state.zone] ? state.zone : 'all';
}
function renderAll() { renderMap(); if ($('#v-route.act')) renderRoute(); if ($('#v-near.act')) renderNear(); if ($('#v-tour.act')) renderTour(); }

document.addEventListener('DOMContentLoaded', () => {
  fillZones();
  initMap(); fitZone(); renderMap(); renderInfo(); updateMe();
  $('#zone').onchange = e => {
    state.zone = e.target.value; save();
    if (state.zone !== 'all') show('map'); // al elegir un sitio, se ve en el mapa con todo lo de alrededor
    fitZone(); renderAll();
    if (state.zone !== 'all') exploreZone(state.zone);
  };
  document.querySelectorAll('nav button').forEach(b => b.onclick = () => show(b.dataset.v));
  $('#btn-center').onclick = () => {
    if (!pos) return toast('Esperando al GPS…');
    // Mi ubicación: centra el mapa y muestra todo lo que hay alrededor (Explorar + pestaña Cerca desde ti).
    if (state.refPt) { state.refPt = null; NEAR_CATS.ver.r = 1000; save(); }
    if (!state.explore) { state.explore = true; save(); exploreBtn(); }
    closeSheet(); map.setView([pos.lat, pos.lng], 16); renderMap();
    toast('📍 Mostrando lo que hay cerca de ti');
  };
  $('#btn-start').onclick = startRoute;
  $('#btn-save').onclick = () => {
    const p = pos || here(); if (!p) return;
    const name = prompt(pos ? 'Guardar tu posición actual como (p. ej. "Coche aparcado"):' : 'Sin GPS: se guardará el centro del mapa. Nombre:');
    if (name) { const id = addCustom(p, name.trim()); renderAll(); openSheet(id); }
  };
  $('#btn-opt').onclick = () => { optimize(); renderAll(); toast(pos ? 'Ruta reordenada desde tu posición' : 'Ruta reordenada (sin GPS)'); };
  document.querySelectorAll('#mode button').forEach(b => {
    b.classList.toggle('act', b.dataset.m === state.mode);
    b.onclick = () => { state.mode = b.dataset.m; save(); document.querySelectorAll('#mode button').forEach(x => x.classList.toggle('act', x === b)); renderRoute(); };
  });
  $('#msearch').addEventListener('submit', e => { e.preventDefault(); const v = $('#mq').value.trim(); if (v.length > 1) { $('#mq').blur(); if (/https?:\/\//.test(v) || coordsFrom(v)) handleSharedText(v); else mapSearch(v); } });
  $('#q').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.value.trim().length > 2) { e.target.blur(); search(e.target.value.trim()); } });
  exploreInit(); handleShare();
  startGPS();
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    // Busca versión nueva en cada apertura y recarga una vez cuando se instala.
    const hadController = !!navigator.serviceWorker.controller;
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController && !reloaded) { reloaded = true; location.reload(); } });
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => r.update()).catch(() => {});
  }
});
