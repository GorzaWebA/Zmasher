// Pointer Events for mouse, pen and touch alike. One finger pans, two fingers pinch, a still press
// becomes a long press. Tools can claim a drag (drawing corridors, aiming a bomber run).
const TAP_SLOP = 7;
const LONG_PRESS_MS = 480;

export class Input {
  constructor(el, cam, handlers) {
    this.el = el;
    this.cam = cam;
    this.h = handlers;
    this.pointers = new Map();
    this.mode = null;
    this.longTimer = 0;
    this.lastPinch = null;
    el.addEventListener('pointerdown', e => this.down(e));
    el.addEventListener('pointermove', e => this.move(e));
    el.addEventListener('pointerup', e => this.up(e));
    el.addEventListener('pointercancel', e => this.cancel(e));
    el.addEventListener('pointerleave', e => {
      if (e.pointerType === 'mouse') this.h.hover?.(null);
    });
    el.addEventListener('wheel', e => this.wheel(e), { passive: false });
    el.addEventListener('contextmenu', e => e.preventDefault());
  }

  local(e) {
    const r = this.el.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }

  down(e) {
    this.el.setPointerCapture?.(e.pointerId);
    const [sx, sy] = this.local(e);
    this.pointers.set(e.pointerId, { sx, sy, x0: sx, y0: sy, t0: performance.now(), type: e.pointerType, button: e.button });
    if (this.pointers.size === 1) {
      this.mode = 'press';
      clearTimeout(this.longTimer);
      if (e.button === 2) {
        this.mode = 'pan';
        return;
      }
      this.longTimer = setTimeout(() => {
        if (this.mode !== 'press') return;
        this.mode = 'done';
        const [wx, wy] = this.cam.toWorld(sx, sy);
        this.h.longPress?.(sx, sy, wx, wy, e.pointerType);
      }, LONG_PRESS_MS);
    } else if (this.pointers.size === 2) {
      clearTimeout(this.longTimer);
      if (this.mode === 'drag') this.h.dragCancel?.();
      this.mode = 'pinch';
      this.lastPinch = this.pinchState();
    }
  }

  pinchState() {
    const [a, b] = [...this.pointers.values()];
    return { cx: (a.sx + b.sx) / 2, cy: (a.sy + b.sy) / 2, d: Math.hypot(a.sx - b.sx, a.sy - b.sy) || 1 };
  }

  move(e) {
    const [sx, sy] = this.local(e);
    const p = this.pointers.get(e.pointerId);
    if (!p) {
      if (e.pointerType === 'mouse') {
        const [wx, wy] = this.cam.toWorld(sx, sy);
        this.h.hover?.(sx, sy, wx, wy);
      }
      return;
    }
    const dx = sx - p.sx,
      dy = sy - p.sy;
    p.sx = sx;
    p.sy = sy;
    if (this.mode === 'pinch' && this.pointers.size >= 2) {
      const s = this.pinchState(),
        l = this.lastPinch;
      this.cam.panBy(s.cx - l.cx, s.cy - l.cy, true);
      this.cam.zoomAt(s.cx, s.cy, s.d / l.d, true);
      this.lastPinch = s;
      return;
    }
    if (this.mode === 'press' && Math.hypot(sx - p.x0, sy - p.y0) > TAP_SLOP) {
      clearTimeout(this.longTimer);
      const [wx, wy] = this.cam.toWorld(p.x0, p.y0);
      this.mode = this.h.dragStart?.(wx, wy, p.type) ? 'drag' : 'pan';
    }
    if (this.mode === 'pan') this.cam.panBy(dx, dy, true);
    else if (this.mode === 'drag') {
      const [wx, wy] = this.cam.toWorld(sx, sy);
      this.h.dragMove?.(wx, wy);
    }
    if (e.pointerType === 'mouse' && this.mode !== 'pan') {
      const [wx, wy] = this.cam.toWorld(sx, sy);
      this.h.hover?.(sx, sy, wx, wy);
    }
  }

  up(e) {
    const p = this.pointers.get(e.pointerId);
    this.pointers.delete(e.pointerId);
    clearTimeout(this.longTimer);
    if (!p) return;
    const [sx, sy] = this.local(e);
    if (this.mode === 'press') {
      const [wx, wy] = this.cam.toWorld(sx, sy);
      if (p.button === 2) this.h.longPress?.(sx, sy, wx, wy, 'mouse');
      else this.h.tap?.(sx, sy, wx, wy, p.type);
    } else if (this.mode === 'drag') {
      const [wx, wy] = this.cam.toWorld(sx, sy);
      this.h.dragEnd?.(wx, wy);
    } else if (this.mode === 'pan' && p.button === 2 && Math.hypot(sx - p.x0, sy - p.y0) < TAP_SLOP) {
      const [wx, wy] = this.cam.toWorld(sx, sy);
      this.h.longPress?.(sx, sy, wx, wy, 'mouse');
    }
    if (this.pointers.size === 0) this.mode = null;
    else if (this.pointers.size === 1) this.mode = 'pan';
  }

  cancel(e) {
    this.pointers.delete(e.pointerId);
    clearTimeout(this.longTimer);
    if (this.mode === 'drag') this.h.dragCancel?.();
    if (this.pointers.size === 0) this.mode = null;
  }

  wheel(e) {
    e.preventDefault();
    const [sx, sy] = this.local(e);
    const f = Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0018));
    this.cam.zoomAt(sx, sy, f, false);
  }
}
