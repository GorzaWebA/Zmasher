// Every tunable number lives here. Values were set by tools/balance.mjs runs; see notes/balance.txt.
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
  wardens: { cost: 340, place: 'roof', hp: 520, range: 74, reload: 0.85, dmg: 38, acc: 0.78, noise: 90, frame: 'wide', key: '2' },
  longwatch: { cost: 410, place: 'roof', hp: 160, range: 236, reload: 2.4, dmg: 125, acc: 0.93, noise: 160, frame: 'wide', key: '3' },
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
    key: '4',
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
    key: '5',
  },
  mines: { cost: 180, place: 'street', hp: 1, count: 3, spacing: 7, trigger: 3.8, blast: 11, dmg: 230, frame: 'square', key: '8' },
  charge: { cost: 95, place: 'street', hp: 1, blast: 19, dmg: 420, frame: 'square', key: '9' },
  shelter: { cost: 260, place: 'roof', hp: 2400, doorBash: 0.6, capacity: 95, frame: 'square', key: '1' },
  barricade: { cost: 70, place: 'span', hp: 380, maxSpan: 44, frame: 'square', key: '6' },
  gate: { cost: 135, place: 'span', hp: 300, maxSpan: 44, frame: 'square', key: '7' },
};
export const UNIT_ORDER = ['shelter', 'wardens', 'longwatch', 'hotbox', 'mortar', 'barricade', 'gate', 'mines', 'charge'];

export const ABILITIES = {
  lowpass: { charges: 1, cooldown: 50, delay: 3.6, length: 170, bombs: 8, blast: 15, dmg: 320, aim: 'line', key: 'Q' },
  rotor: { charges: 1, cooldown: 70, delay: 2.5, duration: 24, orbit: 32, range: 62, reload: 0.11, dmg: 17, aim: 'point', key: 'W' },
  drop: { charges: 2, cooldown: 40, delay: 4.2, count: 6, hp: 70, range: 58, reload: 1.0, dmg: 34, life: 70, aim: 'point', key: 'E' },
  lance: { charges: 1, cooldown: 60, delay: 2.6, blast: 26, dmg: 650, aim: 'point', key: 'R' },
  blanket: { charges: 2, cooldown: 35, delay: 1.4, radius: 34, duration: 17, dps: 10, slow: 0.5, aim: 'point', key: 'T' },
  tincan: { charges: 1, cooldown: 80, delay: 1.0, hp: 950, speed: 11, range: 72, reload: 0.24, dmg: 18, life: 75, aim: 'point', key: 'Y' },
};
export const ABILITY_ORDER = ['lowpass', 'rotor', 'drop', 'lance', 'blanket', 'tincan'];

export const STEER = { corridors: 3, holds: 2, corridorRadius: 14, holdRadius: 60, holdKeep: 13 };

// Units on roofs are inside a building: cases have to dig them out, which takes longer.
export const ROOF_BASH = 0.5;

// Nothing may be placed this close to an outbreak site; otherwise the opening second decides everything.
export const HOT_ZONE = 46;

export const SCORE = { perSurvivor: 10, perSheltered: 4, perOwnFire: 15, perUnspent: 0.2 };
