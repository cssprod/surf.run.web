// The CrazyGames lifecycle in a real browser, the way the portal's QA tool
// counts it: a stub SDK (window.CrazyGames.SDK, recorded calls) is put on the
// page before the game loads with ?platform=crazygames; then a run is started,
// paused, resumed and played until it ends. Checks: the SDK starts, loading
// start and stop come once each, gameplay start and stop strictly alternate,
// and there are no console errors. Not part of `npm test`:
//   npm run dev                                (in another shell)
//   node tools/playtest/portal-run.mjs [baseUrl]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const base = process.argv[2] ?? 'http://localhost:5173';
let fails = 0;
const ok = (cond, what, detail = '') => {
  if (!cond) fails += 1;
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${what}${detail ? `  (${detail})` : ''}`);
};
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
const p = await ctx.newPage();
const errs = [];
p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
p.on('pageerror', (e) => errs.push(e.message));
await p.addInitScript(() => {
  const calls = [];
  const rec = (n) => () => { calls.push(n); };
  window.__cg = calls;
  window.CrazyGames = { SDK: {
    environment: 'crazygames',
    init: () => { calls.push('init'); return Promise.resolve(); },
    game: { loadingStart: rec('loadingStart'), loadingStop: rec('loadingStop'), gameplayStart: rec('gameplayStart'), gameplayStop: rec('gameplayStop'), happytime: rec('happytime') },
    ad: { requestAd: (t, cb) => { calls.push(`ad:${t}`); cb.adError?.('stub'); } },
  } };
});
await p.goto(`${base}/?platform=crazygames`, { waitUntil: 'load' });
await p.waitForFunction(() => window.__surf && window.__surf.screen === 'home', null, { timeout: 120000 });
await p.waitForTimeout(500);
const calls = () => p.evaluate(() => window.__cg.slice());
let c = await calls();
ok(c[0] === 'init', 'the SDK is started first', c.join(' '));
ok(c.filter((x) => x === 'loadingStart').length === 1 && c.filter((x) => x === 'loadingStop').length === 1 && c.indexOf('loadingStop') > c.indexOf('loadingStart'),
  'loading start then stop, once each', c.join(' '));
ok(!c.includes('gameplayStart'), 'no gameplay on the home screen');

await p.evaluate(() => window.__surf.debug.start(0));
await p.waitForFunction(() => window.__surf.phase === 'run' && window.__surf.state.tick > 30, null, { timeout: 60000 });
c = await calls();
ok(c.at(-1) === 'gameplayStart', 'a run starts gameplay', c.slice(-2).join(' '));
await p.click('#pause');
await p.waitForFunction(() => window.__surf.phase === 'pause', null, { timeout: 10000 });
await p.waitForTimeout(200);
c = await calls();
ok(c.at(-1) === 'gameplayStop', 'pausing stops gameplay', c.slice(-2).join(' '));
await p.evaluate(() => window.__surf.debug.act('resume'));
await p.waitForFunction(() => window.__surf.phase === 'run', null, { timeout: 10000 });
await p.waitForTimeout(200);
c = await calls();
ok(c.at(-1) === 'gameplayStart', 'resuming starts gameplay again', c.slice(-2).join(' '));
// no input: the rider rides into something or finishes
await p.waitForFunction(() => window.__surf.phase === 'wiped' || window.__surf.phase === 'over', null, { timeout: 240000 });
await p.waitForTimeout(300);
c = await calls();
ok(c.at(-1) === 'gameplayStop', 'the end of the run stops gameplay', `${await p.evaluate(() => window.__surf.phase)}: ${c.slice(-2).join(' ')}`);
const g = c.filter((x) => x.startsWith('gameplay'));
ok(g.every((x, i) => x === (i % 2 ? 'gameplayStop' : 'gameplayStart')), 'gameplay start and stop strictly alternate', g.join(' '));
ok(errs.length === 0, 'no console errors', errs.slice(0, 3).join(' | '));
await b.close();
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
