import { afterEach, expect, it, vi } from 'vitest';
import { memoryKV } from '../src/app/store';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetModules();
});

async function setup(init: () => Promise<void>) {
  const game = { gameplayStart: vi.fn(), gameplayStop: vi.fn() };
  vi.stubGlobal('window', { CrazyGames: { SDK: { init, game } } });
  const portal = await import('../src/platform/crazygames');
  return { game, portal };
}

it('boots locally on timeout and ignores a late provider', async () => {
  vi.useFakeTimers();
  let resolve!: () => void;
  const { game, portal } = await setup(() => new Promise<void>(r => { resolve = r; }));
  const boot = portal.initPortal();
  await vi.advanceTimersByTimeAsync(1800);
  await boot;
  resolve();
  await Promise.resolve();
  portal.portalGameplayStart();
  expect(game.gameplayStart).not.toHaveBeenCalled();
});

it('sends one lifecycle signal per transition and tolerates disabled data', async () => {
  const { game, portal } = await setup(async () => {});
  Object.defineProperty(window.CrazyGames!.SDK!, 'data', { get() { throw Error('disabled'); } });
  await portal.initPortal();
  const local = memoryKV();
  expect(portal.portalKeyValueStore(local)).toBe(local);
  portal.portalGameplayStart();
  portal.portalGameplayStart();
  portal.portalGameplayStop();
  portal.portalGameplayStop();
  expect(game.gameplayStart).toHaveBeenCalledTimes(1);
  expect(game.gameplayStop).toHaveBeenCalledTimes(1);
});
