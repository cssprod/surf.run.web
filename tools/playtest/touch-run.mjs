// A play-test by touch, in a real browser: real touch events on the real power
// pad, GRAB button and play area, at phone sizes; reads `window.__surf` to see
// what the game made of them. Not part of `npm test` (it needs a browser and
// a dev server):
//   npm run dev                                   (in another shell)
//   node tools/playtest/touch-run.mjs [baseUrl] [outDir]
// Prints one line per check (ok / FAIL) and saves stills of each moment.
// Needs Playwright (pre-installed in the cloud environment; not a dependency).
import fs from 'node:fs';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const base = process.argv[2] ?? 'http://localhost:5173';
const out = process.argv[3] ?? 'playtest-out';
fs.mkdirSync(out, { recursive: true });

const SIZES = [['portrait', 390, 844, 'left'], ['landscape', 844, 390, 'left'], ['portrait-right', 390, 844, 'right']].filter((z) => !process.env.PT_ONLY || z[0] === process.env.PT_ONLY);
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

  // ---- fingers (CDP multi-touch)
  const fingers = new Map();
  const send = (type) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...fingers.values()] });
  const down = async (id, x, y) => { fingers.set(id, { x, y, id }); await send('touchStart'); };
  const move = async (id, x, y) => { if (!fingers.has(id)) return; fingers.set(id, { x, y, id }); await send('touchMove'); };
  // touchEnd names the fingers that lift (the others stay down)
  const up = async (id) => { const f = fingers.get(id); if (!f) return; fingers.delete(id); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [f] }); };
  const liftAll = async () => { for (const id of [...fingers.keys()]) await up(id); };

  const S = () => page.evaluate(() => {
    const s = window.__surf, st = s.state, c = s.debug.controls;
    return {
      phase: s.phase, screen: s.screen,
      st: st ? { tick: st.tick, mode: st.mode, x: st.x, vx: st.vx, s: st.s, h: st.h, launch: st.launch, crouch: st.crouch, spin: st.spin, flip: st.flip, grabTicks: st.grabTicks, nFlips: st.nFlips, nSpins: st.nSpins, nGrabs: st.nGrabs, nStumble: st.nStumble, lipSide: st.lipSide, inTube: st.inTube, cause: st.cause } : null,
      c: c ? { steer: c.steer, jump: c.jump, crouch: c.crouch, grab: c.grab, padHeld: c.padHeld, padJump: c.padJump, grabButton: c.grabButton, gesture: c.gesture } : null,
    };
  });
  const until = async (fn, ms, every = 30) => {
    const t0 = Date.now();
    for (;;) {
      const s = await S();
      if (fn(s)) return s;
      if (Date.now() - t0 > ms) return null;
      await sleep(every);
    }
  };
  const box = (id) => page.evaluate((i) => { const e = document.getElementById(i); if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height, cx: b.left + b.width / 2, cy: b.top + b.height / 2 }; }, id);

  await page.goto(base + '/', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__surf && window.__surf.screen !== undefined, null, { timeout: 60000 });
  await sleep(1500);
  // a save with every trick unlocked (a new player has only the spin), and the cluster on the side under test
  await page.evaluate((sd) => {
    const save = JSON.parse(JSON.stringify(window.__surf.save));
    save.xp = 5_000_000;
    save.settings.buttons = sd;
    // this test plays the Touch scheme (hold a side + the power pad); sticks-run.mjs plays Sticks
    save.settings.control = 'touch';
    localStorage.setItem('surfrun.save', JSON.stringify(save));
  }, side);
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.__surf && window.__surf.screen !== undefined, null, { timeout: 60000 });
  await sleep(1500);
  const lvl = await page.evaluate(() => [window.__surf.save.xp, window.__surf.save.settings.buttons]);
  check('the test save loaded', lvl[0] >= 5_000_000 && lvl[1] === side, lvl.join(' '));

  // ---- every menu screen opens, by tapping its real button, with no error
  const visited = [];
  for (const act of ['levels', 'shop', 'ranks', 'today', 'settings']) {
    const b = await page.evaluate((a) => { const e = document.querySelector(`#screen [data-act="${a}"], #screen [data-act^="${a}:"]`); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; }, act);
    if (!b) continue;
    await page.touchscreen.tap(b.x, b.y);
    await sleep(500);
    const scr = (await S()).screen;
    visited.push(`${act}->${scr}`);
    await page.screenshot({ path: `${out}/${name}-screen-${act}.png` });
    // small touch targets on this screen
    const small = await page.evaluate(() => [...document.querySelectorAll('#screen button, #screen [data-act]')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.width < 40 || r.height < 40); }).map((e) => `${e.dataset.act ?? e.id ?? e.className}:${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`));
    if (small.length) check(`touch targets on '${scr}' are at least 40 px`, false, small.slice(0, 6).join(' '));
    await page.evaluate(() => window.__surf.debug.act('back'));
    await sleep(350);
  }
  check('menu screens open by touch', visited.length >= 3, visited.join(' '));

  // ---- a run
  const start = async () => {
    await liftAll();
    await page.evaluate(() => window.__surf.debug.start(0));
    await page.waitForFunction(() => window.__surf.phase === 'run' && window.__surf.state && window.__surf.state.tick > 30, null, { timeout: 60000 });
  };
  await start();
  const game = await box('game');
  const steerY = game.y + game.h * 0.4;
  // a first touch brings the cluster up; the steering zone is the play area beside the pad, its middle neutral
  await down(1, game.x + game.w / 2, steerY);
  await sleep(500);
  await up(1);
  const pad = await box('powerpad'), grab = await box('grabbtn');
  const zl = pad.cx < game.x + game.w / 2 ? pad.x + pad.w + 8 : game.x;
  const zr = pad.cx < game.x + game.w / 2 ? game.x + game.w : pad.x - 8;
  const mid = (zl + zr) / 2;
  /** screen x for a steer of `f` (-1 hard left .. 1 hard right) */
  const sx = (f) => Math.max(zl + 3, Math.min(zr - 3, mid + f * Math.min(game.w, (zr - zl) * 1.4) * 0.31));
  await down(1, sx(1), steerY);
  await sleep(300);
  check('the pad (tall and thin) and GRAB are on screen, thumb-sized', !!pad && !!grab && pad.w >= 60 && pad.h >= 2.5 * pad.w && grab.w >= 60, pad && grab ? `pad ${Math.round(pad.w)}x${Math.round(pad.h)} grab ${Math.round(grab.w)}` : 'missing');
  // HUD pieces must not sit under the cluster
  const overlaps = await page.evaluate(() => {
    const R = (e) => e.getBoundingClientRect();
    const hit = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom && a.width > 0 && b.width > 0;
    const ctl = [document.getElementById('powerpad'), document.getElementById('grabbtn')].map(R);
    const out = [];
    for (const id of ['prog', 'scorebox', 'side', 'tubering', 'warn', 'trick', 'prompt', 'pause']) {
      const e = document.getElementById(id);
      if (!e || e.hidden || !e.getClientRects().length) continue;
      // a toast's box spans the screen; what counts is what is drawn in it
      let rects = [R(e)];
      if (id === 'trick' || id === 'warn') {
        rects = [];
        const tw = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
        for (let n = tw.nextNode(); n; n = tw.nextNode()) { const g = document.createRange(); g.selectNodeContents(n); rects.push(...g.getClientRects()); }
      }
      if (rects.some((p) => ctl.some((c) => hit(c, p)))) out.push(id);
    }
    const p = ctl[0], g = ctl[1];
    if (hit(p, g)) out.push('pad/grab');
    for (const c of ctl) if (c.left < 0 || c.top < 0 || c.right > innerWidth || c.bottom > innerHeight) out.push('off-screen');
    return out;
  });
  check('nothing overlaps the control cluster', overlaps.length === 0, overlaps.join(' '));

  // the corner of the cluster's box above GRAB is play area: a touch there steers
  {
    const hitEl = await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e ? e.id || e.className : ''; }, [grab.cx, Math.min(grab.y - 30, pad.y + 20)]);
    check('the space above GRAB belongs to the play area', hitEl === 'game' || /canvas/i.test(String(hitEl)) || hitEl === '', String(hitEl));
  }
  // steer right then left with one finger
  let s = await until((q) => q.st && q.st.vx > 1, 1500);
  check('a finger right of the middle steers right', !!s, s ? `vx ${s.st.vx.toFixed(1)}` : '');
  await move(1, sx(-1), steerY);
  s = await until((q) => q.st && q.st.vx < -1, 1500);
  check('sliding it left steers left', !!s, s ? `vx ${s.st.vx.toFixed(1)}` : '');
  await up(1);
  s = await until((q) => q.c && q.c.steer === 0 || (q.c && Math.abs(q.c.steer) < 0.3), 800);
  check('lifting it lets go', !!s);

  // back to the floor, then the pad: hold = crouch, swipe = jump
  const toFloor = async () => {
    for (let n = 0; n < 80; n++) {
      const q = await S();
      if (!q.st || q.phase !== 'run') return;
      if (Math.abs(q.st.x) < 3 && q.st.mode === 'ride') break;
      const tx = sx(q.st.x > 0 ? -0.6 : 0.6);
      if (fingers.has(1)) await move(1, tx, steerY); else await down(1, tx, steerY);
      await sleep(40);
    }
    await up(1);
  };
  await toFloor();
  await down(2, pad.cx, pad.y + pad.h * 0.7);
  s = await until((q) => q.c && q.c.padHeld && q.c.crouch && q.st && q.st.crouch, 800);
  check('holding the pad crouches', !!s);
  await page.screenshot({ path: `${out}/${name}-crouch.png` });
  const steerBefore = (await S()).c.steer;
  check('a thumb on the pad does not steer', Math.abs(steerBefore) < 0.3, `steer ${steerBefore}`);
  await sleep(350);
  await move(2, pad.cx, pad.y + pad.h * 0.7 - 20);
  await move(2, pad.cx, pad.y + pad.h * 0.7 - 45);
  s = await until((q) => q.st && q.st.mode === 'air' && q.st.launch === 'hop', 700);
  check('sliding up on the pad jumps', !!s, s ? `h ${s.st.h.toFixed(2)}` : '');
  await page.screenshot({ path: `${out}/${name}-hop.png` });
  await up(2);
  s = await until((q) => q.c && !q.c.padHeld && !q.c.padJump && !q.c.jump && !q.c.crouch, 600);
  check('lifting the thumb releases jump and crouch', !!s);
  await until((q) => q.st && q.st.mode === 'ride', 2000);
  // a quick flick
  await down(2, pad.cx, pad.y + pad.h * 0.6);
  await move(2, pad.cx, pad.y + pad.h * 0.6 - 50);
  await up(2);
  s = await until((q) => q.st && q.st.mode === 'air' && q.st.launch === 'hop', 700);
  check('a quick flick up on the pad hops', !!s);
  await until((q) => q.st && q.st.mode === 'ride', 2000);

  // ---- the lip: ride up a wall, then a trick. Retries if a hazard gets in the way.
  const lipAir = async (sideSign, trick) => {
    for (let attempt = 0; attempt < 4; attempt++) {
      let q = await S();
      if (q.phase !== 'run' || !q.st || q.st.mode === 'wiped') { await start(); await sleep(300); }
      const x = sx(sideSign);
      if (fingers.has(1)) await move(1, x, steerY); else await down(1, x, steerY);
      // the software renderer runs at about 10 frames a second: a trick that must start at the lip is begun
      // just before it, as a player who knows the wave would
      if (trick.early) { await until((z) => z.phase !== 'run' || (z.st && Math.abs(z.st.x) > 15.6), 6000, 8); await trick.early(x); }
      const a = await until((z) => z.phase !== 'run' || (z.st && z.st.mode === 'air' && z.st.launch === 'lip'), 6000, 12);
      if (!a || a.phase !== 'run') { if (process.env.PT_DEBUG) console.log('   no air:', JSON.stringify(await S())); await up(1); continue; }
      const r = await trick(a, x);
      const land = await until((z) => z.phase !== 'run' || (z.st && z.st.mode === 'ride'), 2500, 12);
      await up(1); await up(3);
      if (land && land.phase === 'run') return { a, r, land };
    }
    return null;
  };
  const W = 17.0192, A = 5.5;
  const wallFrac = (x) => Math.max(0, (Math.abs(x) - A) / (W - A));

  const before = (await S()).st;
  let res = await lipAir(1, async () => {
    await down(3, grab.cx, grab.cy);
    await up(1);
    const g = await until((z) => z.c && z.c.grab && z.c.grabButton, 500, 12);
    await page.screenshot({ path: `${out}/${name}-lip-grab.png` });
    return g;
  });
  check('riding up the wall launches off the lip', !!res);
  if (res) {
    check('GRAB in the air grabs', !!res.r);
    check('a lip air lands about half way down the wave or lower', wallFrac(res.land.st.x) <= 0.55, `landed ${(100 * (1 - wallFrac(res.land.st.x))).toFixed(0)}% down`);
    const g2 = await S();
    check('the grab scored', g2.st && g2.st.nGrabs > (before?.nGrabs ?? 0), `grabs ${g2.st?.nGrabs}`);
  }
  const flipTrick = async () => {
    const f = await until((z) => z.st && Math.abs(z.st.flip) > 20, 600, 12);
    await page.screenshot({ path: `${out}/${name}-lip-flip.png` });
    return f;
  };
  flipTrick.early = (x) => move(1, x, steerY - 70);
  res = await lipAir(-1, flipTrick);
  if (res) {
    check('pushing the steering finger up in a lip air flips', !!res.r);
    const z = await S();
    check('the flip landed', z.st && z.st.nFlips >= 1, `flips ${z.st?.nFlips} stumbles ${z.st?.nStumble}`);
  } else check('pushing the steering finger up in a lip air flips', false, 'no lip air');
  res = await lipAir(1, async (a, x) => {
    let any = null;
    // sent in one burst: at the software renderer's frame rate a move per frame would outlast the air
    const sent = [];
    for (let i = 1; i <= 14; i++) {
      const ang = -Math.PI / 2 - (i / 12) * Math.PI * 2;
      sent.push(move(1, x - 40 + 36 * Math.cos(ang), steerY + 36 + 36 * Math.sin(ang)));
    }
    await Promise.all(sent);
    // the drawn circle must be read as a spin. (Whether it still fits the air depends on the frame rate here:
    // the sim starts a turn only if it can finish. Landing drawn spins is the finger bots' job, web/test/finger-bot.test.ts.)
    any = await until((z) => z.c && z.c.spin !== 0 && z.c.gesture, 500, 10);
    await page.screenshot({ path: `${out}/${name}-lip-spin.png` });
    return any;
  });
  if (res) {
    check('a circle drawn in a lip air is read as a spin', !!res.r);
    check('and the rider lands on his feet', res.land.st.mode === 'ride');
  } else check('a circle drawn in a lip air is read as a spin', false, 'no lip air');

  // ---- pause by touch releases everything
  let q = await S();
  if (q.phase !== 'run') await start();
  await down(2, pad.cx, pad.y + pad.h * 0.7);
  await sleep(120);
  const pb = await box('pause');
  await page.touchscreen.tap(pb.cx, pb.cy);
  s = await until((z) => z.phase === 'pause', 1500);
  check('the pause button pauses', !!s);
  await page.screenshot({ path: `${out}/${name}-pause.png` });
  await liftAll();
  const resume = await page.evaluate(() => { const e = document.querySelector('#screen [data-act="resume"]'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  if (resume) await page.touchscreen.tap(resume.x, resume.y); else await page.evaluate(() => window.__surf.debug.act('resume'));
  s = await until((z) => z.phase === 'run', 6000);
  check('resume returns to the run', !!s);
  s = await until((z) => z.c && !z.c.crouch && !z.c.jump && !z.c.padHeld, 800);
  check('nothing is held after the pause', !!s);

  // ---- frame time over two seconds of riding
  const ft = await page.evaluate(() => new Promise((done) => {
    const ts = []; let last = performance.now();
    const f = (t) => { ts.push(t - last); last = t; if (ts.length < 90) requestAnimationFrame(f); else { ts.sort((a, b) => a - b); done({ med: ts[45], p95: ts[85] }); } };
    requestAnimationFrame(f);
  }));
  console.log(`     ${name}: frame time (software renderer, for comparison only) median ${ft.med.toFixed(1)} ms, p95 ${ft.p95.toFixed(1)} ms`);
  await page.screenshot({ path: `${out}/${name}-run.png` });
  await liftAll();

  // ---- wipeout, revive or retry, and the results screen, all by touch
  const tapAct = async (act) => {
    const r = await page.evaluate((a) => { const e = document.querySelector(`#screen [data-act="${a}"], #screen [data-act^="${a}:"]`); if (!e || e.disabled) return null; const q = e.getBoundingClientRect(); return q.width ? { x: q.left + q.width / 2, y: q.top + q.height / 2, w: q.width, h: q.height } : null; }, act);
    if (!r) return false;
    await page.touchscreen.tap(r.x, r.y);
    return true;
  };
  const smallOn = async (label) => {
    const small = await page.evaluate(() => [...document.querySelectorAll('#screen button, #screen [data-act]')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.width < 40 || r.height < 40); }).map((e) => `${e.dataset.act ?? e.id}:${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`));
    if (small.length) check(`touch targets on '${label}' are at least 40 px`, false, small.slice(0, 6).join(' '));
  };
  // ride the right wall with a thumb held until something ends the run (rocks and the lip see to it), or two minutes pass
  if ((await S()).phase !== 'run') await start();
  await down(1, sx(0.5), steerY);
  s = await until((z) => z.phase === 'wiped' || z.phase === 'over', 120000, 200);
  await up(1);
  if (s && s.phase === 'wiped') {
    await sleep(900);
    await page.screenshot({ path: `${out}/${name}-wipeout.png` });
    await smallOn('wipeout');
    const ticks = s.st.tick;
    check('the wipeout screen offers retry by touch', await tapAct('retry'));
    s = await until((z) => z.phase === 'run' && z.st && z.st.tick < ticks && z.st.mode === 'ride', 8000);
    check('retry starts a fresh run', !!s);
    s = await until((z) => z.c && !z.c.crouch && !z.c.jump && !z.c.grab && Math.abs(z.c.steer) < 0.3, 1000);
    check('nothing is held at the start of the retry', !!s);
  } else check('the run ended in a wipeout or a finish', !!s, s ? s.phase : 'still riding');
  // to the finish line: skip ahead (a debug hook), ride the last stretch
  if ((await S()).phase === 'run') {
    await page.evaluate(() => { const s = window.__surf; s.debug.warp(s.course.length - 120); });
    s = await until((z) => z.phase === 'over' || z.phase === 'wiped', 30000, 100);
    if (s && s.phase === 'wiped') { await sleep(600); await tapAct('results'); s = await until((z) => z.phase === 'over', 5000); }
    check('the run reaches the results screen', !!s && s.phase === 'over');
    await sleep(2500);
    await page.screenshot({ path: `${out}/${name}-results.png` });
    await smallOn('results');
    check('results offers the menu by touch', await tapAct('menu'));
    s = await until((z) => z.phase === 'menu', 5000);
    check('and the menu comes back', !!s);
  }
  await ctx.close();
}
await browser.close();
const failed = results.filter((r) => !r[2]);
console.log(`\n${results.length - failed.length} of ${results.length} checks passed`);
console.log(errors.length ? 'console errors:\n' + [...new Set(errors)].join('\n') : 'no console errors');
process.exit(failed.length || errors.length ? 1 : 0);
