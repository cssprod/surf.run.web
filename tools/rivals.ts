// CPU rivals (docs/economy.md, leaderboards): nine named characters whose
// rows on the boards are REAL bot runs on the real sim, never invented or
// adjusted. Writes meta/data/rivals.json in the RivalTable shape of
// meta/src/types.ts (run: RIVALS_WRITE=1 npx vitest run sim/test/levels.test.ts -t rivals).
//
// Each rival is the planner of tools/bots.ts with a character: a board, how far
// ahead it looks (horizon), whether it tricks, and how often it has a lapse
// (a seeded moment where it stops reading the water and holds its last input,
// which is how it ends up wiping out). Everything is seeded, so the table is
// reproducible bit for bit from the code and the levels.
//   - level boards `level:<id>`: each rival on its own board, one run;
//   - `endless`: the all-time Endless board, its own board, a fixed seed;
//   - `practice[0..6]` (Monday first): seven fixed practice courses on the
//     STOCK tuning (the Daily Challenge kit), every rival on the Longboard.
import {
  BOARDS, DEFAULT_TUNING, STOCK, applyLoadout, buildEndless, compileLevel, fnv1a32, score,
  type Course, type LevelData, type SimState, type Tuning,
} from '../sim/src/index';
import type { RivalRun, RivalTable } from '../meta/src/types';
import { planBot, runBot, type AirMode } from './bots';

export interface Rival {
  name: string;
  /** board id of sim/data/boards.json for level and all-time Endless runs */
  board: string;
  /** planner horizon in ticks (sight: shorter is a weaker rider) */
  horizon: number;
  /** tricks in big airs (with armed launches) */
  tricks: boolean;
  /** a lapse on average every this many ticks at 35 m/s (more often when faster, see PlanOpts.lapse) */
  lapseEvery: number;
  /** lapse length in ticks */
  lapseLen: number;
  /** extra value of a pearl (a gem hunter) */
  gem?: number;
}

/** In the order of meta/data/rivals.json's `rivals` (the placeholder's order). */
export const RIVALS: Rival[] = [
  { name: 'Coach Kai', board: 'gun', horizon: 96, tricks: true, lapseEvery: 1000, lapseLen: 36 },
  { name: 'Mako', board: 'shortboard', horizon: 96, tricks: true, lapseEvery: 800, lapseLen: 40 },
  { name: 'Pearl', board: 'fish', horizon: 80, tricks: false, lapseEvery: 420, lapseLen: 40, gem: 2000 },
  { name: 'Nalu', board: 'twinfin', horizon: 88, tricks: true, lapseEvery: 650, lapseLen: 40 },
  { name: 'Tiki', board: 'longboard', horizon: 72, tricks: false, lapseEvery: 350, lapseLen: 40 },
  { name: 'Reef', board: 'fish', horizon: 64, tricks: false, lapseEvery: 280, lapseLen: 42 },
  { name: 'Luna', board: 'trickster', horizon: 80, tricks: true, lapseEvery: 500, lapseLen: 40 },
  { name: 'Bolt', board: 'shortboard', horizon: 56, tricks: false, lapseEvery: 220, lapseLen: 44 },
  { name: 'Shelly', board: 'longboard', horizon: 48, tricks: false, lapseEvery: 160, lapseLen: 45 },
];

const TRICK_AIRS: AirMode[] = ['spin', 'spingrab', 'grab', 'flip', 'spin'];

/** The rival's tuning on its own board (no upgrades, player level 3, no revive), or STOCK for practice. */
export function rivalTuning(r: Rival, practice: boolean): Tuning {
  if (practice) return STOCK;
  const b = BOARDS.find((q) => q.id === r.board);
  if (!b) throw new Error(`rival ${r.name}: no board ${r.board}`);
  return Object.freeze({ ...applyLoadout(DEFAULT_TUNING, b, {}, 3, 1), reviveMax: 0 });
}

/** One run of a rival on a course: the row it gets on the board. `key` seeds its tricks and lapses. */
export function rivalRun(r: Rival, c: Course, t: Tuning, key: string, practice: boolean): RivalRun {
  const seed = fnv1a32(`rival:${r.name}:${key}`);
  const bot = planBot(c, t, {
    horizon: r.horizon, seed, lapse: { every: r.lapseEvery, len: r.lapseLen },
    ...(r.tricks ? { arm: true, air: TRICK_AIRS } : {}),
    ...(r.gem ? { gem: r.gem } : {}),
  });
  const end: SimState = runBot(c, t, bot).end;
  return {
    name: r.name, score: score(end, t), dist: Math.floor(end.s), seconds: Math.round(end.tick / t.tickHz * 10) / 10,
    coins: end.coins, surfboard: practice ? STOCK_BOARD : r.board,
  };
}

const STOCK_BOARD = BOARDS[0]!.id;

/** Seed of practice course `k` (0 = Monday). */
export const practiceSeed = (k: number): number => fnv1a32(`practice:${k}`);
/** Seed of the course of the all-time Endless board. */
export const ENDLESS_SEED = fnv1a32('rivals:endless');

const best = (rows: RivalRun[], by: 'score' | 'dist'): RivalRun[] =>
  [...rows].sort((p, q) => q[by] - p[by] || p.name.localeCompare(q.name));

/** The level board of one level. */
export function levelBoard(L: LevelData, rivals: Rival[] = RIVALS): RivalRun[] {
  return best(rivals.map((r) => {
    const t = rivalTuning(r, false);
    return rivalRun(r, compileLevel(L, t), t, `level:${L.id}`, false);
  }), 'score');
}

/** An Endless board: all-time (own boards) or a practice course (STOCK). */
export function endlessBoard(levels: LevelData[], seed: number, practice: boolean, rivals: Rival[] = RIVALS): RivalRun[] {
  return best(rivals.map((r) => {
    const t = rivalTuning(r, practice);
    const c = buildEndless(levels, seed, t, { campaign: 5 });
    return rivalRun(r, c, t, practice ? `practice:${seed}` : 'endless', practice);
  }), practice ? 'dist' : 'score');
}

/** The whole table. `levels` is ALL_LEVELS (the campaign first, then the bonus level). */
export function buildRivals(levels: LevelData[], rivals: Rival[] = RIVALS): RivalTable {
  const boards: Record<string, RivalRun[]> = {};
  for (const L of levels) boards[`level:${L.id}`] = levelBoard(L, rivals);
  boards.endless = endlessBoard(levels, ENDLESS_SEED, false, rivals);
  const practice: RivalRun[][] = [];
  for (let k = 0; k < 7; k++) practice.push(endlessBoard(levels, practiceSeed(k), true, rivals));
  return { rivals: rivals.map((r) => r.name), boards, practice };
}
