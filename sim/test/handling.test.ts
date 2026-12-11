// The handling bench: how the board answers the steer, measured on
// `lateralStep` (the one copy of the sideways arithmetic). The numbers are the
// feel targets of the tuning; a change of steerRate, steerReverseMul,
// airSteerRate or wallSlide that breaks one of them changes how the game
// handles and must be a decision, not an accident.
import { describe, expect, it } from 'vitest';
import { DEFAULT_TUNING as T, halfWidth, lateralStep } from '../src/index';

const Hz = T.tickHz;
const W = halfWidth(T);

/** Ticks of full steer `dir` from the state `o` until `done(o)`. */
function ticksUntil(o: { x: number; vx: number }, steer: number, air: boolean, done: (o: { x: number; vx: number }) => boolean, max = 600): number {
  for (let n = 1; n <= max; n++) {
    lateralStep(o, steer, false, air, 0, 0, T);
    if (done(o)) return n;
  }
  return -1;
}

describe('handling bench (floor, standing)', () => {
  it('turn-in: from rest, 90% of full sideways speed within 0.22 s', () => {
    const n = ticksUntil({ x: 0, vx: 0 }, 1, false, (o) => o.vx >= 0.9 * T.steerSpeed);
    expect(n / Hz).toBeLessThanOrEqual(0.22);
    expect(n / Hz).toBeGreaterThanOrEqual(0.12);   // never an instant snap: the board has weight
  });
  it('reversal: from full speed one way, stopped within 0.06 s and at half speed the other way within 0.12 s', () => {
    const stop = ticksUntil({ x: 0, vx: T.steerSpeed }, -1, false, (o) => o.vx <= 0);
    const half = ticksUntil({ x: 0, vx: T.steerSpeed }, -1, false, (o) => o.vx <= -0.5 * T.steerSpeed);
    expect(stop / Hz).toBeLessThanOrEqual(0.06);
    expect(half / Hz).toBeLessThanOrEqual(0.12);
  });
  it('a tap moves steerSpeed x hold time, and never overshoots', () => {
    for (const hold of [4, 8, 15, 20]) {   // up to 5 m: still on the floor
      const o = { x: 0, vx: 0 };
      let peak = 0;
      for (let i = 0; i < hold; i++) lateralStep(o, 1, false, false, 0, 0, T);
      for (let i = 0; i < 240; i++) { lateralStep(o, 0, false, false, 0, 0, T); peak = Math.max(peak, o.x); }
      expect(o.x).toBeCloseTo(T.steerSpeed * hold / Hz, 1);
      expect(peak - o.x).toBeLessThan(1e-6);
    }
  });
  it('letting go: sideways speed is under 1 m/s within 0.27 s (the board settles, it does not skate)', () => {
    const n = ticksUntil({ x: 0, vx: T.steerSpeed }, 0, false, (o) => Math.abs(o.vx) < 1);
    expect(n / Hz).toBeLessThanOrEqual(0.27);
  });
  it('lane change: 4 m (two hazard widths) reached within 0.4 s of full steer', () => {
    const n = ticksUntil({ x: 0, vx: 0 }, 1, false, (o) => o.x >= 4);
    expect(n / Hz).toBeLessThanOrEqual(0.4);
  });
  it('floor to lip at full steer takes 1.3 to 1.9 s (the wall is a climb, not a wall of glue)', () => {
    const n = ticksUntil({ x: 0, vx: 0 }, 1, false, (o) => o.x >= W);
    expect(n / Hz).toBeGreaterThan(1.3);
    expect(n / Hz).toBeLessThan(1.9);
  });
});

describe('handling bench (air)', () => {
  it('air correction: 2 m sideways within 0.45 s from a straight launch', () => {
    const n = ticksUntil({ x: 0, vx: 0 }, 1, true, (o) => o.x >= 2);
    expect(n / Hz).toBeLessThanOrEqual(0.45);
  });
  it('the air stays looser than the water', () => {
    const air = ticksUntil({ x: 0, vx: 0 }, 1, true, (o) => o.vx >= 0.5 * T.airSteerSpeed);
    const water = ticksUntil({ x: 0, vx: 0 }, 1, false, (o) => o.vx >= 0.5 * T.steerSpeed);
    expect(air).toBeGreaterThan(water);
  });
});
