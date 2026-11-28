import { h, sheet, button, toast, dismiss, bandMarks, ui } from './dom.js';
import { t, fmt, clock, gridRef } from '../i18n/i18n.js';
import { PAL } from '../render/palette.js';
import { audio } from '../audio/audio.js';
import { bandFor } from '../game/campaign.js';
import { recordResult, load } from '../game/save.js';
import { evaluate } from '../game/achievements.js';
import { symbolSVG } from '../render/symbols.js';

// The after-action report: the stamp, the numbers, a timeline you can scrub, and where the plan broke.
export class ResultsScreen {
  constructor(app, session) {
    this.app = app; this.s = session;
    this.sim = session.sim;
    this.scrubT = this.sim.time;
    this.playing = false;
  }

  mount() {
    const s = this.s, sim = this.sim, r = sim.result;
    const band = bandFor(r, s.mission);
    const rec = s.key ? recordResult(s.key, r, band, { mutators: s.mutators, coop: s.coop }) : { pointsGained: 0, newBest: false, prevBest: 0 };
    const fresh = evaluate({ result: r, band, mission: s.mission, mutators: s.mutators, coop: s.coop, custom: s.custom });
    this.bp = sim.breakPoint();
    const won = r.state === 'won';
    const pop = r.population;
    const stamp = h(`div.stamp.${won ? 'won' : 'lost'}`, null, t(won ? 'res.won' : 'res.lost'));
    const reason = h('p', { style: { margin: '0 0 16px', fontFamily: 'var(--f-mono)' } }, t('res.reason.' + r.reason, { n: Math.round((s.mission.failBelow ?? 0.35) * 100) }));
    const rows = [
      ['key', t('res.accounted'), `${t('res.ofpop', { n: fmt(r.survivors), pop: fmt(pop) })} · ${Math.round(r.rate * 100)}%`],
      ['', t('res.sheltered'), fmt(r.sheltered)],
      ['', t('res.infected'), fmt(r.stats.infected)],
      ['', t('res.ownfire'), fmt(r.ownFire)],
      r.stats.drowned ? ['', t('res.drowned'), fmt(r.stats.drowned)] : null,
      ['', t('res.killed'), fmt(r.stats.killedZ)],
      r.stats.bridgesLost ? ['', t('res.bridges'), fmt(r.stats.bridgesLost)] : null,
      ['', t('res.spent'), `${fmt(r.stats.spent.reduce((a, b) => a + b, 0))} / ${fmt(sim.budget.reduce((a, b) => a + b, 0))}`],
      ['', t('res.time'), clock(r.time)],
      won ? ['key', t('res.score'), fmt(r.score)] : null,
    ].filter(Boolean);
    const table = h('table', null, h('tbody', null, rows.map(([cls, a, b]) => h(`tr${cls ? '.' + cls : ''}`, null, h('td.lbl', null, a), h('td', null, b)))));
    const extras = [];
    if (won) {
      extras.push(h('p', { style: { margin: '0 0 6px', display: 'flex', gap: '10px', alignItems: 'center' } }, h('span.micro', null, t('res.band')), bandMarks(band), h('b', null, t('band.' + band))));
      if (rec.newBest && rec.prevBest) extras.push(h('p.mono', { style: { margin: '0 0 6px' } }, t('res.newBest')));
      else if (rec.prevBest) extras.push(h('p.mono', { style: { margin: '0 0 6px', color: 'var(--graphite)' } }, t('res.best', { n: fmt(rec.prevBest) })));
      if (sim.scoreMul !== 1) extras.push(h('p.mono', { style: { margin: '0 0 6px' } }, t('res.mutators', { mul: sim.scoreMul })));
      if (rec.pointsGained) extras.push(h('p.mono', { style: { margin: '0 0 6px' } }, t('res.points', { n: rec.pointsGained })));
    }
    const canvas = h('canvas.chart', { 'aria-label': t('res.timeline') });
    const legend = h('div.legend', null,
      h('span', null, h('i', { style: { background: PAL.ink } }), t('res.lg.out')),
      h('span', null, h('i', { style: { background: PAL.safe } }), t('res.lg.safe')),
      h('span', null, h('i', { style: { background: PAL.infection } }), t('res.lg.cases')),
      h('span', null, h('i', { style: { background: PAL.graphite, height: '9px', width: '2px' } }), t('res.lg.event')));
    const slider = h('input', { type: 'range', min: 0, max: Math.round(sim.time * 10), value: Math.round(sim.time * 10), 'aria-label': t('res.timeline') });
    slider.addEventListener('input', () => { this.playing = false; this.setT(slider.value / 10); });
    const playBtn = button(h('span', { html: symbolSVG('speedPlay') }), () => this.togglePlay(), { cls: 'icon-btn' });
    playBtn.setAttribute('aria-label', t('res.play'));
    const tLabel = h('span.mono', { style: { minWidth: '48px', textAlign: 'right' } }, clock(sim.time));
    this.slider = slider; this.playBtn = playBtn; this.tLabel = tLabel; this.canvas = canvas;
    let broke;
    const early = this.bp && this.bp.t > 45;
    if (this.bp && (early || !won)) {
      const line = t('res.brokeLine', { time: clock(this.bp.t), street: this.bp.street || gridRef(this.bp.x, this.bp.y), ref: gridRef(this.bp.x, this.bp.y), n: this.bp.count });
      broke = h('div.broke-at', null, h('b', null, t('res.broke')), line, h('div', { style: { marginTop: '6px' } }, button(t('res.show'), () => this.showBreak())));
    } else broke = h('div.broke-at', { style: { borderColor: 'var(--safe)' } }, h('b', { style: { color: 'var(--safe)' } }, t('res.broke')), t('res.noBreak'));

    const acts = [button(t('res.again'), () => this.app.restartRun(), { cls: won ? '' : 'primary', key: 'R' }), button(t('res.replan'), () => this.app.replan(), { key: 'P' })];
    const next = this.app.nextCityIndex(this.s);
    if (won && next != null) acts.push(button(t('res.next'), () => this.app.openCity(next), { cls: 'primary', key: 'N' }));
    acts.push(button(t('res.files'), () => this.app.quitToFiles(), { cls: 'ghost' }));

    const el = sheet({ cls: 'report', sec: '§5', title: `${t('res.title')} · ${s.map.name}`, body: [
      stamp, reason, table, ...extras, h('h3.micro', { style: { margin: '10px 0 4px' } }, t('res.timeline')), canvas, legend,
      h('div.scrub', null, playBtn, slider, tLabel), broke, h('div.row', null, acts),
    ] });
    ui().append(el);
    this.el = el;
    const cam = this.app.renderer.cam;
    cam.insets = innerWidth < 900 ? { top: 0, bottom: innerHeight * 0.55, left: 0, right: 0 } : { top: 0, bottom: 0, left: 0, right: Math.min(480, innerWidth * 0.46) + 20 };
    cam.fit(30);
    if (!this.app.reduced) cam.kick(0, 4);
    audio.stamp();
    this.setT(sim.time);
    requestAnimationFrame(() => this.drawChart());
    canvas.addEventListener('pointerdown', e => this.chartScrub(e));
    canvas.addEventListener('pointermove', e => { if (e.buttons) this.chartScrub(e); });
    for (const id of fresh) setTimeout(() => toast(t('res.ach', { name: t('ach.' + id) }), { level: 'good', sub: t('achd.' + id), ms: 4200 }), 900);
    this.onResize = () => this.drawChart();
    addEventListener('resize', this.onResize);
  }

  unmount() { removeEventListener('resize', this.onResize); dismiss(this.el); }

  chartScrub(e) {
    const r = this.canvas.getBoundingClientRect();
    const k = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    this.playing = false;
    this.setT(k * this.sim.time);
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
    this.playing = false;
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
    const w = c.clientWidth, hh = c.clientHeight;
    if (!w) return;
    c.width = w * dpr; c.height = hh * dpr;
    const g = c.getContext('2d');
    g.scale(dpr, dpr);
    g.fillStyle = PAL.paper; g.fillRect(0, 0, w, hh);
    const tl = this.sim.timeline, T = Math.max(1, this.sim.time), N = this.sim.n;
    const pad = 6, ch = hh - 22;
    g.strokeStyle = 'rgba(110,104,91,.35)'; g.lineWidth = 1;
    g.beginPath();
    for (let m = 60; m < T; m += 60) { const x = pad + (m / T) * (w - pad * 2); g.moveTo(x, 4); g.lineTo(x, ch); }
    g.stroke();
    g.font = '10px "Courier Prime", monospace'; g.fillStyle = PAL.graphite;
    for (let m = 60; m < T; m += 60) g.fillText(String(m / 60), pad + (m / T) * (w - pad * 2) + 2, ch - 3);
    const line = (key, color, width = 2) => {
      g.beginPath();
      tl.forEach((p, i) => {
        const x = pad + (p.t / T) * (w - pad * 2), y = 4 + (1 - p[key] / N) * (ch - 8);
        if (i) g.lineTo(x, y); else g.moveTo(x, y);
      });
      g.strokeStyle = color; g.lineWidth = width; g.stroke();
    };
    line('civ', PAL.ink); line('sheltered', PAL.safe); line('z', PAL.infection);
    for (const e of this.sim.log) {
      if (e.level !== 'bad' && e.level !== 'warn') continue;
      const x = pad + (e.t / T) * (w - pad * 2);
      g.fillStyle = e.level === 'bad' ? PAL.infection : PAL.graphite;
      g.fillRect(x - 1, ch + 4, 2, 12);
    }
    g.fillStyle = PAL.ink; g.fillRect(0, ch, w, 1.5);
    const px = pad + (this.scrubT / T) * (w - pad * 2);
    g.fillStyle = PAL.marker; g.fillRect(px - 2, 0, 4, hh);
    g.fillStyle = PAL.ink; g.fillRect(px - 0.75, 0, 1.5, hh);
  }

  frame(dt) {
    if (this.playing) {
      this.setT(this.scrubT + dt * 8);
      if (this.scrubT >= this.sim.time) { this.playing = false; this.playBtn.innerHTML = symbolSVG('speedPlay'); }
    }
    const snaps = this.sim.snapshots;
    let snap = snaps[0];
    for (const s of snaps) { if (s.t <= this.scrubT + 0.01) snap = s; else break; }
    const bp = this.bp && { ...this.bp, text: `${t('res.broke')} · ${clock(this.bp.t)}` };
    return {
      units: this.sim.units.map((u, i) => ({ ...u, alive: snap?.units ? snap.units[i] : u.alive })),
      corridors: this.sim.corridors, holds: this.sim.holds,
      replay: { snapshot: snap, infections: this.sim.infectionPoints, t: this.scrubT, breakPoint: bp && Math.abs(this.scrubT - bp.t) < 30 ? bp : null },
    };
  }

  key(e) {
    if (e.key === 'r' || e.key === 'R') this.app.restartRun();
    else if (e.key === 'p' || e.key === 'P') this.app.replan();
    else if ((e.key === 'n' || e.key === 'N') && this.app.nextCityIndex(this.s) != null && this.sim.state === 'won') this.app.openCity(this.app.nextCityIndex(this.s));
    else if (e.key === ' ') { e.preventDefault(); this.togglePlay(); }
    else if (e.key === 'Escape') this.app.quitToFiles();
  }
}
export { load };
