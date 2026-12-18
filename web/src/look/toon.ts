// Toon materials, outlines and small geometry helpers for the cartoon look
// (docs/ART_DIRECTION.md section 3). Every mesh that should read as a
// gameplay object or character gets a soft 3-step toon ramp and a dark,
// colour-tinted inverted-hull outline.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Soft three-step light ramp: shadow, mid, lit. */
const RAMP = (() => {
  const steps = [150, 205, 255];
  const data = new Uint8Array(steps.length * 4);
  steps.forEach((v, i) => data.set([v, v, v, 255], i * 4));
  const tex = new THREE.DataTexture(data, steps.length, 1, THREE.RGBAFormat);
  tex.minFilter = tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
})();

export interface ToonOpts {
  map?: THREE.Texture;
  emissive?: number;
  emissiveIntensity?: number;
  transparent?: boolean;
  opacity?: number;
  side?: THREE.Side;
  flat?: boolean;
  fog?: boolean;
}

export function toon(color: number, o: ToonOpts = {}): THREE.MeshToonMaterial {
  const m = new THREE.MeshToonMaterial({
    color,
    gradientMap: RAMP,
    map: o.map ?? null,
    emissive: o.emissive ?? 0,
    emissiveIntensity: o.emissiveIntensity ?? 1,
    transparent: o.transparent ?? false,
    opacity: o.opacity ?? 1,
    side: o.side ?? THREE.FrontSide,
    fog: o.fog ?? true,
    depthWrite: !(o.transparent && (o.opacity ?? 1) < 0.6),
  });
  // faceted look for rocks and ice (the toon shader honours FLAT_SHADED)
  if (o.flat) m.defines = { FLAT_SHADED: '' };
  return m;
}

const outlineCache = new Map<string, THREE.MeshBasicMaterial>();
/**
 * Inverted-hull outline: back faces pushed out along the normal. `width` is in
 * object units. Materials are shared per (colour, width) so pools stay cheap.
 */
export function outlineMat(width: number, color = 0x10243a, fog = true): THREE.MeshBasicMaterial {
  const key = `${color}:${width}:${fog}`;
  let m = outlineCache.get(key);
  if (!m) {
    m = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide, fog });
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\ntransformed += normalize(normal) * ${width.toFixed(4)};`,
      );
    };
    m.customProgramCacheKey = () => `outline-${width}`;
    outlineCache.set(key, m);
  }
  return m;
}

/** Add a mesh and its outline to `parent`. Returns the coloured mesh. */
export function part(
  parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, outline = 0.03,
  outlineColor = 0x10243a,
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  parent.add(m);
  if (outline > 0) {
    const o = new THREE.Mesh(geo, outlineMat(outline, outlineColor));
    m.add(o);
  }
  return m;
}

/** Bake a transform into a geometry clone (keeps the source untouched). */
export function placed(
  geo: THREE.BufferGeometry, x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0,
): THREE.BufferGeometry {
  const g = geo.clone();
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(sx, sy, sz),
  );
  g.applyMatrix4(m);
  return g;
}

/** Merge geometries that share attributes (all non-indexed or all indexed). */
export function merge(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const norm = list.map((g) => {
    const n = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(k)) n.deleteAttribute(k);
    return n;
  });
  const out = mergeGeometries(norm, false);
  if (!out) throw new Error('merge failed');
  return out;
}

/** Deterministic hash in [0, 1) for integer seeds (no Math.random in the view). */
export function hash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/** Lumpy, rounded "cartoon rock" / foam-puff geometry. */
export function lumpy(radius: number, detail: number, amount: number, seed: number): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(radius, detail);
  const p = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const k = 1 + amount * (Math.sin(v.x * 3.1 + seed) * Math.cos(v.y * 2.7 - seed) + Math.sin(v.z * 3.7 + seed * 2) * 0.5);
    v.multiplyScalar(k);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

/** A small canvas texture drawn by `draw` on a w x h canvas. */
export function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Round, soft-edged white sprite (droplets, sparkles, stars). */
export const DOT_TEX = canvasTex(64, 64, (g) => {
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 30);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.55, 'rgba(255,255,255,0.95)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
});

/** Four-point star sprite for sparkles. */
export const STAR_TEX = canvasTex(64, 64, (g) => {
  g.fillStyle = '#fff';
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const r = i % 2 ? 7 : 30;
    g.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r);
  }
  g.closePath();
  g.fill();
});
