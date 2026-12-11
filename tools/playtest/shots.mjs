// Browser stills for a look-over (not a test): the run HUD at phone and tablet
// sizes, and the lab pages. Usage:
//   npm run dev                       (in another shell)
//   node tools/playtest/shots.mjs [baseUrl] [outDir] [level index]
// Needs Playwright (pre-installed in the cloud environment; not a dependency).
import fs from 'node:fs';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');

const base = process.argv[2] ?? 'http://localhost:5173';
const out = process.argv[3] ?? 'playtest-out';
const level = Number(process.argv[4] ?? 0);
fs.mkdirSync(out, { recursive: true });

const SIZES = [
  ['portrait', 390, 844], ['landscape', 844, 390], ['tablet', 1024, 768],
];
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
for (const [name, w, h] of SIZES) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${name}: ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
  await page.goto(base + '/', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__surf && window.__surf.screen !== undefined, null, { timeout: 60000 });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${out}/${name}-home.png` });
  await page.evaluate((i) => window.__surf.debug.start(i), level);
  await page.waitForFunction(() => window.__surf.phase === 'run' && window.__surf.state && window.__surf.state.tick > 60, null, { timeout: 60000 }).catch(() => {});
  // a finger on the play area so the touch cluster shows
  await page.touchscreen.tap(w * 0.75, h * 0.5);
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${out}/${name}-run.png` });
  const boxes = await page.evaluate(() => {
    const r = (id) => { const e = document.getElementById(id); if (!e) return null; const b = e.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), Math.round(b.width), Math.round(b.height)]; };
    return { pad: r('powerpad'), grab: r('grabbtn'), prompt: r('prompt'), stats: r('stats'), phase: window.__surf.phase, tick: window.__surf.state?.tick, mode: window.__surf.state?.mode };
  });
  console.log(name, JSON.stringify(boxes));
  await ctx.close();
}
await browser.close();
console.log(errors.length ? 'console errors:\n' + errors.join('\n') : 'no console errors');
