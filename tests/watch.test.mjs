import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Rng } from '../src/core/rng.js';
import { WATCH, LEVEL, newWatch, endNight, threatened, fallen, neighbours, drawFor, watchMission, standing } from '../src/game/watch.js';

test('a new watch is nine named towns with two first reports that are not next to each other', () => {
  const w = newWatch('test');
  assert.equal(w.towns.length, 9);
  assert.equal(new Set(w.towns.map(t => t.name)).size, 9);
  const th = threatened(w);
  assert.equal(th.length, 2);
  assert.ok(!neighbours(w, th[0].id).includes(th[1].id) || neighbours(w, th[0].id).length === 8);
  assert.deepEqual(newWatch('test'), w, 'same seed, same county');
});

test('the town you go to is settled and every other reported town gets worse', () => {
  const w = newWatch('settle');
  const [a, b] = threatened(w);
  endNight(w, a.id, { won: true, band: 2 });
  assert.equal(w.towns[a.id].level, LEVEL.CLEAR);
  assert.equal(w.towns[b.id].level, LEVEL.SPREADING);
  assert.equal(w.night, 2);
  endNight(w, a.id === 0 ? 1 : 0, { won: false, band: 0 });
  assert.equal(w.towns[b.id].level, LEVEL.FALLEN, 'a spreading town left alone falls');
});

test('each night offers shelters and wardens and three other units, the same for every town', () => {
  for (let n = 1; n <= 10; n++) {
    const w = newWatch('draw');
    w.night = n;
    const d = drawFor(w);
    assert.equal(d.units.length, 5);
    assert.ok(d.units.includes('shelter') && d.units.includes('wardens'));
    assert.equal(Object.keys(d.abilities).length, 2);
    const m = watchMission(w, w.towns[0]);
    assert.deepEqual(m.units, d.units);
    assert.ok(m.id.includes(':'), 'watch nights pay no requisition points');
  }
});

test('winning every night keeps the county; losing every night loses it before dawn of the tenth', () => {
  for (let k = 0; k < 20; k++) {
    // Going to the worst town each night and winning there loses nothing.
    const good = newWatch('good' + k);
    while (!good.over) endNight(good, threatened(good).sort((a, b) => b.level - a.level)[0].id, { won: true, band: 2 });
    assert.equal(good.over, 'held');
    assert.equal(standing(good), 9);
    const bad = newWatch('bad' + k);
    while (!bad.over) endNight(bad, threatened(bad)[0].id, { won: false, band: 0 });
    assert.equal(bad.over, 'fallen');
    assert.ok(bad.night <= WATCH.nights, `fell after night ${bad.night - 1}`);
    assert.ok(fallen(bad).length >= WATCH.fallen);
  }
});

test('a player who wins three nights in four keeps the county about half the time', () => {
  const rng = new Rng('mc');
  let held = 0;
  const N = 400;
  for (let k = 0; k < N; k++) {
    const w = newWatch('mc' + k);
    while (!w.over) {
      const th = threatened(w).sort((a, b) => b.level - a.level);
      endNight(w, th[0].id, { won: rng.chance(0.75), band: 2 });
    }
    if (w.over === 'held') held++;
  }
  assert.ok(held > N * 0.35 && held < N * 0.75, `${held} of ${N}`);
});
