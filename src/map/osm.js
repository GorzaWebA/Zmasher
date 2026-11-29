// Real streets from OpenStreetMap for a typed place name: Nominatim to find it, Overpass for the ways.
// Anything that fails (offline, rate limited, odd geometry) throws, and the caller falls back to the
// procedural generator. Data © OpenStreetMap contributors, ODbL; the plan margin carries the credit.
const NOMINATIM = 'https://nominatim.openstreetmap.org/search';
const OVERPASS = 'https://overpass-api.de/api/interpreter';
const W = 1150,
  H = 800;

const ROAD = {
  motorway: ['arterial', 16],
  trunk: ['arterial', 15],
  primary: ['arterial', 14],
  secondary: ['main', 12],
  tertiary: ['main', 10],
  unclassified: ['street', 8],
  residential: ['street', 7.5],
  living_street: ['street', 6.5],
  pedestrian: ['street', 6.5],
  service: ['street', 5.5],
};

async function getJSON(url, opts = {}, ms = 15000) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { ...opts, signal: ctl.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchOSMCity(name) {
  const geo = await getJSON(
    `${NOMINATIM}?format=json&limit=1&q=${encodeURIComponent(name)}`,
    { headers: { 'Accept-Language': 'en' } },
    10000,
  );
  if (!geo.length) throw new Error('place not found');
  const lat0 = parseFloat(geo[0].lat),
    lon0 = parseFloat(geo[0].lon);
  const mLat = 110540,
    mLon = 111320 * Math.cos((lat0 * Math.PI) / 180);
  const s = lat0 - H / 2 / mLat,
    n = lat0 + H / 2 / mLat,
    w = lon0 - W / 2 / mLon,
    e = lon0 + W / 2 / mLon;
  const bb = `${s.toFixed(6)},${w.toFixed(6)},${n.toFixed(6)},${e.toFixed(6)}`;
  const q = `[out:json][timeout:20];(way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|pedestrian|service)$"](${bb});way["waterway"~"^(river|canal)$"](${bb});way["natural"="water"](${bb});way["leisure"~"^(park|garden)$"](${bb});way["railway"="rail"](${bb}););out geom;`;
  const data = await getJSON(
    OVERPASS,
    { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } },
    25000,
  );
  return osmToMap(data, { lat0, lon0, mLat, mLon, name: geo[0].display_name?.split(',')[0] || name });
}

export function osmToMap(data, { lat0, lon0, mLat, mLon, name }) {
  const proj = g => {
    const out = [];
    for (const p of g)
      out.push(Math.round(((p.lon - lon0) * mLon + W / 2) * 10) / 10, Math.round(((lat0 - p.lat) * mLat + H / 2) * 10) / 10);
    return out;
  };
  const map = {
    v: 1,
    name,
    seed: 'osm:' + name,
    style: 'osm',
    w: W,
    h: H,
    core: { x: W / 2, y: H / 2 },
    roads: [],
    rivers: [],
    sea: [],
    rails: [],
    parks: [],
    landmarks: [],
    labels: [],
    attribution: '© OpenStreetMap contributors',
  };
  for (const el of data.elements || []) {
    if (el.type !== 'way' || !el.geometry || el.geometry.length < 2) continue;
    const tg = el.tags || {};
    const pts = proj(el.geometry);
    if (tg.highway && ROAD[tg.highway]) {
      const [kind, width] = ROAD[tg.highway];
      map.roads.push({
        pts,
        kind: tg.bridge && tg.bridge !== 'no' ? 'bridge' : kind,
        w: width,
        name: tg.name || tg.ref || (tg.highway === 'service' ? 'Service road' : 'Unnamed street'),
      });
    } else if (tg.waterway)
      map.rivers.push({ pts, w: tg.waterway === 'canal' ? 16 : parseFloat(tg.width) || 30, name: tg.name || 'River' });
    else if (tg.natural === 'water' && el.geometry.length > 3) map.sea.push({ pts, coast: pts });
    else if (tg.leisure && el.geometry.length > 3) map.parks.push({ pts, name: tg.name || 'Park' });
    else if (tg.railway) map.rails.push({ pts });
  }
  if (map.roads.length < 20) throw new Error('too few streets');
  return map;
}
