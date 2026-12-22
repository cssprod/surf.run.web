// Local, read-only review. Run with node tools/ride-review.mjs 1 > review.json
// Candidate pairs use compiled metres. A miss means review, never proof of impossibility.
import { createServer } from 'vite';

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
try {
  const { ALL_LEVELS } = await server.ssrLoadModule('/../levels/index.ts');
  const { compileLevel, EV, STOCK: t, replayMatches, runReplay, score } =
    await server.ssrLoadModule('/../sim/src/index.ts');
  const { planBot, runBot, scoreBot, trickBot } = await server.ssrLoadModule('/../tools/bots.ts');
  const runs = [], routes = [];
  const hazards = new Set(['rock', 'ice', 'coral', 'kelp', 'surfer', 'jetski']);
  const seed = Number(process.argv[2] ?? 1);
  if (!Number.isSafeInteger(seed) || seed < 1 || seed > 0xffffffff) throw new Error('Pass a positive 32-bit seed');
  for (const level of ALL_LEVELS) {
    const c = compileLevel(level, t);
    const strategies = {
      route: planBot(c, t, { seed, air: ['none'] }),
      spin: planBot(c, t, { seed, arm: true, air: ['spin'] }),
      varied: trickBot(c, t, seed),
      chain: scoreBot(c, t, seed),
    };
    for (const [strategy, bot] of Object.entries(strategies)) {
      let trickPoints = 0, clean = 0, first500 = null;
      const { end: s, replay } = runBot(c, t, bot, { seed, record: true, onStep(st) {
        if ((st.ev & EV.LAND) && st.lastTrick > 0) {
          trickPoints += st.lastTrick;
          if (st.lastLabel.startsWith('Clean ')) clean++;
        }
        if (first500 === null && st.s >= 500) first500 = score(st, t);
      } });
      if (!replayMatches(replay, runReplay(replay, compileLevel(level, t)))) {
        throw new Error('Replay mismatch in ' + c.id + ' / ' + strategy);
      }
      const total = score(s, t);
      runs.push({ level: c.id, strategy, seed, mode: s.mode, cause: s.cause, ticks: s.tick,
        total, first500, perMinute: Math.round(total * 60 * t.tickHz / s.tick),
        distance: Math.floor(s.s), coinPoints: s.coins * t.coinScore, trickPoints,
        otherPoints: s.points - trickPoints, peakCombo: s.bestCombo, clean, tricks: s.nTricks,
        near: s.nNear, stumbles: s.nStumble, shieldsUsed: s.nShield });
    }
    const obstacles = c.items.filter(i => hazards.has(i.t));
    for (const [idx, a] of c.items.entries()) {
      if (a.t !== 'dollar' || a.air) continue;
      const b = obstacles.find(i => i.s >= a.s && i.s - a.s <= 16 && Math.abs(i.x - a.x) <= 1.2);
      if (!b) continue;
      let speed = null, hit = false, assisted = false;
      const bot = planBot(c, t, { want: new Set([idx]), avoid: ['magnet', 'foil', 'nitro', 'wax'] });
      const { end } = runBot(c, t, bot, { untilS: a.s + 30, onStep(s) {
        if (s.hits.includes(idx)) speed = s.v;
        if (speed === null) return;
        if (s.ev & (EV.WIPE | EV.STUMBLE | EV.SHIELD)) hit = true;
        if (s.magnetT || s.foilT || s.nitroT || s.invulnT) assisted = true;
      } });
      routes.push({ level: c.id, idx, s: a.s, x: a.x, hazard: b.t, gap: b.s - a.s,
        speed, secondsToHazard: speed ? (b.s - a.s) / speed : null, hit, assisted,
        clear: speed !== null && !hit && !assisted && end.s >= a.s + 30 });
    }
  }
  process.stdout.write(JSON.stringify({ runs, routes }, null, 2) + '\n');
} finally {
  await server.close();
}
