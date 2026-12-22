// Run stats, lifetime stats and the twenty achievements (docs/economy.md section 8).
import { DEFAULT_TUNING } from '../../sim/src/types';
import achievementsJson from '../data/achievements.json';
import economy from '../data/economy.json';
import { LEVEL_IDS } from './catalog';
import { dayNumber } from './days';
import { levelGemsFound, starCount, totalStars } from './stars';
import type { RunSummary, Save } from './types';

export interface AchievementDef { id: string; name: string; desc: string; value: string; tiers: number[] }
export const ACHIEVEMENTS: readonly AchievementDef[] = achievementsJson.achievements;

/** Combo multiplier of a combo count (sim-spec 9.2), from the tuning file. */
export function comboMultOf(n: number): number {
  return n <= 0 ? 1 : Math.min(DEFAULT_TUNING.comboMax, 1 + DEFAULT_TUNING.comboStep * (n - 1));
}

/** The numbers missions read from one run (keys named in missions.json `stat`). */
export function runStats(s: RunSummary, newStarCount: number): Record<string, number> {
  return {
    coins: s.coins, gems: s.gems, tricks: s.tricks, loops: s.loops, perfects: s.perfects, dodges: s.dodges,
    ducks: s.ducks, nearMisses: s.nearMisses, smashes: s.smashes, spins720: s.spins720, flips: s.flips,
    dist: Math.floor(s.dist), bestTubeLoops: s.bestTubeLoops,
    comboMult: comboMultOf(s.bestCombo),
    bothLips: s.lipLeft > 0 && s.lipRight > 0 ? 1 : 0,
    hitlessLevel: s.mode === 'level' && s.finished && s.hitless ? 1 : 0,
    newStars: newStarCount,
    daily: s.mode === 'daily' ? 1 : 0,
    endlessDist: s.mode === 'endless' ? Math.floor(s.dist) : 0,
  };
}

const SUMS = ['seconds', 'dist', 'coins', 'gems', 'tricks', 'spins', 'flips', 'grabs', 'airs', 'loops', 'dodges', 'ducks',
  'perfects', 'nearMisses', 'smashes', 'spins720', 'ramps', 'tubes'] as const;

/**
 * Lifetime stats after one paid run. Keys: the sums above, `bestComboMult`,
 * `bestTubeLoops`, `topSpeed`, `endlessBest` (max), `dailyPlayed`,
 * `bothLipsRuns`, `days` (local days with a run, `lastDay` is the day number),
 * `dist.<board>` (per-board distance), `hitless.<level>` (1 once a level was
 * finished without a hit). `goldMedals` is counted by the challenge settle.
 */
export function addRunToStats(stats: Record<string, number>, s: RunSummary, board: string, localDay: string): Record<string, number> {
  const o = { ...stats };
  const add = (k: string, n: number): void => { o[k] = (o[k] ?? 0) + n; };
  const max = (k: string, n: number): void => { o[k] = Math.max(o[k] ?? 0, n); };
  for (const k of SUMS) add(k, k === 'dist' ? Math.floor(s.dist) : s[k]);
  max('bestComboMult', comboMultOf(s.bestCombo));
  max('bestTrick', s.bestTrick);
  max('bestTubeLoops', s.bestTubeLoops);
  max('topSpeed', s.topSpeed);
  if (s.mode === 'endless') max('endlessBest', Math.floor(s.dist));
  if (s.mode === 'daily') add('dailyPlayed', 1);
  if (s.lipLeft > 0 && s.lipRight > 0) add('bothLipsRuns', 1);
  add(`dist.${board}`, Math.floor(s.dist));
  if (s.mode === 'level' && s.finished && s.hitless) o[`hitless.${s.level}`] = 1;
  const d = dayNumber(localDay);
  if (Number.isFinite(d) && o.lastDay !== d) { add('days', 1); o.lastDay = d; }
  return o;
}

/** Current value of an achievement's counter. */
export function achievementValue(save: Save, def: AchievementDef): number {
  switch (def.value) {
    case 'levelGems': return levelGemsFound(save);
    case 'stars': return totalStars(save);
    case 'hitlessScore': {
      const n = LEVEL_IDS.filter((id) => (save.stats[`hitless.${id}`] ?? 0) > 0).length;
      const all = n === LEVEL_IDS.length && LEVEL_IDS.every((id) => starCount(save.best[id]) === 3);
      return n + (all ? 1 : 0);
    }
    default: return save.stats[def.value] ?? 0;
  }
}

export interface AchievementGain { id: string; tier: number; coins: number; gems: number }

/** Raises every achievement whose next tiers are met and pays each tier once. Returns a new save. */
export function checkAchievements(save: Save): { save: Save; gained: AchievementGain[] } {
  const achievements = { ...save.achievements };
  const gained: AchievementGain[] = [];
  let coins = 0, gems = 0;
  for (const def of ACHIEVEMENTS) {
    const v = achievementValue(save, def);
    let tier = achievements[def.id] ?? 0;
    while (tier < def.tiers.length && v >= def.tiers[tier]!) {
      const r = economy.achievements.tiers[tier]!;
      tier++;
      gained.push({ id: def.id, tier, coins: r.coins, gems: r.gems });
      coins += r.coins; gems += r.gems;
    }
    achievements[def.id] = tier;
  }
  return { save: { ...save, achievements, coins: save.coins + coins, gems: save.gems + gems }, gained };
}

/** For the Profile: each achievement with its tier and progress to the next tier. */
export function achievementList(save: Save): { def: AchievementDef; tier: number; value: number; next: number | null }[] {
  return ACHIEVEMENTS.map((def) => {
    const tier = save.achievements[def.id] ?? 0;
    return { def, tier, value: achievementValue(save, def), next: def.tiers[tier] ?? null };
  });
}
