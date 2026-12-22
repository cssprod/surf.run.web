import { describe, expect, it } from 'vitest';
import economy from '../data/economy.json';
import { summary } from './helpers';
import { ACHIEVEMENTS, achievementList, addRunToStats } from '../src/achievements';
import { addMonthPoints, medalPoints, monthSet, monthShelf } from '../src/monthly';
import { defaultSave } from '../src/save';
import { levelCard, starRewards } from '../src/stars';
import { bestGrab, levelUps, nextTrick, playerLevel, titleFor, tricksUnlocked, xpForLevel } from '../src/xp';

describe('xp ladder', () => {
  it('level n needs 4000 (n-1)^2; level-ups to 22 pay 7,560 coins; the ladder pays 35 gems and six titles', () => {
    expect(xpForLevel(2)).toBe(4000);
    expect(playerLevel(15999)).toBe(2);
    expect(playerLevel(16000)).toBe(3);
    const ups = levelUps(1, 22);
    expect(ups.reduce((a, u) => a + u.coins, 0)).toBe(7560);
    expect(levelUps(1, 30).reduce((a, u) => a + u.gems, 0)).toBe(35);
    expect(levelUps(4, 5)).toEqual([{ level: 5, coins: 150, gems: 3, title: 'Grom' }]);
    expect([4, 5, 12, 30].map(titleFor)).toEqual(['', 'Grom', 'Ripper', 'Kahuna']);
  });

  it('trick unlocks at 1, 2, 3, 5, 8, 12, 16, 20', () => {
    expect(tricksUnlocked(1, 3)).toEqual(['Tail Grab', 'Backflip', 'Front Flip']);
    expect(tricksUnlocked(3, 20)).toEqual(['Stalefish', 'Indy', 'Method', 'Rocket Air', 'Superhero']);
    expect(nextTrick(20)).toBeNull();
    expect(nextTrick(8)).toMatchObject({ name: 'Method', level: 12 });
    expect([1, 2, 7, 20].map(bestGrab)).toEqual([1, 2, 3, 7]);
  });
});

describe('stars and cards', () => {
  it('each star 100 coins and a gem; all three another 200 and 2', () => {
    expect(starRewards(0, 1)).toEqual({ coins: 100, gems: 1 });
    expect(starRewards(3, 4)).toEqual({ coins: 300, gems: 3 });
    expect(starRewards(0, 7)).toEqual({ coins: 500, gems: 5 });
  });

  it('the level card shows live criteria and the old best until a new best', () => {
    const s = { ...defaultSave(), best: { 'sunset-cove': { score: 0, dist: 300, done: true, stars: 1, gemMask: 0b1001 } },
      legacy: { best: { 'sunset-cove': { score: 1240, dist: 300 } } } };
    const c = levelCard(s, 'sunset-cove', 7400);
    expect(c).toMatchObject({ unlocked: true, stars: 1, gemsFound: 2, gemsOf: 6, par: 7400, oldBest: 1240 });
    expect(c.gemSlots).toEqual([true, false, false, true, false, false]);
    expect(levelCard(s, 'coral-shallows', 0).unlocked).toBe(true);
    expect(levelCard(s, 'lava-tubes', 0).unlocked).toBe(false);
  });
});

describe('achievements', () => {
  it('twenty, three tiers each, 12,000 coins and 60 gems in all', () => {
    expect(ACHIEVEMENTS).toHaveLength(20);
    const t = economy.achievements.tiers;
    expect(ACHIEVEMENTS.length * t.reduce((a, x) => a + x.coins, 0)).toBe(12000);
    expect(ACHIEVEMENTS.length * t.reduce((a, x) => a + x.gems, 0)).toBe(60);
    for (const a of ACHIEVEMENTS) expect(a.tiers).toHaveLength(3);
    expect(achievementList(defaultSave()).every((a) => a.tier === 0 && a.next !== null)).toBe(true);
  });
});

describe('monthly trophy', () => {
  it('medal points 1 / 2 / 3; thresholds 12 / 30 / 55 pay coins, the wake, then the design and 5 gems', () => {
    expect(medalPoints(0, 3)).toBe(3);
    expect(medalPoints(1, 2)).toBe(1);
    let s = defaultSave();
    let r = addMonthPoints(s, 12, '2027-03-10');
    expect(r.gain).toMatchObject({ coins: 500, gems: 0, items: [], claimed: [1] });
    s = r.save;
    r = addMonthPoints(s, 43, '2027-03-20');
    const set = monthSet('2027-03');
    expect(r.gain).toMatchObject({ coins: 0, gems: 5, items: [set.wake, set.deck], claimed: [2, 3] });
    expect(r.save.cosmetics.owned).toContain(set.deck);
    // a new month starts from zero
    expect(addMonthPoints(r.save, 1, '2027-04-01').save.month).toEqual({ id: '2027-04', points: 1, claimed: 0 });
  });

  it('this month\'s shorts for 800; sets two months old on Past Swells', () => {
    expect(monthShelf('2027-01').map((e) => e.id)).toEqual([monthSet('2027-01').shorts]);
    const shelf = monthShelf('2027-04');
    expect(shelf[0]).toMatchObject({ id: monthSet('2027-04').shorts, price: { coins: 800 } });
    expect(shelf.map((e) => e.id)).toContain(monthSet('2027-02').deck);
    expect(shelf.map((e) => e.id)).not.toContain(monthSet('2027-03').deck);
  });
});

it('starts a trick record on an older save and keeps the highest landing', () => {
  const stats = addRunToStats({ tricks: 8 }, summary({ bestTrick: 820 }), 'longboard', '2026-01-01');
  expect(addRunToStats(stats, summary({ bestTrick: 70 }), 'longboard', '2026-01-02').bestTrick).toBe(820);
});
