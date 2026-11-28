import { Renderer } from './render/renderer.js';
import { setColourBlind, PAL } from './render/palette.js';
import { Input } from './input/input.js';
import { generateCity } from './map/citygen.js';
import { buildGrid } from './map/grid.js';
import { fattenMap, decodeShare } from './map/codec.js';
import { fetchOSMCity } from './map/osm.js';
import { Sim } from './sim/sim.js';
import { pickOutbreaks, spawnCivilians } from './sim/mission.js';
import { applyMutators } from './sim/mutators.js';
import { Session } from './game/session.js';
import { CITIES, missionFor, modsFrom } from './game/campaign.js';
import { autoPlan, autoCallIns } from './game/autoplan.js';
import { load, save } from './game/save.js';
import { Rng } from './core/rng.js';
import { audio } from './audio/audio.js';
import { setLang, t, getLang } from './i18n/i18n.js';
import { GameScreen } from './ui/game.js';
import { ResultsScreen } from './ui/results.js';
import { CoverScreen, FilesScreen, AnyCityScreen, RequisitionForm } from './ui/menus.js';
import { SettingsForm, RecordsForm } from './ui/forms.js';
import { EditorScreen } from './ui/editor.js';
import { toast, clearUI, ui } from './ui/dom.js';
import { cityName } from './map/names.js';

const SIZES = { s: [900, 640], m: [1150, 800], l: [1450, 1000] };

class App {
  constructor() {
    this.canvas = document.getElementById('world');
    this.renderer = new Renderer(this.canvas);
    this.screen = null;
    this.cache = new Map();
    this.fps = 60;
    this.input = new Input(this.canvas, this.renderer.cam, {
      tap: (...a) => this.screen?.onTap?.(...a),
      longPress: (...a) => this.screen?.onLongPress?.(...a),
      hover: (...a) => this.screen?.onHover?.(...a),
      dragStart: (...a) => this.screen?.onDragStart?.(...a) || false,
      dragMove: (...a) => this.screen?.onDragMove?.(...a),
      dragEnd: (...a) => this.screen?.onDragEnd?.(...a),
      dragCancel: (...a) => this.screen?.onDragCancel?.(...a),
    });
    addEventListener('resize', () => this.resize());
    addEventListener('orientationchange', () => setTimeout(() => this.resize(), 200));
    addEventListener('keydown', e => this.key(e));
    addEventListener('pointerdown', () => audio.unlock(), { once: false, passive: true });
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.screen?.s?.phase === 'run') this.screen.setSpeed?.(0); });
    this.resize();
  }

  get settings() { return load().settings; }
  get lang() { return getLang(); }

  applySettings() {
    const st = this.settings;
    setLang(st.lang || (navigator.language || 'en').slice(0, 2));
    setColourBlind(!!st.cb);
    this.reduced = st.reduced ?? matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.renderer.reduced = this.reduced;
    document.documentElement.classList.toggle('reduced', this.reduced);
    document.documentElement.style.setProperty('--ui-scale', st.uiScale);
    audio.setVolumes({ master: st.master, music: st.music, effects: st.effects });
    if (this.renderer.map) this.renderer.paletteChanged?.();
  }

  resize() {
    this.renderer.resize();
    const narrow = innerWidth < 900;
    document.documentElement.classList.toggle('kbd-hide', matchMedia('(pointer: coarse)').matches);
    if (this.screen?.insets) this.renderer.cam.insets = this.screen.insets();
    if (this.renderer.map) this.renderer.cam.fit(narrow ? 10 : 30, true);
  }

  async boot() {
    try {
      await Promise.race([
        Promise.all(['700 12px Overpass', '400 12px Overpass', '400 12px "Courier Prime"', '700 12px "Courier Prime"', '800 12px "Big Shoulders Stencil Display"'].map(f => document.fonts.load(f))),
        new Promise(r => setTimeout(r, 2500)),
      ]);
    } catch {}
    this.applySettings();
    const hash = location.hash;
    let opened = false;
    if (hash.startsWith('#map=')) {
      try {
        const p = await decodeShare(hash);
        history.replaceState(null, '', location.pathname);
        if (p.k === 'm') { this.openCustom(fattenMap(p.map), p.mission); opened = true; }
        else if (p.k === 'g') { this.openAny(p.seed, p.style, p.size); opened = true; }
        if (opened) toast(t('cover.shared'));
      } catch { toast(t('ed.badCode'), { level: 'bad' }); }
    }
    if (!opened) this.toCover();
    const boot = document.getElementById('boot');
    boot.classList.add('gone');
    setTimeout(() => boot.remove(), 500);
    let last = performance.now();
    const loop = now => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      this.fps += ((1 / Math.max(dt, 1e-3)) - this.fps) * 0.05;
      const view = this.screen?.frame?.(dt) || {};
      this.renderer.draw(view, dt);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
      navigator.serviceWorker.register('sw.js').then(reg => {
        reg.addEventListener('updatefound', () => {
          const w = reg.installing;
          w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) toast(t('misc.update'), { ms: 6000 }); });
        });
      }).catch(() => {});
    }
  }

  // Maps ------------------------------------------------------------------------------------------

  city(recipe) {
    const key = JSON.stringify(recipe);
    if (this.cache.has(key)) return this.cache.get(key);
    const map = generateCity(recipe);
    if (recipe.name) map.name = recipe.name;
    const entry = { map, grid: buildGrid(map) };
    this.cache.set(key, entry);
    if (this.cache.size > 6) this.cache.delete(this.cache.keys().next().value);
    return entry;
  }

  showMap(map, grid, fit = true) {
    if (this.renderer.map !== map) this.renderer.setMap(map, grid);
    if (fit) this.renderer.cam.fit(innerWidth < 900 ? 10 : 30, false);
  }

  setScreen(s) {
    this.screen?.unmount?.();
    this.screen = s;
    if (s?.insets) this.renderer.cam.insets = s.insets();
    s?.mount?.();
  }

  // Screens ---------------------------------------------------------------------------------------

  toCover() {
    audio.stopBed();
    this.startAttract();
    const self = this;
    const cover = new CoverScreen(this);
    cover.frame = dt => self.attractFrame(dt);
    this.setScreen(cover);
  }

  startAttract() {
    const day = new Date().toISOString().slice(0, 10);
    const seed = cityName(day + ':' + (this.attractN = (this.attractN || 0) + 1));
    const style = new Rng(seed).pick(['river', 'port', 'hill', 'junction']);
    const { map, grid } = this.city({ seed, style, w: 1150, h: 800 });
    const mission = { seed, population: 900, sites: 3, casesPerSite: 9, budget: 3200, timeLimit: 400, failBelow: 0.2, abilities: { lowpass: 1, blanket: 1, drop: 1 }, mix: { bolter: 0.08 } };
    const outbreaks = pickOutbreaks(map, grid, mission);
    const plan = autoPlan(map, grid, mission, outbreaks, 'sensible', 3);
    this.attract = new Sim({ map, grid, mission, plan });
    this.attractAcc = 0;
    this.showMap(map, grid, true);
  }

  attractFrame(dt) {
    const sim = this.attract;
    if (!sim) return {};
    this.attractAcc += dt;
    while (this.attractAcc > 0.05) {
      sim.step(); autoCallIns(sim); this.attractAcc -= 0.05;
    }
    this.renderer.fx.ingest(sim.fx); sim.fx.length = 0;
    if (sim.state !== 'running') { this.attractEnd = (this.attractEnd || 0) + dt; if (this.attractEnd > 4) { this.attractEnd = 0; this.startAttract(); } }
    return { sim, units: sim.units, corridors: sim.corridors, holds: sim.holds, alpha: this.attractAcc / 0.05, speed: 1 };
  }

  openFiles({ coop = false } = {}) {
    this.attract = null;
    const files = new FilesScreen(this, { coop });
    files.frame = () => this.previewView;
    this.setScreen(files);
  }

  previewCity(city, mutators = []) {
    const { map, grid } = this.city({ ...city.map, name: city.name });
    const { mission } = applyMutators(missionFor(city), mutators);
    const outbreaks = pickOutbreaks(map, grid, mission);
    this.showMap(map, grid);
    const ghostsPos = spawnCivilians(map, grid, mission.population, new Rng('preview'), outbreaks);
    this.previewView = { outbreaks, ghosts: ghostsPos.flat() };
    const cam = this.renderer.cam;
    cam.insets = innerWidth > 900 ? { left: Math.min(420, innerWidth * 0.39), right: Math.min(300, innerWidth * 0.3), top: 0, bottom: 0 } : { top: innerHeight * 0.36, bottom: innerHeight * 0.46, left: 0, right: 0 };
    cam.fit(10);
  }

  openAnyCity() {
    this.attract = null;
    const s = new AnyCityScreen(this);
    s.frame = () => this.previewView;
    this.setScreen(s);
  }

  anyMission(name, style, size) {
    const [w, h] = SIZES[size] || SIZES.m;
    const pop = Math.round(w * h / 1150 / 10) * 10;
    const sites = size === 's' ? 1 : size === 'l' ? 3 : 2;
    return {
      recipe: { seed: name, style, w, h, name },
      mission: { id: `any:${name}:${style}:${size}`, seed: name, name, population: pop, sites, casesPerSite: 8, mix: { bolter: 0.06 }, budget: Math.round((pop * 3.3 + sites * 260) / 5) * 5, timeLimit: 420, failBelow: 0.35, bands: [0.6, 0.75], units: null, abilities: { lowpass: 1, drop: 1, blanket: 1, rotor: 1, lance: 1 } },
    };
  }

  previewAny(name, style, size) {
    const { recipe, mission } = this.anyMission(name, style, size);
    const { map, grid } = this.city(recipe);
    const outbreaks = pickOutbreaks(map, grid, mission);
    this.showMap(map, grid);
    this.previewView = { outbreaks, ghosts: spawnCivilians(map, grid, mission.population, new Rng('preview'), outbreaks).flat() };
    const cam = this.renderer.cam;
    cam.insets = innerWidth > 900 ? { left: 0, right: Math.min(450, innerWidth * 0.45), top: 0, bottom: 0 } : { top: 0, bottom: innerHeight * 0.5, left: 0, right: 0 };
    cam.fit(10);
  }

  openAny(name, style, size) {
    const { recipe, mission } = this.anyMission(name, style, size);
    const { map, grid } = this.city(recipe);
    this.startSession({ map, grid, mission, key: mission.id, cityIndex: -1, anyRecipe: { name, style, size } });
  }

  async tryOSM(name, style, size) {
    if (!name) return;
    const tt = toast(t('files.osmWorking', { name }), { ms: 12000 });
    try {
      const map = await fetchOSMCity(name);
      tt.remove();
      toast(t('files.osmOk', { name }), { level: 'good' });
      const grid = buildGrid(map);
      const area = map.w * map.h;
      const pop = Math.max(300, Math.min(1500, Math.round(area / 1150 / 10) * 10));
      const mission = { id: 'osm:' + name, seed: name, name: map.name, population: pop, sites: 2, casesPerSite: 8, mix: { bolter: 0.06 }, budget: Math.round((pop * 3.3 + 520) / 5) * 5, timeLimit: 420, failBelow: 0.35, bands: [0.6, 0.75], units: null, abilities: { lowpass: 1, drop: 1, blanket: 1, rotor: 1, lance: 1 } };
      this.startSession({ map, grid, mission, key: mission.id, cityIndex: -1, osm: true });
    } catch (e) {
      tt.remove();
      toast(t('files.osmFailed'), { level: 'bad', sub: String(e.message || e).slice(0, 80) });
      this.openAny(name, style, size);
    }
  }

  openCity(index, { coop = this.lastCoop || false, mutators = this.lastMutators || [] } = {}) {
    const city = CITIES[index];
    if (!city) return;
    this.lastCity = index; this.lastCoop = coop; this.lastMutators = mutators;
    const { map, grid } = this.city({ ...city.map, name: city.name });
    const mission = missionFor(city, { coop });
    const key = coop ? city.id + ':coop' : city.id;
    this.startSession({ map, grid, mission, key: city.id, planKey: key, cityIndex: index, coop, mutators });
  }

  openCustom(map, missionDef) {
    const grid = buildGrid(map);
    const mission = {
      id: 'custom:' + (map.name || 'map'), seed: map.seed || map.name, name: map.name,
      population: missionDef.population, budget: missionDef.budget, timeLimit: missionDef.timeLimit,
      outbreaks: missionDef.sites.map(s => ({ x: s.x, y: s.y, count: s.count || 7 })), mix: {}, failBelow: 0.35, bands: [0.6, 0.75], units: null,
      abilities: { lowpass: 1, drop: 1, blanket: 1, rotor: 1, lance: 1, tincan: 1 },
    };
    this.customDef = { map, missionDef };
    this.startSession({ map, grid, mission, key: mission.id, cityIndex: -1, custom: true });
  }

  startSession({ map, grid, mission, key, planKey, cityIndex, coop = false, mutators = [], custom = false, plan, anyRecipe }) {
    audio.unlock();
    this.attract = null;
    clearUI();
    const d = load();
    const mods = modsFrom(d.upgrades);
    const savedPlan = plan || d.plans[planKey || key];
    const session = new Session(this, { map, grid, mission, mutators, mods, key, coop, custom, cityIndex, plan: savedPlan });
    session.planKey = planKey || key;
    session.anyRecipe = anyRecipe;
    this.session = session;
    this.renderer.setMap(map, grid);
    const game = new GameScreen(this, session);
    this.setScreen(game);
    audio.startBed();
  }

  restartRun() {
    const s = this.session;
    if (!s) return;
    clearUI();
    this.renderer.setMap(s.map, s.grid);
    const game = new GameScreen(this, s);
    s.phase = 'plan';
    this.setScreen(game);
    game.go();
    s.restarts++;
    const d = load(); d.counters.restarts = (d.counters.restarts || 0) + 1; save();
  }

  replan() {
    const s = this.session;
    if (!s) return;
    clearUI();
    audio.stopBed();
    s.backToPlan();
    this.renderer.setMap(s.map, s.grid);
    this.setScreen(new GameScreen(this, s));
    audio.startBed();
  }

  quitToFiles() {
    audio.stopBed();
    clearUI();
    const s = this.session;
    this.session = null;
    if (s?.custom) return this.openEditor();
    if (s?.anyRecipe) return this.openAnyCity();
    this.openFiles({ coop: s?.coop });
  }

  showResults(session) {
    const r = new ResultsScreen(this, session);
    this.setScreen(r);
  }

  nextCityIndex(session) {
    if (session.cityIndex < 0 || session.cityIndex >= CITIES.length - 1) return null;
    return session.cityIndex + 1;
  }

  openEditor(initial) {
    this.attract = null;
    clearUI();
    this.setScreen(new EditorScreen(this, initial));
  }

  overlay(Form) {
    const prev = this.overlayOpen;
    if (prev) return;
    const f = new Form(this, () => { this.overlayOpen = null; });
    this.overlayOpen = f;
    f.mount();
  }
  openSettings() { this.overlay(SettingsForm); }
  openRecords() { this.overlay(RecordsForm); }
  openRequisition() {
    this.overlay(class extends RequisitionForm {
      close() { super.close(); app.screen instanceof FilesScreen && app.screen.renderBrief(CITIES[app.screen.index]); }
    });
  }

  reloadScreen() {
    const s = this.screen;
    if (!s) return;
    s.unmount?.();
    if (s instanceof GameScreen) { const g = new GameScreen(this, s.s); this.screen = g; g.mount(); }
    else if (s instanceof CoverScreen) this.toCover();
    else if (s instanceof FilesScreen) this.openFiles({ coop: s.coop });
    else s.mount?.();
  }

  key(e) {
    if (e.target.closest?.('input, textarea, select')) return;
    if (this.overlayOpen) { if (e.key === 'Escape') this.overlayOpen.close(); return; }
    this.screen?.key?.(e);
  }
}

// Hooks for tools/shots.mjs: apply a scripted plan and fast-forward a run. Not reachable from the UI.
App.prototype.debugPlan = function (strategy = 'balanced', variant = 1) {
  const s = this.session;
  if (!s) return 0;
  const plan = autoPlan(s.map, s.grid, s.mission, s.outbreaks, strategy, variant, s.mods.budgetMul || 1);
  s.loadPlan(plan);
  this.screen?.refresh?.();
  return s.placements.length;
};
App.prototype.debugAdvance = function (seconds, calls = true) {
  const sim = this.session?.sim;
  if (!sim) return null;
  const end = sim.time + seconds;
  while (sim.state === 'running' && sim.time < end) { sim.step(); if (calls) autoCallIns(sim); }
  return sim.state;
};
App.prototype.debugFindWin = function (cityIndex, strategies = ['balanced', 'sensible', 'turtle'], variants = 6) {
  for (const st of strategies) for (let v = 1; v <= variants; v++) {
    this.openCity(cityIndex);
    this.debugPlan(st, v);
    this.screen.go();
    if (this.debugAdvance(900) === 'won') return `${st}:${v}`;
  }
  return null;
};

const app = new App();
window.zmasher = app;
app.boot().catch(err => {
  console.error(err);
  const b = document.querySelector('.boot-line');
  if (b) b.textContent = t('boot.failed');
});
export { PAL, ui };
