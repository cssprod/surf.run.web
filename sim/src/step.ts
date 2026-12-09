// The tick (sim-spec sections 5 and 6). ARITHMETIC ONLY: no sin, cos, sqrt or
// pow anywhere step reaches.
// STUB from WP0: WP1 fills the bodies; the signatures are frozen.
import type { Course, Input, SimState, Tuning } from './types';
import { DEFAULT_TUNING } from './types';

export function createState(c: Course, t: Tuning = DEFAULT_TUNING): SimState {
  void c; void t;
  throw new Error('WP1: not built');
}

export function step(prev: SimState, input: Input, t: Tuning, c: Course): SimState {
  void prev; void input; void t; void c;
  throw new Error('WP1: not built');
}
