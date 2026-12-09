// Stars, level gems and unlocks (docs/economy.md section 6).
import economy from '../data/economy.json';
import { BONUS_IDS, CAMPAIGN_IDS, GEMS_PER_LEVEL, LEVEL_IDS } from './catalog';
import type { LevelBest, RunSummary, Save } from './types';

export const STAR = economy.stars.bits;
const ALL_STARS = STAR.flag | STAR.trophy | STAR.gems;
const GEM_BITS = (1 << GEMS_PER_LEVEL) - 1;

export function popcount(n: number): number {
  let c = 0;
  for (let x = n >>> 0; x; x &= x - 1) c++;
  return c;
}

/** Stars of one level (0 to 3). */
export function starCount(b: LevelBest | undefined): number {
  return b ? popcount(b.stars & ALL_STARS) : 0;
}

/** Stars over all levels. */
export function totalStars(save: Save): number {
  return LEVEL_IDS.reduce((n, id) => n + starCount(save.best[id]), 0);
}

/** Level gems found over all levels. */
export function levelGemsFound(save: Save): number {
  return LEVEL_IDS.reduce((n, id) => n + popcount((save.best[id]?.gemMask ?? 0) & GEM_BITS), 0);
}

/** Star bits this run earns that `prev` does not have yet (levels only). `gemMask` is the mask after the run. */
export function newStars(prev: LevelBest | undefined, s: RunSummary, gemMask: number): number {
  if (s.mode !== 'level') return 0;
  let bits = 0;
  if (s.finished) bits |= STAR.flag;
  if (s.finished && s.par > 0 && s.score >= s.par) bits |= STAR.trophy;
  if ((gemMask & GEM_BITS) === GEM_BITS) bits |= STAR.gems;
  return bits & ~(prev?.stars ?? 0);
}

/** Coins and gems paid for newly earned star bits, given the bits held before. */
export function starRewards(before: number, gained: number): { coins: number; gems: number } {
  const n = popcount(gained & ALL_STARS);
  let coins = n * economy.stars.each.coins, gems = n * economy.stars.each.gems;
  if (n > 0 && ((before | gained) & ALL_STARS) === ALL_STARS) { coins += economy.stars.all.coins; gems += economy.stars.all.gems; }
  return { coins, gems };
}

const done = (save: Save, id: string): boolean => !!save.best[id]?.done;

/** Campaign finished (opens the bonus level). */
export function campaignDone(save: Save): boolean {
  return CAMPAIGN_IDS.every((id) => done(save, id));
}

/**
 * Whether a level id, `endless` or `daily` is open: each campaign level needs
 * the one before it finished; the bonus level the whole campaign; Endless and
 * the Daily open after the first run of any result. Unknown ids are closed.
 */
export function isUnlocked(save: Save, id: string): boolean {
  if (save.settings.unlockAll) return true;
  if (id === 'endless' || id === 'daily') return save.runs >= 1;
  const i = CAMPAIGN_IDS.indexOf(id);
  if (i === 0) return true;
  if (i > 0) return done(save, CAMPAIGN_IDS[i - 1]!);
  if (BONUS_IDS.includes(id)) return campaignDone(save);
  return false;
}

/** Every open id among the levels, `endless` and `daily`. */
export function unlockedIds(save: Save): string[] {
  return [...LEVEL_IDS, 'endless', 'daily'].filter((id) => isUnlocked(save, id));
}

/** What the level card shows: the three criteria with live numbers. `par` from levels/par.json. */
export interface LevelCard {
  id: string; unlocked: boolean; done: boolean; stars: number; starBits: number;
  bestScore: number; bestDist: number; par: number;
  gemsFound: number; gemsOf: number; gemSlots: boolean[];
  /** "Old best" from a version-1 save, until the level has a new best */
  oldBest?: number;
}
export function levelCard(save: Save, id: string, par: number): LevelCard {
  const b = save.best[id];
  const mask = (b?.gemMask ?? 0) & GEM_BITS;
  const old = save.legacy?.best[id];
  return {
    id, unlocked: isUnlocked(save, id), done: !!b?.done, stars: starCount(b), starBits: b?.stars ?? 0,
    bestScore: b?.score ?? 0, bestDist: b?.dist ?? 0, par,
    gemsFound: popcount(mask), gemsOf: GEMS_PER_LEVEL,
    gemSlots: Array.from({ length: GEMS_PER_LEVEL }, (_, i) => (mask & (1 << i)) !== 0),
    ...(old && !(b && b.score > 0) ? { oldBest: old.score } : {}),
  };
}

export { GEM_BITS, ALL_STARS };
