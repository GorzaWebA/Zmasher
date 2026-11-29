import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateCity, STYLES } from '../src/map/citygen.js';
import { buildGrid, T, isWalkableTerrain } from '../src/map/grid.js';
import { Rng } from '../src/core/rng.js';
import { slimMap, fattenMap, encodeShare, decodeShare } from '../src/map/codec.js';

test('rng is deterministic per seed and differs across seeds', () => {
  const a = new Rng('x'),
    b = new Rng('x'),
    c = new Rng('y');
  const sa = Array.from({ length: 8 }, () => a.next());
  assert.deepEqual(
    sa,
    Array.from({ length: 8 }, () => b.next()),
  );
  assert.notDeepEqual(
    sa,
    Array.from({ length: 8 }, () => c.next()),
  );
});

test('the same name always draws the same city', () => {
  const a = generateCity({ seed: 'Holmwick', style: 'river', w: 700, h: 500 });
  const b = generateCity({ seed: 'Holmwick', style: 'river', w: 700, h: 500 });
  const c = generateCity({ seed: 'Holmwich', style: 'river', w: 700, h: 500 });
  assert.equal(JSON.stringify(a), JSON.stringify(b));
  assert.notEqual(JSON.stringify(a.roads), JSON.stringify(c.roads));
});

for (const style of Object.keys(STYLES)) {
  test(`${style} city has connected streets, water, bridges and blocks`, () => {
    const map = generateCity({ seed: 'Conn-' + style, style, w: 900, h: 640 });
    const g = buildGrid(map);
    const walk = c => isWalkableTerrain(g.terrain[c]);
    let total = 0,
      start = -1;
    for (let c = 0; c < g.terrain.length; c++)
      if (walk(c)) {
        total++;
        if (start < 0) start = c;
      }
    const seen = new Uint8Array(g.terrain.length);
    let best = 0;
    for (let s = 0; s < g.terrain.length; s++) {
      if (!walk(s) || seen[s]) continue;
      const q = [s];
      seen[s] = 1;
      let n = 0;
      while (q.length) {
        const c = q.pop();
        n++;
        const x = c % g.cols,
          y = (c - x) / g.cols;
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          const nx = x + dx,
            ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= g.cols || ny >= g.rows) continue;
          const nc = ny * g.cols + nx;
          if (!seen[nc] && walk(nc)) {
            seen[nc] = 1;
            q.push(nc);
          }
        }
      }
      best = Math.max(best, n);
    }
    assert.ok(best / total > 0.9, `largest street network covers ${((best / total) * 100).toFixed(1)}%`);
    assert.ok(g.blocks.length > 80, 'has city blocks');
    if (STYLES[style].river) {
      assert.ok(
        g.terrain.some(t => t === T.WATER),
        'has water',
      );
      assert.ok(g.bridgeCount >= 1, 'river is bridged');
    }
  });
}

test('map share codes survive a round trip', async () => {
  const map = generateCity({ seed: 'Codec', style: 'port', w: 600, h: 420 });
  const code = await encodeShare({ k: 'm', map: slimMap(map), mission: { population: 300 } });
  const back = await decodeShare('#map=' + code);
  const fat = fattenMap(back.map);
  assert.equal(fat.roads.length, map.roads.length);
  assert.equal(back.mission.population, 300);
  assert.ok(code.length < JSON.stringify(map).length, 'code is smaller than raw JSON');
});
