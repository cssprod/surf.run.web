// Level registry. Campaign order matters: each level unlocks the next.
import type { LevelData } from '../sim/src/index';
import cove from './sunset-cove.json';
import coral from './coral-shallows.json';
import night from './bioluminescent-night.json';
import storm from './hurricane-alley.json';
import arctic from './arctic-fjord.json';
import lava from './lava-tubes.json';

export const CAMPAIGN: LevelData[] = [cove, coral, night, storm, arctic];
/** Bonus biome (decision 7): unlocked after the campaign; post-launch content. */
export const BONUS: LevelData[] = [lava];
export const ALL_LEVELS: LevelData[] = [...CAMPAIGN, ...BONUS];
/**
 * Biomes Endless draws from, in order (handoff `campaign.json` `endlessPool`).
 * Launch: the 5 campaign biomes only (decision 7). Lava Tubes joins this list
 * with its post-launch update.
 */
export const ENDLESS_POOL: LevelData[] = [...CAMPAIGN];
