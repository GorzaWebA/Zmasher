import { generateCity } from '../src/map/citygen.js';
import { buildGrid } from '../src/map/grid.js';

const cache = new Map();
export function smallCity(seed = 'Testwick', style = 'river') {
  const key = seed + style;
  if (!cache.has(key)) {
    const map = generateCity({ seed, style, w: 640, h: 460 });
    cache.set(key, { map, grid: buildGrid(map) });
  }
  return cache.get(key);
}

export function mission(over = {}) {
  return {
    seed: 'unit',
    population: 260,
    sites: 1,
    casesPerSite: 5,
    budget: 2000,
    timeLimit: 240,
    failBelow: 0.3,
    abilities: { lowpass: 1, lance: 1 },
    ...over,
  };
}

export function runFor(sim, ticks) {
  for (let i = 0; i < ticks && sim.state === 'running'; i++) sim.step();
  return sim;
}

export function fingerprint(sim) {
  let h = 0;
  for (let i = 0; i < sim.n; i++) h = (h * 31 + sim.kind[i] * 7 + Math.round(sim.x[i] * 10) + Math.round(sim.y[i] * 10) * 3) >>> 0;
  return h;
}

// Node has no localStorage; the save module only needs these three calls.
export function fakeStorage() {
  const m = new Map();
  globalThis.localStorage = {
    getItem: k => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: k => m.delete(k),
  };
}
