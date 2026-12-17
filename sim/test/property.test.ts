// Property test of sim-spec 15: 10,000 seeded random-input runs. No NaN, the
// state invariants hold every tick, and record -> JSON -> replay gives the
// identical end state. Seeded with the sim's own generator: deterministic.
import { describe, expect, it } from 'vitest';
import {
  BOARDS, DEFAULT_TUNING, EV, Recorder, applyLoadout, buildEndless, compileLevel, createState, halfWidth, quantize,
  replayMatches, rng, runReplay, step, wallFrac,
  type Chunk, type Course, type Input, type Item, type LevelData, type Replay, type SimState, type Tuning,
} from '../src/index';

const T = DEFAULT_TUNING;
const W = halfWidth(T);
const RUNS = 10000;
const TICKS = 240;

const ALL_IDS = ['dollar', 'pearl', 'wax', 'foil', 'magnet', 'double', 'nitro', 'rock', 'coral', 'kelp', 'ice', 'surfer', 'jetski',
  'jelly', 'gust', 'berg', 'bolt', 'ramp', 'vent', 'prompt'];

/** A random but seeded format-2 level: short chunks, every item id, tubes with and without loops, narrow chunks. */
function randomLevel(seed: number, id: string): LevelData {
  const r = rng(seed);
  const chunks: Chunk[] = [];
  let gem = 0;
  for (let ci = 0; ci < 12; ci++) {
    const tube = ci % 3 === 1;
    const length = tube ? 120 : 50 + Math.floor(r() * 40);
    const items: Item[] = [];
    const n = 6 + Math.floor(r() * 14);
    for (let i = 0; i < n; i++) {
      const t = ALL_IDS[Math.floor(r() * ALL_IDS.length)]!;
      const it: Item = { t, s: Math.floor(r() * length * 10) / 10, x: Math.floor((r() * 2 - 1) * 1000) / 1000 };
      if (r() < 0.2) it.air = true;
      if (t === 'jetski' && r() < 0.6) it.leap = true;
      if (t === 'gust' || t === 'berg') { if (r() < 0.5) it.push = (r() * 2 - 1) * 12; if (r() < 0.5) it.len = 1 + r() * 40; }
      if (t === 'pearl' && gem < 30) it.gem = gem++;
      items.push(it);
    }
    const ch: Chunk = { id: `${id}-${ci}`, length, items };
    if (tube) { ch.closeOut = [25 + Math.floor(r() * 5), 92 - Math.floor(r() * 5)]; ch.tubeLoops = r() < 0.5 ? 1 : 0; }
    if (r() < 0.3) ch.radius = 2.5 + r() * 2;
    if (r() < 0.5) ch.waveSpeed = 10 + Math.floor(r() * 8);
    chunks.push(ch);
  }
  return { format: 2, id, name: id, sky: '#000', water: '#000', chunks };
}

const levels = [randomLevel(1, 'pa'), randomLevel(2, 'pb'), randomLevel(3, 'pc'), randomLevel(4, 'pd')];
const courses: Course[] = [
  ...levels.map((l) => compileLevel(l)),
  buildEndless(levels, 77, T, { total: 15000, campaign: 3 }),
];

const COUNTERS = ['nAirs', 'nTricks', 'nSpins', 'n720', 'nFlips', 'nGrabs', 'bestTrick', 'nLoops', 'bestTubeLoops', 'nTubes',
  'nPerfect', 'nNear', 'nSmash', 'nDodge', 'nDuck', 'nStumble', 'nShield', 'nRamp', 'nLipL', 'nLipR', 'airTicks', 'wallTicks',
  'topSpeed', 'revives', 'coins', 'gems', 'tick', 'bestCombo', 'nextItem', 'seg', 'speedLevel'] as const;
const TIMERS = ['foilT', 'magnetT', 'doubleT', 'nitroT', 'invulnT', 'foamT', 'duckT', 'duckCd', 'comboT', 'jumpBuf', 'charge'] as const;
const ALL_EV = Object.values(EV).reduce((m, b) => m | b, 0);

function tuningFor(i: number, r: () => number, c: Course): Tuning {
  const board = BOARDS[i % BOARDS.length]!;
  const t = applyLoadout(T, board, {}, 1 + Math.floor(r() * 20), 1 + Math.floor(r() * 7));
  const borders = c.segs.length;
  return {
    ...t,
    reviveMax: Math.floor(r() * 3),
    startShields: r() < 0.3 ? 1 : 0,
    startDist: r() < 0.9 ? c.segs[Math.floor(r() * borders)]!.s0 : 0,
    headStartTime: r() < 0.1 ? 2 : 0,
  };
}

/** Random held inputs: each lasts 1 to 30 ticks. */
function inputs(r: () => number): () => Input {
  let left = 0;
  let cur: Input = { steer: 0, jump: false, crouch: false, revive: false, spin: 0, flip: 0, grab: false };
  return () => {
    if (left <= 0) {
      left = 1 + Math.floor(r() * 30);
      cur = {
        steer: (r() * 2.4 - 1.2), jump: r() < 0.35, crouch: r() < 0.25, revive: r() < 0.5,
        spin: r() < 0.3 ? (r() < 0.5 ? -1 : 1) : 0, flip: r() < 0.15 ? (r() < 0.5 ? -1 : 1) : 0, grab: r() < 0.25,
      };
    }
    left -= 1;
    return cur;
  };
}

function checkInvariants(prev: SimState, st: SimState, c: Course, t: Tuning): void {
  for (const [k, v] of Object.entries(st)) {
    if (typeof v === 'number' && !Number.isFinite(v)) throw new Error(`${k} = ${v}`);
  }
  if (!(st.x <= W && st.x >= -W)) throw new Error(`|x| > W: ${st.x}`);
  if (!(st.h >= 0)) throw new Error(`h < 0: ${st.h}`);
  if (st.mode === 'ride' && (st.h !== 0 || st.vh !== 0)) throw new Error('riding above the water');
  if (!(st.v > 0 && st.v <= Math.max(t.speedCap, t.endlessV4) * t.nitroMul)) throw new Error(`v = ${st.v}`);
  for (const k of COUNTERS) if (st[k] < prev[k]) throw new Error(`${k} fell ${prev[k]} -> ${st[k]}`);
  for (const k of TIMERS) if (st[k] < 0) throw new Error(`${k} < 0`);
  if (st.tick !== prev.tick && st.tick !== prev.tick + 1) throw new Error('tick jumped');
  if (st.tick === prev.tick && !(prev.mode === 'wiped' || prev.mode === 'done')) throw new Error('a live state did not advance');
  if (prev.mode === 'done' && st.mode !== 'done') throw new Error('left done');
  if ((st.ev & ~ALL_EV) !== 0) throw new Error(`unknown ev bits ${st.ev}`);
  if (st.shield < 0 || st.shield > Math.max(t.shieldMax, t.startShields)) throw new Error(`shield ${st.shield}`);
  if (st.revives > t.reviveMax) throw new Error('too many revives');
  if ((st.mode === 'wiped') !== (st.cause !== '')) throw new Error(`mode ${st.mode} with cause '${st.cause}'`);
  if (st.combo < 0 || st.gems > c.gems || st.coins > c.coinsPlaced) throw new Error('counts out of range');
  let last = -1;
  for (const h of st.hits) {
    if (!(h > last && h < c.items.length)) throw new Error(`hits ${st.hits.join(',')}`);
    last = h;
  }
  // the lip drop (sim-spec 6.4): only a lip air has a lip side, it always moves down the face it left at
  // lipDropSpeed or more, and it lands at least half way down that wall
  if (st.mode === 'ride' && (st.lipSide !== 0 || st.launch !== '')) throw new Error(`riding with launch '${st.launch}' lipSide ${st.lipSide}`);
  if (st.lipSide !== 0 && st.launch !== 'lip') throw new Error(`lipSide ${st.lipSide} in a '${st.launch}' air`);
  if (st.mode === 'air' && st.launch === 'lip') {
    if (st.lipSide !== 1 && st.lipSide !== -1) throw new Error(`lip air with lipSide ${st.lipSide}`);
    if (-st.lipSide * st.vx < t.lipDropSpeed) throw new Error(`lip air moving ${-st.lipSide * st.vx} m/s down the face`);
  }
  if (prev.mode === 'air' && prev.launch === 'lip' && st.mode === 'ride' && wallFrac(st.x, t) > 0.5) {
    throw new Error(`a lip air landed ${wallFrac(st.x, t).toFixed(3)} up the wall`);
  }
  // the lip launches once per trip up the face (6.5): a lip launch needs an armed lip and disarms it;
  // an unarmed rider has not been below the re-arm line; a snap is a riding rider turned back at the lip
  if ((st.ev & EV.LAUNCH) && st.launch === 'lip' && (!prev.lipArmed || st.lipArmed) && !(prev.mode === 'wiped')) throw new Error('a lip launch without an armed lip');
  // (a hop may start on the snap tick: 6.6 runs after 6.5)
  const hopped = st.mode === 'air' && st.launch === 'hop' && (st.ev & EV.LAUNCH) !== 0;
  if (st.ev & EV.SNAP && ((st.mode !== 'ride' && !hopped) || prev.lipArmed || st.lipArmed)) throw new Error('a snap with an armed lip or off the water');
  // a spin never stumbles: a stumble on a landing tick needs an unfinished flip or a soft item hit this tick
  if ((st.ev & EV.STUMBLE) && (st.ev & EV.LAND)) {
    const soft = st.hits.some((h) => c.items[h]!.t === 'kelp' || c.items[h]!.t === 'jelly');
    if (!soft && prev.flip === 0) throw new Error('a spin stumbled');
  }
}

describe(`property: ${RUNS} seeded random-input runs`, () => {
  it('no NaN, invariants hold, record -> JSON -> replay is identical', () => {
    const modes = new Map<string, number>();
    let ticks = 0;
    let seen = 0;
    for (let i = 0; i < RUNS; i++) {
      const r = rng(0x5eed0000 + i);
      const c = courses[i % courses.length]!;
      const t = tuningFor(i, r, c);
      const next = inputs(r);
      const rec = new Recorder();
      let st = createState(c, t);
      const len = i % 20 === 0 ? 900 : TICKS; // some long runs, so a combo can time out
      for (let n = 0; n < len; n++) {
        const inp = quantize(next());
        rec.push(inp);
        const nx = step(st, inp, t, c);
        try {
          checkInvariants(st, nx, c, t);
        } catch (e) {
          throw new Error(`run ${i} tick ${nx.tick}: ${(e as Error).message}`);
        }
        seen |= nx.ev;
        st = nx;
      }
      ticks += st.tick;
      const key = st.mode === 'wiped' ? `wiped:${st.cause}` : st.mode;
      modes.set(key, (modes.get(key) ?? 0) + 1);
      const rp = JSON.parse(JSON.stringify(rec.finish(c, t, st, c.endless ? 'endless' : 'level', c.endless ? 77 : undefined))) as Replay;
      const end = runReplay(rp, c);
      if (!replayMatches(rp, end)) throw new Error(`run ${i}: replay does not match`);
      // a stopped state stepped again only clears its per-tick ev and hits
      const norm = (x: SimState): SimState => (x.mode === 'wiped' || x.mode === 'done' ? { ...x, ev: 0, hits: [] } : x);
      expect(norm(end)).toEqual(norm(st));
    }
    // the runs really exercise the rules
    expect(ticks).toBeGreaterThan(RUNS * TICKS * 0.5);
    // a random masher never holds a coin line for coinRunEvery coins: COIN_RUN is proven by sim.test 7.3 and the bots
    const missing = Object.entries(EV).filter(([k, b]) => (seen & b) === 0 && k !== 'COIN_RUN').map(([k]) => k);
    expect(missing).toEqual([]);
    expect([...modes.keys()].filter((k) => k.startsWith('wiped:')).length).toBeGreaterThanOrEqual(5);
  }, 600000);
});
