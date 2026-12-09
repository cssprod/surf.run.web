// One pooled particle system for every splash (ART_DIRECTION "Spray"):
// 512 camera-facing quads in one draw call, nothing allocated per frame.
// Particles live in world space; the Scene calls `shift` when the floating
// origin moves so they stay put on the course.
import * as THREE from 'three';

/** View-only constants of the spray. */
export const SPRAY_TUNING = {
  count: 512,
  /** fall acceleration of droplets (m/s^2): cartoon floaty */
  gravity: 16,
  /** air drag per second */
  drag: 1.6,
};

const VERT = /* glsl */ `
attribute vec3 aCenter;
attribute vec2 aCorner;
attribute float aSize;
attribute vec4 aColor;
varying vec2 vCorner;
varying vec4 vColor;
varying float vDepth;
void main() {
  vCorner = aCorner;
  vColor = aColor;
  vec4 mv = viewMatrix * vec4(aCenter, 1.0);
  mv.xy += aCorner * aSize;
  vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = /* glsl */ `
precision mediump float;
uniform vec3 uFogColor;
uniform float uFogNear, uFogFar;
varying vec2 vCorner;
varying vec4 vColor;
varying float vDepth;
void main() {
  float r = length(vCorner);
  float a = smoothstep(1.0, 0.25, r) * 0.9 * vColor.a * smoothstep(1.2, 4.0, vDepth);
  if (a < 0.01) discard;
  // a soft blue shade on the lower side, like the painted foam
  vec3 c = mix(vColor.rgb, vColor.rgb * vec3(0.78, 0.9, 1.0), smoothstep(-0.2, -0.9, vCorner.y) * 0.6);
  c = mix(c, uFogColor, smoothstep(uFogNear, uFogFar, vDepth));
  gl_FragColor = vec4(c, a);
  #include <colorspace_fragment>
}`;

export class Spray {
  readonly mesh: THREE.Mesh;
  readonly material: THREE.ShaderMaterial;
  /** how many particles may be alive (the quality tier lowers it) */
  limit = SPRAY_TUNING.count;
  alive = 0;
  private n = SPRAY_TUNING.count;
  private px: Float32Array; private py: Float32Array; private pz: Float32Array;
  private vx: Float32Array; private vy: Float32Array; private vz: Float32Array;
  private life: Float32Array; private max: Float32Array; private size: Float32Array; private grow: Float32Array;
  private grav: Float32Array;
  private cr: Float32Array; private cg: Float32Array; private cb: Float32Array;
  private next = 0;
  private center: Float32Array;
  private sizeA: Float32Array;
  private color: Float32Array;
  private centerAttr: THREE.BufferAttribute;
  private sizeAttr: THREE.BufferAttribute;
  private colorAttr: THREE.BufferAttribute;
  private tmp = new THREE.Color();

  constructor() {
    const n = this.n;
    const f = (): Float32Array => new Float32Array(n);
    this.px = f(); this.py = f(); this.pz = f(); this.vx = f(); this.vy = f(); this.vz = f();
    this.life = f(); this.max = f(); this.size = f(); this.grow = f(); this.grav = f();
    this.cr = f(); this.cg = f(); this.cb = f();
    this.center = new Float32Array(n * 4 * 3);
    this.sizeA = new Float32Array(n * 4);
    this.color = new Float32Array(n * 4 * 4);
    const corner = new Float32Array(n * 4 * 2);
    const idx = new Uint16Array(n * 6);
    const C = [-1, -1, 1, -1, 1, 1, -1, 1];
    for (let i = 0; i < n; i++) {
      corner.set(C, i * 8);
      const v = i * 4;
      idx.set([v, v + 1, v + 2, v, v + 2, v + 3], i * 6);
    }
    const g = new THREE.BufferGeometry();
    this.centerAttr = new THREE.BufferAttribute(this.center, 3).setUsage(THREE.DynamicDrawUsage);
    this.sizeAttr = new THREE.BufferAttribute(this.sizeA, 1).setUsage(THREE.DynamicDrawUsage);
    this.colorAttr = new THREE.BufferAttribute(this.color, 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aCenter', this.centerAttr);
    g.setAttribute('position', this.centerAttr);
    g.setAttribute('aCorner', new THREE.BufferAttribute(corner, 2));
    g.setAttribute('aSize', this.sizeAttr);
    g.setAttribute('aColor', this.colorAttr);
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false,
      uniforms: { uFogColor: { value: new THREE.Color() }, uFogNear: { value: 60 }, uFogFar: { value: 220 } },
    });
    this.mesh = new THREE.Mesh(g, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
  }

  clear(): void { this.life.fill(0); this.alive = 0; }

  /** Spawn one particle (overwrites the oldest slot when full). */
  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, life: number, color: number, grav = 1, grow = 0.6): void {
    if (this.alive >= this.limit) return;
    const i = this.next;
    this.next = (this.next + 1) % this.n;
    this.px[i] = x; this.py[i] = y; this.pz[i] = z;
    this.vx[i] = vx; this.vy[i] = vy; this.vz[i] = vz;
    this.life[i] = life; this.max[i] = life; this.size[i] = size; this.grow[i] = grow; this.grav[i] = grav;
    this.tmp.setHex(color);
    this.cr[i] = this.tmp.r; this.cg[i] = this.tmp.g; this.cb[i] = this.tmp.b;
  }

  /** The floating origin moved by (dx, dz): move every particle with the course. */
  shift(dx: number, dz: number): void {
    if (dx === 0 && dz === 0) return;
    for (let i = 0; i < this.n; i++) { this.px[i]! -= dx; this.pz[i]! -= dz; }
  }

  update(dt: number): void {
    const G = SPRAY_TUNING.gravity;
    const drag = Math.max(0, 1 - SPRAY_TUNING.drag * dt);
    const c = this.center, s = this.sizeA, col = this.color;
    let alive = 0;
    for (let i = 0; i < this.n; i++) {
      let l = this.life[i]!;
      let a = 0;
      let sz = 0;
      if (l > 0) {
        l -= dt;
        this.life[i] = l;
        if (l > 0) {
          alive++;
          this.vy[i]! -= G * this.grav[i]! * dt;
          this.vx[i]! *= drag; this.vy[i]! *= drag; this.vz[i]! *= drag;
          this.px[i]! += this.vx[i]! * dt; this.py[i]! += this.vy[i]! * dt; this.pz[i]! += this.vz[i]! * dt;
          const t = 1 - l / this.max[i]!;
          a = Math.min(1, (1 - t) * 2.2) * Math.min(1, t * 12);
          sz = this.size[i]! * (1 + this.grow[i]! * t);
        }
      }
      const x = this.px[i]!, y = this.py[i]!, z = this.pz[i]!;
      for (let v = 0; v < 4; v++) {
        const o = (i * 4 + v) * 3;
        c[o] = x; c[o + 1] = y; c[o + 2] = z;
        s[i * 4 + v] = sz;
        const q = (i * 4 + v) * 4;
        col[q] = this.cr[i]!; col[q + 1] = this.cg[i]!; col[q + 2] = this.cb[i]!; col[q + 3] = a;
      }
    }
    this.alive = alive;
    this.centerAttr.needsUpdate = true;
    this.sizeAttr.needsUpdate = true;
    this.colorAttr.needsUpdate = true;
  }
}
