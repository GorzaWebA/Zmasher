// Plays every campaign city headlessly with a few scripted strategies and prints win rates.
// Usage: node tools/balance.mjs [variants] [cityId...]   Output also goes to notes/balance.txt.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { generateCity } from '../src/map/citygen.js';
import { buildGrid } from '../src/map/grid.js';
import { Sim } from '../src/sim/sim.js';
import { pickOutbreaks } from '../src/sim/mission.js';
import { CITIES, missionFor, bandFor } from '../src/game/campaign.js';
import { autoPlan, autoCallIns } from '../src/game/autoplan.js';

const STRATS = ['none', 'random', 'turtle', 'sensible', 'balanced'];

function play(cityId, strategy, variant) {
  const city = CITIES.find(c => c.id === cityId);
  const map = generateCity(city.map);
  const grid = buildGrid(map);
  const mission = { ...missionFor(city), variant };
  const outbreaks = pickOutbreaks(map, grid, mission);
  const plan = autoPlan(map, grid, mission, outbreaks, strategy, variant);
  const sim = new Sim({ map, grid, mission, plan });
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
    band: bandFor(r, mission),
    reason: r.reason,
    spent: r.stats.spent[0],
    units: sim.units.length,
    ms: (performance.now() - t0) / sim.tick,
  };
}

if (!isMainThread) {
  const { jobs } = workerData;
  for (const j of jobs) parentPort.postMessage({ ...j, ...play(j.city, j.strategy, j.variant) });
  parentPort.postMessage({ done: true });
} else {
  const variants = Number(process.argv[2] || 4);
  const only = process.argv.slice(3);
  const cities = CITIES.filter(c => !only.length || only.includes(c.id));
  const jobs = [];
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
    // Rating thresholds come from the wins: Adequate at the 35th percentile, Commended at the 80th.
    const wins = results
      .filter(r => r.city === c.id && r.won)
      .map(r => r.rate)
      .sort((a, b) => a - b);
    if (wins.length) {
      const q = p => wins[Math.min(wins.length - 1, Math.floor(p * wins.length))];
      lines.push(
        `  winning survival: ${wins.map(w => (w * 100).toFixed(1)).join(', ')}  -> suggested bands ${(q(0.35) * 100).toFixed(0)}% / ${(q(0.8) * 100).toFixed(0)}%`,
      );
    }
    lines.push('');
  }
  lines.push(`Wall time ${((Date.now() - t0) / 1000).toFixed(0)} s.`);
  const out = lines.join('\n');
  console.log('\n' + out);
  writeFileSync(new URL('../notes/balance.txt', import.meta.url), out + '\n');
}
