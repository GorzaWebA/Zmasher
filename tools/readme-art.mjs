// Renders the README's decorations from dev/readme-art.html with the game's own fonts, symbols and map
// drawing: docs/readme/play.png, stamps.png, county.jpg, watch.png, legend.png. Needs the dev server.
// Usage: node tools/readme-art.mjs [base-url]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const base = process.argv[2] || 'http://localhost:8123/Zmasher/';
const out = new URL('../docs/readme/', import.meta.url).pathname;
mkdirSync(out, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 960, height: 900 }, deviceScaleFactor: 2 });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => m.type() === 'error' && errors.push(m.text()));
await page.goto(base + 'dev/readme-art.html');
await page.waitForFunction(() => document.title === 'ready', null, { timeout: 30000 });
await page.waitForTimeout(300);
for (const [id, file] of [
  ['play', 'play.png'],
  ['stamps', 'stamps.png'],
  ['county', 'county.jpg'],
  ['watch', 'watch.png'],
  ['legend', 'legend.png'],
]) {
  const opts = file.endsWith('.jpg') ? { type: 'jpeg', quality: 86 } : { type: 'png' };
  await page.locator('#' + id).screenshot({ path: out + file, ...opts });
  console.log('docs/readme/' + file);
}
await browser.close();
if (errors.length) {
  console.log(errors.join('\n'));
  process.exit(1);
}
