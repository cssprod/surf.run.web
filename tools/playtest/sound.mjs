// Sound settings in a real browser: with Music and Sound effects at 0 nothing
// reaches the speakers; each slider alone silences its own part. Reads the
// output meter (window.__surf.debug.peak) during a run.
//   npm run dev                                   (in another shell)
//   node tools/playtest/sound.mjs [baseUrl]
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const base = process.argv[2] ?? 'http://localhost:5173';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
let failed = 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function measure(music, sfx) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  await page.goto(base + '/', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__surf && window.__surf.screen !== undefined, null, { timeout: 60000 });
  await sleep(1200);
  // tapping the real Settings button is also the gesture that unlocks audio
  const b = await page.evaluate(() => { const e = document.querySelector('#screen [data-act="settings"]'); const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
  await page.touchscreen.tap(b[0], b[1]);
  await page.waitForSelector('#s-sfx', { timeout: 10000 });
  for (const [id, v] of [['s-music', music], ['s-sfx', sfx]]) {
    await page.evaluate(([i, val]) => { const el = document.getElementById(i); el.value = String(val); el.dispatchEvent(new Event('input', { bubbles: true })); }, [id, v]);
  }
  await page.evaluate(() => window.__surf.debug.act('back'));
  await sleep(300);
  await page.evaluate(() => window.__surf.debug.start(0));
  await page.waitForFunction(() => window.__surf.phase === 'run' && window.__surf.state && window.__surf.state.tick > 30, null, { timeout: 60000 });
  await page.touchscreen.tap(330, 400); // steer: carve hiss, coins
  let peak = 0;
  for (let i = 0; i < 40; i++) { peak = Math.max(peak, await page.evaluate(() => window.__surf.debug.peak)); await sleep(50); }
  const st = await page.evaluate(() => window.__surf.debug.audio);
  await ctx.close();
  return { peak, st };
}

const loud = await measure(1, 1);
const silent = await measure(0, 0);
const noSfx = await measure(1, 0);
const noMusic = await measure(0, 1);
const line = (ok, what, r) => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}: peak ${r.peak.toFixed(4)} (audio ${r.st.ctx})`); };
line(loud.peak > 0.01, 'full volume is audible', loud);
line(silent.peak < 0.0005, 'Music 0 and Sound effects 0 is silence', silent);
line(noSfx.peak > 0.005, 'Sound effects 0, music on: music still plays', noSfx);
line(noMusic.peak > 0.005, 'Music 0, effects on: effects still play', noMusic);
await browser.close();
process.exit(failed ? 1 : 0);
