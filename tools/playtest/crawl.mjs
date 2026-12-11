// Screen crawler (docs/bot-plan.md item 2). Walks every screen reachable from
// the home screen by tapping its real buttons (read from the page, so a new
// button or screen is crawled without editing this file), then the run screens
// (pause, wipeout, results), at four sizes, with a new player's save and a
// rich one. On every screen it checks:
//   - no console error or uncaught exception;
//   - a way back (a Back button, or Escape leaves the screen);
//   - touch targets at least 44 px (buttons, inputs, tabs);
//   - nothing outside the screen sideways, no clipped text;
//   - the screen opens within 300 ms of the tap (wall clock, software GL);
//   - the save is unchanged by screens that only show things.
// Writes a screenshot of every screen and a findings list to the out dir.
//   npm run dev                                   (in another shell)
//   node tools/playtest/crawl.mjs [baseUrl] [outDir] [sizes]   sizes: comma list of names below
import fs from 'node:fs';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const base = process.argv[2] ?? 'http://localhost:5173';
const out = process.argv[3] ?? 'playtest-out/crawl';
const SIZES = {
  small: { width: 320, height: 568 },
  phone: { width: 390, height: 844 },
  landscape: { width: 844, height: 390 },
  tablet: { width: 820, height: 1180 },
};
const pick = (process.argv[4] ?? Object.keys(SIZES).join(',')).split(',');
fs.mkdirSync(out, { recursive: true });

// acts the crawler never taps: they wipe the save, open the share sheet or a download
const SKIP = /^(fresh|beta-share|beta-file|reset|wipe|erase)/;
// acts that may change the save on purpose (anything else must leave it as it was)
const WRITES = /^(buy|equip|claim|tab|grab|board|swap|setting|s-|sound|music|vib|hand|tilt|assist|online|headstart|beta|calibrate|name|reroll|keepnewer|pick|deck|wake|shorts)/;

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const findings = [];
const seen = new Set();
const note = (size, save, screen, kind, what) => {
  const key = `${screen}|${kind}|${what}`;
  if (seen.has(key + size)) return;
  seen.add(key + size);
  findings.push({ size, save, screen, kind, what });
};

for (const sizeName of pick) {
  for (const saveKind of ['new', 'rich']) {
    const vp = SIZES[sizeName];
    const ctx = await browser.newContext({ viewport: vp, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    let errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    const S = () => page.evaluate(() => ({ screen: window.__surf?.screen ?? null, phase: window.__surf?.phase ?? 'boot' }));
    const ready = () => page.waitForFunction(() => window.__surf && window.__surf.screen !== undefined, null, { timeout: 60000 });

    await page.goto(base + '/', { waitUntil: 'load' });
    await ready();
    await page.waitForTimeout(800);
    if (saveKind === 'rich') {
      // a player a few weeks in: every level done, a full wallet, a high level
      await page.evaluate(() => {
        const s = structuredClone(window.__surf.save);
        s.coins = 99999; s.gems = 999; s.xp = 5e6; s.runs = 120;
        for (const id of ['sunset-cove', 'coral-shallows', 'bioluminescent-night', 'hurricane-alley', 'arctic-fjord', 'lava-tubes']) {
          s.best[id] = { score: 20000, dist: 3000, done: true, stars: 3, gemMask: 7 };
        }
        localStorage.setItem('surfrun.save', JSON.stringify(s));
      });
      await page.reload({ waitUntil: 'load' });
      await ready();
      await page.waitForTimeout(800);
      const c = await page.evaluate(() => window.__surf.save.coins);
      if (c !== 99999) note(sizeName, saveKind, 'boot', 'setup', `rich save not loaded (coins ${c})`);
    }

    const acts = () => page.evaluate(() => [...document.querySelectorAll('#screen [data-act]')]
      .filter((e) => !e.disabled && e.getClientRects().length > 0)
      .map((e) => e.getAttribute('data-act')));
    const tap = async (act) => {
      const r = await page.evaluate((a) => {
        const e = document.querySelector(`#screen [data-act="${CSS.escape(a)}"]`);
        if (!e) return null;
        e.scrollIntoView({ block: 'center' });
        const q = e.getBoundingClientRect();
        return [q.left + q.width / 2, q.top + q.height / 2];
      }, act);
      if (!r) return false;
      await page.touchscreen.tap(r[0], r[1]);
      return true;
    };
    const quitRun = async () => {
      // pause the run (Escape), then Quit; a results or wipeout screen has Menu
      for (let i = 0; i < 8; i++) {
        const s = await S();
        if (s.phase === 'menu') return;
        if (!s.screen) await page.keyboard.press('Escape');
        else {
          const did = await page.evaluate(() => { const d = window.__surf.debug; for (const a of ['quit', 'menu']) if (document.querySelector(`#screen [data-act="${a}"]`)) { d.act(a); return true; } return false; });
          if (!did) await page.keyboard.press('Escape'); // e.g. Settings opened from Pause: back to Pause first
        }
        await page.waitForTimeout(400);
      }
      note(sizeName, saveKind, 'run', 'stuck', `cannot leave a run: ${JSON.stringify(await S())}`);
    };
    const home = async () => {
      await quitRun();
      for (let i = 0; i < 6; i++) {
        if ((await S()).screen === 'home') return true;
        await page.keyboard.press('Escape');
        await page.waitForTimeout(250);
      }
      // last resort: the menu act of a results or wipeout screen
      if ((await S()).screen !== 'home') { await tap('menu') || await tap('back'); await page.waitForTimeout(300); }
      return (await S()).screen === 'home';
    };
    const saveNow = () => page.evaluate(() => JSON.stringify({ ...window.__surf.save, daily: undefined, stats: undefined }));

    // ------------------------------------------------------ per-screen checks
    const inspect = async (name) => {
      // measure the settled layout: entrance animations scale buttons for a moment
      await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity), null, { timeout: 3000 }).catch(() => {});
      const r = await page.evaluate(() => {
        const vw = innerWidth, vh = innerHeight;
        const lab = (e) => (e.getAttribute('data-act') || e.getAttribute('aria-label') || e.id || e.textContent || e.tagName).trim().replace(/\s+/g, ' ').slice(0, 40);
        const small = [], outside = [], clipped = [];
        for (const e of document.querySelectorAll('#screen button, #screen [data-act], #screen input, #screen select, #screen [role="tab"]')) {
          if (e.getClientRects().length === 0 || e.type === 'hidden') continue;
          // a switch or input inside a label row is tapped anywhere on the row
          const q = (e.closest('label') ?? e).getBoundingClientRect();
          if (q.width === 0 || q.height === 0) continue;
          // a range input's box is the track: judge its height by the thumb, which the kit makes 28 px+ with padding
          const minH = e.type === 'range' ? 24 : 44;
          if (q.width < 43.5 || q.height < minH - 0.5) small.push(`${lab(e)} ${Math.round(q.width)}x${Math.round(q.height)}`);
          // a control below the bottom (or above the top) that no scroller can bring into view
          if (q.bottom > vh + 1 || q.top < -1) {
            let p = e.parentElement, scroller = false;
            while (p) { const o = getComputedStyle(p).overflowY; if ((o === 'auto' || o === 'scroll') && p.scrollHeight > p.clientHeight) { scroller = true; break; } p = p.parentElement; }
            if (!scroller && document.scrollingElement.scrollHeight <= vh) outside.push(`${lab(e)} y ${Math.round(q.top)}..${Math.round(q.bottom)}`);
          }
        }
        for (const e of document.querySelectorAll('#screen *')) {
          if (e.getClientRects().length === 0) continue;
          const q = e.getBoundingClientRect();
          if (q.width === 0) continue;
          const cs = getComputedStyle(e);
          if (cs.position === 'fixed' && cs.visibility === 'hidden') continue;
          // sideways overflow of the page (vertical scrolling is fine)
          if (q.right > vw + 1 || q.left < -1) {
            // ignore children of a sideways scroller (a carousel)
            let p = e.parentElement, scroller = false;
            while (p && p.id !== 'screen') { const o = getComputedStyle(p).overflowX; if (o === 'auto' || o === 'scroll' || o === 'hidden') { scroller = true; break; } p = p.parentElement; }
            if (!scroller) outside.push(`${lab(e)} ${Math.round(q.left)}..${Math.round(q.right)}`);
          }
          // text cut off by its own box (an ellipsis is a choice, not a clip)
          if (e.children.length === 0 && e.textContent.trim() && cs.textOverflow !== 'ellipsis' &&
              (cs.overflow === 'hidden' || cs.overflowX === 'hidden') && e.scrollWidth > e.clientWidth + 2) clipped.push(lab(e));
        }
        const back = !!document.querySelector('#screen [data-act="back"], #screen [data-act="menu"], #screen [data-act="resume"]');
        return { small, outside: outside.slice(0, 6), clipped: clipped.slice(0, 6), back };
      });
      for (const x of r.small) note(sizeName, saveKind, name, 'small target', x);
      for (const x of r.outside) note(sizeName, saveKind, name, 'off screen', x);
      for (const x of r.clipped) note(sizeName, saveKind, name, 'clipped', x);
      return r;
    };
    const shot = async (name) => {
      const f = `${out}/${sizeName}-${saveKind}-${name.replace(/[^a-z0-9-]+/gi, '_')}.png`;
      if (!fs.existsSync(f)) await page.screenshot({ path: f });
    };
    const flushErrors = (where) => { for (const e of errors) note(sizeName, saveKind, where, 'console error', e.slice(0, 160)); errors = []; };

    // ------------------------------------------------------ menu crawl (breadth first)
    await home();
    const paths = new Map([['home', []]]);
    const queue = ['home'];
    await inspect('home'); await shot('home');
    const tried = new Set();
    let taps = 0;
    while (queue.length && taps < 400) {
      const from = queue.shift();
      const path = paths.get(from);
      if (!(await home())) { note(sizeName, saveKind, from, 'stuck', 'cannot get back to home'); break; }
      for (const a of path) await tap(a), await page.waitForTimeout(300);
      const list = (await acts()).filter((a) => !SKIP.test(a));
      for (const act of list) {
        const key = `${from}>${act}`;
        if (tried.has(key)) continue;
        tried.add(key);
        taps++;
        await home();
        for (const a of path) await tap(a), await page.waitForTimeout(300);
        const before = await saveNow();
        const s0 = await S();
        const t0 = Date.now();
        if (!(await tap(act))) continue;
        let s1 = await S();
        while (Date.now() - t0 < 1500 && s1.screen === s0.screen && s1.phase === s0.phase) { await page.waitForTimeout(30); s1 = await S(); }
        const ms = Date.now() - t0;
        await page.waitForTimeout(250);
        s1 = await S();
        flushErrors(`${from} > ${act}`);
        if (process.env.CRAWL_DEBUG) console.log(`  ${from} > ${act}: ${s0.screen}/${s0.phase} -> ${s1.screen}/${s1.phase} ${ms} ms`);
        if (s1.phase !== 'menu') { await quitRun(); continue; } // a run: crawled separately below
        const name = s1.screen ?? '(none)';
        if (name !== s0.screen && ms > 300) note(sizeName, saveKind, name, 'slow', `${from} > ${act} took ${ms} ms`);
        // tab-like acts stay on the screen: inspect the new layout too
        await inspect(name);
        const variant = name === s0.screen ? `${name}~${act.split(':')[0]}` : name;
        await shot(name === s0.screen ? `${name}-${act}` : name);
        if (!WRITES.test(act) && name !== s0.screen) {
          const after = await saveNow();
          if (after !== before) note(sizeName, saveKind, name, 'save changed', `by ${from} > ${act}`);
        }
        if (name !== s0.screen && !paths.has(name)) {
          paths.set(name, [...path, act]);
          queue.push(name);
          // a way back
          const r = await inspect(name);
          await page.keyboard.press('Escape');
          await page.waitForTimeout(300);
          const s2 = await S();
          if (s2.screen === name && !r.back) note(sizeName, saveKind, name, 'no way back', 'no Back button and Escape does nothing');
        }
        void variant;
      }
    }

    // ------------------------------------------------------ run screens: pause, wipeout, results
    const runScreen = async (label, setup) => {
      await home();
      await page.evaluate(() => window.__surf.debug.start(0));
      await page.waitForFunction(() => window.__surf.phase === 'run' && window.__surf.state && window.__surf.state.tick > 30, null, { timeout: 60000 }).catch(() => {});
      const name = await setup();
      flushErrors(label);
      if (!name) { note(sizeName, saveKind, label, 'unreached', 'the crawler could not open it'); return; }
      await inspect(name); await shot(name);
      for (const act of (await acts()).filter((a) => !SKIP.test(a))) {
        // each button of the run screen, from a fresh copy of that screen
        await home();
        await page.evaluate(() => window.__surf.debug.start(0));
        await page.waitForFunction(() => window.__surf.phase === 'run' && window.__surf.state && window.__surf.state.tick > 30, null, { timeout: 60000 }).catch(() => {});
        if (!(await setup())) break;
        await tap(act);
        await page.waitForTimeout(500);
        flushErrors(`${name} > ${act}`);
        const s = await S();
        if (s.screen) { await inspect(s.screen); await shot(s.screen); }
      }
    };
    await runScreen('pause', async () => {
      await page.keyboard.press('Escape');
      await page.waitForTimeout(400);
      return (await S()).screen === 'pause' ? 'pause' : null;
    });
    await runScreen('wipeout', async () => {
      // steer hard into the wall side until something hits (no revive taken)
      // just before the first hard hazard in the rider's lane (he starts in the middle and holds still)
      await page.evaluate(() => {
        const st = window.__surf.state;
        const h = window.__surf.course.items.find((i) => ['rock', 'coral', 'kelp', 'ice'].includes(i.t) && Math.abs(i.x - st.x) < 0.5 && i.s > st.s + 20);
        if (h) window.__surf.debug.warp(h.s - 6);
      });
      const ok = await page.waitForFunction(() => window.__surf.screen === 'wipeout', null, { timeout: 25000 }).then(() => true, () => false);
      return ok ? 'wipeout' : null;
    });
    await runScreen('results', async () => {
      await page.evaluate(() => window.__surf.debug.warp(window.__surf.course.length - 3));
      const ok = await page.waitForFunction(() => window.__surf.screen === 'results', null, { timeout: 25000 }).then(() => true, () => false);
      return ok ? 'results' : null;
    });
    flushErrors('end');
    console.log(`${sizeName}/${saveKind}: ${paths.size} screens, ${taps} taps (${[...paths.keys()].join(', ')})`);
    await ctx.close();
  }
}
await browser.close();

fs.writeFileSync(`${out}/findings.json`, JSON.stringify(findings, null, 1));
const byKind = {};
for (const f of findings) (byKind[f.kind] ??= []).push(f);
for (const [k, list] of Object.entries(byKind)) {
  console.log(`\n${k} (${list.length})`);
  const uniq = new Map();
  for (const f of list) { const key = `${f.screen}: ${f.what}`; uniq.set(key, [...(uniq.get(key) ?? []), `${f.size}/${f.save}`]); }
  for (const [key, where] of uniq) console.log(`  ${key}  [${where.join(' ')}]`);
}
process.exit(findings.length ? 1 : 0);
