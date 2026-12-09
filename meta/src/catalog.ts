// The shop catalogue (docs/economy.md section 3): boards from the sim's
// boards.json, sim upgrades from upgrades.json, the rest from
// meta/data/catalog.json. Read-only data and lookups.
import { BOARDS, UPGRADES } from '../../sim/src/types';
import catalogJson from '../data/catalog.json';
import levelsJson from '../data/levels.json';
import type { CatalogEntry, CatalogKind } from './types';

interface CatalogFile {
  defaults: { board: string; deck: string; wake: string; shorts: string };
  upgradeText: Record<string, { desc: string }>;
  metaUpgrades: { id: string; name: string; desc: string; prices: number[] }[];
  upgradeOrder: string[];
  cosmetics: CatalogEntry[];
}
const FILE = catalogJson as unknown as CatalogFile;

/** Default board and cosmetics (free, always owned). */
export const DEFAULTS = Object.freeze({ ...FILE.defaults });

/** Level ids: campaign in unlock order, then the bonus level. */
export const CAMPAIGN_IDS: readonly string[] = levelsJson.campaign;
export const BONUS_IDS: readonly string[] = levelsJson.bonus;
export const LEVEL_IDS: readonly string[] = [...levelsJson.campaign, ...levelsJson.bonus];
export const GEMS_PER_LEVEL: number = levelsJson.gemsPerLevel;

const coinPrice = (n: number): { coins?: number } => (n > 0 ? { coins: n } : {});

function buildUpgrades(): CatalogEntry[] {
  const out: CatalogEntry[] = [];
  for (const id of FILE.upgradeOrder) {
    const sim = UPGRADES.find((u) => u.id === id);
    const meta = FILE.metaUpgrades.find((u) => u.id === id);
    const prices = sim ? sim.prices : meta ? meta.prices : null;
    if (!prices) throw new Error(`catalog: unknown upgrade ${id}`);
    out.push({
      id, kind: 'upgrade', name: sim ? sim.name : meta!.name,
      desc: sim ? FILE.upgradeText[id]?.desc ?? '' : meta!.desc,
      price: coinPrice(prices[0] ?? 0), prices: [...prices],
    });
  }
  return out;
}

/** Every entry of the launch catalogue, in shop order (boards, designs, wake, shorts, upgrades). */
export const CATALOG: readonly CatalogEntry[] = Object.freeze([
  ...BOARDS.map((b): CatalogEntry => ({ id: b.id, kind: 'board', name: b.name, desc: b.desc, price: coinPrice(b.price) })),
  ...FILE.cosmetics.filter((c) => c.kind === 'deck'),
  ...FILE.cosmetics.filter((c) => c.kind === 'wake'),
  ...FILE.cosmetics.filter((c) => c.kind === 'shorts'),
  ...buildUpgrades(),
]);

const BY_ID = new Map(CATALOG.map((e) => [e.id, e]));

/** The entry of `id`, also searching `extra` (monthly items), or undefined. */
export function entry(id: string, extra: readonly CatalogEntry[] = []): CatalogEntry | undefined {
  return BY_ID.get(id) ?? extra.find((e) => e.id === id);
}

/** Kind of a cosmetic or board id from its prefix (works for monthly ids too). */
export function kindOf(id: string): CatalogKind | undefined {
  const e = BY_ID.get(id);
  if (e) return e.kind;
  if (id.startsWith('deck.')) return 'deck';
  if (id.startsWith('wake.')) return 'wake';
  if (id.startsWith('shorts.')) return 'shorts';
  if (id.startsWith('up.')) return 'upgrade';
  return undefined;
}

/** Number of levels of an upgrade (0 if not an upgrade). */
export function upgradeMax(id: string): number {
  return BY_ID.get(id)?.prices?.length ?? 0;
}

/** Coin price of buying upgrade level `level` (1-based), or undefined past the last level. */
export function upgradePrice(id: string, level: number): number | undefined {
  return BY_ID.get(id)?.prices?.[level - 1];
}

/** Earned-only: no price and an unlock condition. */
export function earnedOnly(e: CatalogEntry): boolean {
  return !e.price.coins && !e.price.gems && !!e.unlock && e.kind !== 'upgrade';
}

/** Total price of the whole launch catalogue (every board, cosmetic and upgrade level). */
export function catalogTotals(): { coins: number; gems: number } {
  let coins = 0, gems = 0;
  for (const e of CATALOG) {
    if (e.prices) coins += e.prices.reduce((a, b) => a + b, 0);
    else { coins += e.price.coins ?? 0; gems += e.price.gems ?? 0; }
  }
  return { coins, gems };
}
