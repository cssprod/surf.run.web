// What a run starts from: the mode, the seed, the tuning (loadout with the
// Head Start rule) and the course. Pure (no DOM, clock or random calls: the
// day strings and a random source are passed in), tested in web/test/runplan.test.ts.
import {
  buildEndless, compileLevel, createState,
  type Course, type LegacyLevel, type LevelData, type RunMode, type SimState, type Tuning,
} from '@sim';
import { dailySeed, isoWeek, runLoadout, weeklySeed, type Days, type Save } from '@meta/index';
import * as registry from '../../../levels/index';
import { ALL_LEVELS } from '../../../levels/index';

/** What the player picked. `weekly` is Endless on this week's shared seed. */
export type RunKind = 'level' | 'endless' | 'weekly' | 'daily' | 'custom';

export interface LevelEntry {
  id: string; name: string; data: LevelData | LegacyLevel;
  /** 'custom' = the level editor's level (pays nothing) */
  kind: 'level' | 'custom';
  /** bonus biome (opens after the campaign) */
  bonus: boolean;
}

export interface RunPlan {
  kind: RunKind; mode: RunMode;
  /** Endless, weekly and Daily courses */
  seed?: number;
  tuning: Tuning;
  /** board id and upgrade kit, for the leaderboard entry */
  board: string; kit: string[];
  /** level entry for level and custom runs */
  level?: LevelEntry;
}

/** Par of each level (levels/par.json via `PAR`, once the level registry exports it); 0 until then. */
export function parOf(id: string): number {
  const par = (registry as unknown as { PAR?: Record<string, number | { par?: number }> }).PAR;
  const v = par?.[id];
  if (typeof v === 'number') return v;
  return typeof v === 'object' && v && typeof v.par === 'number' ? v.par : 0;
}

export const modeOf = (kind: RunKind): RunMode => (kind === 'weekly' ? 'endless' : kind);

/**
 * The seed of a run: none for levels, the UTC day's for the Daily Challenge,
 * the ISO week's for the weekly wave, a fresh 31-bit one for Endless.
 */
export function chooseSeed(kind: RunKind, days: Days, random: () => number): number | undefined {
  if (kind === 'daily') return dailySeed(days.utc);
  if (kind === 'weekly') return weeklySeed(isoWeek(days.utc));
  if (kind === 'endless') return Math.floor(random() * 2 ** 31);
  return undefined;
}

/**
 * The run's tuning and kit. The Daily Challenge always gets STOCK; Head Start
 * (a real skip, `startDist`) only in Endless with the switch on (runLoadout).
 * `base` is the live tuning (the developer panel's, DEFAULT_TUNING otherwise).
 */
export function planRun(save: Save, kind: RunKind, days: Days, random: () => number, base: Tuning, level?: LevelEntry): RunPlan {
  const mode = modeOf(kind);
  const lo = runLoadout(save, mode, base);
  const plan: RunPlan = { kind, mode, tuning: lo.tuning, board: lo.board, kit: lo.kit };
  const seed = chooseSeed(kind, days, random);
  if (seed !== undefined) plan.seed = seed;
  if (level) plan.level = level;
  return plan;
}

/** The course of a plan. Endless, weekly and Daily share the one pool (ALL_LEVELS). */
export function courseOf(plan: RunPlan): Course {
  if (plan.seed !== undefined) return buildEndless(ALL_LEVELS, plan.seed, plan.tuning, { campaign: registry.CAMPAIGN.length });
  if (!plan.level) throw new Error('courseOf: a level run needs a level');
  return compileLevel(plan.level.data, plan.tuning, plan.level.kind === 'level' ? parOf(plan.level.id) : 0);
}

/** First state of a plan's course (Head Start applies through tuning.startDist). */
export function firstState(plan: RunPlan, course: Course): SimState {
  return createState(course, plan.tuning);
}
