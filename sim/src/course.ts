// Level compile and the Endless builder (sim-spec sections 4.2 and 11).
// STUB from WP0: WP1 fills the bodies; the signatures are frozen.
import type { Course, EndlessOpts, LegacyLevel, LevelData, Tuning } from './types';
import { DEFAULT_TUNING } from './types';

/** Lays the chunks end to end in world metres. Accepts format 2 and format 1 (legacy / old editor) files. */
export function compileLevel(d: LevelData | LegacyLevel, t: Tuning = DEFAULT_TUNING, par = 0): Course {
  void d; void t; void par;
  throw new Error('WP1: not built');
}

/** One long seeded course from the level pool (`ALL_LEVELS`). */
export function buildEndless(levels: LevelData[], seed: number, t: Tuning = DEFAULT_TUNING, opts: EndlessOpts = {}): Course {
  void levels; void seed; void t; void opts;
  throw new Error('WP1: not built');
}
