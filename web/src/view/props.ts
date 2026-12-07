// One cartoon model per level item, keyed by the item id in the level data.
//
// Contract for every builder:
//  - metres; origin ON the water surface at the item's position; +Y is the
//    water's normal; -Z is the direction the surfer travels (the player sees
//    the +Z side first).
//  - hazards span their sim hit width, about 1.7 m across X, and sit in a ring
//    of white water (foamRing) so they read as being in the wave.
//  - return ONE mesh where possible (build.ts `model`), using MAT, MAT_FLAT or
//    MAT_GLOW. No textures, no lights, nothing allocated after construction.
//  - optional motion via userData: `spin` (rad/s about the model's Y) and
//    `bob` (metres up and down the normal).
import * as THREE from 'three';
import { MAT, ball, box, cyl, model, part, torus } from './build';
import { EXTRAS } from './props-extras';
import { HAZARDS } from './props-hazards';

export type PropBuilder = () => THREE.Object3D;

const GOLD = 0xffc81a;
const GOLD_DARK = 0xe59a00;
const GOLD_LIGHT = 0xffe873;

/** Gold coin with a raised rim and a `$` on both faces. Hovers and spins. */
function dollar(): THREE.Object3D {
  const p: THREE.BufferGeometry[] = [];
  const face: [number, number, number] = [Math.PI / 2, 0, 0];
  p.push(part(cyl(0.38, 0.38, 0.09, 24), GOLD, { rot: face }));
  p.push(part(torus(0.36, 0.05, 24), GOLD_LIGHT, {}));
  for (const s of [1, -1]) {
    const z = s * 0.05;
    p.push(part(new THREE.TorusGeometry(0.085, 0.032, 6, 10, Math.PI * 1.25), GOLD_DARK, { rot: [0, 0, Math.PI * 0.25], at: [0, 0.085, z] }));
    p.push(part(new THREE.TorusGeometry(0.085, 0.032, 6, 10, Math.PI * 1.25), GOLD_DARK, { rot: [0, 0, Math.PI * 1.25], at: [0, -0.085, z] }));
    p.push(part(box(0.045, 0.46, 0.03), GOLD_DARK, { at: [0, 0, z] }));
  }
  const m = model(p);
  m.userData = { spin: 3, bob: 0.05 };
  return m;
}
function pearl(): THREE.Object3D {
  const m = model([
    part(ball(0.3, 16), 0xfff4fb),
    part(ball(0.09, 8), 0xffffff, { at: [-0.1, 0.13, 0.2] }),
    part(ball(1, 12), 0xf5b8d8, { scale: [0.36, 0.1, 0.36], at: [0, -0.26, 0] }),
  ]);
  m.userData = { spin: 2, bob: 0.06 };
  return m;
}
function wax(): THREE.Object3D {
  const m = model([
    part(box(0.5, 0.3, 0.2), 0x39d5ff),
    part(box(0.52, 0.1, 0.22), 0xffffff),
    part(ball(0.07, 8), 0xffffff, { at: [-0.14, 0.09, 0.11] }),
  ], MAT);
  m.userData = { spin: 2.5, bob: 0.05 };
  return m;
}

export const PROPS: Record<string, PropBuilder> = { dollar, pearl, wax, ...HAZARDS, ...EXTRAS };
