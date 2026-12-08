// The surfer and board, built from painted primitives. Origin is on the water
// under the middle of the board; +Y is the water's normal; the nose points
// down -Z (the direction of travel).
import * as THREE from 'three';
import { MAT_GLOW, ball, box, cone, limb, merge, part, torus } from './build';
import { decal } from './sprites';

// Colours from the owner's character sheet.
const SKIN = 0xdf8f55;
const SKIN_DARK = 0xc9753f;
const HAIR = 0x6b3216;
const HAIR_LIGHT = 0x8f4a22;
const SHORTS = 0xf47a1c;
const SHORTS_DARK = 0xe2600f;
const PETAL = 0xffe6bd;
const BEAD = 0x4a2412;
const BAND = 0x6a5a22;
const BOARD = 0xffd21f;

/** A five-petal hibiscus lying on a surface whose outward direction is (nx, ny, nz). */
function flower(p: THREE.BufferGeometry[], at: [number, number, number], n: [number, number, number], r: number): void {
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...n).normalize());
  const e = new THREE.Euler();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3;
    const v = new THREE.Vector3(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, 0).applyQuaternion(q);
    e.setFromQuaternion(q);
    p.push(part(ball(1, 6), PETAL, { scale: [r * 0.52, r * 0.52, r * 0.2], rot: [e.x, e.y, e.z], at: [at[0] + v.x, at[1] + v.y, at[2] + v.z] }));
  }
  p.push(part(ball(r * 0.24, 5), SHORTS, { at: [at[0] + n[0] * r * 0.18, at[1] + n[1] * r * 0.18, at[2] + n[2] * r * 0.18] }));
}

export function surferBody(skin = SKIN, shorts = SHORTS, hair = HAIR): THREE.BufferGeometry {
  const p: THREE.BufferGeometry[] = [];
  const own = skin === SKIN;
  const dark = own ? SKIN_DARK : skin;
  const hair2 = hair === HAIR ? HAIR_LIGHT : hair;
  const hem = shorts === SHORTS ? SHORTS_DARK : shorts;
  // feet across the board, front foot toward the nose
  p.push(part(ball(1, 8), dark, { scale: [0.14, 0.055, 0.085], at: [0.03, 0.05, -0.34] }));
  p.push(part(ball(1, 8), dark, { scale: [0.14, 0.055, 0.085], at: [0.03, 0.05, 0.38] }));
  // legs, knees bent
  p.push(limb([0, 0.08, -0.34], [0.1, 0.4, -0.3], 0.078, skin));
  p.push(limb([0, 0.08, 0.38], [0.1, 0.38, 0.32], 0.078, skin));
  p.push(limb([0.1, 0.4, -0.3], [0, 0.66, -0.1], 0.1, skin));
  p.push(limb([0.1, 0.38, 0.32], [0, 0.66, 0.14], 0.1, skin));
  // long orange board shorts: seat, two legs, darker waistband and hems
  p.push(part(ball(1, 12), shorts, { scale: [0.215, 0.18, 0.245], at: [0, 0.68, 0.02] }));
  p.push(limb([0.085, 0.44, -0.27], [0, 0.66, -0.1], 0.128, shorts));
  p.push(limb([0.085, 0.42, 0.29], [0, 0.66, 0.14], 0.128, shorts));
  p.push(part(torus(0.118, 0.022, 12), hem, { rot: [Math.PI / 2 - 0.5, 0, 0.3], at: [0.092, 0.415, -0.285] }));
  p.push(part(torus(0.118, 0.022, 12), hem, { rot: [Math.PI / 2 + 0.5, 0, 0.3], at: [0.092, 0.395, 0.305] }));
  p.push(part(torus(0.175, 0.03, 14), hem, { rot: [Math.PI / 2 + 0.2, 0, 0], scale: [1, 1.15, 1], at: [0, 0.815, 0.0] }));
  // cream hibiscus print, mostly where the camera sees it (the back, +Z, and the sides)
  flower(p, [-0.1, 0.7, 0.245], [-0.3, 0.1, 1], 0.075);
  flower(p, [0.13, 0.64, 0.24], [0.4, 0, 1], 0.065);
  flower(p, [0.02, 0.52, 0.4], [0.1, -0.2, 1], 0.07);
  flower(p, [-0.205, 0.68, 0.06], [-1, 0.1, 0.2], 0.07);
  flower(p, [0.21, 0.7, 0.0], [1, 0.1, 0], 0.07);
  flower(p, [0.19, 0.52, -0.2], [1, 0, -0.3], 0.065);
  flower(p, [-0.03, 0.56, -0.2], [-1, 0, -0.2], 0.06);
  flower(p, [0.2, 0.5, 0.27], [1, 0, 0.3], 0.06);
  // torso leaning into the ride, shoulders, arms out for balance
  p.push(limb([0, 0.78, 0.02], [0, 1.1, -0.12], 0.155, skin));
  p.push(part(ball(1, 10), skin, { scale: [0.25, 0.135, 0.155], at: [0, 1.14, -0.13] }));
  p.push(limb([-0.2, 1.14, -0.14], [-0.44, 1.0, -0.26], 0.064, skin));
  p.push(limb([-0.44, 1.0, -0.26], [-0.62, 1.06, -0.42], 0.056, skin));
  p.push(limb([0.2, 1.14, -0.12], [0.45, 0.98, 0.02], 0.064, skin));
  p.push(limb([0.45, 0.98, 0.02], [0.66, 0.9, 0.14], 0.056, skin));
  p.push(part(ball(0.068, 8), dark, { at: [-0.66, 1.08, -0.46] }));
  p.push(part(ball(0.068, 8), dark, { at: [0.7, 0.88, 0.17] }));
  if (own) {
    // woven wristbands and a bead necklace
    p.push(part(torus(0.058, 0.02, 10), BAND, { rot: [0.6, 0.8, 0], at: [-0.585, 1.05, -0.39] }));
    p.push(part(torus(0.058, 0.02, 10), BAND, { rot: [0.5, -1.0, 0.3], at: [0.62, 0.915, 0.115] }));
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      p.push(part(ball(0.026, 5), BEAD, { at: [Math.cos(a) * 0.125, 1.245 - 0.035 * Math.sin(a), -0.155 - Math.sin(a) * 0.115] }));
    }
  }
  // neck, head, ears
  p.push(limb([0, 1.2, -0.15], [0, 1.32, -0.19], 0.07, skin));
  p.push(part(ball(0.215, 14), skin, { at: [0, 1.44, -0.2] }));
  p.push(part(ball(0.055, 6), dark, { at: [-0.21, 1.42, -0.19] }));
  p.push(part(ball(0.055, 6), dark, { at: [0.21, 1.42, -0.19] }));
  // a big tousled mop: a mass of hair with chunky locks flicking out and up
  p.push(part(ball(1, 12), hair, { scale: [0.27, 0.225, 0.275], at: [0, 1.54, -0.165] }));
  p.push(part(ball(1, 10), hair, { scale: [0.23, 0.17, 0.14], at: [0, 1.42, -0.01] }));   // down the back of the head
  const r = (i: number): number => Math.sin(i * 12.9898) * 0.5 + 0.5;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + r(i) * 0.3;
    const up = 0.25 + 0.75 * r(i + 40);               // 0 = sideways lock, 1 = on top
    const rad = 0.24 * Math.cos(up * 1.25);
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad * 1.05;
    p.push(part(cone(0.135, 0.2 + 0.07 * r(i + 9), 6), i % 3 ? hair : hair2, {
      rot: [Math.sin(a) * (1.25 - up * 0.8) + 0.15, 0, -Math.cos(a) * (1.25 - up * 0.8)],
      at: [x, 1.53 + 0.15 * up, -0.165 + z],
    }));
  }
  return merge(p);
}

/** The board's body; its deck is the painted board art (see Surfer). */
export function surfboard(color = BOARD): THREE.BufferGeometry {
  const p: THREE.BufferGeometry[] = [];
  p.push(part(ball(1, 18), color, { scale: [0.3, 0.04, 1.0] }));
  p.push(part(cone(0.07, 0.2, 5), 0xe6a800, { rot: [Math.PI, 0, 0], at: [0, -0.1, 0.78] }));   // fin
  return merge(p);
}
/** Deck size in metres, from the board art's proportions (230 x 768). */
const DECK_LEN = 2.06;
const DECK_W = DECK_LEN * (230 / 768);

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
    const deck = decal('board', DECK_W, DECK_LEN);
    deck.position.y = 0.043;
    lift.add(shadow, board, deck, this.body, this.strut, this.flame, this.ring);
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
