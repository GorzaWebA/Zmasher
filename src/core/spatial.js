// Uniform-grid bucket index rebuilt every tick with a counting sort: no allocation, cache friendly.
export class SpatialHash {
  constructor(w, h, size, capacity) {
    this.size = size;
    this.cols = Math.ceil(w / size) + 1;
    this.rows = Math.ceil(h / size) + 1;
    this.start = new Int32Array(this.cols * this.rows + 1);
    this.items = new Int32Array(capacity);
    this.bucketOf = new Int32Array(capacity);
  }
  build(n, xs, ys, include) {
    const { cols, rows, size, start, items, bucketOf } = this;
    start.fill(0);
    for (let i = 0; i < n; i++) {
      if (!include(i)) {
        bucketOf[i] = -1;
        continue;
      }
      let cx = (xs[i] / size) | 0,
        cy = (ys[i] / size) | 0;
      if (cx < 0) cx = 0;
      else if (cx >= cols) cx = cols - 1;
      if (cy < 0) cy = 0;
      else if (cy >= rows) cy = rows - 1;
      const b = cy * cols + cx;
      bucketOf[i] = b;
      start[b + 1]++;
    }
    for (let b = 0; b < cols * rows; b++) start[b + 1] += start[b];
    const fill = this._fill || (this._fill = new Int32Array(cols * rows));
    fill.set(start.subarray(0, cols * rows));
    for (let i = 0; i < n; i++) {
      const b = bucketOf[i];
      if (b >= 0) items[fill[b]++] = i;
    }
  }
  // Calls fn(index) for everything in buckets overlapping the square around (x, y). Return true to stop.
  each(x, y, r, fn) {
    const { cols, rows, size, start, items } = this;
    const x0 = Math.max(0, ((x - r) / size) | 0),
      x1 = Math.min(cols - 1, ((x + r) / size) | 0);
    const y0 = Math.max(0, ((y - r) / size) | 0),
      y1 = Math.min(rows - 1, ((y + r) / size) | 0);
    for (let cy = y0; cy <= y1; cy++)
      for (let cx = x0; cx <= x1; cx++) {
        const b = cy * cols + cx;
        for (let k = start[b], e = start[b + 1]; k < e; k++) if (fn(items[k])) return;
      }
  }
}
