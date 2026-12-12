// fdlibm's cos (Sun Microsystems, 1993), ported so every browser computes the
// same bits. Math.cos is not specified to the last bit: Node 22 (which builds
// the golden replays) uses this algorithm, but Chrome, Safari and newer V8
// builds use other libm versions, and one last-bit difference in step 2 is
// enough to change a run. The Unity port uses the same algorithm
// (FdLibm.cs in surf_run_android); both are checked against the same vectors.
//
// ====================================================
// Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.
//
// Developed at SunPro, a Sun Microsystems, Inc. business.
// Permission to use, copy, modify, and distribute this
// software is freely granted, provided that this notice
// is preserved.
// ====================================================
//
// Only arguments with |x| <= 2^19 * pi/2 are supported (the sim takes cos of
// angles between 0 and lipAngleDeg); larger ones throw.

const buf = new DataView(new ArrayBuffer(8));
const hi = (x: number): number => { buf.setFloat64(0, x); return buf.getInt32(0); };
const fromWords = (h: number, l: number): number => { buf.setInt32(0, h); buf.setUint32(4, l); return buf.getFloat64(0); };
const D = (h: number, l: number): number => fromWords(h | 0, l >>> 0);

const C1 = D(0x3fa55555, 0x5555554c);
const C2 = D(0xbf56c16c, 0x16c15177);
const C3 = D(0x3efa01a0, 0x19cb1590);
const C4 = D(0xbe927e4f, 0x809c52ad);
const C5 = D(0x3e21ee9e, 0xbdb4b1c4);
const C6 = D(0xbda8fae9, 0xbe8838d4);
const S1 = D(0xbfc55555, 0x55555549);
const S2 = D(0x3f811111, 0x1110f8a6);
const S3 = D(0xbf2a01a0, 0x19c161d5);
const S4 = D(0x3ec71de3, 0x57b1fe7d);
const S5 = D(0xbe5ae5e6, 0x8a2b9ceb);
const S6 = D(0x3de5d93a, 0x5acfd57c);
const INV_PIO2 = D(0x3fe45f30, 0x6dc9c883);
const PIO2_1 = D(0x3ff921fb, 0x54400000);
const PIO2_1T = D(0x3dd0b461, 0x1a626331);
const PIO2_2 = D(0x3dd0b461, 0x1a600000);
const PIO2_2T = D(0x3ba3198a, 0x2e037073);
const PIO2_3 = D(0x3ba3198a, 0x2e000000);
const PIO2_3T = D(0x397b839a, 0x252049c1);
const NPIO2_HW = [
  0x3ff921fb, 0x400921fb, 0x4012d97c, 0x401921fb, 0x401f6a7a, 0x4022d97c,
  0x4025fdbb, 0x402921fb, 0x402c463a, 0x402f6a7a, 0x4031475c, 0x4032d97c,
  0x40346b9c, 0x4035fdbb, 0x40378fdb, 0x403921fb, 0x403ab41b, 0x403c463a,
  0x403dd85a, 0x403f6a7a, 0x40407e4c, 0x4041475c, 0x4042106c, 0x4042d97c,
  0x4043a28c, 0x40446b9c, 0x404534ac, 0x4045fdbb, 0x4046c6cb, 0x40478fdb,
  0x404858eb, 0x404921fb,
];

function kernelCos(x: number, y: number): number {
  const ix = hi(x) & 0x7fffffff;
  if (ix < 0x3e400000 && Math.trunc(x) === 0) return 1;
  const z = x * x;
  const r = z * (C1 + z * (C2 + z * (C3 + z * (C4 + z * (C5 + z * C6)))));
  if (ix < 0x3fd33333) return 1 - (0.5 * z - (z * r - x * y));
  const qx = ix > 0x3fe90000 ? 0.28125 : fromWords(ix - 0x00200000, 0);
  const hz = 0.5 * z - qx;
  const a = 1 - qx;
  return a - (hz - (z * r - x * y));
}

function kernelSin(x: number, y: number, iy: number): number {
  const ix = hi(x) & 0x7fffffff;
  if (ix < 0x3e400000 && Math.trunc(x) === 0) return x;
  const z = x * x;
  const v = z * x;
  const r = S2 + z * (S3 + z * (S4 + z * (S5 + z * S6)));
  if (iy === 0) return x + v * (S1 + z * r);
  return x - ((z * (0.5 * y - v * r) - y) - v * S1);
}

const y = [0, 0];
function remPio2(x: number): number {
  const hx = hi(x);
  const ix = hx & 0x7fffffff;
  if (ix <= 0x3fe921fb) { y[0] = x; y[1] = 0; return 0; }
  if (ix < 0x4002d97c) {
    if (hx > 0) {
      let z = x - PIO2_1;
      if (ix !== 0x3ff921fb) { y[0] = z - PIO2_1T; y[1] = (z - y[0]) - PIO2_1T; }
      else { z -= PIO2_2; y[0] = z - PIO2_2T; y[1] = (z - y[0]) - PIO2_2T; }
      return 1;
    }
    let z = x + PIO2_1;
    if (ix !== 0x3ff921fb) { y[0] = z + PIO2_1T; y[1] = (z - y[0]) + PIO2_1T; }
    else { z += PIO2_2; y[0] = z + PIO2_2T; y[1] = (z - y[0]) + PIO2_2T; }
    return -1;
  }
  if (ix <= 0x413921fb) {
    let t = Math.abs(x);
    const n = Math.trunc(t * INV_PIO2 + 0.5);
    const fn = n;
    let r = t - fn * PIO2_1;
    let w = fn * PIO2_1T;
    if (n < 32 && ix !== NPIO2_HW[n - 1]) {
      y[0] = r - w;
    } else {
      const j = ix >> 20;
      y[0] = r - w;
      let i = j - ((hi(y[0]) >> 20) & 0x7ff);
      if (i > 16) {
        t = r; w = fn * PIO2_2; r = t - w; w = fn * PIO2_2T - ((t - r) - w); y[0] = r - w;
        i = j - ((hi(y[0]) >> 20) & 0x7ff);
        if (i > 49) {
          t = r; w = fn * PIO2_3; r = t - w; w = fn * PIO2_3T - ((t - r) - w); y[0] = r - w;
        }
      }
    }
    y[1] = (r - y[0]) - w;
    if (hx < 0) { y[0] = -y[0]; y[1] = -y[1]; return -n; }
    return n;
  }
  throw new RangeError('fdlibmCos supports |x| <= 2^19*pi/2 only');
}

/** cos(x), bit-identical on every JavaScript engine and in the Unity port. */
export function fdlibmCos(x: number): number {
  const ix = hi(x) & 0x7fffffff;
  if (ix <= 0x3fe921fb) return kernelCos(x, 0);
  if (ix >= 0x7ff00000) return x - x;
  const n = remPio2(x);
  switch (n & 3) {
    case 0: return kernelCos(y[0]!, y[1]!);
    case 1: return -kernelSin(y[0]!, y[1]!, 1);
    case 2: return -kernelCos(y[0]!, y[1]!);
    default: return kernelSin(y[0]!, y[1]!, 1);
  }
}
