// Placeholder-art Three.js view of the sim. The surfer stays at z = 0 and the
// world scrolls past. Reads state, never writes it.
import * as THREE from 'three';
import { itemTheta, type Course, type SimState, type Tuning } from '@sim';
import { Particles } from './fx';
import { ITEM_STYLE } from './items';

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
const AHEAD = 150;
const POOL = 28;
const LUMPS = 9;
const WHITE = new THREE.Color(0xffffff);
const rnd = (a: number, b: number): number => a + Math.random() * (b - a);

/** One-shot feedback the game asks the view to show. */
export type Fx = 'coin' | 'power' | 'hit' | 'launch' | 'land' | 'trick' | 'wipe' | 'finish';

function gridTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#d8e4ea';
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 64, 64);
  g.fillRect(64, 64, 64, 64);
  g.strokeStyle = '#8aa3b0';
  g.lineWidth = 3;
  g.strokeRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Unit-radius arc strip from angle a0 to a1 (degrees), z from 0 to -1. */
function arcStrip(a0: number, a1: number, n: number, flatLeft: boolean): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const vert = (x: number, y: number, u: number, shade: number): void => {
    for (const z of [0, -1]) {
      pos.push(x, y, z);
      uv.push(u, -z);
      col.push(0.55 + 0.45 * shade, 0.55 + 0.45 * shade, 0.55 + 0.45 * shade);
    }
  };
  if (flatLeft) vert(-20, 0, -20, 0.3);
  for (let i = 0; i <= n; i++) {
    const a = (a0 + ((a1 - a0) * i) / n) * DEG;
    vert(Math.sin(a), 1 - Math.cos(a), a, i / n);
  }
  const rows = n + (flatLeft ? 1 : 0);
  for (let i = 0; i < rows; i++) {
    const a = i * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  return geo;
}

function itemGeometry(shape: string): THREE.BufferGeometry {
  switch (shape) {
    case 'disc': return new THREE.CylinderGeometry(1, 1, 0.25, 12).rotateX(Math.PI / 2);
    case 'sphere': return new THREE.SphereGeometry(1, 12, 8);
    case 'cone': return new THREE.ConeGeometry(0.8, 2.4, 7).translate(0, 0.8, 0);
    case 'rock': return new THREE.DodecahedronGeometry(1);
    case 'gem': return new THREE.OctahedronGeometry(1);
    case 'ring': return new THREE.TorusGeometry(1, 0.35, 6, 14);
    default: return new THREE.BoxGeometry(1.6, 0.8, 1);
  }
}

export class View {
  readonly renderer = new THREE.WebGLRenderer({ antialias: true });
  private scene = new THREE.Scene();
  private fog = new THREE.Fog(0, 40, AHEAD);
  private sky = new THREE.Color();
  private palette: Array<{ sky: THREE.Color; water: THREE.Color; dark: boolean }> = [];
  private camera = new THREE.PerspectiveCamera(75, 1, 0.1, 400);
  private tex = gridTexture();
  private waveMat = new THREE.MeshBasicMaterial({ map: this.tex, vertexColors: true, side: THREE.DoubleSide });
  private wave: THREE.Mesh | null = null;
  private lipKey = 0;
  private lipLine: THREE.Mesh;
  private curtains: THREE.Mesh[] = [];
  private foam: THREE.Mesh;
  private lumps: THREE.Mesh[] = [];
  private fxp = new Particles();
  private tmpColor = new THREE.Color();
  private sprayAcc = 0;
  private shakeAmt = 0;
  private squash = 0;
  private lastS = 0;
  /** 0 turns screen shake off (settings) */
  shakeScale = 1;
  private surfer = new THREE.Group();
  private rig = new THREE.Group();
  private body: THREE.Mesh;
  private bodyMat = new THREE.MeshBasicMaterial({ color: 0x222b33 });
  private boardMat = new THREE.MeshBasicMaterial({ color: 0xff4d6d });
  private pools = new Map<string, THREE.Mesh[]>();
  private first = 0;
  private camTheta = 0;
  private radius = 4;
  private time = 0;

  constructor(parent: HTMLElement) {
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    parent.appendChild(this.renderer.domElement);
    this.scene.fog = this.fog;

    this.lipLine = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.14, 1).translate(0, 0, -0.5),
      new THREE.MeshBasicMaterial({ color: 0xffb020 }),
    );
    this.scene.add(this.lipLine);

    const curtainMat = new THREE.MeshBasicMaterial({ color: 0x14324a, side: THREE.DoubleSide });
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(arcStrip(150, 330, 24, false), curtainMat);
      m.visible = false;
      this.curtains.push(m);
      this.scene.add(m);
    }

    this.foam = new THREE.Mesh(
      new THREE.PlaneGeometry(200, 80),
      new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, fog: false }),
    );
    this.scene.add(this.foam);
    // Churning front of the foam ball: lumps that bob along the face.
    const lumpGeo = new THREE.IcosahedronGeometry(1, 1);
    const lumpMat = new THREE.MeshBasicMaterial({ color: 0xf4fbff, fog: false });
    for (let i = 0; i < LUMPS; i++) {
      const m = new THREE.Mesh(lumpGeo, i % 2 ? lumpMat : this.foam.material);
      this.lumps.push(m);
      this.scene.add(m);
    }
    this.scene.add(this.fxp.points);

    const board = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.08, 1.9), this.boardMat);
    board.position.y = 0.06;
    const nose = new THREE.Mesh(
      new THREE.BoxGeometry(0.3, 0.09, 0.4),
      new THREE.MeshBasicMaterial({ color: 0xffd166 }),
    );
    nose.position.set(0, 0.07, -0.9);
    this.body = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.1, 0.4), this.bodyMat);
    this.rig.add(board, nose, this.body);
    this.surfer.add(this.rig);
    this.scene.add(this.surfer);

    // Object pools: every item mesh is created once here and recycled.
    for (const [type, st] of Object.entries(ITEM_STYLE)) {
      if (st.kind === 'prompt') continue;
      const geo = itemGeometry(st.shape);
      // jellyfish glow through the dark
      const mat = new THREE.MeshBasicMaterial({ color: st.color, fog: type !== 'jelly' });
      const list: THREE.Mesh[] = [];
      for (let i = 0; i < POOL; i++) {
        const m = new THREE.Mesh(geo, mat);
        m.scale.setScalar(st.size);
        m.visible = false;
        list.push(m);
        this.scene.add(m);
      }
      this.pools.set(type, list);
    }
    this.resize();
  }

  resize(): void {
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.fxp.setScale(window.innerHeight, this.camera.fov);
  }

  setCourse(c: Course): void {
    this.palette = c.biomes.map((b) => ({
      sky: new THREE.Color(b.sky || '#8fc7e8'), water: new THREE.Color(b.water || '#2a8fb0'), dark: b.dark,
    }));
    const b = this.palette[c.segs[0]?.biome ?? 0]!;
    this.sky.copy(b.sky);
    this.scene.background = this.sky;
    this.fog.color = this.sky;
    this.fog.near = b.dark ? 5 : 40;
    this.fog.far = b.dark ? 42 : AHEAD;
    this.waveMat.color.copy(b.water);
    this.radius = c.segs[0]?.radius ?? 4;
    this.reset();
  }

  /** call at the start of every run */
  reset(): void {
    this.first = 0;
    this.camTheta = 0;
    this.shakeAmt = 0;
    this.squash = 0;
    this.lastS = 0;
    this.fxp.clear();
  }

  /** Particles, shake and squash for a sim event. Call once per event. */
  fx(kind: Fx, color = 0xffffff): void {
    const p = this.surfer.position;
    const a = this.surfer.rotation.z;
    // unit vectors at the surfer: n = off the wave face, tg = up the wall
    const nx = -Math.sin(a), ny = Math.cos(a), tx = Math.cos(a), ty = Math.sin(a);
    const burst = (n: number, speed: number, life: number, size: number, c: THREE.Color): void => {
      for (let i = 0; i < n; i++) {
        const up = rnd(0.2, 1) * speed, side = rnd(-1, 1) * speed;
        this.fxp.emit(p.x, p.y, p.z, nx * up + tx * side, ny * up + ty * side, rnd(-1, 1) * speed * 0.5, rnd(0.5, 1) * life, rnd(0.6, 1) * size, c);
      }
    };
    const c = this.tmpColor.setHex(color);
    switch (kind) {
      case 'coin': burst(7, 3, 0.4, 0.16, c); break;
      case 'power': burst(26, 6, 0.7, 0.22, c); break;
      case 'hit': burst(18, 5, 0.5, 0.2, c); this.shakeAmt = Math.max(this.shakeAmt, 0.25); break;
      case 'launch': burst(22, 5, 0.6, 0.2, WHITE); break;
      case 'trick': burst(30, 6, 0.7, 0.2, c.setHex(0xffd166)); // falls through to the landing splash
      case 'land': burst(26, 4.5, 0.55, 0.24, WHITE); this.squash = 1; this.shakeAmt = Math.max(this.shakeAmt, 0.18); break;
      case 'wipe': burst(90, 8, 1.1, 0.34, WHITE); this.shakeAmt = 0.8; break;
      case 'finish': for (const h of [0xffd166, 0x39d5ff, 0xff4d6d, 0xffffff]) burst(22, 7, 1.1, 0.24, c.setHex(h)); break;
    }
  }

  render(
    st: SimState, t: Tuning, c: Course, v: ViewTuning,
    carve: number, frameDt: number, taken: ReadonlySet<number>,
  ): void {
    this.time += frameDt;
    const lip = t.lipAngleDeg;
    if (lip !== this.lipKey) {
      this.lipKey = lip;
      if (this.wave) { this.scene.remove(this.wave); this.wave.geometry.dispose(); }
      this.wave = new THREE.Mesh(arcStrip(0, lip, 40, true), this.waveMat);
      this.scene.add(this.wave);
    }
    const seg = c.segs[st.seg]!;
    // Biome look: blend toward the current segment's palette (Endless switches).
    const pal = this.palette[seg.biome];
    if (pal) {
      const k = Math.min(1, 1.5 * frameDt);
      this.sky.lerp(pal.sky, k);
      this.waveMat.color.lerp(pal.water, k);
      this.fog.near += ((pal.dark ? 5 : 40) - this.fog.near) * k;
      this.fog.far += ((pal.dark ? 42 : AHEAD) - this.fog.far) * k;
    }
    this.radius += (seg.radius - this.radius) * Math.min(1, 3 * frameDt);
    const R = this.radius;
    const len = Z_BACK + AHEAD;
    this.wave!.scale.set(R, R, len);
    this.wave!.position.z = Z_BACK;
    this.tex.repeat.set(R / TILE, len / TILE);
    this.tex.offset.y = ((st.s - Z_BACK) / TILE) % 1;
    const la = lip * DEG;
    this.lipLine.position.set(R * Math.sin(la), R - R * Math.cos(la), Z_BACK);
    this.lipLine.scale.z = len;

    // Close-out sections: the lip curls shut over the barrel.
    let cu = 0;
    for (let i = Math.max(0, st.seg - 1); i <= st.seg + 1 && i < c.segs.length; i++) {
      const sg = c.segs[i]!;
      if (sg.close0 < 0 || cu >= this.curtains.length) continue;
      const z0 = Math.min(Z_BACK, -(sg.close0 - st.s));
      const z1 = Math.max(-AHEAD, -(sg.close1 - st.s));
      if (z1 >= z0) continue;
      const m = this.curtains[cu++]!;
      m.visible = true;
      m.position.z = z0;
      m.scale.set(R, R, z0 - z1);
    }
    for (; cu < this.curtains.length; cu++) this.curtains[cu]!.visible = false;

    // Surfer: on the wall at theta; in the air, off the face toward the tube centre.
    const a = st.theta * DEG;
    const lift = st.foilT > 0 && st.mode === 'ride' ? 0.45 : 0;
    const r = Math.max(0.3, R - st.airH - lift);
    this.surfer.position.set(r * Math.sin(a), R - r * Math.cos(a), 0);
    this.surfer.rotation.z = a;
    const air = st.mode === 'air';
    this.rig.rotation.y = air ? st.spin * DEG : 0;
    this.rig.rotation.x = st.mode === 'wiped' ? 1.2 : air ? st.flip * DEG : 0;
    this.rig.rotation.z = air || st.mode === 'wiped' ? 0 : -carve * 0.35;
    this.body.scale.y = air && st.grabTicks > 0 ? 0.55 : 1;
    this.body.position.y = 0.1 + 0.55 * this.body.scale.y;
    this.bodyMat.color.setHex(st.stunT > 0 ? 0xd94bff : 0x222b33);
    this.boardMat.color.setHex(st.nitroT > 0 ? 0xff9a1f : st.foilT > 0 ? 0x2f6bff : st.magnetT > 0 ? 0xff2f6b : 0xff4d6d);

    this.foam.position.set(-20, 10, st.gap + 2.2);
    for (let i = 0; i < LUMPS; i++) {
      const m = this.lumps[i]!;
      const la2 = (-25 + ((lip + 25) * i) / (LUMPS - 1)) * DEG;
      const rr = R - 0.9 + 0.35 * Math.sin(this.time * 5 + i * 1.7);
      m.position.set(rr * Math.sin(la2), R - rr * Math.cos(la2), st.gap + 1.6 + 0.5 * Math.sin(this.time * 3.1 + i * 2.3));
      m.scale.setScalar(R * 0.34 * (1 + 0.12 * Math.sin(this.time * 4.3 + i)));
      m.rotation.set(this.time * 1.3 + i, this.time * 0.9, i);
    }

    // Spray off the rail while riding, mist off the foam ball, then advance.
    const scroll = frameDt > 0 ? Math.max(0, Math.min(3, st.s - this.lastS)) : 0;
    this.lastS = st.s;
    if (frameDt > 0 && st.mode === 'ride') {
      const pull = Math.max(0, st.v - seg.waveSpeed);
      this.sprayAcc += frameDt * (16 + 70 * Math.abs(carve) + 5 * pull + (st.nitroT > 0 ? 60 : 0));
      const sp = this.surfer.position;
      const hot = st.nitroT > 0 ? this.tmpColor.setHex(0xffb44d) : WHITE;
      for (; this.sprayAcc >= 1; this.sprayAcc--) {
        const up = rnd(0.6, 2.6), side = -carve * rnd(0.5, 3) + rnd(-0.6, 0.6);
        this.fxp.emit(
          sp.x + rnd(-0.2, 0.2), sp.y, 0.8, -Math.sin(a) * up + Math.cos(a) * side, Math.cos(a) * up + Math.sin(a) * side,
          rnd(0, 2), rnd(0.3, 0.6), rnd(0.1, 0.2), hot,
        );
      }
    }
    if (frameDt > 0 && Math.random() < frameDt * 40) {
      const fa = rnd(-20, lip) * DEG;
      this.fxp.emit(R * 0.9 * Math.sin(fa), R - R * 0.9 * Math.cos(fa), st.gap + 0.4, rnd(-1, 1), rnd(0, 2.5), -rnd(2, 6) - scroll / Math.max(frameDt, 1e-3), 0.7, rnd(0.2, 0.4), WHITE);
    }
    this.fxp.update(frameDt, scroll, 6);
    this.squash *= Math.exp(-9 * frameDt);
    this.rig.scale.set(1 + 0.25 * this.squash, 1 - 0.4 * this.squash, 1 + 0.25 * this.squash);

    // Items inside the visible window, drawn from the pools.
    while (this.first < c.items.length && c.items[this.first]!.s < st.s - Z_BACK) this.first++;
    const used = new Map<string, number>();
    for (let i = this.first; i < c.items.length; i++) {
      const it = c.items[i]!;
      const z = -(it.s - st.s);
      if (z < -AHEAD) break;
      const pool = this.pools.get(it.t);
      if (!pool) continue;
      const style = ITEM_STYLE[it.t]!;
      const solid = style.kind === 'hazard' || style.kind === 'event';
      if (taken.has(i) && !solid) continue;
      const n = used.get(it.t) ?? 0;
      if (n >= pool.length) continue;
      used.set(it.t, n + 1);
      const m = pool[n]!;
      const ia = itemTheta(it, st.tick, t) * DEG;
      const off = it.air ? 2.2 : solid ? 0.3 : 0.7;
      m.visible = true;
      m.position.set((R - off) * Math.sin(ia), R - (R - off) * Math.cos(ia), z);
      m.rotation.set(0, 0, ia);
      if (it.t === 'berg') m.position.set(-9, 1.5, z);
      else if (it.t === 'vent') m.rotation.x = Math.PI / 2;
      else if (it.t === 'gust') m.rotation.x = this.time * 6;
      else if (!solid || it.t === 'bolt') m.rotation.y = this.time * 3;
      else if (it.t === 'jelly') m.position.y += Math.sin(this.time * 4 + i) * 0.2;
    }
    for (const [type, pool] of this.pools) {
      for (let n = used.get(type) ?? 0; n < pool.length && pool[n]!.visible; n++) pool[n]!.visible = false;
    }

    // Camera: trails theta, pulls back with speed, never sits inside the foam.
    this.camTheta += (st.theta - this.camTheta) * Math.min(1, v.camFollow * frameDt);
    const ca = this.camTheta * DEG;
    const cz = Math.min(
      v.camDist + v.camSpeedPull * Math.max(0, st.v - seg.waveSpeed),
      Math.max(1.5, st.gap - 0.5),
    );
    this.camera.position.set(R * Math.sin(ca) * v.camRadius, R - R * Math.cos(ca) * v.camRadius, cz);
    if (this.shakeAmt > 0.002 && frameDt > 0) {
      const k = this.shakeAmt * this.shakeScale;
      this.camera.position.x += rnd(-1, 1) * k;
      this.camera.position.y += rnd(-1, 1) * k;
      this.shakeAmt *= Math.exp(-7 * frameDt);
    }
    const roll = ca * v.camRoll;
    this.camera.up.set(-Math.sin(roll), Math.cos(roll), 0);
    this.camera.lookAt(R * Math.sin(a) * 0.7, R - R * Math.cos(a) * 0.7, -8);
    const fov = v.fov + (st.nitroT > 0 ? 10 : 0);
    if (Math.abs(this.camera.fov - fov) > 0.05) {
      this.camera.fov += (fov - this.camera.fov) * Math.min(1, 6 * frameDt);
      this.camera.updateProjectionMatrix();
      this.fxp.setScale(window.innerHeight, this.camera.fov);
    }
    this.renderer.render(this.scene, this.camera);
  }
}
