import { PAL } from './palette.js';

// One symbol system for the whole game (DESIGN.md section 4). Glyphs are SVG path data on a 24-unit
// tall grid so the same strings render through Path2D on the canvas and as inline SVG in the DOM.
// Frames: square (structure), wide (crewed unit), callin (wide + doubled top rule).

const SQ = { w: 24, h: 24 };
const WIDE = { w: 36, h: 24 };

export const SYMBOLS = {
  shelter:   { frame: 'square', stroke: [], solid: [], safe: ['M12 5 L19.5 18 L4.5 18 Z'] },
  wardens:   { frame: 'wide', stroke: ['M3 3 L33 21', 'M33 3 L3 21', 'M13 17 L23 17'], solid: ['M15 9 L21 9 L21 15 L15 15 Z'] },
  longwatch: { frame: 'wide', stroke: ['M6 14 L27 14', 'M13 9 L13 14', 'M9 14 L9 18'], solid: ['M27 11 L31 11 L31 17 L27 17 Z'] },
  hotbox:    { frame: 'square', stroke: ['M6 10 L18 10 L18 19 L6 19 Z', 'M12 10 L12 4'], solid: ['M10 3 L14 3 L14 6 L10 6 Z'] },
  mortar:    { frame: 'wide', stroke: ['M18 18 L18 6', 'M13 11 L18 6 L23 11', 'M11 19 L25 19'], solid: [] },
  mines:     { frame: 'square', stroke: ['M4 17 L20 17', 'M6 17 L6 11', 'M18 17 L18 11'], solid: ['M10 10 L14 10 L14 17 L10 17 Z'] },
  charge:    { frame: 'square', stroke: ['M14 12 L18 12 L16 8 L20 8'], solid: ['M5 9 L13 9 L13 17 L5 17 Z'] },
  barricade: { frame: 'square', stroke: ['M5 7 L5 18', 'M19 7 L19 18'], solid: ['M5 10 L19 10 L19 14 L5 14 Z'] },
  gate:      { frame: 'square', stroke: ['M4 7 L4 18', 'M20 7 L20 18', 'M4 12 L10 12', 'M14 12 L20 12'], solid: [] },
  lowpass:   { frame: 'callin', stroke: ['M18 6 L18 20', 'M7 12 L29 12', 'M14 19 L22 19'], solid: ['M16.5 4 L19.5 4 L19.5 7 L16.5 7 Z'] },
  rotor:     { frame: 'callin', stroke: ['M8 7 L28 19', 'M28 7 L8 19', 'M18 13 L18 21'], solid: [] },
  drop:      { frame: 'callin', stroke: ['M8 11 L18 6 L28 11', 'M8 11 L18 18', 'M28 11 L18 18'], solid: ['M16.5 18 L19.5 18 L19.5 21 L16.5 21 Z'] },
  lance:     { frame: 'callin', stroke: ['M5 13 L26 13', 'M5 9 L9 13 L5 17'], solid: ['M26 9 L32 13 L26 17 Z'] },
  blanket:   { frame: 'callin', stroke: ['M5 9 L10 7 L15 9 L20 7 L25 9 L30 7', 'M5 14 L10 12 L15 14 L20 12 L25 14 L30 12', 'M5 19 L10 17 L15 19 L20 17 L25 19 L30 17'], solid: [] },
  tincan:    { frame: 'callin', stroke: ['M9 8 L27 8 L27 19 L9 19 Z', 'M18 13 L31 13'], solid: ['M15 11 L21 11 L21 16 L15 16 Z'] },
  corridor:  { frame: 'square', stroke: ['M4 17 L12 9 L20 9', 'M16 5 L20 9 L16 13'], solid: [], safeStroke: true },
  hold:      { frame: 'square', stroke: ['M8 20 L8 4'], solid: [], safe: ['M8 4 L18 7.5 L8 11 Z'] },
  speedPause:{ frame: 'none', stroke: [], solid: ['M7 5 L10 5 L10 19 L7 19 Z', 'M14 5 L17 5 L17 19 L14 19 Z'] },
  speedPlay: { frame: 'none', stroke: [], solid: ['M7 5 L18 12 L7 19 Z'] },
  undo:      { frame: 'none', stroke: ['M9 6 L4 11 L9 16', 'M4 11 L15 11 L19 15 L19 19'], solid: [] },
  redo:      { frame: 'none', stroke: ['M15 6 L20 11 L15 16', 'M20 11 L9 11 L5 15 L5 19'], solid: [] },
  close:     { frame: 'none', stroke: ['M6 6 L18 18', 'M18 6 L6 18'], solid: [] },
  menu:      { frame: 'none', stroke: ['M4 7 L20 7', 'M4 12 L20 12', 'M4 17 L14 17'], solid: [] },
  case:      { frame: 'none', stroke: [], solid: [], infection: true },
};

const frameSize = f => (f === 'square' || f === 'none' ? SQ : WIDE);
const pathCache = new Map();
const P2D = s => {
  let p = pathCache.get(s);
  if (!p) { p = new Path2D(s); pathCache.set(s, p); }
  return p;
};

// Draws a symbol centred on (x, y) with height `size` in the current transform's units.
export function drawSymbol(ctx, id, x, y, size, opts = {}) {
  const sym = SYMBOLS[id];
  if (!sym) return;
  const { w, h } = frameSize(sym.frame);
  const k = size / h;
  ctx.save();
  ctx.translate(x - (w * k) / 2, y - (h * k) / 2);
  ctx.scale(k, k);
  ctx.lineCap = 'square';
  ctx.lineJoin = 'miter';
  const ink = opts.ink || PAL.ink;
  if (sym.frame !== 'none') {
    if (opts.halo !== false) { ctx.fillStyle = PAL.paper; ctx.fillRect(-1.5, -1.5, w + 3, h + 3); }
    ctx.fillStyle = opts.fill || PAL.paper;
    ctx.fillRect(1, 1, w - 2, h - 2);
    if (opts.hatch) hatchRect(ctx, 1, 1, w - 2, h - 2, PAL.graphite);
    ctx.strokeStyle = ink; ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, w - 2, h - 2);
    if (sym.frame === 'callin') { ctx.beginPath(); ctx.moveTo(1, 4.5); ctx.lineTo(w - 1, 4.5); ctx.stroke(); }
    if (opts.owner === 1) { ctx.lineWidth = 1.2; ctx.strokeRect(4, 4, w - 8, h - 8); }
  }
  ctx.strokeStyle = ink; ctx.lineWidth = 2;
  for (const s of sym.stroke) { if (sym.safeStroke) ctx.strokeStyle = PAL.safe; ctx.stroke(P2D(s)); }
  ctx.fillStyle = ink;
  for (const s of sym.solid) ctx.fill(P2D(s));
  if (sym.safe) { ctx.fillStyle = PAL.safe; for (const s of sym.safe) ctx.fill(P2D(s)); }
  ctx.restore();
}

function hatchRect(ctx, x, y, w, h, color) {
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.beginPath();
  for (let k = -h; k < w; k += 3.5) { ctx.moveTo(x + k, y + h); ctx.lineTo(x + k + h, y); }
  ctx.strokeStyle = color; ctx.lineWidth = 0.8; ctx.stroke();
  ctx.restore();
}

// Same symbol as an SVG string for DOM buttons. Colours come from CSS custom properties so the
// colour-blind palette applies without regenerating markup.
export function symbolSVG(id, { owner = 0, cls = '' } = {}) {
  const sym = SYMBOLS[id];
  if (!sym) return '';
  const { w, h } = frameSize(sym.frame);
  const parts = [];
  if (sym.frame !== 'none') {
    parts.push(`<rect x="1" y="1" width="${w - 2}" height="${h - 2}" fill="var(--sym-fill, var(--paper))" stroke="currentColor" stroke-width="2"/>`);
    if (sym.frame === 'callin') parts.push(`<path d="M1 4.5 L${w - 1} 4.5" stroke="currentColor" stroke-width="2"/>`);
    if (owner === 1) parts.push(`<rect x="4" y="4" width="${w - 8}" height="${h - 8}" fill="none" stroke="currentColor" stroke-width="1.2"/>`);
  }
  for (const s of sym.stroke) parts.push(`<path d="${s}" fill="none" stroke="${sym.safeStroke ? 'var(--safe)' : 'currentColor'}" stroke-width="2" stroke-linecap="square" stroke-linejoin="miter"/>`);
  for (const s of sym.solid) parts.push(`<path d="${s}" fill="currentColor"/>`);
  for (const s of sym.safe || []) parts.push(`<path d="${s}" fill="var(--safe)"/>`);
  return `<svg class="sym ${cls}" viewBox="-1.5 -1.5 ${w + 3} ${h + 3}" width="${w + 3}" height="${h + 3}" aria-hidden="true" focusable="false">${parts.join('')}</svg>`;
}

export function symbolAspect(id) {
  const { w, h } = frameSize(SYMBOLS[id]?.frame);
  return w / h;
}
