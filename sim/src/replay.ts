// Input recording. A replay is the full recipe for a run: tuning, level id
// and every tick's input, plus the result the sim must reproduce.
import {
  createState, score, step,
  type Course, type Input, type Mode, type SimState, type Tuning, type WipeCause,
} from './index';

/** [carve x100, spin, flags (bit 0 = stall, bits 1-2 = grab), tick count] */
export type Frame = [number, number, number, number];

export interface Replay {
  version: 2;
  level: string;
  /** Endless mode course seed */
  seed?: number;
  tuning: Tuning;
  frames: Frame[];
  /** golden replays only: label, and state sampled every 300 ticks to locate a divergence */
  name?: string;
  about?: string;
  checkpoints?: Array<{ tick: number; s: number; v: number; theta: number; gap: number; points: number; coins: number; mode: Mode }>;
  expect: { ticks: number; s: number; score: number; coins: number; mode: Mode; cause: WipeCause };
}

/** Snap input to the values a replay can store. Always step with the result. */
export function quantize(i: Input): Input {
  const c = Math.round(Math.max(-1, Math.min(1, i.carve)) * 100) / 100;
  return {
    carve: c === 0 ? 0 : c, stall: i.stall,
    spin: i.spin > 0 ? 1 : i.spin < 0 ? -1 : 0,
    grab: i.grab >= 1 && i.grab <= 3 ? Math.floor(i.grab) : 0,
  };
}

export class Recorder {
  frames: Frame[] = [];
  push(i: Input): void {
    const c = Math.round(i.carve * 100);
    const f = (i.stall ? 1 : 0) | (i.grab << 1);
    const last = this.frames[this.frames.length - 1];
    if (last && last[0] === c && last[1] === i.spin && last[2] === f) last[3] += 1;
    else this.frames.push([c, i.spin, f, 1]);
  }
  finish(course: Course, tuning: Tuning, end: SimState, seed?: number): Replay {
    return {
      version: 2, level: course.id, ...(seed === undefined ? {} : { seed }), tuning: { ...tuning }, frames: this.frames,
      expect: { ticks: end.tick, s: end.s, score: score(end), coins: end.coins, mode: end.mode, cause: end.cause },
    };
  }
}

export function decodeFrames(frames: Frame[]): Input[] {
  const out: Input[] = [];
  for (const [c, spin, f, n] of frames) {
    const inp: Input = { carve: c / 100, stall: (f & 1) !== 0, spin, grab: f >> 1 };
    for (let k = 0; k < n; k++) out.push(inp);
  }
  return out;
}

/**
 * The tuning to replay `r` with. Settings added to the sim after a replay was recorded get the
 * value that reproduces the old rules: `repeatDecay` 1 (no repeat decay). `adDailyCap` is read only by
 * the game (rewarded ads, Unity build) and never by the sim; a replay without it gets 0.
 */
export function replayTuning(r: Replay): Tuning {
  const t = r.tuning as Partial<Tuning>;
  return { ...r.tuning, repeatDecay: t.repeatDecay ?? 1, adDailyCap: t.adDailyCap ?? 0 };
}

export function runReplay(r: Replay, course: Course): SimState {
  const t = replayTuning(r);
  let st = createState(course, t);
  for (const inp of decodeFrames(r.frames)) st = step(st, inp, t, course);
  return st;
}

export function replayMatches(r: Replay, end: SimState): boolean {
  const e = r.expect;
  return end.tick === e.ticks && end.s === e.s && score(end) === e.score &&
    end.coins === e.coins && end.mode === e.mode && end.cause === e.cause;
}
