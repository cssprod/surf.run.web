// CrazyGames adapter (HTML5 SDK v3, https://docs.crazygames.com/). The SDK script
// is loaded only on this platform. Until it is ready, calls are remembered: the
// loading state and whether gameplay is on are replayed once it starts, so the
// portal sees the same start and stop pairs the game made.
import { PAYMENTS } from '@meta/payments';
import type { Platform } from './types';

export const CRAZYGAMES_SDK_URL = 'https://sdk.crazygames.com/crazygames-sdk-v3.js';
/** give up on the SDK after this long; the game runs on without it */
export const SDK_TIMEOUT_MS = 6000;

/** The part of the CrazyGames SDK v3 the adapter uses. */
export interface CrazySDK {
  init(): Promise<void>;
  environment: 'local' | 'crazygames' | 'disabled';
  game: {
    loadingStart(): void; loadingStop(): void;
    gameplayStart(): void; gameplayStop(): void;
    happytime(): void;
  };
  ad: {
    requestAd(type: 'midgame' | 'rewarded', cb: { adStarted?(): void; adFinished?(): void; adError?(e: unknown): void }): void;
  };
}

/** How the adapter reaches the SDK: the real one loads the script; tests pass a fake. */
export type SdkLoader = () => Promise<CrazySDK | null>;

export const loadCrazySdk: SdkLoader = () => new Promise((resolve) => {
  const w = window as unknown as { CrazyGames?: { SDK?: CrazySDK } };
  if (w.CrazyGames?.SDK) { resolve(w.CrazyGames.SDK); return; }
  const s = document.createElement('script');
  const timer = window.setTimeout(() => resolve(null), SDK_TIMEOUT_MS);
  s.src = CRAZYGAMES_SDK_URL;
  s.async = true;
  s.onload = () => { clearTimeout(timer); resolve(w.CrazyGames?.SDK ?? null); };
  s.onerror = () => { clearTimeout(timer); resolve(null); };
  document.head.appendChild(s);
});

export function crazyGamesPlatform(load: SdkLoader = loadCrazySdk): Platform {
  let sdk: CrazySDK | null = null;
  let loadingDone = false, playing = false;
  /** mid-ad: gameplay events wait until the ad is over */
  let inAd = false;
  const game = (): CrazySDK['game'] | null => (sdk && sdk.environment !== 'disabled' ? sdk.game : null);
  return {
    id: 'crazygames',
    async init() {
      try {
        const s = await load();
        if (!s) return;
        await s.init();
        sdk = s;
      } catch { sdk = null; return; }
      const g = game();
      if (!g) return;
      // replay what happened before the SDK was ready
      if (!loadingDone) g.loadingStart();
      else if (playing) g.gameplayStart();
    },
    loadingProgress() {},
    loadingDone() {
      if (loadingDone) return;
      loadingDone = true;
      game()?.loadingStop();
    },
    gameplayStart() { playing = true; if (!inAd) game()?.gameplayStart(); },
    gameplayStop() { playing = false; if (!inAd) game()?.gameplayStop(); },
    happyMoment() { game()?.happytime(); },
    rewarded() {
      const s = sdk;
      if (!s || s.environment === 'disabled') return Promise.resolve(false);
      return new Promise((resolve) => {
        let started = false;
        const end = (ok: boolean): void => {
          inAd = false;
          resolve(ok);
        };
        try {
          s.ad.requestAd('rewarded', {
            adStarted: () => { started = true; inAd = true; },
            adFinished: () => end(started),
            adError: () => end(false),
          });
        } catch { end(false); }
      });
    },
    interstitialAllowed: () => false,
    analytics() {},
    reportError() {},
    payments: () => PAYMENTS,
  };
}
