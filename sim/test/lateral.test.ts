// lateral.ts: the one copy of the sideways arithmetic (sim-spec 3.2, 6.3, 6.4).
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  BOARDS, DEFAULT_TUNING as T, PI, airTicks, applyLoadout, cruiseAt, endlessSeconds, halfWidth, holdSteer, inTubeAt, lateralStep,
  lipArcX, loopTicks, loopX, noLaunchAt, slideP, slideStrength, tiltAt, tubeK, tubeRadius, verticalStep, wallFrac,
  type Course, type Seg,
} from '../src/index';

const W = halfWidth(T);
const a = T.floorHalf;
const R = T.wallRadius;
const DEG = PI / 180;

const seg = (over: Partial<Seg> = {}): Seg => ({
  id: 's', biome: 0, s0: 0, s1: 2000, ls: 3.5, speed: 42, radius: 4, scale: 1, close0: -1, close1: -1, tubeLoops: 0, ...over,
});
const TUBE = seg({ close0: 1000, close1: 1200, tubeLoops: 1 });
const course = (over: Partial<Course> = {}): Course => ({
  id: 'c', endless: false, length: 2000, segs: [seg()], items: [], biomes: [], speedStep: T.levelSpeedStep, capDist: 0,
  par: 0, coinsPlaced: 0, gems: 0, hash: '00000000', ...over,
});

describe('channel constants', () => {
  it('W and Rt are the values of sim-spec 3.2', () => {
    expect(W).toBeCloseTo(17.0192, 4);
    expect(tubeRadius(T)).toBeCloseTo(5.4174, 4);
    expect(W).toBe(T.floorHalf + T.wallRadius * T.lipAngleDeg * PI / 180);
    expect(PI).toBe(Math.PI);
  });
  it('wall fraction is 0 on the floor and 1 at the lip', () => {
    expect(wallFrac(0, T)).toBe(0);
    expect(wallFrac(-a, T)).toBe(0);
    expect(wallFrac(W, T)).toBeCloseTo(1, 12);
    expect(wallFrac(-W, T)).toBeCloseTo(1, 12);
  });
});

describe('tubeK, inTube, noLaunch', () => {
  it('is 0 with no span', () => {
    for (const s of [0, 500, 1000, 1999]) expect(tubeK(s, seg(), T)).toBe(0);
  });
  it('ramps 0 -> 1 over tubeLead before the span, is 1 inside, 1 -> 0 after', () => {
    expect(tubeK(919, TUBE, T)).toBe(0);
    expect(tubeK(920, TUBE, T)).toBe(0);
    expect(tubeK(960, TUBE, T)).toBe(0.5);
    expect(tubeK(1000, TUBE, T)).toBe(1);
    expect(tubeK(1199.9, TUBE, T)).toBe(1);
    expect(tubeK(1200, TUBE, T)).toBe(1);
    expect(tubeK(1240, TUBE, T)).toBe(0.5);
    expect(tubeK(1280, TUBE, T)).toBe(0);
  });
  it('is continuous', () => {
    for (let s = 900; s < 1300; s += 0.25) expect(Math.abs(tubeK(s + 0.25, TUBE, T) - tubeK(s, TUBE, T))).toBeLessThanOrEqual(0.25 / T.tubeLead + 1e-12);
  });
  it('inTube is close0 <= s < close1', () => {
    expect(inTubeAt(999.99, TUBE)).toBe(false);
    expect(inTubeAt(1000, TUBE)).toBe(true);
    expect(inTubeAt(1199.99, TUBE)).toBe(true);
    expect(inTubeAt(1200, TUBE)).toBe(false);
    expect(inTubeAt(1000, seg())).toBe(false);
  });
  it('no launch while the tube forms, inside it, and for 40 m after the exit', () => {
    const nl = (s: number): boolean => noLaunchAt(s, TUBE, tubeK(s, TUBE, T), T);
    expect(nl(919)).toBe(false);
    expect(nl(921)).toBe(true);
    expect(nl(1100)).toBe(true);
    expect(nl(1200)).toBe(true);
    expect(nl(1239)).toBe(true);
    expect(nl(1240)).toBe(false);
    expect(nl(1300)).toBe(false);
  });
});

describe('tilt and slide', () => {
  it('open channel: flat floor, circular walls to the lip angle', () => {
    expect(tiltAt(0, 0, T)).toBe(0);
    expect(tiltAt(a, 0, T)).toBe(0);
    expect(tiltAt(-a, 0, T)).toBe(0);
    expect(tiltAt(a + R * PI / 2, 0, T)).toBeCloseTo(PI / 2, 12);
    expect(tiltAt(W, 0, T)).toBeCloseTo(T.lipAngleDeg * DEG, 12);
    expect(tiltAt(-W, 0, T)).toBeCloseTo(-T.lipAngleDeg * DEG, 12);
  });
  it('closed tube: tilt = x / Rt, upside down at the lips', () => {
    expect(tiltAt(W, 1, T)).toBeCloseTo(PI, 12);
    expect(tiltAt(-W / 2, 1, T)).toBeCloseTo(-PI / 2, 12);
  });
  it('is odd in x for every k', () => {
    for (let k = 0; k <= 1; k += 0.125) for (let x = 0; x <= W; x += 0.5) expect(tiltAt(-x, k, T) === -tiltAt(x, k, T)).toBe(true);
  });
  it('slideP: 0 flat, 1 vertical, 0 upside down, odd', () => {
    expect(slideP(0)).toBe(0);
    expect(slideP(PI / 2)).toBeCloseTo(1, 14);
    expect(slideP(-PI / 2)).toBeCloseTo(-1, 14);
    expect(slideP(PI)).toBeCloseTo(0, 14);
    for (let t = 0; t <= PI; t += 0.1) expect(slideP(-t) === -slideP(t)).toBe(true);
  });
  it('the wall pulls half as hard inside a tube', () => {
    expect(slideStrength(0, T)).toBe(T.wallSlide);
    expect(slideStrength(1, T)).toBe(T.wallSlide * T.tubeSlideMul);
  });
});

describe('lateralStep', () => {
  const travel = (holdTicks: number): number => {
    const o = { x: 0, vx: 0 };
    for (let i = 0; i < holdTicks; i++) lateralStep(o, 1, false, false, 0, 0, T);
    for (let i = 0; i < 600; i++) lateralStep(o, 0, false, false, 0, 0, T);
    return o.x;
  };
  it('distance moved on the floor = steerSpeed x hold time (4-tick tap 1 m, quarter second 3.75 m)', () => {
    expect(travel(4)).toBeCloseTo(1, 9);
    expect(travel(15)).toBeCloseTo(3.75, 9);
  });
  it('returns dx and moves x by it', () => {
    const o = { x: 2, vx: 0 };
    const dx = lateralStep(o, 1, false, false, 0, 0, T);
    expect(o.vx).toBe(T.steerSpeed * Math.min(1, T.steerRate / T.tickHz));
    expect(dx).toBe(o.vx / T.tickHz);
    expect(o.x).toBe(2 + dx);
  });
  it('holding into a wall still climbs at 8 m/s at vertical', () => {
    const o = { x: a + R * PI / 2, vx: 8 };
    lateralStep(o, 1, false, false, 0, 0, T);
    expect(o.vx).toBeCloseTo(T.steerSpeed - T.wallSlide, 9);
  });
  it('letting go slides you down to the floor seam (the slide fades to 0 there)', () => {
    const o = { x: W - 1, vx: 0 };
    for (let i = 0; i < 600; i++) lateralStep(o, 0, false, false, 0, 0, T);
    expect(Math.abs(o.x)).toBeLessThan(a + 0.01);
  });
  it('crouch carves harder, push adds, the air uses its own rate', () => {
    const c = { x: 0, vx: 0 };
    lateralStep(c, 1, true, false, 0, 0, T);
    expect(c.vx).toBeCloseTo(T.steerSpeed * T.crouchSpeedMul * Math.min(1, T.steerRate * T.crouchRateMul / T.tickHz), 12);
    const p = { x: 0, vx: 0 };
    lateralStep(p, 0, false, false, 0, 6, T);
    expect(p.vx).toBeCloseTo(6 * Math.min(1, T.steerRate / T.tickHz), 12);
    const air = { x: W - 0.1, vx: 0 };
    lateralStep(air, 1, false, true, 0, 0, T);
    expect(air.vx).toBeCloseTo(T.airSteerSpeed * T.airSteerRate / T.tickHz, 12);
  });
});

describe('verticalStep and air times (sim-spec 6.6)', () => {
  it('hop 0.73 s with apex about 2.0 m (1.925 discrete); lip 0.87 s; ramp 1.0 s', () => {
    expect(airTicks(T.jumpVy, T)).toBe(44);
    expect(airTicks(T.lipVy, T)).toBe(52);
    expect(airTicks(T.rampVy, T) / T.tickHz).toBeCloseTo(1.0, 1);
    const o = { h: 0, vh: T.jumpVy };
    let top = 0;
    for (let i = 0; i < 44; i++) { verticalStep(o, T); top = Math.max(top, o.h); }
    expect(top).toBeCloseTo(1.925, 9);
    expect(o.h).toBeLessThanOrEqual(0);
  });
});

describe('path helpers', () => {
  it('holdSteer cancels the slide, rounded up to 0.05 (0.5 at vertical in the open, 0.25 in a tube)', () => {
    expect(holdSteer(a + R * PI / 2, 0, T)).toBe(0.5);
    expect(holdSteer(-(a + R * PI / 2), 0, T)).toBe(-0.5);
    expect(holdSteer(W / 2, 1, T)).toBe(0.25);
    expect(holdSteer(0, 0, T)).toBe(0);
    expect(holdSteer(3, 0, T)).toBe(0);
    for (let x = a + 0.25; x <= W; x += 0.25) {
      for (const sx of [x, -x]) {
        const h = holdSteer(sx, 0, T);
        expect(Math.round(h * 20)).toBe(h * 20);
        const target = h * T.steerSpeed - slideStrength(0, T) * slideP(tiltAt(sx, 0, T));
        expect(target * Math.sign(sx)).toBeGreaterThanOrEqual(0);
        expect(target * Math.sign(sx)).toBeLessThan(0.05 * T.steerSpeed + 1e-9);
      }
    }
  });
  it('lipArcX: the lip drop carries 1.5 m at 0.2 s, 3.0 at 0.4 s, 4.5 at 0.6 s, 6.5 at landing (over half the wall)', () => {
    expect(lipArcX(0, T)).toBe(0);
    expect(lipArcX(12, T)).toBeCloseTo(1.5, 6);
    expect(lipArcX(24, T)).toBeCloseTo(3.0, 6);
    expect(lipArcX(36, T)).toBeCloseTo(4.5, 6);
    const down = lipArcX(airTicks(T.lipVy, T), T);
    expect(down).toBeCloseTo(6.5, 6);
    expect(down / (W - T.floorHalf)).toBeGreaterThan(0.5);
    expect(lipArcX(airTicks(T.lipVy * T.perfectMul, T), T) / (W - T.floorHalf)).toBeGreaterThan(0.65);
  });
  it('lateralStep: in a lip air the speed away from the lip never falls under lipDropSpeed', () => {
    for (const side of [1, -1]) {
      for (const steer of [-1, 0, 1]) {
        const o = { x: side * W, vx: -side * T.lipKick };
        for (let i = 0; i < 60; i++) {
          lateralStep(o, steer, false, true, 0, 0, T, side);
          expect(-side * o.vx).toBeGreaterThanOrEqual(T.lipDropSpeed);
        }
        // steering down the face adds speed, steering back at the lip adds nothing
        if (steer === -side) expect(-side * o.vx).toBeGreaterThan(T.lipDropSpeed + 1);
        else expect(-side * o.vx).toBe(T.lipDropSpeed);
      }
    }
  });
  it('loop times from the floor centre: 2.43 s standing, 2.70 s Longboard, 1.35 s crouched, 4.2 s at steer 0.6', () => {
    const longboard = applyLoadout(T, BOARDS[0]!, {}, 1, 1);
    expect(loopTicks(0, 1, false, T) / T.tickHz).toBeCloseTo(2.43, 2);
    expect(loopTicks(0, 1, false, longboard) / T.tickHz).toBeCloseTo(2.70, 2);
    expect(loopTicks(0, 1, true, T) / T.tickHz).toBeCloseTo(1.35, 2);
    expect(loopTicks(0, 0.6, false, T) / T.tickHz).toBeCloseTo(4.2, 1);
    expect(loopTicks(0, -1, false, T)).toBe(loopTicks(0, 1, false, T));
  });
  it('a part-way steer still loops in a tube; holding 0.2 does not', () => {
    expect(loopTicks(0, 0.3, false, T)).toBeGreaterThan(0);
    expect(loopTicks(0, 0.2, false, T, 3000)).toBe(-1);
  });
  it('loopX stays in (-W, W] and agrees with loopTicks', () => {
    for (let n = 0; n <= 300; n += 7) {
      const x = loopX(-a, 1, false, n, T);
      expect(x).toBeGreaterThan(-W);
      expect(x).toBeLessThanOrEqual(W);
    }
    const n = loopTicks(0, 1, false, T);
    expect(loopX(0, 1, false, n - 1, T)).toBeLessThan(0);
    expect(loopX(0, 1, false, n, T)).toBeGreaterThanOrEqual(0);
    expect(loopX(0, -1, false, 50, T)).toBe(-loopX(0, 1, false, 50, T));
  });
});

describe('cruiseAt (sim-spec 6.3)', () => {
  it('levels: chunk speed + 1.5 per 400 m, capped at 70', () => {
    const c = course();
    const s = seg();
    expect(cruiseAt(0, s, c, T)).toBe(42);
    expect(cruiseAt(399.9, s, c, T)).toBe(42);
    expect(cruiseAt(400, s, c, T)).toBe(43.5);
    expect(cruiseAt(1e6, s, c, T)).toBe(T.speedCap);
  });
  it('Endless: the curve table, straight lines between points read once per 400 m, flat after the last', () => {
    const s = seg({ speed: T.endlessV0 });
    const c = course({ endless: true, speedStep: 0, capDist: T.endlessD4, segs: [s] });
    expect(cruiseAt(0, s, c, T)).toBe(35);
    expect(cruiseAt(399, s, c, T)).toBe(35);
    expect(cruiseAt(400, s, c, T)).toBe(38.75);
    expect(cruiseAt(1600, s, c, T)).toBe(50);
    expect(cruiseAt(2800, s, c, T)).toBe(56);
    expect(cruiseAt(4000, s, c, T)).toBe(62);
    expect(cruiseAt(7600, s, c, T)).toBe(72);
    expect(cruiseAt(11199, s, c, T)).toBeCloseTo(79.111, 3);
    expect(cruiseAt(11200, s, c, T)).toBe(80);
    expect(cruiseAt(1e6, s, c, T)).toBe(T.endlessV4);
  });
  it('Endless: quick ramp, top speed near three minutes in', () => {
    const c = course({ endless: true, speedStep: 0, capDist: T.endlessD4 });
    // seconds to each point at cruise (the curve is flat inside each 400 m step)
    const secTo = (d: number): number => endlessSeconds(0, d, T);
    expect(secTo(T.endlessD1)).toBeLessThan(45);
    expect(secTo(T.endlessD4)).toBeGreaterThan(160);
    expect(secTo(T.endlessD4)).toBeLessThan(200);
    for (let x = 0; x < 20000; x += 400) expect(cruiseAt(x + 400, seg(), c, T)).toBeGreaterThanOrEqual(cruiseAt(x, seg(), c, T));
  });
});

describe('arithmetic only', () => {
  it('lateral.ts calls no library maths besides floor, abs, min, max', () => {
    const src = fs.readFileSync(path.resolve(__dirname, '../src/lateral.ts'), 'utf8').replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
    const used = new Set([...src.matchAll(/Math\.(\w+)/g)].map((m) => m[1]));
    for (const f of used) expect(['floor', 'abs', 'min', 'max']).toContain(f);
    expect(src).not.toMatch(/\*\*/);
  });
});
