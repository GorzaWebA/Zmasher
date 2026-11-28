import { h, sheet, button, dismiss, typeInto, bandMarks, toast, ui } from './dom.js';
import { t, fmt, clock } from '../i18n/i18n.js';
import { CITIES, missionFor, UPGRADES, UPGRADE_ORDER } from '../game/campaign.js';
import { MUTATORS, MUTATOR_ORDER } from '../sim/mutators.js';
import { ACHIEVEMENTS } from '../game/achievements.js';
import { load, save, points } from '../game/save.js';
import { audio } from '../audio/audio.js';
import { symbolSVG } from '../render/symbols.js';
import { ABILITY_ORDER } from '../sim/defs.js';

// Title: a contents page. Numbered sections, dot leaders, the live plan running to the right.
export class CoverScreen {
  constructor(app) { this.app = app; }
  mount() {
    const d = load();
    const done = CITIES.filter(c => d.progress[c.id]?.cleared).length;
    const got = Object.keys(d.achievements).length;
    const rows = [
      ['1', 'cover.campaign', t('cover.campaign.r', { done, total: CITIES.length }), () => this.app.openFiles({ coop: false })],
      ['2', 'cover.anycity', t('cover.anycity.r'), () => this.app.openAnyCity()],
      ['3', 'cover.coop', t('cover.coop.r'), () => this.app.openFiles({ coop: true })],
      ['4', 'cover.editor', t('cover.editor.r'), () => this.app.openEditor()],
      ['5', 'cover.records', t('cover.records.r', { got, total: ACHIEVEMENTS.length }), () => this.app.openRecords()],
      ['6', 'cover.settings', '', () => this.app.openSettings()],
    ];
    this.rows = rows;
    const toc = h('ol.toc', null, rows.map(([n, key, right, fn]) => h('li', null, h('button', {
      type: 'button', onclick: () => { audio.unlock(); audio.typebar(); fn(); },
    }, h('span.n', null, '§' + n), h('span.t', null, t(key)), h('span.lead'), h('span.r', null, right)))));
    const body = [
      h('div.cover-form', null, h('span.micro', null, t('cover.form')), h('span.micro', null, t('cover.rev'))),
      h('h1.stencil', null, 'ZMASHER'),
      h('p.sub', null, t('cover.sub')),
      h('p.issued', null, t('cover.issued')),
      toc,
      h('div.cover-foot', null, h('span', null, t('cover.foot')), h('span.mono', null, 'v1.0')),
    ];
    this.el = h('section.sheet.cover.enter', { role: 'region', 'aria-label': 'Zmasher' }, h('div.sheet-body', null, body));
    this.note = h('aside.cover-note.enter', null, h('b', null, t('cover.note.title')), t('cover.note'));
    ui().append(this.el, this.note);
    const cam = this.app.renderer.cam;
    cam.insets = innerWidth > 900 ? { left: Math.min(460, innerWidth * 0.42), top: 0, right: 0, bottom: 0 } : { left: 0, top: 0, right: 0, bottom: innerHeight * 0.6 };
    cam.fit(10);
  }
  unmount() { dismiss(this.el); dismiss(this.note); }
  key(e) { const r = this.rows.find(([n]) => n === e.key); if (r) { audio.unlock(); audio.typebar(); r[3](); } }
}

// Case files: the campaign list on the left, the selected city's plan behind, the briefing on the right.
export class FilesScreen {
  constructor(app, { coop = false } = {}) {
    this.app = app; this.coop = coop;
    const d = load();
    const firstOpen = CITIES.findIndex(c => !d.progress[c.id]?.cleared);
    this.index = app.lastCity ?? (firstOpen < 0 ? 0 : firstOpen);
    this.mutators = new Set(app.lastMutators || []);
  }
  unlocked(i) { const d = load(); return i === 0 || !!d.progress[CITIES[i - 1].id]?.cleared || this.app.unlockAll; }
  mount() {
    const d = load();
    this.list = h('ol.case-list', null, CITIES.map((c, i) => {
      const p = d.progress[c.id];
      const locked = !this.unlocked(i);
      return h('li', null, h(`button.case${locked ? '.locked' : ''}`, {
        type: 'button', 'aria-disabled': locked ? 'true' : null,
        onclick: () => { if (locked) { audio.deny(); toast(t('files.locked'), { ms: 1600 }); return; } audio.typebar(); this.select(i); },
      }, h('span.num', null, String(i + 1).padStart(2, '0')), h('span.name', null, c.name),
      h('span.best', null, p?.band ? bandMarks(p.band) : '', ' ', p?.best ? t('files.best', { score: fmt(p.best) }) : t('files.none')),
      h('span.desc', null, t(`city.${c.id}.d`))));
    }));
    const back = button(t('files.back'), () => this.app.toCover(), { cls: 'ghost', key: 'Esc' });
    this.el = sheet({ cls: 'files', sec: '§1', title: t(this.coop ? 'files.coopTitle' : 'files.title'), body: [this.coop ? h('p', { style: { margin: '0 0 10px', fontSize: '12px' } }, t('coop.pick')) : null, this.list, h('div', { style: { marginTop: '16px' } }, back)] });
    ui().append(this.el);
    this.select(this.index, true);
  }
  select(i, first = false) {
    this.index = i;
    this.app.lastCity = i;
    [...this.list.querySelectorAll('.case')].forEach((b, k) => b.classList.toggle('on', k === i));
    const city = CITIES[i];
    this.app.previewCity(city, [...this.mutators]);
    this.renderBrief(city, first);
  }
  renderBrief(city, first) {
    const m = missionFor(city, { coop: this.coop });
    const d = load();
    const typed = h('p.typed');
    const calls = ABILITY_ORDER.filter(a => m.abilities[a]);
    const facts = h('dl.facts', null,
      h('dt', null, t('files.population')), h('dd', null, fmt(m.population)),
      h('dt', null, t('files.sites')), h('dd', null, m.sites),
      h('dt', null, t('files.cases')), h('dd', null, m.sites * m.casesPerSite),
      h('dt', null, t('files.allocation')), h('dd', null, fmt(m.budget)),
      h('dt', null, t('files.callins')), h('dd', { style: { display: 'flex', gap: '4px', justifyContent: 'flex-end' } }, calls.map(a => h('span', { title: t('ab.' + a), html: symbolSVG(a, { cls: 'mini' }) }))),
      h('dt', null, t('files.dawn')), h('dd', null, clock(m.timeLimit)),
      h('dt', null, t('files.fail')), h('dd', null, Math.round(m.failBelow * 100) + '%'));
    facts.querySelectorAll('.mini').forEach(s => { s.style.height = '18px'; s.style.width = 'auto'; });
    const chips = h('div.chips', null, MUTATOR_ORDER.map(id => {
      const c = h(`button.chip${this.mutators.has(id) ? '.on' : ''}`, {
        type: 'button', 'aria-pressed': String(this.mutators.has(id)), title: t('mutd.' + id),
        onclick: () => {
          audio.typebar();
          if (this.mutators.has(id)) this.mutators.delete(id); else this.mutators.add(id);
          this.app.lastMutators = [...this.mutators];
          this.renderBrief(city);
          this.app.previewCity(city, [...this.mutators]);
        },
      }, t('mut.' + id), h('span.x', null, '×' + MUTATORS[id].scoreMul));
      return c;
    }));
    const mutNote = h('p', { style: { margin: '0 0 10px', fontSize: '12px', color: 'var(--graphite)', minHeight: '2.7em' } }, this.mutators.size ? [...this.mutators].map(id => t('mutd.' + id)).join(' ') : t('files.mutators.none'));
    const pts = points();
    const acts = h('div.row', null,
      button(t('files.requisition', { n: pts }), () => this.app.openRequisition(), { cls: 'ghost' }),
      h('span.spacer'),
      button(t('files.open'), () => this.app.openCity(this.index, { coop: this.coop, mutators: [...this.mutators] }), { cls: 'primary', key: 'Enter' }));
    const body = [typed, facts, h('h3.micro', { style: { margin: '0 0 4px' } }, t('files.mutators')), chips, mutNote, acts];
    const el = sheet({ cls: 'brief', sec: `§1.${this.index + 1}`, title: `${t('files.brief')} · ${city.name}`, body });
    if (this.brief) this.brief.replaceWith(el); else ui().append(el);
    if (!first) el.classList.remove('enter');
    this.brief = el;
    typeInto(typed, t(`city.${city.id}.b`), { reduced: this.app.reduced || !first && this.lastTyped === city.id, sound: false });
    this.lastTyped = city.id;
    void d;
  }
  unmount() { dismiss(this.el); dismiss(this.brief); }
  key(e) {
    if (e.key === 'Escape') this.app.toCover();
    else if (e.key === 'Enter') this.app.openCity(this.index, { coop: this.coop, mutators: [...this.mutators] });
    else if (e.key === 'ArrowDown' && this.index < CITIES.length - 1 && this.unlocked(this.index + 1)) this.select(this.index + 1);
    else if (e.key === 'ArrowUp' && this.index > 0) this.select(this.index - 1);
  }
}

// Any city: a name becomes a seed; the same name always gives the same town.
export class AnyCityScreen {
  constructor(app) { this.app = app; this.style = 'river'; this.size = 'm'; }
  mount() {
    const input = h('input', { type: 'text', value: this.app.lastAnyName || 'Holmwick', maxlength: 40, 'aria-label': t('ed.name'), spellcheck: 'false', autocomplete: 'off' });
    this.input = input;
    const styleTabs = h('div.tabs', { role: 'group', 'aria-label': t('files.anyStyle') }, ['river', 'port', 'junction', 'hill', 'capital'].map(s => h(`button${s === this.style ? '.on' : ''}`, { type: 'button', onclick: e => { this.style = s; [...e.target.parentNode.children].forEach(b => b.classList.toggle('on', b === e.target)); audio.typebar(); this.preview(); } }, t('style.' + s))));
    const sizeTabs = h('div.tabs', { role: 'group', 'aria-label': t('files.anySize') }, ['s', 'm', 'l'].map(s => h(`button${s === this.size ? '.on' : ''}`, { type: 'button', onclick: e => { this.size = s; [...e.target.parentNode.children].forEach(b => b.classList.toggle('on', b === e.target)); audio.typebar(); this.preview(); } }, t('size.' + s))));
    let tmr = 0;
    input.addEventListener('input', () => { clearTimeout(tmr); tmr = setTimeout(() => this.preview(), 350); });
    input.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') this.go(); if (e.key === 'Escape') this.app.toCover(); });
    const osm = button(t('files.osm'), () => this.app.tryOSM(input.value.trim(), this.style, this.size), { cls: 'ghost' });
    this.el = sheet({ cls: 'brief', sec: '§2', title: t('files.anyTitle'), body: [
      h('p', { style: { margin: '0 0 10px' } }, t('files.anyPrompt')), input,
      h('h3.micro', { style: { margin: '16px 0 6px' } }, t('files.anyStyle')), styleTabs,
      h('h3.micro', { style: { margin: '0 0 6px' } }, t('files.anySize')), sizeTabs,
      h('div.row', null, button(t('files.back'), () => this.app.toCover(), { cls: 'ghost', key: 'Esc' }), osm, h('span.spacer'), button(t('files.draw'), () => this.go(), { cls: 'primary', key: 'Enter' })),
    ] });
    ui().append(this.el);
    this.preview();
    setTimeout(() => input.focus(), 50);
  }
  preview() { this.app.lastAnyName = this.input.value.trim() || 'Holmwick'; this.app.previewAny(this.app.lastAnyName, this.style, this.size); }
  go() { this.app.openAny(this.input.value.trim() || 'Holmwick', this.style, this.size); }
  unmount() { dismiss(this.el); }
  key(e) { if (e.key === 'Escape') this.app.toCover(); }
}

export class RequisitionForm {
  constructor(app, onClose) { this.app = app; this.onClose = onClose; }
  mount() {
    const render = () => {
      const d = load();
      const pts = points();
      return [h('p.mono', { style: { margin: '0 0 4px', fontSize: '15px' } }, t('req.points', { n: pts })), h('p', { style: { margin: '0 0 10px', color: 'var(--graphite)', fontSize: '12px' } }, t('req.note')),
        ...UPGRADE_ORDER.map(id => {
          const owned = d.upgrades.includes(id), cost = UPGRADES[id].cost;
          const b = owned ? h('span.micro', null, t('req.owned')) : button(t('req.buy', { n: cost }), () => {
            if (points() < cost) { audio.deny(); return; }
            d.upgrades.push(id); d.spentPoints += cost; save(); audio.stamp();
            body.replaceChildren(...render());
          }, { cls: points() >= cost ? 'primary' : 'broke', disabled: points() < cost });
          return h('div.upg', null, h('h3', null, t('upg.' + id)), b, h('p', null, t('upgd.' + id)));
        })];
    };
    const body = h('div', null, render());
    this.dim = h('div.dim', { onclick: () => this.close() });
    this.el = sheet({ cls: 'form', sec: '§1.7', title: t('req.title'), body: [body, h('div.row.end', { style: { marginTop: '12px' } }, button(t('misc.close'), () => this.close(), { key: 'Esc' }))] });
    ui().append(this.dim, this.el);
  }
  close() { dismiss(this.dim); dismiss(this.el); this.onClose?.(); }
}
