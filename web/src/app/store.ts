// The save: loaded through the meta-game's pure `migrate`, written with
// `serialize` (docs/economy.md section 11). Storage sits behind the
// KeyValueStore interface so this file is tested with a Map (web/test/store.test.ts).
// A save from a newer build is never overwritten unless the player chooses
// Start fresh; until then the game plays without saving.
import {
  LocalProvider, SAVE_KEY, ensureProfile, migrate, serialize,
  type KeyValueStore, type Save,
} from '@meta/index';

/** localStorage as a KeyValueStore; memory fallback also preserves readable data when writes fail. */
export function localKV(): KeyValueStore {
  const mem = new Map<string, string>();
  let ls: Storage | null = null;
  let storageFailed = false;
  try {
    ls = typeof localStorage !== 'undefined' ? localStorage : null;
    ls?.getItem('surfrun.probe');
  } catch { ls = null; storageFailed = true; }

  // Snapshot readable keys before switching: a quota error must not hide the
  // player's existing save and replay data from the in-memory fallback.
  const useMemory = (): void => {
    if (storageFailed) return;
    storageFailed = true;
    if (!ls) return;
    try {
      for (let i = 0; i < ls.length; i++) {
        const key = ls.key(i);
        if (key === null) continue;
        const value = ls.getItem(key);
        if (value !== null) mem.set(key, value);
      }
    } catch { /* storage is no longer readable; retain what was already copied */ }
  };

  return {
    get: (k) => {
      if (!storageFailed && ls) {
        try { return ls.getItem(k); }
        catch { useMemory(); }
      }
      return mem.get(k) ?? null;
    },
    set: (k, v) => {
      if (!storageFailed && ls) {
        try { ls.setItem(k, v); return; }
        catch { useMemory(); }
      }
      mem.set(k, v);
    },
    remove: (k) => {
      if (!storageFailed && ls) {
        try { ls.removeItem(k); }
        catch { useMemory(); }
      }
      mem.delete(k);
    },
    keys: () => {
      if (!storageFailed && ls) {
        try {
          const out: string[] = [];
          for (let i = 0; i < ls.length; i++) {
            const key = ls.key(i);
            if (key !== null) out.push(key);
          }
          return out;
        } catch { useMemory(); }
      }
      return [...mem.keys()];
    },
  };
}

/** In-memory KeyValueStore (tests). */
export function memoryKV(init: Record<string, string> = {}): KeyValueStore & { data: Map<string, string> } {
  const data = new Map(Object.entries(init));
  return {
    data,
    get: (k) => data.get(k) ?? null,
    set: (k, v) => { data.set(k, v); },
    remove: (k) => { data.delete(k); },
    keys: () => [...data.keys()],
  };
}

export class Store {
  save: Save;
  /** the stored save is from a newer build: nothing is written until startFresh() */
  newer: boolean;
  readonly board: LocalProvider;
  /** called after every write (the home screen's counters) */
  onChange: (s: Save) => void = () => {};

  constructor(readonly kv: KeyValueStore, seed: () => number) {
    const r = migrate(kv.get(SAVE_KEY));
    // the backup first, so an old or broken save is never lost
    if (r.backup) kv.set(r.backup.key, r.backup.raw);
    this.newer = r.ask === 'newer';
    this.save = ensureProfile(r.save, seed());
    this.board = new LocalProvider(kv);
    if (!this.newer) this.persist();
  }

  /** Replace the save and write it. */
  set(next: Save): void {
    this.save = next;
    this.persist();
  }

  persist(): void {
    if (!this.newer) this.kv.set(SAVE_KEY, serialize(this.save));
    this.onChange(this.save);
  }

  /** The player chose Start fresh over a newer save (its text is already backed up). */
  startFresh(): void {
    this.newer = false;
    this.set(this.save);
  }

  /** Small extra keys the shell keeps beside the save (last replay, custom level). */
  getJSON<T>(key: string, fallback: T): T {
    try {
      const raw = this.kv.get(key);
      return raw ? (JSON.parse(raw) as T) : fallback;
    } catch { return fallback; }
  }
  setJSON(key: string, value: unknown): void {
    try { this.kv.set(key, JSON.stringify(value)); } catch { /* full or refused */ }
  }
}
