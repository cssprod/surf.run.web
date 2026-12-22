// Shop rules: buy, equip, upgrade (docs/economy.md section 3), and the run
// loadout the shell passes to the sim (sim-spec section 12).
import { STOCK, applyLoadout } from '../../sim/src/loadout';
import { BOARDS, DEFAULT_TUNING, TRICKS, type Tuning } from '../../sim/src/types';
import { CATALOG, DEFAULTS, earnedOnly, entry, kindOf, upgradeMax, upgradePrice } from './catalog';
import { totalStars } from './stars';
import { grabIndex, playerLevel } from './xp';
import type { CatalogEntry, RunMode, Save } from './types';

export type BuyFail = 'unknown' | 'owned' | 'max' | 'locked' | 'coins' | 'gems';

/** Unlock condition met (player level, stars, achievement tier 1). */
export function unlockMet(save: Save, e: CatalogEntry): boolean {
  const u = e.unlock;
  if (!u) return true;
  if (u.level !== undefined && playerLevel(save.xp) < u.level) return false;
  if (u.stars !== undefined && totalStars(save) < u.stars) return false;
  if (u.achievement !== undefined && (save.achievements[u.achievement] ?? 0) < 1) return false;
  return true;
}

/** Why an item is locked, for the card ('' when open). */
export function lockText(save: Save, e: CatalogEntry): string {
  if (unlockMet(save, e)) return '';
  const u = e.unlock!;
  if (u.level !== undefined) return `Level ${playerLevel(save.xp)}/${u.level}`;
  if (u.stars !== undefined) return `${totalStars(save)}/${u.stars} stars`;
  return 'Earn an achievement';
}

/** Level of an upgrade owned (0 = none). */
export function upgradeLevel(save: Save, id: string): number {
  return save.upgrades[id] ?? 0;
}

/** Owned: boards in `boards`, cosmetics in `cosmetics.owned`, an upgrade at level 1 or more. */
export function owns(save: Save, id: string): boolean {
  const kind = kindOf(id);
  if (kind === 'board') return save.boards.includes(id);
  if (kind === 'upgrade') return upgradeLevel(save, id) > 0;
  return save.cosmetics.owned.includes(id);
}

export function equipped(save: Save, id: string): boolean {
  return save.board === id || save.cosmetics.deck === id || save.cosmetics.wake === id || save.cosmetics.shorts === id;
}

/** The price of the next purchase of `e` (next level for upgrades), or null when owned or at max. */
export function nextPrice(save: Save, e: CatalogEntry): { coins: number; gems: number } | null {
  if (e.kind === 'upgrade') {
    const p = upgradePrice(e.id, upgradeLevel(save, e.id) + 1);
    return p === undefined ? null : { coins: p, gems: 0 };
  }
  if (owns(save, e.id)) return null;
  return { coins: e.price.coins ?? 0, gems: e.price.gems ?? 0 };
}

export interface ShopItem {
  entry: CatalogEntry; owned: boolean; equipped: boolean;
  /** upgrades: level owned and number of levels */
  level: number; maxLevel: number;
  /** next purchase, null when owned or maxed */
  price: { coins: number; gems: number } | null;
  /** '' when open, else what unlocks it */
  locked: string;
  earnedOnly: boolean;
  /** what is missing to buy it now (the card shows this and nothing else) */
  missingCoins: number; missingGems: number;
  canBuy: boolean;
}

export function itemState(save: Save, e: CatalogEntry): ShopItem {
  const price = nextPrice(save, e);
  const locked = lockText(save, e);
  const missingCoins = price ? Math.max(0, price.coins - save.coins) : 0;
  const missingGems = price ? Math.max(0, price.gems - save.gems) : 0;
  return {
    entry: e, owned: owns(save, e.id), equipped: equipped(save, e.id),
    level: e.kind === 'upgrade' ? upgradeLevel(save, e.id) : 0, maxLevel: upgradeMax(e.id),
    price, locked, earnedOnly: earnedOnly(e), missingCoins, missingGems,
    canBuy: !!price && !locked && missingCoins === 0 && missingGems === 0,
  };
}

/** Every item of the catalogue (plus `extra`, e.g. monthShelf) in shop order, optionally of one kind. */
export function shopItems(save: Save, kind?: CatalogEntry['kind'], extra: readonly CatalogEntry[] = []): ShopItem[] {
  return [...CATALOG, ...extra].filter((e) => !kind || e.kind === kind).map((e) => itemState(save, e));
}

export type BuyResult =
  | { ok: true; save: Save; spent: { coins: number; gems: number }; level?: number }
  | { ok: false; save: Save; reason: BuyFail; missing?: number };

/**
 * One purchase: a board, a cosmetic (also claims an earned-only item once its
 * unlock is met), or the next level of an upgrade. Spends coins and gems
 * earned in play; never money. A bought board or cosmetic is not equipped.
 */
export function buy(save: Save, id: string, extra: readonly CatalogEntry[] = []): BuyResult {
  const e = entry(id, extra);
  if (!e) return { ok: false, save, reason: 'unknown' };
  if (!unlockMet(save, e)) return { ok: false, save, reason: 'locked' };
  const price = nextPrice(save, e);
  if (!price) return { ok: false, save, reason: e.kind === 'upgrade' ? 'max' : 'owned' };
  if (save.coins < price.coins) return { ok: false, save, reason: 'coins', missing: price.coins - save.coins };
  if (save.gems < price.gems) return { ok: false, save, reason: 'gems', missing: price.gems - save.gems };
  const next: Save = { ...save, coins: save.coins - price.coins, gems: save.gems - price.gems };
  if (e.kind === 'upgrade') {
    const level = upgradeLevel(save, id) + 1;
    next.upgrades = { ...save.upgrades, [id]: level };
    return { ok: true, save: next, spent: price, level };
  }
  if (e.kind === 'board') next.boards = [...save.boards, id];
  else next.cosmetics = { ...save.cosmetics, owned: [...save.cosmetics.owned, id] };
  return { ok: true, save: next, spent: price };
}

/** Equips an owned board or cosmetic. */
export function equip(save: Save, id: string): { ok: boolean; save: Save } {
  const kind = kindOf(id);
  if (!kind || kind === 'upgrade' || !owns(save, id)) return { ok: false, save };
  if (kind === 'board') return { ok: true, save: { ...save, board: id } };
  return { ok: true, save: { ...save, cosmetics: { ...save.cosmetics, [kind]: id } } };
}

/** Earned-only cosmetics whose unlock is met and that are not owned yet (settleRun grants them). */
export function earnedItemsDue(save: Save): string[] {
  return CATALOG.filter((e) => earnedOnly(e) && !owns(save, e.id) && unlockMet(save, e)).map((e) => e.id);
}

/** The Head Start switch (Endless only). */
export function setHeadStart(save: Save, on: boolean): Save {
  return { ...save, headStartOn: on };
}

/** The grab equipped in the Trick Book (1-based, 0 = always the best unlocked). Refused if locked. */
export function setGrab(save: Save, index: number): { ok: boolean; save: Save } {
  if (index === 0) return { ok: true, save: { ...save, grab: 0 } };
  const g = TRICKS.grabs[index - 1];
  if (!g || g.level > playerLevel(save.xp)) return { ok: false, save };
  return { ok: true, save: { ...save, grab: index } };
}

export interface Loadout {
  tuning: Tuning; board: string;
  /** upgrade levels passed to applyLoadout */
  upgrades: Record<string, number>;
  /** upgrade ids above level 0, for the leaderboard kit icon */
  kit: string[];
}

/**
 * The tuning of a run. The Daily Challenge always gets STOCK. Elsewhere: the
 * equipped board, the owned upgrades, the player level and grab; Head Start
 * only in Endless with the switch on (level 0 in levels, editor levels and
 * when off). `base` is the tuning to start from (the live panel's in dev).
 */
export function runLoadout(save: Save, mode: RunMode, base: Tuning = DEFAULT_TUNING): Loadout {
  if (mode === 'daily') return { tuning: STOCK, board: BOARDS[0]!.id, upgrades: {}, kit: [] };
  const board = BOARDS.find((b) => b.id === save.board) ?? BOARDS.find((b) => b.id === DEFAULTS.board)!;
  const upgrades: Record<string, number> = { ...save.upgrades, 'up.headstart': mode === 'endless' && save.headStartOn ? upgradeLevel(save, 'up.headstart') : 0 };
  const tuning = applyLoadout(base, board, upgrades, playerLevel(save.xp), grabIndex(save));
  const kit = Object.keys(upgrades).filter((k) => (upgrades[k] ?? 0) > 0).sort();
  return { tuning, board: board.id, upgrades, kit };
}
