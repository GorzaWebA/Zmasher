// Pre-release checks: the service worker shell lists every file, the game boots offline from a subfolder,
// no console errors on a full pass, and frame rate on the busiest city (desktop, and a 4x-throttled phone).
// Usage: node tools/ship-check.mjs [base-url]. Needs the dev server. Writes notes/ship-check.txt.
import { chromium } from 'playwright';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';

const base = process.argv[2] || 'http://localhost:8123/Zmasher/';
const root = new URL('../', import.meta.url).pathname;
const lines = [];
const log = s => {
  console.log(s);
  lines.push(s);
};

const walk = d => readdirSync(root + d).flatMap(f => (statSync(root + d + '/' + f).isDirectory() ? walk(d + '/' + f) : [d + '/' + f]));
const shell = [...readFileSync(root + 'sw.js', 'utf8').matchAll(/^\s+'([^']+)',$/gm)].map(m => m[1]);
const needed = [...walk('src'), 'css/main.css', ...walk('assets/fonts').filter(f => f.endsWith('.woff2') || f.endsWith('.css'))];
const missing = needed.filter(f => !shell.includes(f));
const stale = shell.filter(f => f !== './' && !statSync(root + f, { throwIfNoEntry: false }));
log(
  `shell: ${shell.length} entries, ${missing.length ? 'MISSING ' + missing.join(', ') : 'nothing missing'}, ${stale.length ? 'STALE ' + stale.join(', ') : 'nothing stale'}`,
);

const browser = await chromium.launch();

{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await page.goto(base);
  await page.waitForFunction(() => !document.getElementById('boot'), null, { timeout: 15000 });
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 10000 });
  await ctx.setOffline(true);
  await page.reload();
  const booted = await page
    .waitForFunction(() => !document.getElementById('boot') && document.querySelector('.cover'), null, { timeout: 15000 })
    .then(() => true)
    .catch(() => false);
  let played = false;
  if (booted) {
    await page.evaluate(() => window.zmasher.openCity(0));
    await page.waitForTimeout(1500);
    played = await page.evaluate(() => !!window.zmasher.session?.map);
  }
  log(`offline from ${new URL(base).pathname}: ${booted ? 'boots' : 'DOES NOT BOOT'}, ${played ? 'city opens' : 'CITY DOES NOT OPEN'}`);
  log(`offline console errors: ${errors.length ? errors.join(' | ') : 'none'}`);
  await ctx.close();
}

async function measure(label, ctxOpts, throttle) {
  const ctx = await browser.newContext(ctxOpts);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await page.goto(base + '?debug');
  await page.waitForFunction(() => !document.getElementById('boot'), null, { timeout: 15000 });
  await page.evaluate(() => window.zmasher.openCity(5));
  await page.waitForTimeout(800);
  await page.evaluate(() => window.zmasher.debugPlan('sensible', 1));
  await page.evaluate(() => window.zmasher.screen.go());
  await page.evaluate(() => window.zmasher.debugAdvance(6, false));
  if (throttle) {
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle });
  }
  const result = await page.evaluate(
    () =>
      new Promise(done => {
        const z = window.zmasher;
        z.screen.setSpeed(2);
        const sim = z.session.sim;
        let alive = 0;
        for (let i = 0; i < sim.n; i++) if (sim.kind[i] <= 2) alive++;
        const times = [];
        const t0 = performance.now();
        const step = t => {
          times.push(t);
          if (t - t0 < 6000) requestAnimationFrame(step);
          else {
            const gaps = times
              .slice(1)
              .map((t, i) => t - times[i])
              .sort((a, b) => a - b);
            done({
              entities: alive,
              fps: (times.length - 1) / ((times.at(-1) - times[0]) / 1000),
              p95: gaps[Math.floor(gaps.length * 0.95)],
            });
          }
        };
        requestAnimationFrame(step);
      }),
  );
  log(
    `${label}: ${result.entities} moving people and cases, ${result.fps.toFixed(1)} fps average, 95th percentile frame ${result.p95.toFixed(1)} ms${errors.length ? ', ERRORS ' + errors.join(' | ') : ''}`,
  );
  await ctx.close();
}

await measure('desktop 1440x900, Greater Wendmouth at 1x', { viewport: { width: 1440, height: 900 } });
await measure(
  'phone 390x844 at 2x density, 4x CPU throttle, Greater Wendmouth at 1x',
  { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  4,
);
await browser.close();
writeFileSync(root + 'notes/ship-check.txt', `Zmasher ship check, ${new Date().toISOString().slice(0, 16)}\n\n${lines.join('\n')}\n`);
