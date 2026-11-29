// Checks the code against DESIGN.md tokens: only palette colours, only the four tints, only the type scale.
// Run with `npm run lint`; exits non-zero on any finding.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
// The palette is whatever DESIGN.md section 2 lists, including the colour-blind swaps, so the doc stays the source.
const design = readFileSync(join(root, 'DESIGN.md'), 'utf8');
const section2 = design.slice(design.indexOf('## 2.'), design.indexOf('## 3.'));
const PALETTE = [...section2.matchAll(/#[0-9A-Fa-f]{6}\b/g)].map(m => m[0].toLowerCase());
const TINTS = ['12%', '25%', '50%', '75%'];
const SIZES = ['--t12', '--t14', '--t16', '--t20', '--t32', '--t56', '--t88'];
const problems = [];
const files = dir =>
  readdirSync(join(root, dir), { recursive: true })
    .filter(f => /\.(js|css)$/.test(f))
    .map(f => join(dir, f));

for (const f of ['css/main.css', ...files('src')]) {
  const text = readFileSync(join(root, f), 'utf8');
  text.split('\n').forEach((line, i) => {
    const where = `${f}:${i + 1}`;
    for (const m of line.matchAll(/#[0-9a-fA-F]{6}\b/g))
      if (!PALETTE.includes(m[0].toLowerCase())) problems.push(`${where} colour ${m[0]} is not in the palette`);
    if (
      /#000\b|#fff\b|black|white/i.test(line) &&
      /color|fill|stroke|background/.test(line) &&
      !/textBaseline|whiteSpace|white-space/.test(line)
    )
      problems.push(`${where} pure black or white`);
    for (const m of line.matchAll(/color-mix\([^)]*?(\d+%)/g))
      if (!TINTS.includes(m[1])) problems.push(`${where} tint ${m[1]} is not 12, 25, 50 or 75%`);
    if (f.endsWith('.css')) {
      for (const m of line.matchAll(/font(?:-size)?:[^;]*?(\d+)px/g))
        problems.push(`${where} literal font size ${m[1]}px; use a --tNN token`);
      for (const m of line.matchAll(/var\((--t\d+)\)/g))
        if (!SIZES.includes(m[1])) problems.push(`${where} ${m[1]} is not on the type scale`);
      if (/border-radius:\s*[1-9]/.test(line)) problems.push(`${where} rounded corner`);
    }
    for (const m of line.matchAll(/rgba\(PAL\.\w+,\s*(0\.\d+)\)/g)) problems.push(`${where} literal opacity ${m[1]}; use TINT`);
    for (const m of line.matchAll(/globalAlpha\s*=\s*[^;]*?\b(0\.\d+)/g)) problems.push(`${where} literal alpha ${m[1]}; use TINT`);
    if (f.endsWith('.css') && /var\(--f-display\)/.test(line) && /var\(--t(12|14|16)\)/.test(line))
      problems.push(`${where} stencil below 20px`);
  });
}
for (const f of ['src/i18n/en.js']) {
  const text = readFileSync(join(root, f), 'utf8');
  if (text.includes('—')) problems.push(`${f} contains an em dash`);
}
if (problems.length) {
  console.log(problems.join('\n'));
  console.log(`\n${problems.length} finding(s).`);
  process.exit(1);
}
console.log('design lint: clean');
