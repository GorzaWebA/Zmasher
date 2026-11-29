import { Rng, makeNoise, hashString } from '../core/rng.js';
import { TAU, clamp, lerp, chaikin, simplify, closestOnPolyline, angleDiff, polylineLength } from '../core/geom.js';
import { contours } from '../core/contour.js';
import { StreetNamer, cityName, riverFor, nameLandmarks, RIVER_NAMES } from './names.js';
import { buildGrid, CELL, T, isWalkableTerrain } from './grid.js';

// Streets are streamlines of a tensor field (Chen et al. 2008, "Interactive procedural street modeling"):
// a radial field at the core, rotated grid fields, and fields aligned with rivers and coasts.

export const STYLES = {
  river: {
    river: 1,
    tributary: 0.25,
    sea: 0,
    rail: 0.55,
    ring: 1,
    outerRing: 0,
    arterials: [5, 7],
    radial: 1.1,
    grids: [3, 5],
    noise: 0.07,
    oldNoise: 0.42,
    bridges: [2, 4],
    piers: [3, 5],
  },
  port: {
    river: 1,
    tributary: 0,
    sea: 1,
    rail: 0.6,
    ring: 1,
    outerRing: 0,
    arterials: [5, 7],
    radial: 1.1,
    grids: [3, 4],
    noise: 0.08,
    oldNoise: 0.45,
    bridges: [2, 3],
    piers: [3, 5],
  },
  junction: {
    river: 0,
    canal: 1,
    tributary: 0,
    sea: 0,
    rail: 1,
    rail2: 1,
    ring: 0,
    outerRing: 0,
    arterials: [4, 5],
    radial: 0.3,
    grids: [1, 2],
    noise: 0.03,
    oldNoise: 0.12,
    bridges: [3, 4],
    piers: [0, 0],
  },
  hill: {
    river: 1,
    tributary: 1,
    sea: 0,
    rail: 0.35,
    ring: 0,
    outerRing: 0,
    arterials: [4, 6],
    radial: 0.8,
    grids: [2, 3],
    noise: 0.22,
    oldNoise: 0.55,
    bridges: [2, 3],
    piers: [0, 0],
  },
  capital: {
    river: 1,
    tributary: 0.4,
    sea: 0,
    rail: 1,
    ring: 1,
    outerRing: 1,
    arterials: [6, 8],
    radial: 1.1,
    grids: [4, 6],
    noise: 0.06,
    oldNoise: 0.42,
    bridges: [4, 6],
    piers: [0, 0],
  },
};

class PointHash {
  constructor(w, h, size) {
    this.size = size;
    this.ox = 200;
    this.oy = 200;
    this.cols = Math.ceil((w + 400) / size);
    this.rows = Math.ceil((h + 400) / size);
    this.cells = new Array(this.cols * this.rows);
  }
  key(x, y) {
    const cx = Math.floor((x + this.ox) / this.size),
      cy = Math.floor((y + this.oy) / this.size);
    if (cx < 0 || cy < 0 || cx >= this.cols || cy >= this.rows) return -1;
    return cy * this.cols + cx;
  }
  add(x, y, id, idx = 0) {
    const k = this.key(x, y);
    if (k < 0) return;
    (this.cells[k] || (this.cells[k] = [])).push(x, y, id, idx);
  }
  nearest(x, y, r, accept) {
    const s = this.size,
      x0 = Math.floor((x - r + this.ox) / s),
      x1 = Math.floor((x + r + this.ox) / s);
    const y0 = Math.floor((y - r + this.oy) / s),
      y1 = Math.floor((y + r + this.oy) / s);
    let best = null,
      bd = r * r;
    for (let cy = Math.max(0, y0); cy <= Math.min(this.rows - 1, y1); cy++) {
      for (let cx = Math.max(0, x0); cx <= Math.min(this.cols - 1, x1); cx++) {
        const arr = this.cells[cy * this.cols + cx];
        if (!arr) continue;
        for (let i = 0; i < arr.length; i += 4) {
          const dx = arr[i] - x,
            dy = arr[i + 1] - y,
            d = dx * dx + dy * dy;
          if (d < bd && (!accept || accept(arr[i + 2], arr[i + 3], arr[i], arr[i + 1]))) {
            bd = d;
            best = { x: arr[i], y: arr[i + 1], id: arr[i + 2], idx: arr[i + 3], d: Math.sqrt(d) };
          }
        }
      }
    }
    return best;
  }
}

class Field {
  constructor(W, H, basis, noise, noiseAmp) {
    this.W = W;
    this.H = H;
    this.step = 8;
    this.cols = Math.ceil(W / this.step) + 6;
    this.rows = Math.ceil(H / this.step) + 6;
    this.off = 3 * this.step;
    this.cx = new Float32Array(this.cols * this.rows);
    this.cy = new Float32Array(this.cols * this.rows);
    for (let j = 0; j < this.rows; j++)
      for (let i = 0; i < this.cols; i++) {
        const x = i * this.step - this.off,
          y = j * this.step - this.off;
        let sx = 0,
          sy = 0;
        for (const b of basis) {
          const dx = x - b.x,
            dy = y - b.y;
          const w = b.weight * Math.exp((-b.decay * (dx * dx + dy * dy)) / (b.size * b.size));
          if (w < 1e-4) continue;
          const th = b.type === 'radial' ? Math.atan2(dy, dx) : b.theta;
          sx += w * Math.cos(2 * th);
          sy += w * Math.sin(2 * th);
        }
        const rot = noise(x, y) * noiseAmp(x, y);
        const th = Math.atan2(sy, sx) / 2 + rot;
        this.cx[j * this.cols + i] = Math.cos(2 * th);
        this.cy[j * this.cols + i] = Math.sin(2 * th);
      }
  }
  angle(x, y) {
    const fx = clamp((x + this.off) / this.step, 0, this.cols - 1.001),
      fy = clamp((y + this.off) / this.step, 0, this.rows - 1.001);
    const i = Math.floor(fx),
      j = Math.floor(fy),
      tx = fx - i,
      ty = fy - j;
    const k = j * this.cols + i,
      c = this.cols;
    const a = this.cx[k] * (1 - tx) + this.cx[k + 1] * tx,
      b = this.cx[k + c] * (1 - tx) + this.cx[k + c + 1] * tx;
    const d = this.cy[k] * (1 - tx) + this.cy[k + 1] * tx,
      e = this.cy[k + c] * (1 - tx) + this.cy[k + c + 1] * tx;
    return Math.atan2(d * (1 - ty) + e * ty, a * (1 - ty) + b * ty) / 2;
  }
}

function distanceField(cols, rows, isSource) {
  const INF = 1e6,
    d = new Float32Array(cols * rows);
  for (let i = 0; i < d.length; i++) d[i] = isSource(i) ? 0 : INF;
  const a = 1,
    b = Math.SQRT2;
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      const i = y * cols + x;
      let v = d[i];
      if (x > 0) v = Math.min(v, d[i - 1] + a);
      if (y > 0) {
        v = Math.min(v, d[i - cols] + a);
        if (x > 0) v = Math.min(v, d[i - cols - 1] + b);
        if (x < cols - 1) v = Math.min(v, d[i - cols + 1] + b);
      }
      d[i] = v;
    }
  for (let y = rows - 1; y >= 0; y--)
    for (let x = cols - 1; x >= 0; x--) {
      const i = y * cols + x;
      let v = d[i];
      if (x < cols - 1) v = Math.min(v, d[i + 1] + a);
      if (y < rows - 1) {
        v = Math.min(v, d[i + cols] + a);
        if (x < cols - 1) v = Math.min(v, d[i + cols + 1] + b);
        if (x > 0) v = Math.min(v, d[i + cols - 1] + b);
      }
      d[i] = v;
    }
  return d;
}

function wavyLine(rng, ax, ay, bx, by, amp, waves, n = 18) {
  const nx = -(by - ay),
    ny = bx - ax,
    L = Math.hypot(nx, ny);
  const ux = nx / L,
    uy = ny / L;
  const phases = Array.from({ length: waves }, () => rng.range(0, TAU));
  const amps = Array.from({ length: waves }, (_, k) => (amp * rng.range(0.4, 1)) / (k + 1));
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    let off = 0;
    for (let k = 0; k < waves; k++) off += amps[k] * Math.sin(phases[k] + t * Math.PI * (k + 1) * rng.range(0.9, 1.1));
    const taper = Math.min(1, Math.min(t, 1 - t) * 6 + 0.25);
    pts.push(lerp(ax, bx, t) + ux * off * taper, lerp(ay, by, t) + uy * off * taper);
  }
  return chaikin(pts, 3);
}

function edgePoint(rng, W, H, side, lo = 0.2, hi = 0.8) {
  const t = rng.range(lo, hi);
  if (side === 0) return [-60, H * t];
  if (side === 1) return [W + 60, H * t];
  if (side === 2) return [W * t, -60];
  return [W * t, H + 60];
}

export function generateCity(opts = {}) {
  const seed = String(opts.seed ?? 'Tarnholm');
  const rng = new Rng('gen:' + seed);
  const style = STYLES[opts.style] ? opts.style : rng.pick(['river', 'river', 'port', 'hill', 'junction']);
  const S = { ...STYLES[style], ...(opts.overrides || {}) };
  const W = opts.w ?? 1200,
    H = opts.h ?? 840;
  const name = opts.name ?? cityName(seed);
  const riverName = opts.river || riverFor(name, seed);
  const namer = new StreetNamer(seed, riverName);
  const minWH = Math.min(W, H);
  const cols = Math.ceil(W / CELL),
    rows = Math.ceil(H / CELL);

  const rivers = [],
    sea = [],
    rails = [];

  // Water first: everything else bends around it.
  if (S.sea) {
    const side = rng.int(0, 3);
    const depth = (side < 2 ? W : H) * rng.range(0.16, 0.22);
    let coast;
    if (side === 3) coast = wavyLine(rng, -80, H - depth, W + 80, H - depth, depth * 0.35, 3, 24);
    else if (side === 2) coast = wavyLine(rng, -80, depth, W + 80, depth, depth * 0.35, 3, 24);
    else if (side === 0) coast = wavyLine(rng, depth, -80, depth, H + 80, depth * 0.35, 3, 24);
    else coast = wavyLine(rng, W - depth, -80, W - depth, H + 80, depth * 0.35, 3, 24);
    const far =
      side === 3
        ? [W + 200, H + 200, -200, H + 200]
        : side === 2
          ? [W + 200, -200, -200, -200]
          : side === 0
            ? [-200, H + 200, -200, -200]
            : [W + 200, H + 200, W + 200, -200];
    const poly = side === 0 ? [...coast, -200, H + 200, -200, -200] : [...coast, ...far];
    sea.push({ pts: poly.map(v => Math.round(v * 10) / 10), coast, side });
  }
  if (S.river || S.canal) {
    const canal = !S.river;
    const horizontal = rng.chance(0.5);
    let a, b;
    if (sea.length) {
      const s = sea[0].side;
      const from = s === 3 ? 2 : s === 2 ? 3 : s === 0 ? 1 : 0;
      a = edgePoint(rng, W, H, from, 0.3, 0.7);
      const coast = sea[0].coast;
      const ci = Math.round(coast.length / 4) * 2 + rng.int(-3, 3) * 2;
      b = [coast[ci], coast[ci + 1]];
    } else if (horizontal) {
      a = edgePoint(rng, W, H, 0, 0.3, 0.7);
      b = edgePoint(rng, W, H, 1, 0.3, 0.7);
    } else {
      a = edgePoint(rng, W, H, 2, 0.3, 0.7);
      b = edgePoint(rng, W, H, 3, 0.3, 0.7);
    }
    const width = canal ? rng.range(16, 20) : rng.range(28, 42) * (minWH / 840) ** 0.3;
    const amp = canal ? minWH * 0.06 : minWH * (S.meander ? 0.3 : 0.2);
    const pts = canal
      ? wavyLine(rng, a[0], a[1], b[0], b[1], amp, 2, 10)
      : wavyLine(rng, a[0], a[1], b[0], b[1], amp, S.meander ? 2 : 3, 22);
    if (sea.length) {
      const s = sea[0].side;
      const [ox, oy] = s === 3 ? [0, 1] : s === 2 ? [0, -1] : s === 0 ? [-1, 0] : [1, 0];
      pts.push(b[0] + ox * 40, b[1] + oy * 40, b[0] + ox * 160, b[1] + oy * 160);
    }
    rivers.push({
      pts: simplify(pts, 0.6).map(v => Math.round(v * 10) / 10),
      w: Math.round(width),
      name: canal ? riverName + ' Canal' : 'River ' + riverName,
      canal,
    });
    if (rng.chance(S.tributary)) {
      const main = rivers[0].pts;
      const mi = Math.floor(main.length / 4 + (rng.range(-0.15, 0.15) * main.length) / 2) * 2;
      const jx = main[mi],
        jy = main[mi + 1];
      const side = horizontal ? (rng.chance(0.5) ? 2 : 3) : rng.chance(0.5) ? 0 : 1;
      const e = edgePoint(rng, W, H, side, 0.1, 0.9);
      const tp = wavyLine(rng, e[0], e[1], jx, jy, minWH * 0.08, 2, 12);
      rivers.push({
        pts: simplify(tp, 0.6).map(v => Math.round(v * 10) / 10),
        w: Math.round(width * rng.range(0.4, 0.55)),
        name: 'River ' + rng.pick(RIVER_NAMES.filter(r => r !== riverName)),
        tributary: true,
      });
    }
  }

  const water = new Uint8Array(cols * rows);
  for (const s of sea)
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) {
        const px = (x + 0.5) * CELL,
          py = (y + 0.5) * CELL;
        if (pointInPolyFast(px, py, s.pts)) water[y * cols + x] = 1;
      }
  for (const r of rivers)
    rasterLine(cols, rows, r.pts, r.w / 2, i => {
      water[i] = 1;
    });
  const waterDist = distanceField(cols, rows, i => water[i] === 1);
  const wd = (x, y) => {
    const cx = Math.floor(x / CELL),
      cy = Math.floor(y / CELL);
    if (cx < 0 || cy < 0 || cx >= cols || cy >= rows) return 99;
    return waterDist[cy * cols + cx] * CELL;
  };

  let core;
  if (S.meander && rivers.length) {
    // Put the old town inside the tightest bend, where the river walls it on three sides.
    const rp = rivers[0].pts,
      n = rp.length / 2;
    let best = -1,
      bk = 0,
      bsign = 1;
    for (let i = Math.floor(n * 0.25); i < Math.floor(n * 0.75); i++) {
      const a = Math.max(0, i - 6),
        b = Math.min(n - 1, i + 6);
      const ax = rp[i * 2] - rp[a * 2],
        ay = rp[i * 2 + 1] - rp[a * 2 + 1],
        bx = rp[b * 2] - rp[i * 2],
        by = rp[b * 2 + 1] - rp[i * 2 + 1];
      const cross = (ax * by - ay * bx) / (Math.hypot(ax, ay) * Math.hypot(bx, by) || 1);
      if (Math.abs(cross) > bk) {
        bk = Math.abs(cross);
        best = i;
        bsign = Math.sign(cross);
      }
    }
    if (best >= 0) {
      const i = best * 2,
        tx = rp[i + 2] - rp[i - 2],
        ty = rp[i + 3] - rp[i - 1],
        L = Math.hypot(tx, ty) || 1;
      const off = rivers[0].w / 2 + 70;
      const cx = rp[i] - (ty / L) * off * bsign,
        cy = rp[i + 1] + (tx / L) * off * bsign;
      if (wd(cx, cy) > 30 && cx > W * 0.15 && cx < W * 0.85 && cy > H * 0.15 && cy < H * 0.85) core = { x: cx, y: cy };
    }
  }
  for (let tries = 0; tries < 60 && !core; tries++) {
    let x, y;
    if (rivers.length) {
      const rp = rivers[0].pts;
      const i = Math.floor(rng.range(0.3, 0.7) * (rp.length / 2 - 1)) * 2;
      const tx = rp[i + 2] - rp[i],
        ty = rp[i + 3] - rp[i + 1],
        L = Math.hypot(tx, ty) || 1;
      const off = rivers[0].w / 2 + rng.range(40, 110);
      const sgn = rng.sign();
      x = rp[i] - (ty / L) * off * sgn;
      y = rp[i + 1] + (tx / L) * off * sgn;
    } else {
      x = W * rng.range(0.4, 0.6);
      y = H * rng.range(0.4, 0.6);
    }
    if (x > W * 0.22 && x < W * 0.78 && y > H * 0.22 && y < H * 0.78 && wd(x, y) > 30) core = { x, y };
  }
  if (!core) core = { x: W / 2, y: H / 2 };

  if (S.rail) {
    const count = S.rail2 ? 2 : 1;
    for (let k = 0; k < count; k++) {
      const phi = rng.range(0, Math.PI) + (k * Math.PI) / 2;
      const ux = Math.cos(phi),
        uy = Math.sin(phi);
      const off = minWH * rng.range(0.24, 0.34) * rng.sign();
      const px = core.x - uy * off,
        py = core.y + ux * off;
      const L = Math.hypot(W, H);
      const raw = wavyLine(rng, px - ux * L, py - uy * L, px + ux * L, py + uy * L, minWH * 0.05, 2, 14);
      let clipped = clipPolyline(raw, -40, -40, W + 40, H + 40);
      if (sea.length) {
        let best = [],
          cur = [];
        for (let i = 0; i < clipped.length; i += 2) {
          if (pointInPolyFast(clipped[i], clipped[i + 1], sea[0].pts)) {
            if (cur.length > best.length) best = cur;
            cur = [];
          } else cur.push(clipped[i], clipped[i + 1]);
        }
        clipped = cur.length > best.length ? cur : best;
      }
      if (clipped.length >= 4) rails.push({ pts: simplify(clipped, 0.5).map(v => Math.round(v * 10) / 10) });
    }
  }
  const railMask = new Uint8Array(cols * rows);
  for (const r of rails)
    rasterLine(cols, rows, r.pts, 4, i => {
      railMask[i] = 1;
    });

  // Tensor basis.
  const R1 = minWH * rng.range(0.15, 0.19);
  const basis = [{ type: 'radial', x: core.x, y: core.y, size: R1 * 1.45, decay: 1, weight: S.radial }];
  const nGrids = rng.int(S.grids[0], S.grids[1]);
  for (let i = 0; i < nGrids; i++) {
    const a = rng.range(0, TAU),
      r = rng.range(R1 * 1.4, minWH * 0.7);
    basis.push({
      type: 'grid',
      x: core.x + Math.cos(a) * r,
      y: core.y + Math.sin(a) * r,
      theta: rng.range(0, Math.PI),
      size: rng.range(220, 420),
      decay: 1,
      weight: rng.range(0.7, 1.1),
    });
  }
  basis.push({ type: 'grid', x: W / 2, y: H / 2, theta: rng.range(0, Math.PI), size: 4000, decay: 1, weight: 0.08 });
  const lineBasis = (pts, size, weight) => {
    let acc = 0;
    for (let i = 0; i + 3 < pts.length; i += 2) {
      const L = Math.hypot(pts[i + 2] - pts[i], pts[i + 3] - pts[i + 1]);
      acc += L;
      if (acc < 34) continue;
      acc = 0;
      basis.push({
        type: 'grid',
        x: pts[i],
        y: pts[i + 1],
        theta: Math.atan2(pts[i + 3] - pts[i + 1], pts[i + 2] - pts[i]),
        size,
        decay: 1,
        weight,
      });
    }
  };
  for (const r of rivers) lineBasis(r.pts, r.tributary ? 60 : 90, 0.9);
  for (const s of sea) lineBasis(s.coast, 100, 0.9);
  for (const r of rails) lineBasis(r.pts, 70, 0.6);
  const noiseWide = makeNoise(hashString(seed + ':n'), 90);
  const noiseTight = makeNoise(hashString(seed + ':o'), 34);
  const oldR = R1 * 0.95;
  const noise = (x, y) => {
    const d = Math.hypot(x - core.x, y - core.y);
    const t = clamp((d - oldR * 0.7) / (oldR * 0.5), 0, 1);
    return noiseTight(x, y) * (1 - t) + noiseWide(x, y) * t;
  };
  const field = new Field(W, H, basis, noise, (x, y) => {
    const d = Math.hypot(x - core.x, y - core.y);
    return d < oldR ? S.oldNoise * 1.3 : lerp(S.oldNoise, S.noise, clamp((d - oldR) / (R1 * 0.6), 0, 1));
  });

  const roads = [];
  const bridges = [];
  const allPts = new PointHash(W, H, 24);
  const fam = [new PointHash(W, H, 24), new PointHash(W, H, 24)];
  const inBounds = (x, y, m = 0) => x >= -m && y >= -m && x <= W + m && y <= H + m;
  const railNear = (x, y) => {
    const cx = Math.floor(x / CELL),
      cy = Math.floor(y / CELL);
    return cx >= 0 && cy >= 0 && cx < cols && cy < rows && railMask[cy * cols + cx] === 1;
  };

  const register = (roadIdx, pts) => {
    for (let i = 0; i < pts.length; i += 2) {
      const x = pts[i],
        y = pts[i + 1];
      allPts.add(x, y, roadIdx, i);
      const j = Math.min(i + 2, pts.length - 2),
        k = Math.max(i - 2, 0);
      const dir = Math.atan2(pts[j + 1] - pts[k + 1], pts[j] - pts[k]);
      const fa = field.angle(x, y);
      const align = Math.abs(Math.cos(dir - fa));
      if (align > 0.6) fam[0].add(x, y, roadIdx, i);
      if (align < 0.8) fam[1].add(x, y, roadIdx, i);
    }
  };
  const densify = (pts, step = 6) => {
    const out = [pts[0], pts[1]];
    for (let i = 0; i + 3 < pts.length; i += 2) {
      const L = Math.hypot(pts[i + 2] - pts[i], pts[i + 3] - pts[i + 1]);
      const n = Math.max(1, Math.ceil(L / step));
      for (let k = 1; k <= n; k++) out.push(lerp(pts[i], pts[i + 2], k / n), lerp(pts[i + 1], pts[i + 3], k / n));
    }
    return out;
  };
  const addRoad = (pts, kind, w, nameOverride) => {
    if (pts.length < 4) return -1;
    const idx = roads.length;
    const dense = densify(pts);
    roads.push({ pts: dense, kind, w, name: nameOverride ?? (kind === 'bridge' ? namer.bridge() : namer.street(kind)) });
    register(idx, dense);
    return idx;
  };

  const nB = rng.int(S.bridges[0], S.bridges[1]);
  const bridgeOK = (x, y) => bridges.length < nB && bridges.every(b => Math.hypot(b.x - x, b.y - y) > minWH * 0.17);
  const maxSpan = (rivers[0]?.w ?? 30) * 2.6;
  const tryCross = (x, y, hx, hy) => {
    let px = x,
      py = y;
    for (let s = 0; s < maxSpan; s += 2) {
      px += hx * 2;
      py += hy * 2;
      if (!inBounds(px, py, -4)) return null;
      if (wd(px, py) >= CELL * 1.5) return { x: px + hx * 4, y: py + hy * 4, len: s };
    }
    return null;
  };

  // Ring road around the old core. Water crossings become bridges or breaks.
  const ringNoise = makeNoise(hashString(seed + ':ring'), 1);
  const ringPts = [];
  for (let i = 0; i < 56; i++) {
    const a = (i / 56) * TAU;
    const r = R1 * (1 + 0.16 * ringNoise(Math.cos(a) * 1.6 + 4, Math.sin(a) * 1.6 + 4));
    ringPts.push(core.x + Math.cos(a) * r, core.y + Math.sin(a) * r);
  }
  const ringSmooth = chaikin(ringPts, 2, true);
  const ringLoop = densify([...ringSmooth, ringSmooth[0], ringSmooth[1]], 4);
  const pieceWalk = (pts, kind, w, roadName) => {
    let piece = [];
    const flush = () => {
      if (piece.length >= 8) addRoad(piece, kind, w, roadName);
      piece = [];
    };
    for (let i = 0; i < pts.length; i += 2) {
      const x = pts[i],
        y = pts[i + 1];
      if (!inBounds(x, y, 30)) {
        flush();
        continue;
      }
      if (wd(x, y) < CELL * 0.6) {
        if (piece.length >= 4) {
          const lx = piece[piece.length - 2],
            ly = piece[piece.length - 1];
          let j = i;
          while (j < pts.length && wd(pts[j], pts[j + 1]) < CELL * 1.5) j += 2;
          if (j < pts.length) {
            const fx = pts[j],
              fy = pts[j + 1];
            const span = Math.hypot(fx - lx, fy - ly);
            if (span < maxSpan && bridgeOK((lx + fx) / 2, (ly + fy) / 2)) {
              flush();
              const bi = addRoad([lx, ly, fx, fy], 'bridge', w);
              bridges.push({ x: (lx + fx) / 2, y: (ly + fy) / 2, road: bi });
              piece = [fx, fy];
              i = j;
              continue;
            }
          }
          flush();
        }
        continue;
      }
      piece.push(x, y);
    }
    flush();
  };
  if (S.ring) pieceWalk(ringLoop, 'ring', 12, namer.street('ring'));

  if (S.outerRing) {
    const R2 = R1 * 2.4;
    const outer = [];
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * TAU;
      const r = R2 * (1 + 0.2 * ringNoise(Math.cos(a) * 1.3 + 9, Math.sin(a) * 1.3 + 9));
      outer.push(core.x + Math.cos(a) * r, core.y + Math.sin(a) * r);
    }
    const os = chaikin(outer, 2, true);
    pieceWalk(densify([...os, os[0], os[1]], 4), 'ring', 13, namer.street('ring'));
  }

  // Arterials leave the core and drift with the field. Every other one starts at the ring instead of the square.
  const nArt = rng.int(S.arterials[0], S.arterials[1]);
  const a0 = rng.range(0, TAU);
  for (let k = 0; k < nArt; k++) {
    let h = a0 + (k / nArt) * TAU + rng.range(-0.3, 0.3);
    const startR = k % 2 === 0 || !S.ring ? 16 : R1 * 0.98;
    let x = core.x + Math.cos(h) * startR,
      y = core.y + Math.sin(h) * startR;
    if (wd(x, y) < 6) continue;
    let piece = [x, y];
    const artName = namer.street('arterial');
    for (let step = 0; step < 500; step++) {
      const fa = field.angle(x, y);
      let best = fa,
        bd = 9;
      for (let q = 0; q < 4; q++) {
        const c = fa + (q * Math.PI) / 2;
        const d = Math.abs(angleDiff(h, c));
        if (d < bd) {
          bd = d;
          best = c;
        }
      }
      const out = Math.atan2(y - core.y, x - core.x);
      h += angleDiff(h, best) * 0.07 + angleDiff(h, out) * 0.03;
      const nx = x + Math.cos(h) * 6,
        ny = y + Math.sin(h) * 6;
      if (!inBounds(nx, ny, 30)) {
        piece.push(nx, ny);
        break;
      }
      if (wd(nx, ny) < CELL * 0.6) {
        const c = tryCross(x, y, Math.cos(h), Math.sin(h));
        if (c && bridgeOK((x + c.x) / 2, (y + c.y) / 2)) {
          addRoad(piece, 'arterial', 14, artName);
          const bi = addRoad([x, y, c.x, c.y], 'bridge', 14);
          bridges.push({ x: (x + c.x) / 2, y: (y + c.y) / 2, road: bi });
          x = c.x;
          y = c.y;
          piece = [x, y];
          continue;
        }
        break;
      }
      x = nx;
      y = ny;
      piece.push(x, y);
    }
    addRoad(piece, 'arterial', 14, artName);
  }

  const quays = [];
  for (const r of rivers) {
    if (r.canal || r.tributary) continue;
    for (const side of [-1, 1]) {
      if (!rng.chance(0.75)) continue;
      const off = r.w / 2 + 7;
      const q = [];
      const rp = densify(r.pts, 6);
      for (let i = 0; i < rp.length; i += 2) {
        const j = Math.min(i + 2, rp.length - 2),
          k = Math.max(i - 2, 0);
        const tx = rp[j] - rp[k],
          ty = rp[j + 1] - rp[k + 1],
          L = Math.hypot(tx, ty) || 1;
        q.push(rp[i] - (ty / L) * off * side, rp[i + 1] + (tx / L) * off * side);
      }
      quays.push(q);
    }
  }
  for (const q of quays) {
    let piece = [];
    const flush = () => {
      if (piece.length >= 16) addRoad(simplify(piece, 0.4), 'quay', 9);
      piece = [];
    };
    for (let i = 0; i < q.length; i += 2) {
      const x = q[i],
        y = q[i + 1];
      if (!inBounds(x, y, 20) || wd(x, y) < CELL * 0.5 || allPts.nearest(x, y, 3, id => roads[id].kind === 'bridge')) {
        flush();
        continue;
      }
      piece.push(x, y);
    }
    flush();
  }

  // Streamlines.
  const R1sq = R1 * R1;
  const dsepFor = (level, x, y) => {
    const d2 = (x - core.x) ** 2 + (y - core.y) ** 2;
    if (level === 0) return d2 < R1sq ? 70 : 96;
    if (d2 < R1sq) return 19;
    const d = Math.sqrt(d2);
    return lerp(27, 44, clamp((d - R1) / (minWH * 0.55), 0, 1)) * (opts.density ? 1 / opts.density : 1);
  };
  const eig = (x, y, major) => {
    const a = field.angle(x, y) + (major ? 0 : Math.PI / 2);
    return [Math.cos(a), Math.sin(a)];
  };
  // Minor streets stop short of the market square; only arterials run into it.
  const coreClear = level => (level === 0 ? 34 : 26);
  const blocked = (x, y, level) =>
    !inBounds(x, y, 14) || wd(x, y) < 3 || (level > 0 && railNear(x, y)) || Math.hypot(x - core.x, y - core.y) < coreClear(level);

  function traceHalf(sx, sy, major, sign, level, own) {
    const famHash = fam[major ? 0 : 1];
    let [dx, dy] = eig(sx, sy, major);
    dx *= sign;
    dy *= sign;
    let x = sx,
      y = sy;
    const pts = [];
    const step = 4;
    let len = 0,
      reason = 'max';
    for (let it = 0; it < 900; it++) {
      let [ax, ay] = eig(x, y, major);
      if (ax * dx + ay * dy < 0) {
        ax = -ax;
        ay = -ay;
      }
      let [bx, by] = eig(x + (ax * step) / 2, y + (ay * step) / 2, major);
      if (bx * dx + by * dy < 0) {
        bx = -bx;
        by = -by;
      }
      if (bx * dx + by * dy < 0.72) {
        reason = 'turn';
        break;
      }
      const nx = x + bx * step,
        ny = y + by * step;
      if (blocked(nx, ny, level)) {
        reason = inBounds(nx, ny, 14) ? 'water' : 'edge';
        if (reason === 'edge') pts.push(nx, ny);
        break;
      }
      const dtest = dsepFor(level, nx, ny) * 0.5;
      if (famHash.nearest(nx, ny, dtest)) {
        reason = 'join';
        pts.push(nx, ny);
        break;
      }
      for (let k = 0; k < own.length - 30; k += 2) {
        if (Math.abs(own[k] - nx) < dtest && Math.abs(own[k + 1] - ny) < dtest && Math.hypot(own[k] - nx, own[k + 1] - ny) < dtest) {
          reason = 'loop';
          break;
        }
      }
      if (reason === 'loop') break;
      x = nx;
      y = ny;
      dx = bx;
      dy = by;
      pts.push(x, y);
      own.push(x, y);
      len += step;
      if (len > (level === 0 ? 900 : 420)) break;
    }
    return { pts, reason };
  }

  const streamlines = [];
  function trace(sx, sy, major, level) {
    const own = [sx, sy];
    const f = traceHalf(sx, sy, major, 1, level, own);
    const b = traceHalf(sx, sy, major, -1, level, own);
    const pts = [];
    for (let i = b.pts.length - 2; i >= 0; i -= 2) pts.push(b.pts[i], b.pts[i + 1]);
    pts.push(sx, sy, ...f.pts);
    return { pts, startReason: b.reason, endReason: f.reason };
  }

  function fill(level) {
    const kind = level === 0 ? 'main' : 'street';
    const minLen = level === 0 ? 90 : 26;
    let fails = 0;
    const seeds = [];
    const pushSeedsFrom = pts => {
      for (let i = 0; i < pts.length; i += 2 * 5) seeds.push(pts[i], pts[i + 1]);
    };
    for (const r of roads) pushSeedsFrom(r.pts);
    let major = true;
    let guard = 0;
    while (fails < 400 && guard++ < 6000) {
      let sx, sy;
      if (seeds.length && rng.chance(0.85)) {
        const k = rng.int(0, seeds.length / 2 - 1) * 2;
        const d = dsepFor(level, seeds[k], seeds[k + 1]);
        const [ex, ey] = eig(seeds[k], seeds[k + 1], !major);
        const s = rng.sign() * d * rng.range(0.9, 1.15);
        sx = seeds[k] + ex * s;
        sy = seeds[k + 1] + ey * s;
      } else {
        sx = rng.range(0, W);
        sy = rng.range(0, H);
      }
      major = !major;
      if (blocked(sx, sy, level) || !inBounds(sx, sy, -4)) {
        fails++;
        continue;
      }
      const dsep = dsepFor(level, sx, sy);
      if (fam[major ? 0 : 1].nearest(sx, sy, dsep)) {
        fails++;
        continue;
      }
      if (allPts.nearest(sx, sy, level === 0 ? 20 : 7)) {
        fails++;
        continue;
      }
      const sl = trace(sx, sy, major, level);
      if (polylineLength(sl.pts) < minLen) {
        fails++;
        continue;
      }
      fails = 0;
      const idx = addRoad(sl.pts, kind, level === 0 ? 10 : dsep < 22 ? 6 : 7.5);
      streamlines.push({ idx, ...sl });
      pushSeedsFrom(roads[idx].pts);
    }
  }
  fill(0);

  // Late bridges for main streets that ended at the water, if the river still has too few crossings.
  for (const s of streamlines) {
    if (bridges.length >= nB) break;
    const r = roads[s.idx];
    for (const end of [0, 1]) {
      const reason = end ? s.endReason : s.startReason;
      if (reason !== 'water') continue;
      const p = r.pts,
        n = p.length;
      const [x, y, px, py] = end ? [p[n - 2], p[n - 1], p[n - 4], p[n - 3]] : [p[0], p[1], p[2], p[3]];
      const L = Math.hypot(x - px, y - py) || 1;
      const c = tryCross(x, y, (x - px) / L, (y - py) / L);
      if (c && bridgeOK((x + c.x) / 2, (y + c.y) / 2) && c.len > 6) {
        const bi = addRoad([x, y, c.x, c.y], 'bridge', 10);
        bridges.push({ x: (x + c.x) / 2, y: (y + c.y) / 2, road: bi });
        const far = trace(c.x, c.y, Math.abs(Math.cos(field.angle(c.x, c.y) - Math.atan2(c.y - y, c.x - x))) > 0.7, 0);
        if (polylineLength(far.pts) > 40) addRoad(far.pts, 'main', 10);
      }
    }
  }
  fill(1);

  // Dead ends join the nearest street ahead of them; about one in sixteen stays a cul-de-sac.
  for (let r = 0; r < roads.length; r++) {
    const road = roads[r];
    if (road.kind === 'bridge' || road.kind === 'quay') continue;
    for (const end of [0, 1]) {
      const p = road.pts,
        n = p.length;
      if (n < 4) continue;
      const x = end ? p[n - 2] : p[0],
        y = end ? p[n - 1] : p[1];
      const px = end ? p[n - 4] : p[2],
        py = end ? p[n - 3] : p[3];
      if (!inBounds(x, y, -2)) continue;
      const hx = x - px,
        hy = y - py,
        hl = Math.hypot(hx, hy) || 1;
      const reach = road.kind === 'street' ? 30 : 46;
      const hit = allPts.nearest(x, y, reach, (id, idx, qx, qy) => {
        if (id === r) return false;
        const vx = qx - x,
          vy = qy - y,
          vl = Math.hypot(vx, vy);
        if (vl < 1) return true;
        return (vx * hx + vy * hy) / (vl * hl) > 0.25;
      });
      const already = allPts.nearest(x, y, roads[r].w / 2 + 3, id => id !== r);
      if (already) continue;
      if (!hit) continue;
      if (road.kind === 'street' && rng.chance(0.06)) continue;
      let ok = true;
      for (let t = 0.2; t < 1; t += 0.2) {
        const qx = lerp(x, hit.x, t),
          qy = lerp(y, hit.y, t);
        if (wd(qx, qy) < 3) ok = false;
      }
      if (!ok) continue;
      if (end) road.pts.push(hit.x, hit.y);
      else road.pts.unshift(hit.x, hit.y);
    }
  }

  // Piers: dead-end walkways into the sea.
  if (sea.length) {
    const s = sea[0];
    const nP = rng.int(S.piers[0], S.piers[1]);
    const pierAt = [];
    for (let k = 0; k < nP * 4 && pierAt.length < nP; k++) {
      const i = Math.floor(rng.range(0.1, 0.9) * (s.coast.length / 2 - 2)) * 2;
      const x = s.coast[i],
        y = s.coast[i + 1];
      if (!inBounds(x, y, -30)) continue;
      if (pierAt.some(([px, py]) => Math.hypot(px - x, py - y) < 70)) continue;
      if (rivers.some(r => closestOnPolyline(x, y, r.pts).d < r.w + 30)) continue;
      pierAt.push([x, y]);
      const tx = s.coast[i + 2] - x,
        ty = s.coast[i + 3] - y,
        L = Math.hypot(tx, ty) || 1;
      let nx = -ty / L,
        ny = tx / L;
      if (wd(x + nx * 30, y + ny * 30) > 4) {
        nx = -nx;
        ny = -ny;
      }
      const len = rng.range(50, 90);
      roads.push({
        pts: [x - nx * 8, y - ny * 8, x + nx * len, y + ny * len],
        kind: 'pier',
        w: 12,
        name: namer.rng.pick(['North', 'South', 'Coal', 'Fish', 'Ferry', 'Customs', 'Timber']) + ' Pier',
      });
    }
  }

  for (const r of roads) r.pts = simplify(r.pts, r.kind === 'street' ? 0.7 : 0.5).map(v => Math.round(v * 10) / 10);

  const map = {
    v: 1,
    seed,
    name,
    style,
    w: W,
    h: H,
    core: { x: Math.round(core.x), y: Math.round(core.y) },
    rivers,
    sea: sea.map(s => ({ pts: s.pts, coast: simplify(s.coast, 0.6).map(v => Math.round(v * 10) / 10) })),
    rails,
    roads,
    parks: [],
    landmarks: [],
    labels: [],
  };

  connectDistricts(map, namer);
  decorate(map, rng, namer, R1);
  nameLandmarks(map.landmarks, seed, name);
  return map;
}

// Any district the water cut off from the rest gets a bridge at its narrowest crossing, so every
// street can be reached. Repeats until nothing sizeable is left stranded.
function connectDistricts(map, namer) {
  for (let pass = 0; pass < 5; pass++) {
    const g = buildGrid(map);
    const { cols, rows, terrain } = g,
      n = cols * rows;
    const comp = new Int32Array(n).fill(-1),
      sizes = [];
    for (let s = 0; s < n; s++) {
      if (comp[s] >= 0 || !isWalkableTerrain(terrain[s])) continue;
      const id = sizes.length,
        q = [s];
      comp[s] = id;
      let size = 0;
      while (q.length) {
        const c = q.pop();
        size++;
        const x = c % cols,
          y = (c - x) / cols;
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          const nx = x + dx,
            ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
          const nc = ny * cols + nx;
          if (comp[nc] < 0 && isWalkableTerrain(terrain[nc])) {
            comp[nc] = id;
            q.push(nc);
          }
        }
      }
      sizes.push(size);
    }
    const total = sizes.reduce((a, b) => a + b, 0);
    const main = sizes.indexOf(Math.max(...sizes));
    const stranded = sizes
      .map((sz, id) => [sz, id])
      .filter(([sz, id]) => id !== main && sz > total * 0.02)
      .sort((a, b) => b[0] - a[0]);
    if (!stranded.length) return;
    const target = stranded[0][1];
    const mainCells = [],
      otherCells = [];
    for (let c = 0; c < n; c += 3) {
      if (comp[c] === main) mainCells.push(c);
      else if (comp[c] === target) otherCells.push(c);
    }
    let best = null,
      bd = Infinity;
    for (const a of otherCells) {
      const ax = a % cols,
        ay = (a - ax) / cols;
      for (const b of mainCells) {
        const bx = b % cols,
          by = (b - bx) / cols;
        const d = (ax - bx) ** 2 + (ay - by) ** 2;
        if (d < bd) {
          bd = d;
          best = [ax, ay, bx, by];
        }
      }
    }
    if (!best || Math.sqrt(bd) * CELL > 160) return;
    const [ax, ay, bx, by] = best.map(v => (v + 0.5) * CELL);
    map.roads.push({ pts: [ax, ay, bx, by].map(v => Math.round(v * 10) / 10), kind: 'bridge', w: 9, name: namer.bridge() });
  }
}

// Second pass on the raster: pick parks, the market square and landmark buildings from the blocks
// the streets actually produced, so they always fit.
function decorate(map, rng, namer, R1) {
  let grid = buildGrid(map);
  const { cols, rows, blocks, blockId, terrain } = grid;
  const core = map.core;

  // Market square: carve an irregular plaza at the core where the arterials meet.
  const sqA = rng.range(0, Math.PI);
  const sw = rng.range(40, 54),
    sh = rng.range(28, 36);
  const sq = [];
  for (const [u, v] of [
    [-1, -1],
    [1, -1.1],
    [1.15, 1],
    [-0.9, 1.05],
  ]) {
    const lx = (u * sw) / 2 + rng.range(-3, 3),
      ly = (v * sh) / 2 + rng.range(-3, 3);
    sq.push(core.x + lx * Math.cos(sqA) - ly * Math.sin(sqA), core.y + lx * Math.sin(sqA) + ly * Math.cos(sqA));
  }
  map.parks.push({
    pts: sq.map(v => Math.round(v * 10) / 10),
    plaza: true,
    name: rng.pick(['Market Square', 'Corn Market', 'Old Market', 'Town Square', 'Ring Square']),
  });

  const landCells = blocks.reduce((a, b) => a + b.count, 0);
  const target = landCells * rng.range(0.07, 0.11);
  const scored = blocks
    .filter(b => b.count > 40 && b.edge > 6)
    .map(b => {
      const d = Math.hypot(b.cx - core.x, b.cy - core.y);
      let s = rng.range(0, 1);
      if (d < R1 * 0.9) s -= 0.7;
      if (d > R1 * 1.1 && d < R1 * 2.2) s += 0.35;
      const cx = Math.floor(b.cx / CELL),
        cy = Math.floor(b.cy / CELL);
      let nearWater = false;
      for (let dy = -10; dy <= 10 && !nearWater; dy += 2)
        for (let dx = -10; dx <= 10; dx += 2) {
          const x = cx + dx,
            y = cy + dy;
          if (x >= 0 && y >= 0 && x < cols && y < rows && terrain[y * cols + x] === T.WATER) {
            nearWater = true;
            break;
          }
        }
      if (nearWater) s += 0.5;
      if (b.count > 900) s += 0.3;
      return { b, s };
    })
    .sort((a, b) => b.s - a.s);
  let used = 0;
  const parkIds = new Set();
  for (const { b } of scored) {
    if (used > target) break;
    if (b.count > target * 0.6) continue;
    parkIds.add(b.id);
    used += b.count;
  }
  if (parkIds.size) {
    const mask = new Uint8Array(cols * rows);
    for (let i = 0; i < mask.length; i++) if (parkIds.has(blockId[i])) mask[i] = 1;
    // Grow one cell into the street so the park edge tucks under the kerb line instead of leaving a sliver.
    const grown = mask.slice();
    for (let i = 0; i < mask.length; i++)
      if (mask[i]) {
        const x = i % cols;
        if (x > 0) grown[i - 1] = 1;
        if (x < cols - 1) grown[i + 1] = 1;
        if (i >= cols) grown[i - cols] = 1;
        if (i < mask.length - cols) grown[i + cols] = 1;
      }
    for (const loop of contours(grown, cols, rows, CELL, { smooth: 2, eps: 0.6 })) {
      if (loop.length < 12) continue;
      map.parks.push({ pts: loop.map(v => Math.round(v * 10) / 10), name: namer.park() });
    }
  }

  grid = buildGrid(map);
  const lmFits = poly => {
    for (let i = 0; i < poly.length; i += 2) {
      const cx = Math.floor(poly[i] / CELL),
        cy = Math.floor(poly[i + 1] / CELL);
      if (cx < 1 || cy < 1 || cx >= cols - 1 || cy >= rows - 1) return false;
      const c = cy * cols + cx;
      if (grid.terrain[c] !== T.LAND || grid.depth[c] < 1) return false;
    }
    return true;
  };
  const placeShape = (kind, near, shape, maxR, tries = 200) => {
    for (let t = 0; t < tries; t++) {
      const r = Math.sqrt(rng.next()) * maxR,
        a = rng.range(0, TAU);
      const x = near.x + Math.cos(a) * r,
        y = near.y + Math.sin(a) * r;
      const c = Math.floor(y / CELL) * cols + Math.floor(x / CELL);
      if (c < 0 || c >= grid.terrain.length || grid.terrain[c] !== T.LAND) continue;
      const rot = rng.chance(0.5) ? 0 : Math.PI / 2;
      const ang = nearestRoadAngle(map, x, y) + rot;
      const poly = [];
      for (let i = 0; i < shape.length; i += 2) {
        poly.push(x + shape[i] * Math.cos(ang) - shape[i + 1] * Math.sin(ang), y + shape[i] * Math.sin(ang) + shape[i + 1] * Math.cos(ang));
      }
      if (lmFits(poly)) {
        map.landmarks.push({ kind, pts: poly.map(v => Math.round(v * 10) / 10), x: Math.round(x), y: Math.round(y) });
        return true;
      }
    }
    return false;
  };
  const church = [-14, -3.5, 4, -3.5, 4, -8, 9, -8, 9, -3.5, 14, -3.5, 14, 3.5, 9, 3.5, 9, 8, 4, 8, 4, 3.5, -14, 3.5];
  const small = [-6, -4.5, -2, -4.5, -2, -6, 6, -6, 6, 4.5, -6, 4.5];
  placeShape('church', core, church, 60);
  placeShape('hall', core, [-9, -6, 9, -6, 9, 6, -9, 6], 50);
  for (let k = 0; k < 3; k++)
    placeShape(
      'church',
      { x: core.x + rng.range(-R1 * 2, R1 * 2), y: core.y + rng.range(-R1 * 2, R1 * 2) },
      church.map(v => v * 0.8),
      90,
    );
  if (map.rails.length) {
    const rp = map.rails[0].pts;
    const c = closestOnPolyline(core.x, core.y, rp);
    const ang = Math.atan2(rp[c.i + 3] - rp[c.i + 1], rp[c.i + 2] - rp[c.i]);
    for (const side of [1, -1]) {
      const ox = c.x - Math.sin(ang) * 14 * side,
        oy = c.y + Math.cos(ang) * 14 * side;
      const sh = [-26, -5, 26, -5, 26, 5, -26, 5];
      const poly = [];
      for (let i = 0; i < sh.length; i += 2)
        poly.push(ox + sh[i] * Math.cos(ang) - sh[i + 1] * Math.sin(ang), oy + sh[i] * Math.sin(ang) + sh[i + 1] * Math.cos(ang));
      if (lmFits(poly)) {
        map.landmarks.push({ kind: 'station', pts: poly.map(v => Math.round(v * 10) / 10), x: Math.round(ox), y: Math.round(oy) });
        break;
      }
    }
  }
  for (let k = 0; k < 4; k++)
    placeShape('small', { x: core.x + rng.range(-R1 * 3, R1 * 3), y: core.y + rng.range(-R1 * 3, R1 * 3) }, small, 120);
  const gas = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU;
    gas.push(Math.cos(a) * 9, Math.sin(a) * 9);
  }
  if (rng.chance(0.7)) placeShape('gasometer', { x: core.x + rng.sign() * R1 * 2.4, y: core.y + rng.sign() * R1 * 1.5 }, gas, 160);
}

function nearestRoadAngle(map, x, y) {
  let best = 1e9,
    ang = 0;
  for (const r of map.roads) {
    if (r.kind === 'bridge') continue;
    const p = r.pts;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const mx = (p[i] + p[i + 2]) / 2,
        my = (p[i + 1] + p[i + 3]) / 2;
      if (Math.abs(mx - x) > 80 || Math.abs(my - y) > 80) continue;
      const d = Math.hypot(mx - x, my - y);
      if (d < best) {
        best = d;
        ang = Math.atan2(p[i + 3] - p[i + 1], p[i + 2] - p[i]);
      }
    }
  }
  return ang;
}

function pointInPolyFast(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 2; i < poly.length; j = i, i += 2) {
    const xi = poly[i],
      yi = poly[i + 1],
      xj = poly[j],
      yj = poly[j + 1];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function rasterLine(cols, rows, pts, half, visit) {
  for (let i = 0; i + 3 < pts.length; i += 2) {
    const ax = pts[i],
      ay = pts[i + 1],
      bx = pts[i + 2],
      by = pts[i + 3];
    const x0 = Math.max(0, Math.floor((Math.min(ax, bx) - half) / CELL)),
      x1 = Math.min(cols - 1, Math.floor((Math.max(ax, bx) + half) / CELL));
    const y0 = Math.max(0, Math.floor((Math.min(ay, by) - half) / CELL)),
      y1 = Math.min(rows - 1, Math.floor((Math.max(ay, by) + half) / CELL));
    const dx = bx - ax,
      dy = by - ay,
      l2 = dx * dx + dy * dy || 1e-9;
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const px = (x + 0.5) * CELL,
          py = (y + 0.5) * CELL;
        let t = ((px - ax) * dx + (py - ay) * dy) / l2;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        if (Math.hypot(px - ax - t * dx, py - ay - t * dy) <= half) visit(y * cols + x);
      }
  }
}

function clipPolyline(pts, x0, y0, x1, y1) {
  const out = [];
  for (let i = 0; i < pts.length; i += 2) {
    if (pts[i] >= x0 && pts[i] <= x1 && pts[i + 1] >= y0 && pts[i + 1] <= y1) out.push(pts[i], pts[i + 1]);
  }
  return out;
}

export { isWalkableTerrain };
