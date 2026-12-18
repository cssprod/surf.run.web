// Cartoon Three.js view of the sim (docs/ART_DIRECTION.md). The surfer stays
// at z = 0 and the world scrolls past. Reads state, never writes it.
//
// Everything is built once in the constructor and pooled: item models, foam
// puffs, spray, wake, weather. Nothing is allocated per frame during a run.
import * as THREE from 'three';
import { itemTheta, type Course, type SimState, type Tuning } from '@sim';
import { ITEM_STYLE } from './items';
import { LOOKS, lookFor, type BiomeLook } from './look/biomes';
import {
  HIBISCUS, ITEM_MODELS, boardMesh, buildSet, cloud, figure, poseFigure, tintCoin, type Figure, type SetPieceGroup,
} from './look/models';
import { DOT_TEX, STAR_TEX, hash, part, toon } from './look/toon';
import { arcStrip, seaMaterial, skyMaterial, waterMaterial } from './look/water';

export const DEFAULT_VIEW = {
  fov: 70,
  camDist: 5.4,
  camSpeedPull: 0.3,
  camFollow: 4,
  camRadius: 0.45,
  camRoll: 0.3,
};
export type ViewTuning = typeof DEFAULT_VIEW;

const DEG = Math.PI / 180;
const Z_BACK = 25;
const AHEAD = 150;
const POOL = 28;
const LIP_PUFFS = 200;
const LIP_SPACING = 0.9;
const SPRAY = 170;
const FOAMBALL = 56;
const WAKE = 14;
const BURSTS = 10;
const BURST_PTS = 10;
const WEATHER = 520;

type ColorKey = 'skyTop' | 'skyHorizon' | 'seaFar' | 'sunColor' | 'hemiSky' | 'hemiGround' | 'deep' | 'mid' | 'lip' | 'line' | 'foam' | 'flat' | 'cloud';
const COLOR_KEYS: ColorKey[] = ['skyTop', 'skyHorizon', 'seaFar', 'sunColor', 'hemiSky', 'hemiGround', 'deep', 'mid', 'lip', 'line', 'foam', 'flat', 'cloud'];

interface Burst { pts: THREE.Points; s: number; ang: number; off: number; t0: number; on: boolean }
interface PoolEntry { holder: THREE.Group; model: THREE.Group }

export class View {
  readonly renderer = new THREE.WebGLRenderer({ antialias: true });
  /** true while menus are up: the water keeps flowing so the scene stays alive */
  idle = false;
  private scene = new THREE.Scene();
  private fog = new THREE.Fog(0xffffff, 40, AHEAD);
  private camera = new THREE.PerspectiveCamera(72, 1, 0.1, 420);
  private looks: BiomeLook[] = [];
  private biome = -1;
  private col = Object.fromEntries(COLOR_KEYS.map((k) => [k, new THREE.Color()])) as Record<ColorKey, THREE.Color>;
  private num = { sunIntensity: 2.5, hemiIntensity: 1.5, fogNear: 40, fogFar: AHEAD };
  private sunDir = new THREE.Vector3(0, 1, 0);
  private hemi = new THREE.HemisphereLight(0xffffff, 0x2a7fa8, 1.5);
  private sun = new THREE.DirectionalLight(0xffffff, 2.5);

  // environment
  private sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), skyMaterial());
  private sea = new THREE.Mesh(new THREE.PlaneGeometry(900, 900, 1, 1), seaMaterial());
  private backdrop = new THREE.Group();
  private sets = new Map<string, SetPieceGroup>();
  private activeSet: SetPieceGroup | null = null;
  private clouds: THREE.Mesh[] = [];
  private cloudMat = toon(0xffffff, { fog: false, emissive: 0xffffff, emissiveIntensity: 0.35 });
  private stars: THREE.Points;

  // the wave
  private waveMat = waterMaterial(0);
  private curtainMat = waterMaterial(1);
  private wave: THREE.Mesh | null = null;
  private lipKey = 0;
  private curtains: THREE.Mesh[] = [];
  private lipFoam: THREE.InstancedMesh;
  private spray: THREE.Points;
  private foamBall: THREE.InstancedMesh;

  // the surfer
  private surfer = new THREE.Group();
  private rig = new THREE.Group();
  private fig: Figure;
  private boards = new Map<string, THREE.Group>();
  private boardId = 'shortboard';
  private foilRig = new THREE.Group();
  private magnetRing: THREE.Mesh;
  private flames = new THREE.Group();
  private stunStars = new THREE.Group();
  private railSpray: THREE.Points;
  private shadow: THREE.Mesh;
  private wakeGeo = new THREE.BufferGeometry();
  private wakeS = new Float64Array(WAKE);
  private wakeTh = new Float32Array(WAKE);
  private wakeOn = new Uint8Array(WAKE);
  private wakeN = 0;
  private lastWakeS = -1e9;

  // items and effects
  private pools = new Map<string, PoolEntry[]>();
  private templates = new Map<string, THREE.Group>();
  private bursts: Burst[] = [];
  private seenTaken = new Set<number>();
  private weather: THREE.Points;
  private rain: THREE.LineSegments;
  private weatherSeed = new Float32Array(WEATHER * 3);

  private first = 0;
  private camTheta = 0;
  private radius = 4;
  private time = 0;
  private idleScroll = 0;
  private m4 = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private v3 = new THREE.Vector3();
  private s3 = new THREE.Vector3();

  constructor(parent: HTMLElement) {
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.NoToneMapping;
    parent.appendChild(this.renderer.domElement);
    const scene = this.scene;
    scene.fog = this.fog;

    // lights
    scene.add(this.hemi, this.sun, this.sun.target);

    // sky, far sea, backdrop, clouds, stars
    this.sky.renderOrder = -10;
    this.sky.frustumCulled = false;
    scene.add(this.sky);
    this.sea.rotation.x = -Math.PI / 2;
    this.sea.renderOrder = -5;
    scene.add(this.sea);
    scene.add(this.backdrop);
    for (let i = 0; i < 14; i++) {
      const c = cloud(i * 17 + 3, 0xffffff);
      c.material = this.cloudMat;
      const a = -2.4 + (i / 14) * 2.6 + hash(i) * 0.15;
      c.position.set(Math.sin(a) * 280, 24 + hash(i + 5) * 45, -Math.cos(a) * 280);
      c.lookAt(0, c.position.y, 0);
      c.scale.setScalar(0.9 + hash(i + 9) * 0.6);
      this.backdrop.add(c);
      this.clouds.push(c);
    }
    {
      const n = 500;
      const p = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        const a = hash(i) * Math.PI * 2;
        const y = 0.08 + hash(i + 1000) * 0.9;
        const r = Math.sqrt(1 - y * y) * 380;
        p.set([Math.cos(a) * r, y * 380, Math.sin(a) * r], i * 3);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(p, 3));
      this.stars = new THREE.Points(g, new THREE.PointsMaterial({
        size: 2.2, map: STAR_TEX, transparent: true, depthWrite: false, fog: false, sizeAttenuation: false, color: 0xfff8e0,
      }));
      this.stars.frustumCulled = false;
      this.backdrop.add(this.stars);
    }

    // close-out curtains
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(arcStrip(150, 330, 28, false), this.curtainMat);
      m.visible = false;
      this.curtains.push(m);
      scene.add(m);
    }

    // foam puffs along the lip
    const puffGeo = new THREE.IcosahedronGeometry(1, 1);
    // foam stays white in shade: the emissive lift keeps the shadow side pale blue
    const foamMat = toon(0xffffff, { emissive: 0x9fdcff, emissiveIntensity: 0.45 });
    this.lipFoam = new THREE.InstancedMesh(puffGeo, foamMat, LIP_PUFFS);
    this.lipFoam.frustumCulled = false;
    scene.add(this.lipFoam);
    this.foamBall = new THREE.InstancedMesh(puffGeo, foamMat, FOAMBALL);
    this.foamBall.frustumCulled = false;
    scene.add(this.foamBall);

    // spray falling off the lip
    {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SPRAY * 3), 3));
      this.spray = new THREE.Points(g, new THREE.PointsMaterial({
        size: 0.16, map: DOT_TEX, transparent: true, depthWrite: false, color: 0xffffff, alphaTest: 0.05,
      }));
      this.spray.frustumCulled = false;
      scene.add(this.spray);
    }

    // surfer: cartoon kid on a board, plus power-up effects around the board
    this.fig = figure({ skin: 0xc98a5a, hair: 0x5a3418, shorts: HIBISCUS, top: null });
    this.rig.add(this.fig.root);
    for (const id of ['shortboard', 'longboard', 'fish']) {
      const b = boardMesh(id);
      b.position.y = 0.06;
      b.visible = id === this.boardId;
      this.boards.set(id, b);
      this.rig.add(b);
    }
    {
      const blue = toon(0x3b7bff);
      const strut = part(this.foilRig, new THREE.CylinderGeometry(0.03, 0.03, 0.5, 8), blue, 0.015);
      strut.position.set(0, -0.2, 0.25);
      const wing = part(this.foilRig, new THREE.SphereGeometry(1, 12, 8), blue, 0.015);
      wing.scale.set(0.4, 0.03, 0.12);
      wing.position.set(0, -0.45, 0.1);
      this.foilRig.visible = false;
      this.rig.add(this.foilRig);
    }
    this.magnetRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.75, 0.04, 6, 40),
      toon(0xff4fa3, { emissive: 0xff4fa3, emissiveIntensity: 0.6, transparent: true, opacity: 0.8 }),
    );
    this.magnetRing.rotation.x = Math.PI / 2;
    this.magnetRing.position.y = 0.6;
    this.magnetRing.visible = false;
    this.rig.add(this.magnetRing);
    {
      const fl = toon(0xff9f1c, { emissive: 0xff7a00, emissiveIntensity: 0.9, transparent: true, opacity: 0.9 });
      for (const sx of [-0.12, 0.12]) {
        const c = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.6, 10), fl);
        c.rotation.x = Math.PI / 2;
        c.position.set(sx, 0.08, 1.15);
        this.flames.add(c);
      }
      this.flames.visible = false;
      this.rig.add(this.flames);
    }
    {
      const s = new THREE.Shape();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
        const r = i % 2 ? 0.045 : 0.11;
        if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r); else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      const geo = new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: false });
      const mat = toon(0xffe23a, { emissive: 0xffd000, emissiveIntensity: 0.6 });
      for (let i = 0; i < 3; i++) part(this.stunStars, geo, mat, 0.012);
      this.stunStars.position.y = 1.65;
      this.stunStars.visible = false;
      this.rig.add(this.stunStars);
    }
    {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(70 * 3), 3));
      this.railSpray = new THREE.Points(g, new THREE.PointsMaterial({
        size: 0.13, map: DOT_TEX, transparent: true, depthWrite: false, color: 0xffffff,
      }));
      this.railSpray.frustumCulled = false;
      this.surfer.add(this.railSpray);
    }
    this.surfer.add(this.rig);
    scene.add(this.surfer);
    this.shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.5, 24),
      new THREE.MeshBasicMaterial({ color: 0x06304a, transparent: true, opacity: 0.25, depthWrite: false }),
    );
    scene.add(this.shadow);

    // wake: two white trails from the rails, fading behind the board
    {
      const verts = WAKE * 4;
      this.wakeGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(verts * 3), 3));
      this.wakeGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(verts * 4), 4));
      const idx: number[] = [];
      for (let rail = 0; rail < 2; rail++) {
        for (let j = 0; j < WAKE - 1; j++) {
          const a = rail * WAKE * 2 + j * 2;
          idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        }
      }
      this.wakeGeo.setIndex(idx);
      const m = new THREE.Mesh(this.wakeGeo, new THREE.MeshBasicMaterial({
        vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      }));
      m.frustumCulled = false;
      m.renderOrder = 2;
      scene.add(m);
    }

    // item pools: every model is created once here and recycled
    for (const [type, st] of Object.entries(ITEM_STYLE)) {
      if (st.kind === 'prompt') continue;
      const spec = ITEM_MODELS[type];
      if (!spec) continue;
      const tpl = spec.make();
      this.templates.set(type, tpl);
      const list: PoolEntry[] = [];
      for (let i = 0; i < POOL; i++) {
        const holder = new THREE.Group();
        const model = tpl.clone(true);
        holder.add(model);
        holder.visible = false;
        list.push({ holder, model });
        scene.add(holder);
      }
      this.pools.set(type, list);
    }

    // pickup bursts
    for (let i = 0; i < BURSTS; i++) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(BURST_PTS * 3), 3));
      const pts = new THREE.Points(g, new THREE.PointsMaterial({
        size: 0.34, map: STAR_TEX, transparent: true, depthWrite: false, color: 0xffe066,
      }));
      pts.visible = false;
      pts.frustumCulled = false;
      scene.add(pts);
      this.bursts.push({ pts, s: 0, ang: 0, off: 0, t0: 0, on: false });
    }

    // weather: points (snow, ash, glow) and streaks (rain)
    for (let i = 0; i < WEATHER * 3; i++) this.weatherSeed[i] = hash(i * 1.37 + 5);
    {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(WEATHER * 3), 3));
      g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(WEATHER * 3), 3));
      this.weather = new THREE.Points(g, new THREE.PointsMaterial({
        size: 0.18, map: DOT_TEX, transparent: true, depthWrite: false, vertexColors: true,
      }));
      this.weather.frustumCulled = false;
      this.weather.visible = false;
      scene.add(this.weather);
      const rg = new THREE.BufferGeometry();
      rg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(WEATHER * 6), 3));
      this.rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0xe8f4ff, transparent: true, opacity: 0.6 }));
      this.rain.frustumCulled = false;
      this.rain.visible = false;
      scene.add(this.rain);
    }
    this.resize();
  }

  resize(): void {
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
  }

  /** Show the selected board (shortboard, longboard or fish). */
  setBoard(id: string): void {
    if (!this.boards.has(id)) return;
    this.boardId = id;
    for (const [k, b] of this.boards) b.visible = k === id;
  }

  setCourse(c: Course): void {
    this.looks = c.biomes.map((b) => lookFor(b.name, b.sky, b.water, b.dark));
    this.radius = c.segs[0]?.radius ?? 4;
    this.applyBiome(c.segs[0]?.biome ?? 0, true);
    this.reset();
  }

  /** call at the start of every run */
  reset(): void {
    this.first = 0;
    this.camTheta = 0;
    this.wakeN = 0;
    this.lastWakeS = -1e9;
    this.seenTaken.clear();
    for (const b of this.bursts) { b.on = false; b.pts.visible = false; }
  }

  private applyBiome(i: number, snap: boolean): void {
    const look = this.looks[i] ?? LOOKS['Sunset Cove']!;
    this.biome = i;
    if (snap) {
      for (const k of COLOR_KEYS) this.col[k].setHex(look[k]);
      this.num.sunIntensity = look.sunIntensity;
      this.num.hemiIntensity = look.hemiIntensity;
      this.num.fogNear = look.dark ? 5 : 45;
      this.num.fogFar = look.dark ? 42 : AHEAD;
      this.sunDir.set(...look.sun).normalize();
    }
    // discrete pieces switch at once
    if (this.activeSet) this.backdrop.remove(this.activeSet.group);
    let set = this.sets.get(look.set);
    if (!set) { set = buildSet(look.set); this.sets.set(look.set, set); }
    this.activeSet = set;
    this.backdrop.add(set.group);
    this.clouds.forEach((c, k) => { c.visible = k < look.clouds; });
    this.cloudMat.emissiveIntensity = look.dark ? 0.05 : 0.35;
    this.stars.visible = look.stars;
    const sm = this.sky.material as THREE.ShaderMaterial;
    sm.uniforms.uDiscOn!.value = look.disc === null ? 0 : 1;
    (sm.uniforms.uDisc!.value as THREE.Color).setHex(look.disc ?? 0);
    const dollar = this.templates.get('dollar');
    if (dollar) tintCoin(dollar, look.coin, look.coinGlow);
    const wax = this.templates.get('wax');
    if (wax) tintCoin(wax, ITEM_STYLE.wax!.color, look.coinGlow);
    this.weather.visible = look.weather === 'snow' || look.weather === 'ash' || look.weather === 'glow';
    this.rain.visible = look.weather === 'rain';
    const wm = this.weather.material as THREE.PointsMaterial;
    wm.size = look.weather === 'snow' ? 0.2 : look.weather === 'glow' ? 0.16 : 0.12;
    wm.blending = look.weather === 'glow' ? THREE.AdditiveBlending : THREE.NormalBlending;
    wm.fog = look.weather !== 'glow';
    wm.needsUpdate = true;
    this.waveMat.uniforms.uGlow!.value = look.dark ? 1.6 : 1;
  }

  /** Ease colours and light toward the current biome (Endless changes biome mid-run). */
  private blendLook(frameDt: number): void {
    const look = this.looks[this.biome];
    if (!look) return;
    const k = Math.min(1, 1.5 * frameDt);
    for (const key of COLOR_KEYS) this.col[key].lerp(TMP_COLOR.setHex(look[key]), k);
    this.num.sunIntensity += (look.sunIntensity - this.num.sunIntensity) * k;
    this.num.hemiIntensity += (look.hemiIntensity - this.num.hemiIntensity) * k;
    this.num.fogNear += ((look.dark ? 5 : 45) - this.num.fogNear) * k;
    this.num.fogFar += ((look.dark ? 42 : AHEAD) - this.num.fogFar) * k;
    this.sunDir.lerp(this.v3.set(...look.sun).normalize(), k).normalize();
  }

  private pushColors(R: number, scroll: number): void {
    const c = this.col;
    this.fog.color.copy(c.skyHorizon);
    this.fog.near = this.num.fogNear;
    this.fog.far = this.num.fogFar;
    this.hemi.color.copy(c.hemiSky);
    this.hemi.groundColor.copy(c.hemiGround);
    this.hemi.intensity = this.num.hemiIntensity;
    this.sun.color.copy(c.sunColor);
    this.sun.intensity = this.num.sunIntensity;
    for (const m of [this.waveMat, this.curtainMat]) {
      const u = m.uniforms;
      u.uTime!.value = this.time;
      u.uScroll!.value = scroll;
      u.uR!.value = R;
      u.uLip!.value = this.lipKey * DEG;
      (u.uDeep!.value as THREE.Color).copy(c.deep);
      (u.uMid!.value as THREE.Color).copy(c.mid);
      (u.uLipCol!.value as THREE.Color).copy(c.lip);
      (u.uLine!.value as THREE.Color).copy(c.line);
      (u.uFoam!.value as THREE.Color).copy(c.foam);
      (u.uFlat!.value as THREE.Color).copy(c.flat);
      (u.uFogColor!.value as THREE.Color).copy(c.skyHorizon);
      u.uFogNear!.value = this.num.fogNear;
      u.uFogFar!.value = this.num.fogFar;
    }
    const su = (this.sky.material as THREE.ShaderMaterial).uniforms;
    (su.uTop!.value as THREE.Color).copy(c.skyTop);
    (su.uHorizon!.value as THREE.Color).copy(c.skyHorizon);
    (su.uSea!.value as THREE.Color).copy(c.seaFar);
    (su.uSunDir!.value as THREE.Vector3).copy(this.sunDir);
    const se = (this.sea.material as THREE.ShaderMaterial).uniforms;
    (se.uNear!.value as THREE.Color).copy(c.flat);
    (se.uFar!.value as THREE.Color).copy(c.seaFar);
    (se.uLine!.value as THREE.Color).copy(c.line);
    (se.uHorizon!.value as THREE.Color).copy(c.skyHorizon);
    se.uTime!.value = this.time;
    se.uScroll!.value = scroll;
    this.cloudMat.color.copy(c.cloud);
    this.cloudMat.emissive.copy(c.cloud);
  }

  render(
    st: SimState, t: Tuning, c: Course, v: ViewTuning,
    carve: number, frameDt: number, taken: ReadonlySet<number>,
  ): void {
    this.time += frameDt;
    if (this.idle) this.idleScroll += frameDt * 12;
    const lip = t.lipAngleDeg;
    if (lip !== this.lipKey) {
      this.lipKey = lip;
      if (this.wave) { this.scene.remove(this.wave); this.wave.geometry.dispose(); }
      this.wave = new THREE.Mesh(arcStrip(0, lip, 48, true), this.waveMat);
      this.wave.frustumCulled = false;
      this.scene.add(this.wave);
    }
    const seg = c.segs[st.seg]!;
    if (seg.biome !== this.biome) this.applyBiome(seg.biome, false);
    this.blendLook(frameDt);
    this.radius += (seg.radius - this.radius) * Math.min(1, 3 * frameDt);
    const R = this.radius;
    const scroll = st.s + this.idleScroll;
    this.pushColors(R, scroll);
    const len = Z_BACK + AHEAD;
    this.wave!.scale.set(R, R, len);
    this.wave!.position.z = Z_BACK;
    const la = lip * DEG;
    const look = this.looks[this.biome];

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

    this.updateLipFoam(R, la, scroll);
    this.updateSpray(R, la, scroll);
    this.updateFoamBall(R, st.gap);

    // Surfer: on the wall at theta; in the air, off the face toward the tube centre.
    const a = st.theta * DEG;
    const lift = st.foilT > 0 && st.mode === 'ride' ? 0.45 : 0;
    const r = Math.max(0.3, R - st.airH - lift);
    this.surfer.position.set(r * Math.sin(a), R - r * Math.cos(a), 0);
    this.surfer.rotation.z = a;
    const air = st.mode === 'air';
    const wiped = st.mode === 'wiped';
    this.rig.rotation.y = air ? st.spin * DEG : 0;
    this.rig.rotation.x = wiped ? 1.2 : air ? st.flip * DEG : 0;
    this.rig.rotation.z = air || wiped ? 0 : -carve * 0.35;
    const grab = air && st.grabTicks > 0;
    poseFigure(this.fig, air ? 0 : carve, grab ? 1 : air ? 0.35 : Math.abs(carve) * 0.3, this.time);
    if (grab) { this.fig.armR.rotation.set(0.6, 0, 0.25); this.fig.elbowR.rotation.set(0.3, 0, 0); }
    if (wiped) { this.fig.armL.rotation.set(0, 0, -2.6); this.fig.armR.rotation.set(0, 0, 2.6); }
    this.foilRig.visible = st.foilT > 0;
    this.magnetRing.visible = st.magnetT > 0;
    this.magnetRing.rotation.z = this.time * 3;
    this.magnetRing.scale.setScalar(1 + Math.sin(this.time * 6) * 0.06);
    this.flames.visible = st.nitroT > 0;
    if (st.nitroT > 0) this.flames.scale.set(1, 1, 0.8 + Math.abs(Math.sin(this.time * 30)) * 0.5);
    this.stunStars.visible = st.stunT > 0;
    if (st.stunT > 0) {
      this.stunStars.children.forEach((s, k) => {
        const ang = this.time * 5 + (k * Math.PI * 2) / 3;
        s.position.set(Math.cos(ang) * 0.3, Math.sin(ang * 2) * 0.03, Math.sin(ang) * 0.3);
        s.rotation.y = -ang;
      });
    }
    this.updateRailSpray(carve, st.mode === 'ride', st.v - seg.waveSpeed);
    // contact shadow on the wall under the board
    const sh = Math.min(1, (st.airH + lift) / 3);
    this.shadow.position.set((R - 0.03) * Math.sin(a), R - (R - 0.03) * Math.cos(a), 0);
    this.shadow.rotation.set(0, 0, a);
    this.shadow.rotateX(-Math.PI / 2);
    this.shadow.scale.set(1.3 - sh * 0.5, 2.0 - sh * 0.8, 1);
    (this.shadow.material as THREE.MeshBasicMaterial).opacity = 0.28 - sh * 0.15;
    this.updateWake(st, R);

    // Items inside the visible window, drawn from the pools.
    while (this.first < c.items.length && c.items[this.first]!.s < st.s - Z_BACK) this.first++;
    const used = new Map<string, number>();
    const set = look?.set ?? 'cove';
    const rockVariants = set === 'cove' || set === 'storm' ? 3 : set === 'coral' ? 2 : 1;
    for (let i = this.first; i < c.items.length; i++) {
      const it = c.items[i]!;
      const z = -(it.s - st.s);
      if (z < -AHEAD) break;
      const pool = this.pools.get(it.t);
      if (!pool) continue;
      const style = ITEM_STYLE[it.t]!;
      const solid = style.kind === 'hazard' || style.kind === 'event';
      const ia = itemTheta(it, st.tick, t) * DEG;
      if (taken.has(i) && !solid) {
        if (!this.seenTaken.has(i)) {
          this.seenTaken.add(i);
          this.burst(it.s, ia, it.air ? 2.2 : 0.75, style.kind === 'power' ? style.color : look?.coin ?? 0xffc21a);
        }
        continue;
      }
      const n = used.get(it.t) ?? 0;
      if (n >= pool.length) continue;
      used.set(it.t, n + 1);
      const { holder, model } = pool[n]!;
      let off = it.air ? 2.2 : solid ? 0 : 0.75;
      if (it.t === 'gust') off = 1.3;
      else if (it.t === 'bolt') off = 1.0;
      holder.visible = true;
      holder.position.set((R - off) * Math.sin(ia), R - (R - off) * Math.cos(ia), z);
      holder.rotation.set(0, 0, ia);
      model.rotation.set(0, 0, 0);
      model.position.set(0, 0, 0);
      model.scale.setScalar(1);
      if (it.t === 'berg') { holder.position.set(-9, 0, z); holder.rotation.set(0, 0, 0); }
      if (it.t === 'jetski' || it.t === 'surfer') {
        const next = itemTheta(it, st.tick + 1, t);
        model.rotation.y = next < itemTheta(it, st.tick, t) ? Math.PI : 0;
      }
      if (it.t === 'rock') {
        const k = rockVariants > 1 ? i % rockVariants : 0;
        model.children.forEach((ch, idx) => { ch.visible = idx === k; });
      }
      ITEM_MODELS[it.t]?.animate?.(model, this.time, i);
    }
    for (const [type, pool] of this.pools) {
      for (let n = used.get(type) ?? 0; n < pool.length && pool[n]!.holder.visible; n++) pool[n]!.holder.visible = false;
    }
    this.updateBursts(st.s, R);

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
    const fov = v.fov + (st.nitroT > 0 ? 8 : 0);
    if (Math.abs(this.camera.fov - fov) > 0.05) {
      this.camera.fov += (fov - this.camera.fov) * Math.min(1, 6 * frameDt);
      this.camera.updateProjectionMatrix();
    }

    // Sky, far sea and set pieces travel with the camera (no parallax: they are far away).
    const cp = this.camera.position;
    this.sky.position.copy(cp);
    this.backdrop.position.set(cp.x, 0, cp.z);
    this.sea.position.set(cp.x, -0.15, cp.z);
    this.activeSet?.animate(this.time);
    this.sun.position.copy(cp).addScaledVector(this.sunDir, 60);
    this.sun.target.position.copy(cp);
    this.updateWeather(look?.weather ?? 'none', scroll, R);
    this.renderer.render(this.scene, this.camera);
  }

  private updateLipFoam(R: number, la: number, scroll: number): void {
    const base = Math.floor((scroll - Z_BACK) / LIP_SPACING);
    for (let k = 0; k < LIP_PUFFS; k++) {
      const id = base + k;
      const S = id * LIP_SPACING;
      const z = scroll - S;
      const h = hash(id);
      const row = k % 2;
      const ang = la + (h - 0.5) * 0.05 - row * 0.05;
      const rr = R * (1.0 + hash(id + 7) * 0.04 - row * 0.02);
      const wob = 1 + Math.sin(this.time * 3 + id) * 0.14;
      // shrink puffs that pass close to the camera so they never block the view
      const near = Math.min(1, Math.max(0.3, (3 - z) / 7));
      const s = (0.2 + hash(id + 3) * 0.22) * wob * (row ? 0.8 : 1) * near;
      this.v3.set(rr * Math.sin(ang), R - rr * Math.cos(ang), z);
      this.s3.set(s * 1.25, s, s * 1.4);
      this.q.setFromAxisAngle(AXIS_Z, ang + h * 2);
      this.m4.compose(this.v3, this.q, this.s3);
      this.lipFoam.setMatrixAt(k, this.m4);
    }
    this.lipFoam.instanceMatrix.needsUpdate = true;
  }

  private updateSpray(R: number, la: number, scroll: number): void {
    const p = this.spray.geometry.attributes.position as THREE.BufferAttribute;
    const arr = p.array as Float32Array;
    const spacing = 0.7;
    const base = Math.floor((scroll - 6) / spacing);
    for (let k = 0; k < SPRAY; k++) {
      const id = base + k;
      const S = id * spacing + hash(id + 11) * spacing;
      const h = hash(id * 3 + 1);
      const age = (this.time * (0.8 + h * 0.5) + h * 9) % 1;
      const ang = la + (hash(id + 5) - 0.4) * 0.12;
      const rr = R * 1.02;
      const x0 = rr * Math.sin(ang);
      const y0 = R - rr * Math.cos(ang);
      const tt = age * 0.5;
      // ballistic: thrown off the lip toward the tube centre, falling under gravity
      arr[k * 3] = x0 - (0.5 + h * 0.9) * tt;
      arr[k * 3 + 1] = y0 + (0.5 + h * 0.8) * tt - 4.9 * tt * tt;
      arr[k * 3 + 2] = scroll - S;
    }
    p.needsUpdate = true;
  }

  private updateFoamBall(R: number, gap: number): void {
    for (let k = 0; k < FOAMBALL; k++) {
      const h = hash(k + 100);
      const phi = h * Math.PI * 2 + this.time * (0.4 + hash(k) * 0.5);
      const rho = (0.25 + hash(k + 50) * 0.8) * R;
      let x = Math.sin(phi) * rho;
      let y = R - Math.cos(phi) * rho;
      if (k % 4 === 0) { x = -R - hash(k + 9) * 6; y = hash(k + 4) * 1.5; }
      const s = (0.9 + hash(k + 20) * 1.1) * (1 + Math.sin(this.time * 4 + k) * 0.15);
      this.v3.set(x, Math.max(0.2, y), gap + 0.5 + hash(k + 30) * 3.5);
      this.s3.set(s, s, s);
      this.q.setFromAxisAngle(AXIS_Z, phi);
      this.m4.compose(this.v3, this.q, this.s3);
      this.foamBall.setMatrixAt(k, this.m4);
    }
    this.foamBall.instanceMatrix.needsUpdate = true;
  }

  private updateRailSpray(carve: number, riding: boolean, speed: number): void {
    const p = this.railSpray.geometry.attributes.position as THREE.BufferAttribute;
    const arr = p.array as Float32Array;
    const n = p.count;
    const side = carve >= 0 ? 1 : -1;
    for (let k = 0; k < n; k++) {
      const h = hash(k + 300);
      const age = (this.time * 2.2 + h) % 1;
      const vx = side * (0.8 + hash(k + 1) * 1.6);
      const vy = 1.2 + hash(k + 2) * 1.6;
      const vz = 1.0 + hash(k + 3) * 2.2;
      const tt = age * 0.6;
      arr[k * 3] = side * 0.25 + vx * tt;
      arr[k * 3 + 1] = 0.08 + vy * tt - 4.9 * tt * tt;
      arr[k * 3 + 2] = 0.45 + vz * tt;
    }
    p.needsUpdate = true;
    const m = this.railSpray.material as THREE.PointsMaterial;
    m.opacity = riding ? Math.min(1, 0.25 + Math.abs(carve) * 0.75 + Math.max(0, speed) * 0.02) : 0;
    this.railSpray.visible = riding;
  }

  private updateWake(st: SimState, R: number): void {
    const riding = st.mode === 'ride';
    if (st.s < this.lastWakeS - 1) { this.wakeN = 0; this.lastWakeS = -1e9; }
    if (st.s - this.lastWakeS >= 0.25) {
      // shift history; newest at 0
      const n = Math.min(this.wakeN + 1, WAKE);
      for (let j = n - 1; j > 0; j--) {
        this.wakeS[j] = this.wakeS[j - 1]!;
        this.wakeTh[j] = this.wakeTh[j - 1]!;
        this.wakeOn[j] = this.wakeOn[j - 1]!;
      }
      this.wakeN = n;
      this.lastWakeS = st.s;
    }
    this.wakeS[0] = st.s;
    this.wakeTh[0] = st.theta;
    this.wakeOn[0] = riding && st.foilT <= 0 ? 1 : 0;
    const pos = this.wakeGeo.attributes.position as THREE.BufferAttribute;
    const colA = this.wakeGeo.attributes.color as THREE.BufferAttribute;
    const P = pos.array as Float32Array;
    const C = colA.array as Float32Array;
    const rr = R - 0.025;
    const halfW = 0.035;
    for (let rail = 0; rail < 2; rail++) {
      const offM = rail ? 0.2 : -0.2;
      for (let j = 0; j < WAKE; j++) {
        const have = j < this.wakeN;
        const z = have ? st.s - this.wakeS[j]! + 0.6 : 0;
        const ang = (have ? this.wakeTh[j]! : st.theta) * DEG + offM / R;
        // fade the tail, and never draw it past the camera
        const camGap = this.camera.position.z - z;
        const fade = have ? Math.min(1, (WAKE - 1 - j) / 4, Math.max(0, (camGap - 0.6) / 1.5)) * (this.wakeOn[j] ? 1 : 0) : 0;
        const w = halfW * (1 + j * 0.03);
        for (let e = 0; e < 2; e++) {
          const aa = ang + ((e ? w : -w) / R);
          const vi = rail * WAKE * 2 + j * 2 + e;
          P[vi * 3] = rr * Math.sin(aa);
          P[vi * 3 + 1] = R - rr * Math.cos(aa);
          P[vi * 3 + 2] = z;
          C[vi * 4] = 1; C[vi * 4 + 1] = 1; C[vi * 4 + 2] = 1;
          C[vi * 4 + 3] = fade * 0.9;
        }
      }
    }
    pos.needsUpdate = true;
    colA.needsUpdate = true;
  }

  private burst(s: number, ang: number, off: number, color: number): void {
    const b = this.bursts.find((x) => !x.on) ?? this.bursts[0]!;
    b.on = true;
    b.s = s;
    b.ang = ang;
    b.off = off;
    b.t0 = this.time;
    (b.pts.material as THREE.PointsMaterial).color.setHex(color);
  }

  private updateBursts(s: number, R: number): void {
    for (const b of this.bursts) {
      if (!b.on) continue;
      const age = this.time - b.t0;
      if (age > 0.5) { b.on = false; b.pts.visible = false; continue; }
      b.pts.visible = true;
      const rr = R - b.off;
      b.pts.position.set(rr * Math.sin(b.ang), R - rr * Math.cos(b.ang), -(b.s - s));
      const p = b.pts.geometry.attributes.position as THREE.BufferAttribute;
      const arr = p.array as Float32Array;
      const k = age / 0.5;
      const reach = 0.2 + k * 0.9;
      for (let i = 0; i < BURST_PTS; i++) {
        const a = (i / BURST_PTS) * Math.PI * 2;
        arr[i * 3] = Math.cos(a) * reach;
        arr[i * 3 + 1] = Math.sin(a) * reach + k * 0.3;
        arr[i * 3 + 2] = 0;
      }
      p.needsUpdate = true;
      const m = b.pts.material as THREE.PointsMaterial;
      m.opacity = 1 - k;
      m.size = 0.4 * (1 - k * 0.5);
    }
  }

  private updateWeather(kind: string, scroll: number, R: number): void {
    if (kind === 'none') return;
    const seed = this.weatherSeed;
    if (kind === 'rain') {
      const p = this.rain.geometry.attributes.position as THREE.BufferAttribute;
      const arr = p.array as Float32Array;
      for (let i = 0; i < WEATHER; i++) {
        const a = seed[i * 3]!, b = seed[i * 3 + 1]!, c = seed[i * 3 + 2]!;
        const fall = (b - this.time * 1.6) % 1;
        const y = (fall < 0 ? fall + 1 : fall) * 14 - 1;
        let z = scroll - (Math.floor(scroll / 70) * 70 + c * 70);
        if (z > 10) z -= 70;
        const x = a * 24 - 14;
        arr[i * 6] = x; arr[i * 6 + 1] = y; arr[i * 6 + 2] = z;
        arr[i * 6 + 3] = x + 0.14; arr[i * 6 + 4] = y - 0.8; arr[i * 6 + 5] = z;
      }
      p.needsUpdate = true;
      return;
    }
    const p = this.weather.geometry.attributes.position as THREE.BufferAttribute;
    const cl = this.weather.geometry.attributes.color as THREE.BufferAttribute;
    const P = p.array as Float32Array;
    const C = cl.array as Float32Array;
    for (let i = 0; i < WEATHER; i++) {
      const a = seed[i * 3]!, b = seed[i * 3 + 1]!, c = seed[i * 3 + 2]!;
      const S = Math.floor(scroll / 70) * 70 + c * 70;
      let z = scroll - S;
      if (z > 10) z -= 70;
      if (kind === 'glow') {
        // plankton twinkling on and just above the water
        const ang = (a * 1.2 - 0.25) * Math.PI;
        const lift = b * 0.25;
        const rr = R - lift;
        P[i * 3] = ang < 0 ? ang * 8 : rr * Math.sin(ang);
        P[i * 3 + 1] = ang < 0 ? 0.05 : R - rr * Math.cos(ang);
        P[i * 3 + 2] = z;
        const tw = 0.4 + 0.6 * Math.max(0, Math.sin(this.time * 3 + i));
        C[i * 3] = 0.2 * tw; C[i * 3 + 1] = 0.95 * tw; C[i * 3 + 2] = 1.0 * tw;
      } else {
        const speed = kind === 'snow' ? 0.12 : 0.07;
        const fall = (b - this.time * speed) % 1;
        P[i * 3] = a * 24 - 14 + Math.sin(this.time + i) * 0.3;
        P[i * 3 + 1] = (fall < 0 ? fall + 1 : fall) * 13 - 0.5;
        P[i * 3 + 2] = z;
        if (kind === 'snow') { C[i * 3] = 1; C[i * 3 + 1] = 1; C[i * 3 + 2] = 1; }
        else if (i % 6 === 0) { C[i * 3] = 1; C[i * 3 + 1] = 0.55; C[i * 3 + 2] = 0.15; }
        else { C[i * 3] = 0.25; C[i * 3 + 1] = 0.22; C[i * 3 + 2] = 0.3; }
      }
    }
    p.needsUpdate = true;
    cl.needsUpdate = true;
  }
}

const AXIS_Z = new THREE.Vector3(0, 0, 1);
const TMP_COLOR = new THREE.Color();
