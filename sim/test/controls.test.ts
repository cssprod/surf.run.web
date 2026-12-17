// Bots on the whole control set, on the real levels (the property test does
// the same on random levels). Two kinds:
//   - the show-off bot (tools/bots.ts): a planner that takes every big air the
//     level offers and does a seeded pick of every trick in it. Across seeds it
//     must use every input the sim has, on every level, and replay exactly;
//   - the masher: seeded random inputs from many start points of every level
//     (and Endless), with revives. Whatever a player's thumbs do, the rules
//     must hold on every tick.
import { describe, expect, it } from 'vitest';
import { ALL_LEVELS } from '../../levels/index';
import { runBot, showOffBot } from '../../tools/bots';
import {
  BOARDS, DEFAULT_TUNING, EV, Recorder, applyLoadout, buildEndless, compileLevel, createState, halfWidth, inTubeAt, noLaunchAt,
  quantize, replayMatches, rng, runReplay, step, summarize, tubeK, wallFrac,
  type Course, type Input, type Replay, type SimState, type Tuning,
} from '../src/index';

const T = DEFAULT_TUNING;
const W = halfWidth(T);
const SLOW = 600_000;

describe('the show-off bot uses every control', () => {
  const lips = { left: 0, right: 0, ramps: 0 };
  it.each(ALL_LEVELS.map((L) => [L.id, L] as const))('%s: hops, ducks, both lips, perfect launches, spins, flips and grabs; replays exactly', (_id, L) => {
    // the Fish: enough pop for a 720 (the Longboard's lip air is one turn long)
    const t = applyLoadout(T, BOARDS.find((b) => b.id === 'fish')!, {}, 99, 2);
    const c = compileLevel(L, t);
    const sum = { airs: 0, tricks: 0, spins: 0, flips: 0, grabs: 0, perfects: 0, ducks: 0, lipLeft: 0, lipRight: 0, ramps: 0, hops: 0, front: 0, back: 0, cw: 0, ccw: 0, charged: 0, finished: 0 };
    for (const seed of [1, 2, 3]) {
      const seen = { hops: 0, front: 0, back: 0, cw: 0, ccw: 0, charged: 0 };
      let prev: SimState | null = null;
      const r = runBot(c, t, showOffBot(c, t, seed), {
        record: true,
        onStep: (st) => {
          if (st.ev & EV.LAUNCH && st.launch === 'hop') { seen.hops++; if (st.launchVy > t.jumpVy) seen.charged++; }
          if (prev && prev.mode === 'air' && st.mode === 'air') {
            if (st.flip > prev.flip) seen.back = 1; else if (st.flip < prev.flip) seen.front = 1;
            if (prev.launch !== 'hop' && st.spin > prev.spin && st.spin > 0) seen.ccw = 1;
            else if (prev.launch !== 'hop' && st.spin < prev.spin && st.spin < 0) seen.cw = 1;
          }
          prev = st;
        },
      });
      const s = summarize(r.end, c, t, 'level');
      for (const k of ['airs', 'tricks', 'spins', 'flips', 'grabs', 'perfects', 'ducks', 'lipLeft', 'lipRight', 'ramps'] as const) sum[k] += s[k];
      for (const k of ['hops', 'front', 'back', 'cw', 'ccw', 'charged'] as const) sum[k] += seen[k];
      if (r.end.mode === 'done') sum.finished++;
      const rep = JSON.parse(JSON.stringify(r.replay!)) as Replay;
      expect(replayMatches(rep, runReplay(rep, compileLevel(L, rep.tuning))), `seed ${seed} replay`).toBe(true);
    }
    // (the planner picks one wall per level for its lip airs, and may prefer lip airs to a level's few ramps;
    // both walls and the ramps are checked over the six levels below)
    const unused = Object.entries(sum).filter(([k, v]) => v === 0 && !['ducks', 'charged', 'lipLeft', 'lipRight', 'ramps'].includes(k)).map(([k]) => k);
    expect(unused, JSON.stringify(sum)).toEqual([]);
    expect(sum.lipLeft + sum.lipRight, JSON.stringify(sum)).toBeGreaterThan(0);
    expect(sum.finished, JSON.stringify(sum)).toBeGreaterThanOrEqual(2);
    lips.left += sum.lipLeft;
    lips.right += sum.lipRight;
    lips.ramps += sum.ramps;
  }, SLOW);
  it('over the six levels it launches off both lips and off ramps', () => {
    expect(lips.left).toBeGreaterThan(0);
    expect(lips.right).toBeGreaterThan(0);
    expect(lips.ramps).toBeGreaterThanOrEqual(6);
  });
});

// ---------------------------------------------------------------- the masher

const COUNTERS = ['nAirs', 'nTricks', 'nSpins', 'n720', 'nFlips', 'nGrabs', 'nLoops', 'nTubes', 'nPerfect', 'nNear', 'nSmash', 'nDodge',
  'nDuck', 'nStumble', 'nShield', 'nRamp', 'nLipL', 'nLipR', 'airTicks', 'wallTicks', 'coins', 'gems', 'points', 's', 'nextItem', 'revives'] as const;

/** Thumbs with no plan: every input changes on its own clock, sometimes all at once, sometimes nothing for a while. */
function masher(r: () => number): (st: SimState) => Input {
  let left = 0;
  let cur: Input = { steer: 0, jump: false, crouch: false, revive: false, spin: 0, flip: 0, grab: false };
  return (st) => {
    if (left <= 0) {
      left = 1 + Math.floor(r() * (r() < 0.2 ? 90 : 20));
      const style = r();
      cur = {
        // a third of the time hard over (the way to a lip), else anything
        steer: style < 0.33 ? (r() < 0.5 ? -1 : 1) : r() * 2.4 - 1.2,
        jump: r() < 0.3, crouch: r() < 0.3, revive: true,
        spin: r() < 0.4 ? (r() < 0.5 ? -1 : 1) : 0, flip: r() < 0.2 ? (r() < 0.5 ? -1 : 1) : 0, grab: r() < 0.3,
      };
    }
    left -= 1;
    // in a tube a player loops: keep the last side instead of wiping out at every exit
    return st.inTube && cur.steer === 0 ? { ...cur, steer: 1 } : cur;
  };
}

/** The rules that must hold on every tick of any run. Throws with what broke. */
function check(prev: SimState, st: SimState, c: Course, t: Tuning): void {
  for (const [k, v] of Object.entries(st)) if (typeof v === 'number' && !Number.isFinite(v)) throw new Error(`${k} = ${v}`);
  if (!(st.x <= W && st.x >= -W)) throw new Error(`|x| > W: ${st.x}`);
  if (!(st.h >= 0)) throw new Error(`h = ${st.h}`);
  for (const k of COUNTERS) if (st[k] < prev[k]) throw new Error(`${k} fell ${prev[k]} -> ${st[k]}`);
  if (st.mode === 'ride' && (st.h !== 0 || st.vh !== 0 || st.launch !== '' || st.lipSide !== 0 || st.spin !== 0 || st.flip !== 0 || st.grabTicks !== 0)) {
    throw new Error(`riding with air state: h ${st.h} launch '${st.launch}' lipSide ${st.lipSide} spin ${st.spin} flip ${st.flip}`);
  }
  if (st.charge < 0 || st.charge > t.chargeTicksFull || st.jumpBuf < 0 || st.jumpBuf > t.jumpBufferTicks) throw new Error(`charge ${st.charge} jumpBuf ${st.jumpBuf}`);
  if (st.comboT < 0 || st.comboT > t.comboTime || (st.combo === 0 && st.comboT !== 0)) throw new Error(`combo ${st.combo} comboT ${st.comboT}`);
  const sg = c.segs[st.seg]!;
  if (st.ev & EV.LAUNCH) {
    // launches happen where the rider was at the start of the tick
    const g = c.segs[prev.seg]!;
    const k = tubeK(prev.s, g, t);
    if (st.launch !== 'hop' && noLaunchAt(prev.s, g, k, t) && prev.s >= g.s0 && prev.s < g.s1) throw new Error(`a ${st.launch} launch where no launch is allowed (k ${k.toFixed(2)})`);
    if (st.launch === 'hop' && inTubeAt(prev.s, g) && prev.s < g.s1) throw new Error('a hop inside a tube');
    if (st.launch === 'lip' && Math.abs(st.x) !== W) throw new Error(`lip launch at x ${st.x}`);
    if (st.launch === 'lip' && st.lipSide !== Math.sign(st.x)) throw new Error(`lip launch side ${st.lipSide} at x ${st.x}`);
  }
  if (st.mode === 'air' && st.launch === 'lip' && -st.lipSide * st.vx < t.lipDropSpeed) throw new Error(`lip air drops at ${-st.lipSide * st.vx} m/s`);
  if (prev.mode === 'air' && prev.launch === 'lip' && st.mode === 'ride') {
    if (wallFrac(st.x, t) > 0.5) throw new Error(`a lip air landed ${wallFrac(st.x, t).toFixed(3)} up the wall`);
    if (st.x * prev.lipSide <= 0) throw new Error('a lip air crossed the channel');
  }
  // hop spins are for show: only a big air scores a trick
  if (st.nTricks > prev.nTricks && prev.launch === 'hop') throw new Error('a hop scored a trick');
  // inTube is where the rider was at the start of the tick, in the segment found on this tick (6.1)
  // (a revive runs none of 6.1: it keeps the wiped state's value for that one tick)
  if (!(st.ev & EV.REVIVE) && st.inTube !== inTubeAt(prev.s, sg)) throw new Error('inTube does not match the span');
  if (prev.mode === 'wiped' && st.mode === 'ride' && !(st.ev & EV.REVIVE)) throw new Error('rose without a revive');
}

function mash(c: Course, t: Tuning, seed: number, ticks: number, mode: 'level' | 'endless', courseSeed?: number): { ticks: number; launches: number; lands: number } {
  const r = rng(seed);
  const next = masher(r);
  const rec = new Recorder();
  let st = createState(c, t);
  let launches = 0;
  let lands = 0;
  for (let n = 0; n < ticks && st.mode !== 'done'; n++) {
    const inp = quantize(next(st));
    rec.push(inp);
    const nx = step(st, inp, t, c);
    if (nx.tick !== st.tick) {
      try { check(st, nx, c, t); } catch (e) { throw new Error(`${c.id} seed ${seed} startDist ${t.startDist} tick ${nx.tick} s ${nx.s.toFixed(1)}: ${(e as Error).message}`); }
      if (nx.ev & EV.LAUNCH && nx.launch === 'lip') launches++;
      if (st.launch === 'lip' && nx.ev & EV.LAND) lands++;
    } else if (st.revives >= t.reviveMax) break;
    st = nx;
  }
  const rp = JSON.parse(JSON.stringify(rec.finish(c, t, st, mode, courseSeed))) as Replay;
  if (!replayMatches(rp, runReplay(rp, c))) throw new Error(`${c.id} seed ${seed}: the replay does not match`);
  return { ticks: st.tick, launches, lands };
}

describe('the masher: random thumbs on the real levels', () => {
  it.each(ALL_LEVELS.map((L) => [L.id, L] as const))('%s: every rule holds from every start point, on three boards', (_id, L) => {
    let total = 0;
    let lands = 0;
    const base = compileLevel(L, T);
    for (let bi = 0; bi < 3; bi++) {
      const board = [BOARDS[0]!, BOARDS.find((b) => b.id === 'fish')!, BOARDS[BOARDS.length - 1]!][bi]!;
      for (let d = 0; d < base.length; d += 150) {
        for (let k = 0; k < 4; k++) {
          const t: Tuning = { ...applyLoadout(T, board, {}, 99, 1 + (k % 7)), startDist: d, reviveMax: 3, startShields: k % 2 };
          const c = compileLevel(L, t);
          const r = mash(c, t, 0xb07 + bi * 100003 + d * 31 + k, 700, 'level');
          total += r.ticks;
          lands += r.lands;
        }
      }
    }
    expect(total).toBeGreaterThan(20000);
    expect(lands).toBeGreaterThan(20);   // the lip drop was really exercised
  }, SLOW);

  it('Endless: every rule holds on three seeds from start points out to 12 km', () => {
    let total = 0;
    for (const seed of [11, 4242, 987654]) {
      for (let d = 0; d < 12000; d += 1000) {
        const t: Tuning = { ...T, startDist: d, reviveMax: 2 };
        const c = buildEndless(ALL_LEVELS, seed, t, { total: 14000 });
        total += mash(c, t, seed ^ (d + 7), 900, 'endless', seed).ticks;
      }
    }
    expect(total).toBeGreaterThan(8000);
  }, SLOW);
});
