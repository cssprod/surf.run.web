// Procedural cartoon models: the hero surfer and boards, every gameplay item,
// and the distant set pieces for each biome. Built from primitives once at
// start-up; the view pools and reuses them (zero allocation during a run).
//
// Conventions: 1 unit = 1 m. Items have their pivot on the water surface at
// the centre of their hit width, +Y out of the water (toward the tube centre),
// +X across the wall (the direction of theta), -Z forward along the track.
// Hit widths follow docs/ART_DIRECTION.md section 2.
import * as THREE from 'three';
import { canvasTex, hash, lumpy, merge, outlineMat, part, placed, toon } from './toon';

const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
const SPH = new THREE.SphereGeometry(1, 20, 14);
const SPH_LO = new THREE.SphereGeometry(1, 12, 8);
const PUFF = new THREE.IcosahedronGeometry(1, 1);

/** Capsule from a to b (radius r), with outline. */
function limb(parent: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, r: number, mat: THREE.Material, ol = 0.018): THREE.Mesh {
  const len = Math.max(0.001, a.distanceTo(b));
  const geo = new THREE.CapsuleGeometry(r, len, 6, 12);
  const m = part(parent, geo, mat, ol);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize());
  return m;
}

/** A ring of white foam puffs lying on the water, radius r. */
export function foamRing(r: number, n: number, puff: number, seed = 1): THREE.BufferGeometry {
  const list: THREE.BufferGeometry[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + hash(seed + i) * 0.3;
    const s = puff * (0.75 + 0.5 * hash(seed * 7 + i));
    list.push(placed(PUFF, Math.cos(a) * r, s * 0.25, Math.sin(a) * r, s, s * 0.6, s));
  }
  return merge(list);
}
const FOAM_MAT = toon(0xffffff);

// ---------------------------------------------------------------------------
// Hero surfer

/** Orange board-shorts print with white hibiscus flowers (the reference frame). */
export const HIBISCUS = canvasTex(256, 256, (g) => {
  g.fillStyle = '#ff6a1a';
  g.fillRect(0, 0, 256, 256);
  const flower = (x: number, y: number, s: number): void => {
    g.fillStyle = '#fff4e8';
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      g.beginPath();
      g.ellipse(x + Math.cos(a) * s * 0.55, y + Math.sin(a) * s * 0.55, s * 0.5, s * 0.32, a, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#ffcf3a';
    g.beginPath();
    g.arc(x, y, s * 0.18, 0, Math.PI * 2);
    g.fill();
  };
  for (let i = 0; i < 9; i++) flower((i * 97) % 256, (i * 61 + 30) % 256, 22 + (i % 3) * 6);
});

export interface Figure {
  root: THREE.Group;
  upper: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  elbowL: THREE.Group;
  elbowR: THREE.Group;
  head: THREE.Group;
}

export interface FigureStyle {
  skin: number;
  hair: number;
  /** shorts colour or texture */
  shorts: number | THREE.Texture;
  /** optional top (vest, jacket); bare chest if null */
  top: number | null;
  afro?: boolean;
  helmet?: number;
}

/** Cartoon person standing sideways on a board (feet along z), back to +z. */
export function figure(st: FigureStyle): Figure {
  const root = new THREE.Group();
  const skin = toon(st.skin);
  const shortsMat = typeof st.shorts === 'number' ? toon(st.shorts) : toon(0xffffff, { map: st.shorts });
  const topMat = st.top !== null ? toon(st.top) : skin;
  const hairMat = toon(st.hair);
  const dark = toon(0x1a1a2a);

  // legs: front foot forward (-z), knees bent out toward +x
  for (const [foot, knee, hip] of [
    [V(0.02, 0.11, -0.32), V(0.13, 0.36, -0.24), V(0.02, 0.62, -0.09)],
    [V(-0.02, 0.11, 0.34), V(0.11, 0.35, 0.24), V(0.02, 0.62, 0.1)],
  ] as const) {
    limb(root, foot, knee, 0.07, skin);
    limb(root, knee, hip, 0.085, skin);
    limb(root, knee.clone().lerp(hip, 0.35), hip, 0.105, shortsMat);
    const f = part(root, SPH_LO, skin, 0.015);
    f.scale.set(0.08, 0.05, 0.13);
    f.position.copy(foot).add(V(0, -0.01, 0));
  }
  const pelvis = part(root, new THREE.CapsuleGeometry(0.15, 0.12, 6, 14), shortsMat, 0.02);
  pelvis.position.set(0.02, 0.66, 0.01);

  // upper body, posable around the hips
  const upper = new THREE.Group();
  upper.position.set(0.02, 0.66, 0.01);
  root.add(upper);
  const torso = part(upper, new THREE.CapsuleGeometry(0.16, 0.26, 6, 16), topMat, 0.02);
  torso.position.set(0, 0.2, 0);
  torso.scale.set(1.05, 1, 0.85);
  const neck = part(upper, new THREE.CylinderGeometry(0.06, 0.07, 0.12, 10), skin, 0);
  neck.position.set(0, 0.45, 0);
  const necklace = part(upper, new THREE.TorusGeometry(0.085, 0.014, 6, 16), toon(0x3a2a1a), 0);
  necklace.position.set(0, 0.42, 0);
  necklace.rotation.x = Math.PI / 2 - 0.3;

  const head = new THREE.Group();
  head.position.set(0, 0.68, -0.02);
  upper.add(head);
  const skull = part(head, SPH, skin, 0.02);
  skull.scale.setScalar(0.22);
  for (const sx of [-1, 1]) {
    const ear = part(head, SPH_LO, skin, 0.012);
    ear.scale.set(0.04, 0.06, 0.035);
    ear.position.set(sx * 0.215, -0.01, 0.01);
    const eyeW = part(head, SPH_LO, toon(0xffffff), 0);
    eyeW.scale.set(0.05, 0.06, 0.03);
    eyeW.position.set(sx * 0.075, 0.02, -0.195);
    const eye = part(head, SPH_LO, dark, 0);
    eye.scale.set(0.028, 0.036, 0.02);
    eye.position.set(sx * 0.075, 0.015, -0.218);
  }
  if (st.helmet !== undefined) {
    const h = part(head, new THREE.SphereGeometry(1, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), toon(st.helmet), 0.02);
    h.scale.setScalar(0.25);
    h.position.y = 0.02;
  } else {
    // messy hair: clumps over the top and back, a few spiky tufts
    const clumps: THREE.BufferGeometry[] = [];
    const n = st.afro ? 22 : 16;
    for (let i = 0; i < n; i++) {
      const a = hash(i * 3 + 1) * Math.PI * 2;
      const up = 0.25 + hash(i * 5 + 2) * 0.75;
      const rr = st.afro ? 0.24 : 0.2;
      const x = Math.cos(a) * Math.sqrt(1 - up * up) * rr;
      const z = Math.sin(a) * Math.sqrt(1 - up * up) * rr;
      if (z < -0.12 && up < 0.6) continue; // keep the face clear
      const s = (st.afro ? 0.11 : 0.085) + hash(i) * 0.04;
      clumps.push(placed(PUFF, x, up * rr + 0.02, z + 0.01, s, s * (st.afro ? 1 : 1.25), s));
    }
    if (!st.afro) {
      for (let i = 0; i < 5; i++) {
        const cone = new THREE.ConeGeometry(0.05, 0.16, 6);
        clumps.push(placed(cone, (i - 2) * 0.06, 0.24, 0.04 + (i % 2) * 0.05, 1, 1, 1, -0.5 + (i % 2) * 0.3, 0, (i - 2) * 0.35));
      }
    }
    part(head, merge(clumps), hairMat, 0.016);
  }

  // arms: shoulder group -> upper arm along -y -> elbow group -> forearm and hand
  const arm = (sx: number): [THREE.Group, THREE.Group] => {
    const sh = new THREE.Group();
    sh.position.set(sx * 0.19, 0.36, 0);
    upper.add(sh);
    limb(sh, V(0, 0, 0), V(0, -0.22, 0), 0.06, st.top !== null && st.top !== st.skin ? topMat : skin);
    const el = new THREE.Group();
    el.position.set(0, -0.22, 0);
    sh.add(el);
    limb(el, V(0, 0, 0), V(0, -0.2, 0), 0.052, skin);
    const hand = part(el, SPH_LO, skin, 0.014);
    hand.scale.setScalar(0.065);
    hand.position.set(0, -0.25, 0);
    if (sx > 0) {
      const band = part(el, new THREE.TorusGeometry(0.056, 0.014, 6, 14), toon(0x2fbf71), 0);
      band.position.set(0, -0.17, 0);
      band.rotation.x = Math.PI / 2;
    }
    return [sh, el];
  };
  const [armL, elbowL] = arm(-1);
  const [armR, elbowR] = arm(1);
  return { root, upper, armL, armR, elbowL, elbowR, head };
}

/** Ride pose: arms out for balance; `carve` -1..1, `crouch` 0..1. */
export function poseFigure(f: Figure, carve: number, crouch: number, t: number): void {
  const bob = Math.sin(t * 3.2) * 0.04;
  f.armL.rotation.set(0.1 + bob, 0, -1.05 + carve * 0.35 - crouch * 0.4);
  f.armR.rotation.set(-0.15 - bob, 0, 1.0 + carve * 0.35 + crouch * 0.9);
  f.elbowL.rotation.set(0, 0, -0.5);
  f.elbowR.rotation.set(0, 0, 0.45 + crouch * 0.8);
  f.upper.rotation.set(-0.12 - crouch * 0.5, 0.5, carve * 0.12);
  f.upper.position.y = 0.66 - crouch * 0.16;
  f.head.rotation.set(0.12 + crouch * 0.4, -0.45, 0);
}

// ---------------------------------------------------------------------------
// Boards

type Outline = (s: THREE.Shape) => void;
const BOARD_SHAPES: Record<string, { len: number; w: number; draw: Outline }> = {
  // the pointy all-rounder
  shortboard: {
    len: 1.8, w: 0.56, draw: (s) => {
      s.moveTo(0, 0.9);
      s.bezierCurveTo(0.2, 0.62, 0.3, 0.2, 0.28, -0.2);
      s.bezierCurveTo(0.26, -0.6, 0.2, -0.86, 0.12, -0.9);
      s.lineTo(-0.12, -0.9);
      s.bezierCurveTo(-0.2, -0.86, -0.26, -0.6, -0.28, -0.2);
      s.bezierCurveTo(-0.3, 0.2, -0.2, 0.62, 0, 0.9);
    },
  },
  longboard: {
    len: 2.2, w: 0.64, draw: (s) => {
      s.moveTo(0, 1.1);
      s.bezierCurveTo(0.26, 1.08, 0.32, 0.7, 0.32, 0.2);
      s.bezierCurveTo(0.32, -0.6, 0.26, -1.05, 0.14, -1.1);
      s.lineTo(-0.14, -1.1);
      s.bezierCurveTo(-0.26, -1.05, -0.32, -0.6, -0.32, 0.2);
      s.bezierCurveTo(-0.32, 0.7, -0.26, 1.08, 0, 1.1);
    },
  },
  fish: {
    len: 1.6, w: 0.62, draw: (s) => {
      s.moveTo(0, 0.8);
      s.bezierCurveTo(0.22, 0.62, 0.31, 0.2, 0.3, -0.2);
      s.bezierCurveTo(0.29, -0.55, 0.24, -0.75, 0.2, -0.8);
      s.lineTo(0, -0.6);
      s.lineTo(-0.2, -0.8);
      s.bezierCurveTo(-0.24, -0.75, -0.29, -0.55, -0.3, -0.2);
      s.bezierCurveTo(-0.31, 0.2, -0.22, 0.62, 0, 0.8);
    },
  },
};

const BOARD_ART: Record<string, (g: CanvasRenderingContext2D) => void> = {
  // sunny yellow with a white stripe and a palm, as in the reference frame
  longboard: (g) => {
    g.fillStyle = '#ffd23a'; g.fillRect(0, 0, 256, 512);
    g.fillStyle = '#fff6d8'; g.fillRect(118, 0, 20, 512);
    g.fillStyle = '#ffb31a'; g.fillRect(0, 0, 14, 512); g.fillRect(242, 0, 14, 512);
    palmArt(g, 128, 380, 1);
  },
  shortboard: (g) => {
    g.fillStyle = '#ff5a5f'; g.fillRect(0, 0, 256, 512);
    g.strokeStyle = '#fff'; g.lineWidth = 16; g.lineJoin = 'round';
    g.beginPath();
    for (let i = 0; i <= 8; i++) g.lineTo(i % 2 ? 90 : 166, 60 + i * 50);
    g.stroke();
  },
  fish: (g) => {
    g.fillStyle = '#4fe0b0'; g.fillRect(0, 0, 256, 512);
    g.strokeStyle = '#2bb58a'; g.lineWidth = 6;
    for (let y = 30; y < 512; y += 34) for (let x = (y / 34) % 2 ? 0 : 20; x < 256; x += 40) {
      g.beginPath(); g.arc(x, y, 18, 0, Math.PI); g.stroke();
    }
    g.fillStyle = '#fff'; g.beginPath(); g.arc(128, 120, 26, 0, Math.PI * 2); g.fill();
  },
};

function palmArt(g: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  g.strokeStyle = '#2e8b3a'; g.fillStyle = '#3cb44b'; g.lineWidth = 10 * s; g.lineCap = 'round';
  g.beginPath(); g.moveTo(x, y + 60 * s); g.quadraticCurveTo(x + 8 * s, y + 10 * s, x, y - 30 * s); g.stroke();
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI / 2 + (i - 2.5) * 0.55;
    g.beginPath();
    g.ellipse(x + Math.cos(a) * 30 * s, y - 30 * s + Math.sin(a) * 22 * s + 10 * s, 34 * s, 9 * s, a, 0, Math.PI * 2);
    g.fill();
  }
}

export function boardMesh(id: string): THREE.Group {
  const spec = BOARD_SHAPES[id] ?? BOARD_SHAPES.shortboard!;
  const shape = new THREE.Shape();
  spec.draw(shape);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.05, bevelEnabled: true, bevelThickness: 0.018, bevelSize: 0.02, bevelSegments: 3, curveSegments: 18,
  });
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  const tex = canvasTex(256, 512, BOARD_ART[id] ?? BOARD_ART.shortboard!);
  tex.repeat.set(1 / spec.w, 1 / spec.len);
  tex.offset.set(0.5, 0.5);
  const g = new THREE.Group();
  part(g, geo, toon(0xffffff, { map: tex }), 0.016);
  // fin under the tail
  const fin = new THREE.Shape();
  fin.moveTo(0, 0); fin.lineTo(0.16, 0); fin.quadraticCurveTo(0.02, 0.04, -0.02, -0.16); fin.lineTo(0, 0);
  const finGeo = new THREE.ExtrudeGeometry(fin, { depth: 0.012, bevelEnabled: false });
  finGeo.rotateY(Math.PI / 2);
  const f = part(g, finGeo, toon(0x1f3a5a), 0);
  f.position.set(0, -0.02, spec.len / 2 - 0.12);
  return g;
}

// ---------------------------------------------------------------------------
// Items

export interface ItemModel {
  /** what the pool clones */
  make: () => THREE.Group;
  /** per-frame idle animation on the model (not its holder) */
  animate?: (m: THREE.Group, t: number, i: number) => void;
  /** visual variants chosen per item index (same hit width) */
  variants?: number;
}

const coinFace = (mark: string): THREE.CanvasTexture => canvasTex(128, 128, (g) => {
  // drawn in light neutrals and tinted by the material colour, so a biome can
  // recolour its coins (art direction 6: Lava Tubes coins are silver)
  g.fillStyle = '#ffffff'; g.beginPath(); g.arc(64, 64, 64, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#b8b8b8'; g.lineWidth = 9; g.beginPath(); g.arc(64, 64, 50, 0, Math.PI * 2); g.stroke();
  g.fillStyle = '#a8a8a8'; g.font = 'bold 78px Fredoka, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(mark, 64, 69);
  g.fillStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); g.ellipse(44, 38, 16, 9, -0.6, 0, Math.PI * 2); g.fill();
});

const COIN_MATS = new WeakMap<THREE.Object3D, { face: THREE.MeshToonMaterial; edge: THREE.MeshToonMaterial }>();

/** Coin-like disc facing +z; its shared materials are kept in COIN_MATS. */
function coin(color: number, mark: string, r: number, outline = 0x5a3a00): THREE.Group {
  const g = new THREE.Group();
  const geo = new THREE.CylinderGeometry(r, r, r * 0.28, 32, 1);
  geo.rotateX(Math.PI / 2);
  const face = toon(color, { map: coinFace(mark), emissive: color, emissiveIntensity: 0.12 });
  const edge = toon(new THREE.Color(color).multiplyScalar(0.8).getHex());
  const m = new THREE.Mesh(geo, [edge, face, face]);
  g.add(m);
  m.add(new THREE.Mesh(geo, outlineMat(0.035, outline)));
  COIN_MATS.set(g, { face, edge });
  return g;
}

/** Recolour a coin template's shared materials; `glow` lifts it in dim light. */
export function tintCoin(template: THREE.Object3D, color: number, glow: number): void {
  const mats = COIN_MATS.get(template);
  if (!mats) return;
  const { face, edge } = mats;
  face.color.set(color);
  face.emissive.set(color);
  face.emissiveIntensity = glow;
  edge.color.set(color).multiplyScalar(0.8);
  edge.emissive.set(color);
  edge.emissiveIntensity = glow * 0.6;
}

function bubble(inner: THREE.Group, tint: number): THREE.Group {
  const g = new THREE.Group();
  g.add(inner);
  const b = new THREE.Mesh(SPH, toon(tint, { transparent: true, opacity: 0.28, emissive: tint, emissiveIntensity: 0.25 }));
  b.scale.setScalar(0.62);
  g.add(b);
  const hl = new THREE.Mesh(SPH_LO, toon(0xffffff, { emissive: 0xffffff, emissiveIntensity: 0.6 }));
  hl.scale.set(0.12, 0.07, 0.05);
  hl.position.set(-0.28, 0.32, 0.45);
  hl.rotation.z = 0.6;
  g.add(hl);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.025, 6, 40), toon(0xffffff, { emissive: tint, emissiveIntensity: 0.5 }));
  g.add(ring);
  return g;
}

function rockModel(seed: number): THREE.Group {
  const g = new THREE.Group();
  const geo = lumpy(0.8, 1, 0.18, seed);
  geo.scale(1.05, 0.85, 0.95);
  const r = part(g, geo, toon(0x7a6f86, { flat: true }), 0.045);
  r.position.y = 0.32;
  const cap = part(g, lumpy(0.45, 1, 0.2, seed + 3), toon(0x9c92a8, { flat: true }), 0.03);
  cap.position.set(0.18, 0.9, -0.05);
  const barn: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9 + seed;
    barn.push(placed(new THREE.ConeGeometry(0.07, 0.08, 7), Math.cos(a) * 0.78, 0.25 + hash(i + seed) * 0.35, Math.sin(a) * 0.72, 1, 1, 1, Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9));
  }
  part(g, merge(barn), toon(0xf2ecd8), 0.012);
  part(g, foamRing(0.92, 12, 0.2, seed), FOAM_MAT, 0);
  return g;
}

const ANCHOR_TEX = canvasTex(256, 128, (g) => {
  g.fillStyle = '#e8343a'; g.fillRect(0, 0, 256, 128);
  g.fillStyle = '#ffffff'; g.fillRect(0, 50, 256, 30);
  g.strokeStyle = '#ffffff'; g.lineWidth = 7; g.lineCap = 'round';
  for (const cx of [64, 192]) {
    g.beginPath(); g.moveTo(cx, 14); g.lineTo(cx, 104); g.stroke();
    g.beginPath(); g.moveTo(cx - 16, 30); g.lineTo(cx + 16, 30); g.stroke();
    g.beginPath(); g.arc(cx, 82, 24, 0.2, Math.PI - 0.2); g.stroke();
    g.beginPath(); g.arc(cx, 12, 7, 0, Math.PI * 2); g.stroke();
  }
});
const WOOD_TEX = canvasTex(128, 128, (g) => {
  g.fillStyle = '#c47a3a'; g.fillRect(0, 0, 128, 128);
  g.strokeStyle = '#8a4f22'; g.lineWidth = 3;
  for (let y = 0; y <= 128; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(128, y); g.stroke(); }
  g.strokeStyle = '#a8622c'; g.lineWidth = 1.5;
  for (let i = 0; i < 12; i++) { const y = 8 + i * 10; g.beginPath(); g.moveTo(10, y); g.bezierCurveTo(40, y - 3, 80, y + 3, 118, y); g.stroke(); }
});
const CRATE_TEX = canvasTex(128, 128, (g) => {
  g.drawImage(WOOD_TEX.image as HTMLCanvasElement, 0, 0);
  g.strokeStyle = '#7a4318'; g.lineWidth = 16;
  g.strokeRect(8, 8, 112, 112);
  g.beginPath(); g.moveTo(14, 14); g.lineTo(114, 114); g.moveTo(114, 14); g.lineTo(14, 114); g.stroke();
  g.fillStyle = '#5a5a66';
  for (const [x, y] of [[12, 12], [116, 12], [12, 116], [116, 116]] as const) { g.beginPath(); g.arc(x, y, 4, 0, Math.PI * 2); g.fill(); }
});

/** Red-and-white channel buoy on a wooden float, with a flag (rock variant). */
function buoyModel(): THREE.Group {
  const g = new THREE.Group();
  const wood = toon(0xffffff, { map: WOOD_TEX });
  const base = part(g, new THREE.CylinderGeometry(0.78, 0.84, 0.36, 24), wood, 0.035);
  base.position.y = 0.12;
  const body = part(g, new THREE.CylinderGeometry(0.5, 0.6, 0.9, 24), toon(0xffffff, { map: ANCHOR_TEX }), 0.035);
  body.position.y = 0.72;
  const rim = part(g, new THREE.CylinderGeometry(0.56, 0.56, 0.16, 24), wood, 0.03);
  rim.position.y = 1.2;
  const pole = part(g, new THREE.CylinderGeometry(0.03, 0.03, 0.9, 8), toon(0x6a4a2a), 0.012);
  pole.position.y = 1.68;
  const flagShape = new THREE.Shape();
  flagShape.moveTo(0, 0); flagShape.lineTo(0.5, -0.14); flagShape.lineTo(0, -0.3); flagShape.lineTo(0, 0);
  const flag = part(g, new THREE.ShapeGeometry(flagShape), toon(0xff3b3b, { side: THREE.DoubleSide }), 0);
  flag.position.set(0.03, 2.1, 0);
  flag.name = 'flag';
  part(g, foamRing(0.95, 13, 0.2, 5), FOAM_MAT, 0);
  return g;
}

function crateModel(): THREE.Group {
  const g = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.2, 1.25), toon(0xffffff, { map: CRATE_TEX }));
  box.position.y = 0.45;
  box.rotation.y = 0.35;
  const hull = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.2, 1.25), outlineMat(0, 0x2a1406));
  hull.scale.setScalar(1.05);
  box.add(hull);
  g.add(box);
  part(g, foamRing(1.0, 14, 0.22, 9), FOAM_MAT, 0);
  return g;
}

function coralModel(): THREE.Group {
  const g = new THREE.Group();
  const body = toon(0x9a5cff);
  const tip = toon(0xffa6e0);
  const base = part(g, lumpy(0.62, 2, 0.08, 2), body, 0.04);
  base.position.y = 0.3;
  base.scale.set(1.15, 0.8, 1);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    const lean = 0.5 + hash(i) * 0.3;
    const from = V(Math.cos(a) * 0.35, 0.55, Math.sin(a) * 0.3);
    const to = from.clone().add(V(Math.cos(a) * lean * 0.5, 0.5 + hash(i + 9) * 0.25, Math.sin(a) * lean * 0.4));
    limb(g, from, to, 0.11, body, 0.03);
    const t = part(g, SPH_LO, tip, 0.025);
    t.scale.setScalar(0.15);
    t.position.copy(to);
  }
  // brain-coral grooves
  const groove = part(g, new THREE.TorusGeometry(0.4, 0.035, 6, 20), toon(0x7a3ce0), 0);
  groove.position.y = 0.72;
  groove.rotation.x = Math.PI / 2;
  part(g, foamRing(0.95, 12, 0.2, 3), FOAM_MAT, 0);
  return g;
}

function kelpModel(): THREE.Group {
  const g = new THREE.Group();
  const green = toon(0x37c25a, { side: THREE.DoubleSide });
  const float = toon(0xd8d23a);
  for (let i = 0; i < 6; i++) {
    const blade = new THREE.Group();
    blade.position.set(-0.7 + i * 0.28, 0, (hash(i) - 0.5) * 0.5);
    blade.name = 'blade';
    const pts = [V(0, 0, 0), V(0.08, 0.5, 0.02), V(-0.06, 1.0, 0), V(0.06, 1.45 + hash(i + 2) * 0.3, 0)];
    const curve = new THREE.CatmullRomCurve3(pts);
    part(blade, new THREE.TubeGeometry(curve, 16, 0.09, 6, false), green, 0.02);
    const leaf = part(blade, SPH_LO, green, 0.02);
    leaf.scale.set(0.16, 0.32, 0.05);
    leaf.position.copy(pts[3]!);
    const fl = part(blade, SPH_LO, float, 0.018);
    fl.scale.setScalar(0.1);
    fl.position.copy(pts[2]!).add(V(0.09, 0, 0));
    g.add(blade);
  }
  const slick = new THREE.Mesh(new THREE.CircleGeometry(1.0, 28), toon(0x7ff0d0, { transparent: true, opacity: 0.45 }));
  slick.rotation.x = -Math.PI / 2;
  slick.position.y = 0.02;
  g.add(slick);
  return g;
}

function jellyModel(): THREE.Group {
  const g = new THREE.Group();
  const pink = toon(0xff8fd8, { transparent: true, opacity: 0.88, emissive: 0xff5ac8, emissiveIntensity: 0.35 });
  const dome = part(g, new THREE.SphereGeometry(0.5, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), pink, 0.03, 0x6a1a5a);
  dome.scale.y = 0.85;
  const skirt = part(g, new THREE.TorusGeometry(0.42, 0.07, 8, 24), pink, 0.02, 0x6a1a5a);
  skirt.rotation.x = Math.PI / 2;
  skirt.position.y = 0.05;
  const dark = toon(0x2a1030);
  for (const sx of [-1, 1]) {
    const lid = part(g, new THREE.CapsuleGeometry(0.025, 0.08, 4, 8), dark, 0);
    lid.rotation.z = Math.PI / 2;
    lid.position.set(sx * 0.15, 0.22, 0.42);
    const cheek = part(g, SPH_LO, toon(0xff4fa0), 0);
    cheek.scale.set(0.06, 0.035, 0.02);
    cheek.position.set(sx * 0.26, 0.14, 0.38);
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const pts: THREE.Vector3[] = [];
    for (let k = 0; k <= 5; k++) pts.push(V(Math.cos(a) * 0.28 + Math.sin(k * 1.4 + i) * 0.07, -k * 0.13, Math.sin(a) * 0.28));
    const t = part(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 14, 0.03, 5, false), pink, 0.012, 0x6a1a5a);
    t.name = 'tent';
  }
  return g;
}

function iceModel(seed: number): THREE.Group {
  const g = new THREE.Group();
  const geo = new THREE.IcosahedronGeometry(0.85, 0);
  geo.scale(1.05, 0.75, 0.9);
  const m = part(g, geo, toon(0xbff0ff, { flat: true, emissive: 0x5fc8ff, emissiveIntensity: 0.15 }), 0.05, 0x123a7a);
  m.position.y = 0.42;
  m.rotation.set(0.2, seed, 0.1);
  const core = part(g, new THREE.IcosahedronGeometry(0.4, 0), toon(0x4fa8ff, { flat: true }), 0);
  core.position.set(0.1, 0.38, 0.4);
  const shine = part(g, new THREE.BoxGeometry(0.5, 0.06, 0.05), toon(0xffffff, { emissive: 0xffffff, emissiveIntensity: 0.6 }), 0);
  shine.position.set(-0.2, 0.8, 0.5);
  shine.rotation.z = 0.5;
  part(g, foamRing(0.95, 12, 0.18, 7), FOAM_MAT, 0);
  return g;
}

function jetskiModel(): THREE.Group {
  const g = new THREE.Group();
  const hull = part(g, new THREE.CapsuleGeometry(0.34, 1.0, 6, 16), toon(0xffffff), 0.035);
  hull.rotation.z = Math.PI / 2;
  hull.scale.set(0.75, 1, 1.25);
  hull.position.y = 0.25;
  const stripe = part(g, new THREE.CapsuleGeometry(0.35, 1.0, 6, 16), toon(0x18b6c8), 0);
  stripe.rotation.z = Math.PI / 2;
  stripe.scale.set(0.3, 1.01, 1.27);
  stripe.position.y = 0.2;
  const seat = part(g, new THREE.CapsuleGeometry(0.16, 0.4, 4, 10), toon(0x1a2a3a), 0.02);
  seat.rotation.z = Math.PI / 2;
  seat.position.set(-0.1, 0.52, 0);
  const bar = part(g, new THREE.CylinderGeometry(0.03, 0.03, 0.6, 8), toon(0x333344), 0.012);
  bar.rotation.x = Math.PI / 2;
  bar.position.set(0.45, 0.78, 0);
  const rider = figure({ skin: 0xf2c49a, hair: 0x5a3a20, shorts: 0x2a3a5a, top: 0xffd23a, helmet: 0xff7a1a });
  rider.root.scale.setScalar(0.85);
  rider.root.rotation.y = -Math.PI / 2;
  rider.root.position.set(-0.05, 0.2, 0);
  poseFigure(rider, 0, 0.6, 0);
  rider.armL.rotation.set(-1.2, 0, -0.2);
  rider.armR.rotation.set(-1.2, 0, 0.2);
  g.add(rider.root);
  // wake: a trail of foam puffs behind (toward -x, it travels +x or -x)
  const wake: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 9; i++) {
    const s = 0.16 + i * 0.03;
    for (const sz of [-1, 1]) wake.push(placed(PUFF, -0.9 - i * 0.28, 0.05, sz * (0.3 + i * 0.07), s, s * 0.6, s));
  }
  part(g, merge(wake), FOAM_MAT, 0);
  return g;
}

function otherSurferModel(): THREE.Group {
  const g = new THREE.Group();
  const b = boardMesh('fish');
  b.rotation.y = Math.PI / 2;
  b.position.y = 0.06;
  g.add(b);
  const f = figure({ skin: 0x8a5a3a, hair: 0x1a1210, shorts: 0x2a2a4a, top: 0x9b5de5, afro: true });
  f.root.rotation.y = Math.PI / 2;
  poseFigure(f, 0.3, 0.2, 1);
  f.armL.rotation.set(0, 0, -2.4);
  g.add(f.root);
  g.scale.setScalar(0.95);
  part(g, foamRing(0.85, 10, 0.16, 4), FOAM_MAT, 0);
  return g;
}

function swirl(): THREE.Group {
  const g = new THREE.Group();
  const mat = toon(0xffffff, { transparent: true, opacity: 0.85, emissive: 0xffffff, emissiveIntensity: 0.3 });
  for (let i = 0; i < 3; i++) {
    const t = new THREE.Mesh(new THREE.TorusGeometry(0.35 + i * 0.22, 0.04, 6, 30, Math.PI * 1.4), mat);
    t.rotation.z = i * 2.1;
    t.position.z = (i - 1) * 0.25;
    g.add(t);
  }
  for (let i = 0; i < 4; i++) {
    const l = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 1.1, 3, 6), mat);
    l.rotation.z = Math.PI / 2;
    l.position.set(-0.2 + (i % 2) * 0.4, -0.5 + i * 0.32, 0.1);
    g.add(l);
  }
  return g;
}

function icebergModel(): THREE.Group {
  const g = new THREE.Group();
  const white = toon(0xf4fbff, { flat: true });
  const blue = toon(0x9fdcff, { flat: true });
  const chunks: Array<[number, number, number, number, THREE.Material]> = [
    [0, 1.6, 0, 2.4, white], [1.6, 1.1, 0.5, 1.7, blue], [-1.5, 1.0, -0.3, 1.6, white], [0.4, 3.1, -0.2, 1.4, white], [-0.6, 0.6, 1.1, 1.2, blue],
  ];
  for (const [x, y, z, r, m] of chunks) {
    const c = part(g, new THREE.IcosahedronGeometry(r, 0), m, 0.06, 0x1a4a8a);
    c.position.set(x, y, z);
    c.rotation.set(x, y, z);
  }
  part(g, foamRing(3.0, 18, 0.5, 11), FOAM_MAT, 0);
  return g;
}

function boltModel(): THREE.Group {
  const g = new THREE.Group();
  const s = new THREE.Shape();
  const pts: Array<[number, number]> = [[0.1, 1.0], [0.45, 1.0], [0.15, 0.25], [0.4, 0.25], [-0.25, -0.9], [-0.02, -0.05], [-0.3, -0.05]];
  s.moveTo(pts[0]![0], pts[0]![1]);
  for (const [x, y] of pts.slice(1)) s.lineTo(x, y);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.14, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 });
  geo.translate(0, 0, -0.07);
  geo.computeVertexNormals();
  const m = part(g, geo, toon(0xffe23a, { emissive: 0xffd000, emissiveIntensity: 0.5 }), 0.04, 0x5a3a00);
  m.position.y = 0.9;
  const cloud: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 6; i++) cloud.push(placed(PUFF, -0.6 + i * 0.24, 2.1 + Math.sin(i) * 0.12, 0, 0.32 + hash(i) * 0.12, 0.26, 0.3));
  part(g, merge(cloud), toon(0x8a95b0), 0.03);
  return g;
}

function ventModel(): THREE.Group {
  const g = new THREE.Group();
  const crack = new THREE.Mesh(new THREE.CircleGeometry(1.05, 28), toon(0xff7a1a, { emissive: 0xff5a00, emissiveIntensity: 0.8 }));
  crack.rotation.x = -Math.PI / 2;
  crack.position.y = 0.02;
  g.add(crack);
  part(g, foamRing(1.1, 14, 0.22, 13), toon(0xffe0c8), 0);
  const steam: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 7; i++) {
    const s = 0.32 + i * 0.06;
    steam.push(placed(PUFF, Math.sin(i * 1.7) * 0.22, 0.25 + i * 0.34, Math.cos(i * 1.3) * 0.18, s, s * 0.85, s));
  }
  const col = part(g, merge(steam), toon(0xffffff, { transparent: true, opacity: 0.9 }), 0.02, 0x7a6a8a);
  col.name = 'steam';
  return g;
}

function foilIcon(): THREE.Group {
  const g = new THREE.Group();
  const blue = toon(0x3b7bff, { emissive: 0x1a4aff, emissiveIntensity: 0.25 });
  limb(g, V(0, 0.32, 0), V(0, -0.2, 0), 0.04, blue, 0.02);
  const wing = part(g, SPH_LO, blue, 0.02);
  wing.scale.set(0.38, 0.04, 0.12);
  wing.position.y = -0.22;
  const plate = part(g, SPH_LO, toon(0xdfe8ff), 0.02);
  plate.scale.set(0.22, 0.03, 0.08);
  plate.position.y = 0.34;
  return g;
}

function magnetIcon(): THREE.Group {
  const g = new THREE.Group();
  const pink = toon(0xff4fa3, { emissive: 0xff2f8a, emissiveIntensity: 0.25 });
  const u = part(g, new THREE.TorusGeometry(0.22, 0.08, 10, 24, Math.PI), pink, 0.025);
  u.rotation.z = Math.PI;
  for (const sx of [-1, 1]) {
    const leg = part(g, new THREE.CylinderGeometry(0.08, 0.08, 0.16, 12), pink, 0.025);
    leg.position.set(sx * 0.22, 0.08, 0);
    const tip = part(g, new THREE.CylinderGeometry(0.082, 0.082, 0.1, 12), toon(0xe8eef6), 0.025);
    tip.position.set(sx * 0.22, 0.2, 0);
  }
  g.position.y = 0.05;
  return g;
}

function nitroIcon(): THREE.Group {
  const g = new THREE.Group();
  const can = part(g, new THREE.CylinderGeometry(0.14, 0.14, 0.4, 18), toon(0xff9f1c, { emissive: 0xff7a00, emissiveIntensity: 0.25 }), 0.025);
  can.position.y = 0;
  const band = part(g, new THREE.CylinderGeometry(0.145, 0.145, 0.08, 18), toon(0xffffff), 0);
  band.position.y = 0.02;
  const cap = part(g, new THREE.SphereGeometry(0.14, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), toon(0xe8343a), 0.02);
  cap.position.y = 0.2;
  const nozzle = part(g, new THREE.CylinderGeometry(0.03, 0.03, 0.1, 8), toon(0x333344), 0.012);
  nozzle.position.y = 0.36;
  for (let i = 0; i < 3; i++) {
    const fin = part(g, new THREE.BoxGeometry(0.02, 0.14, 0.1), toon(0xe8343a), 0.012);
    const a = (i / 3) * Math.PI * 2;
    fin.position.set(Math.cos(a) * 0.15, -0.17, Math.sin(a) * 0.15);
    fin.rotation.y = -a;
  }
  return g;
}

const spin = (speed: number) => (m: THREE.Group, t: number, i: number): void => {
  m.rotation.y = t * speed + i;
  m.position.y = Math.sin(t * 3 + i) * 0.08;
};

export const ITEM_MODELS: Record<string, ItemModel> = {
  dollar: { make: () => coin(0xffc21a, '$', 0.4), animate: spin(2.2) },
  pearl: {
    make: () => {
      const g = new THREE.Group();
      const p = part(g, SPH, toon(0xfff0fa, { emissive: 0xffd8f0, emissiveIntensity: 0.25 }), 0.025, 0x7a4a6a);
      p.scale.setScalar(0.27);
      const hl = new THREE.Mesh(SPH_LO, toon(0xffffff, { emissive: 0xffffff, emissiveIntensity: 1 }));
      hl.scale.set(0.07, 0.045, 0.03);
      hl.position.set(-0.1, 0.12, 0.22);
      g.add(hl);
      const shell = part(g, new THREE.SphereGeometry(0.42, 16, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), toon(0xc9a6ff, { side: THREE.DoubleSide }), 0.02, 0x4a2a7a);
      shell.scale.y = 0.45;
      shell.position.y = -0.18;
      return g;
    },
    animate: (m, t, i) => { m.position.y = Math.sin(t * 2.6 + i) * 0.1; m.rotation.y = Math.sin(t + i) * 0.5; },
  },
  wax: {
    make: () => {
      const g = coin(0xc8f03c, '✦', 0.34, 0x2a5a10);
      g.scale.z = 1.6;
      return g;
    },
    animate: spin(1.8),
  },
  rock: {
    variants: 3,
    make: () => {
      const g = new THREE.Group();
      [rockModel(1.3), buoyModel(), crateModel()].forEach((v, k) => { v.name = `v${k}`; g.add(v); });
      return g;
    },
    animate: (m, t, i) => {
      const flag = m.getObjectByName('v1')?.getObjectByName('flag');
      if (flag) flag.rotation.y = Math.sin(t * 5 + i) * 0.3;
      const v2 = m.getObjectByName('v2');
      if (v2) { v2.rotation.z = Math.sin(t * 1.7 + i) * 0.06; v2.position.y = Math.sin(t * 2 + i) * 0.05; }
    },
  },
  coral: { make: coralModel },
  kelp: {
    make: kelpModel,
    animate: (m, t, i) => {
      m.children.forEach((c, k) => { if (c.name === 'blade') c.rotation.z = Math.sin(t * 2 + k * 0.7 + i) * 0.18; });
    },
  },
  jelly: {
    make: jellyModel,
    animate: (m, t, i) => {
      const s = 1 + Math.sin(t * 4 + i) * 0.08;
      m.scale.set(s, 2 - s, s);
      m.position.y = Math.sin(t * 2 + i) * 0.2;
    },
  },
  ice: { make: () => iceModel(0.4), animate: (m, t, i) => { m.rotation.y = Math.sin(t * 0.8 + i) * 0.3; } },
  jetski: { make: jetskiModel, animate: (m, t, i) => { m.rotation.x = Math.sin(t * 6 + i) * 0.05; } },
  surfer: { make: otherSurferModel },
  gust: { make: swirl, animate: (m, t) => { m.rotation.z = -t * 4; } },
  berg: { make: icebergModel, animate: (m, t, i) => { m.rotation.z = Math.sin(t * 0.9 + i) * 0.03; } },
  bolt: { make: boltModel, animate: (m, t, i) => { m.rotation.y = Math.sin(t * 2 + i) * 0.4; } },
  vent: {
    make: ventModel,
    animate: (m, t, i) => {
      const steam = m.getObjectByName('steam');
      if (steam) { const k = 0.6 + 0.4 * Math.abs(Math.sin(t * 2.2 + i)); steam.scale.set(k, k * 1.2, k); }
    },
  },
  foil: { make: () => bubble(foilIcon(), 0x6fa8ff), animate: spin(2) },
  magnet: { make: () => bubble(magnetIcon(), 0xff8fc8), animate: spin(2) },
  nitro: { make: () => bubble(nitroIcon(), 0xffc07a), animate: spin(2) },
};

// ---------------------------------------------------------------------------
// Distant set pieces (no fog; placed relative to the camera, like the sky)

const SET_FOG = false;
const T = (c: number, flat = false, emissive = 0, ei = 1): THREE.MeshToonMaterial =>
  toon(c, { fog: SET_FOG, flat, emissive, emissiveIntensity: ei });

function palm(h: number, lean: number, seed: number): THREE.Group {
  const g = new THREE.Group();
  const pts: THREE.Vector3[] = [];
  for (let k = 0; k <= 6; k++) {
    const f = k / 6;
    pts.push(V(Math.sin(f * 1.2) * lean * h, f * h, 0));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const trunk = new THREE.Mesh(new THREE.TubeGeometry(curve, 20, h * 0.035, 8, false), T(0xa8743a));
  g.add(trunk);
  const top = pts[6]!;
  const leaf = T(0x2fae4a);
  const leafDark = T(0x23903c);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + seed;
    const fr = new THREE.Mesh(SPH_LO, i % 2 ? leaf : leafDark);
    fr.scale.set(h * 0.28, h * 0.025, h * 0.08);
    fr.position.copy(top).add(V(Math.cos(a) * h * 0.22, -h * 0.06, Math.sin(a) * h * 0.22));
    fr.rotation.set(0, -a, -0.45);
    g.add(fr);
  }
  for (let i = 0; i < 3; i++) {
    const c = new THREE.Mesh(SPH_LO, T(0x6a4220));
    c.scale.setScalar(h * 0.04);
    c.position.copy(top).add(V(Math.cos(i * 2) * h * 0.04, -h * 0.05, Math.sin(i * 2) * h * 0.04));
    g.add(c);
  }
  return g;
}

const STRIPE_TEX = canvasTex(32, 128, (g) => {
  for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#ffffff' : '#e8343a'; g.fillRect(0, i * 32, 32, 32); }
});

function lighthouse(h: number, beam: boolean): THREE.Group {
  const g = new THREE.Group();
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(h * 0.1, h * 0.15, h, 20), toon(0xffffff, { map: STRIPE_TEX, fog: false }));
  tower.position.y = h / 2;
  g.add(tower);
  const gal = new THREE.Mesh(new THREE.CylinderGeometry(h * 0.15, h * 0.15, h * 0.04, 20), T(0x2a2a3a));
  gal.position.y = h;
  g.add(gal);
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(h * 0.08, h * 0.08, h * 0.12, 16), T(0xfff2a0, false, 0xffe066, 1));
  lamp.position.y = h * 1.08;
  g.add(lamp);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(h * 0.12, h * 0.14, 16), T(0xe8343a));
  roof.position.y = h * 1.21;
  g.add(roof);
  const house = new THREE.Mesh(new THREE.BoxGeometry(h * 0.35, h * 0.16, h * 0.25), T(0xfff4e0));
  house.position.set(h * 0.22, h * 0.08, h * 0.05);
  g.add(house);
  const hroof = new THREE.Mesh(new THREE.ConeGeometry(h * 0.26, h * 0.12, 4), T(0xd8443a));
  hroof.position.set(h * 0.22, h * 0.22, h * 0.05);
  hroof.rotation.y = Math.PI / 4;
  g.add(hroof);
  if (beam) {
    const b = new THREE.Mesh(
      new THREE.ConeGeometry(h * 0.25, h * 2.4, 16, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xfff6c0, transparent: true, opacity: 0.25, fog: false, depthWrite: false, side: THREE.DoubleSide }),
    );
    b.rotation.z = Math.PI / 2;
    b.position.set(h * 1.2, h * 1.08, 0);
    b.name = 'beam';
    g.add(b);
  }
  return g;
}

/** A rocky island: cliffs, green caps, a beach, palms. Width about `w`. */
function island(w: number, rockCol: number, seed: number, opts: { palms?: number; beach?: boolean; snow?: boolean; green?: boolean } = {}): THREE.Group {
  const g = new THREE.Group();
  const rock = T(rockCol, true);
  const rock2 = T(new THREE.Color(rockCol).multiplyScalar(0.85).getHex(), true);
  const n = 7;
  for (let i = 0; i < n; i++) {
    const f = i / (n - 1) - 0.5;
    const hgt = (1 - Math.abs(f) * 1.5) * w * 0.32 + hash(seed + i) * w * 0.08;
    const r = lumpy(1, 1, 0.12, seed + i);
    const m = new THREE.Mesh(r, i % 2 ? rock : rock2);
    m.scale.set(w * 0.14, Math.max(w * 0.06, hgt), w * 0.14);
    m.position.set(f * w * 0.8, hgt * 0.5, (hash(seed * 3 + i) - 0.5) * w * 0.15);
    g.add(m);
    if (opts.green !== false && !opts.snow && hgt > w * 0.12) {
      const bush = new THREE.Mesh(lumpy(1, 1, 0.15, seed + i * 2), T(i % 2 ? 0x3cb44b : 0x2f9a40));
      bush.scale.set(w * 0.12, w * 0.05, w * 0.12);
      bush.position.set(f * w * 0.8, hgt * 1.0, m.position.z);
      g.add(bush);
    }
    if (opts.snow) {
      const cap = new THREE.Mesh(lumpy(1, 1, 0.1, seed + i), T(0xffffff, true));
      cap.scale.set(w * 0.12, w * 0.06, w * 0.12);
      cap.position.set(f * w * 0.8, hgt * 0.95, m.position.z);
      g.add(cap);
    }
  }
  if (opts.beach) {
    const sand = new THREE.Mesh(SPH_LO, T(0xf6dca0));
    sand.scale.set(w * 0.6, w * 0.03, w * 0.2);
    sand.position.set(0, 0, w * 0.12);
    g.add(sand);
  }
  for (let i = 0; i < (opts.palms ?? 0); i++) {
    const p = palm(w * (0.16 + hash(seed + i * 5) * 0.06), (hash(seed + i) - 0.5) * 0.5, seed + i);
    p.position.set((hash(seed * 11 + i) - 0.5) * w * 0.85, w * 0.18 + hash(i + seed) * w * 0.1, (hash(i * 3 + seed) - 0.3) * w * 0.15);
    g.add(p);
  }
  return g;
}

function mountain(w: number, h: number, col: number, snow: boolean, seed: number): THREE.Group {
  const g = new THREE.Group();
  const geo = new THREE.ConeGeometry(w / 2, h, 9, 3);
  const p = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    if (y > h / 2 - 0.01) continue;
    p.setX(i, p.getX(i) * (1 + (hash(seed + i) - 0.5) * 0.25));
    p.setZ(i, p.getZ(i) * (1 + (hash(seed * 2 + i) - 0.5) * 0.25));
  }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, T(col, true));
  m.position.y = h / 2;
  g.add(m);
  if (snow) {
    const cap = new THREE.Mesh(new THREE.ConeGeometry(w * 0.22, h * 0.45, 9, 1), T(0xffffff, true));
    cap.position.y = h * 0.78;
    g.add(cap);
  }
  return g;
}

function volcano(): THREE.Group {
  const g = new THREE.Group();
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(22, 70, 70, 14, 3), T(0x4a3450, true));
  cone.position.y = 35;
  g.add(cone);
  const glow = new THREE.Mesh(new THREE.CylinderGeometry(18, 18, 2, 14), T(0xff8a2a, false, 0xff6a00, 1));
  glow.position.y = 70.5;
  g.add(glow);
  for (let i = 0; i < 4; i++) {
    const a = -0.9 + i * 0.6;
    const pts = [V(Math.sin(a) * 20, 70, Math.cos(a) * 20 + 6), V(Math.sin(a) * 42, 36, Math.cos(a) * 42 + 8), V(Math.sin(a) * 66, 2, Math.cos(a) * 66 + 8)];
    const lava = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 2.6, 6, false), T(0xffa040, false, 0xff6a00, 1));
    g.add(lava);
  }
  const smoke: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const s = new THREE.Mesh(PUFF, T(i % 2 ? 0x8a7a92 : 0x6a5a76));
    s.scale.setScalar(10 + i * 3);
    s.position.set(Math.sin(i) * 8, 82 + i * 14, 0);
    s.name = 'smoke';
    g.add(s);
    smoke.push(s);
  }
  return g;
}

export function cloud(seed: number, col: number, dark = false): THREE.Mesh {
  const list: THREE.BufferGeometry[] = [];
  const n = 6 + Math.floor(hash(seed) * 4);
  for (let i = 0; i < n; i++) {
    const s = 7 + hash(seed + i) * 7;
    list.push(placed(PUFF, (i - n / 2) * 7 + hash(seed * 3 + i) * 3, Math.sin((i / (n - 1)) * Math.PI) * 6 + hash(i + seed) * 2, hash(seed + i * 7) * 6, s, s * 0.8, s));
  }
  list.push(placed(SPH_LO, 0, -1, 2, n * 4, 3, 7));
  const m = new THREE.Mesh(merge(list), toon(col, { fog: false, emissive: dark ? 0 : col, emissiveIntensity: dark ? 0 : 0.35 }));
  return m;
}

export interface SetPieceGroup { group: THREE.Group; animate: (t: number) => void }

/** Build the backdrop for a biome. Coordinates are relative to the camera. */
export function buildSet(kind: string): SetPieceGroup {
  const g = new THREE.Group();
  let animate = (_t: number): void => {};
  const at = (o: THREE.Object3D, x: number, y: number, z: number, ry = 0): void => { o.position.set(x, y, z); o.rotation.y = ry; g.add(o); };
  switch (kind) {
    case 'cove': {
      const main = island(110, 0xd9a35f, 3, { palms: 8, beach: true });
      const lh = lighthouse(26, false);
      lh.position.set(24, 30, -4);
      main.add(lh);
      at(main, -95, -6, -330, 0.3);
      at(island(60, 0xc98f52, 7, { palms: 3, beach: true }), -230, -5, -250, 0.6);
      at(island(80, 0xd9a35f, 11, { palms: 5, beach: true }), 120, -6, -330, -0.2);
      break;
    }
    case 'coral': {
      at(island(120, 0xd8b070, 21, { palms: 10, beach: true }), -130, -6, -310, 0.2);
      at(island(70, 0xd8b070, 23, { palms: 5, beach: true }), 110, -5, -320, -0.4);
      at(island(40, 0xc9a060, 25, { palms: 2, beach: true }), -250, -4, -220, 0.8);
      break;
    }
    case 'night': {
      const main = island(140, 0x2a2a5a, 31, { palms: 8, beach: false, green: false });
      const lh = lighthouse(30, true);
      lh.position.set(-30, 35, 0);
      main.add(lh);
      at(main, -140, -6, -300, 0.2);
      at(island(70, 0x24244e, 33, { palms: 4, green: false }), 120, -6, -320, -0.3);
      const moonGlow = new THREE.Mesh(SPH, new THREE.MeshBasicMaterial({ color: 0x8a8aff, transparent: true, opacity: 0.18, fog: false, depthWrite: false }));
      moonGlow.scale.setScalar(36);
      at(moonGlow, 160, 175, -290);
      const moon = new THREE.Mesh(SPH, new THREE.MeshBasicMaterial({ color: 0xfff6d8, fog: false }));
      moon.scale.setScalar(20);
      at(moon, 160, 175, -290);
      animate = (t) => { const b = lh.getObjectByName('beam'); if (b) lh.rotation.y = t * 0.8; };
      break;
    }
    case 'storm': {
      for (let i = 0; i < 5; i++) {
        const st = mountain(30 + hash(i) * 20, 50 + hash(i + 3) * 45, 0x4e5868, false, 41 + i);
        at(st, -260 + i * 70 + (i > 2 ? 130 : 0), -4, -300 - hash(i * 5) * 40);
      }
      const lh = lighthouse(28, true);
      const rock = island(50, 0x55606e, 45, { green: false });
      rock.add(lh);
      lh.position.set(0, 14, 0);
      at(rock, -100, -6, -260);
      animate = (t) => { lh.rotation.y = t * 1.1; };
      break;
    }
    case 'arctic': {
      for (let i = 0; i < 7; i++) {
        const m = mountain(120 + hash(i) * 60, 90 + hash(i + 2) * 70, 0x6a7fa8, true, 51 + i);
        at(m, -330 + i * 110, -5, -330 - hash(i * 3) * 30);
      }
      const glacier = new THREE.Mesh(lumpy(1, 1, 0.08, 57), T(0xdff4ff, true));
      glacier.scale.set(70, 18, 22);
      at(glacier, -40, 2, -300);
      for (let i = 0; i < 4; i++) {
        const b = new THREE.Group();
        for (let k = 0; k < 3; k++) {
          const c = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 0), T(k === 1 ? 0xa8e0ff : 0xf4fbff, true));
          c.scale.setScalar(1.6 - k * 0.35);
          c.position.set((k - 1) * 1.3, 1 + (k === 1 ? 0.8 : 0), k * 0.3);
          c.rotation.set(k, i, k * 2);
          b.add(c);
        }
        b.scale.setScalar(6 + hash(i) * 5);
        at(b, -200 + i * 90, -2, -230 - hash(i + 4) * 50, i);
      }
      break;
    }
    case 'lava': {
      const v = volcano();
      at(v, -110, -6, -320, 0.2);
      at(island(90, 0x3a2a44, 61, { green: false }), 130, -6, -300);
      at(island(50, 0x3a2a44, 63, { green: false }), -260, -5, -240);
      animate = (t) => {
        v.children.forEach((c, k) => { if (c.name === 'smoke') { c.position.y = 82 + ((t * 6 + k * 14) % 84); c.scale.setScalar(10 + (c.position.y - 82) * 0.25); } });
      };
      break;
    }
  }
  return { group: g, animate };
}
