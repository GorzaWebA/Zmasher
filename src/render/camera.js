import { clamp } from '../core/geom.js';

export class Camera {
  constructor() {
    this.x = 0;
    this.y = 0;
    this.zoom = 1;
    this.tx = 0;
    this.ty = 0;
    this.tzoom = 1;
    this.w = 1;
    this.h = 1;
    this.minZoom = 0.4;
    this.maxZoom = 6;
    this.bounds = { x0: 0, y0: 0, x1: 1000, y1: 1000 };
    this.shakeAmp = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this.kickX = 0;
    this.kickY = 0;
    this.insets = { top: 0, bottom: 0, left: 0, right: 0 };
  }
  setViewport(w, h) {
    this.w = w;
    this.h = h;
  }
  setBounds(x0, y0, x1, y1) {
    this.bounds = { x0, y0, x1, y1 };
  }

  // Fits the map inside the area not covered by HUD panels.
  fit(margin = 30, instant = false) {
    const b = this.bounds,
      ins = this.insets;
    const vw = this.w - ins.left - ins.right,
      vh = this.h - ins.top - ins.bottom;
    const zw = (vw - margin) / (b.x1 - b.x0),
      zh = (vh - margin) / (b.y1 - b.y0);
    // Phones fill the screen and let you pan; fitting a whole sheet there makes everything unreadable.
    const phone = Math.min(this.w, this.h) < 520;
    const z = phone ? Math.max(zw, zh) : Math.min(zw, zh);
    this.minZoom = Math.min(zw, zh) * 0.85;
    this.tzoom = z;
    this.tx = (b.x0 + b.x1) / 2 - (ins.left - ins.right) / 2 / z;
    this.ty = (b.y0 + b.y1) / 2 - (ins.top - ins.bottom) / 2 / z;
    if (instant) {
      this.x = this.tx;
      this.y = this.ty;
      this.zoom = this.tzoom;
    }
  }
  clampTarget() {
    this.tzoom = clamp(this.tzoom, this.minZoom, this.maxZoom);
    const b = this.bounds;
    const hw = this.w / 2 / this.tzoom,
      hh = this.h / 2 / this.tzoom;
    const cx = (b.x0 + b.x1) / 2,
      cy = (b.y0 + b.y1) / 2;
    const sx = Math.max(0, (b.x1 - b.x0) / 2 - hw + 60 / this.tzoom),
      sy = Math.max(0, (b.y1 - b.y0) / 2 - hh + 60 / this.tzoom);
    this.tx = clamp(this.tx, cx - sx - 40, cx + sx + 40);
    this.ty = clamp(this.ty, cy - sy - 40, cy + sy + 40);
  }
  panBy(dxScreen, dyScreen, instant = true) {
    this.tx -= dxScreen / this.zoom;
    this.ty -= dyScreen / this.zoom;
    this.clampTarget();
    if (instant) {
      this.x = this.tx;
      this.y = this.ty;
    }
  }
  zoomAt(sx, sy, factor, instant = false) {
    const [wx, wy] = this.toWorld(sx, sy);
    const nz = clamp(this.tzoom * factor, this.minZoom, this.maxZoom);
    this.tzoom = nz;
    this.tx = wx - (sx - this.w / 2) / nz;
    this.ty = wy - (sy - this.h / 2) / nz;
    this.clampTarget();
    if (instant) {
      this.zoom = this.tzoom;
      this.x = this.tx;
      this.y = this.ty;
    }
  }
  // Centres a point in the part of the screen the panels leave open.
  focus(x, y, zoom) {
    if (zoom) this.tzoom = zoom;
    const f = this.insets.focus || this.insets;
    this.tx = x - ((f.left || 0) - (f.right || 0)) / 2 / this.tzoom;
    this.ty = y - ((f.top || 0) - (f.bottom || 0)) / 2 / this.tzoom;
    this.clampTarget();
  }
  update(dt) {
    const k = 1 - Math.exp(-dt * 12);
    this.x += (this.tx - this.x) * k;
    this.y += (this.ty - this.y) * k;
    this.zoom += (this.tzoom - this.zoom) * k;
    if (this.shakeAmp > 0.05) {
      this.shakeX = (Math.random() * 2 - 1) * this.shakeAmp;
      this.shakeY = (Math.random() * 2 - 1) * this.shakeAmp;
      this.shakeAmp *= Math.exp(-dt / 0.09);
    } else {
      this.shakeX = this.shakeY = 0;
      this.shakeAmp = 0;
    }
    this.kickX *= Math.exp(-dt / 0.06);
    this.kickY *= Math.exp(-dt / 0.06);
  }
  shake(px) {
    this.shakeAmp = Math.min(7, Math.max(this.shakeAmp, px));
  }
  kick(dx, dy) {
    this.kickX += dx;
    this.kickY += dy;
  }
  get ox() {
    return this.w / 2 - this.x * this.zoom + this.shakeX + this.kickX;
  }
  get oy() {
    return this.h / 2 - this.y * this.zoom + this.shakeY + this.kickY;
  }
  toWorld(sx, sy) {
    return [(sx - this.ox) / this.zoom, (sy - this.oy) / this.zoom];
  }
  toScreen(wx, wy) {
    return [wx * this.zoom + this.ox, wy * this.zoom + this.oy];
  }
  get settled() {
    return Math.abs(this.tzoom - this.zoom) < 0.002 * this.zoom && Math.abs(this.tx - this.x) < 0.5 && Math.abs(this.ty - this.y) < 0.5;
  }
}
