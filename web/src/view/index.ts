// Three.js view of the sim, in the open-channel cartoon look. The surfer
// stays at z = 0 and the world scrolls past. Reads state, never writes it.
import * as THREE from 'three';
import { itemTheta, type Course, type SimState, type Tuning } from '@sim-old';
import { ITEM_STYLE } from '../items';
import { MAT, ball, merge, part, rng } from './build';
import { LEFT_GAP, LEFT_SCALE, LIP_X, LIP_Y, place, widthOf, type Placed } from './profile';
import { PROPS } from './props';
import { Sky } from './sky';
import { tintArt } from './sprites';
import { Surfer, type SurferPose } from './surfer';
import { themeOf, type Theme } from './themes';
import { blendWater, channelGeometry, waterMaterial } from './water';

export const DEFAULT_VIEW = {
  fov: 66,
  /** extra field of view on a tall phone screen */
  fovPortrait: 12,
  camDist: 5.6,
  camHeight: 2.35,
  camSpeedPull: 0.3,
  camFollow: 4,
  /** how far the camera follows the surfer across (0 to 1) and up the wave */
  camSide: 0.72,
  camRise: 0.6,
  camRoll: 0.2,
};
export type ViewTuning = typeof DEFAULT_VIEW;

const DEG = Math.PI / 180;
const Z_BACK = 25;
const AHEAD = 150;
const POOL = 28;
const FOG_NEAR = 50;
const DARK_NEAR = 5;
const DARK_FAR = 42;
/** The surfer and pickups are drawn larger than life so they read on a phone; hazards stay true to their hit width. */
const SURFER_SCALE = 1.35;
const PICKUP_SCALE = 1.25;
const CRAFT_SCALE = 0.86;
/** Pixel-ratio cap: 2 in general, 1.5 on phone-sized high-DPI screens (the water shader is fill-rate bound). */
const MAX_PIXEL_RATIO = 2;
const PHONE_PIXEL_RATIO = 1.5;
const PHONE_SIDE = 600;

/** Recycled models for one item type; `used` counts this frame's. */
interface Pool { items: THREE.Object3D[]; used: number; solid: boolean }

/** White water chasing the surfer: a pile of foam filling the channel, for a width of 1. */
function foamBall(): THREE.BufferGeometry {
  const r = rng(5);
  const parts: THREE.BufferGeometry[] = [];
  const x0 = -LEFT_GAP - LIP_X * LEFT_SCALE;
  const x1 = LIP_X;
  for (let i = 0; i < 26; i++) {
    const x = x0 + (x1 - x0) * r();
    const s = 0.1 + 0.1 * r();
    parts.push(part(ball(1, 9), i % 3 ? 0xffffff : 0xdff3fa, { scale: [s, s * 0.9, s], at: [x, 0.02 + r() * LIP_Y * 1.15, 0.05 + r() * 0.22] }));
  }
  // wall of white behind the pile, so nothing shows through
  parts.push(part(new THREE.PlaneGeometry(3, 1.6), 0xf2fbff, { at: [(x0 + x1) / 2, 0.5, 0.34], rot: [0, Math.PI, 0] }));
  return merge(parts);
}

/** The lip shut over the channel (a close-out), for a width of 1 and z from 0 to -1. */
function roofGeometry(): THREE.BufferGeometry {
  const n = 20;
  const xa = LIP_X, ya = LIP_Y;
  const xb = -LEFT_GAP - LIP_X * LEFT_SCALE, yb = LIP_Y * LEFT_SCALE;
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= n; i++) {
    const k = i / n;
    const x = xa + (xb - xa) * k;
    const y = ya + (yb - ya) * k + Math.sin(k * Math.PI) * 0.16;
    pos.push(x, y, 0, x, y, -1);
    if (i > 0) { const a = (i - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export class View {
  readonly renderer = new THREE.WebGLRenderer({ antialias: true });
  private scene = new THREE.Scene();
  private fog = new THREE.Fog(0xffffff, FOG_NEAR, AHEAD);
  private camera = new THREE.PerspectiveCamera(66, 1, 0.1, 900);
  private sky = new Sky();
  private hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
  private sun = new THREE.DirectionalLight(0xffffff, 1);
  private water = waterMaterial();
  private channel: THREE.Mesh;
  private roofMat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  private roofs: THREE.Mesh[] = [];
  private foam: THREE.Mesh;
  private surfer = new Surfer();
  private pools = new Map<string, Pool>();
  private poolList: Pool[] = [];
  /** reused every frame so render() allocates nothing */
  private poseArgs: SurferPose = {
    air: false, wiped: false, spin: 0, flip: 0, carve: 0, grab: false, stun: false, foil: false, boost: false, magnet: false, time: 0,
  };
  private themes: Theme[] = [];
  private first = 0;
  private camTheta = 0;
  private radius = 4;
  private time = 0;
  private aspect = 1;
  private at: Placed = { x: 0, y: 0, phi: 0 };
  private tmp = new THREE.Color();

  constructor(parent: HTMLElement) {
    parent.appendChild(this.renderer.domElement);
    this.scene.fog = this.fog;
    this.scene.add(this.sky.group, this.hemi, this.sun, this.sun.target);

    this.channel = new THREE.Mesh(channelGeometry(), this.water);
    this.channel.frustumCulled = false;
    // After the opaque models (so water hidden behind the surfer and props is never
    // shaded: it is the costliest shader) and before the horizon (see Sky).
    this.channel.renderOrder = 1;
    this.scene.add(this.channel);

    const roofGeo = roofGeometry();
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(roofGeo, this.roofMat);
      m.visible = false;
      m.frustumCulled = false;
      this.roofs.push(m);
      this.scene.add(m);
    }

    this.foam = new THREE.Mesh(foamBall(), MAT);
    this.foam.frustumCulled = false;
    this.scene.add(this.foam, this.surfer.root);

    // Object pools: every item model is created once here and recycled.
    for (const type of Object.keys(ITEM_STYLE)) {
      const build = PROPS[type];
      if (!build) continue;
      const proto = build();
      const kind = ITEM_STYLE[type]!.kind;
      const list: THREE.Object3D[] = [];
      for (let i = 0; i < POOL; i++) {
        const m = i === 0 ? proto : proto.clone();
        m.rotation.order = 'ZYX';
        if (kind === 'coin' || kind === 'power') m.scale.setScalar(PICKUP_SCALE);
        // long craft are trimmed to the sim's hit width
        if (type === 'jetski' || type === 'surfer') m.scale.setScalar(CRAFT_SCALE);
        m.visible = false;
        list.push(m);
        this.scene.add(m);
      }
      const pool: Pool = { items: list, used: 0, solid: kind === 'hazard' || kind === 'event' };
      this.pools.set(type, pool);
      this.poolList.push(pool);
    }
    this.resize();
    // Developer hook (read-only): lets browser perf tests read renderer.info
    // and the View without touching main.ts. Not used by the game.
    Object.assign(window, { __view: this });
  }

  /** Draw calls and triangles of the last frame (developer stats). */
  get stats(): { calls: number; triangles: number; geometries: number; textures: number; programs: number } {
    const i = this.renderer.info;
    return { calls: i.render.calls, triangles: i.render.triangles, geometries: i.memory.geometries, textures: i.memory.textures, programs: i.programs?.length ?? 0 };
  }

  resize(): void {
    const w = window.innerWidth, h = window.innerHeight;
    const cap = Math.min(w, h) <= PHONE_SIDE ? PHONE_PIXEL_RATIO : MAX_PIXEL_RATIO;
    const ratio = Math.min(window.devicePixelRatio, cap);
    if (this.renderer.getPixelRatio() !== ratio) this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.aspect = window.innerWidth / window.innerHeight;
    this.camera.aspect = this.aspect;
    this.camera.updateProjectionMatrix();
  }

  setCourse(c: Course): void {
    this.themes = c.biomes.map((b) => themeOf(b.name));
    const i = c.segs[0]?.biome ?? 0;
    this.applyTheme(this.themes[i]!, c.biomes[i]!.dark, 1);
    this.radius = c.segs[0]?.radius ?? 4;
    this.reset();
  }

  /** call at the start of every run */
  reset(): void {
    this.first = 0;
    this.camTheta = 0;
  }

  /** Blend the whole look toward a theme; k = 1 snaps (Endless changes biome mid-run). */
  private applyTheme(th: Theme, dark: boolean, k: number): void {
    this.sky.apply(th, k);
    blendWater(this.water, th, k);
    this.fog.color.lerp(this.tmp.setHex(th.fog), k);
    this.fog.near += ((dark ? DARK_NEAR : FOG_NEAR) - this.fog.near) * k;
    this.fog.far += ((dark ? DARK_FAR : AHEAD) - this.fog.far) * k;
    const u = this.water.uniforms;
    (u.uFogColor!.value as THREE.Color).copy(this.fog.color);
    u.uFogNear!.value = this.fog.near;
    u.uFogFar!.value = this.fog.far;
    this.hemi.color.lerp(this.tmp.setHex(th.ambientSky), k);
    this.hemi.groundColor.lerp(this.tmp.setHex(th.ambientWater), k);
    this.hemi.intensity += (th.ambientPower - this.hemi.intensity) * k;
    this.sun.color.lerp(this.tmp.setHex(th.sun), k);
    this.sun.intensity += (th.sunPower - this.sun.intensity) * k;
    // Light comes from the sun's side of the sky but in front of the models, so the faces the player sees are lit.
    this.sun.position.set(th.sunDir[0] * 30, th.sunDir[1] * 30 + 12, 18);
    this.roofMat.color.lerp(this.tmp.setHex(th.wall), k);
    tintArt(this.tmp.setHex(th.artTint ?? 0xffffff), k);
  }

  render(
    st: SimState, t: Tuning, c: Course, v: ViewTuning,
    carve: number, frameDt: number, taken: ReadonlySet<number>,
  ): void {
    this.time += frameDt;
    const lip = t.lipAngleDeg;
    const seg = c.segs[st.seg]!;
    const th = this.themes[seg.biome];
    if (th) this.applyTheme(th, c.biomes[seg.biome]!.dark, Math.min(1, 1.5 * frameDt));
    this.radius += (seg.radius - this.radius) * Math.min(1, 3 * frameDt);
    const R = this.radius;
    const L = widthOf(R, lip);
    const len = Z_BACK + AHEAD;
    this.channel.scale.set(L, L, len);
    this.channel.position.z = Z_BACK;
    const u = this.water.uniforms;
    u.uL!.value = L;
    u.uS!.value = st.s;
    u.uTime!.value = this.time;
    u.uSurf!.value = R * st.theta * DEG;
    u.uWake!.value = st.mode === 'ride' ? 1 : 0;

    // Close-out sections: the lip curls shut over the channel.
    let cu = 0;
    for (let i = Math.max(0, st.seg - 1); i <= st.seg + 1 && i < c.segs.length; i++) {
      const sg = c.segs[i]!;
      if (sg.close0 < 0 || cu >= this.roofs.length) continue;
      const z0 = Math.min(Z_BACK, -(sg.close0 - st.s));
      const z1 = Math.max(-AHEAD, -(sg.close1 - st.s));
      if (z1 >= z0) continue;
      const m = this.roofs[cu++]!;
      m.visible = true;
      m.position.z = z0;
      m.scale.set(L, L, z0 - z1);
    }
    for (; cu < this.roofs.length; cu++) this.roofs[cu]!.visible = false;

    // Surfer: on the water at theta; in the air, up off the lip.
    const air = st.mode === 'air';
    const foil = st.foilT > 0 && st.mode === 'ride';
    const sp = place(st.theta, air ? st.airH : foil ? 0.45 : 0, R, lip, air, this.at);
    const sx = sp.x, sy = sp.y;
    this.surfer.root.position.set(sx, sy, 0);
    this.surfer.root.scale.setScalar(SURFER_SCALE);
    this.surfer.root.rotation.z = air ? sp.phi * 0.35 : sp.phi;
    const pa = this.poseArgs;
    pa.air = air; pa.wiped = st.mode === 'wiped'; pa.spin = st.spin * DEG; pa.flip = st.flip * DEG; pa.carve = carve;
    pa.grab = st.grabTicks > 0; pa.stun = st.stunT > 0; pa.foil = foil; pa.boost = st.nitroT > 0; pa.magnet = st.magnetT > 0;
    pa.time = this.time;
    this.surfer.pose(pa);

    // The foam ball: its front is exactly `gap` metres behind the surfer.
    this.foam.position.set(0, 0, st.gap);
    this.foam.scale.set(L, L * (1 + Math.sin(this.time * 7) * 0.03), L);

    // Items inside the visible window, drawn from the pools.
    while (this.first < c.items.length && c.items[this.first]!.s < st.s - Z_BACK) this.first++;
    const pools = this.poolList;
    for (let k = 0; k < pools.length; k++) pools[k]!.used = 0;
    for (let i = this.first; i < c.items.length; i++) {
      const it = c.items[i]!;
      const z = -(it.s - st.s);
      if (z < -AHEAD) break;
      const pool = this.pools.get(it.t);
      if (!pool) continue;
      if (!pool.solid && taken.has(i)) continue;
      if (pool.used >= pool.items.length) continue;
      const m = pool.items[pool.used++]!;
      const bob = ((m.userData.bob as number | undefined) ?? 0) * Math.sin(this.time * 3 + i);
      const off = (it.air ? 2.2 : pool.solid ? 0 : 0.7) + bob;
      const p = place(itemTheta(it, st.tick, t), off, R, lip, !!it.air, this.at);
      m.visible = true;
      m.position.set(p.x, p.y, z);
      m.rotation.z = it.air ? 0 : p.phi;
      const spin = m.userData.spin as number | undefined;
      if (spin) m.rotation.y = this.time * spin + i;
      const sway = m.userData.sway as number | undefined;
      if (sway) m.rotation.y = Math.sin(this.time * sway + i) * 0.7;
      // The iceberg stands outside the channel, beyond the left wave.
      if (it.t === 'berg') { m.position.set((-LEFT_GAP - LIP_X * LEFT_SCALE) * L - 5, 0, z); m.rotation.z = 0; }
    }
    for (let k = 0; k < pools.length; k++) {
      const { items, used } = pools[k]!;
      for (let n = used; n < items.length && items[n]!.visible; n++) items[n]!.visible = false;
    }

    // Camera: behind and above, trails the surfer across the channel, pulls back with speed, never sits inside the foam.
    this.camTheta += (st.theta - this.camTheta) * Math.min(1, v.camFollow * frameDt);
    const cp = place(this.camTheta, 0, R, lip, false, this.at);
    const cz = Math.min(
      v.camDist + v.camSpeedPull * Math.max(0, st.v - seg.waveSpeed),
      Math.max(1.5, st.gap - 0.5),
    );
    const mid = LIP_X * L * 0.2;
    this.camera.position.set(mid + (cp.x - mid) * v.camSide, cp.y * v.camRise + v.camHeight, cz);
    const roll = cp.phi * v.camRoll;
    this.camera.up.set(-Math.sin(roll), Math.cos(roll), 0);
    this.camera.lookAt(mid + (sx - mid) * v.camSide * 0.9, sy * 0.75 + 0.9, -9);
    const fov = v.fov + (this.aspect < 0.8 ? v.fovPortrait : 0) + (st.nitroT > 0 ? 8 : 0);
    if (Math.abs(this.camera.fov - fov) > 0.05) {
      this.camera.fov += (fov - this.camera.fov) * Math.min(1, 6 * frameDt);
      this.camera.updateProjectionMatrix();
    }
    this.sky.group.position.copy(this.camera.position);
    this.sky.group.position.y = 0;
    this.sun.target.position.set(0, 0, -4);
    this.renderer.render(this.scene, this.camera);
  }
}
