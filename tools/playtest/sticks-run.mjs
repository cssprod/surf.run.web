// A play-test of the Sticks scheme (picked in Settings; Touch is the default) in a real browser:
// real multi-touch on the play area only, at phone sizes, reading
// `window.__surf` to see what the game made of it. Not part of `npm test`:
//   npm run dev                                   (in another shell)
//   node tools/playtest/sticks-run.mjs [baseUrl] [outDir]
// Prints one line per check (ok / FAIL) and saves stills.
import fs from 'node:fs';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const base = process.argv[2] ?? 'http://localhost:5173';
const out = process.argv[3] ?? 'playtest-out/sticks';
fs.mkdirSync(out, { recursive: true });

const SIZES = [['portrait', 390, 844, 'left'], ['landscape', 844, 390, 'left'], ['portrait-right', 390, 844, 'right']];
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const results = [];
const errors = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

for (const [name, w, h, side] of SIZES) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${name}: ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
  const check = (what, ok, note = '') => { results.push([name, what, ok, note]); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${what}${note ? '  (' + note + ')' : ''}`); };

  const fingers = new Map();
  const send = (type) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...fingers.values()] });
  const down = async (id, x, y) => { fingers.set(id, { x, y, id }); await send('touchStart'); };
  const move = async (id, x, y) => { if (!fingers.has(id)) return; fingers.set(id, { x, y, id }); await send('touchMove'); };
  const up = async (id) => { const f = fingers.get(id); if (!f) return; fingers.delete(id); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [f] }); };
  const liftAll = async () => { for (const id of [...fingers.keys()]) await up(id); };
  /** a drag in a few steps (a real thumb moves over several frames) */
  const drag = async (id, x, y, steps = 4) => {
    const f = fingers.get(id);
    for (let k = 1; k <= steps; k++) { await move(id, f.x + (x - f.x) * (k / steps), f.y + (y - f.y) * (k / steps)); await sleep(16); }
  };

  const S = () => page.evaluate(() => {
    const s = window.__surf, st = s.state, c = s.debug.controls;
    return {
      phase: s.phase, screen: s.screen, control: s.save?.settings?.control,
      st: st ? { tick: st.tick, mode: st.mode, x: st.x, vx: st.vx, s: st.s, launch: st.launch, crouch: st.crouch, nSpins: st.nSpins, nFlips: st.nFlips, nGrabs: st.nGrabs, nStumble: st.nStumble } : null,
      c: c ? { steer: c.steer, jump: c.jump, crouch: c.crouch, grab: c.grab, steering: c.steering } : null,
      rings: [...document.querySelectorAll('#sticks .stick')].filter((e) => !e.hidden).map((e) => e.classList.contains('trick') ? 'trick' : 'steer'),
      padShown: (() => { const e = document.getElementById('powerpad'); return !!e && e.getClientRects().length > 0; })(),
    };
  });
  const until = async (fn, ms, every = 20) => {
    const t0 = Date.now();
    for (;;) { const s = await S(); if (fn(s)) return s; if (Date.now() - t0 > ms) return null; await sleep(every); }
  };

  await page.goto(base + '/', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__surf && window.__surf.screen !== undefined, null, { timeout: 60000 });
  await sleep(1200);
  const fresh = await S();
  check('a new player starts on Touch (the surf controls)', fresh.control === 'touch', fresh.control);
  // every trick unlocked, the Controls side under test
  await page.evaluate((sd) => {
    const save = JSON.parse(JSON.stringify(window.__surf.save));
    save.xp = 5_000_000;
    save.settings.buttons = sd;
    save.settings.control = 'sticks';
    localStorage.setItem('surfrun.save', JSON.stringify(save));
  }, side);
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.__surf && window.__surf.screen !== undefined, null, { timeout: 60000 });
  await sleep(1200);

  // Settings shows Sticks picked
  await page.evaluate(() => window.__surf.debug.act('settings'));
  await sleep(500);
  const seg = await page.evaluate(() => [...document.querySelectorAll('#screen [data-act^="control:"]')].map((e) => `${e.textContent.trim()}${e.classList.contains('on') || e.getAttribute('aria-pressed') === 'true' || e.getAttribute('aria-checked') === 'true' ? '*' : ''}`));
  check('Settings offers Sticks, Touch and Tilt', seg.length === 3 && seg.join(' ').includes('Sticks'), seg.join(' '));
  await page.screenshot({ path: `${out}/${name}-settings.png` });
  await page.evaluate(() => window.__surf.debug.act('back'));
  await sleep(400);

  // ---- a run
  await liftAll();
  await page.evaluate(() => window.__surf.debug.start(0));
  await page.waitForFunction(() => window.__surf.phase === 'run' && window.__surf.state && window.__surf.state.tick > 30, null, { timeout: 60000 });
  const g = await page.evaluate(() => { const b = document.getElementById('game').getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; });
  const trickX = side === 'left' ? g.x + g.w * 0.22 : g.x + g.w * 0.78;
  const steerX = side === 'left' ? g.x + g.w * 0.75 : g.x + g.w * 0.25;
  const y = g.y + g.h * 0.7;
  const s0 = await S();
  check('no power pad or GRAB on screen', !s0.padShown);

  // steering thumb: lands anywhere on its half, drag right steers right
  await down(1, steerX, y);
  await sleep(100);
  await drag(1, steerX + 90, y);
  const r1 = await until((s) => s.c.steer > 0.9 && s.st.vx > 0, 1500);
  check('steer thumb: a drag right steers right', !!r1, r1 ? `steer ${r1.c.steer.toFixed(2)} vx ${r1.st.vx.toFixed(1)}` : 'no');
  const rr = await S();
  check('a ring shows under the steer thumb', rr.rings.includes('steer'), rr.rings.join(' '));
  await drag(1, steerX, y);
  const r2 = await until((s) => Math.abs(s.c.steer) < 0.01, 800);
  check('back to the centre steers 0', !!r2);

  // trick thumb on the water: touch = crouch, lift = jump
  await down(2, trickX, y);
  const c1 = await until((s) => s.c.crouch && s.st.crouch, 800);
  check('trick thumb down: crouch', !!c1);
  const rt = await S();
  check('a ring shows under the trick thumb', rt.rings.includes('trick'), rt.rings.join(' '));
  await page.screenshot({ path: `${out}/${name}-thumbs.png` });
  await sleep(500);
  await up(2);
  const j1 = await until((s) => s.st.mode === 'air' && s.st.launch === 'hop', 800);
  check('trick thumb lifted: a jump', !!j1);
  await until((s) => s.st.mode === 'ride', 3000);

  // pulled down and lifted: no jump
  await down(2, trickX, y);
  await sleep(150);
  await drag(2, trickX, y + 50);
  await sleep(100);
  await up(2);
  const nj = await until((s) => s.st.mode === 'air', 500);
  check('pulled down and lifted: stands up, no jump', !nj);

  // a lip air: steer hard to a wall until the lip launches, then a trick with the trick thumb. The browser
  // here is too slow to react from outside within one air, so the trick thumb is a script in the page that
  // touches down on the launch frame and drags over the next frames (pointer events, as a touch makes them)
  const armTrick = (kind) => page.evaluate(([k, tx, ty]) => {
    const el = document.getElementById('game');
    const fire = (type, x, y, t = el) => t.dispatchEvent(new PointerEvent(type, { pointerId: 77, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, isPrimary: false }));
    window.__trickDone = false;
    let phase = 0, n = 0;
    const tick = () => {
      const st = window.__surf.state;
      if (phase === 0 && st.mode === 'air' && st.launch === 'lip') { fire('pointerdown', tx, ty); phase = 1; n = 0; }
      else if (phase === 1) {
        n++;
        const d = Math.min(1, n / 3) * 60;
        fire('pointermove', k === 'spin' ? tx + d : tx, k === 'spin' ? ty : ty - d, window);
        if (st.mode !== 'air') { fire('pointerup', tx, ty, window); phase = 2; window.__trickDone = true; }
      }
      if (phase < 2) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, [kind, trickX, y]);
  const tricksBefore = (await S()).st;
  let tried = 0;
  const got = { spin: false, flip: false };
  for (let attempt = 0; attempt < 8 && !(got.spin && got.flip); attempt++) {
    const kind = got.spin ? 'flip' : got.flip ? 'spin' : attempt % 2 === 0 ? 'spin' : 'flip';
    const before = (await S()).st;
    await armTrick(kind);
    await move(1, steerX + (attempt % 2 === 0 ? 90 : -90), y);
    const air = await until((s) => s.st.mode === 'air' && s.st.launch === 'lip', 8000, 10);
    if (!air) continue;
    tried++;
    await move(1, steerX, y);
    await page.waitForFunction(() => window.__trickDone, null, { timeout: 6000 }).catch(() => {});
    const now = await S();
    if (now.st.mode === 'wiped') { await page.evaluate(() => window.__surf.debug.start(0)); await page.waitForFunction(() => window.__surf.phase === 'run' && window.__surf.state.tick > 30); await liftAll(); await down(1, steerX, y); continue; }
    if (kind === 'spin' && now.st.nSpins > before.nSpins) got.spin = true;
    if (kind === 'flip' && now.st.nFlips > before.nFlips) got.flip = true;
    await sleep(300);
  }
  const after = await S();
  void tricksBefore;
  check('a lip air spin (trick thumb dragged sideways) lands', got.spin, `lip airs ${tried}, spins ${after.st.nSpins}`);
  check('a lip air flip (trick thumb dragged up) lands', got.flip, `flips ${after.st.nFlips}`);
  await page.screenshot({ path: `${out}/${name}-after.png` });

  // a second finger in a big air grabs
  let grabbed = false;
  for (let attempt = 0; attempt < 4 && !grabbed; attempt++) {
    await move(1, steerX + (attempt % 2 ? -90 : 90), y);
    const air = await until((s) => s.st.mode === 'air' && s.st.launch === 'lip', 6000, 10);
    if (!air) continue;
    await down(2, trickX, y);
    await down(3, trickX + 40, y - 80);
    const gr = await until((s) => s.c.grab, 400, 10);
    grabbed = !!gr;
    await up(3); await up(2);
    await move(1, steerX, y);
    await until((s) => s.st.mode !== 'air', 4000, 20);
  }
  check('a second finger in a big air grabs', grabbed);

  await liftAll();
  const end = await until((s) => !s.c.crouch && !s.c.grab && s.c.steer === 0, 600);
  check('every input lets go when the thumbs lift', !!end);
  await ctx.close();
}

await browser.close();
const failed = results.filter((r) => !r[2]);
console.log(`\n${results.length - failed.length} of ${results.length} checks passed`);
console.log(errors.length ? `console errors:\n  ${errors.slice(0, 10).join('\n  ')}` : 'no console errors');
process.exit(failed.length || errors.length ? 1 : 0);
