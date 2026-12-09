// Level registry. Campaign order matters: each level unlocks the next.
import type { LevelData } from '../sim/old/src/index';
import cove from './sunset-cove.json';
import coral from './coral-shallows.json';
import night from './bioluminescent-night.json';
import storm from './hurricane-alley.json';
import arctic from './arctic-fjord.json';
import lava from './lava-tubes.json';

export const CAMPAIGN: LevelData[] = [cove, coral, night, storm, arctic];
/** Bonus biome (decision 7): unlocked after the campaign, also in Endless. */
export const BONUS: LevelData[] = [lava];
export const ALL_LEVELS: LevelData[] = [...CAMPAIGN, ...BONUS];
