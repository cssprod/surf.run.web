// Score and run summary (sim-spec sections 9.3 and 9.5).
// STUB from WP0: WP1 fills the bodies; the signatures are frozen.
import type { Course, RunMode, RunSummary, SimState, Tuning } from './types';

/** `floor(st.s) + coinScore * st.coins + floor(st.points)` */
export function score(st: SimState, t: Tuning): number {
  void st; void t;
  throw new Error('WP1: not built');
}

/** The only object the meta-game reads from a run. */
export function summarize(st: SimState, c: Course, t: Tuning, mode: RunMode, seed?: number): RunSummary {
  void st; void c; void t; void mode; void seed;
  throw new Error('WP1: not built');
}
