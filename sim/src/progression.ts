// Save progression rules, pure: which campaign level the menu's Play button
// starts and how a finished or wiped run is banked. web/src/main.ts uses these;
// the Unity port mirrors them in Progression.cs (NextLevel, Apply). Nothing here
// touches the sim's tick rules, so the golden replays do not depend on it.
import { playerLevel, score, type SimState } from './index';

export interface LevelBest { score: number; dist: number; done: boolean }

/** The part of the save that progression reads and writes. */
export interface Progress {
  coins: number;
  /** lifetime score; sets the player level that unlocks tricks */
  xp: number;
  best: Record<string, LevelBest>;
}

/** What banking one run changed. */
export interface RunReward {
  score: number;
  coins: number;
  done: boolean;
  /** first run ever on this level */
  first: boolean;
  /** this run set the level's best score (also true on the first run) */
  newBest: boolean;
  levelBefore: number;
  levelAfter: number;
  /** wallet after banking */
  wallet: number;
}

export const campaignDone = (p: Progress, campaign: readonly string[]): boolean =>
  campaign.every((id) => p.best[id]?.done);

/** Campaign level i is open: the first always, else when the one before is finished. */
export const campaignUnlocked = (p: Progress, campaign: readonly string[], i: number, unlockAll = false): boolean =>
  unlockAll || i === 0 || !!p.best[campaign[i - 1]!]?.done;

/** The menu's Play button: index of the first unlocked unfinished campaign level, else 0. */
export const nextLevel = (p: Progress, campaign: readonly string[], unlockAll = false): number =>
  Math.max(0, campaign.findIndex((id, i) => campaignUnlocked(p, campaign, i, unlockAll) && !p.best[id]?.done));

/** Banks a finished or wiped run: coins into the wallet, score into xp, best score (and finished flag) per level. */
export function bankRun(p: Progress, courseId: string, end: SimState): RunReward {
  const pts = score(end);
  const done = end.mode === 'done';
  const levelBefore = playerLevel(p.xp);
  p.coins += end.coins;
  p.xp += pts;
  const levelAfter = playerLevel(p.xp);
  const b = p.best[courseId];
  let newBest = false;
  if (!b || pts > b.score) {
    newBest = true;
    p.best[courseId] = { score: pts, dist: Math.floor(end.s), done: done || !!b?.done };
  } else if (done) b.done = true;
  return { score: pts, coins: end.coins, done, first: !b, newBest, levelBefore, levelAfter, wallet: p.coins };
}
