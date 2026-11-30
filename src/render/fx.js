import { PAL, rgba, TINT } from './palette.js';

// Pooled particles. Every effect is drawn in world units except where noted; nothing glows.
const POOL = 2400;

export class Effects {
  constructor() {
    this.p = [];
    for (let i = 0; i < POOL; i++) this.p.push({ on: false, type: 0, x: 0, y: 0, vx: 0, vy: 0, t: 0, life: 1, r: 0, x2: 0, y2: 0 });
    this.next = 0;
    this.reduced = false;
  }
  spawn(type, x, y, life, extra) {
    for (let k = 0; k < POOL; k++) {
      const i = (this.next + k) % POOL;
      const q = this.p[i];
      if (q.on) continue;
      this.next = (i + 1) % POOL;
      q.on = true;
      q.type = type;
      q.x = x;
      q.y = y;
      q.t = 0;
      q.life = life;
      q.vx = 0;
      q.vy = 0;
      q.r = 0;
      if (extra) Object.assign(q, extra);
      return q;
    }
    return null;
  }
  clear() {
    for (const q of this.p) q.on = false;
  }

  // Translate sim fx events into particles. Returns events that also want audio or camera response.
  ingest(events, rng = Math.random) {
    for (const e of events) {
      switch (e.k) {
        case 'shot':
          this.spawn('tracer', e.x1, e.y1, e.unit === 'longwatch' ? 0.12 : 0.06, { x2: e.x2, y2: e.y2 });
          break;
        case 'infect':
          this.spawn('ring', e.x, e.y, 0.55, { r: 8, red: true });
          break;
        case 'turned':
          this.spawn('ring', e.x, e.y, 0.35, { r: 4, red: true });
          break;
        case 'down':
          this.spawn('cross', e.x, e.y, 2.0, { red: e.src !== 'trooper' });
          break;
        case 'casualty':
          this.spawn('cross', e.x, e.y, 4.0, { red: false });
          break;
        case 'boom': {
          const n = Math.min(40, 10 + e.r * 1.4);
          for (let i = 0; i < n; i++) {
            const a = rng() * Math.PI * 2,
              s = (0.4 + rng()) * e.r * 2.2;
            this.spawn('speck', e.x, e.y, 0.35 + rng() * 0.4, { vx: Math.cos(a) * s, vy: Math.sin(a) * s });
          }
          this.spawn('shock', e.x, e.y, 0.32, { r: e.r * 1.25 });
          this.spawn('scorch', e.x, e.y, 6, { r: e.r * 0.75 });
          break;
        }
        case 'breach':
          for (let i = 0; i < 12; i++) {
            const a = rng() * 6.28,
              s = 6 + rng() * 14;
            this.spawn('speck', e.x, e.y, 0.5, { vx: Math.cos(a) * s, vy: Math.sin(a) * s });
          }
          break;
        case 'splash':
          for (let i = 0; i < 4; i++)
            this.spawn('ripple', e.x + (rng() - 0.5) * 6, e.y + (rng() - 0.5) * 6, 1.2 + rng(), { r: 4 + rng() * 4 });
          break;
        case 'radio':
          this.spawn('pulse', e.x, e.y, 1.1, { r: 24 });
          break;
        case 'chutes':
          for (let i = 0; i < 6; i++) this.spawn('pulse', e.x + (rng() - 0.5) * 20, e.y + (rng() - 0.5) * 20, 0.6 + i * 0.05, { r: 6 });
          break;
        case 'stamp':
          for (let i = 0; i < 4; i++) {
            const a = rng() * 6.28;
            this.spawn('speck', e.x, e.y, 0.3, { vx: Math.cos(a) * 30, vy: Math.sin(a) * 30 });
          }
          break;
        case 'overheat':
          this.spawn('pulse', e.x, e.y, 0.5, { r: 10 });
          break;
        case 'lift':
          this.spawn('heli', e.x, e.y, 5, {});
          this.spawn('pulse', e.x, e.y, 1.4, { r: 22 });
          break;
      }
    }
  }

  update(dt) {
    for (const q of this.p) {
      if (!q.on) continue;
      q.t += dt;
      if (q.t >= q.life) {
        q.on = false;
        continue;
      }
      if (q.type === 'speck') {
        q.x += q.vx * dt;
        q.y += q.vy * dt;
        q.vx *= 0.9;
        q.vy *= 0.9;
      }
    }
  }

  // Scorches are lopsided ink blots, drawn under people; everything else goes over them. Each blot is shaped
  // from its own position, so a bomber run leaves a row of different marks, each leaning its own way.
  drawUnder(ctx) {
    const blots = new Path2D(),
      specks = new Path2D();
    let any = false,
      alpha = 0;
    for (const q of this.p) {
      if (!q.on || q.type !== 'scorch') continue;
      any = true;
      alpha = Math.max(alpha, 1 - q.t / q.life);
      q.shape ||= blotShape(q.x, q.y, q.r);
      const { pts, dots } = q.shape;
      blots.moveTo(pts[0], pts[1]);
      for (let i = 2; i < pts.length; i += 2) blots.lineTo(pts[i], pts[i + 1]);
      blots.closePath();
      for (let i = 0; i < dots.length; i += 3) specks.rect(dots[i] - dots[i + 2] / 2, dots[i + 1] - dots[i + 2] / 2, dots[i + 2], dots[i + 2]);
    }
    if (any) {
      ctx.fillStyle = rgba(PAL.ink, TINT.light * alpha);
      ctx.fill(blots);
      ctx.fillStyle = rgba(PAL.ink, TINT.half * alpha);
      ctx.fill(specks);
    }
  }

  draw(ctx, zoom) {
    const px = 1 / zoom;
    ctx.lineCap = 'butt';
    // Tracers.
    ctx.beginPath();
    for (const q of this.p)
      if (q.on && q.type === 'tracer') {
        ctx.moveTo(q.x, q.y);
        ctx.lineTo(q.x2, q.y2);
      }
    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = Math.max(0.7, px * 1.2);
    ctx.stroke();
    for (const q of this.p) {
      if (!q.on) continue;
      const k = q.t / q.life;
      switch (q.type) {
        case 'ring': {
          ctx.beginPath();
          ctx.arc(q.x, q.y, 1.5 + q.r * easeOut(k), 0, Math.PI * 2);
          ctx.strokeStyle = rgba(PAL.infection, 1 - k);
          ctx.lineWidth = Math.max(0.8, px * 1.4);
          ctx.stroke();
          break;
        }
        case 'cross': {
          const s = 2.1;
          ctx.beginPath();
          ctx.moveTo(q.x - s, q.y - s);
          ctx.lineTo(q.x + s, q.y + s);
          ctx.moveTo(q.x + s, q.y - s);
          ctx.lineTo(q.x - s, q.y + s);
          ctx.strokeStyle = rgba(q.red ? PAL.infection : PAL.ink, 0.9 * (1 - k * k));
          ctx.lineWidth = Math.max(0.8, px * 1.3);
          ctx.stroke();
          break;
        }
        case 'speck': {
          const s = Math.max(0.9, px * 1.6);
          ctx.fillStyle = rgba(PAL.ink, 1 - k);
          ctx.fillRect(q.x - s / 2, q.y - s / 2, s, s);
          break;
        }
        case 'shock': {
          ctx.beginPath();
          ctx.arc(q.x, q.y, q.r * easeOut(k), 0, Math.PI * 2);
          ctx.strokeStyle = rgba(PAL.ink, TINT.strong * (1 - k));
          ctx.lineWidth = Math.max(0.8, px * 2 * (1 - k));
          ctx.stroke();
          break;
        }
        case 'ripple': {
          ctx.beginPath();
          ctx.arc(q.x, q.y, q.r * easeOut(k), 0, Math.PI * 2);
          ctx.strokeStyle = rgba(PAL.ink, TINT.half * (1 - k));
          ctx.lineWidth = px;
          ctx.stroke();
          break;
        }
        case 'heli': {
          // In from the north-east, down on the pad, out to the north-west.
          const inn = Math.min(1, k / 0.3),
            out = Math.max(0, (k - 0.7) / 0.3);
          const hx = q.x + 70 * (1 - easeOut(inn)) - 70 * out * out,
            hy = q.y - 70 * (1 - easeOut(inn)) - 70 * out * out;
          const ang = out > 0 ? Math.atan2(-1, -1) : Math.atan2(1, -1);
          const a = q.t * 28;
          ctx.beginPath();
          ctx.arc(hx, hy, 9, 0, Math.PI * 2);
          ctx.strokeStyle = rgba(PAL.ink, TINT.half);
          ctx.lineWidth = px;
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(hx + Math.cos(a) * 9, hy + Math.sin(a) * 9);
          ctx.lineTo(hx - Math.cos(a) * 9, hy - Math.sin(a) * 9);
          ctx.moveTo(hx, hy);
          ctx.lineTo(hx - Math.cos(ang) * 12, hy - Math.sin(ang) * 12);
          ctx.strokeStyle = PAL.ink;
          ctx.lineWidth = Math.max(1, px * 1.6);
          ctx.stroke();
          ctx.fillStyle = PAL.safe;
          ctx.beginPath();
          ctx.arc(hx, hy, 3, 0, Math.PI * 2);
          ctx.fill();
          break;
        }
        case 'pulse': {
          for (let j = 0; j < 2; j++) {
            const kk = Math.min(1, k * 1.3 - j * 0.3);
            if (kk <= 0) continue;
            ctx.beginPath();
            ctx.arc(q.x, q.y, q.r * easeOut(kk), 0, Math.PI * 2);
            ctx.strokeStyle = rgba(PAL.ink, TINT.strong * (1 - kk));
            ctx.lineWidth = px * 1.4;
            ctx.stroke();
          }
          break;
        }
      }
    }
  }
}

function easeOut(t) {
  return 1 - Math.pow(1 - t, 3);
}

function blotShape(x, y, r) {
  let h = (Math.imul((x * 73.1) | 0, 2654435761) ^ Math.imul((y * 19.7) | 0, 1597334677)) >>> 0;
  const rnd = () => ((h = (Math.imul(h ^ (h >>> 15), 2246822507) + 0x9e3779b9) >>> 0) / 4294967296);
  const lean = rnd() * Math.PI * 2,
    n = 11 + Math.floor(rnd() * 5);
  const radii = Array.from({ length: n }, () => 0.5 + rnd() * 0.5);
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2,
      smooth = (radii[(i + n - 1) % n] + radii[i] * 2 + radii[(i + 1) % n]) / 4;
    const toward = 1 + 0.35 * Math.max(0, Math.cos(a - lean));
    pts.push(x + Math.cos(a) * r * smooth * toward, y + Math.sin(a) * r * smooth * toward);
  }
  const dots = [];
  const count = 4 + Math.floor(rnd() * 6);
  for (let i = 0; i < count; i++) {
    const a = lean + (rnd() - 0.5) * 1.8,
      d = r * (1.05 + rnd() * 0.7);
    dots.push(x + Math.cos(a) * d, y + Math.sin(a) * d, 0.8 + rnd() * 1.6);
  }
  return { pts, dots };
}
