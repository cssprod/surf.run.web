// Optional CrazyGames HTML5 SDK boundary. The browser build remains fully
// playable when the SDK is absent (local preview, GitHub Pages, offline).
import type { KeyValueStore } from '@meta/index';
import { createPortalKeyValueStore } from './storage';

type PortalDataStore = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
};

type CrazyGamesSdk = {
  init(): Promise<void>;
  game: { gameplayStart(): void; gameplayStop(): void };
  data?: PortalDataStore;
};

declare global {
  interface Window {
    CrazyGames?: { SDK?: CrazyGamesSdk };
  }
}

let ready = false;
let active = false;
let initTask: Promise<void> | null = null;

function sdk(): CrazyGamesSdk | undefined {
  return typeof window !== 'undefined' ? window.CrazyGames?.SDK : undefined;
}

/** Initialize the optional portal SDK; a missing or blocked SDK never blocks boot. */
export function initPortal(): Promise<void> {
  if (initTask) return initTask;
  initTask = (async () => {
    let api = sdk();
    if (!api && typeof document !== 'undefined') {
      const script = document.querySelector<HTMLScriptElement>('script[data-crazygames-sdk]');
      if (script) {
        await new Promise<void>((resolve) => {
          let settled = false;
          const done = (): void => {
            if (settled) return;
            settled = true;
            resolve();
          };
          script.addEventListener('load', done, { once: true });
          script.addEventListener('error', done, { once: true });
          window.setTimeout(done, 1800);
        });
        api = sdk();
      }
    }
    if (!api) return;
    try {
      // A stalled SDK must not keep the player on the loading screen.
      // Do not switch save providers if it resolves late.
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const started = await Promise.race([
          api.init().then(() => true),
          new Promise<boolean>(resolve => { timer = setTimeout(() => resolve(false), 1800); }),
        ]);
        if (!started) return;
      } finally { clearTimeout(timer); }
      ready = true;
      if (active) api.game.gameplayStart();
    } catch {
      ready = false;
    }
  })();
  return initTask;
}

/** Prefer CrazyGames Data for cross-device progress; mirror every write locally. */
export function portalKeyValueStore(local: KeyValueStore): KeyValueStore {
  if (!ready) return local;
  try { return createPortalKeyValueStore(local, sdk()?.data); }
  catch { return local; }
}

/** Tell the portal that a playable run is active. */
export function portalGameplayStart(): void {
  if (active) return;
  active = true;
  if (!ready) return;
  try { sdk()?.game.gameplayStart(); } catch { /* optional SDK */ }
}

/** Tell the portal that the player has paused or left active gameplay. */
export function portalGameplayStop(): void {
  if (!active) return;
  active = false;
  if (!ready) return;
  try { sdk()?.game.gameplayStop(); } catch { /* optional SDK */ }
}
