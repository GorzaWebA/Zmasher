import { PAL, rgba, TINT, FONTS } from './palette.js';
import { contours } from '../core/contour.js';
import { Rng } from '../core/rng.js';
import { T, CELL } from '../map/grid.js';

const CASING = { arterial: 3.6, ring: 3.4, main: 2.8, street: 2.2, quay: 2.4, pier: 2.4 };

function strokePolyline(ctx, pts) {
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
}
function polyPath(ctx, pts) {
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath();
}

const artCache = new WeakMap();

// Draws the survey plan in world units. The caller sets the transform. Contours and scatter are
// computed once per grid and reused, because the detail layer redraws the plan on every zoom.
export function drawMap(ctx, map, grid, opts = {}) {
  const { w: W, h: H } = map;
  const rng = new Rng('paint:' + map.seed);
  const destroyed = opts.destroyedBridges || new Set();
  let art = artCache.get(grid);
  if (!art) {
    art = {};
    artCache.set(grid, art);
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, W, H);
  ctx.clip();
  ctx.fillStyle = PAL.paper2;
  ctx.fillRect(0, 0, W, H);

  // Built-up hatching at 45 degrees, 3 units apart.
  ctx.beginPath();
  for (let k = -H; k < W; k += 3) {
    ctx.moveTo(k, 0);
    ctx.lineTo(k + H, H);
  }
  ctx.strokeStyle = rgba(PAL.graphite, TINT.half);
  ctx.lineWidth = 0.55;
  ctx.stroke();

  const { cols, rows, terrain, depth, blockId, blocks } = grid;

  // Perimeter blocks get open courtyards; suburban blocks get gardens with detached houses.
  const coreX = map.core?.x ?? W / 2,
    coreY = map.core?.y ?? H / 2;
  const sub = Math.min(W, H) * 0.42;
  const yard = new Uint8Array(cols * rows),
    garden = new Uint8Array(cols * rows);
  const suburban = new Uint8Array(blocks.length);
  blocks.forEach(b => {
    suburban[b.id] = Math.hypot(b.cx - coreX, b.cy - coreY) > sub && b.count > 60 ? 1 : 0;
  });
  for (let i = 0; i < yard.length; i++) {
    if (terrain[i] !== T.LAND || grid.landmark[i] >= 0) continue;
    const b = blockId[i];
    if (b >= 0 && suburban[b]) {
      if (depth[i] >= 1) garden[i] = 1;
    } else if (depth[i] >= 4) yard[i] = 1;
  }
  art.garden ||= contours(garden, cols, rows, CELL, { smooth: 2, eps: 0.4 });
  art.yard ||= contours(yard, cols, rows, CELL, { smooth: 0, eps: 1.2 });
  ctx.beginPath();
  for (const loop of art.garden) polyPath(ctx, loop);
  ctx.fillStyle = PAL.paper;
  ctx.fill('evenodd');
  ctx.beginPath();
  for (const loop of art.yard) polyPath(ctx, loop);
  ctx.fillStyle = PAL.paper;
  ctx.fill('evenodd');
  ctx.strokeStyle = rgba(PAL.ink, TINT.half);
  ctx.lineWidth = 0.6;
  ctx.stroke();

  // Party walls: short lines from the street edge into urban blocks, so terraces read as rows of houses.
  ctx.beginPath();
  for (let y = 1; y < rows - 1; y++)
    for (let x = 1; x < cols - 1; x++) {
      const i = y * cols + x;
      if (terrain[i] !== T.LAND || depth[i] !== 1 || grid.landmark[i] >= 0) continue;
      const b = blockId[i];
      if (b < 0 || suburban[b] || (x * 7 + y * 13) % 3 !== 0 || !rng.chance(0.8)) continue;
      let gx = depth[i + 1] - depth[i - 1],
        gy = depth[i + cols] - depth[i - cols];
      const gl = Math.hypot(gx, gy);
      if (gl < 0.5) continue;
      gx /= gl;
      gy /= gl;
      const px = (x + 0.5) * CELL,
        py = (y + 0.5) * CELL,
        len = rng.range(5, 9);
      ctx.moveTo(px - gx * 3, py - gy * 3);
      ctx.lineTo(px + gx * len, py + gy * len);
    }
  ctx.strokeStyle = rgba(PAL.ink, TINT.half);
  ctx.lineWidth = 0.5;
  ctx.stroke();

  // Houses in gardens: small hatched squares set back from the street, aligned to the nearest road.
  ctx.beginPath();
  const houses = [];
  for (let y = 1; y < rows - 1; y += 2)
    for (let x = 1; x < cols - 1; x += 2) {
      const i = y * cols + x;
      if (!garden[i] || depth[i] < 2 || depth[i] > 3 || !rng.chance(0.55)) continue;
      const r = grid.roadId[nearestRoadCell(grid, x, y)] ?? -1;
      const ang = r >= 0 ? roadAngleNear(map.roads[r], (x + 0.5) * CELL, (y + 0.5) * CELL) : 0;
      const s = rng.range(2.6, 3.8);
      houses.push([(x + 0.5) * CELL, (y + 0.5) * CELL, ang, s]);
    }
  for (const [x, y, a, s] of houses) {
    const c = Math.cos(a),
      sn = Math.sin(a);
    const pts = [
      [-s, -s * 0.8],
      [s, -s * 0.8],
      [s, s * 0.8],
      [-s, s * 0.8],
    ];
    ctx.moveTo(x + pts[0][0] * c - pts[0][1] * sn, y + pts[0][0] * sn + pts[0][1] * c);
    for (let k = 1; k < 4; k++) ctx.lineTo(x + pts[k][0] * c - pts[k][1] * sn, y + pts[k][0] * sn + pts[k][1] * c);
    ctx.closePath();
  }
  ctx.fillStyle = PAL.paper2;
  ctx.fill();
  ctx.strokeStyle = PAL.ink;
  ctx.lineWidth = 0.55;
  ctx.stroke();

  // Parks.
  for (const p of map.parks) {
    if (p.plaza) continue;
    ctx.beginPath();
    polyPath(ctx, p.pts);
    ctx.fillStyle = PAL.paper;
    ctx.fill();
  }
  ctx.beginPath();
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      const i = y * cols + x;
      if (terrain[i] !== T.PARK || !rng.chance(0.3)) continue;
      const r = rng.range(1.3, 2.4),
        cx = (x + rng.range(0.1, 0.9)) * CELL,
        cy = (y + rng.range(0.1, 0.9)) * CELL;
      ctx.moveTo(cx + r, cy);
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
    }
  ctx.strokeStyle = rgba(PAL.graphite, TINT.strong);
  ctx.lineWidth = 0.5;
  ctx.stroke();

  // Water with an inked bank and three engraved shoreline lines inside it.
  const shore = rgba(PAL.ink, TINT.light);
  for (const s of map.sea || []) {
    ctx.beginPath();
    polyPath(ctx, s.pts);
    ctx.fillStyle = PAL.water;
    ctx.fill();
    ctx.save();
    ctx.beginPath();
    polyPath(ctx, s.pts);
    ctx.clip();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (const off of [9, 6, 3.4]) {
      ctx.beginPath();
      strokePolyline(ctx, s.coast);
      ctx.strokeStyle = shore;
      ctx.lineWidth = off * 2 + 0.55;
      ctx.stroke();
      ctx.strokeStyle = PAL.water;
      ctx.lineWidth = off * 2 - 0.55;
      ctx.stroke();
    }
    ctx.restore();
    ctx.beginPath();
    strokePolyline(ctx, s.coast);
    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = 1.1;
    ctx.stroke();
  }
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // Rivers are clipped to land so a river mouth opens into the sea instead of drawing banks across it.
  ctx.save();
  if ((map.sea || []).length) {
    ctx.beginPath();
    ctx.rect(-500, -500, W + 1000, H + 1000);
    for (const s of map.sea) polyPath(ctx, s.pts);
    ctx.clip('evenodd');
  }
  for (const r of map.rivers || []) {
    ctx.beginPath();
    strokePolyline(ctx, r.pts);
    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = r.w + 1.2;
    ctx.stroke();
  }
  for (const r of map.rivers || []) {
    ctx.beginPath();
    strokePolyline(ctx, r.pts);
    ctx.strokeStyle = PAL.water;
    ctx.lineWidth = r.w;
    ctx.stroke();
    for (const off of [3.2, 6.2, 9.6]) {
      if (r.w - off * 2 < 3) break;
      ctx.strokeStyle = shore;
      ctx.lineWidth = r.w - off * 2 + 0.55;
      ctx.stroke();
      ctx.strokeStyle = PAL.water;
      ctx.lineWidth = r.w - off * 2 - 0.55;
      ctx.stroke();
    }
  }
  ctx.restore();

  // Railway: classic alternating band.
  for (const rl of map.rails || []) {
    ctx.beginPath();
    strokePolyline(ctx, rl.pts);
    ctx.lineCap = 'butt';
    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = 3.6;
    ctx.stroke();
    ctx.strokeStyle = PAL.paper;
    ctx.lineWidth = 1.7;
    ctx.setLineDash([5, 5]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Roads: all casings, then all fills, so junctions merge like a printed plan.
  const roads = map.roads;
  const plazas = map.parks.filter(p => p.plaza);
  ctx.lineJoin = 'round';
  for (const pass of [0, 1]) {
    ctx.strokeStyle = pass ? PAL.paper : PAL.ink;
    for (const r of roads) {
      if (r.kind === 'bridge' || r.kind === 'pier') continue;
      ctx.lineCap = 'round';
      ctx.beginPath();
      strokePolyline(ctx, r.pts);
      ctx.lineWidth = pass ? r.w : r.w + (CASING[r.kind] ?? 2.2);
      ctx.stroke();
    }
    for (const p of plazas) {
      ctx.beginPath();
      polyPath(ctx, p.pts);
      ctx.fillStyle = pass ? PAL.paper : PAL.ink;
      if (!pass) {
        ctx.lineWidth = 2.6;
        ctx.stroke();
      }
      ctx.fill();
    }
  }
  for (const r of roads) if (r.kind === 'pier') drawDeck(ctx, r, false);
  for (const r of roads) if (r.kind === 'bridge') drawDeck(ctx, r, destroyed.has(r.bridgeIndex));

  // Landmarks in solid ink.
  for (const lm of map.landmarks || []) {
    ctx.beginPath();
    polyPath(ctx, lm.pts);
    if (lm.kind === 'gasometer') {
      ctx.fillStyle = PAL.paper;
      ctx.fill();
      ctx.strokeStyle = PAL.ink;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(lm.x, lm.y, 4, 0, Math.PI * 2);
      ctx.lineWidth = 0.7;
      ctx.stroke();
    } else {
      ctx.fillStyle = PAL.ink;
      ctx.fill();
    }
  }

  if (opts.labels !== false) drawLabels(ctx, map);
  ctx.restore();
}

export function drawDeck(ctx, r, broken) {
  const [ax, ay, bx, by] = [r.pts[0], r.pts[1], r.pts[r.pts.length - 2], r.pts[r.pts.length - 1]];
  const L = Math.hypot(bx - ax, by - ay) || 1,
    ux = (bx - ax) / L,
    uy = (by - ay) / L,
    nx = -uy,
    ny = ux;
  const hw = r.w / 2;
  ctx.lineCap = 'butt';
  if (broken) {
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(ax + ux * L * 0.22, ay + uy * L * 0.22);
    ctx.moveTo(bx, by);
    ctx.lineTo(bx - ux * L * 0.22, by - uy * L * 0.22);
    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = r.w + 3;
    ctx.stroke();
    ctx.strokeStyle = PAL.paper2;
    ctx.lineWidth = r.w;
    ctx.stroke();
    ctx.beginPath();
    for (let k = 0; k < 7; k++) {
      const t = 0.3 + k * 0.065,
        s = (k % 2 ? 1 : -1) * hw * 0.8;
      ctx.moveTo(ax + ux * L * t + nx * s, ay + uy * L * t + ny * s);
      ctx.lineTo(ax + ux * L * (t + 0.04) - nx * s * 0.5, ay + uy * L * (t + 0.04) - ny * s * 0.5);
    }
    ctx.strokeStyle = rgba(PAL.ink, TINT.half);
    ctx.lineWidth = 0.8;
    ctx.stroke();
    return;
  }
  ctx.beginPath();
  ctx.moveTo(ax - ux * 2, ay - uy * 2);
  ctx.lineTo(bx + ux * 2, by + uy * 2);
  ctx.strokeStyle = PAL.ink;
  ctx.lineWidth = r.w + 3.4;
  ctx.stroke();
  ctx.strokeStyle = PAL.paper;
  ctx.lineWidth = r.w;
  ctx.stroke();
  if (r.kind === 'bridge') {
    ctx.beginPath();
    for (const [px, py, dir] of [
      [ax, ay, -1],
      [bx, by, 1],
    ]) {
      for (const s of [-1, 1]) {
        const ex = px + nx * s * (hw + 1.7),
          ey = py + ny * s * (hw + 1.7);
        ctx.moveTo(ex, ey);
        ctx.lineTo(ex + ux * dir * 4 + nx * s * 4, ey + uy * dir * 4 + ny * s * 4);
      }
    }
    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
}

function drawLabels(ctx, map) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const placed = [];
  const tryLabel = (text, pts, size, color, spacing) => {
    const n = pts.length / 2;
    if (n < 2) return;
    let total = 0;
    const segL = [];
    for (let i = 0; i < n - 1; i++) {
      const l = Math.hypot(pts[i * 2 + 2] - pts[i * 2], pts[i * 2 + 3] - pts[i * 2 + 1]);
      segL.push(l);
      total += l;
    }
    ctx.font = `700 ${size}px ${FONTS.ui}`;
    const label = text.toUpperCase().split('').join(spacing);
    const tw = ctx.measureText(label).width;
    if (tw > total * 0.8) return;
    // Find the straightest window of length tw near the middle.
    let best = null;
    for (let i = 0; i < n - 1; i++) {
      let acc = 0,
        j = i;
      while (j < n - 1 && acc < tw) acc += segL[j++];
      if (acc < tw) break;
      const ax = pts[i * 2],
        ay = pts[i * 2 + 1],
        bx = pts[j * 2],
        by = pts[j * 2 + 1];
      const chord = Math.hypot(bx - ax, by - ay);
      const straight = chord / acc;
      if (straight < 0.97) continue;
      const mx = (ax + bx) / 2,
        my = (ay + by) / 2;
      if (mx < 20 || my < 20 || mx > map.w - 20 || my > map.h - 20) continue;
      const centrality = Math.abs(i + (j - i) / 2 - n / 2) / n;
      if (!best || centrality < best.c) best = { c: centrality, mx, my, ang: Math.atan2(by - ay, bx - ax), tw };
    }
    if (!best) return;
    if (placed.some(p => Math.hypot(p.x - best.mx, p.y - best.my) < (p.w + best.tw) * 0.55)) return;
    placed.push({ x: best.mx, y: best.my, w: best.tw });
    let ang = best.ang;
    if (ang > Math.PI / 2) ang -= Math.PI;
    else if (ang < -Math.PI / 2) ang += Math.PI;
    ctx.save();
    ctx.translate(best.mx, best.my);
    ctx.rotate(ang);
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = PAL.paper;
    ctx.lineJoin = 'round';
    ctx.strokeText(label, 0, 0.4);
    ctx.fillStyle = color;
    ctx.fillText(label, 0, 0.4);
    ctx.restore();
  };
  for (const r of map.rivers || []) tryLabel(r.name, r.pts, Math.min(9, r.w * 0.34), rgba(PAL.ink, TINT.half), ' ');
  const order = { arterial: 0, ring: 1, quay: 2, main: 3 };
  const named = map.roads.filter(r => r.kind in order && r.name).sort((a, b) => order[a.kind] - order[b.kind]);
  for (const r of named) tryLabel(r.name, r.pts, r.kind === 'main' ? 4.6 : 5.4, PAL.graphite, '');
}

function nearestRoadCell(grid, x, y) {
  const { cols, rows, roadId } = grid;
  for (let r = 1; r < 6; r++) {
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        const nx = x + dx,
          ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
        const c = ny * cols + nx;
        if (roadId[c] >= 0) return c;
      }
  }
  return 0;
}

function roadAngleNear(road, x, y) {
  const p = road.pts;
  let best = 1e9,
    ang = 0;
  for (let i = 0; i + 3 < p.length; i += 2) {
    const mx = (p[i] + p[i + 2]) / 2,
      my = (p[i + 1] + p[i + 3]) / 2;
    const d = (mx - x) ** 2 + (my - y) ** 2;
    if (d < best) {
      best = d;
      ang = Math.atan2(p[i + 3] - p[i + 1], p[i + 2] - p[i]);
    }
  }
  return ang;
}
