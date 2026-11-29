// Rule changes for replaying a city you have already contained. Multipliers reflect how much each one
// cut the scripted planners' win rate in balance runs, so the harder rules pay more.
export const MUTATORS = {
  scattered: {
    scoreMul: 1.12,
    mission: m => {
      m.scatter = 3;
    },
    rules: r => {
      r.zSpeed *= 0.82;
    },
  },
  rotten: {
    scoreMul: 1.35,
    rules: r => {
      r.rotten = true;
    },
  },
  swarm: {
    scoreMul: 1.24,
    mission: m => {
      m.outbreakMul = (m.outbreakMul || 1) * 4;
    },
    rules: r => {
      r.zHp *= 0.34;
    },
  },
  deaf: {
    scoreMul: 1.18,
    rules: r => {
      r.deaf = true;
    },
  },
  blackout: {
    scoreMul: 1.27,
    rules: r => {
      r.rangeMul *= 0.72;
      r.spotMul *= 0.6;
      r.dark = true;
    },
  },
  sprinters: {
    scoreMul: 1.41,
    rules: r => {
      r.zSpeed *= 1.38;
      r.zHp *= 0.7;
    },
  },
  rushhour: {
    scoreMul: 1.09,
    mission: m => {
      m.population = Math.round(m.population * 1.6);
    },
    rules: r => {
      r.crowd = true;
    },
  },
};
export const MUTATOR_ORDER = ['scattered', 'rotten', 'swarm', 'deaf', 'blackout', 'sprinters', 'rushhour'];

export function baseRules() {
  return {
    zSpeed: 1,
    zHp: 1,
    rotten: false,
    deaf: false,
    rangeMul: 1,
    spotMul: 1,
    dark: false,
    crowd: false,
    abilities: true,
    extraCharges: 0,
  };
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
