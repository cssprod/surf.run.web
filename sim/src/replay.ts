// Input recording. A replay is the full recipe for a run: tuning, level id
// and every tick's input, plus the result the sim must reproduce.
import {
  createState, score, step,
  type Input, type Level, type SimState, type Tuning, type WipeCause,
} from './index';

/** [carve x100, spin, flags (1 = stall, 2 = grab), tick count] */
export type Frame = [number, number, number, number];

export interface Replay {
  version: 1;
  level: string;
  tuning: Tuning;
  frames: Frame[];
  expect: { ticks: number; s: number; score: number; cause: WipeCause };
}

/** Snap input to the values a replay can store. Always step with the result. */
export function quantize(i: Input): Input {
  const c = Math.round(Math.max(-1, Math.min(1, i.carve)) * 100) / 100;
  return { carve: c === 0 ? 0 : c, stall: i.stall, spin: i.spin > 0 ? 1 : i.spin < 0 ? -1 : 0, grab: i.grab };
}

export class Recorder {
  frames: Frame[] = [];
  push(i: Input): void {
    const c = Math.round(i.carve * 100);
    const f = (i.stall ? 1 : 0) | (i.grab ? 2 : 0);
    const last = this.frames[this.frames.length - 1];
    if (last && last[0] === c && last[1] === i.spin && last[2] === f) last[3] += 1;
    else this.frames.push([c, i.spin, f, 1]);
  }
  finish(level: Level, tuning: Tuning, end: SimState): Replay {
    return {
      version: 1, level: level.id, tuning: { ...tuning }, frames: this.frames,
      expect: { ticks: end.tick, s: end.s, score: score(end), cause: end.cause },
    };
  }
}

export function decodeFrames(frames: Frame[]): Input[] {
  const out: Input[] = [];
  for (const [c, spin, f, n] of frames) {
    const inp: Input = { carve: c / 100, stall: (f & 1) !== 0, spin, grab: (f & 2) !== 0 };
    for (let k = 0; k < n; k++) out.push(inp);
  }
  return out;
}

export function runReplay(r: Replay, level: Level): SimState {
  let st = createState(r.tuning);
  for (const inp of decodeFrames(r.frames)) st = step(st, inp, r.tuning, level);
  return st;
}

export function replayMatches(r: Replay, end: SimState): boolean {
  return end.tick === r.expect.ticks && end.s === r.expect.s &&
    score(end) === r.expect.score && end.cause === r.expect.cause;
}
