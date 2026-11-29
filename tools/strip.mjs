// Lays real screenshots from a shots round side by side for the README: docs/screens-desktop.jpg, docs/screens-phone.jpg.
// Usage: node tools/strip.mjs <round>
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';

const round = process.argv[2] || '3';
const root = new URL('../', import.meta.url).pathname;
const dir = `${root}notes/shots/${round === 'final' ? 'final' : 'round-' + round}/`;
const src = f => `data:image/jpeg;base64,${readFileSync(dir + f).toString('base64')}`;

const STRIPS = [
  { out: 'screens-desktop.jpg', h: 420, shots: ['desktop-03-planning.jpg', 'desktop-06-outbreak-chaotic.jpg', 'desktop-10-results.jpg'] },
  {
    out: 'screens-phone.jpg',
    h: 560,
    shots: [
      'phone-portrait-15-first-night.jpg',
      'phone-portrait-05-outbreak-early.jpg',
      'phone-portrait-07-abilities.jpg',
      'phone-portrait-10-results.jpg',
      'phone-portrait-13-editor.jpg',
    ],
  },
];

const browser = await chromium.launch();
for (const s of STRIPS) {
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  await page.setContent(
    `<body style="margin:0;background:#2a2724;display:inline-flex;gap:10px;padding:10px">${s.shots
      .map(f => `<img src="${src(f)}" style="height:${s.h}px;display:block;outline:1px solid #1D1B18">`)
      .join('')}</body>`,
  );
  await page.waitForLoadState('load');
  const box = await page.evaluate(() => {
    const r = document.body.getBoundingClientRect();
    return { width: Math.ceil(r.width), height: Math.ceil(r.height) };
  });
  await page.setViewportSize(box);
  await page.screenshot({ path: `${root}docs/${s.out}`, type: 'jpeg', quality: 84, clip: { x: 0, y: 0, ...box } });
  console.log('docs/' + s.out, `${box.width}x${box.height}`);
}
await browser.close();
