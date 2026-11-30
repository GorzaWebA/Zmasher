import { Rng } from '../core/rng.js';
import { UNITS, ABILITIES } from '../sim/defs.js';
import { snapPlacement } from '../sim/placement.js';
import { spawnCivilians, pickArrivals } from '../sim/mission.js';
import { T, CELL } from '../map/grid.js';
import { K } from '../sim/sim.js';

// Scripted planners for balance runs and the debug hooks. They follow simple rules (shelter the biggest crowds,
// guard the approaches, close what's left) so that a win rate says something about the town, not about them.
export function autoPlan(map, grid, mission, outbreaks, strategy = 'sensible', seed = 1, budgetMul = 1) {
  const rng = new Rng('auto:' + strategy + ':' + seed);
  let budget = Math.round(mission.budget * budgetMul);
  const placements = [];
  const allowed = mission.units || Object.keys(UNITS);
  const ctx = () => ({ map, grid, outbreaks, placements, remaining: budget });
  const tryAt = (type, x, y) => {
    if (!allowed.includes(type)) return null;
    const s = snapPlacement(ctx(), type, x, y);
    if (!s.ok) return null;
    placements.push({ ...s, type, tapX: x, tapY: y });
    budget -= UNITS[type].cost;
    return s;
  };
  const ring = (type, cx, cy, r, n, a0 = 0) => {
    let got = 0;
    for (let k = 0; k < n * 4 && got < n; k++) {
      const a = a0 + (k / n) * Math.PI * 2 + rng.range(-0.25, 0.25),
        rr = r * rng.range(0.85, 1.15);
      if (tryAt(type, cx + Math.cos(a) * rr, cy + Math.sin(a) * rr)) got++;
    }
    return got;
  };
  const record = () => ({
    placements: placements.map(p => (p.type === 'corridor' ? { type: 'corridor', pts: p.pts } : { type: p.type, x: p.tapX, y: p.tapY })),
  });

  if (strategy === 'none') return record();
  if (strategy === 'random') {
    const types = allowed.filter(t => t !== 'charge');
    for (let i = 0; i < 300 && budget > 60; i++) tryAt(rng.pick(types), rng.range(30, map.w - 30), rng.range(30, map.h - 30));
    return record();
  }

  // Where people are: a coarse density grid from the same spawn the sim will use.
  const civ = spawnCivilians(map, grid, mission.population, new Rng('density:' + seed), outbreaks);
  const G = 60,
    gc = Math.ceil(map.w / G),
    gr = Math.ceil(map.h / G),
    dens = new Float32Array(gc * gr);
  for (const [x, y] of civ) dens[Math.floor(y / G) * gc + Math.floor(x / G)]++;
  const cells = [...dens.keys()].sort((a, b) => dens[b] - dens[a]);
  const farFromOutbreak = (x, y, d) => outbreaks.every(o => Math.hypot(o.x - x, o.y - y) > d);

  // Shelter space for a share of the population, counted in real places since buildings differ.
  const share =
    strategy === 'turtle' ? 0.7 : strategy === 'balanced' ? 0.85 : strategy === 'closer' ? 0.6 : strategy === 'airlift' ? 0.35 : 0.48;
  const spend = mission.budget * budgetMul * (strategy === 'balanced' ? 0.5 : 0.42);
  let places = 0,
    spent = 0;
  for (const c of cells) {
    if (places >= mission.population * share || spent + UNITS.shelter.cost > spend) break;
    const x = ((c % gc) + 0.5) * G,
      y = (Math.floor(c / gc) + 0.5) * G;
    if (!farFromOutbreak(x, y, 150)) continue;
    const s = tryAt('shelter', x, y);
    if (s) {
      places += s.cap || UNITS.shelter.capacity;
      spent += UNITS.shelter.cost;
    }
  }
  // The airlift plan puts a landing ground by each of the next two crowds, and a decoy horn on mines beside
  // each outbreak, on the side away from the people.
  if (strategy === 'airlift') {
    let pads = 0;
    for (const c of cells) {
      if (pads >= 2 || budget < UNITS.evac.cost + UNITS.wardens.cost) break;
      const x = ((c % gc) + 0.5) * G,
        y = (Math.floor(c / gc) + 0.5) * G;
      const near = (type, d) => placements.some(p => p.type === type && Math.hypot(p.x - x, p.y - y) < d);
      if (!farFromOutbreak(x, y, 150) || near('shelter', 90) || near('evac', 140)) continue;
      const s = ring('evac', x, y, 18, 1) && placements[placements.length - 1];
      if (!s) continue;
      pads++;
      ring('wardens', s.x, s.y, 30, 1);
    }
    for (const o of outbreaks) {
      let best = null,
        bd = Infinity;
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2,
          x = o.x + Math.cos(a) * 75,
          y = o.y + Math.sin(a) * 75;
        const near = civ.reduce((n, [cx, cy]) => n + (Math.hypot(cx - x, cy - y) < 60 ? 1 : 0), 0);
        if (near < bd && snapPlacement(ctx(), 'decoy', x, y).ok) {
          bd = near;
          best = [x, y];
        }
      }
      if (!best || !tryAt('decoy', best[0], best[1])) continue;
      const d = placements[placements.length - 1];
      if (allowed.includes('mines')) ring('mines', d.x, d.y, 14, 2);
    }
  }
  // The street-closing plan closes first and guards with what's left, so its closures are never priced out.
  if (strategy === 'closer') closeStreets({ map, grid, outbreaks, placements, tryAt, allowed, budget: () => budget, civ });
  // Every shelter gets a guard on the door; cases come to shelters in the end.
  for (const p of placements.filter(q => q.type === 'shelter'))
    if (budget > UNITS.wardens.cost * 2) ring('wardens', p.doorX ?? p.x, p.doorY ?? p.y, 34, 1);
  if (strategy === 'turtle') {
    for (const p of placements.filter(q => q.type === 'shelter'))
      if (allowed.includes('hotbox') && budget > UNITS.hotbox.cost) ring('hotbox', p.doorX ?? p.x, p.doorY ?? p.y, 22, 1);
    while (budget > UNITS.wardens.cost) {
      const p = rng.pick(placements.filter(q => q.type === 'shelter'));
      if (!p || !ring('wardens', p.x, p.y, rng.range(40, 90), 1)) break;
    }
    return record();
  }

  if (strategy === 'closer') {
    while (budget > UNITS.wardens.cost) {
      const o = rng.pick(outbreaks);
      if (!ring('wardens', o.x, o.y, rng.range(70, 130), 1)) break;
    }
    return record();
  }

  // Wardens in a loose ring around each outbreak and each road the arrivals use, a marksman near the core.
  const threats = [...outbreaks, ...pickArrivals(map, grid, mission).map(a => ({ x: a.x, y: a.y, arrival: true }))];
  const perSite = Math.max(1, Math.min(3, Math.floor((budget * 0.55) / threats.length / UNITS.wardens.cost)));
  for (const o of threats) ring('wardens', o.x, o.y, o.arrival ? 60 : 78, perSite, rng.range(0, 6.28));
  if (map.core) tryAt('longwatch', map.core.x + rng.range(-40, 40), map.core.y + rng.range(-40, 40));
  for (const o of outbreaks) if (budget > UNITS.hotbox.cost + 200) ring('hotbox', o.x, o.y, 95, 1, rng.range(0, 6.28));
  for (const o of outbreaks) if (budget > UNITS.mortar.cost + 100 && allowed.includes('mortar')) ring('mortar', o.x, o.y, 160, 1);
  while (budget > UNITS.wardens.cost) {
    const o = rng.pick(threats);
    if (!ring('wardens', o.x, o.y, rng.range(90, 150), 1)) break;
  }
  return record();
}

// In-run policy for the balance script and the attract mode: drop call-ins on dense clusters.
export function autoCallIns(sim, owner = 0) {
  if (sim.tick % 40 !== 0 || sim.time < 25) return;
  const own = sim.abilities[owner];
  const late = sim.time > (sim.mission.timeLimit || 400) * 0.45;
  for (const id of ['lowpass', 'lance', 'blanket', 'drop', 'rotor', 'tincan']) {
    if (!own[id] || own[id].charges <= 0 || own[id].cd > 0) continue;
    // Late in the night the hunting call-ins go after stragglers, not just crowds.
    const hunter = id === 'drop' || id === 'rotor' || id === 'tincan';
    let best = null,
      bs = late && hunter ? 0 : 6;
    for (let k = 0; k < sim.zcount; k += 3) {
      const i = sim.zlist[k];
      if (sim.kind[i] !== K.CASE) continue;
      let z = 0,
        c = 0;
      const r = ABILITIES[id].blast || ABILITIES[id].radius || 30;
      sim.hash.each(sim.x[i], sim.y[i], r, j => {
        if ((sim.x[j] - sim.x[i]) ** 2 + (sim.y[j] - sim.y[i]) ** 2 > r * r) return false;
        if (sim.kind[j] === K.CASE) z++;
        else if (sim.kind[j] === K.CIV) c++;
        return false;
      });
      const harmful = id === 'lowpass' || id === 'lance';
      const score = z - (harmful ? c * 2 : 0);
      if (score > bs) {
        bs = score;
        best = [sim.x[i], sim.y[i]];
      }
    }
    if (best) {
      sim.command({ type: 'ability', id, owner, x: best[0], y: best[1] });
      return;
    }
  }
}

export { T, CELL };

// Walks the street grid from (x, y) and returns the previous-cell map, so a path to any cell can be read back.
export function streetPaths(grid, x, y) {
  const n = grid.cols * grid.rows,
    prev = new Int32Array(n).fill(-1),
    walk = c => grid.terrain[c] !== T.LAND && grid.terrain[c] !== T.WATER && grid.terrain[c] !== T.RAIL;
  // Start from the nearest street cell, since a crowd's centre can fall inside a block.
  let start = Math.floor(y / CELL) * grid.cols + Math.floor(x / CELL);
  for (let r = 1; r < 12 && !walk(start); r++)
    for (let dy = -r; dy <= r && !walk(start); dy++)
      for (let dx = -r; dx <= r; dx++) {
        const c = (Math.floor(y / CELL) + dy) * grid.cols + Math.floor(x / CELL) + dx;
        if (c >= 0 && c < n && walk(c)) {
          start = c;
          break;
        }
      }
  const queue = new Int32Array(n);
  let head = 0,
    tail = 0;
  queue[tail++] = start;
  prev[start] = start;
  while (head < tail) {
    const c = queue[head++],
      cx = c % grid.cols;
    for (const d of [1, -1, grid.cols, -grid.cols]) {
      const nc = c + d;
      if (nc < 0 || nc >= n || prev[nc] >= 0 || (d === 1 && cx === grid.cols - 1) || (d === -1 && cx === 0) || !walk(nc)) continue;
      prev[nc] = c;
      queue[tail++] = nc;
    }
  }
  return prev;
}
export function pathTo(grid, prev, x, y) {
  let c = Math.floor(y / CELL) * grid.cols + Math.floor(x / CELL);
  if (prev[c] < 0) return null;
  const out = [];
  while (prev[c] !== c) {
    out.push(((c % grid.cols) + 0.5) * CELL, (Math.floor(c / grid.cols) + 0.5) * CELL);
    c = prev[c];
  }
  return out.reverse();
}

// The street-closing plan: for each outbreak, the shortest street route to each shelter gets a gate (or a
// barricade) partway along it and a mine strip close to the site; the biggest crowd gets a corridor to its
// nearest shelter. This is the only planner that uses closures, so balance runs measure them too.
function closeStreets({ map, grid, outbreaks, placements, tryAt, allowed, budget, civ }) {
  const shelters = placements.filter(p => p.type === 'shelter');
  for (const o of outbreaks) {
    const prev = streetPaths(grid, o.x, o.y);
    const nearest = [...shelters].sort((a, b) => Math.hypot(a.x - o.x, a.y - o.y) - Math.hypot(b.x - o.x, b.y - o.y)).slice(0, 2);
    let mined = false;
    for (const s of nearest) {
      const path = pathTo(grid, prev, s.doorX ?? s.x, s.doorY ?? s.y);
      if (!path || path.length < 40) continue;
      const pts = path.length / 2;
      const type = allowed.includes('gate') && budget() > UNITS.gate.cost + 150 ? 'gate' : 'barricade';
      for (let f = 0.45; f <= 0.75; f += 0.05) {
        const i = Math.floor(pts * f) * 2;
        if (tryAt(type, path[i], path[i + 1])) break;
      }
      if (!mined && allowed.includes('mines') && budget() > UNITS.mines.cost + 150) {
        for (let f = 0.25; f <= 0.4 && !mined; f += 0.05) {
          const i = Math.floor(pts * f) * 2;
          if (tryAt('mines', path[i], path[i + 1])) mined = true;
        }
      }
    }
  }
  if (!shelters.length || !civ.length) return;
  const G = 60,
    gc = Math.ceil(map.w / G),
    dens = new Map();
  for (const [x, y] of civ) {
    const k = Math.floor(y / G) * gc + Math.floor(x / G);
    dens.set(k, (dens.get(k) || 0) + 1);
  }
  // The corridor serves the biggest crowd that doesn't already have a shelter on top of it.
  const far = ([k]) => {
    const x = ((k % gc) + 0.5) * G,
      y = (Math.floor(k / gc) + 0.5) * G;
    return shelters.every(s => Math.hypot(s.x - x, s.y - y) > 120) && outbreaks.every(o => Math.hypot(o.x - x, o.y - y) > 80);
  };
  const top = [...dens].sort((a, b) => b[1] - a[1]).find(far);
  if (!top) return;
  const cx = ((top[0] % gc) + 0.5) * G,
    cy = (Math.floor(top[0] / gc) + 0.5) * G;
  const near = shelters.reduce((a, s) => (Math.hypot(s.x - cx, s.y - cy) < Math.hypot(a.x - cx, a.y - cy) ? s : a));
  const route = pathTo(grid, streetPaths(grid, cx, cy), near.doorX ?? near.x, near.doorY ?? near.y);
  if (route && route.length >= 8) {
    const pts = [];
    for (let i = 0; i < route.length; i += 16) pts.push(route[i], route[i + 1]);
    pts.push(route[route.length - 2], route[route.length - 1]);
    placements.push({ type: 'corridor', pts });
  }
}
