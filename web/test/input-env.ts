// Test doubles for the input layer: a window, a play area and buttons built on
// Node's EventTarget, a manual clock, and synthetic pointer / key events.
import { Controls } from '../src/input/index';
import type { InputEnv } from '../src/input/index';

export interface FakePad { connected: boolean; axes: number[]; buttons: { pressed: boolean; value: number }[] }

export function fakePad(): FakePad {
  return { connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
}

export class FakeWin extends EventTarget {
  DeviceOrientationEvent?: unknown = function DeviceOrientationEvent() {};
  screen = { orientation: { angle: 0 } };
  pads: (FakePad | null)[] = [];
  navigator = { getGamepads: (): (FakePad | null)[] => this.pads };
}

export class FakeEl extends EventTarget {
  constructor(public left = 0, public width = 400) { super(); }
  getBoundingClientRect(): { left: number; width: number } { return { left: this.left, width: this.width }; }
}

export function ev(type: string, props: Record<string, unknown>): Event {
  const e = new Event(type, { cancelable: true });
  for (const [k, v] of Object.entries(props)) Object.defineProperty(e, k, { value: v });
  return e;
}

export const pdown = (t: EventTarget, id: number, x: number, y = 300, pointerType = 'touch'): boolean =>
  t.dispatchEvent(ev('pointerdown', { pointerId: id, clientX: x, clientY: y, pointerType, button: 0 }));
export const pmove = (w: EventTarget, id: number, x: number, y = 300): boolean =>
  w.dispatchEvent(ev('pointermove', { pointerId: id, clientX: x, clientY: y, pointerType: 'touch' }));
export const pup = (w: EventTarget, id: number): boolean =>
  w.dispatchEvent(ev('pointerup', { pointerId: id, pointerType: 'touch' }));
export const kdown = (w: EventTarget, code: string): boolean => w.dispatchEvent(ev('keydown', { code, repeat: false }));
export const kup = (w: EventTarget, code: string): boolean => w.dispatchEvent(ev('keyup', { code }));
export const orient = (w: EventTarget, beta: number | null, gamma: number | null): boolean =>
  w.dispatchEvent(ev('deviceorientation', { beta, gamma, alpha: 0 }));

export interface Rig {
  c: Controls; win: FakeWin; area: FakeEl; clock: { t: number };
  /** the power pad and the grab button */
  pad: FakeEl; grab: FakeEl;
  /** advance the clock by ms and sample once */
  tick(ms?: number): ReturnType<Controls['sample']>;
}

/** Controls on a fake page, 400 px wide; `steering` 'touch' (the power-pad scheme) unless asked for 'sticks'. */
export function rig(steering: 'touch' | 'sticks' = 'touch'): Rig {
  const win = new FakeWin();
  const clock = { t: 1000 };
  const env: InputEnv = { win: win as unknown as InputEnv['win'], now: () => clock.t };
  const c = new Controls(env);
  c.setOptions({ steering });
  const area = new FakeEl(0, 400);
  c.attach(area as never);
  const pad = new FakeEl(), grab = new FakeEl();
  c.bindButtons({ pad: [pad], grab: [grab] });
  return {
    c, win, area, clock, pad, grab,
    tick(ms = 1000 / 60) { clock.t += ms; return c.sample(); },
  };
}

export function inRange(i: { steer: number; jump: boolean; crouch: boolean; revive: boolean; spin: number; flip: number; grab: boolean }): boolean {
  return Number.isFinite(i.steer) && i.steer >= -1 && i.steer <= 1 &&
    typeof i.jump === 'boolean' && typeof i.crouch === 'boolean' && typeof i.revive === 'boolean' &&
    (i.spin === -1 || i.spin === 0 || i.spin === 1) && (i.flip === -1 || i.flip === 0 || i.flip === 1) && typeof i.grab === 'boolean';
}
