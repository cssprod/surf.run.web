// Placeholder-art Three.js view of the sim. The surfer stays at z = 0 and the
// world scrolls past. Reads state, never writes it.
import * as THREE from 'three';
import { itemTheta, type Course, type SimState, type Tuning } from '@sim';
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

/** Colours (CSS strings) and the celebration id from the equipped cosmetics; empty = default. */
export interface Look { board?: string; nose?: string; suit?: string; trail?: string; celebration?: string }
const DEFAULT_LOOK: Required<Look> = { board: '#ff4d6d', nose: '#ffd166', suit: '#222b33', trail: '', celebration: '' };
const TRAIL = 48;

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
  private surfer = new THREE.Group();
  private rig = new THREE.Group();
  private body: THREE.Mesh;
  private bodyMat = new THREE.MeshBasicMaterial({ color: 0x222b33 });
  private boardMat = new THREE.MeshBasicMaterial({ color: 0xff4d6d });
  private noseMat = new THREE.MeshBasicMaterial({ color: 0xffd166 });
  private look: Required<Look> = { ...DEFAULT_LOOK };
  // Wake trail (cosmetic): pooled spray quads dropped behind the board.
  private trailMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7, depthWrite: false });
  private trail: Array<{ m: THREE.Mesh; life: number }> = [];
  private trailNext = 0;
  private trailAcc = 0;
  private celebrateT = 0;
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

    const board = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.08, 1.9), this.boardMat);
    board.position.y = 0.06;
    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.09, 0.4), this.noseMat);
    nose.position.set(0, 0.07, -0.9);
    this.body = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.1, 0.4), this.bodyMat);
    this.rig.add(board, nose, this.body);
    this.surfer.add(this.rig);
    this.scene.add(this.surfer);
    const drop = new THREE.PlaneGeometry(0.35, 0.35);
    for (let i = 0; i < TRAIL; i++) {
      const m = new THREE.Mesh(drop, this.trailMat);
      m.visible = false;
      this.trail.push({ m, life: 0 });
      this.scene.add(m);
    }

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
    this.celebrateT = 0;
    for (const d of this.trail) { d.life = 0; d.m.visible = false; }
  }

  /** Equipped cosmetics. Power-up and stun tints still override them, for readability. */
  setLook(l: Look): void {
    this.look = { ...DEFAULT_LOOK, ...Object.fromEntries(Object.entries(l).filter(([, v]) => v)) };
    this.noseMat.color.set(this.look.nose);
    this.trailMat.color.set(this.look.trail || '#ffffff');
  }

  /** Short view-only celebration after a finish (the cosmetic landing celebration). */
  celebrate(): void {
    this.celebrateT = 1.6;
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
    this.body.scale.x = 1;
    this.body.scale.y = air && st.grabTicks > 0 ? 0.55 : 1;
    this.body.position.y = 0.1 + 0.55 * this.body.scale.y;
    this.rig.position.y = 0;
    if (this.celebrateT > 0 && st.mode === 'done') this.animateCelebration(frameDt);
    if (st.stunT > 0) this.bodyMat.color.setHex(0xd94bff);
    else this.bodyMat.color.set(this.look.suit);
    if (st.nitroT > 0 || st.foilT > 0 || st.magnetT > 0) {
      this.boardMat.color.setHex(st.nitroT > 0 ? 0xff9a1f : st.foilT > 0 ? 0x2f6bff : 0xff2f6b);
    } else this.boardMat.color.set(this.look.board);
    this.updateTrail(st, frameDt);

    this.foam.position.set(-20, 10, st.gap);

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
    const roll = ca * v.camRoll;
    this.camera.up.set(-Math.sin(roll), Math.cos(roll), 0);
    this.camera.lookAt(R * Math.sin(a) * 0.7, R - R * Math.cos(a) * 0.7, -8);
    const fov = v.fov + (st.nitroT > 0 ? 10 : 0);
    if (Math.abs(this.camera.fov - fov) > 0.05) {
      this.camera.fov += (fov - this.camera.fov) * Math.min(1, 6 * frameDt);
      this.camera.updateProjectionMatrix();
    }
    this.renderer.render(this.scene, this.camera);
  }

  private updateTrail(st: SimState, frameDt: number): void {
    if (this.look.trail) {
      this.trailAcc += frameDt;
      // Drops are spawned at the board and drift back (+z) as the world scrolls past.
      while (st.mode === 'ride' && this.trailAcc > 1 / 40) {
        this.trailAcc -= 1 / 40;
        const d = this.trail[this.trailNext]!;
        this.trailNext = (this.trailNext + 1) % this.trail.length;
        d.life = 0.6;
        d.m.position.set(this.surfer.position.x + (Math.random() - 0.5) * 0.3, this.surfer.position.y + 0.15, 0.9);
        d.m.visible = true;
      }
      if (st.mode !== 'ride') this.trailAcc = 0;
    }
    for (const d of this.trail) {
      if (d.life <= 0) continue;
      d.life -= frameDt;
      d.m.position.z += st.v * frameDt;
      d.m.position.y += 0.6 * frameDt;
      d.m.scale.setScalar(0.4 + d.life);
      d.m.quaternion.copy(this.camera.quaternion);
      if (d.life <= 0) d.m.visible = false;
    }
  }

  private animateCelebration(frameDt: number): void {
    this.celebrateT = Math.max(0, this.celebrateT - frameDt);
    const k = Math.sin((1.6 - this.celebrateT) * Math.PI * 2.5) * Math.min(1, this.celebrateT);
    switch (this.look.celebration) {
      case 'celebration.shaka': this.rig.rotation.z = 0.35 * k; break;
      case 'celebration.fist': this.body.scale.y = 1 + 0.25 * Math.abs(k); break;
      case 'celebration.hop': this.rig.position.y = 0.6 * Math.abs(k); break;
      case 'celebration.wave': this.rig.rotation.y = 0.8 * k; break;
      case 'celebration.flex': this.body.scale.x = 1 + 0.5 * Math.abs(k); break;
      default: this.rig.position.y = 0.25 * Math.abs(k);
    }
  }
}
