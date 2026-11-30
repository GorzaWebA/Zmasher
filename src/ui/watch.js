import { h, sheet, button, dismiss, typeInto, ui } from './dom.js';
import { t, fmt, clock, words } from '../i18n/i18n.js';
import { load, save } from '../game/save.js';
import { audio } from '../audio/audio.js';
import { symbolSVG } from '../render/symbols.js';
import { ABILITY_ORDER } from '../sim/defs.js';
import { pickOutbreaks, pickArrivals } from '../sim/mission.js';
import { WATCH, LEVEL, newWatch, drawFor, watchMission, townRecipe, threatened, fallen, neighbours, standing } from '../game/watch.js';
import { Rng } from '../core/rng.js';

const SVG = 'http://www.w3.org/2000/svg';
const s = (tag, attrs = {}, ...kids) => {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) el.setAttribute(k, v);
  for (const kid of kids.flat()) if (kid != null) el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  return el;
};

// The county page: a sketch map of the nine towns and the roads between them, what happened overnight,
// and the file for whichever town is picked. The town's own plan shows behind, as the case files do.
export class WatchScreen {
  constructor(app) {
    this.app = app;
    const d = load();
    if (!d.watch) {
      d.watch = newWatch();
      save();
    }
    this.state = d.watch;
    const th = threatened(this.state).sort((a, b) => b.level - a.level);
    this.index = this.state.over ? 4 : (th[0]?.id ?? 4);
  }

  mount() {
    const w = this.state;
    this.map = h('div.county-map', { html: '' });
    this.map.append(this.drawCounty());
    const head = w.over
      ? h('p.over.mono', null, this.overLine())
      : h(
          'div.night',
          null,
          h('b', null, t('watch.night', { n: w.night, total: WATCH.nights })),
          h('span', null, t('watch.fallenCount', { n: fallen(w).length, max: WATCH.fallen })),
        );
    const overnight = this.overnight();
    const intro = w.night === 1 && !w.over ? h('p.note', null, t('watch.lead')) : null;
    this.newBtn = button(t('watch.new'), () => this.startNew(), { cls: 'ghost', sound: 'page' });
    const back = button(t('files.back'), () => this.app.toCover(), { cls: 'ghost', key: 'Esc', sound: 'page' });
    this.el = sheet({
      cls: 'county',
      sec: '§2',
      title: t('watch.title'),
      body: [head, this.map, intro, overnight, h('div.row.back-row', null, back, h('span.spacer'), this.newBtn)],
    });
    ui().append(this.el);
    this.select(this.index, true);
  }

  overLine() {
    const w = this.state;
    const n = standing(w);
    if (w.over === 'fallen') return t('watch.over.fallen', { n: w.night - 1 });
    return t(w.night > WATCH.nights ? 'watch.over.held' : 'watch.over.quiet', { standing: words(n) });
  }

  overnight() {
    const w = this.state;
    if (!w.changes?.length) return null;
    const name = id => w.towns[id].name;
    return h(
      'div.overnight',
      null,
      h('h3.label', null, t('watch.overnight', { n: w.night - 1 })),
      h(
        'ul',
        null,
        w.changes.map(c =>
          h(
            `li.${c.to === LEVEL.FALLEN ? 'bad' : c.to === LEVEL.CLEAR ? 'good' : 'warn'}`,
            null,
            t(`watch.ch.${c.why}${c.why === 'left' ? '.' + c.to : ''}`, { name: name(c.town), from: c.from != null ? name(c.from) : '' }),
          ),
        ),
      ),
    );
  }

  // The county as an officer would sketch it: roads as dashed lines, the river, a box per town ringed in red
  // as it gets worse, filled red once it's fallen, ticked blue once it's held.
  drawCounty() {
    const w = this.state;
    const rng = new Rng('watch:' + w.seed + ':river');
    const y0 = rng.range(30, 46),
      y1 = rng.range(20, 56),
      y2 = rng.range(20, 56),
      y3 = rng.range(30, 46);
    const svg = s('svg', { viewBox: '0 0 100 78', class: 'countymap', role: 'group', 'aria-label': t('watch.mapLabel') });
    svg.append(s('path', { d: `M-2 ${y0} C 30 ${y1}, 66 ${y2}, 102 ${y3}`, class: 'river' }));
    for (const [a, b] of w.links) {
      const A = w.towns[a],
        B = w.towns[b];
      const hot = A.level === LEVEL.FALLEN || B.level === LEVEL.FALLEN;
      svg.append(s('line', { x1: A.x, y1: A.y, x2: B.x, y2: B.y, class: hot ? 'road hot' : 'road' }));
    }
    this.marks = [];
    const R = { s: 2.6, m: 3.2, l: 3.9 };
    // Each name goes below its town if there's room, else above, right or left: wherever it misses the other
    // names and every town's rings.
    const taken = w.towns.map(tw => {
      const r = R[tw.size] + (tw.level === LEVEL.SPREADING ? 4.4 : tw.level === LEVEL.REPORTED ? 2.4 : 0.5);
      return [tw.x - r, tw.y - r, tw.x + r, tw.y + r];
    });
    const hits = b => taken.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]);
    const labels = w.towns.map(tw => {
      const r = taken[tw.id][2] - tw.x,
        wd = tw.name.length * 1.85 + 0.6;
      const tries = [
        [tw.x, tw.y + r + 3.6, 'middle'],
        [tw.x, tw.y - r - 1.2, 'middle'],
        [tw.x + r + 1, tw.y + 1.2, 'start'],
        [tw.x - r - 1, tw.y + 1.2, 'end'],
      ];
      for (const [x, y, anchor] of tries) {
        const x0 = anchor === 'middle' ? x - wd / 2 : anchor === 'start' ? x : x - wd;
        const box = [x0, y - 3, x0 + wd, y + 0.8];
        if (box[0] < 0.5 || box[2] > 99.5 || box[1] < 0.5 || box[3] > 77.5 || hits(box)) continue;
        taken.push(box);
        return { x, y, anchor };
      }
      return { x: tw.x, y: tw.y + r + 3.6, anchor: 'middle' };
    });
    for (const town of w.towns) {
      const r = R[town.size];
      const g = s('g', {
        class: `town lv${town.level}${town.cleared ? ' held' : ''}`,
        tabindex: 0,
        role: 'button',
        'aria-label': `${town.name}, ${t('watch.level.' + town.level)}`,
      });
      g.append(s('rect', { x: town.x - r - 2.2, y: town.y - r - 2.2, width: 2 * r + 4.4, height: 2 * r + 4.4, class: 'pick' }));
      if (town.level === LEVEL.REPORTED || town.level === LEVEL.SPREADING)
        g.append(s('circle', { cx: town.x, cy: town.y, r: r + 2.4, class: 'ring' }));
      if (town.level === LEVEL.SPREADING) g.append(s('circle', { cx: town.x, cy: town.y, r: r + 4.4, class: 'ring' }));
      g.append(s('rect', { x: town.x - r, y: town.y - r, width: 2 * r, height: 2 * r, class: 'box' }));
      if (town.level === LEVEL.FALLEN)
        g.append(
          s('path', {
            d: `M${town.x - r * 0.6} ${town.y - r * 0.6} L${town.x + r * 0.6} ${town.y + r * 0.6} M${town.x + r * 0.6} ${town.y - r * 0.6} L${town.x - r * 0.6} ${town.y + r * 0.6}`,
            class: 'cross',
          }),
        );
      else if (town.cleared && town.level === LEVEL.CLEAR)
        g.append(
          s('path', {
            d: `M${town.x - r * 0.55} ${town.y} L${town.x - r * 0.1} ${town.y + r * 0.5} L${town.x + r * 0.6} ${town.y - r * 0.5}`,
            class: 'tick',
          }),
        );
      const lb = labels[town.id];
      g.append(s('text', { x: lb.x, y: lb.y, 'text-anchor': lb.anchor, 'font-size': 3.3, class: 'name' }, town.name));
      const pick = () => {
        audio.ui('tick');
        this.select(town.id);
      };
      g.addEventListener('click', pick);
      g.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          e.stopPropagation();
          pick();
        }
      });
      svg.append(g);
      this.marks.push(g);
    }
    return svg;
  }

  select(i, first = false) {
    if (this.left) return;
    this.index = i;
    this.marks.forEach((g, k) => g.classList.toggle('on', k === i));
    this.renderBrief(first);
  }

  renderBrief(first) {
    const w = this.state,
      town = w.towns[this.index];
    const recipe = townRecipe(town);
    const { map, grid } = this.app.city(recipe);
    const live = town.level === LEVEL.REPORTED || town.level === LEVEL.SPREADING;
    // A quiet or fallen town shows the night it would be if it were reported tonight.
    const mission = watchMission(w, live ? town : { ...town, level: LEVEL.REPORTED });
    const outbreaks = pickOutbreaks(map, grid, mission);
    const arrivals = pickArrivals(map, grid, mission);
    this.app.previewCity({ map, grid, mission, outbreaks: live ? outbreaks : [], arrivals: live ? arrivals : [] });
    const draw = drawFor(w);
    const typed = h('p.typed');
    const cases = outbreaks.reduce((a, o) => a + o.count, 0);
    const calls = ABILITY_ORDER.filter(a => draw.abilities[a]);
    const syms = (ids, title) =>
      h(
        'div.store-row',
        null,
        ids.map(id => h('span', { title: title(id), html: symbolSVG(id, { cls: 'mini' }) })),
      );
    const facts = live
      ? h(
          'dl.facts',
          null,
          h('dt', null, t('files.population')),
          h('dd', null, fmt(mission.population)),
          h('dt', null, t('files.sites')),
          h('dd', null, outbreaks.length),
          h('dt', null, t('files.cases')),
          h('dd', null, cases),
          arrivals.length
            ? [
                h('dt', null, t('files.arrivals')),
                h(
                  'dd',
                  null,
                  arrivals.map((a, k) => [k ? ', ' : '', a.count, ' ', t('files.arrivalsAt', { time: clock(a.t) })]),
                ),
              ]
            : null,
          h('dt', null, t('files.allocation')),
          h('dd', null, fmt(mission.budget)),
          h('dt', null, t('files.dawn')),
          h('dd', null, clock(mission.timeLimit)),
          h('dt', null, t('files.fail')),
          h('dd', null, Math.round(mission.failBelow * 100) + '%'),
        )
      : null;
    const store = w.over
      ? null
      : [
          h('h3.label', { style: { margin: '0 0 4px' } }, t('watch.store')),
          syms(draw.units, id => t('unit.' + id)),
          syms(
            calls.flatMap(a => Array(draw.abilities[a]).fill(a)),
            id => t('ab.' + id),
          ),
          h('p.note', null, t('watch.storeNote')),
        ];
    const go = button(t('watch.go', { name: town.name }), () => this.go(), {
      cls: 'primary',
      key: 'Enter',
      sound: 'staple',
      disabled: !live || !!w.over,
    });
    const primary = h('div.row.primary-row', null, h('span.spacer'), go);
    const el = sheet({
      cls: 'brief.watch',
      sec: `§2.${this.index + 1}`,
      title: town.name,
      body: [h(`span.level.lv${town.level}`, null, t('watch.level.' + town.level)), typed, facts, store, primary],
    });
    el.querySelectorAll('.mini').forEach(m => {
      m.style.height = '22px';
      m.style.width = 'auto';
    });
    if (this.brief) this.brief.replaceWith(el);
    else ui().append(el);
    if (!first) el.classList.remove('enter');
    this.brief = el;
    const near = neighbours(w, town.id)
      .map(id => w.towns[id])
      .filter(n => n.level !== LEVEL.FALLEN);
    let line;
    if (town.level === LEVEL.FALLEN) line = t('watch.st.3', { name: town.name, n: town.fell });
    else if (town.level === LEVEL.CLEAR)
      line = town.cleared ? t('watch.st.held', { name: town.name, n: town.cleared }) : t('watch.st.0', { name: town.name });
    else line = t('watch.st.' + town.level, { name: town.name });
    if (live && near.length) line += ' ' + t('watch.roads', { names: near.map(n => n.name).join(', ') });
    typeInto(typed, line, { reduced: this.app.reduced || !first });
  }

  go() {
    const w = this.state,
      town = w.towns[this.index];
    if (w.over || !(town.level === LEVEL.REPORTED || town.level === LEVEL.SPREADING) || this.left) return;
    this.left = true;
    this.app.openWatchNight(town.id);
  }

  startNew() {
    // Throwing away a watch in progress takes a second press.
    if (!this.state.over && this.state.log.length && !this.confirming) {
      this.confirming = true;
      this.newBtn.firstChild.textContent = t('watch.newConfirm');
      return;
    }
    const d = load();
    d.watch = newWatch();
    save();
    this.app.openWatch();
  }

  unmount() {
    dismiss(this.el);
    dismiss(this.brief);
  }

  key(e) {
    if (e.key === 'Escape') this.app.toCover();
    else if (e.key === 'Enter') {
      const on = e.target;
      if (on instanceof Element && on.closest('button, input, select, a, .town')) return;
      e.preventDefault();
      this.go();
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') this.select((this.index + 1) % WATCH.towns);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') this.select((this.index + WATCH.towns - 1) % WATCH.towns);
  }
}
