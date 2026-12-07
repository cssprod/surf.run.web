// Cross-section of the channel the game is drawn in.
//
// The sim knows only an angle `theta` (0 at the trough, `lip` at the launch
// edge) on a wall of radius R. Here that wall is unrolled into the shape of
// the reference art: nearly flat water that curls up into a breaking wave on
// the right. The curve keeps arc length (R * theta metres from the trough),
// so hit widths and item spacing on screen are the sim's own. A smaller wave
// on the left is scenery and cannot be ridden.
const DEG = Math.PI / 180;
const N = 96;
/** slope of the face at the lip */
const PHI_LIP = 92 * DEG;
/** how late the wall starts to rise: larger is a flatter floor */
const POWER = 1.8;
/** crest that curls over beyond the lip, as a fraction of the rideable width */
export const CURL = 0.28;
const PHI_CURL = 205 * DEG;
/** the scenery wave on the left: size relative to the right one, and the flat gap before it */
export const LEFT_SCALE = 0.95;
export const LEFT_GAP = 0.03;

const phiAt = (t: number): number =>
  t <= 1 ? PHI_LIP * Math.pow(Math.max(0, t), POWER) : PHI_LIP + ((t - 1) / CURL) * (PHI_CURL - PHI_LIP);

// x, y for t in [0, 1 + CURL], for a wall whose rideable width is 1.
const STEPS = Math.round(N * (1 + CURL));
const X = new Float32Array(STEPS + 1);
const Y = new Float32Array(STEPS + 1);
for (let i = 1; i <= STEPS; i++) {
  const tm = (i - 0.5) / N;
  X[i] = X[i - 1]! + Math.cos(phiAt(tm)) / N;
  Y[i] = Y[i - 1]! + Math.sin(phiAt(tm)) / N;
}
/** Point on the unit cross-section; t = theta / lip, up to 1 + CURL. */
export function unit(t: number, out: Placed = { x: 0, y: 0, phi: 0 }): Placed {
  const f = Math.min(STEPS, Math.max(0, t * N));
  const i = Math.min(STEPS - 1, Math.floor(f));
  const k = f - i;
  out.x = X[i]! + (X[i + 1]! - X[i]!) * k;
  out.y = Y[i]! + (Y[i + 1]! - Y[i]!) * k;
  out.phi = phiAt(t);
  return out;
}
/** scratch for place(), which runs for every item every frame */
const scratch: Placed = { x: 0, y: 0, phi: 0 };
/** height of the lip above the trough, for a rideable width of 1 */
export const LIP_Y = Y[N]!;
export const LIP_X = X[N]!;

/** rideable width in metres: the sim's arc length from trough to lip */
export const widthOf = (R: number, lipDeg: number): number => R * lipDeg * DEG;

export interface Placed { x: number; y: number; /** tilt of the surface here; rotate +Y by this about Z to get its normal */ phi: number }
const AIR_X = -0.42;
const AIR_Y = 0.91;
/**
 * World position for something at `thetaDeg` on the wall, `off` metres off
 * the water. On the water the offset is along the surface normal; in the air
 * (`air` true) it goes up and a little into the channel, which is how a
 * launch off the lip reads in this layout.
 */
export function place(thetaDeg: number, off: number, R: number, lipDeg: number, air = false, out: Placed = { x: 0, y: 0, phi: 0 }): Placed {
  const L = widthOf(R, lipDeg);
  const u = unit(thetaDeg / lipDeg, scratch);
  out.phi = u.phi;
  if (air) {
    out.x = u.x * L + off * AIR_X;
    out.y = u.y * L + off * AIR_Y;
  } else {
    out.x = u.x * L - off * Math.sin(u.phi);
    out.y = u.y * L + off * Math.cos(u.phi);
  }
  return out;
}
