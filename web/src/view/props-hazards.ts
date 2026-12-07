// Hazards: rock, coral, kelp, jelly, ice, jetski, surfer. See the contract in props.ts.
// Chunky cartoon forms, 2-4 colours each, lighter tops and darker bases, warm or
// icy colours that stand out against turquoise water. Faceted props (rock, ice)
// are a Group of the faceted body plus a smooth foam ring; the rest are one mesh.
import * as THREE from 'three';
import { MAT, MAT_FLAT, box, cone, foamRing, model, part, rockGeo } from './build';

type V3 = [number, number, number];
const UP = new THREE.Vector3(0, 1, 0);
/** Low-segment unit sphere (about 2*w*(h-1) triangles). */
const lb = (w = 6, h = 4): THREE.BufferGeometry => new THREE.SphereGeometry(1, w, h);

/** Cheap tapered stalk from a to b (6-sided cylinder, ~24 triangles). */
function stalk(a: V3, b: V3, r0: number, r1: number, color: number, seg = 6): THREE.BufferGeometry {
  const va = new THREE.Vector3(...a);
  const vb = new THREE.Vector3(...b);
  const g = new THREE.CylinderGeometry(r1, r0, va.distanceTo(vb), seg, 1);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, vb.clone().sub(va).normalize()));
  const m = va.add(vb).multiplyScalar(0.5);
  return part(g, color, { at: [m.x, m.y, m.z] });
}

/** Faceted body plus a smooth foam ring: two meshes, two draw calls. */
function faceted(body: THREE.BufferGeometry[], foam: number): THREE.Object3D {
  const g = new THREE.Group();
  g.add(model(body, MAT_FLAT), model(foamRing(foam), MAT));
  return g;
}

// --- rock: wave-worn reef rock, wet dark base, sun-warmed top, mossy waterline
function rock(): THREE.Object3D {
  const p: THREE.BufferGeometry[] = [];
  const WET = 0x3a2a22, MID = 0x8a5a3a, WARM = 0xa8724a, TOP = 0xd09a66, MOSS = 0x3f7f3a;
  p.push(part(rockGeo(1), WET, { scale: [0.86, 0.3, 0.72], at: [0, 0.1, 0], rot: [0, 0.4, 0] }));
  p.push(part(rockGeo(1), MID, { scale: [0.68, 0.82, 0.6], at: [-0.16, 0.66, 0], rot: [0.2, 0.7, 0.1] }));
  p.push(part(rockGeo(1), WARM, { scale: [0.46, 0.58, 0.46], at: [0.44, 0.46, 0.08], rot: [0.5, 0.2, 0.3] }));
  p.push(part(rockGeo(1), TOP, { scale: [0.5, 0.32, 0.44], at: [-0.2, 1.22, -0.02], rot: [0.3, 1.1, 0] }));
  // a jagged crown so it reads as "hard, avoid"
  p.push(part(cone(0.26, 0.6, 5), TOP, { at: [-0.34, 1.52, 0], rot: [0, 0, 0.25] }));
  p.push(part(cone(0.18, 0.45, 5), TOP, { at: [0.48, 0.98, 0.04], rot: [0, 0, -0.35] }));
  // wet sheen band and moss at the waterline
  p.push(part(rockGeo(1), WET, { scale: [0.68, 0.22, 0.6], at: [-0.1, 0.3, 0.06], rot: [0, 1.2, 0] }));
  for (const [x, z, s] of [[-0.55, 0.32, 0.2], [0.2, 0.5, 0.17], [0.7, 0.05, 0.14], [-0.3, -0.45, 0.18]] as V3[]) {
    p.push(part(lb(6, 4), MOSS, { scale: [s, 0.07, s * 0.8], at: [x, 0.26, z] }));
  }
  return faceted(p, 0.95);
}

// --- coral: orange brain-coral dome plus a red staghorn branch, pink tips
function coral(): THREE.Object3D {
  const p: THREE.BufferGeometry[] = [];
  const BASE = 0x9a3440, DOME = 0xff7a3d, GROOVE = 0xd2452a, BR = 0xff3f5e, TIP = 0xffa3c4;
  p.push(part(lb(10, 6), BASE, { scale: [0.86, 0.24, 0.7], at: [0, 0.06, 0] }));
  // brain dome with ridges that follow its curve
  const dc: V3 = [-0.28, 0.2, 0.1];
  const dr: V3 = [0.58, 0.56, 0.54];
  p.push(part(lb(12, 8), DOME, { scale: dr, at: dc }));
  for (const t of [0.3, 0.58, 0.82]) {
    const k = Math.sqrt(1 - t * t);
    p.push(part(new THREE.TorusGeometry(1, 0.05, 4, 14), GROOVE, {
      rot: [Math.PI / 2, 0, 0], scale: [dr[0] * k, dr[2] * k, 1], at: [dc[0], dc[1] + dr[1] * t, dc[2]],
    }));
  }
  p.push(part(lb(8, 5), 0xffb27a, { scale: [0.16, 0.08, 0.16], at: [dc[0], dc[1] + dr[1] - 0.02, dc[2]] }));
  // staghorn branches (the spiky silhouette)
  const tips: V3[] = [];
  const branch = (a: V3, b: V3, r0: number, r1: number, tip = true): void => {
    p.push(stalk(a, b, r0, r1, BR));
    if (tip) tips.push(b);
  };
  branch([0.38, 0.05, -0.05], [0.42, 0.72, 0], 0.17, 0.12, false);
  branch([0.42, 0.72, 0], [0.22, 1.3, -0.05], 0.12, 0.08);
  branch([0.42, 0.72, 0], [0.8, 1.08, 0.05], 0.11, 0.08);
  branch([0.42, 0.72, 0], [0.52, 1.48, 0.12], 0.11, 0.08);
  branch([0.42, 0.45, 0], [0.85, 0.62, -0.1], 0.1, 0.07);
  branch([0.42, 0.45, 0.05], [0.44, 0.88, 0.42], 0.09, 0.07);
  branch([-0.55, 0.3, -0.25], [-0.8, 1.0, -0.3], 0.1, 0.07);
  branch([-0.66, 0.58, -0.27], [-0.92, 0.78, -0.12], 0.07, 0.06);
  for (const t of tips) p.push(part(lb(6, 4), TIP, { scale: 0.1, at: t }));
  // little pink tube corals at the front edge
  for (const [x, z, h] of [[-0.02, 0.58, 0.3], [0.2, 0.5, 0.22], [-0.72, 0.35, 0.26]] as V3[]) {
    p.push(stalk([x, 0.05, z], [x, 0.05 + h, z], 0.07, 0.085, 0xff6f91));
    p.push(part(lb(6, 3), TIP, { scale: [0.085, 0.04, 0.085], at: [x, 0.05 + h, z] }));
  }
  p.push(...foamRing(0.95));
  return model(p, MAT);
}

// --- kelp: a soft clump of tall green fronds turning amber, with gas floats
function kelp(): THREE.Object3D {
  const p: THREE.BufferGeometry[] = [];
  const STEM = 0x2f7d2c, LEAF = 0x3fae3e, LEAF_DARK = 0x23793a, TIP = 0x8ea83a, FLOAT = 0xb8642a;
  p.push(part(lb(10, 5), 0x1f5a2a, { scale: [0.75, 0.2, 0.6], at: [0, 0.04, 0] }));
  const fronds: Array<[number, number, number, number]> = [ // base x, base z, lean angle, height
    [0, 0, 0.05, 1.75], [-0.38, 0.1, -0.5, 1.45], [0.38, 0.05, 0.5, 1.5], [-0.18, -0.25, -0.15, 1.6], [0.2, 0.3, 0.2, 1.25],
  ];
  fronds.forEach(([bx, bz, lean, h], i) => {
    let prev: V3 = [bx, 0.05, bz];
    const n = 3;
    for (let k = 1; k <= n; k++) {
      const t = k / n;
      const cur: V3 = [bx + Math.sin(lean) * h * 0.6 * t * t + 0.06 * Math.sin(i + k * 2), 0.05 + h * t, bz + 0.05 * Math.cos(i * 1.7 + k)];
      p.push(stalk(prev, cur, 0.06 - 0.012 * k, 0.05 - 0.012 * k, STEM, 5));
      if (k < n) {
        // broad blade off the stalk, alternating sides, with a float at its root
        const side = (k + i) % 2 ? 1 : -1;
        const ang = lean * 0.6 + side * 0.75;
        p.push(part(lb(7, 5), (k + i) % 2 ? LEAF : LEAF_DARK, {
          scale: [0.15, 0.4, 0.06], rot: [0, 0.5 * i, -ang],
          at: [cur[0] + Math.sin(ang) * 0.3, cur[1] - 0.02 + Math.cos(ang) * 0.24, cur[2]],
        }));
        p.push(part(lb(5, 4), FLOAT, { scale: 0.085, at: cur }));
      }
      prev = cur;
    }
    // broad olive-amber top blade
    p.push(part(lb(8, 5), TIP, { scale: [0.22, 0.38, 0.07], rot: [0, 0.4 * i, -lean * 0.8 + (i % 2 ? 0.35 : -0.35)], at: [prev[0] + Math.sin(lean) * 0.22, prev[1] + 0.26, prev[2]] }));
  });
  // fronds lying on the water
  for (const [x, z, a] of [[0.6, 0.5, 0.6], [-0.62, 0.45, -0.5]] as V3[]) {
    p.push(part(lb(7, 4), LEAF_DARK, { scale: [0.14, 0.04, 0.4], rot: [0, a, 0], at: [x, 0.05, z] }));
  }
  p.push(...foamRing(0.92));
  const m = model(p, MAT);
  m.userData = { bob: 0.03 };
  return m;
}

// --- jelly: hovers above the wave; origin is its centre, no foam
function jelly(): THREE.Object3D {
  const p: THREE.BufferGeometry[] = [];
  const BELL = 0xc54bff, BELL_LIGHT = 0xe9a2ff, RIM = 0x8f2fd0, TENT = 0xff6fc8, ARM = 0xff9ad8;
  const top = 0.2;
  p.push(part(new THREE.SphereGeometry(1, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2), BELL, { scale: [0.8, 0.62, 0.8], at: [0, top, 0] }));
  p.push(part(lb(10, 6), BELL_LIGHT, { scale: [0.42, 0.3, 0.42], at: [0, top + 0.36, 0] }));
  p.push(part(lb(16, 4), RIM, { scale: [0.74, 0.1, 0.74], at: [0, top, 0] }));
  // scalloped rim and spots
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    p.push(part(lb(6, 4), BELL, { scale: [0.16, 0.11, 0.16], at: [Math.cos(a) * 0.76, top - 0.02, Math.sin(a) * 0.76] }));
  }
  for (const [a, h] of [[0.4, 0.55], [2.2, 0.45], [3.8, 0.6], [5.2, 0.5], [1.3, 0.35]] as Array<[number, number]>) {
    const r = 0.8 * Math.cos(Math.asin(h));
    p.push(part(lb(6, 3), BELL_LIGHT, { scale: [0.1, 0.05, 0.1], at: [Math.cos(a) * r, top + 0.62 * h, Math.sin(a) * r] }));
  }
  // stinging tentacles round the rim, wavy and tapering
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2;
    let prev: V3 = [Math.cos(a) * 0.6, top - 0.05, Math.sin(a) * 0.6];
    for (let k = 1; k <= 3; k++) {
      const w = 0.1 * Math.sin(i * 1.3 + k * 1.9);
      const cur: V3 = [Math.cos(a) * (0.6 - 0.06 * k) + w, top - 0.05 - 0.3 * k, Math.sin(a) * (0.6 - 0.06 * k) - w];
      p.push(stalk(prev, cur, 0.065 - 0.012 * k, 0.055 - 0.012 * k, TENT, 5));
      prev = cur;
    }
  }
  // four frilly oral arms in the middle
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    for (let k = 0; k < 4; k++) {
      const r = 0.15 + 0.05 * Math.sin(k * 1.7 + i);
      p.push(part(lb(6, 4), k % 2 ? ARM : TENT, {
        scale: [0.13 - k * 0.015, 0.14, 0.13 - k * 0.015], at: [Math.cos(a) * r, top - 0.1 - k * 0.2, Math.sin(a) * r],
      }));
    }
  }
  const m = model(p, MAT);
  m.userData = { bob: 0.12, spin: 0.4 };
  return m;
}

// --- ice: angular bergy bit, white tops, blue facets, deep blue base
function ice(): THREE.Object3D {
  const p: THREE.BufferGeometry[] = [];
  const WHITE = 0xf6fcff, PALE = 0xcfeeff, BLUE = 0x7cc6f0, DEEP = 0x3f8fd0;
  const ico = (): THREE.BufferGeometry => new THREE.IcosahedronGeometry(1, 0);
  p.push(part(ico(), DEEP, { scale: [0.85, 0.26, 0.72], at: [0, 0.08, 0], rot: [0, 0.3, 0] }));
  p.push(part(ico(), WHITE, { scale: [0.55, 0.78, 0.5], at: [-0.2, 0.62, 0], rot: [0.1, 0.5, 0.05] }));
  p.push(part(cone(0.36, 0.9, 4), WHITE, { at: [-0.3, 1.38, -0.02], rot: [0, 0.3, 0.12] }));
  p.push(part(ico(), PALE, { scale: [0.42, 0.48, 0.42], at: [0.45, 0.38, 0.05], rot: [0.4, 0.2, 0.2] }));
  p.push(part(cone(0.22, 0.62, 4), WHITE, { at: [0.5, 0.92, 0.0], rot: [0.1, 0.8, -0.28] }));
  // blue facets: slabs set into the faces that the player sees
  p.push(part(new THREE.OctahedronGeometry(1, 0), BLUE, { scale: [0.3, 0.5, 0.12], at: [-0.12, 0.55, 0.42], rot: [-0.2, 0.3, 0.2] }));
  p.push(part(new THREE.OctahedronGeometry(1, 0), BLUE, { scale: [0.22, 0.32, 0.1], at: [0.48, 0.36, 0.38], rot: [-0.2, -0.4, -0.3] }));
  p.push(part(new THREE.OctahedronGeometry(1, 0), BLUE, { scale: [0.1, 0.45, 0.3], at: [-0.68, 0.55, 0.05], rot: [0, 0, 0.25] }));
  p.push(part(new THREE.OctahedronGeometry(1, 0), PALE, { scale: [0.24, 0.12, 0.2], at: [-0.25, 1.05, 0.3], rot: [0.3, 0.6, 0] }));
  // floating chips
  p.push(part(ico(), PALE, { scale: [0.16, 0.1, 0.14], at: [0.72, 0.06, 0.55], rot: [0.3, 0.5, 0] }));
  p.push(part(ico(), WHITE, { scale: [0.12, 0.08, 0.12], at: [-0.78, 0.05, 0.48], rot: [0.5, 0.1, 0.2] }));
  return faceted(p, 0.95);
}

// --- jetski: red/white jet ski with a rider, crossing the wave (long axis X, nose +X)
function jetski(): THREE.Object3D {
  const p: THREE.BufferGeometry[] = [];
  const RED = 0xe63946, RED_DARK = 0xa51f2e, WHITE = 0xffffff, SEAT = 0x2a2d3a;
  const SUIT = 0x24304d, VEST = 0xff7b1c, SKIN = 0xc8794a;
  // hull
  p.push(part(lb(12, 6), RED_DARK, { scale: [0.86, 0.17, 0.4], at: [0, 0.08, 0] }));
  p.push(part(lb(14, 8), RED, { scale: [0.88, 0.2, 0.38], at: [0.02, 0.18, 0] }));
  p.push(part(lb(14, 3), WHITE, { scale: [0.9, 0.04, 0.39], at: [0.02, 0.2, 0] }));     // side stripe
  p.push(part(cone(0.3, 0.45, 10), RED, { rot: [0, 0, -Math.PI / 2], scale: [1, 1, 1.15], at: [0.86, 0.18, 0] }));
  p.push(part(lb(12, 6), WHITE, { scale: [0.72, 0.12, 0.33], at: [-0.02, 0.32, 0] }));  // deck
  p.push(part(lb(10, 6), RED, { scale: [0.36, 0.2, 0.3], at: [0.48, 0.38, 0] }));       // hood
  p.push(part(box(0.06, 0.1, 0.42), SEAT, { at: [0.66, 0.42, 0], rot: [0, 0, 0.5] }));  // windscreen strip
  p.push(part(new THREE.CapsuleGeometry(0.13, 0.42, 2, 8), SEAT, { rot: [0, 0, Math.PI / 2], at: [-0.28, 0.42, 0] }));
  // handlebar
  p.push(stalk([0.42, 0.45, 0], [0.32, 0.78, 0], 0.035, 0.035, SEAT));
  p.push(stalk([0.32, 0.78, -0.27], [0.32, 0.78, 0.27], 0.03, 0.03, SEAT));
  // rider, seated, leaning into the bars
  for (const s of [1, -1]) {
    p.push(stalk([-0.3, 0.6, 0.12 * s], [0.06, 0.7, 0.2 * s], 0.09, 0.08, SUIT));        // thigh
    p.push(stalk([0.06, 0.7, 0.2 * s], [-0.02, 0.36, 0.24 * s], 0.075, 0.065, SUIT));     // shin
    p.push(part(lb(6, 4), SEAT, { scale: [0.12, 0.05, 0.07], at: [0.02, 0.35, 0.25 * s] }));
    p.push(stalk([-0.12, 1.1, 0.2 * s], [0.12, 0.88, 0.26 * s], 0.06, 0.055, SUIT));      // upper arm
    p.push(stalk([0.12, 0.88, 0.26 * s], [0.32, 0.8, 0.25 * s], 0.055, 0.05, SKIN));      // forearm
    p.push(part(lb(6, 4), SKIN, { scale: 0.06, at: [0.33, 0.79, 0.25 * s] }));
  }
  p.push(part(lb(8, 5), SUIT, { scale: [0.2, 0.15, 0.2], at: [-0.32, 0.62, 0] }));
  p.push(stalk([-0.3, 0.66, 0], [-0.12, 1.1, 0], 0.17, 0.18, VEST, 8));
  p.push(part(lb(8, 5), VEST, { scale: [0.17, 0.12, 0.24], at: [-0.12, 1.12, 0] }));
  p.push(part(lb(10, 7), SKIN, { scale: 0.16, at: [-0.02, 1.34, 0] }));
  p.push(part(new THREE.SphereGeometry(0.18, 10, 4, 0, Math.PI * 2, 0, Math.PI * 0.55), WHITE, { at: [-0.04, 1.36, 0], rot: [0, 0, 0.25] }));
  p.push(part(box(0.06, 0.06, 0.3), RED, { at: [0.12, 1.36, 0] }));                       // goggle band
  // rooster-tail spray behind (-X) and foam around
  for (const [x, y, z, s] of [[-0.95, 0.12, 0, 0.26], [-1.15, 0.28, 0.05, 0.22], [-1.32, 0.42, -0.03, 0.18], [-1.05, 0.1, 0.28, 0.16], [-1.05, 0.1, -0.28, 0.16]] as Array<[number, number, number, number]>) {
    p.push(part(lb(7, 5), WHITE, { scale: [s * 1.2, s, s], at: [x, y, z] }));
  }
  p.push(...foamRing(0.95));
  const m = model(p, MAT);
  m.userData = { bob: 0.04 };
  return m;
}

// --- surfer: a rival surfer crossing the wave (board along X, nose +X), facing
// the player: dark purple rash vest, violet shorts, hot-pink board, hair in a bun.
function surfer(): THREE.Object3D {
  const p: THREE.BufferGeometry[] = [];
  const SKIN = 0xa8643c, SKIN_DARK = 0x8e5230, VEST = 0x4b2596, SHORTS = 0x8a3ff0, HAIR = 0x1d1420;
  const BOARD = 0xff4fa0, RAIL = 0xc92c78;
  // board
  p.push(part(lb(16, 5), RAIL, { scale: [1.0, 0.05, 0.31], at: [0, 0.0, 0] }));
  p.push(part(lb(16, 5), BOARD, { scale: [0.97, 0.045, 0.29], at: [0, 0.025, 0] }));
  p.push(part(box(1.75, 0.02, 0.06), 0xffffff, { at: [0, 0.07, 0] }));
  p.push(part(cone(0.07, 0.2, 4), RAIL, { rot: [Math.PI, 0, 0], at: [-0.78, -0.1, 0] }));
  // legs: feet across the board, knees bent
  for (const s of [1, -1]) {
    p.push(part(lb(6, 4), SKIN_DARK, { scale: [0.08, 0.05, 0.13], at: [0.36 * s, 0.09, 0] }));
    p.push(stalk([0.36 * s, 0.1, 0], [0.3 * s, 0.42, 0.12], 0.07, 0.08, SKIN));
    p.push(stalk([0.3 * s, 0.42, 0.12], [0.1 * s, 0.68, 0], 0.11, 0.12, SHORTS, 8));
  }
  p.push(part(lb(10, 6), SHORTS, { scale: [0.24, 0.17, 0.19], at: [0, 0.7, 0] }));
  // torso in a rash vest, arms out for balance
  p.push(stalk([0, 0.74, 0], [0, 1.12, -0.06], 0.16, 0.17, VEST, 8));
  p.push(part(lb(10, 6), VEST, { scale: [0.25, 0.13, 0.16], at: [0, 1.15, -0.06] }));
  p.push(part(box(0.3, 0.05, 0.02), 0xff9ad8, { at: [0, 0.98, 0.115], rot: [-0.16, 0, 0] })); // chest stripe
  for (const s of [1, -1]) {
    p.push(stalk([0.2 * s, 1.15, -0.06], [0.44 * s, 1.0, 0.06], 0.065, 0.06, SKIN));
    p.push(stalk([0.44 * s, 1.0, 0.06], [0.66 * s, 1.08 - 0.08 * s, 0.12], 0.058, 0.052, SKIN));
    p.push(part(lb(6, 4), SKIN_DARK, { scale: 0.065, at: [0.68 * s, 1.08 - 0.08 * s, 0.13] }));
  }
  // head, shades, hair with a big bun
  p.push(part(lb(10, 7), SKIN, { scale: 0.2, at: [0, 1.42, -0.02] }));
  p.push(part(lb(10, 6), HAIR, { scale: [0.215, 0.17, 0.22], at: [0, 1.5, -0.06] }));
  p.push(part(lb(8, 5), HAIR, { scale: 0.13, at: [0, 1.66, -0.16] }));
  p.push(part(box(0.3, 0.07, 0.05), 0x14121c, { at: [0, 1.44, 0.17] }));
  for (const g of p) g.translate(0, 0.07, 0); // planing on top of the foam
  // spray off the tail and white water round the board
  for (const [x, y, z, s] of [[-0.95, 0.08, 0, 0.22], [-1.1, 0.2, 0.12, 0.15], [-1.1, 0.2, -0.12, 0.15]] as Array<[number, number, number, number]>) {
    p.push(part(lb(7, 5), 0xffffff, { scale: [s * 1.3, s * 0.7, s], at: [x, y, z] }));
  }
  p.push(...foamRing(0.85));
  const m = model(p, MAT);
  m.userData = { bob: 0.04 };
  return m;
}

export const HAZARDS: Record<string, () => THREE.Object3D> = { rock, coral, kelp, jelly, ice, jetski, surfer };
