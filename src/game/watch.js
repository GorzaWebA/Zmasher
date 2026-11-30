// County watch: nine towns, ten nights, one officer. Each night you pick one threatened town and play it;
// every town you didn't pick gets worse, and a town that falls spreads it along its roads. What you get to
// build is drawn fresh each night. The numbers here are judged; notes/tuning.md says what the simulation
// in tests/watch.test.mjs showed about them.
import { Rng } from '../core/rng.js';
import { cityName } from '../map/names.js';
import { makeMission } from './campaign.js';

export const WATCH = {
  towns: 9,
  nights: 10,
  // The watch is over when this many towns have fallen.
  fallen: 5,
  // Each night, each clear town next to a fallen one has this chance of a first report.
  spread: 0.3,
  // Each night after the first there's this chance of a report from a clear town somewhere in the county.
  report: 0.45,
};

// 0 clear, 1 reported, 2 spreading, 3 fallen. A town left alone for a night goes up one.
export const LEVEL = { CLEAR: 0, REPORTED: 1, SPREADING: 2, FALLEN: 3 };

const SIZES = {
  s: { pop: 420, w: 900, h: 650 },
  m: { pop: 620, w: 1050, h: 740 },
  l: { pop: 880, w: 1200, h: 840 },
};
const STYLES = ['river', 'port', 'junction', 'hill'];
// Shelters and wardens come every night; the rest of the store is drawn from these.
const STORE = ['evac', 'longwatch', 'hotbox', 'mortar', 'barricade', 'gate', 'mines', 'charge', 'decoy'];
const CALLS = { lowpass: [1, 1], drop: [1, 2], blanket: [1, 2], rotor: [1, 1], lance: [1, 1], tincan: [1, 1] };

export function newWatch(seed = String(Date.now())) {
  const rng = new Rng('watch:' + seed);
  const names = new Set();
  const towns = [];
  // A rough three-by-three county, with the county town in the middle.
  for (let i = 0; i < WATCH.towns; i++) {
    const gx = i % 3,
      gy = Math.floor(i / 3);
    let name = cityName(`watch:${seed}:${i}`);
    for (let k = 1; names.has(name); k++) name = cityName(`watch:${seed}:${i}:${k}`);
    names.add(name);
    const size = i === 4 ? 'l' : rng.chance(0.45) ? 'm' : 's';
    towns.push({
      id: i,
      name,
      size,
      style: rng.pick(STYLES),
      x: Math.round(18 + gx * 32 + rng.range(-7, 7)),
      y: Math.round(13 + gy * 23 + rng.range(-4, 4)),
      level: LEVEL.CLEAR,
      cleared: 0,
    });
  }
  const links = [];
  for (let i = 0; i < WATCH.towns; i++) {
    const gx = i % 3;
    if (gx < 2) links.push([i, i + 1]);
    if (i + 3 < WATCH.towns) links.push([i, i + 3]);
    if (gx < 2 && i + 4 < WATCH.towns && rng.chance(0.35)) links.push([i, i + 4]);
    if (gx > 0 && i + 2 < WATCH.towns && rng.chance(0.35)) links.push([i, i + 2]);
  }
  // Two first reports, never next to each other, so the first night is a real choice.
  const first = rng.int(0, WATCH.towns - 1);
  const apart = towns.filter(t => t.id !== first && !linked(links, first, t.id));
  const second = rng.pick(apart.length ? apart : towns.filter(t => t.id !== first)).id;
  towns[first].level = LEVEL.REPORTED;
  towns[second].level = LEVEL.REPORTED;
  return { v: 1, seed, night: 1, towns, links, log: [], over: null };
}

const linked = (links, a, b) => links.some(([p, q]) => (p === a && q === b) || (p === b && q === a));
export const neighbours = (state, id) => state.links.flatMap(([a, b]) => (a === id ? [b] : b === id ? [a] : []));
export const threatened = state => state.towns.filter(t => t.level === LEVEL.REPORTED || t.level === LEVEL.SPREADING);
export const fallen = state => state.towns.filter(t => t.level === LEVEL.FALLEN);

// What the county office can send tonight: the same for every town, drawn once per night.
export function drawFor(state) {
  const rng = new Rng(`watch:${state.seed}:draw:${state.night}`);
  const units = ['shelter', 'wardens', ...rng.shuffle(STORE.slice()).slice(0, 3)].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
  const calls = rng.shuffle(Object.keys(CALLS)).slice(0, 2);
  const abilities = {};
  for (const id of calls) abilities[id] = rng.int(...CALLS[id]);
  return { units, abilities };
}
const ORDER = ['shelter', 'evac', 'wardens', 'longwatch', 'hotbox', 'mortar', 'barricade', 'gate', 'mines', 'charge', 'decoy'];

export function townRecipe(town) {
  const s = SIZES[town.size];
  return { seed: town.name, style: town.style, w: s.w, h: s.h, name: town.name };
}

// A town's night: bigger and worse the longer it's been left and the later in the watch it is.
export function watchMission(state, town) {
  const n = state.night,
    hot = town.level >= LEVEL.SPREADING;
  const size = SIZES[town.size];
  const population = Math.round((size.pop * (0.95 + ((town.id * 7) % 5) * 0.025)) / 10) * 10;
  const sites = (town.size === 'l' ? 2 : 1) + (hot ? 1 : 0);
  const casesPerSite = Math.round((5 + n * 0.3) * (hot ? 1.15 : 1));
  const draw = drawFor(state);
  const late = n >= 4 || hot;
  return makeMission({
    id: `watch:${state.seed}:${n}:${town.id}`,
    seed: `watch:${town.name}:${n}`,
    name: town.name,
    population,
    sites,
    casesPerSite,
    mix: { bolter: Math.min(0.14, 0.03 + n * 0.01), lump: n >= 6 ? 0.04 : 0 },
    budget: Math.round((population * 3.9 + sites * 300) / 5) * 5,
    timeLimit: 330 + sites * 60,
    failBelow: 0.35,
    arrivals: late ? [{ t: 130, count: 3 + Math.round(n * 0.6) }] : [],
    units: draw.units,
    abilities: draw.abilities,
  });
}

// The night is over: settle the town that was played, let the rest get worse, and move the watch on.
// `outcome` is { won, band }. Returns the list of what changed, which the county page reads out.
export function endNight(state, townId, outcome) {
  if (state.over) return [];
  const rng = new Rng(`watch:${state.seed}:after:${state.night}`);
  const changes = [];
  const played = state.towns[townId];
  if (outcome.won) {
    played.level = LEVEL.CLEAR;
    played.cleared = state.night;
    changes.push({ town: townId, to: LEVEL.CLEAR, why: 'held' });
    // A commended night frees men for the next town along: reports next door are dealt with too.
    if (outcome.band >= 3)
      for (const id of neighbours(state, townId))
        if (state.towns[id].level === LEVEL.REPORTED) {
          state.towns[id].level = LEVEL.CLEAR;
          changes.push({ town: id, to: LEVEL.CLEAR, why: 'helped' });
        }
  } else {
    played.level = LEVEL.FALLEN;
    played.fell = state.night;
    changes.push({ town: townId, to: LEVEL.FALLEN, why: 'lost' });
  }
  for (const t of state.towns) {
    if (t.id === townId || (t.level !== LEVEL.REPORTED && t.level !== LEVEL.SPREADING)) continue;
    t.level++;
    if (t.level === LEVEL.FALLEN) t.fell = state.night;
    changes.push({ town: t.id, to: t.level, why: 'left' });
  }
  const quiet = t => t.level === LEVEL.CLEAR && t.cleared !== state.night;
  for (const f of fallen(state))
    for (const id of neighbours(state, f.id)) {
      const t = state.towns[id];
      if (quiet(t) && rng.chance(WATCH.spread)) {
        t.level = LEVEL.REPORTED;
        changes.push({ town: id, to: LEVEL.REPORTED, why: 'spread', from: f.id });
      }
    }
  const clear = state.towns.filter(quiet);
  if (clear.length && (!threatened(state).length || rng.chance(WATCH.report))) {
    const t = rng.pick(clear);
    t.level = LEVEL.REPORTED;
    changes.push({ town: t.id, to: LEVEL.REPORTED, why: 'report' });
  }
  state.log.push({ night: state.night, town: townId, won: !!outcome.won, band: outcome.band || 0 });
  state.night++;
  if (fallen(state).length >= WATCH.fallen) state.over = 'fallen';
  else if (state.night > WATCH.nights) state.over = 'held';
  else if (!threatened(state).length) {
    // Nothing left to go to: the county is quiet, and the watch is kept.
    state.over = 'held';
  }
  state.changes = changes;
  return changes;
}

// Standing at the end: towns still standing, out of nine.
export const standing = state => state.towns.filter(t => t.level !== LEVEL.FALLEN).length;
