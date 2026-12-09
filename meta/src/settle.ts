// Settling a run (docs/economy.md section 10): one pure function from the save
// and the RunSummary to the new save and a report for the results screen.
import economy from '../data/economy.json';
import { addRunToStats, checkAchievements, runStats } from './achievements';
import { openDay, medalFor, medalRewards } from './daily';
import { nextGoal } from './goal';
import { RIVALS } from './leaderboard';
import { progressMissions, setDone } from './missions';
import { addMonthPoints, medalPoints } from './monthly';
import { defaultBest } from './save';
import { earnedItemsDue } from './shop';
import { GEM_BITS, newStars, popcount, starRewards, unlockedIds } from './stars';
import { levelUps, playerLevel, tricksUnlocked } from './xp';
import type { Days, RivalTable, RunSummary, Save, SettleReport } from './types';

function emptyReport(save: Save): SettleReport {
  const level = playerLevel(save.xp);
  return {
    paid: false, clockBack: false, coinsRun: 0, coinsGhost: 0, coinsBonus: 0, coins: 0, gems: 0, newLevelGems: [], stars: 0,
    xp: 0, levelBefore: level, levelAfter: level, levelUps: [], tricksUnlocked: [], newBestScore: false, newBestDist: false,
    missions: [], missionBonus: false, medal: null, achievements: [], items: [], unlocked: [], nextGoal: null,
  };
}

/** Wallet coins for a run's pickups with Coin Value (`up.coin`) levels; integer arithmetic in percent. */
export function walletCoins(runCoins: number, coinLevel: number): number {
  const pct = 100 + Math.round(coinLevel * economy.coins.coinValueStep * 100);
  return Math.floor((Math.max(0, runCoins) * pct) / 100);
}

/**
 * Pays one finished or wiped-out run. `custom` (editor levels) pays nothing
 * and returns the save unchanged; watched replays must never be passed here.
 * On a local day before `save.daily.maxDay` (clock set back) the daily
 * sources (missions, Daily medal, monthly points) pay nothing; pickups, XP,
 * stars, bests and achievements are not day-bound and still count.
 * `now` (epoch ms) is recorded as `stats.lastRunAt`.
 */
export function settleRun(save: Save, s: RunSummary, now: number, days: Days, opts: { rivals?: RivalTable } = {}): { save: Save; report: SettleReport } {
  const report = emptyReport(save);
  if (s.mode === 'custom') return { save, report };
  const before = save;
  report.paid = true;
  const unlockedBefore = new Set(unlockedIds(save));

  // the day roll-over (missions dealt or carried) and the clock check
  const day = openDay(save, days.local);
  let sv: Save = { ...day.save, runs: day.save.runs + 1 };
  report.clockBack = day.clockBack;

  // 1. wallet coins: pickups with Coin Value, plus 5 per ghost gem
  const prevBest = sv.best[s.level];
  const isLevel = s.mode === 'level';
  const oldMask = isLevel ? prevBest?.gemMask ?? 0 : 0;
  const runMask = isLevel ? s.gemMask & GEM_BITS : 0;
  const newBits = runMask & ~oldMask;
  const ghosts = Math.max(0, s.gems - popcount(newBits));
  report.coinsRun = walletCoins(s.coins, sv.upgrades['up.coin'] ?? 0);
  report.coinsBonus = report.coinsRun - Math.max(0, s.coins);
  report.coinsGhost = ghosts * economy.coins.ghostGemCoins;
  sv.coins += report.coinsRun + report.coinsGhost;

  // 2. new level gems, 1 gem each
  for (let i = 0; i < 31; i++) if (newBits & (1 << i)) report.newLevelGems.push(i);
  sv.gems += report.newLevelGems.length;

  // 3. stars, and 5. best score and distance
  let starCount = 0;
  const bestKey = isLevel ? s.level : s.mode === 'endless' ? 'endless' : '';
  if (bestKey) {
    const b = { ...(sv.best[bestKey] ?? defaultBest()) };
    const mask = b.gemMask | runMask;
    const gained = newStars(b, s, mask);
    if (gained) {
      const r = starRewards(b.stars, gained);
      sv.coins += r.coins; sv.gems += r.gems;
      report.stars = gained;
      starCount = popcount(gained);
    }
    report.newBestScore = s.score > b.score;
    report.newBestDist = Math.floor(s.dist) > b.dist;
    b.stars |= gained;
    b.gemMask = mask;
    b.done = b.done || s.finished;
    if (report.newBestScore) b.score = Math.floor(s.score);
    if (report.newBestDist) b.dist = Math.floor(s.dist);
    sv.best = { ...sv.best, [bestKey]: b };
    if (report.newBestScore && sv.legacy?.best[bestKey]) {
      const lb = { ...sv.legacy.best };
      delete lb[bestKey];
      if (Object.keys(lb).length) sv.legacy = { ...sv.legacy, best: lb };
      else { const { legacy: _l, ...rest } = sv; sv = rest as Save; }
    }
  }

  // 4. XP (score); level-ups are paid after the mission XP below
  const levelBefore = playerLevel(sv.xp);
  sv.xp += Math.max(0, Math.floor(s.score));

  // 6. missions (not on a clock set back)
  if (!day.clockBack) {
    const p = progressMissions(sv.daily.missions, runStats(s, starCount));
    sv.daily = { ...sv.daily, missions: p.missions };
    for (const id of p.finished) {
      report.missions.push({ id, coins: economy.missions.coins, xp: economy.missions.xp });
      sv.coins += economy.missions.coins;
      sv.xp += economy.missions.xp;
    }
    if (!sv.daily.bonusPaid && setDone(sv.daily.missions)) {
      sv.daily = { ...sv.daily, bonusPaid: true };
      sv.coins += economy.missions.setBonusCoins;
      sv.gems += economy.missions.setBonusGems;
      report.missionBonus = true;
    }
  }
  report.xp = sv.xp - before.xp;
  report.levelBefore = levelBefore;
  report.levelAfter = playerLevel(sv.xp);
  report.levelUps = levelUps(levelBefore, report.levelAfter);
  for (const u of report.levelUps) { sv.coins += u.coins; sv.gems += u.gems; }
  report.tricksUnlocked = tricksUnlocked(levelBefore, report.levelAfter);

  // 7. Daily Challenge medal (UTC day), and the monthly points it earns
  let goldNew = 0;
  if (s.mode === 'daily' && !day.clockBack) {
    const c = sv.daily.challenge.utcDay === days.utc ? sv.daily.challenge : { utcDay: days.utc, best: 0, medal: 0 };
    const dist = Math.floor(s.dist);
    const medal = Math.max(c.medal, medalFor(dist));
    const r = medalRewards(c.medal, medal);
    if (medal > c.medal) {
      report.medal = { medal, before: c.medal, coins: r.coins, gems: r.gems };
      sv.coins += r.coins; sv.gems += r.gems;
      if (medal === economy.challenge.medalDist.length) goldNew = 1;
      const m = addMonthPoints(sv, medalPoints(c.medal, medal), days.local);
      sv = m.save;
      report.items.push(...m.gain.items);
    }
    sv.daily = { ...sv.daily, challenge: { utcDay: days.utc, best: Math.max(c.best, dist), medal } };
  }

  // 8. stats and achievements
  let stats = addRunToStats(sv.stats, s, sv.board, days.local);
  if (goldNew) stats = { ...stats, goldMedals: (stats.goldMedals ?? 0) + 1 };
  stats.lastRunAt = now;
  sv.stats = stats;
  const a = checkAchievements(sv);
  sv = a.save;
  report.achievements = a.gained;

  // earned-only cosmetics (level, stars, achievement)
  const due = earnedItemsDue(sv);
  if (due.length) {
    sv = { ...sv, cosmetics: { ...sv.cosmetics, owned: [...sv.cosmetics.owned, ...due] } };
    report.items.push(...due);
  }

  report.unlocked = unlockedIds(sv).filter((id) => !unlockedBefore.has(id));
  report.coins = sv.coins - before.coins;
  report.gems = sv.gems - before.gems;
  report.nextGoal = nextGoal(before, sv, s, opts.rivals ?? RIVALS);
  return { save: sv, report };
}
