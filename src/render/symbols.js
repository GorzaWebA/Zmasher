import { PAL } from './palette.js';

// One symbol system for the whole game (DESIGN.md section 4). Glyphs are SVG path data on a 24-unit
// tall grid so the same strings render through Path2D on the canvas and as inline SVG in the DOM.
// Frames: square (structure), wide (crewed unit), callin (wide + doubled top rule).

const SQ = { w: 24, h: 24 };
const WIDE = { w: 36, h: 24 };

// Each glyph is a silhouette of the thing, readable at 16px without its frame. Ink weight sits where the
// thing is heavy: a helmet, a rifle stock, a mortar tube, a fuselage. Round things are drawn round.
const ring = (x, y, r) => `M${x - r} ${y} A${r} ${r} 0 1 0 ${x + r} ${y} A${r} ${r} 0 1 0 ${x - r} ${y}`;
const disc = (x, y, r) => ring(x, y, r) + ' Z';

export const SYMBOLS = {
  shelter: { frame: 'square', stroke: [], solid: [], safe: ['M12 5 L19.5 18 L4.5 18 Z'] },
  // A warden's tin hat over a rifle rest.
  wardens: {
    frame: 'wide',
    stroke: ['M5 17 L31 17', 'M22 13.5 L32 10'],
    solid: ['M9 15 C9 6.5 25 6.5 25 15 Z'],
  },
  // A scoped rifle: the stock carries the weight, the barrel runs to the frame.
  longwatch: {
    frame: 'wide',
    stroke: ['M12 14 L33 14', 'M15 8.5 L23 8.5 L23 11.5 L15 11.5 Z'],
    solid: ['M3.5 12 L13 12 L13 15.5 L7 19 L3.5 19 Z'],
  },
  // A squat pillbox with a firing slit and the barrel through it.
  hotbox: {
    frame: 'square',
    stroke: ['M14 12.5 L21 9'],
    solid: ['M3.5 19.5 L3.5 14 C3.5 7.5 17 7.5 17 14 L17 19.5 Z'],
    paper: ['M6.5 13 L14 13'],
  },
  // A tube on a baseplate and bipod.
  mortar: {
    frame: 'wide',
    stroke: ['M9 19.5 L22 19.5', 'M21 12 L26 19.5'],
    solid: ['M13.2 18.6 L21.3 4.4 L24.3 6.1 L16.2 20.3 Z'],
  },
  // Three disc mines along a strip of road.
  mines: { frame: 'square', stroke: ['M3 17 L21 17'], solid: [disc(6.5, 12, 2.6), disc(12, 12, 2.6), disc(17.5, 12, 2.6)] },
  // A block of explosive, its wire, and the plunger.
  charge: { frame: 'square', stroke: ['M11 14 C15 14 14 8 18 8', 'M15.5 4.5 L21 4.5', 'M18.2 4.5 L18.2 8'], solid: ['M3 10 L11 10 L11 18 L3 18 Z'] },
  // A landing pad: the painted ring and the letter every pilot looks for, in the colour of safety.
  evac: {
    frame: 'square',
    stroke: [ring(12, 12, 8.2)],
    solid: [],
    safe: ['M8 7 L10.6 7 L10.6 17 L8 17 Z', 'M13.4 7 L16 7 L16 17 L13.4 17 Z', 'M10.6 10.8 L13.4 10.8 L13.4 13.2 L10.6 13.2 Z'],
  },
  // A loudspeaker horn on a pole, two rings of sound coming off it.
  decoy: {
    frame: 'square',
    stroke: ['M6 11.5 L6 20.5', 'M3 20.5 L9 20.5', 'M17.2 6.8 C19 8.4 19 10.6 17.2 12.2', 'M19.6 4.4 C23 7.4 23 11.6 19.6 14.6'],
    solid: ['M3.5 7.5 L7.5 7.5 L14.5 3.5 L14.5 15.5 L7.5 11.5 L3.5 11.5 Z'],
  },
  // A trestle: heavy top bar, splayed legs.
  barricade: { frame: 'square', stroke: ['M7 12 L4.5 20', 'M7 12 L9.5 20', 'M17 12 L14.5 20', 'M17 12 L19.5 20'], solid: ['M3 8 L21 8 L21 12 L3 12 Z'] },
  // A field gate: one heavy hanging post, two rails and a brace.
  gate: { frame: 'square', stroke: ['M6 8 L21 8', 'M6 17 L21 17', 'M6 17 L21 8', 'M21 6 L21 19'], solid: ['M3 4.5 L6.5 4.5 L6.5 20.5 L3 20.5 Z'] },
  // A bomber seen from below: the fuselage is the weight, wings swept back.
  lowpass: {
    frame: 'callin',
    stroke: ['M5 15 L18 10 L31 15', 'M13 20 L18 18.5 L23 20'],
    solid: ['M16.6 4.5 L19.4 4.5 L19.4 20.5 L16.6 20.5 Z'],
  },
  // A helicopter in profile: round cabin, boom, tail rotor, main rotor.
  rotor: {
    frame: 'callin',
    stroke: ['M18 14.5 L31 13.5', 'M31 10.5 L31 16.5', 'M5 6.5 L25 6.5', 'M14 6.5 L14 10'],
    solid: [disc(13.5, 14.5, 5)],
  },
  // An open canopy over its rigging lines and a small load.
  drop: {
    frame: 'callin',
    stroke: ['M8 12 L18 19', 'M28 12 L18 19', 'M18 12 L18 19', 'M16 19 L20 19 L20 21.5 L16 21.5 Z'],
    solid: ['M7.5 12.5 C8.5 3.5 27.5 3.5 28.5 12.5 C25 10.5 22 10.5 18 12 C14 10.5 11 10.5 7.5 12.5 Z'],
  },
  // A missile: outline body and nose, solid tail fins.
  lance: {
    frame: 'callin',
    stroke: ['M8 12 L26 12 L32 14 L26 16 L8 16 Z'],
    solid: ['M3.5 6.5 L11 12 L7 12 Z', 'M3.5 21.5 L11 16 L7 16 Z'],
  },
  // A gas cloud with its drift lines.
  blanket: {
    frame: 'callin',
    stroke: ['M6 20 L14 20', 'M17 20 L30 20'],
    solid: [
      'M7 16.5 C3.5 16.5 3.5 11 7.5 11 C8 6.5 14 5.5 16 9 C18 5 25.5 5.5 25.5 10.5 C30.5 10 31.5 16.5 27 16.5 Z',
    ],
  },
  // An armoured car in profile: hull, turret, gun, three road wheels.
  tincan: {
    frame: 'callin',
    stroke: [ring(10, 18.5, 2.3), ring(18, 18.5, 2.3), ring(26, 18.5, 2.3), 'M21 9 L33 9'],
    solid: ['M4 16.5 L7 11 L28 11 L31 14 L31 16.5 Z', 'M13 7 L21 7 L21 11 L13 11 Z'],
  },
  // The outbreak: rings around a spot, in the infection colour.
  outbreak: { frame: 'none', danger: true, stroke: [ring(12, 12, 9.5), ring(12, 12, 5.5)], solid: [disc(12, 12, 2.4)] },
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

// Call-ins come from outside the plan, so their frame has its corners cut, like a cut-out pasted on.
const CUT = 4;
const framePath = (w, h, cut) =>
  cut
    ? `M${1 + CUT} 1 L${w - 1 - CUT} 1 L${w - 1} ${1 + CUT} L${w - 1} ${h - 1 - CUT} L${w - 1 - CUT} ${h - 1} L${1 + CUT} ${h - 1} L1 ${h - 1 - CUT} L1 ${1 + CUT} Z`
    : `M1 1 L${w - 1} 1 L${w - 1} ${h - 1} L1 ${h - 1} Z`;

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
    const frame = P2D(framePath(w, h, sym.frame === 'callin'));
    ctx.fillStyle = opts.fill || PAL.paper;
    ctx.fill(frame);
    if (opts.hatch) hatchRect(ctx, 1, 1, w - 2, h - 2, PAL.graphite);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.stroke(frame);
    if (opts.owner === 1) {
      ctx.lineWidth = 1.2;
      ctx.strokeRect(4, 4, w - 8, h - 8);
    }
  }
  const glyph = sym.danger ? PAL.infection : ink;
  ctx.strokeStyle = glyph;
  ctx.lineWidth = 2;
  for (const s of sym.stroke) {
    if (sym.safeStroke) ctx.strokeStyle = PAL.safe;
    ctx.stroke(P2D(s));
  }
  ctx.fillStyle = glyph;
  for (const s of sym.solid) ctx.fill(P2D(s));
  if (sym.paper) {
    ctx.strokeStyle = opts.fill || PAL.paper;
    ctx.lineWidth = 2;
    for (const s of sym.paper) ctx.stroke(P2D(s));
  }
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
      `<path d="${framePath(w, h, sym.frame === 'callin')}" fill="var(--sym-fill, var(--paper))" stroke="currentColor" stroke-width="2"/>`,
    );
    if (owner === 1)
      parts.push(`<rect x="4" y="4" width="${w - 8}" height="${h - 8}" fill="none" stroke="currentColor" stroke-width="1.2"/>`);
  }
  const glyph = sym.danger ? 'var(--infection)' : 'currentColor';
  for (const s of sym.stroke)
    parts.push(
      `<path d="${s}" fill="none" stroke="${sym.safeStroke ? 'var(--safe)' : glyph}" stroke-width="2" stroke-linecap="square" stroke-linejoin="miter"/>`,
    );
  for (const s of sym.solid) parts.push(`<path d="${s}" fill="${glyph}"/>`);
  for (const s of sym.paper || []) parts.push(`<path d="${s}" fill="none" stroke="var(--sym-fill, var(--paper))" stroke-width="2"/>`);
  for (const s of sym.safe || []) parts.push(`<path d="${s}" fill="var(--safe)"/>`);
  return `<svg class="sym ${cls}" viewBox="-1.5 -1.5 ${w + 3} ${h + 3}" width="${w + 3}" height="${h + 3}" aria-hidden="true" focusable="false">${parts.join('')}</svg>`;
}

export function symbolAspect(id) {
  const { w, h } = frameSize(SYMBOLS[id]?.frame);
  return w / h;
}
