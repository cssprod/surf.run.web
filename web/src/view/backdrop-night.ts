// Bioluminescent Night horizon: a dark island in moonlight. Right of the
// channel, a hill with a lighthouse whose lamp throws two faint beams, and a
// little village with warm windows at its foot. Left, a low islet with a
// fisher's hut. Stars fill the sky above (the moon itself is the sky's sun sprite).
import type * as THREE from 'three';
import { ball, box, cone, cyl, part, rng, rockGeo } from './build';
import { assemble, farPalm, kit, spark, tower, type Kit } from './backdrop-kit';

const ROCK = [0x1a2148, 0x222a58, 0x151b3c];
const HILL = [0x1d2d5a, 0x243868];
const SAND = 0x3a4678;
const WALL = [0x3a3a66, 0x44406e];
const ROOF = 0x5a2f4a;
const PALM_TRUNK = 0x2a2440;
const PALM_LEAF: [number, number] = [0x1d4a5a, 0x16404e];
const WINDOW = [0xffc35a, 0xffa83a, 0xffd982];

function isle(k: Kit, cx: number, cz: number, w: number, h: number, seed: number): void {
  const r = rng(seed);
  k.smooth.push(part(cyl(w * 0.6, w * 0.64, 1.6, 16), SAND, { at: [cx, 0.3, cz], scale: [1, 1, 0.4] }));
  // plankton glowing where the swell breaks on the shore
  k.glow.push(part(cyl(w * 0.66, w * 0.7, 0.9, 16), 0x0c4a52, { at: [cx, 0.1, cz], scale: [1, 1, 0.42] }));
  k.smooth.push(part(ball(1, 10), HILL[0]!, { scale: [w * 0.42, h, w * 0.22], at: [cx + w * 0.05, 0, cz - 4] }));
  k.smooth.push(part(ball(1, 8), HILL[1]!, { scale: [w * 0.26, h * 0.7, w * 0.16], at: [cx - w * 0.2, 0, cz] }));
  for (let i = 0; i < 9; i++) {
    const t = r() - 0.5;
    const s = w * (0.05 + 0.06 * r()) * (1.2 - Math.abs(t));
    k.flat.push(part(rockGeo(1), ROCK[i % ROCK.length]!, { scale: [s * 1.3, s * (1 + r()), s], rot: [r(), r() * 3, 0], at: [cx + t * w * 0.95, s * 0.4, cz + w * 0.1 + r() * 4] }));
  }
}

/** A cottage: walls, a pitched roof and lit windows facing the sea. */
function cottage(k: Kit, x: number, y: number, z: number, s: number, seed: number): void {
  const r = rng(seed);
  k.flat.push(part(box(s, s * 0.7, s * 0.7), WALL[seed % 2]!, { at: [x, y + s * 0.35, z] }));
  k.flat.push(part(cone(s * 0.78, s * 0.5, 4), ROOF, { rot: [0, Math.PI / 4, 0], scale: [1, 1, 0.72], at: [x, y + s * 0.95, z] }));
  const n = 2;
  for (let i = 0; i < n; i++) {
    const wx = x + (n === 1 ? 0 : (i - 0.5) * s * 0.45);
    k.glow.push(part(box(s * 0.2, s * 0.22, 0.1), WINDOW[Math.floor(r() * 3)]!, { at: [wx, y + s * 0.38, z + s * 0.36] }));
  }
}

export function nightBackdrop(): THREE.Object3D {
  const k = kit();
  // landmark island and lighthouse
  isle(k, 80, -258, 120, 34, 5);
  tower(70, 26, -262, 56, [0xe8eefc, 0x9a3a4a], 0x9a3a4a, 0xfff2b0, k.smooth, k.glow);
  // the lamp's glow and two beams, additive so dark colours read as faint light
  const ly = 26 + 56 * 0.79;
  k.glow.push(part(ball(1, 8), 0x6a5a28, { scale: [9, 7, 2], at: [70, ly, -258] }));
  k.glow.push(part(cone(7, 110, 8), 0x1c1a0c, { rot: [0, 0, Math.PI / 2 - 0.05], at: [70 + 55, ly - 2.5, -262] }));
  k.glow.push(part(cone(5.5, 80, 8), 0x16140a, { rot: [0, 0, -Math.PI / 2 - 0.08], at: [70 - 40, ly + 3, -262] }));
  // the village at the foot of the hill
  [[32, 2, -236, 11], [46, 5, -242, 13], [100, 7, -242, 12], [116, 3, -238, 10], [130, 2, -246, 11]].forEach(([x, y, z, s], i) => cottage(k, x!, y!, z!, s!, i + 3));
  [[24, 2, -236, 22, -0.35], [56, 10, -248, 26, 0.3], [140, 4, -246, 24, 0.4], [92, 16, -252, 20, -0.2]].forEach(([x, y, z, h, l]) => farPalm(x!, y!, z!, h!, l!, k.smooth, PALM_TRUNK, PALM_LEAF));
  // left islet with a fisher's hut
  isle(k, -88, -276, 62, 13, 17);
  cottage(k, -82, 4, -262, 10, 2);
  farPalm(-104, 3, -266, 22, -0.4, k.smooth, PALM_TRUNK, PALM_LEAF);
  farPalm(-66, 2, -262, 18, 0.35, k.smooth, PALM_TRUNK, PALM_LEAF);
  isle(k, -170, -300, 30, 6, 29);
  // stars: small points high in the sky, a few brighter ones
  const r = rng(91);
  const [mx, my, mz] = [0.4, 0.5, -0.76]; // the moon, as themes.ts places it
  for (let i = 0; i < 190; i++) {
    const x = (r() - 0.5) * 520;
    const y = 45 + Math.pow(r(), 0.7) * 170;
    const big = r() < 0.12;
    const len = Math.hypot(x, y, 305);
    if ((x * mx + y * my - 305 * mz) / len > 0.93) continue;    // keep the moon's halo clear
    spark(x, y, -310 + r() * 10, big ? 1.5 + r() : 0.6 + r() * 0.6, big ? 0xfff6d8 : r() < 0.5 ? 0xbfd8ff : 0xe8eeff, k.glow);
  }
  return assemble(k, true);
}
