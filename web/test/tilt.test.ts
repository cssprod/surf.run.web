import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TiltModel, screenRoll, tiltFullDeg, tiltSteer, wrapDeg } from '../src/input/tilt';
import { INPUT_DEFAULTS as D } from '../src/input/defaults';
import type { TiltStatus } from '../src/input/tilt';
import { inRange, orient, pdown, pmove, rig } from './input-env';

describe('tilt maths (pure)', () => {
  it('dead zone and full-steer angle', () => {
    expect(tiltSteer(0, 2, 16, false)).toBe(0);
    expect(tiltSteer(2, 2, 16, false)).toBe(0);
    expect(tiltSteer(-1.9, 2, 16, false)).toBe(0);
    expect(tiltSteer(9, 2, 16, false)).toBeCloseTo(0.5, 9);
    expect(tiltSteer(16, 2, 16, false)).toBe(1);
    expect(tiltSteer(-40, 2, 16, false)).toBe(-1);
    expect(tiltSteer(9, 2, 16, true)).toBeCloseTo(-0.5, 9);
    for (let a = -200; a <= 200; a += 3) {
      const v = tiltSteer(a, 2, 16, false);
      expect(Math.abs(v)).toBeLessThanOrEqual(1);
    }
  });
  it('sensitivity maps to 16 degrees, kept within 8 to 24', () => {
    expect(tiltFullDeg(1)).toBe(16);
    expect(tiltFullDeg(2)).toBe(8);
    expect(tiltFullDeg(4)).toBe(8);
    expect(tiltFullDeg(0.5)).toBe(24);
  });
  it('orientation: gamma in portrait, beta in landscape with the sign of the screen angle', () => {
    expect(screenRoll(5, 10, 0)).toBe(10);
    expect(screenRoll(5, 10, 180)).toBe(-10);
    expect(screenRoll(5, 10, 90)).toBe(5);
    expect(screenRoll(5, 10, 270)).toBe(-5);
    expect(screenRoll(5, 10, -90)).toBe(-5);
  });
  it('wrapDeg', () => {
    expect(wrapDeg(190)).toBe(-170);
    expect(wrapDeg(-190)).toBe(170);
    expect(wrapDeg(10)).toBe(10);
  });
});

describe('TiltModel', () => {
  it('first reading is neutral; calibrate() makes the current pose neutral', () => {
    const m = new TiltModel();
    m.start(0);
    expect(m.reading(30, 20, 0, 10)).toBe(true);
    expect(m.status).toBe('active');
    expect(m.roll()).toBe(0);
    m.reading(30, 28, 0, 20);
    expect(m.roll()).toBe(8);
    m.calibrate();
    expect(m.roll()).toBe(0);
    m.reading(30, 20, 0, 30);
    expect(m.roll()).toBe(-8);
  });
  it('calibrate before any reading takes the next one', () => {
    const m = new TiltModel();
    m.start(0);
    m.calibrate();
    m.reading(10, -5, 90, 5);
    expect(m.roll()).toBe(0);
    m.reading(14, -5, 90, 6);
    expect(m.roll()).toBe(4);
  });
  it('the neutral pose survives an orientation change', () => {
    const m = new TiltModel();
    m.start(0);
    m.reading(40, 0, 0, 1);
    m.reading(50, 0, 90, 2); // landscape: beta +10 is a right dip
    expect(m.roll()).toBe(10);
    m.reading(50, 0, 270, 3);
    expect(m.roll()).toBe(-10);
  });
  it('null readings (desktop browsers) do not count', () => {
    const m = new TiltModel();
    m.start(0);
    expect(m.reading(null, null, 0, 10)).toBe(false);
    expect(m.status).toBe('waiting');
    expect(m.check(D.tiltTimeoutMs)).toBe(true);
    expect(m.status).toBe('fallback');
    expect(m.reason).toBe('no-reading');
  });
  it('readings that stop while active report lost, and come back', () => {
    const m = new TiltModel();
    m.start(0);
    m.reading(0, 0, 0, 100);
    expect(m.check(100 + D.tiltStaleMs - 1)).toBe(false);
    expect(m.check(100 + D.tiltStaleMs)).toBe(true);
    expect(m.status).toBe('lost');
    expect(m.reading(0, 1, 0, 2000)).toBe(true);
    expect(m.status).toBe('active');
  });
  it('smoothing approaches the target over ~45 ms, stays in range', () => {
    const m = new TiltModel();
    m.start(0);
    m.reading(0, 0, 0, 0);
    m.value(0, 1, 2, false);
    m.reading(0, 30, 0, 1);
    const a = m.value(1000 / 60, 1, 2, false);
    expect(a).toBeGreaterThan(0.2);
    expect(a).toBeLessThan(0.5);
    let v = a;
    for (let t = 2; t < 30; t++) v = m.value((t * 1000) / 60, 1, 2, false);
    expect(v).toBe(1);
  });
});

describe('Controls: tilt', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  function tiltRig(perm?: () => Promise<string>) {
    const r = rig();
    const DOE = function DeviceOrientationEvent() {} as unknown as { requestPermission?: () => Promise<string> };
    if (perm) DOE.requestPermission = perm;
    r.win.DeviceOrientationEvent = DOE;
    const seen: [TiltStatus, string | null][] = [];
    r.c.onTilt = (s, why) => seen.push([s, why]);
    return { ...r, seen };
  }
  const wait = (r: { clock: { t: number } }, ms: number): void => { r.clock.t += ms; vi.advanceTimersByTime(ms); };

  it('falls back to Touch when no reading arrives within 1.5 s (the preview frame)', async () => {
    const r = tiltRig();
    r.c.setOptions({ steering: 'tilt' });
    expect(await r.c.requestTilt()).toBe('granted');
    expect(r.c.state.tilt).toBe('waiting');
    expect(r.c.state.steering).toBe('touch'); // nothing waits on a sensor
    wait(r, D.tiltTimeoutMs - 1);
    expect(r.c.state.tilt).toBe('waiting');
    wait(r, 1);
    expect(r.c.state.tilt).toBe('fallback');
    expect(r.c.state.tiltReason).toBe('no-reading');
    expect(r.seen.at(-1)).toEqual(['fallback', 'no-reading']);
    expect(r.c.opts.steering).toBe('tilt'); // the preference is kept
    pdown(r.area, 1, 395);
    expect(r.tick().steer).toBe(1); // touch steering works
    orient(r.win, 0, 30); // late readings are ignored after the fallback
    expect(r.c.state.tilt).toBe('fallback');
  });

  it('falls back on refusal (iOS permission) and when the API is missing', async () => {
    const r = tiltRig(() => Promise.resolve('denied'));
    r.c.setOptions({ steering: 'tilt' });
    expect(r.c.state.tilt).toBe('needs-permission');
    expect(await r.c.requestTilt()).toBe('denied');
    expect(r.c.state.tilt).toBe('fallback');
    expect(r.c.state.tiltReason).toBe('denied');

    const t = tiltRig(() => Promise.reject(new Error('not a user gesture')));
    expect(await t.c.requestTilt()).toBe('denied');
    expect(t.c.state.tiltReason).toBe('denied');

    const u = tiltRig();
    u.win.DeviceOrientationEvent = undefined;
    u.c.setOptions({ steering: 'tilt' });
    expect(u.c.state.tilt).toBe('fallback');
    expect(u.c.state.tiltReason).toBe('unsupported');
    expect(await u.c.requestTilt()).toBe('unsupported');
  });

  it('granted on iOS: readings steer, dead zone, calibrate, sensitivity, invert', async () => {
    const r0 = tiltRig(() => Promise.resolve('granted'));
    // a device keeps sending readings: repeat the last one before each tick
    let last: [number, number] = [0, 0];
    const r = { ...r0, tick: () => { orient(r0.win, last[0], last[1]); return r0.tick(); } };
    const orientL = (w: EventTarget, b: number, g: number): void => { last = [b, g]; orient(w, b, g); };
    r.c.setOptions({ steering: 'tilt' });
    expect(await r.c.requestTilt()).toBe('granted');
    orientL(r.win, 30, 5); // first reading: neutral
    expect(r.c.state.tilt).toBe('active');
    expect(r.c.state.steering).toBe('tilt');
    expect(r.tick().steer).toBe(0);
    orientL(r.win, 30, 6.5); // 1.5 degrees: dead zone
    for (let k = 0; k < 10; k++) expect(r.tick().steer).toBe(0);
    orientL(r.win, 30, 5 + 16); // full
    let s = 0;
    for (let k = 0; k < 40; k++) s = r.tick().steer;
    expect(s).toBe(1);
    r.c.calibrate();
    for (let k = 0; k < 40; k++) s = r.tick().steer;
    expect(s).toBe(0);
    orientL(r.win, 30, 21 - 9);
    for (let k = 0; k < 40; k++) s = r.tick().steer;
    expect(s).toBeCloseTo(-0.5, 6);
    r.c.setOptions({ invertTilt: true });
    for (let k = 0; k < 40; k++) s = r.tick().steer;
    expect(s).toBeCloseTo(0.5, 6);
    r.c.setOptions({ invertTilt: false, tiltSensitivity: 2 }); // full at 8 degrees
    for (let k = 0; k < 40; k++) s = r.tick().steer;
    expect(s).toBe(-1);
    orientL(r.win, 30, 0);
    expect(vi.getTimerCount()).toBe(1);
    vi.advanceTimersByTime(D.tiltTimeoutMs); // the start watchdog fires now and finds tilt active
    expect(vi.getTimerCount()).toBe(0);
    expect(r.c.state.tilt).toBe('active');
  });

  it('landscape: beta steers with the sign of the screen angle', async () => {
    const r = tiltRig();
    r.win.screen.orientation.angle = 90;
    r.c.setOptions({ steering: 'tilt' });
    orient(r.win, 0, 40);
    orient(r.win, 20, 40);
    let s = 0;
    for (let k = 0; k < 40; k++) s = r.tick().steer;
    expect(s).toBe(1);
    r.win.screen.orientation.angle = 270;
    orient(r.win, 20, 40);
    for (let k = 0; k < 40; k++) s = r.tick().steer;
    expect(s).toBe(-1);
    r.win.screen.orientation.angle = 0;
    orient(r.win, 20, 40); // portrait: gamma unchanged from neutral
    for (let k = 0; k < 40; k++) s = r.tick().steer;
    expect(s).toBe(0);
  });

  it('readings that stop mid-run report lost; steering returns to touch', async () => {
    const r = tiltRig();
    r.c.setOptions({ steering: 'tilt' });
    orient(r.win, 0, 0);
    r.tick();
    r.clock.t += D.tiltStaleMs;
    r.tick();
    expect(r.seen.at(-1)).toEqual(['lost', 'stopped']);
    expect(r.c.state.steering).toBe('touch');
  });

  it('in tilt, buttons and flicks still work; the screen halves are CROUCH and JUMP and do not steer', async () => {
    const r = tiltRig();
    r.c.setOptions({ steering: 'tilt' });
    orient(r.win, 0, 0);
    pdown(r.area, 1, 10);
    let i = r.tick();
    expect(i.crouch).toBe(true);
    expect(i.steer).toBe(0);
    pdown(r.area, 2, 390);
    i = r.tick();
    expect(i.jump).toBe(true);
    expect(i.steer).toBe(0);
    // flick down on the right half crouches instead
    r.clock.t += 20;
    pmove(r.win, 2, 390, 300 + D.flickPx + 2);
    i = r.tick();
    expect(i.crouch).toBe(true);
    expect(inRange(i)).toBe(true);
    // halves off: touches only flick, never steer in tilt
    r.c.setOptions({ tiltHalves: false });
    pdown(r.area, 3, 395, 300);
    r.clock.t += 20;
    pmove(r.win, 3, 395, 300 - D.flickPx - 2);
    i = r.tick();
    expect(i.jump).toBe(true);
    expect(i.steer).toBe(0);
  });

  it('switching back to touch stops listening', async () => {
    const r = tiltRig();
    r.c.setOptions({ steering: 'tilt' });
    orient(r.win, 0, 0);
    r.c.setOptions({ steering: 'touch' });
    expect(r.c.state.tilt).toBe('off');
    orient(r.win, 0, 30);
    expect(r.c.state.tilt).toBe('off');
    expect(r.tick().steer).toBe(0);
  });
});
