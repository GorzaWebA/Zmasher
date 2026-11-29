// Multi-source shortest paths over the walk grid with Dial's bucket queue. Edge costs are small
// integers, so this beats a heap by a wide margin; it runs a few times a second per field.
export const INF = 0xffff;
const B = 512,
  MASK = B - 1;

export class FieldSolver {
  constructor(cols, rows) {
    this.cols = cols;
    this.rows = rows;
    const n = cols * rows;
    this.cap = n * 8;
    this.head = new Int32Array(B);
    this.next = new Int32Array(this.cap);
    this.cell = new Int32Array(this.cap);
    this.dist = new Uint16Array(this.cap);
  }

  // enter[c] is the cost to step into c orthogonally (INF = impassable). Diagonals cost 1.4x and may
  // not cut a corner past an impassable cell.
  solve(out, enter, sources, sourceDist, maxDist = INF - 1) {
    const { cols, rows, head, next, cell, dist, cap } = this;
    out.fill(INF);
    head.fill(-1);
    let used = 0,
      pending = 0,
      cur = INF;
    const push = (c, d) => {
      if (used >= cap) return;
      const b = d & MASK;
      cell[used] = c;
      dist[used] = d;
      next[used] = head[b];
      head[b] = used;
      used++;
      pending++;
    };
    for (let i = 0; i < sources.length; i++) {
      const c = sources[i],
        d = sourceDist ? sourceDist[i] : 0;
      if (c < 0 || enter[c] === INF) continue;
      if (d < out[c]) {
        out[c] = d;
        push(c, d);
        if (d < cur) cur = d;
      }
    }
    while (pending > 0 && cur < maxDist) {
      const b = cur & MASK;
      let e = head[b];
      head[b] = -1;
      // Entries for later distances may share this bucket after wraparound; requeue those.
      while (e !== -1) {
        const ne = next[e];
        pending--;
        const c = cell[e],
          d = dist[e];
        if (d !== cur) {
          next[e] = head[b];
          head[b] = e;
          pending++;
          e = ne;
          continue;
        }
        if (d === out[c]) {
          const x = c % cols,
            y = (c - x) / cols;
          const l = x > 0,
            r = x < cols - 1,
            u = y > 0,
            dn = y < rows - 1;
          let nc, w, nd;
          if (l) {
            nc = c - 1;
            w = enter[nc];
            if (w !== INF && (nd = d + w) < out[nc]) {
              out[nc] = nd;
              push(nc, nd);
            }
          }
          if (r) {
            nc = c + 1;
            w = enter[nc];
            if (w !== INF && (nd = d + w) < out[nc]) {
              out[nc] = nd;
              push(nc, nd);
            }
          }
          if (u) {
            nc = c - cols;
            w = enter[nc];
            if (w !== INF && (nd = d + w) < out[nc]) {
              out[nc] = nd;
              push(nc, nd);
            }
          }
          if (dn) {
            nc = c + cols;
            w = enter[nc];
            if (w !== INF && (nd = d + w) < out[nc]) {
              out[nc] = nd;
              push(nc, nd);
            }
          }
          if (u && l && enter[c - 1] !== INF && enter[c - cols] !== INF) {
            nc = c - cols - 1;
            w = enter[nc];
            if (w !== INF && (nd = d + (((w * 14 + 5) / 10) | 0)) < out[nc]) {
              out[nc] = nd;
              push(nc, nd);
            }
          }
          if (u && r && enter[c + 1] !== INF && enter[c - cols] !== INF) {
            nc = c - cols + 1;
            w = enter[nc];
            if (w !== INF && (nd = d + (((w * 14 + 5) / 10) | 0)) < out[nc]) {
              out[nc] = nd;
              push(nc, nd);
            }
          }
          if (dn && l && enter[c - 1] !== INF && enter[c + cols] !== INF) {
            nc = c + cols - 1;
            w = enter[nc];
            if (w !== INF && (nd = d + (((w * 14 + 5) / 10) | 0)) < out[nc]) {
              out[nc] = nd;
              push(nc, nd);
            }
          }
          if (dn && r && enter[c + 1] !== INF && enter[c + cols] !== INF) {
            nc = c + cols + 1;
            w = enter[nc];
            if (w !== INF && (nd = d + (((w * 14 + 5) / 10) | 0)) < out[nc]) {
              out[nc] = nd;
              push(nc, nd);
            }
          }
        }
        e = ne;
      }
      cur++;
      if (cur >= INF) break;
    }
    return out;
  }
}

// Picks the neighbouring cell that most decreases (sign=-1) or increases (sign=1) the field.
// Returns the cell index or -1.
export function stepCell(field, cols, rows, c, sign, walk) {
  const x = c % cols,
    y = (c - x) / cols;
  let best = -1,
    bv = field[c];
  if (bv === INF) bv = sign < 0 ? INF : 0;
  for (let dy = -1; dy <= 1; dy++) {
    const ny = y + dy;
    if (ny < 0 || ny >= rows) continue;
    for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = x + dx;
      if (nx < 0 || nx >= cols) continue;
      const nc = ny * cols + nx;
      if (walk && !walk[nc]) continue;
      if (dx && dy && walk && (!walk[y * cols + nx] || !walk[ny * cols + x])) continue;
      const v = field[nc];
      if (v === INF) continue;
      if (sign < 0 ? v < bv : v > bv) {
        bv = v;
        best = nc;
      }
    }
  }
  return best;
}
