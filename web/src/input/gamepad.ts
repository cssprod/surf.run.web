// Gamepad (standard mapping), pure: left stick steers (analog), d-pad steers
// (on/off, assisted), A jumps, B or a trigger crouches, Start pauses.
import { INPUT_DEFAULTS } from './defaults';

export interface PadButtonLike { pressed: boolean; value: number }
export interface GamepadLike { connected?: boolean; axes: ArrayLike<number>; buttons: ArrayLike<PadButtonLike> }

export interface PadState {
  connected: boolean;
  /** analog stick, dead zone removed, -1 to 1 */
  stick: number;
  /** d-pad, -1, 0 or 1 */
  dpad: number;
  jump: boolean;
  crouch: boolean;
  start: boolean;
}

export const PAD = { a: 0, b: 1, lt: 6, rt: 7, start: 9, left: 14, right: 15 } as const;

export function newPadState(): PadState {
  return { connected: false, stick: 0, dpad: 0, jump: false, crouch: false, start: false };
}

const btn = (p: GamepadLike, i: number, trig: number): boolean => {
  const b = p.buttons[i];
  return !!b && (b.pressed || b.value >= trig);
};

/** Read the first connected pad into `out` (no allocation). */
export function readPads(
  pads: ArrayLike<GamepadLike | null> | null | undefined, out: PadState, d: typeof INPUT_DEFAULTS = INPUT_DEFAULTS,
): PadState {
  out.connected = false; out.stick = 0; out.dpad = 0; out.jump = false; out.crouch = false; out.start = false;
  if (!pads) return out;
  for (let i = 0; i < pads.length; i++) {
    const p = pads[i];
    if (!p || p.connected === false) continue;
    out.connected = true;
    const ax = p.axes[0] ?? 0;
    const a = Math.abs(ax);
    out.stick = a <= d.padDead ? 0 : Math.sign(ax) * Math.min(1, (a - d.padDead) / (1 - d.padDead));
    out.dpad = (btn(p, PAD.right, d.padTrigger) ? 1 : 0) - (btn(p, PAD.left, d.padTrigger) ? 1 : 0);
    out.jump = btn(p, PAD.a, d.padTrigger);
    out.crouch = btn(p, PAD.b, d.padTrigger) || btn(p, PAD.lt, d.padTrigger) || btn(p, PAD.rt, d.padTrigger);
    out.start = btn(p, PAD.start, d.padTrigger);
    return out;
  }
  return out;
}
