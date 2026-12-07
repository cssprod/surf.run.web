// Coral Shallows horizon: low sandy atoll islets under a late-morning sun.
// Right of the channel, the landmark: a long islet with a tall palm grove and
// a thatched hut on stilts at the end of a wooden jetty. Left, a small islet
// with a few palms and rocks; far sand bars beyond.
import type * as THREE from 'three';
import { ball, box, cone, cyl, part, rng, rockGeo } from './build';
import { assemble, farPalm, kit, type Kit } from './backdrop-kit';

const SAND_TOP = 0xfbe7b0;
const SAND_BASE = 0xe8c47e;
const SHALLOW = 0x6fe6d6;
const ROCK = [0xe9d6b0, 0xd8bf94, 0xc7a87c];
const BUSH = [0x3fbf4a, 0x2fa63e, 0x5ccf4f];
const WOOD = 0x9a6438;
const WOOD_DARK = 0x6e4426;
const THATCH = 0xffdc6a;
const THATCH_DARK = 0xc9932e;

/** A low sand islet: wide pale shelf in the water, a sand mound, bushes, palms. */
function islet(k: Kit, cx: number, cz: number, w: number, h: number, seed: number, palms: number, palmH: number): void {
  const r = rng(seed);
  k.smooth.push(part(cyl(w * 0.62, w * 0.66, 0.6, 16), SHALLOW, { at: [cx, 0.1, cz], scale: [1, 1, 0.4] }));       // reef shelf
  k.smooth.push(part(cyl(w * 0.5, w * 0.54, 1.6, 16), SAND_BASE, { at: [cx, 0.6, cz], scale: [1, 1, 0.42] }));     // wet sand rim
  k.smooth.push(part(ball(1, 10), SAND_TOP, { scale: [w * 0.46, h, w * 0.2], at: [cx, 0.8, cz] }));                // dune
  // pale limestone boulders give the islet a body
  for (let i = 0; i < Math.round(w / 12); i++) {
    const t = (i + 0.5) / Math.round(w / 12) - 0.5;
    const s = w * (0.07 + 0.06 * r()) * (1 - Math.abs(t));
    k.flat.push(part(rockGeo(1), ROCK[i % ROCK.length]!, { scale: [s * 1.3, s * (1.1 + r() * 0.6), s], rot: [r(), r() * 3, r() * 0.3], at: [cx + t * w * 0.7, h * 0.4 + s * 0.4, cz - 2 + r() * 3] }));
  }
  for (let i = 0; i < Math.round(w / 14); i++) {
    const x = cx + (r() - 0.5) * w * 0.6;
    const s = w * (0.05 + 0.05 * r());
    k.smooth.push(part(ball(1, 6), BUSH[i % BUSH.length]!, { scale: [s, s * 0.7, s * 0.8], at: [x, h * 0.9 + s * 0.3, cz + (r() - 0.5) * 6] }));
  }
  for (let i = 0; i < palms; i++) {
    const t = palms === 1 ? 0.5 : i / (palms - 1);
    const x = cx + (t - 0.5) * w * 0.7 + (r() - 0.5) * 4;
    farPalm(x, h * 0.8, cz + (r() - 0.5) * 6, palmH * (0.75 + 0.4 * r()), (t - 0.5) * 1.0 + (r() - 0.5) * 0.5, k.smooth);
  }
  for (let i = 0; i < 3; i++) {
    const s = 1.5 + 2.5 * r();
    k.flat.push(part(rockGeo(1), ROCK[i % ROCK.length]!, { scale: [s * 1.3, s, s], rot: [r(), r() * 3, 0], at: [cx + (r() - 0.5) * w * 1.1, s * 0.3, cz + w * 0.12 + r() * 4] }));
  }
}

/** Stilt hut with a steep thatched roof and a jetty running toward `jettyTo`. */
function hut(k: Kit, x: number, z: number, s: number, jettyTo: number): void {
  const deck = s * 0.42;
  // stilts
  for (const dx of [-0.42, 0.42]) for (const dz of [-0.3, 0.3]) {
    k.smooth.push(part(cyl(s * 0.035, s * 0.035, deck, 5), WOOD_DARK, { at: [x + dx * s, deck / 2, z + dz * s] }));
  }
  k.flat.push(part(box(s * 1.15, s * 0.06, s * 0.85), WOOD, { at: [x, deck, z] }));                               // deck
  k.flat.push(part(box(s * 0.8, s * 0.5, s * 0.6), 0xffc27a, { at: [x, deck + s * 0.28, z] }));                 // walls
  k.flat.push(part(box(s * 0.2, s * 0.3, s * 0.02), WOOD_DARK, { at: [x - s * 0.1, deck + s * 0.18, z + s * 0.31] })); // door
  k.flat.push(part(box(s * 0.16, s * 0.14, s * 0.02), 0x3a2a20, { at: [x + s * 0.22, deck + s * 0.3, z + s * 0.31] })); // window
  k.flat.push(part(cone(s * 0.78, s * 0.7, 4), THATCH, { rot: [0, Math.PI / 4, 0], scale: [1, 1, 0.8], at: [x, deck + s * 0.86, z] }));
  k.flat.push(part(cone(s * 0.8, s * 0.12, 4), THATCH_DARK, { rot: [0, Math.PI / 4, 0], scale: [1, 1, 0.8], at: [x, deck + s * 0.56, z] }));   // eave
  k.smooth.push(part(ball(s * 0.05, 5), WOOD_DARK, { at: [x, deck + s * 1.22, z] }));
  // jetty: planks on posts, a little lower than the deck
  const len = Math.abs(jettyTo - x) - s * 0.55;
  const dir = Math.sign(jettyTo - x);
  const jy = deck * 0.7;
  k.flat.push(part(box(len, s * 0.05, s * 0.22), WOOD, { at: [x + dir * (s * 0.55 + len / 2), jy, z + s * 0.2] }));
  for (let d = 0; d <= len; d += s * 0.45) {
    k.smooth.push(part(cyl(s * 0.025, s * 0.025, jy, 4), WOOD_DARK, { at: [x + dir * (s * 0.55 + d), jy / 2, z + s * 0.28] }));
  }
}

export function reefBackdrop(): THREE.Object3D {
  const k = kit();
  // landmark islet, right of the channel
  islet(k, 98, -250, 100, 16, 11, 5, 38);
  hut(k, 42, -232, 32, 14);
  // two tall leaning palms beside the hut
  farPalm(64, 8, -242, 50, 0.45, k.smooth);
  farPalm(56, 6, -238, 42, -0.25, k.smooth);
  // left islet and far sand bars
  islet(k, -80, -270, 60, 10, 23, 3, 30);
  islet(k, -150, -300, 30, 4, 37, 1, 20);
  islet(k, 200, -300, 36, 4, 41, 1, 22);
  return assemble(k);
}
