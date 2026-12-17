// The platform adapter's contract (docs/ROADMAP.md, Phase 5): one interface for
// the portals (CrazyGames, then Poki) and our own site. The game talks only to
// this; each adapter maps it to its SDK. Nothing here may block the game: an SDK
// that fails to load leaves a no-op behind.
import type { PaymentProvider } from '@meta/types';

export type PlatformId = 'none' | 'crazygames' | 'poki' | 'site';

/** One caught error, as sent through the adapter. No personal data (see errors.ts). */
export interface ErrorReport {
  kind: 'error' | 'rejection';
  message: string;
  stack: string;
  build: string;
  device: string;
  /** seconds since the page opened */
  at: number;
}

export interface Platform {
  readonly id: PlatformId;
  /** Loads and starts the SDK. Resolves even when the SDK cannot be reached. */
  init(): Promise<void>;
  /** Loading screen progress, 0 to 1. */
  loadingProgress(p: number): void;
  /** The loading screen is gone and the home screen shows. */
  loadingDone(): void;
  /** Call only through `Lifecycle` (index.ts), which keeps start and stop paired. */
  gameplayStart(): void;
  gameplayStop(): void;
  /** A celebration moment (a new best). */
  happyMoment(): void;
  /** Shows a rewarded ad; resolves true only when it was watched to the end. */
  rewarded(placement: string): Promise<boolean>;
  /** Whether a break ad may be shown now (only ever asked at natural pauses: results). */
  interstitialAllowed(): boolean;
  /** Receives every `track()` event. */
  analytics(event: string, data: Record<string, unknown>): void;
  reportError(report: ErrorReport): void;
  /** Real-money purchases (meta/src/payments.ts); NullPayments until Phase 8. */
  payments(): PaymentProvider;
}
