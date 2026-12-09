// Leaderboards (docs/economy.md section 9). Two providers behind one
// interface: LocalProvider (this device plus CPU rivals from real bot runs,
// always labelled as computer rivals) and SharedProvider over the four-call
// SharedStore, off by default behind a parent gate.
import { rng } from '../../sim/src/hash';
import economy from '../data/economy.json';
import rivalsJson from '../data/rivals.json';
import { LEVEL_IDS } from './catalog';
import { weeklySeed } from './daily';
import { addDays, dayNumber, isoWeek, weekday } from './days';
import type { Days, Entry, KeyValueStore, LeaderboardProvider, RivalRun, RivalTable, Row, RunSummary, Save, SharedStore } from './types';

const LB = economy.leaderboard;

/** The bundled rivals table (a placeholder with no runs until tools/rivals.ts writes it). */
export const RIVALS: RivalTable = rivalsJson as unknown as RivalTable;

// ---------------------------------------------------------------- keys and order

export const ENDLESS_BOARD = 'endless';
export const levelBoard = (id: string): string => `level:${id}`;
export const weeklyBoard = (week: string): string => `endless:${week}`;
export const dailyBoard = (utc: string): string => `daily:${utc}`;

export type BoardKind = 'level' | 'endless' | 'weekly' | 'daily';
export function boardKind(key: string): BoardKind {
  if (key.startsWith('daily:')) return 'daily';
  if (key.startsWith('endless:')) return 'weekly';
  if (key.startsWith('level:')) return 'level';
  return 'endless';
}

/** Daily boards rank by distance, every other board by score. */
export function boardMetric(key: string): 'dist' | 'score' {
  return boardKind(key) === 'daily' ? 'dist' : 'score';
}

/** Negative when `a` ranks above `b`. */
export function compareEntries(key: string, a: Entry, b: Entry): number {
  const m = boardMetric(key), o = m === 'dist' ? 'score' : 'dist';
  return (b[m] - a[m]) || (b[o] - a[o]) || (a.seconds - b.seconds);
}

/** Boards a paid run is entered on. The weekly board only when the Endless seed is this week's wave. */
export function boardKeysForRun(s: RunSummary, days: Days): string[] {
  if (s.mode === 'level') return [levelBoard(s.level)];
  if (s.mode === 'daily') return [dailyBoard(days.utc)];
  if (s.mode === 'endless') {
    const week = isoWeek(days.utc);
    return s.seed !== undefined && s.seed === weeklySeed(week) ? [ENDLESS_BOARD, weeklyBoard(week)] : [ENDLESS_BOARD];
  }
  return []; // custom levels have no board
}

/** The board entry of a run. `build` is the game build string; `day` the UTC day. */
export function entryFromRun(save: Save, s: RunSummary, loadout: { board: string; kit: string[] }, day: string, build: string): Entry {
  return {
    pid: save.profile.pid, name: save.profile.name, score: Math.floor(s.score), dist: Math.floor(s.dist),
    seconds: Math.round(s.seconds), coins: s.coins, surfboard: loadout.board, kit: [...loadout.kit],
    revived: s.revives > 0, day, build,
  };
}

// ---------------------------------------------------------------- CPU rivals

const slug = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]+/g, '-');

/** Daily and weekly boards use the practice table: their rivals ran fixed practice courses, not this one. */
export function isPracticeBoard(key: string): boolean {
  const k = boardKind(key);
  return k === 'daily' || k === 'weekly';
}

/** The label shown on a CPU row. */
export function cpuLabel(key: string): string {
  return isPracticeBoard(key) ? 'CPU, practice course' : 'CPU';
}

function rivalRuns(key: string, rivals: RivalTable): RivalRun[] {
  const k = boardKind(key);
  if (k === 'level' || k === 'endless') return rivals.boards[key] ?? [];
  let idx: number;
  if (k === 'daily') idx = weekday(key.slice('daily:'.length));
  else idx = Number(key.slice(-2)) % 7;
  return Number.isFinite(idx) ? rivals.practice[idx] ?? [] : [];
}

/** CPU rows of a board: real bot runs, tagged `cpu`, never adjusted to the player. */
export function cpuEntries(key: string, rivals: RivalTable = RIVALS): Entry[] {
  return rivalRuns(key, rivals).map((r) => ({
    pid: `cpu:${slug(r.name)}`, name: r.name, score: r.score, dist: r.dist, seconds: r.seconds, coins: r.coins,
    surfboard: r.surfboard, kit: [], revived: false, day: '', build: '', cpu: true,
  }));
}

function windowAround<T>(list: T[], i: number, n: number): T[] {
  if (i < 0) return [];
  const start = Math.max(0, Math.min(i - Math.floor(n / 2), list.length - n));
  return list.slice(start, start + n);
}

// ---------------------------------------------------------------- local

export const LOCAL_PREFIX = 'surfrun.board.';

/** This device: the player's ten best runs per board plus CPU rivals. Storage key `surfrun.board.<key>`. */
export class LocalProvider implements LeaderboardProvider {
  readonly id = 'local' as const;
  constructor(private readonly kv: KeyValueStore, private readonly rivals: RivalTable = RIVALS) {}

  private own(key: string): Entry[] {
    try {
      const v = JSON.parse(this.kv.get(LOCAL_PREFIX + key) ?? '[]') as unknown;
      return Array.isArray(v) ? (v as Entry[]).filter((e) => e && typeof e.score === 'number') : [];
    } catch { return []; }
  }

  private merged(key: string): Entry[] {
    return [...this.own(key), ...cpuEntries(key, this.rivals)].sort((a, b) => compareEntries(key, a, b));
  }

  submit(key: string, entry: Entry): Promise<{ rank: number }> {
    const own = [...this.own(key), { ...entry, cpu: false }].sort((a, b) => compareEntries(key, a, b)).slice(0, LB.localOwnRuns);
    this.kv.set(LOCAL_PREFIX + key, JSON.stringify(own));
    const list = this.merged(key);
    const i = list.findIndex((e) => !e.cpu && e.pid === entry.pid && compareEntries(key, e, entry) === 0);
    return Promise.resolve({ rank: i + 1 });
  }

  top(key: string, n: number): Promise<Entry[]> {
    return Promise.resolve(this.merged(key).slice(0, n));
  }

  around(key: string, pid: string, n: number = LB.aroundDefault): Promise<Entry[]> {
    const list = this.merged(key);
    return Promise.resolve(windowAround(list, list.findIndex((e) => e.pid === pid), n));
  }

  forget(pid: string): Promise<void> {
    for (const k of this.kv.keys()) {
      if (!k.startsWith(LOCAL_PREFIX)) continue;
      const key = k.slice(LOCAL_PREFIX.length);
      const left = this.own(key).filter((e) => e.pid !== pid);
      if (left.length) this.kv.set(k, JSON.stringify(left)); else this.kv.remove(k);
    }
    return Promise.resolve();
  }
}

// ---------------------------------------------------------------- shared

/** Rows that cannot come from a real run: score above distance + coins + 400 a second, or faster than 80 m/s. */
export function plausible(e: Entry): boolean {
  const nums = [e.score, e.dist, e.seconds, e.coins];
  if (!nums.every((x) => typeof x === 'number' && Number.isFinite(x) && x >= 0)) return false;
  if (e.score > e.dist + LB.plausibleCoinScore * e.coins + LB.plausibleScorePerSecond * e.seconds) return false;
  if (e.dist > LB.plausibleMaxSpeed * e.seconds) return false;
  return true;
}

/** UTF-8 byte length (no TextEncoder in meta/). */
export function utf8Length(s: string): number {
  let n = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c < 0x80) n += 1;
    else if (c < 0x800) n += 2;
    else if (c >= 0xd800 && c < 0xdc00) { n += 4; i++; }
    else n += 3;
  }
  return n;
}

/** ISO date after which a row is dropped: daily 7 days, weekly 5 weeks, all-time 180 days after the run. */
export function rowExpiry(key: string, day: string): string {
  const r = LB.retentionDays;
  const k = boardKind(key);
  return addDays(day, k === 'daily' ? r.daily : k === 'weekly' ? r.weekly : r.allTime);
}

const expired = (row: Row, today: string): boolean => row.exp < today;
const strip = (row: Row): Entry => { const { exp: _exp, ...e } = row; return e; };

/**
 * The shared board (hosted preview only, off by default). One row per player
 * per board under `<boardKey>/<pid>`, replaced only by a better run. The
 * store's `list(prefix)` must return rows best first (by `dist` for `daily:`
 * boards, by `score` otherwise). `today` gives the UTC day (injected; meta/
 * reads no clock). No replay is ever uploaded.
 */
export class SharedProvider implements LeaderboardProvider {
  readonly id = 'shared' as const;
  constructor(private readonly store: SharedStore, private readonly today: () => string) {}

  async submit(key: string, entry: Entry): Promise<{ rank: number }> {
    if (entry.cpu) throw new Error('shared board: CPU rows are never uploaded');
    if (!plausible(entry)) throw new Error('shared board: row rejected as impossible');
    const today = this.today();
    const day = Number.isFinite(dayNumber(entry.day)) ? entry.day : today;
    const row: Row = { ...entry, day, exp: rowExpiry(key, day) };
    if (utf8Length(JSON.stringify(row)) > LB.rowMaxBytes) throw new Error('shared board: row too large');
    const id = `${key}/${entry.pid}`;
    const old = await this.store.get(id);
    if (!old || expired(old, today) || compareEntries(key, row, old) < 0) await this.store.put(id, row);
    const list = await this.top(key, LB.sharedTopMax);
    return { rank: list.findIndex((e) => e.pid === entry.pid) + 1 }; // 0 = outside the top 50
  }

  async top(key: string, n: number): Promise<Entry[]> {
    const today = this.today();
    const rows = await this.store.list(`${key}/`, Math.min(n, LB.sharedTopMax));
    const out: Entry[] = [];
    for (const r of rows) {
      if (expired(r, today)) { await this.store.remove(`${key}/${r.pid}`); continue; }
      out.push(strip(r));
    }
    return out.sort((a, b) => compareEntries(key, a, b)).slice(0, n);
  }

  async around(key: string, pid: string, n: number = LB.aroundDefault): Promise<Entry[]> {
    const list = await this.top(key, LB.sharedTopMax);
    const i = list.findIndex((e) => e.pid === pid);
    if (i >= 0) return windowAround(list, i, n);
    const own = await this.store.get(`${key}/${pid}`);
    return own && !expired(own, this.today()) ? [strip(own)] : [];
  }

  /** "Delete my scores": removes the id's row on every board it can still have one on. */
  async forget(pid: string): Promise<void> {
    for (const key of sharedBoardKeys(this.today())) await this.store.remove(`${key}/${pid}`);
  }
}

/** Every board key that can still hold an unexpired row on `today`. */
export function sharedBoardKeys(today: string): string[] {
  const r = LB.retentionDays;
  const keys = [...LEVEL_IDS.map(levelBoard), ENDLESS_BOARD];
  const weeks = new Set<string>();
  for (let d = 0; d <= r.weekly + 7; d++) weeks.add(weeklyBoard(isoWeek(addDays(today, -d))));
  for (let d = 0; d <= r.daily + 1; d++) keys.push(dailyBoard(addDays(today, -d)));
  return [...keys, ...weeks];
}

/**
 * Uses the shared provider and falls back to the local one on any error
 * ("This device"); `id` tells Ranks which one answered last.
 */
export class FallbackProvider implements LeaderboardProvider {
  private failed = false;
  constructor(private readonly shared: LeaderboardProvider, private readonly local: LeaderboardProvider) {}
  get id(): 'local' | 'shared' { return this.failed ? 'local' : 'shared'; }
  private async run<T>(f: (p: LeaderboardProvider) => Promise<T>): Promise<T> {
    try { const v = await f(this.shared); this.failed = false; return v; } catch { this.failed = true; return f(this.local); }
  }
  submit(key: string, entry: Entry): Promise<{ rank: number }> { return this.run((p) => p.submit(key, entry)); }
  top(key: string, n: number): Promise<Entry[]> { return this.run((p) => p.top(key, n)); }
  around(key: string, pid: string, n: number): Promise<Entry[]> { return this.run((p) => p.around(key, pid, n)); }
  async forget(pid: string): Promise<void> { await this.local.forget(pid); await this.shared.forget(pid); }
}

/** Local unless online ranks are switched on (behind the parent gate) and the host offers a store. */
export function pickProvider(save: Save, store: SharedStore | null, local: LeaderboardProvider, today: () => string): LeaderboardProvider {
  if (save.settings.online !== 'on' || !store) return local;
  return new FallbackProvider(new SharedProvider(store, today), local);
}

// ---------------------------------------------------------------- parent gate

export interface GateQuestion { a: number; b: number; text: string }

/** "Ask a grown-up": a two-digit number times a one-digit number. */
export function parentGate(seed: number): GateQuestion {
  const next = rng(seed);
  const g = economy.gate;
  const a = g.aMin + Math.floor(next() * (g.aMax - g.aMin + 1));
  const b = g.bMin + Math.floor(next() * (g.bMax - g.bMin + 1));
  return { a, b, text: `${a} x ${b} = ?` };
}

export function checkGate(q: GateQuestion, answer: string): boolean {
  return answer.trim() === String(q.a * q.b);
}

/** Switches online ranks on (only with a solved gate) or off. */
export function setOnline(save: Save, on: boolean, gate?: { q: GateQuestion; answer: string }): { ok: boolean; save: Save } {
  if (!on) return { ok: true, save: { ...save, settings: { ...save.settings, online: 'off' } } };
  if (!gate || !checkGate(gate.q, gate.answer)) return { ok: false, save };
  return { ok: true, save: { ...save, settings: { ...save.settings, online: 'on' } } };
}
