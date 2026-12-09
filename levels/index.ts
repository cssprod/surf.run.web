// Level registry of the new sim (handoff/sim-spec.md 4.1). The level files are
// format 2, written by tools/migrate-levels.ts from the frozen originals in
// levels/legacy/ (`npm run levels`); never edit them by hand, use
// levels/overrides.json. The old game still reads levels/legacy/index.ts.
// Campaign order matters: each level unlocks the next.
// Par per level (sim-spec 9.4) is levels/par.json, written from bot runs by
// tools/par.ts (PAR_WRITE=1 npx vitest run sim/test/levels.test.ts).
import type { LevelData } from '@sim';
import cove from './sunset-cove.json';
import coral from './coral-shallows.json';
import night from './bioluminescent-night.json';
import storm from './hurricane-alley.json';
import arctic from './arctic-fjord.json';
import lava from './lava-tubes.json';
import par from './par.json';

export const CAMPAIGN: LevelData[] = [cove, coral, night, storm, arctic] as LevelData[];
/** Bonus biome: unlocked after the campaign, also in Endless (from the fourth section) and the Daily Challenge. */
export const BONUS: LevelData[] = [lava] as LevelData[];
/** The one pool for Endless and the Daily Challenge (sim-spec 11). */
export const ALL_LEVELS: LevelData[] = [...CAMPAIGN, ...BONUS];
/** Par score of each level by id (`levels/par.json`): the Trophy star needs a finish with at least this score. */
export const PAR: Readonly<Record<string, number>> = par as Record<string, number>;
