// The rider's arms (view only): the wrists are damped springs chasing the key
// poses. These checks are about motion, which stills cannot show: no jumps
// between frames, a soft overshoot that settles, never frozen, and steady at
// a low frame rate.
import { describe, expect, it } from 'vitest';
import { ARM_TUNING, Surfer, type SurferPose } from '../src/scene/surfer';

// the model paints its textures on canvases: in Node a canvas that accepts every call is enough
const sink: unknown = new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => 0 : sink), apply: () => sink, set: () => true });
(globalThis as unknown as { document: unknown }).document ??= {
  createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => sink, addEventListener() {}, toDataURL: () => '' }),
  createElementNS: () => ({ width: 0, height: 0, style: {}, getContext: () => sink, addEventListener() {} }),
};

const base: SurferPose = { air: false, wiped: false, spin: 0, flip: 0, carve: 0, grab: false, stun: false, foil: false, boost: false, magnet: false, time: 0 };
const hands = (s: Surfer): number[] => Array.from((s as unknown as { hp: Float32Array }).hp);

/** Play `script(t)` for `secs` at `fps`; returns the wrist positions of every frame. */
function play(script: (t: number) => Partial<SurferPose>, secs: number, fps: number): number[][] {
  const s = new Surfer();
  const out: number[][] = [];
  for (let n = 0; n <= secs * fps; n++) {
    const t = n / fps;
    s.pose({ ...base, ...script(t), time: t });
    out.push(hands(s));
  }
  return out;
}
const step = (a: number[], b: number[], k: number): number => Math.hypot(b[k]! - a[k]!, b[k + 1]! - a[k + 1]!, b[k + 2]! - a[k + 2]!);

/** a run with everything in it: carve both ways, crouch, hop, a lip air with a grab, a landing, a stumble */
const everything = (t: number): Partial<SurferPose> => {
  if (t < 1) return { lean: 0 };
  if (t < 2) return { lean: 1 };
  if (t < 3) return { lean: -1 };
  if (t < 3.6) return { lean: -0.4, crouch: true };
  if (t < 4.2) { const u = t - 3.6; return { air: true, launch: 'hop', h: 6 * u - 10 * u * u, vh: 6 - 20 * u }; }
  if (t < 5) return { lean: 1 };
  if (t < 5.9) { const u = t - 5; return { air: true, launch: 'lip', h: 9 * u - 10 * u * u, vh: 9 - 20 * u, grab: u > 0.2 && u < 0.6, grabIndex: 1, spin: u > 0.6 ? 0 : u * 8 }; }
  if (t < 6.5) return { lean: -0.6 };
  if (t < 7) return { lean: 0, stun: true };
  return { lean: 0 };
};

describe('rider arms in motion', () => {
  it('60 fps: the wrists never jump between frames, through every change of pose', () => {
    const f = play(everything, 8, 60);
    let worst = 0;
    for (let n = 1; n < f.length; n++) for (const k of [0, 3]) {
      for (const v of f[n]!) expect(Number.isFinite(v)).toBe(true);
      worst = Math.max(worst, step(f[n - 1]!, f[n]!, k));
    }
    // a hand crossing the body in a tenth of a second moves about 0.1 a frame; a snap would be 0.5 or more
    expect(worst).toBeLessThan(0.2);
  });
  it('a change of lean swings the hands past the new pose a little, and they settle', () => {
    const f = play((t) => ({ lean: t < 1 ? 0 : 1 }), 3.5, 60);
    const end = f[f.length - 1]!;
    // overshoot: at some frame after the change the front hand is further along than where it ends up
    const from = f[60]!;
    const dir = [end[0]! - from[0]!, end[1]! - from[1]!, end[2]! - from[2]!];
    const len = Math.hypot(...dir) || 1;
    let far = 0;
    for (let n = 60; n < f.length; n++) far = Math.max(far, ((f[n]![0]! - from[0]!) * dir[0]! + (f[n]![1]! - from[1]!) * dir[1]! + (f[n]![2]! - from[2]!) * dir[2]!) / len);
    expect(far).toBeGreaterThan(len * 1.01);
    expect(far).toBeLessThan(len * 1.6);
    // settled: the last half second moves only by the balance sway
    let drift = 0;
    for (let n = f.length - 30; n < f.length; n++) drift = Math.max(drift, step(f[n - 1]!, f[n]!, 0), step(f[n - 1]!, f[n]!, 3));
    expect(drift).toBeLessThan(0.01);
  });
  it('riding straight, the arms are never frozen: a slow balance sway', () => {
    const f = play(() => ({ lean: 0 }), 4, 60);
    let lo = Infinity, hi = -Infinity;
    for (let n = 120; n < f.length; n++) { lo = Math.min(lo, f[n]![1]!); hi = Math.max(hi, f[n]![1]!); }
    expect(hi - lo).toBeGreaterThan(0.01);
    expect(hi - lo).toBeLessThan(4 * ARM_TUNING.sway + 0.02);
  });
  it('at 10 and 20 frames a second the springs stay steady and end where the 60 fps run ends', () => {
    const ref = play(everything, 8, 60);
    const last = ref[ref.length - 1]!;
    for (const fps of [10, 20, 144]) {
      const f = play(everything, 8, fps);
      for (const fr of f) for (const v of fr) { expect(Number.isFinite(v)).toBe(true); expect(Math.abs(v)).toBeLessThan(2.5); }
      const e = f[f.length - 1]!;
      for (let k = 0; k < 6; k++) expect(Math.abs(e[k]! - last[k]!), `${fps} fps, channel ${k}`).toBeLessThan(0.08);
    }
  });
});
