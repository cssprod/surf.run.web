// Level registry of the new sim (handoff/sim-spec.md 4.1). The level files are
// format 2, written by tools/migrate-levels.ts from the frozen originals in
// levels/legacy/ (`npm run levels`); never edit them by hand, use
// levels/overrides.json. The old game still reads levels/legacy/index.ts.
// Campaign order matters: each level unlocks the next.
// TODO(WP7): export PAR from levels/par.json once tools/par.ts writes it.
import type { LevelData } from '@sim';
import cove from './sunset-cove.json';
import coral from './coral-shallows.json';
import night from './bioluminescent-night.json';
import storm from './hurricane-alley.json';
import arctic from './arctic-fjord.json';
import lava from './lava-tubes.json';

export const CAMPAIGN: LevelData[] = [cove, coral, night, storm, arctic] as LevelData[];
/** Bonus biome: unlocked after the campaign, also in Endless (from the fourth section) and the Daily Challenge. */
export const BONUS: LevelData[] = [lava] as LevelData[];
/** The one pool for Endless and the Daily Challenge (sim-spec 11). */
export const ALL_LEVELS: LevelData[] = [...CAMPAIGN, ...BONUS];
