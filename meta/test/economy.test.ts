// The economy test (docs/economy.md section 13): the three player profiles of
// section 2, day by day, through the real settle, gift, missions and shop.
import { describe, expect, it } from 'vitest';
import { CATALOG, CAMPAIGN_IDS, LEVEL_IDS, catalogTotals } from '../src/catalog';
import { claimGift, openDay } from '../src/daily';
import { addDays } from '../src/days';
import { PAYMENTS, NullPayments } from '../src/payments';
import { defaultSave } from '../src/save';
import { settleRun } from '../src/settle';
import { buy, nextPrice, unlockMet } from '../src/shop';
import { isUnlocked } from '../src/stars';
import type { RunSummary, Save } from '../src/types';
import { RIVALS_FIXTURE, summary } from './helpers';

/** Section 2: picks, finishes, coins and score per run (other counters are what such a player plausibly does). */
interface Profile {
  name: string; coins: number; score: number; dist: number;
  /** runs finished in each ten */
  finishes: number; runsPerDay: number;
  /** skill counters per run */
  tricks: number; perfects: number; nearMisses: number; dodges: number; loops: number; bestCombo: number; gemsPerRun: number;
  /** medal distances of the Daily run, cycling day by day */
  dailyDist: number[];
}
const BEGINNER: Profile = {
  name: 'Beginner', coins: 50, score: 2500, dist: 1500, finishes: 2, runsPerDay: 4,
  tricks: 1, perfects: 0, nearMisses: 2, dodges: 0, loops: 0, bestCombo: 1, gemsPerRun: 1, dailyDist: [1800, 2600],
};
const REGULAR: Profile = {
  name: 'Regular', coins: 130, score: 7000, dist: 2400, finishes: 7, runsPerDay: 8,
  tricks: 8, perfects: 2, nearMisses: 8, dodges: 1, loops: 2, bestCombo: 3, gemsPerRun: 2, dailyDist: [3000, 6500, 3000, 12500],
};
const SKILLED: Profile = {
  name: 'Skilled', coins: 210, score: 11000, dist: 3000, finishes: 9, runsPerDay: 10,
  tricks: 16, perfects: 4, nearMisses: 14, dodges: 2, loops: 4, bestCombo: 6, gemsPerRun: 3, dailyDist: [6500, 12500],
};
const PAR = 7400;

const finishes = (p: Profile, run: number): boolean => (run * p.finishes) % 10 < p.finishes; // spread evenly

function levelRun(p: Profile, save: Save, run: number): RunSummary {
  const level = CAMPAIGN_IDS.find((id) => isUnlocked(save, id) && !save.best[id]?.done)
    ?? LEVEL_IDS.filter((id) => isUnlocked(save, id))[run % LEVEL_IDS.filter((id) => isUnlocked(save, id)).length]!;
  let mask = 0;
  for (let i = 0; i < p.gemsPerRun; i++) mask |= 1 << ((run * p.gemsPerRun + i) % 6);
  const done = finishes(p, run);
  return summary({
    level, mode: 'level', finished: done, cause: done ? '' : 'rock', par: PAR,
    coins: p.coins, score: p.score, dist: p.dist, seconds: 90, gems: p.gemsPerRun, gemMask: mask,
    tricks: p.tricks, perfects: p.perfects, nearMisses: p.nearMisses, dodges: p.dodges, loops: p.loops,
    bestTubeLoops: Math.min(p.loops, 2), bestCombo: p.bestCombo, lipLeft: 1, lipRight: run % 2, hitless: run % 5 === 0,
  });
}

const endlessRun = (p: Profile, run: number): RunSummary => ({ ...levelRun(p, { ...defaultSave() }, run), level: 'endless', mode: 'endless', finished: false, cause: 'rock', gems: 1, gemMask: 0, dist: p.dist + 600, par: 0 });
const dailyRun = (p: Profile, day: number): RunSummary => ({ ...endlessRun(p, day), level: 'daily', mode: 'daily', dist: p.dailyDist[day % p.dailyDist.length]! });

/** Buys the cheapest affordable thing (coins first, then gem cosmetics); returns false when nothing was bought. */
function buyOne(save: Save): Save | null {
  let best: { id: string; coins: number; gems: number } | null = null;
  for (const e of CATALOG) {
    const p = nextPrice(save, e);
    if (!p || !unlockMet(save, e) || (p.coins === 0 && p.gems === 0)) continue;
    if (p.coins > save.coins || p.gems > save.gems) continue;
    if (!best || p.coins + 100 * p.gems < best.coins + 100 * best.gems) best = { id: e.id, ...p };
  }
  if (!best) return null;
  const r = buy(save, best.id);
  if (!r.ok) throw new Error(`buy ${best.id}: ${r.reason}`);
  return r.save;
}

function catalogueLeft(save: Save): number {
  return CATALOG.filter((e) => !(e.price.gems) && nextPrice(save, e) && (e.price.coins || e.prices)).length;
}

interface DayLog { day: number; coins: number; gems: number; earnedCoins: number; earnedGems: number; done: boolean; missionsDone: number }

/** Plays `playDays` days of profile `p`; skips 1.5 calendar days a week (5.5 play days in 7). */
function simulate(p: Profile, playDays: number, spend: boolean): DayLog[] {
  let s = defaultSave();
  let cal = 0, run = 0, earnedCoins = 0, earnedGems = 0;
  const logs: DayLog[] = [];
  const credit = (before: Save, after: Save): void => {
    earnedCoins += Math.max(0, after.coins - before.coins);
    earnedGems += Math.max(0, after.gems - before.gems);
  };
  for (let d = 0; d < playDays; d++) {
    if (cal % 7 === 5 || (cal % 14 === 12)) cal++;
    const day = addDays('2027-03-01', cal);
    const days = { local: day, utc: day };
    s = openDay(s, day).save;
    const g = claimGift(s, day);
    credit(s, g.save); s = g.save;
    let missionsDone = 0;
    for (let i = 0; i < p.runsPerDay; i++) {
      const sum = i === 0 && isUnlocked(s, 'daily') ? dailyRun(p, d)
        : isUnlocked(s, 'endless') && i % 3 === 2 ? endlessRun(p, run) : levelRun(p, s, run);
      const r = settleRun(s, sum, 0, days, { rivals: RIVALS_FIXTURE });
      credit(s, r.save);
      missionsDone += r.report.missions.length;
      s = r.save;
      run++;
      expect(s.coins).toBeGreaterThanOrEqual(0);
      if (spend) for (let b = buyOne(s); b; b = buyOne(s)) { s = b; expect(s.coins).toBeGreaterThanOrEqual(0); expect(s.gems).toBeGreaterThanOrEqual(0); }
    }
    logs.push({ day: d + 1, coins: s.coins, gems: s.gems, earnedCoins, earnedGems, done: catalogueLeft(s) === 0, missionsDone });
    cal++;
  }
  return logs;
}

/** Day 1, section 4 sources only: missions fixed to the ones the arithmetic assumes. Returns the run after which 500 coins are held. */
function firstBoardRun(p: Profile, tricks: number[]): number {
  const day = '2027-03-01';
  let s = openDay(defaultSave(), day).save;
  s = { ...s, daily: { ...s.daily, missions: [
    { id: 'coins-total', goal: 300, have: 0, done: false, carried: false },
    { id: 'tricks', goal: 5, have: 0, done: false, carried: false },
    { id: 'distance', goal: 10000, have: 0, done: false, carried: false },
  ] } };
  s = claimGift(s, day).save;
  for (let run = 1; run <= 10; run++) {
    const finished = p === REGULAR && run === 1; // the Regular finishes Sunset Cove once in these runs, the Beginner never
    const sum = summary({ level: run === 1 || !finished ? 'sunset-cove' : 'coral-shallows', finished, cause: finished ? '' : 'rock', par: PAR,
      coins: p.coins, score: p.score, dist: p.dist, tricks: tricks[run - 1] ?? 0 });
    s = settleRun(s, sum, 0, { local: day, utc: day }, { rivals: RIVALS_FIXTURE }).save;
    if (s.coins >= 500) return run;
  }
  return Infinity;
}

describe('economy (section 13)', () => {
  it('first board (Shortboard 500): Regular after run 2, Beginner after run 5, with the section 4 sources', () => {
    expect(CATALOG.find((e) => e.id === 'shortboard')!.price.coins).toBe(500);
    // Regular lands 3 tricks a run (mission done in run 2), Beginner 1, 1, 2, 1 (done in run 4)
    expect(firstBoardRun(REGULAR, [3, 3, 3, 3, 3])).toBe(2);
    expect(firstBoardRun(BEGINNER, [1, 1, 2, 1, 1, 1])).toBe(5);
  });

  it('with the missions really dealt on 20 days: Regular within 2 runs, Beginner within 6 (see report)', () => {
    for (const p of [BEGINNER, REGULAR, SKILLED]) {
      for (let d = 0; d < 20; d++) {
        const day = addDays('2027-03-01', d);
        let s = claimGift(openDay(defaultSave(), day).save, day).save;
        let at = Infinity;
        for (let run = 0; run < 8 && at === Infinity; run++) {
          const sum = p === BEGINNER ? { ...levelRun(p, s, run), finished: false, cause: 'rock' as const } : levelRun(p, s, run);
          s = settleRun(s, sum, 0, { local: day, utc: day }).save;
          if (s.coins >= 500) at = run + 1;
        }
        // Finding (reported): with the dealt missions a Regular who finishes run 1 also completes two
        // missions in it and holds 500 after run 1; a Beginner who misses the skill missions needs up to 6.
        expect(at, `${p.name} on ${day}`).toBeLessThanOrEqual(p === BEGINNER ? 6 : 2);
      }
    }
  });

  it('Regular: the whole catalogue in 30 to 50 play days, a 5,000-coin item by day 7, wallet never negative', () => {
    expect(catalogTotals()).toEqual({ coins: 80000, gems: 75 });
    const logs = simulate(REGULAR, 60, true);
    const doneDay = logs.find((l) => l.done)?.day ?? Infinity;
    expect(doneDay).toBeGreaterThanOrEqual(30);
    expect(doneDay).toBeLessThanOrEqual(50);
    const saving = simulate(REGULAR, 7, false);
    expect(saving[6]!.coins).toBeGreaterThanOrEqual(5000);
    // about 2,300 coins a play day on average over six weeks
    const perDay = logs[32]!.earnedCoins / 33;
    expect(perDay).toBeGreaterThan(1800);
    expect(perDay).toBeLessThan(2900);
  });

  it('gems earned in six weeks cover the gem price of every cosmetic', () => {
    const logs = simulate(REGULAR, 33, false); // six calendar weeks at 5.5 play days a week
    expect(logs.at(-1)!.earnedGems).toBeGreaterThanOrEqual(catalogTotals().gems);
  });

  it('the profiles finish in order: Skilled first, then Regular, the Beginner much later', () => {
    const day = (p: Profile, n: number): number => simulate(p, n, true).find((l) => l.done)?.day ?? Infinity;
    const skilled = day(SKILLED, 60), regular = day(REGULAR, 60), beginner = day(BEGINNER, 60);
    expect(skilled).toBeLessThan(regular);
    expect(beginner).toBeGreaterThan(regular);
  });

  it('no reward table is random', async () => {
    const files = ['economy', 'catalog', 'missions', 'achievements', 'month', 'save-defaults'];
    for (const f of files) {
      const text = JSON.stringify((await import(`../data/${f}.json`)).default);
      expect(text, f).not.toMatch(/"(chance|odds|random|weight|probability|drop|loot)"/i);
    }
    // the same inputs always pay the same
    const s = openDay(defaultSave(), '2027-03-01').save;
    const sum = levelRun(REGULAR, s, 0);
    expect(settleRun(s, sum, 0, { local: '2027-03-01', utc: '2027-03-01' })).toEqual(settleRun(s, sum, 0, { local: '2027-03-01', utc: '2027-03-01' }));
  });

  it('custom runs pay nothing; a clock set back pays no daily source; payments are NullPayments', () => {
    const s = defaultSave();
    const c = settleRun(s, summary({ mode: 'custom', level: 'custom', coins: 5000, score: 100000, finished: true }), 0, { local: '2027-03-01', utc: '2027-03-01' });
    expect(c.save).toEqual(s);
    let t = claimGift(openDay(defaultSave(), '2027-03-10').save, '2027-03-10').save;
    const coins = t.coins;
    t = openDay(t, '2027-03-09').save;
    expect(claimGift(t, '2027-03-09').ok).toBe(false);
    expect(t.coins).toBe(coins);
    expect(PAYMENTS).toBeInstanceOf(NullPayments);
    expect(PAYMENTS.available()).toBe(false);
  });
});
