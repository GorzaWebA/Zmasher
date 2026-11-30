// Every tunable number lives here. Unit and case stats are judged, not measured: the balance runs vary plans
// and seeds, not these values. notes/tuning.md says which numbers have been measured.
// Distances are plan units (roughly metres), times are seconds, speeds are units per second.

export const TICK = 1 / 20;

export const PEOPLE = {
  // Running people tire: a panicked sprint lasts `stamina` seconds, then they drop to `spent` until they recover.
  civ: { wander: 2.1, walk: 4.4, run: 7.4, spent: 3.6, stamina: 6, recover: 0.4, sight: 34, panicRadius: 18, separation: 2.6 },
  shuffler: { hp: 100, speed: 5.0, sight: 22, reach: 1.7, bite: 1.0, bash: 14, label: 'Shuffler' },
  bolter: { hp: 55, speed: 8.9, sight: 40, reach: 1.7, bite: 0.8, bash: 9, label: 'Bolter' },
  lump: { hp: 430, speed: 3.4, sight: 18, reach: 2.2, bite: 1.4, bash: 52, label: 'Lump' },
  turnTime: 3.4,
};

export const ZTYPE = { shuffler: 0, bolter: 1, lump: 2 };
export const ZNAMES = ['shuffler', 'bolter', 'lump'];

// place: 'roof' = a building edge facing a street, 'street' = on a walkable cell, 'span' = across a street, 'any' = roof or street
export const UNITS = {
  wardens: { cost: 340, place: 'roof', hp: 520, range: 74, reload: 0.85, dmg: 38, acc: 0.78, noise: 90, frame: 'wide' },
  longwatch: { cost: 410, place: 'roof', hp: 160, range: 236, reload: 2.4, dmg: 125, acc: 0.93, noise: 160, frame: 'wide' },
  hotbox: {
    cost: 515,
    place: 'street',
    hp: 420,
    range: 88,
    reload: 0.17,
    dmg: 15,
    acc: 0.6,
    heatPerShot: 6.5,
    cool: 17,
    noise: 120,
    frame: 'square',
  },
  mortar: {
    cost: 620,
    place: 'any',
    hp: 120,
    range: 330,
    minRange: 44,
    reload: 4.6,
    flight: 2.1,
    blast: 16,
    dmg: 135,
    spot: 80,
    noise: 200,
    frame: 'wide',
  },
  mines: { cost: 180, place: 'street', hp: 1, count: 3, spacing: 7, trigger: 3.8, blast: 11, dmg: 230, frame: 'square' },
  charge: { cost: 95, place: 'street', hp: 1, blast: 19, dmg: 420, frame: 'square' },
  shelter: { cost: 260, place: 'roof', hp: 2400, doorBash: 0.6, capacity: 95, frame: 'square' },
  barricade: { cost: 70, place: 'span', hp: 380, maxSpan: 44, frame: 'square' },
  gate: { cost: 135, place: 'span', hp: 300, maxSpan: 44, frame: 'square' },
  // A landing pad on open ground. People wait beside it in the open; a helicopter takes up to `lift` of them
  // away every `every` seconds, the first `first` seconds after the siren. Those lifted are safe for good.
  evac: { cost: 300, place: 'street', hp: 900, capacity: 30, lift: 20, first: 45, every: 55, noise: 110, frame: 'square' },
  // A loudspeaker on a pole. From the siren until `life` runs out it draws every case within `pull` that isn't
  // already at someone's throat, and the rest prefer it to a person up to `lead` further away. A pole is hard to
  // get at: it takes `bashMul` of the usual knocking, so a small group mills round it and a horde brings it down.
  decoy: { cost: 150, place: 'street', hp: 900, bashMul: 0.3, life: 60, pull: 64, lead: 60, frame: 'square' },
};
export const UNIT_ORDER = ['shelter', 'evac', 'wardens', 'longwatch', 'hotbox', 'mortar', 'barricade', 'gate', 'mines', 'charge', 'decoy'];

export const ABILITIES = {
  lowpass: { charges: 1, cooldown: 50, delay: 3.6, length: 170, bombs: 8, blast: 15, dmg: 320, aim: 'line' },
  rotor: { charges: 1, cooldown: 70, delay: 2.5, duration: 24, orbit: 32, range: 62, reload: 0.11, dmg: 17, aim: 'point' },
  drop: { charges: 2, cooldown: 40, delay: 4.2, count: 6, hp: 70, range: 58, reload: 1.0, dmg: 34, life: 70, aim: 'point' },
  lance: { charges: 1, cooldown: 60, delay: 2.6, blast: 26, dmg: 650, aim: 'point' },
  blanket: { charges: 2, cooldown: 35, delay: 1.4, radius: 34, duration: 17, dps: 10, slow: 0.5, aim: 'point' },
  tincan: { charges: 1, cooldown: 80, delay: 1.0, hp: 950, speed: 11, range: 72, reload: 0.24, dmg: 18, life: 75, aim: 'point' },
};
export const ABILITY_ORDER = ['lowpass', 'rotor', 'drop', 'lance', 'blanket', 'tincan'];

export const STEER = { corridors: 3, holds: 2, corridorRadius: 14, holdRadius: 60, holdKeep: 13 };

// Units on roofs are inside a building: cases have to dig them out, which takes longer.
export const ROOF_BASH = 0.5;

// Nothing may be placed this close to an outbreak site; otherwise the opening second decides everything.
export const HOT_ZONE = 46;

export const SCORE = { perSurvivor: 10, perSheltered: 4, perOwnFire: 15, perUnspent: 0.2 };
