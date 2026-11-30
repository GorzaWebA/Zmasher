import { Renderer } from './render/renderer.js';
import { setColourBlind } from './render/palette.js';
import { Input } from './input/input.js';
import { generateCity } from './map/citygen.js';
import { buildGrid } from './map/grid.js';
import { fattenMap, decodeShare } from './map/codec.js';
import { fetchOSMCity } from './map/osm.js';
import { cityName } from './map/names.js';
import { Sim } from './sim/sim.js';
import { pickOutbreaks, spawnCivilians, pickArrivals } from './sim/mission.js';
import { Session } from './game/session.js';
import { CITIES, EXERCISE, missionFor, missionForMap, makeMission, modsFrom } from './game/campaign.js';
import { autoPlan, autoCallIns } from './game/autoplan.js';
import { load } from './game/save.js';
import { Rng } from './core/rng.js';
import { audio } from './audio/audio.js';
import { setLang, t } from './i18n/i18n.js';
import { GameScreen, layoutMode } from './ui/game.js';
import { ResultsScreen } from './ui/results.js';
import { CoverScreen, FilesScreen, AnyCityScreen, RequisitionForm } from './ui/menus.js';
import { SettingsForm, RecordsForm } from './ui/forms.js';
import { EditorScreen } from './ui/editor.js';
import { WatchScreen } from './ui/watch.js';
import { watchMission, townRecipe } from './game/watch.js';
import { toast, clearUI, clearStrips } from './ui/dom.js';

const SIZES = { s: [900, 640], m: [1150, 800], l: [1450, 1000] };
const params = new URLSearchParams(location.search);

class App {
  constructor() {
    this.canvas = document.getElementById('world');
    this.renderer = new Renderer(this.canvas);
    this.screen = null;
    this.cache = new Map();
    this.fps = 60;
    this.showFps = params.has('fps');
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
    addEventListener('pointerdown', () => audio.unlock(), { passive: true });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.screen?.session?.phase === 'run') this.screen.setSpeed?.(0);
    });
    this.resize();
  }

  get settings() {
    return load().settings;
  }

  applySettings() {
    const st = this.settings;
    setLang(st.lang || (navigator.language || 'en').slice(0, 2));
    setColourBlind(!!st.cb);
    this.reduced = st.reduced ?? matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.renderer.reduced = this.reduced;
    document.documentElement.classList.toggle('reduced', this.reduced);
    document.documentElement.style.setProperty('--ui-scale', st.uiScale);
    audio.setVolumes({ master: st.master, music: st.music, effects: st.effects });
    if (this.renderer.map) this.renderer.paletteChanged();
  }

  resize() {
    this.renderer.resize();
    document.documentElement.classList.toggle('touch', matchMedia('(pointer: coarse)').matches);
    document.documentElement.dataset.layout = layoutMode();
    this.screen?.resized?.();
    if (this.screen?.insets) this.renderer.cam.insets = this.screen.insets();
    else if (this.screen instanceof CoverScreen) return this.fitCover(true);
    if (this.renderer.map) this.renderer.cam.fit(innerWidth < 900 ? 10 : 30, true);
  }

  async boot() {
    try {
      await Promise.race([
        Promise.all(
          [
            '700 12px Overpass',
            '400 12px Overpass',
            '400 12px "Courier Prime"',
            '700 12px "Courier Prime"',
            '800 12px "Big Shoulders Stencil Display"',
          ].map(f => document.fonts.load(f)),
        ),
        new Promise(r => setTimeout(r, 2500)),
      ]);
    } catch {}
    this.applySettings();
    let opened = false;
    if (location.hash.startsWith('#map=')) {
      try {
        const share = await decodeShare(location.hash);
        history.replaceState(null, '', location.pathname + location.search);
        if (share.k === 'm') {
          this.openCustom(fattenMap(share.map), share.mission);
          opened = true;
        } else if (share.k === 'g') {
          this.openAny(share.seed, share.style, share.size);
          opened = true;
        }
        if (opened) toast(t('cover.shared'));
      } catch {
        toast(t('ed.badCode'), { level: 'bad' });
      }
    }
    if (!opened) this.toCover();
    const boot = document.getElementById('boot');
    boot.classList.add('gone');
    setTimeout(() => boot.remove(), 500);
    let last = performance.now();
    const loop = now => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      this.fps += (1 / Math.max(dt, 1e-3) - this.fps) * 0.05;
      this.renderer.draw(this.screen?.frame?.(dt) || {}, dt);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
      navigator.serviceWorker
        .register('sw.js')
        .then(reg => {
          reg.addEventListener('updatefound', () => {
            const w = reg.installing;
            w?.addEventListener('statechange', () => {
              if (w.state === 'installed' && navigator.serviceWorker.controller) toast(t('misc.update'), { ms: 6000 });
            });
          });
        })
        .catch(() => {});
    }
  }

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

  showMap(map, grid) {
    if (this.renderer.map !== map) this.renderer.setMap(map, grid);
  }

  // Leaves room for the panels a screen keeps on top of the plan, by layout.
  fitTo(insetsByLayout) {
    const cam = this.renderer.cam;
    const mode = layoutMode();
    cam.insets = { top: 0, bottom: 0, left: 0, right: 0, ...insetsByLayout[mode] };
    cam.fit(mode === 'wide' ? 20 : 8);
  }

  setScreen(next) {
    this.screen?.unmount?.();
    this.screen = next;
    if (next?.insets) this.renderer.cam.insets = next.insets();
    next?.mount?.();
  }

  toCover() {
    audio.stopBed();
    clearStrips();
    this.startAttract();
    const cover = new CoverScreen(this);
    cover.frame = dt => this.attractFrame(dt);
    this.setScreen(cover);
  }

  fitCover() {
    this.fitTo({
      wide: { left: Math.min(470, innerWidth * 0.42) },
      portrait: { bottom: innerHeight * 0.62 },
      side: { left: Math.min(390, innerWidth * 0.47) },
    });
  }

  startAttract() {
    const day = new Date().toISOString().slice(0, 10);
    const seed = cityName(day + ':' + (this.attractN = (this.attractN || 0) + 1));
    const style = new Rng(seed).pick(['river', 'port', 'hill', 'junction']);
    const { map, grid } = this.city({ seed, style, w: 1150, h: 800 });
    const mission = missionForMap(map, { seed, sites: 3, casesPerSite: 9, failBelow: 0.2, abilities: { lowpass: 1, blanket: 1, drop: 1 } });
    // The demo uses the street-closing planner, so the cover shows gates, barricades, mines and a corridor at work.
    const plan = autoPlan(map, grid, mission, pickOutbreaks(map, grid, mission), 'closer', this.attractN);
    this.attract = new Sim({ map, grid, mission, plan });
    this.attractAcc = 0;
    this.showMap(map, grid);
  }

  attractFrame(dt) {
    const sim = this.attract;
    if (!sim) return {};
    this.attractAcc += dt;
    while (this.attractAcc > 0.05) {
      sim.step();
      autoCallIns(sim);
      this.attractAcc -= 0.05;
    }
    this.renderer.fx.ingest(sim.fx);
    sim.fx.length = 0;
    if (sim.state !== 'running') {
      this.attractEnd = (this.attractEnd || 0) + dt;
      if (this.attractEnd > 4) {
        this.attractEnd = 0;
        this.startAttract();
      }
    }
    return { sim, units: sim.units, corridors: sim.corridors, holds: sim.holds, alpha: this.attractAcc / 0.05, speed: 1, labels: false };
  }

  openFiles({ coop = false } = {}) {
    this.attract = null;
    clearStrips();
    const files = new FilesScreen(this, { coop });
    files.frame = () => this.previewView;
    this.setScreen(files);
  }

  previewCity(facts) {
    const { map, grid, mission, outbreaks, arrivals } = facts;
    this.showMap(map, grid);
    this.previewView = { outbreaks, arrivals, ghosts: spawnCivilians(map, grid, mission.population, new Rng('preview'), outbreaks).flat() };
    this.fitTo({
      wide: { left: Math.min(400, innerWidth * 0.38) + 26, right: Math.min(440, innerWidth * 0.44) + 26 },
      portrait: { top: 96, bottom: innerHeight * 0.52 },
      side: { left: Math.min(420, innerWidth * 0.5) + 16, right: 0 },
    });
  }

  openAnyCity() {
    this.attract = null;
    const screen = new AnyCityScreen(this);
    screen.frame = () => this.previewView;
    this.setScreen(screen);
  }

  anyMission(name, style, size) {
    const [w, hgt] = SIZES[size] || SIZES.m;
    const recipe = { seed: name, style, w, h: hgt, name };
    const { map } = this.city(recipe);
    return { recipe, mission: missionForMap(map, { id: `any:${name}:${style}:${size}`, seed: name, name }) };
  }

  previewAny(name, style, size) {
    const { recipe, mission } = this.anyMission(name, style, size);
    const { map, grid } = this.city(recipe);
    const outbreaks = pickOutbreaks(map, grid, mission);
    this.showMap(map, grid);
    this.previewView = {
      outbreaks,
      arrivals: pickArrivals(map, grid, mission),
      ghosts: spawnCivilians(map, grid, mission.population, new Rng('preview'), outbreaks).flat(),
    };
    this.fitTo({
      wide: { right: Math.min(470, innerWidth * 0.46) },
      portrait: { bottom: innerHeight * 0.55 },
      side: { left: Math.min(420, innerWidth * 0.5) + 16 },
    });
  }

  openAny(name, style, size) {
    const { recipe, mission } = this.anyMission(name, style, size);
    const { map, grid } = this.city(recipe);
    this.lastAnyName = name;
    this.startSession({ map, grid, mission, key: mission.id, cityIndex: -1, anyRecipe: { name, style, size } });
  }

  // Real streets for a typed place. On any failure the player stays on the Any city page with a message
  // that says what went wrong; drawing a made-up town instead is their call, not a silent fallback.
  async tryOSM(name) {
    if (!name) {
      toast(t('files.osmEmpty'), { level: 'bad' });
      return false;
    }
    toast(t('files.osmWorking', { name }), { ms: 30000 });
    try {
      const map = await fetchOSMCity(name);
      clearStrips();
      toast(t('files.osmOk', { name: map.name }), { level: 'good' });
      const mission = missionForMap(map, { id: 'osm:' + map.name, seed: map.name, name: map.name });
      this.startSession({ map, grid: buildGrid(map), mission, key: mission.id, cityIndex: -1 });
      return true;
    } catch (e) {
      clearStrips();
      const kind = e.kind || 'failed';
      toast(t('files.osm.' + kind, { name }), {
        level: 'bad',
        ms: 7000,
        sub: ['busy', 'search', 'failed'].includes(kind) ? String(e.message || e).slice(0, 80) : undefined,
      });
      return false;
    }
  }

  openCity(index, { coop = this.lastCoop || false, mutators = this.lastMutators || [] } = {}) {
    const city = CITIES[index];
    if (!city) return;
    this.lastCity = index;
    this.lastCoop = coop;
    this.lastMutators = mutators;
    const { map, grid } = this.city({ ...city.map, name: city.name });
    const progress = load().progress[city.id];
    this.startSession({
      map,
      grid,
      mission: missionFor(city, { coop }),
      key: city.id,
      planKey: coop ? city.id + ':coop' : city.id,
      cityIndex: index,
      coop,
      mutators: progress?.cleared ? mutators : [],
      // The checklist is for officers who skipped the exercise.
      tutorial: index === 0 && !progress?.cleared && !coop && !load().progress[EXERCISE.key]?.cleared,
    });
  }

  openWatch() {
    this.attract = null;
    clearUI();
    const screen = new WatchScreen(this);
    screen.frame = () => this.previewView;
    this.setScreen(screen);
  }

  // One night on watch: the town as it stands tonight, with tonight's stores. The plan is kept per town.
  openWatchNight(townId) {
    const w = load().watch;
    const town = w?.towns[townId];
    if (!town) return;
    const recipe = townRecipe(town);
    const { map, grid } = this.city(recipe);
    const mission = watchMission(w, town);
    this.startSession({
      map,
      grid,
      mission,
      key: mission.id,
      planKey: `watch:${recipe.seed}:${recipe.style}:${town.size}`,
      cityIndex: -1,
      watch: { seed: w.seed, night: w.night, townId },
    });
  }

  openExercise() {
    const { map, grid } = this.city({ ...EXERCISE.map, name: EXERCISE.name });
    this.startSession({
      map,
      grid,
      mission: makeMission({ ...EXERCISE, seed: EXERCISE.id }),
      key: EXERCISE.key,
      cityIndex: -1,
      exercise: true,
    });
  }

  openCustom(map, def) {
    const mission = makeMission({
      id: 'custom:' + (map.name || 'map'),
      seed: map.seed || map.name,
      name: map.name,
      population: def.population,
      budget: def.budget,
      timeLimit: def.timeLimit,
      outbreaks: def.sites.map(s => ({ x: s.x, y: s.y, count: s.count || 7 })),
      abilities: { lowpass: 1, drop: 1, blanket: 1, rotor: 1, lance: 1, tincan: 1 },
    });
    this.startSession({ map, grid: buildGrid(map), mission, key: mission.id, cityIndex: -1, custom: true });
  }

  startSession({
    map,
    grid,
    mission,
    key,
    planKey,
    cityIndex,
    coop = false,
    mutators = [],
    custom = false,
    plan,
    anyRecipe,
    tutorial = false,
    exercise = false,
    watch = null,
  }) {
    audio.unlock();
    audio.ui('page');
    this.attract = null;
    clearUI();
    const binder = load();
    const session = new Session(this, {
      map,
      grid,
      mission,
      mutators,
      mods: modsFrom(binder.upgrades),
      key,
      coop,
      custom,
      cityIndex,
      plan: plan || binder.plans[planKey || key],
    });
    session.planKey = planKey || key;
    session.anyRecipe = anyRecipe;
    session.tutorial = tutorial;
    session.exercise = exercise;
    session.watch = watch;
    this.session = session;
    this.renderer.setMap(map, grid);
    this.setScreen(new GameScreen(this, session));
    audio.startBed();
  }

  restartRun() {
    const session = this.session;
    if (!session) return;
    clearUI();
    this.renderer.setMap(session.map, session.grid);
    session.phase = 'plan';
    const game = new GameScreen(this, session);
    this.setScreen(game);
    game.go();
  }

  replan() {
    const session = this.session;
    if (!session) return;
    clearUI();
    audio.stopBed();
    session.backToPlan();
    this.renderer.setMap(session.map, session.grid);
    this.setScreen(new GameScreen(this, session));
    audio.startBed();
  }

  quitToFiles() {
    audio.stopBed();
    clearUI();
    const session = this.session;
    this.session = null;
    if (session?.custom) return this.openEditor();
    if (session?.watch) return this.openWatch();
    if (session?.anyRecipe) return this.openAnyCity();
    this.openFiles({ coop: session?.coop });
  }

  showResults(session) {
    clearStrips();
    // Once the first night is contained, the checklist has done its job.
    if (session.sim?.result?.state === 'won') session.tutorial = false;
    this.setScreen(new ResultsScreen(this, session));
  }

  nextCityIndex(session) {
    if (session.exercise) return 0;
    if (session.cityIndex < 0 || session.cityIndex >= CITIES.length - 1) return null;
    return session.cityIndex + 1;
  }

  openEditor(initial) {
    this.attract = null;
    clearUI();
    this.setScreen(new EditorScreen(this, initial));
  }

  overlay(Form, after) {
    if (this.overlayOpen) return;
    const form = new Form(this, () => {
      this.overlayOpen = null;
      delete document.body.dataset.page;
      after?.();
    });
    this.overlayOpen = form;
    document.body.dataset.page = 'open';
    form.mount();
  }
  openSettings(after) {
    this.overlay(SettingsForm, () => {
      if (this.screen instanceof CoverScreen) this.reloadScreen();
      after?.();
    });
  }
  openRecords() {
    this.overlay(RecordsForm);
  }
  openRequisition() {
    this.overlay(RequisitionForm, () => {
      if (this.screen instanceof FilesScreen) this.screen.renderBrief(CITIES[this.screen.index]);
    });
  }

  reloadScreen() {
    const current = this.screen;
    if (!current) return;
    if (current instanceof GameScreen) {
      current.unmount();
      const g = new GameScreen(this, current.session);
      this.screen = g;
      g.mount();
    } else if (current instanceof CoverScreen) {
      current.unmount();
      const c = new CoverScreen(this);
      c.frame = dt => this.attractFrame(dt);
      this.screen = c;
      c.mount();
    } else if (current instanceof FilesScreen) this.openFiles({ coop: current.coop });
    else {
      current.unmount?.();
      current.mount?.();
    }
  }

  key(e) {
    if (e.target.closest?.('input, textarea, select')) return;
    if (this.overlayOpen) {
      if (e.key === 'Escape') this.overlayOpen.close();
      return;
    }
    this.screen?.key?.(e);
  }
}

// Hooks for tools/shots.mjs, tools/clip.mjs and tools/ship-check.mjs, only with ?debug in the URL.
if (params.has('debug')) {
  Object.assign(App.prototype, {
    debugPlan(strategy = 'balanced', variant = 1) {
      const s = this.session;
      if (!s) return 0;
      s.loadPlan(autoPlan(s.map, s.grid, s.mission, s.outbreaks, strategy, variant, s.mods.budgetMul || 1));
      this.screen?.refresh?.();
      return s.placements.length;
    },
    debugAdvance(seconds, calls = true) {
      const sim = this.session?.sim;
      if (!sim) return null;
      const end = sim.time + seconds;
      while (sim.state === 'running' && sim.time < end) {
        sim.step();
        if (calls) autoCallIns(sim);
      }
      return sim.state;
    },
    debugFindWin(cityIndex, strategies = ['balanced', 'sensible', 'turtle'], variants = 6) {
      for (const st of strategies)
        for (let v = 1; v <= variants; v++) {
          this.openCity(cityIndex);
          this.debugPlan(st, v);
          this.screen.go();
          if (this.debugAdvance(900) === 'won') return `${st}:${v}`;
        }
      return null;
    },
  });
}

const app = new App();
window.zmasher = app;
app.boot().catch(err => {
  console.error(err);
  const line = document.querySelector('.boot-line');
  if (line) line.textContent = t('boot.failed');
});
