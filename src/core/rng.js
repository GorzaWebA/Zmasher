// sfc32: small, fast, and identical across JS engines, which the determinism tests rely on.
export class Rng {
  constructor(seed) {
    const s = typeof seed === 'number' ? seed >>> 0 : hashString(String(seed));
    this.a = 0x9e3779b9;
    this.b = 0x243f6a88;
    this.c = 0xb7e15162;
    this.d = s ^ 0xdeadbeef;
    for (let i = 0; i < 15; i++) this.next();
  }
  next() {
    let { a, b, c, d } = this;
    a >>>= 0;
    b >>>= 0;
    c >>>= 0;
    d >>>= 0;
    const t = (((a + b) | 0) + d) | 0;
    d = (d + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    c = (c + t) | 0;
    this.a = a;
    this.b = b;
    this.c = c;
    this.d = d;
    return (t >>> 0) / 4294967296;
  }
  range(lo, hi) {
    return lo + (hi - lo) * this.next();
  }
  int(lo, hi) {
    return lo + Math.floor((hi - lo + 1) * this.next());
  }
  chance(p) {
    return this.next() < p;
  }
  pick(arr) {
    return arr[Math.floor(this.next() * arr.length)];
  }
  sign() {
    return this.next() < 0.5 ? -1 : 1;
  }
  gauss() {
    let u = 0;
    for (let i = 0; i < 4; i++) u += this.next();
    return (u - 2) * 1.732;
  }
  shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }
  fork(label) {
    return new Rng(hashString(label + ':' + this.d + ':' + this.a));
  }
}

export function hashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995);
  h ^= h >>> 15;
  return h >>> 0;
}

// Smooth value noise on a seeded lattice. Used for street wobble and river meanders.
export function makeNoise(seed, period = 1) {
  const rng = new Rng(seed);
  const N = 256,
    perm = new Uint8Array(N * 2),
    vals = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    perm[i] = i;
    vals[i] = rng.next() * 2 - 1;
  }
  for (let i = N - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    const t = perm[i];
    perm[i] = perm[j];
    perm[j] = t;
  }
  for (let i = 0; i < N; i++) perm[N + i] = perm[i];
  const fade = t => t * t * (3 - 2 * t);
  const v = (ix, iy) => vals[perm[(ix & 255) + perm[iy & 255]]];
  return (x, y) => {
    x /= period;
    y /= period;
    const ix = Math.floor(x),
      iy = Math.floor(y),
      fx = fade(x - ix),
      fy = fade(y - iy);
    const a = v(ix, iy),
      b = v(ix + 1, iy),
      c = v(ix, iy + 1),
      d = v(ix + 1, iy + 1);
    return a + (b - a) * fx + (c + (d - c) * fx - (a + (b - a) * fx)) * fy;
  };
}
