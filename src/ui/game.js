import { h, sheet, button, toast, dismiss, typeInto, ui } from './dom.js';
import { symbolSVG } from '../render/symbols.js';
import { t, fmt, clock, gridRef } from '../i18n/i18n.js';
import { UNITS, ABILITIES, STEER, UNIT_ORDER, ABILITY_ORDER } from '../sim/defs.js';
import { K } from '../sim/sim.js';
import { SPEEDS } from '../game/session.js';
import { audio } from '../audio/audio.js';
import { distToSeg } from '../core/geom.js';

const UNIT_SEC = Object.fromEntries(UNIT_ORDER.map((u, i) => [u, `§2.${i + 1}`]));
const AB_SEC = Object.fromEntries(ABILITY_ORDER.map((a, i) => [a, `§4.${i + 1}`]));

// The in-game screen: planning and the run share one HUD so nothing jumps when the siren sounds.
export class GameScreen {
  constructor(app, session) {
    this.app = app; this.s = session;
    this.tool = null;
    this.selectedId = null;
    this.hover = null;
    this.pending = null;
    this.drawPts = null;
    this.aim = null;
    this.ended = false;
    this.logLines = [];
  }

  mount() {
    const root = ui();
    this.els = {};
    this.buildThreat(root);
    this.buildAlloc(root);
    this.buildTray(root);
    this.els.log = h('div.log', { 'aria-live': 'polite' });
    root.append(this.els.log);
    if (this.app.settings.fps) { this.els.fps = h('div.fps'); root.append(this.els.fps); }
    this.app.renderer.cam.insets = this.insets();
    this.app.renderer.cam.fit(30);
    this.refresh();
    if (this.s.coop && this.s.phase === 'plan') this.handover(0);
  }

  insets() {
    const portrait = innerWidth < 520;
    const short = innerHeight < 500;
    return { top: portrait ? 150 : short ? 0 : 20, bottom: portrait ? 76 + 58 : short ? 64 : 84, left: 0, right: 0 };
  }

  unmount() {
    for (const k of ['threat', 'alloc', 'tray', 'log', 'card', 'ctx', 'fps', 'paused']) if (this.els[k]) dismiss(this.els[k]);
  }

  // HUD -------------------------------------------------------------------------------------------

  buildThreat(root) {
    const name = this.s.map.name;
    const big = h('b.mono', null, '0');
    const label = h('span');
    const tally = h('div.tally');
    const bar = h('div.bar', { 'aria-hidden': 'true' }, h('i.b-out'), h('i.b-safe'), h('i.b-case'), h('i.b-lost'));
    const clk = h('div.clock', null, h('span', null, t('hud.dawn')), h('b'));
    const el = sheet({ cls: 'threat', sec: '§1', title: name, body: [h('div.big', null, big, label), tally, bar, clk] });
    root.append(el);
    Object.assign(this.els, { threat: el, big, bigLabel: label, tally, bar, clk });
  }

  buildAlloc(root) {
    const num = h('span.num.mono');
    const of = h('span.of');
    const officers = this.s.coop ? h('div.officers', null, [0, 1].map(i => h('button', { type: 'button', onclick: () => this.switchOfficer(i) }, t('hud.officer', { n: i ? 'II' : 'I' })))) : null;
    const speed = h('div.speed', { role: 'group', 'aria-label': t('hud.speed') }, SPEEDS.map((s, i) => h('button', {
      type: 'button', 'aria-label': s === 0 ? t('hud.paused') : `${s}x`, title: s === 0 ? 'Space' : `${s}x`,
      onclick: () => { audio.typebar(); this.setSpeed(i); },
    }, s === 0 ? h('span', { html: symbolSVG('speedPause') }) : `${s}×`)));
    const menuBtn = button(h('span', { html: symbolSVG('menu') }), () => this.openMenu(), { cls: 'icon-btn ghost', title: t('hud.menu') });
    menuBtn.setAttribute('aria-label', t('hud.menu'));
    const el = sheet({ cls: 'alloc', title: t('hud.allocation'), head: [menuBtn], body: [num, of, officers] });
    root.append(el);
    Object.assign(this.els, { alloc: el, num, of, officers, speed });
  }

  buildTray(root) {
    const scroll = h('div.tray-scroll');
    const end = h('div.tray-end');
    const tray = h('nav.tray', { 'aria-label': 'Tools' }, scroll, end);
    root.append(tray);
    Object.assign(this.els, { tray, scroll, end });
    this.fillTray();
  }

  fillTray() {
    const { scroll, end } = this.els;
    scroll.replaceChildren(); end.replaceChildren();
    this.toolEls = {};
    const s = this.s;
    scroll.append(h('div.tool-group', null, t('hud.steer')));
    for (const id of ['corridor', 'hold']) scroll.append(this.toolButton(id, id === 'corridor' ? 'C' : 'H'));
    if (s.phase === 'plan') {
      scroll.append(h('div.tool-group', null, t('hud.build')));
      for (const id of UNIT_ORDER) if (!s.mission.units || s.mission.units.includes(id)) scroll.append(this.toolButton(id, UNITS[id].key));
      const undo = button(h('span', { html: symbolSVG('undo') }), () => this.undo(), { cls: 'icon-btn', title: `${t('hud.undo')} (Ctrl+Z)` });
      const redo = button(h('span', { html: symbolSVG('redo') }), () => this.redo(), { cls: 'icon-btn', title: `${t('hud.redo')} (Ctrl+Y)` });
      undo.setAttribute('aria-label', t('hud.undo')); redo.setAttribute('aria-label', t('hud.redo'));
      const go = button(t('hud.siren'), () => this.go(), { cls: 'go', key: 'Enter' });
      Object.assign(this.els, { undo, redo, go });
      end.append(undo, redo, go);
    } else {
      const ids = s.abilityIds();
      end.append(this.els.speed);
      scroll.append(h('div.tool-group', null, t('hud.callin')));
      if (!ids.length) scroll.append(h('div.tool', { style: { minWidth: '160px', cursor: 'default' } }, h('span.nm', null, t('ab.none'))));
      for (const id of ids) scroll.append(this.toolButton(id, ABILITIES[id].key, true));
    }
  }

  toolButton(id, key, ability = false) {
    const name = ability ? t('ab.' + id) : t('unit.' + id);
    const cost = ability ? h('span.charges') : h('span.cost.mono', null, UNITS[id] ? fmt(UNITS[id].cost) : '');
    const dial = ability ? h('i.dial', { style: { transform: 'scaleY(0)' } }) : null;
    const el = h('button.tool', {
      type: 'button', 'aria-label': `${name}${key ? ` (${key})` : ''}`, 'aria-pressed': 'false',
      onclick: () => { audio.typebar(); this.setTool(this.tool === id ? null : id); },
    }, dial, h('span.k', null, key || ''), h('span', { html: symbolSVG(id) }), h('span.nm', null, name), cost);
    el._cost = cost; el._dial = dial;
    this.toolEls[id] = el;
    return el;
  }

  setTool(id) {
    this.tool = id;
    this.pending = null;
    this.aim = null;
    this.selectedId = null;
    for (const [k, el] of Object.entries(this.toolEls)) { el.classList.toggle('on', k === id); el.setAttribute('aria-pressed', String(k === id)); }
    if (id) this.showToolCard(id); else this.closeCard();
  }

  // Cards -----------------------------------------------------------------------------------------

  closeCard() { if (this.els.card) { dismiss(this.els.card); this.els.card = null; } }

  card(sec, title, body, acts = []) {
    this.closeCard();
    const close = button(h('span', { html: symbolSVG('close') }), () => { this.closeCard(); this.selectedId = null; if (this.tool) this.setTool(null); }, { cls: 'icon-btn ghost' });
    close.setAttribute('aria-label', t('misc.close'));
    close.style.color = 'var(--paper)';
    const el = sheet({ cls: 'card', sec, title, head: [close], body: [...body, acts.length ? h('div.acts', null, acts) : null] });
    ui().append(el);
    this.els.card = el;
    return el;
  }

  unitStats(id) {
    const d = UNITS[id];
    const rm = (this.s.mods.rangeMul?.[id] || 1) * this.s.rules.rangeMul;
    const st = [[t('stat.cost'), fmt(d.cost)]];
    if (d.range) st.push([t('stat.range'), t('unit.m', { n: Math.round(d.range * rm) })]);
    if (d.reload) st.push([t('stat.reload'), t('unit.s', { n: d.reload })]);
    if (d.dmg && id !== 'charge') st.push([t('stat.damage'), d.dmg]);
    if (d.blast) st.push([t('stat.blast'), t('unit.m', { n: d.blast })]);
    if (id === 'shelter') st.push([t('stat.capacity'), Math.round(d.capacity * (this.s.mods.shelterCap || 1))]);
    if (d.hp > 1 && id !== 'shelter') st.push([t('stat.hp'), d.hp]);
    return st.slice(0, 6);
  }

  statsGrid(st) { return h('div.stats', null, st.map(([k, v]) => h('div', null, h('span.micro', null, k), h('b', null, v)))); }

  showToolCard(id) {
    const ab = ABILITIES[id];
    if (ab) {
      const st = [[t('stat.delay'), t('unit.s', { n: ab.delay })]];
      if (ab.blast) st.push([t('stat.blast'), t('unit.m', { n: ab.blast })]);
      if (ab.radius) st.push([t('stat.blast'), t('unit.m', { n: ab.radius })]);
      if (ab.duration || ab.life) st.push([t('stat.duration'), t('unit.s', { n: ab.duration || ab.life })]);
      st.push([t('stat.cooldown'), t('unit.s', { n: ab.cooldown })]);
      this.card(AB_SEC[id], t('ab.' + id), [
        h('p.role', null, t('abrole.' + id, { d: ab.duration || ab.life })),
        this.statsGrid(st),
        h('p.note', null, t(ab.aim === 'line' ? 'ab.aim.line' : 'ab.aim.point')),
      ]);
      return;
    }
    if (id === 'corridor' || id === 'hold') {
      this.card('§3', t('unit.' + id), [
        h('p.role', null, t('role.' + id, { r: STEER.holdRadius })),
        h('p.note', null, h('b', null, `${id === 'corridor' ? this.s.corridorCount() : this.s.holdCount()} / ${id === 'corridor' ? STEER.corridors : STEER.holds}`), t('counter.' + id)),
      ]);
      return;
    }
    const d = UNITS[id];
    const body = [
      h('p.role', null, t('role.' + id, { cap: Math.round(UNITS.shelter.capacity * (this.s.mods.shelterCap || 1)) })),
      this.statsGrid(this.unitStats(id)),
      h('p.note', null, h('b', null, '+'), t('counter.' + id, { spot: UNITS.mortar.spot })),
    ];
    if (t('warn.' + id) !== 'warn.' + id) body.push(h('p.note.warn', null, h('b', null, '!'), t('warn.' + id, { r: d.blast })));
    this.card(UNIT_SEC[id], t('unit.' + id), body);
  }

  showUnitCard(u) {
    this.selectedId = u.id;
    const id = u.type;
    const run = this.s.phase === 'run';
    const body = [h('p.role', null, u.street ? `${u.street} (${gridRef(u.x, u.y)})` : gridRef(u.x, u.y))];
    const st = this.unitStats(id);
    if (run && u.hp != null && u.maxHp > 1) st.push([t('stat.hp'), `${Math.max(0, Math.round(u.hp / u.maxHp * 100))}%`]);
    if (id === 'shelter' && run) st.push([t('stat.capacity'), `${u.occ}/${u.cap}`]);
    body.push(this.statsGrid(st.slice(0, 6)));
    const acts = [];
    if (!run) acts.push(button(t('ctx.remove'), () => this.removePlaced(u.id), { key: 'Del' }));
    if (run && id === 'gate' && u.alive) acts.push(button(u.open ? t('ctx.close') : t('ctx.open'), () => { this.toggleGate(u); this.showUnitCard(u); }, { cls: 'primary' }));
    if (run && id === 'charge' && u.alive) acts.push(button(t('ctx.detonate'), () => { this.s.sim.command({ type: 'detonate', id: u.id }); this.closeCard(); this.selectedId = null; }, { cls: 'go' }));
    this.card(UNIT_SEC[id], t('unit.' + id), body, acts);
  }

  // Interaction -----------------------------------------------------------------------------------

  unitAt(x, y, radiusPx = 20) {
    const r = radiusPx / this.app.renderer.cam.zoom;
    const units = this.s.phase === 'run' ? this.s.sim.units : this.s.placements.filter(p => UNITS[p.type]);
    let best = null, bd = r;
    for (const u of units) {
      if (u.alive === false) continue;
      let d = Math.hypot(u.x - x, u.y - y);
      if (u.ax != null) d = Math.min(d, distToSeg(x, y, u.ax, u.ay, u.bx, u.by));
      if (d < bd) { bd = d; best = u; }
    }
    return best;
  }

  steeringAt(x, y) {
    const r = 18 / this.app.renderer.cam.zoom;
    const holds = this.s.phase === 'run' ? this.s.sim.holds : this.s.placements.filter(p => p.type === 'hold');
    for (const hp of holds) if (Math.hypot(hp.x - x, hp.y - y) < Math.max(r, 12)) return { kind: 'hold', item: hp };
    const cors = this.s.phase === 'run' ? this.s.sim.corridors : this.s.placements.filter(p => p.type === 'corridor');
    for (const c of cors) for (let i = 0; i + 3 < c.pts.length; i += 2) if (distToSeg(x, y, c.pts[i], c.pts[i + 1], c.pts[i + 2], c.pts[i + 3]) < Math.max(r * 0.6, 8)) return { kind: 'corridor', item: c };
    return null;
  }

  onHover(sx, sy, wx, wy) {
    if (sx == null) { this.hover = null; return; }
    this.hover = { x: wx, y: wy };
    if (this.tool && this.aim && this.aim.dragging) return;
    if (this.tool && ABILITIES[this.tool]) {
      const line = this.tool === 'lowpass' ? this.s.defaultLineFor(wx, wy) : null;
      this.aim = line ? { id: this.tool, ...line } : { id: this.tool, x: wx, y: wy };
    }
  }

  onTap(sx, sy, wx, wy, ptype) {
    audio.unlock();
    this.closeCtx();
    const s = this.s, tool = this.tool;
    if (tool && UNITS[tool] && s.phase === 'plan') {
      // Touch places in two taps: the first shows the ghost and its range, the second confirms.
      if (ptype !== 'mouse') {
        const prev = this.pending;
        const snap = s.preview(tool, wx, wy);
        if (prev && prev.snap.ok && Math.hypot(prev.snap.x - snap.x, prev.snap.y - snap.y) < 10 / this.app.renderer.cam.zoom + 4) return this.commitPlace(tool, prev.x, prev.y);
        this.pending = { x: wx, y: wy, snap };
        if (!snap.ok) audio.deny(); else audio.typebar();
        return;
      }
      return this.commitPlace(tool, wx, wy);
    }
    if (tool === 'hold') {
      if (s.phase === 'plan') { const r = s.place('hold', wx, wy); if (!r.ok) this.denied(r.reason, wx, wy); else this.placed('hold', wx, wy); }
      else if (s.holdCount() < STEER.holds) { s.sim.command({ type: 'hold', x: wx, y: wy, owner: s.officer }); this.placed('hold', wx, wy); }
      else this.denied('place.limit', wx, wy);
      return;
    }
    if (tool && ABILITIES[tool] && s.phase === 'run') {
      const a = this.tool === 'lowpass' ? this.s.defaultLineFor(wx, wy) : { x: wx, y: wy };
      if (s.callIn(tool, a.x, a.y, a.x2, a.y2)) this.setTool(null);
      return;
    }
    const u = this.unitAt(wx, wy);
    if (u) {
      if (s.phase === 'run' && u.type === 'gate' && ptype === 'mouse') { this.toggleGate(u); return; }
      audio.typebar(); this.showUnitCard(u); return;
    }
    if (this.selectedId) { this.selectedId = null; this.closeCard(); }
  }

  commitPlace(type, x, y) {
    const r = this.s.place(type, x, y);
    this.pending = null;
    if (!r.ok) return this.denied(r.reason, x, y);
    this.placed(type, r.rec.x, r.rec.y);
    this.refresh();
  }

  placed(type, x, y) {
    const cam = this.app.renderer.cam;
    const [sx] = cam.toScreen(x, y);
    audio.stamp((sx / cam.w) * 2 - 1);
    this.app.renderer.fx.ingest([{ k: 'stamp', x, y }]);
    if (!this.app.reduced) cam.kick(0, 1.5);
    this.flashAlloc();
    this.refresh();
  }

  denied(reason, x, y) {
    audio.deny();
    toast(t(reason), { level: 'bad', ms: 1800 });
    void x; void y;
  }

  flashAlloc() {
    const n = this.els.num;
    if (!n) return;
    n.classList.add('flash'); setTimeout(() => n.classList.remove('flash'), 160);
  }

  onLongPress(sx, sy, wx, wy) {
    audio.unlock();
    const u = this.unitAt(wx, wy, 26);
    const st = this.steeringAt(wx, wy);
    const items = [];
    const s = this.s;
    if (u) {
      if (s.phase === 'plan') items.push([t('ctx.remove'), () => this.removePlaced(u.id)]);
      if (s.phase === 'run' && u.type === 'gate') items.push([u.open ? t('ctx.close') : t('ctx.open'), () => this.toggleGate(u)]);
      if (s.phase === 'run' && u.type === 'charge') items.push([t('ctx.detonate'), () => s.sim.command({ type: 'detonate', id: u.id })]);
      items.push([t('ctx.info'), () => this.showUnitCard(u)]);
    } else if (st) {
      if (s.phase === 'plan') items.push([t('ctx.remove'), () => this.removePlaced(st.item.id)]);
      else if (st.kind === 'hold') items.push([t('ctx.release'), () => s.sim.command({ type: 'release', id: st.item.id })]);
      else items.push([t('ctx.remove'), () => s.sim.command({ type: 'removeCorridor', id: st.item.id })]);
    }
    if (this.tool) items.push([t('ctx.cancel'), () => this.setTool(null)]);
    if (!items.length) return;
    this.openCtx(sx, sy, items);
  }

  openCtx(sx, sy, items) {
    this.closeCtx();
    const body = items.map(([label, fn]) => button(label, () => { this.closeCtx(); fn(); this.refresh(); }));
    const el = sheet({ cls: 'ctx', title: '', body });
    el.style.left = Math.min(sx, innerWidth - 220) + 'px';
    el.style.top = Math.min(sy, innerHeight - 60 - items.length * 48) + 'px';
    ui().append(el);
    this.els.ctx = el;
    el.querySelector('button')?.focus();
  }
  closeCtx() { if (this.els.ctx) { dismiss(this.els.ctx); this.els.ctx = null; } }

  onDragStart(wx, wy) {
    if (this.tool === 'corridor') {
      if (this.s.corridorCount() >= STEER.corridors) { this.denied('place.limit'); return false; }
      this.drawPts = [wx, wy]; return true;
    }
    if (this.tool === 'lowpass' && this.s.phase === 'run') { this.aim = { id: 'lowpass', x: wx, y: wy, x2: wx + 1, y2: wy, dragging: true }; return true; }
    return false;
  }
  onDragMove(wx, wy) {
    if (this.drawPts) {
      const n = this.drawPts.length;
      if (Math.hypot(wx - this.drawPts[n - 2], wy - this.drawPts[n - 1]) > 4) this.drawPts.push(wx, wy);
    } else if (this.aim?.dragging) { this.aim.x2 = wx; this.aim.y2 = wy; }
  }
  onDragEnd() {
    if (this.drawPts) {
      const r = this.s.addCorridor(this.drawPts);
      this.drawPts = null;
      if (!r.ok) this.denied(r.reason); else this.placed('corridor', this.hover?.x ?? 0, this.hover?.y ?? 0);
      this.showToolCard('corridor');
    } else if (this.aim?.dragging) {
      const a = this.aim;
      const L = Math.hypot(a.x2 - a.x, a.y2 - a.y);
      const line = L < 12 ? this.s.defaultLineFor(a.x, a.y) : a;
      if (this.s.callIn('lowpass', line.x, line.y, line.x2, line.y2)) this.setTool(null);
      this.aim = null;
    }
  }
  onDragCancel() { this.drawPts = null; if (this.aim) this.aim.dragging = false; }

  removePlaced(id) {
    const p = this.s.remove(id);
    if (!p) return;
    audio.typebar();
    if (UNITS[p.type]) toast(t('place.removed', { unit: t('unit.' + p.type), cost: fmt(UNITS[p.type].cost) }), { ms: 1800 });
    this.selectedId = null; this.closeCard(); this.refresh();
  }

  toggleGate(u) {
    this.s.sim.command({ type: 'gate', id: u.id });
    this.log({ key: 'gateToggle.' + (u.open ? 'close' : 'open'), params: { street: u.street }, t: this.s.sim.time, level: 'info' });
  }

  undo() { if (this.s.phase !== 'plan') return; if (this.s.undo()) { audio.typebar(); this.refresh(); } else audio.deny(); }
  redo() { if (this.s.phase !== 'plan') return; if (this.s.redo()) { audio.typebar(); this.refresh(); } else audio.deny(); }

  switchOfficer(i) {
    if (this.s.officer === i) return;
    audio.typebar();
    if (this.s.phase === 'plan') this.handover(i);
    else { this.s.officer = i; this.refresh(); }
  }

  handover(i) {
    this.s.officer = i;
    const n = i ? 'II' : 'I';
    const box = h('div.handover');
    const go = button(t('hud.ready'), () => { dismiss(box); this.refresh(); }, { cls: 'primary' });
    box.append(sheet({ title: t('coop.turn', { n }), body: [h('p', null, t('hud.handoverBody', { n, alloc: fmt(this.s.remaining(i)) })), go] }));
    ui().append(box);
    go.focus();
    this.setTool(null);
    this.refresh();
  }

  go() {
    if (this.s.phase !== 'plan') return;
    audio.unlock();
    this.setTool(null);
    this.s.start();
    this.app.onRunStart?.(this.s);
    audio.siren('alert');
    audio.startBed();
    this.fillTray();
    this.app.renderer.fx.clear();
    this.s.sim.event('siren', {}, null, null, 'info');
    this.refresh();
  }

  setSpeed(i) {
    if (this.s.phase !== 'run') return;
    this.s.setSpeed(i);
    if (i === 0 && !this.els.paused) { this.els.paused = h('div.paused-mark', null, t('hud.paused.stamp')); ui().append(this.els.paused); }
    if (i !== 0 && this.els.paused) { dismiss(this.els.paused); this.els.paused = null; }
    this.refresh();
  }

  openMenu() {
    const wasSpeed = this.s.speedIndex;
    if (this.s.phase === 'run') this.setSpeed(0);
    const close = () => { dismiss(dim); dismiss(m); if (this.s.phase === 'run' && wasSpeed) this.setSpeed(wasSpeed); };
    const items = [button(t('menu.resume'), close, { cls: 'primary', key: 'Esc' })];
    if (this.s.phase === 'run') {
      items.push(button(t('menu.restart'), () => { dismiss(dim); dismiss(m); this.app.restartRun(); }, { key: 'R' }));
      items.push(button(t('menu.replan'), () => { dismiss(dim); dismiss(m); this.app.replan(); }, { key: 'P' }));
    } else items.push(button(t('menu.clear'), () => { this.s.clear(); this.refresh(); close(); }));
    items.push(button(t('menu.settings'), () => { close(); this.app.openSettings(); }));
    items.push(button(t('menu.quit'), () => { dismiss(dim); dismiss(m); this.app.quitToFiles(); }));
    const dim = h('div.dim', { onclick: close });
    const m = sheet({ cls: 'form', sec: '§0', title: t('hud.menu'), body: h('div', { style: { display: 'flex', flexDirection: 'column', gap: '6px' } }, items) });
    ui().append(dim, m);
    this.menuClose = close;
    m.querySelector('button').focus();
  }

  // Frame -----------------------------------------------------------------------------------------

  log(e) {
    const p = h(`p.${e.level === 'bad' || e.level === 'warn' ? 'bad' : e.level === 'good' ? 'good' : 'info'}`);
    const time = h('span.t', null, clock(e.t));
    const text = h('span');
    p.append(time, text);
    const params = { ...e.params };
    if (params.unit) params.unit = t('unit.' + params.unit);
    const msg = t('ev.' + e.key, params);
    this.els.log.append(p);
    typeInto(text, msg, { reduced: this.app.reduced, sound: false });
    audio.typebar(0.6);
    const lines = this.els.log.querySelectorAll('p');
    lines.forEach((l, i) => l.classList.toggle('old', i < lines.length - 3));
    if (lines.length > 7) lines[0].remove();
    if (['bridgeLost', 'gateBreached', 'shelterBreached', 'barricadeDown', 'unitLost'].includes(e.key)) toast(msg, { level: 'bad', sub: e.x != null ? gridRef(e.x, e.y) : undefined });
    else if (e.key === 'shelterFull') toast(msg, { level: 'good' });
  }

  ingest() {
    const sim = this.s.sim;
    if (!sim) return;
    while (this.s.logCursor < sim.log.length) {
      const e = sim.log[this.s.logCursor++];
      if (e.key === 'won' || e.key.startsWith('lost')) continue;
      this.log(e);
    }
    const fx = sim.fx;
    if (!fx.length) return;
    const r = this.app.renderer, cam = r.cam;
    r.fx.ingest(fx);
    for (const e of fx) {
      const x = e.x ?? e.x1, y = e.y ?? e.y1;
      if (x == null) continue;
      const [sx, sy] = cam.toScreen(x, y);
      const pan = (sx / cam.w) * 2 - 1;
      const off = Math.max(0, Math.hypot(sx - cam.w / 2, sy - cam.h / 2) / Math.max(cam.w, cam.h) - 0.25);
      switch (e.k) {
        case 'shot': audio.report(e.unit, pan, off); break;
        case 'boom': {
          audio.thud(Math.min(1, e.r / 26), pan, off);
          if (!this.app.reduced) cam.shake(Math.min(7, e.r * 0.25 * Math.max(0, 1 - off * 1.5)));
          break;
        }
        case 'infect': if (off < 0.3) audio.bite(pan); break;
        case 'breach': audio.crash(pan); if (!this.app.reduced) r.hitStop(70); break;
        case 'bridge': audio.collapse(pan); r.markBridgeDestroyed(e.id); if (!this.app.reduced) { cam.shake(7); r.hitStop(70); } break;
        case 'gate': audio.clank(pan); break;
        case 'thump': audio.report('mortar', pan, off + 0.3); break;
      }
    }
    fx.length = 0;
  }

  frame(dt) {
    const s = this.s;
    let alpha = 1;
    if (s.phase === 'run') {
      alpha = s.advance(dt);
      this.ingest();
      if (s.sim.state !== 'running' && !this.ended) this.finish();
    }
    this.refreshTick = (this.refreshTick || 0) + dt;
    if (this.refreshTick > 0.2) { this.refreshTick = 0; this.refresh(); }
    if (this.els.fps) this.els.fps.textContent = `${Math.round(this.app.fps)} fps · ${s.sim ? s.sim.n : s.ghosts.length / 2} people`;
    let preview = null;
    if (this.tool && UNITS[this.tool] && s.phase === 'plan') {
      const at = this.pending || (this.hover ? { x: this.hover.x, y: this.hover.y, snap: s.preview(this.tool, this.hover.x, this.hover.y) } : null);
      if (at) {
        const snap = this.pending ? at.snap : at.snap;
        preview = { type: this.tool, snap, owner: s.officer, rangeMul: (s.mods.rangeMul?.[this.tool] || 1) * s.rules.rangeMul, text: snap.ok ? (this.pending ? t('place.placed', { unit: t('unit.' + this.tool), street: snap.street || gridRef(snap.x, snap.y) }) + ' ↵' : snap.street) : t(snap.reason) };
      }
    }
    const view = s.view({ alpha, preview, aim: this.aim, selectedId: this.selectedId });
    if (this.drawPts && this.drawPts.length >= 4) view.corridors = [...view.corridors, { pts: this.drawPts }];
    return view;
  }

  finish() {
    this.ended = true;
    const won = this.s.sim.state === 'won';
    audio.stopBed();
    audio.siren(won ? 'clear' : 'lost');
    this.setTool(null);
    if (this.els.paused) { dismiss(this.els.paused); this.els.paused = null; }
    setTimeout(() => this.app.showResults(this.s), this.app.reduced ? 300 : 1300);
  }

  // Reuses the three tally cells; rebuilding DOM five times a second costs real frames on phones.
  setTally(rows) {
    const el = this.els.tally;
    if (el.children.length !== rows.length) el.replaceChildren(...rows.map(() => h('div', null, h('span.micro'), h('b'))));
    rows.forEach(([cls, label, value], i) => {
      const d = el.children[i];
      d.className = cls;
      if (d.firstChild.textContent !== label) d.firstChild.textContent = label;
      const v = String(value);
      if (d.lastChild.textContent !== v) d.lastChild.textContent = v;
    });
  }

  refresh() {
    const s = this.s, els = this.els;
    if (!els?.num) return;
    const sim = s.sim;
    const pop = s.mission.population;
    if (s.phase === 'plan' || !sim) {
      els.big.textContent = fmt(pop);
      els.bigLabel.textContent = t('hud.population');
      this.setTally([['bad', t('hud.cases'), fmt(s.outbreaks.reduce((a, o) => a + o.count, 0))], ['', t('hud.sites'), s.outbreaks.length], ['', t('hud.dawn'), clock(s.mission.timeLimit)]]);
      els.bar.style.display = 'none';
      els.clk.style.display = 'none';
      els.threat.querySelector('h2').textContent = `${s.map.name} · ${t('hud.planning')}`;
    } else {
      const c = sim.lastCounts || sim.counts();
      els.big.textContent = fmt(c.civ);
      els.bigLabel.textContent = t('hud.out');
      this.setTally([['safe', t('hud.sheltered'), fmt(c.sheltered)], ['bad', t('hud.cases'), fmt(c.z + c.turning)], ['', t('hud.lost'), fmt(Math.max(0, pop - c.civ - c.sheltered))]]);
      const total = sim.n;
      const bars = els.bar.children;
      bars[0].style.width = (c.civ / total * 100) + '%';
      bars[1].style.width = (c.sheltered / total * 100) + '%';
      bars[2].style.width = ((c.z + c.turning) / total * 100) + '%';
      bars[3].style.width = (Math.max(0, total - c.civ - c.sheltered - c.z - c.turning) / total * 100) + '%';
      els.bar.style.display = '';
      els.clk.style.display = '';
      const left = s.mission.timeLimit - sim.time;
      els.clk.lastChild.textContent = clock(left);
      els.clk.classList.toggle('late', left < 60);
      els.threat.querySelector('h2').textContent = `${s.map.name} · ${t(s.speed === 0 ? 'hud.paused' : 'hud.running')}`;
      audio.setTension(Math.min(1, (c.z + c.turning) / Math.max(30, pop * 0.25)));
    }
    const rem = s.phase === 'plan' ? s.remaining() : (sim ? sim.budget[s.officer] - sim.stats.spent[s.officer] : 0);
    els.num.textContent = fmt(rem);
    els.of.textContent = t('hud.of', { n: fmt(s.budget[s.officer]) });
    if (els.officers) [...els.officers.children].forEach((b, i) => b.classList.toggle('on', i === s.officer));
    els.speed.style.display = s.phase === 'run' ? '' : 'none';
    els.alloc.classList.toggle('quiet', s.phase === 'run');
    [...els.speed.children].forEach((b, i) => b.classList.toggle('on', i === s.speedIndex));
    if (s.phase === 'plan') {
      for (const [id, el] of Object.entries(this.toolEls)) {
        if (!UNITS[id]) continue;
        el.classList.toggle('broke', UNITS[id].cost > rem);
      }
      if (els.undo) { els.undo.disabled = !s.undoStack.length; els.redo.disabled = !s.redoStack.length; }
    } else if (sim) {
      const own = sim.abilities[s.officer] || {};
      for (const [id, el] of Object.entries(this.toolEls)) {
        const a = own[id];
        if (!a) continue;
        const def = ABILITIES[id];
        const total = (s.mission.abilities?.[id] || 0) + sim.rules.extraCharges + (s.mods.charges?.[id] || 0);
        const sig = `${total}:${a.charges}`;
        if (el._sig !== sig) { el._sig = sig; el._cost.replaceChildren(...Array.from({ length: total }, (_, k) => h(`i${k < a.charges ? '.on' : ''}`))); }
        el._dial.style.transform = `scaleY(${a.cd > 0 && a.charges > 0 ? a.cd / def.cooldown : 0})`;
        el.classList.toggle('spent', a.charges <= 0);
        el.classList.toggle('broke', a.charges <= 0);
      }
    }
  }

  key(e) {
    const k = e.key;
    const s = this.s;
    if (k === 'Escape') {
      if (this.els.ctx) return this.closeCtx();
      if (this.tool || this.selectedId) { this.setTool(null); this.closeCard(); this.selectedId = null; return; }
      if (this.menuClose && document.querySelector('.form')) { this.menuClose(); this.menuClose = null; return; }
      return this.openMenu();
    }
    if ((e.ctrlKey || e.metaKey) && (k === 'z' || k === 'Z')) { e.preventDefault(); return e.shiftKey ? this.redo() : this.undo(); }
    if ((e.ctrlKey || e.metaKey) && (k === 'y' || k === 'Y')) { e.preventDefault(); return this.redo(); }
    if (k === 'Enter' && s.phase === 'plan') {
      if (this.pending?.snap.ok) return this.commitPlace(this.tool, this.pending.x, this.pending.y);
      return this.go();
    }
    if ((k === 'Delete' || k === 'Backspace') && this.selectedId && s.phase === 'plan') return this.removePlaced(this.selectedId);
    if (k === 'c' || k === 'C') return this.setTool(this.tool === 'corridor' ? null : 'corridor');
    if (k === 'h' || k === 'H') return this.setTool(this.tool === 'hold' ? null : 'hold');
    if (s.phase === 'plan') {
      const id = UNIT_ORDER.find(u => UNITS[u].key === k);
      if (id && (!s.mission.units || s.mission.units.includes(id))) return this.setTool(this.tool === id ? null : id);
      if (s.coop && k === 'Tab') { e.preventDefault(); return this.switchOfficer(1 - s.officer); }
    } else {
      if (k === ' ') { e.preventDefault(); return this.setSpeed(s.speedIndex === 0 ? (this.lastSpeed || 2) : (this.lastSpeed = s.speedIndex, 0)); }
      if (k === ',' || k === '<') return this.setSpeed(Math.max(1, s.speedIndex - 1));
      if (k === '.' || k === '>') return this.setSpeed(s.speedIndex + 1);
      if (k === 'r' || k === 'R') return this.app.restartRun();
      if (k === 'p' || k === 'P') return this.app.replan();
      const ab = ABILITY_ORDER.find(a => ABILITIES[a].key === k.toUpperCase());
      if (ab && this.toolEls[ab]) return this.setTool(this.tool === ab ? null : ab);
      if (s.coop && k === 'Tab') { e.preventDefault(); return this.switchOfficer(1 - s.officer); }
    }
    const cam = this.app.renderer.cam;
    if (k === 'ArrowLeft') cam.panBy(60, 0, false); else if (k === 'ArrowRight') cam.panBy(-60, 0, false);
    else if (k === 'ArrowUp') cam.panBy(0, 60, false); else if (k === 'ArrowDown') cam.panBy(0, -60, false);
    else if (k === '+' || k === '=') cam.zoomAt(cam.w / 2, cam.h / 2, 1.25); else if (k === '-' || k === '_') cam.zoomAt(cam.w / 2, cam.h / 2, 0.8);
  }
}

export { K };
