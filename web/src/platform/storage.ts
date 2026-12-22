// CrazyGames Data module bridge. Its API mirrors localStorage, but it is
// available only after SDK initialization. Keep a local mirror as a recovery
// copy and continue offline if the module is disabled or unavailable.
import type { KeyValueStore } from '@meta/index';

export type PortalDataStore = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
};

export function createPortalKeyValueStore(
  local: KeyValueStore,
  data?: PortalDataStore,
): KeyValueStore {
  if (!data) return local;
  let active = true;
  // Never upload unrelated origin data, local telemetry or development overrides.
  const progress = (key: string) => key === 'surfrun.save' || key === 'surfrun.replay';
  const known = new Set<string>(local.keys().filter(progress));

  // Migrate existing browser saves once, without overwriting cloud progress.
  try {
    for (const key of known) {
      if (data.getItem(key) === null) {
        const value = local.get(key);
        if (value !== null) data.setItem(key, value);
      }
    }
  } catch {
    active = false;
  }

  return {
    get(key) {
      if (active && progress(key)) {
        try {
          const value = data.getItem(key);
          if (value !== null) { known.add(key); return value; }
        } catch { active = false; }
      }
      return local.get(key);
    },
    set(key, value) {
      known.add(key);
      // Always mirror locally first so a portal quota/availability error never
      // destroys the most recent progress on this device.
      local.set(key, value);
      if (active && progress(key)) {
        try { data.setItem(key, value); }
        catch { active = false; }
      }
    },
    remove(key) {
      known.delete(key);
      local.remove(key);
      if (active && progress(key)) {
        try { data.removeItem(key); }
        catch { active = false; }
      }
    },
    keys: () => [...new Set([...local.keys(), ...known])],
  };
}
