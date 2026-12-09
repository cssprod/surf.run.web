// Today: the local-day roll-over, the daily gift, the free revive and the
// Daily Challenge (docs/economy.md sections 3.4 and 7).
import { STOCK } from '../../sim/src/loadout';
import { fnv1a32 } from '../../sim/src/hash';
import { BOARDS, DEFAULT_TUNING, type Board, type Tuning } from '../../sim/src/types';
import economy from '../data/economy.json';
import { rollMissions } from './missions';
import type { RunMode, Save } from './types';

/** The local day is before the latest day ever seen: the clock was set back, nothing new is handed out. */
export function isClockBack(save: Save, local: string): boolean {
  return save.daily.maxDay !== '' && local < save.daily.maxDay;
}

/**
 * Call on start-up and before settling a run. On a new local day the
 * missions are rolled (started ones carried), the swap and the set bonus
 * reset. A day before `maxDay` changes nothing.
 */
export function openDay(save: Save, local: string): { save: Save; clockBack: boolean; newDay: boolean } {
  if (isClockBack(save, local)) return { save, clockBack: true, newDay: false };
  if (save.daily.day === local) return { save, clockBack: false, newDay: false };
  const missions = rollMissions(save, local);
  return {
    save: { ...save, daily: { ...save.daily, day: local, maxDay: local, missions, swapped: false, bonusPaid: false } },
    clockBack: false, newDay: true,
  };
}

// ---------------------------------------------------------------- gift

export type Reward = { coins: number; gems: number };
export const GIFT_CARD: readonly Reward[] = economy.gift;

export interface GiftState {
  /** 0-based step of the next gift on the 7-step card */
  step: number; reward: Reward; claimable: boolean;
  /** the gift after this one (shown as tomorrow's) */
  next: Reward;
  card: readonly Reward[];
}

/** The gift card: one step per local day the game is opened, never resets. */
export function giftState(save: Save, local: string): GiftState {
  const n = GIFT_CARD.length;
  const step = ((save.daily.giftStep % n) + n) % n;
  const claimable = !isClockBack(save, local) && local > save.daily.giftDay;
  return { step, reward: GIFT_CARD[step]!, claimable, next: GIFT_CARD[(step + 1) % n]!, card: GIFT_CARD };
}

/** Claims today's gift if it is claimable. */
export function claimGift(save: Save, local: string): { ok: boolean; save: Save; reward: Reward } {
  const g = giftState(save, local);
  if (!g.claimable) return { ok: false, save, reward: { coins: 0, gems: 0 } };
  const opened = openDay(save, local).save;
  return {
    ok: true, reward: g.reward,
    save: {
      ...opened, coins: opened.coins + g.reward.coins, gems: opened.gems + g.reward.gems,
      daily: { ...opened.daily, giftStep: (g.step + 1) % GIFT_CARD.length, giftDay: local },
    },
  };
}

// ---------------------------------------------------------------- revive

export type ReviveOffer = { offer: false } | { offer: true; free: boolean; gems: number };

function reviveRules(save: Save): { gems: number; freePerDay: number } {
  const lg = save.upgrades['up.lifeguard'] ?? 0;
  const r = lg > 0 ? economy.revive.lifeguard[Math.min(lg, economy.revive.lifeguard.length) - 1]! : economy.revive;
  return { gems: r.gems, freePerDay: r.freePerDay };
}

/** Free revives left today (0 on a clock set back). */
export function freeRevivesLeft(save: Save, local: string): number {
  if (isClockBack(save, local)) return 0;
  const used = save.daily.reviveDay === local ? save.daily.freeRevivesUsed : 0;
  return Math.max(0, reviveRules(save).freePerDay - used);
}

/**
 * The revive button of the wipeout sheet: offered once per run (`reviveMax`),
 * never in the Daily Challenge or an editor level, free for the first of the
 * local day, else gems; not offered at all when the player cannot pay.
 */
export function revivePrice(save: Save, mode: RunMode, local: string, revivesThisRun: number, reviveMax = DEFAULT_TUNING.reviveMax): ReviveOffer {
  if (mode === 'daily' || mode === 'custom' || revivesThisRun >= reviveMax) return { offer: false };
  if (freeRevivesLeft(save, local) > 0) return { offer: true, free: true, gems: 0 };
  const gems = reviveRules(save).gems;
  return save.gems >= gems ? { offer: true, free: false, gems } : { offer: false };
}

/** Pays for the revive; the shell sends the sim's `revive` input only after `ok`. */
export function payRevive(save: Save, mode: RunMode, local: string, revivesThisRun: number, reviveMax = DEFAULT_TUNING.reviveMax): { ok: boolean; save: Save; free: boolean } {
  const p = revivePrice(save, mode, local, revivesThisRun, reviveMax);
  if (!p.offer) return { ok: false, save, free: false };
  if (p.free) {
    const used = save.daily.reviveDay === local ? save.daily.freeRevivesUsed : 0;
    return { ok: true, free: true, save: { ...save, daily: { ...save.daily, reviveDay: local, freeRevivesUsed: used + 1 } } };
  }
  return { ok: true, free: false, save: { ...save, gems: save.gems - p.gems } };
}

// ---------------------------------------------------------------- Daily Challenge

/** Seed of the Daily course for a UTC day: `fnv1a32('daily:' + utcDay)`. */
export function dailySeed(utc: string): number {
  return fnv1a32('daily:' + utc);
}

/** Seed of the weekly Endless wave: `fnv1a32('week:' + isoWeek)`. */
export function weeklySeed(isoWeek: string): number {
  return fnv1a32('week:' + isoWeek);
}

export interface DailyKit { board: Board; upgrades: Record<string, number>; tricks: string[]; revive: false; tuning: Tuning }

/** The fixed Daily kit shown on its card: Longboard, no upgrades, Spin, Rail Grab, Tail Grab, Backflip, Front Flip, no revive. */
export function dailyKit(): DailyKit {
  return { board: BOARDS[0]!, upgrades: {}, tricks: [...economy.challenge.trickNames], revive: false, tuning: STOCK };
}

/** Medal for a distance: 0 none, 1 bronze, 2 silver, 3 gold. */
export function medalFor(dist: number): number {
  return economy.challenge.medalDist.filter((d) => dist >= d).length;
}

/** The Daily card: today's best, medal and the distance of the next medal (null after gold). */
export function challengeState(save: Save, utc: string): { utcDay: string; best: number; medal: number; next: number | null; seed: number } {
  const c = save.daily.challenge.utcDay === utc ? save.daily.challenge : { utcDay: utc, best: 0, medal: 0 };
  return { ...c, next: economy.challenge.medalDist[c.medal] ?? null, seed: dailySeed(utc) };
}

/** Coins and gems for going from medal `before` to `after` on the same day (a better medal pays the difference). */
export function medalRewards(before: number, after: number): { coins: number; gems: number } {
  if (after <= before) return { coins: 0, gems: 0 };
  const c = economy.challenge.medalCoins;
  const coins = (c[after - 1] ?? 0) - (before > 0 ? c[before - 1] ?? 0 : 0);
  const gold = economy.challenge.medalDist.length;
  return { coins, gems: after === gold && before < gold ? economy.challenge.goldGems : 0 };
}
