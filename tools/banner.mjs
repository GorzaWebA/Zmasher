// Builds docs/banner.svg from a real generated city, drawn with the same casing rules as the game.
// Fonts are embedded as data URIs so the banner renders on GitHub without network fonts.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { generateCity } from '../src/map/citygen.js';
import { SYMBOLS } from '../src/render/symbols.js';

const root = new URL('../', import.meta.url).pathname;
const W = 1280,
  H = 380;
const PAL = {
  paper: '#E9E2CF',
  paper2: '#D8CFB7',
  ink: '#1D1B18',
  graphite: '#6E685B',
  water: '#A9B7B5',
  infection: '#C2321F',
  safe: '#1F4C97',
};
const font = f => readFileSync(root + 'assets/fonts/' + f).toString('base64');

const map = generateCity({ seed: 'Lissau-on-Wend', style: 'river', w: 1100, h: 780 });
const ox = 560 - map.core.x * 1.05 + 260,
  oy = H / 2 - map.core.y * 1.05;
const T = (x, y) => [(x * 1.05 + ox).toFixed(1), (y * 1.05 + oy).toFixed(1)];
const path = pts => {
  let d = '';
  for (let i = 0; i < pts.length; i += 2) {
    const [x, y] = T(pts[i], pts[i + 1]);
    d += (i ? 'L' : 'M') + x + ' ' + y;
  }
  return d;
};
const CAS = { arterial: 3.6, ring: 3.4, main: 2.8, street: 2.2, quay: 2.4 };

const roads = map.roads.filter(r => r.kind !== 'bridge' && r.kind !== 'pier');
const casing = roads.map(r => `<path d="${path(r.pts)}" stroke-width="${((r.w + (CAS[r.kind] || 2.2)) * 1.05).toFixed(1)}"/>`).join('');
const fill = roads.map(r => `<path d="${path(r.pts)}" stroke-width="${(r.w * 1.05).toFixed(1)}"/>`).join('');
const rivers = map.rivers
  .map(
    r =>
      `<path d="${path(r.pts)}" stroke="${PAL.ink}" stroke-width="${(r.w * 1.05 + 1.2).toFixed(1)}"/><path d="${path(r.pts)}" stroke="${PAL.water}" stroke-width="${(r.w * 1.05).toFixed(1)}"/><path d="${path(r.pts)}" stroke="rgba(29,27,24,.28)" stroke-width="${(r.w * 1.05 - 6).toFixed(1)}"/><path d="${path(r.pts)}" stroke="${PAL.water}" stroke-width="${(r.w * 1.05 - 7.2).toFixed(1)}"/>`,
  )
  .join('');
const bridges = map.roads
  .filter(r => r.kind === 'bridge')
  .map(
    r =>
      `<path d="${path(r.pts)}" stroke="${PAL.ink}" stroke-width="${(r.w * 1.05 + 3.6).toFixed(1)}" stroke-linecap="butt"/><path d="${path(r.pts)}" stroke="${PAL.paper}" stroke-width="${(r.w * 1.05).toFixed(1)}" stroke-linecap="butt"/>`,
  )
  .join('');
const marks = (map.landmarks || [])
  .filter(l => l.kind !== 'gasometer')
  .map(l => `<path d="${path(l.pts)}Z" fill="${PAL.ink}"/>`)
  .join('');

const sym = (id, x, y, s) => {
  const S = SYMBOLS[id],
    w = S.frame === 'square' ? 24 : 36,
    k = s / 24;
  const parts = [`<rect x="1" y="1" width="${w - 2}" height="22" fill="${PAL.paper}" stroke="${PAL.ink}" stroke-width="2"/>`];
  if (S.frame === 'callin') parts.push(`<path d="M1 4.5L${w - 1} 4.5" stroke="${PAL.ink}" stroke-width="2"/>`);
  for (const d of S.stroke) parts.push(`<path d="${d}" fill="none" stroke="${PAL.ink}" stroke-width="2" stroke-linecap="square"/>`);
  for (const d of S.solid) parts.push(`<path d="${d}" fill="${PAL.ink}"/>`);
  for (const d of S.safe || []) parts.push(`<path d="${d}" fill="${PAL.safe}"/>`);
  return `<g transform="translate(${(x - (w * k) / 2).toFixed(1)} ${(y - s / 2).toFixed(1)}) scale(${k})">${parts.join('')}</g>`;
};

const [cx, cy] = T(map.core.x, map.core.y).map(Number);
const site = [cx + 250, cy - 90];
const ticks = [];
for (let x = 40, k = 0; x < W - 40; x += 110, k++)
  ticks.push(
    `<path d="M${x} 22V30M${x} ${H - 22}V${H - 30}" stroke="${PAL.ink}"/><text x="${x + 55}" y="18" class="ref">${String.fromCharCode(65 + k)}</text>`,
  );

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Zmasher: Municipal Outbreak Procedure">
<style>
@font-face{font-family:BS;src:url(data:font/woff2;base64,${font('big-shoulders-stencil-display-latin-800-normal.woff2')}) format('woff2');font-weight:800}
@font-face{font-family:OP;src:url(data:font/woff2;base64,${font('overpass-latin-700-normal.woff2')}) format('woff2');font-weight:700}
@font-face{font-family:CP;src:url(data:font/woff2;base64,${font('courier-prime-latin-400-normal.woff2')}) format('woff2')}
.ref{font:700 10px OP,sans-serif;fill:${PAL.graphite};text-anchor:middle}
</style>
<defs><clipPath id="sheet"><rect x="30" y="30" width="${W - 60}" height="${H - 60}"/></clipPath>
<pattern id="hatch" width="4" height="4" patternUnits="userSpaceOnUse"><path d="M-1 3L1 5M0 0L4 4M3 -1L5 1" stroke="${PAL.graphite}" stroke-opacity=".55" stroke-width=".7"/></pattern>
<pattern id="red" width="5" height="5" patternUnits="userSpaceOnUse"><path d="M0 5L5 0M-1 1L1 -1M4 6L6 4" stroke="${PAL.infection}" stroke-width="1.4"/></pattern></defs>
<rect width="${W}" height="${H}" fill="#2a2724"/>
<rect x="8" y="8" width="${W - 16}" height="${H - 16}" fill="${PAL.paper}"/>
<g clip-path="url(#sheet)">
<rect x="30" y="30" width="${W - 60}" height="${H - 60}" fill="${PAL.paper2}"/><rect x="30" y="30" width="${W - 60}" height="${H - 60}" fill="url(#hatch)"/>
<g fill="none" stroke-linecap="round" stroke-linejoin="round">${rivers}<g stroke="${PAL.ink}">${casing}</g><g stroke="${PAL.paper}">${fill}</g>${bridges}</g>${marks}
<circle cx="${site[0]}" cy="${site[1]}" r="46" fill="url(#red)" opacity=".85"/>
<circle cx="${site[0]}" cy="${site[1]}" r="12" fill="none" stroke="${PAL.infection}" stroke-width="2.5"/><circle cx="${site[0]}" cy="${site[1]}" r="21" fill="none" stroke="${PAL.infection}" stroke-width="2.5"/><circle cx="${site[0]}" cy="${site[1]}" r="4.5" fill="${PAL.infection}"/>
${sym('shelter', cx + 40, cy + 30, 30)}${sym('wardens', cx + 150, cy - 40, 30)}${sym('longwatch', cx - 120, cy + 70, 30)}${sym('barricade', cx + 330, cy + 10, 30)}
</g>
<rect x="30" y="30" width="${W - 60}" height="${H - 60}" fill="none" stroke="${PAL.ink}" stroke-width="2.5"/>
${ticks.join('')}
<rect x="52" y="52" width="430" height="${H - 104}" fill="${PAL.paper}" stroke="${PAL.ink}" stroke-width="2"/><rect x="52" y="52" width="9" height="${H - 104}" fill="${PAL.ink}"/>
<text x="84" y="88" style="font:700 12px OP,sans-serif;letter-spacing:.08em" fill="${PAL.graphite}">FORM ZM-83 · REVISED 1983</text>
<text x="80" y="188" style="font:800 112px BS,sans-serif" fill="${PAL.ink}">ZMASHER</text>
<text x="84" y="226" style="font:700 21px OP,sans-serif" fill="${PAL.ink}">Municipal Outbreak Procedure</text>
<text x="84" y="266" style="font:400 15px CP,monospace" fill="${PAL.ink}">One allocation. One city plan. One night.</text>
<text x="84" y="288" style="font:400 15px CP,monospace" fill="${PAL.ink}">Count the living, not the shots fired.</text>
<text x="${site[0] + 30}" y="${site[1] - 30}" style="font:700 13px CP,monospace" fill="${PAL.infection}">9 CASES</text>
</svg>
`;
mkdirSync(root + 'docs', { recursive: true });
writeFileSync(root + 'docs/banner.svg', svg);
console.log('docs/banner.svg', (svg.length / 1024).toFixed(0) + ' KB');
