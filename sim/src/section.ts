// Shape of the channel for drawing (sim-spec section 3.3). Used by the view,
// the lab and the tools; `step` never calls this file. It is the only sim
// file with sin and cos. The tilt is the one of lateral.ts (tiltAt): the
// position is the integral of the unit tangent (cos tilt, sin tilt) along x,
// so arc length is exact for every tube blend k and the normal is the true one.
import { PI, halfWidth } from './lateral';
import type { Course, Tuning } from './types';

export interface SectionPoint { px: number; py: number; nx: number; ny: number; tilt: number }

/**
 * Position, normal and tilt of the water surface at `x` (reference metres
 * across the channel) for tube blend `k`, drawn at `scale` (radius /
 * refRadius). Writes into `out` (no allocation). py is up from the floor.
 */
export function crossSection(x: number, scale: number, k: number, t: Tuning, out: SectionPoint): void {
  const a = t.floorHalf;
  const Rt = halfWidth(t) / PI;
  const u = Math.abs(x);
  const sg = x < 0 ? -1 : 1;
  const c = k / Rt;
  const c1 = (1 - k) / t.wallRadius + k / Rt;
  let fx: number;
  let fy: number;
  let tl: number;
  if (u <= a) {
    if (c === 0) { fx = u; fy = 0; } else { fx = Math.sin(c * u) / c; fy = (1 - Math.cos(c * u)) / c; }
    tl = c * u;
  } else {
    let ax: number;
    let ay: number;
    if (c === 0) { ax = a; ay = 0; } else { ax = Math.sin(c * a) / c; ay = (1 - Math.cos(c * a)) / c; }
    const ta = c * a;
    tl = ta + c1 * (u - a);
    fx = ax + (Math.sin(tl) - Math.sin(ta)) / c1;
    fy = ay + (Math.cos(ta) - Math.cos(tl)) / c1;
  }
  const tilt = sg * tl;
  out.px = sg * fx * scale;
  out.py = fy * scale;
  out.tilt = tilt;
  out.nx = -Math.sin(tilt);
  out.ny = Math.cos(tilt);
}

/** Index of the segment holding `s` (the first for s < 0, the last past the end). Binary search. */
export function segAt(s: number, c: Course): number {
  const segs = c.segs;
  let lo = 0;
  let hi = segs.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (segs[mid]!.s0 <= s) lo = mid; else hi = mid - 1;
  }
  return lo;
}

/**
 * Drawn scale at `s`: the segment's `scale`, blended linearly over
 * `viewScaleBlend` world metres centred on each segment border (the sim's
 * scale steps at the border; this is view only). Continuous everywhere.
 */
export function viewScale(s: number, c: Course, t: Tuning): number {
  const segs = c.segs;
  if (segs.length === 0) return 1;
  const i = segAt(s, c);
  const seg = segs[i]!;
  const B = t.viewScaleBlend;
  const half = B / 2;
  if (B > 0 && i > 0 && s - seg.s0 < half) {
    const prev = segs[i - 1]!;
    const f = (s - (seg.s0 - half)) / B;
    return prev.scale + (seg.scale - prev.scale) * Math.max(0, f);
  }
  if (B > 0 && i < segs.length - 1 && seg.s1 - s < half) {
    const next = segs[i + 1]!;
    const f = (s - (seg.s1 - half)) / B;
    return seg.scale + (next.scale - seg.scale) * Math.min(1, f);
  }
  return seg.scale;
}
