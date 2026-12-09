// XP, player level, titles and trick unlocks (docs/economy.md section 5).
import { playerLevel, xpForLevel } from '../../sim/src/loadout';
import { TRICKS } from '../../sim/src/types';
import economy from '../data/economy.json';
import type { Save } from './types';

export { playerLevel, xpForLevel };

export interface LevelUp { level: number; coins: number; gems: number; title?: string }

/** Rewards of every level reached going from `before` to `after` (exclusive, inclusive). */
export function levelUps(before: number, after: number): LevelUp[] {
  const out: LevelUp[] = [];
  for (let n = before + 1; n <= after; n++) {
    const rung = economy.xp.ladder.find((r) => r.level === n);
    out.push({ level: n, coins: economy.xp.levelUpCoinsPerLevel * n, gems: rung?.gems ?? 0, ...(rung ? { title: rung.title } : {}) });
  }
  return out;
}

/** The title of a player level ('' below the first rung). */
export function titleFor(level: number): string {
  let t = '';
  for (const r of economy.xp.ladder) if (level >= r.level) t = r.title;
  return t;
}

export interface TrickInfo { name: string; level: number; kind: 'spin' | 'flip' | 'grab'; grab?: number }

/** Every trick with its unlock level, in unlock order; `grab` is the 1-based grab index. */
export function allTricks(): TrickInfo[] {
  const list: TrickInfo[] = [
    { name: TRICKS.spin.name, level: TRICKS.spin.level, kind: 'spin' },
    { name: TRICKS.flip.name, level: TRICKS.flip.level, kind: 'flip' },
    { name: TRICKS.front.name, level: TRICKS.front.level, kind: 'flip' },
    ...TRICKS.grabs.map((g, i): TrickInfo => ({ name: g.name, level: g.level, kind: 'grab', grab: i + 1 })),
  ];
  return list.sort((a, b) => a.level - b.level);
}

/** Names of tricks that unlock above level `before` up to `after`. */
export function tricksUnlocked(before: number, after: number): string[] {
  return allTricks().filter((t) => t.level > before && t.level <= after).map((t) => t.name);
}

/** The next trick to unlock above `level`, or null when all are open. */
export function nextTrick(level: number): TrickInfo | null {
  return allTricks().find((t) => t.level > level) ?? null;
}

/** The best (highest) grab unlocked at `level`, 1-based. */
export function bestGrab(level: number): number {
  let best = 1;
  TRICKS.grabs.forEach((g, i) => { if (g.level <= level) best = i + 1; });
  return best;
}

/** The grab the run uses: `save.grab` if set and unlocked, else the best unlocked (save.grab 0 = automatic). */
export function grabIndex(save: Save): number {
  const level = playerLevel(save.xp);
  const g = TRICKS.grabs[save.grab - 1];
  return save.grab > 0 && g && g.level <= level ? save.grab : bestGrab(level);
}

/** Migration rule: lifetime xp of an old save, raised so nobody drops a level or loses a trick. */
export function migrateXp(oldXp: number): number {
  const xp = Math.max(0, oldXp);
  const oldLevel = 1 + Math.floor(Math.sqrt(xp / economy.xp.legacyXpPerLevel));
  return Math.max(xp, xpForLevel(oldLevel));
}
