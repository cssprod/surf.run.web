// Hurricane Alley horizon: open ocean under a storm. Right of the channel, a
// lighthouse leaning a little on a tall wave-battered sea stack, its lamp still
// burning. Left, a wrecked freighter listing on the rocks. Jagged sea stacks
// stand out in the swell on both sides, with spray at their feet.
import type * as THREE from 'three';
import { ball, box, cone, cyl, part, rng, rockGeo } from './build';
import { assemble, kit, tower, type Kit } from './backdrop-kit';

const ROCK_TOP = [0x6f7a86, 0x7c8792];
const ROCK_MID = [0x4f5966, 0x58626e];
const ROCK_BASE = [0x343c48, 0x3b4450];
const SPRAY = 0xffffff;

/** A jagged stack: boulders piled up, narrowing, dark at the foot and lighter on top, spray at the base. */
function stack(k: Kit, x: number, z: number, w: number, h: number, seed: number, plateau = false): void {
  const r = rng(seed);
  const n = Math.max(3, Math.round(h / (w * 0.55)));
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const s = w * (0.62 - 0.32 * t) * (0.85 + 0.3 * r());
    const pal = t < 0.34 ? ROCK_BASE : t < 0.7 ? ROCK_MID : ROCK_TOP;
    k.flat.push(part(rockGeo(1), pal[i % 2]!, {
      scale: [s, (h / n) * 0.95, s * 0.85], rot: [r() * 0.3, r() * 3, (r() - 0.5) * 0.3],
      at: [x + (r() - 0.5) * w * 0.25, (t * (n - 1) + 0.5) * (h / n), z],
    }));
  }
  if (plateau) {
    // a flat top for the lighthouse to stand on
    k.flat.push(part(cyl(w * 0.34, w * 0.42, h * 0.16, 7), ROCK_TOP[0]!, { rot: [0, r() * 3, 0], at: [x, h * 0.94, z] }));
  } else k.flat.push(part(cone(w * 0.22, h * 0.22, 5), ROCK_TOP[1]!, { rot: [0, r() * 3, (r() - 0.5) * 0.4], at: [x + (r() - 0.5) * w * 0.2, h * 1.03, z] }));
  for (let i = 0; i < 4; i++) {
    const s = w * (0.25 + 0.25 * r());
    k.smooth.push(part(ball(1, 6), SPRAY, { scale: [s, s * (0.35 + 0.4 * r()), s * 0.6], at: [x + (i / 3 - 0.5) * w * 1.1, 0.5, z + w * 0.35] }));
  }
}

/** A freighter run aground: hull listing toward us, bow up, masts snapped. */
function wreck(k: Kit, x: number, z: number, L: number): void {
  const roll = -0.3, pitch = 0.24;
  const rot: [number, number, number] = [roll, 0.35, pitch];
  const P = (px: number, py: number, pz: number): [number, number, number] => {
    // rotate a local point by roll (x axis), yaw (y) and pitch (z), as part() does (XYZ Euler)
    const cr = Math.cos(roll), sr = Math.sin(roll), cy = Math.cos(0.35), sy = Math.sin(0.35), cp = Math.cos(pitch), sp = Math.sin(pitch);
    // Z then Y then X applied to the point equals Euler XYZ matrix
    let ax = px * cp - py * sp, ay = px * sp + py * cp, az = pz;
    const bx = ax * cy + az * sy, bz = -ax * sy + az * cy; ax = bx; az = bz;
    const cy2 = ay * cr - az * sr, cz2 = ay * sr + az * cr; ay = cy2; az = cz2;
    return [x + ax, ay, z + az];
  };
  const H = L * 0.2;
  k.flat.push(part(box(L, H * 0.55, L * 0.2), 0x2f3640, { rot, at: P(0, H * 0.1, 0) }));                 // hull below the stripe
  k.flat.push(part(box(L * 1.01, H * 0.14, L * 0.205), 0xa8402e, { rot, at: P(0, H * 0.42, 0) }));        // rust stripe
  k.flat.push(part(box(L, H * 0.3, L * 0.2), 0x3e4854, { rot, at: P(0, H * 0.64, 0) }));                  // topsides
  k.flat.push(part(cone(L * 0.1, L * 0.22, 4), 0x3e4854, { rot: [roll, 0.35, pitch - Math.PI / 2], scale: [1, 1, 1], at: P(L * 0.6, H * 0.45, 0) })); // bow
  k.flat.push(part(box(L * 0.22, H * 0.7, L * 0.16), 0xd8dde0, { rot, at: P(-L * 0.28, H * 1.15, 0) }));  // bridge
  k.flat.push(part(box(L * 0.24, H * 0.08, L * 0.17), 0x2a3038, { rot, at: P(-L * 0.28, H * 1.32, 0) }));
  k.smooth.push(part(cyl(L * 0.035, L * 0.04, H * 0.9, 6), 0xa8402e, { rot, at: P(-L * 0.4, H * 1.6, 0) })); // funnel
  k.smooth.push(part(cyl(L * 0.012, L * 0.016, H * 1.6, 5), 0x2a3038, { rot: [roll, 0.35, pitch + 0.35], at: P(L * 0.22, H * 1.5, 0) })); // snapped mast
  k.smooth.push(part(cyl(L * 0.012, L * 0.016, H * 0.9, 5), 0x2a3038, { rot: [roll, 0.35, pitch - 0.25], at: P(-L * 0.05, H * 1.2, 0) }));
  for (let i = 0; i < 5; i++) {
    const s = L * (0.06 + 0.03 * (i % 2));
    k.smooth.push(part(ball(1, 6), SPRAY, { scale: [s * 1.4, s * 0.45, s * 0.8], at: [x + (i / 4 - 0.5) * L * 1.1, 0.3, z + L * 0.15] }));
  }
}

export function stormBackdrop(): THREE.Object3D {
  const k = kit();
  // landmark: the lighthouse stack, with a lower shoulder beside it
  stack(k, 64, -248, 36, 44, 3, true);
  stack(k, 92, -256, 26, 30, 4);
  stack(k, 42, -242, 16, 14, 5);
  tower(64, 50, -248, 56, [0xf2f2ee, 0xb0362a], 0x2b3a4a, 0xffd36a, k.smooth, k.glow, -0.07);
  // more stacks out on the right
  stack(k, 138, -276, 20, 52, 6);
  stack(k, 172, -292, 22, 34, 7);
  stack(k, 226, -306, 16, 22, 8);
  // left: the wreck on a reef, a pair of stacks behind
  stack(k, -58, -262, 14, 12, 9);
  wreck(k, -88, -258, 64);
  stack(k, -134, -286, 22, 46, 10);
  stack(k, -168, -298, 16, 28, 11);
  stack(k, -226, -310, 20, 40, 12);
  return assemble(k);
}
