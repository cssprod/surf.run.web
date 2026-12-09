// Payments (docs/economy.md section 1). There is no real-money flow: the only
// implementation offers no products and refuses every purchase. The shop draws
// no paid section while `available()` is false. "Purchases" in the game are
// coins and gems earned in play (shop.ts).
import type { PaymentProvider, Product, PurchaseResult } from './types';

export class NullPayments implements PaymentProvider {
  available(): boolean { return false; }
  products(): Product[] { return []; }
  purchase(_id: string): Promise<PurchaseResult> {
    return Promise.resolve({ ok: false, reason: 'unavailable' });
  }
}

/** The provider the game ships with. */
export const PAYMENTS: PaymentProvider = new NullPayments();
