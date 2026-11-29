import { test } from 'node:test';
import assert from 'node:assert/strict';
import { osmToMap } from '../src/map/osm.js';
import { buildGrid, T } from '../src/map/grid.js';

// A synthetic Overpass reply: a grid of residential streets, a river and one bridge over it.
function fixture() {
  const lat0 = 52.0,
    lon0 = 21.0,
    els = [];
  const g = (lat, lon) => ({ lat, lon });
  for (let i = -6; i <= 6; i++) {
    els.push({
      type: 'way',
      tags: { highway: 'residential', name: `Street ${i}` },
      geometry: [g(lat0 + i * 0.0006, lon0 - 0.008), g(lat0 + i * 0.0006, lon0 + 0.008)],
    });
    els.push({
      type: 'way',
      tags: { highway: i === 0 ? 'primary' : 'residential' },
      geometry: [g(lat0 - 0.0035, lon0 + i * 0.0012), g(lat0 + 0.0035, lon0 + i * 0.0012)],
    });
  }
  els.push({
    type: 'way',
    tags: { waterway: 'river', name: 'Test River' },
    geometry: [g(lat0 + 0.0021, lon0 - 0.009), g(lat0 + 0.0021, lon0 + 0.009)],
  });
  els.push({
    type: 'way',
    tags: { highway: 'secondary', bridge: 'yes', name: 'Test Bridge' },
    geometry: [g(lat0 + 0.0019, lon0 + 0.0042), g(lat0 + 0.0023, lon0 + 0.0042)],
  });
  els.push({
    type: 'way',
    tags: { leisure: 'park', name: 'Test Park' },
    geometry: [
      g(lat0 - 0.001, lon0 - 0.003),
      g(lat0 - 0.001, lon0 - 0.002),
      g(lat0 - 0.0015, lon0 - 0.002),
      g(lat0 - 0.0015, lon0 - 0.003),
    ],
  });
  return { data: { elements: els }, lat0, lon0 };
}

test('Overpass ways become a playable plan with water, a bridge and credit', () => {
  const { data, lat0, lon0 } = fixture();
  const mLat = 110540,
    mLon = 111320 * Math.cos((lat0 * Math.PI) / 180);
  const map = osmToMap(data, { lat0, lon0, mLat, mLon, name: 'Testowo' });
  assert.equal(map.attribution, '© OpenStreetMap contributors');
  assert.ok(map.roads.length >= 20);
  assert.ok(map.roads.some(r => r.kind === 'bridge'));
  assert.equal(map.rivers.length, 1);
  const grid = buildGrid(map);
  assert.ok(grid.terrain.includes(T.WATER));
  assert.ok(grid.terrain.includes(T.BRIDGE));
  assert.ok(grid.blocks.length > 20);
});

test('too little data is rejected so the caller falls back to the generator', () => {
  assert.throws(() => osmToMap({ elements: [] }, { lat0: 0, lon0: 0, mLat: 1, mLon: 1, name: 'x' }), /too few/);
});
