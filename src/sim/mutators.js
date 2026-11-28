// Mutators change the rules of a run. Each one has a score multiplier so harder rules pay for themselves.
// `mission` edits happen before the sim is built; `rules` flags are read by the sim every tick.
export const MUTATORS = {
  scattered: { scoreMul: 1.15, mission: m => { m.scatter = 3; }, rules: r => { r.zSpeed *= 0.82; } },
  rotten:    { scoreMul: 1.2, rules: r => { r.rotten = true; } },
  swarm:     { scoreMul: 1.25, mission: m => { m.outbreakMul = (m.outbreakMul || 1) * 4; }, rules: r => { r.zHp *= 0.34; } },
  deaf:      { scoreMul: 1.2, rules: r => { r.deaf = true; } },
  austerity: { scoreMul: 1.2, mission: m => { m.budget = Math.round(m.budget * 0.72 / 5) * 5; }, rules: r => { r.extraCharges += 1; } },
  blackout:  { scoreMul: 1.25, rules: r => { r.rangeMul *= 0.72; r.spotMul *= 0.6; r.dark = true; } },
  sprinters: { scoreMul: 1.3, rules: r => { r.zSpeed *= 1.38; r.zHp *= 0.7; } },
  rushhour:  { scoreMul: 1.15, mission: m => { m.population = Math.round(m.population * 1.6); }, rules: r => { r.crowd = true; } },
  nocover:   { scoreMul: 1.1, mission: m => { m.budget = Math.round(m.budget * 1.35 / 5) * 5; }, rules: r => { r.abilities = false; } },
};
export const MUTATOR_ORDER = ['scattered', 'rotten', 'swarm', 'deaf', 'austerity', 'blackout', 'sprinters', 'rushhour', 'nocover'];

export function baseRules() {
  return { zSpeed: 1, zHp: 1, rotten: false, deaf: false, rangeMul: 1, spotMul: 1, dark: false, crowd: false, abilities: true, extraCharges: 0 };
}

export function applyMutators(mission, ids = []) {
  const m = structuredClone(mission);
  const rules = baseRules();
  let scoreMul = 1;
  for (const id of ids) {
    const mu = MUTATORS[id];
    if (!mu) continue;
    mu.mission?.(m);
    mu.rules?.(rules);
    scoreMul *= mu.scoreMul;
  }
  m.mutators = ids.slice();
  return { mission: m, rules, scoreMul: Math.round(scoreMul * 100) / 100 };
}
