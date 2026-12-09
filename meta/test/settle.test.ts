import { describe, expect, it } from 'vitest';
import { settleRun, walletCoins } from '../src/settle';
import { claimGift, openDay } from '../src/daily';
import { migrate, defaultSave } from '../src/save';
import { xpForLevel } from '../src/xp';
import type { Save } from '../src/types';
import { DAY1, RIVALS_FIXTURE, summary } from './helpers';

const NOW = 0;
const settle = (s: Save, o: Parameters<typeof summary>[0], days = DAY1) => settleRun(s, summary(o), NOW, days, { rivals: RIVALS_FIXTURE });

describe('settleRun', () => {
  it('custom (editor) runs pay nothing at all', () => {
    const s = defaultSave();
    const r = settle(s, { mode: 'custom', level: 'custom', coins: 999, score: 99999, finished: true, gems: 6, gemMask: 63 });
    expect(r.save).toBe(s);
    expect(r.report.paid).toBe(false);
    expect(r.report.coins).toBe(0);
  });

  it('a first finished run: coins, xp, Flag star, level 2, Endless and Daily open', () => {
    const r = settle(defaultSave(), { coins: 130, score: 7000, finished: true, dist: 2400 });
    const s = r.save;
    expect(s.runs).toBe(1);
    expect(r.report.coinsRun).toBe(130);
    expect(r.report.stars).toBe(1);
    expect(r.report.levelUps).toEqual([{ level: 2, coins: 60, gems: 0 }]);
    expect(r.report.tricksUnlocked).toEqual(['Tail Grab']);
    expect(s.best['sunset-cove']).toMatchObject({ score: 7000, dist: 2400, done: true, stars: 1 });
    expect(r.report.unlocked.sort()).toEqual(['coral-shallows', 'daily', 'endless']);
    // pickups 130 + Flag 100 + level 2 60 (+ any mission it finished)
    const missionCoins = r.report.missions.length * 100;
    expect(s.coins).toBe(130 + 100 + 60 + missionCoins);
    expect(s.gems).toBe(1);
    expect(s.xp).toBe(7000 + r.report.missions.length * 500);
    expect(r.report.coins).toBe(s.coins);
  });

  it('a wipe-out still pays coins and xp but no Flag', () => {
    const r = settle(defaultSave(), { coins: 50, score: 2500, finished: false });
    expect(r.report.stars).toBe(0);
    expect(r.save.best['sunset-cove']!.done).toBe(false);
    expect(r.report.coinsRun).toBe(50);
  });

  it('level gems: new ones pay 1 gem, owned ones are ghost gems worth 5 coins; all six = Gems star', () => {
    let s = settle(defaultSave(), { gems: 2, gemMask: 0b11 }).save;
    expect(s.gems).toBe(2);
    const r = settle(s, { gems: 5, gemMask: 0b111101, coins: 0 });
    expect(r.report.newLevelGems).toEqual([2, 3, 4, 5]);
    expect(r.report.coinsGhost).toBe(5); // gem 0 again
    expect(r.report.stars).toBe(4);
    s = r.save;
    expect(s.best['sunset-cove']!.gemMask).toBe(63);
    // Endless gems are all ghost gems
    const e = settle(s, { mode: 'endless', level: 'endless', gems: 3, gemMask: 0 });
    expect(e.report.coinsGhost).toBe(15);
    expect(e.report.newLevelGems).toEqual([]);
  });

  it('Trophy at par; all three stars pay the bonus', () => {
    let s = settle(defaultSave(), { gems: 6, gemMask: 63 }).save; // Gems star
    const r = settle(s, { finished: true, score: 9000, par: 9000 });
    expect(r.report.stars).toBe(3);
    s = r.save;
    expect(s.best['sunset-cove']!.stars).toBe(7);
    const starCoins = 2 * 100 + 200;
    expect(r.report.coins).toBe(starCoins + r.report.levelUps.reduce((a, u) => a + u.coins, 0) + r.report.missions.length * 100 + r.report.achievements.reduce((a, x) => a + x.coins, 0));
    expect(r.report.gems).toBe(2 + 2 + r.report.levelUps.reduce((a, u) => a + u.gems, 0) + r.report.achievements.reduce((a, x) => a + x.gems, 0));
    // stars are kept once earned
    const again = settle(s, { finished: true, score: 9500, par: 9000 });
    expect(again.report.stars).toBe(0);
  });

  it('Coin Value multiplies the wallet payout only, rounded down', () => {
    expect(walletCoins(130, 0)).toBe(130);
    expect(walletCoins(130, 2)).toBe(156);
    expect(walletCoins(99, 3)).toBe(128);
    const r = settle({ ...defaultSave(), upgrades: { 'up.coin': 5 } }, { coins: 101, score: 1000 });
    expect(r.report.coinsRun).toBe(151);
    expect(r.report.coinsBonus).toBe(50);
    expect(r.save.best['sunset-cove']!.score).toBe(1000);
  });

  it('a new best clears the old-version best', () => {
    const old = migrate(JSON.stringify({ coins: 0, xp: 0, best: { 'sunset-cove': { score: 1240, dist: 600, done: true } } })).save;
    expect(old.legacy?.best['sunset-cove']).toBeDefined();
    const r = settle(old, { score: 500 });
    expect(r.report.newBestScore).toBe(true);
    expect(r.save.legacy).toBeUndefined();
  });

  it('missions progress and pay 100 coins and 500 xp each; the full set adds 150 coins and a gem', () => {
    let s = openDay({ ...defaultSave(), runs: 5 }, DAY1.local).save;
    s = { ...s, daily: { ...s.daily, missions: [
      { id: 'coins-run', goal: 100, have: 0, done: false, carried: false },
      { id: 'tricks', goal: 5, have: 0, done: false, carried: false },
      { id: 'distance', goal: 10000, have: 0, done: false, carried: false },
    ] } };
    let r = settle(s, { coins: 120, tricks: 3, dist: 6000, score: 100 });
    expect(r.report.missions.map((m) => m.id)).toEqual(['coins-run']);
    expect(r.report.missionBonus).toBe(false);
    r = settle(r.save, { coins: 10, tricks: 2, dist: 4000, score: 100 });
    expect(r.report.missions.map((m) => m.id)).toEqual(['tricks', 'distance']);
    expect(r.report.missionBonus).toBe(true);
    expect(r.report.coins).toBe(10 + 200 + 150);
    expect(r.report.gems).toBe(1);
    expect(r.report.xp).toBe(100 + 1000);
    // paid once
    expect(settle(r.save, { coins: 0, score: 0 }).report.missionBonus).toBe(false);
  });

  it('Daily Challenge: medal by distance on the UTC day, a better medal later pays the difference, no stars or best', () => {
    let s: Save = { ...defaultSave(), runs: 1 };
    let r = settle(s, { mode: 'daily', level: 'daily', dist: 3000, coins: 40 });
    expect(r.report.medal).toEqual({ medal: 1, before: 0, coins: 100, gems: 0 });
    s = r.save;
    r = settle(s, { mode: 'daily', level: 'daily', dist: 2600 });
    expect(r.report.medal).toBeNull();
    r = settle(r.save, { mode: 'daily', level: 'daily', dist: 12500 });
    expect(r.report.medal).toEqual({ medal: 3, before: 1, coins: 200, gems: 1 });
    expect(r.save.daily.challenge).toEqual({ utcDay: DAY1.utc, best: 12500, medal: 3 });
    expect(r.save.stats.goldMedals).toBe(1);
    expect(r.save.stats.dailyPlayed).toBe(3);
    expect(r.save.best.daily).toBeUndefined();
    // a new UTC day starts from no medal
    const next = settle(r.save, { mode: 'daily', level: 'daily', dist: 2500 }, { local: '2027-03-02', utc: '2027-03-02' });
    expect(next.report.medal).toMatchObject({ medal: 1, before: 0 });
  });

  it('a clock set back pays no daily source (gift, missions, medal) but keeps pickups', () => {
    let s = claimGift(openDay({ ...defaultSave(), runs: 1 }, '2027-03-05').save, '2027-03-05').save;
    s = { ...s, daily: { ...s.daily, missions: [{ id: 'coins-run', goal: 100, have: 0, done: false, carried: false }] } };
    const back = { local: '2027-03-04', utc: '2027-03-04' };
    const r = settle(s, { mode: 'daily', level: 'daily', dist: 13000, coins: 120 }, back);
    expect(r.report.clockBack).toBe(true);
    expect(r.report.medal).toBeNull();
    expect(r.report.missions).toEqual([]);
    expect(r.report.coinsRun).toBe(120);
    expect(r.save.daily.missions[0]!.have).toBe(0);
    expect(claimGift(r.save, '2027-03-04').ok).toBe(false);
  });

  it('achievements pay each tier once from lifetime stats', () => {
    const s: Save = { ...defaultSave(), stats: { tricks: 24 } };
    const r = settle(s, { tricks: 1 });
    expect(r.report.achievements).toContainEqual({ id: 'tricks', tier: 1, coins: 50, gems: 0 });
    expect(r.save.achievements.tricks).toBe(1);
    const r2 = settle(r.save, { tricks: 1 });
    expect(r2.report.achievements.find((a) => a.id === 'tricks')).toBeUndefined();
    // two tiers in one go
    const big = settle({ ...defaultSave(), stats: { nearMisses: 249 } }, { nearMisses: 1 });
    expect(big.report.achievements.filter((a) => a.id === 'near').map((a) => a.tier)).toEqual([1, 2]);
  });

  it('earned-only cosmetics are granted when their level is reached', () => {
    const r = settle({ ...defaultSave(), xp: xpForLevel(7) - 10 }, { score: 100 });
    expect(r.report.items).toContain('shorts.storm');
    expect(r.save.cosmetics.owned).toContain('shorts.storm');
  });

  it('stats record per-board distance, top speed and days surfed', () => {
    let s = settle({ ...defaultSave(), board: 'longboard' }, { dist: 1000, topSpeed: 44 }).save;
    s = settle(s, { dist: 500, topSpeed: 41 }).save;
    s = settle(s, { dist: 100 }, { local: '2027-03-02', utc: '2027-03-02' }).save;
    expect(s.stats['dist.longboard']).toBe(1600);
    expect(s.stats.topSpeed).toBe(44);
    expect(s.stats.days).toBe(2);
  });

  it('next goal: an item the run made affordable comes first, else a rival within 10%, else the next trick', () => {
    const a = settle({ ...defaultSave(), coins: 450, runs: 1, xp: 100 }, { coins: 60, score: 100 });
    expect(a.report.nextGoal).toMatchObject({ kind: 'item', ref: 'shortboard' });
    // rival: fixture Coach Kai 6000 on Sunset Cove; best 5500 is within 10%
    const b = settle({ ...defaultSave(), runs: 1 }, { coins: 0, score: 5500 });
    expect(b.report.nextGoal).toMatchObject({ kind: 'rival', ref: 'Coach Kai' });
    expect(b.report.nextGoal!.text).toContain('CPU');
    const c = settle({ ...defaultSave(), runs: 1 }, { coins: 0, score: 1000 });
    expect(c.report.nextGoal).toMatchObject({ kind: 'trick', ref: 'Tail Grab' });
  });

  it('next goal: the Trophy star within 15% of par', () => {
    const r = settle({ ...defaultSave(), runs: 1 }, { finished: true, score: 7800, par: 9000 });
    expect(r.report.nextGoal?.kind === 'item' || r.report.nextGoal?.kind === 'star').toBe(true);
    const r2 = settle({ ...r.save }, { finished: true, score: 7700, par: 9000 });
    expect(r2.report.nextGoal).toMatchObject({ kind: 'star', ref: 'sunset-cove' });
  });

  it('is deterministic: same inputs, same output', () => {
    const s = openDay(defaultSave(), DAY1.local).save;
    const o = { coins: 77, score: 4321, tricks: 4, finished: true, gems: 1, gemMask: 4 };
    expect(settle(s, o)).toEqual(settle(s, o));
  });
});
