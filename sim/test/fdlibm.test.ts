// fdlibmCos must equal the fdlibm results recorded from Node 22's V8 (the same
// file the Unity port tests FdLibm.cs against). This holds in any engine,
// whatever its own Math.cos does.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { fdlibmCos } from '../src/fdlibm';

const buf = new DataView(new ArrayBuffer(8));
const fromHex = (h: string): number => { buf.setBigUint64(0, BigInt('0x' + h)); return buf.getFloat64(0); };
const toHex = (x: number): string => { buf.setFloat64(0, x); return buf.getBigUint64(0).toString(16).padStart(16, '0'); };
const vectors = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'cos-vectors.json'), 'utf8')) as { cos: [string, string][] };

describe('fdlibmCos', () => {
  it('matches the recorded fdlibm results bit for bit', () => {
    expect(vectors.cos.length).toBeGreaterThan(20000);
    const bad = vectors.cos.filter(([x, want]) => toHex(fdlibmCos(fromHex(x))) !== want);
    expect(bad.slice(0, 5)).toEqual([]);
  });
  it('handles special values', () => {
    expect(fdlibmCos(0)).toBe(1);
    expect(fdlibmCos(-0)).toBe(1);
    expect(fdlibmCos(NaN)).toBeNaN();
    expect(fdlibmCos(Infinity)).toBeNaN();
    expect(() => fdlibmCos(1e12)).toThrow(RangeError);
  });
});
