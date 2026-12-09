// Sunset Cove horizon: the owner's painted plate (bottom of this file). The
// code-built island above it is the earlier version.
import * as THREE from 'three';
import { art } from './sprites';
import { MAT, MAT_FLAT, ball, cone, cyl, merge, part, rng, rockGeo } from './build';

const ROCK = [0xd99a5b, 0xc9834a, 0xe6b072, 0xb8713f];
const GREEN = [0x3fae3a, 0x58c244, 0x2f9438];

/** A palm: curved trunk and a crown of drooping fronds. Height in metres. */
export function palm(x: number, y: number, z: number, h: number, lean: number, smooth: THREE.BufferGeometry[]): void {
  const n = 5;
  let px = x, py = y;
  for (let i = 0; i < n; i++) {
    const a = lean * (i / n);
    const seg = h / n;
    smooth.push(part(cyl(0.035 * h, 0.045 * h, seg * 1.1, 6), 0x9a6a3c, { rot: [0, 0, -a], at: [px + Math.sin(a) * seg / 2, py + Math.cos(a) * seg / 2, z] }));
    px += Math.sin(a) * seg; py += Math.cos(a) * seg;
  }
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    smooth.push(part(ball(1, 6), i % 2 ? 0x3fae3a : 0x2f9438, {
      scale: [h * 0.34, h * 0.035, h * 0.09], rot: [0, a, -0.45],
      at: [px + Math.cos(a) * h * 0.26, py - h * 0.08, z - Math.sin(a) * h * 0.26],
    }));
  }
  smooth.push(part(ball(h * 0.06, 6), 0x6b4a2a, { at: [px, py - h * 0.03, z] }));
}

function island(cx: number, cz: number, w: number, h: number, seed: number, flat: THREE.BufferGeometry[], smooth: THREE.BufferGeometry[], palms: number): void {
  const r = rng(seed);
  // beach
  smooth.push(part(cyl(w * 0.62, w * 0.7, 3, 20), 0xf4dca0, { at: [cx, 0.5, cz], scale: [1, 1, 0.55] }));
  // cliffs: a pile of faceted boulders, taller toward the middle
  for (let i = 0; i < 16; i++) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * w * 0.42;
    const k = 1 - d / (w * 0.5);
    const s = w * (0.1 + 0.14 * r());
    flat.push(part(rockGeo(1), ROCK[i % ROCK.length]!, {
      scale: [s, s * (0.9 + 1.5 * k) * (h / w) * 2.2, s * 0.8], rot: [r() * 0.5, r() * 3, r() * 0.4],
      at: [cx + Math.cos(a) * d, h * 0.3 * k + s * 0.2, cz + Math.sin(a) * d * 0.5],
    }));
  }
  // bush on top
  for (let i = 0; i < 12; i++) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * w * 0.33;
    const k = 1 - d / (w * 0.5);
    const s = w * (0.07 + 0.07 * r());
    smooth.push(part(ball(1, 7), GREEN[i % GREEN.length]!, { scale: [s, s * 0.7, s * 0.8], at: [cx + Math.cos(a) * d, h * (0.45 + 0.4 * k), cz + Math.sin(a) * d * 0.5] }));
  }
  for (let i = 0; i < palms; i++) {
    const a = r() * Math.PI * 2;
    const d = (0.2 + 0.75 * r()) * w * 0.42;
    const k = 1 - d / (w * 0.5);
    palm(cx + Math.cos(a) * d, h * (0.25 + 0.55 * k), cz + Math.sin(a) * d * 0.5, w * (0.16 + 0.1 * r()), (r() - 0.5) * 1.2, smooth);
  }
  // rocks standing in the shallows
  for (let i = 0; i < 4; i++) {
    const s = w * (0.04 + 0.04 * r());
    flat.push(part(rockGeo(1), ROCK[i % ROCK.length]!, { scale: [s, s * 1.5, s], rot: [0, r() * 3, 0], at: [cx + (r() - 0.5) * w * 1.3, s * 0.6, cz + w * 0.3 + r() * 8] }));
  }
}

function lighthouse(x: number, y: number, z: number, h: number, smooth: THREE.BufferGeometry[]): void {
  const bands = 5;
  for (let i = 0; i < bands; i++) {
    const r0 = h * (0.13 - 0.012 * i);
    const r1 = h * (0.13 - 0.012 * (i + 1));
    smooth.push(part(cyl(r1, r0, (h * 0.7) / bands, 14), i % 2 ? 0xffffff : 0xe2452f, { at: [x, y + ((i + 0.5) * h * 0.7) / bands, z] }));
  }
  smooth.push(part(cyl(h * 0.1, h * 0.1, h * 0.03, 14), 0x2b3a4a, { at: [x, y + h * 0.715, z] }));   // gallery
  smooth.push(part(cyl(h * 0.06, h * 0.06, h * 0.13, 10), 0xfff2a8, { at: [x, y + h * 0.79, z] }));   // lamp room
  smooth.push(part(cone(h * 0.09, h * 0.12, 12), 0xe2452f, { at: [x, y + h * 0.915, z] }));           // roof
  smooth.push(part(ball(h * 0.018, 6), 0xe2452f, { at: [x, y + h * 0.985, z] }));
}

/** The island built from primitives; kept for the lab and as a fallback. */
export function coveIsland(): THREE.Object3D {

  const flat: THREE.BufferGeometry[] = [];
  const smooth: THREE.BufferGeometry[] = [];
  island(64, -250, 120, 46, 7, flat, smooth, 9);
  lighthouse(72, 40, -252, 62, smooth);
  island(-92, -280, 58, 20, 21, flat, smooth, 5);
  island(-150, -300, 30, 9, 33, flat, smooth, 2);
  const g = new THREE.Group();
  const nofog = (m: THREE.Material): THREE.Material => { const c = m.clone(); (c as THREE.MeshLambertMaterial).fog = false; return c; };
  g.add(new THREE.Mesh(merge(flat), nofog(MAT_FLAT)), new THREE.Mesh(merge(smooth), nofog(MAT)));
  return g;
}

// The painted horizon from the owner's background plate: sky, sun, clouds and
// the lighthouse island (web/public/art/cove-horizon.webp, PLATE_W x PLATE_H px,
// its sea horizon PLATE_HORIZON of the way down). Stood 300 m off with the
// horizon row at y = 0; its edges fade into the sky dome and the sea.
const PLATE_W = 1536;
const PLATE_H = 967;
const PLATE_HORIZON = 0.9648;
const WIDTH_M = 330;

export function coveBackdrop(): THREE.Object3D {
  const h = (WIDTH_M * PLATE_H) / PLATE_W;
  const geo = new THREE.PlaneGeometry(WIDTH_M, h).translate(0, h * (PLATE_HORIZON - 0.5), 0);
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: art('cove-horizon'), transparent: true, fog: false, depthWrite: false }));
  m.position.set(0, 0, -300);
  return m;
}
