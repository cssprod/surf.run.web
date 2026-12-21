import { describe, expect, it } from 'vitest';
import { DEFAULT_TUNING as T } from '@sim/types';
import { holdSteer, lateralStep, loopX, halfWidth } from '@sim/lateral';
import { HoldAssist } from '../src/input/assist';
import { fakePad, inRange, kdown, kup, pdown, pmove, pup, rig } from './input-env';
import type { Rig } from './input-env';
import { readPads, newPadState } from '../src/input/gamepad';

const q = (s: number): number => Math.round(Math.max(-1, Math.min(1, s)) * 20) / 20 || 0; // the shell's quantize

/** Ride `ticks` ticks with the rig's controls driving a lateral-only rider. */
function ride(r: Rig, o: { x: number; vx: number }, ticks: number, k = 0): number[] {
  const xs: number[] = [];
  for (let i = 0; i < ticks; i++) {
    r.c.setRider('ride', o.x, k);
    const inp = r.tick();
    lateralStep(o, q(inp.steer), inp.crouch, false, k, 0, T);
    xs.push(o.x);
  }
  return xs;
}

describe('HoldAssist (pure)', () => {
  it('held: passes the direction; released on a wall: holdSteer for the spot', () => {
    const a = new HoldAssist();
    expect(a.update(1, 'ride', 10, 0, T)).toBe(1);
    expect(a.update(0, 'ride', 10, 0, T)).toBe(holdSteer(10, 0, T));
    expect(holdSteer(10, 0, T)).toBeGreaterThan(0);
    expect(a.update(-1, 'ride', -12, 0, T)).toBe(-1);
    expect(a.update(0, 'ride', -12, 0, T)).toBe(holdSteer(-12, 0, T));
    expect(holdSteer(-12, 0, T)).toBeLessThan(0);
  });
  it('released on the floor, in the air, wiped, or off: nothing', () => {
    const a = new HoldAssist();
    a.update(1, 'ride', 3, 0, T);
    expect(a.update(0, 'ride', 3, 0, T)).toBe(0);
    a.update(1, 'air', 12, 0, T);
    expect(a.update(0, 'air', 12, 0, T)).toBe(0);
    a.update(1, 'ride', 12, 0, T);
    expect(a.update(0, 'ride', 12, 0, T, false)).toBe(0);
    a.update(1, 'ride', 12, 0, T);
    expect(a.update(0, 'wiped', 12, 0, T)).toBe(0);
  });
  it('off inside a tube (k = 1); on in the lead-in with the blended slope', () => {
    const a = new HoldAssist();
    a.update(1, 'ride', 12, 1, T);
    expect(a.update(0, 'ride', 12, 1, T)).toBe(0);
    a.update(1, 'ride', 12, 0.5, T);
    expect(a.update(0, 'ride', 12, 0.5, T)).toBe(holdSteer(12, 0.5, T));
  });
  it('outputs stay on the 0.05 grid and in range', () => {
    const a = new HoldAssist();
    for (let x = -17; x <= 17; x += 0.37) {
      a.update(x < 0 ? -1 : 1, 'ride', x, 0, T);
      const s = a.update(0, 'ride', x, 0, T);
      expect(Math.abs(s)).toBeLessThanOrEqual(1);
      expect(Math.abs(s * 20 - Math.round(s * 20))).toBeLessThan(1e-9);
    }
  });
});

describe('Controls: hold-line assist (keyboard)', () => {
  it('letting go on a wall keeps the line; without the assist the rider slides down', () => {
    for (const side of [1, -1]) {
      const r = rig();
      const o = { x: 0, vx: 0 };
      kdown(r.win, side > 0 ? 'KeyD' : 'KeyA');
      // climb until 11 m out on the wall
      let n = 0;
      while (Math.abs(o.x) < 11 && n++ < 300) ride(r, o, 1);
      kup(r.win, side > 0 ? 'KeyD' : 'KeyA');
      const line = o.x;
      const xs = ride(r, o, 180); // 3 s hands off
      // the rider coasts on its sideways speed for a moment (steerRate), then holds where the coast ends
      const settled = xs[30]!;
      expect(Math.abs(settled - line)).toBeLessThan(1.5);
      for (const x of xs.slice(30)) expect(Math.abs(x - settled)).toBeLessThan(0.3);
      expect(r.c.state.holding).toBe(true);

      const r2 = rig();
      r2.c.setOptions({ holdAssist: false });
      const o2 = { x: line, vx: 0 };
      kdown(r2.win, 'KeyD'); ride(r2, o2, 1); kup(r2.win, 'KeyD');
      ride(r2, o2, 180);
      expect(Math.abs(o2.x)).toBeLessThan(T.floorHalf + 0.5);
    }
  });

  it('steering toward the floor comes down, steering outward climbs, and a new release holds the new line', () => {
    const r = rig();
    const o = { x: 12, vx: 0 };
    kdown(r.win, 'KeyD'); ride(r, o, 1); kup(r.win, 'KeyD');
    ride(r, o, 60);
    const held = o.x;
    kdown(r.win, 'KeyA');
    ride(r, o, 12);
    kup(r.win, 'KeyA');
    expect(o.x).toBeLessThan(held - 1);
    const xs = ride(r, o, 120);
    const settled = xs[40]!;
    expect(settled).toBeGreaterThan(T.floorHalf);
    expect(settled).toBeLessThan(held - 1);
    for (const x of xs.slice(40)) expect(Math.abs(x - settled)).toBeLessThan(0.3);
    kdown(r.win, 'KeyD');
    const before = o.x;
    ride(r, o, 12);
    kup(r.win, 'KeyD');
    expect(o.x).toBeGreaterThan(before + 1);
  });

  it('inside a tube on/off steering is full steer and loops; letting go sends nothing', () => {
    const r = rig();
    const o = { x: 0, vx: 0 };
    r.c.setRider('ride', 0, 1);
    kdown(r.win, 'ArrowRight');
    const W = halfWidth(T);
    for (let i = 0; i < 60; i++) {
      r.c.setRider('ride', o.x, 1);
      const inp = r.tick();
      expect(inp.steer).toBe(1);
      lateralStep(o, inp.steer, false, false, 1, 0, T);
      if (o.x > W) o.x -= 2 * W;
    }
    expect(o.x).toBeCloseTo(loopX(0, 1, false, 60, T), 9);
    kup(r.win, 'ArrowRight');
    r.c.setRider('ride', o.x, 1);
    expect(r.tick().steer).toBe(0);
  });

  it('the d-pad is assisted, the analog stick is not', () => {
    const r = rig();
    const pad = fakePad();
    r.win.pads = [pad];
    const o = { x: 11, vx: 0 };
    pad.buttons[15]!.pressed = true;
    ride(r, o, 1);
    pad.buttons[15]!.pressed = false;
    r.c.setRider('ride', o.x, 0);
    expect(r.tick().steer).toBe(holdSteer(o.x, 0, T));

    const r2 = rig();
    const pad2 = fakePad();
    r2.win.pads = [pad2];
    pad2.axes[0] = 0.9;
    r2.c.setRider('ride', 11, 0);
    expect(r2.tick().steer).toBeGreaterThan(0.85);
    pad2.axes[0] = 0;
    r2.c.setRider('ride', 11, 0);
    expect(r2.tick().steer).toBe(0);
  });

  it('analog touch is not assisted; touch with analog off is', () => {
    const r = rig();
    r.c.setRider('ride', 11, 0);
    pdown(r.area, 1, 390);
    r.tick();
    pup(r.win, 1);
    expect(r.tick().steer).toBe(0);
    r.c.setOptions({ analogTouch: false });
    pdown(r.area, 2, 390);
    pmove(r.win, 2, 510);
    r.tick();
    pup(r.win, 2);
    expect(r.tick().steer).toBe(holdSteer(11, 0, T));
  });

  it('the assist uses the run tuning (board turn changes steerSpeed)', () => {
    const r = rig();
    const fast = { ...T, steerSpeed: T.steerSpeed * 1.5 };
    r.c.setTuning(fast);
    kdown(r.win, 'KeyD'); r.c.setRider('ride', 11, 0); r.tick(); kup(r.win, 'KeyD');
    expect(r.tick().steer).toBe(holdSteer(11, 0, fast));
  });
});

describe('hold crouch to charge, jump releases it (keys and pad)', () => {
  it('keyboard: S held = crouch; Space while S is held lets crouch go until S is released', () => {
    const r = rig();
    kdown(r.win, 'KeyS');
    expect(r.tick().crouch).toBe(true);
    kdown(r.win, 'Space');
    let i = r.tick();
    expect([i.crouch, i.jump]).toEqual([false, true]);
    kup(r.win, 'Space');
    i = r.tick();
    expect(i.crouch).toBe(false); // still cut: S has not been released
    kup(r.win, 'KeyS');
    r.tick();
    kdown(r.win, 'KeyS');
    expect(r.tick().crouch).toBe(true);
  });
  it('keyboard: a Space tap shorter than a frame still jumps, once', () => {
    const r = rig();
    r.tick();
    kdown(r.win, 'Space');
    kup(r.win, 'Space');
    expect(r.tick().jump).toBe(true);
    expect(r.tick().jump).toBe(false);
  });
  it('gamepad: B held, then A: crouch let go on the press', () => {
    const r = rig();
    const pad = fakePad();
    r.win.pads = [pad];
    pad.buttons[1]!.pressed = true;
    expect(r.tick().crouch).toBe(true);
    pad.buttons[0]!.pressed = true;
    const i = r.tick();
    expect([i.crouch, i.jump]).toEqual([false, true]);
  });
});

describe('air tricks from keys and pad', () => {
  it('Q / E spin only in the air; W / S flip only when pressed in the air; F grabs in the air', () => {
    const r = rig();
    r.c.setRider('ride', 0, 0);
    kdown(r.win, 'KeyQ');
    expect(r.tick().spin).toBe(0);
    r.c.setRider('air', 0, 0);
    r.c.setAir('ramp', 0, 0);
    expect(r.tick().spin).toBe(1);
    kdown(r.win, 'KeyE');
    expect(r.tick().spin).toBe(-1); // newest wins
    kup(r.win, 'KeyE'); kup(r.win, 'KeyQ');
    expect(r.tick().spin).toBe(0);
    kdown(r.win, 'KeyF');
    expect(r.tick().grab).toBe(true);
    kup(r.win, 'KeyF');
    // S held from the ground into the air: no flip; pressed in the air: backflip
    r.c.setRider('ride', 0, 0);
    kdown(r.win, 'KeyS'); r.tick();
    r.c.setRider('air', 0, 0);
    expect(r.tick().flip).toBe(0);
    kup(r.win, 'KeyS'); r.tick();
    kdown(r.win, 'KeyS');
    expect(r.tick().flip).toBe(1);
    kup(r.win, 'KeyS');
    expect(r.tick().flip).toBe(0);
    kdown(r.win, 'ArrowUp');
    expect(r.tick().flip).toBe(-1);
    r.c.setRider('ride', 0, 0);
    expect(r.tick().flip).toBe(0);
  });
  it('gamepad: LB / RB spin, stick up / down flip when pushed in the air, X and RT grab', () => {
    const r = rig();
    const pad = fakePad();
    r.win.pads = [pad];
    r.c.setRider('air', 0, 0);
    r.c.setAir('lip', 0, 0);
    pad.buttons[4]!.pressed = true;
    expect(r.tick().spin).toBe(1);
    pad.buttons[4]!.pressed = false;
    pad.buttons[5]!.pressed = true;
    expect(r.tick().spin).toBe(-1);
    pad.buttons[5]!.pressed = false;
    pad.axes[1] = -0.9;
    expect(r.tick().flip).toBe(-1);
    pad.axes[1] = 0.9;
    expect(r.tick().flip).toBe(1);
    pad.axes[1] = 0;
    pad.buttons[2]!.pressed = true;
    expect(r.tick().grab).toBe(true);
    pad.buttons[2]!.pressed = false;
    pad.buttons[7]!.value = 0.9;
    const i = r.tick();
    expect([i.grab, i.crouch]).toEqual([true, false]);
  });
});

describe('every source yields {steer, jump, crouch} in range', () => {
  it('keyboard mapping', () => {
    const r = rig();
    const cases: [string, Partial<{ steer: number; jump: boolean; crouch: boolean }>][] = [
      ['ArrowLeft', { steer: -1 }], ['KeyA', { steer: -1 }], ['ArrowRight', { steer: 1 }], ['KeyD', { steer: 1 }],
      ['Space', { jump: true }], ['KeyW', { jump: true }], ['ArrowUp', { jump: true }],
      ['KeyS', { crouch: true }], ['ArrowDown', { crouch: true }], ['ShiftLeft', { crouch: true }], ['ShiftRight', { crouch: true }],
      ['KeyQ', {}], ['KeyE', {}], ['KeyF', {}], // air keys do nothing on the water
    ];
    for (const [code, want] of cases) {
      r.c.setRider('ride', 0, 0);
      kdown(r.win, code);
      const i = r.tick();
      expect(inRange(i)).toBe(true);
      expect({ steer: i.steer, jump: i.jump, crouch: i.crouch }).toEqual({ steer: 0, jump: false, crouch: false, ...want });
      kup(r.win, code);
      r.tick();
    }
  });
  it('keyboard: newest direction wins; jump + crouch together; shell actions', () => {
    const r = rig();
    const acts: string[] = [];
    r.c.onAction = (a) => acts.push(a);
    kdown(r.win, 'KeyA'); kdown(r.win, 'KeyD');
    expect(r.tick().steer).toBe(1);
    kup(r.win, 'KeyD');
    expect(r.tick().steer).toBe(-1);
    kup(r.win, 'KeyA');
    kdown(r.win, 'KeyS'); kdown(r.win, 'Space');
    const i = r.tick();
    expect(i.jump && !i.crouch).toBe(true);
    for (const c of ['Escape', 'KeyP', 'KeyR', 'Enter']) kdown(r.win, c);
    expect(acts).toEqual(['pause', 'pause', 'retry', 'confirm']);
    expect(r.tick().revive).toBe(false);
  });
  it('gamepad: stick, d-pad, A, B, triggers, Start', () => {
    const r = rig();
    const acts: string[] = [];
    r.c.onAction = (a) => acts.push(a);
    const pad = fakePad();
    r.win.pads = [null, pad];
    for (let ax = -1.2; ax <= 1.2; ax += 0.05) {
      pad.axes[0] = ax;
      const i = r.tick();
      expect(inRange(i)).toBe(true);
      if (Math.abs(ax) <= 0.15) expect(i.steer).toBe(0);
    }
    pad.axes[0] = 0;
    pad.buttons[0]!.pressed = true;
    expect(r.tick().jump).toBe(true);
    pad.buttons[0]!.pressed = false;
    pad.buttons[1]!.pressed = true;
    expect(r.tick().crouch).toBe(true);
    pad.buttons[1]!.pressed = false;
    pad.buttons[6]!.value = 0.8;
    expect(r.tick().crouch).toBe(true);
    pad.buttons[6]!.value = 0;
    pad.buttons[14]!.pressed = true;
    expect(r.tick().steer).toBe(-1);
    pad.buttons[14]!.pressed = false;
    pad.buttons[9]!.pressed = true;
    r.tick(); r.tick();
    expect(acts).toEqual(['pause']);
    expect(r.c.state.device).toBe('gamepad');
    expect(readPads(null, newPadState()).connected).toBe(false);
  });
  it('revive is set for exactly one sample after requestRevive()', () => {
    const r = rig();
    r.c.requestRevive();
    expect(r.tick().revive).toBe(true);
    expect(r.tick().revive).toBe(false);
  });
  it('random mixed input from every source stays in range', () => {
    const r = rig();
    const pad = fakePad();
    r.win.pads = [pad];
    let seed = 12345;
    const rnd = (): number => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    const codes = ['KeyA', 'KeyD', 'Space', 'KeyS', 'ArrowLeft', 'ArrowRight', 'KeyQ', 'KeyE', 'KeyF', 'KeyW'];
    for (let n = 0; n < 2000; n++) {
      const u = rnd();
      if (u < 0.1) kdown(r.win, codes[Math.floor(rnd() * codes.length)]!);
      else if (u < 0.2) kup(r.win, codes[Math.floor(rnd() * codes.length)]!);
      else if (u < 0.3) pdown(r.area, Math.floor(rnd() * 3), rnd() * 500 - 50);
      else if (u < 0.4) pup(r.win, Math.floor(rnd() * 3));
      else if (u < 0.5) pad.axes[0] = rnd() * 2.4 - 1.2;
      else if (u < 0.6) pad.axes[1] = rnd() * 2.4 - 1.2;
      else if (u < 0.7) pmove(r.win, Math.floor(rnd() * 3), rnd() * 500 - 50, rnd() * 800);
      r.c.setRider(rnd() < 0.8 ? 'ride' : 'air', rnd() * 34 - 17, rnd() < 0.2 ? 1 : rnd() < 0.5 ? rnd() : 0);
      r.c.setAir(rnd() < 0.5 ? 'ramp' : 'hop', rnd() * 720 - 360, rnd() * 720 - 360);
      expect(inRange(r.tick())).toBe(true);
    }
  });
});
