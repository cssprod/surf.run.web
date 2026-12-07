// The surfer and board, built from painted primitives. Origin is on the water
// under the middle of the board; +Y is the water's normal; the nose points
// down -Z (the direction of travel).
import * as THREE from 'three';
import { MAT_GLOW, ball, box, cone, limb, merge, part, torus } from './build';

const SKIN = 0xc8794a;
const SKIN_DARK = 0xb5673c;
const HAIR = 0x5b3018;
const SHORTS = 0xe4532a;
const BOARD = 0xffd426;

export function surferBody(skin = SKIN, shorts = SHORTS, hair = HAIR): THREE.BufferGeometry {
  const p: THREE.BufferGeometry[] = [];
  const dark = skin === SKIN ? SKIN_DARK : skin;
  // feet across the board, front foot toward the nose
  p.push(part(ball(1, 8), dark, { scale: [0.13, 0.05, 0.08], at: [0.02, 0.05, -0.34] }));
  p.push(part(ball(1, 8), dark, { scale: [0.13, 0.05, 0.08], at: [0.02, 0.05, 0.38] }));
  // legs, knees bent
  p.push(limb([0, 0.08, -0.34], [0.1, 0.4, -0.3], 0.075, skin));
  p.push(limb([0, 0.08, 0.38], [0.1, 0.38, 0.32], 0.075, skin));
  p.push(limb([0.1, 0.4, -0.3], [0, 0.66, -0.1], 0.1, skin));
  p.push(limb([0.1, 0.38, 0.32], [0, 0.66, 0.14], 0.1, skin));
  // board shorts with white flowers
  p.push(part(ball(1, 10), shorts, { scale: [0.2, 0.17, 0.23], at: [0, 0.68, 0.02] }));
  p.push(limb([0.08, 0.46, -0.26], [0, 0.66, -0.1], 0.118, shorts));
  p.push(limb([0.08, 0.44, 0.28], [0, 0.66, 0.14], 0.118, shorts));
  for (const [x, y, z] of [[0.19, 0.7, 0.02], [0.12, 0.6, 0.2], [0.12, 0.62, -0.17], [-0.17, 0.72, 0.1], [-0.15, 0.66, -0.1], [0.02, 0.78, 0.21]] as Array<[number, number, number]>) {
    p.push(part(ball(0.035, 6), 0xffffff, { at: [x, y, z] }));
  }
  // torso leaning into the ride, shoulders, arms out for balance
  p.push(limb([0, 0.76, 0.02], [0, 1.1, -0.12], 0.155, skin));
  p.push(part(ball(1, 10), skin, { scale: [0.24, 0.13, 0.15], at: [0, 1.14, -0.13] }));
  p.push(limb([-0.2, 1.14, -0.14], [-0.44, 1.0, -0.26], 0.062, skin));
  p.push(limb([-0.44, 1.0, -0.26], [-0.62, 1.06, -0.42], 0.055, skin));
  p.push(limb([0.2, 1.14, -0.12], [0.45, 0.98, 0.02], 0.062, skin));
  p.push(limb([0.45, 0.98, 0.02], [0.66, 0.9, 0.14], 0.055, skin));
  p.push(part(ball(0.065, 8), dark, { at: [-0.66, 1.08, -0.46] }));
  p.push(part(ball(0.065, 8), dark, { at: [0.7, 0.88, 0.17] }));
  // head and a mop of hair
  p.push(part(ball(0.2, 14), skin, { at: [0, 1.42, -0.2] }));
  p.push(part(ball(1, 12), hair, { scale: [0.225, 0.19, 0.235], at: [0, 1.5, -0.17] }));
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    p.push(part(cone(0.085, 0.2, 6), hair, {
      rot: [Math.sin(a) * 0.9 + 0.2, 0, -Math.cos(a) * 0.9], at: [Math.cos(a) * 0.15, 1.6 + 0.03 * Math.sin(i * 3), -0.17 + Math.sin(a) * 0.16],
    }));
  }
  p.push(part(cone(0.08, 0.18, 6), hair, { at: [0, 1.7, -0.17] }));
  return merge(p);
}

export function surfboard(color = BOARD): THREE.BufferGeometry {
  const p: THREE.BufferGeometry[] = [];
  p.push(part(ball(1, 18), color, { scale: [0.31, 0.045, 1.02] }));
  p.push(part(box(0.06, 0.02, 1.9), 0xffffff, { at: [0, 0.038, 0] }));
  // palm decal near the tail
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    p.push(part(ball(1, 6), 0x3fae3a, { scale: [0.085, 0.012, 0.03], rot: [0, a, 0], at: [0.02 + Math.cos(a) * 0.07, 0.046, 0.6 - Math.sin(a) * 0.07] }));
  }
  p.push(part(cone(0.07, 0.2, 5), 0xe6a800, { rot: [Math.PI, 0, 0], at: [0, -0.1, 0.78] }));   // fin
  return merge(p);
}

/** Pose from sim values; angles in radians. */
export interface SurferPose {
  air: boolean; wiped: boolean; spin: number; flip: number; carve: number; grab: boolean; stun: boolean;
  foil: boolean; boost: boolean; magnet: boolean; time: number;
}

export class Surfer {
  /** placed and tilted onto the water by the view */
  readonly root = new THREE.Group();
  /** spins and flips in the air, leans with the carve */
  readonly rig = new THREE.Group();
  private body: THREE.Mesh;
  private mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  private strut: THREE.Mesh;
  private flame: THREE.Mesh;
  private ring: THREE.Mesh;

  constructor() {
    const lift = new THREE.Group();
    lift.position.y = 0.06;
    const board = new THREE.Mesh(surfboard(), this.mat);
    this.body = new THREE.Mesh(surferBody(), this.mat);
    this.body.position.y = 0.03;
    this.strut = new THREE.Mesh(merge([
      part(box(0.06, 0.45, 0.16), 0x2f6bff, { at: [0, -0.24, 0.3] }),
      part(box(0.7, 0.04, 0.2), 0x2f6bff, { at: [0, -0.46, 0.3] }),
    ]), MAT_GLOW);
    this.flame = new THREE.Mesh(merge([
      part(cone(0.2, 0.9, 8), 0xff9a1f, { rot: [Math.PI / 2, 0, 0], at: [0, 0.08, 1.45] }),
      part(cone(0.11, 0.6, 8), 0xfff06a, { rot: [Math.PI / 2, 0, 0], at: [0, 0.08, 1.3] }),
    ]), MAT_GLOW);
    this.ring = new THREE.Mesh(merge([part(torus(0.75, 0.035, 20), 0xff2f6b, { rot: [Math.PI / 2, 0, 0], at: [0, 0.5, 0] })]), MAT_GLOW);
    // soft shadow on the water under the board
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2).scale(0.42, 1, 1.1),
      new THREE.MeshBasicMaterial({ color: 0x06305a, transparent: true, opacity: 0.28, depthWrite: false }),
    );
    shadow.position.y = -0.03;
    lift.add(shadow, board, this.body, this.strut, this.flame, this.ring);
    this.rig.add(lift);
    this.root.add(this.rig);
    this.root.rotation.order = 'ZYX';
  }

  /** Pose from sim values; angles in radians. */
  pose(o: SurferPose): void {
    this.rig.rotation.y = o.air ? o.spin : 0;
    this.rig.rotation.x = o.wiped ? 1.2 : o.air ? o.flip : 0;
    this.rig.rotation.z = o.air || o.wiped ? 0 : -o.carve * 0.32;
    const crouch = o.air && o.grab ? 0.62 : 1 + Math.sin(o.time * 5) * 0.012;
    this.body.scale.y = crouch;
    this.body.rotation.y = o.air ? 0 : o.carve * 0.25;
    this.mat.color.setHex(o.stun ? 0xd9a0ff : 0xffffff);
    this.strut.visible = o.foil;
    this.flame.visible = o.boost;
    this.flame.scale.z = 1 + Math.sin(o.time * 40) * 0.15;
    this.ring.visible = o.magnet;
    this.ring.scale.setScalar(1 + Math.sin(o.time * 8) * 0.12);
  }
}
