// Stills of a lab page (lab2.html / lab3.html) for a look-over.
//   node tools/playtest/lab.mjs <url> <out.png> [width] [height] [waitMs] [frames] [gapMs]
// With `frames` > 1 it saves out-0.png, out-1.png ... `gapMs` apart (to see motion).
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const [url, out, w = '1280', h = '800', wait = '2500', frames = '1', gap = '150'] = process.argv.slice(2);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: Number(w), height: Number(h) } });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(url, { waitUntil: 'load' });
await page.waitForTimeout(Number(wait));
const n = Number(frames);
for (let i = 0; i < n; i++) {
  await page.screenshot({ path: n > 1 ? out.replace(/\.png$/, `-${i}.png`) : out });
  if (i + 1 < n) await page.waitForTimeout(Number(gap));
}
await browser.close();
if (errors.length) console.log('console errors:\n' + errors.join('\n'));
