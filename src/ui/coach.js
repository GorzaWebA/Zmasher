import { h } from './dom.js';
import { t } from '../i18n/i18n.js';
import { audio } from '../audio/audio.js';
import { distToSeg } from '../core/geom.js';
import { streetPaths, pathTo } from '../game/autoplan.js';
import { K } from '../sim/sim.js';

// The exercise: an instructor's slip that walks a new officer through one small night. Each step says one
// thing, points at the button or the spot on the plan it means, and waits until it has been done. Steps that
// need explaining mid-run pause the night and wait for "Carry on".
export class Coach {
  constructor(screen) {
    this.screen = screen;
    this.session = screen.session;
    this.i = -1;
    this.steps = this.build();
    this.paused = false;
    this.spots = {};
    this.findCrowd();
  }

  // The biggest crowd away from the outbreak, and the nearest building there that takes a shelter.
  findCrowd() {
    const s = this.session,
      g = s.ghosts,
      G = 60,
      cols = Math.ceil(s.map.w / G);
    const dens = new Map();
    for (let i = 0; i < g.length; i += 2) {
      const k = Math.floor(g[i + 1] / G) * cols + Math.floor(g[i] / G);
      dens.set(k, (dens.get(k) || 0) + 1);
    }
    const far = k => s.outbreaks.every(o => Math.hypot(((k % cols) + 0.5) * G - o.x, (Math.floor(k / cols) + 0.5) * G - o.y) > 160);
    const [top] = [...dens].sort((a, b) => b[1] - a[1]).filter(([k]) => far(k));
    if (!top) return;
    const cx = ((top[0] % cols) + 0.5) * G,
      cy = (Math.floor(top[0] / cols) + 0.5) * G;
    this.spots.crowd = { x: cx, y: cy, r: 46 };
    for (let r = 0; r < 60; r += 6)
      for (let a = 0; a < 6.28; a += 0.5) {
        const snap = s.preview('shelter', cx + Math.cos(a) * r, cy + Math.sin(a) * r);
        if (snap.ok) {
          this.spots.shelter = { x: snap.x, y: snap.y, r: 26 };
          return;
        }
      }
  }

  shelters() {
    return this.session.placements.filter(p => p.type === 'shelter');
  }
  // A shelter counts when people are standing round it, which is the point of the step.
  goodShelter() {
    const g = this.session.ghosts;
    return this.shelters().find(p => {
      let near = 0;
      for (let i = 0; i < g.length; i += 2) if (Math.hypot(g[i] - p.x, g[i + 1] - p.y) < 70) near++;
      return near >= 6;
    });
  }
  target() {
    const o = this.session.outbreaks[0],
      sh = this.goodShelter() || this.shelters()[0];
    return { o, sh };
  }
  postSpot() {
    const { o, sh } = this.target();
    if (!o || !sh) return null;
    return { x: (o.x + (sh.doorX ?? sh.x)) / 2, y: (o.y + (sh.doorY ?? sh.y)) / 2, r: 40 };
  }
  closureSpot() {
    if (this.spots.closure) return this.spots.closure;
    const { o, sh } = this.target();
    if (!o || !sh) return null;
    const s = this.session;
    const path = pathTo(s.grid, streetPaths(s.grid, o.x, o.y), sh.doorX ?? sh.x, sh.doorY ?? sh.y);
    if (!path || path.length < 8) return null;
    // The narrowest closable point on the route, as near the middle as the streets allow (main roads are too wide).
    const n = path.length / 2;
    const order = [...Array(n).keys()].filter(k => k > n * 0.15 && k < n * 0.9).sort((a, b) => Math.abs(a - n / 2) - Math.abs(b - n / 2));
    // A spot only counts if a tap anywhere near it works, not just at one exact point.
    const solid = (x, y) =>
      [
        [0, 0],
        [5, 0],
        [-5, 0],
        [0, 5],
        [0, -5],
        [4, 4],
        [-4, -4],
        [4, -4],
        [-4, 4],
      ].every(([dx, dy]) => s.preview('barricade', x + dx, y + dy).ok);
    for (const k of order)
      if (solid(path[k * 2], path[k * 2 + 1])) return (this.spots.closure = { x: path[k * 2], y: path[k * 2 + 1], r: 16 });
    return null;
  }
  // Where the cases are thickest right now, for the bomber.
  caseCluster() {
    const sim = this.session.sim;
    if (!sim) return null;
    const pts = [];
    for (let i = 0; i < sim.n; i++) if (sim.kind[i] === K.CASE) pts.push([sim.x[i], sim.y[i]]);
    let best = null,
      most = 0;
    for (const [x, y] of pts) {
      const n = pts.filter(([u, v]) => (u - x) ** 2 + (v - y) ** 2 < 45 * 45).length;
      if (n > most) [most, best] = [n, { x, y, r: 48 }];
    }
    return best;
  }
  lowPass() {
    return this.session.sim?.abilities[0]?.lowpass;
  }

  build() {
    const s = this.session,
      scr = this.screen;
    const placed = type => s.placements.some(p => p.type === type);
    const run = () => s.phase === 'run';
    return [
      { id: 'hello', next: true },
      {
        id: 'rings',
        mark: () => s.outbreaks[0] && { ...s.outbreaks[0], r: 50 },
        done: () => this.saw.site,
        params: () => ({ n: s.outbreaks[0]?.count, street: s.outbreaks[0]?.street }),
      },
      { id: 'crowd', next: true, mark: () => this.spots.crowd },
      { id: 'pickShelter', el: () => scr.toolEls?.shelter, done: () => scr.tool === 'shelter' || placed('shelter') },
      {
        id: 'placeShelter',
        mark: () => this.spots.shelter || this.spots.crowd,
        done: () => !!this.goodShelter(),
        hint: () => (placed('shelter') ? t('ex.wrongShelter') : ''),
      },
      { id: 'pickPost', el: () => scr.toolEls?.wardens, done: () => scr.tool === 'wardens' || placed('wardens') },
      {
        id: 'placePost',
        mark: () => this.postSpot(),
        done: () => {
          const { o, sh } = this.target();
          return (
            !!(o && sh) &&
            s.placements.some(p => p.type === 'wardens' && distToSeg(p.x, p.y, o.x, o.y, sh.doorX ?? sh.x, sh.doorY ?? sh.y) < 60)
          );
        },
        hint: () => (placed('wardens') ? t('ex.wrongPost') : ''),
      },
      {
        id: 'pickBlock',
        el: () => scr.toolEls?.barricade,
        done: () => scr.tool === 'barricade' || scr.tool === 'gate' || placed('barricade') || placed('gate'),
      },
      { id: 'placeBlock', mark: () => this.closureSpot(), done: () => placed('barricade') || placed('gate') },
      { id: 'alloc', next: true, el: () => scr.els.alloc },
      { id: 'siren', el: () => scr.els.go, done: run },
      { id: 'believe', run: true, when: () => s.sim.time > 3, pause: true },
      { id: 'infection', run: true, when: () => s.sim.stats.infected > 0, skipIf: () => s.sim.time > 50, pause: true },
      {
        id: 'pickLowPass',
        run: true,
        when: () => this.lowPass()?.cd <= 0 && s.sim.counts().z >= 3,
        skipIf: () => !this.lowPass() || this.lowPass().charges <= 0 || this.saw['callin:lowpass'],
        el: () => scr.toolEls?.lowpass,
        done: () => scr.tool === 'lowpass',
        pause: true,
        resumeOnDone: false,
      },
      {
        id: 'dragLowPass',
        run: true,
        mark: () => this.caseCluster(),
        done: () => this.saw['callin:lowpass'] || (this.lowPass()?.charges ?? 1) <= 0,
      },
      { id: 'drop', run: true, next: true, el: () => scr.toolEls?.drop },
      { id: 'speed', run: true, next: true, el: () => scr.els.speed },
      { id: 'yours', run: true, next: true, last: true },
    ];
  }

  mount(root) {
    this.saw = {};
    this.text = h('p');
    this.hintEl = h('p.hint');
    this.count = h('span.count');
    this.acts = h('div.acts');
    this.el = h(
      'aside.coach',
      { role: 'dialog', 'aria-live': 'polite', 'aria-label': t('ex.title') },
      h('header', null, h('b', null, t('ex.title')), this.count),
      this.text,
      this.hintEl,
      this.acts,
    );
    this.ring = h('div.coach-ring', { 'aria-hidden': 'true' });
    root.append(this.el, this.ring);
    this.go(0);
  }
  unmount() {
    this.el?.remove();
    this.ring?.remove();
  }
  event(name) {
    if (this.saw) this.saw[name] = true;
  }

  go(i) {
    this.i = i;
    const step = this.steps[i];
    if (!step) return this.close();
    this.shown = false;
    this.el.hidden = true;
    this.ring.hidden = true;
  }
  show(step) {
    this.shown = true;
    this.el.hidden = false;
    const runSteps = this.steps.length;
    this.count.textContent = t('ex.step', { n: this.i + 1, total: runSteps });
    this.text.textContent = t('ex.' + step.id, step.params?.() || {});
    this.acts.replaceChildren();
    // A step that waits for an action has no button to skip past it; only explanations get one.
    if (step.next || (step.pause && !step.done))
      this.acts.append(
        h(
          'button.btn.primary',
          { type: 'button', onclick: () => this.advance() },
          step.last ? t('ex.ok') : step.pause ? t('ex.carry') : t('ex.next'),
        ),
      );
    this.acts.append(h('button.btn.ghost', { type: 'button', onclick: () => this.close() }, t('ex.skip')));
    if (step.pause && this.session.phase === 'run') {
      this.resumeTo = this.session.speedIndex || 2;
      this.screen.setSpeed(0);
      this.paused = true;
    }
    audio.ui('page');
    // Bring a marked spot into view, inside the part of the screen the panels leave open.
    const m = step.mark?.();
    if (m) {
      const cam = this.screen.app.renderer.cam;
      const [sx, sy] = cam.toScreen(m.x, m.y);
      const f = cam.insets.focus || cam.insets;
      if (sx < (f.left || 0) + 40 || sx > cam.w - (f.right || 0) - 40 || sy < (f.top || 0) + 40 || sy > cam.h - (f.bottom || 0) - 40)
        cam.focus(m.x, m.y);
    }
  }
  advance() {
    const step = this.steps[this.i];
    if (this.paused && step.resumeOnDone !== false) {
      this.screen.setSpeed(this.resumeTo || 2);
      this.paused = false;
    }
    if (this.holdResume) {
      this.screen.setSpeed(this.holdResume);
      this.holdResume = 0;
    }
    if (step.last) return this.close();
    this.go(this.i + 1);
  }
  close() {
    if (this.paused || this.holdResume) this.screen.setSpeed(this.holdResume || this.resumeTo || 2);
    this.paused = false;
    this.holdResume = 0;
    this.unmount();
    this.done = true;
    this.session.exerciseDone = true;
    this.screen.coach = null;
  }

  // Called every frame by the game screen; returns the spot to mark on the plan, if any.
  frame() {
    if (this.done) return null;
    const s = this.session;
    let step = this.steps[this.i];
    if (!step) return null;
    // Sounding the siren early skips whatever planning steps are left.
    if (s.phase === 'run' && !step.run) {
      this.go(this.steps.findIndex(x => x.run));
      step = this.steps[this.i];
    }
    if (s.phase === 'run' && s.sim.state !== 'running') {
      this.close();
      return null;
    }
    if (step.skipIf?.()) {
      this.go(this.i + 1);
      return null;
    }
    if (!this.shown) {
      if (step.when && !step.when()) return null;
      this.show(step);
    }
    if (step.done?.()) {
      // Picking the bomber keeps the night paused for aiming; it resumes once the call-in has gone out.
      if (this.paused && step.resumeOnDone === false) {
        this.paused = false;
        this.holdResume = this.resumeTo || 2;
        this.go(this.i + 1);
        return null;
      }
      this.advance();
      return null;
    }
    const hint = step.hint?.() || '';
    if (this.hintEl.textContent !== hint) this.hintEl.textContent = hint;
    this.place(step);
    return step.mark?.() || null;
  }

  place(step) {
    const target = step.el?.();
    if (target && target.isConnected) {
      const r = target.getBoundingClientRect();
      Object.assign(this.ring.style, {
        left: r.left - 5 + 'px',
        top: r.top - 5 + 'px',
        width: r.width + 10 + 'px',
        height: r.height + 10 + 'px',
      });
      this.ring.hidden = false;
    } else this.ring.hidden = true;
    const scr = this.screen;
    if (scr.layout === 'wide') {
      const b = scr.els.threat?.getBoundingClientRect();
      if (b) this.el.style.top = Math.round(b.bottom + 12) + 'px';
    }
  }
}
