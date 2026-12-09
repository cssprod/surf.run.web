// Input-feel numbers (not sim tuning: the sim only ever sees {steer, jump,
// crouch, revive}, handoff/sim-spec.md section 2). Every number of the input
// layer lives here, in one object, so the settings screen and the tuning panel
// can find them. Sources: docs/ART_DIRECTION.md "Controls".

export const INPUT_DEFAULTS = {
  // ---- touch steering (fractions of the play area's width)
  /** no steer within this distance of the middle */
  touchDead: 0.04,
  /** steer just outside the dead zone (analog touch) */
  touchMin: 0.4,
  /** distance from the middle that gives full steer, at sensitivity 1 */
  touchFull: 0.3,
  /** smoothing time constant for small analog changes (ms) */
  touchSmoothMs: 50,
  /** a change of this much steer (or more) is taken at once: fast turns stay snappy */
  touchSnap: 0.5,

  // ---- flick on the steering touch (CSS pixels, ms)
  /** vertical travel that makes a flick */
  flickPx: 36,
  /** ... within this time */
  flickMs: 160,
  /** vertical travel must be at least this many times the horizontal travel */
  flickRatio: 1.5,

  // ---- tilt (degrees, ms)
  tiltDeadDeg: 2,
  /** tilt for full steer at tiltSensitivity 1 */
  tiltFullDeg: 16,
  /** the settings range of the full-steer angle */
  tiltFullMinDeg: 8,
  tiltFullMaxDeg: 24,
  tiltSmoothMs: 45,
  /** no reading within this time after the start: fall back to Touch */
  tiltTimeoutMs: 1500,
  /** readings stop for this long while active: report 'lost' */
  tiltStaleMs: 1500,

  // ---- gamepad
  padDead: 0.15,
  /** analog trigger value that counts as pressed */
  padTrigger: 0.5,

  // ---- hold-line assist
  /** metres above the latched line before the assist eases one steer step (0.05) */
  holdBand: 0.05,
  /** after a release the line follows the rider while it still moves sideways faster than this (m/s); the
   * outward creep of the rounded-up holdSteer is at most 0.05 x steerSpeed = 0.75 m/s, so this sits above it */
  holdCoast: 1,

  // ---- option defaults (Settings)
  steering: 'touch' as Steering,
  analogTouch: true,
  /** touch sensitivity: full steer at touchFull / sensitivity (0.5 to 2) */
  sensitivity: 1,
  holdAssist: true,
  /** tilt sensitivity: full steer at tiltFullDeg / tiltSensitivity, kept within 8 to 24 degrees */
  tiltSensitivity: 1,
  invertTilt: false,
  /** in Tilt, a touch on the left half is CROUCH and on the right half JUMP */
  tiltHalves: true,
  crouchToggle: false,
};

export type Steering = 'touch' | 'tilt';

export interface InputOptions {
  steering: Steering;
  analogTouch: boolean;
  sensitivity: number;
  holdAssist: boolean;
  tiltSensitivity: number;
  tiltDeadDeg: number;
  invertTilt: boolean;
  tiltHalves: boolean;
  crouchToggle: boolean;
}

export function defaultOptions(): InputOptions {
  const d = INPUT_DEFAULTS;
  return {
    steering: d.steering, analogTouch: d.analogTouch, sensitivity: d.sensitivity, holdAssist: d.holdAssist,
    tiltSensitivity: d.tiltSensitivity, tiltDeadDeg: d.tiltDeadDeg, invertTilt: d.invertTilt,
    tiltHalves: d.tiltHalves, crouchToggle: d.crouchToggle,
  };
}

export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
