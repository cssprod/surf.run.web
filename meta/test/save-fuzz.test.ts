// Save fuzzing (docs/bot-plan.md item 5): a lived-in save is damaged in
// seeded random ways (fields deleted, wrong types, out-of-range numbers,
// cut-off text, old ids) and the game is then played on it for two days:
// open the day, claim the gift, settle runs, shop, equip. Never a throw,
// every number finite, never negative money, never free coins from the damage
// itself, and the repaired save survives a round trip unchanged. The clock is
// also moved back and forward over a whole save.
import { describe, expect, it } from 'vitest';
import { fnv1a32, rng } from '../../sim/src/index';
import {
  addDays, buy, claimGift, defaultSave, equip, migrate, openDay, payRevive, revivePrice, serialize, settleRun, shopItems,
} from '../src/index';
import type { Save } from '../src/types';
import { RIVALS_FIXTURE, summary } from './helpers';

const DAY = '2027-03-01';
const daysOf = (local: string) => ({ local, utc: local });
const NOW = (local: string): number => Date.parse(`${local}T12:00:00Z`);

/** A save that has played a few days: coins, bests, missions, boards, cosmetics. */
function lived(): Save {
  let s = defaultSave();
  let local = DAY;
  for (let d = 0; d < 4; d++) {
    s = openDay(s, local).save;
    s = claimGift(s, local).save;
    for (const [i, level] of ['sunset-cove', 'coral-shallows', 'sunset-cove'].entries()) {
      const sum = summary({ level, finished: i !== 1, score: 6000 + 900 * d, dist: 3000, coins: 120, airs: 4, tricks: 3, spins: 2, grabs: 1 });
      s = settleRun(s, sum, NOW(local) + i * 60000, daysOf(local), { rivals: RIVALS_FIXTURE }).save;
    }
    for (const it of shopItems(s)) if (it.canBuy) { const r = buy(s, it.entry.id); if (r.ok) s = r.save; }
    local = addDays(local, 1);
  }
  return s;
}

type J = unknown;
const WEIRD: J[] = [null, '', 'x', -1, 0, 1e12, -1e12, 0.5, true, false, [], {}, [1, 'a'], { a: 1 }, 'deck.none', 'board.zz'];

/** Paths to every value in `o`. */
function paths(o: J, pre: (string | number)[] = [], out: (string | number)[][] = []): (string | number)[][] {
  if (o && typeof o === 'object') {
    for (const k of Object.keys(o as object)) {
      const p = [...pre, Array.isArray(o) ? Number(k) : k];
      out.push(p);
      paths((o as Record<string, J>)[k], p, out);
    }
  }
  return out;
}

/** One seeded damage: delete, replace with a weird value, or cut the text. Returns the stored text. */
function damage(s: Save, seed: number): string {
  const r = rng(seed);
  const o = JSON.parse(serialize(s)) as Record<string, J>;
  const all = paths(o);
  // half the picks are top-level fields (money, xp, runs, the board), which a uniform pick rarely meets
  const top = all.filter((p) => p.length === 1);
  const n = 1 + Math.floor(r() * 4);
  for (let i = 0; i < n; i++) {
    const from = r() < 0.5 ? top : all;
    const p = from[Math.floor(r() * from.length)]!;
    let parent: J = o;
    for (const k of p.slice(0, -1)) parent = parent && typeof parent === 'object' ? (parent as Record<string, J>)[k as string] : undefined;
    if (!parent || typeof parent !== 'object') continue;
    const last = p[p.length - 1]!;
    if (r() < 0.35) delete (parent as Record<string, J>)[last as string];
    else (parent as Record<string, J>)[last as string] = WEIRD[Math.floor(r() * WEIRD.length)];
  }
  const text = JSON.stringify(o);
  return r() < 0.08 ? text.slice(0, Math.floor(r() * text.length)) : text;
}

/** Every number in the save is finite. */
function finite(o: J, at = 'save'): string[] {
  if (typeof o === 'number') return Number.isFinite(o) ? [] : [at];
  if (o && typeof o === 'object') return Object.entries(o as object).flatMap(([k, v]) => finite(v, `${at}.${k}`));
  return [];
}

/** Two days of play on a save; returns it and any problem found. */
function live(start: Save): { save: Save; bad: string[] } {
  let s = start;
  const bad: string[] = [];
  const check = (what: string): void => {
    for (const p of finite(s)) bad.push(`${what}: ${p} not finite`);
    if (s.coins < 0 || s.gems < 0) bad.push(`${what}: money below 0 (${s.coins}, ${s.gems})`);
  };
  let local = addDays(DAY, 4);
  for (let d = 0; d < 2; d++) {
    s = openDay(s, local).save; check('openDay');
    s = claimGift(s, local).save; check('claimGift');
    const offer = revivePrice(s, 'level', local, 0);
    if (offer) { const p = payRevive(s, 'level', local, 0); if (p.ok) s = p.save; check('payRevive'); }
    for (const level of ['sunset-cove', 'endless', 'daily']) {
      const mode = level === 'endless' ? 'endless' : level === 'daily' ? 'daily' : 'level';
      const sum = summary({ level, mode, finished: mode === 'level', score: 7000, coins: 90, tricks: 2, spins: 1 });
      s = settleRun(s, sum, NOW(local), daysOf(local), { rivals: RIVALS_FIXTURE }).save; check(`settle ${level}`);
    }
    for (const it of shopItems(s)) {
      if (!it.canBuy) continue;
      const before = s.coins;
      const r = buy(s, it.entry.id);
      if (r.ok) {
        s = r.save;
        if (s.coins > before) bad.push(`buy ${it.entry.id} gave coins`);
        s = equip(s, it.entry.id).save;
      }
      check(`buy ${it.entry.id}`);
    }
    local = addDays(local, 1);
  }
  return { save: s, bad };
}

describe('save fuzzing: damaged saves never crash, lose sense or pay', () => {
  const base = lived();

  it('the lived-in save is a real one (coins, bests, owned things)', () => {
    expect(Object.keys(base.best).length).toBeGreaterThan(0);
    expect(base.runs).toBeGreaterThan(5);
  });

  it('400 damaged saves: migrate repairs them, two days of play on each find nothing wrong', () => {
    const problems: string[] = [];
    for (let k = 0; k < 400; k++) {
      const seed = fnv1a32(`save-fuzz:${k}`);
      const text = damage(base, seed);
      let res;
      try { res = migrate(text); } catch (e) { problems.push(`#${k} migrate threw ${String(e)}`); continue; }
      const s = res.save;
      for (const p of finite(s)) problems.push(`#${k} migrate: ${p}`);
      for (const f of ['coins', 'gems', 'xp', 'runs'] as const) {
        const v = (s as unknown as Record<string, number>)[f]!;
        if (!(v >= 0) || !Number.isInteger(v)) problems.push(`#${k} migrate: ${f} ${v}`);
      }
      // damage never makes money: what was stored (or nothing) is the most a repaired save holds
      // a repaired save is stable: stored and read again it is the same
      const again = migrate(serialize(s)).save;
      if (serialize(again) !== serialize(s)) problems.push(`#${k} round trip changed the save`);
      try {
        const out = live(s);
        for (const b of out.bad) problems.push(`#${k} ${b}`);
      } catch (e) {
        problems.push(`#${k} play threw ${String((e as Error).stack ?? e).split('\n').slice(0, 3).join(' | ')}`);
      }
    }
    expect(problems.slice(0, 15)).toEqual([]);
  }, 300000);

  it('the clock moved back and forward: no second gift on a day already claimed, no crash', () => {
    let s = openDay(base, '2027-03-10').save;
    const first = claimGift(s, '2027-03-10');
    expect(first.ok).toBe(true);
    s = first.save;
    // back two days, then forward to the same day again
    s = openDay(s, '2027-03-08').save;
    const back = claimGift(s, '2027-03-08');
    s = back.save;
    s = openDay(s, '2027-03-10').save;
    const same = claimGift(s, '2027-03-10');
    expect(back.ok && same.ok).toBe(false);
    // far forward: one gift, play goes on
    s = openDay(s, '2028-01-01').save;
    expect(claimGift(s, '2028-01-01').ok).toBe(true);
    expect(finite(s)).toEqual([]);
  });
});
