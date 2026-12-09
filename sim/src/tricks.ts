// Air tricks and the combo (sim-spec section 9.1, 9.2).
// STUB from WP0: WP1 fills the bodies; the signatures are frozen.
import type { Tuning } from './types';

/** `n <= 0 ? 1 : min(comboMax, 1 + comboStep * (n - 1))` */
export function comboMult(n: number, t: Tuning): number {
  void n; void t;
  throw new Error('WP1: not built');
}
