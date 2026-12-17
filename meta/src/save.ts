// Save version 2 and the pure migration (docs/economy.md section 11).
// `migrate` writes nothing: the shell's store writes `backup` and the save.
import { BOARDS } from '../../sim/src/types';
import defaultsJson from '../data/save-defaults.json';
import { DEFAULTS, LEVEL_IDS } from './catalog';
import { migrateXp } from './xp';
import type { LevelBest, MigrateResult, Save } from './types';

export const SAVE_KEY = 'surfrun.save';
export const BACKUP_V1_KEY = 'surfrun.save.v1';
export const BACKUP_BAD_KEY = 'surfrun.save.bad';
export const SAVE_VERSION = 2;
/** marks a save that has had the move to the Sticks scheme (see normalize) */
export const STICKS_SEEN = 'ctl.sticks';
/** marks a save that has had the move back to the Touch scheme, the surf controls (see normalize) */
export const TOUCH_SEEN = 'ctl.touch';
/** marks a save whose hero has been put back in the character sheet's look once (see normalize) */
export const LOOK_SEEN = 'look.sheet';

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

/** A fresh save. `profile.pid` is empty until `ensureProfile` (names.ts) gives it one. */
export function defaultSave(): Save {
  return clone(defaultsJson) as unknown as Save;
}

export function defaultBest(): LevelBest {
  return { score: 0, dist: 0, done: false, stars: 0, gemMask: 0 };
}

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x);
const num = (x: unknown, d = 0): number => (typeof x === 'number' && Number.isFinite(x) ? x : d);

/** Allowed values of string settings; anything else falls back to the default. */
const ENUMS: Record<string, readonly string[]> = {
  control: ['sticks', 'touch', 'tilt'],
  // 'both' (the old default, before the one-sided power pad) falls back to the default, 'left'
  buttons: ['left', 'right'],
  quality: ['auto', 'high', 'medium', 'low'],
  online: ['off', 'on'],
};

/**
 * Explicit merge: every field of `def` is present in the result with `val`'s
 * value when it has the same type, else the default. Fields of `val` that
 * `def` does not know are kept unchanged (a newer patch may have added them).
 */
function merge(def: unknown, val: unknown, key = ''): unknown {
  if (Array.isArray(def)) return Array.isArray(val) ? clone(val) : clone(def);
  if (isObj(def)) {
    if (!isObj(val)) return clone(def);
    const out: Obj = clone(val);
    for (const k of Object.keys(def)) out[k] = merge(def[k], val[k], k);
    return out;
  }
  if (typeof def === 'number') return num(val, def);
  if (typeof def === 'string' && typeof val === 'string') {
    const allowed = ENUMS[key];
    return allowed && !allowed.includes(val) ? def : val;
  }
  return typeof val === typeof def ? val : def;
}

function numRecord(x: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (isObj(x)) for (const [k, v] of Object.entries(x)) if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
  return out;
}

const strings = (x: unknown): string[] => (Array.isArray(x) ? x.filter((s): s is string => typeof s === 'string') : []);

/** Repairs references after a merge: owned lists contain the defaults, equipped ids are owned. */
function normalize(s: Save): Save {
  const boardIds = new Set(BOARDS.map((b) => b.id));
  s.boards = [...new Set([DEFAULTS.board, ...strings(s.boards).filter((b) => boardIds.has(b))])];
  if (!s.boards.includes(s.board)) s.board = DEFAULTS.board;
  const owned = new Set([DEFAULTS.deck, DEFAULTS.wake, DEFAULTS.shorts, ...strings(s.cosmetics.owned)]);
  s.cosmetics.owned = [...owned];
  if (!owned.has(s.cosmetics.deck) || !s.cosmetics.deck.startsWith('deck.')) s.cosmetics.deck = DEFAULTS.deck;
  if (!owned.has(s.cosmetics.wake) || !s.cosmetics.wake.startsWith('wake.')) s.cosmetics.wake = DEFAULTS.wake;
  if (!owned.has(s.cosmetics.shorts) || !s.cosmetics.shorts.startsWith('shorts.')) s.cosmetics.shorts = DEFAULTS.shorts;
  s.upgrades = numRecord(s.upgrades);
  s.achievements = numRecord(s.achievements);
  s.stats = numRecord(s.stats);
  s.seen = strings(s.seen);
  // counts and money are whole and never below 0 (a damaged save must not owe or pay)
  const whole = (x: number, max = Number.MAX_SAFE_INTEGER): number => Math.min(max, Math.max(0, Math.floor(num(x))));
  s.coins = whole(s.coins); s.gems = whole(s.gems); s.xp = whole(s.xp); s.runs = whole(s.runs);
  s.grab = whole(s.grab, 99);
  s.daily.giftStep = whole(s.daily.giftStep); s.daily.freeRevivesUsed = whole(s.daily.freeRevivesUsed);
  s.daily.challenge.best = whole(s.daily.challenge.best); s.daily.challenge.medal = whole(s.daily.challenge.medal);
  s.month.points = whole(s.month.points); s.month.claimed = whole(s.month.claimed);
  for (const k of Object.keys(s.upgrades)) s.upgrades[k] = whole(s.upgrades[k]!, 99);
  for (const k of Object.keys(s.achievements)) s.achievements[k] = whole(s.achievements[k]!, 3);
  for (const k of Object.keys(s.stats)) s.stats[k] = Math.max(0, s.stats[k]!);
  // sliders: volumes 0..1, touch sensitivity and button size inside what the settings screen offers
  const clamp = (x: number, lo: number, hi: number, d: number): number => (x >= lo && x <= hi ? x : d);
  s.settings.music = clamp(s.settings.music, 0, 1, 0.7);
  s.settings.sfx = clamp(s.settings.sfx, 0, 1, 0.7);
  s.settings.sens = clamp(s.settings.sens, 0.5, 2, 1);
  // the Sticks scheme became the default: a save that was on Touch moves to it once (Tilt stays; Touch can be picked again)
  if (!s.seen.includes(STICKS_SEEN)) {
    if (s.settings.control === 'touch') s.settings.control = 'sticks';
    s.seen.push(STICKS_SEEN);
  }
  // then Touch (steering beside the power pad, the surf controls) became the default again: the owner found that
  // Sticks, taken from the skate game, made it play like a skate game. A save on Sticks moves back once (Tilt
  // stays; Sticks can be picked again in Settings)
  if (!s.seen.includes(TOUCH_SEEN)) {
    if (s.settings.control === 'sticks') s.settings.control = 'touch';
    s.seen.push(TOUCH_SEEN);
  }
  // the owner asked for the hero of the character sheet back (yellow palm deck, orange hibiscus shorts, white
  // wake): an older save wears them again once. Everything bought stays owned and can be worn again in the Shop;
  // the board itself (handling) is not touched
  if (!s.seen.includes(LOOK_SEEN)) {
    s.cosmetics.deck = DEFAULTS.deck; s.cosmetics.wake = DEFAULTS.wake; s.cosmetics.shorts = DEFAULTS.shorts;
    s.seen.push(LOOK_SEEN);
  }
  // the full-steer tilt angle the controls accept (8 to 24 degrees); older saves stored 25
  if (!(s.settings.tiltRange >= 8 && s.settings.tiltRange <= 24)) s.settings.tiltRange = 16;
  // removed with the power pad (crouch is the pad's hold); unknown keys are otherwise kept
  delete (s.settings as unknown as Record<string, unknown>).crouchToggle;
  const best: Record<string, LevelBest> = {};
  for (const [id, b] of Object.entries(isObj(s.best) ? s.best : {})) best[id] = merge(defaultBest(), b) as LevelBest;
  s.best = best;
  s.daily.missions = (Array.isArray(s.daily.missions) ? s.daily.missions : [])
    .filter(isObj)
    .map((m) => merge({ id: '', goal: 1, have: 0, done: false, carried: false }, m) as Save['daily']['missions'][number])
    .filter((m) => m.id !== '');
  if (s.legacy !== undefined) {
    const lb: Record<string, { score: number; dist: number }> = {};
    if (isObj(s.legacy) && isObj(s.legacy.best)) {
      for (const [id, b] of Object.entries(s.legacy.best)) if (isObj(b)) lb[id] = { score: num(b.score), dist: num(b.dist) };
    }
    if (Object.keys(lb).length) s.legacy = { ...s.legacy, best: lb };
    else delete s.legacy;
  }
  return s;
}

/** Version 1 (no `v`): today's `{ coins, xp, best, settings: { volume, sens, unlockAll } }`, maybe with boards. */
function fromV1(o: Obj): Save {
  const s = defaultSave();
  s.coins = Math.max(0, Math.floor(num(o.coins)));
  s.xp = migrateXp(num(o.xp));
  const keep = new Set([...LEVEL_IDS, 'endless']);
  const legacy: Record<string, { score: number; dist: number }> = {};
  if (isObj(o.best)) {
    for (const [id, b] of Object.entries(o.best)) {
      if (!keep.has(id) || !isObj(b)) continue; // `custom` and unknown ids are dropped
      const done = b.done === true;
      s.best[id] = { ...defaultBest(), dist: Math.max(0, num(b.dist)), done, stars: done && id !== 'endless' ? 1 : 0 };
      legacy[id] = { score: Math.max(0, num(b.score)), dist: Math.max(0, num(b.dist)) };
    }
  }
  if (Object.keys(legacy).length) s.legacy = { best: legacy };
  // every kept best is at least one run played: opens Endless and the Daily as for a new player after a run
  s.runs = Object.keys(s.best).length;
  if (isObj(o.settings)) {
    const st = o.settings;
    if (typeof st.volume === 'number') { s.settings.music = st.volume; s.settings.sfx = st.volume; }
    if (typeof st.sens === 'number') s.settings.sens = st.sens;
    if (typeof st.unlockAll === 'boolean') s.settings.unlockAll = st.unlockAll;
  }
  s.boards = strings(o.boards);
  if (typeof o.board === 'string') s.board = o.board;
  return normalize(s);
}

/**
 * Reads the stored text of `surfrun.save` (null when absent). Pure and total.
 * - null or empty: a fresh save.
 * - no `v`: version 1, migrated; backup of the old text under `surfrun.save.v1`.
 * - `v` 2: every missing field defaulted, unknown fields kept.
 * - `v` above 2: a save from a newer build. Defaults are returned with
 *   `ask: 'newer'` and the text as backup under `surfrun.save.bad`; the shell
 *   must not overwrite the stored save unless the player chooses Start fresh.
 * - anything else (not JSON, not an object, a bad `v`): defaults and the text under `surfrun.save.bad`.
 */
export function migrate(raw: string | null): MigrateResult {
  if (raw === null || raw.trim() === '') return { save: defaultSave() };
  let o: unknown;
  try { o = JSON.parse(raw); } catch { o = undefined; }
  const bad: MigrateResult = { save: defaultSave(), backup: { key: BACKUP_BAD_KEY, raw } };
  if (!isObj(o)) return bad;
  if (o.v === undefined || o.v === 1) {
    try { return { save: fromV1(o), backup: { key: BACKUP_V1_KEY, raw } }; } catch { return bad; }
  }
  if (typeof o.v !== 'number' || !Number.isInteger(o.v) || o.v < 1) return bad;
  if (o.v > SAVE_VERSION) return { ...bad, ask: 'newer' };
  try {
    const s = merge(defaultsJson, o) as Save;
    s.v = 2;
    return { save: normalize(s) };
  } catch {
    return bad;
  }
}

/** The text to store under `surfrun.save`. */
export function serialize(save: Save): string {
  return JSON.stringify(save);
}
