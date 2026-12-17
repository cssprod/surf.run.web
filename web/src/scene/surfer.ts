// The surfer (the owner's painted boy, a picture per pose; see HERO) and his board for the Tube Rider-style view (docs/ART_DIRECTION.md,
// "The surfer"). The same boy as before: messy brown hair, orange hibiscus
// shorts, bead necklace, wristbands, yellow palm board (the owner's painted
// deck). He is now an articulated rig: pelvis, torso and head are a small
// hierarchy, arms and legs are placed each frame by two-bone IK in the board's
// frame, so feet stay planted and hands can grab the rails.
//
// Frame: origin on the water under the middle of the board; +Y the water's
// normal; the nose points down -Z (the direction of travel); the camera sees
// the +Z side. He rides a regular-foot surf stance (see "key poses"): body
// sideways facing the toe rail (+X), so the camera sees his back three-quarter
// and the side of the stance. Metres, life size (the view may scale `root`).
//
// pose(o) is called once per frame with a reused SurferPose. It blends
// smoothly between key poses and allocates nothing. setLoadout() rebuilds a
// few geometries and is for menus and run start only.
import * as THREE from 'three';
import { MAT_GLOW, ball, box, cone, cyl, limb, merge, part, torus } from './build';
import { art, artMaterial } from './sprites';
import HERO_ART from './hero-art.json';

// ---------------------------------------------------------------- catalogue

/** Board shapes by `sim/data/boards.json` id: deck length and width in metres, fins, tail. */
export interface BoardShape { len: number; w: number; fins: 1 | 2 | 3; swallow: boolean }
export const BOARD_SHAPES: Record<string, BoardShape> = {
  longboard: { len: 2.06, w: 2.06 * (230 / 768), fins: 1, swallow: false },
  shortboard: { len: 1.74, w: 0.5, fins: 3, swallow: false },
  fish: { len: 1.62, w: 0.6, fins: 2, swallow: true },
  twinfin: { len: 1.8, w: 0.55, fins: 2, swallow: false },
  gun: { len: 2.3, w: 0.5, fins: 1, swallow: false },
  trickster: { len: 1.64, w: 0.57, fins: 3, swallow: false },
};

/** Deck designs by catalogue id (`deck.*`, docs/economy.md 3.2). `rail` colours the board's body. */
export interface DeckDesign { name: string; rail: number }
export const DECKS: Record<string, DeckDesign> = {
  'deck.palm': { name: 'Palm (the owner\'s art)', rail: 0xffd21f },
  'deck.hibiscus': { name: 'Hibiscus', rail: 0xff4f93 },
  'deck.stripe': { name: 'Stripe', rail: 0x1d3f8f },
  'deck.lime': { name: 'Lime', rail: 0x7ccc1c },
  'deck.sunset': { name: 'Sunset', rail: 0xff6a3d },
  'deck.sharkbite': { name: 'Shark Bite', rail: 0x6f86a6 },
  'deck.lightning': { name: 'Lightning', rail: 0x1a2350 },
  'deck.lava': { name: 'Lava', rail: 0x2a1a16 },
  'deck.rainbow': { name: 'Rainbow', rail: 0xffffff },
  'deck.gold': { name: 'Gold', rail: 0xd9a514 },
  'deck.kahuna': { name: 'Big Kahuna', rail: 0x8a5426 },
};

/** Wake and spray colours (`wake.*`). The wake itself is drawn by the scene; it reads `Surfer.wake`. */
export interface WakeStyle { color: number; sparkle: boolean; rainbow: boolean }
export const WAKES: Record<string, WakeStyle> = {
  'wake.white': { color: 0xffffff, sparkle: false, rainbow: false },
  'wake.aqua': { color: 0x6ff6ff, sparkle: false, rainbow: false },
  'wake.pink': { color: 0xff8ad0, sparkle: false, rainbow: false },
  'wake.gold': { color: 0xffd84a, sparkle: false, rainbow: false },
  'wake.lime': { color: 0xc4ff5a, sparkle: false, rainbow: false },
  'wake.violet': { color: 0xb48bff, sparkle: false, rainbow: false },
  'wake.glitter': { color: 0xfff6d8, sparkle: true, rainbow: false },
  'wake.rainbow': { color: 0xffffff, sparkle: false, rainbow: true },
  'wake.ember': { color: 0xff8a3a, sparkle: true, rainbow: false },
};

/** Shorts (`shorts.*`): cloth, hems and waistband, printed flowers and their centres. */
export interface ShortsStyle { main: number; hem: number; print: number; dot: number }
export const SHORTS: Record<string, ShortsStyle> = {
  'shorts.hibiscus': { main: 0xf47a1c, hem: 0xe2600f, print: 0xffe6bd, dot: 0xf47a1c },
  'shorts.bluewave': { main: 0x2f7fe8, hem: 0x1d5cb8, print: 0xe8f6ff, dot: 0x8fd0ff },
  'shorts.greenpalm': { main: 0x2fae52, hem: 0x1f7f3a, print: 0xfff2a0, dot: 0x2fae52 },
  'shorts.redstripe': { main: 0xe3312f, hem: 0xffffff, print: 0xffffff, dot: 0xe3312f },
  'shorts.purplestar': { main: 0x7d3fd8, hem: 0x5a28a8, print: 0xffe14a, dot: 0xffb800 },
  'shorts.sharktooth': { main: 0x60748f, hem: 0x3f4f66, print: 0xffffff, dot: 0xe8edf3 },
  'shorts.nightglow': { main: 0x1c2552, hem: 0x111833, print: 0x5ff6e0, dot: 0xb6fff3 },
  'shorts.golden': { main: 0xe8b51c, hem: 0xc28d08, print: 0xfff6d2, dot: 0xe8b51c },
  'shorts.storm': { main: 0x3c4450, hem: 0x262c35, print: 0xffe03a, dot: 0xffe03a },
  'shorts.aurora': { main: 0x19b8a2, hem: 0x0f8577, print: 0xff8ae0, dot: 0xc9a2ff },
};

export interface Loadout {
  /** board id from sim/data/boards.json (`longboard` ...). A `deck.*` id here is taken as the deck. */
  board?: string;
  /** board design, `deck.palm` ... (prefix optional) */
  deck?: string;
  /** wake colour, `wake.white` ... (prefix optional) */
  wake?: string;
  /** shorts, `shorts.hibiscus` ... (prefix optional) */
  shorts?: string;
}
const withPrefix = (p: string, id: string | undefined, table: Record<string, unknown>, def: string): string => {
  if (!id) return def;
  const k = id.startsWith(p + '.') ? id : `${p}.${id}`;
  return k in table ? k : def;
};

// ---------------------------------------------------------------- pose input

/**
 * What the view tells the surfer each frame. The first eleven fields are the
 * old contract and stay required; everything after them is optional and makes
 * the pose richer when given. Angles in radians, times in seconds.
 */
export interface SurferPose {
  /** mode == 'air' */ air: boolean;
  /** mode == 'wiped' */ wiped: boolean;
  /** sim spin and flip, radians (spin about the board's normal, flip nose-up) */ spin: number; flip: number;
  /** -1..1 sideways lean, + = toward +X; used when `lean` is absent */ carve: number;
  /** in the air with grabTicks > 0 */ grab: boolean;
  /** stumbling (soft hit): flails while true */ stun: boolean;
  /** hover power-up (foilT > 0): strut under the board */ foil: boolean;
  /** rocket (nitroT > 0): flame at the tail */ boost: boolean;
  /** magnet (magnetT > 0): ring */ magnet: boolean;
  /** clock in seconds; differences drive the blending */ time: number;
  /** -1..1 sideways lean (steer or vx / steerSpeed); overrides `carve` */ lean?: number;
  /** CROUCH held while riding: carve stance */ crouch?: boolean;
  /** the timed duck is running (duckT > 0): deep tuck, inside hand in the water */ duck?: boolean;
  /** launch kind in the air: 'hop' is the small jump; 'lip' | 'ramp' | 'vent' are big airs */ launch?: string;
  /** height above the water and vertical speed (m, m/s): absorbs before landing, keeps the shadow on the water */ h?: number; vh?: number;
  /** equipped grab, 1-based index into tricks.json grabs (1 Rail Grab ... 7 Superhero) */ grabIndex?: number;
  /** a wax shield is carried (shield > 0): bubble */ shield?: boolean;
  /** safety time (invulnT > 0 after a stumble, a revive or a tube exit): blinks */ blink?: boolean;
}

// ---------------------------------------------------------------- colours

// measured from the character sheet (web/public/art/surfer-*.webp)
const SKIN = 0xe8a06a;
const SKIN_DARK = 0xd08455;
const HAIR = 0x6e3518;
const HAIR_LIGHT = 0x9a5428;
const BEAD = 0x4a2412;
const BAND = 0x6a5a22;

type V3 = [number, number, number];

/** A five-petal flower lying on a surface whose outward direction is n. */
function flower(p: THREE.BufferGeometry[], at: V3, n: V3, r: number, petal: number, dot: number): void {
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...n).normalize());
  const e = new THREE.Euler().setFromQuaternion(q);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3;
    const v = new THREE.Vector3(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, 0).applyQuaternion(q);
    p.push(part(ball(1, 6), petal, { scale: [r * 0.52, r * 0.52, r * 0.2], rot: [e.x, e.y, e.z], at: [at[0] + v.x, at[1] + v.y, at[2] + v.z] }));
  }
  p.push(part(ball(r * 0.24, 5), dot, { at: [at[0] + n[0] * r * 0.18, at[1] + n[1] * r * 0.18, at[2] + n[2] * r * 0.18] }));
}

// ---------------------------------------------------------------- body parts
// Limbs are built along +Y from 0 (the joint nearer the body) to their length.

const THIGH = 0.4;
const SHIN = 0.38;
const UPPER = 0.28;
const FORE = 0.26;
/** pelvis-local hip joints, torso-local shoulders */
const HIP_X = 0.1, HIP_Y = -0.04;
const SH_X = 0.215, SH_Y = 0.41;
/** deck top inside `lift`; ankles stand this high */
const DECK_Y = 0.045;
const ANKLE_Y = DECK_Y + 0.065;
/** knees stay at least this high (deck plus the shin's radius and a margin) */
const KNEE_MIN_Y = DECK_Y + 0.12;

function thighGeo(s: ShortsStyle, side: number): THREE.BufferGeometry {
  const p: THREE.BufferGeometry[] = [];
  // board shorts to just above the knee, loose and boxy like the sheet's
  p.push(limb([0, 0, 0], [0, THIGH * 0.86, 0], 0.138, s.main));
  p.push(part(torus(0.136, 0.02, 12), s.hem, { rot: [Math.PI / 2, 0, 0], at: [0, THIGH * 0.86, 0] }));
  p.push(limb([0, THIGH * 0.78, 0], [0, THIGH, 0], 0.078, SKIN));
  if (s.main === 0xe3312f) {
    // red stripe: a white band down the outside
    p.push(part(box(0.04, THIGH * 0.75, 0.05), 0xffffff, { at: [side * 0.125, THIGH * 0.4, 0] }));
  } else {
    flower(p, [side * 0.13, 0.13, 0.05], [side, 0, 0.4], 0.08, s.print, s.dot);
    flower(p, [-side * 0.03, 0.24, 0.135], [-side * 0.2, 0, 1], 0.078, s.print, s.dot);
    flower(p, [0.02, 0.26, -0.135], [0, 0, -1], 0.072, s.print, s.dot);
  }
  return merge(p);
}
const shinGeo = (): THREE.BufferGeometry => merge([limb([0, 0, 0], [0, SHIN, 0], 0.075, SKIN)]);
function footGeo(): THREE.BufferGeometry {
  return merge([part(ball(1, 8), SKIN_DARK, { scale: [0.08, 0.05, 0.145], at: [0, -0.035, -0.05] })]);
}
const upperGeo = (): THREE.BufferGeometry => merge([limb([0, 0, 0], [0, UPPER, 0], 0.066, SKIN)]);
function foreGeo(): THREE.BufferGeometry {
  return merge([
    limb([0, 0, 0], [0, FORE, 0], 0.057, SKIN),
    part(torus(0.06, 0.021, 10), BAND, { rot: [Math.PI / 2, 0, 0], at: [0, FORE * 0.82, 0] }),
    part(ball(1, 8), SKIN_DARK, { scale: [0.068, 0.085, 0.06], at: [0, FORE + 0.06, 0] }),
  ]);
}
function pelvisGeo(s: ShortsStyle): THREE.BufferGeometry {
  const p: THREE.BufferGeometry[] = [];
  p.push(part(ball(1, 12), s.main, { scale: [0.225, 0.18, 0.2], at: [0, 0.02, 0.01] }));
  p.push(part(torus(0.18, 0.032, 14), s.hem, { rot: [Math.PI / 2, 0, 0], scale: [1.12, 1, 1], at: [0, 0.15, 0.0] }));
  if (s.main === 0xe3312f) {
    p.push(part(box(0.04, 0.2, 0.04), 0xffffff, { at: [0.215, 0.02, 0] }));
    p.push(part(box(0.04, 0.2, 0.04), 0xffffff, { at: [-0.215, 0.02, 0] }));
  } else {
    // the print, mostly on the back (+Z, what the camera sees) and the sides
    flower(p, [-0.09, 0.05, 0.19], [-0.3, 0.1, 1], 0.088, s.print, s.dot);
    flower(p, [0.11, -0.03, 0.18], [0.4, 0, 1], 0.08, s.print, s.dot);
    flower(p, [-0.205, 0.02, 0.02], [-1, 0.1, 0.2], 0.08, s.print, s.dot);
    flower(p, [0.21, 0.04, -0.02], [1, 0.1, 0], 0.08, s.print, s.dot);
  }
  // the drawstring at the front of the waistband
  p.push(part(box(0.012, 0.075, 0.012), 0xf4ede0, { rot: [0, 0, 0.25], at: [-0.025, 0.1, -0.2] }));
  p.push(part(box(0.012, 0.075, 0.012), 0xf4ede0, { rot: [0, 0, -0.25], at: [0.025, 0.1, -0.2] }));
  return merge(p);
}
function torsoGeo(): THREE.BufferGeometry {
  const p: THREE.BufferGeometry[] = [];
  p.push(limb([0, 0.08, 0.0], [0, 0.32, 0.0], 0.16, SKIN));
  p.push(part(ball(1, 12), SKIN, { scale: [0.27, 0.15, 0.155], at: [0, 0.4, 0] }));
  p.push(part(ball(0.07, 8), SKIN, { at: [SH_X, SH_Y, 0] }));
  p.push(part(ball(0.07, 8), SKIN, { at: [-SH_X, SH_Y, 0] }));
  // a smooth, slightly tapered back like the sheet's (no bumps: from the game camera they read as lumps)
  p.push(part(ball(1, 12), SKIN, { scale: [0.2, 0.2, 0.15], at: [0, 0.3, 0.005] }));
  // neck and bead necklace
  p.push(limb([0, 0.44, 0], [0, 0.56, -0.01], 0.072, SKIN));
  for (let i = 0; i < 15; i++) {
    const a = (i / 15) * Math.PI * 2;
    p.push(part(ball(0.027, 5), i % 5 === 0 ? 0xf2e2c0 : BEAD, { at: [Math.cos(a) * 0.115, 0.485 - 0.045 * Math.sin(a), Math.sin(a) * 0.11 - 0.005] }));
  }
  return merge(p);
}
function headGeo(): THREE.BufferGeometry {
  const p: THREE.BufferGeometry[] = [];
  const c: V3 = [0, 0.14, 0];
  // a round head, a little wider at the cheeks (the sheet's soft cartoon face)
  p.push(part(ball(1, 16), SKIN, { scale: [0.215, 0.225, 0.21], at: c }));
  p.push(part(ball(1, 8), SKIN, { scale: [0.16, 0.1, 0.14], at: [0, 0.06, -0.04] }));
  // ears
  p.push(part(ball(1, 8), SKIN_DARK, { scale: [0.035, 0.06, 0.045], at: [-0.212, 0.13, 0.01] }));
  p.push(part(ball(1, 8), SKIN_DARK, { scale: [0.035, 0.06, 0.045], at: [0.212, 0.13, 0.01] }));
  // the face (seen in spins, flips and the shop): big eyes with whites, brows, nose, a closed smile
  for (const x of [-0.075, 0.075]) {
    p.push(part(ball(1, 10), 0xfbf6ee, { scale: [0.045, 0.052, 0.025], at: [x, 0.165, -0.196] }));
    p.push(part(ball(1, 8), 0x7a3f17, { scale: [0.03, 0.036, 0.012], at: [x * 0.96, 0.162, -0.216] }));
    p.push(part(ball(0.015, 6), 0x1c0f08, { at: [x * 0.96, 0.162, -0.226] }));
    p.push(part(ball(0.007, 4), 0xffffff, { at: [x * 0.96 + 0.009, 0.174, -0.23] }));
    p.push(part(box(0.075, 0.017, 0.02), HAIR, { rot: [0, 0, x > 0 ? -0.12 : 0.12], at: [x, 0.232, -0.19] }));
  }
  p.push(part(ball(1, 8), SKIN_DARK, { scale: [0.026, 0.024, 0.024], at: [0, 0.115, -0.215] }));
  p.push(part(new THREE.TorusGeometry(0.045, 0.009, 6, 10, Math.PI), 0x8e3a26, { rot: [0, 0, Math.PI], scale: [1, 0.55, 1], at: [0, 0.07, -0.2] }));
  // the tousled mop: a full cap, then soft swept locks (rounded, not spikes) falling forward and to the side
  p.push(part(ball(1, 14), HAIR, { scale: [0.245, 0.2, 0.25], at: [0, c[1] + 0.085, 0.03] }));
  p.push(part(ball(1, 12), HAIR, { scale: [0.215, 0.17, 0.13], at: [0, c[1] - 0.01, 0.175] }));
  // locks lie on the cap (thin across it, long down it), each swept back and down from the crown with
  // a little twist, so the outline is a soft tousled mop, not spikes
  const r = (i: number): number => Math.sin(i * 12.9898) * 0.5 + 0.5;
  const C = new THREE.Vector3(0, c[1] + 0.085, 0.03);
  const n = new THREE.Vector3(), t = new THREE.Vector3(), bx = new THREE.Vector3(), m = new THREE.Matrix4();
  const e = new THREE.Euler(), up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2 * 4.0 + r(i) * 0.5; // four turns of a spiral from the crown down
    const ph = 0.2 + 1.5 * (i / 40) + 0.12 * r(i + 3);
    n.set(Math.sin(ph) * Math.cos(a), Math.cos(ph), Math.sin(ph) * Math.sin(a));
    if (n.z < -0.35 && n.y < 0.5) continue; // keep the face clear (the fringe covers the forehead)
    if (ph > 1.15 && n.z < 0.3) continue; // and the ears: only the back of the head is covered low down
    t.copy(up).addScaledVector(n, -n.dot(up)).negate().normalize(); // down the cap
    t.applyAxisAngle(n, (r(i + 7) - 0.5) * 0.9);
    bx.crossVectors(t, n);
    m.makeBasis(bx, t, n);
    e.setFromRotationMatrix(m);
    const L = 0.11 + 0.05 * r(i + 9);
    p.push(part(ball(1, 7), i % 3 ? HAIR : HAIR_LIGHT, {
      scale: [0.075, L, 0.045], rot: [e.x, e.y, e.z],
      at: [C.x + n.x * 0.235 + t.x * L * 0.45, C.y + n.y * 0.2 + t.y * L * 0.45, C.z + n.z * 0.24 + t.z * L * 0.45],
    }));
  }
  // the fringe over the forehead, swept to one side
  for (let i = 0; i < 4; i++) {
    p.push(part(ball(1, 7), i % 2 ? HAIR_LIGHT : HAIR, {
      scale: [0.07, 0.04, 0.09], rot: [-0.5, 0.3, -0.4 + i * 0.15], at: [-0.11 + i * 0.07, c[1] + 0.13 - Math.abs(i - 1.5) * 0.012, -0.17],
    }));
  }
  return merge(p);
}

// ---------------------------------------------------------------- the board

function boardGeo(shape: BoardShape, rail: number): THREE.BufferGeometry {
  const p: THREE.BufferGeometry[] = [];
  const hl = shape.len / 2;
  const tailCut = shape.swallow ? 0.08 : 0;
  p.push(part(ball(1, 18), rail, { scale: [shape.w * 0.49, 0.04, hl * 0.98 - tailCut], at: [0, 0, -tailCut] }));
  const dark = new THREE.Color(rail).multiplyScalar(0.7).getHex();
  const fin = (x: number, z: number, h: number): void => {
    p.push(part(cone(0.075, h, 5), dark, { rot: [Math.PI, 0, 0], scale: [0.35, 1, 1], at: [x, -h / 2 - 0.02, z] }));
  };
  const tz = hl - 0.2;
  if (shape.fins === 1) fin(0, tz, 0.22);
  if (shape.fins === 2) { fin(-shape.w * 0.3, tz - 0.05, 0.17); fin(shape.w * 0.3, tz - 0.05, 0.17); }
  if (shape.fins === 3) { fin(0, tz, 0.15); fin(-shape.w * 0.3, tz - 0.12, 0.15); fin(shape.w * 0.3, tz - 0.12, 0.15); }
  return merge(p);
}

// Deck pictures. Longboard + palm is the owner's painted board, as it was.
// Every other combination is painted once into a canvas that uses the board
// art's outline as its mask (and draws the art itself for the palm design), so
// the owner's deck keeps its shape and look on every board.
const DECK_W_PX = 231, DECK_H_PX = 768;
let maskImg: HTMLImageElement | null = null;
const deckTextures = new Map<string, THREE.CanvasTexture>();
const pendingDecks: Array<() => void> = [];

function onMask(f: () => void): void {
  if (!maskImg) {
    maskImg = new Image();
    maskImg.onload = () => { for (const g of pendingDecks.splice(0)) g(); };
    maskImg.src = './art/board.webp';
  }
  if (maskImg.complete && maskImg.naturalWidth) f();
  else pendingDecks.push(f);
}

function drawDesign(g: CanvasRenderingContext2D, id: string, W: number, H: number): void {
  const rect = (c: string, x: number, y: number, w: number, h: number): void => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const flowerAt = (x: number, y: number, r: number, petal: string, dot: string): void => {
    g.fillStyle = petal;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      g.beginPath(); g.ellipse(x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6, r * 0.55, r * 0.4, a, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = dot; g.beginPath(); g.arc(x, y, r * 0.25, 0, Math.PI * 2); g.fill();
  };
  const bolt = (cx: number, y0: number, y1: number, w: number, c: string): void => {
    const h = y1 - y0;
    g.fillStyle = c; g.beginPath();
    g.moveTo(cx + w * 0.4, y0); g.lineTo(cx - w * 0.5, y0 + h * 0.55); g.lineTo(cx + w * 0.05, y0 + h * 0.5);
    g.lineTo(cx - w * 0.4, y1); g.lineTo(cx + w * 0.5, y0 + h * 0.42); g.lineTo(cx - w * 0.05, y0 + h * 0.47);
    g.closePath(); g.fill();
  };
  const grad = (stops: string[]): CanvasGradient => {
    const gr = g.createLinearGradient(0, 0, 0, H);
    stops.forEach((c, i) => gr.addColorStop(i / (stops.length - 1), c));
    return gr;
  };
  switch (id) {
    case 'deck.hibiscus':
      rect('#ff4f93', 0, 0, W, H);
      rect('#ffffff', W * 0.46, 0, W * 0.08, H);
      [[0.3, 0.18, 34], [0.72, 0.32, 40], [0.28, 0.52, 44], [0.7, 0.7, 36], [0.36, 0.86, 30]].forEach(([x, y, r]) => flowerAt(x! * W, y! * H, r!, '#fff3f8', '#ffd21f'));
      break;
    case 'deck.stripe':
      rect('#ffffff', 0, 0, W, H);
      rect('#e3312f', W * 0.3, 0, W * 0.1, H); rect('#1d3f8f', W * 0.45, 0, W * 0.1, H); rect('#e3312f', W * 0.6, 0, W * 0.1, H);
      break;
    case 'deck.lime':
      rect('#a6e22e', 0, 0, W, H);
      rect('#2f7f1f', W * 0.47, 0, W * 0.06, H);
      rect('#e9ffb0', 0, H * 0.2, W, 10); rect('#e9ffb0', 0, H * 0.8, W, 10);
      break;
    case 'deck.sunset':
      g.fillStyle = grad(['#ffd23f', '#ff7a2a', '#ff4f7a', '#7a3fd8']); g.fillRect(0, 0, W, H);
      g.fillStyle = '#fff2a0'; g.beginPath(); g.arc(W / 2, H * 0.78, W * 0.26, 0, Math.PI * 2); g.fill();
      for (let i = 0; i < 4; i++) rect('#7a3fd8', 0, H * 0.78 + i * 18, W, 6);
      break;
    case 'deck.sharkbite': {
      rect('#7d97b8', 0, 0, W, H);
      rect('#eef3f8', W * 0.38, 0, W * 0.24, H);
      g.fillStyle = '#1a2440';
      for (let i = 0; i < 6; i++) {           // the bite: a row of tooth marks on the right rail
        const y = H * 0.36 + i * 26;
        g.beginPath(); g.moveTo(W, y); g.lineTo(W * 0.78, y + 13); g.lineTo(W, y + 26); g.closePath(); g.fill();
      }
      break;
    }
    case 'deck.lightning':
      rect('#1a2350', 0, 0, W, H);
      bolt(W / 2, H * 0.06, H * 0.94, W * 0.7, '#ffd21f');
      bolt(W / 2, H * 0.12, H * 0.88, W * 0.35, '#fff6c0');
      break;
    case 'deck.lava': {
      rect('#2a1a16', 0, 0, W, H);
      g.strokeStyle = '#ff7a1a'; g.lineWidth = 7; g.lineCap = 'round';
      let x = W * 0.5;
      g.beginPath(); g.moveTo(x, 0);
      for (let y = 40; y <= H; y += 48) { x = W * (0.35 + 0.3 * (Math.sin(y * 0.05) * 0.5 + 0.5)); g.lineTo(x, y); }
      g.stroke();
      g.lineWidth = 4;
      for (let i = 0; i < 7; i++) {
        const y = 80 + i * 95, s = i % 2 ? 1 : -1;
        g.beginPath(); g.moveTo(W * 0.5, y); g.lineTo(W * (0.5 + s * 0.3), y + 30); g.lineTo(W * (0.5 + s * 0.42), y + 70); g.stroke();
      }
      g.strokeStyle = '#ffd23f'; g.lineWidth = 2; g.stroke();
      break;
    }
    case 'deck.rainbow': {
      const c = ['#ff3b3b', '#ff9a1f', '#ffe14a', '#4fd36a', '#2f9bff', '#8a4fff'];
      c.forEach((col, i) => rect(col, 0, (H / c.length) * i, W, H / c.length + 1));
      break;
    }
    case 'deck.gold': {
      g.fillStyle = grad(['#fff0a0', '#e8b51c', '#b8860b', '#e8b51c', '#fff0a0']); g.fillRect(0, 0, W, H);
      g.fillStyle = 'rgba(255,255,255,0.45)';
      for (let i = 0; i < 4; i++) { g.save(); g.translate(0, 120 + i * 180); g.rotate(-0.5); g.fillRect(-W, 0, W * 3, 16); g.restore(); }
      break;
    }
    case 'deck.kahuna': {
      rect('#a86a34', 0, 0, W, H);
      for (let y = 0; y < H; y += 22) rect(y % 44 ? '#94592a' : '#b87a40', 0, y, W, 11);
      for (let i = 0; i < 5; i++) {
        const y = 120 + i * 120;
        g.fillStyle = '#19b8a2'; g.beginPath(); g.moveTo(W / 2, y); g.lineTo(W * 0.78, y + 50); g.lineTo(W * 0.22, y + 50); g.closePath(); g.fill();
        g.fillStyle = '#f2e2c0'; g.beginPath(); g.arc(W / 2, y + 34, 9, 0, Math.PI * 2); g.fill();
      }
      break;
    }
    default:
      rect('#ffd21f', 0, 0, W, H);
  }
}

function deckTexture(deck: string, swallow: boolean): THREE.CanvasTexture {
  const key = `${deck}|${swallow ? 1 : 0}`;
  let t = deckTextures.get(key);
  if (t) return t;
  const cv = document.createElement('canvas');
  cv.width = DECK_W_PX; cv.height = DECK_H_PX;
  t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  deckTextures.set(key, t);
  const tex = t;
  onMask(() => {
    const g = cv.getContext('2d')!;
    const W = DECK_W_PX, H = DECK_H_PX;
    g.clearRect(0, 0, W, H);
    if (deck === 'deck.palm') {
      g.drawImage(maskImg!, 0, 0, W, H);
    } else {
      // a cream rim like the painted board, then the design inset inside it
      g.fillStyle = deck === 'deck.lava' || deck === 'deck.lightning' ? '#ffb020' : '#fff4dc';
      g.fillRect(0, 0, W, H);
      const inner = document.createElement('canvas');
      inner.width = W; inner.height = H;
      const ig = inner.getContext('2d')!;
      drawDesign(ig, deck, W, H);
      ig.globalCompositeOperation = 'destination-in';
      ig.drawImage(maskImg!, W * 0.05, H * 0.018, W * 0.9, H * 0.964);
      g.drawImage(inner, 0, 0);
      g.globalCompositeOperation = 'destination-in';
      g.drawImage(maskImg!, 0, 0, W, H);
      g.globalCompositeOperation = 'source-over';
    }
    if (swallow) {
      g.globalCompositeOperation = 'destination-out';
      g.beginPath(); g.moveTo(W * 0.5, H * 0.9); g.lineTo(W * 0.2, H + 2); g.lineTo(W * 0.8, H + 2); g.closePath(); g.fill();
      g.globalCompositeOperation = 'source-over';
    }
    tex.needsUpdate = true;
  });
  return t;
}

// ---------------------------------------------------------------- effects

/** Soap-bubble material: clear in the middle, coloured rim with a little iridescence. Shared. */
export const BUBBLE_MAT = new THREE.ShaderMaterial({
  uniforms: { uColor: { value: new THREE.Color(0x39d5ff) }, uAlpha: { value: 1 } },
  vertexShader: `varying vec3 vN; varying vec3 vV;
    void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
  fragmentShader: `uniform vec3 uColor; uniform float uAlpha; varying vec3 vN; varying vec3 vV;
    void main() {
      vec3 n = normalize(vN);
      float f = 1.0 - abs(dot(n, normalize(vV)));
      vec3 iri = 0.22 * vec3(sin(n.x * 7.0), sin(n.y * 7.0 + 2.1), sin(n.z * 7.0 + 4.2));
      vec3 c = mix(uColor + iri * f, vec3(1.0), pow(f, 5.0) * 0.7);
      gl_FragColor = vec4(c, (0.07 + 0.85 * pow(f, 2.4)) * uAlpha);
    }`,
  transparent: true,
  depthWrite: false,
});

// ---------------------------------------------------------------- arms

/** View-only constants of the arms (wrist springs and the motion laid over the poses). */
export const ARM_TUNING = {
  /** wrist spring: natural frequency (rad/s) and damping ratio; the front arm is quicker and tighter */
  freqFront: 15, dampFront: 0.62,
  freqBack: 11, dampBack: 0.5,
  /** the back arm swings wider */
  backArm: 1.35,
  /** balance sway (m) while riding; its share in a crouch or duck, and in the air */
  sway: 0.032, lowSway: 0.45, airSway: 0.7,
  /** a change of lean (per second, smoothed): the hands swing against it, one lifts and one drops, the front one reaches */
  leanVRate: 12, leanVMax: 6, leanSwing: 0.035, leanLift: 0.03, leanReach: 0.012,
  /** in the air the hands float up as he falls and drag down as he rises (m per m/s), and spread as they float */
  floatPerVh: 0.013, floatMax: 0.17, floatSpread: 0.5,
  /** a stumble flails faster than a spring at rest would follow */
  stunFreq: 1.7,
  /** how fast (1/s) the elbow direction follows the hand */
  poleRate: 9,
};

// ---------------------------------------------------------------- key poses
//
// The stance (the logo): a regular-foot surf stance, body SIDEWAYS on the
// board. Left foot forward over the front third, right foot back over the
// fins, both across the stringer about 0.72 m apart; he faces the toe rail
// (+X), so +lean is toe-side and -lean heel-side. Hips are turned 30 degrees
// and the chest 45 degrees toward the nose, knees well bent with the back
// knee tucked in toward the front one, chest hinged forward over the toes,
// head turned to look down the line, front arm reaching forward and low,
// back arm out behind and a little higher. From the game camera (behind and
// above) that shows his back three-quarter and the side of the stance.
//
// Frames used below: the pelvis yaws about +Y by PYAW (-1.05 turns his front,
// local -Z, to face +X rotated 30 degrees toward the nose; local -X, his left,
// then points to the nose), then pitches (PPITCH, - hinges forward over the
// toes) and rolls (PROLL). The torso sits on the pelvis (YAW, PITCH, ROLL,
// order YXZ); hands are in the torso's frame (-Z his chest's front, -X his
// left), anchors and ankles in the board's frame. LOOK is the head's heading
// in the board's frame (0 = straight down the line at the nose).

// Pose vector layout (board frame, metres and radians).
const HIP = 0;      // pelvis centre x, y, z
const PROLL = 3;    // pelvis roll about his front-back axis (+ drops the front hip)
const PITCH = 4;    // torso: + leans back, - bends forward over the toes
const ROLL = 5;     // torso roll, + bends toward the nose (his left)
const YAW = 6;      // torso twist on the pelvis, + opens the chest toward the nose
const HEAD = 7;     // head pitch, + looks up
const HL = 8;       // left (front) wrist in the torso's frame
const HR = 11;      // right (back) wrist in the torso's frame
const AWL = 14;     // left hand anchor weight, then its point in the board frame
const AL = 15;
const AWR = 18;
const AR = 19;
const FL = 22;      // ankles in the board frame
const FR = 25;
const KNEE = 28;    // how far the back knee tucks in toward the front knee
const PYAW = 29;    // pelvis heading
const PPITCH = 30;  // pelvis hinge
const LOOK = 31;    // head heading in the board frame
const N = 32;

interface PoseSpec {
  hip?: V3; pelvisRoll?: number; pelvisYaw?: number; pelvisPitch?: number;
  pitch?: number; roll?: number; yaw?: number; head?: number; look?: number;
  handL?: V3; handR?: V3; anchorL?: V3; anchorR?: V3; footL?: V3; footR?: V3; knee?: number;
}
/** regular stance: front (left) foot over the front third, back (right) foot over the fins */
const FOOT_L: V3 = [0.0, ANKLE_Y, -0.3];
const FOOT_R: V3 = [0.03, ANKLE_Y, 0.42];
const STANCE_YAW = -1.05;
function pose(o: PoseSpec): Float32Array {
  const a = new Float32Array(N);
  const v = (i: number, x: V3): void => { a[i] = x[0]; a[i + 1] = x[1]; a[i + 2] = x[2]; };
  v(HIP, o.hip ?? [-0.05, 0.6, 0.06]);
  a[PROLL] = o.pelvisRoll ?? 0.04; a[PYAW] = o.pelvisYaw ?? STANCE_YAW; a[PPITCH] = o.pelvisPitch ?? -0.14;
  a[PITCH] = o.pitch ?? -0.48; a[ROLL] = o.roll ?? 0.06; a[YAW] = o.yaw ?? 0.2;
  a[HEAD] = o.head ?? 0.32; a[LOOK] = o.look ?? -0.22;
  v(HL, o.handL ?? [-0.45, 0.15, -0.34]);
  v(HR, o.handR ?? [0.6, 0.24, 0.14]);
  a[AWL] = o.anchorL ? 1 : 0; v(AL, o.anchorL ?? [-0.3, DECK_Y + 0.05, -0.1]);
  a[AWR] = o.anchorR ? 1 : 0; v(AR, o.anchorR ?? [0.3, DECK_Y + 0.05, 0.1]);
  v(FL, o.footL ?? FOOT_L); v(FR, o.footR ?? FOOT_R);
  a[KNEE] = o.knee ?? 0.35;
  return a;
}

const RAIL_Y = DECK_Y + 0.04;
const P = {
  /** the surf stance of the logo: sideways, crouched, coiled, front arm low and forward */
  ride: pose({}),
  /** CROUCH held: lower and more coiled, hands low */
  carve: pose({ hip: [-0.04, 0.5, 0.07], pelvisPitch: -0.18, pitch: -0.5, head: 0.5, handL: [-0.38, 0.04, -0.46], handR: [0.55, 0.16, 0.24], knee: 0.45 }),
  /** the duck: deep tuck over the board; the inside hand trails (anchor set per side at run time) */
  duck: pose({ hip: [-0.02, 0.42, 0.07], pelvisPitch: -0.25, pitch: -0.92, head: 0.75, handL: [-0.3, 0.3, -0.42], handR: [0.34, 0.06, -0.24], knee: 0.5 }),
  /** landing absorb */
  land: pose({ hip: [-0.04, 0.45, 0.07], pelvisPitch: -0.22, pitch: -0.68, head: 0.55, handL: [-0.5, 0.06, -0.38], handR: [0.6, 0.16, 0.18], knee: 0.45 }),
  /** compressed at the moment of a launch, arms swung down and back */
  pop: pose({ hip: [-0.03, 0.43, 0.07], pelvisPitch: -0.25, pitch: -0.78, head: 0.6, handL: [-0.32, -0.02, -0.08], handR: [0.4, -0.02, 0.28], knee: 0.45 }),
  /** a big air: knees drawn up, board under the feet, arms out for balance */
  ext: pose({ hip: [-0.04, 0.52, 0.06], pelvisPitch: -0.18, pitch: -0.38, head: 0.35, handL: [-0.55, 0.5, -0.34], handR: [0.62, 0.55, 0.26], knee: 0.35 }),
  /** knees up for the hop */
  hop: pose({ hip: [-0.04, 0.47, 0.06], pelvisPitch: -0.2, pitch: -0.5, head: 0.42, handL: [-0.5, 0.3, -0.38], handR: [0.56, 0.38, 0.22], knee: 0.4 }),
  /** absorbing before touchdown */
  tuck: pose({ hip: [-0.04, 0.5, 0.06], pelvisPitch: -0.2, pitch: -0.6, head: 0.48, handL: [-0.46, 0.1, -0.42], handR: [0.56, 0.22, 0.2], knee: 0.42 }),
  /** spinning: compact, arms wrapped in front of the chest (the wind-up is added per direction) */
  spin: pose({ hip: [-0.04, 0.52, 0.06], pitch: -0.36, head: 0.32, handL: [-0.04, 0.24, -0.3], handR: [0.04, 0.2, -0.28], knee: 0.4 }),
  /** backflip (flip > 0, nose up): tight tuck on the toe rail, shoulders thrown toward the tail */
  flipBack: pose({
    hip: [-0.02, 0.4, 0.08], pelvisPitch: -0.3, pitch: -0.85, roll: -0.35, head: 0.65, look: 0.1,
    anchorL: [0.3, RAIL_Y, -0.12], anchorR: [0.3, RAIL_Y, 0.22], knee: 0.4,
  }),
  /** front flip (flip < 0, nose down): tight tuck, chin down, shoulders over the nose */
  flipFront: pose({
    hip: [-0.02, 0.4, 0.02], pelvisPitch: -0.32, pitch: -1.05, roll: 0.35, head: 0.2, look: -0.4,
    anchorL: [0.3, RAIL_Y, -0.2], anchorR: [0.3, RAIL_Y, 0.16], knee: 0.4,
  }),
  /** stumble base (the arms flail on top of it) */
  flail: pose({ hip: [-0.04, 0.66, 0.05], pelvisPitch: 0, pitch: 0.12, head: -0.05, handL: [-0.5, 0.7, -0.15], handR: [0.55, 0.66, 0.22], knee: 0.3 }),
  /** wipeout: thrown back, limbs out */
  wipe: pose({ hip: [-0.02, 0.72, 0.05], pelvisYaw: -0.8, pelvisPitch: 0.1, pitch: 0.5, head: -0.3, handL: [-0.55, 0.7, 0.0], handR: [0.6, 0.72, 0.2], knee: 0.15 }),
};
/** grabs by 1-based index (tricks.json order) */
const GRABS: Float32Array[] = [
  P.ext,
  // 1 Rail Grab: back hand on the toe rail between the feet, front arm out forward
  pose({ hip: [-0.02, 0.42, 0.07], pelvisPitch: -0.25, pitch: -0.85, head: 0.62, handL: [-0.5, 0.55, -0.32], anchorR: [0.31, RAIL_Y, 0.14], knee: 0.4 }),
  // 2 Tail Grab: back hand on the tail, front arm forward
  pose({ hip: [-0.03, 0.44, 0.1], pelvisPitch: -0.22, pitch: -0.7, roll: -0.3, yaw: 0.1, head: 0.55, handL: [-0.55, 0.45, -0.36], anchorR: [0.08, RAIL_Y, 0.86], knee: 0.4 }),
  // 3 Stalefish: back hand behind the back leg to the heel rail
  pose({ hip: [-0.05, 0.44, 0.05], pelvisPitch: -0.15, pitch: -0.6, yaw: 0.0, roll: -0.15, head: 0.55, handL: [-0.5, 0.55, -0.32], anchorR: [-0.31, RAIL_Y, 0.24], knee: 0.4 }),
  // 4 Indy: back hand between the feet on the toe rail, chest open, front arm high
  pose({ hip: [-0.02, 0.44, 0.05], pelvisPitch: -0.25, pitch: -0.8, yaw: 0.45, head: 0.62, handL: [-0.32, 0.82, -0.22], anchorR: [0.31, RAIL_Y, 0.04], knee: 0.45 }),
  // 5 Method: front hand on the heel rail, back arched, back arm flung out
  pose({ hip: [-0.05, 0.5, 0.03], pelvisPitch: -0.05, pitch: -0.3, roll: -0.2, yaw: 0.05, head: 0.4, handR: [0.66, 0.58, 0.36], anchorL: [-0.31, RAIL_Y, -0.02], knee: 0.5 }),
  // 6 Rocket Air: both hands on the nose, legs long, shoulders over the nose
  pose({ hip: [-0.02, 0.62, 0.18], pelvisYaw: -0.9, pelvisPitch: -0.2, pitch: -0.85, roll: 0.45, head: 0.7, look: -0.1, anchorL: [-0.11, RAIL_Y, -0.82], anchorR: [0.11, RAIL_Y, -0.82], knee: 0.1 }),
  // 7 Superhero: feet off the board, flying flat behind it, one hand on the rail, one arm forward
  pose({
    hip: [0, 0.62, 0.55], pelvisYaw: 0, pelvisPitch: 0, pelvisRoll: 0, pitch: -1.35, roll: 0, yaw: 0, head: 1.0, look: 0,
    handR: [0.18, 0.9, -0.05], anchorL: [-0.3, RAIL_Y, -0.35],
    footL: [-0.15, 0.4, 1.05], footR: [0.15, 0.48, 1.1], knee: 0.1,
  }),
];

// ---------------------------------------------------------------- the rig

const UP = new THREE.Vector3(0, 1, 0);
const PIVOT = 0.75;   // spins and flips turn about the rider's middle

/**
 * The hero is the owner's painted boy: one picture per pose, cut from the owner's pose sheet
 * (art-src/hero-poses.jpg, `python3 tools/cut-hero.py` writes web/public/art/hero/*.webp and
 * hero-art.json). Every cell of the sheet was drawn from the same camera with the board in the same
 * place, so one plane anchored at the board's middle shows any pose. In the riding poses the board is
 * cut away and the real 3D board shows under his feet; the air poses carry their own board.
 * `HERO.model` shows the code-built 3D boy instead (lab3 `&hero=model`).
 */
export const HERO = {
  model: false,
  /** the painted boy's height in the ride pose, metres */
  height: 1.3,
};
type HeroPose = keyof typeof HERO_ART.poses;
const GRAB_POSES: HeroPose[] = ['grab-rail', 'grab-tail', 'grab-stalefish', 'grab-indy', 'grab-method', 'grab-rocket', 'grab-superhero'];
/** height of his middle above the deck, metres: flips turn the picture about it */
const CUT_MID = 0.75;

export class Surfer {
  /** placed and tilted onto the water by the view */
  readonly root = new THREE.Group();
  /** banks with the lean; tumbles in a wipeout */
  readonly rig = new THREE.Group();
  /** blob shadow, a child of root; kept on the water when `h` is given */
  readonly shadow: THREE.Mesh;
  /** equipped wake (read by the scene's wake and spray) */
  readonly wake: WakeStyle = { ...WAKES['wake.white']! };
  /** current loadout ids, prefixed */
  readonly loadout = { board: 'longboard', deck: 'deck.palm', wake: 'wake.white', shorts: 'shorts.hibiscus' };

  private mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  private pivot = new THREE.Group();
  private lift = new THREE.Group();
  private body = new THREE.Group();
  private pelvis = new THREE.Group();
  private torso = new THREE.Group();
  private head = new THREE.Group();
  private board: THREE.Mesh;
  private deck: THREE.Mesh;
  private deckMat: THREE.MeshBasicMaterial;
  private pelvisMesh: THREE.Mesh;
  private thighL: THREE.Mesh; private thighR: THREE.Mesh;
  private shinL: THREE.Mesh; private shinR: THREE.Mesh;
  private footL: THREE.Mesh; private footR: THREE.Mesh;
  private upperL: THREE.Mesh; private upperR: THREE.Mesh;
  private foreL: THREE.Mesh; private foreR: THREE.Mesh;
  private strut: THREE.Group;
  private flame: THREE.Mesh;
  private ring: THREE.Mesh;
  private bubble: THREE.Group;
  /** the painted boy: one plane whose picture is the current pose (see HERO) */
  private cut = new THREE.Group();
  private cutPlane: THREE.Mesh;
  private cutMat: THREE.MeshBasicMaterial;
  private cutPose: HeroPose = 'ride';
  private heroArt = new Map<HeroPose, THREE.Texture>();

  // blending state
  private cur = new Float32Array(N);
  private tgt = new Float32Array(N);
  private lean = 0;
  private last = -1;
  private wasAir = false; private wasWiped = false; private wasDuck = false; private wasStun = false;
  private airAt = -9; private landAt = -9; private wipeAt = -9; private stunAt = -9;
  private duckSide = -1;
  private prevSpin = 0; private prevFlip = 0;
  /** last direction of spin and flip (+1 / -1), for the wind-up and the flip pose */
  private spinDir = 1; private flipDir = 1;
  private prevH = 0;
  private wsum = 0;
  // the arms: wrists on springs (position, velocity; left xyz then right xyz), the smoothed
  // rate of the lean, and the eased elbow directions (see "arms" in pose and apply)
  private hp = new Float32Array(6);
  private hv = new Float32Array(6);
  private leanV = 0;
  private prevLean = 0;
  private poleL = new THREE.Vector3(-0.55, -0.6, 0.45);
  private poleR = new THREE.Vector3(0.55, -0.6, 0.45);
  private poleK = 1;
  /** add a key pose to the target with weight w (bound once, so pose() allocates nothing) */
  private add = (p: Float32Array, w: number): void => {
    if (w <= 0) return;
    const T = this.tgt;
    for (let i = 0; i < N; i++) T[i] = T[i]! + p[i]! * w;
    this.wsum += w;
  };
  private deckArt: THREE.Texture | null;
  private inc(i: number, v: number): void { this.tgt[i] = this.tgt[i]! + v; }
  // scratch
  private m = new THREE.Matrix4();
  private a = new THREE.Vector3(); private b = new THREE.Vector3(); private c = new THREE.Vector3();
  private d = new THREE.Vector3(); private e = new THREE.Vector3(); private pole = new THREE.Vector3();

  constructor() {
    const mat = this.mat;
    const shorts = SHORTS['shorts.hibiscus']!;
    const shape = BOARD_SHAPES.longboard!;
    this.board = new THREE.Mesh(boardGeo(shape, DECKS['deck.palm']!.rail), mat);
    this.deckMat = artMaterial('board');
    this.deckArt = this.deckMat.map;
    this.deck = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), this.deckMat);
    this.deck.position.y = DECK_Y;
    this.deck.scale.set(shape.w, 1, shape.len);

    this.pelvisMesh = new THREE.Mesh(pelvisGeo(shorts), mat);
    this.thighL = new THREE.Mesh(thighGeo(shorts, -1), mat);
    this.thighR = new THREE.Mesh(thighGeo(shorts, 1), mat);
    const shin = shinGeo(), foot = footGeo(), upper = upperGeo(), fore = foreGeo();
    this.shinL = new THREE.Mesh(shin, mat); this.shinR = new THREE.Mesh(shin, mat);
    this.footL = new THREE.Mesh(foot, mat); this.footR = new THREE.Mesh(foot, mat);
    this.upperL = new THREE.Mesh(upper, mat); this.upperR = new THREE.Mesh(upper, mat);
    this.foreL = new THREE.Mesh(fore, mat); this.foreR = new THREE.Mesh(fore, mat);
    const headMesh = new THREE.Mesh(headGeo(), mat);
    this.head.position.set(0, 0.58, -0.02);
    this.head.rotation.order = 'YXZ';
    this.pelvis.rotation.order = 'YXZ';
    this.head.add(headMesh);
    this.torso.add(new THREE.Mesh(torsoGeo(), mat), this.head);
    this.torso.rotation.order = 'YXZ';
    this.pelvis.add(this.pelvisMesh, this.torso);
    this.body.add(this.pelvis, this.thighL, this.thighR, this.shinL, this.shinR, this.footL, this.footR,
      this.upperL, this.upperR, this.foreL, this.foreR);

    // power-up effects
    const BLUE = 0x2f6bff;
    this.strut = new THREE.Group();
    this.strut.add(new THREE.Mesh(merge([
      part(box(0.06, 0.5, 0.18), BLUE, { at: [0, -0.27, 0.35] }),
      part(ball(1, 12), BLUE, { scale: [0.06, 0.06, 0.32], at: [0, -0.52, 0.3] }),
      part(ball(1, 12), 0x8fb4ff, { scale: [0.42, 0.03, 0.13], rot: [0, 0, 0], at: [0, -0.52, 0.18] }),
      part(ball(1, 10), 0x1a3a9a, { scale: [0.2, 0.025, 0.08], at: [0, -0.52, 0.56] }),
    ]), mat), new THREE.Mesh(merge([
      part(torus(0.55, 0.04, 24), 0x9ec0ff, { rot: [Math.PI / 2, 0, 0], scale: [1, 1.6, 1], at: [0, -0.4, 0.2] }),
      part(torus(0.32, 0.03, 20), 0xffffff, { rot: [Math.PI / 2, 0, 0], scale: [1, 1.6, 1], at: [0, -0.4, 0.2] }),
    ]), MAT_GLOW));
    this.flame = new THREE.Mesh(merge([
      part(cyl(0.11, 0.13, 0.22, 10), 0x3a3f4a, { rot: [Math.PI / 2, 0, 0], at: [0, 0.12, 0.95] }),
      part(cone(0.2, 0.62, 10), 0xff7a1f, { rot: [Math.PI / 2, 0, 0], at: [0, 0.12, 1.36] }),
      part(cone(0.13, 0.45, 10), 0xffe14a, { rot: [Math.PI / 2, 0, 0], at: [0, 0.12, 1.28] }),
      part(cone(0.06, 0.35, 8), 0xffffff, { rot: [Math.PI / 2, 0, 0], at: [0, 0.12, 1.22] }),
    ]), MAT_GLOW);
    this.ring = new THREE.Mesh(merge([
      part(torus(0.8, 0.04, 28), 0xff2f6b, { rot: [Math.PI / 2, 0, 0], at: [0, 0, 0] }),
      part(torus(0.8, 0.015, 28), 0xffffff, { rot: [Math.PI / 2, 0, 0], at: [0, 0.05, 0] }),
      ...[0, 1, 2, 3].map((i) => part(ball(0.07, 8), 0xffd0de, { at: [Math.cos(i * Math.PI / 2) * 0.8, 0, Math.sin(i * Math.PI / 2) * 0.8] })),
    ]), MAT_GLOW);
    this.ring.position.y = 0.75;
    this.bubble = new THREE.Group();
    const shell = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), BUBBLE_MAT);
    shell.scale.set(0.95, 1.05, 1.25);
    shell.renderOrder = 2;
    const glint = new THREE.Mesh(merge([
      part(ball(1, 10), 0xffffff, { scale: [0.16, 0.07, 0.03], rot: [0, 0, 0.7], at: [-0.5, 0.62, 1.03] }),
      part(ball(0.05, 8), 0xffffff, { at: [-0.3, 0.8, 0.95] }),
    ]), MAT_GLOW);
    this.bubble.add(shell, glint);
    this.bubble.position.set(0, 0.85, 0.05);

    // the painted boy: the board's middle in the sheet (anchor) sits on the deck's middle
    for (const name of Object.keys(HERO_ART.poses) as HeroPose[]) this.heroArt.set(name, art(`hero/${String(name)}`));
    this.cutMat = artMaterial('hero/ride', true);
    {
      const [cw, ch] = HERO_ART.cell, [ax, ay] = HERO_ART.anchor;
      const H = HERO.height / (ay! - HERO_ART.rideTop), W = H * cw! / ch!;
      const geo = new THREE.PlaneGeometry(W, H).translate((0.5 - ax!) * W, H / 2 - (1 - ay!) * H + DECK_Y + 0.06 - CUT_MID, 0);
      this.cutPlane = new THREE.Mesh(geo, this.cutMat);
      this.cutPlane.renderOrder = 1;
    }
    this.cut.position.y = CUT_MID;
    this.cut.add(this.cutPlane);
    this.cut.visible = !HERO.model;
    this.body.visible = HERO.model;

    this.lift.position.y = 0.06;
    this.lift.add(this.board, this.deck, this.body, this.strut, this.flame, this.ring, this.bubble);
    this.pivot.position.y = PIVOT;
    this.pivot.rotation.order = 'YXZ';
    this.lift.position.y -= PIVOT;
    this.pivot.add(this.lift);
    this.rig.add(this.pivot, this.cut);

    this.shadow = new THREE.Mesh(
      new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x06305a, transparent: true, opacity: 0.28, depthWrite: false }),
    );
    this.shadow.position.y = 0.02;
    this.shadow.scale.set(0.45, 1, 1.1);
    this.root.add(this.shadow, this.rig);
    this.root.rotation.order = 'ZYX';

    this.setLoadout({});
    this.cur.set(P.ride);
    this.apply(0);
  }

  /** Board shape, deck design, wake colour and shorts. Unknown ids fall back to the defaults. */
  setLoadout(l: Loadout): void {
    let board = l.board ?? this.loadout.board;
    let deckId = l.deck;
    if (board.startsWith('deck.')) { deckId = deckId ?? board; board = this.loadout.board; }
    if (!(board in BOARD_SHAPES)) board = 'longboard';
    const deck = withPrefix('deck', deckId ?? this.loadout.deck, DECKS, 'deck.palm');
    const wake = withPrefix('wake', l.wake ?? this.loadout.wake, WAKES, 'wake.white');
    const shorts = withPrefix('shorts', l.shorts ?? this.loadout.shorts, SHORTS, 'shorts.hibiscus');
    const shape = BOARD_SHAPES[board]!;

    if (board !== this.loadout.board || deck !== this.loadout.deck || !this.board.geometry.userData.built) {
      this.board.geometry.dispose();
      this.board.geometry = boardGeo(shape, DECKS[deck]!.rail);
      this.board.geometry.userData.built = true;
      this.deck.scale.set(shape.w, 1, shape.len);
      // longboard + palm: the owner's painted board exactly as it was
      this.deckMat.map = board === 'longboard' && deck === 'deck.palm' ? this.deckArt : deckTexture(deck, shape.swallow);
      this.deckMat.needsUpdate = true;
      this.flame.position.z = shape.len / 2 - 1.03;
    }
    if (shorts !== this.loadout.shorts || !this.pelvisMesh.geometry.userData.built) {
      const s = SHORTS[shorts]!;
      for (const [mesh, g] of [[this.pelvisMesh, pelvisGeo(s)], [this.thighL, thighGeo(s, -1)], [this.thighR, thighGeo(s, 1)]] as const) {
        mesh.geometry.dispose();
        mesh.geometry = g;
        g.userData.built = true;
      }
    }
    Object.assign(this.wake, WAKES[wake]!);
    this.loadout.board = board; this.loadout.deck = deck; this.loadout.wake = wake; this.loadout.shorts = shorts;
  }

  /** Pose from sim values; call once per frame with a reused object. */
  pose(o: SurferPose): void {
    const t = o.time;
    const dt = this.last < 0 ? 0 : Math.min(0.1, Math.max(0, t - this.last));
    this.last = t;
    const leanIn = Math.max(-1, Math.min(1, o.lean ?? o.carve));
    this.lean += (leanIn - this.lean) * (dt ? 1 - Math.exp(-9 * dt) : 1);
    const lean = this.lean;
    const duck = !!o.duck && !o.air && !o.wiped;
    const h = o.h ?? 0;
    const vh = o.vh ?? (dt > 0 ? (h - this.prevH) / dt : 0);

    // events, from changes in the flags
    if (o.air && !this.wasAir) this.airAt = t;
    if (!o.air && this.wasAir && !o.wiped) this.landAt = t;
    if (o.wiped && !this.wasWiped) this.wipeAt = t;
    if (o.stun && !this.wasStun) this.stunAt = t;
    if (duck && !this.wasDuck) this.duckSide = lean > 0.05 ? 1 : lean < -0.05 ? -1 : this.duckSide;
    const dSpin = o.spin - this.prevSpin, dFlip = o.flip - this.prevFlip;
    const spinning = o.air && Math.abs(dSpin) > 1e-5;
    const flipping = o.air && (Math.abs(dFlip) > 1e-5 || Math.abs(Math.sin(o.flip / 2)) > 0.05);
    if (spinning) this.spinDir = dSpin > 0 ? 1 : -1;
    if (o.air && Math.abs(dFlip) > 1e-5) this.flipDir = dFlip > 0 ? 1 : -1;
    else if (!o.air) this.flipDir = 1;

    // target pose: a weighted mix of key poses
    const T = this.tgt;
    T.fill(0);
    this.wsum = 0;
    const add = this.add;
    let rate = 14;
    if (o.wiped) {
      add(P.wipe, 1); rate = 7;
    } else if (o.air) {
      const ta = t - this.airAt;
      const hop = o.launch === 'hop';
      if (ta < (hop ? 0.07 : 0.11)) { add(P.pop, 1); rate = 30; }
      else if (o.grab && !hop) { add(GRABS[Math.max(1, Math.min(7, o.grabIndex ?? 1))]!, 1); rate = 16; }
      else if (flipping && !hop) add(this.flipDir > 0 ? P.flipBack : P.flipFront, 1);
      else if (spinning) add(P.spin, 1);
      else if (vh < 0 && h < (hop ? 0.5 : 1.3)) add(P.tuck, 1);
      else add(hop ? P.hop : P.ext, 1);
    } else {
      if (duck) { add(P.duck, 1); rate = 18; }
      else if (o.crouch) add(P.carve, 1);
      else add(P.ride, 1);
      const tl = t - this.landAt;
      if (tl < 0.35) add(P.land, 2.5 * (1 - tl / 0.35));
    }
    if (o.stun && !o.wiped) add(P.flail, 0.8);
    for (let i = 0; i < N; i++) T[i] = T[i]! / this.wsum;

    // additive layers
    if (!o.air && !o.wiped) {
      // He faces the toe rail (+X), so the two sides of a turn look different.
      // Toe-side (lean > 0): hips and chest hinge over the toes and the back
      // hand reaches down toward the water. Heel-side (lean < 0): he sits back
      // over his heels, chest up, both arms forward over the toes.
      const toe = lean > 0 ? lean : 0, heel = lean < 0 ? -lean : 0;
      this.inc(HIP, 0.07 * toe - 0.1 * heel);
      this.inc(HIP + 1, -0.05 * toe - 0.07 * heel);
      this.inc(PPITCH, -0.08 * toe + 0.12 * heel);
      this.inc(PITCH, -0.08 * toe + 0.32 * heel);
      this.inc(HEAD, 0.22 * toe - 0.12 * heel);
      this.inc(YAW, 0.1 * heel);
      this.inc(HL, 0.12 * heel); this.inc(HL + 1, -0.06 * toe + 0.12 * heel); this.inc(HL + 2, -0.16 * heel);
      this.inc(HR, -0.2 * toe - 0.36 * heel); this.inc(HR + 1, -0.36 * toe + 0.04 * heel); this.inc(HR + 2, -0.34 * toe - 0.42 * heel);
      // ride bounce
      this.inc(HIP + 1, Math.sin(t * 5.2) * 0.012);
      if (duck) {
        // the back hand trails in the water on the inside of the turn
        const s = this.duckSide;
        T[AWR] = 1; T[AR] = s * 0.46; T[AR + 1] = -0.06; T[AR + 2] = s > 0 ? 0.1 : 0.3;
      }
    } else if (o.air && spinning && !o.grab) {
      // wind the shoulders and the eyes into the spin; both directions read
      this.inc(YAW, this.spinDir * 0.4);
      this.inc(LOOK, this.spinDir * 0.5);
    }
    if (o.stun && !o.wiped) {
      // windmilling arms and a wobble
      const ts = (t - this.stunAt) * 13;
      this.inc(HL, -0.1); this.inc(HL + 1, Math.sin(ts) * 0.32); this.inc(HL + 2, Math.cos(ts) * 0.32);
      this.inc(HR + 1, Math.sin(ts + 2.4) * 0.32); this.inc(HR + 2, Math.cos(ts + 2.4) * 0.32);
      this.inc(ROLL, Math.sin(ts * 0.55) * 0.25);
      this.inc(HIP, Math.sin(ts * 0.55) * 0.05);
    }

    const k = dt ? 1 - Math.exp(-rate * dt) : 1;
    const C = this.cur;
    for (let i = 0; i < N; i++) C[i] = C[i]! + (T[i]! - C[i]!) * k;
    this.arms(o, t, dt, lean, vh, rate, duck);

    // whole-rig motion
    const bank = o.air || o.wiped ? 0 : -lean * (o.crouch || duck ? 0.34 : 0.24);
    this.rig.rotation.z += (bank - this.rig.rotation.z) * (dt ? 1 - Math.exp(-10 * dt) : 1);
    if (o.wiped) {
      const tw = t - this.wipeAt;
      const fall = Math.min(1, tw / 0.9);
      this.pivot.rotation.set(-fall * 2.6 - Math.max(0, tw - 0.9) * 0.4, 0.3 * fall, 0.9 * Math.sin(fall * 2.2));
      this.rig.position.y = -0.85 * fall * fall;
    } else {
      this.pivot.rotation.set(o.air ? o.flip : 0, o.air ? o.spin : 0, 0);
      this.rig.position.y = 0;
    }
    // landing squash: a quick, springy compression
    const tl = t - this.landAt;
    const sq = !o.air && !o.wiped && tl < 0.3 ? Math.sin(Math.PI * (tl / 0.3)) * 0.14 : 0;
    this.body.scale.set(1 + sq * 0.45, 1 - sq, 1 + sq * 0.45);

    this.apply(t);
    this.posePainted(o, t, dt, sq, duck, vh, h);

    // effects
    this.rig.visible = !o.blink || Math.floor(t * 12) % 2 === 0;
    this.strut.visible = o.foil;
    this.flame.visible = o.boost;
    if (o.boost) this.flame.scale.set(1 + Math.sin(t * 31) * 0.1, 1 + Math.sin(t * 37) * 0.1, 1 + Math.sin(t * 40) * 0.18);
    this.ring.visible = o.magnet && (HERO.model || this.cutPose !== 'magnet');   // the magnet picture has its ring
    if (o.magnet) { this.ring.scale.setScalar(1 + Math.sin(t * 8) * 0.1); this.ring.rotation.y = t * 2.5; }
    this.bubble.visible = !!o.shield && !o.wiped;
    if (this.bubble.visible) {
      const w = Math.sin(t * 6) * 0.03;
      this.bubble.scale.set(1 + w, 1 - w, 1 + w);
      this.bubble.rotation.y = -this.pivot.rotation.y;   // the glint stays toward the camera through spins
    }
    // the shadow stays on the water and shrinks with height
    const s = this.root.scale.y || 1;
    const hs = Math.max(0.3, 1 - h * 0.12);
    this.shadow.position.y = 0.02 - h / s;
    this.shadow.scale.set(0.45 * hs, 1, 1.1 * hs);
    this.shadow.visible = !o.wiped;

    this.wasAir = o.air; this.wasWiped = o.wiped; this.wasDuck = duck; this.wasStun = o.stun;
    this.prevSpin = o.spin; this.prevFlip = o.flip; this.prevH = h;
  }

  /**
   * The painted boy: he squats (the picture squashes from the feet) for the duck, the carve, the
   * tuck and grabs, springs on landing, bobs with the ride, keeps facing the camera through spins
   * and shows his side and then his front as the spin turns him. Banks, flips and wipeouts come
   * from the rig and pivot he stands in. View only; allocates nothing.
   */
  private posePainted(o: SurferPose, t: number, _dt: number, sq: number, duck: boolean, vh: number, h: number): void {
    this.cut.visible = !HERO.model;
    this.body.visible = HERO.model;
    if (HERO.model) { this.board.visible = this.deck.visible = true; return; }
    const lean = this.lean;
    let p: HeroPose = 'ride';
    let spin = 0, flip = 0;
    if (o.wiped) p = 'wipeout';
    else if (o.air) {
      const ta = t - this.airAt;
      const hop = o.launch === 'hop';
      const flipping = Math.abs(Math.sin(o.flip / 2)) > 0.05;
      if (ta < (hop ? 0.07 : 0.11)) p = 'pop';
      else if (o.grab && !hop) p = GRAB_POSES[Math.max(1, Math.min(7, o.grabIndex ?? 1)) - 1]!;
      else if (flipping && !hop) { p = this.flipDir > 0 ? 'backflip' : 'frontflip'; flip = o.flip; }
      else if (Math.abs(Math.sin(o.spin)) > 0.02 || Math.abs(Math.cos(o.spin) - 1) > 0.02) {
        p = this.spinDir > 0 ? 'spin' : 'spin-other'; spin = o.spin;
      } else p = hop ? 'hop' : vh < 0 && h < 1.3 ? 'spin-square' : 'air';
    } else if (o.stun) p = 'stumble';
    else if (t - this.landAt < 0.25) p = 'land';
    else if (duck) p = this.duckSide > 0 ? 'duck-toe' : 'duck';
    else if (o.crouch) p = lean < 0 ? 'carve-heel' : 'carve-toe';
    else if (o.foil) p = 'hover';
    else if (o.boost) p = 'rocket';
    else if (o.magnet) p = 'magnet';
    else if (lean > 0.35) p = 'lean-toe';
    else if (lean < -0.35) p = 'lean-heel';
    if (p !== this.cutPose) { this.cutPose = p; this.cutMat.map = this.heroArt.get(p)!; }
    // the riding pictures have no board: the 3D board shows; the air and wipeout pictures carry their own
    const riding = HERO_ART.poses[p].riding;
    this.board.visible = this.deck.visible = riding;
    // a spin turns the picture like a card (mirrored on the far side); a flip turns it about his middle
    const c = Math.cos(spin);
    const sx = (Math.abs(c) < 0.2 ? 0.2 * Math.sign(c || 1) : c);
    const bob = !o.air && !o.wiped ? Math.sin(t * 5.2) * 0.012 : 0;
    this.cut.position.y = CUT_MID + bob;
    // the flip pictures are drawn upside down (half way round): turn them from there
    this.cut.rotation.z = flip ? flip - Math.sign(flip) * Math.PI : 0;
    this.cut.scale.set((1 + sq * 0.45) * sx, 1 - sq, 1);
  }

  /**
   * The arms. The body blends from pose to pose; the wrists do not: each one
   * rides a damped spring toward its place in the pose, so a hand starts late,
   * swings past and settles (the front arm quicker and tighter than the back
   * one, so the two never move as one piece). On top of the pose the target
   * carries the small motions that keep arms alive: a slow two-beat balance
   * sway, a swing against every change of lean, a float as the rider falls
   * and a drag as he rises. View only. Allocates nothing.
   */
  private arms(o: SurferPose, t: number, dt: number, lean: number, vh: number, rate: number, duck: boolean): void {
    const A = ARM_TUNING;
    const T = this.tgt, C = this.cur, hp = this.hp, hv = this.hv;
    const lv = dt > 0 ? Math.max(-A.leanVMax, Math.min(A.leanVMax, (lean - this.prevLean) / dt)) : 0;
    this.leanV += (lv - this.leanV) * (dt ? 1 - Math.exp(-A.leanVRate * dt) : 1);
    this.prevLean = lean;
    this.poleK = dt ? 1 - Math.exp(-A.poleRate * dt) : 1;
    // how free the arms are: quiet in a tuck, off while wiped out (the fall owns them)
    const live = o.wiped ? 0 : o.air ? A.airSway : duck || o.crouch ? A.lowSway : 1;
    const v = this.leanV;
    const fall = o.air && !o.wiped ? Math.max(-A.floatMax, Math.min(A.floatMax, -vh * A.floatPerVh)) : 0;
    const open = fall > 0 ? fall * A.floatSpread : 0;
    for (let side = 0; side < 2; side++) {
      const h = side === 0 ? HL : HR;
      const anchored = C[side === 0 ? AWL : AWR]! > 0.5;      // a hand on a rail goes where the rail is
      const ph = side === 0 ? 0 : 2.1;
      const amp = live * (side === 0 ? 1 : A.backArm) * (anchored ? 0 : 1);
      // balance sway: two beats that never line up
      const ox = amp * (A.sway * 0.6 * Math.sin(t * 1.3 + ph + 0.4) + A.sway * 0.35 * Math.sin(t * 2.7 + ph))
        - live * A.leanSwing * v + (side === 0 ? -open : open);
      const oy = amp * (A.sway * Math.sin(t * 1.7 + ph) + A.sway * 0.5 * Math.sin(t * 3.1 + ph + 1.2))
        + live * A.leanLift * v * (side === 0 ? 1 : -1) + (anchored ? 0 : fall);
      const oz = amp * (A.sway * 0.7 * Math.sin(t * 1.1 + ph + 2.0)) - live * A.leanReach * Math.abs(v) * (side === 0 ? 1 : -0.6);
      const w = (side === 0 ? A.freqFront : A.freqBack) * (rate / 14) * (o.stun ? A.stunFreq : 1);
      const z = side === 0 ? A.dampFront : A.dampBack;
      for (let i = 0; i < 3; i++) {
        const target = T[h + i]! + (i === 0 ? ox : i === 1 ? oy : oz);
        const j = side * 3 + i;
        if (dt <= 0) { hp[j] = target; hv[j] = 0; }
        else {
          // semi-implicit steps of at most 1/120 s: stable at every frame rate
          const n = Math.max(1, Math.ceil(dt * 120));
          const hh = dt / n;
          for (let q = 0; q < n; q++) {
            hv[j] = hv[j]! + (w * w * (target - hp[j]!) - 2 * z * w * hv[j]!) * hh;
            hp[j] = hp[j]! + hv[j]! * hh;
          }
        }
        C[h + i] = hp[j]!;
      }
    }
  }

  /** Place pelvis, torso, head and the IK limbs from the current pose vector. */
  private apply(t: number): void {
    const C = this.cur;
    this.pelvis.position.set(C[HIP]!, C[HIP + 1]!, C[HIP + 2]!);
    const pyaw = C[PYAW]!;
    this.pelvis.rotation.set(C[PPITCH]!, pyaw, C[PROLL]!);
    this.torso.rotation.set(C[PITCH]!, C[YAW]!, C[ROLL]!);
    // the head keeps its heading in the board's frame (looking down the line) whatever the body does
    this.head.rotation.set(C[HEAD]! + Math.sin(t * 2.1) * 0.02, C[LOOK]! - pyaw - C[YAW]!, 0);
    this.pelvis.updateMatrix();
    this.torso.updateMatrix();
    const pm = this.pelvis.matrix;
    const tm = this.m.multiplyMatrices(pm, this.torso.matrix);
    const kn = C[KNEE]!;

    // legs: hip joint (pelvis frame) to ankle (board frame). Knees point over
    // the toes (pelvis -Z); the back knee also tucks in toward the front one.
    for (let side = -1; side <= 1; side += 2) {
      const f = side < 0 ? FL : FR;
      this.a.set(side * HIP_X, HIP_Y, 0).applyMatrix4(pm);
      this.b.set(C[f]!, C[f + 1]!, C[f + 2]!);
      // the back knee also aims up a little so a deep crouch never drives it into the deck
      this.pole.set(side < 0 ? -0.15 : -kn, side < 0 ? 0.15 : 0.55, -1).transformDirection(pm);
      this.ik(this.a, this.b, THIGH, SHIN, side < 0 ? this.thighL : this.thighR, side < 0 ? this.shinL : this.shinR);
      const deep = KNEE_MIN_Y + 0.08 - this.e.y;
      if (deep > 0) {
        // deep crouch: swing the knee up rather than through the deck (continuous in how deep it went)
        this.pole.set(side < 0 ? -0.15 : -kn, (side < 0 ? 0.15 : 0.55) + deep * 14, -1).transformDirection(pm);
        this.ik(this.a, this.b, THIGH, SHIN, side < 0 ? this.thighL : this.thighR, side < 0 ? this.shinL : this.shinR);
      }
      const foot = side < 0 ? this.footL : this.footR;
      foot.position.copy(this.b);
      // feet across the stringer: the front foot angled a little toward the nose
      foot.rotation.y = pyaw * 0.8 + (side < 0 ? -0.3 : -0.62);
    }
    // arms: shoulder (torso frame) to wrist; the wrist is pulled to its anchor by
    // the anchor weight; elbows bend down and back in the torso's frame
    for (let side = -1; side <= 1; side += 2) {
      const hI = side < 0 ? HL : HR, wI = side < 0 ? AWL : AWR, aI = side < 0 ? AL : AR;
      this.a.set(side * SH_X, SH_Y, 0).applyMatrix4(tm);
      this.b.set(C[hI]!, C[hI + 1]!, C[hI + 2]!).applyMatrix4(tm);
      const w = Math.max(0, Math.min(1, C[wI]!));
      if (w > 0) this.b.lerp(this.c.set(C[aI]!, C[aI + 1]!, C[aI + 2]!), w);
      // the elbow hangs down and back under a low hand and swings out and up as the hand rises
      // above the shoulder; its direction is eased, so it never snaps as a hand crosses the body
      const up = Math.max(0, Math.min(1, (C[hI + 1]! - SH_Y + 0.3) / 0.55));
      const ps = side < 0 ? this.poleL : this.poleR;
      ps.lerp(this.c.set(side * (0.55 + 0.4 * up), -0.6 + 0.8 * up, 0.45 + 0.3 * up), this.poleK);
      this.pole.copy(ps).transformDirection(tm);
      this.ik(this.a, this.b, UPPER, FORE, side < 0 ? this.upperL : this.upperR, side < 0 ? this.foreL : this.foreR);
    }
  }

  /**
   * Two-bone IK from root a to target b (both in the body frame) with the bend
   * toward this.pole. Places limb meshes built along +Y. If the target is out
   * of reach the second bone stretches (up to 25%) so hands and feet stay put.
   */
  private ik(a: THREE.Vector3, b: THREE.Vector3, l1: number, l2: number, m1: THREE.Object3D, m2: THREE.Object3D): void {
    const dir = this.d.subVectors(b, a);
    let dist = dir.length();
    if (dist < 1e-5) { dir.set(0, -1, 0); dist = 1e-5; } else dir.divideScalar(dist);
    const reach = Math.max(Math.abs(l1 - l2) + 1e-3, Math.min(dist, l1 + l2 - 1e-3));
    const along = (l1 * l1 - l2 * l2 + reach * reach) / (2 * reach);
    const up = Math.sqrt(Math.max(0, l1 * l1 - along * along));
    const p = this.pole;
    p.addScaledVector(dir, -p.dot(dir));
    if (p.lengthSq() < 1e-8) p.set(0, 0, -1).addScaledVector(dir, -dir.z);
    p.normalize();
    const knee = this.e.copy(a).addScaledVector(dir, along).addScaledVector(p, up);
    m1.position.copy(a);
    m1.quaternion.setFromUnitVectors(UP, this.c.subVectors(knee, a).normalize());
    m2.position.copy(knee);
    const seg = this.c.subVectors(b, knee);
    const len = seg.length();
    m2.quaternion.setFromUnitVectors(UP, seg.divideScalar(len || 1));
    m2.scale.y = Math.min(1.25, Math.max(0.5, len / l2));
  }
}
