// Grey-box Three.js view of the sim. The surfer stays at z = 0 and the world
// scrolls past (texture offset + rock positions). Reads state, never writes it.
import * as THREE from 'three';
import type { Level, SimState, Tuning } from '@sim';

export const DEFAULT_VIEW = {
  fov: 75,
  camDist: 7,
  camSpeedPull: 0.35,
  camFollow: 5,
  camRadius: 0.45,
  camRoll: 0.6,
};
export type ViewTuning = typeof DEFAULT_VIEW;

const DEG = Math.PI / 180;
const TILE = 4;
const Z_BACK = 25;
const Z_FRONT = -150;
const BG = 0x8fc7e8;

function gridTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#d8e4ea';
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 64, 64);
  g.fillRect(64, 64, 64, 64);
  g.strokeStyle = '#6b8796';
  g.lineWidth = 3;
  g.strokeRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export class View {
  readonly renderer = new THREE.WebGLRenderer({ antialias: true });
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(75, 1, 0.1, 400);
  private tex = gridTexture();
  private wave: THREE.Mesh | null = null;
  private waveKey = '';
  private lipLine: THREE.Mesh;
  private foam: THREE.Mesh;
  private surfer = new THREE.Group();
  private rig = new THREE.Group();
  private body: THREE.Mesh;
  private rocks: THREE.Mesh[] = [];
  private camTheta = 0;

  constructor(parent: HTMLElement) {
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    parent.appendChild(this.renderer.domElement);
    this.scene.background = new THREE.Color(BG);
    this.scene.fog = new THREE.Fog(BG, 40, 150);

    this.lipLine = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.12, Z_BACK - Z_FRONT),
      new THREE.MeshBasicMaterial({ color: 0xffb020 }),
    );
    this.lipLine.position.z = (Z_BACK + Z_FRONT) / 2;
    this.scene.add(this.lipLine);

    this.foam = new THREE.Mesh(
      new THREE.PlaneGeometry(160, 60),
      new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, fog: false }),
    );
    this.scene.add(this.foam);

    const board = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.08, 1.9),
      new THREE.MeshBasicMaterial({ color: 0xff4d6d }),
    );
    board.position.y = 0.06;
    const nose = new THREE.Mesh(
      new THREE.BoxGeometry(0.3, 0.09, 0.4),
      new THREE.MeshBasicMaterial({ color: 0xffd166 }),
    );
    nose.position.set(0, 0.07, -0.9);
    this.body = new THREE.Mesh(
      new THREE.BoxGeometry(0.4, 1.1, 0.4),
      new THREE.MeshBasicMaterial({ color: 0x222b33 }),
    );
    this.body.position.y = 0.65;
    this.rig.add(board, nose, this.body);
    this.surfer.add(this.rig);
    this.scene.add(this.surfer);

    const rockGeo = new THREE.DodecahedronGeometry(1);
    const rockMat = new THREE.MeshBasicMaterial({ color: 0x7a2e2e });
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(rockGeo, rockMat);
      m.visible = false;
      this.rocks.push(m);
      this.scene.add(m);
    }
    this.resize();
  }

  resize(): void {
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
  }

  /** Half-tube from the trough (0 deg) up to the lip, plus flat water beside it. */
  private buildWave(R: number, lip: number): void {
    if (this.wave) {
      this.scene.remove(this.wave);
      this.wave.geometry.dispose();
    }
    const N = 40;
    const pos: number[] = [];
    const uv: number[] = [];
    const col: number[] = [];
    const idx: number[] = [];
    const vert = (x: number, y: number, z: number, u: number, shade: number): void => {
      pos.push(x, y, z);
      uv.push(u, -z / TILE);
      col.push(0.1 + 0.35 * shade, 0.45 + 0.4 * shade, 0.6 + 0.35 * shade);
    };
    vert(-80, 0, Z_BACK, -80 / TILE, 0.25);
    vert(-80, 0, Z_FRONT, -80 / TILE, 0.25);
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * lip * DEG;
      const u = (R * a) / TILE;
      vert(R * Math.sin(a), R - R * Math.cos(a), Z_BACK, u, i / N);
      vert(R * Math.sin(a), R - R * Math.cos(a), Z_FRONT, u, i / N);
    }
    for (let i = 0; i <= N; i++) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    this.wave = new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({ map: this.tex, vertexColors: true, side: THREE.DoubleSide }),
    );
    this.scene.add(this.wave);
    const a = lip * DEG;
    this.lipLine.position.x = R * Math.sin(a);
    this.lipLine.position.y = R - R * Math.cos(a);
  }

  render(st: SimState, t: Tuning, level: Level, v: ViewTuning, carve: number, frameDt: number): void {
    const R = t.barrelRadius;
    const key = `${R}/${t.lipAngleDeg}`;
    if (key !== this.waveKey) {
      this.waveKey = key;
      this.buildWave(R, t.lipAngleDeg);
    }
    this.tex.offset.y = (st.s / TILE) % 1;

    // Surfer: on the wall at theta; in the air, off the face toward the tube centre.
    const a = st.theta * DEG;
    const r = Math.max(0.3, R - st.airH);
    this.surfer.position.set(r * Math.sin(a), R - r * Math.cos(a), 0);
    this.surfer.rotation.z = a;
    const air = st.mode === 'air';
    this.rig.rotation.y = air ? st.spin * DEG : 0;
    this.rig.rotation.z = air || st.mode === 'wiped' ? 0 : -carve * 0.35;
    this.rig.rotation.x = st.mode === 'wiped' ? 1.2 : 0;
    this.body.scale.y = air && st.grabTicks > 0 ? 0.55 : 1;
    this.body.position.y = 0.1 + 0.55 * this.body.scale.y;

    this.foam.position.set(-20, 10, st.gap);

    // Rocks from the looping level that fall inside the visible window.
    let used = 0;
    for (const rk of level.rocks) {
      let k = Math.max(0, Math.ceil((st.s - Z_BACK - rk.s) / level.loopLength));
      for (; used < this.rocks.length; k++) {
        const z = -(rk.s + k * level.loopLength - st.s);
        if (z < Z_FRONT) break;
        const m = this.rocks[used++]!;
        const ra = rk.theta * DEG;
        m.visible = true;
        m.position.set((R - 0.5) * Math.sin(ra), R - (R - 0.5) * Math.cos(ra), z);
      }
    }
    for (; used < this.rocks.length; used++) this.rocks[used]!.visible = false;

    // Camera: trails theta, pulls back with speed, never sits inside the foam.
    this.camTheta += (st.theta - this.camTheta) * Math.min(1, v.camFollow * frameDt);
    const ca = this.camTheta * DEG;
    const cz = Math.min(
      v.camDist + v.camSpeedPull * Math.max(0, st.v - t.waveSpeed),
      Math.max(1.5, st.gap - 0.5),
    );
    this.camera.position.set(R * Math.sin(ca) * v.camRadius, R - R * Math.cos(ca) * v.camRadius, cz);
    const roll = ca * v.camRoll;
    this.camera.up.set(-Math.sin(roll), Math.cos(roll), 0);
    this.camera.lookAt(R * Math.sin(a) * 0.7, R - R * Math.cos(a) * 0.7, -8);
    if (this.camera.fov !== v.fov) {
      this.camera.fov = v.fov;
      this.camera.updateProjectionMatrix();
    }
    this.renderer.render(this.scene, this.camera);
  }
}
