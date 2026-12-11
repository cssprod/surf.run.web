// Scripted players for the new sim (handoff/sim-spec.md section 10.4). Used by
// sim/test/levels.test.ts and endless.test.ts (every level must be finishable,
// not trivial, and replay exactly), tools/par.ts (par from bot runs) and
// tools/rivals.ts (CPU rivals from real bot runs).
//
// Deterministic: no clock and no Math.random. The only randomness is the
// seeded generator of the sim (`rng`), used by the trick bot.
//
// The six bots of the spec: idleBot, lineBot, yoyoBot, loopBot, cleanBot,
// trickBot. The clean and trick bots (and gemBot, a clean bot that hunts
// pearls) are one receding-horizon planner: every few ticks it plays a fixed
// set of short programs forward on the real `step` (a copy of the run, the sim
// is a pure function) and keeps the best. So they see exactly what a player
// sees in the 220 m of sight (a 1.6 s horizon is 60 to 130 m), no more: they
// cannot know about a hazard further ahead than the horizon.
import {
  EV, NO_INPUT, Recorder, createState, halfWidth, holdSteer, quantize, slideP, slideStrength, step, tiltAt,
  type Course, type Input, type Replay, type RunMode, type SimState, type Tuning,
} from '../sim/src/index';
import { rng } from '../sim/src/hash';

export type Bot = (st: SimState) => Input;

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
const inp = (steer: number, jump = false, crouch = false, spin = 0, flip = 0, grab = false): Input =>
  ({ steer, jump, crouch, revive: false, spin, flip, grab });

/** The steer that moves the rider toward `xT` (reference metres) on the water or in the air. */
export function steerTo(st: SimState, xT: number, crouch: boolean, t: Tuning, gain = 4): number {
  if (st.mode === 'air') return clamp(gain * (xT - st.x) / t.airSteerSpeed, -1, 1);
  const vmax = t.steerSpeed * (crouch ? t.crouchSpeedMul : 1);
  const vx = clamp(gain * (xT - st.x), -vmax, vmax);
  const push = st.s < st.pushEnd && st.tubeK === 0 ? st.pushV : 0;
  const slide = slideStrength(st.tubeK, t) * slideP(tiltAt(st.x, st.tubeK, t));
  return clamp((vx + slide - push) / vmax, -1, 1);
}

// ---------------------------------------------------------------- simple bots

/** Does nothing. Must wipe out on every level. */
export const idleBot = (): Bot => () => NO_INPUT;

/**
 * Holds one line `xm` (reference metres, -17 to +17): `holdSteer` keeps it on
 * a wall, a small correction brings it back after a push or a landing; inside
 * a tube it loops (toward the side of its line, right for 0).
 */
export function lineBot(xm: number, t: Tuning): Bot {
  const dir = xm < 0 ? -1 : 1;
  return (st) => {
    if (st.inTube) return inp(dir);
    const hold = holdSteer(st.x, st.tubeK, t);
    const corr = clamp((xm - st.x) * 0.25, -0.5, 0.5);
    return inp(clamp(hold + corr, -1, 1));
  };
}

/** Lip to lip and back: full steer right until a lip launch, then full left, and so on. Loops inside tubes. */
export function yoyoBot(): Bot {
  let dir = 1;
  let launches = 0;
  return (st) => {
    const n = st.nLipL + st.nLipR;
    if (n !== launches) { launches = n; dir = -dir; }
    // a crest reached without a launch (a tube forming): turn round as well
    if (st.mode === 'ride' && !st.inTube && Math.abs(st.x) >= 17 && st.vx === 0) dir = st.x > 0 ? -1 : 1;
    return inp(dir);
  };
}

// ---------------------------------------------------------------- the planner

/** What the rider does in a big air (lip, ramp, vent). */
export type AirMode = 'none' | 'perfect' | 'spin' | 'grab' | 'spingrab' | 'flip' | 'front';

/** One short program the planner can play forward: a feedback controller, so replaying it from the same state gives the same run. */
interface Prog {
  kind: 'lane' | 'loop';
  /** lane: target x (reference metres; beyond W means "launch off that lip"); loop: direction +1 / -1 */
  x: number;
  /** hold crouch (hard carve) */
  crouch: boolean;
  /** press JUMP now (a hop) */
  hop: boolean;
  /** crouch for chargeTicksFull ticks, then release and jump on the same tick (a fully charged hop) */
  charge?: boolean;
  /** press CROUCH now and duck for duckTime */
  duck: boolean;
  /** crouch held and JUMP tapped every other tick: the next ramp, vent or lip is a perfect launch */
  arm: boolean;
  air: AirMode;
  /** a second stage: from tick `after` of the program, lane `x` (a timed lip launch) */
  then?: { after: number; x: number };
}

function progInput(p: Prog, st: SimState, i: number, t: Tuning): Input {
  if (st.mode === 'air') return airInput(p, st, t);
  if (p.kind === 'loop') return inp(p.x, false, p.crouch);
  if (p.then && i >= p.then.after) return inp(steerTo(st, p.then.x, p.crouch, t), p.arm && i % 2 === 0, p.crouch);
  if (p.arm) return inp(steerTo(st, p.x, true, t), i % 2 === 0, true);
  if (p.charge) {
    const n = t.chargeTicksFull;
    return inp(steerTo(st, p.x, i < n, t), i === n || i === n + 1, i < n);
  }
  const duckTicks = Math.round(t.duckTime * t.tickHz);
  const crouch = p.crouch || (p.duck && i < duckTicks);
  return inp(steerTo(st, p.x, crouch, t), p.hop && i < 2, crouch);
}

function airInput(p: Prog, st: SimState, t: Tuning): Input {
  const W = halfWidth(t);
  const xT = p.kind === 'loop' ? st.x : clamp(p.x, -(W - t.lipLandMargin), W - t.lipLandMargin);
  const steer = steerTo(st, xT, false, t, 2);
  if (st.launch === 'hop' || st.launch === '') return inp(steer);
  const dt = st.tick - st.launchTick;
  // a press 1 tick after the launch tick is the late perfect (sim-spec 6.6); it needs JUMP up on the launch tick
  const press = dt === 1 && !st.perfect;
  // the spin turns the way the rider is steering (as a player draws the circle), clockwise when straight
  const dir = st.spinDir !== 0 && st.spin !== 0 ? st.spinDir : steer > 0 ? 1 : -1;
  switch (p.air) {
    case 'none': return inp(steer);
    case 'perfect': return inp(steer, press);
    case 'spin': return inp(steer, press, false, dt >= 1 ? dir : 0);
    case 'grab': return inp(steer, press, false, 0, 0, dt >= 2);
    case 'spingrab': {
      // one turn, then the grab (the grab may be held through the spin, but a player draws first)
      const turning = Math.abs(st.spin) % 360 !== 0 || st.spin === 0;
      if (dt >= 1 && turning && st.grabTicks === 0) return inp(steer, press, false, dir);
      return inp(steer, press, false, 0, 0, dt >= 2);
    }
    case 'flip': case 'front': {
      if (dt < 1) return inp(steer);
      return Math.abs(st.flip) < 360 ? inp(steer, press, false, 0, p.air === 'flip' ? 1 : -1) : inp(steer);
    }
  }
}

export interface PlanOpts {
  /** value of a coin, a pearl, a point of score (tricks), a stumble, a used shield */
  coin?: number; gem?: number; points?: number; stumble?: number; shield?: number;
  /** air modes to try in big airs (default: none) */
  air?: AirMode[];
  /** also try armed (perfect) approaches to launchers */
  arm?: boolean;
  /** steer straight inside tubes (never loop): proves a required loop is required */
  noLoop?: boolean;
  /** item ids the planner stays off (a pickup of one costs 5000), e.g. the rocket that opens a tube */
  avoid?: string[];
  /** preferred x (reference metres) on a look-ahead tick, or null (`prev` is the tick before); costs `aimCost` (40) per metre away */
  aim?: (prev: SimState, st: SimState) => number | null;
  aimCost?: number;
  /** course item indices this run wants (worth 50000 each when picked; coverage analysis) */
  want?: ReadonlySet<number>;
  /** a pearl bit this run hunts (worth 50000) */
  target?: number;
  /** planning horizon and replanning interval in ticks */
  horizon?: number; every?: number;
  /** seeded preferences (trick bot) and lapses */
  seed?: number;
  /**
   * Human error (CPU rivals): on average once every `every` ticks at the
   * Endless start speed (35 m/s), more often as speed rises (by the square of
   * the speed ratio), the rider stops reading the water for `len` ticks and
   * steers blind (a seeded steer, held). Needs `seed`.
   */
  lapse?: { every: number; len: number };
}

const LANES = [-15.5, -13, -10, -7.5, -4, -2, 0, 2, 4, 7.5, 10, 13, 15.5];

/**
 * The planner. Every `every` ticks it plays each candidate program forward
 * `horizon` ticks on a copy of the run and keeps the best by `value`; between
 * decisions it keeps playing the chosen program (identical to what it saw).
 */
export function planBot(c: Course, t: Tuning, o: PlanOpts = {}): Bot {
  const W = halfWidth(t);
  const H = o.horizon ?? 96;
  const every = o.every ?? 8;
  const wCoin = o.coin ?? 10;
  const wGem = o.gem ?? 100;
  const wPts = o.points ?? 0;
  const wStumble = o.stumble ?? 600;
  const wShield = o.shield ?? 800;
  const airModes = o.air ?? ['none'];
  const rand = o.seed !== undefined ? rng(o.seed) : null;
  let cur: Prog | null = null;
  let curStart = 0;
  let nextPlan = 0;
  let airPick: AirMode = airModes[0]!;

  const value = (s0: SimState, e: SimState): number => {
    if (e.mode === 'wiped') return -1e9 + (e.tick - s0.tick);
    let v = wCoin * (e.coins - s0.coins) + wGem * (e.gems - s0.gems) + wPts * (e.points - s0.points);
    if (o.target !== undefined && (e.gemMask & (1 << o.target)) && !(s0.gemMask & (1 << o.target))) v += 50000;
    v -= wStumble * (e.nStumble - s0.nStumble) + wShield * (e.nShield - s0.nShield);
    if (e.foamT > 0) v -= 100;
    if (e.inTube && !e.tubeOpen) {
      // loop progress, in the direction already taken (a fresh entry may go either way)
      const d = s0.inTube && Math.abs(s0.tubeTravel) > 1 ? Math.sign(s0.tubeTravel) : 0;
      const p = d !== 0 ? Math.max(0, d * e.tubeTravel) : Math.abs(e.tubeTravel);
      v += 1000 * Math.min(1, p / (2 * W));
    }
    if (e.mode === 'done') v += 1e5;
    return v - 5000 * avoidHits + 50000 * wantHits - aimCost;
  };

  const avoid = new Set(o.avoid ?? []);
  let avoidHits = 0;
  let wantHits = 0;
  let aimCost = 0;
  const play = (s0: SimState, p: Prog, i0: number, n: number): SimState => {
    let s = s0;
    avoidHits = 0;
    wantHits = 0;
    aimCost = 0;
    for (let i = 0; i < n; i++) {
      if (s.mode === 'wiped' || s.mode === 'done') break;
      const q = s;
      s = step(s, quantize(progInput(p, s, i0 + i, t)), t, c);
      if (avoid.size) for (const h of s.hits) if (avoid.has(c.items[h]!.t)) avoidHits++;
      if (o.want) for (const h of s.hits) if (o.want.has(h) && c.items[h]!.t !== 'ramp' && c.items[h]!.t !== 'vent') wantHits++;
      if (o.aim) {
        const x = o.aim(q, s);
        if (x !== null) aimCost += (o.aimCost ?? 40) * Math.abs(s.x - x);
      }
    }
    return s;
  };

  const lanesNear = (st: SimState): number[] => {
    const out = [...LANES, W + 6, -(W + 6), ...pearlLanes(st)];
    const horizon = st.s + st.v * H / t.tickHz;
    let n = 0;
    for (let i = st.nextItem; i < c.items.length && n < 8; i++) {
      const it = c.items[i]!;
      if (it.s > horizon) break;
      if (it.t === 'dollar' || it.t === 'pearl' || it.t === 'ramp' || it.t === 'vent' || it.t === 'wax' || it.t === 'magnet' || it.t === 'nitro' || it.t === 'foil') {
        if (!out.some((x) => Math.abs(x - it.x) < 0.3)) { out.push(it.x); n++; }
      }
    }
    return out;
  };

  /** x of the pearls in sight (and the hunted one), so the carve and the armed launch are tried toward them */
  const pearlLanes = (st: SimState): number[] => {
    const out: number[] = [];
    const horizon = st.s + 1.5 * st.v * H / t.tickHz;
    for (let i = st.nextItem; i < c.items.length && c.items[i]!.s <= horizon; i++) {
      const it = c.items[i]!;
      if (it.t === 'pearl' && !(st.gemMask & (1 << Math.max(0, it.gem)) && it.gem >= 0)) out.push(it.x);
    }
    return out;
  };

  /** sides with an air pickup on a wall within 1.5 horizons (lip arcs) */
  const airSides = (st: SimState): number[] => {
    let l = false;
    let r = false;
    const horizon = st.s + 1.5 * st.v * H / t.tickHz;
    for (let i = st.nextItem; i < c.items.length && c.items[i]!.s <= horizon; i++) {
      const it = c.items[i]!;
      if (!it.air || Math.abs(it.x) < W - 3) continue;
      if (it.x < 0) l = true; else r = true;
    }
    return [...(l ? [-1] : []), ...(r ? [1] : [])];
  };

  const base = (x: number): Prog => ({ kind: 'lane', x, crouch: false, hop: false, duck: false, arm: false, air: airPick });

  const plan = (st: SimState): void => {
    const cands: Prog[] = [];
    if (cur) cands.push(cur);
    const tubeLoops = st.inTube || (st.tubeK > 0 && c.segs[st.seg]!.close0 > st.s);
    if (st.mode === 'air') {
      for (const x of [st.x, -4, 0, 4, -10, 10]) cands.push({ ...base(x) });
    } else if (tubeLoops && !o.noLoop) {
      for (const dir of [1, -1]) for (const crouch of [false, true]) cands.push({ kind: 'loop', x: dir, crouch, hop: false, duck: false, arm: false, air: airPick });
      if (st.tubeOpen || !st.inTube) for (const x of lanesNear(st)) cands.push(base(x));
    } else if (tubeLoops && o.noLoop) {
      cands.push(base(0));
    } else {
      for (const x of lanesNear(st)) cands.push(base(x));
    }
    let best: Prog | null = null;
    let bestV = -Infinity;
    let bestOff = 0;
    const scored: Array<{ p: Prog; v: number }> = [];
    const consider = (p: Prog, off: number): void => {
      const v = value(st, play(st, p, off, H));
      scored.push({ p, v });
      if (v > bestV) { bestV = v; best = p; bestOff = off; }
    };
    cands.forEach((p, k) => consider(p, k === 0 && cur ? st.tick - curStart : 0));
    if (st.mode === 'ride' && !(tubeLoops && !st.tubeOpen)) {
      // second pass: the moves (hop, duck, carve, armed launch) on the most promising lanes
      const top = scored.filter((q) => q.p.kind === 'lane').sort((p, q) => q.v - p.v).slice(0, 3).map((q) => q.p.x);
      for (const x of pearlLanes(st)) if (!top.includes(x)) top.push(x);
      for (const x of top) {
        consider({ ...base(x), hop: true }, 0);
        consider({ ...base(x), charge: true }, 0);
        consider({ ...base(x), duck: true }, 0);
        consider({ ...base(x), crouch: true }, 0);
        if (o.arm) consider({ ...base(x), arm: true, crouch: true }, 0);
      }
      // timed lip launches toward air pickups hung on a lip arc in sight: ride high on that wall, then go for the lip
      for (const side of airSides(st)) {
        for (let k = 0; k <= 72; k += 8) {
          consider({ ...base(side * 12.5), then: { after: k, x: side * (W + 6) } }, 0);
          if (o.arm) consider({ ...base(side * 12.5), crouch: true, arm: true, then: { after: k, x: side * (W + 6) } }, 0);
        }
      }
      if (bestV < -1e8) {
        // everything wipes: try every move on every lane
        for (const x of lanesNear(st)) for (const m of ['hop', 'charge', 'duck', 'crouch'] as const) consider({ ...base(x), [m]: true }, 0);
      }
    }
    if (best !== cur || bestOff === 0) curStart = st.tick - bestOff;
    cur = best;
  };

  const lapseRand = o.lapse && o.seed !== undefined ? rng(o.seed ^ 0x5bd1e995) : null;
  let lapseEnd = -1;
  let held: Input = NO_INPUT;
  const think = (st: SimState): Input => {
    if (lapseRand && o.lapse && st.mode === 'ride') {
      if (st.tick < lapseEnd) return held;
      const pressure = (st.v / (t.endlessWaveSpeed * t.speedScale)) ** 2;
      if (lapseRand() * o.lapse.every < pressure) {
        lapseEnd = st.tick + o.lapse.len;
        held = inp(Math.round((lapseRand() * 2 - 1) * 20) / 20);
        return held;
      }
    }
    held = decide(st);
    return held;
  };

  const decide = (st: SimState): Input => {
    if (st.mode === 'air' && st.tick === st.launchTick && airModes.length > 1 && rand) {
      // a new big air: the seeded mood picks which tricks the planner may choose from
      airPick = airModes[Math.floor(rand() * airModes.length)]!;
    }
    if (!cur || st.tick >= nextPlan || st.mode === 'air' && st.tick === st.launchTick) {
      if (st.mode === 'air' && airModes.length > 1 && !rand) {
        // unseeded: try each air mode as its own program
        let bv = -Infinity;
        let bm = airPick;
        for (const m of airModes) {
          airPick = m;
          const v = value(st, play(st, base(st.x), 0, H));
          if (v > bv) { bv = v; bm = m; }
        }
        airPick = bm;
      }
      plan(st);
      nextPlan = st.tick + every;
    }
    return progInput(cur!, st, st.tick - curStart, t);
  };
  return think;
}

/** No tricks; collects coins and pearls; takes launches as they come. */
export const cleanBot = (c: Course, t: Tuning): Bot => planBot(c, t);

/**
 * Hunts pearls: armed (perfect) launches and a high pearl value. With `target`
 * it hunts that one pearl bit and also wants to be on the pearl's line one
 * second before it (so it starts climbing before the pearl is in its horizon).
 */
export function gemBot(c: Course, t: Tuning, target?: number): Bot {
  if (target === undefined) return planBot(c, t, { gem: 2000, arm: true, air: ['perfect'] });
  const p = c.items.find((it) => it.t === 'pearl' && it.gem === target);
  if (!p) throw new Error(`gemBot: no pearl ${target} in ${c.id}`);
  return planBot(c, t, {
    gem: 100, arm: true, air: ['perfect'], target, aimCost: 400,
    // on its line one second before it; for a pearl on a lip arc, high on that wall 1.3 s before it
    aim: (q, e) => {
      const m = p.s - (p.air ? 1.3 : 1) * e.v;
      if (!(q.s < m && e.s >= m)) return null;
      return p.air ? Math.sign(p.x) * 12.5 : p.x;
    },
  });
}

/**
 * Rides like the clean bot (coins and pearls) and tricks in every big air the
 * level offers: armed (perfect) launches, and a seeded choice per air of spin,
 * spin + grab, grab, backflip or front flip. It does not hunt points: with `points` it
 * chains lip airs wall to wall (see `scoreBot`), which is not what par should
 * ask of a player.
 */
export const trickBot = (c: Course, t: Tuning, seed: number): Bot =>
  planBot(c, t, { arm: true, air: ['spin', 'spingrab', 'grab', 'flip', 'front', 'spin'], seed });

/**
 * Uses every control the sim has (sim/test/controls.test.ts): the trick bot's
 * airs with every air mode in the seeded pick, including the plain perfect
 * launch, both flips and the spin (which turns the way it is steering). It
 * values points, so it goes looking for the lips on both walls.
 */
export const showOffBot = (c: Course, t: Tuning, seed: number): Bot =>
  planBot(c, t, { points: 1, arm: true, air: ['spin', 'flip', 'grab', 'front', 'spingrab', 'perfect', 'spin', 'front', 'flip'], seed });

/** The trick bot that also values points: the score ceiling a planner finds (wall-to-wall trick chains; the lip drop
 * ended the chain on one lip). Not used for par. */
export const scoreBot = (c: Course, t: Tuning, seed: number): Bot =>
  planBot(c, t, { points: 1, arm: true, air: ['spin', 'spingrab', 'grab', 'flip', 'front', 'spin'], seed });

/**
 * Follows the loop: outside tubes the clean planner; from `tubeLead` before a
 * mouth it holds the wall foot of the tube coins' side and from the mouth it
 * holds full steer to that side, standing, to the exit (the path the tube
 * coins were hung on, sim-spec 10.2 rule 5b). It leaves the rockets alone (a
 * rocket opens the tube without a loop, sim-spec 6.10).
 */
export function loopBot(c: Course, t: Tuning): Bot {
  const a = t.floorHalf;
  const sideOf = new Map<number, number>();
  c.segs.forEach((g, gi) => {
    if (g.close0 < 0) return;
    const first = c.items.find((it) => it.t === 'dollar' && it.s >= g.close0 && it.s < g.close1);
    sideOf.set(gi, first && first.x < 0 ? -1 : 1);
  });
  /** the tube ahead (this segment or the next) and its coin side, while within tubeLead of its mouth */
  const ahead = (st: SimState): { g: number; side: number } | null => {
    for (const gi of [st.seg, st.seg + 1]) {
      const g = c.segs[gi];
      const side = sideOf.get(gi);
      if (g && side !== undefined && st.s >= g.close0 - t.tubeLead && st.s < g.close1) return { g: gi, side };
    }
    return null;
  };
  const plan = planBot(c, t, {
    avoid: ['nitro', 'bolt'],
    // be at the wall foot of the coin side 0.8 s before the mouth
    aim: (p, e) => { const q = ahead(p); const m = q ? settle(q.g, p) : -1; return q && p.s < m && e.s >= m ? q.side * a : null; },
  });
  const settle = (g: number, st: SimState): number => c.segs[g]!.close0 - 0.8 * st.v;
  return (st) => {
    const q = ahead(st);
    if (q && st.inTube) return inp(q.side);
    if (q && st.mode === 'ride' && st.s >= settle(q.g, st)) return inp(steerTo(st, q.side * a, false, t));
    return plan(st);
  };
}

// ---------------------------------------------------------------- running a bot

export interface BotRun { end: SimState; ticks: number; replay?: Replay }

/**
 * Plays `bot` from the start of `c` until the run is done or wiped, or `maxTicks`
 * / `untilS`. The input is quantized before every step, as in the game. With
 * `record` the run is recorded and finished into a version 3 replay.
 */
export function runBot(c: Course, t: Tuning, bot: Bot, opts: { maxTicks?: number; untilS?: number; record?: boolean; mode?: RunMode; seed?: number; onStep?: (st: SimState) => void } = {}): BotRun {
  const rec = opts.record ? new Recorder() : null;
  let st = createState(c, t);
  const max = opts.maxTicks ?? 200000;
  while ((st.mode === 'ride' || st.mode === 'air') && st.tick < max && (opts.untilS === undefined || st.s < opts.untilS)) {
    const i = quantize(bot(st));
    rec?.push(i);
    st = step(st, i, t, c);
    opts.onStep?.(st);
  }
  const out: BotRun = { end: st, ticks: st.tick };
  if (rec) out.replay = rec.finish(c, t, st, opts.mode ?? (c.endless ? 'endless' : 'level'), opts.seed);
  return out;
}

/** Event bit test, for the tests and tools. */
export const has = (st: SimState, ev: keyof typeof EV): boolean => (st.ev & EV[ev]) !== 0;
