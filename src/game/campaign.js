// The county: six cities. Each has one thing that makes it play differently, and its numbers come from
// tools/balance.mjs runs (notes/balance.txt). Wins turn out bimodal: a plan that holds keeps 96% or more,
// one that breaks cascades into a loss. So the Adequate and Commended bands sit at the 35th and 80th
// percentile of winning runs, which is where a few losses and a clean plan actually separate.
export const CITIES = [
  {
    id: 'tarnholm',
    name: 'Tarnholm',
    map: {
      seed: 'Tarnholm',
      style: 'river',
      w: 1000,
      h: 720,
      river: 'Tarn',
      overrides: { ring: 0, arterials: [3, 4], bridges: [2, 2], tributary: 0 },
    },
    population: 520,
    sites: 1,
    casesPerSite: 8,
    mix: {},
    budget: 1945,
    timeLimit: 300,
    failBelow: 0.42,
    arrivals: [{ t: 95, count: 7 }],
    bands: [0.985, 0.995],
    units: ['shelter', 'wardens', 'longwatch', 'barricade', 'gate'],
    abilities: { lowpass: 1, drop: 2 },
  },
  {
    id: 'lisby',
    name: 'Lisby-on-Wend',
    map: { seed: 'Lisby-on-Wend', style: 'river', w: 1100, h: 780, overrides: { meander: 1, bridges: [3, 3], tributary: 0 } },
    population: 760,
    sites: 2,
    casesPerSite: 7,
    mix: {},
    budget: 2730,
    timeLimit: 360,
    failBelow: 0.38,
    arrivals: [{ t: 110, count: 8 }],
    bands: [0.985, 0.995],
    units: ['shelter', 'wardens', 'longwatch', 'hotbox', 'barricade', 'gate', 'mines', 'charge'],
    abilities: { lowpass: 1, drop: 2, blanket: 1 },
  },
  {
    id: 'kesby',
    name: 'Kesby Junction',
    map: { seed: 'Kesby Junction', style: 'junction', w: 1150, h: 800, river: 'Kesh', overrides: { bridges: [4, 4] } },
    population: 880,
    sites: 2,
    casesPerSite: 7,
    mix: { bolter: 0.07 },
    budget: 3560,
    timeLimit: 450,
    failBelow: 0.36,
    arrivals: [{ t: 140, count: 9 }],
    bands: [0.975, 0.995],
    units: ['shelter', 'wardens', 'longwatch', 'hotbox', 'mortar', 'barricade', 'gate', 'mines', 'charge'],
    abilities: { lowpass: 1, drop: 2, blanket: 1, rotor: 1 },
  },
  {
    id: 'marrowgate',
    name: 'Marrowgate',
    map: { seed: 'Marrowgate', style: 'port', w: 1200, h: 840, river: 'Marrow', overrides: { piers: [5, 5], bridges: [2, 2] } },
    population: 1040,
    sites: 3,
    casesPerSite: 6,
    mix: { bolter: 0.1, lump: 0.04 },
    budget: 4615,
    timeLimit: 540,
    failBelow: 0.33,
    arrivals: [
      { t: 150, count: 9 },
      { t: 290, count: 11 },
    ],
    bands: [0.965, 0.985],
    units: null,
    abilities: { lowpass: 1, drop: 3, blanket: 1, rotor: 2, lance: 1 },
  },
  {
    id: 'rookhythe',
    name: 'Rookhythe Heights',
    map: { seed: 'Rookhythe Heights', style: 'hill', w: 1200, h: 860, river: 'Rook', overrides: { bridges: [3, 3] } },
    population: 1150,
    sites: 3,
    casesPerSite: 7,
    mix: { bolter: 0.12, lump: 0.05 },
    budget: 5165,
    timeLimit: 570,
    failBelow: 0.33,
    arrivals: [
      { t: 160, count: 10 },
      { t: 320, count: 12 },
    ],
    bands: [0.96, 0.985],
    units: null,
    abilities: { lowpass: 1, drop: 3, blanket: 1, rotor: 2, lance: 1, tincan: 1 },
  },
  {
    id: 'wendmouth',
    name: 'Greater Wendmouth',
    map: { seed: 'Greater Wendmouth', style: 'capital', w: 1450, h: 1000, river: 'Wend', overrides: { bridges: [6, 6] } },
    population: 1420,
    sites: 4,
    casesPerSite: 6,
    mix: { bolter: 0.14, lump: 0.06 },
    budget: 7085,
    timeLimit: 630,
    failBelow: 0.3,
    arrivals: [
      { t: 170, count: 11 },
      { t: 330, count: 14 },
    ],
    bands: [0.96, 0.985],
    units: null,
    abilities: { lowpass: 2, drop: 3, blanket: 2, rotor: 2, lance: 1, tincan: 2 },
  },
];

export const ALL_UNITS = ['shelter', 'wardens', 'longwatch', 'hotbox', 'mortar', 'barricade', 'gate', 'mines', 'charge'];
export const OPEN_ABILITIES = { lowpass: 1, drop: 1, blanket: 1, rotor: 1, lance: 1 };

// The one place a mission is assembled, whether it comes from the campaign, a typed name, OpenStreetMap or the editor.
export function makeMission(def) {
  return {
    id: def.id,
    seed: def.seed ?? def.id,
    name: def.name,
    population: def.population,
    sites: def.sites ?? 2,
    casesPerSite: def.casesPerSite ?? 8,
    mix: def.mix || {},
    budget: def.budget,
    timeLimit: def.timeLimit ?? 420,
    failBelow: def.failBelow ?? 0.35,
    bands: def.bands || [0.97, 0.99],
    units: def.units || ALL_UNITS,
    abilities: { ...(def.abilities || OPEN_ABILITIES) },
    players: def.players || 1,
    outbreaks: def.outbreaks,
    arrivals: (def.arrivals || []).map(a => ({ ...a })),
  };
}

// Population and allocation for a map that wasn't hand-tuned: about one person per 1 150 square units,
// and enough money to shelter roughly half of them and still guard the doors.
export function missionForMap(map, over = {}) {
  const population = Math.max(200, Math.min(1500, Math.round((map.w * map.h) / 1150)));
  const sites = over.sites ?? (population > 1100 ? 3 : population > 700 ? 2 : 1);
  return makeMission({
    population,
    sites,
    budget: Math.round(population * 3.3 + sites * 263),
    arrivals: [{ t: 120, count: 6 + sites * 2 }],
    mix: { bolter: 0.06 },
    ...over,
  });
}

export function missionFor(city, { coop = false } = {}) {
  return makeMission({ ...city, seed: city.id, players: coop ? 2 : 1 });
}

// Ratings: 0 lost, 1 contained, 2 adequate, 3 commended.
export function bandFor(result, mission) {
  if (!result || result.state !== 'won') return 0;
  const [b2, b3] = mission.bands || [0.75, 0.88];
  return result.rate >= b3 ? 3 : result.rate >= b2 ? 2 : 1;
}

// Upgrade sizes were picked so each one changes a balance run by a few points, not a landslide.
export const UPGRADES = {
  allocation: {
    cost: 2,
    mods: m => {
      m.budgetMul = (m.budgetMul || 1) * 1.09;
    },
  },
  drills: {
    cost: 1,
    mods: m => {
      m.drills = true;
    },
  },
  optics: {
    cost: 1,
    mods: m => {
      (m.rangeMul ||= {}).longwatch = 1.18;
    },
  },
  doors: {
    cost: 2,
    mods: m => {
      m.shelterCap = 1.21;
      (m.hpMul ||= {}).shelter = 1.3;
    },
  },
  cooling: {
    cost: 1,
    mods: m => {
      m.coolMul = 1.35;
    },
  },
  spotters: {
    cost: 1,
    mods: m => {
      m.spotMul = 1.4;
    },
  },
  sorties: {
    cost: 2,
    mods: m => {
      (m.charges ||= {}).lowpass = 1;
    },
  },
  wardens: {
    cost: 1,
    mods: m => {
      (m.hpMul ||= {}).wardens = 1.4;
    },
  },
};
export const UPGRADE_ORDER = ['allocation', 'drills', 'optics', 'doors', 'cooling', 'spotters', 'sorties', 'wardens'];

export function modsFrom(owned = []) {
  const m = {};
  for (const id of owned) UPGRADES[id]?.mods(m);
  return m;
}
