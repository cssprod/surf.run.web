// The sim's cos must equal V8's Math.cos (fdlibm) bit for bit, so recorded runs
// and golden replays keep their results; and it must equal the handoff vectors
// the C# port is tested against.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { cos, rng } from '../src/index';

describe('fdlibm cos', () => {
  it('equals V8 Math.cos across the sim range and beyond', () => {
    const r = rng(2026);
    let bad = 0;
    for (let i = 0; i < 300000; i++) {
      const x = i < 200000 ? r() * 150 * Math.PI / 180 : (r() - 0.5) * 2000;
      if (cos(x) !== Math.cos(x)) bad++;
    }
    expect(bad).toBe(0);
  });
  it('handles edges', () => {
    for (const x of [0, -0, 1e-300, Math.PI / 4, Math.PI / 2, -Math.PI / 2, 3 * Math.PI / 4, Math.PI, 150 * Math.PI / 180, 1e5]) {
      expect(cos(x)).toBe(Math.cos(x));
    }
    expect(Number.isNaN(cos(NaN))).toBe(true);
    expect(Number.isNaN(cos(Infinity))).toBe(true);
    expect(() => cos(1e7)).toThrow(RangeError);
  });
  it('matches handoff/data/cos-vectors.json', () => {
    const file = path.resolve(__dirname, '../../handoff/data/cos-vectors.json');
    const v = JSON.parse(fs.readFileSync(file, 'utf8')) as { vectors: Array<[number, number]> };
    expect(v.vectors.length).toBeGreaterThan(1000);
    for (const [x, c] of v.vectors) expect(cos(x)).toBe(c);
  });
});
