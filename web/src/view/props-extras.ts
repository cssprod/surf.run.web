// Biome events (gust, berg, bolt, vent) and power-ups (foil, magnet, nitro). See the contract in props.ts.
import type * as THREE from 'three';
import { MAT_GLOW, model, part, rockGeo, torus } from './build';

const gem = (color: number, r: number): (() => THREE.Object3D) => () => {
  const m = model([part(rockGeo(r), color)], MAT_GLOW);
  m.userData = { spin: 3, bob: 0.06 };
  return m;
};
const ring = (color: number): (() => THREE.Object3D) => () =>
  model([part(torus(0.8, 0.12, 16), color, { rot: [Math.PI / 2, 0, 0], at: [0, 0.1, 0] })], MAT_GLOW);

export const EXTRAS: Record<string, () => THREE.Object3D> = {
  gust: ring(0xc8d6e5), berg: gem(0xffffff, 3), bolt: gem(0xfff06a, 0.7), vent: ring(0xff7a1a),
  foil: gem(0x2f6bff, 0.45), magnet: gem(0xff2f6b, 0.45), nitro: gem(0xff9a1f, 0.45),
};
