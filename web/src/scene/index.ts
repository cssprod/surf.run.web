// The new 3D view of a run (Tube Rider remodel, ART_DIRECTION "Current look").
// Render only: reads SimState and the compiled Course, never writes them.
//
// API
//   const scene = new Scene(canvasOrContainer)   // a <canvas> to draw into, or an element to append one to
//   scene.setCourse(course, tuning?)             // once per run (also done by render when the course changes)
//   scene.render(state, course, tuning, frameDt, extra?)   // once per animation frame
//   scene.resize()                               // after the window or container changes size
//   scene.setQuality('auto' | 'high' | 'medium' | 'low')
//   scene.setLoadout({ board, wake, shorts })    // cosmetic ids from the save (view only)
//   scene.reset()                                // camera, wake and spray back to rest (a restart)
//   scene.stats                                  // draw calls, triangles, pixel ratio, tier, frame ms
//
// `extra` (all optional): `taken` item indices already collected (hidden);
// `ev` event bits accumulated since the last frame (else state.ev when the
// tick advanced); `hits` the matching item indices; `carve` -1..1 for the
// pose; `reduceMotion` caps roll and shake.
//
// Coordinates come only from ./profile (ChannelPath over the sim's
// crossSection); see that file for the floating origin and the meander.
import * as THREE from 'three';
import { EV, type CItem, type Course, type SimState, type Tuning } from '@sim/types';
import { itemX } from '@sim/items';
import { ITEM_STYLE } from '../items';
import { Sky } from './sky';
import { tintArt } from './sprites';
import { themeOf, type Theme } from './themes';
import { CameraRig } from './camera';
import { ChannelPath, newPlaced } from './profile';
import { PROPS, leapPose, propKey } from './props';
import { Quality, type QualitySetting } from './quality';
import { Spray } from './spray';
import { Surfer, type SurferPose } from './surfer';
import { TubeFx } from './tube';
import { Wake } from './wake';
import { ChannelMesh, GHOST_N, WATER_TUNING, blendWater, waterMaterial } from './water';

/** View-only constants of the scene (no gameplay numbers here). */
export const SCENE_TUNING = {
  /** metres of channel drawn ahead (sight) and behind */
  sight: 220,
  behind: 25,
  fogNear: 70,
  fogNearDark: 35,
  fogFarDark: 190,
  /** models per item type */
  pool: 28,
  /** the surfer and pickups larger than life; hazards at their true width */
  surferScale: 1.35,
  pickupScale: 1.25,
  craftScale: 0.86,
  /** hazards grow up to this factor between these distances */
  farHazardScale: 1.5,
  farFrom: 60,
  farTo: 160,
  /** a pickup on the water floats this high; an air pickup without h this high */
  pickupFloat: 0.7,
  airDefault: 2.4,
  /** sub hazards (rolled over by a tube) sit this far outside the wall */
  subDepth: 1.3,
  /** radius (m) of the clearer patch of tube wall over each of them */
  ghostWindow: 2.6,
  /** foil hover height */
  foilHover: 0.45,
  /** light shafts over gems and ramps, seen from this far */
  shaftFrom: 12,
  shaftTo: 120,
  shafts: 6,
  /** hazard signs (Settings): how many, the nearest and farthest shown, size and height over the hazard, metres */
  marks: 24, markFrom: 4, markTo: 140, markSize: 0.95, markLift: 1.9,
  /** the sign grows by its own size every this many metres away */
  markGrow: 30,
  shadows: 16,
  /** spray: particles per second at top speed, etc. */
  rooster: 120,
  railFan: 60,
  lipSpray: 50,
  /** particle caps per tier */
  sprayLimit: { high: 512, medium: 360, low: 200 },
  /** pose: carve from sideways speed (m/s) when the caller does not pass one */
  carveVx: 14,
};

export interface SceneExtra {
  taken?: ReadonlySet<number>;
  ev?: number;
  hits?: readonly number[];
  carve?: number;
  reduceMotion?: boolean;
  /** accessibility: a black-and-white warning sign over every hard hazard ahead */
  hazardMarks?: boolean;
  /** the drawn time in ticks, between the last two (the run loop interpolates): moving hazards glide between ticks */
  tickF?: number;
}
export interface SceneLoadout { board?: string; wake?: string | number; shorts?: string }

interface Pool { items: THREE.Object3D[]; used: number; kind: string; base: number }

const DEG = Math.PI / 180;
const NONE: ReadonlySet<number> = new Set();
const smooth = (e0: number, e1: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

function shaftTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 4; c.height = 128;
  const g = c.getContext('2d')!;
  const grad = g.createLinearGradient(0, 128, 0, 0);
  grad.addColorStop(0, 'rgba(255,255,255,0.75)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.3)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 4, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function blobTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(0,30,60,0.55)');
  grad.addColorStop(0.6, 'rgba(0,30,60,0.25)');
  grad.addColorStop(1, 'rgba(0,30,60,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export class Scene {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly path: ChannelPath;
  readonly quality: Quality;
  readonly cam = new CameraRig();
  private host: HTMLElement;
  private fog = new THREE.Fog(0xffffff, SCENE_TUNING.fogNear, SCENE_TUNING.sight);
  private sky = new Sky();
  private hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
  private sun = new THREE.DirectionalLight(0xffffff, 1);
  private water = waterMaterial();
  private channel: ChannelMesh;
  private wake = new Wake();
  private spray = new Spray();
  private tube = new TubeFx();
  private surfer = new Surfer();
  /** placed and tilted onto the water here; the surfer's own root sits inside */
  private rider = new THREE.Group();
  private pools = new Map<string, Pool>();
  private poolList: Pool[] = [];
  private shafts: THREE.Object3D[] = [];
  private marks: THREE.Sprite[] = [];
  private shadows: THREE.Mesh[] = [];
  private pose: SurferPose = {
    air: false, wiped: false, spin: 0, flip: 0, carve: 0, grab: false, stun: false, foil: false, boost: false, magnet: false, time: 0,
  };
  private course: Course | null = null;
  private tuning: Tuning | null = null;
  private themes: Theme[] = [];
  private useItemX = false;
  private first = 0;
  private time = 0;
  private aspect = 1;
  private lastTick = -1;
  private prevS = 0;
  private prevVx = 0;
  private wasAir = false;
  private seed = 7;
  private acc = { rooster: 0, fan: 0, lip: 0 };
  private leap = { item: -1, tick: 0, x0: 0, x1: 0, aimed: false };
  private p = newPlaced();
  private q = newPlaced();
  private tmpC = new THREE.Color();

  constructor(target: HTMLCanvasElement | HTMLElement, tuning?: Tuning) {
    const canvas = target instanceof HTMLCanvasElement ? target : undefined;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, canvas, powerPreference: 'high-performance' });
    this.host = canvas ? (canvas.parentElement ?? document.body) : target;
    if (!canvas) target.appendChild(this.renderer.domElement);
    this.quality = new Quality(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
    this.path = new ChannelPath(tuning ?? ({ floorHalf: 5.5, wallRadius: 6.6, lipAngleDeg: 100 } as Tuning));

    this.scene.fog = this.fog;
    this.scene.add(this.sky.group, this.hemi, this.sun, this.sun.target);
    this.channel = new ChannelMesh(this.water);
    // after the opaque models and before the horizon (see sky.ts)
    this.channel.mesh.renderOrder = 1;
    this.scene.add(this.channel.mesh, this.spray.mesh, this.tube.group);

    this.rider.rotation.order = 'ZYX';
    this.rider.add(this.surfer.root);
    this.surfer.root.scale.setScalar(SCENE_TUNING.surferScale);
    this.scene.add(this.rider);

    const blob = blobTexture();
    const shadowGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false, fog: false });
    for (let i = 0; i < SCENE_TUNING.shadows; i++) {
      const m = new THREE.Mesh(shadowGeo, shadowMat);
      m.rotation.order = 'ZYX';
      m.visible = false;
      m.renderOrder = 2;
      this.shadows.push(m);
      this.scene.add(m);
    }
    for (let i = 0; i < SCENE_TUNING.shafts; i++) {
      const gem = i % 2 === 0;
      const b = PROPS[gem ? 'beam.gem' : 'beam'];
      const m = b ? b() : this.fallbackShaft();
      m.visible = false;
      m.userData.gem = gem;
      this.shafts.push(m);
      this.scene.add(m);
    }
    // hazard signs (Settings): one shared picture, a pool of sprites
    {
      const mat = new THREE.SpriteMaterial({ map: hazardSignTexture(), depthWrite: false, fog: false });
      for (let n = 0; n < SCENE_TUNING.marks; n++) {
        const sp = new THREE.Sprite(mat);
        sp.center.set(0.5, 0);
        sp.visible = false;
        sp.renderOrder = 3;
        this.marks.push(sp);
        this.scene.add(sp);
      }
    }
    // item pools: every model is built once here and recycled (keys: propKey of the item)
    for (const key of Object.keys(PROPS)) {
      const build = PROPS[key];
      if (!build || NOT_ITEMS.has(key)) continue;
      const id = key === 'leap' ? 'jetski' : key.startsWith('sub.') ? 'sub' : key;
      const kind = id === 'sub' ? 'ghost' : ITEM_STYLE[id]?.kind ?? (id === 'ramp' ? 'event' : 'hazard');
      const proto = build();
      let base = 1;
      if (kind === 'coin' || kind === 'power') base = SCENE_TUNING.pickupScale;
      if (id === 'jetski' || id === 'surfer') base = SCENE_TUNING.craftScale;
      const n = key === 'leap' ? 4 : SCENE_TUNING.pool;
      const list: THREE.Object3D[] = [];
      for (let i = 0; i < n; i++) {
        const m = i === 0 ? proto : proto.clone();
        m.rotation.order = 'ZYX';
        m.scale.setScalar(base);
        m.visible = false;
        list.push(m);
        this.scene.add(m);
      }
      const pool: Pool = { items: list, used: 0, kind, base };
      this.pools.set(key, pool);
      this.poolList.push(pool);
    }
    this.applyQuality();
    this.resize();
    // developer hook (read-only): stats and state for browser checks
    Object.assign(window, { __view: this });
  }

  /** Draw calls, triangles, pixel ratio, tier and frame time of the last frame. */
  get stats(): { calls: number; triangles: number; ratio: number; tier: string; ms: number; spray: number; rows: number; drawnS: number; drawnX: number } {
    const i = this.renderer.info;
    return {
      calls: i.render.calls, triangles: i.render.triangles, ratio: this.renderer.getPixelRatio(), tier: this.quality.tier,
      ms: this.quality.avgMs, spray: this.spray.alive, rows: this.channel.rows, drawnS: this.prevS, drawnX: this.drawnX,
    };
  }
  /** the x last drawn (play-test motion probes) */
  private drawnX = 0;

  resize(): void {
    const el = this.renderer.domElement.parentElement ?? this.host;
    const w = el === document.body ? window.innerWidth : el.clientWidth || window.innerWidth;
    const h = el === document.body ? window.innerHeight : el.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    this.aspect = w / Math.max(1, h);
    this.cam.snapFov(this.aspect, false);
  }

  /** The on-screen control cluster: -1 on the left, 1 on the right, 0 hidden. The picture makes room for it. */
  setPadSide(side: number): void {
    this.cam.setPadSide(side, this.aspect);
  }

  setQuality(q: QualitySetting): void {
    this.quality.set(q);
    this.applyQuality();
  }

  private applyQuality(): void {
    const Q = this.quality;
    if (this.renderer.getPixelRatio() !== Q.ratio) {
      this.renderer.setPixelRatio(Q.ratio);
      const s = this.renderer.getSize(new THREE.Vector2());
      this.renderer.setSize(s.x, s.y);
    }
    this.spray.limit = SCENE_TUNING.sprayLimit[Q.tier];
    this.water.uniforms.uDetail!.value = Q.tier === 'low' ? 0 : 1;
  }

  setLoadout(l: SceneLoadout): void {
    this.wake.setStyle(l.wake);
    const s = this.surfer as unknown as { setLoadout?: (l: SceneLoadout) => void; wake?: { color: number; rainbow: boolean } };
    if (typeof s.setLoadout === 'function') s.setLoadout(l);
    // the surfer resolves cosmetic ids when it knows them; its wake colour wins
    if (s.wake && typeof s.wake.color === 'number') { this.wake.color.setHex(s.wake.color); this.wake.rainbow = !!s.wake.rainbow; }
  }

  setCourse(c: Course, t?: Tuning): void {
    const tu = t ?? this.tuning ?? this.path.t;
    this.course = c;
    this.tuning = tu;
    this.path.setCourse(c, tu);
    this.themes = c.biomes.map((b) => themeOf(b.name));
    const b = c.segs[0]?.biome ?? 0;
    if (this.themes[b]) this.applyTheme(this.themes[b]!, !!c.biomes[b]?.dark, 1);
    const u = this.water.uniforms;
    u.uA!.value = tu.floorHalf;
    u.uW!.value = this.path.W;
    u.uCrest!.value = WATER_TUNING.crestLen;
    // itemX is the one item position function; until the sim's rules land it throws, so fall back to item.x
    this.useItemX = false;
    try { if (c.items[0]) { itemX(c.items[0], 0, tu); this.useItemX = true; } } catch { this.useItemX = false; }
    this.reset();
  }

  reset(): void {
    this.first = 0;
    this.leap.item = -1;
    this.lastTick = -1;
    this.cam.reset();
    this.wake.reset();
    this.spray.clear();
  }

  private applyTheme(th: Theme, dark: boolean, k: number): void {
    const T = SCENE_TUNING;
    this.sky.apply(th, k);
    blendWater(this.water, th, k);
    this.fog.color.lerp(this.tmpC.setHex(th.fog), k);
    this.fog.near += ((dark ? T.fogNearDark : T.fogNear) - this.fog.near) * k;
    this.fog.far += ((dark ? T.fogFarDark : T.sight) - this.fog.far) * k;
    const u = this.water.uniforms;
    (u.uFogColor!.value as THREE.Color).copy(this.fog.color);
    u.uFogNear!.value = this.fog.near;
    u.uFogFar!.value = this.fog.far;
    const su = this.spray.material.uniforms;
    (su.uFogColor!.value as THREE.Color).copy(this.fog.color);
    su.uFogNear!.value = this.fog.near;
    su.uFogFar!.value = this.fog.far;
    this.hemi.color.lerp(this.tmpC.setHex(th.ambientSky), k);
    this.hemi.groundColor.lerp(this.tmpC.setHex(th.ambientWater), k);
    this.hemi.intensity += (th.ambientPower - this.hemi.intensity) * k;
    this.sun.color.lerp(this.tmpC.setHex(th.sun), k);
    this.sun.intensity += (th.sunPower - this.sun.intensity) * k;
    tintArt(this.tmpC.setHex(th.artTint ?? 0xffffff), k);
  }

  private fallbackShaft(): THREE.Object3D {
    const m = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.6, 34, 18, 1, true).translate(0, 17, 0),
      new THREE.MeshBasicMaterial({
        map: shaftTexture(), color: 0xfff3b0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide, fog: false,
      }),
    );
    m.renderOrder = 4;
    return m;
  }

  private rnd(): number {
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  private ix(it: CItem, tick: number, t: Tuning): number {
    return this.useItemX ? itemX(it, tick, t) : it.x;
  }

  render(st: SimState, c: Course, t: Tuning, frameDt: number, extra?: SceneExtra): void {
    const T = SCENE_TUNING;
    const dt = Math.min(0.1, Math.max(0, frameDt));
    if (c !== this.course || t !== this.tuning) this.setCourse(c, t);
    this.time += dt;
    const path = this.path;
    const seg = c.segs[Math.min(st.seg, c.segs.length - 1)];
    const kNow = path.kAt(st.s);

    // quality governor (never inside a tube)
    if (this.quality.update(frameDt, kNow > 0)) this.applyQuality();

    if (seg) {
      const th = this.themes[seg.biome];
      if (th) this.applyTheme(th, !!c.biomes[seg.biome]?.dark, Math.min(1, 1.5 * dt));
    }

    // floating origin at the rider; carry the spray with the course
    path.setOrigin(st.s);
    const po = path.centre(this.prevS, this.p);
    this.spray.shift(-po.x, -po.z);
    this.prevS = st.s;
    this.drawnX = st.x;

    // events since the last frame
    const newTick = st.tick !== this.lastTick;
    const ev = extra?.ev ?? (newTick ? st.ev : 0);
    const hits = extra?.hits ?? (newTick ? st.hits : NONE_HITS);
    this.lastTick = st.tick;

    // ---- water
    this.channel.update(path, st.s);
    const u = this.water.uniforms;
    u.uTime!.value = this.time;
    u.uRiderS!.value = st.s;
    const air = st.mode === 'air';
    const riding = st.mode === 'ride' && st.foilT <= 0;
    this.wake.update(dt, st.s, st.x, st.vx, riding, path.W);
    this.wake.write(u.uWake!.value as THREE.Vector4[], st.s, st.x, riding, st.vx);
    (u.uWakeCol!.value as THREE.Color).copy(this.wake.color);
    u.uWakeRainbow!.value = this.wake.rainbow ? 1 : 0;
    this.tube.update(c, path, st.s, st.x, dt, this.spray, this.time);
    u.uEnterS!.value = this.tube.enterS;
    u.uExitS!.value = this.tube.exitS;
    const tubeSeen = this.channel.maxK > 0.6;
    if (this.water.transparent !== tubeSeen) { this.water.transparent = tubeSeen; this.water.needsUpdate = true; }

    // ---- rider
    const foil = st.foilT > 0 && st.mode === 'ride';
    const h = air ? st.h : foil ? T.foilHover : 0;
    const rp = path.place(st.s, st.x, h, this.p);
    this.rider.position.set(rp.x, rp.y, rp.z);
    const tiltDraw = air ? rp.tilt * (rp.k + (1 - rp.k) * 0.35) : rp.tilt;
    this.rider.rotation.set(0, -rp.yaw, tiltDraw);
    const pa = this.pose;
    pa.air = air; pa.wiped = st.mode === 'wiped';
    pa.spin = st.spin * DEG; pa.flip = st.flip * DEG;
    pa.carve = extra?.carve ?? Math.max(-1, Math.min(1, st.vx / T.carveVx));
    pa.grab = st.grabTicks > 0; pa.stun = false; pa.foil = foil; pa.boost = st.nitroT > 0; pa.magnet = st.magnetT > 0;
    pa.time = this.time;
    // the richer optional fields of the WP3b surfer (ignored by an older one)
    pa.lean = pa.carve; pa.crouch = st.crouch && st.mode === 'ride'; pa.duck = st.duckT > 0 && st.mode === 'ride';
    pa.launch = st.launch; pa.h = h; pa.vh = st.vh; pa.grabIndex = t.grabIndex; pa.shield = st.shield > 0;
    pa.blink = st.invulnT > 0 && st.mode !== 'wiped';
    this.surfer.pose(pa);

    // ---- spray
    this.emitSpray(st, t, ev, hits, c, riding, air, dt);
    this.spray.update(dt);

    // ---- items
    this.placeItems(st, c, t, extra?.taken ?? NONE, extra?.tickF ?? st.tick, !!extra?.hazardMarks);

    // ---- camera, sky, light
    this.cam.reduceMotion = !!extra?.reduceMotion;
    if (ev & EV.LAND) this.cam.shake(0.12);
    if (ev & (EV.STUMBLE | EV.WIPE | EV.SHIELD)) this.cam.shake(0.3);
    if (ev & EV.SMASH) this.cam.shake(0.2);
    this.cam.update(path, st.s, st.x, air ? 0 : st.vx, h, st.v, t.speedCap, st.nitroT > 0, this.aspect, dt);
    const cam = this.cam.camera;
    this.sky.group.position.set(cam.position.x, 0, cam.position.z);
    const th = seg ? this.themes[seg.biome] : undefined;
    const rpos = this.rider.position;
    if (th) {
      const d = th.sunDir;
      this.sun.position.set(rpos.x + d[0] * 30, d[1] * 30 + 12, rpos.z + 18);
    }
    this.sun.target.position.set(rpos.x, 0, rpos.z - 4);
    this.renderer.render(this.scene, cam);
  }

  private emitSpray(st: SimState, t: Tuning, ev: number, hits: readonly number[], c: Course, riding: boolean, air: boolean, dt: number): void {
    const T = SCENE_TUNING;
    const path = this.path;
    const spray = this.spray;
    const sp = Math.min(1, Math.max(0, (st.v - 20) / Math.max(1, t.speedCap - 20)));
    const fwd = this.q;
    // forward (travel) direction in world: (sin yaw, 0, -cos yaw)
    path.centre(st.s, fwd);
    const fx = Math.sin(fwd.yaw), fz = -Math.cos(fwd.yaw);
    if (riding) {
      // rooster tail behind the board, growing with speed
      this.acc.rooster += dt * T.rooster * (0.25 + sp);
      while (this.acc.rooster >= 1) {
        this.acc.rooster -= 1;
        const p = path.place(st.s - 1.0 - this.rnd() * 0.5, st.x + (this.rnd() - 0.5) * 0.6, 0.15, this.p);
        const up = 3 + 4 * sp * this.rnd();
        const keep = st.v * (0.86 + 0.1 * this.rnd());
        spray.emit(p.x, p.y, p.z, fx * keep + p.nx * up + (this.rnd() - 0.5) * 1.5, p.ny * up, fz * keep + p.nz * up,
          0.05 + 0.07 * this.rnd() + 0.04 * sp, 0.45 + 0.25 * this.rnd(), 0xffffff, 1, 0.8);
      }
      // rail fan when carving hard or crouched
      const carve = Math.abs(st.vx);
      if (carve > 7 || st.crouch) {
        this.acc.fan += dt * T.railFan * Math.min(1.5, carve / 12 + (st.crouch ? 0.5 : 0));
        const out = st.vx > 0 ? -1 : 1;
        while (this.acc.fan >= 1) {
          this.acc.fan -= 1;
          const p = path.place(st.s - 0.2 + this.rnd() * 0.6, st.x + out * 0.45, 0.1, this.p);
          // sideways in the surface plane: the channel's right vector rotated by the tilt
          const rx = Math.cos(fwd.yaw) * Math.cos(p.tilt), ry = Math.sin(p.tilt), rz = Math.sin(fwd.yaw) * Math.cos(p.tilt);
          const sv = out * (3 + 4 * this.rnd()), uv = 2.5 + 3 * this.rnd(), keep = st.v * 0.75;
          spray.emit(p.x, p.y, p.z, rx * sv + p.nx * uv + fx * keep, ry * sv + p.ny * uv, rz * sv + p.nz * uv + fz * keep,
            0.06 + 0.08 * this.rnd(), 0.45, 0xffffff, 1, 0.8);
        }
      }
      // slash burst when the steering flips at speed
      if (Math.sign(st.vx) !== Math.sign(this.prevVx) && Math.abs(this.prevVx) > 6) {
        this.burst(st.s, st.x, 0.2, 22, 6, st.v * 0.7, 0xffffff, 0.24);
      }
    }
    this.prevVx = st.vx;
    if (ev & EV.LAUNCH) this.burst(st.s, st.x, 0.1, 30, 7, st.v * 0.6, 0xffffff, 0.3);
    if ((ev & EV.LAND) || (this.wasAir && !air && st.mode === 'ride')) this.ring(st.s, st.x, 34, st.v * 0.8);
    this.wasAir = air;
    // hits: pickups sparkle, crates splinter, hard things splash
    for (let i = 0; i < hits.length; i++) {
      const it = c.items[hits[i]!];
      if (!it) continue;
      const x = this.ix(it, st.tick, t);
      if (it.t === 'dollar') this.burst(it.s, x, 0.8, 10, 3, st.v * 0.9, 0xffe066, 0.16, 0);
      else if (it.t === 'pearl') this.burst(it.s, x, 0.8, 14, 3, st.v * 0.9, 0x7fd8ff, 0.18, 0);
      else if (it.t === 'kelp') this.burst(it.s, x, 0.5, 18, 6, st.v * 0.6, 0xa86a32, 0.16, 1.4);
      else if (it.t === 'jetski') this.burst(it.s, x, 0.2, 26, 7, st.v * 0.6, 0xffffff, 0.32);
      else if (ITEM_STYLE[it.t]?.kind === 'hazard') this.burst(it.s, x, 0.3, 22, 6, st.v * 0.6, 0xffffff, 0.3);
    }
    if ((ev & EV.LEAP) && st.leapItem >= 0) {
      const it = c.items[st.leapItem];
      if (it) this.burst(it.s, this.ix(it, st.leapTick, t), 0.2, 24, 6, 0, 0xffffff, 0.32);
    }
    // spindrift off both lips ahead (open channel only)
    this.acc.lip += dt * T.lipSpray;
    const W = path.W;
    while (this.acc.lip >= 1) {
      this.acc.lip -= 1;
      const ds = 8 + this.rnd() * 110;
      const s = st.s + ds;
      if (path.kAt(s) > 0.3) continue;
      const side = this.rnd() < 0.5 ? -1 : 1;
      const p = path.place(s, side * (W - 0.2), 0.3, this.p);
      const out = 2 + 3 * this.rnd();
      spray.emit(p.x, p.y, p.z, side * out * 0.6 + p.nx, 1.5 + 2 * this.rnd(), (this.rnd() - 0.5) * 2,
        0.35 + 0.4 * this.rnd(), 0.9 + 0.5 * this.rnd(), 0xffffff, 0.25, 1.4);
    }
  }

  /** A burst of droplets at a course point. `keep` is the forward speed they keep (they travel with the rider). */
  private burst(s: number, x: number, h: number, n: number, speed: number, keep: number, color: number, size: number, grav = 1): void {
    const p = this.path.place(s, x, h, this.p);
    const fx = Math.sin(p.yaw), fz = -Math.cos(p.yaw);
    for (let i = 0; i < n; i++) {
      const a = this.rnd() * Math.PI * 2, r = speed * (0.4 + 0.6 * this.rnd());
      const up = speed * (0.5 + 0.7 * this.rnd());
      this.spray.emit(p.x, p.y, p.z,
        Math.cos(a) * r + p.nx * up + fx * keep, p.ny * up + Math.sin(a) * r * 0.3, Math.sin(a) * r + p.nz * up + fz * keep,
        size * (0.35 + 0.6 * this.rnd()), 0.5 + 0.4 * this.rnd(), color, grav, 0.8);
    }
  }

  /** The splash ring on landing. */
  private ring(s: number, x: number, n: number, keep: number): void {
    const p = this.path.place(s, x, 0.1, this.p);
    const fx = Math.sin(p.yaw), fz = -Math.cos(p.yaw);
    const cy = Math.cos(p.yaw), sy = Math.sin(p.yaw);
    const ct = Math.cos(p.tilt), stl = Math.sin(p.tilt);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const across = Math.cos(a) * 6, along = Math.sin(a) * 6;
      // across in the surface plane (right vector tilted), along the channel
      const vx = cy * ct * across + fx * (along + keep), vy = stl * across + 2.5, vz = sy * ct * across + fz * (along + keep);
      this.spray.emit(p.x, p.y, p.z, vx + p.nx * 2, vy + p.ny * 1.5, vz + p.nz * 2, 0.14 + 0.1 * this.rnd(), 0.55, 0xffffff, 1, 1.0);
    }
  }

  private placeItems(st: SimState, c: Course, t: Tuning, taken: ReadonlySet<number>, tickF: number, marks: boolean): void {
    const T = SCENE_TUNING;
    const path = this.path;
    while (this.first < c.items.length && c.items[this.first]!.s < st.s - T.behind) this.first++;
    const pools = this.poolList;
    for (let k = 0; k < pools.length; k++) pools[k]!.used = 0;
    // remember the armed leap so its arc and splash finish after the sim lets go of it
    if (st.leapItem >= 0 && st.leapItem !== this.leap.item) {
      const it = c.items[st.leapItem]!;
      this.leap.item = st.leapItem; this.leap.tick = st.leapTick;
      this.leap.x0 = this.ix(it, st.leapTick, t); this.leap.x1 = st.leapX1; this.leap.aimed = st.leapAimed;
    }
    for (let n = 0; n < this.shafts.length; n++) this.shafts[n]!.visible = false;
    let shaftN = 0, shadowN = 0, ghostN = 0, markN = 0;
    const ghosts = this.water.uniforms.uGhost!.value as THREE.Vector4[];
    for (let i = this.first; i < c.items.length; i++) {
      const it = c.items[i]!;
      const dist = it.s - st.s;
      if (dist > T.sight) break;
      const key = propKey(it.t, it.leap, it.sub);
      const pool = this.pools.get(key);
      if (!pool) continue;
      const pickup = pool.kind === 'coin' || pool.kind === 'power';
      if (pickup && taken.has(i)) continue;
      if (pool.used >= pool.items.length) continue;
      const m = pool.items[pool.used++]!;
      let x = this.ix(it, tickF, t);
      let h = 0;
      if (it.air) h = it.h > 0 ? it.h : T.airDefault;
      else if (pickup) h = T.pickupFloat;
      if (it.sub) {
        h = -T.subDepth;
        if (ghostN < GHOST_N && dist > -T.behind) ghosts[ghostN++]!.set(it.s, x, T.ghostWindow, 1);
      }
      // leaping shark: before the jump the fin turns toward the rider; then the arc (props.leapPose)
      let phase = -2, dx = 0, aimed = false;
      if (key === 'leap') {
        if (this.leap.item === i) {
          x = this.leap.x0;
          dx = this.leap.x1 - this.leap.x0;
          aimed = this.leap.aimed;
          phase = (tickF - this.leap.tick) / (2 * t.tickHz);
        } else {
          const tArm = dist / Math.max(1, st.v) - t.sharkLeapLead;
          phase = -Math.min(1, Math.max(0, tArm));
          aimed = Math.abs(st.x) <= t.floorHalf + t.sharkLeapReach;
          dx = st.x - x;
        }
      }
      const bob = ((m.userData.bob as number | undefined) ?? 0) * Math.sin(this.time * 3 + i);
      const p = path.place(it.s, x, h + bob, this.p);
      m.visible = true;
      m.position.set(p.x, p.y, p.z);
      const tilt = it.air ? p.tilt * p.k : p.tilt;
      let ry = -p.yaw;
      const spin = m.userData.spin as number | undefined;
      if (spin) ry += this.time * spin + i;
      const sway = m.userData.sway as number | undefined;
      if (sway) ry += Math.sin(this.time * sway + i) * 0.7;
      m.rotation.set(0, ry, tilt);
      if (key === 'leap') leapPose(m, phase, dx, aimed, this.time);
      let sc = pool.base;
      if (pool.kind === 'hazard') sc *= 1 + (T.farHazardScale - 1) * smooth(T.farFrom, T.farTo, dist);
      m.scale.setScalar(sc);
      // hazard sign (Settings, colour-blind aid): the same black-and-white triangle over every hard hazard
      if (marks && pool.kind === 'hazard' && !it.sub && dist > T.markFrom && dist < T.markTo && markN < this.marks.length) {
        const mk = this.marks[markN++]!;
        const g = path.place(it.s, x, h + T.markLift * sc + bob, this.q);
        mk.position.set(g.x, g.y, g.z);
        mk.scale.setScalar(T.markSize * (1 + dist / T.markGrow));   // keeps a readable size on screen far ahead
        mk.visible = true;
      }
      // light shaft over gems and ramps
      const gem = it.t === 'pearl';
      if ((gem || it.t === 'ramp') && dist > T.shaftFrom && dist < T.shaftTo) {
        for (let n = 0; n < this.shafts.length; n++) {
          const sh = this.shafts[n]!;
          if (sh.visible || (sh.userData.gem as boolean) !== gem) continue;
          const g = path.place(it.s, x, 0, this.q);
          sh.position.set(g.x, g.y, g.z);
          sh.rotation.set(0, -g.yaw, g.tilt);
          sh.visible = true;
          shaftN++;
          break;
        }
      }
      // blob shadow under things off the water
      if (h > 0.3 && !it.sub && shadowN < this.shadows.length && dist < 90) {
        const sd = this.shadows[shadowN++]!;
        const g = path.place(it.s, x, 0.04, this.q);
        sd.position.set(g.x, g.y, g.z);
        sd.rotation.set(0, -g.yaw, g.tilt);
        const k = Math.max(0.3, 1 - h * 0.15);
        sd.scale.set(1.1 * k, 1, 1.1 * k);
        sd.visible = true;
      }
    }
    for (let k = 0; k < pools.length; k++) {
      const { items, used } = pools[k]!;
      for (let n = used; n < items.length && items[n]!.visible; n++) items[n]!.visible = false;
    }
    void shaftN;
    for (let n = ghostN; n < GHOST_N; n++) ghosts[n]!.w = 0;
    for (let n = shadowN; n < this.shadows.length; n++) this.shadows[n]!.visible = false;
    for (let n = markN; n < this.marks.length; n++) this.marks[n]!.visible = false;
  }
}

const NONE_HITS: readonly number[] = [];

/**
 * The hazard sign: a white-rimmed black triangle with a white "!" (shape and
 * contrast, never colour alone), drawn once into a canvas. Pickups never get it.
 */
function hazardSignTexture(): THREE.Texture {
  const S = 128;
  const cv = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  if (!cv) return new THREE.Texture();
  cv.width = cv.height = S;
  const g = cv.getContext('2d')!;
  const tri = (inset: number): void => {
    g.beginPath();
    g.moveTo(S / 2, 6 + inset);
    g.lineTo(S - 6 - inset * 0.87, S - 8 - inset * 0.5);
    g.lineTo(6 + inset * 0.87, S - 8 - inset * 0.5);
    g.closePath();
  };
  g.lineJoin = 'round';
  tri(0); g.fillStyle = '#ffffff'; g.fill(); g.lineWidth = 10; g.strokeStyle = '#ffffff'; g.stroke();
  tri(12); g.fillStyle = '#111111'; g.fill();
  g.fillStyle = '#ffffff';
  g.fillRect(S / 2 - 7, 44, 14, 42);
  g.beginPath(); g.arc(S / 2, 100, 8, 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
/** PROPS keys that are not level items */
const NOT_ITEMS = new Set(['beam', 'beam.gem', 'tubemark']);
