import { Rng } from '../core/rng.js';
import { T, CELL, isWalkableTerrain } from '../map/grid.js';
import { streetNameAt } from './placement.js';

// Outbreak sites are fixed per mission seed so a plan can be built around them and replayed.
export function pickOutbreaks(map, grid, mission) {
  if (mission.outbreaks?.length) return scatterSites(map, grid, mission, mission.outbreaks.map(o => ({ ...o })));
  const rng = new Rng('outbreak:' + (mission.seed ?? map.seed));
  const n = mission.sites ?? 2;
  const perSite = mission.casesPerSite ?? 6;
  const core = map.core || { x: map.w / 2, y: map.h / 2 };
  const cand = [];
  for (let c = 0; c < grid.terrain.length; c++) {
    const t = grid.terrain[c];
    if (t !== T.ROAD && t !== T.PARK) continue;
    const x = (c % grid.cols + 0.5) * CELL, y = (Math.floor(c / grid.cols) + 0.5) * CELL;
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
    const each = Math.max(1, Math.ceil(s.count / parts * 1.4));
    out.push({ ...s, count: each });
    for (let k = 1; k < parts; k++) {
      for (let tries = 0; tries < 200; tries++) {
        const a = rng.range(0, Math.PI * 2), r = rng.range(90, 230);
        const x = s.x + Math.cos(a) * r, y = s.y + Math.sin(a) * r;
        if (x < 40 || y < 40 || x > map.w - 40 || y > map.h - 40) continue;
        const c = Math.floor(y / CELL) * grid.cols + Math.floor(x / CELL);
        if (grid.terrain[c] !== T.ROAD) continue;
        if (out.some(o => Math.hypot(o.x - x, o.y - y) < 70)) continue;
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
  const cells = [], weights = [];
  let total = 0;
  for (let c = 0; c < grid.terrain.length; c++) {
    const t = grid.terrain[c];
    if (!isWalkableTerrain(t) || t === T.BRIDGE || t === T.PIER) continue;
    const x = (c % grid.cols + 0.5) * CELL, y = (Math.floor(c / grid.cols) + 0.5) * CELL;
    const d = Math.hypot(x - core.x, y - core.y) / R;
    let w = 0.35 + 1.6 * Math.exp(-d * d * 5);
    if (t === T.PLAZA) w *= 2.2;
    if (t === T.PARK) w *= 0.5;
    for (const o of outbreaks) if (Math.hypot(o.x - x, o.y - y) < 40) w *= 0.2;
    cells.push(c); total += w; weights.push(total);
  }
  const out = [];
  for (let i = 0; i < count; i++) {
    const r = rng.next() * total;
    let lo = 0, hi = weights.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (weights[mid] < r) lo = mid + 1; else hi = mid; }
    const c = cells[lo];
    out.push([(c % grid.cols + rng.range(0.15, 0.85)) * CELL, (Math.floor(c / grid.cols) + rng.range(0.15, 0.85)) * CELL]);
  }
  return out;
}
