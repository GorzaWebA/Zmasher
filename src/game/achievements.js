import { load, save } from './save.js';
import { CITIES } from './campaign.js';

export const ACHIEVEMENTS = [
  'first',
  'allsix',
  'commended',
  'cleanhands',
  'bridges',
  'thrift',
  'nooutside',
  'lastminute',
  'mutator',
  'nobreach',
  'gas',
  'nocall',
];

const RULES = {
  first: c => c.won,
  allsix: c => CITIES.every(city => c.save.progress[city.id]?.cleared),
  commended: c => c.band >= 3,
  cleanhands: c => c.won && c.r.ownFire === 0,
  bridges: c => c.s.bridgesLost >= 3,
  thrift: c => c.won && c.spentFrac < 0.6,
  nooutside: c => c.r.state === 'won' && c.r.sheltered >= c.r.population * 0.5,
  lastminute: c => c.won && c.timeLimit - c.r.time < 30,
  mutator: c => c.won && c.mutators.length >= 3,
  nobreach: c => c.won && c.shelters >= 3 && !c.s.sheltersBreached && !c.s.gatesBreached,
  gas: c => (c.s.killsBy?.blanket || 0) >= 30,
  nocall: c => c.won && c.s.abilitiesUsed === 0,
};

// Returns ids newly earned by this run.
export function evaluate({ result, band, mission, mutators = [], coop = false, custom = false, sim }) {
  const d = load();
  const spent = result.stats.spent.reduce((a, b) => a + b, 0);
  const ctx = {
    r: result,
    s: result.stats,
    band,
    won: result.state === 'won',
    save: d,
    coop,
    custom,
    mutators,
    spentFrac: spent / Math.max(1, mission.budget),
    timeLimit: mission.timeLimit,
    shelters: sim ? sim.units.filter(u => u.type === 'shelter').length : 0,
  };
  const fresh = [];
  for (const id of ACHIEVEMENTS) {
    if (d.achievements[id]) continue;
    try {
      if (RULES[id](ctx)) {
        d.achievements[id] = new Date().toISOString().slice(0, 10);
        fresh.push(id);
      }
    } catch {}
  }
  if (fresh.length) save();
  return fresh;
}
