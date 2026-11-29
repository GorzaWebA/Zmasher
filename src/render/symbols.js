import { PAL } from './palette.js';

// One symbol system for the whole game (DESIGN.md section 4). Glyphs are SVG path data on a 24-unit
// tall grid so the same strings render through Path2D on the canvas and as inline SVG in the DOM.
// Frames: square (structure), wide (crewed unit), callin (wide + doubled top rule).

const SQ = { w: 24, h: 24 };
const WIDE = { w: 36, h: 24 };

// Rule: every framed symbol has exactly one solid part (the dangerous end, or the occupant).
const ring = (x, y, r) => `M${x - r} ${y} A${r} ${r} 0 1 0 ${x + r} ${y} A${r} ${r} 0 1 0 ${x - r} ${y}`;
const oct = (cx, cy, r) => {
  let d = '';
  for (let k = 0; k < 8; k++) {
    const a = Math.PI / 8 + (k * Math.PI) / 4;
    d += (k ? 'L' : 'M') + (cx + Math.cos(a) * r).toFixed(1) + ' ' + (cy + Math.sin(a) * r).toFixed(1) + ' ';
  }
  return d + 'Z';
};

export const SYMBOLS = {
  shelter: { frame: 'square', stroke: [], solid: [], safe: ['M12 5 L19.5 18 L4.5 18 Z'] },
  wardens: {
    frame: 'wide',
    stroke: ['M6 20 L6 12 L13 6 L20 12 L20 20 Z', 'M20 14 L29 14'],
    solid: ['M28.5 11.5 L32.5 11.5 L32.5 16.5 L28.5 16.5 Z'],
  },
  longwatch: {
    frame: 'wide',
    stroke: ['M5 14 L27 14', 'M11 9 L19 9 L19 12 L11 12 Z', 'M6 14 L6 18'],
    solid: ['M27 12 L32 12 L32 16 L27 16 Z'],
  },
  hotbox: { frame: 'square', stroke: ['M5 10 L19 10 L19 19 L5 19 Z', 'M12 10 L12 5'], solid: ['M10 2.5 L14 2.5 L14 5.5 L10 5.5 Z'] },
  mortar: { frame: 'wide', stroke: ['M15 19 L21 8', 'M18.5 13 L24 19', 'M10 19 L26 19'], solid: ['M19.5 4 L23.5 4 L23.5 8 L19.5 8 Z'] },
  mines: { frame: 'square', stroke: ['M3 17 L21 17', 'M6 17 L6 12', 'M18 17 L18 12'], solid: ['M10 11 L14 11 L14 17 L10 17 Z'] },
  charge: { frame: 'square', stroke: ['M12 13 L16 13 L14 8 L20 8'], solid: ['M4 9 L12 9 L12 17 L4 17 Z'] },
  barricade: { frame: 'square', stroke: ['M5 7 L5 18', 'M19 7 L19 18'], solid: ['M5 10 L19 10 L19 14 L5 14 Z'] },
  gate: {
    frame: 'square',
    stroke: ['M3 5 L3 20', 'M21 5 L21 20', 'M3 8 L10 8 L10 17 L3 17', 'M21 8 L14 8 L14 17 L21 17'],
    solid: ['M10.5 11 L13.5 11 L13.5 14 L10.5 14 Z'],
  },
  lowpass: {
    frame: 'callin',
    stroke: ['M18 9 L18 21', 'M6 16 L18 11 L30 16', 'M14 21 L18 19 L22 21'],
    solid: ['M16.5 6 L19.5 6 L19.5 9 L16.5 9 Z'],
  },
  rotor: { frame: 'callin', stroke: [oct(15, 14, 7), 'M22 14 L33 14'], solid: ['M13 12 L17 12 L17 16 L13 16 Z'] },
  drop: {
    frame: 'callin',
    stroke: ['M8 14 L10 10 L14 7.5 L18 7 L22 7.5 L26 10 L28 14 Z', 'M8 14 L18 19 L28 14'],
    solid: ['M16.5 19 L19.5 19 L19.5 22 L16.5 22 Z'],
  },
  lance: { frame: 'callin', stroke: ['M5 14 L26 14', 'M5 10 L9 14 L5 18'], solid: ['M26 10 L32 14 L26 18 Z'] },
  blanket: {
    frame: 'callin',
    stroke: [
      'M11 9 L15 7.5 L19 9 L23 7.5 L27 9 L31 7.5',
      'M11 14 L15 12.5 L19 14 L23 12.5 L27 14 L31 12.5',
      'M11 19 L15 17.5 L19 19 L23 17.5 L27 19 L31 17.5',
    ],
    solid: ['M4 9 L8 9 L8 19 L4 19 Z'],
  },
  tincan: { frame: 'callin', stroke: ['M8 8 L26 8 L26 20 L8 20 Z', 'M17 14 L32 14'], solid: ['M14 11 L20 11 L20 17 L14 17 Z'] },
  corridor: {
    frame: 'square',
    stroke: ['M3 20 L7 16', 'M9.5 13.5 L13 10', 'M15.5 7.5 L17 6'],
    solid: [],
    safe: ['M21 3 L20 11 L13 4 Z'],
    safeStroke: true,
  },
  hold: { frame: 'square', stroke: ['M12 9 L12 21', ring(6, 17, 2.2), ring(18, 17, 2.2)], solid: [], safe: ['M8 3 L16 3 L16 9 L8 9 Z'] },
  speedPause: { frame: 'none', stroke: [], solid: ['M7 5 L10 5 L10 19 L7 19 Z', 'M14 5 L17 5 L17 19 L14 19 Z'] },
  speedPlay: { frame: 'none', stroke: [], solid: ['M7 5 L18 12 L7 19 Z'] },
  undo: { frame: 'none', stroke: ['M9 6 L4 11 L9 16', 'M4 11 L15 11 L19 15 L19 19'], solid: [] },
  redo: { frame: 'none', stroke: ['M15 6 L20 11 L15 16', 'M20 11 L9 11 L5 15 L5 19'], solid: [] },
  close: { frame: 'none', stroke: ['M6 6 L18 18', 'M18 6 L6 18'], solid: [] },
  menu: { frame: 'none', stroke: ['M5 4 L19 4 L19 20 L5 20 Z', 'M9 4 L9 20', 'M12 9 L16 9', 'M12 13 L16 13'], solid: [] },
};

const frameSize = f => (f === 'square' || f === 'none' ? SQ : WIDE);
const pathCache = new Map();
const P2D = s => {
  let p = pathCache.get(s);
  if (!p) {
    p = new Path2D(s);
    pathCache.set(s, p);
  }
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
    if (opts.halo !== false) {
      ctx.fillStyle = PAL.paper;
      ctx.fillRect(-1.5, -1.5, w + 3, h + 3);
    }
    ctx.fillStyle = opts.fill || PAL.paper;
    ctx.fillRect(1, 1, w - 2, h - 2);
    if (opts.hatch) hatchRect(ctx, 1, 1, w - 2, h - 2, PAL.graphite);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, w - 2, h - 2);
    if (sym.frame === 'callin') {
      ctx.beginPath();
      ctx.moveTo(1, 4.5);
      ctx.lineTo(w - 1, 4.5);
      ctx.stroke();
    }
    if (opts.owner === 1) {
      ctx.lineWidth = 1.2;
      ctx.strokeRect(4, 4, w - 8, h - 8);
    }
  }
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2;
  for (const s of sym.stroke) {
    if (sym.safeStroke) ctx.strokeStyle = PAL.safe;
    ctx.stroke(P2D(s));
  }
  ctx.fillStyle = ink;
  for (const s of sym.solid) ctx.fill(P2D(s));
  if (sym.safe) {
    ctx.fillStyle = PAL.safe;
    for (const s of sym.safe) ctx.fill(P2D(s));
  }
  ctx.restore();
}

function hatchRect(ctx, x, y, w, h, color) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.beginPath();
  for (let k = -h; k < w; k += 3.5) {
    ctx.moveTo(x + k, y + h);
    ctx.lineTo(x + k + h, y);
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = 0.8;
  ctx.stroke();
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
    parts.push(
      `<rect x="1" y="1" width="${w - 2}" height="${h - 2}" fill="var(--sym-fill, var(--paper))" stroke="currentColor" stroke-width="2"/>`,
    );
    if (sym.frame === 'callin') parts.push(`<path d="M1 4.5 L${w - 1} 4.5" stroke="currentColor" stroke-width="2"/>`);
    if (owner === 1)
      parts.push(`<rect x="4" y="4" width="${w - 8}" height="${h - 8}" fill="none" stroke="currentColor" stroke-width="1.2"/>`);
  }
  for (const s of sym.stroke)
    parts.push(
      `<path d="${s}" fill="none" stroke="${sym.safeStroke ? 'var(--safe)' : 'currentColor'}" stroke-width="2" stroke-linecap="square" stroke-linejoin="miter"/>`,
    );
  for (const s of sym.solid) parts.push(`<path d="${s}" fill="currentColor"/>`);
  for (const s of sym.safe || []) parts.push(`<path d="${s}" fill="var(--safe)"/>`);
  return `<svg class="sym ${cls}" viewBox="-1.5 -1.5 ${w + 3} ${h + 3}" width="${w + 3}" height="${h + 3}" aria-hidden="true" focusable="false">${parts.join('')}</svg>`;
}

export function symbolAspect(id) {
  const { w, h } = frameSize(SYMBOLS[id]?.frame);
  return w / h;
}
