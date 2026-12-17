// The default adapter (dev, tests, the hosted preview): no SDK, no ads, no purchases.
import { PAYMENTS } from '@meta/payments';
import type { Platform } from './types';

export function nonePlatform(): Platform {
  return {
    id: 'none',
    init: () => Promise.resolve(),
    loadingProgress: () => {},
    loadingDone: () => {},
    gameplayStart: () => {},
    gameplayStop: () => {},
    happyMoment: () => {},
    rewarded: () => Promise.resolve(false),
    interstitialAllowed: () => false,
    analytics: () => {},
    reportError: () => {},
    payments: () => PAYMENTS,
  };
}
