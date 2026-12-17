// The one copy of the sideways arithmetic (sim-spec sections 3.2, 6.3, 6.4).
// `step`, section.ts, the level tools, the bots and the input layer import
// these; nothing re-implements them.
//
// ARITHMETIC ONLY: + - * /, comparisons, Math.floor, Math.abs, Math.min,
// Math.max and %. No sin, cos, sqrt or pow (a test greps this file). Keep the
// operation order of every formula as the spec writes it: the Unity port
// copies it and must match bit for bit.
import type { Course, Seg, Tuning } from './types';

/** The literal of sim-spec section 1 (equal to Math.PI). */
export const PI = 3.141592653589793;

/** W: half-width of the rideable strip in reference metres, `a + R * lipAngleDeg * PI / 180` (17.0192). */
export function halfWidth(t: Tuning): number {
  return t.floorHalf + t.wallRadius * t.lipAngleDeg * PI / 180;
}

/** Rt: tube radius `W / PI` (5.4174), the strip rolled shut. */
export function tubeRadius(t: Tuning): number {
  return halfWidth(t) / PI;
}

/** Tube blend k for `s` (world metres) in segment `seg` (sim-spec 3.2). 0 open, 1 inside the span. */
export function tubeK(s: number, seg: Seg, t: Tuning): number {
  if (seg.close0 < 0) return 0;
  const L = t.tubeLead;
  if (s < seg.close0 - L || s >= seg.close1 + L) return 0;
  if (s < seg.close0) return (s - (seg.close0 - L)) / L;
  if (s < seg.close1) return 1;
  return 1 - (s - seg.close1) / L;
}

/** `close0 <= s < close1` of the segment's span. */
export function inTubeAt(s: number, seg: Seg): boolean {
  return seg.close0 >= 0 && s >= seg.close0 && s < seg.close1;
}

/** No lip, ramp or vent launch here: inside a span, while it forms, or just behind its exit (sim-spec 3.2). */
export function noLaunchAt(s: number, seg: Seg, k: number, t: Tuning): boolean {
  return inTubeAt(s, seg) || (k > 0 && s < seg.close0) || (s >= seg.close1 && k > t.tubeLaunchMaxK);
}

/** Surface tilt in radians at `x` (reference metres) for tube blend `k`. Equals crossSection's tilt. */
export function tiltAt(x: number, k: number, t: Tuning): number {
  const a = t.floorHalf;
  const Rt = halfWidth(t) / PI;
  const u = Math.abs(x);
  const open = u <= a ? 0 : (x < 0 ? -1 : 1) * (u - a) / t.wallRadius;
  const tube = x / Rt;
  return (1 - k) * open + k * tube;
}

/** Slide profile `(4 / PI) * t - (4 / (PI * PI)) * t * |t|`: 0 flat, 1 vertical, 0 upside down; odd. */
export function slideP(tilt: number): number {
  return (4 / PI) * tilt - (4 / (PI * PI)) * tilt * Math.abs(tilt);
}

/** Slide strength `wallSlide * (1 - k * (1 - tubeSlideMul))`: half as strong inside a tube. */
export function slideStrength(k: number, t: Tuning): number {
  return t.wallSlide * (1 - k * (1 - t.tubeSlideMul));
}

/** Wall fraction `max(0, (|x| - a) / (W - a))`: 0 on the floor, 1 at the lip. */
export function wallFrac(x: number, t: Tuning): number {
  const a = t.floorHalf;
  return Math.max(0, (Math.abs(x) - a) / (halfWidth(t) - a));
}

/**
 * One tick of sideways motion (sim-spec 6.4). Updates `o.vx` and `o.x` in
 * place and returns dx. Does not wrap or clamp (that is 6.5, in step, and in
 * loopX). `steer` is the quantized input, `push` the active push in m/s (0
 * in the air and wherever k > 0), `lipSide` the lip a lip air left (-1, 1;
 * 0 for any other air and riding): the lip drop of sim-spec 6.4.
 */
export function lateralStep(
  o: { x: number; vx: number }, steer: number, crouch: boolean, air: boolean, k: number, push: number, t: Tuning,
  lipSide = 0,
): number {
  const dt = 1 / t.tickHz;
  let target: number;
  let rate: number;
  if (air) {
    target = steer * t.airSteerSpeed;
    rate = t.airSteerRate;
    // the lip drop: a lip air always carries the rider down the face it left
    if (lipSide !== 0 && -lipSide * target < t.lipDropSpeed) target = -lipSide * t.lipDropSpeed;
  } else {
    const vmax = t.steerSpeed * (crouch ? t.crouchSpeedMul : 1);
    rate = t.steerRate * (crouch ? t.crouchRateMul : 1);
    // a steer against the way the board is moving bites harder (quick direction changes)
    if (steer * o.vx < 0) rate = rate * t.steerReverseMul;
    target = steer * vmax - slideStrength(k, t) * slideP(tiltAt(o.x, k, t)) + push;
  }
  o.vx += (target - o.vx) * Math.min(1, rate * dt);
  if (air && lipSide !== 0 && -lipSide * o.vx < t.lipDropSpeed) o.vx = -lipSide * t.lipDropSpeed;
  const dx = o.vx * dt;
  o.x += dx;
  return dx;
}

/**
 * One tick of the vertical rule in the air (sim-spec 6.6 step 2, without the
 * airTicks counter): `vh -= gravity * dt; h += vh * dt`. For scripted
 * launches in the tools and bots; step uses it too.
 */
export function verticalStep(o: { h: number; vh: number }, t: Tuning): void {
  const dt = 1 / t.tickHz;
  o.vh -= t.gravity * dt;
  o.h += o.vh * dt;
}

/** Ticks in the air of a launch at `vy` from h = 0: the first tick that ends with h <= 0. */
export function airTicks(vy: number, t: Tuning): number {
  const o = { h: 0, vh: vy };
  let n = 0;
  do {
    verticalStep(o, t);
    n += 1;
  } while (o.h > 0 && n < 100000);
  return n;
}

/**
 * The steer that holds a line at `x` (riding, standing): cancels the slide,
 * `slide * slideP(tilt) / steerSpeed`, rounded up to the next 0.05, with the
 * sign of x, at most 1. Used by the input layer's hold-line assist and the bots.
 */
export function holdSteer(x: number, k: number, t: Tuning): number {
  const m = Math.abs(slideStrength(k, t) * slideP(tiltAt(x, k, t)) / t.steerSpeed);
  const up = Math.min(1, -Math.floor(-m * 20) / 20);
  return up === 0 ? 0 : (x < 0 ? -up : up);
}

/**
 * Metres travelled down the face from the lip `ticks` air ticks after a lip
 * launch with no steering (vx starts at lipKick away from the lip and the lip
 * drop keeps it at lipDropSpeed or more). 1.5 m at 0.2 s, 3.0 at 0.4 s, 4.5
 * at 0.6 s, 6.5 at landing (56% of the wall); a perfect launch lands 7.75 m
 * down (67%).
 */
export function lipArcX(ticks: number, t: Tuning): number {
  const o = { x: 0, vx: t.lipKick };
  for (let i = 0; i < ticks; i++) lateralStep(o, 0, false, true, 0, 0, t, -1);
  return o.x;
}

/** Wrap x into (-W, W] as in sim-spec 6.5 (one wrap per tick is enough at any legal speed). */
export function wrapX(x: number, W: number): number {
  if (x > W) return x - 2 * W;
  if (x <= -W) return x + 2 * W;
  return x;
}

/**
 * x after `ticks` of full steer `dir` (+1 or -1) riding inside a tube (k = 1,
 * no push), starting at rest at `x0`, wrapped to (-W, W] every tick.
 */
export function loopX(x0: number, dir: number, crouch: boolean, ticks: number, t: Tuning): number {
  const W = halfWidth(t);
  const o = { x: x0, vx: 0 };
  for (let i = 0; i < ticks; i++) {
    lateralStep(o, dir, crouch, false, 1, 0, t);
    o.x = wrapX(o.x, W);
  }
  return o.x;
}

/**
 * Ticks for one full loop (|travel| >= 2W) inside a tube at a constant
 * `steer`, from rest at `x0`. Returns -1 if no loop within `maxTicks` (a steer
 * too weak to go over the top). For the tube-length lint and the bots.
 */
export function loopTicks(x0: number, steer: number, crouch: boolean, t: Tuning, maxTicks = 6000): number {
  const W = halfWidth(t);
  const o = { x: x0, vx: 0 };
  let travel = 0;
  for (let i = 1; i <= maxTicks; i++) {
    travel += lateralStep(o, steer, crouch, false, 1, 0, t);
    o.x = wrapX(o.x, W);
    if (Math.abs(travel) >= 2 * W) return i;
  }
  return -1;
}

/**
 * The Endless speed curve (sim-spec 6.3): the table `endlessV0` at 0 m, then
 * `(endlessD1, endlessV1)` .. `(endlessD4, endlessV4)`, straight lines between
 * the points and flat after the last, read at `q = floor(s / speedStepDist) *
 * speedStepDist` so speed still rises in steps.
 */
export function endlessCurve(s: number, t: Tuning): number {
  const q = Math.floor(s / t.speedStepDist) * t.speedStepDist;
  if (q >= t.endlessD4) return t.endlessV4;
  let d0 = 0, v0 = t.endlessV0, d1 = t.endlessD1, v1 = t.endlessV1;
  if (q >= t.endlessD3) { d0 = t.endlessD3; v0 = t.endlessV3; d1 = t.endlessD4; v1 = t.endlessV4; }
  else if (q >= t.endlessD2) { d0 = t.endlessD2; v0 = t.endlessV2; d1 = t.endlessD3; v1 = t.endlessV3; }
  else if (q >= t.endlessD1) { d0 = t.endlessD1; v0 = t.endlessV1; d1 = t.endlessD2; v1 = t.endlessV2; }
  return v0 + (v1 - v0) * (q - d0) / (d1 - d0);
}

/**
 * Cruise speed at `s` in segment `seg` (sim-spec 6.3, without nitro): levels
 * `min(speedCap, seg.speed + floor(s / speedStepDist) * course.speedStep)`;
 * Endless `endlessCurve(s)`.
 */
export function cruiseAt(s: number, seg: Seg, c: Course, t: Tuning): number {
  if (c.endless) return endlessCurve(s, t);
  const steps = Math.floor(s / t.speedStepDist);
  return Math.min(t.speedCap, seg.speed + steps * c.speedStep);
}
