// Scene lab (developer tool, not part of the game): the new run view
// (web/src/scene) driven by a hand-built Course and SimState, because the
// sim's step and compileLevel are not needed to look at the channel.
//
//   lab2.html                          fly-through: a synthetic rider weaving wall to wall, launching off a lip,
//                                      riding a ramp and looping through a tube
//   lab2.html?section=open             still: open channel (add &x=12 to stand on the right wall, &h=3 in the air)
//   lab2.html?section=tube&k=0.5       still: the tube half formed (k 0..1; &x as above, &k=1 inside)
//   lab2.html?t=24&pause=1             the fly-through frozen at 24 s (for screenshots)
// Common: &theme=Arctic%20Fjord  &q=auto|high|medium|low  &v=55 (speed)  &wake=pink  &hud=0
import { DEFAULT_TUNING, type CItem, type Course, type SimState, type Tuning } from '@sim/types';
import { halfWidth, tubeK } from '@sim/lateral';
import { Scene } from './scene';
import type { QualitySetting } from './scene/quality';

const q = new URLSearchParams(location.search);
const num = (k: string, d: number): number => { const v = q.get(k); return v === null || v === '' ? d : Number(v); };
const t: Tuning = DEFAULT_TUNING;
const W = halfWidth(t);
const theme = q.get('theme') ?? 'Sunset Cove';
const section = q.get('section');

// ---------------------------------------------------------------- course

const TUBE0 = 1500;
const TUBE1 = 1820;
const LENGTH = 4000;
const item = (tt: string, s: number, xf: number, o: Partial<CItem> = {}): CItem => ({
  t: tt, s, x: xf * W, air: false, h: 0, text: '', push: 0, len: 0, leap: false, gem: -1, sub: false, ...o,
});
function makeCourse(): Course {
  const items: CItem[] = [];
  // coin lines: across the floor, up each wall, and a spiral in the tube
  for (let i = 0; i < 8; i++) items.push(item('dollar', 120 + i * 6, 0));
  for (let i = 0; i < 8; i++) items.push(item('dollar', 260 + i * 6, 0.25 + i * 0.08));
  for (let i = 0; i < 8; i++) items.push(item('dollar', 420 + i * 6, -0.25 - i * 0.08));
  for (let i = 0; i < 24; i++) items.push(item('dollar', TUBE0 + 30 + i * 9, ((i * 0.17) % 2) - 1));
  // a row of rocks across the floor with a gap, buoys up a wall, crates
  for (const xf of [-0.3, -0.15, 0.15, 0.3]) items.push(item('rock', 340, xf));
  for (const xf of [0.4, 0.55, 0.7]) items.push(item('coral', 520, xf));
  items.push(item('kelp', 600, -0.1), item('kelp', 640, 0.2));
  items.push(item('pearl', 700, 0.9), item('magnet', 760, 0), item('nitro', 900, -0.5));
  items.push(item('jetski', 820, 0.1), item('jetski', 1000, -0.2, { leap: true }));
  items.push(item('ramp', 1100, 0), item('dollar', 1140, 0, { air: true, h: 3.5 }), item('dollar', 1150, 0, { air: true, h: 3.8 }));
  // what the tube rolled over: drawn outside the wall
  items.push(item('rock', TUBE0 + 80, 0, { sub: true }), item('coral', TUBE0 + 160, 0.2, { sub: true }), item('kelp', TUBE0 + 240, -0.3, { sub: true }));
  for (let i = 0; i < 6; i++) items.push(item('rock', 2000 + i * 70, ((i * 0.37) % 1.2) - 0.6));
  for (let i = 0; i < 12; i++) items.push(item('dollar', 2100 + i * 30, Math.sin(i) * 0.8));
  items.sort((a, b) => a.s - b.s);
  const speed = t.waveSpeed * t.speedScale;
  return {
    id: 'lab', endless: false, length: LENGTH,
    segs: [{ id: 'lab', biome: 0, s0: 0, s1: LENGTH, ls: t.lengthScale, speed, radius: t.refRadius, scale: 1, close0: TUBE0, close1: TUBE1, tubeLoops: 1 }],
    items, biomes: [{ name: theme, sky: '', water: '', dark: theme === 'Bioluminescent Night' }],
    speedStep: t.levelSpeedStep, capDist: 0, par: 0, coinsPlaced: 0, gems: 1, hash: '00000000',
  };
}

function makeState(): SimState {
  return {
    tick: 0, mode: 'ride', cause: '', ev: 0, hits: [],
    s: 0, v: 45, x: 0, vx: 0, h: 0, vh: 0, seg: 0, nextItem: 0, speedLevel: 0,
    crouch: false, duckT: 0, duckCd: 0, jumpHeld: false, jumpBuf: 0, charge: 0,
    launch: '', launchTick: 0, launchVy: 0, perfect: false, lipSide: 0, lipArmed: true, spin: 0, flip: 0, spinDir: 1, grabTicks: 0,
    points: 0, coins: 0, gems: 0, gemMask: 0, combo: 0, comboT: 0, bestCombo: 0, lastTrick: 0, lastLabel: '', prevLabel: '',
    shield: 0, foilT: 0, magnetT: 0, doubleT: 0, nitroT: 0, invulnT: 0, foamT: 0, pushV: 0, pushEnd: 0,
    tubeK: 0, inTube: false, tubeTravel: 0, tubeLoops: 0, tubeOpen: false, tubeWarned: -1,
    leapItem: -1, leapTick: 0, leapX1: 0, leapAimed: false, revives: 0,
    nAirs: 0, nTricks: 0, nSpins: 0, n720: 0, nFlips: 0, nGrabs: 0, bestTrick: 0, nLoops: 0, bestTubeLoops: 0, nTubes: 0,
    nPerfect: 0, nNear: 0, nSmash: 0, nDodge: 0, nDuck: 0, nStumble: 0, nShield: 0, nRamp: 0, nLipL: 0, nLipR: 0,
    airTicks: 0, wallTicks: 0, topSpeed: 0, nearStreak: 0, nearT: 0, bestNear: 0, nOver: 0, coinRun: 0, coinT: 0, nCoinRuns: 0, nMilestone: 0,
  };
}

const course = makeCourse();
const st = makeState();
const seg = course.segs[0]!;
const scene = new Scene(document.body, t);
scene.setQuality((q.get('q') ?? 'auto') as QualitySetting);
scene.setLoadout({ wake: q.get('wake') ?? 'wake.white' });
scene.setCourse(course, t);
addEventListener('resize', () => scene.resize());

// ---------------------------------------------------------------- the synthetic rider

const V = num('v', 45);
const EV_LAUNCH = 1, EV_LAND = 2;
let airT = -1;
/** Advance the rider by dt seconds of lab time `time`. */
function drive(time: number, dt: number): void {
  const prevMode = st.mode;
  st.ev = 0;
  st.tick = Math.round(time * t.tickHz);
  st.v = V;
  st.s += V * dt;
  const k = tubeK(st.s, seg, t);
  st.tubeK = k;
  st.inTube = st.s >= seg.close0 && st.s < seg.close1;
  const x0 = st.x;
  if (k > 0.85) {
    // loop the tube: steady sideways speed, wrapping over the top
    st.x += 14 * dt;
    if (st.x > W) st.x -= 2 * W;
    st.vx = 14;
  } else {
    // weave wall to wall, reaching the lips
    const target = Math.sin(time * 0.55) * W * 0.97 * (1 - k);
    st.vx = (target - st.x) * 3;
    st.x += st.vx * dt;
  }
  void x0;
  // a lip launch every time the rider tops out on a wall in the open, and the ramp
  const nearRamp = Math.abs(st.s - 1100) < V * dt * 0.6;
  if (airT < 0 && k === 0 && (Math.abs(st.x) > W * 0.95 || nearRamp) && st.mode === 'ride') {
    airT = 0; st.mode = 'air'; st.vh = nearRamp ? t.rampVy : t.lipVy; st.h = 0; st.ev |= EV_LAUNCH; st.launch = nearRamp ? 'ramp' : 'lip';
  }
  if (st.mode === 'air') {
    airT += dt;
    st.vh -= t.gravity * dt;
    st.h += st.vh * dt;
    st.spin = Math.min(360, airT * 500) * (st.x > 0 ? -1 : 1);
    if (st.h <= 0) { st.h = 0; st.vh = 0; st.mode = 'ride'; st.ev |= EV_LAND; st.spin = 0; st.launch = ''; }
  } else if (prevMode === 'ride' && airT >= 0 && Math.abs(st.x) < W * 0.6) {
    airT = -1;
  }
  st.crouch = Math.abs(st.vx) > 10;
  st.invulnT = st.s > seg.close1 && st.s < seg.close1 + V * 1.0 ? 0.5 : 0;
  // the leaping shark: armed one second ahead
  const shark = course.items.findIndex((it) => it.leap);
  const sk = course.items[shark]!;
  if (st.leapItem < 0 && sk.s - st.s < V && sk.s > st.s) {
    st.leapItem = shark; st.leapTick = st.tick; st.leapX1 = st.x; st.leapAimed = true; st.ev |= 131072;
  }
  if (st.leapItem >= 0 && st.s > sk.s + 4) st.leapItem = -1;
  if (st.s > LENGTH - 300) { st.s = 0; st.x = 0; }
}

// ---------------------------------------------------------------- modes

const hud = document.getElementById('hud')!;
if (q.get('hud') === '0') hud.style.display = 'none';
let time = 0;
let last = performance.now();
const pause = q.get('pause') === '1';

if (section) {
  // a still: the rider stands at one place
  const k = section === 'tube' ? Math.min(1, Math.max(0, num('k', 0.5))) : 0;
  st.s = section === 'tube' ? seg.close0 - t.tubeLead * (1 - k) + (k >= 1 ? 60 : 0) : 300;
  st.x = num('x', 0) ;
  st.h = num('h', 0);
  st.mode = st.h > 0 ? 'air' : 'ride';
  st.tubeK = tubeK(st.s, seg, t);
  // warm the wake and spray up with a short run-in
  const s1 = st.s;
  st.s = s1 - V * 1.2;
  for (let i = 0; i < 72; i++) {
    st.s += V / 60;
    st.tick = i;
    scene.render(st, course, t, 1 / 60);
  }
  st.s = s1;
} else {
  const t0 = num('t', 0);
  if (t0 > 0) {
    // run up to t0 at a fixed step so the wake and spray are in place
    const n = Math.round(t0 * 60);
    for (let i = 0; i < n; i++) {
      time += 1 / 60;
      drive(time, 1 / 60);
      if (n - i < 90) scene.render(st, course, t, 1 / 60);
    }
  }
}

function frame(now: number): void {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!section && !pause) {
    time += dt;
    drive(time, dt);
  }
  scene.render(st, course, t, section || pause ? 0 : dt);
  const s = scene.stats;
  hud.textContent = `s ${st.s.toFixed(0)}  x ${st.x.toFixed(1)}  h ${st.h.toFixed(1)}  k ${st.tubeK.toFixed(2)}\n` +
    `calls ${s.calls}  tris ${(s.triangles / 1000).toFixed(1)}k  ratio ${s.ratio}  ${s.tier}  ${s.ms.toFixed(1)} ms  spray ${s.spray}`;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
Object.assign(window, { __lab: { scene, st, course } });
