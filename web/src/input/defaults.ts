// Input-feel numbers (not sim tuning: the sim only ever sees {steer, jump,
// crouch, revive, spin, flip, grab}, handoff/sim-spec.md section 2). Every number of the input
// layer lives here, in one object, so the settings screen and the tuning panel
// can find them. Sources: docs/ART_DIRECTION.md "Controls".

export const INPUT_DEFAULTS = {
  // ---- touch steering (fractions of the play area's width)
  /** no steer within this distance of the middle */
  touchDead: 0.04,
  /** steer just outside the dead zone (analog touch) */
  touchMin: 0.3,
  /** distance from the middle that gives full steer, at sensitivity 1 */
  touchFull: 0.3,
  /** smoothing time constant for small analog changes (ms) */
  touchSmoothMs: 50,
  /** a change of this much steer (or more) is taken at once: fast turns stay snappy */
  touchSnap: 0.5,

  // ---- the steering zone: the play area beside the power pad
  /** kept clear between the pad and the zone (CSS pixels) */
  steerZoneGapPx: 8,
  /** the zone's width times this is the width the steer fractions above are taken of (never more than the play area) */
  steerZoneSpan: 1.4,

  // ---- Sticks scheme (sticks.ts; CSS pixels, ms): a floating steer stick and a trick stick, no buttons
  /** no steer or trick within this distance of where the thumb landed */
  stickDeadPx: 10,
  /** sideways drag beyond the dead zone for full steer, at sensitivity 1 */
  stickSteerPx: 70,
  /** upward travel of a held trick thumb that jumps at once (a flick up) */
  stickFlickPx: 30,
  /** the trick thumb held still this long in a big air grabs */
  stickGrabMs: 120,

  // ---- the power pad (CSS pixels): hold = crouch and charge, swipe up = jump
  /** upward travel from the lowest point of the press that makes the jump */
  padSwipePx: 26,

  // ---- air gestures on the steering finger (big airs only; CSS pixels, degrees, ms)
  /** a sample is taken into the drawn path once the finger has moved this far from the last one */
  gestureStepPx: 7,
  /** turning of the drawn path that starts a spin ... */
  spinStartDeg: 160,
  /** ... with at least this much path drawn */
  spinMinPx: 70,
  /** turns wanted = floor((drawn degrees + spinSlackDeg) / 360), at least 1: 270 degrees counts as a circle */
  spinSlackDeg: 90,
  /** a direction change sharper than this between two samples is a zigzag (steering), not a curve */
  spinMaxStepDeg: 120,
  /** a quick sideways flick is a spin that way: this far ... */
  spinFlickPx: 44,
  /** ... within this long (ms), mostly sideways (|dx| >= flipRatio * |dy|). Another flick the same way adds a turn */
  spinFlickMs: 160,
  /** a push away from where the finger was when the air began, vertical ... */
  flipPx: 44,
  /** ... mostly vertical (|dy| >= flipRatio * |dx|) ... */
  flipRatio: 1.4,
  /** ... held this long, while the path has turned less than flipMaxTurnDeg, is a flip */
  flipHoldMs: 60,
  /** a push that began up to this long before the launch counts from where the finger was then */
  flipLeadMs: 140,
  flipMaxTurnDeg: 100,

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
  /** left stick pushed up or down this far in the air is a flip */
  padFlipAxis: 0.6,

  // ---- hold-line assist
  /** metres above the latched line before the assist eases one steer step (0.05) */
  holdBand: 0.05,
  /** after a release the line follows the rider while it still moves sideways faster than this (m/s); the
   * outward creep of the rounded-up holdSteer is at most 0.05 x steerSpeed = 0.75 m/s, so this sits above it */
  holdCoast: 1,

  // ---- option defaults (Settings)
  steering: 'sticks' as Steering,
  analogTouch: true,
  /** touch sensitivity: full steer at touchFull / sensitivity (0.5 to 2) */
  sensitivity: 1,
  holdAssist: true,
  /** tilt sensitivity: full steer at tiltFullDeg / tiltSensitivity, kept within 8 to 24 degrees */
  tiltSensitivity: 1,
  invertTilt: false,
  /** in Tilt, a touch on the left half is CROUCH and on the right half JUMP */
  tiltHalves: true,
};

/** sticks: two thumb sticks and no buttons (the default); touch: hold a side + the power pad; tilt */
export type Steering = 'sticks' | 'touch' | 'tilt';

export interface InputOptions {
  steering: Steering;
  analogTouch: boolean;
  sensitivity: number;
  holdAssist: boolean;
  tiltSensitivity: number;
  tiltDeadDeg: number;
  invertTilt: boolean;
  tiltHalves: boolean;
}

export function defaultOptions(): InputOptions {
  const d = INPUT_DEFAULTS;
  return {
    steering: d.steering, analogTouch: d.analogTouch, sensitivity: d.sensitivity, holdAssist: d.holdAssist,
    tiltSensitivity: d.tiltSensitivity, tiltDeadDeg: d.tiltDeadDeg, invertTilt: d.invertTilt,
    tiltHalves: d.tiltHalves,
  };
}

export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
