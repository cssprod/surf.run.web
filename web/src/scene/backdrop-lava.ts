// Lava Tubes horizon: right of the channel, the landmark: a black volcano with
// a glowing crater, a smoke plume, and lava rivers running down to steaming
// deltas at the sea. Left, a headland of basalt columns with a lava fall.
// Embers drift over both.
import * as THREE from 'three';
import { ball, cyl, part, rng, rockGeo } from './build';
import { assemble, kit, spark, type Kit } from './backdrop-kit';

const BASALT = [0x3a2c32, 0x30252b, 0x221a1f];
const ASH_TOP = 0x6a5054;
const LAVA = [0xff5a10, 0xff8a1c, 0xffb83a];
const LAVA_HOT = 0xffe27a;
const SMOKE = [0x3a2a30, 0x4a3438, 0x5c4044];

/** A flat glowing strip from a to b (river segments). */
function strip(k: Kit, a: THREE.Vector3, b: THREE.Vector3, w: number, color: number): void {
  const d = b.clone().sub(a);
  const g = new THREE.BoxGeometry(w, d.length() * 1.18, 0.6);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  const m = a.clone().add(b).multiplyScalar(0.5);
  k.glow.push(part(g, color, { at: [m.x, m.y, m.z] }));
}

function volcano(k: Kit, x: number, z: number, rBot: number, rTop: number, H: number, seed: number): void {
  const r = rng(seed);
  const seg = 9;
  // body in three tiers, darker at the foot, ash-grey at the top
  const tiers: Array<[number, number, number]> = [[0, 0.45, BASALT[2]!], [0.45, 0.8, BASALT[0]!], [0.8, 1, ASH_TOP]];
  const rad = (t: number): number => rBot - (rBot - rTop) * t;
  for (const [t0, t1, c] of tiers) {
    k.flat.push(part(cyl(rad(t1), rad(t0), H * (t1 - t0), seg), c, { rot: [0, (r() - 0.5) * 0.3, 0], at: [x, H * (t0 + t1) / 2, z] }));
  }
  // lumpy flanks
  for (let i = 0; i < 10; i++) {
    // keep the flanks either side of the rivers, which run down the front
    const a = (i % 2 ? 1 : -1) * (0.85 + r() * 0.6);
    const t = r() * 0.45;
    const s = rBot * (0.1 + 0.08 * r());
    k.flat.push(part(rockGeo(1), BASALT[i % 3]!, { scale: [s * 1.4, s, s], rot: [r(), r() * 3, 0], at: [x + Math.sin(a) * rad(t) * 0.92, H * t, z + Math.cos(a) * rad(t) * 0.92] }));
  }
  // crater: glowing lava lake under a broken rim
  k.glow.push(part(cyl(rTop * 0.85, rTop * 0.85, 1.5, 12), LAVA[2]!, { at: [x, H + 0.2, z] }));
  k.glow.push(part(ball(1, 8), LAVA[1]!, { scale: [rTop * 0.9, rTop * 0.35, rTop * 0.6], at: [x, H + 1, z] }));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + r();
    const s = rTop * (0.18 + 0.1 * r());
    k.flat.push(part(rockGeo(1), ASH_TOP, { scale: [s, s * 0.8, s], rot: [r(), r() * 3, 0], at: [x + Math.sin(a) * rTop, H + s * 0.3, z + Math.cos(a) * rTop * 0.8] }));
  }
  // smoke plume drifting right
  for (let i = 0; i < 5; i++) {
    const s = rTop * (0.5 + i * 0.2);
    k.smooth.push(part(ball(1, 8), SMOKE[i % 3]!, { scale: [s * 1.3, s, s], at: [x + i * i * 1.8 + 3, H + 14 + i * rTop * 0.85, z - 12] }));
  }
  // a fountain of lava over the rim, so the crater reads from sea level
  k.glow.push(part(ball(1, 8), LAVA[1]!, { scale: [rTop * 0.95, rTop * 0.6, rTop * 0.6], at: [x, H + 3, z + 2] }));
  k.glow.push(part(ball(1, 6), LAVA_HOT, { scale: [rTop * 0.4, rTop * 0.9, rTop * 0.3], at: [x, H + 8, z + 3] }));
  // rivers down the camera-facing slope, widening toward the sea
  for (const a0 of [-0.42, 0.05, 0.5]) {
    const n = 8;
    let prev: THREE.Vector3 | null = null;
    for (let i = 0; i <= n; i++) {
      const t = 1 - i / n;
      const a = a0 + 0.12 * Math.sin(i * 1.7 + a0 * 5);
      const rr = rad(t) * 1.01 + 0.5;
      const p = new THREE.Vector3(x + Math.sin(a) * rr, H * t, z + Math.cos(a) * rr);
      if (prev) strip(k, prev, p, 2.2 + i * 0.45, LAVA[i % 2]!);
      prev = p;
    }
    // delta: a glowing fan where the lava meets the sea
    const ex = x + Math.sin(a0) * rBot, ez = z + Math.cos(a0) * rBot;
    k.glow.push(part(ball(1, 8), LAVA[0]!, { scale: [9, 1.4, 4], at: [ex, 0, ez + 2] }));
    k.glow.push(part(ball(1, 6), LAVA_HOT, { scale: [4, 1.2, 2], at: [ex, 0.6, ez + 4] }));
  }
}

/** A headland of hexagonal basalt columns, tallest at the back, with lighter tops. */
function columns(k: Kit, cx: number, cz: number, w: number, h: number, seed: number): void {
  const r = rng(seed);
  const rad = 4.2;
  for (let row = 0; row < 3; row++) {
    const n = Math.round(w / (rad * 1.75)) - row * 2;
    for (let i = 0; i < n; i++) {
      const x = cx + (i - (n - 1) / 2) * rad * 1.75 + (row % 2) * rad * 0.87;
      const z = cz - row * rad * 1.5;
      const edge = 1 - Math.abs(i / (n - 1) - 0.5) * 1.6;
      const hh = Math.min(h, h * (0.3 + 0.3 * row + 0.35 * edge) * (0.8 + 0.3 * r()));
      k.flat.push(part(cyl(rad, rad, hh, 6), BASALT[(i + row) % 3]!, { at: [x, hh / 2, z] }));
      k.flat.push(part(cyl(rad * 0.98, rad * 0.98, 0.8, 6), ASH_TOP, { at: [x, hh + 0.4, z] }));
    }
  }
}

export function lavaBackdrop(): THREE.Object3D {
  const k = kit();
  volcano(k, 88, -292, 70, 14, 100, 3);
  // low black hills beside the volcano
  for (const [x, z, s] of [[170, -300, 26], [205, -310, 18], [30, -270, 10]] as Array<[number, number, number]>) {
    k.flat.push(part(rockGeo(1), BASALT[0]!, { scale: [s * 1.8, s * 0.8, s], at: [x, 0, z] }));
  }
  // left headland with a lava fall over its face
  columns(k, -92, -262, 64, 44, 7);
  strip(k, new THREE.Vector3(-86, 34, -258), new THREE.Vector3(-85, 0, -256), 3.2, LAVA[1]!);
  k.glow.push(part(ball(1, 8), LAVA[0]!, { scale: [7, 1.2, 3], at: [-85, 0, -254] }));
  for (const [x, z, s] of [[-150, -288, 16], [-196, -300, 22]] as Array<[number, number, number]>) {
    k.flat.push(part(rockGeo(1), BASALT[1]!, { scale: [s * 1.6, s, s], at: [x, s * 0.2, z] }));
  }
  // embers: over the crater mostly, some drifting left on the wind
  const r = rng(77);
  for (let i = 0; i < 70; i++) {
    const near = i < 45;
    const x = near ? 88 + (r() - 0.5) * 70 + r() * 30 : (r() - 0.6) * 380;
    const y = near ? 92 + r() * 70 : 20 + r() * 90;
    spark(x, y, -284 + r() * 10, 0.5 + r() * 0.9, [LAVA[1]!, LAVA[2]!, LAVA_HOT][i % 3]!, k.glow);
  }
  return assemble(k);
}
