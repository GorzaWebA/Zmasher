import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sim, K } from '../src/sim/sim.js';
import { snapPlacement } from '../src/sim/placement.js';
import { pickOutbreaks } from '../src/sim/mission.js';
import { applyMutators } from '../src/sim/mutators.js';
import { PEOPLE, UNITS, HOT_ZONE, TICK } from '../src/sim/defs.js';
import { T, CELL } from '../src/map/grid.js';
import { smallCity, mission, runFor, fingerprint } from './helpers.mjs';

test('same seed and plan give an identical run', () => {
  const { map, grid } = smallCity();
  const m = mission();
  const a = runFor(new Sim({ map, grid, mission: m }), 900);
  const b = runFor(new Sim({ map, grid, mission: m }), 900);
  assert.equal(fingerprint(a), fingerprint(b));
  assert.deepEqual(a.counts(), b.counts());
  const c = runFor(new Sim({ map, grid, mission: { ...m, variant: 2 } }), 900);
  assert.notEqual(fingerprint(a), fingerprint(c), 'a different variant diverges');
});

test('a case next to a civilian infects them, and they turn after the turn time', () => {
  const { map, grid } = smallCity();
  const sim = new Sim({ map, grid, mission: mission({ population: 40, failBelow: 0 }) });
  const z = sim.n - 1;
  const civ = 0;
  sim.x[z] = sim.x[civ] + 0.5;
  sim.y[z] = sim.y[civ];
  sim.timer[z] = 0;
  for (let i = 1; i < sim.population; i++) {
    sim.x[i] = sim.x[civ];
    sim.y[i] = sim.y[civ];
    sim.kind[i] = K.DEAD;
  }
  sim.step();
  assert.equal(sim.kind[civ], K.TURNING, 'bitten civilian starts turning');
  assert.equal(sim.stats.infected, 1);
  runFor(sim, Math.ceil(PEOPLE.turnTime / TICK) + 2);
  assert.equal(sim.kind[civ], K.CASE, 'turned into a case');
});

test('killing every case wins; losing most people or reaching dawn loses', () => {
  const { map, grid } = smallCity();
  const won = new Sim({ map, grid, mission: mission() });
  for (let i = 0; i < won.n; i++) if (won.kind[i] === K.CASE) won.kind[i] = K.DEAD;
  runFor(won, 20);
  assert.equal(won.state, 'won');
  assert.equal(won.result.reason, 'contained');
  assert.ok(won.result.score > 0);

  const over = new Sim({ map, grid, mission: mission() });
  for (let i = 0; i < over.population * 0.8; i++) over.kind[i] = K.DEAD;
  runFor(over, 20);
  assert.equal(over.state, 'lost');
  assert.equal(over.endReason, 'overrun');

  const dawn = new Sim({ map, grid, mission: mission({ timeLimit: 2 }) });
  runFor(dawn, 60);
  assert.equal(dawn.state, 'lost');
  assert.equal(dawn.endReason, 'dawn');
});

test('placement rules: hot zone, budget, barricades span the street', () => {
  const { map, grid } = smallCity();
  const m = mission();
  const outbreaks = pickOutbreaks(map, grid, m);
  const o = outbreaks[0];
  const near = snapPlacement({ map, grid, outbreaks, placements: [], remaining: 9999 }, 'hotbox', o.x + 5, o.y);
  assert.equal(near.ok, false);
  assert.equal(near.reason, 'place.hotZone');
  let x = 0,
    y = 0,
    bar = null;
  for (let c = 0; c < grid.terrain.length && !bar; c += 5) {
    if (grid.terrain[c] !== T.ROAD || grid.roadId[c] < 0) continue;
    x = ((c % grid.cols) + 0.5) * CELL;
    y = (Math.floor(c / grid.cols) + 0.5) * CELL;
    if (Math.hypot(x - o.x, y - o.y) < HOT_ZONE * 2 || map.roads[grid.roadId[c]].kind !== 'street') continue;
    const s = snapPlacement({ map, grid, outbreaks, placements: [], remaining: 999 }, 'barricade', x, y);
    if (s.ok) bar = s;
  }
  assert.ok(bar, 'found a street narrow enough to close');
  const broke = snapPlacement({ map, grid, outbreaks, placements: [], remaining: 10 }, 'barricade', x, y);
  assert.equal(broke.reason, 'place.cantAfford');
  assert.ok(bar.cells.length >= 2, 'covers the street width');
  const sim = new Sim({ map, grid, mission: m, plan: { placements: [{ type: 'barricade', x, y }] } });
  assert.ok(
    bar.cells.every(c => sim.pass[c] === 0),
    'barricade blocks every cell it covers',
  );
});

test('shelters take people up to capacity and no further', () => {
  const { map, grid } = smallCity();
  const m = mission({ population: 200 });
  const outbreaks = pickOutbreaks(map, grid, m);
  const ctx = { map, grid, outbreaks, placements: [], remaining: 9999 };
  let spot = null;
  for (let tries = 0; tries < 400 && !spot; tries++) {
    const x = 60 + ((tries * 37) % (map.w - 120)),
      y = 60 + ((tries * 53) % (map.h - 120));
    const s = snapPlacement(ctx, 'shelter', x, y);
    if (s.ok) spot = [x, y];
  }
  assert.ok(spot, 'found a shelter site');
  const sim = new Sim({ map, grid, mission: m, plan: { placements: [{ type: 'shelter', x: spot[0], y: spot[1] }] } });
  const shelter = sim.units.find(u => u.type === 'shelter');
  for (let i = 0; i < sim.population; i++) {
    sim.x[i] = shelter.doorX;
    sim.y[i] = shelter.doorY;
    sim.cstate[i] = 1;
  }
  for (let i = sim.population; i < sim.n; i++) sim.kind[i] = K.DEAD;
  sim.step();
  assert.equal(shelter.occ, shelter.cap);
  assert.equal(sim.counts().sheltered, shelter.cap);
});

test('a charge on a bridge drops it and nobody can cross', () => {
  const { map, grid } = smallCity('Bridgeham');
  assert.ok(grid.bridgeCount > 0);
  let bc = -1;
  for (let c = 0; c < grid.bridgeId.length; c++)
    if (grid.bridgeId[c] >= 0) {
      bc = c;
      break;
    }
  const x = ((bc % grid.cols) + 0.5) * CELL,
    y = (Math.floor(bc / grid.cols) + 0.5) * CELL;
  const m = mission({ outbreaks: [{ x: 30, y: 30, count: 1 }] });
  const sim = new Sim({ map, grid, mission: m, plan: { placements: [{ type: 'charge', x, y }] } });
  const ch = sim.units.find(u => u.type === 'charge');
  assert.ok(ch && ch.bridge >= 0, 'charge snapped onto the bridge');
  const id = ch.bridge;
  sim.command({ type: 'detonate', id: ch.id });
  sim.step();
  assert.equal(sim.bridges[id].alive, false);
  assert.ok(sim.bridges[id].cells.every(c => sim.pass[c] === 0));
  assert.ok(sim.log.some(e => e.key === 'bridgeLost'));
});

test('mutators change the mission and rules', () => {
  const base = mission({ budget: 1000, casesPerSite: 5 });
  const a = applyMutators(base, ['swarm', 'rushhour', 'deaf']);
  assert.equal(a.mission.outbreakMul, 4);
  assert.ok(a.rules.zHp < 0.5);
  assert.equal(a.mission.population, Math.round(base.population * 1.6));
  assert.ok(a.rules.deaf && a.rules.crowd);
  assert.equal(a.scoreMul, Math.round(1.05 * 1.35 * 1.05 * 100) / 100);
  const { map, grid } = smallCity();
  const s0 = new Sim({ map, grid, mission: base });
  const s1 = new Sim({ map, grid, mission: base, mutators: ['swarm'] });
  assert.equal(s1.counts().z, s0.counts().z * 4);
});

test('a gate closes and opens a street during the run', () => {
  const { map, grid } = smallCity();
  const m = mission();
  const outbreaks = pickOutbreaks(map, grid, m);
  let spot = null;
  for (let c = 0; c < grid.terrain.length && !spot; c += 7) {
    if (grid.terrain[c] !== T.ROAD) continue;
    const x = ((c % grid.cols) + 0.5) * CELL,
      y = (Math.floor(c / grid.cols) + 0.5) * CELL;
    const s = snapPlacement({ map, grid, outbreaks, placements: [], remaining: 999 }, 'gate', x, y);
    if (s.ok) spot = [x, y, s.cells];
  }
  const sim = new Sim({ map, grid, mission: m, plan: { placements: [{ type: 'gate', x: spot[0], y: spot[1] }] } });
  const gate = sim.units.find(u => u.type === 'gate');
  assert.ok(gate.cells.every(c => sim.pass[c] === 0));
  sim.command({ type: 'gate', id: gate.id });
  sim.step();
  assert.ok(
    gate.cells.every(c => sim.pass[c] === 1),
    'open gate lets people through',
  );
});

test('own fire counts civilians killed by our explosives', () => {
  const { map, grid } = smallCity();
  const sim = new Sim({ map, grid, mission: mission() });
  const civ = 3;
  sim.step();
  sim.explode(sim.x[civ], sim.y[civ], 12, 500, 'lance');
  assert.ok(sim.stats.ownFire >= 1);
  assert.equal(sim.kind[civ], K.DEAD);
  void UNITS;
});

test('arrivals walk in on time and the city is not contained until they have', () => {
  const { map, grid } = smallCity();
  const sim = new Sim({ map, grid, mission: mission({ arrivals: [{ t: 3, count: 4 }] }) });
  assert.equal(sim.arrivals.length, 1);
  for (let i = 0; i < sim.n; i++) if (sim.kind[i] === K.CASE) sim.kind[i] = K.DEAD;
  runFor(sim, 20);
  assert.equal(sim.state, 'running', 'no win while arrivals are still due');
  runFor(sim, 50);
  assert.ok(sim.log.some(e => e.key === 'arrivals'));
  assert.ok(sim.counts().z + sim.counts().turning > 0 || sim.state !== 'won', 'the new cases are on the plan');
});

test('a shelter holds what its building holds', () => {
  const { map, grid } = smallCity();
  const outbreaks = pickOutbreaks(map, grid, mission());
  const caps = new Set();
  for (let tries = 0; tries < 300 && caps.size < 3; tries++) {
    const x = 40 + ((tries * 41) % (map.w - 80)),
      y = 40 + ((tries * 67) % (map.h - 80));
    const s = snapPlacement({ map, grid, outbreaks, placements: [], remaining: 9999 }, 'shelter', x, y);
    if (s.ok) {
      assert.ok(s.cap >= 58 && s.cap <= 210, `capacity ${s.cap}`);
      caps.add(s.cap);
    }
  }
  assert.ok(caps.size >= 2, 'different buildings hold different numbers');
});
