// The district: six cities with a hand-tuned ramp. Numbers were set against tools/balance.mjs.
export const CITIES = [
  {
    id: 'tarnholm', name: 'Tarnholm', map: { seed: 'Tarnholm', style: 'river', w: 1000, h: 720 },
    population: 520, sites: 1, casesPerSite: 8, mix: {}, budget: 1945, timeLimit: 360, failBelow: 0.35,
    bands: [0.62, 0.78], units: ['shelter', 'wardens', 'longwatch', 'barricade', 'gate'], abilities: { lowpass: 1 },
  },
  {
    id: 'lissau', name: 'Lissau-on-Wend', map: { seed: 'Lissau-on-Wend', style: 'river', w: 1100, h: 780 },
    population: 760, sites: 2, casesPerSite: 7, mix: {}, budget: 2730, timeLimit: 390, failBelow: 0.35,
    bands: [0.6, 0.76], units: ['shelter', 'wardens', 'longwatch', 'hotbox', 'barricade', 'gate', 'mines', 'charge'], abilities: { lowpass: 1, drop: 1, blanket: 1 },
  },
  {
    id: 'kessel', name: 'Kessel Junction', map: { seed: 'Kessel Junction', style: 'junction', w: 1150, h: 800 },
    population: 880, sites: 2, casesPerSite: 7, mix: { bolter: 0.07 }, budget: 3560, timeLimit: 480, failBelow: 0.35,
    bands: [0.58, 0.74], units: ['shelter', 'wardens', 'longwatch', 'hotbox', 'mortar', 'barricade', 'gate', 'mines', 'charge'], abilities: { lowpass: 1, drop: 1, blanket: 1, rotor: 1 },
  },
  {
    id: 'marrowgate', name: 'Marrowgate', map: { seed: 'Marrowgate', style: 'port', w: 1200, h: 840 },
    population: 1040, sites: 3, casesPerSite: 6, mix: { bolter: 0.1, lump: 0.04 }, budget: 4385, timeLimit: 480, failBelow: 0.35,
    bands: [0.56, 0.72], units: null, abilities: { lowpass: 1, drop: 1, blanket: 1, rotor: 1, lance: 1 },
  },
  {
    id: 'vrana', name: 'Vrana Heights', map: { seed: 'Vrana Heights', style: 'hill', w: 1200, h: 860 },
    population: 1150, sites: 3, casesPerSite: 7, mix: { bolter: 0.12, lump: 0.05 }, budget: 4890, timeLimit: 510, failBelow: 0.35,
    bands: [0.55, 0.7], units: null, abilities: { lowpass: 1, drop: 2, blanket: 1, rotor: 1, lance: 1, tincan: 1 },
  },
  {
    id: 'ostmark', name: 'Greater Ostmark', map: { seed: 'Greater Ostmark', style: 'capital', w: 1450, h: 1000 },
    population: 1420, sites: 4, casesPerSite: 7, mix: { bolter: 0.14, lump: 0.06 }, budget: 6245, timeLimit: 540, failBelow: 0.35,
    bands: [0.52, 0.68], units: null, abilities: { lowpass: 2, drop: 2, blanket: 2, rotor: 1, lance: 1, tincan: 1 },
  },
];

export const ALL_UNITS = ['shelter', 'wardens', 'longwatch', 'hotbox', 'mortar', 'barricade', 'gate', 'mines', 'charge'];

export function missionFor(city, { coop = false } = {}) {
  return {
    id: city.id, seed: city.id, name: city.name,
    population: city.population, sites: city.sites, casesPerSite: city.casesPerSite, mix: city.mix,
    budget: city.budget, timeLimit: city.timeLimit, failBelow: city.failBelow, bands: city.bands,
    units: city.units || ALL_UNITS, abilities: { ...city.abilities }, players: coop ? 2 : 1,
    outbreaks: city.outbreaks,
  };
}

// Ratings: 0 lost, 1 contained, 2 adequate, 3 commended.
export function bandFor(result, mission) {
  if (!result || result.state !== 'won') return 0;
  const [b2, b3] = mission.bands || [0.6, 0.76];
  return result.rate >= b3 ? 3 : result.rate >= b2 ? 2 : 1;
}

export const UPGRADES = {
  allocation: { cost: 2, mods: m => { m.budgetMul = (m.budgetMul || 1) * 1.08; } },
  drills: { cost: 1, mods: m => { m.drills = true; } },
  optics: { cost: 1, mods: m => { (m.rangeMul ||= {}).longwatch = 1.15; } },
  doors: { cost: 2, mods: m => { m.shelterCap = 1.2; (m.hpMul ||= {}).shelter = 1.25; } },
  cooling: { cost: 1, mods: m => { m.coolMul = 1.3; } },
  spotters: { cost: 1, mods: m => { m.spotMul = 1.3; } },
  sorties: { cost: 2, mods: m => { (m.charges ||= {}).lowpass = 1; } },
  wardens: { cost: 1, mods: m => { (m.hpMul ||= {}).wardens = 1.3; } },
};
export const UPGRADE_ORDER = ['allocation', 'drills', 'optics', 'doors', 'cooling', 'spotters', 'sorties', 'wardens'];

export function modsFrom(owned = []) {
  const m = {};
  for (const id of owned) UPGRADES[id]?.mods(m);
  return m;
}
