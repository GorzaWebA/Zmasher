import { pointInPoly } from '../core/geom.js';

export const CELL = 4;
export const T = { LAND: 0, ROAD: 1, WATER: 2, PARK: 3, BRIDGE: 4, RAIL: 5, PLAZA: 6, PIER: 7 };

export const isWalkableTerrain = t => t === T.ROAD || t === T.PARK || t === T.BRIDGE || t === T.PLAZA || t === T.PIER;

// Raster roads a little wider than they are drawn so diagonal streets stay 4-connected for agents.
const ROAD_PAD = 1.6;

export function rasterCapsules(cols, rows, pts, half, visit) {
  for (let i = 0; i + 3 < pts.length; i += 2) {
    const ax = pts[i],
      ay = pts[i + 1],
      bx = pts[i + 2],
      by = pts[i + 3];
    const x0 = Math.max(0, Math.floor((Math.min(ax, bx) - half) / CELL));
    const x1 = Math.min(cols - 1, Math.floor((Math.max(ax, bx) + half) / CELL));
    const y0 = Math.max(0, Math.floor((Math.min(ay, by) - half) / CELL));
    const y1 = Math.min(rows - 1, Math.floor((Math.max(ay, by) + half) / CELL));
    const dx = bx - ax,
      dy = by - ay,
      l2 = dx * dx + dy * dy || 1e-9;
    for (let y = y0; y <= y1; y++) {
      const py = (y + 0.5) * CELL;
      for (let x = x0; x <= x1; x++) {
        const px = (x + 0.5) * CELL;
        let t = ((px - ax) * dx + (py - ay) * dy) / l2;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const ex = px - (ax + t * dx),
          ey = py - (ay + t * dy);
        const d = Math.sqrt(ex * ex + ey * ey);
        if (d <= half) visit(y * cols + x, d, i >> 1, t);
      }
    }
  }
}

export function rasterPolygon(cols, rows, poly, visit) {
  let minx = Infinity,
    miny = Infinity,
    maxx = -Infinity,
    maxy = -Infinity;
  for (let i = 0; i < poly.length; i += 2) {
    minx = Math.min(minx, poly[i]);
    maxx = Math.max(maxx, poly[i]);
    miny = Math.min(miny, poly[i + 1]);
    maxy = Math.max(maxy, poly[i + 1]);
  }
  const x0 = Math.max(0, Math.floor(minx / CELL)),
    x1 = Math.min(cols - 1, Math.floor(maxx / CELL));
  const y0 = Math.max(0, Math.floor(miny / CELL)),
    y1 = Math.min(rows - 1, Math.floor(maxy / CELL));
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      if (pointInPoly((x + 0.5) * CELL, (y + 0.5) * CELL, poly)) visit(y * cols + x);
    }
}

export function buildGrid(map) {
  const cols = Math.ceil(map.w / CELL),
    rows = Math.ceil(map.h / CELL),
    n = cols * rows;
  const terrain = new Uint8Array(n);
  const roadId = new Int16Array(n).fill(-1);
  const roadDist = new Float32Array(n).fill(1e9);
  const bridgeId = new Int16Array(n).fill(-1);
  const landmark = new Int8Array(n).fill(-1);

  for (const s of map.sea || [])
    rasterPolygon(cols, rows, s.pts, i => {
      terrain[i] = T.WATER;
    });
  for (const r of map.rivers || [])
    rasterCapsules(cols, rows, r.pts, r.w / 2, i => {
      terrain[i] = T.WATER;
    });
  for (const rl of map.rails || [])
    rasterCapsules(cols, rows, rl.pts, 3.2, i => {
      if (terrain[i] === T.LAND) terrain[i] = T.RAIL;
    });
  for (const p of map.parks || [])
    rasterPolygon(cols, rows, p.pts, i => {
      if (terrain[i] === T.LAND) terrain[i] = p.plaza ? T.PLAZA : T.PARK;
    });

  const roads = map.roads;
  for (let r = 0; r < roads.length; r++) {
    const road = roads[r];
    if (road.kind === 'bridge' || road.kind === 'pier') continue;
    rasterCapsules(cols, rows, road.pts, road.w / 2 + ROAD_PAD, (i, d) => {
      const t = terrain[i];
      if (t === T.WATER) return;
      if (t === T.RAIL && road.kind !== 'arterial' && road.kind !== 'main' && road.kind !== 'ring') return;
      if (t !== T.PLAZA) terrain[i] = T.ROAD;
      if (d < roadDist[i]) {
        roadDist[i] = d;
        roadId[i] = r;
      }
    });
  }
  // Bridges and piers go last so they can sit on water, and they own their cells for C4 purposes.
  let bIndex = 0;
  for (let r = 0; r < roads.length; r++) {
    const road = roads[r];
    if (road.kind !== 'bridge' && road.kind !== 'pier') continue;
    const bid = road.kind === 'bridge' ? bIndex++ : -1;
    road.bridgeIndex = bid;
    rasterCapsules(cols, rows, road.pts, road.w / 2 + ROAD_PAD * 0.6, (i, d, seg, t) => {
      const was = terrain[i];
      if (was === T.WATER || road.kind === 'pier') terrain[i] = road.kind === 'bridge' ? T.BRIDGE : T.PIER;
      else if (was !== T.ROAD && was !== T.PLAZA) terrain[i] = T.ROAD;
      if (road.kind === 'bridge' && was === T.WATER) bridgeId[i] = bid;
      if (d < roadDist[i] + 2) {
        roadDist[i] = d;
        roadId[i] = r;
      }
    });
  }
  (map.landmarks || []).forEach((lm, k) =>
    rasterPolygon(cols, rows, lm.pts, i => {
      if (terrain[i] === T.LAND) landmark[i] = k;
    }),
  );

  // Walkable cells that no road claimed (parks, plazas) borrow the nearest road name for event messages.
  const blockId = new Int32Array(n).fill(-1);
  const blocks = [];
  const queue = new Int32Array(n);
  for (let s = 0; s < n; s++) {
    if (terrain[s] !== T.LAND || blockId[s] !== -1) continue;
    const id = blocks.length;
    let head = 0,
      tail = 0,
      count = 0,
      sx = 0,
      sy = 0,
      edge = 0,
      minx = cols,
      miny = rows,
      maxx = 0,
      maxy = 0;
    queue[tail++] = s;
    blockId[s] = id;
    while (head < tail) {
      const c = queue[head++];
      const x = c % cols,
        y = (c / cols) | 0;
      count++;
      sx += x;
      sy += y;
      if (x < minx) minx = x;
      if (x > maxx) maxx = x;
      if (y < miny) miny = y;
      if (y > maxy) maxy = y;
      let touchesStreet = false;
      for (let k = 0; k < 4; k++) {
        const nx = x + (k === 0 ? 1 : k === 1 ? -1 : 0),
          ny = y + (k === 2 ? 1 : k === 3 ? -1 : 0);
        if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
        const nc = ny * cols + nx;
        const nt = terrain[nc];
        if (nt === T.LAND && blockId[nc] === -1) {
          blockId[nc] = id;
          queue[tail++] = nc;
        } else if (isWalkableTerrain(nt)) touchesStreet = true;
      }
      if (touchesStreet) edge++;
    }
    blocks.push({ id, count, cx: (sx / count + 0.5) * CELL, cy: (sy / count + 0.5) * CELL, edge, minx, miny, maxx, maxy });
  }

  // Depth of each land cell from the nearest open cell, in cells. Drives courtyards and roof placement.
  const depth = new Uint8Array(n);
  let head = 0,
    tail = 0;
  for (let i = 0; i < n; i++) {
    if (terrain[i] === T.LAND || terrain[i] === T.RAIL) depth[i] = 255;
    else {
      depth[i] = 0;
      queue[tail++] = i;
    }
  }
  while (head < tail) {
    const c = queue[head++],
      x = c % cols,
      y = (c / cols) | 0,
      d = depth[c] + 1;
    if (x > 0 && depth[c - 1] > d) {
      depth[c - 1] = d;
      queue[tail++] = c - 1;
    }
    if (x < cols - 1 && depth[c + 1] > d) {
      depth[c + 1] = d;
      queue[tail++] = c + 1;
    }
    if (y > 0 && depth[c - cols] > d) {
      depth[c - cols] = d;
      queue[tail++] = c - cols;
    }
    if (y < rows - 1 && depth[c + cols] > d) {
      depth[c + cols] = d;
      queue[tail++] = c + cols;
    }
  }

  return { cols, rows, cell: CELL, terrain, roadId, bridgeId, blockId, blocks, depth, landmark, bridgeCount: bIndex };
}

export function cellOf(grid, x, y) {
  const cx = Math.floor(x / CELL),
    cy = Math.floor(y / CELL);
  if (cx < 0 || cy < 0 || cx >= grid.cols || cy >= grid.rows) return -1;
  return cy * grid.cols + cx;
}
