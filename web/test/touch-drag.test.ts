import { describe, expect, it } from 'vitest';
import { touchDragSteer } from '../src/input/touch';

describe('floating-thumb steering', () => {
  const width = 400;
  it('always follows drag direction, independent of the screen half', () => {
    expect(touchDragSteer(-80, width, true, 1, false)).toBeLessThan(0);
    expect(touchDragSteer(80, width, true, 1, false)).toBeGreaterThan(0);
    expect(touchDragSteer(0, width, true, 1, false)).toBe(0);
  });
  it('has a neutral dead zone and smooth analog range', () => {
    expect(touchDragSteer(0.03 * width, width, true, 1, false)).toBe(0);
    const partial = touchDragSteer(0.1 * width, width, true, 1, false);
    expect(partial).toBeGreaterThan(0);
    expect(partial).toBeLessThan(1);
    expect(touchDragSteer(0.22 * width, width, true, 1, false)).toBeCloseTo(1, 9);
  });
  it('preserves full directional control in tubes and with analog disabled', () => {
    expect(touchDragSteer(-0.06 * width, width, false, 1, false)).toBe(-1);
    expect(touchDragSteer(0.06 * width, width, true, 1, true)).toBe(1);
  });
});
