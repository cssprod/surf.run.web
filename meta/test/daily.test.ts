import { describe, expect, it } from 'vitest';
import { STOCK } from '../../sim/src/loadout';
import { fnv1a32 } from '../../sim/src/hash';
import { challengeState, claimGift, dailyKit, dailySeed, giftState, medalFor, medalRewards, openDay, payRevive, revivePrice, weeklySeed } from '../src/daily';
import { defaultSave } from '../src/save';
import { addDays } from '../src/days';
import type { Save } from '../src/types';

describe('daily gift', () => {
  it('advances one step per local day opened, days need not be consecutive, never resets, wraps after 7', () => {
    let s = defaultSave();
    const got: number[] = [];
    const days = ['2027-01-01', '2027-01-02', '2027-01-05', '2027-01-20', '2027-01-21', '2027-02-01', '2027-02-02', '2027-02-03'];
    for (const d of days) {
      expect(giftState(s, d).claimable).toBe(true);
      const r = claimGift(s, d);
      expect(r.ok).toBe(true);
      got.push(r.reward.coins + 1000 * r.reward.gems);
      s = r.save;
      expect(claimGift(s, d).ok).toBe(false); // once a day
    }
    expect(got).toEqual([100, 150, 200, 1100, 300, 400, 3500, 100]);
    expect(s.coins).toBe(100 + 150 + 200 + 100 + 300 + 400 + 500 + 100);
    expect(s.gems).toBe(4);
    expect(giftState(s, '2027-02-04').reward).toEqual({ coins: 150, gems: 0 });
    expect(giftState(s, '2027-02-04').next).toEqual({ coins: 200, gems: 0 });
  });

  it('a clock set back hands out nothing', () => {
    const s = claimGift(defaultSave(), '2027-01-10').save;
    expect(giftState(s, '2027-01-09').claimable).toBe(false);
    expect(claimGift(s, '2027-01-09').ok).toBe(false);
    const o = openDay(s, '2027-01-08');
    expect(o.clockBack).toBe(true);
    expect(o.save).toBe(s);
  });
});

describe('revive pricing', () => {
  const day = '2027-01-01';
  it('first of the local day free, then 2 gems, once per run, never in the Daily or an editor level', () => {
    let s = { ...defaultSave(), gems: 3 };
    expect(revivePrice(s, 'level', day, 0)).toEqual({ offer: true, free: true, gems: 0 });
    let r = payRevive(s, 'level', day, 0);
    expect(r).toMatchObject({ ok: true, free: true });
    s = r.save;
    expect(s.gems).toBe(3);
    expect(revivePrice(s, 'endless', day, 0)).toEqual({ offer: true, free: false, gems: 2 });
    r = payRevive(s, 'endless', day, 0);
    expect(r).toMatchObject({ ok: true, free: false });
    s = r.save;
    expect(s.gems).toBe(1);
    expect(revivePrice(s, 'level', day, 0)).toEqual({ offer: false }); // cannot pay: not shown
    expect(revivePrice({ ...s, gems: 10 }, 'level', day, 1)).toEqual({ offer: false }); // one per run
    expect(revivePrice({ ...s, gems: 10 }, 'daily', day, 0)).toEqual({ offer: false });
    expect(revivePrice({ ...s, gems: 10 }, 'custom', day, 0)).toEqual({ offer: false });
    // the next local day is free again
    expect(revivePrice(s, 'level', addDays(day, 1), 0)).toEqual({ offer: true, free: true, gems: 0 });
  });

  it('Lifeguard: L1 a paid revive costs 1 gem, L2 two free a day', () => {
    let s: Save = { ...defaultSave(), gems: 5, upgrades: { 'up.lifeguard': 1 } };
    s = payRevive(s, 'level', day, 0).save;
    expect(revivePrice(s, 'level', day, 0)).toEqual({ offer: true, free: false, gems: 1 });
    let t: Save = { ...defaultSave(), upgrades: { 'up.lifeguard': 2 } };
    t = payRevive(t, 'level', day, 0).save;
    expect(revivePrice(t, 'level', day, 0)).toMatchObject({ free: true });
    t = payRevive(t, 'level', day, 0).save;
    expect(revivePrice(t, 'level', day, 0)).toEqual({ offer: false });
  });

  it('no free revive on a clock set back', () => {
    const s = { ...defaultSave(), daily: { ...defaultSave().daily, maxDay: '2027-01-05' } };
    expect(revivePrice(s, 'level', '2027-01-04', 0)).toEqual({ offer: false });
  });
});

describe('Daily Challenge', () => {
  it('seed is fnv1a32 of daily:<UTC day>, weekly of week:<ISO week>', () => {
    expect(dailySeed('2027-01-01')).toBe(fnv1a32('daily:2027-01-01'));
    expect(weeklySeed('2027-W01')).toBe(fnv1a32('week:2027-W01'));
    expect(dailySeed('2027-01-01')).not.toBe(dailySeed('2027-01-02'));
    expect(challengeState(defaultSave(), '2027-01-01')).toMatchObject({ best: 0, medal: 0, next: 2500, seed: dailySeed('2027-01-01') });
  });

  it('fixed kit: Longboard, no upgrades, four tricks, no revive, STOCK tuning', () => {
    const k = dailyKit();
    expect(k.board.id).toBe('longboard');
    expect(k.upgrades).toEqual({});
    expect(k.tricks).toEqual(['Spin', 'Rail Grab', 'Tail Grab', 'Backflip', 'Front Flip']);
    expect(k.revive).toBe(false);
    expect(k.tuning).toBe(STOCK);
    expect(k.tuning.reviveMax).toBe(0);
    expect(k.tuning.trickLevel).toBe(3);
  });

  it('medals at 2,500 / 6,000 / 12,000 m pay 100 / 200 / 300, gold adds a gem, a better medal pays the difference', () => {
    expect([0, 2499, 2500, 6000, 11999, 12000].map(medalFor)).toEqual([0, 0, 1, 2, 2, 3]);
    expect(medalRewards(0, 1)).toEqual({ coins: 100, gems: 0 });
    expect(medalRewards(1, 2)).toEqual({ coins: 100, gems: 0 });
    expect(medalRewards(0, 3)).toEqual({ coins: 300, gems: 1 });
    expect(medalRewards(2, 3)).toEqual({ coins: 100, gems: 1 });
    expect(medalRewards(3, 3)).toEqual({ coins: 0, gems: 0 });
  });
});
