// The platform the game runs on (docs/ROADMAP.md, Phase 5), picked once at boot:
// `?platform=crazygames` in the URL, else the build flag VITE_PLATFORM, else the
// portal's host name, else 'none'. `Lifecycle` keeps gameplay start and stop
// paired: the run loop only says whether play is on, every frame.
import { crazyGamesPlatform } from './crazygames';
import { nonePlatform } from './none';
import type { Platform, PlatformId } from './types';

export type { ErrorReport, Platform, PlatformId } from './types';

const KNOWN: PlatformId[] = ['none', 'crazygames', 'poki', 'site'];

/** Which platform a page is on. `flag` is the build's VITE_PLATFORM. */
export function pickPlatformId(href: string, flag?: string): PlatformId {
  let url: URL | null = null;
  try { url = new URL(href); } catch { /* not a URL: tests, file pages */ }
  const asked = url?.searchParams.get('platform') ?? flag ?? '';
  if ((KNOWN as string[]).includes(asked)) return asked as PlatformId;
  const host = url?.hostname ?? '';
  if (/(^|\.)crazygames\.[a-z.]+$/.test(host)) return 'crazygames';
  return 'none';
}

/** The adapter for an id. Poki and the site come later; they run as 'none' until then. */
export function makePlatform(id: PlatformId): Platform {
  return id === 'crazygames' ? crazyGamesPlatform() : nonePlatform();
}

/** Turns "is play on?" (asked every frame) into strictly alternating start and stop calls. */
export class Lifecycle {
  private on = false;
  constructor(private p: Platform) {}
  get playing(): boolean { return this.on; }
  setPlaying(on: boolean): void {
    if (on === this.on) return;
    this.on = on;
    if (on) this.p.gameplayStart(); else this.p.gameplayStop();
  }
}

const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
export const platform: Platform = makePlatform(
  pickPlatformId(typeof location === 'undefined' ? '' : location.href, env?.VITE_PLATFORM),
);
export const lifecycle = new Lifecycle(platform);
