// Motion probe (docs/bot-plan.md; game-motion-verification). Two parts:
// 1. Real frames: an in-page sampler reads, on every animation frame, the
//    frame's time and the drawn distance, for 4 s of a run, at full speed and
//    with the CPU throttled 4x (a low-end phone: uneven frames). It prints the
//    worst and the median error of the drawn speed (drawn metres per frame over
//    the frame time, against the sim's speed) and the share of frames that
//    drew no motion. Unit test web/test/interp.test.ts covers 90 and 120 Hz.
// 2. A contact sheet: 8 consecutive frames under a fake clock (pose, camera,
//    z-fighting and flicker are judged by eye).
// Not part of `npm test`:
//   npx vite --port 5173                       (in another shell)
//   node tools/playtest/motion.mjs [baseUrl] [outDir] [raw]
// `raw` reads the sim's newest tick instead of the drawn state (for a build
// from before the interpolation, which has no `drawnS`).
import fs from 'node:fs';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const base = process.argv[2] ?? 'http://localhost:5173';
const out = process.argv[3] ?? 'playtest-out/motion';
const raw = process.argv[4] === 'raw';
fs.mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
const lines = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const median = (a) => { const b = [...a].sort((x, y) => x - y); return b[Math.floor(b.length / 2)] ?? 0; };

async function open(w, h, fake) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${w}x${h}: ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`${w}x${h}: ${e.message}`));
  if (fake) await page.clock.install();
  await page.goto(base + '/', { waitUntil: 'load' });
  if (fake) {
    for (let k = 0; k < 400; k++) { await page.clock.runFor(50); if (await page.evaluate(() => !!(window.__surf && window.__surf.screen))) break; }
    await page.clock.runFor(1500);
  } else {
    await page.waitForFunction(() => window.__surf && window.__surf.screen !== undefined, null, { timeout: 60000 });
    await sleep(1500);
  }
  return { ctx, page };
}

for (const [w, h] of [[390, 844], [320, 568]]) {
  for (const throttle of [1, 4]) {
    const { ctx, page } = await open(w, h, false);
    const cdp = await ctx.newCDPSession(page);
    await page.evaluate(() => window.__surf.debug.start(0));
    await page.waitForFunction(() => window.__surf.phase === 'run' && window.__surf.state.tick > 60, null, { timeout: 60000 });
    if (throttle > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle });
    const r = await page.evaluate((raw) => new Promise((done) => {
      const s = window.__surf, rows = [];
      const t0 = performance.now();
      const tick = (now) => {
        rows.push([now, raw ? s.state.s : s.debug.scene.drawnS, s.state.v, s.phase]);
        if (now - t0 < 4000) requestAnimationFrame(tick); else done(rows);
      };
      // after the game's own frame callback (registered first)
      requestAnimationFrame(() => requestAnimationFrame(tick));
    }), raw);
    if (throttle > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    const errs = [], dts = [];
    let still = 0;
    for (let i = 1; i < r.length; i++) {
      const [t1, s1, v, ph] = r[i], [t0, s0] = r[i - 1];
      if (ph !== 'run' || r[i - 1][3] !== 'run') continue;
      const dt = (t1 - t0) / 1000;
      if (dt <= 0 || dt > 0.1) continue;
      dts.push(dt * 1000);
      errs.push(Math.abs((s1 - s0) / dt - v) / v);
      if (s1 === s0) still++;
    }
    lines.push(`${w}x${h} cpu x${throttle}: ${errs.length} frames, frame time median ${median(dts).toFixed(1)} ms (max ${Math.max(...dts).toFixed(1)}); drawn-speed error median ${(median(errs) * 100).toFixed(0)}%, worst ${(Math.max(...errs) * 100).toFixed(0)}%; frames with no motion ${still}`);
    await ctx.close();
  }
  // contact sheet: 8 consecutive frames (fake clock, one 60 Hz frame each)
  const { ctx, page } = await open(w, h, true);
  await page.evaluate(() => window.__surf.debug.start(0));
  for (let k = 0; k < 150; k++) await page.clock.runFor(1000 / 60);
  const shots = [];
  for (let i = 0; i < 8; i++) {
    await page.clock.runFor(1000 / 60);
    const st = await page.evaluate(() => ({ tick: window.__surf.state.tick, s: window.__surf.state.s }));
    const file = `${out}/frame-${w}x${h}-${i}.png`;
    await page.screenshot({ path: file });
    shots.push({ file, tick: st.tick, s: st.s.toFixed(2) });
  }
  const sheet = await ctx.newPage();
  const imgs = shots.map((x, i) => `<figure><img src="data:image/png;base64,${fs.readFileSync(x.file).toString('base64')}"><figcaption>frame ${i} tick ${x.tick} s ${x.s}</figcaption></figure>`).join('');
  await sheet.setViewportSize({ width: w * 4 + 40, height: (h + 30) * 2 + 20 });
  await sheet.setContent(`<style>body{margin:5px;display:grid;grid-template-columns:repeat(4,${w}px);gap:5px;font:12px sans-serif}figure{margin:0}img{width:${w}px;height:${h}px;display:block}</style>${imgs}`);
  await sheet.screenshot({ path: `${out}/contact-${w}x${h}.png` });
  for (const x of shots) fs.rmSync(x.file);
  await ctx.close();
}
await browser.close();
for (const l of lines) console.log(l);
console.log(`console errors: ${errors.length}`);
for (const e of errors) console.log('  ' + e);
fs.writeFileSync(`${out}/motion.txt`, lines.join('\n') + `\nconsole errors: ${errors.length}\n`);
