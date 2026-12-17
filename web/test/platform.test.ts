// The platform adapter (web/src/platform/): picking the platform, gameplay start
// and stop kept in pairs, the CrazyGames adapter against a fake SDK, and error
// reports (scrubbed, rate-limited).
import { describe, expect, it } from 'vitest';
import { Lifecycle, makePlatform, pickPlatformId } from '../src/platform/index';
import { crazyGamesPlatform, type CrazySDK } from '../src/platform/crazygames';
import { nonePlatform } from '../src/platform/none';
import { ERROR_LIMITS, ErrorReporter, deviceClass, scrub } from '../src/platform/errors';
import type { ErrorReport, Platform } from '../src/platform/types';

/** a platform that writes down the lifecycle calls */
function recorder(): Platform & { calls: string[] } {
  const calls: string[] = [];
  return { ...nonePlatform(), calls, gameplayStart: () => calls.push('start'), gameplayStop: () => calls.push('stop') };
}

function fakeSdk(env: CrazySDK['environment'] = 'crazygames'): CrazySDK & { calls: string[]; ad: CrazySDK['ad'] & { next: 'finish' | 'error' | 'skip' } } {
  const calls: string[] = [];
  const sdk = {
    calls,
    environment: env,
    init: () => { calls.push('init'); return Promise.resolve(); },
    game: {
      loadingStart: () => calls.push('loadingStart'), loadingStop: () => calls.push('loadingStop'),
      gameplayStart: () => calls.push('gameplayStart'), gameplayStop: () => calls.push('gameplayStop'),
      happytime: () => calls.push('happytime'),
    },
    ad: {
      next: 'finish' as 'finish' | 'error' | 'skip',
      requestAd(type: string, cb: { adStarted?(): void; adFinished?(): void; adError?(e: unknown): void }) {
        calls.push(`ad:${type}`);
        if (sdk.ad.next === 'error') { cb.adError?.('no fill'); return; }
        cb.adStarted?.();
        // gameplay events during the ad are held back
        if (sdk.ad.next === 'skip') cb.adError?.('closed'); else cb.adFinished?.();
      },
    },
  };
  return sdk;
}

describe('platform pick', () => {
  it('the URL wins, then the build flag, then the portal host, else none', () => {
    expect(pickPlatformId('https://example.com/?platform=crazygames')).toBe('crazygames');
    expect(pickPlatformId('https://example.com/', 'crazygames')).toBe('crazygames');
    expect(pickPlatformId('https://games.crazygames.com/en_US/surf-run/index.html')).toBe('crazygames');
    expect(pickPlatformId('https://www.crazygames.co.uk/game/surf-run')).toBe('crazygames');
    expect(pickPlatformId('https://notcrazygames.com/')).toBe('none');
    expect(pickPlatformId('https://example.com/?platform=bogus')).toBe('none');
    expect(pickPlatformId('')).toBe('none');
  });
  it('Poki and the site run as none until their adapters land', () => {
    expect(makePlatform('poki').id).toBe('none');
    expect(makePlatform('crazygames').id).toBe('crazygames');
  });
});

describe('Lifecycle: gameplay start and stop always alternate', () => {
  it('a whole session of phases, asked every frame, gives strict pairs', () => {
    const p = recorder();
    const life = new Lifecycle(p);
    // menu, run, pause, run, wipeout sheet, retry run, results, menu; each phase held for several frames
    const phases = ['menu', 'run', 'pause', 'run', 'wiped', 'run', 'over', 'menu'];
    for (const ph of phases) for (let f = 0; f < 5; f++) life.setPlaying(ph === 'run');
    expect(p.calls).toEqual(['start', 'stop', 'start', 'stop', 'start', 'stop']);
  });
  it('a hidden tab stops play even mid-run', () => {
    const p = recorder();
    const life = new Lifecycle(p);
    life.setPlaying(true);
    life.setPlaying(false); // document.hidden
    life.setPlaying(true);
    expect(p.calls).toEqual(['start', 'stop', 'start']);
    expect(life.playing).toBe(true);
  });
});

describe('CrazyGames adapter', () => {
  it('starts the SDK and maps loading, gameplay and the happy moment', async () => {
    const sdk = fakeSdk();
    const p = crazyGamesPlatform(() => Promise.resolve(sdk));
    await p.init();
    p.loadingProgress(0.5);
    p.loadingDone();
    p.loadingDone();
    p.gameplayStart(); p.gameplayStop();
    p.happyMoment();
    expect(sdk.calls).toEqual(['init', 'loadingStart', 'loadingStop', 'gameplayStart', 'gameplayStop', 'happytime']);
  });
  it('calls made before the SDK is ready are replayed once it starts', async () => {
    const sdk = fakeSdk();
    let release!: (s: CrazySDK) => void;
    const p = crazyGamesPlatform(() => new Promise((r) => { release = r; }));
    const ready = p.init();
    p.loadingDone();
    p.gameplayStart();
    release(sdk);
    await ready;
    expect(sdk.calls).toEqual(['init', 'gameplayStart']);
  });
  it('an SDK that cannot load or is disabled leaves a quiet no-op', async () => {
    const off = crazyGamesPlatform(() => Promise.resolve(null));
    await off.init();
    expect(() => { off.loadingDone(); off.gameplayStart(); off.happyMoment(); }).not.toThrow();
    expect(await off.rewarded('continue')).toBe(false);
    const broken = crazyGamesPlatform(() => Promise.reject(new Error('blocked')));
    await expect(broken.init()).resolves.toBeUndefined();
    const sdk = fakeSdk('disabled');
    const dis = crazyGamesPlatform(() => Promise.resolve(sdk));
    await dis.init();
    dis.gameplayStart();
    expect(sdk.calls).toEqual(['init']);
    expect(await dis.rewarded('continue')).toBe(false);
  });
  it('a rewarded ad pays only when watched to the end', async () => {
    const sdk = fakeSdk();
    const p = crazyGamesPlatform(() => Promise.resolve(sdk));
    await p.init();
    expect(await p.rewarded('double')).toBe(true);
    sdk.ad.next = 'error';
    expect(await p.rewarded('double')).toBe(false);
    sdk.ad.next = 'skip';
    expect(await p.rewarded('double')).toBe(false);
  });
  it('never shows a break ad on its own', () => {
    expect(crazyGamesPlatform(() => Promise.resolve(null)).interstitialAllowed()).toBe(false);
  });
});

describe('error reports', () => {
  const make = (): { r: ErrorReporter; sent: ErrorReport[] } => {
    const sent: ErrorReport[] = [];
    const r = new ErrorReporter((x) => sent.push(x), { build: '2026-12-17T08:00', device: () => 'phone dpr2', now: () => 12.4, origin: 'https://claude.ai' });
    return { r, sent };
  };
  it('carries the build, the device class and a scrubbed stack', () => {
    const { r, sent } = make();
    const e = new TypeError('boom for kid@example.com in save 12345678');
    e.stack = 'TypeError: boom\n    at f (https://claude.ai/assets/index-abc.js?token=secret#frag:1:2)';
    expect(r.report('error', e)).toBe(true);
    expect(sent[0]).toEqual({
      kind: 'error', message: 'TypeError: boom for [email] in save [n]',
      stack: 'TypeError: boom\n    at f (/assets/index-abc.js:1:2)', build: '2026-12-17T08:00', device: 'phone dpr2', at: 12,
    });
  });
  it('sends each message once and at most the session limit', () => {
    const { r, sent } = make();
    expect(r.report('rejection', 'same')).toBe(true);
    expect(r.report('rejection', 'same')).toBe(false);
    for (let i = 0; i < 20; i++) r.report('error', new Error(`e${i}`));
    expect(sent.length).toBe(ERROR_LIMITS.max);
  });
  it('scrub and device class', () => {
    expect(scrub('see https://x.io/a.js?u=1 and https://x.io/b#me')).toBe('see https://x.io/a.js and https://x.io/b');
    expect(deviceClass(true, 390)).toBe('phone');
    expect(deviceClass(true, 820)).toBe('tablet');
    expect(deviceClass(false, 390)).toBe('desktop');
  });
});
