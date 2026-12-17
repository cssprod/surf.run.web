import { describe, expect, it } from 'vitest';
import {
  boardKeysForRun, checkGate, cpuEntries, cpuLabel, dailyBoard, entryFromRun, FallbackProvider, levelBoard, LocalProvider,
  parentGate, pickProvider, plausible, RIVALS, rowExpiry, setOnline, SharedProvider, weeklyBoard,
} from '../src/leaderboard';
import { weeklySeed } from '../src/daily';
import { addDays, isoWeek } from '../src/days';
import { ensureProfile, newPid, renewProfile, surfName } from '../src/names';
import { defaultSave } from '../src/save';
import { NullPayments, PAYMENTS } from '../src/payments';
import type { Entry, Row, SharedStore } from '../src/types';
import { MemoryKV, RIVALS_FIXTURE, summary } from './helpers';

const entry = (o: Partial<Entry> = {}): Entry => ({
  pid: 'me', name: 'Sunny Otter 27', score: 5000, dist: 2000, seconds: 60, coins: 100,
  surfboard: 'longboard', kit: [], revived: false, day: '2027-03-01', build: 'test', ...o,
});

/** In-memory SharedStore, best first by dist on daily boards and by score elsewhere. */
class FakeStore implements SharedStore {
  rows = new Map<string, Row>();
  fail = false;
  async get(k: string): Promise<Row | null> { if (this.fail) throw new Error('down'); return this.rows.get(k) ?? null; }
  async put(k: string, r: Row): Promise<void> { if (this.fail) throw new Error('down'); this.rows.set(k, r); }
  async list(prefix: string, limit: number): Promise<Row[]> {
    if (this.fail) throw new Error('down');
    const m = prefix.startsWith('daily:') ? 'dist' : 'score';
    return [...this.rows].filter(([k]) => k.startsWith(prefix)).map(([, r]) => r).sort((a, b) => b[m] - a[m]).slice(0, limit);
  }
  async remove(k: string): Promise<void> { if (this.fail) throw new Error('down'); this.rows.delete(k); }
}

describe('LocalProvider', () => {
  it('ten own best runs per board, merged with CPU rivals, ranks', async () => {
    const kv = new MemoryKV();
    const p = new LocalProvider(kv, RIVALS_FIXTURE);
    const key = levelBoard('sunset-cove');
    expect((await p.submit(key, entry({ score: 7000 }))).rank).toBe(3); // Pearl 9000, Mako 7500 above
    for (let i = 0; i < 12; i++) await p.submit(key, entry({ score: 100 + i }));
    const own = JSON.parse(kv.get('surfrun.board.' + key)!) as Entry[];
    expect(own).toHaveLength(10);
    expect(own[0]!.score).toBe(7000);
    const top = await p.top(key, 4);
    expect(top.map((e) => e.name)).toEqual(['Pearl', 'Mako', 'Sunny Otter 27', 'Coach Kai']);
    expect(top.filter((e) => e.cpu).every((e) => e.pid.startsWith('cpu:'))).toBe(true);
    const near = await p.around(key, 'me', 3);
    expect(near.map((e) => e.score)).toEqual([7500, 7000, 6000]);
  });

  it('CPU rows are real table rows, never adjusted; daily boards use the practice table by weekday and say so', async () => {
    const p = new LocalProvider(new MemoryKV(), RIVALS_FIXTURE);
    const before = cpuEntries(levelBoard('sunset-cove'), RIVALS_FIXTURE).map((e) => e.score);
    await p.submit(levelBoard('sunset-cove'), entry({ score: 8000 }));
    expect(cpuEntries(levelBoard('sunset-cove'), RIVALS_FIXTURE).map((e) => e.score)).toEqual(before);
    const monday = dailyBoard('2027-03-01');
    expect(cpuEntries(monday, RIVALS_FIXTURE).map((e) => e.dist)).toEqual(RIVALS_FIXTURE.practice[0]!.map((r) => r.dist));
    expect(cpuEntries(dailyBoard('2027-03-03'), RIVALS_FIXTURE).map((e) => e.score)).toEqual(RIVALS_FIXTURE.practice[2]!.map((r) => r.score));
    expect(cpuLabel(monday)).toBe('CPU, practice course');
    expect(cpuLabel(levelBoard('sunset-cove'))).toBe('CPU');
    // daily ranks by distance
    await p.submit(monday, entry({ dist: 7000, score: 1 }));
    expect((await p.top(monday, 1))[0]!.dist).toBe(9000);
    expect((await p.top(monday, 2))[1]!.pid).toBe('me');
  });

  it('the shipped table holds the bot runs of tools/rivals.ts (no placeholder; re-run in sim/test/levels.test.ts)', () => {
    expect(RIVALS.placeholder).toBeUndefined();
    expect(cpuEntries('endless').length).toBe(RIVALS.rivals.length);
    expect(cpuEntries(dailyBoard('2027-03-01')).length).toBe(RIVALS.rivals.length);
    expect(cpuEntries('endless').every((e) => e.cpu)).toBe(true);
  });

  it('forget removes every own row on this device', async () => {
    const kv = new MemoryKV();
    kv.set('other', 'x');
    const p = new LocalProvider(kv, RIVALS_FIXTURE);
    await p.submit('endless', entry());
    await p.submit('endless', entry({ pid: 'sibling' }));
    await p.submit(levelBoard('coral-shallows'), entry());
    await p.forget('me');
    expect((await p.top('endless', 10)).filter((e) => !e.cpu).map((e) => e.pid)).toEqual(['sibling']);
    expect(kv.get('surfrun.board.level:coral-shallows')).toBeNull();
    expect(kv.get('other')).toBe('x');
  });
});

describe('SharedProvider', () => {
  const today = '2027-03-01';
  it('one row per player per board, replaced only by a better run, with expiry', async () => {
    const store = new FakeStore();
    const p = new SharedProvider(store, () => today);
    const key = 'endless';
    expect((await p.submit(key, entry({ score: 5000 }))).rank).toBe(1);
    await p.submit(key, entry({ score: 4000 }));
    expect(store.rows.get('endless/me')!.score).toBe(5000);
    await p.submit(key, entry({ score: 6000 }));
    expect(store.rows.get('endless/me')).toMatchObject({ score: 6000, exp: addDays(today, 180) });
    await p.submit(key, entry({ pid: 'b', score: 9000 }));
    expect((await p.top(key, 10)).map((e) => e.pid)).toEqual(['b', 'me']);
    expect((await p.top(key, 10))[0]).not.toHaveProperty('exp');
    expect((await p.around(key, 'me', 1)).map((e) => e.pid)).toEqual(['me']);
  });

  it('retention: daily 7 days, weekly 5 weeks, all time 180; expired rows are dropped', async () => {
    expect(rowExpiry(dailyBoard(today), today)).toBe(addDays(today, 7));
    expect(rowExpiry(weeklyBoard('2027-W09'), today)).toBe(addDays(today, 35));
    expect(rowExpiry(levelBoard('sunset-cove'), today)).toBe(addDays(today, 180));
    const store = new FakeStore();
    let now = today;
    const p = new SharedProvider(store, () => now);
    await p.submit(dailyBoard(today), entry());
    now = addDays(today, 7);
    expect(await p.top(dailyBoard(today), 10)).toHaveLength(1);
    now = addDays(today, 8);
    expect(await p.top(dailyBoard(today), 10)).toHaveLength(0);
    expect(store.rows.size).toBe(0);
  });

  it('rejects impossible, oversize and CPU rows', async () => {
    const p = new SharedProvider(new FakeStore(), () => today);
    expect(plausible(entry())).toBe(true);
    // 1600 points a second: above what the score-ceiling bot makes on any level (about 1190; a flawless run's combo climbs)
    expect(plausible(entry({ score: 2000 + 1000 + 1600 * 60 + 1 }))).toBe(false);
    expect(plausible(entry({ score: 2000 + 1000 + 1200 * 60 }))).toBe(true);
    expect(plausible(entry({ dist: 80 * 60 + 1 }))).toBe(false);
    await expect(p.submit('endless', entry({ score: 999999 }))).rejects.toThrow();
    await expect(p.submit('endless', entry({ name: 'x'.repeat(300) }))).rejects.toThrow();
    await expect(p.submit('endless', entry({ cpu: true }))).rejects.toThrow();
  });

  it('forget (Delete my scores) removes every row of the id', async () => {
    const store = new FakeStore();
    const p = new SharedProvider(store, () => today);
    const keys = [levelBoard('lava-tubes'), 'endless', weeklyBoard(isoWeek(addDays(today, -20))), dailyBoard(addDays(today, -3))];
    for (const k of keys) {
      await p.submit(k, entry({ day: k.startsWith('daily:') ? addDays(today, -3) : today }));
      await p.submit(k, entry({ pid: 'other' }));
    }
    await p.forget('me');
    expect([...store.rows.keys()].filter((k) => k.endsWith('/me'))).toEqual([]);
    expect([...store.rows.keys()].filter((k) => k.endsWith('/other'))).toHaveLength(4);
  });

  it('off by default; on only behind the parent gate and with a store; falls back to local on errors', async () => {
    const local = new LocalProvider(new MemoryKV(), RIVALS_FIXTURE);
    const store = new FakeStore();
    const s = defaultSave();
    expect(s.settings.online).toBe('off');
    expect(pickProvider(s, store, local, () => today)).toBe(local);
    const q = parentGate(42);
    expect(q.a).toBeGreaterThanOrEqual(10);
    expect(setOnline(s, true).ok).toBe(false);
    expect(setOnline(s, true, { q, answer: String(q.a * q.b + 1) }).ok).toBe(false);
    const on = setOnline(s, true, { q, answer: ` ${q.a * q.b} ` });
    expect(on.ok && checkGate(q, String(q.a * q.b))).toBe(true);
    expect(pickProvider(on.save, null, local, () => today)).toBe(local);
    const p = pickProvider(on.save, store, local, () => today);
    expect(p).toBeInstanceOf(FallbackProvider);
    expect(p.id).toBe('shared');
    await p.submit('endless', entry());
    expect(store.rows.size).toBe(1);
    store.fail = true;
    expect((await p.top('endless', 5)).length).toBeGreaterThan(0);
    expect(p.id).toBe('local');
  });
});

describe('entries, board keys and names', () => {
  it('board keys of a run; the weekly board only on this week\'s seed; custom has none', () => {
    const days = { local: '2027-03-01', utc: '2027-03-01' };
    expect(boardKeysForRun(summary(), days)).toEqual(['level:sunset-cove']);
    expect(boardKeysForRun(summary({ mode: 'daily' }), days)).toEqual(['daily:2027-03-01']);
    expect(boardKeysForRun(summary({ mode: 'endless', seed: 5 }), days)).toEqual(['endless']);
    const week = isoWeek('2027-03-01');
    expect(boardKeysForRun(summary({ mode: 'endless', seed: weeklySeed(week) }), days)).toEqual(['endless', `endless:${week}`]);
    expect(boardKeysForRun(summary({ mode: 'custom' }), days)).toEqual([]);
  });

  it('an entry carries board, kit and the revive mark', () => {
    const s = ensureProfile(defaultSave(), 7);
    const e = entryFromRun(s, summary({ score: 1234.7, dist: 999.9, revives: 1 }), { board: 'fish', kit: ['up.magnet'] }, '2027-03-01', 'b1');
    expect(e).toMatchObject({ pid: s.profile.pid, score: 1234, dist: 999, surfboard: 'fish', kit: ['up.magnet'], revived: true });
  });

  it('surf names: adjective + sea animal + two digits, seeded; delete my scores makes a new id', () => {
    expect(surfName(1)).toMatch(/^[A-Z][a-z]+ [A-Z][a-z]+ \d\d$/);
    expect(surfName(1)).toBe(surfName(1));
    expect(newPid(1)).toMatch(/^[0-9a-f]{16}$/);
    const s = ensureProfile(defaultSave(), 1);
    expect(ensureProfile(s, 2)).toBe(s);
    expect(renewProfile(s, 2).profile.pid).not.toBe(s.profile.pid);
  });
});

describe('payments', () => {
  it('ships NullPayments: unavailable, no products, every purchase refused', async () => {
    expect(PAYMENTS).toBeInstanceOf(NullPayments);
    expect(PAYMENTS.available()).toBe(false);
    expect(PAYMENTS.products()).toEqual([]);
    expect(await PAYMENTS.purchase('anything')).toEqual({ ok: false, reason: 'unavailable' });
  });
});
