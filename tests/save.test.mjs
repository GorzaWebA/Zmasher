import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fakeStorage } from './helpers.mjs';
fakeStorage();
const save = await import('../src/game/save.js');

test('save codes round trip and reject tampering', () => {
  const d = save.load();
  d.progress.tarnholm = { best: 4200, band: 2, plays: 3, cleared: true };
  d.achievements.first = '2026-11-28';
  save.save();
  const code = save.exportCode();
  assert.match(code, /^ZM1\./);
  save.resetAll();
  assert.equal(save.load().progress.tarnholm, undefined);
  assert.equal(save.importCode(code.slice(0, -1) + (code.endsWith('a') ? 'b' : 'a')), false);
  assert.equal(save.importCode(code), true);
  assert.equal(save.load().progress.tarnholm.best, 4200);
  assert.equal(save.points(), 2);
});

test('best scores are kept per city, sorted, and capped at ten', () => {
  save.resetAll();
  for (let i = 0; i < 14; i++) save.recordResult('lissau', { state: 'won', score: 1000 + i * 10, rate: 0.7 }, 2);
  const b = save.load().boards.lissau;
  assert.equal(b.length, 10);
  assert.equal(b[0].score, 1130);
  assert.ok(b.every((r, i) => i === 0 || b[i - 1].score >= r.score));
});
