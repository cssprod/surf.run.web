// Item rules and positions (sim-spec section 7).
// STUB from WP0: WP1 fills the bodies; the signatures are frozen.
import type { CItem, Tuning } from './types';

/** The only item position function (sim-spec 7.2); touch, the bots and the view use it. */
export function itemX(it: CItem, tick: number, t: Tuning): number {
  void it; void tick; void t;
  throw new Error('WP1: not built');
}
