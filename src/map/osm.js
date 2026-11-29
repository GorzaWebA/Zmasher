// Real streets from OpenStreetMap for a typed place name: Nominatim to find it, Overpass for the ways.
// Every failure throws an OSMError whose `kind` says what went wrong, so the screen can tell the player
// something true: offline, no such town, the street servers busy, or too few streets to plan on.
// Data © OpenStreetMap contributors, ODbL; the plan margin carries the credit.
const NOMINATIM = 'https://nominatim.openstreetmap.org/search';
// The public Overpass servers are often busy; try each in turn before giving up.
const OVERPASS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
];

export class OSMError extends Error {
  constructor(kind, detail = '') {
    super(detail || kind);
    this.kind = kind;
  }
}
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

// Finds the place, preferring towns and cities so 'Poland' or a county doesn't win over a settlement.
async function findPlace(name) {
  const ask = extra =>
    getJSON(`${NOMINATIM}?format=jsonv2&limit=1${extra}&q=${encodeURIComponent(name)}`, { headers: { 'Accept-Language': 'en' } }, 12000);
  let geo;
  try {
    geo = await ask('&featureType=settlement');
    if (!geo.length) geo = await ask('');
  } catch (e) {
    throw new OSMError('search', String(e.message || e));
  }
  if (!geo.length) throw new OSMError('notFound');
  return geo[0];
}

async function fetchWays(query) {
  let last = '';
  for (const url of OVERPASS) {
    try {
      const data = await getJSON(
        url,
        { method: 'POST', body: 'data=' + encodeURIComponent(query), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } },
        20000,
      );
      // An overloaded server can answer 200 with a 'remark' and no elements; that's a failure too.
      if (data.remark && !data.elements?.length) throw new Error(data.remark.slice(0, 60));
      return data;
    } catch (e) {
      last = String(e.message || e);
    }
  }
  throw new OSMError('busy', last);
}

export async function fetchOSMCity(name) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new OSMError('offline');
  const geo = await findPlace(name);
  const lat0 = parseFloat(geo.lat),
    lon0 = parseFloat(geo.lon);
  const mLat = 110540,
    mLon = 111320 * Math.cos((lat0 * Math.PI) / 180);
  const s = lat0 - H / 2 / mLat,
    n = lat0 + H / 2 / mLat,
    w = lon0 - W / 2 / mLon,
    e = lon0 + W / 2 / mLon;
  const bb = `${s.toFixed(6)},${w.toFixed(6)},${n.toFixed(6)},${e.toFixed(6)}`;
  const q = `[out:json][timeout:20];(way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|pedestrian|service)$"](${bb});way["waterway"~"^(river|canal)$"](${bb});way["natural"="water"](${bb});way["leisure"~"^(park|garden)$"](${bb});way["railway"="rail"](${bb}););out geom;`;
  const data = await fetchWays(q);
  return osmToMap(data, { lat0, lon0, mLat, mLon, name: geo.name || geo.display_name?.split(',')[0] || name });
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
        // An unnamed way stays unnamed; the radio then names the grid square instead of 'Unnamed street'.
        name: tg.name || tg.ref || '',
      });
    } else if (tg.waterway)
      map.rivers.push({ pts, w: tg.waterway === 'canal' ? 16 : parseFloat(tg.width) || 30, name: tg.name || 'River' });
    else if (tg.natural === 'water' && el.geometry.length > 3) map.sea.push({ pts, coast: pts });
    else if (tg.leisure && el.geometry.length > 3) map.parks.push({ pts, name: tg.name || 'Park' });
    else if (tg.railway) map.rails.push({ pts });
  }
  if (map.roads.length < 20) throw new OSMError('sparse', `${map.roads.length} streets`);
  return map;
}
