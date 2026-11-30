import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateCity } from '../src/map/citygen.js';
import { buildGrid } from '../src/map/grid.js';
import { Sim } from '../src/sim/sim.js';
import { pickOutbreaks } from '../src/sim/mission.js';
import { CITIES, missionFor, bandFor } from '../src/game/campaign.js';
import { autoPlan, autoCallIns } from '../src/game/autoplan.js';

const tarnholm = CITIES[0];
const map = generateCity(tarnholm.map);
const grid = buildGrid(map);

function night(strategy, variant, calls) {
  const mission = { ...missionFor(tarnholm), variant };
  const plan = autoPlan(map, grid, mission, pickOutbreaks(map, grid, mission), strategy, variant);
  const sim = new Sim({ map, grid, mission, plan });
  while (sim.state === 'running') {
    sim.step();
    if (calls) autoCallIns(sim);
  }
  return sim.result;
}

test('the first night is lost by doing nothing, and never commended without shelters', () => {
  assert.equal(night('none', 0, false).state, 'lost');
  for (let v = 0; v < 3; v++) assert.ok(bandFor(night('none', v, true)) < 3, `variant ${v}`);
});

test('a plan that shelters people outscores building nothing on the same night', () => {
  let v = 0,
    planned = night('balanced', v, true);
  while (planned.state !== 'won' && v < 7) planned = night('balanced', ++v, true);
  assert.equal(planned.state, 'won', 'no scripted win on the first night');
  const bare = night('none', v, true);
  assert.ok(planned.score > bare.score, `${planned.score} vs ${bare.score}`);
});

test('the exercise is won by following the instructor and lost by doing nothing', async () => {
  const { EXERCISE, makeMission } = await import('../src/game/campaign.js');
  const ex = generateCity({ ...EXERCISE.map, name: EXERCISE.name });
  const exGrid = buildGrid(ex);
  const mission = makeMission({ ...EXERCISE, seed: EXERCISE.id });
  const sites = pickOutbreaks(ex, exGrid, mission);
  const idle = new Sim({ map: ex, grid: exGrid, mission, plan: { placements: [] } });
  while (idle.state === 'running') idle.step();
  assert.equal(idle.result.state, 'lost');
  // The instructor's plan: a shelter at the biggest crowd, a post between it and the rings, a closure on the
  // route, then the rest spent on a second shelter and post; the call-ins as they come up.
  const closer = autoPlan(ex, exGrid, mission, sites, 'closer', 1).placements;
  const sensible = autoPlan(ex, exGrid, mission, sites, 'sensible', 1).placements;
  const first = t => closer.find(p => p.type === t);
  const plan = {
    placements: [
      first('shelter'),
      first('wardens'),
      first('gate') || first('barricade'),
      sensible.filter(p => p.type === 'shelter')[1],
      sensible.filter(p => p.type === 'wardens')[1],
    ].filter(Boolean),
  };
  const night = new Sim({ map: ex, grid: exGrid, mission, plan });
  while (night.state === 'running') {
    night.step();
    autoCallIns(night);
  }
  assert.equal(night.result.state, 'won');
});

test('a landing ground lifts people out for good, and a decoy horn draws the cases', async () => {
  const { EXERCISE, makeMission } = await import('../src/game/campaign.js');
  const { snapPlacement } = await import('../src/sim/placement.js');
  const { K } = await import('../src/sim/sim.js');
  const m = generateCity({ ...EXERCISE.map, name: EXERCISE.name });
  const g = buildGrid(m);
  const mission = makeMission({ ...EXERCISE, seed: EXERCISE.id, units: null });
  const outbreaks = pickOutbreaks(m, g, mission);
  const o = outbreaks[0];
  // The pad goes on the first open ground found on a ring well clear of the outbreak; the decoy on the far side.
  const find = (type, r, a0) => {
    for (let k = 0; k < 48; k++) {
      const a = a0 + (k / 48) * Math.PI * 2;
      const s = snapPlacement({ map: m, grid: g, outbreaks, placements: [] }, type, o.x + Math.cos(a) * r, o.y + Math.sin(a) * r);
      if (s.ok) return { type, x: s.x, y: s.y, a };
    }
    return null;
  };
  const pad = find('evac', 160, 0);
  assert.ok(pad, 'no open ground for a pad');
  const decoy = find('decoy', 70, pad.a + Math.PI);
  assert.ok(decoy, 'nowhere for a decoy');
  const sim = new Sim({ map: m, grid: g, mission, plan: { placements: [pad, decoy] } });
  while (sim.state === 'running' && sim.time < 120) sim.step();
  const u = sim.units.find(q => q.type === 'evac');
  assert.ok(sim.stats.evacuated > 0, 'nobody lifted out');
  assert.equal(u.lifted, sim.stats.evacuated);
  let gone = 0;
  for (let i = 0; i < sim.n; i++) if (sim.kind[i] === K.SHELTERED && sim.timer[i] === 0) gone++;
  assert.equal(gone, sim.stats.evacuated, 'lifted people stay counted as safe');
  assert.ok(sim.counts().sheltered >= gone);
  const d = sim.units.find(q => q.type === 'decoy');
  assert.ok((d.taken || 0) > 0 || !d.alive, 'no case went for the decoy');
});
