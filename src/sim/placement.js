import { UNITS, HOT_ZONE } from './defs.js';
import { T, CELL, isWalkableTerrain } from '../map/grid.js';
import { closestOnPolyline } from '../core/geom.js';

const walkableAt = (grid, c) => c >= 0 && isWalkableTerrain(grid.terrain[c]);

// The landmark a roof cell belongs to, or one right next to it: a shelter there is that building.
function landmarkOf(grid, c) {
  if (grid.landmark[c] >= 0) return grid.landmark[c];
  const x = c % grid.cols,
    y = (c - x) / grid.cols;
  for (let dy = -3; dy <= 3; dy++)
    for (let dx = -3; dx <= 3; dx++) {
      const nx = x + dx,
        ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < grid.cols && ny < grid.rows && grid.landmark[ny * grid.cols + nx] >= 0)
        return grid.landmark[ny * grid.cols + nx];
    }
  return -1;
}

// An ordinary building is known by its door: odd numbers on one side of the street, even on the other,
// counting up from where the street starts, about one house per 9 units of frontage.
function houseName(map, grid, door, rx, ry) {
  const [dx, dy] = cellCenter(grid, door);
  const r = roadNear(grid, dx, dy);
  if (r < 0) return '';
  const road = map.roads[r];
  const hit = closestOnPolyline(dx, dy, road.pts);
  const p = road.pts;
  let along = 0;
  for (let i = 0; i < hit.i; i += 2) along += Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]);
  along += hit.t * Math.hypot(p[hit.i + 2] - p[hit.i], p[hit.i + 3] - p[hit.i + 1]);
  const side = (p[hit.i + 2] - p[hit.i]) * (ry - p[hit.i + 1]) - (p[hit.i + 3] - p[hit.i + 1]) * (rx - p[hit.i]) > 0 ? 1 : 0;
  const n = 2 * Math.floor(along / 9) + 1 + side;
  return `${n} ${road.name}`;
}

export function cellAt(grid, x, y) {
  const cx = Math.floor(x / CELL),
    cy = Math.floor(y / CELL);
  if (cx < 0 || cy < 0 || cx >= grid.cols || cy >= grid.rows) return -1;
  return cy * grid.cols + cx;
}
export const cellCenter = (grid, c) => [((c % grid.cols) + 0.5) * CELL, (Math.floor(c / grid.cols) + 0.5) * CELL];

// The road under (x, y), or the nearest one within a few cells.
function roadNear(grid, x, y) {
  const c = cellAt(grid, x, y);
  if (c < 0) return -1;
  let r = grid.roadId[c];
  for (let k = 1; k < 8 && r < 0; k++) {
    for (const [dx, dy] of [
      [k, 0],
      [-k, 0],
      [0, k],
      [0, -k],
      [k, k],
      [-k, -k],
      [k, -k],
      [-k, k],
    ]) {
      const cc = cellAt(grid, x + dx * CELL, y + dy * CELL);
      if (cc >= 0 && grid.roadId[cc] >= 0) {
        r = grid.roadId[cc];
        break;
      }
    }
  }
  return r;
}

export function streetNameAt(map, grid, x, y) {
  if (cellAt(grid, x, y) < 0) return '';
  const r = roadNear(grid, x, y);
  if (r < 0) {
    const park = (map.parks || []).find(p => p.name && Math.hypot(p.pts[0] - x, p.pts[1] - y) < 200);
    return park ? park.name : '';
  }
  return map.roads[r].name;
}

function nearestCell(grid, x, y, radius, pred) {
  const c0 = cellAt(grid, x, y);
  if (c0 >= 0 && pred(c0)) return c0;
  const R = Math.ceil(radius / CELL);
  let best = -1,
    bd = Infinity;
  const cx = Math.floor(x / CELL),
    cy = Math.floor(y / CELL);
  for (let dy = -R; dy <= R; dy++)
    for (let dx = -R; dx <= R; dx++) {
      const nx = cx + dx,
        ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= grid.cols || ny >= grid.rows) continue;
      const c = ny * grid.cols + nx;
      if (!pred(c)) continue;
      const d = ((nx + 0.5) * CELL - x) ** 2 + ((ny + 0.5) * CELL - y) ** 2;
      if (d < bd) {
        bd = d;
        best = c;
      }
    }
  return best;
}

export function roadAngleAt(map, grid, x, y) {
  const c = cellAt(grid, x, y);
  let r = c >= 0 ? grid.roadId[c] : -1;
  if (r < 0) return null;
  const road = map.roads[r];
  const hit = closestOnPolyline(x, y, road.pts);
  const p = road.pts;
  return { ang: Math.atan2(p[hit.i + 3] - p[hit.i + 1], p[hit.i + 2] - p[hit.i]), road: r, cx: hit.x, cy: hit.y };
}

// Works out where a unit would actually go for a tap at (x, y), or why it can't.
// ctx: { map, grid, outbreaks, placements, remaining }
export function snapPlacement(ctx, type, x, y) {
  const def = UNITS[type];
  const { map, grid } = ctx;
  if (!def) return { ok: false, reason: 'place.unknown' };
  let res = null;
  if (def.place === 'roof' || (def.place === 'any' && !walkableAt(grid, cellAt(grid, x, y)))) {
    const c = nearestCell(grid, x, y, 18, cc => grid.terrain[cc] === T.LAND && grid.depth[cc] === 1 && grid.blockId[cc] >= 0);
    if (c < 0) return { ok: false, reason: 'place.needRoof', x, y };
    const [rx, ry] = cellCenter(grid, c);
    let door = -1,
      dd = Infinity;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const nc = cellAt(grid, rx + dx * CELL, ry + dy * CELL);
      if (!walkableAt(grid, nc)) continue;
      const [nx, ny] = cellCenter(grid, nc);
      const d = (nx - x) ** 2 + (ny - y) ** 2;
      if (d < dd) {
        dd = d;
        door = nc;
      }
    }
    if (door < 0) return { ok: false, reason: 'place.needRoof', x, y };
    const [dx, dy] = cellCenter(grid, door);
    res = { x: rx, y: ry, ang: Math.atan2(dy - ry, dx - rx), cell: c, door, doorX: dx, doorY: dy, block: grid.blockId[c], roof: true };
    if (type === 'shelter') {
      const lm = landmarkOf(grid, c);
      res.cap = shelterCapacity(grid, res.block, lm >= 0);
      res.name = lm >= 0 && map.landmarks[lm].name ? map.landmarks[lm].name : houseName(map, grid, door, rx, ry);
    }
  } else if (def.place === 'street' || def.place === 'any') {
    const c = nearestCell(grid, x, y, 10, cc => walkableAt(grid, cc));
    if (c < 0) return { ok: false, reason: 'place.needStreet', x, y };
    const [sx, sy] = cellCenter(grid, c);
    const ra = roadAngleAt(map, grid, sx, sy);
    res = { x: sx, y: sy, ang: ra ? ra.ang : 0, cell: c, bridge: grid.bridgeId[c] };
    if (type === 'mines') {
      const ang = res.ang;
      res.mines = [];
      for (let k = -1; k <= 1; k++) {
        const mx = sx + Math.cos(ang) * def.spacing * k,
          my = sy + Math.sin(ang) * def.spacing * k;
        if (walkableAt(grid, cellAt(grid, mx, my))) res.mines.push([Math.round(mx * 10) / 10, Math.round(my * 10) / 10]);
      }
      if (res.mines.length < 2) return { ok: false, reason: 'place.needStreet', x, y };
    }
    if (type === 'evac') {
      // A helicopter needs room: a pad goes on a square, a park edge or a wide street, not a lane.
      let open = 0;
      const cx = c % grid.cols,
        cy = (c - cx) / grid.cols;
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++) if (walkableAt(grid, cellAt(grid, (cx + dx + 0.5) * CELL, (cy + dy + 0.5) * CELL))) open++;
      if (open < 17) return { ...res, street: streetNameAt(map, grid, sx, sy), ok: false, reason: 'place.tooNarrow' };
      res.cap = def.capacity;
    }
    if (type === 'charge' && res.bridge < 0) {
      // Snap a charge onto a bridge if one is within easy reach; that is nearly always what was meant.
      const bc = nearestCell(grid, x, y, 12, cc => grid.bridgeId[cc] >= 0);
      if (bc >= 0) {
        const [bx, by] = cellCenter(grid, bc);
        res.x = bx;
        res.y = by;
        res.cell = bc;
        res.bridge = grid.bridgeId[bc];
      }
    }
  } else if (def.place === 'span') {
    const c = nearestCell(grid, x, y, 10, cc => walkableAt(grid, cc) && grid.terrain[cc] !== T.PLAZA);
    if (c < 0) return { ok: false, reason: 'place.needStreet', x, y };
    const [sx, sy] = cellCenter(grid, c);
    const ra = roadAngleAt(map, grid, sx, sy);
    if (!ra) return { ok: false, reason: 'place.needStreet', x, y };
    const nx = -Math.sin(ra.ang),
      ny = Math.cos(ra.ang);
    const ox = ra.cx,
      oy = ra.cy;
    const ends = [];
    for (const s of [-1, 1]) {
      let d = 0;
      while (d < def.maxSpan && walkableAt(grid, cellAt(grid, ox + nx * s * (d + 1), oy + ny * s * (d + 1)))) d += 1;
      ends.push(d);
    }
    if (ends[0] + ends[1] + 2 > def.maxSpan) return { ok: false, reason: 'place.tooWide', x, y };
    const ax = ox - nx * (ends[0] + 1.5),
      ay = oy - ny * (ends[0] + 1.5);
    const bx = ox + nx * (ends[1] + 1.5),
      by = oy + ny * (ends[1] + 1.5);
    const cells = spanCells(grid, ax, ay, bx, by);
    if (cells.length < 2) return { ok: false, reason: 'place.needStreet', x, y };
    res = { x: ox, y: oy, ang: ra.ang, ax, ay, bx, by, cells };
  }
  res.street = streetNameAt(map, grid, res.x, res.y);

  for (const o of ctx.outbreaks || []) {
    if (Math.hypot(o.x - res.x, o.y - res.y) < HOT_ZONE) return { ...res, ok: false, reason: 'place.hotZone' };
  }
  const minGap = type === 'mines' || type === 'charge' ? 6 : 9;
  for (const p of ctx.placements || []) {
    if (p.type === 'corridor' || p.type === 'hold') continue;
    const gap = Math.hypot(p.x - res.x, p.y - res.y);
    if (gap < minGap) return { ...res, ok: false, reason: 'place.occupied' };
    if (def.place === 'span' && UNITS[p.type]?.place === 'span' && gap < 14) return { ...res, ok: false, reason: 'place.occupied' };
  }
  if (ctx.remaining != null && def.cost > ctx.remaining) return { ...res, ok: false, reason: 'place.cantAfford' };
  return { ...res, ok: true };
}

// A shelter holds what its building holds: a church hall takes more people than a corner shop.
export function shelterCapacity(grid, block, landmark = false) {
  const cells = grid.blocks[block]?.count ?? 60;
  const cap = Math.round(Math.min(160, Math.max(58, 46 + 6.5 * Math.sqrt(cells))) * (landmark ? 1.3 : 1));
  return cap;
}

export function spanCells(grid, ax, ay, bx, by) {
  const out = new Set();
  const L = Math.hypot(bx - ax, by - ay);
  const n = Math.ceil(L / 1.0);
  for (let i = 0; i <= n; i++) {
    const x = ax + ((bx - ax) * i) / n,
      y = ay + ((by - ay) * i) / n;
    for (const [ox, oy] of [
      [0, 0],
      [1.2, 0],
      [-1.2, 0],
      [0, 1.2],
      [0, -1.2],
    ]) {
      const c = cellAt(grid, x + ox, y + oy);
      if (c >= 0 && isWalkableTerrain(grid.terrain[c])) out.add(c);
    }
  }
  return [...out];
}

// Recreates the snapped geometry for a saved placement record. Plans only store type, owner and tap point.
export function resolvePlan(ctx, plan) {
  const out = [];
  const placed = [];
  for (const p of plan.placements || []) {
    if (p.type === 'corridor' || p.type === 'hold') {
      out.push(p);
      continue;
    }
    const s = snapPlacement({ ...ctx, placements: placed, remaining: null }, p.type, p.x, p.y);
    if (!s.ok) continue;
    const rec = { ...p, ...s, tapX: p.x, tapY: p.y };
    placed.push(rec);
    out.push(rec);
  }
  return out;
}
