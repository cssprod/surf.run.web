// Pooled point particles for spray, splashes and pickups. View only: the
// randomness here never touches the sim.
import * as THREE from 'three';

const VERT = `
attribute float aSize;
attribute float aAlpha;
attribute vec3 aColor;
uniform float uScale;
varying float vAlpha;
varying vec3 vColor;
void main() {
  vAlpha = aAlpha;
  vColor = aColor;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * uScale / max(0.1, -mv.z);
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = `
varying float vAlpha;
varying vec3 vColor;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  if (dot(d, d) > 0.25 || vAlpha <= 0.0) discard;
  gl_FragColor = vec4(vColor, vAlpha);
}`;

export class Particles {
  readonly points: THREE.Points;
  private pos: Float32Array;
  private vel: Float32Array;
  private col: Float32Array;
  private size: Float32Array;
  private alpha: Float32Array;
  private life: Float32Array;
  private span: Float32Array;
  private next = 0;
  private mat: THREE.ShaderMaterial;
  private geo = new THREE.BufferGeometry();

  constructor(private n = 500) {
    this.pos = new Float32Array(n * 3);
    this.vel = new Float32Array(n * 3);
    this.col = new Float32Array(n * 3);
    this.size = new Float32Array(n);
    this.alpha = new Float32Array(n);
    this.life = new Float32Array(n);
    this.span = new Float32Array(n).fill(1);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3));
    this.geo.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1));
    this.geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1));
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, uniforms: { uScale: { value: 600 } },
      transparent: true, depthWrite: false,
    });
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
  }

  /** pixels per world unit at distance 1, so sizes are in metres */
  setScale(viewHeightPx: number, fovDeg: number): void {
    this.mat.uniforms.uScale!.value = viewHeightPx / (2 * Math.tan((fovDeg * Math.PI) / 360));
  }

  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, c: THREE.Color): void {
    const i = this.next;
    this.next = (i + 1) % this.n;
    this.pos.set([x, y, z], i * 3);
    this.vel.set([vx, vy, vz], i * 3);
    this.col.set([c.r, c.g, c.b], i * 3);
    this.size[i] = size;
    this.life[i] = this.span[i] = life;
  }

  /** scroll = metres the world moved toward the camera this frame */
  update(dt: number, scroll: number, gravity: number): void {
    if (dt <= 0) return;
    const { pos, vel, life, alpha, span } = this;
    for (let i = 0; i < this.n; i++) {
      if (life[i]! <= 0) continue;
      const l = (life[i] = life[i]! - dt);
      if (l <= 0) { alpha[i] = 0; continue; }
      const j = i * 3;
      vel[j + 1] = vel[j + 1]! - gravity * dt;
      pos[j] = pos[j]! + vel[j]! * dt;
      pos[j + 1] = pos[j + 1]! + vel[j + 1]! * dt;
      pos[j + 2] = pos[j + 2]! + vel[j + 2]! * dt + scroll;
      alpha[i] = Math.min(1, (2 * l) / span[i]!);
    }
    this.geo.attributes.position!.needsUpdate = true;
    this.geo.attributes.aColor!.needsUpdate = true;
    this.geo.attributes.aSize!.needsUpdate = true;
    this.geo.attributes.aAlpha!.needsUpdate = true;
  }

  clear(): void {
    this.life.fill(0);
    this.alpha.fill(0);
    this.geo.attributes.aAlpha!.needsUpdate = true;
  }
}
