import { describe, expect, it } from 'vitest';
import { memoryKV } from '../src/app/store';
import { createPortalKeyValueStore, type PortalDataStore } from '../src/platform/storage';

function fakeData(seed: Record<string, string> = {}) {
  const values = new Map(Object.entries(seed));
  const data: PortalDataStore = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => { values.set(key, value); },
    removeItem: (key) => { values.delete(key); },
  };
  return { data, values };
}

describe('CrazyGames progress storage bridge', () => {
  it('keeps local progress when no portal data module is available', () => {
    const local = memoryKV({ 'surfrun.save': 'local-save' });
    const store = createPortalKeyValueStore(local);
    expect(store.get('surfrun.save')).toBe('local-save');
  });

  it('migrates existing local keys without overwriting cloud progress', () => {
    const local = memoryKV({ 'surfrun.save': 'local-save', 'surfrun.replay': 'replay' });
    const cloud = fakeData({ 'surfrun.save': 'cloud-save' });
    const store = createPortalKeyValueStore(local, cloud.data);
    expect(store.get('surfrun.save')).toBe('cloud-save');
    expect(store.get('surfrun.replay')).toBe('replay');
    expect(cloud.values.get('surfrun.replay')).toBe('replay');
  });

  it('mirrors writes locally and to the portal, and removes from both', () => {
    const local = memoryKV();
    const cloud = fakeData();
    const store = createPortalKeyValueStore(local, cloud.data);
    store.set('surfrun.save', 'new-save');
    expect(local.get('surfrun.save')).toBe('new-save');
    expect(cloud.values.get('surfrun.save')).toBe('new-save');
    store.remove('surfrun.save');
    expect(local.get('surfrun.save')).toBeNull();
    expect(cloud.values.has('surfrun.save')).toBe(false);
  });

  it('falls back to local storage if the portal data module throws', () => {
    const local = memoryKV({ 'surfrun.save': 'safe-save' });
    const broken: PortalDataStore = {
      getItem: () => { throw new Error('dataModuleDisabled'); },
      setItem: () => { throw new Error('dataModuleDisabled'); },
      removeItem: () => { throw new Error('dataModuleDisabled'); },
    };
    const store = createPortalKeyValueStore(local, broken);
    expect(store.get('surfrun.save')).toBe('safe-save');
    store.set('surfrun.save', 'updated');
    expect(local.get('surfrun.save')).toBe('updated');
  });
});

it('keeps telemetry, local ranks and unrelated keys off the portal', () => {
  const local = memoryKV({ 'surfrun.events': 'private', unrelated: 'local' });
  const cloud = fakeData();
  const kv = createPortalKeyValueStore(local, cloud.data);
  kv.set('surfrun.board.level', 'scores');
  expect(kv.get('unrelated')).toBe('local');
  expect(cloud.values.size).toBe(0);
});
