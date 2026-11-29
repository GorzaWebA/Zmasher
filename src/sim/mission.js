import { Rng } from '../core/rng.js';
import { T, CELL, isWalkableTerrain } from '../map/grid.js';
import { streetNameAt } from './placement.js';

// Outbreak sites are fixed per mission seed so a plan can be built around them and replayed.
export function pickOutbreaks(map, grid, mission) {
  if (mission.outbreaks?.length)
    return scatterSites(
      map,
      grid,
      mission,
      mission.outbreaks.map(o => ({ ...o })),
    );
  const rng = new Rng('outbreak:' + (mission.seed ?? map.seed));
  const n = mission.sites ?? 2;
  const perSite = mission.casesPerSite ?? 6;
  const core = map.core || { x: map.w / 2, y: map.h / 2 };
  const cand = [];
  for (let c = 0; c < grid.terrain.length; c++) {
    const t = grid.terrain[c];
    if (t !== T.ROAD && t !== T.PARK) continue;
    const x = ((c % grid.cols) + 0.5) * CELL,
      y = (Math.floor(c / grid.cols) + 0.5) * CELL;
    if (x < 50 || y < 50 || x > map.w - 50 || y > map.h - 50) continue;
    const d = Math.hypot(x - core.x, y - core.y);
    const minD = mission.siteMinCore ?? 110;
    if (d < minD) continue;
    cand.push([x, y]);
  }
  const sites = [];
  const minGap = Math.min(map.w, map.h) * (n > 3 ? 0.22 : 0.34);
  for (let tries = 0; tries < 4000 && sites.length < n; tries++) {
    const [x, y] = rng.pick(cand);
    if (sites.some(s => Math.hypot(s.x - x, s.y - y) < minGap)) continue;
    sites.push({ x, y, count: perSite });
  }
  // Outbreaks aren't shared out evenly: the first site found is the big one, later ones smaller.
  const total = perSite * sites.length,
    share = [1.5, 1, 0.7, 0.55].slice(0, sites.length),
    sum = share.reduce((a, b) => a + b, 0);
  let left = total;
  sites.forEach((s, k) => {
    s.count = k === sites.length - 1 ? left : Math.max(3, Math.round((total * share[k]) / sum));
    left -= s.count;
  });
  for (const s of sites) s.street = streetNameAt(map, grid, s.x, s.y);
  return scatterSites(map, grid, mission, sites);
}

function scatterSites(map, grid, mission, sites) {
  const mul = mission.outbreakMul || 1;
  for (const s of sites) s.count = Math.round(s.count * mul);
  if (!mission.scatter) return sites;
  const rng = new Rng('scatter:' + (mission.seed ?? map.seed));
  const out = [];
  for (const s of sites) {
    const parts = mission.scatter;
    const each = Math.max(1, Math.ceil((s.count / parts) * 1.4));
    out.push({ ...s, count: each });
    // Scattered means scattered: the extra sites land anywhere in the town, at least a sixth of its width apart.
    const gap = Math.min(map.w, map.h) / 6;
    for (let k = 1; k < parts; k++) {
      for (let tries = 0; tries < 400; tries++) {
        const x = rng.range(60, map.w - 60),
          y = rng.range(60, map.h - 60);
        const c = Math.floor(y / CELL) * grid.cols + Math.floor(x / CELL);
        if (grid.terrain[c] !== T.ROAD) continue;
        if (out.some(o => Math.hypot(o.x - x, o.y - y) < gap) || sites.some(o => Math.hypot(o.x - x, o.y - y) < gap)) continue;
        out.push({ x, y, count: each, street: streetNameAt(map, grid, x, y) });
        break;
      }
    }
  }
  return out;
}

// Weighted civilian spawn: denser in the old town and along main streets, thinner in the suburbs.
export function spawnCivilians(map, grid, count, rng, outbreaks) {
  const core = map.core || { x: map.w / 2, y: map.h / 2 };
  const R = Math.min(map.w, map.h);
  const cells = [],
    weights = [];
  let total = 0;
  for (let c = 0; c < grid.terrain.length; c++) {
    const t = grid.terrain[c];
    if (!isWalkableTerrain(t) || t === T.BRIDGE || t === T.PIER) continue;
    const x = ((c % grid.cols) + 0.5) * CELL,
      y = (Math.floor(c / grid.cols) + 0.5) * CELL;
    const d = Math.hypot(x - core.x, y - core.y) / R;
    // Thin in the suburbs, thick in the centre, and gathered round the market, the station and the churches.
    let w = 0.25 + 1.6 * Math.exp(-d * d * 5);
    for (const lm of map.landmarks || []) {
      const g = Math.hypot(lm.x - x, lm.y - y);
      if (g < 90) w += 1.2 * Math.exp(-(g * g) / 900);
    }
    if (t === T.PLAZA) w *= 2.2;
    if (t === T.PARK) w *= 0.5;
    for (const o of outbreaks) if (Math.hypot(o.x - x, o.y - y) < 40) w *= 0.2;
    cells.push(c);
    total += w;
    weights.push(total);
  }
  const out = [];
  for (let i = 0; i < count; i++) {
    const r = rng.next() * total;
    let lo = 0,
      hi = weights.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (weights[mid] < r) lo = mid + 1;
      else hi = mid;
    }
    const c = cells[lo];
    out.push([((c % grid.cols) + rng.range(0.15, 0.85)) * CELL, (Math.floor(c / grid.cols) + rng.range(0.15, 0.85)) * CELL]);
  }
  return out;
}

// Later arrivals walk in along a main road from the edge of the plan, so the clock matters
// even when the first sites are contained. Entry points are fixed per mission so plans can use them.
export function pickArrivals(map, grid, mission) {
  const list = mission.arrivals || [];
  if (!list.length) return [];
  const rng = new Rng('arrive:' + (mission.seed ?? map.seed));
  const ends = [];
  for (const r of map.roads) {
    if (r.kind !== 'arterial' && r.kind !== 'main' && r.kind !== 'ring') continue;
    for (const end of [0, 1]) {
      const p = r.pts,
        n = p.length;
      const x = end ? p[n - 2] : p[0],
        y = end ? p[n - 1] : p[1];
      const edge = Math.min(x, y, map.w - x, map.h - y);
      if (edge > 24) continue;
      const cx = Math.max(6, Math.min(map.w - 6, x)),
        cy = Math.max(6, Math.min(map.h - 6, y));
      const c = Math.floor(cy / CELL) * grid.cols + Math.floor(cx / CELL);
      if (!isWalkableTerrain(grid.terrain[c])) continue;
      ends.push({ x: cx, y: cy, road: r.name, kind: r.kind });
    }
  }
  if (!ends.length) return [];
  const core = map.core || { x: map.w / 2, y: map.h / 2 };
  const sites = pickOutbreaks(map, grid, { ...mission, arrivals: [] });
  const out = [];
  // Arrivals come in from a different direction than the outbreak, so they are a second problem, not more of the first.
  for (const a of list) {
    const scored = ends.map(e => ({
      e,
      s:
        (e.kind === 'arterial' ? 200 : 0) +
        rng.range(0, 160) +
        Math.min(...out.map(o => Math.hypot(o.x - e.x, o.y - e.y)), 600) * 0.4 +
        Math.min(...sites.map(o => Math.hypot(o.x - e.x, o.y - e.y)), 700) * 0.6 -
        Math.hypot(e.x - core.x, e.y - core.y) * 0.05,
    }));
    scored.sort((p, q) => q.s - p.s);
    const pick = scored[0].e;
    out.push({
      t: a.t,
      count: Math.round(a.count * (mission.outbreakMul || 1)),
      x: pick.x,
      y: pick.y,
      road: pick.road,
      side: edgeSide(map, pick.x, pick.y),
    });
  }
  return out;
}

function edgeSide(map, x, y) {
  const d = { west: x, east: map.w - x, north: y, south: map.h - y };
  return Object.entries(d).sort((a, b) => a[1] - b[1])[0][0];
}

// Which bank of the main river a point is on, as a compass word.
export function bankOf(map, x, y) {
  const r = map.rivers?.[0];
  if (!r) return null;
  const p = r.pts;
  let best = Infinity,
    bi = 0;
  for (let i = 0; i + 3 < p.length; i += 2) {
    const mx = (p[i] + p[i + 2]) / 2,
      my = (p[i + 1] + p[i + 3]) / 2,
      d = (mx - x) ** 2 + (my - y) ** 2;
    if (d < best) {
      best = d;
      bi = i;
    }
  }
  const tx = p[bi + 2] - p[bi],
    ty = p[bi + 3] - p[bi + 1];
  const side = Math.sign(tx * (y - p[bi + 1]) - ty * (x - p[bi]));
  const nx = -ty * side,
    ny = tx * side;
  if (Math.abs(nx) > Math.abs(ny)) return nx > 0 ? 'east' : 'west';
  return ny > 0 ? 'south' : 'north';
}
