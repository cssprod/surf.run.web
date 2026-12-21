// The shell's save store, with an in-memory KeyValueStore.
import { describe, expect, it, vi } from 'vitest';
import { BACKUP_BAD_KEY, BACKUP_V1_KEY, SAVE_KEY, defaultSave, serialize } from '@meta/index';
import { Store, localKV, memoryKV } from '../src/app/store';

const seed = (): number => 1234;
const V1 = JSON.stringify({ coins: 120, xp: 900, best: { 'sunset-cove': { score: 800, dist: 600, done: true } }, settings: { volume: 0.4, sens: 1.3, unlockAll: false } });

describe('Store', () => {
  it('a fresh device gets a fresh save with a profile, written at once', () => {
    const kv = memoryKV();
    const st = new Store(kv, seed);
    expect(st.save.v).toBe(2);
    expect(st.save.profile.pid).not.toBe('');
    expect(JSON.parse(kv.get(SAVE_KEY)!).v).toBe(2);
  });

  it('an old-format save migrates; the old text is backed up first', () => {
    const kv = memoryKV({ [SAVE_KEY]: V1 });
    const st = new Store(kv, seed);
    expect(kv.get(BACKUP_V1_KEY)).toBe(V1);
    const saved = JSON.parse(kv.get(SAVE_KEY)!);
    expect(saved.v).toBe(2);
    expect(saved.coins).toBe(120);
    expect(saved.settings.sens).toBe(1.3);
    expect(saved.best['sunset-cove'].done).toBe(true);
    expect(st.save.legacy?.best['sunset-cove']?.score).toBe(800);
    kv.set(BACKUP_V1_KEY, 'kept');
    new Store(kv, seed);
    expect(kv.get(BACKUP_V1_KEY)).toBe('kept');
  });

  it('a save from a newer build is never overwritten unless the player starts fresh', () => {
    const newer = JSON.stringify({ ...defaultSave(), v: 3, coins: 999 });
    const kv = memoryKV({ [SAVE_KEY]: newer });
    const st = new Store(kv, seed);
    expect(st.newer).toBe(true);
    expect(kv.get(BACKUP_BAD_KEY)).toBe(newer);
    st.set({ ...st.save, coins: 5 });
    expect(kv.get(SAVE_KEY)).toBe(newer);
    st.startFresh();
    expect(st.newer).toBe(false);
    expect(JSON.parse(kv.get(SAVE_KEY)!).v).toBe(2);
  });

  it('corrupt text is backed up and replaced by defaults', () => {
    const kv = memoryKV({ [SAVE_KEY]: '{not json' });
    const st = new Store(kv, seed);
    expect(kv.get(BACKUP_BAD_KEY)).toBe('{not json');
    expect(st.save.coins).toBe(0);
    expect(st.newer).toBe(false);
  });

  it('writes with serialize', () => {
    const kv = memoryKV();
    const st = new Store(kv, seed);
    st.set({ ...st.save, coins: 42 });
    expect(kv.get(SAVE_KEY)).toBe(serialize(st.save));
  });

  it('switches to memory after a quota error and preserves data that was already stored', () => {
    const values = new Map<string, string>([[SAVE_KEY, V1], ['surfrun.replay', '{"score":12}']]);
    const storage = {
      get length() { return values.size; },
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (_key: string, _value: string) => { throw new Error('quota exceeded'); },
      removeItem: (key: string) => { values.delete(key); },
      key: (index: number) => [...values.keys()][index] ?? null,
    };
    vi.stubGlobal('localStorage', storage);
    try {
      const kv = localKV();
      expect(kv.get('surfrun.replay')).toBe('{"score":12}');
      kv.set(SAVE_KEY, 'updated');
      expect(kv.get(SAVE_KEY)).toBe('updated');
      expect(kv.keys()).toContain('surfrun.replay');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
