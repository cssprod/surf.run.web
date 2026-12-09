// section.ts: the drawn cross-section (sim-spec 3.3) and the view scale blend.
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TUNING as T, crossSection, halfWidth, segAt, tiltAt, tubeRadius, viewScale,
  type Course, type SectionPoint, type Seg,
} from '../src/index';

const W = halfWidth(T);
const a = T.floorHalf;
const Rt = tubeRadius(T);
const KS = [0, 0.25, 0.5, 0.75, 1];
const pt = (): SectionPoint => ({ px: 0, py: 0, nx: 0, ny: 0, tilt: 0 });
const at = (x: number, k: number, scale = 1): SectionPoint => {
  const o = pt();
  crossSection(x, scale, k, T, o);
  return o;
};
const polyLength = (k: number, n: number): number => {
  let len = 0;
  let prev = at(-W, k);
  for (let i = 1; i <= n; i++) {
    const p = at(-W + (2 * W * i) / n, k);
    len += Math.hypot(p.px - prev.px, p.py - prev.py);
    prev = p;
  }
  return len;
};

describe('crossSection', () => {
  it('tilt equals tiltAt on a grid of x and k', () => {
    for (let k = 0; k <= 1.0000001; k += 0.05) {
      for (let i = 0; i <= 340; i++) {
        const x = -W + (2 * W * i) / 340;
        expect(Math.abs(at(x, k).tilt - tiltAt(x, k, T))).toBeLessThan(1e-12);
      }
    }
  });
  for (const k of KS) {
    it(`lip-to-lip length is 2W within 0.1% at k = ${k}`, () => {
      const len = polyLength(k, 4000);
      expect(Math.abs(len - 2 * W) / (2 * W)).toBeLessThan(0.001);
    });
  }
  it('arc length is kept locally (each short chord is as long as its x step)', () => {
    for (const k of [0, 0.3, 0.6, 1]) {
      const dx = 0.01;
      for (let x = -W; x < W - dx; x += 0.37) {
        const p = at(x, k);
        const q = at(x + dx, k);
        expect(Math.hypot(q.px - p.px, q.py - p.py)).toBeCloseTo(dx, 6);
      }
    }
  });
  it('the lips meet at k = 1 (a closed circle of radius Rt)', () => {
    const l = at(-W, 1);
    const r = at(W, 1);
    expect(Math.hypot(l.px - r.px, l.py - r.py)).toBeLessThan(1e-9);
    expect(r.py).toBeCloseTo(2 * Rt, 9);
    for (let x = -W; x <= W; x += 0.5) {
      const p = at(x, 1);
      expect(Math.hypot(p.px, p.py - Rt)).toBeCloseTo(Rt, 9);
    }
  });
  it('the lips are apart for k < 1 and rise as the tube forms', () => {
    let prevY = -1;
    for (const k of [0, 0.25, 0.5, 0.75]) {
      const r = at(W, k);
      expect(r.px).toBeGreaterThan(0.01);
      expect(r.py).toBeGreaterThan(prevY);
      prevY = r.py;
    }
  });
  it('k = 0: flat floor, lips 7.75 m high and 24 m apart', () => {
    for (let x = -a; x <= a; x += 0.5) {
      const p = at(x, 0);
      expect(p.py).toBe(0);
      expect(p.px).toBeCloseTo(x, 12);
    }
    const r = at(W, 0);
    expect(r.py).toBeCloseTo(7.75, 2);
    expect(2 * r.px).toBeCloseTo(24, 1);
  });
  it('is continuous at the floor seam and at the centre', () => {
    for (let k = 0; k <= 1; k += 0.1) {
      for (const s of [-a, 0, a]) {
        const p = at(s - 1e-9, k);
        const q = at(s + 1e-9, k);
        expect(Math.hypot(q.px - p.px, q.py - p.py)).toBeLessThan(1e-8);
        expect(Math.abs(q.tilt - p.tilt)).toBeLessThan(1e-8);
      }
    }
  });
  it('the normal is the unit normal of the drawn curve', () => {
    for (const k of [0, 0.4, 1]) {
      for (let x = -W + 0.01; x < W - 0.01; x += 0.43) {
        const p = at(x, k);
        const q = at(x + 1e-6, k);
        const tx = (q.px - p.px) / 1e-6;
        const ty = (q.py - p.py) / 1e-6;
        expect(Math.hypot(p.nx, p.ny)).toBeCloseTo(1, 12);
        expect(Math.abs(tx * p.nx + ty * p.ny)).toBeLessThan(1e-5);
        expect(p.nx * ty - p.ny * tx).toBeLessThan(0); // normal points to the left of the tangent: up, into the water
      }
    }
  });
  it('is mirror symmetric and scales linearly', () => {
    for (const k of KS) {
      for (let x = 0; x <= W; x += 1.1) {
        const p = at(x, k);
        const m = at(-x, k);
        expect(m.px === -p.px).toBe(true);
        expect(m.py).toBe(p.py);
        const s = at(x, k, 0.75);
        expect(s.px).toBeCloseTo(p.px * 0.75, 12);
        expect(s.py).toBeCloseTo(p.py * 0.75, 12);
        expect(s.tilt).toBe(p.tilt);
      }
    }
  });
});

describe('viewScale', () => {
  const seg = (id: string, s0: number, s1: number, scale: number): Seg => ({
    id, biome: 0, s0, s1, ls: 3.5, speed: 42, radius: 4 * scale, scale, close0: -1, close1: -1, tubeLoops: 0,
  });
  const c: Course = {
    id: 'c', endless: false, length: 3000, segs: [seg('a', 0, 1000, 1), seg('b', 1000, 2000, 0.75), seg('c', 2000, 3000, 0.75)],
    items: [], biomes: [], speedStep: 1.5, capDist: 0, par: 0, coinsPlaced: 0, gems: 0, hash: '00000000',
  };
  it('segAt finds the segment holding s', () => {
    expect(segAt(-5, c)).toBe(0);
    expect(segAt(0, c)).toBe(0);
    expect(segAt(999.9, c)).toBe(0);
    expect(segAt(1000, c)).toBe(1);
    expect(segAt(2500, c)).toBe(2);
    expect(segAt(9999, c)).toBe(2);
  });
  it('is the segment scale away from borders and blends over viewScaleBlend centred on the border', () => {
    expect(T.viewScaleBlend).toBe(40);
    expect(viewScale(500, c, T)).toBe(1);
    expect(viewScale(980, c, T)).toBe(1);
    expect(viewScale(990, c, T)).toBeCloseTo(0.9375, 12);
    expect(viewScale(1000, c, T)).toBeCloseTo(0.875, 12);
    expect(viewScale(1010, c, T)).toBeCloseTo(0.8125, 12);
    expect(viewScale(1020, c, T)).toBe(0.75);
    expect(viewScale(2000, c, T)).toBe(0.75);
    expect(viewScale(3500, c, T)).toBe(0.75);
  });
  it('is continuous and monotone across the border', () => {
    let prev = viewScale(950, c, T);
    for (let s = 950.5; s <= 1050; s += 0.5) {
      const v = viewScale(s, c, T);
      expect(v).toBeLessThanOrEqual(prev + 1e-12);
      expect(prev - v).toBeLessThan(0.0063);
      prev = v;
    }
  });
});
