// Touch steering, pure. The live game uses a floating-thumb drag: horizontal
// movement from the initial touch point determines direction, so a left drag
// always steers left even when the finger remains on the right half of the
// screen. Small drags sit in a dead zone; analog drag ramps to full steer.
// Smoothing keeps small adjustments precise and direction changes immediate.
import { INPUT_DEFAULTS, clamp } from './defaults';

type D = typeof INPUT_DEFAULTS;

/** Steer in [-1, 1] for a finger at `px` on an area starting at `left`, `width` wide. */
export function touchSteer(
  px: number, left: number, width: number, analog: boolean, sensitivity: number, inTube: boolean,
  d: D = INPUT_DEFAULTS,
): number {
  if (!(width > 0)) return 0;
  const r = (px - (left + width / 2)) / width;
  const a = Math.abs(r);
  if (a <= d.touchDead) return 0;
  const sign = r < 0 ? -1 : 1;
  if (!analog || inTube) return sign;
  const full = Math.max(d.touchDead + 0.01, d.touchFull / clamp(sensitivity, 0.1, 10));
  return sign * (d.touchMin + (1 - d.touchMin) * Math.min(1, (a - d.touchDead) / (full - d.touchDead)));
}

/**
 * Floating-thumb steering: direction is measured from where the finger first
 * touched, not from the screen centre. A leftward drag always steers left,
 * even when the thumb is still on the right half of the display.
 */
export function touchDragSteer(
  deltaPx: number, width: number, analog: boolean, sensitivity: number, inTube: boolean,
  d: D = INPUT_DEFAULTS,
): number {
  if (!(width > 0)) return 0;
  const r = deltaPx / width;
  const a = Math.abs(r);
  const dead = d.touchDead;
  if (a <= dead) return 0;
  const sign = r < 0 ? -1 : 1;
  if (!analog || inTube) return sign;
  const full = Math.max(dead + 0.01, d.touchFull / clamp(sensitivity, 0.1, 10));
  return sign * (d.touchMin + (1 - d.touchMin) * Math.min(1, (a - dead) / (full - dead)));
}

/**
 * One smoothing step from `cur` toward `target` over `dtMs`. Small changes ease
 * in with time constant `tauMs`; a change of `snap` or more, a release (target
 * 0) or a change of side is taken at once.
 */
export function smoothSteer(cur: number, target: number, dtMs: number, tauMs: number, snap: number): number {
  const delta = target - cur;
  if (target === 0 || cur === 0 || (cur < 0) !== (target < 0)) return target;
  const k = Math.min(1, Math.max(tauMs > 0 ? dtMs / tauMs : 1, Math.abs(delta) / snap));
  const v = cur + delta * k;
  return Math.abs(target - v) < 1e-4 ? target : v;
}
