// Screenshots of every required screen at three viewports, plus a frame sequence and a WebM of a run.
// Usage: node tools/shots.mjs <round> [base-url]. Needs the dev server (npm start).
import { chromium, webkit, firefox } from 'playwright';
import { mkdirSync, renameSync, readdirSync } from 'node:fs';

const round = process.argv[2] || '1';
const base = process.argv[3] || 'http://localhost:8123/Zmasher/?debug';
const out = new URL(`../notes/shots/${round === 'final' ? 'final' : 'round-' + round}/`, import.meta.url).pathname;
mkdirSync(out, { recursive: true });

const VIEWPORTS = [
  { name: 'desktop', viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
  { name: 'phone-portrait', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  { name: 'phone-landscape', viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
];
const problems = [];

async function shoot(page, vp, name) {
  await page.waitForTimeout(450);
  await page.screenshot({ path: `${out}${vp.name}-${name}.jpg`, type: 'jpeg', quality: 82 });
  const overflow = await page.evaluate(() => {
    const bad = [];
    for (const el of document.querySelectorAll('#ui *')) {
      const r = el.getBoundingClientRect();
      if (!r.width || getComputedStyle(el).position === 'fixed') continue;
      if (r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || r.left < -1) {
        if (el.closest('.tray-scroll, .sheet-body, .case-list, .log, .form-body')) continue;
        bad.push(
          `${el.tagName.toLowerCase()}.${[...el.classList].join('.')} ${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)}`,
        );
      }
      if (
        el.scrollWidth > el.clientWidth + 2 &&
        ['P', 'SPAN', 'B', 'H2', 'BUTTON'].includes(el.tagName) &&
        getComputedStyle(el).overflow !== 'visible'
      )
        bad.push(`text clipped: ${el.tagName} "${el.textContent.slice(0, 30)}"`);
    }
    const small = [...document.querySelectorAll('#ui button')]
      .filter(b => {
        const r = b.getBoundingClientRect();
        return r.width && (r.width < 36 || r.height < 36);
      })
      .map(
        b =>
          `small target "${(b.textContent || b.getAttribute('aria-label') || '').trim().slice(0, 20)}" ${Math.round(b.getBoundingClientRect().width)}x${Math.round(b.getBoundingClientRect().height)}`,
      );
    return [...bad.slice(0, 8), ...small.slice(0, 6)];
  });
  if (overflow.length) problems.push(`${vp.name}/${name}: ${overflow.join(' | ')}`);
}

async function run(browserType, vp, opts = {}) {
  const browser = await browserType.launch();
  const ctx = await browser.newContext({
    viewport: vp.viewport,
    deviceScaleFactor: vp.deviceScaleFactor,
    isMobile: vp.isMobile,
    hasTouch: vp.hasTouch,
    recordVideo: opts.video ? { dir: out + 'video/', size: vp.viewport } : undefined,
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(base);
  await page.waitForFunction(() => !document.getElementById('boot'), null, { timeout: 15000 });
  const tap = async sel => {
    const el = page.locator(sel).first();
    if (vp.hasTouch) await el.tap();
    else await el.click();
  };
  if (!opts.only) {
    await page.waitForTimeout(2500);
    await shoot(page, vp, '01-title');
    await tap('.toc li:nth-child(1) button');
    await page.waitForTimeout(900);
    await shoot(page, vp, '02-city-select');
    await page.evaluate(() => window.zmasher.openCity(0));
    await page.waitForTimeout(3200);
    await shoot(page, vp, '15-first-night');
    await page.evaluate(() => window.zmasher.openCity(1));
    await page.waitForTimeout(600);
    await page.evaluate(() => window.zmasher.debugPlan('balanced', 1));
    await page.waitForTimeout(300);
    await shoot(page, vp, '03-planning');
    await tap('.tool:has-text("Long Watch")');
    if (!vp.hasTouch) await page.mouse.move(vp.viewport.width * 0.55, vp.viewport.height * 0.45);
    else await page.touchscreen.tap(vp.viewport.width * 0.55, vp.viewport.height * 0.42);
    await shoot(page, vp, '04-tooltip');
    await page.keyboard.press('Escape');
    await page.evaluate(() => window.zmasher.screen.go());
    await page.waitForTimeout(3500);
    await page.evaluate(() => window.zmasher.debugAdvance(14));
    await page.waitForTimeout(800);
    await shoot(page, vp, '05-outbreak-early');
    await page.evaluate(() => window.zmasher.openCity(3));
    await page.waitForTimeout(500);
    await page.evaluate(() => window.zmasher.debugPlan('random', 1));
    await page.evaluate(() => window.zmasher.screen.go());
    await page.evaluate(() => window.zmasher.debugAdvance(150, false));
    await page.waitForTimeout(1500);
    await shoot(page, vp, '06-outbreak-chaotic');
    await page.evaluate(() => {
      const s = window.zmasher.session,
        sim = s.sim;
      let best = null,
        n = 0;
      for (let i = 0; i < sim.n; i++)
        if (sim.kind[i] === 1) {
          n++;
          if (!best || i % 7 === 0) best = [sim.x[i], sim.y[i]];
        }
      const [x, y] = best;
      s.callIn('lowpass', x - 60, y, x + 60, y);
      s.callIn('blanket', x + 40, y + 40);
      s.callIn('lance', x - 40, y - 30);
      window.zmasher.renderer.cam.focus(x, y, window.zmasher.renderer.cam.zoom * 2);
    });
    await page.waitForTimeout(1400);
    await shoot(page, vp, '07-abilities');
    await page.waitForTimeout(2600);
    await shoot(page, vp, '08-abilities-impact');
    await page.evaluate(() => window.zmasher.debugAdvance(900));
    await page.waitForTimeout(2600);
    await shoot(page, vp, '09-defeat');
    const win = await page.evaluate(() => window.zmasher.debugFindWin(0) || window.zmasher.debugFindWin(1));
    if (!win) problems.push(`${vp.name}: no scripted win found for the victory shot`);
    await page.waitForTimeout(2600);
    await shoot(page, vp, '10-results');
    await page.evaluate(() => window.zmasher.toCover());
    await page.waitForTimeout(600);
    await page.evaluate(() => window.zmasher.openSettings());
    await shoot(page, vp, '11-settings');
    await page.keyboard.press('Escape');
    await page.evaluate(() => window.zmasher.openRecords());
    await shoot(page, vp, '12-records');
    await page.keyboard.press('Escape');
    await page.evaluate(() => window.zmasher.openEditor());
    await page.waitForTimeout(800);
    await shoot(page, vp, '13-editor');
    await page.evaluate(() => window.zmasher.openAnyCity());
    await page.waitForTimeout(900);
    await shoot(page, vp, '14-any-city');
  }
  if (opts.sequence) {
    await page.evaluate(() => window.zmasher.openCity(2));
    await page.waitForTimeout(500);
    await page.evaluate(() => window.zmasher.debugPlan('sensible', 1));
    await page.evaluate(() => window.zmasher.screen.go());
    await page.evaluate(() => window.zmasher.screen.setSpeed(4));
    for (let i = 0; i < 12; i++) {
      await page.waitForTimeout(900);
      await page.screenshot({ path: `${out}seq-${String(i).padStart(2, '0')}.jpg`, type: 'jpeg', quality: 82 });
    }
  }
  await ctx.close();
  await browser.close();
  if (errors.length) problems.push(`${browserType.name()} ${vp.name} console: ${[...new Set(errors)].slice(0, 6).join(' | ')}`);
}

// German is the longest of the three languages and Polish has the most different grammar, so a short pass in each
// catches overflow and copy the English hides.
async function runLang(vp, lang) {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({
    viewport: vp.viewport,
    deviceScaleFactor: vp.deviceScaleFactor,
    isMobile: vp.isMobile,
    hasTouch: vp.hasTouch,
  });
  await ctx.addInitScript(l => {
    if (!localStorage.getItem('zmasher.binder.v1')) localStorage.setItem('zmasher.binder.v1', JSON.stringify({ settings: { lang: l } }));
  }, lang);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await page.goto(base);
  await page.waitForFunction(() => !document.getElementById('boot'), null, { timeout: 15000 });
  await page.waitForTimeout(1500);
  const de = { ...vp, name: lang + '-' + vp.name };
  await shoot(page, de, '01-title');
  await page.evaluate(() => window.zmasher.openFiles({ coop: false }));
  await page.waitForTimeout(900);
  await shoot(page, de, '02-city-select');
  await page.evaluate(() => window.zmasher.openCity(1));
  await page.waitForTimeout(700);
  await page.evaluate(() => window.zmasher.debugPlan('balanced', 1));
  await shoot(page, de, '03-planning');
  await page.evaluate(() => window.zmasher.screen.go());
  await page.evaluate(() => window.zmasher.debugAdvance(60));
  await page.waitForTimeout(1200);
  await shoot(page, de, '05-outbreak');
  await page.evaluate(() => window.zmasher.openSettings());
  await shoot(page, de, '11-settings');
  await ctx.close();
  await browser.close();
  if (errors.length) problems.push(`${lang} ${vp.name} console: ${[...new Set(errors)].join(' | ')}`);
}

const which = process.argv[4];
for (const vp of VIEWPORTS)
  if (!which || which === vp.name) await run(chromium, vp, { sequence: vp.name === 'desktop', video: vp.name === 'desktop' });
if (!which) {
  for (const vp of VIEWPORTS.slice(0, 2)) await runLang(vp, 'de');
  await runLang(VIEWPORTS[1], 'pl');
  await run(
    webkit,
    { name: 'webkit-phone', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
    { only: true },
  ).catch(e => problems.push('webkit: ' + e.message));
  await run(firefox, { name: 'firefox', viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 }, { only: true }).catch(e =>
    problems.push('firefox: ' + e.message),
  );
}
try {
  for (const f of readdirSync(out + 'video/')) renameSync(out + 'video/' + f, out + 'run.webm');
} catch {}
console.log(problems.length ? problems.join('\n') : 'no problems found');
