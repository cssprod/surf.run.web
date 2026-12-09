// Types of the meta-game (docs/economy.md). Pure TypeScript: no DOM, no
// clock and no random calls in meta/ (time and the local-day offset are
// passed in). Frozen by WP0; WP4 builds the functions on these shapes.
import type { Cause, RunMode, RunSummary } from '@sim';

export type { Cause, RunMode, RunSummary };

// ---------------------------------------------------------------- save (economy 11)

/** Per level id (and `endless`): best run and stars. */
export interface LevelBest {
  score: number; dist: number; done: boolean;
  /** bits: 1 flag, 2 trophy, 4 gems */
  stars: number;
  /** level gems ever found, OR of RunSummary.gemMask */
  gemMask: number;
}
export interface MissionState { id: string; goal: number; have: number; done: boolean; carried: boolean }
export interface DailyState {
  /** local days, 'YYYY-MM-DD' */
  day: string; maxDay: string;
  missions: MissionState[]; swapped: boolean; bonusPaid: boolean;
  /** local days */
  giftStep: number; giftDay: string; reviveDay: string; freeRevivesUsed: number;
  challenge: { utcDay: string; best: number; medal: number };
}
export interface Settings {
  music: number; sfx: number; haptics: boolean; shake: boolean; flashes: boolean; reduceMotion: boolean;
  control: 'touch' | 'tilt'; touchAnalog: boolean; sens: number; tiltRange: number; tiltDead: number; tiltInvert: boolean;
  crouchToggle: boolean; holdAssist: boolean; buttons: 'both' | 'left' | 'right'; buttonSize: number;
  quality: 'auto' | 'high' | 'medium' | 'low'; fps: boolean;
  online: 'off' | 'on'; tester: string; unlockAll: boolean;
}
/** localStorage key `surfrun.save`, version 2. */
export interface Save {
  v: 2; coins: number; gems: number; xp: number; runs: number;
  best: Record<string, LevelBest>;
  boards: string[]; board: string; grab: number;
  cosmetics: { owned: string[]; deck: string; wake: string; shorts: string };
  upgrades: Record<string, number>; headStartOn: boolean;
  daily: DailyState;
  month: { id: string; points: number; claimed: number };
  /** tier reached, 0 to 3 */
  achievements: Record<string, number>;
  stats: Record<string, number>;
  profile: { pid: string; name: string };
  /** one-time hints and prompts already shown */
  seen: string[];
  legacy?: { best: Record<string, { score: number; dist: number }> };
  settings: Settings;
}
/** `migrate(raw)` result: pure; the store writes `backup` and the save. */
export interface MigrateResult { save: Save; backup?: { key: string; raw: string }; ask?: 'newer' }

// ---------------------------------------------------------------- catalogue (economy 3)

export type CatalogKind = 'board' | 'deck' | 'wake' | 'shorts' | 'upgrade';
export interface CatalogEntry {
  id: string; kind: CatalogKind; name: string; desc: string;
  price: { coins?: number; gems?: number };
  unlock?: { level?: number; stars?: number; achievement?: string };
}

// ---------------------------------------------------------------- leaderboards (economy 9)

export interface Entry {
  pid: string; name: string; score: number; dist: number; seconds: number; coins: number;
  /** board id the run was surfed on */
  surfboard: string;
  /** upgrade ids with a level above 0, for the kit icon */
  kit: string[];
  revived: boolean; day: string; build: string; cpu?: boolean;
}
export interface LeaderboardProvider {
  id: 'local' | 'shared';
  submit(boardKey: string, entry: Entry): Promise<{ rank: number }>;
  top(boardKey: string, n: number): Promise<Entry[]>;
  around(boardKey: string, pid: string, n: number): Promise<Entry[]>;
  forget(pid: string): Promise<void>;
}
/** A shared-board row: an Entry plus the ISO date after which it is dropped. */
export type Row = Entry & { exp: string };
/** The four calls the game shell adapts from the host's database (key `<boardKey>/<pid>`). */
export interface SharedStore {
  get(key: string): Promise<Row | null>;
  put(key: string, row: Row): Promise<void>;
  /** best first */
  list(prefix: string, limit: number): Promise<Row[]>;
  remove(key: string): Promise<void>;
}

// ---------------------------------------------------------------- payments (economy 1)

export interface Product { id: string; name: string }
export interface PurchaseResult { ok: boolean; reason?: string }
/** Ships only as NullPayments (available() false, no products). */
export interface PaymentProvider {
  available(): boolean;
  products(): Product[];
  purchase(id: string): Promise<PurchaseResult>;
}
