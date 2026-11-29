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
  const record = () => ({ placements: placements.map(p => ({ type: p.type, x: p.tapX, y: p.tapY })) });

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
  const share = strategy === 'turtle' ? 0.7 : strategy === 'balanced' ? 0.85 : 0.48;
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
