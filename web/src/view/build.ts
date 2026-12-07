// Helpers for code-built cartoon models. Every model is a handful of painted
// primitives merged into ONE geometry, drawn with one shared vertex-colour
// material, so a prop costs a single draw call however many parts it has.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Smooth-shaded cartoon material shared by every prop, the surfer and the scenery. */
export const MAT = new THREE.MeshLambertMaterial({ vertexColors: true });
/** Faceted variant for rocks, ice and cliffs. */
export const MAT_FLAT = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
/** Unlit variant for things that are their own light (lightning, glow, foam rings). */
export const MAT_GLOW = new THREE.MeshBasicMaterial({ vertexColors: true });

export interface PartOpts {
  /** position */ at?: [number, number, number];
  /** Euler rotation in radians */ rot?: [number, number, number];
  /** scale, one number or per axis */ scale?: number | [number, number, number];
}
/** Paint a geometry one colour and place it. Order: scale, rotate, move. */
export function part(geo: THREE.BufferGeometry, color: number, o: PartOpts = {}): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  g.deleteAttribute('uv');
  if (o.scale !== undefined) {
    const s = typeof o.scale === 'number' ? [o.scale, o.scale, o.scale] : o.scale;
    g.scale(s[0]!, s[1]!, s[2]!);
  }
  if (o.rot) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(o.rot[0], o.rot[1], o.rot[2])));
  if (o.at) g.translate(o.at[0], o.at[1], o.at[2]);
  const c = new THREE.Color(color);
  const n = g.getAttribute('position').count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
/** Merge painted parts into one geometry. */
export function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  return mergeGeometries(parts, false);
}
export const model = (parts: THREE.BufferGeometry[], mat: THREE.Material = MAT): THREE.Mesh => new THREE.Mesh(merge(parts), mat);

// Shorthand primitives (unit sizes; shape them with PartOpts.scale).
export const ball = (r = 1, seg = 12): THREE.BufferGeometry => new THREE.SphereGeometry(r, seg, Math.max(6, Math.round(seg * 0.7)));
export const box = (x = 1, y = 1, z = 1): THREE.BufferGeometry => new THREE.BoxGeometry(x, y, z);
export const cyl = (rTop = 1, rBot = 1, h = 1, seg = 12): THREE.BufferGeometry => new THREE.CylinderGeometry(rTop, rBot, h, seg);
export const cone = (r = 1, h = 1, seg = 10): THREE.BufferGeometry => new THREE.ConeGeometry(r, h, seg);
export const capsule = (r = 1, len = 1, seg = 8): THREE.BufferGeometry => new THREE.CapsuleGeometry(r, len, 4, seg);
export const rockGeo = (r = 1, detail = 0): THREE.BufferGeometry => new THREE.DodecahedronGeometry(r, detail);
export const torus = (r = 1, tube = 0.3, seg = 16): THREE.BufferGeometry => new THREE.TorusGeometry(r, tube, 8, seg);

/** Ring of white water around anything that sits in the wave. Lies in the surface plane (y = 0). */
export function foamRing(radius: number, color = 0xffffff): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  const n = 9;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const r = radius * (0.92 + 0.14 * Math.sin(i * 2.3));
    out.push(part(ball(1, 8), color, {
      scale: [radius * 0.36, 0.07, radius * 0.3], at: [Math.cos(a) * r, 0.03, Math.sin(a) * r], rot: [0, -a, 0],
    }));
  }
  return out;
}

/** Deterministic pseudo-random numbers for placing scenery (not gameplay). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A rounded limb from point a to point b (arms, legs, stalks). */
export function limb(a: [number, number, number], b: [number, number, number], r: number, color: number): THREE.BufferGeometry {
  const va = new THREE.Vector3(...a);
  const vb = new THREE.Vector3(...b);
  const len = va.distanceTo(vb);
  const g = new THREE.CapsuleGeometry(r, len, 3, 8);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize());
  g.applyQuaternion(q);
  const mid = va.add(vb).multiplyScalar(0.5);
  return part(g, color, { at: [mid.x, mid.y, mid.z] });
}
