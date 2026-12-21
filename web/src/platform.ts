type AdCallbacks = {
  adStarted: () => void;
  adFinished: () => void;
  adError: (error?: unknown) => void;
};

interface CrazySdk {
  init: () => Promise<void>;
  game: {
    gameplayStart: () => void;
    gameplayStop: () => void;
    loadingStop: () => void;
    settings?: { muteAudio?: boolean };
    addSettingsChangeListener: (listener: (settings: { muteAudio?: boolean }) => void) => void;
  };
  ad: {
    requestAd: (type: 'rewarded' | 'midgame', callbacks: AdCallbacks) => void;
  };
}

declare global {
  interface Window {
    CrazyGames?: { SDK?: CrazySdk };
  }
}

let sdk: CrazySdk | null = null;
let ready = false;
let muted = false;

export async function initPlatform(onMute: (mute: boolean) => void): Promise<void> {
  try {
    const candidate = window.CrazyGames?.SDK;
    if (!candidate) return;
    await candidate.init();
    sdk = candidate;
    ready = true;
    const listener = (settings: { muteAudio?: boolean }): void => {
      muted = settings.muteAudio === true;
      onMute(muted);
    };
    candidate.game.addSettingsChangeListener(listener);
    listener({ muteAudio: candidate.game.settings?.muteAudio });
  } catch {
    // The same build must remain playable outside CrazyGames and when the SDK
    // is unavailable. Portal services are simply disabled in that environment.
    sdk = null;
    ready = false;
  }
}

export function platformReady(): boolean {
  // CrazyGames disables ads during Basic Launch. Keep rewarded UI hidden until
  // the game is approved for Full Launch and this build flag is enabled.
  return ready && import.meta.env.VITE_CRAZYGAMES_ADS === 'true';
}

export function platformMuted(): boolean {
  return muted;
}

export function gameplayStart(): void {
  try { sdk?.game.gameplayStart(); } catch { /* portal callback is non-critical */ }
}

export function gameplayStop(): void {
  try { sdk?.game.gameplayStop(); } catch { /* portal callback is non-critical */ }
}

export function loadingStop(): void {
  try { sdk?.game.loadingStop(); } catch { /* portal callback is non-critical */ }
}

/** Returns false when no live portal ad service is available. */
export function requestMidgameAd(callbacks: AdCallbacks): boolean {
  if (!ready || !sdk) return false;
  try {
    sdk.ad.requestAd('midgame', callbacks);
    return true;
  } catch {
    return false;
  }
}

export function requestRewardedAd(callbacks: AdCallbacks): boolean {
  if (!ready || !sdk) return false;
  try {
    sdk.ad.requestAd('rewarded', callbacks);
    return true;
  } catch {
    return false;
  }
}
