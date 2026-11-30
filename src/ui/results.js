import { h, button, dismiss, bandMarks, ui, pct } from './dom.js';
import { t, fmt, clock, gridRef } from '../i18n/i18n.js';
import { PAL, TINT } from '../render/palette.js';
import { audio } from '../audio/audio.js';
import { bandFor, STANDARD } from '../game/campaign.js';
import { realBreak } from '../game/session.js';
import { recordResult, load, save } from '../game/save.js';
import { endNight } from '../game/watch.js';
import { evaluate } from '../game/achievements.js';
import { symbolSVG } from '../render/symbols.js';

// The after-action report: a carbon form with the stamp, the numbers, a timeline to scrub, and where it broke.
export class ResultsScreen {
  constructor(app, session) {
    this.app = app;
    this.session = session;
    this.sim = session.sim;
    this.scrubT = this.sim.time;
    this.playing = false;
  }

  mount() {
    const s = this.session,
      sim = this.sim,
      r = sim.result;
    const band = bandFor(r);
    // A night on watch is settled on the county page, once: it keeps no records of its own.
    const rec =
      s.key && !s.watch
        ? recordResult(s.key, r, band, { mutators: s.mutators, coop: s.coop })
        : { pointsGained: 0, newBest: false, prevBest: 0 };
    if (s.watch && !s.watchSettled) {
      const w = load().watch;
      if (w && !w.over && w.seed === s.watch.seed && w.night === s.watch.night) {
        endNight(w, s.watch.townId, { won: r.state === 'won', band });
        save();
      }
      s.watchSettled = true;
    }
    // The exercise counts for nothing, records included.
    const fresh = s.exercise
      ? []
      : evaluate({ result: r, band, mission: s.mission, mutators: s.mutators, coop: s.coop, custom: s.custom, sim });
    const won = r.state === 'won';
    this.bp = realBreak(sim);
    const spent = r.stats.spent.reduce((a, b) => a + b, 0),
      budget = sim.budget.reduce((a, b) => a + b, 0);
    const box = (label, value, cls = '') => h(`div.box${cls ? '.' + cls : ''}`, null, h('span', null, label), h('b', null, value));
    const boxes = h(
      'div.boxes',
      null,
      box(t('res.accounted'), `${t('res.ofpop', { n: fmt(r.survivors), pop: fmt(r.population) })}, ${pct(r.rate)}`, 'w6.headline'),
      box(t('res.sheltered'), fmt(r.sheltered)),
      box(t('res.infected'), fmt(r.stats.infected)),
      box(t('res.ownfire'), fmt(r.ownFire)),
      box(t('res.killed'), fmt(r.stats.killedZ)),
      box(t('res.bridges'), fmt(r.stats.bridgesLost)),
      box(t('res.time'), clock(r.time)),
      box(t('res.spent'), `${fmt(spent)} / ${fmt(budget)}`, 'w3'),
      won ? box(t('res.score'), fmt(r.score), 'w3.headline') : box(t('res.score'), t('res.noScore'), 'w3'),
    );
    const reason = h(
      'p.mono',
      { style: { margin: '0 0 10px' } },
      t('res.reason.' + r.reason, { n: Math.round((s.mission.failBelow ?? 0.35) * 100) }),
    );
    const extras = [];
    if (won) {
      extras.push(
        h(
          'p',
          { class: 'row', style: { margin: '0 0 6px' } },
          h('span.label', null, t('res.band')),
          bandMarks(band),
          h('b', null, t('band.' + band)),
        ),
      );
      if (band < 3) {
        const roofed = Math.ceil(r.population * STANDARD.roofed);
        const short =
          r.rate < STANDARD.commended
            ? t('res.shortAlive', { n: Math.ceil(r.population * STANDARD.commended) - r.survivors })
            : t('res.shortRoof', { n: roofed - r.sheltered, need: roofed });
        extras.push(h('p.mono', { style: { margin: '0 0 6px' } }, short));
      }
      const lines = [];
      if (rec.newBest && rec.prevBest) lines.push(t('res.newBest'));
      else if (rec.prevBest) lines.push(t('res.best', { n: fmt(rec.prevBest) }));
      if (sim.scoreMul !== 1) lines.push(t('res.mutators', { mul: sim.scoreMul }));
      if (rec.pointsGained) lines.push(t('res.points', { n: rec.pointsGained }));
      if (lines.length) extras.push(h('p.mono', { style: { margin: '0 0 10px' } }, lines.join(' ')));
    }
    if (fresh.length)
      extras.push(
        h(
          'div.noted',
          null,
          h('b', null, t('res.noted')),
          fresh.map(id =>
            h('p', null, h('b', { style: { display: 'inline', color: 'var(--ink)' } }, t('ach.' + id)), ': ', t('achd.' + id)),
          ),
        ),
      );
    const canvas = h('canvas.chart', { 'aria-label': t('res.timeline') });
    const legend = h(
      'div.legend',
      null,
      h('span', null, h('i', { style: { background: PAL.ink } }), t('res.lg.out')),
      h('span', null, h('i', { style: { background: PAL.safe } }), t('res.lg.safe')),
      h('span', null, h('i', { style: { background: PAL.infection } }), t('res.lg.cases')),
      h('span', null, h('i', { style: { background: PAL.graphite, height: '9px', width: '2px' } }), t('res.lg.event')),
    );
    const slider = h('input', {
      type: 'range',
      min: 0,
      max: Math.round(sim.time * 10),
      value: Math.round(sim.time * 10),
      'aria-label': t('res.timeline'),
    });
    slider.addEventListener('input', () => {
      this.playing = false;
      this.setT(slider.value / 10);
    });
    const playBtn = button(h('span', { html: symbolSVG('speedPlay') }), () => this.togglePlay(), { cls: 'icon-btn' });
    playBtn.setAttribute('aria-label', t('res.play'));
    const tLabel = h('span.mono', { style: { minWidth: '48px', textAlign: 'right' } }, clock(sim.time));
    Object.assign(this, { slider, playBtn, tLabel, canvas });
    let broke;
    if (this.bp) {
      const line = t('res.brokeLine', {
        time: clock(this.bp.t),
        street: this.bp.street || gridRef(this.bp.x, this.bp.y),
        ref: gridRef(this.bp.x, this.bp.y),
        n: this.bp.count,
      });
      broke = h(
        'div.broke-at',
        null,
        h('b', null, t('res.broke')),
        line,
        h(
          'div',
          { style: { marginTop: '6px' } },
          button(t('res.show'), () => this.showBreak()),
        ),
      );
    } else {
      const held = sim.heldPoint();
      const line = !held
        ? t('res.noBreak')
        : held.kind === 'shelter'
          ? t('res.heldShelter', { name: held.name, n: held.n })
          : held.kind === 'callin'
            ? t('res.heldCallin', { unit: t('ab.' + held.type), n: held.n })
            : t('res.heldPost', { unit: t('unit.' + held.type), street: held.street || gridRef(held.x, held.y), n: held.n });
      broke = h('div.broke-at.held', null, h('b', null, t('res.held')), line);
    }

    const next = this.app.nextCityIndex(s);
    const acts = [];
    if (s.watch) {
      extras.unshift(h('p.exercise-end', null, t('res.watchNote')));
      acts.push(button(t('res.toCounty'), () => this.app.openWatch(), { cls: 'primary', key: 'N', sound: 'page' }));
    } else {
      if (s.exercise) {
        extras.unshift(h('p.exercise-end', null, t(won ? 'ex.won' : 'ex.lost')));
        acts.push(button(t('ex.toTarnholm'), () => this.app.openCity(0), { cls: 'primary', key: 'N', sound: 'page' }));
      } else if (won && next != null)
        acts.push(button(t('res.next'), () => this.app.openCity(next), { cls: 'primary', key: 'N', sound: 'page' }));
      acts.push(
        button(t('res.again'), () => this.app.restartRun(), { cls: won ? '' : 'primary', key: 'R', sound: 'page' }),
        button(t('res.replan'), () => this.app.replan(), { key: 'P', sound: 'page' }),
      );
      acts.push(button(t('res.files'), () => this.app.quitToFiles(), { cls: 'ghost', sound: 'page' }));
    }

    const el = h(
      'section.report.enter',
      { role: 'region', 'aria-label': t('res.title') },
      h('header.form-head', null, h('span', null, 'ZM-83/R'), h('b', null, `${t('res.title')}: ${s.map.name}`)),
      h(
        'div.form-body',
        null,
        h(`div.stamp.${won ? 'won' : 'lost'}`, null, t(won ? 'res.won' : 'res.lost')),
        reason,
        boxes,
        ...extras,
        h('h3.label', { style: { margin: '10px 0 4px' } }, t('res.timeline')),
        canvas,
        legend,
        h('div.scrub', null, playBtn, slider, tLabel),
        broke,
        h('div.row', null, acts),
      ),
    );
    ui().append(el);
    this.el = el;
    const cam = this.app.renderer.cam;
    const portrait = innerWidth <= 560 && innerHeight > innerWidth;
    cam.insets = portrait
      ? { top: 0, bottom: innerHeight * 0.6, left: 0, right: 0 }
      : { top: 0, bottom: 0, left: 0, right: Math.min(500, innerWidth * 0.56) + 20 };
    cam.fit(20);
    if (!this.app.reduced) cam.kick(0, 4);
    audio.stamp();
    this.setT(sim.time);
    requestAnimationFrame(() => this.drawChart());
    canvas.addEventListener('pointerdown', e => this.chartScrub(e));
    canvas.addEventListener('pointermove', e => {
      if (e.buttons) this.chartScrub(e);
    });
    this.onResize = () => this.drawChart();
    addEventListener('resize', this.onResize);
  }

  unmount() {
    removeEventListener('resize', this.onResize);
    dismiss(this.el);
  }

  chartScrub(e) {
    const r = this.canvas.getBoundingClientRect();
    this.playing = false;
    this.setT(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * this.sim.time);
  }

  setT(tm) {
    this.scrubT = Math.max(0, Math.min(this.sim.time, tm));
    this.slider.value = Math.round(this.scrubT * 10);
    this.tLabel.textContent = clock(this.scrubT);
    this.drawChart();
  }

  togglePlay() {
    this.playing = !this.playing;
    if (this.playing && this.scrubT >= this.sim.time - 0.5) this.scrubT = 0;
    this.playBtn.innerHTML = symbolSVG(this.playing ? 'speedPause' : 'speedPlay');
  }

  showBreak() {
    this.setT(Math.max(0, this.bp.t - 4));
    const cam = this.app.renderer.cam;
    cam.focus(this.bp.x, this.bp.y, Math.max(cam.zoom, cam.minZoom * 2.2));
    this.playing = true;
    this.playBtn.innerHTML = symbolSVG('speedPause');
  }

  drawChart() {
    const c = this.canvas;
    if (!c?.isConnected) return;
    const dpr = Math.min(2, devicePixelRatio || 1);
    const w = c.clientWidth,
      hh = c.clientHeight;
    if (!w) return;
    c.width = w * dpr;
    c.height = hh * dpr;
    const g = c.getContext('2d');
    g.scale(dpr, dpr);
    g.fillStyle = PAL.paper;
    g.fillRect(0, 0, w, hh);
    const tl = this.sim.timeline,
      T = Math.max(1, this.sim.time);
    const N = Math.max(...tl.map(p => p.civ + p.sheltered + p.z), 1);
    const pad = 6,
      ch = hh - 22;
    const X = tm => pad + (tm / T) * (w - pad * 2);
    g.strokeStyle = PAL.graphite;
    g.globalAlpha = TINT.light;
    g.lineWidth = 1;
    g.beginPath();
    for (let m = 60; m < T; m += 60) {
      g.moveTo(X(m), 4);
      g.lineTo(X(m), ch);
    }
    g.stroke();
    g.globalAlpha = 1;
    g.font = '12px "Courier Prime", monospace';
    g.fillStyle = PAL.graphite;
    for (let m = 60; m < T; m += 60) g.fillText(`${m / 60}m`, X(m) + 2, ch - 3);
    const line = (key, color) => {
      g.beginPath();
      tl.forEach((p, i) => {
        const x = X(p.t),
          y = 4 + (1 - p[key] / N) * (ch - 8);
        if (i) g.lineTo(x, y);
        else g.moveTo(x, y);
      });
      g.strokeStyle = color;
      g.lineWidth = 2;
      g.stroke();
    };
    line('civ', PAL.ink);
    line('sheltered', PAL.safe);
    line('z', PAL.infection);
    for (const e of this.sim.log) {
      if (e.level !== 'bad' && e.level !== 'warn') continue;
      g.fillStyle = e.level === 'bad' ? PAL.infection : PAL.graphite;
      g.fillRect(X(e.t) - 1, ch + 4, 2, 12);
    }
    g.fillStyle = PAL.ink;
    g.fillRect(0, ch, w, 1.5);
    const px = X(this.scrubT);
    g.fillStyle = PAL.marker;
    g.fillRect(px - 2, 0, 4, hh);
    g.fillStyle = PAL.ink;
    g.fillRect(px - 0.75, 0, 1.5, hh);
  }

  frame(dt) {
    if (this.playing) {
      this.setT(this.scrubT + dt * 8);
      if (this.scrubT >= this.sim.time) {
        this.playing = false;
        this.playBtn.innerHTML = symbolSVG('speedPlay');
      }
    }
    let snap = this.sim.snapshots[0];
    for (const sn of this.sim.snapshots) {
      if (sn.t <= this.scrubT + 0.01) snap = sn;
      else break;
    }
    const bp = this.bp && Math.abs(this.scrubT - this.bp.t) < 30 ? { ...this.bp, text: `${t('res.broke')}, ${clock(this.bp.t)}` } : null;
    return {
      units: this.sim.units.map((u, i) => ({ ...u, alive: snap?.units ? snap.units[i] : u.alive })),
      corridors: this.sim.corridors,
      holds: this.sim.holds,
      replay: { snapshot: snap, infections: this.sim.infectionPoints, t: this.scrubT, breakPoint: bp },
    };
  }

  key(e) {
    const k = e.key;
    if (this.session.watch) {
      if (k === 'n' || k === 'N' || k === 'Escape') this.app.openWatch();
      else if (k === ' ') {
        e.preventDefault();
        this.togglePlay();
      }
      return;
    }
    if (k === 'r' || k === 'R') this.app.restartRun();
    else if (k === 'p' || k === 'P') this.app.replan();
    else if (
      (k === 'n' || k === 'N') &&
      (this.sim.state === 'won' || this.session.exercise) &&
      this.app.nextCityIndex(this.session) != null
    )
      this.app.openCity(this.app.nextCityIndex(this.session));
    else if (k === ' ') {
      e.preventDefault();
      this.togglePlay();
    } else if (k === 'Escape') this.app.quitToFiles();
  }
}
