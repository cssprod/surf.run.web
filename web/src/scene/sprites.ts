// The owner's painted art (web/public/art/*.webp, cut from the supplied
// sheets) used in the 3D scene: objects as upright cut-outs standing in the
// water, the board's deck, and the Sunset Cove horizon.
import * as THREE from 'three';
import { MAT_GLOW, foamRing, merge } from './build';

const manager = new THREE.LoadingManager();
let artLoaded = 0;
let artTotal = 0;
manager.onProgress = (_url, loaded, total) => { artLoaded = loaded; artTotal = total; };
/** How much of the requested art has arrived, 0 to 1 (for the loading screen). A file that fails still counts, so loading cannot hang. */
export const artProgress = (): number => (artTotal ? artLoaded / artTotal : 0);
const loader = new THREE.TextureLoader(manager);
const textures = new Map<string, THREE.Texture>();
/** A picture from web/public/art, loaded once. */
export function art(name: string): THREE.Texture {
  let t = textures.get(name);
  if (!t) {
    t = loader.load(`./art/${name}.webp`);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    textures.set(name, t);
  }
  return t;
}

/** Cut-outs are unlit, so the view dims them to the biome's light with one shared tint. */
const tinted: THREE.MeshBasicMaterial[] = [];
const tint = new THREE.Color(0xffffff);
export function tintArt(to: THREE.Color, k: number): void {
  tint.lerp(to, k);
  for (let i = 0; i < tinted.length; i++) tinted[i]!.color.copy(tint);
}
/** `soft`: blended edges instead of a hard alpha cut (for a picture seen big, like the hero). */
export function artMaterial(name: string, soft = false): THREE.MeshBasicMaterial {
  const m = soft
    ? new THREE.MeshBasicMaterial({ map: art(name), transparent: true, alphaTest: 0.03, side: THREE.DoubleSide })
    : new THREE.MeshBasicMaterial({ map: art(name), alphaTest: 0.5, side: THREE.DoubleSide });
  tinted.push(m);
  return m;
}

export interface CutOut {
  /** file name in web/public/art without the extension */
  art: string;
  /** size in metres */
  w: number; h: number;
  /** how far up the picture the waterline is, 0 = bottom edge */
  sink?: number;
  /** radius of the white water around it; 0 for none */
  ring?: number;
}
/**
 * An upright cut-out facing the player. Origin on the water, +Y the water's
 * normal (the props.ts contract). The picture sinks `sink` of its height below
 * the surface so it sits in the water, not on it.
 */
export function cutOut(o: CutOut): THREE.Group {
  const g = new THREE.Group();
  const geo = new THREE.PlaneGeometry(o.w, o.h).translate(0, o.h * (0.5 - (o.sink ?? 0)), 0);
  g.add(new THREE.Mesh(geo, artMaterial(o.art)));
  if (o.ring) {
    const ring = new THREE.Mesh(merge(foamRing(o.ring)), MAT_GLOW);
    g.add(ring);
  }
  return g;
}

/** A picture lying flat on top of something, its top edge toward -Z (the board's deck). */
export function decal(name: string, w: number, len: number): THREE.Mesh {
  return new THREE.Mesh(new THREE.PlaneGeometry(w, len).rotateX(-Math.PI / 2), artMaterial(name));
}
