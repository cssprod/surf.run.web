// Lab for the new view's things (developer tool, not part of the game): the
// surfer's poses and loadouts, and the item models of scene/props.ts.
//   lab3.html                         pose sheet (every pose, frozen)
//   lab3.html?pose=duck               one pose, live (blends in, loops); &view=side|front|three
//   lab3.html?pose=cycle              all poses in turn, live, to watch the blending
//   lab3.html?only=ride,duck&views=side,front,back,three,game&cols=5   picked poses from several views
//   lab3.html?check=1                 the sheet, plus knee / elbow / hand heights over the deck in window.__lab.check
//   lab3.html?props=sheet             every new model, ghosts and the owner's art
//   lab3.html?prop=ramp               one model from three angles (any key of PROPS, e.g. rock)
//   lab3.html?leap=sheet              the leaping shark through its phases; ?leap=live animates it
//   lab3.html?loadouts=sheet          boards, decks and shorts
//   lab3.html?backdrop=Arctic%20Fjord the sky, sun, clouds and horizon scenery of one biome on their own
//   any page: &hero=model (the code-built 3D boy instead of the painted one), &cam=game (gameplay camera and scale), &board=fish&deck=lava&shorts=storm&wake=pink,
//             &theme=Bioluminescent%20Night
// window.__lab.ready turns true after the first frames are drawn (for screenshots).
import * as THREE from 'three';
import { LEAP_APEX, PROPS, leapPose } from './scene/props';
import { DECKS, HERO, SHORTS, Surfer, type SurferPose } from './scene/surfer';
import { Sky } from './scene/sky';
import { artProgress } from './scene/sprites';
import { themeOf } from './scene/themes';

const q = new URLSearchParams(location.search);
const th = themeOf(q.get('theme') ?? q.get('backdrop') ?? 'Sunset Cove');
const gameCam = q.get('cam') === 'game';
HERO.model = q.get('hero') === 'model';
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(2, devicePixelRatio));
renderer.setSize(innerWidth, innerHeight);
renderer.setScissorTest(true);
document.body.appendChild(renderer.domElement);
const labels = document.createElement('div');
labels.style.cssText = 'position:fixed;inset:0;pointer-events:none;font:600 13px system-ui;color:#fff;text-shadow:0 1px 2px #000';
document.body.appendChild(labels);
const lab = { ready: false, frames: 0, check: [] as string[] };
(window as unknown as { __lab: typeof lab }).__lab = lab;

const scene = new THREE.Scene();
scene.background = new THREE.Color(th.skyHorizon);
scene.add(new THREE.HemisphereLight(th.ambientSky, th.ambientWater, th.ambientPower));
const sun = new THREE.DirectionalLight(th.sun, th.sunPower);
sun.position.set(th.sunDir[0] * 30 + 6, Math.max(8, th.sunDir[1] * 30 + 12), 18);
scene.add(sun);
const water = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: th.floor }));
scene.add(water);

// ------------------------------------------------------------------ surfer scenarios
type Frame = (p: SurferPose, t: number) => void;
interface Scene { name: string; n: number; f: Frame }
const base = (p: SurferPose): void => {
  p.air = false; p.wiped = false; p.spin = 0; p.flip = 0; p.carve = 0; p.grab = false; p.stun = false;
  p.foil = false; p.boost = false; p.magnet = false;
  p.lean = 0; p.crouch = false; p.duck = false; p.launch = ''; p.h = 0; p.vh = 0; p.grabIndex = 1; p.shield = false; p.blink = false;
};
/** a big air: launched at t = 0 with vy, gravity 30 */
const air = (p: SurferPose, t: number, vy = 15, kind = 'ramp'): void => {
  p.air = true; p.launch = kind; p.h = Math.max(0.01, vy * t - 15 * t * t); p.vh = vy - 30 * t;
};
const S = 60;
const SCENES: Scene[] = [
  { name: 'ride', n: 60, f: () => {} },
  { name: 'lean left (heel-side)', n: 60, f: (p) => { p.lean = -0.9; } },
  { name: 'lean right (toe-side)', n: 60, f: (p) => { p.lean = 0.9; } },
  { name: 'carve toe-side (crouch)', n: 60, f: (p) => { p.crouch = true; p.lean = 0.8; } },
  { name: 'carve heel-side (crouch)', n: 60, f: (p) => { p.crouch = true; p.lean = -0.8; } },
  { name: 'duck', n: 24, f: (p) => { p.crouch = true; p.duck = true; p.lean = -0.4; } },
  { name: 'duck toe-side', n: 24, f: (p) => { p.crouch = true; p.duck = true; p.lean = 0.5; } },
  { name: 'hop', n: 16, f: (p, t) => air(p, t, 11, 'hop') },
  { name: 'launch (pop)', n: 4, f: (p, t) => air(p, t) },
  { name: 'big air', n: 22, f: (p, t) => air(p, t) },
  { name: 'spin', n: 30, f: (p, t) => { air(p, t); p.spin = Math.max(0, t - 0.15) * 500 * Math.PI / 180; } },
  { name: 'spin other way', n: 30, f: (p, t) => { air(p, t); p.spin = -Math.max(0, t - 0.15) * 500 * Math.PI / 180; } },
  { name: 'spin, held square', n: 54, f: (p, t) => { air(p, t); p.spin = Math.min(2 * Math.PI, Math.max(0, t - 0.12) * 500 * Math.PI / 180); } },
  ...[1, 2, 3, 4, 5, 6, 7].map((g): Scene => ({
    name: ['', 'rail grab', 'tail grab', 'stalefish', 'indy', 'method', 'rocket air', 'superhero'][g]!, n: 30,
    f: (p, t) => { air(p, t); p.grab = t > 0.15; p.grabIndex = g; },
  })),
  { name: 'backflip', n: 27, f: (p, t) => { air(p, t); p.flip = Math.max(0, t - 0.15) * 500 * Math.PI / 180; } },
  { name: 'front flip', n: 27, f: (p, t) => { air(p, t); p.flip = -Math.max(0, t - 0.15) * 500 * Math.PI / 180; } },
  { name: 'landing squash', n: 45 + 5, f: (p, t) => { if (t < 0.75) air(p, t, 11.25); } },
  { name: 'stumble', n: 20, f: (p) => { p.stun = true; p.blink = false; } },
  { name: 'wipeout', n: 30, f: (p) => { p.wiped = true; } },
  { name: 'shield', n: 30, f: (p) => { p.shield = true; } },
  { name: 'hover', n: 30, f: (p) => { p.foil = true; p.h = 0.45; } },
  { name: 'rocket', n: 30, f: (p) => { p.boost = true; } },
  { name: 'magnet', n: 30, f: (p) => { p.magnet = true; } },
];

const loadout = { board: q.get('board') ?? undefined, deck: q.get('deck') ?? undefined, shorts: q.get('shorts') ?? undefined, wake: q.get('wake') ?? undefined };
const pa = {} as SurferPose;
function runScene(s: Surfer, sc: Scene, upTo = sc.n): void {
  for (let i = 0; i <= upTo; i++) {
    const t = i / S;
    base(pa);
    sc.f(pa, t);
    pa.time = t;
    s.pose(pa);
  }
}
/** where the rider stands: on the water, or up in the air at the pose's height */
function placeRider(s: Surfer, h: number, game = gameCam): void {
  const k = game ? 1.35 : 1;
  s.root.scale.setScalar(k);
  s.root.position.set(0, h, 0);
}

/**
 * &check=1: joint heights in the board's frame for each pose of the sheet, so
 * a limb through the deck or a knee bent backwards shows as a number. Reads the
 * rig's meshes (body children: pelvis, thighs, shins, feet, upper arms, forearms).
 */
const checkOn = q.get('check') === '1';
const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3(), tmpC = new THREE.Vector3();
function checkPose(s: Surfer, name: string): void {
  let body: THREE.Object3D | null = null;
  s.root.traverse((o) => { if (!body && o.children.length === 11) body = o; });
  if (!body) return;
  const b = body as THREE.Object3D;
  const [pelvis, thL, thR, shL, shR, , , upL, upR, foL, foR] = b.children as THREE.Mesh[];
  const sy = b.scale.y;
  const end = (m: THREE.Object3D, len: number): THREE.Vector3 => tmpC.set(0, len * m.scale.y, 0).applyQuaternion(m.quaternion).add(m.position);
  const deck = 0.045;
  const out: string[] = [];
  // knees: height above the deck, and whether they bend forward of the hip-ankle line (toward the pelvis's front)
  const fwd = tmpB.set(0, 0, -1).applyQuaternion(pelvis!.quaternion);
  for (const [nm, th, sh] of [['kneeL', thL, shL], ['kneeR', thR, shR]] as const) {
    const ankle = end(sh!, 0.38).clone();
    const mid = tmpA.copy(th!.position).add(ankle).multiplyScalar(0.5);
    const bend = sh!.position.clone().sub(mid).dot(fwd);
    out.push(`${nm} y ${(sh!.position.y * sy - deck).toFixed(2)} bend ${bend.toFixed(2)}`);
  }
  for (const [nm, up, fo] of [['L', upL, foL], ['R', upR, foR]] as const) {
    const hx = end(fo!, 0.26).x, hy = end(fo!, 0.26).y * sy - deck;
    out.push(`elbow${nm} y ${(fo!.position.y * sy - deck).toFixed(2)} hand${nm} y ${hy.toFixed(2)} x ${hx.toFixed(2)}`);
    void up;
  }
  lab.check.push(`${name}: ${out.join(', ')}`);
}

// ------------------------------------------------------------------ tiles
interface Tile { obj: THREE.Object3D; cam: THREE.PerspectiveCamera; label: string; extra?: THREE.Object3D; tick?: (t: number) => void }
let tiles: Tile[] = [];
function camFor(view: string, target: THREE.Vector3, dist: number, aspect: number): THREE.PerspectiveCamera {
  if (gameCam || view === 'game') {
    const c = new THREE.PerspectiveCamera(64, aspect, 0.1, 500);
    const lift = Math.max(0, target.y - 0.8);   // the game camera rises with an air, roughly
    c.position.set(target.x, 2.9 + lift * 0.8, 6.5);
    c.lookAt(target.x, 1.0 + lift * 0.6, -14);
    return c;
  }
  const c = new THREE.PerspectiveCamera(36, aspect, 0.05, 500);
  const dir = view === 'side' ? new THREE.Vector3(1, 0.25, 0) : view === 'front' ? new THREE.Vector3(0, 0.25, -1)
    : view === 'three' ? new THREE.Vector3(0.75, 0.4, 0.75) : new THREE.Vector3(0, 0.38, 1);
  c.position.copy(target).addScaledVector(dir.normalize(), dist);
  c.lookAt(target);
  return c;
}
function grid(n: number): [number, number] {
  const fc = Number(q.get('cols'));
  if (fc > 0) return [fc, Math.ceil(n / fc)];
  const ar = innerWidth / innerHeight;
  let cols = Math.max(1, Math.round(Math.sqrt(n * ar * 0.8)));
  let rows = Math.ceil(n / cols);
  while ((cols - 1) * rows >= n && cols > 1) cols--;
  rows = Math.ceil(n / cols);
  return [cols, rows];
}

const mode = q.get('pose') ? 'pose' : q.get('props') ? 'props' : q.get('prop') ? 'prop' : q.get('leap') ? 'leap'
  : q.get('loadouts') ? 'loadouts' : q.get('backdrop') ? 'backdrop' : 'sheet';
let live: ((t: number) => void) | null = null;
const view = q.get('view') ?? 'back';

if (mode === 'sheet') {
  // &only=ride,duck picks scenes (names without spaces or punctuation); &views=side,front,back,three,game
  // draws each picked scene from every listed view, one row per scene (with &cols= the number of views)
  const norm = (x: string): string => x.toLowerCase().replace(/[^a-z]/g, '');
  const only = q.get('only')?.split(',').map(norm);
  const scs = only ? SCENES.filter((x) => only.includes(norm(x.name))) : SCENES;
  const views = q.get('views')?.split(',') ?? [view];
  const [cols, rows] = grid(scs.length * views.length);
  const aspect = (innerWidth / cols) / (innerHeight / rows);
  tiles = scs.flatMap((sc) => views.map((v) => {
    const s = new Surfer();
    s.setLoadout(loadout);
    runScene(s, sc);
    placeRider(s, pa.h ?? 0, gameCam || v === 'game');
    if (checkOn && v === views[0]) checkPose(s, sc.name);
    return { obj: s.root, cam: camFor(v, new THREE.Vector3(0, (pa.h ?? 0) + 0.8, 0), v === 'game' ? 4.6 : 3.6, aspect), label: views.length > 1 ? `${sc.name} (${v})` : sc.name };
  }));
} else if (mode === 'pose') {
  const name = q.get('pose')!;
  const s = new Surfer();
  s.setLoadout(loadout);
  const list = name === 'cycle' ? SCENES : SCENES.filter((x) => x.name.replace(/[^a-z]/g, '') === name.replace(/[^a-z]/g, ''));
  const scs = list.length ? list : SCENES.slice(0, 1);
  tiles = [{ obj: s.root, cam: camFor(view, new THREE.Vector3(0, 0.8, 0), 4.6, innerWidth / innerHeight), label: scs[0]!.name }];
  // live: each scene plays its frames then holds for a second; poses blend into each other
  let idx = 0, t0 = 0;
  live = (t) => {
    const sc = scs[idx]!;
    const lt = t - t0;
    base(pa);
    sc.f(pa, Math.min(lt, sc.n / S));
    pa.time = t;
    s.pose(pa);
    placeRider(s, pa.h ?? 0);
    tiles[0]!.label = sc.name;
    if (lt > sc.n / S + 1) { idx = (idx + 1) % scs.length; t0 = t; }
  };
} else if (mode === 'loadouts') {
  const boards = ['longboard', 'shortboard', 'fish', 'twinfin', 'gun', 'trickster'];
  const decks = Object.keys(DECKS);
  const shorts = Object.keys(SHORTS);
  const n = Math.max(decks.length, shorts.length);
  const combos: Array<{ board: string; deck: string; shorts: string }> = [];
  for (let i = 0; i < n; i++) combos.push({ board: boards[i % boards.length]!, deck: decks[i % decks.length]!, shorts: shorts[i % shorts.length]! });
  const [cols, rows] = grid(combos.length);
  const aspect = (innerWidth / cols) / (innerHeight / rows);
  tiles = combos.map((c) => {
    const s = new Surfer();
    s.setLoadout(c);
    runScene(s, SCENES[0]!);
    return { obj: s.root, cam: camFor(q.get('view') ?? 'top', new THREE.Vector3(0, 0.6, 0), 4.4, aspect), label: `${c.board} ${c.deck.slice(5)} ${c.shorts.slice(7)}` };
  });
} else if (mode === 'backdrop') {
  // the horizon of one biome, as seen from the water looking ahead (no channel)
  const sky = new Sky();
  sky.apply(th, 1);
  water.visible = false;
  const cam = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.1, 900);
  cam.position.set(0, 3, 0);
  cam.lookAt(0, 12, -100);
  sky.group.position.set(0, 0, 0);
  tiles = [{ obj: sky.group, cam, label: `backdrop: ${q.get('backdrop')}` }];
} else if (mode === 'leap' && q.get('leap') === 'live') {
  const o = PROPS.leap!();
  tiles = [{ obj: o, cam: camFor('back', new THREE.Vector3(2.5, 1.2, 0), 11, innerWidth / innerHeight), label: 'leap' }];
  live = (t) => { const ph = ((t % 3.5) / 3.5) * 2.6 - 1.2; leapPose(o, ph, 2.5, true, t); tiles[0]!.label = `leap phase ${ph.toFixed(2)}`; };
} else if (mode === 'leap') {
  const phases = [-1, -0.3, -0.05, 0.1, 0.25, 0.4, 0.5, 0.65, 0.8, 0.95, 1.1];
  const [cols, rows] = grid(phases.length);
  const aspect = (innerWidth / cols) / (innerHeight / rows);
  tiles = phases.map((ph) => {
    const o = PROPS.leap!();
    leapPose(o, ph, 2.5, true, 0.3);
    return { obj: o, cam: camFor('back', new THREE.Vector3(2.5, 1.2, 0), 11, aspect), label: `phase ${ph}` };
  });
} else {
  // props
  const keys = mode === 'prop' ? [q.get('prop')!, q.get('prop')!, q.get('prop')!]
    : ['ramp', 'leap', 'leap:air', 'wax', 'foil', 'beam', 'beam.gem', 'tubemark',
      'sub.rock', 'sub.coral', 'sub.kelp', 'sub.jetski', 'sub.ice', 'sub.surfer', 'sub.jelly',
      'dollar', 'pearl', 'magnet', 'nitro', 'rock', 'coral', 'kelp', 'jetski'];
  const [cols, rows] = grid(keys.length);
  const aspect = (innerWidth / cols) / (innerHeight / rows);
  tiles = keys.map((k, i) => {
    const key = k.split(':')[0]!;
    const b = PROPS[key];
    const o = b ? b() : new THREE.Group();
    if (key === 'leap') leapPose(o, k.endsWith(':air') ? 0.42 : -0.4, 1.2, true, 0.2);
    const big = key === 'ramp' || key.startsWith('beam') || k === 'leap:air';
    const v = mode === 'prop' ? ['back', 'three', 'side'][i]! : key === 'ramp' ? 'three' : 'back';
    const target = new THREE.Vector3(k === 'leap:air' ? 1.2 : 0, key.startsWith('beam') ? 4 : key === 'ramp' ? 0.6 : 0.8, key === 'ramp' ? 1.4 : 0);
    const t: Tile = { obj: o, cam: camFor(v, target, key.startsWith('beam') ? 20 : big ? 8 : 4.6, aspect), label: k };
    if (key.startsWith('sub.')) {
      // a veil of tube water in front, as the ghost is seen through the wall
      const veil = new THREE.Mesh(new THREE.PlaneGeometry(6, 5), new THREE.MeshBasicMaterial({ color: 0x1f8f8a, transparent: true, opacity: 0.45, depthWrite: false }));
      veil.position.set(0, 1.5, 1.4);
      t.extra = veil;
    }
    const spin = o.userData.spin as number | undefined, bob = o.userData.bob as number | undefined, sway = o.userData.sway as number | undefined;
    t.tick = (time) => {
      if (spin) o.rotation.y = time * spin;
      if (sway) o.rotation.y = Math.sin(time * sway) * 0.5;
      if (bob) o.position.y = Math.sin(time * 2.2) * bob;
    };
    return t;
  });
}

// ------------------------------------------------------------------ draw
const start = performance.now();
function draw(): void {
  const t = (performance.now() - start) / 1000;
  if (live) live(t);
  const n = tiles.length;
  const [cols, rows] = n === 1 ? [1, 1] : grid(n);
  const w = innerWidth / cols, h = innerHeight / rows;
  let html = '';
  tiles.forEach((tile, i) => {
    const x = (i % cols) * w, y = Math.floor(i / cols) * h;
    tile.tick?.(t);
    scene.add(tile.obj);
    if (tile.extra) scene.add(tile.extra);
    renderer.setViewport(x, innerHeight - y - h, w, h);
    renderer.setScissor(x, innerHeight - y - h, w, h);
    renderer.render(scene, tile.cam);
    scene.remove(tile.obj);
    if (tile.extra) scene.remove(tile.extra);
    html += `<div style="position:absolute;left:${x + 6}px;top:${y + 4}px">${tile.label}</div>`;
  });
  if (lab.frames % 10 === 0) labels.innerHTML = html;
  lab.frames++;
  if (lab.frames > 30 && (artProgress() >= 1 || lab.frames > 120)) lab.ready = true;   // pages without painted art never reach 1
}
renderer.setAnimationLoop(draw);
void LEAP_APEX;
