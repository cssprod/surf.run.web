// Input recording. A replay is the full recipe for a run: tuning, level id
// and every tick's input, plus the result the sim must reproduce.
import {
  createState, revive, score, step,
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
  /** ticks at which a continue was used (applied before the next input) */
  revives?: number[];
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
  revives: number[] = [];
  revive(tick: number): void { this.revives.push(tick); }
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
      ...(this.revives.length ? { revives: this.revives } : {}),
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

export function runReplay(r: Replay, course: Course): SimState {
  let st = createState(course, r.tuning);
  const rv = r.revives ?? [];
  for (const inp of decodeFrames(r.frames)) {
    if (st.mode === 'wiped' && rv.includes(st.tick)) st = revive(st, course, r.tuning);
    st = step(st, inp, r.tuning, course);
  }
  return st;
}

export function replayMatches(r: Replay, end: SimState): boolean {
  const e = r.expect;
  return end.tick === e.ticks && end.s === e.s && score(end) === e.score &&
    end.coins === e.coins && end.mode === e.mode && end.cause === e.cause;
}
