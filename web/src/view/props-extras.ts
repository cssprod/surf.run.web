// Biome events (gust, berg, bolt, vent) and power-ups (foil, magnet, nitro). See the contract in props.ts.
import * as THREE from 'three';
import { MAT, MAT_FLAT, MAT_GLOW, ball, box, capsule, cone, cyl, foamRing, merge, model, part, rng, torus } from './build';

type V3 = [number, number, number];
const FLAT: V3 = [Math.PI / 2, 0, 0]; // lay an XY-plane torus flat on the water

// ---------- local helpers ----------

/** Push every corner of a faceted solid a little, deterministically, so ice and rock look hand-cut. */
function jag(geo: THREE.BufferGeometry, amt: number, seed: number): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const p = g.getAttribute('position');
  const r = rng(seed);
  const moved = new Map<string, V3>();
  for (let i = 0; i < p.count; i++) {
    const key = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    let o = moved.get(key);
    if (!o) { o = [(r() - 0.5) * 2 * amt, (r() - 0.5) * 2 * amt, (r() - 0.5) * 2 * amt]; moved.set(key, o); }
    p.setXYZ(i, p.getX(i) + o[0], p.getY(i) + o[1], p.getZ(i) + o[2]);
  }
  g.computeVertexNormals();
  return g;
}

/** A tube along a smooth curve whose radius swells from r0 to rMid (at t = peak) and thins to r1. */
function taperTube(pts: THREE.Vector3[], r0: number, rMid: number, r1: number, peak = 0.35, segs = 36, radial = 6): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(pts);
  const g = new THREE.TubeGeometry(curve, segs, 1, radial, false);
  const p = g.getAttribute('position');
  const c = new THREE.Vector3();
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    curve.getPointAt(t, c);
    const r = t < peak ? r0 + (rMid - r0) * (t / peak) : rMid + (r1 - rMid) * ((t - peak) / (1 - peak));
    for (let j = 0; j <= radial; j++) {
      const k = i * (radial + 1) + j;
      p.setXYZ(k, c.x + (p.getX(k) - c.x) * r, c.y + (p.getY(k) - c.y) * r, c.z + (p.getZ(k) - c.z) * r);
    }
  }
  g.computeVertexNormals();
  return g;
}

/** A flat zigzag ribbon (lightning) through 2D points, half-width w(t) where t runs 0 (first point) to 1. */
function zigzag(pts: [number, number][], w: (t: number) => number, depth: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  const n = pts.length;
  const left: [number, number][] = [];
  const right: [number, number][] = [];
  pts.forEach(([x, y], i) => {
    const hw = w(i / (n - 1));
    left.push([x - hw, y]);
    right.push([x + hw, y]);
  });
  s.moveTo(left[0]![0], left[0]![1]);
  for (let i = 1; i < n; i++) s.lineTo(left[i]![0], left[i]![1]);
  for (let i = n - 1; i >= 0; i--) s.lineTo(right[i]![0], right[i]![1]);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false });
  g.translate(0, 0, -depth / 2);
  return g;
}

/** Thin glowing pickup halo lying around a power-up's middle. */
const halo = (color: number, r = 0.5): THREE.BufferGeometry => part(torus(r, 0.022, 32), color, { rot: FLAT });

/** Power-up root: body (lit) plus glow parts (unlit), spinning and bobbing. */
function pickup(body: THREE.BufferGeometry[], glow: THREE.BufferGeometry[], bodyMat: THREE.Material = MAT): THREE.Object3D {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(merge(body), bodyMat), new THREE.Mesh(merge(glow), MAT_GLOW));
  g.userData = { spin: 3, bob: 0.06 };
  return g;
}

// ---------- power-ups ----------

const FOIL = 0x2f6bff;
const FOIL_LIGHT = 0x8fb4ff;
const FOIL_DARK = 0x1a3a9a;

/** Hydrofoil: white board plate, mast, fuselage, a big swept gull wing and a small tail wing. */
function foil(): THREE.Object3D {
  const b: THREE.BufferGeometry[] = [];
  const wy = -0.2; // wing height; the model is centred on the origin
  b.push(part(ball(1, 14), 0xffffff, { scale: [0.15, 0.035, 0.26], at: [0, 0.3, 0.02] }));
  b.push(part(cyl(0.04, 0.05, 0.5, 10), FOIL, { scale: [1, 1, 2.4], at: [0, 0.05, 0.02] }));
  b.push(part(box(0.02, 0.38, 0.05), FOIL_LIGHT, { at: [0.035, 0.07, 0.07] }));
  b.push(part(capsule(0.05, 0.5, 10), FOIL, { rot: FLAT, at: [0, wy, 0.06] }));
  for (const s of [1, -1]) {
    // front wing half: swept back, tip raised; light top stripe; tail wing behind
    const rot: V3 = [0, -s * 0.38, s * 0.16];
    b.push(part(ball(1, 16), FOIL, { scale: [0.23, 0.05, 0.13], rot, at: [s * 0.17, wy, -0.06] }));
    b.push(part(ball(1, 12), FOIL_LIGHT, { scale: [0.17, 0.03, 0.06], rot, at: [s * 0.16, wy + 0.028, -0.08] }));
    b.push(part(ball(1, 10), FOIL_DARK, { scale: [0.12, 0.03, 0.06], rot: [0, -s * 0.3, -s * 0.1], at: [s * 0.1, wy + 0.01, 0.36] }));
  }
  return pickup(b, [halo(0x9ec0ff, 0.5)]);
}

const MAG = 0xff2f6b;
const MAG_DARK = 0xb3123f;

/** Horseshoe magnet with white pole tips. */
function magnet(): THREE.Object3D {
  const b: THREE.BufferGeometry[] = [];
  const R = 0.22;
  const T = 0.11;
  const y = 0.02;
  b.push(part(new THREE.TorusGeometry(R, T, 10, 18, Math.PI), MAG, { at: [0, 0.04 + y, 0] }));
  for (const s of [1, -1]) {
    b.push(part(cyl(T, T, 0.17, 14), MAG, { at: [s * R, -0.045 + y, 0] }));
    b.push(part(cyl(T + 0.006, T + 0.006, 0.03, 14), MAG_DARK, { at: [s * R, -0.14 + y, 0] }));
    b.push(part(cyl(T + 0.004, T + 0.004, 0.14, 14), 0xffffff, { at: [s * R, -0.225 + y, 0] }));
    // glossy streak on both faces
    b.push(part(new THREE.TorusGeometry(R + 0.02, 0.028, 6, 10, Math.PI * 0.42), 0xffa3c0, { rot: [0, 0, Math.PI * 0.52], at: [0, 0.04 + y, s * 0.075] }));
  }
  return pickup(b, [halo(0xff9ab8, 0.5)]);
}

const NITRO = 0xff9a1f;
const NITRO_DARK = 0xff5a1f;

/** Boost bottle: orange canister, white cap and band, lightning chevron, fins and a flame. */
function nitro(): THREE.Object3D {
  const b: THREE.BufferGeometry[] = [];
  const g: THREE.BufferGeometry[] = [];
  const y = 0.14;
  b.push(part(cyl(0.17, 0.17, 0.4, 18), NITRO, { at: [0, y, 0] }));
  b.push(part(ball(0.17, 18), NITRO, { scale: [1, 0.75, 1], at: [0, 0.2 + y, 0] }));
  b.push(part(cyl(0.065, 0.085, 0.08, 12), 0xffffff, { at: [0, 0.35 + y, 0] }));
  b.push(part(cyl(0.176, 0.176, 0.045, 18), 0xffffff, { at: [0, 0.14 + y, 0] }));
  b.push(part(cyl(0.11, 0.15, 0.1, 12), 0x3a3f4a, { at: [0, -0.25 + y, 0] }));
  b.push(part(box(0.03, 0.36, 0.03), 0xffd9b0, { at: [-0.1, 0.0 + y, 0.13] }));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
    b.push(part(box(0.025, 0.2, 0.13), NITRO_DARK, { rot: [0, -a, 0.0], at: [Math.cos(a) * 0.2, -0.12 + y, Math.sin(a) * 0.2] }));
  }
  // lightning bolt badge on front and back
  const icon = new THREE.Shape();
  const pts: [number, number][] = [[-0.01, 0.16], [0.075, 0.16], [0.025, 0.035], [0.085, 0.035], [-0.045, -0.17], [-0.005, -0.02], [-0.07, -0.02]];
  icon.moveTo(pts[0]![0], pts[0]![1]);
  for (const [px, py] of pts.slice(1)) icon.lineTo(px, py);
  icon.closePath();
  const badge = new THREE.ExtrudeGeometry(icon, { depth: 0.06, bevelEnabled: false });
  for (const s of [1, -1]) {
    b.push(part(badge, 0xffffff, { rot: [0, s > 0 ? 0 : Math.PI, 0], at: [0, -0.02 + y, s * 0.13] }));
  }
  // flame out of the nozzle
  g.push(part(cone(0.13, 0.3, 12), 0xff5a1f, { rot: [Math.PI, 0, 0], at: [0, -0.44 + y, 0] }));
  g.push(part(cone(0.075, 0.38, 10), 0xffe14a, { rot: [Math.PI, 0, 0], at: [0, -0.47 + y, 0] }));
  g.push(halo(0xffd08a, 0.5));
  return pickup(b, g);
}

// ---------- biome events ----------

/** Wind gust: three curled white-blue swooshes over a small spray whirl. */
function gust(): THREE.Object3D {
  const p: THREE.BufferGeometry[] = [];
  const swoosh = (x0: number, x1: number, y: number, z: number, R: number, color: number, flip = 1): void => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 4; i++) pts.push(new THREE.Vector3(flip * (x0 + ((x1 - x0) * i) / 4), y + Math.sin(i * 0.9) * 0.03, z));
    for (let k = 1; k <= 11; k++) {
      const a = -Math.PI / 2 + k * (Math.PI / 4.5);
      const r = R * (1 - 0.55 * (k / 11));
      pts.push(new THREE.Vector3(flip * (x1 + Math.cos(a) * r), y + R + Math.sin(a) * r, z));
    }
    p.push(part(taperTube(pts, 0.012, 0.07, 0.022, 0.4, 34, 6), color));
  };
  swoosh(-0.95, 0.25, 0.35, 0.18, 0.24, 0xffffff);
  swoosh(-0.7, 0.45, 0.8, -0.12, 0.28, 0xd8ecff, -1);
  swoosh(-0.85, 0.15, 1.25, 0.05, 0.2, 0xb8dcff);
  // a little spray whirl on the water: two curled arcs and a few droplets
  for (const [r, a0, c] of [[0.55, 0, 0xffffff], [0.35, Math.PI, 0xd8ecff]] as const) {
    p.push(part(new THREE.TorusGeometry(r, 0.045, 5, 18, Math.PI * 1.2), c, { rot: [Math.PI / 2, 0, a0], at: [0, 0.04, 0], scale: [1, 1, 0.5] }));
  }
  const r = rng(7);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    p.push(part(ball(0.045 + r() * 0.03, 6), 0xffffff, { at: [Math.cos(a) * 0.62, 0.1 + r() * 0.2, Math.sin(a) * 0.62] }));
  }
  const m = model(p, MAT_GLOW);
  m.userData = { spin: 0.8 };
  return m;
}

/** Iceberg outside the channel: angular white peaks with blue faceted shade, a dark waterline band and foam. */
function berg(): THREE.Object3D {
  const p: THREE.BufferGeometry[] = [];
  const ice = (seed: number): THREE.BufferGeometry => jag(new THREE.IcosahedronGeometry(1, 0), 0.22, seed);
  p.push(part(ice(1), 0x2f7fc9, { scale: [4.2, 1.0, 3.6], at: [0.2, -0.05, 0] }));
  p.push(part(ice(10), 0x5aa8e6, { scale: [3.6, 0.9, 3.1], rot: [0, 0.7, 0], at: [0, 0.25, 0.1] }));
  p.push(part(ice(2), 0xffffff, { scale: [2.2, 4.2, 2.0], rot: [0, 0.4, 0.06], at: [0.5, 3.6, -0.2] }));
  p.push(part(ice(3), 0xe6f6ff, { scale: [1.6, 2.8, 1.6], rot: [0, 1.1, -0.12], at: [-1.8, 2.6, 0.4] }));
  p.push(part(ice(4), 0xb5e0f7, { scale: [1.9, 1.9, 1.8], rot: [0, 0.3, 0], at: [2.3, 1.9, -0.1] }));
  p.push(part(ice(5), 0xd2eefc, { scale: [1.7, 1.2, 1.4], rot: [0, 0.8, 0], at: [-0.5, 1.4, 1.4] }));
  p.push(part(ice(6), 0x8fcdf0, { scale: [1.2, 1.0, 1.2], rot: [0, 0.2, 0], at: [-2.7, 1.0, -0.6] }));
  p.push(part(ice(7), 0xf4fbff, { scale: [0.9, 1.3, 0.9], rot: [0, 0.6, 0], at: [1.6, 4.9, 0.3] }));
  // floes
  p.push(part(ice(8), 0xe6f6ff, { scale: [0.6, 0.3, 0.5], at: [3.9, 0.1, 1.6] }));
  p.push(part(ice(9), 0xd2eefc, { scale: [0.45, 0.25, 0.4], at: [-3.6, 0.08, 1.8] }));
  p.push(...foamRing(4.1));
  return model(p, MAT_FLAT);
}

/** Lightning strike: jagged yellow bolt with a white core, down into a splash ring. */
function bolt(): THREE.Object3D {
  const p: THREE.BufferGeometry[] = [];
  const main: [number, number][] = [[0.15, 4.3], [-0.3, 3.4], [0.15, 3.05], [-0.35, 2.0], [0.2, 1.6], [-0.15, 0.7], [0.08, 0.45], [0, 0.1]];
  const width = (t: number): number => 0.17 * (1 - t) + 0.03 * t;
  p.push(part(zigzag(main, width, 0.16), 0xffd21a));
  p.push(part(zigzag(main, (t) => width(t) * 0.42, 0.24), 0xfffbe0));
  const fork: [number, number][] = [[0.15, 3.05], [0.6, 2.45], [0.45, 2.1], [0.75, 1.6]];
  const fw = (t: number): number => 0.09 * (1 - t) + 0.02 * t;
  p.push(part(zigzag(fork, fw, 0.12), 0xffd21a));
  p.push(part(zigzag(fork, (t) => fw(t) * 0.4, 0.2), 0xfffbe0));
  // impact: flash, splash ring, spray
  p.push(part(ball(1, 14), 0xffffff, { scale: [0.42, 0.12, 0.42], at: [0, 0.04, 0] }));
  p.push(part(torus(0.62, 0.07, 24), 0xfff3a0, { rot: FLAT, at: [0, 0.06, 0] }));
  p.push(...foamRing(1.0));
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.3;
    const out = 0.55;
    p.push(part(cone(0.06, 0.42, 6), i % 2 ? 0xffffff : 0xfff3a0, {
      rot: [Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6], at: [Math.cos(a) * out, 0.22, Math.sin(a) * out],
    }));
  }
  return model(p, MAT_GLOW);
}

/** Light ring of white water: fewer, lower-poly blobs than build.ts foamRing. */
function foamLite(radius: number, n: number, color = 0xffffff): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const r = radius * (0.94 + 0.1 * Math.sin(i * 2.3));
    out.push(part(ball(1, 7), color, { scale: [radius * 0.4, 0.07, radius * 0.28], at: [Math.cos(a) * r, 0.03, Math.sin(a) * r], rot: [0, -a, 0] }));
  }
  return out;
}

/** Steam vent: basalt rim breaking the surface, orange glowing core, white steam cloud. */
function vent(): THREE.Object3D {
  const lit: THREE.BufferGeometry[] = [];
  const glow: THREE.BufferGeometry[] = [];
  lit.push(part(torus(0.84, 0.24, 16), 0x3a3438, { scale: [1, 1, 0.55], rot: FLAT, at: [0, 0.03, 0] }));
  const r = rng(11);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + r() * 0.4;
    const s = 0.19 + r() * 0.1;
    // jag() leaves face normals, so the basalt reads faceted even with the smooth material
    lit.push(part(jag(new THREE.DodecahedronGeometry(1, 0), 0.15, 20 + i), i % 2 ? 0x5a5156 : 0x2c272b, {
      scale: [s * 1.25, s * 0.9, s], rot: [0, -a, 0], at: [Math.cos(a) * 0.92, 0.1, Math.sin(a) * 0.92],
    }));
  }
  lit.push(...foamLite(1.2, 9));
  // steam: a rising cloud that widens and leans a little, warm where the glow lights it
  const puffs: [number, number, number, number, number][] = [
    [0, 0.42, 0, 0.26, 0xffd2b8],
    [-0.2, 0.82, 0.05, 0.27, 0xf3f6f8], [0.2, 0.8, -0.04, 0.3, 0xffffff],
    [0.0, 1.22, 0.06, 0.36, 0xffffff], [-0.3, 1.38, -0.05, 0.25, 0xeef2f5], [0.36, 1.42, 0.0, 0.27, 0xf3f6f8],
    [0.12, 1.7, 0.0, 0.28, 0xffffff],
  ];
  for (const [x, y, z, rad, c] of puffs) lit.push(part(ball(rad, 10), c, { at: [x, y, z] }));
  glow.push(part(cyl(0.72, 0.72, 0.04, 20), 0xff5a14, { at: [0, 0.0, 0] }));
  glow.push(part(cyl(0.45, 0.5, 0.04, 16), 0xff9a1f, { at: [0, 0.02, 0] }));
  glow.push(part(ball(1, 12), 0xfff0a0, { scale: [0.24, 0.07, 0.24], at: [0, 0.04, 0] }));
  const g = new THREE.Group();
  g.add(new THREE.Mesh(merge(lit), MAT), new THREE.Mesh(merge(glow), MAT_GLOW));
  return g;
}

export const EXTRAS: Record<string, () => THREE.Object3D> = { gust, berg, bolt, vent, foil, magnet, nitro };
