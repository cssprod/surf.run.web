// Monthly trophy and the Past Swells shelf (docs/economy.md section 7,
// second wave). Medal points of the local month unlock three rewards.
import economy from '../data/economy.json';
import monthJson from '../data/month.json';
import { addMonths, monthOf, monthsBetween } from './days';
import type { CatalogEntry, Save } from './types';

export interface MonthSet { id: string; name: string; deck: string; wake: string; shorts: string }
export const MONTH_SETS: readonly MonthSet[] = monthJson.sets;
export const LAUNCH_MONTH: string = monthJson.launchMonth;

/** The themed set of a month ('YYYY-MM'): the sets cycle from the launch month. */
export function monthSet(month: string): MonthSet {
  const n = MONTH_SETS.length;
  return MONTH_SETS[((monthsBetween(LAUNCH_MONTH, month) % n) + n) % n]!;
}

/** Points the monthly trophy gives for going from medal `before` to `after`. */
export function medalPoints(before: number, after: number): number {
  const p = economy.month.medalPoints;
  return after > before ? (p[after - 1] ?? 0) - (before > 0 ? p[before - 1] ?? 0 : 0) : 0;
}

export interface MonthGain { coins: number; gems: number; items: string[]; claimed: number[] }

/** Adds medal points for the local day's month (a new month starts at 0) and pays every threshold reached. */
export function addMonthPoints(save: Save, points: number, local: string): { save: Save; gain: MonthGain } {
  const id = monthOf(local);
  const m = save.month.id === id ? save.month : { id, points: 0, claimed: 0 };
  const total = m.points + points;
  const set = monthSet(id);
  const gain: MonthGain = { coins: 0, gems: 0, items: [], claimed: [] };
  let claimed = m.claimed;
  const owned = new Set(save.cosmetics.owned);
  while (claimed < economy.month.thresholds.length && total >= economy.month.thresholds[claimed]!) {
    claimed++;
    gain.claimed.push(claimed);
    if (claimed === 1) gain.coins += economy.month.rewardCoins;
    if (claimed === 2 && !owned.has(set.wake)) { gain.items.push(set.wake); owned.add(set.wake); }
    if (claimed === 3) {
      if (!owned.has(set.deck)) { gain.items.push(set.deck); owned.add(set.deck); }
      gain.gems += economy.month.rewardGems;
    }
  }
  return {
    gain,
    save: {
      ...save, coins: save.coins + gain.coins, gems: save.gems + gain.gems,
      cosmetics: { ...save.cosmetics, owned: [...owned] },
      month: { id, points: total, claimed },
    },
  };
}

/**
 * Monthly items for sale in `month`: this month's shorts, and every set of a
 * month at least `pastAfterMonths` old (since launch) on the Past Swells shelf.
 * Pass the result to `buy(save, id, extra)`.
 */
export function monthShelf(month: string): CatalogEntry[] {
  const out: CatalogEntry[] = [];
  const seen = new Set<string>();
  const push = (e: CatalogEntry): void => { if (!seen.has(e.id)) { seen.add(e.id); out.push(e); } };
  const cur = monthSet(month);
  push({ id: cur.shorts, kind: 'shorts', name: `${cur.name} shorts`, desc: 'This month only, then on Past Swells.', price: { coins: economy.month.shortsPrice } });
  const last = addMonths(month, -economy.month.pastAfterMonths);
  for (let m = LAUNCH_MONTH; monthsBetween(m, last) >= 0; m = addMonths(m, 1)) {
    const set = monthSet(m);
    const p = economy.month.pastPrices;
    push({ id: set.deck, kind: 'deck', name: `${set.name} deck`, desc: 'Past Swells.', price: { coins: p.deck } });
    push({ id: set.wake, kind: 'wake', name: `${set.name} wake`, desc: 'Past Swells.', price: { coins: p.wake } });
    push({ id: set.shorts, kind: 'shorts', name: `${set.name} shorts`, desc: 'Past Swells.', price: { coins: p.shorts } });
    if (seen.size >= MONTH_SETS.length * 3) break;
  }
  return out;
}
