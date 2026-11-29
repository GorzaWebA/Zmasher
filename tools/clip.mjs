// Records a short outbreak for the README: docs/outbreak.webm and docs/outbreak.gif.
// Usage: node tools/clip.mjs [city-index] [plan] [seconds]. Needs the dev server and ffmpeg.
import { chromium } from 'playwright';
import { mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const city = Number(process.argv[2] ?? 3);
const plan = process.argv[3] || 'sensible';
const seconds = Number(process.argv[4] || 11);
const base = 'http://localhost:8123/Zmasher/?debug';
const root = new URL('../', import.meta.url).pathname;
const tmp = root + 'notes/.clip/';
rmSync(tmp, { recursive: true, force: true });
mkdirSync(tmp, { recursive: true });

const size = { width: 1200, height: 720 };
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: size, deviceScaleFactor: 1 });
const page = await ctx.newPage();
await page.goto(base);
await page.waitForFunction(() => !document.getElementById('boot'), null, { timeout: 15000 });
await page.evaluate(c => window.zmasher.openCity(c), city);
await page.waitForTimeout(700);
await page.evaluate(p => window.zmasher.debugPlan(p, 1), plan);
await page.evaluate(() => {
  const s = window.zmasher.session;
  const o = s.outbreaks[0];
  window.zmasher.renderer.cam.focus(o.x, o.y, window.zmasher.renderer.cam.zoom * 1.5);
});
await page.waitForTimeout(400);
// Frames come from the DevTools screencast: Playwright's own recorder is low-bitrate VP8 and shifts the paper colour.
const cdp = await ctx.newCDPSession(page);
const frames = [];
cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
  const file = `${tmp}f${String(frames.length).padStart(4, '0')}.jpg`;
  writeFileSync(file, Buffer.from(data, 'base64'));
  frames.push({ file, t: metadata.timestamp });
  cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
});
await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: size.width, maxHeight: size.height });
await page.evaluate(() => window.zmasher.screen.go());
await page.evaluate(() => window.zmasher.screen.setSpeed(4));
await page.waitForTimeout(seconds * 550);
await page.evaluate(() => {
  const s = window.zmasher.session,
    sim = s.sim;
  const cases = [];
  for (let i = 0; i < sim.n; i++) if (sim.kind[i] === 1) cases.push([sim.x[i], sim.y[i]]);
  let best = null,
    most = -1;
  for (const [x, y] of cases) {
    const near = cases.filter(([u, v]) => (u - x) ** 2 + (v - y) ** 2 < 50 * 50).length;
    if (near > most) [most, best] = [near, [x, y]];
  }
  if (best) s.callIn('lowpass', best[0] - 70, best[1] - 20, best[0] + 70, best[1] + 20);
});
await page.waitForTimeout(seconds * 450 + 600);
await cdp.send('Page.stopScreencast');
await ctx.close();
await browser.close();

const list = frames.map((f, i) => `file '${f.file}'\nduration ${((frames[i + 1]?.t ?? f.t + 0.04) - f.t).toFixed(4)}`).join('\n');
writeFileSync(tmp + 'list.txt', list + `\nfile '${frames.at(-1).file}'\n`);
const raw = ['-f', 'concat', '-safe', '0', '-i', tmp + 'list.txt'];
mkdirSync(root + 'docs', { recursive: true });
const ff = args => execFileSync('ffmpeg', ['-loglevel', 'error', '-y', ...args]);
ff([...raw, '-vf', 'fps=25,format=yuv420p', '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', '36', '-an', root + 'docs/outbreak.webm']);
ff([
  ...raw,
  '-vf',
  'fps=10,scale=640:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=40:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle',
  root + 'docs/outbreak.gif',
]);
rmSync(tmp, { recursive: true, force: true });
for (const f of ['outbreak.webm', 'outbreak.gif']) console.log('docs/' + f, (statSync(root + 'docs/' + f).size / 1024).toFixed(0) + ' KB');
