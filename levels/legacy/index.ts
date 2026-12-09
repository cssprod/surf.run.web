// The frozen original level files (format 1, handoff/sim-spec.md 4.2 and 10),
// kept unchanged as the proof that the shipped levels were converted, not
// replaced: tools/migrate-levels.ts reads them and sim/test/migrate.test.ts
// checks every original item is still in levels/<id>.json. The level editor
// can load them. The game's registry is levels/index.ts.
import type { LegacyLevel as LevelData } from '../../sim/src/index';
import cove from './sunset-cove.json';
import coral from './coral-shallows.json';
import night from './bioluminescent-night.json';
import storm from './hurricane-alley.json';
import arctic from './arctic-fjord.json';
import lava from './lava-tubes.json';

export const CAMPAIGN: LevelData[] = [cove, coral, night, storm, arctic];
/** Bonus biome. */
export const BONUS: LevelData[] = [lava];
export const ALL_LEVELS: LevelData[] = [...CAMPAIGN, ...BONUS];
