import { h, sheet, button, dismiss, toast, copyText, ui } from './dom.js';
import { t, fmt } from '../i18n/i18n.js';
import { generateCity } from '../map/citygen.js';
import { buildGrid, T, CELL } from '../map/grid.js';
import { slimMap, fattenMap, encodeShare, decodeShare } from '../map/codec.js';
import { closestOnPolyline, pointInPoly, chaikin, simplify } from '../core/geom.js';
import { StreetNamer, cityName } from '../map/names.js';
import { load, save } from '../game/save.js';
import { missionForMap } from '../game/campaign.js';
import { audio } from '../audio/audio.js';

const TOOLS = ['road', 'main', 'river', 'park', 'erase', 'site', 'pan'];
const WIDTH = { road: 7.5, main: 12, river: 30 };

// Draw a city by hand, or start from a seed and change it. The whole thing fits in a link.
export class EditorScreen {
  constructor(app, initial) {
    this.app = app;
    this.tool = 'road';
    this.pts = [];
    const d = load();
    const saved = initial || d.customMaps?.[0];
    if (saved?.map) {
      this.map = saved.map;
      this.mission = saved.mission;
    } else this.fromSeed('Brennwick');
    this.namer = new StreetNamer(this.map.seed + ':ed');
  }

  fromSeed(seed) {
    this.map = generateCity({ seed, style: 'river', w: 1000, h: 720 });
    this.map.name = seed;
    this.mission = this.defaultMission(seed);
  }
  blank() {
    const seed = 'blank-' + Date.now().toString(36);
    this.map = {
      v: 1,
      name: cityName(seed),
      seed,
      style: 'custom',
      w: 1000,
      h: 720,
      core: { x: 500, y: 360 },
      roads: [],
      rivers: [],
      sea: [],
      rails: [],
      parks: [],
      landmarks: [],
      labels: [],
    };
    this.mission = this.defaultMission(this.map.name);
  }
  // Same rule as any generated town: population from the sheet's area, allocation from the population.
  defaultMission(name) {
    const m = missionForMap(this.map);
    return { name, population: m.population, budget: m.budget, timeLimit: 360, sites: [] };
  }

  mount() {
    this.rebuild(true);
    const name = h('input', { type: 'text', value: this.map.name, maxlength: 32, 'aria-label': t('ed.name') });
    name.addEventListener('keydown', e => e.stopPropagation());
    name.addEventListener('change', () => {
      this.map.name = name.value.trim() || 'Untitled';
      this.mission.name = this.map.name;
      this.rebuild();
    });
    const seed = h('input', { type: 'text', value: 'Brennwick', maxlength: 32, 'aria-label': t('ed.seed') });
    seed.addEventListener('keydown', e => e.stopPropagation());
    const num = (key, min, max, step) => {
      // Typed like any other figure on the forms: thin-space thousands, rounded to the field's step.
      const el = h('input', {
        type: 'text',
        inputmode: 'numeric',
        value: fmt(key === 'timeLimit' ? this.mission[key] / 60 : this.mission[key]),
        'aria-label': key,
      });
      el.addEventListener('keydown', e => e.stopPropagation());
      el.addEventListener('change', () => {
        const typed = Number(el.value.replace(/[^\d]/g, '')) || min;
        const v = Math.max(min, Math.min(max, Math.round(typed / step) * step));
        el.value = fmt(v);
        this.mission[key] = key === 'timeLimit' ? v * 60 : v;
        this.persist();
      });
      return el;
    };
    this.toolBtns = {};
    const grid2 = h(
      'div.grid2.tools7',
      null,
      TOOLS.map(id => {
        const b = button(t('ed.' + id), () => this.setTool(id), { cls: id === this.tool ? 'on' : '' });
        this.toolBtns[id] = b;
        return b;
      }),
    );
    const body = [
      h('h4', null, '§4.1 ' + t('ed.tools')),
      grid2,
      h('h4', null, '§4.2 ' + t('ed.city')),
      h('div.field', null, h('label', null, t('ed.name')), name),
      h('div.field', null, h('label', null, t('ed.seed')), seed),
      h(
        'div.grid2',
        null,
        button(t('ed.generate'), () => {
          this.fromSeed(seed.value.trim() || 'Brennwick');
          name.value = this.map.name;
          this.rebuild(true);
        }),
        button(t('ed.blank'), () => {
          this.blank();
          name.value = this.map.name;
          this.rebuild(true);
        }),
      ),
      h('h4', null, '§4.3 ' + t('ed.mission')),
      h('div.field', null, h('label', null, t('ed.population')), num('population', 50, 2000, 10)),
      h('div.field', null, h('label', null, t('ed.budget')), num('budget', 200, 9000, 5)),
      h('div.field', null, h('label', null, t('ed.minutes')), num('timeLimit', 2, 12, 1)),
      h('h4', null, '§4.4 ' + t('ed.file')),
      h(
        'div.grid2',
        null,
        button(t('ed.test'), () => this.test(), { cls: 'primary' }),
        button(t('ed.share'), () => this.share()),
      ),
      h(
        'div.grid2',
        { style: { marginTop: '6px' } },
        button(t('ed.load'), () => this.loadDialog()),
        button(t('files.back'), () => this.app.toCover(), { cls: 'ghost' }),
      ),
    ];
    this.el = sheet({ cls: 'ed-tools', sec: '§4', title: t('ed.title'), body });
    this.hint = h('div.ed-hint');
    ui().append(this.el, this.hint);
    this.setTool(this.tool);
    this.app.fitTo({ wide: { left: 275, bottom: 40 }, portrait: { top: 40, bottom: innerHeight * 0.47 }, side: { left: 260 } });
  }

  unmount() {
    dismiss(this.el);
    dismiss(this.hint);
    this.closeDialog();
  }

  setTool(id) {
    this.tool = id;
    this.pts = [];
    for (const [k, b] of Object.entries(this.toolBtns)) b.classList.toggle('on', k === id);
    this.hint.textContent = t('ed.hint.' + (id === 'main' ? 'road' : id));
  }

  rebuild(fit = false) {
    if (!this.map.core) this.map.core = { x: this.map.w / 2, y: this.map.h / 2 };
    this.grid = buildGrid(this.map);
    this.app.renderer.setMap(this.map, this.grid);
    if (fit) this.app.renderer.cam.fit(20, true);
    this.persist();
  }

  persist() {
    const d = load();
    d.customMaps = [{ map: this.map, mission: this.mission }];
    save();
  }

  onTap(sx, sy, x, y) {
    audio.unlock();
    const tool = this.tool;
    if (tool === 'pan') return;
    if (tool === 'erase') return this.erase(x, y);
    if (tool === 'site') {
      const i = this.mission.sites.findIndex(s => Math.hypot(s.x - x, s.y - y) < 16);
      if (i >= 0) {
        this.mission.sites.splice(i, 1);
        audio.typebar();
      } else {
        const c = Math.floor(y / CELL) * this.grid.cols + Math.floor(x / CELL);
        if (![T.ROAD, T.PARK, T.PLAZA].includes(this.grid.terrain[c])) {
          audio.deny();
          toast(t('place.needStreet'), { ms: 1400 });
          return;
        }
        this.mission.sites.push({ x: Math.round(x), y: Math.round(y), count: 7 });
        audio.stamp();
      }
      this.persist();
      return;
    }
    const now = performance.now();
    if (
      this.pts.length >= 2 &&
      now - (this.lastTap || 0) < 330 &&
      Math.hypot(x - this.pts[this.pts.length - 2], y - this.pts[this.pts.length - 1]) < 20 / this.app.renderer.cam.zoom
    ) {
      this.finish();
      return;
    }
    this.lastTap = now;
    this.pts.push(Math.round(x * 10) / 10, Math.round(y * 10) / 10);
    audio.typebar();
  }

  finish() {
    const tool = this.tool,
      pts = this.pts;
    this.pts = [];
    if (tool === 'park') {
      if (pts.length < 6) return;
      this.map.parks.push({ pts, name: this.namer.park() });
    } else if (tool === 'river') {
      if (pts.length < 4) return;
      this.map.rivers.push({ pts: chaikin(pts, 2), w: WIDTH.river, name: 'River ' + this.namer.river });
    } else {
      if (pts.length < 4) return;
      this.addRoadWithBridges(chaikin(pts, 1), tool === 'main' ? 'main' : 'street', WIDTH[tool]);
    }
    audio.stamp();
    this.rebuild();
  }

  // Roads that cross water get bridges automatically, so drawing over a river just works.
  addRoadWithBridges(pts, kind, w) {
    const dense = [];
    for (let i = 0; i + 3 < pts.length; i += 2) {
      const L = Math.hypot(pts[i + 2] - pts[i], pts[i + 3] - pts[i + 1]),
        n = Math.max(1, Math.ceil(L / 3));
      for (let k = 0; k < n; k++) dense.push(pts[i] + ((pts[i + 2] - pts[i]) * k) / n, pts[i + 1] + ((pts[i + 3] - pts[i + 1]) * k) / n);
    }
    dense.push(pts[pts.length - 2], pts[pts.length - 1]);
    const wet = (x, y) => {
      const c = Math.floor(y / CELL) * this.grid.cols + Math.floor(x / CELL);
      return this.grid.terrain[c] === T.WATER;
    };
    const name = this.namer.street(kind);
    let piece = [],
      i = 0;
    const push = (p, k, ww, nm) => {
      if (p.length >= 4) this.map.roads.push({ pts: simplify(p, 0.5), kind: k, w: ww, name: nm });
    };
    while (i < dense.length) {
      const x = dense[i],
        y = dense[i + 1];
      if (!wet(x, y)) {
        piece.push(x, y);
        i += 2;
        continue;
      }
      const start = piece.length ? [piece[piece.length - 2], piece[piece.length - 1]] : [x, y];
      let j = i;
      while (j < dense.length && wet(dense[j], dense[j + 1])) j += 2;
      if (j >= dense.length || Math.hypot(dense[j] - start[0], dense[j + 1] - start[1]) > 140) {
        push(piece, kind, w, name);
        piece = [];
        i = j;
        continue;
      }
      push(piece, kind, w, name);
      this.map.roads.push({ pts: [start[0], start[1], dense[j], dense[j + 1]], kind: 'bridge', w, name: this.namer.bridge() });
      piece = [dense[j], dense[j + 1]];
      i = j;
    }
    push(piece, kind, w, name);
  }

  erase(x, y) {
    const m = this.map;
    const si = this.mission.sites.findIndex(s => Math.hypot(s.x - x, s.y - y) < 16);
    if (si >= 0) {
      this.mission.sites.splice(si, 1);
      audio.typebar();
      this.persist();
      return;
    }
    let best = null,
      bd = 12 / Math.max(0.5, this.app.renderer.cam.zoom) + 4;
    m.roads.forEach((r, i) => {
      const c = closestOnPolyline(x, y, r.pts);
      if (c.d - r.w / 2 < bd) {
        bd = c.d - r.w / 2;
        best = ['roads', i];
      }
    });
    if (!best)
      m.rivers.forEach((r, i) => {
        const c = closestOnPolyline(x, y, r.pts);
        if (c.d < r.w / 2 + 4) best = ['rivers', i];
      });
    if (!best)
      m.parks.forEach((p, i) => {
        if (pointInPoly(x, y, p.pts)) best = ['parks', i];
      });
    if (!best)
      m.landmarks.forEach((p, i) => {
        if (pointInPoly(x, y, p.pts)) best = ['landmarks', i];
      });
    if (!best) {
      audio.deny();
      return;
    }
    m[best[0]].splice(best[1], 1);
    audio.typebar();
    this.rebuild();
  }

  onLongPress() {
    if (this.pts.length) this.finish();
  }
  onDragStart() {
    return false;
  }

  async share() {
    const payload = { k: 'm', map: slimMap(this.map), mission: this.mission };
    const code = await encodeShare(payload);
    const url = `${location.origin}${location.pathname}#map=${code}`;
    this.dialog(t('ed.shareTitle'), [
      h('p', { style: { margin: '0 0 10px', fontSize: '12px' } }, t('ed.shareNote')),
      h('h3.micro', null, t('ed.shareLink')),
      h('div.share-code', null, url),
      h(
        'div.row',
        { style: { margin: '6px 0 12px' } },
        button(t('misc.copy'), async () => {
          if (await copyText(url)) toast(t('set.copied'), { ms: 1400 });
        }),
      ),
      h('h3.micro', null, t('ed.shareCode') + ` (${code.length})`),
      h('div.share-code', null, code),
      h(
        'div.row',
        { style: { marginTop: '6px' } },
        button(t('misc.copy'), async () => {
          if (await copyText(code)) toast(t('set.copied'), { ms: 1400 });
        }),
      ),
    ]);
  }

  loadDialog() {
    const ta = h('textarea', { rows: 4, placeholder: 'ZMM1.' });
    ta.addEventListener('keydown', e => e.stopPropagation());
    this.dialog(t('ed.load'), [
      ta,
      h(
        'div.row',
        { style: { marginTop: '8px' } },
        button(
          t('set.importBtn'),
          async () => {
            try {
              const p = await decodeShare(ta.value);
              if (p.k === 'm') {
                this.map = fattenMap(p.map);
                this.mission = p.mission;
              } else if (p.k === 'g') {
                this.map = generateCity({ seed: p.seed, style: p.style, w: p.w, h: p.h });
                this.mission = this.defaultMission(this.map.name);
              }
              this.closeDialog();
              this.rebuild(true);
            } catch {
              audio.deny();
              toast(t('ed.badCode'), { level: 'bad' });
            }
          },
          { cls: 'primary' },
        ),
      ),
    ]);
  }

  dialog(title, body) {
    this.closeDialog();
    this.dim = h('div.dim', { onclick: () => this.closeDialog() });
    this.dlg = sheet({
      cls: 'form',
      title,
      body: [
        ...body,
        h(
          'div.row.end',
          { style: { marginTop: '12px' } },
          button(t('misc.close'), () => this.closeDialog()),
        ),
      ],
    });
    ui().append(this.dim, this.dlg);
  }
  closeDialog() {
    if (this.dlg) {
      dismiss(this.dim);
      dismiss(this.dlg);
      this.dlg = null;
    }
  }

  test() {
    if (!this.mission.sites.length) {
      audio.deny();
      toast(t('ed.needSite'), { level: 'bad' });
      this.setTool('site');
      return;
    }
    this.app.openCustom(this.map, this.mission);
  }

  frame() {
    const sites = this.mission.sites.map(s => ({ ...s }));
    const sketch =
      this.pts.length >= 2
        ? {
            pts: this.hoverPt ? [...this.pts, this.hoverPt.x, this.hoverPt.y] : this.pts,
            closed: this.tool === 'park',
            w: WIDTH[this.tool] || 2,
          }
        : null;
    return { outbreaks: sites, sketch };
  }
  onHover(sx, sy, x, y) {
    this.hoverPt = sx == null ? null : { x, y };
  }

  key(e) {
    if (e.key === 'Enter') this.finish();
    else if (e.key === 'Escape') {
      if (this.pts.length) this.pts = [];
      else this.app.toCover();
    } else if (e.key === 'Backspace' && this.pts.length) this.pts.splice(-2);
    else {
      const i = Number(e.key) - 1;
      if (TOOLS[i]) this.setTool(TOOLS[i]);
    }
  }
}
