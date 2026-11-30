import { h, button, toast, dismiss, typeInto, ui, kbd } from './dom.js';
import { symbolSVG } from '../render/symbols.js';
import { t, has, fmt, clock, gridRef, getLang } from '../i18n/i18n.js';
import { UNITS, ABILITIES, STEER, UNIT_ORDER, ABILITY_ORDER, HOT_ZONE } from '../sim/defs.js';
import { streetNameAt } from '../sim/placement.js';
import { Coach } from './coach.js';
import { SPEEDS } from '../game/session.js';
import { audio } from '../audio/audio.js';
import { distToSeg } from '../core/geom.js';

const CALL_KEYS = 'QWERTY';
const TUTORIAL = ['site', 'shelter', 'wardens', 'block', 'siren', 'callin'];

export function layoutMode() {
  if (innerHeight < 500 && innerWidth > innerHeight) return 'side';
  if (innerWidth <= 560 && innerHeight > innerWidth) return 'portrait';
  return 'wide';
}

// Planning and the run share one HUD, so nothing jumps when the siren sounds.
export class GameScreen {
  constructor(app, session) {
    this.app = app;
    this.session = session;
    this.tool = null;
    this.selectedId = null;
    this.hover = null;
    this.pending = null;
    this.drawPts = null;
    this.aim = null;
    this.ended = false;
    this.stamped = null;
    this.note = null;
    this.els = {};
  }

  mount() {
    const root = ui();
    this.layout = layoutMode();
    this.buildThreat(root);
    this.buildAlloc(root);
    this.buildTray(root);
    this.els.log = h('div.log', { 'aria-live': 'polite' });
    root.append(this.els.log);
    if (this.app.showFps) {
      this.els.fps = h('div.fps');
      root.append(this.els.fps);
    }
    if (this.session.tutorial && this.session.phase === 'plan') this.buildChecklist(root);
    if (this.session.exercise && !this.session.exerciseDone) {
      this.coach = new Coach(this);
      this.coach.mount(root);
    }
    document.body.dataset.phase = this.session.phase;
    const cam = this.app.renderer.cam;
    cam.insets = this.insets();
    cam.fit(30);
    // A phone shows part of the sheet. Open on the problem: the outbreak, and the plan's units once there are any.
    const pts = [...this.session.outbreaks, ...this.session.placements.filter(p => UNITS[p.type])];
    if (layoutMode() !== 'wide' && this.session.phase === 'plan' && pts.length)
      cam.focus(pts.reduce((a, o) => a + o.x, 0) / pts.length, pts.reduce((a, o) => a + o.y, 0) / pts.length, cam.tzoom);
    this.boardWatch = new ResizeObserver(() => {
      cam.insets = this.insets();
      this.placeChecklist();
    });
    for (const el of [this.els.alloc, this.els.threat, this.els.tray]) if (el) this.boardWatch.observe(el);
    this.refresh();
    if (this.session.coop && this.session.phase === 'plan') this.handover(0);
  }

  // What the panels leave uncovered, measured rather than assumed. On a phone held sideways the boards sit over
  // the top of the map, so fitting ignores them but framing a point keeps clear of them.
  insets() {
    const mode = layoutMode();
    const rect = el => (el?.isConnected ? el.getBoundingClientRect() : null);
    const tray = rect(this.els.tray),
      boards = Math.max(rect(this.els.threat)?.bottom || 0, rect(this.els.alloc)?.bottom || 0);
    if (mode === 'side') {
      const left = tray ? tray.right : 104;
      return { top: 0, bottom: 0, left, right: 0, focus: { top: boards, bottom: 0, left, right: 0 } };
    }
    const bottom = tray ? innerHeight - tray.top : 84;
    // In portrait the sheet runs under the boards so no desk shows between them; framing still avoids them.
    if (mode === 'portrait') return { top: 0, bottom, left: 0, right: 0, focus: { top: boards, bottom, left: 0, right: 0 } };
    return { top: 20, bottom, left: 0, right: 0, focus: { top: boards, bottom, left: 0, right: 0 } };
  }

  placeChecklist() {
    const el = this.els.checklist;
    if (!el || layoutMode() !== 'wide' || !this.els.alloc) return;
    el.style.top = Math.round(this.els.alloc.getBoundingClientRect().bottom + 10) + 'px';
  }

  unmount() {
    this.boardWatch?.disconnect();
    this.coach?.unmount();
    delete document.body.dataset.phase;
    for (const k of ['threat', 'alloc', 'tray', 'log', 'card', 'ctx', 'fps', 'paused', 'checklist', 'tab', 'tabDim'])
      if (this.els[k]) dismiss(this.els[k]);
  }

  buildThreat(root) {
    const big = h('b'),
      label = h('span'),
      tally = h('div.tally');
    const bar = h('div.bar', { 'aria-hidden': 'true' }, h('i.b-out'), h('i.b-safe'), h('i.b-case'), h('i.b-lost'));
    const clk = h('div.clock', null, h('span', null, t('hud.dawn')), h('b.mono'));
    const name = h('b'),
      phase = h('span');
    const el = h(
      'section.board.threat.enter',
      { role: 'region', 'aria-label': this.session.map.name },
      h('div.title', null, name, phase),
      h('div.big.mono', null, big, label),
      tally,
      bar,
      clk,
    );
    root.append(el);
    Object.assign(this.els, { threat: el, big, bigLabel: label, tally, bar, clk, name, phase });
  }

  buildAlloc(root) {
    const s = this.session;
    const num = h('span.num.mono'),
      of = h('span.of');
    const tab = h(
      'button.binder-tab',
      {
        type: 'button',
        onclick: () => {
          audio.ui('page');
          this.openMenu();
        },
      },
      h('span', { html: symbolSVG('menu') }),
      t('hud.menu'),
    );
    const officers = s.coop
      ? h(
          'div.officers',
          null,
          [0, 1].map(i => h('button', { type: 'button', onclick: () => this.switchOfficer(i) }, t('hud.officer', { n: i ? 'II' : 'I' }))),
        )
      : null;
    const acts = h(
      'div.acts',
      null,
      button(t('hud.restart'), () => this.endRun('restart'), { key: '⇧R', sound: 'page' }),
      button(t('hud.replan'), () => this.endRun('replan'), { key: 'P', sound: 'page' }),
    );
    const speed = h(
      'div.speed',
      { role: 'group', 'aria-label': t('hud.speed') },
      SPEEDS.map((sp, i) =>
        h(
          'button',
          {
            type: 'button',
            'aria-label': sp === 0 ? t('hud.paused') : `${sp}×`,
            onclick: () => {
              audio.ui('tick');
              this.setSpeed(i);
            },
          },
          sp === 0 ? h('span', { html: symbolSVG('speedPause') }) : `${sp}×`,
        ),
      ),
    );
    const el = h(
      'section.board.alloc.enter',
      { role: 'region', 'aria-label': t('hud.allocation') },
      h('div.title', null, h('span', null, t('hud.allocation')), tab),
      num,
      of,
      officers,
      acts,
    );
    root.append(el);
    Object.assign(this.els, { alloc: el, num, of, officers, acts, speed });
  }

  buildTray(root) {
    const scroll = h('div.tray-scroll');
    const end = h('div.tray-end');
    const tray = h('nav.tray.enter', { 'aria-label': t('hud.build') }, scroll, end);
    root.append(tray);
    Object.assign(this.els, { tray, scroll, end });
    this.fillTray();
  }

  fillTray() {
    const { scroll, end } = this.els;
    const s = this.session;
    scroll.replaceChildren();
    end.replaceChildren();
    this.toolEls = {};
    this.keyMap = {};
    scroll.append(h('div.tool-group', null, t('hud.steer')));
    scroll.append(this.toolButton('corridor', 'C'), this.toolButton('hold', 'H'));
    if (s.phase === 'plan') {
      scroll.append(h('div.tool-group', null, t('hud.build')));
      UNIT_ORDER.filter(id => !s.mission.units || s.mission.units.includes(id)).forEach((id, i) => {
        // 1 to 9, then 0 for a tenth; an eleventh unit is picked from the tray only.
        const key = i < 9 ? String(i + 1) : i === 9 ? '0' : null;
        if (key) this.keyMap[key] = id;
        scroll.append(this.toolButton(id, key));
      });
      const undo = button(h('span', { html: symbolSVG('undo') }), () => this.undo(), {
        cls: 'icon-btn',
        title: `${t('hud.undo')} (Ctrl+Z)`,
      });
      const redo = button(h('span', { html: symbolSVG('redo') }), () => this.redo(), {
        cls: 'icon-btn',
        title: `${t('hud.redo')} (Ctrl+Y)`,
      });
      undo.setAttribute('aria-label', t('hud.undo'));
      redo.setAttribute('aria-label', t('hud.redo'));
      const go = button(t('hud.siren'), () => this.go(), { cls: 'siren', key: 'Enter', sound: null });
      Object.assign(this.els, { undo, redo, go });
      end.append(h('div.undo-pair', null, undo, redo), go);
    } else {
      const ids = s.abilityIds();
      scroll.append(h('div.tool-group', null, t('hud.callin')));
      if (!ids.length) scroll.append(h('div.tool', { style: { minWidth: '160px', cursor: 'default' } }, h('span.nm', null, t('ab.none'))));
      ids.forEach((id, i) => {
        this.keyMap[CALL_KEYS[i]] = id;
        scroll.append(this.toolButton(id, CALL_KEYS[i], true));
      });
    }
    this.placeSpeed();
  }

  // Speed lives at the thumb on phones and in the tray on desktop; on a phone held sideways the tray
  // is a column, so it moves up into the allocation board.
  placeSpeed() {
    const { speed, end, alloc } = this.els;
    if (this.session.phase !== 'run') {
      speed.remove();
      return;
    }
    if (this.layout === 'side') alloc.append(speed);
    else end.append(speed);
  }

  toolButton(id, key, ability = false) {
    const name = ability ? t('ab.' + id) : t('unit.' + id);
    const cost = ability ? h('span.charges') : h('span.cost.mono', null, UNITS[id] ? fmt(UNITS[id].cost) : '');
    const dial = ability ? h('i.dial', { style: { transform: 'scaleY(0)' } }) : null;
    const el = h(
      'button.tool',
      {
        type: 'button',
        'aria-label': `${name}${key ? ` (${key})` : ''}`,
        'aria-pressed': 'false',
        onclick: () => {
          audio.ui('tick');
          this.setTool(this.tool === id ? null : id);
        },
      },
      dial,
      key ? kbd(key) : null,
      h('span', { html: symbolSVG(id) }),
      h('span.nm', null, name),
      cost,
    );
    el._cost = cost;
    el._dial = dial;
    this.toolEls[id] = el;
    return el;
  }

  setTool(id) {
    this.tool = id;
    this.pending = null;
    this.aim = null;
    this.selectedId = null;
    for (const [k, el] of Object.entries(this.toolEls)) {
      el.classList.toggle('on', k === id);
      el.setAttribute('aria-pressed', String(k === id));
    }
    if (id) this.showToolCard(id);
    else this.closeCard();
  }

  closeCard() {
    if (this.els.card) {
      dismiss(this.els.card);
      this.els.card = null;
    }
  }

  card({ symbol, title, subtitle, lead, detail = [], acts = [] }) {
    this.closeCard();
    const close = button(
      h('span', { html: symbolSVG('close') }),
      () => {
        this.closeCard();
        this.selectedId = null;
        if (this.tool) this.setTool(null);
      },
      { cls: 'icon-btn ghost' },
    );
    close.setAttribute('aria-label', t('misc.close'));
    const compact = this.layout === 'portrait';
    const more = button(t('ctx.info'), () => el.classList.remove('compact'), { cls: 'more ghost' });
    const el = h(
      `aside.card${compact ? '.compact' : ''}`,
      { 'aria-live': 'polite' },
      h(
        'div.card-head',
        null,
        h('span', { html: symbolSVG(symbol) }),
        h('h3', null, title, subtitle ? h('small', null, subtitle) : null),
        close,
      ),
      lead ? h('p.role', null, lead) : null,
      h('div.detail', null, detail),
      h('div.acts', null, compact && detail.length ? more : null, acts),
    );
    ui().append(el);
    this.els.card = el;
    return el;
  }

  unitStats(id) {
    const d = UNITS[id],
      s = this.session;
    const rm = (s.mods.rangeMul?.[id] || 1) * s.rules.rangeMul;
    const st = [];
    if (d.range) st.push([t('stat.range'), t('unit.m', { n: Math.round(d.range * rm) })]);
    if (d.reload) st.push([t('stat.reload'), t('unit.s', { n: d.reload })]);
    if (d.dmg && id !== 'charge') st.push([t('stat.damage'), d.dmg]);
    if (d.blast) st.push([t('stat.blast'), t('unit.m', { n: d.blast })]);
    if (id === 'evac') {
      st.push([t('stat.capacity'), d.capacity]);
      st.push([t('stat.lift'), t('stat.liftEvery', { n: d.lift, s: d.every })]);
      st.push([t('stat.firstLift'), t('unit.s', { n: d.first })]);
    }
    if (id === 'decoy') {
      st.push([t('stat.range'), t('unit.m', { n: d.pull })]);
      st.push([t('stat.duration'), t('unit.s', { n: d.life })]);
    }
    if (d.hp > 1 && id !== 'shelter') st.push([t('stat.hp'), d.hp]);
    return st.slice(0, 6);
  }

  statsGrid(st) {
    return st.length
      ? h(
          'div.stats',
          null,
          st.map(([k, v]) => h('div', null, h('span', null, k), h('b', null, v))),
        )
      : null;
  }

  showSiteCard(o) {
    const s = this.session;
    this.coach?.event('site');
    const street = streetNameAt(s.map, s.grid, o.x, o.y) || gridRef(o.x, o.y);
    this.card({
      symbol: 'outbreak',
      title: t('site.title'),
      subtitle: `${street} (${gridRef(o.x, o.y)})`,
      lead: t('site.lead', { n: o.count, street, r: HOT_ZONE }),
    });
  }

  showToolCard(id) {
    const s = this.session;
    const ab = ABILITIES[id];
    if (ab) {
      const st = [[t('stat.delay'), t('unit.s', { n: ab.delay })]];
      if (ab.blast || ab.radius) st.push([t('stat.blast'), t('unit.m', { n: ab.blast || ab.radius })]);
      if (ab.duration || ab.life) st.push([t('stat.duration'), t('unit.s', { n: ab.duration || ab.life })]);
      st.push([t('stat.cooldown'), t('unit.s', { n: ab.cooldown })]);
      this.card({
        symbol: id,
        title: t('ab.' + id),
        subtitle: t(ab.aim === 'line' ? 'ab.aim.line' : 'ab.aim.point'),
        lead: t('abrole.' + id, { d: ab.duration || ab.life }),
        detail: [this.statsGrid(st)],
      });
      return;
    }
    if (id === 'corridor' || id === 'hold') {
      const used = id === 'corridor' ? s.corridorCount() : s.holdCount(),
        max = id === 'corridor' ? STEER.corridors : STEER.holds;
      this.card({
        symbol: id,
        title: t('unit.' + id),
        subtitle: `${used} / ${max}`,
        lead: t('role.' + id, { r: STEER.holdRadius }),
        detail: [h('p.line', null, t('counter.' + id))],
      });
      return;
    }
    const d = UNITS[id];
    const detail = [
      this.statsGrid(this.unitStats(id)),
      h('p.line', null, h('b', null, '+'), t('counter.' + id, { spot: UNITS.mortar.spot })),
    ];
    if (t('warn.' + id) !== 'warn.' + id) detail.push(h('p.line.warn', null, h('b', null, '!'), t('warn.' + id, { r: d.blast })));
    this.card({ symbol: id, title: t('unit.' + id), subtitle: `${fmt(d.cost)}`, lead: t('role.' + id, { ...d, cap: '58–160' }), detail });
  }

  showUnitCard(u) {
    const s = this.session;
    this.selectedId = u.id;
    const id = u.type;
    const run = s.phase === 'run';
    const st = this.unitStats(id);
    if (id === 'shelter') st.unshift([t('stat.capacity'), run ? `${u.occ}/${u.cap}` : u.cap]);
    if (id === 'evac' && run) {
      st.splice(0, 3, [t('stat.waiting'), `${u.occ}/${u.cap}`], [t('stat.lifted'), u.lifted]);
      if (u.alive) st.push([t('stat.nextLift'), t('unit.s', { n: Math.max(0, Math.ceil(u.nextLift - s.sim.time)) })]);
    }
    if (id === 'decoy' && run)
      st.splice(1, 1, [t('stat.duration'), u.spent ? t('stat.quiet') : t('unit.s', { n: Math.max(0, Math.ceil(u.until - s.sim.time)) })]);
    if (run && u.hp != null && u.maxHp > 1) st.push([t('stat.hp'), `${Math.max(0, Math.round((u.hp / u.maxHp) * 100))}%`]);
    const acts = [];
    if (!run) acts.push(button(t('ctx.remove'), () => this.removePlaced(u.id), { key: 'Del' }));
    if (run && id === 'gate' && u.alive)
      acts.push(
        button(
          u.open ? t('ctx.close') : t('ctx.open'),
          () => {
            this.toggleGate(u);
            this.showUnitCard(u);
          },
          { cls: 'primary' },
        ),
      );
    if (run && id === 'charge' && u.alive)
      acts.push(
        button(
          t('ctx.detonate'),
          () => {
            s.sim.command({ type: 'detonate', id: u.id });
            this.closeCard();
            this.selectedId = null;
          },
          { cls: 'danger' },
        ),
      );
    this.card({
      symbol: id,
      title: id === 'shelter' && u.name ? u.name : t('unit.' + id),
      subtitle: id === 'shelter' && u.name ? `${t('unit.shelter')}, ${gridRef(u.x, u.y)}` : `${u.street || ''} (${gridRef(u.x, u.y)})`,
      lead: id === 'shelter' ? t('role.shelter', { cap: run ? u.cap : s.capacityOf(u) }) : null,
      detail: [this.statsGrid(st.slice(0, 6))],
      acts,
    });
  }

  unitAt(x, y, radiusPx = 20) {
    const s = this.session;
    const r = radiusPx / this.app.renderer.cam.zoom;
    const units = s.phase === 'run' ? s.sim.units : s.placements.filter(p => UNITS[p.type]);
    let best = null,
      bd = r;
    for (const u of units) {
      if (u.alive === false) continue;
      let d = Math.hypot(u.x - x, u.y - y);
      if (u.ax != null) d = Math.min(d, distToSeg(x, y, u.ax, u.ay, u.bx, u.by));
      if (d < bd) {
        bd = d;
        best = u;
      }
    }
    return best;
  }

  steeringAt(x, y) {
    const s = this.session;
    const r = 18 / this.app.renderer.cam.zoom;
    const holds = s.phase === 'run' ? s.sim.holds : s.placements.filter(p => p.type === 'hold');
    for (const hp of holds) if (Math.hypot(hp.x - x, hp.y - y) < Math.max(r, 12)) return { kind: 'hold', item: hp };
    const cors = s.phase === 'run' ? s.sim.corridors : s.placements.filter(p => p.type === 'corridor');
    for (const c of cors)
      for (let i = 0; i + 3 < c.pts.length; i += 2)
        if (distToSeg(x, y, c.pts[i], c.pts[i + 1], c.pts[i + 2], c.pts[i + 3]) < Math.max(r * 0.6, 8))
          return { kind: 'corridor', item: c };
    return null;
  }

  onHover(sx, sy, wx, wy) {
    if (sx == null) {
      this.hover = null;
      return;
    }
    this.hover = { x: wx, y: wy, sx, sy };
    if (this.stamped && Math.hypot(sx - this.stamped.sx, sy - this.stamped.sy) > 10) this.stamped = null;
    if (this.tool && this.aim?.dragging) return;
    if (this.tool && ABILITIES[this.tool])
      this.aim = this.tool === 'lowpass' ? { id: this.tool, ...this.session.defaultLineFor(wx, wy) } : { id: this.tool, x: wx, y: wy };
  }

  onTap(sx, sy, wx, wy, ptype) {
    audio.unlock();
    this.closeCtx();
    const s = this.session,
      tool = this.tool;
    if (tool && UNITS[tool] && s.phase === 'plan') {
      // Touch places in two taps: the first shows the ghost and its range, the second confirms it.
      if (ptype !== 'mouse') {
        const prev = this.pending;
        const snap = s.preview(tool, wx, wy);
        if (prev && prev.snap.ok && Math.hypot(prev.snap.x - snap.x, prev.snap.y - snap.y) < 10 / this.app.renderer.cam.zoom + 4)
          return this.commitPlace(tool, prev.x, prev.y, sx, sy);
        this.pending = { x: wx, y: wy, snap };
        if (!snap.ok) this.denied(snap.reason, wx, wy);
        else audio.ui('tick');
        return;
      }
      return this.commitPlace(tool, wx, wy, sx, sy);
    }
    if (tool === 'hold') {
      if (s.phase === 'plan') {
        const r = s.place('hold', wx, wy);
        if (!r.ok) this.denied(r.reason, wx, wy);
        else this.placed('hold', wx, wy, sx, sy);
      } else if (s.holdCount() < STEER.holds) {
        s.sim.command({ type: 'hold', x: wx, y: wy, owner: s.officer });
        this.placed('hold', wx, wy, sx, sy);
      } else this.denied('place.limit', wx, wy);
      return;
    }
    if (tool && ABILITIES[tool] && s.phase === 'run') {
      const a = tool === 'lowpass' ? s.defaultLineFor(wx, wy) : { x: wx, y: wy };
      if (s.callIn(tool, a.x, a.y, a.x2, a.y2)) {
        this.coach?.event('callin:' + tool);
        if (tool === 'lowpass') this.watchLowPass();
        this.setTool(null);
      }
      return;
    }
    const site = s.phase === 'plan' && !tool ? s.outbreaks.find(o => Math.hypot(o.x - wx, o.y - wy) < HOT_ZONE) : null;
    if (site) {
      audio.ui('tick');
      this.showSiteCard(site);
      this.tick('site');
      return;
    }
    const u = this.unitAt(wx, wy);
    if (u) {
      if (s.phase === 'run' && u.type === 'gate' && ptype === 'mouse') {
        this.toggleGate(u);
        return;
      }
      audio.ui('tick');
      this.showUnitCard(u);
      return;
    }
    if (this.selectedId) {
      this.selectedId = null;
      this.closeCard();
    }
  }

  commitPlace(type, x, y, sx, sy) {
    const r = this.session.place(type, x, y);
    this.pending = null;
    if (!r.ok) return this.denied(r.reason, x, y);
    this.placed(type, r.rec.x, r.rec.y, sx, sy);
    if (this.ticks) this.checkStep(type, r.rec);
  }

  placed(type, x, y, sx, sy) {
    const cam = this.app.renderer.cam;
    audio.stamp(((sx ?? cam.w / 2) / cam.w) * 2 - 1);
    this.app.renderer.fx.ingest([{ k: 'stamp', x, y }]);
    if (!this.app.reduced) cam.kick(0, 1.5);
    this.stamped = { sx: sx ?? 0, sy: sy ?? 0 };
    this.flashAlloc();
    this.refresh();
  }

  // Refusals are written on the plan next to the pointer, where you were already looking.
  denied(reason, x, y) {
    audio.ui('knock');
    this.note = { x, y, text: t(reason), until: performance.now() + 1500 };
  }

  flashAlloc() {
    const n = this.els.num;
    if (!n) return;
    n.classList.add('flash');
    setTimeout(() => n.classList.remove('flash'), 180);
  }

  onLongPress(sx, sy, wx, wy) {
    audio.unlock();
    const s = this.session;
    const u = this.unitAt(wx, wy, 26);
    const st = this.steeringAt(wx, wy);
    const items = [];
    let title = '';
    if (u) {
      title = t('ctx.title', { unit: t('unit.' + u.type), street: u.street || gridRef(u.x, u.y) });
      if (s.phase === 'plan') items.push([t('ctx.remove'), () => this.removePlaced(u.id)]);
      if (s.phase === 'run' && u.type === 'gate') items.push([u.open ? t('ctx.close') : t('ctx.open'), () => this.toggleGate(u)]);
      if (s.phase === 'run' && u.type === 'charge') items.push([t('ctx.detonate'), () => s.sim.command({ type: 'detonate', id: u.id })]);
      items.push([t('ctx.info'), () => this.showUnitCard(u)]);
    } else if (st) {
      title = t('unit.' + st.kind);
      if (s.phase === 'plan') items.push([t('ctx.remove'), () => this.removePlaced(st.item.id)]);
      else if (st.kind === 'hold') items.push([t('ctx.release'), () => s.sim.command({ type: 'release', id: st.item.id })]);
      else items.push([t('ctx.remove'), () => s.sim.command({ type: 'removeCorridor', id: st.item.id })]);
    }
    if (this.tool) {
      title ||= t(UNITS[this.tool] ? 'unit.' + this.tool : ABILITIES[this.tool] ? 'ab.' + this.tool : 'unit.' + this.tool);
      items.push([t('ctx.cancel'), () => this.setTool(null)]);
    }
    if (!items.length) return;
    this.openCtx(sx, sy, title, items);
  }

  openCtx(sx, sy, title, items) {
    this.closeCtx();
    const el = h(
      'div.slip',
      { role: 'menu' },
      h('h4', null, title),
      items.map(([label, fn]) =>
        button(label, () => {
          this.closeCtx();
          fn();
          this.refresh();
        }),
      ),
    );
    el.style.left = Math.min(sx, innerWidth - 230) + 'px';
    el.style.top = Math.max(8, Math.min(sy, innerHeight - 80 - items.length * 48)) + 'px';
    ui().append(el);
    this.els.ctx = el;
    el.querySelector('button')?.focus();
  }
  closeCtx() {
    if (this.els.ctx) {
      dismiss(this.els.ctx);
      this.els.ctx = null;
    }
  }

  onDragStart(wx, wy) {
    if (this.tool === 'corridor') {
      if (this.session.corridorCount() >= STEER.corridors) {
        this.denied('place.limit', wx, wy);
        return false;
      }
      this.drawPts = [wx, wy];
      return true;
    }
    if (this.tool === 'lowpass' && this.session.phase === 'run') {
      this.aim = { id: 'lowpass', x: wx, y: wy, x2: wx + 1, y2: wy, dragging: true };
      return true;
    }
    return false;
  }
  onDragMove(wx, wy) {
    if (this.drawPts) {
      const n = this.drawPts.length;
      if (Math.hypot(wx - this.drawPts[n - 2], wy - this.drawPts[n - 1]) > 4) {
        this.drawPts.push(wx, wy);
        audio.scratch(0.8);
      }
    } else if (this.aim?.dragging) {
      this.aim.x2 = wx;
      this.aim.y2 = wy;
    }
  }
  onDragEnd(wx, wy) {
    const s = this.session;
    if (this.drawPts) {
      const r = s.addCorridor(this.drawPts);
      this.drawPts = null;
      if (!r.ok) this.denied(r.reason, wx, wy);
      else this.placed('corridor', wx, wy);
      this.showToolCard('corridor');
    } else if (this.aim?.dragging) {
      const a = this.aim;
      const line = Math.hypot(a.x2 - a.x, a.y2 - a.y) < 12 ? s.defaultLineFor(a.x, a.y) : a;
      if (s.callIn('lowpass', line.x, line.y, line.x2, line.y2)) {
        this.coach?.event('callin:lowpass');
        this.watchLowPass();
        this.setTool(null);
      }
      this.aim = null;
    }
  }
  onDragCancel() {
    this.drawPts = null;
    if (this.aim) this.aim.dragging = false;
  }

  removePlaced(id) {
    const p = this.session.remove(id);
    if (!p) return;
    audio.ui('tick');
    if (UNITS[p.type]) toast(t('place.removed', { unit: t('unit.' + p.type), cost: fmt(UNITS[p.type].cost) }), { ms: 1800 });
    this.selectedId = null;
    this.closeCard();
    this.refresh();
  }

  toggleGate(u) {
    this.session.sim.command({ type: 'gate', id: u.id });
    this.log({ key: 'gateToggle.' + (u.open ? 'close' : 'open'), params: { street: u.street }, t: this.session.sim.time, level: 'info' });
  }

  undo() {
    if (this.session.phase !== 'plan') return;
    if (this.session.undo()) {
      audio.ui('tick');
      this.refresh();
    } else audio.ui('knock');
  }
  redo() {
    if (this.session.phase !== 'plan') return;
    if (this.session.redo()) {
      audio.ui('tick');
      this.refresh();
    } else audio.ui('knock');
  }

  switchOfficer(i) {
    const s = this.session;
    if (s.officer === i) return;
    audio.ui('tick');
    if (s.phase === 'plan') this.handover(i);
    else {
      s.officer = i;
      this.refresh();
    }
  }

  handover(i) {
    const s = this.session;
    s.officer = i;
    const n = i ? 'II' : 'I';
    const box = h('div.handover');
    const go = button(
      t('hud.ready'),
      () => {
        dismiss(box);
        this.refresh();
      },
      { cls: 'primary', key: 'Enter', sound: 'staple' },
    );
    box.append(
      h(
        'div.slip-card',
        null,
        h('span.label', null, t('coop.pick')),
        h('div.who', null, t('hud.officer', { n })),
        h('span.label', null, t('hud.allocation')),
        h('div.alloc-big', null, fmt(s.remaining(i))),
        i ? h('p', null, t('coop.second')) : null,
        go,
      ),
    );
    ui().append(box);
    go.focus();
    this.setTool(null);
    this.refresh();
  }

  go() {
    const s = this.session;
    if (s.phase !== 'plan') return;
    audio.unlock();
    audio.ui('staple');
    this.setTool(null);
    s.start();
    this.app.onRunStart?.(s);
    audio.siren('alert');
    audio.startBed();
    setTimeout(() => audio.motif('state'), 2500);
    this.fillTray();
    this.app.renderer.fx.clear();
    s.sim.event('siren', {}, null, null, 'info');
    document.body.dataset.phase = 'run';
    if (this.ticks) this.skipped = new Set(['site', 'shelter', 'wardens', 'block'].filter(k => !this.ticks.has(k)));
    this.tick('siren');
    if (this.els.checklist) this.els.checklist.classList.add('small');
    this.refresh();
  }

  // Throwing a night away asks twice once there's more than ten seconds of it to lose, whichever way you ask.
  endRun(how) {
    const s = this.session;
    if (s.phase !== 'run') return;
    const armed = this.endArmed?.how === how && performance.now() - this.endArmed.at < 2500;
    if (s.sim.time < 10 || armed) {
      this.endArmed = null;
      return how === 'restart' ? this.app.restartRun() : this.app.replan();
    }
    this.endArmed = { how, at: performance.now() };
    audio.ui('tick');
    toast(t(how === 'restart' ? 'hud.restartAgain' : 'hud.replanAgain'), { ms: 2500, urgent: true });
  }

  setSpeed(i) {
    const s = this.session;
    if (s.phase !== 'run') return;
    s.setSpeed(i);
    if (i === 0 && !this.els.paused) {
      this.els.paused = h('div.paused-mark', null, t('hud.paused.stamp'));
      ui().append(this.els.paused);
    }
    if (i !== 0 && this.els.paused) {
      dismiss(this.els.paused);
      this.els.paused = null;
    }
    this.refresh();
  }

  // The pause menu is a divider pulled out of the binder from the right edge.
  openMenu() {
    const s = this.session;
    const wasSpeed = s.speedIndex;
    if (s.phase === 'run') this.setSpeed(0);
    const resume = () => {
      if (s.phase === 'run' && wasSpeed) this.setSpeed(wasSpeed);
    };
    const close = (andResume = true) => {
      dismiss(this.els.tabDim);
      dismiss(this.els.tab);
      this.els.tab = null;
      this.menuClose = null;
      if (andResume) resume();
    };
    const row = (label, key, fn) =>
      h(
        'li',
        null,
        h(
          'button',
          {
            type: 'button',
            onclick: () => {
              audio.ui('tick');
              fn();
            },
          },
          h('span.t', null, label),
          key ? h('span.r', null, kbd(key)) : h('span'),
        ),
      );
    const items = [row(t('menu.resume'), 'Esc', close)];
    if (s.phase === 'run') {
      items.push(
        row(t('menu.restart'), '⇧R', () => {
          close();
          this.app.restartRun();
        }),
      );
      items.push(
        row(t('menu.replan'), 'P', () => {
          close();
          this.app.replan();
        }),
      );
    } else
      items.push(
        row(t('menu.clear'), null, () => {
          s.clear();
          this.refresh();
          close();
        }),
      );
    items.push(
      // A binder page keeps the night paused until it is closed.
      row(t('menu.settings'), null, () => {
        close(false);
        this.app.openSettings(resume);
      }),
    );
    items.push(
      row(t('menu.quit'), null, () => {
        close();
        this.app.quitToFiles();
      }),
    );
    this.els.tabDim = h('div.dim', { onclick: close });
    this.els.tab = h(
      'aside.tabpanel',
      { role: 'dialog', 'aria-label': t('hud.menu') },
      h('h3', null, `${t('hud.menu')}: ${s.map.name}`),
      h('ol.toc', null, items),
    );
    ui().append(this.els.tabDim, this.els.tab);
    this.menuClose = close;
    this.els.tab.querySelector('button').focus();
  }

  buildChecklist(root) {
    this.ticks = new Set();
    const list = h('ol');
    const el = h(
      'aside.checklist',
      { role: 'complementary', 'aria-label': t('tut.title') },
      h('h3', null, t('tut.title'), h('span.count')),
      h('p', null, t('tut.lead')),
      list,
    );
    this.els.checklist = el;
    this.els.checkList = list;
    root.append(el);
    this.renderChecklist();
  }
  renderChecklist() {
    if (!this.els.checkList) return;
    const next = TUTORIAL.find(k => !this.ticks.has(k) && !this.skipped?.has(k));
    this.els.checklist.querySelector('.count').textContent = `${this.ticks.size}/${TUTORIAL.length}`;
    this.els.checkList.replaceChildren(
      ...TUTORIAL.map(k =>
        h(
          `li${this.ticks.has(k) ? '.done' : this.skipped?.has(k) ? '.skipped' : ''}${k === next ? '.next' : ''}`,
          null,
          h('i'),
          t('tut.' + k),
        ),
      ),
    );
    if (!next) {
      const missed = TUTORIAL.filter(k => !this.ticks.has(k)).length;
      this.els.checkList.replaceChildren(h('li.next', null, h('i'), missed ? t('tut.doneSkipped', { n: missed }) : t('tut.done')));
      setTimeout(() => {
        dismiss(this.els.checklist);
        this.els.checklist = null;
      }, 5000);
    }
  }
  // "Along a street full of cases": the step ticks only if the bomber actually puts cases down.
  watchLowPass() {
    if (!this.ticks) return;
    const sim = this.session.sim,
      before = sim.stats.killsBy.lowpass || 0;
    clearInterval(this.lowPassWatch);
    const started = sim.time;
    this.lowPassWatch = setInterval(() => {
      if (this.ended || this.session.sim !== sim) return clearInterval(this.lowPassWatch);
      if ((sim.stats.killsBy.lowpass || 0) > before) {
        clearInterval(this.lowPassWatch);
        this.tick('callin');
      } else if (sim.time - started > 12) clearInterval(this.lowPassWatch);
    }, 250);
  }

  // The first-night steps make spatial promises, so they're checked against the plan, not the unit type.
  checkStep(type, rec) {
    const s = this.session;
    if (type === 'shelter') {
      const g = s.ghosts;
      let near = 0;
      for (let i = 0; i < g.length; i += 2) if (Math.hypot(g[i] - rec.x, g[i + 1] - rec.y) < 70) near++;
      if (near >= 6) this.tick('shelter');
    } else if (type === 'wardens') {
      const shelters = s.placements.filter(p => p.type === 'shelter');
      const between = s.outbreaks.some(o => shelters.some(p => distToSeg(rec.x, rec.y, o.x, o.y, p.doorX ?? p.x, p.doorY ?? p.y) < 60));
      if (between) this.tick('wardens');
    } else if (type === 'barricade' || type === 'gate') this.tick('block');
  }

  tick(step) {
    if (!this.ticks || this.ticks.has(step)) return;
    this.ticks.add(step);
    audio.staple();
    this.renderChecklist();
  }

  log(e) {
    const p = h(`p.${e.level === 'bad' || e.level === 'warn' ? 'bad' : e.level === 'good' ? 'good' : 'info'}`);
    const text = h('span');
    p.append(h('span.t', null, clock(e.t)), text);
    const params = { ...e.params };
    if (params.unit) params.unit = t('unit.' + params.unit);
    if (typeof params.rate === 'string' && getLang() !== 'en') params.rate = params.rate.replace('.', ',');
    for (const k of ['street', 'name'])
      if (k in params && !params[k]) params[k] = e.x != null ? t('misc.square', { ref: gridRef(e.x, e.y) }) : t('misc.thatStreet');
    const msg = t('ev.' + e.key, params);
    // The log keeps whole entries: measure the full line, drop the oldest entries until it fits, then type it.
    const log = this.els.log;
    text.textContent = msg;
    log.append(p);
    // The log stacks from the bottom, so overflow goes upward: drop entries whose top is above the strip.
    const top = log.getBoundingClientRect().top + 2;
    while (log.children.length > 1 && log.firstElementChild.getBoundingClientRect().top < top) log.firstElementChild.remove();
    typeInto(text, msg, { reduced: this.app.reduced });
    audio.typebar(0.5);
    const lines = log.querySelectorAll('p');
    lines.forEach((l, i) => l.classList.toggle('old', i < lines.length - 3));
    // A strip is news for about 8 seconds of game time; after that the log has it and the strip would only mislead.
    const sim = this.session.sim;
    const stale = () => !sim || sim.time - e.t > 8;
    const ms = 3200 / Math.max(1, this.session.speed || 1);
    // The strip is the headline; the full sentence is in the log underneath.
    const head = has('tg.' + e.key) ? t('tg.' + e.key, params) : msg;
    if (['bridgeLost', 'gateBreached', 'shelterBreached', 'padOverrun', 'barricadeDown', 'unitLost', 'arrivals'].includes(e.key))
      toast(head, {
        level: 'bad',
        sub: e.x != null ? gridRef(e.x, e.y) : undefined,
        urgent: e.key === 'shelterBreached' || e.key === 'padOverrun',
        stale,
        ms: Math.max(1400, ms),
      });
    else if (e.key === 'shelterFull' || e.key === 'lift') toast(head, { level: 'good', stale, ms: Math.max(1400, ms) });
    if (e.key === 'shelterFull') audio.motif('full');
    if (e.key === 'shelterBreached' || e.key === 'padOverrun') audio.motif('breach');
  }

  ingest() {
    const sim = this.session.sim;
    if (!sim) return;
    while (this.session.logCursor < sim.log.length) {
      const e = sim.log[this.session.logCursor++];
      if (e.key === 'won' || e.key.startsWith('lost')) continue;
      this.log(e);
    }
    const fx = sim.fx;
    if (!fx.length) return;
    const r = this.app.renderer,
      cam = r.cam;
    r.fx.ingest(fx);
    for (const e of fx) {
      const x = e.x ?? e.x1,
        y = e.y ?? e.y1;
      if (x == null) continue;
      const [sx, sy] = cam.toScreen(x, y);
      const pan = (sx / cam.w) * 2 - 1;
      const off = Math.max(0, Math.hypot(sx - cam.w / 2, sy - cam.h / 2) / Math.max(cam.w, cam.h) - 0.25);
      switch (e.k) {
        case 'shot':
          audio.report(e.unit, pan, off);
          break;
        case 'boom':
          audio.thud(Math.min(1, e.r / 26), pan, off);
          if (!this.app.reduced) cam.shake(Math.min(7, e.r * 0.25 * Math.max(0, 1 - off * 1.5)));
          break;
        case 'infect':
          if (off < 0.3) audio.bite(pan);
          break;
        case 'breach':
          audio.crash(pan);
          if (!this.app.reduced) r.hitStop(70);
          break;
        case 'lift':
          audio.chop(pan, off);
          break;
        case 'bridge':
          audio.collapse(pan);
          r.markBridgeDestroyed(e.id);
          if (!this.app.reduced) {
            cam.shake(7);
            r.hitStop(70);
          }
          break;
        case 'gate':
          audio.clank(pan);
          break;
        case 'thump':
          audio.report('mortar', pan, off + 0.3);
          break;
      }
    }
    fx.length = 0;
  }

  frame(dt) {
    const s = this.session;
    let alpha = 1;
    if (s.phase === 'run') {
      alpha = s.advance(dt);
      this.ingest();
      if (s.sim.state !== 'running' && !this.ended) this.finish();
    }
    this.refreshTick = (this.refreshTick || 0) + dt;
    if (this.refreshTick > 0.2) {
      this.refreshTick = 0;
      this.refresh();
    }
    if (this.els.fps) this.els.fps.textContent = `${Math.round(this.app.fps)} fps, ${s.sim ? s.sim.n : s.ghosts.length / 2}`;
    let preview = null,
      hoverName = null;
    const note = this.note && performance.now() < this.note.until ? this.note : null;
    if (this.tool && UNITS[this.tool] && s.phase === 'plan' && !this.stamped) {
      const at =
        this.pending || (this.hover ? { x: this.hover.x, y: this.hover.y, snap: s.preview(this.tool, this.hover.x, this.hover.y) } : null);
      const owned = at && !at.snap.ok && at.snap.reason === 'place.occupied' ? this.unitAt(at.x, at.y, 26) : null;
      if (owned) hoverName = { x: owned.x, y: owned.y, text: owned.name || t('unit.' + owned.type), tone: 'ink' };
      else if (at) {
        const snap = at.snap;
        const where = snap.street || gridRef(snap.x, snap.y);
        const text = snap.ok
          ? this.pending
            ? t('place.placed', { unit: t('unit.' + this.tool), street: where }) + (matchMedia('(pointer: coarse)').matches ? '' : ' ↵')
            : this.tool === 'shelter'
              ? t('place.shelterAt', { name: snap.name || where, cap: s.capacityOf({ type: 'shelter', cap: snap.cap }) })
              : where
          : note
            ? ''
            : t(snap.reason);
        preview = { type: this.tool, snap, owner: s.officer, rangeMul: (s.mods.rangeMul?.[this.tool] || 1) * s.rules.rangeMul, text };
      }
    }
    const view = s.view({ alpha, preview, aim: this.aim, selectedId: this.selectedId, note: note || hoverName });
    if (this.coach) view.coach = this.coach.frame();
    if (this.drawPts && this.drawPts.length >= 4) view.corridors = [...view.corridors, { pts: this.drawPts }];
    return view;
  }

  finish() {
    this.ended = true;
    const won = this.session.sim.state === 'won';
    audio.stopBed();
    audio.siren(won ? 'clear' : 'lost');
    if (won) setTimeout(() => audio.motif('clear'), 1200);
    this.setTool(null);
    if (this.els.paused) {
      dismiss(this.els.paused);
      this.els.paused = null;
    }
    setTimeout(() => this.app.showResults(this.session), this.app.reduced ? 300 : 1300);
  }

  setTally(rows) {
    const el = this.els.tally;
    if (el.children.length !== rows.length) el.replaceChildren(...rows.map(() => h('div', null, h('span'), h('b.mono'))));
    rows.forEach(([cls, label, value], i) => {
      const d = el.children[i];
      d.className = cls;
      if (d.firstChild.textContent !== label) d.firstChild.textContent = label;
      const v = String(value);
      if (d.lastChild.textContent !== v) d.lastChild.textContent = v;
    });
  }

  refresh() {
    const s = this.session,
      els = this.els;
    if (!els.num) return;
    const sim = s.sim;
    const pop = s.mission.population;
    els.name.textContent = s.map.name;
    if (s.phase === 'plan' || !sim) {
      els.big.textContent = fmt(pop);
      els.bigLabel.textContent = t('hud.population');
      const next = s.arrivals[0];
      this.setTally([
        ['bad', t('hud.cases'), fmt(s.outbreaks.reduce((a, o) => a + o.count, 0))],
        ['', t('hud.sites'), s.outbreaks.length],
        ['', t('hud.dawn'), clock(s.mission.timeLimit)],
      ]);
      els.bar.style.display = 'none';
      els.clk.style.display = next ? '' : 'none';
      if (next) {
        els.clk.firstChild.textContent = t('hud.arriving', { n: next.count, road: next.road });
        els.clk.lastChild.textContent = clock(next.t);
      }
      els.phase.textContent = t('hud.planning');
    } else {
      const c = sim.lastCounts || sim.counts();
      els.big.textContent = fmt(c.civ);
      els.bigLabel.textContent = t('hud.out');
      this.setTally([
        ['safe', t('hud.sheltered'), fmt(c.sheltered)],
        ['bad', t('hud.cases'), fmt(c.z + c.turning)],
        ['', t('hud.lost'), fmt(Math.max(0, pop - c.civ - c.sheltered))],
      ]);
      const total = sim.n;
      const bars = els.bar.children;
      bars[0].style.width = (c.civ / total) * 100 + '%';
      bars[1].style.width = (c.sheltered / total) * 100 + '%';
      bars[2].style.width = ((c.z + c.turning) / total) * 100 + '%';
      bars[3].style.width = (Math.max(0, pop - c.civ - c.sheltered) / total) * 100 + '%';
      els.bar.style.display = '';
      els.clk.style.display = '';
      const left = s.mission.timeLimit - sim.time;
      els.clk.firstChild.textContent = t('hud.dawn');
      els.clk.lastChild.textContent = clock(left);
      els.clk.classList.toggle('late', left < 60);
      els.phase.textContent = t(s.speed === 0 ? 'hud.paused' : 'hud.running');
      audio.setTension(Math.min(1, (c.z + c.turning) / Math.max(30, pop * 0.25)));
    }
    const rem = s.phase === 'plan' ? s.remaining() : sim ? sim.budget[s.officer] - sim.stats.spent[s.officer] : 0;
    els.num.textContent = fmt(rem);
    els.of.textContent = t('hud.of', { n: fmt(s.budget[s.officer]) });
    els.alloc.classList.toggle('run', s.phase === 'run');
    els.acts.style.display = s.phase === 'run' ? '' : 'none';
    if (els.officers) [...els.officers.children].forEach((b, i) => b.classList.toggle('on', i === s.officer));
    [...els.speed.children].forEach((b, i) => b.classList.toggle('on', i === s.speedIndex));
    if (s.phase === 'plan') {
      for (const [id, el] of Object.entries(this.toolEls)) if (UNITS[id]) el.classList.toggle('broke', UNITS[id].cost > rem);
      if (els.undo) {
        els.undo.disabled = !s.undoStack.length;
        els.redo.disabled = !s.redoStack.length;
      }
    } else if (sim) {
      const own = sim.abilities[s.officer] || {};
      for (const [id, el] of Object.entries(this.toolEls)) {
        const a = own[id];
        if (!a) continue;
        const total = (s.mission.abilities?.[id] || 0) + sim.rules.extraCharges + (s.mods.charges?.[id] || 0);
        const sig = `${total}:${a.charges}`;
        if (el._sig !== sig) {
          el._sig = sig;
          el._cost.replaceChildren(...Array.from({ length: total }, (_, k) => h(`i${k < a.charges ? '.on' : ''}`)));
        }
        el._dial.style.transform = `scaleY(${a.cd > 0 && a.charges > 0 ? Math.min(1, a.cd / ABILITIES[id].cooldown) : 0})`;
        el.classList.toggle('broke', a.charges <= 0);
      }
    }
  }

  resized() {
    const mode = layoutMode();
    if (mode !== this.layout) {
      this.layout = mode;
      this.placeSpeed();
    }
  }

  key(e) {
    const k = e.key;
    const s = this.session;
    if (k === 'Escape') {
      if (this.app.overlayOpen) return;
      if (this.els.ctx) return this.closeCtx();
      if (this.menuClose) return this.menuClose();
      if (this.els.card && !this.tool && !this.selectedId) return this.closeCard();
      if (this.tool || this.selectedId) {
        this.setTool(null);
        this.closeCard();
        this.selectedId = null;
        return;
      }
      return this.openMenu();
    }
    if ((e.ctrlKey || e.metaKey) && (k === 'z' || k === 'Z')) {
      e.preventDefault();
      return e.shiftKey ? this.redo() : this.undo();
    }
    if ((e.ctrlKey || e.metaKey) && (k === 'y' || k === 'Y')) {
      e.preventDefault();
      return this.redo();
    }
    if (k === 'Enter' && s.phase === 'plan') {
      if (this.pending?.snap.ok) return this.commitPlace(this.tool, this.pending.x, this.pending.y);
      if (document.activeElement?.closest?.('button') && document.activeElement !== this.els.go) return;
      // Enter arms the siren; a second Enter within two seconds sounds it. A click on the button is already deliberate.
      if (this.armed && performance.now() - this.armed < 2000) return this.go();
      this.armed = performance.now();
      audio.ui('tick');
      this.els.go?.classList.add('armed');
      this.els.go?.setAttribute('data-armed', t('hud.sirenAgain'));
      setTimeout(() => this.els.go?.classList.remove('armed'), 2000);
      return;
    }
    if ((k === 'Delete' || k === 'Backspace') && this.selectedId && s.phase === 'plan') return this.removePlaced(this.selectedId);
    if (k === 'c' || k === 'C') return this.setTool(this.tool === 'corridor' ? null : 'corridor');
    if (k === 'h' || k === 'H') return this.setTool(this.tool === 'hold' ? null : 'hold');
    if (s.coop && k === 'Tab') {
      e.preventDefault();
      return this.switchOfficer(1 - s.officer);
    }
    // Run keys come before tool keys: R is a call-in in towns with four of them, Shift+R is always Restart.
    if (s.phase === 'run' && (k === 'r' || k === 'R') && e.shiftKey) return this.endRun('restart');
    if (s.phase === 'run' && (k === 'p' || k === 'P') && !e.shiftKey) return this.endRun('replan');
    const mapped = this.keyMap[k.toUpperCase()];
    if (mapped) return this.setTool(this.tool === mapped ? null : mapped);
    if (s.phase === 'run') {
      if (k === ' ') {
        e.preventDefault();
        return this.setSpeed(s.speedIndex === 0 ? this.lastSpeed || 2 : ((this.lastSpeed = s.speedIndex), 0));
      }
      if (k === ',' || k === '<') return this.setSpeed(Math.max(1, s.speedIndex - 1));
      if (k === '.' || k === '>') return this.setSpeed(s.speedIndex + 1);
    }
    const cam = this.app.renderer.cam;
    if (k === 'ArrowLeft') cam.panBy(60, 0, false);
    else if (k === 'ArrowRight') cam.panBy(-60, 0, false);
    else if (k === 'ArrowUp') cam.panBy(0, 60, false);
    else if (k === 'ArrowDown') cam.panBy(0, -60, false);
    else if (k === '+' || k === '=') cam.zoomAt(cam.w / 2, cam.h / 2, 1.25);
    else if (k === '-' || k === '_') cam.zoomAt(cam.w / 2, cam.h / 2, 0.8);
  }
}
