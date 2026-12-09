// Input recording and replays, version 3 (sim-spec sections 2, 13, 15).
// STUB from WP0: WP1 fills the bodies; the signatures are frozen.
import type { Course, Frame, Input, Replay, RunMode, SimState, Tuning } from './types';

/** `steer = round(clamp(steer, -1, 1) * 20) / 20` (and -0 becomes 0); flags kept. Always before step. */
export function quantize(i: Input): Input {
  void i;
  throw new Error('WP1: not built');
}

export class Recorder {
  frames: Frame[] = [];
  push(i: Input): void {
    void i;
    throw new Error('WP1: not built');
  }
  finish(c: Course, t: Tuning, end: SimState, mode: RunMode, seed?: number): Replay {
    void c; void t; void end; void mode; void seed;
    throw new Error('WP1: not built');
  }
}

export function decodeFrames(frames: Frame[]): Input[] {
  void frames;
  throw new Error('WP1: not built');
}

export function runReplay(r: Replay, c: Course): SimState {
  void r; void c;
  throw new Error('WP1: not built');
}

export function replayMatches(r: Replay, end: SimState): boolean {
  void r; void end;
  throw new Error('WP1: not built');
}
