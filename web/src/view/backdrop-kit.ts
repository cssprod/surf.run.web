// Shared bits for the biome horizons (backdrop-*.ts): cheap far-distance
// parts and the three-mesh assembly. Everything here is sized for 200 to 320 m
// away, so it is low-poly on purpose.
import * as THREE from 'three';
import { MAT, MAT_FLAT, MAT_GLOW, cone, cyl, merge, part } from './build';

/** A coarse leaf blade: reads as a frond at 250 m for 20 triangles. */
const FROND = new THREE.SphereGeometry(1, 5, 3);

/** Parts for one backdrop, by material. */
export interface Kit { flat: THREE.BufferGeometry[]; smooth: THREE.BufferGeometry[]; glow: THREE.BufferGeometry[] }
export const kit = (): Kit => ({ flat: [], smooth: [], glow: [] });

/** Copy of a shared material that ignores the depth fog (the backdrop is past it). */
export function nofog(m: THREE.Material): THREE.Material {
  const c = m.clone();
  (c as THREE.MeshLambertMaterial).fog = false;
  return c;
}

/**
 * One mesh per material, at most three. `additiveGlow` draws the glow parts
 * additively, so a dark vertex colour reads as a faint light (beams, haze)
 * and a bright one as a lamp.
 */
export function assemble(k: Kit, additiveGlow = false): THREE.Group {
  const g = new THREE.Group();
  if (k.flat.length) g.add(new THREE.Mesh(merge(k.flat), nofog(MAT_FLAT)));
  if (k.smooth.length) g.add(new THREE.Mesh(merge(k.smooth), nofog(MAT)));
  if (k.glow.length) {
    const m = nofog(MAT_GLOW) as THREE.MeshBasicMaterial;
    if (additiveGlow) { m.blending = THREE.AdditiveBlending; m.transparent = true; m.depthWrite = false; }
    g.add(new THREE.Mesh(merge(k.glow), m));
  }
  return g;
}

/**
 * A far-away palm: a three-piece curved trunk and six drooping fronds.
 * About 180 triangles, a third of the cove palm, which is meant to be seen closer.
 */
export function farPalm(x: number, y: number, z: number, h: number, lean: number, out: THREE.BufferGeometry[],
  trunk = 0x9a6a3c, leaf: [number, number] = [0x3fae3a, 0x2f9438]): void {
  const n = 3;
  let px = x, py = y;
  for (let i = 0; i < n; i++) {
    const a = lean * ((i + 0.5) / n);
    const seg = h / n;
    out.push(part(cyl(0.035 * h, 0.05 * h, seg * 1.12, 5), trunk, { rot: [0, 0, -a], at: [px + Math.sin(a) * seg / 2, py + Math.cos(a) * seg / 2, z] }));
    px += Math.sin(a) * seg; py += Math.cos(a) * seg;
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    out.push(part(FROND, leaf[i % 2]!, {
      scale: [h * 0.36, h * 0.04, h * 0.1], rot: [0, a, -0.5],
      at: [px + Math.cos(a) * h * 0.27, py - h * 0.08, z - Math.sin(a) * h * 0.27],
    }));
  }
}

/** A tiny bright point for stars and embers (8 triangles). */
export function spark(x: number, y: number, z: number, s: number, color: number, out: THREE.BufferGeometry[]): void {
  out.push(part(new THREE.OctahedronGeometry(1, 0), color, { scale: [s, s, s * 0.5], at: [x, y, z] }));
}

/** Banded lighthouse tower with a lamp room. Body parts go to `body`, the lamp to `lamp` (glow, or body when lit by day). */
export function tower(x: number, y: number, z: number, h: number, bands: [number, number], roof: number, lampColor: number,
  body: THREE.BufferGeometry[], lamp: THREE.BufferGeometry[], tilt = 0): void {
  const n = 5;
  const place = (px: number, py: number): [number, number, number] => [x + px * Math.cos(tilt) - py * Math.sin(tilt), y + px * Math.sin(tilt) + py * Math.cos(tilt), z];
  for (let i = 0; i < n; i++) {
    const r0 = h * (0.13 - 0.012 * i);
    const r1 = h * (0.13 - 0.012 * (i + 1));
    body.push(part(cyl(r1, r0, (h * 0.7) / n, 10), i % 2 ? bands[1] : bands[0], { rot: [0, 0, tilt], at: place(0, ((i + 0.5) * h * 0.7) / n) }));
  }
  body.push(part(cyl(h * 0.1, h * 0.1, h * 0.03, 10), 0x2b3a4a, { rot: [0, 0, tilt], at: place(0, h * 0.715) }));
  lamp.push(part(cyl(h * 0.06, h * 0.06, h * 0.13, 8), lampColor, { rot: [0, 0, tilt], at: place(0, h * 0.79) }));
  body.push(part(cone(h * 0.09, h * 0.12, 10), roof, { rot: [0, 0, tilt], at: place(0, h * 0.915) }));
}
