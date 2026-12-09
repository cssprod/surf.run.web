// Everything on the horizon: sky gradient, sun, clouds and the biome's
// backdrop (island, ice cliffs, volcano...). The whole group rides with the
// camera, so it never gets nearer.
import * as THREE from 'three';
import { arcticBackdrop } from './backdrop-arctic';
import { coveBackdrop } from './backdrop-cove';
import { lavaBackdrop } from './backdrop-lava';
import { nightBackdrop } from './backdrop-night';
import { reefBackdrop } from './backdrop-reef';
import { stormBackdrop } from './backdrop-storm';
import type { Theme } from './themes';

/** Builds the far scenery for a biome. The camera looks down -Z; the horizon is y = 0; keep within x ±260, z -200 to -320. */
export type BackdropBuilder = () => THREE.Object3D;
export const BACKDROPS: Partial<Record<Theme['backdrop'], BackdropBuilder>> = {
  cove: coveBackdrop, reef: reefBackdrop, night: nightBackdrop, storm: stormBackdrop, arctic: arcticBackdrop, lava: lavaBackdrop,
};

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const sunTex = (): THREE.CanvasTexture => canvasTex(512, 512, (g) => {
  g.translate(256, 256);
  // long soft rays
  for (let i = 0; i < 14; i++) {
    g.rotate((Math.PI * 2) / 14);
    const len = i % 2 ? 250 : 190;
    const grad = g.createLinearGradient(0, 0, len, 0);
    grad.addColorStop(0, 'rgba(255,255,255,0.55)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.beginPath(); g.moveTo(0, -9); g.lineTo(len, 0); g.lineTo(0, 9); g.fill();
  }
  const halo = g.createRadialGradient(0, 0, 0, 0, 0, 250);
  halo.addColorStop(0, 'rgba(255,255,255,1)');
  halo.addColorStop(0.16, 'rgba(255,255,255,1)');
  halo.addColorStop(0.24, 'rgba(255,255,255,0.5)');
  halo.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = halo;
  g.beginPath(); g.arc(0, 0, 250, 0, Math.PI * 2); g.fill();
});
const cloudTex = (): THREE.CanvasTexture => canvasTex(256, 128, (g) => {
  // flat-bottomed puffy cloud with a shaded underside
  const puff = (x: number, y: number, r: number, c: string): void => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
  for (const [c, dy] of [['rgba(190,205,225,1)', 6], ['rgba(255,255,255,1)', 0]] as Array<[string, number]>) {
    puff(70, 80 + dy, 30, c); puff(110, 62 + dy, 42, c); puff(160, 72 + dy, 34, c); puff(196, 86 + dy, 22, c); puff(40, 92 + dy, 18, c);
    g.fillStyle = c; g.fillRect(40, 84 + dy, 158, 22);
  }
  g.clearRect(0, 108, 256, 20);
});

const SKY_VERT = /* glsl */ `varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const SKY_FRAG = /* glsl */ `
uniform vec3 uTop, uHorizon; varying vec3 vDir;
void main() {
  float h = normalize(vDir).y;
  vec3 c = mix(uHorizon, uTop, smoothstep(0.0, 0.55, h));
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;

export class Sky {
  readonly group = new THREE.Group();
  private dome: THREE.ShaderMaterial;
  private sun: THREE.Sprite;
  private sea: THREE.Mesh;
  private clouds: THREE.Sprite[] = [];
  /** one material for every cloud: they always share a colour */
  private cloudMat: THREE.SpriteMaterial;
  private backdrops = new Map<string, THREE.Object3D>();
  private shown: THREE.Object3D | null = null;
  private tmp = new THREE.Color();

  constructor() {
    this.dome = new THREE.ShaderMaterial({
      vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { uTop: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() } },
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(380, 24, 12), this.dome);
    // Draw order. three sorts by the nearest Group's renderOrder first, then the
    // object's own. The scene's models (0, 0), then the water (0, 1), then the
    // horizon: backdrop (1, 1), dome (1, 2), sea (1, 2.5), the same order among
    // themselves as before. Dome and sea write no depth, so the picture is the same
    // as painting the sky first, but every sky pixel behind the water now fails the
    // depth test instead of being shaded and then painted over.
    this.group.renderOrder = 1;
    dome.renderOrder = 2;
    this.sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: sunTex(), fog: false, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.sun.renderOrder = -2;
    this.cloudMat = new THREE.SpriteMaterial({ map: cloudTex(), fog: false, depthWrite: false });
    for (let i = 0; i < 9; i++) {
      const s = new THREE.Sprite(this.cloudMat);
      const a = -Math.PI / 2 + (i - 4) * 0.36 + Math.sin(i * 7.1) * 0.12;
      const d = 330;
      const k = 0.7 + ((i * 37) % 10) / 14;
      s.position.set(Math.cos(a) * d, 46 + ((i * 53) % 60), Math.sin(a) * d);
      s.scale.set(110 * k, 55 * k, 1);
      s.renderOrder = -2;
      this.clouds.push(s);
      this.group.add(s);
    }
    // open sea out to the horizon, in the colour the channel fades to
    this.sea = new THREE.Mesh(new THREE.CircleGeometry(370, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ fog: false, depthWrite: false }));
    this.sea.position.y = -0.6;
    this.sea.renderOrder = 2.5;
    this.group.add(dome, this.sea, this.sun);
  }

  /** Blend toward a theme (k = 1 snaps) and show its backdrop. */
  apply(th: Theme, k: number): void {
    (this.dome.uniforms.uTop!.value as THREE.Color).lerp(this.tmp.setHex(th.skyTop), k);
    (this.dome.uniforms.uHorizon!.value as THREE.Color).lerp(this.tmp.setHex(th.skyHorizon), k);
    (this.sea.material as THREE.MeshBasicMaterial).color.lerp(this.tmp.setHex(th.fog), k);
    const [x, y, z] = th.sunDir;
    this.sun.position.set(x * 340, y * 340, z * 340);
    this.sun.scale.setScalar(190);
    this.sun.material.color.setHex(th.sun);
    this.sun.material.opacity += (th.sunDisc - this.sun.material.opacity) * k;
    this.cloudMat.color.lerp(this.tmp.setHex(th.cloudColor), k);
    for (let i = 0; i < this.clouds.length; i++) this.clouds[i]!.visible = i < th.clouds;
    let b = this.backdrops.get(th.backdrop);
    if (!b) {
      b = (BACKDROPS[th.backdrop] ?? coveBackdrop)();
      b.traverse((o) => { o.renderOrder = 1; });
      this.backdrops.set(th.backdrop, b);
      this.group.add(b);
    }
    if (this.shown !== b) {
      if (this.shown) this.shown.visible = false;
      b.visible = true;
      this.shown = b;
    }
  }
}
