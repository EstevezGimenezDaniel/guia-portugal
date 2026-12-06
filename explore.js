'use strict';
/* Explorar: todos los monumentos, estatuas, puentes, torres, castillos, plazas… de OpenStreetMap en el mapa.
   Recorrido guiado desde tu posición. Añadir sitios compartidos desde Google Maps. */

/* ---------- Webs oficiales de entradas (comprobadas el 6/12/2026) ---------- */
const PDS = 'https://bilheteira.parquesdesintra.pt/';
const CARRIS = 'https://www.carris.pt/en/buy/occasional-journeys-2/';
const TICKETS = {
  pena: PDS, mouros: PDS, monserrate: PDS, pnsintra: PDS, capuchos: PDS, edla: PDS, cruzalta: PDS,
  regaleira: 'https://www.regaleira.pt/', castelo: 'https://castelodesaojorge.pt/',
  jeronimos: 'https://mosteirojeronimos.torrebelem.gov.pt/', torre: 'https://mosteirojeronimos.torrebelem.gov.pt/',
  oceanario: 'https://oceanario.pt/', gulbenkian: 'https://gulbenkian.pt/', maat: 'https://www.maat.pt/',
  padrao: 'https://padraodosdescobrimentos.pt/', carmo: 'https://www.museuarqueologicodocarmo.pt/',
  mfado: 'https://www.museudofado.pt/', cristorei: 'https://cristorei.pt/', ccb: 'https://www.ccb.pt/',
  coches: 'https://www.mncoches.gov.pt/', panteao: 'https://www.panteaonacional.gov.pt/',
  azulejo: 'https://www.museusemonumentos.pt/', alcobaca: 'https://mosteiroalcobaca.gov.pt/',
  batalha: 'https://mosteirobatalha.gov.pt/', buddha: 'https://bacalhoa.pt/pt/bacalhoa-buddha-eden',
  sjusta: CARRIS, bica: CARRIS, gloria: CARRIS,
};
function ticketBtn(url, label = '🎟️ Entradas / web oficial') {
  if (!url || !/^https?:\/\//i.test(url)) return '';
  return `<a class="b tk" href="${esc(url)}" target="_blank" rel="noopener">${label}</a>`;
}

/* ---------- Clasificación de lugares de OpenStreetMap ---------- */
const EX_FILTERS = [
  '["historic"~"^(monument|memorial|castle|fort|tower|palace|manor|church|monastery|ruins|city_gate|archaeological_site|pillory|aqueduct|bridge|citywalls|tomb|statue)$"]["name"]',
  '["tourism"~"^(attraction|museum|viewpoint|gallery|artwork)$"]["name"]',
  '["memorial"~"^(statue|bust)$"]',
  '["man_made"~"^(tower|lighthouse|bridge)$"]["name"]["tower:type"!~"communication|telecom"]',
  '["place"="square"]["name"]',
  '["amenity"="place_of_worship"]["name"]["wikidata"]',
  '["leisure"~"^(park|garden)$"]["name"]["wikidata"]',
  '["bridge"]["name"]["wikidata"]',
];
const KINDS = {
  castillo: ['🏰', 'Castillo / fortaleza', 40, 2], puerta: ['🏰', 'Puerta histórica', 10, 1], palacio: ['👑', 'Palacio', 8, 2],
  iglesia: ['⛪', 'Iglesia / monasterio', 10, 1], torre: ['🗼', 'Torre', 10, 1.5], faro: ['🗼', 'Faro', 10, 1.5],
  puente: ['🌉', 'Puente / acueducto', 10, 1.5], estatua: ['🗿', 'Estatua', 5, 1], busto: ['🗿', 'Busto', 3, .5],
  escultura: ['🗿', 'Escultura', 5, .8], monumento: ['🗽', 'Monumento', 8, 1.2], museo: ['🖼️', 'Museo', 30, 1.5],
  mirador: ['🌅', 'Mirador', 10, 1.8], plaza: ['⛲', 'Plaza', 10, 1.2], parque: ['🌳', 'Parque / jardín', 20, 1],
  ruinas: ['🏚️', 'Ruinas / arqueología', 10, 1.2], picota: ['🗽', 'Picota', 3, .5], tumba: ['⚱️', 'Tumba', 5, .4],
  arte: ['🎨', 'Arte urbano', 5, .6], atraccion: ['⭐', 'Atracción', 10, 1.5],
};
function classifyPOI(t) {
  if (!t) return null;
  const h = t.historic, tr = t.tourism, mm = t.man_made, mem = t.memorial, art = t.artwork_type;
  if (mem && /plaque|stolperstein|bench|blue_plaque|stone|war_memorial_plaque/.test(mem)) return null;
  if (t.natural || t.shop || t.amenity === 'restaurant' || t.amenity === 'cafe') return null; // árboles, tiendas, restaurantes
  let k = null;
  if (/^(palace|manor)$/.test(h) || /palace|manor|stately|palacio/.test(t.castle_type || '')) k = 'palacio';
  else if (/^(castle|fort|citywalls)$/.test(h)) k = 'castillo';
  else if (h === 'city_gate') k = 'puerta';
  else if (/^(church|monastery)$/.test(h) || t.amenity === 'place_of_worship') k = 'iglesia';
  else if (mm === 'lighthouse') k = 'faro';
  else if (h === 'tower' || mm === 'tower') k = 'torre';
  else if (/^(bridge|aqueduct)$/.test(h) || mm === 'bridge' || (t.bridge && t.wikidata)) k = 'puente';
  else if (mem === 'statue' || h === 'statue' || art === 'statue') k = 'estatua';
  else if (mem === 'bust' || art === 'bust') k = 'busto';
  else if (art === 'sculpture') k = 'escultura';
  else if (/^(monument|memorial)$/.test(h)) k = 'monumento';
  else if (/^(museum|gallery)$/.test(tr)) k = 'museo';
  else if (tr === 'viewpoint') k = 'mirador';
  else if (t.place === 'square') k = 'plaza';
  else if (/^(park|garden)$/.test(t.leisure)) k = 'parque';
  else if (/^(ruins|archaeological_site)$/.test(h)) k = 'ruinas';
  else if (h === 'pillory') k = 'picota';
  else if (h === 'tomb') k = 'tumba';
  else if (tr === 'artwork') k = 'arte';
  else if (tr === 'attraction') k = 'atraccion';
  if (!k) return null;
  const [icon, label, min, base] = KINDS[k];
  let score = base + (t.wikidata || t.wikipedia ? 2 : 0) + (tr === 'attraction' ? .5 : 0) + (t.heritage ? .8 : 0);
  return { k, icon, label, min, score };
}
const catOfKind = k => ({ mirador: 'mirador', museo: 'ver', parque: 'ver' }[k] || 'ver');

/* ---------- Consulta a Overpass (varios servidores a la vez) ---------- */
async function overpass(q, ms = 30000) {
  const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), ms);
  const ask = ep => fetch(ep, { method: 'POST', body: 'data=' + enc(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal: ctl.signal })
    .then(r => r.ok ? r.json() : Promise.reject(r.status)).then(j => Array.isArray(j.elements) ? j.elements : Promise.reject('no json'));
  try { return await Promise.any(OVERPASS.map(ask)); } catch (e) { return null; } finally { clearTimeout(timer); ctl.abort(); }
}
const POIS = new Map(); // id -> {id,name,lat,lng,t,c}
function toPoi(e) {
  const t = e.tags || {}, c = classifyPOI(t);
  const lat = e.lat ?? e.center?.lat, lng = e.lon ?? e.center?.lon;
  if (!c || lat == null) return null;
  const name = t['name:es'] || t.name || (c.k === 'estatua' || c.k === 'busto' ? (t.subject || t.inscription || c.label) : '');
  if (!name) return null;
  const p = { id: e.type + '/' + e.id, name, lat, lng, t, c };
  POIS.set(p.id, p); return p;
}
const exploreQuery = area => `[out:json][timeout:25];(${EX_FILTERS.map(f => 'nwr' + f + area).join(';')};);out center tags 600;`;

/* ---------- Capa Explorar en el mapa ---------- */
let exLayer = null, exBoxes = [], exTimer = null, exBusy = false, exHinted = false;
NEAR_CATS.ver = { name: '🏛️ Monumentos y más', r: 1000, q: EX_FILTERS.join(';nwr(around:R,LAT,LNG)') };

function exploreInit() {
  exLayer = L.layerGroup().addTo(map);
  if (state.explore === undefined) state.explore = true;
  if (state.refPt) NEAR_CATS.ver.r = state.refPt.r || 1000;
  const b = document.createElement('button');
  b.className = 'fab'; b.id = 'btn-ex'; b.style.top = '162px';
  b.onclick = () => { state.explore = !state.explore; save(); exploreBtn(); state.explore ? exploreMove(true) : exLayer.clearLayers(); };
  $('#v-map').appendChild(b); exploreBtn();
  map.on('moveend', () => { clearTimeout(exTimer); exTimer = setTimeout(() => exploreMove(), 500); });
  exploreMove();
}
function exploreBtn() { const b = $('#btn-ex'); b.textContent = Object.values(zoneLoading).some(Boolean) ? '⏳ Cargando zona…' : state.explore ? '🔭 Explorar: sí' : '🔭 Explorar: no'; b.classList.toggle('on', !!state.explore); }
async function exploreMove(force) {
  if (!state.explore || !map) return;
  // Con una zona elegida, primero se carga la zona entera (una sola consulta); luego, lo que quede fuera, según se mueva el mapa.
  if (state.zone !== 'all' && ZONES[state.zone] && !zoneLoaded[state.zone]
    && (map.getZoom() < 15 || zoneBoxes(state.zone).some(b => b.contains(map.getCenter())))) { exploreZone(state.zone); return; }
  if (map.getZoom() < 15) {
    if (state.zone !== 'all' && zoneLoaded[state.zone] && map.getZoom() >= 10) { renderExplore(); return; }
    exLayer.clearLayers();
    if (!exHinted && map.getZoom() >= 12) { exHinted = true; toast('Acerca el mapa para ver todos los monumentos'); }
    return;
  }
  const v = map.getBounds();
  const covered = exBoxes.some(b => b.contains(v));
  renderExplore();
  if (covered || exBusy) return;
  exBusy = true;
  const b = v.pad(0.35);
  const els = await overpass(exploreQuery(`(${b.getSouth().toFixed(5)},${b.getWest().toFixed(5)},${b.getNorth().toFixed(5)},${b.getEast().toFixed(5)})`));
  exBusy = false;
  if (els) { els.forEach(toPoi); exBoxes.push(b); renderExplore(); }
  else toast('No se pudieron cargar los monumentos (servidor ocupado). Mueve el mapa para reintentar.');
}
/* ---------- Explorar toda una zona al elegirla arriba ---------- */
const zoneLoaded = {}, zoneLoading = {}, zoneTries = {};
// Agrupa los sitios de la zona en núcleos (p. ej. Óbidos / Buddha Eden / Peniche) y devuelve un recuadro por núcleo.
function zoneBoxes(zone) {
  const its = Object.values(state.items).filter(it => it.zone === zone);
  if (!its.length) { const c = ZONES[zone].c; its.push({ lat: c[0], lng: c[1] }); }
  const groups = [];
  for (const it of its) {
    const g = groups.find(g => g.some(o => km(o, it) < 4));
    g ? g.push(it) : groups.push([it]);
  }
  return groups.map(g => padKm(L.latLngBounds(g.map(i => [i.lat, i.lng])), 1.2));
}
function padKm(b, k) {
  const dLat = k / 111, dLng = k / (111 * Math.cos(b.getCenter().lat * Math.PI / 180));
  return L.latLngBounds([b.getSouth() - dLat, b.getWest() - dLng], [b.getNorth() + dLat, b.getEast() + dLng]);
}
const bboxStr = b => `(${b.getSouth().toFixed(5)},${b.getWest().toFixed(5)},${b.getNorth().toFixed(5)},${b.getEast().toFixed(5)})`;
async function exploreZone(zone) {
  if (!ZONES[zone] || zone === 'all') return;
  if (!state.explore) { state.explore = true; save(); exploreBtn(); }
  if (zoneLoaded[zone]) { renderExplore(); return; }
  if (zoneLoading[zone]) return;
  zoneLoading[zone] = true;
  toast('🔭 Cargando lo que hay que ver en ' + ZONES[zone].name + '…');
  const boxes = zoneBoxes(zone);
  const q = `[out:json][timeout:40];(${boxes.map(b => EX_FILTERS.map(f => 'nwr' + f + bboxStr(b)).join(';')).join(';')};);out center tags 3000;`;
  const btn = $('#btn-ex'); btn.textContent = '⏳ Cargando zona…';
  const els = await overpass(q, 50000);
  zoneLoading[zone] = false; exploreBtn();
  if (!els) {
    // Servidores ocupados: se reintenta solo (hasta 3 veces) mientras sigas en esa zona.
    zoneTries[zone] = (zoneTries[zone] || 0) + 1;
    if (zoneTries[zone] <= 3) { toast('Servidor ocupado, reintentando…'); setTimeout(() => { if (state.zone === zone) exploreZone(zone); }, 6000 * zoneTries[zone]); }
    else { zoneTries[zone] = 0; toast('No se pudo cargar la zona ahora. Vuelve a elegirla en un rato.'); }
    return;
  }
  zoneTries[zone] = 0;
  els.forEach(toPoi); exBoxes.push(...boxes); zoneLoaded[zone] = true;
  if (state.zone === zone) {
    const n = [...POIS.values()].filter(p => boxes.some(b => b.contains([p.lat, p.lng]))).length;
    toast(`🔭 ${n} sitios para ver en ${ZONES[zone].name}. Acerca el mapa para ver todos.`);
    renderExplore();
  }
}
function savedNear(p) { return Object.values(state.items).some(it => (it.osm && it.osm === p.id) || (km(it, p) < 0.03 && norm(it.name).slice(0, 8) === norm(p.name).slice(0, 8)) || km(it, p) < 0.012); }
function renderExplore() {
  if (!exLayer) return;
  exLayer.clearLayers();
  const z = map.getZoom(), zoneMode = state.zone !== 'all' && zoneLoaded[state.zone];
  if (!state.explore || z < (zoneMode ? 10 : 15)) return;
  const v = map.getBounds().pad(0.1);
  // Con el mapa lejos solo se pintan los sitios más destacados; al acercar aparecen todos.
  const max = z >= 17 ? 400 : z >= 15 ? 250 : z >= 14 ? 160 : z >= 13 ? 100 : 60;
  const list = [...POIS.values()].filter(p => v.contains([p.lat, p.lng]) && !savedNear(p) && (z >= 14 || p.c.score >= 2))
    .sort((a, b) => b.c.score - a.c.score).slice(0, max);
  for (const p of list) {
    const ic = L.divIcon({ className: '', html: `<div class="mk x${p.c.score >= 3 ? ' big' : ''}">${p.c.icon}</div>`, iconSize: [24, 24], iconAnchor: [12, 12] });
    L.marker([p.lat, p.lng], { icon: ic, zIndexOffset: Math.round(p.c.score * 10) }).on('click', ev => { L.DomEvent.stopPropagation(ev); openPoi(p.id); }).addTo(exLayer);
  }
}

/* ---------- Ficha de un lugar explorado ---------- */
function poiWeb(t) { return t.website || t['contact:website'] || t.url || ''; }
function openPoi(id) {
  const p = POIS.get(id); if (!p) return;
  const t = p.t, d = pos ? ` · a ${fmtKm(km(pos, p))} de ti` : '';
  const fee = t.fee === 'yes' ? '💶 Entrada de pago' : t.fee === 'no' ? '🆓 Entrada gratuita' : '';
  const saved = Object.values(state.items).find(it => it.osm === p.id);
  $('#sheet').innerHTML = `
    <div class="grab" onclick="closeSheet()"></div>
    <button class="x" onclick="closeSheet()" aria-label="Cerrar">✕</button>
    <div class="t">${p.c.icon} ${esc(p.name)}</div>
    <div class="s">${esc(p.c.label)}${d}</div>
    <div class="btns">${linksFor(p, p.name, nearestZone(p))}${reviewsLink(p.name + ' ' + (t['addr:city'] || ''), p)}</div>
    <div class="btns">${ticketBtn(poiWeb(t))}${wikiLink(t)}</div>
    ${fee || t.opening_hours ? `<div class="s" style="margin-top:6px">${fee}${fee && t.opening_hours ? ' · ' : ''}${t.opening_hours ? '🕒 ' + esc(t.opening_hours) : ''}</div>` : ''}
    ${t.description ? `<div class="tip">${esc(t['description:es'] || t.description)}</div>` : ''}
    ${t.inscription ? `<div class="tip">«${esc(t.inscription.slice(0, 200))}»</div>` : ''}
    <div id="wsum" class="tip"></div>
    <div class="btns">${saved ? `<button class="b" onclick="openSheet('${saved.id}')">⭐ Ya guardado</button>` :
      `<button class="b a" onclick="poiSave('${p.id}',true)">➕ Añadir a mi ruta</button><button class="b" onclick="poiSave('${p.id}',false)">⭐ Guardar</button>`}</div>`;
  $('#sheet').scrollTop = 0; $('#sheet').classList.add('open');
  wikiSummary(t).then(s => { const el = $('#wsum'); if (el && s && $('#sheet .t')?.textContent.includes(p.name)) el.innerHTML = s; });
}
function wikiTitle(t) {
  const w = t['wikipedia:es'] ? 'es:' + t['wikipedia:es'] : t.wikipedia; if (!w || !w.includes(':')) return null;
  const i = w.indexOf(':'); return { lang: w.slice(0, i), title: w.slice(i + 1) };
}
function wikiLink(t) { const w = wikiTitle(t); return w ? `<a class="b" href="https://${esc(w.lang)}.wikipedia.org/wiki/${enc(w.title.replace(/ /g, '_'))}" target="_blank" rel="noopener">📖 Wikipedia</a>` : ''; }
const wikiCache = {};
async function wikiSummary(t) {
  let w = wikiTitle(t); if (!w) return '';
  const key = w.lang + ':' + w.title; if (key in wikiCache) return wikiCache[key];
  try {
    if (w.lang !== 'es') { // busca la versión en español si existe
      const j = await (await fetch(`https://${w.lang}.wikipedia.org/w/api.php?action=query&format=json&origin=*&prop=langlinks&lllang=es&titles=${enc(w.title)}`)).json();
      const pg = Object.values(j.query?.pages || {})[0]; const es = pg?.langlinks?.[0]?.['*'];
      if (es) w = { lang: 'es', title: es };
    }
    const s = await (await fetch(`https://${w.lang}.wikipedia.org/api/rest_v1/page/summary/${enc(w.title.replace(/ /g, '_'))}`)).json();
    const img = s.thumbnail?.source ? `<img class="thumb" style="float:right;margin:0 0 6px 8px" src="${esc(s.thumbnail.source)}" alt="" loading="lazy">` : '';
    return (wikiCache[key] = s.extract ? img + esc(s.extract.slice(0, 450)) + (s.extract.length > 450 ? '…' : '') : '');
  } catch (e) { return ''; }
}
function poiSave(id, toRoute) {
  const p = POIS.get(id); if (!p) return;
  const nid = addCustom(p, p.name, catOfKind(p.c.k), { tip: p.c.label + (p.t.description ? ' · ' + p.t.description : ''), osm: p.id, web: poiWeb(p.t), min: p.c.min });
  if (toRoute) addToRoute(nid); else { renderAll(); toast('Guardado ⭐'); }
  openSheet(nid);
}

/* ---------- «¿Qué hay aquí?» (mantener pulsado el mapa) ---------- */
async function openHere(ll) {
  const p = { lat: ll.lat, lng: ll.lng };
  $('#sheet').innerHTML = `<div class="grab" onclick="closeSheet()"></div><button class="x" onclick="closeSheet()">✕</button>
    <div class="t">📍 ¿Qué hay aquí?</div><div id="herel" class="note">Buscando lugares en este punto…</div>
    <div class="btns"><button class="b a" onclick="refHere(${p.lat},${p.lng})">📌 Poner marcador y ver qué hay cerca</button>
    <button class="b" onclick="hereSaveName(${p.lat},${p.lng})">⭐ Guardar este punto</button></div>`;
  $('#sheet').classList.add('open');
  const els = await overpass(`[out:json][timeout:15];(nwr(around:70,${p.lat.toFixed(6)},${p.lng.toFixed(6)})["name"];);out center tags 40;`, 20000);
  const box = $('#herel'); if (!box) return;
  if (!els) { box.textContent = 'No se pudo consultar. Puedes guardar el punto con un nombre.'; return; }
  const list = els.map(e => {
    const t = e.tags || {}, lat = e.lat ?? e.center?.lat, lng = e.lon ?? e.center?.lon;
    if (lat == null || (t.highway && !t.historic && !t.tourism) || t.boundary || t.route || t.landuse || t.waterway) return null;
    const id = e.type + '/' + e.id;
    const c = classifyPOI(t) || { icon: '📌', label: kindOf(t), min: 20, score: 0, k: 'otro' };
    const q = { id, name: t['name:es'] || t.name, lat, lng, t, c }; POIS.set(id, q); return q;
  }).filter(Boolean).sort((a, b) => km(p, a) - km(p, b)).slice(0, 15);
  box.className = '';
  box.innerHTML = list.length ? list.map(q => `<div class="card" style="margin:6px 0"><div class="row"><div style="flex:1" onclick="openPoi('${q.id}')">
      <div class="t">${q.c.icon} ${esc(q.name)}</div><div class="s">${esc(q.c.label)} · ${fmtKm(km(p, q))}</div></div>
      <button class="b" onclick="poiSave('${q.id}',false)">⭐</button><button class="b a" onclick="poiSave('${q.id}',true)">➕</button></div></div>`).join('')
    : '<div class="note">No hay lugares con nombre en este punto.</div>';
}
function hereSaveName(lat, lng) {
  const name = prompt('Nombre para este punto (p. ej. "Coche", "Hotel"):');
  if (name) { const id = addCustom({ lat, lng }, name.trim()); renderAll(); openSheet(id); }
}

/* ---------- Añadir desde Google Maps (Compartir → Guía PT) o pegando un enlace ---------- */
function coordsFrom(s) {
  const pats = [/@(-?\d{1,2}\.\d{3,}),(-?\d{1,3}\.\d{3,})/, /!3d(-?\d{1,2}\.\d{3,})!4d(-?\d{1,3}\.\d{3,})/,
    /[?&](?:q|query|ll|destination|center)=(-?\d{1,2}\.\d{3,})(?:,|%2C)\s*(-?\d{1,3}\.\d{3,})/, /^\s*(-?\d{1,2}\.\d{3,})\s*,\s*(-?\d{1,3}\.\d{3,})\s*$/];
  for (const r of pats) { const m = s.match(r); if (m) return { lat: +m[1], lng: +m[2] }; }
  return null;
}
function handleSharedText(raw, title = '') {
  const text = String(raw || '').trim();
  const c = coordsFrom(text);
  const noUrl = text.replace(/https?:\/\/\S+/g, '').trim();
  let name = (title || noUrl.split(/\n|·| - /)[0] || '').trim().replace(/^["“]|["”]$/g, '');
  const addr = noUrl.split('\n').slice(1).join(' ').trim();
  show('map');
  if (c) {
    const id = 'share/' + Date.now();
    POIS.set(id, { id, name: name || 'Sitio compartido', lat: c.lat, lng: c.lng, t: {}, c: { icon: '📌', label: 'Compartido desde un mapa', min: 30, score: 0, k: 'otro' } });
    map.setView([c.lat, c.lng], 17); openPoi(id); return;
  }
  if (name) { $('#mq').value = name; mapSearch(name + (addr && name.length < 4 ? ' ' + addr : '')); toast('Elige el sitio y pulsa ⭐ para guardarlo'); }
  else toast('No he podido leer el sitio compartido. Escribe su nombre en el buscador.');
}
function handleShare() {
  const u = new URL(location.href), sp = u.searchParams;
  if (!sp.has('share') && !sp.has('text') && !sp.has('url')) return;
  const text = [sp.get('text'), sp.get('url')].filter(Boolean).join('\n');
  history.replaceState(null, '', u.pathname);
  setTimeout(() => handleSharedText(text, sp.get('title') || ''), 600);
}

/* ---------- Recorrido guiado ---------- */
const TOUR_H = [1, 2, 3, 5];
async function buildTour() {
  const start = state.refPt || pos || here(); if (!start) { toast('Necesito tu ubicación'); return; }
  const hours = state.tourH || 2, budget = hours * 60, R = Math.min(2.5, 0.6 + hours * 0.45);
  $('#tourbox').innerHTML = '<div class="note">Buscando lugares interesantes a tu alrededor…</div>';
  const els = await overpass(exploreQuery(`(around:${Math.round(R * 1000)},${start.lat.toFixed(5)},${start.lng.toFixed(5)})`));
  const cands = [];
  for (const it of Object.values(state.items)) if (!it.visited && it.cat !== 'trans' && km(start, it) <= R)
    cands.push({ name: it.name, lat: it.lat, lng: it.lng, id: it.id, icon: CATS[it.cat]?.icon || '⭐', label: it.tip ? it.tip.slice(0, 60) : 'Recomendado', min: Math.min(it.min || 20, 30), score: 5 });
  (els || []).forEach(e => { const p = toPoi(e); if (p && p.c.score >= 1.5) cands.push({ name: p.name, lat: p.lat, lng: p.lng, poi: p.id, icon: p.c.icon, label: p.c.label, min: p.c.min, score: p.c.score }); });
  // quita duplicados (mismo sitio en la guía y en OpenStreetMap)
  const uniq = [];
  for (const c of cands.sort((a, b) => b.score - a.score)) if (!uniq.some(u => km(u, c) < 0.04 || norm(u.name) === norm(c.name))) uniq.push(c);
  const walk = (a, b) => km(a, b) * 1.3 / 4.5 * 60;
  const pick = []; let cur = start, used = 0;
  while (pick.length < 20) {
    let best = null, bv = 0;
    for (const c of uniq) {
      if (pick.includes(c)) continue;
      const w = walk(cur, c), cost = w + c.min;
      if (used + cost > budget) continue;
      const v = c.score / (w + 4);
      if (v > bv) { bv = v; best = c; }
    }
    if (!best) break;
    used += walk(cur, best) + best.min; pick.push(best); cur = best;
  }
  if (!pick.length) { $('#tourbox').innerHTML = '<div class="empty">No he encontrado lugares cerca. Prueba con más tiempo o desde otra zona.</div>'; return; }
  const ordered = optimizeGroup(pick, start);
  state.tour = { stops: ordered, i: 0, h: hours, from: { lat: start.lat, lng: start.lng } };
  save(); renderTour(); renderMap();
  if (!els) toast('Sin conexión con OpenStreetMap: recorrido solo con sitios de la guía');
}
function tourStep(delta) {
  const T = state.tour; if (!T) return;
  T.i = Math.max(0, Math.min(T.stops.length, T.i + delta)); save(); renderTour(); renderMap();
  if (T.i >= T.stops.length) toast('🎉 ¡Recorrido completado!');
}
function tourEnd() { if (!confirm('¿Terminar el recorrido?')) return; state.tour = null; save(); renderTour(); renderMap(); }
function tourToRoute() {
  const T = state.tour; if (!T) return;
  for (const s of T.stops.slice(T.i)) {
    if (s.id) { const it = state.items[s.id]; it.inRoute = true; if (!state.order.includes(s.id)) state.order.push(s.id); }
    else { const nid = addCustom(s, s.name, 'ver', { tip: s.label, osm: s.poi, min: s.min }); state.items[nid].inRoute = true; state.order.push(nid); }
  }
  optimize('all'); save(); renderAll(); toast('Paradas añadidas a Mi ruta');
}
function tourOpen(k) { const s = state.tour.stops[k]; if (s.id) openSheet(s.id); else if (s.poi && POIS.get(s.poi)) openPoi(s.poi); else { map.setView([s.lat, s.lng], 17); show('map'); } }
function tourCheck() {
  const T = state.tour; if (!T || !pos || T.i >= T.stops.length) return;
  const s = T.stops[T.i];
  if (km(pos, s) < 0.035) {
    if (navigator.vibrate) navigator.vibrate(200);
    toast(`📍 Has llegado: ${s.name}`);
    T.i++; save(); renderMap(); if ($('#v-tour.act')) renderTour();
  } else if ($('#v-tour.act')) renderTourHead();
}
function renderTourHead() {
  const T = state.tour, el = $('#tourhead'); if (!T || !el || T.i >= T.stops.length) return;
  const s = T.stops[T.i], from = pos || (T.i ? T.stops[T.i - 1] : T.from), d = km(from, s);
  el.innerHTML = `<div class="s">Parada ${T.i + 1} de ${T.stops.length} · ${fmtKm(d * 1.3)} · ${fmtMin(d * 1.3 / 4.5 * 60)} a pie</div>
    <div class="t" style="font-size:19px;margin:4px 0" onclick="tourOpen(${T.i})">${s.icon} ${esc(s.name)}</div><div class="s">${esc(s.label)}</div>
    <div class="btns">${linksFor(s, s.name, nearestZone(s))}${ticketBtn(s.id ? TICKETS[s.id] || state.items[s.id]?.web : POIS.get(s.poi) && poiWeb(POIS.get(s.poi).t))}</div>
    <div class="btns"><button class="b a" onclick="tourStep(1)">✅ Visto, siguiente</button><button class="b" onclick="tourStep(1)">⏭️ Saltar</button>
    ${T.i ? '<button class="b" onclick="tourStep(-1)">↩️ Anterior</button>' : ''}<button class="b" onclick="tourOpen(${T.i})">ℹ️ Info</button></div>`;
}
function renderTour() {
  const box = $('#tourbox'); if (!box) return;
  $('#tourfrom').innerHTML = state.refPt ? `Desde el marcador 📌 <b>${esc(state.refPt.name)}</b> · <a href="#" onclick="clearRef();renderTour();return false">usar mi posición</a>`
    : pos ? 'Desde tu posición. Para empezar en otro sitio, mantén pulsado el mapa y pon un marcador.' : 'Sin GPS: desde el centro del mapa';
  $('#tourh').innerHTML = TOUR_H.map(h => `<button class="chip ${(state.tourH || 2) === h ? 'act' : ''}" onclick="state.tourH=${h};save();renderTour()">${h} h</button>`).join('');
  const T = state.tour;
  if (!T) { box.innerHTML = `<div class="empty">Elige cuánto tiempo tienes y pulsa «Crear recorrido».<br>Te propondré los lugares más interesantes cerca de ti, en orden para ir andando de uno a otro.</div>`; return; }
  if (T.i >= T.stops.length) { box.innerHTML = '<div class="card"><div class="t">🎉 ¡Recorrido completado!</div><div class="btns"><button class="b p" onclick="state.tour=null;save();buildTour()">🧭 Crear otro desde aquí</button></div></div>'; return; }
  let html = '<div class="card" id="tourhead" style="border:2px solid var(--acc)"></div><h2>Próximas paradas</h2>';
  let prev = T.stops[T.i], tot = 0;
  T.stops.forEach((s, k) => {
    if (k < T.i) return;
    if (k > T.i) { const d = km(prev, s); tot += d; html += `<div class="leg">↓ ${fmtKm(d * 1.3)} · ${fmtMin(d * 1.3 / 4.5 * 60)} a pie</div>`; }
    html += `<div class="card"><div class="row"><div class="num" style="background:var(--acc)">${k + 1}</div><div style="flex:1;min-width:0" onclick="tourOpen(${k})">
      <div class="t">${s.icon} ${esc(s.name)}</div><div class="s">${esc(s.label)} · ≈ ${fmtMin(s.min)}</div></div></div></div>`;
    prev = s;
  });
  const done = T.stops.slice(0, T.i);
  if (done.length) html += `<div class="note">Hechas: ${done.map(s => esc(s.name)).join(', ')}</div>`;
  html += `<div class="btns" style="margin-top:10px"><button class="b" onclick="tourToRoute()">➕ Pasar a Mi ruta</button><button class="b" onclick="state.tour=null;save();buildTour()">🔄 Rehacer desde aquí</button><button class="b" onclick="tourEnd()">🗑️ Terminar</button></div>`;
  box.innerHTML = html; renderTourHead();
}
function drawTour(target) {
  const T = state.tour; if (!T || T.i >= T.stops.length) return;
  const rest = T.stops.slice(T.i);
  const pts = rest.map(s => [s.lat, s.lng]);
  if (pos) L.polyline([[pos.lat, pos.lng], pts[0]], { color: '#e36414', weight: 3, dashArray: '4 8', opacity: .8 }).addTo(target);
  L.polyline(pts, { color: '#e36414', weight: 4, opacity: .8 }).addTo(target);
  rest.forEach((s, j) => {
    const k = T.i + j;
    L.marker([s.lat, s.lng], { icon: icon('t' + (j === 0 ? ' now' : ''), k + 1), zIndexOffset: 900 - j }).on('click', ev => { L.DomEvent.stopPropagation(ev); tourOpen(k); }).addTo(target);
  });
}
