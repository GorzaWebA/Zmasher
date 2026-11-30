import { Sim, K } from '../sim/sim.js';
import { TICK, UNITS, ABILITIES, STEER } from '../sim/defs.js';
import { snapPlacement, roadAngleAt, cellAt } from '../sim/placement.js';
import { pickOutbreaks, spawnCivilians, pickArrivals } from '../sim/mission.js';
import { applyMutators } from '../sim/mutators.js';
import { Rng } from '../core/rng.js';
import { simplify, polylineLength } from '../core/geom.js';
import { audio } from '../audio/audio.js';
import { load, save } from './save.js';
import { t } from '../i18n/i18n.js';

export const SPEEDS = [0, 0.5, 1, 2, 4];

// One mission from planning to the after-action report. Holds the plan, its undo history and the sim.
export class Session {
  constructor(app, { map, grid, mission, mutators = [], mods = {}, key, coop = false, custom = false, cityIndex = -1, plan }) {
    this.app = app;
    this.map = map;
    this.grid = grid;
    this.baseMission = mission;
    this.mutators = mutators;
    this.mods = mods;
    this.key = key;
    this.coop = coop;
    this.custom = custom;
    this.cityIndex = cityIndex;
    const applied = applyMutators(mission, mutators);
    this.mission = applied.mission;
    this.rules = applied.rules;
    this.scoreMul = applied.scoreMul;
    this.outbreaks = pickOutbreaks(map, grid, this.mission);
    this.arrivals = pickArrivals(map, grid, this.mission);
    const players = coop ? 2 : 1;
    this.budget = Array.from({ length: players }, () => Math.round((this.mission.budget * (mods.budgetMul || 1)) / players));
    this.officer = 0;
    this.placements = [];
    this.undoStack = [];
    this.redoStack = [];
    this.nextId = 1;
    this.phase = 'plan';
    this.speedIndex = 2;
    this.acc = 0;
    this.sim = null;
    this.restarts = 0;
    const rng = new Rng('sim:' + (this.mission.seed ?? map.seed) + ':' + mutators.join(','));
    const ghostPos = spawnCivilians(map, grid, this.mission.population, rng.fork('civ'), this.outbreaks);
    this.ghosts = new Float32Array(ghostPos.length * 2);
    ghostPos.forEach(([x, y], i) => {
      this.ghosts[i * 2] = x;
      this.ghosts[i * 2 + 1] = y;
    });
    if (plan) this.loadPlan(plan);
  }

  spent(owner = this.officer) {
    let s = 0;
    for (const p of this.placements) if ((p.owner || 0) === owner && UNITS[p.type]) s += UNITS[p.type].cost;
    return s;
  }
  remaining(owner = this.officer) {
    return this.budget[owner] - this.spent(owner);
  }

  snapCtx() {
    return { map: this.map, grid: this.grid, outbreaks: this.outbreaks, placements: this.placements, remaining: this.remaining() };
  }

  preview(type, x, y) {
    if (type === 'hold') return { ok: this.holdCount() < STEER.holds && this.walkableAt(x, y), x, y, reason: 'place.needStreet' };
    return snapPlacement(this.snapCtx(), type, x, y);
  }

  walkableAt(x, y) {
    const c = cellAt(this.grid, x, y);
    return c >= 0 && [1, 3, 4, 6, 7].includes(this.grid.terrain[c]);
  }
  holdCount(owner = this.officer) {
    return this.phase === 'plan'
      ? this.placements.filter(p => p.type === 'hold' && (p.owner || 0) === owner).length
      : this.sim.holds.filter(h => h.owner === owner).length;
  }
  corridorCount(owner = this.officer) {
    return this.phase === 'plan'
      ? this.placements.filter(p => p.type === 'corridor' && (p.owner || 0) === owner).length
      : this.sim.corridors.filter(c => c.owner === owner).length;
  }

  pushHistory() {
    this.undoStack.push(this.placements.map(p => ({ ...p })));
    if (this.undoStack.length > 200) this.undoStack.shift();
    this.redoStack.length = 0;
  }

  place(type, x, y) {
    if (UNITS[type] && this.mission.units && !this.mission.units.includes(type)) return { ok: false, reason: 'place.unknown' };
    if (type === 'hold') {
      if (this.holdCount() >= STEER.holds) return { ok: false, reason: 'place.limit' };
      if (!this.walkableAt(x, y)) return { ok: false, reason: 'place.needStreet' };
      this.pushHistory();
      const rec = { id: this.nextId++, type: 'hold', owner: this.officer, x, y };
      this.placements.push(rec);
      return { ok: true, rec };
    }
    const s = snapPlacement(this.snapCtx(), type, x, y);
    if (!s.ok) return s;
    this.pushHistory();
    const rec = { ...s, id: this.nextId++, type, owner: this.officer, tapX: x, tapY: y };
    this.placements.push(rec);
    return { ok: true, rec };
  }

  addCorridor(pts) {
    if (this.corridorCount() >= STEER.corridors) return { ok: false, reason: 'place.limit' };
    const s = simplify(pts, 3);
    if (polylineLength(s) < 30) return { ok: false, reason: 'place.needStreet' };
    if (this.phase === 'run') {
      this.sim.command({ type: 'corridor', pts: s, owner: this.officer });
      return { ok: true };
    }
    this.pushHistory();
    this.placements.push({
      id: this.nextId++,
      type: 'corridor',
      owner: this.officer,
      pts: s.map(v => Math.round(v * 10) / 10),
      x: s[0],
      y: s[1],
    });
    return { ok: true };
  }

  remove(id) {
    const p = this.placements.find(q => q.id === id);
    if (!p) return null;
    this.pushHistory();
    this.placements = this.placements.filter(q => q.id !== id);
    return p;
  }

  undo() {
    if (!this.undoStack.length) return false;
    this.redoStack.push(this.placements);
    this.placements = this.undoStack.pop();
    return true;
  }
  redo() {
    if (!this.redoStack.length) return false;
    this.undoStack.push(this.placements);
    this.placements = this.redoStack.pop();
    return true;
  }
  clear() {
    if (!this.placements.length) return;
    this.pushHistory();
    this.placements = [];
  }

  planRecord() {
    return {
      placements: this.placements.map(p =>
        p.type === 'corridor'
          ? { type: 'corridor', owner: p.owner, pts: p.pts }
          : p.type === 'hold'
            ? { type: 'hold', owner: p.owner, x: p.x, y: p.y }
            : { type: p.type, owner: p.owner, x: Math.round(p.tapX * 10) / 10, y: Math.round(p.tapY * 10) / 10 },
      ),
    };
  }

  loadPlan(plan) {
    this.placements = [];
    for (const p of plan.placements || []) {
      // A plan kept from another night may hold units tonight's stores don't have.
      if (UNITS[p.type] && this.mission.units && !this.mission.units.includes(p.type)) continue;
      const prev = this.officer;
      this.officer = p.owner || 0;
      if (p.type === 'corridor')
        this.placements.push({ id: this.nextId++, type: 'corridor', owner: this.officer, pts: p.pts, x: p.pts[0], y: p.pts[1] });
      else if (p.type === 'hold') this.placements.push({ id: this.nextId++, type: 'hold', owner: this.officer, x: p.x, y: p.y });
      else {
        const s = snapPlacement({ ...this.snapCtx(), remaining: null }, p.type, p.x, p.y);
        if (s.ok) this.placements.push({ ...s, id: this.nextId++, type: p.type, owner: this.officer, tapX: p.x, tapY: p.y });
      }
      this.officer = prev;
    }
    this.undoStack = [];
    this.redoStack = [];
  }

  start() {
    const plan = this.planRecord();
    const d = load();
    if (this.planKey || this.key) {
      d.plans[this.planKey || this.key] = plan;
      save();
    }
    this.sim = new Sim({
      map: this.map,
      grid: this.grid,
      mission: { ...this.baseMission, players: this.coop ? 2 : 1 },
      plan,
      mods: this.mods,
      mutators: this.mutators,
    });
    this.phase = 'run';
    this.acc = 0;
    this.speedIndex = 2;
    this.logCursor = 0;
    this.endTimer = 0;
    this.lastCaseMark = 0;
  }

  get speed() {
    return SPEEDS[this.speedIndex];
  }
  setSpeed(i) {
    this.speedIndex = Math.max(0, Math.min(SPEEDS.length - 1, i));
  }

  advance(dt) {
    if (this.phase !== 'run' || !this.sim) return 0;
    const sim = this.sim;
    if (sim.state !== 'running') {
      this.endTimer += dt;
      return 1;
    }
    this.acc += Math.min(dt, 0.1) * this.speed;
    let steps = 0;
    while (this.acc >= TICK && steps < 12) {
      sim.step();
      this.acc -= TICK;
      steps++;
      if (sim.state !== 'running') break;
    }
    if (steps >= 12) this.acc = 0;
    return this.acc / TICK;
  }

  // View for the renderer.
  view(extra = {}) {
    const sim = this.sim;
    if (this.phase === 'plan' || !sim) {
      return {
        units: this.placements
          .filter(p => UNITS[p.type])
          .map(p => ({
            ...p,
            alive: true,
            open: false,
            mines: p.mines?.map(([x, y]) => ({ x, y, armed: true })),
            maxHp: null,
            hp: null,
            range: (UNITS[p.type].range || 0) * (this.mods.rangeMul?.[p.type] || 1) * this.rules.rangeMul,
            occ: 0,
            cap: this.capacityOf(p),
          })),
        corridors: this.placements.filter(p => p.type === 'corridor'),
        holds: this.placements.filter(p => p.type === 'hold'),
        outbreaks: this.outbreaks,
        arrivals: this.arrivals,
        ghosts: this.ghosts,
        pencil: this.pencil,
        showSpans: true,
        ...extra,
      };
    }
    return {
      sim,
      units: sim.units,
      corridors: sim.corridors,
      holds: sim.holds,
      outbreaks: this.outbreaks,
      arrivals: sim.arrivals.filter(a => !a.done),
      clock: sim.time,
      speed: this.speed,
      showSpans: true,
      ...extra,
    };
  }

  capacityOf(p) {
    if (p.type === 'evac') return UNITS.evac.capacity;
    return p.type === 'shelter' ? Math.round((p.cap || UNITS.shelter.capacity) * (this.mods.shelterCap || 1)) : 0;
  }

  abilityIds() {
    return Object.keys(ABILITIES).filter(id => (this.mission.abilities?.[id] || 0) > 0 && this.rules.abilities);
  }
  defaultLineFor(x, y) {
    const ra = roadAngleAt(this.map, this.grid, x, y);
    const a = ra ? ra.ang : 0;
    const L = ABILITIES.lowpass.length / 2;
    return { x: x - Math.cos(a) * L, y: y - Math.sin(a) * L, x2: x + Math.cos(a) * L, y2: y + Math.sin(a) * L };
  }

  callIn(id, x, y, x2, y2) {
    if (!this.sim.canCall(this.officer, id)) {
      audio.deny();
      return false;
    }
    this.sim.command({ type: 'ability', id, owner: this.officer, x, y, x2, y2 });
    audio.radio();
    return true;
  }

  restart() {
    this.restarts++;
    const d = load();
    d.counters.restarts = (d.counters.restarts || 0) + 1;
    save();
    this.start();
  }

  // Going back to the plan keeps last night in pencil: where people were infected, where it broke and which
  // shelters fell, so the next plan is drawn over the evidence of the last one.
  backToPlan() {
    const sim = this.sim;
    if (sim && sim.time > 5) {
      const pts = sim.infectionPoints,
        marks = [];
      const every = Math.max(1, Math.ceil(pts.length / 3 / 500));
      for (let i = 0; i < pts.length; i += 3 * every) marks.push(pts[i], pts[i + 1]);
      this.pencil = {
        marks,
        broke: realBreak(sim),
        fallen: sim.units
          .filter(u => !u.alive && (u.type === 'shelter' || u.type === 'evac' || u.type === 'gate' || u.type === 'barricade'))
          .map(u => [u.x, u.y]),
        state: sim.result?.state || 'running',
        time: sim.time,
      };
    }
    this.phase = 'plan';
    this.sim = null;
  }
}

// A break is the 20-second window that cost the town a real share of its people after the opening, or any
// window on a night that was lost. Three infections next to the outbreak at 01:07 are the outbreak, not a break.
export function realBreak(sim) {
  const bp = sim.breakPoint();
  if (!bp) return null;
  if (sim.result && sim.result.state !== 'won') return bp;
  return bp.t > 60 && bp.count >= Math.max(6, sim.population * 0.02) ? bp : null;
}

export { K, t };
