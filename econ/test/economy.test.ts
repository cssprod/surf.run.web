import { describe, expect, it } from 'vitest';
import {
  COSMETICS, ECON, SKUS, applyPurchase, autoGrant, buyCosmetic, canBuy, canClaimTier, canOfferAd, claimDaily, claimTier,
  dailyGift, equip, migrateEcon, newEconSave, noteRun, passTier, recordAd, starterOfferActive, swellXp,
} from '../src/economy';

const R = ECON.rules;
const DAY = 20000;
const run = { dist: 900, points: 1000, done: true, firstClear: false };
const played = (runs: number) => ({ ...newEconSave(), runs });

describe('catalog', () => {
  it('ids are unique and every reference resolves', () => {
    const ids = COSMETICS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const k of SKUS) for (const c of k.cosmetics ?? []) expect(ids).toContain(c);
    for (const t of ECON.pass.tiers) for (const r of [t.free, t.premium]) if ('cosmetic' in r) expect(ids).toContain(r.cosmetic);
    expect(ECON.pass.tiers).toHaveLength(30);
    expect(ECON.dailyGift).toHaveLength(7);
  });
  it('only shop cosmetics have a Shells price, and they are for sale', () => {
    for (const c of COSMETICS) expect(c.source === 'shop' ? c.price > 0 : c.price === 0).toBe(true);
  });
  it('the starter pack gives fewer coins than the cheapest stat board would cost to earn twice', () => {
    expect(SKUS.find((k) => k.id === 'surfrun.starter')!.coins).toBeLessThan(350);
  });
});

describe('rewarded ads', () => {
  it('no results-screen offers before the first few runs; free Shells and daily doubler any time', () => {
    const s = played(R.adsFirstOfferRun - 1);
    expect(canOfferAd(s, 'double', DAY)).toBe(false);
    expect(canOfferAd(s, 'continue', DAY)).toBe(false);
    expect(canOfferAd(s, 'shells', DAY)).toBe(true);
    s.runs += 1;
    expect(canOfferAd(s, 'double', DAY)).toBe(true);
  });
  it('the free-Shells placement and the global cap reset each day', () => {
    const s = played(10);
    for (let i = 0; i < R.adsShellsAdDailyCap; i++) expect(recordAd(s, 'shells', DAY)).toBe(R.adsShellsPerAd);
    expect(canOfferAd(s, 'shells', DAY)).toBe(false);
    while (s.ads.total < R.adsRewardedDailyCap) recordAd(s, 'double', DAY);
    expect(canOfferAd(s, 'double', DAY)).toBe(false);
    expect(canOfferAd(s, 'double', DAY + 1)).toBe(true);
    expect(canOfferAd(s, 'shells', DAY + 1)).toBe(true);
    expect(s.shells).toBe(R.adsShellsAdDailyCap * R.adsShellsPerAd);
  });
  it('Surf Club: no offers at all, bonuses granted automatically (free Shells excepted)', () => {
    const s = played(10);
    applyPurchase(s, 'surfrun.club');
    for (const p of ['double', 'continue', 'daily', 'shells'] as const) expect(canOfferAd(s, p, DAY)).toBe(false);
    expect(autoGrant(s, 'double')).toBe(true);
    expect(autoGrant(s, 'continue')).toBe(true);
    expect(autoGrant(s, 'shells')).toBe(false);
    expect(s.owned).toContain('skin.club');
  });
});

describe('daily gift', () => {
  it('walks the 7-day table and wraps', () => {
    const s = newEconSave();
    const got: number[] = [];
    for (let d = 0; d < 9; d++) { got.push(dailyGift(s, DAY + d)!.index); claimDaily(s, DAY + d, false); }
    expect(got).toEqual([1, 2, 3, 4, 5, 6, 7, 1, 2]);
  });
  it('once per day; doubling doubles; a missed day steps back one day, never to zero', () => {
    const s = newEconSave();
    for (let d = 0; d < 4; d++) claimDaily(s, DAY + d, false);
    expect(dailyGift(s, DAY + 3)).toBeNull();
    expect(dailyGift(s, DAY + 6)!.index).toBe(4);
    expect(claimDaily(s, DAY + 6, true)!.coins).toBe(ECON.dailyGift[3]!.coins * 2);
    const fresh = newEconSave();
    claimDaily(fresh, DAY, false);
    expect(dailyGift(fresh, DAY + 10)!.index).toBe(1);
  });
});

describe('cosmetics', () => {
  it('buy with Shells, equip only owned items in their slot', () => {
    const s = newEconSave();
    expect(buyCosmetic(s, 'skin.woodgrain')).toBe(false);
    s.shells = 1000;
    expect(buyCosmetic(s, 'skin.woodgrain')).toBe(true);
    expect(s.shells).toBe(850);
    expect(buyCosmetic(s, 'skin.woodgrain')).toBe(false);
    expect(buyCosmetic(s, 'skin.founder')).toBe(false);
    expect(equip(s, 'suit', 'skin.woodgrain')).toBe(false);
    expect(equip(s, 'skin', 'skin.retro')).toBe(false);
    expect(equip(s, 'skin', 'skin.woodgrain')).toBe(true);
    expect(equip(s, 'skin', null)).toBe(true);
  });
});

describe('Surf Pass', () => {
  it('runs earn Swell XP; tiers unlock in order; premium needs the pass', () => {
    const s = newEconSave();
    expect(swellXp(run)).toBe(Math.floor(900 * R.swellXpPerMetre + 1000 * R.swellXpPerPoint + R.swellXpPerClear));
    while (passTier(s.pass.xp) < 3) noteRun(s, run, 0);
    expect(canClaimTier(s, 4, false)).toBe(false);
    expect(claimTier(s, 1, false)).toEqual(ECON.pass.tiers[0]!.free);
    expect(claimTier(s, 1, false)).toBeNull();
    expect(claimTier(s, 3, true)).toBeNull();
    applyPurchase(s, ECON.pass.sku);
    expect(claimTier(s, 3, true)!.cosmetic).toBe('skin.magma');
    expect(s.owned).toContain('skin.magma');
  });
  it('the tier count is capped at 30', () => {
    expect(passTier(1e9)).toBe(30);
  });
  it('first clears pay Shells once per level (the caller says which run is first)', () => {
    const s = newEconSave();
    expect(noteRun(s, { ...run, firstClear: true }, 0).shells).toBe(R.shellsFirstClear);
    expect(noteRun(s, run, 0).shells).toBe(0);
  });
});

describe('purchases', () => {
  it('starter offer opens after the run threshold, lasts its hours, and sells once', () => {
    const s = newEconSave();
    for (let i = 0; i < R.starterOfferRun - 1; i++) noteRun(s, run, 1000);
    expect(starterOfferActive(s, 1000)).toBe(false);
    noteRun(s, run, 1000);
    expect(starterOfferActive(s, 1000 + 3600e3)).toBe(true);
    expect(starterOfferActive(s, 1000 + R.starterOfferHours * 3600e3)).toBe(false);
    expect(applyPurchase(s, 'surfrun.starter')).toEqual({ coins: 300, shells: 500 });
    expect(canBuy(s, 'surfrun.starter')).toBe(false);
    expect(starterOfferActive(s, 1000)).toBe(false);
  });
  it('Shells packs can be bought again and again', () => {
    const s = newEconSave();
    applyPurchase(s, 'surfrun.shells.s');
    applyPurchase(s, 'surfrun.shells.s');
    expect(s.shells).toBe(200);
    expect(s.iap).toEqual([]);
  });
  it('an old save gains new fields; a new season resets the pass only', () => {
    const s = migrateEcon({ shells: 5, pass: { season: 0, xp: 999, premium: true, claimed: ['f1'] } });
    expect(s.shells).toBe(5);
    expect(s.pass).toEqual(newEconSave().pass);
    expect(s.equipped.trail).toBeNull();
  });
});
