// Optional CrazyGames HTML5 SDK boundary. The browser build remains fully
// playable when the SDK is absent (local preview, GitHub Pages, offline).
// Platform calls are intentionally isolated here so the simulation stays
// portal-agnostic and testable.
type CrazyGamesSdk = {
  init(): Promise<void>;
  game: {
    gameplayStart(): void;
    gameplayStop(): void;
  };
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
      await api.init();
      ready = true;
      if (active) api.game.gameplayStart();
    } catch {
      ready = false;
    }
  })();
  return initTask;
}

/** Tell the portal that a playable run is active. Repeated calls are harmless. */
export function portalGameplayStart(): void {
  active = true;
  if (!ready) return;
  try { sdk()?.game.gameplayStart(); } catch { /* platform SDK is optional */ }
}

/** Tell the portal that the player has paused or left active gameplay. */
export function portalGameplayStop(): void {
  active = false;
  if (!ready) return;
  try { sdk()?.game.gameplayStop(); } catch { /* platform SDK is optional */ }
}
