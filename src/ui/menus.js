import { h, sheet, button, dismiss, typeInto, bandMarks, toast, ui } from './dom.js';
import { t, fmt, clock, words, LANGS, getLang } from '../i18n/i18n.js';
import { CITIES, EXERCISE, missionFor, UPGRADES, UPGRADE_ORDER, STANDARD } from '../game/campaign.js';
import { MUTATORS, MUTATOR_ORDER, applyMutators } from '../sim/mutators.js';
import { pickOutbreaks, pickArrivals, bankOf } from '../sim/mission.js';
import { ACHIEVEMENTS } from '../game/achievements.js';
import { load, save, points } from '../game/save.js';
import { audio } from '../audio/audio.js';
import { symbolSVG } from '../render/symbols.js';
import { ABILITY_ORDER } from '../sim/defs.js';
import { WATCH, fallen, standing } from '../game/watch.js';

export const VERSION = '1.1';

// Title: the binder's contents page. The campaign is what most visits are for, so it leads with the next file
// to open and a box per town; the other five sections sit below as a small index, each with its standing.
export class CoverScreen {
  constructor(app) {
    this.app = app;
  }
  mount() {
    const d = load();
    const done = CITIES.filter(c => d.progress[c.id]?.cleared).length;
    const got = Object.keys(d.achievements).length;
    const coopRuns = Object.keys(d.progress)
      .filter(k => k.endsWith(':coop'))
      .reduce((a, k) => a + d.progress[k].plays, 0);
    const lang = LANGS.find(([k]) => k === getLang())?.[1] || 'English';
    const sheetName = d.customMaps?.[0]?.map?.name;
    const drilled = !!d.progress[EXERCISE.key]?.cleared;
    const w = d.watch;
    const watchLine = !w
      ? t('cover.watch.new')
      : w.over
        ? t('cover.watch.over', { n: standing(w) })
        : t('cover.watch.r', { n: w.night, lost: fallen(w).length, total: WATCH.nights });
    const rows = [
      ['1', 'cover.campaign', t('cover.campaign.r', { done, total: CITIES.length }), () => this.app.openFiles({ coop: false })],
      ['0', 'cover.exercise', drilled ? t('cover.exercise.done') : t('cover.exercise.new'), () => this.app.openExercise()],
      ['2', 'cover.watch', watchLine, () => this.app.openWatch()],
      [
        '3',
        'cover.anycity',
        this.app.lastAnyName ? t('cover.anycity.r', { name: this.app.lastAnyName }) : t('cover.anycity.none'),
        () => this.app.openAnyCity(),
      ],
      [
        '4',
        'cover.coop',
        coopRuns === 0 ? t('cover.coop.none') : coopRuns === 1 ? t('cover.coop.one') : t('cover.coop.r', { n: coopRuns }),
        () => this.app.openFiles({ coop: true }),
      ],
      ['5', 'cover.editor', t('cover.editor.r', { name: sheetName || 'Brennwick' }), () => this.app.openEditor()],
      ['6', 'cover.records', t('cover.records.r', { got, total: ACHIEVEMENTS.length }), () => this.app.openRecords()],
      ['7', 'cover.settings', t('cover.settings.r', { lang, vol: Math.round(d.settings.master * 100) }), () => this.app.openSettings()],
    ];
    this.rows = rows;
    const nextCity = CITIES.find(c => !d.progress[c.id]?.cleared);
    const open = fn => () => {
      audio.unlock();
      audio.ui('page');
      fn();
    };
    const marks = h(
      'span.marks',
      { role: 'img', 'aria-label': rows[0][2] },
      CITIES.map(c => h(`i${d.progress[c.id]?.cleared ? '.on' : ''}`, { title: c.name })),
    );
    const toc = h(
      'ol.toc.contents',
      null,
      h(
        'li.first',
        null,
        h(
          'button',
          { type: 'button', onclick: open(rows[0][3]) },
          h('span.n', null, '§1'),
          h('span.t', null, t('cover.campaign')),
          marks,
          h(
            'span.r',
            null,
            !nextCity ? t('cover.allDone') : drilled || done ? t('cover.next', { city: nextCity.name }) : t('cover.startHere'),
          ),
        ),
      ),
      rows
        .slice(1)
        .map(([n, key, right, fn]) =>
          h(
            'li',
            null,
            h(
              'button',
              { type: 'button', onclick: open(fn) },
              h('span.n', null, '§' + n),
              h('span.t', null, t(key)),
              h('span.r', null, right),
            ),
          ),
        ),
    );
    const body = [
      h('div.cover-form', null, h('span.label', null, t('cover.form')), h('span.label', null, t('cover.rev'))),
      h('h1', null, 'ZMASHER'),
      h('p.sub', null, t('cover.sub')),
      h('p.issued', null, t('cover.issued')),
      toc,
      h('div.cover-foot', null, h('span', null, t('cover.foot')), h('span.mono', null, 'v' + VERSION)),
    ];
    this.el = h('section.sheet.cover.enter', { role: 'region', 'aria-label': 'Zmasher' }, h('div.sheet-body', null, body));
    this.note = h('aside.cover-note.enter', null, h('b', null, t('cover.note.title')), t('cover.note'));
    ui().append(this.el, this.note);
    this.app.fitCover();
  }
  unmount() {
    dismiss(this.el);
    dismiss(this.note);
  }
  key(e) {
    const r = this.rows.find(([n]) => n === e.key);
    if (r) {
      audio.unlock();
      audio.ui('page');
      r[3]();
    }
  }
}

// Facts a briefing can quote, measured from the map and the mission rather than written by hand.
export function briefFacts(app, city, mutators = []) {
  const { map, grid } = app.city({ ...city.map, name: city.name });
  const base = missionFor(city);
  const { mission } = applyMutators(base, mutators);
  const outbreaks = pickOutbreaks(map, grid, mission);
  const arrivals = pickArrivals(map, grid, mission);
  const plain = pickOutbreaks(map, grid, base);
  const usual = pickArrivals(map, grid, base);
  return {
    baseArrivals: usual,
    map,
    grid,
    base,
    mission,
    outbreaks,
    arrivals,
    baseSites: plain.length,
    baseCases: plain.reduce((a, o) => a + o.count, 0),
    sites: outbreaks.length,
    cases: outbreaks.reduce((a, o) => a + o.count, 0),
    river: map.rivers?.[0]?.name?.replace(/^River /, '').replace(/ Canal$/, '') || '',
    bridges: words(grid.bridgeCount),
    side: t('side.' + (bankOf(map, outbreaks[0]?.x ?? 0, outbreaks[0]?.y ?? 0) || 'north')),
    road: arrivals[0]?.road || '',
    time: arrivals[0] ? clock(arrivals[0].t) : '',
  };
}

export class FilesScreen {
  constructor(app, { coop = false } = {}) {
    this.app = app;
    this.coop = coop;
    const d = load();
    const firstOpen = CITIES.findIndex(c => !d.progress[c.id]?.cleared);
    this.index = app.lastCity ?? (firstOpen < 0 ? 0 : firstOpen);
    this.mutators = new Set(app.lastMutators || []);
  }
  unlocked(i) {
    const d = load();
    return i === 0 || !!d.progress[CITIES[i - 1].id]?.cleared || this.app.unlockAll;
  }
  cleared(i) {
    return !!load().progress[CITIES[i].id]?.cleared;
  }
  mount() {
    const d = load();
    this.list = h(
      'ol.case-list',
      null,
      CITIES.map((c, i) => {
        const p = d.progress[c.id];
        const locked = !this.unlocked(i);
        return h(
          'li',
          null,
          h(
            `button.case${locked ? '.locked' : ''}`,
            {
              type: 'button',
              'aria-disabled': locked ? 'true' : null,
              onclick: () => {
                if (locked) {
                  audio.ui('knock');
                  toast(t('files.locked'), { ms: 1600 });
                  return;
                }
                audio.ui('page');
                this.select(i);
              },
            },
            h('span.num', null, String(i + 1).padStart(2, '0')),
            h('span.name', null, c.name),
            locked
              ? h('span.seal', null, t('files.seal'))
              : h(
                  'span.best',
                  null,
                  p?.band ? bandMarks(p.band) : '',
                  ' ',
                  p?.best ? t('files.best', { score: fmt(p.best) }) : t('files.none'),
                ),
            h('span.desc', null, t(`city.${c.id}.d`)),
          ),
        );
      }),
    );
    const back = button(t('files.back'), () => this.app.toCover(), { cls: 'ghost', key: 'Esc', sound: 'page' });
    this.el = sheet({
      cls: 'files',
      sec: this.coop ? '§4' : '§1',
      title: t(this.coop ? 'files.coopTitle' : 'files.title'),
      body: [this.coop ? h('p.note', null, t('coop.pick')) : null, this.list, h('div.back-row', { style: { marginTop: '16px' } }, back)],
    });
    ui().append(this.el);
    this.select(this.index, true);
  }
  select(i, first = false) {
    if (this.left) return;
    this.index = i;
    this.app.lastCity = i;
    [...this.list.querySelectorAll('.case')].forEach((b, k) => b.classList.toggle('on', k === i));
    this.list.querySelectorAll('.case')[i]?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    if (!this.cleared(i)) this.mutators.clear();
    this.renderBrief(CITIES[i], first);
  }
  renderBrief(city, first) {
    const f = briefFacts(this.app, city, [...this.mutators]);
    this.app.previewCity(f);
    const typed = h('p.typed');
    const m = f.mission,
      b = f.base;
    const amend = (before, after, show = v => v) =>
      before === after ? show(after) : [h('s', null, show(before)), h('mark', null, show(after))];
    const calls = ABILITY_ORDER.filter(a => m.abilities[a]);
    const facts = h(
      'dl.facts',
      null,
      h('dt', null, t('files.population')),
      h('dd', null, amend(b.population, m.population, fmt)),
      h('dt', null, t('files.sites')),
      h('dd', null, amend(f.baseSites, f.sites)),
      h('dt', null, t('files.cases')),
      h('dd', null, amend(f.baseCases, f.cases)),
      f.arrivals.length
        ? [
            h('dt', null, t('files.arrivals')),
            h(
              'dd',
              null,
              f.arrivals.map((a, i) => [
                i ? ', ' : '',
                amend(f.baseArrivals[i]?.count ?? a.count, a.count),
                ' ',
                t('files.arrivalsAt', { time: clock(a.t) }),
              ]),
            ),
          ]
        : null,
      h('dt', null, t('files.allocation')),
      h('dd', null, fmt(m.budget)),
      h('dt', null, t('files.callins')),
      h(
        'dd',
        { style: { display: 'flex', gap: '4px', justifyContent: 'flex-end' } },
        calls.map(a => h('span', { title: t('ab.' + a), html: symbolSVG(a, { cls: 'mini' }) })),
      ),
      h('dt', null, t('files.dawn')),
      h('dd', null, clock(m.timeLimit)),
      h('dt', null, t('files.fail')),
      h('dd', null, Math.round(m.failBelow * 100) + '%'),
      h('dt', null, t('files.bands')),
      h('dd', null, t('files.standard', { n: Math.ceil(m.population * STANDARD.roofed) })),
    );
    facts.querySelectorAll('.mini').forEach(s => {
      s.style.height = '18px';
      s.style.width = 'auto';
    });
    let rules;
    if (this.cleared(this.index)) {
      const chips = h(
        'div.chips',
        null,
        MUTATOR_ORDER.map(id =>
          h(
            `button.chip${this.mutators.has(id) ? '.on' : ''}`,
            {
              type: 'button',
              'aria-pressed': String(this.mutators.has(id)),
              title: t('mutd.' + id),
              onclick: () => {
                audio.ui('tick');
                if (this.mutators.has(id)) this.mutators.delete(id);
                else this.mutators.add(id);
                this.app.lastMutators = [...this.mutators];
                this.renderBrief(city);
              },
            },
            t('mut.' + id),
            h('span.x', null, '×' + MUTATORS[id].scoreMul),
          ),
        ),
      );
      const notes = this.mutators.size
        ? h(
            'ul.mut-notes',
            null,
            [...this.mutators].map(id => h('li', null, h('b', null, t('mut.' + id)), t('mutd.' + id))),
          )
        : h('p.note', null, t('files.mutators.none'));
      rules = [h('h3.label', { style: { margin: '0 0 4px' } }, t('files.mutators')), chips, notes];
    } else rules = [h('p.note', null, t('files.sealed'))];
    const pts = points();
    const owned = load().upgrades.length;
    const primary = h(
      'div.row.primary-row',
      null,
      pts || owned ? button(t('files.requisition', { n: pts }), () => this.app.openRequisition(), { cls: 'ghost', sound: 'page' }) : null,
      h('span.spacer'),
      button(t('files.open'), () => this.app.openCity(this.index, { coop: this.coop, mutators: [...this.mutators] }), {
        cls: 'primary',
        key: 'Enter',
        sound: 'staple',
      }),
    );
    const el = sheet({
      cls: 'brief',
      sec: `${this.coop ? '§4' : '§1'}.${this.index + 1}`,
      title: `${t('files.brief')}: ${city.name}`,
      body: [typed, facts, ...rules, primary],
    });
    if (this.brief) this.brief.replaceWith(el);
    else ui().append(el);
    if (!first) el.classList.remove('enter');
    this.brief = el;
    // The prose describes the usual night; when rule changes alter it, say so first instead of letting it mislead.
    const changed = f.sites !== f.baseSites || f.cases !== f.baseCases || m.population !== b.population;
    const lead = changed ? t('files.amendNote', { sites: f.sites, cases: f.cases, pop: fmt(m.population) }) + ' ' : '';
    typeInto(typed, lead + t(`city.${city.id}.b`, f), { reduced: this.app.reduced || (!first && this.lastTyped === city.id) });
    this.lastTyped = city.id;
  }
  unmount() {
    dismiss(this.el);
    dismiss(this.brief);
  }
  // Enter opens the selected file from the list or the page; on any other control it does that control's job.
  key(e) {
    if (e.key === 'Escape') this.app.toCover();
    else if (e.key === 'Enter') {
      const on = e.target;
      if (on instanceof Element && on.closest('button, input, select, a') && !on.closest('.case')) return;
      e.preventDefault();
      if (this.left) return;
      this.left = true;
      this.app.openCity(this.index, { coop: this.coop, mutators: [...this.mutators] });
    } else if (e.key === 'ArrowDown' && this.index < CITIES.length - 1 && this.unlocked(this.index + 1)) this.select(this.index + 1);
    else if (e.key === 'ArrowUp' && this.index > 0) this.select(this.index - 1);
  }
}

// Any city: a name becomes a seed, and the same name always draws the same town.
export class AnyCityScreen {
  constructor(app) {
    this.app = app;
    this.style = 'river';
    this.size = 'm';
  }
  mount() {
    const input = h('input', {
      type: 'text',
      value: this.app.lastAnyName || 'Holmwick',
      maxlength: 40,
      'aria-label': t('ed.name'),
      spellcheck: 'false',
      autocomplete: 'off',
    });
    this.input = input;
    const tabs = (key, opts, cur, set) =>
      h(
        opts.length > 3 ? 'div.tabs.grid' : 'div.tabs',
        { role: 'group', 'aria-label': t(key) },
        opts.map(([v, label]) =>
          h(
            `button${v === cur ? '.on' : ''}`,
            {
              type: 'button',
              onclick: e => {
                set(v);
                [...e.target.parentNode.children].forEach(b => b.classList.toggle('on', b === e.target));
                audio.ui('tick');
                this.preview();
              },
            },
            label,
          ),
        ),
      );
    const styleTabs = tabs(
      'files.anyStyle',
      ['river', 'port', 'junction', 'hill', 'capital'].map(s => [s, t('style.' + s)]),
      this.style,
      v => {
        this.style = v;
      },
    );
    const sizeTabs = tabs(
      'files.anySize',
      ['s', 'm', 'l'].map(s => [s, t('size.' + s)]),
      this.size,
      v => {
        this.size = v;
      },
    );
    input.addEventListener('input', () => {
      clearTimeout(this.previewTimer);
      this.previewTimer = setTimeout(() => this.preview(), 350);
    });
    input.addEventListener('keydown', e => {
      e.stopPropagation();
      if (e.key === 'Enter') this.go();
      if (e.key === 'Escape') this.app.toCover();
    });
    const primary = h(
      'div.row.primary-row',
      null,
      button(t('files.back'), () => this.app.toCover(), { cls: 'ghost', key: 'Esc', sound: 'page' }),
      h('span.spacer'),
      button(t('files.draw'), () => this.go(), { cls: 'primary', key: 'Enter', sound: 'staple' }),
    );
    this.el = sheet({
      cls: 'brief.any',
      sec: '§3',
      title: t('files.anyTitle'),
      body: [
        h('p.note', null, t('files.anyPrompt')),
        input,
        h('h3.label', { style: { margin: '16px 0 6px' } }, t('files.anyStyle')),
        styleTabs,
        h('h3.label', { style: { margin: '0 0 6px' } }, t('files.anySize')),
        sizeTabs,
        (this.osmBtn = button(t('files.osm'), () => this.askOSM(), { cls: 'ghost' })),
        primary,
      ],
    });
    ui().append(this.el);
    this.preview();
    if (!matchMedia('(pointer: coarse)').matches) setTimeout(() => input.focus(), 50);
  }
  // While OpenStreetMap is asked, the button says so and can't be pressed twice.
  async askOSM() {
    const b = this.osmBtn;
    if (b.disabled) return;
    b.disabled = true;
    b.textContent = t('files.osmAsking');
    const ok = await this.app.tryOSM(this.input.value.trim());
    if (!ok && b.isConnected) {
      b.disabled = false;
      b.textContent = t('files.osm');
    }
  }
  // A preview that fires after this page has gone (a game started meanwhile) would redraw someone else's map.
  preview() {
    if (this.app.screen !== this) return;
    this.app.lastAnyName = this.input.value.trim() || 'Holmwick';
    this.app.previewAny(this.app.lastAnyName, this.style, this.size);
  }
  go() {
    this.app.openAny(this.input.value.trim() || 'Holmwick', this.style, this.size);
  }
  unmount() {
    clearTimeout(this.previewTimer);
    dismiss(this.el);
  }
  key(e) {
    if (e.key === 'Escape') this.app.toCover();
  }
}

export class RequisitionForm {
  constructor(app, onClose) {
    this.app = app;
    this.onClose = onClose;
  }
  mount() {
    const render = () => {
      const d = load();
      const pts = points();
      return [
        h('p.mono', { style: { margin: '0 0 4px', fontSize: '16px' } }, t('req.points', { n: pts })),
        h('p.note', null, t('req.note')),
        ...UPGRADE_ORDER.map(id => {
          const owned = d.upgrades.includes(id),
            cost = UPGRADES[id].cost;
          const ctl = owned
            ? h('span.owned', null, t('req.owned'))
            : button(
                t('req.buy', { n: cost }),
                () => {
                  if (points() < cost) {
                    audio.ui('knock');
                    return;
                  }
                  d.upgrades.push(id);
                  d.spentPoints += cost;
                  save();
                  audio.stamp();
                  body.replaceChildren(...render());
                },
                { cls: pts >= cost ? 'primary' : 'broke', disabled: pts < cost },
              );
          return h('div.upg', null, h('h3', null, t('upg.' + id)), ctl, h('p', null, t('upgd.' + id)));
        }),
      ];
    };
    const body = h('div', null, render());
    this.dim = h('div.dim', { onclick: () => this.close() });
    this.el = sheet({
      cls: 'form',
      sec: '§1',
      title: t('req.title'),
      body: [
        body,
        h(
          'div.row.end',
          { style: { marginTop: '12px' } },
          button(t('misc.close'), () => this.close(), { key: 'Esc' }),
        ),
      ],
    });
    ui().append(this.dim, this.el);
  }
  close() {
    dismiss(this.dim);
    dismiss(this.el);
    this.onClose?.();
  }
}
