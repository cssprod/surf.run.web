import { describe, expect, it } from 'vitest';
import { STOCK } from '../../sim/src/loadout';
import { DEFAULT_TUNING } from '../../sim/src/types';
import { CATALOG, catalogTotals } from '../src/catalog';
import { defaultSave } from '../src/save';
import { buy, equip, runLoadout, setGrab, setHeadStart, shopItems } from '../src/shop';
import { monthShelf } from '../src/monthly';
import { xpForLevel } from '../src/xp';

const rich = (coins = 100000, gems = 100) => ({ ...defaultSave(), coins, gems });

describe('catalogue', () => {
  it('totals 80,000 coins and 75 gems with six boards and seven upgrades', () => {
    expect(catalogTotals()).toEqual({ coins: 80000, gems: 75 });
    expect(CATALOG.filter((e) => e.kind === 'board').map((e) => e.id)).toEqual(['longboard', 'shortboard', 'fish', 'twinfin', 'gun', 'trickster']);
    expect(CATALOG.filter((e) => e.kind === 'upgrade')).toHaveLength(7);
    expect(new Set(CATALOG.map((e) => e.id)).size).toBe(CATALOG.length);
  });
});

describe('buy', () => {
  it('a board: spends coins, owned, not equipped; twice = owned', () => {
    const r = buy({ ...defaultSave(), coins: 600 }, 'shortboard');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.save.coins).toBe(100);
    expect(r.save.boards).toEqual(['longboard', 'shortboard']);
    expect(r.save.board).toBe('longboard');
    const again = buy(r.save, 'shortboard');
    expect(again).toMatchObject({ ok: false, reason: 'owned' });
  });

  it('insufficient funds say how many coins or gems are missing and change nothing', () => {
    const s = { ...defaultSave(), coins: 450 };
    expect(buy(s, 'shortboard')).toMatchObject({ ok: false, reason: 'coins', missing: 50, save: s });
    expect(buy({ ...s, gems: 10 }, 'deck.lava')).toMatchObject({ ok: false, reason: 'gems', missing: 5 });
    const card = shopItems(s, 'board').find((i) => i.entry.id === 'shortboard')!;
    expect(card).toMatchObject({ canBuy: false, missingCoins: 50 });
  });

  it('gem-priced cosmetics spend gems only', () => {
    const r = buy({ ...defaultSave(), coins: 5, gems: 30 }, 'deck.rainbow');
    expect(r).toMatchObject({ ok: true });
    if (r.ok) expect([r.save.coins, r.save.gems]).toEqual([5, 5]);
  });

  it('upgrades go up one level per purchase at the listed prices, then max', () => {
    let s = rich(9000);
    for (const [lvl, price] of [[1, 300], [2, 600], [3, 1200], [4, 2400], [5, 4500]] as const) {
      const before = s.coins;
      const r = buy(s, 'up.magnet');
      expect(r).toMatchObject({ ok: true, level: lvl });
      if (!r.ok) return;
      expect(before - r.save.coins).toBe(price);
      s = r.save;
    }
    expect(s.coins).toBe(0);
    expect(buy({ ...s, coins: 99999 }, 'up.magnet')).toMatchObject({ ok: false, reason: 'max' });
  });

  it('level locks: earned-only items are locked until their level, then free to claim', () => {
    const s = rich();
    expect(buy(s, 'shorts.storm')).toMatchObject({ ok: false, reason: 'locked' });
    const card = shopItems(s, 'shorts').find((i) => i.entry.id === 'shorts.storm')!;
    expect(card.locked).toBe('Level 1/7');
    expect(shopItems(s, 'deck').find(i => i.entry.id === 'deck.gold')?.locked).toBe('0/18 stars');
    const r = buy({ ...s, xp: xpForLevel(7) }, 'shorts.storm');
    expect(r).toMatchObject({ ok: true, spent: { coins: 0, gems: 0 } });
    expect(buy(s, 'deck.gold')).toMatchObject({ ok: false, reason: 'locked' });
  });

  it('unknown ids are refused', () => {
    expect(buy(rich(), 'deck.nope')).toMatchObject({ ok: false, reason: 'unknown' });
  });

  it('monthly items are bought through the shelf', () => {
    const shelf = monthShelf('2027-04');
    const r = buy(rich(), shelf[0]!.id, shelf);
    expect(r.ok).toBe(true);
  });
});

describe('equip', () => {
  it('only owned items; cosmetics go to their slot', () => {
    let s = rich();
    expect(equip(s, 'fish').ok).toBe(false);
    const b = buy(s, 'fish');
    if (!b.ok) throw new Error('buy');
    s = equip(b.save, 'fish').save;
    expect(s.board).toBe('fish');
    const c = buy(s, 'wake.aqua');
    if (!c.ok) throw new Error('buy');
    s = equip(c.save, 'wake.aqua').save;
    expect(s.cosmetics.wake).toBe('wake.aqua');
    expect(equip(s, 'up.magnet').ok).toBe(false);
  });
});

describe('run loadout', () => {
  it('Daily gets STOCK whatever is owned', () => {
    const s = { ...rich(), board: 'trickster', boards: ['longboard', 'trickster'], upgrades: { 'up.wax': 3 } };
    expect(runLoadout(s, 'daily')).toMatchObject({ tuning: STOCK, board: 'longboard', kit: [] });
  });

  it('board, upgrades, level and grab reach the tuning; Head Start only in Endless with the switch on', () => {
    const s = { ...rich(), xp: xpForLevel(5), board: 'shortboard', boards: ['longboard', 'shortboard'], upgrades: { 'up.magnet': 2, 'up.headstart': 1, 'up.coin': 3 } };
    const lvl = runLoadout(s, 'level');
    expect(lvl.tuning.steerSpeed).toBeCloseTo(DEFAULT_TUNING.steerSpeed * 1.2);
    expect(lvl.tuning.magnetTime).toBe(10);
    expect(lvl.tuning.startDist).toBe(DEFAULT_TUNING.startDist);
    expect(lvl.tuning.trickLevel).toBe(5);
    expect(lvl.tuning.grabIndex).toBe(3); // Stalefish, best unlocked at level 5
    expect(lvl.kit).toEqual(['up.coin', 'up.magnet']);
    expect(runLoadout(s, 'endless').tuning.startDist).toBe(1000);
    expect(runLoadout(setHeadStart(s, false), 'endless').tuning.startDist).toBe(DEFAULT_TUNING.startDist);
    expect(runLoadout(s, 'custom').tuning.startDist).toBe(DEFAULT_TUNING.startDist);
  });

  it('the grab can be chosen among the unlocked ones', () => {
    const s = { ...defaultSave(), xp: xpForLevel(5) };
    expect(setGrab(s, 2).ok).toBe(true);
    expect(runLoadout(setGrab(s, 2).save, 'level').tuning.grabIndex).toBe(2);
    expect(setGrab(s, 4).ok).toBe(false); // Indy is level 8
  });
});
