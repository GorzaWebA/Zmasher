// Plays every campaign city headlessly with a few scripted strategies and prints win rates.
// Usage: node tools/balance.mjs [variants] [cityId...]   Output goes to notes/balance.txt.
//        node tools/balance.mjs rules [variants]        Measures each rule change; output goes to notes/rules.txt.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { generateCity } from '../src/map/citygen.js';
import { buildGrid } from '../src/map/grid.js';
import { Sim } from '../src/sim/sim.js';
import { pickOutbreaks } from '../src/sim/mission.js';
import { CITIES, missionFor, bandFor } from '../src/game/campaign.js';
import { autoPlan, autoCallIns } from '../src/game/autoplan.js';
import { MUTATOR_ORDER, applyMutators } from '../src/sim/mutators.js';

// none builds nothing and calls nothing; callins builds nothing but uses every call-in. Both should lose.
const STRATS = ['none', 'callins', 'random', 'turtle', 'sensible', 'balanced', 'closer', 'airlift'];

function play(cityId, strategy, variant, rule) {
  const city = CITIES.find(c => c.id === cityId);
  const map = generateCity(city.map);
  const grid = buildGrid(map);
  const mission = { ...missionFor(city), variant };
  const mutators = rule ? [rule] : [];
  const tonight = applyMutators(mission, mutators).mission;
  const outbreaks = pickOutbreaks(map, grid, tonight);
  const plan = autoPlan(map, grid, tonight, outbreaks, strategy === 'callins' ? 'none' : strategy, variant);
  const sim = new Sim({ map, grid, mission, plan, mutators });
  const t0 = performance.now();
  while (sim.state === 'running') {
    sim.step();
    if (strategy !== 'none' && strategy !== 'random') autoCallIns(sim);
  }
  const r = sim.result;
  return {
    won: r.state === 'won',
    rate: r.rate,
    time: r.time,
    band: bandFor(r),
    roofed: r.sheltered / r.population,
    reason: r.reason,
    spent: r.stats.spent[0],
    units: sim.units.length,
    ms: (performance.now() - t0) / sim.tick,
  };
}

if (!isMainThread) {
  const { jobs } = workerData;
  for (const j of jobs) parentPort.postMessage({ ...j, ...play(j.city, j.strategy, j.variant, j.rule) });
  parentPort.postMessage({ done: true });
} else {
  const rulesMode = process.argv[2] === 'rules';
  const variants = Number(process.argv[rulesMode ? 3 : 2] || 4);
  const only = rulesMode ? [] : process.argv.slice(3);
  const cities = CITIES.filter(c => !only.length || only.includes(c.id));
  const jobs = [];
  if (rulesMode)
    for (const c of cities)
      for (const s of ['balanced', 'closer'])
        for (let v = 1; v <= variants; v++)
          for (const rule of [null, ...MUTATOR_ORDER]) jobs.push({ city: c.id, strategy: s, variant: v, rule });
  else
    for (const c of cities)
      for (const s of STRATS)
        for (let v = 1; v <= (s === 'none' || s === 'random' ? Math.min(2, variants) : variants); v++)
          jobs.push({ city: c.id, strategy: s, variant: v });
  const W = 4,
    buckets = Array.from({ length: W }, () => []);
  jobs.forEach((j, i) => buckets[i % W].push(j));
  const results = [];
  const t0 = Date.now();
  await Promise.all(
    buckets.map(
      b =>
        new Promise(res => {
          const w = new Worker(fileURLToPath(import.meta.url), { workerData: { jobs: b } });
          w.on('message', m => {
            if (m.done) {
              w.terminate();
              res();
            } else {
              results.push(m);
              process.stderr.write('.');
            }
          });
        }),
    ),
  );
  if (rulesMode) {
    // A rule's multiplier is twice the survival it costs, so a rule that loses a tenth of the town pays x1.2. A rule that
    // costs less than five points, which is about the spread between runs of the same night, pays nothing.
    const base = results.filter(r => !r.rule);
    const avg = rs => rs.reduce((a, r) => a + r.rate, 0) / rs.length;
    const b = avg(base),
      bw = base.filter(r => r.won).length;
    const out = [
      `Zmasher rule changes, ${new Date().toISOString().slice(0, 16)}: ${cities.length} towns x balanced and closer planners x ${variants} variants each`,
      '',
      'rule         runs   won   avg alive   cost in survival   multiplier (1 + 2 x cost, nearest 0.05; under 5 pts pays nothing)',
      `standard     ${String(base.length).padStart(4)}  ${String(bw).padStart(4)}   ${(b * 100).toFixed(1).padStart(6)}%`,
    ];
    for (const rule of MUTATOR_ORDER) {
      const rs = results.filter(r => r.rule === rule);
      const a = avg(rs),
        cost = Math.max(0, b - a);
      const mul = cost < 0.05 ? 1 : Math.round((1 + 2 * cost) * 20) / 20;
      out.push(
        `${rule.padEnd(12)} ${String(rs.length).padStart(4)}  ${String(rs.filter(r => r.won).length).padStart(4)}   ${(a * 100).toFixed(1).padStart(6)}%   ${(cost * 100).toFixed(1).padStart(10)} pts       x${mul.toFixed(2)}`,
      );
    }
    out.push('', `Wall time ${((Date.now() - t0) / 1000).toFixed(0)} s.`);
    console.log('\n' + out.join('\n'));
    writeFileSync(new URL('../notes/rules.txt', import.meta.url), out.join('\n') + '\n');
    process.exit(0);
  }
  const lines = [`Zmasher balance run, ${new Date().toISOString().slice(0, 16)}, ${variants} variants per scripted strategy`, ''];
  lines.push('city               strategy   runs  won   avg saved  bands(1/2/3)  avg time  ms/tick');
  for (const c of cities) {
    for (const s of STRATS) {
      const rs = results.filter(r => r.city === c.id && r.strategy === s);
      if (!rs.length) continue;
      const won = rs.filter(r => r.won).length;
      const avg = rs.reduce((a, r) => a + r.rate, 0) / rs.length;
      const bands = [1, 2, 3].map(b => rs.filter(r => r.band === b).length).join('/');
      const time = rs.reduce((a, r) => a + r.time, 0) / rs.length;
      const ms = rs.reduce((a, r) => a + r.ms, 0) / rs.length;
      lines.push(
        `${c.name.padEnd(18)} ${s.padEnd(10)} ${String(rs.length).padStart(4)}  ${String(won).padStart(3)}   ${(avg * 100).toFixed(1).padStart(6)}%    ${bands.padEnd(12)}  ${time.toFixed(0).padStart(6)}s  ${ms.toFixed(2)}`,
      );
    }
    const wins = results.filter(r => r.city === c.id && r.won).sort((a, b) => a.rate - b.rate);
    if (wins.length)
      lines.push(`  wins, alive/roofed: ${wins.map(w => `${(w.rate * 100).toFixed(1)}/${(w.roofed * 100).toFixed(0)}`).join(', ')}`);
    lines.push('');
  }
  lines.push(`Wall time ${((Date.now() - t0) / 1000).toFixed(0)} s.`);
  const out = lines.join('\n');
  console.log('\n' + out);
  writeFileSync(new URL('../notes/balance.txt', import.meta.url), out + '\n');
}
