// Hazards: rock, coral, kelp, jelly, ice, jetski, surfer. See the contract in props.ts.
import type * as THREE from 'three';
import { MAT_FLAT, foamRing, model, part, rockGeo } from './build';

const blob = (color: number, h: number): (() => THREE.Object3D) => () =>
  model([part(rockGeo(1), color, { scale: [0.8, h, 0.7], at: [0, h * 0.5, 0] }), ...foamRing(0.95)], MAT_FLAT);

export const HAZARDS: Record<string, () => THREE.Object3D> = {
  rock: blob(0x7a5a48, 1.0), coral: blob(0xff5a36, 1.1), kelp: blob(0x1f8a3b, 1.4), jelly: blob(0xd94bff, 0.7),
  ice: blob(0xdff6ff, 0.9), jetski: blob(0xe63946, 0.8), surfer: blob(0x9b5de5, 1.3),
};
