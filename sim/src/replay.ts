// Input recording and replays, version 4 (sim-spec sections 2, 13, 15).
import { createState, step } from './step';
import { score } from './summary';
import type { Checkpoint, Course, Frame, Input, Replay, RunMode, SimState, Tuning } from './types';

/** Checkpoints are taken after every this-many ticks (sim-spec 15; a shape of the format, not tuning). */
const CHECKPOINT_EVERY = 300;

/** -1, 0 or 1 by sign (NaN and missing are 0). */
const sign3 = (v: number): number => (v > 0 ? 1 : v < 0 ? -1 : 0);

/**
 * `steer = round(clamp(steer, -1, 1) * 20) / 20` (and -0 becomes 0); `spin` and
 * `flip` become their sign (-1, 0, 1); flags kept. Always before step.
 */
export function quantize(i: Input): Input {
  const c = Number.isFinite(i.steer) ? Math.max(-1, Math.min(1, i.steer)) : 0;
  const steer = Math.floor(c * 20 + 0.5) / 20;
  return {
    steer: steer === 0 ? 0 : steer, jump: !!i.jump, crouch: !!i.crouch, revive: !!i.revive,
    spin: sign3(i.spin), flip: sign3(i.flip), grab: !!i.grab,
  };
}

const flagsOf = (i: Input): number => (i.jump ? 1 : 0) | (i.crouch ? 2 : 0) | (i.revive ? 4 : 0) | (i.grab ? 8 : 0) |
  (i.spin > 0 ? 16 : i.spin < 0 ? 32 : 0) | (i.flip > 0 ? 64 : i.flip < 0 ? 128 : 0);

function encode(frames: Frame[], i: Input): void {
  const q = quantize(i);
  const s20 = Math.floor(q.steer * 20 + 0.5);
  const f = flagsOf(q);
  const last = frames[frames.length - 1];
  if (last && last[0] === s20 && last[1] === f) last[2] += 1;
  else frames.push([s20, f, 1]);
}

const checkpointOf = (st: SimState): Checkpoint => ({
  tick: st.tick, s: st.s, v: st.v, x: st.x, vx: st.vx, h: st.h, points: st.points, coins: st.coins, mode: st.mode,
});

/**
 * Records the quantized input of every step from `createState`. `finish`
 * re-runs the run once to write the checkpoints and drops inputs that did not
 * advance the state (the wait on a wiped or finished state), so the frame
 * counts add up to `expect.ticks`. For Endless, `course.total` is the
 * course length: `buildEndless(levels, seed, t, { total })` with it rebuilds
 * exactly the same course (the build stops at the first section end >= total).
 */
export class Recorder {
  frames: Frame[] = [];
  push(i: Input): void {
    encode(this.frames, i);
  }
  finish(c: Course, t: Tuning, end: SimState, mode: RunMode, seed?: number): Replay {
    const frames: Frame[] = [];
    const checkpoints: Checkpoint[] = [];
    let st = createState(c, t);
    for (const inp of decodeFrames(this.frames)) {
      const nx = step(st, inp, t, c);
      if (nx.tick !== st.tick) {
        encode(frames, inp);
        if (nx.tick % CHECKPOINT_EVERY === 0) checkpoints.push(checkpointOf(nx));
      }
      st = nx;
    }
    const r: Replay = {
      version: 4, level: c.id, mode, tuning: { ...t }, course: c.endless ? { hash: c.hash, total: c.length } : { hash: c.hash }, frames, checkpoints,
      expect: { ticks: end.tick, s: end.s, score: score(end, t), coins: end.coins, gems: end.gems, mode: end.mode, cause: end.cause },
    };
    if (seed !== undefined) r.seed = seed;
    return r;
  }
}

export function decodeFrames(frames: Frame[]): Input[] {
  const out: Input[] = [];
  for (const [s20, f, n] of frames) {
    const steer = s20 / 20;
    const inp: Input = {
      steer: steer === 0 ? 0 : steer, jump: (f & 1) !== 0, crouch: (f & 2) !== 0, revive: (f & 4) !== 0, grab: (f & 8) !== 0,
      spin: (f & 16) !== 0 ? 1 : (f & 32) !== 0 ? -1 : 0, flip: (f & 64) !== 0 ? 1 : (f & 128) !== 0 ? -1 : 0,
    };
    for (let k = 0; k < n; k++) out.push(inp);
  }
  return out;
}

/** Runs a replay on `c`. Throws if the course hash differs (different level data, not a rule bug) or the version is not 4. */
export function runReplay(r: Replay, c: Course): SimState {
  if (r.version !== 4) throw new Error(`replay version ${String(r.version)} != 4: recorded on older rules`);
  if (r.course.hash !== c.hash) {
    throw new Error(`replay course hash ${r.course.hash} != course ${c.hash}: the level data differ`);
  }
  let st = createState(c, r.tuning);
  for (const inp of decodeFrames(r.frames)) st = step(st, quantize(inp), r.tuning, c);
  return st;
}

/** Exact comparison of the end state with `expect` (s bit for bit). */
export function replayMatches(r: Replay, end: SimState): boolean {
  const e = r.expect;
  return end.tick === e.ticks && end.s === e.s && score(end, r.tuning) === e.score && end.coins === e.coins &&
    end.gems === e.gems && end.mode === e.mode && end.cause === e.cause;
}
