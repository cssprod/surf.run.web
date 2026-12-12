// Economy v2 rules (docs/economy.md): Shells, cosmetics, rewarded-ad caps,
// purchases, daily gift and Surf Pass. Pure: no DOM, no clock. The caller
// passes `day` (whole days since the epoch, UTC) and `nowMs`, so tests and the
// web preview's "simulate a new day" can move time freely. Nothing here ever
// touches a run: coins are returned to the caller, which owns the coin wallet.
// Functions that change state mutate the EconSave they are given.
import data from '../economy.json';

export const ECON = data;
export type Rules = typeof data.rules;
export type Cosmetic = (typeof data.cosmetics)[number] & { colors?: { board?: string; nose?: string; suit?: string; trail?: string } };
export type CosmeticKind = 'skin' | 'suit' | 'trail' | 'celebration';
export type Sku = (typeof data.skus)[number] & { shells?: number; coins?: number; cosmetics?: string[]; pass?: number };
export type Placement = 'double' | 'continue' | 'daily' | 'shells';
export interface Reward { coins?: number; shells?: number; cosmetic?: string }

export const COSMETICS: Cosmetic[] = data.cosmetics;
export const SKUS: Sku[] = data.skus;
export const cosmetic = (id: string): Cosmetic | undefined => COSMETICS.find((c) => c.id === id);
export const sku = (id: string): Sku | undefined => SKUS.find((s) => s.id === id);

export interface EconSave {
  shells: number;
  owned: string[];
  equipped: Record<CosmeticKind, string | null>;
  /** non-consumable products owned */
  iap: string[];
  pass: { season: number; xp: number; premium: boolean; claimed: string[] };
  daily: { streak: number; lastDay: number | null };
  ads: { day: number | null; counts: Partial<Record<Placement, number>>; total: number };
  /** finished or wiped-out runs, lifetime */
  runs: number;
  /** when the starter offer was first shown (ms), or null */
  starterAt: number | null;
}

export function newEconSave(): EconSave {
  return {
    shells: 0, owned: [], equipped: { skin: null, suit: null, trail: null, celebration: null }, iap: [],
    pass: { season: data.pass.season, xp: 0, premium: false, claimed: [] },
    daily: { streak: 0, lastDay: null }, ads: { day: null, counts: {}, total: 0 }, runs: 0, starterAt: null,
  };
}

/** Fill in fields missing from an older save. A new season resets the pass. */
export function migrateEcon(p: Partial<EconSave> | undefined): EconSave {
  const s = newEconSave();
  if (!p) return s;
  Object.assign(s, p);
  s.equipped = { ...newEconSave().equipped, ...p.equipped };
  s.ads = { ...newEconSave().ads, ...p.ads };
  s.daily = { ...newEconSave().daily, ...p.daily };
  if (!p.pass || p.pass.season !== data.pass.season) s.pass = newEconSave().pass;
  return s;
}

export const hasClub = (s: EconSave): boolean => s.iap.includes('surfrun.club');

// --- rewarded ads -------------------------------------------------------------
const PLACEMENT_DAILY_CAP: Partial<Record<Placement, keyof Rules>> = {
  shells: 'adsShellsAdDailyCap', daily: 'adsDailyGiftCap',
};

function rollDay(s: EconSave, day: number): void {
  if (s.ads.day !== day) s.ads = { day, counts: {}, total: 0 };
}

/**
 * May the game show this ad offer now? Never for Surf Club members (they get
 * the bonus without an ad, see `autoGrant`), never before adsFirstOfferRun
 * runs, and never past the daily caps. Per-run and per-screen limits
 * (one double per results screen, revivesPerRun) are the caller's.
 */
export function canOfferAd(s: EconSave, p: Placement, day: number, r: Rules = data.rules): boolean {
  if (hasClub(s)) return false;
  if (p !== 'shells' && p !== 'daily' && s.runs < r.adsFirstOfferRun) return false;
  rollDay(s, day);
  if (s.ads.total >= r.adsRewardedDailyCap) return false;
  const capKey = PLACEMENT_DAILY_CAP[p];
  return !capKey || (s.ads.counts[p] ?? 0) < (r[capKey] as number);
}

/** Surf Club members get double coins, the continue and the daily doubler automatically. */
export const autoGrant = (s: EconSave, p: Placement): boolean => hasClub(s) && p !== 'shells';

/** Count a watched ad. Returns the Shells it grants (only the free-Shells placement grants any). */
export function recordAd(s: EconSave, p: Placement, day: number, r: Rules = data.rules): number {
  rollDay(s, day);
  s.ads.total += 1;
  s.ads.counts[p] = (s.ads.counts[p] ?? 0) + 1;
  if (p !== 'shells') return 0;
  s.shells += r.adsShellsPerAd;
  return r.adsShellsPerAd;
}

// --- daily gift ---------------------------------------------------------------
/** The gift waiting today (1-based day of the 7-day table), or null if already claimed. */
export function dailyGift(s: EconSave, day: number): { index: number; reward: Reward } | null {
  const last = s.daily.lastDay;
  if (last === day) return null;
  // A missed day does not reset the streak to zero: it steps back one day.
  const index = last === null ? 1 : day - last === 1 ? (s.daily.streak % 7) + 1 : Math.max(1, s.daily.streak);
  return { index, reward: { ...data.dailyGift[index - 1]! } };
}

/** Claim today's gift (doubled by an ad or Surf Club). Shells are added; coins are returned. */
export function claimDaily(s: EconSave, day: number, doubled: boolean): Reward | null {
  const g = dailyGift(s, day);
  if (!g) return null;
  const k = doubled ? 2 : 1;
  const out: Reward = { coins: (g.reward.coins ?? 0) * k, shells: (g.reward.shells ?? 0) * k };
  s.shells += out.shells!;
  s.daily = { streak: g.index, lastDay: day };
  return out;
}

// --- cosmetics ----------------------------------------------------------------
export function buyCosmetic(s: EconSave, id: string): boolean {
  const c = cosmetic(id);
  if (!c || c.source !== 'shop' || s.owned.includes(id) || s.shells < c.price) return false;
  s.shells -= c.price;
  s.owned.push(id);
  return true;
}

/** Equip an owned cosmetic, or pass null to go back to the default look for that slot. */
export function equip(s: EconSave, kind: CosmeticKind, id: string | null): boolean {
  if (id !== null && (!s.owned.includes(id) || cosmetic(id)?.kind !== kind)) return false;
  s.equipped[kind] = id;
  return true;
}

// --- runs, Surf Pass ----------------------------------------------------------
export interface RunSummary { dist: number; points: number; done: boolean; firstClear: boolean }

export function swellXp(run: RunSummary, r: Rules = data.rules): number {
  return Math.floor(run.dist * r.swellXpPerMetre + run.points * r.swellXpPerPoint + (run.done ? r.swellXpPerClear : 0));
}

export const passTier = (xp: number, r: Rules = data.rules): number =>
  Math.min(data.pass.tiers.length, Math.floor(xp / r.passTierXp));

/** Book a finished run: run count, starter offer timer, Swell XP, first-clear Shells. */
export function noteRun(s: EconSave, run: RunSummary, nowMs: number, r: Rules = data.rules): { xp: number; shells: number; tiersGained: number } {
  s.runs += 1;
  if (s.starterAt === null && s.runs >= r.starterOfferRun) s.starterAt = nowMs;
  const xp = swellXp(run, r);
  const before = passTier(s.pass.xp, r);
  s.pass.xp += xp;
  const shells = run.firstClear && run.done ? r.shellsFirstClear : 0;
  s.shells += shells;
  return { xp, shells, tiersGained: passTier(s.pass.xp, r) - before };
}

export const tierKey = (tier: number, premium: boolean): string => `${premium ? 'p' : 'f'}${tier}`;

export function canClaimTier(s: EconSave, tier: number, premium: boolean, r: Rules = data.rules): boolean {
  return tier >= 1 && tier <= passTier(s.pass.xp, r) && (!premium || s.pass.premium) &&
    !s.pass.claimed.includes(tierKey(tier, premium));
}

/** Claim one pass reward. Shells and cosmetics are added; coins are returned. */
export function claimTier(s: EconSave, tier: number, premium: boolean, r: Rules = data.rules): Reward | null {
  if (!canClaimTier(s, tier, premium, r)) return null;
  const t = data.pass.tiers[tier - 1]!;
  const reward: Reward = { ...(premium ? t.premium : t.free) };
  s.pass.claimed.push(tierKey(tier, premium));
  if (reward.shells) s.shells += reward.shells;
  if (reward.cosmetic && !s.owned.includes(reward.cosmetic)) s.owned.push(reward.cosmetic);
  return reward;
}

// --- purchases (preview: no money changes hands in the web build) -------------
export function starterOfferActive(s: EconSave, nowMs: number, r: Rules = data.rules): boolean {
  return s.starterAt !== null && !s.iap.includes('surfrun.starter') && nowMs < s.starterAt + r.starterOfferHours * 3600e3;
}

/** May this product be bought? Non-consumables only once; the pass only for the current season. */
export function canBuy(s: EconSave, id: string): boolean {
  const k = sku(id);
  if (!k) return false;
  if (k.type === 'non-consumable' && s.iap.includes(id)) return false;
  return k.pass === undefined || k.pass === data.pass.season;
}

/** Grant a completed purchase. Shells and cosmetics are added; coins are returned. */
export function applyPurchase(s: EconSave, id: string): Reward | null {
  const k = sku(id);
  if (!k || !canBuy(s, id)) return null;
  if (k.type === 'non-consumable') s.iap.push(id);
  if (k.shells) s.shells += k.shells;
  for (const c of k.cosmetics ?? []) if (!s.owned.includes(c)) s.owned.push(c);
  if (k.pass !== undefined) s.pass.premium = true;
  return { coins: k.coins ?? 0, shells: k.shells ?? 0 };
}
