// Item models new in the remodel (handoff/sim-spec.md section 7), code-built in
// the chunky cartoon style of props-hazards.ts / props-extras.ts. Contract: the
// header of props-base.ts (origin on the water at the item, +Y the water's
// normal, -Z the direction of travel, the player sees the +Z side first), plus
// the extra hints documented in scene/props.ts.
import * as THREE from 'three';
import { MAT, MAT_GLOW, ball, box, cone, cyl, foamRing, merge, model, part, torus } from './build';
import { HAZARDS } from './props-hazards';
import { art, cutOut } from './sprites';
import { BUBBLE_MAT } from './surfer';

type V3 = [number, number, number];
const FLAT: V3 = [Math.PI / 2, 0, 0];

// ------------------------------------------------------------------ ramp
// Wooden jump ramp on two floating barrels. rampHalfWidth is 1.8 m, so it is
// 3.6 m across. The lip (where the sim launches, at the item's s) is at z = 0;
// the ramp runs back toward the player, its foot in the water at z = +3.2.
export const RAMP_LEN = 3.2;
export const RAMP_H = 1.05;
export function ramp(): THREE.Object3D {
  const p: THREE.BufferGeometry[] = [];
  const W = 3.6;
  const ang = Math.atan2(RAMP_H, RAMP_LEN);
  const run = Math.hypot(RAMP_H, RAMP_LEN);
  const WOOD = [0xd99a56, 0xc4823f, 0xe3a964];
  const DARK = 0x6b3f1f, BEAM = 0x8a5228;
  // under-deck shadow slab, so the gaps between planks read dark
  p.push(part(box(W - 0.1, 0.06, run), DARK, { rot: [ang, 0, 0], at: [0, RAMP_H / 2 - 0.08, RAMP_LEN / 2] }));
  const n = 7;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    p.push(part(box(W, 0.09, run / n - 0.05), WOOD[i % 3]!, {
      rot: [ang, 0, 0], at: [0, RAMP_H * (1 - t) - 0.01, RAMP_LEN * t],
    }));
    // nail heads
    for (const x of [-1.5, 1.5]) p.push(part(ball(0.035, 5), 0x4a3020, { at: [x, RAMP_H * (1 - t) + 0.05, RAMP_LEN * t] }));
  }
  // side beams, raised a little like rails
  for (const s of [1, -1]) {
    p.push(part(box(0.16, 0.2, run + 0.1), BEAM, { rot: [ang, 0, 0], at: [s * (W / 2 + 0.06), RAMP_H / 2 + 0.02, RAMP_LEN / 2] }));
  }
  // painted lip: a bright kicker edge with stripes
  p.push(part(box(W + 0.3, 0.14, 0.2), 0xffd21f, { at: [0, RAMP_H + 0.02, 0.06] }));
  for (let i = 0; i < 6; i++) p.push(part(box(0.26, 0.15, 0.21), 0xe8402e, { at: [-1.6 + i * 0.64, RAMP_H + 0.025, 0.06] }));
  // chevrons pointing forward (-Z) up the middle
  for (let k = 0; k < 3; k++) {
    const t = 0.25 + k * 0.25;
    const y = RAMP_H * (1 - t) + 0.06, z = RAMP_LEN * t;
    for (const s of [1, -1]) {
      p.push(part(box(0.62, 0.03, 0.14), 0xffffff, { rot: [ang, -s * 0.6, 0], at: [s * 0.24, y + 0.02, z] }));
    }
  }
  // two barrels holding up the lip: red with white bands, lying across
  for (const s of [1, -1]) {
    const x = s * 1.05, y = 0.34, z = 0.6;
    p.push(part(cyl(0.4, 0.4, 1.25, 16), 0xe8402e, { rot: [0, 0, Math.PI / 2], at: [x, y, z] }));
    p.push(part(cyl(0.42, 0.42, 0.12, 16), 0xffffff, { rot: [0, 0, Math.PI / 2], at: [x - 0.36, y, z] }));
    p.push(part(cyl(0.42, 0.42, 0.12, 16), 0xffffff, { rot: [0, 0, Math.PI / 2], at: [x + 0.36, y, z] }));
    p.push(part(cyl(0.31, 0.31, 1.27, 14), 0xb8281c, { rot: [0, 0, Math.PI / 2], at: [x, y, z] }));
  }
  // posts under the lip
  for (const s of [1, -1]) p.push(part(box(0.14, RAMP_H, 0.14), BEAM, { at: [s * 1.7, RAMP_H / 2, 0.1] }));
  // white water round the foot and the barrels
  for (const g of foamRing(1.0)) { g.scale(2.0, 1, 0.9); g.translate(0, 0, RAMP_LEN - 0.1); p.push(g); }
  for (const g of foamRing(1.0)) { g.scale(2.1, 1, 0.8); g.translate(0, 0, 0.5); p.push(g); }
  const m = model(p, MAT);
  m.userData = { bob: 0.02 };
  return m;
}

// ------------------------------------------------------------------ light shaft
// A soft shaft of light standing over a gem or a ramp so a detour is seen from
// far away (ART_DIRECTION "Open world"). Additive, unlit, no depth writes.
const beamMat = (color: number): THREE.ShaderMaterial => new THREE.ShaderMaterial({
  uniforms: { uColor: { value: new THREE.Color(color) }, uAlpha: { value: 0.85 } },
  vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV;
    void main() { vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
  fragmentShader: `uniform vec3 uColor; uniform float uAlpha; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
    void main() {
      float face = abs(dot(normalize(vN), normalize(vV)));
      float a = pow(face, 1.5) * smoothstep(0.0, 0.08, vUv.y) * pow(1.0 - vUv.y, 1.6) * uAlpha;
      gl_FragColor = vec4(uColor * a, a);
    }`,
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
});
const BEAM_WARM = beamMat(0xffe7a0);
const BEAM_BLUE = beamMat(0x8fd8ff);
const shaft = (mat: THREE.Material, r: number, h: number) => (): THREE.Object3D => {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.4, r, h, 20, 1, true).translate(0, h / 2, 0), mat);
  m.renderOrder = 3;
  m.userData = { billboard: false };
  return m;
};
export const beam = shaft(BEAM_WARM, 1.6, 16);
export const beamGem = shaft(BEAM_BLUE, 0.9, 14);

// ------------------------------------------------------------------ wax (shield pickup)
// A wax bar inside a cyan shield bubble: picking it up gives the bubble the
// rider then carries (Surfer.pose `shield`).
export function wax(): THREE.Object3D {
  const g = new THREE.Group();
  const bar = model([
    part(box(0.56, 0.26, 0.34), 0x39d5ff, { at: [0, 0, 0] }),
    part(box(0.58, 0.09, 0.36), 0xffffff, { at: [0, 0.02, 0] }),
    part(ball(1, 10), 0xe8fbff, { scale: [0.14, 0.035, 0.11], at: [0, 0.135, 0] }),
    part(box(0.2, 0.03, 0.012), 0x1d6fa0, { at: [0, 0.02, 0.182] }),
  ], MAT);
  bar.rotation.set(0.35, 0, 0.25);
  const shell = new THREE.Mesh(new THREE.SphereGeometry(0.56, 24, 16), BUBBLE_MAT);
  shell.renderOrder = 2;
  const glint = model([
    part(ball(1, 8), 0xffffff, { scale: [0.11, 0.05, 0.02], rot: [0, 0, 0.7], at: [-0.27, 0.33, 0.37] }),
    part(ball(0.03, 6), 0xffffff, { at: [-0.12, 0.44, 0.34] }),
  ], MAT_GLOW);
  g.add(bar, shell, glint);
  g.position.y = 0.7;
  const root = new THREE.Group();
  root.add(g);
  root.userData = { spin: 1.6, bob: 0.08 };
  return root;
}

// ------------------------------------------------------------------ double (2x score pickup)
// A purple medal with a gold rim and a white X on its face, standing up to
// face the rider and turning slowly: the HUD chip reads 2X while it lasts.
export function double(): THREE.Object3D {
  const face = (r: number): [number, number, number] => [0, 0, r];
  const m = model([
    part(cyl(0.46, 0.46, 0.12, 24), 0x8a2be2, { rot: [Math.PI / 2, 0, 0] }),
    part(torus(0.46, 0.06, 24), 0xffc531),
    part(box(0.5, 0.11, 0.03), 0xffffff, { rot: [0, 0, 0.785], at: face(0.07) }),
    part(box(0.5, 0.11, 0.03), 0xffffff, { rot: [0, 0, -0.785], at: face(0.07) }),
    part(box(0.5, 0.11, 0.03), 0xffffff, { rot: [0, 0, 0.785], at: face(-0.07) }),
    part(box(0.5, 0.11, 0.03), 0xffffff, { rot: [0, 0, -0.785], at: face(-0.07) }),
  ], MAT);
  m.position.y = 0.75;
  const root = new THREE.Group();
  root.add(m);
  root.userData = { spin: 1.6, bob: 0.08 };
  return root;
}

// ------------------------------------------------------------------ leaping shark
// The shark's body for a leap (`jetski` with `leap`): grey-blue like the fin
// art, white belly, toothy grin. Built along +X (nose +X), centred on its
// middle, 2.4 m long. Before the leap the owner's fin cut-out is shown with a
// "!" over it when the shark is aimed at the rider.
const SHARK = 0x7d97b8, SHARK_DARK = 0x5d7596, BELLY = 0xf2f5f8;
function sharkBody(): THREE.BufferGeometry {
  const p: THREE.BufferGeometry[] = [];
  p.push(part(ball(1, 16), SHARK, { scale: [1.0, 0.42, 0.4], at: [0.15, 0, 0] }));
  p.push(part(ball(1, 14), BELLY, { scale: [0.9, 0.26, 0.405], at: [0.22, -0.16, 0] }));
  p.push(part(ball(1, 12), SHARK, { scale: [0.75, 0.27, 0.25], at: [-0.72, 0.03, 0] }));
  p.push(part(ball(1, 10), SHARK_DARK, { scale: [0.36, 0.12, 0.11], at: [-1.25, 0.04, 0] }));
  // tail: crescent of two lobes
  p.push(part(cone(0.16, 0.7, 6), SHARK_DARK, { scale: [1, 1, 0.35], rot: [0, 0, 0.55], at: [-1.48, 0.32, 0] }));
  p.push(part(cone(0.13, 0.5, 6), SHARK_DARK, { scale: [1, 1, 0.35], rot: [0, 0, Math.PI - 0.7], at: [-1.45, -0.2, 0] }));
  // dorsal fin, the art's silhouette: tall, swept back
  p.push(part(cone(0.3, 0.72, 6), SHARK, { scale: [1, 1, 0.3], rot: [0, 0, 0.5], at: [-0.05, 0.62, 0] }));
  p.push(part(cone(0.1, 0.25, 5), SHARK_DARK, { scale: [1, 1, 0.3], rot: [0, 0, 0.6], at: [-1.0, 0.27, 0] }));
  // pectoral fins, down and back
  for (const s of [1, -1]) {
    p.push(part(ball(1, 10), SHARK_DARK, { scale: [0.36, 0.05, 0.16], rot: [s * 0.6, 0, -0.5], at: [0.35, -0.25, s * 0.38] }));
    // eye with a white glint
    p.push(part(ball(0.07, 8), 0x14181f, { at: [0.88, 0.12, s * 0.27] }));
    p.push(part(ball(0.025, 6), 0xffffff, { at: [0.91, 0.15, s * 0.32] }));
    // gill slits
    for (let i = 0; i < 3; i++) p.push(part(box(0.02, 0.2, 0.02), SHARK_DARK, { rot: [0, 0, 0.2], at: [0.5 - i * 0.09, 0.0, s * 0.37] }));
    // grin and teeth
    p.push(part(ball(1, 10), 0x7a1f2a, { scale: [0.26, 0.07, 0.08], rot: [0, 0, -0.2], at: [0.86, -0.14, s * 0.24] }));
    for (let i = 0; i < 5; i++) {
      p.push(part(cone(0.025, 0.07, 4), 0xffffff, { rot: [Math.PI, 0, 0], at: [0.72 + i * 0.06, -0.1 + i * 0.012, s * 0.28] }));
    }
  }
  // snout
  p.push(part(ball(1, 12), SHARK, { scale: [0.3, 0.26, 0.28], at: [1.0, 0.0, 0] }));
  return merge(p);
}

/** The "!" warning: red disc, white mark, yellow rim; faces +Z (the player). */
function warning(): THREE.Mesh {
  const p: THREE.BufferGeometry[] = [];
  p.push(part(new THREE.CircleGeometry(0.42, 24), 0xffd21f, { at: [0, 0, -0.01] }));
  p.push(part(new THREE.CircleGeometry(0.35, 24), 0xff3b30));
  p.push(part(box(0.11, 0.34, 0.02), 0xffffff, { at: [0, 0.07, 0.01] }));
  p.push(part(ball(0.065, 8), 0xffffff, { scale: [1, 1, 0.3], at: [0, -0.18, 0.01] }));
  // a pointer down to the fin
  p.push(part(cone(0.14, 0.2, 3), 0xffd21f, { rot: [0, 0, Math.PI], at: [0, -0.48, -0.01] }));
  return new THREE.Mesh(merge(p), MAT_GLOW);
}

export interface LeapParts {
  fin: THREE.Object3D; mark: THREE.Object3D; path: THREE.Object3D; body: THREE.Object3D;
  splashA: THREE.Object3D; splashB: THREE.Object3D;
}

/** Leaping shark: fin + warning before the jump, full body on the arc. Pose it with leapPose(). */
export function leap(): THREE.Object3D {
  const g = new THREE.Group();
  const fin = cutOut({ art: 'fin', w: 1.3, h: 1.57, sink: 0.06, ring: 0.6 });
  const mark = warning();
  mark.position.y = 2.35;
  const path = new THREE.Group();
  const body = new THREE.Mesh(sharkBody(), MAT);
  const splash = (): THREE.Object3D => {
    const m = new THREE.Mesh(merge([
      ...foamRing(0.9),
      ...[0, 1, 2, 3, 4, 5, 6].map((i) => {
        const a = (i / 7) * Math.PI * 2;
        return part(cone(0.09, 0.6, 5), 0xffffff, { rot: [Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5], at: [Math.cos(a) * 0.6, 0.25, Math.sin(a) * 0.6] });
      }),
    ]), MAT_GLOW);
    return m;
  };
  const splashA = splash(), splashB = splash();
  path.add(body, splashA, splashB);
  g.add(fin, mark, path);
  const parts: LeapParts = { fin, mark, path, body, splashA, splashB };
  g.userData = { leap: parts };
  leapPose(g, -1, 3, false, 0);
  return g;
}

/** Height of the arc's top (m): the middle of the sim's shark band, sharkBelly 1.4 to sharkTop 2.6. */
export const LEAP_APEX = 2.0;

/**
 * Pose a leaping shark built by leap(). All in the prop's own frame.
 * - phase < 0: before the jump (use -1..0 for the warning time): the fin, turning
 *   toward the rider as phase nears 0, and the "!" over it when `aimed`.
 * - 0..1: the leap, from the fin (x = 0) to x = 2 * dx, out of the water at 0 and
 *   back in at 1; at phase 0.5 the body is head-high (LEAP_APEX) at x = dx. So
 *   with dx = leapX1 - fin x and phase = (tick - leapTick) / (2 * tickHz) the
 *   shark is where the sim tests it as the rider arrives.
 * - > 1: gone, the entry splash fades out by 1.4.
 */
export function leapPose(o: THREE.Object3D, phase: number, dx: number, aimed: boolean, time: number): void {
  const L = o.userData.leap as LeapParts | undefined;
  if (!L) return;
  const pre = phase < 0;
  L.fin.visible = pre;
  L.mark.visible = pre && aimed;
  if (pre) {
    const k = Math.min(1, Math.max(0, phase + 1));          // 0 far, 1 about to jump
    L.fin.rotation.y = (dx >= 0 ? -1 : 1) * 0.5 * k * k + Math.sin(time * 3) * 0.08;
    L.fin.position.y = -0.15 * k * k;                          // dips before it bursts out
    const pulse = 1 + 0.12 * Math.sin(time * 12);
    L.mark.scale.setScalar(pulse);
    L.mark.position.y = 2.35 + 0.08 * Math.sin(time * 6);
  }
  const span = Math.max(0.01, Math.abs(dx));
  L.path.rotation.y = dx < 0 ? Math.PI : 0;
  const inAir = phase >= 0 && phase <= 1;
  L.body.visible = inAir;
  if (inAir) {
    const x = 2 * span * phase;
    const y = -0.35 + (LEAP_APEX + 0.35) * 4 * phase * (1 - phase);
    L.body.position.set(x, y, 0);
    // nose along the arc: dy/dx of the parabola, clamped for near-vertical leaps
    const slope = ((LEAP_APEX + 0.35) * 4 * (1 - 2 * phase)) / (2 * span);
    L.body.rotation.set(0, 0, Math.max(-1.3, Math.min(1.3, Math.atan(slope))));
    // a flick of the tail as it goes
    L.body.rotation.y = Math.sin(time * 14) * 0.12;
  }
  const sa = phase >= 0 && phase < 0.35 ? 1 - phase / 0.35 : 0;
  const sb = phase > 0.85 && phase < 1.4 ? (phase < 1 ? (phase - 0.85) / 0.15 : 1 - (phase - 1) / 0.4) : 0;
  L.splashA.visible = sa > 0;
  L.splashA.scale.set(0.6 + sa * 0.6, sa, 0.6 + sa * 0.6);
  L.splashB.visible = sb > 0;
  L.splashB.position.x = 2 * span;
  L.splashB.scale.set(0.6 + sb * 0.6, sb, 0.6 + sb * 0.6);
}

// ------------------------------------------------------------------ ghosts (sub items)
// Legacy hazards inside a tube span are harmless and drawn as dark shapes
// outside the tube wall, seen through the water (sim-spec 7, 10.5).
const GHOST_COLOR = 0x0b3442;
const GHOST_MAT = new THREE.MeshBasicMaterial({ color: GHOST_COLOR, transparent: true, opacity: 0.5, depthWrite: false });
const ghostArtMats = new Map<string, THREE.MeshBasicMaterial>();
function ghostArt(name: string): THREE.MeshBasicMaterial {
  let m = ghostArtMats.get(name);
  if (!m) {
    m = new THREE.MeshBasicMaterial({ map: art(name), color: 0x1d5a6a, transparent: true, opacity: 0.55, alphaTest: 0.5, depthWrite: false, side: THREE.DoubleSide });
    ghostArtMats.set(name, m);
  }
  return m;
}
const ghostCut = (name: string, w: number, h: number, sink: number) => (): THREE.Object3D => {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.PlaneGeometry(w, h).translate(0, h * (0.5 - sink), 0), ghostArt(name)));
  g.userData = { ghost: true };
  return g;
};
const ghostModel = (build: () => THREE.Object3D) => (): THREE.Object3D => {
  const o = build();
  o.traverse((c) => { if ((c as THREE.Mesh).isMesh) (c as THREE.Mesh).material = GHOST_MAT; });
  o.userData = { ghost: true };
  return o;
};
/** Ghost builders keyed by the item id they stand for. */
export const GHOSTS: Record<string, () => THREE.Object3D> = {
  rock: ghostCut('rock', 1.75, 1.82, 0.1),
  coral: ghostCut('buoy', 1.05, 2.2, 0.08),
  kelp: ghostCut('crate', 1.3, 1.38, 0.16),
  jetski: ghostCut('fin', 1.3, 1.57, 0.06),
  ice: ghostModel(HAZARDS.ice!),
  surfer: ghostModel(HAZARDS.surfer!),
  jelly: ghostModel(HAZARDS.jelly!),
};

// ------------------------------------------------------------------ prompt
/** Tutorial prompts have no model (the HUD shows them); an empty group keeps pools uniform. */
export const prompt = (): THREE.Object3D => new THREE.Group();

/** A small loop ring decal for marking a tube mouth, should the scene want one (not an item). */
export function tubeMark(): THREE.Object3D {
  const m = model([
    part(torus(0.7, 0.09, 28), 0xffd21f, { rot: FLAT }),
    part(torus(0.7, 0.035, 28), 0xffffff, { rot: FLAT, at: [0, 0.05, 0] }),
    part(cone(0.18, 0.32, 3), 0xffd21f, { rot: [Math.PI / 2, 0, -Math.PI / 2], at: [0.7, 0.02, 0] }),
  ], MAT_GLOW);
  m.userData = { spin: 1.2 };
  return m;
}
