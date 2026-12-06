'use strict';
/* Buscador completo (cualquier sitio de Portugal) y marcador de referencia para mirar qué hay cerca de otro punto. */

/* ---------- Marcador de referencia ---------- */
let refMarker = null;
function nearRef() { return state.refPt || pos || (map ? { lat: map.getCenter().lat, lng: map.getCenter().lng } : null); }
function setRef(name, lat, lng, r) {
  state.refPt = { name: name || 'Marcador', lat: +lat, lng: +lng, r: r || 1000 };
  NEAR_CATS.ver.r = state.refPt.r; save(); renderMap();
}
function clearRef() { state.refPt = null; NEAR_CATS.ver.r = 1000; save(); renderMap(); if ($('#v-near.act')) renderNear(); toast('Usando tu posición'); }
function drawRef() {
  if (refMarker) { refMarker.remove(); refMarker = null; }
  const R = state.refPt; if (!R || !map) return;
  refMarker = L.marker([R.lat, R.lng], { draggable: true, zIndexOffset: 1200,
    icon: L.divIcon({ className: '', html: '<div class="pin">📌</div>', iconSize: [34, 34], iconAnchor: [10, 32] }) }).addTo(map);
  refMarker.on('dragend', () => { const ll = refMarker.getLatLng(); state.refPt.lat = ll.lat; state.refPt.lng = ll.lng; state.refPt.name = 'Marcador'; save(); toast('Marcador movido: mira «Cerca»'); });
  refMarker.on('click', ev => { L.DomEvent.stopPropagation(ev); refSheet(); });
}
function refSheet() {
  const R = state.refPt; if (!R) return;
  $('#sheet').innerHTML = `<div class="grab" onclick="closeSheet()"></div><button class="x" onclick="closeSheet()">✕</button>
    <div class="t">📌 ${esc(R.name)}</div><div class="s">Arrastra el marcador para moverlo</div>
    <div class="btns"><button class="b a" onclick="nearCat='ver';show('near')">🏛️ Qué ver cerca</button><button class="b" onclick="nearCat='wiki';show('near')">📖 Wikipedia</button>
    <button class="b" onclick="nearCat='comer';show('near')">🍽️ Comer</button><button class="b" onclick="show('tour');state.tour=null;buildTour()">🧭 Recorrido desde aquí</button></div>
    <div class="btns">${linksFor(R, R.name, nearestZone(R))}<button class="b" onclick="hereSaveName(${R.lat},${R.lng})">⭐ Guardar punto</button><button class="b" onclick="closeSheet();clearRef()">✖ Quitar marcador</button></div>`;
  $('#sheet').classList.add('open');
}
function refHere(lat, lng) { setRef('Marcador', lat, lng); closeSheet(); nearCat = 'ver'; show('near'); }

/* ---------- Buscador completo (Nominatim + Photon, datos de OpenStreetMap) ---------- */
let mapResults = [], tempMarker = null;
const PLACE_TYPES = /^(city|town|village|hamlet|suburb|neighbourhood|quarter|borough|locality|municipality|island|county|state_district|administrative)$/;
const PLACE_ES = { city: 'Ciudad', town: 'Pueblo / villa', village: 'Pueblo', hamlet: 'Aldea', suburb: 'Barrio', neighbourhood: 'Barrio', quarter: 'Barrio', borough: 'Distrito', locality: 'Localidad', municipality: 'Municipio', island: 'Isla', administrative: 'Municipio / zona' };
function resultKind(cls, typ, tags) {
  const t = Object.assign({}, tags || {}, { [cls]: typ });
  if (cls === 'boundary' || (cls === 'place' && PLACE_TYPES.test(typ))) return { icon: '🏙️', label: PLACE_ES[typ] || 'Zona', place: true };
  const c = classifyPOI(t);
  if (c) return { icon: c.icon, label: c.label, c };
  const k = kindOf(t);
  return { icon: '📌', label: k === 'Lugar de interés' ? String(typ || '').replace(/_/g, ' ') : k };
}
async function searchNominatim(q, ref) {
  let u = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=10&countrycodes=pt&accept-language=es&extratags=1&q=${enc(q)}`;
  if (ref) u += `&viewbox=${ref.lng - .5},${ref.lat + .5},${ref.lng + .5},${ref.lat - .5}`;
  const r = await (await fetch(u)).json();
  return r.map(x => ({ osm: String(x.osm_type || '').slice(0, 1) + x.osm_id, name: x.name || x.display_name.split(',')[0], sub: x.display_name.split(',').slice(1, 4).join(','),
    lat: +x.lat, lng: +x.lon, cls: x.category || x.class, typ: x.type, tags: x.extratags || {}, bbox: x.boundingbox ? x.boundingbox.map(Number) : null }));
}
async function searchPhoton(q, ref) {
  let u = `https://photon.komoot.io/api/?limit=10&q=${enc(q)}`;
  if (ref) u += `&lat=${ref.lat.toFixed(4)}&lon=${ref.lng.toFixed(4)}`;
  const j = await (await fetch(u)).json();
  return (j.features || []).filter(f => String(f.properties.countrycode || '').toUpperCase() === 'PT').map(f => {
    const p = f.properties, [lng, lat] = f.geometry.coordinates;
    return { osm: String(p.osm_type || '').toLowerCase().slice(0, 1) + p.osm_id, name: p.name || p.street || q,
      sub: [p.street, p.district || p.locality, p.city || p.county].filter(Boolean).join(', '),
      lat, lng, cls: p.osm_key, typ: p.osm_value, tags: {}, bbox: p.extent ? [p.extent[3], p.extent[1], p.extent[0], p.extent[2]] : null };
  });
}
async function mapSearch(q) {
  const box = $('#mres');
  box.classList.add('on'); box.innerHTML = '<div class="it note">Buscando en todo Portugal…</div>';
  const ref = nearRef(), nq = norm(q);
  const local = Object.values(state.items).filter(it => norm(it.name).includes(nq)).slice(0, 4)
    .map(it => ({ local: it.id, name: it.name, sub: 'Ya en tu guía · ' + (ZONES[it.zone]?.name || ''), lat: it.lat, lng: it.lng, zone: it.zone }));
  const [nomi, phot] = await Promise.all([searchNominatim(q, ref).catch(() => []), searchPhoton(q, ref).catch(() => [])]);
  const ext = [];
  for (const r of nomi.concat(phot)) {
    if (local.some(l => km(l, r) < 0.05)) continue;
    const dup = ext.find(e => e.osm === r.osm || (km(e, r) < 0.06 && norm(e.name) === norm(r.name)));
    if (dup) { if (!dup.bbox && r.bbox) dup.bbox = r.bbox; continue; }
    ext.push(r);
  }
  ext.forEach(r => { r.k = resultKind(r.cls, r.typ, r.tags); });
  // primero lo que más se parece a lo escrito, los lugares de interés y lo más cercano
  const sc = r => (norm(r.name).startsWith(nq) ? 0 : norm(r.name).includes(nq) ? 1 : 2) * 50 + (ref ? Math.min(km(ref, r), 300) / 6 : 0) - (r.k.c ? 5 : 0) - (r.k.place ? 8 : 0) + (/^(highway|railway|public_transport|shop|amenity)$/.test(r.cls) ? 60 : 0);
  ext.sort((a, b) => sc(a) - sc(b));
  mapResults = local.concat(ext.slice(0, 14));
  box.innerHTML = `<div class="it" style="display:flex;justify-content:space-between;align-items:center"><b>Resultados</b><button class="b" onclick="closeMapSearch()">✕</button></div>` +
    (mapResults.length ? mapResults.map((x, i) => `<div class="it">
      <div class="t" onclick="showResult(${i})">${x.local ? '⭐' : x.k.icon} ${esc(x.name)}</div>
      <div class="s">${x.local ? '' : esc(x.k.label) + ' · '}${esc(x.sub)}${ref ? ' · ' + fmtKm(km(ref, x)) : ''}</div>
      <div class="btns">${x.k?.place ? `<button class="b a" onclick="placeExplore(${i})">🏛️ Qué ver aquí</button>` : ''}
      <button class="b" onclick="showResult(${i})">📍 Ver</button>${x.k?.place ? '' : linksFor(x, x.name, x.zone || nearestZone(x))}
      ${x.local || x.k?.place ? '' : `<button class="b a" onclick="resultSave(${i},true)">➕ Ruta</button><button class="b" onclick="resultSave(${i},false)">⭐ Guardar</button>`}</div></div>`).join('')
      : '<div class="it note">Sin resultados. Prueba con otro nombre (p. ej. «Mosteiro de Alcobaça», «Alfama», «Óbidos»).</div>');
}
function closeMapSearch() { $('#mres').classList.remove('on'); }
function resultPoi(x) { // convierte un resultado de búsqueda en ficha que se puede guardar
  const id = 'search/' + x.osm;
  if (!POIS.get(id)) POIS.set(id, { id, name: x.name, lat: x.lat, lng: x.lng, t: Object.assign({}, x.tags, { [x.cls]: x.typ }),
    c: x.k.c || { icon: x.k.icon, label: x.k.label + (x.sub ? ' · ' + x.sub : ''), min: 30, score: 0, k: 'otro' } });
  return id;
}
function showResult(i) {
  const x = mapResults[i]; closeMapSearch();
  if (x.local) { map.setView([x.lat, x.lng], 16); openSheet(x.local); return; }
  if (x.k.place) { placeExplore(i); return; }
  if (tempMarker) tempMarker.remove();
  tempMarker = L.marker([x.lat, x.lng]).addTo(map);
  map.setView([x.lat, x.lng], 17); openPoi(resultPoi(x));
}
function placeExplore(i) {
  const x = mapResults[i]; closeMapSearch();
  let r = 1500;
  if (x.bbox) {
    const [s, n, w, e] = x.bbox;
    r = Math.round(Math.max(600, Math.min(3000, km({ lat: s, lng: w }, { lat: n, lng: e }) * 500)));
    map.fitBounds([[s, w], [n, e]], { maxZoom: 16 });
  } else map.setView([x.lat, x.lng], 15);
  setRef(x.name, x.lat, x.lng, r);
  nearCat = 'ver'; show('near'); toast(`Qué ver en ${x.name}`);
}
function resultSave(i, toRoute) {
  const x = mapResults[i]; closeMapSearch(); if (tempMarker) tempMarker.remove();
  poiSave(resultPoi(x), !!toRoute);
}
