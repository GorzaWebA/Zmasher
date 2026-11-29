import { chaikin, simplify } from './geom.js';

// Marching squares over cell centres. Returns closed loops in world units, smoothed so that
// raster-derived shapes (parks, courtyards) don't show their staircase.
export function contours(mask, cols, rows, cell, { smooth = 2, eps = 0.5 } = {}) {
  const at = (x, y) => (x < 0 || y < 0 || x >= cols || y >= rows ? 0 : mask[y * cols + x] ? 1 : 0);
  const W = cols + 2;
  const hEdge = (x, y) => ((y + 1) * W + (x + 1)) * 2;
  const vEdge = (x, y) => ((y + 1) * W + (x + 1)) * 2 + 1;
  const pos = new Map();
  const adj = new Map();
  const link = (e1, p1, e2, p2) => {
    pos.set(e1, p1);
    pos.set(e2, p2);
    if (!adj.has(e1)) adj.set(e1, []);
    if (!adj.has(e2)) adj.set(e2, []);
    adj.get(e1).push(e2);
    adj.get(e2).push(e1);
  };
  for (let y = -1; y < rows; y++) {
    for (let x = -1; x < cols; x++) {
      const a = at(x, y),
        b = at(x + 1, y),
        c = at(x + 1, y + 1),
        d = at(x, y + 1);
      const idx = a * 8 + b * 4 + c * 2 + d;
      if (idx === 0 || idx === 15) continue;
      const cx = (x + 0.5) * cell,
        cy = (y + 0.5) * cell,
        h = cell / 2;
      const top = [hEdge(x, y), [cx + h, cy]];
      const bottom = [hEdge(x, y + 1), [cx + h, cy + cell]];
      const left = [vEdge(x, y), [cx, cy + h]];
      const right = [vEdge(x + 1, y), [cx + cell, cy + h]];
      const L = (p, q) => link(p[0], p[1], q[0], q[1]);
      switch (idx) {
        case 1:
        case 14:
          L(left, bottom);
          break;
        case 2:
        case 13:
          L(bottom, right);
          break;
        case 3:
        case 12:
          L(left, right);
          break;
        case 4:
        case 11:
          L(top, right);
          break;
        case 5:
          L(left, top);
          L(bottom, right);
          break;
        case 6:
        case 9:
          L(top, bottom);
          break;
        case 7:
        case 8:
          L(left, top);
          break;
        case 10:
          L(top, right);
          L(left, bottom);
          break;
      }
    }
  }
  const seen = new Set();
  const loops = [];
  for (const start of adj.keys()) {
    if (seen.has(start)) continue;
    const loop = [];
    let prev = -1,
      cur = start;
    while (cur !== undefined && !seen.has(cur)) {
      seen.add(cur);
      const p = pos.get(cur);
      loop.push(p[0], p[1]);
      const nbrs = adj.get(cur);
      const next = nbrs[0] !== prev ? nbrs[0] : nbrs[1];
      prev = cur;
      cur = next;
    }
    if (loop.length >= 6) {
      let pts = smooth ? chaikin(loop, smooth, true) : loop;
      if (eps) pts = simplify(pts, eps);
      loops.push(pts);
    }
  }
  return loops;
}
