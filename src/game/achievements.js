import { load, save } from './save.js';
import { CITIES } from './campaign.js';

export const ACHIEVEMENTS = ['first', 'allsix', 'commended', 'cleanhands', 'bridges', 'thrift', 'nooutside', 'lastminute', 'mutator', 'coop', 'editor', 'retry', 'gas', 'nocall'];

const RULES = {
  first: c => c.won,
  allsix: c => CITIES.every(city => c.save.progress[city.id]?.cleared),
  commended: c => c.band >= 3,
  cleanhands: c => c.won && c.r.ownFire === 0,
  bridges: c => c.s.bridgesLost >= 3,
  thrift: c => c.won && c.spentFrac < 0.6,
  nooutside: c => c.r.sheltered >= c.r.population * 0.5,
  lastminute: c => c.won && c.timeLimit - c.r.time < 30,
  mutator: c => c.won && c.mutators.length >= 3,
  coop: c => c.won && c.coop,
  editor: c => c.custom,
  retry: c => c.save.counters.restarts >= 10,
  gas: c => (c.s.killsBy?.blanket || 0) >= 30,
  nocall: c => c.won && c.s.abilitiesUsed === 0,
};

// Returns ids newly earned by this run.
export function evaluate({ result, band, mission, mutators = [], coop = false, custom = false }) {
  const d = load();
  const spent = result.stats.spent.reduce((a, b) => a + b, 0);
  const ctx = {
    r: result, s: result.stats, band, won: result.state === 'won', save: d, coop, custom, mutators,
    spentFrac: spent / Math.max(1, mission.budget), timeLimit: mission.timeLimit,
  };
  const fresh = [];
  for (const id of ACHIEVEMENTS) {
    if (d.achievements[id]) continue;
    try { if (RULES[id](ctx)) { d.achievements[id] = new Date().toISOString().slice(0, 10); fresh.push(id); } } catch {}
  }
  if (fresh.length) save();
  return fresh;
}

export function grant(id) {
  const d = load();
  if (d.achievements[id]) return false;
  d.achievements[id] = new Date().toISOString().slice(0, 10);
  save();
  return true;
}
