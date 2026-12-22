import { describe, expect, it } from 'vitest';
import { touchSteer, smoothSteer } from '../src/input/touch';
import { INPUT_DEFAULTS as D } from '../src/input/defaults';
import { ev, inRange, kdown, pdown, pmove, pup, rig } from './input-env';

/** A pointerdown that starts on a button and bubbles to the play area, as in the DOM. */
export function downOnButton(btn: EventTarget, area: EventTarget, id: number, x: number, y = 560): void {
  const e = ev('pointerdown', { pointerId: id, clientX: x, clientY: y, pointerType: 'touch', button: 0 });
  btn.dispatchEvent(e);
  area.dispatchEvent(e);
}

describe('touchSteer (pure)', () => {
  const W = 400;
  it('dead zone around the middle', () => {
    expect(touchSteer(200, 0, W, true, 1, false)).toBe(0);
    expect(touchSteer(200 + 0.04 * W, 0, W, true, 1, false)).toBe(0);
    expect(touchSteer(200 - 0.039 * W, 0, W, true, 1, false)).toBe(0);
  });
  it('0.4 just outside the dead zone, full at 30% of the width, sign = side', () => {
    expect(touchSteer(200 + 0.041 * W, 0, W, true, 1, false)).toBeCloseTo(0.4, 1);
    expect(touchSteer(200 + 0.3 * W, 0, W, true, 1, false)).toBeCloseTo(1, 9);
    expect(touchSteer(200 - 0.3 * W, 0, W, true, 1, false)).toBeCloseTo(-1, 9);
    expect(touchSteer(0, 0, W, true, 1, false)).toBe(-1);
    expect(touchSteer(W, 0, W, true, 1, false)).toBe(1);
    const mid = touchSteer(200 + 0.17 * W, 0, W, true, 1, false);
    expect(mid).toBeGreaterThan(0.4);
    expect(mid).toBeLessThan(1);
  });
  it('respects the area offset', () => {
    expect(touchSteer(100 + 200, 100, W, true, 1, false)).toBe(0);
    expect(touchSteer(100 + 399, 100, W, true, 1, false)).toBe(1);
  });
  it('sensitivity scales the full-steer distance', () => {
    expect(touchSteer(200 + 0.15 * W, 0, W, true, 2, false)).toBeCloseTo(1, 9);
    expect(touchSteer(200 + 0.15 * W, 0, W, true, 1, false)).toBeLessThan(1);
  });
  it('analog off and inside a tube: any hold is a full hold', () => {
    expect(touchSteer(200 + 0.05 * W, 0, W, false, 1, false)).toBe(1);
    expect(touchSteer(200 - 0.05 * W, 0, W, true, 1, true)).toBe(-1);
  });
  it('scales floating-thumb steering consistently on narrow mobile play areas', () => {
    for (const width of [320, 360, 399]) {
      const r = rig();
      r.area.width = width;
      const origin = width / 2;
      pdown(r.area, 1, origin);
      pmove(r.win, 1, origin + width * 0.02);
      expect(r.tick().steer).toBe(0);
      pmove(r.win, 1, origin + width * 0.3);
      expect(r.tick().steer).toBeCloseTo(1, 9);
      pup(r.win, 1);
      expect(r.tick().steer).toBe(0);
    }
  });
  it('always in [-1, 1]', () => {
    for (let px = -500; px <= 900; px += 7) {
      for (const s of [0.5, 1, 2]) {
        const v = touchSteer(px, 0, W, true, s, false);
        expect(v).toBeGreaterThanOrEqual(-1);
        expect(v).toBeLessThanOrEqual(1);
      }
    }
  });
});

describe('smoothSteer', () => {
  it('eases small changes and snaps big ones, releases and side changes', () => {
    const a = smoothSteer(0.5, 0.6, 1000 / 60, D.touchSmoothMs, D.touchSnap);
    expect(a).toBeGreaterThan(0.5);
    expect(a).toBeLessThan(0.6);
    expect(smoothSteer(0.4, 1, 1000 / 60, D.touchSmoothMs, D.touchSnap)).toBeCloseTo(1, 9);
    expect(smoothSteer(0.7, 0, 16, 50, 0.5)).toBe(0);
    expect(smoothSteer(0.7, -0.5, 16, 50, 0.5)).toBe(-0.5);
    let v = 0.5;
    for (let i = 0; i < 30; i++) v = smoothSteer(v, 0.6, 1000 / 60, 50, 0.5);
    expect(v).toBe(0.6);
  });
});

describe('Controls: touch', () => {
  it('holding the right side steers right, left side left; lifting stops', () => {
    const r = rig();
    pdown(r.area, 1, 390);
    expect(r.tick().steer).toBe(0);
    pmove(r.win, 1, 310);
    expect(r.tick().steer).toBeLessThan(0);
    pmove(r.win, 1, -100);
    expect(r.tick().steer).toBeLessThan(-0.95);
    pup(r.win, 1);
    expect(r.tick().steer).toBe(0);
  });

  it('a touch that begins on the pad or GRAB never steers', () => {
    const r = rig();
    for (const [btn, act] of [[r.pad, 'crouch'], [r.grab, 'grab']] as const) {
      r.c.setRider(act === 'grab' ? 'air' : 'ride', 0, 0);
      downOnButton(btn, r.area, 7, 395);
      let i = r.tick();
      expect(i.steer).toBe(0);
      expect(i[act]).toBe(true);
      pmove(r.win, 7, 395, 560); // dragging off the button sideways still does not steer
      i = r.tick();
      expect(i.steer).toBe(0);
      expect(r.c.state[act === 'grab' ? 'grabButton' : 'padHeld']).toBe(true);
      pup(r.win, 7);
      i = r.tick();
      expect(i.jump || i.crouch || i.grab).toBe(false);
    }
  });

  it('two fingers: one steers while the other holds the pad, then swipes up', () => {
    const r = rig();
    pdown(r.area, 1, 200);
    pmove(r.win, 1, 380);
    downOnButton(r.pad, r.area, 2, 10, 600);
    let i = r.tick();
    expect(i.steer).toBe(1);
    expect([i.crouch, i.jump]).toEqual([true, false]);
    pmove(r.win, 2, 10, 600 - D.padSwipePx);
    i = r.tick();
    expect(i.steer).toBe(1);
    expect([i.crouch, i.jump]).toEqual([false, true]);
    pup(r.win, 1);
    i = r.tick();
    expect(i.steer).toBe(0);
    expect(i.jump).toBe(true); // held until the finger lifts
    pup(r.win, 2);
    expect(r.tick().jump).toBe(false);
  });

  it('newest steering finger wins', () => {
    const r = rig();
    pdown(r.area, 1, 390);
    pmove(r.win, 1, 490);
    pdown(r.area, 2, 10);
    pmove(r.win, 2, -90);
    expect(r.tick().steer).toBe(-1);
    pup(r.win, 2);
    expect(r.tick().steer).toBe(1);
  });

  it('onButton reports the element pressed, the swipe, and the release', () => {
    const r = rig();
    const seen: string[] = [];
    r.c.onButton = (a, down, el) => seen.push(`${a}:${down}:${el === (r.pad as never)}`);
    downOnButton(r.pad, r.area, 4, 390, 600);
    pmove(r.win, 4, 390, 560);
    pup(r.win, 4);
    expect(seen).toEqual(['pad:true:true', 'pad:true:false', 'pad:false:true']);
  });

  it('the pad: hold = crouch; the swipe counts from the lowest point; lifting without it stands up', () => {
    const r = rig();
    downOnButton(r.pad, r.area, 1, 20, 600);
    expect(r.tick().crouch).toBe(true);
    pmove(r.win, 1, 20, 640); // slides down first
    pmove(r.win, 1, 20, 640 - D.padSwipePx + 2); // up, but not far enough from the lowest point
    let i = r.tick();
    expect([i.crouch, i.jump]).toEqual([true, false]);
    pup(r.win, 1);
    i = r.tick();
    expect([i.crouch, i.jump]).toEqual([false, false]);
    // a quick flick: down and up within one tick is crouch released and jump on the same tick
    downOnButton(r.pad, r.area, 2, 20, 600);
    pmove(r.win, 2, 20, 560);
    i = r.tick();
    expect([i.crouch, i.jump]).toEqual([false, true]);
    pup(r.win, 2);
    expect(r.tick().jump).toBe(false);
    // a whole flick between two samples (a slow frame) still jumps, once
    downOnButton(r.pad, r.area, 3, 20, 600);
    pmove(r.win, 3, 20, 560);
    pup(r.win, 3);
    i = r.tick();
    expect([i.crouch, i.jump]).toEqual([false, true]);
    expect(r.tick().jump).toBe(false);
  });

  it('steering flicks are gone: a vertical flick on the steering finger neither jumps nor crouches', () => {
    const r = rig();
    pdown(r.area, 1, 200, 400);
    r.tick();
    r.clock.t += 30;
    pmove(r.win, 1, 380, 340);
    const i = r.tick();
    expect([i.jump, i.crouch]).toEqual([false, false]);
    expect(i.steer).toBe(1);
  });

  it('analog touch eases small moves, analog off gives full steer', () => {
    const r = rig();
    pdown(r.area, 1, 200);
    pmove(r.win, 1, 240);
    const a = r.tick().steer;
    expect(a).toBeGreaterThan(0.4);
    expect(a).toBeLessThan(1);
    r.c.setOptions({ analogTouch: false });
    expect(r.tick().steer).toBe(1);
  });

  it('inside a tube any hold is a full hold', () => {
    const r = rig();
    r.c.setRider('ride', 0, 1);
    pdown(r.area, 1, 200);
    pmove(r.win, 1, 224);
    expect(r.tick().steer).toBe(1);
  });

  it('a mouse right-click does not steer; blur releases everything', () => {
    const r = rig();
    r.area.dispatchEvent(ev('pointerdown', { pointerId: 9, clientX: 390, clientY: 1, pointerType: 'mouse', button: 2 }));
    expect(r.tick().steer).toBe(0);
    pdown(r.area, 1, 390);
    kdown(r.win, 'Space');
    r.win.dispatchEvent(new Event('blur'));
    const i = r.tick();
    expect(i.steer).toBe(0);
    expect(i.jump).toBe(false);
  });

  it('pointercancel releases interrupted touch input', () => {
    const r = rig();
    pdown(r.area, 1, 200);
    pmove(r.win, 1, 380);
    expect(r.tick().steer).toBeGreaterThan(0);
    r.win.dispatchEvent(ev('pointercancel', { pointerId: 1 }));
    expect(r.tick().steer).toBe(0);
  });

  it('every touch sample is in range and the same object is reused', () => {
    const r = rig();
    const first = r.tick();
    for (let k = 0; k < 200; k++) {
      const id = k % 3;
      if (k % 7 === 0) pdown(r.area, id, (k * 37) % 500 - 50, 300);
      else if (k % 11 === 0) pup(r.win, id);
      else pmove(r.win, id, (k * 53) % 500 - 50, (k * 29) % 600);
      const i = r.tick();
      expect(inRange(i)).toBe(true);
      expect(i).toBe(first);
    }
  });
});

describe('carve reversals', () => {
  for (const sign of [-1, 1]) {
    it('follows a deliberate reversal before crossing the original press, sign ' + sign, () => {
      const r = rig();
      pdown(r.area, 1, 200);
      pmove(r.win, 1, 200 + sign * 140);
      expect(r.tick().steer * sign).toBeGreaterThan(0);
      pmove(r.win, 1, 200 + sign * 136);
      expect(r.tick().steer * sign).toBeGreaterThan(0);
      for (const dx of [130, 122, 110]) pmove(r.win, 1, 200 + sign * dx, 390);
      expect(r.tick().steer * sign).toBeLessThan(0);
      expect(r.tick().steer * sign).toBeLessThan(0);
      pmove(r.win, 1, 200 + sign * 138);
      expect(r.tick().steer * sign).toBeGreaterThan(0);
      pup(r.win, 1);
      expect(r.tick().steer).toBe(0);
    });
  }
});
