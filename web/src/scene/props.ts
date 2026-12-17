// One model or painted cut-out per level item for the new view, keyed by item
// id (handoff/sim-spec.md section 7). The owner's painted objects and the
// existing code-built models come unchanged from ./props-base.ts; the models
// new in the remodel are in ./props-new.ts.
//
// Contract for every builder (as in props-base.ts):
//  - metres; origin ON the water surface at the item's position; +Y is the
//    water's normal; -Z is the direction the surfer travels (the player sees
//    the +Z side first).
//  - hazards span their sim hit width and sit in a ring of white water.
//  - no lights, nothing allocated after construction; one or two draw calls.
//  - optional motion via userData, read by the scene each frame:
//      spin  rad/s about the model's Y            (pickups: wax, foil, magnet...)
//      sway  rad/s side to side, for cut-outs     (dollar, pearl, magnet, nitro)
//      bob   metres up and down the normal
//      leap  LeapParts: pose with leapPose(obj, phase, dx, aimed, time) (key 'leap')
//      ghost true: a harmless `sub` item, drawn outside the tube wall (keys 'sub.<id>')
//  - 'beam' and 'beam.gem' are light shafts to stand over ramps and gems; they
//    are not items. 'tubemark' is an optional loop ring for a tube mouth.
//
// Which key to use for an item: propKey(item.t, item.leap, item.sub).
import * as THREE from 'three';
import { PROPS as OLD } from './props-base';
import { GHOSTS, beam, beamGem, double, leap, prompt, ramp, tubeMark, wax } from './props-new';

export type PropBuilder = () => THREE.Object3D;
export { leapPose, LEAP_APEX, RAMP_H, RAMP_LEN, type LeapParts } from './props-new';

const ghostKeys: Record<string, PropBuilder> = {};
for (const [id, b] of Object.entries(GHOSTS)) ghostKeys[`sub.${id}`] = b;

export const PROPS: Record<string, PropBuilder> = {
  ...OLD,
  wax,
  double,
  ramp,
  leap,
  prompt,
  beam,
  'beam.gem': beamGem,
  tubemark: tubeMark,
  ...ghostKeys,
};

/** The PROPS key for an item: its id, 'leap' for a leaping shark, 'sub.<id>' for a hazard under a tube. */
export function propKey(t: string, isLeap = false, sub = false): string {
  if (sub && GHOSTS[t]) return `sub.${t}`;
  if (isLeap && t === 'jetski') return 'leap';
  return t;
}
