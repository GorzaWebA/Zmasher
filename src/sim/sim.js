import { Rng } from '../core/rng.js';
import { SpatialHash } from '../core/spatial.js';
import { distToSeg } from '../core/geom.js';
import { FieldSolver, INF, stepCell } from './fields.js';
import { PEOPLE, UNITS, ABILITIES, STEER, TICK, ZNAMES, SCORE, ROOF_BASH } from './defs.js';
import { T, CELL, isWalkableTerrain } from '../map/grid.js';
import { cellAt, cellCenter, resolvePlan, streetNameAt } from './placement.js';
import { pickOutbreaks, spawnCivilians, pickArrivals } from './mission.js';
import { applyMutators } from './mutators.js';

// PENDING slots belong to cases that haven't arrived along the roads yet.
export const K = { CIV: 0, CASE: 1, TURNING: 2, DEAD: 3, SHELTERED: 4, PENDING: 5 };
const CALM = 0,
  ALERT = 1;
const STEP = 10;
const WALL_BASH_COST = 230;
// How much less appealing than a person in the open an armed post or an occupied shelter is to a case,
// in field units (10 per cell). Low enough that stragglers find the guns before dawn.
const GUN_PULL = 50;
const SHELTER_PULL = 140;
// People waiting at a landing pad are standing in the open: nearly as tempting as anyone else.
const PAD_PULL = 70;
// Shelters and landing pads both take people in at a door; only a shelter has walls.
const takesPeople = u => u.type === 'shelter' || u.type === 'evac';

export class Sim {
  constructor({ map, grid, mission: baseMission, plan = { placements: [] }, mods = {}, mutators = [] }) {
    const { mission, rules, scoreMul } = applyMutators(baseMission, mutators);
    this.map = map;
    this.grid = grid;
    this.mission = mission;
    this.rules = rules;
    this.scoreMul = scoreMul;
    this.mods = mods;
    this.rng = new Rng('sim:' + (mission.seed ?? map.seed) + ':' + mutators.join(',') + (mission.variant ? ':' + mission.variant : ''));
    this.tick = 0;
    this.time = 0;
    this.state = 'running';
    this.endReason = null;
    const { cols, rows } = grid;
    this.cols = cols;
    this.rows = rows;
    const n = cols * rows;
    this.terrain = grid.terrain.slice();
    this.pass = new Uint8Array(n);
    this.walkable = new Uint8Array(n);
    this.blocker = new Int16Array(n).fill(-1);
    this.unitNear = new Int16Array(n).fill(-1);
    this.doorOf = new Int16Array(n).fill(-1);
    this.corDX = new Float32Array(n);
    this.corDY = new Float32Array(n);
    this.zEnter = new Uint16Array(n);
    this.cEnter = new Uint16Array(n);
    this.dEnter = new Uint16Array(n);
    this.zField = new Uint16Array(n);
    this.cField = new Uint16Array(n);
    this.dField = new Uint16Array(n);
    this.solver = new FieldSolver(cols, rows);
    this.fieldsDirty = true;

    this.outbreaks = pickOutbreaks(map, grid, mission);
    this.arrivals = pickArrivals(map, grid, mission).map(a => ({ ...a, done: false }));
    const pop = mission.population;
    const initialZ = this.outbreaks.reduce((a, o) => a + o.count, 0);
    const cap = pop + initialZ + this.arrivals.reduce((a, w) => a + w.count, 0);
    this.cap = cap;
    this.n = cap;
    this.x = new Float32Array(cap);
    this.y = new Float32Array(cap);
    this.px = new Float32Array(cap);
    this.py = new Float32Array(cap);
    this.vx = new Float32Array(cap);
    this.vy = new Float32Array(cap);
    this.kind = new Uint8Array(cap);
    this.sub = new Uint8Array(cap);
    this.cstate = new Uint8Array(cap);
    this.hp = new Float32Array(cap);
    this.timer = new Float32Array(cap);
    this.alertAt = new Float32Array(cap);
    this.hold = new Int8Array(cap).fill(-1);
    this.slow = new Float32Array(cap).fill(1);
    this.stamina = new Float32Array(cap).fill(PEOPLE.civ.stamina);
    this.hash = new SpatialHash(map.w, map.h, 16, cap);
    this.zlist = new Int32Array(cap);
    this.zcount = 0;

    this.population = pop;
    this.stats = {
      infected: 0,
      killedZ: 0,
      ownFire: 0,
      drowned: 0,
      shots: 0,
      bridgesLost: 0,
      gatesBreached: 0,
      unitsLost: 0,
      abilitiesUsed: 0,
      sheltered: 0,
      evacuated: 0,
      spent: [0, 0],
      killsBy: {},
    };
    this.timeline = [];
    this.snapshots = [];
    this.infectionPoints = [];
    this.log = [];
    this.fx = [];
    this.noises = [];
    this.commands = [];
    this.effects = [];
    this.troops = [];
    this.shells = [];
    this.units = [];
    this.corridors = [];
    this.lures = [];
    this.holds = [];
    this.holdFields = [];
    this.nextId = 1;

    for (let c = 0; c < n; c++) this.walkable[c] = isWalkableTerrain(this.terrain[c]) ? 1 : 0;

    const rng = this.rng;
    const civPos = spawnCivilians(map, grid, pop, rng.fork('civ'), this.outbreaks);
    for (let i = 0; i < pop; i++) {
      this.x[i] = this.px[i] = civPos[i][0];
      this.y[i] = this.py[i] = civPos[i][1];
      this.kind[i] = K.CIV;
      this.cstate[i] = CALM;
      const ang = rng.range(0, Math.PI * 2);
      this.vx[i] = Math.cos(ang) * 0.5;
      this.vy[i] = Math.sin(ang) * 0.5;
      // The siren reaches everyone, but people take their time believing it.
      this.alertAt[i] = rules.deaf ? Infinity : rng.range(2, mods.drills ? 14 : 26);
    }
    const mix = mission.mix || {};
    let k = pop;
    for (const o of this.outbreaks) {
      for (let j = 0; j < o.count; j++, k++) {
        let x = o.x,
          y = o.y;
        for (let t = 0; t < 20; t++) {
          const a = rng.range(0, Math.PI * 2),
            r = rng.range(0, 12);
          const cx = o.x + Math.cos(a) * r,
            cy = o.y + Math.sin(a) * r;
          if (this.walkable[cellAt(grid, cx, cy)]) {
            x = cx;
            y = cy;
            break;
          }
        }
        this.x[k] = this.px[k] = x;
        this.y[k] = this.py[k] = y;
        const roll = rng.next();
        this.makeCase(k, roll < (mix.lump || 0) ? 2 : roll < (mix.lump || 0) + (mix.bolter || 0) ? 1 : 0);
      }
    }

    this.pendingStart = k;
    for (; k < cap; k++) this.kind[k] = K.PENDING;
    this.nextCaseMark = 25;

    this.bridges = [];
    for (let c = 0; c < n; c++) {
      const b = grid.bridgeId[c];
      if (b < 0) continue;
      if (!this.bridges[b]) {
        const road = map.roads.find(r => r.bridgeIndex === b);
        this.bridges[b] = { id: b, alive: true, cells: [], integrity: 100, name: road ? road.name : 'Bridge', x: 0, y: 0 };
      }
      this.bridges[b].cells.push(c);
    }
    for (const b of this.bridges) {
      if (!b) continue;
      let sx = 0,
        sy = 0;
      for (const c of b.cells) {
        const [x, y] = cellCenter(grid, c);
        sx += x;
        sy += y;
      }
      b.x = sx / b.cells.length;
      b.y = sy / b.cells.length;
    }

    const owners = mission.players || 1;
    this.budget = [];
    this.abilities = [];
    for (let p = 0; p < owners; p++) {
      this.budget.push(Math.round((mission.budget * (mods.budgetMul || 1)) / owners / 5) * 5);
      const a = {};
      for (const id of Object.keys(ABILITIES)) {
        const base = mission.abilities?.[id] ?? 0;
        a[id] = {
          charges: rules.abilities && base > 0 ? base + rules.extraCharges + (mods.charges?.[id] || 0) : 0,
          cd: mission.abilityReady?.[id] ?? 0,
        };
      }
      this.abilities.push(a);
    }

    const resolved = resolvePlan({ map, grid, outbreaks: this.outbreaks }, plan);
    for (const p of resolved) {
      if (p.type === 'corridor') this.addCorridor(p.pts, p.owner || 0);
      else if (p.type === 'hold') this.addHold(p.x, p.y, p.owner || 0);
      else {
        const owner = p.owner || 0;
        const cost = UNITS[p.type].cost;
        if (this.stats.spent[owner] + cost > this.budget[owner]) continue;
        this.stats.spent[owner] += cost;
        this.addUnit(p);
      }
    }
    this.rebuildPassability();
    this.recordSample();
    for (const o of this.outbreaks) this.event('outbreak', { cases: o.count, street: o.street || '' }, o.x, o.y, 'bad');
  }

  makeCase(i, type) {
    this.kind[i] = K.CASE;
    this.sub[i] = type;
    this.hp[i] = PEOPLE[ZNAMES[type]].hp * this.rules.zHp;
    this.timer[i] = 0;
    this.hold[i] = -1;
  }

  event(key, params, x, y, level = 'info') {
    this.log.push({ t: this.time, key, params, x, y, level });
  }

  addUnit(p) {
    const def = UNITS[p.type];
    const rm = this.mods.rangeMul?.[p.type] || 1;
    const u = {
      id: this.nextId++,
      type: p.type,
      owner: p.owner || 0,
      x: p.x,
      y: p.y,
      ang: p.ang || 0,
      hp: def.hp * (this.mods.hpMul?.[p.type] || 1),
      maxHp: def.hp * (this.mods.hpMul?.[p.type] || 1),
      cd: this.rng.range(0, 0.6),
      heat: 0,
      hot: false,
      alive: true,
      range: (def.range || 0) * rm * this.rules.rangeMul,
      street: p.street || '',
      block: p.block ?? -1,
      cell: p.cell,
      noiseCd: 0,
      target: -1,
      aimX: p.x,
      aimY: p.y,
      flash: 0,
    };
    if (p.type === 'shelter') {
      u.cap = Math.round((p.cap || def.capacity) * (this.mods.shelterCap || 1));
      u.occ = 0;
      u.door = p.door;
      u.doorX = p.doorX;
      u.doorY = p.doorY;
      u.name = p.name || p.street || '';
    }
    if (p.type === 'evac') {
      u.cap = def.capacity;
      u.occ = 0;
      u.door = p.cell;
      u.doorX = p.x;
      u.doorY = p.y;
      u.name = p.street || '';
      u.nextLift = def.first;
      u.lifted = 0;
    }
    if (p.type === 'decoy') u.until = def.life;
    if (p.type === 'barricade' || p.type === 'gate') {
      u.cells = p.cells;
      u.open = false;
      u.ax = p.ax;
      u.ay = p.ay;
      u.bx = p.bx;
      u.by = p.by;
    }
    if (p.type === 'mines') u.mines = p.mines.map(([x, y]) => ({ x, y, armed: true }));
    if (p.type === 'charge') {
      u.bridge = p.bridge ?? -1;
      u.armed = true;
    }
    this.units.push(u);
    return u;
  }

  rebuildPassability() {
    const { pass, walkable, blocker, unitNear, doorOf, cols, rows } = this;
    blocker.fill(-1);
    unitNear.fill(-1);
    doorOf.fill(-1);
    for (const u of this.units) {
      if (!u.alive) continue;
      if (u.cells && !(u.type === 'gate' && u.open)) for (const c of u.cells) if (walkable[c]) blocker[c] = u.id;
      if (takesPeople(u)) {
        const x = u.door % cols,
          y = (u.door - x) / cols;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx,
              ny = y + dy;
            if (nx >= 0 && ny >= 0 && nx < cols && ny < rows) doorOf[ny * cols + nx] = u.id;
          }
      }
      if (u.type !== 'barricade' && u.type !== 'gate' && u.type !== 'mines' && u.type !== 'charge' && !u.spent) {
        const c0 = cellAt(this.grid, u.x, u.y);
        const x = c0 % cols,
          y = (c0 - x) / cols;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx,
              ny = y + dy;
            if (nx >= 0 && ny >= 0 && nx < cols && ny < rows) unitNear[ny * cols + nx] = u.id;
          }
      }
    }
    for (let c = 0; c < pass.length; c++) pass[c] = walkable[c] && blocker[c] < 0 ? 1 : 0;
    this.fieldsDirty = true;
  }

  unitById(id) {
    for (const u of this.units) if (u.id === id) return u;
    return null;
  }

  addCorridor(pts, owner = 0) {
    if (this.corridors.filter(c => c.owner === owner).length >= STEER.corridors) return null;
    const c = { id: this.nextId++, pts, owner };
    this.corridors.push(c);
    this.rebuildCorridors();
    return c;
  }
  removeCorridor(id) {
    this.corridors = this.corridors.filter(c => c.id !== id);
    this.rebuildCorridors();
  }
  rebuildCorridors() {
    const { corDX, corDY, grid } = this;
    corDX.fill(0);
    corDY.fill(0);
    const R = STEER.corridorRadius;
    for (const cor of this.corridors) {
      const p = cor.pts;
      for (let i = 0; i + 3 < p.length; i += 2) {
        const ax = p[i],
          ay = p[i + 1],
          bx = p[i + 2],
          by = p[i + 3];
        const L = Math.hypot(bx - ax, by - ay) || 1,
          ux = (bx - ax) / L,
          uy = (by - ay) / L;
        const x0 = Math.max(0, Math.floor((Math.min(ax, bx) - R) / CELL)),
          x1 = Math.min(this.cols - 1, Math.floor((Math.max(ax, bx) + R) / CELL));
        const y0 = Math.max(0, Math.floor((Math.min(ay, by) - R) / CELL)),
          y1 = Math.min(this.rows - 1, Math.floor((Math.max(ay, by) + R) / CELL));
        for (let y = y0; y <= y1; y++)
          for (let x = x0; x <= x1; x++) {
            const c = y * this.cols + x;
            if (!this.walkable[c]) continue;
            if (distToSeg((x + 0.5) * CELL, (y + 0.5) * CELL, ax, ay, bx, by) <= R) {
              corDX[c] = ux;
              corDY[c] = uy;
            }
          }
      }
    }
    this.fieldsDirty = true;
  }
  addHold(x, y, owner = 0) {
    if (this.holds.filter(h => h.owner === owner).length >= STEER.holds) return null;
    const c = cellAt(this.grid, x, y);
    if (c < 0 || !this.walkable[c]) return null;
    const h = { id: this.nextId++, x, y, cell: c, owner, field: new Uint16Array(this.cols * this.rows), count: 0 };
    this.holds.push(h);
    this.fieldsDirty = true;
    return h;
  }
  releaseHold(id) {
    const idx = this.holds.findIndex(h => h.id === id);
    if (idx < 0) return;
    for (let i = 0; i < this.n; i++) {
      if (this.hold[i] === idx) this.hold[i] = -1;
      else if (this.hold[i] > idx) this.hold[i]--;
    }
    this.holds.splice(idx, 1);
    this.event('holdReleased', {}, null, null, 'info');
  }

  // Commands from the player during the run. Queued so they apply at a tick boundary.
  command(cmd) {
    this.commands.push({ ...cmd, tick: this.tick });
  }

  applyCommand(cmd) {
    switch (cmd.type) {
      case 'gate': {
        const u = this.unitById(cmd.id);
        if (u && u.alive && u.type === 'gate') {
          u.open = !u.open;
          this.rebuildPassability();
          this.fx.push({ k: 'gate', x: u.x, y: u.y, open: u.open });
        }
        break;
      }
      case 'detonate': {
        const u = this.unitById(cmd.id);
        if (u && u.alive && u.type === 'charge' && u.armed) this.detonate(u);
        break;
      }
      case 'corridor':
        this.addCorridor(cmd.pts, cmd.owner || 0);
        break;
      case 'removeCorridor':
        this.removeCorridor(cmd.id);
        break;
      case 'hold':
        this.addHold(cmd.x, cmd.y, cmd.owner || 0);
        break;
      case 'release':
        this.releaseHold(cmd.id);
        break;
      case 'ability':
        this.callIn(cmd);
        break;
    }
  }

  canCall(owner, id) {
    const a = this.abilities[owner]?.[id];
    return !!a && a.charges > 0 && a.cd <= 0 && this.state === 'running';
  }

  callIn({ id, owner = 0, x, y, x2, y2 }) {
    if (!this.canCall(owner, id)) return false;
    const def = ABILITIES[id];
    const a = this.abilities[owner][id];
    a.charges--;
    a.cd = def.cooldown;
    this.stats.abilitiesUsed++;
    const e = {
      kind: id,
      owner,
      x,
      y,
      x2: x2 ?? x,
      y2: y2 ?? y,
      t: def.delay,
      age: 0,
      life: def.duration || def.life || 0,
      cd: 0,
      done: false,
      ang: 0,
      dropped: 0,
    };
    if (id === 'lowpass') {
      const L = Math.hypot(e.x2 - x, e.y2 - y);
      if (L < 10) {
        e.x2 = x + def.length;
        e.y2 = y;
      } else {
        e.x2 = x + ((e.x2 - x) / L) * def.length;
        e.y2 = y + ((e.y2 - y) / L) * def.length;
      }
    }
    this.effects.push(e);
    this.event('callIn.' + id, { street: streetNameAt(this.map, this.grid, x, y) }, x, y, 'info');
    this.fx.push({ k: 'radio', x, y, id });
    return true;
  }

  step() {
    if (this.state !== 'running') return;
    const dt = TICK;
    this.tick++;
    this.time += dt;
    for (const cmd of this.commands) this.applyCommand(cmd);
    this.commands.length = 0;
    const { n, x, y, px, py } = this;
    px.set(x);
    py.set(y);
    for (const t of this.troops) {
      t.px = t.x;
      t.py = t.y;
    }

    const kind = this.kind;
    this.hash.build(n, x, y, i => kind[i] === K.CIV || kind[i] === K.CASE || kind[i] === K.TURNING);
    let zc = 0;
    for (let i = 0; i < n; i++) if (kind[i] === K.CASE) this.zlist[zc++] = i;
    this.zcount = zc;

    this.lures = this.units.filter(u => u.alive && u.type === 'decoy' && !u.spent);
    const phase = this.tick % 10;
    if (this.fieldsDirty) {
      this.solveCaseField();
      this.solveDangerField();
      this.solveCivField();
      this.solveHoldFields();
      this.fieldsDirty = false;
    } else if (phase === 0) this.solveCaseField();
    else if (phase === 4) this.solveDangerField();
    else if (this.tick % 20 === 7) this.solveCivField();
    else if (this.tick % 40 === 13) this.solveHoldFields();

    this.slow.fill(1);
    this.spawnArrivals();
    this.updateEffects(dt);
    this.updateCivilians(dt);
    this.updateCases(dt);
    this.updateUnits(dt);
    this.updateTroops(dt);
    this.updateShells(dt);
    this.processNoise();
    for (const own of this.abilities) for (const k in own) if (own[k].cd > 0) own[k].cd -= dt;

    if (this.tick % 20 === 0) this.recordSample();
    if (this.tick % 40 === 0) this.recordSnapshot();
    this.checkEnd();
    if (this.fx.length > 4000) this.fx.splice(0, this.fx.length - 2000);
  }

  spawnArrivals() {
    for (const a of this.arrivals) {
      if (a.done || this.time < a.t) continue;
      a.done = true;
      const mix = this.mission.mix || {};
      for (let j = 0; j < a.count; j++) {
        const i = this.pendingStart++;
        if (i >= this.cap) break;
        let x = a.x,
          y = a.y;
        for (let tries = 0; tries < 12; tries++) {
          const cx = a.x + this.rng.range(-10, 10),
            cy = a.y + this.rng.range(-10, 10);
          if (this.pass[cellAt(this.grid, cx, cy)]) {
            x = cx;
            y = cy;
            break;
          }
        }
        this.x[i] = this.px[i] = x;
        this.y[i] = this.py[i] = y;
        const roll = this.rng.next();
        this.makeCase(i, roll < (mix.lump || 0) ? 2 : roll < (mix.lump || 0) + (mix.bolter || 0) ? 1 : 0);
      }
      this.event('arrivals', { count: a.count, road: a.road }, a.x, a.y, 'bad');
      this.fieldsDirty = true;
    }
  }

  solveCaseField() {
    const { zEnter, pass, walkable, blocker, n } = this;
    for (let c = 0; c < zEnter.length; c++) zEnter[c] = pass[c] ? STEP : walkable[c] && blocker[c] >= 0 ? WALL_BASH_COST : INF;
    const src = [],
      dist = [];
    // A sounding decoy starts at nought and everything else starts further off, so a case heads for the
    // decoy unless a person is a good deal nearer.
    const lead = this.lures.length ? Math.round((UNITS.decoy.lead / CELL) * STEP) : 0;
    for (const u of this.lures) {
      const c = cellAt(this.grid, u.x, u.y);
      src.push(this.walkable[c] ? c : this.nearestWalkable(c));
      dist.push(0);
    }
    for (let i = 0; i < n; i++) {
      if (this.kind[i] !== K.CIV) continue;
      const c = cellAt(this.grid, this.x[i], this.y[i]);
      if (c >= 0) {
        src.push(c);
        dist.push(lead);
      }
    }
    for (const t of this.troops) {
      src.push(cellAt(this.grid, t.x, t.y));
      dist.push(lead);
    }
    for (const u of this.units) {
      if (!u.alive) continue;
      if (takesPeople(u) && u.occ > 0) {
        src.push(u.door);
        dist.push(lead + (u.type === 'evac' ? PAD_PULL : SHELTER_PULL));
      } else if (u.type === 'wardens' || u.type === 'hotbox' || u.type === 'longwatch' || u.type === 'mortar') {
        const c = cellAt(this.grid, u.x, u.y);
        const c2 = this.walkable[c] ? c : this.nearestWalkable(c);
        if (c2 >= 0) {
          src.push(c2);
          dist.push(lead + GUN_PULL);
        }
      }
    }
    this.solver.solve(this.zField, zEnter, src, dist);
  }

  solveDangerField() {
    const { dEnter, pass } = this;
    for (let c = 0; c < dEnter.length; c++) dEnter[c] = pass[c] ? STEP : INF;
    const src = [];
    for (let k = 0; k < this.zcount; k++) {
      const i = this.zlist[k];
      src.push(cellAt(this.grid, this.x[i], this.y[i]));
    }
    this.solver.solve(this.dField, dEnter, src, null, 900);
  }

  solveCivField() {
    const { cEnter, pass, dField, corDX, corDY } = this;
    const mineCells = new Set();
    for (const u of this.units)
      if (u.alive && u.type === 'mines') for (const m of u.mines) if (m.armed) mineCells.add(cellAt(this.grid, m.x, m.y));
    for (let c = 0; c < cEnter.length; c++) {
      if (!pass[c]) {
        cEnter[c] = INF;
        continue;
      }
      let cost = STEP;
      const d = dField[c];
      if (d < 80) cost += (80 - d) * 2;
      if (corDX[c] || corDY[c]) cost = 4;
      if (mineCells.has(c)) cost += 60;
      cEnter[c] = cost;
    }
    const src = [];
    for (const u of this.units) if (u.alive && takesPeople(u) && u.occ < u.cap) src.push(u.door);
    this.hasShelter = src.length > 0;
    this.solver.solve(this.cField, cEnter, src, null);
  }

  solveHoldFields() {
    const { dEnter, pass } = this;
    for (let c = 0; c < dEnter.length; c++) dEnter[c] = pass[c] ? STEP : INF;
    for (const h of this.holds) this.solver.solve(h.field, dEnter, [h.cell], null);
  }

  nearestWalkable(c) {
    const { cols, rows } = this;
    const x = c % cols,
      y = (c - x) / cols;
    for (let r = 1; r < 4; r++)
      for (let dy = -r; dy <= r; dy++)
        for (let dx = -r; dx <= r; dx++) {
          const nx = x + dx,
            ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
          const nc = ny * cols + nx;
          if (this.pass[nc]) return nc;
        }
    return -1;
  }

  moveAgent(i, dx, dy, speed, dt, accel = 0.3) {
    const len = Math.hypot(dx, dy);
    if (len > 1e-6) {
      dx /= len;
      dy /= len;
    }
    const s = speed * this.slow[i];
    this.vx[i] += (dx * s - this.vx[i]) * accel;
    this.vy[i] += (dy * s - this.vy[i]) * accel;
    let nx = this.x[i] + this.vx[i] * dt,
      ny = this.y[i] + this.vy[i] * dt;
    const g = this.grid;
    if (this.pass[cellAt(g, nx, ny)]) {
      this.x[i] = nx;
      this.y[i] = ny;
      return true;
    }
    if (this.pass[cellAt(g, nx, this.y[i])]) {
      this.x[i] = nx;
      this.vy[i] *= 0.4;
      return false;
    }
    if (this.pass[cellAt(g, this.x[i], ny)]) {
      this.y[i] = ny;
      this.vx[i] *= 0.4;
      return false;
    }
    this.vx[i] *= -0.3;
    this.vy[i] *= -0.3;
    if (!this.pass[cellAt(g, this.x[i], this.y[i])]) {
      // Pushed onto a blocked cell (a gate closed on them): step back to the nearest open one.
      const c = this.nearestWalkable(cellAt(g, this.x[i], this.y[i]));
      if (c >= 0) {
        const [cx, cy] = cellCenter(g, c);
        this.x[i] = cx;
        this.y[i] = cy;
      }
    }
    return false;
  }

  fieldDir(field, c, sign, i) {
    const nc = stepCell(field, this.cols, this.rows, c, sign, this.pass);
    if (nc < 0) return null;
    const [cx, cy] = cellCenter(this.grid, nc);
    return [cx - this.x[i], cy - this.y[i]];
  }

  updateCivilians(dt) {
    const { n, kind, x, y, cstate, grid, hash, dField, rng } = this;
    const P = PEOPLE.civ;
    const crowd = this.rules.crowd ? 0.85 : 1;
    const sightD = (P.sight * STEP) / CELL;
    const panicD = (P.panicRadius * STEP) / CELL;
    const time = this.time;
    for (let i = 0; i < n; i++) {
      if (kind[i] === K.TURNING) {
        this.timer[i] -= dt;
        this.vx[i] *= 0.8;
        this.vy[i] *= 0.8;
        if (this.timer[i] <= 0) {
          const mix = this.mission.mix || {};
          this.makeCase(i, rng.chance((mix.bolter || 0) * 0.5) ? 1 : 0);
          this.fx.push({ k: 'turned', x: x[i], y: y[i] });
        }
        continue;
      }
      if (kind[i] !== K.CIV) continue;
      const c = cellAt(grid, x[i], y[i]);
      const dz = dField[c];
      if (cstate[i] === CALM) {
        if (time >= this.alertAt[i] || dz < sightD) {
          cstate[i] = ALERT;
        } else {
          if (((i + this.tick) & 15) === 0) {
            const a = rng.range(0, Math.PI * 2);
            this.timer[i] = a;
          }
          const a = this.timer[i];
          if (!this.moveAgent(i, Math.cos(a), Math.sin(a), P.wander, dt, 0.1)) this.timer[i] = rng.range(0, Math.PI * 2);
          if ((i + this.tick) % 10 === 0) {
            let alerted = false;
            hash.each(x[i], y[i], 9, j => {
              if (kind[j] === K.CIV && cstate[j] === ALERT && Math.abs(x[j] - x[i]) < 9 && Math.abs(y[j] - y[i]) < 9) {
                alerted = true;
                return true;
              }
              return false;
            });
            if (alerted && rng.chance(0.45)) cstate[i] = ALERT;
          }
          this.separate(i, dt);
          continue;
        }
      }
      if (this.doorOf[c] >= 0) {
        const s = this.unitById(this.doorOf[c]);
        if (s && s.alive && s.occ < s.cap) {
          kind[i] = K.SHELTERED;
          s.occ++;
          this.stats.sheltered++;
          this.timer[i] = s.id;
          if (s.occ === s.cap) {
            // A pad fills and empties all night; only a full shelter is news.
            if (s.type === 'shelter') this.event('shelterFull', { name: s.name }, s.x, s.y, 'info');
            this.fieldsDirty = true;
          }
          continue;
        }
      }
      let dir = null;
      let speed = P.walk * crowd;
      const panic = dz < panicD;
      if (this.hold[i] < 0 && this.holds.length && (i + this.tick) % 10 === 0) {
        for (let h = 0; h < this.holds.length; h++) {
          const H = this.holds[h];
          if (
            Math.abs(H.x - x[i]) < STEER.holdRadius &&
            Math.abs(H.y - y[i]) < STEER.holdRadius &&
            Math.hypot(H.x - x[i], H.y - y[i]) < STEER.holdRadius
          ) {
            this.hold[i] = h;
            break;
          }
        }
      }
      if (this.hold[i] >= 0 && this.holds[this.hold[i]]) {
        const H = this.holds[this.hold[i]];
        const d = Math.hypot(H.x - x[i], H.y - y[i]);
        if (d < STEER.holdKeep && !panic) {
          this.vx[i] *= 0.85;
          this.vy[i] *= 0.85;
          this.separate(i, dt);
          continue;
        }
        dir = this.fieldDir(H.field, c, -1, i);
      } else if (this.hasShelter && this.cField[c] !== INF) {
        dir = this.fieldDir(this.cField, c, -1, i);
      } else if (dz < sightD * 2) {
        // With nowhere to go, people only run from cases they can actually see; otherwise they mill about.
        dir = this.fieldDir(dField, c, 1, i);
      } else speed = P.wander * 1.6 * crowd;
      if (this.corDX[c] || this.corDY[c]) {
        const cx = this.corDX[c] * 1.2,
          cy = this.corDY[c] * 1.2;
        dir = dir ? [dir[0] / (Math.hypot(dir[0], dir[1]) || 1) + cx, dir[1] / (Math.hypot(dir[0], dir[1]) || 1) + cy] : [cx, cy];
      }
      if (panic && this.stamina[i] > 0) this.stamina[i] -= dt;
      else if (!panic && this.stamina[i] < P.stamina) this.stamina[i] += dt * P.recover;
      if (panic) {
        speed = (this.stamina[i] > 0 ? P.run : P.spent) * crowd;
        let rx = 0,
          ry = 0;
        hash.each(x[i], y[i], P.panicRadius, j => {
          if (kind[j] !== K.CASE) return false;
          const ex = x[i] - x[j],
            ey = y[i] - y[j],
            d2 = ex * ex + ey * ey;
          if (d2 > P.panicRadius * P.panicRadius || d2 < 1e-4) return false;
          rx += ex / d2;
          ry += ey / d2;
          return false;
        });
        const rl = Math.hypot(rx, ry);
        if (rl > 0) {
          const fl = dir ? Math.hypot(dir[0], dir[1]) || 1 : 1;
          const fx = dir ? dir[0] / fl : 0,
            fy = dir ? dir[1] / fl : 0;
          const repel = (fx * rx + fy * ry) / rl < -0.2 ? 2.2 : 0.9;
          dir = [fx + (rx / rl) * repel, fy + (ry / rl) * repel];
        }
      }
      if (!dir) {
        const a = this.timer[i];
        dir = [Math.cos(a), Math.sin(a)];
        if (((i + this.tick) & 31) === 0) this.timer[i] = rng.range(0, Math.PI * 2);
      }
      dir[0] += rng.range(-0.15, 0.15);
      dir[1] += rng.range(-0.15, 0.15);
      this.moveAgent(i, dir[0], dir[1], speed, dt, panic ? 0.4 : 0.25);
      this.separate(i, dt);
    }
  }

  separate(i, dt, push = 0.35) {
    const { x, y, kind, hash } = this;
    const R = PEOPLE.civ.separation;
    let sx = 0,
      sy = 0,
      cnt = 0;
    hash.each(x[i], y[i], R, j => {
      if (j === i || kind[j] === K.CASE) return false;
      const ex = x[i] - x[j],
        ey = y[i] - y[j];
      if (ex > R || ex < -R || ey > R || ey < -R) return false;
      const d2 = ex * ex + ey * ey;
      if (d2 >= R * R) return false;
      if (d2 < 1e-6) {
        sx += (i & 1) - 0.5;
        sy += (j & 1) - 0.5;
      } else {
        const d = Math.sqrt(d2);
        sx += (ex / d) * (R - d);
        sy += (ey / d) * (R - d);
      }
      return ++cnt > 12;
    });
    if (cnt) {
      const nx = x[i] + sx * push,
        ny = y[i] + sy * push;
      if (this.pass[cellAt(this.grid, nx, ny)]) {
        x[i] = nx;
        y[i] = ny;
      }
    }
  }

  updateCases(dt) {
    const { kind, x, y, sub, hash, grid, rng } = this;
    const rules = this.rules;
    for (let k = 0; k < this.zcount; k++) {
      const i = this.zlist[k];
      if (kind[i] !== K.CASE) continue;
      const Z = PEOPLE[ZNAMES[sub[i]]];
      this.timer[i] -= dt;
      const c = cellAt(grid, x[i], y[i]);
      // Within earshot of a decoy a case only notices someone it could all but touch.
      let sight = Z.sight;
      for (const L of this.lures)
        if ((L.x - x[i]) ** 2 + (L.y - y[i]) ** 2 < UNITS.decoy.pull ** 2) {
          sight = Z.reach * 3;
          break;
        }
      let prey = -1,
        pd = sight * sight;
      hash.each(x[i], y[i], sight, j => {
        if (kind[j] !== K.CIV) return false;
        const ex = x[j] - x[i],
          ey = y[j] - y[i],
          d2 = ex * ex + ey * ey;
        if (d2 < pd) {
          pd = d2;
          prey = j;
        }
        return false;
      });
      let troop = null;
      for (const t of this.troops) {
        const d2 = (t.x - x[i]) ** 2 + (t.y - y[i]) ** 2;
        if (d2 < pd) {
          pd = d2;
          troop = t;
          prey = -1;
        }
      }
      const reach = Z.reach;
      if (pd < reach * reach && this.timer[i] <= 0) {
        this.timer[i] = Z.bite;
        if (prey >= 0) {
          kind[prey] = K.TURNING;
          this.timer[prey] = PEOPLE.turnTime;
          this.hold[prey] = -1;
          if (!this.stats.infected)
            this.event('firstInfection', { street: streetNameAt(this.map, this.grid, x[prey], y[prey]) }, x[prey], y[prey], 'bad');
          this.stats.infected++;
          this.infectionPoints.push(x[prey], y[prey], this.time);
          this.fx.push({ k: 'infect', x: x[prey], y: y[prey] });
        } else if (troop) {
          troop.hp -= 32;
          this.fx.push({ k: 'hit', x: troop.x, y: troop.y });
        }
        this.vx[i] *= 0.2;
        this.vy[i] *= 0.2;
        continue;
      }
      let dx, dy;
      if (prey >= 0 || troop) {
        const tx = troop ? troop.x : x[prey],
          ty = troop ? troop.y : y[prey];
        dx = tx - x[i];
        dy = ty - y[i];
        if (!this.clearLine(x[i], y[i], tx, ty)) {
          dx = dy = undefined;
        }
      }
      if (dx === undefined) {
        const nc = stepCell(this.zField, this.cols, this.rows, c, -1, this.walkable);
        if (nc >= 0) {
          const bl = this.blocker[nc];
          if (bl >= 0) {
            this.bash(bl, Z.bash * dt, i);
            this.vx[i] *= 0.5;
            this.vy[i] *= 0.5;
            continue;
          }
          const [cx, cy] = cellCenter(grid, nc);
          dx = cx - x[i];
          dy = cy - y[i];
        } else {
          const near = this.unitNear[c];
          if (near >= 0) {
            this.bash(near, Z.bash * dt, i);
            continue;
          }
          const a = (i * 2.399 + this.time * 0.3) % (Math.PI * 2);
          dx = Math.cos(a);
          dy = Math.sin(a);
        }
      }
      if (prey < 0 && !troop) {
        const near = this.unitNear[c];
        if (near >= 0) {
          const u = this.unitById(near);
          if (u && u.alive && u.type !== 'shelter' && !u.spent) {
            this.bash(near, Z.bash * dt, i);
            if (Math.hypot(u.x - x[i], u.y - y[i]) < 7) continue;
          }
        }
        const door = this.doorOf[c];
        if (door >= 0) {
          const s = this.unitById(door);
          if (s && s.alive && s.occ > 0) {
            this.bash(door, Z.bash * (UNITS[s.type].doorBash ?? 1) * dt, i);
            continue;
          }
        }
      }
      dx += rng.range(-0.25, 0.25);
      dy += rng.range(-0.25, 0.25);
      this.moveAgent(i, dx, dy, Z.speed * rules.zSpeed, dt, 0.2);
      if (rules.rotten) {
        const b = grid.bridgeId[cellAt(grid, x[i], y[i])];
        if (b >= 0 && this.bridges[b]?.alive) {
          this.bridges[b].integrity -= dt * (sub[i] === 2 ? 2.4 : 0.55);
          if (this.bridges[b].integrity <= 0) this.collapseBridge(b, 'rotten');
        }
      }
    }
    // Cases only push each other weakly, so a horde packs into a street instead of spreading out.
    for (let k = 0; k < this.zcount; k++) {
      const i = this.zlist[k];
      if (kind[i] !== K.CASE) continue;
      let sx = 0,
        sy = 0;
      hash.each(x[i], y[i], 2, j => {
        if (j === i || kind[j] !== K.CASE) return false;
        const ex = x[i] - x[j],
          ey = y[i] - y[j],
          d2 = ex * ex + ey * ey;
        if (d2 < 4 && d2 > 1e-6) {
          const d = Math.sqrt(d2);
          sx += (ex / d) * (2 - d);
          sy += (ey / d) * (2 - d);
        }
        return false;
      });
      if (sx || sy) {
        const nx = x[i] + sx * 0.25,
          ny = y[i] + sy * 0.25;
        if (this.pass[cellAt(grid, nx, ny)]) {
          x[i] = nx;
          y[i] = ny;
        }
      }
    }
  }

  clearLine(ax, ay, bx, by) {
    const steps = Math.ceil(Math.hypot(bx - ax, by - ay) / CELL);
    for (let s = 1; s < steps; s++) {
      const t = s / steps;
      if (!this.pass[cellAt(this.grid, ax + (bx - ax) * t, ay + (by - ay) * t)]) return false;
    }
    return true;
  }

  bash(unitId, amount, by) {
    const u = this.unitById(unitId);
    if (!u || !u.alive) return;
    const hit = (u.block >= 0 && u.type !== 'shelter' ? amount * ROOF_BASH : amount) * (UNITS[u.type].bashMul ?? 1);
    u.hp -= hit;
    u.taken = (u.taken || 0) + hit;
    u.flash = 0.15;
    if (
      !u.bashLogged &&
      u.hp < u.maxHp * (u.type === 'shelter' ? 0.92 : 0.6) &&
      (u.type === 'gate' || u.type === 'barricade' || u.type === 'shelter' || (u.type === 'evac' && u.occ > 0))
    ) {
      u.bashLogged = true;
      this.event('underAttack.' + u.type, { street: u.street, name: u.name }, u.x, u.y, 'warn');
    }
    if (u.hp <= 0) this.destroyUnit(u, by);
  }

  destroyUnit(u) {
    u.alive = false;
    this.stats.unitsLost++;
    if (u.type === 'gate' || u.type === 'barricade') {
      if (u.type === 'gate') this.stats.gatesBreached++;
      this.event(u.type === 'gate' ? 'gateBreached' : 'barricadeDown', { street: u.street }, u.x, u.y, 'bad');
      this.fx.push({ k: 'breach', x: u.x, y: u.y });
    } else if (takesPeople(u)) {
      this.stats.sheltersBreached = (this.stats.sheltersBreached || 0) + 1;
      this.event(u.type === 'evac' ? 'padOverrun' : 'shelterBreached', { name: u.name, count: u.occ }, u.x, u.y, 'bad');
      this.fx.push({ k: 'breach', x: u.x, y: u.y });
      // A breached shelter spills out: most inside are caught in the doorway, the rest run.
      for (let i = 0; i < this.n; i++) {
        if (this.kind[i] !== K.SHELTERED || this.timer[i] !== u.id) continue;
        this.x[i] = u.doorX + this.rng.range(-3, 3);
        this.y[i] = u.doorY + this.rng.range(-3, 3);
        this.px[i] = this.x[i];
        this.py[i] = this.y[i];
        if (this.rng.chance(0.45)) {
          this.kind[i] = K.TURNING;
          this.timer[i] = PEOPLE.turnTime * this.rng.range(0.5, 1.2);
          this.stats.infected++;
          this.infectionPoints.push(this.x[i], this.y[i], this.time);
        } else {
          this.kind[i] = K.CIV;
          this.cstate[i] = ALERT;
          this.timer[i] = this.rng.range(0, 6.28);
        }
        this.stats.sheltered--;
      }
      u.occ = 0;
    } else {
      this.event('unitLost', { unit: u.type, street: u.street }, u.x, u.y, 'bad');
      this.fx.push({ k: 'breach', x: u.x, y: u.y });
    }
    this.rebuildPassability();
  }

  findTarget(u, range, needLos = true) {
    const { x, y, zlist } = this;
    const r2 = range * range;
    const best = [];
    for (let k = 0; k < this.zcount; k++) {
      const i = zlist[k];
      if (this.kind[i] !== K.CASE) continue;
      const d2 = (x[i] - u.x) ** 2 + (y[i] - u.y) ** 2;
      if (d2 > r2) continue;
      if (best.length < 5) {
        best.push([d2, i]);
        best.sort((a, b) => a[0] - b[0]);
      } else if (d2 < best[4][0]) {
        best[4] = [d2, i];
        best.sort((a, b) => a[0] - b[0]);
      }
    }
    for (const [, i] of best) if (!needLos || this.los(u.x, u.y, x[i], y[i], u.block)) return i;
    return -1;
  }

  // Buildings block sight; the unit's own building doesn't (it's on the roof).
  los(ax, ay, bx, by, ownBlock = -1) {
    const g = this.grid;
    const L = Math.hypot(bx - ax, by - ay),
      steps = Math.ceil(L / (CELL * 0.8));
    for (let s = 1; s < steps; s++) {
      const t = s / steps;
      const c = cellAt(g, ax + (bx - ax) * t, ay + (by - ay) * t);
      if (c < 0) return false;
      if (this.terrain[c] === T.LAND && g.blockId[c] !== ownBlock) return false;
    }
    return true;
  }

  damageCase(i, dmg, src) {
    if (this.kind[i] !== K.CASE) return;
    this.hp[i] -= dmg;
    if (this.hp[i] <= 0) {
      this.kind[i] = K.DEAD;
      this.stats.killedZ++;
      this.stats.killsBy[src] = (this.stats.killsBy[src] || 0) + 1;
      this.fx.push({ k: 'down', x: this.x[i], y: this.y[i], src });
      return true;
    }
    return false;
  }

  shoot(u, i, def, dmgMul = 1) {
    const hit = this.rng.chance(def.acc ?? 0.8);
    const tx = this.x[i] + (hit ? 0 : this.rng.range(-4, 4)),
      ty = this.y[i] + (hit ? 0 : this.rng.range(-4, 4));
    this.fx.push({ k: 'shot', x1: u.x, y1: u.y, x2: tx, y2: ty, unit: u.type });
    u.aimX = this.x[i];
    u.aimY = this.y[i];
    u.ang = Math.atan2(ty - u.y, tx - u.x);
    this.stats.shots++;
    if (hit && this.damageCase(i, def.dmg * dmgMul, u.type)) u.kills = (u.kills || 0) + 1;
    if (u.noiseCd <= 0 && def.noise) {
      this.noises.push([u.x, u.y, def.noise]);
      u.noiseCd = 1.5;
    }
  }

  // The helicopter takes whoever is waiting, up to a full load. They're out of the town for good.
  liftFrom(u, def) {
    const n = Math.min(u.occ, def.lift);
    if (n <= 0) return;
    const full = u.occ >= u.cap;
    let lifted = 0;
    for (let i = 0; i < this.n && lifted < n; i++) {
      if (this.kind[i] !== K.SHELTERED || this.timer[i] !== u.id) continue;
      this.timer[i] = 0;
      lifted++;
    }
    u.occ -= lifted;
    u.lifted += lifted;
    this.stats.evacuated += lifted;
    this.event('lift', { name: u.name, n: lifted, left: u.occ }, u.x, u.y, 'good');
    this.fx.push({ k: 'lift', x: u.x, y: u.y });
    this.noises.push([u.x, u.y, def.noise]);
    if (full) this.fieldsDirty = true;
  }

  updateUnits(dt) {
    for (const u of this.units) {
      if (!u.alive) continue;
      const def = UNITS[u.type];
      u.cd -= dt;
      u.noiseCd -= dt;
      if (u.flash > 0) u.flash -= dt;
      switch (u.type) {
        case 'evac': {
          if (this.time < u.nextLift) break;
          u.nextLift += def.every;
          this.liftFrom(u, def);
          break;
        }
        case 'decoy': {
          if (u.spent || this.time < u.until) break;
          u.spent = true;
          this.event('decoyQuiet', { street: u.street }, u.x, u.y, 'info');
          this.rebuildPassability();
          break;
        }
        case 'wardens':
        case 'longwatch': {
          if (u.cd > 0) break;
          const t = this.findTarget(u, u.range);
          if (t >= 0) {
            this.shoot(u, t, def);
            u.cd = def.reload * (this.mods.reloadMul?.[u.type] || 1);
          } else u.cd = 0.25;
          break;
        }
        case 'hotbox': {
          u.heat = Math.max(0, u.heat - def.cool * (this.mods.coolMul || 1) * dt);
          if (u.hot && u.heat < 30) u.hot = false;
          if (u.hot || u.cd > 0) break;
          const t = this.findTarget(u, u.range);
          if (t >= 0) {
            this.shoot(u, t, def);
            u.cd = def.reload;
            u.heat += def.heatPerShot;
            if (u.heat >= 100) {
              u.hot = true;
              this.fx.push({ k: 'overheat', x: u.x, y: u.y });
            }
          } else u.cd = 0.2;
          break;
        }
        case 'mortar': {
          if (u.cd > 0) break;
          const t = this.mortarTarget(u, def);
          if (t) {
            this.shells.push({
              x0: u.x,
              y0: u.y,
              x: t[0],
              y: t[1],
              t: def.flight,
              total: def.flight,
              blast: def.blast,
              dmg: def.dmg,
              src: 'mortar',
            });
            this.fx.push({ k: 'thump', x: u.x, y: u.y });
            u.ang = Math.atan2(t[1] - u.y, t[0] - u.x);
            u.cd = def.reload;
            if (u.noiseCd <= 0) {
              this.noises.push([u.x, u.y, def.noise]);
              u.noiseCd = 2;
            }
          } else u.cd = 0.5;
          break;
        }
        case 'mines': {
          let live = 0;
          for (const m of u.mines) {
            if (!m.armed) continue;
            live++;
            let trig = false;
            this.hash.each(m.x, m.y, def.trigger, j => {
              if (this.kind[j] === K.CASE && (this.x[j] - m.x) ** 2 + (this.y[j] - m.y) ** 2 < def.trigger * def.trigger) {
                trig = true;
                return true;
              }
              return false;
            });
            if (trig) {
              m.armed = false;
              this.explode(m.x, m.y, def.blast, def.dmg, 'mines', u.owner);
            }
          }
          if (!live) u.alive = false;
          break;
        }
      }
    }
  }

  mortarTarget(u, def) {
    const spot = def.spot * this.rules.spotMul * (this.mods.spotMul || 1);
    const spotters = [];
    for (const v of this.units) if (v.alive && v !== u && v.type !== 'mines' && v.type !== 'charge') spotters.push([v.x, v.y]);
    spotters.push([u.x, u.y]);
    for (const t of this.troops) spotters.push([t.x, t.y]);
    for (const e of this.effects)
      if ((e.kind === 'rotor' || e.kind === 'tincan') && e.t <= 0 && !e.done) spotters.push([e.vx ?? e.x, e.vy ?? e.y]);
    let best = null,
      bestScore = 2;
    const r2max = u.range * u.range,
      r2min = def.minRange * def.minRange;
    const s2 = spot * spot;
    const stride = Math.max(1, Math.floor(this.zcount / 60));
    for (let k = this.tick % stride; k < this.zcount; k += stride) {
      const i = this.zlist[k];
      if (this.kind[i] !== K.CASE) continue;
      const zx = this.x[i],
        zy = this.y[i];
      const d2 = (zx - u.x) ** 2 + (zy - u.y) ** 2;
      if (d2 > r2max || d2 < r2min) continue;
      if (!spotters.some(([sx, sy]) => (sx - zx) ** 2 + (sy - zy) ** 2 < s2)) continue;
      let zs = 0,
        cs = 0;
      this.hash.each(zx, zy, def.blast, j => {
        const d = (this.x[j] - zx) ** 2 + (this.y[j] - zy) ** 2;
        if (d > def.blast * def.blast) return false;
        if (this.kind[j] === K.CASE) zs++;
        else if (this.kind[j] === K.CIV || this.kind[j] === K.TURNING) cs++;
        return false;
      });
      // Danger close: the crew holds fire if three or more civilians are inside the blast.
      if (cs >= 3) continue;
      if (zs - cs * 3 > bestScore) {
        bestScore = zs - cs * 3;
        best = [zx, zy];
      }
    }
    return best;
  }

  updateShells(dt) {
    for (const s of this.shells) {
      s.t -= dt;
      if (s.t <= 0 && !s.done) {
        s.done = true;
        this.explode(s.x, s.y, s.blast, s.dmg, s.src, 0);
      }
    }
    this.shells = this.shells.filter(s => !s.done);
  }

  detonate(u) {
    u.armed = false;
    u.alive = false;
    const def = UNITS.charge;
    this.explode(u.x, u.y, def.blast, def.dmg, 'charge', u.owner);
    if (u.bridge >= 0 && this.bridges[u.bridge]?.alive) this.collapseBridge(u.bridge, 'charge');
  }

  explode(x, y, r, dmg, src, owner = 0) {
    this.fx.push({ k: 'boom', x, y, r, src });
    this.noises.push([x, y, 240]);
    this.hash.each(x, y, r, j => {
      const d = Math.hypot(this.x[j] - x, this.y[j] - y);
      if (d > r) return false;
      if (this.kind[j] === K.CASE) this.damageCase(j, dmg * (1 - (0.5 * d) / r), src);
      else if ((this.kind[j] === K.CIV || this.kind[j] === K.TURNING) && d < r * 0.8) {
        if (this.kind[j] === K.CIV) {
          this.stats.ownFire++;
          this.fx.push({ k: 'casualty', x: this.x[j], y: this.y[j] });
        }
        this.kind[j] = K.DEAD;
      }
      return false;
    });
    for (const t of this.troops) {
      const d = Math.hypot(t.x - x, t.y - y);
      if (d < r * 0.7) t.hp -= dmg * 0.5;
    }
    for (const u of this.units) {
      if (!u.alive || u.type === 'mines' || u.type === 'charge') continue;
      if (Math.hypot(u.x - x, u.y - y) < r * 0.6 && src !== 'mortar') this.bash(u.id, dmg * 0.4);
    }
  }

  collapseBridge(b, cause) {
    const br = this.bridges[b];
    if (!br || !br.alive) return;
    br.alive = false;
    this.stats.bridgesLost++;
    const cells = new Set(br.cells);
    for (const c of br.cells) {
      this.terrain[c] = T.WATER;
      this.walkable[c] = 0;
    }
    for (let i = 0; i < this.n; i++) {
      const k = this.kind[i];
      if (k !== K.CIV && k !== K.CASE && k !== K.TURNING) continue;
      if (!cells.has(cellAt(this.grid, this.x[i], this.y[i]))) continue;
      if (k === K.CIV) this.stats.drowned++;
      if (k === K.CASE) this.stats.killedZ++;
      this.kind[i] = K.DEAD;
      this.fx.push({ k: 'splash', x: this.x[i], y: this.y[i] });
    }
    for (const u of this.units)
      if (u.alive && cells.has(cellAt(this.grid, u.x, u.y))) {
        u.alive = false;
      }
    this.event('bridgeLost', { name: br.name, cause }, br.x, br.y, 'bad');
    this.fx.push({ k: 'bridge', id: b, x: br.x, y: br.y });
    this.rebuildPassability();
  }

  processNoise() {
    if (!this.noises.length) return;
    for (const [nx, ny, r] of this.noises) {
      const rr = this.rules.deaf ? r * 0.35 : r;
      this.hash.each(nx, ny, rr, j => {
        if (this.kind[j] !== K.CIV || this.cstate[j] !== CALM) return false;
        if ((this.x[j] - nx) ** 2 + (this.y[j] - ny) ** 2 < rr * rr)
          this.alertAt[j] = Math.min(this.alertAt[j], this.time + this.rng.range(0.2, 2));
        return false;
      });
    }
    this.noises.length = 0;
  }

  updateEffects(dt) {
    for (const e of this.effects) {
      if (e.done) continue;
      e.age += dt;
      if (e.t > 0) {
        e.t -= dt;
        if (e.t <= 0) this.arrive(e);
        continue;
      }
      const def = ABILITIES[e.kind];
      switch (e.kind) {
        case 'lowpass': {
          const interval = 0.13;
          while (e.dropped < def.bombs && e.age - def.delay >= e.dropped * interval) {
            const t = e.dropped / (def.bombs - 1);
            const bx = e.x + (e.x2 - e.x) * t + this.rng.range(-3, 3),
              by = e.y + (e.y2 - e.y) * t + this.rng.range(-3, 3);
            this.explode(bx, by, def.blast, def.dmg, 'lowpass', e.owner);
            e.dropped++;
          }
          if (e.dropped >= def.bombs) e.done = true;
          break;
        }
        case 'rotor': {
          e.life -= dt;
          e.ang += dt * 0.85;
          e.vx = e.x + Math.cos(e.ang) * def.orbit;
          e.vy = e.y + Math.sin(e.ang) * def.orbit;
          e.cd -= dt;
          if (e.cd <= 0) {
            const t = this.findTarget({ x: e.vx, y: e.vy, block: -1 }, def.range, false);
            if (t >= 0) {
              this.fx.push({ k: 'shot', x1: e.vx, y1: e.vy, x2: this.x[t], y2: this.y[t], unit: 'rotor' });
              this.damageCase(t, def.dmg, 'rotor');
              this.stats.shots++;
              e.cd = def.reload;
            } else e.cd = 0.2;
          }
          if (e.life <= 0) {
            e.done = true;
            this.event('rotorLeaving', {}, e.x, e.y, 'info');
          }
          break;
        }
        case 'blanket': {
          e.life -= dt;
          const r = def.radius;
          this.hash.each(e.x, e.y, r, j => {
            const d2 = (this.x[j] - e.x) ** 2 + (this.y[j] - e.y) ** 2;
            if (d2 > r * r) return false;
            this.slow[j] = def.slow;
            if (this.kind[j] === K.CASE) this.damageCase(j, def.dps * dt, 'blanket');
            return false;
          });
          if (e.life <= 0) e.done = true;
          break;
        }
        case 'tincan':
          this.updateVehicle(e, def, dt);
          break;
        default:
          e.done = true;
      }
    }
    this.effects = this.effects.filter(e => !e.done || e.age < 0);
  }

  arrive(e) {
    const def = ABILITIES[e.kind];
    switch (e.kind) {
      case 'lance':
        this.explode(e.x, e.y, def.blast, def.dmg, 'lance', e.owner);
        e.done = true;
        break;
      case 'drop': {
        for (let k = 0; k < def.count; k++) {
          let tx = e.x,
            ty = e.y;
          for (let a = 0; a < 30; a++) {
            const ang = this.rng.range(0, Math.PI * 2),
              r = this.rng.range(2, 14);
            const cx = e.x + Math.cos(ang) * r,
              cy = e.y + Math.sin(ang) * r;
            if (this.pass[cellAt(this.grid, cx, cy)]) {
              tx = cx;
              ty = cy;
              break;
            }
          }
          this.troops.push({ x: tx, y: ty, px: tx, py: ty, hp: def.hp, cd: this.rng.range(0, 1), life: def.life, owner: e.owner, ang: 0 });
        }
        this.fx.push({ k: 'chutes', x: e.x, y: e.y });
        e.done = true;
        break;
      }
      case 'tincan': {
        const target = cellAt(this.grid, e.x, e.y);
        const tc = this.pass[target] ? target : this.nearestWalkable(target);
        e.field = new Uint16Array(this.cols * this.rows);
        const enter = new Uint16Array(this.cols * this.rows);
        for (let c = 0; c < enter.length; c++) enter[c] = this.pass[c] ? STEP : INF;
        this.solver.solve(e.field, enter, [tc], null);
        let start = -1,
          best = -1;
        for (let c = 0; c < enter.length; c++) {
          const x = c % this.cols,
            y = (c - x) / this.cols;
          if (x > 1 && y > 1 && x < this.cols - 2 && y < this.rows - 2) continue;
          const v = e.field[c];
          if (v !== INF && (best < 0 || v < best)) {
            best = v;
            start = c;
          }
        }
        if (start < 0) start = tc;
        const [sx, sy] = cellCenter(this.grid, start);
        e.vx = sx;
        e.vy = sy;
        e.hp = def.hp;
        e.cd = 0;
        break;
      }
      case 'rotor':
        e.vx = e.x;
        e.vy = e.y;
        break;
      case 'blanket':
        this.fx.push({ k: 'gas', x: e.x, y: e.y, r: def.radius });
        break;
    }
  }

  updateVehicle(e, def, dt) {
    e.life -= dt;
    const c = cellAt(this.grid, e.vx, e.vy);
    const dTarget = e.field[c];
    if (dTarget > 30) {
      const nc = stepCell(e.field, this.cols, this.rows, c, -1, this.pass);
      if (nc >= 0) {
        const [cx, cy] = cellCenter(this.grid, nc);
        const dx = cx - e.vx,
          dy = cy - e.vy,
          L = Math.hypot(dx, dy) || 1;
        e.vx += (dx / L) * def.speed * dt;
        e.vy += (dy / L) * def.speed * dt;
        e.ang = Math.atan2(dy, dx);
      }
    }
    this.hash.each(e.vx, e.vy, 4, j => {
      if (this.kind[j] === K.CASE && Math.hypot(this.x[j] - e.vx, this.y[j] - e.vy) < 4)
        this.damageCase(j, this.sub[j] === 2 ? 40 * dt * 20 : 999, 'tincan');
      return false;
    });
    e.cd -= dt;
    if (e.cd <= 0) {
      const t = this.findTarget({ x: e.vx, y: e.vy, block: -1 }, def.range);
      if (t >= 0) {
        this.fx.push({ k: 'shot', x1: e.vx, y1: e.vy, x2: this.x[t], y2: this.y[t], unit: 'tincan' });
        this.damageCase(t, def.dmg, 'tincan');
        e.cd = def.reload;
        if (!e.noiseCd || e.noiseCd < this.time) {
          this.noises.push([e.vx, e.vy, 140]);
          e.noiseCd = this.time + 2;
        }
      } else e.cd = 0.3;
    }
    let bites = 0;
    this.hash.each(e.vx, e.vy, 5, j => {
      if (this.kind[j] === K.CASE && Math.hypot(this.x[j] - e.vx, this.y[j] - e.vy) < 5) bites++;
      return false;
    });
    e.hp -= bites * 9 * dt;
    if (e.hp <= 0 || e.life <= 0) {
      e.done = true;
      this.event(e.hp <= 0 ? 'tincanLost' : 'tincanLeaving', {}, e.vx, e.vy, e.hp <= 0 ? 'bad' : 'info');
    }
  }

  updateTroops(dt) {
    const def = ABILITIES.drop;
    for (const t of this.troops) {
      t.life -= dt;
      t.cd -= dt;
      const c = cellAt(this.grid, t.x, t.y);
      const target = this.findTarget({ x: t.x, y: t.y, block: -1 }, def.range);
      if (target >= 0) {
        if (t.cd <= 0) {
          this.fx.push({ k: 'shot', x1: t.x, y1: t.y, x2: this.x[target], y2: this.y[target], unit: 'drop' });
          if (this.rng.chance(0.8)) this.damageCase(target, def.dmg, 'drop');
          this.stats.shots++;
          t.cd = def.reload;
          t.ang = Math.atan2(this.y[target] - t.y, this.x[target] - t.x);
        }
      } else if (this.dField[c] !== INF) {
        const nc = stepCell(this.dField, this.cols, this.rows, c, -1, this.pass);
        if (nc >= 0) {
          const [cx, cy] = cellCenter(this.grid, nc);
          const dx = cx - t.x,
            dy = cy - t.y,
            L = Math.hypot(dx, dy) || 1;
          t.x += (dx / L) * 5.5 * dt;
          t.y += (dy / L) * 5.5 * dt;
          t.ang = Math.atan2(dy, dx);
        }
      }
    }
    const before = this.troops.length;
    this.troops = this.troops.filter(t => {
      if (t.hp <= 0) {
        this.fx.push({ k: 'down', x: t.x, y: t.y, src: 'trooper' });
        return false;
      }
      return t.life > 0;
    });
    if (before && !this.troops.length && !this._troopsGone) {
      this._troopsGone = true;
      this.event('dropDone', {}, null, null, 'info');
    }
  }

  counts() {
    let civ = 0,
      z = 0,
      turning = 0,
      dead = 0,
      sheltered = 0;
    const k = this.kind;
    for (let i = 0; i < this.n; i++) {
      switch (k[i]) {
        case K.CIV:
          civ++;
          break;
        case K.CASE:
          z++;
          break;
        case K.TURNING:
          turning++;
          break;
        case K.DEAD:
          dead++;
          break;
        case K.SHELTERED:
          sheltered++;
          break;
      }
    }
    return { civ, z, turning, dead, sheltered, alive: civ + sheltered, evacuated: this.stats.evacuated };
  }

  recordSample() {
    const c = this.counts();
    this.timeline.push({ t: Math.round(this.time * 10) / 10, ...c });
    this.lastCounts = c;
  }

  recordSnapshot() {
    const n = this.n;
    const xs = new Int16Array(n),
      ys = new Int16Array(n),
      ks = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      xs[i] = this.x[i] * 4;
      ys[i] = this.y[i] * 4;
      ks[i] = this.kind[i];
    }
    this.snapshots.push({ t: this.time, xs, ys, ks, bridges: this.bridges.map(b => b && b.alive), units: this.units.map(u => u.alive) });
  }

  checkEnd() {
    if (this.tick < 10) return;
    if (this.tick % 5) return;
    const c = this.counts();
    this.lastCounts = c;
    const fail = this.mission.failBelow ?? 0.3;
    if (c.z + c.turning >= this.nextCaseMark) {
      this.event('casesUp', { n: this.nextCaseMark }, null, null, 'warn');
      this.nextCaseMark *= 2;
    }
    if (c.z === 0 && c.turning === 0 && this.arrivals.every(a => a.done)) return this.finish('won', 'contained');
    if (c.alive < this.population * fail) return this.finish('lost', 'overrun');
    if (this.time >= (this.mission.timeLimit ?? 480)) return this.finish('lost', 'dawn');
  }

  finish(state, reason) {
    this.state = state;
    this.endReason = reason;
    this.recordSample();
    this.recordSnapshot();
    const c = this.lastCounts;
    const unspent = this.budget.reduce((a, b, i) => a + b - this.stats.spent[i], 0);
    const base = c.alive * SCORE.perSurvivor + c.sheltered * SCORE.perSheltered - this.stats.ownFire * SCORE.perOwnFire + Math.floor(unspent * SCORE.perUnspent);
    this.result = {
      state,
      reason,
      time: this.time,
      survivors: c.alive,
      sheltered: c.sheltered,
      evacuated: this.stats.evacuated,
      population: this.population,
      rate: c.alive / this.population,
      ownFire: this.stats.ownFire,
      unspent,
      score: state === 'won' ? Math.max(0, Math.round(base * this.scoreMul)) : 0,
      stats: { ...this.stats, killsBy: { ...this.stats.killsBy }, spent: this.stats.spent.slice() },
    };
    this.event(
      state === 'won' ? 'won' : 'lost.' + reason,
      { rate: (Math.floor((c.alive / this.population) * 1000) / 10).toFixed(1), time: this.time },
      null,
      null,
      state === 'won' ? 'good' : 'bad',
    );
  }

  // Where the plan held: the shelter that took the most knocking and stood, else the post with the most cases put down.
  heldPoint() {
    const standing = this.units.filter(u => u.alive);
    const door = standing.filter(u => u.type === 'shelter' && u.taken > 0).sort((a, b) => b.taken - a.taken)[0];
    if (door) return { kind: 'shelter', name: door.name, street: door.street, x: door.x, y: door.y, n: door.occ };
    const gun = standing.filter(u => u.kills > 0).sort((a, b) => b.kills - a.kills)[0];
    if (gun) return { kind: 'post', type: gun.type, street: gun.street, x: gun.x, y: gun.y, n: gun.kills };
    const [call, n] = Object.entries(this.stats.killsBy).sort((a, b) => b[1] - a[1])[0] || [];
    if (call && ABILITIES[call]) return { kind: 'callin', type: call, n };
    return null;
  }

  // Where the plan broke: the 20-second window with the most infections, and where they happened.
  breakPoint() {
    const pts = this.infectionPoints;
    if (!pts.length) return null;
    const W = 20;
    let best = 0,
      bestT = 0;
    for (let i = 2; i < pts.length; i += 3) {
      const t0 = pts[i];
      let cnt = 0;
      for (let j = i; j < pts.length && pts[j] < t0 + W; j += 3) cnt++;
      if (cnt > best) {
        best = cnt;
        bestT = t0;
      }
    }
    let sx = 0,
      sy = 0,
      n = 0;
    for (let j = 2; j < pts.length; j += 3)
      if (pts[j] >= bestT && pts[j] < bestT + W) {
        sx += pts[j - 2];
        sy += pts[j - 1];
        n++;
      }
    const x = sx / n,
      y = sy / n;
    return { t: bestT, count: best, x, y, street: streetNameAt(this.map, this.grid, x, y) };
  }
}
