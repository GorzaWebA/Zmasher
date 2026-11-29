import { test } from 'node:test';
import assert from 'node:assert/strict';
import { osmToMap, fetchOSMCity } from '../src/map/osm.js';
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

test('too little data is rejected as sparse, so the page can say so', () => {
  assert.throws(
    () => osmToMap({ elements: [] }, { lat0: 0, lon0: 0, mLat: 1, mLon: 1, name: 'x' }),
    e => e.kind === 'sparse',
  );
});

// fetchOSMCity against stubbed servers: which failure is reported, and that a busy Overpass falls over to the next.
async function withFetch(handler, fn) {
  const real = globalThis.fetch;
  globalThis.fetch = async (url, opts) => handler(String(url), opts);
  try {
    return await fn();
  } finally {
    globalThis.fetch = real;
  }
}
const reply = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });
const place = { lat: '52.0', lon: '21.0', name: 'Testtown', display_name: 'Testtown, Somewhere' };

test('an unknown place is reported as not found', async () => {
  await withFetch(
    url => (url.includes('nominatim') ? reply([]) : reply({ elements: [] })),
    () => assert.rejects(fetchOSMCity('Nowhereville'), e => e.kind === 'notFound'),
  );
});

test('a busy Overpass server falls over to the next one', async () => {
  const asked = [];
  const map = await withFetch(
    url => {
      if (url.includes('nominatim')) return reply([place]);
      asked.push(url);
      return asked.length === 1 ? reply({}, 429) : reply(fixture().data);
    },
    () => fetchOSMCity('Testtown'),
  );
  assert.equal(asked.length, 2);
  assert.equal(map.name, 'Testtown');
  assert.ok(map.roads.length >= 20);
});

test('every Overpass server failing is reported as busy', async () => {
  await withFetch(
    url => (url.includes('nominatim') ? reply([place]) : reply({ remark: 'runtime error: timeout', elements: [] })),
    () => assert.rejects(fetchOSMCity('Testtown'), e => e.kind === 'busy'),
  );
});
