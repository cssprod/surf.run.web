// Arctic Fjord horizon: the fjord's mouth. Right of the channel, the landmark:
// a tall snow-capped peak with lesser summits around it and a blue-white
// glacier front where it meets the sea. Left, a lower range with its own ice
// cliff. A few icebergs drift in the open water between.
import * as THREE from 'three';
import { box, cone, part, rng, rockGeo } from './build';
import { assemble, kit, type Kit } from './backdrop-kit';

const ROCK = [0x60739a, 0x6d81a6, 0x56688c];
const SNOW = 0xffffff;
const SNOW_SHADE = 0xe4f0fa;
const ICE = [0xdff5ff, 0xb8e6fa, 0x8fd2f0];
const ICE_DEEP = 0x5fb2dc;

/** A faceted peak with a jagged snow cap: two copies of the cone's top, twisted against each other. */
function peak(k: Kit, x: number, z: number, r: number, h: number, snow: number, seed: number): void {
  const rr = rng(seed);
  const yaw = rr() * Math.PI;
  const seg = 6;
  // lean the summit off-centre and squash the base unevenly, so no two peaks are the same pyramid
  const sk = new THREE.Matrix4().set(1, (rr() - 0.5) * 0.5, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);
  const sx = 0.85 + rr() * 0.35;
  const add = (g: THREE.BufferGeometry): void => { g.applyMatrix4(sk); k.flat.push(g); };
  add(part(cone(r, h, seg), ROCK[seed % ROCK.length]!, { rot: [0, yaw, 0], scale: [sx, 1, 1], at: [x, h / 2, z] }));
  for (const [f, twist, c] of [[snow, 0, SNOW], [snow * 0.8, Math.PI / seg, SNOW_SHADE]] as Array<[number, number, number]>) {
    const hc = h * f;
    add(part(cone(r * f * 1.06, hc * 1.03, seg), c, { rot: [0, yaw + twist, 0], scale: [sx, 1, 1], at: [x, h - hc / 2 + h * 0.012, z] }));
  }
  // rocky shoulders on the lower slopes
  for (let i = 0; i < 3; i++) {
    const side = i % 2 ? 1 : -1;
    const s = r * (0.22 + 0.15 * rr());
    add(part(rockGeo(1), ROCK[(seed + i + 1) % ROCK.length]!, { scale: [s * 1.4, s * 1.6, s], rot: [rr(), rr() * 3, rr() * 0.4], at: [x + side * r * (0.35 + 0.3 * rr()), s * 0.6, z + r * 0.05] }));
  }
}

/** A glacier front: a row of ice blocks of uneven height with a snow lid, dark blue at the waterline. */
function iceCliff(k: Kit, x0: number, x1: number, z: number, h: number, seed: number): void {
  const r = rng(seed);
  const n = Math.max(3, Math.round((x1 - x0) / 9));
  const w = (x1 - x0) / n;
  // the glacier's back, rising from the ice front toward the mountains
  k.flat.push(part(box(x1 - x0, 2, 50), SNOW_SHADE, { rot: [0.42, 0, 0], at: [(x0 + x1) / 2, h + 9, z - 26] }));
  for (let i = 0; i < n; i++) {
    const x = x0 + (i + 0.5) * w;
    const t = i / (n - 1);
    const hh = h * (0.88 + 0.2 * r()) * (0.8 + 0.3 * Math.sin(t * Math.PI));
    const d = r() * 2;
    k.flat.push(part(box(w * 1.15, hh * 0.35, 14), ICE_DEEP, { rot: [0, (r() - 0.5) * 0.3, 0], at: [x, hh * 0.17, z + d] }));
    k.flat.push(part(box(w * 1.1, hh * 0.7, 13), ICE[i % ICE.length]!, { rot: [(r() - 0.5) * 0.12, (r() - 0.5) * 0.3, (r() - 0.5) * 0.08], at: [x, hh * 0.62, z + d - 0.5] }));
    k.flat.push(part(box(w * 1.12, hh * 0.1, 14), SNOW, { rot: [0, (r() - 0.5) * 0.3, (r() - 0.5) * 0.1], at: [x, hh * 0.98, z + d - 1] }));
    // a crevasse
    if (r() < 0.6) k.flat.push(part(box(w * 0.1, hh * 0.55, 0.4), ICE_DEEP, { at: [x + (r() - 0.5) * w * 0.6, hh * 0.6, z + d + 6.6] }));
  }
}

function berg(k: Kit, x: number, z: number, s: number, seed: number): void {
  const r = rng(seed);
  k.flat.push(part(rockGeo(1), ICE[2]!, { scale: [s * 1.5, s * 0.5, s], rot: [0, r() * 3, 0], at: [x, s * 0.1, z] }));
  k.flat.push(part(rockGeo(1), ICE[0]!, { scale: [s, s * 1.1, s * 0.8], rot: [r() * 0.4, r() * 3, r() * 0.3], at: [x + (r() - 0.5) * s * 0.6, s * 0.6, z] }));
  k.flat.push(part(rockGeo(1), SNOW, { scale: [s * 0.55, s * 0.6, s * 0.5], rot: [r(), r() * 3, 0], at: [x + (r() - 0.5) * s * 0.5, s * 1.35, z] }));
}

export function arcticBackdrop(): THREE.Object3D {
  const k = kit();
  // landmark range, right of the channel
  peak(k, 82, -300, 62, 138, 0.5, 1);
  peak(k, 140, -296, 50, 92, 0.45, 2);
  peak(k, 44, -284, 38, 62, 0.42, 3);
  peak(k, 196, -310, 54, 104, 0.48, 4);
  peak(k, 250, -316, 40, 70, 0.45, 5);
  iceCliff(k, 28, 160, -250, 24, 6);
  // left range, lower
  peak(k, -96, -292, 44, 70, 0.45, 7);
  peak(k, -150, -304, 56, 102, 0.48, 8);
  peak(k, -214, -312, 50, 82, 0.46, 9);
  peak(k, -60, -280, 30, 40, 0.4, 10);
  iceCliff(k, -150, -48, -258, 16, 11);
  // icebergs in the open water
  berg(k, -28, -226, 5, 12);
  berg(k, 18, -236, 3.5, 13);
  berg(k, -128, -232, 7, 14);
  berg(k, 178, -236, 6, 15);
  return assemble(k);
}
