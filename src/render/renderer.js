import { PAL, rgba, FONTS, TINT } from './palette.js';
import { t, clock } from '../i18n/i18n.js';
import { drawMap, drawDeck } from './mapdraw.js';
import { drawSymbol } from './symbols.js';
import { Camera } from './camera.js';
import { Effects } from './fx.js';
import { K } from '../sim/sim.js';
import { UNITS, ABILITIES, STEER, HOT_ZONE } from '../sim/defs.js';
import { T, CELL } from '../map/grid.js';

export const SHEET_MARGIN = 40;
const TAU = Math.PI * 2;

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.cam = new Camera();
    this.fx = new Effects();
    this.dprCap = 2;
    this.reduced = false;
    this.hitStopUntil = 0;
    this.time = 0;
    this.settleTimer = 0;
  }

  resize() {
    const r = this.canvas.getBoundingClientRect();
    this.cssW = Math.max(1, r.width);
    this.cssH = Math.max(1, r.height);
    this.dpr = Math.min(window.devicePixelRatio || 1, this.dprCap);
    this.canvas.width = Math.round(this.cssW * this.dpr);
    this.canvas.height = Math.round(this.cssH * this.dpr);
    this.cam.setViewport(this.cssW, this.cssH);
    this.detail = null;
  }

  setMap(map, grid) {
    this.map = map;
    this.grid = grid;
    this.destroyed = new Set();
    const M = SHEET_MARGIN;
    this.cam.setBounds(-M, -M, map.w + M, map.h + M);
    this.buildBase();
    this.heat = new Float32Array(grid.cols * grid.rows);
    this.heatCanvas = makeCanvas(grid.cols, grid.rows);
    this.heatImg = this.heatCanvas.getContext('2d').createImageData(grid.cols, grid.rows);
    const hs = Math.min(0.9, Math.sqrt(0.9e6 / (map.w * map.h)));
    this.hatchScale = hs;
    this.hatchLayer = makeCanvas(Math.ceil(map.w * hs), Math.ceil(map.h * hs));
    this.hatchTile = hatchTile(PAL.infection, Math.max(3, Math.round(3.2 * hs)));
    this.heatClock = 0;
    this.heatAny = false;
    this.fx.clear();
    this.detail = null;
  }

  buildBase() {
    const map = this.map,
      M = SHEET_MARGIN;
    const W = map.w + M * 2,
      H = map.h + M * 2;
    const s = Math.min(2, Math.sqrt(7e6 / (W * H)));
    this.baseScale = s;
    const c = this.base || makeCanvas(1, 1);
    c.width = Math.ceil(W * s);
    c.height = Math.ceil(H * s);
    const ctx = c.getContext('2d');
    ctx.setTransform(s, 0, 0, s, M * s, M * s);
    this.drawSheet(ctx);
    drawMap(ctx, map, this.grid, { destroyedBridges: this.destroyed });
    this.base = c;
    // Mip levels: downscaling a 7-megapixel plan every frame is what makes phones stutter.
    this.mips = [c];
    this.veils = null;
    let src = c;
    for (let k = 0; k < 2; k++) {
      const m = makeCanvas(Math.ceil(src.width / 2), Math.ceil(src.height / 2));
      const g = m.getContext('2d');
      g.imageSmoothingQuality = 'high';
      g.drawImage(src, 0, 0, m.width, m.height);
      this.mips.push(m);
      src = m;
    }
    this.detail = null;
  }

  veiled(base) {
    this.veils ||= new Map();
    let v = this.veils.get(base);
    if (!v) {
      v = makeCanvas(base.width, base.height);
      const g = v.getContext('2d');
      g.drawImage(base, 0, 0);
      g.fillStyle = rgba(PAL.paper, TINT.half);
      const M = SHEET_MARGIN,
        k = base.width / (this.map.w + 2 * M);
      g.fillRect(M * k, M * k, this.map.w * k, this.map.h * k);
      this.veils.set(base, v);
    }
    return v;
  }

  baseFor(devicePxPerUnit) {
    let pick = this.mips[0];
    for (let k = 0; k < this.mips.length; k++) if (this.baseScale / 2 ** k >= devicePxPerUnit * 0.9) pick = this.mips[k];
    return pick;
  }

  // The map sheet: paper margin, neat line, grid references, title, scale bar, north point.
  drawSheet(ctx) {
    const map = this.map,
      M = SHEET_MARGIN,
      W = map.w,
      H = map.h;
    ctx.fillStyle = PAL.paper;
    ctx.fillRect(-M, -M, W + 2 * M, H + 2 * M);
    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = 0.6;
    ctx.strokeRect(-M + 6, -M + 6, W + 2 * M - 12, H + 2 * M - 12);
    ctx.lineWidth = 2;
    ctx.strokeRect(-1, -1, W + 2, H + 2);
    ctx.font = `700 7px ${FONTS.ui}`;
    ctx.fillStyle = PAL.graphite;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const step = 100;
    ctx.beginPath();
    for (let x = 0, k = 0; x <= W; x += step, k++) {
      ctx.moveTo(x, -1);
      ctx.lineTo(x, -7);
      ctx.moveTo(x, H + 1);
      ctx.lineTo(x, H + 7);
      if (x + step / 2 < W) {
        const L = String.fromCharCode(65 + k);
        ctx.fillText(L, x + step / 2, -11);
        ctx.fillText(L, x + step / 2, H + 12);
      }
    }
    for (let y = 0, k = 1; y <= H; y += step, k++) {
      ctx.moveTo(-1, y);
      ctx.lineTo(-7, y);
      ctx.moveTo(W + 1, y);
      ctx.lineTo(W + 7, y);
      if (y + step / 2 < H) {
        ctx.fillText(String(k), -13, y + step / 2);
        ctx.fillText(String(k), W + 13, y + step / 2);
      }
    }
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.font = `800 17px ${FONTS.display}`;
    ctx.fillStyle = PAL.ink;
    ctx.fillText(map.name.toUpperCase(), 0, -M + 20);
    const tw = ctx.measureText(map.name.toUpperCase()).width;
    ctx.font = `400 6.5px ${FONTS.ui}`;
    ctx.fillStyle = PAL.graphite;
    ctx.fillText(`SURVEY PLAN, SHEET ${(hash(map.seed) % 89) + 11}. CIVIL DEFENCE OVERPRINT ZM-83`, tw + 10, -M + 20.5);
    // Scale bar, 100 plan units = 100 m.
    const sx = W - 130,
      sy = H + M - 18;
    ctx.fillStyle = PAL.ink;
    for (let i = 0; i < 4; i++) if (i % 2 === 0) ctx.fillRect(sx + i * 25, sy - 2, 25, 3);
    ctx.lineWidth = 0.7;
    ctx.strokeRect(sx, sy - 2, 100, 3);
    ctx.font = `400 6px ${FONTS.mono}`;
    ctx.fillStyle = PAL.graphite;
    ctx.textAlign = 'center';
    ctx.fillText('0', sx, sy + 8);
    ctx.fillText('50', sx + 50, sy + 8);
    ctx.fillText('100 m', sx + 104, sy + 8);
    // North point.
    const nx = W - 10,
      ny = -M + 17;
    ctx.beginPath();
    ctx.moveTo(nx, ny - 9);
    ctx.lineTo(nx + 4, ny + 4);
    ctx.lineTo(nx, ny + 1.5);
    ctx.closePath();
    ctx.fillStyle = PAL.ink;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(nx, ny - 9);
    ctx.lineTo(nx - 4, ny + 4);
    ctx.lineTo(nx, ny + 1.5);
    ctx.closePath();
    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = 0.7;
    ctx.stroke();
    ctx.font = `700 6px ${FONTS.ui}`;
    ctx.fillStyle = PAL.ink;
    ctx.fillText('N', nx - 10, ny);
    if (map.attribution) {
      ctx.textAlign = 'left';
      ctx.font = `400 6.5px ${FONTS.ui}`;
      ctx.fillStyle = PAL.graphite;
      ctx.fillText(map.attribution, 0, H + M - 16);
    }
  }

  paletteChanged() {
    this.hatchTile = hatchTile(PAL.infection, Math.max(3, Math.round(3.2 * this.hatchScale)));
    this.heatClock = 1;
  }

  markBridgeDestroyed(id) {
    if (this.destroyed.has(id)) return;
    this.destroyed.add(id);
    this.buildBase();
  }

  maybeBuildDetail(dt) {
    const cam = this.cam;
    const need = cam.zoom * this.dpr > this.baseScale * 1.25;
    if (!need) {
      this.detail = null;
      return;
    }
    if (!cam.settled) {
      this.settleTimer = 0;
      return;
    }
    this.settleTimer += dt;
    const d = this.detail;
    const fresh =
      d &&
      Math.abs(d.zoom - cam.zoom) / cam.zoom < 0.02 &&
      Math.abs(d.cx - cam.x) * cam.zoom < this.cssW * 0.35 &&
      Math.abs(d.cy - cam.y) * cam.zoom < this.cssH * 0.35;
    if (fresh || this.settleTimer < 0.12) return;
    // Render a margin around the viewport so short pans stay sharp.
    const pad = 0.4;
    const wW = (this.cssW * (1 + pad * 2)) / cam.zoom,
      wH = (this.cssH * (1 + pad * 2)) / cam.zoom;
    const x0 = cam.x - wW / 2,
      y0 = cam.y - wH / 2;
    const scale = cam.zoom * this.dpr;
    const pw = Math.min(4096, Math.ceil(wW * scale)),
      ph = Math.min(4096, Math.ceil(wH * scale));
    const c = this.detailCanvas || (this.detailCanvas = makeCanvas(1, 1));
    if (c.width !== pw || c.height !== ph) {
      c.width = pw;
      c.height = ph;
    }
    const ctx = c.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PAL.desk;
    ctx.fillRect(0, 0, pw, ph);
    ctx.setTransform(scale, 0, 0, scale, -x0 * scale, -y0 * scale);
    this.drawSheet(ctx);
    drawMap(ctx, this.map, this.grid, { destroyedBridges: this.destroyed });
    this.detail = { canvas: c, x0, y0, w: pw / scale, h: ph / scale, zoom: cam.zoom, cx: cam.x, cy: cam.y };
  }

  hitStop(ms) {
    if (!this.reduced) this.hitStopUntil = performance.now() + ms;
  }

  // Infected streets: cells cases have walked keep a red hatch that fades over ~15 s.
  updateHeat(sim, dt) {
    if (!sim) return;
    this.heatClock += dt;
    if (this.heatClock < 0.25) return;
    const step = this.heatClock;
    this.heatClock = 0;
    const { heat, grid } = this;
    const decay = Math.pow(0.955, step);
    let any = false;
    for (let c = 0; c < heat.length; c++) {
      if (heat[c] > 0.01) {
        heat[c] *= decay;
        any = true;
      } else heat[c] = 0;
    }
    const cols = grid.cols;
    for (let i = 0; i < sim.n; i++) {
      if (sim.kind[i] !== K.CASE) continue;
      const cx = (sim.x[i] / CELL) | 0,
        cy = (sim.y[i] / CELL) | 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const c = (cy + dy) * cols + cx + dx;
          if (c < 0 || c >= heat.length) continue;
          const add = dx || dy ? 0.12 : 0.35;
          heat[c] = Math.min(1, heat[c] + add);
        }
      any = true;
    }
    this.heatAny = any;
    if (!any) return;
    const img = this.heatImg.data;
    const terr = sim.terrain;
    for (let c = 0; c < heat.length; c++) {
      const walk = terr[c] !== T.LAND && terr[c] !== T.WATER && terr[c] !== T.RAIL;
      img[c * 4 + 3] = walk ? Math.min(255, heat[c] * 330) : 0;
    }
    this.heatCanvas.getContext('2d').putImageData(this.heatImg, 0, 0);
    const hl = this.hatchLayer,
      hctx = hl.getContext('2d');
    hctx.globalCompositeOperation = 'source-over';
    hctx.clearRect(0, 0, hl.width, hl.height);
    hctx.fillStyle = hctx.createPattern(this.hatchTile, 'repeat');
    hctx.fillRect(0, 0, hl.width, hl.height);
    hctx.globalCompositeOperation = 'destination-in';
    hctx.imageSmoothingEnabled = true;
    hctx.drawImage(this.heatCanvas, 0, 0, grid.cols * CELL * this.hatchScale, grid.rows * CELL * this.hatchScale);
    hctx.globalCompositeOperation = 'source-over';
  }

  // Drops resolution a step when frames run long, and climbs back when there is headroom.
  adapt(dt) {
    this.frameAvg = (this.frameAvg ?? 16) * 0.95 + dt * 1000 * 0.05;
    this.adaptClock = (this.adaptClock || 0) + dt;
    if (this.adaptClock < 2) return;
    this.adaptClock = 0;
    const steps = [2, 1.5, 1.25, 1];
    const i = steps.indexOf(this.dprCap);
    if (this.frameAvg > 26 && i < steps.length - 1) {
      this.dprCap = steps[i + 1];
      this.resize();
    } else if (this.frameAvg < 14 && i > 0 && steps[i - 1] <= (window.devicePixelRatio || 1)) {
      this.dprCap = steps[i - 1];
      this.resize();
    }
  }

  draw(view, dt) {
    this.time += dt;
    this.adapt(dt);
    const now = performance.now();
    this.cam.update(dt);
    this.fx.update(dt);
    if (view.sim) this.updateHeat(view.sim, dt * Math.min(2, view.speed || 1));
    this.maybeBuildDetail(dt);
    if (now < this.hitStopUntil) return;
    const { ctx, cam, dpr } = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const M = SHEET_MARGIN;
    const z = cam.zoom;
    // The desk only needs painting where the sheet doesn't reach.
    const [sx0, sy0] = this.map ? cam.toScreen(-M, -M) : [1, 1],
      [sx1, sy1] = this.map ? cam.toScreen(this.map.w + M, this.map.h + M) : [0, 0];
    if (!(sx0 <= 0 && sy0 <= 0 && sx1 >= cam.w && sy1 >= cam.h)) {
      ctx.fillStyle = PAL.desk;
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    }
    if (!this.map) return;
    ctx.setTransform(dpr * z, 0, 0, dpr * z, dpr * cam.ox, dpr * cam.oy);
    // A struggling device at its lowest resolution also stops filtering the base plan; the mips keep it legible.
    ctx.imageSmoothingEnabled = !(this.dprCap === 1 && this.frameAvg > 26);
    const sim = view.sim;
    // Screen the base plan back under the overprint, as thematic maps do, so people read at any zoom.
    let veil = view.veil ?? (sim || view.replay ? TINT.half : view.ghosts ? TINT.light : 0);
    const d = this.detail;
    const detail = d && Math.abs(d.zoom - z) / z < 0.3;
    const base = this.baseFor(z * dpr);
    // With no detail layer on top, the veil is baked into a copy of the base once instead of painted every frame.
    if (veil === TINT.half && !detail) {
      ctx.drawImage(this.veiled(base), -M, -M, this.map.w + 2 * M, this.map.h + 2 * M);
      veil = 0;
    } else ctx.drawImage(base, -M, -M, this.map.w + 2 * M, this.map.h + 2 * M);
    if (detail) ctx.drawImage(d.canvas, d.x0, d.y0, d.w, d.h);
    ctx.imageSmoothingEnabled = true;
    if (veil) {
      ctx.fillStyle = rgba(PAL.paper, veil);
      ctx.fillRect(0, 0, this.map.w, this.map.h);
    }
    if (sim && this.heatAny) {
      ctx.globalAlpha = TINT.strong;
      ctx.drawImage(this.hatchLayer, 0, 0, this.map.w, this.map.h);
      ctx.globalAlpha = 1;
    }
    // Effects belong on the paper: anything thrown past the neat line is cut off there.
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, this.map.w, this.map.h);
    ctx.clip();
    this.fx.drawUnder(ctx);
    ctx.restore();

    this.drawSteering(view);
    this.drawStructures(view);
    if (sim) {
      this.drawPeople(sim, view.alpha ?? 1);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, this.map.w, this.map.h);
      ctx.clip();
      this.drawEffects(sim, view.alpha ?? 1);
      ctx.restore();
    } else {
      this.pencilLabel = null;
      if (view.pencil) this.drawPencil(view.pencil);
      if (view.ghosts) this.drawGhostPeople(view.ghosts);
    }
    this.labelBoxes = [];
    if (view.outbreaks && (!sim || sim.time < 6)) this.drawOutbreaks(view.outbreaks, sim ? 1 - sim.time / 6 : 1);
    if (view.arrivals?.length) this.drawArrivals(view.arrivals, view.clock);
    // The pencil's note goes in after the outbreak and arrival labels, and moves rather than overprints them.
    if (!sim && this.pencilLabel) {
      const { text, x, y } = this.pencilLabel,
        d = 34 + this.px(10);
      this.label(text, x, y, PAL.graphite, 12, 'mono', 'center', true, [
        [0, -d],
        [0, d],
        [0, -d - this.px(16)],
        [0, d + this.px(16)],
      ]);
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, this.map.w, this.map.h);
    ctx.clip();
    this.fx.draw(ctx, z);
    if (view.aim) this.drawAim(view.aim);
    ctx.restore();
    this.drawUnitSymbols(view);
    if (view.coach) this.drawCoachMark(view.coach);
    if (view.preview) this.drawPreview(view.preview);
    if (view.replay) this.drawReplay(view.replay);
    if (view.sketch) this.drawSketch(view.sketch);
    if (view.note)
      this.label(view.note.text, view.note.x, view.note.y - this.px(22), view.note.tone === 'ink' ? PAL.ink : PAL.infection, 14, 'ui');
    if (sim && sim.rules.dark) {
      ctx.fillStyle = rgba(PAL.ink, TINT.light);
      ctx.fillRect(-M, -M, this.map.w + 2 * M, this.map.h + 2 * M);
    }
  }

  px(n) {
    return n / this.cam.zoom;
  }

  drawOutbreaks(sites, fade) {
    const { ctx } = this;
    const pulse = this.reduced ? 0 : Math.sin(this.time * 3) * 0.5 + 0.5;
    for (const o of sites) {
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.setLineDash([this.px(5), this.px(4)]);
      ctx.beginPath();
      ctx.arc(o.x, o.y, HOT_ZONE, 0, TAU);
      ctx.strokeStyle = rgba(PAL.infection, TINT.strong);
      ctx.lineWidth = this.px(1.2);
      ctx.stroke();
      ctx.setLineDash([]);
      for (const r of [9 + pulse * 3, 17 + pulse * 3]) {
        ctx.beginPath();
        ctx.arc(o.x, o.y, r, 0, TAU);
        ctx.strokeStyle = PAL.infection;
        ctx.lineWidth = this.px(2);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(o.x, o.y, 3.6, 0, TAU);
      ctx.fillStyle = PAL.infection;
      ctx.fill();
      this.label(t('map.cases', { n: o.count }), o.x, o.y - HOT_ZONE - this.px(8), PAL.infection, 12, 'mono', 'center', true);
      ctx.restore();
    }
  }

  // Every label stays on screen. One that avoids others tries each offset in turn (symbols count as taken)
  // and is skipped rather than overprinted if none is free.
  label(text, x, y, color, sizePx, face = 'ui', align = 'center', avoid = false, offsets = [[0, 0]]) {
    const { ctx, cam } = this;
    const s = this.px(sizePx);
    ctx.font = `700 ${s}px ${face === 'mono' ? FONTS.mono : FONTS.ui}`;
    const w = ctx.measureText(text).width;
    const [vx0, vy0] = cam.toWorld(0, 0),
      [vx1, vy1] = cam.toWorld(cam.w, cam.h);
    const pad = this.px(4);
    // A label whose thing is off screen would be a number with nothing attached; drop it.
    if (x < vx0 || x > vx1 || y < vy0 || y > vy1) return false;
    let placed = null;
    for (const [dx, dy] of offsets) {
      let lx = x + dx,
        ly = y + dy;
      let x0 = align === 'center' ? lx - w / 2 : align === 'right' ? lx - w : lx;
      const shift = Math.max(0, vx0 + pad - x0) - Math.max(0, x0 + w - (vx1 - pad));
      lx += shift;
      x0 += shift;
      ly = Math.min(Math.max(ly, vy0 + s), vy1 - s);
      const box = [x0 - this.px(2), ly - s * 0.6, x0 + w + this.px(2), ly + s * 0.6];
      if (avoid && this.labelBoxes.some(b => b[0] < box[2] && b[2] > box[0] && b[1] < box[3] && b[3] > box[1])) continue;
      placed = [lx, ly, box];
      break;
    }
    if (!placed) return false;
    [x, y] = placed;
    if (avoid) this.labelBoxes.push(placed[2]);
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.lineWidth = this.px(3);
    ctx.strokeStyle = PAL.paper;
    ctx.lineJoin = 'round';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  }

  drawSteering(view) {
    const { ctx } = this;
    const corridors = view.corridors || [];
    const holds = view.holds || [];
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'round';
    for (const c of corridors) {
      const p = c.pts;
      if (!p || p.length < 4) continue;
      ctx.beginPath();
      ctx.moveTo(p[0], p[1]);
      for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
      ctx.strokeStyle = rgba(PAL.safe, TINT.faint);
      ctx.lineWidth = STEER.corridorRadius * 2;
      ctx.stroke();
      ctx.setLineDash([this.px(7), this.px(5)]);
      ctx.lineDashOffset = -this.time * this.px(16);
      ctx.strokeStyle = PAL.safe;
      ctx.lineWidth = this.px(2.5);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.lineDashOffset = 0;
      // Chevrons every 36 units point the way.
      let acc = 0;
      for (let i = 0; i + 3 < p.length; i += 2) {
        const L = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]);
        acc += L;
        if (acc < 36 && i + 4 < p.length) continue;
        acc = 0;
        const a = Math.atan2(p[i + 3] - p[i + 1], p[i + 2] - p[i]);
        const x = p[i + 2],
          y = p[i + 3],
          s = this.px(7);
        ctx.beginPath();
        ctx.moveTo(x - Math.cos(a - 0.6) * s, y - Math.sin(a - 0.6) * s);
        ctx.lineTo(x, y);
        ctx.lineTo(x - Math.cos(a + 0.6) * s, y - Math.sin(a + 0.6) * s);
        ctx.strokeStyle = PAL.safe;
        ctx.lineWidth = this.px(2.5);
        ctx.stroke();
      }
    }
    for (const h of holds) {
      ctx.beginPath();
      ctx.arc(h.x, h.y, STEER.holdRadius, 0, TAU);
      ctx.setLineDash([this.px(3), this.px(5)]);
      ctx.strokeStyle = rgba(PAL.safe, TINT.strong);
      ctx.lineWidth = this.px(1.2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(h.x, h.y, STEER.holdKeep, 0, TAU);
      ctx.fillStyle = rgba(PAL.safe, TINT.faint);
      ctx.fill();
      drawSymbol(ctx, 'hold', h.x, h.y, this.px(22));
    }
  }

  drawStructures(view) {
    const { ctx } = this;
    const units = view.units || [];
    for (const u of units) {
      if (u.alive === false) continue;
      if (u.type === 'barricade' || u.type === 'gate') {
        const open = u.open;
        const dmg = u.hp != null ? 1 - u.hp / u.maxHp : 0;
        ctx.lineCap = 'butt';
        const segs = open
          ? [
              [0, 0.22],
              [0.78, 1],
            ]
          : u.type === 'gate'
            ? [
                [0, 0.47],
                [0.53, 1],
              ]
            : [[0, 1]];
        for (const pass of [0, 1]) {
          ctx.beginPath();
          for (const [a, b] of segs) {
            ctx.moveTo(u.ax + (u.bx - u.ax) * a, u.ay + (u.by - u.ay) * a);
            ctx.lineTo(u.ax + (u.bx - u.ax) * b, u.ay + (u.by - u.ay) * b);
          }
          ctx.strokeStyle = pass ? (u.flash > 0 ? PAL.infection : PAL.ink) : PAL.paper;
          ctx.lineWidth = pass ? 3.4 : 6;
          if (pass && dmg > 0.5) ctx.setLineDash([3, 1.6]);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        if (open) {
          ctx.beginPath();
          ctx.moveTo(u.ax + (u.bx - u.ax) * 0.22, u.ay + (u.by - u.ay) * 0.22);
          ctx.lineTo(u.ax + (u.bx - u.ax) * 0.22 + Math.cos(u.ang) * 5, u.ay + (u.by - u.ay) * 0.22 + Math.sin(u.ang) * 5);
          ctx.moveTo(u.ax + (u.bx - u.ax) * 0.78, u.ay + (u.by - u.ay) * 0.78);
          ctx.lineTo(u.ax + (u.bx - u.ax) * 0.78 + Math.cos(u.ang) * 5, u.ay + (u.by - u.ay) * 0.78 + Math.sin(u.ang) * 5);
          ctx.strokeStyle = PAL.ink;
          ctx.lineWidth = 1.6;
          ctx.stroke();
        }
      } else if (u.type === 'mines') {
        ctx.beginPath();
        for (const m of u.mines || []) {
          if (m.armed === false) continue;
          const mx = m.x ?? m[0],
            my = m.y ?? m[1],
            s = 1.8;
          ctx.moveTo(mx - s, my - s);
          ctx.lineTo(mx + s, my + s);
          ctx.moveTo(mx + s, my - s);
          ctx.lineTo(mx - s, my + s);
        }
        ctx.strokeStyle = PAL.paper;
        ctx.lineWidth = 2.6;
        ctx.stroke();
        ctx.strokeStyle = PAL.ink;
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }
    }
  }

  drawUnitSymbols(view) {
    const units = view.units || [];
    const { ctx } = this;
    const S = view.symbolPx || Math.max(13, Math.min(24, 9 + 13 * this.cam.zoom));
    const shown = units.filter(
      u =>
        u.alive !== false &&
        u.type !== 'mines' &&
        (!(u.type === 'barricade' || u.type === 'gate') || view.selectedId === u.id || view.showSpans),
    );
    // Symbols claim their space first, so no label lands on one drawn later.
    for (const u of shown) {
      const size = this.px(u.type === 'charge' ? S * 0.8 : S),
        w = size * (UNITS[u.type]?.frame === 'wide' ? 1.5 : 1);
      this.labelBoxes.push([u.x - w / 2, u.y - size / 2, u.x + w / 2, u.y + size / 2]);
    }
    const tags = [];
    for (const u of shown) {
      const size = this.px(u.type === 'charge' ? S * 0.8 : S);
      const sel = view.selectedId === u.id;
      if (sel) {
        const w = size * (UNITS[u.type]?.frame === 'wide' ? 1.5 : 1);
        ctx.fillStyle = rgba(PAL.marker, TINT.strong);
        ctx.fillRect(u.x - w / 2 - this.px(5), u.y - size / 2 - this.px(5), w + this.px(10), size + this.px(10));
        if (u.range) this.rangeRing(u.x, u.y, u.range, UNITS[u.type].minRange);
      }
      if (u.type === 'evac') this.drawPad(u, size, view);
      if (u.type === 'decoy') this.drawDecoy(u, size);
      drawSymbol(ctx, u.type, u.x, u.y, size, {
        owner: u.owner,
        hatch: u.hot || u.spent,
        ink: u.flash > 0 ? PAL.infection : u.spent ? PAL.graphite : undefined,
      });
      if ((u.type === 'shelter' || u.type === 'evac') && u.cap) tags.push([u, size]);
      if (u.hp != null && u.maxHp && u.hp < u.maxHp && u.type !== 'charge') {
        const w = size * 1.2,
          k = Math.max(0, u.hp / u.maxHp);
        const y = u.y - size / 2 - this.px(6);
        ctx.fillStyle = PAL.paper;
        ctx.fillRect(u.x - w / 2 - this.px(1), y - this.px(2), w + this.px(2), this.px(4));
        ctx.fillStyle = k < 0.35 ? PAL.infection : PAL.ink;
        ctx.fillRect(u.x - w / 2, y - this.px(1), w * k, this.px(2));
      }
    }
    for (const [u, size] of tags) {
      const below = size / 2 + this.px(9),
        side = size * 0.75 + this.px(16);
      this.label(
        view.showOcc === false || u.occ == null ? `${u.cap}` : `${u.occ}/${u.cap}`,
        u.x,
        u.y,
        PAL.safe,
        12,
        'mono',
        'center',
        true,
        [
          [0, below],
          [0, -below],
          [side, 0],
          [-side, 0],
          [0, below * 2],
        ],
      );
    }
  }

  // People waiting at a landing pad stand round it in the open, and a clock face around the pad fills
  // toward the next helicopter.
  drawPad(u, size, view) {
    const { ctx } = this;
    const R = size * 0.72;
    if (u.occ > 0) {
      const p = new Path2D();
      for (let k = 0; k < u.occ; k++) {
        const ring = k < 14 ? 0 : 1,
          m = ring ? Math.max(1, u.occ - 14) : Math.min(u.occ, 14),
          j = ring ? k - 14 : k;
        const a = (j / m) * TAU + ring * 0.2,
          r = R + this.px(4) + ring * this.px(4.5);
        const x = u.x + Math.cos(a) * r,
          y = u.y + Math.sin(a) * r;
        p.moveTo(x + 1.5, y);
        p.arc(x, y, 1.5, 0, TAU);
      }
      ctx.fillStyle = PAL.paper;
      ctx.fill(p);
      ctx.strokeStyle = PAL.ink;
      ctx.lineWidth = this.px(1);
      ctx.stroke(p);
    }
    if (u.nextLift != null && view.clock != null) {
      const def = UNITS.evac,
        wait = u.nextLift - view.clock,
        span = u.nextLift === def.first ? def.first : def.every;
      const k = Math.max(0, Math.min(1, 1 - wait / span));
      ctx.beginPath();
      ctx.arc(u.x, u.y, R, -Math.PI / 2, -Math.PI / 2 + k * TAU);
      ctx.strokeStyle = PAL.safe;
      ctx.lineWidth = this.px(2.5);
      ctx.stroke();
    }
  }

  // A sounding decoy throws rings out to the edge of what it pulls in.
  drawDecoy(u, size) {
    if (u.spent || u.until == null) return;
    const { ctx } = this;
    const pull = UNITS.decoy.pull;
    for (let j = 0; j < 3; j++) {
      const k = this.reduced ? (j + 1) / 3 : (this.time * 0.5 + j / 3) % 1;
      ctx.beginPath();
      ctx.arc(u.x, u.y, size * 0.6 + (pull - size * 0.6) * k, 0, TAU);
      ctx.strokeStyle = rgba(PAL.ink, TINT.half * (1 - k));
      ctx.lineWidth = this.px(1.2);
      ctx.stroke();
    }
  }

  // The exercise points at a spot on the plan with a highlighter ring, the same marker yellow as a selection.
  drawCoachMark(m) {
    const { ctx } = this;
    const pulse = this.reduced ? 0 : (Math.sin(this.time * 4) + 1) / 2;
    ctx.beginPath();
    ctx.arc(m.x, m.y, m.r + pulse * 4, 0, TAU);
    ctx.fillStyle = rgba(PAL.marker, TINT.light);
    ctx.fill();
    ctx.setLineDash([this.px(6), this.px(4)]);
    ctx.lineDashOffset = -this.time * this.px(12);
    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = this.px(2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  rangeRing(x, y, r, minR) {
    const { ctx } = this;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fillStyle = rgba(PAL.marker, TINT.faint);
    ctx.fill();
    ctx.setLineDash([this.px(6), this.px(4)]);
    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = this.px(1.3);
    ctx.stroke();
    if (minR) {
      ctx.beginPath();
      ctx.arc(x, y, minR, 0, TAU);
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }

  drawPeople(sim, a) {
    const { ctx } = this;
    const z = this.cam.zoom;
    const { n, kind, x, y, px, py, vx, vy, sub } = sim;
    const small = z < 1.1;
    const cs = Math.max(2.8, 2.4 / z),
      ch = cs / 2;
    const zr = Math.max(1, 1.5 / z / 1.75);
    const civ = new Path2D(),
      ticks = new Path2D(),
      zed = new Path2D(),
      half = new Path2D(),
      turnRing = new Path2D();
    for (let i = 0; i < n; i++) {
      const k = kind[i];
      if (k === K.DEAD || k === K.SHELTERED) continue;
      const ix = px[i] + (x[i] - px[i]) * a,
        iy = py[i] + (y[i] - py[i]) * a;
      if (k === K.CIV) {
        if (small) civ.rect(ix - ch, iy - ch, cs, cs);
        else {
          civ.moveTo(ix + 1.5, iy);
          civ.arc(ix, iy, 1.5, 0, TAU);
        }
        const sp2 = vx[i] * vx[i] + vy[i] * vy[i];
        if (sp2 > 36) {
          const s = Math.sqrt(sp2);
          ticks.moveTo(ix - (vx[i] / s) * 2, iy - (vy[i] / s) * 2);
          ticks.lineTo(ix - (vx[i] / s) * 4.6, iy - (vy[i] / s) * 4.6);
        }
      } else if (k === K.CASE) {
        const r = (sub[i] === 2 ? 2.6 : sub[i] === 1 ? 1.5 : 1.75) * zr;
        zed.moveTo(ix + r, iy);
        zed.arc(ix, iy, r, 0, TAU);
        if (sub[i] === 1) {
          const s = Math.hypot(vx[i], vy[i]) || 1;
          zed.rect(ix - (vx[i] / s) * 3.2 - 0.5, iy - (vy[i] / s) * 3.2 - 0.5, 1, 1);
        }
      } else if (k === K.TURNING) {
        turnRing.moveTo(ix + 1.6, iy);
        turnRing.arc(ix, iy, 1.6, 0, TAU);
        half.moveTo(ix, iy);
        half.arc(ix, iy, 1.6, -Math.PI / 2, Math.PI / 2);
        half.closePath();
      }
    }
    if (small) {
      ctx.fillStyle = PAL.ink;
      ctx.fill(civ);
    } else {
      ctx.fillStyle = PAL.paper;
      ctx.fill(civ);
      ctx.strokeStyle = PAL.ink;
      ctx.lineWidth = Math.max(0.75, 1 / z);
      ctx.stroke(civ);
    }
    ctx.strokeStyle = rgba(PAL.ink, TINT.strong);
    ctx.lineWidth = Math.max(0.5, 0.8 / z);
    ctx.stroke(ticks);
    ctx.fillStyle = PAL.paper;
    ctx.fill(turnRing);
    ctx.fillStyle = PAL.infection;
    ctx.fill(half);
    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = Math.max(0.6, 0.9 / z);
    ctx.stroke(turnRing);
    ctx.fillStyle = PAL.infection;
    ctx.fill(zed);

    if (sim.troops.length) {
      const tr = new Path2D(),
        dots = new Path2D();
      for (const t of sim.troops) {
        const ix = t.px + (t.x - t.px) * a,
          iy = t.py + (t.y - t.py) * a;
        tr.moveTo(ix + 2, iy);
        tr.arc(ix, iy, 2, 0, TAU);
        dots.rect(ix - 0.8, iy - 0.8, 1.6, 1.6);
      }
      ctx.fillStyle = PAL.paper;
      ctx.fill(tr);
      ctx.strokeStyle = PAL.ink;
      ctx.lineWidth = 1;
      ctx.stroke(tr);
      ctx.fillStyle = PAL.ink;
      ctx.fill(dots);
    }
  }

  // Before the siren, people are shown where they are standing, in graphite: information, not yet a decision.
  // Last night in pencil: a light cross where each person was infected, a heavier cross on every shelter,
  // gate or barricade that fell, and the break point ringed with its time.
  drawPencil(p) {
    const { ctx } = this;
    const k = Math.max(1.6, 2.2 / this.cam.zoom);
    const crosses = new Path2D();
    for (let i = 0; i < p.marks.length; i += 2) {
      const x = p.marks[i],
        y = p.marks[i + 1];
      crosses.moveTo(x - k, y - k);
      crosses.lineTo(x + k, y + k);
      crosses.moveTo(x + k, y - k);
      crosses.lineTo(x - k, y + k);
    }
    ctx.lineCap = 'round';
    ctx.strokeStyle = rgba(PAL.graphite, TINT.half);
    ctx.lineWidth = this.px(1);
    ctx.stroke(crosses);
    const big = this.px(9);
    ctx.beginPath();
    for (const [x, y] of p.fallen) {
      ctx.moveTo(x - big, y - big);
      ctx.lineTo(x + big, y + big);
      ctx.moveTo(x + big, y - big);
      ctx.lineTo(x - big, y + big);
    }
    ctx.strokeStyle = PAL.graphite;
    ctx.lineWidth = this.px(1.6);
    ctx.stroke();
    if (p.broke) {
      ctx.beginPath();
      ctx.ellipse(p.broke.x, p.broke.y, 34, 28, 0.3, 0.2, TAU - 0.1);
      ctx.setLineDash([this.px(5), this.px(3)]);
      ctx.stroke();
      ctx.setLineDash([]);
      this.pencilLabel = { text: t('map.lastNight', { time: clock(p.broke.t) }), x: p.broke.x, y: p.broke.y };
    }
  }

  drawGhostPeople(ghosts) {
    const { ctx } = this;
    const z = this.cam.zoom;
    const p = new Path2D();
    // Before the siren the crowd is the whole question (where to put shelters), so it reads at any zoom.
    const gs = Math.max(2.6, 3.4 / z);
    if (z < 1.1) for (let i = 0; i < ghosts.length; i += 2) p.rect(ghosts[i] - gs / 2, ghosts[i + 1] - gs / 2, gs, gs);
    else
      for (let i = 0; i < ghosts.length; i += 2) {
        p.moveTo(ghosts[i] + 1.5, ghosts[i + 1]);
        p.arc(ghosts[i], ghosts[i + 1], 1.5, 0, TAU);
      }
    if (z < 1.1) {
      ctx.fillStyle = rgba(PAL.ink, TINT.strong);
      ctx.fill(p);
    } else {
      ctx.fillStyle = PAL.paper;
      ctx.fill(p);
      ctx.strokeStyle = PAL.ink;
      ctx.lineWidth = Math.max(0.7, 1 / z);
      ctx.stroke(p);
    }
  }

  drawEffects(sim) {
    const { ctx } = this;
    for (const e of sim.effects) {
      const def = ABILITIES[e.kind];
      const pending = e.t > 0;
      if (e.kind === 'lowpass' && (pending || !e.done)) {
        this.ruler(e.x, e.y, e.x2, e.y2, def, PAL.infection);
        if (pending) this.label(`${t('ab.lowpass')} ${e.t.toFixed(1)} s`, e.x, e.y - this.px(16), PAL.infection, 12, 'mono');
      } else if (e.kind === 'lance' && pending) {
        ctx.beginPath();
        ctx.arc(e.x, e.y, def.blast, 0, TAU);
        ctx.fillStyle = rgba(PAL.infection, TINT.faint);
        ctx.fill();
        ctx.setLineDash([this.px(5), this.px(4)]);
        ctx.strokeStyle = PAL.infection;
        ctx.lineWidth = this.px(1.6);
        ctx.stroke();
        ctx.setLineDash([]);
        const s = def.blast * 1.2;
        ctx.beginPath();
        ctx.moveTo(e.x - s, e.y);
        ctx.lineTo(e.x + s, e.y);
        ctx.moveTo(e.x, e.y - s);
        ctx.lineTo(e.x, e.y + s);
        ctx.strokeStyle = PAL.infection;
        ctx.lineWidth = this.px(1);
        ctx.stroke();
        this.label(`${t('ab.lance')} ${e.t.toFixed(1)} s`, e.x, e.y - def.blast - this.px(12), PAL.infection, 12, 'mono');
      } else if (e.kind === 'blanket' && !pending) {
        // Gas settles into the streets: hatch only the open cells inside the cloud, drifting slowly.
        const k = Math.min(1, e.life / 3);
        e.cells ||= this.gasCells(sim, e.x, e.y, def.radius);
        ctx.save();
        ctx.clip(e.cells);
        ctx.beginPath();
        const r = def.radius,
          drift = (this.time * 4) % 5;
        for (let o = -r * 2; o < r * 2; o += 5) {
          ctx.moveTo(e.x - r + o + drift, e.y + r);
          ctx.lineTo(e.x + r + o + drift, e.y - r);
        }
        ctx.strokeStyle = rgba(PAL.graphite, TINT.strong * k);
        ctx.lineWidth = this.px(1.3);
        ctx.stroke();
        ctx.restore();
      } else if (e.kind === 'rotor' && !pending) {
        const hx = e.vx,
          hy = e.vy;
        ctx.beginPath();
        ctx.arc(hx, hy, 7, 0, TAU);
        ctx.strokeStyle = rgba(PAL.ink, TINT.half);
        ctx.lineWidth = this.px(1);
        ctx.stroke();
        const a = this.time * 30;
        ctx.beginPath();
        ctx.moveTo(hx + Math.cos(a) * 7, hy + Math.sin(a) * 7);
        ctx.lineTo(hx - Math.cos(a) * 7, hy - Math.sin(a) * 7);
        ctx.strokeStyle = PAL.ink;
        ctx.lineWidth = this.px(1.4);
        ctx.stroke();
        const ta = e.ang + Math.PI / 2;
        ctx.beginPath();
        ctx.moveTo(hx, hy);
        ctx.lineTo(hx - Math.cos(ta) * 9, hy - Math.sin(ta) * 9);
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = PAL.ink;
        ctx.fillRect(hx - 1.6, hy - 1.6, 3.2, 3.2);
      } else if (e.kind === 'tincan' && !pending && e.vx != null) {
        ctx.save();
        ctx.translate(e.vx, e.vy);
        ctx.rotate(e.ang || 0);
        ctx.fillStyle = PAL.paper;
        ctx.fillRect(-5, -3, 10, 6);
        ctx.strokeStyle = PAL.ink;
        ctx.lineWidth = 1.1;
        ctx.strokeRect(-5, -3, 10, 6);
        ctx.fillStyle = PAL.ink;
        ctx.fillRect(-2, -1.6, 3.2, 3.2);
        ctx.beginPath();
        ctx.moveTo(1, 0);
        ctx.lineTo(7, 0);
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.restore();
      } else if (pending && (e.kind === 'drop' || e.kind === 'rotor' || e.kind === 'tincan' || e.kind === 'blanket')) {
        ctx.beginPath();
        ctx.arc(e.x, e.y, this.px(10), 0, TAU);
        ctx.setLineDash([this.px(3), this.px(3)]);
        ctx.strokeStyle = PAL.ink;
        ctx.lineWidth = this.px(1.4);
        ctx.stroke();
        ctx.setLineDash([]);
        this.label(`${t('ab.' + e.kind)} ${e.t.toFixed(1)} s`, e.x, e.y - this.px(18), PAL.ink, 12, 'mono');
      }
    }
    for (const s of sim.shells) {
      const k = 1 - s.t / s.total;
      const ix = s.x0 + (s.x - s.x0) * k,
        iy = s.y0 + (s.y - s.y0) * k;
      ctx.fillStyle = PAL.ink;
      ctx.fillRect(ix - this.px(2), iy - this.px(2), this.px(4), this.px(4));
      const c = this.px(5);
      ctx.beginPath();
      ctx.moveTo(s.x - c, s.y - c);
      ctx.lineTo(s.x + c, s.y + c);
      ctx.moveTo(s.x + c, s.y - c);
      ctx.lineTo(s.x - c, s.y + c);
      ctx.strokeStyle = rgba(PAL.ink, TINT.half);
      ctx.lineWidth = this.px(1);
      ctx.stroke();
    }
  }

  drawPreview(p) {
    const { ctx } = this;
    const s = p.snap;
    if (!s) return;
    const def = UNITS[p.type];
    const size = this.px(24);
    if (def?.place === 'span' && s.ax != null) {
      ctx.beginPath();
      ctx.moveTo(s.ax, s.ay);
      ctx.lineTo(s.bx, s.by);
      ctx.strokeStyle = s.ok ? rgba(PAL.marker, TINT.strong) : rgba(PAL.infection, TINT.half);
      ctx.lineWidth = 8;
      ctx.lineCap = 'butt';
      ctx.stroke();
      ctx.strokeStyle = PAL.ink;
      ctx.lineWidth = 3;
      ctx.setLineDash(s.ok ? [] : [2, 2]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (s.mines) {
      for (const [mx, my] of s.mines) {
        ctx.beginPath();
        ctx.arc(mx, my, def.blast, 0, TAU);
        ctx.fillStyle = rgba(PAL.marker, TINT.light);
        ctx.fill();
      }
    }
    if (def?.range) this.rangeRing(s.x, s.y, def.range * (p.rangeMul || 1), def.minRange);
    if (def?.blast && p.type === 'charge') this.rangeRing(s.x, s.y, def.blast);
    if (s.doorX != null && p.type === 'shelter') {
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(s.doorX, s.doorY);
      ctx.strokeStyle = PAL.safe;
      ctx.lineWidth = this.px(2);
      ctx.stroke();
    }
    const w = size * (def?.frame === 'wide' ? 1.5 : 1);
    ctx.fillStyle = s.ok ? rgba(PAL.marker, TINT.strong) : rgba(PAL.infection, TINT.faint);
    ctx.fillRect(s.x - w / 2 - this.px(5), s.y - size / 2 - this.px(5), w + this.px(10), size + this.px(10));
    ctx.globalAlpha = s.ok ? 1 : TINT.half;
    drawSymbol(ctx, p.type, s.x, s.y, size, { owner: p.owner, hatch: !s.ok });
    ctx.globalAlpha = 1;
    if (p.text) this.label(p.text, s.x, s.y + size / 2 + this.px(14), s.ok ? PAL.ink : PAL.infection, 12, 'ui');
  }

  gasCells(sim, x, y, r) {
    const p = new Path2D(),
      g = this.grid;
    for (let cy = Math.floor((y - r) / CELL); cy <= Math.floor((y + r) / CELL); cy++)
      for (let cx = Math.floor((x - r) / CELL); cx <= Math.floor((x + r) / CELL); cx++) {
        if (cx < 0 || cy < 0 || cx >= g.cols || cy >= g.rows) continue;
        if (!sim.walkable[cy * g.cols + cx]) continue;
        const px = (cx + 0.5) * CELL,
          py = (cy + 0.5) * CELL;
        if ((px - x) ** 2 + (py - y) ** 2 > r * r) continue;
        p.rect(cx * CELL - 0.5, cy * CELL - 0.5, CELL + 1, CELL + 1);
      }
    return p;
  }

  // The bomber's line, ruled in pencil: the track, the edges of the blast and a tick for each bomb.
  ruler(x, y, x2, y2, def, color, preview = false) {
    const { ctx } = this;
    const L = Math.hypot(x2 - x, y2 - y) || 1,
      ux = (x2 - x) / L,
      uy = (y2 - y) / L,
      nx = -uy,
      ny = ux,
      b = def.blast;
    ctx.lineCap = 'butt';
    if (preview) {
      ctx.beginPath();
      ctx.moveTo(x + nx * b, y + ny * b);
      ctx.lineTo(x2 + nx * b, y2 + ny * b);
      ctx.lineTo(x2 - nx * b, y2 - ny * b);
      ctx.lineTo(x - nx * b, y - ny * b);
      ctx.closePath();
      ctx.fillStyle = rgba(PAL.marker, TINT.half);
      ctx.fill();
    }
    ctx.beginPath();
    for (const s of [-1, 1]) {
      ctx.moveTo(x + nx * b * s, y + ny * b * s);
      ctx.lineTo(x2 + nx * b * s, y2 + ny * b * s);
    }
    ctx.setLineDash([this.px(4), this.px(4)]);
    ctx.strokeStyle = color;
    ctx.lineWidth = this.px(1);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x2, y2);
    for (let k = 0; k < def.bombs; k++) {
      const f = k / (def.bombs - 1),
        px = x + (x2 - x) * f,
        py = y + (y2 - y) * f;
      ctx.moveTo(px + nx * this.px(5), py + ny * this.px(5));
      ctx.lineTo(px - nx * this.px(5), py - ny * this.px(5));
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = this.px(1.6);
    ctx.stroke();
  }

  drawArrivals(list, now) {
    const { ctx } = this;
    for (const a of list) {
      const cx = this.map.w / 2,
        cy = this.map.h / 2;
      const ang = Math.atan2(cy - a.y, cx - a.x);
      const s = this.px(12);
      const tipX = a.x + Math.cos(ang) * s * 2.2,
        tipY = a.y + Math.sin(ang) * s * 2.2;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(tipX, tipY);
      ctx.moveTo(tipX - Math.cos(ang - 0.6) * s, tipY - Math.sin(ang - 0.6) * s);
      ctx.lineTo(tipX, tipY);
      ctx.lineTo(tipX - Math.cos(ang + 0.6) * s, tipY - Math.sin(ang + 0.6) * s);
      ctx.strokeStyle = PAL.infection;
      ctx.lineWidth = this.px(3);
      ctx.lineCap = 'butt';
      ctx.stroke();
      const when = now == null ? clock(a.t) : clock(Math.max(0, a.t - now));
      this.label(
        `+${a.count}, ${when}`,
        tipX + Math.cos(ang) * this.px(26),
        tipY + Math.sin(ang) * this.px(14),
        PAL.infection,
        12,
        'mono',
        'center',
        true,
      );
    }
  }

  drawAim(aim) {
    const { ctx } = this;
    const def = ABILITIES[aim.id];
    if (!def) return;
    if (aim.id === 'lowpass') {
      let { x, y, x2, y2 } = aim;
      const L = Math.hypot(x2 - x, y2 - y) || 1;
      x2 = x + ((x2 - x) / L) * def.length;
      y2 = y + ((y2 - y) / L) * def.length;
      this.ruler(x, y, x2, y2, def, PAL.ink, true);
      return;
    }
    const r = def.blast || def.radius || def.orbit || def.range || 20;
    ctx.beginPath();
    ctx.arc(aim.x, aim.y, r, 0, TAU);
    ctx.fillStyle = rgba(PAL.marker, TINT.light);
    ctx.fill();
    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = this.px(1.5);
    ctx.setLineDash([this.px(5), this.px(4)]);
    ctx.stroke();
    ctx.setLineDash([]);
    drawSymbol(ctx, aim.id, aim.x, aim.y - r - this.px(16), this.px(20));
  }

  drawSketch(sk) {
    const { ctx } = this;
    const p = sk.pts;
    ctx.beginPath();
    ctx.moveTo(p[0], p[1]);
    for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
    if (sk.closed) ctx.closePath();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = rgba(PAL.marker, TINT.strong);
    ctx.lineWidth = Math.max(sk.w, this.px(6));
    ctx.stroke();
    ctx.setLineDash([this.px(5), this.px(4)]);
    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = this.px(1.6);
    ctx.stroke();
    ctx.setLineDash([]);
    for (let i = 0; i < p.length; i += 2) {
      const s = this.px(3);
      ctx.fillStyle = PAL.ink;
      ctx.fillRect(p[i] - s, p[i + 1] - s, s * 2, s * 2);
    }
  }

  drawReplay(r) {
    const { ctx } = this;
    const snap = r.snapshot;
    if (snap) {
      const civ = new Path2D(),
        zed = new Path2D();
      for (let i = 0; i < snap.ks.length; i++) {
        const k = snap.ks[i];
        const x = snap.xs[i] / 4,
          y = snap.ys[i] / 4;
        if (k === K.CIV) civ.rect(x - 1.3, y - 1.3, 2.6, 2.6);
        else if (k === K.CASE || k === K.TURNING) {
          zed.moveTo(x + 1.8, y);
          zed.arc(x, y, 1.8, 0, TAU);
        }
      }
      ctx.fillStyle = PAL.ink;
      ctx.fill(civ);
      ctx.fillStyle = PAL.infection;
      ctx.fill(zed);
    }
    if (r.infections) {
      const p = new Path2D();
      const pts = r.infections;
      for (let i = 0; i < pts.length; i += 3) {
        if (pts[i + 2] > r.t) break;
        const age = r.t - pts[i + 2];
        if (age > 20) continue;
        p.moveTo(pts[i] + 2.5, pts[i + 1]);
        p.arc(pts[i], pts[i + 1], 2.5, 0, TAU);
      }
      ctx.strokeStyle = PAL.infection;
      ctx.lineWidth = this.px(1.2);
      ctx.stroke(p);
    }
    if (r.breakPoint) {
      const b = r.breakPoint;
      ctx.beginPath();
      ctx.arc(b.x, b.y, 46, 0, TAU);
      ctx.setLineDash([this.px(6), this.px(4)]);
      ctx.strokeStyle = PAL.infection;
      ctx.lineWidth = this.px(2.5);
      ctx.stroke();
      ctx.setLineDash([]);
      this.label(b.text, b.x, b.y - 46 - this.px(12), PAL.infection, 13, 'ui');
    }
  }
}

function makeCanvas(w, h) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function hatchTile(color, size) {
  const c = makeCanvas(size, size),
    g = c.getContext('2d');
  g.strokeStyle = color;
  g.lineWidth = Math.max(1, size * 0.28);
  // Leans the opposite way to the built-up hatching so infected streets never read as buildings.
  g.beginPath();
  g.moveTo(0, size);
  g.lineTo(size, 0);
  g.moveTo(-size, size);
  g.lineTo(0, 0);
  g.moveTo(size, size);
  g.lineTo(size * 2, 0);
  g.stroke();
  return c;
}

function hash(s) {
  let h = 7;
  for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}
