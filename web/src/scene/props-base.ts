// One model or painted cut-out per level item, keyed by the item id in the level data.
//
// Contract for every builder:
//  - metres; origin ON the water surface at the item's position; +Y is the
//    water's normal; -Z is the direction the surfer travels (the player sees
//    the +Z side first).
//  - hazards span their sim hit width, about 1.7 m across X, and sit in a ring
//    of white water (foamRing) so they read as being in the wave.
//  - code-built models return ONE mesh where possible (build.ts `model`), using
//    MAT, MAT_FLAT or MAT_GLOW; painted objects are cut-outs (sprites.ts). No
//    lights, nothing allocated after construction.
//  - optional motion via userData: `spin` (rad/s about the model's Y), `sway`
//    (turns side to side, for cut-outs, which have no back) and `bob` (metres
//    up and down the normal).
import * as THREE from 'three';
import { MAT, ball, box, model, part } from './build';
import { EXTRAS } from './props-extras';
import { HAZARDS } from './props-hazards';
import { cutOut } from './sprites';

export type PropBuilder = () => THREE.Object3D;

// The owner's painted objects, by item id. Hazards stand in the water inside a
// ring of foam; pickups hover and turn from side to side.
const pickup = (name: string, w: number, h: number): PropBuilder => () => {
  const m = cutOut({ art: name, w, h, sink: 0.5 });
  m.userData = { sway: 2.6, bob: 0.06 };
  return m;
};
const floating = (name: string, w: number, h: number, sink: number, ring: number, bob = 0): PropBuilder => () => {
  const m = cutOut({ art: name, w, h, sink, ring });
  if (bob) m.userData = { bob };
  return m;
};
const ART: Record<string, PropBuilder> = {
  dollar: pickup('coin', 0.74, 0.78),
  pearl: pickup('gem', 0.76, 0.7),
  magnet: pickup('magnet', 0.82, 0.85),
  nitro: pickup('rocket', 0.85, 0.96),
  rock: floating('rock', 1.75, 1.82, 0.1, 1.0),
  coral: floating('buoy', 1.05, 2.2, 0.08, 0.62, 0.05),      // a marker buoy where the reef is
  kelp: floating('crate', 1.3, 1.38, 0.16, 0.82, 0.05),      // driftwood crate: slows, does not wipe out
  jetski: floating('fin', 1.3, 1.57, 0.06, 0.6),             // the crossing hazard is a shark
};

function wax(): THREE.Object3D {
  const m = model([
    part(box(0.5, 0.3, 0.2), 0x39d5ff),
    part(box(0.52, 0.1, 0.22), 0xffffff),
    part(ball(0.07, 8), 0xffffff, { at: [-0.14, 0.09, 0.11] }),
  ], MAT);
  m.userData = { spin: 2.5, bob: 0.05 };
  return m;
}

export const PROPS: Record<string, PropBuilder> = { wax, ...HAZARDS, ...EXTRAS, ...ART };
